import os,json,sqlite3,hashlib,time,statistics,platform
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']); out=Path(__file__).parent; origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18868' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def hashdb():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:return hashlib.sha256('\n'.join(conn.iterdump()).encode()).hexdigest()
records=[];baseline=None;errors=[];natives=[]
with sync_playwright() as pw:
 for i in range(5):
  t=time.perf_counter()
  b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
  launch_ms=(time.perf_counter()-t)*1000
  c=b.new_context(viewport={'width':1366,'height':768});p=c.new_page();p.set_default_timeout(30000)
  p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.message),d.dismiss()))
  for phase in ['fresh-browser-context','warm-reload']:
   t=time.perf_counter()
   p.goto(origin+'/',wait_until='domcontentloaded') if phase=='fresh-browser-context' else p.reload(wait_until='domcontentloaded')
   expect(p.get_by_text('V771',exact=True).first).to_be_visible()
   expect(p.locator('.pb-sidebar ul.ant-menu-root:visible')).to_be_visible()
   p.locator('[data-pb-storage-state=saved]').wait_for()
   ms=(time.perf_counter()-t)*1000
   nav=p.evaluate("()=>{const n=performance.getEntriesByType('navigation')[0];return n?{type:n.type,domContentLoaded:n.domContentLoadedEventEnd,responseEnd:n.responseEnd,transferSize:n.transferSize}:null}")
   now=hashdb()
   if baseline is None:baseline=now
   assert now==baseline
   records.append({'trial':i+1,'phase':phase,'browserLaunchMs':round(launch_ms,3) if phase=='fresh-browser-context' else None,'readyMs':round(ms,3),'navigation':nav,'sqliteExact':True})
   if i==0:p.screenshot(path=str(out/f'{phase}.png'))
  c.close();b.close()
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:assert conn.execute('PRAGMA integrity_check').fetchone()==('ok',)
stats={}
for phase in ['fresh-browser-context','warm-reload']:
 vals=[x['readyMs'] for x in records if x['phase']==phase]
 stats[phase]={'n':len(vals),'medianMs':statistics.median(vals),'minMs':min(vals),'maxMs':max(vals)}
q={'task':'DQA-181','version':'V771','scope':'Five fresh Chromium processes with new browser contexts and five paired warm reloads on one already-started isolated server. No OS cache flush; no production performance extrapolation. Ready means visible V771, menu, and SQLite saved indicator. Loopback network namespace only.','records':records,'summary':stats,'platform':platform.platform(),'browserVersion':b.version,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
(out/'startup-proof.json').write_text(json.dumps(q,ensure_ascii=False,indent=2)+'\n');print('STARTUP MEASURED',stats,flush=True)
