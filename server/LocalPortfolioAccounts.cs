using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Http.Features;

namespace NSP.Portfolio.Server;

// Local accounts are an additive extension to workspace schema 3.
// Only a valid, empty Portfolio database may be provisioned with the initial account.
internal sealed class LocalPortfolioAccounts
{
    private readonly PortfolioDatabase database;
    internal const string Scheme="PortfolioLocal";
    private const string StampClaim="nsp:account-stamp";
    private const string RemoteAllowedClaim="nsp:remote-account-allowed";
    private const string SessionClaim="nsp:local-session";
    private readonly LocalSessionRegistry sessions=new(TimeProvider.System);
    private readonly LocalLoginBudget budget=new(TimeProvider.System);
    private readonly string dummyHash;
    private readonly PasswordHasher<string> hasher=new(Microsoft.Extensions.Options.Options.Create(
        new PasswordHasherOptions{IterationCount=210000}));
    internal LocalPortfolioAccounts(PortfolioDatabase database)
    {
        this.database=database;
        dummyHash=hasher.HashPassword("unknown",Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
    }
    private sealed record Account(string Name,string Hash,string Role,string Stamp);
    private sealed record LoginInput(string? UserName,string? Password);
    private sealed record ChangeInput(string? CurrentPassword,string? NewPassword);

    internal async Task InitializeAsync(CancellationToken ct)
    {
        await using var db=await database.OpenAsync(ct);
        await using var tx=await database.BeginAsync(db,ct);
        await using(var check=database.Command("SELECT count(*) FROM sqlite_master WHERE type='table' AND name='PB_User'",db,tx))
            if(Convert.ToInt32(await check.ExecuteScalarAsync(ct))!=0)
            {await tx.CommitAsync(ct);return;}
        await using(var empty=database.Command("""
            SELECT (SELECT count(*) FROM PB_Workspace)+(SELECT count(*) FROM PB_Project)
            +(SELECT count(*) FROM PB_Portfolio)+(SELECT count(*) FROM PB_Page)
            +(SELECT count(*) FROM PB_Asset)+(SELECT count(*) FROM PB_ProjectAsset)
            +(SELECT count(*) FROM PB_Backup)
            """,db,tx))
            if(Convert.ToInt64(await empty.ExecuteScalarAsync(ct))!=0)
                throw new InvalidOperationException("Local account initialization requires an empty Portfolio database.");
        await using(var ddl=database.Command("""
            CREATE TABLE PB_User(
                UserName TEXT COLLATE NOCASE NOT NULL PRIMARY KEY,
                PasswordHash TEXT NOT NULL,
                Role TEXT NOT NULL CHECK(Role IN ('manager','reader')),
                MustChangePassword INTEGER NOT NULL CHECK(MustChangePassword IN (0,1)),
                SessionStamp TEXT NOT NULL,
                Enabled INTEGER NOT NULL CHECK(Enabled IN (0,1))
            )
            """,db,tx))
            await ddl.ExecuteNonQueryAsync(ct);
        // Owner-requested initial test credential: local-only; changing it is optional.
        await using(var seed=database.Command("""
            INSERT INTO PB_User(UserName,PasswordHash,Role,MustChangePassword,SessionStamp,Enabled)
            VALUES('admin',@hash,'manager',0,@stamp,1)
            """,db,tx))
        {
            PortfolioDatabase.AddInferred(seed,"@hash",hasher.HashPassword("admin","1234"));
            PortfolioDatabase.AddInferred(seed,"@stamp",Guid.NewGuid().ToString("N"));
            await seed.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
    }

    internal async Task<bool> IsReadyAsync(CancellationToken ct)
    {
        await using var db=await database.OpenAsync(ct);
        await using var cmd=database.Command("SELECT count(*) FROM PB_User WHERE Enabled=1 AND Role='manager' AND length(PasswordHash)>0 AND length(SessionStamp)>0",db);
        return Convert.ToInt32(await cmd.ExecuteScalarAsync(ct))>0;
    }

    private async Task<Account?> FindAsync(string name,CancellationToken ct)
    {
        await using var db=await database.OpenAsync(ct);
        await using var cmd=database.Command("SELECT UserName,PasswordHash,Role,SessionStamp FROM PB_User WHERE UserName=@name AND Enabled=1",db);
        PortfolioDatabase.AddInferred(cmd,"@name",name);
        await using var row=await cmd.ExecuteReaderAsync(ct);
        return await row.ReadAsync(ct)?new Account(row.GetString(0),row.GetString(1),row.GetString(2),row.GetString(3)):null;
    }

    private bool Verify(Account? account,string? password)
    {
        if(password is not {Length:>0 and <=256})return false;
        // Perform the same configured password hashing work for unknown users.
        var result=hasher.VerifyHashedPassword(account?.Name??"unknown",account?.Hash??dummyHash,password);
        return account is not null&&result!=PasswordVerificationResult.Failed;
    }

    private static ClaimsPrincipal Principal(Account account,bool remoteAllowed,string session)=>new(new ClaimsIdentity(new[]{
        new Claim(ClaimTypes.NameIdentifier,account.Name),new Claim(ClaimTypes.Name,account.Name),
        new Claim(StampClaim,account.Stamp),new Claim(RemoteAllowedClaim,remoteAllowed?"1":"0"),
        new Claim(SessionClaim,session)
    },Scheme));

    private async Task<bool> IssueAsync(HttpContext ctx,Account account,bool remoteAllowed)
    {
        var id=sessions.Issue(account.Name,account.Stamp,remoteAllowed);
        if(id is null)return false;
        try
        {
            var previous=await ctx.AuthenticateAsync(Scheme);
            await ctx.SignInAsync(Scheme,Principal(account,remoteAllowed,id));
            if(previous.Succeeded)sessions.Revoke(previous.Principal?.FindFirstValue(SessionClaim));
            return true;
        }
        catch{sessions.Revoke(id);throw;}
    }

    private static bool SafePost(HttpContext ctx)
    {
        if(PortfolioSecurityPolicy.WriteStatus(ctx.Request)!=0||ctx.Request.ContentLength is >4096||
           !ctx.Request.HasJsonContentType())return false;
        var limit=ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
        if(limit is {IsReadOnly:false})limit.MaxRequestBodySize=4096;
        return true;
    }

    private static async Task<T?> ReadAsync<T>(HttpContext ctx) where T:class
    {
        try{return await ctx.Request.ReadFromJsonAsync<T>(cancellationToken:ctx.RequestAborted);}
        catch(System.Text.Json.JsonException){return null;}
        catch(BadHttpRequestException){return null;}
    }

    private async Task<Account?> CurrentAsync(HttpContext ctx,bool local)
    {
        var auth=await ctx.AuthenticateAsync(Scheme);
        var name=auth.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        var stamp=auth.Principal?.FindFirstValue(StampClaim);
        if(!auth.Succeeded||string.IsNullOrEmpty(name)||string.IsNullOrEmpty(stamp))return null;
        var id=auth.Principal?.FindFirstValue(SessionClaim);
        if(!sessions.Allows(id,name,stamp,local))return null;
        var account=await FindAsync(name,ctx.RequestAborted);
        if(account is null||account.Stamp!=stamp){sessions.Revoke(id);return null;}
        // Recheck after the asynchronous database lookup.
        return sessions.Allows(id,name,stamp,local)?account:null;
    }

    private async Task<Account?> ChangeAsync(Account account,string password,CancellationToken ct)
    {
        var updated=account with {Hash=hasher.HashPassword(account.Name,password),Stamp=Guid.NewGuid().ToString("N")};
        await using var db=await database.OpenAsync(ct);
        await using var cmd=database.Command("UPDATE PB_User SET PasswordHash=@hash,MustChangePassword=0,SessionStamp=@newStamp WHERE UserName=@name AND SessionStamp=@oldStamp AND Enabled=1",db);
        PortfolioDatabase.AddInferred(cmd,"@hash",updated.Hash);
        PortfolioDatabase.AddInferred(cmd,"@newStamp",updated.Stamp);
        PortfolioDatabase.AddInferred(cmd,"@name",account.Name);
        PortfolioDatabase.AddInferred(cmd,"@oldStamp",account.Stamp);
        return await cmd.ExecuteNonQueryAsync(ct)==1?updated:null;
    }

    private static async Task<PortfolioRole> Reply(HttpContext ctx,IResult result)
    {await result.ExecuteAsync(ctx);return PortfolioRole.None;}

    internal async Task<PortfolioRole> AuthorizeAsync(HttpContext ctx,bool insecureLan)
    {
        bool local=PortfolioSecurityPolicy.IsLocalRequest(ctx);
        // The existing site is HTTP-only. Do not transmit passwords or session
        // cookies over the LAN unless the owner expressly enables that policy.
        if(!local&&!insecureLan)return await Reply(ctx,Results.Text("Use localhost on the server. HTTP LAN login is disabled.",statusCode:403));
        var path=ctx.Request.Path;
        bool get=HttpMethods.IsGet(ctx.Request.Method),post=HttpMethods.IsPost(ctx.Request.Method);
        if(get&&path=="/login")
            return await Reply(ctx,AccountPage(ctx,LoginHtml));
        if(post&&path=="/api/v1/auth/login")
        {
            if(!SafePost(ctx))return await Reply(ctx,Results.BadRequest());
            if(!budget.TryAcquire(ctx))return await Reply(ctx,Results.StatusCode(429));
            var input=await ReadAsync<LoginInput>(ctx);
            if(input?.UserName is not {Length:>0 and <=128}||input.Password is not {Length:>0 and <=256})
                return await Reply(ctx,Results.BadRequest());
            var row=await FindAsync(input.UserName,ctx.RequestAborted);
            // Preserve the existing LAN protection for the public test credential,
            // without making a password change a prerequisite to local access.
            bool remoteAllowed=input.Password!="1234";
            if(!Verify(row,input.Password)||row is null||(!local&&!remoteAllowed))
                return await Reply(ctx,Results.Unauthorized());
            if(!await IssueAsync(ctx,row,remoteAllowed))return await Reply(ctx,Results.StatusCode(503));
            return await Reply(ctx,Results.Ok(new{mustChange=false}));
        }
        if(post&&path=="/api/v1/auth/logout")
        {
            if(!SafePost(ctx))return await Reply(ctx,Results.BadRequest());
            var auth=await ctx.AuthenticateAsync(Scheme);
            if(auth.Succeeded)sessions.Revoke(auth.Principal?.FindFirstValue(SessionClaim));
            await ctx.SignOutAsync(Scheme);
            return await Reply(ctx,Results.Ok());
        }
        var account=await CurrentAsync(ctx,local);
        if(account is null)
            return await Reply(ctx,get&&(path=="/"||path=="/account")?Results.Redirect("/login"):Results.Unauthorized());
        if(get&&path=="/account")
            return await Reply(ctx,AccountPage(ctx,AccountHtml));
        if(post&&path=="/api/v1/auth/password")
        {
            if(!SafePost(ctx))return await Reply(ctx,Results.BadRequest());
            if(!budget.TryAcquire(ctx))return await Reply(ctx,Results.StatusCode(429));
            var input=await ReadAsync<ChangeInput>(ctx);
            if(input?.NewPassword is not {Length:>=12 and <=256}||input.NewPassword==input.CurrentPassword||
                input.NewPassword=="1234"||!Verify(account,input.CurrentPassword))
                return await Reply(ctx,Results.BadRequest());
            var updated=await ChangeAsync(account,input.NewPassword,ctx.RequestAborted);
            if(updated is null)return await Reply(ctx,Results.Conflict());
            sessions.RevokeAccount(updated.Name);
            if(!await IssueAsync(ctx,updated,true))
            {
                // Password changed, but a new session could not be issued.
                await ctx.SignOutAsync(Scheme);
                return await Reply(ctx,Results.Ok(new{reauthenticate=true}));
            }
            return await Reply(ctx,Results.Ok());
        }
        // The legacy MustChangePassword column is retained for schema compatibility
        // but no longer controls login or access for any role.
        // Preserve the authenticated ticket's identity and session ID.
        // Role is always resolved from the current database account.
        ctx.User=(await ctx.AuthenticateAsync(Scheme)).Principal!;
        return account.Role=="manager"?PortfolioRole.Manager:PortfolioRole.Reader;
    }

    internal static string AddAccountLink(string html,string userName)
    {
        var accountName=System.Net.WebUtility.HtmlEncode(userName);
        if(html.Contains("id=\"portfolio-root\"",StringComparison.Ordinal))
            return html.Replace("</head>","<meta name=\"nsp-local-account\" content=\""+accountName+"\"></head>",StringComparison.Ordinal);
        var link="<a href=\"./account\" data-nsp-local-account=\""+accountName+"\" style=\"position:fixed;bottom:8px;right:8px;z-index:2147483647;background:#fff;color:#123;padding:6px;border:1px solid #789;border-radius:4px;font:12px Tahoma,sans-serif\">حساب کاربری</a>";
        int index=html.LastIndexOf("</body>",StringComparison.OrdinalIgnoreCase);
        return index<0?html+link:html.Insert(index,link);
    }

    private static IResult AccountPage(HttpContext ctx,string html)
    {
        var nonce=Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));
        ctx.Response.Headers["Content-Security-Policy"]="default-src 'none'; script-src 'nonce-"+nonce+
            "' 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'";
        return Results.Content(html.Replace("<script>","<script nonce=\""+nonce+"\">",StringComparison.Ordinal),"text/html; charset=utf-8");
    }

    private static string AccountShell(bool login)=>"""
<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>NSP Portfolio — Account</title><style>body{margin:0;background:#f3f6fa;font-family:Tahoma,Arial,sans-serif}</style></head>
<body><div id="portfolio-account-root" data-screen="SCREEN" data-version="APPVERSION"><p role="status">Loading Portfolio Builder…</p></div><script type="module" src="./portfolio-ui/portfolio-account.js"></script><noscript>Enable JavaScript to use Portfolio Builder.</noscript></body></html>
""".Replace("APPVERSION",typeof(LocalPortfolioAccounts).Assembly.GetName().Version!.Major.ToString(),StringComparison.Ordinal).Replace("SCREEN",login?"login":"account",StringComparison.Ordinal);
    private static readonly string LoginHtml=AccountShell(true);
    private static readonly string AccountHtml=AccountShell(false);
}
