"""Compare actual reference frames; do not assert pixel parity on a failed or unverified capture."""
import collections, hashlib, json, pathlib, re, sys
from PIL import Image, ImageChops

root = pathlib.Path(sys.argv[1])
older = json.loads((root/'V361/results.json').read_text())
newer = json.loads((root/'V399/results.json').read_text())
assert older['status'] == newer['status'] == 'PASS'
norm=lambda text:' '.join(re.sub(r'[\u200b-\u200f\ufeff]', '', re.sub(r'@font-face\s*\{[^}]*\}', '', text)).split())
rows=[]
for a,b in zip(older['pages'],newer['pages'][:3],strict=True):
    assert a['id'] == b['id']
    paths = (root/'V361'/a['filename'],root/'V399'/b['filename'])
    records = [Image.open(p).convert('RGB') for p in paths]
    width = min(i.width for i in records)
    height = min(i.height for i in records)
    assert all(abs(i.width-width)<=1 and abs(i.height-height)<=1 for i in records), [i.size for i in records]
    # Retain the edge difference count separately; allow only the observed 1px
    # Chrome pixel-enclosing round-off when choosing the common sample.
    full = ImageChops.difference(*(i.crop((0,0,width,height)) for i in records))
    bounded = full.crop((2,2,width-2,height-2))
    counts = collections.Counter(max(px) for px in bounded.getdata())
    major = sum(c for v,c in counts.items() if v>32)
    diff_name=a['id']+'-objective-pixel-difference.png'
    full.save(root/diff_name)
    text = [norm(a['text']),norm(b['render']['layout']['text'])]
    rows.append(dict(page_id=a['id'], css_geometry_v361=[a['width'],a['height']],css_geometry_v399=[b['render']['cssWidth'],b['render']['cssHeight']],
       png_dimensions=[list(i.size) for i in records], raw_changed_bbox=full.getbbox(),major_interior_pixels=major,
       major_interior_fraction=major/((width-4)*(height-4)), exact_interior_pixels=counts[0],text_equal=text[0]==text[1],
       text_sha256=[hashlib.sha256(x.encode()).hexdigest() for x in text],true_capture_sha256=[hashlib.sha256(p.read_bytes()).hexdigest() for p in paths],diff_png=diff_name))
summary=dict(status='REVIEW_DIFF' if any(x['major_interior_pixels'] or not x['text_equal'] or x['css_geometry_v361']!=x['css_geometry_v399'] for x in rows) else 'PASS_VISIBLE_INTRO_REFERENCE',
  paired_versions=['361.0.0','399.0.0'],per_page=rows,important='Only fixed intro pages; any observed differences need review before declaring visual parity. No physical printer claim.')
(root/'objective-visual-differences.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False))
