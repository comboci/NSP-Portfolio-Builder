import os,json,sqlite3,hashlib,time,re,io,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image,ImageDraw,ImageChops
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def page_at(pid):
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone();assert row
  return json.loads(row[0]) if row[0] else next(x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pid)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 printDoc={'html':None}
 def route(r):
  url=r.request.url
  if url==origin+'/dqa-host':return r.fulfill(status=200,content_type='text/html',body=(out/'host-out/index.html').read_text())
  if url.startswith(origin+'/dqa-host-assets/assets/'):
   f=out/'host-out/assets'/url.split('/')[-1];assert f.is_file() and f.parent==out/'host-out/assets'
   return r.fulfill(status=200,content_type='text/javascript',body=f.read_bytes())
  if url==origin+'/qa-print':
   assert printDoc['html'];return r.fulfill(status=200,content_type='text/html',body=printDoc['html'])
  if url.startswith(origin+'/'):return r.continue_()
  r.abort()
 c.route('**/*',route)
 p=c.new_page();p.set_default_timeout(15000);errors=[];natives=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.message),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V756',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for()
 p.on('console',lambda m:print('CONSOLE',m.type,m.text[:500],flush=True) if m.type in ['error','warning'] else None)
 def nav(name):
  assert p.evaluate('(name)=>window.qa.handle.navigate(name)',name) is True
 def wait(pred):
  end=time.monotonic()+20
  while time.monotonic()<end:
   if pred():return
   p.wait_for_timeout(100)
  raise AssertionError('condition not persisted')
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 for _ in range(root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible').count()):
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 fixture=out/'synthetic-embedded.zip';expected=json.loads((out/'synthetic-source.json').read_text());data=json.loads((out/'synthetic-project.json').read_text())
 assert hashlib.sha256(fixture.read_bytes()).hexdigest()==expected['zipSHA']
 imageSHA=expected['imageSHA'];page1,page2=expected['pageIds'];imageId=expected['imageId'];lineId=expected['lineId']
 opener=p.get_by_role('button',name='Open a JSON or ZIP project file',exact=True);expect(opener).to_be_visible()
 with p.expect_response(lambda r:'/api/v1/transport/zip/import' in r.url) as resp:
  with p.expect_file_chooser() as fc:opener.click()
  fc.value.set_files(fixture)
 assert resp.value.status==200,resp.value.status
 print('SYNTHETIC ZIP HTTP200',flush=True)
 p.wait_for_timeout(1500);print('POSTIMPORT',p.locator('body').inner_text()[-1800:],flush=True);p.screenshot(path=str(out/'postimport.png'))
 link=p.get_by_role('button',name='QA Embedded PDF fixture',exact=True);expect(link).to_be_visible(timeout=30000)
 if not p.get_by_role('button',name='Open',exact=True).count():link.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 canvas=p.locator('[data-v13-canvas-host]');expect(canvas.locator(f'article[data-v13-page-id="{page1}"]:visible')).to_be_visible(timeout=30000)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 models={i:page_at(i) for i in [page1,page2]}
 for before in data['project']['data']['portfolios'][0]['pages']:
  after=models[before['id']];assert after['pageStyleOverrides']==before['pageStyleOverrides']
  objs={x['id']:x for x in after['visualObjects']};assert set(objs)=={x['id'] for x in before['visualObjects']}
  for a in before['visualObjects']:
   assert all(objs[a['id']].get(k)==a[k] for k in ['x','y','w','h','type'])
 assert canvas.get_by_role('img',name='QA asymmetric image.png',exact=True).count()==1
 assert (db.parent.parent/'assets'/imageSHA[:2]/(imageSHA+'.png')).read_bytes() and hashlib.sha256((db.parent.parent/'assets'/imageSHA[:2]/(imageSHA+'.png')).read_bytes()).hexdigest()==imageSHA
 p.goto(origin+'/dqa-host');p.wait_for_function('window.qa?.handle != null',timeout=30000);expect(p.get_by_text('V756',exact=True).first).to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for()
 nav('v76projects');link=p.get_by_role('button',name='QA Embedded PDF fixture',exact=True);expect(link).to_be_visible();link.click()
 p.get_by_role('button',name='Open',exact=True).first.click();expect(canvas.locator(f'article[data-v13-page-id="{page1}"]:visible')).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=digest()
 records={}
 def capture(lang):
  en=lang=='en'
  trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter');dlg=p.get_by_role('dialog',name='Print preview' if en else 'پیش‌نمایش چاپ',exact=True);expect(dlg).to_be_visible()
  for marker in ['QA-EMBED-A5','QA-EMBED-A3']:expect(dlg.get_by_text(marker,exact=True).first).to_be_visible()
  p.screenshot(path=str(out/f'{lang}-embedded-preview.png'))
  before=p.evaluate('window.qa.printCalls.length')
  printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if en else 'چاپ / PDF',exact=True).first
  printer.click()
  warning=p.get_by_text(re.compile('print preflight warning|continue printing' if en else 'هشدار پیش‌بررسی چاپ.*با این وضعیت چاپ ادامه',re.I)).last
  deadline=time.monotonic()+25
  while time.monotonic()<deadline and p.evaluate('window.qa.printCalls.length')==before:
   if warning.is_visible():p.get_by_role('dialog').last.get_by_role('button',name='Confirm' if en else 'تأیید',exact=True).click()
   p.wait_for_timeout(80)
  assert p.evaluate('window.qa.printCalls.length')==before+1
  snapshot=p.evaluate('()=>{const x=window.qa.printCalls.at(-1);return {html:x.html,styles:x.styles,detached:x.detached}}')
  assert snapshot['detached'] and p.locator('body > #v37-print-snapshot.pb-standalone-print').count()==0
  (out/f'{lang}-snapshot.html').write_text(snapshot['html']);(out/f'{lang}-snapshot.css').write_text(snapshot['styles'])
  for direction in ['ltr','rtl']:
   p.evaluate('(dir)=>document.documentElement.dir=dir',direction)
   assert p.locator('[data-pb-runtime-host]').get_attribute('dir')==('ltr' if en else 'rtl')
   printDoc['html']=f'<!doctype html><html dir="{direction}"><head><meta charset="UTF-8"><style>{snapshot["styles"]}</style></head><body class="v37-print-active"><div id="host-print-sentinel">SHOULD-NOT-PRINT</div>{snapshot["html"]}</body></html>'
   pdf=out/f'{lang}-{direction}-embedded.pdf'
   printpage=c.new_page();printpage.goto(origin+'/qa-print');printpage.emulate_media(media='print')
   printpage.locator('#v37-print-snapshot').wait_for();printpage.evaluate('()=>document.fonts.ready')
   assert printpage.locator('#host-print-sentinel').is_hidden()
   img=printpage.locator('#v37-print-snapshot img').first
   if img.count():img.evaluate('e=>e.decode()')
   geom=printpage.locator('#v37-print-snapshot').evaluate('el=>[...el.querySelectorAll("article.v13-document")].map(n=>({dir:n.dir,x:n.getBoundingClientRect().x,width:n.getBoundingClientRect().width}))')
   printpage.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True);printpage.close()
   info=subprocess.check_output(['pdfinfo','-f','1','-l','2',str(pdf)],text=True);assert re.search(r'^Pages:\s+2$',info,re.M),info
   for i,marker in enumerate(['QA-EMBED-A5','QA-EMBED-A3'],1):
    txt=subprocess.check_output(['pdftotext','-f',str(i),'-l',str(i),str(pdf),'-'],text=True);assert marker in txt and 'SHOULD-NOT-PRINT' not in txt
    subprocess.run(['pdftoppm','-f',str(i),'-l',str(i),'-r','72','-png','-singlefile',str(pdf),str(out/f'{lang}-{direction}-page-{i}')],check=True)
   records[f'{lang}-{direction}']={'geometry':geom,'sha256':hashlib.sha256(pdf.read_bytes()).hexdigest(),'pdfInfo':info}
   print(lang,direction,geom,flush=True)
  p.evaluate('window.qa.printCalls.at(-1).finished()')
  dlg.get_by_role('button',name=re.compile('^Close' if en else '^بستن')).last.click();expect(dlg).not_to_be_visible()
  assert digest()==frozen and all(page_at(k)==v for k,v in models.items())
 capture('en');p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');capture('fa')
 diff={}
 for key in ['en-rtl','fa-ltr','fa-rtl']:
  diff[key]=[ImageChops.difference(Image.open(out/f'en-ltr-page-{i}.png').convert('RGB'),Image.open(out/f'{key}-page-{i}.png').convert('RGB')).getbbox() for i in range(1,3)]
 (out/'embedded-pdf-proof.json').write_text(json.dumps({'version':'V756','scope':'disposable simulated embedded host callback, actual Chromium PDF','imageSHA':imageSHA,'imageId':imageId,'lineId':lineId,'models':models,'records':records,'diffs':diff,'sqliteExact':digest()==frozen,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('EMBEDDED PDF DIFF',diff,flush=True)
 assert all(all(x is None for x in v) for v in diff.values()),diff
 import fitz
 geometry={}
 for key in records:
  pdf=fitz.open(out/f'{key}-embedded.pdf')
  assert len(pdf)==2
  geometry[key]=[{'rect':list(page.rect),'images':[{'width':x['width'],'height':x['height'],'bbox':list(x['bbox'])} for x in page.get_image_info()],'paths':[{'type':x['type'],'rect':list(x['rect']),'color':x['color'],'items':len(x['items'])} for x in page.get_drawings()]} for page in pdf]
  assert len(geometry[key][0]['images'])==1 and not geometry[key][1]['images']
  assert any(x['color'] and x['items']>0 for x in geometry[key][1]['paths'])
 assert all(x==geometry['en-ltr'] for x in geometry.values())
 (out/'embedded-geometry-proof.json').write_text(json.dumps(geometry,ensure_ascii=False,indent=2)+'\n')
 assert not errors and not natives
 print('PASS EMBEDDED PDF FOUR-WAY',flush=True);b.close()
