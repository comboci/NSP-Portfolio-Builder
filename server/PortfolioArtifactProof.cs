using System.Globalization;
using System.Reflection;
using System.Security.Cryptography;

namespace NSP.Portfolio.Server;

// The fixed native build receipt is separate from the optional legacy
// deployment inventory and GWD's per-operation receipt. GWD may change
// appsettings/web.config; those are not immutable source bytes.
internal static class PortfolioArtifactProof
{
    internal const string FileName="nsp-build-evidence.tsv";
    internal const string MetadataKey="NSP.Portfolio.ManagedInputSha256";
    internal static readonly string[] RequiredFiles=[
        "deployment.manifest.json",
        "EditorSource/index.html",
        "EditorSource/portfolio-shell.html",
        "EditorSource/frontend/portfolio-app.js",
        "EditorSource/frontend/portfolio-module.js",
        "EditorSource/frontend/portfolio-account.js",
        "EditorSource/frontend/frontend-proof.json",
        "EditorSource/Portfolio Instruction/feature.js",
        "EditorSource/Portfolio Instruction/feature.json",
        "EditorSource/Portfolio Instruction/SECTIONS_STRUCTURE.json",
        "EditorSource/maps/iran-provinces.vector.json",
        "EditorSource/maps/world-countries.vector.json",
        "Editor/Fonts/SourceSansPro-LICENSE.txt",
        "NSP.Portfolio.Server.dll",
        "NSP.Portfolio.Server.deps.json",
        "NSP.Portfolio.Server.runtimeconfig.json"
    ];
    private static bool Digest(string value)=>value.Length==64&&value.All(c=>c is >= '0' and <= '9' or >= 'a' and <= 'f');
    private static string FileAt(string root,string relative)
    {
        string file=Path.Combine(root,relative.Replace('/',Path.DirectorySeparatorChar));
        for(string? p=file;p is not null;p=Path.GetDirectoryName(p))
            if((File.GetAttributes(p)&FileAttributes.ReparsePoint)!=0)
                throw new InvalidDataException("Release evidence path is not a plain file/directory.");
        return file;
    }
    internal sealed record Entry(string RelativePath,long Length,string Sha256);
    internal sealed record Evidence(string Version,string ManagedIdentity,string EditorIdentity,IReadOnlyDictionary<string,Entry> Files);

    internal static Evidence Parse(string[] lines,string version,string managedIdentity)
    {
        if(lines.Length!=RequiredFiles.Length+4||lines[0]!="NSP-PFB-BUILD-1"||
           lines[1]!="version\t"+version||lines[2]!="managed\t"+managedIdentity||
           !Digest(managedIdentity)||!lines[3].StartsWith("editor\t",StringComparison.Ordinal)||
           !Digest(lines[3][7..]))
            throw new InvalidDataException("Release evidence and compiled input identity differ.");
        var allowed=RequiredFiles.ToHashSet(StringComparer.Ordinal);
        var entries=new Dictionary<string,Entry>(StringComparer.Ordinal);
        foreach(var line in lines.Skip(4))
        {
            var fields=line.Split('\t');
            if(fields.Length!=3||!allowed.Contains(fields[0])||
               !long.TryParse(fields[1],NumberStyles.None,CultureInfo.InvariantCulture,out long length)||
               length<=0||!Digest(fields[2])||!entries.TryAdd(fields[0],new(fields[0],length,fields[2])))
                throw new InvalidDataException("Invalid or duplicate release evidence entry.");
        }
        if(entries.Count!=allowed.Count)throw new InvalidDataException("Incomplete release evidence.");
        return new(version,managedIdentity,lines[3][7..],entries);
    }
    internal static Evidence Verify(string root,string version,string managedIdentity)
    {
        var file=FileAt(root,FileName);
        if(new FileInfo(file).Length is <=0 or >32768)throw new InvalidDataException("Invalid release evidence size.");
        var evidence=Parse(File.ReadAllLines(file,new System.Text.UTF8Encoding(false,true)),version,managedIdentity);
        foreach(var entry in evidence.Files.Values)
        {
            using var stream=File.OpenRead(FileAt(root,entry.RelativePath));
            if(stream.Length!=entry.Length||Convert.ToHexStringLower(SHA256.HashData(stream))!=entry.Sha256||
               stream.Length!=entry.Length)
                throw new InvalidDataException("Release artifact bytes differ: "+entry.RelativePath);
        }
        return evidence;
    }
    internal static Evidence VerifyCurrent(string version)
    {
        var markers=typeof(PortfolioArtifactProof).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
            .Where(a=>a.Key==MetadataKey).Select(a=>a.Value).ToArray();
        if(markers.Length!=1||markers[0] is not string identity||!Digest(identity))
            throw new InvalidDataException("Missing compiled managed source identity.");
        return Verify(AppContext.BaseDirectory,version,identity);
    }
}
