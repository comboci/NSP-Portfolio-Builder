using System.Text.Json;
using System.Text.Json.Nodes;
using NSP.Portfolio.Server;

internal static class WorkspaceSavePerformanceTests
{
    internal static void Run(Action<bool,string> check)
    {
        var existing=new Dictionary<(string,string,string),IndexMetadata>();
        var key=("project","portfolio","page");
        var metadata=new IndexMetadata("Title ",2);
        existing.Add(key,metadata);
        check(!WorkspaceIndexDiff.NeedsWrite(existing,key,new("Title ",2)),"unchanged index row has no write");
        check(WorkspaceIndexDiff.NeedsWrite(existing,key,new("Title",2)),"ordinal title and trailing space change detected");
        check(WorkspaceIndexDiff.NeedsWrite(existing,key,new("title ",2)),"title case change detected");
        check(WorkspaceIndexDiff.NeedsWrite(existing,key,new("Title ",3)),"position change detected");
        check(WorkspaceIndexDiff.NeedsWrite(existing,("Project","portfolio","page"),metadata),"case-distinct key is not merged");
        check(WorkspaceIndexDiff.NeedsWrite(existing,key,new("Title ",2,true)),"overlay metadata differs");
        var pending=new Dictionary<(string,string,string),IndexMetadata>{{key,metadata with {HasOverlay=true}}};
        check(WorkspaceIndexDiff.NeedsWrite(pending,key,metadata),"full save clears outstanding overlay even with unchanged title");
        WorkspaceIndexDiff.Verify(existing,new Dictionary<(string,string,string),IndexMetadata>(existing));
        check(true,"exact index metadata proof");
        void Reject(Action action,string name)
        {
            try{action();}catch(Exception e) when(e is ArgumentException or InvalidDataException){check(true,name);return;}
            check(false,name);
        }
        Reject(()=>WorkspaceIndexDiff.Verify(existing,pending),"uncleared overlay fails final proof");
        Reject(()=>WorkspaceIndexDiff.Verify(existing,new Dictionary<(string,string,string),IndexMetadata>()),"missing index row fails final proof");
        Reject(()=>WorkspaceIndexDiff.Verify(existing,new Dictionary<(string,string,string),IndexMetadata>{{key,new("Title",2)}}),"wrong index title fails final proof");

        JsonObject Page(string id,string title)=>new(){["id"]=id,["title"]=title,["visualObjects"]=new JsonArray()};
        JsonObject Project(string id,int count)
        {
            var pages=new JsonArray();
            for(int i=0;i<count;i++)pages.Add(Page("p"+i,"before "+i));
            var portfolio=new JsonObject{["id"]="portfolio",["pages"]=pages};
            return new(){["activeWorkspaceId"]=id,["activePortfolioId"]="portfolio",["portfolios"]=new JsonArray(portfolio),["pages"]=pages.DeepClone()};
        }
        bool Inline(string value)
        {
            using var doc=JsonDocument.Parse(value);
            return WorkspaceJson.RequiresInlinePreparation(doc.RootElement,"$nspStoredImageV3",CancellationToken.None);
        }
        check(!Inline("""{"src":"https://example.invalid/a.png","text":"data:image/png;base64,abc","items":[{"assetId":"ref"}]}"""),
            "reference-only and text data skip second JSON DOM");
        check(Inline("""{"items":[{"\u0073rc":"DATA:IMAGE/png;base64,abc"}]}"""),"escaped image field and case-insensitive scheme detected");
        check(Inline("""{"thumbnail":"data:image/png;base64,abc"}"""),"thumbnail detected");
        Reject(()=>Inline("""{"nested":{"\u0024nspStoredImageV3":"not allowed"}}"""),"escaped reserved marker rejected before fast path");
        Reject(()=>Inline("""{"nested":{"x":1,"\u0078":2}}"""),"duplicate decoded field rejected before fast path");
        var root=Project("project",100);
        var other=Project("other",2);
        root["projectWorkspaces"]=new JsonArray(new JsonObject{["id"]="other",["data"]=other});
        var original=WorkspaceJson.Stringify(root);
        var changes=Enumerable.Range(0,100).Select(i=>new PageDelta("project","portfolio","p"+i,WorkspaceJson.Stringify(Page("p"+i,"edited "+i))))
            .Concat([new PageDelta("other","portfolio","p1",WorkspaceJson.Stringify(Page("p1","other edited"))),
                     new PageDelta("project","portfolio","p0",WorkspaceJson.Stringify(Page("p0","last"))) ]).ToArray();
        // Compare batch application against the historical one-at-a-time contract.
        var sequential=(JsonObject)WorkspaceJson.Parse(original);
        foreach(var change in changes)WorkspaceJson.Apply(sequential,change);
        var batch=WorkspaceJson.Overlay(original,changes);
        check(batch==WorkspaceJson.Stringify(sequential),"batch overlay preserves sequential output and last-write order");
        var result=(JsonObject)WorkspaceJson.Parse(batch);
        check(JsonNode.DeepEquals(result["pages"],result["portfolios"]![0]!["pages"]),"active page mirror exact after 101 overlays");
        var inactive=result["projectWorkspaces"]![0]!["data"]!;
        check(JsonNode.DeepEquals(inactive["pages"],inactive["portfolios"]![0]!["pages"]),"inactive active-portfolio mirror exact");
        check(WorkspaceJson.Text(result["pages"]![0]!["title"])=="last","last overlay wins");
        check(WorkspaceJson.Text(inactive["pages"]![0]!["title"])=="before 0","unrelated inactive page retained");
        check(WorkspaceJson.Overlay(original,[])==original,"no-overlay payload is byte identical");
        Reject(()=>WorkspaceJson.Overlay(original,[new("PROJECT","portfolio","p0",changes[0].Payload)]),"wrong-case project overlay rejected");
        Reject(()=>WorkspaceJson.Overlay(original,[new("project","portfolio","missing",changes[0].Payload)]),"missing page rejected");
        Reject(()=>WorkspaceJson.Overlay(original,[new("project","portfolio","p1",changes[0].Payload)]),"mismatched payload ID rejected");
        var duplicate=(JsonObject)WorkspaceJson.Parse(original);
        ((JsonArray)duplicate["portfolios"]![0]!["pages"]!).Add(Page("p0","duplicate"));
        Reject(()=>WorkspaceJson.Overlay(WorkspaceJson.Stringify(duplicate),[changes[0]]),"duplicate page identity rejected");
    }
}
