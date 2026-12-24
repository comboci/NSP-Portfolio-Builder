using System.Text.Json;

namespace NSP.Portfolio.Server;

// Validate the persisted ownership boundary, not the editor's visual schema.
// Legacy single-project snapshots may omit the registry and page mirror, but
// a present collection must never be treated as empty when malformed.
internal static class WorkspaceWritePolicy
{
    private static readonly string[] SharedFields =
        ["templates","styleLibrary","globalImageAlbums","templateCategories","globalQueries","globalImageLibrary"];
    private static readonly HashSet<string> NonProjectFields = new(
        [..SharedFields,"globalTemplates","projectWorkspaces","activeWorkspaceId","activeWorkspaceName",
         "activeWorkspaceCreator","activeWorkspaceCreatorKind","activeWorkspaceCreatedAt","projectRegistryEmpty","savedAt","schemaVersion","pages"],
        StringComparer.Ordinal);

    private static void Object(JsonElement value,string label)
    {
        if(value.ValueKind!=JsonValueKind.Object)throw new ArgumentException("Expected object: "+label);
        var names=new HashSet<string>(StringComparer.Ordinal);
        foreach(var property in value.EnumerateObject())
            if(!names.Add(property.Name))throw new ArgumentException("Duplicate property in "+label+".");
    }
    private static string? Text(JsonElement value,string field)
        =>value.TryGetProperty(field,out var v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;
    private static string Identity(JsonElement value,string field)
    {
        var id=Text(value,field);
        WorkspaceJson.ValidateId(id??"");
        return id!;
    }
    private static JsonElement[] Array(JsonElement value,string field,bool required=true)
    {
        if(!value.TryGetProperty(field,out var array))
        {
            if(required)throw new ArgumentException("Missing collection: "+field);
            return [];
        }
        if(array.ValueKind!=JsonValueKind.Array)throw new ArgumentException("Invalid collection: "+field);
        return array.EnumerateArray().ToArray();
    }
    private static bool EmptyRegistry(JsonElement root)
    {
        if(!root.TryGetProperty("projectRegistryEmpty",out var flag))return false;
        if(flag.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            throw new ArgumentException("Invalid project registry flag.");
        return flag.GetBoolean();
    }
    internal static void ValidatePage(JsonElement page,bool validateSvg=false)
    {
        Object(page,"page");
        Identity(page,"id");
        var ids=new HashSet<string>(StringComparer.Ordinal);
        foreach(var item in Array(page,"visualObjects"))
        {
            Object(item,"visual object");
            if(!ids.Add(Identity(item,"id")))throw new ArgumentException("Duplicate visual object identity.");
            if(validateSvg)StructuredSvgWritePolicy.ValidateVisualObject(item);
        }
    }
    // Mirror the editor's saved-query source relationship before the CAS.
    // Do not persist a shape that the client would refuse to reopen.
    private static void ValidateSavedQueryRelations(JsonElement owner,string key,int limit)
    {
        if(!owner.TryGetProperty(key,out var value))return;
        if(value.ValueKind!=JsonValueKind.Array||value.GetArrayLength()>limit)
            throw new ArgumentException("Invalid Saved Queries collection.");
        static string ReadSource(JsonElement query)
        {
            Object(query,"saved query source");
            var entity=Text(query,"entity");
            if(entity is not ("projects" or "persons" or "companies")||
               string.IsNullOrEmpty(Text(query,"sort"))||
               !query.TryGetProperty("descending",out var descending)||
               descending.ValueKind is not (JsonValueKind.True or JsonValueKind.False)||
               !query.TryGetProperty("filter",out var filter)||
               filter.ValueKind is not (JsonValueKind.Null or JsonValueKind.Object))
                throw new ArgumentException("Invalid Saved Query source shape.");
            return entity;
        }
        foreach(var query in value.EnumerateArray())
        {
            ReadSource(query);
            if(!query.TryGetProperty("selections",out var parts))
            {
                if(query.TryGetProperty("relationMode",out _)||query.TryGetProperty("relationLogic",out _))
                    throw new ArgumentException("Missing Saved Query selections.");
                continue;
            }
            var mode=Text(query,"relationMode");
            if(parts.ValueKind!=JsonValueKind.Array||parts.GetArrayLength() is <1 or >3||
                mode is not ("separate" or "related")||Text(query,"relationLogic") is not ("and" or "or"))
                throw new ArgumentException("Invalid Saved Query sources.");
            var sources=new HashSet<string>(StringComparer.Ordinal);
            var primary=parts[0];
            foreach(var part in parts.EnumerateArray())
            {
                var entity=ReadSource(part);
                if(!sources.Add(entity))throw new ArgumentException("Duplicate Saved Query source.");
                if(entity=="projects")primary=part;
            }
            foreach(var field in new[]{"entity","filter","sort","descending"})
                if(!EqualField(query,primary,field))throw new ArgumentException("Invalid Saved Query relationship.");
            if(mode=="related"&&(Text(primary,"entity")!="projects"||sources.Count<2))
                throw new ArgumentException("Invalid Saved Query relationship.");
        }
    }

    private static void ValidateProject(JsonElement data,bool validateSvg=false)
    {
        Object(data,"project data");
        if(validateSvg)StructuredSvgWritePolicy.ValidateCatalogs(data);
        var portfolios=Array(data,"portfolios");
        var ids=new HashSet<string>(StringComparer.Ordinal);
        JsonElement? selected=null;
        var active=Text(data,"activePortfolioId");
        if(data.TryGetProperty("activePortfolioId",out var activeValue)&&
           activeValue.ValueKind is not (JsonValueKind.String or JsonValueKind.Null))
            throw new ArgumentException("Invalid active portfolio identity.");
        foreach(var portfolio in portfolios)
        {
            Object(portfolio,"portfolio");
            if(validateSvg&&portfolio.TryGetProperty("pageNumberDefinition",out var number))StructuredSvgWritePolicy.ValidateVisualObject(number);
            ValidateSavedQueryRelations(portfolio,"nspDataProfiles",100);
            var id=Identity(portfolio,"id");
            if(!ids.Add(id))throw new ArgumentException("Duplicate portfolio identity.");
            var pages=Array(portfolio,"pages");
            var pageIds=new HashSet<string>(StringComparer.Ordinal);
            foreach(var page in pages)
            {
                ValidatePage(page,validateSvg);
                if(!pageIds.Add(Identity(page,"id")))throw new ArgumentException("Duplicate page identity.");
            }
            if(id==active)selected=portfolio.GetProperty("pages");
        }
        if(active is not null&&selected is null)
            throw new ArgumentException("Active portfolio does not exist.");
        if(data.TryGetProperty("pages",out var mirror))
        {
            if(mirror.ValueKind!=JsonValueKind.Array||
               (selected is { } source?!JsonElement.DeepEquals(mirror,source):mirror.GetArrayLength()!=0))
                throw new ArgumentException("Page mirror does not match the active portfolio.");
        }
    }
    internal static void ValidateWorkspace(JsonElement root,bool validateSvg=false)
    {
        ValidateProject(root,validateSvg);
        ValidateSavedQueryRelations(root,"globalQueries",500);
        var registry=Array(root,"projectWorkspaces",false);
        var ids=new HashSet<string>(StringComparer.Ordinal);
        var empty=EmptyRegistry(root);
        if(empty)
        {
            if(registry.Length!=0||root.GetProperty("portfolios").GetArrayLength()!=0)
                throw new ArgumentException("Empty project registry contains project data.");
        }
        else ids.Add(Identity(root,"activeWorkspaceId"));
        foreach(var entry in registry)
        {
            Object(entry,"inactive project");
            if(!ids.Add(Identity(entry,"id")))throw new ArgumentException("Duplicate project identity.");
            if(!entry.TryGetProperty("data",out var data))throw new ArgumentException("Missing inactive project data.");
            ValidateProject(data,validateSvg);
            if(Array(data,"projectWorkspaces",false).Length!=0)
                throw new ArgumentException("Nested project registry is not supported.");
        }
    }
    private static bool EqualField(JsonElement a,JsonElement b,string field)
    {
        bool ah=a.TryGetProperty(field,out var av),bh=b.TryGetProperty(field,out var bv);
        return ah==bh&&(!ah||JsonElement.DeepEquals(av,bv));
    }
    private static bool EqualCatalog(JsonElement a,JsonElement b,string field)
    {
        // Old snapshots may omit an empty shared collection.
        var av=Array(a,field,false);var bv=Array(b,field,false);
        return av.Length==bv.Length&&av.Zip(bv).All(p=>JsonElement.DeepEquals(p.First,p.Second));
    }
    private static bool EqualProjectData(JsonElement a,JsonElement b)
    {
        var keys=a.EnumerateObject().Select(p=>p.Name).Concat(b.EnumerateObject().Select(p=>p.Name))
            .Where(k=>!NonProjectFields.Contains(k)).Distinct(StringComparer.Ordinal);
        return keys.All(k=>EqualField(a,b,k));
    }
    private static void Unchanged(bool condition)
    {
        if(!condition)throw new ArgumentException("Project deletion would change unrelated workspace data. Save the current workspace and retry.");
    }
    internal static HashSet<string> ProjectCopyReferences(string previous,string candidate,ProjectCopyAssetScope copy,
        CancellationToken ct)
    {
        using var priorDocument=JsonDocument.Parse(previous,new JsonDocumentOptions{MaxDepth=256});
        using var nextDocument=JsonDocument.Parse(candidate,new JsonDocumentOptions{MaxDepth=256});
        var prior=priorDocument.RootElement;var next=nextDocument.RootElement;
        var priorActive=Identity(prior,"activeWorkspaceId");
        var nextActive=Identity(next,"activeWorkspaceId");
        var oldEntries=Array(prior,"projectWorkspaces",false).ToDictionary(p=>Identity(p,"id"),StringComparer.Ordinal);
        var newEntries=Array(next,"projectWorkspaces",false).ToDictionary(p=>Identity(p,"id"),StringComparer.Ordinal);
        if(EmptyRegistry(prior)||EmptyRegistry(next)||priorActive!=nextActive||
            copy.TargetProjectId==priorActive||oldEntries.ContainsKey(copy.TargetProjectId)||
            !newEntries.Remove(copy.TargetProjectId,out var target)||
            !newEntries.Keys.ToHashSet(StringComparer.Ordinal).SetEquals(oldEntries.Keys)||
            (copy.SourceProjectId!=priorActive&&!oldEntries.ContainsKey(copy.SourceProjectId)))
            throw new ArgumentException("Project copy must add exactly its new target to the current registry.");
        var source=copy.SourceProjectId==priorActive?prior:oldEntries[copy.SourceProjectId].GetProperty("data");
        var sourceRefs=ReferencedProjectDigests(source,ct);
        sourceRefs.IntersectWith(ReferencedProjectDigests(target.GetProperty("data"),ct));
        return sourceRefs;
    }

    internal static HashSet<string> ProjectImportInlineReferences(string? previous,string candidate,string target,CancellationToken ct)
    {
        using var nextDoc=JsonDocument.Parse(candidate,new JsonDocumentOptions{MaxDepth=256});
        using var previousDoc=previous is null?null:JsonDocument.Parse(previous,new JsonDocumentOptions{MaxDepth=256});
        var next=nextDoc.RootElement;
        var expected=new HashSet<string>(StringComparer.Ordinal);
        if(previousDoc is not null)
        {
            var prior=previousDoc.RootElement;
            foreach(var old in Array(prior,"projectWorkspaces",false))expected.Add(Identity(old,"id"));
            if(!EmptyRegistry(prior))expected.Add(Identity(prior,"activeWorkspaceId"));
        }
        if(EmptyRegistry(next)||Identity(next,"activeWorkspaceId")!=target||expected.Contains(target)||
            !expected.SetEquals(Array(next,"projectWorkspaces",false).Select(x=>Identity(x,"id"))))
            throw new ArgumentException("ZIP import must add exactly its new active target to the current registry.");
        var result=new HashSet<string>(StringComparer.Ordinal);
        void Visit(JsonElement node)
        {
            ct.ThrowIfCancellationRequested();
            if(node.ValueKind==JsonValueKind.Object)
                foreach(var prop in node.EnumerateObject())
                {
                    if(prop.Name is "src" or "thumbnail" && prop.Value.ValueKind==JsonValueKind.Object&&
                        Text(prop.Value,"$nspStoredImageV3") is { } digest)
                        result.Add(digest);
                    else Visit(prop.Value);
                }
            else if(node.ValueKind==JsonValueKind.Array)
                foreach(var child in node.EnumerateArray())Visit(child);
        }
        foreach(var prop in next.EnumerateObject())
            if(!NonProjectFields.Contains(prop.Name))Visit(prop.Value);
        return result;
    }

    private static HashSet<string> ReferencedProjectDigests(JsonElement data,CancellationToken ct)
    {
        const string prefix="/api/v1/assets/";
        var result=new HashSet<string>(StringComparer.Ordinal);
        void Visit(JsonElement value)
        {
            ct.ThrowIfCancellationRequested();
            if(value.ValueKind==JsonValueKind.Object)
                foreach(var field in value.EnumerateObject())
                {
                    if(field.Name is "image" or "src" or "thumbnail" && field.Value.ValueKind==JsonValueKind.String &&
                        field.Value.GetString() is { } url && url.StartsWith(prefix,StringComparison.Ordinal) &&
                        url.Length==prefix.Length+64)
                    {
                        var digest=url[prefix.Length..];
                        if(digest.All(c=>c is >= '0' and <= '9' or >= 'a' and <= 'f'))result.Add(digest);
                    }
                    else Visit(field.Value);
                }
            else if(value.ValueKind==JsonValueKind.Array)
                foreach(var child in value.EnumerateArray())Visit(child);
        }
        foreach(var field in data.EnumerateObject())
            if(!NonProjectFields.Contains(field.Name))Visit(field.Value);
        return result;
    }

    internal static void ValidateDeletion(string previous,string candidate,string target)
    {
        using var priorDocument=JsonDocument.Parse(previous,new JsonDocumentOptions{MaxDepth=256});
        using var nextDocument=JsonDocument.Parse(candidate,new JsonDocumentOptions{MaxDepth=256});
        var prior=priorDocument.RootElement;var next=nextDocument.RootElement;
        ValidateWorkspace(prior);ValidateWorkspace(next);
        if(EmptyRegistry(prior))throw new ArgumentException("Project registry is empty.");
        var priorActive=Identity(prior,"activeWorkspaceId");
        var oldEntries=Array(prior,"projectWorkspaces",false).ToDictionary(p=>Identity(p,"id"),StringComparer.Ordinal);
        var newEntries=Array(next,"projectWorkspaces",false).ToDictionary(p=>Identity(p,"id"),StringComparer.Ordinal);
        var remaining=new HashSet<string>(oldEntries.Keys,StringComparer.Ordinal){priorActive};
        Unchanged(remaining.Remove(target));
        var nextActive=EmptyRegistry(next)?null:Identity(next,"activeWorkspaceId");
        var actual=new HashSet<string>(newEntries.Keys,StringComparer.Ordinal);
        if(nextActive is not null)actual.Add(nextActive);
        Unchanged(remaining.SetEquals(actual));
        foreach(var field in SharedFields)Unchanged(EqualCatalog(prior,next,field));
        // globalTemplates is a derived mirror of the authoritative root catalog.
        if(next.TryGetProperty("globalTemplates",out var mirror))
        {
            Object(mirror,"global catalog mirror");
            foreach(var field in SharedFields.Where(f=>f!="globalImageLibrary"))
                Unchanged(EqualCatalog(next,mirror,field));
        }
        foreach(var entry in newEntries)
            Unchanged(oldEntries.TryGetValue(entry.Key,out var old)&&JsonElement.DeepEquals(old,entry.Value));
        if(target!=priorActive)
        {
            Unchanged(nextActive==priorActive&&EqualProjectData(prior,next));
            foreach(var field in new[]{"activeWorkspaceName","activeWorkspaceCreator","activeWorkspaceCreatorKind","activeWorkspaceCreatedAt"})
                Unchanged(EqualField(prior,next,field));
        }
        else if(nextActive is not null)
        {
            // Promotion may add root metadata and shared catalogs, but it may
            // not change any project-owned content of the promoted project.
            Unchanged(oldEntries.TryGetValue(nextActive,out var promoted));
            var data=promoted.GetProperty("data");
            Unchanged(EqualProjectData(data,next));
            Unchanged(Text(promoted,"name")==Text(next,"activeWorkspaceName"));
            Unchanged((Text(promoted,"createdBy")??Text(data,"activeWorkspaceCreator")??"")==
                      (Text(next,"activeWorkspaceCreator")??""));
            Unchanged((Text(promoted,"createdByKind")??Text(data,"activeWorkspaceCreatorKind")??"")==
                      (Text(next,"activeWorkspaceCreatorKind")??""));
            Unchanged((Text(promoted,"createdAt")??Text(data,"activeWorkspaceCreatedAt")??"")==
                      (Text(next,"activeWorkspaceCreatedAt")??""));
        }
    }
}
