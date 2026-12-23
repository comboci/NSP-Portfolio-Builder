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
  choose_obj(oid);box=props();box.get_by_role('tab',name='Specific',exact=True).press('Enter');button=box.locator('[data-v13-action=reflow-text]:visible');expect(button).to_be_visible();expect(button).to_be_enabled();p.locator('[data-pb-storage-state=saved]').wait_for();button.click(no_wait_after=True)
 def links(oid):
  return [x for x in ordered() if x.get('flowGenerated',{}).get('sourceObjectId')==oid]
 def mainobj(oid):return next(o for o in page_at(pg)['visualObjects'] if o['id']==oid)
 def select_page(pid):
  thumb=p.locator(f'.v85-page-item[data-v85-page="{pid}"]:visible');expect(thumb).to_be_visible();thumb.press('Enter');expect(canvas.locator(f'article[data-v13-page-id="{pid}"]:visible')).to_be_visible(timeout=15000);p.mouse.move(1050,600);p.wait_for_timeout(650)
 a=add_text('QA body A');set_y(a['id'],120);b0=add_text('QA body B');set_y(b0['id'],410)
 bodyA='\n'.join(f'{i:02d} QA ALPHA متن' for i in range(1,11));bodyB='\n'.join(f'{i:02d} QA BETA متن' for i in range(1,11))
 edit_body(a['id'],bodyA);edit_body(b0['id'],bodyB)
 reflow(a['id']);wait(lambda:len(links(a['id']))>0);p.locator('[data-pb-storage-state=saved]').wait_for()
 a_links_before=links(a['id']);assert all(not any('QA BETA' in o.get('text','') for o in x['visualObjects']) for x in a_links_before)
 reflow(b0['id']);wait(lambda:len(links(b0['id']))>0);p.locator('[data-pb-storage-state=saved]').wait_for()
 assert links(a['id'])==a_links_before
 assert all(not any('QA ALPHA' in o.get('text','') for o in x['visualObjects']) for x in links(b0['id']))
 for id,text in [(a['id'],bodyA),(b0['id'],bodyB)]:
  m=mainobj(id);assert m['flowFullText']==text
  chunks=[m['text']]+[next(o['text'] for o in x['visualObjects'] if o.get('flowContinuationId')==m['flowId']) for x in links(id)]
  assert ''.join(chunks)==text
 p.screenshot(path=str(out/'two-flows.png'))
 a_page=links(a['id'])[0]['id'];select_page(a_page);manual=add_text('QA MANUAL CONTINUATION NOTE');assert any(o['id']==manual['id'] for o in page_at(a_page)['visualObjects']);p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'manual-note.png'))
 select_page(pg)
 before=ordered();frozen=dbhash();p.evaluate("window.__qaNotices=[];new MutationObserver(()=>{for(const n of document.querySelectorAll('.ant-message-notice-content,[role=alert]')){const t=n.innerText;if(t&&!window.__qaNotices.includes(t))window.__qaNotices.push(t)}}).observe(document.body,{subtree:true,childList:true,characterData:true})");reflow(a['id'])
 # Explicit reflow after a continuation was edited must be blocked before rewriting it.
 deadline=time.monotonic()+12
 message=''
 while time.monotonic()<deadline:
  notices=p.evaluate('window.__qaNotices')+p.locator('.ant-message-notice-content:visible,[role=alert]:visible').all_inner_texts()
  if notices:
   message=' | '.join(notices);p.screenshot(path=str(out/'guard.png'));break
  p.wait_for_timeout(100)
 print('GUARD NOTICE',repr(message),'native',natives,flush=True)
 if not message:p.screenshot(path=str(out/'guard-no-notice.png'))
 p.locator('[data-pb-storage-state=saved]').wait_for()
 assert ordered()==before and dbhash()==frozen and any(o['text']=='QA MANUAL CONTINUATION NOTE' for o in page_at(a_page)['visualObjects'])
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'two-flow-proof.json').write_text(json.dumps({'version':'V762','independentFlows':True,'exactFullManuscripts':True,'pagesA':len(links(a['id'])),'pagesB':len(links(b0['id'])),'guardMessage':message,'guardNotificationObserved':bool(message),'manualNotePreserved':True,'sqliteExactAfterBlockedReflow':True,'sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS TWO FLOWS MANUAL CONTINUATION GUARD',flush=True);b.close()
