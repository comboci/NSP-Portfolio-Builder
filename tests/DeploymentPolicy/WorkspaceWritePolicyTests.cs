using System.Text.Json;
using System.Text.Json.Nodes;
using NSP.Portfolio.Server;

internal static class WorkspaceWritePolicyTests
{
    internal static void Run(Action<bool,string> check)
    {
        const string page="""{"id":"page","visualObjects":[{"id":"shape","type":"shape"}]}""";
        const string a="""{"activeWorkspaceId":"a","activeWorkspaceName":"A","activePortfolioId":"pf","portfolios":[{"id":"pf","pages":[PAGE]}],"pages":[PAGE],"globalImageLibrary":[{"id":"public"}],"projectWorkspaces":[{"id":"b","name":"B","data":{"activePortfolioId":"pf","portfolios":[{"id":"pf","pages":[PAGE]}],"pages":[PAGE],"title":"B"}}]}""";
        var prior=a.Replace("PAGE",page,StringComparison.Ordinal);
        JsonObject Copy(string json)=>(JsonObject)JsonNode.Parse(json)!;
        void Validate(string json){using var doc=JsonDocument.Parse(json);WorkspaceWritePolicy.ValidateWorkspace(doc.RootElement);}
        void Reject(Action action,string name)
        {
            try{action();}catch(ArgumentException){check(true,name);return;}
            check(false,name);
        }
        void Bad(Action<JsonObject> change,string name){var root=Copy(prior);change(root);Reject(()=>Validate(root.ToJsonString()),name);}
        Validate(prior);check(true,"valid multi-project workspace");
        Bad(root=>root["projectWorkspaces"]=new JsonObject(),"malformed registry rejected");
        Bad(root=>root["portfolios"]![0]!.AsObject().Remove("pages"),"missing portfolio pages rejected");
        Bad(root=>root["projectWorkspaces"]![0]!["data"]!.AsObject().Remove("portfolios"),"missing inactive portfolios rejected");
        Bad(root=>root["pages"]=new JsonArray(),"stale active page mirror rejected");
        Bad(root=>root["projectRegistryEmpty"]=true,"false empty registry rejected");
        Bad(root=>root["activeWorkspaceId"]=" a","untrimmed identity rejected");
        Bad(root=>root["portfolios"]![0]!["pages"]![0]!.AsObject().Remove("visualObjects"),"truncated page rejected");
        Bad(root=>root["projectWorkspaces"]![0]!["data"]!["projectWorkspaces"]=new JsonArray(new JsonObject()),"nested registry rejected");
        Reject(()=>{using var doc=JsonDocument.Parse("""{"id":"p"}""");WorkspaceWritePolicy.ValidatePage(doc.RootElement);},"incomplete scoped page rejected");

        // Exercise the same linked validators used by the production save policy.
        void ValidateVisual(string json)
        {
            using var doc=JsonDocument.Parse(json);
            WorkspaceWritePolicy.ValidatePage(doc.RootElement,validateSvg:true);
        }
        ValidateVisual("""{"id":"p","visualObjects":[{"id":"i","type":"image","imageEdit":"{\"hueRotate\":180}"}]}""");
        check(true,"valid structured image edit accepted");
        Reject(()=>ValidateVisual("""{"id":"p","visualObjects":[{"id":"i","type":"image","imageEdit":"{\"hueRotate\":181}"}]}"""),"invalid image hue rejected");
        Reject(()=>ValidateVisual("""{"id":"p","visualObjects":[{"id":"i","type":"image","tilesJson":"{\"rows\":0,\"cols\":1,\"cells\":[]}"}]}"""),"invalid image grid rejected");
        ValidateVisual("""{"id":"p","visualObjects":[{"id":"v","type":"vectorPath","svgData":{"version":1,"viewBox":[0,0,10,10],"nodes":[{"tag":"rect","attrs":{"width":"10","height":"10"},"children":[]}]}}]}""");
        check(true,"valid structured SVG accepted");
        Reject(()=>ValidateVisual("""{"id":"p","visualObjects":[{"id":"v","type":"vectorPath","svgData":{"version":1,"viewBox":[0,0,10,10],"nodes":[{"tag":"script","attrs":{},"children":[]}]}}]}"""),"invalid SVG element rejected");

        var inactive=Copy(prior);inactive["projectWorkspaces"]=new JsonArray();
        inactive["savedAt"]="new save time";
        WorkspaceWritePolicy.ValidateDeletion(prior,inactive.ToJsonString(),"b");
        check(true,"inactive project deletion preserves active project");
        inactive["portfolios"]![0]!["pages"]![0]!["visualObjects"]=new JsonArray();
        inactive["pages"]=inactive["portfolios"]![0]!["pages"]!.DeepClone();
        Reject(()=>WorkspaceWritePolicy.ValidateDeletion(prior,inactive.ToJsonString(),"b"),"deletion cannot alter surviving page");

        var source=Copy(prior);var promoted=(JsonObject)source["projectWorkspaces"]![0]!["data"]!.DeepClone();
        promoted["activeWorkspaceId"]="b";promoted["activeWorkspaceName"]="B";
        promoted["projectWorkspaces"]=new JsonArray();promoted["globalImageLibrary"]=source["globalImageLibrary"]!.DeepClone();
        WorkspaceWritePolicy.ValidateDeletion(prior,promoted.ToJsonString(),"a");
        check(true,"active deletion promotes an unchanged project");
        var authoredSource=Copy(prior);
        authoredSource["projectWorkspaces"]![0]!["createdBy"]="کاربر محلی";
        authoredSource["projectWorkspaces"]![0]!["createdByKind"]="local-default";
        var authoredPromotion=Copy(promoted.ToJsonString());
        authoredPromotion["activeWorkspaceCreator"]="کاربر محلی";
        authoredPromotion["activeWorkspaceCreatorKind"]="local-default";
        WorkspaceWritePolicy.ValidateDeletion(authoredSource.ToJsonString(),authoredPromotion.ToJsonString(),"a");
        check(true,"active promotion preserves creator provenance");
        authoredPromotion["activeWorkspaceCreatorKind"]="custom";
        Reject(()=>WorkspaceWritePolicy.ValidateDeletion(authoredSource.ToJsonString(),authoredPromotion.ToJsonString(),"a"),"active promotion cannot rewrite creator provenance");
        promoted["title"]="changed";
        Reject(()=>WorkspaceWritePolicy.ValidateDeletion(prior,promoted.ToJsonString(),"a"),"active deletion cannot change promoted project");
        promoted["title"]="B";promoted["globalImageLibrary"]=new JsonArray();
        Reject(()=>WorkspaceWritePolicy.ValidateDeletion(prior,promoted.ToJsonString(),"a"),"deletion cannot remove shared assets");

        var last=Copy(prior);last["projectWorkspaces"]=new JsonArray();
        var empty=Copy(last.ToJsonString());empty["projectRegistryEmpty"]=true;empty["activePortfolioId"]=null;
        empty["portfolios"]=new JsonArray();empty["pages"]=new JsonArray();
        WorkspaceWritePolicy.ValidateDeletion(last.ToJsonString(),empty.ToJsonString(),"a");
        check(true,"last project deletion keeps an empty registry and shared catalog");
    }
}
