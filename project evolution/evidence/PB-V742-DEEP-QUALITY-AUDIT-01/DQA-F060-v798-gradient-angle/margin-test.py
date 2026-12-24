import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19312' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def counts():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  ww=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
  return [q.execute('SELECT count(*) FROM '+table).fetchone()[0] for table in ['PB_Project','PB_Portfolio','PB_Page']]+[len(ww['templates'])]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 c.add_init_script("window.__pbTestPrintInvocations=0;window.print=()=>{window.__pbTestPrintInvocations++}");p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V798',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 dashboard=root.locator('[role="menuitem"][data-menu-id$="-dashboard"]:visible')
 def open_dashboard():
  dashboard.click();expect(p.locator('.pb-statistics')).to_be_visible()
 def check(lang,expected):
  titles=p.locator('.pb-statistics .ant-statistic-title').all_text_contents()
  assert titles==(['Projects','Portfolios','Pages','Templates'] if lang=='en' else ['پروژه‌ها','پورتفولیوها','صفحه‌ها','قالب‌ها']),titles
  vals=p.locator('.pb-statistics .ant-statistic-content').all_text_contents()
  assert [int(x.replace(',','').replace('٬','')) for x in vals]==expected,vals
  if lang=='fa':assert all(not any('0'<=ch<='9' for ch in v) for v in vals),vals
  return vals
 open_dashboard();before=counts()
 p.get_by_role('button',name='Template library',exact=True).click()
 lib=p.locator('.v206-library:visible');expect(lib).to_be_visible()
 records=[];protected={}
 def templates():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   return {x['name']:x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['templates']}
 def setLang(lang):
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
 for lang in ['en','fa']:
  for bad in ['untouched','blank','301','-1',('0' if lang=='en' else '300')]:
   setLang('en')
   name=f'QA Number margin {lang} {bad} شماره'
   group=lib.locator('.v206-tree-scroll details.v206-small-menu > summary:visible').first
   group.press('Enter');creation=p.get_by_role('menuitem',name=re.compile('New template',re.I)).first
   expect(creation).to_be_visible();creation.press('Enter')
   n=p.get_by_role('dialog',name='Enter value',exact=True);expect(n).to_be_visible()
   n.get_by_role('textbox',name='New template name:',exact=True).fill(name);n.get_by_role('textbox').press('Enter');expect(n).to_have_count(0)
   canvas=p.locator('[data-v13-canvas-host]:visible');expect(canvas).to_be_visible(timeout=14000)
   setLang(lang)
   toolbox=p.locator('[data-v16-panel=toolbox]:visible')
   if not toolbox.is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
   expect(toolbox).to_be_visible()
   pin=toolbox.locator('[data-v16-pin]:visible')
   if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
   for d in toolbox.locator('details:not([open]):visible').all():d.locator('summary').click()
   number=toolbox.locator('[data-v13-action="add"][data-v13-type="pageNumber"]:visible');expect(number).to_be_enabled();number.click()
   obj=canvas.locator('[data-v13-object-id].v13-editable:visible').last;expect(obj).to_be_visible()
   p.mouse.move(1100,550);p.keyboard.press('Escape')
   panel=p.locator('[data-v16-panel=properties]:visible')
   if not panel.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.press('Enter')
   expect(panel).to_be_visible()
   pin=panel.locator('[data-v16-pin]:visible')
   if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
   specific=panel.get_by_role('tab',name='Specific' if lang=='en' else 'اختصاصی',exact=True)
   if specific.get_attribute('aria-selected')!='true':specific.press('Enter')
   def spin():return panel.locator('[data-v13-property=pageNumberMargin] + .pb-ant-island').get_by_role('spinbutton')
   field=spin();expect(field).to_be_visible();initial=float(field.input_value())
   draftProof=[];shown=field.input_value()
   if bad in ['blank','301','-1']:
    for mode in ['enter','tab']:
     frozen=dbhash();field=spin();field.click();field.press('Control+A')
     if bad=='blank':field.press('Backspace')
     else:field.press_sequentially(bad,delay=70)
     shown=field.input_value()
     if mode=='enter':field.press('Enter')
     field.press('Tab')
     if bad!='blank':
      msg='Enter a number within the allowed range.' if lang=='en' else 'عددی در محدوده مجاز وارد کنید.'
      toast=p.get_by_text(msg,exact=True).last;expect(toast).to_be_visible(timeout=5000)
     expect(spin()).to_have_value(str(int(initial)))
     assert dbhash()==frozen
     p.screenshot(path=str(out/f'{lang}-{bad}-{mode}.png'))
     draftProof.append({'mode':mode,'visibleRestored':True,'dbUnchanged':True})
     if bad!='blank':expect(toast).not_to_be_visible(timeout=10000)
   elif bad!='untouched':
    field.click();field.press('Control+A');field.press_sequentially(bad,delay=70);field.press('Enter');field.press('Tab')
    expect(spin()).to_have_value(bad)
    undo=p.locator('[data-v13-action=undo]:visible').first;undo.press('Enter');expect(spin()).to_have_value(str(int(initial)))
    redo=p.locator('[data-v13-action=redo]:visible').first;redo.press('Enter');expect(spin()).to_have_value(bad)
    draftProof.append({'undoRedoExact':True})
    p.screenshot(path=str(out/f'{lang}-{bad}-valid.png'))
   result=spin().input_value()
   setLang('en')
   p.get_by_role('button',name='Save and return',exact=True).press('Enter');expect(lib).to_be_visible(timeout=15000);p.locator('[data-pb-storage-state=saved]').wait_for()
   for _ in range(100):
    tpl=templates().get(name)
    if tpl and tpl.get('objects'):break
    p.wait_for_timeout(100)
   assert tpl and len(tpl['objects'])==1 and tpl['objects'][0]['type']=='pageNumber'
   objData=tpl['objects'][0];stored=objData.get('pageNumberMargin');assert all(templates()[k]==v for k,v in protected.items());protected[name]=tpl
   comparable={k:v for k,v in objData.items() if k not in ['id','layerOwnerId']}
   if bad=='untouched':untouched=comparable
   if bad in ['untouched','blank','301','-1']:assert comparable==untouched,(bad,comparable,untouched)
   else:assert stored==int(bad)
   records.append({'locale':lang,'input':bad,'initial':initial,'visibleDraft':shown,'visibleResult':result,'persistedMargin':stored,'objectUnchanged':comparable==untouched,'baselineMargin':untouched.get('pageNumberMargin'),'objectData':comparable,'protectedTemplatesExact':True,'draftProof':draftProof})
   (out/'template-number-margin-proof.json').write_text(json.dumps({'version':'V798','records':records,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 print('OBSERVED TEMPLATE PAGE NUMBER MARGIN',flush=True);b.close()
