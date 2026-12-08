// High-detail, non-functional MP5 visual prop for WorldForge.
// Original game geometry only: no firing, ammunition, or weapon operation logic.
export function createMP5GameProp(B, scene, options = {}) {
  if (!B?.MeshBuilder || !scene) throw new TypeError("Babylon.js scene is required.");
  const root = B.MeshBuilder.CreateBox(options.name || "MP5 Semi-Auto", {width:.001,height:.001,depth:.001}, scene);
  root.visibility = 0; root.isPickable = false;
  root.metadata = {worldForge:{preset:"mp5-semi-auto-game-prop",category:"weapon-visual",functional:false,selector:"SAFE / SEMI"}};
  const mat = (name,color,shine=0.3,emissive=null) => {
    const m=new B.StandardMaterial(name,scene); m.diffuseColor=B.Color3.FromHexString(color); m.specularColor=new B.Color3(shine,shine,shine);
    if(emissive)m.emissiveColor=B.Color3.FromHexString(emissive); return m;
  };
  const M={
    steel:mat("MP5 | parkerized steel","#252b2a",.42),
    steelHi:mat("MP5 | machined edges","#48504d",.62),
    polymer:mat("MP5 | black polymer","#171c1a",.16),
    polymerHi:mat("MP5 | polymer detail","#252b28",.22),
    dark:mat("MP5 | recesses","#090d0c",.08),
    red:mat("MP5 | front sight insert","#b64b35",.3,"#260804"),
    white:mat("MP5 | markings","#c5c6b7",.25)
  };
  const parts=[];
  function finish(mesh,name,material) {
    mesh.name=name; mesh.material=material; mesh.parent=root; mesh.isPickable=true;
    mesh.metadata={worldForge:{assemblyPart:true,preset:root.name}}; parts.push(mesh); return mesh;
  }
  // Rounded stamped-metal forms: subdivided box vertices are pushed onto a true
  // rounded-box surface, avoiding the hard voxel-like silhouette of plain boxes.
  function rounded(name,size,pos,material,r=.035,rot=[0,0,0]) {
    const mesh=B.MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2],subdivisions:6},scene,true);
    const vd=B.VertexData; const data=mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const h=size.map(v=>v/2), core=h.map(v=>Math.max(.001,v-r));
    for(let i=0;i<data.length;i+=3){
      const p=[data[i],data[i+1],data[i+2]], q=p.map((v,j)=>Math.max(-core[j],Math.min(core[j],v)));
      let d=p.map((v,j)=>v-q[j]), len=Math.hypot(...d);
      if(len>1e-8){for(let j=0;j<3;j++)data[i+j]=q[j]+d[j]*r/len;}
    }
    mesh.updateVerticesData(B.VertexBuffer.PositionKind,data);
    const normals=[]; B.VertexData.ComputeNormals(data,mesh.getIndices(),normals);
    mesh.updateVerticesData(B.VertexBuffer.NormalKind,normals);
    mesh.position.set(...pos); mesh.rotation.set(...rot); return finish(mesh,name,material);
  }
  function cylinder(name,len,dia,pos,material,rot=[0,0,-Math.PI/2],tess=32) {
    const m=B.MeshBuilder.CreateCylinder(name,{height:len,diameter:dia,tessellation:tess, subdivisions:2},scene);
    m.position.set(...pos);m.rotation.set(...rot);return finish(m,name,material);
  }
  function tube(name,path,radius,material,tess=12) {
    const pts=path.map(p=>new B.Vector3(...p));
    const m=B.MeshBuilder.CreateTube(name,{path:pts,radius,tessellation:tess,cap:B.Mesh.CAP_ALL},scene);
    return finish(m,name,material);
  }
  // Main receiver: one continuous rounded shell, separate rolled upper cover.
  rounded("Receiver shell", [1.38,.37,.34],[.18,.035,0],M.steel,.065);
  rounded("Rolled upper receiver cover", [1.31,.115,.345],[.18,.272,0],M.steelHi,.045);
  rounded("Rear receiver end cap", [.16,.29,.35],[-.52,.055,0],M.steel,.045);
  rounded("Front trunnion block", [.2,.31,.35],[.83,.035,0],M.steel,.045);
  // Longitudinal pressed ribs and seams, not broad cuboid overlays.
  for(let z of [-.174,.174]){
    rounded("Receiver side seam", [1.02,.018,.012],[.18,.195,z],M.steelHi,.008);
    for(let x of [-.36,-.22,.62]) cylinder("Receiver rivet",.018,.055,[x,-.085,z*1.04],M.steelHi,[Math.PI/2,0,0],24);
  }
  // Ejection port, inset well and raised port cover.
  rounded("Ejection port inset", [.36,.105,.012],[.49,.065,-.178],M.dark,.018);
  rounded("Ejection port lip", [.31,.025,.016],[.49,.123,-.19],M.steelHi,.01);
  rounded("Ejection port cover", [.235,.052,.012],[.53,.075,-.198],M.steel,.012);
  // Distinctive MP5 handguard with rounded nose, lower profile and recessed vents.
  rounded("Handguard body", [.73,.285,.365],[1.23,-.005,0],M.polymer,.105);
  rounded("Handguard top rail", [.63,.045,.105],[1.22,.164,0],M.steel,.018);
  for(let i=0;i<8;i++){
    const x=.94+i*.075;
    rounded("Handguard cooling slot "+(i+1),[.038,.145,.012],[x,-.005,-.184],M.dark,.018);
    rounded("Handguard far cooling slot "+(i+1),[.038,.145,.012],[x,-.005,.184],M.dark,.018);
  }
  // Barrel, stepped muzzle and front sight hood.
  cylinder("Barrel shoulder",.18,.16,[1.63,.055,0],M.steelHi,[0,0,0]);
  cylinder("Barrel",.57,.095,[1.98,.055,0],M.steel,[0,0,0],40);
  cylinder("Muzzle collar",.095,.14,[2.29,.055,0],M.steelHi,[0,0,0]);
  cylinder("Muzzle end",.035,.105,[2.35,.055,0],M.dark,[0,0,0],40);
  cylinder("Front sight tower",.16,.205,[1.56,.205,0],M.steel,[0,0,0]);
  rounded("Front sight hood left", [.065,.25,.065],[1.56,.36,-.105],M.steelHi,.028);
  rounded("Front sight hood right", [.065,.25,.065],[1.56,.36,.105],M.steelHi,.028);
  rounded("Front sight blade", [.022,.115,.022],[1.56,.39,0],M.red,.009);
  // Rear diopter drum with aperture and protective ears.
  rounded("Rear sight base", [.21,.13,.32],[-.47,.35,0],M.steel,.04);
  cylinder("Rear diopter drum",.13,.19,[-.47,.405,0],M.steelHi,[Math.PI/2,0,0],40);
  cylinder("Rear sight aperture",.138,.075,[-.47,.405,-.002],M.dark,[Math.PI/2,0,0],40);
  // Charging handle assembly on left upper channel.
  rounded("Charging handle channel", [.39,.055,.075],[-.2,.365,.207],M.dark,.025);
  cylinder("Charging handle rod",.25,.055,[-.22,.395,.205],M.steelHi,[0,0,Math.PI/2],24);
  rounded("Charging handle claw", [.13,.075,.085],[-.065,.405,.205],M.steel,.03);
  // Retractable stock with two metal guide rails and skeletal polymer shoulder piece.
  for(const z of [-.105,.105]) cylinder("Stock guide rail",.57,.043,[-.91,.075,z],M.steelHi,[0,0,Math.PI/2],24);
  rounded("Stock locking collar", [.17,.28,.31],[-.61,.07,0],M.steel,.04);
  rounded("Stock cheek bridge", [.54,.065,.14],[-.96,.265,0],M.polymer,.03);
  rounded("Stock shoulder pad", [.145,.39,.31],[-1.29,.065,0],M.polymer,.055);
  rounded("Stock lower bridge", [.43,.065,.105],[-1.01,-.115,0],M.polymer,.028);
  // Grip is built from overlapping smooth ergonomic sections, angled rearward.
  rounded("Grip neck", [.245,.23,.27],[.17,-.245,0],M.polymer,.075,[0,0,-.12]);
  rounded("Pistol grip body", [.225,.43,.275],[.045,-.535,0],M.polymer,.09,[0,0,-.22]);
  rounded("Grip heel", [.24,.075,.29],[.005,-.765,0],M.polymerHi,.03,[0,0,-.22]);
  // Trigger guard is a curved tube, not a rectangular block.
  tube("Trigger guard",[[.39,-.19,-.12],[.68,-.19,-.12],[.73,-.27,-.12],[.69,-.34,-.12],[.43,-.34,-.12]],.025,M.steelHi,12);
  cylinder("Trigger pivot",.055,.075,[.48,-.135,-.19],M.steelHi,[Math.PI/2,0,0],24);
  tube("Trigger",[[.51,-.17,-.19],[.54,-.24,-.19],[.53,-.29,-.19]],.018,M.steelHi,10);
  // Curved, subtly tapered MP5 magazine with formed spine and separate floorplate.
  rounded("Magazine well", [.28,.12,.245],[.69,-.19,0],M.steel,.035);
  const magPath=[[.72,-.25,0],[.735,-.39,0],[.765,-.56,0],[.805,-.73,0],[.845,-.87,0]];
  const mag=tube("Curved steel magazine",magPath,.132,M.steel,32); mag.scaling.z=.83;
  rounded("Magazine front rib", [.035,.49,.012],[.83,-.57,-.111],M.steelHi,.014,[0,0,-.13]);
  rounded("Magazine rear rib", [.035,.49,.012],[.83,-.57,.111],M.steelHi,.014,[0,0,-.13]);
  rounded("Magazine floorplate", [.31,.055,.235],[.85,-.88,0],M.steelHi,.022,[0,0,-.16]);
  // Selector drum and stamped selector markings.
  cylinder("Selector axle",.035,.105,[.16,-.055,-.185],M.steelHi,[Math.PI/2,0,0],32);
  rounded("Selector lever", [.16,.035,.035],[.21,-.045,-.214],M.steelHi,.016,[0,0,.25]);
  for(let i=0;i<3;i++) cylinder("Selector marking dot "+i,.009,.018,[.04+i*.055,-.135,-.19],M.white,[Math.PI/2,0,0],12);
  // Pins, sling attachment loops and small machined fasteners.
  for(const x of [-.43,-.22,.42,.69]) cylinder("Receiver pin "+x,.025,.052,[x,-.105,-.181],M.steelHi,[Math.PI/2,0,0],24);
  tube("Rear sling loop",[[-.55,-.12,-.19],[-.62,-.19,-.19],[-.58,-.27,-.19],[-.48,-.27,-.19]],.018,M.steelHi,10);
  tube("Front sling loop",[[1.15,-.14,-.19],[1.1,-.22,-.19],[1.18,-.27,-.19],[1.25,-.22,-.19]],.016,M.steelHi,10);
  root.position.set(options.x||0,options.y||0,options.z||0);
  root.scaling.setAll(options.scale||1); root.computeWorldMatrix(true);
  return {root,meshes:[root,...parts],metadata:root.metadata.worldForge};
}
