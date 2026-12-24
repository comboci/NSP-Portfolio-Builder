import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'];db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19328' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()

archive=out/'locked-fixture.json'
source=json.loads(archive.read_text())
marker='QA-ZIP-NEW متن جدید'
source_page=source['project']['data']['portfolios'][0]['pages'][0]
source_objects=source_page['visualObjects']
assert any(o.get('text')==marker for o in source_objects)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(15000);errors=[];natives=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.message),d.dismiss()))
 p.on('console',lambda m:print('CONSOLE',m.type,m.text[:500],flush=True) if m.type in ('error','warning') else None);p.on('response',lambda r:print('HTTP',r.status,r.url,flush=True) if '/api/' in r.url else None);p.goto(origin+'/');expect(p.get_by_text('V776',exact=True).first).to_be_visible(timeout=30000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 for _ in range(root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible').count()):
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 frozen=digest()
 op=p.get_by_role('button',name='Open a JSON or ZIP project file',exact=True)
 expect(op).to_be_visible()
 with p.expect_file_chooser() as fc:op.click()
 fc.value.set_files(archive)
 p.wait_for_timeout(500)
 print('AFTER IMPORT',p.locator('[data-pb-runtime-host]').evaluate('(e)=>e.shadowRoot?.innerText || e.shadowRoot?.textContent || e.innerText')[:3500],flush=True)
 p.screenshot(path=str(out/'after-response.png'))
 deadline=time.monotonic()+30
 def workspace():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def find_page():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   for row in q.execute('SELECT PagePayload FROM PB_Page where PagePayload is not null'):
    pg=json.loads(row[0])
    if any(o.get('text')==marker for o in pg.get('visualObjects',[])):return pg
   w=workspace()
   return next((pg for v in [w]+[q['data'] for q in w.get('projectWorkspaces',[]) if q.get('data')] for f in v.get('portfolios',[]) for pg in f.get('pages',[]) if any(o.get('text')==marker for o in pg.get('visualObjects',[]))),None)
 found=None
 while time.monotonic()<deadline:
  found=find_page()
  if found:break
  dlg=p.locator('[role=dialog]:visible').last
  if dlg.count() and dlg.is_visible():
   print('DIALOG',dlg.inner_text()[:1000],flush=True)
   if dlg.get_by_role('button',name='Confirm',exact=True).count() and dlg.get_by_role('button',name='Confirm',exact=True).is_visible():
    # The only data in this isolated target is its empty synthetic default project.
    dlg.get_by_role('button',name='Confirm',exact=True).click()
   elif dlg.get_by_role('textbox').count():
    dlg.get_by_role('textbox').first.fill('QA New ZIP imported')
    btn=dlg.get_by_role('button',name=re.compile('Import|Confirm|Save',re.I)).last
    if btn.is_visible():btn.click()
  p.wait_for_timeout(120)
 if not found:
  p.screenshot(path=str(out/'import-failure.png')); print('BODY',p.locator('body').inner_text()[:4000], 'ERRORS',errors,'NATIVES',natives,flush=True)
 assert found, 'Imported marker not found'
 assert any(o.get('text')==marker for o in found['visualObjects'])

 assert found['contentLocked'] is True
 print('LOCKED FIXTURE IMPORTED',found['id'],flush=True)
 p.locator('[data-pb-storage-state=saved]').wait_for();p.reload();expect(p.get_by_text('V776',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for()
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 for _ in range(root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible').count()):
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').press('Enter')
 main=p.locator('main.pb-content')
 project=main.get_by_text('QA Locked Toolbox synthetic',exact=True).first
 expect(project).to_be_visible(timeout=30000)
 row=project.locator('xpath=ancestor::tr[1]')
 if not row.count():row=main
 expand=row.get_by_role('button',name='Expand row',exact=True)
 if expand.count():expand.press('Enter')
 else:project.press('Enter')
 openbtn=main.get_by_role('button',name='Open',exact=True).first
 expect(openbtn).to_be_visible();openbtn.press('Enter')
 canvas=p.locator('[data-v13-canvas-host]:visible');expect(canvas).to_be_visible(timeout=15000)
 panel=p.locator('[data-v16-panel=toolbox]:visible')
 if not panel.is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 expect(panel).to_be_visible()
 pin=panel.locator('[data-v16-pin]:visible')
 if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
 records=[]
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('lang','fa')
  for de in panel.locator('details:not([open]):visible').all():de.locator('summary').click()
  buttons=panel.evaluate("""e=>[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length&&!b.closest('[hidden]')).map(b=>({text:b.innerText.trim(),disabled:b.disabled,type:b.dataset.v13Type,nspInsert:b.dataset.nspInsert,control:b.dataset.nspAddControl,title:b.title}))""")
  records.append({'locale':lang,'buttons':buttons})
  p.screenshot(path=str(out/f'locked-toolbox-{lang}.png'))
  print('LOCKED BUTTONS',lang,buttons,flush=True)
  assert find_page()==found
  digestBefore=digest()
  for sel in ['[data-nsp-insert="nsp-hotel-text"]','[data-nsp-insert="nsp-hotel-view"]','[data-nsp-insert="nsp-hotel-grid"]','[data-v13-action="add"][data-v13-type="ourWebsite"]','[data-v13-action="add"][data-v13-type="iranResume"]','[data-v13-action="add"][data-v13-type="worldResume"]']:
   tool=panel.locator(sel+':visible');expect(tool).to_be_disabled();expect(tool).to_have_attribute('draggable','false');expect(tool).to_have_attribute('aria-description','This page is locked.' if lang=='en' else 'صفحه قفل است.');box=tool.bounding_box();assert box;p.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
   assert find_page()==found and digest()==digestBefore,(lang,sel)
   records[-1].setdefault('disabledLockedActions',[]).append(sel)
  for kind in ['hotels','logo','systems']:expect(panel.locator(f'[data-nsp-add-control="{kind}"]:visible')).to_be_enabled()
  expect(panel.locator('[data-nsp-component-editor]:visible')).to_be_enabled()
  p.screenshot(path=str(out/f'locked-clicks-{lang}.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'locked-actions-proof.json').write_text(json.dumps({'version':'V776','page':found,'records':records,'pageExact':True,'errors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
 print('LOCKED TOOLBOX INVENTORY',flush=True)
 b.close()
