import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19188' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V752',exact=True).first).to_be_visible(timeout=15000)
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
 host=p.locator('[data-pb-runtime-host]');rows=[];errors=[];native=[]
 p.on('pageerror',lambda e: errors.append(str(e)));p.on('dialog',lambda a:(native.append(a.type),a.dismiss()))
 types=['text','image']
 for i,typ in enumerate(types):
  if host.get_attribute('dir')!='ltr':p.keyboard.press('Alt+Shift+L')
  expect(host).to_have_attribute('dir','ltr')
  if i:
   p.get_by_role('button',name='Add page',exact=True).first.click()
   p.locator('[data-pb-storage-state=saved]').wait_for()
   pg=canvas.locator('article:visible').first.get_attribute('data-v13-page-id')
  if not p.locator('[data-v16-panel=toolbox]:visible').count():dock('toolbox')
  command=p.locator(f'[data-v13-type="{typ}"][data-v13-action=add]:visible').first
  expect(command).to_be_visible();command.press('Enter')
  saved=snap(lambda d:any(o['type']==typ for o in d['visualObjects']))
  p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
  for locale in ('en','fa'):
   want='ltr' if locale=='en' else 'rtl'
   if host.get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
   expect(host).to_have_attribute('dir',want)
   p.mouse.move(960,590)
   p.wait_for_timeout(500)
   panel=p.locator('[data-v16-panel=properties]:visible')
   control=p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first
   expect(control).to_be_visible();control.press('Enter')
   p.mouse.move(960,590);p.wait_for_timeout(450)

   expect(panel).to_be_visible()
   pin=panel.locator('[data-v16-pin]:visible')
   if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
   p.locator('[data-v16-tab=properties]:visible').first.press('Enter')
   p.mouse.move(960,590);p.wait_for_timeout(450)

   for name in ('specific','general'):
    caption={'specific':('Specific','اختصاصی'),'general':('General','عمومی')}[name][locale=='fa']
    tab=panel.get_by_role('tab').filter(has_text=re.compile('^'+caption+'$'))
    if tab.get_attribute('aria-selected')!='true':tab.press('Enter')
    p.mouse.move(960,590);p.wait_for_timeout(400)
    tab.scroll_into_view_if_needed()
    front=tab.evaluate("e=>{const r=e.getBoundingClientRect(),at=e.getRootNode().elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {ok:!!at&&(at===e||e.contains(at)),rect:[r.x,r.y,r.width,r.height],at:at?.outerHTML.slice(0,350),tab:e.outerHTML.slice(0,350),panel:e.closest('[data-v16-panel]')?.outerHTML.slice(0,250)};}")
    if not front['ok']:p.screenshot(path=str(out/'obscured.png'));print('OBSCURED',front,flush=True)

    assert front["ok"],(typ,locale,name,'Properties tab obscured',p.locator('[data-v16-panel].v16-is-flyout:visible').count())

    ctrls=panel.evaluate("""e=>[...e.querySelectorAll('label,summary,h3,h4,.v18-property-label,button,input,textarea,select,[role=combobox],[role=spinbutton]')].filter(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().height>0&&x.checkVisibility({checkVisibilityCSS:true})&&!x.closest('[data-pb-original]')).map(x=>({tag:x.tagName,cls:typeof x.className==='string'?x.className:'',text:(x.innerText||x.getAttribute('aria-label')||x.getAttribute('placeholder')||'').trim().slice(0,120),dir:getComputedStyle(x).direction,align:getComputedStyle(x).textAlign,role:x.getAttribute('role')}))""")
    if name=='specific' and typ in ('text','image'):
     expected={'text':{'en':['Canvas text','Horizontal alignment','Text direction','Vertical alignment'],'fa':['متن روی بوم','چینش افقی','جهت نوشتار','چینش عمودی']},'image':{'en':['Image file'],'fa':['فایل تصویر']}}[typ][locale]
     labels=panel.locator('.v18-property-label > span:visible').all_inner_texts()
     assert all(x in labels for x in expected),(typ,locale,labels)
     if typ=='text':
      expectedHeading='Text · New text' if locale=='en' else 'متن · متن جدید'
      expect(panel.locator('[data-v18-inspector-target]')).to_have_text(expectedHeading)
     if typ=='image':
      placeholder=canvas.locator('[data-pb-editor-image-empty]:visible').first
      expect(placeholder).to_have_text('No image selected' if locale=='en' else 'تصویر انتخاب نشده')
      marker=placeholder.get_attribute('data-pb-editor-image-empty')
      assert marker is not None
      hint=panel.locator('[data-pb-image-logo-hint]')
      expect(hint).to_have_text('First add a Logo and a logo variant to the data tray.' if locale=='en' else 'ابتدا یک Logo و نسخهٔ لوگو به سینی اضافه کنید.')

    print(typ,locale,name,len(ctrls),'mismatch',[(c['tag'],c['text'],c['dir'],c['align']) for c in ctrls if c['dir']!=want and c['tag'] not in ('INPUT','TEXTAREA')],flush=True)
    rows.append({'type':typ,'locale':locale,'tab':name,'controls':ctrls})
    p.screenshot(path=str(out/f'{typ}-{locale}-{name}.png'))
    assert page()==saved and dbhash()==frozen
  if typ=='text':
   p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','ltr')
   panel=p.locator('[data-v16-panel=properties]:visible')
   p.locator('[data-v16-tab=properties]:visible').first.press('Enter')
   panel.get_by_role('tab',name='General',exact=True).press('Enter')
   oid=saved['visualObjects'][0]['id'];original=saved['visualObjects'][0]
   assert original.get('pbGeneratedTextName')
   for value in ('QA authored name','متن جدید'):
    raw=panel.locator('input[data-v13-property=name]')
    name=raw if raw.is_visible() else panel.locator('[data-v13-property=name] + .pb-ant-island').get_by_role('textbox')
    name.fill(value);name.press('Tab')
    changed=snap(lambda d:any(o['id']==oid and o['name']==value for o in d['visualObjects']))
   actual=next(o for o in changed['visualObjects'] if o['id']==oid)
   assert actual['name']=='متن جدید' and not actual.get('pbGeneratedTextName')
   for k,v in original.items():
    if k not in ('name','pbGeneratedTextName'):assert actual[k]==v,(k,actual[k],v)
   expect(panel.locator('[data-v18-inspector-target]')).to_have_text('Text · متن جدید')
   assert panel.locator('[data-pb-inspector-name-en]').count()==0
   p.screenshot(path=str(out/'text-en-authored-same-name.png'))
   p.locator('[data-pb-storage-state=saved]').wait_for();same=dbhash()
   p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','rtl')
   expect(panel.locator('[data-v18-inspector-target]')).to_have_text('متن · متن جدید')
   assert dbhash()==same
   rows.append({'type':'text','locale':'en-fa','tab':'authored-provenance','controls':[],'authoredNamePreserved':True})
 assert not errors and not native
 (out/'inspector-direction-proof.json').write_text(json.dumps({'observations':rows,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},ensure_ascii=False,indent=2));b.close()
