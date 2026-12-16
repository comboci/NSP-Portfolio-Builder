using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using NSP.Portfolio.Server;

internal static class OfficeIntegrationTests
{
    // Independent fixture of the pinned Office v1 schema. It is not generated
    // by the validator under test.
    internal static object SchemaFixture(string entity)
    {
        var fields=new List<object>();
        void Field(string name,string type,bool nullable=false,bool sortable=true)
        {
            string[] operators=type switch{
                "integer"=>["eq","ne","in","gt","gte","lt","lte"],
                "text"=>["eq","ne","in","contains","startsWith"],
                "boolean"=>["eq","ne"],"system"=>["eq","in"],_=>throw new Exception("fixture")
            };
            if(nullable)operators=[..operators,"isNull","isNotNull"];
            fields.Add(new{name,type,nullable,sortable,operators});
        }
        Field("id","integer");
        foreach(var name in new[]{"countryId","provinceId","cityId"})Field(name,"integer",true);
        foreach(var name in new[]{"countryCode","country","province","city"})Field(name,"text",true);
        if(entity=="projects")
        {
            Field("projectCode","text");Field("projectName","text");
            foreach(var name in new[]{"propertyName","portfolioExportName","description"})Field(name,"text",true);
            Field("hotelStars","integer",true);Field("portfolioYear","integer",true);
            Field("useInPortfolio","boolean");Field("systemId","system",false,false);
        }
        else{Field("displayName","text");Field("legalName","text",true);Field("website","text",true);}
        return new{version=1,entity,fields,supportsRelated=entity=="projects",options=new Dictionary<string,object>(),
            maxDepth=4,maxNodes=40,maxValues=20,maxPageSize=200,maxPage=10000};
    }

    private static JsonElement Json(string value)=>JsonSerializer.Deserialize<JsonElement>(value);
    private static string Source(object status)=>JsonSerializer.SerializeToElement(status).GetProperty("connectionId").GetString()!;
    private static async Task Reject<T>(Func<Task> action,Action<bool,string> check,string name) where T:Exception
    {
        try{await action();}
        catch(T){check(true,name);return;}
        check(false,name);
    }
    private static void RejectSync<T>(Action action,Action<bool,string> check,string name) where T:Exception
    {
        try{action();}catch(T){check(true,name);return;}check(false,name);
    }

    public static async Task Run(Action<bool,string> check)
    {
        foreach(var entity in new[]{"projects","persons","companies"})
        {
            OfficeQuerySource.ValidateSchema(JsonSerializer.SerializeToElement(SchemaFixture(entity)),entity);
            check(true,"complete v1 "+entity+" schema accepted");
        }
        RejectSync<InvalidDataException>(()=>OfficeQuerySource.ValidateSchema(
            Json("""{"version":1,"entity":"projects","fields":[],"maxDepth":4,"maxNodes":40,"maxValues":20,"maxPageSize":200,"maxPage":10000}"""),"projects"),
            check,"incomplete field schema rejected");
        var schema=System.Text.Json.Nodes.JsonNode.Parse(JsonSerializer.Serialize(SchemaFixture("projects")))!.AsObject();
        schema["fields"]!.AsArray()[0]!["type"]="text";
        RejectSync<InvalidDataException>(()=>OfficeQuerySource.ValidateSchema(JsonSerializer.SerializeToElement(schema),"projects"),check,"wrong field type rejected");
        schema=System.Text.Json.Nodes.JsonNode.Parse(JsonSerializer.Serialize(SchemaFixture("projects")))!.AsObject();
        schema["options"]=System.Text.Json.Nodes.JsonNode.Parse("""{"systemId":{"complete":true,"items":[{"value":9007199254740993,"label":"unsafe"}]}}""");
        RejectSync<InvalidDataException>(()=>OfficeQuerySource.ValidateSchema(JsonSerializer.SerializeToElement(schema),"projects"),check,"unsafe JS filter choice rejected");
        var request=new OfficeQuerySource.Request("projects","query","r1",null,"id");
        foreach(var filter in new[]{
            """{"field":"password","operator":"eq","value":"x"}""",
            """{"field":"hotelStars","operator":"eq","value":"5"}""",
            """{"field":"id","operator":"isNull"}""",
            """{"logic":"and","children":[]}""",
            """{"field":"city","field":"city","operator":"eq","value":"X"}"""
        })
            RejectSync<ArgumentException>(()=>OfficeQuerySource.PreparePreview(request with {Filter=Json(filter)}),check,"invalid filter rejected locally");
        RejectSync<InvalidDataException>(()=>OfficeQuerySource.Verify(
            Json("""{"version":1,"entity":"projects","page":1,"pageSize":2,"hasMore":false,"items":[{"id":1},{"id":1}]}"""),"projects",1,2),check,"duplicate upstream row rejected");
        RejectSync<InvalidDataException>(()=>OfficeQuerySource.ProjectPreviewRow(
            Json("""{"id":1,"propertyName":{"unexpected":"private"}}"""),
            OfficeQuerySource.PreparePreview(request with {Fields=["propertyName"]})),check,"non-scalar projected field rejected");
        RejectSync<InvalidDataException>(()=>OfficeDataContract.Coordinates(Json("""{"latitude":91,"longitude":1}""")),check,"invalid latitude rejected");
        RejectSync<InvalidDataException>(()=>OfficeDataContract.Coordinates(Json("""{"latitude":1}""")),check,"unpaired coordinate rejected");
        check(OfficeDataContract.Identifier(Json("""{"id":9007199254740993}"""),"id",true)=="9007199254740993","Int64 identity lossless");

        var temp=Path.Combine(Path.GetTempPath(),"nsp-office-aud09-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["Portfolio:OfficeConnection:BaseUrl"]="http://localhost:8085",
            ["Portfolio:OfficeConnection:UserName"]="fixture",
            ["Portfolio:OfficeConnection:Password"]="fixture-only"
        }).Build();
        try
        {
            var fake=new FixtureFactory();
            var office=new OfficeConnection(fake,config,temp);
            var hotel=new HotelResumeSource(office);var query=new OfficeQuerySource(office);
            var ct=CancellationToken.None;
            var id=Source(await office.Status(ct));
            await Reject<ArgumentException>(()=>hotel.Profiles(ct),check,"missing source rejected");
            await Reject<OfficeConnection.SourceChangedException>(()=>hotel.Profiles(ct,new string('0',64)),check,"stale identity rejected before login");
            check(fake.Calls.Count==0,"missing/stale identity sent no upstream request");
            var snapshot=JsonSerializer.SerializeToElement(await hotel.Load(1,ct,id));
            check(snapshot.GetProperty("records")[0].GetProperty("projectId").GetString()=="9007199254740993","legacy snapshot preserves exact Int64");
            check(snapshot.GetProperty("source").GetProperty("connectionId").GetString()==id,"legacy snapshot pinned");
            await Reject<InvalidDataException>(()=>hotel.Load(2,ct,id),check,"nonexistent legacy profile not treated as empty");
            fake.DuplicateProjects=true;
            await Reject<InvalidDataException>(()=>hotel.Load(1,ct,id),check,"duplicate legacy project rejected");
            fake.DuplicateProjects=false;

            const long project=9007199254740993L;
            var image=await hotel.Image(1,project,7,ct,id);
            check(image.Bytes.SequenceEqual(FixtureFactory.Png),"verified assigned image returned");
            fake.ChangeRoleAfterImage=true;
            await Reject<InvalidDataException>(()=>hotel.ProjectImage(project,7,ct,id),check,"changed image assignment rejected before return");
            fake.ChangeRoleAfterImage=false;fake.Role="large";
            fake.BadImage=true;
            await Reject<InvalidDataException>(()=>hotel.ProjectImage(project,7,ct,id),check,"wrong signature with correct byte count rejected");
            fake.BadImage=false;

            // Both the wait for the connection gate and the logical operation
            // are covered by the same budget. No wall-clock speed assertion.
            var entered=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var release=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            var held=office.Run(async (_,token)=>{entered.SetResult();await release.Task.WaitAsync(token);return true;},ct,id);
            await entered.Task;
            try
            {
                await Reject<OfficeConnection.OfficeTimeoutException>(()=>office.Run((_,_)=>Task.FromResult(true),ct,id,TimeSpan.FromMilliseconds(30)),check,"gate wait has finite deadline");
            }
            finally{release.TrySetResult();}
            check(await held,"expired waiter does not release another caller's gate");
            await Reject<OfficeConnection.OfficeTimeoutException>(()=>office.Run(async (_,token)=>{
                await Task.Delay(Timeout.InfiniteTimeSpan,token);return true;
            },ct,id,TimeSpan.FromMilliseconds(30)),check,"action shares operation deadline");
            using(var cancel=new CancellationTokenSource())
            {
                cancel.Cancel();
                await Reject<OperationCanceledException>(()=>office.Run((_,_)=>Task.FromResult(true),cancel.Token,id),check,"caller cancellation distinct from timeout");
            }
            check(await office.Run((_,_)=>Task.FromResult(true),ct,id),"gate reusable after timeout/cancel");

            int loginCount=fake.LoginCount;
            fake.UnauthorizedQueries=1;
            var preview=await query.Preview(request with {ConnectionId=id,Fields=["id"]},ct);
            check(JsonSerializer.SerializeToElement(preview).GetProperty("items").GetArrayLength()==1&&fake.LoginCount==loginCount+1,"one 401 reauthenticates and replays bounded read");
            fake.UnauthorizedQueries=2;
            loginCount=fake.LoginCount;
            await Reject<HttpRequestException>(()=>query.Preview(request with {ConnectionId=id},ct),check,"second 401 rejected");
            check(fake.LoginCount==loginCount+1,"no second retry");
            loginCount=fake.LoginCount;
            await query.Preview(request with {ConnectionId=id,Fields=["id"]},ct);
            check(fake.LoginCount==loginCount+1,"terminal 401 discarded active cookie");
            fake.ForbiddenQuery=true;loginCount=fake.LoginCount;
            await Reject<HttpRequestException>(()=>query.Preview(request with {ConnectionId=id},ct),check,"403 not retried");
            check(fake.LoginCount==loginCount,"forbidden does not trigger login");fake.ForbiddenQuery=false;

            // Replacing external configuration while an action is active must
            // invalidate its result, even if the data bytes are otherwise valid.
            await Reject<OfficeConnection.SourceChangedException>(()=>office.Run((_,_)=>{
                config["Portfolio:OfficeConnection:Password"]="fixture-changed";return Task.FromResult(true);
            },ct,id),check,"source changes during action reject result");
            var changed=Source(await office.Status(ct));check(changed!=id,"changed source observed");
            fake.DifferentMe=true;
            await Reject<InvalidOperationException>(()=>hotel.Profiles(ct,changed),check,"auth/me must match login identity");
            check(fake.Calls.Last()=="/api/v1/auth/me","no upstream data query after mismatched identity");
        }
        finally{Directory.Delete(temp,true);}
    }

    private sealed class FixtureFactory:IHttpClientFactory
    {
        internal static readonly byte[] Png=[137,80,78,71,13,10,26,10,0];
        internal readonly List<string> Calls=[];
        internal int LoginCount,UnauthorizedQueries;
        internal bool DuplicateProjects,ChangeRoleAfterImage,BadImage,ForbiddenQuery,DifferentMe;
        internal string Role="large";
        public HttpClient CreateClient(string name)=>new(new Handler(this));
        private sealed class Handler(FixtureFactory fixture):HttpMessageHandler
        {
            private string user="";
            private static HttpResponseMessage Reply(object payload)=>new(HttpStatusCode.OK){Content=JsonContent.Create(payload)};
            protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken ct)
            {
                var path=request.RequestUri!.AbsolutePath;fixture.Calls.Add(path);
                if(path.EndsWith("/auth/login"))
                {
                    using var login=JsonDocument.Parse(await request.Content!.ReadAsStringAsync(ct));
                    user=login.RootElement.GetProperty("username").GetString()!;fixture.LoginCount++;
                    var r=Reply(new{id=1,username=user,surface="desktop",mustChangePassword=false,projectPartyMigrationBlocking=false});
                    r.Headers.TryAddWithoutValidation("Set-Cookie","NSPOffice.Auth=fake; Path=/; HttpOnly");return r;
                }
                if(path.EndsWith("/auth/me"))
                    return Reply(new{id=fixture.DifferentMe?2:1,username=user,surface="desktop",mustChangePassword=false,projectPartyMigrationBlocking=false});
                if(!request.Headers.TryGetValues("Cookie",out var values)||!values.Any(v=>v.Contains("NSPOffice.Auth=fake",StringComparison.Ordinal)))
                    return new(HttpStatusCode.Unauthorized);
                if(path.EndsWith("/portfolio/profiles"))return Reply(new[]{new{id=1,name="fixture"}});
                if(path.EndsWith("/portfolio/projects"))
                {
                    var row=new{id=9007199254740993L,propertyName="fixture hotel",projectName="project",hotelStars=5,systemNames=new[]{"GRMS"}};
                    return Reply(fixture.DuplicateProjects?new[]{row,row}:new[]{row});
                }
                if(path.EndsWith("/images"))
                    return Reply(new{items=new[]{new{role=fixture.Role,managedFileId=7,name="fixture.png",contentType="image/png",sizeBytes=Png.Length,width=1,height=1}}});
                if(path.EndsWith("/images/files/7"))
                {
                    var bytes=Png.ToArray();if(fixture.BadImage)bytes[0]=0;
                    if(fixture.ChangeRoleAfterImage)fixture.Role="small";
                    var content=new ByteArrayContent(bytes);content.Headers.ContentType=new MediaTypeHeaderValue("image/png");
                    return new(HttpStatusCode.OK){Content=content};
                }
                if(path.EndsWith("/schema"))return Reply(SchemaFixture(path.Split('/')[^2]));
                if(path.EndsWith("/portfolio/query/projects"))
                {
                    if(fixture.ForbiddenQuery)return new(HttpStatusCode.Forbidden);
                    if(fixture.UnauthorizedQueries>0){fixture.UnauthorizedQueries--;return new(HttpStatusCode.Unauthorized);}
                    using var body=JsonDocument.Parse(await request.Content!.ReadAsStringAsync(ct));
                    return Reply(new{version=1,entity="projects",page=body.RootElement.GetProperty("page").GetInt32(),
                        pageSize=body.RootElement.GetProperty("pageSize").GetInt32(),hasMore=false,items=new[]{new{id=1,projectCode="QA-1",projectName="Fixture project",useInPortfolio=true}}});
                }
                throw new InvalidOperationException("Unexpected fake Office endpoint.");
            }
        }
    }
}
