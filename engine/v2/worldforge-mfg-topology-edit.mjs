// Explicit, deterministic topology editing kernels. Source buffers are never mutated.
const finite=Number.isFinite;
const edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
function validate(p,ix,{maxTriangles=250000}={}){
 if(!p?.length||p.length%3||!ix?.length||ix.length%3)throw new TypeError("Topology edit requires indexed triangle geometry.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1||ix.length/3>maxTriangles)throw new RangeError("Topology edit source exceeds maxTriangles budget.");
 const count=p.length/3;
 for(const v of p)if(!finite(Number(v)))throw new TypeError("Mesh positions must be finite.");
 for(const id of ix)if(!Number.isInteger(Number(id))||id<0||id>=count)throw new RangeError("Mesh index is out of range.");
 for(let i=0;i<ix.length;i+=3)if(ix[i]===ix[i+1]||ix[i+1]===ix[i+2]||ix[i+2]===ix[i])throw new Error("Topology edit refuses degenerate source triangles.");
}
const point=(p,id)=>[Number(p[id*3]),Number(p[id*3+1]),Number(p[id*3+2])];
const distance2=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0);
function materialSignatures(indices,faceMaterials,count){
 const sets=Array.from({length:count},()=>new Set());
 for(let f=0;f<indices.length/3;f++)for(let k=0;k<3;k++)sets[indices[f*3+k]].add(faceMaterials?.[f]??0);
 return sets.map(s=>[...s].sort((a,b)=>a-b).join(","));
}
export function buildWeldVerticesGeometry(positions,indices,{tolerance=.0001,uvs=null,faceMaterials=null,preserveUVSeams=true,preserveMaterialSeams=true,maxTriangles=250000}={}){
 validate(positions,indices,{maxTriangles});
 if(!finite(tolerance)||tolerance<=0)throw new RangeError("Weld tolerance must be positive.");
 const count=positions.length/3,faceCount=indices.length/3;
 if(uvs&&uvs.length!==count*2)throw new RangeError("Weld UV0 must contain two values per source vertex.");
 if(faceMaterials&&faceMaterials.length!==faceCount)throw new RangeError("Weld faceMaterials must contain one index per source triangle.");
 if(typeof preserveUVSeams!=="boolean"||typeof preserveMaterialSeams!=="boolean")throw new TypeError("Weld seam preservation flags must be boolean.");
 const signatures=materialSignatures(indices,faceMaterials,count),parent=Array.from({length:count},(_,i)=>i);
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
 const unite=(a,b)=>{a=find(a);b=find(b);if(a===b)return;if(a<b)parent[b]=a;else parent[a]=b;};
 const cell=(v)=>Math.floor(v/tolerance),buckets=new Map(),tol2=tolerance*tolerance;
 for(let id=0;id<count;id++){
  const p=point(positions,id),cx=cell(p[0]),cy=cell(p[1]),cz=cell(p[2]);
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
   const bucket=buckets.get((cx+x)+","+(cy+y)+","+(cz+z))||[];
   for(const other of bucket){
    if(distance2(p,point(positions,other))>tol2)continue;
    if(preserveUVSeams&&uvs&&(Math.abs(uvs[id*2]-uvs[other*2])>1e-6||Math.abs(uvs[id*2+1]-uvs[other*2+1])>1e-6))continue;
    if(preserveMaterialSeams&&signatures[id]!==signatures[other])continue;
    unite(id,other);
   }
  }
  const key=cx+","+cy+","+cz;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(id);
 }
 const roots=new Map(),outPositions=[],outUvs=uvs?[]:null,map=new Array(count);
 for(let id=0;id<count;id++){
  const root=find(id);
  if(!roots.has(root)){const next=outPositions.length/3;roots.set(root,next);outPositions.push(...point(positions,id));if(outUvs)outUvs.push(Number(uvs[id*2]),Number(uvs[id*2+1]));}
  map[id]=roots.get(root);
 }
 const materialBuckets=new Map(),seen=new Set();let removedDegenerateFaces=0,removedDuplicateFaces=0;
 for(let f=0;f<faceCount;f++){
  const tri=[map[indices[f*3]],map[indices[f*3+1]],map[indices[f*3+2]]];
  if(new Set(tri).size!==3){removedDegenerateFaces++;continue;}
  const key=tri.slice().sort((a,b)=>a-b).join(":");
  if(seen.has(key)){removedDuplicateFaces++;continue;}
  seen.add(key);const material=faceMaterials?.[f]??0;if(!materialBuckets.has(material))materialBuckets.set(material,[]);materialBuckets.get(material).push(...tri);
 }
 const outIndices=[],materialGroups=[];for(const [material,groupIndices] of [...materialBuckets.entries()].sort((a,b)=>a[0]-b[0])){materialGroups.push({materialIndex:material,indexStart:outIndices.length,indexCount:groupIndices.length});outIndices.push(...groupIndices);}
 if(!outIndices.length)throw new Error("Weld would remove every source face; source was left unchanged.");
 if(outIndices.length/3>maxTriangles)throw new RangeError("Weld output exceeds maxTriangles budget.");
 return {positions:outPositions,indices:outIndices,uvs:outUvs,materialGroups,vertexCount:outPositions.length/3,triangleCount:outIndices.length/3,sourceVertexCount:count,sourceTriangleCount:faceCount,weldedVertices:count-outPositions.length/3,removedDegenerateFaces,removedDuplicateFaces,preserveUVSeams,preserveMaterialSeams,tolerance,operation:"weld-by-distance"};
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const cross2=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function signedArea(poly){let area=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];area+=a[0]*b[1]-b[0]*a[1];}return area*.5;}
function pointInTriangle(p,a,b,c,sign,eps=1e-10){return cross2(a,b,p)*sign>=-eps&&cross2(b,c,p)*sign>=-eps&&cross2(c,a,p)*sign>=-eps;}
function triangulatePolygon(points){
 if(points.length<3)throw new Error("A hole boundary requires at least three vertices.");
 const area=signedArea(points);if(Math.abs(area)<1e-12)throw new Error("Hole boundary projection has zero area.");
 const sign=Math.sign(area),remaining=points.map((_,i)=>i),triangles=[],limit=points.length*points.length;
 for(let step=0;remaining.length>3&&step<limit;step++){
  let clipped=false;
  for(let k=0;k<remaining.length;k++){
   const a=remaining[(k+remaining.length-1)%remaining.length],b=remaining[k],c=remaining[(k+1)%remaining.length];
   if(cross2(points[a],points[b],points[c])*sign<=1e-10)continue;
   let contains=false;for(const id of remaining)if(id!==a&&id!==b&&id!==c&&pointInTriangle(points[id],points[a],points[b],points[c],sign)){contains=true;break;}
   if(contains)continue;
   triangles.push([a,b,c]);remaining.splice(k,1);clipped=true;break;
  }
  if(!clipped)throw new Error("Hole cap failed: boundary is self-intersecting or numerically degenerate.");
 }
 if(remaining.length!==3)throw new Error("Hole cap could not triangulate the boundary.");
 triangles.push(remaining);return triangles;
}
function findBoundaryLoops(indices){
 const edges=new Map();
 for(let i=0;i<indices.length;i+=3)for(const [a,b] of [[indices[i],indices[i+1]],[indices[i+1],indices[i+2]],[indices[i+2],indices[i]]]){
  const key=edgeKey(a,b),entry=edges.get(key)||{uses:0,from:a,to:b};entry.uses++;edges.set(key,entry);
 }
 const nonManifold=[...edges.values()].filter(e=>e.uses>2);if(nonManifold.length)throw new Error("Fill Holes refuses non-manifold source edges ("+nonManifold.length+").");
 const boundary=[...edges.values()].filter(e=>e.uses===1),out=new Map(),incoming=new Map();
 for(const e of boundary){if(out.has(e.from)||incoming.has(e.to))throw new Error("Fill Holes requires simple directed boundary loops.");out.set(e.from,e.to);incoming.set(e.to,e.from);}
 for(const id of out.keys())if(!incoming.has(id))throw new Error("Fill Holes found an open boundary chain.");
 const loops=[],visited=new Set();
 for(const start of out.keys()){
  if(visited.has(start))continue;const loop=[];let current=start;
  for(let step=0;step<=boundary.length;step++){if(visited.has(current)){if(current!==start)throw new Error("Boundary loops intersect.");break;}visited.add(current);loop.push(current);current=out.get(current);if(current===undefined)throw new Error("Boundary loop is open.");if(current===start)break;}
  if(current!==start||loop.length<3)throw new Error("Invalid boundary loop.");loops.push(loop);
 }
 return loops;
}
export function buildFillBoundaryHoleGeometry(positions,indices,{boundaryLoop,maxTriangles=250000,planarityTolerance=.001}={}){
 validate(positions,indices,{maxTriangles});
 if(!Array.isArray(boundaryLoop)||boundaryLoop.length<3||!boundaryLoop.every(Number.isInteger))throw new TypeError("Fill Holes requires an explicit boundaryLoop vertex-index array.");
 if(!finite(planarityTolerance)||planarityTolerance<0)throw new RangeError("planarityTolerance must be non-negative.");
 const loops=findBoundaryLoops(indices),same=(a,b)=>a.length===b.length&&a.some((_,offset)=>a.every((v,i)=>v===b[(i+offset)%b.length]));
 const loop=loops.find(candidate=>same(candidate,boundaryLoop)||same(candidate,[...boundaryLoop].reverse()));
 if(!loop)throw new RangeError("boundaryLoop does not exactly match a detected boundary loop.");
 const ordered=loop.slice().reverse(),pts=ordered.map(id=>point(positions,id));
 const normal=[0,0,0];for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];normal[0]+=(a[1]-b[1])*(a[2]+b[2]);normal[1]+=(a[2]-b[2])*(a[0]+b[0]);normal[2]+=(a[0]-b[0])*(a[1]+b[1]);}
 const length=Math.hypot(...normal);if(length<1e-12)throw new Error("Hole cap boundary has no stable plane.");for(let k=0;k<3;k++)normal[k]/=length;
 const origin=pts[0],scale=Math.max(1,...pts.map(p=>Math.hypot(p[0]-origin[0],p[1]-origin[1],p[2]-origin[2]))),maxDeviation=Math.max(...pts.map(p=>Math.abs((p[0]-origin[0])*normal[0]+(p[1]-origin[1])*normal[1]+(p[2]-origin[2])*normal[2])));
 if(maxDeviation>planarityTolerance*scale)throw new Error("Hole cap is non-planar beyond planarityTolerance; no geometry was changed.");
 const drop=Math.abs(normal[0])>Math.abs(normal[1])? (Math.abs(normal[0])>Math.abs(normal[2])?0:2):(Math.abs(normal[1])>Math.abs(normal[2])?1:2);
 const projected=pts.map(p=>drop===0?[p[1],p[2]]:drop===1?[p[0],p[2]]:[p[0],p[1]]);
 const localTriangles=triangulatePolygon(projected),outIndices=Array.from(indices,Number);
 for(const tri of localTriangles)outIndices.push(ordered[tri[0]],ordered[tri[1]],ordered[tri[2]]);
 if(outIndices.length/3>maxTriangles)throw new RangeError("Fill Holes output exceeds maxTriangles budget.");
 const remainingLoops=findBoundaryLoops(outIndices);
 return {positions:Array.from(positions,Number),indices:outIndices,uvs:null,vertexCount:positions.length/3,triangleCount:outIndices.length/3,filledLoopVertices:ordered,addedTriangles:localTriangles.length,remainingBoundaryLoops:remainingLoops.length,planarityError:maxDeviation,operation:"fill-boundary-hole"};
}
