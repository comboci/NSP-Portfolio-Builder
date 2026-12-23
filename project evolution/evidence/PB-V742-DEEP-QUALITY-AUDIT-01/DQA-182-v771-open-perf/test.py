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
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V771',exact=True).first).to_be_visible(timeout=30000)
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
 markA='QA-A-NEW';markB='QA-B-NEW';ida=catalog()['activeWorkspaceId'];ao=add_text(markA);save_return();a_model=page_at(pg)
 a_name=next(x['name'] for x in catalog()['portfolios'] if x['id']==catalog()['activePortfolioId'])
 nav_projects();p.get_by_role('button',name=re.compile('Add project',re.I)).click()
 dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox',name='New project name:',exact=True).fill('QA Workspace B');dlg.get_by_role('button',name='Confirm',exact=True).click()
 idb=wait(lambda:catalog().get('activeWorkspaceId') if catalog().get('activeWorkspaceName')=='QA Workspace B' else None);assert ida!=idb
 p.locator(f'tr[data-row-key="{idb}"]').get_by_role('button',name='+ Portfolio',exact=True).click()
 dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox',name='New portfolio name:',exact=True).fill('QA Portfolio B');dlg.get_by_role('button',name='Confirm',exact=True).click()
 card=p.get_by_text('QA Portfolio B',exact=True).locator("xpath=ancestor::div[contains(@class,'v223-pf-item')][1]")
 card.get_by_role('button',name='Open',exact=True).click();p.get_by_role('button',name='Add page',exact=True).first.click()
 pgb=canvas.locator('article[data-v13-page-id]:visible').first.get_attribute('data-v13-page-id');bo=add_text(markB)
 # Populate the larger project using 20 ordinary Toolbox shape insertions.
 for n in range(20):
  tool=p.locator('[data-v13-type=shape][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.press('Enter')
  wait(lambda:len((page_at(pgb) or {}).get('visualObjects',[]))==n+2)
  p.locator('[data-pb-storage-state=saved]').wait_for()
 save_return();b_model=page_at(pgb)
 assert len(a_model['visualObjects'])==1 and len(b_model['visualObjects'])==21
 def title(pid):
  w=catalog();return w['activeWorkspaceName'] if w['activeWorkspaceId']==pid else next(x['name'] for x in w['projectWorkspaces'] if x['id']==pid)
 def models_intact():
  assert page_at(pg)==a_model and page_at(pgb)==b_model


 import statistics
 measurements=[]
 for i,(pid,name,expected_page,marker,label) in enumerate([(ida,a_name,pg,markA,'small'),(idb,'QA Portfolio B',pgb,markB,'larger')]*5):
  row=p.locator(f'tr[data-row-key="{pid}"]');link=row.locator('.pb-project-link');card=row.locator('xpath=following-sibling::tr[1]').locator('.v223-pf-item:visible')
  if not card.count() or not card.first.is_visible():link.click()
  expect(card).to_have_count(1);button=card.get_by_role('button',name='Open',exact=True);expect(button).to_be_visible()
  t=time.perf_counter();button.press('Enter')
  wait(lambda:catalog().get('activeWorkspaceId')==pid)
  article=canvas.locator(f'article[data-v13-page-id="{expected_page}"]:visible');expect(article).to_be_visible()
  expect(article.get_by_text(marker,exact=True)).to_be_visible()
  p.locator('[data-pb-storage-state=saved]').wait_for()
  elapsed=round((time.perf_counter()-t)*1000,3);models_intact()
  model=page_at(expected_page);measurements.append({'trial':i//2+1,'size':label,'objectCount':len(model['visualObjects']),'payloadBytes':len(json.dumps(model,ensure_ascii=False).encode()),'openMs':elapsed,'samePage':True})
  print('OPEN MEASURED',measurements[-1],flush=True)
  if i<2:p.screenshot(path=str(out/f'{label}-project.png'))
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').press('Enter')
  p.locator('[data-pb-storage-state=saved]').wait_for()
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 stats={}
 for label in ['small','larger']:
  vals=[m['openMs'] for m in measurements if m['size']==label];stats[label]={'n':len(vals),'medianMs':statistics.median(vals),'minMs':min(vals),'maxMs':max(vals)}
 proof={'task':'DQA-182','version':'V771','scope':'Actual two new synthetic projects with 1 and 21 objects, 5 paired open trials each same Chromium EN session, from visible Open activation until intended page+marker+saved state. Exact page models after every trial and SQLite integrity. Not a production or large portfolio benchmark.','measurements':measurements,'summary':stats,'sourceExact':True,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'open-performance-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print('OPEN PERFORMANCE VERIFIED',stats,flush=True);b.close()
