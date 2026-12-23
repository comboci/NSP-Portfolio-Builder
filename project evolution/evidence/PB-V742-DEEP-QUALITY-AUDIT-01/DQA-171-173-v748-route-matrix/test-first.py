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
def save():(out/f'{name}-proof.json').write_text(json.dumps({'version':'V748','browser':browser.version,'scope':'Real browser localhost with fresh SQLite, actual all known main routes across EN/FA & Side/Top; exact no DB mutation for mere navigation and selection. Not full functional browser coverage.','cases':rows,'pageErrors':errors,'nativeDialogs':dialogs},ensure_ascii=False,indent=2)+'\n')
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
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L')
  expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if lang=='en' else 'rtl')
  for mode in ['side','top']:
   layout(lang,mode)
   for route,group in routes.items():
    nav=p.locator('.pb-sidebar .ant-menu-root:visible' if mode=='side' else '.pb-top-menu .ant-menu-root:visible')
    leaf=p.locator(f'[role=menuitem][data-menu-id$="-{route}"]:visible')
    if not leaf.count() and group:
     title=nav.locator(f'[role=menuitem][data-menu-id$="-{group}"]:visible')
     if not title.count():title=nav.locator(f'.ant-menu-submenu-title[data-menu-id$="-{group}"]:visible')
     expect(title).to_be_visible();title.click()
    expect(leaf.first).to_be_visible();leaf.first.click()
    # Ant submenu popup may close. The active group or leaf remains selected.
    p.locator('[data-pb-storage-state=saved]').wait_for()
    rendered=p.locator('.pb-content').inner_text()[:400]
    # Check route membership in selected Ant item, including selection inside a collapsed group.
    selected=p.locator(f'.ant-menu-item-selected[data-menu-id$="-{route}"]')
    if not selected.count() and group and mode=='top':
     title=nav.locator(f'[role=menuitem][data-menu-id$="-{group}"]:visible')
     if title.count():title.click()
     selected=p.locator(f'.ant-menu-item-selected[data-menu-id$="-{route}"]')
    found=bool(selected.count())
    rec={'lang':lang,'mode':mode,'route':route,'selected':found,'renderedText':rendered,'sqliteExact':dbhash()==frozen}
    rows.append(rec);save();print(rec,flush=True)
    if not found or not rec['sqliteExact']:p.screenshot(path=str(out/f'{name}-candidate-{lang}-{mode}-{route}.png'))
    if route in ['v76projects','settings','v355-data-profiles','editorial-sections']:p.screenshot(path=str(out/f'{name}-{lang}-{mode}-{route}.png'))
    assert found and rec['sqliteExact'] and rendered.strip() and not errors and not dialogs,rec
    if mode=='top':p.keyboard.press('Escape')
 assert len(rows)==48
 save();browser.close()
