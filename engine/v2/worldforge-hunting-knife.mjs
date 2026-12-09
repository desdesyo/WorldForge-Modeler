// Authored standalone hunting-knife prop for WorldForge modeler evaluation.
// Separate mesh components, shaped blade geometry and a real helical woven wrap.
const finite = Number.isFinite;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
export function buildHuntingKnifeBladeGeometry() {
  const stations=[{y:0,w:.062},{y:.045,w:.092},{y:.14,w:.137},{y:.32,w:.166},{y:.55,w:.158},{y:.78,w:.132},{y:.98,w:.082},{y:1.12,w:.034}];
  const section=[[-1,.002],[-.68,.012],[0,.025],[.68,.012],[1,.002],[.68,-.012],[0,-.025],[-.68,-.012]];
  const positions=[],indices=[];
  for(const s of stations)for(const [x,z] of section)positions.push(x*s.w,s.y,z);
  const n=section.length;
  for(let r=0;r<stations.length-1;r++)for(let j=0;j<n;j++){const a=r*n+j,b=r*n+(j+1)%n,c=(r+1)*n+(j+1)%n,d=(r+1)*n+j;indices.push(a,b,d,b,c,d);}
  const apex=positions.length/3;positions.push(0,1.235,0);
  const last=(stations.length-1)*n;
  for(let j=0;j<n;j++)indices.push(last+j,last+(j+1)%n,apex);
  const base=positions.length/3;positions.push(0,0,0);
  for(let j=0;j<n;j++)indices.push(base,(j+1)%n,j);
  return {positions,indices,stationCount:stations.length,sectionCount:n};
}
export function buildHuntingKnifeWrapGeometry({turns=7.25,steps=520,width=.092,radius=.067,yMin=-.43,yMax=.225}={}) {
  if(!finite(turns)||turns<2||turns>16||!Number.isInteger(steps)||steps<80||steps>2000||!finite(width)||width<=0||!finite(radius)||radius<=0||!finite(yMin)||!finite(yMax)||yMax<=yMin)throw new RangeError("Hunting knife wrap parameters are invalid.");
  const across=12,positions=[],colors=[],uvs=[],indices=[];
  const handleProfile=[[-.53,.038],[-.49,.052],[-.40,.061],[-.25,.064],[-.08,.071],[.08,.067],[.19,.057],[.25,.049]];
  const radiusAt=y=>{for(let k=1;k<handleProfile.length;k++){const p=handleProfile[k-1],q=handleProfile[k];if(y<=q[0]){const t=clamp((y-p[0])/(q[0]-p[0]),0,1);return p[1]+(q[1]-p[1])*t;}}return handleProfile.at(-1)[1];};
  for(let i=0;i<=steps;i++){const t=i/steps,angle=t*turns*Math.PI*2,y=yMin+(yMax-yMin)*t,taper=.94+.06*Math.sin(Math.PI*t);
    for(let j=0;j<=across;j++){const u=j/across,side=(u-.5)*width*taper,baseRadius=radiusAt(y)+.006,a=angle+side/(baseRadius*taper),r=baseRadius+Math.cos(a*turns*.11)*.0012;
      positions.push(Math.cos(a)*r,y+Math.sin(a)*.0015,Math.sin(a)*r);
      const weave=(i%4===0?-.035:0)+(j%2===0?.018:-.018),lime=[.57,.79,.19],orange=[1,.31,.075];
      colors.push(clamp(lime[0]*(1-t)+orange[0]*t+weave,0,1),clamp(lime[1]*(1-t)+orange[1]*t+weave*.45,0,1),clamp(lime[2]*(1-t)+orange[2]*t+weave*.22,0,1),1);
      uvs.push(u*4,t*turns);
    }
  }
  const row=across+1;
  for(let i=0;i<steps;i++)for(let j=0;j<across;j++){const a=i*row+j,b=a+1,c=a+row+1,d=a+row;indices.push(a,b,d,b,c,d);}
  return {positions,indices,colors,uvs,steps,across,turns};
}
export function createHuntingKnife(B,scene) {
  if(!B?.Mesh||!B?.VertexData||!B?.MeshBuilder||!scene)throw new TypeError("Babylon.js and a scene are required.");
  const root=new B.TransformNode("WorldForge hunting knife · test asset",scene);
  root.metadata={worldForgeAssetRoot:true,worldForgeGeneratedAsset:true,worldForgeCategory:"authored-prop",modelId:"hunting-knife",assetVersion:1,source:"WorldForge authored geometry"};
  const meshes=[],materials={};
  const pbr=(name,color,metallic,roughness)=>{const m=new B.PBRMaterial(name,scene);m.albedoColor=B.Color3.FromHexString(color);m.metallic=metallic;m.roughness=roughness;materials[name]=m;return m;};
  const steel=pbr("Knife · satin stainless steel","#9daab4",.88,.29),spine=pbr("Knife · dark steel spine","#5e6c78",.82,.34),dark=pbr("Knife · dark walnut grip core","#30251e",.04,.78),brass=pbr("Knife · brushed brass fittings","#b58a45",.78,.31);
  const parent=(mesh,component)=>{mesh.parent=root;mesh.isPickable=true;mesh.metadata={...(mesh.metadata||{}),component,worldForgeComponent:true};meshes.push(mesh);return mesh;};
  const lathe=(name,profile,material,component)=>{const m=B.MeshBuilder.CreateLathe(name,{shape:profile.map(p=>new B.Vector3(p.r,p.y,0)),tessellation:64,sideOrientation:B.Mesh.DOUBLESIDE,cap:B.Mesh.CAP_ALL},scene);m.material=material;return parent(m,component);};
  const bladeData=buildHuntingKnifeBladeGeometry(),blade=new B.Mesh("Hunting blade · drop-point central ridge",scene),bladeVD=new B.VertexData();
  bladeVD.positions=bladeData.positions;bladeVD.indices=bladeData.indices;bladeVD.normals=[];B.VertexData.ComputeNormals(bladeVD.positions,bladeVD.indices,bladeVD.normals);
  bladeVD.uvs=bladeData.positions.reduce((a,v,i)=>{if(i%3===0){a.push(.5+v*2,bladeData.positions[i+1]/1.235);}return a;},[]);
  bladeVD.applyToMesh(blade,true);blade.position.y=.265;blade.material=steel;parent(blade,"blade");
  blade.metadata={...blade.metadata,profile:"tapered hunting drop-point",length:1.235,centerRidge:true};
  const spineMesh=B.MeshBuilder.CreateBox("Blade spine accent",{width:.012,height:.84,depth:.006},scene);spineMesh.position.set(0,.91,.018);spineMesh.material=spine;parent(spineMesh,"blade-spine");
  lathe("Ergonomic hunting handle core",[{r:.038,y:-.53},{r:.052,y:-.49},{r:.061,y:-.40},{r:.064,y:-.25},{r:.071,y:-.08},{r:.067,y:.08},{r:.057,y:.19},{r:.049,y:.25}],dark,"handle-core");
  const wrapData=buildHuntingKnifeWrapGeometry(),wrap=new B.Mesh("Spiral woven cloth handle wrap · lime to sunset orange",scene),wrapVD=new B.VertexData();
  wrapVD.positions=wrapData.positions;wrapVD.indices=wrapData.indices;wrapVD.colors=wrapData.colors;wrapVD.uvs=wrapData.uvs;wrapVD.normals=[];B.VertexData.ComputeNormals(wrapVD.positions,wrapVD.indices,wrapVD.normals);wrapVD.applyToMesh(wrap,true);
  const cloth=new B.PBRMaterial("Woven cloth · lime-to-orange sunset gradient",scene);cloth.albedoColor=B.Color3.White();cloth.metallic=0;cloth.roughness=.94;cloth.useVertexColors=true;cloth.backFaceCulling=false;
  wrap.material=cloth;parent(wrap,"woven-handle-wrap");wrap.metadata={...wrap.metadata,materialDescription:"woven fabric, lime green gradually blending into sunset orange",turns:wrapData.turns,weaveDetail:"alternating micro-thread vertex colour"};
  const guard=B.MeshBuilder.CreateTube("Curved finger guard",{path:[new B.Vector3(-.19,.30,0),new B.Vector3(-.16,.245,0),new B.Vector3(-.10,.225,0),new B.Vector3(0,.218,0),new B.Vector3(.10,.225,0),new B.Vector3(.16,.245,0),new B.Vector3(.19,.30,0)],radius:.018,tessellation:12,cap:B.Mesh.CAP_ALL},scene);guard.material=brass;parent(guard,"finger-guard");
  const bolster=B.MeshBuilder.CreateCylinder("Handle front bolster",{height:.055,diameter:.145,tessellation:48},scene);bolster.position.y=.255;bolster.material=brass;parent(bolster,"front-bolster");
  const pommel=B.MeshBuilder.CreateCylinder("Rounded butt cap",{height:.075,diameterTop:.125,diameterBottom:.105,tessellation:48},scene);pommel.position.y=-.535;pommel.material=brass;parent(pommel,"pommel");
  const pommelRing=B.MeshBuilder.CreateTorus("Pommel perimeter ring",{diameter:.12,thickness:.009,tessellation:48},scene);pommelRing.position.y=-.505;pommelRing.material=steel;parent(pommelRing,"pommel-detail");
  for(const [name,y] of [["Wrap start ferrule",-.438],["Wrap end ferrule",.218]]){const ring=B.MeshBuilder.CreateTorus(name,{diameter:.126,thickness:.006,tessellation:48},scene);ring.position.y=y;ring.material=brass;parent(ring,"handle-ferrule");}
  const vertices=meshes.reduce((n,m)=>n+(m.getTotalVertices?.()||0),0),triangles=meshes.reduce((n,m)=>n+Math.floor((m.getIndices?.()?.length||0)/3),0);
  const components=[{id:"blade",label:"Drop-point blade",mesh:blade},{id:"blade-spine",label:"Blade spine",mesh:spineMesh},{id:"handle-core",label:"Ergonomic handle core",mesh:meshes.find(m=>m.metadata?.component==="handle-core")},{id:"woven-handle-wrap",label:"Woven gradient wrap",mesh:wrap},{id:"finger-guard",label:"Finger guard",mesh:guard},{id:"front-bolster",label:"Front bolster",mesh:bolster},{id:"pommel",label:"Pommel",mesh:pommel},{id:"pommel-detail",label:"Pommel ring",mesh:pommelRing},{id:"handle-ferrules",label:"Wrap ferrules",mesh:meshes.filter(m=>m.metadata?.component==="handle-ferrule")}];
  const metadata={triangleCount:triangles,vertexCount:vertices,componentCount:components.length,materials:Object.keys(materials),assetType:"non-functional visual prop"};
  root.metadata={...root.metadata,worldForge:{modelId:"hunting-knife",name:"Охотничий нож · закатная тканевая обмотка",units:"metres",dimensions:{length:1.84,handleLength:.76,bladeLength:1.235},metadata}};
  return {root,meshes,components,materials,metadata,bladeGeometry:bladeData,wrapGeometry:wrapData};
}
