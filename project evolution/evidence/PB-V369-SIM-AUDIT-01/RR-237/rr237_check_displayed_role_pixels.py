"""Check the known synthetic large-photo RGB inside each genuine rendered Hotel View."""
import json, pathlib, sys
from PIL import Image
root = pathlib.Path(sys.argv[1])
r = json.loads((root/'results.json').read_text())
assert r['status']=='PASS' and len(r['visual'])==40
coords=[(80,100),(300,350),(400,720)]
evidence=[]
for case in r['visual']:
    pid=int(case['id'])
    png=root/case['filename']
    im=Image.open(png).convert('RGB')
    assert 1190<=im.width<=1192 and 841<=im.height<=843
    found=[im.getpixel(point) for point in coords]
    expected=(255,255,255) if pid in (1020,1040) else ((205+pid)%256,27,38)
    assert found == [expected]*len(coords), {'pid':pid,'expected':expected,'actual':found}
    evidence.append({'projectId':pid,'sample_pixels':found,'expected':expected,'size':im.size,'missingLarge':pid in (1020,1040)})
output={'status':'PASS','positions':coords,'tested_projects':len(evidence),'known_pixels':evidence,
        'interpretation':'The reserved large-role photo region held only the expected project-specific, deliberately uniform generated color, or remained empty when large was absent. These are synthetic photo-role witnesses, not pictures of real hotels.'}
(root/'actual-large-role-pixel-checks.json').write_text(json.dumps(output,indent=2)+'\n')
print('Actual named RGB role for 38 projects and white placeholder for two: PASS')
