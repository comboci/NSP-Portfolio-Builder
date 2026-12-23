
(function(){
'use strict';
const oldExport=window.download;
window.v30ExportPortfolio=function(id){
  const chosen=state.portfolios.find(p=>p.id===(id||state.activePortfolioId));
  if(!chosen){alert('پورتفولیو پیدا نشد.');return;}
  // All legacy v28/v29 entry points delegate to the same scoped envelope.
  return v111ExportPortfolio(state.activeWorkspaceId,chosen.id);
};
window.v30PrintPortfolio=async function(id){
 const chosen=state.portfolios.find(p=>p.id===(id||state.activePortfolioId));
 if(!chosen?.pages.length){alert('پورتفولیوی قابل چاپ پیدا نشد.');return false;}
 if(window.V13.printPending||window.V13.printCheckPending||document.getElementById('v37-print-snapshot'))return false;
 const V=window.V13,owner=state,workspaceId=state.activeWorkspaceId,active=state.activePortfolioId;
 const target=V.beginPrintRoute(chosen);if(!target)return false;
 let entered=false;
 try{
  entered=await go('preview')!==false&&tab==='preview'&&owner===state&&workspaceId===state.activeWorkspaceId&&active===state.activePortfolioId;
 }finally{entered=V.endPrintRoute(target,entered);}
 if(!entered||V.printPending||V.printCheckPending||document.getElementById('v37-print-snapshot'))return false;
 const context=V.captureRoutePrintContext();
 if(context?.scope!==chosen)return false;
 const source=context.scope;
 if(!V.printContextCurrent(context)){alert('ذخیرهٔ پروژه هنوز تأیید نشده است.');return false;}
 const pages=v13Copy(source.pages),snapshot=V.createPrintSnapshot(pages,undefined,context);
 if(!snapshot)return false;
 return printAll(snapshot,pages,{stillCurrent:()=>owner===state&&tab==='preview'&&V.captureRoutePrintContext()?.scope===source});
};
})();
