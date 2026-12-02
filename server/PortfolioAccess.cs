using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;

namespace NSP.Portfolio.Server;

public enum PortfolioRole { None, Reader, Manager }

// Managers intentionally have full control of one shared Workspace: the V348
// full snapshot endpoint cannot enforce per-project or delete-only privileges.
public sealed class PortfolioAccess
{
    private readonly string[] managers,managerGroups,readers,readerGroups;
    public PortfolioAccess(IConfiguration config)
    {
        string[] List(string key)=>config.GetSection("Portfolio:Access:"+key).GetChildren()
            .Select(c=>c.Value?.Trim()??"").Where(s=>s.Length>0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        managers=List("ManagerUsers");managerGroups=List("ManagerGroups");
        readers=List("ReaderUsers");readerGroups=List("ReaderGroups");
    }
    public bool Configured=>managers.Length+managerGroups.Length>0;
    private static bool Member(ClaimsPrincipal user,string[] users,string[] groups)
    {
        if(user.Identity?.IsAuthenticated!=true||string.IsNullOrWhiteSpace(user.Identity.Name))return false;
        if(users.Contains(user.Identity.Name,StringComparer.OrdinalIgnoreCase))return true;
        foreach(var group in groups)
        {
            // WindowsPrincipal resolves the configured Windows group/SID.
            // A failed name resolution is never an allow.
            try{if(user.IsInRole(group))return true;}
            catch(SystemException){ }
        }
        return false;
    }
    public PortfolioRole Resolve(ClaimsPrincipal user,bool developmentLoopback=false)
    {
        if(developmentLoopback&&user.Identity?.IsAuthenticated!=true)return PortfolioRole.Manager;
        if(Member(user,managers,managerGroups))return PortfolioRole.Manager;
        if(Member(user,readers,readerGroups))return PortfolioRole.Reader;
        return PortfolioRole.None;
    }
    public static bool Allows(PortfolioRole role,PathString path,string method)
    {
        if(role==PortfolioRole.Manager)return true;
        if(role!=PortfolioRole.Reader||!(HttpMethods.IsGet(method)||HttpMethods.IsHead(method)))return false;
        // Reader has a summary-only UI; never receives snapshots, backup
        // content, asset bytes, editor source or any mutation endpoint.
        return path=="/"||path=="/api/v1/session"||path=="/api/v1/projects";
    }

    public const string ReaderHtml="""
<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NSP Portfolio — مشاهده فهرست</title>
<style>body{font-family:Tahoma,Arial,sans-serif;max-width:950px;margin:3rem auto;padding:0 1rem;color:#203446;background:#f4f7f9}section{background:white;border:1px solid #d5dfe6;padding:1.5rem;border-radius:12px}table{width:100%;border-collapse:collapse}th,td{text-align:right;border-bottom:1px solid #ddd;padding:.7rem}small{color:#60717d}</style>
<section><h1>NSP Portfolio — فهرست پروژه‌ها</h1><p>سطح دسترسی: مشاهده‌گر فهرست. امکان ویرایش یا دریافت فایل پروژه و تصاویر وجود ندارد.</p>
<p id="status" role="status">در حال دریافت فهرست…</p><table><thead><tr><th>پروژه</th><th>پورتفولیو</th><th>صفحه</th></tr></thead><tbody id="projects"></tbody></table></section>
<script>
(async()=>{const status=document.getElementById('status'),body=document.getElementById('projects');
try{const r=await fetch('./api/v1/projects',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);
const rows=await r.json();if(!Array.isArray(rows))throw Error('invalid list');
for(const row of rows){const tr=document.createElement('tr');for(const v of [row.name,row.portfolios,row.pages]){const td=document.createElement('td');td.textContent=String(v??'');tr.append(td)}body.append(tr)}
status.textContent=rows.length+' پروژه';}catch(e){status.textContent='فهرست پروژه‌ها در دسترس نیست.'}})();
</script></html>
""";
}
