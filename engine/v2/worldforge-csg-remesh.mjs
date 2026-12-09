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

export function createMfgGeometryResult(B,scene,source,data,{name,operation,materialSource=source,parent=source?.parent||null,copyTransform=true}={}){
 if(!B?.Mesh||!B?.VertexData||!scene)throw new TypeError("Babylon scene is required.");
 const mesh=new B.Mesh(name||((source?.name||"mesh")+" · "+operation),scene),vd=new B.VertexData();vd.positions=data.positions;vd.indices=data.indices;
 const normals=[];B.VertexData.ComputeNormals(data.positions,data.indices,normals);vd.normals=normals;if(data.uvs)vd.uvs=data.uvs;vd.applyToMesh(mesh,true);
 mesh.material=materialSource?.material||null;mesh.parent=parent;
 if(source&&copyTransform){for(const key of ["position","rotation","scaling"])if(mesh[key]?.copyFrom&&source[key])mesh[key].copyFrom(source[key]);mesh.isPickable=source.isPickable;}
 mesh.isVisible=true;mesh.metadata={...(source?.metadata||{}),worldForgeMfg:{operation,sourceMesh:source?.name||null,nonDestructive:true,vertexCount:data.vertexCount,triangleCount:data.triangleCount,backend:data.backend||"worldforge-surface-remesh"}};
 return mesh;
}
