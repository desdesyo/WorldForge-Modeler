// TEC-9 Classic — complete authored, visual-only game prop for the blue WorldForge Modeler.
// Built from a clean scene. No legacy TEC-9 geometry is imported or reused.
// Exterior art asset only: no operating internals, moving mechanism, or manufacturing geometry.
// Axis: X = length (muzzle -X, rear +X), Y = height, Z = width.
export const TEC9_CLASSIC_MODEL_ID = "tec9-classic-authored-01";
export const TEC9_CLASSIC_NAME = "TEC-9 · Classic full-size — authored game prop";
export const TEC9_CLASSIC_VIEWMODEL_MODEL_ID = "tec9-classic-viewmodel-01";
export const TEC9_CLASSIC_VIEWMODEL_NAME = "TEC-9 · Classic FPS viewmodel — authored game prop";
export const TEC9_CLASSIC_ENVELOPE_MM = Object.freeze({ length: 318, height: 230, width: 54 });

const r = value => Math.round(value * 1e6) / 1e6;
const lin = hex => [1,3,5].map(i => Math.pow(parseInt(hex.slice(i,i+2),16)/255,2.2));
const hex = values => "#" + values.map(v => Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,"0")).join("");
const linearHex = value => hex(lin(value));
const materials = Object.freeze({
  steel: { color: linearHex("#34393d"), metallic: .78, roughness: .36 },
  edge: { color: linearHex("#626a70"), metallic: .82, roughness: .29 },
  darkSteel: { color: linearHex("#1b2024"), metallic: .72, roughness: .48 },
  polymer: { color: linearHex("#171b1e"), metallic: .025, roughness: .76 },
  rubber: { color: linearHex("#090d10"), metallic: 0, roughness: .93 },
  recess: { color: linearHex("#050708"), metallic: .02, roughness: .98 },
  accent: { color: linearHex("#858b8e"), metallic: .38, roughness: .5 }
});
export const TEC9_CLASSIC_MATERIALS = materials;
const commands = [];
function makePlanarUVs(positions) {
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<positions.length;i+=3) for(let axis=0;axis<3;axis++){
    min[axis]=Math.min(min[axis],positions[i+axis]);
    max[axis]=Math.max(max[axis],positions[i+axis]);
  }
  const axes=[0,1,2].sort((a,b)=>(max[b]-min[b])-(max[a]-min[a]));
  const uAxis=axes[0],vAxis=axes[1],uRange=max[uAxis]-min[uAxis]||1,vRange=max[vAxis]-min[vAxis]||1;
  const uvs=[];
  for(let i=0;i<positions.length;i+=3){
    uvs.push(r((positions[i+uAxis]-min[uAxis])/uRange),r((positions[i+vAxis]-min[vAxis])/vRange));
  }
  return uvs;
}
function emit(name, positions, indices, material) {
  if (!materials[material]) throw new Error("Unknown TEC-9 material role: " + material);
  const cleanPositions=positions.map(r);
  commands.push({
    op: "GEOMETRY.CREATE_MESH",
    name,
    positions: cleanPositions,
    indices,
    uvs: makePlanarUVs(cleanPositions),
    material: { ...materials[material] }
  });
}
const lerp = (a,b,t) => a + (b-a)*t;
function section(x, cy, hy, hz, exponent=3, count=40, cz=0) {
  return Array.from({length:count},(_,i)=>{
    const angle=i/count*Math.PI*2, c=Math.cos(angle), s=Math.sin(angle);
    return [x, cy + hy*Math.sign(s)*Math.abs(s)**(2/exponent), cz + hz*Math.sign(c)*Math.abs(c)**(2/exponent)];
  });
}
function skin(name, rings, material) {
  const count=rings[0].length, positions=[], indices=[];
  for(const ring of rings) for(const point of ring) positions.push(...point);
  for(let row=0;row<rings.length-1;row++) for(let i=0;i<count;i++){
    const a=row*count+i,b=row*count+(i+1)%count,c=a+count,d=b+count;
    indices.push(a,b,d,a,d,c);
  }
  for(const [row,flip] of [[0,true],[rings.length-1,false]]){
    const center=[0,1,2].map(axis=>rings[row].reduce((sum,p)=>sum+p[axis],0)/count);
    const centerIndex=positions.length/3; positions.push(...center);
    for(let i=0;i<count;i++){
      const a=row*count+i,b=row*count+(i+1)%count;
      if(flip) indices.push(centerIndex,b,a); else indices.push(centerIndex,a,b);
    }
  }
  emit(name,positions,indices,material);
}
function loft(name, stations, material, { exponent=3, count=40, steps=4 }={}) {
  const rows=[];
  for(let i=0;i<stations.length-1;i++){
    const a=stations[i],b=stations[i+1];
    for(let j=0;j<steps;j++) rows.push(a.map((v,k)=>lerp(v,b[k],j/steps)));
  }
  rows.push(stations.at(-1));
  skin(name,rows.map(([x,cy,hy,hz,cz=0])=>section(x,cy,hy,hz,exponent,count,cz)),material);
}
function sweep(name, stations, material, { exponent=3.2, count=32 }={}) {
  const rings=stations.map((station,i)=>{
    const [x,y,z,halfHeight,halfWidth]=station;
    const a=stations[Math.max(0,i-1)],b=stations[Math.min(stations.length-1,i+1)];
    let dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;
    dx/=length; dy/=length;
    return section(0,0,halfHeight,halfWidth,exponent,count).map(([,u,w])=>[
      x-dy*u,y+dx*u,z+w
    ]);
  });
  skin(name,rings,material);
}
function roundedPlateZ(name, cx, cy, cz, width, height, depth, material, radius=.003, segments=4) {
  const hw=width/2,hh=height/2,cr=Math.min(radius,hw*.8,hh*.8),outline=[];
  const corners=[
    [cx+hw-cr,cy+hh-cr,0,Math.PI/2],
    [cx-hw+cr,cy+hh-cr,Math.PI/2,Math.PI],
    [cx-hw+cr,cy-hh+cr,Math.PI,Math.PI*1.5],
    [cx+hw-cr,cy-hh+cr,Math.PI*1.5,Math.PI*2]
  ];
  for(const [x,y,start,end] of corners) for(let i=0;i<=segments;i++){
    const a=lerp(start,end,i/segments);
    outline.push([x+cr*Math.cos(a),y+cr*Math.sin(a)]);
  }
  const positions=[],indices=[],n=outline.length;
  for(const z of [cz-depth/2,cz+depth/2]) for(const [x,y] of outline) positions.push(x,y,z);
  for(let i=0;i<n;i++){
    const j=(i+1)%n,a=i,b=j,c=n+j,d=n+i;
    indices.push(a,b,c,a,c,d);
  }
  const bottom=positions.length/3; positions.push(cx,cy,cz-depth/2);
  const top=positions.length/3; positions.push(cx,cy,cz+depth/2);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    indices.push(bottom,j,i,top,n+i,n+j);
  }
  emit(name,positions,indices,material);
}
function discZ(name,x,y,z,radius,depth,material,count=24) {
  const ring=(offset,scale)=>Array.from({length:count},(_,i)=>{
    const a=i/count*Math.PI*2;
    return [x+radius*scale*Math.cos(a),y+radius*scale*Math.sin(a),z+offset];
  });
  skin(name,[ring(-depth/2,.88),ring(-depth*.36,1),ring(depth*.36,1),ring(depth/2,.88)],material);
}
function rodX(name,x0,x1,y,radius,material,z=0) {
  loft(name,[[x0,y,radius*.92,radius*.92,z],[x0+.001,y,radius,radius,z],[x1-.001,y,radius,radius,z],[x1,y,radius*.92,radius*.92,z]],material,{exponent:2,count:32,steps:2});
}
function closedSweep(name, stations, material, { exponent=2.4, count=16 }={}) {
  const rings=stations.map((station,i)=>{
    const [x,y,z,halfHeight,halfWidth]=station;
    const previous=stations[(i-1+stations.length)%stations.length];
    const next=stations[(i+1)%stations.length];
    let dx=next[0]-previous[0],dy=next[1]-previous[1],length=Math.hypot(dx,dy)||1;
    dx/=length; dy/=length;
    return section(0,0,halfHeight,halfWidth,exponent,count).map(([,u,w])=>[
      x-dy*u,y+dx*u,z+w
    ]);
  });
  const positions=[],indices=[];
  for(const ring of rings) for(const point of ring) positions.push(...point);
  for(let row=0;row<rings.length;row++) for(let i=0;i<count;i++){
    const nextRow=(row+1)%rings.length;
    const a=row*count+i,b=row*count+(i+1)%count,c=nextRow*count+i,d=nextRow*count+(i+1)%count;
    indices.push(a,b,d,a,d,c);
  }
  emit(name,positions,indices,material);
}
function strapLoop(name, points, width, material, z=0) {
  const stations=points.map(([x,y])=>[x,y,z,width,width]);
  closedSweep(name,stations,material,{exponent:2.4,count:16});
}

// Main upper receiver: broad, shallow, softly rounded body with a restrained rear taper.
loft("TEC9 | upper receiver shell",[
  [-.070,.090,.031,.023],[-.052,.092,.040,.026],[-.020,.093,.041,.027],
  [.085,.092,.041,.027],[.132,.091,.038,.025],[.151,.090,.031,.022]
],"steel",{exponent:5.2,count:48,steps:5});
loft("TEC9 | rear receiver cap",[
  [.145,.090,.030,.021],[.153,.090,.034,.023],[.159,.090,.028,.020]
],"edge",{exponent:4,count:40,steps:2});
loft("TEC9 | upper cover",[
  [-.050,.124,.006,.020],[-.032,.132,.009,.023],[.105,.132,.009,.023],[.137,.124,.006,.020]
],"darkSteel",{exponent:2.8,count:36,steps:4});
loft("TEC9 | top spine",[
  [-.044,.141,.003,.010],[.105,.141,.003,.010],[.131,.136,.003,.009]
],"edge",{exponent:2,count:24,steps:2});
for(let i=0;i<5;i++){
  const x=-.018+i*.028;
  roundedPlateZ("TEC9 | top spine rib "+(i+1),x,.144,0,.009,.004,.021,"edge",.001,3);
}

// Front cylindrical shroud and its collars establish the characteristic forward silhouette.
loft("TEC9 | perforated shroud outer shell",[
  [-.158,.091,.019,.019],[-.151,.091,.021,.021],[-.075,.091,.021,.021],[-.066,.091,.019,.019]
],"darkSteel",{exponent:2,count:48,steps:3});
loft("TEC9 | shroud front collar",[
  [-.159,.091,.020,.020],[-.155,.091,.024,.024],[-.147,.091,.024,.024],[-.143,.091,.020,.020]
],"edge",{exponent:2,count:48,steps:2});
loft("TEC9 | shroud rear collar",[
  [-.080,.091,.020,.020],[-.075,.091,.024,.024],[-.068,.091,.024,.024],[-.063,.091,.020,.020]
],"edge",{exponent:2,count:48,steps:2});
loft("TEC9 | sealed muzzle face",[
  [-.160,.091,.017,.017],[-.157,.091,.020,.020],[-.154,.091,.020,.020]
],"steel",{exponent:2,count:40,steps:2});
for(const side of [-1,1]) for(let row=0;row<2;row++) for(let i=0;i<6;i++){
  const x=-.137+i*.012, y=.091+(row===0?.007:-.007);
  discZ("TEC9 | circular shroud vent recess "+side+" "+row+" "+i,x,y,side*.0198,.0028,.0008,"recess",24);
}

// Lower frame and the clean exterior transition to the grip.
loft("TEC9 | lower frame shell",[
  [-.054,.045,.018,.022],[-.032,.046,.025,.025],[.078,.047,.025,.025],[.119,.048,.020,.022]
],"polymer",{exponent:3.4,count:40,steps:4});
loft("TEC9 | frame lower edge",[
  [-.040,.020,.002,.023],[.100,.020,.002,.023]
],"darkSteel",{exponent:2,count:24,steps:1});
for(const side of [-1,1]){
  roundedPlateZ("TEC9 | receiver side plate "+side,.035,.092,side*.0272,.105,.041,.0015,"darkSteel",.005,5);
  roundedPlateZ("TEC9 | side plate trim "+side,.035,.092,side*.0281,.094,.032,.0012,"edge",.004,5);
  for(let i=0;i<4;i++) discZ("TEC9 | side fastener "+side+" "+i,-.040+i*.050,.092,side*.0292,.0027,.0012,"accent",16);
}

// Cosmetic, non-adjustable sight silhouettes; no sighting or operating mechanism.
roundedPlateZ("TEC9 | front sight foot",-.143,.128,0,.018,.012,.030,"edge",.002,4);
roundedPlateZ("TEC9 | front sight blade",-.143,.139,0,.004,.020,.007,"steel",.001,4);
roundedPlateZ("TEC9 | rear sight foot",.128,.128,0,.020,.012,.030,"edge",.002,4);
roundedPlateZ("TEC9 | rear sight notch",.128,.136,0,.009,.003,.012,"recess",.001,4);

// Angled polymer grip with independent textured side panels and molded ribs.
sweep("TEC9 | angled pistol grip shell",[
  [.087,.043,0,.020,.023],[.094,.012,0,.022,.024],[.108,-.020,0,.022,.023],[.124,-.048,0,.018,.021],[.130,-.054,0,.014,.018]
],"polymer",{exponent:3.1,count:36});
for(const side of [-1,1]){
  sweep("TEC9 | grip side panel "+side,[
    [.093,.012,side*.022,.017,.0015],[.107,-.020,side*.022,.018,.0015],[.123,-.046,side*.019,.014,.0015]
  ],"rubber",{exponent:2.4,count:20});
  for(let i=0;i<6;i++){
    const x=.096+i*.0048;
    roundedPlateZ("TEC9 | grip traction rib "+side+" "+i,x,-.020-(i*.004),side*.0235,.003,.028,.0014,"edge",.001,3);
  }
}

// Trigger guard is a closed exterior loop only; no trigger or firing parts.
sweep("TEC9 | trigger guard exterior loop",[
  [.015,.043,-.001,.003,.003],[.016,.009,-.001,.003,.003],[.031,-.003,-.001,.003,.003],
  [.075,-.003,-.001,.003,.003],[.086,.008,-.001,.003,.003],[.087,.040,-.001,.003,.003]
],"edge",{exponent:2,count:20});

// Static trigger-shaped exterior detail only; no moving or operating mechanism.
sweep("TEC9 | static trigger visual",[
  [.045,.038,-.002,.003,.003],[.049,.022,-.002,.003,.003],[.058,.018,-.002,.003,.003]
],"edge",{exponent:2.4,count:20});

// Forward sealed magazine shell with cosmetic ribs and floor plate.
sweep("TEC9 | forward magazine shell",[
  [-.030,.040,0,.020,.022],[-.031,.006,0,.022,.024],[-.034,-.030,0,.022,.024],[-.037,-.064,0,.018,.021]
],"darkSteel",{exponent:3.2,count:36});
loft("TEC9 | magazine upper collar",[
  [-.048,.039,.008,.024],[-.030,.039,.008,.025],[-.014,.039,.008,.022]
],"edge",{exponent:2.6,count:32,steps:2});
for(const side of [-1,1]) for(let i=0;i<4;i++){
  roundedPlateZ("TEC9 | magazine side rib "+side+" "+i,-.033-i*.0015,-.006-i*.014,side*.0242,.005,.010,.0014,"edge",.001,3);
}
roundedPlateZ("TEC9 | magazine floor plate",-.037,-.065,0,.034,.006,.042,"edge",.002,5);

// Exterior accent strips and a simple rear sling loop complete the authored silhouette.
for(const side of [-1,1]){
  roundedPlateZ("TEC9 | receiver seam accent "+side,.090,.061,side*.0278,.060,.002,.0012,"edge",.0008,3);
  strapLoop("TEC9 | rear sling loop "+side,[
    [.135,.055],[.151,.051],[.156,.030],[.146,.022],[.133,.030],[.132,.046]
  ],.0016,"darkSteel",side*.020);
}
roundedPlateZ("TEC9 | selector accent plate",.103,.072,.028,.018,.010,.0012,"darkSteel",.002,4);
discZ("TEC9 | selector accent fastener",.103,.072,.029,.0022,.0012,"accent",16);

export const TEC9_CLASSIC_COMMANDS = Object.freeze(commands);
export { TEC9_CLASSIC_COMMANDS as commands };
export function getWorldForgeTypedCommands(){
  return TEC9_CLASSIC_COMMANDS.map(command=>({...command,positions:[...command.positions],indices:[...command.indices],uvs:[...command.uvs],material:{...command.material}}));
}
export function getTec9ClassicViewmodelCommands({scale=1.3,offset={x:0,y:0,z:0},prefix="VIEW | "}={}){
  return TEC9_CLASSIC_COMMANDS.map(command=>{
    const positions=[];
    for(let i=0;i<command.positions.length;i+=3){
      const x=command.positions[i],y=command.positions[i+1],z=command.positions[i+2];
      // X-longitudinal, muzzle -X becomes camera-forward +Z after Y +90°.
      positions.push(r(z*scale+offset.x),r(y*scale+offset.y),r(-x*scale+offset.z));
    }
    return {...command,name:prefix+command.name,positions,uvs:makePlanarUVs(positions),
      indices:[...command.indices],material:{...command.material}};
  });
}
export const TEC9_CLASSIC_COMPONENTS = Object.freeze(commands.map(command=>command.name));
export function getTec9ClassicManifest(){
  return {
    id:TEC9_CLASSIC_MODEL_ID,
    name:TEC9_CLASSIC_NAME,
    visualOnly:true,
    functional:false,
    envelopeMm:TEC9_CLASSIC_ENVELOPE_MM,
    componentCount:commands.length,
    components:[...TEC9_CLASSIC_COMPONENTS],
    materialRoles:Object.keys(materials),
    uv0:"dominant-axis planar provisional; full MFG triangle atlas pending owner visual review",
    construction:"authored closed lofts, swept shells, rounded exterior plates and cosmetic surface accents",
    source:"new clean-scene authoring package; no legacy TEC-9 or AK-74 geometry"
  };
}
