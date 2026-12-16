"""One explicitly synthetic marked row with normal optional fields absent."""
import json
import office_fixture as base
original = base.rows

def affected_rows(entity, config):
    records=original(entity,config)
    if entity=='projects':
        for row in records:
            if row['id']!=1001:continue
            row['projectName']='QA Hotel 01 source fallback'
            row['portfolioExportName']=''
            row['propertyName']=''
            for field in ('hotelStars','portfolioYear','city','cityId','province','provinceId','country','countryCode','countryId','description','systemNames','systemIds'):
                row.pop(field,None)
    return records

base.rows=affected_rows
base.IMAGE_ROWS.pop(1001,None)
if __name__=='__main__':
    with base.ThreadingHTTPServer(('127.0.0.1',base.PORT),base.Handler) as server:
        print(json.dumps({'ready':'synthetic-only','fixture':'RR-240 incomplete registered record and name fallback','incompleteSyntheticId':1001}),flush=True)
        server.serve_forever()
