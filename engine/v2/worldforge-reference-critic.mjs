// SOLO WorldForge Reference Critic — deterministic visual QA for non-functional game props.
// Compares registered reference/render silhouettes and audits named component geometry.
// It deliberately reports measurable evidence; it does not pretend to be a semantic vision model.
export const REFERENCE_CRITIC_VERSION = "1.1.0";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function extractForegroundMask(imageData,{threshold=34}={}){
  const {data,width,height}=imageData;
  if(!data||!width||!height||data.length!==width*height*4) throw new TypeError("Некорректный RGBA-кадр.");
  const corners=[[0,0],[width-1,0],[0,height-1],[width-1,height-1]];
  const bg=[0,1,2].map(c=>corners.reduce((s,[x,y])=>s+data[(y*width+x)*4+c],0)/4);
  const mask=new Uint8Array(width*height); let minX=width,minY=height,maxX=-1,maxY=-1,count=0;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    const d=Math.hypot(data[i]-bg[0],data[i+1]-bg[1],data[i+2]-bg[2]);
    if(d>threshold && data[i+3]>16){mask[y*width+x]=255;count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  return {mask,width,height,bounds:count?{minX,minY,maxX:maxX+1,maxY:maxY+1}:null,foregroundPixels:count};
}
export function flipImageDataHorizontal(imageData){
  const {data,width,height}=imageData;
  if(!data||!width||!height||data.length!==width*height*4)throw new TypeError("Некорректный RGBA-кадр для зеркалирования.");
  const flipped=new Uint8ClampedArray(data.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const source=(y*width+x)*4,destination=(y*width+(width-1-x))*4;
    flipped[destination]=data[source];flipped[destination+1]=data[source+1];flipped[destination+2]=data[source+2];flipped[destination+3]=data[source+3];
  }
  return {width,height,data:flipped};
}
function cropForegroundMask(source,{ignoreStartFraction=0,ignoreEndFraction=0}={}){
  if(!source?.bounds||(!ignoreStartFraction&&!ignoreEndFraction))return source;
  const startFraction=clamp(ignoreStartFraction,0,.8),endFraction=clamp(ignoreEndFraction,0,.8);
  if(startFraction+endFraction>=.9)throw new RangeError("Слишком большая исключённая область силуэта.");
  const {width,height,bounds}=source,mask=new Uint8Array(source.mask);
  const minX=bounds.minX,maxX=bounds.maxX,span=maxX-minX;
  const keepStart=minX+Math.floor(span*startFraction),keepEnd=maxX-Math.floor(span*endFraction);
  let left=width,top=height,right=-1,bottom=-1,count=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const index=y*width+x;
    if(x<keepStart||x>=keepEnd){mask[index]=0;continue;}
    if(mask[index]){count++;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
  }
  return {...source,mask,foregroundPixels:count,bounds:count?{minX:left,minY:top,maxX:right+1,maxY:bottom+1}:null};
}
export function normalizeMask(source,size=192){
  if(!source?.bounds) throw new Error("На изображении не найден объект на контрастном фоне.");
  const {mask,width,height,bounds}=source, out=new Uint8Array(size*size);
  const bw=bounds.maxX-bounds.minX,bh=bounds.maxY-bounds.minY,scale=Math.min(size*.86/bw,size*.86/bh);
  const w=Math.max(1,Math.round(bw*scale)),h=Math.max(1,Math.round(bh*scale));
  const ox=Math.floor((size-w)/2),oy=Math.floor((size-h)/2);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const sx=bounds.minX+Math.min(bw-1,Math.floor(x/scale)),sy=bounds.minY+Math.min(bh-1,Math.floor(y/scale));
    if(mask[sy*width+sx])out[(oy+y)*size+ox+x]=255;
  }
  return out;
}
export function compareReferenceFrames(referenceImageData,renderImageData,{size=192,threshold=34,flipReferenceX=false,ignoreStartFraction=0,ignoreEndFraction=0}={}){
  const orientedReference=flipReferenceX?flipImageDataHorizontal(referenceImageData):referenceImageData;
  const referenceForeground=cropForegroundMask(extractForegroundMask(orientedReference,{threshold}),{ignoreStartFraction,ignoreEndFraction});
  if(!referenceForeground.bounds)throw new Error("Референс: объект не найден на контрастном фоне ("+referenceImageData.width+"×"+referenceImageData.height+", foreground "+referenceForeground.foregroundPixels+").");
  const renderForeground=cropForegroundMask(extractForegroundMask(renderImageData,{threshold}),{ignoreStartFraction,ignoreEndFraction});
  if(!renderForeground.bounds)throw new Error("Кадр модели: объект не найден на контрастном фоне ("+renderImageData.width+"×"+renderImageData.height+", foreground "+renderForeground.foregroundPixels+").");
  const a=normalizeMask(referenceForeground,size);
  const b=normalizeMask(renderForeground,size);
  let intersection=0,union=0,refOnly=0,renderOnly=0;
  for(let i=0;i<a.length;i++){const av=a[i]>0,bv=b[i]>0;if(av&&bv)intersection++;if(av||bv)union++;if(av&&!bv)refOnly++;if(bv&&!av)renderOnly++;}
  const iou=union?intersection/union:0;
  const report={
    metric:"registered-silhouette-iou",orientationAdjusted:flipReferenceX,ignoredStartFraction:ignoreStartFraction,ignoredEndFraction:ignoreEndFraction,iou,percent:Math.round(iou*1000)/10,
    referenceMissingPercent:Math.round(refOnly/Math.max(1,union)*1000)/10,
    excessSilhouettePercent:Math.round(renderOnly/Math.max(1,union)*1000)/10,
    verdict:iou>=.88?"strong-match":iou>=.72?"review":"reject",
    notes:["Сравнение оценивает только силуэт после нормализации масштаба и положения.",
      "Для честного результата нужны одинаковый ракурс, полный предмет и однотонный контрастный фон.",
      "Совпадение силуэта не доказывает правильность материалов, мелких деталей или конструкции."]
  };
  return { ...report, referenceMask:a, renderMask:b, size };
}
export function auditComponentGeometry(meshes,requiredComponents=[]){
  const entries=(meshes||[]).map(mesh=>{
    const box=mesh.getBoundingInfo?.().boundingBox;
    const min=box?.minimumWorld,max=box?.maximumWorld;
    const bounds=min&&max?{min:[min.x,min.y,min.z],max:[max.x,max.y,max.z]}:null;
    const dimensions=bounds?bounds.max.map((v,i)=>Math.max(0,v-bounds.min[i])):null;
    const degenerate=!dimensions||dimensions.some(v=>!Number.isFinite(v)||v<.0005);
    return {name:mesh.name||"unnamed",bounds,dimensions,degenerate,component:mesh.metadata?.worldForge?.component||mesh.name||"unnamed"};
  });
  const names=new Set(entries.map(x=>x.component.toLowerCase()));
  const missing=requiredComponents.filter(x=>!names.has(x.toLowerCase()));
  const degenerate=entries.filter(x=>x.degenerate).map(x=>x.name);
  return {meshCount:entries.length,missingComponents:missing,degenerateMeshes:degenerate,components:entries,
    passed:entries.length>0&&!missing.length&&!degenerate.length};
}
export function buildReferenceCriticReport({manifest,geometry,comparison=null}={}){
  const issues=[];
  if(!manifest?.visualOnly)issues.push({severity:"critical",code:"NOT_VISUAL_ONLY",message:"Модель не помечена как нерабочий визуальный игровой объект."});
  if(!geometry?.passed)issues.push({severity:"critical",code:"GEOMETRY_AUDIT",message:"Не пройдена проверка состава или вырожденной геометрии.",details:geometry});
  if(comparison&&comparison.verdict==="reject")issues.push({severity:"critical",code:"SILHOUETTE_MISMATCH",message:"Силуэт существенно отличается от зарегистрированного референса.",details:comparison});
  else if(comparison&&comparison.verdict==="review")issues.push({severity:"warning",code:"SILHOUETTE_REVIEW",message:"Есть заметные отличия силуэта; требуется ручная оценка.",details:comparison});
  return {agent:"SOLO Reference Critic",version:REFERENCE_CRITIC_VERSION,accepted:issues.length===0,issues,
    limitations:["Автопроверка не распознаёт смысл деталей и не определяет визуальную узнаваемость как человек.",
      "Пересечения, точки крепления и висящие детали требуют пространственного анализа контактов; одни AABB-границы дают ложные срабатывания.",
      "Финальная художественная приёмка остаётся отдельным этапом."]};
}
