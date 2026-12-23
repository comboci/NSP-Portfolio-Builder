import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18878' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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



 def controls():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
  return next(x.get('nspDataControls',[]) for x in w['portfolios'] if x['id']==w['activePortfolioId'])
 def control_wait(pred):
  end=time.monotonic()+25
  while time.monotonic()<end:
   ss=controls()
   if ss and pred(ss[0]):return ss[0]
   p.wait_for_timeout(80)
  raise AssertionError(ss)
 dock('toolbox');p.locator('[data-nsp-add-control=hotels]:visible').first.press('Enter')
 ctrl=control_wait(lambda x:x['type']=='hotelContext');cid=ctrl['id']
 panel=p.locator('[data-v16-panel=properties]:visible')
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin=properties]:visible');expect(pin).to_be_visible()
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 def select_ui(key,text):
  node=panel.locator(key)
  if node.is_visible():node.select_option(label=text)
  else:
   panel.locator(key+' + .pb-ant-island .ant-select-selector:visible').click()
   item=p.locator('.ant-select-dropdown:visible .ant-select-item-option-content').get_by_text(text,exact=True)
   expect(item).to_be_visible(timeout=10000);item.click()
 select_ui('[data-nsp-data-source]','Legacy Resume Profile')
 ctrl=control_wait(lambda x:x.get('sourceKind')=='legacy')
 # Wait actual legacy profile population by displaying its option.
 pick=panel.locator('[data-nsp-context-profile]')
 expect(pick.locator('option[value="71"]')).to_have_count(1,timeout=15000)
 select_ui('[data-nsp-context-profile]','QA Map Profile')
 control_wait(lambda x:x.get('sourceProfileId')=='71')
 load=panel.get_by_role('button',name='Load Data',exact=True);expect(load).to_be_enabled();load.click()
 loaded=control_wait(lambda x:len((x.get('snapshot') or {}).get('records',[]))==5)
 assert loaded['snapshot']['source']['provider']=='NSPOffice'
 print('LOADED SYNTHETIC RECORDS',[(r['recordId'],r['hotelId'],r['countryCode']) for r in loaded['snapshot']['records']],flush=True)
 # Real map object bound to the saved synthetic snapshot.
 dock('toolbox');p.locator('[data-v13-type=worldResume][data-v13-action=add]:visible').first.press('Enter')
 rec=snap(lambda d:any(o['type']=='worldResume' for o in d['visualObjects']));oid=next(o['id'] for o in rec['visualObjects'] if o['type']=='worldResume')
 toolbox=p.locator('[data-v16-panel=toolbox]:visible')
 if toolbox.count():
  close=toolbox.get_by_role('button',name='Close Toolbox panel',exact=True)
  if close.count():close.press('Enter')
 expect(toolbox).to_have_count(0)
 if not panel.count():dock('properties')
 panel.get_by_role('tab',name='Specific',exact=True).press('Enter')
 p.mouse.move(700,300)
 select_ui('[data-v13-property="map.hotelContext"]','Hotel Context')
 def opt(k,v):return snap(lambda d:next(o for o in d['visualObjects'] if o['id']==oid)['mapOptions'][k]==v)
 opt('hotelContext',cid)
 select_ui('[data-v13-property="map.groupBy"]','Country');opt('groupBy','country')
 select_ui('[data-v13-property="map.labelLanguage"]','English');opt('labelLanguage','en')
 cluster=panel.locator('[data-v13-property="map.clusterMarkers"]')
 if not cluster.is_visible():cluster=panel.locator('[data-v13-property="map.clusterMarkers"] + .pb-ant-island').get_by_role('checkbox')
 cluster.set_checked(False);opt('clusterMarkers',False)
 target=canvas.locator('[data-v13-object-id="'+oid+'"]:visible');expect(target.locator('[data-nsp-map-pending]')).to_have_count(0,timeout=20000)
 def titles():return target.locator('svg g > title').all_text_contents()
 def waittitles(n):
  end=time.monotonic()+15
  while time.monotonic()<end:
   ts=titles()
   if sorted(int(x.rsplit(': ',1)[1]) for x in ts if ': ' in x)==n:return ts
   p.wait_for_timeout(100)
  raise AssertionError(ts)
 hotels=waittitles([1,2]);print('HOTELS',hotels,flush=True)
 pic1=out/'world-hotel-counts.png';p.screenshot(path=str(pic1))
 select_ui('[data-v13-property="map.countMode"]','Projects');opt('countMode','projects')
 projects=waittitles([1,3]);print('PROJECTS',projects,flush=True)
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();model=page()
 pic2=out/'world-project-counts.png';p.screenshot(path=str(pic2))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert waittitles([1,3])==projects and page()==model and dbhash()==frozen
 pic3=out/'world-project-counts-fa.png';p.screenshot(path=str(pic3))
 assert not natives and not errors
 proof={'task':'DQA-148','version':'V769','scope':'Actual isolated HTTP legacy Office mock with 5 synthetic source rows, including duplicate hotel and one unmapped country. Actual Hotel Context snapshot through product, World map country grouping: distinct hotels [1,2], projects [1,3], locale leaves stored label language and data unchanged. No actual Office service.','browser':b.version,'records':5,'hotelTitles':hotels,'projectTitles':projects,'sqliteExact':True,'sourceExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in (pic1,pic2,pic3)}}
 (out/'mock-map-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print(proof,flush=True)
 b.close()
