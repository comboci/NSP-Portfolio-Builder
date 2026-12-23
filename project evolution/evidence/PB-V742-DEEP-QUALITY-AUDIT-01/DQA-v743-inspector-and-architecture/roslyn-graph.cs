using System.Text.Json;
using System.Security.Cryptography;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
var root=args[0];
var files=Directory.GetFiles(root,"*.cs",SearchOption.AllDirectories).Order().ToArray();
var result=new List<object>();var errors=new List<object>();var graphCalls=0;var graphDefs=0;
foreach(var file in files){
 var content=File.ReadAllText(file);var tree=CSharpSyntaxTree.ParseText(content,path:Path.GetRelativePath(root,file));var node=tree.GetRoot();
 int Line(SyntaxNode n)=>n.GetLocation().GetLineSpan().StartLinePosition.Line+1;
 var errs=tree.GetDiagnostics().Where(d=>d.Severity==DiagnosticSeverity.Error).Select(d=>d.ToString()).ToArray();if(errs.Length>0)errors.Add(new{file=Path.GetRelativePath(root,file),diagnostics=errs});
 var defs=node.DescendantNodes().OfType<BaseTypeDeclarationSyntax>().Select(n=>new{name=n.Identifier.Text,kind=n.Kind().ToString(),line=Line(n),bases=n.BaseList?.Types.Select(t=>t.Type.ToString()).ToArray()??Array.Empty<string>()}).ToArray();
 var calls=node.DescendantNodes().OfType<InvocationExpressionSyntax>().Select(n=>new{caller=n.Ancestors().OfType<MethodDeclarationSyntax>().FirstOrDefault()?.Identifier.Text??"<top-level-or-local>",target=n.Expression.ToString().Replace("\n"," ").Replace("\r"," "),line=Line(n)}).GroupBy(x=>new{x.caller,x.target}).Select(g=>new{g.Key.caller,g.Key.target,count=g.Count(),firstLine=g.Min(x=>x.line)}).ToArray();
 var registrations=calls.Where(x=>new[]{"AddSingleton","AddScoped","AddTransient","AddAuthentication","AddAuthorization","MapGet","MapPost","MapPut","MapMethods","UseWhen","Use"}.Any(k=>x.target.EndsWith("."+k)||x.target.Contains("."+k+"<"))).ToArray();
 var imports=node.DescendantNodes().OfType<UsingDirectiveSyntax>().Select(n=>new{name=n.Name?.ToString(),line=Line(n)}).ToArray();
 graphCalls+=calls.Length;graphDefs+=defs.Length;
 result.Add(new{file=Path.GetRelativePath(root,file),sha256=Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(file))).ToLowerInvariant(),imports,definitions=defs,callSites=calls,registrationCandidates=registrations,parseErrors=errs});
}
var output=new{scope="Exact Git server C# sources, Roslyn syntax only; unresolved dynamic/dependency injection/extension dispatch explicitly not semantically bound; no runtime claim",files=files.Length,callSiteGroups=graphCalls,typeDefinitions=graphDefs,parseErrors=errors,graph=result};
File.WriteAllText(args[1],JsonSerializer.Serialize(output,new JsonSerializerOptions{WriteIndented=true}));Console.WriteLine($"files={files.Length} calls={graphCalls} definitions={graphDefs} parseErrors={errors.Count}");
