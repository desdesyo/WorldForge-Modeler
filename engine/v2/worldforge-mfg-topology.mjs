// Topology inspection shared by live hard-surface operations.
const finite=Number.isFinite;
const key=(a,b)=>a<b?a+":"+b:b+":"+a;
export function inspectMfgTopology(geometry){
 const p=geometry?.positions,ix=geometry?.indices;
 if(!p?.length||p.length%3||!ix?.length||ix.length%3)throw new TypeError("Topology inspection requires indexed triangle geometry.");
 const vertexCount=p.length/3;
 for(const v of p)if(!finite(Number(v)))throw new RangeError("Geometry contains non-finite vertex coordinates.");
 const edges=new Map(),degenerateFaces=[];
 for(let i=0;i<ix.length;i+=3){
  const [a,b,c]=[Number(ix[i]),Number(ix[i+1]),Number(ix[i+2])];
  if(![a,b,c].every(v=>Number.isInteger(v)&&v>=0&&v<vertexCount))throw new RangeError("Geometry contains an out-of-range index.");
  const ab=[p[b*3]-p[a*3],p[b*3+1]-p[a*3+1],p[b*3+2]-p[a*3+2]],ac=[p[c*3]-p[a*3],p[c*3+1]-p[a*3+1],p[c*3+2]-p[a*3+2]];
  const cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
  if(a===b||b===c||c===a||Math.hypot(...cross)<1e-12)degenerateFaces.push(i/3);
  for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=key(u,v),e=edges.get(k)||{a:Math.min(u,v),b:Math.max(u,v),uses:0};e.uses++;edges.set(k,e);}
 }
 const boundaryEdges=[],nonManifoldEdges=[];
 for(const e of edges.values()){if(e.uses===1)boundaryEdges.push(e);else if(e.uses!==2)nonManifoldEdges.push(e);}
 return {vertexCount,triangleCount:ix.length/3,edgeCount:edges.size,boundaryEdgeCount:boundaryEdges.length,nonManifoldEdgeCount:nonManifoldEdges.length,degenerateFaceCount:degenerateFaces.length,isClosedManifold:boundaryEdges.length===0&&nonManifoldEdges.length===0&&degenerateFaces.length===0,boundaryEdges,nonManifoldEdges,degenerateFaces};
}
export function assertMfgClosedManifold(geometry,{operation="solid operation"}={}){
 const report=inspectMfgTopology(geometry);
 if(!report.isClosedManifold)throw new Error(operation+" requires a closed manifold mesh (boundary edges: "+report.boundaryEdgeCount+", non-manifold edges: "+report.nonManifoldEdgeCount+", degenerate faces: "+report.degenerateFaceCount+").");
 return report;
}
