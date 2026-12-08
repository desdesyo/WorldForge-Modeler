import test from 'node:test';
import assert from 'node:assert/strict';
import {applySurfaceBrush,auditEditableMeshTopology,collectEditableGeometry,restoreSurfaceSnapshots,solidifyEditableSurface,createSolidifiedMesh} from './worldforge-unified-editing.mjs';

class Vec3 {
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  normalize(){const n=Math.hypot(this.x,this.y,this.z)||1;this.x/=n;this.y/=n;this.z/=n;return this;}
  static TransformCoordinates(v,m){return new Vec3(v.x+m.offset.x,v.y+m.offset.y,v.z+m.offset.z);}
  static TransformNormal(v,m){return new Vec3(v.x,v.y,v.z);}
}
class Matrix {
  constructor(){this.offset=new Vec3();}
  clone(){const m=new Matrix();m.offset=new Vec3(this.offset.x,this.offset.y,this.offset.z);return m;}
  invert(){this.offset.x=-this.offset.x;this.offset.y=-this.offset.y;this.offset.z=-this.offset.z;return this;}
}
const B={
  VertexBuffer:{PositionKind:'position',NormalKind:'normal'},Vector3:Vec3,
  VertexData:{ComputeNormals(positions,indices,out){for(let i=0;i<positions.length;i+=3)out.push(0,1,0);}}
};
function meshFixture(positions,indices,normals){
  const data={position:positions.slice(),normal:normals.slice()};
  return {
    name:'fixture',isDisposed:()=>false,getTotalVertices:()=>data.position.length/3,
    isVerticesDataPresent:k=>!!data[k],getVerticesData:k=>data[k],getIndices:()=>indices,
    getWorldMatrix:()=>new Matrix(),computeWorldMatrix(){},makeGeometryUnique(){},
    setVerticesData(k,v){data[k]=v.slice();},updateVerticesData(k,v){data[k]=v.slice();},refreshBoundingInfo(){},
    get positions(){return data.position;},get normals(){return data.normal;}
  };
}

test('editable geometry collection includes a mesh root and its editable descendants once',()=>{
  const child=meshFixture([0,0,0,1,0,0,0,0,1],[0,1,2],[0,1,0,0,1,0,0,1,0]);
  const root={getTotalVertices:()=>0,getChildMeshes:()=>[child,child]};
  assert.deepEqual(collectEditableGeometry(root),[child]);
  assert.deepEqual(collectEditableGeometry(child),[child]);
});

test('3D inflate displaces vertices along their surface normals, not world Y only',()=>{
  const m=meshFixture([0,0,0,1,0,0,0,0,1],[0,1,2],[1,0,0,1,0,0,1,0,0]);
  const before=m.positions.slice();
  const result=applySurfaceBrush(B,[m],{x:.3,y:0,z:.3},{radius:3,strength:.5,mode:'inflate'});
  assert.ok(result.changedVertices>0);
  assert.ok(m.positions[0]>before[0]);
  assert.equal(m.positions[1],before[1]);
  assert.equal(result.snapshots.length,1);
});

test('deflate moves inward and restore returns exact original positions and normals',()=>{
  const original=[0,0,0,1,0,0,0,0,1],normals=[1,0,0,1,0,0,1,0,0];
  const m=meshFixture(original,[0,1,2],normals);
  const result=applySurfaceBrush(B,[m],{x:0,y:0,z:0},{radius:4,strength:.4,mode:'deflate'});
  assert.ok(m.positions[0]<original[0]);
  restoreSurfaceSnapshots(B,result.snapshots);
  assert.deepEqual(m.positions,original);
  assert.deepEqual(m.normals,normals);
});

test('smooth brush averages the full XYZ neighborhood',()=>{
  const m=meshFixture([0,0,0,1,1,0,0,0,1,1,0,1],[0,1,2,1,3,2],Array(12).fill(0).flatMap((_,i)=>i%3===1?[1]:[0]));
  const before=m.positions.slice();
  applySurfaceBrush(B,[m],{x:.5,y:.25,z:.5},{radius:5,strength:1,mode:'smooth'});
  assert.notDeepEqual(m.positions,before);
  assert.notEqual(m.positions[1],before[1]);
  assert.notEqual(m.positions[3],before[3]);
});

test('flatten projects points onto the brush plane and invalid sculpt modes are rejected',()=>{
  const m=meshFixture([0,2,0,1,3,0,0,4,1],[0,1,2],[0,1,0,0,1,0,0,1,0]);
  const before=m.positions.slice();
  applySurfaceBrush(B,[m],{x:0,y:1,z:0},{radius:5,strength:1,mode:'flatten'});
  for(let index=1;index<m.positions.length;index+=3)assert.ok(Math.abs(m.positions[index]-1)<Math.abs(before[index]-1),'each affected vertex must move toward the flatten plane according to brush falloff');
  assert.throws(()=>applySurfaceBrush(B,[m],{x:0,y:0,z:0},{mode:'unknown'}),/Invalid sculpt brush/);
});

test('topology audit distinguishes a closed tetrahedron from an open surface',()=>{
  const closed=meshFixture([0,0,0,1,0,0,0,1,0,0,0,1],[0,2,1,0,1,3,0,3,2,1,2,3],Array(12).fill(0));
  const open=meshFixture([0,0,0,1,0,0,0,1,0],[0,1,2],Array(9).fill(0));
  assert.equal(auditEditableMeshTopology(closed).watertight,true);
  assert.equal(auditEditableMeshTopology(closed).boundaryEdges,0);
  assert.equal(auditEditableMeshTopology(open).watertight,false);
  assert.equal(auditEditableMeshTopology(open).boundaryEdges,3);
});

test('sculpt brush rejects a deformation that flips or collapses a triangle',()=>{
  const m=meshFixture([0,0,0,.000001,0,0,0,0,.1],[0,1,2],[0,1,0,0,1,0,0,1,0]);
  const before=m.positions.slice();
  const result=applySurfaceBrush(B,[m],{x:0,y:0,z:0},{radius:2,strength:1,mode:'flatten',planeNormal:{x:1,y:0,z:0}});
  assert.deepEqual(m.positions,before);
  assert.equal(result.snapshots.length,0);
  assert.equal(result.rejectedMeshes,1);
});


test('shared solidify operation adds controlled thickness and returns a watertight shell',()=>{
 const result=solidifyEditableSurface({positions:[0,0,0,2,0,0,2,2,0,0,2,0],indices:[0,1,2,0,2,3],thickness:.2});
 assert.equal(result.boundaryEdgeCount,4);
 assert.equal(result.positions.length/3,8);
 assert.equal(result.indices.length/3,12);
 assert.equal(result.topology.watertight,true);
 assert.equal(result.normals.length,result.positions.length);
 assert.equal(result.uvs.length,result.positions.length/3*2);
 assert.equal(result.thickness,.2);
});
test('shared solidify operation rejects closed, non-manifold and degenerate surfaces',()=>{
 const closed={positions:[0,0,0,1,0,0,0,1,0,0,0,1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};
 assert.throws(()=>solidifyEditableSurface({...closed,thickness:.2}),/open surface/);
 assert.throws(()=>solidifyEditableSurface({positions:[0,0,0,1,0,0,0,1,0,1,1,0],indices:[0,1,2,1,2,3,0,1,3],thickness:.2}),/non-manifold|inconsistent/);
 assert.throws(()=>solidifyEditableSurface({positions:[0,0,0,1,0,0,2,0,0],indices:[0,1,2],thickness:.2}),/degenerate/);
});


test('Babylon solidify creates a separate selectable watertight mesh and preserves the source',()=>{
 class FakeMeshOut{
  constructor(name,scene){this.name=name;this.scene=scene;this.position={set(x,y,z){Object.assign(this,{x,y,z})}};this.rotation={set(x,y,z){Object.assign(this,{rx:x,ry:y,rz:z})}};this.scaling={set(x,y,z){Object.assign(this,{sx:x,sy:y,sz:z})}};this.metadata={};}
  refreshBoundingInfo(){} computeWorldMatrix(){}
 }
 class FakeVertexData{applyToMesh(mesh){mesh.positions=this.positions;mesh.indices=this.indices;mesh.normals=this.normals;mesh.uvs=this.uvs;}}
 const source=meshFixture([0,0,0,2,0,0,2,2,0,0,2,0],[0,1,2,0,2,3],Array(12).fill(0));
 source.position={x:4,y:2,z:3};source.rotation={x:0,y:.5,z:0};source.scaling={x:1,y:1,z:1};source.material={name:'source'};
 const result=createSolidifiedMesh({Mesh:FakeMeshOut,VertexData:FakeVertexData,VertexBuffer:{PositionKind:'position'}},{},source,.25);
 assert.notEqual(result.mesh,source);
 assert.equal(result.mesh.positions.length/3,8);
 assert.equal(result.mesh.indices.length/3,12);
 assert.equal(result.mesh.material,source.material);
 assert.equal(result.mesh.position.x,4);
 assert.equal(result.geometry.topology.watertight,true);
 assert.equal(source.positions.length/3,4,'the original surface is not modified');
});
