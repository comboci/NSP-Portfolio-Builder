using Microsoft.AspNetCore.Http;

namespace NSP.Portfolio.Server;

// Provider-neutral persistence boundary. API handlers never select or access
// a database connection. All mutations preserve revision and ownership semantics.
public interface IPortfolioWorkspaceStore
{
    Task<bool> IsReadyAsync(CancellationToken ct);
    Task<WorkspaceSnapshot> ReadAsync(CancellationToken ct);
    Task<IReadOnlyList<ProjectSummary>> ProjectsAsync(CancellationToken ct);
    Task<long> SaveAsync(WorkspaceWrite update,string actor,CancellationToken ct,
        string? deleteProjectId=null,string? restoreCheckpointName=null);
    Task<long> SavePageAsync(PageWrite input,string actor,CancellationToken ct);
    Task<BackupSummary> CreateBackupAsync(BackupWrite input,string actor,CancellationToken ct);
    Task<IReadOnlyList<BackupSummary>> ListBackupsAsync(CancellationToken ct);
    Task<BackupSnapshot?> ReadBackupAsync(long id,CancellationToken ct);
    Task<long> RestoreBackupAsync(long id,RestoreWrite input,string actor,CancellationToken ct);
}

public interface IPortfolioAssetStore
{
    Task<AssetUploaded> AddAsync(string projectId,IFormFile file,CancellationToken ct);
    Task<AssetLocated?> FindAsync(string digest,CancellationToken ct);
    Task<AssetLocated?> FindForProjectAsync(string projectId,string digest,CancellationToken ct);
}
