// Shared geometry editing core for the WorldForge modeler and cartographer.
// Surface sculpting operates in world space so imported models and transformed assets
// respond consistently; terrain keeps its dedicated vertical heightfield brush.
const finite = Number.isFinite;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function collectEditableGeometry(root, scene) {
  if (!root) return [];
  const meshes = [];
  if (root.getTotalVertices?.() > 0 && root.isVerticesDataPresent?.('position')) meshes.push(root);
  const descendants = root.getChildMeshes?.(false) || [];
  for (const mesh of descendants) {
    if (mesh && !mesh.isDisposed?.() && mesh.getTotalVertices?.() > 0 && mesh.isVerticesDataPresent?.('position')) meshes.push(mesh);
  }
  return [...new Set(meshes)];
}

function normalizeVector(v) {
  if (typeof v.normalize === 'function') return v.normalize();
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  v.x /= length; v.y /= length; v.z /= length;
  return v;
}

export function auditEditableMeshTopology(mesh,{areaEpsilon=1e-10}={}) {
  if(!mesh||mesh.isDisposed?.()||!mesh.isVerticesDataPresent?.('position'))throw new TypeError('An editable mesh is required.');
  const positions=mesh.getVerticesData('position')||[],indices=mesh.getIndices?.()||[];
  const triangleIndices=indices.length?indices:Array.from({length:Math.floor(positions.length/9)*3},(_,i)=>i);
  const edges=new Map();let invalidIndices=0,degenerateTriangles=0,nonFiniteVertices=0;
  for(let i=0;i<positions.length;i++)if(!finite(positions[i]))nonFiniteVertices++;
  for(let i=0;i+2<triangleIndices.length;i+=3){
    const a=triangleIndices[i],b=triangleIndices[i+1],c=triangleIndices[i+2];
    if(![a,b,c].every(v=>Number.isInteger(v)&&v>=0&&v<positions.length/3)||a===b||b===c||c===a){invalidIndices++;continue;}
    const ax=positions[a*3],ay=positions[a*3+1],az=positions[a*3+2],bx=positions[b*3],by=positions[b*3+1],bz=positions[b*3+2],cx=positions[c*3],cy=positions[c*3+1],cz=positions[c*3+2];
    const abx=bx-ax,aby=by-ay,abz=bz-az,acx=cx-ax,acy=cy-ay,acz=cz-az;
    const area2=(aby*acz-abz*acy)**2+(abz*acx-abx*acz)**2+(abx*acy-aby*acx)**2;
    if(!finite(area2)||area2<=areaEpsilon)degenerateTriangles++;
    for(const [from,to] of [[a,b],[b,c],[c,a]]){
      const key=from<to?from+':'+to:to+':'+from,edge=edges.get(key)||{count:0,direction:0};
      edge.count++;edge.direction+=from<to?1:-1;edges.set(key,edge);
    }
  }
  let boundaryEdges=0,nonManifoldEdges=0,inconsistentEdges=0;
  for(const edge of edges.values()){if(edge.count===1)boundaryEdges++;else if(edge.count>2)nonManifoldEdges++;if(edge.count===2&&edge.direction!==0)inconsistentEdges++;}
  const triangleCount=Math.floor(triangleIndices.length/3);
  return {vertices:positions.length/3,triangles:triangleCount,edges:edges.size,boundaryEdges,nonManifoldEdges,inconsistentEdges,degenerateTriangles,invalidIndices,nonFiniteVertices,watertight:triangleCount>0&&boundaryEdges===0&&nonManifoldEdges===0&&inconsistentEdges===0&&degenerateTriangles===0&&invalidIndices===0&&nonFiniteVertices===0};
}


/** Turn an open manifold surface into a closed solid shell with explicit, symmetric thickness. */
export function solidifyEditableSurface({positions,indices,thickness=.12,areaEpsilon=1e-10}={}){
 if((!Array.isArray(positions)&&!ArrayBuffer.isView(positions))||positions.length<9||positions.length%3)throw new TypeError('Solidify requires a triangle surface with XYZ positions.');
 if((!Array.isArray(indices)&&!ArrayBuffer.isView(indices))||!indices.length||indices.length%3)throw new TypeError('Solidify requires triangle indices.');
 if(!finite(thickness)||thickness<=0)throw new RangeError('Solid thickness must be positive.');
 const vertexCount=positions.length/3,edges=new Map(),faceNormals=[],vertexNormals=Array(positions.length).fill(0);
 for(let i=0;i<positions.length;i++)if(!finite(Number(positions[i])))throw new TypeError('Surface positions must be finite.');
 for(let i=0;i<indices.length;i+=3){
  const a=Number(indices[i]),b=Number(indices[i+1]),c=Number(indices[i+2]);
  if(![a,b,c].every(v=>Number.isInteger(v)&&v>=0&&v<vertexCount)||a===b||b===c||c===a)throw new TypeError('Surface contains invalid triangle indices.');
  const point=id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])];
  const pa=point(a),pb=point(b),pc=point(c),ab=pb.map((v,k)=>v-pa[k]),ac=pc.map((v,k)=>v-pa[k]);
  const normal=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],length=Math.hypot(...normal);
  if(!finite(length)||length*length<=areaEpsilon)throw new Error('Cannot solidify a degenerate surface face.');
  const n=normal.map(v=>v/length);faceNormals.push(n);
  for(const id of [a,b,c])for(let k=0;k<3;k++)vertexNormals[id*3+k]+=n[k];
  for(const [from,to] of [[a,b],[b,c],[c,a]]){
   const key=from<to?from+':'+to:to+':'+from,edge=edges.get(key)||{count:0,from,to};
   edge.count++;if(edge.count===2&&edge.from===from&&edge.to===to)edge.orientationConflict=true;
   edges.set(key,edge);
  }
 }
 const boundary=[...edges.values()].filter(edge=>edge.count===1),nonManifold=[...edges.values()].filter(edge=>edge.count>2),conflicts=[...edges.values()].filter(edge=>edge.count===2&&edge.orientationConflict);
 if(nonManifold.length)throw new Error('Cannot solidify a non-manifold surface.');
 if(conflicts.length)throw new Error('Cannot solidify inconsistent face winding.');
 if(!boundary.length)throw new Error('Solidify expects an open surface with boundary edges.');
 for(let i=0;i<vertexNormals.length;i+=3){const n=Math.hypot(vertexNormals[i],vertexNormals[i+1],vertexNormals[i+2]);if(n<=1e-12)throw new Error('Surface contains an isolated or unreferenced vertex.');vertexNormals[i]/=n;vertexNormals[i+1]/=n;vertexNormals[i+2]/=n;}
 const half=thickness/2,outPositions=new Array(positions.length*2);
 for(let i=0;i<vertexCount;i++)for(let k=0;k<3;k++){const value=Number(positions[i*3+k]),offset=vertexNormals[i*3+k]*half;outPositions[i*3+k]=value+offset;outPositions[(i+vertexCount)*3+k]=value-offset;}
 const outIndices=[];
 for(let i=0;i<indices.length;i+=3){const a=Number(indices[i]),b=Number(indices[i+1]),c=Number(indices[i+2]);outIndices.push(a,b,c,c+vertexCount,b+vertexCount,a+vertexCount);}
 for(const edge of boundary){const a=edge.from,b=edge.to;outIndices.push(a,b+vertexCount,b,a,a+vertexCount,b+vertexCount);}
 const audit=auditEditableMeshTopology({isVerticesDataPresent:kind=>kind==='position',getVerticesData:()=>outPositions,getIndices:()=>outIndices});
 if(!audit.watertight)throw new Error('Solidify produced invalid topology: '+JSON.stringify(audit));
 const normals=Array(outPositions.length).fill(0),uvs=[],minX=Math.min(...Array.from({length:vertexCount},(_,i)=>Number(positions[i*3]))),maxX=Math.max(...Array.from({length:vertexCount},(_,i)=>Number(positions[i*3]))),minZ=Math.min(...Array.from({length:vertexCount},(_,i)=>Number(positions[i*3+2]))),maxZ=Math.max(...Array.from({length:vertexCount},(_,i)=>Number(positions[i*3+2])));
 for(let i=0;i<outIndices.length;i+=3){const ids=[outIndices[i],outIndices[i+1],outIndices[i+2]],point=id=>[outPositions[id*3],outPositions[id*3+1],outPositions[id*3+2]],pa=point(ids[0]),pb=point(ids[1]),pc=point(ids[2]),ab=pb.map((v,k)=>v-pa[k]),ac=pc.map((v,k)=>v-pa[k]),n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];for(const id of ids)for(let k=0;k<3;k++)normals[id*3+k]+=n[k];}
 for(let i=0;i<normals.length;i+=3){const n=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;normals[i]/=n;normals[i+1]/=n;normals[i+2]/=n;}
 const width=maxX-minX||1,depth=maxZ-minZ||1;for(let i=0;i<outPositions.length;i+=3)uvs.push((outPositions[i]-minX)/width,(outPositions[i+2]-minZ)/depth);
 return {positions:outPositions,indices:outIndices,normals,uvs,vertexNormals,thickness,boundaryEdgeCount:boundary.length,topology:audit,uvMapping:'planar-xz'};
}

export function createSolidifiedMesh(BABYLON,scene,sourceMesh,thickness,{name=null}={}){
 if(!sourceMesh||sourceMesh.isDisposed?.()||sourceMesh.skeleton||sourceMesh.morphTargetManager||sourceMesh.isAnInstance||sourceMesh.hasThinInstances)throw new TypeError('Solidify requires a static, non-instanced editable mesh.');
 if(sourceMesh.subMeshes?.length>1)throw new Error('Solidify one material submesh at a time; split the source mesh first.');
 const positions=sourceMesh.getVerticesData?.(BABYLON.VertexBuffer?.PositionKind||'position'),indices=sourceMesh.getIndices?.();
 const geometry=solidifyEditableSurface({positions,indices,thickness});
 const mesh=new BABYLON.Mesh(name||('Solidified '+(sourceMesh.name||'surface')),scene),data=new BABYLON.VertexData();
 data.positions=geometry.positions;data.indices=geometry.indices;data.normals=geometry.normals;data.uvs=geometry.uvs;data.applyToMesh(mesh,true);
 mesh.parent=sourceMesh.parent||null;
 const copyVector=(target,source)=>{if(target?.set)target.set(source?.x||0,source?.y||0,source?.z||0);};
 copyVector(mesh.position,sourceMesh.position);copyVector(mesh.rotation,sourceMesh.rotation);copyVector(mesh.scaling,sourceMesh.scaling||{x:1,y:1,z:1});
 mesh.material=sourceMesh.material||null;mesh.isPickable=true;mesh.checkCollisions=!!sourceMesh.checkCollisions;mesh.receiveShadows=!!sourceMesh.receiveShadows;
 mesh.metadata={...(sourceMesh.metadata||{}),worldForgeSolidified:true,worldForgeSolidifyThickness:thickness,worldForgeSolidifySource:sourceMesh.name||null};
 mesh.refreshBoundingInfo?.(true);mesh.computeWorldMatrix?.(true);
 return {mesh,geometry};
}

function validateBrushDeformation(before,after,indices) {
  if(after.some(value=>!finite(value)))return false;
  if(!indices?.length)return true;
  for(let i=0;i+2<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2],offset=[a*3,b*3,c*3];
    if(!offset.every(index=>index>=0&&index+2<before.length))return false;
    const cross=positions=>{
      const ab=[positions[offset[1]]-positions[offset[0]],positions[offset[1]+1]-positions[offset[0]+1],positions[offset[1]+2]-positions[offset[0]+2]];
      const ac=[positions[offset[2]]-positions[offset[0]],positions[offset[2]+1]-positions[offset[0]+1],positions[offset[2]+2]-positions[offset[0]+2]];
      return [ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    };
    const oldNormal=cross(before),newNormal=cross(after),oldArea=Math.hypot(...oldNormal),newArea=Math.hypot(...newNormal);
    if(oldArea>1e-8&&(newArea<=1e-8||oldNormal[0]*newNormal[0]+oldNormal[1]*newNormal[1]+oldNormal[2]*newNormal[2]<=0))return false;
  }
  return true;
}

export function applySurfaceBrush(B, meshes, point, {
  radius = 2, strength = .35, mode = 'raise', planeNormal = {x:0,y:1,z:0}
} = {}) {
  const modes = new Set(['raise','lower','inflate','deflate','smooth','flatten']);
  if (!Array.isArray(meshes) || !meshes.length || !point ||
      ![point.x,point.y,point.z,radius,strength,planeNormal?.x,planeNormal?.y,planeNormal?.z].every(finite) ||
      radius <= 0 || strength < 0 || !modes.has(mode)) {
    throw new TypeError('Invalid sculpt brush input.');
  }
  const plane = normalizeVector(new B.Vector3(planeNormal.x, planeNormal.y, planeNormal.z));
  const snapshots = [];
  let changedVertices = 0, rejectedMeshes = 0;
  for (const mesh of meshes) {
    if (!mesh || mesh.isDisposed?.() || !mesh.isVerticesDataPresent?.(B.VertexBuffer.PositionKind)) continue;
    mesh.computeWorldMatrix(true);
    mesh.makeGeometryUnique?.();
    const positions = mesh.getVerticesData(B.VertexBuffer.PositionKind);
    if (!positions?.length || positions.length % 3) continue;
    const indices = mesh.getIndices?.() || [];
    const matrix = mesh.getWorldMatrix();
    const inverse = matrix.clone(); inverse.invert();
    const original = positions.slice();
    const updated = positions.slice();
    const normalKind = B.VertexBuffer.NormalKind;
    let localNormals = mesh.getVerticesData(normalKind);
    if (!localNormals || localNormals.length !== positions.length) {
      localNormals = [];
      B.VertexData.ComputeNormals(positions, indices, localNormals);
    }
    const originalNormals = mesh.getVerticesData(normalKind)?.slice() || null;
    const worldVerts = new Array(positions.length / 3);
    const worldNormals = new Array(positions.length / 3);
    const transform = B.Vector3.TransformCoordinates;
    for (let i = 0; i < worldVerts.length; i++) {
      worldVerts[i] = transform(new B.Vector3(positions[i*3],positions[i*3+1],positions[i*3+2]), matrix);
      const n = new B.Vector3(localNormals[i*3]||0,localNormals[i*3+1]||0,localNormals[i*3+2]||0);
      const wn = B.Vector3.TransformNormal ? B.Vector3.TransformNormal(n, matrix) : n;
      worldNormals[i] = normalizeVector(wn);
    }
    let neighbors = null;
    if (mode === 'smooth') {
      neighbors = Array.from({length:worldVerts.length}, () => new Set());
      for (let i=0; i+2<indices.length; i+=3) {
        const a=indices[i], b=indices[i+1], c=indices[i+2];
        if (![a,b,c].every(v=>Number.isInteger(v)&&v>=0&&v<worldVerts.length)) continue;
        neighbors[a].add(b); neighbors[a].add(c);
        neighbors[b].add(a); neighbors[b].add(c);
        neighbors[c].add(a); neighbors[c].add(b);
      }
    }
    let meshChangedVertices=0;
    for (let i=0; i<worldVerts.length; i++) {
      const v=worldVerts[i], dx=v.x-point.x, dy=v.y-point.y, dz=v.z-point.z;
      const distance=Math.hypot(dx,dy,dz);
      if (distance>radius) continue;
      const t=1-distance/radius, weight=t*t*(3-2*t);
      let target = new B.Vector3(v.x,v.y,v.z);
      if (mode==='raise' || mode==='inflate') {
        const n=worldNormals[i]; target.x+=n.x*strength*weight; target.y+=n.y*strength*weight; target.z+=n.z*strength*weight;
      } else if (mode==='lower' || mode==='deflate') {
        const n=worldNormals[i]; target.x-=n.x*strength*weight; target.y-=n.y*strength*weight; target.z-=n.z*strength*weight;
      } else if (mode==='flatten') {
        const signed=(v.x-point.x)*plane.x+(v.y-point.y)*plane.y+(v.z-point.z)*plane.z;
        const amount=signed*weight*clamp(strength,0,1);
        target.x-=plane.x*amount; target.y-=plane.y*amount; target.z-=plane.z*amount;
      } else if (mode==='smooth') {
        const ns=[...neighbors[i]];
        if (!ns.length) continue;
        let ax=0,ay=0,az=0;
        for (const n of ns) { ax+=worldVerts[n].x; ay+=worldVerts[n].y; az+=worldVerts[n].z; }
        const factor=weight*clamp(strength,0,1)/ns.length;
        target.x+=(ax/ns.length-v.x)*weight*clamp(strength,0,1);
        target.y+=(ay/ns.length-v.y)*weight*clamp(strength,0,1);
        target.z+=(az/ns.length-v.z)*weight*clamp(strength,0,1);
      }
      if (Math.hypot(target.x-v.x,target.y-v.y,target.z-v.z)<1e-10) continue;
      const local=transform(target,inverse);
      updated[i*3]=local.x; updated[i*3+1]=local.y; updated[i*3+2]=local.z;
      meshChangedVertices++;
    }
    if (updated.some((value,index)=>value!==original[index])) {
      if(!validateBrushDeformation(original,updated,indices)){rejectedMeshes++;continue;}
      changedVertices+=meshChangedVertices;
      snapshots.push({mesh,positions:original,normals:originalNormals});
      mesh.setVerticesData(B.VertexBuffer.PositionKind,updated,true,3);
      const normals=[]; B.VertexData.ComputeNormals(updated,indices,normals);
      mesh.setVerticesData(normalKind,normals,true,3);
      mesh.refreshBoundingInfo(true);
    }
  }
  return {snapshots,changedVertices,rejectedMeshes};
}

export function restoreSurfaceSnapshots(B, snapshots) {
  for (const snapshot of snapshots||[]) {
    const mesh=snapshot.mesh;
    if (!mesh || mesh.isDisposed?.()) continue;
    mesh.setVerticesData(B.VertexBuffer.PositionKind,snapshot.positions,true,3);
    if (snapshot.normals) mesh.setVerticesData(B.VertexBuffer.NormalKind,snapshot.normals,true,3);
    else {
      const normals=[]; B.VertexData.ComputeNormals(snapshot.positions,mesh.getIndices?.()||[],normals);
      mesh.setVerticesData(B.VertexBuffer.NormalKind,normals,true,3);
    }
    mesh.refreshBoundingInfo(true);
  }
}

export function applyTerrainHeightBrush(B, mesh, point, {radius=6,strength=.35,direction=1}={}) {
  if(!mesh||!point||![point.x,point.y,point.z,radius,strength,direction].every(finite)||radius<=0||strength<0||![-1,1].includes(direction)) throw new TypeError('Invalid terrain brush input.');
  if(mesh.isDisposed?.()||!mesh.isVerticesDataPresent?.(B.VertexBuffer.PositionKind)) return {snapshots:[],changedVertices:0};
  mesh.computeWorldMatrix(true);mesh.makeGeometryUnique?.();
  const positions=mesh.getVerticesData(B.VertexBuffer.PositionKind);if(!positions?.length)return {snapshots:[],changedVertices:0};
  const original=positions.slice(),updated=positions.slice(),world=B.Vector3.TransformCoordinates,matrix=mesh.getWorldMatrix(),inv=matrix.clone();inv.invert();let changedVertices=0;
  const originalNormals=mesh.getVerticesData(B.VertexBuffer.NormalKind)?.slice()||null;
  for(let i=0;i<positions.length;i+=3){
    const v=world(new B.Vector3(positions[i],positions[i+1],positions[i+2]),matrix),dx=v.x-point.x,dz=v.z-point.z,d=Math.hypot(dx,dz);
    if(d>radius)continue;
    const t=1-d/radius,weight=t*t*(3-2*t),nextY=v.y+direction*strength*weight;
    const local=B.Vector3.TransformCoordinates(new B.Vector3(v.x,nextY,v.z),inv);
    updated[i]=local.x;updated[i+1]=local.y;updated[i+2]=local.z;changedVertices++;
  }
  if(!changedVertices||!updated.some((v,i)=>v!==original[i]))return {snapshots:[],changedVertices:0};
  mesh.setVerticesData(B.VertexBuffer.PositionKind,updated,true,3);
  const normals=[];B.VertexData.ComputeNormals(updated,mesh.getIndices()||[],normals);
  if(mesh.isVerticesDataPresent(B.VertexBuffer.NormalKind))mesh.setVerticesData(B.VertexBuffer.NormalKind,normals,true,3);
  mesh.refreshBoundingInfo(true);
  return {snapshots:[{mesh,positions:original,normals:originalNormals}],changedVertices};
}
