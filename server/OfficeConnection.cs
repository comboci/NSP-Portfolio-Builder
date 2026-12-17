using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;

namespace NSP.Portfolio.Server;

// A single, manager-configured Office connection. Credentials never enter the
// workspace, browser storage, response payloads or deployment manifest.
internal sealed class OfficeConnection(IHttpClientFactory clients,IConfiguration configuration,string dataRoot)
{
    internal sealed record Input(string? BaseUrl,string? UserName,string? Password,string? ExpectedConnectionId=null);
    private sealed record Stored(string BaseUrl,string UserName,string ProtectedPassword,string? SourceGeneration=null);
    private sealed record Credentials(Uri BaseUri,string UserName,string Password,string Bearer,string? SourceGeneration=null);
    private readonly byte[] transientGeneration=RandomNumberGenerator.GetBytes(32);
    internal sealed class SourceChangedException():InvalidOperationException("Office connection changed; reload the schema or refresh the data snapshot.") { }
    // No password hash, username, URL or generation key is exposed as a source ID.
    // The secret generation is stored alongside the protected configuration, not
    // in the workspace. HMAC also covers changes to credentials made outside Save.
    private string SourceId(Credentials credential)
    {
        byte[] key=transientGeneration;
        if(credential.SourceGeneration is not null)
        {
            if(credential.SourceGeneration.Length!=64||!credential.SourceGeneration.All(char.IsAsciiHexDigit))
                throw new InvalidOperationException("Invalid Office connection generation; reconfigure the connection.");
            key=Convert.FromHexString(credential.SourceGeneration);
        }
        byte[] input=JsonSerializer.SerializeToUtf8Bytes(new[]{credential.BaseUri.AbsoluteUri,credential.UserName,credential.Password,credential.Bearer});
        try{return Convert.ToHexString(HMACSHA256.HashData(key,input)).ToLowerInvariant();}
        finally{CryptographicOperations.ZeroMemory(input);if(!ReferenceEquals(key,transientGeneration))CryptographicOperations.ZeroMemory(key);}
    }
    private static readonly JsonSerializerOptions JsonOptions=new(JsonSerializerDefaults.Web);
    private readonly SemaphoreSlim gate=new(1,1);
    private IDataProtectionProvider? protection;
    private Credentials? activeCredentials;
    private Session? activeSession;
    private readonly Dictionary<(Uri,string),DateTimeOffset> rejectedLogins=new();
    private int queuedOperations;
    internal sealed class OfficeTimeoutException():TimeoutException("Office operation exceeded its deadline.") { }
    internal sealed class OfficeBusyException():InvalidOperationException("Office request queue is full; retry manually.") { }
    private string lastStatus="Not tested";
    private string? lastStatusSource;

    internal static bool LocalPeer(HttpContext context)=>PortfolioSecurityPolicy.IsLocalRequest(context);
    private bool AllowLanCredentials=>configuration.GetValue("Portfolio:OfficeConnection:AllowInsecureLanCredentials",false);
    internal bool MayConfigure(HttpContext context)=>context.Request.IsHttps||LocalPeer(context)||AllowLanCredentials;
    private static bool PrivateLiteral(string host)
    {
        if(!IPAddress.TryParse(host.Trim('[',']'),out var address))return false;
        if(address.IsIPv4MappedToIPv6)address=address.MapToIPv4();
        var bytes=address.GetAddressBytes();
        return bytes.Length==4&&(bytes[0]==10||bytes[0]==172&&bytes[1]>=16&&bytes[1]<=31||bytes[0]==192&&bytes[1]==168);
    }
    private Uri ValidateUrl(string? value)
    {
        if(value is not {Length:>0 and <=512}||!Uri.TryCreate(value.Trim(),UriKind.Absolute,out var uri)||
            uri.Scheme is not ("http" or "https")||uri.UserInfo.Length!=0||uri.Query.Length!=0||uri.Fragment.Length!=0||
            string.IsNullOrEmpty(uri.Host)||uri.AbsolutePath.Contains('\\')||
            uri.AbsolutePath.Split('/').Any(s=>s.Equals("api",StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Enter the Office application root, without /api, credentials, query or fragment.");
        var root=new Uri(uri.AbsoluteUri.TrimEnd('/')+"/");
        var allowed=configuration.GetSection("Portfolio:OfficeConnection:AllowedBaseUrls").Get<string[]>()??[];
        bool explicitlyAllowed=allowed.Any(s=>Uri.TryCreate(s,UriKind.Absolute,out var u)&&
            string.Equals(u.AbsoluteUri.TrimEnd('/'),root.AbsoluteUri.TrimEnd('/'),StringComparison.Ordinal));
        if(!root.IsLoopback&&!PrivateLiteral(root.Host)&&!explicitlyAllowed)
            throw new InvalidOperationException("Use localhost, a private IPv4 address or an administrator-approved Office URL.");
        if(root.Scheme=="http"&&!root.IsLoopback&&!configuration.GetValue("Portfolio:OfficeConnection:AllowInsecureHttpLan",false))
            throw new InvalidOperationException("HTTP to a remote Office server requires explicit server-side LAN opt-in. Use HTTPS or localhost.");
        return root;
    }
    private string Folder(bool create)
    {
        if(!Path.IsPathFullyQualified(dataRoot))throw new InvalidOperationException("A dedicated server DataRoot is required for connection settings.");
        var dir=Path.Combine(dataRoot,"office-connection");
        if(create)Directory.CreateDirectory(dir);
        if(Directory.Exists(dir))
        {
            if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new InvalidOperationException("Connection storage cannot be a link.");
            if(!OperatingSystem.IsWindows())File.SetUnixFileMode(dir,UnixFileMode.UserRead|UnixFileMode.UserWrite|UnixFileMode.UserExecute);
        }
        return dir;
    }
    private string ConfigPath(bool create)=>Path.Combine(Folder(create),"connection.json");
    private IDataProtector Protector()
    {
        if(protection is null)
        {
            var dir=new DirectoryInfo(Path.Combine(Folder(true),"keys"));dir.Create();
            if((dir.Attributes&FileAttributes.ReparsePoint)!=0)throw new InvalidOperationException("Connection key storage cannot be a link.");
            if(!OperatingSystem.IsWindows())File.SetUnixFileMode(dir.FullName,UnixFileMode.UserRead|UnixFileMode.UserWrite|UnixFileMode.UserExecute);
            protection=DataProtectionProvider.Create(dir,b=>{
                b.SetApplicationName("NSP.Portfolio.OfficeConnection");
                if(OperatingSystem.IsWindows())b.ProtectKeysWithDpapi(protectToLocalMachine:true);
            });
        }
        return protection.CreateProtector("OfficeConnection.Password.v1");
    }
    private Stored? ReadStored()
    {
        if(!Path.IsPathFullyQualified(dataRoot))return null;
        var file=ConfigPath(false);
        if(!File.Exists(file))return null;
        if((File.GetAttributes(file)&FileAttributes.ReparsePoint)!=0||new FileInfo(file).Length>65536)
            throw new InvalidOperationException("Invalid connection settings storage.");
        return JsonSerializer.Deserialize<Stored>(File.ReadAllBytes(file),JsonOptions)
            ??throw new InvalidOperationException("Invalid connection settings.");
    }
    private Credentials? ReadCredentials()=>ReadCredentials(ReadStored());
    private Credentials? ReadCredentials(Stored? saved)
    {
        if(saved is not null)
        {
            try{return new(ValidateUrl(saved.BaseUrl),saved.UserName,Protector().Unprotect(saved.ProtectedPassword),"",saved.SourceGeneration);}
            catch(System.Security.Cryptography.CryptographicException){throw new InvalidOperationException("Office credentials cannot be decrypted; reconfigure the connection.");}
        }
        var url=configuration["Portfolio:OfficeConnection:BaseUrl"]??"";
        if(string.IsNullOrWhiteSpace(url))url=configuration["Portfolio:HotelSource:BaseUrl"]??"";
        if(string.IsNullOrWhiteSpace(url))return null;
        return new(ValidateUrl(url),configuration["Portfolio:OfficeConnection:UserName"]??"",
            configuration["Portfolio:OfficeConnection:Password"]??"",configuration["Portfolio:HotelSource:BearerToken"]??"");
    }
    private Credentials Resolve(Input input)
    {
        var uri=ValidateUrl(input.BaseUrl);
        var name=input.UserName?.Trim()??"";
        if(name.Length is 0 or >128||name.Any(char.IsControl))throw new InvalidOperationException("Enter a valid Office user name.");
        var password=input.Password??"";
        if(password.Length==0)
        {
            var existing=ReadCredentials();
            // A saved password may never be sent to a different server/user.
            if(existing is null||existing.BaseUri!=uri||existing.UserName!=name)
                throw new InvalidOperationException("Enter the password for the new server or user.");
            password=existing.Password;
        }
        if(password.Length is 0 or >512)throw new InvalidOperationException("Enter a valid Office password.");
        return new(uri,name,password,"",Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant());
    }
    // A single gate protects credentials and cookie ownership. Bound both
    // pending callers and total elapsed operation time (including the queue).
    private async Task<T> UnderGate<T>(TimeSpan budget,CancellationToken caller,Func<CancellationToken,Task<T>> action)
    {
        if(Interlocked.Increment(ref queuedOperations)>32)
        {
            Interlocked.Decrement(ref queuedOperations);
            throw new OfficeBusyException();
        }
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(caller);
        deadline.CancelAfter(budget);
        bool acquired=false;
        try
        {
            await gate.WaitAsync(deadline.Token);acquired=true;
            deadline.Token.ThrowIfCancellationRequested();
            return await action(deadline.Token);
        }
        catch(OperationCanceledException) when(!caller.IsCancellationRequested&&deadline.IsCancellationRequested)
        {throw new OfficeTimeoutException();}
        finally{if(acquired)gate.Release();Interlocked.Decrement(ref queuedOperations);}
    }
    internal static string RequireIdentity(string? id)
    {
        if(id is not {Length:64}||!id.All(c=>c is >= '0' and <= '9' or >= 'a' and <= 'f'))
            throw new ArgumentException("A valid Office connection identity is required; reconnect first.");
        return id;
    }
    internal Task<object> Status(CancellationToken ct)=>UnderGate<object>(TimeSpan.FromSeconds(15),ct,token=>
    {
            var saved=ReadStored();
            var credential=ReadCredentials(saved);
            var url=credential?.BaseUri.AbsoluteUri??"";
            var id=credential is null?null:SourceId(credential);
            token.ThrowIfCancellationRequested();
            return Task.FromResult<object>(new{baseUrl=url,userName=credential?.UserName??"",
                connectionId=id,
                passwordSet=saved is not null||!string.IsNullOrEmpty(configuration["Portfolio:OfficeConnection:Password"]),
                configured=credential is not null,status=id==lastStatusSource?lastStatus:"Not tested",allowInsecureHttpLan=configuration.GetValue("Portfolio:OfficeConnection:AllowInsecureHttpLan",false),
                allowInsecureLanCredentials=AllowLanCredentials});
    });
    private static string RequestFailure(HttpRequestException e)=>e.StatusCode switch
    {
        HttpStatusCode.Unauthorized=>"HTTP 401: credentials or session rejected",
        HttpStatusCode.Forbidden=>"HTTP 403: permission or account access denied",
        HttpStatusCode.NotFound=>"HTTP 404: check the application URL and Office API version",
        HttpStatusCode.TooManyRequests=>"HTTP 429: login rate limit",
        null=>"Office server unreachable; check host, port and IIS",
        _=>"HTTP "+(int)e.StatusCode.Value
    };
    internal Task<object> TestOrSave(Input input,bool save,CancellationToken caller)
        =>UnderGate<object>(TimeSpan.FromSeconds(120),caller,async ct=>
        {
            // Configuration saves use compare-and-swap on the observed source.
            // Test-only never publishes a candidate or changes the live session.
            var prior=save?ReadCredentials():null;
            if(save)
            {
                if(input.ExpectedConnectionId is not null)RequireIdentity(input.ExpectedConnectionId);
                if((prior is null?null:SourceId(prior))!=input.ExpectedConnectionId)
                    throw new SourceChangedException();
            }
            var candidate=Resolve(input);
            using var client=clients.CreateClient("Office");
            Session session;
            try{session=await Login(client,candidate,ct);}
            catch(HttpRequestException e){throw new InvalidOperationException("Office login: "+RequestFailure(e),e);}
            catch(OperationCanceledException) when(!ct.IsCancellationRequested){throw new InvalidOperationException("Office login timed out; check the server and port.");}
            var checks=new[]{
                await session.Probe("projects",ct),
                await session.Probe("persons",ct),
                await session.Probe("companies",ct)
            };
            bool projects=checks[0].Ok,persons=checks[1].Ok,companies=checks[2].Ok,parties=persons||companies;
            if(!projects&&!parties)throw new InvalidOperationException("Office login and session verified. Query API unavailable: "+
                string.Join("; ",checks.Select(c=>c.Entity+": "+c.Detail)));
            ct.ThrowIfCancellationRequested();
            if(save)
            {
                if(ReadCredentials()!=prior)throw new SourceChangedException();
                var stored=new Stored(candidate.BaseUri.AbsoluteUri,candidate.UserName,Protector().Protect(candidate.Password),candidate.SourceGeneration);
                var file=ConfigPath(true);var temporary=file+"."+Guid.NewGuid().ToString("N")+".tmp";
                try{File.WriteAllBytes(temporary,JsonSerializer.SerializeToUtf8Bytes(stored,JsonOptions));
                    if(!OperatingSystem.IsWindows())File.SetUnixFileMode(temporary,UnixFileMode.UserRead|UnixFileMode.UserWrite);
                    ct.ThrowIfCancellationRequested();
                    File.Move(temporary,file,overwrite:true);}
                finally{if(File.Exists(temporary))File.Delete(temporary);}
                ClearSession();lastStatus="Connected";lastStatusSource=session.SourceId;
            }
            return new{status="Connected",saved=save,connectionId=save?session.SourceId:null,authenticated=true,projects,persons,companies,parties,
                supportsRelated=projects&&checks[0].SupportsRelated,checks};
        });

    internal Task<T> Run<T>(Func<Session,CancellationToken,Task<T>> action,CancellationToken caller,
        string? expectedSource=null,TimeSpan? budget=null)
        =>UnderGate(budget??TimeSpan.FromSeconds(90),caller,async ct=>
    {
        var credential=ReadCredentials()??throw new InvalidOperationException("Office connection is not configured.");
        // Reject stale callers before sending credentials or any upstream query.
        if(expectedSource is not null&&SourceId(credential)!=RequireIdentity(expectedSource))
            throw new SourceChangedException();
        try
        {
            for(int attempt=0;;attempt++)
            {
                ct.ThrowIfCancellationRequested();
                if(activeSession is null||activeCredentials!=credential)
                {
                    ClearSession();
                    var client=clients.CreateClient("Office");
                    try{activeSession=await Login(client,credential,ct);activeCredentials=credential;}
                    catch{client.Dispose();throw;}
                }
                var session=activeSession??throw new InvalidOperationException("Office session is unavailable.");
                try
                {
                    var value=await action(session,ct);
                    try
                    {
                        ct.ThrowIfCancellationRequested();
                        // Environment reload or an externally replaced connection
                        // file must not publish the response from the old source.
                        if(ReadCredentials()!=credential)throw new SourceChangedException();
                    }
                    catch{if(value is IDisposable disposable)disposable.Dispose();throw;}
                    lastStatus="Connected";lastStatusSource=session.SourceId;return value;
                }
                catch(HttpRequestException e) when(e.StatusCode==HttpStatusCode.Unauthorized)
                {
                    ClearSession();
                    // Only the read-only logical action may be replayed once
                    // after verified cookie login. No automatic retry of 403,
                    // timeout, transport failure or bearer credentials.
                    if(attempt!=0||credential.UserName.Length==0)throw;
                    if(ReadCredentials()!=credential)throw new SourceChangedException();
                }
            }
        }
        catch(SourceChangedException){ClearSession();throw;}
        catch(OperationCanceledException) when(caller.IsCancellationRequested){throw;}
        catch{lastStatus="Unavailable";lastStatusSource=SourceId(credential);throw;}
    });
    private void ClearSession(){activeSession?.Dispose();activeSession=null;activeCredentials=null;}
    private static (long Id,string Name) VerifyDesktop(JsonElement identity)
    {
        OfficeDataContract.Object(identity);
        if(!identity.TryGetProperty("surface",out var surface)||surface.ValueKind!=JsonValueKind.String||surface.GetString()!="desktop"||
           !identity.TryGetProperty("mustChangePassword",out var changed)||changed.ValueKind!=JsonValueKind.False||
           identity.TryGetProperty("projectPartyMigrationBlocking",out var migration)&&migration.ValueKind!=JsonValueKind.False||
           !identity.TryGetProperty("id",out var id)||id.ValueKind!=JsonValueKind.Number||!id.TryGetInt64(out long userId)||userId<=0||
           !identity.TryGetProperty("username",out var name)||name.ValueKind!=JsonValueKind.String||name.GetString() is not {Length:>0 and <=128})
            throw new InvalidOperationException("Office requires a valid desktop session with no blocking account action.");
        return (userId,name.GetString()!);
    }
    private async Task<Session> Login(HttpClient client,Credentials credential,CancellationToken ct)
    {
        var session=new Session(client,credential.BaseUri,credential.Bearer,SourceId(credential));
        if(credential.UserName.Length==0)
        {
            if(credential.Bearer.Length==0)throw new InvalidOperationException("Configure Office username and password.");
            return session; // Legacy environment-only adapter; new Office expects cookies.
        }
        if(credential.Password.Length==0)throw new InvalidOperationException("Configure Office username and password.");
        var loginKey=(credential.BaseUri,credential.UserName);
        var now=DateTimeOffset.UtcNow;
        foreach(var expired in rejectedLogins.Where(x=>x.Value<=now).Select(x=>x.Key).ToArray())rejectedLogins.Remove(expired);
        if(rejectedLogins.ContainsKey(loginKey))throw new InvalidOperationException("An Office login was recently rejected. Retry shortly.");
        if(rejectedLogins.Count>=128)throw new OfficeBusyException();
        try
        {
            using var doc=await session.Login(credential.UserName,credential.Password,ct);
            var loggedIn=VerifyDesktop(doc.RootElement);
            if(!loggedIn.Name.Equals(credential.UserName,StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Office login returned a different account.");
            using var identity=await session.Json("api/v1/auth/me",HttpMethod.Get,null,ct);
            if(VerifyDesktop(identity.RootElement)!=loggedIn)
                throw new InvalidOperationException("Office session identity differs from login.");
            return session;
        }
        catch(OperationCanceledException) when(ct.IsCancellationRequested){throw;}
        catch{rejectedLogins[loginKey]=DateTimeOffset.UtcNow.AddSeconds(4);throw;}
    }
    internal sealed class Session(HttpClient client,Uri root,string bearer,string sourceId):IDisposable
    {
        internal string SourceId=>sourceId;
        internal void RequireSource(string? expected)
        {
            if(expected is not null&&!string.Equals(RequireIdentity(expected),SourceId,StringComparison.Ordinal))
                throw new SourceChangedException();
        }
        private readonly CookieContainer cookies=new();
        private Uri Target(string relative)
        {
            var path=relative.Split('?')[0];
            if(!path.StartsWith("api/v1/",StringComparison.Ordinal)||relative.Contains('\\')||relative.Contains('#')||
               path.Contains('%')||path.Split('/').Any(s=>s is "." or ".."))
                throw new InvalidOperationException("Invalid Office endpoint.");
            var target=new Uri(root,relative);
            if(!root.IsBaseOf(target)||!string.Equals(root.GetLeftPart(UriPartial.Authority),target.GetLeftPart(UriPartial.Authority),StringComparison.OrdinalIgnoreCase)||
               !target.AbsolutePath.StartsWith(root.AbsolutePath+"api/v1/",StringComparison.Ordinal))
                throw new InvalidOperationException("Office endpoint escaped configured application root.");
            return target;
        }
        private async Task<(byte[] Bytes,string? ContentType)> Send(string relative,HttpMethod method,object? body,int limit,CancellationToken ct,bool login=false)
        {
            var target=Target(relative);
            using var request=new HttpRequestMessage(method,target);
            if(body is not null)request.Content=JsonContent.Create(body,options:JsonOptions);
            if(method!=HttpMethod.Get)request.Headers.TryAddWithoutValidation("Origin",root.GetLeftPart(UriPartial.Authority));
            if(!login)
            {
                var cookie=cookies.GetCookieHeader(target);
                if(cookie.Length>0)request.Headers.TryAddWithoutValidation("Cookie",cookie);
                else if(bearer.Length>0)request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",bearer);
            }
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);timeout.CancelAfter(TimeSpan.FromSeconds(20));
            try
            {
            using var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,timeout.Token);
            if(!response.IsSuccessStatusCode)throw new HttpRequestException("Office HTTP "+(int)response.StatusCode,null,response.StatusCode);
            // Office can renew its session cookie during an ordinary read.
            if(response.Headers.TryGetValues("Set-Cookie",out var values))
                foreach(var value in values)cookies.SetCookies(target,value);
            if(response.Content.Headers.ContentLength is long size&&size>limit)throw new InvalidDataException("Office response exceeds the allowed size.");
            await using var input=await response.Content.ReadAsStreamAsync(timeout.Token);using var output=new MemoryStream();
            var buffer=new byte[16384];int count;
            while((count=await input.ReadAsync(buffer,timeout.Token))>0)
            {if(output.Length+count>limit)throw new InvalidDataException("Office response exceeds the allowed size.");await output.WriteAsync(buffer.AsMemory(0,count),timeout.Token);}
            timeout.Token.ThrowIfCancellationRequested();
            return (output.ToArray(),response.Content.Headers.ContentType?.MediaType);
            }
            catch(OperationCanceledException) when(!ct.IsCancellationRequested&&timeout.IsCancellationRequested)
            {throw new OfficeTimeoutException();}
        }
        private static JsonDocument ParseJson((byte[] Bytes,string? ContentType) result)
        {
            if(result.ContentType is not string type||
               !(type.Equals("application/json",StringComparison.OrdinalIgnoreCase)||type.EndsWith("+json",StringComparison.OrdinalIgnoreCase)))
                throw new InvalidDataException("Office returned a non-JSON response.");
            return JsonDocument.Parse(result.Bytes,new JsonDocumentOptions{MaxDepth=64});
        }
        internal async Task<JsonDocument> Login(string username,string password,CancellationToken ct)
        {
            var result=await Send("api/v1/auth/login",HttpMethod.Post,new{username,password,surface="desktop"},262144,ct,true);
            if(!cookies.GetCookies(Target("api/v1/auth/me")).Cast<Cookie>().Any(c=>c.Name=="NSPOffice.Auth")&&
               !cookies.GetCookies(Target("api/v1/auth/me")).Cast<Cookie>().Any(c=>c.Name.StartsWith("NSPOffice.AuthC",StringComparison.Ordinal)))
                throw new InvalidOperationException("Office did not issue its authentication cookie.");
            return ParseJson(result);
        }
        internal async Task<JsonDocument> Json(string path,HttpMethod method,object? body,CancellationToken ct)
        {
            var result=await Send(path,method,body,4*1024*1024,ct);return ParseJson(result);
        }
        internal Task<(byte[] Bytes,string? ContentType)> Image(string path,CancellationToken ct)=>Send(path,HttpMethod.Get,null,10*1024*1024,ct);
        internal sealed record ProbeResult(string Entity,bool Ok,string Detail,bool SupportsRelated=false);
        internal async Task<ProbeResult> Probe(string entity,CancellationToken ct)
        {
            var stage="schema";
            try
            {
                var endpoint="api/v1/portfolio/query/"+entity;
                using var schema=await Json(endpoint+"/schema?includeOptions=false",HttpMethod.Get,null,ct);
                var s=schema.RootElement;
                OfficeQuerySource.ValidateSchema(s,entity);
                bool related=s.TryGetProperty("supportsRelated",out var support)&&support.ValueKind==JsonValueKind.True;
                stage="read query";
                // A one-row read checks the real endpoint/DB; never return that row in connection diagnostics.
                using var read=await Json(endpoint,HttpMethod.Post,new{sort="id",page=1,pageSize=1},ct);
                var r=read.RootElement;
                if(entity=="projects")_=OfficeQuerySource.HasAnyProject(r);
                else _=OfficeQuerySource.Verify(r,entity,1,1);
                var missing=OfficeQuerySource.MissingOptionalFields(s,entity);
                return new(entity,true,"Schema and read query verified"+(missing.Length>0?"; optional display fields unavailable: "+string.Join(", ",missing):""),related);
            }
            catch(HttpRequestException e){return new(entity,false,stage+": "+RequestFailure(e));}
            catch(OfficeTimeoutException){return new(entity,false,stage+": timed out");}
            catch(Exception e) when(e is JsonException or InvalidDataException or InvalidOperationException or KeyNotFoundException or FormatException)
            {return new(entity,false,stage+": invalid or incompatible Office response");}
        }
        public void Dispose()=>client.Dispose();
    }
}
