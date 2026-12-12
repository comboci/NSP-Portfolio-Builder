using System.Security.Claims;
using Microsoft.Extensions.Configuration;
using NSP.Portfolio.Server;

int tests=0;
void Check(bool ok,string name){if(!ok)throw new Exception("FAIL "+name);tests++;Console.WriteLine("PASS "+name);}
var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
    ["Portfolio:Access:ManagerUsers:0"]="LAB\\Manager",
    ["Portfolio:Access:ManagerGroups:0"]="LAB\\PortfolioManagers",
    ["Portfolio:Access:ReaderUsers:0"]="LAB\\Reader",
    ["Portfolio:Access:ReaderGroups:0"]="LAB\\PortfolioReaders"
}).Build();
ClaimsPrincipal User(string? name=null,bool authenticated=true,params string[] groups)
{
    var claims=new List<Claim>();
    if(name is not null)claims.Add(new(ClaimTypes.Name,name));
    claims.AddRange(groups.Select(g=>new Claim(ClaimTypes.Role,g)));
    return new ClaimsPrincipal(new ClaimsIdentity(claims,authenticated?"test":null));
}
var access=new PortfolioAccess(config);
Check(access.Configured,"manager configured");
Check(access.Resolve(User("lab\\manager"))==PortfolioRole.Manager,"explicit Windows manager");
Check(access.Resolve(User("LAB\\Other",true,"LAB\\PortfolioManagers"))==PortfolioRole.Manager,"manager group");
Check(access.Resolve(User("LAB\\Other",true,"LAB\\PortfolioReaders","LAB\\PortfolioManagers"))==PortfolioRole.Manager,"manager precedence");
Check(access.Resolve(User("LAB\\Reader"))==PortfolioRole.Reader,"explicit reader");
Check(access.Resolve(User("LAB\\Other",true,"LAB\\PortfolioReaders"))==PortfolioRole.Reader,"reader group");
Check(access.Resolve(User("LAB\\Other"))==PortfolioRole.None,"unlisted authenticated denied");
Check(access.Resolve(User("LAB\\Manager",false))==PortfolioRole.None,"unauthenticated name cannot impersonate");
Check(access.Resolve(User(null,true,"LAB\\PortfolioManagers"))==PortfolioRole.None,"nameless identity denied");
Check(access.Resolve(User(null,false),true)==PortfolioRole.Manager,"explicit dev loopback");
Check(access.Resolve(User("LAB\\Other"),true)==PortfolioRole.None,"dev bypass not for unlisted authenticated user");
Check(!new PortfolioAccess(new ConfigurationBuilder().Build()).Configured,"empty policy fail closed");
Check(new PortfolioAccess(new ConfigurationBuilder().Build()).Resolve(User("LAB\\Manager"))==PortfolioRole.None,"empty policy denies Windows user");
foreach(var route in new[]{"/","/api/v1/session","/api/v1/projects"})
    Check(PortfolioAccess.Allows(PortfolioRole.Reader,route,"GET"),"reader GET "+route);
foreach(var route in new[]{"/api/v1/workspace","/api/v1/backups","/api/v1/backups/1","/api/v1/assets/digest","/workspace-client.js","/Portfolio Instruction/feature.js","/editor-static-test.json","/editor-static-test.js","/editor-static-test.css"})
    Check(!PortfolioAccess.Allows(PortfolioRole.Reader,route,"GET"),"reader blocked "+route);
foreach(var method in new[]{"POST","PUT","DELETE","PATCH","OPTIONS"})
    Check(!PortfolioAccess.Allows(PortfolioRole.Reader,"/api/v1/projects",method),"reader cannot "+method);
Check(PortfolioAccess.Allows(PortfolioRole.Manager,"/api/v1/workspace","PUT"),"manager workspace write");
Check(!PortfolioAccess.Allows(PortfolioRole.None,"/","GET"),"none cannot load UI");
var tmp=Path.Combine(Path.GetTempPath(),"nsp-readiness-"+Guid.NewGuid().ToString("N"));
try{
    var app=Path.Combine(tmp,"app");var data=Path.Combine(tmp,"data");
    Directory.CreateDirectory(app);Directory.CreateDirectory(Path.Combine(data,"assets"));
    DeploymentReadiness.ValidateRoot(data,app);
    Check(new DeploymentReadiness(data).StorageReady(),"separate asset root read/write");
    Check(!new DeploymentReadiness(Path.Combine(tmp,"missing")).StorageReady(),"missing asset root not ready");
    try{DeploymentReadiness.ValidateRoot(Path.Combine(app,"data"),app);throw new Exception("accepted app child");}
    catch(InvalidOperationException){Check(true,"application path overlap blocked");}
    try{DeploymentReadiness.ValidateRoot("relative",app);throw new Exception("accepted relative");}
    catch(InvalidOperationException){Check(true,"relative data root blocked");}
    Check(!Directory.EnumerateFiles(Path.Combine(data,"assets")).Any(),"health probe leaves no file");
}finally{Directory.Delete(tmp,true);}
await OfficeIdentityTests.Run(Check);
await OfficeIntegrationTests.Run(Check);
OfficeProjectionTests.Run(Check);
WorkspaceWritePolicyTests.Run(Check);
PortfolioSecurityPolicyTests.Run(Check);
WorkspaceSavePerformanceTests.Run(Check);
PortfolioArtifactProofTests.Run(Check);
Console.WriteLine("PASS deployment policy: "+tests+" assertions");
