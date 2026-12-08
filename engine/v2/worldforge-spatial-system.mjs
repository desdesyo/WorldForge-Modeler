// WorldForge spatial assembly: local frames, named anchors, joints and narrow-phase contact checks.
export const WORLDFORGE_SPATIAL_SCHEMA="solo.worldforge.spatial/v2";
const finite=Number.isFinite, axes=["x","y","z"];
const plain=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
const vec=(v,label)=>{if(!plain(v)||!axes.every(k=>finite(v[k])))throw new TypeError(label+" must be a finite XYZ vector");return v;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const len=v=>Math.hypot(v.x,v.y,v.z);
const norm=(v,label)=>{vec(v,label);const l=len(v);if(l<1e-9)throw new RangeError(label+" must not be zero");return {x:v.x/l,y:v.y/l,z:v.z/l};};
export function validateAnchor(anchor){
 if(!plain(anchor)||typeof anchor.id!=="string"||!anchor.id.trim())throw new TypeError("Anchor id required");
 if(typeof anchor.componentId!=="string"||!anchor.componentId.trim())throw new TypeError("Anchor componentId required");
 vec(anchor.position,"anchor position");norm(anchor.normal,"anchor normal");
 if(anchor.tangent!==undefined){const t=norm(anchor.tangent,"anchor tangent");if(Math.abs(dot(t,norm(anchor.normal,"anchor normal")))>1e-4)throw new RangeError("Anchor tangent must be perpendicular to normal");}
 return anchor;
}
export function validateJoint(joint){
 if(!plain(joint)||typeof joint.id!=="string"||!joint.id.trim())throw new TypeError("Joint id required");
 if(typeof joint.anchorA!=="string"||typeof joint.anchorB!=="string"||joint.anchorA===joint.anchorB)throw new TypeError("Joint requires two distinct anchor ids");
 if(!["contact","weld","hinge","slider","clearance"].includes(joint.type))throw new TypeError("Unsupported joint type");
 for(const k of ["minGap","maxGap","positionTolerance","angleToleranceDeg","axisToleranceDeg"])if(joint[k]!==undefined&&(!finite(joint[k])||joint[k]<0))throw new TypeError("Invalid joint "+k);for(const k of ["minTravel","maxTravel"])if(joint[k]!==undefined&&!finite(joint[k]))throw new TypeError("Invalid joint "+k);
 if(joint.minGap!==undefined&&joint.maxGap!==undefined&&joint.minGap>joint.maxGap)throw new RangeError("Joint minGap exceeds maxGap");if(joint.minTravel!==undefined&&joint.maxTravel!==undefined&&joint.minTravel>joint.maxTravel)throw new RangeError("Joint minTravel exceeds maxTravel");
 return joint;
}

const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
function projectSeparated(axis,a,b,eps){
 const l=len(axis);if(l<1e-10)return false;
 const n={x:axis.x/l,y:axis.y/l,z:axis.z/l};
 const pa=a.map(p=>dot(p,n)),pb=b.map(p=>dot(p,n));
 return Math.max(...pa)<Math.min(...pb)-eps||Math.max(...pb)<Math.min(...pa)-eps;
}
export function trianglesIntersect3D(a,b,epsilon=1e-7){
 if(!Array.isArray(a)||!Array.isArray(b)||a.length!==3||b.length!==3)throw new TypeError("Triangle requires three vertices");
 const ea=[sub(a[1],a[0]),sub(a[2],a[1]),sub(a[0],a[2])],eb=[sub(b[1],b[0]),sub(b[2],b[1]),sub(b[0],b[2])];
 const na=cross(ea[0],ea[1]),nb=cross(eb[0],eb[1]);
 const axesToTest=[na,nb];
 for(const x of ea)for(const y of eb)axesToTest.push(cross(x,y));
 for(const x of ea){axesToTest.push(cross(na,x));}
 for(const x of eb){axesToTest.push(cross(nb,x));}
 return !axesToTest.some(axis=>projectSeparated(axis,a,b,epsilon));
}
export function evaluateTriangleMeshIntersection(meshA,meshB,{epsilon=1e-6,maxTrianglePairs=250000}={}){
 const unpack=m=>{if(!plain(m)||!Array.isArray(m.positions)||!Array.isArray(m.indices)||m.positions.length%3||m.indices.length%3)throw new TypeError("Invalid triangle mesh data");const p=m.positions;return m.indices.map((_,i)=>{const n=m.indices[i];if(!Number.isInteger(n)||n<0||n>=p.length/3)throw new RangeError("Triangle index out of range");return {x:p[n*3],y:p[n*3+1],z:p[n*3+2]};});};
 const A=unpack(meshA),B=unpack(meshB),triA=[],triB=[];
 for(let i=0;i<A.length;i+=3)triA.push(A.slice(i,i+3));
 for(let i=0;i<B.length;i+=3)triB.push(B.slice(i,i+3));
 const bounds=t=>({min:{x:Math.min(...t.map(p=>p.x)),y:Math.min(...t.map(p=>p.y)),z:Math.min(...t.map(p=>p.z))},max:{x:Math.max(...t.map(p=>p.x)),y:Math.max(...t.map(p=>p.y)),z:Math.max(...t.map(p=>p.z))}});
 const ba=triA.map(bounds),bb=triB.map(bounds);let tested=0;
 for(let i=0;i<triA.length;i++)for(let j=0;j<triB.length;j++){
  if(axes.some(k=>ba[i].max[k]<bb[j].min[k]-epsilon||bb[j].max[k]<ba[i].min[k]-epsilon))continue;
  if(++tested>maxTrianglePairs)return {intersects:null,exact:false,tested,reason:"triangle-pair budget exceeded"};
  if(trianglesIntersect3D(triA[i],triB[j],epsilon))return {intersects:true,exact:true,tested};
 }
 return {intersects:false,exact:true,tested};
}

export function evaluateAnchorJoint(joint,a,b){
 validateJoint(joint);validateAnchor(a);validateAnchor(b);
 const delta={x:b.worldPosition.x-a.worldPosition.x,y:b.worldPosition.y-a.worldPosition.y,z:b.worldPosition.z-a.worldPosition.z};
 const gap=len(delta),na=norm(a.worldNormal,"world anchor A normal"),nb=norm(b.worldNormal,"world anchor B normal");
 const opposing=clamp(-dot(na,nb),-1,1),angle=Math.acos(opposing)*180/Math.PI;
 const maxGap=joint.maxGap??(joint.type==="clearance"?.02:.005),minGap=joint.minGap??0;
 const positionTolerance=joint.positionTolerance??.002,angleTolerance=joint.angleToleranceDeg??(joint.type==="contact"?15:5);
 const issues=[];let measuredPositionError=gap,travel=null,axisAngle=null;
 if(joint.type==="slider"||joint.type==="hinge"){
  if(!a.worldTangent||!b.worldTangent)issues.push({code:"JOINT_AXIS_MISSING",message:"Hinge and slider joints require tangent axes on both anchors."});
  else{
   const aa=norm(a.worldTangent,"world anchor A tangent"),ab=norm(b.worldTangent,"world anchor B tangent");
   axisAngle=Math.acos(clamp(Math.abs(dot(aa,ab)),-1,1))*180/Math.PI;
   if(axisAngle>(joint.axisToleranceDeg??3))issues.push({code:"JOINT_AXIS_MISALIGNMENT",actualDegrees:axisAngle,expectedMaxDegrees:joint.axisToleranceDeg??3});
   travel=dot(delta,aa);
   if(joint.type==="slider"){const transverse={x:delta.x-aa.x*travel,y:delta.y-aa.y*travel,z:delta.z-aa.z*travel};measuredPositionError=len(transverse);}
  }
 }
 if(joint.type==="slider"){
  if(measuredPositionError>positionTolerance)issues.push({code:"JOINT_ANCHOR_OFFSET",actual:measuredPositionError,expectedMax:positionTolerance});
  if(joint.minTravel!==undefined&&travel<joint.minTravel-positionTolerance)issues.push({code:"JOINT_TRAVEL_BELOW_MIN",actual:travel,expectedMin:joint.minTravel});
  if(joint.maxTravel!==undefined&&travel>joint.maxTravel+positionTolerance)issues.push({code:"JOINT_TRAVEL_ABOVE_MAX",actual:travel,expectedMax:joint.maxTravel});
 }else if(joint.type==="hinge"){
  if(gap>positionTolerance)issues.push({code:"JOINT_ANCHOR_OFFSET",actual:gap,expectedMax:positionTolerance});
 }else{
  if(gap<minGap-positionTolerance)issues.push({code:"JOINT_EXCESS_PENETRATION",actual:gap,expectedMin:minGap});
  if(gap>maxGap+positionTolerance)issues.push({code:"JOINT_GAP_TOO_LARGE",actual:gap,expectedMax:maxGap});
  if(angle>angleTolerance)issues.push({code:"JOINT_NORMAL_MISALIGNMENT",actualDegrees:angle,expectedMaxDegrees:angleTolerance});
 }
 return {jointId:joint.id,type:joint.type,gap,positionError:measuredPositionError,angleDegrees:angle,axisAngleDegrees:axisAngle,travel,passed:issues.length===0,issues};
}
export function evaluateSpatialAssembly(components,{required=[],joints=[],anchors=[],exactContact=null,maxOverlapPairs=2000}={}){
 const issues=[],byId=new Map(components.map(c=>[c.id,c])),anchorMap=new Map(anchors.map(a=>[a.id,a]));
 for(const id of required)if(!byId.has(id))issues.push({severity:"critical",code:"MISSING_COMPONENT",component:id});
 for(const c of components){
  if(!c.bounds||!axes.every(k=>finite(c.bounds.min?.[k])&&finite(c.bounds.max?.[k])&&c.bounds.min[k]<=c.bounds.max[k])){issues.push({severity:"critical",code:"INVALID_BOUNDS",component:c.id});continue;}
  for(const rule of c.constraints||[]){
   const target=byId.get(rule.target);if(!target){issues.push({severity:"critical",code:"MISSING_RELATION_TARGET",component:c.id,target:rule.target});continue;}if(!target.bounds)continue;
   const a=c.bounds,b=target.bounds,axis=rule.axis||({above:"y",below:"y",left_of:"x",right_of:"x",in_front_of:"z",behind:"z"}[rule.type]||"y"),tol=rule.tolerance??.01;
   let pass=true,actual=null;
   switch(rule.type){
    case "above":actual=a.min[axis]-b.max[axis];pass=actual>=-tol;break;
    case "below":actual=b.min[axis]-a.max[axis];pass=actual>=-tol;break;
    case "left_of":actual=b.min[axis]-a.max[axis];pass=actual>=-tol;break;
    case "right_of":actual=a.min[axis]-b.max[axis];pass=actual>=-tol;break;
    case "in_front_of":actual=a.min[axis]-b.max[axis];pass=actual>=-tol;break;
    case "behind":actual=b.min[axis]-a.max[axis];pass=actual>=-tol;break;
    case "inside":pass=axes.every(k=>a.min[k]>=b.min[k]-tol&&a.max[k]<=b.max[k]+tol);break;
    case "near":actual=Math.hypot(...axes.map(k=>(a.min[k]+a.max[k]-b.min[k]-b.max[k])/2));pass=actual<=(rule.maxDistance??.05);break;
    case "centered_on":actual=Math.hypot(...axes.map(k=>(a.min[k]+a.max[k]-b.min[k]-b.max[k])/2));pass=actual<=(rule.tolerance??.02);break;
    case "no_overlap":pass=!axes.every(k=>a.min[k]<=b.max[k]+tol&&a.max[k]>=b.min[k]-tol);break;
    default:issues.push({severity:"warning",code:"UNKNOWN_CONSTRAINT",component:c.id,target:rule.target});continue;
   }
   if(!pass)issues.push({severity:rule.severity||"critical",code:"SPATIAL_RELATION_FAILED",component:c.id,target:rule.target,relation:rule.type,actual});
  }
 }
 const jointReports=[];
 for(const j of joints){
  const a=anchorMap.get(j.anchorA),b=anchorMap.get(j.anchorB);
  if(!a||!b){issues.push({severity:"critical",code:"JOINT_ANCHOR_MISSING",joint:j.id,anchor:!a?j.anchorA:j.anchorB});continue;}
  const r=evaluateAnchorJoint(j,a,b);jointReports.push(r);
  for(const e of r.issues)issues.push({severity:"critical",...e,joint:j.id});
  if(exactContact&&["contact","weld","clearance"].includes(j.type)){
   const hit=exactContact(a.componentId,b.componentId);
   if(hit===true)issues.push({severity:j.type==="clearance"?"critical":"warning",code:j.type==="clearance"?"JOINT_CLEARANCE_VIOLATION":"JOINT_SURFACE_INTERSECTION_REVIEW",joint:j.id,components:[a.componentId,b.componentId],message:"Triangle-level surface intersection found; mating contact requires engineering review, clearance joints must remain separated."});
   else if(hit===null||hit===undefined)issues.push({severity:"warning",code:"JOINT_EXACT_TEST_UNAVAILABLE",joint:j.id});
  }
 }
 let overlapPairs=0;
 for(let i=0;i<components.length&&overlapPairs<maxOverlapPairs;i++)for(let j=i+1;j<components.length&&overlapPairs<maxOverlapPairs;j++){
  const a=components[i],b=components[j];if(!a.bounds||!b.bounds||a.groupId!==b.groupId)continue;
  if(axes.every(k=>a.bounds.min[k]<=b.bounds.max[k]+1e-5&&a.bounds.max[k]>=b.bounds.min[k]-1e-5)){overlapPairs++;if(a.allowIntersection!==true&&b.allowIntersection!==true)issues.push({severity:"warning",code:"AABB_OVERLAP_REVIEW",component:a.id,target:b.id});}
 }
 const critical=issues.filter(x=>x.severity==="critical").length;
 return {schema:WORLDFORGE_SPATIAL_SCHEMA,passed:critical===0,componentCount:components.length,anchorCount:anchors.length,jointCount:joints.length,jointReports,criticalIssues:critical,warningCount:issues.length-critical,issues,components};
}
