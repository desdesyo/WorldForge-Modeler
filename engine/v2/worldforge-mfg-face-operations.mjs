// Closed-manifold face-region Extrude and single-face Inset operations.
const finite=Number.isFinite;
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=a=>Math.hypot(...a),norm=a=>{const l=length(a);return l>1e-12?mul(a,1/l):[0,0,0];},edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
function validate(p,ix,maxTriangles){
 if(!p?.length||p.length%3||!ix?.length||ix.length%3)throw new TypeError("Face operation requires indexed triangle geometry.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1||ix.length/3>maxTriangles)throw new RangeError("Face operation source exceeds maxTriangles budget.");
 const count=p.length/3;for(const v of p)if(!finite(Number(v)))throw new TypeError("Face operation positions must be finite.");
 for(const id of ix)if(!Number.isInteger(Number(id))||id<0||id>=count)throw new RangeError("Face operation index is out of range.");
 const uses=new Map();for(let i=0;i<ix.length;i+=3){const [a,b,c]=[ix[i],ix[i+1],ix[i+2]];if(a===b||b===c||c===a)throw new Error("Face operation refuses degenerate triangles.");for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=edgeKey(u,v);uses.set(k,(uses.get(k)||0)+1);}}
 for(const [k,n] of uses)if(n!==2)throw new Error("Face operation requires a closed two-manifold source; edge "+k+" has "+n+" incident faces.");
}
function faceData(p,ix){
 const faces=[];for(let i=0;i<ix.length;i+=3){const ids=[ix[i],ix[i+1],ix[i+2]],pts=ids.map(id=>[p[id*3],p[id*3+1],p[id*3+2]]),n=norm(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])));if(length(n)<.99)throw new Error("Face operation source contains a degenerate triangle.");faces.push({ids,normal:n});}return faces;
}
function validateFaceSelection(faceIndices,faceCount,{exactlyOne=false}={}){
 if(!Array.isArray(faceIndices)||!faceIndices.length)throw new TypeError("faceIndices must be a non-empty array of triangle indices.");
 if(exactlyOne&&faceIndices.length!==1)throw new RangeError("Inset currently accepts exactly one selected triangle per command.");
 const set=new Set();for(const id of faceIndices){if(!Number.isInteger(id)||id<0||id>=faceCount)throw new RangeError("Selected face index is out of range.");if(set.has(id))throw new RangeError("faceIndices must not contain duplicates.");set.add(id);}return set;
}
function assertOutputClosed(ix){
 const uses=new Map();for(let i=0;i<ix.length;i+=3){const [a,b,c]=[ix[i],ix[i+1],ix[i+2]];if(a===b||b===c||c===a)throw new Error("Face operation produced a degenerate triangle.");for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=edgeKey(u,v);uses.set(k,(uses.get(k)||0)+1);}}
 const bad=[...uses.values()].filter(n=>n!==2).length;if(bad)throw new Error("Face operation result is not closed-manifold ("+bad+" edges).");
}
export function buildFaceExtrudeGeometry(positions,indices,{faceIndices,distance=.1,maxTriangles=250000}={}){
 validate(positions,indices,maxTriangles);if(!finite(distance)||Math.abs(distance)<1e-9)throw new RangeError("Extrude distance must be finite and non-zero.");
 const faces=faceData(positions,indices),selected=validateFaceSelection(faceIndices,faces.length),vertexCount=positions.length/3,vertexNormals=Array.from({length:vertexCount},()=>[0,0,0]),selectedVertices=new Set(),edgeInfo=new Map();
 for(let fi=0;fi<faces.length;fi++){const face=faces[fi],isSelected=selected.has(fi);for(let i=0;i<3;i++){const a=face.ids[i],b=face.ids[(i+1)%3],k=edgeKey(a,b),edge=edgeInfo.get(k)||{a:Math.min(a,b),b:Math.max(a,b),total:0,selected:0,directed:null};edge.total++;if(isSelected){edge.selected++;edge.directed={a,b,face:fi};selectedVertices.add(a);selectedVertices.add(b);vertexNormals[a]=add(vertexNormals[a],face.normal);vertexNormals[b]=add(vertexNormals[b],face.normal);}edgeInfo.set(k,edge);}}
 for(const edge of edgeInfo.values())if(edge.total!==2)throw new Error("Extrude requires closed two-manifold edges.");
 const topMap=new Map(),outPositions=Array.from(positions,Number),outIndices=[];
 for(const id of [...selectedVertices].sort((a,b)=>a-b)){const n=norm(vertexNormals[id]),p=[positions[id*3],positions[id*3+1],positions[id*3+2]],top=add(p,mul(n,distance)),newId=outPositions.length/3;outPositions.push(...top);topMap.set(id,newId);}
 for(let fi=0;fi<faces.length;fi++){const face=faces[fi];if(selected.has(fi))outIndices.push(...face.ids.map(id=>topMap.get(id)));else outIndices.push(...face.ids);}
 let boundaryEdges=0;
 for(const edge of edgeInfo.values())if(edge.selected===1){const {a,b}=edge.directed,ta=topMap.get(a),tb=topMap.get(b);if(distance>0)outIndices.push(a,b,tb,a,tb,ta);else outIndices.push(a,ta,tb,a,tb,b);boundaryEdges++;}
 if(outIndices.length/3>maxTriangles)throw new RangeError("Extrude output exceeds maxTriangles budget.");
 assertOutputClosed(outIndices);
 return {positions:outPositions,indices:outIndices,uvs:null,vertexCount:outPositions.length/3,triangleCount:outIndices.length/3,selectedFaces:selected.size,boundaryEdges,distance,operation:"face-region-extrude",uvPreserved:false};
}
export function buildFaceInsetGeometry(positions,indices,{faceIndices,width=.05,maxTriangles=250000,clampOverlap=true}={}){
 validate(positions,indices,maxTriangles);
 if(!finite(width)||width<=0)throw new RangeError("Inset width must be positive.");
 if(typeof clampOverlap!=="boolean")throw new TypeError("Inset clampOverlap must be boolean.");
 const faces=faceData(positions,indices),selected=validateFaceSelection(faceIndices,faces.length);
 const outPositions=Array.from(positions,Number),outIndices=[],faceResults=[];
 // Individual-face mode: each selected triangle receives its own inset ring.
 for(let fi=0;fi<faces.length;fi++){
  if(!selected.has(fi)){outIndices.push(...faces[fi].ids);continue;}
  const face=faces[fi],p=face.ids.map(id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])]);
  const edges=p.map((a,i)=>{const b=p[(i+1)%3],dir=norm(sub(b,a)),inward=norm(cross(face.normal,dir));return {a,b,dir,inward,length:length(sub(b,a))};});
  const area=length(cross(sub(p[1],p[0]),sub(p[2],p[0])))*.5;
  const perimeter=edges.reduce((sum,e)=>sum+e.length,0),inradius=2*area/perimeter,maxSafe=inradius*.9;
  let actualWidth=width,clamped=false;
  if(clampOverlap&&actualWidth>maxSafe){actualWidth=maxSafe;clamped=true;}
  if(actualWidth>=maxSafe&&!clampOverlap)throw new RangeError("Inset width exceeds triangle inradius; enable clampOverlap or reduce width.");
  const lines=edges.map(e=>({p:add(e.a,mul(e.inward,actualWidth)),d:e.dir})),inset=[];
  for(let i=0;i<3;i++){
   const prev=lines[(i+2)%3],curr=lines[i],delta=sub(curr.p,prev.p),den=dot(cross(prev.d,curr.d),face.normal);
   if(Math.abs(den)<1e-10)throw new Error("Inset offset edges are parallel.");
   const t=dot(cross(delta,curr.d),face.normal)/den;
   inset.push(add(prev.p,mul(prev.d,t)));
  }
  const insetArea=length(cross(sub(inset[1],inset[0]),sub(inset[2],inset[0])))*.5;
  if(insetArea<1e-12)throw new Error("Inset collapsed to zero area.");
  const topIds=inset.map(point=>{const id=outPositions.length/3;outPositions.push(...point);return id;});
  outIndices.push(...topIds);
  for(let i=0;i<3;i++){
   const a=face.ids[i],b=face.ids[(i+1)%3],ta=topIds[i],tb=topIds[(i+1)%3];
   outIndices.push(a,b,tb,a,tb,ta);
  }
  faceResults.push({faceIndex:fi,width:actualWidth,clamped});
 }
 if(outIndices.length/3>maxTriangles)throw new RangeError("Inset output exceeds maxTriangles budget.");
 assertOutputClosed(outIndices);
 const widths=faceResults.map(x=>x.width),clampedFaces=faceResults.filter(x=>x.clamped).length;
 return {
  positions:outPositions,indices:outIndices,uvs:null,
  vertexCount:outPositions.length/3,triangleCount:outIndices.length/3,
  faceIndex:faceResults.length===1?faceResults[0].faceIndex:null,
  faceIndices:[...selected],selectedFaces:selected.size,
  width:widths.length&&widths.every(v=>Math.abs(v-widths[0])<1e-12)?widths[0]:null,
  requestedWidth:width,clamped:clampedFaces>0,clampedFaces,faceResults,
  operation:selected.size===1?"single-face-inset":"individual-faces-inset",uvPreserved:false
 };
}


const cross2=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const area2=poly=>poly.reduce((sum,p,i)=>sum+p[0]*poly[(i+1)%poly.length][1]-poly[(i+1)%poly.length][0]*p[1],0)*.5;
const segmentsCross=(a,b,c,d,eps=1e-10)=>{
 const ab1=cross2(a,b,c),ab2=cross2(a,b,d),cd1=cross2(c,d,a),cd2=cross2(c,d,b);
 return ((ab1>eps&&ab2< -eps)||(ab1< -eps&&ab2>eps))&&((cd1>eps&&cd2< -eps)||(cd1< -eps&&cd2>eps));
};
function assertSimplePolygon(poly){
 if(poly.length<3)throw new Error("Region Inset boundary must contain at least three vertices.");
 for(let i=0;i<poly.length;i++)for(let j=i+1;j<poly.length;j++){
  if(j===i||j===(i+1)%poly.length||i===(j+1)%poly.length)continue;
  if(segmentsCross(poly[i],poly[(i+1)%poly.length],poly[j],poly[(j+1)%poly.length]))throw new Error("Region Inset offset boundary self-intersects.");
 }
}
function offsetRegionPolygon(poly,width){
 const lines=poly.map((a,i)=>{
  const b=poly[(i+1)%poly.length],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
  if(l<1e-10)throw new Error("Region Inset boundary has a zero-length edge.");
  return {p:[a[0]-dy/l*width,a[1]+dx/l*width],d:[dx,dy]};
 });
 const out=[];
 for(let i=0;i<poly.length;i++){
  const prev=lines[(i+poly.length-1)%poly.length],curr=lines[i],den=prev.d[0]*curr.d[1]-prev.d[1]*curr.d[0];
  if(Math.abs(den)<1e-10)throw new Error("Region Inset has parallel adjacent boundary edges.");
  const delta=[curr.p[0]-prev.p[0],curr.p[1]-prev.p[1]],t=(delta[0]*curr.d[1]-delta[1]*curr.d[0])/den;
  out.push([prev.p[0]+prev.d[0]*t,prev.p[1]+prev.d[1]*t]);
 }
 assertSimplePolygon(out);
 const a0=area2(poly),a1=area2(out);
 if(Math.abs(a1)<1e-10||Math.sign(a1)!==Math.sign(a0)||Math.abs(a1)>=Math.abs(a0))throw new Error("Region Inset width collapses or reverses the selected region.");
 return out;
}
function triangulateSimplePolygon(poly){
 const orientation=Math.sign(area2(poly));if(!orientation)throw new Error("Region Inset cap has zero area.");
 const remaining=poly.map((_,i)=>i),triangles=[],inside=(p,a,b,c)=>{
  const x=cross2(a,b,p)*orientation,y=cross2(b,c,p)*orientation,z=cross2(c,a,p)*orientation;
  return x>=-1e-10&&y>=-1e-10&&z>=-1e-10;
 };
 let guard=0;
 while(remaining.length>3&&guard++<poly.length*poly.length){
  let clipped=false;
  for(let k=0;k<remaining.length;k++){
   const ia=remaining[(k+remaining.length-1)%remaining.length],ib=remaining[k],ic=remaining[(k+1)%remaining.length],a=poly[ia],b=poly[ib],c=poly[ic];
   if(cross2(a,b,c)*orientation<=1e-10)continue;
   if(remaining.some(id=>id!==ia&&id!==ib&&id!==ic&&inside(poly[id],a,b,c)))continue;
   triangles.push([ia,ib,ic]);remaining.splice(k,1);clipped=true;break;
  }
  if(!clipped)throw new Error("Region Inset cap triangulation failed; boundary may be degenerate.");
 }
 if(remaining.length!==3)throw new Error("Region Inset cap triangulation exceeded its safety bound.");
 triangles.push(remaining.slice());
 return orientation>0?triangles:triangles.map(([a,b,c])=>[a,c,b]);
}

/**
 * Inset one connected, hole-free, coplanar region of adjacent triangles.
 * The source is never mutated. Curved regions and regions with holes are
 * rejected rather than approximated as a collection of unrelated insets.
 */
export function buildFaceRegionInsetGeometry(positions,indices,{faceIndices,width=.05,maxTriangles=250000,clampOverlap=true,planarityTolerance=1e-5}={}){
 validate(positions,indices,maxTriangles);
 if(!finite(width)||width<=0)throw new RangeError("Region Inset width must be positive.");
 if(typeof clampOverlap!=="boolean")throw new TypeError("Region Inset clampOverlap must be boolean.");
 if(!finite(planarityTolerance)||planarityTolerance<=0||planarityTolerance>.01)throw new RangeError("Region Inset planarityTolerance must be in (0, 0.01].");
 const faces=faceData(positions,indices),selected=validateFaceSelection(faceIndices,faces.length);
 if(selected.size<2)throw new RangeError("Region Inset requires at least two adjacent selected faces.");
 const edgeFaces=new Map();
 for(let fi=0;fi<faces.length;fi++)for(let e=0;e<3;e++){
  const a=faces[fi].ids[e],b=faces[fi].ids[(e+1)%3],key=edgeKey(a,b),entry=edgeFaces.get(key)||[];
  entry.push({face:fi,a,b});edgeFaces.set(key,entry);
 }
 const adjacency=new Map([...selected].map(fi=>[fi,new Set()]));
 for(const uses of edgeFaces.values())if(uses.length===2&&selected.has(uses[0].face)&&selected.has(uses[1].face)){
  adjacency.get(uses[0].face).add(uses[1].face);adjacency.get(uses[1].face).add(uses[0].face);
 }
 const reached=new Set(),queue=[selected.values().next().value];
 while(queue.length){const fi=queue.pop();if(reached.has(fi))continue;reached.add(fi);for(const n of adjacency.get(fi))if(!reached.has(n))queue.push(n);}
 if(reached.size!==selected.size)throw new Error("Region Inset requires one connected face region.");
 const boundary=[];
 for(const uses of edgeFaces.values()){
  const inRegion=uses.filter(x=>selected.has(x.face));
  if(inRegion.length===1){const edge=inRegion[0];boundary.push({a:edge.a,b:edge.b});}
  else if(inRegion.length>1&&uses.length!==2)throw new Error("Region Inset source boundary is not manifold.");
 }
 if(boundary.length<3)throw new Error("Region Inset has no valid outer boundary.");
 const outgoing=new Map();
 for(const edge of boundary){if(outgoing.has(edge.a))throw new Error("Region Inset boundary branches or contains a hole.");outgoing.set(edge.a,edge.b);}
 const start=boundary[0].a,loop=[start];let current=start;
 for(let i=0;i<boundary.length;i++){
  const next=outgoing.get(current);if(next===undefined)throw new Error("Region Inset boundary is open.");
  current=next;if(current===start)break;if(loop.includes(current))throw new Error("Region Inset boundary contains multiple loops.");loop.push(current);
 }
 if(current!==start||loop.length!==boundary.length)throw new Error("Region Inset supports one simple outer boundary without holes.");
 const normal=faces[[...selected][0]].normal,origin=loop.map(id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])])[0];
 const allSelectedVertices=new Set([...selected].flatMap(fi=>faces[fi].ids));
 const scale=Math.max(1,...[...allSelectedVertices].map(id=>length(sub([positions[id*3],positions[id*3+1],positions[id*3+2]],origin))));
 for(const fi of selected){
  const face=faces[fi];if(dot(face.normal,normal)<1-1e-7)throw new Error("Region Inset requires consistently oriented coplanar faces.");
  for(const id of face.ids){const p=[positions[id*3],positions[id*3+1],positions[id*3+2]];if(Math.abs(dot(sub(p,origin),normal))>planarityTolerance*scale)throw new Error("Region Inset only supports coplanar selected faces; use Individual Inset for curved regions.");}
 }
 const first=loop.map(id=>[positions[id*3],positions[id*3+1],positions[id*3+2]])[0],second=loop.map(id=>[positions[id*3],positions[id*3+1],positions[id*3+2]])[1];
 const u=norm(sub(second,first)),v=norm(cross(normal,u));
 const project=id=>{const p=[positions[id*3],positions[id*3+1],positions[id*3+2]],d=sub(p,origin);return [dot(d,u),dot(d,v)];};
 const polygon=loop.map(project);if(area2(polygon)<=0)throw new Error("Region Inset boundary winding is inconsistent with its face normals.");
 assertSimplePolygon(polygon);
 let inset= null,actualWidth=width,clamped=false;
 try{inset=offsetRegionPolygon(polygon,width);}catch(error){
  if(!clampOverlap)throw new RangeError("Region Inset width causes overlap or collapse: "+error.message);
  let lo=0,hi=width,best=null;
  for(let i=0;i<52;i++){const mid=(lo+hi)*.5;try{const candidate=offsetRegionPolygon(polygon,mid);best=candidate;lo=mid;}catch{hi=mid;}}
  if(!best||lo<=1e-9)throw new RangeError("Region Inset cannot find a non-collapsing offset width.");
  actualWidth=lo*.9;inset=offsetRegionPolygon(polygon,actualWidth);clamped=true;
 }
 const outPositions=Array.from(positions,Number),outIndices=[];
 for(let fi=0;fi<faces.length;fi++)if(!selected.has(fi))outIndices.push(...faces[fi].ids);
 const insetIds=inset.map((point,i)=>{
  const p=add(origin,add(mul(u,point[0]),mul(v,point[1]))),id=outPositions.length/3;outPositions.push(...p);return id;
 });
 for(let i=0;i<loop.length;i++){
  const a=loop[i],b=loop[(i+1)%loop.length],ta=insetIds[i],tb=insetIds[(i+1)%loop.length];
  outIndices.push(a,b,tb,a,tb,ta);
 }
 for(const tri of triangulateSimplePolygon(inset))outIndices.push(insetIds[tri[0]],insetIds[tri[1]],insetIds[tri[2]]);
 if(outIndices.length/3>maxTriangles)throw new RangeError("Region Inset output exceeds maxTriangles budget.");
 assertOutputClosed(outIndices);
 return {positions:outPositions,indices:outIndices,uvs:null,vertexCount:outPositions.length/3,triangleCount:outIndices.length/3,faceIndices:[...selected],selectedFaces:selected.size,boundaryEdges:loop.length,width:actualWidth,requestedWidth:width,clamped,clampedFaces:clamped?selected.size:0,operation:"connected-region-inset",regionVertices:loop.length,capTriangles:inset.length-2,uvPreserved:false};
}
