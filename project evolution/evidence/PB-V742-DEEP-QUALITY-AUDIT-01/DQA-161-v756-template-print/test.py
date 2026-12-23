import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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
 p.goto(origin+'/');expect(p.get_by_text('V756',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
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
 tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.click();obj=canvas.locator('[data-v13-object-id].v13-editable:visible').first
 obj.dblclick();editor=canvas.locator('textarea[data-v18-inline-editor]:visible')
 expect(editor).to_be_visible();editor.fill('QA TEMPLATE 756 متن قالب');editor.press('Control+Enter')
 p.screenshot(path=str(out/'template-edit-en.png'))
 p.get_by_role('button',name='Save and return',exact=True).press('Enter');expect(lib).to_be_visible(timeout=12000)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 end=time.monotonic()+12
 while time.monotonic()<end:
  after=counts()
  if after[3]==before[3]+1:break
  p.wait_for_timeout(100)
 assert after==[before[0],before[1],before[2],before[3]+1],(before,after)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
  template=next(t for t in w['templates'] if t['name']=='QA Template شمارنده')
  assert len(template['objects'])==1 and template['objects'][0]['text']=='QA TEMPLATE 756 متن قالب'
  assert w['templates']==w['globalTemplates']['templates']

 card=lib.get_by_text('QA Template شمارنده',exact=True).first
 expect(card).to_be_visible()
 edit=p.locator(f'[data-v137-action=open-template][data-v137-id="{template["id"]}"]:visible')
 if not edit.count():
  card.dblclick()
 else:edit.first.click()
 expect(canvas).to_be_visible(timeout=15000)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()
 import fitz
 from PIL import Image,ImageChops
 records=[];images=[]
 for lang in ['en','fa']:
  en=lang=='en'
  if not en:p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter')
  dlg=p.get_by_role('dialog',name='Print preview' if en else 'پیش‌نمایش چاپ',exact=True);expect(dlg).to_be_visible()
  expect(dlg.get_by_text('QA TEMPLATE 756 متن قالب',exact=True).first).to_be_visible()
  expect(dlg.locator('article[data-v13-page-id]')).to_have_count(1)
  p.screenshot(path=str(out/f'{lang}-template-preview.png'))
  inv=p.evaluate('window.__pbTestPrintInvocations')
  printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if en else 'چاپ / PDF',exact=True).first
  printer.click()
  warning=p.get_by_text(re.compile('print preflight warning|continue printing' if en else 'هشدار پیش‌بررسی چاپ.*با این وضعیت چاپ ادامه',re.I)).last
  deadline=time.monotonic()+16
  while time.monotonic()<deadline and p.evaluate('window.__pbTestPrintInvocations')==inv:
   if warning.is_visible():
    btn=p.get_by_role('dialog').last.get_by_role('button',name='Confirm' if en else 'تأیید',exact=True)
    if btn.is_visible():btn.click()
   p.wait_for_timeout(100)
  assert p.evaluate('window.__pbTestPrintInvocations')==inv+1
  pdf=out/f'{lang}-template.pdf';live=p.locator('body > #v37-print-snapshot.pb-standalone-print');expect(live).to_have_count(1)
  p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True)
  p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  dlg.get_by_role('button',name=re.compile('^Close' if en else '^بستن')).last.click();expect(dlg).not_to_be_visible()
  assert dbhash()==frozen
  with fitz.open(pdf) as doc:
   assert len(doc)==1
   page=doc[0];txt=page.get_text()
   print(lang,'PDF TEXT',repr(txt),'SIZE',page.rect,flush=True)
   assert 'QA TEMPLATE 756' in txt,txt
   png=out/f'{lang}-template-pdf.png';page.get_pixmap().save(png);images.append(Image.open(png).convert('RGB'))
   records.append({'locale':lang,'pdfSha256':hashlib.sha256(pdf.read_bytes()).hexdigest(),'pagePoints':[page.rect.width,page.rect.height],'extractedText':txt,'sqliteExact':True})
 assert ImageChops.difference(*images).getbbox() is None and not errors and not natives
 (out/'template-print-proof.json').write_text(json.dumps({'version':'V756','records':records,'templateId':template['id'],'pixelIdentical':True,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS TEMPLATE PRINT',flush=True);b.close()
