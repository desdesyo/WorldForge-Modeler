// SOLO WorldForge — AK-74 exterior visual game prop, authored offline.
// Visual-only silhouette for inspection and game presentation; no working internals.
export const AK74_MODEL_ID = "solo-ak74-exterior-r2";
export const AK74_ENVELOPE_MM = Object.freeze({ length: 940, height: 342, width: 82 });
export const AK74_COMPONENTS = Object.freeze([
  "rounded stamped receiver", "upper receiver cover", "ejection-port silhouette",
  "fixed wooden stock", "wooden lower handguard", "wooden upper handguard",
  "gas-tube cover", "front sight block and hood", "rear sight assembly",
  "barrel exterior", "muzzle brake exterior", "pistol grip", "curved magazine shell",
  "trigger guard silhouette", "receiver pins and seams", "external fasteners"
]);

export function auditAK74Manifest() {
  return {
    id: AK74_MODEL_ID, visualOnly: true, dimensions: AK74_ENVELOPE_MM,
    components: AK74_COMPONENTS,
    limitations: ["visual game prop only", "hidden surfaces are authored estimates", "not a functional or manufacturing model"]
  };
}

export function createAK74Model(B, scene) {
  if (!B?.MeshBuilder || !scene) throw new TypeError("Babylon.js scene is required.");
  const root = new B.TransformNode("SOLO AK-74 exterior visual prop r2", scene);
  const meshes = [], materials = {};

  const material = (name, color, metallic, roughness, coat = 0) => {
    const m = new B.PBRMaterial("AK-74 " + name, scene);
    m.albedoColor = B.Color3.FromHexString(color);
    m.alpha = 1;
    m.transparencyMode = B.PBRMaterial.PBRMATERIAL_OPAQUE;
    m.useAlphaFromAlbedoTexture = false;
    m.metallic = metallic; m.roughness = roughness;
    m.environmentIntensity = 0.85;
    m.clearCoat.isEnabled = coat > 0;
    m.clearCoat.intensity = coat;
    m.clearCoat.roughness = 0.42;
    materials[name] = m;
    return m;
  };
  material("steel", "#343b3c", .72, .38, .12);
  material("steelEdge", "#59605e", .78, .31);
  material("darkSteel", "#171d1e", .72, .48);
  material("wood", "#80552f", .02, .62, .08);
  material("woodDark", "#52371f", .02, .68);
  material("polymer", "#252b2a", .03, .76);
  material("rubber", "#101414", 0, .91);
  material("recess", "#080c0d", 0, .94);
  material("marking", "#a9a99a", .18, .58);

  // Fine local wood grain; generated in-browser, with no external textures.
  const woodTexture = new B.DynamicTexture("AK-74 wood grain", { width: 512, height: 128 }, scene, false);
  const ctx = woodTexture.getContext();
  ctx.fillStyle = "#80552f"; ctx.fillRect(0, 0, 512, 128);
  let seed = 74123;
  for (let i = 0; i < 1300; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = (seed >>> 16) % 512, y = (seed >>> 8) % 128;
    ctx.strokeStyle = (seed & 1) ? "rgba(35,19,8,.20)" : "rgba(225,174,105,.15)";
    ctx.lineWidth = .45 + (seed % 4) * .22;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 22, y - 3, x + 54, y + 4, x + 112, y + (seed % 7) - 3);
    ctx.stroke();
  }
  woodTexture.update();
  woodTexture.wrapU = woodTexture.wrapV = B.Texture.WRAP_ADDRESSMODE;
  woodTexture.uScale = 2.2; woodTexture.vScale = 1;
  materials.wood.albedoTexture = woodTexture;
  materials.wood.albedoColor = B.Color3.White();

  const attach = (mesh, name, key) => {
    mesh.name = name; mesh.material = materials[key]; mesh.parent = root;
    mesh.isPickable = false;
    mesh.metadata = { worldForge: { modelId: AK74_MODEL_ID, visualOnly: true, component: name } };
    meshes.push(mesh);
    return mesh;
  };

  // Rounded solid forms replace the previous thin, flat extruded silhouettes.
  const roundedBox = (name, pos, size, key, radius = .008, rotation = [0, 0, 0]) => {
    const mesh = B.MeshBuilder.CreateBox(name, {
      width: size[0], height: size[1], depth: size[2], subdivisions: 5
    }, scene, true);
    const data = mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const half = size.map(v => v / 2), core = half.map(v => Math.max(.001, v - radius));
    for (let i = 0; i < data.length; i += 3) {
      const p = [data[i], data[i + 1], data[i + 2]];
      const q = p.map((v, j) => Math.max(-core[j], Math.min(core[j], v)));
      const d = p.map((v, j) => v - q[j]), len = Math.hypot(...d);
      if (len > 1e-8) for (let j = 0; j < 3; j++) data[i + j] = q[j] + d[j] * radius / len;
    }
    mesh.updateVerticesData(B.VertexBuffer.PositionKind, data);
    const normals = [];
    B.VertexData.ComputeNormals(data, mesh.getIndices(), normals);
    mesh.updateVerticesData(B.VertexBuffer.NormalKind, normals);
    mesh.position.set(...pos); mesh.rotation.set(...rotation);
    return attach(mesh, name, key);
  };

  const cylinder = (name, pos, radius, length, key, axis = "x", segments = 32) => {
    const mesh = B.MeshBuilder.CreateCylinder(name, {
      diameter: radius * 2, height: length, tessellation: segments, subdivisions: 2
    }, scene);
    mesh.position.set(...pos);
    if (axis === "x") mesh.rotation.z = Math.PI / 2;
    else if (axis === "z") mesh.rotation.x = Math.PI / 2;
    return attach(mesh, name, key);
  };

  const tube = (name, points, radius, key, segments = 12) => {
    const mesh = B.MeshBuilder.CreateTube(name, {
      path: points.map(p => new B.Vector3(...p)), radius, tessellation: segments,
      cap: B.Mesh.CAP_ALL
    }, scene);
    return attach(mesh, name, key);
  };

  // Smooth, tapered solid following a gentle curve in the side silhouette.
  // It is a closed exterior shell, not a cutaway or functional assembly.
  const sweptOval = (name, stations, key, sides = 16) => {
    const positions = [], indices = [], uvs = [];
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i], prev = stations[Math.max(0, i - 1)], next = stations[Math.min(stations.length - 1, i + 1)];
      const dx = next[0] - prev[0], dy = next[1] - prev[1], len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      for (let j = 0; j < sides; j++) {
        const a = j / sides * Math.PI * 2, c = Math.cos(a), z = Math.sin(a);
        positions.push(s[0] + nx * s[3] * c, s[1] + ny * s[3] * c, s[2] + s[4] * z);
        uvs.push(i / (stations.length - 1), j / sides);
      }
    }
    for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      const c = (i + 1) * sides + j, d = (i + 1) * sides + (j + 1) % sides;
      indices.push(a, b, c, b, d, c);
    }
    // Close both ends so the swept stock/grip/magazine are watertight shells.
    const startCenter = positions.length / 3;
    positions.push(stations[0][0], stations[0][1], stations[0][2]); uvs.push(0, .5);
    const endCenter = positions.length / 3;
    const last = stations[stations.length - 1];
    positions.push(last[0], last[1], last[2]); uvs.push(1, .5);
    const endOffset = (stations.length - 1) * sides;
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      indices.push(startCenter, next, j);
      indices.push(endCenter, endOffset + j, endOffset + next);
    }
    const mesh = new B.Mesh(name, scene), vd = new B.VertexData();
    vd.positions = positions; vd.indices = indices; vd.uvs = uvs; vd.normals = [];
    B.VertexData.ComputeNormals(positions, indices, vd.normals);
    vd.applyToMesh(mesh, true);
    return attach(mesh, name, key);
  };

  // Main receiver has real depth, softened corners and a stepped upper cover.
  roundedBox("receiver lower shell", [-.005, .153, 0], [.345, .126, .072], "steel", .018);
  roundedBox("receiver upper cover", [-.006, .222, 0], [.310, .040, .070], "darkSteel", .014);
  roundedBox("receiver rear cap", [.165, .177, 0], [.040, .084, .075], "steelEdge", .010);
  roundedBox("ejection port recess", [.035, .174, .0368], [.102, .027, .002], "recess", .002);
  roundedBox("ejection port cover", [.035, .193, .038], [.095, .006, .0025], "steelEdge", .0015);
  roundedBox("receiver lower seam", [-.012, .103, 0], [.278, .006, .073], "darkSteel", .002);

  // External controls are restrained visual cues, not movable or working parts.
  for (const z of [-.037, .037]) {
    for (const x of [-.126, -.075, .078, .132]) cylinder("receiver pin " + x + " " + z, [x, .148, z], .0052, .003, "steelEdge", "z", 20);
    cylinder("selector pivot " + z, [.083, .128, z], .010, .003, "steelEdge", "z", 24);
    roundedBox("selector silhouette " + z, [.055, .137, z], [.043, .007, .003], "darkSteel", .002, [0, 0, -.22]);
    roundedBox("receiver side rail " + z, [-.010, .207, z], [.185, .003, .002], "steelEdge", .001);
  }

  // Barrel and gas assembly: long, continuous proportions with separate collars.
  cylinder("barrel exterior", [-.300, .171, 0], .0105, .292, "steel", "x", 32);
  cylinder("barrel shoulder", [-.164, .171, 0], .018, .026, "darkSteel");
  cylinder("gas tube exterior", [-.220, .232, 0], .014, .205, "darkSteel");
  cylinder("gas tube collar", [-.118, .232, 0], .018, .014, "steelEdge");

  // Two rounded wooden handguard masses with visible volume, taper and ferrules.
  roundedBox("lower wooden handguard", [-.278, .174, 0], [.242, .079, .078], "wood", .021, [0, 0, -.012]);
  roundedBox("upper wooden handguard", [-.278, .226, 0], [.226, .035, .068], "woodDark", .012, [0, 0, -.012]);
  roundedBox("handguard rear ferrule", [-.157, .177, 0], [.016, .084, .082], "steelEdge", .004);
  roundedBox("handguard front ferrule", [-.398, .177, 0], [.014, .082, .080], "steelEdge", .004);
  for (const z of [-.040, .040]) for (let i = 0; i < 6; i++) {
    roundedBox("handguard cooling groove " + z + " " + i,
      [-.370 + i * .033, .176, z], [.003, .033, .002], "woodDark", .001);
  }

  // Front and rear sight silhouettes; the hood remains open and readable.
  roundedBox("front sight block", [-.430, .180, 0], [.030, .066, .044], "steel", .008);
  roundedBox("front sight base", [-.430, .216, 0], [.046, .010, .054], "darkSteel", .003);
  tube("front sight protective hood", [
    [-.452, .215, -.030], [-.452, .254, -.030], [-.452, .265, 0],
    [-.452, .254, .030], [-.452, .215, .030]
  ], .0042, "steelEdge", 12);
  cylinder("front sight post", [-.452, .244, 0], .0032, .030, "steelEdge", "y", 16);
  roundedBox("rear sight block", [.119, .244, 0], [.055, .043, .058], "darkSteel", .008);
  roundedBox("rear sight leaf", [.119, .269, 0], [.050, .008, .045], "steelEdge", .003);
  roundedBox("rear sight notch", [.119, .274, 0], [.012, .003, .020], "recess", .001);

  // Slotted muzzle-brake exterior, deliberately modeled as a simple game silhouette.
  cylinder("muzzle brake body", [-.482, .171, 0], .017, .058, "darkSteel", "x", 32);
  cylinder("muzzle brake collar", [-.449, .171, 0], .019, .010, "steelEdge", "x", 32);
  for (const z of [-.012, .012]) roundedBox("muzzle brake side port " + z,
    [-.482, .171, z], [.030, .008, .003], "recess", .001);

  // Distinct fixed wooden buttstock: broad shoulder end, narrowed receiver neck and tapered cheek line.
  sweptOval("fixed wooden stock", [
    [.145, .126, 0, .036, .036], [.205, .132, 0, .048, .039],
    [.285, .111, 0, .054, .041], [.365, .087, 0, .051, .041],
    [.432, .075, 0, .043, .041], [.462, .073, 0, .034, .040]
  ], "wood", 24);
  roundedBox("stock cheek ridge", [.285, .159, 0], [.180, .014, .070], "woodDark", .006, [0, 0, -.20]);
  roundedBox("stock buttplate", [.466, .069, 0], [.018, .104, .084], "rubber", .006, [0, 0, -.10]);
  for (let i = 0; i < 7; i++) roundedBox("buttplate traction rib " + i,
    [.476, .024 + i * .014, 0], [.0025, .0025, .064], "darkSteel", .0008);
  roundedBox("stock sling mount", [.190, .087, .043], [.026, .018, .006], "steelEdge", .004, [0, 0, -.22]);

  // Grip is a compact curved volume; trigger guard is only an exterior outline.
  sweptOval("pistol grip", [
    [.045, .120, 0, .026, .024], [.070, .082, 0, .025, .023],
    [.101, .035, 0, .023, .022], [.126, -.006, 0, .020, .021]
  ], "polymer", 18);
  tube("trigger guard exterior", [
    [-.072, .111, -.030], [-.064, .068, -.030], [-.025, .055, -.030],
    [.010, .064, -.030], [.018, .092, -.030], [.018, .111, -.030]
  ], .0045, "steelEdge", 12);

  // One continuous curved steel magazine shell, tapered toward the floorplate.
  sweptOval("curved magazine shell", [
    [-.122, .112, 0, .030, .030], [-.135, .073, 0, .031, .030],
    [-.154, .026, 0, .030, .029], [-.177, -.023, 0, .028, .028],
    [-.198, -.064, 0, .025, .027]
  ], "darkSteel", 24);
  roundedBox("magazine upper collar", [-.119, .112, 0], [.064, .016, .060], "steelEdge", .005);
  roundedBox("magazine floorplate", [-.198, -.064, 0], [.050, .010, .052], "steel", .004);

  // Subtle seams and fasteners add material scale without cluttering the silhouette.
  for (const x of [-.096, -.052, .008, .076]) for (const z of [-.037, .037]) {
    cylinder("external fastener " + x + " " + z, [x, .151, z], .0028, .002, "marking", "z", 16);
  }
  roundedBox("receiver maker plate", [-.022, .237, .0368], [.052, .006, .0015], "darkSteel", .001);
  for (let i = 0; i < 4; i++) roundedBox("maker plate mark " + i,
    [-.040 + i * .011, .238, .038], [.003, .001, .0008], "marking", .0004);

  // Keep the authored prop inside its 940 mm length envelope.
  root.scaling.x = .95;
  root.metadata = {
    worldForge: {
      modelId: AK74_MODEL_ID, visualOnly: true, components: AK74_COMPONENTS,
      dimensionsMm: AK74_ENVELOPE_MM,
      construction: "offline authored rounded hard-surface and swept exterior meshes",
      qaRequired: true
    }
  };
  const bounds = meshes.reduce((b, mesh) => {
    mesh.computeWorldMatrix(true);
    const q = mesh.getBoundingInfo().boundingBox;
    return {
      minX: Math.min(b.minX, q.minimumWorld.x), maxX: Math.max(b.maxX, q.maximumWorld.x),
      minY: Math.min(b.minY, q.minimumWorld.y), maxY: Math.max(b.maxY, q.maximumWorld.y),
      minZ: Math.min(b.minZ, q.minimumWorld.z), maxZ: Math.max(b.maxZ, q.maximumWorld.z)
    };
  }, { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity });
  root.metadata.worldForge.bounds = bounds;
  return {
    root, meshes, components: [...AK74_COMPONENTS],
    metadata: {
      triangleCount: meshes.reduce((n, mesh) => n + (mesh.getTotalIndices?.() / 3 || 0), 0),
      visualOnly: true, bounds, modelId: AK74_MODEL_ID
    }
  };
}
