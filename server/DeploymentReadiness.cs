namespace NSP.Portfolio.Server;

internal sealed class DeploymentReadiness(string dataRoot)
{
    private readonly object gate=new();
    private DateTime checkedAt=DateTime.MinValue;
    private bool lastReady;

    private static bool ContainsPath(string parent,string child)
    {
        var relative=Path.GetRelativePath(Path.GetFullPath(parent),Path.GetFullPath(child));
        return relative=="."||(!Path.IsPathRooted(relative)&&relative!=".."&&!relative.StartsWith(".."+Path.DirectorySeparatorChar,StringComparison.Ordinal));
    }
    internal static void ValidateRoot(string path,string contentRoot)
    {
        if(string.IsNullOrWhiteSpace(path))return;
        if(!Path.IsPathFullyQualified(path))throw new InvalidOperationException("Portfolio DataRoot must be an absolute path.");
        var full=Path.GetFullPath(path);
        foreach(var root in new[]{AppContext.BaseDirectory,contentRoot})
            if(ContainsPath(root,full)||ContainsPath(full,root))
                throw new InvalidOperationException("Portfolio DataRoot must be separate from application files.");
        for(DirectoryInfo? dir=new(full);dir is not null;dir=dir.Parent)
            if(dir.Exists&&(dir.Attributes&FileAttributes.ReparsePoint)!=0)
                throw new InvalidOperationException("Portfolio DataRoot cannot traverse a reparse point.");
    }

    internal bool StorageReady()
    {
        lock(gate)
        {
            if(DateTime.UtcNow-checkedAt<TimeSpan.FromSeconds(10))return lastReady;
            checkedAt=DateTime.UtcNow;lastReady=false;
            if(string.IsNullOrWhiteSpace(dataRoot))return false;
            try
            {
                var folder=Path.Combine(dataRoot,"assets");
                if(!Directory.Exists(folder)||(File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0)return false;
                string file=Path.Combine(folder,".health-"+Guid.NewGuid().ToString("N"));
                using(var stream=new FileStream(file,FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None,4096,FileOptions.DeleteOnClose))
                {
                    stream.WriteByte(0x5a);stream.Flush();stream.Position=0;
                    if(stream.ReadByte()!=0x5a)return false;
                }
                lastReady=true;
            }
            catch(IOException){}
            catch(UnauthorizedAccessException){}
            return lastReady;
        }
    }
}
