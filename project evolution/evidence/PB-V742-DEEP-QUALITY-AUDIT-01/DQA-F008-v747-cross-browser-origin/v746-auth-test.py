import os,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
assert origin=='http://127.0.0.1:19260' and os.environ['Portfolio__AllowAnonymousLoopback']=='false' and (Path(os.environ['HOME']).parent/'.pb-disposable').read_text()=='PB-I18N-FULL-RECOVERY-01'
source=(base/'repo/server/LocalPortfolioAccounts.cs').read_text();seed=re.search(r'hasher.HashPassword\("([A-Za-z]+)","([0-9]+)"\)',source);assert seed
fixture_name,fixture_password=seed.groups()
results=[]
with sync_playwright() as pw:
 for name in ['firefox','webkit','chromium']:
  kw={'headless':True,'timeout':30000}
  if name=='chromium':kw.update(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
  b=getattr(pw,name).launch(**kw);p=b.new_page(viewport={'width':1366,'height':768})
  p.goto(origin+'/');expect(p).to_have_url(origin+'/login');expect(p.get_by_role('button',name='Sign in',exact=True)).to_be_visible(timeout=20000)
  p.get_by_role('textbox',name=re.compile('Username$')).fill(fixture_name);p.locator('input[autocomplete=current-password]:visible').fill(fixture_password)
  with p.expect_response(lambda r:r.url==origin+'/api/v1/auth/login') as result:p.get_by_role('button',name='Sign in',exact=True).press('Enter')
  r=result.value;h=r.request.all_headers();rec={'browser':name,'version':b.version,'status':r.status,'origin':h.get('origin'),'fetchSite':h.get('sec-fetch-site'),'referrer':h.get('referer'),'writeMarker':h.get('x-nsp-write'),'body':r.text()[:150] if r.status>=400 else None}
  # No screenshot until disposable input is cleared or navigation occurs.
  if r.ok:expect(p).to_have_url(origin+'/')
  else:expect(p.locator('input[autocomplete=current-password]:visible')).to_have_value('')
  p.screenshot(path=str(out/f'{name}-login-result.png'));results.append(rec);print(rec,flush=True);(out/'auth-origin-proof.json').write_text(json.dumps(results,indent=2)+'\n');b.close()
