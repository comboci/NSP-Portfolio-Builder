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
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000)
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
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))


 import fitz
 def catalog():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as q:
   row=q.execute("SELECT PagePayload FROM PB_Page WHERE Id=?",(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next((page for w in [json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0])]+[x['data'] for x in json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0]).get('projectWorkspaces',[]) if x.get('data')] for pf in w.get('portfolios',[]) for page in pf['pages'] if page['id']==pid),None)
 def models_now():
  return {f["id"]:[page_at(pg["id"]) for pg in f["pages"]] for f in catalog()["portfolios"]}
 def wait(pred):
  end=time.monotonic()+15
  while time.monotonic()<end:
   v=pred()
   if v:return v
   p.wait_for_timeout(80)
  raise AssertionError('wait failed')
 def add_text(marker):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.click()
  article=canvas.locator('article[data-v13-page-id]:visible').first
  obj=article.locator('[data-v13-object-id].v13-is-selected').first
  expect(obj).to_be_visible();p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick()
  edit=article.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(marker);edit.press('Control+Enter')
  pid=article.get_attribute('data-v13-page-id')
  return wait(lambda:next((obj for obj in (page_at(pid) or {}).get('visualObjects',[]) if obj.get('text')==marker),None))
 def save_return():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  save=p.get_by_role('dialog',name='Save page changes',exact=True);expect(save).to_be_visible();save.get_by_role('button',name='Save and return',exact=True).click();expect(save).not_to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(300)


 sourceId=catalog()['activeWorkspaceId'];sourcePf=catalog()['activePortfolioId'];sourceMarker='QA source document محفوظ'
 original=add_text(sourceMarker);save_return()
 def scoped(project,portfolio,page_id):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?',(project,portfolio,page_id)).fetchone()
   if not row:return None
   if row[0]:return json.loads(row[0])
   workspace=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   core=workspace if workspace['activeWorkspaceId']==project else next((x['data'] for x in workspace.get('projectWorkspaces',[]) if x['id']==project),None)
   if not core:return None
   return next((x for f in core.get('portfolios',[]) if f['id']==portfolio for x in f.get('pages',[]) if x['id']==page_id),None)
 sourceModel=scoped(sourceId,sourcePf,pg);assert sourceModel and sourceModel['visualObjects'][0]['text']==sourceMarker
 prior={x['id'] for x in catalog().get('projectWorkspaces',[])}|{sourceId}
 row=p.locator(f'tr[data-row-key="{sourceId}"]');copy=row.get_by_role('button',name='Copy',exact=True);expect(copy).to_be_enabled();copy.press('Enter')
 created=wait(lambda:next((x for x in catalog().get('projectWorkspaces',[]) if x['id'] not in prior),None));copyId=created['id'];assert copyId!=sourceId
 copyPf=created['data']['activePortfolioId'];assert copyPf!=sourcePf
 copied=scoped(copyId,copyPf,pg);assert copied==sourceModel;assert scoped(sourceId,sourcePf,pg)==sourceModel;print('COPY EXACT',sourceId,copyId,sourcePf,copyPf,flush=True)
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'copy-created-en.png'))
 copyRow=p.locator(f'tr[data-row-key="{copyId}"]');card=copyRow.locator('xpath=following-sibling::tr[1]').locator('.v223-pf-item:visible')
 if not card.count():copyRow.locator('.pb-project-link').click()
 card.get_by_role('button',name='Open',exact=True).press('Enter');wait(lambda:catalog()['activeWorkspaceId']==copyId);expect(canvas.locator(f'article[data-v13-page-id="{pg}"]:visible')).to_be_visible()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 obj=art.locator(f'[data-v13-object-id="{original["id"]}"].v13-editable:visible');obj.dblclick();edit=art.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();changed='QA copied only متن مستقل';edit.fill(changed);edit.press('Control+Enter');expect(obj).to_contain_text(changed)
 updated=wait(lambda:scoped(copyId,copyPf,pg) if (scoped(copyId,copyPf,pg) or {}).get('visualObjects',[{}])[0].get('text')==changed else None);assert scoped(sourceId,sourcePf,pg)==sourceModel
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'copy-edited-fa.png'));frozen=dbhash()
 p.reload();expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert scoped(copyId,copyPf,pg)==updated and scoped(sourceId,sourcePf,pg)==sourceModel and dbhash()==frozen
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'copy-proof.json').write_text(json.dumps({'version':'V767','sourceProjectId':sourceId,'sourcePortfolioId':sourcePf,'copyProjectId':copyId,'copyPortfolioId':copyPf,'localPageId':pg,'sourceModel':sourceModel,'initialCopy':copied,'changedCopy':updated,'sourceExact':True,'reloadExact':True,'sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS PROJECT COPY SAVE AS EQUIVALENT',flush=True);b.close()
