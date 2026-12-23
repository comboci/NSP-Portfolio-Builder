import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18942' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V760',exact=True).first).to_be_visible(timeout=30000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 canvas=p.locator('[data-v13-canvas-host]');art=canvas.locator('article:visible').first
 pg=art.get_attribute('data-v13-page-id')
 def page():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pg,)).fetchone()
   assert row
   if row[0]:return json.loads(row[0])
   return next(x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pg)
 def snap(test):
  end=time.monotonic()+8
  while time.monotonic()<end:
   a=page()
   if test(a):return a
   time.sleep(.05)
  raise AssertionError(a)
 def dock(n):
  p.locator(f'[data-v16-tab={n}]:visible,[data-v16-edge={n}]:visible').first.click()
 add=p.get_by_role('button',name='Add page',exact=True).first
 add.press('Enter')
 thumbs=p.locator('.v85-page-item[data-v85-page]:visible')
 expect(thumbs).to_have_count(2)
 first,second=thumbs.evaluate_all('es=>es.map(e=>e.dataset.v85Page)')
 assert first==pg
 def activate(pid):
  thumbs.locator(f'xpath=self::*[@data-v85-page="{pid}"]').press('Enter')
  expect(p.locator('[data-v287-active=true]:visible').first).to_have_attribute('data-v287-page',pid)
 activate(first)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 def model(pid=None):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   if not pid:return w
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next(x for x in w['pages'] if x['id']==pid)
 def poll(fn):
  for i in range(120):
   r=fn()
   if r:return r
   p.wait_for_timeout(70)
  raise AssertionError('no expected persistence')
 def openNumber():
  tool=p.locator('button[data-number-tool]:visible')
  if not tool.count():dock('toolbox')
  tool.first.press('Enter')
  form=p.locator('[data-number-properties]:visible')
  expect(form).to_be_visible();return form
 # Two distinct named definitions assigned to different actual pages.
 natives=[];p.on('dialog',lambda a:(natives.append({'type':a.type,'message':a.message}),a.dismiss()))
 def create(name):
  form=openNumber();form.get_by_role('textbox',name='نام',exact=True).fill(name)
  form.get_by_role('button',name='ذخیره',exact=True).press('Enter')
  return poll(lambda:next((v for v in model().get('pageNumberControls',[]) if v['name']==name),None))
 A=create('QA شماره A');assert model(first)['pageNumberControlId']==A['id']
 activate(second);B=create('QA شماره B');assert model(second)['pageNumberControlId']==B['id'] and A['id']!=B['id']
 assert len(model()['pageNumberControls'])==2
 def mark(pid,item):
  return p.locator(f'[data-v13-canvas-host] article[data-v13-page-id="{pid}"] [data-v13-object-id="shared-page-number-{item["id"]}"]:visible')
 expect(mark(second,B)).to_be_visible()
 p.screenshot(path=str(out/'number-two-definitions.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 tray=p.locator('[data-nsp-tray]:visible')
 def edit(item):
  tray.locator('[data-nsp-page-number="'+item['id']+'"]:visible').press('Enter')
  form=p.locator('[data-number-properties]:visible');expect(form).to_be_visible();return form
 form=edit(B)
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();protected=model(first);other=model(second)
 form.get_by_role('button',name='Delete',exact=True).press('Enter')
 expect(form.get_by_role('status')).to_contain_text('Reassign these pages first')
 assert not natives and dbhash()==frozen and model(first)==protected and model(second)==other
 p.screenshot(path=str(out/'number-used-delete-blocked.png'))
 form.get_by_role('button',name='Cancel',exact=True).press('Enter')
 expect(form).not_to_be_visible()
 properties=p.locator('[data-v16-panel=properties]:visible')
 surface=p.locator(f'[data-v13-canvas-host] article[data-v13-page-id="{second}"] .v13-page-surface:visible')
 surface.click(position={'x':55,'y':95})
 if not properties.is_visible():dock('properties')
 keep=properties.locator('[data-v16-pin]:visible')
 if keep.count() and keep.first.get_attribute('aria-pressed')!='true':keep.first.press('Enter')
 src=properties.locator(f'select[data-number-source][data-page-owner="{second}"]')
 expect(src).to_be_attached()
 if src.is_visible():src.select_option('-')
 else:
  ctl=properties.locator('[data-number-source] + .pb-ant-island').get_by_role('combobox')
  ctl.press('Enter')
  p.locator('.ant-select-dropdown:visible').get_by_text('No number',exact=True).click()
 poll(lambda:model(second).get('pageNumberControlId','MISSING') is None)
 assert model(first)==protected and len(model()['pageNumberControls'])==2
 expect(mark(second,B)).to_have_count(0)
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();detached=model(second)
 form=edit(B);trigger=form.get_by_role('button',name='Delete',exact=True);trigger.press('Enter')
 modal=p.get_by_role('dialog',name='Delete Page Number',exact=True)
 expect(modal.get_by_text('Delete QA شماره B?',exact=True)).to_be_visible()
 cancel=modal.get_by_role('button',name='Cancel',exact=True);expect(cancel).to_be_focused()
 p.screenshot(path=str(out/'number-delete-modal-en.png'))
 p.keyboard.press('Escape');expect(modal).not_to_be_visible()
 escapeClosed=True;expect(trigger).to_be_focused(timeout=5000)
 assert dbhash()==frozen and model(first)==protected and model(second)==detached and len(model()['pageNumberControls'])==2
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert dbhash()==frozen
 triggerFA=form.get_by_role('button',name='حذف',exact=True);triggerFA.press('Enter')
 fa=p.get_by_role('dialog',name='حذف شماره صفحه',exact=True)
 expect(fa.get_by_text('شماره صفحه «QA شماره B» حذف شود؟',exact=True)).to_be_visible()
 cancelFA=fa.get_by_role('button',name='انصراف',exact=True);expect(cancelFA).to_be_focused()
 p.screenshot(path=str(out/'number-delete-modal-fa.png'))
 cancelFA.press('Enter');expect(fa).not_to_be_visible();expect(triggerFA).to_be_focused(timeout=5000)
 assert dbhash()==frozen
 triggerFA.press('Enter');expect(fa).to_be_visible()
 fa.get_by_role('button',name='حذف',exact=True).click()
 poll(lambda:len(model().get('pageNumberControls',[]))==1)
 assert model()['pageNumberControls']==[A] and model(first)==protected and model(second)==detached
 p.screenshot(path=str(out/'number-deleted.png'))
 nativeObserved=bool(natives);assert not nativeObserved
 proof={'safeCancelFocus':True,'focusRestored':True,'escapeClosed':escapeClosed,'nativeObserved':nativeObserved,'task':'DQA-068/I18N-FR-140','version':'V760','scope':'Actual distinct number definitions assigned separately, used delete blocked, second detached, then actual shared destructive Modal on unreferenced definition: English Escape and Persian keyboard Cancel restore focus and exact DB; confirmed FA deletion removes only B, both pages unchanged.','sourceExact':True,'sqliteExact':True,'browser':b.version,'nativeDialogs':natives,'numberIds':[A['id'],B['id']],'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'number-catalog-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print('NUMBER CATALOG MODAL VERIFIED',natives,flush=True);b.close()
