// WorldForge Tec-9 — authored, non-functional exterior game prop.
// Original hard-surface geometry for SOLO:WG. No working internals or manufacturing detail.
export const TEC9_MODEL_ID = "solo-tec9-exterior-r1";
export const TEC9_ENVELOPE_MM = Object.freeze({ length: 330, height: 190, width: 34 });
export const TEC9_COMPONENTS = Object.freeze([
  "rounded upper receiver shell", "front shroud", "rear receiver cap",
  "top sight rail", "front and rear sight silhouettes", "pistol grip shell", "grip mounting bridge",
  "grip texture panels", "trigger guard silhouette", "curved magazine shell", "magazine socket bridge",
  "magazine floorplate", "side plate and fastener accents"
]);

export function auditTec9Manifest() {
  return {
    id: TEC9_MODEL_ID, visualOnly: true, dimensions: TEC9_ENVELOPE_MM,
    components: [...TEC9_COMPONENTS],
    materials: ["dark tactical steel", "edge steel", "black polymer", "rubber", "recess"],
    limitations: ["visual game prop only", "hidden surfaces are authored estimates", "not a functional or manufacturing model"]
  };
}

export function createTec9Model(B, scene, options = {}) {
  if (!B?.MeshBuilder || !B?.TransformNode || !scene) throw new TypeError("Babylon.js scene is required.");
  const root = new B.TransformNode("SOLO Tec-9 exterior visual prop r1", scene);
  const meshes = [], materials = {};
  const material = (name, color, metallic, roughness) => {
    const m = new B.PBRMaterial("Tec-9 | " + name, scene);
    m.albedoColor = B.Color3.FromHexString(color);
    m.metallic = metallic; m.roughness = roughness;
    m.environmentIntensity = .8;
    materials[name] = m;
    return m;
  };
  material("steel", "#252c30", .78, .43);
  material("edge", "#596166", .82, .34);
  material("polymer", "#151a1d", .04, .82);
  material("rubber", "#090d0f", 0, .94);
  material("recess", "#070a0c", .05, .96);
  material("marking", "#a9aaa2", .22, .62);

  // Fine polymer grain and restrained edge wear are baked into small procedural textures.
  const grain = new B.DynamicTexture("Tec-9 polymer grain", {width:256,height:256}, scene, false);
  const ctx = grain.getContext(); ctx.fillStyle="#171c1f"; ctx.fillRect(0,0,256,256);
  let seed=90317;
  for(let i=0;i<1700;i++){seed=(seed*1664525+1013904223)>>>0;const x=seed&255,y=(seed>>>8)&255;ctx.fillStyle=(seed&1)?"rgba(0,0,0,.20)":"rgba(125,135,138,.10)";ctx.fillRect(x,y,1+(seed%2),1);}
  grain.update(); grain.wrapU=grain.wrapV=B.Texture.WRAP_ADDRESSMODE; grain.uScale=2; grain.vScale=2;
  materials.polymer.albedoTexture=grain; materials.polymer.albedoColor=B.Color3.White();

  const attach=(mesh,name,key)=>{
    mesh.name=name; mesh.material=materials[key]; mesh.parent=root; mesh.isPickable=true;
    mesh.metadata={worldForge:{modelId:TEC9_MODEL_ID,visualOnly:true,assemblyPart:true,component:name,materialRole:key}};
    meshes.push(mesh); return mesh;
  };
  const roundedBox=(name,pos,size,key,r=.006,rotation=[0,0,0])=>{
    const mesh=B.MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2],subdivisions:5},scene,true);
    const data=mesh.getVerticesData(B.VertexBuffer.PositionKind),half=size.map(v=>v/2),core=half.map(v=>Math.max(.0005,v-r));
    for(let i=0;i<data.length;i+=3){const p=[data[i],data[i+1],data[i+2]],q=p.map((v,j)=>Math.max(-core[j],Math.min(core[j],v))),d=p.map((v,j)=>v-q[j]),len=Math.hypot(...d);if(len>1e-8)for(let j=0;j<3;j++)data[i+j]=q[j]+d[j]*r/len;}
    mesh.updateVerticesData(B.VertexBuffer.PositionKind,data);const normals=[];B.VertexData.ComputeNormals(data,mesh.getIndices(),normals);mesh.updateVerticesData(B.VertexBuffer.NormalKind,normals);
    mesh.position.set(...pos);mesh.rotation.set(...rotation);return attach(mesh,name,key);
  };
  const tube=(name,points,r,key,segments=12)=>{
    const mesh=B.MeshBuilder.CreateTube(name,{path:points.map(p=>new B.Vector3(...p)),radius:r,tessellation:segments,cap:B.Mesh.CAP_ALL},scene);
    return attach(mesh,name,key);
  };
  const swept=(name,stations,key,sides=24)=>{
    const positions=[],indices=[],uvs=[];
    for(let i=0;i<stations.length;i++){
      const s=stations[i],a=stations[Math.max(0,i-1)],b=stations[Math.min(stations.length-1,i+1)],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
      for(let j=0;j<sides;j++){const t=j/sides*Math.PI*2,c=Math.cos(t),z=Math.sin(t);positions.push(s[0]+nx*s[3]*c,s[1]+ny*s[3]*c,s[2]+s[4]*z);uvs.push(i/(stations.length-1),j/sides);}
    }
    for(let i=0;i<stations.length-1;i++)for(let j=0;j<sides;j++){const a=i*sides+j,b=i*sides+(j+1)%sides,c=(i+1)*sides+j,d=(i+1)*sides+(j+1)%sides;indices.push(a,b,c,b,d,c);}
    const start=positions.length/3;positions.push(...stations[0].slice(0,3));uvs.push(0,.5);
    const end=positions.length/3,last=stations.at(-1);positions.push(...last.slice(0,3));uvs.push(1,.5);
    const off=(stations.length-1)*sides;
    for(let j=0;j<sides;j++){const n=(j+1)%sides;indices.push(start,n,j,end,off+j,off+n);}
    const mesh=new B.Mesh(name,scene),vd=new B.VertexData();vd.positions=positions;vd.indices=indices;vd.uvs=uvs;vd.normals=[];B.VertexData.ComputeNormals(positions,indices,vd.normals);vd.applyToMesh(mesh,true);
    return attach(mesh,name,key);
  };

  // Compact, gently tapered upper shell with an uninterrupted rounded silhouette.
  swept("Upper receiver shell",[[-.155,.102,0,.037,.040],[-.105,.108,0,.041,.044],[.005,.108,0,.042,.045],[.105,.108,0,.040,.043],[.148,.106,0,.034,.038]],"steel",32);
  roundedBox("Front shroud",[-.188,.108,0],[.105,.083,.078],"steel",.018);
  roundedBox("Rear receiver cap",[.158,.107,0],[.045,.073,.076],"edge",.012);
  roundedBox("Top sight rail",[-.005,.157,0],[.245,.012,.026],"edge",.004);
  for(let i=0;i<9;i++)roundedBox("Rail serration "+(i+1),[-.105+i*.025,.165,0],[.009,.005,.029],"steel",.002);
  // Open sight silhouettes and restrained exterior controls.
  roundedBox("Front sight base",[-.192,.169,0],[.035,.022,.045],"edge",.006);
  tube("Front sight hood",[[-.207,.177,-.022],[-.207,.204,-.022],[-.207,.211,0],[-.207,.204,.022],[-.207,.177,.022]],.0035,"edge",12);
  roundedBox("Rear sight notch",[.139,.164,0],[.026,.017,.034],"edge",.004);
  roundedBox("Side plate",[-.005,.105,-.043],[.17,.035,.004],"edge",.008);
  for(const x of [-.105,-.045,.035,.105])tube("Side fastener "+x,[[x,.104,-.047],[x,.104,-.048]],.004,"marking",8);
  // The bridge deliberately overlaps both the receiver underside and the grip neck,
  // preventing a visible floating seam at the attachment.
  roundedBox("Grip mounting bridge",[.064,.078,0],[.046,.034,.060],"polymer",.008);
  // Grip is a curved, tapered polymer shell with separate tactile side panels.
  swept("Pistol grip shell",[[.055,.073,0,.027,.033],[.071,.025,0,.030,.034],[.091,-.035,0,.028,.032],[.116,-.092,0,.023,.028],[.133,-.119,0,.018,.024]],"polymer",20);
  for(const z of [-.034,.034]){
    swept("Grip texture panel "+z,[[.073,.014,z,.018,.003],[.092,-.036,z,.021,.003],[.116,-.086,z,.016,.003]],"rubber",12);
    for(let i=0;i<5;i++)roundedBox("Grip traction groove "+z+" "+i,[.091+i*.004,-.035,z*1.08],[.002,.062,.0015],"edge",.0005,[0,0,-.34]);
  }
  // Trigger guard is an exterior curved loop; no working trigger mechanism is modeled.
  tube("Trigger guard silhouette",[[.018,.064,-.040],[.049,.037,-.040],[.103,.030,-.040],[.116,.061,-.040]],.0045,"edge",12);
  // Long, slightly curved detachable-magazine silhouette, modeled as a closed visual shell.
  swept("Curved magazine shell",[[-.012,.065,0,.025,.027],[-.025,.012,0,.027,.029],[-.043,-.046,0,.025,.028],[-.064,-.102,0,.022,.025],[-.078,-.128,0,.019,.022]],"steel",24);
  // A deeper socket overlaps the receiver shell and the magazine top by design.
  roundedBox("Magazine socket bridge",[-.014,.075,0],[.064,.032,.068],"edge",.006);
  roundedBox("Magazine floorplate",[-.079,-.132,0],[.052,.012,.048],"edge",.004);
  for(const z of [-.026,.026])for(let i=0;i<7;i++)roundedBox("Magazine rib "+z+" "+i,[-.045-i*.004,-.035,z],[.002,.009,.0015],"edge",.0005,[0,0,-.12]);
  root.position.set(options.x||0,options.y||0,options.z||0);root.scaling.setAll(options.scale||1);
  root.metadata={worldForge:{modelId:TEC9_MODEL_ID,visualOnly:true,components:[...TEC9_COMPONENTS],dimensionsMm:TEC9_ENVELOPE_MM,construction:"authored swept hard-surface exterior meshes",notFunctional:true}};
  root.computeWorldMatrix(true);
  return {root,meshes:[root,...meshes],components:[...TEC9_COMPONENTS],metadata:{modelId:TEC9_MODEL_ID,visualOnly:true,triangleCount:meshes.reduce((n,m)=>n+(m.getTotalIndices?.()/3||0),0),meshCount:meshes.length}};
}
