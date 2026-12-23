import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve();assert origin=='http://127.0.0.1:19256' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
name=os.environ['PB_BROWSER'];assert name in ['chromium','firefox','webkit']
rows=[];errors=[];dialogs=[]
routes={'dashboard':None,'v137library':'group-file','v76projects':'group-file','image-library':'group-actions','v93styles':'group-actions','v353components':'group-actions','library':'group-actions','settings':'group-actions','nsp-component-editor':'group-actions','graphics-diagnostics':'group-actions','v355-data-profiles':'group-actions','editorial-sections':'group-catalog-structure'}
def save():(out/f'{name}-proof.json').write_text(json.dumps({'version':'V748','browser':browser.version,'scope':'Real browser localhost with fresh SQLite, all 12 main routes at responsive widths 390 and 740, EN/FA and Side/Top, actual drawer; exact no DB mutation for mere navigation and selection. Not full functional browser coverage.','cases':rows,'pageErrors':errors,'nativeDialogs':dialogs},ensure_ascii=False,indent=2)+'\n')
with sync_playwright() as pw:
 kw={'headless':True,'timeout':30000}
 if name=='chromium':kw.update(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 browser=getattr(pw,name).launch(**kw)
 ctx=browser.new_context(viewport={'width':1920,'height':1080},reduced_motion='reduce')
 ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(dialogs.append(a.type),a.dismiss()));p.set_default_timeout(12000)
 responses=[];console=[]
 p.on('response',lambda r:responses.append({'url':r.url,'status':r.status}) if r.url.startswith(origin) else None)
 p.on('console',lambda m:console.append({'type':m.type,'text':m.text[:500]}))
 p.goto(origin+'/');expect(p.get_by_text('V748',exact=True).first).to_be_visible(timeout=30000)
 try:p.locator('[data-pb-storage-state=saved]').wait_for(timeout=30000)
 except Exception:
  state={'browser':browser.version,'text':p.locator('.pb-app').inner_text()[:10000],'console':console,'errors':errors,'responses':responses,'storage':p.locator('[data-pb-storage-state]').evaluate_all('els=>els.map(e=>({state:e.dataset.pbStorageState,text:e.textContent}))')}
  (out/f'{name}-startup-diagnostic.json').write_text(json.dumps(state,ensure_ascii=False,indent=2)+'\n');p.screenshot(path=str(out/f'{name}-startup-diagnostic.png'));print(state,flush=True);raise
 frozen=dbhash()
 def layout(lang,mode):
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')==mode:return
  p.get_by_role('button',name='Appearance' if lang=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible();dlg.locator(f'input[value={mode}]').check();expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',mode);dlg.locator(f'input[value={mode}]').press('Escape');expect(dlg).not_to_be_visible()
 labels={
 'dashboard':('Portfolio dashboard','داشبورد پورتفولیو'),
 'v137library':('Template designer','طراحی قالب‌ها'),
 'v76projects':('Projects and portfolios','پروژه‌ها و پورتفولیوها'),
 'image-library':('Image library','کتابخانه تصاویر'),
 'v93styles':('Central style library','کتابخانه استایل مرکزی'),
 'v353components':('My components','کامپوننت‌های من'),
 'library':('Work research library','کتابخانهٔ پژوهش'),
 'settings':('Settings and backup','تنظیمات و پشتیبان‌گیری'),
 'nsp-component-editor':('Component Editor','ویرایشگر کامپوننت'),
 'graphics-diagnostics':('Graphics diagnostics','مرکز عیب‌یابی گرافیک'),
 'v355-data-profiles':('Queries','کوئری‌ها'),
 'editorial-sections':('NSP Catalog Sections','سکشن‌های کاتالوگ NSP')}
 def group_title(nav,group):
  return nav.locator(f'.ant-menu-submenu-title[data-menu-id$="-{group}"]:visible').first

 for width,height in [(390,844),(740,900)]:
  p.set_viewport_size({'width':width,'height':height})
  if p.locator('[data-pb-runtime-host]').get_attribute('dir')=='rtl':p.keyboard.press('Alt+Shift+L')
  for lang in ['en','fa']:
   if lang=='fa':p.keyboard.press('Alt+Shift+L')
   expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if lang=='en' else 'rtl')
   for mode in ['side','top']:
    layout(lang,mode)
    trigger=p.get_by_role('button',name='Show menu' if lang=='en' else 'نمایش منو',exact=True)
    expect(trigger).to_be_visible()
    expect(p.locator('.pb-sidebar:visible,.pb-top-menu:visible')).to_have_count(0)
    drawer=p.locator('.pb-navigation-drawer:visible')
    # Explicit Escape dismissal separately with focus restoration.
    trigger.click();expect(trigger).to_have_attribute('aria-expanded','true')
    expect(drawer).to_be_visible();p.keyboard.press('Escape')
    expect(trigger).to_have_attribute('aria-expanded','false');expect(drawer).to_have_count(0,timeout=10000)
    expect(trigger).to_be_focused(timeout=10000)
    for route,group in routes.items():
     print('BEGIN',name,width,lang,mode,route,flush=True)
     try:
      trigger.click();expect(trigger).to_have_attribute('aria-expanded','true');expect(drawer).to_be_visible()
      nav=drawer.locator('.ant-menu-root:visible');expect(nav).to_be_visible()
      route_filter=f'[data-menu-id$="-{route}"]'+(':not([data-menu-id$="-image-library"])' if route=='library' else '')
      leaf=nav.locator(f'[role=menuitem]{route_filter}:visible')
      if group and not leaf.count():group_title(nav,group).click()
      expect(leaf).to_have_count(1);expect(leaf).to_be_visible();leaf.click()
      expect(trigger).to_have_attribute('aria-expanded','false')
      expect(drawer).to_have_count(0,timeout=10000)
      dest=p.locator('.pb-content').get_by_text(labels[route][lang=='fa'],exact=True);expect(dest.first).to_be_visible(timeout=15000)
      p.locator('[data-pb-storage-state=saved]').wait_for()
      geom=p.evaluate("()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth})")
      rec={'browser':name,'width':width,'height':height,'lang':lang,'mode':mode,'route':route,'expectedDestination':labels[route][lang=='fa'],'renderedText':p.locator('.pb-content').inner_text()[:400],'sqliteExact':dbhash()==frozen,'drawerClosed':True,'geometry':geom}
      rows.append(rec);save();print(rec,flush=True)
      if route in ['v76projects','settings','v355-data-profiles','library']:p.screenshot(path=str(out/f'{name}-{width}-{lang}-{mode}-{route}.png'))
      assert rec['sqliteExact'] and geom['documentWidth']<=width+1 and geom['bodyWidth']<=width+1 and not errors and not dialogs,rec
     except Exception:
      p.screenshot(path=str(out/f'{name}-{width}-{lang}-{mode}-{route}-failure.png'))
      print('STATE',p.locator('.pb-content').inner_text()[:500],flush=True);raise
 assert len(rows)==96
 save();browser.close()
