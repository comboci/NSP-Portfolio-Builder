namespace NSP.Portfolio.Server;

// V354 corrects the V353 UI overlay for the large, immutable V352 designer template.
// Fail closed when source anchors drift; do not mutate saved projects or data contracts.
internal static class UiV354
{
    private const string ComponentsView = """
function componentsPage(){
 const entries=components().filter(d=>!d.nspBase);
 return '<section class="panel v353-components-library"><h2>کامپوننت‌های من ('+entries.length+')</h2>'+
  '<p class="muted">برای ساخت کامپوننت جدید، آبجکت‌های صفحه را انتخاب کنید و از منوی انتخاب «تبدیل انتخاب به کامپوننت» استفاده کنید. برای درج کامپوننت ذخیره‌شده روی نام آن کلیک کنید.</p>'+
  (entries.length?'<div class="v227-component-grid">'+entries.map(c=>
   '<div class="v227-component-item"><button type="button" class="v227-component-button" data-v137-action="insert-component" data-v137-id="'+html(c.id)+'" title="درج کامپوننت در صفحه">'+
   '<span class="v227-component-icon" aria-hidden="true">▣</span><span>'+html(c.name)+' · v'+(c.geRevision||1)+'</span></button>'+
   '<div class="v227-component-actions"><button type="button" data-v137-action="edit-component" data-v137-id="'+html(c.id)+'">ویرایش</button>'+
   '<button type="button" data-v137-action="component-dependencies" data-v137-id="'+html(c.id)+'">وابستگی</button>'+
   '<button type="button" data-v137-action="delete-component" data-v137-id="'+html(c.id)+'">حذف</button></div></div>'
  ).join('')+'</div>':'<p class="muted">کامپوننتی ساخته نشده است.</p>')+'</section>';
}
""";

    private const string ComponentsRoute = """
  if(tab==='v353components'){
   const view=tab;tab='dashboard';const result=beforeRender.apply(this,arguments);tab=view;
   document.getElementById('app').innerHTML=componentsPage();
   document.querySelectorAll('#nav .nav-subitem').forEach(b=>b.classList.toggle('active',(b.getAttribute('onclick')||'').includes("go('"+view+"')")));
   document.querySelector('#nav>button.active')?.classList.remove('active');
   return result;
  }
""";

    internal static string Apply(string html)
    {
        // Keep component data and handlers; only move presentation from Toolbox to Operations.
        html=ReplaceOnce(html,"\n dashboard=function(){","\n"+ComponentsView+"\n dashboard=function(){");
        html=ReplaceOnce(html,
            "const beforeRender=render;render=function(){\n  if(tab==='v137library'){",
            "const beforeRender=render;render=function(){\n"+ComponentsRoute+"\n  if(tab==='v137library'){");
        html=ReplaceOnce(html,"  if(tab==='visual'){\n   toolbox();","  if(tab==='visual'){");
        html=ReplaceOnce(html,
            "case 'insert-component':V.editor?.insertCustom?.(components().find(c=>c.id===id));break;",
            "case 'insert-component':if(tab==='v353components')go('visual');V.editor?.insertCustom?.(components().find(c=>c.id===id));break;");
        html=ReplaceOnce(html,
            "case 'edit-component':await editComponent(id);break;",
            "case 'edit-component':if(tab==='v353components')go('visual');await editComponent(id);break;");
        // Patch the final navigation declaration (v222), not the earlier v220 menu overwritten by it.
        html=ReplaceOnce(html,
            "['عملیات',[['image-library','کتابخانه تصاویر'],['v93styles','کتابخانه استایل مرکزی'],\n     ['library','کتابخانه تحقیق Work'],['settings','تنظیمات و داده‌ها']]]",
            "['عملیات',[['image-library','کتابخانه تصاویر'],['v93styles','کتابخانه استایل مرکزی'],\n     ['v353components','کامپوننت‌های من'],['library','کتابخانه تحقیق Work'],['settings','تنظیمات و داده‌ها']]]");

        // Match NSP rows to General toolbox spacing, color, icon size and hover state.
        html=ReplaceOnce(html,
            ".nsp-group [data-nsp-builtins]>.btn{display:flex;align-items:center;justify-content:flex-start;gap:8px;\n width:100%;min-height:33px;margin:0;padding:5px 8px;text-align:start;direction:rtl;white-space:normal}",
            ".nsp-group [data-nsp-builtins]>.btn{display:flex;align-items:center;justify-content:flex-start;gap:9px;\n width:100%;min-height:38px;margin:0;padding:6px 9px;text-align:start;direction:rtl;white-space:normal;\n border:1px solid #c0d6e1;border-radius:6px;background:#eef7fc;color:#254e65}\n.nsp-group [data-nsp-builtins]>.btn:hover:not(:disabled){background:#dceef8;border-color:#85b4ce}\n.nsp-group [data-nsp-builtins]>.btn:focus-visible{outline:2px solid #087b80;outline-offset:1px}");
        html=ReplaceOnce(html,
            ".nsp-group [data-nsp-builtins]>.btn svg{width:16px;height:16px;flex:none}",
            ".nsp-group [data-nsp-builtins]>.btn svg{width:19px;height:19px;flex:none}");
        html=ReplaceOnce(html,
            ".v227-component-actions button:last-child{color:#9a4a61}",
            ".v227-component-actions button:last-child{color:#9a4a61}\n.v353-components-library .v227-component-grid{grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}\n.v353-components-library .v227-component-item{padding:10px}\n.v353-components-library .v227-component-button{cursor:pointer}\n.v353-components-library .v227-component-actions button{font-size:12px;padding:4px 6px}");

        // The server-served HTML uses the release identity; the checked-in V352 template remains
        // byte-for-byte identical until its separate authoring/sync pipeline is run.
        html=ReplaceOnce(html,"<title>NSP Portfolio Builder — Version 352</title>",
            "<title>NSP Portfolio Builder — Version "+PortfolioRelease.BrowserVersion+"</title>");
        html=ReplaceOnce(html,"<meta name=\"application-version\" content=\"352\">",
            "<meta name=\"application-version\" content=\""+PortfolioRelease.BrowserVersion+"\">");
        html=ReplaceOnce(html,"id=\"nsp-app-version\">Version 352",
            "id=\"nsp-app-version\">Version "+PortfolioRelease.BrowserVersion);
        return html;
    }

    private static string ReplaceOnce(string source,string oldValue,string replacement)
    {
        var index=source.IndexOf(oldValue,StringComparison.Ordinal);
        if(index<0||source.IndexOf(oldValue,index+oldValue.Length,StringComparison.Ordinal)>=0)
            throw new InvalidOperationException("V354 UI source anchor missing or ambiguous: "+oldValue[..Math.Min(100,oldValue.Length)]);
        return source[..index]+replacement+source[(index+oldValue.Length)..];
    }
}
