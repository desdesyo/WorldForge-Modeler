// Authored 500 ml glass soda bottle with visible tarrhun soda.
// Continuous lathed profiles, hollow glass wall, separate liquid volume and crown closure.
export const TARRHUN_OPTICAL_PROFILE = Object.freeze({
  glassRefractionIntensity: .12,
  liquidAlpha: .96,
  liquidRoughness: .16,
  liquidColor: "#16812d",
  liquidEnvironmentIntensity: .42,
  innerGlassAlpha: .18,
  innerGlassColor: "#8fb89a",
  innerGlassEnvironmentIntensity: .55,
  labelTextureWidth: 2048,
  labelPanelCount: 4,
  liquidRefraction: false
});

export const TARRHUN_BOTTLE_SPEC = Object.freeze({
  name: "SOLO · 500 ml glass tarrhun soda bottle",
  capacityMl: 500,
  overallHeight: 2.42,
  material: "clear green-tinted glass",
  contents: "bright emerald-green carbonated tarrhun soda",
  components: Object.freeze([
    "formed glass bottle body and shoulder",
    "hollow inner glass wall and heavy punted base",
    "long neck with finish and sealing lip",
    "green crown cap with crimped skirt",
    "visible tarrhun soda fill and meniscus",
    "wrapped printed paper label",
    "carbonation bubbles"
  ])
});

export function buildCrownCapCrimpGeometry() {
  const fluteCount = 32, radialSegments = fluteCount * 4;
  const levels = [
    {y:1.166,r:.160,a:.0008},
    {y:1.176,r:.164,a:.0032},
    {y:1.205,r:.166,a:.0040},
    {y:1.228,r:.160,a:.0035},
    {y:1.242,r:.156,a:.0012}
  ];
  const positions = [], indices = [];
  for (const level of levels) {
    for (let i = 0; i < radialSegments; i++) {
      const angle = i / radialSegments * Math.PI * 2;
      const radius = level.r + Math.cos(angle * fluteCount) * level.a;
      positions.push(Math.cos(angle) * radius, level.y, Math.sin(angle) * radius);
    }
  }
  for (let j = 0; j < levels.length - 1; j++) {
    for (let i = 0; i < radialSegments; i++) {
      const a = j * radialSegments + i;
      const b = j * radialSegments + (i + 1) % radialSegments;
      const c = (j + 1) * radialSegments + (i + 1) % radialSegments;
      const d = (j + 1) * radialSegments + i;
      indices.push(a, b, d, b, c, d);
    }
  }
  return {positions, indices, fluteCount, radialSegments, levelCount: levels.length};
}

export function createTarrhunBottle(B, scene, { scale = 1 } = {}) {
  if (!B?.MeshBuilder || !scene) throw new TypeError("Babylon.js and a scene are required.");
  if (!Number.isFinite(scale) || scale <= 0) throw new RangeError("Scale must be positive.");
  const root = new B.TransformNode("SOLO 500 ml glass tarrhun bottle", scene);
  root.scaling.setAll(scale);
  const materials = {};
  const pbr = (name, color, metallic, roughness, alpha = 1) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = B.Color3.FromHexString(color);
    m.metallic = metallic;
    m.roughness = roughness;
    m.alpha = alpha;
    if (alpha < 1) m.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND;
    materials[name] = m;
    return m;
  };
  const glass = pbr("Bottle · transparent emerald glass", "#a5d5ad", .04, .075, .44);glass.environmentIntensity=.78;
  glass.backFaceCulling = false; glass.separateCullingPass = true; glass.needDepthPrePass = true;
  glass.subSurface.isRefractionEnabled = true;
  glass.subSurface.indexOfRefraction = 1.48;
  glass.subSurface.refractionIntensity = TARRHUN_OPTICAL_PROFILE.glassRefractionIntensity;
  glass.subSurface.tintColor = new B.Color3(.72, .94, .78);
  const innerGlass = pbr("Bottle · inner glass reflections", TARRHUN_OPTICAL_PROFILE.innerGlassColor, .02, .12, TARRHUN_OPTICAL_PROFILE.innerGlassAlpha);innerGlass.environmentIntensity=TARRHUN_OPTICAL_PROFILE.innerGlassEnvironmentIntensity;
  innerGlass.backFaceCulling = false; innerGlass.separateCullingPass = true; innerGlass.needDepthPrePass = true;
  const soda = pbr("Tarrhun soda · deep emerald carbonated liquid", TARRHUN_OPTICAL_PROFILE.liquidColor, .02, TARRHUN_OPTICAL_PROFILE.liquidRoughness, TARRHUN_OPTICAL_PROFILE.liquidAlpha);
  soda.subSurface.isRefractionEnabled = TARRHUN_OPTICAL_PROFILE.liquidRefraction;
  soda.environmentIntensity=TARRHUN_OPTICAL_PROFILE.liquidEnvironmentIntensity;
  soda.emissiveColor = new B.Color3(.002, .014, .002);
  const capMetal = pbr("Crown cap · deep green lacquered metal", "#176b35", .72, .28);
  const capEdge = pbr("Crown cap · exposed aluminium", "#b8c5b8", .82, .24);
  const labelMat = pbr("Label · warm ivory paper", "#f1e8c9", 0, .78);
  const ink = pbr("Label · forest green ink", "#14552b", .05, .62);
  const darkInk = pbr("Label · dark print", "#243b27", .02, .7);
  const bubbleMat = pbr("Carbonation · tiny bright bubbles", "#d8ffd9", .02, .08, .62);
  const parent = mesh => { mesh.parent = root; mesh.isPickable = true; return mesh; };
  const lathe = (name, profile, material, tessellation = 96) => {
    const mesh = B.MeshBuilder.CreateLathe(name, {
      shape: profile.map(p => new B.Vector3(p.r, p.y, 0)),
      tessellation, sideOrientation: B.Mesh.DOUBLESIDE, cap: B.Mesh.CAP_ALL
    }, scene);
    mesh.material = material;
    return parent(mesh);
  };
  const ring = (name, y, radius, thickness, material, tessellation = 96) => {
    const mesh = B.MeshBuilder.CreateTorus(name, {diameter: radius * 2, thickness, tessellation}, scene);
    mesh.position.y = y;
    mesh.material = material;
    return parent(mesh);
  };

  // Outside wall: softly shouldered classic returnable 500 ml soda bottle.
  const outerProfile = [
    {r:0,y:-1.18},{r:.19,y:-1.18},{r:.31,y:-1.16},{r:.375,y:-1.11},
    {r:.405,y:-1.02},{r:.416,y:-.88},{r:.418,y:-.56},{r:.418,y:-.18},
    {r:.414,y:.12},{r:.398,y:.34},{r:.36,y:.49},{r:.285,y:.60},
    {r:.205,y:.68},{r:.157,y:.73},{r:.145,y:.79},{r:.145,y:1.04},
    {r:.158,y:1.075},{r:.17,y:1.09},{r:.17,y:1.14},{r:.151,y:1.17}
  ];
  const outer = lathe("Continuous formed outer glass bottle", outerProfile, glass);
  outer.metadata = {component:"outer glass shell", wall:"green-tinted transparent glass"};
  // Inner wall follows the shoulder and neck, leaving a visibly thick base and glass lip.
  const innerProfile = [
    {r:.105,y:-1.065},{r:.245,y:-1.055},{r:.322,y:-1.01},{r:.354,y:-.91},
    {r:.36,y:-.55},{r:.36,y:-.18},{r:.357,y:.10},{r:.34,y:.30},
    {r:.29,y:.43},{r:.218,y:.54},{r:.145,y:.63},{r:.112,y:.70},
    {r:.112,y:1.035},{r:.13,y:1.07}
  ];
  lathe("Bottle inner wall · hollow interior", innerProfile, innerGlass);
  // Heavy glass heel, punt and moulded base ring.
  lathe("Thick glass heel and punt", [
    {r:0,y:-1.19},{r:.22,y:-1.19},{r:.32,y:-1.17},{r:.37,y:-1.13},
    {r:.355,y:-1.095},{r:.27,y:-1.075},{r:.12,y:-1.07},{r:0,y:-1.07}
  ], glass);
  ring("Moulded heel bead", -1.075, .392, .018, glass);
  ring("Base glass seam", -1.105, .375, .012, innerGlass);

  // Soda occupies the body and lower shoulder; its meniscus sits below the neck.
  lathe("Visible green tarrhun soda fill", [
    {r:0,y:-1.045},{r:.23,y:-1.04},{r:.31,y:-1.005},{r:.347,y:-.94},
    {r:.351,y:-.58},{r:.351,y:-.2},{r:.348,y:.08},{r:.331,y:.28},
    {r:.287,y:.405},{r:.222,y:.49},{r:.16,y:.535},{r:.12,y:.548},{r:0,y:.548}
  ], soda);
  // Meniscus highlight: thin transparent green surface just inside the shoulder.
  const meniscus = B.MeshBuilder.CreateDisc("Soda meniscus", {radius:.118,tessellation:64,sideOrientation:B.Mesh.DOUBLESIDE}, scene);
  meniscus.rotation.x = Math.PI / 2;
  meniscus.position.y = .55;
  meniscus.material = pbr("Meniscus · wet reflective surface", "#9cff69", .02, .08, .38);
  parent(meniscus);

  // Neck finish, bead and cap seat.
  ring("Neck sealing bead", 1.055, .158, .026, glass);
  ring("Neck lower transfer bead", .79, .147, .018, glass);
  ring("Lip polished highlight", 1.145, .163, .018, innerGlass);
  lathe("Bottle mouth finish", [
    {r:.112,y:1.075},{r:.145,y:1.075},{r:.17,y:1.09},
    {r:.174,y:1.13},{r:.166,y:1.16},{r:.12,y:1.16}
  ], glass);

  // Crown closure with a real fluted crimp skirt.
  const capProfile = [
    {r:0,y:1.155},{r:.135,y:1.155},{r:.16,y:1.17},{r:.166,y:1.205},
    {r:.158,y:1.245},{r:.132,y:1.265},{r:0,y:1.265}
  ];
  const cap = lathe("Green metal crown cap", capProfile, capMetal, 64);
  cap.metadata = {component:"crimped crown closure", flutes:32};
  const crimpGeometry = buildCrownCapCrimpGeometry();
  const crimp = new B.Mesh("32 continuously pressed crown-cap flutes",scene);
  const vd = new B.VertexData();
  vd.positions = crimpGeometry.positions;
  vd.indices = crimpGeometry.indices;
  vd.normals = [];
  B.VertexData.ComputeNormals(vd.positions,vd.indices,vd.normals);
  vd.applyToMesh(crimp,true);
  crimp.material = capMetal;
  parent(crimp);
  ring("Cap lower rolled edge",1.175,.164,.012,capEdge,64);

  // A full wrap label with legible Cyrillic typography and restrained botanical graphics.
  const labelTexture = new B.DynamicTexture("Tarrhun bottle label print",{width:TARRHUN_OPTICAL_PROFILE.labelTextureWidth,height:512},scene,false);
  const c=labelTexture.getContext();
  const panelWidth=TARRHUN_OPTICAL_PROFILE.labelTextureWidth/TARRHUN_OPTICAL_PROFILE.labelPanelCount;
  c.fillStyle="#eee6c5"; c.fillRect(0,0,TARRHUN_OPTICAL_PROFILE.labelTextureWidth,512);
  // Four large, high-contrast panels repeat around the full wrap for readable branding from every side.
  for(let panel=0;panel<TARRHUN_OPTICAL_PROFILE.labelPanelCount;panel++){
    const x=panel*panelWidth, cx=x+panelWidth/2;
    c.fillStyle="#eee6c5"; c.fillRect(x,0,panelWidth,512);
    c.strokeStyle="#275d36"; c.lineWidth=10; c.strokeRect(x+12,10,panelWidth-24,492);
    c.strokeStyle="#91a66f"; c.lineWidth=3; c.strokeRect(x+24,22,panelWidth-48,468);
    c.fillStyle="#245b35"; c.textAlign="center"; c.textBaseline="alphabetic";
    c.font="bold 26px Arial"; c.fillText("ГАЗИРОВАННЫЙ НАПИТОК",cx,94,panelWidth-56);
    c.font="bold 94px Arial"; c.fillText("ТАРХУН",cx,238,panelWidth-56);
    c.strokeStyle="#78945d"; c.lineWidth=5;
    c.beginPath(); c.moveTo(x+82,278); c.bezierCurveTo(x+160,228,x+220,238,x+252,278); c.stroke();
    c.beginPath(); c.moveTo(x+panelWidth-252,278); c.bezierCurveTo(x+panelWidth-220,238,x+panelWidth-160,228,x+panelWidth-82,278); c.stroke();
    c.fillStyle="#315d36"; c.font="bold 24px Arial"; c.fillText("ЭСТРАГОН · ТРАВЯНОЙ ВКУС",cx,344,panelWidth-56);
    c.font="bold 34px Arial"; c.fillText("0,5 л",cx,432);
    c.fillStyle="#8b9a68"; c.font="18px Arial"; c.fillText("НАТУРАЛЬНЫЙ ЛИМОНАД",cx,468,panelWidth-56);
  }
  labelTexture.update();
  const label = B.MeshBuilder.CreateCylinder("Wrapped ivory tarrhun paper label",{
    height:.57,diameter:.837,tessellation:128,arc:1,sideOrientation:B.Mesh.DOUBLESIDE
  },scene);
  label.position.y=-.39; label.material=labelMat; parent(label);
  const printMat = new B.StandardMaterial("Printed tarrhun label artwork",scene);
  printMat.diffuseTexture=labelTexture; printMat.emissiveColor=new B.Color3(.12,.12,.09);
  printMat.backFaceCulling=false;
  const print = B.MeshBuilder.CreateCylinder("Printed wrap artwork",{
    height:.552,diameter:.839,tessellation:128,arc:1,sideOrientation:B.Mesh.DOUBLESIDE
  },scene);
  print.position.y=-.39; print.material=printMat; parent(print);
  ring("Label upper green pinstripe",-.105,.419,.008,ink);
  ring("Label lower green pinstripe",-.675,.419,.008,ink);

  // Fine carbonation bubbles, positioned inside the glass wall.
  const bubblePositions = [
    [-.17,-.76,.12],[-.08,-.62,-.21],[.18,-.5,.08],[.06,-.31,.28],
    [-.22,-.22,-.12],[.2,-.04,-.15],[-.1,.12,.25],[.12,.25,.11],
    [-.19,.31,-.06],[.04,.42,-.12],[.25,-.72,-.02],[-.28,-.55,.03],
    [.02,-.84,-.18],[-.13,-.03,-.3],[.29,-.34,.02],[.17,.18,-.19]
  ];
  bubblePositions.forEach((p,i)=>{
    const b=B.MeshBuilder.CreateSphere("Carbonation bubble "+(i+1),{diameter:i%4===0?.025:.016,segments:10},scene);
    b.position.set(p[0],p[1],p[2]); b.material=bubbleMat; parent(b);
  });

  root.metadata = {
    asset:"solo-tarrhun-glass-soda-500ml",
    dimensions:{height:TARRHUN_BOTTLE_SPEC.overallHeight,capacityMl:500,maxDiameter:.836},
    components:[...TARRHUN_BOTTLE_SPEC.components],
    authoredGeometry:true,
    construction:"Lathed hollow glass shell, separate liquid fill, crimped crown closure and wrapped printed label."
  };
  return {root,materials,components:[...TARRHUN_BOTTLE_SPEC.components]};
}
