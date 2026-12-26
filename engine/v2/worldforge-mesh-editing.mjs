// Deterministic, non-destructive mesh buffer operations. No scene mutation.
export const WORLDFORGE_MESH_EDIT_VERSION='1.0.0';
const validMesh=m=>m&&Array.isArray(m.positions)&&m.positions.length>=9&&m.positions.length%3===0&&m.positions.every(Number.isFinite)&&Array.isArray(m.indices)&&m.indices.length>0&&m.indices.length%3===0&&m.indices.every(i=>Number.isInteger(i)&&i>=0&&i<m.positions.length/3);
function assertMesh(mesh){if(!validMesh(mesh))throw new TypeError('Expected a valid indexed triangle mesh.');}
const clone=m=>({ ...m,positions:[...m.positions],indices:[...m.indices] });
export function transformWorldForgeMesh(mesh,matrix){
 assertMesh(mesh);if(!Array.isArray(matrix)||matrix.length!==16||!matrix.every(Number.isFinite))throw new TypeError('A finite column-major 4x4 matrix is required.');
 const out=clone(mesh),det=matrix[0]*(matrix[5]*matrix[10]-matrix[9]*matrix[6])-matrix[4]*(matrix[1]*matrix[10]-matrix[9]*matrix[2])+matrix[8]*(matrix[1]*matrix[6]-matrix[5]*matrix[2]);
 if(Math.abs(det)<1e-12)throw new RangeError('Transform matrix is singular.');
 for(let i=0;i<out.positions.length;i+=3){const [x,y,z]=out.positions.slice(i,i+3),w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];if(Math.abs(w)<1e-12)throw new RangeError('Transform maps a vertex to infinity.');out.positions[i]=(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w;out.positions[i+1]=(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w;out.positions[i+2]=(matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14])/w;}
 if(det<0)for(let i=0;i<out.indices.length;i+=3)[out.indices[i+1],out.indices[i+2]]=[out.indices[i+2],out.indices[i+1]];
 return out;
}
export function reverseWorldForgeMeshWinding(mesh){assertMesh(mesh);const out=clone(mesh);for(let i=0;i<out.indices.length;i+=3)[out.indices[i+1],out.indices[i+2]]=[out.indices[i+2],out.indices[i+1]];return out;}
export function weldWorldForgeMeshVertices(mesh,{epsilon=1e-6}={}){
 assertMesh(mesh);if(!Number.isFinite(epsilon)||epsilon<=0)throw new RangeError('epsilon must be a positive finite number.');
 const out=clone(mesh),cell=epsilon,grid=new Map(),positions=[],remap=new Array(mesh.positions.length/3),key3=(x,y,z)=>x+','+y+','+z;
 for(let i=0;i<remap.length;i++){const p=mesh.positions.slice(i*3,i*3+3),q=p.map(v=>Math.floor(v/cell));let found=-1;
  for(let dx=-1;dx<=1&&found<0;dx++)for(let dy=-1;dy<=1&&found<0;dy++)for(let dz=-1;dz<=1&&found<0;dz++){for(const candidate of grid.get(key3(q[0]+dx,q[1]+dy,q[2]+dz))||[]){const c=positions.slice(candidate*3,candidate*3+3);if(Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2])<=epsilon){found=candidate;break;}}}
  if(found<0){found=positions.length/3;positions.push(...p);const key=key3(...q);if(!grid.has(key))grid.set(key,[]);grid.get(key).push(found);}remap[i]=found;
 }
 const indices=[];let removedDegenerate=0;for(let i=0;i<mesh.indices.length;i+=3){const a=remap[mesh.indices[i]],b=remap[mesh.indices[i+1]],c=remap[mesh.indices[i+2]];if(a===b||b===c||c===a){removedDegenerate++;continue;}indices.push(a,b,c);}
 if(!indices.length)throw new RangeError('Welding removed every triangle.');
 return {...mesh,positions,indices,weld:{sourceVertices:remap.length,resultVertices:positions.length/3,removedDegenerateTriangles:removedDegenerate,epsilon}};
}
export function removeWorldForgeDegenerateTriangles(mesh,{areaEpsilon=1e-12}={}){
 assertMesh(mesh);if(!Number.isFinite(areaEpsilon)||areaEpsilon<0)throw new RangeError('areaEpsilon must be non-negative.');
 const out=clone(mesh),indices=[];let removed=0;for(let i=0;i<mesh.indices.length;i+=3){const ids=mesh.indices.slice(i,i+3),p=ids.map(id=>mesh.positions.slice(id*3,id*3+3)),u=p[1].map((v,k)=>v-p[0][k]),v=p[2].map((n,k)=>n-p[0][k]),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],area=Math.hypot(...cross)*.5;if(area<=areaEpsilon){removed++;continue;}indices.push(...ids);}
 if(!indices.length)throw new RangeError('All triangles are degenerate; source mesh was not modified.');return {...out,indices,cleanup:{removedDegenerateTriangles:removed,areaEpsilon}};
}
export function compactWorldForgeMesh(mesh){
 assertMesh(mesh);const used=[...new Set(mesh.indices)].sort((a,b)=>a-b),map=new Map(used.map((old,i)=>[old,i])),positions=[];for(const old of used)positions.push(...mesh.positions.slice(old*3,old*3+3));
 return {...mesh,positions,indices:mesh.indices.map(i=>map.get(i)),compaction:{removedUnusedVertices:mesh.positions.length/3-used.length}};
}