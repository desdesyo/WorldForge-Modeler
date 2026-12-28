// WorldForge native parametric architecture authoring: standalone cottage + attached garage.
// Geometry is authored as closed architectural meshes (wall panels, openings, frames, roof profiles,
// cladding, joinery and site elements), not imported assets or primitive placeholders.
import { inspectTriangleGeometry } from "./worldforge-quality-gate.mjs?v=16-explicit-foliage-category";

const finite = Number.isFinite;
const MATERIALS = Object.freeze({
  plaster: { color: [0.82, 0.77, 0.66], roughness: 0.88 },
  sage: { color: [0.39, 0.49, 0.40], roughness: 0.84 },
  stone: { color: [0.31, 0.34, 0.33], roughness: 0.94 },
  roof: { color: [0.105, 0.13, 0.16], roughness: 0.72, metallic: 0.22 },
  roofEdge: { color: [0.055, 0.07, 0.085], roughness: 0.64, metallic: 0.35 },
  wood: { color: [0.39, 0.23, 0.13], roughness: 0.78 },
  woodLight: { color: [0.62, 0.43, 0.26], roughness: 0.82 },
  metal: { color: [0.12, 0.15, 0.17], roughness: 0.42, metallic: 0.72 },
  glass: { color: [0.12, 0.25, 0.31], roughness: 0.12, metallic: 0.18, alpha: 0.72 },
  concrete: { color: [0.42, 0.44, 0.43], roughness: 0.94 },
  asphalt: { color: [0.105, 0.12, 0.13], roughness: 0.98 },
  greenery: { color: [0.18, 0.30, 0.18], roughness: 0.95 },
  warmLight: { color: [0.95, 0.68, 0.32], roughness: 0.25, emissive: [0.48, 0.22, 0.06] }
});

function boxGeometry(sx, sy, sz) {
  if (![sx, sy, sz].every(v => finite(v) && v > 0)) throw new RangeError("Architectural panel dimensions must be positive.");
  const x=sx/2,y=sy/2,z=sz/2;
  const positions=[-x,-y,-z, x,-y,-z, x,y,-z, -x,y,-z, -x,-y,z, x,-y,z, x,y,z, -x,y,z];
  const indices=[
    0,2,1,0,3,2, 4,5,6,4,6,7,
    0,1,5,0,5,4, 1,2,6,1,6,5,
    2,3,7,2,7,6, 3,0,4,3,4,7
  ];
  return {positions,indices,vertexCount:8,triangleCount:12};
}

function addPart(parts,name,material,position,size,rotation=[0,0,0],detail="architectural-component") {
  const geometry=boxGeometry(...size);
  parts.push({name,material,position,size,rotation,detail,geometry});
}

function addProfilePrism(parts,name,material,profile,zCenter,depth,detail="architectural-profile") {
  if(!Array.isArray(profile)||profile.length<3||!profile.every(p=>p.length===2&&p.every(finite))||!finite(depth)||depth<=0) throw new TypeError("Invalid architectural profile.");
  const signedArea=profile.reduce((sum,p,i)=>{const q=profile[(i+1)%profile.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
  const outline=signedArea<0?[...profile].reverse():profile;
  const n=outline.length,positions=[];
  for(const z of [zCenter-depth/2,zCenter+depth/2])for(const p of outline)positions.push(p[0],p[1],z);
  const indices=[];
  // Normalize the profile to CCW; front/back caps then face outward and side normals point away from the solid.
  for(let i=1;i<n-1;i++){indices.push(0,i+1,i);indices.push(n,n+i,n+i+1);}
  for(let i=0;i<n;i++){const j=(i+1)%n;indices.push(i,j,n+j,i,n+j,n+i);}
  const geometry={positions,indices,vertexCount:positions.length/3,triangleCount:indices.length/3};
  const audit=inspectTriangleGeometry(positions,indices,{expectedClosed:true});
  if(!audit.valid||!audit.closed)throw new Error("Invalid profile mesh "+name+": "+audit.warnings.join(", "));
  parts.push({name,material,position:[0,0,0],rotation:[0,0,0],detail,geometry});
}

function addFacadeWallWithOpenings(parts,name,material,xMin,xMax,yMin,yMax,z,openings,depth=.34) {
  const sorted=[...openings].sort((a,b)=>a.center-b.center);
  let cursor=xMin;
  for(const opening of sorted){
    const left=opening.center-opening.width/2,right=opening.center+opening.width/2;
    if(left<cursor||right>xMax||opening.bottom<yMin||opening.top>yMax||opening.bottom>=opening.top)throw new RangeError("Invalid or overlapping facade opening: "+name);
    if(left-cursor>.02)addPart(parts,name+" · left/right pier",material,[(cursor+left)/2,(yMin+yMax)/2,z],[left-cursor,yMax-yMin,depth],"0","wall-panel");
    if(opening.bottom-yMin>.02)addPart(parts,name+" · sill spandrel",material,[opening.center,(yMin+opening.bottom)/2,z],[opening.width,opening.bottom-yMin,depth],"0","wall-panel");
    if(yMax-opening.top>.02)addPart(parts,name+" · head spandrel",material,[opening.center,(opening.top+yMax)/2,z],[opening.width,yMax-opening.top,depth],"0","wall-panel");
    cursor=right;
  }
  if(xMax-cursor>.02)addPart(parts,name+" · end pier",material,[(cursor+xMax)/2,(yMin+yMax)/2,z],[xMax-cursor,yMax-yMin,depth],"0","wall-panel");
}

function addSideWallWithOpenings(parts,name,material,x,zMin,zMax,yMin,yMax,openings,depth=.34) {
  const sign=x<0?-1:1,sorted=[...openings].sort((a,b)=>a.center-b.center);
  let cursor=zMin;
  for(const opening of sorted){
    const near=opening.center-opening.width/2,far=opening.center+opening.width/2;
    if(near<cursor||far>zMax||opening.bottom<yMin||opening.top>yMax||opening.bottom>=opening.top)throw new RangeError("Invalid or overlapping side opening: "+name);
    if(near-cursor>.02)addPart(parts,name+" · pier",material,[x,(yMin+yMax)/2,(cursor+near)/2],[depth,yMax-yMin,near-cursor],"0","wall-panel");
    if(opening.bottom-yMin>.02)addPart(parts,name+" · sill spandrel",material,[x,(yMin+opening.bottom)/2,opening.center],[depth,opening.bottom-yMin,opening.width],"0","wall-panel");
    if(yMax-opening.top>.02)addPart(parts,name+" · head spandrel",material,[x,(opening.top+yMax)/2,opening.center],[depth,yMax-opening.top,opening.width],"0","wall-panel");
    cursor=far;
  }
  if(zMax-cursor>.02)addPart(parts,name+" · end pier",material,[x,(yMin+yMax)/2,(cursor+zMax)/2],[depth,yMax-yMin,zMax-cursor],"0","wall-panel");
}

function addSideWindow(parts,x,y,z,width,height) {
  const sign=x<0?-1:1,frameX=x+sign*.15,glassX=x+sign*.035,t=.075;
  addPart(parts,"Side window recessed reveal","stone",[x+sign*.11,y,z],[.12,height+.22,width+.22],"0","window-reveal");
  addPart(parts,"Side insulated glass unit","glass",[glassX,y,z],[.045,height-.10,width-.10],"0","glazing");
  for(const zz of [z-width/2,z+width/2])addPart(parts,"Side window jamb","metal",[frameX,y,zz],[.12,height+.12,t],"0","window-frame");
  for(const yy of [y-height/2,y+height/2])addPart(parts,"Side window head and sill","metal",[frameX,yy,z],[.12,t,width+.12],"0","window-frame");
  addPart(parts,"Side window projecting sill","concrete",[x+sign*.20,y-height/2-.10,z],[.22,.12,width+.28],"0","sill");
}

function addWindow(parts,cx,y,z,width,height,{front=true,frame="metal",sill=true}={}) {
  const sign=front?-1:1,frameZ=z+sign*.15,glassZ=z+sign*.035,revealZ=z+sign*.11;
  addPart(parts,"Window recessed reveal","stone",[cx,y,revealZ],[width+.22,height+.22,.12],"0","window-reveal");
  addPart(parts,"Insulated glass unit","glass",[cx,y,glassZ],[width-.10,height-.10,.045],"0","glazing");
  const t=.075;
  for(const x of [cx-width/2,cx+width/2])addPart(parts,"Window jamb",frame,[x,y,frameZ],[t,height+.12,.12],"0","window-frame");
  for(const yy of [y-height/2,y+height/2])addPart(parts,"Window head and sill",frame,[cx,yy,frameZ],[width+.12,t,.12],"0","window-frame");
  addPart(parts,"Window central mullion",frame,[cx,y,z+sign*.17],[.045,height-.08,.08],"0","mullion");
  addPart(parts,"Window transom",frame,[cx,y+.08,z+sign*.17],[width-.08,.045,.08],"0","mullion");
  if(sill)addPart(parts,"Projecting stone sill","concrete",[cx,y-height/2-.10,z+sign*.20],[width+.28,.12,.30],"0","sill");
  if(front)addPart(parts,"External timber shutter accent","wood",[cx-width/2-.16,y,z+sign*.20],[.12,height*.72,.09],"0","facade-detail");
}

function addGutter(parts,x,z,length,axis="z") {
  addPart(parts,"Half-round gutter · fascia","roofEdge",[x,5.94,z],[.18,.16,length],"0","rainwater-system");
  for(let i=0;i<3;i++)addPart(parts,"Gutter bracket","metal",[x,5.86,z-length*.4+i*length*.4],[.22,.055,.055],"0","rainwater-system");
}

export function buildCottageGeometry({quality="high",variant="modern"}={}) {
  const parts=[];
  // Footprint and foundation datum: main volume 8.8 × 9.8 m, garage 5.2 × 6.8 m.
  addPart(parts,"Reinforced concrete foundation · main","concrete",[-1.4,.10,0],[9.0,.42,9.8],"0","foundation");
  addPart(parts,"Garage foundation apron","concrete",[5.35,.10,-.55],[5.0,.42,7.0],"0","foundation");
  addPart(parts,"Graphite plinth · front","stone",[-1.4,.42,-4.77],[8.9,.48,.22],"0","plinth");
  addPart(parts,"Graphite plinth · rear","stone",[-1.4,.42,4.77],[8.9,.48,.22],"0","plinth");
  addPart(parts,"Graphite plinth · left","stone",[-5.82,.42,0],[.22,.48,9.5],"0","plinth");
  addPart(parts,"Graphite plinth · right","stone",[3.02,.42,0],[.22,.48,9.5],"0","plinth");
  // First-storey walls are split around actual window and door apertures.
  const zFront=-4.72,zBack=4.72;
  addFacadeWallWithOpenings(parts,"Front ground-storey wall","plaster",-5.72,2.92,.66,3.10,zFront,[
    {center:-4.0,width:1.25,bottom:1.0,top:2.55},
    {center:-.9,width:1.25,bottom:1.0,top:2.55},
    {center:1.72,width:1.18,bottom:.66,top:2.86}
  ]);
  addWindow(parts,-4.0,1.78,zFront,1.25,1.55,{front:true});
  addWindow(parts,-.9,1.78,zFront,1.25,1.55,{front:true});
  addFacadeWallWithOpenings(parts,"Rear ground-storey wall","plaster",-5.72,2.92,.66,3.10,zBack,[
    {center:-3.9,width:1.25,bottom:1.05,top:2.35},
    {center:-.7,width:1.25,bottom:1.05,top:2.35},
    {center:2.0,width:1.25,bottom:1.05,top:2.35}
  ]);
  for(const cx of [-3.9,-.7,2.0])addWindow(parts,cx,1.70,zBack,1.25,1.30,{front:false});
  // Side elevations: uninterrupted structural wall fields with carefully spaced punched windows.
  for(const x of [-5.72,2.92]){
    addSideWallWithOpenings(parts,"Side lower elevation","plaster",x,-4.72,4.72,.66,3.10,[
      {center:-.75,width:1.45,bottom:1.30,top:2.55}
    ]);
    addSideWindow(parts,x,1.93,-.75,1.45,1.25);
  }
  // Floor slab, belt course and upper storey.
  addPart(parts,"Inter-storey structural slab","concrete",[-1.4,3.32,0],[8.75,.24,9.55],"0","floor-slab");
  addPart(parts,"First-floor cornice · front","stone",[-1.4,3.20,-4.82],[8.95,.13,.30],"0","cornice");
  addPart(parts,"First-floor cornice · rear","stone",[-1.4,3.20,4.82],[8.95,.13,.30],"0","cornice");
  for(const z of [zFront,zBack]){
    const front=z===zFront;
    if(front){
      addFacadeWallWithOpenings(parts,"Upper front facade","sage",-5.72,2.92,3.44,6.05,z,[
        {center:-3.65,width:1.25,bottom:4.0,top:5.55},
        {center:-.55,width:1.02,bottom:3.78,top:5.88},
        {center:2.15,width:1.25,bottom:4.0,top:5.55}
      ]);
      addWindow(parts,-3.65,4.78,z,1.25,1.55,{front:true});
      addWindow(parts,2.15,4.78,z,1.25,1.55,{front:true});
    }else{
      addFacadeWallWithOpenings(parts,"Upper rear facade","sage",-5.72,2.92,3.44,6.05,z,[
        {center:-3.8,width:1.25,bottom:4.0,top:5.55},
        {center:-.7,width:1.25,bottom:4.0,top:5.55},
        {center:2.1,width:1.25,bottom:4.0,top:5.55}
      ]);
      for(const cx of [-3.8,-.7,2.1])addWindow(parts,cx,4.78,z,1.25,1.55,{front:false});
    }
    if(front){
      // Recessed balcony door and timber balcony assembly.
      addPart(parts,"Balcony door glazing","glass",[-.55,4.82,z-.035],[1.02,2.05,.06],"0","glazing");
      addPart(parts,"Balcony door frame","metal",[-.55,4.82,z-.15],[1.16,2.18,.09],"0","door-frame");
      addPart(parts,"Balcony stone deck","concrete",[-.55,3.55,z-.72],[2.35,.18,1.25],"0","balcony");
      addPart(parts,"Balcony fascia","stone",[-.55,3.43,z-.72],[2.38,.14,1.27],"0","balcony");
      for(const x of [-1.58,-.55,.48])addPart(parts,"Balcony baluster","metal",[x,4.04,z-1.22],[.045,.92,.045],"0","balcony-rail");
      addPart(parts,"Balcony handrail","metal",[-.55,4.52,z-1.22],[2.25,.075,.075],"0","balcony-rail");
      for(const x of [-1.65,.55])addPart(parts,"Balcony support","metal",[x,3.15,z-.62],[.08,.72,.08],"0","balcony-support");
    }
  }
  for(const x of [-5.72,2.92]){
    addSideWallWithOpenings(parts,"Upper side elevation","sage",x,-4.72,4.72,3.44,6.05,[
      {center:-3.0,width:1.18,bottom:4.0,top:5.5},
      {center:2.25,width:1.18,bottom:4.0,top:5.5}
    ]);
    for(const z of [-3.0,2.25])addSideWindow(parts,x,4.75,z,1.18,1.48);
  }
  // Gable end masonry and a substantial standing-seam roof, with visible eaves and ridge cap.
  addProfilePrism(parts,"Front gable infill","sage",[[-5.75,6.05],[2.95,6.05],[-1.4,7.92]],zFront,.34,"gable");
  addProfilePrism(parts,"Rear gable infill","sage",[[-5.75,6.05],[2.95,6.05],[-1.4,7.92]],zBack,.34,"gable");
  const roofLeft=[[-6.15,6.12],[-1.4,8.08],[-1.4,7.82],[-5.98,5.92]];
  const roofRight=[[-1.4,8.08],[3.35,6.12],[3.18,5.92],[-1.4,7.82]];
  addProfilePrism(parts,"Left pitched roof plane · folded standing seam","roof",roofLeft,0,10.55,"roof-plane");
  addProfilePrism(parts,"Right pitched roof plane · folded standing seam","roof",roofRight,0,10.55,"roof-plane");
  addPart(parts,"Ridge cap","roofEdge",[-1.4,8.04,0],[.28,.18,10.72],"0","roof-ridge");
  for(const z of [-5.25,5.25]){
    addPart(parts,"Roof verge · left","roofEdge",[-3.8,7.12,z],[.18,.18,2.65],"0","roof-verge");
    addPart(parts,"Roof verge · right","roofEdge",[1.0,7.12,z],[.18,.18,2.65],"0","roof-verge");
  }
  // Roof seam ribs follow the slope as individually authored profile strips.
  for(let i=0;i<9;i++){
    const z=-4.85+i*1.21;
    addProfilePrism(parts,"Standing seam rib · left","roofEdge",[[-6.02,6.16],[-1.42,8.06],[-1.42,8.12],[-6.02,6.22]],z,.055,"roof-seam");
    addProfilePrism(parts,"Standing seam rib · right","roofEdge",[[-1.38,8.06],[3.22,6.16],[3.22,6.22],[-1.38,8.12]],z,.055,"roof-seam");
  }
  // Attached single-car garage: independent volume, deep sectional door and a low hipped roof.
  addPart(parts,"Garage side wall · left","plaster",[3.15,1.92,-.45],[.30,3.0,6.8],"0","garage-wall");
  addPart(parts,"Garage side wall · right","plaster",[8.05,1.92,-.45],[.30,3.0,6.8],"0","garage-wall");
  addPart(parts,"Garage rear wall","plaster",[5.6,1.92,2.82],[5.0,3.0,.30],"0","garage-wall");
  addPart(parts,"Garage front pier · left","plaster",[3.55,1.92,-3.82],[.95,3.0,.30],"0","garage-wall");
  addPart(parts,"Garage front pier · right","plaster",[7.65,1.92,-3.82],[.95,3.0,.30],"0","garage-wall");
  addPart(parts,"Garage lintel","plaster",[5.6,3.28,-3.82],[3.15,.28,.34],"0","garage-lintel");
  addPart(parts,"Sectional garage door leaf","metal",[5.6,1.82,-3.94],[3.0,2.45,.16],"0","garage-door");
  for(let row=0;row<5;row++){
    const y=.78+row*.43;
    addPart(parts,"Garage door horizontal section seam","roofEdge",[5.6,y,-4.035],[2.94,.025,.035],"0","garage-door-detail");
    for(let col=0;col<4;col++){
      const x=4.52+col*.72;
      addPart(parts,"Garage door recessed panel","metal",[x,y+.19,-4.045],[.62,.30,.035],"0","garage-door-panel");
    }
  }
  for(const x of [4.12,7.08])addPart(parts,"Garage door vertical guide","roofEdge",[x,1.78,-4.08],[.075,2.55,.09],"0","garage-door-guide");
  addPart(parts,"Garage door handle","metal",[6.72,1.65,-4.13],[.20,.07,.055],"0","garage-hardware");
  addPart(parts,"Garage canopy drip edge","metal",[5.6,3.45,-4.02],[3.55,.09,.44],"0","canopy");
  // Garage mono-pitch roof, fascia, parapet and service door.
  addProfilePrism(parts,"Garage mono-pitch roof shell","roof",[ [3.0,3.58],[8.2,3.58],[8.2,3.95],[3.0,4.25] ],-.45,7.35,"garage-roof");
  addPart(parts,"Garage roof fascia","roofEdge",[5.6,3.60,-4.18],[5.35,.16,.20],"0","garage-roof-edge");
  addPart(parts,"Garage service door","wood",[7.78,1.62,2.62],[.72,2.35,.10],"0","service-door");
  addPart(parts,"Garage service door frame","metal",[7.78,1.62,2.54],[.86,2.48,.08],"0","door-frame");
  // Rainwater system, downpipes, exterior lighting and entry canopy.
  addGutter(parts,-6.05,-.0,10.4);addGutter(parts,3.25,0,10.4);
  for(const [x,z] of [[-6.05,-4.7],[-6.05,4.7],[3.25,-4.7],[3.25,4.7]]){
    addPart(parts,"Square rainwater downpipe","metal",[x,3.0,z],[.095,5.45,.095],"0","downpipe");
    for(const y of [.8,2.2,4.0])addPart(parts,"Downpipe fixing collar","roofEdge",[x, y,z],[.15,.07,.15],"0","downpipe-bracket");
  }
  addPart(parts,"Entry canopy · timber soffit","woodLight",[1.75,3.05,-5.15],[2.45,.16,1.25],"0","entry-canopy");
  addPart(parts,"Entry canopy · graphite fascia","metal",[1.75,3.12,-5.15],[2.55,.10,1.30],"0","entry-canopy");
  for(const x of [.72,2.78])addPart(parts,"Entry canopy steel post","metal",[x,1.72,-5.55],[.09,2.65,.09],"0","canopy-support");
  addPart(parts,"Main entrance door","wood",[1.72,1.65,-4.94],[1.08,2.28,.13],"0","entrance-door");
  addPart(parts,"Entrance door side light","glass",[2.42,1.65,-4.96],[.28,2.12,.06],"0","door-glazing");
  addPart(parts,"Entrance door pull handle","metal",[2.02,1.65,-5.04],[.055,.58,.07],"0","door-hardware");
  for(const x of [-4.8,2.8])addPart(parts,"Exterior wall lantern housing","metal",[x,2.35,-4.98],[.18,.34,.12],"0","lighting");
  for(const x of [-4.8,2.8])addPart(parts,"Warm wall lantern diffuser","warmLight",[x,2.35,-5.06],[.10,.22,.05],"0","lighting");
  // Site elements: restrained driveway, entry walk, stair treads and planted beds.
  addPart(parts,"Garage asphalt driveway","asphalt",[5.55,.04,-7.0],[5.6,.10,6.2],"0","site");
  addPart(parts,"Entry paving path","concrete",[1.75,.08,-7.0],[1.9,.14,3.9],"0","site");
  for(let i=0;i<3;i++)addPart(parts,"Entry step · stone tread","concrete",[1.75,.18+i*.12,-5.9+i*.32],[2.05,.18,.58],"0","entry-step");
  for(const x of [-5.4,3.1,8.6]){
    addPart(parts,"Raised planting bed · stone curb","stone",[x,.30,-5.8],[1.25,.48,.38],"0","landscape");
    for(let i=0;i<4;i++)addPart(parts,"Architectural shrub mass","greenery",[x-.42+i*.28,.72,-5.8],[.42,.82+(i%2)*.2,.42],"0","landscape-plant");
  }
  // Roof quality details are kept to a mobile-friendly bounded budget.
  if(quality==="high"){
    for(let i=0;i<4;i++)addPart(parts,"Roof snow-guard bracket","metal",[-4.9+i*2.35,6.95,-4.96],[.12,.28,.10],"0","roof-safety");
  }

  const styles = {
    modern:{scale:[1,1,1],colors:{plaster:[0.82,0.77,0.66],sage:[0.39,0.49,0.40],roof:[0.105,0.13,0.16]}},
    nordic:{scale:[1.04,1.08,1.02],colors:{plaster:[0.88,0.86,0.78],sage:[0.25,0.34,0.31],roof:[0.075,0.10,0.13],wood:[0.31,0.22,0.15]}},
    mediterranean:{scale:[1.08,.96,.94],colors:{plaster:[0.88,0.69,0.49],sage:[0.78,0.72,0.57],roof:[0.43,0.16,0.095],roofEdge:[0.25,0.09,0.055]}},
    alpine:{scale:[.96,1.18,1.08],colors:{plaster:[0.70,0.64,0.52],sage:[0.34,0.28,0.20],roof:[0.12,0.15,0.17],wood:[0.27,0.14,0.075]}},
    contemporary:{scale:[1.12,.94,1.04],colors:{plaster:[0.78,0.81,0.82],sage:[0.20,0.27,0.31],roof:[0.055,0.065,0.075]}},
    brick:{scale:[1.02,1.02,.98],colors:{plaster:[0.53,0.25,0.18],sage:[0.68,0.57,0.43],roof:[0.12,0.13,0.15]}}
  };
  const style=styles[variant]||styles.modern, scale=style.scale;
  for(const part of parts){
    part.position=part.position.map((v,i)=>v*scale[i]);
    for(let i=0;i<part.geometry.positions.length;i+=3){
      part.geometry.positions[i]*=scale[0];part.geometry.positions[i+1]*=scale[1];part.geometry.positions[i+2]*=scale[2];
    }
    if(style.colors[part.material])part.variantColor=style.colors[part.material];
  }
  if(variant==="nordic"){
    for(let i=0;i<7;i++)addPart(parts,"Nordic timber screen","wood",[-5.45+i*.38,4.72,-4.94],[.075,2.45,.12],"0","timber-screen");
    addPart(parts,"Nordic chimney","stone",[-4.85,7.35,3.2],[.72,2.15,.72],"0","chimney");
  }else if(variant==="mediterranean"){
    for(const x of [-4.9,-3.9,-2.9,-1.9,-.9,.1,1.1,2.1])addPart(parts,"Mediterranean arcade column","stone",[x,1.72,-5.05],[.20,2.55,.20],"0","arcade-column");
    addPart(parts,"Mediterranean terrace","concrete",[-1,.18,-6],[7.4,.22,2.2],"0","terrace");
  }else if(variant==="alpine"){
    for(const z of [-3.8,-2.7,-1.6,-.5,.6,1.7,2.8,3.9])addPart(parts,"Alpine timber beam","wood",[-5.95,4.55,z],[.16,2.25,.16],"0","timber-beam");
    addPart(parts,"Alpine chimney","stone",[2.1,7.5,2.8],[.78,2.4,.78],"0","chimney");
    addPart(parts,"Alpine porch roof","wood",[-1.5,3.65,-5.8],[5.8,.22,1.9],"0","porch-roof");
  }else if(variant==="contemporary"){
    addPart(parts,"Contemporary sunshade","metal",[-1.4,6.18,-5.15],[8.9,.16,.7],"0","sunshade");
    addPart(parts,"Contemporary terrace","concrete",[-1,.18,-6.15],[8.2,.22,2.4],"0","terrace");
    for(const x of [-5.4,-3.6,-1.8,0,1.8])addPart(parts,"Contemporary facade fin","metal",[x,4.75,-4.98],[.09,2.55,.16],"0","facade-fin");
  }else if(variant==="brick"){
    for(const y of [1,1.55,2.1,2.65,4,4.55,5.1,5.65])addPart(parts,"Classic brick string course","woodLight",[-1.4,y,-4.97],[8.65,.045,.08],"0","brick-course");
    addPart(parts,"Classic chimney","stone",[-4.8,7.25,3.1],[.72,2,.72],"0","chimney");
  }
  const triangleCount=parts.reduce((n,p)=>n+p.geometry.triangleCount,0);
  const audits=parts.map(part=>inspectTriangleGeometry(part.geometry.positions,part.geometry.indices,{expectedClosed:true}));
  const invalid=audits.map((audit,i)=>({name:parts[i].name,audit})).filter(item=>!item.audit.valid||!item.audit.closed);
  if(invalid.length)throw new Error("Cottage geometry failed topology checks: "+invalid.map(item=>item.name).join(", "));
  return {kind:"generated-model",variant,name:"SOLO · "+variant+" two-storey cottage with garage",provider:"worldforge-native-parametric-architecture",providerIndependent:true,method:"parametric-architectural-mesh-authoring",partCount:parts.length,triangleCount,materials:Object.keys(MATERIALS),meshes:parts,invalidParts:0,allPartsClosed:true};
}

export function createCottageModel(BABYLON,scene,{parts=null,variant="modern"}={}) {
  if(!BABYLON?.Mesh||!BABYLON?.VertexData||!scene)throw new TypeError("Babylon.js scene and mesh support are required.");
  const model=parts?.length?{meshes:parts}:buildCottageGeometry({variant});
  const root=new BABYLON.TransformNode("SOLO Cottage · WorldForge authored",scene);
  root.metadata={worldForge:{kind:"architectural-asset",modelId:"cottage",variant:model.variant||variant,method:"parametric-architectural-mesh-authoring",partCount:model.meshes.length,triangleCount:model.meshes.reduce((n,p)=>n+p.geometry.triangleCount,0),expectedBounds:[15.5,8.1,15.5],requiredFeatures:["two-storey-main-volume","attached-single-car-garage","real-window-recesses","sectional-garage-door","pitched-standing-seam-roof","balcony","rainwater-system","entry-canopy","site-paving"],features:["two-storey-main-volume","attached-single-car-garage","real-window-recesses","sectional-garage-door","pitched-standing-seam-roof","balcony","rainwater-system","entry-canopy","site-paving"]}};
  const materials=new Map();
  for(const [key,spec] of Object.entries(MATERIALS)){
    const mat=new BABYLON.PBRMaterial("Cottage · "+key,scene);
    const variantColor=model.meshes.find(part=>part.material===key&&part.variantColor)?.variantColor;
    mat.albedoColor=new BABYLON.Color3(...(variantColor||spec.color));mat.roughness=spec.roughness;mat.metallic=spec.metallic||0;
    if(spec.alpha!==undefined){mat.alpha=spec.alpha;mat.transparencyMode=BABYLON.PBRMaterial.PBRMATERIAL_ALPHABLEND;mat.backFaceCulling=false;}
    if(spec.emissive)mat.emissiveColor=new BABYLON.Color3(...spec.emissive);
    materials.set(key,mat);
  }
  for(const part of model.meshes){
    const mesh=new BABYLON.Mesh("Cottage · "+part.name,scene),data=new BABYLON.VertexData();
    data.positions=part.geometry.positions;data.indices=part.geometry.indices;data.normals=[];
    BABYLON.VertexData.ComputeNormals(data.positions,data.indices,data.normals);data.applyToMesh(mesh,true);
    mesh.parent=root;mesh.position.set(...(part.position||[0,0,0]));
    if(part.rotation&&part.rotation!=="0")mesh.rotation.set(...part.rotation);
    mesh.material=materials.get(part.material)||materials.get("plaster");
    mesh.isPickable=true;mesh.metadata={worldForge:{kind:part.detail||"architectural-component",material:part.material,source:"WorldForge native cottage authoring"}};
  }
  return {root,meshes:root.getChildMeshes(false),components:model.meshes,metadata:root.metadata.worldForge};
}

export { MATERIALS as COTTAGE_MATERIALS };
