import { buildMirroredGeometry, buildLoopSubdivisionGeometry, buildBeveledGeometry, buildMfgMaterialGroups } from "./worldforge-mfg-geometry-tools.mjs?v=3-uv-material-bevel";

const finite = Number.isFinite;
const axes = new Set(["x","y","z"]);
const axisIndex = {x:0,y:1,z:2};
const edgeKey = (a,b) => a < b ? a+":"+b : b+":"+a;

function validate(data) {
  if (!data?.positions?.length || data.positions.length%3 || !data.indices?.length || data.indices.length%3) throw new TypeError("Modifier stack requires indexed triangle geometry.");
  const count=data.positions.length/3;
  if (!data.positions.every(finite) || !data.indices.every(i=>Number.isInteger(i)&&i>=0&&i<count)) throw new RangeError("Modifier stack source geometry is invalid.");
  if(data.faceMaterials&&(data.faceMaterials.length!==data.indices.length/3||!data.faceMaterials.every(i=>Number.isInteger(i)&&i>=0)))throw new RangeError("Modifier stack face-material assignments are invalid.");
}
function readFaceMaterials(mesh,triangleCount){
 const result=Array(triangleCount).fill(0);
 for(const subMesh of mesh.subMeshes||[]){
  const start=Math.max(0,Math.floor(Number(subMesh.indexStart||0)/3)),count=Math.max(0,Math.floor(Number(subMesh.indexCount||0)/3)),materialIndex=Number(subMesh.materialIndex||0);
  for(let face=start;face<Math.min(result.length,start+count);face++)result[face]=materialIndex;
 }
 const slots=mesh.material?(mesh.material.subMaterials?.length||1):0;
 if(slots&&result.some(index=>index>=slots))throw new RangeError("Source submesh refers to a missing MultiMaterial slot.");
 return result;
}
function applyMaterialGroups(B,mesh,groups,vertexCount){
 if(!groups)return;
 if(typeof B.SubMesh!=="function")throw new Error("Babylon SubMesh support is required to preserve material assignments.");
 mesh.subMeshes=[];
 for(const group of groups)new B.SubMesh(group.materialIndex,0,vertexCount,group.indexStart,group.indexCount,mesh);
}
function appendGeometry(target, source, dx=0,dy=0,dz=0, reverse=false) {
  const base=target.positions.length/3;
  for(let i=0;i<source.positions.length;i+=3) target.positions.push(source.positions[i]+dx,source.positions[i+1]+dy,source.positions[i+2]+dz);
  for(let i=0;i<source.indices.length;i+=3) {
    const a=source.indices[i]+base,b=source.indices[i+1]+base,c=source.indices[i+2]+base;
    if(reverse) target.indices.push(a,c,b); else target.indices.push(a,b,c);
  }
  if(target.uvs&&source.uvs) target.uvs.push(...source.uvs);
  if(target.faceMaterials&&source.faceMaterials) target.faceMaterials.push(...source.faceMaterials);
}

function deformGeometry(data, modifier) {
 const region=modifier.region||{},shape=region.shape||"box",falloff=Math.max(0,Number(modifier.falloff||0)),mode=modifier.deformMode||"translate";
 const min=region.min||{x:-Infinity,y:-Infinity,z:-Infinity},max=region.max||{x:Infinity,y:Infinity,z:Infinity},center=region.center||{x:0,y:0,z:0},radius=Number(region.radius||0);
 const vector=modifier.vector||{x:0,y:0,z:0},pivot=modifier.pivot||center;
 if(shape==="box"&&(!["x","y","z"].every(k=>Number.isFinite(min[k])&&Number.isFinite(max[k])&&min[k]<max[k])))throw new TypeError("Box deformation requires finite min/max XYZ bounds.");
 if(shape==="sphere"&&(!["x","y","z"].every(k=>Number.isFinite(center[k]))||!(radius>0)))throw new TypeError("Sphere deformation requires finite center and positive radius.");
 if(!["box","sphere"].includes(shape)||!["translate","scale","rotate"].includes(mode))throw new RangeError("Unsupported deformation region or mode.");
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 const positions=data.positions.slice();
 for(let i=0;i<positions.length;i+=3){
  const p={x:positions[i],y:positions[i+1],z:positions[i+2]};
  let distance,inside;
  if(shape==="box"){inside=["x","y","z"].every(k=>p[k]>=min[k]&&p[k]<=max[k]);distance=Math.min(...["x","y","z"].flatMap(k=>[p[k]-min[k],max[k]-p[k]]));}
  else {distance=radius-Math.hypot(p.x-center.x,p.y-center.y,p.z-center.z);inside=distance>=0;}
  if(!inside)continue;
  const weight=falloff>0?smooth(distance/falloff):1;if(weight<=0)continue;
  let q={...p};
  if(mode==="translate")for(const k of ["x","y","z"])q[k]+=Number(vector[k]||0)*weight;
  else if(mode==="scale")for(const k of ["x","y","z"])q[k]=pivot[k]+(q[k]-pivot[k])*(1+(Number(vector[k]??1)-1)*weight);
  else {
   const angles=["x","y","z"].map(k=>Number(vector[k]||0)*Math.PI/180*weight);let v={x:q.x-pivot.x,y:q.y-pivot.y,z:q.z-pivot.z};
   for(const [axis,a] of ["x","y","z"].map((axis,index)=>[axis,angles[index]])){
    const c=Math.cos(a),sn=Math.sin(a);
    if(axis==="x")v={x:v.x,y:v.y*c-v.z*sn,z:v.y*sn+v.z*c};
    else if(axis==="y")v={x:v.x*c+v.z*sn,y:v.y,z:-v.x*sn+v.z*c};
    else v={x:v.x*c-v.y*sn,y:v.x*sn+v.y*c,z:v.z};
   }
   q={x:pivot.x+v.x,y:pivot.y+v.y,z:pivot.z+v.z};
  }
  positions[i]=q.x;positions[i+1]=q.y;positions[i+2]=q.z;
 }
 return {...data,positions};
}

export function evaluateMfgModifierStack(baseGeometry, modifiers, {maxTriangles=120000}={}) {
  validate(baseGeometry);
  let data={positions:Array.from(baseGeometry.positions),indices:Array.from(baseGeometry.indices),uvs:baseGeometry.uvs?Array.from(baseGeometry.uvs):null,faceMaterials:baseGeometry.faceMaterials?Array.from(baseGeometry.faceMaterials):null};
  for(const modifier of modifiers||[]) {
    if(modifier.enabled===false) continue;
    if(modifier.type==="rounding") {
      data=buildBeveledGeometry(data.positions,data.indices,{width:Number(modifier.width??0.02),segments:modifier.segments??1,profile:modifier.profile??.5,selectedEdges:modifier.selectedEdges??null,clampOverlap:modifier.clampOverlap??true,angleThresholdDeg:modifier.angleThresholdDeg??1,uvs:data.uvs,faceMaterials:data.faceMaterials,bevelMaterialIndex:modifier.bevelMaterialIndex??null,maxTriangles});
    } else if(modifier.type==="subdivision") {
      const levels=Math.max(1,Math.min(3,Math.floor(modifier.levels||1)));
      for(let i=0;i<levels;i++) data=buildLoopSubdivisionGeometry(data.positions,data.indices,{maxTriangles,uvs:data.uvs,faceMaterials:data.faceMaterials});
    } else if(modifier.type==="mirror") {
      const axis=modifier.axis||"x",offset=Number(modifier.offset||0);
      if(!axes.has(axis)||!finite(offset)) throw new RangeError("Mirror modifier parameters are invalid.");
      const reflected=buildMirroredGeometry(data.positions,data.indices,{axis,offset,uvs:data.uvs,faceMaterials:data.faceMaterials});
      const combined={positions:Array.from(data.positions),indices:Array.from(data.indices),uvs:data.uvs?Array.from(data.uvs):null,faceMaterials:data.faceMaterials?Array.from(data.faceMaterials):null};
      appendGeometry(combined,reflected,0,0,0,false); data=combined;
    } else if(modifier.type==="array") {
      const count=Math.max(2,Math.min(32,Math.floor(modifier.count||2))),axis=modifier.axis||"x",spacing=Number(modifier.spacing??1);
      if(!axes.has(axis)||!finite(spacing)||spacing===0) throw new RangeError("Array modifier parameters are invalid.");
      const combined={positions:Array.from(data.positions),indices:Array.from(data.indices),uvs:data.uvs?Array.from(data.uvs):null,faceMaterials:data.faceMaterials?Array.from(data.faceMaterials):null};
      for(let i=1;i<count;i++) appendGeometry(combined,data,axis==="x"?spacing*i:0,axis==="y"?spacing*i:0,axis==="z"?spacing*i:0);
      data=combined;
    } else if(modifier.type==="deform") {
      data=deformGeometry(data,modifier);
    } else throw new RangeError("Unsupported live modifier: "+modifier.type);
    if(data.indices.length/3>maxTriangles) throw new RangeError("Modifier stack exceeds the triangle budget.");
  }
  validate(data);
  return {...data,materialGroups:buildMfgMaterialGroups(data.faceMaterials),vertexCount:data.positions.length/3,triangleCount:data.indices.length/3};
}

export function createMfgLiveModifierStack(B, scene, source, {maxTriangles=120000,onUpdate=()=>{}}={}) {
  if(!B?.Mesh||!B?.VertexData||!scene||!source?.getVerticesData||!source?.getIndices) throw new TypeError("Babylon scene and source mesh are required.");
  const positionKind=B.VertexBuffer?.PositionKind||"position",uvKind=B.VertexBuffer?.UVKind||"uv";
  const base={positions:Array.from(source.getVerticesData(positionKind)||[]),indices:Array.from(source.getIndices()||[]),uvs:source.getVerticesData(uvKind)?Array.from(source.getVerticesData(uvKind)):null};
  base.faceMaterials=readFaceMaterials(source,base.indices.length/3);
  validate(base);
  const modifiers=[]; let preview=null,disposed=false,applying=false;
  const rebuild=()=>{
    if(disposed) throw new Error("Modifier stack is disposed.");
    const data=evaluateMfgModifierStack(base,modifiers,{maxTriangles});
    if(preview&&!preview.isDisposed?.()) preview.dispose(false,true);
    preview=new B.Mesh((source.name||"mesh")+" · LIVE MODIFIERS",scene);
    const vd=new B.VertexData(); vd.positions=data.positions;vd.indices=data.indices;
    const normals=[];B.VertexData.ComputeNormals(data.positions,data.indices,normals);vd.normals=normals;
    if(data.uvs) vd.uvs=data.uvs;
    vd.applyToMesh(preview,true);
    applyMaterialGroups(B,preview,data.materialGroups,data.vertexCount);
    preview.material=source.material||null;preview.parent=source.parent||null;
    for(const key of ["position","rotation","scaling"]) if(preview[key]?.copyFrom&&source[key]) preview[key].copyFrom(source[key]);
    preview.isVisible=true;preview.isPickable=source.isPickable;
    preview.metadata={...(source.metadata||{}),worldForgeMfg:{operation:"live-modifier-stack",sourceMesh:source.name||"unnamed",modifierCount:modifiers.length,triangleCount:data.triangleCount}};
    source.isVisible=false;
    onUpdate({data,modifiers:modifiers.map(m=>({...m})),preview});
    return {data,preview};
  };
  const api={
    source, get preview(){return preview;}, get modifiers(){return modifiers.map(m=>({...m}));},
    add(type,params={}) {
      if(!["mirror","subdivision","rounding","array","deform"].includes(type)) throw new RangeError("Unsupported live modifier type.");
      if(params.bevelMaterialIndex!==undefined&&params.bevelMaterialIndex!==null){const slots=source.material?.subMaterials?.length||1;if(!Number.isInteger(params.bevelMaterialIndex)||params.bevelMaterialIndex<0||params.bevelMaterialIndex>=slots)throw new RangeError("Bevel material slot is outside the source material list.");}
      const item={id:"mfg-mod-"+(typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random()),type,enabled:true,axis:params.axis||"x",offset:Number(params.offset||0),levels:Math.max(1,Math.min(3,Math.floor(params.levels||1))),count:Math.max(2,Math.min(32,Math.floor(params.count||3))),spacing:Number(params.spacing??.12),width:Number(params.width??.02),bevelMaterialIndex:params.bevelMaterialIndex??null,deformMode:params.deformMode||"translate",region:params.region?structuredClone(params.region):null,vector:params.vector?structuredClone(params.vector):{x:0,y:0,z:0},pivot:params.pivot?structuredClone(params.pivot):{x:0,y:0,z:0},falloff:Number(params.falloff||0)};
      modifiers.push(item);try{rebuild();}catch(error){modifiers.pop();throw error;}return item.id;
    },
    update(id,patch) {const item=modifiers.find(m=>m.id===id);if(!item)throw new Error("Modifier not found.");const before={...item};Object.assign(item,patch);try{rebuild();}catch(error){Object.assign(item,before);rebuild();throw error;}return item;},
    remove(id) {const i=modifiers.findIndex(m=>m.id===id);if(i<0)return false;const [item]=modifiers.splice(i,1);try{rebuild();}catch(error){modifiers.splice(i,0,item);rebuild();throw error;}return true;},
    move(id,direction) {const i=modifiers.findIndex(m=>m.id===id),j=i+direction;if(i<0||j<0||j>=modifiers.length)return false;[modifiers[i],modifiers[j]]=[modifiers[j],modifiers[i]];try{rebuild();}catch(error){[modifiers[i],modifiers[j]]=[modifiers[j],modifiers[i]];rebuild();throw error;}return true;},
    refreshSource() {
      base.positions=Array.from(source.getVerticesData(positionKind)||[]);base.indices=Array.from(source.getIndices()||[]);const uv=source.getVerticesData(uvKind);base.uvs=uv?Array.from(uv):null;base.faceMaterials=readFaceMaterials(source,base.indices.length/3);validate(base);return rebuild();
    },
    rebuild,
    apply() {
      const data=evaluateMfgModifierStack(base,modifiers,{maxTriangles});
      if(typeof source.setVerticesData!=="function"||typeof source.setIndices!=="function")throw new Error("Source mesh does not support editable geometry updates.");
      applying=true;
      source.setVerticesData(positionKind,data.positions,true);
      source.setIndices(data.indices);
      applyMaterialGroups(B,source,data.materialGroups,data.vertexCount);
      const normals=[];B.VertexData.ComputeNormals(data.positions,data.indices,normals);source.setVerticesData(B.VertexBuffer?.NormalKind||"normal",normals,true);
      if(data.uvs)source.setVerticesData(uvKind,data.uvs,true);else source.removeVerticesData?.(uvKind);
      source.refreshBoundingInfo?.();source.isVisible=true;
      if(preview&&!preview.isDisposed?.())preview.dispose(false,true);preview=null;modifiers.length=0;
      onUpdate({data,modifiers:[],preview:null,applied:true});
      return {vertices:data.vertexCount,triangles:data.triangleCount};
    },
    dispose() {if(disposed)return;disposed=true;if(preview&&!preview.isDisposed?.())preview.dispose(false,true);preview=null;if(!source.isDisposed?.())source.isVisible=true;modifiers.length=0;}
  };
  const geometryObservable=source.geometry?.onGeometryUpdatedObservable;
  const geometryObserver=geometryObservable?.add?.(()=>{if(!disposed&&!applying){try{api.refreshSource();}catch(error){onUpdate({error,modifiers:api.modifiers,preview});}}});
  const originalDispose=api.dispose;
  api.dispose=()=>{if(geometryObserver)geometryObservable?.remove?.(geometryObserver);originalDispose();};
  return api;
}
