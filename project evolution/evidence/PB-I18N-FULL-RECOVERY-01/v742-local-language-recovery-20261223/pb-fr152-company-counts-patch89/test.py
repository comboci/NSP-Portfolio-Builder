import os,json,sqlite3,hashlib,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19146' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(15000);errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 p.goto(origin+'/');root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 main=p.locator('main.pb-content')
 def expand():
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
 def routes():
  return root.locator('li.ant-menu-item[data-menu-id]:visible').evaluate_all("els=>els.map(x=>({id:x.getAttribute('data-menu-id'),label:x.innerText.trim()}))")
 expand();ids=routes();node=root.get_by_role('menuitem',name='Work research library',exact=True);node.click()
 frozen=dbhash();rows=[]
 companies=main.locator('.work-firm[data-work-firm]')
 assert companies.count()==35
 for locale in ('en','fa'):
  if locale=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  stats=main.locator('[data-pb-work-count]').evaluate_all("els=>els.map(x=>({text:x.innerText,expected:x.dataset.pbWorkN}))")
  assert len(stats)==4
  digitMap=str.maketrans('۰۱۲۳۴۵۶۷۸۹','0123456789')
  def check_count(text,expected):
   n=re.findall('[0-9۰-۹]+',text)
   assert [x.translate(digitMap) for x in n]==expected,(text,expected)
   assert not re.search('[0-9]' if locale=='fa' else '[۰-۹]',text),text
  for x in stats:check_count(x['text'],[x['expected']])
  for i in range(companies.count()):
   card=companies.nth(i);summary=card.locator(':scope > summary');summary.click()
   fields=card.locator('[data-pb-work-section-copy=title]')
   assert fields.count()>0
   data=fields.evaluate_all("""els=>els.map(x=>({id:x.dataset.pbWorkSeedSection,expected:x.dataset.pbWorkSectionTitleEn,text:x.innerText,dir:getComputedStyle(x).direction}))""")
   assert all(x['id'] and x['expected'] and x['text'] and x['dir']==('ltr' if locale=='en' else 'rtl') for x in data)
   if locale=='en':assert all(x['text']==x['expected'] and not re.search('[\u0600-\u06ff]',x['text']) for x in data),data
   else:assert all(re.search('[\u0600-\u06ff]',x['text']) for x in data),data
   counts=summary.locator('[data-pb-work-firm-counts]').evaluate("e=>({text:e.innerText,expected:e.dataset.pbWorkFirmCounts})")
   expected=counts['expected'].split(',');check_count(counts['text'],expected if expected[-1]!='0' else expected[:2])
   primary=card.locator('[data-pb-work-primary-count]').evaluate("e=>({text:e.innerText,expected:e.dataset.pbWorkPrimaryCount})")
   check_count(primary['text'],[primary['expected']])
   print(locale,summary.inner_text()[:70],data,flush=True)
   rows.append({'locale':locale,'company':summary.inner_text(),'sections':data,'counts':counts,'primary':primary,'stats':stats})
   if 'Honeywell' in summary.inner_text():
    fields.first.scroll_into_view_if_needed();p.screenshot(path=str(out/f'{locale}-honeywell-related.png'))
   summary.click()
  main.get_by_role('button',name='Sections and research sources' if locale=='en' else 'سکشن‌ها و منابع تحقیق',exact=True).click()
  sections=main.locator('[data-pb-work-section-copy=count]')
  expect(sections).to_have_count(18)
  for data in sections.evaluate_all("els=>els.map(e=>({text:e.innerText,expected:e.dataset.pbWorkSectionN,priority:e.dataset.pbWorkSectionPriority}))"):
   check_count(data['text'].replace(data['priority'],''),[data['expected']])
  p.screenshot(path=str(out/f'{locale}-section-counts.png'))
  main.get_by_role('button',name='Companies and catalogs' if locale=='en' else 'شرکت‌ها و کاتالوگ‌ها',exact=True).click()
  assert not errors and not natives and dbhash()==frozen
 (out/'research-count-proof.json').write_text(json.dumps({'observations':rows,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},ensure_ascii=False,indent=2));b.close()
