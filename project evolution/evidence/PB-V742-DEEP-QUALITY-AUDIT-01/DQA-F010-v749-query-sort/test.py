import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19084' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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
 p.goto(origin+'/');expect(p.get_by_text('V749',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.get_by_role('menuitem',name='Queries',exact=True).click()
 initial=cat();assert not registry()
 def checkpoint():
  (out/'query-lifecycle-proof.json').write_text(json.dumps({'version':'V749','browser':b.version,'scope':'Actual fresh query create, no-condition and star preview, save/edit/delete; mock contract and SQLite; inspect sort controls and request shape.','records':records,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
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
  body=response.request.post_data_json;result=response.json()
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
  return result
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
 preview(dlg,'en')
 def choose_sort(dlg,lang,field=None,direction=None):
  for name,label in [(('Sort field' if lang=='en' else 'فیلد مرتب‌سازی'),field),(('Sort direction' if lang=='en' else 'جهت مرتب‌سازی'),direction)]:
   if label is None:continue
   target=dlg.get_by_role('combobox',name=name,exact=True);expect(target).to_be_enabled()
   target.locator('xpath=ancestor::div[contains(@class,"ant-select-selector")][1]').click()
   if name in ["Sort field","فیلد مرتب‌سازی"]:target.fill(label)
   option=p.locator('.ant-select-dropdown:visible .ant-select-item-option').filter(has_text=re.compile('^'+re.escape(label)+'$'))
   expect(option).to_have_count(1);option.click()
 choose_sort(dlg,'en',field='Stars',direction='Descending')
 preview(dlg,'en',sort='hotelStars',desc=True)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 preview(dlg,'fa',sort='hotelStars',desc=True)
 choose_sort(dlg,'fa',direction='صعودی')
 preview(dlg,'fa',sort='hotelStars',desc=False)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 choose_sort(dlg,'en',direction='Descending')
 pick_star(dlg,'en',3);preview(dlg,'en',3,'hotelStars',True)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');preview(dlg,'fa',3,'hotelStars',True)
 dlg.get_by_role('button',name='ذخیره کوئری',exact=True).click();expect(dlg).not_to_be_visible(timeout=15000)
 saved=refresh_record(name,lambda r:len(r)==1)[0];assert 'hotelStars' in json.dumps(saved) and '3' in json.dumps(saved) and saved['sort']=='hotelStars' and saved['descending'] is True and saved['selections'][0]['sort']=='hotelStars' and saved['selections'][0]['descending'] is True;records.append({'action':'save','query':saved});checkpoint()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 row=p.locator('main.pb-content tr[data-row-key]').filter(has_text=name);expect(row).to_have_count(1);row.get_by_role('button',name='Edit',exact=True).click();dlg=p.get_by_role('dialog').last
 dlg.get_by_role('button',name='Edit',exact=True).first.click()
 v=dlg.get_by_role('combobox',name='Condition value',exact=True);v.locator('xpath=ancestor::div[contains(@class,"ant-select-selector")][1]').click();opt=p.locator('.ant-select-dropdown:visible .ant-select-item-option').filter(has_text=re.compile('^5(?:\\s|$)'));opt.click()
 dlg.get_by_role('button',name='Update condition',exact=True).click()
 preview(dlg,'en',5,'hotelStars',True);dlg.get_by_role('button',name='Save query',exact=True).click();expect(dlg).not_to_be_visible()
 changed=refresh_record(name,lambda r:len(r)==1 and r[0]!=saved)[0];assert changed['id']==saved['id'] and changed['sort']=='hotelStars' and changed['descending'] is True;records.append({'action':'edit','query':changed});checkpoint()
 row.get_by_role('button',name='Delete',exact=True).click();d=p.get_by_role('dialog').last;d.get_by_role('button',name='Cancel',exact=True).click();assert registry()==[changed]
 row.get_by_role('button',name='Delete',exact=True).click();d=p.get_by_role('dialog').last;d.get_by_role('button',name='Delete',exact=True).click();refresh_record(name,lambda r:not r);assert not registry();records.append({'action':'delete','id':saved['id'],'cancelPreserved':True,'registryEmpty':True});checkpoint()
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 print('PASS QUERY SORT AND LIFECYCLE',flush=True);b.close()
