import test from 'node:test';import assert from 'node:assert/strict';
import {inspectTriangleGeometry,evaluateModelMeshes,assertModelExportable,inspectMaterialQuality,inspectTransparentLayerIntersections,repairWorldForgeMaterials,repairWorldForgeGeometry} from './worldforge-quality-gate.mjs';
import {buildGrassTuftGeometry} from './worldforge-natural-assets.mjs';
test('valid tetrahedron passes closed topology audit',()=>{const a=inspectTriangleGeometry([0,0,0,1,0,0,0,1,0,0,0,1],[0,2,1,0,1,3,1,2,3,2,0,3]);assert.equal(a.valid,true);assert.equal(a.closed,true);assert.equal(a.boundaryEdges,0)});
test('flat-shaded duplicate vertices still produce a closed geometric shell',()=>{const points=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],faces=[[0,2,1],[0,1,3],[1,2,3],[2,0,3]],positions=[],indices=[];for(const face of faces)for(const index of face){positions.push(...points[index]);indices.push(indices.length);}const report=inspectTriangleGeometry(positions,indices);assert.equal(report.closed,true);assert.equal(report.boundaryEdges,0);});
test('open surface reports boundary edges and non-manifold topology is visible',()=>{const a=inspectTriangleGeometry([0,0,0,1,0,0,1,1,0,0,1,0],[0,1,2,0,2,3]);assert.equal(a.boundaryEdges,4);const b=inspectTriangleGeometry([0,0,0,1,0,0,1,1,0,0,1,0,0,-1,0],[0,1,2,0,1,3,0,1,4]);assert.ok(b.nonManifoldEdges>0)});
test('invalid coordinates and indices are blocked while isolated primitive pole degenerates are tolerated',()=>{assert.equal(inspectTriangleGeometry([0,0,0,1,0,0,NaN,1,0],[0,1,2]).valid,false);assert.equal(inspectTriangleGeometry([0,0,0,1,0,0,0,1,0],[0,1,9]).invalidIndices,1);const degenerate=inspectTriangleGeometry([0,0,0,1,0,0,2,0,0],[0,1,2]);assert.equal(degenerate.degenerateTriangles,1);assert.equal(degenerate.valid,true);});
test('repeated-index corrupt faces beyond the 0.1 percent tolerance are blocked',()=>{const positions=[0,0,0,1,0,0,0,1,0,2,0,0,3,0,0,2,1,0,4,0,0,5,0,0,4,1,0];const indices=[0,1,2,0,1,1,3,4,5,3,4,4,6,7,8,6,7,7,6,7,8,6,7,7,6,7,8,6,7,8];const report=inspectTriangleGeometry(positions,indices);assert.equal(report.degenerateTriangles,4);assert.equal(report.valid,false);});
test('coincident pole and cap vertices are classified separately from broken collinear faces',()=>{const report=inspectTriangleGeometry([0,0,0,0,0,0,1,0,0,0,1,0],[0,1,2,0,2,3]);assert.equal(report.collapsedTriangles,1);assert.equal(report.degenerateTriangles,0);assert.equal(report.valid,true);});
test('reverse-wound duplicate faces from double-sided builders are not misreported as non-manifold',()=>{const report=inspectTriangleGeometry([0,0,0,1,0,0,0,1,0,0,0,0,0,1,0,1,0,0],[0,1,2,3,4,5]);assert.equal(report.duplicateBackfaceTriangles,1);assert.equal(report.duplicateTriangles,0);assert.equal(report.nonManifoldEdges,0);assert.equal(report.valid,true);});
test('hard geometry blockers can never retain a perfect quality score',()=>{const broken={getVerticesData:()=>[0,0,0,1,0,0,0,1,0],getIndices:()=>[0,1,9],getTotalVertices:()=>3,material:{}};const report=evaluateModelMeshes([broken],{minTriangles:1});assert.ok(report.blockers.length>0);assert.ok(report.score<=49);});
test('geometry repair removes only collapsed zero-area cap faces and preserves valid triangles',()=>{const mesh={name:'lathe cap',subMeshes:[{}],metadata:{},getIndices(){return [0,1,2,0,2,3]},getVerticesData(){return [0,0,0,0,0,0,1,0,0,0,1,0]},setIndices(v){this.indices=[...v]},releaseSubMeshes(){this.subMeshes=[]},refreshBoundingInfo(){},updateVerticesData(){},setVerticesData(){}};const B={VertexBuffer:{PositionKind:'position',NormalKind:'normal'},SubMesh:{AddToMesh(...args){mesh.subMeshes=[{args}]}},VertexData:{ComputeNormals(_p,indices,out){for(let i=0;i<indices.length;i++)out.push(0,0,1)}}};const result=repairWorldForgeGeometry(B,[mesh]);assert.equal(result.meshesRepaired,1);assert.equal(result.removedTriangles,1);assert.deepEqual(mesh.indices,[0,2,3]);assert.equal(mesh.metadata.worldForgeGeometryRepair.remainingTriangles,1);});
test('geometry repair preserves material indices across multiple submeshes',()=>{const mesh={name:'multi material lathe',subMeshes:[{materialIndex:0,verticesStart:0,verticesCount:4,indexStart:0,indexCount:6},{materialIndex:2,verticesStart:4,verticesCount:3,indexStart:6,indexCount:3}],metadata:{},getIndices(){return [0,1,2,0,2,3,4,5,6]},getVerticesData(){return [0,0,0,0,0,0,1,0,0,0,1,0,2,0,0,3,0,0,2,1,0]},setIndices(v){this.indices=[...v]},releaseSubMeshes(){this.subMeshes=[]},refreshBoundingInfo(){},updateVerticesData(){},setVerticesData(){}};const rebuilt=[];const B={VertexBuffer:{PositionKind:'position',NormalKind:'normal'},SubMesh:{AddToMesh(...args){rebuilt.push(args);mesh.subMeshes.push({args})}},VertexData:{ComputeNormals(_p,indices,out){for(let i=0;i<indices.length;i++)out.push(0,0,1)}}};const result=repairWorldForgeGeometry(B,[mesh]);assert.equal(result.removedTriangles,1);assert.deepEqual(mesh.indices,[0,2,3,4,5,6]);assert.equal(rebuilt.length,2);assert.equal(rebuilt[1][0],2);assert.equal(rebuilt[1][3],3);});
function meshWithTriangles(count){const positions=[],indices=[];for(let i=0;i<count;i++){const n=positions.length/3,x=i*2;positions.push(x,0,0,x+1,0,0,x,1,0);indices.push(n,n+1,n+2)}return {getVerticesData:()=>positions,getIndices:()=>indices,getTotalVertices:()=>positions.length/3,material:{}}}
test('low-detail placeholders are blocked even when their indices are valid',()=>{const report=evaluateModelMeshes([meshWithTriangles(1)]);assert.ok(report.blockers.some(x=>x.includes('недостаточная геометрия')));assert.throws(()=>assertModelExportable(report),/недостаточная геометрия/)});
test('sufficient authored geometry is measurable and exportable',()=>{const report=evaluateModelMeshes([meshWithTriangles(100)]);assert.equal(report.triangles,100);assert.equal(typeof report.score,'number');assert.equal(report.visualSimilarity,'not-evaluated');assert.doesNotThrow(()=>assertModelExportable(report))});
test('geometry budgets reject excessive meshes and invalid settings',()=>{const report=evaluateModelMeshes([meshWithTriangles(100)],{maxTriangles:90});assert.ok(report.blockers.some(x=>x.includes('слишком тяжёлая геометрия')));assert.throws(()=>evaluateModelMeshes([],{maxTriangles:0}),/Invalid WorldForge quality limits/)});

test('transparent overlap audit ignores fully nested glass contents but reports partial intersections',()=>{const make=(name,alpha,min,max)=>({name,material:{name,alpha},computeWorldMatrix(){},getBoundingInfo(){return {boundingBox:{minimumWorld:{x:min[0],y:min[1],z:min[2]},maximumWorld:{x:max[0],y:max[1],z:max[2]}}}}});const glass=make('outer glass',.44,[0,0,0],[10,10,10]),liquid=make('inner liquid',.96,[2,2,2],[8,8,8]),label=make('outer label',1,[8,2,2],[12,12,8]);const report=inspectTransparentLayerIntersections([glass,liquid,label]);assert.equal(report.containedCount,1);assert.equal(report.count,1);assert.equal(report.pairs[0].overlappingMesh,'outer label');});
test('transparent crystal is recognized as reflective PBR material and requires an environment map',()=>{const material={name:'Diamond · clear optical crystal',alpha:.34,metallic:.025,roughness:.045,environmentIntensity:1.25};const report=inspectMaterialQuality([{material}],{environmentReady:false});assert.equal(report.transparentCount,1);assert.equal(report.reflectiveCount,1);assert.equal(report.details[0].intentional,true);assert.ok(report.blockers.some(x=>x.includes('окружение')));});
test('material repair calibrates crystal reflections without overexposing its transparency',()=>{const material={name:'Diamond · clear optical crystal',alpha:.34,metallic:.025,roughness:.045,environmentIntensity:1.25};const report=repairWorldForgeMaterials([{material}],{environmentIntensity:1.15});assert.equal(material.environmentIntensity,.95);assert.equal(material.alpha,.42);assert.equal(report.materials,1);});
test('glass is made less see-through while its environment reflection is restrained',()=>{const material={name:'Bottle · transparent emerald glass',alpha:.31,metallic:.04,roughness:.075,environmentIntensity:1};repairWorldForgeMaterials([{material}],{environmentIntensity:1.15});assert.equal(material.alpha,.44);assert.equal(material.environmentIntensity,.78);});
test('opaque polished metal keeps strong environment reflections',()=>{const material={name:'Wheel · forged graphite alloy',alpha:1,metallic:.88,roughness:.27,environmentIntensity:.2};repairWorldForgeMaterials([{material}],{environmentIntensity:1.15});assert.equal(material.environmentIntensity,1.15);assert.equal(material.alpha,1);});



test('foliage skips irrelevant blade-overlap scan while hard-surface intersections remain blocked',()=>{
 const positions=[0,0,0,2,0,0,0,2,0,1,-1,-1,1,2,1,1,2,-1],indices=[0,1,2,3,4,5];
 const make=category=>({metadata:{worldForgeCategory:category},getVerticesData:()=>positions,getIndices:()=>indices,getTotalVertices:()=>6,material:{}});
 const grass=evaluateModelMeshes([make('grass')],{minTriangles:1});
 assert.equal(grass.audits[0].selfIntersectionAuditComplete,false);
 assert.equal(grass.blockers.length,0);
 const receiver=evaluateModelMeshes([make('tec9-receiver')],{minTriangles:1});
 assert.equal(receiver.audits[0].selfIntersectionCount,1);
 assert.equal(receiver.audits[0].selfIntersectionAuditComplete,true);
 assert.ok(receiver.blockers.some(item=>item.includes('геометрическая ошибка')));
 const nestedGrass=make('ordinary-mesh');
 nestedGrass.metadata={};
 nestedGrass.parent={metadata:{worldForgeCategory:'grass'},parent:null};
 const inherited=evaluateModelMeshes([nestedGrass],{minTriangles:1});
 assert.equal(inherited.audits[0].selfIntersectionAuditComplete,false);
 assert.equal(inherited.blockers.length,0,'foliage category must inherit from the authored model root');
 const explicit=evaluateModelMeshes([make('unclassified')],{minTriangles:1,worldForgeCategory:'grass'});
 assert.equal(explicit.audits[0].foliageOverlapAllowed,true);
 assert.equal(explicit.blockers.length,0,'the active authored category must also be accepted explicitly');
});

test('authored grass tuft with open leaf ribbons and disconnected blades passes through inherited foliage QA',()=>{
 const geometry=buildGrassTuftGeometry({seed:71,blades:16,segments:8});
 const mesh={metadata:{},parent:{metadata:{worldForgeCategory:'grass'},parent:null},
  getVerticesData:kind=>kind==='position'?geometry.positions:null,getIndices:()=>geometry.indices,
  getTotalVertices:()=>geometry.positions.length/3,material:{}};
 const report=evaluateModelMeshes([mesh],{minTriangles:1});
 assert.equal(geometry.indices.length/3,512);
 assert.ok(report.audits[0].boundaryEdges>0,'foliage ribbons are intentionally open surfaces');
 assert.ok(report.audits[0].connectedComponentCount>1,'each authored blade is a separate connected component');
 assert.equal(report.audits[0].selfIntersectionAuditComplete,false,'foliage skips the irrelevant pairwise blade-overlap scan');
 assert.equal(report.blockers.length,0,JSON.stringify(report.blockers));
});
test('triangle geometry quality gate detects non-coplanar and coplanar self intersections',()=>{
 const crossing=inspectTriangleGeometry(
  [0,0,0, 2,0,0, 0,2,0, 1,-1,-1, 1,2,1, 1,2,-1],
  [0,1,2, 3,4,5]
 );
 assert.equal(crossing.selfIntersectionCount,1);
 assert.equal(crossing.valid,false);
 assert.match(crossing.warnings.join(' '),/self-intersecting/);
 const coplanar=inspectTriangleGeometry(
  [0,0,0, 3,0,0, 0,3,0, 1,-1,0, 3,2,0, -1,2,0],
  [0,1,2, 3,4,5]
 );
 assert.equal(coplanar.selfIntersectionCount,1);
});
test('triangle geometry quality gate ignores adjacent faces duplicated at hard-surface seams',()=>{
 const report=inspectTriangleGeometry([0,0,0,1,0,0,0,1,0, 1,0,0,1,1,0,0,1,0],[0,1,2,3,4,5]);
 assert.equal(report.selfIntersectionCount,0);
 assert.equal(report.selfIntersectionAuditComplete,true);
});
test('triangle geometry quality gate ignores adjacent faces and reports incomplete bounded audits',()=>{
 const adjacent=inspectTriangleGeometry([0,0,0,1,0,0,0,1,0,1,1,0],[0,1,2,1,3,2]);
 assert.equal(adjacent.selfIntersectionCount,0);
 assert.equal(adjacent.selfIntersectionAuditComplete,true);
 const many=inspectTriangleGeometry(
  [0,0,0,2,0,0,0,2,0, 1,-1,-1,1,2,1,1,2,-1],
  [0,1,2,3,4,5],
  {maxSelfIntersectionPairs:0}
 );
 assert.equal(many.selfIntersectionAuditComplete,false);
 assert.equal(many.valid,false);
});


test('triangle geometry QA reports disconnected islands and isolated vertices',()=>{
 const positions=[0,0,0,1,0,0,0,1,0, 5,0,0,6,0,0,5,1,0, 9,9,9];
 const indices=[0,1,2,3,4,5];
 const report=inspectTriangleGeometry(positions,indices);
 assert.equal(report.connectedComponentCount,2);
 assert.deepEqual(report.componentTriangleCounts,[1,1]);
 assert.equal(report.isolatedVertexCount,1);
 assert.equal(report.valid,true,'disconnected islands are reported but not universally forbidden');
 const connectedRequired=inspectTriangleGeometry(positions,indices,{expectedConnected:true});
 assert.equal(connectedRequired.valid,false);
});

test('opaque GLB materials ignore stale alpha-blend mode, vertex alpha and mesh visibility',()=>{
 const material={name:'TEC9 receiver · black polymer',alpha:1,transparencyMode:2,useAlphaFromAlbedoTexture:true,useAlphaFromDiffuseTexture:true,opacityTexture:{},forceDepthWrite:false,disableDepthWrite:true,needDepthPrePass:true,twoSidedLighting:true,separateCullingPass:true};
 const mesh={name:'receiver',material,visibility:.72,hasVertexAlpha:true};
 const report=repairWorldForgeMaterials([mesh]);
 assert.equal(material.alpha,1);
 assert.equal(material.transparencyMode,0);
 assert.equal(material.useAlphaFromAlbedoTexture,false);
 assert.equal(material.useAlphaFromDiffuseTexture,false);
 assert.equal(material.opacityTexture,null);
 assert.equal(material.forceDepthWrite,true);
 assert.equal(material.disableDepthWrite,false);
 assert.equal(material.needDepthPrePass,false);
 assert.equal(material.twoSidedLighting,false);
 assert.equal(material.separateCullingPass,false);
 assert.equal(mesh.visibility,1);
 assert.equal(mesh.hasVertexAlpha,false);
 assert.equal(report.opaqueMaterialCount,1);
 assert.equal(report.transparentMaterialCount,0);
 assert.equal(inspectMaterialQuality([mesh]).transparentCount,0);
});
test('generic transparency labels do not make ordinary model materials transparent by default',()=>{
 for(const name of ['transparent receiver','translucent polymer body','clear housing']){
  const material={name,alpha:.35,transparencyMode:2,useAlphaFromAlbedoTexture:true,opacityTexture:{},forceDepthWrite:false};
  const mesh={material,visibility:.7,hasVertexAlpha:true};
  repairWorldForgeMaterials([mesh]);
  assert.equal(material.alpha,1,name);
  assert.equal(material.transparencyMode,0,name);
  assert.equal(material.useAlphaFromAlbedoTexture,false,name);
  assert.equal(material.opacityTexture,null,name);
  assert.equal(mesh.visibility,1,name);
  assert.equal(mesh.hasVertexAlpha,false,name);
  assert.equal(inspectMaterialQuality([mesh]).transparentCount,0,name);
 }
});
test('explicit transparent material names retain blend while thin plastic, cellophane, water, ice and fog are allowlisted',()=>{
 for(const name of ['clear glass','thin plastic film','cellophane wrap','water surface','ice crystal','fog volume']){
  const material={name,alpha:.35,transparencyMode:2,environmentIntensity:1};
  const mesh={material,visibility:1,hasVertexAlpha:false};
  repairWorldForgeMaterials([mesh]);
  assert.equal(material.transparencyMode,2,name);
  assert.ok(material.alpha<1,name);
  assert.equal(inspectMaterialQuality([mesh],{environmentReady:true}).blockers.length,0,name);
 }
});
test('alpha-test cutout materials remain masked rather than becoming blended or fully opaque',()=>{
 const material={name:'TEC9 grip cutout texture',alpha:1,transparencyMode:1,useAlphaFromAlbedoTexture:true,forceDepthWrite:false};
 const mesh={material,visibility:1,hasVertexAlpha:false};
 repairWorldForgeMaterials([mesh]);
 assert.equal(material.transparencyMode,1);
 assert.equal(material.useAlphaFromAlbedoTexture,true);
 assert.equal(material.alpha,1);
});

test('mixed opaque and transparent submaterials cannot inherit mesh-wide vertex alpha',()=>{
 const glass={name:'clear glass panel',alpha:.4,transparencyMode:2};
 const body={name:'TEC9 polymer housing',alpha:1,transparencyMode:0};
 const mesh={material:{subMaterials:[glass,body]},visibility:.8,hasVertexAlpha:true};
 repairWorldForgeMaterials([mesh]);
 assert.equal(glass.alpha,.44);
 assert.equal(glass.transparencyMode,2);
 assert.equal(body.alpha,1);
 assert.equal(body.transparencyMode,0);
 assert.equal(mesh.visibility,1);
 assert.equal(mesh.hasVertexAlpha,false);
});

test('ordinary gun parts cannot remain alpha-tested even if GLB marks them MASK',()=>{
 const material={name:'TEC9 receiver',alpha:1,transparencyMode:1,useAlphaFromAlbedoTexture:true,backFaceCulling:false,albedoColor:{r:1,g:1,b:1,a:.2}};
 const mesh={material,visibility:1,hasVertexAlpha:true};
 repairWorldForgeMaterials([mesh]);
 assert.equal(material.transparencyMode,0);
 assert.equal(material.alpha,1);
 assert.equal(material.albedoColor.a,1);
 assert.equal(material.useAlphaFromAlbedoTexture,false);
 assert.equal(material.backFaceCulling,true);
 assert.equal(mesh.hasVertexAlpha,false);
});

test('geometry repair converts positive-volume GLB winding to Babylon outward normals',()=>{
 const positions=[0,0,0,1,0,0,0,1,0,0,0,1];
 const mesh={name:'right-handed GLB shell',subMeshes:[],metadata:{},indices:[0,2,1,0,1,3,1,2,3,2,0,3],
  getIndices(){return this.indices;},getVerticesData(){return positions;},setIndices(v){this.indices=[...v];},releaseSubMeshes(){this.subMeshes=[];},
  refreshBoundingInfo(){},isVerticesDataPresent(){return false;},setVerticesData(kind,data){this.normals=[...data];}};
 const B={VertexBuffer:{PositionKind:'position',NormalKind:'normal'},SubMesh:{AddToMesh(index,vs,vc,is,ic,target){target.subMeshes.push({index,vs,vc,is,ic});}},
  VertexData:{ComputeNormals(p,indices,out){
   const sums=Array.from({length:p.length/3},()=>[0,0,0]);
   for(let i=0;i<indices.length;i+=3){const ids=[indices[i],indices[i+1],indices[i+2]],a=ids[0]*3,b=ids[1]*3,c=ids[2]*3;
    const u=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]],v=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]];
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(const id of ids)for(let axis=0;axis<3;axis++)sums[id][axis]+=n[axis];
   }
   for(const normal of sums){const length=Math.hypot(...normal)||1;out.push(...normal.map(value=>value/length));}
  }}};
 const result=repairWorldForgeGeometry(B,[mesh]);
 assert.equal(result.meshesRepaired,1);
 assert.equal(result.details[0].windingFlipped,true);
 assert.deepEqual(mesh.indices,[0,1,2,0,3,1,1,3,2,2,3,0]);
 assert.equal(mesh.metadata.worldForgeGeometryRepair.windingFlipped,true);
 assert.equal(mesh.normals.length,positions.length);
 for(let i=0;i<positions.length;i+=3){const dot=mesh.normals[i]* (positions[i]-.25)+mesh.normals[i+1]*(positions[i+1]-.25)+mesh.normals[i+2]*(positions[i+2]-.25);assert.ok(dot>0,"Babylon normal must point away from tetrahedron center");}
});
test('geometry repair preserves already-correct negative-volume Babylon shells',()=>{
 const positions=[0,0,0,1,0,0,0,1,0,0,0,1],indices=[0,1,2,0,3,1,1,3,2,2,3,0];
 const mesh={name:'Babylon outward shell',subMeshes:[],metadata:{},getIndices(){return indices;},getVerticesData(){return positions;}};
 const B={VertexBuffer:{PositionKind:'position',NormalKind:'normal'},SubMesh:{AddToMesh(){throw new Error("No repair expected");}},VertexData:{ComputeNormals(){throw new Error("No normal rebuild expected");}}};
 const result=repairWorldForgeGeometry(B,[mesh]);
 assert.equal(result.meshesRepaired,0);
 assert.equal(result.details.length,0);
 assert.deepEqual(mesh.getIndices(),indices);
});
