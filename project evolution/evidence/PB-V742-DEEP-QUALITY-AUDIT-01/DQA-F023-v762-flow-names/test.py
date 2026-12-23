import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V762',exact=True).first).to_be_visible(timeout=30000)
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
 p.on('pageerror',lambda e:errors.append(str(e)))
 custom=os.environ.get('PB_CUSTOM_NAME','')
 rename_pending=[False];rename_native=[]
 def dialog_handler(d):
  if rename_pending[0] and d.type=='prompt':rename_native.append(d.message);d.accept(custom)
  else:natives.append(d.message);d.dismiss()
 p.on('dialog',dialog_handler)


 import fitz
 def catalog():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as q:
   row=q.execute("SELECT PagePayload FROM PB_Page WHERE Id=?",(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next((page for w in [json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0])]+[x['data'] for x in json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0]).get('projectWorkspaces',[]) if x.get('data')] for pf in w.get('portfolios',[]) for page in pf['pages'] if page['id']==pid),None)
 def models_now():
  return {f["id"]:[page_at(pg["id"]) for pg in f["pages"]] for f in catalog()["portfolios"]}
 def wait(pred):
  end=time.monotonic()+15
  while time.monotonic()<end:
   v=pred()
   if v:return v
   p.wait_for_timeout(80)
  raise AssertionError('wait failed')
 def add_text(marker):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.press('Enter')
  article=canvas.locator('article[data-v13-page-id]:visible').first
  obj=article.locator('[data-v13-object-id].v13-is-selected').first
  expect(obj).to_be_visible();p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick(no_wait_after=True)
  edit=article.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(marker);edit.press('Control+Enter')
  pid=article.get_attribute('data-v13-page-id')
  return wait(lambda:next((obj for obj in (page_at(pid) or {}).get('visualObjects',[]) if obj.get('text')==marker),None))
 def save_return():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  save=p.get_by_role('dialog',name='Save page changes',exact=True);expect(save).to_be_visible();save.get_by_role('button',name='Save and return',exact=True).click();expect(save).not_to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(300)

 import fitz
 records=[];inv=0
 def nav_projects():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  expect(p.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 def print_button(target):
  target.click();p.get_by_role('button',name='Print / PDF',exact=True).first.click()
 def capture(label,marker,mm=None):
  global inv
  end=time.monotonic()+25
  while time.monotonic()<end and p.evaluate('window.__pbTestPrintInvocations')==inv:
   warn=p.get_by_role('dialog').last
   if warn.count() and warn.is_visible():
    btn=warn.get_by_role('button',name=re.compile(r'^(Confirm|تأیید)$'))
    if btn.is_visible():btn.click()
   p.wait_for_timeout(100)
  assert p.evaluate('window.__pbTestPrintInvocations')==inv+1
  inv+=1
  expect(p.locator('body > #v37-print-snapshot.pb-standalone-print')).to_have_count(1)
  pdf=out/(label+'.pdf');p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True);p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  with fitz.open(pdf) as d:
   assert len(d)==1
   txt=d[0].get_text();assert marker in txt,(label,txt)
   d[0].get_pixmap().save(out/(label+'.png'))
   size=[round(d[0].rect.width*25.4/72,2),round(d[0].rect.height*25.4/72,2)]
   if mm:assert all(abs(a-b)<1 for a,b in zip(size,mm)),size
   records.append({'label':label,'workspace':catalog()['activeWorkspaceId'],'marker':marker,'sizeMm':size,'options':catalog().get('printOptions',{}),'pdfSHA':hashlib.sha256(pdf.read_bytes()).hexdigest()})
   print(label,size,marker,flush=True)
 def set_bleed(value):
  spin=p.get_by_label('Bleed per edge (mm)',exact=True);spin.fill(str(value));spin.press('Tab')
  wait(lambda:catalog().get('printOptions',{}).get('bleedMm')==value)
  ck=p.get_by_role('checkbox',name='Extend solid background beyond trim',exact=True)
  if not ck.is_checked():ck.check()
  wait(lambda:catalog().get('printOptions',{}).get('bleedEnabled') is True)
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 def again():
  p.get_by_role('button',name='Print / Save PDF',exact=True).click()
 head='QA HEADER';foot='QA FOOTER';body='\n'.join(f'{i:02d} QA متن line' for i in range(1,13))
 def props():
  box=p.locator('[data-v16-panel=properties]:visible')
  if not box.count():dock('properties')
  expect(box).to_be_visible();pin=box.locator('[data-v16-pin]:visible')
  if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
  p.mouse.move(1050,600);p.wait_for_timeout(650)
  expect(pin.first).to_have_attribute('aria-pressed','true');expect(box).to_be_visible()
  return box
 def choose_obj(oid):
  obj=canvas.locator(f'article[data-v13-page-id="{pg}"] [data-v13-object-id="{oid}"].v13-editable:visible').first;obj.scroll_into_view_if_needed()
  if 'v13-is-selected' not in (obj.get_attribute('class') or ''):obj.click(no_wait_after=True)
  expect(obj).to_have_class(re.compile('v13-is-selected'))
  return obj
 def set_y(oid,y):
  choose_obj(oid);box=props();tab=box.get_by_role('tab',name='General',exact=True)
  if tab.count():tab.press('Enter')
  inp=box.locator('[data-v13-property="y"] + .pb-ant-island').get_by_role('spinbutton')
  if not inp.count():inp=box.locator('[data-v13-property="y"]:visible')
  expect(inp.first).to_be_visible();inp.first.fill(str(y));inp.first.press('Enter');inp.first.press('Tab');wait(lambda:next((o for o in page_at(pg)['visualObjects'] if o['id']==oid and abs(o['y']-y)<1),None))

 def pages():return next(x['pages'] for x in catalog()['portfolios'] if x['id']==catalog()['activePortfolioId'])
 def ordered():return [page_at(x['id']) for x in pages()]
 def edit_body(oid,text):
  obj=choose_obj(oid);p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick(no_wait_after=True);editor=canvas.locator('textarea[data-v18-inline-editor]:visible');expect(editor).to_be_focused();editor.fill(text);editor.press('Control+Enter');expect(editor).not_to_be_visible();wait(lambda:next((o for o in page_at(pg)['visualObjects'] if o['id']==oid and o['text']==text),None));p.locator('[data-pb-storage-state=saved]').wait_for()
 def reflow(oid):
  choose_obj(oid);box=props();box.get_by_role('tab',name='Specific',exact=True).press('Enter');button=box.locator('[data-v13-action=reflow-text]:visible');expect(button).to_be_visible();button.click()
 def links(oid):
  return [x for x in ordered() if x.get('flowGenerated',{}).get('sourceObjectId')==oid]
 def mainobj(oid):return next(o for o in page_at(pg)['visualObjects'] if o['id']==oid)
 def select_page(pid):
  thumb=p.locator(f'.v85-page-item[data-v85-page="{pid}"]:visible');expect(thumb).to_be_visible();thumb.press('Enter');expect(canvas.locator(f'article[data-v13-page-id="{pid}"]:visible')).to_be_visible(timeout=15000);p.mouse.move(1050,600);p.wait_for_timeout(650)

 if custom:
  rename_pending[0]=True
  thumb=p.locator(f'.v85-page-item[data-v85-page="{pg}"]:visible');thumb.click(button='right',position={'x':14,'y':14})
  p.locator('[data-pb-page-command="rename"]:visible').click(no_wait_after=True)
  dl=p.get_by_role('dialog').last
  if dl.is_visible():dl.get_by_role('textbox').fill(custom);dl.get_by_role('button',name=re.compile(r'^(Confirm|OK)$',re.I)).click()
  wait(lambda:page_at(pg)['title']==custom);p.locator('[data-pb-storage-state=saved]').wait_for();rename_pending[0]=False
 source=page_at(pg);base=source['title'];baseEn=custom or 'Page 1'
 assert (custom and not source.get('pbDefaultName')) or (not custom and source.get('pbDefaultName',{}).get('ordinal')==1)
 marker=add_text('QA body');set_y(marker['id'],160);body='\n'.join(f'{i:02d} QA متن line' for i in range(1,11));edit_body(marker['id'],body);reflow(marker['id']);wait(lambda:len(links(marker['id']))>0);p.locator('[data-pb-storage-state=saved]').wait_for()
 models=ordered();assert len(models)>1
 en=[];fa=[]
 for i,pg0 in enumerate(models[1:],2):
  assert pg0['title']==base+' — ادامه '+str(i) and pg0['pbDefaultName']['id']==pg0['id'] and pg0['pbDefaultName']['v']==4
  row=p.locator(f'.v85-page-item[data-v85-page="{pg0["id"]}"]:visible')
  expect(row.locator('.v85-thumb-meta b')).to_contain_text(baseEn+' — Continuation '+str(i))
  expect(row).to_have_attribute('aria-label',re.compile(re.escape(baseEn+' — Continuation '+str(i))))
  en.append(row.locator('.v85-thumb-meta b').inner_text())
 frozen=dbhash();p.screenshot(path=str(out/('custom-en.png' if custom else 'default-en.png')))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 for i,pg0 in enumerate(models[1:],2):
  row=p.locator(f'.v85-page-item[data-v85-page="{pg0["id"]}"]:visible');expect(row.locator('.v85-thumb-meta b')).to_contain_text(base+' — ادامه '+str(i));fa.append(row.locator('.v85-thumb-meta b').inner_text())
 assert ordered()==models and dbhash()==frozen
 p.screenshot(path=str(out/('custom-fa.png' if custom else 'default-fa.png')))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert dbhash()==frozen
 p.reload();expect(p.get_by_text('V762',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert ordered()==models and dbhash()==frozen
 for i,pg0 in enumerate(models[1:],2):
  row=p.locator(f'.v85-page-item[data-v85-page="{pg0["id"]}"]:visible');expect(row.locator('.v85-thumb-meta b')).to_contain_text(baseEn+' — Continuation '+str(i))
 assert not errors and not natives
 (out/('custom-proof.json' if custom else 'default-proof.json')).write_text(json.dumps({'version':'V762','custom':custom,'sourceTitle':base,'en':en,'fa':fa,'pageIds':[x['id'] for x in models],'localeSQLiteExact':True,'reloadExact':True,'renameNativePrompts':rename_native,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS FLOW NAMES',custom or 'default',len(models),flush=True);b.close()
