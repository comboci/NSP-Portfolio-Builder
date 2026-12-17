using System.Globalization;
using System.Text.Json;

namespace NSP.Portfolio.Server;

internal sealed class OfficeQuerySource(OfficeConnection connection)
{
    internal sealed record Request(string? Entity,string? ProfileId,string? Revision,JsonElement? Filter,string? Sort,bool Descending=false,int Page=1,JsonElement? Related=null,string? ConnectionId=null,string[]? Fields=null);
    private static readonly HashSet<string> Entities=new(StringComparer.Ordinal){"projects","persons","companies"};
    private static string Entity(string? entity)=>entity is not null&&Entities.Contains(entity)?entity:throw new ArgumentException("Invalid data entity.");
    private static bool Id(string? id)=>id is {Length:>0 and <=128}&&id.All(c=>char.IsAsciiLetterOrDigit(c)||c is '_' or '-' or '.' or ':');
    internal Task<object> Schema(string entity,CancellationToken caller,string? expectedSource=null)=>connection.Run<object>(async (s,ct)=>{
        s.RequireSource(expectedSource);
        using var d=await s.Json("api/v1/portfolio/query/"+Entity(entity)+"/schema",HttpMethod.Get,null,ct);
        var r=d.RootElement;
        ValidateSchema(r,entity);
        var options=new List<object>();
        string? optionsWarning=null;
        if(entity=="projects"&&(!r.TryGetProperty("options",out var suppliedOptions)||suppliedOptions.ValueKind==JsonValueKind.Null))
        {
            // Optional dictionary. A dedicated account without BaseData.View
            // may still query by explicit system ID; never broaden its grants.
            try
            {
                using var dictionaryDeadline=CancellationTokenSource.CreateLinkedTokenSource(ct);
                dictionaryDeadline.CancelAfter(TimeSpan.FromSeconds(5));
                using var definitions=await s.Json("api/v1/base/systems?includeInactive=true",HttpMethod.Get,null,dictionaryDeadline.Token);
                if(definitions.RootElement.ValueKind!=JsonValueKind.Array||definitions.RootElement.GetArrayLength()>1000)
                    throw new InvalidDataException("Invalid Office system dictionary.");
                var ids=new HashSet<long>();
                foreach(var item in definitions.RootElement.EnumerateArray())
                {
                    var id=RowId(item);
                    if(!ids.Add(id)||id>9_007_199_254_740_991L)
                        throw new InvalidDataException("Duplicate or unsafe Office system ID.");
                    options.Add(new{id=id.ToString(CultureInfo.InvariantCulture),name=Text(item,"name"),code=Text(item,"code")});
                }
            }
            catch(HttpRequestException e) when(e.StatusCode!=System.Net.HttpStatusCode.Unauthorized)
            {options.Clear();optionsWarning="فهرست اختیاری سیستم‌ها در دسترس نیست؛ مقدار شناسه را دستی وارد کنید.";}
            catch(Exception e) when(e is JsonException or InvalidDataException or InvalidOperationException or KeyNotFoundException or FormatException or OfficeConnection.OfficeTimeoutException)
            {options.Clear();optionsWarning="فهرست اختیاری سیستم‌ها معتبر یا در دسترس نیست؛ مقدار شناسه را دستی وارد کنید.";}
            catch(OperationCanceledException) when(!ct.IsCancellationRequested)
            {options.Clear();optionsWarning="دریافت فهرست اختیاری سیستم‌ها پایان نیافت؛ مقدار شناسه را دستی وارد کنید.";}
        }
        var known=KnownFields(r,entity);
        var choices=new Dictionary<string,JsonElement>(StringComparer.Ordinal);
        if(r.TryGetProperty("options",out var supplied)&&supplied.ValueKind==JsonValueKind.Object)
            foreach(var entry in supplied.EnumerateObject())if(known.ContainsKey(entry.Name))choices.Add(entry.Name,entry.Value.Clone());
        return new{version=1,entity,connectionId=s.SourceId,fields=known.Values.ToArray(),missingOptionalFields=MissingOptionalFields(r,entity),
            maxDepth=r.GetProperty("maxDepth").GetInt32(),maxNodes=r.GetProperty("maxNodes").GetInt32(),
            maxValues=r.GetProperty("maxValues").GetInt32(),maxPageSize=r.GetProperty("maxPageSize").GetInt32(),
            maxPage=r.GetProperty("maxPage").GetInt32(),systemOptions=options,optionsWarning,
            options=choices,
            supportsRelated=r.TryGetProperty("supportsRelated",out var related)&&related.ValueKind==JsonValueKind.True};
    },caller,OfficeConnection.RequireIdentity(expectedSource),TimeSpan.FromSeconds(60));
    // The existing Office v1 contract rejects unmapped JSON members.
    // Keep projection/sorting at this PFB API boundary; only the established
    // filter, root ordering and paging members travel to NSPOffice.
    private static readonly string[] SharedFields=["id","countryId","countryCode","country","provinceId","province","cityId","city"];
    private static readonly HashSet<string> ProjectFields=new([..SharedFields,"projectCode","projectName","propertyName","portfolioExportName","description","hotelStars","portfolioYear","useInPortfolio","systemId"],StringComparer.Ordinal);
    private static readonly HashSet<string> PartyFields=new([..SharedFields,"displayName","legalName","website"],StringComparer.Ordinal);
    private static readonly HashSet<string> OptionalFields=new(["portfolioExportName","description","website"],StringComparer.Ordinal);
    private static HashSet<string> AllowedFields(string entity)=>Entity(entity)=="projects"?ProjectFields:PartyFields;
    private static Dictionary<string,JsonElement> KnownFields(JsonElement root,string entity)=>root.GetProperty("fields").EnumerateArray()
        .Where(f=>AllowedFields(entity).Contains(f.GetProperty("name").GetString()!))
        .ToDictionary(f=>f.GetProperty("name").GetString()!,f=>f.Clone(),StringComparer.Ordinal);
    internal static string[] MissingOptionalFields(JsonElement root,string entity)
    {
        var known=KnownFields(root,entity);
        return AllowedFields(entity).Where(f=>OptionalFields.Contains(f)&&!known.ContainsKey(f)).Order(StringComparer.Ordinal).ToArray();
    }
    private static readonly HashSet<string> IntegerPartyFields=new(["id","countryId","provinceId","cityId"],StringComparer.Ordinal);
    private static string FieldType(string field)=>field switch
    {
        "id" or "countryId" or "provinceId" or "cityId" or "hotelStars" or "portfolioYear"=>"integer",
        "useInPortfolio"=>"boolean","systemId"=>"system",_=>"text"
    };
    private static bool NullableField(string name)=>name is not ("id" or "projectCode" or "projectName" or "displayName" or "useInPortfolio" or "systemId");
    private static string[] Operators(string type,bool nullable)
    {
        string[] ops=type switch
        {
            "system"=>["eq","in"],"integer"=>["eq","ne","in","gt","gte","lt","lte"],
            "boolean"=>["eq","ne"],"text"=>["eq","ne","in","contains","startsWith"],
            _=>throw new InvalidDataException("Invalid Office field type.")
        };
        return nullable&&type!="system"?[..ops,"isNull","isNotNull"]:ops;
    }
    internal static void ValidateSchema(JsonElement root,string entity)
    {
        OfficeDataContract.Object(root);
        var allowed=AllowedFields(entity);
        if(root.GetProperty("version").GetInt32()!=1||root.GetProperty("entity").GetString()!=entity||
           root.GetProperty("fields") is not {ValueKind:JsonValueKind.Array} fields||
           fields.GetArrayLength() is <1 or >100||
           root.GetProperty("maxDepth").GetInt32()!=4||root.GetProperty("maxNodes").GetInt32()!=40||
           root.GetProperty("maxValues").GetInt32()!=20||root.GetProperty("maxPageSize").GetInt32()!=200||
           root.GetProperty("maxPage").GetInt32()!=10000)
            throw new InvalidDataException("Unsupported Office query schema or limits.");
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var types=new Dictionary<string,string>(StringComparer.Ordinal);
        foreach(var f in fields.EnumerateArray())
        {
            OfficeDataContract.Object(f);
            string name=f.GetProperty("name").GetString()??"";
            string type=f.GetProperty("type").GetString()??"";
            bool known=allowed.Contains(name);
            if(name.Length is <1 or >128||!name.All(c=>char.IsAsciiLetterOrDigit(c)||c=='_')||!seen.Add(name)||
               type is not ("text" or "integer" or "boolean" or "system")||known&&type!=FieldType(name))
                throw new InvalidDataException("Invalid Office field contract.");
            var sortable=f.GetProperty("sortable").GetBoolean();
            var nullable=f.GetProperty("nullable").GetBoolean();
            if(known&&(nullable!=NullableField(name)||name=="systemId"&&sortable||name=="id"&&!sortable))
                throw new InvalidDataException("Invalid Office field nullability.");
            var expected=Operators(type,nullable);
            var ops=f.GetProperty("operators");
            if(ops.ValueKind!=JsonValueKind.Array||ops.GetArrayLength() is <1 or >20||
               ops.EnumerateArray().Any(v=>v.ValueKind!=JsonValueKind.String||!expected.Contains(v.GetString(),StringComparer.Ordinal))||
               ops.EnumerateArray().Select(v=>v.GetString()).Distinct(StringComparer.Ordinal).Count()!=ops.GetArrayLength())
                throw new InvalidDataException("Invalid Office filter operators.");
            types.Add(name,type);
        }
        if(allowed.Any(name=>!OptionalFields.Contains(name)&&!types.ContainsKey(name)))
            throw new InvalidDataException("Missing mandatory Office query field.");
        if(root.TryGetProperty("supportsRelated",out var related)&&
           (related.ValueKind is not (JsonValueKind.True or JsonValueKind.False)||related.GetBoolean()&&entity!="projects"))
            throw new InvalidDataException("Invalid Office related capability.");
        if(root.TryGetProperty("options",out var options)&&options.ValueKind!=JsonValueKind.Null)
        {
            OfficeDataContract.Object(options);
            foreach(var entry in options.EnumerateObject())
            {
                if(!types.TryGetValue(entry.Name,out var type))throw new InvalidDataException("Unknown Office filter option.");
                OfficeDataContract.Object(entry.Value);
                _=entry.Value.GetProperty("complete").GetBoolean();
                var items=entry.Value.GetProperty("items");
                if(items.ValueKind!=JsonValueKind.Array||items.GetArrayLength()>1000)
                    throw new InvalidDataException("Invalid Office filter option count.");
                foreach(var item in items.EnumerateArray())
                {
                    OfficeDataContract.Object(item);
                    var value=item.GetProperty("value");
                    bool valid=type=="text"?value.ValueKind==JsonValueKind.String&&value.GetString()!.Length<=300:
                        type=="boolean"?value.ValueKind is JsonValueKind.True or JsonValueKind.False:
                        value.ValueKind==JsonValueKind.Number&&value.TryGetInt64(out long number)&&
                        number>=-9_007_199_254_740_991L&&number<=9_007_199_254_740_991L;
                    if(!valid||OfficeDataContract.Text(item,"label",500) is null)
                        throw new InvalidDataException("Invalid or unsafe Office filter option value.");
                }
            }
        }
    }
    private static void ValidateFilter(JsonElement? filter,HashSet<string> allowed)
    {
        if(filter is null||filter.Value.ValueKind==JsonValueKind.Null)return;
        int count=0;
        void Visit(JsonElement node,int depth)
        {
            if(++count>40||depth>4)throw new ArgumentException("Query filter exceeds its limits.");
            RequireKeys(node,"logic","children","field","operator","value");
            if(node.TryGetProperty("logic",out var logic)||node.TryGetProperty("children",out _))
            {
                RequireKeys(node,"logic","children");
                if(logic.ValueKind!=JsonValueKind.String||logic.GetString() is not ("and" or "or")||
                   !node.TryGetProperty("children",out var children)||children.ValueKind!=JsonValueKind.Array||
                   children.GetArrayLength() is <1 or >20)
                    throw new ArgumentException("Invalid query filter group.");
                foreach(var child in children.EnumerateArray())Visit(child,depth+1);
                return;
            }
            if(!node.TryGetProperty("field",out var f)||f.ValueKind!=JsonValueKind.String||f.GetString() is not string field||
               !allowed.Contains(field)||!node.TryGetProperty("operator",out var o)||o.ValueKind!=JsonValueKind.String||
               o.GetString() is not string op||!Operators(FieldType(field),NullableField(field)).Contains(op,StringComparer.Ordinal))
                throw new ArgumentException("Invalid query filter field or operator.");
            node.TryGetProperty("value",out var value);
            if(op is "isNull" or "isNotNull")
            {
                if(value.ValueKind is not (JsonValueKind.Null or JsonValueKind.Undefined))
                    throw new ArgumentException("Null filter cannot have a value.");
                return;
            }
            var type=FieldType(field);
            bool Scalar(JsonElement v)=>type switch
            {
                "text"=>v.ValueKind==JsonValueKind.String&&v.GetString() is {Length:>0 and <=300},
                "boolean"=>v.ValueKind is JsonValueKind.True or JsonValueKind.False,
                _=>v.ValueKind==JsonValueKind.Number&&v.TryGetInt64(out var n)&&
                   (type!="system"||n>0)
            };
            if(op=="in")
            {
                if(value.ValueKind!=JsonValueKind.Array||value.GetArrayLength() is <1 or >20||!value.EnumerateArray().All(Scalar))
                    throw new ArgumentException("Invalid query filter values.");
            }
            else if(!Scalar(value))throw new ArgumentException("Invalid query filter value.");
        }
        Visit(filter.Value,1);
    }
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
        ValidateFilter(filter,PartyFields);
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
        var fields=ValidateFields(request.Fields,entity=="projects" ? new HashSet<string>(ProjectFields,StringComparer.Ordinal){"executedSystems"} : allowed);
        ValidateFilter(request.Filter,allowed);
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
    // Validate the real source capabilities again for every read. A saved v1
    // definition is not proof that this Office installation supports its fields.
    private static async Task ValidateCapabilities(OfficeConnection.Session session,Request request,PreviewSpec spec,CancellationToken ct)
    {
        async Task<Dictionary<string,JsonElement>> Load(string entity)
        {
            using var schema=await session.Json("api/v1/portfolio/query/"+entity+"/schema?includeOptions=false",HttpMethod.Get,null,ct);
            ValidateSchema(schema.RootElement,entity);
            if(entity=="projects"&&spec.Related is not null&&
               (!schema.RootElement.TryGetProperty("supportsRelated",out var related)||related.ValueKind!=JsonValueKind.True))
                throw new ArgumentException("Office projects: related filters and joins are unsupported; the saved query was not changed.");
            return KnownFields(schema.RootElement,entity);
        }
        static void Check(string entity,Dictionary<string,JsonElement> fields,JsonElement? filter,string sort,string[]? projection)
        {
            void Visit(JsonElement node)
            {
                if(node.TryGetProperty("children",out var children))
                {foreach(var child in children.EnumerateArray())Visit(child);return;}
                var name=node.GetProperty("field").GetString()!;
                var op=node.GetProperty("operator").GetString()!;
                if(!fields.TryGetValue(name,out var field))
                    throw new ArgumentException("Office "+entity+": unavailable filter field: "+name+". The saved query was not changed.");
                if(!field.GetProperty("operators").EnumerateArray().Any(v=>v.GetString()==op))
                    throw new ArgumentException("Office "+entity+": unsupported operator "+op+" for "+name+".");
            }
            if(filter is {ValueKind:JsonValueKind.Object} f)Visit(f);
            if(!fields.TryGetValue(sort,out var order)||!order.GetProperty("sortable").GetBoolean())
                throw new ArgumentException("Office "+entity+": unavailable sort field: "+sort+". The saved query was not changed.");
            // Only these display fields have documented legacy fallbacks.
            if(projection is not null)
                foreach(var field in projection)
                    if(!fields.ContainsKey(field)&&!OptionalFields.Contains(field)&&!(entity=="projects"&&field=="executedSystems"))
                        throw new ArgumentException("Office "+entity+": unavailable output field: "+field+".");
        }
        var entity=Entity(request.Entity);
        Check(entity,await Load(entity),request.Filter,request.Sort??"id",spec.Fields);
        if(spec.Related?.Persons is { } persons)Check("persons",await Load("persons"),persons.Filter,persons.Sort,persons.Fields);
        if(spec.Related?.Companies is { } companies)Check("companies",await Load("companies"),companies.Filter,companies.Sort,companies.Fields);
    }
    private static long RowId(JsonElement row)
    {
        OfficeDataContract.Object(row);
        if(!row.TryGetProperty("id",out var value)||value.ValueKind!=JsonValueKind.Number||
           !value.TryGetInt64(out var id)||id<=0)throw new InvalidDataException("Invalid Office row ID.");
        return id;
    }
    internal static (JsonElement Items,bool More) Verify(JsonElement r,string entity,int page,int size)
        => VerifyPage(r,entity,page,size,true);

    // Existence checks never expose unmarked rows to the caller.
    internal static bool HasAnyProject(JsonElement response)
        => VerifyPage(response,"projects",1,1,false).Items.GetArrayLength()!=0;

    private static (JsonElement Items,bool More) VerifyPage(JsonElement r,string entity,int page,int size,bool requireMarked)
    {
        OfficeDataContract.Object(r);
        if(r.ValueKind!=JsonValueKind.Object||r.GetProperty("version").GetInt32()!=1||r.GetProperty("entity").GetString()!=entity||
           r.GetProperty("page").GetInt32()!=page||r.GetProperty("pageSize").GetInt32()!=size||
           r.GetProperty("items").ValueKind!=JsonValueKind.Array||r.GetProperty("items").GetArrayLength()>size)
            throw new InvalidDataException("Invalid Office query response.");
        var items=r.GetProperty("items");bool more=r.GetProperty("hasMore").GetBoolean();
        if(more&&items.GetArrayLength()!=size)throw new InvalidDataException("Incomplete Office query page.");
        var ids=new HashSet<long>();
        foreach(var item in items.EnumerateArray())
        {
            if(!ids.Add(RowId(item)))throw new InvalidDataException("Duplicate Office row ID.");
            // Advertised non-null names/codes and the project eligibility flag
            // must be present even when the caller chooses a smaller projection.
            static void RequireText(JsonElement row,string name)
            {
                if(!row.TryGetProperty(name,out var value)||value.ValueKind!=JsonValueKind.String)
                    throw new InvalidDataException("Missing or invalid required Office row field: "+name+".");
                _=OfficeDataContract.Text(row,name);
            }
            if(entity=="projects")
            {
                RequireText(item,"projectCode");RequireText(item,"projectName");
                if(!item.TryGetProperty("useInPortfolio",out var flag)||flag.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                    throw new InvalidDataException("Missing or invalid required Office row field: useInPortfolio.");
                // The outgoing filter is not proof that Office applied it. Do not pass a
                // contradictory page to preview projection, pagination or snapshot merge.
                if(requireMarked&&flag.ValueKind!=JsonValueKind.True)
                    throw new InvalidDataException("Office returned an ineligible portfolio project.");
            }
            else RequireText(item,"displayName");
        }
        return(items,more);
    }
    // Apply the same rule to old saved profiles, previews and Hotel Context refreshes.
    private static Request PortfolioScope(Request request)
    {
        if(Entity(request.Entity)!="projects")return request;
        static bool Marked(JsonElement n)=>n.ValueKind==JsonValueKind.Object&&
            n.TryGetProperty("field",out var f)&&f.ValueEquals("useInPortfolio")&&
            n.TryGetProperty("operator",out var op)&&op.ValueEquals("eq")&&
            n.TryGetProperty("value",out var v)&&v.ValueKind==JsonValueKind.True;
        ValidateFilter(request.Filter,ProjectFields);
        var flag=JsonSerializer.SerializeToElement(new{field="useInPortfolio",@operator="eq",value=true});
        if(request.Filter is not {ValueKind:JsonValueKind.Object} root)return request with{Filter=flag};
        if(Marked(root))return request;
        var children=new List<JsonElement>{flag};
        if(root.TryGetProperty("logic",out var logic)&&logic.ValueEquals("and")){
            var existing=root.GetProperty("children").EnumerateArray().ToArray();
            if(existing.Any(Marked))return request;
            children.AddRange(existing);
        }else children.Add(root);
        return request with{Filter=JsonSerializer.SerializeToElement(new{logic="and",children})};
    }
    private static object[] ExecutedSystems(JsonElement row)
    {
        var labels=OfficeDataContract.Systems(row)??Array.Empty<string>();
        if(!row.TryGetProperty("systemIds",out var ids))
            return labels.Select(name=>(object)new{id=(long?)null,name}).ToArray();
        if(ids.ValueKind!=JsonValueKind.Array||ids.GetArrayLength()!=labels.Length)
            throw new InvalidDataException("Inconsistent Office system lists.");
        return ids.EnumerateArray().Select((v,i)=>{
            if(v.ValueKind!=JsonValueKind.Number||!v.TryGetInt64(out var id)||id<=0||id>9007199254740991L)
                throw new InvalidDataException("Invalid Office system identifier.");
            return (object)new{id,name=labels[i]};
        }).ToArray();
    }
    internal Task<object> ProjectDiagnostics(CancellationToken caller)
        => connection.Run<object>(async (s,ct)=>{
            const string path="api/v1/portfolio/query/projects";
            using var marked=await s.Json(path,HttpMethod.Post,new{sort="id",page=1,pageSize=1,
                filter=new{field="useInPortfolio",@operator="eq",value=true}},ct);
            var eligible=Verify(marked.RootElement,"projects",1,1).Items.GetArrayLength()>0;
            if(eligible)return new{status="MARKED_PROJECTS_AVAILABLE",hasProjects=true,hasMarkedProjects=true};
            using var all=await s.Json(path,HttpMethod.Post,new{sort="id",page=1,pageSize=1},ct);
            bool any=HasAnyProject(all.RootElement);
            return new{status=any?"NO_MARKED_PROJECTS":"NO_VISIBLE_PROJECTS",hasProjects=any,hasMarkedProjects=false};
        },caller);

    internal Task<object> Preview(Request request,CancellationToken caller)
    {
        var entity=Entity(request.Entity);
        if(request.Page is <1 or >10000)throw new ArgumentException("Invalid preview page.");
        request=PortfolioScope(request);
        var spec=PreparePreview(request);
        return connection.Run<object>(async (s,ct)=>{
        s.RequireSource(request.ConnectionId);
        await ValidateCapabilities(s,request,spec,ct);
        using var d=await s.Json("api/v1/portfolio/query/"+entity,HttpMethod.Post,Body(request,spec,request.Page,50,true),ct);
        var (items,more)=Verify(d.RootElement,entity,request.Page,50);
        return new{entity,connectionId=s.SourceId,page=request.Page,hasMore=more,items=items.EnumerateArray().Select(r=>ProjectPreviewRow(r,spec)).ToArray()};
        },caller,OfficeConnection.RequireIdentity(request.ConnectionId),TimeSpan.FromSeconds(60));
    }
    private static readonly string[] PreviewFields=["id","projectCode","projectName","propertyName","portfolioExportName","description",
        "displayName","legalName","website","countryId","countryCode","country","provinceId","province","cityId","city","hotelStars","portfolioYear","useInPortfolio","systemId"];
    private static Dictionary<string,object?> PreviewRow(JsonElement row,string[]? fields)
    {
        var id=RowId(row); // verify identity even when ID is not in the projection
        var result=new Dictionary<string,object?>(StringComparer.Ordinal);
        foreach(var name in fields??PreviewFields)
        {
            if(name=="executedSystems"){result[name]=ExecutedSystems(row);continue;}
            if(name=="id"){result[name]=id.ToString(CultureInfo.InvariantCulture);continue;}
            if(name=="portfolioExportName"){result[name]=DisplayProjectName(row);continue;}
            if(!row.TryGetProperty(name=="systemId"?"systemNames":name,out var value))
            {
                if(name is "description" or "website")result[name]="";
                else
                if(fields is not null)result[name]=null; // nullable/omitted upstream field
                continue;
            }
            if(value.ValueKind==JsonValueKind.Null){result[name]=null;continue;}
            if(name=="systemId")result[name]=OfficeDataContract.Systems(row);
            else if(name.EndsWith("Id",StringComparison.Ordinal))result[name]=OfficeDataContract.Identifier(row,name);
            else if(name=="hotelStars")result[name]=OfficeDataContract.Integer(row,name,1,5);
            else if(name=="portfolioYear")result[name]=OfficeDataContract.Integer(row,name,0,3000);
            else if(name=="useInPortfolio")
            {
                if(value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))throw new InvalidDataException("Invalid Office boolean.");
                result[name]=value.GetBoolean();
            }
            else result[name]=OfficeDataContract.Text(row,name,name=="description"?60000:300);
        }
        if(fields is null)
        {
            // Compatibility for callers without an explicit projection.
            result["name"]=DisplayProjectName(row)??Text(row,"displayName");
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
            OfficeDataContract.Object(item);
            var party=item.GetProperty("party");var id=RowId(party);var roles=item.GetProperty("roles");
            if(!seen.Add(id)||roles.ValueKind!=JsonValueKind.Array||roles.GetArrayLength()>4000||
               roles.EnumerateArray().Any(r=>r.ValueKind!=JsonValueKind.String||r.GetString()!.Length>300))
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
    internal Task<object> Snapshot(Request request,CancellationToken caller)
    {
        if(Entity(request.Entity)!="projects"||!Id(request.ProfileId)||!Id(request.Revision))throw new ArgumentException("Select a saved Projects data profile.");
        request=PortfolioScope(request);
        var spec=PreparePreview(request);
        return connection.Run<object>(async (s,ct)=>{
            s.RequireSource(request.ConnectionId);
            await ValidateCapabilities(s,request,spec,ct);
            var records=new List<object>();var ids=new HashSet<long>();long inputBytes=0;
            const int size=200;
            for(int page=1;;page++)
            {
                using var d=await s.Json("api/v1/portfolio/query/projects",HttpMethod.Post,Body(request,spec,page,size),ct);
                var (items,more)=Verify(d.RootElement,"projects",page,size);
                inputBytes+=System.Text.Encoding.UTF8.GetByteCount(items.GetRawText());
                if(inputBytes>12*1024*1024)throw new InvalidDataException("Data profile is too large; refine the query.");
                foreach(var row in items.EnumerateArray())
                {
                    var id=RowId(row);
                    if(!ids.Add(id)||ids.Count>2000)throw new InvalidDataException("Duplicate IDs or over 2000 records; refine the query.");
                    var key=id.ToString(CultureInfo.InvariantCulture);
                    var (lat,lon)=OfficeDataContract.Coordinates(row);
                    records.Add(new{recordId=key,projectId=key,hotelName=DisplayProjectName(row),
                        projectName=DisplayProjectName(row),
                        countryCode=Text(row,"countryCode")?.ToUpperInvariant(),country=Text(row,"country"),
                        cityFa=Text(row,"city"),provinceFa=Text(row,"province"),
                        latitude=lat,longitude=lon,
                        stars=OfficeDataContract.Integer(row,"hotelStars",1,5),projectYear=OfficeDataContract.Integer(row,"portfolioYear",0,3000),
                        description=OfficeDataContract.Text(row,"description",60000)??"",lastModified=OfficeDataContract.Timestamp(row),
                        implementedSystems=OfficeDataContract.Systems(row)});
                }
                if(!more)break;
                if(records.Count>=2000)throw new InvalidDataException("Data profile exceeds 2000 rows; refine the query.");
            }
            return new{schemaVersion=1,source=new{provider="NSPOffice",profileId=request.ProfileId,kind="query",revision=request.Revision,connectionId=s.SourceId},loadedAt=DateTimeOffset.UtcNow.ToString("O"),records};
        },caller,OfficeConnection.RequireIdentity(request.ConnectionId),TimeSpan.FromSeconds(90));
    }
    private static string? Text(JsonElement row,string name)=>OfficeDataContract.Text(row,name);
    private static string? DisplayProjectName(JsonElement row)
    {
        foreach(var field in new[]{"portfolioExportName","propertyName","projectName"})
            if(Text(row,field) is string text&&!string.IsNullOrWhiteSpace(text))return text;
        return null;
    }
    private static double? Number(JsonElement row,string name)=>OfficeDataContract.Integer(row,name,name=="hotelStars"?1:0,name=="hotelStars"?5:3000);
}
