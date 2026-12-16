import json,sqlite3,sys,hashlib
from pathlib import Path
old,new,dbOld,dbNew=map(Path,sys.argv[1:5])
a,b=[json.loads(p.read_bytes()) for p in (old,new)]
A,B=[x['findings'] for x in (a,b)]
assert a['status']==b['status']=='OBSERVED'
assert A['explicitInspectorWarning'] is False and A['missingYearPrefixSuppressed'] is False
assert B['explicitInspectorWarning'] and B['missingYearPrefixSuppressed']
for r in (A,B):
 assert r['literalZeroNotMissing'] and r['noWrongHotel'] and r['exactTypedSnapshotSQLite']
 assert r['actualPaper']['imageElements']==0 and len(r['ids'])==40
assert A['ids']==B['ids'] and A['raw']==B['raw']
def read(db,x):
 cn=sqlite3.connect(db.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
 rev,payload=cn.execute('select Revision,Payload from PB_Workspace where Id=1').fetchone()
 assert rev==x['sqliteRev'];p=next(y for y in json.loads(payload)['portfolios'] if y['id']=='00d2d507-b184-526d-8a43-5cfede83264e')
 assert len(p['pages'])==43
 ctl=next(y for y in p['nspDataControls'] if y['type']=='hotelContext')
 rs=ctl['snapshot']['records'];assert [q['recordId'] for q in rs]==x['ids']
 assert next(q for q in rs if q['recordId']=='1001')==x['raw']
 assert next(q for q in rs if q['recordId']=='1002')['projectYear']==0
 assert cn.execute('pragma integrity_check').fetchone()==('ok',)
 return rs
ra,rb=read(dbOld,A),read(dbNew,B)
assert ra==rb
print(json.dumps({'status':'PASS','everyTypedRecordExactAcrossBuilds':True,'all40RecordsSha256':hashlib.sha256(json.dumps(rb,ensure_ascii=False,sort_keys=True).encode()).hexdigest(),'knownFallbackAndEmptyImagesPreserved':True,'explicitNineGapsForSingleWitness':B['exactGapRow'],'suppressesOnlyOrphanYearCaption':True,'zeroRetainedOnNextRecord':True,'sqliteRevisions':[A['sqliteRev'],B['sqliteRev']],'v416Utc':a['utc'],'v417Utc':b['utc']},indent=2))
