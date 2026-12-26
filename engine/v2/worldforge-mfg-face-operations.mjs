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
