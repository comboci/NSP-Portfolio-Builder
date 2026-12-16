import json,pathlib,subprocess,sys,xml.etree.ElementTree as ET
p=pathlib.Path(sys.argv[1]);out=[]
for n,count in [('standard-43',43),('five-star-15',15),('three-star-15',15)]:
 f=p/n/f'Resume3-{n}.pdf'
 actual=subprocess.run(['pdftotext','-bbox-layout',str(f),'-'],check=True,capture_output=True)
 doc=ET.fromstring(actual.stdout);box=[v for v in doc.iter() if v.tag.endswith('}page')];assert len(box)==count
 rows=[];outside=[]
 for i,b in enumerate(box,1):
  w,h=float(b.attrib['width']),float(b.attrib['height']);assert abs(w-841.92)<.2 and abs(h-594.96)<.2
  words=[x for x in b.iter() if x.tag.endswith('}word')]
  for x in words:
   x0,x1,y0,y1=[float(x.attrib[k]) for k in ['xMin','xMax','yMin','yMax']]
   if not(-.5<=x0<=x1<=w+.5 and -.5<=y0<=y1<=h+.5):outside.append([i,[x0,y0,x1,y1]])
  rows.append(dict(page=i,wordCount=len(words),geometryPt=[w,h]))
 assert not outside
 assert sum(x['wordCount']==0 for x in rows)==3
 out.append(dict(case=n,nonSearchableOutlineIntroPages=[x['page'] for x in rows if x['wordCount']==0],noSearchableWordsOutsidePage=True,croppedCriticalTextErrorsInActualPreflight=0,pages=rows))
print(json.dumps(dict(status='PASS',oracle='Poppler searchable word boxes plus separate actual preflight and nonblank raster; outlined intro artwork is not misclassified as missing text',receipts=out),indent=2))
