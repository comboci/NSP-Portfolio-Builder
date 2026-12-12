using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.Http;
using NSP.Portfolio.Server;

// Real OfficeConnection, isolated temporary config + fake upstream transport.
// No operational Office server, database, IIS, or user credentials are used.
internal static class OfficeIdentityTests
{
    private static string? Id(object value)=>JsonSerializer.SerializeToElement(value).GetProperty("connectionId").GetString();
    public static async Task Run(Action<bool,string> check)
    {
        var temp=Path.Combine(Path.GetTempPath(),"nsp-office-audit-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["Portfolio:OfficeConnection:BaseUrl"]="http://localhost:8085",
            ["Portfolio:OfficeConnection:UserName"]="audit-a",
            ["Portfolio:OfficeConnection:Password"]="fake-a"
        }).Build();
        var ct=CancellationToken.None;
        try{
            var factory=new FakeFactory();
            var office=new OfficeConnection(factory,config,temp);
            var context=new DefaultHttpContext();
            context.Connection.RemoteIpAddress=IPAddress.Loopback;
            context.Request.Host=new HostString("localhost:5088");
            context.Request.Scheme="http";
            check(office.MayConfigure(context),"local Office credential configuration allowed");
            context.Request.Host=new HostString("portfolio.lan:5088");
            check(!office.MayConfigure(context),"non-loopback host cannot configure Office credentials by default");
            context.Request.Host=new HostString("localhost:5088");
            context.Request.Headers["Forwarded"]="for=127.0.0.1";
            check(!office.MayConfigure(context),"forwarded peer cannot configure Office credentials by default");
            context.Request.Headers.Clear();
            foreach(var endpoint in new[]{"api/v1/../auth/me","api/v1/%2e%2e/auth/me","api/v1/auth/me#fragment","api/v1/other%2fpath"})
            {
                bool blocked=false;
                try{await office.Run(async (s,token)=>{using var result=await s.Json(endpoint,HttpMethod.Get,null,token);return true;},ct);}
                catch(InvalidOperationException e) when(e.Message=="Invalid Office endpoint."||e.Message=="Office endpoint escaped configured application root."){blocked=true;}
                check(blocked,"Office rejects endpoint outside canonical API contract");
            }
            string? first=Id(await office.Status(ct));
            check(first is {Length:64},"Office identity is opaque and fixed-length");
            check(first==Id(await office.Status(ct)),"Office environment identity stable within process");
            check(first==await office.Run((s,_)=>Task.FromResult(s.SourceId),ct),"status and session share the identity");
            config["Portfolio:OfficeConnection:UserName"]="audit-b";
            string? second=Id(await office.Status(ct));
            check(first!=second,"same URL, different account changes Office identity");
            config["Portfolio:OfficeConnection:Password"]="fake-b";
            string? third=Id(await office.Status(ct));
            check(second!=third,"same URL and account, changed credentials change Office identity");
            var input=new OfficeConnection.Input("http://localhost:8085","audit-b","fake-b");
            check(Id(await office.TestOrSave(input,false,ct)) is null,"test-only does not publish candidate identity");
            check(third==Id(await office.Status(ct)),"test-only preserves active connection");
            string? saved=Id(await office.TestOrSave(input with {ExpectedConnectionId=third},true,ct));
            check(saved is {Length:64}&&saved!=third,"explicit save rotates identity even for identical settings");
            check(saved==Id(await office.Status(ct)),"save receipt equals active connection");
            var reopened=new OfficeConnection(factory,config,temp);
            check(saved==Id(await reopened.Status(ct)),"saved identity survives service restart");
            check(saved==await reopened.Run((s,_)=>Task.FromResult(s.SourceId),ct),"reopened session uses saved identity");
            bool staleSave=false;
            try{await reopened.TestOrSave(input with {ExpectedConnectionId=third},true,ct);}
            catch(OfficeConnection.SourceChangedException){staleSave=true;}
            check(staleSave&&saved==Id(await reopened.Status(ct)),"stale settings save cannot overwrite current connection");
            string? rotated=Id(await reopened.TestOrSave(input with {ExpectedConnectionId=saved},true,ct));
            check(rotated is {Length:64}&&rotated!=saved,"resave rotates identity and invalidates prior snapshots");
            bool rejected=false;
            try{await reopened.Run((s,_)=>{s.RequireSource(saved);return Task.FromResult(true);},ct);}
            catch(OfficeConnection.SourceChangedException){rejected=true;}
            check(rejected,"old source rejected under the server connection gate");
            check(await reopened.Run((s,_)=>{s.RequireSource(rotated);return Task.FromResult(true);},ct),"current source accepted");
        }finally{Directory.Delete(temp,true);}
    }
    private sealed class FakeFactory:IHttpClientFactory
    {
        public HttpClient CreateClient(string name)=>new(new FakeOffice());
    }
    private sealed class FakeOffice:HttpMessageHandler
    {
        private string username="";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct)
        {
            string path=request.RequestUri!.AbsolutePath;
            object payload;
            if(path.EndsWith("/auth/login"))
            {
                using var login=JsonDocument.Parse(await request.Content!.ReadAsStringAsync(ct));
                username=login.RootElement.GetProperty("username").GetString()!;
                payload=new{id=1,username,surface="desktop",mustChangePassword=false,projectPartyMigrationBlocking=false};
            }
            else if(path.EndsWith("/auth/me"))
                payload=new{id=1,username,surface="desktop",mustChangePassword=false,projectPartyMigrationBlocking=false};
            else if(path.EndsWith("/schema"))
                payload=OfficeIntegrationTests.SchemaFixture(path.Split('/')[^2]);
            else if(path.Contains("/portfolio/query/"))
                payload=new{version=1,entity=path.Split('/')[^1],page=1,pageSize=1,items=Array.Empty<object>(),hasMore=false};
            else throw new InvalidOperationException("Unexpected fake Office endpoint.");
            var response=new HttpResponseMessage(HttpStatusCode.OK){Content=JsonContent.Create(payload)};
            if(path.EndsWith("/auth/login"))response.Headers.TryAddWithoutValidation("Set-Cookie","NSPOffice.Auth=fake; Path=/; HttpOnly");
            return response;
        }
    }
}
