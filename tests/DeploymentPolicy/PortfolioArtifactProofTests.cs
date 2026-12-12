using System.Globalization;
using System.Security.Cryptography;
using NSP.Portfolio.Server;

internal static class PortfolioArtifactProofTests
{
    internal static void Run(Action<bool,string> check)
    {
        var temp=Path.Combine(Path.GetTempPath(),"nsp-artifact-proof-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temp);
        string managed=new('a',64),editor=new('b',64),version="363.0.0";
        string[] header=["NSP-PFB-BUILD-1","version\t"+version,"managed\t"+managed,"editor\t"+editor];
        var rows=new List<string>();
        void Reject(Action action,string name)
        {
            try{action();}catch(Exception e) when(e is IOException or InvalidDataException or ArgumentException){check(true,name);return;}
            check(false,name);
        }
        try
        {
            foreach(var name in PortfolioArtifactProof.RequiredFiles)
            {
                string file=Path.Combine(temp,name);
                Directory.CreateDirectory(Path.GetDirectoryName(file)!);
                byte[] bytes=System.Text.Encoding.UTF8.GetBytes("fixture:"+name);
                File.WriteAllBytes(file,bytes);
                rows.Add(name+"\t"+bytes.Length.ToString(CultureInfo.InvariantCulture)+"\t"+Convert.ToHexStringLower(SHA256.HashData(bytes)));
            }
            var lines=header.Concat(rows).ToArray();
            string proof=Path.Combine(temp,PortfolioArtifactProof.FileName);
            File.WriteAllLines(proof,lines);
            check(PortfolioArtifactProof.Verify(temp,version,managed).Files.Count==PortfolioArtifactProof.RequiredFiles.Length,"exact critical artifact bytes accepted");
            Reject(()=>PortfolioArtifactProof.Parse(lines,version,new string('c',64)),"stale compiled identity rejected");
            Reject(()=>PortfolioArtifactProof.Parse(lines,"364.0.0",managed),"version mismatch rejected");
            var duplicate=lines.ToArray();duplicate[^1]=duplicate[^2];
            Reject(()=>PortfolioArtifactProof.Parse(duplicate,version,managed),"duplicate evidence entry rejected");
            var unsafePath=lines.ToArray();unsafePath[^1]="../outside\t1\t"+editor;
            Reject(()=>PortfolioArtifactProof.Parse(unsafePath,version,managed),"unregistered path rejected");
            var missing=Path.Combine(temp,"EditorSource","index.html");
            var original=File.ReadAllBytes(missing);var time=File.GetLastWriteTimeUtc(missing);
            original[0]^=1;File.WriteAllBytes(missing,original);File.SetLastWriteTimeUtc(missing,time);
            Reject(()=>PortfolioArtifactProof.Verify(temp,version,managed),"same-length timestamp-preserved corruption rejected");
            original[0]^=1;File.WriteAllBytes(missing,original);
            // These are GWD's mutable configuration and receipt, not source artifacts.
            File.WriteAllText(Path.Combine(temp,"appsettings.json"),"fixture-config");
            File.WriteAllText(Path.Combine(temp,"gwd-release-integrity.json"),"fixture-receipt");
            check(PortfolioArtifactProof.Verify(temp,version,managed).Files.Count==PortfolioArtifactProof.RequiredFiles.Length,"GWD-owned mutable files remain separate");
            File.Delete(missing);
            Reject(()=>PortfolioArtifactProof.Verify(temp,version,managed),"missing immutable file rejected");
        }
        finally{Directory.Delete(temp,true);}
    }
}
