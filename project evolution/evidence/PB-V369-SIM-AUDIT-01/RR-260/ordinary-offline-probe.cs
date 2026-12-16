using System.Reflection;
using System.Runtime.Loader;
using System.Text.Json;
using System.Text.Json.Nodes;

var assemblyPath=Path.GetFullPath(args[0]);
var resolver=new AssemblyDependencyResolver(assemblyPath);
AssemblyLoadContext.Default.Resolving+=(_,name)=>resolver.ResolveAssemblyToPath(name) is {} dep?AssemblyLoadContext.Default.LoadFromAssemblyPath(dep):null;
var assembly=AssemblyLoadContext.Default.LoadFromAssemblyPath(assemblyPath);
var cls=assembly.GetType("NSP.Portfolio.Server.OfficeQuerySource")!;
var verify=cls.GetMethod("Verify",BindingFlags.Static|BindingFlags.NonPublic)!;
var scope=cls.GetMethod("PortfolioScope",BindingFlags.Static|BindingFlags.NonPublic)!;
var req=cls.GetNestedType("Request",BindingFlags.NonPublic)!;
int passed=0;
JsonObject Project(int id,JsonNode? mark)=>new(){["id"]=id,["projectCode"]="Synthetic "+id,["projectName"]="Synthetic test project "+id,["useInPortfolio"]=mark};
JsonObject Party(int id)=>new(){["id"]=id,["displayName"]="Ordinary synthetic party "+id};
void Check(string name,string entity,JsonArray rows,int size=50,bool hasMore=false,string? requiresMessage=null,int[]? expectedIds=null)
{
  using var d=JsonDocument.Parse(new JsonObject{["version"]=1,["entity"]=entity,["page"]=1,["pageSize"]=size,["hasMore"]=hasMore,["items"]=rows}.ToJsonString());
  string? error=null;int[] actualIds=[];bool actualMore=false;
  try {
    var actual=((JsonElement Items,bool More))verify.Invoke(null,[d.RootElement,entity,1,size])!;
    actualIds=actual.Items.EnumerateArray().Select(x=>x.GetProperty("id").GetInt32()).ToArray();
    actualMore=actual.More;
  }catch(TargetInvocationException e) when(e.InnerException is InvalidDataException) { error=e.InnerException.Message; }
  if(error!=requiresMessage||(requiresMessage is null&&(!actualIds.SequenceEqual(expectedIds??[])||actualMore!=hasMore)))
     throw new InvalidOperationException(name+": unexpected typed contract result: "+error);
  Console.WriteLine(JsonSerializer.Serialize(new {name,pass=true,accepted=error is null,actualIds,actualMore,error}));passed++;
}
Check("eligible row accepted","projects",new(Project(1,JsonValue.Create(true))),expectedIds:[1]);
Check("allowed input preserves response row order","projects",new(Project(3,JsonValue.Create(true)),Project(1,JsonValue.Create(true))),expectedIds:[3,1]);
Check("fully populated nonfinal page stays nonfinal","projects",new(Project(4,JsonValue.Create(true)),Project(3,JsonValue.Create(true))),size:2,hasMore:true,expectedIds:[4,3]);
Check("eligible empty final page","projects",new(),expectedIds:[]);
Check("persons contract is unaffected","persons",new(Party(1)),expectedIds:[1]);
Check("companies contract is unaffected","companies",new(Party(1)),expectedIds:[1]);
JsonElement MakeFilter(string? body) {
  var filter=body is null?(JsonElement?)null:JsonDocument.Parse(body).RootElement.Clone();
  var instance=req.GetConstructors(BindingFlags.Instance|BindingFlags.Public|BindingFlags.NonPublic).Single(x=>x.GetParameters().Length==10)
     .Invoke(new object?[]{"projects",null,null,filter,"id",false,1,null,null,null});
  var result=scope.Invoke(null,[instance])!;
  return (JsonElement)req.GetProperty("Filter")!.GetValue(result)!;
}
bool Flag(JsonElement x)=>x.GetProperty("field").GetString()=="useInPortfolio"&&x.GetProperty("operator").GetString()=="eq"&&x.GetProperty("value").ValueKind==JsonValueKind.True;
if(!Flag(MakeFilter(null)))throw new InvalidOperationException("No mandatory outgoing flag");
Console.WriteLine(JsonSerializer.Serialize(new{name="empty normal query gains required outgoing flag",pass=true}));passed++;
var pair=MakeFilter("""{"field":"hotelStars","operator":"eq","value":5}""");
var children=pair.GetProperty("children").EnumerateArray().ToArray();
if(pair.GetProperty("logic").GetString()!="and"||children.Length!=2||!Flag(children[0])||children[1].GetProperty("field").GetString()!="hotelStars")throw new InvalidOperationException("Normal filter no longer preserved");
Console.WriteLine(JsonSerializer.Serialize(new{name="ordinary five-stars filter stays alongside required flag",pass=true}));passed++;
if(!Flag(MakeFilter("""{"field":"useInPortfolio","operator":"eq","value":true}""")))throw new InvalidOperationException("Existing mandatory gate duplicated or changed");
Console.WriteLine(JsonSerializer.Serialize(new{name="existing mandatory outgoing flag unchanged",pass=true}));passed++;
Console.WriteLine(JsonSerializer.Serialize(new{pass=passed,scope="pure compiled DTO verification and normal outgoing filter contract; no HTTP exercised"}));
