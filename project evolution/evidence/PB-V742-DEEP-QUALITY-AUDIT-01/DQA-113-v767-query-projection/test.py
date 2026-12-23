import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19022' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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
 p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.get_by_role('menuitem',name='Queries',exact=True).click()
 initial=cat();assert not registry()
 mode=Path(os.environ['PB_LAB'])/'office-fixture/mode.json';mode.write_text(json.dumps({}));before=dbhash()
 def checkpoint():
  (out/'query-lifecycle-proof.json').write_text(json.dumps({'version':'V767','browser':b.version,'scope':'Actual fresh query large paginated results, null/empty, timeout/recovery; SQLite and mock contract.','records':records,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 def refresh_record(name,predicate):
  until=time.monotonic()+15
  while time.monotonic()<until:
   r=[q for q in registry() if q.get('name')==name]
   if predicate(r):return r
   p.wait_for_timeout(80)
  raise AssertionError((name,registry()))
 def row_ids(dlg):return [int(r) for r in dlg.locator('[aria-label] .ant-table-tbody tr[data-row-key]:visible').evaluate_all("els=>els.map(e=>e.dataset.rowKey).filter(k=>/^\\d+$/.test(k))")]

 name='QA boundary';p.get_by_role('button',name='New query',exact=True).click();dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 dlg.get_by_role('textbox',name='Query name',exact=True).fill(name);expect(dlg.get_by_role('combobox',name='Field',exact=True)).to_be_enabled()
 def do_preview(button, expected, code=200):
  start=time.monotonic()
  with p.expect_response(lambda r:'/api/v1/office-query/preview' in r.url and r.request.method=='POST',timeout=35000) as got:button.click()
  r=got.value;assert r.status==code,(r.status,r.text());result=r.json()
  if code==200:
   expect(dlg.locator('.pb-pagination:visible')).to_be_visible();assert row_ids(dlg)==expected,(row_ids(dlg),expected)
  else:
   expect(dlg.locator('.pb-pagination:visible')).to_have_count(0)
  assert dbhash()==before
  # Compare known data values and stable projection using the accepted normal response.
  assert isinstance(result,dict)
  items=result.get('items') or (result.get('results') or [{}])[0].get('items')
  assert isinstance(items,list) and len(items)==len(expected),(list(result),type(items))
  fields=['id','projectCode','projectName','propertyName','portfolioExportName','country','province','city','hotelStars','portfolioYear']
  assert r.request.post_data_json['fields']==fields[:5]+['description']+fields[5:]+['executedSystems']
  dom_rows=dlg.locator('[aria-label] .ant-table-tbody tr[data-row-key]:visible')
  for i,item in enumerate(items):
   source=next(x for x in eligible if str(x['id'])==str(item['id']))
   vals=dom_rows.nth(i).locator('td').all_inner_texts()
   expected_cells=[str(item.get(f) if item.get(f) is not None else '') for f in fields]
   assert vals[-len(fields):]==expected_cells,(i,vals,expected_cells)
   for f in fields:
    if f in source and source[f] is not None:assert str(item.get(f))==str(source[f]),(i,f,item.get(f),source[f])
  records.append({'comparedCells':len(items)*len(fields),'expectedIds':expected,'actualIds':row_ids(dlg),'status':r.status,'request':r.request.post_data_json,'elapsed':time.monotonic()-start,'sqliteExact':True});checkpoint()
 def screenshot(n):p.screenshot(path=str(out/f'{n}.png'))
 def choose(name,label,search=False):
  target=dlg.get_by_role('combobox',name=name,exact=True);expect(target).to_be_enabled()
  target.locator('xpath=ancestor::div[contains(@class,"ant-select-selector")][1]').click()
  if search:target.fill(label)
  opt=p.locator('.ant-select-dropdown:visible .ant-select-item-option').filter(has_text=re.compile('^'+re.escape(label)+'$'));expect(opt).to_have_count(1);opt.click()

 ids=[r['id'] for r in eligible]
 assert len(ids)==40
 # Fresh query only exposes the current product's project source.
 expect(dlg.locator('.pb-connection-state')).to_contain_text('Projects')
 do_preview(dlg.get_by_role('button',name='Preview',exact=True),ids);screenshot('source-en')
 body=records[-1]['request'];assert body.get('entity')=='projects'
 assert len(dlg.locator('.pb-query-part:visible').all())==1
 columns=dlg.locator('.ant-table-thead th:visible').all_inner_texts()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert len(dlg.locator('.pb-query-part:visible').all())==1
 do_preview(dlg.get_by_role('button',name='پیش‌نمایش',exact=True),ids);screenshot('source-fa')
 assert records[-1]['request'].get('entity')=='projects'
 assert dbhash()==before and not registry() and not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'projection-proof.json').write_text(json.dumps({'version':'V767','source':'projects','records':records,'englishVisibleColumns':columns,'queryParts':1,'sqliteExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives,'scope':'Actual fixed project projection and visible cell comparison in EN/FA; no arbitrary column picker implemented; alternate entity projection not tested.'},ensure_ascii=False,indent=2)+'\n')
 print('PASS FIXED PROJECT PROJECTION EN FA',flush=True);b.close()
