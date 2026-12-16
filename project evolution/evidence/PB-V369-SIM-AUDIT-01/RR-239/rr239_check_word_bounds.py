"""Independent Poppler text-box bounds; does not claim authored vector paths are searchable text."""
import json,pathlib,subprocess,sys,xml.etree.ElementTree as Et
root=pathlib.Path(sys.argv[1]); cases=[]; pc=0
for name,total in (('standard-43',43),('five-star-15',15),('three-star-15',15)):
    f=root/name/f'Resume3-{name}.pdf';assert f.is_file()
    a=subprocess.check_output(['pdftotext','-bbox',str(f),'-'])
    xml=Et.fromstring(a); docs=xml.findall('.//{*}page');assert len(docs)==total
    pages=[]
    for i,p in enumerate(docs,1):
        w,h=float(p.attrib['width']),float(p.attrib['height'])
        words=p.findall('{*}word')
        out=[]
        for x in words:
            l,t,r,b=(float(x.attrib[k]) for k in ('xMin','yMin','xMax','yMax'))
            if not (-0.5<=l<=r<=w+0.5 and -0.5<=t<=b<=h+0.5):
                out.append(dict(text=x.text, bounds=[l,t,r,b]))
        pages.append(dict(page=i,searchable_word_boxes=len(words),outside=out))
    cases.append(dict(name=name,page_count=total,pages=pages,all_boxes_inside=not any(x['outside'] for x in pages)))
    pc+=total
r=dict(status='PASS' if all(x['all_boxes_inside'] for x in cases) else 'FAIL',physical_pdf_pages=pc,cases=cases,
       scope='Searchable output word boxes only; non-searchable source text outlines and actual clip cannot be inferred from the word boxes alone.')
(root/'poppler-physical-word-bounds.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'status':r['status'],'physical_pdf_pages':pc,'out_of_page_words':sum(len(p['outside']) for x in cases for p in x['pages'])}))
