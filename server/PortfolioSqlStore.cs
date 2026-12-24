using System.Data;
using System.Text.Json;
using System.Data.Common;
using Microsoft.Data.SqlClient;

namespace NSP.Portfolio.Server;

// The existing page-first workspace JSON is the canonical snapshot during
// the first server migration stage. Relational tables are transactional indexes,
// never an independently editable second source of truth.
public sealed record WorkspaceSnapshot(bool Exists, long Revision, string? Payload, string? LastDiskOperation);
public sealed record ProjectSummary(string Id, string Name, int Portfolios, int Pages, int Position);
public sealed record ProjectImportAssetScope(string TargetProjectId);
public sealed record WorkspaceWrite(long ExpectedRevision, string Payload, string? DiskOperation = null, ProjectCopyAssetScope? ProjectCopy = null, ProjectImportAssetScope? ProjectImport = null);
public sealed record BackupWrite(string Name, long ExpectedRevision, bool RawOnly = false);
public sealed record RestoreWrite(long ExpectedRevision,bool Confirm);
public sealed record BackupSummary(long Id, string Name, long WorkspaceRevision, DateTime CreatedAtUtc, bool RawOnly);
public sealed record BackupSnapshot(long Id, string Name, long WorkspaceRevision, DateTime CreatedAtUtc, bool RawOnly, string Payload);
public sealed class RevisionConflictException(string message) : Exception(message);

public sealed class PortfolioRelationalStore(PortfolioDatabase database,PortfolioAssets assets) : IPortfolioWorkspaceStore
{
    // The logical stored JSON limit is unchanged. Transport contains base64
    // image bytes before pure compaction, and one supported 24 MiB image
    // cannot fit the 16-million-character logical limit. Kestrel still bounds
    // the whole HTTP body to 64 MiB; this separate internal cap also bounds
    // calls made directly to the store.
    private const int MaxCompactPayloadChars=16_000_000;
    private const int MaxInlineTransportChars=60_000_000;
    public bool Configured => database.Configured;

    public async Task<bool> IsReadyAsync(CancellationToken ct)
    {
        if (!Configured) return false;
        await using var db=await database.OpenAsync(ct);
        await using var cmd = database.Command(
            database.Select(@"SELECT CASE WHEN OBJECT_ID(N'dbo.PB_Workspace',N'U') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Workspace',N'LastDiskOperation') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Backup',N'RawOnly') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Page',N'PagePayload') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Page',N'PageRevision') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_Project',N'U') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_Portfolio',N'U') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_Asset',N'U') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_ProjectAsset',N'U') IS NOT NULL
 AND (SELECT MAX([Version]) FROM dbo.PB_Schema)=3 THEN 1 ELSE 0 END","SELECT CASE WHEN (SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('PB_Schema','PB_Workspace','PB_Project','PB_Portfolio','PB_Page','PB_Asset','PB_ProjectAsset','PB_Backup'))=8 AND (SELECT count(*) FROM pragma_table_info('PB_Workspace') WHERE name IN ('LastDiskOperation','Revision','Payload'))=3 AND (SELECT count(*) FROM pragma_table_info('PB_Backup') WHERE name='RawOnly')=1 AND (SELECT count(*) FROM pragma_table_info('PB_Page') WHERE name IN ('PagePayload','PageRevision'))=2 AND (SELECT MAX(Version) FROM PB_Schema)=3 THEN 1 ELSE 0 END"), db);
        return Convert.ToInt32(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    // Revision and page overlays share a consistent transaction.
    private async Task<WorkspaceSnapshot> ReadLockedAsync(DbConnection db,DbTransaction tx,CancellationToken ct,bool readOnly=false)
    {
        WorkspaceSnapshot snapshot;
        // SQL Server readers share the workspace lock; every workspace writer
        // takes XLOCK before touching page/index rows (same lock order).
        var statement=database.Select(readOnly
            ?"SELECT Revision,Payload,LastDiskOperation FROM dbo.PB_Workspace WITH(HOLDLOCK) WHERE Id=1"
            :"SELECT Revision,Payload,LastDiskOperation FROM dbo.PB_Workspace WITH(UPDLOCK,HOLDLOCK) WHERE Id=1",
            "SELECT Revision,Payload,LastDiskOperation FROM PB_Workspace WHERE Id=1");
        await using(var cmd=database.Command(statement,db,tx))
        await using(var rows=await cmd.ExecuteReaderAsync(ct))
        {
            if(!await rows.ReadAsync(ct))return new(false,0,null,null);
            snapshot=new(true,rows.GetInt64(0),rows.GetString(1),rows.IsDBNull(2)?null:rows.GetString(2));
        }
        var deltas=new List<PageDelta>();
        await using(var cmd=database.Command(database.Select("SELECT ProjectId,PortfolioId,Id,PagePayload,PageRevision FROM dbo.PB_Page WHERE PagePayload IS NOT NULL","SELECT ProjectId,PortfolioId,Id,PagePayload,PageRevision FROM PB_Page WHERE PagePayload IS NOT NULL"),db,tx))
        await using(var rows=await cmd.ExecuteReaderAsync(ct))
            while(await rows.ReadAsync(ct))
            {
                if(rows.IsDBNull(4)||rows.GetInt64(4)>snapshot.Revision||rows.GetInt64(4)<1)
                    throw new InvalidDataException("Invalid page overlay revision.");
                deltas.Add(new(rows.GetString(0),rows.GetString(1),rows.GetString(2),rows.GetString(3)));
            }
        return snapshot with {Payload=WorkspaceJson.Overlay(snapshot.Payload!,deltas)};
    }

    public async Task<WorkspaceSnapshot> ReadAsync(CancellationToken ct)
    {
        WorkspaceSnapshot snapshot;
        await using(var db=await database.OpenAsync(ct))
        await using(var tx=await database.BeginAsync(db,ct,readOnly:true))
        {
            snapshot=await ReadLockedAsync(db,tx,ct,readOnly:true);
            await tx.CommitAsync(ct);
        }
        // Immutable asset bytes need no live relational connection.
        return snapshot.Exists?snapshot with {Payload=await assets.ExpandAsync(snapshot.Payload!,ct)}:snapshot;
    }

    public async Task<long> SavePageAsync(PageWrite input,string actor,CancellationToken ct)
    {
        WorkspaceJson.ValidateId(input.ProjectId);WorkspaceJson.ValidateId(input.PortfolioId);WorkspaceJson.ValidateId(input.PageId);
        if(input.ExpectedRevision<1||input.ExpectedRevision>=9_007_199_254_740_991L||string.IsNullOrWhiteSpace(input.Payload)||input.Payload.Length>MaxInlineTransportChars)
            throw new ArgumentException("Invalid page write.");
        string title;
        CompactWorkspace compact;
        using(var pageDocument=JsonDocument.Parse(input.Payload,new JsonDocumentOptions{MaxDepth=256}))
        {
            var page=pageDocument.RootElement;
            WorkspaceWritePolicy.ValidatePage(page,validateSvg:true);
            if(Text(page,"id")!=input.PageId)throw new ArgumentException("Page identity mismatch.");
            title=Title(Text(page,"title"),"Page");
            compact=assets.PrepareInline(input.Payload,page,ct);
        }
        if(compact.Payload.Length>MaxCompactPayloadChars)throw new ArgumentException("Page after image compaction exceeds 16 million UTF-16 characters.");
        await using var db=await database.OpenAsync(ct);
        await using var tx=await database.BeginAsync(db,ct);
        long current;
        await using(var lockRow=database.Command(database.Select("SELECT Revision FROM dbo.PB_Workspace WITH(XLOCK,HOLDLOCK) WHERE Id=1","SELECT Revision FROM PB_Workspace WHERE Id=1"),db,tx))
            current=Convert.ToInt64(await lockRow.ExecuteScalarAsync(ct)??0);
        if(current!=input.ExpectedRevision)throw new RevisionConflictException("WRITE_CONFLICT: workspace revision changed.");
        long next=current+1;
        await using(var cmd=database.Command(database.Select(@"
UPDATE dbo.PB_Page SET PagePayload=@payload,PageRevision=@revision,Title=@title
 WHERE ProjectId=@project AND PortfolioId=@portfolio AND Id=@page
 AND ProjectId COLLATE Latin1_General_100_BIN2=@project AND PortfolioId COLLATE Latin1_General_100_BIN2=@portfolio AND Id COLLATE Latin1_General_100_BIN2=@page
 AND DATALENGTH(ProjectId)=DATALENGTH(@project) AND DATALENGTH(PortfolioId)=DATALENGTH(@portfolio) AND DATALENGTH(Id)=DATALENGTH(@page);
SELECT @@ROWCOUNT;","UPDATE PB_Page SET PagePayload=@payload,PageRevision=@revision,Title=@title WHERE ProjectId=@project COLLATE BINARY AND PortfolioId=@portfolio COLLATE BINARY AND Id=@page COLLATE BINARY RETURNING 1"),db,tx))
        {
            PortfolioDatabase.Add(cmd,"@payload",DbType.String,-1,compact.Payload);
            PortfolioDatabase.Add(cmd,"@revision",DbType.Int64,0,next);
            PortfolioDatabase.Add(cmd,"@title",DbType.String,250,title);
            PortfolioDatabase.Add(cmd,"@project",DbType.String,150,input.ProjectId);
            PortfolioDatabase.Add(cmd,"@portfolio",DbType.String,150,input.PortfolioId);
            PortfolioDatabase.Add(cmd,"@page",DbType.String,150,input.PageId);
            if(Convert.ToInt32(await cmd.ExecuteScalarAsync(ct))!=1)throw new ArgumentException("Page not found in the specified project/portfolio.");
        }
        await assets.CommitInlineAsync(db,tx,compact,ct);
        await ExecuteAsync(db,tx,database.Select("UPDATE dbo.PB_Workspace SET Revision=@rev,UpdatedAtUtc=SYSUTCDATETIME(),UpdatedBy=@actor WHERE Id=1","UPDATE PB_Workspace SET Revision=@rev,UpdatedAtUtc=strftime('%Y-%m-%d %H:%M:%f','now'),UpdatedBy=@actor WHERE Id=1"),ct,
            ("@rev",next),("@actor",actor[..Math.Min(actor.Length,200)]));
        await tx.CommitAsync(ct);
        return next;
    }

    public async Task<IReadOnlyList<ProjectSummary>> ProjectsAsync(CancellationToken ct)
    {
        await using var db=await database.OpenAsync(ct);
        await using var cmd = database.Command(database.Select(@"
SELECT p.Id,p.Name,p.Position,
  (SELECT COUNT(*) FROM dbo.PB_Portfolio f WHERE f.ProjectId=p.Id),
  (SELECT COUNT(*) FROM dbo.PB_Page g WHERE g.ProjectId=p.Id)
FROM dbo.PB_Project p ORDER BY p.Position,p.Id;","\nSELECT p.Id,p.Name,p.Position,\n  (SELECT COUNT(*) FROM PB_Portfolio f WHERE f.ProjectId=p.Id),\n  (SELECT COUNT(*) FROM PB_Page g WHERE g.ProjectId=p.Id)\nFROM PB_Project p ORDER BY p.Position,p.Id;"), db);
        await using var rows = await cmd.ExecuteReaderAsync(ct);
        var projects = new List<ProjectSummary>();
        while (await rows.ReadAsync(ct))
            projects.Add(new(rows.GetString(0),rows.GetString(1),rows.GetInt32(3),rows.GetInt32(4),rows.GetInt32(2)));
        return projects;
    }

    public async Task<long> SaveAsync(WorkspaceWrite update, string actor, CancellationToken ct,string? deleteProjectId=null,string? restoreCheckpointName=null)
    {
        if (update.ExpectedRevision < 0 || update.ExpectedRevision >= 9_007_199_254_740_991L)
            throw new ArgumentException("Expected revision is invalid.");
        if (update.DiskOperation is { } receipt && (receipt.Length is <1 or >150 || receipt.Any(char.IsControl) || string.IsNullOrWhiteSpace(receipt)))
            throw new ArgumentException("Disk operation receipt is invalid.");
        if (string.IsNullOrWhiteSpace(update.Payload) || update.Payload.Length > MaxInlineTransportChars)
            throw new ArgumentException("Workspace transport must be nonempty and <=60 million UTF-16 characters.");

        // Do all shape and ownership checks BEFORE opening a write transaction.
        if(deleteProjectId is not null)WorkspaceJson.ValidateId(deleteProjectId);
        if(update.ProjectCopy is { } copy)
        {
            WorkspaceJson.ValidateId(copy.SourceProjectId);
            WorkspaceJson.ValidateId(copy.TargetProjectId);
            if(copy.SourceProjectId==copy.TargetProjectId||update.ProjectImport is not null||update.DiskOperation is not null||
                deleteProjectId is not null||restoreCheckpointName is not null)
                throw new ArgumentException("Invalid project copy scope.");
        }
        if(update.ProjectImport is { } import)
        {
            WorkspaceJson.ValidateId(import.TargetProjectId);
            if(update.DiskOperation is not null||deleteProjectId is not null||restoreCheckpointName is not null)
                throw new ArgumentException("Invalid ZIP import scope.");
        }
        List<IndexedProject> projection;
        CompactWorkspace compact;
        using(var document=JsonDocument.Parse(update.Payload,new JsonDocumentOptions{MaxDepth=256}))
        {
            var root=document.RootElement;
            projection=BuildIndex(root);
            // All image decoding/hashing is pure preparation. No file is written
            // until the locked CAS, deletion/restore and relational checks pass.
            compact=assets.PrepareInline(update.Payload,root,ct);
        }
        if(compact.Payload.Length>MaxCompactPayloadChars)throw new ArgumentException("Workspace after image compaction exceeds 16 million UTF-16 characters.");
        await using var db=await database.OpenAsync(ct);
        await using var tx=await database.BeginAsync(db,ct);
        string? sqliteReceiptHash = null;
        if(database.IsSqlite && update.DiskOperation is { } operation)
        {
            // Lazy additive upgrade for existing schema-3 SQLite files. The
            // receipt and workspace change commit inside the same writer lock.
            await using var create=database.Command("""
                CREATE TABLE IF NOT EXISTS PB_OperationReceipt(
                    OperationId TEXT COLLATE BINARY NOT NULL PRIMARY KEY,
                    BaseRevision INTEGER NOT NULL,
                    PayloadSha256 TEXT NOT NULL CHECK(length(PayloadSha256)=64),
                    CommittedRevision INTEGER NOT NULL CHECK(CommittedRevision=BaseRevision+1))
                """,db,tx);
            await create.ExecuteNonQueryAsync(ct);
            sqliteReceiptHash=Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(update.Payload)));
            await using var prior=database.Command("SELECT BaseRevision,PayloadSha256,CommittedRevision FROM PB_OperationReceipt WHERE OperationId=@id",db,tx);
            PortfolioDatabase.Add(prior,"@id",DbType.String,150,operation);
            await using var row=await prior.ExecuteReaderAsync(ct);
            if(await row.ReadAsync(ct))
            {
                if(row.GetInt64(0)==update.ExpectedRevision && row.GetString(1)==sqliteReceiptHash)
                    return row.GetInt64(2); // no state changes
                throw new RevisionConflictException("WRITE_CONFLICT: operation receipt already belongs to another request.");
            }
        }
        long current = 0;
        bool exists = false;
        await using (var read = database.Command(
            database.Select("SELECT Revision FROM dbo.PB_Workspace WITH (XLOCK,HOLDLOCK) WHERE Id=1","SELECT Revision FROM PB_Workspace WHERE Id=1"),db,tx))
        {
            var result = await read.ExecuteScalarAsync(ct);
            if (result is not null && result != DBNull.Value) { current = Convert.ToInt64(result); exists = true; }
        }
        if(sqliteReceiptHash is not null && exists)
        {
            await using var legacy=database.Command("SELECT LastDiskOperation FROM PB_Workspace WHERE Id=1",db,tx);
            if((await legacy.ExecuteScalarAsync(ct) as string)==update.DiskOperation)
                throw new RevisionConflictException("WRITE_CONFLICT: existing legacy operation has no comparable receipt.");
        }
        if (current != update.ExpectedRevision)
            throw new RevisionConflictException($"WRITE_CONFLICT: expected {update.ExpectedRevision}, actual {current}.");
        if(deleteProjectId is not null)
        {
            if(!exists||update.DiskOperation is not null)throw new ArgumentException("Invalid server deletion.");
            var ids=new HashSet<string>(StringComparer.Ordinal);
            await using(var cmd=database.Command(database.Select("SELECT Id FROM dbo.PB_Project","SELECT Id FROM PB_Project"),db,tx))
            await using(var rows=await cmd.ExecuteReaderAsync(ct))
                while(await rows.ReadAsync(ct))ids.Add(rows.GetString(0));
            if(!ids.Remove(deleteProjectId)||!ids.SetEquals(projection.Select(p=>p.Id)))
                throw new ArgumentException("Deletion must remove exactly the requested project, no other project.");
            var prior=await ReadLockedAsync(db,tx,ct);
            if(!prior.Exists||prior.Revision!=current)throw new RevisionConflictException("WRITE_CONFLICT: deletion revision changed.");
            WorkspaceWritePolicy.ValidateDeletion(await assets.ExpandAsync(prior.Payload!,ct),update.Payload,deleteProjectId);
        }
        if(restoreCheckpointName is not null)
        {
            if(!exists||deleteProjectId is not null||update.DiskOperation is not null)throw new ArgumentException("Invalid restore transaction.");
            var prior=await ReadLockedAsync(db,tx,ct);
            if(!prior.Exists||prior.Revision!=current)throw new RevisionConflictException("WRITE_CONFLICT: restore revision changed.");
            // The complete materialized pre-restore snapshot and replacement
            // commit together. Old asset files remain immutable.
            await using var checkpoint=database.Command(
                database.Select("INSERT dbo.PB_Backup(Name,WorkspaceRevision,Payload,CreatedBy,RawOnly) VALUES(@name,@rev,@payload,@actor,0)","INSERT INTO PB_Backup(Name,WorkspaceRevision,Payload,CreatedBy,RawOnly) VALUES(@name,@rev,@payload,@actor,0)"),db,tx);
            PortfolioDatabase.Add(checkpoint,"@name",DbType.String,250,restoreCheckpointName);
            PortfolioDatabase.Add(checkpoint,"@rev",DbType.Int64,0,current);
            PortfolioDatabase.Add(checkpoint,"@payload",DbType.String,-1,prior.Payload!);
            PortfolioDatabase.Add(checkpoint,"@actor",DbType.String,200,actor[..Math.Min(actor.Length,200)]);
            await checkpoint.ExecuteNonQueryAsync(ct);
        }
        HashSet<string>? copiedDigests=null;
        if(update.ProjectCopy is { } copyScope)
        {
            if(!exists)throw new ArgumentException("Project copy requires an existing workspace.");
            var prior=await ReadLockedAsync(db,tx,ct);
            if(!prior.Exists||prior.Revision!=current)throw new RevisionConflictException("WRITE_CONFLICT: copy revision changed.");
            copiedDigests=WorkspaceWritePolicy.ProjectCopyReferences(prior.Payload!,compact.Payload,copyScope,ct);
        }
        HashSet<string>? importedDigests=null;
        if(update.ProjectImport is { } importScope)
        {
            var prior=exists?await ReadLockedAsync(db,tx,ct):null;
            if(prior is not null&&(!prior.Exists||prior.Revision!=current))
                throw new RevisionConflictException("WRITE_CONFLICT: ZIP import revision changed.");
            importedDigests=WorkspaceWritePolicy.ProjectImportInlineReferences(prior?.Payload,compact.Payload,importScope.TargetProjectId,ct);
            importedDigests.IntersectWith(compact.Images.Select(x=>x.Identity.Digest));
        }
        long next = current + 1;
        await using (var cmd = database.Command(exists ?
            database.Select("UPDATE dbo.PB_Workspace SET Revision=@revision,Payload=@payload,LastDiskOperation=COALESCE(@receipt,LastDiskOperation),UpdatedAtUtc=SYSUTCDATETIME(),UpdatedBy=@actor WHERE Id=1","UPDATE PB_Workspace SET Revision=@revision,Payload=@payload,LastDiskOperation=COALESCE(@receipt,LastDiskOperation),UpdatedAtUtc=strftime('%Y-%m-%d %H:%M:%f','now'),UpdatedBy=@actor WHERE Id=1") :
            database.Select("INSERT dbo.PB_Workspace(Id,Revision,Payload,UpdatedBy,LastDiskOperation) VALUES(1,@revision,@payload,@actor,@receipt)","INSERT INTO PB_Workspace(Id,Revision,Payload,UpdatedBy,LastDiskOperation) VALUES(1,@revision,@payload,@actor,@receipt)"),db,tx))
        {
            PortfolioDatabase.Add(cmd,"@revision",DbType.Int64,0,next);
            PortfolioDatabase.Add(cmd,"@payload",DbType.String,-1,compact.Payload);
            PortfolioDatabase.Add(cmd,"@receipt",DbType.String,150,(object?)update.DiskOperation ?? DBNull.Value);
            PortfolioDatabase.Add(cmd,"@actor",DbType.String,200,actor[..Math.Min(actor.Length,200)]);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        try
        {
            await SyncProjectIndexAsync(db,tx,projection,ct);
        }
        catch(SqlException e) when(e.Number is 2601 or 2627)
        {
            // An existing SQL Server database may still use a linguistic
            // collation for its key constraints. Never merge ordinal IDs.
            throw new ArgumentException("SQL Server identity collision: the database key collation cannot represent these distinct identifiers. No workspace change was committed.",e);
        }
        await assets.CommitInlineAsync(db,tx,compact,ct);
        if(copiedDigests is not null)
            await CopyReferencedProjectAssetsAsync(db,tx,update.ProjectCopy!,copiedDigests,ct);
        if(importedDigests is not null)
            await AssociateImportedAssetsAsync(db,tx,update.ProjectImport!.TargetProjectId,importedDigests,ct);
        if(sqliteReceiptHash is not null)
        {
            await using var receiptInsert=database.Command("""
                INSERT INTO PB_OperationReceipt(OperationId,BaseRevision,PayloadSha256,CommittedRevision)
                VALUES(@id,@base,@hash,@next)
                """,db,tx);
            PortfolioDatabase.Add(receiptInsert,"@id",DbType.String,150,update.DiskOperation!);
            PortfolioDatabase.Add(receiptInsert,"@base",DbType.Int64,0,current);
            PortfolioDatabase.Add(receiptInsert,"@hash",DbType.String,64,sqliteReceiptHash);
            PortfolioDatabase.Add(receiptInsert,"@next",DbType.Int64,0,next);
            await receiptInsert.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return next;
    }

    private async Task CopyReferencedProjectAssetsAsync(DbConnection db,DbTransaction tx,
        ProjectCopyAssetScope scope,HashSet<string> digests,CancellationToken ct)
    {
        // Do not create file/catalog records or infer association from possession of a digest.
        // An existing association for the requested source is mandatory.
        foreach(var digest in digests.Order(StringComparer.Ordinal))
        {
            await using var command=database.Command(database.Select(
                "INSERT dbo.PB_ProjectAsset(ProjectId,AssetSha256) SELECT @target,AssetSha256 FROM dbo.PB_ProjectAsset WITH(HOLDLOCK) WHERE ProjectId COLLATE Latin1_General_100_BIN2=@source AND DATALENGTH(ProjectId)=DATALENGTH(@source) AND AssetSha256=@sha",
                "INSERT INTO PB_ProjectAsset(ProjectId,AssetSha256) SELECT @target,AssetSha256 FROM PB_ProjectAsset WHERE ProjectId COLLATE BINARY=@source AND AssetSha256=@sha"),db,tx);
            PortfolioDatabase.Add(command,"@target",DbType.String,150,scope.TargetProjectId);
            PortfolioDatabase.Add(command,"@source",DbType.String,150,scope.SourceProjectId);
            PortfolioDatabase.Add(command,"@sha",DbType.AnsiStringFixedLength,64,digest);
            await command.ExecuteNonQueryAsync(ct);
        }
    }

    private async Task AssociateImportedAssetsAsync(DbConnection db,DbTransaction tx,string projectId,HashSet<string> digests,CancellationToken ct)
    {
        // Digests must come from validated inline bytes belonging to the new
        // active import. No URL, client-supplied hash, or other owner's edge qualifies.
        foreach(var digest in digests.Order(StringComparer.Ordinal))
        {
            await using var command=database.Command(database.Select(
                "INSERT dbo.PB_ProjectAsset(ProjectId,AssetSha256) VALUES(@target,@sha)",
                "INSERT INTO PB_ProjectAsset(ProjectId,AssetSha256) VALUES(@target,@sha)"),db,tx);
            PortfolioDatabase.Add(command,"@target",DbType.String,150,projectId);
            PortfolioDatabase.Add(command,"@sha",DbType.AnsiStringFixedLength,64,digest);
            await command.ExecuteNonQueryAsync(ct);
        }
    }

    public async Task<BackupSummary> CreateBackupAsync(BackupWrite input,string actor,CancellationToken ct)
    {
        string name = (input.Name??"").Trim();
        if (name.Length is < 1 or > 250) throw new ArgumentException("Backup name must contain 1–250 characters.");
        await using var db=await database.OpenAsync(ct);
        await using var tx=await database.BeginAsync(db,ct);
        var snapshot=await ReadLockedAsync(db,tx,ct);
        if(!snapshot.Exists)throw new InvalidOperationException("No saved workspace to back up.");
        long revision=snapshot.Revision;string payload=snapshot.Payload!;
        if (revision!=input.ExpectedRevision) throw new RevisionConflictException("WRITE_CONFLICT: backup revision changed.");
        // A named recovery snapshot is not a forensic/raw copy.
        if(!input.RawOnly)
        {
            using var validated=JsonDocument.Parse(payload,new JsonDocumentOptions{MaxDepth=256});
            WorkspaceWritePolicy.ValidateWorkspace(validated.RootElement,validateSvg:true);
            await assets.ValidateStoredImagesAsync(payload,ct);
        }
        long id;
        await using (var cmd = database.Command(
            database.Select("INSERT dbo.PB_Backup(Name,WorkspaceRevision,Payload,CreatedBy,RawOnly) OUTPUT INSERTED.Id VALUES(@name,@rev,@payload,@actor,@raw)","INSERT INTO PB_Backup(Name,WorkspaceRevision,Payload,CreatedBy,RawOnly) VALUES(@name,@rev,@payload,@actor,@raw) RETURNING Id"),db,tx))
        {
            PortfolioDatabase.Add(cmd,"@name",DbType.String,250,name);
            PortfolioDatabase.Add(cmd,"@rev",DbType.Int64,0,revision);
            PortfolioDatabase.Add(cmd,"@payload",DbType.String,-1,payload);
            PortfolioDatabase.Add(cmd,"@raw",DbType.Boolean,0,input.RawOnly);
            PortfolioDatabase.Add(cmd,"@actor",DbType.String,200,actor[..Math.Min(actor.Length,200)]);
            id=Convert.ToInt64(await cmd.ExecuteScalarAsync(ct));
        }
        await tx.CommitAsync(ct);
        return new(id,name,revision,DateTime.UtcNow,input.RawOnly);
    }

    public async Task<IReadOnlyList<BackupSummary>> ListBackupsAsync(CancellationToken ct)
    {
        await using var db=await database.OpenAsync(ct);
        await using var cmd=database.Command(
            database.Select("SELECT TOP (100) Id,Name,WorkspaceRevision,CreatedAtUtc,RawOnly FROM dbo.PB_Backup ORDER BY Id DESC","SELECT Id,Name,WorkspaceRevision,CreatedAtUtc,RawOnly FROM PB_Backup ORDER BY Id DESC LIMIT 100"),db);
        await using var reader=await cmd.ExecuteReaderAsync(ct);
        var result=new List<BackupSummary>();
        while(await reader.ReadAsync(ct))
            result.Add(new(reader.GetInt64(0),reader.GetString(1),reader.GetInt64(2),reader.GetDateTime(3),reader.GetBoolean(4)));
        return result;
    }

    public async Task<BackupSnapshot?> ReadBackupAsync(long id,CancellationToken ct)
    {
        if(id<=0)return null;
        BackupSnapshot backup;
        await using(var db=await database.OpenAsync(ct))
        await using(var cmd=database.Command(
            database.Select("SELECT Id,Name,WorkspaceRevision,CreatedAtUtc,RawOnly,Payload FROM dbo.PB_Backup WHERE Id=@id","SELECT Id,Name,WorkspaceRevision,CreatedAtUtc,RawOnly,Payload FROM PB_Backup WHERE Id=@id"),db))
        {
            PortfolioDatabase.Add(cmd,"@id",DbType.Int64,0,id);
            await using var row=await cmd.ExecuteReaderAsync(ct);
            if(!await row.ReadAsync(ct))return null;
            backup=new(row.GetInt64(0),row.GetString(1),row.GetInt64(2),row.GetDateTime(3),row.GetBoolean(4),row.GetString(5));
        }
        // Forensic copies remain readable even when an asset is missing.
        return backup.RawOnly?backup:backup with {Payload=await assets.ExpandAsync(backup.Payload,ct)};
    }

    public async Task<long> RestoreBackupAsync(long id,RestoreWrite input,string actor,CancellationToken ct)
    {
        if(!input.Confirm||id<=0||input.ExpectedRevision<1)throw new ArgumentException("Explicit restore confirmation and revision required.");
        var backup=await ReadBackupAsync(id,ct)??throw new KeyNotFoundException("Backup not found.");
        if(backup.RawOnly)throw new ArgumentException("Raw-only backup cannot be restored.");
        return await SaveAsync(new(input.ExpectedRevision,backup.Payload),actor,ct,
            restoreCheckpointName:"Before restore #"+id+" at "+DateTime.UtcNow.ToString("O"));
    }

    private sealed record IndexedPage(string Id,string Title,int Position);
    private sealed record IndexedPortfolio(string Id,string Name,int Position,List<IndexedPage> Pages);
    private sealed record IndexedProject(string Id,string Name,int Position,List<IndexedPortfolio> Portfolios);

    private static string Text(JsonElement obj,string key,string fallback="")
    {
        return obj.ValueKind==JsonValueKind.Object&&obj.TryGetProperty(key,out var v)&&v.ValueKind==JsonValueKind.String
            ?v.GetString()??fallback:fallback;
    }
    private static IEnumerable<JsonElement> Items(JsonElement obj,string name)
    {
        if(obj.ValueKind==JsonValueKind.Object&&obj.TryGetProperty(name,out var v)&&v.ValueKind==JsonValueKind.Array)
            return v.EnumerateArray();
        return Array.Empty<JsonElement>();
    }
    private static string Id(JsonElement item,string key)
    {
        var id=Text(item,key);
        WorkspaceJson.ValidateId(id);
        return id;
    }
    private static string Title(string value,string fallback)
        => string.IsNullOrWhiteSpace(value)?fallback:value[..Math.Min(value.Length,250)];
    private static List<IndexedProject> BuildIndex(JsonElement root)
    {
        WorkspaceWritePolicy.ValidateWorkspace(root,validateSvg:true);
        if(root.ValueKind!=JsonValueKind.Object||!root.TryGetProperty("portfolios",out var rootPortfolios)
            ||rootPortfolios.ValueKind!=JsonValueKind.Array)
            throw new ArgumentException("Invalid page-first workspace.");
        var list=new List<IndexedProject>();
        if(root.TryGetProperty("projectRegistryEmpty",out var empty)&&empty.ValueKind==JsonValueKind.True)
        {
            // An empty registry is legal; do not generate its internal placeholder.
        }
        else
        {
            var id=Id(root,"activeWorkspaceId");
            list.Add(ReadProject(id,Title(Text(root,"activeWorkspaceName"),"Project"),0,root));
        }
        foreach(var entry in Items(root,"projectWorkspaces"))
            list.Add(ReadProject(Id(entry,"id"),Title(Text(entry,"name"),"Project"),list.Count,
                entry.TryGetProperty("data",out var d)?d:default));
        var projectIds=new HashSet<string>(StringComparer.Ordinal);
        int pageCount=0;
        foreach(var p in list)
        {
            if(!projectIds.Add(p.Id))throw new ArgumentException("Duplicate project ID.");
            var portfolioIds=new HashSet<string>(StringComparer.Ordinal);
            foreach(var pf in p.Portfolios)
            {
                if(!portfolioIds.Add(pf.Id))throw new ArgumentException("Duplicate portfolio ID.");
                var pageIds=new HashSet<string>(StringComparer.Ordinal);
                foreach(var pg in pf.Pages)
                {
                    if(!pageIds.Add(pg.Id))throw new ArgumentException("Duplicate page ID.");
                    if(++pageCount>10000)throw new ArgumentException("Too many pages in workspace.");
                }
            }
        }
        return list;
    }
    private static IndexedProject ReadProject(string id,string name,int position,JsonElement data)
    {
        if(data.ValueKind!=JsonValueKind.Object)throw new ArgumentException("Project data must be an object.");
        var portfolios=new List<IndexedPortfolio>();
        foreach(var pf in Items(data,"portfolios"))
        {
            var pages=new List<IndexedPage>();
            foreach(var page in Items(pf,"pages"))
                pages.Add(new(Id(page,"id"),Title(Text(page,"title"),"Page"),pages.Count));
            portfolios.Add(new(Id(pf,"id"),Title(Text(pf,"name"),"Portfolio"),portfolios.Count,pages));
        }
        return new(id,name,position,portfolios);
    }

    private async Task SyncProjectIndexAsync(DbConnection db,DbTransaction tx,List<IndexedProject> desired,CancellationToken ct)
    {
        // Read only compact relational metadata, not page payloads. A stable
        // CAS writer lock covers this entire differential plan and verification.
        // Tuple keys use ordinal string equality (no database collation aliases).
        string projectsSql=database.Select("SELECT Id,Name,Position FROM dbo.PB_Project","SELECT Id,Name,Position FROM PB_Project");
        string portfoliosSql=database.Select("SELECT ProjectId,Id,Name,Position FROM dbo.PB_Portfolio","SELECT ProjectId,Id,Name,Position FROM PB_Portfolio");
        string pagesSql=database.Select(
            "SELECT ProjectId,PortfolioId,Id,Title,Position,CASE WHEN PagePayload IS NOT NULL OR PageRevision IS NOT NULL THEN 1 ELSE 0 END FROM dbo.PB_Page",
            "SELECT ProjectId,PortfolioId,Id,Title,Position,CASE WHEN PagePayload IS NOT NULL OR PageRevision IS NOT NULL THEN 1 ELSE 0 END FROM PB_Page");
        static string ProjectKey(DbDataReader r)=>r.GetString(0);
        static (string,string) PortfolioKey(DbDataReader r)=>(r.GetString(0),r.GetString(1));
        static (string,string,string) PageKey(DbDataReader r)=>(r.GetString(0),r.GetString(1),r.GetString(2));
        var existingProjects=await ReadIndexAsync(db,tx,projectsSql,ProjectKey,1,false,ct);
        var existingPortfolios=await ReadIndexAsync(db,tx,portfoliosSql,PortfolioKey,2,false,ct);
        var existingPages=await ReadIndexAsync(db,tx,pagesSql,PageKey,3,true,ct);
        var wantedProjects=new Dictionary<string,IndexMetadata>(StringComparer.Ordinal);
        var wantedPortfolios=new Dictionary<(string,string),IndexMetadata>();
        var wantedPages=new Dictionary<(string,string,string),IndexMetadata>();
        foreach(var project in desired)
        {
            wantedProjects.Add(project.Id,new(project.Name,project.Position));
            foreach(var pf in project.Portfolios)
            {
                wantedPortfolios.Add((project.Id,pf.Id),new(pf.Name,pf.Position));
                foreach(var page in pf.Pages)
                    wantedPages.Add((project.Id,pf.Id,page.Id),new(page.Title,page.Position));
            }
        }

        // Preserve upsert-before-prune order. A legacy collation collision is
        // still rejected, never converted into a delete-and-reinsert alias.
        foreach(var project in desired)
        {
            if(WorkspaceIndexDiff.NeedsWrite(existingProjects,project.Id,wantedProjects[project.Id]))
                await ExecuteAsync(db,tx,database.Select(@"UPDATE dbo.PB_Project SET Name=@name,Position=@pos,UpdatedAtUtc=SYSUTCDATETIME() WHERE Id=@id AND Id COLLATE Latin1_General_100_BIN2=@id AND DATALENGTH(Id)=DATALENGTH(@id);
IF @@ROWCOUNT=0 INSERT dbo.PB_Project(Id,Name,Position) VALUES(@id,@name,@pos);","INSERT INTO PB_Project(Id,Name,Position) VALUES(@id,@name,@pos) ON CONFLICT(Id) DO UPDATE SET Name=excluded.Name,Position=excluded.Position,UpdatedAtUtc=strftime('%Y-%m-%d %H:%M:%f','now')"),
                ct,("@id",project.Id),("@name",project.Name),("@pos",project.Position));
            foreach(var pf in project.Portfolios)
            {
                var portfolioKey=(project.Id,pf.Id);
                if(WorkspaceIndexDiff.NeedsWrite(existingPortfolios,portfolioKey,wantedPortfolios[portfolioKey]))
                    await ExecuteAsync(db,tx,database.Select(@"UPDATE dbo.PB_Portfolio SET Name=@name,Position=@pos WHERE ProjectId=@project AND ProjectId COLLATE Latin1_General_100_BIN2=@project AND DATALENGTH(ProjectId)=DATALENGTH(@project) AND Id=@id AND Id COLLATE Latin1_General_100_BIN2=@id AND DATALENGTH(Id)=DATALENGTH(@id);
IF @@ROWCOUNT=0 INSERT dbo.PB_Portfolio(ProjectId,Id,Name,Position) VALUES(@project,@id,@name,@pos);","INSERT INTO PB_Portfolio(ProjectId,Id,Name,Position) VALUES(@project,@id,@name,@pos) ON CONFLICT(ProjectId,Id) DO UPDATE SET Name=excluded.Name,Position=excluded.Position"),
                    ct,("@project",project.Id),("@id",pf.Id),("@name",pf.Name),("@pos",pf.Position));
                foreach(var page in pf.Pages)
                {
                    var pageKey=(project.Id,pf.Id,page.Id);
                    // An outstanding overlay must be cleared on EVERY full save,
                    // even when its title and position have not changed.
                    if(WorkspaceIndexDiff.NeedsWrite(existingPages,pageKey,wantedPages[pageKey]))
                        await ExecuteAsync(db,tx,database.Select(@"UPDATE dbo.PB_Page SET Title=@name,Position=@pos,PagePayload=NULL,PageRevision=NULL WHERE ProjectId=@project AND ProjectId COLLATE Latin1_General_100_BIN2=@project AND DATALENGTH(ProjectId)=DATALENGTH(@project) AND PortfolioId=@portfolio AND PortfolioId COLLATE Latin1_General_100_BIN2=@portfolio AND DATALENGTH(PortfolioId)=DATALENGTH(@portfolio) AND Id=@id AND Id COLLATE Latin1_General_100_BIN2=@id AND DATALENGTH(Id)=DATALENGTH(@id);
IF @@ROWCOUNT=0 INSERT dbo.PB_Page(ProjectId,PortfolioId,Id,Title,Position) VALUES(@project,@portfolio,@id,@name,@pos);","INSERT INTO PB_Page(ProjectId,PortfolioId,Id,Title,Position) VALUES(@project,@portfolio,@id,@name,@pos) ON CONFLICT(ProjectId,PortfolioId,Id) DO UPDATE SET Title=excluded.Title,Position=excluded.Position,PagePayload=NULL,PageRevision=NULL"),
                        ct,("@project",project.Id),("@portfolio",pf.Id),("@id",page.Id),("@name",page.Title),("@pos",page.Position));
                }
            }
        }
        foreach(var (a,b,c) in existingPages.Keys.Where(k=>!wantedPages.ContainsKey(k)))
            await ExecuteAsync(db,tx,database.Select("DELETE dbo.PB_Page WHERE ProjectId=@project AND ProjectId COLLATE Latin1_General_100_BIN2=@project AND DATALENGTH(ProjectId)=DATALENGTH(@project) AND PortfolioId=@portfolio AND PortfolioId COLLATE Latin1_General_100_BIN2=@portfolio AND DATALENGTH(PortfolioId)=DATALENGTH(@portfolio) AND Id=@id AND Id COLLATE Latin1_General_100_BIN2=@id AND DATALENGTH(Id)=DATALENGTH(@id)","DELETE FROM PB_Page WHERE ProjectId=@project AND PortfolioId=@portfolio AND Id=@id"),ct,
                ("@project",a),("@portfolio",b),("@id",c));
        foreach(var (a,b) in existingPortfolios.Keys.Where(k=>!wantedPortfolios.ContainsKey(k)))
            await ExecuteAsync(db,tx,database.Select("DELETE dbo.PB_Portfolio WHERE ProjectId=@project AND ProjectId COLLATE Latin1_General_100_BIN2=@project AND DATALENGTH(ProjectId)=DATALENGTH(@project) AND Id=@id AND Id COLLATE Latin1_General_100_BIN2=@id AND DATALENGTH(Id)=DATALENGTH(@id)","DELETE FROM PB_Portfolio WHERE ProjectId=@project AND Id=@id"),ct,("@project",a),("@id",b));
        foreach(var id in existingProjects.Keys.Where(k=>!wantedProjects.ContainsKey(k)))
            await ExecuteAsync(db,tx,database.Select("DELETE dbo.PB_Project WHERE Id=@id AND Id COLLATE Latin1_General_100_BIN2=@id AND DATALENGTH(Id)=DATALENGTH(@id)","DELETE FROM PB_Project WHERE Id=@id"),ct,("@id",id));

        // Keep the post-write proof from AUD-03 and strengthen it to include
        // exact names/positions and overlay removal, not just key presence.
        WorkspaceIndexDiff.Verify(wantedProjects,await ReadIndexAsync(db,tx,projectsSql,ProjectKey,1,false,ct));
        WorkspaceIndexDiff.Verify(wantedPortfolios,await ReadIndexAsync(db,tx,portfoliosSql,PortfolioKey,2,false,ct));
        WorkspaceIndexDiff.Verify(wantedPages,await ReadIndexAsync(db,tx,pagesSql,PageKey,3,true,ct));
    }

    private async Task<Dictionary<TKey,IndexMetadata>> ReadIndexAsync<TKey>(DbConnection db,DbTransaction tx,string statement,
        Func<DbDataReader,TKey> key,int nameColumn,bool hasOverlay,CancellationToken ct) where TKey:notnull
    {
        var actual=new Dictionary<TKey,IndexMetadata>();
        await using var cmd=database.Command(statement,db,tx);
        await using var rows=await cmd.ExecuteReaderAsync(ct);
        while(await rows.ReadAsync(ct))
            if(!actual.TryAdd(key(rows),new(rows.GetString(nameColumn),rows.GetInt32(nameColumn+1),
                hasOverlay&&rows.GetInt32(nameColumn+2)!=0)))
                throw new InvalidDataException("Duplicate exact index identity.");
        return actual;
    }

    private async Task ExecuteAsync(DbConnection db,DbTransaction tx,string statement,
        CancellationToken ct,params (string Name,object Value)[] parameters)
    {
        await using var cmd=database.Command(statement,db,tx);
        foreach(var (name,value) in parameters)
        {
            // Fixed SQL parameter lengths improve plan reuse; keep exact binary
            // predicates and the existing string/position value semantics.
            if(value is int)PortfolioDatabase.Add(cmd,name,DbType.Int32,0,value);
            else if(value is long)PortfolioDatabase.Add(cmd,name,DbType.Int64,0,value);
            else if(value is string&&(name is "@project" or "@portfolio" or "@id"))
                PortfolioDatabase.Add(cmd,name,DbType.String,150,value);
            else if(value is string&&(name is "@name" or "@actor"))
                PortfolioDatabase.Add(cmd,name,DbType.String,name=="@actor"?200:250,value);
            else PortfolioDatabase.AddInferred(cmd,name,value);
        }
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
