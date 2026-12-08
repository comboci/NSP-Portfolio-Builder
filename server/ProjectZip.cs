using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;

namespace NSP.Portfolio.Server;

internal static partial class ProjectZip
{
    private const int MaxZip=64*1024*1024,MaxEntry=24*1024*1024,MaxImages=48*1024*1024,MaxExpanded=80*1024*1024,MaxFiles=1200;
    private static readonly UTF8Encoding Utf8=new(false,true);
    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9_.-]{0,180}\.(png|jpe?g|webp|gif|svg)$",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant)]
    private static partial Regex ImageRegex();
    private static bool ImageName(string name)=>ImageRegex().IsMatch(name)&&!name.Contains("..",StringComparison.Ordinal);
    private static bool Folder(string name)=>name.Length is >0 and <=180&&name!="."&&name!=".."&&
        !name.EndsWith('.')&&!name.EndsWith(' ')&&!name.Any(c=>char.IsControl(c)||"\\/:*?\"<>|".Contains(c));
    private static bool ProjectName(string name)
    {
        var parts=name.Split('/');
        return name=="project.json"||(parts.Length==3&&parts[0]=="project file"&&Folder(parts[1])&&parts[2]=="project.json");
    }
    // Compatibility with the portable browser-era project packages. Only
    // recognized sidecars may be skipped, never treated as project assets or code.
    private static bool AuxiliaryName(string name)=>
        name is "README.txt" or "README.md" or "README-FA.md" or "README-FA.txt"
            or "SCALE-FIX-FA.txt" or "validation-fa.json" or "conversion-report.json"
            or "static-validation.json" or "transport-validation.json" or "zip-validation.json"
            or "Builder-Update/index.html" or "Builder-Update/README-FA.txt"
        ||(name.StartsWith("Preview/",StringComparison.Ordinal)&&ImageName(name[8..]));
    private static bool SafePath(string name)=>name.Length is >0 and <=512&&!name.StartsWith('/')&&!name.Contains('\\')&&
        !name.Any(char.IsControl)&&!name.Contains(':')&&name.TrimEnd('/').Split('/').All(p=>p.Length>0&&p!="."&&p!="..");
    private static readonly uint[] Table=Enumerable.Range(0,256).Select(i=>{
        uint c=(uint)i;for(int n=0;n<8;n++)c=(c&1)!=0?0xedb88320u^(c>>1):c>>1;return c;
    }).ToArray();
    private static uint Crc(byte[] bytes)
    {
        uint crc=0xffffffffu;
        foreach(byte b in bytes)crc=Table[(crc^b)&255]^(crc>>8);
        return crc^0xffffffffu;
    }
    private static async Task<byte[]> BoundedRead(Stream source,int limit,CancellationToken ct)
    {
        using var buffer=new MemoryStream();
        var chunk=new byte[65536];
        int n;
        while((n=await source.ReadAsync(chunk.AsMemory(),ct))>0)
        {
            if(buffer.Length+n>limit)throw new InvalidDataException("ZIP size limit exceeded.");
            await buffer.WriteAsync(chunk.AsMemory(0,n),ct);
        }
        return buffer.ToArray();
    }
    private static void ValidateProject(string json)
    {
        using var doc=JsonDocument.Parse(json,new JsonDocumentOptions{MaxDepth=256});
        var r=doc.RootElement;
        if(r.ValueKind!=JsonValueKind.Object||!r.TryGetProperty("app",out var a)||a.ValueKind!=JsonValueKind.String||a.GetString()!="NSP Portfolio Builder"
           ||!r.TryGetProperty("kind",out var k)||k.ValueKind!=JsonValueKind.String||k.GetString()!="NSP-Project-Backup"
           ||!r.TryGetProperty("schemaVersion",out var s)||s.ValueKind!=JsonValueKind.Number||!s.TryGetInt32(out int schema)||schema!=2
           ||!r.TryGetProperty("project",out var p)||p.ValueKind!=JsonValueKind.Object||!p.TryGetProperty("data",out var d)||d.ValueKind!=JsonValueKind.Object
           ||!d.TryGetProperty("portfolios",out var f)||f.ValueKind!=JsonValueKind.Array)
            throw new InvalidDataException("Expected NSP Schema 2 project.");
    }
    internal static async Task<object> ImportAsync(Stream stream,CancellationToken ct)
    {
        var bytes=await BoundedRead(stream,MaxZip,ct);
        using var memory=new MemoryStream(bytes,false);
        using var archive=new ZipArchive(memory,ZipArchiveMode.Read,false,Utf8);
        if(archive.Entries.Count is <1 or >MaxFiles)throw new InvalidDataException("Invalid archive entry count.");
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var images=new Dictionary<string,string>(StringComparer.Ordinal);
        string? json=null;long total=0,imageBytes=0;int ignored=0;
        foreach(var entry in archive.Entries)
        {
            ct.ThrowIfCancellationRequested();
            string path=entry.FullName;
            if(!SafePath(path)||!seen.Add(path)||((entry.ExternalAttributes>>16)&0xf000)==0xa000)
                throw new InvalidDataException("Unsafe or duplicate ZIP path.");
            if(path.EndsWith('/'))
            {
                if(entry.Length!=0||entry.IsEncrypted)throw new InvalidDataException("Invalid directory entry.");
                continue;
            }
            bool project=ProjectName(path),image=path.StartsWith("Image/",StringComparison.Ordinal)&&ImageName(path[6..]);
            bool auxiliary=!project&&!image&&AuxiliaryName(path);
            if(!project&&!image&&!auxiliary)throw new InvalidDataException("Unexpected file outside NSP project scope: "+path);
            if(entry.Length<0||entry.Length>MaxEntry||(!auxiliary&&entry.Length==0)||entry.IsEncrypted)
                throw new InvalidDataException("Invalid ZIP entry: "+path);
            total+=entry.Length;
            if(total>MaxExpanded)throw new InvalidDataException("Expanded ZIP exceeds limit.");
            await using var input=entry.Open();
            var content=await BoundedRead(input,(int)entry.Length,ct);
            if(content.LongLength!=entry.Length||Crc(content)!=entry.Crc32)
                throw new InvalidDataException("ZIP CRC/length mismatch: "+path);
            // All sidecars count against the same archive limits and pass CRC,
            // but their bytes are discarded. No HTML/JS is loaded or published.
            if(auxiliary){ignored++;continue;}
            if(project)
            {
                if(json is not null)throw new InvalidDataException("Multiple project.json files.");
                json=Utf8.GetString(content).TrimStart('\uFEFF');ValidateProject(json);
            }
            else
            {
                imageBytes+=content.Length;
                if(imageBytes>MaxImages)throw new InvalidDataException("Images exceed limit.");
                images.Add(path[6..],Convert.ToBase64String(content));
            }
        }
        if(json is null)throw new InvalidDataException("Missing project.json.");
        return new {projectJson=json,images,entryCount=images.Count+1,ignoredEntryCount=ignored,expandedBytes=total};
    }
    internal static async Task<byte[]> ExportAsync(IFormCollection form,CancellationToken ct)
    {
        string folder=form["folder"].ToString();
        if(!Folder(folder)||form.Files.Count is <1 or >MaxFiles)throw new InvalidDataException("Invalid ZIP export scope.");
        var project=form.Files.GetFile("project");
        if(project is null||project.Length is <=0 or >MaxEntry)throw new InvalidDataException("Missing project JSON.");
        byte[] json;
        await using(var input=project.OpenReadStream())json=await BoundedRead(input,MaxEntry,ct);
        ValidateProject(Utf8.GetString(json));
        using var memory=new MemoryStream();
        var names=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long total=0;
        using(var archive=new ZipArchive(memory,ZipArchiveMode.Create,true,Utf8))
        {
            async Task Add(string path,byte[] content)
            {
                var entry=archive.CreateEntry(path,CompressionLevel.NoCompression);
                await using var output=entry.Open();await output.WriteAsync(content.AsMemory(),ct);
            }
            await Add("project file/"+folder+"/project.json",json);
            foreach(var file in form.Files)
            {
                if(ReferenceEquals(file,project))continue;
                if(file.Name!="image"||!ImageName(file.FileName)||!names.Add(file.FileName)||file.Length is <=0 or >MaxEntry)
                    throw new InvalidDataException("Invalid ZIP export image.");
                total+=file.Length;
                if(total>MaxImages||total+json.Length>MaxExpanded)throw new InvalidDataException("ZIP expanded limit.");
                await using var input=file.OpenReadStream();
                await Add("Image/"+file.FileName,await BoundedRead(input,MaxEntry,ct));
            }
        }
        if(memory.Length>MaxZip)throw new InvalidDataException("ZIP exceeds 64 MiB.");
        return memory.ToArray();
    }
}
