// Object-agnostic assembly compiler: an object is described as a list of parts,
// each part becomes one closed, editable mesh created by GEOMETRY.CREATE_MESH.
// The caller (person or remote agent) decides the decomposition; nothing here
// knows about particular objects.
import {roundedBoxGeometry,assertClosedOrientedManifold} from "./worldforge-object-authoring.mjs?v=2";

export const WORLDFORGE_ASSEMBLY_SHAPES=Object.freeze(["box","cylinder","lathe","tube"]);
const MAX_PARTS=64,MAX_SIZE=100,TOUCH=0.002;
const fail=message=>{throw new RangeError("ASSEMBLY: "+message);};
const num=(value,label,min=-MAX_SIZE,max=MAX_SIZE)=>{if(!Number.isFinite(value)||value<min||value>max)fail(label+" must be a number in "+min+".."+max+".");return value;};
const vec=(value,size,label)=>{if(!Array.isArray(value)||value.length!==size)fail(label+" must have "+size+" numbers.");return value.map(v=>num(v,label));};
const count=(value,fallback,min,max,label)=>{const n=value===undefined?fallback:value;if(!Number.isInteger(n)||n<min||n>max)fail(label+" must be an integer in "+min+".."+max+".");return n;};

function signedVolume({positions:p,indices:ix}){
 let six=0;
 for(let i=0;i<ix.length;i+=3){
  const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
  six+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
 }
 return six/6;
}

// Rings of `segments` vertices (or a single pole vertex) joined into one shell.
function skin(rings,segments){
 const positions=[],indices=[];
 const start=rings.map(ring=>{const first=positions.length/3;for(const point of ring)positions.push(...point);return first;});
 for(let r=0;r+1<rings.length;r++)for(let s=0;s<segments;s++){
  const next=(s+1)%segments;
  const a=rings[r].length===1?start[r]:start[r]+s,b=rings[r].length===1?start[r]:start[r]+next;
  const c=rings[r+1].length===1?start[r+1]:start[r+1]+s,d=rings[r+1].length===1?start[r+1]:start[r+1]+next;
  if(a!==b)indices.push(a,b,d);
  if(c!==d)indices.push(a,d,c);
 }
 if(signedVolume({positions,indices})<0)for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
 return {positions,indices};
}

// Surface of revolution around Y. The profile runs from the axis (r=0) back to
// the axis, so hollow objects are described by going up outside and down inside.
function lathe(profile,segments){
 if(!Array.isArray(profile)||profile.length<3||profile.length>200)fail("lathe profile needs 3..200 [radius, height] points.");
 const points=profile.map(point=>vec(point,2,"profile point"));
 points.forEach(([r],i)=>{
  const end=i===0||i===points.length-1;
  if(end?r!==0:r<=0)fail("lathe profile must start and end with radius 0 and stay positive in between.");
  if(i&&Math.hypot(r-points[i-1][0],points[i][1]-points[i-1][1])<1e-5)fail("lathe profile has repeated points.");
 });
 return skin(points.map(([r,y])=>r===0?[[0,y,0]]:Array.from({length:segments},(_,s)=>{
  const t=s/segments*Math.PI*2;return [r*Math.cos(t),y,r*Math.sin(t)];
 })),segments);
}

function cylinder(part,segments){
 const bottom=num(part.radiusBottom??part.radius,"radiusBottom",0.001),top=num(part.radiusTop??part.radius,"radiusTop",0.001);
 const height=num(part.height,"height",0.001),h=height/2,e=Math.min(bottom,top,height)*0.08;
 // Small chamfers keep the cap edges readable with shared, smoothed vertices.
 return lathe([[0,-h],[bottom-e,-h],[bottom,-h+e],[top,h-e],[top-e,h],[0,h]],segments);
}

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a);if(l<1e-6)fail("tube path has repeated points or folds back on itself.");return a.map(v=>v/l);};

// Capped round sweep along a path (handles, rods, stems, bent legs).
function tube(part,segments){
 const radius=num(part.radius,"radius",0.001),path=part.path;
 if(!Array.isArray(path)||path.length<2||path.length>100)fail("tube path needs 2..100 [x, y, z] points.");
 const points=path.map(point=>vec(point,3,"path point"));
 const directions=points.slice(1).map((p,i)=>unit(sub(p,points[i])));
 let normal=unit(cross(directions[0],Math.abs(directions[0][1])<0.9?[0,1,0]:[1,0,0]));
 const rings=points.map((p,i)=>{
  const before=directions[Math.max(0,i-1)],after=directions[Math.min(directions.length-1,i)];
  if(dot(before,after)<-0.5)fail("tube bends sharper than 120 degrees; add intermediate points.");
  const tangent=unit(before.map((v,a)=>v+after[a]));
  normal=unit(sub(normal,tangent.map(v=>v*dot(normal,tangent))));
  const side=cross(tangent,normal);
  return Array.from({length:segments},(_,s)=>{
   const t=s/segments*Math.PI*2;return p.map((v,a)=>v+radius*(Math.cos(t)*normal[a]+Math.sin(t)*side[a]));
  });
 });
 return skin([[points[0]],...rings,[points.at(-1)]],segments);
}

function geometryFor(part){
 const segments=count(part.segments,32,6,96,"segments");
 if(part.shape==="box"){
  const size=vec(part.size,3,"size");
  if(size.some(v=>v<0.001))fail("box sides must be at least 0.001.");
  const bevel=num(part.bevel??Math.min(...size)*0.08,"bevel",0.0001);
  return roundedBoxGeometry(size,bevel,count(part.segments,4,2,12,"box segments"));
 }
 if(part.shape==="cylinder")return cylinder(part,segments);
 if(part.shape==="lathe")return lathe(part.profile,segments);
 if(part.shape==="tube")return tube(part,count(part.segments,16,6,48,"tube segments"));
 return fail("unknown shape "+part.shape+"; use "+WORLDFORGE_ASSEMBLY_SHAPES.join(", ")+".");
}

// Babylon rotation order: roll (z), then pitch (x), then yaw (y).
function bounds(geometry,position,rotationDeg){
 const [x,y,z]=rotationDeg.map(v=>v*Math.PI/180),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<geometry.positions.length;i+=3){
  let [px,py,pz]=geometry.positions.slice(i,i+3);
  [px,py]=[px*Math.cos(z)-py*Math.sin(z),px*Math.sin(z)+py*Math.cos(z)];
  [py,pz]=[py*Math.cos(x)-pz*Math.sin(x),py*Math.sin(x)+pz*Math.cos(x)];
  [px,pz]=[px*Math.cos(y)+pz*Math.sin(y),pz*Math.cos(y)-px*Math.sin(y)];
  [px,py,pz].forEach((v,a)=>{min[a]=Math.min(min[a],v+position[a]);max[a]=Math.max(max[a],v+position[a]);});
 }
 return {min,max};
}

// Coarse check on bounding boxes: catches parts hanging in the air, not every gap.
function assertConnected(boxes,names){
 const reached=new Set([0]),queue=[0];
 while(queue.length){
  const a=boxes[queue.pop()];
  boxes.forEach((b,i)=>{
   if(!reached.has(i)&&[0,1,2].every(k=>a.min[k]<=b.max[k]+TOUCH&&b.min[k]<=a.max[k]+TOUCH)){reached.add(i);queue.push(i);}
  });
 }
 const loose=names.filter((_,i)=>!reached.has(i));
 if(loose.length)fail("parts do not touch the rest of the object: "+loose.join(", ")+".");
}

export function compileWorldForgeAssembly({name,parts}={}){
 if(typeof name!=="string"||!name.trim()||name.length>120)fail("name of 1..120 characters is required.");
 if(!Array.isArray(parts)||!parts.length||parts.length>MAX_PARTS)fail("1.."+MAX_PARTS+" parts are required.");
 const names=new Set(),boxes=[];
 const commands=parts.map(part=>{
  if(!part||typeof part.name!=="string"||!part.name.trim()||part.name.length>120||names.has(part.name))fail("every part needs a unique name.");
  names.add(part.name);
  if(part.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(part.color))fail("color must be #RRGGBB.");
  const geometry=geometryFor(part);
  assertClosedOrientedManifold(geometry);
  if(geometry.positions.length/3>20000||geometry.indices.length/3>40000)fail(part.name+" exceeds the mesh budget.");
  const position=vec(part.position??[0,0,0],3,"position"),rotation=part.rotationDeg===undefined?[0,0,0]:vec(part.rotationDeg,3,"rotationDeg");
  boxes.push(bounds(geometry,position,rotation));
  return {
   op:"GEOMETRY.CREATE_MESH",name:part.name,positions:geometry.positions,indices:geometry.indices,
   material:{color:part.color??"#8c8c8c",roughness:num(part.roughness??0.65,"roughness",0,1),metallic:num(part.metallic??0,"metallic",0,1)},
   position:{x:position[0],y:position[1],z:position[2]},rotationDeg:{x:rotation[0],y:rotation[1],z:rotation[2]}
  };
 });
 assertConnected(boxes,[...names]);
 return {name,commands};
}
