using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Data.Sqlite;

namespace NSP.Portfolio.Server;

// Explicit offline administrative commands, never an HTTP endpoint.
// The operator must stop the application and external writers/asset GC.
internal static class SqliteRecovery
{
    private const string DbPath="database/Portfolio.db", ManifestPath="backup-manifest.json";
    private const int ApplicationId=1314082896, Schema=3, MaxAssetBytes=24*1024*1024;
    private static readonly JsonSerializerOptions JsonOptions=new(JsonSerializerDefaults.Web)
    {
        WriteIndented=true,UnmappedMemberHandling=JsonUnmappedMemberHandling.Disallow
    };
    private sealed record Entry(string RelativePath,long Length,string Sha256);
    private sealed record Manifest(int Contract,string Provider,int Schema,long Revision,int Assets,int Backups,
        int? Accounts,DateTimeOffset CreatedUtc,Entry[] Files);
    private sealed record Asset(string Hash,string Type,long Length);
    private sealed record Snapshot(long Revision,int Backups,int? Accounts,Dictionary<string,Asset> Assets);

    internal static bool IsCommand(string[] args)=>args.Any(a=>a is "--sqlite-backup" or "--sqlite-restore-test");
    private sealed class DestinationExistsException : IOException
    {
        internal DestinationExistsException():base("Destination already exists; overwrite is forbidden.") {}
    }

    internal static int RunCommand(string[] args)
    {
        // Provide predictable offline diagnostics without printing exception details,
        // absolute paths or database data. Unexpected programmer errors are not hidden.
        try { Run(args); return 0; }
        catch(DestinationExistsException)
        {
            Console.Error.WriteLine("SQLite recovery refused: destination already exists; overwrite is forbidden.");
            return 3;
        }
        catch(ArgumentException)
        {
            Console.Error.WriteLine("SQLite recovery usage: --sqlite-backup <DataRoot> <new package> --confirm-quiescent OR --sqlite-restore-test <package> <new DataRoot>. Use absolute local paths.");
            return 2;
        }
        catch(Exception error) when(error is IOException or UnauthorizedAccessException or InvalidDataException or JsonException or SqliteException)
        {
            Console.Error.WriteLine("SQLite recovery failed: check the local paths, permissions, package, and database integrity.");
            return 4;
        }
    }

    private static void Run(string[] args)
    {
        if(args.Length==4&&args[0]=="--sqlite-backup"&&args[3]=="--confirm-quiescent")
            Backup(args[1],args[2]);
        else if(args.Length==3&&args[0]=="--sqlite-restore-test")
            Restore(args[1],args[2]);
        else throw new ArgumentException("Usage: --sqlite-backup <DataRoot> <new package> --confirm-quiescent OR --sqlite-restore-test <package> <new DataRoot>.");
    }

    private static FileAttributes? Attributes(string path)
    {
        try{return File.GetAttributes(path);}
        catch(FileNotFoundException){return null;}
        catch(DirectoryNotFoundException){return null;}
    }
    private static void NoLinks(string path)
    {
        for(string? current=path;current is not null;current=Path.GetDirectoryName(current))
        {
            var a=Attributes(current);
            if(a.HasValue&&(a.Value&FileAttributes.ReparsePoint)!=0)
                throw new IOException("Recovery paths must not traverse links or reparse points.");
        }
    }
    private static string Root(string path,bool exists)
    {
        if(!Path.IsPathFullyQualified(path))throw new ArgumentException("Recovery requires absolute local paths.");
        var full=Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
        var parent=Path.GetDirectoryName(full);
        if(parent is null||!Directory.Exists(parent))throw new IOException("Recovery requires an existing parent directory.");
        if(OperatingSystem.IsWindows()&&(full.StartsWith(@"\\",StringComparison.Ordinal)||
           new DriveInfo(Path.GetPathRoot(full)!).DriveType!=DriveType.Fixed))
            throw new IOException("Recovery requires a fixed local drive.");
        NoLinks(full);
        DeploymentReadiness.ValidateRoot(full,AppContext.BaseDirectory);
        if(exists&&!Directory.Exists(full))throw new IOException("Source directory missing.");
        if(!exists&&Attributes(full).HasValue)throw new DestinationExistsException();
        return full;
    }
    private static bool Contains(string parent,string child)
    {
        var relative=Path.GetRelativePath(parent,child);
        return relative=="."||(!Path.IsPathRooted(relative)&&relative!=".."&&
            !relative.StartsWith(".."+Path.DirectorySeparatorChar,StringComparison.Ordinal));
    }
    private static void Separate(string source,string destination)
    {
        if(Contains(source,destination)||Contains(destination,source))
            throw new IOException("Source and destination must be separate, non-nested directories.");
    }
    private static string Local(string root,string relative)=>Path.Combine(root,relative.Replace('/',Path.DirectorySeparatorChar));
    private static string RequireFile(string path)
    {
        NoLinks(path);
        var a=Attributes(path);
        if(!a.HasValue||(a.Value&FileAttributes.Directory)!=0)throw new IOException("Required recovery file is missing.");
        return path;
    }
    private static string Stage(string destination)
    {
        var stage=destination+".partial-"+Guid.NewGuid().ToString("N");
        if(Attributes(stage).HasValue)throw new IOException("Recovery staging already exists.");
        if(OperatingSystem.IsWindows())Directory.CreateDirectory(stage);
        else Directory.CreateDirectory(stage,UnixFileMode.UserRead|UnixFileMode.UserWrite|UnixFileMode.UserExecute);
        Directory.CreateDirectory(Local(stage,"database"));
        Directory.CreateDirectory(Local(stage,"assets"));
        return stage;
    }
    private static void Finish(string stage,string destination)
    {
        NoLinks(destination);
        if(Attributes(destination).HasValue)throw new DestinationExistsException();
        Directory.Move(stage,destination);
    }
    private static void Copy(string source,string target)
    {
        RequireFile(source);NoLinks(target);
        Directory.CreateDirectory(Path.GetDirectoryName(target)!);
        using var input=new FileStream(source,FileMode.Open,FileAccess.Read,FileShare.Read);
        using var output=new FileStream(target,FileMode.CreateNew,FileAccess.Write,FileShare.None);
        input.CopyTo(output);output.Flush(flushToDisk:true);
    }
    private static Entry Fingerprint(string root,string relative)
    {
        using var input=new FileStream(RequireFile(Local(root,relative)),FileMode.Open,FileAccess.Read,FileShare.Read);
        long length=input.Length;
        var hash=Convert.ToHexStringLower(SHA256.HashData(input));
        if(input.Length!=length)throw new IOException("Recovery file changed during verification.");
        return new(relative,length,hash);
    }
    private static bool Digest(string? hash)=>hash is {Length:64}&&hash.All(c=>c is >= '0' and <= '9' or >= 'a' and <= 'f');
    private static string Extension(string type)=>type switch
    {
        "image/png"=>"png","image/jpeg"=>"jpg","image/webp"=>"webp","image/gif"=>"gif",
        _=>throw new InvalidDataException("Unsupported registered asset type.")
    };
    private static string AssetPath(Asset asset)=>"assets/"+asset.Hash[..2]+"/"+asset.Hash+"."+Extension(asset.Type);
    private static void ValidateAsset(string root,Asset asset)
    {
        var actual=Fingerprint(root,AssetPath(asset));
        if(actual.Length!=asset.Length||actual.Sha256!=asset.Hash)
            throw new InvalidDataException("Registered recovery asset length or digest mismatch: "+asset.Hash);
    }
    private static SqliteConnection Open(string path,SqliteOpenMode mode)
    {
        var db=new SqliteConnection(new SqliteConnectionStringBuilder{
            DataSource=path,Mode=mode,Pooling=false,ForeignKeys=true,DefaultTimeout=5
        }.ToString());
        try{db.Open();return db;}catch{db.Dispose();throw;}
    }
    private static object? Scalar(SqliteConnection db,string sql)
    {
        using var cmd=db.CreateCommand();cmd.CommandText=sql;return cmd.ExecuteScalar();
    }
    private static void RequireScalar(SqliteConnection db,string sql,long value)
    {
        if(Convert.ToInt64(Scalar(db,sql))!=value)throw new InvalidDataException("Recovery database identity or schema check failed.");
    }
    private static void CheckReferences(string payload,Dictionary<string,Asset> assets)
    {
        using var doc=JsonDocument.Parse(payload,new JsonDocumentOptions{MaxDepth=256});
        void Visit(JsonElement node)
        {
            if(node.ValueKind==JsonValueKind.Object)
            {
                if(node.TryGetProperty("$nspStoredImageV3",out var marker))
                {
                    if(node.EnumerateObject().Count()!=2||marker.ValueKind!=JsonValueKind.String||
                       !node.TryGetProperty("prefix",out var prefixNode)||prefixNode.ValueKind!=JsonValueKind.String)
                        throw new InvalidDataException("Invalid stored recovery asset marker.");
                    var hash=marker.GetString();var prefix=prefixNode.GetString()!;
                    if(!Digest(hash)||!assets.TryGetValue(hash!,out var asset)||
                       !prefix.Equals("data:"+asset.Type+";base64,",StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Stored recovery image has no matching registered asset.");
                    return;
                }
                foreach(var field in node.EnumerateObject())Visit(field.Value);
            }
            else if(node.ValueKind==JsonValueKind.Array)
                foreach(var child in node.EnumerateArray())Visit(child);
        }
        Visit(doc.RootElement);
    }
    private static Snapshot Inspect(SqliteConnection db)
    {
        RequireScalar(db,"PRAGMA application_id",ApplicationId);
        RequireScalar(db,"PRAGMA user_version",Schema);
        RequireScalar(db,"PRAGMA foreign_keys",1);
        RequireScalar(db,"SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('PB_Schema','PB_Workspace','PB_Project','PB_Portfolio','PB_Page','PB_Asset','PB_ProjectAsset','PB_Backup')",8);
        RequireScalar(db,"SELECT count(*) FROM PB_Schema WHERE Version IN (1,2,3)",3);
        RequireScalar(db,"SELECT MAX(Version) FROM PB_Schema",Schema);
        using(var check=db.CreateCommand())
        {
            check.CommandText="PRAGMA integrity_check";
            using var reader=check.ExecuteReader();
            if(!reader.Read()||reader.GetString(0)!="ok"||reader.Read())throw new InvalidDataException("SQLite integrity check failed.");
        }
        using(var check=db.CreateCommand())
        {
            check.CommandText="PRAGMA foreign_key_check";
            using var reader=check.ExecuteReader();
            if(reader.Read())throw new InvalidDataException("SQLite foreign key check failed.");
        }
        var assets=new Dictionary<string,Asset>(StringComparer.Ordinal);
        using(var cmd=db.CreateCommand())
        {
            cmd.CommandText="SELECT Sha256,MediaType,Bytes FROM PB_Asset";
            using var rows=cmd.ExecuteReader();
            while(rows.Read())
            {
                var asset=new Asset(rows.GetString(0),rows.GetString(1),rows.GetInt64(2));
                if(!Digest(asset.Hash)||asset.Length is <=0 or >MaxAssetBytes||!assets.TryAdd(asset.Hash,asset))
                    throw new InvalidDataException("Invalid recovery asset metadata.");
                _=Extension(asset.Type);
            }
        }
        long revision=0;string? workspace=null;
        using(var cmd=db.CreateCommand())
        {
            cmd.CommandText="SELECT Id,Revision,Payload FROM PB_Workspace";
            using var rows=cmd.ExecuteReader();
            if(rows.Read())
            {
                if(rows.GetInt64(0)!=1)throw new InvalidDataException("Invalid workspace identity.");
                revision=rows.GetInt64(1);workspace=rows.GetString(2);
                if(revision<1||rows.Read())throw new InvalidDataException("Invalid workspace revision.");
                CheckReferences(workspace,assets);
            }
        }
        var deltas=new List<PageDelta>();
        using(var cmd=db.CreateCommand())
        {
            cmd.CommandText="SELECT ProjectId,PortfolioId,Id,PagePayload,PageRevision FROM PB_Page WHERE PagePayload IS NOT NULL OR PageRevision IS NOT NULL";
            using var rows=cmd.ExecuteReader();
            while(rows.Read())
            {
                if(rows.IsDBNull(3)||rows.IsDBNull(4)||rows.GetInt64(4)<1||rows.GetInt64(4)>revision)
                    throw new InvalidDataException("Invalid recovery page overlay.");
                var payload=rows.GetString(3);CheckReferences(payload,assets);
                deltas.Add(new(rows.GetString(0),rows.GetString(1),rows.GetString(2),payload));
            }
        }
        if(workspace is null)
        {
            if(deltas.Count!=0||Convert.ToInt64(Scalar(db,"SELECT count(*) FROM PB_Project"))!=0)
                throw new InvalidDataException("Missing workspace for relational index.");
        }
        else _=WorkspaceJson.Overlay(workspace,deltas);
        int backups=0;
        using(var cmd=db.CreateCommand())
        {
            cmd.CommandText="SELECT WorkspaceRevision,Payload FROM PB_Backup";
            using var rows=cmd.ExecuteReader();
            while(rows.Read())
            {
                if(rows.GetInt64(0)<1||rows.GetInt64(0)>revision)
                    throw new InvalidDataException("Invalid named backup revision.");
                CheckReferences(rows.GetString(1),assets);backups++;
            }
        }
        int? accounts=null;
        if(Convert.ToInt64(Scalar(db,"SELECT count(*) FROM sqlite_master WHERE type='table' AND name='PB_User'"))!=0)
            accounts=Convert.ToInt32(Scalar(db,"SELECT count(*) FROM PB_User"));
        return new(revision,backups,accounts,assets);
    }
    private static void SetJournal(SqliteConnection db,string mode)
    {
        if(!string.Equals(Convert.ToString(Scalar(db,"PRAGMA journal_mode="+mode)),mode,StringComparison.OrdinalIgnoreCase))
            throw new IOException("Recovery journal mode could not be established.");
        _=Scalar(db,"PRAGMA synchronous=FULL");
    }
    private static void NoSidecars(string path)
    {
        foreach(var suffix in new[]{"-wal","-shm","-journal"})
            if(Attributes(path+suffix).HasValue)throw new IOException("Unexpected recovery database sidecar.");
    }
    private static Entry[] Inventory(string root)
    {
        var result=new List<Entry>();
        void Visit(string directory)
        {
            NoLinks(directory);
            foreach(var path in Directory.EnumerateFileSystemEntries(directory))
            {
                NoLinks(path);
                if(Directory.Exists(path)){Visit(path);continue;}
                var relative=Path.GetRelativePath(root,path).Replace(Path.DirectorySeparatorChar,'/');
                if(relative!=ManifestPath)result.Add(Fingerprint(root,relative));
            }
        }
        Visit(root);
        return result.OrderBy(f=>f.RelativePath,StringComparer.Ordinal).ToArray();
    }
    private static void CheckInventory(string root,Entry[] expected)
    {
        if(expected is null||expected.Length==0||expected.Any(f=>f is null||f.RelativePath is null||
            f.Length<=0||!Digest(f.Sha256)))
            throw new InvalidDataException("Invalid backup manifest inventory.");
        var actual=Inventory(root);
        if(!actual.SequenceEqual(expected.OrderBy(f=>f.RelativePath,StringComparer.Ordinal)))
            throw new InvalidDataException("Backup inventory or SHA-256 mismatch.");
    }
    private static void MatchSnapshot(Snapshot snapshot,Manifest manifest)
    {
        if(snapshot.Revision!=manifest.Revision||snapshot.Assets.Count!=manifest.Assets||
           snapshot.Backups!=manifest.Backups||snapshot.Accounts!=manifest.Accounts)
            throw new InvalidDataException("Backup manifest and database metadata differ.");
        var paths=new HashSet<string>(snapshot.Assets.Values.Select(AssetPath),StringComparer.Ordinal){DbPath};
        if(!paths.SetEquals(manifest.Files.Select(f=>f.RelativePath))||paths.Count!=manifest.Files.Length)
            throw new InvalidDataException("Backup inventory does not match registered database assets.");
    }
    private static void WriteManifest(string stage,Manifest manifest)
    {
        using var stream=new FileStream(Local(stage,ManifestPath),FileMode.CreateNew,FileAccess.Write,FileShare.None);
        JsonSerializer.Serialize(stream,manifest,JsonOptions);
        stream.Flush(flushToDisk:true);
    }
    private static Manifest ReadManifest(string source)
    {
        using var stream=File.OpenRead(RequireFile(Local(source,ManifestPath)));
        if(stream.Length is <=0 or >16*1024*1024)throw new InvalidDataException("Invalid backup manifest size.");
        var manifest=JsonSerializer.Deserialize<Manifest>(stream,JsonOptions)??throw new InvalidDataException("Missing backup manifest.");
        if(manifest.Contract!=1||manifest.Provider!="SQLite"||manifest.Schema!=Schema||
           manifest.Revision<0||manifest.Assets<0||manifest.Backups<0||manifest.Accounts is <0)
            throw new InvalidDataException("Unsupported SQLite backup manifest.");
        return manifest;
    }
    private static void Report(string status,Manifest manifest)
        =>Console.WriteLine(JsonSerializer.Serialize(new{status,manifest.Revision,manifest.Assets,manifest.Backups,manifest.Accounts},JsonOptions));

    private static void Backup(string sourcePath,string targetPath)
    {
        var source=Root(sourcePath,true);var target=Root(targetPath,false);Separate(source,target);
        var original=RequireFile(Local(source,DbPath));
        foreach(var suffix in new[]{"-wal","-shm","-journal"})NoLinks(original+suffix);
        if(!Directory.Exists(Local(source,"assets")))throw new IOException("Source asset directory is missing.");
        NoLinks(Local(source,"assets"));
        var stage=Stage(target);var copy=Local(stage,DbPath);
        try
        {
            Snapshot snapshot;
            using(var src=Open(original,SqliteOpenMode.ReadOnly))
            using(var dst=Open(copy,SqliteOpenMode.ReadWriteCreate))
            {
                RequireScalar(src,"PRAGMA application_id",ApplicationId);
                RequireScalar(src,"PRAGMA user_version",Schema);
                src.BackupDatabase(dst);
                SetJournal(dst,"DELETE");
                snapshot=Inspect(dst);
            }
            NoSidecars(copy);
            foreach(var asset in snapshot.Assets.Values)
            {
                var relative=AssetPath(asset);
                Copy(Local(source,relative),Local(stage,relative));
                ValidateAsset(stage,asset);
            }
            var manifest=new Manifest(1,"SQLite",Schema,snapshot.Revision,snapshot.Assets.Count,
                snapshot.Backups,snapshot.Accounts,DateTimeOffset.UtcNow,Inventory(stage));
            MatchSnapshot(snapshot,manifest);
            WriteManifest(stage,manifest);
            CheckInventory(stage,manifest.Files);
            Finish(stage,target);
            Report("BACKUP_VERIFIED",manifest);
        }
        catch{Console.Error.WriteLine("Backup not accepted. Partial staging retained: "+stage);throw;}
    }
    private static void Restore(string sourcePath,string targetPath)
    {
        var source=Root(sourcePath,true);var target=Root(targetPath,false);Separate(source,target);
        var manifest=ReadManifest(source);
        CheckInventory(source,manifest.Files);
        // Only copy paths discovered by the verified source inventory, never
        // paths supplied by the manifest itself.
        var entries=Inventory(source);
        if(!entries.Any(f=>f.RelativePath==DbPath)||
           entries.Any(f=>f.RelativePath!=DbPath&&!f.RelativePath.StartsWith("assets/",StringComparison.Ordinal)))
            throw new InvalidDataException("Unexpected backup file layout.");
        var stage=Stage(target);
        try
        {
            foreach(var entry in entries)Copy(Local(source,entry.RelativePath),Local(stage,entry.RelativePath));
            CheckInventory(stage,manifest.Files);
            var path=Local(stage,DbPath);NoSidecars(path);
            using(var db=Open(path,SqliteOpenMode.ReadWrite))
            {
                var snapshot=Inspect(db);MatchSnapshot(snapshot,manifest);
                foreach(var asset in snapshot.Assets.Values)ValidateAsset(stage,asset);
                SetJournal(db,"WAL");
                MatchSnapshot(Inspect(db),manifest);
            }
            NoSidecars(path);
            Finish(stage,target);
            Report("RESTORE_DRILL_VERIFIED",manifest);
        }
        catch{Console.Error.WriteLine("Restore drill not accepted. Partial staging retained: "+stage);throw;}
    }
}
