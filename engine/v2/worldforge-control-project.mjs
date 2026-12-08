import { buildNaturalAssetGeometry } from './worldforge-natural-assets.mjs';
import { scatterAuthoredBiome } from './worldforge-cartography.mjs';

const CATEGORIES=['grass','forest-litter','stone','root','branch','moss','lichen','small-vegetation','rubble'];
const MATERIALS={grass:'grass','forest-litter':'forest',stone:'stone',root:'forest',branch:'forest',moss:'forest',lichen:'forest','small-vegetation':'forest',rubble:'gravel'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const gaussian=(v,s)=>Math.exp(-Math.pow(v/s,2));

export function createWorldForgeControlProject({seed=20261206,terrainSegments=64,assetSeed=31}={}){
 if(!Number.isInteger(seed)||!Number.isInteger(terrainSegments)||terrainSegments<24||terrainSegments>128)throw new RangeError('Control project seed or terrain resolution is invalid.');
 const width=120,depth=120,minHeight=-24,maxHeight=30,segmentsX=terrainSegments,segmentsZ=terrainSegments;
 const heightAt=(x,z)=>{
  const ridge=24*gaussian(x+30,13)*gaussian(z-7,52);
  const ravine=-22*gaussian(x,8)*gaussian(z,58);
  const shoulder=11*gaussian(x-36,16)*gaussian(z-18,32);
  const glade=gaussian(x-27,16)*gaussian(z-23,17);
  const noise=(Math.sin(x*.19+seed*.001)*Math.cos(z*.14-seed*.002)+Math.sin((x+z)*.07))*0.55;
  return (ridge+ravine+shoulder+noise)*(1-.88*glade)+1.2*glade;
 };
 const sampleSlope=(x,z)=>Math.atan(Math.hypot(heightAt(x+.5,z)-heightAt(x-.5,z),heightAt(x,z+.5)-heightAt(x,z-.5)))*180/Math.PI;
 const heights=[];
 for(let z=0;z<=segmentsZ;z++)for(let x=0;x<=segmentsX;x++){
  const wx=(x/segmentsX-.5)*width,wz=(z/segmentsZ-.5)*depth;
  heights.push(clamp((heightAt(wx,wz)-minHeight)/(maxHeight-minHeight),0,1));
 }
 const assets=CATEGORIES.map((category,index)=>{
  const size={grass:.85,'forest-litter':1.4,stone:1.25,root:1.1,branch:.9,moss:1.35,lichen:.9,'small-vegetation':1.15,rubble:1.5}[category];
  const geometry=buildNaturalAssetGeometry(category,{seed:assetSeed+index*97,size,detail:category==='rubble'?3:2,blades:category==='grass'?16:22,sampleHeight:heightAt});
  return {id:'control-'+category,category,materialPreset:MATERIALS[category],geometry};
 });
 const sourceMeshes=assets.map(asset=>({metadata:{worldForgeCategory:asset.category},createInstance(){return {name:asset.id};}}));
 const sourceIndex=Object.fromEntries(CATEGORIES.map((category,index)=>[category,index]));
 const bounds={minX:-56,maxX:56,minZ:-56,maxZ:56};
 const exclusionZones=[{x:27,z:23,radius:14},{x:-45,z:-43,radius:8}];
 const placements=scatterAuthoredBiome({sourceMeshes,count:480,density:.82,bounds,seed,sampleHeight:heightAt,sampleSlope,maxSlopeDegrees:75,excludeZones:exclusionZones,distribution:'category',clusterCount:8,clusterRadius:8,manualPlacements:[
  {x:-39,z:23,sourceIndex:sourceIndex.stone,scale:1.9,rotationY:.35},
  {x:-34,z:27,sourceIndex:sourceIndex.rubble,scale:1.6,rotationY:1.1},
  {x:18,z:-35,sourceIndex:sourceIndex.root,scale:1.3,rotationY:.7},
  {x:44,z:45,sourceIndex:sourceIndex.moss,scale:1.5,rotationY:0}
 ]});
 const trail=buildNaturalAssetGeometry('trail',{seed:seed+700,size:1,points:[[-53,0,-42],[-34,0,-27],[-12,0,-12],[12,0,5],[27,0,23],[52,0,38]],width:2.4,depth:.045,segments:36,across:8,sampleHeight:heightAt});
 const erosion=buildNaturalAssetGeometry('erosion',{seed:seed+701,size:1,points:[[-7,0,-55],[-3,0,-30],[0,0,-4],[5,0,22],[8,0,54]],width:5.2,depth:1.35,segments:40,across:10,sampleHeight:heightAt});
 const categoryCounts=Object.fromEntries(CATEGORIES.map(category=>[category,placements.filter(p=>p.category===category).length]));
 const minSample=Math.min(...heights.map(h=>minHeight+h*(maxHeight-minHeight))),maxSample=Math.max(...heights.map(h=>minHeight+h*(maxHeight-minHeight)));
 const inspectGeometry=(name,geometry)=>{
  const issues=[],vertexCount=geometry.positions.length/3;
  if(!vertexCount||geometry.positions.length%3!==0||geometry.normals.length!==geometry.positions.length||geometry.uvs.length!==vertexCount*2||!geometry.indices.length||geometry.indices.length%3!==0)issues.push('invalid-buffer-shape');
  if(!geometry.positions.every(Number.isFinite)||!geometry.normals.every(Number.isFinite)||!geometry.uvs.every(Number.isFinite))issues.push('non-finite-buffer-value');
  if(geometry.topology.degenerateFaces>0)issues.push('degenerate-faces');
  if(geometry.topology.nonManifoldEdges>0)issues.push('non-manifold-edges');
  if(geometry.topology.inconsistentEdges>0)issues.push('inconsistent-edge-winding');
  if(!geometry.bounds||![...geometry.bounds.min,...geometry.bounds.max].every(Number.isFinite))issues.push('invalid-bounds');
  return issues.length?{name,issues}:null;
 };
 const geometryIssues=assets.map(asset=>inspectGeometry(asset.category,asset.geometry)).filter(Boolean);
 const pathGeometryIssues=[inspectGeometry('trail',trail),inspectGeometry('erosion',erosion)].filter(Boolean);
 const geometrySet=[...assets.map(asset=>asset.geometry),trail,erosion];
 const prototypeVertices=geometrySet.reduce((sum,g)=>sum+g.positions.length/3,0);
 const prototypeTriangles=geometrySet.reduce((sum,g)=>sum+g.indices.length/3,0);
 const estimatedUploadBytes=geometrySet.reduce((sum,g)=>sum+(g.positions.length+g.normals.length+g.uvs.length+g.indices.length)*4,0);
 const estimatedDrawCalls=1+assets.length+2;
 const mobileBudget={maxPrototypeVertices:30000,maxPrototypeTriangles:30000,maxEstimatedDrawCalls:16,maxInstances:600};
 const performance={prototypeVertices,prototypeTriangles,estimatedUploadBytes,estimatedDrawCalls,instancedPlacements:placements.length,mobileBudget,withinBudget:prototypeVertices<=mobileBudget.maxPrototypeVertices&&prototypeTriangles<=mobileBudget.maxPrototypeTriangles&&estimatedDrawCalls<=mobileBudget.maxEstimatedDrawCalls&&placements.length<=mobileBudget.maxInstances};
 const qa={passed:minSample<-12&&maxSample>15&&placements.length>=180&&geometryIssues.length===0&&pathGeometryIssues.length===0&&performance.withinBudget,geometry:{assetIssues:geometryIssues,pathIssues:pathGeometryIssues},terrain:{width,depth,segmentsX,segmentsZ,minHeight:minSample,maxHeight:maxSample,vertices:heights.length},assets:{count:assets.length,categories:CATEGORIES,geometryIssues},scatter:{placements:placements.length,categoryCounts,excludedZones:exclusionZones.length},paths:{trailTriangles:trail.topology.triangleCount,erosionTriangles:erosion.topology.triangleCount},performance};
 return {kind:'worldforge-control-project',version:1,id:'worldforge-control-ridge-ravine-glade',name:'Ridge · ravine · forest glade',seed,terrain:{width,depth,segmentsX,segmentsZ,minHeight,maxHeight,heights},assets,placements,paths:{trail,erosion},materials:[...new Set(Object.values(MATERIALS)),'wornTrail'],bounds,exclusionZones,qa,sampleHeight:heightAt,sampleSlope};
}
