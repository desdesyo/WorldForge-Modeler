// Bridge two open boundary loops. Unequal loops are split along their boundary edges
// before correspondence is built; source triangles are re-tessellated without moving the surface.
const finite=Number.isFinite;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=a=>Math.hypot(...a),edgeKey=(a,b)=>a<b?a+":"+b:b+":"+a;
function validate(p,ix,maxTriangles,maxVertices){
 if(!p?.length||p.length%3||!ix?.length||ix.length%3)throw new TypeError("Bridge Loops requires indexed triangle geometry.");
 if(!Number.isInteger(maxTriangles)||maxTriangles<1||ix.length/3>maxTriangles)throw new RangeError("Bridge Loops source exceeds maxTriangles budget.");
 if(!Number.isInteger(maxVertices)||maxVertices<3||p.length/3>maxVertices)throw new RangeError("Bridge Loops source exceeds maxVertices budget.");
 const count=p.length/3;for(const v of p)if(!finite(Number(v)))throw new TypeError("Bridge Loops positions must be finite.");
 for(const id of ix)if(!Number.isInteger(Number(id))||id<0||id>=count)throw new RangeError("Bridge Loops index is out of range.");
}
function boundaryLoops(indices){
 const edges=new Map();for(let i=0;i<indices.length;i+=3){const tri=[indices[i],indices[i+1],indices[i+2]];for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3],k=edgeKey(a,b),e=edges.get(k)||{count:0,a,b};e.count++;edges.set(k,e);}}
 const boundary=[...edges.values()].filter(e=>e.count===1),outgoing=new Map(),incoming=new Map();
 for(const e of boundary){if(outgoing.has(e.a)||incoming.has(e.b))throw new Error("Bridge Loops requires simple boundary loops with one incoming and one outgoing edge per vertex.");outgoing.set(e.a,e.b);incoming.set(e.b,e.a);}
 for(const v of outgoing.keys())if(!incoming.has(v))throw new Error("Bridge Loops boundary direction is inconsistent.");
 const loops=[],visited=new Set();
 for(const start of outgoing.keys()){if(visited.has(start))continue;const loop=[];let current=start;for(let step=0;step<=boundary.length;step++){if(visited.has(current)){if(current!==start)throw new Error("Bridge Loops boundary intersects itself.");break;}visited.add(current);loop.push(current);const next=outgoing.get(current);if(next===undefined)throw new Error("Bridge Loops boundary is open.");current=next;if(current===start)break;}if(current!==start||loop.length<3)throw new Error("Bridge Loops found an invalid boundary cycle.");loops.push(loop);}
 return loops.sort((a,b)=>a.length-b.length);
}
function allocateParts(loop,p,N){
 const lengths=loop.map((id,i)=>length(sub(point(p,loop[(i+1)%loop.length]),point(p,id)))),perimeter=lengths.reduce((a,b)=>a+b,0),extra=N-loop.length,raw=lengths.map(l=>extra*l/perimeter),parts=raw.map(v=>1+Math.floor(v)),left=N-parts.reduce((a,b)=>a+b,0);
 const order=raw.map((v,i)=>({i,f:v-Math.floor(v)})).sort((a,b)=>b.f-a.f);for(let i=0;i<left;i++)parts[order[i].i]++;
 return parts;
}
function point(p,id){return [Number(p[id*3]),Number(p[id*3+1]),Number(p[id*3+2])];}
function sampleLoop(loop,p,N,outPositions,splitMap){
 const parts=allocateParts(loop,p,N),samples=[];
 for(let i=0;i<loop.length;i++){const a=loop[i],b=loop[(i+1)%loop.length],pa=point(p,a),pb=point(p,b),ids=[];samples.push(a);
  for(let j=1;j<parts[i];j++){const t=j/parts[i],v=add(pa,mul(sub(pb,pa),t)),id=outPositions.length/3;outPositions.push(...v);ids.push(id);samples.push(id);}
  if(ids.length)splitMap.set(edgeKey(a,b),{from:a,to:b,ids});
 }
 return samples;
}
function assertClosed(indices){
 const uses=new Map();for(let i=0;i<indices.length;i+=3){const [a,b,c]=[indices[i],indices[i+1],indices[i+2]];if(a===b||b===c||c===a)throw new Error("Bridge Loops produced a degenerate triangle.");for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=edgeKey(u,v);uses.set(k,(uses.get(k)||0)+1);}}
 const bad=[...uses.values()].filter(n=>n!==2).length;if(bad)throw new Error("Bridge Loops result is not closed-manifold ("+bad+" edges).");
}
export function buildBridgeEdgeLoopsGeometry(positions,indices,{loopA=null,loopB=null,segments=1,twist=0,maxTriangles=250000,maxVertices=500000}={}){
 validate(positions,indices,maxTriangles,maxVertices);
 if(!Number.isInteger(segments)||segments<1||segments>16)throw new RangeError("Bridge Loops segments must be 1..16.");
 if(!Number.isInteger(twist))throw new TypeError("Bridge Loops twist must be an integer vertex offset.");
 const found=boundaryLoops(indices);if(found.length!==2)throw new Error("Bridge Loops requires exactly two boundary loops; found "+found.length+".");
 const findLoop=(requested)=>{if(requested===null)return null;if(!Array.isArray(requested)||requested.length<3||!requested.every(Number.isInteger))throw new TypeError("loopA/loopB must be arrays of boundary vertex indices.");const set=new Set(requested);if(set.size!==requested.length)throw new RangeError("Boundary loop indices must be unique.");const match=found.find(loop=>loop.length===set.size&&loop.every(v=>set.has(v)));if(!match)throw new RangeError("Specified vertices do not match a detected boundary loop.");return match;};
 let a=findLoop(loopA)||found[0],b=findLoop(loopB)||found.find(x=>x!==a);
 if(a===b)throw new Error("Bridge Loops requires two different boundary loops.");
 const N=Math.max(a.length,b.length);if(N>10000)throw new RangeError("Bridge Loops resampled loop exceeds 10000 vertices.");
 const outPositions=Array.from(positions,Number),splitMap=new Map(),sampleA=sampleLoop(a,positions,N,outPositions,splitMap),sampleB=sampleLoop(b,positions,N,outPositions,splitMap);
 // Split any source triangle touched by resampled boundary points into a center fan.
 const outIndices=[];
 for(let i=0;i<indices.length;i+=3){const tri=[indices[i],indices[i+1],indices[i+2]],polygon=[];
  for(let j=0;j<3;j++){const from=tri[j],to=tri[(j+1)%3];polygon.push(from);const split=splitMap.get(edgeKey(from,to));if(split)polygon.push(...(split.from===from?split.ids:split.ids.slice().reverse()));}
  if(polygon.length===3)outIndices.push(...tri);
  else {const center=mul(tri.map(id=>point(positions,id)).reduce((sum,p)=>add(sum,p),[0,0,0]),1/3),centerId=outPositions.length/3;outPositions.push(...center);for(let j=0;j<polygon.length;j++)outIndices.push(centerId,polygon[j],polygon[(j+1)%polygon.length]);}
 }
 // Reverse B's boundary direction so each bridge strip edge opposes its source boundary edge.
 const reversedB=Array.from({length:N},(_,i)=>sampleB[(N-i)%N]);
 let bestOffset=0,bestCost=Infinity;for(let offset=0;offset<N;offset++){let cost=0;for(let i=0;i<N;i++){const d=sub(point(outPositions,sampleA[i]),point(outPositions,reversedB[(i+offset)%N]));cost+=dot(d,d);}if(cost<bestCost){bestCost=cost;bestOffset=offset;}}
 const offset=((bestOffset+twist)%N+N)%N,ringB=Array.from({length:N},(_,i)=>reversedB[(i+offset)%N]),rings=[sampleA];
 for(let s=1;s<segments;s++){const t=s/segments,ring=[];for(let i=0;i<N;i++){const p=add(point(outPositions,sampleA[i]),mul(sub(point(outPositions,ringB[i]),point(outPositions,sampleA[i])),t)),id=outPositions.length/3;outPositions.push(...p);ring.push(id);}rings.push(ring);}
 rings.push(ringB);
 const quads=N*segments;for(let s=0;s<segments;s++)for(let i=0;i<N;i++){const next=(i+1)%N,q=[rings[s][next],rings[s][i],rings[s+1][i],rings[s+1][next]];outIndices.push(q[0],q[1],q[2],q[0],q[2],q[3]);}
 if(outPositions.length/3>maxVertices)throw new RangeError("Bridge Loops output exceeds maxVertices budget.");
 if(outIndices.length/3>maxTriangles)throw new RangeError("Bridge Loops output exceeds maxTriangles budget.");
 assertClosed(outIndices);
 return {positions:outPositions,indices:outIndices,uvs:null,vertexCount:outPositions.length/3,triangleCount:outIndices.length/3,loopACount:a.length,loopBCount:b.length,resampledCount:N,segments,twist,alignmentOffset:offset,quads,sourceBoundaryLoops:found.length,resultBoundaryLoops:0,operation:"bridge-edge-loops",uvPreserved:false};
}
