// Insert a closed, explicitly selected edge loop into indexed triangle geometry.
// Edge Slide is expressed as a signed offset from each edge midpoint (-0.49..0.49).
const finite=Number.isFinite;
const edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
const point=(p,id)=>[Number(p[id*3]),Number(p[id*3+1]),Number(p[id*3+2])];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const area2=(a,b,c)=>{const u=b.map((v,i)=>v-a[i]),v=c.map((x,i)=>x-a[i]);return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]);};
function validate(positions,indices,maxTriangles){
 if(!positions?.length||positions.length%3||!indices?.length||indices.length%3)throw new TypeError("Loop Cut requires indexed triangle geometry.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1||indices.length/3>maxTriangles)throw new RangeError("Loop Cut source exceeds maxTriangles budget.");
 const count=positions.length/3;
 for(const v of positions)if(!finite(Number(v)))throw new TypeError("Loop Cut positions must be finite.");
 for(const id of indices)if(!Number.isInteger(id)||id<0||id>=count)throw new RangeError("Loop Cut index is out of range.");
 const edgeUses=new Map();
 for(let i=0;i<indices.length;i+=3){const tri=[indices[i],indices[i+1],indices[i+2]];if(new Set(tri).size!==3||area2(...tri.map(id=>point(positions,id)))<1e-12)throw new Error("Loop Cut refuses degenerate source triangles.");for(let j=0;j<3;j++){const k=edgeKey(tri[j],tri[(j+1)%3]);edgeUses.set(k,(edgeUses.get(k)||0)+1);}}
 for(const [key,n] of edgeUses)if(n!==2)throw new Error("Loop Cut requires a closed two-manifold source; edge "+key+" has "+n+" incident faces.");
 return edgeUses;
}
function validateLoop(loopEdges,edgeUses){
 if(!Array.isArray(loopEdges)||loopEdges.length<3)throw new TypeError("loopEdges must contain at least three [vertexA, vertexB] pairs.");
 const keys=new Set(),degree=new Map();
 for(const pair of loopEdges){
  if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isInteger)||pair[0]===pair[1])throw new TypeError("Each loopEdges item must be a distinct integer vertex pair.");
  const [a,b]=pair,k=edgeKey(a,b);if(!edgeUses.has(k))throw new RangeError("Loop Cut edge "+k+" does not exist in the source mesh.");
  if(keys.has(k))throw new RangeError("loopEdges must not repeat edges.");keys.add(k);
  degree.set(a,(degree.get(a)||0)+1);degree.set(b,(degree.get(b)||0)+1);
 }
 for(const [vertex,n] of degree)if(n!==2)throw new Error("Loop Cut path must be a single closed cycle; vertex "+vertex+" has degree "+n+".");
 for(let i=0;i<loopEdges.length;i++)if(loopEdges[i][1]!==loopEdges[(i+1)%loopEdges.length][0])throw new Error("loopEdges must be ordered head-to-tail as one directed closed cycle.");
 // A single cycle must also be connected, not several disjoint cycles.
 const adjacency=new Map();for(const [a,b] of loopEdges){if(!adjacency.has(a))adjacency.set(a,[]);if(!adjacency.has(b))adjacency.set(b,[]);adjacency.get(a).push(b);adjacency.get(b).push(a);}
 const seen=new Set(),stack=[loopEdges[0][0]];while(stack.length){const v=stack.pop();if(seen.has(v))continue;seen.add(v);for(const n of adjacency.get(v)||[])stack.push(n);}
 if(seen.size!==degree.size)throw new Error("Loop Cut accepts exactly one connected closed loop.");
 return keys;
}
function assertClosed(indices){
 const uses=new Map();for(let i=0;i<indices.length;i+=3){const [a,b,c]=[indices[i],indices[i+1],indices[i+2]];if(a===b||b===c||c===a)throw new Error("Loop Cut produced a degenerate triangle.");for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=edgeKey(u,v);uses.set(k,(uses.get(k)||0)+1);}}
 const bad=[...uses.values()].filter(n=>n!==2).length;if(bad)throw new Error("Loop Cut result is not closed-manifold ("+bad+" edges).");
}

export function traceClosedEdgeLoop(positions,indices,seedEdge,{maxLoopEdges=4096,maxSearchStates=200000}={}){
 if(!Array.isArray(seedEdge)&&!ArrayBuffer.isView(seedEdge))throw new TypeError("seedEdge must be a [vertexA, vertexB] pair.");
 if(seedEdge.length!==2||!Number.isInteger(seedEdge[0])||!Number.isInteger(seedEdge[1])||seedEdge[0]===seedEdge[1])throw new TypeError("seedEdge must contain two distinct integer vertex indices.");
 if(!Number.isInteger(maxLoopEdges)||maxLoopEdges<3||maxLoopEdges>100000)throw new RangeError("maxLoopEdges must be 3..100000.");
 if(!Number.isInteger(maxSearchStates)||maxSearchStates<1||maxSearchStates>2000000)throw new RangeError("maxSearchStates must be 1..2000000.");
 const edgeUses=validate(positions,indices,Math.max(1,Math.floor(indices.length/3)));
 const [start,first]=seedEdge,seedKey=edgeKey(start,first);
 if(!edgeUses.has(seedKey))throw new RangeError("Loop Cut seedEdge does not exist in the source mesh.");
 const adjacency=new Map(),faceEdges=[];
 for(let i=0;i<indices.length;i+=3){
  const tri=[indices[i],indices[i+1],indices[i+2]],keys=[];
  for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3],k=edgeKey(a,b);keys.push(k);if(!adjacency.has(a))adjacency.set(a,new Set());if(!adjacency.has(b))adjacency.set(b,new Set());adjacency.get(a).add(b);adjacency.get(b).add(a);}
  faceEdges.push(keys);
 }
 const selected=new Set([seedKey]),path=[start,first],visited=new Set(path);let states=0,answer=null;
 const validPartial=()=>{for(const keys of faceEdges){let count=0;for(const k of keys)if(selected.has(k))count++;if(count===3)return false;}return true;};
 function search(current){
  if(answer)return;
  if(++states>maxSearchStates)throw new RangeError("Loop Cut automatic traversal exceeded maxSearchStates.");
  if(path.length>maxLoopEdges)return;
  const neighbors=[...(adjacency.get(current)||[])].filter(v=>v!==path[path.length-2]).sort((a,b)=>a-b);
  for(const next of neighbors){
   if(next===start){
    if(path.length<3)continue;
    const k=edgeKey(current,start);selected.add(k);
    if(validPartial())answer=path.map((v,i)=>[v,path[(i+1)%path.length]]);
    selected.delete(k);
    if(answer)return;
    continue;
   }
   if(visited.has(next)||path.length>=maxLoopEdges)continue;
   const k=edgeKey(current,next);selected.add(k);
   if(validPartial()){
    visited.add(next);path.push(next);search(next);path.pop();visited.delete(next);
   }
   selected.delete(k);
   if(answer)return;
  }
 }
 search(first);
 if(!answer)throw new Error("No valid closed edge loop containing seedEdge was found within the traversal limits.");
 // The returned cycle starts with the requested seed edge and is head-to-tail ordered.
 return answer;
}

export function buildLoopCutGeometry(positions,indices,{loopEdges,seedEdge,slide=0,maxTriangles=250000,maxLoopEdges=4096,maxSearchStates=200000}={}){
 const edgeUses=validate(positions,indices,maxTriangles);
 if((loopEdges===undefined)===(seedEdge===undefined))throw new TypeError("Provide exactly one of loopEdges or seedEdge.");
 const resolvedLoopEdges=loopEdges??traceClosedEdgeLoop(positions,indices,seedEdge,{maxLoopEdges,maxSearchStates});
 const cutKeys=validateLoop(resolvedLoopEdges,edgeUses);
 if(!finite(slide)||slide<-.49||slide>.49)throw new RangeError("Edge Slide must be between -0.49 and 0.49.");
 const t=.5+slide,outPositions=Array.from(positions,Number),cutPoints=new Map();
 for(const pair of resolvedLoopEdges){const [a,b]=pair,id=outPositions.length/3;outPositions.push(...lerp(point(positions,a),point(positions,b),t));cutPoints.set(edgeKey(a,b),id);}
 const outIndices=[];let splitTriangles=0;
 for(let i=0;i<indices.length;i+=3){
  const tri=[indices[i],indices[i+1],indices[i+2]],hits=[];
  for(let j=0;j<3;j++){const k=edgeKey(tri[j],tri[(j+1)%3]);if(cutKeys.has(k))hits.push(j);}
  if(hits.length===0){outIndices.push(...tri);continue;}
  if(hits.length!==2)throw new Error("Loop Cut must cross each affected triangle through exactly two edges; triangle "+(i/3)+" intersects "+hits.length+".");
  const shared=tri.find(v=>{const incident=hits.filter(j=>tri[j]===v||tri[(j+1)%3]===v);return incident.length===2;});
  if(shared===undefined)throw new Error("Loop Cut could not resolve the shared corner of a crossed triangle.");
  const s=tri.indexOf(shared),prev=tri[(s+2)%3],next=tri[(s+1)%3],pPrev=cutPoints.get(edgeKey(prev,shared)),pNext=cutPoints.get(edgeKey(shared,next));
  if(pPrev===undefined||pNext===undefined)throw new Error("Loop Cut edge orientation lookup failed.");
  // Preserve the source winding: one corner triangle plus a triangulated quad.
  outIndices.push(shared,pNext,pPrev,pPrev,prev,next,pPrev,next,pNext);splitTriangles++;
 }
 if(outIndices.length/3>maxTriangles)throw new RangeError("Loop Cut output exceeds maxTriangles budget.");
 assertClosed(outIndices);
 return {positions:outPositions,indices:outIndices,vertexCount:outPositions.length/3,triangleCount:outIndices.length/3,cutEdgeCount:resolvedLoopEdges.length,loopEdges:resolvedLoopEdges.map(pair=>pair.slice()),automaticLoop:seedEdge!==undefined,splitTriangles,slide,edgePosition:t,operation:"loop-cut-edge-slide",uvs:null,uvPreserved:false};
}
