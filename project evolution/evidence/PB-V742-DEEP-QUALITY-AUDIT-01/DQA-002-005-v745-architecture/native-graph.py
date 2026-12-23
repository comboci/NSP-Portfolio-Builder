import subprocess,pathlib,json,sys,re,hashlib,tomllib
from html.parser import HTMLParser
root=pathlib.Path(sys.argv[1]);tree=sys.argv[2];out=pathlib.Path(sys.argv[3])
def git(*a):return subprocess.check_output(['git',*a],cwd=root)
def get(f):return git('show',tree+':'+f).decode()
files=[p for p in git('ls-tree','-r','--name-only',tree,'src-tauri','native-ui').decode().splitlines() if p.endswith(('.rs','.toml','.html','.json'))]
nodes=[];edges=[];defs=[];calls=[];unresolved=[]
def line(s,i):return s.count('\n',0,i)+1
for f in files:
 s=get(f);nodes.append({'path':f,'sha256':hashlib.sha256(s.encode()).hexdigest(),'bytes':len(s.encode())})
 if f.endswith('.rs'):
  for m in re.finditer(r'^\s*(?:pub\s+)?mod\s+(\w+)\s*;',s,re.M):
   to=str(pathlib.PurePosixPath(f).parent/(m.group(1)+'.rs'));edges.append({'from':f,'to':to,'kind':'rust_mod','line':line(s,m.start()),'resolved':to in files})
  for m in re.finditer(r'^\s*use\s+([^;]+);',s,re.M):edges.append({'from':f,'to':m.group(1).strip(),'kind':'rust_use_lexical','line':line(s,m.start()),'resolved':'unbound'})
  for m in re.finditer(r'\bfn\s+(\w+)\s*(?:<[^>]+>)?\s*\(',s):defs.append({'file':f,'name':m.group(1),'line':line(s,m.start())})
  for m in re.finditer(r'\b((?:\w+::)+\w+)\s*\(',s):calls.append({'file':f,'target':m.group(1),'line':line(s,m.start()),'resolution':'lexical_candidate'})
  for m in re.finditer(r'#\[tauri::command\]\s*(?:pub\s+)?(?:async\s+)?fn\s+(\w+)',s):edges.append({'from':f,'to':m.group(1),'kind':'tauri_command_definition','line':line(s,m.start())})
  if f.endswith('/main.rs'):
   handlers=re.search(r'tauri::generate_handler!\[(.*?)\]',s,re.S)
   if handlers:
    for name in re.findall(r'\b\w+\b',handlers.group(1)):edges.append({'from':f,'to':name,'kind':'tauri_handler_registration','line':line(s,handlers.start())})
 elif f.endswith('Cargo.toml'):
  t=tomllib.loads(s)
  for scope in ['dependencies','build-dependencies']:
   for name,val in t.get(scope,{}).items():edges.append({'from':f,'to':name,'kind':scope,'constraint':val})
 elif f.endswith('tauri.conf.json'):
  d=json.loads(s);edges.append({'from':f,'to':d.get('build',{}).get('frontendDist'),'kind':'tauri_frontendDist'})
 elif f.endswith('.html'):
  class Extract(HTMLParser):
   def __init__(self):super().__init__(convert_charrefs=False);self.scripts=[];self.cur=None
   def handle_starttag(self,tag,attrs):
    if tag=='script':self.cur={'attrs':dict(attrs),'line':self.getpos()[0],'content':''}
   def handle_data(self,x):
    if self.cur is not None:self.cur['content']+=x
   def handle_endtag(self,tag):
    if tag=='script' and self.cur is not None:self.scripts.append(self.cur);self.cur=None
  parser=Extract();parser.feed(s)
  scripts=[]
  for i,scr in enumerate(parser.scripts):
   if scr['attrs'].get('type')=='application/json':continue
   content=scr['content'];scripts.append({'id':scr['attrs'].get('id'),'line':scr['line'],'content':content})
   for m in re.finditer(r'\binvoke\s*\(\s*[\'"]([\w-]+)[\'"]',content):edges.append({'from':f,'to':m.group(1),'kind':'tauri_js_literal_invoke','line':scr['line']+line(content,m.start())-1})
  (out/'native-inline-scripts.json').write_text(json.dumps(scripts,ensure_ascii=False))
handlers={x['to'] for x in edges if x['kind']=='tauri_handler_registration'}
for e in edges:
 if e['kind']=='tauri_js_literal_invoke':e['resolved']=e['to'] in handlers
result={'sourceTree':tree,'scope':'Rust lexical module/use/qualified call inventory and literal native JS Tauri dispatch. Dynamic calls and Rust semantic resolution not asserted; old native V138 track separate from server V745.','nodes':nodes,'edges':edges,'definitions':defs,'qualifiedCalls':calls,'metrics':{'nodes':len(nodes),'edges':len(edges),'rustDefinitions':len(defs),'rustQualifiedCalls':len(calls),'nativeLiteralInvokes':sum(e['kind']=='tauri_js_literal_invoke' for e in edges),'unresolvedLiteralInvokes':[e for e in edges if e['kind']=='tauri_js_literal_invoke' and not e['resolved']]}}
(out/'native-graph.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result['metrics']))
