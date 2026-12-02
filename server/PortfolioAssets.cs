using System.Data;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;

namespace NSP.Portfolio.Server;

public sealed record AssetUploaded(string Sha256,string MediaType,long Bytes,string Url);
public sealed record AssetLocated(string AbsolutePath,string MediaType);

public sealed partial class PortfolioAssets(string connectionString,string storageRoot) : IPortfolioAssetStore
{
    private const int MaxAssetBytes=24*1024*1024;
    private static readonly Dictionary<string,string> Extensions=new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/png"]="png",["image/jpeg"]="jpg",["image/webp"]="webp",["image/gif"]="gif"
    };
    [GeneratedRegex("^[a-f0-9]{64}$",RegexOptions.CultureInvariant)]
    private static partial Regex DigestRegex();

    public bool Configured => !string.IsNullOrWhiteSpace(connectionString)&&!string.IsNullOrWhiteSpace(storageRoot);
    private string AssetPath(string digest,string contentType)
    {
        if(!DigestRegex().IsMatch(digest)||!Extensions.TryGetValue(contentType,out var ext))
            throw new ArgumentException("Unsupported asset identity.");
        return Path.Combine(storageRoot,"assets",digest[..2],digest+"."+ext);
    }
    private static bool ValidImage(string mediaType,byte[] buffer)
    {
        ReadOnlySpan<byte> b=buffer;
        return mediaType switch
        {
            "image/png" => b.Length>=8&&b[..8].SequenceEqual(new byte[]{137,80,78,71,13,10,26,10}),
            "image/jpeg"=> b.Length>=3&&b[0]==0xff&&b[1]==0xd8&&b[2]==0xff,
            "image/gif"=> b.Length>=6&&(System.Text.Encoding.ASCII.GetString(b[..6]) is "GIF87a" or "GIF89a"),
            "image/webp"=> b.Length>=12&&System.Text.Encoding.ASCII.GetString(b[..4])=="RIFF"&&
                System.Text.Encoding.ASCII.GetString(b.Slice(8,4))=="WEBP",
            _=>false
        };
    }

    public async Task<AssetUploaded> AddAsync(string projectId,IFormFile file,CancellationToken ct)
    {
        if(!Configured)throw new InvalidOperationException("Asset storage is not configured.");
        if(string.IsNullOrWhiteSpace(projectId)||projectId.Length>150)
            throw new ArgumentException("Project ID required.");
        if(file.Length is <=0 or >MaxAssetBytes)throw new ArgumentException("Image exceeds 24 MiB or is empty.");
        var type=file.ContentType.ToLowerInvariant();
        if(!Extensions.ContainsKey(type))throw new ArgumentException("Unsupported image format.");
        byte[] bytes;
        await using(var memory=new MemoryStream())
        {
            await file.CopyToAsync(memory,ct);
            if(memory.Length>MaxAssetBytes)throw new ArgumentException("Image too large.");
            bytes=memory.ToArray();
        }
        if(!ValidImage(type,bytes))throw new ArgumentException("Image signature does not match media type.");
        var digest=Convert.ToHexStringLower(SHA256.HashData(bytes));
        var target=AssetPath(digest,type);
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        // Immutable, content-addressed asset. Concurrent uploads are idempotent.
        if(!File.Exists(target))
        {
            var temp=target+"."+Guid.NewGuid().ToString("N")+".tmp";
            try
            {
                await File.WriteAllBytesAsync(temp,bytes,ct);
                try{File.Move(temp,target,false);}
                catch(IOException) when(File.Exists(target)) { /* Same digest already stored. */ }
            }
            finally{if(File.Exists(temp))File.Delete(temp);}
        }
        await using var db=new SqlConnection(connectionString);
        await db.OpenAsync(ct);
        await using var tx=(SqlTransaction)await db.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        await using(var project=new SqlCommand(
            "SELECT COUNT(*) FROM dbo.PB_Project WITH (UPDLOCK,HOLDLOCK) WHERE Id=@project",db,tx))
        {
            project.Parameters.Add("@project",SqlDbType.NVarChar,150).Value=projectId;
            if(Convert.ToInt32(await project.ExecuteScalarAsync(ct))!=1)
                throw new KeyNotFoundException("Project not found.");
        }
        await using(var insert=new SqlCommand(@"
IF NOT EXISTS(SELECT 1 FROM dbo.PB_Asset WITH(UPDLOCK,HOLDLOCK) WHERE Sha256=@sha)
 INSERT dbo.PB_Asset(Sha256,MediaType,Bytes) VALUES(@sha,@type,@bytes);
IF NOT EXISTS(SELECT 1 FROM dbo.PB_ProjectAsset WITH(UPDLOCK,HOLDLOCK) WHERE ProjectId=@project AND AssetSha256=@sha)
 INSERT dbo.PB_ProjectAsset(ProjectId,AssetSha256) VALUES(@project,@sha);",db,tx))
        {
            insert.Parameters.Add("@project",SqlDbType.NVarChar,150).Value=projectId;
            insert.Parameters.Add("@sha",SqlDbType.Char,64).Value=digest;
            insert.Parameters.Add("@type",SqlDbType.VarChar,40).Value=type;
            insert.Parameters.Add("@bytes",SqlDbType.BigInt).Value=bytes.LongLength;
            await insert.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return new(digest,type,bytes.LongLength,"/api/v1/assets/"+digest);
    }

    public async Task<AssetLocated?> FindAsync(string digest,CancellationToken ct)
    {
        if(!Configured||!DigestRegex().IsMatch(digest))return null;
        await using var db=new SqlConnection(connectionString);
        await db.OpenAsync(ct);
        await using var cmd=new SqlCommand("SELECT MediaType FROM dbo.PB_Asset WHERE Sha256=@sha",db);
        cmd.Parameters.Add("@sha",SqlDbType.Char,64).Value=digest;
        string? mediaType=(await cmd.ExecuteScalarAsync(ct)) as string;
        if(mediaType is null||!Extensions.ContainsKey(mediaType))return null;
        var path=AssetPath(digest,mediaType);
        return File.Exists(path)?new(path,mediaType):null;
    }
}
