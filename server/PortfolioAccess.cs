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
<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NSP Portfolio — Projects</title>
<style>body{font-family:Tahoma,Arial,sans-serif;max-width:950px;margin:3rem auto;padding:0 1rem;color:#203446;background:#f4f7f9}section{background:white;border:1px solid #d5dfe6;padding:1.5rem;border-radius:12px}table{width:100%;border-collapse:collapse;overflow-wrap:anywhere}th,td{text-align:start;border-bottom:1px solid #ddd;padding:.7rem}button{font:inherit;padding:.35rem .65rem}small{color:#60717d}html[dir=rtl] a[data-nsp-local-account]{right:auto!important;left:8px}</style>
</head><body><main><section><button type="button" id="language" lang="fa">فارسی</button>
<h1 id="heading">NSP Portfolio — Projects</h1><p id="access">Read-only access. You can view the project list, but cannot edit or download projects or images.</p>
<p id="status" role="status">Loading projects…</p><table><thead><tr><th id="project" scope="col">Project</th><th id="portfolio" scope="col">Portfolios</th><th id="page" scope="col">Pages</th></tr></thead><tbody id="projects"></tbody></table></section></main>
<script>
document.addEventListener('DOMContentLoaded',async()=>{
// Readers obtain only the summary endpoint; share the account locale key
// without loading manager resources or changing authorization.
const key='nsp-portfolio:ui-language',el=id=>document.getElementById(id);
const words={
 en:{heading:'NSP Portfolio — Projects',access:'Read-only access. You can view the project list, but cannot edit or download projects or images.',project:'Project',portfolio:'Portfolios',page:'Pages',loading:'Loading projects…',error:'The project list is unavailable.',account:'Account',count:n=>n+' '+(n===1?'project':'projects')},
 fa:{heading:'NSP Portfolio — فهرست پروژه‌ها',access:'سطح دسترسی: مشاهدهٔ فهرست. امکان ویرایش یا دریافت فایل پروژه و تصاویر وجود ندارد.',project:'پروژه',portfolio:'پورتفولیوها',page:'صفحه‌ها',loading:'در حال دریافت فهرست…',error:'فهرست پروژه‌ها در دسترس نیست.',account:'حساب کاربری',count:n=>new Intl.NumberFormat('fa-IR').format(n)+' پروژه'}
};
let lang='en',state='loading',count=0;
const countCells=[],numberFormat={en:new Intl.NumberFormat('en-US'),fa:new Intl.NumberFormat('fa-IR')};
function read(){try{return localStorage.getItem(key)==='fa'?'fa':'en';}catch{return 'en';}}
function render(){
 const lex=words[lang],next=lang==='en'?'fa':'en',switcher=el('language');
 document.documentElement.lang=lang;document.documentElement.dir=lang==='fa'?'rtl':'ltr';document.title=lex.heading;
 for(const id of ['heading','access','project','portfolio','page'])el(id).textContent=lex[id];
 el('status').textContent=state==='loaded'?lex.count(count):lex[state];
 for(const [cell,value] of countCells)cell.textContent=Number.isSafeInteger(value)&&value>=0?numberFormat[lang].format(value):String(value??'');
 const account=document.querySelector('a[data-nsp-local-account]');if(account)account.textContent=lex.account;
 switcher.lang=next;switcher.textContent=next==='fa'?'فارسی':'English';
}
lang=read();render();
el('language').addEventListener('click',()=>{lang=lang==='en'?'fa':'en';try{localStorage.setItem(key,lang);}catch{}render();});
window.addEventListener('storage',event=>{if(event.key===key||event.key===null){lang=read();render();}});
try{
 const r=await fetch('./api/v1/projects',{credentials:'same-origin',cache:'no-store'});
 if(!r.ok)throw Error('HTTP '+r.status);
 const rows=await r.json();if(!Array.isArray(rows))throw Error('invalid list');
 const body=el('projects');
 for(const row of rows){
  const tr=document.createElement('tr');
  for(const [i,value] of [row.name,row.portfolios,row.pages].entries()){
   const td=document.createElement('td');
   if(i===0){const name=document.createElement('bdi');name.textContent=String(value??'');td.append(name);}
   else countCells.push([td,value]);
   tr.append(td);
  }
  body.append(tr);
 }
 state='loaded';count=rows.length;
}catch{state='error';}
render();
});
</script></body></html>
""";
}
