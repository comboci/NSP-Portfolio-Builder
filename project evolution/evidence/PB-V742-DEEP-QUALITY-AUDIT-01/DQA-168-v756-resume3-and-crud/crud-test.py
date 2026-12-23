import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V756',exact=True).first).to_be_visible(timeout=30000)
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


 tool=p.locator('[data-v13-type=shape][data-v13-action=add]:visible')
 if not tool.count():dock('toolbox')
 tool.first.click();first=snap(lambda d:len(d['visualObjects'])==1)
 p.get_by_role('button',name='Add page',exact=True).first.click()
 matcher=p.locator('[data-v85-page]:visible')
 expect(matcher).to_have_count(2)
 page2=matcher.nth(1).get_attribute('data-v85-page')
 assert page2!=pg and page2
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row
   if row[0]:return json.loads(row[0])
   return next(x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pid)
 second=page_at(page2)
 assert second.get('pbDefaultName')
 matcher.first.click()
 expect(canvas.locator('article[data-v13-page-id="'+pg+'"]:visible')).to_have_count(1)
 beforeHistory=page_at(pg);otherHistory=page_at(page2)
 undo=p.locator('[data-v13-action=undo]:visible').first;expect(undo).to_be_enabled();undo.press('Enter')
 end=time.monotonic()+12
 while time.monotonic()<end and len(page_at(pg)['visualObjects']):p.wait_for_timeout(80)
 undone=page_at(pg);assert len(undone['visualObjects'])==0 and page_at(page2)==otherHistory
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'undo.png'))
 redo=p.locator('[data-v13-action=redo]:visible').first;expect(redo).to_be_enabled();redo.press('Enter')
 end=time.monotonic()+12
 while time.monotonic()<end and page_at(pg)!=beforeHistory:p.wait_for_timeout(80)
 assert page_at(pg)==beforeHistory and page_at(page2)==otherHistory
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'redo.png'))
 (out/'undo-redo-sql-proof.json').write_text(json.dumps({'before':beforeHistory,'undone':undone,'redone':page_at(pg),'otherPageExact':page_at(page2)==otherHistory},ensure_ascii=False,indent=2)+'\n')


 def thumb(id):return p.locator('.v85-page-item[data-v85-page="'+id+'"]:visible')
 def action(id,mode):
  thumb(id).click(button='right',position={'x':14,'y':14})
  p.locator('[data-pb-page-command="'+mode+'"]:visible').click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()


 records=[]
 def catalog():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def order():
  w=catalog();return [x['id'] for x in next(y for y in w['portfolios'] if y['id']==w['activePortfolioId'])['pages']]
 def wait(pred):
  until=time.monotonic()+15
  while time.monotonic()<until:
   if pred():return
   p.wait_for_timeout(80)
  raise AssertionError(('wait failed',order()))
 def save(label,extra=None):
  records.append({'step':label,'order':order(),'data':extra});(out/'page-lifecycle-proof.json').write_text(json.dumps({'version':'V756','browser':b.version,'records':records,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
  p.screenshot(path=str(out/(label+'.png')))
 assert order()==[pg,page2];save('create')
 action(pg,'copy')
 expect(matcher).to_have_count(3,timeout=15000);cloneId=matcher.nth(1).get_attribute('data-v85-page');assert cloneId not in [pg,page2]
 wait(lambda:order()==[pg,cloneId,page2])
 cloned=page_at(cloneId);assert page_at(pg)==first and page_at(page2)==second
 oldShape=first['visualObjects'][0];newShape=cloned['visualObjects'][0]
 assert oldShape['id']!=newShape['id'] and len(cloned['visualObjects'])==1
 assert all(oldShape.get(k)==newShape.get(k) for k in ('type','x','y','w','h','background','stroke','name'))
 save('duplicate',{'sourceObject':oldShape['id'],'cloneObject':newShape['id']})
 action(cloneId,'rename')
 dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 dlg.get_by_role('textbox').fill('QA صفحه اختصاصی 752');dlg.get_by_role('button',name='Confirm',exact=True).click()
 wait(lambda:page_at(cloneId)['title']=='QA صفحه اختصاصی 752')
 save('rename')
 thumb(cloneId).locator('[data-v85-move="1"]:visible').click()
 wait(lambda:order()==[pg,page2,cloneId]);save('reorder-down')
 thumb(cloneId).locator('[data-v85-move="-1"]:visible').click()
 wait(lambda:order()==[pg,cloneId,page2]);save('reorder-up')
 def format(id,group,value):
  thumb(id).click(button='right',position={'x':14,'y':14})
  p.locator('[data-pb-page-group="'+group+'"]:visible').click()
  option=p.locator('[data-pb-page-command="'+group+'"][data-pb-page-value="'+value+'"]:visible');expect(option).to_be_visible();p.screenshot(path=str(out/(group+'-'+value+'-menu.png')));option.click()
 for lang,changes in [('en',[('paper','A3','paperSize'),('orientation','landscape','orientation'),('writing-direction','ltr','writingDirection')]),('fa',[('writing-direction','rtl','writingDirection'),('orientation','portrait','orientation'),('paper','A4','paperSize')])]:
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  for group,value,field in changes:
   orig=page_at(cloneId);format(cloneId,group,value);wait(lambda:page_at(cloneId).get('pageStyleOverrides',{}).get(field)==value);current=page_at(cloneId)
   assert current['visualObjects']==orig['visualObjects'] and page_at(pg)==first and page_at(page2)==second
   save(lang+'-'+field,{'value':value,'objectsExact':True,'sourcePagesExact':True,'style':current.get('pageStyleOverrides')})
 p.locator('[data-pb-storage-state=saved]').wait_for();before=dbhash()
 action(cloneId,'delete');dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 dlg.get_by_role('button',name='انصراف',exact=True).click()
 assert order()==[pg,cloneId,page2] and dbhash()==before;save('delete-cancel')
 action(cloneId,'delete');dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 dlg.get_by_role('button',name='تأیید',exact=True).click()
 wait(lambda:order()==[pg,page2]);assert page_at(pg)==first and page_at(page2)==second
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 save('delete-confirm',{'sourcePagesExact':True});print('PASS PAGE LIFECYCLE',flush=True);b.close()
