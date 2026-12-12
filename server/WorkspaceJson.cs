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
    private sealed class OverlayTarget(JsonObject owner,JsonArray pages)
    {
        internal readonly JsonObject Owner=owner;
        internal readonly JsonArray Pages=pages;
        // Keep duplicate detection explicit; do not silently select one row.
        internal readonly Dictionary<string,int> PageIndices=Index(pages);
        private static Dictionary<string,int> Index(JsonArray pages)
        {
            var indices=new Dictionary<string,int>(StringComparer.Ordinal);
            for(int i=0;i<pages.Count;i++)
                if(pages[i] is JsonObject page&&Text(page["id"]) is string id)
                    if(!indices.TryAdd(id,i))indices[id]=-1;
            return indices;
        }
    }

    private static void ApplyAll(JsonObject root,IReadOnlyList<PageDelta> changes)
    {
        var owners=new Dictionary<string,JsonObject>(StringComparer.Ordinal);
        var targets=new Dictionary<(string,string),OverlayTarget>();
        var mirrors=new Dictionary<JsonObject,JsonArray>(ReferenceEqualityComparer.Instance);
        foreach(var delta in changes)
        {
            if(!owners.TryGetValue(delta.ProjectId,out var owner))
            {
                owner=Owner(root,delta.ProjectId);owners.Add(delta.ProjectId,owner);
            }
            var key=(delta.ProjectId,delta.PortfolioId);
            if(!targets.TryGetValue(key,out var target))
            {
                var portfolio=Find(owner["portfolios"] as JsonArray,delta.PortfolioId,"portfolio");
                var pages=portfolio["pages"] as JsonArray??throw new ArgumentException("Invalid pages.");
                target=new(owner,pages);targets.Add(key,target);
            }
            if(!target.PageIndices.TryGetValue(delta.PageId,out int index)||index<0)
                throw new ArgumentException("Missing or duplicate page identity.");
            var next=Parse(delta.Payload) as JsonObject??throw new ArgumentException("Invalid page payload.");
            if(Text(next["id"])!=delta.PageId)throw new ArgumentException("Page identity mismatch.");
            target.Pages[index]=next;
            if(Text(target.Owner["activePortfolioId"])==delta.PortfolioId)
                mirrors[target.Owner]=target.Pages;
        }
        // A portfolio with N page deltas clones its mirror once, not N times.
        // Changes are applied in original order and the active mirror is exact.
        foreach(var (owner,pages) in mirrors)owner["pages"]=pages.DeepClone();
    }
    internal static void Apply(JsonObject root,PageDelta delta)=>ApplyAll(root,[delta]);
    internal static string Overlay(string payload,IReadOnlyList<PageDelta> changes)
    {
        if(changes.Count==0)return payload;
        var root=Parse(payload) as JsonObject??throw new ArgumentException("Invalid workspace.");
        ApplyAll(root,changes);
        return Stringify(root);
    }
    // The caller already owns a parsed document for workspace validation.
    // Avoid a second DOM for ordinary reference-only/text pages. Decoded
    // property names are inspected, including escaped reserved marker keys.
    // When an inline candidate is found, the full compactor still checks
    // the complete document, including all remaining fields.
    internal static bool RequiresInlinePreparation(JsonElement node,string reservedKey,CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if(node.ValueKind==JsonValueKind.Object)
        {
            var names=new HashSet<string>(StringComparer.Ordinal);
            foreach(var field in node.EnumerateObject())
            {
                if(!names.Add(field.Name))throw new ArgumentException("Duplicate JSON property.");
                if(field.NameEquals(reservedKey))throw new ArgumentException("Reserved internal asset marker.");
                if((field.NameEquals("src")||field.NameEquals("thumbnail"))&&field.Value.ValueKind==JsonValueKind.String&&
                   field.Value.GetString()!.StartsWith("data:image/",StringComparison.OrdinalIgnoreCase))
                    return true;
                if(RequiresInlinePreparation(field.Value,reservedKey,ct))return true;
            }
        }
        else if(node.ValueKind==JsonValueKind.Array)
            foreach(var item in node.EnumerateArray())
                if(RequiresInlinePreparation(item,reservedKey,ct))return true;
        return false;
    }

    internal static void ValidateId(string id)
    {
        if(string.IsNullOrWhiteSpace(id)||id.Length>150||id.Any(char.IsControl)||id!=id.Trim())
            throw new ArgumentException("Invalid scoped identity.");
    }
}
