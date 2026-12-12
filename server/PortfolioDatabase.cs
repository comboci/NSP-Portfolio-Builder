using System.Data;
using System.Data.Common;
using Microsoft.Data.SqlClient;
using Microsoft.Data.Sqlite;

namespace NSP.Portfolio.Server;

// The only connection factory. SQL Server retains its existing schema and
// locking semantics. SQLite has explicit statements and a dedicated schema;
// it is never selected by a failed connection or missing SQL configuration.
public sealed class PortfolioDatabase
{
    private readonly string connectionString;
    private readonly string? sqlitePath;
    public bool IsSqlite { get; }
    public string Provider => IsSqlite?"SQLite":"SqlServer";
    public bool Configured => IsSqlite?sqlitePath is not null:!string.IsNullOrWhiteSpace(connectionString);
    private const int ApplicationId=1314082896;
    private const string InitializationMarkerSuffix=".gwd-initialize";
    private const string InitializationMarkerContents="GWD-SQLITE-INITIALIZE-V1\n";

    public PortfolioDatabase(string provider,string sqlConnection,string dataRoot)
    {
        connectionString=sqlConnection;
        if(provider.Equals("SqlServer",StringComparison.OrdinalIgnoreCase))return;
        if(!provider.Equals("SQLite",StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Unsupported Portfolio:DatabaseProvider.");
        IsSqlite=true;
        if(!string.IsNullOrWhiteSpace(sqlConnection))
            throw new InvalidOperationException("SQLite requires an empty SQL connection setting; no implicit provider switch.");
        if(!Path.IsPathFullyQualified(dataRoot))throw new InvalidOperationException("SQLite requires an absolute server-local DataRoot.");
        sqlitePath=Path.Combine(Path.GetFullPath(dataRoot),"database","Portfolio.db");
        ValidateSqlitePath();
    }

    private void ValidateSqlitePath()
    {
        var path=sqlitePath??throw new InvalidOperationException("SQLite is not configured.");
        if(OperatingSystem.IsWindows()&&(path.StartsWith(@"\\",StringComparison.Ordinal)||new DriveInfo(Path.GetPathRoot(path)!).DriveType!=DriveType.Fixed))
            throw new InvalidOperationException("SQLite requires a fixed local drive, not a network share.");
        for(DirectoryInfo? dir=new(Path.GetDirectoryName(path)!);dir is not null;dir=dir.Parent)
            if(dir.Exists&&(dir.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException("SQLite directory cannot be a reparse point.");
        if(File.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("SQLite file cannot be a reparse point.");
        foreach(var sidecar in new[]{path+"-wal",path+"-shm",path+"-journal",
            path+InitializationMarkerSuffix,path+InitializationMarkerSuffix+".claimed"})
        {
            try
            {
                if((File.GetAttributes(sidecar)&FileAttributes.ReparsePoint)!=0)
                    throw new IOException("SQLite sidecar or authorization cannot be a reparse point.");
            }
            catch(FileNotFoundException){}
            catch(DirectoryNotFoundException){}
        }
    }

    private SqliteConnection NewSqliteConnection()
    {
        ValidateSqlitePath();
        return new SqliteConnection(new SqliteConnectionStringBuilder{
            DataSource=sqlitePath!,Mode=SqliteOpenMode.ReadWrite,ForeignKeys=true,Pooling=false,DefaultTimeout=5
        }.ToString());
    }

    private static async Task<object?> ScalarAsync(DbConnection connection,string sql,CancellationToken ct)
    {
        await using var cmd=connection.CreateCommand();cmd.CommandText=sql;
        return await cmd.ExecuteScalarAsync(ct);
    }

    internal async Task<DbConnection> OpenAsync(CancellationToken ct)
    {
        if(!Configured)throw new InvalidOperationException("Portfolio database is not configured.");
        DbConnection db=IsSqlite?NewSqliteConnection():new SqlConnection(connectionString);
        try
        {
            await db.OpenAsync(ct);
            if(IsSqlite)
            {
                if(Convert.ToInt32(await ScalarAsync(db,"PRAGMA application_id",ct))!=ApplicationId||
                   Convert.ToInt32(await ScalarAsync(db,"PRAGMA user_version",ct))!=3||
                   !string.Equals(Convert.ToString(await ScalarAsync(db,"PRAGMA journal_mode",ct)),"wal",StringComparison.OrdinalIgnoreCase)||
                   Convert.ToInt32(await ScalarAsync(db,"PRAGMA foreign_keys",ct))!=1)
                    throw new InvalidDataException("SQLite database identity, schema, WAL or foreign key policy not verified.");
                await ScalarAsync(db,"PRAGMA synchronous=FULL",ct);
            }
            return db;
        }
        catch{await db.DisposeAsync();throw;}
    }

    // Explicit, one-time provisioning on an unused local data root. A normal
    // startup only opens an existing database; a missing file is not empty data.
    public Task InitializeSqliteAsync(CancellationToken ct)=>InitializeSqliteCoreAsync(null,ct);

    internal async Task InitializeFromGwdAuthorizationAsync(CancellationToken ct)
    {
        if(!IsSqlite)throw new InvalidOperationException("Explicit SQLite provider required for initialization.");
        ValidateSqlitePath();
        var marker=sqlitePath!+InitializationMarkerSuffix;
        FileAttributes attributes;
        try{attributes=File.GetAttributes(marker);}
        catch(FileNotFoundException){return;}
        catch(DirectoryNotFoundException){return;}
        if((attributes&(FileAttributes.Directory|FileAttributes.ReparsePoint))!=0||
           new FileInfo(marker).Length!=System.Text.Encoding.UTF8.GetByteCount(InitializationMarkerContents)||
           File.ReadAllText(marker)!=InitializationMarkerContents)
            throw new IOException("Invalid SQLite first-install authorization; existing files were not modified.");
        await InitializeSqliteCoreAsync(marker,ct);
    }

    private async Task InitializeSqliteCoreAsync(string? marker,CancellationToken ct)
    {
        if(!IsSqlite)throw new InvalidOperationException("Explicit SQLite provider required for initialization.");
        ct.ThrowIfCancellationRequested();
        ValidateSqlitePath();
        string folder=Path.GetDirectoryName(sqlitePath!)!;
        string root=Path.GetDirectoryName(folder)!;
        var comparison=OperatingSystem.IsWindows()?StringComparison.OrdinalIgnoreCase:StringComparison.Ordinal;
        // An existing empty database parent is necessary for generic placement.
        // No asset, old database, sidecar or claimed authorization is allowed.
        if(Directory.Exists(root)&&Directory.EnumerateFileSystemEntries(root).Any(item=>
           !string.Equals(item,folder,comparison)||!Directory.Exists(item)))
            throw new IOException("SQLite initialization requires an unused dedicated DataRoot. Existing data was not modified.");
        Directory.CreateDirectory(folder);
        ValidateSqlitePath();
        if(Directory.EnumerateFileSystemEntries(folder).Any(item=>marker is null||!string.Equals(item,marker,comparison)))
            throw new IOException("SQLite initialization requires an empty database directory. Existing data was not modified.");
        if(marker is not null)
        {
            // Atomic, non-overwriting claim BEFORE creating the DB. A crash
            // leaves a durable claimed receipt and never authorizes a retry.
            File.Move(marker,marker+".claimed",overwrite:false);
            ValidateSqlitePath();
        }
        using(var file=new FileStream(sqlitePath!,FileMode.CreateNew,FileAccess.Write,FileShare.None)){}
        await using var db=NewSqliteConnection();
        await db.OpenAsync(ct);
        if(!string.Equals(Convert.ToString(await ScalarAsync(db,"PRAGMA journal_mode=WAL",ct)),"wal",StringComparison.OrdinalIgnoreCase))
            throw new IOException("Could not enable WAL; database remains unqualified.");
        await ScalarAsync(db,"PRAGMA synchronous=FULL",ct);
        await using var tx=db.BeginTransaction(deferred:false);
        await using var cmd=db.CreateCommand();
        cmd.Transaction=tx;
        using(var stream=typeof(PortfolioDatabase).Assembly.GetManifestResourceStream("NSP.Portfolio.Server.sqlite-schema3.sql")??throw new InvalidOperationException("SQLite schema missing."))
        using(var reader=new StreamReader(stream))cmd.CommandText=await reader.ReadToEndAsync(ct);
        await cmd.ExecuteNonQueryAsync(ct);
        await tx.CommitAsync(ct);
        Directory.CreateDirectory(Path.Combine(root,"assets"));
    }

    internal string Select(string sqlServer,string sqlite)=>IsSqlite?sqlite:sqlServer;
    internal DbCommand Command(string statement,DbConnection db,DbTransaction? tx=null)
    {
        var cmd=db.CreateCommand();cmd.CommandText=statement;cmd.Transaction=tx;return cmd;
    }
    internal async Task<DbTransaction> BeginAsync(DbConnection db,CancellationToken ct,bool readOnly=false)
    {
        ct.ThrowIfCancellationRequested();
        // Non-deferred SQLite writes acquire the writer lock BEFORE reading
        // the CAS revision. Read-only snapshots may use a deferred transaction.
        if(db is SqliteConnection sqlite)return sqlite.BeginTransaction(deferred:readOnly);
        return await db.BeginTransactionAsync(IsolationLevel.Serializable,ct);
    }
    internal static void Add(DbCommand cmd,string name,DbType type,int size,object value)
    {
        if(cmd is SqlCommand sql)
        {
            var sqlType=type switch{
                DbType.String=>SqlDbType.NVarChar,DbType.Int64=>SqlDbType.BigInt,
                DbType.Int32=>SqlDbType.Int,DbType.Boolean=>SqlDbType.Bit,DbType.AnsiStringFixedLength=>SqlDbType.Char,
                DbType.AnsiString=>SqlDbType.VarChar,_=>throw new NotSupportedException()
            };
            var p=size==0?sql.Parameters.Add(name,sqlType):sql.Parameters.Add(name,sqlType,size);
            p.Value=value;return;
        }
        var parameter=cmd.CreateParameter();parameter.ParameterName=name;parameter.DbType=type;parameter.Value=value;cmd.Parameters.Add(parameter);
    }
    internal static void AddInferred(DbCommand cmd,string name,object value)
    {
        if(cmd is SqlCommand sql){sql.Parameters.AddWithValue(name,value);return;}
        var p=cmd.CreateParameter();p.ParameterName=name;p.Value=value;cmd.Parameters.Add(p);
    }
}
