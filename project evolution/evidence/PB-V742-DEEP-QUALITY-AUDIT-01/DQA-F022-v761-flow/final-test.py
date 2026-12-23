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
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V761',exact=True).first).to_be_visible(timeout=30000)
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
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))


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
  tool.first.click()
  article=canvas.locator('article[data-v13-page-id]:visible').first
  obj=article.locator('[data-v13-object-id].v13-is-selected').first
  expect(obj).to_be_visible();p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick()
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
  if 'v13-is-selected' not in (obj.get_attribute('class') or ''):obj.click()
  return obj
 def set_y(oid,y):
  choose_obj(oid);box=props();tab=box.get_by_role('tab',name='General',exact=True)
  if tab.count():tab.press('Enter')
  inp=box.locator('[data-v13-property="y"] + .pb-ant-island').get_by_role('spinbutton')
  if not inp.count():inp=box.locator('[data-v13-property="y"]:visible')
  expect(inp.first).to_be_visible();inp.first.fill(str(y));inp.first.press('Enter');inp.first.press('Tab');wait(lambda:next((o for o in page_at(pg)['visualObjects'] if o['id']==oid and abs(o['y']-y)<1),None))
 h=add_text(head);set_y(h['id'],20);f=add_text(foot);set_y(f['id'],720);m=add_text('QA body');set_y(m['id'],160)
 obj=choose_obj(m['id']);p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick();editor=canvas.locator('textarea[data-v18-inline-editor]:visible');expect(editor).to_be_focused();editor.fill(body)
 status=p.locator('[data-ge07-inline-tools] [role=status]:visible');expect(status).to_have_text('Text does not fit the frame. After saving, use Split / reflow text to create continuation pages.',timeout=10000)
 draftFrozen=dbhash();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');expect(editor).to_have_value(body);expect(status).to_have_text('متن در کادر جا نمی‌شود. پس از ثبت، برای ساخت صفحات ادامه فرمان تقسیم / بازآرایی متن را اجرا کنید.');assert dbhash()==draftFrozen;p.screenshot(path=str(out/'overflow-before-save-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');expect(editor).to_have_value(body);expect(status).to_have_text('Text does not fit the frame. After saving, use Split / reflow text to create continuation pages.');assert dbhash()==draftFrozen
 beforeWarn=p.locator('[data-pb-runtime-host]').evaluate('(e)=>e.shadowRoot?.innerText || e.shadowRoot?.textContent || e.innerText');p.screenshot(path=str(out/'overflow-before-save.png'))
 editor.press('Control+Enter');expect(editor).not_to_be_visible();wait(lambda:next((o for o in page_at(pg)['visualObjects'] if o['id']==m['id'] and o['text']==body),None));p.locator('[data-pb-storage-state=saved]').wait_for()
 # Explicit action is required by V760 source, verify actual no automatic continuation.
 def pages():return next(x['pages'] for x in catalog()['portfolios'] if x['id']==catalog()['activePortfolioId'])
 p.wait_for_timeout(900);assert len(pages())==1;before=page_at(pg);choose_obj(m['id']);box=props();box.get_by_role('tab',name='Specific',exact=True).press('Enter');reflow=box.locator('[data-v13-action=reflow-text]:visible');expect(reflow).to_be_visible();expect(box.get_by_text('The full text stays in the source after saving. To create continuation pages, use Split / reflow text across pages.',exact=True)).to_be_visible();p.screenshot(path=str(out/'explicit-reflow-before.png'));reflow.click()
 wait(lambda:len(pages())>1);p.locator('[data-pb-storage-state=saved]').wait_for();ordered=pages();source=page_at(pg);orig=next(o for o in source['visualObjects'] if o['id']==m['id']);assert orig['flowFullText']==body;derived=[];pieces=[orig['text']]
 for entry in ordered[1:]:
  page=page_at(entry['id']);rel=page['flowGenerated'];assert rel['sourcePageId']==pg and rel['sourceObjectId']==m['id'];o=next(o for o in page['visualObjects'] if o.get('flowContinuationId')==orig['flowId']);pieces.append(o['text']);assert all(any(v.get('text')==marker for v in page['visualObjects']) for marker in [head,foot]);derived.append(page)
 assert ''.join(pieces)==body
 assert next(o for o in source['visualObjects'] if o['id']==h['id'])==next(o for o in before['visualObjects'] if o['id']==h['id'])
 assert next(o for o in source['visualObjects'] if o['id']==f['id'])==next(o for o in before['visualObjects'] if o['id']==f['id'])
 p.screenshot(path=str(out/'flow-created.png'));after=[page_at(x['id']) for x in ordered];undo=p.locator('[data-v13-action=undo]:visible').first;expect(undo).to_be_enabled();undo.click();wait(lambda:len(pages())==1 and page_at(pg)==before);p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'flow-undo.png'))
 redo=p.locator('[data-v13-action=redo]:visible').first;expect(redo).to_be_enabled();redo.click();wait(lambda:len(pages())==len(after) and [page_at(x['id']) for x in pages()]==after);p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'flow-redo.png'))
 frozen=dbhash();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert dbhash()==frozen
 trigger=p.locator('[data-v222-print-preview]:visible')
 if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
 trigger.press('Enter');preview=p.get_by_role('dialog',name='پیش‌نمایش چاپ',exact=True);expect(preview).to_be_visible();expect(preview.locator('article[data-v13-page-id]')).to_have_count(len(after));p.screenshot(path=str(out/'flow-preview.png'))
 assert preview.get_by_text(head,exact=True).count()==len(after) and preview.get_by_text(foot,exact=True).count()==len(after)
 assert dbhash()==frozen and not errors and not natives
 (out/'flow-proof.json').write_text(json.dumps({'version':'V761','pages':len(after),'fullTextExact':True,'sourceTextLength':len(body),'sourcePageId':pg,'sourceBodyId':m['id'],'explicitFlowOnly':True,'warningLocalizedENFA':True,'draftLanguageSwitchExact':True,'accurateGuidance':True,'headerFooterStaticRepeated':True,'undoExact':True,'redoExact':True,'localeSQLiteExact':True,'previewExact':True,'beforeWarn':beforeWarn[:8000],'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');print('PASS FLOW CONTINUATIONS',len(after),flush=True);b.close()
