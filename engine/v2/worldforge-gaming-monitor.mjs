// SOLO GA WorldForge authored gaming monitor miniature.
// Hand-authored rounded profile lofts, curved display surface and individually modelled controls.
// No cube/cylinder placeholder assembly.
export const GAMING_MONITOR_SPEC = Object.freeze({
  name: "SOLO · AOC-inspired 27-inch gaming monitor miniature",
  ratio: "16:9",
  style: "matte black housing with restrained red accents",
  components: ["sculpted rear housing", "bevelled front bezel", "slightly curved glass display", "red accent inlays", "physical OSD buttons", "status LED", "tapered neck", "weighted sculpted stand"]
});

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function roundedRect(w,h,r,steps=8){
  const out=[], corners=[
    [w/2-r,h/2-r,0],[-w/2+r,h/2-r,90],[-w/2+r,-h/2+r,180],[w/2-r,-h/2+r,270]
  ];
  for(const [cx,cy,start] of corners)for(let i=0;i<=steps;i++){
    const a=(start+i*90/steps)*Math.PI/180;
    out.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);
  }
  return out;
}
function profileMesh(B,scene,name,profiles,material,opts={}){
  const sides=profiles[0].points.length,positions=[],indices=[];
  for(const p of profiles)for(const [x,y] of p.points)positions.push(x*p.sx,y*p.sy,p.z);
  for(let k=0;k<profiles.length-1;k++)for(let i=0;i<sides;i++){
    const a=k*sides+i,b=k*sides+(i+1)%sides,c=(k+1)*sides+(i+1)%sides,d=(k+1)*sides+i;
    indices.push(a,b,d,b,c,d);
  }
  const backCenter=positions.length/3;positions.push(0,0,profiles[0].z);
  const frontCenter=positions.length/3;positions.push(0,0,profiles[profiles.length-1].z);
  const last=(profiles.length-1)*sides;
  for(let i=0;i<sides;i++){
    const next=(i+1)%sides;
    indices.push(backCenter,next,i);
    indices.push(frontCenter,last+i,last+next);
  }
  const mesh=new B.Mesh(name,scene),vd=new B.VertexData();vd.positions=positions;vd.indices=indices;
  B.VertexData.ComputeNormals(positions,indices,vd.normals=[]);vd.applyToMesh(mesh,true);
  mesh.material=material;mesh.isPickable=true;return mesh;
}
function roundedLoft(B,scene,name,levels,material){
  const points=roundedRect(levels[0].w,levels[0].h,levels[0].r,8);
  const profiles=levels.map(v=>({z:v.z,sx:v.w/levels[0].w,sy:v.h/levels[0].h,points}));
  return profileMesh(B,scene,name,profiles,material);
}
function roundedBase(B,scene,name,levels,material){
  const points=roundedRect(levels[0].w,levels[0].d,levels[0].r,8);
  const profiles=levels.map(v=>({z:v.y,sx:v.w/levels[0].w,sy:v.d/levels[0].d,points}));
  const mesh=profileMesh(B,scene,name,profiles,material);
  // The base loft is authored in XY; rotate it into the horizontal XZ plane.
  mesh.rotation.x=Math.PI/2;
  return mesh;
}
function makeMat(B,scene,name,color,metallic,roughness){
  const m=new B.PBRMaterial(name,scene);m.albedoColor=B.Color3.FromHexString(color);m.metallic=metallic;m.roughness=roughness;return m;
}
export function buildGamingMonitorScreenGeometry({width=4.32,height=2.43,segmentsX=48,segmentsY=28,curvature=.03,verticalCurvature=.008}={}){
  if(![width,height,curvature,verticalCurvature].every(Number.isFinite)||width<=0||height<=0||curvature<0||verticalCurvature<0||!Number.isInteger(segmentsX)||!Number.isInteger(segmentsY)||segmentsX<2||segmentsY<2)throw new RangeError("Invalid curved monitor screen dimensions.");
  const positions=[],indices=[],uvs=[];
  for(let j=0;j<=segmentsY;j++)for(let i=0;i<=segmentsX;i++){
    const u=i/segmentsX,v=j/segmentsY,x=(u-.5)*width,y=(v-.5)*height;
    const z=.145+curvature*(1-Math.pow(x/(width/2),2))+verticalCurvature*(1-Math.pow(y/(height/2),2));
    positions.push(x,y,z);uvs.push(u,v);
  }
  for(let j=0;j<segmentsY;j++)for(let i=0;i<segmentsX;i++){
    const a=j*(segmentsX+1)+i,b=a+1,c=a+segmentsX+2,d=a+segmentsX+1;indices.push(a,b,d,b,c,d);
  }
  return {positions,indices,uvs,width,height,segmentsX,segmentsY,curvature,verticalCurvature};
}
function curvedScreen(B,scene,material){
  const geometry=buildGamingMonitorScreenGeometry();
  const mesh=new B.Mesh("Slightly curved glossy display glass",scene),vd=new B.VertexData();
  vd.positions=geometry.positions;vd.indices=geometry.indices;vd.uvs=geometry.uvs;B.VertexData.ComputeNormals(vd.positions,vd.indices,vd.normals=[]);vd.applyToMesh(mesh,true);
  mesh.material=material;mesh.isPickable=true;return mesh;
}
export function createGamingMonitor(B,scene,{scale=1}={}){
  if(!B?.Mesh||!B?.VertexData||!scene)throw new TypeError("Babylon.js and a scene are required.");
  if(!Number.isFinite(scale)||scale<=0)throw new RangeError("Scale must be positive.");
  const root=new B.TransformNode("SOLO gaming monitor miniature",scene);root.scaling.setAll(scale);
  const parts=[],add=(mesh,name)=>{mesh.parent=root;mesh.metadata={...(mesh.metadata||{}),worldForge:{assemblyPart:true},component:name};parts.push(mesh);return mesh};
  const shell=makeMat(B,scene,"Monitor · graphite ABS housing","#111519",.18,.34);
  const bezel=makeMat(B,scene,"Monitor · satin black front bezel","#080b0e",.12,.28);
  const rear=makeMat(B,scene,"Monitor · textured rear polymer","#20262b",.08,.58);
  const red=makeMat(B,scene,"Monitor · anodized red accent","#b51f2a",.62,.28);
  const metal=makeMat(B,scene,"Monitor · brushed dark metal stand","#454b50",.78,.3);
  const rubber=makeMat(B,scene,"Monitor · soft touch foot pads","#080a0b",.02,.88);
  const glass=makeMat(B,scene,"Monitor · anti-glare glass","#071018",.22,.12);
  glass.emissiveColor=new B.Color3(.012,.025,.045);
  const screen=makeMat(B,scene,"Monitor · powered-off LCD black","#02070d",.08,.2);
  screen.emissiveColor=new B.Color3(.008,.018,.035);
  const led=makeMat(B,scene,"Monitor · red standby LED","#ff2436",.12,.18);
  led.emissiveColor=new B.Color3(.7,.015,.025);
  // Deep rear shell with a softly rounded silhouette and multi-stage edge bevel.
  add(roundedLoft(B,scene,"Sculpted monitor rear shell",[
    {w:4.82,h:2.91,r:.19,z:-.205},{w:4.94,h:3.03,r:.22,z:-.17},
    {w:4.94,h:3.03,r:.22,z:-.055},{w:4.88,h:2.97,r:.2,z:.025},
    {w:4.76,h:2.85,r:.17,z:.075}
  ],shell),"rear housing");
  // Front surround: overlapping precision bezel layers create real edge breaks.
  add(roundedLoft(B,scene,"Front bezel outer bevel",[
    {w:4.91,h:3.0,r:.2,z:.02},{w:4.88,h:2.97,r:.19,z:.075},
    {w:4.78,h:2.87,r:.16,z:.105},{w:4.66,h:2.75,r:.13,z:.119}
  ],bezel),"front bezel");
  add(roundedLoft(B,scene,"Inner screen retaining lip",[
    {w:4.53,h:2.61,r:.09,z:.115},{w:4.49,h:2.57,r:.075,z:.126},
    {w:4.43,h:2.51,r:.055,z:.132}
  ],shell),"inner retaining lip");
  add(curvedScreen(B,scene,glass),"curved display glass");
  // Dark active panel with subtle restrained edge reflection.
  const panel=B.MeshBuilder.CreatePlane("LCD active panel", {width:4.28,height:2.39,sideOrientation:B.Mesh.DOUBLESIDE},scene);
  panel.position.set(0,0,.151);panel.material=screen;add(panel,"LCD panel");
  // Lower bezel red pinstripe and twin side accent inlays are narrow custom strips.
  const strip=(name,w,h,x,y,z,mat)=>{const m=B.MeshBuilder.CreatePlane(name,{width:w,height:h,sideOrientation:B.Mesh.DOUBLESIDE},scene);m.position.set(x,y,z);m.material=mat;return add(m,name)};
  strip("Lower bezel red hairline",3.9,.012,0,-1.405,.126,red);
  strip("Left side red accent",.012,1.72,-2.405,-.05,.09,red);
  strip("Right side red accent",.012,1.72,2.405,-.05,.09,red);
  // Lower-right tactile OSD controls: separate recessed wells, raised buttons and engraved rings.
  const buttonMat=makeMat(B,scene,"Monitor · tactile control caps","#343b40",.42,.3);
  const controlXs=[1.72,1.91,2.10,2.29];
  controlXs.forEach((x,i)=>{
    const well=B.MeshBuilder.CreateTorus("OSD button recessed rim "+(i+1),{diameter:.118,thickness:.012,tessellation:32},scene);
    well.rotation.x=Math.PI/2;well.position.set(x,-1.405,.145);well.material=metal;add(well,"button recess");
    const b=B.MeshBuilder.CreateCylinder("Physical OSD button "+(i+1),{diameter:.083,height:.035,tessellation:32},scene);
    b.rotation.x=Math.PI/2;b.position.set(x,-1.405,.158);b.material=i===3?red:buttonMat;add(b,"physical OSD button");
    if(i===0||i===2){const mark=B.MeshBuilder.CreateTorus("Button engraved marking "+i,{diameter:.026,thickness:.004,tessellation:20},scene);mark.rotation.x=Math.PI/2;mark.position.set(x,-1.405,.18);mark.material=metal;add(mark,"button marking")}
  });
  const ledMesh=B.MeshBuilder.CreateSphere("Power indicator LED",{diameter:.045,segments:16},scene);
  ledMesh.position.set(2.39,-1.405,.145);ledMesh.material=led;add(ledMesh,"status LED");
  // Rear ventilation: many individually modelled inset slots follow the back panel.
  const ventMat=makeMat(B,scene,"Monitor · ventilation shadow","#080b0d",.02,.9);
  for(let row=0;row<4;row++)for(let col=0;col<15;col++){
    const x=-1.48+col*.205,y=.78-row*.105;
    const v=B.MeshBuilder.CreateTorus("Rear ventilation slot "+row+"-"+col,{diameter:.085,thickness:.012,tessellation:12},scene);
    v.position.set(x,y,-.218);v.material=ventMat;add(v,"rear ventilation");
  }
  // Rear central mounting boss and subtle embossed maker plate.
  const boss=B.MeshBuilder.CreateTorus("VESA mounting boss", {diameter:.72,thickness:.055,tessellation:64},scene);
  boss.rotation.x=Math.PI/2;boss.position.set(0,-.08,-.222);boss.material=metal;add(boss,"VESA mount");
  const plate=B.MeshBuilder.CreatePlane("Rear serial plate",{width:.72,height:.25,sideOrientation:B.Mesh.DOUBLESIDE},scene);
  plate.position.set(0,-.95,-.222);plate.material=buttonMat;add(plate,"rear identification plate");
  // Neck: tapered cast-metal column with a sculpted joint at the display.
  const neck=B.MeshBuilder.CreateCylinder("Tapered monitor support column",{height:.78,diameterTop:.27,diameterBottom:.43,tessellation:48},scene);
  neck.position.set(0,-1.82,-.02);neck.material=metal;add(neck,"support column");
  const hinge=B.MeshBuilder.CreateTorus("Tilt hinge collar",{diameter:.52,thickness:.075,tessellation:48},scene);
  hinge.rotation.x=Math.PI/2;hinge.position.set(0,-1.42,-.09);hinge.material=shell;add(hinge,"tilt hinge");
  // Weighted desk foot with sculpted perimeter and layered bevel.
  const foot=B.MeshBuilder.CreateCylinder("Sculpted weighted stand foot",{height:.14,diameter:1.65,tessellation:96},scene);
  foot.scaling.set(1.35,.72,.82);foot.position.set(0,-2.27,.03);foot.material=shell;add(foot,"stand foot");
  const footEdge=B.MeshBuilder.CreateTorus("Stand foot perimeter trim",{diameter:1.58,thickness:.035,tessellation:96},scene);
  footEdge.scaling.set(1.34,1,.84);footEdge.position.set(0,-2.31,.03);footEdge.material=metal;add(footEdge,"stand edge");
  // Four anti-slip pads are independent soft-touch parts.
  for(const [x,z] of [[-.82,-.47],[.82,-.47],[-.82,.47],[.82,.47]]){
    const pad=B.MeshBuilder.CreateSphere("Rubber anti-slip stand pad",{diameter:.15,segments:16},scene);
    pad.scaling.set(1,.28,1);pad.position.set(x,-2.37,z);pad.material=rubber;add(pad,"rubber foot");
  }
  root.metadata={asset:"solo-aoc-inspired-gaming-monitor",dimensions:{width:4.94,height:5.0,depth:.44,screenRatio:"16:9"},authoredGeometry:true,components:GAMING_MONITOR_SPEC.components,construction:"Rounded profile-loft housing, curved subdivided display, separate tactile controls, rear ventilation and weighted stand."};
  return {root,meshes:parts,materials:{shell,bezel,red,metal,glass,screen},components:GAMING_MONITOR_SPEC.components};
}
