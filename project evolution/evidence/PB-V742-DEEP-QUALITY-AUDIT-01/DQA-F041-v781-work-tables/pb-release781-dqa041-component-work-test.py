import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19034' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
fixture=json.loads((base/'repo/project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json').read_text())['office']['projects']
eligible=sorted([r for r in fixture if r['useInPortfolio'] and not r['isArchived'] and not r['isPartyOnly'] and not r['mergedIntoProjectId']],key=lambda r:r['id'])
def cat():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
def registry():return cat().get('globalQueries',[])
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[];records=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.type),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V781',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()

 frozen=dbhash();observations=[];external=[]
 p.on('request',lambda req:external.append(req.url) if req.url.startswith('http') and not req.url.startswith(origin+'/') else None)
 def tables(label,target,keep=None):
  for lang in ['en','fa','en']:
   if p.locator('[data-pb-runtime-host]').get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L')
   expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('lang',lang)
   if keep:keep()
   expect(target.first).to_be_visible()
   vals=target.evaluate_all("""els=>els.map(e=>({dir:getComputedStyle(e).direction,cls:e.className,headers:[...e.querySelectorAll(':scope > thead th')].map(t=>({label:t.innerText,x:t.getBoundingClientRect().x,align:getComputedStyle(t).textAlign})),count:e.querySelectorAll(':scope > tbody tr').length,rows:[...e.querySelectorAll(':scope > tbody tr')].slice(0,2).map(t=>t.innerText.slice(0,200))}))""")
   print(label,lang,vals,flush=True);assert vals and dbhash()==frozen
   for t in vals:
    assert t['dir']==('rtl' if lang=='fa' else 'ltr')
    xs=[h['x'] for h in t['headers']];assert xs==sorted(xs,reverse=lang=='fa')
    assert all(h['align']=='start' for h in t['headers'])
    if label=='download-dialog' and t['headers']:assert t['headers'][-1]['label']==('اقدام / تلاش مجدد' if lang=='fa' else 'Action / Retry')
   observations.append({'route':label,'lang':lang,'tables':vals,'sqliteExact':True})
   p.screenshot(path=str(out/(label+'-'+lang+'.png')))
   (out/'component-work-proof.json').write_text(json.dumps({'version':'V781','records':observations,'pageErrors':errors,'nativeDialogs':natives,'externalRequests':external},ensure_ascii=False,indent=2)+'\n')
 root.locator('[data-menu-id$="-nsp-component-editor"]:visible').first.click()
 tables('component',p.locator('.nsp-def-grid:visible'))
 root.locator('[data-menu-id$="-library"]:not([data-menu-id$="-image-library"]):visible').first.click()
 expect(p.locator('.work-research:visible')).to_be_visible()
 p.get_by_role('button',name='Check links and download PDFs in bulk',exact=True).click()
 dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 tables('download-dialog',dlg.locator('table:visible'))
 dlg.get_by_role('button',name='Close',exact=True).last.click();expect(dlg).not_to_be_visible()
 p.locator('.work-tabs button:visible').nth(2).click()
 search=p.locator('.work-feature-tree-panel input[type=search]:visible');expect(search).to_be_visible();search.fill('Illustrated HVAC runtime reduction ranges')
 feature=p.locator('button[data-feature-id="CAT001_HONEYWELL_INNCOM_HOSPITALITY_IOT:I020"]:visible')
 expect(feature).to_be_visible(timeout=20000);feature.click()
 tables('feature-quantitative',p.locator('.work-feature-quant table:visible'))
 assert not errors and not natives and not external and dbhash()==frozen
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 print('PASS COMPONENT AND WORK TABLES',flush=True);b.close()
