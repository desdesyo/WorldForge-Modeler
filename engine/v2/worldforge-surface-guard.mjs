// Surface guard: keeps closed meshes facing outward (Babylon left-handed scene: negative
// signed volume) and keeps authored materials opaque. Moved unchanged from worldforge-reference.html.
export function orientClosedWorldForgeTriangles(positions,indices){
 const count=indices.length/3,edges=new Map(),adjacency=Array.from({length:count},()=>[]);
 for(let t=0;t<count;t++){
  const tri=[indices[t*3],indices[t*3+1],indices[t*3+2]];
  for(let e=0;e<3;e++){
   const a=tri[e],b=tri[(e+1)%3],lo=Math.min(a,b),hi=Math.max(a,b),key=lo+":"+hi,dir=a===lo?1:-1;
   const list=edges.get(key)||[];list.push({triangle:t,dir});edges.set(key,list);
  }
 }
 for(const pair of edges.values())if(pair.length!==2)return indices.slice();
 for(const pair of edges.values()){
  const [a,b]=pair,xor=a.dir===b.dir?1:0;
  adjacency[a.triangle].push([b.triangle,xor]);adjacency[b.triangle].push([a.triangle,xor]);
 }
 const flips=new Int8Array(count);flips.fill(-1);const components=[];
 for(let seed=0;seed<count;seed++)if(flips[seed]===-1){
  const component=[],queue=[seed];flips[seed]=0;
  for(let q=0;q<queue.length;q++){
   const face=queue[q];component.push(face);
   for(const [next,xor] of adjacency[face]){
    const wanted=flips[face]^xor;
    if(flips[next]===-1){flips[next]=wanted;queue.push(next);}
    else if(flips[next]!==wanted)throw new Error("Closed mesh has non-orientable or inconsistent face adjacency.");
   }
  }
  components.push(component);
 }
 const out=indices.slice();
 for(let t=0;t<count;t++)if(flips[t]===1){const k=t*3+1;[out[k],out[k+1]]=[out[k+1],out[k]];}
 for(const component of components){
  let volume6=0;
  for(const t of component){
   const k=t*3,a=out[k]*3,b=out[k+1]*3,c=out[k+2]*3;
   const ax=positions[a],ay=positions[a+1],az=positions[a+2],bx=positions[b],by=positions[b+1],bz=positions[b+2],cx=positions[c],cy=positions[c+1],cz=positions[c+2];
   volume6+=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);
  }
  if(Math.abs(volume6)<1e-10)throw new Error("Closed mesh shell has near-zero signed volume; outward orientation is ambiguous.");
  if(volume6>0)for(const t of component){const k=t*3+1;[out[k],out[k+1]]=[out[k+1],out[k]];}
 }
 return out;
}
export function enforceWorldForgeOpaqueMaterial(material){
 if(!material)return;
 material.alpha=1;material.transparencyMode=0;material.backFaceCulling=true;
 material.forceDepthWrite=true;material.disableDepthWrite=false;material.needDepthPrePass=false;
 material.twoSidedLighting=false;material.separateCullingPass=false;
 material.useAlphaFromAlbedoTexture=false;material.useAlphaFromDiffuseTexture=false;material.opacityTexture=null;
}
