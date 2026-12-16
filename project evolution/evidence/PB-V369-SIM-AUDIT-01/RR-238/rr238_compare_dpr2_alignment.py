import pathlib,json,sys,math
import numpy as np
from PIL import Image
root=pathlib.Path(sys.argv[1]);a=json.loads((root/'V361/results.json').read_text());b=json.loads((root/'V399/results.json').read_text())
assert a['status']==b['status']=='PASS'
rows=[]
for x,y in zip(a['pages'],b['pages'][:3],strict=True):
 assert x['id']==y['id']
 o=np.asarray(Image.open(root/'V361'/x['filename']).convert('RGB'),dtype=np.int16);n=np.asarray(Image.open(root/'V399'/y['filename']).convert('RGB'),dtype=np.int16)
 anchors=[x['rect'][:2],y['render']['layout']['rect'][:2]]
 shift=[round((nv-math.floor(nv))*2)-round((ov-math.floor(ov))*2) for ov,nv in zip(*anchors)]
 w=min(o.shape[1],n.shape[1])-8;h=min(o.shape[0],n.shape[0])-8
 def score(dx,dy):
  delta=np.abs(o[4:4+h,4:4+w]-n[4+dy:4+dy+h,4+dx:4+dx+w])
  return round(float((delta.max(axis=2)>32).mean())*100,4)
 rows.append({'page_id':x['id'],'measured_css_anchors':anchors,'measured_raster_shapes':[list(o.shape[:2]),list(n.shape[:2])],
              'declared_integer_phase_alignment':shift,'raw_percent_channel_error_gt32':score(0,0),'after_declared_alignment_percent_channel_error_gt32':score(*shift)})
(root/'objective-phase-control.json').write_text(json.dumps({'status':'DIFFERENCE_REMAINS','independent_actual_browser_scale':2,'results':rows},indent=2)+'\n')
