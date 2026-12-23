
/* Page-local layers, stacking order and style settings. */
(function () {
  'use strict';
  const V=window.V13=window.V13||{},own=Object.prototype.hasOwnProperty;
  const styleKeys=['font','accent','background','textColor','margin','verticalMargin','orientation','paperSize','writingDirection','header','footer','coordinateSpace'];
  const {dictionary,key,layerKey,ownLayers,arrange,finishScene}=V.graphicsCore.scene;
  function accepted(property,value){
    if(!styleKeys.includes(property))return false;
    if(property==='coordinateSpace'){try{window.NSPIllustrator.coordinateSpace(value);return true;}catch{return false;}}
    if(property==='margin'||property==='verticalMargin')return Number.isFinite(value);
    if(property==='orientation')return ['portrait','landscape'].includes(value);
    if(property==='paperSize')return ['A3','A4','A5'].includes(value);
    if(property==='writingDirection')return ['ltr','rtl'].includes(value);
    return typeof value==='string';
  }
  function getStyles(record){return Object.fromEntries(Object.entries(dictionary(record?.pageStyleOverrides)||{}).filter(([k,v])=>accepted(k,v)));}
  function hasStyle(record,property){return own.call(getStyles(record),property);}
  function setStyle(record,property,value){
    if(!dictionary(record)||!accepted(property,value))return false;
    if(!dictionary(record.pageStyleOverrides))record.pageStyleOverrides={};
    record.pageStyleOverrides[property]=value;
    return true;
  }
  function resetStyle(record,property){
    const source=dictionary(record?.pageStyleOverrides);
    if(!source||!styleKeys.includes(property)||!own.call(source,property))return false;
    delete source[property];
    if(!Object.keys(source).length)delete record.pageStyleOverrides;
    return true;
  }
  const previousResolve=V.resolvePage;
  if(typeof previousResolve!=='function')throw new Error('The shared renderer must load before page scene setup.');
  function scopedScene(pageRecord,options){
    const p=pageRecord||{},opts=options||{};
    const result=previousResolve(p,opts);
    const frozen=p.locked&&p.snapshot?.v13&&!opts.ignoreSnapshot;
    const layers=frozen&&Array.isArray(p.snapshot.layers)?p.snapshot.layers:ownLayers(p,'page');
    return finishScene(result,arrange(layers,p.layerOrder,layerKey),arrange(result.objects,p.objectOrder,key));
  }
  V.resolvePage=function(page,options){
    const scope=options&&Object.hasOwn(options,'nspScope')?options.nspScope:V.pageOwner(page);
    const scene=scopedScene(page,options);
    if(scope&&page&&Object.hasOwn(page,'pageNumberControlId')){
      const project=state.projectWorkspaces?.find(w=>w.data?.portfolios?.includes(scope))?.data||state;
      const number=project?.pageNumberControls?.find(item=>item.id===page.pageNumberControlId);
      return V.graphicsCore.scene.sharedPageNumber(page,scene,{id:scope.id,pageNumberDefinition:number||null});
    }
    return V.graphicsCore.scene.sharedPageNumber(page,scene,scope,p=>scopedScene(p,options));
  };
  V.pageScene={layerKey,ownLayers,styleKeys:Object.freeze(styleKeys),getStyles,hasStyle,setStyle,resetStyle};
})();

