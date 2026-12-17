using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.SqlClient;
using Microsoft.Data.Sqlite;
using NSP.Portfolio.Server;

if(SqliteRecovery.IsCommand(args))
{
    Environment.ExitCode=SqliteRecovery.RunCommand(args);
    return;
}

// Verify immutable release bytes BEFORE creating a host, consuming a GWD
// first-install marker or initializing SQLite. Offline verification has no DB/IIS side effects.
var release=PortfolioRelease.Read();
var artifactProof=PortfolioArtifactProof.VerifyCurrent(release.Version);
if(args.Contains("--verify-artifact",StringComparer.Ordinal))
{
    if(args.Length!=1)throw new ArgumentException("--verify-artifact cannot be combined with other options.");
    _=new EditorShell("SQLite");
    Console.WriteLine(JsonSerializer.Serialize(new{status="ARTIFACT_BYTES_VERIFIED",version=release.Version,
        managedInputSha256=artifactProof.ManagedIdentity,editorInputSha256=artifactProof.EditorIdentity,
        files=artifactProof.Files.Count,runtime="NOT_RUN"}));
    return;
}

bool initializeSqlite=args.Contains("--initialize-sqlite",StringComparer.Ordinal);
var builder=WebApplication.CreateBuilder(args.Where(a=>a!="--initialize-sqlite").ToArray());
builder.WebHost.ConfigureKestrel(options=>options.Limits.MaxRequestBodySize=64L*1024*1024);

string connection=builder.Configuration.GetConnectionString("Portfolio")??"";
string dataRoot=builder.Configuration["Portfolio:DataRoot"]??"";
string? explicitProvider=builder.Configuration["Portfolio:DatabaseProvider"];
string provider=explicitProvider??"SqlServer";
string sqliteSetting=builder.Configuration.GetConnectionString("PortfolioSqlite")??"";
bool standardSqlite=false;
// The relative source template is discovery metadata only; it is never used
// as a database path. GWD supplies an absolute named SQLite connection.
const string sqliteSourceTemplate="Data Source=Portfolio.db;Mode=ReadWriteCreate";
if(!string.IsNullOrWhiteSpace(sqliteSetting)&&sqliteSetting!=sqliteSourceTemplate)
{
    var local=new SqliteConnectionStringBuilder(sqliteSetting);
    if(local.Count!=2||local.Mode!=SqliteOpenMode.ReadWriteCreate||
       !Path.IsPathFullyQualified(local.DataSource))
        throw new InvalidOperationException("PortfolioSqlite must specify an absolute SQLite file and ReadWriteCreate deployment mode.");
    if((explicitProvider is not null&&!explicitProvider.Equals("SQLite",StringComparison.OrdinalIgnoreCase))||
       !string.IsNullOrWhiteSpace(connection))
        throw new InvalidOperationException("Conflicting SQLite and SQL Server configuration; no implicit provider migration.");
    string file=Path.GetFullPath(local.DataSource);
    string folder=Path.GetDirectoryName(file)!;
    string? root=Path.GetDirectoryName(folder);
    var comparison=OperatingSystem.IsWindows()?StringComparison.OrdinalIgnoreCase:StringComparison.Ordinal;
    if(root is null||!Path.GetFileName(file).Equals("Portfolio.db",comparison)||
       !Path.GetFileName(folder).Equals("database",comparison))
        throw new InvalidOperationException("PortfolioSqlite must identify DataRoot/database/Portfolio.db.");
    if(!string.IsNullOrWhiteSpace(dataRoot)&&
       (!Path.IsPathFullyQualified(dataRoot)||
        !Path.TrimEndingDirectorySeparator(Path.GetFullPath(dataRoot)).Equals(Path.TrimEndingDirectorySeparator(root),comparison)))
        throw new InvalidOperationException("PortfolioSqlite and Portfolio:DataRoot refer to different storage roots.");
    dataRoot=root;provider="SQLite";standardSqlite=true;
}
bool development=builder.Environment.IsDevelopment();
bool allowLocal=development&&builder.Configuration.GetValue("Portfolio:AllowAnonymousLoopback",false);
var developmentLoopbackHosts=allowLocal
    ?builder.Configuration.GetSection("Portfolio:DevelopmentLoopbackHosts").Get<string[]>()??[]
    :Array.Empty<string>();
// Owner policy: browser/IIS transport is HTTP only on the dedicated LAN site.
// Keep SQL transport encryption, Windows authorization and CSRF checks separate.
if(!development&&!string.IsNullOrWhiteSpace(connection)&&
   !string.Equals(new SqlConnectionStringBuilder(connection).InitialCatalog,"NSPPortfolio",StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException("Production database must be NSPPortfolio; NSPOffice is not a supported target.");
DeploymentReadiness.ValidateRoot(dataRoot,builder.Environment.ContentRootPath);
var database=new PortfolioDatabase(provider,connection,dataRoot);
var editor=new EditorShell(database.Provider);
var access=new PortfolioAccess(builder.Configuration);
// SQLite without a Windows-manager policy uses its own database accounts.
var accounts=database.IsSqlite&&!access.Configured&&!allowLocal?new LocalPortfolioAccounts(database):null;
bool insecureLan=builder.Configuration.GetValue("Portfolio:Access:AllowInsecureLanLogin",false);
// An absolute named SQLite connection explicitly selects the new installation
// contract. The legacy SQL configuration and explicit SQLite CLI remain valid.
// Production retains Windows authorization and the validated external DataRoot.
if(initializeSqlite)
{
    if(!database.IsSqlite)throw new InvalidOperationException("Explicit SQLite provider required for initialization.");
    await database.InitializeSqliteAsync(CancellationToken.None);
    if(accounts is not null)await accounts.InitializeAsync(CancellationToken.None);
    Console.WriteLine("SQLite schema 3 initialized in dedicated DataRoot.");return;
}
// No normal startup may recreate a missing database. Only a fresh marker
// issued by GWD after explicit first-install approval may be consumed.
if(standardSqlite)await database.InitializeFromGwdAuthorizationAsync(CancellationToken.None);
var readiness=new DeploymentReadiness(dataRoot);
if(accounts is not null)
{
    var scope=PortfolioSecurityPolicy.InstanceScope(dataRoot);
    builder.Services.AddDataProtection().SetApplicationName("NSP.Portfolio.Local."+scope);
    builder.Services.AddAuthentication(LocalPortfolioAccounts.Scheme).AddCookie(LocalPortfolioAccounts.Scheme,o=>{
        o.Cookie.Name="NSP.Portfolio.Account."+scope[..24];
        o.Cookie.HttpOnly=true;
        o.Cookie.SameSite=SameSiteMode.Strict;
        o.Cookie.SecurePolicy=CookieSecurePolicy.SameAsRequest;
        o.ExpireTimeSpan=PortfolioSecurityPolicy.SessionLifetime;
        o.SlidingExpiration=false;
    });
}
var assetStore=new PortfolioAssets(database,dataRoot);
builder.Services.AddSingleton<IPortfolioAssetStore>(assetStore);
builder.Services.AddSingleton<IPortfolioWorkspaceStore>(new PortfolioRelationalStore(database,assetStore));
builder.Services.AddProblemDetails();
builder.Services.AddResponseCompression();
builder.Services.AddHttpClient("Office",c=>c.Timeout=Timeout.InfiniteTimeSpan)
    .ConfigurePrimaryHttpMessageHandler(()=>new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false,UseProxy=false});
builder.Services.AddSingleton(sp=>new OfficeConnection(sp.GetRequiredService<IHttpClientFactory>(),builder.Configuration,dataRoot));
builder.Services.AddSingleton<HotelResumeSource>();
builder.Services.AddSingleton<OfficeQuerySource>();

var app=builder.Build();
if(accounts is not null)
{
    try{await accounts.InitializeAsync(CancellationToken.None);}
    catch(Exception e){app.Logger.LogError(e,"Local account initialization failed.");}
    app.UseAuthentication();
}

app.Use(async(context,next)=>{
    context.Response.Headers.CacheControl="no-store";
    context.Response.Headers["X-Content-Type-Options"]="nosniff";
    context.Response.Headers["X-Frame-Options"]="DENY";
    context.Response.Headers["Referrer-Policy"]="no-referrer";
    context.Response.Headers["Cross-Origin-Resource-Policy"]="same-origin";
    context.Response.Headers["Content-Security-Policy"]="frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'";
    // No HSTS on a shared IP/hostname: HSTS is host-wide, not port-specific,
    // and would alter unrelated HTTP sites such as NSPOffice.
    bool loopback=allowLocal&&PortfolioSecurityPolicy.IsDevelopmentLoopback(context,developmentLoopbackHosts);
    if(context.Request.IsHttps)
    {
        context.Response.StatusCode=StatusCodes.Status403Forbidden;
        await context.Response.WriteAsync("Portfolio is configured for HTTP only.");return;
    }
    if((context.Request.Path=="/api/health"||context.Request.Path=="/api/v1/health")&&
       (HttpMethods.IsGet(context.Request.Method)||HttpMethods.IsHead(context.Request.Method)))
    {await next();return;}
    // Account endpoints also use this gate; they cannot bypass it by returning early.
    if(!HttpMethods.IsGet(context.Request.Method)&&
       !HttpMethods.IsHead(context.Request.Method)&&
       !HttpMethods.IsOptions(context.Request.Method))
    {
        var writeStatus=PortfolioSecurityPolicy.WriteStatus(context.Request);
        if(writeStatus!=0)
        {
            context.Response.StatusCode=writeStatus;
            await context.Response.WriteAsync(writeStatus==400?"Missing anti-CSRF header.":"Cross-origin writes are blocked.");return;
        }
    }
    // The standalone login/account bundle contains presentation only. Keep all
    // workspace, editor engine, maps and other release assets behind their gate.
    if((HttpMethods.IsGet(context.Request.Method)||HttpMethods.IsHead(context.Request.Method))&&context.Request.Path=="/portfolio-ui/portfolio-account.js")
    {await editor.Assets.ServeAlias(context,"frontend/portfolio-account.js").ExecuteAsync(context);return;}
    PortfolioRole role;
    if(accounts is not null)
    {
        try{role=await accounts.AuthorizeAsync(context,insecureLan);}
        catch(Exception e)
        {
            app.Logger.LogError(e,"Local account request failed.");
            if(context.Response.HasStarted)throw;
            context.Response.StatusCode=503;
            await context.Response.WriteAsync("Account service unavailable.");return;
        }
        if(role==PortfolioRole.None)return;
    }
    else
    {
        bool authenticated=context.User.Identity?.IsAuthenticated==true;
        role=access.Resolve(context.User,allowLocal&&loopback);
        if(role==PortfolioRole.None)
        {
            context.Response.StatusCode=authenticated?StatusCodes.Status403Forbidden:StatusCodes.Status401Unauthorized;
            await context.Response.WriteAsync(authenticated?"Portfolio access denied.":"IIS Windows Authentication required.");return;
        }
    }
    if(!PortfolioAccess.Allows(role,context.Request.Path,context.Request.Method))
    {
        context.Response.StatusCode=StatusCodes.Status403Forbidden;
        await context.Response.WriteAsync("Portfolio access denied.");return;
    }
    context.Items["PortfolioRole"]=role;
    await next();
});

// Compression is limited to release-owned assets and the generic, non-account
// editor shell; never compress private workspace/API or account-specific data.
app.UseWhen(ctx=>ctx.Items["PortfolioRole"] is PortfolioRole.Manager&&
    (EditorStaticAssets.IsStaticRequest(ctx.Request.Path)||accounts is null&&ctx.Request.Path=="/"),
    branch=>branch.UseResponseCompression());

app.MapGet("/",(HttpContext ctx)=>Results.Content(
    accounts is null?(ctx.Items["PortfolioRole"] is PortfolioRole.Reader?PortfolioAccess.ReaderHtml:editor.Html):
        LocalPortfolioAccounts.AddAccountLink(ctx.Items["PortfolioRole"] is PortfolioRole.Reader?PortfolioAccess.ReaderHtml:editor.Html,ctx.User.Identity!.Name!),"text/html; charset=utf-8"));
app.MapGet("/api/v1/session",(HttpContext ctx)=>Results.Ok(new{
    user=ctx.User.Identity?.Name??"loopback-dev",
    role=ctx.Items["PortfolioRole"] is PortfolioRole.Manager?"manager":"reader",
    scope="shared-workspace"
}));
app.MapMethods("/editor-static-{name}",["GET","HEAD"],(HttpContext ctx,string name)=>editor.Assets.Serve(ctx,name));
app.MapMethods("/workspace-client.js",["GET","HEAD"],(HttpContext ctx)=>editor.Assets.ServeAlias(ctx,"workspace-client.js"));
app.MapMethods("/portfolio-ui/{name}",["GET","HEAD"],(HttpContext ctx,string name)=>
    name is "portfolio-app.js" or "portfolio-module.js"?editor.Assets.ServeAlias(ctx,"frontend/"+name):Results.NotFound());
app.MapMethods("/fonts/source-sans-pro-bold.woff2",["GET","HEAD"],(HttpContext ctx)=>editor.Assets.ServeAlias(ctx,"font/source-sans-pro-bold.woff2"));
app.MapMethods("/fonts/source-sans-pro-semibold.woff2",["GET","HEAD"],(HttpContext ctx)=>editor.Assets.ServeAlias(ctx,"font/source-sans-pro-semibold.woff2"));
// The existing manager-only access and anti-CSRF middleware covers every route.
IResult OfficeFailure(Exception e)=>e switch
{
    OfficeConnection.SourceChangedException=>Results.Json(new{error="OFFICE_SOURCE_CHANGED",message=e.Message},statusCode:409),
    OfficeConnection.OfficeTimeoutException=>Results.Json(new{error="OFFICE_TIMEOUT",message=e.Message},statusCode:504),
    OfficeConnection.OfficeBusyException=>Results.Json(new{error="OFFICE_BUSY",message=e.Message},statusCode:429),
    ArgumentException=>Results.BadRequest(new{message=e.Message}),
    InvalidOperationException=>Results.Json(new{message=e.Message},statusCode:503),
    HttpRequestException h=>Results.Json(new{message="Office request failed"+(h.StatusCode.HasValue?" (HTTP "+(int)h.StatusCode.Value+")":".")},statusCode:h.StatusCode==HttpStatusCode.BadRequest?400:502),
    InvalidDataException=>Results.Json(new{message=e.Message},statusCode:502),
    _=>Results.Json(new{message="Office connection or response is unavailable."},statusCode:502)
};
bool OfficeError(Exception e)=>e is OfficeConnection.OfficeTimeoutException or ArgumentException or InvalidOperationException or HttpRequestException or JsonException or InvalidDataException or OperationCanceledException or IOException or UnauthorizedAccessException or System.Security.Cryptography.CryptographicException or KeyNotFoundException or FormatException or CookieException;
app.MapGet("/api/v1/office-connection",async(OfficeConnection connection,CancellationToken ct)=>{
    try{return Results.Ok(await connection.Status(ct));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapPost("/api/v1/office-connection/test",async(OfficeConnection.Input input,OfficeConnection connection,HttpContext ctx,CancellationToken ct)=>{
    if(!connection.MayConfigure(ctx))return Results.Json(new{message="Configure credentials locally on the Portfolio server, or explicitly enable trusted HTTP LAN configuration."},statusCode:403);
    try{return Results.Ok(await connection.TestOrSave(input,false,ct));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapPut("/api/v1/office-connection",async(OfficeConnection.Input input,OfficeConnection connection,HttpContext ctx,CancellationToken ct)=>{
    if(!connection.MayConfigure(ctx))return Results.Json(new{message="Configure credentials locally on the Portfolio server, or explicitly enable trusted HTTP LAN configuration."},statusCode:403);
    try{return Results.Ok(await connection.TestOrSave(input,true,ct));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/office-query/{entity}/schema",async(string entity,string? connectionId,OfficeQuerySource source,CancellationToken ct)=>{
    try{return Results.Ok(await source.Schema(entity,ct,connectionId));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/office-query/projects/diagnostics",async(HttpContext ctx,OfficeQuerySource source,CancellationToken ct)=>{
    ctx.Response.Headers["Cache-Control"]="no-store";
    try{return Results.Ok(await source.ProjectDiagnostics(ct));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapPost("/api/v1/office-query/preview",async(OfficeQuerySource.Request input,OfficeQuerySource source,CancellationToken ct)=>{
    try{return Results.Ok(await source.Preview(input,ct));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapPost("/api/v1/office-query/snapshot",async(OfficeQuerySource.Request input,OfficeQuerySource source,CancellationToken ct)=>{
    try{return Results.Ok(await source.Snapshot(input,ct));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/office-query/project-images",async(long projectId,string connectionId,HotelResumeSource source,CancellationToken ct)=>{
    if(string.IsNullOrWhiteSpace(connectionId)||connectionId.Length!=64)return Results.BadRequest();
    try{return Results.Ok(await source.ProjectImages(projectId,ct,connectionId));}catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/office-query/project-image",async(long projectId,long fileId,string connectionId,HotelResumeSource source,CancellationToken ct)=>{
    if(string.IsNullOrWhiteSpace(connectionId)||connectionId.Length!=64)return Results.BadRequest();
    try{var image=await source.ProjectImage(projectId,fileId,ct,connectionId);return Results.File(image.Bytes,image.ContentType);}
    catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/hotel-context/profiles",async(string? connectionId,HotelResumeSource source,CancellationToken ct)=>{
    try{return Results.Ok(await source.Profiles(ct,connectionId));}
    catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/hotel-context/snapshot",async(long profileId,string? connectionId,HotelResumeSource source,CancellationToken ct)=>{
    if(profileId<=0)return Results.BadRequest(new{message="Select a valid resume profile."});
    try{return Results.Ok(await source.Load(profileId,ct,connectionId));}
    catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/hotel-context/images",async(long profileId,long projectId,string? connectionId,HotelResumeSource source,CancellationToken ct)=>{
    if(profileId<=0||projectId<=0||string.IsNullOrWhiteSpace(connectionId)||connectionId.Length!=64)return Results.BadRequest();
    try{return Results.Ok(await source.Images(profileId,projectId,ct,connectionId));}
    catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapGet("/api/v1/hotel-context/image",async(long profileId,long projectId,long fileId,string? connectionId,HotelResumeSource source,CancellationToken ct)=>{
    if(profileId<=0||projectId<=0||fileId<=0||string.IsNullOrWhiteSpace(connectionId)||connectionId.Length!=64)return Results.BadRequest();
    try{var image=await source.Image(profileId,projectId,fileId,ct,connectionId);return Results.File(image.Bytes,image.ContentType);}
    catch(Exception e) when(OfficeError(e)){return OfficeFailure(e);}
});
app.MapMethods("/Portfolio Instruction/{file}",["GET","HEAD"],(HttpContext ctx,string file)=>editor.Assets.ServeAlias(ctx,"catalogue/"+file));
app.MapMethods("/Portfolio Instruction/assets/{file}",["GET","HEAD"],(HttpContext ctx,string file)=>editor.Assets.ServeAlias(ctx,"catalogue-image/"+file));

async Task<IResult> Health(IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct){
    try
    {
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(ct);
        deadline.CancelAfter(TimeSpan.FromSeconds(6));
        var accessReady=accounts is not null?await accounts.IsReadyAsync(deadline.Token):access.Configured||allowLocal;
        var ready=accessReady&&readiness.StorageReady()&&await store.IsReadyAsync(deadline.Token);
        return ready ? Results.Ok(new {status="ready",service="NSP.Portfolio.Server",schema=3,databaseProvider=database.Provider,version=release.Version,browserVersion=PortfolioRelease.BrowserVersion,protocol="http",releaseId=release.ReleaseId,commit=release.Commit}) :
            Results.Json(new {status="not-ready"},statusCode:503);
    }
    catch(Exception e)
    {
        logger.LogError(e,"Database health check failed");
        return Results.Json(new {status="not-ready"},statusCode:503);
    }
}
app.MapGet("/api/health",Health);
app.MapGet("/api/v1/health",Health);

app.MapGet("/api/v1/workspace",async(IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try{return Results.Ok(await store.ReadAsync(ct));}
    catch(Exception e){logger.LogError(e,"Workspace read failed");return Results.Problem(
        title:"Workspace unavailable",statusCode:503);}
});
app.MapPut("/api/v1/workspace",async(HttpContext ctx,
    IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        // Read inside this boundary so malformed request envelopes receive the
        // same safe, structured rejection as malformed workspace payloads.
        if(!ctx.Request.HasJsonContentType())return Results.Json(new{error="INVALID_WORKSPACE",message="Workspace request requires application/json."},statusCode:415);
        var update=await ctx.Request.ReadFromJsonAsync<WorkspaceWrite>(ct)
            ??throw new ArgumentException("Workspace write request is required.");
        var revision=await store.SaveAsync(update,ctx.User.Identity?.Name??"loopback-dev",ct);
        return Results.Ok(new {revision});
    }
    catch(RevisionConflictException e){return Results.Conflict(new {error="WRITE_CONFLICT",message=e.Message});}
    catch(ArgumentException e){return Results.BadRequest(new {error="INVALID_WORKSPACE",message=e.Message});}
    catch(System.Text.Json.JsonException e){return Results.BadRequest(new {error="INVALID_JSON",message="Workspace request or payload JSON is invalid.",lineNumber=e.LineNumber,bytePositionInLine=e.BytePositionInLine});}
    catch(BadHttpRequestException e) when(e.StatusCode is 400 or 413)
    {return Results.Json(new{error="INVALID_WORKSPACE",message=e.StatusCode==413?"Workspace HTTP request is too large.":"Invalid workspace HTTP request body."},statusCode:e.StatusCode);}
    catch(Exception e){logger.LogError(e,"Workspace save failed");return Results.Problem(
        title:"Workspace save failed",statusCode:503);}
});
app.MapPut("/api/v1/pages",async(PageWrite input,HttpContext ctx,IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try{return Results.Ok(new {revision=await store.SavePageAsync(input,ctx.User.Identity?.Name??"loopback-dev",ct)});}
    catch(RevisionConflictException e){return Results.Conflict(new {error="WRITE_CONFLICT",message=e.Message});}
    catch(ArgumentException e){return Results.BadRequest(new {error="INVALID_PAGE",message=e.Message});}
    catch(System.Text.Json.JsonException e){return Results.BadRequest(new {error="INVALID_JSON",message=e.Message});}
    catch(Exception e){logger.LogError(e,"Page save failed");return Results.Problem(title:"Page save unavailable",statusCode:503);}
});
app.MapPost("/api/v1/projects/delete",async(ProjectDeleteWrite input,HttpContext ctx,IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        WorkspaceJson.ValidateId(input.ProjectId);
        return Results.Ok(new {revision=await store.SaveAsync(new(input.ExpectedRevision,input.Payload),ctx.User.Identity?.Name??"loopback-dev",ct,input.ProjectId)});
    }
    catch(RevisionConflictException e){return Results.Conflict(new {error="WRITE_CONFLICT",message=e.Message});}
    catch(ArgumentException e){return Results.BadRequest(new {error="INVALID_DELETE",message=e.Message});}
    catch(System.Text.Json.JsonException e){return Results.BadRequest(new {error="INVALID_JSON",message=e.Message});}
    catch(Exception e){logger.LogError(e,"Project deletion failed");return Results.Problem(title:"Project deletion unavailable",statusCode:503);}
});
app.MapGet("/api/v1/projects",async(IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try{return Results.Ok(await store.ProjectsAsync(ct));}
    catch(Exception e){logger.LogError(e,"Project index read failed");return Results.Problem(
        title:"Projects unavailable",statusCode:503);}
});
app.MapGet("/api/v1/backups",async(IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try{return Results.Ok(await store.ListBackupsAsync(ct));}
    catch(Exception e){logger.LogError(e,"Backup list failed");return Results.Problem(
        title:"Backups unavailable",statusCode:503);}
});
app.MapGet("/api/v1/backups/{id:long}",async(long id,IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        var row=await store.ReadBackupAsync(id,ct);
        return row is null?Results.NotFound():Results.Ok(row);
    }
    catch(Exception e){logger.LogError(e,"Backup read failed");return Results.Problem(
        title:"Backup unavailable",statusCode:503);}
});
app.MapPost("/api/v1/backups",async(BackupWrite input,HttpContext ctx,
    IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try{return Results.Ok(await store.CreateBackupAsync(input,ctx.User.Identity?.Name??"loopback-dev",ct));}
    catch(RevisionConflictException e){return Results.Conflict(new {error="WRITE_CONFLICT",message=e.Message});}
    catch(ArgumentException e){return Results.BadRequest(new {error="INVALID_BACKUP",message=e.Message});}
    catch(InvalidOperationException e){return Results.BadRequest(new {error="NO_SNAPSHOT",message=e.Message});}
    catch(Exception e){logger.LogError(e,"Backup failed");return Results.Problem(
        title:"Backup failed",statusCode:503);}
});
app.MapPost("/api/v1/backups/{id:long}/restore",async(long id,RestoreWrite input,HttpContext ctx,
    IPortfolioWorkspaceStore store,ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        var revision=await store.RestoreBackupAsync(id,input,ctx.User.Identity?.Name??"loopback-dev",ct);
        return Results.Ok(new {revision});
    }
    catch(RevisionConflictException e){return Results.Conflict(new {error="WRITE_CONFLICT",message=e.Message});}
    catch(KeyNotFoundException){return Results.NotFound(new {error="BACKUP_NOT_FOUND"});}
    catch(ArgumentException e){return Results.BadRequest(new {error="INVALID_RESTORE",message=e.Message});}
    catch(Exception e){logger.LogError(e,"Backup restore failed");return Results.Problem(title:"Backup restore unavailable",statusCode:503);}
});
app.MapPost("/api/v1/assets",async(HttpRequest request,IPortfolioAssetStore store,
    ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        if(!request.HasFormContentType)return Results.BadRequest(new {error="Expected multipart form"});
        var form=await request.ReadFormAsync(ct);
        var project=form["projectId"].ToString();
        var file=form.Files.GetFile("file");
        if(file is null)return Results.BadRequest(new {error="Missing file"});
        return Results.Ok(await store.AddAsync(project,file,ct));
    }
    catch(ArgumentException e){return Results.BadRequest(new {error="INVALID_ASSET",message=e.Message});}
    catch(KeyNotFoundException e){return Results.NotFound(new {error="PROJECT_NOT_FOUND",message=e.Message});}
    catch(Exception e){logger.LogError(e,"Asset upload failed");return Results.Problem(
        title:"Asset upload failed",statusCode:503);}
});
app.MapGet("/api/v1/assets/{digest}",async(string digest,IPortfolioAssetStore store,
    ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        var asset=await store.FindAsync(digest,ct);
        return asset is null?Results.NotFound():Results.File(asset.Content,asset.MediaType,
            enableRangeProcessing:true);
    }
    catch(Exception e){logger.LogError(e,"Asset lookup failed");return Results.Problem(
        title:"Asset unavailable",statusCode:503);}
});
app.MapGet("/api/v1/projects/{projectId}/assets/{digest}",async(string projectId,string digest,IPortfolioAssetStore store,
    ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        var asset=await store.FindForProjectAsync(projectId,digest,ct);
        return asset is null?Results.NotFound():Results.File(asset.Content,asset.MediaType,enableRangeProcessing:true);
    }
    catch(ArgumentException){return Results.BadRequest(new {error="INVALID_ASSET_SCOPE"});}
    catch(Exception e){logger.LogError(e,"Project scoped asset lookup failed");return Results.Problem(
        title:"Asset unavailable",statusCode:503);}
});
app.MapPost("/api/v1/transport/zip/import",async(HttpRequest request,ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        if(request.ContentType?.Split(';')[0]!="application/zip")return Results.BadRequest(new {error="Expected application/zip"});
        return Results.Ok(await ProjectZip.ImportAsync(request.Body,ct));
    }
    catch(Exception e) when(e is InvalidDataException or ArgumentException or System.Text.Json.JsonException or NotSupportedException)
    {return Results.BadRequest(new {error="INVALID_ZIP",message=e.Message});}
    catch(Exception e){logger.LogError(e,"ZIP import parsing failed");return Results.Problem(title:"ZIP import unavailable",statusCode:503);}
});
app.MapPost("/api/v1/transport/zip/export",async(HttpRequest request,ILogger<Program> logger,CancellationToken ct)=>{
    try
    {
        if(!request.HasFormContentType)return Results.BadRequest(new {error="Expected multipart form"});
        var bytes=await ProjectZip.ExportAsync(await request.ReadFormAsync(ct),ct);
        return Results.File(bytes,"application/zip","NSP_Project.zip");
    }
    catch(Exception e) when(e is InvalidDataException or ArgumentException or System.Text.Json.JsonException)
    {return Results.BadRequest(new {error="INVALID_ZIP",message=e.Message});}
    catch(Exception e){logger.LogError(e,"ZIP export failed");return Results.Problem(title:"ZIP export unavailable",statusCode:503);}
});
app.Run();
