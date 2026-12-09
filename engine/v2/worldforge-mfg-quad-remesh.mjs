// Dual-contouring quad-dominant remesher for WorldForge.
// Builds a signed distance field, solves one QEF vertex per active cell,
// and connects four neighboring cell vertices around each sign-changing grid edge.
const finite=Number.isFinite;
function validate(p,ix){
 if(!p?.length||p.length%3||!ix?.length||ix.length%3)throw new TypeError("Quad Remesh requires indexed triangle geometry.");
 const count=p.length/3;for(const v of p)if(!finite(Number(v)))throw new TypeError("Quad Remesh positions must be finite.");
 for(const id of ix)if(!Number.isInteger(Number(id))||id<0||id>=count)throw new RangeError("Quad Remesh index is out of range.");
 const edges=new Map();
 for(let i=0;i<ix.length;i+=3){const [a,b,c]=[ix[i],ix[i+1],ix[i+2]];if(a===b||b===c||c===a)throw new Error("Quad Remesh refuses degenerate triangles.");for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=u<v?u+":"+v:v+":"+u;edges.set(k,(edges.get(k)||0)+1);}}
 for(const uses of edges.values())if(uses!==2)throw new Error("Quad Remesh requires a closed two-manifold source mesh.");
}
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function pointTriangleDistanceSquared(p,t){
 const [a,b,c]=t,ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);if(d1<=0&&d2<=0)return dot(ap,ap);
 const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return dot(bp,bp);
 const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3),q=a.map((x,i)=>x+v*ab[i]),d=sub(p,q);return dot(d,d);}
 const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return dot(cp,cp);
 const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6),q=a.map((x,i)=>x+w*ac[i]),d=sub(p,q);return dot(d,d);}
 const va=d3*d6-d5*d4;if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){const w=(d4-d3)/((d4-d3)+(d5-d6)),q=b.map((x,i)=>x+w*(c[i]-x)),d=sub(p,q);return dot(d,d);}
 const den=1/(va+vb+vc),v=vb*den,w=vc*den,q=a.map((x,i)=>x+ab[i]*v+ac[i]*w),d=sub(p,q);return dot(d,d);
}
function rayHits(y,z,tris,epsilon){
 const hits=[];for(const t of tris){const [a,b,c]=t,v0=b[1]-a[1],v1=c[1]-a[1],v2=y-a[1],v3=b[2]-a[2],v4=c[2]-a[2],v5=z-a[2],den=v0*v4-v1*v3;if(Math.abs(den)<=epsilon)continue;const u=(v2*v4-v5*v1)/den,v=(v0*v5-v2*v3)/den,w=1-u-v;if(u>=-epsilon&&v>=-epsilon&&w>=-epsilon){const x=w*a[0]+u*b[0]+v*c[0];if(finite(x))hits.push(x);}}
 hits.sort((a,b)=>a-b);const unique=[];for(const x of hits)if(!unique.length||Math.abs(x-unique[unique.length-1])>epsilon*8)unique.push(x);return unique;
}
function solve3(A,b,fallback){
 const m=A.map((row,i)=>[...row,b[i]]);
 for(let c=0;c<3;c++){let pivot=c;for(let r=c+1;r<3;r++)if(Math.abs(m[r][c])>Math.abs(m[pivot][c]))pivot=r;if(Math.abs(m[pivot][c])<1e-12)return fallback.slice();[m[c],m[pivot]]=[m[pivot],m[c]];const d=m[c][c];for(let k=c;k<4;k++)m[c][k]/=d;for(let r=0;r<3;r++)if(r!==c){const f=m[r][c];for(let k=c;k<4;k++)m[r][k]-=f*m[c][k];}}
 return [m[0][3],m[1][3],m[2][3]];
}
const CORNERS=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const CUBE_EDGES=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
const TETS=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
function edgeCrossing(a,b,values,positions,gradients){
 const va=values[a],vb=values[b];if((va<0)===(vb<0))return null;
 const t=Math.max(0,Math.min(1,va/(va-vb))),pa=positions(a),pb=positions(b),p=pa.map((v,i)=>v+(pb[i]-v)*t),ga=gradients(a),gb=gradients(b),n=ga.map((v,i)=>v+(gb[i]-v)*t),l=Math.hypot(...n);
 if(l>1e-12)for(let i=0;i<3;i++)n[i]/=l;
 else {const sign=va<0?1:-1;n=[sign,0,0];}
 return {p,n};
}
function solveCellQef(intersections,min,max,cellSize,preserveSharpFeatures,featureAngleDeg){
 const mass=[0,0,0];for(const h of intersections)for(let k=0;k<3;k++)mass[k]+=h.p[k]/intersections.length;
 const threshold=Math.cos(featureAngleDeg*Math.PI/180);let hasFeature=false;for(let i=0;i<intersections.length;i++)for(let j=i+1;j<intersections.length;j++)if(dot(intersections[i].n,intersections[j].n)<threshold)hasFeature=true;
 let planes=intersections;
 if(!preserveSharpFeatures||!hasFeature){const avg=[0,0,0];for(const h of intersections)for(let k=0;k<3;k++)avg[k]+=h.n[k]/intersections.length;const l=Math.hypot(...avg);if(l>1e-12){for(let k=0;k<3;k++)avg[k]/=l;planes=[{p:mass,n:avg}];}}
 const A=[[0,0,0],[0,0,0],[0,0,0]],b=[0,0,0],lambda=1e-6;
 for(const h of planes){const d=dot(h.n,h.p);for(let r=0;r<3;r++){b[r]+=h.n[r]*d;for(let c=0;c<3;c++)A[r][c]+=h.n[r]*h.n[c];}}
 for(let k=0;k<3;k++){A[k][k]+=lambda;b[k]+=lambda*mass[k];}
 const p=solve3(A,b,mass);
 return p.map((v,k)=>Math.max(min[k],Math.min(max[k],v)));
}
function assertClosedOutput(ix){
 const edges=new Map();for(let i=0;i<ix.length;i+=3){const [a,b,c]=[ix[i],ix[i+1],ix[i+2]];if(a===b||b===c||c===a)throw new Error("Quad Remesh produced a degenerate triangle.");for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=u<v?u+":"+v:v+":"+u;edges.set(k,(edges.get(k)||0)+1);}}
 for(const n of edges.values())if(n!==2)throw new Error("Quad Remesh produced an open/non-manifold output edge.");
}
export function buildDualContouringQuadRemeshGeometry(positions,indices,{cellSize=.05,bandWidth=4,maxSamples=250000,maxQuads=250000,maxDistanceTests=25000000,maxRayTests=25000000,preserveSharpFeatures=true,featureAngleDeg=45}={}){
 validate(positions,indices);
 if(!finite(cellSize)||cellSize<=0)throw new RangeError("Quad Remesh cellSize must be positive.");
 if(!Number.isInteger(bandWidth)||bandWidth<1||bandWidth>16)throw new RangeError("Quad Remesh bandWidth must be 1..16.");
 if(!Number.isInteger(maxSamples)||maxSamples<8||maxSamples>2000000)throw new RangeError("Quad Remesh maxSamples must be 8..2000000.");
 if(!Number.isInteger(maxQuads)||maxQuads<1||maxQuads>500000)throw new RangeError("Quad Remesh maxQuads must be 1..500000.");
 if(!Number.isInteger(maxDistanceTests)||maxDistanceTests<1||maxDistanceTests>100000000)throw new RangeError("Quad Remesh maxDistanceTests must be 1..100000000.");
 if(!Number.isInteger(maxRayTests)||maxRayTests<1||maxRayTests>100000000)throw new RangeError("Quad Remesh maxRayTests must be 1..100000000.");
 if(typeof preserveSharpFeatures!=="boolean")throw new TypeError("preserveSharpFeatures must be boolean.");
 if(!finite(featureAngleDeg)||featureAngleDeg<1||featureAngleDeg>179)throw new RangeError("featureAngleDeg must be 1..179.");
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],tris=[];
 for(let i=0;i<positions.length;i+=3)for(let k=0;k<3;k++){const v=Number(positions[i+k]);min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v);}
 for(let i=0;i<indices.length;i+=3)tris.push([indices[i],indices[i+1],indices[i+2]].map(id=>[Number(positions[id*3]),Number(positions[id*3+1]),Number(positions[id*3+2])])); 
 const origin=min.map(v=>v-2*cellSize),dims=min.map((v,k)=>Math.max(5,Math.ceil((max[k]-v)/cellSize)+5)),sampleCount=dims[0]*dims[1]*dims[2];
 if(!Number.isSafeInteger(sampleCount)||sampleCount>maxSamples)throw new RangeError("Quad Remesh grid exceeds maxSamples.");
 const distanceTests=sampleCount*tris.length,rayTests=dims[1]*dims[2]*tris.length;
 if(!Number.isSafeInteger(distanceTests)||distanceTests>maxDistanceTests)throw new RangeError("Quad Remesh distance-test budget exceeded.");
 if(!Number.isSafeInteger(rayTests)||rayTests>maxRayTests)throw new RangeError("Quad Remesh ray-test budget exceeded.");
 const at=(x,y,z)=>(z*dims[1]+y)*dims[0]+x,epsilon=cellSize*1e-8,maxDistance=cellSize*bandWidth,sdf=new Float32Array(sampleCount);
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++){
  const py=origin[1]+y*cellSize,pz=origin[2]+z*cellSize,hits=rayHits(py+cellSize*1e-7,pz+cellSize*1.3e-7,tris,epsilon);let span=0;
  for(let x=0;x<dims[0];x++){const px=origin[0]+x*cellSize;while(span+1<hits.length&&px>=hits[span+1]-epsilon)span+=2;const inside=span+1<hits.length&&px>hits[span]+epsilon&&px<hits[span+1]-epsilon,p=[px,py,pz];let nearest=maxDistance*maxDistance;for(const tri of tris){const d=pointTriangleDistanceSquared(p,tri);if(d<nearest)nearest=d;}let d=Math.sqrt(nearest);if(d<epsilon)d=epsilon;sdf[at(x,y,z)]=inside?-d:d;}
 }
 const grad=new Float32Array(sampleCount*3);
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++){const id=at(x,y,z);grad[id*3]=(sdf[at(Math.min(dims[0]-1,x+1),y,z)]-sdf[at(Math.max(0,x-1),y,z)])/(2*cellSize);grad[id*3+1]=(sdf[at(x,Math.min(dims[1]-1,y+1),z)]-sdf[at(x,Math.max(0,y-1),z)])/(2*cellSize);grad[id*3+2]=(sdf[at(x,y,Math.min(dims[2]-1,z+1))]-sdf[at(x,y,Math.max(0,z-1))])/(2*cellSize);}
 const cellDims=dims.map(v=>v-1),cellCount=cellDims[0]*cellDims[1]*cellDims[2],cellAt=(x,y,z)=>(z*cellDims[1]+y)*cellDims[0]+x,cellVertices=new Int32Array(cellCount);cellVertices.fill(-1);
 const nodePos=id=>{const x=id%dims[0],y=Math.floor(id/dims[0])%dims[1],z=Math.floor(id/(dims[0]*dims[1]));return [origin[0]+x*cellSize,origin[1]+y*cellSize,origin[2]+z*cellSize];},nodeGrad=id=>[grad[id*3],grad[id*3+1],grad[id*3+2]];
 const out={positions:[],indices:[],quadFaces:[]};
 for(let z=0;z<cellDims[2];z++)for(let y=0;y<cellDims[1];y++)for(let x=0;x<cellDims[0];x++){
  const ids=CORNERS.map(c=>at(x+c[0],y+c[1],z+c[2])),hits=[];
  for(const [a,b] of CUBE_EDGES){const h=edgeCrossing(ids[a],ids[b],sdf,nodePos,nodeGrad);if(h)hits.push(h);}
  if(hits.length<3)continue;
  const lo=[origin[0]+x*cellSize,origin[1]+y*cellSize,origin[2]+z*cellSize],hi=lo.map(v=>v+cellSize),p=solveCellQef(hits,lo,hi,cellSize,preserveSharpFeatures,featureAngleDeg),id=out.positions.length/3;
  out.positions.push(...p);cellVertices[cellAt(x,y,z)]=id;
 }
 const pushQuad=(cells,axis,a,b)=>{
  const ids=cells.map(c=>cellVertices[cellAt(...c)]);if(ids.some(id=>id<0)||new Set(ids).size!==4)return;
  const pa=out.positions.slice(ids[0]*3,ids[0]*3+3),pb=out.positions.slice(ids[1]*3,ids[1]*3+3),pc=out.positions.slice(ids[2]*3,ids[2]*3+3),ab=sub(pb,pa),ac=sub(pc,pa),n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],direction=[0,0,0];direction[axis]=sdf[a]<0?1:-1;
  let q=ids;if(dot(n,direction)<0)q=[ids[0],ids[3],ids[2],ids[1]];
  out.quadFaces.push(q);out.indices.push(q[0],q[1],q[2],q[0],q[2],q[3]);
  if(out.quadFaces.length>maxQuads)throw new RangeError("Quad Remesh output exceeds maxQuads.");
 };
 // One quad is emitted around each sign-changing lattice edge, using its four incident dual cells.
 for(let z=1;z<dims[2]-1;z++)for(let y=1;y<dims[1]-1;y++)for(let x=0;x<dims[0]-1;x++){const a=at(x,y,z),b=at(x+1,y,z);if((sdf[a]<0)!==(sdf[b]<0))pushQuad([[x,y-1,z-1],[x,y,z-1],[x,y,z],[x,y-1,z]],0,a,b);}
 for(let z=1;z<dims[2]-1;z++)for(let y=0;y<dims[1]-1;y++)for(let x=1;x<dims[0]-1;x++){const a=at(x,y,z),b=at(x,y+1,z);if((sdf[a]<0)!==(sdf[b]<0))pushQuad([[x-1,y,z-1],[x-1,y,z],[x,y,z],[x,y,z-1]],1,a,b);}
 for(let z=0;z<dims[2]-1;z++)for(let y=1;y<dims[1]-1;y++)for(let x=1;x<dims[0]-1;x++){const a=at(x,y,z),b=at(x,y,z+1);if((sdf[a]<0)!==(sdf[b]<0))pushQuad([[x-1,y-1,z],[x,y-1,z],[x,y,z],[x-1,y,z]],2,a,b);}
 if(!out.quadFaces.length)throw new Error("Quad Remesh produced no quads; increase grid resolution or inspect the source.");
 assertClosedOutput(out.indices);
 const quadCount=out.quadFaces.length,triangleCount=out.indices.length/3,vertexCount=out.positions.length/3;
 return {...out,uvs:null,quadCount,triangleCount,vertexCount,cellSize,bandWidth,maxQuads,preserveSharpFeatures,featureAngleDeg,quadRatio:quadCount/(triangleCount/2),grid:{x:dims[0],y:dims[1],z:dims[2]},samples:sampleCount,distanceTests,rayTests,operation:"dual-contouring-quad-remesh",backend:"worldforge-dual-contouring-qef"};
}
