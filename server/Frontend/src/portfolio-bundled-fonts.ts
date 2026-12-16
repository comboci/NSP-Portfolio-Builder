// ShadowRoot-only @font-face declarations are not registered in document.fonts
// in Chromium. Register the existing licensed Editor faces explicitly so the
// scoped editor and its native print clone use the same authored families.
const bundledFaces=[
 {family:'Source Sans Pro',weight:'700',path:'./fonts/source-sans-pro-bold.woff2'},
 {family:'Source Sans Pro Semibold',weight:'400',path:'./fonts/source-sans-pro-semibold.woff2'}
] as const;
type OwnedFace={face:FontFace;references:number};
const registered=new WeakMap<FontFaceSet,Map<string,OwnedFace>>();

function normalizedFamily(value:string){return value.trim().replace(/^(['"])(.*)\1$/,'$2').toLowerCase();}
function numericWeight(value:string){return Number(value==='normal'?400:value==='bold'?700:value);}
function alreadyDeclared(fonts:FontFaceSet,family:string,weight:string){
 const wanted=numericWeight(weight);
 return [...fonts].some(face=>{
  if(normalizedFamily(face.family)!==normalizedFamily(family)||face.style!=='normal')return false;
  const [min,max]=face.weight.trim().split(/\s+/).map(numericWeight);
  return min<=wanted&&wanted<=(max??min);
 });
}

export function acquirePortfolioBundledFonts(fonts:FontFaceSet,base:URL,Face:typeof FontFace|undefined){
 if(!Face)return()=>{};
 let scope=registered.get(fonts);
 if(!scope){scope=new Map();registered.set(fonts,scope);}
 const owned=scope,leases:Array<[string,OwnedFace]>=[];
 for(const spec of bundledFaces){
  const key=spec.family+'|'+spec.weight;
  let entry=owned.get(key);
  if(!entry){
   // An embedding host's matching declaration stays in place and is never
   // deleted by a Portfolio mount. Other weights/styles are unaffected.
   if(alreadyDeclared(fonts,spec.family,spec.weight))continue;
   try{
    const url=new URL(spec.path,base);
    const face=new Face(spec.family,'url('+JSON.stringify(url.href)+') format("woff2")',{weight:spec.weight,style:'normal'});
    fonts.add(face);
    entry={face,references:0};owned.set(key,entry);
   }catch{continue;} // Unavailable browser resources remain ordinary font fallback in preflight.
   void entry.face.load().catch(()=>{});
  }
  entry.references++;leases.push([key,entry]);
 }
 let active=true;
 return()=>{
  if(!active)return;active=false;
  for(const [key,entry] of leases){
   if(--entry.references===0){
    fonts.delete(entry.face);
    owned.delete(key);
   }
  }
  if(!owned.size&&registered.get(fonts)===owned)registered.delete(fonts);
 };
}
