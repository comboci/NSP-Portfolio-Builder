import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18930' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/')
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



 errors=[];natives=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))



 def controls():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
  return next(x.get('nspDataControls',[]) for x in w['portfolios'] if x['id']==w['activePortfolioId'])
 def control_wait(pred):
  end=time.monotonic()+25
  while time.monotonic()<end:
   ss=controls()
   if ss and pred(ss[0]):return ss[0]
   p.wait_for_timeout(80)
  raise AssertionError(ss)
 # Actual Toolbox data controls: Hotel Logos and System Logos, with authored names.
 def findctrl(kind,pred=lambda x:True):
  end=time.monotonic()+10
  while time.monotonic()<end:
   for x in controls():
    if x['type']==kind and pred(x):return x
   p.wait_for_timeout(60)
  raise AssertionError(controls())
 def create(kind,tool):
  dock('toolbox');p.locator('[data-nsp-add-control='+tool+']:visible').first.press('Enter')
  item=findctrl(kind)
  panel=p.locator('[data-v16-panel=properties]:visible')
  if not panel.count():dock('properties')
  expect(panel).to_be_visible()
  pin=panel.locator('[data-v16-pin=properties]:visible')
  if pin.count() and pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
  return item,panel
 def add(panel,kind,title):
  form=panel.get_by_role('textbox',name='Display name',exact=True).first
  expect(form).to_be_visible();form.fill(title)
  panel.get_by_role('button',name='+ Add',exact=True).click()
  return findctrl(kind,lambda x:any(e['name']==title for e in x['entries']))
 logo,panel=create('logo','logo')
 logo=add(panel,'logo','QA لوگو A');assert len(logo['entries'])==1
 lid=logo['id'];le=logo['entries'][0]['id']
 expect(panel.get_by_role('combobox',name='Library image',exact=True)).to_have_count(1)
 en1=panel.aria_snapshot();print('LOGO EN',en1,flush=True)
 p.screenshot(path=str(out/'hotel-logo-en.png'))
 system,panel=create('systems','systems')
 system=add(panel,'systems','QA سیستم A');assert len(system['entries'])==1
 sid=system['id'];eid=system['entries'][0]['id']
 entry=panel.locator('[data-nsp-entry="'+eid+'"]:visible')
 def edit(label,value,key):
  field=entry.get_by_role('textbox',name=label,exact=True)
  expect(field).to_be_visible();field.fill(value);field.press('Tab')
  return findctrl('systems',lambda x:x['entries'][0][key]==value)
 edit('Persian name','سامانهٔ آزمایشی','nameFa')
 system=edit('English name','QA System A','nameEn')
 expect(panel.get_by_role('combobox',name='Library image',exact=True)).to_have_count(1)
 en2=panel.aria_snapshot();print('SYSTEM EN',en2,flush=True)
 p.locator('[data-pb-storage-state=saved]').wait_for();before=controls();frozen=dbhash()
 p.screenshot(path=str(out/'system-logo-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert controls()==before and dbhash()==frozen
 expect(panel.get_by_role('combobox',name='تصویر کتابخانه',exact=True)).to_have_count(1)
 fa2=panel.aria_snapshot();print('SYSTEM FA',fa2,flush=True)
 p.screenshot(path=str(out/'system-logo-fa.png'))
 tray=p.locator('[data-nsp-tray]:visible')
 tray.get_by_role('button',name='نشان هتل‌ها',exact=True).click()
 expect(panel.get_by_text('QA لوگو A · '+le,exact=True)).to_be_visible()
 assert controls()==before and dbhash()==frozen
 expect(panel.get_by_role('combobox',name='تصویر کتابخانه',exact=True)).to_have_count(1)
 fa1=panel.aria_snapshot();print('LOGO FA',fa1,flush=True)
 p.screenshot(path=str(out/'hotel-logo-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 expect(panel.get_by_role('combobox',name='Library image',exact=True)).to_have_count(1)
 assert controls()==before and dbhash()==frozen
 p.screenshot(path=str(out/'hotel-logo-en-return.png'))
 # Only synthetic unbound System Logos is targeted; the other Logo is protected.
 tray.get_by_role('button',name='System Logos',exact=True).click()
 p.locator('[data-pb-storage-state=saved]').wait_for();beforeDelete=dbhash();beforeControls=controls();beforePage=page()
 dlg=p.get_by_role('dialog',name='Delete data entry',exact=True)
 trigger=panel.get_by_role('button',name='Delete entry',exact=True)
 trigger.press('Enter')
 expect(dlg.get_by_text('Delete this entry?',exact=True)).to_be_visible()
 p.screenshot(path=str(out/'unbound-entry-cancel-en.png'))
 cancel=dlg.get_by_role('button',name='Cancel',exact=True);expect(cancel).to_be_focused()
 focus=cancel.get_attribute('type')
 p.keyboard.press('Escape');expect(dlg).not_to_be_visible()
 escapeClosed=True
 expect(trigger).to_be_focused(timeout=5000)
 expect(dlg).not_to_be_visible();assert dbhash()==beforeDelete and controls()==beforeControls and page()==beforePage
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 panel.get_by_role('button',name='حذف ورودی',exact=True).click()
 fa=p.get_by_role('dialog',name='حذف ورودی داده',exact=True)
 expect(fa.get_by_text('این ورودی حذف شود؟',exact=True)).to_be_visible()
 expect(fa.get_by_role('button',name='انصراف',exact=True)).to_be_focused()
 p.screenshot(path=str(out/'unbound-entry-confirm-fa.png'))
 fa.get_by_role('button',name='حذف',exact=True).click()
 findctrl('systems',lambda x:len(x['entries'])==0)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 assert findctrl('logo')==logo and page()==beforePage
 p.screenshot(path=str(out/'unbound-entry-deleted-fa.png'))
 saved=dbhash();savedControls=controls()
 controlTrigger=panel.get_by_role('button',name='حذف کنترل',exact=True);controlTrigger.press('Enter')
 fa=p.get_by_role('dialog',name='حذف کنترل داده',exact=True)
 expect(fa.get_by_text('کنترل حذف شود؟',exact=True)).to_be_visible()
 p.screenshot(path=str(out/'unbound-control-cancel-fa.png'))
 cancelFA=fa.get_by_role('button',name='انصراف',exact=True);expect(cancelFA).to_be_focused();cancelFA.press('Enter')
 expect(fa).not_to_be_visible();expect(controlTrigger).to_be_focused(timeout=5000);assert dbhash()==saved and controls()==savedControls
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 panel.get_by_role('button',name='Delete control',exact=True).click()
 dlg=p.get_by_role('dialog',name='Delete data control',exact=True)
 expect(dlg.get_by_text('Delete this control?',exact=True)).to_be_visible()
 expect(dlg.get_by_role('button',name='Cancel',exact=True)).to_be_focused()
 p.screenshot(path=str(out/'unbound-control-confirm-en.png'))
 dlg.get_by_role('button',name='Delete',exact=True).click()
 end=time.monotonic()+15
 while time.monotonic()<end and any(c['id']==sid for c in controls()):p.wait_for_timeout(80)
 assert controls()==[logo] and page()==beforePage
 p.locator('[data-pb-storage-state=saved]').wait_for()
 p.screenshot(path=str(out/'unbound-control-deleted-en.png'))
 proof={'escapeClosed':escapeClosed,'safeCancelFocus':True,'focusRestored':True,'focusBeforeEscape':focus,'task':'DQA-151','version':'V769','scope':'Actual unbound System Logo entry cancel EN and confirm FA; control cancel FA and confirm EN; only selected synthetic entry/control removed while Hotel Logos and page unchanged.','sourceExact':True,'sqliteExact':True,'browser':b.version,'removedControlId':sid,'removedEntryId':eid,'preservedControlId':lid,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'unbound-system-delete-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');assert not natives and not errors;print('UNBOUND SYSTEM DELETE VERIFIED',flush=True);b.close()
