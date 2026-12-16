"""Reused isolated RR-240 source control plus confirmed literal numerical zero."""
import json
import rr240_missing_optional_fixture as historical
base=historical.base
prior=base.rows
def rows(entity, config):
    result=prior(entity, config)
    if entity=='projects':
        for row in result:
            if row['id']==1002:
                row['portfolioYear']=0
    return result
base.rows=rows
if __name__=='__main__':
    with base.ThreadingHTTPServer(('127.0.0.1',base.PORT),base.Handler) as server:
        print(json.dumps({'ready':'synthetic-only','fixture':'RR-360 missing/zero controls','missing':1001,'zero':1002}), flush=True)
        server.serve_forever()
