/* Authoring only: prepare the pinned ODbL geometry and embed it. No build or app execution. */
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),file=p=>path.join(root,p);
const source=JSON.parse(fs.readFileSync(file('docs/map-sources/geoboundaries-irn-adm1-source.geojson'),'utf8').replace(/^\uFEFF/,''));
// Stable local IDs retain upstream historical codes; they are not current ISO identifiers.
const names={
 'Mazandaran':['IR-21','مازندران'],'North Khorasan':['IR-31','خراسان شمالی'],
 'Kerman':['IR-15','کرمان'],'Ilam':['IR-05','ایلام'],'Lorestan':['IR-20','لرستان'],
 'Markazi':['IR-22','مرکزی'],'Chaharmahal and Bakhtiari':['IR-08','چهارمحال و بختیاری'],
 'Kermanshah':['IR-17','کرمانشاه'],'Hamadan':['IR-24','همدان'],'Qazvin':['IR-28','قزوین'],
 'Gilan':['IR-19','گیلان'],'Zanjan':['IR-11','زنجان'],'Semnan':['IR-12','سمنان'],
 'Isfahan':['IR-04','اصفهان'],'Kohgiluyeh and Boyer-Ahmad':['IR-18','کهگیلویه و بویراحمد'],
 'Kurdistan':['IR-16','کردستان'],'West Azerbaijan':['IR-02','آذربایجان غربی'],
 'Fars':['IR-14','فارس'],'Bushehr':['IR-06','بوشهر'],'Ardabil':['IR-03','اردبیل'],
 'Golestan':['IR-27','گلستان'],'Razavi Khorasan':['IR-30','خراسان رضوی'],
 'South Khorasan':['IR-29','خراسان جنوبی'],'Sistan and Baluchestan':['IR-13','سیستان و بلوچستان'],
 'Qom':['IR-26','قم'],'Alborz':['IR-09','البرز'],'East Azerbaijan':['IR-01','آذربایجان شرقی'],
 'Yazd':['IR-25','یزد'],'Hormozgan':['IR-23','هرمزگان'],'Khuzestan':['IR-10','خوزستان'],
 'Tehran':['IR-TEHRAN','تهران']
};
const grouped=new Map();
for(const f of source.features){
 const name=f.properties.shapeName,g=f.geometry;
 if(!Object.hasOwn(names,name))throw Error('Unmapped boundary: '+name);
 if(!['Polygon','MultiPolygon'].includes(g.type))throw Error('Unsupported geometry');
 const polygons=grouped.get(name)||[];polygons.push(...(g.type==='Polygon'?[g.coordinates]:g.coordinates));grouped.set(name,polygons);
}
const project=p=>[p[0],-Math.log(Math.tan(Math.PI/4+p[1]*Math.PI/360))*180/Math.PI];
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const polys of grouped.values())for(const poly of polys)for(const ring of poly)for(const p of ring){
 const [x,y]=project(p);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
}
const factor=1000/(x1-x0),round=n=>Math.round(n*100)/100;
const xy=p=>{const [x,y]=project(p);return [round((x-x0)*factor),round((y-y0)*factor)];};
const area=r=>r.reduce((n,a,i)=>{const b=r[(i+1)%r.length];return n+a[0]*b[1]-b[0]*a[1];},0);
const rows=[];
for(const [en,polys] of grouped){
 // Keep each polygon separate: evenodd applies to its holes, not overlapping source pieces.
 const paths=polys.map(poly=>poly.map(ring=>'M'+ring.map(xy).map(p=>p.join(',')).join('L')+'Z').join(''));
 const shell=polys.map(p=>p[0].map(xy)).sort((a,b)=>Math.abs(area(b))-Math.abs(area(a)))[0],twice=area(shell);
 let cx=0,cy=0;
 for(let i=0;i<shell.length;i++){const a=shell[i],b=shell[(i+1)%shell.length],cross=a[0]*b[1]-b[0]*a[1];cx+=(a[0]+b[0])*cross;cy+=(a[1]+b[1])*cross;}
 rows.push({id:names[en][0],fa:names[en][1],en,paths,label:[round(cx/(3*twice)),round(cy/(3*twice))],area:Math.abs(twice)});
}
rows.sort((a,b)=>b.area-a.area||a.id.localeCompare(b.id));
// Translated display labels keyed by stable GeoNames IDs; coordinates stay from the source.
const cityLabels={66093:['یاسوج','IR-18'],111453:['زنجان','IR-11'],111822:['یزد','IR-25'],112931:['تهران','IR-TEHRAN'],113646:['تبریز','IR-01'],115019:['شیراز','IR-14'],115770:['شهرکرد','IR-08'],116402:['سمنان','IR-12'],116996:['ساری','IR-21'],117574:['سنندج','IR-16'],118743:['رشت','IR-19'],119208:['قم','IR-26'],119505:['قزوین','IR-28'],121801:['ارومیه','IR-02'],124665:['مشهد','IR-30'],127349:['خرم‌آباد','IR-20'],128226:['کرمانشاه','IR-17'],128234:['کرمان','IR-15'],128747:['کرج','IR-09'],130802:['ایلام','IR-05'],132144:['همدان','IR-24'],132892:['گرگان','IR-27'],139817:['بوشهر','IR-06'],140380:['بجنورد','IR-31'],140463:['بیرجند','IR-29'],141681:['بندرعباس','IR-23'],143083:['اردبیل','IR-03'],143127:['اراک','IR-22'],144448:['اهواز','IR-10'],418863:['اصفهان','IR-04'],1159301:['زاهدان','IR-13']};
const lines=p=>fs.readFileSync(file(p),'utf8').trim().split(/\r?\n/).map(line=>line.split('\t'));
const adminToProvince=new Map(lines('docs/map-sources/geonames-iran-capitals-source.tsv').map(c=>[c[10],cityLabels[c[0]][1]]));
const persian=new Map();
for(const c of lines('docs/map-sources/geonames-iran-fa-names-source.tsv')){
 if(c[2]!=='fa'||c[6]==='1'||c[7]==='1')continue;
 const entry=persian.get(c[1])||{name:'',priority:-1,aliases:new Set()},priority=(c[4]==='1'?2:0)+(c[5]==='1'?0:1);
 entry.aliases.add(c[3]);if(priority>entry.priority){entry.name=c[3];entry.priority=priority;}persian.set(c[1],entry);
}
const cities=lines('docs/map-sources/geonames-iran-places-source.tsv').map(c=>{
 const fa=persian.get(c[0]),capital=cityLabels[c[0]],latitude=Number(c[4]),longitude=Number(c[5]);
 return {id:c[0],fa:fa?.name||capital?.[0]||'',en:c[2]||c[1],provinceId:adminToProvince.get(c[10])||'',latitude,longitude,point:xy([longitude,latitude]),population:Number(c[14]),capital:!!capital,aliases:[...new Set([c[1],c[2],...(fa?.aliases||[])])].filter(Boolean)};
}).sort((a,b)=>b.population-a.population||a.id.localeCompare(b.id));
const data={revision:'IRN-ADM1-17685810',projection:'Web Mercator',origin:{longitude:x0,mercatorY:y0,scale:factor},width:1000,height:round((y1-y0)*factor),provinces:rows,cityEncoding:'tuple-v1',cities:cities.map(c=>[c.id,c.fa,c.en,c.provinceId,c.latitude,c.longitude,c.population,c.capital,c.aliases])};
const encoded=JSON.stringify(data);
const countries=JSON.parse(fs.readFileSync(file('docs/map-sources/natural-earth-countries-source.geojson'),'utf8').replace(/^\uFEFF/,''));
const worldPoint=([lon,lat])=>[round((lon+180)*1000/360),round((90-lat)*500/180)];
const countryRows=countries.features.map(f=>{
 const p=f.properties,g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;
 return {id:/^[A-Z]{2}$/.test(p.ISO_A2_EH)?p.ISO_A2_EH:p.ADM0_A3,fa:p.NAME_FA||p.NAME_EN||p.ADMIN,en:p.NAME_EN||p.ADMIN,paths:polys.map(poly=>poly.map(ring=>'M'+ring.map(worldPoint).map(p=>p.join(',')).join('L')+'Z').join('')),label:worldPoint([p.LABEL_X,p.LABEL_Y]),area:Number(p.POP_EST)||0};
}).sort((a,b)=>b.area-a.area||a.id.localeCompare(b.id));
const worldData={revision:'Natural Earth 1:110m admin0',projection:'Equirectangular',width:1000,height:500,provinces:countryRows,cities:[],cityCatalog:'iran-shared-v1'};
const worldEncoded=JSON.stringify(worldData);
fs.writeFileSync(file('docs/map-sources/world-countries.vector.json'),worldEncoded+'\n');
fs.writeFileSync(file('docs/map-sources/iran-provinces.vector.json'),encoded+'\n');
const target=file('server/Editor/portfolio-editor.html.in');let html=fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n');
const start=html.indexOf('<script id="nsp-iran-map-data"');
if(start>=0){const end=html.indexOf('</script>',html.indexOf('<script id="nsp-resume-map">',start))+9;html=html.slice(0,start)+html.slice(end);}
const moduleSource=fs.readFileSync(file('graphics-core/resume-map.js'),'utf8').replace(/\r\n/g,'\n');
// JSON lives inside HTML: escape text that could terminate a script element.
const blocks='<script id="nsp-iran-map-data" type="application/json">'+encoded.replace(/</g,'\\u003c')+'</script><script id="nsp-resume-map">\n'+moduleSource+'</script>';
if(!html.includes('<script id="seed"'))throw Error('Editor seed insertion anchor missing');
const worldTag='<script id="nsp-world-map-data"';const worldStart=html.indexOf(worldTag);
if(worldStart>=0)html=html.slice(0,worldStart)+html.slice(html.indexOf('</script>',worldStart)+9);
html=html.replace('<script id="seed"','<script id="nsp-world-map-data" type="application/json">'+worldEncoded.replace(/</g,'\\u003c')+'</script>'+blocks+'<script id="seed"');
const contextTag='<script id="nsp-hotel-context-ui">';
const contextStart=html.indexOf(contextTag);
if(contextStart>=0){const end=html.indexOf('</script>',contextStart)+9;html=html.slice(0,contextStart)+html.slice(end);}
const contextSource=fs.readFileSync(file('server/Editor/hotel-context.js'),'utf8').replace(/\r\n/g,'\n');
html=html.replace('<script id="nsp-hotels">',contextTag+'\n'+contextSource+'</script>\n<script id="nsp-hotels">');
for(const name of ['website','svg-import','text-overflow']){
 const tag='<script id="nsp-'+name+'">',start=html.indexOf(tag);
 if(start>=0)html=html.slice(0,start)+html.slice(html.indexOf('</script>',start)+9);
 const code=fs.readFileSync(file('graphics-core/'+name+'.js'),'utf8').replace(/\r\n/g,'\n');
 html=html.replace('<script id="seed"',tag+'\n'+code+'</script><script id="seed"');
}
const paginationTag='<script id="nsp-hotel-pagination">',paginationStart=html.indexOf(paginationTag);
if(paginationStart>=0)html=html.slice(0,paginationStart)+html.slice(html.indexOf('</script>',paginationStart)+9);
html=html.replace('<script id="nsp-editor">',paginationTag+'\n'+fs.readFileSync(file('server/Editor/hotel-pagination.js'),'utf8').replace(/\r\n/g,'\n')+'</script>\n<script id="nsp-editor">');
// Replace only after the complete authoring output has been written successfully.
const temporary=target+'.nsp-authoring.tmp';fs.writeFileSync(temporary,html);fs.renameSync(temporary,target);
