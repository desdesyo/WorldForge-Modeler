// WorldForge MP5A3 R4 — independent, non-functional visual game prop.
// Method: four-view orthographic-constrained reconstruction + authored hard-surface mesh.
// The supplied ArtStation sheet is the primary visual reference. Hidden surfaces remain inferred.
export const MP5A3_R4_ID = 'mp5a3-fourview-r4-20261202';
export const MP5A3_R4_REFERENCE = Object.freeze({
  url: 'https://cdnb.artstation.com/p/assets/images/images/017/583/053/large/evgeniy-ilnitskiy-11.jpg?1556574136',
  author: 'Evgeniy Ilnitskiy',
  source: 'ArtStation four-view reference sheet supplied by the user',
  license: 'Not verified; reference link only, original image is not redistributed',
  views: ['left', 'bottom', 'top', 'right'],
  viewNote: 'The second projection is the underside, not the rear.',
  method: 'orthographic-constrained authored reconstruction; not SfM/MVS',
  variant: 'fixed-stock MP5 reference variant as pictured; match source geometry rather than force a retractable A3 stock',
  functional: false
});
export const MP5A3_R4_ENVELOPE = Object.freeze({lengthMm:700,heightMm:230,widthMm:67});
const V = (x,y,z)=>[x,y,z];
const clone = p=>p.map(q=>[...q]);
const profile = (name, points, depth, material, bevel=0.002) => {
  // Closed bevelled prism. Supports concave silhouettes through ear-clipped caps.
  const rounded=[];
  for(let i=0;i<points.length;i++){const p=points[i],prev=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length],cut=.16;const a=[p[0]+(prev[0]-p[0])*cut,p[1]+(prev[1]-p[1])*cut],b=[p[0]+(next[0]-p[0])*cut,p[1]+(next[1]-p[1])*cut];for(let s=0;s<=3;s++){const t=s/3,u=1-t;rounded.push([u*u*a[0]+2*u*t*p[0]+t*t*b[0],u*u*a[1]+2*u*t*p[1]+t*t*b[1]])}}
  points=rounded;
  const n=points.length, positions=[], indices=[];
  const cx=points.reduce((s,p)=>s+p[0],0)/n, cy=points.reduce((s,p)=>s+p[1],0)/n;
  const b=Math.min(bevel,depth*.18),uvs=[];
  const rings=[[-depth/2,.975],[-depth/2+b,1],[depth/2-b,1],[depth/2,.975]];
  const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
  for(const [z,scale] of rings)for(const [x,y] of points){positions.push(cx+(x-cx)*scale,cy+(y-cy)*scale,z);uvs.push((x-minX)/(maxX-minX||1),(y-minY)/(maxY-minY||1))}
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const area2=points.reduce((s,p,i)=>{const q=points[(i+1)%n];return s+p[0]*q[1]-q[0]*p[1]},0);
  const sign=area2>=0?1:-1, remaining=[...Array(n).keys()], caps=[];
  const inside=(p,a,b,c)=>{const u=cross(a,b,p)*sign,v=cross(b,c,p)*sign,w=cross(c,a,p)*sign;return u>=-1e-10&&v>=-1e-10&&w>=-1e-10};
  let guard=0;
  while(remaining.length>3&&guard++<n*n){
    let clipped=false;
    for(let i=0;i<remaining.length;i++){
      const ia=remaining[(i+remaining.length-1)%remaining.length],ib=remaining[i],ic=remaining[(i+1)%remaining.length],a=points[ia],bb=points[ib],cc=points[ic];
      if(cross(a,bb,cc)*sign<=1e-10)continue;
      let contains=false;
      for(const ix of remaining){if(ix===ia||ix===ib||ix===ic)continue;if(inside(points[ix],a,bb,cc)){contains=true;break}}
      if(contains)continue;
      caps.push([ia,ib,ic]);remaining.splice(i,1);clipped=true;break;
    }
    if(!clipped)throw new Error('Cannot triangulate profile '+name);
  }
  if(remaining.length!==3)throw new Error('Incomplete profile triangulation '+name);
  caps.push(remaining);
  for(const [a,bb,cc] of caps){
    if(sign>0){indices.push(a,cc,bb,3*n+a,3*n+bb,3*n+cc)}
    else{indices.push(a,bb,cc,3*n+a,3*n+cc,3*n+bb)}
  }
  for(let r=0;r<3;r++)for(let i=0;i<n;i++){
    const j=(i+1)%n,a=r*n+i,bb=r*n+j,c=(r+1)*n+i,d=(r+1)*n+j;
    if(sign>0)indices.push(a,bb,c,bb,d,c);else indices.push(a,c,bb,bb,c,d);
  }
  return {name,material,positions,indices,uvs,vertexCount:positions.length/3,triangleCount:indices.length/3};
};
const P = [
  profile('handguard', [[-.333,.120],[-.326,.168],[-.314,.179],[-.190,.179],[-.177,.165],[-.177,.114],[-.190,.103],[-.316,.103]], .064, 'polymer', .003),
  profile('upper-receiver', [[-.158,.142],[-.151,.197],[-.127,.215],[.071,.215],[.116,.196],[.137,.157],[.113,.137],[-.117,.133]], .067, 'phosphate', .003),
  profile('upper-receiver-rail', [[-.119,.213],[-.110,.229],[.096,.229],[.111,.213]], .021, 'steel', .001),
  profile('lower-receiver', [[-.094,.137],[-.061,.148],[.089,.145],[.112,.122],[.098,.094],[.062,.083],[-.035,.084],[-.086,.103]], .060, 'polymer', .002),
    profile('magazine', [[-.035,.139],[-.075,.112],[-.124,.061],[-.145,.025],[-.126,.010],[-.098,.021],[-.046,.091],[.012,.139]], .031, 'magazine', .002),
  profile('magazine-floorplate', [[-.148,.026],[-.126,.009],[-.096,.020],[-.104,.030]], .035, 'steel', .001),
  profile('pistol-grip', [[.034,.101],[.078,.101],[.093,.061],[.115,.016],[.094,.000],[.060,.012],[.046,.056]], .040, 'polymer', .003),
  profile('fixed-stock-body', [[.105,.164],[.142,.170],[.198,.153],[.252,.126],[.309,.101],[.347,.091],[.366,.076],[.368,.033],[.357,.014],[.329,.016],[.281,.035],[.224,.066],[.164,.099],[.105,.113]], .060, 'polymer', .006),
  profile('fixed-stock-buttpad', [[.350,.078],[.365,.075],[.372,.064],[.372,.031],[.363,.015],[.349,.018],[.346,.033],[.351,.061]], .060, 'rubber', .002),
  profile('rear-sight-base', [[.091,.203],[.108,.222],[.137,.222],[.151,.204],[.143,.192],[.101,.192]], .034, 'steel', .0015),
  profile('front-sight-base', [[-.337,.147],[-.331,.177],[-.309,.177],[-.303,.147]], .028, 'steel', .0015),
  profile('charging-handle-support', [[-.181,.177],[-.171,.191],[-.145,.191],[-.137,.18],[-.148,.171]], .022, 'steel', .001),
  profile('trigger-guard-bridge', [[-.034,.101],[.038,.101],[.038,.092],[-.034,.092]], .006, 'steel', .001)
];
export const MP5A3_R4_PARTS = Object.freeze(P.map(p=>p.name));
export function buildMP5A3R4Geometry(){return {candidateId:MP5A3_R4_ID,parts:clone(P.map(p=>p.positions)),meshes:P.map(p=>({...p,positions:[...p.positions],indices:[...p.indices]})),manifest:{...MP5A3_R4_REFERENCE,envelopeMm:{...MP5A3_R4_ENVELOPE},parts:MP5A3_R4_PARTS,inferred:['receiver internal surfaces','hidden stock interfaces','unseen fasteners','opposite-side details not resolved by source sheet']}};}
export function auditMP5A3R4Geometry(g=buildMP5A3R4Geometry()){
 let vertices=0,triangles=0,boundaryEdges=0,nonManifoldEdges=0,invalid=0,degenerateFaces=0;
 for(const m of g.meshes){vertices+=m.vertexCount;triangles+=m.triangleCount;const edges=new Map();for(const x of m.positions)if(!Number.isFinite(x))invalid++;for(const i of m.indices)if(!Number.isInteger(i)||i<0||i>=m.vertexCount)invalid++;for(let i=0;i<m.indices.length;i+=3){const [a,b,c]=m.indices.slice(i,i+3);if(a===b||b===c||a===c){invalid++;continue}const p=m.positions,ux=p[b*3]-p[a*3],uy=p[b*3+1]-p[a*3+1],uz=p[b*3+2]-p[a*3+2],vx=p[c*3]-p[a*3],vy=p[c*3+1]-p[a*3+1],vz=p[c*3+2]-p[a*3+2];if(Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)<1e-12)degenerateFaces++;for(const [x,y] of [[a,b],[b,c],[c,a]]){const key=x<y?x+':'+y:y+':'+x;edges.set(key,(edges.get(key)||0)+1)}}for(const count of edges.values()){if(count===1)boundaryEdges++;else if(count!==2)nonManifoldEdges++;}}
 return {candidateId:g.candidateId,partCount:g.meshes.length,vertices,triangles,boundaryEdges,nonManifoldEdges,invalid,degenerateFaces,closedShells:boundaryEdges===0&&nonManifoldEdges===0&&invalid===0&&degenerateFaces===0};
}
export function createMP5A3R4Meshes(B,scene){
 const palette={phosphate:['#20272b',.72,.52],steel:['#343b40',.86,.34],polymer:['#171c20',.04,.86],magazine:['#252c30',.68,.55],rubber:['#101416',0,.95],recess:['#080b0d',.02,.94],redmark:['#a33b32',.12,.72],whitemark:['#d7d7ce',.05,.8]};
 const materials={};for(const [key,[hex,metallic,roughness]] of Object.entries(palette)){const m=new B.PBRMaterial('R4 '+key,scene);m.albedoColor=B.Color3.FromHexString(hex);m.metallic=metallic;m.roughness=roughness;materials[key]=m;}
 const grain=new B.DynamicTexture('polymer grain',{width:256,height:256},scene,false);{const ctx=grain.getContext(),img=ctx.createImageData(256,256);let seed=74123;for(let i=0;i<img.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const v=28+(seed&31);img.data[i]=v;img.data[i+1]=v;img.data[i+2]=v;img.data[i+3]=255}ctx.putImageData(img,0,0);grain.update();grain.wrapU=grain.wrapV=B.Texture.WRAP_ADDRESSMODE;grain.uScale=2.2;grain.vScale=2.2;materials.polymer.albedoTexture=grain;materials.polymer.albedoColor=B.Color3.White();}
 const root=new B.TransformNode('MP5A3 R4 four-view visual prop',scene),meshes=[];
 for(const part of P){const mesh=new B.Mesh(part.name,scene),data=new B.VertexData();data.positions=part.positions;data.indices=part.indices;data.uvs=part.uvs;data.normals=[];B.VertexData.ComputeNormals(data.positions,data.indices,data.normals);data.applyToMesh(mesh,true);mesh.material=materials[part.material];mesh.parent=root;mesh.metadata={candidateId:MP5A3_R4_ID,visualOnly:true};meshes.push(mesh);}
 const box=(name,pos,size,mat,rot=[0,0,0])=>{const m=B.MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2]},scene);m.position.set(...pos);m.rotation.set(...rot);m.material=materials[mat];m.parent=root;meshes.push(m);return m};
 const cyl=(name,pos,r,len,mat,axis='x',segments=32)=>{const m=B.MeshBuilder.CreateCylinder(name,{diameter:2*r,height:len,tessellation:segments},scene);m.position.set(...pos);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;m.material=materials[mat];m.parent=root;meshes.push(m);return m};
 const tube=(name,points,r,mat)=>{const path=points.map(p=>new B.Vector3(...p)),m=B.MeshBuilder.CreateTube(name,{path,radius:r,tessellation:12,cap:B.Mesh.CAP_ALL},scene);m.material=materials[mat];m.parent=root;meshes.push(m);return m};

 // Rounded polymer fore-end, cooling/grip rings, barrel and cocking tube.
 // The handguard is now a closed, contoured shell reconstructed from the four-view silhouette; no cylinder placeholder.
 for(let i=0;i<5;i++)cyl('handguard-grip-ring-'+i,[-.311+i*.009,.14,0],.032,.0025,'rubber');
 cyl('cocking-tube',[-.236,.183,0],.0105,.17,'steel');
 cyl('cocking-tube-cap',[-.151,.183,0],.012,.009,'steel');
 cyl('barrel-core',[-.246,.139,0],.0065,.205,'steel');
 cyl('muzzle-crown',[-.34,.139,0],.009,.012,'steel');
 cyl('front-sight-post',[-.318,.191,0],.0025,.031,'steel','y',16);
 tube('front-sight-hoop',[[-.329,.171,-.014],[-.329,.197,-.014],[-.329,.205,0],[-.329,.197,.014],[-.329,.171,.014]],.003,'steel');
 // Fixed stock: side seams, cheek contour and buttpad traction ribs.
 for(const z of [-.028,.028]){box('fixed-stock-cheek-seam-'+z,[.224,.124,z],[.105,.0018,.0015],'recess');for(let i=0;i<6;i++)box('fixed-stock-butt-rib-'+z+'-'+i,[.354,.014+i*.008,z],[.0015,.0014,.002],'steel');}
 // Upper receiver rail and transverse serrations, kept as distinct authored details.

 for(let i=0;i<13;i++)box('receiver-rail-notch-'+i,[-.103+i*.015,.230,0],[.004,.002,.018],'recess');
 // Rear diopter silhouette and protected aperture.
 cyl('rear-sight-drum',[.122,.222,0],.008,.032,'steel','z');
 cyl('rear-sight-aperture',[.122,.225,0],.004,.034,'recess','z');
 // Receiver visual details on both sides: recessed ejection-port panel, pin heads, selector discs.
 for(const z of [-.0345,.0345]){
  box('ejection-port-recess',[ -.012,.179,z],[.083,.018,.0018],'recess');
  box('ejection-port-cover',[ -.012,.187,z*1.015],[.074,.004,.002],'steel');
  for(const x of [-.112,-.067,.073,.112])cyl('receiver-pin-'+x+'-'+z,[x,.145,z],.0038,.0025,'steel','z',20);
  cyl('selector-hub-'+z,[.081,.109,z],.008,.002,'steel','z',24);
  for(let i=0;i<4;i++)box('selector-red-mark-'+z+'-'+i,[.049+i*.008,.092,z],[.0022,.012,.0012],'redmark');
  box('selector-white-mark-'+z,[.041,.088,z],[.009,.002,.0012],'whitemark');
  box('selector-lever-'+z,[.067,.118,z],[.027,.003,.002],'steel',[0,0,-.35]);
  box('grip-side-panel-'+z,[.077,.050,z*.57],[.027,.038,.0015],'recess');
 }
 // Handguard cooling grooves are shallow raised ribs, not placeholder cylinders.
 for(const z of [-.0315,.0315])for(let i=0;i<7;i++)box('handguard-rib-'+z+'-'+i,[-.289+i*.018,.139,z],[.003,.039,.0018],'recess');
 // Magazine stamped ribs and floorplate seam.
 const magRibs=[[-.137,.031],[-.128,.045],[-.114,.059],[-.096,.073],[-.075,.087],[-.055,.101]];
 for(const z of [-.0165,.0165])for(let i=0;i<magRibs.length;i++)box('magazine-rib-'+z+'-'+i,[magRibs[i][0],magRibs[i][1],z],[.022,.0016,.001],'steel');
 box('magazine-floorplate-seam',[-.001,.011,0],[.034,.0015,.033],'recess');
 // Grip texture panels and trigger guard (open loop).
 for(const z of [-.0205,.0205])for(let i=0;i<5;i++)box('grip-checkering-'+z+'-'+i,[.076,.030+i*.006,z],[.018,.0012,.001],'recess');
 tube('trigger-guard-loop',[[.038,.102,-.013],[.026,.078,-.013],[-.026,.078,-.013],[-.039,.096,-.013]],.0028,'steel');
 tube('trigger-guard-loop-right',[[.038,.102,.013],[.026,.078,.013],[-.026,.078,.013],[-.039,.096,.013]],.0028,'steel');
 tube('trigger-guard-side-rails',[[.038,.102,-.013],[.038,.102,.013]],.0028,'steel');
 tube('trigger-guard-rear-rail',[[-.039,.096,-.013],[-.039,.096,.013]],.0028,'steel');
 // Cocking handle, sling loops, and small external seams.
 cyl('cocking-handle-knob',[-.166,.191,0],.006,.018,'steel','z',20);
 tube('front-sling-loop',[[-.30,.118,-.029],[-.314,.106,-.029],[-.30,.094,-.029]],.0025,'steel');
 tube('rear-sling-loop',[[.326,.076,-.024],[.345,.067,-.024],[.349,.052,-.024],[.338,.043,-.024]],.0025,'steel');
 for(const z of [-.0305,.0305])box('receiver-seam-'+z,[-.01,.126,z],[.17,.0015,.001],'recess');
 root.metadata={candidateId:MP5A3_R4_ID,manifest:buildMP5A3R4Geometry().manifest,visualOnly:true};
 return {root,meshes,manifest:root.metadata.manifest,geometry:buildMP5A3R4Geometry()};
}
