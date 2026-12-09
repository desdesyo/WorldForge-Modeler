// Deterministic local-space mirror for typed WorldForge geometry commands.
export function mirrorWorldForgeGeometry({positions,indices,uvs=null,colors=null,axis="x",offset=0,tolerance=1e-6,maxTriangles=80000}={}){
 const axisIndex={x:0,y:1,z:2}[String(axis).toLowerCase()];
 if(axisIndex===undefined)throw new TypeError("Mirror axis must be x, y or z.");
 if(!Array.isArray(positions)||positions.length<9||positions.length%3||!positions.every(Number.isFinite))throw new TypeError("Mirror positions must be finite xyz values.");
 const count=positions.length/3;
 if(!Array.isArray(indices)||indices.length<3||indices.length%3||!indices.every(i=>Number.isInteger(i)&&i>=0&&i<count))throw new TypeError("Mirror indices must be valid triangles.");
 if(uvs!==null&&(!Array.isArray(uvs)||uvs.length!==count*2||!uvs.every(Number.isFinite)))throw new TypeError("Mirror UV0 length must match vertices.");
 if(colors!==null&&(!Array.isArray(colors)||colors.length!==count*4||!colors.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw new TypeError("Mirror colors length must match vertices and contain RGBA 0..1.");
 if(!Number.isFinite(offset)||!Number.isFinite(tolerance)||tolerance<=0||tolerance>0.01)throw new RangeError("Mirror offset must be finite and tolerance must be in (0, 0.01].");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1||maxTriangles>80000||indices.length/3*2>maxTriangles)throw new RangeError("Mirrored triangle budget exceeded.");
 const outPositions=positions.slice(),outUvs=uvs?.slice()??null,outColors=colors?.slice()??null,map=new Array(count);let seamVertices=0;
 for(let i=0;i<count;i++){
  const p=i*3,coordinate=positions[p+axisIndex];
  if(Math.abs(coordinate-offset)<=tolerance){map[i]=i;seamVertices++;continue;}
  const reflected=positions.slice(p,p+3);reflected[axisIndex]=2*offset-coordinate;map[i]=outPositions.length/3;outPositions.push(...reflected);
  if(outUvs)outUvs.push(uvs[i*2],uvs[i*2+1]);
  if(outColors)outColors.push(...colors.slice(i*4,i*4+4));
 }
 if(seamVertices<2)throw new Error("Mirror seam is missing: at least two source vertices must lie on the mirror plane within tolerance.");
 const outIndices=indices.slice();
 for(let i=0;i<indices.length;i+=3)outIndices.push(map[indices[i]],map[indices[i+2]],map[indices[i+1]]);
 return {positions:outPositions,indices:outIndices,uvs:outUvs,colors:outColors,sourceVertices:count,vertices:outPositions.length/3,sourceTriangles:indices.length/3,triangles:outIndices.length/3,seamVertices,axis:Object.keys({x:0,y:1,z:2})[axisIndex],offset};
}
