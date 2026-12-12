using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Data.Common;

namespace NSP.Portfolio.Server;

internal sealed record InlineImage(string Digest,string MediaType,long Length);
internal sealed record PreparedInlineImage(InlineImage Identity,byte[] Bytes);
internal sealed record CompactWorkspace(string Payload,IReadOnlyList<PreparedInlineImage> Images);

public sealed partial class PortfolioAssets
{
    // Reserved internal marker; never accept it from a client write.
    private const string StoredImageKey="$nspStoredImageV3";
    private const string StoredImagePrefix="prefix";

    // Prepare once, outside the DB writer lock; no file/DB writes here.
    // The per-request exact string cache is discarded at the end of preparation.
    internal CompactWorkspace PrepareInline(string payload,JsonElement validatedRoot,CancellationToken ct)
    {
        if(!WorkspaceJson.RequiresInlinePreparation(validatedRoot,StoredImageKey,ct))
            return new(payload,[]);
        var root=WorkspaceJson.Parse(payload);
        var images=new Dictionary<string,PreparedInlineImage>(StringComparer.Ordinal);
        var decoded=new Dictionary<string,InlineImage?>(StringComparer.Ordinal);
        var changed=false;
        void Visit(JsonNode node)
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
                        // Exact equality (not a hash-only cache) preserves type,
                        // canonical base64 and prefix semantics. In particular,
                        // repeated page mirrors do not re-decode or re-hash.
                        if(!decoded.TryGetValue(value,out var identity))
                        {
                            string encoded=value[(comma+1)..];
                            byte[] bytes;
                            try{bytes=Convert.FromBase64String(encoded);}
                            catch(FormatException){throw new ArgumentException("Invalid image base64.");}
                            if(bytes.Length==0||bytes.Length>MaxAssetBytes||!ValidImage(type,bytes))
                                throw new ArgumentException("Invalid inline image signature or size.");
                            if(Convert.ToBase64String(bytes)!=encoded)
                            {decoded.Add(value,null);continue;}
                            if(!Configured)throw new InvalidOperationException("Server image storage must be configured.");
                            string hash=Convert.ToHexStringLower(SHA256.HashData(bytes));
                            identity=new(hash,type,bytes.LongLength);
                            if(!images.TryGetValue(hash,out var previous))
                                images.Add(hash,new(identity,bytes));
                            else if(previous.Identity!=identity||!previous.Bytes.AsSpan().SequenceEqual(bytes))
                                throw new ArgumentException("Conflicting image identity.");
                            decoded.Add(value,identity);
                        }
                        if(identity is null)continue;
                        obj[field.Key]=new JsonObject{[StoredImageKey]=identity.Digest,[StoredImagePrefix]=prefix};
                        changed=true;
                    }
                    else Visit(field.Value);
                }
            }
            else if(node is JsonArray array)
                foreach(var item in array)if(item is not null)Visit(item);
        }
        Visit(root);
        return new(changed?WorkspaceJson.Stringify(root):payload,images.Values.ToArray());
    }

    // Only call after the CAS and exact ownership checks succeed. Register
    // metadata first (same lock order as direct uploads), then verify the file.
    // Physical files remain immutable; a later commit failure may leave an orphan.
    internal async Task CommitInlineAsync(DbConnection db,DbTransaction tx,CompactWorkspace prepared,CancellationToken ct)
    {
        await RegisterInlineAsync(db,tx,prepared.Images.Select(i=>i.Identity).ToArray(),ct);
        foreach(var image in prepared.Images)
            await PersistInlineAsync(image.Identity.Digest,image.Identity.MediaType,image.Bytes,ct);
    }

    private async Task PersistInlineAsync(string hash,string type,byte[] bytes,CancellationToken ct)
    {
        string target=AssetPath(hash,type);
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        AssertAssetPath(target);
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
        await using var stream=await OpenVerifiedAssetAsync(hash,type,bytes.LongLength,ct);
    }

    private async Task<FileStream> OpenVerifiedAssetAsync(string hash,string type,long length,CancellationToken ct)
    {
        if(length is <=0 or >MaxAssetBytes)throw new IOException("Invalid asset length in metadata.");
        var path=AssetPath(hash,type);
        var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read,65536,
            FileOptions.Asynchronous|FileOptions.SequentialScan);
        try
        {
            if(stream.Length!=length)throw new IOException("Asset file length mismatch.");
            if(Convert.ToHexStringLower(await SHA256.HashDataAsync(stream,ct))!=hash||stream.Length!=length)
                throw new IOException("Asset hash mismatch; existing data not overwritten.");
            stream.Position=0;
            return stream;
        }
        catch
        {
            await stream.DisposeAsync();
            throw;
        }
    }

    internal async Task RegisterInlineAsync(DbConnection db,DbTransaction tx,IReadOnlyList<InlineImage> images,CancellationToken ct)
    {
        foreach(var image in images)
        {
            await using var cmd=database.Command(database.Select(@"
IF NOT EXISTS(SELECT 1 FROM dbo.PB_Asset WITH(UPDLOCK,HOLDLOCK) WHERE Sha256=@sha)
 INSERT dbo.PB_Asset(Sha256,MediaType,Bytes) VALUES(@sha,@type,@bytes);
IF NOT EXISTS(SELECT 1 FROM dbo.PB_Asset WHERE Sha256=@sha AND MediaType=@type AND Bytes=@bytes)
 THROW 51003,'Asset identity mismatch.',1;","INSERT INTO PB_Asset(Sha256,MediaType,Bytes) VALUES(@sha,@type,@bytes) ON CONFLICT(Sha256) DO NOTHING;"),db,tx);
            PortfolioDatabase.Add(cmd,"@sha",DbType.AnsiStringFixedLength,64,image.Digest);
            PortfolioDatabase.Add(cmd,"@type",DbType.AnsiString,40,image.MediaType);
            PortfolioDatabase.Add(cmd,"@bytes",DbType.Int64,0,image.Length);
            await cmd.ExecuteNonQueryAsync(ct);
            if(database.IsSqlite)
            {
                await using var verify=database.Command("SELECT COUNT(*) FROM PB_Asset WHERE Sha256=@sha AND MediaType=@type AND Bytes=@bytes",db,tx);
                PortfolioDatabase.AddInferred(verify,"@sha",image.Digest);
                PortfolioDatabase.AddInferred(verify,"@type",image.MediaType);
                PortfolioDatabase.AddInferred(verify,"@bytes",image.Length);
                if(Convert.ToInt32(await verify.ExecuteScalarAsync(ct))!=1)
                    throw new InvalidDataException("Asset identity mismatch.");
            }
        }
    }

    internal Task<string> ExpandAsync(string payload,CancellationToken ct)=>ReadStoredImagesAsync(payload,true,ct);
    internal async Task ValidateStoredImagesAsync(string payload,CancellationToken ct)
    { _=await ReadStoredImagesAsync(payload,false,ct); }

    private async Task<string> ReadStoredImagesAsync(string payload,bool expand,CancellationToken ct)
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
                        base64=expand?Convert.ToBase64String(bytes):"";cache.Add(cacheKey,base64);
                    }
                    return expand?JsonValue.Create(prefix+base64)!:node;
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
        var checkedRoot=await Visit(root);
        return expand?WorkspaceJson.Stringify(checkedRoot):payload;
    }
}
