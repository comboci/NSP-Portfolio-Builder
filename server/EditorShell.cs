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
        // Authored module behavior is assembled at build time. The only
        // dynamic binding is the declared provider metadata slot.
        var expectedVersion="<meta name=\"application-version\" content=\""+PortfolioRelease.BrowserVersion+"\">";
        if(html.Split(expectedVersion,StringSplitOptions.None).Length!=2)
            throw new InvalidDataException("Editor source and assembly version differ.");
        Html=BindProvider(html,databaseProvider);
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
        // Structural extraction only: never rewrite script or style bodies.
        // Preserve parser-blocking classic-script order and original IDs.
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
        // Exact build-owned names; public route tokens only look up registered aliases.
        const string imagePrefix="NSP.Portfolio.Server.WorkCatalogueImage.";
        var assembly=typeof(EditorShell).Assembly;
        foreach(var resource in assembly.GetManifestResourceNames().Where(name=>name.StartsWith(imagePrefix,StringComparison.Ordinal)))
        {
            using var stream=assembly.GetManifestResourceStream(resource)
                ??throw new InvalidDataException("Missing Work catalogue release image.");
            using var buffer=new MemoryStream();stream.CopyTo(buffer);
            Assets.RegisterAlias("catalogue-image/"+resource[imagePrefix.Length..],buffer.ToArray(),"image/webp");
        }
        foreach(var (key,name) in new[]{("source-sans-pro-bold.woff2","SourceSansPro-Bold.woff2"),("source-sans-pro-semibold.woff2","SourceSansPro-Semibold.woff2")})
        {
            using var stream=typeof(EditorShell).Assembly.GetManifestResourceStream("NSP.Portfolio.Server.Fonts."+name)
                ??throw new InvalidDataException("Missing editor font: "+name);
            using var buffer=new MemoryStream();stream.CopyTo(buffer);
            Assets.RegisterAlias("font/"+key,buffer.ToArray(),"font/woff2");
        }
        // The assembled classic document is retained only as verified domain,
        // geometry and map input. It is not booted beside the React frontend.
        foreach(var file in new[]{"portfolio-app.js","portfolio-module.js","portfolio-account.js"})
            Assets.RegisterAliasFile("frontend/"+file,Path.Combine(root,"frontend",file),"application/javascript; charset=utf-8");
        var shell=File.ReadAllText(Path.Combine(root,"portfolio-shell.html"))
            .Replace("@@NSP_BROWSER_VERSION@@",PortfolioRelease.BrowserVersion.ToString(System.Globalization.CultureInfo.InvariantCulture));
        Html=BindProvider(shell,databaseProvider);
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
    private static string BindProvider(string html,string provider)
    {
        const string slot="<!-- NSP:provider-config -->";
        var mode=provider switch
        {
            "SqlServer"=>"sqlserver-mig003",
            "SQLite"=>"sqlite-mig006",
            _=>throw new InvalidDataException("Unsupported editor database provider.")
        };
        int start=html.IndexOf(slot,StringComparison.Ordinal);
        if(start<0||html.IndexOf(slot,start+slot.Length,StringComparison.Ordinal)>=0)
            throw new InvalidDataException("Missing or duplicate editor provider metadata slot.");
        return html[..start]+"<meta name=\"nsp-persistence-mode\" content=\""+mode+"\">"+html[(start+slot.Length)..];
    }
}
