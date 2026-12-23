import os,json,sqlite3,hashlib,time,re,io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18847' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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
 errors=[];natives=[];answers=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 def onDialog(d):
  natives.append({'type':d.type,'message':d.message,'default':d.default_value})
  if not answers:d.dismiss();return
  reply=answers.pop(0)
  if reply is None:d.dismiss()
  else:d.accept(reply)
 p.on('dialog',onDialog)
 main=p.locator('main.pb-content')
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').press('Enter')
 r=p.locator('.pb-project-link').first;expect(r).to_be_visible()
 if not p.get_by_role('button',name='Open',exact=True).count():r.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 existingPage=p.locator('[data-v13-canvas-host] article[data-v13-page-id]:visible').first.get_attribute('data-v13-page-id')
 btn=root.locator('[role="menuitem"][data-menu-id$="-nsp-component-editor"]:visible')
 btn.press('Enter')
 header=main.get_by_role('heading',name='Component Editor',exact=True)
 expect(header).to_be_visible()
 source=main.get_by_role('row').filter(has_text=re.compile('Hotel Names')).first
 expect(source).to_be_visible()
 oldSource=source.inner_text()
 dupe=source.get_by_role('button',name='Duplicate',exact=True)
 def state():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])

 before=state();frozen=dbhash();records=[]
 for locale,caption,cancelLabel in [('en','Duplicate name:','Cancel'),('fa','نام نسخهٔ تکثیرشده:','انصراف')]:
  if locale=='fa':
   p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  button=main.get_by_role('row').filter(has_text=re.compile('Hotel Names' if locale=='en' else 'نام هتل')).first.get_by_role('button',name='Duplicate' if locale=='en' else 'تکثیر',exact=True)
  expect(button).to_be_visible()
  button.press('Enter');field=p.get_by_role('textbox',name=caption,exact=True);expect(field).to_be_visible()
  dlg=p.get_by_role('dialog').filter(has=field);expect(dlg).to_be_visible()
  initial=field.input_value();assert initial==('Hotel Names — Copy' if locale=='en' else 'نام هتل‌ها ـ کپی')
  p.screenshot(path=str(out/f'{locale}-prompt-default.png'))
  field.fill('QA reserved پیش‌نویس لغوشده')
  p.screenshot(path=str(out/f'{locale}-prompt-draft.png'))
  p.keyboard.press('Escape');expect(dlg).not_to_be_visible();assert dbhash()==frozen and state()==before
  button.press('Enter');field=p.get_by_role('textbox',name=caption,exact=True);expect(field).to_have_value(initial)
  dlg=p.get_by_role('dialog').filter(has=field)
  field.fill('');field.press('Enter')
  # Empty input must not create or mutate a component. Capture actual visible validation.
  p.wait_for_timeout(400)
  assert dbhash()==frozen and state()==before
  p.screenshot(path=str(out/f'{locale}-prompt-empty.png'))
  if dlg.is_visible():
   dlg.get_by_role('button',name=cancelLabel,exact=True).click()
  else:
   # Error notification is non-mutating; any dialog with explicit dismissal must be closed.
   if p.get_by_role('dialog').count():
    p.keyboard.press('Escape')
  assert dbhash()==frozen and state()==before
  records.append({'locale':locale,'initial':initial,'escapeExact':True,'emptyExact':True})

 # Authored name is never translated; only the generated copy suffix changes.
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 source=main.get_by_role('row').filter(has_text=re.compile('Hotel Names')).first
 source.get_by_role('button',name='Duplicate',exact=True).press('Enter')
 custom='QA نام هتل Hotel Names';f=p.get_by_role('textbox',name='Duplicate name:',exact=True)
 f.fill(custom);f.press('Enter')
 deadline=time.monotonic()+15
 while time.monotonic()<deadline and not any(x['name']==custom for x in state()['customComponents']):p.wait_for_timeout(50)
 record=next(x for x in state()['customComponents'] if x['name']==custom)
 p.locator('[data-pb-storage-state=saved]').wait_for();protected=dbhash();model=state()
 for locale,caption,suffix,dupeLabel in [('en','Duplicate name:',' — Copy','Duplicate'),('fa','نام نسخهٔ تکثیرشده:',' ـ کپی','تکثیر')]:
  if locale=='fa':
   p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  row=main.locator(f'[data-nsp-def-row="{record["id"]}"]')
  row.get_by_role('button',name=dupeLabel,exact=True).press('Enter')
  f=p.get_by_role('textbox',name=caption,exact=True);expect(f).to_have_value(custom+suffix)
  p.screenshot(path=str(out/f'{locale}-custom-prompt-default.png'))
  p.keyboard.press('Escape');expect(f).not_to_be_visible()
  assert dbhash()==protected and state()==model
  records.append({'locale':locale,'customDefault':custom+suffix,'customNamePreserved':True,'sqliteExact':True})
 assert not natives and not errors
 proof={'task':'DQA-F031','version':'V770','records':records,'sqliteExact':True,'sourceExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'component-prompt-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
 print('COMPONENT PROMPT VERIFIED',records,flush=True);b.close()
