using System.Globalization;
using System.Text.Json;

namespace NSP.Portfolio.Server;

internal sealed class OfficeQuerySource(OfficeConnection connection)
{
    internal sealed record Request(string? Entity,string? ProfileId,string? Revision,JsonElement? Filter,string? Sort,bool Descending=false,int Page=1,JsonElement? Related=null,string? ConnectionId=null);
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
    private static object Body(Request request,int page,int pageSize,bool includeRelated=false)
    {
        if(request.Sort is {Length:>100}||(request.Filter?.GetRawText().Length??0)+(request.Related?.GetRawText().Length??0)>60000)
            throw new ArgumentException("Query exceeds its limits.");
        if(request.Related is not { } related||related.ValueKind==JsonValueKind.Null)
            return new{filter=request.Filter,sort=request.Sort??"id",descending=request.Descending,page,pageSize};
        if(request.Entity!="projects"||related.ValueKind!=JsonValueKind.Object)throw new ArgumentException("Related queries require Projects.");
        var relation=related.EnumerateObject().ToDictionary(p=>p.Name,p=>(object?)p.Value.Clone(),StringComparer.Ordinal);
        relation["includeRows"]=includeRelated;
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
        using var d=await s.Json("api/v1/portfolio/query/"+entity,HttpMethod.Post,Body(request,request.Page,50,true),ct);
        var (items,more)=Verify(d.RootElement,entity,request.Page,50);
        return new{entity,connectionId=s.SourceId,page=request.Page,hasMore=more,items=items.EnumerateArray().Select(r=>PreviewRow(r,true)).ToArray()};
    },ct);
    private static readonly string[] PreviewFields=["id","projectCode","projectName","propertyName","portfolioExportName","description",
        "displayName","legalName","website","countryId","countryCode","country","provinceId","province","cityId","city","hotelStars","portfolioYear","useInPortfolio"];
    private static Dictionary<string,object?> PreviewRow(JsonElement row,bool includeRelations)
    {
        var result=new Dictionary<string,object?>(StringComparer.Ordinal);
        result["id"]=RowId(row).ToString(CultureInfo.InvariantCulture);
        foreach(var name in PreviewFields.Where(n=>n!="id"))
        {
            if(!row.TryGetProperty(name,out var value))continue;
            if(name.EndsWith("Id",StringComparison.Ordinal)&&value.ValueKind==JsonValueKind.Number)
                result[name]=value.GetInt64().ToString(CultureInfo.InvariantCulture);
            else result[name]=value.Clone();
        }
        if(row.TryGetProperty("systemNames",out var systems))result["systemId"]=systems.Clone();
        // Keep the V355 preview aliases for older clients.
        result["name"]=Text(row,"portfolioExportName")??Text(row,"projectName")??Text(row,"displayName");
        result["stars"]=Number(row,"hotelStars");result["year"]=Number(row,"portfolioYear");
        if(includeRelations)
            foreach(var name in new[]{"relatedPersons","relatedCompanies"})
            {
                if(!row.TryGetProperty(name,out var related))continue;
                if(related.ValueKind!=JsonValueKind.Array||related.GetArrayLength()>1000)throw new InvalidDataException("Invalid related party response.");
                result[name]=related.EnumerateArray().Select(item=>new{
                    party=PreviewRow(item.GetProperty("party"),false),roles=item.GetProperty("roles").Clone()
                }).ToArray();
            }
        return result;
    }
    internal Task<object> Snapshot(Request request,CancellationToken ct)
    {
        if(Entity(request.Entity)!="projects"||!Id(request.ProfileId)||!Id(request.Revision))throw new ArgumentException("Select a saved Projects data profile.");
        return connection.Run<object>(async s=>{
            s.RequireSource(request.ConnectionId);
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);timeout.CancelAfter(TimeSpan.FromSeconds(90));
            var records=new List<object>();var ids=new HashSet<long>();long inputBytes=0;
            const int size=200;
            for(int page=1;;page++)
            {
                using var d=await s.Json("api/v1/portfolio/query/projects",HttpMethod.Post,Body(request,page,size),timeout.Token);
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
