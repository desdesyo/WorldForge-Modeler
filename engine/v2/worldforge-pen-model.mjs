// Authored, reference-informed ballpoint pen asset for SOLO GA.
// The pen is built from coherent lathed profiles and purpose-made clip geometry,
// not from a stack of generic primitive placeholders.
export const PEN_DETAIL_RING_TESSELLATION = 40;

export const PEN_MODEL_SPEC = Object.freeze({
  name: "SOLO GA · transparent blue retractable ballpoint pen",
  overallLength: 2.96,
  maxBodyDiameter: 0.19,
  radialSegments: 64,
  components: Object.freeze([
    "transparent molded barrel",
    "inner ink refill and blue ink core",
    "tapered metal nose cone",
    "micro ballpoint tip",
    "textured ergonomic grip",
    "precision trim rings",
    "integrated spring/actuator collar",
    "retractable top button",
    "formed pocket clip"
  ])
});

export function buildPenBarrelProfile() {
  return [
    { radius: .071, y: -.99 }, { radius: .078, y: -.94 },
    { radius: .086, y: -.82 }, { radius: .091, y: -.66 },
    { radius: .094, y: -.48 }, { radius: .095, y: -.20 },
    { radius: .095, y: .42 }, { radius: .094, y: .82 },
    { radius: .091, y: .98 }, { radius: .083, y: 1.055 },
    { radius: .067, y: 1.105 }, { radius: .061, y: 1.115 }
  ];
}

export function buildPenNoseProfile() {
  return [
    { radius: .025, y: -1.49 }, { radius: .032, y: -1.455 },
    { radius: .044, y: -1.39 }, { radius: .058, y: -1.29 },
    { radius: .072, y: -1.16 }, { radius: .081, y: -1.035 },
    { radius: .084, y: -.99 }
  ];
}

export function buildPenDetailRings() {
  const grip = [
    { radius: .074, y: -.99 }, { radius: .078, y: -.94 },
    { radius: .085, y: -.82 }, { radius: .089, y: -.68 },
    { radius: .086, y: -.61 }, { radius: .081, y: -.58 }
  ];
  const radiusAt = (profile, y) => {
    for (let i = 1; i < profile.length; i++) {
      const a = profile[i - 1], b = profile[i];
      if (y <= b.y) {
        const t = (y - a.y) / (b.y - a.y);
        return a.radius + (b.radius - a.radius) * t;
      }
    }
    return profile.at(-1).radius;
  };
  const specs = [];
  const add = (name, y, hostRadius, thickness, material) =>
    specs.push(Object.freeze({ name, y, hostRadius, radius: hostRadius + thickness / 2, thickness, material }));
  add("Nose collar seam", -.99, .084, .008, "chrome");
  for (let i = 0; i < 9; i++) {
    const y = -.91 + i * .034;
    add("Grip micro-rib " + (i + 1), y, radiusAt(grip, y), .003, "dark");
  }
  add("Lower barrel ferrule", -.585, radiusAt(buildPenBarrelProfile(), -.585), .008, "chrome");
  add("Upper barrel trim", 1.075, radiusAt(buildPenBarrelProfile(), 1.075), .008, "chrome");
  add("Actuator collar", 1.125, .057, .008, "metal");
  return specs;
}

export function createBallpointPen(B, scene, { scale = 1 } = {}) {
  if (!B?.MeshBuilder || !scene) throw new TypeError("Babylon.js and a scene are required.");
  if (!Number.isFinite(scale) || scale <= 0) throw new RangeError("Scale must be positive.");
  const root = new B.TransformNode("SOLO GA realistic ballpoint pen", scene);
  root.scaling.setAll(scale);
  const materials = {};
  const pbr = (name, color, metallic, roughness, alpha = 1) => {
    const m = new B.PBRMaterial(name, scene);
    m.albedoColor = B.Color3.FromHexString(color);
    m.metallic = metallic; m.roughness = roughness; m.alpha = alpha;
    if (alpha < 1) m.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND;
    materials[name] = m; return m;
  };
  const barrelMat = pbr("Barrel · translucent deep cobalt polymer", "#244d83", .12, .22, .58);
  barrelMat.backFaceCulling = false; barrelMat.separateCullingPass = true; barrelMat.needDepthPrePass = true;
  const innerMat = pbr("Refill tube · clear polymer", "#9bb6d2", .05, .18, .42);
  innerMat.backFaceCulling = false; innerMat.separateCullingPass = true; innerMat.needDepthPrePass = true;
  const inkMat = pbr("Blue ballpoint ink", "#063bce", .16, .2);
  const gripMat = pbr("Soft-touch navy elastomer", "#101d31", .02, .72);
  const metalMat = pbr("Brushed stainless steel", "#aeb9c5", .86, .27);
  const chromeMat = pbr("Polished steel details", "#dce6ef", .94, .13);
  const buttonMat = pbr("Actuator · satin cobalt", "#163d72", .42, .25);
  const clipMat = pbr("Spring steel pocket clip", "#9aa9b9", .82, .24);
  const darkMat = pbr("Grip inset grooves", "#07101d", .02, .82);
  const parent = mesh => { mesh.parent = root; mesh.isPickable = true; return mesh; };
  const lathe = (name, profile, material, tessellation = 64) => {
    const mesh = B.MeshBuilder.CreateLathe(name, {
      shape: profile.map(p => new B.Vector3(p.radius, p.y, 0)),
      tessellation, sideOrientation: B.Mesh.DOUBLESIDE, cap: B.Mesh.CAP_ALL
    }, scene);
    mesh.material = material; return parent(mesh);
  };
  const ring = (name, y, radius, tube, material) => {
    const m = B.MeshBuilder.CreateTorus(name, { diameter: radius * 2, thickness: tube, tessellation: PEN_DETAIL_RING_TESSELLATION }, scene);
    m.position.y = y; m.material = material; return parent(m);
  };

  // The barrel is a continuous turned profile with a restrained shoulder and tapered ends.
  const barrel = lathe("One-piece translucent pen barrel", buildPenBarrelProfile(), barrelMat);
  barrel.metadata = { component: "barrel", material: "translucent cobalt polymer" };

  // The inner refill is visible through the translucent casing.
  lathe("Clear refill sleeve", [
    { radius: .029, y: -.64 }, { radius: .031, y: -.60 },
    { radius: .031, y: .91 }, { radius: .028, y: .96 }
  ], innerMat, 40);
  lathe("Continuous blue ink reservoir", [
    { radius: .018, y: -.54 }, { radius: .019, y: -.48 },
    { radius: .019, y: .79 }, { radius: .018, y: .84 }
  ], inkMat, 32);

  // Nose, collet and actual fine writing point.
  lathe("Turned stainless nose cone", buildPenNoseProfile(), metalMat);
  const ringMaterials = { chrome: chromeMat, dark: darkMat, metal: metalMat };
  const detailRings = buildPenDetailRings();
  for (const detail of detailRings) ring(detail.name, detail.y, detail.radius, detail.thickness, ringMaterials[detail.material]);
  const ball = B.MeshBuilder.CreateSphere("Tungsten carbide writing ball", { diameter: .035, segments: 24 }, scene);
  ball.position.y = -1.49; ball.material = chromeMat; parent(ball);
  const nib = B.MeshBuilder.CreateCylinder("Ballpoint socket", { height: .07, diameterTop: .034, diameterBottom: .025, tessellation: 32 }, scene);
  nib.position.y = -1.455; nib.material = metalMat; parent(nib);

  // Molded grip with shallow circumferential relief; grooves remain separate and legible.
  lathe("Ergonomic tapered grip", [
    { radius: .074, y: -.99 }, { radius: .078, y: -.94 },
    { radius: .085, y: -.82 }, { radius: .089, y: -.68 },
    { radius: .086, y: -.61 }, { radius: .081, y: -.58 }
  ], gripMat);


  // Top actuator and a recessed button seam.
  lathe("Retractable click actuator", [
    { radius: .054, y: 1.12 }, { radius: .061, y: 1.15 },
    { radius: .061, y: 1.25 }, { radius: .055, y: 1.29 },
    { radius: .048, y: 1.31 }
  ], buttonMat, 48);
  lathe("Top button cap", [
    { radius: .043, y: 1.29 }, { radius: .05, y: 1.32 },
    { radius: .05, y: 1.365 }, { radius: .043, y: 1.39 },
    { radius: .012, y: 1.397 }
  ], metalMat, 48);

  // Formed flat pocket clip: a tapered ribbon that follows the barrel curvature.
  const clipYs = [1.22, 1.12, .98, .78, .57, .43, .37];
  const clipWidths = [.018, .027, .031, .031, .027, .018, .006];
  const left = [], right = [];
  for (let i = 0; i < clipYs.length; i++) {
    const y = clipYs[i], w = clipWidths[i];
    const z = .087 + (1.22 - y) * .014;
    left.push(new B.Vector3(-w, y, z));
    right.push(new B.Vector3(w, y, z));
  }
  const clip = B.MeshBuilder.CreateRibbon("Stamped spring-steel pocket clip", {
    pathArray: [left, right], sideOrientation: B.Mesh.DOUBLESIDE, closeArray: false
  }, scene);
  clip.material = clipMat; parent(clip);
  const clipFoot = B.MeshBuilder.CreateSphere("Clip retaining foot", { diameter: .055, segments: 16 }, scene);
  clipFoot.position.set(0, .39, .104); clipFoot.scaling.set(.9, .55, .45); clipFoot.material = clipMat; parent(clipFoot);

  // Fine molded witness marks and a small branded inset on the barrel.
  const markMat = pbr("Laser-etched pale markings", "#b8c9dc", .24, .48);
  const mark = B.MeshBuilder.CreatePlane("Barrel marking plate", { width: .105, height: .19 }, scene);
  mark.position.set(.0, .12, .095); mark.rotation.y = 0; mark.material = markMat; parent(mark);
  const markTexture = new B.DynamicTexture("Micro printed pen marking", { width: 256, height: 128 }, scene, true);
  markTexture.hasAlpha = true;
  const ctx = markTexture.getContext();
  ctx.clearRect(0, 0, 256, 128); ctx.fillStyle = "#d6e5f4";
  ctx.font = "bold 30px Arial"; ctx.textAlign = "center"; ctx.fillText("SOLO", 128, 48);
  ctx.font = "22px Arial"; ctx.fillText("0.7 mm", 128, 86); markTexture.update();
  markMat.emissiveColor = new B.Color3(.035, .045, .06);
  markMat.albedoTexture = markTexture;

  root.metadata = {
    asset: "solo-ga-ballpoint-pen",
    dimensions: { length: PEN_MODEL_SPEC.overallLength, maxDiameter: PEN_MODEL_SPEC.maxBodyDiameter },
    components: [...PEN_MODEL_SPEC.components],
    authoredGeometry: true,
    hiddenSurfaces: "Parametrically authored; not photo-reconstructed."
  };
  return { root, materials, components: [...PEN_MODEL_SPEC.components] };
}
