import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19248' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];errors=[];natives=[]
def save():
 (out/'svg-safety-proof.json').write_text(json.dumps({'version':'V803','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V803',exact=True).first).to_be_visible(timeout=15000)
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
  expect(p.locator('[data-v13-canvas-host] article:visible').first).to_be_visible(timeout=30000)
  expect(p.locator('[data-v16-panel]')).to_have_count(5)
 def layout(locale,val):
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')==val:return
  p.get_by_role('button',name='Appearance' if locale=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible()
  dlg.locator(f'input[value={val}]').check();expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',val)
  dlg.locator(f'input[value={val}]').press('Escape');expect(dlg).not_to_be_visible()

 def prefFixture(side,pinned):
  pref={'pinned':{i:i in pinned for i in names},'side':{i:side for i in names},'visible':{i:True for i in names},'activeBySide':{side:next((i for i in names if i in pinned),'properties'),'right' if side=='left' else 'left':'pages'}}
  p.evaluate("""([key,pref])=>{const s=JSON.parse(localStorage.getItem(key)||'{"version":4,"profiles":{}}');s.profiles.page=pref;localStorage.setItem(key,JSON.stringify(s));}""",[key,pref])
 def pref():
  return p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles')).profiles.page")
 def switch(lang):
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
 def frames():
  return p.locator('[data-v16-panel]').evaluate_all("""els=>els.map(e=>{let b=e.getBoundingClientRect();return {id:e.dataset.v16Panel,hidden:e.hidden,aria:e.getAttribute('aria-hidden'),inert:e.inert,pin:e.classList.contains('v16-is-pinned'),side:e.closest('[data-v218-side]').dataset.v218Side,x:b.x,y:b.y,w:b.width,h:b.height}})""")
 def active():
  return {x['id']:x for x in frames() if x['aria']=='false' and not x['inert'] and not x['hidden']}
 def canvasRect():
  return p.locator('[data-v13-canvas-host] article:visible').first.bounding_box()
 def stable(a,b,tol=1.5):
  return all(abs(a[k]-b[k])<=tol for k in ['x','y','width','height'])
 def state(expected):
  end=time.monotonic()+3
  while time.monotonic()<end:
   x=active()
   if set(x)==set(expected):return x
   p.wait_for_timeout(40)
  raise AssertionError(('visible',list(active()),expected,frames()))
 def edge(id):return p.locator(f'[data-v16-edge={id}]:visible')
 def panel(id):return p.locator(f'[data-v16-panel={id}]')
 def tab(id):return p.locator(f'[data-v16-tab={id}]:visible')
 def hover(id,expected):
  edge(id).hover()
  return state(expected)
 def leave(expected):
  c=canvasRect();p.mouse.move(c['x']+c['width']/2,c['y']+c['height']/2);return state(expected)
 def record(kind,side,lang,**data):
  rows.append({'kind':kind,'side':side,'lang':lang,**data,'sqliteExact':dbhash()==frozen});save();assert rows[-1]['sqliteExact']


 nav(True)
 pid=p.locator('[data-v13-canvas-host] article:visible').first.get_attribute('data-v13-page-id')
 def page_at():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone();assert row
   if row[0]:return json.loads(row[0])
   # Full workspace writes intentionally compact the page delta into the root.
   payload=q.execute('SELECT Payload FROM PB_Workspace WHERE Id=1').fetchone()[0]
   root=json.loads(payload)
   # Read canonical stored page from registered portfolio, not the derived pages mirror.
   matches=[a for f in root.get('portfolios',[]) for a in f.get('pages',[]) if a.get('id')==pid]
   if not matches:
    matches=[a for project in root.get('projectWorkspaces',[]) for f in project['data'].get('portfolios',[]) for a in f.get('pages',[]) if a.get('id')==pid]
   assert len(matches)==1,matches;return matches[0]
 def choose_layer(oid,add=False):
  for opened in p.locator('details.v284-dropdown[open]:visible').all():
   opened.locator(':scope > summary').click()
  layers=panel('layers')
  if 'layers' not in active():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.click()
  expect(layers).to_have_attribute('aria-hidden','false')
  pin=layers.locator('[data-v16-pin=layers]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  expect(pin).to_have_attribute('aria-pressed','true')
  row=layers.locator(f'[data-v13-action=select-object][data-v13-id*="{oid}"]:visible')
  expect(row).to_have_count(1);row.click(modifiers=['Control'] if add else [])
 def props():
  pane=panel('properties')
  if 'properties' not in active():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
  pin=pane.locator('[data-v16-pin=properties]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  tab=pane.get_by_role('tab',name=re.compile(r'^(General|عمومی)$'))
  if tab.get_attribute('aria-selected')!='true':tab.click()
  return pane
 def field(d,k):
  return d.locator(f'input[data-v13-property="{k}"]:visible').or_(d.locator(f'input[data-v13-property="{k}"] + .pb-ant-island input[role=spinbutton]:visible')).first
 def set_num(oid,key,value):
  choose_layer(oid);p.mouse.move(1100,550);p.keyboard.press('Escape');d=props();f=field(d,key);expect(f).to_be_visible();f.fill(str(value));f.press('Enter');f.press('Tab');p.locator('[data-pb-storage-state=saved]').wait_for()
  assert next(o for o in page_at()['visualObjects'] if o['id']==oid)[key]==value,(key,value,page_at())
 ids=[]
 for x in [200]:
  if not panel('toolbox').is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
  p.locator('[data-v13-type=vectorPath][data-v13-action=add]:visible').first.click();p.locator('[data-pb-storage-state=saved]').wait_for()
  oid=next(o['id'] for o in page_at()['visualObjects'] if o['id'] not in ids);ids.append(oid)
  for key,val in [('w',60),('h',40),('x',x),('y',100)]:set_num(oid,key,val)



 requests=[]
 p.on('request',lambda r:requests.append(r.url) if not r.url.startswith(origin+'/') else None)
 valid='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><g transform="translate(2 3)"><rect x="1" y="2" width="30" height="20" fill="#087b80"/><path d="M5 5 L20 5 L20 20 Z" fill="#f7931e"/></g></svg>'
 bad={
  'script':'<script>window.__qaSvgCanary=1</script>',
  'handler':'<rect width="20" height="20" onload="window.__qaSvgCanary=2"/>',
  'foreign':'<foreignObject width="20" height="20"><div xmlns="http://www.w3.org/1999/xhtml">QA SVG CANARY</div></foreignObject>',
  'href':'<image href="https://invalid.example/qa-svg-canary.png" width="20" height="20"/>',
  'paint':'<rect width="20" height="20" fill="url(https://invalid.example/qa-svg-canary.svg)"/>',
  'declaration':None,
  'malformed':None
 }
 def importer():
  choose_layer(ids[0]);d=props();specific=d.get_by_role('tab',name=re.compile(r'^(Specific|اختصاصی)$'))
  if specific.get_attribute('aria-selected')!='true':specific.click()
  btn=d.locator('[data-nsp-import-svg]:visible');expect(btn).to_be_visible();return btn
 def load_svg(svg,name):
  btn=importer()
  with p.expect_file_chooser() as fc:btn.click()
  fc.value.set_files({'name':name+'.svg','mimeType':'image/svg+xml','buffer':svg.encode()})
 def warning_for():
  return p.get_by_text(re.compile('Import SVG|وارد.*SVG|SVG.*پشتیبانی|SVG.*معتبر|declaration|unsupported|invalid|failed',re.I)).all_text_contents()


 load_svg(valid,'api-valid');p.locator('[data-pb-svg-import-status]:visible').wait_for(timeout=10000);p.locator('[data-pb-storage-state=saved]').wait_for()
 def owner_rev():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   project,portfolio=q.execute('select ProjectId,PortfolioId from PB_Page where Id=?',(pid,)).fetchone()
   revision=q.execute('select Revision from PB_Workspace where Id=1').fetchone()[0]
   return project,portfolio,revision
 def put(page):
  project,portfolio,revision=owner_rev();body={'projectId':project,'portfolioId':portfolio,'pageId':pid,'expectedRevision':revision,'payload':json.dumps(page,ensure_ascii=False)}
  response=p.request.put(origin+'/api/v1/pages',data=body,headers={'Origin':origin,'Referer':origin+'/','X-NSP-Write':'1'})
  return response.status,response.text()
 good=page_at()
 # A legitimate product-shaped payload is the positive control for authorized isolated API access.
 positive=put(good);assert positive[0]==200,positive;assert page_at()==good
 nav()

 def put_workspace(page):
  info=p.request.get(origin+'/api/v1/workspace').json();assert info['exists']
  workspace=json.loads(info['payload']);count=0
  def edit(v):
   nonlocal count
   if isinstance(v,dict):
    if v.get('id')==pid and 'visualObjects' in v:
     count+=1;v.clear();v.update(json.loads(json.dumps(page)));return
    for x in v.values():edit(x)
   elif isinstance(v,list):
    for x in v:edit(x)
  edit(workspace);assert count>=1,count
  response=p.request.put(origin+'/api/v1/workspace',data={'expectedRevision':info['revision'],'payload':json.dumps(workspace,ensure_ascii=False)},headers={'Origin':origin,'Referer':origin+'/','X-NSP-Write':'1'})
  return response.status,response.text()
 # Positive control for full workspace write and current revision checks.
 positive=put_workspace(good);assert positive[0]==200,positive;assert page_at()==good
 nav()

 headers={'Origin':origin,'Referer':origin+'/','X-NSP-Write':'1'}
 def get_workspace():
  info=p.request.get(origin+'/api/v1/workspace').json();assert info['exists'];return json.loads(info['payload']),info['revision']
 def write_workspace(data):
  _,rev=get_workspace();r=p.request.put(origin+'/api/v1/workspace',headers=headers,data={'expectedRevision':rev,'payload':json.dumps(data,ensure_ascii=False)});return r.status,r.text()
 def probe(label):
  p2=c.new_page();pr=[]
  p2.on('pageerror',lambda e:pr.append(str(e)))
  try:p2.goto(origin+'/',wait_until='domcontentloaded',timeout=15000)
  except Exception as e:pr.append(str(e))
  p2.wait_for_timeout(1200);status=p2.locator('[data-pb-storage-state]').all_text_contents()
  alerts=p2.locator('[role=alert]:visible').all_text_contents()
  p2.screenshot(path=str(out/f'{label}.png'));p2.close()
  return status,alerts,pr
 original,_=get_workspace()
 obj=json.loads(json.dumps(good['visualObjects'][0]));obj['id']='qa-svg-catalog-vector-1'
 obj.pop('pbDefaultName',None);obj.pop('layerId',None);obj.pop('layerOwnerId',None);obj.pop('layerOrigin',None);obj.pop('groupId',None);obj.pop('groupOwnerId',None);obj.pop('groupOrigin',None)

 def replace_page(workspace,page):
  count=0;replacement=json.loads(json.dumps(page))
  def visit(v):
   nonlocal count
   if isinstance(v,dict):
    if v.get('id')==pid and 'visualObjects' in v:
     v.clear();v.update(json.loads(json.dumps(replacement)));count+=1;return
    for x in v.values():visit(x)
   elif isinstance(v,list):
    for x in v:visit(x)
  visit(workspace);assert count>=1
 for kind in ['template','component','archive','pin']:
  seeded=json.loads(json.dumps(original));newObj=json.loads(json.dumps(obj))
  compId='qa-svg-component'
  definition={'id':compId,'name':'QA SVG Component','width':200,'height':100,'objects':[newObj],'geRevision':1}
  pin={'root':compId,'ownerId':compId,'definitions':[json.loads(json.dumps(definition))]}
  if kind=='template':
   template={'id':'qa-svg-template','name':'QA SVG Template','layout':'standard','categoryId':'other','overrides':{},'style':{},'objects':[newObj]}
   seeded['templates'].append(template)
   if 'globalTemplates' in seeded and isinstance(seeded['globalTemplates'],dict) and 'templates' in seeded['globalTemplates']:seeded['globalTemplates']['templates']=seeded['templates']
  else:
   if kind=='archive':
    definition['geRevision']=2;definition['geCommonRevisions']=[{'revision':1,'capturedAt':'2026-12-24T00:00:00Z','pin':pin}]
   seeded.setdefault('customComponents',[]).append(definition)
   if kind=='pin':
    page=json.loads(json.dumps(good));custom=page['visualObjects'][0];custom.pop('svgData',None);custom['type']='custom';custom['componentId']=compId;custom['geCommonPin']=pin
    replace_page(seeded,page)
  status,body=write_workspace(seeded);assert status==200,(kind,status,body)
  state,alerts,pr=probe(kind+'-valid');print('CATALOG POSITIVE',kind,state,alerts,pr,flush=True)
  assert any('Saved' in x for x in state) and not alerts and not pr,(kind,state,alerts,pr)
  frozen,rev=get_workspace();h=dbhash();bad=json.loads(json.dumps(frozen))
  if kind=='template':
   entry=next(x for x in bad['templates'] if x['id']=='qa-svg-template');target=entry['objects'][0]['svgData']
  elif kind=='component':
   entry=next(x for x in bad['customComponents'] if x['id']==compId);target=entry['objects'][0]['svgData']
  elif kind=='archive':
   entry=next(x for x in bad['customComponents'] if x['id']==compId);target=entry['geCommonRevisions'][0]['pin']['definitions'][0]['objects'][0]['svgData']
  else:
   page=next(x for f in bad['portfolios'] for x in f['pages'] if x['id']==pid)
   target=page['visualObjects'][0]['geCommonPin']['definitions'][0]['objects'][0]['svgData']
  target['nodes'].append({'tag':'script','attrs':{},'children':[]})
  if kind=='template' and 'globalTemplates' in bad and isinstance(bad['globalTemplates'],dict) and 'templates' in bad['globalTemplates']:bad['globalTemplates']['templates']=bad['templates']
  if kind=='pin':
   code,response=put(page);assert code==400 and 'Unsupported structured SVG element.' in response and dbhash()==h and get_workspace()[1]==rev,(code,response)
   rows.append({'kind':'pinPage','scope':'page','http':code,'sqliteExact':True,'revisionBefore':rev,'revisionAfter':rev});save()
   replace_page(bad,page)
  code,response=write_workspace(bad);now,revAfter=get_workspace();exact=dbhash()==h
  row={'kind':kind,'scope':'workspace','http':code,'response':response,'sqliteExact':exact,'revisionBefore':rev,'revisionAfter':revAfter};rows.append(row);save()
  assert code==400 and 'Unsupported structured SVG element.' in response and exact and revAfter==rev and now==frozen,row
  state,alerts,pr=probe(kind+'-after-rejection')
  assert any('Saved' in x for x in state) and not alerts and not pr,(state,alerts,pr)
  row['reopenSaved']=True;save();print('CATALOG INVALID',row,flush=True)
  status,body=write_workspace(original);assert status==200,(status,body)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 print('OBSERVED SVG CATALOG',len(rows),flush=True);b.close()
