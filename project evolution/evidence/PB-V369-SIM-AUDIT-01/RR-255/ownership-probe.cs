using System.Reflection;
using System.Runtime.Loader;
using System.Text.Json.Nodes;
var dll=Path.GetFullPath(args[0]);
var resolver=new AssemblyDependencyResolver(dll);
AssemblyLoadContext.Default.Resolving+=(_,name)=>resolver.ResolveAssemblyToPath(name) is { } dep?AssemblyLoadContext.Default.LoadFromAssemblyPath(dep):null;
var a=AssemblyLoadContext.Default.LoadFromAssemblyPath(dll);
var t=a.GetType("NSP.Portfolio.Server.WorkspaceWritePolicy")!;
object Invoke(string method,params object?[] args)=>t.GetMethod(method,BindingFlags.Static|BindingFlags.NonPublic)!.Invoke(null,args)!;
string x=new('a',64),y=new('b',64);
JsonObject Asset(string d)=>new(){["src"]="/api/v1/assets/"+d};
JsonObject Entry(string id,params JsonNode[] data)=>new(){["id"]=id,["data"]=new JsonObject{["visualAssets"]=new JsonArray(data)}};
JsonObject Scope(string id,JsonArray registry,params JsonNode[] assets)=>new(){["activeWorkspaceId"]=id,["projectWorkspaces"]=registry,["visualAssets"]=new JsonArray(assets)};
void Check(string name,object result,string wanted)
{
 if(result is not HashSet<string> s||!s.SetEquals([wanted]))throw new Exception(name);
 Console.WriteLine(name+": one exact expected digest");
}
var previous=Scope("source",new JsonArray(),Asset(x),Asset(y));
var copied=Scope("source",new JsonArray(Entry("target",Asset(x))),Asset(x),Asset(y));
var copy=Activator.CreateInstance(a.GetType("NSP.Portfolio.Server.ProjectCopyAssetScope")!,"source","target")!;
Check("ordinary copy of one referenced local image, unused source image excluded",Invoke("ProjectCopyReferences",previous.ToJsonString(),copied.ToJsonString(),copy,CancellationToken.None),x);
JsonObject Inline(string d)=>new(){["src"]=new JsonObject{["$nspStoredImageV3"]=d}};
var imported=Scope("target",new JsonArray(Entry("source",Inline(y))),Inline(x));
Check("ordinary ZIP import collects only inline image in active target",Invoke("ProjectImportInlineReferences",previous.ToJsonString(),imported.ToJsonString(),"target",CancellationToken.None),x);
