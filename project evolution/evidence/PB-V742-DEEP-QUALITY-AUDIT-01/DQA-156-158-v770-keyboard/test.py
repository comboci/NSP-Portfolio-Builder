import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19070' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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

 errors=[];natives=[];observations=[];photos={}
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 main=p.locator('main.pb-content')
 host=p.locator('[data-pb-runtime-host]')
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()
 app=p.locator('.pb-app')
 root.locator('[role=menuitem][data-menu-id$="-settings"]:visible').press('Enter')
 p.locator('.pb-menu-appearance input[value=top]').check()
 expect(app).to_have_attribute('data-pb-main-menu-layout','top')
 top=p.locator('.pb-top-menu ul.ant-menu-root')
 host=p.locator('[data-pb-runtime-host]')
 routes=[('dashboard',None,'Dashboard','داشبورد'),('v137library','file','Template designer','طراحی قالب'),('v76projects','file','Projects and portfolios','پروژه‌ها و پورتفولیوها'),('image-library','actions','Image library','کتابخانه تصاویر'),('v93styles','actions','Central style library','کتابخانه استایل مرکزی'),('v353components','actions','My components','کامپوننت‌های من'),('library','actions','Work research library','کتابخانهٔ? پژوهش'),('settings','actions','Settings','تنظیمات'),('nsp-component-editor','actions','Component Editor','ویرایشگر کامپوننت'),('graphics-diagnostics','actions','Graphics diagnostics','عیب‌یابی گرافیک'),('v355-data-profiles','actions','Queries','کوئری‌ها'),('editorial-sections','catalog-structure','Sections','کاتالوگ')]
 obs=[];photos={}
 def shot(name):
  f=out/name;p.screenshot(path=str(f));photos[name]=hashlib.sha256(f.read_bytes()).hexdigest()
 def topItem(id):return top.locator(f'[role=menuitem][data-menu-id$="-{id}"]:visible')
 def popupLeaf(id):return p.locator(f'.ant-menu-submenu-popup:visible [role=menuitem][data-menu-id$="-{id}"]:visible').last

 def active():
  return p.evaluate("""()=>{let a=document.activeElement;while(a?.shadowRoot?.activeElement)a=a.shadowRoot.activeElement;return {id:a?.getAttribute('data-menu-id'),role:a?.getAttribute('role'),text:a?.textContent?.trim().slice(0,120)}}""")
 for lang,dir in [('en','ltr'),('fa','rtl')]:
  if lang=='fa':p.keyboard.press('Alt+Shift+L')
  expect(host).to_have_attribute('dir',dir)
  dashboard=topItem('dashboard');file=topItem('group-file');actions=topItem('group-actions')
  dashboard.focus()
  navkey='ArrowRight' if lang=='en' else 'ArrowLeft'
  p.keyboard.press(navkey);p.wait_for_timeout(150)
  first=active();obs.append({'locale':lang,'step':navkey,'actual':first,'pass':bool(first['id'] and first['id'].endswith('-group-file'))})
  file.focus();p.keyboard.press('ArrowDown');p.wait_for_timeout(300)
  a=active();opened=file.get_attribute('aria-expanded')=='true';obs.append({'locale':lang,'step':'ArrowDown opens and focuses leaf','actual':a,'expanded':opened,'pass':opened and bool(a['id'] and a['id'].endswith('-v137library'))})
  if not opened:file.click()
  shot(lang+'-keyboard-open-file.png')
  leaf=popupLeaf('v137library');expect(leaf).to_be_visible();leaf.focus()
  p.keyboard.press('ArrowDown');p.wait_for_timeout(150);a=active();obs.append({'locale':lang,'step':'next leaf','actual':a,'pass':bool(a['id'] and a['id'].endswith('-v76projects'))})
  p.keyboard.press('Escape');p.wait_for_timeout(250);a=active();opened=file.get_attribute('aria-expanded')=='true';obs.append({'locale':lang,'step':'Escape closes/focus group','actual':a,'expanded':opened,'pass':not opened and bool(a['id'] and a['id'].endswith('-group-file'))})
  if opened:file.click()
  actions.focus();p.keyboard.press('Enter');p.wait_for_timeout(250);a=active();opened=actions.get_attribute('aria-expanded')=='true';obs.append({'locale':lang,'step':'Enter opens group','actual':a,'expanded':opened,'pass':opened})
  if opened:actions.click()
  file.focus();p.keyboard.press('ArrowDown');p.wait_for_timeout(300)
  firstLeaf=popupLeaf('v137library');expect(firstLeaf).to_be_focused()
  p.keyboard.press('Enter');expect(main.get_by_role('heading',name=re.compile('Template designer' if lang=='en' else 'طراحی قالب',re.I)).first).to_be_visible()
  obs.append({'locale':lang,'step':'Enter template route','pass':True})
  dashboard.focus();p.keyboard.press('End');p.wait_for_timeout(100);a=active();obs.append({'locale':lang,'step':'End last group','actual':a,'pass':bool(a['id'] and a['id'].endswith('-group-catalog-structure'))})
  p.keyboard.press('Home');p.wait_for_timeout(100);a=active();obs.append({'locale':lang,'step':'Home dashboard','actual':a,'pass':bool(a['id'] and a['id'].endswith('-dashboard'))})
  dashboard.focus();p.keyboard.press('Enter');p.wait_for_timeout(250)
  visible=main.get_by_role('heading',name=re.compile('Dashboard' if lang=='en' else 'داشبورد',re.I)).first.is_visible()
  obs.append({'locale':lang,'step':'Enter dashboard','pass':visible})
  # Additional actual outside click and Appearance dialog focus-return.
  file.click();expect(file).to_have_attribute('aria-expanded','true')
  main.get_by_role('heading',name=re.compile('Dashboard' if lang=='en' else 'داشبورد',re.I)).first.click()
  expect(file).to_have_attribute('aria-expanded','false')
  obs.append({'locale':lang,'step':'outside click closes','pass':True})
  settings=p.get_by_role('button',name='Appearance' if lang=='en' else 'ظاهر',exact=True)
  for attempt in range(5):
   settings.click();dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
   before=active()
   actual=p.evaluate('''()=>{const h=document.getElementById("portfolio-root"),a=h.shadowRoot.activeElement;return {tag:a?.tagName,html:a?.outerHTML?.slice(0,400),doc:document.activeElement?.id}}''')
   p.keyboard.press('Escape');p.wait_for_timeout(350)
   closed=not dlg.is_visible();print('EARLY',lang,attempt,closed,actual,flush=True)
   if not closed:
    shot(lang+f'-early-failure-{attempt}.png');p.keyboard.press('Escape');expect(dlg).not_to_be_visible()
   expect(settings).to_be_focused()
   obs.append({'locale':lang,'step':'appearance early escape restores focus','pass':closed,'earlyEscapeClosed':closed,'attempt':attempt+1,'before':before})
  settings.click();dlg=p.get_by_role('dialog').last
  selected=dlg.get_by_role('radio',name='Top Menu' if lang=='en' else 'منوی بالایی',exact=True)
  expect(selected).to_be_checked();expect(selected).to_be_focused()
  expect(dlg.get_by_role('button',name='Close' if lang=='en' else 'بستن',exact=True)).to_be_visible()
  shot(lang+'-appearance-selected-focus.png')
  p.keyboard.press('Escape');expect(dlg).not_to_be_visible();expect(settings).to_be_focused()
  obs.append({'locale':lang,'step':'appearance checked radio focus and localized close','pass':True})
  assert dbhash()==frozen
  shot(lang+'-keyboard-diagnostic.png')
  print(obs,flush=True)
 assert not errors and not natives
 (out/'keyboard.json').write_text(json.dumps({'task':'DQA-156-158','version':'V770','observations':obs,'photos':photos,'browser':b.version},ensure_ascii=False,indent=2))
 assert all(o['pass'] for o in obs),obs
