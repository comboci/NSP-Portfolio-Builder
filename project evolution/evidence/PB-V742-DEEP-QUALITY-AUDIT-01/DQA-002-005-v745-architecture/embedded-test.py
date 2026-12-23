import os,json,sqlite3,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19246' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
HTML='''<!doctype html><html lang="en" dir="ltr"><head><style>body{margin:0}#fixture-host{height:840px;width:1340px;display:block}#outside{color:rgb(120,12,52)}</style></head>
<body><p id="outside">Outer host sentinel</p><div id="fixture-host"></div>
<script type="module">
import {mountPortfolio} from '/portfolio-ui/portfolio-module.js';
const session=await (await fetch('/api/v1/session',{credentials:'same-origin'})).json();
const container=document.getElementById('fixture-host');
const services={baseUrl:location.origin+'/',databaseProvider:'sqlite-mig006',session,permissions:{canWrite:()=>session.role==='manager'},standalone:false};
window.qa={mount:()=>mountPortfolio(container,services),container,session};window.qa.handle=window.qa.mount();
</script></body></html>'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':920})
 def route(r):
  if r.request.url==origin+'/dqa-host':r.fulfill(status=200,content_type='text/html',body=(out/'host-out/index.html').read_text())
  elif r.request.url.startswith(origin+'/dqa-host-assets/assets/'):
   file=out/'host-out/assets'/r.request.url.split('/')[-1];assert file.is_file() and file.parent==out/'host-out/assets';r.fulfill(status=200,content_type='text/javascript',body=file.read_bytes())
  elif r.request.url.startswith(origin+'/'):r.continue_()
  else:r.abort()
 c.route('**/*',route)
 p=c.new_page();p.set_default_timeout(12000);errors=[];p.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',str(e),flush=True)));p.on('console',lambda m:print('CONSOLE',m.type,m.text[:400],flush=True) if m.type=='error' else None);p.on('response',lambda r:print('HTTP',r.status,r.url,flush=True) if '/portfolio-ui/' in r.url or '/dqa-host' in r.url or '/api/v1/session' in r.url else None)
 # Actual standalone mount first (initial workspace creation if needed).
 p.goto(origin+'/');expect(p.get_by_text('V745',exact=True).first).to_be_visible(timeout=15000);p.locator('[data-pb-storage-state=saved]').wait_for()
 baseline=digest();p.screenshot(path=str(out/'standalone-root.png'))
 p.goto(origin+'/dqa-host');p.wait_for_timeout(500);print('HOST',p.locator('body').inner_text()[:400],flush=True);p.wait_for_function('window.qa?.handle != null');expect(p.locator('#fixture-host [data-pb-runtime-host]')).to_be_visible()
 p.locator('[data-pb-storage-state=saved]').wait_for();expect(p.get_by_text('V745',exact=True).first).to_be_visible()
 assert p.evaluate("window.qa.session.role")=='manager'
 def layout():
  return p.evaluate("""()=>{const r=window.qa.container.shadowRoot,h=r.querySelector('[data-pb-runtime-host]');return {hostDir:document.documentElement.dir,hostLang:document.documentElement.lang,outerColor:getComputedStyle(document.getElementById('outside')).color,innerDir:h?.dir,reactRoots:r.querySelectorAll('[data-pb-react-root]').length,legacyRoots:r.querySelectorAll('.pb-engine-source').length,portalRoots:r.querySelectorAll('.pb-portals').length}}""")
 first=layout();assert first['hostDir']=='ltr' and first['outerColor']=='rgb(120, 12, 52)' and first['reactRoots']==2 and first['legacyRoots']==1 and first['portalRoots']==1
 duplicate=p.evaluate("""()=>{try{window.qa.mount();return false}catch(e){return String(e).includes('already mounted')}}""");assert duplicate
 before=digest()
 # Public API, not direct engine: navigate actual React application and bridge.
 assert p.evaluate("window.qa.handle.navigate('v76projects')") is True
 expect(p.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 p.screenshot(path=str(out/'embedded-projects.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert layout()['hostDir']=='ltr' and layout()['innerDir']=='rtl' and layout()['outerColor']=='rgb(120, 12, 52)'
 p.screenshot(path=str(out/'embedded-fa.png'))
 assert digest()==before
 assert p.evaluate("window.qa.handle.unmount()") is True
 assert p.evaluate("window.qa.container.shadowRoot.childNodes.length")==0
 assert p.evaluate("window.qa.handle.navigate('v76projects')") is False
 assert p.evaluate("window.qa.handle.unmount()") is False
 p.evaluate("window.qa.handle=window.qa.mount()")
 p.locator('[data-pb-storage-state=saved]').wait_for();assert layout()['reactRoots']==2 and layout()['legacyRoots']==1 and layout()['portalRoots']==1
 assert digest()==before
 assert p.evaluate("window.qa.handle.unmount()") is True
 assert p.evaluate("window.qa.container.shadowRoot.childNodes.length")==0
 assert not errors,errors
 proof={'task':'DQA-004/DQA-003 embedded React entry','version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','actualEmbeddedModule':True,'actualSessionRole':'manager','duplicateMountRejected':True,'hostDirectionPreserved':True,'hostColorPreserved':True,'navigationActual':True,'localeSwitchActual':True,'unmountRemountActual':True,'staleHandleDisabled':True,'sqliteExactAfterMount':True,'rootCounts':first,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'dqa004-proof.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof),flush=True);b.close()
