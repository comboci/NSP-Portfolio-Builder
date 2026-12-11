
/* NSP Graphics Core: ordered page-local scene. Embedded verbatim in index.html. */
(function registerScene(V){
 'use strict';
  const dictionary=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:null;
  function key(object){const o=object||{};return JSON.stringify([String(o.origin||''),String(o.ownerId||''),String(o.id||'')]);}
  const layerKey=key;
  function ownLayers(record,origin){
    const list=(Array.isArray(record?.layers)?record.layers:[]).filter(layer=>dictionary(layer)&&typeof layer.id==='string').map(layer=>Object.assign({},layer));
    if(!list.some(layer=>layer.id==='default'))list.unshift({id:'default',name:'لایهٔ پیش‌فرض',visible:true});
    return list.map(layer=>{const result={id:layer.id,name:typeof layer.name==='string'?layer.name:'لایه',visible:layer.visible!==false,origin,ownerId:record.id};result.key=layerKey(result);return result;});
  }
  function arrange(items,order,identity){
    if(!Array.isArray(order)||!order.length)return items.slice();
    const rank=new Map();order.forEach((token,index)=>{if(typeof token==='string'&&!rank.has(token))rank.set(token,index);});
    return items.map((item,index)=>({item,index,rank:rank.has(identity(item))?rank.get(identity(item)):-1}))
      .sort((a,b)=>a.rank-b.rank||a.index-b.index).map(entry=>entry.item);
  }
  function finishScene(document,layers,objects){
    const result=Object.assign({},document),list=layers.map(layer=>Object.assign({},layer,{key:layerKey(layer)})),byKey=new Map(list.map(layer=>[layer.key,layer]));
    result.objects=objects.map(object=>{
      const wanted={origin:object.layerOrigin||object.origin,ownerId:object.layerOwnerId||object.ownerId,id:object.layerId||'default'};
      let layer=byKey.get(layerKey(wanted));
      if(!layer){
        const fallback={origin:object.origin,ownerId:object.ownerId,id:'default'};layer=byKey.get(layerKey(fallback));
        if(!layer){layer=Object.assign(fallback,{name:'لایهٔ پیش‌فرض',visible:true});layer.key=layerKey(layer);list.push(layer);byKey.set(layer.key,layer);}
      }
      const groupKey=object.groupId?JSON.stringify([object.groupOrigin||object.origin,object.groupOwnerId||object.ownerId,String(object.groupId)]):'';
      return Object.assign({},object,{layerId:layer.id,layerOrigin:layer.origin,layerOwnerId:layer.ownerId,layerKey:layer.key,layerVisible:layer.visible!==false,renderVisible:object.visible!==false&&layer.visible!==false,groupKey});
    });
    const rank=new Map(list.map((layer,index)=>[layer.key,index]));
    result.objects.sort((a,b)=>rank.get(a.layerKey)-rank.get(b.layerKey));result.layers=list;return result;
  }
  function shouldPaint(o,opts={}){
    const opacity=Number(o.opacity??1);
    return o.visible!==false&&o.renderVisible!==false&&o.layerVisible!==false&&(!Number.isFinite(opacity)||opacity>0)&&
      (o.type!=='pageNumber'||o.pageNumberVisibility!=='hidden'&&(o.pageNumberVisibility==='shown'||opts.showEditablePageNumber===true||Number(opts.pageIndex||1)>1||o.showOnFirstPage===true))&&
      (o.type!=='block'||opts.editor===true);
  }
  const numberPositions=['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right'];
  function pageNumberGeometry(o,width,height,position=o.pageNumberPosition,margin=o.pageNumberMargin??12){
    if(!numberPositions.includes(position)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return {};
    const w=Math.min(width,Math.max(1,Number(o.w)||62)),h=Math.min(height,Math.max(1,Number(o.h)||32));
    const mx=Math.min(Math.max(0,Number(margin)||0),Math.max(0,(width-w)/2));
    const my=Math.min(Math.max(0,Number(margin)||0),Math.max(0,(height-h)/2));
    return {w,h,x:position.endsWith('left')?mx:position.endsWith('right')?width-w-mx:(width-w)/2,
      y:position.startsWith('top')?my:height-h-my};
  }
  // PB-AUD-02: a portfolio-owned definition has no references to a page,
  // layer, Region or group. A null value explicitly disables legacy numbers.
  const legacyNumberMaster=portfolio=>portfolio?.pages?.find(p=>p.visualObjects?.some(o=>o.type==='pageNumber'));
  const detachedNumberFields=['origin','ownerId','layerId','layerOrigin','layerOwnerId','layerKey','layerVisible','renderVisible','groupId','groupOrigin','groupOwnerId','groupKey','blockId','pageNumberVisibility','templateSourceId','geLayoutLimits'];
  function detachPageNumber(number){
    if(!number||number.type!=='pageNumber')throw Error('Missing Page Number definition.');
    const result=JSON.parse(JSON.stringify(number));
    result.visible=number.visible!==false&&number.layerVisible!==false&&number.renderVisible!==false;
    for(const field of detachedNumberFields)delete result[field];
    return result;
  }
  function capturePortfolioNumber(portfolio,resolveBase){
    if(!portfolio||Object.hasOwn(portfolio,'pageNumberDefinition'))return undefined;
    const master=legacyNumberMaster(portfolio);
    if(!master)return undefined;
    const number=resolveBase(master).objects.find(o=>o.type==='pageNumber');
    return detachPageNumber(number);
  }
  function portfolioNumberGeometry(number,width,height){
    const anchored=pageNumberGeometry(number,width,height);
    if(Object.keys(anchored).length)return anchored;
    const w=Math.min(width,Math.max(1,Number(number.w)||62)),h=Math.min(height,Math.max(1,Number(number.h)||32));
    return {w,h,x:Math.max(0,Math.min(width-w,Number(number.x)||0)),y:Math.max(0,Math.min(height-h,Number(number.y)||0))};
  }
  function sharedPageNumber(page,result,portfolio,resolveBase){
    if(!page||!Array.isArray(result.objects)||!portfolio)return result;
    if(Object.hasOwn(portfolio,'pageNumberDefinition')){
      const objects=result.objects.filter(o=>o.type!=='pageNumber'),number=portfolio.pageNumberDefinition;
      if(number){
        const ownerId=portfolio.id,origin='portfolioNumber';
        objects.push({...number,...portfolioNumberGeometry(number,result.width,result.height),id:'shared-page-number-'+number.id,
          origin,ownerId,locked:true,layerId:'default',layerOrigin:origin,layerOwnerId:ownerId,
          layerKey:key({origin,ownerId,id:'default'}),layerVisible:true,renderVisible:number.visible!==false,groupKey:'',
          pageNumberVisibility:page.pageNumberVisibility||'inherit'});
      }
      return {...result,objects};
    }
    const master=legacyNumberMaster(portfolio);
    if(!master)return result;
    const number=(master===page?result:resolveBase(master)).objects.find(o=>o.type==='pageNumber');
    if(!number)return result;
    const displayed={...(master.id===page.id?number:{...number,id:'shared-page-number-'+number.id,
      origin:'portfolioNumber',ownerId:master.id,locked:true}),...pageNumberGeometry(number,result.width,result.height),pageNumberVisibility:page.pageNumberVisibility||'inherit'};
    return {...result,objects:[...result.objects.filter(o=>o.type!=='pageNumber'),displayed]};
  }
  V.graphicsCore.scene=Object.freeze({sharedPageNumber,pageNumberGeometry,portfolioNumberGeometry,legacyNumberMaster,detachPageNumber,capturePortfolioNumber,dictionary,key,layerKey,ownLayers,arrange,finishScene,shouldPaint});
})(window.V13);
