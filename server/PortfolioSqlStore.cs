using System.Data;
using System.Text.Json;
using Microsoft.Data.SqlClient;

namespace NSP.Portfolio.Server;

// The existing page-first workspace JSON is the canonical snapshot during
// the first server migration stage. Relational tables are transactional indexes,
// never an independently editable second source of truth.
public sealed record WorkspaceSnapshot(bool Exists, long Revision, string? Payload, string? LastDiskOperation);
public sealed record ProjectSummary(string Id, string Name, int Portfolios, int Pages, int Position);
public sealed record WorkspaceWrite(long ExpectedRevision, string Payload, string? DiskOperation = null);
public sealed record BackupWrite(string Name, long ExpectedRevision, bool RawOnly = false);
public sealed record RestoreWrite(long ExpectedRevision,bool Confirm);
public sealed record BackupSummary(long Id, string Name, long WorkspaceRevision, DateTime CreatedAtUtc, bool RawOnly);
public sealed record BackupSnapshot(long Id, string Name, long WorkspaceRevision, DateTime CreatedAtUtc, bool RawOnly, string Payload);
public sealed class RevisionConflictException(string message) : Exception(message);

public sealed class PortfolioSqlStore(string connectionString,PortfolioAssets assets) : IPortfolioWorkspaceStore
{
    public bool Configured => !string.IsNullOrWhiteSpace(connectionString);
    private SqlConnection Connect()
    {
        if (!Configured) throw new InvalidOperationException("ConnectionStrings:Portfolio is not configured.");
        return new SqlConnection(connectionString);
    }

    public async Task<bool> IsReadyAsync(CancellationToken ct)
    {
        if (!Configured) return false;
        await using var db = Connect();
        await db.OpenAsync(ct);
        await using var cmd = new SqlCommand(
            @"SELECT CASE WHEN OBJECT_ID(N'dbo.PB_Workspace',N'U') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Workspace',N'LastDiskOperation') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Backup',N'RawOnly') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Page',N'PagePayload') IS NOT NULL
 AND COL_LENGTH(N'dbo.PB_Page',N'PageRevision') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_Project',N'U') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_Portfolio',N'U') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_Asset',N'U') IS NOT NULL
 AND OBJECT_ID(N'dbo.PB_ProjectAsset',N'U') IS NOT NULL
 AND (SELECT MAX([Version]) FROM dbo.PB_Schema)=3 THEN 1 ELSE 0 END", db);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    // Revision and page overlays share a consistent transaction.
    private static async Task<WorkspaceSnapshot> ReadLockedAsync(SqlConnection db,SqlTransaction tx,CancellationToken ct)
    {
        WorkspaceSnapshot snapshot;
        await using(var cmd=new SqlCommand("SELECT Revision,Payload,LastDiskOperation FROM dbo.PB_Workspace WITH(UPDLOCK,HOLDLOCK) WHERE Id=1",db,tx))
        await using(var rows=await cmd.ExecuteReaderAsync(ct))
        {
            if(!await rows.ReadAsync(ct))return new(false,0,null,null);
            snapshot=new(true,rows.GetInt64(0),rows.GetString(1),rows.IsDBNull(2)?null:rows.GetString(2));
        }
        var deltas=new List<PageDelta>();
        await using(var cmd=new SqlCommand("SELECT ProjectId,PortfolioId,Id,PagePayload,PageRevision FROM dbo.PB_Page WHERE PagePayload IS NOT NULL",db,tx))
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
        await using var db=Connect();await db.OpenAsync(ct);
        await using var tx=(SqlTransaction)await db.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var snapshot=await ReadLockedAsync(db,tx,ct);
        await tx.CommitAsync(ct);
        return snapshot.Exists?snapshot with {Payload=await assets.ExpandAsync(snapshot.Payload!,ct)}:snapshot;
    }

    public async Task<long> SavePageAsync(PageWrite input,string actor,CancellationToken ct)
    {
        WorkspaceJson.ValidateId(input.ProjectId);WorkspaceJson.ValidateId(input.PortfolioId);WorkspaceJson.ValidateId(input.PageId);
        if(input.ExpectedRevision<1||input.ExpectedRevision>=9_007_199_254_740_991L||string.IsNullOrWhiteSpace(input.Payload)||input.Payload.Length>16_000_000)
            throw new ArgumentException("Invalid page write.");
        var page=WorkspaceJson.Parse(input.Payload) as System.Text.Json.Nodes.JsonObject??throw new ArgumentException("Page must be an object.");
        if(WorkspaceJson.Text(page["id"])!=input.PageId)throw new ArgumentException("Page identity mismatch.");
        var title=Title(WorkspaceJson.Text(page["title"])??"","Page");
        var compact=await assets.CompactAsync(input.Payload,ct);
        await using var db=Connect();await db.OpenAsync(ct);
        await using var tx=(SqlTransaction)await db.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        long current;
        await using(var lockRow=new SqlCommand("SELECT Revision FROM dbo.PB_Workspace WITH(UPDLOCK,HOLDLOCK) WHERE Id=1",db,tx))
            current=Convert.ToInt64(await lockRow.ExecuteScalarAsync(ct)??0);
        if(current!=input.ExpectedRevision)throw new RevisionConflictException("WRITE_CONFLICT: workspace revision changed.");
        long next=current+1;
        await using(var cmd=new SqlCommand(@"
UPDATE dbo.PB_Page SET PagePayload=@payload,PageRevision=@revision,Title=@title
 WHERE ProjectId COLLATE Latin1_General_100_BIN2=@project AND PortfolioId COLLATE Latin1_General_100_BIN2=@portfolio AND Id COLLATE Latin1_General_100_BIN2=@page
 AND DATALENGTH(ProjectId)=DATALENGTH(@project) AND DATALENGTH(PortfolioId)=DATALENGTH(@portfolio) AND DATALENGTH(Id)=DATALENGTH(@page);
SELECT @@ROWCOUNT;",db,tx))
        {
            cmd.Parameters.Add("@payload",SqlDbType.NVarChar,-1).Value=compact.Payload;
            cmd.Parameters.Add("@revision",SqlDbType.BigInt).Value=next;
            cmd.Parameters.Add("@title",SqlDbType.NVarChar,250).Value=title;
            cmd.Parameters.Add("@project",SqlDbType.NVarChar,150).Value=input.ProjectId;
            cmd.Parameters.Add("@portfolio",SqlDbType.NVarChar,150).Value=input.PortfolioId;
            cmd.Parameters.Add("@page",SqlDbType.NVarChar,150).Value=input.PageId;
            if(Convert.ToInt32(await cmd.ExecuteScalarAsync(ct))!=1)throw new ArgumentException("Page not found in the specified project/portfolio.");
        }
        await PortfolioAssets.RegisterInlineAsync(db,tx,compact.Images,ct);
        await ExecuteAsync(db,tx,"UPDATE dbo.PB_Workspace SET Revision=@rev,UpdatedAtUtc=SYSUTCDATETIME(),UpdatedBy=@actor WHERE Id=1",ct,
            ("@rev",next),("@actor",actor[..Math.Min(actor.Length,200)]));
        await tx.CommitAsync(ct);
        return next;
    }

    public async Task<IReadOnlyList<ProjectSummary>> ProjectsAsync(CancellationToken ct)
    {
        await using var db = Connect();
        await db.OpenAsync(ct);
        await using var cmd = new SqlCommand(@"
SELECT p.Id,p.Name,p.Position,
  (SELECT COUNT(*) FROM dbo.PB_Portfolio f WHERE f.ProjectId=p.Id),
  (SELECT COUNT(*) FROM dbo.PB_Page g WHERE g.ProjectId=p.Id)
FROM dbo.PB_Project p ORDER BY p.Position,p.Id;", db);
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
        if (string.IsNullOrWhiteSpace(update.Payload) || update.Payload.Length > 16_000_000)
            throw new ArgumentException("Workspace must be nonempty and <=16 million UTF-16 characters.");

        // Do all shape and ownership checks BEFORE opening a write transaction.
        List<IndexedProject> projection = BuildIndex(update.Payload);
        if(deleteProjectId is not null)WorkspaceJson.ValidateId(deleteProjectId);
        var compact=await assets.CompactAsync(update.Payload,ct);
        await using var db = Connect();
        await db.OpenAsync(ct);
        await using var tx = (SqlTransaction)await db.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        long current = 0;
        bool exists = false;
        await using (var read = new SqlCommand(
            "SELECT Revision FROM dbo.PB_Workspace WITH (UPDLOCK,HOLDLOCK) WHERE Id=1",db,tx))
        {
            var result = await read.ExecuteScalarAsync(ct);
            if (result is not null && result != DBNull.Value) { current = Convert.ToInt64(result); exists = true; }
        }
        if (current != update.ExpectedRevision)
            throw new RevisionConflictException($"WRITE_CONFLICT: expected {update.ExpectedRevision}, actual {current}.");
        if(deleteProjectId is not null)
        {
            if(!exists||update.DiskOperation is not null)throw new ArgumentException("Invalid server deletion.");
            var ids=new HashSet<string>(StringComparer.Ordinal);
            await using(var cmd=new SqlCommand("SELECT Id FROM dbo.PB_Project",db,tx))
            await using(var rows=await cmd.ExecuteReaderAsync(ct))
                while(await rows.ReadAsync(ct))ids.Add(rows.GetString(0));
            if(!ids.Remove(deleteProjectId)||!ids.SetEquals(projection.Select(p=>p.Id)))
                throw new ArgumentException("Deletion must remove exactly the requested project, no other project.");
        }
        if(restoreCheckpointName is not null)
        {
            if(!exists||deleteProjectId is not null||update.DiskOperation is not null)throw new ArgumentException("Invalid restore transaction.");
            var prior=await ReadLockedAsync(db,tx,ct);
            if(!prior.Exists||prior.Revision!=current)throw new RevisionConflictException("WRITE_CONFLICT: restore revision changed.");
            // The complete materialized pre-restore snapshot and replacement
            // commit together. Old asset files remain immutable.
            await using var checkpoint=new SqlCommand(
                "INSERT dbo.PB_Backup(Name,WorkspaceRevision,Payload,CreatedBy,RawOnly) VALUES(@name,@rev,@payload,@actor,0)",db,tx);
            checkpoint.Parameters.Add("@name",SqlDbType.NVarChar,250).Value=restoreCheckpointName;
            checkpoint.Parameters.Add("@rev",SqlDbType.BigInt).Value=current;
            checkpoint.Parameters.Add("@payload",SqlDbType.NVarChar,-1).Value=prior.Payload!;
            checkpoint.Parameters.Add("@actor",SqlDbType.NVarChar,200).Value=actor[..Math.Min(actor.Length,200)];
            await checkpoint.ExecuteNonQueryAsync(ct);
        }
        long next = current + 1;
        await using (var cmd = new SqlCommand(exists ?
            "UPDATE dbo.PB_Workspace SET Revision=@revision,Payload=@payload,LastDiskOperation=COALESCE(@receipt,LastDiskOperation),UpdatedAtUtc=SYSUTCDATETIME(),UpdatedBy=@actor WHERE Id=1" :
            "INSERT dbo.PB_Workspace(Id,Revision,Payload,UpdatedBy,LastDiskOperation) VALUES(1,@revision,@payload,@actor,@receipt)",db,tx))
        {
            cmd.Parameters.Add("@revision",SqlDbType.BigInt).Value = next;
            cmd.Parameters.Add("@payload",SqlDbType.NVarChar,-1).Value = compact.Payload;
            cmd.Parameters.Add("@receipt",SqlDbType.NVarChar,150).Value = (object?)update.DiskOperation ?? DBNull.Value;
            cmd.Parameters.Add("@actor",SqlDbType.NVarChar,200).Value = actor[..Math.Min(actor.Length,200)];
            await cmd.ExecuteNonQueryAsync(ct);
        }
        await SyncProjectIndexAsync(db,tx,projection,ct);
        await PortfolioAssets.RegisterInlineAsync(db,tx,compact.Images,ct);
        await tx.CommitAsync(ct);
        return next;
    }

    public async Task<BackupSummary> CreateBackupAsync(BackupWrite input,string actor,CancellationToken ct)
    {
        string name = (input.Name??"").Trim();
        if (name.Length is < 1 or > 250) throw new ArgumentException("Backup name must contain 1–250 characters.");
        await using var db = Connect(); await db.OpenAsync(ct);
        await using var tx = (SqlTransaction)await db.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        var snapshot=await ReadLockedAsync(db,tx,ct);
        if(!snapshot.Exists)throw new InvalidOperationException("No saved workspace to back up.");
        long revision=snapshot.Revision;string payload=snapshot.Payload!;
        if (revision!=input.ExpectedRevision) throw new RevisionConflictException("WRITE_CONFLICT: backup revision changed.");
        long id;
        await using (var cmd = new SqlCommand(
            "INSERT dbo.PB_Backup(Name,WorkspaceRevision,Payload,CreatedBy,RawOnly) OUTPUT INSERTED.Id VALUES(@name,@rev,@payload,@actor,@raw)",db,tx))
        {
            cmd.Parameters.Add("@name",SqlDbType.NVarChar,250).Value=name;
            cmd.Parameters.Add("@rev",SqlDbType.BigInt).Value=revision;
            cmd.Parameters.Add("@payload",SqlDbType.NVarChar,-1).Value=payload;
            cmd.Parameters.Add("@raw",SqlDbType.Bit).Value=input.RawOnly;
            cmd.Parameters.Add("@actor",SqlDbType.NVarChar,200).Value=actor[..Math.Min(actor.Length,200)];
            id=Convert.ToInt64(await cmd.ExecuteScalarAsync(ct));
        }
        await tx.CommitAsync(ct);
        return new(id,name,revision,DateTime.UtcNow,input.RawOnly);
    }

    public async Task<IReadOnlyList<BackupSummary>> ListBackupsAsync(CancellationToken ct)
    {
        await using var db=Connect();await db.OpenAsync(ct);
        await using var cmd=new SqlCommand(
            "SELECT TOP (100) Id,Name,WorkspaceRevision,CreatedAtUtc,RawOnly FROM dbo.PB_Backup ORDER BY Id DESC",db);
        await using var reader=await cmd.ExecuteReaderAsync(ct);
        var result=new List<BackupSummary>();
        while(await reader.ReadAsync(ct))
            result.Add(new(reader.GetInt64(0),reader.GetString(1),reader.GetInt64(2),reader.GetDateTime(3),reader.GetBoolean(4)));
        return result;
    }

    public async Task<BackupSnapshot?> ReadBackupAsync(long id,CancellationToken ct)
    {
        if(id<=0)return null;
        await using var db=Connect();await db.OpenAsync(ct);
        await using var cmd=new SqlCommand(
            "SELECT Id,Name,WorkspaceRevision,CreatedAtUtc,RawOnly,Payload FROM dbo.PB_Backup WHERE Id=@id",db);
        cmd.Parameters.Add("@id",SqlDbType.BigInt).Value=id;
        await using var row=await cmd.ExecuteReaderAsync(ct);
        if(!await row.ReadAsync(ct))return null;
        var backup=new BackupSnapshot(row.GetInt64(0),row.GetString(1),row.GetInt64(2),row.GetDateTime(3),row.GetBoolean(4),row.GetString(5));
        return backup with {Payload=await assets.ExpandAsync(backup.Payload,ct)};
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
        if(id.Length is <1 or >150||id.Any(char.IsControl))
            throw new ArgumentException($"Missing or invalid {key} in workspace.");
        return id;
    }
    private static string Title(string value,string fallback)
        => string.IsNullOrWhiteSpace(value)?fallback:value[..Math.Min(value.Length,250)];
    private static List<IndexedProject> BuildIndex(string json)
    {
        using var doc=JsonDocument.Parse(json,new JsonDocumentOptions{MaxDepth=256});
        var root=doc.RootElement;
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

    private static async Task SyncProjectIndexAsync(SqlConnection db,SqlTransaction tx,List<IndexedProject> desired,CancellationToken ct)
    {
        // Upsert order: projects => portfolios => pages; prune reverse order.
        // Every mutation runs under the SAME transaction as PB_Workspace.
        var wantedProjects=new HashSet<string>(desired.Select(p=>p.Id),StringComparer.Ordinal);
        var wantedPortfolios=new HashSet<string>(StringComparer.Ordinal);
        var wantedPages=new HashSet<string>(StringComparer.Ordinal);
        foreach(var project in desired)
        {
            await ExecuteAsync(db,tx,@"UPDATE dbo.PB_Project SET Name=@name,Position=@pos,UpdatedAtUtc=SYSUTCDATETIME() WHERE Id=@id;
IF @@ROWCOUNT=0 INSERT dbo.PB_Project(Id,Name,Position) VALUES(@id,@name,@pos);",
                ct,("@id",project.Id),("@name",project.Name),("@pos",project.Position));
            foreach(var pf in project.Portfolios)
            {
                string key=project.Id+"\u001f"+pf.Id;wantedPortfolios.Add(key);
                await ExecuteAsync(db,tx,@"UPDATE dbo.PB_Portfolio SET Name=@name,Position=@pos WHERE ProjectId=@project AND Id=@id;
IF @@ROWCOUNT=0 INSERT dbo.PB_Portfolio(ProjectId,Id,Name,Position) VALUES(@project,@id,@name,@pos);",
                    ct,("@project",project.Id),("@id",pf.Id),("@name",pf.Name),("@pos",pf.Position));
                foreach(var page in pf.Pages)
                {
                    wantedPages.Add(key+"\u001f"+page.Id);
                    await ExecuteAsync(db,tx,@"UPDATE dbo.PB_Page SET Title=@name,Position=@pos,PagePayload=NULL,PageRevision=NULL WHERE ProjectId=@project AND PortfolioId=@portfolio AND Id=@id;
IF @@ROWCOUNT=0 INSERT dbo.PB_Page(ProjectId,PortfolioId,Id,Title,Position) VALUES(@project,@portfolio,@id,@name,@pos);",
                        ct,("@project",project.Id),("@portfolio",pf.Id),("@id",page.Id),("@name",page.Title),("@pos",page.Position));
                }
            }
        }
        var stalePages=new List<(string,string,string)>();
        await using(var cmd=new SqlCommand("SELECT ProjectId,PortfolioId,Id FROM dbo.PB_Page",db,tx))
        await using(var rows=await cmd.ExecuteReaderAsync(ct))
            while(await rows.ReadAsync(ct))
            {
                var a=rows.GetString(0);var b=rows.GetString(1);var c=rows.GetString(2);
                if(!wantedPages.Contains(a+"\u001f"+b+"\u001f"+c))stalePages.Add((a,b,c));
            }
        foreach(var (a,b,c) in stalePages)
            await ExecuteAsync(db,tx,"DELETE dbo.PB_Page WHERE ProjectId=@project AND PortfolioId=@portfolio AND Id=@id",ct,
                ("@project",a),("@portfolio",b),("@id",c));
        var stalePortfolios=new List<(string,string)>();
        await using(var cmd=new SqlCommand("SELECT ProjectId,Id FROM dbo.PB_Portfolio",db,tx))
        await using(var rows=await cmd.ExecuteReaderAsync(ct))
            while(await rows.ReadAsync(ct))
            {
                var a=rows.GetString(0);var b=rows.GetString(1);
                if(!wantedPortfolios.Contains(a+"\u001f"+b))stalePortfolios.Add((a,b));
            }
        foreach(var (a,b) in stalePortfolios)
            await ExecuteAsync(db,tx,"DELETE dbo.PB_Portfolio WHERE ProjectId=@project AND Id=@id",ct,("@project",a),("@id",b));
        var staleProjects=new List<string>();
        await using(var cmd=new SqlCommand("SELECT Id FROM dbo.PB_Project",db,tx))
        await using(var rows=await cmd.ExecuteReaderAsync(ct))
            while(await rows.ReadAsync(ct))
                if(!wantedProjects.Contains(rows.GetString(0)))staleProjects.Add(rows.GetString(0));
        foreach(var id in staleProjects)
            await ExecuteAsync(db,tx,"DELETE dbo.PB_Project WHERE Id=@id",ct,("@id",id));
    }

    private static async Task ExecuteAsync(SqlConnection db,SqlTransaction tx,string statement,
        CancellationToken ct,params (string Name,object Value)[] parameters)
    {
        await using var cmd=new SqlCommand(statement,db,tx);
        foreach(var (name,value) in parameters)cmd.Parameters.AddWithValue(name,value);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
