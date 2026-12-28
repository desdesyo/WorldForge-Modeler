// TEC-9 — fresh authored exterior game-prop geometry for SOLO:WG.
// This is a visual-only, non-functional prop. It contains no working internals,
// no mechanism geometry, and no manufacturing-ready dimensions.
// Every component is authored from its own profile/sweep; no prior TEC-9 or AK-74
// geometry is imported or reused. Units are normalized metres for the Viewer.
export const TEC9_MODEL_ID = "solo-tec9-exterior-r2";
// Approximate visual bounding envelope of this game prop, not manufacturing dimensions.
export const TEC9_ENVELOPE_MM = Object.freeze({ length: 442, height: 245, width: 100 });
export const TEC9_COMPONENTS = Object.freeze([
  "upper receiver shell", "front cylindrical shroud", "shroud front collar",
  "shroud rear collar", "sealed muzzle cap", "receiver rear cap",
  "top spine", "front sight silhouette", "rear sight silhouette",
  "side receiver plate", "side inset plate", "side fastener accents",
  "polymer lower frame", "curved pistol grip shell", "left grip texture panel",
  "right grip texture panel", "grip traction ribs", "trigger guard loop",
  "forward magazine shell", "magazine side ribs", "magazine floorplate",
  "lower frame seam", "receiver edge rails"
]);

const round = v => Math.round(v * 1e6) / 1e6;
const emittedCommands = [];
function emit(name, positions, indices, material) {
  const cmd = { op: "GEOMETRY.CREATE_MESH", name, positions: positions.map(round), indices, material };
  // Closed shells are authored with outward winding for Babylon's left-handed scene.
  let volume = 0;
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    volume += (positions[a]*(positions[b+1]*positions[c+2]-positions[b+2]*positions[c+1])+
      positions[a+1]*(positions[b+2]*positions[c]-positions[b]*positions[c+2])+
      positions[a+2]*(positions[b]*positions[c+1]-positions[b+1]*positions[c]))/6;
  }
  if (volume > 0) for(let i=0;i<indices.length;i+=3) [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  emittedCommands.push(cmd);
}
const materials = {
  steel:{color:"#343a3d",metallic:.78,roughness:.38},
  edge:{color:"#626b70",metallic:.82,roughness:.3},
  darkSteel:{color:"#171d20",metallic:.72,roughness:.5},
  polymer:{color:"#171b1e",metallic:.03,roughness:.78},
  rubber:{color:"#090d10",metallic:0,roughness:.94},
  recess:{color:"#050708",metallic:.02,roughness:.98},
  marking:{color:"#8c9290",metallic:.25,roughness:.56}
};
const section=(x,y,ry,rz,e=2.5,n=32,z=0)=>Array.from({length:n},(_,i)=>{
  const t=i/n*Math.PI*2,c=Math.cos(t),s=Math.sin(t);
  return [x,y+ry*Math.sign(s)*Math.abs(s)**(2/e),z+rz*Math.sign(c)*Math.abs(c)**(2/e)];
});
function loft(name,stations,material,{e=2.5,n=32,steps=0}={}) {
  const rows=[];
  for(let i=0;i<stations.length-1;i++){
    const a=stations[i],b=stations[i+1],count=Math.max(1,steps);
    for(let j=0;j<count;j++){const t=j/count;rows.push(a.map((v,k)=>v+(b[k]-v)*t));}
  }
  rows.push(stations.at(-1));
  const P=[],I=[];
  for(const [x,y,ry,rz,z=0] of rows)P.push(...section(x,y,ry,rz,e,n,z).flat());
  for(let r=0;r<rows.length-1;r++)for(let j=0;j<n;j++){
    const a=r*n+j,b=r*n+(j+1)%n,c=(r+1)*n+j,d=(r+1)*n+(j+1)%n;
    I.push(a,b,d,a,d,c);
  }
  const cap=(r,flip)=>{const ring=rows[r],ci=P.length/3;P.push(ring[0],ring[1],ring[4]||0);
    for(let j=0;j<n;j++){const a=r*n+j,b=r*n+(j+1)%n;flip?I.push(ci,b,a):I.push(ci,a,b);}};
  cap(0,true);cap(rows.length-1,false);emit(name,P,I,material);
}
function sweep(name,stations,material,{n=24}={}) {
  // stations: [x,y,z,halfHeight,halfWidth] along a side-profile path.
  const P=[],I=[];
  for(let i=0;i<stations.length;i++){
    const s=stations[i],a=stations[Math.max(0,i-1)],b=stations[Math.min(stations.length-1,i+1)];
    let dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;dx/=len;dy/=len;
    for(let j=0;j<n;j++){
      const t=j/n*Math.PI*2,c=Math.cos(t),q=Math.sin(t);
      P.push(s[0]-dy*s[3]*c,s[1]+dx*s[3]*c,s[2]+s[4]*q);
    }
  }
  for(let i=0;i<stations.length-1;i++)for(let j=0;j<n;j++){
    const a=i*n+j,b=i*n+(j+1)%n,c=(i+1)*n+j,d=(i+1)*n+(j+1)%n;
    I.push(a,b,d,a,d,c);
  }
  const start=P.length/3;P.push(...stations[0].slice(0,3));
  const end=P.length/3;P.push(...stations.at(-1).slice(0,3));
  for(let j=0;j<n;j++){const q=(j+1)%n;I.push(start,q,j,end,(stations.length-1)*n+j,(stations.length-1)*n+q);}
  emit(name,P,I,material);
}
function box(name,center,size,material,bevel=.12) {
  // Subdivided rounded-box surface. Each face is sampled onto a shared rounded
  // core, producing a closed hard-surface shell with real corner radii.
  const [cx,cy,cz]=center,[sx,sy,sz]=size.map(v=>v/2);
  const b=Math.min(bevel,sx*.42,sy*.42,sz*.42),core=[sx-b,sy-b,sz-b],P=[],I=[],steps=5;
  const faces=[
    {axis:0,sign:-1,u:1,v:2},{axis:0,sign:1,u:2,v:1},
    {axis:1,sign:-1,u:2,v:0},{axis:1,sign:1,u:0,v:2},
    {axis:2,sign:-1,u:0,v:1},{axis:2,sign:1,u:1,v:0}
  ];
  for(const face of faces){
    const base=P.length/3;
    for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
      const p=[0,0,0];p[face.axis]=face.sign*[sx,sy,sz][face.axis];
      p[face.u]=(i/steps*2-1)*[sx,sy,sz][face.u];
      p[face.v]=(j/steps*2-1)*[sx,sy,sz][face.v];
      const q=p.map((v,k)=>Math.max(-core[k],Math.min(core[k],v))),d=p.map((v,k)=>v-q[k]),len=Math.hypot(...d);
      const rounded=len>1e-9?q.map((v,k)=>v+d[k]*b/len):p;
      P.push(cx+rounded[0],cy+rounded[1],cz+rounded[2]);
    }
    for(let j=0;j<steps;j++)for(let i=0;i<steps;i++){
      const a=base+j*(steps+1)+i,b0=a+1,c=a+steps+1,d=c+1;
      I.push(a,b0,d,a,d,c);
    }
  }
  emit(name,P,I,material);
}
function disk(name,x,y,z,r,depth,material,axis="z",n=20){
  const P=[],I=[];
  for(const zz of [-depth/2,depth/2])for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2,c=Math.cos(a)*r,s=Math.sin(a)*r;
    if(axis==="z")P.push(x+c,y+s,z+zz);
    else if(axis==="y")P.push(x+c,y+zz,z+s);
    else P.push(x+zz,y+c,z+s);
  }
  for(let i=0;i<n;i++){const j=(i+1)%n,a=i,b=j,c=n+j,d=n+i;I.push(a,b,c,a,c,d);}
  const c0=P.length/3;P.push(x,y,z-depth/2);const c1=P.length/3;P.push(x,y,z+depth/2);
  for(let i=0;i<n;i++){const j=(i+1)%n;I.push(c0,j,i,c1,n+i,n+j);}
  emit(name,P,I,material);
}

// Main receiver: a sculpted, softly tapered tube-like shell. All voids are visual
// dark insets on the exterior; there are no internal channels or working parts.
loft("TEC9 upper receiver shell",[
  [-.145,.080,.035,.034],[-.115,.086,.041,.039],[-.020,.088,.043,.041],
  [.075,.086,.041,.039],[.132,.081,.035,.034]
],"steel",{e:2.65,n:40,steps:2});
loft("TEC9 front cylindrical shroud",[
  [-.258,.085,.040,.040],[-.238,.085,.046,.046],[-.112,.085,.046,.046],[-.094,.085,.041,.041]
],"darkSteel",{e:2,n:48,steps:2});
loft("TEC9 shroud front collar",[[-.270,.085,.046,.046],[-.260,.085,.050,.050],[-.248,.085,.050,.050]],"edge",{e:2,n:48});
loft("TEC9 shroud rear collar",[[-.103,.085,.048,.048],[-.091,.085,.048,.048],[-.080,.085,.043,.043]],"edge",{e:2,n:48});
loft("TEC9 sealed muzzle cap",[[-.282,.085,.034,.034],[-.275,.085,.039,.039]],"steel",{e:2,n:40});
loft("TEC9 receiver rear cap",[[.130,.083,.037,.036],[.151,.083,.038,.037],[.160,.083,.031,.032]],"edge",{e:2.6,n:36});

// Perforation-like shroud details are shallow dark surface insets, not through-holes.
for(const side of [-1,1])for(let row=0;row<2;row++)for(let i=0;i<6;i++){
  const x=-.235+i*.022, y=.085+(row===0?.018:-.018), z=side*(.0452);
  disk("TEC9 shroud vent inset "+side+" "+row+" "+i,x,y,z,.0042,.0012,"recess","z",16);
}

// Raised top spine and two simple, non-adjustable sight silhouettes.
loft("TEC9 top spine",[[-.145,.127,.006,.014],[-.095,.132,.007,.015],[.090,.132,.007,.015],[.132,.125,.006,.014]],"edge",{e:2,n:24});
box("TEC9 front sight base",[-.236,.137,0],[.025,.018,.036],"edge",.002);
box("TEC9 front sight blade",[-.238,.151,0],[.006,.018,.006],"steel",.001);
box("TEC9 rear sight block",[.118,.125,0],[.030,.018,.034],"edge",.003);
box("TEC9 rear sight notch",[.118,.136,0],[.012,.003,.020],"recess",.001);

// Polymer lower shell and curved ergonomic grip, built as bespoke loft/sweep forms.
loft("TEC9 polymer lower frame",[
  [-.112,.040,.024,.031],[-.075,.041,.030,.034],[.018,.040,.030,.034],[.105,.039,.027,.031]
],"polymer",{e:3,n:32,steps:2});
sweep("TEC9 curved pistol grip shell",[
  [.050,.024,0,.026,.031],[.060,-.010,0,.028,.032],[.074,-.047,0,.027,.030],[.088,-.079,0,.023,.027],[.091,-.090,0,.018,.024]
],"polymer",{n:32});
for(const side of [-1,1]){
  loft("TEC9 grip texture panel "+side,[
    [.060,-.012,.018,.002,side*.031],[.074,-.047,.022,.002,side*.030],[.087,-.078,.017,.002,side*.027]
  ],"rubber",{e:2,n:20,steps:4});
  for(let i=0;i<7;i++)box("TEC9 grip traction rib "+side+" "+i,[.074+i*.0018,-.044,side*.032],[.002,.048,.0015],"edge",.0005);
}

// Trigger guard is only a closed exterior loop. No trigger or firing mechanism.
sweep("TEC9 trigger guard loop",[
  [-.010,.020,-.038,.003,.003],[-.002,-.010,-.038,.003,.003],[.030,-.019,-.038,.003,.003],[.061,-.012,-.038,.003,.003],[.067,.019,-.038,.003,.003]
],"edge",{n:16});

// Forward magazine is a sealed curved exterior prop shell with cosmetic ribs only.
sweep("TEC9 forward magazine shell",[
  [-.045,.025,0,.022,.027],[-.052,-.014,0,.024,.028],[-.060,-.054,0,.023,.027],[-.070,-.090,0,.020,.024]
],"darkSteel",{n:32});
loft("TEC9 magazine upper collar",[[-.055,.022,.010,.030],[-.052,.010,.010,.030]],"edge",{e:2,n:28});
for(const side of [-1,1])for(let i=0;i<5;i++)
  box("TEC9 magazine rib "+side+" "+i,[-.058-i*.002,-.018,side*.0275],[.003,.009,.0015],"edge",.0005);
box("TEC9 magazine floorplate",[-.070,-.094,0],[.044,.008,.050],"edge",.002);

// Exterior side plates, seams and fasteners give readable scale without suggesting internals.
for(const side of [-1,1]){
  box("TEC9 side receiver rail "+side,[-.010,.094,side*.041],[.190,.004,.003],"edge",.001);
  box("TEC9 side plate "+side,[.030,.052,side*.035],[.090,.026,.002],"darkSteel",.003);
  for(const [i,x] of [-.100,-.045,.035,.105].entries())
    disk("TEC9 side fastener "+side+" "+i,x,.061,side*.037,.0032,.0015,"marking","z",16);
}
box("TEC9 lower frame seam",[-.010,.010,0],[.190,.003,.068],"darkSteel",.001);

export const commands = Object.freeze(emittedCommands);
export const TEC9_COMMANDS = commands;

// The legacy embedded Modeler adapter consumes material role strings. The typed
// command center requires full PBR material objects, so expose an explicit adapter
// without changing the legacy command shape or breaking its renderer.
export function getWorldForgeTypedCommands() {
  return Object.freeze(commands.map(command => {
    const role = command.material;
    const material = TEC9_MATERIALS[role];
    if (!material) throw new Error("Unknown TEC-9 material role: " + role);
    return { ...command, material: { ...material }, materialRole: role };
  }));
}
export const TEC9_MATERIALS = Object.freeze(materials);
export function getTec9AuthoringManifest(){
  return {id:TEC9_MODEL_ID,visualOnly:true,envelopeMm:TEC9_ENVELOPE_MM,componentCount:commands.length,components:commands.map(c=>c.name),
    materials:Object.keys(materials),construction:"bespoke profile lofts, swept shells, bevelled plates and shallow exterior insets",
    limitations:["non-functional visual game prop","no internal or operating mechanisms","not a manufacturing model"]};
}

export const auditTec9Manifest = getTec9AuthoringManifest;
