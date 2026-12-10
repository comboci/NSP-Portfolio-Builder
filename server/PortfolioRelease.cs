using System.Text.Json;
using System.Text.RegularExpressions;

namespace NSP.Portfolio.Server;

// Capture the deployed package identity once, before serving any request.
internal sealed record PortfolioRelease(string Version,string? ReleaseId,string? Commit)
{
    // The public version is the major component of the actual assembly release.
    // No independently maintained browser counter.
    internal static int BrowserVersion=>typeof(PortfolioRelease).Assembly.GetName().Version!.Major;

    internal static PortfolioRelease Read()
    {
        var version=typeof(PortfolioRelease).Assembly.GetName().Version!.ToString(3);
        if(BrowserVersion<355||version!=BrowserVersion.ToString(System.Globalization.CultureInfo.InvariantCulture)+".0.0")
            throw new InvalidDataException("Expected a unified Portfolio product version.");
        var deployment=Path.Combine(AppContext.BaseDirectory,"deployment.manifest.json");
        using(var descriptor=JsonDocument.Parse(File.ReadAllText(deployment)))
            if(descriptor.RootElement.GetProperty("version").GetString()!=version)
                throw new InvalidDataException("Deployment descriptor and product assembly version differ.");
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
