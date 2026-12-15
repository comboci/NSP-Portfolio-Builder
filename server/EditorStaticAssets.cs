using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Net.Http.Headers;

namespace NSP.Portfolio.Server;

// Only release-owned source assets are registered here. No workspace, uploaded
// image, backup, credential or account-specific response can enter this cache.
internal sealed class EditorStaticAssets
{
    private sealed record Asset(string MediaType,string Hash,byte[]? Bytes,string? FilePath,long Length,DateTime WrittenUtc);
    private readonly Dictionary<string,Asset> hashed=new(StringComparer.Ordinal);
    private readonly Dictionary<string,Asset> aliases=new(StringComparer.Ordinal);

    private static Asset FromBytes(byte[] bytes,string mediaType)
        =>new(mediaType,Convert.ToHexStringLower(SHA256.HashData(bytes)),bytes,null,bytes.LongLength,default);

    private static Asset FromFile(string path,string mediaType)
    {
        var info=new FileInfo(path);
        if(!info.Exists||info.Length<=0||(info.Attributes&FileAttributes.ReparsePoint)!=0)
            throw new InvalidDataException("Missing or invalid editor release asset.");
        long length=info.Length;var written=info.LastWriteTimeUtc;
        using var stream=File.OpenRead(path);
        var digest=Convert.ToHexStringLower(SHA256.HashData(stream));
        info.Refresh();
        if(stream.Length!=length||!info.Exists||info.Length!=length||info.LastWriteTimeUtc!=written)
            throw new InvalidDataException("Editor release asset changed during verification.");
        return new(mediaType,digest,null,path,length,written);
    }

    private string Register(Asset asset,string extension)
    {
        var key=asset.Hash+"."+extension;
        if(!hashed.TryAdd(key,asset)&&hashed[key].MediaType!=asset.MediaType)
            throw new InvalidDataException("Conflicting editor static asset identity.");
        return "./editor-static-"+key;
    }

    internal string RegisterText(string text,string extension,string mediaType)
        =>Register(FromBytes(Encoding.UTF8.GetBytes(text),mediaType),extension);

    internal void RegisterMap(string kind,string descriptor,string file)
    {
        using var doc=JsonDocument.Parse(descriptor);
        var r=doc.RootElement;
        var item=FromFile(file,"application/json; charset=utf-8");
        if(r.GetProperty("external").ValueKind!=JsonValueKind.True||r.GetProperty("kind").GetString()!=kind||
           r.GetProperty("sha256").GetString()!=item.Hash||r.GetProperty("bytes").GetInt64()!=item.Length||
           item.Length>32*1024*1024)
            throw new InvalidDataException("Editor map descriptor and published bytes differ: "+kind);
        Register(item,"json");
    }

    internal void RegisterAlias(string key,byte[] bytes,string type)=>aliases.Add(key,FromBytes(bytes,type));
    internal void RegisterAliasFile(string key,string file,string type)=>aliases.Add(key,FromFile(file,type));

    internal IResult Serve(HttpContext context,string name)
        =>hashed.TryGetValue(name,out var asset)?Result(context,asset):Results.NotFound();

    internal IResult ServeAlias(HttpContext context,string key)
        =>aliases.TryGetValue(key,out var asset)?Result(context,asset):Results.NotFound();

    private static IResult Result(HttpContext context,Asset asset)
    {
        // Release directories are immutable by deployment contract. Reject
        // observable post-start replacement rather than serve under an old tag.
        if(asset.FilePath is not null)
        {
            var info=new FileInfo(asset.FilePath);
            if(!info.Exists||info.Length!=asset.Length||info.LastWriteTimeUtc!=asset.WrittenUtc||
               (info.Attributes&FileAttributes.ReparsePoint)!=0)return Results.StatusCode(503);
        }
        // Every reuse revalidates through the manager gate. A weak entity tag
        // identifies the logical bytes across gzip/br/identity representations.
        context.Response.Headers.CacheControl="private, no-cache";
        var tag=new EntityTagHeaderValue("\""+asset.Hash+"\"",isWeak:true);
        return asset.Bytes is not null
            ?Results.File(asset.Bytes,asset.MediaType,entityTag:tag)
            :Results.File(asset.FilePath!,asset.MediaType,entityTag:tag);
    }

    internal static bool IsStaticRequest(PathString path)
        =>(path.Value?.StartsWith("/editor-static-",StringComparison.Ordinal)??false)||
          path=="/workspace-client.js"||path.StartsWithSegments("/fonts")||
          path.StartsWithSegments("/portfolio-ui")||
          path.StartsWithSegments("/Portfolio Instruction");
}
