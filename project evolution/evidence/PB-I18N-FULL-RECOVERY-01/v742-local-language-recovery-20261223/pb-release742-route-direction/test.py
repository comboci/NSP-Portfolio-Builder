import os,json,sqlite3,hashlib,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19162' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(15000);errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V742',exact=True).first).to_be_visible(timeout=15000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 main=p.locator('main.pb-content')
 def expand():
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
 def routes():
  return root.locator('li.ant-menu-item[data-menu-id]:visible').evaluate_all("els=>els.map(x=>({id:x.getAttribute('data-menu-id'),label:x.innerText.trim()}))")
 expand();ids=routes();assert len(ids)>=10 and len(set(x['id'] for x in ids))==len(ids)
 print('ROUTES',ids,flush=True)
 frozen=dbhash();results=[]
 host=p.locator('[data-pb-runtime-host]')
 for locale in ('en','fa'):
  if locale=='fa':p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','rtl')
  expand();current=routes();assert [x['id'] for x in current]==[x['id'] for x in ids]
  for route in current:
   expand();node=root.locator('li.ant-menu-item[data-menu-id="'+route['id']+'"]:visible')
   expect(node).to_be_visible();node.click()
   expect(node).to_have_class(re.compile('ant-menu-item-selected'))
   expect(main).to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for()
   headings=main.locator('h1:visible,h2:visible,h3:visible').all_inner_texts()
   visible=main.inner_text();ax=main.aria_snapshot()
   directions=main.evaluate("e=>{const vis=x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden'&&!x.closest('[data-pb-original],[data-v13-canvas-host],.paper,.print-zone,[contenteditable=true]');return [...e.querySelectorAll('h1,h2,h3,h4,label,button,summary,input,textarea,select,th,[role=tab],[role=menuitem],.v206-library,.v222-explorer,.v93-style-library,.v353-components-library,.work-research,.v223-pf-tree,[data-nsp-component-editor],.pb-settings')].filter(vis).map(x=>({tag:x.tagName,cls:typeof x.className==='string'?x.className:'',text:(x.innerText||x.getAttribute('aria-label')||x.getAttribute('placeholder')||'').trim().slice(0,100),dir:getComputedStyle(x).direction,align:getComputedStyle(x).textAlign}))}")

   name=route['id'].split('-')[-1]
   file=f'{locale}-{len(results):02d}-{name}.png';p.screenshot(path=str(out/file))
   rec={'locale':locale,'route':route,'headings':headings,'visible':visible,'accessibility':ax,'directions':directions,'photo':file,'pageErrorCount':len(errors),'dbHash':dbhash()}
   results.append(rec);print(locale,route['label'],headings[:3],flush=True)
 assert not errors and not natives
 assert dbhash()==frozen, 'Route scan changed SQLite'
 proof={'task':'I18N-FR-037/038/160','scope':'Current candidate actual route inventory and visible/AX scan of accessible menu routes in two locales, no mutations. No claim of full form/operation coverage or untranslated-text absence.','sourceExact':True,'sqliteExact':True,'browser':b.version,'routes':results,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'route-scan-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print('ROUTE SCAN COMPLETE',len(results),flush=True);b.close()
