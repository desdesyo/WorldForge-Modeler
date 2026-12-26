const MODES=new Set(["vertex","edge","face"]);
const OPS=new Set(["GEOMETRY.EXTRUDE","GEOMETRY.INSET"]);
const uniqueSorted=values=>[...new Set(values)].sort((a,b)=>a-b);
export function normalizeWorldForgeComponentSelection({mode,meshName,indices}={}){
 if(!MODES.has(mode))throw new TypeError("Component selection mode must be vertex, edge, or face.");
 if(typeof meshName!=="string"||!meshName.trim())throw new TypeError("Component selection requires a mesh name.");
 if(!Array.isArray(indices)||!indices.length||indices.some(v=>!Number.isInteger(v)||v<0))throw new TypeError("Component indices must be a non-empty array of non-negative integers.");
 return Object.freeze({schema:"solo.worldforge.component-selection/v1",mode,meshName,indices:Object.freeze(uniqueSorted(indices))});
}
export function updateWorldForgeComponentSelection(current,next,{toggle=false,add=false}={}){
 const item=normalizeWorldForgeComponentSelection(next);
 if(!current||(!add&&!toggle))return item;
 if(current.mode!==item.mode||current.meshName!==item.meshName)return item;
 const values=new Set(current.indices);
 for(const index of item.indices){if(toggle&&values.has(index))values.delete(index);else values.add(index);}
 if(!values.size)return null;
 return normalizeWorldForgeComponentSelection({mode:item.mode,meshName:item.meshName,indices:[...values]});
}
export function buildWorldForgeSelectionCommand(selection,{op,target,width,distance,mode="individual",clampOverlap=true}={}){
 const item=normalizeWorldForgeComponentSelection(selection);
 if(item.mode!=="face")throw new TypeError("Only face selections can feed face Extrude/Inset commands.");
 if(!OPS.has(op))throw new TypeError("Selected face command must be GEOMETRY.EXTRUDE or GEOMETRY.INSET.");
 const resolvedTarget=target||item.meshName;
 if(typeof resolvedTarget!=="string"||!resolvedTarget.trim())throw new TypeError("A geometry command target is required.");
 if(op==="GEOMETRY.EXTRUDE"){
  if(!Number.isFinite(distance)||distance===0)throw new RangeError("Extrude distance must be a finite non-zero number.");
  return {op,target:resolvedTarget,faceIndices:[...item.indices],distance};
 }
 if(!Number.isFinite(width)||width<=0)throw new RangeError("Inset width must be positive.");
 if(!["individual","region"].includes(mode))throw new TypeError("Inset mode must be individual or region.");
 return {op,target:resolvedTarget,faceIndices:[...item.indices],width,mode,clampOverlap:!!clampOverlap};
}
export function buildWorldForgeEdgeCommand(selection,{op,selectedEdges,slide=0,width,segments=3,profile=.5,clampOverlap=true,angleThresholdDeg=0,target}={}){
 const item=normalizeWorldForgeComponentSelection(selection);
 if(item.mode!=="edge")throw new TypeError("Only edge selections can feed Edge Bevel/Slide commands.");
 const resolvedTarget=target||item.meshName;
 if(typeof resolvedTarget!=="string"||!resolvedTarget.trim())throw new TypeError("A geometry command target is required.");
 if(!Array.isArray(selectedEdges)||!selectedEdges.length||selectedEdges.some(pair=>!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isInteger)||pair[0]<0||pair[1]<0||pair[0]===pair[1]))throw new TypeError("selectedEdges must contain non-empty pairs of distinct non-negative vertex indices.");
 const pairs=[...new Map(selectedEdges.map(pair=>{const edge=[Math.min(pair[0],pair[1]),Math.max(pair[0],pair[1])];return [edge.join(":"),edge];})).values()];
 if(op==="GEOMETRY.LOOP_CUT"){
  if(pairs.length!==1)throw new RangeError("Edge Slide requires exactly one selected seed edge.");
  if(!Number.isFinite(slide)||slide<-.49||slide>.49)throw new RangeError("Edge Slide must be between -0.49 and 0.49.");
  return {op,target:resolvedTarget,seedEdge:pairs[0],slide};
 }
 if(op==="GEOMETRY.BEVEL"){
  if(!Number.isFinite(width)||width<=0)throw new RangeError("Bevel width must be positive.");
  if(!Number.isInteger(segments)||segments<1||segments>16)throw new RangeError("Bevel segments must be 1..16.");
  if(!Number.isFinite(profile)||profile<0||profile>1)throw new RangeError("Bevel profile must be 0..1.");
  if(!Number.isFinite(angleThresholdDeg)||angleThresholdDeg<0||angleThresholdDeg>179)throw new RangeError("Bevel angleThresholdDeg must be 0..179.");
  return {op,target:resolvedTarget,selectedEdges:pairs,width,segments,profile,clampOverlap:!!clampOverlap,angleThresholdDeg};
 }
 throw new TypeError("Selected edge command must be GEOMETRY.BEVEL or GEOMETRY.LOOP_CUT.");
}
export function findNearestProjectedComponent({mode,projectedVertices,triangleIndices,x,y,tolerance=14}={}){
 if(!MODES.has(mode))throw new TypeError("Component selection mode must be vertex, edge, or face.");
 if(!Array.isArray(projectedVertices)||!Array.isArray(triangleIndices)||triangleIndices.length!==3)throw new TypeError("A projected triangle is required.");
 if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(tolerance)||tolerance<=0)throw new TypeError("Pointer coordinates and tolerance must be finite.");
 const point=id=>{const p=projectedVertices[id];return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?p:null;};
 if(mode==="vertex"){
  let best=null;
  for(const id of triangleIndices){const p=point(id);if(!p)continue;const d=Math.hypot(p.x-x,p.y-y);if(!best||d<best.distance)best={indices:[id],distance:d};}
  return best&&best.distance<=tolerance?best:null;
 }
 if(mode==="edge"){
  let best=null;
  for(let i=0;i<3;i++){
   const a=triangleIndices[i],b=triangleIndices[(i+1)%3],p=point(a),q=point(b);if(!p||!q)continue;
   const dx=q.x-p.x,dy=q.y-p.y,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((x-p.x)*dx+(y-p.y)*dy)/den)):0;
   const d=Math.hypot(x-(p.x+dx*t),y-(p.y+dy*t));
   if(!best||d<best.distance)best={indices:[Math.min(a,b),Math.max(a,b)],edgeSlot:i,distance:d};
  }
  return best&&best.distance<=tolerance?best:null;
 }
 return {indices:[],distance:0};
}
