'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'portfolio-editor.html.in'),'utf8');
const start=source.indexOf(' // MIG-010: native session history');
const end=source.indexOf('\n\n render();\n})();\n</script>',start);
assert.ok(start>=0&&end>start);
const code=source.slice(start,end);
function setup(initial='http://localhost:8080/PortfolioBuilder/',entry=null){
 let url=new URL(initial),index=0,sequence=0,draws=0,blocked=false,draft=null,openedPage=null;
 const historyEntries=[{url:url.href,state:entry}],listeners={},storage=new Map();
 const location={get href(){return url.href},get pathname(){return url.pathname},get search(){return url.search},get hash(){return url.hash}};
 const history={
  get state(){return historyEntries[index].state},get length(){return historyEntries.length},
  replaceState(s,_,u){url=new URL(u,url);historyEntries[index]={url:url.href,state:structuredClone(s)};},
  pushState(s,_,u){url=new URL(u,url);historyEntries.splice(index+1);historyEntries.push({url:url.href,state:structuredClone(s)});index++;},
  go(n){const to=index+n;if(to<0||to>=historyEntries.length)return;index=to;url=new URL(historyEntries[index].url);pending.push(()=>listeners.popstate({state:history.state}));}
 };
 const pending=[],window={addEventListener:(name,fn)=>{listeners[name]=fn;}};
 const p1={id:'p1'},p2={id:'p2'},pf={id:'pf',pages:[p1,p2]},p3={id:'p3'},pf2={id:'pf2',pages:[p3]};
 const project={id:'w1',data:{portfolios:[pf,pf2]}};
 const state={activeWorkspaceId:'w1',activePortfolioId:'pf',pages:pf.pages};
 const V={editor:{currentPage:()=>openedPage?{pageId:openedPage}:null,catalogDraft:()=>draft,
  catalogDefinitionId:()=>null,openCatalogDraft(p){draft=p;openedPage=null;ctx.tab='visual';ctx.render();},
  closeCatalogDraft(){draft=null;}}};
 const main={scrollTop:0};
 const ctx={window,V,state,history,location,sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  uid:()=>String(++sequence),tab:'dashboard',filter:'all',searchQuery:'',expandedGroups:new Set(),navExpanded:{},
  treeInitialized:false,initTree(){},menuGroups:[['menu',[['settings'],['nsp-component-editor']]]],templates:()=>[{id:'t1'}],group:()=>true,
  document:{querySelector:()=>main},console,render:()=>{draws++;},
  go:async name=>{if(blocked)return false;openedPage=null;draft=null;ctx.tab=name;ctx.render();return true;},
  visualOpenPage:async id=>{openedPage=id;ctx.tab='visual';ctx.render();return true;},
  openTemplate:id=>V.editor.openCatalogDraft({id}),
  v76ListProjects:()=>[project],v76SwitchProject:async()=>false,
  v8SelectPortfolio:async id=>{const chosen=project.data.portfolios.find(p=>p.id===id);if(!chosen)return false;state.activePortfolioId=id;state.pages=chosen.pages;return true;}};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {ctx,history,location,main,storage,ready:()=>window.v215RestoreView(),
  tab:()=>ctx.tab,page:()=>openedPage,block:v=>{blocked=v;},draws:()=>draws,
  async move(n){history.go(n);while(pending.length)await pending.shift()();},
  hide:()=>listeners.pagehide()};
}
test('clean same URL, separate entries, Back/Forward and reload entry precedence',async()=>{
 const h=setup();await h.ready();const clean=h.location.href;
 await h.ctx.go('v76projects');await h.ctx.go('settings');
 assert.equal(h.history.length,3);assert.equal(h.location.href,clean);
 for(let i=0;i<20;i++)h.ctx.render();h.hide();assert.equal(h.history.length,3);
 await h.move(-1);assert.equal(h.tab(),'v76projects');assert.equal(h.location.href,clean);
 await h.move(-1);assert.equal(h.tab(),'dashboard');
 await h.move(1);assert.equal(h.tab(),'v76projects');await h.move(1);assert.equal(h.tab(),'settings');
 const restored=setup(clean,h.history.state);await restored.ready();assert.equal(restored.tab(),'settings');
});
test('exact page traversal, existing leave guard and cancel position',async()=>{
 const h=setup();await h.ready();await h.ctx.go('v76projects');
 await h.ctx.visualOpenPage('p1');await h.ctx.visualOpenPage('p2');
 h.block(true);await h.move(-1);assert.equal(h.page(),'p2');assert.equal(h.history.state.__nspPortfolioBuilderRoute.pageId,'p2');
 h.block(false);await h.move(-1);assert.equal(h.page(),'p1');
 await h.move(1);assert.equal(h.page(),'p2');
 await h.move(-2);assert.equal(h.tab(),'v76projects');assert.equal(h.page(),null);
 assert.equal(h.history.length,4);
});
test('cross-portfolio restoration and deleted page fallback',async()=>{
 const h=setup();await h.ready();await h.ctx.visualOpenPage('p1');
 await h.ctx.go('v76projects');await h.ctx.v8SelectPortfolio('pf2');await h.ctx.visualOpenPage('p3');
 await h.move(-2);assert.equal(h.page(),'p1');assert.equal(h.ctx.state.activePortfolioId,'pf');
 h.ctx.state.pages.splice(0,1);await h.move(1);await h.move(-1);assert.equal(h.tab(),'v76projects');
});
test('old fragment migrates once; invalid target does not open another page',async()=>{
 const legacy={v:216,tab:'visual',filter:'all',workspaceId:'w1',portfolioId:'pf',pageId:'p2'};
 const u='http://localhost:8080/PortfolioBuilder/?lang=fa#nsp-pb-view='+encodeURIComponent(JSON.stringify(legacy));
 const h=setup(u);await h.ready();assert.equal(h.page(),'p2');assert.equal(h.location.href,'http://localhost:8080/PortfolioBuilder/?lang=fa');assert.equal(h.history.length,1);
 const stale=setup(u.replace(encodeURIComponent(JSON.stringify(legacy)),encodeURIComponent(JSON.stringify({...legacy,pageId:'gone'}))));
 await stale.ready();assert.equal(stale.tab(),'v76projects');assert.equal(stale.page(),null);
 const other=setup('http://localhost:8080/PortfolioBuilder/#other');await other.ready();assert.equal(other.location.hash,'#other');
});
