import collections,json,math,pathlib,re,sys
src,out=map(pathlib.Path,sys.argv[1:3]);data=json.loads(src.read_bytes());out.mkdir(exist_ok=True,parents=True)
scope=data['scope']; meta=data['reportMeta']; issues=data['issues']
assert scope['scannedPageCount']==scope['portfolioPageCount']==43 and scope['completeWithinScope']
assert meta==dict(totalInput=271,invalid=0,duplicates=0,truncated=0) and len(issues)==271
assert data['summary']['error']==0 and data['summary']['warning']==271
fonts=collections.Counter();dpicnt=collections.Counter(); per=collections.defaultdict(collections.Counter); rows=[]
for issue in issues:
 row=dict(issue); page=issue['pageNumber'];typ=issue['type'];per[page][typ]+=1
 assert issue['severity']=='warning' and scope['pages'][page-1]['pageId']==issue['pageId']
 if typ=='fontFallback':
  x=re.search('«([^»]+)»',issue['message']);assert x
  family=x.group(1);fonts[family]+=1
  row.update(qualityClass='typography_fidelity_unverified_in_isolated_chromium',requestedFont=family,
   impact='Glyph widths, line wrapping, alignment, and print appearance may differ. This finding is not a proven missing glyph or failed printer.',
   correctiveDecision='Confirm intended and licensed font family resolves on the target Windows/print environment, then compare glyph fit and wrapping against authored pages; preserve actual report until reverified.')
 elif typ=='imageDpi':
  x=re.search(r'حدود\s+(\d+)\s+DPI\s+در برابر هدف\s+(\d+)',issue['message']);assert x
  dpi,goal=map(int,x.groups());assert goal==150 and dpi<goal; band='<75' if dpi<75 else '75–119' if dpi<120 else '120–149';dpicnt[band]+=1
  row.update(qualityClass='effective_image_dpi_below_configured_target',measuredDpi=dpi,targetDpi=goal,band=band,
   impact='Actual effective photo resolution after authored crop/scale is below this print profile; softness can show at intended size. Not a broken or substituted asset.',
   correctiveDecision='Verify print-detail requirement on this particular photo; use approved higher-resolution original or reduce physical scale if compatible with the authored crop. Never fabricate or silently substitute a picture.')
 else:raise AssertionError(typ)
 rows.append(row)
assert sum(fonts.values())==214 and sum(dpicnt.values())==57
(out/'actual-all-271-classified.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
summary=dict(status='ALL_271_CLASSIFIED',evidence='Actual untruncated JSON export from V419 Graphics Diagnostics Center and typed existing product reason per page/object',versions=[data['appVersion']],scope=scope,control=data['summary'],requestedFontCounts=dict(fonts),effectiveDpiBands=dict(dpicnt),pageTypeCounts={n:dict(x) for n,x in sorted(per.items())},physicalPrinterAcceptance='NOT_RUN')
(out/'actual-271-classification-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:summary[k] for k in ['status','requestedFontCounts','effectiveDpiBands']},ensure_ascii=False))
