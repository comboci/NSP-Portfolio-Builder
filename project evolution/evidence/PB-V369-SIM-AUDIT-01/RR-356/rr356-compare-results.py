import json,sys
from pathlib import Path
b,a=[json.loads(Path(x).read_bytes()) for x in sys.argv[1:3]]
assert all(x['status']=='OBSERVED' and x['sqliteExactRenderedRecordIdsSystemsAndPageIds'] and x['geometryValid'] for x in [b,a])
assert not b['wordCheck'] and a['wordCheck']
before={(x['record'],x['word']):x['lines'] for x in b['renderMeasurements']}
after={(x['record'],x['word']):x['lines'] for x in a['renderMeasurements']}
assert before[('1007','Management')]==before[('1007','Interactive')]==2
assert set(after)==set(before) and all(n==1 for n in after.values())
for old,new in zip(b['cases'],a['cases'],strict=True):
 assert old['record']==new['record'] and old['registeredLabels']==new['registeredLabels']
 assert old['images']==new['images']==2 and old['logoMappingCount']==new['logoMappingCount']==2
 assert [x['text'] for x in old['captions']]==[x['text'] for x in new['captions']]
print(json.dumps({'status':'PASS','records':[c['record'] for c in a['cases']],'measuredLines':[{'record':k[0],'token':k[1],'V415':n,'V416':after[k]} for k,n in before.items()],'sameCaptionsSameLogoCount':True,'validGeometry':True,'sqliteRecordAndPageWitness':True,'baselineUtc':b['utc'],'candidateUtc':a['utc']},indent=2))
