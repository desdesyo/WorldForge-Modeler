// WorldForge CPU UV-atlas baker. Produces a real per-triangle UV atlas for opaque static meshes,
// baking base colour and packed AO/roughness/metallic (ORM). Original meshes remain recoverable.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const fract=v=>v-Math.floor(v);
function wrapUv(v,mode){if(mode===1)return fract(v);if(mode===2){const t=fract(v/2)*2;return t<=1?t:2-t;}return clamp(v);}
export function buildTriangleAtlasLayout(count,resolution=2048){
 if(!Number.isInteger(count)||count<1)throw new RangeError('Atlas needs at least one triangle.');
 if(![1024,2048].includes(resolution))throw new RangeError('Atlas resolution must be 1024 or 2048.');
 const columns=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/columns),cell=Math.floor(resolution/columns),margin=Math.max(1,Math.floor(cell*.07));
 if(cell<8||rows*cell>resolution)throw new RangeError('Too many triangles for this atlas resolution; simplify the model or choose a larger atlas.');
 return {resolution,columns,rows,cell,margin,capacity:columns*rows};
}
export function compareRgbaBuffers(before,after){
 if(!before||!after||before.length!==after.length||before.length%4)throw new TypeError('Image buffers must have equal RGBA lengths.');
 const n=before.length/4;if(!n)throw new RangeError('Image buffers are empty.');
 let abs=0,squared=0,meanA=0,meanB=0;
 const luminance=(data,i)=>(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/255;
 for(let p=0;p<before.length;p+=4){for(let c=0;c<3;c++){const d=(before[p+c]-after[p+c])/255;abs+=Math.abs(d);squared+=d*d;}meanA+=luminance(before,p);meanB+=luminance(after,p);}
 meanA/=n;meanB/=n;
 let varianceA=0,varianceB=0,covariance=0;
 for(let p=0;p<before.length;p+=4){const a=luminance(before,p)-meanA,b=luminance(after,p)-meanB;varianceA+=a*a;varianceB+=b*b;covariance+=a*b;}
 varianceA/=n;varianceB/=n;covariance/=n;
 const c1=.01*.01,c2=.03*.03,similarity=((2*meanA*meanB+c1)*(2*covariance+c2))/((meanA*meanA+meanB*meanB+c1)*(varianceA+varianceB+c2));
 const mae=abs/(n*3),mse=squared/(n*3);
 return {meanAbsoluteError:mae,similarity:clamp(similarity,-1,1),psnr:mse===0?Infinity:20*Math.log10(1/Math.sqrt(mse))};
}
function isCanvasImageSource(value){
 if(typeof value==='string')return true;
 if(!value||typeof value!=='object')return false;
 if(value.nodeType===1||typeof value.getContext==='function')return true;
 const tag=Object.prototype.toString.call(value);
 return tag==='[object ImageBitmap]'||tag==='[object OffscreenCanvas]'||tag==='[object VideoFrame]'||tag==='[object CSSImageValue]';
}
function sourceElement(texture){
 const internal=texture?.getInternalTexture?.();
 // DynamicTexture owns a real canvas. Prefer it over Babylon's internal source wrapper,
 // which is not itself a CanvasImageSource in several browser/engine versions.
 const candidates=[texture?.getContext?.()?.canvas,texture?._canvas,internal?._source,internal?._bufferView,texture?._texture?._source];
 return candidates.find(isCanvasImageSource)||null;
}
async function pixelsFromTexture(texture){
 if(!texture)return null;
 const source=sourceElement(texture);if(!source)return null;
 let image=source;
 if(typeof source==='string'){image=new Image();image.crossOrigin='anonymous';image.src=source;await image.decode();}
 else if(image?.decode&&image.complete===false){
  const decoded=await Promise.race([image.decode().then(()=>true,()=>false),new Promise(resolve=>setTimeout(()=>resolve(false),5000))]);
  if(!decoded&&image.complete===false)return null;
 }
 const w=Number(image.width||image.videoWidth||texture.getSize?.().width||0),h=Number(image.height||image.videoHeight||texture.getSize?.().height||0);
 if(!w||!h)throw new Error('Не удалось определить размер исходной текстуры.');
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);
 try{return {data:ctx.getImageData(0,0,w,h).data,width:w,height:h,texture};}
 catch(e){throw new Error('Текстура недоступна для чтения (возможно, CORS): '+(e?.message||e));}
}
function sample(pixels,u,v,texture,defaults){
 if(!pixels)return defaults;
 const t=pixels.texture,uu=wrapUv(u*(t?.uScale??1)+(t?.uOffset??0),t?.wrapU),vv=wrapUv(v*(t?.vScale??1)+(t?.vOffset??0),t?.wrapV);
 const x=Math.min(pixels.width-1,Math.max(0,Math.floor(uu*(pixels.width-1))));
 const y=Math.min(pixels.height-1,Math.max(0,Math.floor((1-vv)*(pixels.height-1))));
 const i=(y*pixels.width+x)*4,d=pixels.data;
 return [d[i]/255,d[i+1]/255,d[i+2]/255,d[i+3]/255];
}
function colorOf(material){const c=material?.albedoColor||material?.diffuseColor;return c?[c.r??1,c.g??1,c.b??1]:[1,1,1];}
function materialFor(mesh,subMesh){const mat=mesh.material;if(mat?.subMaterials)return mat.subMaterials[subMesh?.materialIndex??0]||mat.subMaterials[0]||null;return mat;}
function subFor(mesh,indexOffset){return mesh.subMeshes?.find(s=>indexOffset>=s.indexStart&&indexOffset<s.indexStart+s.indexCount)||mesh.subMeshes?.[0]||null;}
function isProtected(mesh,mat){const maps=[mat?.albedoTexture,mat?.diffuseTexture,mat?.metallicTexture,mat?.roughnessTexture,mat?.ambientTexture];const unsupportedUv=maps.some(t=>t&&((t.coordinatesIndex??0)!==0||Math.abs(t.uAng||0)>.0001||Math.abs(t.vAng||0)>.0001||Math.abs(t.wAng||0)>.0001));const advanced=mat?.clearCoat?.isEnabled||mat?.sheen?.isEnabled||mat?.anisotropy?.isEnabled||mat?.iridescence?.isEnabled||mat?.subSurface?.isRefractionEnabled||mat?.reflectionTexture||mat?.refractionTexture;return !!(mesh.skeleton||mesh.morphTargetManager||mesh.isAnInstance||mesh.hasThinInstances||mesh.physicsBody||mesh.physicsImpostor||mesh.animations?.length||mesh.parent?.metadata?.worldForgeOptimization?.kind==='uv-atlas-bake'||mat?.alpha<.999||mat?.transparencyMode||mat?.needDepthPrePass||mat?.emissiveTexture||mat?.bumpTexture||mat?.normalTexture||mat?.opacityTexture||maps.some(t=>t?.hasAlpha)||unsupportedUv||advanced||mat?.emissiveColor&&(mat.emissiveColor.r+mat.emissiveColor.g+mat.emissiveColor.b>.01));}
function uvAt(layout,index){const col=index%layout.columns,row=Math.floor(index/layout.columns),x=col*layout.cell,y=row*layout.cell,m=layout.margin,c=layout.cell;return [[(x+m)/layout.resolution,(y+m)/layout.resolution],[(x+c-m)/layout.resolution,(y+m)/layout.resolution],[(x+m)/layout.resolution,(y+c-m)/layout.resolution]];}
function barycentric(u,v){let a=1-u-v,b=u,c=v;if(a<0||b<0||c<0){a=Math.max(0,a);b=Math.max(0,b);c=Math.max(0,c);const sum=a+b+c||1;a/=sum;b/=sum;c/=sum;}return [a,b,c];}

function triangleBounds(tri){
 const p=tri.positions;
 return {min:[0,1,2].map(k=>Math.min(p[0].asArray()[k],p[1].asArray()[k],p[2].asArray()[k])),max:[0,1,2].map(k=>Math.max(p[0].asArray()[k],p[1].asArray()[k],p[2].asArray()[k]))};
}
function buildOcclusionBVH(triangles){
 const items=triangles.map((tri,index)=>({tri,index,bounds:triangleBounds(tri),center:[0,1,2].map(k=>(tri.positions[0].asArray()[k]+tri.positions[1].asArray()[k]+tri.positions[2].asArray()[k])/3)}));
 const build=list=>{
  const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};for(const item of list)for(let k=0;k<3;k++){bounds.min[k]=Math.min(bounds.min[k],item.bounds.min[k]);bounds.max[k]=Math.max(bounds.max[k],item.bounds.max[k]);}
  if(list.length<=8)return {bounds,items:list,left:null,right:null};
  const ext=bounds.max.map((v,k)=>v-bounds.min[k]),axis=ext.indexOf(Math.max(...ext));
  list.sort((a,b)=>a.center[axis]-b.center[axis]);const mid=list.length>>1;
  return {bounds,items:null,left:build(list.slice(0,mid)),right:build(list.slice(mid))};
 };
 return build(items);
}
function rayBox(origin,dir,bounds,maxT){
 let lo=0,hi=maxT;
 for(let k=0;k<3;k++){
  if(Math.abs(dir[k])<1e-10){if(origin[k]<bounds.min[k]||origin[k]>bounds.max[k])return false;continue;}
  const a=(bounds.min[k]-origin[k])/dir[k],b=(bounds.max[k]-origin[k])/dir[k];
  lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(hi<lo)return false;
 }
 return true;
}
function rayTriangle(origin,dir,tri,maxT){
 const [a,b,c]=tri.positions.map(p=>p.asArray()),sub=(u,v)=>u.map((x,k)=>x-v[k]),cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],dot=(u,v)=>u.reduce((n,x,k)=>n+x*v[k],0);
 const e1=sub(b,a),e2=sub(c,a),h=cross(dir,e2),det=dot(e1,h);if(Math.abs(det)<1e-8)return Infinity;
 const inv=1/det,s=sub(origin,a),u=inv*dot(s,h);if(u<0||u>1)return Infinity;
 const q=cross(s,e1),v=inv*dot(dir,q);if(v<0||u+v>1)return Infinity;
 const t=inv*dot(e2,q);return t>.002&&t<maxT?t:Infinity;
}
function occluded(bvh,origin,dir,maxT,skipIndex){
 const visit=node=>{
  if(!node||!rayBox(origin,dir,node.bounds,maxT))return false;
  if(node.items)return node.items.some(item=>item.index!==skipIndex&&rayTriangle(origin,dir,item.tri,maxT)!==Infinity);
  return visit(node.left)||visit(node.right);
 };
 return visit(bvh);
}
function buildTangentFrame(tri){
 const p=tri.positions.map(v=>v.asArray()),uv=tri.uv,edge1=p[1].map((v,k)=>v-p[0][k]),edge2=p[2].map((v,k)=>v-p[0][k]);
 const du1=uv[1][0]-uv[0][0],dv1=uv[1][1]-uv[0][1],du2=uv[2][0]-uv[0][0],dv2=uv[2][1]-uv[0][1],det=du1*dv2-du2*dv1;
 const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((n,x,k)=>n+x*b[k],0);
 let tangent=Math.abs(det)>1e-10?edge1.map((v,k)=>(v*dv2-edge2[k]*dv1)/det):edge1;
 const n=norm(tri.normals.reduce((a,v)=>a.map((x,k)=>x+v.asArray()[k]),[0,0,0]));
 tangent=norm(tangent.map((v,k)=>v-n[k]*dot(n,tangent)));
 if(!Number.isFinite(tangent[0]))tangent=norm(cross(Math.abs(n[1])<.9?[0,1,0]:[1,0,0],n));
 const bitangent=norm(cross(n,tangent));
 return {tangent,bitangent,normal:n};
}
function bakeTriangleAO(tri,bvh,triangleIndex,maxDistance){
 const frame=buildTangentFrame(tri),vertices=tri.positions.map(p=>{
  const origin=p.asArray().map((v,k)=>v+frame.normal[k]*.003),directions=[];
  for(let j=0;j<12;j++){const z=(j+.5)/12,r=Math.sqrt(Math.max(0,1-z*z)),phi=j*2.399963229728653,local=[r*Math.cos(phi),r*Math.sin(phi),z];directions.push([0,1,2].map(k=>frame.tangent[k]*local[0]+frame.bitangent[k]*local[1]+frame.normal[k]*local[2]));}
  let blocked=0;for(const dir of directions)if(occluded(bvh,origin,dir,maxDistance,triangleIndex))blocked++;
  return clamp(1-blocked/directions.length*.9,.08,1);
 });
 return vertices;
}

function rasterTriangle(ctx,ormCtx,normalCtx,aoCtx,layout,tri,atlasIndex){
 const col=atlasIndex%layout.columns,row=Math.floor(atlasIndex/layout.columns),x0=col*layout.cell,y0=row*layout.cell,cell=layout.cell,m=layout.margin,span=cell-2*m;
 const mat=tri.material,base=colorOf(mat),metal=clamp(mat?.metallic??0),rough=clamp(mat?.roughness??.85);
 const tex=tri.albedo,metalTex=tri.metallic,roughTex=tri.roughness,aoTex=tri.ao;
 const image=ctx.createImageData(cell,cell),orm=ormCtx.createImageData(cell,cell),normalImage=normalCtx.createImageData(cell,cell),aoImage=aoCtx.createImageData(cell,cell),frame=buildTangentFrame(tri);
 for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
  const u=clamp((x-m+.5)/span),v=clamp((y-m+.5)/span),w=barycentric(u,v),uv=[0,1].map(axis=>tri.uv.reduce((n,p,i)=>n+p[axis]*w[i],0));
  const vc=[0,1,2].map(ch=>tri.colors?tri.colors.reduce((n,p,i)=>n+p[ch]*w[i],0):1);
  const a=sample(tex,uv[0],uv[1],tex?.texture,[1,1,1,1]),mr=sample(metalTex,uv[0],uv[1],metalTex?.texture,[metal,metal,metal,1]),rr=sample(roughTex,uv[0],uv[1],roughTex?.texture,[rough,rough,rough,1]),ao=sample(aoTex,uv[0],uv[1],aoTex?.texture,[1,1,1,1]);
  const bakedAO=clamp(tri.aoVertex?tri.aoVertex.reduce((n,value,index)=>n+value*w[index],0):1),normal=tri.normals.reduce((n,value,index)=>n.map((v,k)=>v+value.asArray()[k]*w[index]),[0,0,0]),normalLength=Math.hypot(...normal)||1,nn=normal.map(v=>v/normalLength),tangentNormal=[nn.reduce((n,v,k)=>n+v*frame.tangent[k],0),nn.reduce((n,v,k)=>n+v*frame.bitangent[k],0),nn.reduce((n,v,k)=>n+v*frame.normal[k],0)],ni=(y*cell+x)*4;normalImage.data[ni]=Math.round(clamp(tangentNormal[0]*.5+.5)*255);normalImage.data[ni+1]=Math.round(clamp(tangentNormal[1]*.5+.5)*255);normalImage.data[ni+2]=Math.round(clamp(tangentNormal[2]*.5+.5)*255);normalImage.data[ni+3]=255;aoImage.data[ni]=aoImage.data[ni+1]=aoImage.data[ni+2]=Math.round(bakedAO*255);aoImage.data[ni+3]=255;const i=(y*cell+x)*4;image.data[i]=Math.round(clamp(a[0]*base[0]*vc[0])*255);image.data[i+1]=Math.round(clamp(a[1]*base[1]*vc[1])*255);image.data[i+2]=Math.round(clamp(a[2]*base[2]*vc[2])*255);image.data[i+3]=255;
  orm.data[i]=Math.round(clamp(ao[0]*bakedAO)*255);orm.data[i+1]=Math.round(clamp(roughTex?rr[1]:rough)*255);orm.data[i+2]=Math.round(clamp(metalTex?mr[2]:metal)*255);orm.data[i+3]=255;
 }
 ctx.putImageData(image,x0,y0);ormCtx.putImageData(orm,x0,y0);normalCtx.putImageData(normalImage,x0,y0);aoCtx.putImageData(aoImage,x0,y0);
}
async function readMaterialTextures(material,cache){
 const get=async t=>{if(!t)return null;if(!cache.has(t))cache.set(t,await pixelsFromTexture(t));return cache.get(t);};
 return {albedo:await get(material?.albedoTexture||material?.diffuseTexture),metallic:await get(material?.metallicTexture),roughness:await get(material?.roughnessTexture),ao:await get(material?.ambientTexture)};
}
function vectorAt(B,data,index){return new B.Vector3(data[index*3],data[index*3+1],data[index*3+2]);}
export function resolveBakeTriangleIndices(mesh,positions,uvs){
 const indexed=mesh?.getIndices?.();
 if(indexed?.length&&indexed.length%3===0)return indexed;
 const vertexCount=(positions?.length||0)/3;
 if(!Number.isInteger(vertexCount)||vertexCount<3||vertexCount%3!==0||uvs?.length!==vertexCount*2)return null;
 return Array.from({length:vertexCount},(_,index)=>index);
}
export async function bakeStaticMeshesToAtlas(B,scene,meshes,{resolution=2048,name='WorldForge UV Bake'}={}){
 if(!B?.Mesh||!B?.VertexData||!B?.PBRMaterial||!B?.DynamicTexture)throw new Error('Babylon.js UV bake dependencies are unavailable.');
 const candidates=(meshes||[]).filter(m=>m&&!m.isDisposed?.()&&m.isVisible!==false&&m.getTotalVertices?.()>0);
 if(!candidates.length)throw new Error('Нет видимой геометрии для запекания.');
 const cache=new Map(),triangles=[],sources=[],skipped=[];
 for(const mesh of candidates){
  const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),normals=mesh.getVerticesData(B.VertexBuffer.NormalKind),uvs=mesh.getVerticesData(B.VertexBuffer.UVKind),colors=mesh.getVerticesData(B.VertexBuffer.ColorKind),indices=resolveBakeTriangleIndices(mesh,positions,uvs);
  if(!indices||!positions||!uvs){skipped.push({name:mesh.name,reason:'Нет индексов, последовательных треугольников или UV0'});continue;}
  mesh.computeWorldMatrix(true);const world=mesh.getWorldMatrix();
  let accepted=0;const triangleStart=triangles.length;
  for(let offset=0;offset<indices.length;offset+=3){
   const sub=subFor(mesh,offset),mat=materialFor(mesh,sub);
   if(!mat||isProtected(mesh,mat)){skipped.push({name:mesh.name,reason:'Прозрачность, свечение, normal map, анимация, физика или защищённый материал'});triangles.length=triangleStart;accepted=-1;break;}
   const tex=await readMaterialTextures(mat,cache),ids=[indices[offset],indices[offset+1],indices[offset+2]];
   const pos=ids.map(id=>B.Vector3.TransformCoordinates(vectorAt(B,positions,id),world));
   let normalMatrix=world;try{normalMatrix=world.clone();normalMatrix.invert();normalMatrix.transpose();}catch{}const nor=ids.map(id=>normals?B.Vector3.TransformNormal(vectorAt(B,normals,id),normalMatrix).normalize():null);
   if(!normals){const face=B.Vector3.Cross(pos[1].subtract(pos[0]),pos[2].subtract(pos[0])).normalize();nor.fill(face);}
   const uv=ids.map(id=>[uvs[id*2],uvs[id*2+1]]);
   const vc=ids.map(id=>colors?[colors[id*4],colors[id*4+1],colors[id*4+2]]:[1,1,1]);
   triangles.push({mesh,material:mat,positions:pos,normals:nor,uv,colors:vc,...tex});
   accepted++;
  }
  if(accepted>0)sources.push(mesh);
 }
 if(!triangles.length)throw new Error('Не найдено безопасных треугольников с UV0. '+skipped.map(x=>x.name+': '+x.reason).join('; '));
 const layout=buildTriangleAtlasLayout(triangles.length,resolution),albedoCanvas=document.createElement('canvas'),ormCanvas=document.createElement('canvas'),normalCanvas=document.createElement('canvas'),aoCanvas=document.createElement('canvas');
 for(const canvas of [albedoCanvas,ormCanvas,normalCanvas,aoCanvas]){canvas.width=layout.resolution;canvas.height=layout.resolution;}
 const ac=albedoCanvas.getContext('2d'),oc=ormCanvas.getContext('2d'),nc=normalCanvas.getContext('2d'),aoc=aoCanvas.getContext('2d');
 const bvh=buildOcclusionBVH(triangles),bounds=bvh.bounds,aoDistance=Math.max(.02,Math.hypot(...bounds.max.map((v,k)=>v-bounds.min[k]))*.22);
 for(let i=0;i<triangles.length;i++){triangles[i].aoVertex=bakeTriangleAO(triangles[i],bvh,i,aoDistance);rasterTriangle(ac,oc,nc,aoc,layout,triangles[i],i);}
 const baked=new B.Mesh(name,scene),outPos=[],outNorm=[],outUv=[],outIndices=[];
 for(let i=0;i<triangles.length;i++){const tri=triangles[i],tile=uvAt(layout,i),base=i*3;for(let k=0;k<3;k++){const p=tri.positions[k],n=tri.normals[k];outPos.push(p.x,p.y,p.z);outNorm.push(n.x,n.y,n.z);outUv.push(tile[k][0],tile[k][1]);outIndices.push(base+k);}}
 baked.setVerticesData(B.VertexBuffer.PositionKind,outPos,false,3);baked.setVerticesData(B.VertexBuffer.NormalKind,outNorm,false,3);baked.setVerticesData(B.VertexBuffer.UVKind,outUv,false,2);baked.setIndices(outIndices);
 const albedoTexture=new B.DynamicTexture(name+' · BaseColor',albedoCanvas,scene,true,B.Texture.TRILINEAR_SAMPLINGMODE);albedoTexture.wrapU=albedoTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;
 const ormTexture=new B.DynamicTexture(name+' · ORM',ormCanvas,scene,true,B.Texture.TRILINEAR_SAMPLINGMODE);ormTexture.wrapU=ormTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;ormTexture.gammaSpace=false;
 const normalTexture=new B.DynamicTexture(name+' · Tangent Normal',normalCanvas,scene,true,B.Texture.TRILINEAR_SAMPLINGMODE);normalTexture.wrapU=normalTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;normalTexture.gammaSpace=false;
 const aoTexture=new B.DynamicTexture(name+' · Ambient Occlusion',aoCanvas,scene,true,B.Texture.TRILINEAR_SAMPLINGMODE);aoTexture.wrapU=aoTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;aoTexture.gammaSpace=false;
 const pbr=new B.PBRMaterial(name+' · Baked PBR',scene);pbr.albedoColor=B.Color3.White();pbr.albedoTexture=albedoTexture;pbr.metallic=1;pbr.roughness=1;pbr.metallicTexture=ormTexture;pbr.useRoughnessFromMetallicTextureGreen=true;pbr.useMetallnessFromMetallicTextureBlue=true;pbr.ambientTexture=aoTexture;pbr.useAmbientInGrayScale=true;pbr.bumpTexture=normalTexture;pbr.backFaceCulling=triangles[0].material?.backFaceCulling??true;
 baked.material=pbr;baked.isPickable=true;baked.receiveShadows=sources.some(m=>m.receiveShadows);baked.checkCollisions=sources.some(m=>m.checkCollisions);baked.metadata={...(baked.metadata||{}),worldForgeOptimization:{kind:'uv-atlas-bake',reversible:true,sourceCount:sources.length,triangleCount:triangles.length,resolution:layout.resolution,maps:['baseColor','normal','AO','ORM'],normalMap:'tangent-space',aoMap:'ray-cast'}};
 const sourceStates=sources.map(mesh=>({mesh,enabled:typeof mesh._isEnabled==='boolean'?mesh._isEnabled:(mesh.isEnabled?.()??true),isVisible:mesh.isVisible!==false,visibility:Number.isFinite(mesh.visibility)?mesh.visibility:1}));
 const result={baked,sources,sourceStates,albedoTexture,ormTexture,normalTexture,aoTexture,material:pbr,triangles:triangles.length,resolution:layout.resolution,layout,skipped,estimatedTexelsPerTriangle:Math.floor(layout.cell*layout.cell/2)};
 return result;
}
export function commitBakedReplacement(result){for(const source of result.sources){source.setEnabled(false);source.isVisible=false;}result.baked.setEnabled(true);result.baked.isVisible=true;return result;}
export function restoreBakedReplacement(result){if(!result)return {restored:0};if(result.baked&&!result.baked.isDisposed?.())result.baked.dispose(false,false);for(const resource of [result.albedoTexture,result.ormTexture,result.normalTexture,result.aoTexture,result.material])if(resource&&!resource.isDisposed?.())resource.dispose();let restored=0;const states=result.sourceStates||[];for(let i=0;i<(result.sources||[]).length;i++){const source=result.sources[i];if(source&&!source.isDisposed?.()){const state=states.find(x=>x.mesh===source);source.setEnabled(state?state.enabled:true);source.isVisible=state?state.isVisible:true;if(state&&Number.isFinite(state.visibility))source.visibility=state.visibility;source.computeWorldMatrix?.(true);restored++;}}return {restored};}
