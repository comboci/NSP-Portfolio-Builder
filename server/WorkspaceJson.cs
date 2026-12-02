using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace NSP.Portfolio.Server;

public sealed record PageWrite(long ExpectedRevision,string ProjectId,string PortfolioId,string PageId,string Payload);
public sealed record ProjectDeleteWrite(long ExpectedRevision,string ProjectId,string Payload);
internal sealed record PageDelta(string ProjectId,string PortfolioId,string PageId,string Payload);

internal static class WorkspaceJson
{
    internal static readonly JsonSerializerOptions Options=new(){MaxDepth=256,Encoder=JavaScriptEncoder.UnsafeRelaxedJsonEscaping};
    internal static JsonNode Parse(string value)=>JsonNode.Parse(value,documentOptions:new JsonDocumentOptions{MaxDepth=256})
        ??throw new ArgumentException("Expected JSON object.");
    internal static string? Text(JsonNode? value)=>value is JsonValue v&&v.TryGetValue<string>(out var s)?s:null;
    internal static string Stringify(JsonNode node)=>node.ToJsonString(Options);
    private static JsonObject Find(JsonArray? array,string id,string scope)
    {
        if(array is null)throw new ArgumentException("Missing "+scope+" collection.");
        var matches=array.OfType<JsonObject>().Where(p=>Text(p["id"])==id).ToArray();
        if(matches.Length!=1)throw new ArgumentException("Missing or duplicate "+scope+" identity.");
        return matches[0];
    }
    internal static JsonObject Owner(JsonObject root,string projectId)
    {
        if(root["projectRegistryEmpty"]?.GetValue<bool>()!=true&&Text(root["activeWorkspaceId"])==projectId)return root;
        return Find(root["projectWorkspaces"] as JsonArray,projectId,"project")["data"] as JsonObject
            ??throw new ArgumentException("Invalid project data.");
    }
    internal static void Apply(JsonObject root,PageDelta delta)
    {
        var owner=Owner(root,delta.ProjectId);
        var portfolio=Find(owner["portfolios"] as JsonArray,delta.PortfolioId,"portfolio");
        var pages=portfolio["pages"] as JsonArray??throw new ArgumentException("Invalid pages.");
        var current=Find(pages,delta.PageId,"page");
        var next=Parse(delta.Payload) as JsonObject??throw new ArgumentException("Invalid page payload.");
        if(Text(next["id"])!=delta.PageId)throw new ArgumentException("Page identity mismatch.");
        pages[pages.IndexOf(current)]=next;
        if(Text(owner["activePortfolioId"])==delta.PortfolioId)owner["pages"]=pages.DeepClone();
    }
    internal static string Overlay(string payload,IReadOnlyList<PageDelta> changes)
    {
        if(changes.Count==0)return payload;
        var root=Parse(payload) as JsonObject??throw new ArgumentException("Invalid workspace.");
        foreach(var change in changes)Apply(root,change);
        return Stringify(root);
    }
    internal static void ValidateId(string id)
    {
        if(string.IsNullOrWhiteSpace(id)||id.Length>150||id.Any(char.IsControl)||id!=id.Trim())
            throw new ArgumentException("Invalid scoped identity.");
    }
}
