import collections,json,pathlib,re,sys
root=pathlib.Path(sys.argv[1]); a=root/'standard-43'
status=json.loads((root/'results.json').read_bytes()); assert status['status']=='PASS'
center=json.loads((a/'actual-full-graphics-center-export.json').read_bytes())
cases=status['cases'];by={x['case']:x for x in cases}
s=by['standard-43'];assert center['summary']['warning']==s['check']['warningCount']==271 and len(center['issues'])==271
stand=json.loads((a/'standalone-displayed-first-rows.json').read_bytes())
def native_row(line):
 m=re.fullmatch(r'(هشدار|خطا)،\s*صفحه\s*(\d+)\s*:\s*(.+)',line.strip(),re.DOTALL);assert m,line
 return 'warning' if m[1]=='هشدار' else 'error',int(m[2]),' '.join(m[3].split())
cnt=collections.Counter((x['severity'],x['pageNumber'],' '.join(x['message'].split())) for x in center['issues'])
visible=collections.Counter(native_row(x) for x in stand)
assert len(stand)==80; assert not (visible-cnt), visible-cnt
expected=['standard-43','five-star-15','three-star-15']
assert list(by)==expected
for name,v in by.items():
 assert v['nativeBridgeConfirmed'] and v['pdfPages']==(43 if name=='standard-43' else 15) and v['allPagesHaveVisibleInk']==v['pdfPages']
 assert len(v['previewAndNativePageIds'])==v['pdfPages'] and len(set(v['previewAndNativePageIds']))==v['pdfPages']
 assert len(v['exactHotelOrder'])==v['pdfPages']-3 and len(set(v['exactHotelOrder']))==len(v['exactHotelOrder'])
 warn=int(re.search(r'(\d+) هشدار پیش‌بررسی',v['preflightWarnings'][0])[1]) if v['preflightWarnings'] else 0
 assert warn==v['check']['warningCount']
 assert v['check']['rowsDisplayed']==min(80,warn)
 assert all(abs(w-841.92)<0.2 and abs(h-594.96)<0.2 for w,h in v['physicalPdfPoints'])
 assert v['unchangedSourceDatabase']
print(json.dumps(dict(status='PASS',fullGraphicsCenterCount=271,standalonePreviewCount=271,standaloneVisibleMappedRows=80,actualNativePrintCount=271,typedRowsFull=271,threeReceipts=[dict(case=v['case'],pages=v['pdfPages'],warnings=v['check']['warningCount'],shown=v['check']['rowsDisplayed'],knownOrderedHotelIds=v['exactHotelOrder'],pdfSha256=v['pdfSha256']) for v in cases],caveat='Physical printer and acceptance of unresolved warnings remain outside this isolated comparison.'),ensure_ascii=False,indent=2))
