// Deterministic loose-component extraction, face separation and mesh joining.
// Pure geometry builders: callers own scene objects and only commit outputs after validation.
const finite=Number.isFinite;
function validate(positions,indices,{maxTriangles=250000}={}){
 if(!positions||positions.length===0||positions.length%3||!indices||indices.length===0||indices.length%3)throw new TypeError("Component operation requires indexed triangle geometry.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1||indices.length/3>maxTriangles)throw new RangeError("Component operation exceeds maxTriangles budget.");
 const count=positions.length/3;
 for(const v of positions)if(!finite(Number(v)))throw new TypeError("Component positions must be finite.");
 for(const id of indices)if(!Number.isInteger(Number(id))||id<0||id>=count)throw new RangeError("Component index is out of range.");
 if(indices.length/3>maxTriangles)throw new RangeError("Component triangle budget exceeded.");
}
function validateAttributes(vertexCount,faceCount,{uvs,normals,colors,faceMaterials}={}){
 if(uvs&&uvs.length!==vertexCount*2)throw new RangeError("UV0 must contain two values per vertex.");
 if(normals&&normals.length!==vertexCount*3)throw new RangeError("Normals must contain three values per vertex.");
 if(colors&&![vertexCount*3,vertexCount*4].includes(colors.length))throw new RangeError("Colors must contain RGB or RGBA per vertex.");
 if(faceMaterials&&faceMaterials.length!==faceCount)throw new RangeError("faceMaterials must contain one index per triangle.");
}
function subset(positions,indices,faceIds,attrs){
 const map=new Map(),outPositions=[],outIndices=[],outUvs=attrs.uvs?[]:null,outNormals=attrs.normals?[]:null,outColors=attrs.colors?[]:null,materials=[];
 const colorSize=attrs.colors?attrs.colors.length/(positions.length/3):0;
 for(const faceId of faceIds){
  for(let k=0;k<3;k++){
   const old=indices[faceId*3+k];let next=map.get(old);
   if(next===undefined){next=map.size;map.set(old,next);outPositions.push(...positions.slice(old*3,old*3+3));if(outUvs)outUvs.push(...attrs.uvs.slice(old*2,old*2+2));if(outNormals)outNormals.push(...attrs.normals.slice(old*3,old*3+3));if(outColors)outColors.push(...attrs.colors.slice(old*colorSize,old*colorSize+colorSize));}
   outIndices.push(next);
  }
  materials.push(attrs.faceMaterials?.[faceId]??0);
 }
 const materialGroups=[];let cursor=0;
 for(const materialIndex of [...new Set(materials)].sort((a,b)=>a-b)){const groupIndices=[];for(let i=0;i<materials.length;i++)if(materials[i]===materialIndex)groupIndices.push(...outIndices.slice(i*3,i*3+3));materialGroups.push({materialIndex,indexStart:cursor,indexCount:groupIndices.length});cursor+=groupIndices.length;}
 const orderedIndices=[];for(const group of materialGroups)for(let i=0;i<materials.length;i++)if(materials[i]===group.materialIndex)orderedIndices.push(...outIndices.slice(i*3,i*3+3));
 return {positions:outPositions,indices:orderedIndices,uvs:outUvs,normals:outNormals,colors:outColors,materialGroups,vertexCount:outPositions.length/3,triangleCount:orderedIndices.length/3,sourceFaceIndices:faceIds.slice()};
}
export function buildSeparateConnectedComponentsGeometry(positions,indices,{uvs=null,normals=null,colors=null,faceMaterials=null,maxTriangles=250000,maxComponents=256}={}){
 validate(positions,indices,{maxTriangles});const vertexCount=positions.length/3,faceCount=indices.length/3;validateAttributes(vertexCount,faceCount,{uvs,normals,colors,faceMaterials});
 if(!Number.isInteger(maxComponents)||maxComponents<1||maxComponents>4096)throw new RangeError("maxComponents must be 1..4096.");
 const parent=Array.from({length:vertexCount},(_,i)=>i),find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;},union=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[Math.max(a,b)]=Math.min(a,b);};
 for(let f=0;f<faceCount;f++){const a=indices[f*3],b=indices[f*3+1],c=indices[f*3+2];union(a,b);union(b,c);}
 const groups=new Map();for(let f=0;f<faceCount;f++){const root=find(indices[f*3]);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(f);}
 const faceGroups=[...groups.values()].sort((a,b)=>a[0]-b[0]);
 if(faceGroups.length>maxComponents)throw new RangeError("Connected component count exceeds maxComponents budget.");
 const attrs={uvs,normals,colors,faceMaterials};
 const components=faceGroups.map((faces,index)=>({component:index,...subset(positions,indices,faces,attrs)}));
 return {components,componentCount:components.length,sourceVertices:vertexCount,sourceTriangles:faceCount,outputVertices:components.reduce((n,c)=>n+c.vertexCount,0),outputTriangles:components.reduce((n,c)=>n+c.triangleCount,0)};
}
export function buildSplitSelectedFacesGeometry(positions,indices,{faceIndices,uvs=null,normals=null,colors=null,faceMaterials=null,maxTriangles=250000}={}){
 validate(positions,indices,{maxTriangles});const vertexCount=positions.length/3,faceCount=indices.length/3;validateAttributes(vertexCount,faceCount,{uvs,normals,colors,faceMaterials});
 if(!Array.isArray(faceIndices)||!faceIndices.length||!faceIndices.every(Number.isInteger))throw new TypeError("SPLIT requires a non-empty faceIndices array.");
 const selected=[...new Set(faceIndices)].sort((a,b)=>a-b);if(selected.some(i=>i<0||i>=faceCount))throw new RangeError("SPLIT face index is out of range.");
 if(selected.length===faceCount)throw new Error("SPLIT must leave at least one face in the source remainder.");
 const selectedSet=new Set(selected),remaining=Array.from({length:faceCount},(_,i)=>i).filter(i=>!selectedSet.has(i)),attrs={uvs,normals,colors,faceMaterials};
 return {selected:subset(positions,indices,selected,attrs),remaining:subset(positions,indices,remaining,attrs),selectedFaceCount:selected.length,remainingFaceCount:remaining.length,sourceVertices:vertexCount,sourceTriangles:faceCount};
}
export function buildJoinMeshGeometries(meshes,{maxTriangles=250000}={}){
 if(!Array.isArray(meshes)||meshes.length<2)throw new TypeError("JOIN requires at least two source meshes.");
 let totalTriangles=0;const positions=[],indices=[],uvs=[],normals=[],colors=[],faceMaterials=[],hasUV=meshes.every(m=>m.uvs),hasNormals=meshes.every(m=>m.normals),hasColors=meshes.every(m=>m.colors),colorSizes=meshes.map(m=>m.colors?m.colors.length/(m.positions.length/3):0);
 if(hasColors&&new Set(colorSizes).size>1)throw new Error("JOIN refuses mixed RGB/RGBA vertex-color layouts.");
 const colorSize=hasColors?colorSizes[0]:0;
 for(let meshIndex=0;meshIndex<meshes.length;meshIndex++){
  const m=meshes[meshIndex];validate(m.positions,m.indices,{maxTriangles});const vc=m.positions.length/3,fc=m.indices.length/3;validateAttributes(vc,fc,m);
  totalTriangles+=fc;if(totalTriangles>maxTriangles)throw new RangeError("JOIN combined triangle budget exceeded.");
  const offset=positions.length/3;positions.push(...m.positions);for(const id of m.indices)indices.push(id+offset);
  if(hasUV)uvs.push(...m.uvs);if(hasNormals)normals.push(...m.normals);if(hasColors)colors.push(...m.colors);
  for(let f=0;f<fc;f++)faceMaterials.push(m.faceMaterials?.[f]??meshIndex);
 }
 const joined=subset(positions,indices,Array.from({length:totalTriangles},(_,i)=>i),{uvs:hasUV?uvs:null,normals:hasNormals?normals:null,colors:hasColors?colors:null,faceMaterials});
 return {...joined,sourceMeshCount:meshes.length,sourceTriangles:totalTriangles,attributes:{uv0:hasUV,normals:hasNormals,colors:hasColors,colorSize}};
}
