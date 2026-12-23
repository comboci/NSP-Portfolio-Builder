import os,json,sqlite3,hashlib,time,zipfile,re,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'];db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19012' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
fixture=base/'resume3-authorized/Resume3-Office-Live.zip'
sha=lambda x:hashlib.sha256(x).hexdigest()
assert sha(fixture.read_bytes())=='ac97feef45d06394d1e6b3d08890a5d505fe23333e69c2ed486ce20492b98da1'
with zipfile.ZipFile(fixture) as z:
 assert z.testzip() is None
 source=json.loads(z.read('project file/Resume3-Office-Live/project.json'))
 expected_images=sorted(sha(z.read(f)) for f in z.namelist() if f.startswith('Image/'))
original=source['project']['data']['portfolios'][0]['pages'];counts=[len(p['visualObjects']) for p in original];assert counts==[52,149,98,3]
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return sha('\n'.join(q.iterdump()).encode())
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
  rows=q.execute('SELECT Id,PagePayload FROM PB_Page ORDER BY Position').fetchall()
  stored={p['id']:p for p in w.get('pages',[])}
  return w,[(i,json.loads(p) if p else stored[i]) for i,p in rows if p or i in stored]
def compare(actual):
 old={x['id']:x for x in original}
 cur={i:p for i,p in actual if i in old}
 print('SOURCE PAGE MATCH COUNT',len(cur),flush=True)
 if len(cur)!=4:return False
 for i,p in cur.items():
  src=old[i]
  a={x['id']:x for x in src['visualObjects']};b={x['id']:x for x in p['visualObjects']}
  assert len(a)==len(b) and set(a)==set(b)
  for k,x in a.items():
   y=b[k]
   for field in ('x','y','w','h','width','height','rotation','text','type','name'):
    if field in x:assert y.get(field)==x[field],f'object field changed: {field}'
 return True
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(type(e).__name__));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 started=time.monotonic();p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 opener=p.get_by_role('button',name='Open a JSON or ZIP project file',exact=True);expect(opener).to_be_visible()
 with p.expect_response(lambda r:'/api/v1/transport/zip/import' in r.url) as resp:
  with p.expect_file_chooser() as fc:opener.click()
  fc.value.set_files(fixture)
 assert resp.value.status==200, f'ZIP API status {resp.value.status}'
 print('ZIP API HTTP 200',flush=True);zip_elapsed=round(time.monotonic()-started,3)
 end=time.monotonic()+45
 while time.monotonic()<end:
  w,rows=snapshot()
  if len(rows)>=4:break
  p.wait_for_timeout(100)
 print('SQL page rows',len(rows),flush=True)
 assert compare(rows)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 w,first=snapshot();frozen=digest()

 # Imported project must open through visible UI.
 name=source['project']['name']
 link=p.get_by_role('button',name=name,exact=True);expect(link).to_be_visible()
 row=p.locator('tr').filter(has=link);expect(row).to_have_count(1)
 if not p.get_by_role('button',name='Open',exact=True).count():link.click()
 buttons=p.get_by_role('button',name='Open',exact=True);assert buttons.count()==1
 buttons.first.click()
 canvas=p.locator('[data-v13-canvas-host]')
 first_id=original[0]['id']
 expect(canvas.locator(f'article[data-v13-page-id="{first_id}"]:visible')).to_be_visible(timeout=25000)
 p.locator('[data-pb-storage-state=saved]').wait_for()

 # Actual running live context from imported query. It may refresh automatically on open.
 def context_state():
  workspace,_=snapshot()
  return next(x for x in workspace['portfolios'][0]['nspDataControls'] if x['type']=='hotelContext')
 end=time.monotonic()+25
 while time.monotonic()<end:
  ctrl=context_state()
  if (ctrl.get('snapshot') or {}).get('records'):break
  p.wait_for_timeout(100)
 records=(ctrl.get('snapshot') or {}).get('records',[])
 print("LIVE RECORD COUNT",len(records),flush=True)
 requests=[json.loads(line) for line in (Path(os.environ['HOME'])/'mock.log').read_text().splitlines() if line.startswith('{')]
 queries=[x for x in requests if x.get('queryAudit')]
 print('OFFICE REQUESTS',[(x.get('method'),x.get('route'),x.get('status')) for x in requests if x.get('route')],flush=True)
 if not records:
  # Select the existing imported control through the bottom tray; report observed route.
  print('CONTROL UI',p.locator('[data-nsp-control-id]').count(),flush=True)
  raise AssertionError("Imported live snapshot not loaded")
 assert queries and all(x['entity']=='projects' for x in queries)
 expected_fixture=json.loads((base/'repo/project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json').read_text())['office']['projects']
 eligible=sorted(x['id'] for x in expected_fixture if x['useInPortfolio'] and not x['isArchived'] and not x['isPartyOnly'] and not x['mergedIntoProjectId'])
 actual=sorted(int(x['recordId']) for x in records)
 assert actual==eligible, (actual,eligible)
 assert [i for item in queries for i in item['returnedIds']]==eligible

 p.locator('[data-pb-storage-state=saved]').wait_for()
 w,first=snapshot();assert compare(first);frozen=digest();assert len(w['pages'])==43
 open_elapsed=round(time.monotonic()-started,3)
 cdp=c.new_cdp_session(p);cdp.send('Performance.enable');metrics_before={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics'] if x['name'] in ['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents']}
 print('METRICS',metrics_before,flush=True)
 generated=[]; warnings=[];phase=[]
 for lang in ('en','fa'):
  phase_start=time.monotonic()
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  assert digest()==frozen
  trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter')
  dlg=p.get_by_role('dialog',name='Print preview' if lang=='en' else 'پیش‌نمایش چاپ',exact=True)
  expect(dlg).to_be_visible(timeout=40000)
  # Only store the accessible language header; no private document artwork.
  print('PREVIEW',lang,'article count',dlg.locator('article[data-v13-page-id]').count(),flush=True)
  assert dlg.locator('article[data-v13-page-id]').count()==43
  title=dlg.get_by_text('Print preview' if lang=='en' else 'پیش‌نمایش چاپ',exact=True)
  if title.count() and title.first.is_visible():title.first.screenshot(path=str(out/f'resume3-ui-{lang}.png'))
  invocations=p.evaluate('window.__pbTestPrintInvocations')
  printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if lang=='en' else 'چاپ / PDF',exact=True).first
  expect(printer).to_be_visible(timeout=10000);printer.click()
  warning=p.get_by_text(re.compile('print preflight warning|continue printing' if lang=='en' else 'هشدار پیش‌بررسی چاپ.*با این وضعیت چاپ ادامه',re.I)).last
  deadline=time.monotonic()+70; confirmed=0
  while time.monotonic()<deadline and p.evaluate('window.__pbTestPrintInvocations')==invocations:
   if warning.is_visible():
    btn=p.get_by_role('dialog').last.get_by_role('button',name='Confirm' if lang=='en' else 'تأیید',exact=True)
    if btn.is_visible():btn.click();confirmed+=1
   p.wait_for_timeout(100)
  warnings.append([lang,confirmed])
  assert p.evaluate('window.__pbTestPrintInvocations')==invocations+1, 'Print action did not produce snapshot'
  live=p.locator('body > #v37-print-snapshot.pb-standalone-print')
  assert live.count()==1 and live.locator('article[data-v13-page-id]').count()==43
  file=Path(os.environ['HOME'])/f'resume3-private-{lang}.pdf'
  p.set_default_timeout(120000);p.pdf(path=str(file),prefer_css_page_size=True,print_background=True)
  print('PDF CREATED',lang,file.stat().st_size,flush=True);phase.append({'locale':lang,'seconds':round(time.monotonic()-phase_start,3),'pdfBytes':file.stat().st_size})
  generated.append(file)
  p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  dlg.get_by_role('button',name=re.compile('^Close' if lang=='en' else '^بستن')).last.click()
  expect(dlg).not_to_be_visible()
  assert digest()==frozen
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 assert compare(snapshot()[1]) and digest()==frozen
 from PIL import Image,ImageChops
 rasters=[];pdfs=[]
 for f in generated:
  info=subprocess.check_output(['pdfinfo',str(f)],text=True)
  count=int(re.search(r'^Pages:\s+(\d+)$',info,re.M).group(1))
  print('PDF PAGES',f.stem,count,flush=True)
  prefix=f.with_suffix('')
  subprocess.run(['pdftoppm','-png','-r','60',str(f),str(prefix)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  images=sorted(prefix.parent.glob(prefix.name+'-*.png'))
  assert len(images)==count
  rasters.append(images)
  pdfs.append({'pageCount':count,'sha256':sha(f.read_bytes()),'bytes':f.stat().st_size})
 diffs=[]
 for n,(f,g) in enumerate(zip(*rasters),1):
  a=Image.open(f).convert('RGB');b_img=Image.open(g).convert('RGB')
  box=ImageChops.difference(a,b_img).getbbox() if a.size==b_img.size else 'SIZE_MISMATCH'
  diffs.append({'page':n,'enSize':a.size,'faSize':b_img.size,'differenceBounds':box,'enPixelSHA256':sha(a.tobytes()),'faPixelSHA256':sha(b_img.tobytes())})
 print('PDF DIFFERENCES',sum(x['differenceBounds'] is not None for x in diffs),'out of',len(diffs),flush=True)
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  assert q.execute('pragma integrity_check').fetchone()[0]=='ok'
  fk=q.execute('pragma foreign_key_check').fetchall();assert not fk
  cols=[x[1] for x in q.execute('pragma table_info(PB_Asset)')];print('ASSET columns',cols,flush=True)
  asset_count=q.execute('select count(*) from PB_Asset').fetchone()[0]
  assert sorted(r[0].lower() for r in q.execute('select Sha256 from PB_Asset'))==expected_images
 metrics_after={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics'] if x['name'] in ['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents']}
 proof={'task':'DQA-099','zipElapsedSecondsFromStartup':zip_elapsed,'openAndOfficeElapsedSecondsFromStartup':open_elapsed,'phase':phase,'browserMetricsBefore':metrics_before,'browserMetricsAfter':metrics_after,'totalElapsedSeconds':round(time.monotonic()-started,3),'sqliteBytes':db.stat().st_size,'version':'V767','scope':'Original SHA-matched Resume3 ZIP import via browser chooser and actual HTTP ZIP transport. Source page and object IDs, counts and selected geometry/text fields compared to SQLite. EN/FA/EN read-only language switching; SQLite integrity and foreign-key check. Actual print preview, print snapshot and headless PDF generation on imported original with 40 synthetic mock records. Private PDF/raster bytes local only, safe aggregate comparison.','sourceSha256':sha(fixture.read_bytes()),'sourceImageSHA256':expected_images,'pageCounts':counts,'totalObjects':sum(counts),'sqliteExactOnLocale':digest()==frozen,'pdfs':pdfs,'rasterComparison60dpi':diffs,'warningsConfirmed':warnings,'pageCountCorrect':all(x['pageCount']==43 for x in pdfs),'renderedPagesEqual':len(diffs)==43 and all(x['differenceBounds'] is None for x in diffs),'sourceObjectFieldsExact':True,'mockEligibleRecordIds':actual,'queries':queries,'assetRowCount':asset_count,'assetOriginalSHA256Exact':True,'httpStatus':200,'browser':b.version,'screenshots':{x.name:sha(x.read_bytes()) for x in out.glob('resume3-ui-*.png')}}
 (out/'resume3-proof.json').write_text(json.dumps(proof,indent=2)+'\n')
 print('PDF CHECK COMPLETE',flush=True);assert proof['pageCountCorrect'] and proof['renderedPagesEqual'];b.close()
