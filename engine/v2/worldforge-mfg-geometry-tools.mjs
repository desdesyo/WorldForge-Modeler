// Real, reversible geometry operations for the blue WorldForge MFG workbench.
// Source meshes are never modified. Every operation creates a separate authored mesh.
const finite=Number.isFinite;
const AXES=new Set(["x","y","z"]);
function validateGeometry(positions,indices){
 if((!Array.isArray(positions)&&!ArrayBuffer.isView(positions))||(!Array.isArray(indices)&&!ArrayBuffer.isView(indices))||!positions.length||positions.length%3||!indices.length||indices.length%3)throw new TypeError("A valid indexed triangle mesh is required.");
 const count=positions.length/3;
 for(const value of positions)if(!finite(Number(value)))throw new TypeError("Mesh positions must be finite.");
 for(const index of indices)if(!Number.isInteger(Number(index))||index<0||index>=count)throw new RangeError("Mesh contains an invalid triangle index.");
}
const edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;

export function buildBeveledGeometry(positions,indices,{width=0.02,maxTriangles=120000}={}){
 validateGeometry(positions,indices);
 if(!finite(width)||width<=0)throw new RangeError("Bevel width must be a positive finite distance.");
 const vertexCount=positions.length/3,faces=[],edges=new Map(),vertexCorners=Array.from({length:vertexCount},()=>[]);
 const point=(id)=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])];
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
 const mul=(a,s)=>a.map(v=>v*s);
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const len=a=>Math.hypot(...a);
 const norm=a=>{const l=len(a);return l>1e-10?mul(a,1/l):[0,0,0];};
 const key=(a,b)=>a<b?a+":"+b:b+":"+a;
 for(let f=0;f<indices.length;f+=3){
  const ids=[Number(indices[f]),Number(indices[f+1]),Number(indices[f+2])],p=ids.map(point),normal=norm(cross(sub(p[1],p[0]),sub(p[2],p[0])));
  if(len(normal)<.99)throw new Error("Bevel blocked: degenerate triangle.");
  const maxFaceWidth=Math.min(...[0,1,2].map(i=>len(sub(p[(i+1)%3],p[i]))*.45),...[0,1,2].map(i=>{const a=p[(i+1)%3],b=p[(i+2)%3];return Math.abs(dot(sub(p[i],a),norm(cross(sub(b,a),normal))))*.45;}));
  const w=Math.min(width,maxFaceWidth);
  const corners=ids.map((id,i)=>{
   const prev=ids[(i+2)%3],next=ids[(i+1)%3],v=point(id),toPrev=add(v,mul(norm(sub(point(prev),v)),w)),toNext=add(v,mul(norm(sub(point(next),v)),w));
   const entry={id,prev:toPrev,next:toNext,face:faces.length,normal};
   vertexCorners[id].push(entry);
   return entry;
  });
  const face={ids,corners,normal};faces.push(face);
  for(let i=0;i<3;i++){
   const a=ids[i],b=ids[(i+1)%3],ca=corners[i],cb=corners[(i+1)%3],k=key(a,b),edge=edges.get(k)||{a:Math.min(a,b),b:Math.max(a,b),sides:[]};
   edge.sides.push(a<b?{a:ca.next,b:cb.prev,normal}:{a:cb.prev,b:ca.next,normal});edges.set(k,edge);
  }
 }
 for(const edge of edges.values())if(edge.sides.length!==2)throw new Error("Bevel requires a closed two-manifold mesh; open or non-manifold edges must be repaired first.");
 const out={positions:[],indices:[]};
 const tri=(a,b,c)=>out.indices.push(a,b,c);
 const vertex=p=>{const id=out.positions.length/3;out.positions.push(...p);return id;};
 for(const face of faces){
  const ring=[];
  for(let i=0;i<3;i++){ring.push(vertex(face.corners[i].next),vertex(face.corners[(i+1)%3].prev));}
  const center=vertex(mul(face.corners.reduce((s,c)=>add(s,add(c.next,c.prev)),[0,0,0]),1/6));
  for(let i=0;i<6;i++)tri(center,ring[i],ring[(i+1)%6]);
 }
 for(const edge of edges.values()){
  const [a,b]=edge.sides;
  const ia=vertex(a.a),ib=vertex(a.b),ic=vertex(b.b),id=vertex(b.a);
  tri(ia,ib,ic);tri(ia,ic,id);
 }
 for(let id=0;id<vertexCorners.length;id++){
  const entries=vertexCorners[id];if(entries.length<3)throw new Error("Bevel vertex fan is not closed.");
  const centerPoint=point(id),average=norm(entries.reduce((s,e)=>add(s,e.normal),[0,0,0]));
  const ref=Math.abs(average[0])<.8?[1,0,0]:[0,1,0],u=norm(cross(average,ref)),v=cross(average,u);
  const ring=[];
  for(const e of entries){ring.push(e.next,e.prev);}
  ring.sort((a,b)=>{const pa=sub(a,centerPoint),pb=sub(b,centerPoint);return Math.atan2(dot(pa,v),dot(pa,u))-Math.atan2(dot(pb,v),dot(pb,u));});
  const center=vertex(mul(ring.reduce((s,p)=>add(s,p),[0,0,0]),1/ring.length)),ids=ring.map(vertex);
  for(let i=0;i<ids.length;i++)tri(center,ids[i],ids[(i+1)%ids.length]);
 }
 if(out.indices.length/3>maxTriangles)throw new RangeError("Bevel exceeds the triangle budget.");
 return {...out,uvs:null,vertexCount:out.positions.length/3,triangleCount:out.indices.length/3,bevelWidth:width,operation:"bevel"};
}

export function buildMirroredGeometry(positions,indices,{axis="x",offset=0,uvs=null}={}){
 validateGeometry(positions,indices);
 if(!AXES.has(axis)||!finite(offset))throw new RangeError("Mirror axis or offset is invalid.");
 const component={x:0,y:1,z:2}[axis],out=Array.from(positions);
 for(let i=0;i<out.length;i+=3)out[i+component]=2*offset-Number(out[i+component]);
 const faces=[];
 for(let i=0;i<indices.length;i+=3)faces.push(Number(indices[i]),Number(indices[i+2]),Number(indices[i+1]));
 if(uvs&&uvs.length!==(out.length/3)*2)throw new RangeError("Mirror UV0 count must match the source vertices.");
 return {positions:out,indices:faces,uvs:uvs?Array.from(uvs):null,vertexCount:out.length/3,triangleCount:faces.length/3,axis,offset};
}
export function buildArrayOffsets({count=3,axis="x",spacing=1}={}){
 if(!Number.isInteger(count)||count<2||count>32)throw new RangeError("Array count must be an integer from 2 to 32.");
 if(!AXES.has(axis)||!finite(spacing)||spacing===0)throw new RangeError("Array axis and non-zero spacing are required.");
 return Array.from({length:count-1},(_,i)=>({index:i+1,x:axis==="x"?spacing*(i+1):0,y:axis==="y"?spacing*(i+1):0,z:axis==="z"?spacing*(i+1):0}));
}
export function buildLoopSubdivisionGeometry(positions,indices,{maxTriangles=120000,uvs=null}={}){
 validateGeometry(positions,indices);
 const oldCount=positions.length/3,triangles=indices.length/3;
 if(uvs&&uvs.length!==oldCount*2)throw new RangeError("Loop subdivision UV0 count must match the source vertices.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<triangles*4)throw new RangeError("Subdivision exceeds the configured triangle budget.");
 const edges=new Map(),neighbors=Array.from({length:oldCount},()=>new Set()),boundary=Array.from({length:oldCount},()=>new Set());
 const faces=[];
 for(let i=0;i<indices.length;i+=3){
  const a=Number(indices[i]),b=Number(indices[i+1]),c=Number(indices[i+2]);faces.push([a,b,c]);
  for(const [u,v,op] of [[a,b,c],[b,c,a],[c,a,b]]){
   const key=edgeKey(u,v),edge=edges.get(key)||{a:Math.min(u,v),b:Math.max(u,v),opposites:[]};
   edge.opposites.push(op);edges.set(key,edge);neighbors[u].add(v);neighbors[v].add(u);
  }
 }
 for(const edge of edges.values()){
  if(edge.opposites.length>2)throw new Error("Loop subdivision blocked: non-manifold edge.");
  if(edge.opposites.length===1){boundary[edge.a].add(edge.b);boundary[edge.b].add(edge.a);}
 }
 const output=Array.from(positions,Number),outputUvs=uvs?Array.from(uvs,Number):null;
 for(let i=0;i<oldCount;i++){
  const p=[0,1,2].map(k=>Number(positions[i*3+k])),bn=[...boundary[i]];
  let next=p;
  if(bn.length===2){
   const a=bn[0],b=bn[1];next=p.map((v,k)=>.75*v+.125*(Number(positions[a*3+k])+Number(positions[b*3+k])));
  }else if(bn.length===0){
   const ring=[...neighbors[i]],n=ring.length;
   if(n>=3){const beta=n===3?3/16:3/(8*n),sum=[0,1,2].map(k=>ring.reduce((s,j)=>s+Number(positions[j*3+k]),0));next=p.map((v,k)=>(1-n*beta)*v+beta*sum[k]);}
  }
  output.splice(i*3,3,...next);
 }
 const edgeIndices=new Map();
 for(const [key,edge] of edges){
  const {a,b,opposites}=edge;let point;
  if(opposites.length===1)point=[0,1,2].map(k=>(Number(positions[a*3+k])+Number(positions[b*3+k]))/2);
  else point=[0,1,2].map(k=>3/8*(Number(positions[a*3+k])+Number(positions[b*3+k]))+1/8*(Number(positions[opposites[0]*3+k])+Number(positions[opposites[1]*3+k])));
  const id=output.length/3;output.push(...point);
  if(outputUvs){const u=Number(uvs[a*2]),v=Number(uvs[a*2+1]),u2=Number(uvs[b*2]),v2=Number(uvs[b*2+1]);outputUvs.push((u+u2)/2,(v+v2)/2);}
  edgeIndices.set(key,id);
 }
 const outIndices=[];
 for(const [a,b,c] of faces){
  const ab=edgeIndices.get(edgeKey(a,b)),bc=edgeIndices.get(edgeKey(b,c)),ca=edgeIndices.get(edgeKey(c,a));
  outIndices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
 }
 return {positions:output,indices:outIndices,uvs:outputUvs,vertexCount:output.length/3,triangleCount:outIndices.length/3,subdivision:"Loop",levels:1};
}
export function createMfgGeometryVariant(B,scene,source,{operation="mirror",axis="x",offset=0,count=3,spacing=1,maxTriangles=120000}={}){
 if(!B?.Mesh||!B?.VertexData||!scene||!source?.getVerticesData||!source?.getIndices)throw new TypeError("Babylon.js scene and source mesh are required.");
 const positions=source.getVerticesData(B.VertexBuffer.PositionKind)||source.getVerticesData("position"),indices=source.getIndices(),uvs=source.getVerticesData(B.VertexBuffer.UVKind||"uv");
 let data;
 if(operation==="mirror")data=buildMirroredGeometry(positions,indices,{axis,offset,uvs});
 else if(operation==="subdivision")data=buildLoopSubdivisionGeometry(positions,indices,{maxTriangles,uvs});
 else throw new RangeError("Use createMfgArrayVariants for the Array operation.");
 const mesh=new B.Mesh((source.name||"mesh")+" · "+operation.toUpperCase(),scene),vertexData=new B.VertexData();
 vertexData.positions=data.positions;vertexData.indices=data.indices;
 const normals=[];B.VertexData.ComputeNormals(data.positions,data.indices,normals);vertexData.normals=normals;
 if(data.uvs)vertexData.uvs=Array.from(data.uvs);
 vertexData.applyToMesh(mesh,true);mesh.material=source.material||null;mesh.parent=source.parent||null;
 for(const key of ["position","rotation","scaling"])if(mesh[key]?.copyFrom&&source[key])mesh[key].copyFrom(source[key]);
 mesh.isVisible=true;mesh.isPickable=source.isPickable;
 const {positions:_positions,indices:_indices,uvs:_uvs,...geometrySummary}=data;
 mesh.metadata={...(source.metadata||{}),worldForgeMfg:{operation,sourceMesh:source.name||"unnamed",reversible:true,...geometrySummary,uvCount:data.uvs?.length??0}};
 return {mesh,...data};
}
export function createMfgArrayVariants(B,scene,source,options={}){
 if(!source?.clone)throw new TypeError("A clonable source mesh is required.");
 const offsets=buildArrayOffsets(options),created=[];
 try{
  for(const offset of offsets){
   const clone=source.clone((source.name||"mesh")+" · ARRAY "+offset.index,source.parent,true);
   if(!clone)throw new Error("Could not clone source mesh for Array.");
   clone.position.x+=offset.x;clone.position.y+=offset.y;clone.position.z+=offset.z;
   clone.material=source.material;clone.isVisible=true;
   clone.metadata={...(clone.metadata||{}),worldForgeMfg:{operation:"array",sourceMesh:source.name||"unnamed",index:offset.index,offset,reversible:true}};
   created.push(clone);
  }
  return {created,count:created.length+1,offsets};
 }catch(error){for(const mesh of created)mesh.dispose(false,false);throw error;}
}
