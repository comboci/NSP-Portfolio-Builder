using System.Reflection;

namespace NSP.Portfolio.Server;

// Server-only editor template. Bind the shared renderer to the selected server
// database provider; there is no executable standalone editor entry point.
internal sealed class EditorShell
{
    private readonly string root = Path.Combine(AppContext.BaseDirectory, "EditorSource");
    public string Html { get; }
    public string ClientScript { get; }
    public EditorStaticAssets Assets { get; }=new();

    public EditorShell(string databaseProvider)
    {
        ClientScript = Resource("workspace-client.js");
        var html = File.ReadAllText(Path.Combine(root,"index.html")).Replace("\r\n","\n");
        const string marker = "<script id=\"v74-storage\">";
        int start=html.IndexOf(marker,StringComparison.Ordinal);
        if(start<0 || html.IndexOf(marker,start+marker.Length,StringComparison.Ordinal)>=0)
            throw new InvalidOperationException("MIG-002 storage script marker missing or ambiguous.");
        int end=html.IndexOf("</script>",start,StringComparison.Ordinal);
        if(end<0)throw new InvalidOperationException("MIG-002 storage script is not closed.");
        var storage=html[start..end];
        storage=ReplaceOnce(storage," (async()=>{\n  let readRevision=false,snapshot;",
            Resource("storage-bridge.js")+"\n (async()=>{\n  let readRevision=false,snapshot;");
        storage=ReplaceOnce(storage,"  const row=rows[Number(answer)-1];\n  if(!row)return;",
            "  let row=rows[Number(answer)-1];\n  if(!row)return;\n  row=await request('backups','get',row.id);");
        storage=ReplaceOnce(storage,"    for(const row of rows){",
            "    for(const item of rows){\n     const row=await request('backups','get',item.id);");
        storage=ReplaceOnce(storage,
            "if(message.includes('WRITE_CONFLICT')||message.includes('JOURNAL_PENDING')||message.includes('JOURNAL_REVISION_UNCERTAIN'))V.saveBlocked=true;",
            "if(message.includes('WRITE_UNCERTAIN')||message.includes('WRITE_CONFLICT')||message.includes('JOURNAL_PENDING')||message.includes('JOURNAL_REVISION_UNCERTAIN'))V.saveBlocked=true;");
        storage=ReplaceOnce(storage,
            "if(ticket){ticket.state='REJECTED';ticket.message=String(error?.message||error);}",
            "if(ticket){ticket.state=error?.code==='WRITE_UNCERTAIN'?'UNKNOWN':'REJECTED';ticket.message=String(error?.message||error);}");
        storage=ReplaceOnce(storage,
            "if(String(error?.message||error).includes('WRITE_CONFLICT')){",
            "if(/WRITE_CONFLICT|WRITE_UNCERTAIN/.test(String(error?.message||error))){");
        storage=ReplaceOnce(storage,"alert('داده جایگزین نشد: '+",
            "alert('نتیجه جایگزینی تأیید نشد: '+");
        storage=ReplaceOnce(storage,"await write(next,diskOperation);committed=true;",
            "await write(next,diskOperation,page);committed=true;");
        storage=storage.Replace("Server Database","SQL Server",StringComparison.Ordinal)
            .Replace("'serverdb'","'sqlserver'",StringComparison.Ordinal)
            .Replace("پایگاه مرورگر","پایگاه سرور",StringComparison.Ordinal)
            .Replace("پشتیبان‌های معتبر مرورگر","پشتیبان‌های معتبر سرور",StringComparison.Ordinal)
            .Replace("بکاپ‌های معتبر مرورگر","بکاپ‌های معتبر سرور",StringComparison.Ordinal)
            .Replace("SQL Server مرورگر","SQL Server / MIG-003",StringComparison.Ordinal);
        Html=html[..start]+"<script src=\"./workspace-client.js\"></script>\n"+storage+html[end..];
        Html=ReplaceOnce(Html,"addZipImportButton();\n})();",
            "addZipImportButton();\n"+Resource("repository-bridge.js")+"\n})();");
        Html=ReplaceOnce(Html,"<meta name=\"application-version\" content=\"352\">",
            "<meta name=\"application-version\" content=\"352\"><meta name=\"nsp-persistence-mode\" content=\"sqlserver-mig003\">");
        // MIG-004: exactly the candidate measured in run 46845764705.
        // Allocate the selection Set once per render invocation, not per object.
        // Keep the standalone editor source intact; fail closed if either anchor drifts.
        const string renderEntry = "  V.renderObjects = function (objects, options) {\n    var opts = options || {};";
        const string selectionSet = "      var selectedTokens=opts.selectedIds instanceof Set?opts.selectedIds:new Set(Array.isArray(opts.selectedIds)?opts.selectedIds:[]);";
        Html=ReplaceOnce(Html,selectionSet+"\n","");
        Html=ReplaceOnce(Html,renderEntry,renderEntry+"\n    "+selectionSet.Trim());
        Html=ReplaceOnce(Html,"<meta name=\"nsp-persistence-mode\" content=\"sqlserver-mig003\">",
            "<meta name=\"nsp-persistence-mode\" content=\"sqlserver-mig003\"><meta name=\"nsp-renderer-revision\" content=\"mig004-selection-set\">");
        // HTTP on a LAN IP is not a secure context; retain SHA-256 content fingerprints.
        Html=ReplaceOnce(Html,"  if(!globalThis.crypto?.subtle)throw Error('اعتبارسنجی امن صحنه در این محیط مرورگر در دسترس نیست.');\n  const bytes=new TextEncoder().encode(projection);\n  const digest=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes));\n  return 'v2:'+Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');","  const bytes=new TextEncoder().encode(projection);\n  return 'v2:'+await globalThis.NspSha256.hex(bytes);");
        Html=ReplaceOnce(Html,"async function digest(bytes){\n if(globalThis.crypto?.subtle){\n  const hash=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes));\n  return [...hash].map(n=>n.toString(16).padStart(2,'0')).join('');\n }\n // Fallback is a filename hint only. Every pre-existing file is compared\n // byte-for-byte before it is reused, never overwritten based on a hash.\n let a=2166136261,b=0x9e3779b9;\n for(const v of bytes){a=Math.imul(a^v,16777619);b=Math.imul(b^v,2246822519)}\n return [a>>>0,b>>>0,bytes.length].map(n=>n.toString(16)).join('-');\n}","async function digest(bytes){return globalThis.NspSha256.hex(bytes);}");
        // Map content verification must be available before the first map render.
        Html=ReplaceOnce(Html,"<script id=\"nsp-resume-map\">",
            "<script>\n"+Resource("sha256-http.js")+"\n</script>\n<script id=\"nsp-resume-map\">");
        // Keep SQL Server compatibility markers for SQL deployments; reflect SQLite
        // accurately when the explicit SQLite provider is selected.
        if(databaseProvider=="SQLite")
            Html=Html.Replace("sqlserver-mig003","sqlite-mig006",StringComparison.Ordinal)
                .Replace("'sqlserver'","'sqlite'",StringComparison.Ordinal)
                .Replace("SQL Server","SQLite",StringComparison.Ordinal)
                .Replace("SQL؛","SQLite؛",StringComparison.Ordinal)
                .Replace("SQL.","SQLite.",StringComparison.Ordinal)
                .Replace("SQL ","SQLite ",StringComparison.Ordinal);
        Html=UiV354.Apply(Html);
        if(Html.Contains("indexedDB.open(",StringComparison.Ordinal)||
           Html.Contains("showDirectoryPicker(",StringComparison.Ordinal)||
           Html.Contains("createWritable(",StringComparison.Ordinal))
            throw new InvalidOperationException("Server-only editor contains a local persistence entry point.");
        foreach(var kind in new[]{"iran","world"})
        {
            var file=kind=="iran"?"iran-provinces.vector.json":"world-countries.vector.json";
            var descriptor=Block(Html,"<script id=\"nsp-"+kind+"-map-data\" type=\"application/json\">","</script>").Body;
            Assets.RegisterMap(kind,descriptor,Path.Combine(root,"maps",file));
        }
        // Patch first, split second. Preserve parser-blocking classic-script
        // order and original IDs; no ESM, bundler, dynamic import or new toolchain.
        Html=Externalize(Html,"<script id=\"nsp-app-bootstrap\">","</script>","js","application/javascript; charset=utf-8",
            url=>"<script id=\"nsp-app-bootstrap\" src=\""+url+"\"></script>");
        Html=Externalize(Html,"<script id=\"nsp-editor-engine\">","</script>","js","application/javascript; charset=utf-8",
            url=>"<script id=\"nsp-editor-engine\" src=\""+url+"\"></script>");
        Html=Externalize(Html,"<style id=\"nsp-initial-css\">","</style>","css","text/css; charset=utf-8",
            url=>"<link id=\"nsp-initial-css\" rel=\"stylesheet\" href=\""+url+"\">");

        Assets.RegisterAlias("workspace-client.js",System.Text.Encoding.UTF8.GetBytes(ClientScript),"application/javascript; charset=utf-8");
        foreach(var file in new[]{"feature.js","feature.json","SECTIONS_STRUCTURE.json"})
            Assets.RegisterAliasFile("catalogue/"+file,Catalogue(file),
                file.EndsWith(".js",StringComparison.Ordinal)?"application/javascript; charset=utf-8":"application/json; charset=utf-8");
        foreach(var (key,name) in new[]{("source-sans-pro-bold.woff2","SourceSansPro-Bold.woff2"),("source-sans-pro-semibold.woff2","SourceSansPro-Semibold.woff2")})
        {
            using var stream=typeof(EditorShell).Assembly.GetManifestResourceStream("NSP.Portfolio.Server.Fonts."+name)
                ??throw new InvalidDataException("Missing editor font: "+name);
            using var buffer=new MemoryStream();stream.CopyTo(buffer);
            Assets.RegisterAlias("font/"+key,buffer.ToArray(),"font/woff2");
        }
    }
    public string Catalogue(string file)=>Path.Combine(root,"Portfolio Instruction",file);
    private static (int Start,int End,string Body) Block(string html,string opening,string closing)
    {
        int start=html.IndexOf(opening,StringComparison.Ordinal);
        if(start<0||html.IndexOf(opening,start+opening.Length,StringComparison.Ordinal)>=0)
            throw new InvalidDataException("Editor static block missing or ambiguous: "+opening);
        int end=html.IndexOf(closing,start+opening.Length,StringComparison.Ordinal);
        if(end<0)throw new InvalidDataException("Unclosed editor static block: "+opening);
        return (start,end+closing.Length,html[(start+opening.Length)..end]);
    }
    private string Externalize(string html,string opening,string closing,string extension,string mediaType,Func<string,string> tag)
    {
        var block=Block(html,opening,closing);
        var url=Assets.RegisterText(block.Body,extension,mediaType);
        return html[..block.Start]+tag(url)+html[block.End..];
    }
    private static string Resource(string name)
    {
        using var stream=typeof(EditorShell).Assembly.GetManifestResourceStream("NSP.Portfolio.Server."+name)
            ??throw new InvalidOperationException("Missing MIG-002 resource "+name);
        using var reader=new StreamReader(stream);
        return reader.ReadToEnd();
    }
    private static string ReplaceOnce(string source,string oldValue,string replacement)
    {
        int position=source.IndexOf(oldValue,StringComparison.Ordinal);
        if(position<0||source.IndexOf(oldValue,position+oldValue.Length,StringComparison.Ordinal)>=0)
            throw new InvalidOperationException("MIG-002 anchor missing or ambiguous: "+oldValue);
        return source[..position]+replacement+source[(position+oldValue.Length)..];
    }
}
