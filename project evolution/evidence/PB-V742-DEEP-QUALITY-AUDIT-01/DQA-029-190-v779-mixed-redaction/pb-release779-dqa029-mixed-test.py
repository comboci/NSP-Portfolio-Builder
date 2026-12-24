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
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V779',exact=True).first).to_be_visible(timeout=30000)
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


 tool=p.locator('[data-v13-type=shape][data-v13-action=add]:visible')
 if not tool.count():dock('toolbox')
 tool.first.click();first=snap(lambda d:len(d['visualObjects'])==1)
 p.get_by_role('button',name='Add page',exact=True).first.click()
 matcher=p.locator('[data-v85-page]:visible')
 expect(matcher).to_have_count(2)
 page2=matcher.nth(1).get_attribute('data-v85-page')
 assert page2!=pg and page2
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row
   if row[0]:return json.loads(row[0])
   return next(x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pid)
 second=page_at(page2)
 assert second.get('pbDefaultName')
 matcher.first.click()
 expect(canvas.locator('article[data-v13-page-id="'+pg+'"]:visible')).to_have_count(1)

 def thumb(id):return p.locator('.v85-page-item[data-v85-page="'+id+'"]:visible')
 def action(id,mode):
  thumb(id).click(button='right',position={'x':14,'y':14})
  p.locator('[data-pb-page-command="'+mode+'"]:visible').click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()


 records=[]
 def catalog():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def order():
  w=catalog();return [x['id'] for x in next(y for y in w['portfolios'] if y['id']==w['activePortfolioId'])['pages']]
 def wait(pred):
  until=time.monotonic()+15
  while time.monotonic()<until:
   if pred():return
   p.wait_for_timeout(80)
  raise AssertionError(('wait failed',order()))
 def save(label,extra=None):
  records.append({'step':label,'order':order(),'data':extra});(out/'page-lifecycle-proof.json').write_text(json.dumps({'version':'V779','browser':b.version,'records':records,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
  p.screenshot(path=str(out/(label+'.png')))

 p.get_by_role('button',name='Add page',exact=True).first.click();expect(matcher).to_have_count(3)
 page3=matcher.nth(2).get_attribute('data-v85-page');wait(lambda:order()==[pg,page2,page3])
 def format(id,group,value):
  if p.locator('[data-pb-page-group]:visible').count():
   p.keyboard.press('Escape')
   expect(p.locator('[data-pb-page-group]:visible')).to_have_count(0)
  p.mouse.move(1050,600);p.wait_for_timeout(450)
  th=thumb(id);th.scroll_into_view_if_needed()
  trace=th.evaluate('el=>{const root=el.getRootNode();window.__qaContextTrace=[];const label=n=>n && n.nodeType===1?{tag:n.tagName,cls:String(n.className),id:n.id,page:n.dataset?.v85Page}:null;for(const type of ["pointerdown","mousedown","mouseup","contextmenu","click"]){root.addEventListener(type,e=>window.__qaContextTrace.push({type,target:label(e.target),path:e.composedPath().slice(0,6).map(label),x:e.clientX,y:e.clientY,prevented:e.defaultPrevented}),{capture:true,once:true});};return {rect:el.getBoundingClientRect().toJSON(),parent:el.parentElement.getBoundingClientRect().toJSON(),at14:label(root.elementFromPoint(el.getBoundingClientRect().left+14,el.getBoundingClientRect().top+14))}}')
  print('click target',id,group,trace,flush=True)
  th.click(button='right',position={'x':14,'y':14})
  print('context events',p.evaluate('window.__qaContextTrace'),flush=True)
  g=p.locator('[data-pb-page-group="'+group+'"]:visible')
  try:expect(g).to_be_visible(timeout=5000)
  except Exception:
   p.screenshot(path=str(out/f'context-{group}-failure.png'))
   print('context failure',group,p.locator('[role=menu]:visible').all_text_contents(),p.locator('[data-v85-page]:visible').count(),flush=True)
   raise
  g.click()
  opt=p.locator('[data-pb-page-command="'+group+'"][data-pb-page-value="'+value+'"]:visible');expect(opt).to_be_visible();opt.click()
  expect(p.locator('[data-pb-page-group]:visible')).to_have_count(0)
  p.wait_for_timeout(150)
 def pick(pid):
  thumb(pid).click();expect(canvas.locator(f'article[data-v13-page-id="{pid}"]:visible')).to_be_visible()
 def add_text(pid,marker):
  pick(pid);tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.press('Enter')
  article=canvas.locator(f'article[data-v13-page-id="{pid}"]:visible').first
  selected=article.locator('[data-v13-object-id].v13-is-selected').first;expect(selected).to_be_visible();oid=selected.get_attribute('data-v13-object-id')
  p.mouse.move(1050,600);p.wait_for_timeout(650)
  selected.dblclick();edit=article.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(marker);edit.press('Control+Enter')
  wait(lambda:any(x.get('text')==marker and x['id']==oid for x in page_at(pid)['visualObjects']))
 formats=[(pg,'A3','landscape','QA-A3-FIRST متن فارسی ۱۲۳'),(page2,'A4','portrait','QA-A4-SECOND فارسی English 456'),(page3,'A5','portrait','QA-A5-THIRD متن تست 789')]
 for pid,size,ori,marker in formats:
  pick(pid);style=page_at(pid).get('pageStyleOverrides',{})
  if size!='A4':format(pid,'paper',size);wait(lambda:page_at(pid).get('pageStyleOverrides',{}).get('paperSize')==size)
  if ori=='landscape':format(pid,'orientation',ori);wait(lambda:page_at(pid).get('pageStyleOverrides',{}).get('orientation')==ori)
  if pid==page3:
   format(pid,'writing-direction','ltr');wait(lambda:page_at(pid).get('pageStyleOverrides',{}).get('writingDirection')=='ltr')
  add_text(pid,marker)
 thumb(page3).locator('[data-v85-move="-1"]:visible').click();wait(lambda:order()==[pg,page3,page2])
 thumb(page3).locator('[data-v85-move="-1"]:visible').click();wait(lambda:order()==[page3,pg,page2])
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();models={x:page_at(x) for x in [pg,page2,page3]};expected_order=[page3,pg,page2]
 def do_pdf(lang):
  en=lang=='en';trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter');dlg=p.get_by_role('dialog',name='Print preview' if en else 'پیش‌نمایش چاپ',exact=True);expect(dlg).to_be_visible()
  for _,_,_,marker in formats:expect(dlg.get_by_text(marker,exact=True).first).to_be_visible()
  p.screenshot(path=str(out/f'{lang}-preview.png'))
  inv=p.evaluate('window.__pbTestPrintInvocations');printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if en else 'چاپ / PDF',exact=True).first
  printer.click()
  warning=p.get_by_text(re.compile('print preflight warning|continue printing' if en else 'هشدار پیش‌بررسی چاپ.*با این وضعیت چاپ ادامه',re.I)).last
  deadline=time.monotonic()+14
  while time.monotonic()<deadline and p.evaluate('window.__pbTestPrintInvocations')==inv:
   if warning.is_visible():p.get_by_role('dialog').last.get_by_role('button',name='Confirm' if en else 'تأیید',exact=True).click()
   p.wait_for_timeout(80)
  assert p.evaluate('window.__pbTestPrintInvocations')==inv+1
  live=p.locator('body > #v37-print-snapshot.pb-standalone-print');assert live.count()==1
  p.emulate_media(media='print')
  diagnostic=live.evaluate('el=>({rootDir:document.documentElement.dir,rootComputedDir:getComputedStyle(document.documentElement).direction,bodyDir:getComputedStyle(document.body).direction,snapshotDir:getComputedStyle(el).direction,pages:[...el.querySelectorAll(".v13-document")].map(n=>({dir:n.dir,x:n.getBoundingClientRect().x,width:n.getBoundingClientRect().width}))})')
  print(lang,'NATIVE',diagnostic,flush=True)
  assert diagnostic['rootComputedDir']==diagnostic['bodyDir']==diagnostic['snapshotDir']=='ltr' and all(x['x']==0 for x in diagnostic['pages'])
  assert diagnostic['rootDir']==('ltr' if en else 'rtl')
  assert [x['dir'] for x in diagnostic['pages']]==['ltr','rtl','rtl'],diagnostic
  pdf=out/(lang+'-mixed.pdf');p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True)
  p.emulate_media(media='screen');p.evaluate("window.dispatchEvent(new Event('afterprint'))");assert p.evaluate('getComputedStyle(document.documentElement).direction')==('ltr' if en else 'rtl');dlg.get_by_role('button',name=re.compile('^Close' if en else '^بستن')).last.click();expect(dlg).not_to_be_visible()
  assert dbhash()==frozen and all(page_at(x)==models[x] for x in models) and order()==expected_order
  return pdf
 files=[do_pdf('en')]
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 files.append(do_pdf('fa'))
 import subprocess
 from PIL import Image,ImageChops
 evidence={};images={}
 for f in files:
  info=subprocess.check_output(['pdfinfo','-f','1','-l','3',str(f)],text=True);print(info,flush=True)
  assert re.search(r'^Pages:\s+3$',info,re.M)
  sizes=[tuple(map(float,m)) for m in re.findall(r'Page\s+\d+ size:\s+([0-9.]+) x ([0-9.]+) pts',info)]
  expect_mm=[(148,210),(420,297),(210,297)]
  assert len(sizes)==3 and all(abs(pt*25.4/72-mm)<1.0 for size,expect_size in zip(sizes,expect_mm) for pt,mm in zip(size,expect_size)),sizes
  markers=['QA-A5-THIRD','QA-A3-FIRST','QA-A4-SECOND']
  for i,marker in enumerate(markers,1):
   txt=subprocess.check_output(['pdftotext','-f',str(i),'-l',str(i),str(f),'-'],text=True)
   assert marker in txt and all(other not in txt for other in markers if other!=marker),(i,txt)
   assert re.search(r'[\u0600-\u06ff]',txt),txt
   stem=out/f'{f.stem}-page-{i}';subprocess.run(['pdftoppm','-f',str(i),'-l',str(i),'-png','-r','72','-singlefile',str(f),str(stem)],check=True)
   images[f.stem,i]=Image.open(str(stem)+'.png').convert('RGB')
  evidence[f.name]={'pdfSha256':hashlib.sha256(f.read_bytes()).hexdigest(),'sizesPts':sizes,'markers':markers}
 diffs=[ImageChops.difference(images['en-mixed',i],images['fa-mixed',i]).getbbox() for i in range(1,4)]
 print('DIFFS',diffs,'ERRORS',errors,'NATIVE',natives,flush=True)
 assert all(x is None for x in diffs) and not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'mixed-pdf-proof.json').write_text(json.dumps({'version':'V779','browser':b.version,'files':evidence,'pixelDiffs':diffs,'sqliteExact':dbhash()==frozen,'order':expected_order,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS MIXED PAPER PDF',flush=True);b.close()
