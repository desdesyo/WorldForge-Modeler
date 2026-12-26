// Real, reversible geometry operations for the blue WorldForge MFG workbench.
// Source meshes are never modified. Every operation creates a separate authored mesh.
const finite=Number.isFinite;
const AXES=new Set(["x","y","z"]);
function validateGeometry(positions,indices){
 if((!Array.isArray(positions)&&!ArrayBuffer.isView(positions))||(!Array.isArray(indices)&&!ArrayBuffer.isView(indices))||!positions.length||positions.length%3||!indices.length||indices.length%3)throw new TypeError("A valid indexed triangle mesh is required.");
 const count=positions.length/3;
 for(const value of positions)if(!finite(Number(value)))throw new TypeError("Mesh positions must be finite.");
 for(const index of indices)if(!Number.isInteger(Number(index))||index<0||index>=count)throw new RangeError("Mesh contains an invalid triangle index.");
}
const edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
export function buildMfgMaterialGroups(faceMaterials){if(!faceMaterials)return null;const groups=[];for(let i=0;i<faceMaterials.length;){const materialIndex=Number(faceMaterials[i]);let end=i+1;while(end<faceMaterials.length&&Number(faceMaterials[end])===materialIndex)end++;groups.push({materialIndex,indexStart:i*3,indexCount:(end-i)*3});i=end;}return groups;}

export function buildBeveledGeometry(positions,indices,{width=.02,maxTriangles=120000,segments=1,profile=.5,selectedEdges=null,clampOverlap=true,angleThresholdDeg=1,uvs=null,faceMaterials=null,bevelMaterialIndex=null}={}){
 validateGeometry(positions,indices);
 if(!finite(width)||width<=0)throw new RangeError("Bevel width must be a positive finite distance.");
 if(!Number.isInteger(segments)||segments<1||segments>8)throw new RangeError("Bevel segments must be 1..8.");
 if(!finite(profile)||profile<0||profile>1)throw new RangeError("Bevel profile must be 0..1.");
 if(typeof clampOverlap!=="boolean")throw new TypeError("Bevel clampOverlap must be boolean.");
 if(!finite(angleThresholdDeg)||angleThresholdDeg<0||angleThresholdDeg>179)throw new RangeError("Bevel angleThresholdDeg must be 0..179.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1)throw new RangeError("Bevel maxTriangles must be a positive integer.");
 const count=positions.length/3;
 if(uvs!==null&&((!Array.isArray(uvs)&&!ArrayBuffer.isView(uvs))||uvs.length!==count*2||!Array.from(uvs).every(v=>finite(Number(v)))))throw new RangeError("Bevel UV0 must contain two finite values per source vertex.");
 if(faceMaterials!==null&&((!Array.isArray(faceMaterials)&&!ArrayBuffer.isView(faceMaterials))||faceMaterials.length!==indices.length/3||!Array.from(faceMaterials).every(v=>Number.isInteger(Number(v))&&Number(v)>=0)))throw new RangeError("Bevel faceMaterials must contain one non-negative material index per source triangle.");
 if(bevelMaterialIndex!==null&&(!Number.isInteger(bevelMaterialIndex)||bevelMaterialIndex<0))throw new RangeError("Bevel bevelMaterialIndex must be a non-negative integer.");
 const point=id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])],add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=a=>Math.hypot(...a),norm=a=>{const l=length(a);return l>1e-12?mul(a,1/l):[0,0,0];},key=(a,b)=>a<b?a+":"+b:b+":"+a;
 const faces=[],edges=new Map(),vertexNormals=Array.from({length:count},()=>[]),vertexMaterials=Array.from({length:count},()=>[]);
 for(let f=0;f<indices.length;f+=3){
  const ids=[Number(indices[f]),Number(indices[f+1]),Number(indices[f+2])],p=ids.map(point),normal=norm(cross(sub(p[1],p[0]),sub(p[2],p[0])));
  if(length(normal)<.99)throw new Error("Bevel blocked: degenerate triangle.");
  const center=mul(p.reduce((sum,v)=>add(sum,v),[0,0,0]),1/3);
  const safe=Math.min(...[0,1,2].map(i=>length(sub(p[(i+1)%3],p[i]))*.45),...[0,1,2].map(i=>{const a=p[(i+1)%3],b=p[(i+2)%3];return Math.abs(dot(sub(p[i],a),norm(cross(sub(b,a),normal))))*.45;}));
  const fi=faces.length,materialIndex=faceMaterials?Number(faceMaterials[fi]):0,face={ids,normal,center,safe,edgePoints:[],index:fi,materialIndex};faces.push(face);
  for(const id of ids){vertexNormals[id].push(normal);vertexMaterials[id].push(materialIndex);}
  for(let i=0;i<3;i++){const a=ids[i],b=ids[(i+1)%3],k=key(a,b),edge=edges.get(k)||{a:Math.min(a,b),b:Math.max(a,b),sides:[]};edge.sides.push({face:fi,start:a,end:b,corner:i,next:(i+1)%3});edges.set(k,edge);}
 }
 for(const edge of edges.values())if(edge.sides.length!==2)throw new Error("Bevel requires a closed two-manifold mesh; open or non-manifold edges must be repaired first.");
 let selected=null;
 if(selectedEdges!==null){if(!Array.isArray(selectedEdges)||!selectedEdges.length)throw new TypeError("Bevel selectedEdges must be a non-empty array of vertex-index pairs.");selected=new Set();for(const pair of selectedEdges){if(!Array.isArray(pair)||pair.length!==2||!pair.every(v=>Number.isInteger(v)&&v>=0&&v<count)||pair[0]===pair[1])throw new TypeError("Bevel selectedEdges entries must be distinct vertex-index pairs.");const k=key(pair[0],pair[1]);if(!edges.has(k))throw new RangeError("Bevel selected edge "+k+" does not exist.");selected.add(k);}}
 let clampedEdges=0,selectedEdgeCount=0;
 const thresholdCos=Math.cos(angleThresholdDeg*Math.PI/180);
 for(const [k,edge] of edges){const faceA=faces[edge.sides[0].face],faceB=faces[edge.sides[1].face],angleCos=Math.max(-1,Math.min(1,dot(faceA.normal,faceB.normal))),chosen=selected===null?angleCos<thresholdCos:selected.has(k);let w=chosen?width:0;if(chosen){selectedEdgeCount++;if(clampOverlap){const safe=Math.min(faces[edge.sides[0].face].safe,faces[edge.sides[1].face].safe);if(w>safe){w=safe;clampedEdges++;}}}edge.width=w;}
 // Offset each selected edge into its own face plane. Both incident faces use the same clamped width.
 for(const edge of edges.values())for(const side of edge.sides){
  const face=faces[side.face],a=point(side.start),b=point(side.end),dir=norm(sub(b,a)),toward=sub(face.center,a),inward=norm(sub(toward,mul(dir,dot(toward,dir)))),w=edge.width;
  const start=add(add(a,mul(dir,w)),mul(inward,w)),end=add(add(b,mul(dir,-w)),mul(inward,w));
  face.edgePoints[side.corner]={start,end};
  side.a=side.start===edge.a?start:end;side.b=side.end===edge.b?end:start;
 }
 const boundsMin=[Infinity,Infinity,Infinity],boundsMax=[-Infinity,-Infinity,-Infinity];for(let i=0;i<positions.length;i+=3)for(let k=0;k<3;k++){boundsMin[k]=Math.min(boundsMin[k],Number(positions[i+k]));boundsMax[k]=Math.max(boundsMax[k],Number(positions[i+k]));}
 const epsilon=Math.max(1e-10,length(sub(boundsMax,boundsMin))*1e-8),out={positions:[],indices:[],uvs:uvs?[]:null,faceMaterials:faceMaterials?[]:null},vertexMap=new Map();
 const positionKey=p=>p.map(v=>Math.round(v/epsilon)).join(",");
 const faceUv=(face,p)=>{
  if(!uvs)return null;
  const [a,b,d]=face.ids.map(point),v0=sub(b,a),v1=sub(d,a),v2=sub(p,a),d00=dot(v0,v0),d01=dot(v0,v1),d11=dot(v1,v1),d20=dot(v2,v0),d21=dot(v2,v1),den=d00*d11-d01*d01;
  if(Math.abs(den)<1e-14)throw new Error("Bevel cannot transfer UV0 from a degenerate source face.");
  const v=(d11*d20-d01*d21)/den,w=(d00*d21-d01*d20)/den,u=1-v-w,[ia,ib,ic]=face.ids;
  return [Number(uvs[ia*2])*u+Number(uvs[ib*2])*v+Number(uvs[ic*2])*w,Number(uvs[ia*2+1])*u+Number(uvs[ib*2+1])*v+Number(uvs[ic*2+1])*w];
 };
 const vertex=(p,uv=null)=>{
  const k=positionKey(p);
  if(vertexMap.has(k)){
   const id=vertexMap.get(k);
   if(out.uvs){if(!uv)uv=out.uvs.slice(id*2,id*2+2);if(Math.abs(out.uvs[id*2]-uv[0])>1e-5||Math.abs(out.uvs[id*2+1]-uv[1])>1e-5)throw new Error("Bevel cannot preserve a discontinuous UV seam on shared indexed output; split the seam before beveling.");}
   return id;
  }
  if(out.uvs&&!uv)throw new Error("Bevel could not map a generated vertex to source UV0.");
  const id=out.positions.length/3;out.positions.push(...p);if(out.uvs)out.uvs.push(Number(uv[0]),Number(uv[1]));vertexMap.set(k,id);return id;
 };
 const tri=(a,b,c,ua=null,ub=null,uc=null,materialIndex=0)=>{
  const ia=vertex(a,ua),ib=vertex(b,ub),ic=vertex(c,uc);if(ia===ib||ib===ic||ic===ia)return;
  const pa=out.positions.slice(ia*3,ia*3+3),pb=out.positions.slice(ib*3,ib*3+3),pc=out.positions.slice(ic*3,ic*3+3);
  if(length(cross(sub(pb,pa),sub(pc,pa)))<epsilon*epsilon)return;
  out.indices.push(ia,ib,ic);if(out.faceMaterials)out.faceMaterials.push(materialIndex);
  if(out.indices.length/3>maxTriangles)throw new RangeError("Bevel exceeds the triangle budget.");
 };
 // Inset polygon for each face.
 for(const face of faces){const ring=[];for(let i=0;i<3;i++){ring.push(face.edgePoints[i].start,face.edgePoints[i].end);}const unique=[];for(const p of ring)if(!unique.length||length(sub(p,unique[unique.length-1]))>epsilon)unique.push(p);if(unique.length>1&&length(sub(unique[0],unique[unique.length-1]))<=epsilon)unique.pop();if(unique.length<3)throw new Error("Bevel face inset collapsed; reduce width or enable overlap clamping.");const center=mul(unique.reduce((sum,p)=>add(sum,p),[0,0,0]),1/unique.length),ringUvs=uvs?unique.map(p=>faceUv(face,p)):null,centerUv=uvs?[ringUvs.reduce((s,v)=>s+v[0],0)/ringUvs.length,ringUvs.reduce((s,v)=>s+v[1],0)/ringUvs.length]:null;for(let i=0;i<unique.length;i++)tri(center,unique[i],unique[(i+1)%unique.length],centerUv,ringUvs?.[i]||null,ringUvs?.[(i+1)%unique.length]||null,face.materialIndex);}
 const vertexBoundary=Array.from({length:count},()=>[]);
 const addBoundary=(id,a,b)=>{if(length(sub(a,b))>epsilon)vertexBoundary[id].push([a,b]);};
 // Each face corner contributes one cap-boundary segment; each edge strip contributes its segmented endpoint chain.
 if(selected!==null){
  for(const face of faces)for(let i=0;i<3;i++){const id=face.ids[i],prevEdge=face.edgePoints[(i+2)%3],nextEdge=face.edgePoints[i];if(edges.get(key(face.ids[(i+2)%3],id)).width>0||edges.get(key(id,face.ids[(i+1)%3])).width>0)addBoundary(id,prevEdge.end,nextEdge.start);}
 }else{
  const loose=Array.from({length:count},()=>[]);
  for(const face of faces)for(let i=0;i<3;i++){
   const id=face.ids[i],prevEdge=face.edgePoints[(i+2)%3],nextEdge=face.edgePoints[i],prevWidth=edges.get(key(face.ids[(i+2)%3],id)).width,nextWidth=edges.get(key(id,face.ids[(i+1)%3])).width;
   if(prevWidth>0&&nextWidth>0)addBoundary(id,prevEdge.end,nextEdge.start);
   else if(prevWidth>0)loose[id].push({p:prevEdge.end,n:face.normal});
   else if(nextWidth>0)loose[id].push({p:nextEdge.start,n:face.normal});
  }
  for(let id=0;id<count;id++){
   const clusters=[];
   for(const item of loose[id]){let group=clusters.find(g=>dot(g.normal,item.n)>=thresholdCos);if(!group){group={normal:item.n,items:[]};clusters.push(group);}group.items.push(item.p);}
   for(const group of clusters){
    const pts=[];for(const p of group.items)if(!pts.some(q=>length(sub(p,q))<=epsilon))pts.push(p);
    if(group.items.length===1)addBoundary(id,point(id),pts[0]);
    else if(pts.length===2)addBoundary(id,pts[0],pts[1]);
    else if(pts.length>2){const center=mul(pts.reduce((sum,p)=>add(sum,p),[0,0,0]),1/pts.length),ref=Math.abs(group.normal[0])<.8?[1,0,0]:[0,1,0],u=norm(cross(group.normal,ref)),v=cross(group.normal,u);pts.sort((a,b)=>{const pa=sub(a,center),pb=sub(b,center);return Math.atan2(dot(pa,v),dot(pa,u))-Math.atan2(dot(pb,v),dot(pb,u));});for(let i=0;i<pts.length;i++)addBoundary(id,pts[i],pts[(i+1)%pts.length]);}
   }
  }
 }

 // Segmented edge bevel strips with an adjustable convex profile.
 for(const edge of edges.values()){
  if(edge.width<=epsilon)continue;
  const [a,b]=edge.sides,faceA=faces[a.face],faceB=faces[b.face],normal=norm(add(faceA.normal,faceB.normal)),rowsA=[],rowsB=[],uvRowsA=[],uvRowsB=[],stripMaterial=bevelMaterialIndex??faceA.materialIndex;
  const ua=uvs?faceUv(faceA,a.a):null,ub=uvs?faceUv(faceB,b.a):null,uc=uvs?faceUv(faceA,a.b):null,ud=uvs?faceUv(faceB,b.b):null;
  for(let j=0;j<=segments;j++){const t=j/segments,bulge=profile*edge.width*.2*Math.sin(Math.PI*t),offset=mul(normal,bulge),pa=add(add(a.a,mul(sub(b.a,a.a),t)),offset),pb=add(add(a.b,mul(sub(b.b,a.b),t)),offset);rowsA.push(pa);rowsB.push(pb);if(uvs){uvRowsA.push([ua[0]+(ub[0]-ua[0])*t,ua[1]+(ub[1]-ua[1])*t]);uvRowsB.push([uc[0]+(ud[0]-uc[0])*t,uc[1]+(ud[1]-uc[1])*t]);}}
  for(let j=0;j<segments;j++){tri(rowsA[j],rowsB[j],rowsB[j+1],uvRowsA[j]||null,uvRowsB[j]||null,uvRowsB[j+1]||null,stripMaterial);tri(rowsA[j],rowsB[j+1],rowsA[j+1],uvRowsA[j]||null,uvRowsB[j+1]||null,uvRowsA[j+1]||null,stripMaterial);addBoundary(edge.a,rowsA[j],rowsA[j+1]);addBoundary(edge.b,rowsB[j],rowsB[j+1]);}
 }
 // Assemble each vertex cap from its explicit boundary-edge graph, not angularly sorted loose points.
 const pointKey=p=>p.map(v=>Math.round(v/epsilon)).join(",");
 for(let id=0;id<count;id++){
  const boundary=vertexBoundary[id];if(!boundary.length)continue;
  const adjacency=new Map(),pointByKey=new Map(),seenEdges=new Set();
  for(const [a,b] of boundary){const ka=pointKey(a),kb=pointKey(b);if(ka===kb)continue;const ek=ka<kb?ka+"|"+kb:kb+"|"+ka;if(seenEdges.has(ek))continue;seenEdges.add(ek);pointByKey.set(ka,a);pointByKey.set(kb,b);if(!adjacency.has(ka))adjacency.set(ka,[]);if(!adjacency.has(kb))adjacency.set(kb,[]);adjacency.get(ka).push(kb);adjacency.get(kb).push(ka);}
  if(adjacency.size<3)throw new Error("Bevel vertex cap has fewer than three boundary points.");
  for(const [k,neighbors] of adjacency)if(neighbors.length!==2)throw new Error("Bevel vertex cap boundary is not a single closed loop at vertex "+id+": "+JSON.stringify([...adjacency.entries()].map(([k,v])=>({k,degree:v.length,point:pointByKey.get(k)})))+".");
  const start=adjacency.keys().next().value,ringKeys=[start];let previous=null,current=start;
  for(let step=0;step<=adjacency.size;step++){const neighbors=adjacency.get(current),nextKey=neighbors[0]===previous?neighbors[1]:neighbors[0];if(nextKey===start)break;if(ringKeys.includes(nextKey))throw new Error("Bevel vertex cap boundary self-intersects at vertex "+id+".");ringKeys.push(nextKey);previous=current;current=nextKey;}
  if(ringKeys.length!==adjacency.size)throw new Error("Bevel vertex cap boundary is disconnected at vertex "+id+".");
  const ring=ringKeys.map(k=>pointByKey.get(k)),centerPoint=mul(ring.reduce((sum,p)=>add(sum,p),[0,0,0]),1/ring.length),average=norm(vertexNormals[id].reduce((sum,n)=>add(sum,n),[0,0,0]));
  let polygonNormal=[0,0,0];for(let i=0;i<ring.length;i++){const a=sub(ring[i],centerPoint),b=sub(ring[(i+1)%ring.length],centerPoint),n=cross(a,b);polygonNormal=add(polygonNormal,n);}
  if(dot(polygonNormal,average)<0)ring.reverse();
  const capUvs=uvs?ring.map(p=>{const existing=vertexMap.get(pointKey(p));if(existing!==undefined)return out.uvs.slice(existing*2,existing*2+2);for(let sourceId=0;sourceId<count;sourceId++)if(length(sub(p,point(sourceId)))<=epsilon)return [Number(uvs[sourceId*2]),Number(uvs[sourceId*2+1])];throw new Error("Bevel cap UV0 boundary could not be resolved.");}):null;
  const centerUv=uvs?[capUvs.reduce((s,v)=>s+v[0],0)/capUvs.length,capUvs.reduce((s,v)=>s+v[1],0)/capUvs.length]:null;
  const capCounts=new Map();for(const material of vertexMaterials[id])capCounts.set(material,(capCounts.get(material)||0)+1);
  const capMaterial=bevelMaterialIndex??[...capCounts.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]?.[0]??0;
  for(let i=0;i<ring.length;i++)tri(centerPoint,ring[i],ring[(i+1)%ring.length],centerUv,capUvs?.[i]||null,capUvs?.[(i+1)%ring.length]||null,capMaterial);
 }
 const edgeUses=new Map();for(let i=0;i<out.indices.length;i+=3){const [a,b,c]=out.indices.slice(i,i+3);for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=key(u,v);edgeUses.set(k,(edgeUses.get(k)||0)+1);}}
 const bad=[...edgeUses.entries()].filter(([,n])=>n!==2).length;if(bad)throw new Error("Bevel output is not closed-manifold ("+bad+" edges); reduce width or adjust selected edges.");
 return {...out,materialGroups:buildMfgMaterialGroups(out.faceMaterials),vertexCount:out.positions.length/3,triangleCount:out.indices.length/3,bevelWidth:width,clampedEdges,selectedEdgeCount,segments,profile,angleThresholdDeg,operation:"bevel"};
}

export function buildMirroredGeometry(positions,indices,{axis="x",offset=0,uvs=null,faceMaterials=null}={}){
 validateGeometry(positions,indices);
 if(!AXES.has(axis)||!finite(offset))throw new RangeError("Mirror axis or offset is invalid.");
 const component={x:0,y:1,z:2}[axis],out=Array.from(positions);
 for(let i=0;i<out.length;i+=3)out[i+component]=2*offset-Number(out[i+component]);
 const faces=[];
 for(let i=0;i<indices.length;i+=3)faces.push(Number(indices[i]),Number(indices[i+2]),Number(indices[i+1]));
 if(uvs&&uvs.length!==(out.length/3)*2)throw new RangeError("Mirror UV0 count must match the source vertices.");
 if(faceMaterials&&faceMaterials.length!==faces.length/3)throw new RangeError("Mirror faceMaterials count must match source triangles.");
 return {positions:out,indices:faces,uvs:uvs?Array.from(uvs):null,faceMaterials:faceMaterials?Array.from(faceMaterials):null,materialGroups:buildMfgMaterialGroups(faceMaterials),vertexCount:out.length/3,triangleCount:faces.length/3,axis,offset};
}
export function buildArrayOffsets({count=3,axis="x",spacing=1}={}){
 if(!Number.isInteger(count)||count<2||count>32)throw new RangeError("Array count must be an integer from 2 to 32.");
 if(!AXES.has(axis)||!finite(spacing)||spacing===0)throw new RangeError("Array axis and non-zero spacing are required.");
 return Array.from({length:count-1},(_,i)=>({index:i+1,x:axis==="x"?spacing*(i+1):0,y:axis==="y"?spacing*(i+1):0,z:axis==="z"?spacing*(i+1):0}));
}
export function buildLoopSubdivisionGeometry(positions,indices,{maxTriangles=120000,uvs=null,faceMaterials=null}={}){
 validateGeometry(positions,indices);
 const oldCount=positions.length/3,triangles=indices.length/3;
 if(uvs&&uvs.length!==oldCount*2)throw new RangeError("Loop subdivision UV0 count must match the source vertices.");
 if(faceMaterials&&faceMaterials.length!==triangles)throw new RangeError("Loop subdivision faceMaterials count must match source triangles.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<triangles*4)throw new RangeError("Subdivision exceeds the configured triangle budget.");
 const edges=new Map(),neighbors=Array.from({length:oldCount},()=>new Set()),boundary=Array.from({length:oldCount},()=>new Set());
 const faces=[];
 for(let i=0;i<indices.length;i+=3){
  const a=Number(indices[i]),b=Number(indices[i+1]),c=Number(indices[i+2]);faces.push([a,b,c]);
  for(const [u,v,op] of [[a,b,c],[b,c,a],[c,a,b]]){
   const key=edgeKey(u,v),edge=edges.get(key)||{a:Math.min(u,v),b:Math.max(u,v),opposites:[]};
   edge.opposites.push(op);edges.set(key,edge);neighbors[u].add(v);neighbors[v].add(u);
  }
 }
 for(const edge of edges.values()){
  if(edge.opposites.length>2)throw new Error("Loop subdivision blocked: non-manifold edge.");
  if(edge.opposites.length===1){boundary[edge.a].add(edge.b);boundary[edge.b].add(edge.a);}
 }
 const output=Array.from(positions,Number),outputUvs=uvs?Array.from(uvs,Number):null;
 for(let i=0;i<oldCount;i++){
  const p=[0,1,2].map(k=>Number(positions[i*3+k])),bn=[...boundary[i]];
  let next=p;
  if(bn.length===2){
   const a=bn[0],b=bn[1];next=p.map((v,k)=>.75*v+.125*(Number(positions[a*3+k])+Number(positions[b*3+k])));
  }else if(bn.length===0){
   const ring=[...neighbors[i]],n=ring.length;
   if(n>=3){const beta=n===3?3/16:3/(8*n),sum=[0,1,2].map(k=>ring.reduce((s,j)=>s+Number(positions[j*3+k]),0));next=p.map((v,k)=>(1-n*beta)*v+beta*sum[k]);}
  }
  output.splice(i*3,3,...next);
 }
 const edgeIndices=new Map();
 for(const [key,edge] of edges){
  const {a,b,opposites}=edge;let point;
  if(opposites.length===1)point=[0,1,2].map(k=>(Number(positions[a*3+k])+Number(positions[b*3+k]))/2);
  else point=[0,1,2].map(k=>3/8*(Number(positions[a*3+k])+Number(positions[b*3+k]))+1/8*(Number(positions[opposites[0]*3+k])+Number(positions[opposites[1]*3+k])));
  const id=output.length/3;output.push(...point);
  if(outputUvs){const u=Number(uvs[a*2]),v=Number(uvs[a*2+1]),u2=Number(uvs[b*2]),v2=Number(uvs[b*2+1]);outputUvs.push((u+u2)/2,(v+v2)/2);}
  edgeIndices.set(key,id);
 }
 const outIndices=[],outFaceMaterials=faceMaterials?[]:null;
 for(let faceIndex=0;faceIndex<faces.length;faceIndex++){
  const [a,b,c]=faces[faceIndex],ab=edgeIndices.get(edgeKey(a,b)),bc=edgeIndices.get(edgeKey(b,c)),ca=edgeIndices.get(edgeKey(c,a));
  outIndices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
  if(outFaceMaterials)for(let child=0;child<4;child++)outFaceMaterials.push(Number(faceMaterials[faceIndex]));
 }
 return {positions:output,indices:outIndices,uvs:outputUvs,faceMaterials:outFaceMaterials,materialGroups:buildMfgMaterialGroups(outFaceMaterials),vertexCount:output.length/3,triangleCount:outIndices.length/3,subdivision:"Loop",levels:1};
}
export function createMfgGeometryVariant(B,scene,source,{operation="mirror",axis="x",offset=0,count=3,spacing=1,maxTriangles=120000}={}){
 if(!B?.Mesh||!B?.VertexData||!scene||!source?.getVerticesData||!source?.getIndices)throw new TypeError("Babylon.js scene and source mesh are required.");
 const positions=source.getVerticesData(B.VertexBuffer.PositionKind)||source.getVerticesData("position"),indices=source.getIndices(),uvs=source.getVerticesData(B.VertexBuffer.UVKind||"uv");
 let data;
 if(operation==="mirror")data=buildMirroredGeometry(positions,indices,{axis,offset,uvs});
 else if(operation==="subdivision")data=buildLoopSubdivisionGeometry(positions,indices,{maxTriangles,uvs});
 else throw new RangeError("Use createMfgArrayVariants for the Array operation.");
 const mesh=new B.Mesh((source.name||"mesh")+" · "+operation.toUpperCase(),scene),vertexData=new B.VertexData();
 vertexData.positions=data.positions;vertexData.indices=data.indices;
 const normals=[];B.VertexData.ComputeNormals(data.positions,data.indices,normals);vertexData.normals=normals;
 if(data.uvs)vertexData.uvs=Array.from(data.uvs);
 vertexData.applyToMesh(mesh,true);mesh.material=source.material||null;mesh.parent=source.parent||null;
 for(const key of ["position","rotation","scaling"])if(mesh[key]?.copyFrom&&source[key])mesh[key].copyFrom(source[key]);
 mesh.isVisible=true;mesh.isPickable=source.isPickable;
 const {positions:_positions,indices:_indices,uvs:_uvs,...geometrySummary}=data;
 mesh.metadata={...(source.metadata||{}),worldForgeMfg:{operation,sourceMesh:source.name||"unnamed",reversible:true,...geometrySummary,uvCount:data.uvs?.length??0}};
 return {mesh,...data};
}
export function createMfgArrayVariants(B,scene,source,options={}){
 if(!source?.clone)throw new TypeError("A clonable source mesh is required.");
 const offsets=buildArrayOffsets(options),created=[];
 try{
  for(const offset of offsets){
   const clone=source.clone((source.name||"mesh")+" · ARRAY "+offset.index,source.parent,true);
   if(!clone)throw new Error("Could not clone source mesh for Array.");
   clone.position.x+=offset.x;clone.position.y+=offset.y;clone.position.z+=offset.z;
   clone.material=source.material;clone.isVisible=true;
   clone.metadata={...(clone.metadata||{}),worldForgeMfg:{operation:"array",sourceMesh:source.name||"unnamed",index:offset.index,offset,reversible:true}};
   created.push(clone);
  }
  return {created,count:created.length+1,offsets};
 }catch(error){for(const mesh of created)mesh.dispose(false,false);throw error;}
}
