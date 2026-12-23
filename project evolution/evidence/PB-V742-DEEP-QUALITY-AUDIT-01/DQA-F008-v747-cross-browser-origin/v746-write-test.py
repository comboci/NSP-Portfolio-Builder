import os,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
assert origin=='http://127.0.0.1:19258'
results=[]
with sync_playwright() as pw:
 for name in ['firefox','webkit','chromium']:
  kw={'headless':True,'timeout':30000}
  if name=='chromium':kw.update(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
  b=getattr(pw,name).launch(**kw);ctx=b.new_context(viewport={'width':1366,'height':768})
  # No Playwright interception. Network namespace already has only loopback.
  p=ctx.new_page();rows=[];errs=[]
  def response(r):
   if r.url==origin+'/api/v1/workspace':
    req=r.request;h=req.all_headers();rows.append({'method':req.method,'status':r.status,'origin':h.get('origin'),'fetchSite':h.get('sec-fetch-site'),'referrer':h.get('referer'),'writeMarker':h.get('x-nsp-write'),'body':r.text()[:180] if r.status>=400 else None})
  p.on('response',response);p.on('pageerror',lambda e:errs.append(str(e)))
  p.goto(origin+'/');expect(p.get_by_text('V746',exact=True).first).to_be_visible(timeout=30000)
  p.locator('[data-pb-storage-state=saved],[data-pb-storage-state=failed]').first.wait_for(timeout=30000)
  rec={'browser':name,'version':b.version,'requests':rows,'errors':errs,'display':p.locator('[data-pb-storage-state]').inner_text()};results.append(rec);print(rec,flush=True)
  p.screenshot(path=str(out/f'{name}-startup.png'));(out/'origin-proof.json').write_text(json.dumps(results,indent=2)+'\n')
  b.close()
