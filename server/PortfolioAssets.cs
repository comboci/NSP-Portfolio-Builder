using System.Data;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http;
using System.Data.Common;

namespace NSP.Portfolio.Server;

public sealed record AssetUploaded(string Sha256,string MediaType,long Bytes,string Url);
public sealed record AssetLocated(Stream Content,string MediaType);

public sealed partial class PortfolioAssets(PortfolioDatabase database,string storageRoot) : IPortfolioAssetStore
{
    private const int MaxAssetBytes=24*1024*1024;
    private static readonly Dictionary<string,string> Extensions=new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/png"]="png",["image/jpeg"]="jpg",["image/webp"]="webp",["image/gif"]="gif"
    };
    [GeneratedRegex("^[a-f0-9]{64}$",RegexOptions.CultureInvariant)]
    private static partial Regex DigestRegex();

    public bool Configured => database.Configured&&!string.IsNullOrWhiteSpace(storageRoot);
    private string AssetPath(string digest,string contentType)
    {
        if(!DigestRegex().IsMatch(digest)||!Extensions.TryGetValue(contentType,out var ext))
            throw new ArgumentException("Unsupported asset identity.");
        var path=Path.Combine(storageRoot,"assets",digest[..2],digest+"."+ext);
        AssertAssetPath(path);
        return path;
    }
    private static void AssertAssetPath(string path)
    {
        // Existing paths, including a hash-prefix directory, must not redirect
        // asset writes or reads outside the dedicated DataRoot.
        for(string? current=path;current is not null;current=Path.GetDirectoryName(current))
        {
            try
            {
                if((File.GetAttributes(current)&FileAttributes.ReparsePoint)!=0)
                    throw new IOException("Asset path cannot traverse a link or reparse point.");
            }
            catch(FileNotFoundException){}
            catch(DirectoryNotFoundException){}
        }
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
        WorkspaceJson.ValidateId(projectId);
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
        // Resolve the exact owner before creating or registering any physical asset.
        await using var db=await database.OpenAsync(ct);
        await using var tx=await database.BeginAsync(db,ct);
        await using(var project=database.Command(
            database.Select("SELECT COUNT(*) FROM dbo.PB_Project WITH (UPDLOCK,HOLDLOCK) WHERE Id COLLATE Latin1_General_100_BIN2=@project AND DATALENGTH(Id)=DATALENGTH(@project)","SELECT COUNT(*) FROM PB_Project WHERE Id COLLATE BINARY=@project"),db,tx))
        {
            PortfolioDatabase.Add(project,"@project",DbType.String,150,projectId);
            if(Convert.ToInt32(await project.ExecuteScalarAsync(ct))!=1)
                throw new KeyNotFoundException("Project not found.");
        }
        // Use the same DB identity and file-integrity checks as inline images.
        await RegisterInlineAsync(db,tx,[new(digest,type,bytes.LongLength)],ct);
        await PersistInlineAsync(digest,type,bytes,ct);
        await using(var insert=database.Command(database.Select(@"
IF NOT EXISTS(SELECT 1 FROM dbo.PB_ProjectAsset WITH(UPDLOCK,HOLDLOCK) WHERE ProjectId=@project AND AssetSha256=@sha)
 INSERT dbo.PB_ProjectAsset(ProjectId,AssetSha256) VALUES(@project,@sha);","INSERT INTO PB_ProjectAsset(ProjectId,AssetSha256) VALUES(@project,@sha) ON CONFLICT(ProjectId,AssetSha256) DO NOTHING;"),db,tx))
        {
            PortfolioDatabase.Add(insert,"@project",DbType.String,150,projectId);
            PortfolioDatabase.Add(insert,"@sha",DbType.AnsiStringFixedLength,64,digest);
            await insert.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return new(digest,type,bytes.LongLength,"/api/v1/assets/"+digest);
    }

    public Task<AssetLocated?> FindAsync(string digest,CancellationToken ct)
        =>FindVerifiedAsync(digest,null,ct);

    public Task<AssetLocated?> FindForProjectAsync(string projectId,string digest,CancellationToken ct)
    {
        WorkspaceJson.ValidateId(projectId);
        return FindVerifiedAsync(digest,projectId,ct);
    }

    private async Task<AssetLocated?> FindVerifiedAsync(string digest,string? projectId,CancellationToken ct)
    {
        if(!Configured||!DigestRegex().IsMatch(digest))return null;
        string mediaType;
        long length;
        var query=projectId is null?database.Select(
            "SELECT MediaType,Bytes FROM dbo.PB_Asset WHERE Sha256=@sha","SELECT MediaType,Bytes FROM PB_Asset WHERE Sha256=@sha"):
            database.Select(
            "SELECT a.MediaType,a.Bytes FROM dbo.PB_Asset a WHERE a.Sha256=@sha AND EXISTS(SELECT 1 FROM dbo.PB_ProjectAsset p WHERE p.AssetSha256=a.Sha256 AND p.ProjectId COLLATE Latin1_General_100_BIN2=@project AND DATALENGTH(p.ProjectId)=DATALENGTH(@project))",
            "SELECT a.MediaType,a.Bytes FROM PB_Asset a WHERE a.Sha256=@sha AND EXISTS(SELECT 1 FROM PB_ProjectAsset p WHERE p.AssetSha256=a.Sha256 AND p.ProjectId COLLATE BINARY=@project)");
        await using(var db=await database.OpenAsync(ct))
        await using(var cmd=database.Command(query,db))
        {
            PortfolioDatabase.Add(cmd,"@sha",DbType.AnsiStringFixedLength,64,digest);
            if(projectId is not null)PortfolioDatabase.Add(cmd,"@project",DbType.String,150,projectId);
            await using var reader=await cmd.ExecuteReaderAsync(ct);
            if(!await reader.ReadAsync(ct))return null;
            mediaType=reader.GetString(0);length=reader.GetInt64(1);
        }
        // Serve the same open stream that was verified. The HTTP result owns
        // and disposes it; never reopen the file by path after verification.
        return new(await OpenVerifiedAssetAsync(digest,mediaType,length,ct),mediaType);
    }
}
