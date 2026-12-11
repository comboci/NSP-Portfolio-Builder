using System.Globalization;
using System.Text.Json;

namespace NSP.Portfolio.Server;

internal sealed class OfficeQuerySource(OfficeConnection connection)
{
    internal sealed record Request(string? Entity,string? ProfileId,string? Revision,JsonElement? Filter,string? Sort,bool Descending=false,int Page=1,JsonElement? Related=null,string? ConnectionId=null,string[]? Fields=null);
    private static readonly HashSet<string> Entities=new(StringComparer.Ordinal){"projects","persons","companies"};
    private static string Entity(string? entity)=>entity is not null&&Entities.Contains(entity)?entity:throw new ArgumentException("Invalid data entity.");
    private static bool Id(string? id)=>id is {Length:>0 and <=128}&&id.All(c=>char.IsAsciiLetterOrDigit(c)||c is '_' or '-' or '.' or ':');
    internal Task<object> Schema(string entity,CancellationToken ct,string? expectedSource=null)=>connection.Run<object>(async s=>{
        s.RequireSource(expectedSource);
        using var d=await s.Json("api/v1/portfolio/query/"+Entity(entity)+"/schema",HttpMethod.Get,null,ct);
        var r=d.RootElement;
        if(r.GetProperty("version").GetInt32()!=1||r.GetProperty("entity").GetString()!=entity||
           r.GetProperty("fields").ValueKind!=JsonValueKind.Array||r.GetProperty("fields").GetArrayLength()>100)
            throw new InvalidDataException("Invalid Office query schema.");
        var options=new List<object>();
        if(entity=="projects"&&!r.TryGetProperty("options",out _))
        {
            // Optional dictionary. A dedicated account without BaseData.View
            // may still query by explicit system ID; never broaden its grants.
            try
            {
                using var definitions=await s.Json("api/v1/base/systems?includeInactive=true",HttpMethod.Get,null,ct);
                if(definitions.RootElement.ValueKind==JsonValueKind.Array&&definitions.RootElement.GetArrayLength()<=1000)
                    foreach(var item in definitions.RootElement.EnumerateArray())
                        options.Add(new{id=RowId(item).ToString(CultureInfo.InvariantCulture),name=Text(item,"name"),code=Text(item,"code")});
            }
            catch(HttpRequestException e) when(e.StatusCode is System.Net.HttpStatusCode.Forbidden or System.Net.HttpStatusCode.NotFound){}
        }
        return new{version=1,entity,connectionId=s.SourceId,fields=r.GetProperty("fields").Clone(),
            maxDepth=r.GetProperty("maxDepth").GetInt32(),maxNodes=r.GetProperty("maxNodes").GetInt32(),
            maxValues=r.GetProperty("maxValues").GetInt32(),maxPageSize=r.GetProperty("maxPageSize").GetInt32(),
            maxPage=r.GetProperty("maxPage").GetInt32(),systemOptions=options,
            options=r.TryGetProperty("options",out var choices)?choices.Clone():(JsonElement?)null,
            supportsRelated=r.TryGetProperty("supportsRelated",out var related)&&related.ValueKind==JsonValueKind.True};
    },ct);
    // The existing Office v1 contract rejects unmapped JSON members.
    // Keep projection/sorting at this PFB API boundary; only the established
    // filter, root ordering and paging members travel to NSPOffice.
    private static readonly string[] SharedFields=["id","countryId","countryCode","country","provinceId","province","cityId","city"];
    private static readonly HashSet<string> ProjectFields=new([..SharedFields,"projectCode","projectName","propertyName","portfolioExportName","description","hotelStars","portfolioYear","useInPortfolio","systemId"],StringComparer.Ordinal);
    private static readonly HashSet<string> PartyFields=new([..SharedFields,"displayName","legalName","website"],StringComparer.Ordinal);
    private static readonly HashSet<string> IntegerPartyFields=new(["id","countryId","provinceId","cityId"],StringComparer.Ordinal);
    internal sealed record RelatedSelection(JsonElement? Filter,string[]? Fields,string Sort,bool Descending);
    internal sealed record RelatedSpec(string Logic,RelatedSelection? Persons,RelatedSelection? Companies);
    internal sealed record PreviewSpec(string[]? Fields,RelatedSpec? Related);

    private static string[]? ValidateFields(string[]? fields,HashSet<string> allowed)
    {
        if(fields is null)return null; // older callers: preserve the prior DTO
        if(fields.Length==0||fields.Length>allowed.Count||fields.Any(f=>f is null||!allowed.Contains(f))||
           fields.Distinct(StringComparer.Ordinal).Count()!=fields.Length)
            throw new ArgumentException("Invalid output fields for this data entity.");
        return fields;
    }
    private static void RequireKeys(JsonElement value,params string[] allowed)
    {
        if(value.ValueKind!=JsonValueKind.Object)throw new ArgumentException("Invalid related selection.");
        var seen=new HashSet<string>(StringComparer.Ordinal);
        foreach(var p in value.EnumerateObject())
            if(!allowed.Contains(p.Name,StringComparer.Ordinal)||!seen.Add(p.Name))
                throw new ArgumentException("Unknown or duplicate related selection member.");
    }
    private static RelatedSelection? ParseSelection(JsonElement related,string name)
    {
        if(!related.TryGetProperty(name,out var selection)||selection.ValueKind==JsonValueKind.Null)return null;
        RequireKeys(selection,"filter","fields","sort","descending");
        JsonElement? filter=selection.TryGetProperty("filter",out var f)&&f.ValueKind!=JsonValueKind.Null?f.Clone():null;
        if(filter is { ValueKind:not JsonValueKind.Object })throw new ArgumentException("Invalid related filter.");
        string[]? fields=null;
        if(selection.TryGetProperty("fields",out var projected)&&projected.ValueKind!=JsonValueKind.Null)
        {
            if(projected.ValueKind!=JsonValueKind.Array||projected.GetArrayLength()>PartyFields.Count||
               projected.EnumerateArray().Any(v=>v.ValueKind!=JsonValueKind.String))
                throw new ArgumentException("Invalid related output fields.");
            fields=ValidateFields(projected.EnumerateArray().Select(v=>v.GetString()!).ToArray(),PartyFields);
        }
        var sort="id";
        if(selection.TryGetProperty("sort",out var sortValue)&&sortValue.ValueKind!=JsonValueKind.Null)
        {
            if(sortValue.ValueKind!=JsonValueKind.String||sortValue.GetString() is not string field||!PartyFields.Contains(field))
                throw new ArgumentException("Invalid related sort field.");
            sort=field;
        }
        bool descending=false;
        if(selection.TryGetProperty("descending",out var desc))
        {
            if(desc.ValueKind is not (JsonValueKind.True or JsonValueKind.False))throw new ArgumentException("Invalid related sort direction.");
            descending=desc.GetBoolean();
        }
        return new(filter,fields,sort,descending);
    }
    internal static PreviewSpec PreparePreview(Request request)
    {
        var entity=Entity(request.Entity);
        var allowed=entity=="projects"?ProjectFields:PartyFields;
        var fields=ValidateFields(request.Fields,allowed);
        if(request.Sort is string sort&&(!allowed.Contains(sort)||sort=="systemId"))
            throw new ArgumentException("Invalid root sort field.");
        if((request.Filter?.GetRawText().Length??0)+(request.Related?.GetRawText().Length??0)>60000)
            throw new ArgumentException("Query exceeds its limits.");
        if(request.Related is not { } related||related.ValueKind==JsonValueKind.Null)
            return new(fields,null);
        if(entity!="projects")throw new ArgumentException("Related queries require Projects.");
        RequireKeys(related,"logic","includeRows","persons","companies");
        var logic="and";
        if(related.TryGetProperty("logic",out var l))
        {
            if(l.ValueKind!=JsonValueKind.String||l.GetString() is not ("and" or "or"))throw new ArgumentException("Invalid related logic.");
            logic=l.GetString()!;
        }
        if(related.TryGetProperty("includeRows",out var include)&&include.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            throw new ArgumentException("Invalid related includeRows value.");
        var persons=ParseSelection(related,"persons");var companies=ParseSelection(related,"companies");
        if(persons is null&&companies is null)throw new ArgumentException("Select a related data type.");
        return new(fields,new(logic,persons,companies));
    }
    internal static object Body(Request request,PreviewSpec spec,int page,int pageSize,bool includeRelated=false)
    {
        if(spec.Related is not { } related)
            return new{filter=request.Filter,sort=request.Sort??"id",descending=request.Descending,page,pageSize};
        var relation=new Dictionary<string,object?>(StringComparer.Ordinal){["logic"]=related.Logic,["includeRows"]=includeRelated};
        if(related.Persons is { } persons)relation["persons"]=new{filter=persons.Filter};
        if(related.Companies is { } companies)relation["companies"]=new{filter=companies.Filter};
        return new{filter=request.Filter,sort=request.Sort??"id",descending=request.Descending,page,pageSize,related=relation};
    }
    private static long RowId(JsonElement row)
    {
        if(row.ValueKind!=JsonValueKind.Object||!row.TryGetProperty("id",out var value)||value.ValueKind!=JsonValueKind.Number||
           !value.TryGetInt64(out var id)||id<=0)throw new InvalidDataException("Invalid Office row ID.");
        return id;
    }
    private static (JsonElement Items,bool More) Verify(JsonElement r,string entity,int page,int size)
    {
        if(r.ValueKind!=JsonValueKind.Object||r.GetProperty("version").GetInt32()!=1||r.GetProperty("entity").GetString()!=entity||
           r.GetProperty("page").GetInt32()!=page||r.GetProperty("pageSize").GetInt32()!=size||
           r.GetProperty("items").ValueKind!=JsonValueKind.Array||r.GetProperty("items").GetArrayLength()>size)
            throw new InvalidDataException("Invalid Office query response.");
        var items=r.GetProperty("items");bool more=r.GetProperty("hasMore").GetBoolean();
        if(more&&items.GetArrayLength()!=size)throw new InvalidDataException("Incomplete Office query page.");
        var ids=new HashSet<long>();foreach(var item in items.EnumerateArray())if(!ids.Add(RowId(item)))throw new InvalidDataException("Duplicate Office row ID.");
        return(items,more);
    }
    internal Task<object> Preview(Request request,CancellationToken ct)=>connection.Run<object>(async s=>{
        s.RequireSource(request.ConnectionId);
        var entity=Entity(request.Entity);
        if(request.Page is <1 or >10000)throw new ArgumentException("Invalid preview page.");
        var spec=PreparePreview(request);
        using var d=await s.Json("api/v1/portfolio/query/"+entity,HttpMethod.Post,Body(request,spec,request.Page,50,true),ct);
        var (items,more)=Verify(d.RootElement,entity,request.Page,50);
        return new{entity,connectionId=s.SourceId,page=request.Page,hasMore=more,items=items.EnumerateArray().Select(r=>ProjectPreviewRow(r,spec)).ToArray()};
    },ct);
    private static readonly string[] PreviewFields=["id","projectCode","projectName","propertyName","portfolioExportName","description",
        "displayName","legalName","website","countryId","countryCode","country","provinceId","province","cityId","city","hotelStars","portfolioYear","useInPortfolio","systemId"];
    private static Dictionary<string,object?> PreviewRow(JsonElement row,string[]? fields)
    {
        var id=RowId(row); // verify identity even when ID is not in the projection
        var result=new Dictionary<string,object?>(StringComparer.Ordinal);
        foreach(var name in fields??PreviewFields)
        {
            if(name=="id"){result[name]=id.ToString(CultureInfo.InvariantCulture);continue;}
            if(!row.TryGetProperty(name=="systemId"?"systemNames":name,out var value))
            {
                if(fields is not null)result[name]=null; // nullable/omitted upstream field
                continue;
            }
            if(name!="systemId"&&name.EndsWith("Id",StringComparison.Ordinal)&&value.ValueKind==JsonValueKind.Number)
                result[name]=value.GetInt64().ToString(CultureInfo.InvariantCulture);
            else result[name]=value.Clone();
        }
        if(fields is null)
        {
            // Compatibility for callers without an explicit projection.
            result["name"]=Text(row,"portfolioExportName")??Text(row,"projectName")??Text(row,"displayName");
            result["stars"]=Number(row,"hotelStars");result["year"]=Number(row,"portfolioYear");
        }
        return result;
    }
    private static JsonElement SortValue(JsonElement row,string field)
    {
        if(!row.TryGetProperty(field,out var value)||value.ValueKind==JsonValueKind.Null)return default;
        if(IntegerPartyFields.Contains(field))
        {
            if(value.ValueKind!=JsonValueKind.Number||!value.TryGetInt64(out _))throw new InvalidDataException("Invalid related sort value.");
        }
        else if(value.ValueKind!=JsonValueKind.String)throw new InvalidDataException("Invalid related sort value.");
        return value;
    }
    // Related lists are bounded by the existing upstream API. Sort each list
    // before projecting so the selected sort field need not be visible.
    // Nulls last in both directions; numeric IDs use Int64, text ordinal
    // case-insensitive, ties always use ascending party ID.
    private static int CompareSortValues(JsonElement a,JsonElement b,string field,bool descending)
    {
        bool missingA=a.ValueKind==JsonValueKind.Undefined,missingB=b.ValueKind==JsonValueKind.Undefined;
        if(missingA||missingB)return missingA==missingB?0:missingA?1:-1;
        int order=IntegerPartyFields.Contains(field)?a.GetInt64().CompareTo(b.GetInt64()):
            StringComparer.OrdinalIgnoreCase.Compare(a.GetString(),b.GetString());
        return descending?-Math.Sign(order):Math.Sign(order);
    }
    private static object[] RelatedRows(JsonElement row,string name,RelatedSelection spec)
    {
        if(!row.TryGetProperty(name,out var related)||related.ValueKind!=JsonValueKind.Array||related.GetArrayLength()>1000)
            throw new InvalidDataException("Invalid related party response.");
        var seen=new HashSet<long>();
        var rows=related.EnumerateArray().Select(item=>{
            var party=item.GetProperty("party");var id=RowId(party);var roles=item.GetProperty("roles");
            if(!seen.Add(id)||roles.ValueKind!=JsonValueKind.Array||roles.GetArrayLength()>4000||
               roles.EnumerateArray().Any(r=>r.ValueKind!=JsonValueKind.String))
                throw new InvalidDataException("Invalid related party record.");
            return new{Party=party,Id=id,Roles=roles.Clone(),Value=SortValue(party,spec.Sort)};
        }).ToArray();
        return rows.OrderBy(r=>r.Value,Comparer<JsonElement>.Create((a,b)=>CompareSortValues(a,b,spec.Sort,spec.Descending)))
            .ThenBy(r=>r.Id).Select(r=>(object)new{party=PreviewRow(r.Party,spec.Fields),roles=r.Roles}).ToArray();
    }
    internal static Dictionary<string,object?> ProjectPreviewRow(JsonElement row,PreviewSpec spec)
    {
        var result=PreviewRow(row,spec.Fields);
        if(spec.Related?.Persons is { } persons)result["relatedPersons"]=RelatedRows(row,"relatedPersons",persons);
        if(spec.Related?.Companies is { } companies)result["relatedCompanies"]=RelatedRows(row,"relatedCompanies",companies);
        return result;
    }
    internal Task<object> Snapshot(Request request,CancellationToken ct)
    {
        if(Entity(request.Entity)!="projects"||!Id(request.ProfileId)||!Id(request.Revision))throw new ArgumentException("Select a saved Projects data profile.");
        var spec=PreparePreview(request);
        return connection.Run<object>(async s=>{
            s.RequireSource(request.ConnectionId);
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);timeout.CancelAfter(TimeSpan.FromSeconds(90));
            var records=new List<object>();var ids=new HashSet<long>();long inputBytes=0;
            const int size=200;
            for(int page=1;;page++)
            {
                using var d=await s.Json("api/v1/portfolio/query/projects",HttpMethod.Post,Body(request,spec,page,size),timeout.Token);
                var (items,more)=Verify(d.RootElement,"projects",page,size);
                inputBytes+=items.GetRawText().Length;
                if(inputBytes>12*1024*1024)throw new InvalidDataException("Data profile is too large; refine the query.");
                foreach(var row in items.EnumerateArray())
                {
                    var id=RowId(row);
                    if(!ids.Add(id)||ids.Count>2000)throw new InvalidDataException("Duplicate IDs or over 2000 records; refine the query.");
                    var key=id.ToString(CultureInfo.InvariantCulture);
                    var lat=Number(row,"latitude");var lon=Number(row,"longitude");
                    records.Add(new{recordId=key,projectId=key,hotelName=Text(row,"propertyName"),
                        projectName=Text(row,"portfolioExportName")??Text(row,"projectName"),
                        countryCode=Text(row,"countryCode")?.ToUpperInvariant(),country=Text(row,"country"),
                        cityFa=Text(row,"city"),provinceFa=Text(row,"province"),
                        latitude=lat.HasValue&&lon.HasValue?lat:null,longitude=lat.HasValue&&lon.HasValue?lon:null,
                        stars=Number(row,"hotelStars"),projectYear=Number(row,"portfolioYear"),
                        description=Text(row,"description"),lastModified=Text(row,"lastModified"),
                        implementedSystems=row.TryGetProperty("systemNames",out var systems)?(JsonElement?)systems.Clone():null});
                }
                if(!more)break;
                if(records.Count>=2000)throw new InvalidDataException("Data profile exceeds 2000 rows; refine the query.");
            }
            return new{schemaVersion=1,source=new{provider="NSPOffice",profileId=request.ProfileId,kind="query",revision=request.Revision,connectionId=s.SourceId},loadedAt=DateTimeOffset.UtcNow.ToString("O"),records};
        },ct);
    }
    private static string? Text(JsonElement row,string name)=>row.TryGetProperty(name,out var v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;
    private static double? Number(JsonElement row,string name)=>row.TryGetProperty(name,out var v)&&v.ValueKind==JsonValueKind.Number&&v.TryGetDouble(out var n)&&double.IsFinite(n)?n:null;
}
