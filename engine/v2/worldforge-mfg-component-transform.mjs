// Non-destructive component-space transform kernel. Input buffers are never mutated.
const finite=Number.isFinite;
const vec=(v,label)=>{if(!v||typeof v!=="object"||!["x","y","z"].every(k=>finite(v[k])))throw new TypeError(label+" must contain finite x/y/z values.");return [v.x,v.y,v.z];};
const centroid=(points)=>points.reduce((sum,p)=>sum.map((v,i)=>v+p[i]/points.length),[0,0,0]);
export function buildComponentTransformGeometry(positions,indices,{vertexIndices,mode="translate",vector={x:0,y:0,z:0},pivot=null,uvs=null,colors=null,maxTriangles=250000}={}){
 if(!positions?.length||positions.length%3||!indices?.length||indices.length%3)throw new TypeError("Component transform requires indexed triangle geometry.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1||indices.length/3>maxTriangles)throw new RangeError("Component transform source exceeds maxTriangles budget.");
 const count=positions.length/3;
 for(const value of positions)if(!finite(Number(value)))throw new TypeError("Mesh positions must be finite.");
 for(const id of indices)if(!Number.isInteger(id)||id<0||id>=count)throw new RangeError("Mesh index is out of range.");
 if(uvs!==null&&(!uvs||uvs.length!==count*2||Array.from(uvs).some(value=>!finite(Number(value)))))throw new TypeError("uvs must contain two finite values per vertex.");
 if(colors!==null&&(!colors||![count*3,count*4].includes(colors.length)||Array.from(colors).some(value=>!finite(Number(value)))))throw new TypeError("colors must contain three or four finite values per vertex.");
 if(!Array.isArray(vertexIndices)||!vertexIndices.length)throw new TypeError("vertexIndices must be a non-empty array.");
 const selected=[...new Set(vertexIndices)];
 if(selected.length!==vertexIndices.length)throw new RangeError("vertexIndices must not contain duplicates.");
 for(const id of selected)if(!Number.isInteger(id)||id<0||id>=count)throw new RangeError("Selected vertex index is out of range.");
 if(!["translate","scale","rotate"].includes(mode))throw new RangeError("Component transform mode must be translate, scale or rotate.");
 const amount=vec(vector,"vector"),points=selected.map(id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])]);
 const center=pivot===null?centroid(points):vec(pivot,"pivot");
 const out=Array.from(positions,Number);
 for(const id of selected){
  const offset=id*3,p=[out[offset],out[offset+1],out[offset+2]];
  let next;
  if(mode==="translate")next=p.map((v,i)=>v+amount[i]);
  else if(mode==="scale")next=p.map((v,i)=>center[i]+(v-center[i])*amount[i]);
  else{
   const rx=amount[0]*Math.PI/180,ry=amount[1]*Math.PI/180,rz=amount[2]*Math.PI/180;
   let [x,y,z]=p.map((v,i)=>v-center[i]);
   let c=Math.cos(rx),s=Math.sin(rx);[y,z]=[y*c-z*s,y*s+z*c];
   c=Math.cos(ry);s=Math.sin(ry);[x,z]=[x*c+z*s,-x*s+z*c];
   c=Math.cos(rz);s=Math.sin(rz);[x,y]=[x*c-y*s,x*s+y*c];
   next=[x+center[0],y+center[1],z+center[2]];
  }
  if(!next.every(finite))throw new RangeError("Component transform produced non-finite coordinates.");
  out.splice(offset,3,...next);
 }
 return {positions:out,indices:Array.from(indices),vertexCount:count,triangleCount:indices.length/3,selectedVertices:selected.length,vertexIndices:selected,uvs:uvs===null?null:Array.from(uvs),colors:colors===null?null:Array.from(colors),mode,pivot:{x:center[0],y:center[1],z:center[2]},vector:{x:amount[0],y:amount[1],z:amount[2]},topologyPreserved:true,sourceBuffersMutated:false,uvPreserved:uvs!==null,colorsPreserved:colors!==null,operation:"selected-component-transform"};
}
