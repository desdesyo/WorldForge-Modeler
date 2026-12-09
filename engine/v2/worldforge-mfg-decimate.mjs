// Quadric-error-metric edge-collapse decimation for WorldForge.
// Inputs are copied. The builder never mutates the source mesh.
const finite=Number.isFinite;
function validate(p,ix,uvs,faceMaterials){
 if(!p?.length||p.length%3||!ix?.length||ix.length%3)throw new TypeError("Decimate requires indexed triangle geometry.");
 const count=p.length/3;
 for(const v of p)if(!finite(Number(v)))throw new TypeError("Decimate positions must be finite.");
 for(const id of ix)if(!Number.isInteger(Number(id))||id<0||id>=count)throw new RangeError("Decimate index is out of range.");
 if(uvs&&uvs.length!==count*2)throw new RangeError("Decimate UV0 count must match source vertices.");
 if(faceMaterials&&faceMaterials.length!==ix.length/3)throw new RangeError("Decimate faceMaterials must contain one material index per triangle.");
}
const zero=()=>Array(10).fill(0);
function addQ(a,b){for(let i=0;i<10;i++)a[i]+=b[i];}
function errorQ(q,p){const [x,y,z]=p;return q[0]*x*x+2*q[1]*x*y+2*q[2]*x*z+2*q[3]*x+q[4]*y*y+2*q[5]*y*z+2*q[6]*y+q[7]*z*z+2*q[8]*z+q[9];}
function solveQ(q){
 const a=q[0],b=q[1],c=q[2],d=q[4],e=q[5],f=q[7],r0=-q[3],r1=-q[6],r2=-q[8],det=a*(d*f-e*e)-b*(b*f-c*e)+c*(b*e-c*d);
 if(Math.abs(det)<1e-12)return null;
 return [(r0*(d*f-e*e)-b*(r1*f-e*r2)+c*(r1*e-d*r2))/det,(a*(r1*f-e*r2)-r0*(b*f-c*e)+c*(b*r2-r1*c))/det,(a*(d*r2-r1*e)-b*(b*r2-r1*c)+r0*(b*e-d*c))/det];
}
function normalOf(a,b,c){const ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]),n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],l=Math.hypot(...n);return l>1e-12?n.map(v=>v/l):null;}
const edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
export function buildQuadricDecimateGeometry(positions,indices,{targetRatio=.5,targetTriangles=null,maxTriangles=250000,maxCollapses=500000,maxError=Infinity,uvs=null,faceMaterials=null,preserveBoundaries=true,preserveUVSeams=true,preserveMaterialSeams=true,preserveSharpEdges=false,sharpAngleDeg=45}={}){
 validate(positions,indices,uvs,faceMaterials);
 const sourceVertices=positions.length/3,sourceTriangles=indices.length/3;
 if(!Number.isInteger(maxTriangles)||maxTriangles<sourceTriangles||maxTriangles>1000000)throw new RangeError("Decimate maxTriangles must be >= source triangles and <= 1000000.");
 if(!Number.isInteger(maxCollapses)||maxCollapses<1||maxCollapses>1000000)throw new RangeError("Decimate maxCollapses must be 1..1000000.");
 if(targetTriangles!==null){if(!Number.isInteger(targetTriangles)||targetTriangles<4||targetTriangles>=sourceTriangles)throw new RangeError("Decimate targetTriangles must be 4..source triangle count-1.");if(targetRatio!==null&&targetRatio!==undefined&&targetRatio!==.5)throw new TypeError("Choose targetRatio or targetTriangles, not both.");}
 else if(!finite(targetRatio)||targetRatio<.05||targetRatio>.95)throw new RangeError("Decimate targetRatio must be 0.05..0.95.");
 if(!(maxError===Infinity||(finite(maxError)&&maxError>0)))throw new RangeError("Decimate maxError must be positive.");
 if(![preserveBoundaries,preserveUVSeams,preserveMaterialSeams,preserveSharpEdges].every(v=>typeof v==="boolean"))throw new TypeError("Decimate preservation options must be booleans.");
 if(!finite(sharpAngleDeg)||sharpAngleDeg<1||sharpAngleDeg>179)throw new RangeError("Decimate sharpAngleDeg must be 1..179.");
 const target=targetTriangles??Math.max(4,Math.ceil(sourceTriangles*targetRatio));
 const verts=Array.from({length:sourceVertices},(_,i)=>({p:[Number(positions[i*3]),Number(positions[i*3+1]),Number(positions[i*3+2])],uv:uvs?[Number(uvs[i*2]),Number(uvs[i*2+1])]:null}));
 let faces=Array.from({length:sourceTriangles},(_,i)=>({v:[Number(indices[i*3]),Number(indices[i*3+1]),Number(indices[i*3+2])],material:faceMaterials?Number(faceMaterials[i]):0}));
 if(faces.some(face=>!Number.isInteger(face.material)||face.material<0))throw new RangeError("Decimate material indices must be non-negative integers.");
 const buildState=()=>{
  const quadrics=verts.map(zero),normals=faces.map(face=>normalOf(...face.v.map(id=>verts[id].p))),edges=new Map(),neighbors=Array.from({length:verts.length},()=>new Set());
  for(let fi=0;fi<faces.length;fi++){
   const face=faces[fi],n=normals[fi];if(!n)throw new Error("Decimate refuses degenerate source triangles.");
   const p=verts[face.v[0]].p,d=-(n[0]*p[0]+n[1]*p[1]+n[2]*p[2]),pl=[n[0],n[1],n[2],d],q=[pl[0]*pl[0],pl[0]*pl[1],pl[0]*pl[2],pl[0]*pl[3],pl[1]*pl[1],pl[1]*pl[2],pl[1]*pl[3],pl[2]*pl[2],pl[2]*pl[3],pl[3]*pl[3]];
   for(const id of face.v)addQ(quadrics[id],q);
   for(const [a,b,op] of [[face.v[0],face.v[1],face.v[2]],[face.v[1],face.v[2],face.v[0]],[face.v[2],face.v[0],face.v[1]]]){
    const key=edgeKey(a,b),edge=edges.get(key)||{a:Math.min(a,b),b:Math.max(a,b),faces:[],opposites:[],materials:new Set()};
    edge.faces.push(fi);edge.opposites.push(op);edge.materials.add(face.material);edges.set(key,edge);neighbors[a].add(b);neighbors[b].add(a);
   }
  }
  for(const edge of edges.values())if(edge.faces.length>2)throw new Error("Decimate requires manifold edges; non-manifold source edge detected.");
  return {quadrics,normals,edges,neighbors};
 };
 const canCollapse=(edge,position,state)=>{
  const common=[...state.neighbors[edge.a]].filter(id=>state.neighbors[edge.b].has(id)),opposites=new Set(edge.opposites);
  if(common.length!==opposites.size||common.some(id=>!opposites.has(id)))return false;
  const seen=new Set();
  for(let fi=0;fi<faces.length;fi++){
   const face=faces[fi];if(!face.v.includes(edge.a)&&!face.v.includes(edge.b))continue;
   const mapped=face.v.map(id=>id===edge.b?edge.a:id);if(new Set(mapped).size<3)continue;
   const key=mapped.slice().sort((a,b)=>a-b).join(":");if(seen.has(key))return false;seen.add(key);
   const oldN=state.normals[fi],p=mapped.map(id=>id===edge.a?position:verts[id].p),newN=normalOf(...p);
   if(!newN||oldN[0]*newN[0]+oldN[1]*newN[1]+oldN[2]*newN[2]<.05)return false;
  }
  return true;
 };
 buildState(); // Validate manifold edge use even when the requested target is already reached or impossible.
 let collapses=0,worstError=0,stopReason=null,blocked=false;
 while(faces.length>target&&collapses<maxCollapses&&!blocked){
  const state=buildState(),locked=new Set(),cosSharp=Math.cos(sharpAngleDeg*Math.PI/180);
  for(const edge of state.edges.values()){
   const boundary=edge.faces.length===1,materialSeam=edge.materials.size>1,sharp=edge.faces.length===2&&state.normals[edge.faces[0]].reduce((s,v,i)=>s+v*state.normals[edge.faces[1]][i],0)<cosSharp;
   if((preserveBoundaries&&boundary)||(preserveUVSeams&&boundary)||(preserveMaterialSeams&&materialSeam)||(preserveSharpEdges&&sharp)){locked.add(edge.a);locked.add(edge.b);}
  }
  let best=null;
  for(const edge of state.edges.values()){
   const {a,b}=edge;if(locked.has(a)||locked.has(b))continue;
   const q=state.quadrics[a].map((v,i)=>v+state.quadrics[b][i]),pa=verts[a].p,pb=verts[b].p,mid=pa.map((v,i)=>(v+pb[i])*.5),solved=solveQ(q),candidates=solved?[solved,pa,pb,mid]:[pa,pb,mid];
   let candidate=null,cost=Infinity;
   for(const p of candidates){if(!p.every(finite))continue;const e=Math.max(0,errorQ(q,p));if(e<cost){cost=e;candidate=p;}}
   if(!candidate||cost>maxError*maxError||!canCollapse(edge,candidate,state))continue;
   if(!best||cost<best.cost)best={...edge,position:candidate,cost};
  }
  if(!best){stopReason="feature-preservation or topology constraints";blocked=true;}
  else {
   const a=best.a,b=best.b,pa=verts[a].p,pb=verts[b].p,edge=pb.map((v,i)=>v-pa[i]),den=edge.reduce((s,v)=>s+v*v,0),t=den>1e-20?Math.max(0,Math.min(1,best.position.reduce((s,v,i)=>s+(v-pa[i])*edge[i],0)/den)):.5;
   verts[a].p=best.position.slice();if(verts[a].uv&&verts[b].uv)verts[a].uv=verts[a].uv.map((v,i)=>v*(1-t)+verts[b].uv[i]*t);
   const next=[];for(const face of faces){const mapped=face.v.map(id=>id===b?a:id);if(new Set(mapped).size===3)next.push({...face,v:mapped});}faces=next;collapses++;worstError=Math.max(worstError,Math.sqrt(best.cost));
  }
 }
 const used=new Set(faces.flatMap(face=>face.v)),remap=new Map(),outPositions=[],outUvs=[];
 for(const old of [...used].sort((a,b)=>a-b)){const id=outPositions.length/3;remap.set(old,id);outPositions.push(...verts[old].p);if(uvs)outUvs.push(...verts[old].uv);}
 faces.sort((a,b)=>a.material-b.material||a.v[0]-b.v[0]||a.v[1]-b.v[1]||a.v[2]-b.v[2]);
 const outIndices=[],outFaceMaterials=[],materialGroups=[];
 for(const face of faces){outIndices.push(...face.v.map(id=>remap.get(id)));outFaceMaterials.push(face.material);const last=materialGroups[materialGroups.length-1];if(last&&last.materialIndex===face.material)last.indexCount+=3;else materialGroups.push({materialIndex:face.material,indexStart:outIndices.length-3,indexCount:3});}
 return {positions:outPositions,indices:outIndices,uvs:uvs?outUvs:null,faceMaterials:outFaceMaterials,materialGroups,vertexCount:outPositions.length/3,triangleCount:outIndices.length/3,sourceTriangles,targetTriangles:target,targetReached:faces.length<=target,collapses,maxError:Number.isFinite(worstError)?worstError:null,stopReason:faces.length>target?(stopReason||"collapse budget"):null,operation:"quadric-edge-collapse-decimate",preserved:{boundaries:preserveBoundaries,uvSeams:preserveUVSeams,materialSeams:preserveMaterialSeams,sharpEdges:preserveSharpEdges}};
}
