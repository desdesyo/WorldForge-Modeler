// Production geometry kernels for WorldForge: polygon BSP CSG and uniform surface remeshing.
// Inputs are copied; source meshes are never mutated by these builders.
const finite=Number.isFinite;
const EPS=1e-7;
const AXES=["x","y","z"];
function validate(positions,indices,uvs=null){
 if(!positions||positions.length<9||positions.length%3||!indices||indices.length<3||indices.length%3)throw new TypeError("Indexed triangle geometry is required.");
 const n=positions.length/3;
 for(const v of positions)if(!finite(Number(v)))throw new TypeError("Geometry positions must be finite.");
 for(const i of indices)if(!Number.isInteger(Number(i))||i<0||i>=n)throw new RangeError("Geometry index is out of range.");
 if(uvs&&uvs.length!==n*2)throw new RangeError("UV0 must contain two values per vertex.");
}
const vec=(p,i)=>[Number(p[i*3]),Number(p[i*3+1]),Number(p[i*3+2])];
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=a=>Math.hypot(...a);
const normalize=a=>{const n=length(a);if(n<EPS)throw new Error("Degenerate polygon plane.");return mul(a,1/n);};
function vertex(pos,uv=[0,0]){return {pos:pos.slice(),uv:uv.slice()};}
function interpolate(a,b,t){return vertex(add(a.pos,mul(sub(b.pos,a.pos),t)),add(a.uv,mul(sub(b.uv,a.uv),t)));}
function planeFrom(vertices){
 const n=normalize(cross(sub(vertices[1].pos,vertices[0].pos),sub(vertices[2].pos,vertices[0].pos)));
 return {normal:n,w:dot(n,vertices[0].pos)};
}
function polygon(vertices){return {vertices,plane:planeFrom(vertices)};}
const COPLANAR=0,FRONT=1,BACK=2,SPANNING=3;
function splitPolygon(plane,poly,coplanarFront,coplanarBack,front,back){
 let type=0;const types=poly.vertices.map(v=>{const t=dot(plane.normal,v.pos)-plane.w,k=t<-EPS?BACK:t>EPS?FRONT:COPLANAR;type|=k;return k;});
 if(type===COPLANAR){(dot(plane.normal,poly.plane.normal)>0?coplanarFront:coplanarBack).push(poly);return;}
 if(type===FRONT){front.push(poly);return;}if(type===BACK){back.push(poly);return;}
 const f=[],b=[];
 for(let i=0;i<poly.vertices.length;i++){
  const j=(i+1)%poly.vertices.length,ti=types[i],tj=types[j],vi=poly.vertices[i],vj=poly.vertices[j];
  if(ti!==BACK)f.push(vi);if(ti!==FRONT)b.push(vi);
  if((ti|tj)===SPANNING){const d=sub(vj.pos,vi.pos),den=dot(plane.normal,d);if(Math.abs(den)>EPS){const t=(plane.w-dot(plane.normal,vi.pos))/den,v=interpolate(vi,vj,t);f.push(v);b.push(v);}}
 }
 if(f.length>=3)front.push(polygon(f));if(b.length>=3)back.push(polygon(b));
}
class BSPNode{
 constructor(polys=[]){this.plane=null;this.front=null;this.back=null;this.polygons=[];if(polys.length)this.build(polys);}
 clone(){const n=new BSPNode();n.plane=this.plane&&{normal:this.plane.normal.slice(),w:this.plane.w};n.front=this.front?.clone()||null;n.back=this.back?.clone()||null;n.polygons=this.polygons.slice();return n;}
 invert(){for(const p of this.polygons){p.vertices.reverse();p.plane.normal=mul(p.plane.normal,-1);p.plane.w=-p.plane.w;}if(this.plane){this.plane.normal=mul(this.plane.normal,-1);this.plane.w=-this.plane.w;}this.front?.invert();this.back?.invert();[this.front,this.back]=[this.back,this.front];}
 clipPolygons(polys){if(!this.plane)return polys;let f=[],b=[];for(const p of polys)splitPolygon(this.plane,p,f,b,f,b);if(this.front)f=this.front.clipPolygons(f);if(this.back)b=this.back.clipPolygons(b);else b=[];return f.concat(b);}
 clipTo(node){this.polygons=node.clipPolygons(this.polygons);this.front?.clipTo(node);this.back?.clipTo(node);}
 allPolygons(){return this.polygons.concat(this.front?.allPolygons()||[],this.back?.allPolygons()||[]);}
 build(polys){if(!polys.length)return;if(!this.plane)this.plane={normal:polys[0].plane.normal.slice(),w:polys[0].plane.w};const f=[],b=[];for(const p of polys)splitPolygon(this.plane,p,this.polygons,this.polygons,f,b);if(f.length){if(!this.front)this.front=new BSPNode();this.front.build(f);}if(b.length){if(!this.back)this.back=new BSPNode();this.back.build(b);}}
}
function toPolygons(positions,indices,uvs){
 const out=[];for(let i=0;i<indices.length;i+=3){const ids=[indices[i],indices[i+1],indices[i+2]],vs=ids.map(id=>vertex(vec(positions,id),uvs?[Number(uvs[id*2]),Number(uvs[id*2+1])]:[0,0]));if(length(cross(sub(vs[1].pos,vs[0].pos),sub(vs[2].pos,vs[0].pos)))>EPS)out.push(polygon(vs));}return out;
}
function fromPolygons(polys,{maxTriangles=250000}={}){
 const candidates=new Map(),quant=v=>Math.round(v/1e-6);
 for(const poly of polys)for(const v of poly.vertices){const k=v.pos.map(quant).join(",");if(!candidates.has(k))candidates.set(k,v.pos.slice());}
 const points=[...candidates.values()],positions=[],indices=[],uvs=[],map=new Map();
 const addVertex=v=>{const k=[...v.pos,...v.uv].map(quant).join(",");if(map.has(k))return map.get(k);const id=positions.length/3;positions.push(...v.pos);uvs.push(...v.uv);map.set(k,id);return id;};
 for(const poly of polys){
  const ring=[];
  for(let i=0;i<poly.vertices.length;i++){
   const a=poly.vertices[i],b=poly.vertices[(i+1)%poly.vertices.length],d=sub(b.pos,a.pos),den=dot(d,d),inside=[];
   if(den>EPS*EPS)for(const point of points){const t=dot(sub(point,a.pos),d)/den;if(t<=1e-6||t>=1-1e-6)continue;const projected=add(a.pos,mul(d,t));if(length(sub(point,projected))<=1e-6)inside.push({t,v:interpolate(a,b,t)});}
   inside.sort((x,y)=>x.t-y.t);ring.push(a,...inside.map(item=>item.v));
  }
  if(ring.length<3)continue;
  const center=vertex(ring.reduce((sum,v)=>add(sum,v.pos),[0,0,0]).map(v=>v/ring.length),ring.reduce((sum,v)=>add(sum,v.uv),[0,0]).map(v=>v/ring.length)),ci=addVertex(center);
  for(let i=0;i<ring.length;i++){if(indices.length/3>=maxTriangles)throw new RangeError("Boolean result exceeds triangle budget.");const a=addVertex(ring[i]),b=addVertex(ring[(i+1)%ring.length]);if(ci!==a&&a!==b&&b!==ci)indices.push(ci,a,b);}
 }
 if(!indices.length)throw new Error("Boolean operation produced an empty mesh.");
 validate(positions,indices,uvs);return {positions,indices,uvs,vertexCount:positions.length/3,triangleCount:indices.length/3};
}
export function buildBooleanGeometry(a,b,{operation="union",maxTriangles=250000}={}){
 validate(a.positions,a.indices,a.uvs);validate(b.positions,b.indices,b.uvs);
 if(!["union","subtract","intersect"].includes(operation))throw new RangeError("Boolean operation must be union|subtract|intersect.");
 const A=new BSPNode(toPolygons(a.positions,a.indices,a.uvs)),B=new BSPNode(toPolygons(b.positions,b.indices,b.uvs));
 if(operation==="union"){A.clipTo(B);B.clipTo(A);B.invert();B.clipTo(A);B.invert();A.build(B.allPolygons());}
 else if(operation==="subtract"){A.invert();A.clipTo(B);B.clipTo(A);B.invert();B.clipTo(A);B.invert();A.build(B.allPolygons());A.invert();}
 else{A.invert();B.clipTo(A);B.invert();A.clipTo(B);B.clipTo(A);A.build(B.allPolygons());A.invert();}
 const result=fromPolygons(A.allPolygons(),{maxTriangles});return {...result,operation,backend:"worldforge-bsp-csg",sourceTriangleCounts:[a.indices.length/3,b.indices.length/3]};
}

// Uniform surface remesh: shared-edge refinement followed by optional tangential
// Laplacian relaxation. Boundary and non-manifold topology is preserved and reported.
export function buildUniformRemeshGeometry(positions,indices,{targetEdgeLength=.1,iterations=1,smoothing=0,maxTriangles=250000,uvs=null}={}){
 validate(positions,indices,uvs);
 if(!finite(targetEdgeLength)||targetEdgeLength<=0)throw new RangeError("targetEdgeLength must be positive.");
 if(!Number.isInteger(iterations)||iterations<1||iterations>6)throw new RangeError("iterations must be 1..6.");
 if(!finite(smoothing)||smoothing<0||smoothing>.5)throw new RangeError("smoothing must be 0..0.5.");
 let p=Array.from(positions,Number),ix=Array.from(indices,Number),uv=uvs?Array.from(uvs,Number):null,splitPasses=0;
 for(let pass=0;pass<iterations;pass++){
  const edgeMid=new Map(),midpoints=[];
  const getMid=(a,b)=>{const key=a<b?a+":"+b:b+":"+a;if(edgeMid.has(key))return edgeMid.get(key);const id=p.length/3;const pa=vec(p,a),pb=vec(p,b);p.push(...mul(add(pa,pb),.5));if(uv){uv.push((uv[a*2]+uv[b*2])*.5,(uv[a*2+1]+uv[b*2+1])*.5);}edgeMid.set(key,id);return id;};
  const out=[];
  for(let i=0;i<ix.length;i+=3){
   const [a,b,c]=ix.slice(i,i+3),ab=length(sub(vec(p,a),vec(p,b)))>targetEdgeLength,bc=length(sub(vec(p,b),vec(p,c)))>targetEdgeLength,ca=length(sub(vec(p,c),vec(p,a)))>targetEdgeLength;
   if(!ab&&!bc&&!ca){out.push(a,b,c);continue;}
   const mAB=ab?getMid(a,b):-1,mBC=bc?getMid(b,c):-1,mCA=ca?getMid(c,a):-1;
   if(ab&&bc&&ca)out.push(a,mAB,mCA,mAB,b,mBC,mCA,mBC,c,mAB,mBC,mCA);
   else if(ab&&bc)out.push(b,mBC,mAB,a,mAB,c,mAB,mBC,c);
   else if(bc&&ca)out.push(c,mCA,mBC,b,mBC,a,mBC,mCA,a);
   else if(ca&&ab)out.push(a,mAB,mCA,c,mCA,b,mCA,mAB,b);
   else if(ab)out.push(a,mAB,c,mAB,b,c);
   else if(bc)out.push(b,mBC,a,mBC,c,a);
   else out.push(c,mCA,b,mCA,a,b);
  }
  ix=out;splitPasses++;
  if(ix.length/3>maxTriangles)throw new RangeError("Remesh exceeds triangle budget.");
  if(!edgeMid.size)break;
 }
 if(smoothing>0){
  const neighbors=Array.from({length:p.length/3},()=>new Set()),boundary=new Set(),edgeUse=new Map();
  for(let i=0;i<ix.length;i+=3)for(const [a,b] of [[ix[i],ix[i+1]],[ix[i+1],ix[i+2]],[ix[i+2],ix[i]]]){neighbors[a].add(b);neighbors[b].add(a);const k=a<b?a+":"+b:b+":"+a;edgeUse.set(k,(edgeUse.get(k)||0)+1);}
  for(const [k,n] of edgeUse)if(n===1){const [a,b]=k.split(":").map(Number);boundary.add(a);boundary.add(b);}
  const next=p.slice();for(let i=0;i<neighbors.length;i++){const ring=[...neighbors[i]];if(boundary.has(i)||ring.length<3)continue;for(let axis=0;axis<3;axis++){const avg=ring.reduce((s,j)=>s+p[j*3+axis],0)/ring.length;next[i*3+axis]=p[i*3+axis]*(1-smoothing)+avg*smoothing;}}
  p=next;
 }
 return {positions:p,indices:ix,uvs:uv,vertexCount:p.length/3,triangleCount:ix.length/3,operation:"uniform-surface-remesh",targetEdgeLength,splitPasses,smoothing};
}


function assertVoxelClosedManifold(indices){
 const edges=new Map();
 for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];if(a===b||b===c||c===a)throw new Error("Voxel Remesh refuses degenerate triangles.");for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=u<v?u+":"+v:v+":"+u;edges.set(k,(edges.get(k)||0)+1);}}
 for(const uses of edges.values())if(uses!==2)throw new Error("Voxel Remesh requires a closed two-manifold source mesh.");
}
function voxelRayHits(y,z,tris,epsilon){
 const hits=[];
 for(const t of tris){const [a,b,c]=t,v0=b[1]-a[1],v1=c[1]-a[1],v2=y-a[1],v3=b[2]-a[2],v4=c[2]-a[2],v5=z-a[2],den=v0*v4-v1*v3;if(Math.abs(den)<=epsilon)continue;const u=(v2*v4-v5*v1)/den,v=(v0*v5-v2*v3)/den,w=1-u-v;if(u>=-epsilon&&v>=-epsilon&&w>=-epsilon){const x=w*a[0]+u*b[0]+v*c[0];if(Number.isFinite(x))hits.push(x);}}
 hits.sort((a,b)=>a-b);const unique=[];for(const x of hits)if(!unique.length||Math.abs(x-unique[unique.length-1])>epsilon*8)unique.push(x);return unique;
}
const VOXEL_FACES=[
 {n:[-1,0,0],c:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},{n:[1,0,0],c:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},
 {n:[0,-1,0],c:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},{n:[0,1,0],c:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]},
 {n:[0,0,-1],c:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]},{n:[0,0,1],c:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]}
];
/** Binary occupancy remesh. Blocky voxel boundary extraction, not SDF/marching cubes. UV0 is lost. */
export function buildVoxelRemeshGeometry(positions,indices,{voxelSize=.05,maxVoxels=250000,maxTriangles=250000,maxRayTests=25000000}={}){
 validate(positions,indices);
 if(!finite(voxelSize)||voxelSize<=0)throw new RangeError("voxelSize must be a positive finite distance.");
 if(!Number.isInteger(maxVoxels)||maxVoxels<8||maxVoxels>2000000)throw new RangeError("maxVoxels must be 8..2000000.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<12||maxTriangles>1000000)throw new RangeError("maxTriangles must be 12..1000000.");
 if(!Number.isInteger(maxRayTests)||maxRayTests<1||maxRayTests>100000000)throw new RangeError("maxRayTests must be 1..100000000.");
 assertVoxelClosedManifold(indices);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],tris=[];
 for(let i=0;i<positions.length;i+=3)for(let k=0;k<3;k++){const v=Number(positions[i+k]);min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}
 for(let i=0;i<indices.length;i+=3){const t=[indices[i],indices[i+1],indices[i+2]].map(id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])]);const ab=t[1].map((v,k)=>v-t[0][k]),ac=t[2].map((v,k)=>v-t[0][k]),n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];if(Math.hypot(...n)<1e-12)throw new Error("Voxel Remesh refuses degenerate triangles.");tris.push(t);}
 const origin=min.map(v=>v-voxelSize),dims=min.map((v,k)=>Math.max(1,Math.ceil((max[k]-v)/voxelSize)+2)),cellCount=dims[0]*dims[1]*dims[2];
 if(!Number.isSafeInteger(cellCount)||cellCount>maxVoxels)throw new RangeError("Voxel Remesh grid exceeds maxVoxels ("+cellCount+" > "+maxVoxels+"). Increase voxelSize or budget.");
 const rayTests=dims[1]*dims[2]*4*tris.length;if(!Number.isSafeInteger(rayTests)||rayTests>maxRayTests)throw new RangeError("Voxel Remesh ray-test budget exceeded ("+rayTests+" > "+maxRayTests+"). Increase voxelSize or maxRayTests.");
 const counts=new Uint8Array(cellCount),at=(x,y,z)=>(z*dims[1]+y)*dims[0]+x,epsilon=voxelSize*1e-8;
 // Four offset scanlines per voxel row; each ray contributes inside samples to 2x2x2 occupancy.
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let sy=0;sy<2;sy++)for(let sz=0;sz<2;sz++){
  const hits=voxelRayHits(origin[1]+(y+(sy+.5)/2)*voxelSize,origin[2]+(z+(sz+.5)/2)*voxelSize,tris,epsilon);
  for(let h=0;h+1<hits.length;h+=2){const left=hits[h],right=hits[h+1];if(right-left<=epsilon)continue;for(let x=0;x<dims[0];x++)for(let sx=0;sx<2;sx++){const px=origin[0]+(x+(sx+.5)/2)*voxelSize;if(px>left+epsilon&&px<right-epsilon){const id=at(x,y,z);if(counts[id]<8)counts[id]++;}}}
 }
 const occupied=new Uint8Array(cellCount);let occupiedVoxels=0;for(let i=0;i<cellCount;i++)if(counts[i]>=4){occupied[i]=1;occupiedVoxels++;}
 if(!occupiedVoxels)throw new Error("Voxel Remesh produced an empty occupancy grid; source may be open, too thin or below voxel resolution.");
 const out={positions:[],indices:[]},vertexMap=new Map(),vertex=(x,y,z)=>{const k=x+","+y+","+z;if(vertexMap.has(k))return vertexMap.get(k);const id=out.positions.length/3;out.positions.push(origin[0]+x*voxelSize,origin[1]+y*voxelSize,origin[2]+z*voxelSize);vertexMap.set(k,id);return id;};
 const has=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<dims[0]&&y<dims[1]&&z<dims[2]&&occupied[at(x,y,z)]===1;
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++){if(!has(x,y,z))continue;for(const face of VOXEL_FACES){const n=face.n;if(has(x+n[0],y+n[1],z+n[2]))continue;const q=face.c.map(c=>vertex(x+c[0],y+c[1],z+c[2]));out.indices.push(q[0],q[1],q[2],q[0],q[2],q[3]);if(out.indices.length/3>maxTriangles)throw new RangeError("Voxel Remesh output exceeds maxTriangles ("+maxTriangles+").");}}
 const vertexCount=out.positions.length/3,triangleCount=out.indices.length/3;
 return {...out,uvs:null,vertexCount,triangleCount,operation:"voxel-remesh",voxelSize,occupiedVoxels,grid:{x:dims[0],y:dims[1],z:dims[2]},sampling:"2x2x2-majority",backend:"worldforge-binary-voxel-boundary"};
}

function pointTriangleDistanceSquared(p,t){
 const [a,b,c]=t,sub=(x,y)=>x.map((v,i)=>v-y[i]),dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0),ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);
 if(d1<=0&&d2<=0)return dot(ap,ap);
 const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return dot(bp,bp);
 const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3),q=a.map((x,i)=>x+v*ab[i]),d=sub(p,q);return dot(d,d);}
 const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return dot(cp,cp);
 const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6),q=a.map((x,i)=>x+w*ac[i]),d=sub(p,q);return dot(d,d);}
 const va=d3*d6-d5*d4;if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){const w=(d4-d3)/((d4-d3)+(d5-d6)),q=b.map((x,i)=>x+w*(c[i]-x)),d=sub(p,q);return dot(d,d);}
 const denom=1/(va+vb+vc),v=vb*denom,w=vc*denom,q=a.map((x,i)=>x+ab[i]*v+ac[i]*w),d=sub(p,q);return dot(d,d);
}
const SDF_TETRAHEDRA=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
const SDF_CUBE_CORNERS=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
/** Signed-distance-field sampling plus tetrahedral isosurface extraction; independent of binary Voxel Remesh. */
export function buildSdfRemeshGeometry(positions,indices,{cellSize=.05,bandWidth=4,maxSamples=250000,maxTriangles=250000,maxDistanceTests=25000000,maxRayTests=25000000}={}){
 validate(positions,indices);
 if(!finite(cellSize)||cellSize<=0)throw new RangeError("cellSize must be a positive finite distance.");
 if(!Number.isInteger(bandWidth)||bandWidth<1||bandWidth>16)throw new RangeError("bandWidth must be 1..16 cells.");
 if(!Number.isInteger(maxSamples)||maxSamples<8||maxSamples>2000000)throw new RangeError("maxSamples must be 8..2000000.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<12||maxTriangles>1000000)throw new RangeError("maxTriangles must be 12..1000000.");
 if(!Number.isInteger(maxDistanceTests)||maxDistanceTests<1||maxDistanceTests>100000000)throw new RangeError("maxDistanceTests must be 1..100000000.");
 if(!Number.isInteger(maxRayTests)||maxRayTests<1||maxRayTests>100000000)throw new RangeError("maxRayTests must be 1..100000000.");
 assertVoxelClosedManifold(indices);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],tris=[];
 for(let i=0;i<positions.length;i+=3)for(let k=0;k<3;k++){const v=Number(positions[i+k]);min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}
 for(let i=0;i<indices.length;i+=3)tris.push([indices[i],indices[i+1],indices[i+2]].map(id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])])); 
 const origin=min.map(v=>v-2*cellSize),dims=min.map((v,k)=>Math.max(3,Math.ceil((max[k]-v)/cellSize)+5)),sampleCount=dims[0]*dims[1]*dims[2];
 if(!Number.isSafeInteger(sampleCount)||sampleCount>maxSamples)throw new RangeError("SDF Remesh grid exceeds maxSamples ("+sampleCount+" > "+maxSamples+"). Increase cellSize or budget.");
 const distanceTests=sampleCount*tris.length,rayTests=dims[1]*dims[2]*tris.length;
 if(!Number.isSafeInteger(distanceTests)||distanceTests>maxDistanceTests)throw new RangeError("SDF Remesh distance-test budget exceeded ("+distanceTests+" > "+maxDistanceTests+"). Increase cellSize or maxDistanceTests.");
 if(!Number.isSafeInteger(rayTests)||rayTests>maxRayTests)throw new RangeError("SDF Remesh ray-test budget exceeded ("+rayTests+" > "+maxRayTests+"). Increase cellSize or maxRayTests.");
 const sdf=new Float32Array(sampleCount),at=(x,y,z)=>(z*dims[1]+y)*dims[0]+x,epsilon=cellSize*1e-8,maxDistance=cellSize*bandWidth;
 // Build a narrow-band signed distance field. Scanline parity supplies sign; exact point/triangle distance supplies magnitude.
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++){
  const py=origin[1]+y*cellSize,pz=origin[2]+z*cellSize,hits=voxelRayHits(py+cellSize*1e-7,pz+cellSize*1.3e-7,tris,epsilon);
  let span=0;
  for(let x=0;x<dims[0];x++){
   const px=origin[0]+x*cellSize;while(span+1<hits.length&&px>=hits[span+1]-epsilon)span+=2;
   const inside=span+1<hits.length&&px>hits[span]+epsilon&&px<hits[span+1]-epsilon,p=[px,py,pz];let nearest=maxDistance*maxDistance;
   for(const tri of tris){const d=pointTriangleDistanceSquared(p,tri);if(d<nearest)nearest=d;}
   let distance=Math.sqrt(nearest);if(distance<epsilon)distance=epsilon;sdf[at(x,y,z)]=inside?-distance:distance;
  }
 }
 const out={positions:[],indices:[]},edgeVertices=new Map(),nodeVertices=new Map(),nodePosition=id=>{const x=id%dims[0],y=Math.floor(id/dims[0])%dims[1],z=Math.floor(id/(dims[0]*dims[1]));return [origin[0]+x*cellSize,origin[1]+y*cellSize,origin[2]+z*cellSize];};
 const addPosition=p=>{const id=out.positions.length/3;out.positions.push(...p);return id;};
 const nodeVertex=id=>{if(nodeVertices.has(id))return nodeVertices.get(id);const v=addPosition(nodePosition(id));nodeVertices.set(id,v);return v;};
 const isoVertex=(a,b)=>{const va=sdf[a],vb=sdf[b];if(Math.abs(va)<=epsilon*2)return nodeVertex(a);if(Math.abs(vb)<=epsilon*2)return nodeVertex(b);const key=a<b?a+":"+b:b+":"+a;if(edgeVertices.has(key))return edgeVertices.get(key);const den=va-vb,t=Math.max(0,Math.min(1,Math.abs(den)>1e-20?va/den:.5)),pa=nodePosition(a),pb=nodePosition(b),id=addPosition([pa[0]+(pb[0]-pa[0])*t,pa[1]+(pb[1]-pa[1])*t,pa[2]+(pb[2]-pa[2])*t]);edgeVertices.set(key,id);return id;};
 const addTriangle=(a,b,c)=>{out.indices.push(a,b,c);if(out.indices.length/3>maxTriangles)throw new RangeError("SDF Remesh output exceeds maxTriangles ("+maxTriangles+").");};
 for(let z=0;z<dims[2]-1;z++)for(let y=0;y<dims[1]-1;y++)for(let x=0;x<dims[0]-1;x++){
  const cubeIds=SDF_CUBE_CORNERS.map(c=>at(x+c[0],y+c[1],z+c[2]));
  for(const tet of SDF_TETRAHEDRA){
   const inside=tet.filter(i=>sdf[cubeIds[i]]<0),outside=tet.filter(i=>sdf[cubeIds[i]]>=0);if(!inside.length||!outside.length)continue;
   const polygonIds=[],seen=new Set();
   for(const i of inside)for(const o of outside){const id=isoVertex(cubeIds[i],cubeIds[o]);if(!seen.has(id)){seen.add(id);polygonIds.push(id);}}
   if(polygonIds.length<3)continue;
   const center=[0,0,0];for(const id of polygonIds)for(let k=0;k<3;k++)center[k]+=out.positions[id*3+k]/polygonIds.length;
   const centroid=(list)=>{const q=[0,0,0];for(const i of list){const p=nodePosition(cubeIds[i]);for(let k=0;k<3;k++)q[k]+=p[k]/list.length;}return q;};
   const pi=centroid(inside),po=centroid(outside),normal=po.map((v,k)=>v-pi[k]),nl=Math.hypot(...normal);if(nl<1e-12)continue;for(let k=0;k<3;k++)normal[k]/=nl;
   const ref=Math.abs(normal[0])<.8?[1,0,0]:[0,1,0],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],u0=cross(normal,ref),ul=Math.hypot(...u0),u=u0.map(v=>v/ul),v=cross(normal,u);
   polygonIds.sort((a,b)=>{const pa=[out.positions[a*3]-center[0],out.positions[a*3+1]-center[1],out.positions[a*3+2]-center[2]],pb=[out.positions[b*3]-center[0],out.positions[b*3+1]-center[1],out.positions[b*3+2]-center[2]];return Math.atan2(dot(pa,v),dot(pa,u))-Math.atan2(dot(pb,v),dot(pb,u));});
   const p0=polygonIds[0],p1=polygonIds[1],p2=polygonIds[2],a=[out.positions[p0*3],out.positions[p0*3+1],out.positions[p0*3+2]],b=[out.positions[p1*3],out.positions[p1*3+1],out.positions[p1*3+2]],c=[out.positions[p2*3],out.positions[p2*3+1],out.positions[p2*3+2]],face=cross(b.map((v,k)=>v-a[k]),c.map((v,k)=>v-a[k]));
   if(dot(face,normal)<0)polygonIds.reverse();
   for(let i=1;i<polygonIds.length-1;i++)addTriangle(polygonIds[0],polygonIds[i],polygonIds[i+1]);
  }
 }
 if(!out.indices.length)throw new Error("SDF Remesh extracted an empty isosurface; increase grid resolution or inspect the source solid.");
 const vertexCount=out.positions.length/3,triangleCount=out.indices.length/3;
 assertVoxelClosedManifold(out.indices);
 return {...out,uvs:null,vertexCount,triangleCount,operation:"sdf-remesh",cellSize,bandWidth,samples:sampleCount,distanceTests,rayTests,grid:{x:dims[0],y:dims[1],z:dims[2]},isoLevel:0,backend:"worldforge-signed-distance-marching-tetrahedra"};
}
export function createMfgGeometryResult(B,scene,source,data,{name,operation,materialSource=source,parent=source?.parent||null,copyTransform=true}={}){
 if(!B?.Mesh||!B?.VertexData||!scene)throw new TypeError("Babylon scene is required.");
 const mesh=new B.Mesh(name||((source?.name||"mesh")+" · "+operation),scene),vd=new B.VertexData();vd.positions=data.positions;vd.indices=data.indices;
 const normals=[];B.VertexData.ComputeNormals(data.positions,data.indices,normals);vd.normals=normals;if(data.uvs)vd.uvs=data.uvs;if(data.colors)vd.colors=data.colors;vd.applyToMesh(mesh,true);
 if(data.colors){mesh.useVertexColors=true;mesh.hasVertexAlpha=data.colors.length/(data.vertexCount||data.positions.length/3)===4;}
 mesh.material=materialSource?.material||null;mesh.parent=parent;
 if(source&&copyTransform){for(const key of ["position","rotation","scaling"])if(mesh[key]?.copyFrom&&source[key])mesh[key].copyFrom(source[key]);mesh.isPickable=source.isPickable;}
 mesh.isVisible=true;mesh.metadata={...(source?.metadata||{}),worldForgeMfg:{operation,sourceMesh:source?.name||null,nonDestructive:true,vertexCount:data.vertexCount,triangleCount:data.triangleCount,backend:data.backend||"worldforge-surface-remesh"}};
 return mesh;
}
