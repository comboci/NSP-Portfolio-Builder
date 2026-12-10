using System.Text.Json;
using System.Text.RegularExpressions;

namespace NSP.Portfolio.Server;

// Capture the deployed package identity once, before serving any request.
internal sealed record PortfolioRelease(string Version,string? ReleaseId,string? Commit)
{
    internal const int BrowserVersion=354;

    internal static PortfolioRelease Read()
    {
        var version=typeof(PortfolioRelease).Assembly.GetName().Version!.ToString(3);
        var path=Path.Combine(AppContext.BaseDirectory,"nsp-portfolio-release.json");
        if(!File.Exists(path))return new(version,null,null);
        using var doc=JsonDocument.Parse(File.ReadAllText(path));
        var root=doc.RootElement;
        string? ReadString(string name)=>root.GetProperty(name).GetString();
        var commit=ReadString("commit");
        var id=ReadString("releaseId");
        if(root.GetProperty("contract").GetInt32()!=2||
           root.GetProperty("sqlSchema").GetInt32()!=3||
           root.GetProperty("browserVersion").GetInt32()!=BrowserVersion||
           ReadString("protocol")!="http"||ReadString("serverVersion")!=version||
           commit is null||!Regex.IsMatch(commit,@"\A[a-f0-9]{40}\z")||
           id!=version+"-"+commit[..12])
            throw new InvalidDataException("Invalid Portfolio HTTP release manifest identity.");
        return new(version,id,commit);
    }
}
