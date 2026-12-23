import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19076' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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

 # Count only the authorized local simulator's ordinary read queries.
 def calls():
  lines=(Path(os.environ['HOME'])/'mock.log').read_text().splitlines()
  return [json.loads(x) for x in lines if x.startswith('{"queryAudit": true')]
 def count_wait(n):
  end=time.monotonic()+20
  while time.monotonic()<end:
   if len(calls())>n:return len(calls())
   p.wait_for_timeout(100)
  raise AssertionError((n,calls()))
 baseline=len(calls());assert baseline>=1
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
 p.screenshot(path=str(out/'context-static-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 p.screenshot(path=str(out/'context-static-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 assert len(calls())==baseline and dbhash()==frozen
 mode='select:has(option[value="static"]):has(option[value="live"])'
 select_ui(mode,'Live — refresh on open/source change')
 live_count=count_wait(baseline);live=control_wait(lambda x:x.get('dataMode')=='live' and len((x.get('snapshot') or {}).get('records',[]))==12 and x['snapshot']['loadedAt']!=loaded['snapshot']['loadedAt'])
 expect(panel.get_by_text('Status: Loaded',exact=True)).to_be_visible()
 live_count=len(calls())
 p.locator('[data-pb-storage-state=saved]').wait_for()
 assert [x['recordId'] for x in live['snapshot']['records']]==[x['recordId'] for x in loaded['snapshot']['records']]
 p.screenshot(path=str(out/'context-live-en.png'))
 select_ui(mode,'Static — saved snapshot')
 static=control_wait(lambda x:x.get('dataMode')=='static');p.locator('[data-pb-storage-state=saved]').wait_for()
 assert static['snapshot']==live['snapshot']
 p.reload();expect(p.get_by_text('V768',exact=True).first).to_be_visible(timeout=30000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 if not canvas.is_visible():
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  p.locator('.pb-project-link').first.click()
  p.get_by_role('button',name='Open',exact=True).first.click()
 canvas.wait_for()
 assert control_wait(lambda x:x['id']==cid)['snapshot']==static['snapshot'] and len(calls())==live_count
 p.screenshot(path=str(out/'context-static-reopened.png'))
 assert not natives and not errors
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as dbq:assert dbq.execute('PRAGMA integrity_check').fetchone()==('ok',)
 q={'task':'DQA-144','version':'V768','sourceExact':True,'sqliteExact':True,'staticReads':baseline,'liveReads':live_count,'reopenReads':len(calls()),'records':12,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'context-mode-proof.json').write_text(json.dumps(q,ensure_ascii=False,indent=2)+'\n')
 print('CONTEXT MODE VERIFIED',q,flush=True);b.close()
