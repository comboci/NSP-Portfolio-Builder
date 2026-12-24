from pathlib import Path
from playwright.sync_api import sync_playwright
import json
base=Path(__file__).resolve().parent.parent
result=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking','--no-proxy-server'])
 for method in ['remove','move-same-shadow','move-out-and-back','move-same-shadow-clear-name','move-out-and-back-clear-name','remove-then-clear','remove-then-type-change']:
  c=b.new_context();c.route('**/*',lambda r:r.abort());p=c.new_page();p.set_content('<div id="host"></div>');cdp=c.new_cdp_session(p)
  def sample():
   cdp.send('HeapProfiler.collectGarbage');cdp.send('HeapProfiler.collectGarbage');return cdp.send('Memory.getDOMCounters')
  p.evaluate("()=>{const host=document.querySelector('#host');const shadow=host.attachShadow({mode:'open'});shadow.innerHTML='<div id=a></div><div id=b></div>';}")
  start=sample()
  p.evaluate("""method=>{const s=document.querySelector('#host').shadowRoot,a=s.querySelector('#a'),b=s.querySelector('#b');for(let i=0;i<200;i++){const panel=document.createElement('section');panel.innerHTML='<div><input type=radio name=synthetic-dir value=l><input type=radio name=synthetic-dir value=r checked><span>QA</span></div>';a.append(panel);if(method.includes('move-same-shadow'))b.append(panel);if(method.includes('move-out-and-back')){document.body.append(panel);b.append(panel)}if(method.includes('clear-name'))for(const r of panel.querySelectorAll('input[type=radio]'))r.removeAttribute('name');panel.remove();if(method==='remove-then-clear')for(const r of panel.querySelectorAll('input[type=radio]'))r.removeAttribute('name');if(method==='remove-then-type-change')for(const r of panel.querySelectorAll('input[type=radio]'))r.type='checkbox'}}""",method)
  end=sample();result.append({'case':method,'start':start,'end':end,'activeShadowNodes':p.evaluate("()=>document.querySelector('#host').shadowRoot.querySelectorAll('*').length")});c.close()
 b.close()
p=Path(__file__).parent/'result.json';p.write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
