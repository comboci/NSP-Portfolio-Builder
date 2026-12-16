"""Read exact scoped Page Number, order and Hotel Context from the real stopped SQLite clone."""
import json
import sqlite3
import sys
from pathlib import Path
o, root = map(Path, sys.argv[1:])
evidence = json.loads((o/'results.json').read_bytes())
assert evidence['status']=='PASS'
db = max(root.glob('rr170-populated-*/database/Portfolio.db'), key=lambda q:q.stat().st_mtime)
wal = Path(str(db)+'-wal')
assert not wal.exists() or wal.stat().st_size==0
c = sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1', uri=True)
m = json.loads(c.execute('SELECT Payload FROM PB_Workspace WHERE Id=1').fetchone()[0])
p = next(q for q in m['portfolios'] if q['id']==m['activePortfolioId'])
n = p['pageNumberDefinition']; nout=evidence['numbers']
assert n['id'] == nout['id']
assert [n['pageNumberDigits'], n['pageNumberPosition'], n['showOnFirstPage']]==nout['settings']
assert c.execute('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position',(m['activeWorkspaceId'],p['id'])).fetchall() == [(q,) for q in evidence['scopedOrder']]
ctx=evidence['contextSnapshot']
matches=[q for q in p['nspDataControls'] if q['id']==ctx['id'] and q['sourceProfileId']==ctx['sourceId']]
if not matches:
    # The dedicated table carries a normalized JSON field on newer schema revisions.
    rows=c.execute("SELECT name,sql FROM sqlite_master WHERE type='table' AND (name LIKE '%Context%' OR name LIKE '%Portfolio%')").fetchall()
    raise AssertionError((ctx,rows))
assert len(matches)==1
saved=matches[0]
assert len(saved['snapshot']['records'])==ctx['recordCount'] and saved['snapshot']['source']['profileId']==ctx['sourceId']
integrity=c.execute('PRAGMA integrity_check').fetchall()
foreign=c.execute('PRAGMA foreign_key_check').fetchall()
assert integrity==[('ok',)] and foreign==[]
out={'projectId':m['activeWorkspaceId'],'portfolioId':p['id'],'sharedNumberId':n['id'],'pageIds':evidence['scopedOrder'],'dataControl':ctx,'integrity':'ok','foreignKeyViolations':0}
(o/'sqlite-reopened-results.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out))
