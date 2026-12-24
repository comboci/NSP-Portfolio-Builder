import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19314' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V780',exact=True).first).to_be_visible(timeout=30000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()

 errors=[];natives=[];records=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.type),d.dismiss()))
 p.locator('.pb-project-link').first.click()
 expect(p.get_by_role('button',name='Open',exact=True).first).to_be_visible()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 if not p.locator('.v223-pf-open:visible').count():p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Creator',exact=True).first.click()
 modal=p.get_by_role('dialog').last;expect(modal).to_be_visible()
 field=modal.get_by_role('textbox');field.fill('کاربر محلی')
 modal.get_by_role('button',name='Confirm',exact=True).click()
 expect(modal).not_to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for()
 if not p.locator('.v223-pf-open:visible').count():p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 if not p.locator('.v223-pf-open:visible').count():p.locator('.pb-project-link').first.click()
 button=p.locator('.v223-pf-open:visible').first
 if button.get_attribute('aria-expanded')!='true':button.click()
 p.locator('.v225-page-grid:visible').wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  pages=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages']
  print('SQL PAGE PROVENANCE',[(x.get('createdByKind'),x.get('createdBy')) for x in pages],flush=True)
  assert sorted(x.get('createdByKind','') for x in pages)==['custom','local-default']
 for lang in ['en','fa','en']:
  if p.locator('[data-pb-runtime-host]').get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L')
  expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('lang',lang)
  actual=p.locator('.v225-page-grid:visible [data-pb-page-creator]').evaluate_all("els=>els.map(e=>({kind:e.dataset.pbPageCreator,text:e.innerText}))")
  dates=p.locator('.v225-page-grid:visible [data-pb-page-created-date]').evaluate_all("els=>els.map(e=>({ms:e.dataset.pbPageCreatedDate,text:e.innerText}))")
  print('METADATA',lang,actual,dates,flush=True)
  assert actual==[{'kind':'local-default','text':'Local user' if lang=='en' else 'کاربر محلی'},{'kind':'data','text':'کاربر محلی'}],actual
  assert len(dates)==2 and all(re.search(r'[0-9]' if lang=='en' else r'[\u06f0-\u06f9]',x['text']) for x in dates)
  tables=p.locator('.pb-content table:visible').evaluate_all("""els=>els.map(e=>({dir:getComputedStyle(e).direction,cls:e.className,headers:[...e.querySelectorAll(':scope > thead th')].map(t=>({label:t.innerText,x:t.getBoundingClientRect().x,align:getComputedStyle(t).textAlign})),rows:[...e.querySelectorAll('tbody tr')].map(t=>t.innerText.slice(0,150))}))""")
  assert len(tables)>=2 and dbhash()==frozen
  for t in tables:
   assert t['dir']==('rtl' if lang=='fa' else 'ltr'),t
   xs=[h['x'] for h in t['headers']]
   assert xs==sorted(xs,reverse=lang=='fa'),t
  assert all(h['align']=='start' for t in tables if t['cls']=='v225-page-grid' for h in t['headers'])
  records.append({'lang':lang,'tables':tables,'creator':actual,'dates':dates,'sqliteExact':True})
  print('TABLES',lang,tables,flush=True);p.screenshot(path=str(out/f'project-tables-{lang}.png'))
 assert not errors and not natives
 (out/'project-tables-proof.json').write_text(json.dumps({'version':'V780','records':records,'pageErrors':errors,'nativeDialogs':natives,'sqliteExact':True},ensure_ascii=False,indent=2)+'\n')
 print('PASS PROJECT TABLES',flush=True);b.close()
