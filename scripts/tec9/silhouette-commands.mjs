// Fresh classic full-size TEC-9 silhouette blockout.
// Exterior-only visual prop. No internal mechanism or functional geometry.
// Axis convention follows the reference policy: muzzle/front = +X, grip/rear = -X.
const round=value=>Math.round(value*1e6)/1e6;
const materials={
  steel:{color:"#252b2e",metallic:0.72,roughness:0.48},
  edge:{color:"#454d51",metallic:0.78,roughness:0.38},
  polymer:{color:"#111619",metallic:0.02,roughness:0.84},
  rubber:{color:"#080c0f",metallic:0,roughness:0.96}
};
const emitted=[];
function emit(name,positions,indices,material){
  const P=positions.map(round),I=[...indices];let volume=0;
  for(let i=0;i<I.length;i+=3){
    const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3;
    volume+=(P[a]*(P[b+1]*P[c+2]-P[b+2]*P[c+1])+P[a+1]*(P[b+2]*P[c]-P[b]*P[c+2])+P[a+2]*(P[b]*P[c+1]-P[b+1]*P[c]))/6;
  }
  if(volume>0)for(let i=0;i<I.length;i+=3)[I[i+1],I[i+2]]=[I[i+2],I[i+1]];
  emitted.push({op:"GEOMETRY.CREATE_MESH",name,positions:P,indices:I,material:{...material}});
}
function ring(x,y,ry,rz,e=4,n=36,z=0){
  return Array.from({length:n},(_,i)=>{
    const t=i/n*Math.PI*2,c=Math.cos(t),s=Math.sin(t);
    return [x,y+ry*Math.sign(s)*Math.abs(s)**(2/e),z+rz*Math.sign(c)*Math.abs(c)**(2/e)];
  });
}
function loft(name,stations,material,{e=4,n=36,steps=2}={}){
  const rows=[];
  for(let i=0;i<stations.length-1;i++){
    const a=stations[i],b=stations[i+1];
    for(let j=0;j<steps;j++){const t=j/steps;rows.push(a.map((v,k)=>v+(b[k]-v)*t));}
  }
  rows.push(stations.at(-1));const P=[],I=[];
  for(const [x,y,ry,rz,z=0] of rows)P.push(...ring(x,y,ry,rz,e,n,z).flat());
  for(let r=0;r<rows.length-1;r++)for(let j=0;j<n;j++){
    const a=r*n+j,b=r*n+(j+1)%n,c=(r+1)*n+j,d=(r+1)*n+(j+1)%n;
    I.push(a,b,d,a,d,c);
  }
  const cap=(r,flip)=>{const q=rows[r],ci=P.length/3;P.push(q[0],q[1],q[4]||0);
    for(let j=0;j<n;j++){const a=r*n+j,b=r*n+(j+1)%n;flip?I.push(ci,b,a):I.push(ci,a,b);}};
  cap(0,true);cap(rows.length-1,false);emit(name,P,I,material);
}
function extrudeProfile(name,outline,halfWidth,material){
  const points=[...outline];
  let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];}
  if(area<0)points.reverse();
  const n=points.length,P=[],I=[];
  for(const z of [-halfWidth,halfWidth])for(const [x,y] of points)P.push(x,y,z);
  for(let i=1;i<n-1;i++){I.push(0,i+1,i);I.push(n,n+i,n+i+1);}
  for(let i=0;i<n;i++){const j=(i+1)%n;I.push(i,j,n+j,i,n+j,n+i);}
  emit(name,P,I,material);
}
function sweep(name,stations,material,{n=18}={}){
  const P=[],I=[];
  for(let i=0;i<stations.length;i++){
    const s=stations[i],a=stations[Math.max(0,i-1)],b=stations[Math.min(stations.length-1,i+1)];
    let dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;dx/=len;dy/=len;
    for(let j=0;j<n;j++){const t=j/n*Math.PI*2,c=Math.cos(t),q=Math.sin(t);P.push(s[0]-dy*s[3]*c,s[1]+dx*s[3]*c,s[2]+s[4]*q);}
  }
  for(let i=0;i<stations.length-1;i++)for(let j=0;j<n;j++){
    const a=i*n+j,b=i*n+(j+1)%n,c=(i+1)*n+j,d=(i+1)*n+(j+1)%n;I.push(a,b,d,a,d,c);
  }
  const start=P.length/3;P.push(...stations[0].slice(0,3));const end=P.length/3;P.push(...stations.at(-1).slice(0,3));
  for(let j=0;j<n;j++){const q=(j+1)%n;I.push(start,q,j,end,(stations.length-1)*n+j,(stations.length-1)*n+q);}
  emit(name,P,I,material);
}
function roundedBlock(name,center,size,material){
  const [x,y,z]=center,[sx,sy,sz]=size.map(v=>v/2);
  const P=[x-sx,y-sy,z-sz,x+sx,y-sy,z-sz,x+sx,y+sy,z-sz,x-sx,y+sy,z-sz,x-sx,y-sy,z+sz,x+sx,y-sy,z+sz,x+sx,y+sy,z+sz,x-sx,y+sy,z+sz];
  const I=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
  emit(name,P,I,material);
}

// Silhouette envelope: 318 × 273 × 52 mm. X=length, Y=height, Z=width.
loft("TEC9 silhouette · upper receiver",[
  [-0.159,0.095,0.019,0.022],[-0.132,0.096,0.021,0.023],
  [-0.040,0.096,0.021,0.023],[0.045,0.095,0.020,0.022],
  [0.075,0.094,0.018,0.021]
],materials.steel,{e:3.0,n:40,steps:2});

loft("TEC9 silhouette · front shroud",[
  [0.075,0.095,0.019,0.021],[0.090,0.095,0.021,0.022],
  [0.145,0.095,0.021,0.022],[0.159,0.095,0.020,0.021]
],materials.edge,{e:2.2,n:40,steps:2});

loft("TEC9 silhouette · lower frame",[
  [-0.102,0.047,0.013,0.020],[-0.082,0.046,0.017,0.021],
  [-0.018,0.044,0.017,0.021],[0.025,0.041,0.013,0.019]
],materials.polymer,{e:3.0,n:36,steps:2});

extrudeProfile("TEC9 silhouette · angled polymer grip",[
  [-0.040,0.030],[-0.070,0.025],[-0.098,-0.005],[-0.122,-0.048],
  [-0.135,-0.078],[-0.126,-0.090],[-0.084,-0.066],[-0.045,-0.020]
],0.021,materials.polymer);

extrudeProfile("TEC9 silhouette · straight magazine",[
  [-0.012,0.035],[0.033,0.035],[0.033,-0.125],[0.028,-0.130],
  [-0.007,-0.130],[-0.012,-0.125]
],0.018,materials.steel);

sweep("TEC9 silhouette · trigger guard",[
  [-0.052,0.035,0,0.0035,0.0035],
  [-0.052,-0.010,0,0.0035,0.0035],
  [-0.036,-0.028,0,0.0035,0.0035],
  [0.012,-0.028,0,0.0035,0.0035],
  [0.028,-0.010,0,0.0035,0.0035],
  [0.028,0.028,0,0.0035,0.0035]
],materials.edge,{n:18});

roundedBlock("TEC9 silhouette · front sight",[0.137,0.118,0],[0.014,0.020,0.010],materials.edge);
roundedBlock("TEC9 silhouette · rear sight",[-0.135,0.118,0],[0.020,0.016,0.028],materials.edge);

export const TEC9_ENVELOPE_MM=Object.freeze({length:318,height:260,width:52});
export const TEC9_SILHOUETTE_COMPONENTS=Object.freeze(["upper receiver","front shroud","lower frame","broad angled grip","straight magazine","trigger guard","front sight","rear sight"]);
export const TEC9_SILHOUETTE_ORIENTATION=Object.freeze({muzzleSide:"positive-x",gripSide:"negative-x",magazineSide:"center"});
export const commands=Object.freeze(emitted);
export const getWorldForgeTypedCommands=()=>commands;
