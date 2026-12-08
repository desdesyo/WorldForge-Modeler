const finite=Number.isFinite;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function seededRandom(seed=1){let state=(Number(seed)||1)>>>0;return()=>{state+=0x6D2B79F5;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const n=Math.hypot(...a)||1;return mul(a,1/n);};
function finishGeometry(positions,indices,extra={}){
 if(!positions.length||positions.length%3||!indices.length||indices.length%3)throw new Error('Natural asset generator produced incomplete triangle geometry.');
 for(const value of positions)if(!finite(value))throw new Error('Natural asset geometry contains a non-finite position.');
 const normals=Array(positions.length).fill(0),edges=new Map();let degenerateFaces=0,inconsistentEdges=0;
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  if(![a,b,c].every(v=>Number.isInteger(v)&&v>=0&&v<positions.length/3)||a===b||b===c||c===a)throw new Error('Natural asset generator produced invalid triangle indices.');
  const point=id=>[positions[id*3],positions[id*3+1],positions[id*3+2]],pa=point(a),pb=point(b),pc=point(c),n=cross(sub(pb,pa),sub(pc,pa)),length=Math.hypot(...n);
  if(length<1e-10){degenerateFaces++;continue;}
  for(const id of [a,b,c])for(let k=0;k<3;k++)normals[id*3+k]+=n[k];
  for(const [from,to] of [[a,b],[b,c],[c,a]]){const key=from<to?from+':'+to:to+':'+from,e=edges.get(key)||{count:0,direction:0};e.count++;e.direction+=from<to?1:-1;edges.set(key,e);}
 }
 for(let i=0;i<normals.length;i+=3){const n=Math.hypot(normals[i],normals[i+1],normals[i+2]);if(n>1e-10){normals[i]/=n;normals[i+1]/=n;normals[i+2]/=n;}else{normals[i]=0;normals[i+1]=1;normals[i+2]=0;}}
 const boundaryEdges=[...edges.values()].filter(e=>e.count===1).length,nonManifoldEdges=[...edges.values()].filter(e=>e.count>2).length;
 for(const e of edges.values())if(e.count===2&&e.direction!==0)inconsistentEdges++;
 let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<positions.length;i+=3)for(let k=0;k<3;k++){min[k]=Math.min(min[k],positions[i+k]);max[k]=Math.max(max[k],positions[i+k]);}
 const width=max[0]-min[0]||1,depth=max[2]-min[2]||1,uvs=[];for(let i=0;i<positions.length;i+=3)uvs.push((positions[i]-min[0])/width,(positions[i+2]-min[2])/depth);
 return {positions,indices,normals,uvs,bounds:{min,max},topology:{watertight:boundaryEdges===0&&nonManifoldEdges===0&&inconsistentEdges===0&&degenerateFaces===0,boundaryEdges,nonManifoldEdges,inconsistentEdges,degenerateFaces,vertexCount:positions.length/3,triangleCount:indices.length/3},...extra};
}
function normalizeVertex(v){return norm(v);}
function buildIcosphere(detail=2){
 const t=(1+Math.sqrt(5))/2,vertices=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(normalizeVertex);
 let faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
 for(let level=0;level<detail;level++){const cache=new Map(),mid=(a,b)=>{const key=a<b?a+':'+b:b+':'+a;if(cache.has(key))return cache.get(key);const index=vertices.length;vertices.push(normalizeVertex(mul(add(vertices[a],vertices[b]),.5)));cache.set(key,index);return index;},next=[];for(const [a,b,c] of faces){const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);next.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);}faces=next;}
 return {vertices,faces};
}
export function buildIrregularStoneGeometry({seed=1,size=1,detail=2,roughness=.2,aspect=[1,.72,.9]}={}){
 if(!finite(size)||size<=0||!Number.isInteger(detail)||detail<0||detail>4||!finite(roughness)||roughness<0||roughness>.45)throw new RangeError('Stone size/detail/roughness is invalid.');
 const random=seededRandom(seed),sphere=buildIcosphere(detail),positions=[];
 for(let i=0;i<sphere.vertices.length;i++){const v=sphere.vertices[i],noise=(random()-.5)*2,secondary=Math.sin((v[0]*17+v[1]*31+v[2]*23)+(Number(seed)||1))*.045,radial=size*(1+noise*roughness+secondary);positions.push(v[0]*radial*aspect[0],v[1]*radial*aspect[1],v[2]*radial*aspect[2]);}
 const indices=sphere.faces.flat();return finishGeometry(positions,indices,{category:'stone',expectedComponents:1,source:'icosphere-radial-displacement'});
}
function catmull(p0,p1,p2,p3,t){const t2=t*t,t3=t2*t;return p1.map((v,k)=>.5*((2*v)+(-p0[k]+p2[k])*t+(2*p0[k]-5*v+4*p2[k]-p3[k])*t2+(-p0[k]+3*v-3*p2[k]+p3[k])*t3));}
export function buildTaperedTubeGeometry({points=[[0,0,0],[.15,.12,.22],[.4,.18,.48],[.68,.3,.76],[.85,.42,1]],radius=.12,radialSegments=10,segmentsPerSpan=4,taper=.72,seed=1}={}){
 if(!Array.isArray(points)||points.length<2||points.some(p=>!Array.isArray(p)||p.length!==3||!p.every(finite))||!finite(radius)||radius<=0||!Number.isInteger(radialSegments)||radialSegments<5||radialSegments>32||!Number.isInteger(segmentsPerSpan)||segmentsPerSpan<1||!finite(taper)||taper<0||taper>1)throw new RangeError('Tapered tube parameters are invalid.');
 const path=[],spans=points.length-1;
 for(let i=0;i<spans;i++){const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)];for(let j=0;j<segmentsPerSpan;j++)path.push(catmull(p0,p1,p2,p3,j/segmentsPerSpan));}
 path.push(points.at(-1));
 const positions=[],indices=[],random=seededRandom(seed),rings=path.length;
 for(let i=0;i<rings;i++){
  const tangent=norm(sub(path[Math.min(rings-1,i+1)],path[Math.max(0,i-1)])),up=Math.abs(dot(tangent,[0,1,0]))>.92?[1,0,0]:[0,1,0],u=norm(cross(tangent,up)),v=norm(cross(tangent,u)),t=i/(rings-1),r=radius*Math.max(.08,1-t*taper)*(1+(random()-.5)*.08);
  for(let j=0;j<radialSegments;j++){const a=j/radialSegments*Math.PI*2,offset=add(mul(u,Math.cos(a)*r),mul(v,Math.sin(a)*r)),p=add(path[i],offset);positions.push(...p);}
 }
 for(let i=0;i<rings-1;i++)for(let j=0;j<radialSegments;j++){const a=i*radialSegments+j,d=i*radialSegments+(j+1)%radialSegments,b=(i+1)*radialSegments+j,c=(i+1)*radialSegments+(j+1)%radialSegments;indices.push(a,c,b,a,d,c);}
 const start=positions.length/3;positions.push(...path[0]);const end=positions.length/3;positions.push(...path.at(-1));
 for(let j=0;j<radialSegments;j++){const n=(j+1)%radialSegments;indices.push(start,n,j,end,(rings-1)*radialSegments+j,(rings-1)*radialSegments+n);}
 return finishGeometry(positions,indices,{category:'tube',expectedComponents:1,source:'catmull-rom-tapered-sweep'});
}
export function buildNaturalPatchGeometry({seed=1,radius=1,segments=24,rings=4,roughness=.08,sampleHeight=()=>0,center={x:0,z:0},heightOffset=.025}={}){
 if(!finite(radius)||radius<=0||!Number.isInteger(segments)||segments<8||segments>64||!Number.isInteger(rings)||rings<1||rings>8||!finite(roughness)||roughness<0||typeof sampleHeight!=='function')throw new RangeError('Natural patch parameters are invalid.');
 const random=seededRandom(seed),positions=[center.x,sampleHeight(center.x,center.z)+heightOffset,center.z],indices=[];
 for(let ring=1;ring<=rings;ring++){const r=radius*ring/rings;for(let j=0;j<segments;j++){const a=j/segments*Math.PI*2,noise=(random()-.5)*roughness*2,x=center.x+Math.cos(a)*r*(1+(random()-.5)*.1),z=center.z+Math.sin(a)*r*(1+(random()-.5)*.1),y=sampleHeight(x,z)+heightOffset+noise;positions.push(x,y,z);}}
 for(let j=0;j<segments;j++){const a=1+j,b=1+(j+1)%segments;indices.push(0,b,a);}
 for(let ring=0;ring<rings-1;ring++)for(let j=0;j<segments;j++){const a=1+ring*segments+j,b=1+ring*segments+(j+1)%segments,c=1+(ring+1)*segments+(j+1)%segments,d=1+(ring+1)*segments+j;indices.push(a,b,c,a,c,d);}
 return finishGeometry(positions,indices,{category:'patch',expectedComponents:1,source:'conformal-radial-patch'});
}
export function buildGrassTuftGeometry({seed=1,blades=14,height=.8,width=.055,spread=.28,segments=5}={}){
 if(!Number.isInteger(blades)||blades<3||blades>64||!finite(height)||height<=0||!finite(width)||width<=0||!finite(spread)||spread<=0||!Number.isInteger(segments)||segments<2||segments>12)throw new RangeError('Grass tuft parameters are invalid.');
 const random=seededRandom(seed),positions=[],indices=[];
 for(let blade=0;blade<blades;blade++){
  const angle=random()*Math.PI*2,baseR=Math.sqrt(random())*spread*.25,dx=Math.cos(angle),dz=Math.sin(angle),h=height*(.55+random()*.75),lean=spread*(.35+random()*.9),w=width*(.55+random()*.8),twist=(random()-.5)*.7,start=positions.length/3;
  for(let k=0;k<=segments;k++){
   const t=k/segments,bend=lean*(.22*t+.78*t*t),sway=Math.sin(t*Math.PI)*lean*.12,centerX=dx*(baseR+bend)-dz*sway,centerZ=dz*(baseR+bend)+dx*sway,centerY=h*(t-.16*t*t),half=w*Math.pow(1-t,.78)+.0005,rot=angle+Math.PI/2+twist*t,sideX=Math.cos(rot),sideZ=Math.sin(rot),camber=w*.24*Math.sin(Math.PI*t);
   positions.push(centerX-sideX*half,centerY,centerZ-sideZ*half,centerX,centerY+camber,centerZ,centerX+sideX*half,centerY,centerZ+sideZ*half);
  }
  for(let k=0;k<segments;k++){
   const a=start+k*3,b=a+3;
   indices.push(a,b,a+1,a+1,b,b+1,a+1,b+1,a+2,a+2,b+1,b+2);
  }
 }
 return finishGeometry(positions,indices,{category:'grass',expectedComponents:blades,source:'curved-cupped-ribbon-blades'});
}
export function buildForestLitterGeometry({seed=1,size=1.5,segments=8,leafRidges=7}={}){
 if(!finite(size)||size<=0||!Number.isInteger(segments)||segments<4||segments>24||!Number.isInteger(leafRidges)||leafRidges<2||leafRidges>24)throw new RangeError('Forest litter parameters are invalid.');
 const random=seededRandom(seed),positions=[],indices=[],across=4;
 for(let leafIndex=0;leafIndex<leafRidges;leafIndex++){
  const cx=(random()-.5)*size*.72,cz=(random()-.5)*size*.72,angle=random()*Math.PI*2,length=size*(.2+random()*.22),width=size*(.055+random()*.045),height=.035+random()*.055,curl=(random()-.5)*.045,start=positions.length/3,dirX=Math.cos(angle),dirZ=Math.sin(angle),sideX=-dirZ,sideZ=dirX;
  for(let row=0;row<=segments;row++){
   const t=row/segments,along=(t-.5)*length,shape=.045+.955*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.72),half=width*shape;
   for(let col=0;col<=across;col++){
    const u=col/across*2-1,x=cx+dirX*along+sideX*u*half,z=cz+dirZ*along+sideZ*u*half;
    const ridge=height*Math.sin(Math.PI*t)*(1-u*u),edgeCurl=curl*u*u*Math.sin(Math.PI*t),wave=Math.sin(t*Math.PI*3+leafIndex*.7)*.008;
    positions.push(x,.012+ridge+edgeCurl+wave,z);
   }
  }
  for(let row=0;row<segments;row++)for(let col=0;col<across;col++){
   const a=start+row*(across+1)+col,b=a+1,d=a+across+1,e=d+1;
   indices.push(a,d,b,b,d,e);
  }
 }
 return finishGeometry(positions,indices,{category:'forest-litter',expectedComponents:leafRidges,source:'individual-curled-leaf-blades'});
}
export function buildErosionOrTrailGeometry({seed=1,points=[[-5,0,0],[0,0,0],[5,0,0]],width=1.5,depth=.18,segments=16,across=8,sampleHeight=()=>0,trail=false}={}){
 if(!Array.isArray(points)||points.length<2||points.some(p=>!Array.isArray(p)||p.length!==3||!p.every(finite))||!finite(width)||width<=0||!finite(depth)||depth<0||!Number.isInteger(segments)||segments<2||!Number.isInteger(across)||across<2||typeof sampleHeight!=='function')throw new RangeError('Erosion/trail parameters are invalid.');
 const positions=[],indices=[],lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][2]-points[i-1][2]));const total=lengths.at(-1)||1;
 const samplePath=t=>{const d=t*total;let i=0;while(i<lengths.length-2&&lengths[i+1]<d)i++;const f=(d-lengths[i])/(lengths[i+1]-lengths[i]||1);return points[i].map((v,k)=>v+(points[i+1][k]-v)*f);};
 for(let i=0;i<=segments;i++){const t=i/segments,p=samplePath(t),before=samplePath(Math.max(0,t-.002)),after=samplePath(Math.min(1,t+.002)),tangent=norm([after[0]-before[0],0,after[2]-before[2]]),side=[-tangent[2],0,tangent[0]];
  for(let j=0;j<=across;j++){const u=j/across*2-1,edge=Math.abs(u),x=p[0]+side[0]*u*width/2,z=p[2]+side[2]*u*width/2,profile=trail ? .08+.92*Math.pow(edge,2) : .15+.85*Math.pow(edge,1.6),y=sampleHeight(x,z)-depth*profile+(trail?0:Math.sin((t*13+seed)*Math.PI)*.012);positions.push(x,y,z);}
 }
 for(let i=0;i<segments;i++)for(let j=0;j<across;j++){const a=i*(across+1)+j,b=a+1,c=b+across+1,d=a+across+1;indices.push(a,b,c,a,c,d);}
 return finishGeometry(positions,indices,{category:trail?'trail':'erosion',expectedComponents:1,source:'sampled-terrain-corridor'});
}
const withCategory=(geometry,category)=>({...geometry,category});
export function buildNaturalAssetGeometry(category,options={}){
 switch(category){
  case 'stone':return buildIrregularStoneGeometry({...options,size:options.size||1});
  case 'root':{const size=options.size||1,points=options.points||[[0,.03,0],[.22,.04,.25],[.48,.02,.42],[.78,.03,.68],[1,.015,.8]].map(p=>p.map(v=>v*size));return withCategory(buildTaperedTubeGeometry({...options,points,radius:options.radius||.16*size,taper:options.taper??.68}),category);}
  case 'branch':{const size=options.size||1,points=options.points||[[0,0,0],[.12,.18,.08],[.32,.4,-.04],[.52,.68,.1],[.72,1,.02]].map(p=>p.map(v=>v*size));return withCategory(buildTaperedTubeGeometry({...options,points,radius:options.radius||.09*size,taper:options.taper??.82}),category);}
  case 'grass':{const size=options.size||1;return buildGrassTuftGeometry({...options,height:options.height||.8*size,width:options.width||.055*size,spread:options.spread||.28*size});}
  case 'forest-litter':return buildForestLitterGeometry({...options,size:options.size||1.5*(options.scale||1)});
  case 'moss':return withCategory(buildNaturalPatchGeometry({...options,radius:options.radius||.8*(options.size||1),roughness:options.roughness??.045}),category);
  case 'lichen':return withCategory(buildNaturalPatchGeometry({...options,radius:options.radius||.42*(options.size||1),roughness:options.roughness??.025,segments:options.segments||20}),category);
  case 'small-vegetation':{const size=options.size||1;return withCategory(buildGrassTuftGeometry({...options,blades:options.blades||22,height:options.height||1.1*size,width:options.width||.075*size,spread:options.spread||.42*size}),category);}
  case 'erosion':{const size=options.size||1,points=options.points||[[-5,0,0],[0,0,0],[5,0,0]].map(p=>p.map(v=>v*size));return buildErosionOrTrailGeometry({...options,points,width:options.width||1.5*size,depth:options.depth??.18*size,trail:false});}
  case 'trail':{const size=options.size||1,points=options.points||[[-5,0,0],[0,0,0],[5,0,0]].map(p=>p.map(v=>v*size));return buildErosionOrTrailGeometry({...options,points,width:options.width||1.5*size,trail:true,depth:options.depth??.035*size});}
  case 'rubble':return withCategory(buildIrregularStoneGeometry({...options,size:options.size||1,detail:options.detail??3,roughness:options.roughness??.36,aspect:options.aspect||[1.35,.7,1.1]}),category);
  default:throw new RangeError('Unsupported natural asset category: '+category);
 }
}
export function createNaturalAssetMesh(BABYLON,scene,category,options={}){
 if(!BABYLON?.Mesh||!BABYLON?.VertexData||!scene)throw new TypeError('Babylon Mesh, VertexData and Scene are required.');
 const geometry=buildNaturalAssetGeometry(category,options),mesh=new BABYLON.Mesh(options.name||('WorldForge '+category),scene),data=new BABYLON.VertexData();
 data.positions=geometry.positions;data.indices=geometry.indices;data.normals=geometry.normals;data.uvs=geometry.uvs;data.applyToMesh(mesh,true);
 mesh.isPickable=true;mesh.metadata={...(mesh.metadata||{}),worldForgeGeneratedAsset:true,worldForgeCategory:category,worldForgeNaturalAssetVersion:1,worldForgeExpectedComponents:geometry.expectedComponents,worldForgeTopology:geometry.topology};
 return {mesh,geometry};
}
