// Direct authored-mesh ingestion for WorldForge.
// Accepts topology authored by a mesh generator or DCC export; never invents geometry.
// All scene changes remain typed GEOMETRY.CREATE_MESH commands.
export const WORLDFORGE_DIRECT_MESH_VERSION="1.0.0";
const finite=(n)=>Number.isFinite(n);
function fail(message,line=null){const error=new Error(message);error.line=line;throw error;}
export function parseWorldForgeOBJ(source,{maxVertices=250000,maxTriangles=500000,objectName="Imported mesh"}={}){
 if(typeof source!=="string"||!source.trim())fail("OBJ source is empty.");
 const vertices=[],faces=[],groups=[];let currentGroup=objectName;
 const lines=source.replace(/^\uFEFF/,"").split(/\r?\n/);
 for(let lineIndex=0;lineIndex<lines.length;lineIndex++){
  const raw=lines[lineIndex].trim();if(!raw||raw.startsWith("#"))continue;
  const [kind,...tokens]=raw.split(/\s+/);
  if(kind==="o"||kind==="g"){currentGroup=tokens.join(" ").trim()||objectName;continue;}
  if(kind==="v"){
   if(tokens.length<3)fail("Vertex requires x y z.",lineIndex+1);
   const p=tokens.slice(0,3).map(Number);if(!p.every(finite))fail("Vertex contains a non-finite coordinate.",lineIndex+1);
   vertices.push(p);if(vertices.length>maxVertices)fail("OBJ vertex limit exceeded.",lineIndex+1);continue;
  }
  if(kind==="f"){
   if(tokens.length<3)fail("Face requires at least three vertices.",lineIndex+1);
   const face=tokens.map(token=>{
    const rawIndex=token.split("/")[0];if(!/^-?\d+$/.test(rawIndex))fail("Invalid OBJ face index.",lineIndex+1);
    const parsed=Number(rawIndex),index=parsed<0?vertices.length+parsed:parsed-1;
    if(index<0||index>=vertices.length)fail("OBJ face index is outside the vertex list.",lineIndex+1);
    return index;
   });
   if(new Set(face).size!==face.length)fail("Face contains repeated vertex indices.",lineIndex+1);
   faces.push({indices:face,group:currentGroup,line:lineIndex+1});
   if(faces.reduce((sum,f)=>sum+f.indices.length-2,0)>maxTriangles)fail("OBJ triangle limit exceeded.",lineIndex+1);
  }
 }
 if(vertices.length<3||!faces.length)fail("OBJ must contain vertices and at least one face.");
 const positions=vertices.flat(),indices=[],edgeUse=new Map();let degenerateTriangles=0;
 for(const face of faces){
  for(let i=1;i<face.indices.length-1;i++){
   const tri=[face.indices[0],face.indices[i],face.indices[i+1]],a=vertices[tri[0]],b=vertices[tri[1]],c=vertices[tri[2]];
   const ab=b.map((v,k)=>v-a[k]),ac=c.map((v,k)=>v-a[k]);
   const cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
   if(Math.hypot(...cross)<1e-10){degenerateTriangles++;continue;}
   indices.push(...tri);
   for(let e=0;e<3;e++){const x=tri[e],y=tri[(e+1)%3],key=x<y?x+":"+y:y+":"+x;edgeUse.set(key,(edgeUse.get(key)||0)+1);}
  }
 }
 if(!indices.length)fail("OBJ contains no non-degenerate triangles.");
 const boundaryEdges=[...edgeUse.values()].filter(n=>n===1).length,nonManifoldEdges=[...edgeUse.values()].filter(n=>n>2).length;
 const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
 for(const p of vertices)for(let axis=0;axis<3;axis++){bounds.min[axis]=Math.min(bounds.min[axis],p[axis]);bounds.max[axis]=Math.max(bounds.max[axis],p[axis]);}
 return {name:objectName,positions,indices,sourceFormat:"obj",sourceGroups:[...new Set(faces.map(f=>f.group))],bounds,topology:{vertices:vertices.length,triangles:indices.length/3,faces:faces.length,boundaryEdges,nonManifoldEdges,degenerateTriangles},closed:boundaryEdges===0&&nonManifoldEdges===0};
}
export function createWorldForgeDirectMeshPlan({mesh,material={color:"#aab4c2",roughness:.65,metallic:0},position={x:0,y:0,z:0}}={}){
 if(!mesh||!Array.isArray(mesh.positions)||!Array.isArray(mesh.indices))throw new TypeError("A directly authored mesh is required; procedural fallback is disabled.");
 if(mesh.positions.length<9||mesh.positions.length%3||!mesh.positions.every(finite))throw new TypeError("Mesh positions must contain finite xyz vertices.");
 if(!mesh.indices.length||mesh.indices.length%3||!mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.positions.length/3))throw new TypeError("Mesh indices must be valid triangles.");
 if(!position||![position.x,position.y,position.z].every(finite))throw new TypeError("Mesh position must contain finite x/y/z values.");
 return {status:"ready",engine:"direct-authored-mesh",version:WORLDFORGE_DIRECT_MESH_VERSION,method:"source-topology-import",object:{id:"authored-mesh",label:mesh.name||"Авторская модель"},topology:mesh.topology||{vertices:mesh.positions.length/3,triangles:mesh.indices.length/3},commands:[{op:"GEOMETRY.CREATE_MESH",name:mesh.name||"Авторская модель",positions:[...mesh.positions],indices:[...mesh.indices],material:{...material},position:{...position}}],expected:{meshCount:1,vertices:mesh.positions.length/3,triangles:mesh.indices.length/3,sourceFormat:mesh.sourceFormat||"direct-mesh"}};
}
