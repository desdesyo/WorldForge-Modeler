// Domain authoring skills for WorldForge scenes.
// Produces real indexed meshes and typed scene/geometry commands; never mutates Babylon directly.
export const WORLD_FORGE_SCENE_SKILL_VERSION = "1.0.0";
export const WORLD_FORGE_SCENE_SKILL_IDS = Object.freeze([
  "architecture.shell", "interior.layout", "furniture.authoring", "lighting.authoring",
  "architecture.authoring", "environment.authoring", "low-rise.architecture",
  "environment.layout", "landscape.authoring", "street-furniture.authoring",
  "medieval.architecture", "worldbuilding.layout", "general.authoring"
]);

const MATERIAL = Object.freeze({
  concrete: { color: "#777b79", roughness: 0.92, metallic: 0 },
  plaster: { color: "#c5bca8", roughness: 0.88, metallic: 0 },
  wood: { color: "#765237", roughness: 0.84, metallic: 0 },
  darkWood: { color: "#3d3027", roughness: 0.8, metallic: 0 },
  roof: { color: "#4b4140", roughness: 0.86, metallic: 0 },
  glass: { color: "#38566a", roughness: 0.18, metallic: 0.08 },
  metal: { color: "#59636a", roughness: 0.48, metallic: 0.62 },
  grass: { color: "#526c3c", roughness: 0.98, metallic: 0 },
  path: { color: "#827967", roughness: 0.95, metallic: 0 },
  water: { color: "#315c75", roughness: 0.22, metallic: 0.12 },
  stone: { color: "#77736b", roughness: 0.94, metallic: 0 }
});
const finite = Number.isFinite;
const safeId = value => String(value).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 72) || "scene";
const add3 = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];

class SceneMeshAuthor {
  constructor(sceneId) { this.sceneId = sceneId; this.meshes = []; }
  mesh(name, positions, indices, material, position=[0,0,0], rotation=[0,0,0], conceptId="architecture.room", role="scene-part", inferred=true) {
    if (positions.length < 9 || positions.length % 3 || !positions.every(finite) ||
        indices.length < 3 || indices.length % 3 ||
        !indices.every(i => Number.isInteger(i) && i >= 0 && i < positions.length/3)) {
      throw new TypeError("Authoring skill produced invalid indexed geometry: " + name);
    }
    if (positions.length/3 > 20000 || indices.length/3 > 40000) throw new RangeError("Mesh exceeds WorldForge command limits: " + name);
    this.meshes.push({ name, positions, indices, material: { ...material }, position, rotation, conceptId, role, inferred });
  }
  box(name, size, center, material, options={}) {
    const [sx,sy,sz]=size, [cx,cy,cz]=center, x=sx/2,y=sy/2,z=sz/2;
    const positions=[-x,-y,-z, x,-y,-z, x,y,-z, -x,y,-z, -x,-y,z, x,-y,z, x,y,z, -x,y,z];
    const faces=[[4,5,6,7],[0,3,2,1],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]];
    const indices=[]; for(const f of faces) indices.push(f[0],f[1],f[2],f[0],f[2],f[3]);
    this.mesh(name,positions,indices,material,[cx,cy,cz],options.rotation||[0,0,0],options.conceptId||"architecture.wall",options.role||"architectural-panel",options.inferred!==false);
  }
  cylinder(name, radius, height, center, material, options={}) {
    const segments=options.segments||12, positions=[], indices=[];
    for(let ring=0;ring<2;ring++) for(let i=0;i<segments;i++){
      const angle=i/segments*Math.PI*2; positions.push(Math.cos(angle)*radius, (ring-.5)*height, Math.sin(angle)*radius);
    }
    const bottomCenter=positions.length/3;positions.push(0,-height/2,0);
    const topCenter=positions.length/3;positions.push(0,height/2,0);
    for(let i=0;i<segments;i++){
      const next=(i+1)%segments,b0=i,b1=next,t0=segments+i,t1=segments+next;
      indices.push(b0,b1,t0,b1,t1,t0);
      indices.push(bottomCenter,b1,b0,topCenter,t0,t1);
    }
    this.mesh(name,positions,indices,material,center,[0,0,0],options.conceptId||"environment.streetlight",options.role||"cylindrical-detail",options.inferred!==false);
  }
  roof(name,width,depth,wallTop,ridgeHeight,center,yaw,material,conceptId="architecture.house") {
    const angle=Math.atan2(ridgeHeight,width/2)*180/Math.PI;
    const length=Math.hypot(width/2,ridgeHeight);
    const offset=width/4;
    this.box(name+"_slope_L",[length,.22,depth+.35],[-offset,wallTop+ridgeHeight/2,0],material,{rotation:[0,0,angle],conceptId,role:"pitched-roof"});
    this.box(name+"_slope_R",[length,.22,depth+.35],[offset,wallTop+ridgeHeight/2,0],material,{rotation:[0,0,-angle],conceptId,role:"pitched-roof"});
    const left=this.meshes[this.meshes.length-2],right=this.meshes[this.meshes.length-1];
    const leftXZ=rotateXZ(-offset,0,yaw),rightXZ=rotateXZ(offset,0,yaw);
    left.position=[center[0]+leftXZ[0],center[1]+wallTop+ridgeHeight/2,center[2]+leftXZ[1]];
    right.position=[center[0]+rightXZ[0],center[1]+wallTop+ridgeHeight/2,center[2]+rightXZ[1]];
    left.rotation=[0,yaw,angle]; right.rotation=[0,yaw,-angle];
  }
}
function rotateXZ(x,z,yaw){const a=yaw*Math.PI/180;return [x*Math.cos(a)-z*Math.sin(a),x*Math.sin(a)+z*Math.cos(a)];}
function localPoint(center,x,y,z,yaw=0){const [rx,rz]=rotateXZ(x,z,yaw);return [center[0]+rx,center[1]+y,center[2]+rz];}
function addPanelX(a,name,width,height,thickness,center,material,opts={}) {
  const opening=opts.opening;
  if(!opening){a.box(name,[width,height,thickness],center,material,opts);return;}
  const [ow,oh]=opening, left=(width-ow)/2, bottom=(height-oh)/2;
  a.box(name+"_left",[left,height,thickness],[center[0]-(ow+left)/2,center[1],center[2]],material,opts);
  a.box(name+"_right",[left,height,thickness],[center[0]+(ow+left)/2,center[1],center[2]],material,opts);
  a.box(name+"_header",[ow,height-oh,thickness],[center[0],center[1]+oh/2,center[2]],material,opts);
  if(bottom>0) a.box(name+"_sill",[ow,bottom,thickness],[center[0],center[1]-height/2+bottom/2,center[2]],material,opts);
}
function addWindowFrame(a,name,center,width,height,depth=.12){
  const frame=MATERIAL.darkWood, glass=MATERIAL.glass, t=.09;
  a.box(name+"_glass",[width-t*2,height-t*2,.035],center,glass,{conceptId:"architecture.window",role:"glazing"});
  a.box(name+"_left",[t,height,depth],[center[0]-width/2+t/2,center[1],center[2]],frame,{conceptId:"architecture.window",role:"window-frame"});
  a.box(name+"_right",[t,height,depth],[center[0]+width/2-t/2,center[1],center[2]],frame,{conceptId:"architecture.window",role:"window-frame"});
  a.box(name+"_top",[width,t,depth],[center[0],center[1]+height/2-t/2,center[2]],frame,{conceptId:"architecture.window",role:"window-frame"});
  a.box(name+"_bottom",[width,t,depth],[center[0],center[1]-height/2+t/2,center[2]],frame,{conceptId:"architecture.window",role:"window-frame"});
}
function addBuilding(a,{name,center=[0,0,0],width=5,depth=4,height=3.1,yaw=0,wall=MATERIAL.plaster,roof=MATERIAL.roof,conceptId="architecture.house",door=true,windows=true,style="residential"}={}){
  const [x,y,z]=center,t=.22,doorW=1.05,doorH=2.15;
  const place=(lx,ly,lz)=>localPoint(center,lx,ly,lz,yaw);
  a.box(name+"_foundation",[width+.22,.22,depth+.22],place(0,.11,0),MATERIAL.stone,{rotation:[0,yaw,0],conceptId,role:"foundation"});
  a.box(name+"_floor",[width,.12,depth],place(0,.28,0),MATERIAL.wood,{rotation:[0,yaw,0],conceptId:"architecture.floor",role:"floor"});
  // Three solid sides and a front facade assembled around a real doorway opening.
  a.box(name+"_back_wall",[width,height,t],place(0,.22+height/2,-depth/2),wall,{rotation:[0,yaw,0],conceptId,role:"exterior-wall"});
  a.box(name+"_left_wall",[t,height,depth],place(-width/2,.22+height/2,0),wall,{rotation:[0,yaw,0],conceptId,role:"exterior-wall"});
  a.box(name+"_right_wall",[t,height,depth],place(width/2,.22+height/2,0),wall,{rotation:[0,yaw,0],conceptId,role:"exterior-wall"});
  addPanelX(a,name+"_front_facade",width,height,t,place(0,.22+height/2,depth/2),wall,{opening:door?[doorW,doorH]:null,rotation:[0,yaw,0],conceptId,role:"front-facade"});
  if(door){
    a.box(name+"_door",[doorW*.86,doorH*.94,.08],place(0,.22+doorH/2,depth/2+.03),MATERIAL.darkWood,{rotation:[0,yaw,0],conceptId:"architecture.door",role:"door-leaf"});
    a.box(name+"_door_header",[doorW+.22,.12,.12],place(0,.22+doorH+.06,depth/2+.02),MATERIAL.wood,{rotation:[0,yaw,0],conceptId:"architecture.door",role:"door-frame"});
  }
  if(windows){
    addWindowFrame(a,name+"_window_L",place(-width*.27,height*.59,depth/2+.025),.85,.85);
    addWindowFrame(a,name+"_window_R",place(width*.27,height*.59,depth/2+.025),.85,.85);
  }
  a.roof(name+"_roof",width+.5,depth+.5,.22+height,Math.max(1,width*.28),center,yaw,roof,conceptId);
  if(style==="tavern"){
    a.box(name+"_awning",[width*.68,.12,.8],place(0,2.1,depth/2+.42),MATERIAL.darkWood,{rotation:[0,yaw,0],conceptId,role:"awning"});
    a.cylinder(name+"_chimney",.22,1.3,place(width*.28,height+1.1,-depth*.2),MATERIAL.stone,{conceptId,role:"chimney"});
  } else if(style==="smithy"){
    a.cylinder(name+"_chimney",.28,1.8,place(-width*.25,height+1.2,-depth*.2),MATERIAL.stone,{conceptId,role:"forge-chimney"});
    a.box(name+"_forge",[.9,1.15,.85],place(-width*.25,.85,-depth*.1),MATERIAL.stone,{rotation:[0,yaw,0],conceptId,role:"forge-mass"});
  }
}
function addBookcase(a,name,center){
  const [x,y,z]=center,w=1.65,h=3.05,d=.42,t=.12;
  a.box(name+"_back",[w,h,t],[x,y+h/2,z-d/2],MATERIAL.darkWood,{conceptId:"architecture.bookcase",role:"bookcase-back"});
  a.box(name+"_left",[t,h,d],[x-w/2+t/2,y+h/2,z],MATERIAL.wood,{conceptId:"architecture.bookcase",role:"bookcase-side"});
  a.box(name+"_right",[t,h,d],[x+w/2-t/2,y+h/2,z],MATERIAL.wood,{conceptId:"architecture.bookcase",role:"bookcase-side"});
  for(let i=0;i<5;i++) a.box(name+"_shelf_"+i,[w,d,.1],[x,y+.16+i*(h-.25)/4,z],MATERIAL.wood,{conceptId:"architecture.bookcase",role:"bookcase-shelf"});
  for(let i=0;i<4;i++) a.box(name+"_book_"+i,[.18,.38,.28],[x-w*.28+i*.38,y+.38,z+.015],["#8b3d35","#38566a","#b18a4d","#53684b"].map(color=>({color,roughness:.8,metallic:0}))[i],{conceptId:"architecture.books",role:"book-spine"});
}
function addDesk(a,name,center){
  const [x,y,z]=center;
  a.box(name+"_top",[2.1,.14,1.05],[x,y+1.05,z],MATERIAL.wood,{conceptId:"architecture.table",role:"desk-top"});
  for(const [index,[dx,dz]] of [[-.88,-.38],[.88,-.38],[-.88,.38],[.88,.38]].entries()) a.box(name+"_leg_"+index,[.12,1.0,.12],[x+dx,y+.5,z+dz],MATERIAL.darkWood,{conceptId:"architecture.table",role:"desk-leg"});
}
function addChair(a,name,center){
  const [x,y,z]=center;
  a.box(name+"_seat",[.72,.13,.72],[x,y+.48,z],MATERIAL.wood,{conceptId:"architecture.chair",role:"seat"});
  a.box(name+"_back",[.72,.95,.12],[x,y+.96,z-.3],MATERIAL.darkWood,{conceptId:"architecture.chair",role:"backrest"});
  for(const [index,[dx,dz]] of [[-.28,-.28],[.28,-.28],[-.28,.28],[.28,.28]].entries()) a.box(name+"_leg_"+index,[.09,.48,.09],[x+dx,y+.24,z+dz],MATERIAL.darkWood,{conceptId:"architecture.chair",role:"leg"});
}
function addBench(a,name,center){
  const [x,y,z]=center;
  a.box(name+"_seat",[1.8,.14,.55],[x,y+.52,z],MATERIAL.wood,{conceptId:"environment.bench",role:"bench-seat"});
  a.box(name+"_back",[1.8,.7,.12],[x,y+.9,z-.22],MATERIAL.wood,{conceptId:"environment.bench",role:"bench-back"});
  for(const dx of [-.72,.72]) a.box(name+"_leg_"+(dx<0?"L":"R"),[.12,.5,.48],[x+dx,y+.25,z],MATERIAL.metal,{conceptId:"environment.bench",role:"bench-support"});
}
function addTree(a,name,center){
  a.cylinder(name+"_trunk",.2,2.2,[center[0],center[1]+1.1,center[2]],MATERIAL.wood,{conceptId:"environment.tree",role:"tree-trunk"});
  const [x,y,z]=center,positions=[0,1.9,0, -.85,.7,-.65, .85,.7,-.65, .85,.7,.65, -.85,.7,.65, 0,.7,-.9, 0,.7,.9];
  const indices=[0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,1,1,6,5,1,5,4,1,4,3,1,3,2,2,3,4,2,4,5,2,5,6];
  a.mesh(name+"_crown",positions,indices,MATERIAL.grass,[x,y+2,z],[0,0,0],"environment.tree","low-poly-canopy");
}
function addDeskLamp(a,name,center){
  const [x,y,z]=center;
  a.cylinder(name+"_base",.16,.07,[x,y+.035,z],MATERIAL.metal,{conceptId:"architecture.lamp",role:"lamp-base"});
  a.cylinder(name+"_stem",.035,.42,[x,y+.28,z],MATERIAL.metal,{conceptId:"architecture.lamp",role:"lamp-stem"});
  a.cylinder(name+"_shade",.2,.22,[x,y+.58,z],{color:"#c8ad78",roughness:.36,metallic:.08},{conceptId:"architecture.lamp",role:"lamp-shade"});
}
function addStreetlight(a,name,center){
  a.cylinder(name+"_pole",.07,3.8,[center[0],center[1]+1.9,center[2]],MATERIAL.metal,{conceptId:"environment.streetlight",role:"lamp-post"});
  a.box(name+"_head",[.5,.18,.38],[center[0],center[1]+3.85,center[2]],{color:"#d5bd83",roughness:.28,metallic:.12},{conceptId:"environment.streetlight",role:"lamp-head"});
}
function addPath(a,name,center,size){a.box(name,size,center,MATERIAL.path,{conceptId:"environment.path",role:"pedestrian-circulation"});}
function addFence(a,name,center,width,depth){
  const spacing=1.5;
  for(let x=-width/2;x<=width/2+.001;x+=spacing) a.box(name+"_post_"+Math.round((x+width/2)*10),[.14,1.2,.14],[center[0]+x,center[1]+.6,center[2]-depth/2],MATERIAL.wood,{conceptId:"environment.fence",role:"fence-post"});
  a.box(name+"_rail_top",[width, .12,.12],[center[0],center[1]+.95,center[2]-depth/2],MATERIAL.wood,{conceptId:"environment.fence",role:"fence-rail"});
  a.box(name+"_rail_low",[width,.12,.12],[center[0],center[1]+.42,center[2]-depth/2],MATERIAL.wood,{conceptId:"environment.fence",role:"fence-rail"});
}
function addLibrary(a){
  const w=14,d=10,h=4.8,t=.22;
  a.box("library_floor",[w,.24,d],[0,.12,0],MATERIAL.wood,{conceptId:"architecture.floor",role:"reading-floor"});
  // Enclosed room with an open-top inspection view and a genuine entrance opening.
  for(const [i,x] of [-4.3,0,4.3].entries()) addPanelX(a,"library_back_wall_window_"+i,4.3,h,t,[x,h/2,-d/2],MATERIAL.plaster,{opening:[1.7,1.9],conceptId:"architecture.wall",role:"window-wall"});
  a.box("library_back_wall_edge_L",[.55,h,t],[-6.725,h/2,-d/2],MATERIAL.plaster,{conceptId:"architecture.wall",role:"window-wall-edge"});
  a.box("library_back_wall_edge_R",[.55,h,t],[6.725,h/2,-d/2],MATERIAL.plaster,{conceptId:"architecture.wall",role:"window-wall-edge"});
  a.box("library_left_wall",[t,h,d],[-w/2,h/2,0],MATERIAL.plaster,{conceptId:"architecture.wall",role:"room-wall"});
  a.box("library_right_wall",[t,h,d],[w/2,h/2,0],MATERIAL.plaster,{conceptId:"architecture.wall",role:"room-wall"});
  addPanelX(a,"library_front_wall",w,h,t,[0,h/2,d/2],MATERIAL.plaster,{opening:[1.5,2.5],conceptId:"architecture.wall",role:"entry-wall"});
  for(const x of [-4.3,0,4.3]) addWindowFrame(a,"library_window_"+String(x).replace("-","m"),[x,3.0,-d/2+.13],1.7,1.9);
  for(const x of [-5.4,-2.8,2.8,5.4]) addBookcase(a,"library_shelf_"+String(x).replace("-","m"),[x,.24,-2.6]);
  for(const [i,p] of [[0,[-2.2,.24,1.0]],[1,[2.2,.24,1.0]],[2,[-2.2,.24,3.1]],[3,[2.2,.24,3.1]]]){
    addDesk(a,"library_desk_"+i,p);
    addChair(a,"library_chair_"+i,[p[0],p[1],p[2]+.95]);
    addChair(a,"library_chair_"+i+"_opposite",[p[0],p[1],p[2]-.95]);
  }
  for(const [i,p] of [[-2.2,.24,1.0],[2.2,.24,1.0],[-2.2,.24,3.1],[2.2,.24,3.1]].entries()) addDeskLamp(a,"library_desk_lamp_"+i,[p[0],p[1]+1.12,p[2]]);
}
function addCourtyard(a){
  const homes=[
    {name:"courtyard_house_north",center:[0,0,-9],yaw:0},
    {name:"courtyard_house_south",center:[0,0,9],yaw:180},
    {name:"courtyard_house_west",center:[-11,0,0],yaw:90},
    {name:"courtyard_house_east",center:[11,0,0],yaw:-90}
  ];
  a.box("courtyard_ground",[32,.2,28],[0,-.1,0],MATERIAL.grass,{conceptId:"environment.lawn",role:"shared-courtyard-ground"});
  for(const home of homes) addBuilding(a,{...home,width:6.4,depth:5.2,height:2.9,conceptId:"architecture.single-storey-building",wall:MATERIAL.plaster,roof:MATERIAL.roof});
  addPath(a,"courtyard_main_walk",[0,.035,0],[2.2,.07,13]);
  addPath(a,"courtyard_cross_walk",[0,.04,0],[18,.08,1.8]);
  for(const [i,p] of [[0,[-6,0,-5]],[1,[6,0,-5]],[2,[-6,0,5]],[3,[6,0,5]]]) addTree(a,"courtyard_tree_"+i,p);
  addBench(a,"courtyard_bench_west",[-3,0,1.6]); addBench(a,"courtyard_bench_east",[3,0,-1.6]);
  addStreetlight(a,"courtyard_light_north",[0,0,-3.8]); addStreetlight(a,"courtyard_light_south",[0,0,3.8]);
  addFence(a,"courtyard_fence_north",[0,0,0],28,0);
}
function resolveVillageSpatialLayout(workOrder){
  const positions={
    "environment.village":[0,0],"environment.square":[0,0],
    "architecture.tavern":[-8,-5],"architecture.smithy":[8,-5],
    "architecture.house":[0,11],"environment.road":[0,8],"environment.path":[0,8],
    "environment.river":[0,-19],"environment.bridge":[0,-19]
  };
  const checks=[];
  for(const relation of workOrder.relations||[]){
    const source=positions[relation.sourceConceptId],target=positions[relation.targetConceptId];
    if(!source||!target)return {passed:false,positions,checks,blockers:["No spatial layout rule for "+relation.sourceConceptId+" "+relation.type+" "+relation.targetConceptId]};
    const dx=source[0]-target[0],dz=source[1]-target[1],distance=Math.hypot(dx,dz);
    let passed=false;
    if(relation.type==="near")passed=distance<=12;
    else if(relation.type==="opposite")passed=dx*target[0]+dz*target[1]<0&&distance>=8;
    else if(relation.type==="behind")passed=relation.sourceConceptId==="environment.river"&&relation.targetConceptId==="environment.village"&&source[1]<target[1];
    else if(relation.type==="along")passed=relation.sourceConceptId==="architecture.house"&&relation.targetConceptId==="environment.road"&&Math.abs(source[1]-target[1])<=5;
    if(!passed)return {passed:false,positions,checks,blockers:["Registered village layout cannot prove relation "+relation.type+" between "+relation.sourceConceptId+" and "+relation.targetConceptId]};
    checks.push({type:relation.type,sourceConceptId:relation.sourceConceptId,targetConceptId:relation.targetConceptId,sourcePosition:[...source],targetPosition:[...target],distance});
  }
  return {passed:true,positions,checks,blockers:[]};
}
function addVillage(a,layout){
  const p=layout.positions;
  a.box("village_terrain",[54,.5,46],[0,-.25,0],MATERIAL.grass,{conceptId:"environment.village",role:"terrain"});
  a.box("village_square",[13,.16,11],[p["environment.square"][0],.08,p["environment.square"][1]],MATERIAL.stone,{conceptId:"environment.square",role:"central-square"});
  addPath(a,"village_main_road",[p["environment.road"][0],.03,p["environment.road"][1]],[4,.06,24]);
  addPath(a,"village_cross_road",[0,.035,0],[38,.07,3.2]);
  addBuilding(a,{name:"village_tavern",center:[p["architecture.tavern"][0],0,p["architecture.tavern"][1]],width:7.2,depth:6,height:3.6,yaw:0,wall:{color:"#9b7955",roughness:.88,metallic:0},roof:{color:"#533c32",roughness:.86,metallic:0},conceptId:"architecture.tavern",style:"tavern"});
  addBuilding(a,{name:"village_smithy",center:[p["architecture.smithy"][0],0,p["architecture.smithy"][1]],width:6.2,depth:5.5,height:3.3,yaw:0,wall:{color:"#77736a",roughness:.92,metallic:0},roof:{color:"#3f4142",roughness:.82,metallic:.08},conceptId:"architecture.smithy",style:"smithy"});
  addBuilding(a,{name:"village_house_west",center:[-13,0,9],width:5.5,depth:4.8,height:2.9,conceptId:"architecture.house"});
  addBuilding(a,{name:"village_house_east",center:[13,0,9],width:5.5,depth:4.8,height:2.9,conceptId:"architecture.house"});
  addBuilding(a,{name:"village_house_south",center:[0,0,15],width:5.8,depth:4.8,height:2.8,yaw:180,conceptId:"architecture.house"});
  a.box("village_river",[54,.24,3.6],[p["environment.river"][0],-.04,p["environment.river"][1]],MATERIAL.water,{conceptId:"environment.river",role:"river-water"});
  a.box("village_river_bank_north",[54,.2,.6],[0,-.02,p["environment.river"][1]-2],MATERIAL.stone,{conceptId:"environment.river",role:"river-bank"});
  a.box("village_river_bank_south",[54,.2,.6],[0,-.02,p["environment.river"][1]+2],MATERIAL.stone,{conceptId:"environment.river",role:"river-bank"});
  a.box("village_bridge_deck",[5,.35,5],[p["environment.bridge"][0],.18,p["environment.bridge"][1]],MATERIAL.wood,{conceptId:"environment.bridge",role:"bridge-deck"});
  for(const x of [-2,2]) for(const z of [p["environment.bridge"][1]-1.8,p["environment.bridge"][1]+1.8]) a.box("village_bridge_rail_"+x+"_"+z,[.12,.9,.12],[x,.75,z],MATERIAL.wood,{conceptId:"environment.bridge",role:"bridge-rail"});
  addTree(a,"village_tree_1",[-20,0,4]); addTree(a,"village_tree_2",[20,0,3]);
  addBench(a,"village_bench_1",[-3,0,3]); addStreetlight(a,"village_lantern_1",[3,0,3]);
}

export function compileWorldForgeSceneAuthoringPlan({ semanticInterpretation, workOrder, planId } = {}) {
  if (!semanticInterpretation?.scene || !workOrder || workOrder.status !== "ready_for_authoring") {
    return { status:"blocked", geometryGenerated:false, blockers:[...(workOrder?.blockers||[]),"A ready semantic scene work order is required."], commands:[] };
  }
  const sceneId=semanticInterpretation.scene.id;
  const supported=new Set(["scene.library","scene.residential-courtyard","scene.rpg-village"]);
  if(!supported.has(sceneId)) return {status:"blocked",geometryGenerated:false,blockers:["No registered scene compiler for "+sceneId+"."],commands:[]};
  const known=new Set(["architecture.reading-hall","architecture.bookcase","architecture.books","architecture.table","architecture.chair","architecture.lamp","architecture.window","architecture.wall","architecture.floor","architecture.ceiling","architecture.house","architecture.single-storey-building","environment.residential-courtyard","environment.path","environment.sidewalk","environment.road","environment.lawn","environment.tree","environment.bush","environment.bench","environment.playground","environment.fence","environment.streetlight","environment.bin","environment.square","environment.village","architecture.tavern","architecture.smithy","environment.well","environment.bridge","environment.river","environment.forest","environment.cave","architecture.castle","architecture.room"]);
  const unsupported=workOrder.tasks.filter(item=>item.authoringRequired&&!known.has(item.conceptId));
  if(unsupported.length) return {status:"blocked",geometryGenerated:false,blockers:unsupported.map(item=>"No authoring handler for "+item.conceptId),commands:[]};
  const spatialLayout=sceneId==="scene.rpg-village"?resolveVillageSpatialLayout(workOrder):{passed:true,positions:{},checks:[],blockers:[]};
  if(!spatialLayout.passed) return {status:"blocked",geometryGenerated:false,blockers:spatialLayout.blockers,commands:[]};
  const author=new SceneMeshAuthor(sceneId);
  if(sceneId==="scene.library") addLibrary(author);
  else if(sceneId==="scene.residential-courtyard") addCourtyard(author);
  else addVillage(author,spatialLayout);
  if(!author.meshes.length) return {status:"blocked",geometryGenerated:false,blockers:["Scene skill produced no geometry."],commands:[]};
  const rootId=safeId((planId||"worldforge-"+sceneId)+"-root");
  const commands=[{op:"SCENE.OBJECT.CREATE",objectId:rootId,name:semanticInterpretation.scene.label,parentId:null}];
  for(let i=0;i<author.meshes.length;i++){
    const mesh=author.meshes[i],objectId=safeId(rootId+"-object-"+i),componentId=safeId(rootId+"-component-"+i);
    commands.push({op:"SCENE.OBJECT.CREATE",objectId,name:mesh.name,parentId:rootId});
    commands.push({op:"GEOMETRY.CREATE_MESH",name:mesh.name,positions:mesh.positions,indices:mesh.indices,material:mesh.material,position:{x:mesh.position[0],y:mesh.position[1],z:mesh.position[2]},rotationDeg:{x:mesh.rotation[0],y:mesh.rotation[1],z:mesh.rotation[2]}});
    commands.push({op:"SCENE.COMPONENT.ATTACH",componentId,objectId,type:"mesh",meshName:mesh.name,metadata:{conceptId:mesh.conceptId,role:mesh.role,inferred:mesh.inferred,authoringSkillVersion:WORLD_FORGE_SCENE_SKILL_VERSION}});
  }
  return {
    status:"ready",
    schema:"solo.worldforge.scene-authoring-plan/v1",
    skillVersion:WORLD_FORGE_SCENE_SKILL_VERSION,
    scene:{id:sceneId,label:semanticInterpretation.scene.label,scope:semanticInterpretation.scene.scope},
    commands,
    expected:{meshCount:author.meshes.length,objectCount:author.meshes.length+1,meshNames:author.meshes.map(item=>item.name),explicitConcepts:workOrder.explicitRequirements.map(item=>item.conceptId),inferredConcepts:workOrder.inferredDefaults.map(item=>item.conceptId),spatialRelations:spatialLayout.checks,hardConstraints:workOrder.constraints.map(item=>({conceptId:item.conceptId,value:item.value}))},
    geometryGenerated:false,
    executionStarted:false,
    completionClaimAllowed:false
  };
}
