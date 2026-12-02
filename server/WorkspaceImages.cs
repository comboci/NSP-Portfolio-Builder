using System.Data;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;

namespace NSP.Portfolio.Server;

internal sealed record InlineImage(string Digest,string MediaType,long Length);
internal sealed record CompactWorkspace(string Payload,IReadOnlyList<InlineImage> Images);

public sealed partial class PortfolioAssets
{
    // Reserved internal marker; never accept it from a client write.
    private const string StoredImageKey="$nspStoredImageV3";
    private const string StoredImagePrefix="prefix";

    internal async Task<CompactWorkspace> CompactAsync(string payload,CancellationToken ct)
    {
        var root=WorkspaceJson.Parse(payload);
        var images=new Dictionary<string,InlineImage>(StringComparer.Ordinal);
        var changed=false;
        async Task Visit(JsonNode node)
        {
            ct.ThrowIfCancellationRequested();
            if(node is JsonObject obj)
            {
                if(obj.ContainsKey(StoredImageKey))throw new ArgumentException("Reserved internal asset marker.");
                foreach(var field in obj.ToArray())
                {
                    if(field.Value is null)continue;
                    var value=WorkspaceJson.Text(field.Value);
                    if((field.Key=="src"||field.Key=="thumbnail")&&value is not null&&value.StartsWith("data:image/",StringComparison.OrdinalIgnoreCase))
                    {
                        int comma=value.IndexOf(',');
                        if(comma<0)continue;
                        var prefix=value[..(comma+1)];
                        var type=prefix.Length>18&&prefix.EndsWith(";base64,",StringComparison.OrdinalIgnoreCase)
                            ?prefix[5..^8].ToLowerInvariant():"";
                        if(!Extensions.ContainsKey(type))continue;
                        if(value.Length-comma-1>MaxAssetBytes*4L/3+8)throw new ArgumentException("Inline image exceeds 24 MiB.");
                        byte[] bytes;
                        try{bytes=Convert.FromBase64String(value[(comma+1)..]);}
                        catch(FormatException){throw new ArgumentException("Invalid image base64.");}
                        if(bytes.Length==0||bytes.Length>MaxAssetBytes||!ValidImage(type,bytes))
                            throw new ArgumentException("Invalid inline image signature or size.");
                        if(Convert.ToBase64String(bytes)!=value[(comma+1)..])continue;
                        if(!Configured)throw new InvalidOperationException("Server image storage must be configured.");
                        string hash=Convert.ToHexStringLower(SHA256.HashData(bytes));
                        if(!images.ContainsKey(hash))
                        {
                            await PersistInlineAsync(hash,type,bytes,ct);
                            images.Add(hash,new(hash,type,bytes.LongLength));
                        }
                        else if(images[hash].MediaType!=type)throw new ArgumentException("Conflicting image type.");
                        obj[field.Key]=new JsonObject{[StoredImageKey]=hash,[StoredImagePrefix]=prefix};
                        changed=true;
                    }
                    else await Visit(field.Value);
                }
            }
            else if(node is JsonArray array)
                foreach(var item in array)if(item is not null)await Visit(item);
        }
        await Visit(root);
        return new(changed?WorkspaceJson.Stringify(root):payload,images.Values.ToArray());
    }

    private async Task PersistInlineAsync(string hash,string type,byte[] bytes,CancellationToken ct)
    {
        string target=AssetPath(hash,type);
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        if(!File.Exists(target))
        {
            string temp=target+"."+Guid.NewGuid().ToString("N")+".tmp";
            try
            {
                await File.WriteAllBytesAsync(temp,bytes,ct);
                try{File.Move(temp,target,false);}
                catch(IOException) when(File.Exists(target)){}
            }
            finally{if(File.Exists(temp))File.Delete(temp);}
        }
        var info=new FileInfo(target);
        if(info.Length!=bytes.LongLength)throw new IOException("Asset file length mismatch.");
        await using var stream=File.OpenRead(target);
        if(Convert.ToHexStringLower(await SHA256.HashDataAsync(stream,ct))!=hash)
            throw new IOException("Asset hash mismatch; existing data not overwritten.");
    }

    internal static async Task RegisterInlineAsync(SqlConnection db,SqlTransaction tx,IReadOnlyList<InlineImage> images,CancellationToken ct)
    {
        foreach(var image in images)
        {
            await using var cmd=new SqlCommand(@"
IF NOT EXISTS(SELECT 1 FROM dbo.PB_Asset WITH(UPDLOCK,HOLDLOCK) WHERE Sha256=@sha)
 INSERT dbo.PB_Asset(Sha256,MediaType,Bytes) VALUES(@sha,@type,@bytes);
IF NOT EXISTS(SELECT 1 FROM dbo.PB_Asset WHERE Sha256=@sha AND MediaType=@type AND Bytes=@bytes)
 THROW 51003,'Asset identity mismatch.',1;",db,tx);
            cmd.Parameters.Add("@sha",SqlDbType.Char,64).Value=image.Digest;
            cmd.Parameters.Add("@type",SqlDbType.VarChar,40).Value=image.MediaType;
            cmd.Parameters.Add("@bytes",SqlDbType.BigInt).Value=image.Length;
            await cmd.ExecuteNonQueryAsync(ct);
        }
    }

    internal async Task<string> ExpandAsync(string payload,CancellationToken ct)
    {
        if(!payload.Contains("\""+StoredImageKey+"\"",StringComparison.Ordinal))return payload;
        var root=WorkspaceJson.Parse(payload);
        var cache=new Dictionary<string,string>(StringComparer.Ordinal);
        async Task<JsonNode> Visit(JsonNode node)
        {
            ct.ThrowIfCancellationRequested();
            if(node is JsonObject obj)
            {
                if(obj.ContainsKey(StoredImageKey))
                {
                    var hash=WorkspaceJson.Text(obj[StoredImageKey])??"";
                    var prefix=WorkspaceJson.Text(obj[StoredImagePrefix])??"";
                    if(obj.Count!=2||!DigestRegex().IsMatch(hash)||!prefix.StartsWith("data:image/",StringComparison.OrdinalIgnoreCase)
                        ||!prefix.EndsWith(";base64,",StringComparison.OrdinalIgnoreCase)||prefix.Length<=18)
                        throw new InvalidDataException("Invalid stored asset marker.");
                    string type=prefix[5..^8].ToLowerInvariant();
                    if(!Configured||!Extensions.ContainsKey(type))throw new InvalidDataException("Asset storage unavailable.");
                    string cacheKey=hash+":"+type;
                    if(!cache.TryGetValue(cacheKey,out var base64))
                    {
                        string path=AssetPath(hash,type);
                        var info=new FileInfo(path);
                        if(!info.Exists||info.Length<=0||info.Length>MaxAssetBytes)throw new IOException("Stored image missing or invalid.");
                        var bytes=await File.ReadAllBytesAsync(path,ct);
                        if(bytes.Length>MaxAssetBytes||!ValidImage(type,bytes)||Convert.ToHexStringLower(SHA256.HashData(bytes))!=hash)
                            throw new IOException("Stored image integrity check failed.");
                        base64=Convert.ToBase64String(bytes);cache.Add(cacheKey,base64);
                    }
                    return JsonValue.Create(prefix+base64)!;
                }
                foreach(var field in obj.ToArray())
                    if(field.Value is { } child)
                    {
                        var next=await Visit(child);
                        if(!ReferenceEquals(next,child))obj[field.Key]=next;
                    }
            }
            else if(node is JsonArray a)
                for(int i=0;i<a.Count;i++)if(a[i] is { } child)
                {
                    var next=await Visit(child);
                    if(!ReferenceEquals(next,child))a[i]=next;
                }
            return node;
        }
        return WorkspaceJson.Stringify(await Visit(root));
    }
}
