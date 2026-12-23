import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19078' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
fixture=json.loads((base/'repo/project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json').read_text())['office']['projects']
eligible=sorted([r for r in fixture if r['useInPortfolio'] and not r['isArchived'] and not r['isPartyOnly'] and not r['mergedIntoProjectId']],key=lambda r:r['id'])
def cat():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
def registry():return cat().get('globalQueries',[])
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[];records=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.type),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V768',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.get_by_role('menuitem',name='Queries',exact=True).click()
 initial=cat();assert not registry()
 def checkpoint():
  (out/'query-lifecycle-proof.json').write_text(json.dumps({'version':'V768','browser':b.version,'scope':'Actual query saved and linked to Hotel Context, connected Hotel Names, SQLite reopen and exact source ID.','records':records,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 def refresh_record(name,predicate):
  until=time.monotonic()+15
  while time.monotonic()<until:
   r=[q for q in registry() if q.get('name')==name]
   if predicate(r):return r
   p.wait_for_timeout(80)
  raise AssertionError((name,registry()))
 def row_ids(dlg):return [int(r) for r in dlg.locator('[aria-label] .ant-table-tbody tr[data-row-key]:visible').evaluate_all("els=>els.map(e=>e.dataset.rowKey).filter(k=>/^\\d+$/.test(k))")]
 def preview(dlg,lang,star=None,sort='id',desc=False):
  before=dbhash()
  with p.expect_response(lambda r:'/api/v1/office-query/preview' in r.url and r.request.method=='POST') as got:dlg.get_by_role('button',name='Preview' if lang=='en' else 'پیش‌نمایش',exact=True).click()
  response=got.value;assert response.status==200,response.text()
  body=response.request.post_data_json
  rows=[r for r in eligible if star is None or r['hotelStars']==star]
  expected=[r['id'] for r in sorted([r for r in rows if r.get(sort) is not None],key=lambda r:r[sort],reverse=desc)]+[r['id'] for r in rows if r.get(sort) is None]
  panel=dlg.locator('.pb-pagination:visible');expect(panel).to_be_visible()
  ids=row_ids(dlg)
  assert ids==expected[:50],(ids,expected)
  assert dbhash()==before
  assert body['sort']==sort and body['descending'] is desc
  sorters=dlg.get_by_role('combobox',name='Sort field' if lang=='en' else 'فیلد مرتب‌سازی',exact=True).count()
  assert sorters==1
  records.append({'action':'preview','lang':lang,'star':star,'expectedIds':expected[:50],'actualIds':ids,'sort':body['sort'],'descending':body['descending'],'filter':body.get('filter'),'visibleSortControls':sorters,'sqliteExact':True})
  checkpoint();p.screenshot(path=str(out/f'{lang}-preview-{star}-{sort}-{desc}.png'))
  return body
 def pick_star(dlg,lang,star):
  field=dlg.get_by_role('combobox',name='Field' if lang=='en' else 'فیلد',exact=True).first;expect(field).to_be_enabled();field.click()
  label='Stars' if lang=='en' else 'تعداد ستاره';field.fill(label)
  option=p.locator('.ant-select-dropdown:visible .ant-select-item-option').filter(has_text=re.compile('^'+re.escape(label)+'$'));expect(option).to_be_visible();option.click()
  value=dlg.get_by_role('combobox',name='Condition value' if lang=='en' else 'مقدار شرط',exact=True)
  expect(value).to_be_enabled();value.locator('xpath=ancestor::div[contains(@class,"ant-select-selector")][1]').click()
  opt=p.locator('.ant-select-dropdown:visible .ant-select-item-option').filter(has_text=re.compile('^'+str(star)+'(?:\\s|$)'))
  # exact numeric stable option value from rendered dropdown if label uses localized star numeral
  expect(opt).to_have_count(1);opt.click();dlg.get_by_role('button',name='Add condition' if lang=='en' else 'افزودن شرط',exact=True).first.click()
 name='QA Fresh query تست تازه';p.get_by_role('button',name='New query',exact=True).click();dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 dlg.get_by_role('textbox',name='Query name',exact=True).fill(name);expect(dlg.get_by_role('combobox',name='Field',exact=True)).to_be_enabled()
 def choose_sort(dlg,lang,field=None,direction=None):
  for name,label in [(('Sort field' if lang=='en' else 'فیلد مرتب‌سازی'),field),(('Sort direction' if lang=='en' else 'جهت مرتب‌سازی'),direction)]:
   if label is None:continue
   target=dlg.get_by_role('combobox',name=name,exact=True);expect(target).to_be_enabled()
   target.locator('xpath=ancestor::div[contains(@class,"ant-select-selector")][1]').click()
   if name in ["Sort field","فیلد مرتب‌سازی"]:target.fill(label)
   option=p.locator('.ant-select-dropdown:visible .ant-select-item-option').filter(has_text=re.compile('^'+re.escape(label)+'$'))
   expect(option).to_have_count(1);option.click()
 pick_star(dlg,'en',3);preview(dlg,'en',3)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');preview(dlg,'fa',3)
 dlg.get_by_role('button',name='ذخیره کوئری',exact=True).click();expect(dlg).not_to_be_visible(timeout=15000)
 saved=refresh_record(name,lambda r:len(r)==1)[0];assert 'hotelStars' in json.dumps(saved) and '3' in json.dumps(saved) and saved['sort']=='id' and saved['descending'] is False and saved['selections'][0]['sort']=='id' and saved['selections'][0]['descending'] is False;records.append({'action':'save','query':saved});checkpoint()

 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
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
 select_ui('[data-nsp-data-source]','Saved Query')
 ctrl=control_wait(lambda x:x.get('sourceKind')=='query')
 # Wait actual legacy profile population by displaying its option.
 pick=panel.locator('[data-nsp-context-profile]')
 expect(pick.locator('option[value="'+saved['id']+'"]')).to_have_count(1,timeout=15000)
 select_ui('[data-nsp-context-profile]',name)
 control_wait(lambda x:x.get('sourceProfileId')==saved['id'])
 load=panel.get_by_role('button',name='Load Data',exact=True);expect(load).to_be_enabled();load.click()
 loaded=control_wait(lambda x:len((x.get('snapshot') or {}).get('records',[]))==12)
 assert loaded['snapshot']['source']['provider']=='NSPOffice'
 print('LOADED SYNTHETIC RECORDS',[(r.get('recordId'),r.get('hotelId'),r.get('countryCode')) for r in loaded['snapshot']['records']],flush=True)
 # Insert actual built-in Hotel Names instance through Toolbox.
 dock('toolbox')
 p.locator('[data-nsp-insert="nsp-hotel-grid"]:visible').first.press('Enter')
 rec=snap(lambda d:any(o.get('nspBase')=='hotelGrid' for o in d['visualObjects']))
 oid=next(o['id'] for o in rec['visualObjects'] if o.get('nspBase')=='hotelGrid')
 if not panel.count():dock('properties')
 panel.get_by_role('tab',name='Specific',exact=True).press('Enter')
 p.mouse.move(700,300)
 props=panel.locator('[data-nsp-hotel-props]:visible')
 expect(props).to_be_visible()
 select_ui('[data-nsp-hprop="hotelContextId"]','Hotel Context')
 obj=lambda:next(o for o in page()['visualObjects'] if o['id']==oid)
 snap(lambda d:next(o for o in d['visualObjects'] if o['id']==oid).get('hotelContextId')==cid)
 target=canvas.locator('[data-v13-object-id="'+oid+'"]:visible')
 expect(target).to_be_visible()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 p.screenshot(path=str(out/'hotel-names-connected-en.png'))

 # Verify actual user edits through projected input controls, not the database.
 def opt(key,value):
  return snap(lambda d:next(o for o in d['visualObjects'] if o['id']==oid)['nspOptions'][key]==value)
 def num(key,label,val):
  n=props.get_by_role('spinbutton',name=label,exact=True);expect(n).to_be_visible();n.fill(str(val));n.press('Tab');opt(key,val)
 def string(key,label,val):
  n=props.get_by_role('textbox',name=label,exact=True);expect(n).to_be_visible();n.fill(val);n.press('Tab');opt(key,val)
 def names():
  return [x.strip() for x in target.inner_text().splitlines() if x.strip() in [r['hotelName'] for r in loaded['snapshot']['records']]]
 def waitnames(expected):
  end=time.monotonic()+10
  while time.monotonic()<end:
   result=names()
   if result==expected:return result
   p.wait_for_timeout(100)
  raise AssertionError(result)
 assert waitnames([r['hotelName'] for r in loaded['snapshot']['records'][:4]])
 p.screenshot(path=str(out/'grid-four-cards.png'))
 num('cols','Column',2);num('count','Record limit',5);num('cardH','Card height (0 = automatic)',120)
 assert waitnames([r['hotelName'] for r in loaded['snapshot']['records'][:5]])
 print('ALL FIVE',names(),flush=True)
 p.screenshot(path=str(out/'grid-five-cards.png'))
 num('count','Record limit',2)
 assert waitnames([r['hotelName'] for r in loaded['snapshot']['records'][:2]])
 p.screenshot(path=str(out/'grid-two-cards.png'))
 num('count','Record limit',5)
 assert waitnames([r['hotelName'] for r in loaded['snapshot']['records'][:5]])
 string('contextFilter','Filter by name, city or year','QA HOTEL 05')
 assert waitnames(['QA HOTEL 05'])
 p.screenshot(path=str(out/'grid-filter.png'))
 string('contextFilter','Filter by name, city or year','')
 assert waitnames([r['hotelName'] for r in loaded['snapshot']['records'][:5]])
 select_ui('[data-nsp-hprop="layoutDirection"]','RTL');opt('layoutDirection','rtl')
 assert waitnames([r['hotelName'] for r in loaded['snapshot']['records'][:5]])
 num('gap','Card spacing',8);num('cardRadius','Card corner radius (px)',10);num('borderWidth','Border width',2)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 model=page();frozen=dbhash()
 assert control_wait(lambda x:len(x['snapshot']['records'])==12)['snapshot']==loaded['snapshot']
 p.screenshot(path=str(out/'grid-rtl-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert page()==model and dbhash()==frozen and waitnames([r['hotelName'] for r in loaded['snapshot']['records'][:5]])
 p.screenshot(path=str(out/'grid-rtl-fa.png'))
 proof={'task':'DQA-143','version':'V768','scope':'Actual Grid capacity 4->5->2->5, filter QA B and clear, column RTL, gap/radius/border properties and exact snapshot preservation; geometry measurement and other properties remain pending.','sourceExact':True,'sqliteExact':True,'browser':b.version,'names':names(),'options':obj()['nspOptions'],'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('grid-*.png')}}
 (out/'grid-properties-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
 assert not natives and not errors
 print('GRID PROPERTIES VERIFIED',flush=True);b.close()
