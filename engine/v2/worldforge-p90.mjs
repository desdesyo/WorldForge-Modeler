// SOLO WorldForge P90 — non-functional exterior game prop.
// Authored hard-surface silhouette for visual use only. No working internals or manufacturing detail.
export const P90_MODEL_ID = "solo-p90-exterior-r1";
export const P90_COMPONENTS = Object.freeze([
  "continuous bullpup polymer outer shell",
  "rear shoulder stock shell",
  "forward grip and hand-stop silhouette",
  "open ergonomic hand aperture silhouette",
  "top-mounted translucent magazine cover",
  "integrated carry-handle arch",
  "upper accessory rail",
  "front and rear sight silhouettes",
  "side inset panels",
  "molded grip ribs",
  "sling loop accents",
  "surface seam and fastener accents"
]);

export function auditP90Manifest() {
  return {
    id: P90_MODEL_ID,
    visualOnly: true,
    reference: "https://fnamerica.com/products/rifles/fn-p90/",
    referenceScope: "external silhouette and visible styling only",
    components: [...P90_COMPONENTS],
    materials: ["matte dark polymer", "graphite polymer", "smoked translucent cover", "dark anodized metal", "rubber"],
    limitations: ["non-functional exterior game prop", "hidden surfaces are authored estimates", "not a mechanical or manufacturing model"],
    pipeline: { referenceIntake: "source-url-only", highPolyBlockout: "candidate-not-approved", highPolyDetail: "authored-first-pass", lowPoly: "not-yet-authored", uv: "uv0-present-unvalidated", bake: "not-yet-baked", pbrTexturing: "material-pass-present-not-final", renderExport: "pending-qa" }
  };
}

export function createP90Model(B, scene, options = {}) {
  if (!B?.Mesh || !B?.MeshBuilder || !B?.TransformNode || !B?.VertexData || !B?.PBRMaterial || !scene) {
    throw new TypeError("Babylon.js scene is required.");
  }

  const root = new B.TransformNode("SOLO P90 exterior visual prop r1", scene);
  const meshes = [];
  const materials = {};
  const mat = (name, color, metallic, roughness) => {
    const m = new B.PBRMaterial("P90 | " + name, scene);
    m.albedoColor = B.Color3.FromHexString(color);
    m.metallic = metallic;
    m.roughness = roughness;
    m.environmentIntensity = .85;
    materials[name] = m;
    return m;
  };
  mat("polymer", "#20272a", .02, .86);
  mat("polymerEdge", "#30393d", .04, .76);
  mat("rubber", "#0b1012", 0, .95);
  mat("metal", "#343d42", .72, .42);
  mat("sight", "#11191d", .24, .58);
  mat("magazine", "#303a3c", .18, .48);

  const grain = new B.DynamicTexture("P90 polymer micrograin", { width: 256, height: 256 }, scene, false);
  const ctx = grain.getContext();
  ctx.fillStyle = "#20272a";
  ctx.fillRect(0, 0, 256, 256);
  let seed = 90731;
  for (let i = 0; i < 2200; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 255, y = (seed >>> 8) & 255;
    ctx.fillStyle = (seed & 1) ? "rgba(0,0,0,.18)" : "rgba(150,160,160,.08)";
    ctx.fillRect(x, y, 1 + (seed % 2), 1);
  }
  grain.update();
  grain.wrapU = grain.wrapV = B.Texture.WRAP_ADDRESSMODE;
  grain.uScale = 2.4;
  grain.vScale = 2.4;
  materials.polymer.albedoTexture = grain;
  materials.polymer.albedoColor = B.Color3.White();

  const attach = (mesh, name, role) => {
    mesh.name = name;
    mesh.parent = root;
    mesh.material = materials[role];
    mesh.isPickable = true;
    mesh.metadata = {
      worldForge: {
        modelId: P90_MODEL_ID,
        visualOnly: true,
        assemblyPart: true,
        component: name,
        materialRole: role,
        authoring: "custom swept exterior mesh"
      }
    };
    meshes.push(mesh);
    return mesh;
  };

  // Elliptical station sweep: authored continuous surfaces rather than final primitive placeholders.
  const sweep = (name, stations, role, sides = 32, bevelProfile = 1) => {
    if (!Array.isArray(stations) || stations.length < 2) throw new TypeError("Sweep needs at least two stations.");
    const positions = [], indices = [], uvs = [];
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      for (let j = 0; j < sides; j++) {
        const a = j / sides * Math.PI * 2;
        const c = Math.cos(a), z = Math.sin(a);
        const round = Math.pow(Math.abs(c), 2 / bevelProfile) * Math.sign(c);
        const depth = Math.pow(Math.abs(z), 2 / bevelProfile) * Math.sign(z);
        positions.push(s.x, s.y + round * s.ry, s.z + depth * s.rz);
        uvs.push(i / (stations.length - 1), j / sides);
      }
    }
    for (let i = 0; i < stations.length - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const a = i * sides + j, b = i * sides + (j + 1) % sides;
        const c = (i + 1) * sides + j, d = (i + 1) * sides + (j + 1) % sides;
        indices.push(a, c, b, b, c, d);
      }
    }
    const start = positions.length / 3;
    positions.push(stations[0].x, stations[0].y, stations[0].z);
    uvs.push(0, .5);
    const end = positions.length / 3, last = stations[stations.length - 1];
    positions.push(last.x, last.y, last.z);
    uvs.push(1, .5);
    const off = (stations.length - 1) * sides;
    for (let j = 0; j < sides; j++) {
      const n = (j + 1) % sides;
      indices.push(start, n, j, end, off + j, off + n);
    }
    const mesh = new B.Mesh(name, scene), vd = new B.VertexData();
    vd.positions = positions;
    vd.indices = indices;
    vd.uvs = uvs;
    vd.normals = [];
    B.VertexData.ComputeNormals(positions, indices, vd.normals);
    vd.applyToMesh(mesh, true);
    return attach(mesh, name, role);
  };

  const roundedPanel = (name, center, size, role, radius = .006, segments = 4) => {
    const mesh = B.MeshBuilder.CreateBox(name, {
      width: size[0], height: size[1], depth: size[2], subdivisions: Math.max(1, segments)
    }, scene, true);
    const data = mesh.getVerticesData(B.VertexBuffer.PositionKind);
    const half = size.map(v => v / 2);
    const core = half.map(v => Math.max(.0005, v - radius));
    for (let i = 0; i < data.length; i += 3) {
      const p = [data[i], data[i + 1], data[i + 2]];
      const q = p.map((v, j) => Math.max(-core[j], Math.min(core[j], v)));
      const d = p.map((v, j) => v - q[j]);
      const len = Math.hypot(...d);
      if (len > 1e-8) for (let j = 0; j < 3; j++) data[i + j] = q[j] + d[j] * radius / len;
    }
    mesh.updateVerticesData(B.VertexBuffer.PositionKind, data);
    const normals = [];
    B.VertexData.ComputeNormals(data, mesh.getIndices(), normals);
    mesh.updateVerticesData(B.VertexBuffer.NormalKind, normals);
    mesh.position.set(...center);
    return attach(mesh, name, role);
  };

  const tube = (name, points, radius, role, tessellation = 16) => {
    const mesh = B.MeshBuilder.CreateTube(name, {
      path: points.map(p => new B.Vector3(...p)),
      radius, tessellation, cap: B.Mesh.CAP_ALL
    }, scene);
    return attach(mesh, name, role);
  };

  // Main shell, upper body, and rear stock are distinct sculpted sweeps with a continuous silhouette.
  sweep("Main bullpup polymer shell", [
    { x: -.235, y: .055, z: 0, ry: .065, rz: .050 },
    { x: -.195, y: .064, z: 0, ry: .083, rz: .058 },
    { x: -.105, y: .070, z: 0, ry: .086, rz: .060 },
    { x: .020, y: .070, z: 0, ry: .082, rz: .058 },
    { x: .145, y: .066, z: 0, ry: .074, rz: .054 },
    { x: .222, y: .060, z: 0, ry: .058, rz: .046 }
  ], "polymer", 40, 1.35);

  // Lower shell segments leave a readable open hand aperture; no internal mechanisms are represented.
  sweep("Rear shoulder stock lower shell", [
    { x: -.222, y: -.012, z: 0, ry: .038, rz: .046 },
    { x: -.185, y: -.052, z: 0, ry: .036, rz: .048 },
    { x: -.105, y: -.070, z: 0, ry: .030, rz: .045 },
    { x: -.055, y: -.058, z: 0, ry: .024, rz: .040 }
  ], "polymerEdge", 28, 1.3);
  sweep("Forward grip shell", [
    { x: .085, y: -.012, z: 0, ry: .034, rz: .042 },
    { x: .103, y: -.055, z: 0, ry: .043, rz: .045 },
    { x: .126, y: -.105, z: 0, ry: .040, rz: .041 },
    { x: .153, y: -.129, z: 0, ry: .030, rz: .034 }
  ], "rubber", 28, 1.25);
  sweep("Forward hand-stop silhouette", [
    { x: .181, y: -.105, z: 0, ry: .024, rz: .040 },
    { x: .205, y: -.083, z: 0, ry: .032, rz: .044 },
    { x: .229, y: -.070, z: 0, ry: .026, rz: .038 }
  ], "polymerEdge", 24, 1.2);

  // Top-mounted magazine cover: closed visual shell, intentionally no cartridge or feed detail.
  sweep("Top magazine cover", [
    { x: -.176, y: .151, z: 0, ry: .014, rz: .044 },
    { x: -.132, y: .163, z: 0, ry: .020, rz: .046 },
    { x: .035, y: .163, z: 0, ry: .020, rz: .046 },
    { x: .155, y: .151, z: 0, ry: .014, rz: .041 }
  ], "magazine", 40, 1.6);

  // Integrated carry-handle arch and upper accessory rail.
  tube("Integrated carry-handle arch", [
    [-.112, .125, -.032], [-.112, .195, -.032], [-.080, .218, -.032],
    [.060, .218, -.032], [.098, .194, -.032], [.098, .125, -.032]
  ], .008, "metal", 20);
  roundedPanel("Upper accessory rail", [-.004, .190, 0], [.230, .012, .034], "metal", .004, 5);
  for (let i = 0; i < 11; i++) {
    roundedPanel("Rail groove " + (i + 1), [-.108 + i * .020, .198, 0], [.006, .003, .037], "sight", .001, 2);
  }
  roundedPanel("Rear sight silhouette", [-.145, .205, 0], [.024, .018, .025], "sight", .003, 3);
  roundedPanel("Front sight silhouette", [.143, .199, 0], [.018, .014, .024], "sight", .002, 3);

  // Side panels, molded seams, tactile ribs, and exterior-only fastener accents.
  for (const side of [-1, 1]) {
    roundedPanel("Side inset panel " + side, [-.020, .056, side * .059], [.185, .042, .004], "polymerEdge", .006, 4);
    for (let i = 0; i < 7; i++) {
      roundedPanel("Grip molded rib " + side + " " + i, [.119, -.052 + i * .010, side * .046], [.042, .0025, .002], "rubber", .001, 2);
    }
    for (const x of [-.17, -.085, .02, .12, .19]) {
      const mesh = B.MeshBuilder.CreateSphere("Exterior fastener " + side + " " + x, { diameter: .006, segments: 12 }, scene);
      mesh.position.set(x, .057, side * .062);
      attach(mesh, mesh.name, "metal");
    }
  }
  tube("Rear sling loop left", [[-.212, -.005, -.035], [-.232, -.027, -.035], [-.212, -.047, -.035]], .003, "metal", 12);
  tube("Rear sling loop right", [[-.212, -.005, .035], [-.232, -.027, .035], [-.212, -.047, .035]], .003, "metal", 12);

  root.position.set(options.x || 0, options.y || 0, options.z || 0);
  root.scaling.setAll(options.scale || 1);
  root.metadata = {
    worldForge: {
      modelId: P90_MODEL_ID,
      visualOnly: true,
      notFunctional: true,
      componentNames: [...P90_COMPONENTS],
      construction: "authored swept hard-surface exterior meshes and fitted surface details",
      reference: "https://fnamerica.com/products/rifles/fn-p90/",
      mfgPipeline: {
        referenceIntake: "source-url-only",
        highPolyBlockout: "candidate-not-approved",
        highPolyDetail: "authored-first-pass",
        lowPoly: "not-yet-authored",
        uv: "uv0-present-unvalidated",
        bake: "not-yet-baked",
        pbrTexturing: "material-pass-present-not-final",
        renderExport: "pending-qa"
      }
    }
  };
  root.computeWorldMatrix(true);
  return {
    root,
    meshes: [root, ...meshes],
    components: [...P90_COMPONENTS],
    metadata: {
      modelId: P90_MODEL_ID,
      visualOnly: true,
      notFunctional: true,
      triangleCount: meshes.reduce((n, mesh) => n + (mesh.getTotalIndices?.() / 3 || 0), 0),
      meshCount: meshes.length,
      uv0MeshCount: meshes.filter(mesh => !!mesh.getVerticesData?.(B.VertexBuffer.UVKind)).length,
      pipelineStatus: "IN_PROGRESS"
    }
  };
}
