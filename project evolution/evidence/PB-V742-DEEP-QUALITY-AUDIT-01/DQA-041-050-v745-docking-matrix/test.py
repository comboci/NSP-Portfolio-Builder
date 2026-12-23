import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19242' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
models=json.loads((out/'model.json').read_text());names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];transitions=[];errors=[];natives=[]
def save():
 (out/'browser-proof.json').write_text(json.dumps({'sourceSha':models['sourceSha'],'scope':'Pairwise initial layouts from synthetic saved preference fixture; live language and menu changes, tab and flyout clicks, separate real user operations; not exhaustive reachability.','cases':rows,'transitions':transitions,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='reduce')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V745',exact=True).first).to_be_visible(timeout=15000)
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('dir')!='ltr':p.keyboard.press('Alt+Shift+L')
  # If previously top, restore side via public Appearance.
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')=='top':layout('en','side')
  root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
  p.locator('[data-pb-storage-state=saved]').wait_for()
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  p.locator('.pb-project-link').first.click()
  p.get_by_role('button',name='Open',exact=True).first.click()
  if first:p.get_by_role('button',name='Add page',exact=True).first.click()
  expect(p.locator('[data-v13-canvas-host] article:visible').first).to_be_visible()
  expect(p.locator('[data-v16-panel]')).to_have_count(5)
 def layout(locale,val):
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')==val:return
  p.get_by_role('button',name='Appearance' if locale=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible()
  dlg.locator(f'input[value={val}]').check();expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',val)
  dlg.locator(f'input[value={val}]').press('Escape');expect(dlg).not_to_be_visible()
 def seed(classes):
  pref={'pinned':{i:classes[i].endswith('-pinned') for i in names},'side':{i:'right' if classes[i].startswith('right') else 'left' for i in names},'visible':{i:classes[i]!='hidden' for i in names},'activeBySide':{s:next((i for i in names if classes[i]==s+'-pinned'),None) for s in ['left','right']}}
  p.evaluate("([key,pref])=>{const s=JSON.parse(localStorage.getItem(key)||'{\"version\":4,\"profiles\":{}}');s.profiles.page=pref;localStorage.setItem(key,JSON.stringify(s));}",[key,pref])
  return pref
 def geom():
  return p.locator('[data-v16-panel]').evaluate_all("""els=>els.map(e=>{let b=e.getBoundingClientRect(),s=getComputedStyle(e),body=e.querySelector('.v16-panel-body');return {id:e.dataset.v16Panel,hidden:e.hidden,aria:e.getAttribute('aria-hidden'),inert:e.inert,pin:e.classList.contains('v16-is-pinned'),side:e.closest('[data-v16-side]')?.dataset.v16Side||e.closest('.v16-dock-side')?.dataset.v218Side||e.parentElement.parentElement.className,x:b.x,y:b.y,w:b.width,h:b.height,dir:getComputedStyle(body).direction}})""")
 def visible():return {x['id']:x for x in geom() if not x['hidden'] and x['w']>0}
 def click(id,kind):
  p.locator(f'[data-v16-{kind}="{id}"]:visible').click()
 def validate(index,lang,mode,classes,expected):
  g=visible();actual=set(g);ok=actual==set(expected) and all(x['dir']==('ltr' if lang=='en' else 'rtl') and x['aria']=='false' and not x['inert'] for x in g.values()) and dbhash()==frozen
  r={'index':index,'lang':lang,'layout':mode,'classes':classes,'expectedVisible':expected,'actual':g,'sqliteExact':dbhash()==frozen,'pass':ok};rows.append(r);save()
  if not ok: p.screenshot(path=str(out/f'fail-{index}-{lang}-{mode}.png'));print('FAIL',r,flush=True)
  else:print('PASS',index,lang,mode,expected,flush=True)
 nav(True);click('toolbox','edge');p.locator('[data-v13-type=shape][data-v13-action=add]:visible').first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
 for ix,classes in enumerate(models['pairwise']):
  pref=seed(classes);nav()
  # Default no flyout. Both languages/menu modes use public controls.
  expected=[i for i in pref['activeBySide'].values() if i]
  for lang in ['en','fa']:
   want='ltr' if lang=='en' else 'rtl';host=p.locator('[data-pb-runtime-host]')
   if host.get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
   expect(host).to_have_attribute('dir',want)
   for mode in ['side','top']:
    layout(lang,mode);validate(ix,lang,mode,classes,expected)
   if ix in (1,7,13,19,24):p.screenshot(path=str(out/f'state-{ix}-{lang}.png'))
  # Each visible pinned/auto panel actually opened using the tab/rail UI.
  for id in names:
   if classes[id]=='hidden':continue
   kind='tab' if classes[id].endswith('-pinned') else 'edge'
   click(id,kind);g=visible();ok=id in g and g[id]['aria']=='false' and dbhash()==frozen
   transitions.append({'index':ix,'id':id,'kind':kind,'visible':list(g),'pass':ok});save()
   if not ok:p.screenshot(path=str(out/f'transition-fail-{ix}-{id}.png'))
  print('CASE DONE',ix,flush=True)
 save();b.close()
