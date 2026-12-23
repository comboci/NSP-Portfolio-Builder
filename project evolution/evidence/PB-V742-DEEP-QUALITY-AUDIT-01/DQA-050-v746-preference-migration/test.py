import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19250' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
models=json.loads((out.parent/'pb-release745-dqa-dock/model.json').read_text());names=['properties','layers','history','toolbox','pages']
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
  p.goto(origin+'/');expect(p.get_by_text('V746',exact=True).first).to_be_visible(timeout=15000)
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

 def state():
  return p.locator('[data-v16-panel]').evaluate_all('''els=>els.map(e=>({id:e.dataset.v16Panel,side:e.closest('[data-v218-side]').dataset.v218Side,pin:e.querySelector('[data-v16-pin]').getAttribute('aria-pressed')==='true',visible:!e.hidden,edgeVisible:!e.getRootNode().querySelector('[data-v16-edge="'+e.dataset.v16Panel+'"]').hidden,tabVisible:!e.getRootNode().querySelector('[data-v16-tab="'+e.dataset.v16Panel+'"]').hidden}))''')
 def setraw(legacy,profiles):
  p.evaluate("([legacy,profiles])=>{if(legacy===null)localStorage.removeItem('nsp-portfolio-builder:v283:right-docks');else localStorage.setItem('nsp-portfolio-builder:v283:right-docks',legacy);if(profiles===null)localStorage.removeItem('nsp-portfolio-builder-dock-profiles');else localStorage.setItem('nsp-portfolio-builder-dock-profiles',profiles);}",[legacy,profiles])
 def check(name,legacy,raw,wanted):
  setraw(legacy,raw);nav();actual={x['id']:x for x in state()}
  for id,values in wanted.items():
   for k,v in values.items():assert actual[id][k]==v,(name,id,k,v,actual[id])
  assert dbhash()==frozen
  host=p.locator('[data-pb-runtime-host]')
  p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','rtl')
  fa={x['id']:x for x in state()};assert fa==actual,(name,'FA',fa,actual)
  p.screenshot(path=str(out/f'{name}-fa.png'));assert dbhash()==frozen
  p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','ltr')
  assert {x['id']:x for x in state()}==actual and dbhash()==frozen
  rows.append({'name':name,'legacy':legacy,'raw':raw,'expected':wanted,'actual':actual,'liveFA':fa,'liveLanguageRoundtripExact':True,'sqliteExact':True});save()
  p.screenshot(path=str(out/f'{name}.png'));print('PASS',name,flush=True)
 defaults={i:{'side':'right' if i=='pages' else 'left','pin':i=='pages','edgeVisible':i!='pages','tabVisible':i=='pages'} for i in names}
 check('absent',None,None,defaults)
 check('malformed','{','not-json',defaults)
 check('legacy-pages-unpinned','{"pages":false}',None,{'pages':{'side':'right','pin':False,'edgeVisible':True,'tabVisible':False}})
 check('legacy-settings-alias','{"pages":false}',json.dumps({'profiles':{'page':{'pinned':{'settings':True},'active':'settings'}}}),{'properties':{'pin':True,'visible':True,'side':'left','tabVisible':True},'pages':{'pin':False,'edgeVisible':True}})
 check('new-profile-override','{"pages":false}',json.dumps({'profiles':{'page':{'pinned':{'pages':True,'toolbox':True},'side':{'pages':'left','toolbox':'right'},'visible':{'layers':False},'activeBySide':{'right':'toolbox','left':'pages'}}}}),{'pages':{'pin':True,'visible':True,'side':'left'},'toolbox':{'pin':True,'visible':True,'side':'right'},'layers':{'visible':False,'edgeVisible':False,'tabVisible':False}})
 check('invalid-values','{"pages":"false"}',json.dumps({'profiles':{'page':{'pinned':{'properties':'true','pages':None},'side':{'properties':'middle','pages':123},'visible':{'properties':'false'},'activeBySide':{'left':'unknown','right':'invalid'}}}}),defaults)
 # Real pin action after legacy settings compatibility, then reload.
 setraw('{"pages":false}',json.dumps({'profiles':{'page':{'pinned':{'settings':True},'active':'settings'},'template':{'side':{'toolbox':'right'}},'component':{'visible':{'layers':False}}}}));nav()
 click('toolbox','edge');p.locator('[data-v16-panel=toolbox]:visible [data-v16-pin=toolbox]').press('Enter')
 pref=p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles'))")
 assert pref['version']==4 and pref['profiles']['page']['pinned']['properties'] and pref['profiles']['page']['pinned']['toolbox']
 assert pref['profiles']['template']['side']['toolbox']=='right' and pref['profiles']['component']['visible']['layers']==False
 nav();actual={x['id']:x for x in state()};assert actual['properties']['pin'] and actual['toolbox']['pin'] and dbhash()==frozen
 host=p.locator('[data-pb-runtime-host]');p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','rtl');assert {x['id']:x for x in state()}==actual and dbhash()==frozen
 assert p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles'))")==pref
 p.screenshot(path=str(out/'real-migration-persist-fa.png'));p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','ltr')
 assert {x['id']:x for x in state()}==actual and dbhash()==frozen
 rows.append({'name':'real-migration-persist-and-reload','stored':pref,'actual':actual,'sqliteExact':True,'liveLanguageRoundtripExact':True});save();p.screenshot(path=str(out/'real-migration-persist.png'));print('PASS real migration persistence',flush=True)
 b.close()
