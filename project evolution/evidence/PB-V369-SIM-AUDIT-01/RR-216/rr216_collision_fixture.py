import json
from pathlib import Path
import sys,uuid,zipfile
def guid(s):return str(uuid.uuid5(uuid.NAMESPACE_URL,'rr216-isolated-synthetic-'+s))
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
oracle=[]
query_id='rr216-shared-legacy-query'
for label,stars in [('A',5),('B',3)]:
 name='RR216 Synthetic Legacy '+label
 pid,cid,rev=guid(label+'portfolio'),guid(label+'control'),guid(label+'revision')
 cache=guid(label+'historical')
 filt={'field':'hotelStars','operator':'eq','value':stars}
 query={'id':query_id,'revision':rev,'name':'RR216 Synthetic Saved '+label,'entity':'projects','filter':filt,'sort':'id','descending':False,'selections':[{'entity':'projects','filter':filt,'sort':'id','descending':False}],'relationMode':'separate','relationLogic':'and'}
 pg={'id':guid(label+'page'),'title':name,'body':'Explicitly synthetic audit fixture','image':'','visualObjects':[],'layers':[],'layerOrder':[],'objectOrder':[],'designMode':'independent','locked':False,'contentLocked':False,'snapshot':None}
 ctl={'id':cid,'type':'hotelContext','name':'Hotel Context','entries':[],'sourceKind':'query','dataMode':'static','sourceProfileId':query_id,'sourceProfileName':query['name']}
 if label=='B':
  ctl['snapshot']={'schemaVersion':1,'source':{'provider':'NSPOffice','kind':'query','profileId':query_id,'revision':cache,'connectionId':'0'*64},'loadedAt':'2026-01-01T00:00:00Z','records':[]}
 pf={'id':pid,'name':name,'title':name,'pages':[pg],'nspDataProfiles':[query],'nspDataControls':[ctl]}
 doc={'app':'NSP Portfolio Builder','kind':'NSP-Project-Backup','schemaVersion':2,'appVersion':361,'project':{'name':name,'workspaceId':guid(label+'workspace'),'data':{'designModel':'page-first','schemaVersion':2,'title':name,'imageLibrary':[],'imageAlbums':[],'customComponents':[],'portfolios':[pf],'activePortfolioId':pid}},'templates':[],'templateCategories':[],'styleLibrary':[],'publicImages':[]}
 p=out/f'rr216-synthetic-{label}.zip'
 with zipfile.ZipFile(p,'w',compression=zipfile.ZIP_DEFLATED) as z:z.writestr('project file/'+name+'/project.json',json.dumps(doc))
 oracle.append(dict(name=name,zip=str(p),originalId=query_id,controlId=cid,portfolioId=pid,revision=rev,filter=filt,cacheRevision=cache))
print(json.dumps(oracle))
