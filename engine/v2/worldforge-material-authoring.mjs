// Shared procedural material creation and UV painting for the WorldForge modeler and cartographer.
const finite=Number.isFinite;
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

export const WORLDFORGE_MATERIAL_PRESETS=Object.freeze({
  forest:{label:'Лесная поляна',baseColor:'#40552d',roughness:.94,metallic:0,pattern:'forest-clearing',normalStrength:.45},
  grass:{label:'Трава',baseColor:'#405b2d',roughness:.96,metallic:0,pattern:'grass',normalStrength:.35},
  gravel:{label:'Щебень',baseColor:'#746d5c',roughness:.92,metallic:0,pattern:'gravel',normalStrength:1.25},
  wornTrail:{label:'Старая грунтовая тропа',baseColor:'#6b5439',roughness:.96,metallic:0,pattern:'trail',normalStrength:.9},
  stone:{label:'Камень',baseColor:'#747a79',roughness:.88,metallic:0,pattern:'stone',normalStrength:1.1},
  concrete:{label:'Состаренный бетон',baseColor:'#777b79',roughness:.91,metallic:0,pattern:'concrete',normalStrength:.65},
  asphalt:{label:'Старый асфальт',baseColor:'#3a4043',roughness:.88,metallic:0,pattern:'asphalt',normalStrength:.55},
  wetCobblestone:{label:'Мокрая брусчатка',baseColor:'#354451',roughness:.2,metallic:.08,pattern:'wet-cobblestone',normalStrength:.85},
  velvet:{label:'Бархат',baseColor:'#633b55',roughness:.78,metallic:0,pattern:'velvet',normalStrength:.12},
  obsidian:{label:'Обсидиан',baseColor:'#171d2c',roughness:.16,metallic:.22,pattern:'obsidian',normalStrength:.7},
  custom:{label:'Собственный материал',baseColor:'#8a806f',roughness:.72,metallic:0,pattern:'custom',normalStrength:.7}
});

function seededRandom(seed){let state=(Number(seed)||1)>>>0;return()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function parseHex(value){const match=/^#?([0-9a-f]{6})$/i.exec(String(value||''));if(!match)throw new TypeError('Base color must be a six-digit hex value.');const n=parseInt(match[1],16);return[(n>>16)&255,(n>>8)&255,n&255];}
function rgba(rgb,delta=0,alpha=1){return 'rgba('+rgb.map(v=>Math.round(clamp(v+delta,0,255))).join(',')+','+clamp(alpha,0,1)+')';}
function gradient(ctx,x0,y0,x1,y1,stops){const g=ctx.createLinearGradient(x0,y0,x1,y1);for(const [at,color] of stops)g.addColorStop(at,color);return g;}
function drawSpeckles(ctx,random,width,height,base,count,{min=1,max=4,delta=28,alpha=.7}={}){for(let i=0;i<count;i++){const x=random()*width,y=random()*height,rx=min+random()*(max-min),ry=rx*(.35+random()*.8);ctx.fillStyle=rgba(base,(random()-.52)*delta*2,alpha*(.35+random()*.65));ctx.beginPath();ctx.ellipse(x,y,rx,ry,random()*Math.PI,0,Math.PI*2);ctx.fill();}}
function drawPolygon(ctx,points,fill,stroke=null){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}

function drawPattern(ctx,{pattern,base,width,height,random,detail=1}){
 ctx.fillStyle=rgba(base);ctx.fillRect(0,0,width,height);
 if(pattern==='forest-clearing'){
  const count=Math.round(width*height/38*detail);
  for(let i=0;i<count;i++){const x=random()*width,y=random()*height,len=3+random()*12*detail;ctx.strokeStyle=rgba(base,(random()-.45)*105,.65+random()*.3);ctx.lineWidth=.45+random()*1.1;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+(random()-.5)*5,y-len*.55,x+(random()-.5)*9,y-len);ctx.stroke();}
  const soil=[105,83,57],leaf=[91,75,48];
  for(let i=0;i<Math.round(width*height/5200*detail);i++){const x=random()*width,y=random()*height,rx=5+random()*24*detail,ry=3+random()*12*detail;ctx.fillStyle=rgba(random()>.55?soil:leaf,(random()-.5)*28,.48+random()*.25);ctx.beginPath();ctx.ellipse(x,y,rx,ry,random()*Math.PI,0,Math.PI*2);ctx.fill();}
  drawSpeckles(ctx,random,width,height,soil,Math.round(width*height/110*detail),{min:.6,max:3.8*detail,delta:45,alpha:.65});
  drawSpeckles(ctx,random,width,height,[78,91,53],Math.round(width*height/260*detail),{min:.6,max:2.4*detail,delta:34,alpha:.6});
 }else if(pattern==='grass'){
  const count=Math.round(width*height/34*detail);
  for(let i=0;i<count;i++){const x=random()*width,y=random()*height,len=3+random()*13*detail;ctx.strokeStyle=rgba(base,(random()-.45)*105,.65+random()*.3);ctx.lineWidth=.45+random()*1.15;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+(random()-.5)*5,y-len*.55,x+(random()-.5)*9,y-len);ctx.stroke();}
  drawSpeckles(ctx,random,width,height,base,Math.round(count*.08),{min:1,max:3,delta:45,alpha:.5});
 }else if(pattern==='gravel'){
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/38*detail),{min:1,max:7*detail,delta:78,alpha:.95});
  for(let i=0;i<Math.round(width*height/9500*detail);i++){const x=random()*width,y=random()*height,r=2+random()*8;ctx.strokeStyle=rgba(base,35,.7);ctx.lineWidth=.7;ctx.beginPath();ctx.arc(x-r*.2,y-r*.2,r,Math.PI*1.1,Math.PI*1.85);ctx.stroke();}
 }else if(pattern==='trail'){
  const y=height*(.43+random()*.14),w=height*(.22+random()*.12);
  ctx.lineCap='round';ctx.strokeStyle=rgba(base,-35,.95);ctx.lineWidth=w*1.22;ctx.beginPath();ctx.moveTo(-8,y+height*.04);ctx.bezierCurveTo(width*.28,y-height*.11,width*.62,y+height*.13,width+8,y-height*.03);ctx.stroke();
  ctx.strokeStyle=rgba(base,12,.95);ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(-8,y+height*.04);ctx.bezierCurveTo(width*.28,y-height*.11,width*.62,y+height*.13,width+8,y-height*.03);ctx.stroke();
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/75*detail),{min:1,max:4*detail,delta:68,alpha:.7});
  for(let i=0;i<Math.round(width*height/1800*detail);i++){const x=random()*width,y0=random()*height;ctx.strokeStyle=rgba(base,-55,.5);ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(x,y0);ctx.lineTo(x+3+random()*9,y0-1-random()*3);ctx.stroke();}
 }else if(pattern==='stone'){
  const cell=Math.max(16,Math.round(46/detail));
  for(let y=-cell;y<height+cell;y+=cell)for(let x=-cell;x<width+cell;x+=cell){const ox=(random()-.5)*cell*.35,oy=(random()-.5)*cell*.35,w=cell*(.75+random()*.35),h=cell*(.7+random()*.4),shade=(random()-.5)*66;ctx.fillStyle=rgba(base,shade,.98);ctx.strokeStyle=rgba(base,-48,.85);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+ox,y+oy);ctx.lineTo(x+w*.75,y+oy+(random()-.5)*5);ctx.lineTo(x+w,y+h*.42);ctx.lineTo(x+w*.72,y+h);ctx.lineTo(x+ox+2,y+h*.83);ctx.closePath();ctx.fill();ctx.stroke();}
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/1800*detail),{min:.5,max:2.5,delta:55,alpha:.45});
 }else if(pattern==='concrete'){
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/24*detail),{min:.5,max:2.5*detail,delta:52,alpha:.55});
  for(let i=0;i<Math.round(8*detail);i++){let x=random()*width,y=random()*height;ctx.strokeStyle=rgba(base,-65,.55);ctx.lineWidth=.7+random()*.6;ctx.beginPath();ctx.moveTo(x,y);for(let k=0;k<4;k++){x+=(random()-.5)*26;y+=(random()-.5)*26;ctx.lineTo(x,y);}ctx.stroke();}
 }else if(pattern==='asphalt'){
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/28*detail),{min:.45,max:2.8*detail,delta:58,alpha:.72});
  for(let i=0;i<Math.round(5*detail);i++){let x=random()*width,y=random()*height;ctx.strokeStyle=rgba(base,-65,.42);ctx.lineWidth=.55+random()*.8;ctx.beginPath();ctx.moveTo(x,y);for(let k=0;k<5;k++){x+=(random()-.5)*18;y+=(random()-.5)*18;ctx.lineTo(x,y);}ctx.stroke();}
  for(let i=0;i<Math.round(width*height/24000*detail);i++){const x=random()*width,y=random()*height;ctx.strokeStyle='rgba(185,190,185,.12)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+8+random()*18,y-1-random()*2);ctx.stroke();}
 }else if(pattern==='wet-cobblestone'){
  const cell=Math.max(24,Math.round(68/detail));
  for(let y=-cell;y<height+cell;y+=cell)for(let x=-cell;x<width+cell;x+=cell){const ox=(random()-.5)*9,oy=(random()-.5)*7,w=cell*(.8+random()*.2),h=cell*(.68+random()*.22),c=rgba(base,(random()-.45)*34,1);const g=gradient(ctx,x,y,x+w,y+h,[[0,rgba(base,30,1)],[.45,c],[1,rgba(base,-24,1)]]);ctx.fillStyle=g;ctx.strokeStyle=rgba(base,-68,1);ctx.lineWidth=3;ctx.beginPath();ctx.roundRect?.(x+ox,y+oy,w,h,6);if(!ctx.roundRect){ctx.rect(x+ox,y+oy,w,h);}ctx.fill();ctx.stroke();ctx.strokeStyle='rgba(190,210,220,.2)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+ox+5,y+oy+4);ctx.lineTo(x+ox+w*.7,y+oy+3);ctx.stroke();}
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/1300*detail),{min:.5,max:2,delta:30,alpha:.35});
 }else if(pattern==='velvet'){
  ctx.fillStyle=gradient(ctx,0,0,width,height,[[0,rgba(base,32,1)],[.45,rgba(base,-12,1)],[1,rgba(base,25,1)]]);ctx.fillRect(0,0,width,height);
  for(let i=0;i<Math.round(width*height/70*detail);i++){const x=random()*width,y=random()*height;ctx.strokeStyle=rgba(base,(random()-.5)*22,.16);ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*12,y-random()*8);ctx.stroke();}
 }else if(pattern==='obsidian'){
  const count=Math.round(110*detail);for(let i=0;i<count;i++){const x=random()*width,y=random()*height,r=12+random()*45*detail,a=random()*Math.PI*2;const pts=[[x,y],[x+Math.cos(a)*r,y+Math.sin(a)*r],[x+Math.cos(a+1.9)*r*.8,y+Math.sin(a+1.9)*r*.8],[x+Math.cos(a+3.8)*r*.65,y+Math.sin(a+3.8)*r*.65]];drawPolygon(ctx,pts,rgba(base,20+random()*40,.28+random()*.38),rgba(base,70,.2));}
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/1900*detail),{min:.5,max:2,delta:75,alpha:.6});
 }else{
  drawSpeckles(ctx,random,width,height,base,Math.round(width*height/30*detail),{min:.5,max:3*detail,delta:60,alpha:.6});
 }
}

function blendSeamEdges(ctx,width,height,band=24){
 if(typeof ctx.getImageData!=='function'||typeof ctx.putImageData!=='function')return false;
 const image=ctx.getImageData(0,0,width,height),data=image.data,b=Math.max(1,Math.min(Math.floor(band),Math.floor(Math.min(width,height)/4)));
 const blend=(a,bv,t)=>Math.round(a*(1-t)+bv*t);
 for(let y=0;y<height;y++)for(let i=0;i<b;i++){
  const li=(y*width+i)*4,ri=(y*width+(width-1-i))*4,t=i/Math.max(1,b-1);
  for(let c=0;c<4;c++){const mid=(data[li+c]+data[ri+c])*.5;data[li+c]=blend(mid,data[li+c],t);data[ri+c]=blend(mid,data[ri+c],t);}
 }
 for(let x=0;x<width;x++)for(let i=0;i<b;i++){
  const ti=(i*width+x)*4,bi=((height-1-i)*width+x)*4,t=i/Math.max(1,b-1);
  for(let c=0;c<4;c++){const mid=(data[ti+c]+data[bi+c])*.5;data[ti+c]=blend(mid,data[ti+c],t);data[bi+c]=blend(mid,data[bi+c],t);}
 }
 ctx.putImageData(image,0,0);return true;
}

export function createProceduralMaterial(B,scene,{preset='custom',name='',baseColor=null,roughness=null,metallic=null,normalStrength=null,ambientOcclusion=1,width=512,height=512,seed=17,detail=1,seamless=true}={}){
 const spec=WORLDFORGE_MATERIAL_PRESETS[preset];
 if(!spec)throw new RangeError('Unknown WorldForge material preset: '+preset);
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<128||height<128||width>2048||height>2048)throw new RangeError('Material texture size must be an integer from 128 to 2048 pixels.');
 if(!finite(detail)||detail<.1||detail>3)throw new RangeError('Material detail must be between 0.1 and 3.');
 const normalAmount=normalStrength??spec.normalStrength??.7;if(!finite(normalAmount)||normalAmount<0||normalAmount>3)throw new RangeError('Normal strength must be between 0 and 3.');if(!finite(ambientOcclusion)||ambientOcclusion<0||ambientOcclusion>1)throw new RangeError('Ambient occlusion must be between 0 and 1.');
 const color=baseColor||spec.baseColor,rgb=parseHex(color),textureName=(name||spec.label)+' · Albedo';
 const texture=new B.DynamicTexture(textureName,{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE);
 texture.wrapU=B.Texture.WRAP_ADDRESSMODE;texture.wrapV=B.Texture.WRAP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;
 const ctx=texture.getContext();if(!ctx)throw new Error('2D texture drawing context is unavailable.');
 drawPattern(ctx,{pattern:spec.pattern,base:rgb,width,height,random:seededRandom(seed),detail});
 if(seamless)blendSeamEdges(ctx,width,height);
 texture.update(false);
 const normalTexture=createProceduralNormalTexture(B,scene,texture,{strength:normalAmount,name:(name||spec.label)+' · Normal'});
 const material=new B.PBRMaterial(name||'WorldForge · '+spec.label,scene);
 material.albedoTexture=texture;material.albedoColor=new B.Color3(1,1,1);material.bumpTexture=normalTexture;material.bumpTexture.level=1;
 material.roughness=clamp(roughness??spec.roughness,0,1);material.metallic=clamp(metallic??spec.metallic,0,1);const ormTexture=createProceduralOrmTexture(B,scene,{width,height,ambientOcclusion,roughness:material.roughness,metallic:material.metallic,name:(name||spec.label)+' · ORM'});configureOrmMaterial(material,ormTexture);
 material.useAlphaFromAlbedoTexture=false;
 material.metadata={...(material.metadata||{}),worldForgeMaterial:{preset,baseColor:color,ambientOcclusion,roughness:material.roughness,metallic:material.metallic,width,height,seed,detail,seamless,normalStrength:normalAmount,authoringVersion:2}};
 return {material,texture,normalTexture,ormTexture,metadata:material.metadata.worldForgeMaterial};
}

export function createProceduralOrmTexture(B,scene,{width=512,height=512,ambientOcclusion=1,roughness=.8,metallic=0,name='WorldForge · ORM'}={}) {
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||![ambientOcclusion,roughness,metallic].every(finite)||[ambientOcclusion,roughness,metallic].some(value=>value<0||value>1))throw new TypeError('Invalid ORM channel settings.');
 const texture=new B.DynamicTexture(name,{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE),ctx=texture.getContext(),image=ctx.createImageData(width,height),pixels=image.data;
 const ao=Math.round(ambientOcclusion*255),rough=Math.round(roughness*255),metal=Math.round(metallic*255);
 for(let i=0;i<pixels.length;i+=4){pixels[i]=ao;pixels[i+1]=rough;pixels[i+2]=metal;pixels[i+3]=255;}
 ctx.putImageData(image,0,0);texture.wrapU=B.Texture.WRAP_ADDRESSMODE;texture.wrapV=B.Texture.WRAP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;texture.update(false);
 return texture;
}
function configureOrmMaterial(material,texture) {
 material.metallicTexture=texture;material.useAmbientOcclusionFromMetallicTextureRed=true;material.useRoughnessFromMetallicTextureGreen=true;material.useMetallnessFromMetallicTextureBlue=true;return material;
}

export function createProceduralNormalTexture(B,scene,albedoTexture,{strength=.7,name='WorldForge · Normal'}={}){
 if(!albedoTexture||!finite(strength)||strength<0||strength>3)throw new TypeError('Invalid normal-map source or strength.');
 const source=albedoTexture.getContext(),size=albedoTexture.getSize(),width=size.width,height=size.height,image=source.getImageData(0,0,width,height),pixels=image.data;
 const luminance=(x,y)=>{x=(x+width)%width;y=(y+height)%height;const i=(y*width+x)*4;return (pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722)/255;};
 const normalTexture=new B.DynamicTexture(name,{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE),ctx=normalTexture.getContext(),normalImage=ctx.getImageData(0,0,width,height),out=normalImage.data;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4,nx=(luminance(x-1,y)-luminance(x+1,y))*strength,ny=(luminance(x,y+1)-luminance(x,y-1))*strength,nz=1,len=Math.hypot(nx,ny,nz)||1;out[i]=Math.round((nx/len*.5+.5)*255);out[i+1]=Math.round((ny/len*.5+.5)*255);out[i+2]=Math.round((nz/len*.5+.5)*255);out[i+3]=255;}
 ctx.putImageData(normalImage,0,0);normalTexture.wrapU=B.Texture.WRAP_ADDRESSMODE;normalTexture.wrapV=B.Texture.WRAP_ADDRESSMODE;normalTexture.anisotropicFilteringLevel=4;normalTexture.update(false);return normalTexture;
}

export function ensureMeshUVs(B,mesh){
 if(!mesh||mesh.isDisposed?.()||!mesh.isVerticesDataPresent?.(B.VertexBuffer.PositionKind))throw new TypeError('UV generation requires a live mesh with positions.');
 const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind),vertexCount=positions.length/3;
 const uvKind=B.VertexBuffer.UVKind||'uv';
 if(mesh.isVerticesDataPresent?.(uvKind)){const existing=mesh.getVerticesData(uvKind);if(existing?.length===vertexCount*2)return {generated:false,vertexCount};}
 if(!vertexCount||positions.length%3)throw new TypeError('Mesh position buffer is malformed.');
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<positions.length;i+=3)for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],positions[i+axis]);max[axis]=Math.max(max[axis],positions[i+axis]);}
 const sizes=max.map((v,i)=>v-min[i]),drop=sizes.indexOf(Math.min(...sizes)),axes=[0,1,2].filter(v=>v!==drop),uvs=[];
 for(let i=0;i<positions.length;i+=3)for(const axis of axes){const size=sizes[axis];uvs.push(size>1e-8?(positions[i+axis]-min[axis])/size:.5);}
 mesh.setVerticesData(uvKind,uvs,true,2);
 return {generated:true,vertexCount,projectionAxes:axes};
}

export function applyMaterialToMeshes(B,meshes,material){
 if(!Array.isArray(meshes)||!meshes.length||!material)throw new TypeError('Applying a material requires target meshes and a material.');
 let applied=0,generatedUVs=0;
 for(const mesh of meshes){if(!mesh||mesh.isDisposed?.()||!mesh.getTotalVertices?.())continue;const uv=ensureMeshUVs(B,mesh);if(uv.generated)generatedUVs++;mesh.material=material;mesh.metadata={...(mesh.metadata||{}),worldForgeMaterialId:material.metadata?.worldForgeMaterial?.preset||material.name};applied++;}
 return {applied,generatedUVs};
}

export function getPickUV(pick){
 const uv=pick?.getTextureCoordinates?.();
 if(!uv||!finite(uv.x)||!finite(uv.y))return null;
 return {x:uv.x,y:uv.y};
}

export function paintTextureAtUV(texture,uv,{color='#ffffff',radius=12,opacity=.85,softness=.7,erase=false}={}){
 if(!texture||!uv||![uv.x,uv.y,radius,opacity,softness].every(finite)||radius<=0||opacity<0||opacity>1||softness<0||softness>1)throw new TypeError('Invalid material paint input.');
 const size=texture.getSize(),width=size.width,height=size.height,ctx=texture.getContext();
 if(!ctx)throw new Error('Material texture has no drawing context.');
 const x=clamp(uv.x,0,1)*width,y=(1-clamp(uv.y,0,1))*height,r=Math.min(radius,Math.max(width,height)/2),rgb=parseHex(color);
 const edge=rgba(rgb,0,0),solid=rgba(rgb,0,1),offsetsX=[0],offsetsY=[0];
 if(x<r)offsetsX.push(width);if(x>width-r)offsetsX.push(-width);if(y<r)offsetsY.push(height);if(y>height-r)offsetsY.push(-height);
 ctx.save();ctx.globalCompositeOperation=erase?'destination-out':'source-over';ctx.globalAlpha=opacity;
 for(const ox of offsetsX)for(const oy of offsetsY){const px=x+ox,py=y+oy,g=ctx.createRadialGradient(px,py,r*(1-softness),px,py,r);g.addColorStop(0,solid);g.addColorStop(1,edge);ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,r,0,Math.PI*2);ctx.fill();}
 ctx.restore();texture.update(false);
 return {x,y,radius:r,opacity,erase};
}

export function paintPbrChannelAtUV(texture,uv,{channel='roughness',value=.5,radius=12,opacity=.85,softness=.7}={}) {
 const channelIndex={ao:0,roughness:1,metallic:2}[channel];
 if(!texture||!uv||channelIndex===undefined||![uv.x,uv.y,value,radius,opacity,softness].every(finite)||value<0||value>1||radius<=0||opacity<0||opacity>1||softness<0||softness>1)throw new TypeError('Invalid PBR channel paint input.');
 const size=texture.getSize(),width=size.width,height=size.height,ctx=texture.getContext(),image=ctx.getImageData(0,0,width,height),pixels=image.data,x=clamp(uv.x,0,1)*width,y=(1-clamp(uv.y,0,1))*height,r=Math.min(radius,Math.max(width,height)/2),target=Math.round(value*255),x0=Math.floor(x-r),x1=Math.ceil(x+r),y0=Math.floor(y-r),y1=Math.ceil(y+r);
 for(let py=y0;py<=y1;py++)for(let px=x0;px<=x1;px++){
  const dx=Math.min(Math.abs(px-x),width-Math.abs(px-x)),dy=Math.min(Math.abs(py-y),height-Math.abs(py-y)),distance=Math.hypot(dx,dy);if(distance>r)continue;
  const t=1-distance/r,softT=softness>0?clamp(t/softness,0,1):1,falloff=softness===0?1:softT*softT*(3-2*softT),amount=clamp(opacity*falloff,0,1),index=(((py%height)+height)%height*width+((px%width)+width)%width)*4+channelIndex;
  pixels[index]=Math.round(pixels[index]*(1-amount)+target*amount);
 }
 ctx.putImageData(image,0,0);texture.update(false);return {channel,value,radius:r,opacity};
}

export function paintMaterialMaskAtUV(layerStack,uv,{hide=true,radius=12,opacity=.85,softness=.7}={}){
 const layer=layerStack?.getActiveLayer?.(),mask=layerStack?.getActiveMaskTexture?.();if(!layer||!mask)throw new TypeError('Select a paint layer before editing its mask.');
 const result=paintTextureAtUV(mask,uv,{color:'#ffffff',radius,opacity,softness,erase:!!hide});layerStack.compose();return result;
}

export function captureTexturePixels(texture){const size=texture.getSize(),ctx=texture.getContext();if(!ctx?.getImageData)throw new Error('Texture pixel snapshots are unavailable.');return {width:size.width,height:size.height,imageData:ctx.getImageData(0,0,size.width,size.height)};}
export function restoreTexturePixels(texture,snapshot){if(!texture||!snapshot?.imageData)throw new TypeError('Invalid texture snapshot.');const ctx=texture.getContext();ctx.putImageData(snapshot.imageData,0,0);texture.update(false);}
export function exportTextureDataUrl(texture){const canvas=texture?.getContext?.()?.canvas;if(!canvas?.toDataURL)throw new Error('Texture canvas cannot be exported.');return canvas.toDataURL('image/png');}


// Shared IndexedDB material library: both WorldForge tools use the same database.
export const WORLD_FORGE_MATERIAL_LIBRARY_DB='worldforge-shared-material-library';
const WORLD_FORGE_MATERIAL_LIBRARY_STORE='materials';
function openMaterialLibrary(indexedDBImpl=globalThis.indexedDB){
 if(!indexedDBImpl)return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
 return new Promise((resolve,reject)=>{
  const request=indexedDBImpl.open(WORLD_FORGE_MATERIAL_LIBRARY_DB,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(WORLD_FORGE_MATERIAL_LIBRARY_STORE))db.createObjectStore(WORLD_FORGE_MATERIAL_LIBRARY_STORE,{keyPath:'id'});};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Cannot open WorldForge material library.'));
 });
}
function runMaterialLibraryRequest(db,mode,operation){
 return new Promise((resolve,reject)=>{
  const transaction=db.transaction(WORLD_FORGE_MATERIAL_LIBRARY_STORE,mode),store=transaction.objectStore(WORLD_FORGE_MATERIAL_LIBRARY_STORE),request=operation(store);
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('WorldForge material library request failed.'));
  transaction.onabort=()=>reject(transaction.error||new Error('WorldForge material library transaction aborted.'));
 });
}
export async function saveWorldForgeMaterial({id=null,name,metadata={},textureDataUrl,ormTextureDataUrl=null,layers=[]},{indexedDBImpl=globalThis.indexedDB}={}){
 if(!String(name||'').trim()||typeof textureDataUrl!=='string'||!textureDataUrl.startsWith('data:image/'))throw new TypeError('A material name and image data URL are required.');
 if(ormTextureDataUrl!=null&&(typeof ormTextureDataUrl!=='string'||!ormTextureDataUrl.startsWith('data:image/')))throw new TypeError('PBR channel maps must contain an image data URL.');if(!Array.isArray(layers))throw new TypeError('Material layers must be an array.');
 const normalizedLayers=layers.map(layer=>{if(typeof layer.textureDataUrl!=='string'||!layer.textureDataUrl.startsWith('data:image/'))throw new TypeError('Every material layer must contain an image data URL.');if(layer.maskTextureDataUrl!=null&&(typeof layer.maskTextureDataUrl!=='string'||!layer.maskTextureDataUrl.startsWith('data:image/')))throw new TypeError('Material layer masks must contain an image data URL.');return {id:String(layer.id||''),name:String(layer.name||'Layer'),opacity:clamp(Number(layer.opacity??1),0,1),visible:layer.visible!==false,locked:!!layer.locked,maskEnabled:layer.maskEnabled!==false,textureDataUrl:layer.textureDataUrl,maskTextureDataUrl:layer.maskTextureDataUrl||null};});
 const now=new Date().toISOString(),record={id:id||globalThis.crypto?.randomUUID?.()||'wf-material-'+Date.now()+'-'+Math.random().toString(16).slice(2),name:String(name).trim(),metadata:{...metadata},textureDataUrl,ormTextureDataUrl:ormTextureDataUrl||null,layers:normalizedLayers,createdAt:now,updatedAt:now};
 const db=await openMaterialLibrary(indexedDBImpl);try{await runMaterialLibraryRequest(db,'readwrite',store=>store.put(record));return record;}finally{db.close?.();}
}
export async function listWorldForgeMaterials({indexedDBImpl=globalThis.indexedDB}={}){
 const db=await openMaterialLibrary(indexedDBImpl);try{const records=await runMaterialLibraryRequest(db,'readonly',store=>store.getAll());return (records||[]).map(({textureDataUrl,ormTextureDataUrl,layers,...summary})=>summary).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));}finally{db.close?.();}
}
export async function getWorldForgeMaterial(id,{indexedDBImpl=globalThis.indexedDB}={}){
 if(!id)throw new TypeError('A material library ID is required.');
 const db=await openMaterialLibrary(indexedDBImpl);try{return await runMaterialLibraryRequest(db,'readonly',store=>store.get(id))||null;}finally{db.close?.();}
}
export async function deleteWorldForgeMaterial(id,{indexedDBImpl=globalThis.indexedDB}={}){
 if(!id)throw new TypeError('A material library ID is required.');
 const db=await openMaterialLibrary(indexedDBImpl);try{await runMaterialLibraryRequest(db,'readwrite',store=>store.delete(id));return true;}finally{db.close?.();}
}
export function createMaterialLayerStack(B,scene,baseTexture,{createDefaultLayer=true,defaultLayerName='Рисование 1'}={}){
 if(!baseTexture)throw new TypeError('A base texture is required for a material layer stack.');
 const size=baseTexture.getSize(),width=size.width,height=size.height;
 let compositeTexture=new B.DynamicTexture('WorldForge · Composite',{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE);
 let compositeContext=compositeTexture.getContext?.();
 if(!compositeContext&&typeof document!=='undefined'){
  compositeTexture.dispose?.();
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  if(!canvas.getContext?.('2d'))throw new Error('A 2D canvas is unavailable for the material composite.');
  compositeTexture=new B.DynamicTexture('WorldForge · Composite',canvas,scene,false,B.Texture.TRILINEAR_SAMPLINGMODE);
  compositeContext=compositeTexture.getContext?.();
 }
 if(!compositeContext)throw new Error('The material composite texture has no 2D drawing context.');
 compositeTexture.wrapU=B.Texture.WRAP_ADDRESSMODE;compositeTexture.wrapV=B.Texture.WRAP_ADDRESSMODE;compositeTexture.anisotropicFilteringLevel=4;
 const layers=[{id:'base',name:'Основа',texture:baseTexture,opacity:1,visible:true,locked:true}];
 let activeLayerId=null,sequence=1;
 function addLayer(name='Новый слой',options={}){
  const texture=options.texture||new B.DynamicTexture('WorldForge · '+name,{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE);
  if(!options.texture){const ctx=texture.getContext();ctx.clearRect(0,0,width,height);texture.update(false);}
  let id=options.id||'paint-'+sequence++;while(layers.some(existing=>existing.id===id))id='paint-'+sequence++;const maskTexture=options.maskTexture||new B.DynamicTexture('WorldForge · '+name+' · Mask',{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE);if(!options.maskTexture){const maskCtx=maskTexture.getContext();maskCtx.fillStyle='#ffffff';maskCtx.fillRect(0,0,width,height);maskTexture.update(false);}const maskedTexture=new B.DynamicTexture('WorldForge · '+name+' · Masked',{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE);const layer={id,name,texture,maskTexture,maskedTexture,maskEnabled:options.maskEnabled!==false,opacity:clamp(Number(options.opacity??1),0,1),visible:options.visible!==false,locked:false};
  layers.push(layer);activeLayerId=layer.id;compose();return layer;
 }
 function getLayer(id){return layers.find(layer=>layer.id===id)||null;}
 function getActiveLayer(){return getLayer(activeLayerId);}
 function setActiveLayer(id){const layer=getLayer(id);if(!layer||layer.locked)return false;activeLayerId=id;return true;}
 function setOpacity(id,opacity){const layer=getLayer(id);if(!layer||layer.locked||!finite(opacity))return false;layer.opacity=clamp(opacity,0,1);compose();return true;}
 function setVisibility(id,visible){const layer=getLayer(id);if(!layer||layer.locked)return false;layer.visible=!!visible;compose();return true;}
 function toggleVisibility(id){const layer=getLayer(id);return layer?setVisibility(id,!layer.visible):false;}
 function setMaskEnabled(id,enabled){const layer=getLayer(id);if(!layer||layer.locked)return false;layer.maskEnabled=!!enabled;compose();return true;}
 function toggleMask(id){const layer=getLayer(id);return layer?setMaskEnabled(id,!layer.maskEnabled):false;}
 function getActiveMaskTexture(){return getActiveLayer()?.maskTexture||null;}
 function compose(){
  const ctx=compositeContext;if(!ctx)throw new Error("The material composite drawing context was lost.");ctx.clearRect(0,0,width,height);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.drawImage(baseTexture.getContext().canvas,0,0,width,height);
  for(const layer of layers.slice(1)){if(!layer.visible||layer.opacity<=0)continue;let source=layer.texture;if(layer.maskEnabled&&layer.maskTexture){const maskCtx=layer.maskedTexture.getContext();maskCtx.clearRect(0,0,width,height);maskCtx.globalAlpha=1;maskCtx.globalCompositeOperation='source-over';maskCtx.drawImage(layer.texture.getContext().canvas,0,0,width,height);maskCtx.globalCompositeOperation='destination-in';maskCtx.drawImage(layer.maskTexture.getContext().canvas,0,0,width,height);maskCtx.globalCompositeOperation='source-over';layer.maskedTexture.update(false);source=layer.maskedTexture;}ctx.globalAlpha=layer.opacity;ctx.globalCompositeOperation='source-over';ctx.drawImage(source.getContext().canvas,0,0,width,height);}
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';compositeTexture.update(false);return compositeTexture;
 }
 function serialize(){return layers.map(layer=>({id:layer.id,name:layer.name,opacity:layer.opacity,visible:layer.visible,locked:layer.locked,maskEnabled:layer.maskEnabled,textureDataUrl:exportTextureDataUrl(layer.texture),maskTextureDataUrl:layer.maskTexture?exportTextureDataUrl(layer.maskTexture):null}));}
 if(createDefaultLayer)addLayer(defaultLayerName);
 else compose();
 return {layers,addLayer,getLayer,getLayers:()=>layers,getActiveLayer,getActiveMaskTexture,setActiveLayer,setOpacity,setVisibility,toggleVisibility,setMaskEnabled,toggleMask,compose,getCompositeTexture:()=>compositeTexture,serialize};
}
async function createDynamicTextureFromDataUrl(B,scene,dataUrl,width,height,name){
 const image=new Image();image.src=dataUrl;if(image.decode)await image.decode();else await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;});
 const texture=new B.DynamicTexture(name,{width,height},scene,false,B.Texture.TRILINEAR_SAMPLINGMODE),ctx=texture.getContext();ctx.clearRect(0,0,width,height);ctx.drawImage(image,0,0,width,height);texture.wrapU=B.Texture.WRAP_ADDRESSMODE;texture.wrapV=B.Texture.WRAP_ADDRESSMODE;texture.anisotropicFilteringLevel=4;texture.update(false);return texture;
}
export async function createMaterialFromDataUrl(B,scene,record){
 if(!record?.textureDataUrl)throw new TypeError('Saved material has no texture image.');
 const metadata=record.metadata||{},baseRecord=record.layers?.find(layer=>layer.id==='base'),baseUrl=baseRecord?.textureDataUrl||record.textureDataUrl;
 const image=new Image();image.src=baseUrl;if(image.decode)await image.decode();else await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;});
 const width=Number(metadata.width)||image.naturalWidth||512,height=Number(metadata.height)||image.naturalHeight||512;
 const baseTexture=await createDynamicTextureFromDataUrl(B,scene,baseUrl,width,height,(record.name||'WorldForge material')+' · Base');
 const layerStack=createMaterialLayerStack(B,scene,baseTexture,{createDefaultLayer:false});
 const overlays=(record.layers||[]).filter(layer=>layer.id!=='base');
 if(overlays.length){for(const layer of overlays){const layerTexture=await createDynamicTextureFromDataUrl(B,scene,layer.textureDataUrl,width,height,(record.name||'WorldForge material')+' · '+layer.name),maskTexture=layer.maskTextureDataUrl?await createDynamicTextureFromDataUrl(B,scene,layer.maskTextureDataUrl,width,height,(record.name||'WorldForge material')+' · '+layer.name+' Mask'):null;layerStack.addLayer(layer.name,{id:layer.id,texture:layerTexture,maskTexture,maskEnabled:layer.maskEnabled,opacity:layer.opacity,visible:layer.visible});}}
 else layerStack.addLayer('Рисование 1');
 const texture=layerStack.compose(),normalTexture=createProceduralNormalTexture(B,scene,texture,{strength:Number(metadata.normalStrength??.7),name:(record.name||'WorldForge material')+' · Normal'});
 const material=new B.PBRMaterial(record.name||'WorldForge saved material',scene);material.albedoTexture=texture;material.albedoColor=new B.Color3(1,1,1);material.bumpTexture=normalTexture;material.bumpTexture.level=1;material.roughness=clamp(Number(metadata.roughness??.8),0,1);material.metallic=clamp(Number(metadata.metallic??0),0,1);const ormTexture=record.ormTextureDataUrl?await createDynamicTextureFromDataUrl(B,scene,record.ormTextureDataUrl,width,height,(record.name||'WorldForge saved material')+' · ORM'):createProceduralOrmTexture(B,scene,{width,height,ambientOcclusion:clamp(Number(metadata.ambientOcclusion??1),0,1),roughness:material.roughness,metallic:material.metallic,name:(record.name||'WorldForge saved material')+' · ORM'});configureOrmMaterial(material,ormTexture);material.useAlphaFromAlbedoTexture=false;
 material.metadata={...(material.metadata||{}),worldForgeMaterial:{...metadata,layerCount:layerStack.layers.length,libraryId:record.id||null,libraryName:record.name||'Saved material'}};
 return {material,texture,baseTexture,normalTexture,ormTexture,layerStack,metadata:material.metadata.worldForgeMaterial};
}
