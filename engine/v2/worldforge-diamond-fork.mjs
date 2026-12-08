// Authored faceted crystal dining fork for SOLO WorldForge.
// Geometry is built from indexed, tapered facet profiles; no primitive cylinders or cubes.
export const DIAMOND_FORK_SPEC = Object.freeze({
  name: "SOLO · colourless faceted diamond dining fork",
  overallLength: 3.0,
  tineCount: 4,
  tineLength: .70,
  tipSweep: .071,
  material: "transparent colourless diamond-like crystal",
  construction: "authored faceted loft geometry"
});

function loft(B, scene, name, profile, sides, material, {facetTint = 0.1} = {}) {
  const positions = [], indices = [], colors = [], uvs = [];
  for (let r = 0; r < profile.length; r++) {
    const p = profile[r];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + Math.PI / sides;
      const bevel = s % 2 === 0 ? 1 : 0.86;
      positions.push(
        p.x + Math.cos(a) * p.rx * bevel,
        p.y,
        (p.z || 0) + Math.sin(a) * p.rz * bevel
      );
      const tint = Math.max(.25, 1 - ((s % 4) * facetTint));
      colors.push(tint, tint, Math.min(1, tint + .025), .96);
      uvs.push(s / sides, r / (profile.length - 1));
    }
  }
  for (let r = 0; r < profile.length - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * sides + s, b = r * sides + (s + 1) % sides;
      const c = (r + 1) * sides + (s + 1) % sides, d = (r + 1) * sides + s;
      indices.push(a, b, d, b, c, d);
    }
  }
  const first = positions.length / 3;
  positions.push(profile[0].x, profile[0].y, profile[0].z || 0);
  colors.push(1, 1, 1, .96); uvs.push(.5, 0);
  const last = positions.length / 3;
  const end = profile[profile.length - 1];
  positions.push(end.x, end.y, end.z || 0);
  colors.push(1, 1, 1, .96); uvs.push(.5, 1);
  for (let s = 0; s < sides; s++) {
    indices.push(first, (s + 1) % sides, s);
    const a = (profile.length - 1) * sides + s;
    const b = (profile.length - 1) * sides + (s + 1) % sides;
    indices.push(last, a, b);
  }
  const mesh = new B.Mesh(name, scene);
  const vd = new B.VertexData();
  vd.positions = positions; vd.indices = indices; vd.colors = colors; vd.uvs = uvs;
  B.VertexData.ComputeNormals(positions, indices, vd.normals = []);
  vd.applyToMesh(mesh, true);
  mesh.material = material;
  mesh.useVertexColors = true;
  mesh.hasVertexAlpha = true;
  mesh.isPickable = true;
  mesh.convertToFlatShadedMesh();
  return mesh;
}

function crystalMaterial(B, scene, name, tint, alpha = .34) {
  const m = new B.PBRMaterial(name, scene);
  m.albedoColor = B.Color3.FromHexString(tint);
  m.metallic = .025;
  m.roughness = .045;
  m.environmentIntensity = 1.25;
  m.emissiveColor = new B.Color3(.004, .009, .014);
  m.useVertexColors = true;
  m.useVertexAlpha = true;
  m.alpha = alpha;
  m.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND;
  m.backFaceCulling = false;
  m.separateCullingPass = true;
  m.needDepthPrePass = true;
  m.subSurface.isRefractionEnabled = true;
  m.subSurface.indexOfRefraction = 2.4;
  m.subSurface.refractionIntensity = .12;
  m.subSurface.tintColor = new B.Color3(.92, .97, 1);
  return m;
}

export function buildDiamondForkTineProfiles() {
  const centers = [-.126, -.042, .042, .126];
  return centers.map((baseX, i) => ({
    index: i,
    name: "Diamond tine " + (i + 1),
    profile: [
      {x:baseX,y:.48,z:0,rx:.033,rz:.036},
      {x:baseX*.995,y:.55,z:-.004,rx:.032,rz:.034},
      {x:baseX*.97,y:.70,z:-.018,rx:.029,rz:.031},
      {x:baseX*.93,y:.87,z:-.037,rx:.027,rz:.029},
      {x:baseX*.88,y:1.02,z:-.053,rx:.024,rz:.026},
      {x:baseX*.85,y:1.10,z:-.063,rx:.018,rz:.021},
      {x:baseX*.84,y:1.165,z:-.069,rx:.009,rz:.013},
      {x:baseX*.84,y:1.18,z:-.071,rx:.002,rz:.004}
    ]
  }));
}

export function createDiamondForkMeshes(B, scene, {scale = 1} = {}) {
  if (!B?.Mesh || !B?.VertexData || !scene) throw new TypeError("Babylon.js and a scene are required.");
  if (!Number.isFinite(scale) || scale <= 0) throw new RangeError("Scale must be positive.");
  const root = new B.TransformNode("SOLO colourless faceted diamond fork", scene);
  root.scaling.setAll(scale);
  const crystal = crystalMaterial(B, scene, "Diamond · clear optical crystal", "#dff3ff", .5);
  const bright = crystalMaterial(B, scene, "Diamond · polished facet highlights", "#ffffff", .66);
  const deep = crystalMaterial(B, scene, "Diamond · cool internal reflections", "#b8dcf5", .38);
  const meshes = [];
  const add = (mesh, component) => {
    mesh.parent = root;
    mesh.metadata = {component, material: "colourless faceted diamond-like crystal"};
    meshes.push(mesh);
    return mesh;
  };

  // Long, gently tapered handle with a faceted grip and a subtle flared pommel.
  add(loft(B, scene, "Faceted diamond handle", [
    {x:0,y:-1.64,rx:.092,rz:.074},
    {x:.004,y:-1.59,rx:.112,rz:.081},
    {x:.012,y:-1.48,rx:.108,rz:.078},
    {x:.017,y:-1.30,rx:.094,rz:.069},
    {x:.014,y:-.88,rx:.076,rz:.060},
    {x:.006,y:-.42,rx:.067,rz:.054},
    {x:-.004,y:-.08,rx:.070,rz:.055},
    {x:-.008,y:.16,rx:.082,rz:.061},
    {x:-.006,y:.29,rx:.105,rz:.066},
    {x:0,y:.37,rx:.112,rz:.064}
  ], 8, crystal, {facetTint:.25}), "handle");

  // A real widening head/shoulder joins the four independent tines.
  add(loft(B, scene, "Fork head · faceted shoulder", [
    {x:0,y:.22,rx:.075,rz:.048},
    {x:0,y:.29,rx:.112,rz:.054},
    {x:0,y:.38,rx:.158,rz:.056},
    {x:0,y:.48,rx:.177,rz:.052},
    {x:0,y:.56,rx:.170,rz:.046},
    {x:0,y:.61,rx:.158,rz:.040}
  ], 8, bright, {facetTint:.25}), "head and neck");

  // Four shorter, gently swept tines. The slight down-curve and inward taper
  // follow the user's feedback that the first version looked too long and ruler-straight.
  for (const tineSpec of buildDiamondForkTineProfiles()) {
    const i = tineSpec.index;
    const tine = loft(B, scene, tineSpec.name, tineSpec.profile, 8,
      i % 2 ? crystal : bright, {facetTint:.25});
    add(tine, "tine " + (i + 1));
  }

  // Fine bevelled facet bands at the neck and pommel are geometry, not painted rings.
  add(loft(B, scene, "Neck transition facet", [
    {x:0,y:.17,rx:.078,rz:.057},
    {x:0,y:.205,rx:.089,rz:.061},
    {x:0,y:.245,rx:.102,rz:.064}
  ], 8, deep, {facetTint:.25}), "neck facet");
  root.metadata = {
    asset: "solo-diamond-fork",
    dimensions: {length: DIAMOND_FORK_SPEC.overallLength, tineCount: 4, tineSpacing: .084, tineLength: DIAMOND_FORK_SPEC.tineLength, tipSweep: DIAMOND_FORK_SPEC.tipSweep},
    components: ["faceted handle", "neck transition", "fork head", "four independent tapered tines"],
    authoredGeometry: true,
    reconstruction: "Parametrically authored faceted crystal; not photogrammetry."
  };
  return {root, meshes, materials:{crystal,bright,deep}, components:root.metadata.components};
}
