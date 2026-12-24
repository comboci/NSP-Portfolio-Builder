import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19306' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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
 p.goto(origin+'/');expect(p.get_by_text('V774',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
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
 open_dashboard();before=counts();assert check('en',before)
 p.screenshot(path=str(out/'dashboard-before-en.png'))
 p.get_by_role('button',name='Template library',exact=True).click()
 lib=p.locator('.v206-library:visible');expect(lib).to_be_visible()
 group=lib.locator('.v206-tree-scroll details.v206-small-menu > summary:visible').first
 group.press('Enter');creation=p.get_by_role('menuitem',name=re.compile('New template',re.I)).first
 expect(creation).to_be_visible();creation.press('Enter')
 n=p.get_by_role('dialog',name='Enter value',exact=True);expect(n).to_be_visible()
 n.get_by_role('textbox',name='New template name:',exact=True).fill('QA Template شمارنده')
 n.get_by_role('textbox').press('Enter');expect(n).to_have_count(0)
 canvas=p.locator('[data-v13-canvas-host]:visible');expect(canvas).to_be_visible(timeout=14000)
 records=[]
 def inspect(ctx):
  for lang in ['en','fa','en']:
   host=p.locator('[data-pb-runtime-host]')
   if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
   panel=p.locator('[data-v16-panel=toolbox]:visible')
   if not panel.is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
   expect(panel).to_be_visible()
   pin=panel.locator('[data-v16-pin]:visible')
   if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
   for d in panel.locator('details:not([open]):visible').all():d.locator('summary').click()
   info=panel.evaluate("""el=>({buttons:[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length&&!b.closest('[hidden]')).map(b=>({text:b.innerText.trim(),title:b.title,type:b.dataset.v13Type||null,nspInsert:b.dataset.nspInsert||null,addControl:b.dataset.nspAddControl||null,dir:getComputedStyle(b).direction,disabled:b.disabled})),groups:[...el.querySelectorAll('summary')].filter(b=>b.getClientRects().length).map(b=>({text:b.innerText.trim(),dir:getComputedStyle(b).direction}))})""")
   records.append({'context':ctx,'locale':lang,**info})
   p.screenshot(path=str(out/f'{ctx}-{lang}.png'))
   print(ctx,lang,len(info['buttons']),info['groups'],flush=True)
   for t in (['text'] if lang=='en' else ['image']):
    once=panel.locator(f'[data-v13-action="add-once"][data-v13-type="{t}"]:visible')
    if ctx=='component':
     expect(once).to_have_count(0);records.append({'context':ctx,'locale':lang,'onceType':t,'absent':True});continue
    expect(once).to_have_count(1)
    before=canvas.locator('[data-v13-object-id]:visible').count()
    beforeHash=dbhash()
    once.click();expect(canvas.locator('[data-v13-object-id]:visible')).to_have_count(before+1) if ctx=='template' else p.wait_for_timeout(350)
    after=canvas.locator('[data-v13-object-id]:visible').count()
    print('ONCE',ctx,lang,t,before,after,'dbSame',beforeHash==dbhash(),flush=True)
    records.append({'context':ctx,'locale':lang,'onceType':t,'visibleBefore':before,'visibleAfter':after,'dbSame':beforeHash==dbhash()})
   assert all(b['dir']==('rtl' if lang=='fa' else 'ltr') for b in info['buttons']),info
 inspect('template')
 # Explicitly focus and select the last created Once canvas object, then copy through normal keyboard.
 obj=canvas.locator('[data-v13-object-id].v13-editable:visible').last;obj.click();expect(obj).to_have_class(re.compile('v13-is-selected'));p.keyboard.press('Control+c');p.wait_for_timeout(100)
 print('CLIPBOARD BUTTONS AFTER COPY',p.locator('[data-v13-action=clipboard-paste]').count(),p.locator('[data-v13-action=clipboard-paste]').first.is_enabled(),flush=True)
 p.get_by_role('button',name='Save and return',exact=True).press('Enter');expect(lib).to_be_visible(timeout=15000)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0]);template=next(o for o in w['templates'] if o['name']=='QA Template شمارنده')
  assert len(template['objects'])==3 and all(o.get('once') for o in template['objects']),template['objects']
  records.append({'context':'template','savedOnce':[(o['type'],o['once']) for o in template['objects']]})
  print('TEMPLATE SAVED ONCE',records[-1],flush=True)
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 btn=root.locator('[role="menuitem"][data-menu-id$="-nsp-component-editor"]:visible');btn.press('Enter')
 main=p.locator('main.pb-content');expect(main.get_by_role('heading',name='Component Editor',exact=True)).to_be_visible()
 source=main.get_by_role('row').filter(has_text=re.compile('Hotel Grid')).first
 source.get_by_role('button',name='Duplicate',exact=True).press('Enter');field=p.get_by_role('textbox',name='Duplicate name:',exact=True);expect(field).to_be_visible();field.fill('QA Toolbox component نمونه');field.press('Enter')
 draft=main.get_by_role('row').filter(has_text='QA Toolbox component نمونه');expect(draft).to_be_visible()
 draft.get_by_role('button',name='Edit',exact=True).press('Enter');expect(canvas).to_be_visible(timeout=15000)
 inspect('component')
 # Paste the copied Once object; the catalog context must reject the operation without deleting source or changing draft.
 b0=canvas.locator('[data-v13-object-id]:visible').count()
 savedHash=dbhash()
 surface=canvas.locator('[data-v13-surface]:visible').first;surface.click(position={'x':10,'y':10});p.keyboard.press('Control+v')
 reject=p.get_by_text('Once objects belong to pages and cannot be pasted into an NSP component definition.',exact=True).first
 print('PASTE AFTER',p.locator('[role=alert]:visible').all_text_contents(),p.locator('[data-v13-action=clipboard-paste]').first.is_enabled(),flush=True);expect(reject).to_be_visible(timeout=8000)
 assert canvas.locator('[data-v13-object-id]:visible').count()==b0 and dbhash()==savedHash
 p.screenshot(path=str(out/'component-paste-rejected-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('lang','fa')
 p.keyboard.press('Control+v')
 reject=p.get_by_text('عنصر یک‌بار مصرف متعلق به صفحه است و در تعریف کامپوننت NSP قابل چسباندن نیست.',exact=True).first
 expect(reject).to_be_visible(timeout=8000)
 assert canvas.locator('[data-v13-object-id]:visible').count()==b0 and dbhash()==savedHash
 p.screenshot(path=str(out/'component-paste-rejected-fa.png'))
 records.append({'context':'component','clipboardOnceRejectedBothLocales':True,'unchanged':True})
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('lang','en')
 panel=p.locator('[data-v16-panel=toolbox]:visible')
 if not panel.is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool=panel.locator('[data-v13-action="add"][data-v13-type="text"]:visible');expect(tool).to_be_enabled();tool.click()
 expect(canvas.locator('[data-v13-object-id]:visible')).to_have_count(b0+1)
 p.get_by_role('button',name='Save and return',exact=True).press('Enter')
 expect(main.get_by_role('heading',name='Component Editor',exact=True)).to_be_visible(timeout=15000);p.locator('[data-pb-storage-state=saved]').wait_for()
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0]);component=next(o for o in w['customComponents'] if o['name']=='QA Toolbox component نمونه')
  assert len(component['objects'])==b0+1 and all(not o.get('once') for o in component['objects']) and component['nspVersion']==2
  records.append({'context':'component','savedStandardText':True,'revision':component['nspVersion'],'count':len(component['objects'])})
 p.screenshot(path=str(out/'component-after-once.png'))
 # Preserve component draft unchanged in this pass; separately verify save semantics after sizing controls.
 assert not errors and not natives,(errors,natives)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'once-context-proof.json').write_text(json.dumps({'version':'V774','records':records,'errors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
 print('PASS CONTEXT INVENTORY',len(records),flush=True)
 b.close()
