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
    internal sealed record Input(string? BaseUrl,string? UserName,string? Password);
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
    private DateTimeOffset nextLoginUtc;
    private string lastStatus="Not tested";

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
    private Credentials? ReadCredentials()
    {
        var saved=ReadStored();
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
    internal async Task<object> Status(CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        try
        {
            var saved=ReadStored();
            var url=saved?.BaseUrl??configuration["Portfolio:OfficeConnection:BaseUrl"];
            if(string.IsNullOrWhiteSpace(url))url=configuration["Portfolio:HotelSource:BaseUrl"]??"";
            var credential=ReadCredentials();
            return new{baseUrl=url,userName=saved?.UserName??configuration["Portfolio:OfficeConnection:UserName"]??"",
                connectionId=credential is null?null:SourceId(credential),
                passwordSet=saved is not null||!string.IsNullOrEmpty(configuration["Portfolio:OfficeConnection:Password"]),
                configured=!string.IsNullOrWhiteSpace(url),status=lastStatus,allowInsecureHttpLan=configuration.GetValue("Portfolio:OfficeConnection:AllowInsecureHttpLan",false),
                allowInsecureLanCredentials=AllowLanCredentials};
        }
        finally{gate.Release();}
    }
    private static string RequestFailure(HttpRequestException e)=>e.StatusCode switch
    {
        HttpStatusCode.Unauthorized=>"HTTP 401: credentials or session rejected",
        HttpStatusCode.Forbidden=>"HTTP 403: permission or account access denied",
        HttpStatusCode.NotFound=>"HTTP 404: check the application URL and Office API version",
        HttpStatusCode.TooManyRequests=>"HTTP 429: login rate limit",
        null=>"Office server unreachable; check host, port and IIS",
        _=>"HTTP "+(int)e.StatusCode.Value
    };
    internal async Task<object> TestOrSave(Input input,bool save,CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        try
        {
            var candidate=Resolve(input);
            using var client=clients.CreateClient("Office");
            Session session;
            try{session=await Login(client,candidate,ct);}
            catch(HttpRequestException e){throw new InvalidOperationException("Office login: "+RequestFailure(e),e);}
            catch(OperationCanceledException) when(!ct.IsCancellationRequested){throw new InvalidOperationException("Office login timed out; check the server and port.");}
            try
            {
                using var identity=await session.Json("api/v1/auth/me",HttpMethod.Get,null,ct);
                if(!identity.RootElement.TryGetProperty("surface",out var surface)||surface.GetString()!="desktop"||
                    identity.RootElement.TryGetProperty("mustChangePassword",out var changed)&&changed.ValueKind==JsonValueKind.True)
                    throw new InvalidOperationException("Office session is not an eligible desktop session.");
            }
            catch(HttpRequestException e){throw new InvalidOperationException("Office session verification: "+RequestFailure(e),e);}
            catch(OperationCanceledException) when(!ct.IsCancellationRequested){throw new InvalidOperationException("Office session verification timed out.");}
            var checks=new[]{
                await session.Probe("projects",ct),
                await session.Probe("persons",ct),
                await session.Probe("companies",ct)
            };
            bool projects=checks[0].Ok,persons=checks[1].Ok,companies=checks[2].Ok,parties=persons||companies;
            if(!projects&&!parties)throw new InvalidOperationException("Office login and session verified. Query API unavailable: "+
                string.Join("; ",checks.Select(c=>c.Entity+": "+c.Detail)));
            if(save)
            {
                var stored=new Stored(candidate.BaseUri.AbsoluteUri,candidate.UserName,Protector().Protect(candidate.Password),candidate.SourceGeneration);
                var file=ConfigPath(true);var temporary=file+"."+Guid.NewGuid().ToString("N")+".tmp";
                try{File.WriteAllBytes(temporary,JsonSerializer.SerializeToUtf8Bytes(stored,JsonOptions));
                    if(!OperatingSystem.IsWindows())File.SetUnixFileMode(temporary,UnixFileMode.UserRead|UnixFileMode.UserWrite);
                    File.Move(temporary,file,overwrite:true);}
                finally{if(File.Exists(temporary))File.Delete(temporary);}
                activeSession?.Dispose();activeSession=null;activeCredentials=null;lastStatus="Connected";
            }
            return new{status="Connected",saved=save,connectionId=save?session.SourceId:null,authenticated=true,projects,persons,companies,parties,
                supportsRelated=projects&&checks[0].SupportsRelated,checks};
        }
        finally{gate.Release();}
    }
    internal async Task<T> Run<T>(Func<Session,Task<T>> action,CancellationToken ct)
    {
        await gate.WaitAsync(ct);
        try
        {
            var credential=ReadCredentials()??throw new InvalidOperationException("Office connection is not configured.");
            for(int attempt=0;;attempt++)
            {
                if(activeSession is null||activeCredentials!=credential)
                {
                    activeSession?.Dispose();activeSession=null;activeCredentials=null;
                    var client=clients.CreateClient("Office");
                    try{activeSession=await Login(client,credential,ct);activeCredentials=credential;}
                    catch{client.Dispose();throw;}
                }
                var session=activeSession??throw new InvalidOperationException("Office session is unavailable.");
                try{var value=await action(session);lastStatus="Connected";return value;}
                catch(HttpRequestException e) when(e.StatusCode==HttpStatusCode.Unauthorized&&attempt==0&&credential.UserName.Length>0)
                {session.Dispose();activeSession=null;activeCredentials=null;}
            }
        }
        catch(SourceChangedException){throw;}
        catch{lastStatus="Unavailable";throw;}
        finally{gate.Release();}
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
        if(DateTimeOffset.UtcNow<nextLoginUtc)throw new InvalidOperationException("An Office login was recently rejected. Retry shortly.");
        try
        {
            using var doc=await session.Login(credential.UserName,credential.Password,ct);
            if(!doc.RootElement.TryGetProperty("surface",out var surface)||surface.GetString()!="desktop"||
               doc.RootElement.TryGetProperty("mustChangePassword",out var changed)&&changed.ValueKind==JsonValueKind.True)
                throw new InvalidOperationException("Office requires a valid desktop session and completed password change.");
            return session;
        }
        catch{nextLoginUtc=DateTimeOffset.UtcNow.AddSeconds(4);throw;}
    }
    internal sealed class Session(HttpClient client,Uri root,string bearer,string sourceId):IDisposable
    {
        internal string SourceId=>sourceId;
        internal void RequireSource(string? expected)
        {
            if(expected is not null&&!string.Equals(expected,SourceId,StringComparison.Ordinal))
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
            using var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,timeout.Token);
            if(!response.IsSuccessStatusCode)throw new HttpRequestException("Office HTTP "+(int)response.StatusCode,null,response.StatusCode);
            if(login&&response.Headers.TryGetValues("Set-Cookie",out var values))
                foreach(var value in values)cookies.SetCookies(target,value);
            if(response.Content.Headers.ContentLength is long size&&size>limit)throw new InvalidDataException("Office response exceeds the allowed size.");
            await using var input=await response.Content.ReadAsStreamAsync(timeout.Token);using var output=new MemoryStream();
            var buffer=new byte[16384];int count;
            while((count=await input.ReadAsync(buffer,timeout.Token))>0)
            {if(output.Length+count>limit)throw new InvalidDataException("Office response exceeds the allowed size.");await output.WriteAsync(buffer.AsMemory(0,count),timeout.Token);}
            return (output.ToArray(),response.Content.Headers.ContentType?.MediaType);
        }
        internal async Task<JsonDocument> Login(string username,string password,CancellationToken ct)
        {
            var result=await Send("api/v1/auth/login",HttpMethod.Post,new{username,password,surface="desktop"},262144,ct,true);
            if(!cookies.GetCookies(Target("api/v1/auth/me")).Cast<Cookie>().Any(c=>c.Name=="NSPOffice.Auth")&&
               !cookies.GetCookies(Target("api/v1/auth/me")).Cast<Cookie>().Any(c=>c.Name.StartsWith("NSPOffice.AuthC",StringComparison.Ordinal)))
                throw new InvalidOperationException("Office did not issue its authentication cookie.");
            return JsonDocument.Parse(result.Bytes);
        }
        internal async Task<JsonDocument> Json(string path,HttpMethod method,object? body,CancellationToken ct)
        {
            var result=await Send(path,method,body,4*1024*1024,ct);return JsonDocument.Parse(result.Bytes);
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
                if(s.GetProperty("version").GetInt32()!=1||s.GetProperty("entity").GetString()!=entity||
                    s.GetProperty("fields").ValueKind!=JsonValueKind.Array||s.GetProperty("fields").GetArrayLength()==0)
                    throw new InvalidDataException("Unsupported query schema.");
                bool related=s.TryGetProperty("supportsRelated",out var support)&&support.ValueKind==JsonValueKind.True;
                stage="read query";
                // A one-row read checks the real endpoint/DB; never return that row in connection diagnostics.
                using var read=await Json(endpoint,HttpMethod.Post,new{sort="id",page=1,pageSize=1},ct);
                var r=read.RootElement;
                if(r.GetProperty("version").GetInt32()!=1||r.GetProperty("entity").GetString()!=entity||
                    r.GetProperty("page").GetInt32()!=1||r.GetProperty("pageSize").GetInt32()!=1||
                    r.GetProperty("items").ValueKind!=JsonValueKind.Array||r.GetProperty("items").GetArrayLength()>1||
                    r.GetProperty("hasMore").ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                    throw new InvalidDataException("Unsupported query response.");
                return new(entity,true,"Schema and read query verified",related);
            }
            catch(HttpRequestException e){return new(entity,false,stage+": "+RequestFailure(e));}
            catch(OperationCanceledException) when(!ct.IsCancellationRequested){return new(entity,false,stage+": timed out");}
            catch(Exception e) when(e is JsonException or InvalidDataException or InvalidOperationException or KeyNotFoundException or FormatException)
            {return new(entity,false,stage+": invalid or incompatible Office response");}
        }
        public void Dispose()=>client.Dispose();
    }
}
