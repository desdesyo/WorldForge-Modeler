// Topology analysis kernel for authored polygon meshes. Pure data; no scene mutation.
export const WORLDFORGE_TOPOLOGY_KERNEL_VERSION='1.0.0';
const finite=n=>Number.isFinite(n);
const vec=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>Math.hypot(v[0],v[1],v[2]);
const unit=v=>{const n=norm(v);return n>1e-15?v.map(x=>x/n):[0,0,0];};
const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
export function analyzeWorldForgeMeshTopology({positions,indices}={}){
 if(!Array.isArray(positions)||positions.length<9||positions.length%3||!positions.every(finite))throw new TypeError('positions must contain finite xyz vertices.');
 if(!Array.isArray(indices)||!indices.length||indices.length%3||!indices.every(i=>Number.isInteger(i)&&i>=0&&i<positions.length/3))throw new TypeError('indices must contain valid triangles.');
 const vertices=Array.from({length:positions.length/3},(_,i)=>positions.slice(i*3,i*3+3));
 const edges=new Map(),vertexFaces=vertices.map(()=>new Set()),faceNormals=[],faceAreas=[],faceAdjacency=Array.from({length:indices.length/3},()=>new Set()),components=[];
 let signedVolume=0,degenerateFaces=0;
 for(let f=0;f<indices.length/3;f++){
  const tri=indices.slice(f*3,f*3+3),[a,b,c]=tri.map(i=>vertices[i]),raw=cross(vec(b,a),vec(c,a)),area=norm(raw)*.5,normal=unit(raw);
  faceNormals.push(normal);faceAreas.push(area);if(area<=1e-12)degenerateFaces++;
  signedVolume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
  for(const v of tri)vertexFaces[v].add(f);
  for(let e=0;e<3;e++){const from=tri[e],to=tri[(e+1)%3],key=edgeKey(from,to);let entry=edges.get(key);if(!entry){entry={a:Math.min(from,to),b:Math.max(from,to),uses:[]};edges.set(key,entry);}entry.uses.push({face:f,from,to});}
 }
 const boundaryEdges=[],nonManifoldEdges=[],inconsistentWindingEdges=[];
 for(const edge of edges.values()){
  if(edge.uses.length===1)boundaryEdges.push(edge);
  else if(edge.uses.length>2)nonManifoldEdges.push(edge);
  if(edge.uses.length===2){const [a,b]=edge.uses;if(a.from===b.from)inconsistentWindingEdges.push(edge);faceAdjacency[a.face].add(b.face);faceAdjacency[b.face].add(a.face);}
 }
 const seen=new Set();for(let start=0;start<faceAdjacency.length;start++){if(seen.has(start))continue;const stack=[start],faces=[];seen.add(start);while(stack.length){const f=stack.pop();faces.push(f);for(const n of faceAdjacency[f])if(!seen.has(n)){seen.add(n);stack.push(n);}}components.push(faces);}
 const vertexNormals=vertices.map(()=>[0,0,0]);for(let f=0;f<faceNormals.length;f++){const tri=indices.slice(f*3,f*3+3);for(const v of tri)for(let k=0;k<3;k++)vertexNormals[v][k]+=faceNormals[f][k]*faceAreas[f];}
 for(let i=0;i<vertexNormals.length;i++)vertexNormals[i]=unit(vertexNormals[i]);
 const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};for(const p of vertices)for(let k=0;k<3;k++){bounds.min[k]=Math.min(bounds.min[k],p[k]);bounds.max[k]=Math.max(bounds.max[k],p[k]);}
 const usedVertices=new Set(indices),isolatedVertices=vertices.map((_,i)=>i).filter(i=>!usedVertices.has(i));
 const eulerCharacteristic=usedVertices.size-edges.size+faceAdjacency.length;
 return {version:WORLDFORGE_TOPOLOGY_KERNEL_VERSION,counts:{vertices:vertices.length,usedVertices:usedVertices.size,edges:edges.size,faces:faceAdjacency.length,triangles:faceAdjacency.length,components:components.length},bounds,faceNormals,vertexNormals,faceAreas,faceAdjacency:faceAdjacency.map(s=>[...s].sort((a,b)=>a-b)),components,boundaryEdges:boundaryEdges.map(e=>[e.a,e.b]),nonManifoldEdges:nonManifoldEdges.map(e=>[e.a,e.b]),inconsistentWindingEdges:inconsistentWindingEdges.map(e=>[e.a,e.b]),isolatedVertices,degenerateFaces,signedVolume,eulerCharacteristic,closed:boundaryEdges.length===0&&nonManifoldEdges.length===0&&isolatedVertices.length===0,manifold:nonManifoldEdges.length===0&&degenerateFaces===0};
}