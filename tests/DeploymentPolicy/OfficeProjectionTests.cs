using System.Text.Json;
using NSP.Portfolio.Server;

internal static class OfficeProjectionTests
{
    private static JsonElement Json(string value)=>JsonSerializer.Deserialize<JsonElement>(value);
    private static JsonElement Output(object value)=>JsonSerializer.SerializeToElement(value);
    private static string Keys(JsonElement value)=>string.Join(",",value.EnumerateObject().Select(p=>p.Name));
    private static string[] PartyValues(JsonElement row,string relation,string key)=>row.GetProperty(relation).EnumerateArray()
        .Select(p=>p.GetProperty("party").GetProperty(key).GetString()!).ToArray();
    public static void Run(Action<bool,string> check)
    {
        var related=Json("""{"logic":"or","includeRows":true,"persons":{"filter":null,"fields":["displayName"],"sort":"cityId","descending":true},"companies":{"filter":null,"fields":["legalName"],"sort":"displayName","descending":false}}""");
        var request=new OfficeQuerySource.Request("projects","q","r",null,"projectName",Related:related,Fields:["propertyName","executedSystems"]);
        var spec=OfficeQuerySource.PreparePreview(request);
        var source=Json("""
        {"id":100,"projectCode":"QA-100","useInPortfolio":true,"propertyName":"Hotel","projectName":"Unselected","description":"Unselected","systemNames":["GRMS","BMS"],
         "relatedPersons":[{"party":{"id":10,"displayName":"Ten","cityId":2,"website":"hidden"},"roles":["Owner"]},
          {"party":{"id":20,"displayName":"Twenty","cityId":10},"roles":["Employer"]},
          {"party":{"id":9,"displayName":"Nine","cityId":10},"roles":["Other","Owner"]},
          {"party":{"id":30,"displayName":"Null","cityId":null},"roles":["Other"]}],
         "relatedCompanies":[{"party":{"id":5,"displayName":"beta","legalName":"B"},"roles":["Owner"]},
          {"party":{"id":8,"displayName":"ALPHA","legalName":"Eight"},"roles":["Employer"]},
          {"party":{"id":3,"displayName":"alpha","legalName":"Three"},"roles":["Other"]}]}
        """);
        var result=Output(OfficeQuerySource.ProjectPreviewRow(source,spec));
        check(Keys(result)=="propertyName,executedSystems,relatedPersons,relatedCompanies","explicit root projection does not leak aliases or ID");
        check(result.GetProperty("executedSystems")[0].GetProperty("name").GetString()=="GRMS","executed system display names retain the existing contract");
        check(PartyValues(result,"relatedPersons","displayName").SequenceEqual(new[]{"Nine","Twenty","Ten","Null"}),"related numeric descending, ID tie-break, null last");
        check(PartyValues(result,"relatedCompanies","legalName").SequenceEqual(new[]{"Three","Eight","B"}),"related text ascending independent of persons sort and projection");
        check(result.GetProperty("relatedPersons").EnumerateArray().All(p=>Keys(p.GetProperty("party"))=="displayName"),"related person output exact projection");
        check(result.GetProperty("relatedPersons")[0].GetProperty("roles").GetArrayLength()==2,"related roles retained");
        var upstream=Output(OfficeQuerySource.Body(request,spec,2,50,true));
        check(Keys(upstream)=="filter,sort,descending,page,pageSize,related"&&Keys(upstream.GetProperty("related").GetProperty("persons"))=="filter",
            "strict Office v1 receives no unsupported projection or sort members");
        var snapshot=Output(OfficeQuerySource.Body(request,spec,1,200));
        check(!snapshot.GetProperty("related").GetProperty("includeRows").GetBoolean()&&!snapshot.TryGetProperty("fields",out _),"snapshot still receives full upstream project records");
        var independent=new OfficeQuerySource.Request("companies",null,null,null,"displayName",Fields:["cityId","website"]);
        var one=Output(OfficeQuerySource.ProjectPreviewRow(Json("""{"id":11,"cityId":9007199254740993,"displayName":"X","website":null}"""),OfficeQuerySource.PreparePreview(independent)));
        check(Keys(one)=="cityId,website"&&one.GetProperty("cityId").GetString()=="9007199254740993"&&one.GetProperty("website").ValueKind==JsonValueKind.Null,
            "exact independent projection preserves Int64 identity and null field");
        var older=Output(OfficeQuerySource.ProjectPreviewRow(Json("""{"id":5,"displayName":"Old"}"""),OfficeQuerySource.PreparePreview(independent with {Fields=null})));
        check(older.GetProperty("name").GetString()=="Old"&&older.GetProperty("id").GetString()=="5","legacy callers without fields retain aliases");
        void Reject(OfficeQuerySource.Request bad,string name)
        {
            bool rejected=false;try{OfficeQuerySource.PreparePreview(bad);}catch(ArgumentException){rejected=true;}
            check(rejected,name);
        }
        Reject(request with {Fields=[]},"empty projection rejected");
        Reject(request with {Fields=["id","id"]},"duplicate field rejected");
        Reject(request with {Fields=["displayName"]},"wrong entity field rejected");
        Reject(request with {Fields=["password"]},"unregistered field rejected");
        Reject(request with {Related=Json("""{"persons":{"sort":"systemId"}}""")},"invalid related sort rejected");
        Reject(request with {Related=Json("""{"persons":{"fields":["projectName"]}}""")},"wrong related projection rejected");
        Reject(request with {Related=Json("""{"persons":{"descending":"true"}}""")},"invalid related sort direction rejected");
        Reject(request with {Related=Json("""{"persons":{"sort":"id","sort":"city"}}""")},"duplicate related JSON member rejected");
        var reverse=OfficeQuerySource.PreparePreview(request with {Related=Json("""{"persons":{"fields":["displayName"],"sort":"cityId","descending":false}}""")});
        var ascending=Output(OfficeQuerySource.ProjectPreviewRow(source,reverse));
        check(PartyValues(ascending,"relatedPersons","displayName").SequenceEqual(new[]{"Ten","Nine","Twenty","Null"})&&!ascending.TryGetProperty("relatedCompanies",out _),
            "ascending sort, stable tie, unselected relation omitted");
    }
}
