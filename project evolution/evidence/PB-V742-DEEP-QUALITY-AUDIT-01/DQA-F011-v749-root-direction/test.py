import json,os,sqlite3,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert db.is_relative_to(Path(os.environ['HOME']).parent.resolve()) and origin=='http://127.0.0.1:19084'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 # Observe insertion synchronously through transparent native append wrapper, no app state mutations.
 c.add_init_script("""(()=>{window.__qaRootTrace=[];const append=ShadowRoot.prototype.append;ShadowRoot.prototype.append=function(...args){for(const n of args){if(n instanceof HTMLElement&&n.hasAttribute('data-pb-runtime-host'))window.__qaRootTrace.push({event:'body-before-attach',dir:n.dir,lang:n.lang,portalDir:n.querySelector('.pb-portals')?.dir,portalLang:n.querySelector('.pb-portals')?.lang,htmlDir:document.documentElement.dir,htmlLang:document.documentElement.lang});}return append.apply(this,args)}})()""")
 p=c.new_page();errors=[];natives=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.type),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V749',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for()
 baseline=dbhash();records=[]
 def take(label):
  r=p.evaluate("""()=>{const h=document.getElementById('portfolio-root'),s=h.shadowRoot,b=s.querySelector('[data-pb-runtime-host]'),port=b.querySelector('.pb-portals');const d=n=>({dir:n.dir,lang:n.lang,computed:getComputedStyle(n).direction});return {html:d(document.documentElement),host:d(h),body:d(b),portal:d(port),initial:window.__qaRootTrace,app:d(b.querySelector('.pb-app'))}}""")
  assert dbhash()==baseline
  r['label']=label;records.append(r);p.screenshot(path=str(out/f'{label}.png'))
 take('first-en');p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');take('live-fa')
 p.reload();expect(p.get_by_text('V749',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();take('reload-fa')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');take('live-en')
 assert not errors and not natives
 (out/'direction-proof.json').write_text(json.dumps({'version':'V749','browser':b.version,'records':records,'pageErrors':errors,'nativeDialogs':natives,'sqliteExact':True},ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(records,ensure_ascii=False),flush=True);b.close()
