// Fresh authored classic TEC-9 game prop for the blue WorldForge Modeler.
// Visual-only exterior asset. No operating internals, functional mechanism,
// manufacturing dimensions, or copied geometry from previous TEC-9 revisions.
// Coordinates are normalized scene units: +X front, +Y up, ±Z sides.
export const TEC9_CLASSIC_ID = "tec9-classic-authored-20261229";
export const TEC9_CLASSIC_NAME = "TEC-9 · Classic authored game prop";
const round = v => Math.round(v * 1e6) / 1e6;
const materials = Object.freeze({
  steel: Object.freeze({ color: "#41484d", metallic: .78, roughness: .43 }),
  edge: Object.freeze({ color: "#697177", metallic: .84, roughness: .31 }),
  darkSteel: Object.freeze({ color: "#20272b", metallic: .72, roughness: .52 }),
  polymer: Object.freeze({ color: "#171d21", metallic: .035, roughness: .82 }),
  rubber: Object.freeze({ color: "#090e12", metallic: 0, roughness: .96 }),
  recess: Object.freeze({ color: "#05080a", metallic: .02, roughness: .98 }),
  warmPolymer: Object.freeze({ color: "#30251f", metallic: .02, roughness: .86 })
});
const emitted = [];
function signedVolume(P, I) {
  let volume = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    volume += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) +
      P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) +
      P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return volume;
}
function emit(name, positions, indices, material) {
  if (!materials[material]) throw new Error("Unknown material role: " + material);
  if (positions.length % 3 || indices.length % 3) throw new Error("Malformed mesh arrays: " + name);
  if (positions.some(v => !Number.isFinite(v))) throw new Error("Non-finite vertex: " + name);
  if (indices.some(i => !Number.isInteger(i) || i < 0 || i >= positions.length / 3)) throw new Error("Invalid index: " + name);
  const volume = signedVolume(positions, indices);
  if (!Number.isFinite(volume) || Math.abs(volume) < 1e-12) throw new Error("Degenerate closed shell: " + name);
  if (volume < 0) for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  emitted.push(Object.freeze({
    op: "GEOMETRY.CREATE_MESH", name,
    positions: Object.freeze(positions.map((value, index) => round(index % 3 === 0 ? (value - .0095) * .89 + .0095 : index % 3 === 1 ? (value - .0235) * .80 + .0235 : value))),
    indices: Object.freeze(indices.slice()),
    material: Object.freeze({ ...materials[material] })
  }));
}
const lerp = (a, b, t) => a + (b - a) * t;
const section = (x, y, ry, rz, exponent = 3.2, count = 40, z = 0) =>
  Array.from({ length: count }, (_, i) => {
    const t = i / count * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    return [x, y + ry * Math.sign(s) * Math.abs(s) ** (2 / exponent), z + rz * Math.sign(c) * Math.abs(c) ** (2 / exponent)];
  });
function skin(name, rings, material) {
  const count = rings[0].length, P = [], I = [];
  for (const ring of rings) for (const p of ring) P.push(...p);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < count; i++) {
    const a = r * count + i, b = r * count + (i + 1) % count, c = a + count, d = b + count;
    I.push(a, b, d, a, d, c);
  }
  for (const [r, reverse] of [[0, true], [rings.length - 1, false]]) {
    const center = [0, 1, 2].map(axis => rings[r].reduce((sum, p) => sum + p[axis], 0) / count);
    const ci = P.length / 3; P.push(...center);
    for (let i = 0; i < count; i++) {
      const a = r * count + i, b = r * count + (i + 1) % count;
      if (reverse) I.push(ci, b, a); else I.push(ci, a, b);
    }
  }
  emit(name, P, I, material);
}
function loft(name, stations, material, options = {}) {
  const count = options.count || 40, exponent = options.exponent || 3.2;
  const rings = [];
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1], steps = options.steps || 3;
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const sample = a.map((v, k) => lerp(v, b[k], t));
      rings.push(section(sample[0], sample[1], sample[2], sample[3], exponent, count, sample[4]));
    }
  }
  const last = stations.at(-1);
  rings.push(section(last[0], last[1], last[2], last[3], exponent, count, last[4]));
  skin(name, rings, material);
}
function sweep(name, stations, material, count = 24) {
  const rings = stations.map((s, i) => {
    const a = stations[Math.max(0, i - 1)], b = stations[Math.min(stations.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1;
    dx /= length; dy /= length;
    return Array.from({ length: count }, (_, j) => {
      const t = j / count * Math.PI * 2, c = Math.cos(t), q = Math.sin(t);
      return [s[0] - dy * s[3] * c, s[1] + dx * s[3] * c, s[2] + s[4] * q];
    });
  });
  skin(name, rings, material);
}
function extrudeProfile(name, points, halfDepth, material, centerZ = 0) {
  const P = [], I = [], n = points.length;
  for (const z of [centerZ - halfDepth, centerZ + halfDepth]) for (const [x, y] of points) P.push(x, y, z);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    I.push(i, j, n + j, i, n + j, n + i);
  }
  for (const [offset, reverse] of [[0, true], [n, false]]) {
    const center = points.reduce((p, q) => [p[0] + q[0] / n, p[1] + q[1] / n], [0, 0]);
    const ci = P.length / 3; P.push(center[0], center[1], centerZ + (offset ? halfDepth : -halfDepth));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (reverse) I.push(ci, offset + j, offset + i); else I.push(ci, offset + i, offset + j);
    }
  }
  emit(name, P, I, material);
}
function cylinderZ(name, x, y, z, radius, depth, material, count = 20) {
  const rings = [-depth / 2, depth / 2].map(dz =>
    Array.from({ length: count }, (_, i) => {
      const a = i / count * Math.PI * 2;
      return [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + dz];
    }));
  skin(name, rings, material);
}
function block(name, x0, x1, y, ry, rz, material, exponent = 7, count = 28, centerZ = 0) {
  loft(name, [[x0, y, ry * .82, rz * .82, centerZ], [x0 + (x1 - x0) * .12, y, ry, rz, centerZ],
    [x1 - (x1 - x0) * .12, y, ry, rz, centerZ], [x1, y, ry * .82, rz * .82, centerZ]], material,
  { exponent, count, steps: 2 });
}

// Main body: a deliberately shaped shell, not a primitive blockout.
loft("Receiver · sculpted upper shell", [
  [-.158, .066, .022, .030, 0], [-.137, .071, .030, .039, 0],
  [-.045, .073, .032, .041, 0], [.072, .071, .030, .039, 0],
  [.112, .066, .022, .032, 0]
], "steel", { exponent: 2.8, count: 48, steps: 4 });
loft("Receiver · raised top cover", [
  [-.139, .104, .009, .030, 0], [-.118, .111, .012, .034, 0],
  [.061, .111, .012, .034, 0], [.094, .103, .008, .029, 0]
], "darkSteel", { exponent: 2.6, count: 40, steps: 3 });
block("Receiver · rear end cap", -.169, -.151, .066, .027, .034, "edge");
block("Receiver · front transition collar", .092, .112, .066, .032, .040, "edge");

// Short front shroud with shallow cosmetic inset marks; the front is sealed.
loft("Front shroud · rounded exterior", [
  [.105, .069, .029, .035, 0], [.119, .069, .034, .041, 0],
  [.166, .069, .034, .041, 0], [.181, .069, .029, .035, 0]
], "darkSteel", { exponent: 2, count: 48, steps: 3 });
block("Front shroud · front rim", .176, .186, .069, .039, .039, "edge", 2, 40);
block("Front shroud · sealed end face", .184, .188, .069, .030, .030, "steel", 2, 40);
for (const side of [-1, 1]) for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) {
  const x = .124 + i * .010, y = .069 + (row ? -.014 : .014);
  cylinderZ("Front shroud · shallow inset " + side + " " + row + " " + i,
    x, y, side * .0407, .0031, .001, "recess", 16);
}

// Raised top spine and simplified, static sight silhouettes.
block("Top spine · compact rear rail base", -.135, -.065, .118, .004, .016, "edge", 4, 28);
for (let i = 0; i < 3; i++) {
  const x = -.124 + i * .022;
  block("Top spine · short raised rib " + (i + 1), x, x + .010, .123, .0025, .013, "steel", 5, 20);
}
extrudeProfile("Front sight · compact protective base", [[.145,.112],[.159,.112],[.162,.128],[.142,.128]], .014, "edge");
extrudeProfile("Front sight · fixed blade", [[.149,.126],[.153,.126],[.153,.144],[.149,.144]], .003, "steel");
extrudeProfile("Rear sight · compact block", [[-.143,.097],[-.120,.097],[-.118,.115],[-.145,.115]], .014, "edge");
extrudeProfile("Rear sight · dark notch", [[-.137,.113],[-.126,.113],[-.126,.117],[-.137,.117]], .002, "recess");

// Lower frame and angled grip: separate shaped shells with inset grip panels.
loft("Lower frame · polymer shell", [
  [-.111, .033, .022, .032, 0], [-.081, .034, .027, .036, 0],
  [.052, .033, .026, .035, 0], [.091, .032, .020, .030, 0]
], "polymer", { exponent: 3.1, count: 36, steps: 3 });
sweep("Grip · curved polymer core", [
  [-.018,.021,0,.026,.032],[-.032,-.005,0,.028,.034],
  [-.052,-.030,0,.026,.032],[-.069,-.057,0,.022,.028],
  [-.080,-.076,0,.017,.024]
], "warmPolymer", 36);
for (const side of [-1, 1]) {
  extrudeProfile("Grip · textured side panel " + side, [
    [-.029,.006],[-.004,.003],[-.043,-.055],[-.070,-.065],[-.075,-.050]
  ], .0015, "rubber", side * .031);
  for (let i = 0; i < 6; i++) {
    const y = -.014 - i * .008;
    block("Grip · traction ridge " + side + " " + (i + 1),
      -.047 - i * .004, -.028 - i * .004, y, .0015, .033, "edge", 3, 16);
  }
}

// Static guard loop and a non-moving exterior trigger accent.
sweep("Lower frame · trigger guard loop", [
  [-.015,.018,-.039,.0028,.0028],[-.014,-.028,-.039,.0028,.0028],
  [.004,-.055,-.039,.0028,.0028],[.047,-.055,-.039,.0028,.0028],
  [.061,-.028,-.039,.0028,.0028],[.058,.014,-.039,.0028,.0028]
], "edge", 18);
sweep("Lower frame · static trigger accent", [
  [.017,.017,-.040,.002,.002],[.018,-.016,-.040,.002,.002],
  [.025,-.030,-.040,.002,.002]
], "darkSteel", 16);

// Straight visual magazine shell, kept separate and editable.
sweep("Magazine · straight exterior shell", [
  [.023,.018,0,.012,.020],[.025,-.020,0,.012,.020],
  [.026,-.095,0,.012,.020],[.026,-.113,0,.010,.018]
], "darkSteel", 36);
block("Magazine · upper collar", .013, .038, .002, .004, .022, "edge", 4, 24);
block("Magazine · floor plate", .020, .033, -.116, .003, .019, "edge", 4, 24);
for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
  const y = -.032 - i * .016;
  block("Magazine · shallow side rib " + side + " " + (i + 1),
    .014, .037, y, .0015, .0012, "steel", 3, 16, side * .020);
}

// Side panels, rails and fasteners are restrained surface details, not internals.
for (const side of [-1, 1]) {
  extrudeProfile("Receiver · side inset plate " + side, [
    [-.083,.054],[-.061,.088],[.044,.088],[.073,.063],[.061,.045],[-.060,.045]
  ], .0015, "darkSteel", side * .041);
  block("Receiver · side upper rail " + side, -.091, .083, .090, .003, .002, "edge", 4, 20, side * .041);
  for (const [i, x] of [-.118,-.075,.062,.098].entries()) {
    cylinderZ("Receiver · flush fastener " + side + " " + (i + 1),
      x, .060, side * .0415, .0024, .001, "edge", 16);
  }
}
block("Receiver · lower seam accent", -.080, .072, .004, .002, .033, "darkSteel", 4, 24);
block("Front shroud · rear seam accent", .101, .112, .069, .044, .042, "edge", 2.2, 36);

export const commands = Object.freeze(emitted.slice());
export const materialsByRole = materials;
export const manifest = Object.freeze({
  id: TEC9_CLASSIC_ID, name: TEC9_CLASSIC_NAME, visualOnly: true,
  construction: "bespoke lofted shells, swept forms, extruded inset plates and closed detail meshes",
  componentCount: commands.length,
  components: Object.freeze(commands.map(c => c.name)),
  materialRoles: Object.freeze(Object.keys(materials)),
  limitations: Object.freeze([
    "static non-functional game prop",
    "no internal or operating mechanism geometry",
    "PBR material values are present; baked texture maps are not claimed"
  ])
});
