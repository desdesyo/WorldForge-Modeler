// WorldForge reference-guided geometry authoring.
// All render geometry is generated locally from traced reference contours;
// no third-party mesh is downloaded or embedded.
const finite = Number.isFinite;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));

export function resampleCatmullRom(points, segmentsPerSpan=6) {
  if (!Array.isArray(points) || points.length < 2) throw new TypeError('A curve needs at least two points.');
  const steps=Math.max(1,Math.min(32,Math.floor(segmentsPerSpan)));
  const out=[];
  const at=(i)=>points[clamp(i,0,points.length-1)];
  for(let i=0;i<points.length-1;i++){
    const p0=at(i-1),p1=at(i),p2=at(i+1),p3=at(i+2);
    for(let j=0;j<steps;j++){
      const t=j/steps,t2=t*t,t3=t2*t;
      const sample={};
      for(const k of ['x','y','z']){
        const a=p1[k]??0,b=p2[k]??0,c=p0[k]??0,d=p3[k]??0;
        sample[k]=.5*((2*a)+(-c+b)*t+(2*c-5*a+4*b-d)*t2+(-c+3*a-3*b+d)*t3);
      }
      out.push(sample);
    }
  }
  out.push({...points[points.length-1]});
  return out;
}


/** Rational clamped B-spline evaluation using the de Boor algorithm. */
export function resampleNurbs(points, segmentsPerSpan = 8, degree = 3, weights = null) {
  if (!Array.isArray(points) || points.length < 2 || !points.every(p => p && [p.x, p.y, p.z ?? 0].every(finite))) {
    throw new TypeError("NURBS control points must contain at least two finite 3D points.");
  }
  const p = Math.max(1, Math.min(Math.floor(degree), points.length - 1, 5));
  const steps = Math.max(2, Math.min(64, Math.floor(segmentsPerSpan)));
  const w = weights == null ? points.map(() => 1) : weights;
  if (!Array.isArray(w) || w.length !== points.length || !w.every(value => finite(value) && value > 0)) {
    throw new TypeError("NURBS weights must be positive finite values matching the control points.");
  }
  const n = points.length - 1, spans = n - p + 1;
  const knots = [...Array(p + 1).fill(0)];
  for (let i = 1; i < spans; i++) knots.push(i / spans);
  knots.push(...Array(p + 1).fill(1));
  const evaluate = t => {
    let k = n;
    if (t < 1) {
      k = p;
      while (k < n && !(t >= knots[k] && t < knots[k + 1])) k++;
    }
    const d = [];
    for (let j = 0; j <= p; j++) {
      const index = k - p + j, point = points[index], weight = w[index];
      d.push([(point.x * weight), (point.y * weight), ((point.z ?? 0) * weight), weight]);
    }
    for (let r = 1; r <= p; r++) {
      for (let j = p; j >= r; j--) {
        const index = k - p + j;
        const denominator = knots[index + p - r + 1] - knots[index];
        const alpha = denominator === 0 ? 0 : (t - knots[index]) / denominator;
        d[j] = d[j - 1].map((value, axis) => value * (1 - alpha) + d[j][axis] * alpha);
      }
    }
    const result = d[p], divisor = result[3];
    return { x: result[0] / divisor, y: result[1] / divisor, z: result[2] / divisor };
  };
  const samples = spans * steps;
  return Array.from({ length: samples + 1 }, (_, index) => evaluate(index / samples));
}

export function buildSweepGeometry({points,radius=.04,radialSegments=8,curveSegments=6,maxTriangles=12000,curveMethod='catmull-rom',degree=3,weights=null}){
  if(!Array.isArray(points)||points.length<2||!points.every(p=>p&&[p.x,p.y,p.z??0].every(finite)))throw new TypeError('Sweep points must contain finite coordinates.');
  if(!finite(radius)||radius<=0)throw new RangeError('Sweep radius must be positive.');
  const sides=Math.max(3,Math.min(16,Math.floor(radialSegments)));
  const path=curveMethod==='nurbs'?resampleNurbs(points,curveSegments,degree,weights):resampleCatmullRom(points,curveSegments);
  const maxRings=Math.max(2,Math.floor(maxTriangles/(sides*2))+1);
  const stride=Math.max(1,Math.ceil((path.length-1)/(maxRings-1)));
  const sampled=path.filter((_,i)=>i%stride===0);
  if(sampled[sampled.length-1]!==path[path.length-1])sampled.push(path[path.length-1]);
  const positions=[],normals=[],uvs=[],indices=[];
  for(let i=0;i<sampled.length;i++){
    const p=sampled[i],prev=sampled[Math.max(0,i-1)],next=sampled[Math.min(sampled.length-1,i+1)];
    let tx=next.x-prev.x,ty=next.y-prev.y,tz=(next.z??0)-(prev.z??0);
    const tl=Math.hypot(tx,ty,tz)||1;tx/=tl;ty/=tl;tz/=tl;
    let ax=0,ay=0,az=1;
    if(Math.abs(tz)>.92){ax=0;ay=1;az=0}
    let nx=ty*az-tz*ay,ny=tz*ax-tx*az,nz=tx*ay-ty*ax;
    const nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;
    const bx=ty*nz-tz*ny,by=tz*nx-tx*nz,bz=tx*ny-ty*nx;
    for(let j=0;j<sides;j++){
      const a=j/sides*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      const ox=nx*c+bx*s,oy=ny*c+by*s,oz=nz*c+bz*s;
      positions.push(p.x+ox*radius,p.y+oy*radius,(p.z??0)+oz*radius);
      normals.push(ox,oy,oz);uvs.push(j/sides,i/Math.max(1,sampled.length-1));
      if(i<sampled.length-1){const q=i*sides+j,r=i*sides+(j+1)%sides;indices.push(q,q+sides,r,r,q+sides,r+sides)}
    }
  }
  return {positions,normals,uvs,indices,vertexCount:positions.length/3,triangleCount:indices.length/3};
}

function cross2(a,b,c){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)}
function pointInTriangle(p,a,b,c){
  const d1=cross2(p,a,b),d2=cross2(p,b,c),d3=cross2(p,c,a);
  return !(d1<0||d2<0||d3<0)&&!(d1>0||d2>0||d3>0);
}
export function buildExtrudedPolygonGeometry({points,depth=.12,maxTriangles=12000}){
  if(!Array.isArray(points)||points.length<3||!points.every(p=>p&&finite(p.x)&&finite(p.y)))throw new TypeError('An outline needs at least three finite 2D points.');
  if(!finite(depth)||depth<=0)throw new RangeError('Extrusion depth must be positive.');
  let poly=points.map(p=>({x:p.x,y:p.y}));
  if(Math.hypot(poly[0].x-poly.at(-1).x,poly[0].y-poly.at(-1).y)<1e-7)poly.pop();
  if(poly.length<3)throw new TypeError('Outline is degenerate.');
  const area=poly.reduce((s,p,i)=>s+p.x*poly[(i+1)%poly.length].y-poly[(i+1)%poly.length].x*p.y,0);
  if(Math.abs(area)<1e-8)throw new TypeError('Outline area is zero.');
  if(area<0)poly.reverse();
  const remaining=poly.map((_,i)=>i),faces=[];
  let guard=poly.length*poly.length;
  while(remaining.length>3&&guard-->0){
    let clipped=false;
    for(let k=0;k<remaining.length;k++){
      const ia=remaining[(k+remaining.length-1)%remaining.length],ib=remaining[k],ic=remaining[(k+1)%remaining.length];
      const a=poly[ia],b=poly[ib],c=poly[ic];
      if(cross2(a,b,c)<=1e-9)continue;
      if(remaining.some(id=>id!==ia&&id!==ib&&id!==ic&&pointInTriangle(poly[id],a,b,c)))continue;
      faces.push([ia,ib,ic]);remaining.splice(k,1);clipped=true;break;
    }
    if(!clipped)throw new TypeError('Outline must be a simple non-self-intersecting polygon.');
  }
  if(remaining.length===3)faces.push(remaining);
  const n=poly.length,positions=[],uvs=[],indices=[];
  for(const z of [-depth/2,depth/2])for(const p of poly){positions.push(p.x,p.y,z);uvs.push(p.x,p.y)}
  for(const [a,b,c] of faces){indices.push(a,c,b,a+n,b+n,c+n)}
  for(let i=0;i<n;i++){const j=(i+1)%n;indices.push(i,j,i+n,j,j+n,i+n)}
  if(indices.length/3>maxTriangles)throw new RangeError('Geometry exceeds triangle budget.');
  return {positions,uvs,indices,vertexCount:positions.length/3,triangleCount:indices.length/3,outline:poly};
}
/** Build a closed rotational solid from a measured radius/height profile. */
export function buildLatheGeometry({profile,segments=48,maxTriangles=24000}={}) {
 if(!Array.isArray(profile)||profile.length<2||profile.length>64)throw new TypeError('Lathe profile must contain 2–64 radius/height stations.');
 if(!profile.every(p=>p&&finite(p.radius)&&p.radius>0&&finite(p.height)))throw new TypeError('Lathe profile requires positive finite radii and finite heights.');
 for(let i=1;i<profile.length;i++)if(profile[i].height<=profile[i-1].height)throw new RangeError('Lathe profile heights must be strictly ascending.');
 if(!finite(segments))throw new RangeError('Lathe segment count must be finite.');
 const sides=Math.max(8,Math.min(96,Math.floor(segments)));
 const triangleCount=2*sides*profile.length;
 if(!finite(maxTriangles)||maxTriangles<triangleCount)throw new RangeError('Lathe geometry exceeds triangle budget.');
 const positions=[],uvs=[],indices=[];
 for(let ring=0;ring<profile.length;ring++){
  const p=profile[ring];
  for(let j=0;j<sides;j++){
   const a=j/sides*Math.PI*2;
   positions.push(Math.cos(a)*p.radius,p.height,Math.sin(a)*p.radius);
   uvs.push(j/sides,ring/(profile.length-1));
  }
 }
 for(let ring=0;ring<profile.length-1;ring++)for(let j=0;j<sides;j++){
  const next=(j+1)%sides,a=ring*sides+j,b=(ring+1)*sides+j,c=ring*sides+next,d=(ring+1)*sides+next;
  indices.push(a,b,c,c,b,d);
 }
 const bottom=positions.length/3;positions.push(0,profile[0].height,0);uvs.push(.5,0);
 const top=positions.length/3;positions.push(0,profile.at(-1).height,0);uvs.push(.5,1);
 for(let j=0;j<sides;j++){const next=(j+1)%sides;indices.push(bottom,j,next);const a=(profile.length-1)*sides+j,b=(profile.length-1)*sides+next;indices.push(top,b,a);}
 return {positions,uvs,indices,vertexCount:positions.length/3,triangleCount:indices.length/3,profile:profile.map(p=>({...p})),segments:sides};
}
export function createLatheMesh(BABYLON,scene,options){
 const data=buildLatheGeometry(options),mesh=new BABYLON.Mesh(options.name||'WorldForge lathe',scene),vd=new BABYLON.VertexData();
 vd.positions=data.positions;vd.indices=data.indices;vd.uvs=data.uvs;vd.normals=[];
 BABYLON.VertexData.ComputeNormals(vd.positions,vd.indices,vd.normals);vd.applyToMesh(mesh,true);
 mesh.metadata={worldForge:{kind:'parametric-lathe',vertexCount:data.vertexCount,triangleCount:data.triangleCount,profile:data.profile,segments:data.segments,expectedClosed:true}};
 return {mesh,geometry:data};
}
export function createSweepMesh(BABYLON,scene,options){
  const data=buildSweepGeometry(options),mesh=new BABYLON.Mesh(options.name||'Reference sweep',scene),vd=new BABYLON.VertexData();
  vd.positions=data.positions;vd.indices=data.indices;vd.normals=data.normals;vd.uvs=data.uvs;vd.applyToMesh(mesh,true);
  mesh.metadata={worldForge:{kind:'reference-sweep',vertexCount:data.vertexCount,triangleCount:data.triangleCount}};
  return {mesh,geometry:data};
}
export function createExtrudedPolygonMesh(BABYLON,scene,options){
  const data=buildExtrudedPolygonGeometry(options),mesh=new BABYLON.Mesh(options.name||'Reference extrusion',scene),vd=new BABYLON.VertexData();
  vd.positions=data.positions;vd.indices=data.indices;vd.uvs=data.uvs;vd.normals=[];
  BABYLON.VertexData.ComputeNormals(vd.positions,vd.indices,vd.normals);vd.applyToMesh(mesh,true);
  mesh.metadata={worldForge:{kind:'reference-extrusion',vertexCount:data.vertexCount,triangleCount:data.triangleCount}};
  return {mesh,geometry:data};
}

// Local seeded background removal. Runs in the browser; image pixels are never uploaded.
// This is classical connected-region segmentation, not semantic AI: user marks background seeds.
const segClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function segmentBackground(imageData,{width=imageData?.width,height=imageData?.height,backgroundSeeds=[],foregroundSeeds=[],tolerance=34,feather=1}={}){
 if(!imageData?.data||!Number.isInteger(width)||!Number.isInteger(height)||imageData.data.length!==width*height*4)throw new TypeError('Ожидаются корректные RGBA-данные изображения.');
 if(!backgroundSeeds.length)throw new TypeError('Отметь хотя бы одну точку на фоне.');
 const n=width*height,seen=new Uint8Array(n),queue=new Int32Array(n),protectedMask=new Uint8Array(n),alpha=new Uint8Array(n);
 const at=(x,y)=>y*width+x,t=segClamp(Number(tolerance)||0,1,150),limit=t*t*3,d=imageData.data;
 const protectRadius=Math.min(5,Math.floor(Math.min(width,height)/20));for(const p of foregroundSeeds){const cx=Math.round(p.x),cy=Math.round(p.y);for(let y=Math.max(0,cy-protectRadius);y<=Math.min(height-1,cy+protectRadius);y++)for(let x=Math.max(0,cx-protectRadius);x<=Math.min(width-1,cx+protectRadius);x++)protectedMask[at(x,y)]=1;}
 const seeds=backgroundSeeds.map(p=>{const x=segClamp(Math.round(p.x),0,width-1),y=segClamp(Math.round(p.y),0,height-1),i=at(x,y);return {i,r:d[i*4],g:d[i*4+1],b:d[i*4+2]}});
 let head=0,tail=0;for(const s of seeds)if(!protectedMask[s.i]&&!seen[s.i]){seen[s.i]=1;queue[tail++]=s.i}
 while(head<tail){const i=queue[head++],x=i%width,y=(i/width)|0,ns=[];if(x)ns.push(i-1);if(x+1<width)ns.push(i+1);if(y)ns.push(i-width);if(y+1<height)ns.push(i+width);
  for(const j of ns){if(seen[j]||protectedMask[j])continue;const r=d[j*4],g=d[j*4+1],b=d[j*4+2];let best=Infinity;for(const s of seeds){const dr=r-s.r,dg=g-s.g,db=b-s.b,dist=dr*dr+dg*dg+db*db;if(dist<best)best=dist}if(best<=limit){seen[j]=1;queue[tail++]=j}}
 }
 alpha.fill(255);for(let k=0;k<tail;k++)alpha[queue[k]]=0;
 const radius=segClamp(Math.floor(feather),0,3);if(!radius)return alpha;
 const softened=alpha.slice();for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=at(x,y);if(alpha[i]===0)continue;let bg=0,total=0;for(let oy=-radius;oy<=radius;oy++)for(let ox=-radius;ox<=radius;ox++){const xx=x+ox,yy=y+oy;if(xx<0||yy<0||xx>=width||yy>=height)continue;total++;if(alpha[at(xx,yy)]===0)bg++}if(bg)softened[i]=Math.round(255*(1-bg/(total+1)*.72))}return softened;
}
/** Automatic perimeter-colour background removal; no manual seed points required. */
export function segmentBackgroundAuto(imageData,{tolerance=34,feather=1,maxPalette=4}={}){
 if(!imageData?.data||!Number.isInteger(imageData.width)||!Number.isInteger(imageData.height)||imageData.data.length!==imageData.width*imageData.height*4)throw new TypeError('Ожидаются корректные RGBA-данные изображения.');
 const {width,height,data}=imageData,n=width*height;if(width<2||height<2)throw new RangeError('Изображение слишком маленькое.');
 const hist=new Map(),stride=Math.max(1,Math.floor(Math.max(width,height)/900));
 const add=(x,y)=>{const i=y*width+x,r=data[i*4],g=data[i*4+1],b=data[i*4+2],key=[r,g,b].map(v=>Math.min(7,Math.floor(v/32))).join(':');let h=hist.get(key);if(!h)hist.set(key,h={count:0,r:0,g:0,b:0});h.count++;h.r+=r;h.g+=g;h.b+=b};
 for(let x=0;x<width;x+=stride){add(x,0);add(x,height-1)}for(let y=stride;y<height-stride;y+=stride){add(0,y);add(width-1,y)}
 const palette=[...hist.values()].sort((a,b)=>b.count-a.count).slice(0,Math.max(1,Math.min(8,maxPalette))).map(h=>({r:h.r/h.count,g:h.g/h.count,b:h.b/h.count}));
 const limit=Math.max(1,Math.min(150,Number(tolerance)||34)),limitSq=limit*limit*3;
 const matches=i=>{const r=data[i*4],g=data[i*4+1],b=data[i*4+2];return palette.some(p=>{const dr=r-p.r,dg=g-p.g,db=b-p.b;return dr*dr+dg*dg+db*db<=limitSq})};
 const alpha=new Uint8Array(n);alpha.fill(255);const queue=new Int32Array(n);let head=0,tail=0;
 const seed=i=>{if(alpha[i]===255&&matches(i)){alpha[i]=0;queue[tail++]=i}};
 for(let x=0;x<width;x++){seed(x);seed((height-1)*width+x)}for(let y=1;y<height-1;y++){seed(y*width);seed(y*width+width-1)}
 while(head<tail){const i=queue[head++],x=i%width,y=(i/width)|0;if(x)seed(i-1);if(x+1<width)seed(i+1);if(y)seed(i-width);if(y+1<height)seed(i+width)}
 const radius=segClamp(Math.floor(feather),0,3);if(!radius)return alpha;const softened=alpha.slice();
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;if(alpha[i]===0)continue;let bg=0,total=0;for(let oy=-radius;oy<=radius;oy++)for(let ox=-radius;ox<=radius;ox++){const xx=x+ox,yy=y+oy;if(xx<0||yy<0||xx>=width||yy>=height)continue;total++;if(alpha[yy*width+xx]===0)bg++}if(bg)softened[i]=Math.round(255*(1-bg/(total+1)*.72))}return softened;
}
/** Conservative 3x3 silhouette cleanup: removes isolated pixel spikes and rounds tiny contour steps. */
export function smoothSilhouetteMask(alpha,width,height,{passes=1,threshold=128}={}){
 if(!(alpha instanceof Uint8Array||alpha instanceof Uint8ClampedArray)||alpha.length!==width*height||width<1||height<1)throw new TypeError('Некорректная маска для сглаживания силуэта.');
 if(!Number.isInteger(passes)||passes<1||passes>3||!finite(threshold)||threshold<0||threshold>255)throw new RangeError('Параметры сглаживания силуэта заданы неверно.');
 let current=Uint8Array.from(alpha,v=>v>=threshold?255:0);
 const kernel=[1,2,1,2,4,2,1,2,1];
 for(let pass=0;pass<passes;pass++){
  const next=current.slice();
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   let score=0,total=0,k=0;
   for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++,k++){
    const xx=x+ox,yy=y+oy;if(xx<0||yy<0||xx>=width||yy>=height)continue;
    const weight=kernel[k];total+=weight;if(current[yy*width+xx])score+=weight;
   }
   if(score>total/2)next[y*width+x]=255;
   else if(score<total/2)next[y*width+x]=0;
  }
  current=next;
 }
 return current;
}

/** Replaces background-contaminated silhouette RGB with nearby interior subject colour. */
export function decontaminateMaskEdges(imageData,alpha,width,height,{threshold=128}={}){
 if(!imageData?.data||imageData.width!==width||imageData.height!==height||imageData.data.length!==width*height*4||alpha?.length!==width*height)throw new TypeError('Размер изображения не совпадает с маской очистки краёв.');
 const data=new Uint8ClampedArray(imageData.data),solid=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&alpha[y*width+x]>=threshold;
 const boundary=(x,y)=>solid(x,y)&&(!solid(x-1,y)||!solid(x+1,y)||!solid(x,y-1)||!solid(x,y+1));
 const updates=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(boundary(x,y)){
  let r=0,g=0,b=0,count=0;
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++)if(ox||oy){
   const xx=x+ox,yy=y+oy;if(!solid(xx,yy)||boundary(xx,yy))continue;
   const p=(yy*width+xx)*4;r+=imageData.data[p];g+=imageData.data[p+1];b+=imageData.data[p+2];count++;
  }
  if(count){const p=(y*width+x)*4;updates.push([p,r/count,g/count,b/count])}
 }
 for(const [p,r,g,b] of updates){data[p]=Math.round(r);data[p+1]=Math.round(g);data[p+2]=Math.round(b)}
 return typeof ImageData!=='undefined'?new ImageData(data,width,height):{width,height,data};
}

/** Mean RGB colour of the cut boundary, used to close the gap between mirrored sheets. */
export function estimateMaskEdgeColor(imageData,alpha,width,height,{threshold=128}={}){
 if(!imageData?.data||imageData.width!==width||imageData.height!==height||imageData.data.length!==width*height*4||alpha?.length!==width*height)throw new TypeError('Размер изображения не совпадает с маской края.');
 let r=0,g=0,b=0,count=0;
 const solid=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&alpha[y*width+x]>=threshold;
 const boundary=(x,y)=>solid(x,y)&&(!solid(x-1,y)||!solid(x+1,y)||!solid(x,y-1)||!solid(x,y+1));
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(boundary(x,y)){
  // Sample just inside the cut edge, not the anti-aliased fringe mixed with the background.
  const inner=[];for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++)if(ox||oy){const xx=x+ox,yy=y+oy;if(solid(xx,yy)&&!boundary(xx,yy))inner.push([xx,yy])}
  const samples=inner.length?inner:[[x,y]];
  for(const [xx,yy] of samples){const p=(yy*width+xx)*4;r+=imageData.data[p];g+=imageData.data[p+1];b+=imageData.data[p+2];count++}
 }
 return count?[r/count/255,g/count/255,b/count/255]:[.12,.12,.12];
}

export function applyAlphaMask(imageData,alpha){
 if(!imageData?.data||alpha?.length!==imageData.width*imageData.height)throw new TypeError('Размер маски не совпадает с изображением.');
 const data=new Uint8ClampedArray(imageData.data);for(let i=0;i<alpha.length;i++)data[i*4+3]=Math.round(data[i*4+3]*alpha[i]/255);
 return typeof ImageData!=='undefined'?new ImageData(data,imageData.width,imageData.height):{width:imageData.width,height:imageData.height,data};
}

export function extractMaskContours(alpha,width,height,{threshold=128,minArea=12,simplify=1.5}={}){
 if(!(alpha instanceof Uint8Array||alpha instanceof Uint8ClampedArray)||alpha.length!==width*height||width<1||height<1)throw new TypeError('Некорректная маска силуэта.');
 const edges=[],outgoing=new Map(),key=p=>p[0]+','+p[1],add=(a,b)=>{const e={a,b,used:false};edges.push(e);const k=key(a);if(!outgoing.has(k))outgoing.set(k,[]);outgoing.get(k).push(e)};
 const opaque=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&alpha[y*width+x]>=threshold;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(opaque(x,y)){
  if(!opaque(x,y-1))add([x,y],[x+1,y]);
  if(!opaque(x+1,y))add([x+1,y],[x+1,y+1]);
  if(!opaque(x,y+1))add([x+1,y+1],[x,y+1]);
  if(!opaque(x-1,y))add([x,y+1],[x,y]);
 }
 const loops=[];
 for(const first of edges){if(first.used)continue;const points=[first.a],start=key(first.a);let edge=first,guard=edges.length+1;
  while(guard-->0){edge.used=true;points.push(edge.b);const end=key(edge.b);if(end===start)break;const candidates=(outgoing.get(end)||[]).filter(e=>!e.used);if(!candidates.length)break;edge=candidates[0]}
  if(points.length>=4&&key(points[0])===key(points.at(-1))){points.pop();let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1]}area=Math.abs(area/2);if(area>=minArea){let poly=points.map(p=>({x:p[0],y:p[1]}));let changed=true;while(changed&&poly.length>3){changed=false;for(let i=0;i<poly.length;i++){const a=poly[(i+poly.length-1)%poly.length],b=poly[i],c=poly[(i+1)%poly.length],dx=c.x-a.x,dy=c.y-a.y,len=Math.hypot(dx,dy)||1,dist=Math.abs(dy*b.x-dx*b.y+c.x*a.y-c.y*a.x)/len;if(dist<=simplify){poly.splice(i,1);changed=true;break}}}loops.push({points:poly,area})}}
 }
 return loops.sort((a,b)=>b.area-a.area);
}
/** Split an alpha mask into disconnected foreground islands using 4-neighbour connectivity. */
export function extractMaskComponents(alpha,width,height,{threshold=128,minArea=8}={}){
 if(!(alpha instanceof Uint8Array||alpha instanceof Uint8ClampedArray)||alpha.length!==width*height||width<1||height<1)throw new TypeError('Некорректная маска для поиска компонентов.');
 const seen=new Uint8Array(alpha.length),queue=new Int32Array(alpha.length),components=[];
 for(let start=0;start<alpha.length;start++){
  if(seen[start]||alpha[start]<threshold)continue;
  let head=0,tail=0,minX=width,minY=height,maxX=0,maxY=0;seen[start]=1;queue[tail++]=start;
  while(head<tail){const i=queue[head++],x=i%width,y=(i/width)|0;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
   if(x){const j=i-1;if(!seen[j]&&alpha[j]>=threshold){seen[j]=1;queue[tail++]=j}}
   if(x+1<width){const j=i+1;if(!seen[j]&&alpha[j]>=threshold){seen[j]=1;queue[tail++]=j}}
   if(y){const j=i-width;if(!seen[j]&&alpha[j]>=threshold){seen[j]=1;queue[tail++]=j}}
   if(y+1<height){const j=i+width;if(!seen[j]&&alpha[j]>=threshold){seen[j]=1;queue[tail++]=j}}
  }
  if(tail<minArea)continue;
  const mask=new Uint8Array(alpha.length);for(let k=0;k<tail;k++)mask[queue[k]]=255;
  components.push({mask,area:tail,bounds:{minX,minY,maxX:maxX+1,maxY:maxY+1}});
 }
 return components.sort((a,b)=>b.area-a.area);
}
/** Pixel-grid extrusion: transparent cells become true openings through the solid. */
export function buildExtrudedMaskGeometry(alpha,width,height,{depth=.12,maxCells=10000,threshold=128,worldWidth=1,worldHeight=1,bounds=null}={}){
 if(!(alpha instanceof Uint8Array||alpha instanceof Uint8ClampedArray)||alpha.length!==width*height||width<1||height<1)throw new TypeError('Некорректная альфа-маска.');
 if(!finite(depth)||depth<=0||!finite(worldWidth)||!finite(worldHeight)||worldWidth<=0||worldHeight<=0)throw new RangeError('Размеры объёма должны быть положительными.');
 const b=bounds||{minX:0,minY:0,maxX:width,maxY:height},minX=clamp(Math.floor(b.minX),0,width),minY=clamp(Math.floor(b.minY),0,height),maxX=clamp(Math.ceil(b.maxX),0,width),maxY=clamp(Math.ceil(b.maxY),0,height),bw=maxX-minX,bh=maxY-minY;
 if(!bw||!bh)throw new TypeError('Маска не содержит непрозрачных пикселей.');
 const limit=Math.max(1,Math.floor(maxCells)),factor=Math.min(1,Math.sqrt(limit/(bw*bh))),cols=Math.max(1,Math.floor(bw*factor)),rows=Math.max(1,Math.floor(bh*factor)),grid=new Uint8Array(cols*rows);let sourceCount=0;
 for(let y=minY;y<maxY;y++)for(let x=minX;x<maxX;x++)if(alpha[y*width+x]>=threshold)sourceCount++;
 if(!sourceCount)throw new TypeError('Маска не содержит непрозрачных пикселей.');
 for(let gy=0;gy<rows;gy++)for(let gx=0;gx<cols;gx++){
  const x0=minX+Math.floor(gx*bw/cols),x1=minX+Math.ceil((gx+1)*bw/cols),y0=minY+Math.floor(gy*bh/rows),y1=minY+Math.ceil((gy+1)*bh/rows);let solid=false;
  for(let y=y0;y<y1&&!solid;y++)for(let x=x0;x<x1;x++)if(alpha[y*width+x]>=threshold){solid=true;break}
  grid[gy*cols+gx]=solid?1:0;
 }
 const positions=[],uvs=[],indices=[],vertexMap=new Map(),z0=-depth/2,z1=depth/2;
 const vertex=(x,y,z)=>{const key=x+','+y+','+z;if(vertexMap.has(key))return vertexMap.get(key);const id=positions.length/3;positions.push(-worldWidth/2+x/cols*worldWidth,worldHeight/2-y/rows*worldHeight,z);uvs.push(x/cols,1-y/rows);vertexMap.set(key,id);return id};
 const quad=(a,b,c,d)=>{const ia=vertex(...a),ib=vertex(...b),ic=vertex(...c),id=vertex(...d);indices.push(ia,id,ic,ia,ic,ib)};
 const solid=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows&&grid[y*cols+x]===1;
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(solid(x,y)){
  quad([x,y,z1],[x+1,y,z1],[x+1,y+1,z1],[x,y+1,z1]);
  quad([x,y+1,z0],[x+1,y+1,z0],[x+1,y,z0],[x,y,z0]);
  if(!solid(x,y-1))quad([x,y,z0],[x+1,y,z0],[x+1,y,z1],[x,y,z1]);
  if(!solid(x+1,y))quad([x+1,y,z0],[x+1,y+1,z0],[x+1,y+1,z1],[x+1,y,z1]);
  if(!solid(x,y+1))quad([x+1,y+1,z0],[x,y+1,z0],[x,y+1,z1],[x+1,y+1,z1]);
  if(!solid(x-1,y))quad([x,y+1,z0],[x,y,z0],[x,y,z1],[x,y+1,z1]);
 }
 return {positions,uvs,indices,vertexCount:positions.length/3,triangleCount:indices.length/3,gridWidth:cols,gridHeight:rows,occupiedCells:grid.reduce((a,v)=>a+v,0),sourcePixels:sourceCount,bounds:{minX,minY,maxX,maxY}};
}
export function createExtrudedMaskMesh(BABYLON,scene,options){
 const data=buildExtrudedMaskGeometry(options),mesh=new BABYLON.Mesh(options.name||'Reference mask extrusion',scene),vd=new BABYLON.VertexData();
 vd.positions=data.positions;vd.indices=data.indices;vd.uvs=data.uvs;vd.normals=[];
 BABYLON.VertexData.ComputeNormals(vd.positions,vd.indices,vd.normals);vd.applyToMesh(mesh,true);
 mesh.metadata={worldForge:{kind:'reference-mask-extrusion',vertexCount:data.vertexCount,triangleCount:data.triangleCount,gridWidth:data.gridWidth,gridHeight:data.gridHeight,occupiedCells:data.occupiedCells}};
 return {mesh,geometry:data};
}
/** Even containment depths are solid islands; odd depths are holes. Not semantic part recognition. */
export function classifyMaskContours(loops){
 if(!Array.isArray(loops))throw new TypeError('Ожидается массив контуров.');
 const inside=(p,poly)=>{let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))hit=!hit}return hit};
 return loops.map((loop,index)=>{const p=loop?.points?.[0];if(!p||loop.points.length<3)throw new TypeError('Контур должен содержать минимум три точки.');let depth=0;for(let j=0;j<loops.length;j++)if(j!==index&&loops[j].area>loop.area&&inside(p,loops[j].points))depth++;return {...loop,index,nestingDepth:depth,kind:depth%2?'hole':'solid'}}).sort((a,b)=>a.nestingDepth-b.nestingDepth||b.area-a.area);
}


/**
 * Converts photo luminance into a restrained edge-aware relief field.
 * A bilateral neighbourhood smooths sensor/texture noise while retaining strong
 * boundaries; local contrast adds shallow detail. This remains a 2.5D heuristic.
 */
export function estimatePhotoReliefField(luminance,solid,width,height,{detailStrength=.18,edgeStrength=.08}={}){
 if(!(luminance instanceof Float32Array||luminance instanceof Float64Array)||luminance.length!==width*height||!(solid instanceof Uint8Array)||solid.length!==width*height)throw new TypeError('Некорректные данные карты глубины.');
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw new RangeError('Размеры карты глубины должны быть положительными.');
 if(!finite(detailStrength)||detailStrength<0||detailStrength>1||!finite(edgeStrength)||edgeStrength<0||edgeStrength>1)throw new RangeError('Сила деталей и границ должна быть от 0 до 1.');
 const smooth=new Float32Array(luminance.length),detail=new Float32Array(luminance.length),edge=new Float32Array(luminance.length);
 let min=Infinity,max=-Infinity,maxDetail=0,maxEdge=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x;if(!solid[i])continue;let sum=0,weightSum=0;
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
   const xx=x+ox,yy=y+oy;if(xx<0||yy<0||xx>=width||yy>=height)continue;
   const j=yy*width+xx;if(!solid[j])continue;
   const spatial=ox===0&&oy===0?1:Math.exp(-(ox*ox+oy*oy)*.5),delta=luminance[j]-luminance[i],range=Math.exp(-(delta*delta)/.018);
   const w=spatial*range;sum+=luminance[j]*w;weightSum+=w;
  }
  smooth[i]=weightSum?sum/weightSum:luminance[i];min=Math.min(min,smooth[i]);max=Math.max(max,smooth[i]);
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x;if(!solid[i])continue;
  detail[i]=luminance[i]-smooth[i];maxDetail=Math.max(maxDetail,Math.abs(detail[i]));
  const left=solid[y*width+Math.max(0,x-1)]?smooth[y*width+Math.max(0,x-1)]:smooth[i];
  const right=solid[y*width+Math.min(width-1,x+1)]?smooth[y*width+Math.min(width-1,x+1)]:smooth[i];
  const up=solid[Math.max(0,y-1)*width+x]?smooth[Math.max(0,y-1)*width+x]:smooth[i];
  const down=solid[Math.min(height-1,y+1)*width+x]?smooth[Math.min(height-1,y+1)*width+x]:smooth[i];
  edge[i]=Math.hypot((right-left)*.5,(down-up)*.5);maxEdge=Math.max(maxEdge,edge[i]);
 }
 const span=Math.max(1e-5,max-min),field=new Float32Array(luminance.length);
 for(let i=0;i<field.length;i++)if(solid[i]){
  const base=(smooth[i]-min)/span,local=maxDetail?detail[i]/maxDetail:0,boundary=maxEdge?edge[i]/maxEdge:0;
  field[i]=clamp(base+detailStrength*local+edgeStrength*boundary,0,1);
 }
 return field;
}

/**
 * Builds a closed, photo-derived relief solid. Brightness only estimates shallow
 * front-surface relief; it cannot recover hidden geometry or semantic parts.
 */
export function auditClosedTriangleGeometry(positions, indices) {
 if(!Array.isArray(positions)||!Array.isArray(indices)||positions.length%3||indices.length%3) throw new TypeError('Triangle geometry arrays are malformed.');
 const edges=new Map();
 for(let i=0;i<indices.length;i+=3){
  const tri=[indices[i],indices[i+1],indices[i+2]];
  if(tri.some(v=>!Number.isInteger(v)||v<0||v>=positions.length/3)) throw new RangeError('Triangle index is outside the vertex array.');
  for(let e=0;e<3;e++){const a=tri[e],b=tri[(e+1)%3],key=a<b?a+':'+b:b+':'+a;edges.set(key,(edges.get(key)||0)+1)}
 }
 let boundaryEdges=0,nonManifoldEdges=0;
 for(const count of edges.values()){if(count===1)boundaryEdges++;else if(count!==2)nonManifoldEdges++}
 return {closed:boundaryEdges===0&&nonManifoldEdges===0,boundaryEdges,nonManifoldEdges,uniqueEdges:edges.size};
}
function smoothReliefHeights(heights,solid,width,height,passes=2,strength=.34){
 let current=heights.slice();
 for(let pass=0;pass<passes;pass++){
  const next=current.slice();
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=y*width+x;if(!solid[i])continue;
   let sum=current[i]*4,weight=4;
   for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
    if(!ox&&!oy)continue;const xx=x+ox,yy=y+oy;
    if(xx<0||yy<0||xx>=width||yy>=height)continue;
    const j=yy*width+xx;if(!solid[j])continue;
    const w=(ox===0||oy===0)?2:1;sum+=current[j]*w;weight+=w;
   }
   next[i]=current[i]+(sum/weight-current[i])*strength;
  }
  current=next;
 }
 return current;
}

export function buildReliefMaskGeometry(imageData,alpha,width,height,{depth=.16,maxCells=10000,threshold=128,worldWidth=1,worldHeight=1,bounds=null}={}){
 if(!imageData?.data||imageData.width!==width||imageData.height!==height||imageData.data.length!==width*height*4)throw new TypeError('Размер фотографии не совпадает с альфа-маской.');
 if(!(alpha instanceof Uint8Array||alpha instanceof Uint8ClampedArray)||alpha.length!==width*height)throw new TypeError('Некорректная альфа-маска рельефа.');
 if(!finite(depth)||depth<=0||!finite(worldWidth)||!finite(worldHeight)||worldWidth<=0||worldHeight<=0)throw new RangeError('Размеры рельефа должны быть положительными.');
 const b=bounds||{minX:0,minY:0,maxX:width,maxY:height},minX=clamp(Math.floor(b.minX),0,width),minY=clamp(Math.floor(b.minY),0,height),maxX=clamp(Math.ceil(b.maxX),0,width),maxY=clamp(Math.ceil(b.maxY),0,height),bw=maxX-minX,bh=maxY-minY;
 if(!bw||!bh)throw new TypeError('Область рельефа пуста.');
 const factor=Math.min(1,Math.sqrt(Math.max(1,Math.floor(maxCells))/(bw*bh))),cols=Math.max(1,Math.floor(bw*factor)),rows=Math.max(1,Math.floor(bh*factor)),solid=new Uint8Array(cols*rows),lum=new Float32Array(cols*rows);let lo=1,hi=0;
 for(let gy=0;gy<rows;gy++)for(let gx=0;gx<cols;gx++){
  const x0=minX+Math.floor(gx*bw/cols),x1=minX+Math.ceil((gx+1)*bw/cols),y0=minY+Math.floor(gy*bh/rows),y1=minY+Math.ceil((gy+1)*bh/rows);let count=0,sum=0,occupied=false;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=y*width+x;if(alpha[i]>=threshold){occupied=true;const p=i*4;sum+=(.2126*imageData.data[p]+.7152*imageData.data[p+1]+.0722*imageData.data[p+2])/255;count++}}
  const k=gy*cols+gx;if(occupied&&count){solid[k]=1;lum[k]=sum/count;lo=Math.min(lo,lum[k]);hi=Math.max(hi,lum[k])}
 }
 const zBack=-depth/2,heights=new Float32Array(cols*rows);let occupiedCells=0;
 const relief=estimatePhotoReliefField(lum,solid,cols,rows,{detailStrength:.18,edgeStrength:.08});
 for(let i=0;i<solid.length;i++)if(solid[i]){occupiedCells++;heights[i]=zBack+depth*(.28+.72*relief[i])}
 if(!occupiedCells)throw new TypeError('Маска не содержит непрозрачных пикселей.');
 // Smooth relief height variation without shrinking the silhouette or changing the closed side/back shell.
 const smoothedHeights=smoothReliefHeights(heights,solid,cols,rows,2,.34);
 for(let i=0;i<heights.length;i++)if(solid[i])heights[i]=smoothedHeights[i];
 const positions=[],uvs=[],indices=[],surfaceIndices=[],sideIndices=[],vmap=new Map();
 const isSolid=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows&&solid[y*cols+x]===1;
 // Label 4-connected islands. Diagonal-only contacts must remain separate shells:
 // welding their corner vertices creates a four-face non-manifold vertical edge.
 const componentAt=new Int32Array(cols*rows);componentAt.fill(-1);
 const queue=new Int32Array(cols*rows);let componentCount=0;
 for(let start=0;start<solid.length;start++)if(solid[start]&&componentAt[start]===-1){
  let head=0,tail=0;queue[tail++]=start;componentAt[start]=componentCount;
  while(head<tail){const i=queue[head++],x=i%cols,y=(i/cols)|0,ns=[x?i-1:-1,x+1<cols?i+1:-1,y?i-cols:-1,y+1<rows?i+cols:-1];
   for(const j of ns)if(j>=0&&solid[j]&&componentAt[j]===-1){componentAt[j]=componentCount;queue[tail++]=j}
  }
  componentCount++;
 }
 // At each grid corner, split diagonal-only local fans even when their cells
 // reconnect elsewhere in the silhouette. Global island IDs alone are insufficient.
 const cornerFan=(x,y,cellX,cellY)=>{
  const occupied=(cx,cy)=>isSolid(cx,cy)&&componentAt[cy*cols+cx]===componentAt[cellY*cols+cellX];
  const cells=[[x-1,y-1],[x,y-1],[x-1,y],[x,y]],start=(cellY<y?0:2)+(cellX<x?0:1);
  const seen=new Set([start]),stack=[start];
  while(stack.length){const q=stack.pop(),cx=q%2,cy=(q/2)|0;
   for(const n of [cx? q-1:-1,cx<1?q+1:-1,cy?q-2:-1,cy<1?q+2:-1]){
    if(n<0||seen.has(n))continue;const p=cells[n];if(occupied(p[0],p[1])){seen.add(n);stack.push(n)}
   }
  }
  return [...seen].sort((a,b)=>a-b).join('');
 };
 const vertex=(x,y,z,component,cellX,cellY)=>{const fan=cornerFan(x,y,cellX,cellY),key=component+':'+x+','+y+':'+fan+':'+z.toFixed(6);if(vmap.has(key))return vmap.get(key);const id=positions.length/3;positions.push(-worldWidth/2+x/cols*worldWidth,worldHeight/2-y/rows*worldHeight,z);
  // The rear sheet is the mirrored copy of the source photo. Boundary-wall UVs
  // stay attached to the sampled edge colour so the gap between both sheets is sealed.
  const backFace=Math.abs(z-zBack)<1e-7;uvs.push(backFace?1-x/cols:x/cols,1-y/rows);vmap.set(key,id);return id};
 const quad=(a,b,c,d,component,cellX,cellY,target=surfaceIndices)=>{const ia=vertex(...a,component,cellX,cellY),ib=vertex(...b,component,cellX,cellY),ic=vertex(...c,component,cellX,cellY),id=vertex(...d,component,cellX,cellY);target.push(ia,ib,ic,ia,ic,id)};
 // Shared corner heights are averaged only within the same 4-connected island.
 const cornerHeight=(x,y,component)=>{
  let sum=0,count=0;
  for(let oy=-1;oy<=0;oy++)for(let ox=-1;ox<=0;ox++){const cx=x+ox,cy=y+oy;if(isSolid(cx,cy)&&componentAt[cy*cols+cx]===component){sum+=heights[cy*cols+cx];count++}}
  return count?sum/count:zBack;
 };
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(isSolid(x,y)){
  const component=componentAt[y*cols+x],x0=x,y0=y,x1=x+1,y1=y+1;
  const z00=cornerHeight(x0,y0,component),z10=cornerHeight(x1,y0,component),z11=cornerHeight(x1,y1,component),z01=cornerHeight(x0,y1,component);
  quad([x0,y0,z00],[x1,y0,z10],[x1,y1,z11],[x0,y1,z01],component,x,y);
  quad([x0,y1,zBack],[x1,y1,zBack],[x1,y0,zBack],[x0,y0,zBack],component,x,y);
  const edges=[
   {nx:x,ny:y-1,a:[x0,y0,z00],b:[x1,y0,z10]},
   {nx:x+1,ny:y,a:[x1,y0,z10],b:[x1,y1,z11]},
   {nx:x,ny:y+1,a:[x1,y1,z11],b:[x0,y1,z01]},
   {nx:x-1,ny:y,a:[x0,y1,z01],b:[x0,y0,z00]}
  ];
  for(const e of edges)if(!isSolid(e.nx,e.ny)){
   quad([e.a[0],e.a[1],zBack],[e.b[0],e.b[1],zBack],e.b,e.a,component,x,y,sideIndices);
  }
 }
 for(const index of surfaceIndices)indices.push(index);
 for(const index of sideIndices)indices.push(index);
 const edgeColor=estimateMaskEdgeColor(imageData,alpha,width,height,{threshold});
 const surfaceIndexCount=surfaceIndices.length,sideIndexCount=sideIndices.length;
 const topologyAudit=auditClosedTriangleGeometry(positions,indices);
 if(!topologyAudit.closed)throw new Error('Photo mesh is not watertight: '+topologyAudit.boundaryEdges+' boundary edges, '+topologyAudit.nonManifoldEdges+' non-manifold edges.');
 return {positions,uvs,indices,vertexCount:positions.length/3,triangleCount:indices.length/3,gridWidth:cols,gridHeight:rows,occupiedCells,depthRange:{min:lo,max:hi},bounds:{minX,minY,maxX,maxY},topologyAudit,smoothing:{passes:2,strength:.34,method:'edge-preserving-relief-height-and-shared-normal-smoothing'},edgeColor,surfaceIndexCount,sideIndexStart:surfaceIndexCount,sideIndexCount};
}
export function createReliefMaskMesh(BABYLON,scene,imageData,options){
 const data=buildReliefMaskGeometry(imageData,options.alpha,options.width,options.height,options),mesh=new BABYLON.Mesh(options.name||'Photo-derived relief solid',scene),vd=new BABYLON.VertexData();
 vd.positions=data.positions;vd.indices=data.indices;vd.uvs=data.uvs;vd.normals=[];
 BABYLON.VertexData.ComputeNormals(vd.positions,vd.indices,vd.normals);vd.applyToMesh(mesh,true);
 mesh.metadata={worldForge:{kind:'photo-derived-relief-solid',vertexCount:data.vertexCount,triangleCount:data.triangleCount,gridWidth:data.gridWidth,gridHeight:data.gridHeight,occupiedCells:data.occupiedCells,depthEstimate:'edge-aware-image-heuristic',surfaceSmoothing:'edge-preserving-height-relaxation+shared-vertex-normals',topologyAudit:data.topologyAudit,smoothing:data.smoothing,edgeColor:data.edgeColor,sideMaterial:'sampled-mask-edge-colour'}};
 return {mesh,geometry:data};
}


/**
 * Partitions a foreground mask into connected photo-colour regions.
 * These are image regions, not semantic object labels (e.g. "wheel" or "handle").
 * Every foreground pixel is retained; excess/small regions merge into the
 * closest colour cluster so the resulting meshes do not develop segmentation gaps.
 */
export function extractColorRegions(imageData,alpha,width,height,{threshold=46,minArea=12,maxRegions=12}={}){
 if(!imageData?.data||imageData.width!==width||imageData.height!==height||imageData.data.length!==width*height*4)throw new TypeError('Размер фотографии не совпадает с маской цветовых областей.');
 if(!(alpha instanceof Uint8Array||alpha instanceof Uint8ClampedArray)||alpha.length!==width*height)throw new TypeError('Некорректная альфа-маска цветовых областей.');
 if(!finite(threshold)||threshold<0||!finite(minArea)||minArea<1||!finite(maxRegions)||maxRegions<1)throw new RangeError('Параметры разделения областей заданы неверно.');
 const n=width*height,labels=new Int32Array(n);labels.fill(-1);const queue=new Int32Array(n),regions=[];
 const colorAt=i=>{const p=i*4;return [imageData.data[p],imageData.data[p+1],imageData.data[p+2]]};
 const dist2=(a,b)=>{const r=a[0]-b[0],g=a[1]-b[1],bl=a[2]-b[2];return r*r+g*g+bl*bl};
 const limit=threshold*threshold;
 for(let seed=0;seed<n;seed++){
  if(alpha[seed]<128||labels[seed]!==-1)continue;
  const id=regions.length,base=colorAt(seed);let head=0,tail=0,minX=width,minY=height,maxX=0,maxY=0,sumR=0,sumG=0,sumB=0;
  queue[tail++]=seed;labels[seed]=id;
  while(head<tail){
   const i=queue[head++],x=i%width,y=Math.floor(i/width),p=i*4;sumR+=imageData.data[p];sumG+=imageData.data[p+1];sumB+=imageData.data[p+2];minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x+1);maxY=Math.max(maxY,y+1);
   const neighbors=[x>0?i-1:-1,x+1<width?i+1:-1,y>0?i-width:-1,y+1<height?i+width:-1];
   for(const j of neighbors)if(j>=0&&labels[j]===-1&&alpha[j]>=128&&dist2(colorAt(j),base)<=limit){labels[j]=id;queue[tail++]=j}
  }
  regions.push({id,area:tail,bounds:{minX,minY,maxX,maxY},meanColor:[sumR/tail,sumG/tail,sumB/tail]});
 }
 if(!regions.length)return [];
 const parent=regions.map((_,i)=>i),find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x]}return x};
 const merge=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[a]=b};
 const active=new Set(regions.map((_,i)=>i));
 const target=Math.max(1,Math.floor(maxRegions));
 const adjacency=new Map();
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x,a=labels[i];if(a<0)continue;if(x+1<width){const b=labels[i+1];if(b>=0&&a!==b){const k=a+','+b;adjacency.set(k,(adjacency.get(k)||0)+1)}}if(y+1<height){const b=labels[i+width];if(b>=0&&a!==b){const k=a+','+b;adjacency.set(k,(adjacency.get(k)||0)+1)}}}
 const boundary=new Map();for(const [key,count] of adjacency){const [a,b]=key.split(',').map(Number);const k=a+','+b;boundary.set(k,count)}
 const mergeCandidate=id=>{
  const source=regions[id];let best=-1,bestScore=Infinity;
  for(const other of active){if(other===id)continue;const a=source.meanColor,b=regions[other].meanColor,score=dist2(a,b);if(score<bestScore){bestScore=score;best=other}}
  if(best>=0){merge(id,best);active.delete(id)}
 };
 for(const r of [...regions].sort((a,b)=>a.area-b.area))if(active.has(r.id)&&(r.area<minArea||active.size>target))mergeCandidate(r.id);
 const groups=new Map();
 for(let i=0;i<n;i++)if(labels[i]>=0){const root=find(labels[i]);let g=groups.get(root);if(!g){g={area:0,minX:width,minY:height,maxX:0,maxY:0,mask:new Uint8Array(n),sumR:0,sumG:0,sumB:0};groups.set(root,g)}g.mask[i]=255;g.area++;const x=i%width,y=Math.floor(i/width),p=i*4;g.minX=Math.min(g.minX,x);g.minY=Math.min(g.minY,y);g.maxX=Math.max(g.maxX,x+1);g.maxY=Math.max(g.maxY,y+1);g.sumR+=imageData.data[p];g.sumG+=imageData.data[p+1];g.sumB+=imageData.data[p+2]}
 return [...groups.values()].map((g,index)=>({id:index,area:g.area,bounds:{minX:g.minX,minY:g.minY,maxX:g.maxX,maxY:g.maxY},mask:g.mask,meanColor:[g.sumR/g.area,g.sumG/g.area,g.sumB/g.area]})).sort((a,b)=>b.area-a.area);
}


/**
 * Describes a binary image region using measurable silhouette geometry.
 * Labels are shape classes, never semantic guesses about the real-world object.
 */
export function analyzeMaskPart(mask,width,height,{threshold=128}={}){
 if(!(mask instanceof Uint8Array||mask instanceof Uint8ClampedArray)||mask.length!==width*height)throw new TypeError('Некорректная маска геометрии детали.');
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw new RangeError('Размеры маски должны быть положительными целыми числами.');
 let area=0,minX=width,minY=height,maxX=0,maxY=0,sumX=0,sumY=0,perimeter=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;if(mask[i]<threshold)continue;area++;sumX+=x+.5;sumY+=y+.5;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x+1);maxY=Math.max(maxY,y+1);
  if(x===0||mask[i-1]<threshold)perimeter++;if(x===width-1||mask[i+1]<threshold)perimeter++;if(y===0||mask[i-width]<threshold)perimeter++;if(y===height-1||mask[i+width]<threshold)perimeter++;
 }
 if(!area)return {kind:'empty',confidence:1,area:0,perimeter:0};
 const cx=sumX/area,cy=sumY/area;let xx=0,yy=0,xy=0;
 for(let y=minY;y<maxY;y++)for(let x=minX;x<maxX;x++){if(mask[y*width+x]<threshold)continue;const dx=x+.5-cx,dy=y+.5-cy;xx+=dx*dx;yy+=dy*dy;xy+=dx*dy}
 xx/=area;yy/=area;xy/=area;
 const trace=xx+yy,disc=Math.sqrt(Math.max(0,(xx-yy)*(xx-yy)+4*xy*xy)),major=Math.max(1e-9,(trace+disc)/2),minor=Math.max(1e-9,(trace-disc)/2),aspect=Math.sqrt(major/minor),angle=.5*Math.atan2(2*xy,xx-yy);
 const bw=maxX-minX,bh=maxY-minY,fill=area/(bw*bh),circularity=perimeter?Math.min(1,4*Math.PI*area/(perimeter*perimeter)):0;
 let kind='irregular',confidence=.35;
 if(circularity>=.55&&aspect<1.35){kind='round';confidence=Math.min(.95,.5+circularity*.35+(1-Math.min(1,Math.abs(1-aspect)))*.1)}
 else if(aspect>=2.4){kind='elongated';confidence=Math.min(.95,.5+Math.min(.45,(aspect-2.4)*.12))}
 else if(fill>=.72&&aspect<1.8){kind='block-like';confidence=Math.min(.9,.5+fill*.4)}
 else confidence=Math.min(.75,.35+fill*.25);
 return {kind,confidence,area,perimeter,bounds:{minX,minY,maxX,maxY},centroid:{x:cx,y:cy},aspectRatio:aspect,circularity,fillRatio:fill,orientationRadians:angle,orientationDegrees:angle*180/Math.PI};
}


/** Fits simple 2D primitive silhouettes to a binary mask; scores are IoU, not semantic confidence. */
export function fitMaskPrimitive(mask,width,height,{threshold=128}={}){
 const analysis=analyzeMaskPart(mask,width,height,{threshold});
 if(analysis.kind==='empty')return {type:'none',iou:1,confidence:1};
 const {centroid,bounds,orientationRadians}=analysis,cos=Math.cos(orientationRadians),sin=Math.sin(orientationRadians);
 let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity;
 for(let y=bounds.minY;y<bounds.maxY;y++)for(let x=bounds.minX;x<bounds.maxX;x++)if(mask[y*width+x]>=threshold){const dx=x+.5-centroid.x,dy=y+.5-centroid.y,u=dx*cos+dy*sin,v=-dx*sin+dy*cos;minU=Math.min(minU,u);maxU=Math.max(maxU,u);minV=Math.min(minV,v);maxV=Math.max(maxV,v)}
 const halfU=Math.max(1e-6,(maxU-minU)/2),halfV=Math.max(1e-6,(maxV-minV)/2);
 const candidates=[{type:'ellipse',inside:(u,v)=>(u/halfU)**2+(v/halfV)**2<=1},{type:'oriented-box',inside:(u,v)=>Math.abs(u)<=halfU&&Math.abs(v)<=halfV}];
 const radius=Math.min(halfU,halfV),straight=Math.max(0,halfU-halfV);
 candidates.push({type:'capsule',inside:(u,v)=>{const q=Math.max(-straight,Math.min(straight,u));return (u-q)**2+v*v<=radius*radius}});
 let best=null;
 for(const candidate of candidates){let intersection=0,union=0;
  for(let y=Math.max(0,Math.floor(centroid.y-halfU-halfV-2));y<Math.min(height,Math.ceil(centroid.y+halfU+halfV+2));y++)
   for(let x=Math.max(0,Math.floor(centroid.x-halfU-halfV-2));x<Math.min(width,Math.ceil(centroid.x+halfU+halfV+2));x++){
    const dx=x+.5-centroid.x,dy=y+.5-centroid.y,u=dx*cos+dy*sin,v=-dx*sin+dy*cos,pixel=mask[y*width+x]>=threshold,fit=candidate.inside(u,v);
    if(pixel&&fit)intersection++;if(pixel||fit)union++;
   }
  const iou=union?intersection/union:0;if(!best||iou>best.iou)best={type:candidate.type,iou};
 }
 return {...best,confidence:best.iou,center:centroid,dimensions:{major:halfU*2,minor:halfV*2},orientationRadians};
}


/** Builds a topology graph for segmented parts: contact edges, proximity and relative placement. */
export function analyzePartRelationships(masks,width,height,{nearDistance=3}={}){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw new RangeError('Размеры карты частей заданы неверно.');
 if(!Array.isArray(masks)||masks.some(mask=>!(mask instanceof Uint8Array||mask instanceof Uint8ClampedArray)||mask.length!==width*height))throw new TypeError('Маски частей имеют несовместимый размер.');
 if(!finite(nearDistance)||nearDistance<0)throw new RangeError('Порог близости должен быть неотрицательным.');
 const count=masks.length,labels=new Int16Array(width*height),stats=masks.map((mask,id)=>({id,area:0,sumX:0,sumY:0,minX:width,minY:height,maxX:0,maxY:0}));labels.fill(-1);
 for(let id=0;id<count;id++)for(let i=0;i<labels.length;i++)if(masks[id][i]>=128){if(labels[i]!==-1)throw new Error('Маски частей пересекаются: нарушена сегментация.');labels[i]=id;const s=stats[id],x=i%width,y=Math.floor(i/width);s.area++;s.sumX+=x+.5;s.sumY+=y+.5;s.minX=Math.min(s.minX,x);s.minY=Math.min(s.minY,y);s.maxX=Math.max(s.maxX,x+1);s.maxY=Math.max(s.maxY,y+1)}
 const contacts=new Map();
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x,a=labels[i];if(a<0)continue;for(const j of [x+1<width?i+1:-1,y+1<height?i+width:-1])if(j>=0){const b=labels[j];if(b>=0&&a!==b){const key=a<b?a+':'+b:b+':'+a;contacts.set(key,(contacts.get(key)||0)+1)}}}
 const edges=[];
 for(let a=0;a<count;a++)for(let b=a+1;b<count;b++){const A=stats[a],B=stats[b],dx=Math.max(0,A.minX-B.maxX,B.minX-A.maxX),dy=Math.max(0,A.minY-B.maxY,B.minY-A.maxY),gap=Math.hypot(dx,dy),sharedBoundary=contacts.get(a+':'+b)||0;
  if(sharedBoundary||gap<=nearDistance)edges.push({from:a,to:b,relation:sharedBoundary?'touching':'near',sharedBoundary,distance:gap,relativePosition:{x:(B.sumX/Math.max(1,B.area)-A.sumX/Math.max(1,A.area)),y:(B.sumY/Math.max(1,B.area)-A.sumY/Math.max(1,A.area))}});
 }
 return {parts:stats.map(s=>({id:s.id,area:s.area,centroid:s.area?{x:s.sumX/s.area,y:s.sumY/s.area}:null,bounds:{minX:s.minX,minY:s.minY,maxX:s.maxX,maxY:s.maxY}})),relationships:edges};
}


/** Only promote a fitted 2D primitive to a structural 3D support when its mask overlap is strong. */
export function isPrimitiveSupportEligible(fit,{minConfidence=.86}={}){
 if(!fit||!['ellipse','capsule','oriented-box'].includes(fit.type))return false;
 if(!finite(minConfidence)||minConfidence<0||minConfidence>1)throw new RangeError('Порог уверенности должен быть от 0 до 1.');
 return finite(fit.confidence)&&fit.confidence>=minConfidence&&fit.dimensions&&finite(fit.dimensions.major)&&finite(fit.dimensions.minor)&&fit.dimensions.major>0&&fit.dimensions.minor>0;
}


/** Connected groups of parts form transformable subassemblies; isolated parts remain their own groups. */
export function buildPartAssemblies(partCount,relationships){
 if(!Number.isInteger(partCount)||partCount<0)throw new RangeError('Количество частей должно быть неотрицательным целым числом.');
 if(!Array.isArray(relationships))throw new TypeError('Связи частей должны быть массивом.');
 const parent=Array.from({length:partCount},(_,i)=>i);
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x]}return x};
 for(const edge of relationships){
  if(!edge||!Number.isInteger(edge.from)||!Number.isInteger(edge.to)||edge.from<0||edge.to<0||edge.from>=partCount||edge.to>=partCount||edge.from===edge.to)throw new RangeError('Связь ссылается на неизвестную часть.');
  const a=find(edge.from),b=find(edge.to);if(a!==b)parent[b]=a;
 }
 const groups=new Map();
 for(let i=0;i<partCount;i++){const root=find(i);if(!groups.has(root))groups.set(root,[]);groups.get(root).push(i)}
 return [...groups.values()].sort((a,b)=>a[0]-b[0]).map((parts,index)=>({id:index,parts,connected:parts.length>1}));
}
