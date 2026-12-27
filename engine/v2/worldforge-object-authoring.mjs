// General object-authoring primitives for WorldForge.
// Builds an editable furniture assembly from semantic component roles.
// Geometry is emitted only as canonical typed scene/mesh commands.
export const WORLDFORGE_OBJECT_AUTHORING_VERSION = "1.0.0";
export const WORLDFORGE_OBJECT_AUTHORING_SKILLS = Object.freeze(["furniture.frame-assembly", "mesh.rounded-box", "mesh.tapered-prism"]);

const WOOD = Object.freeze({
  seat: { color: "#8a5a34", roughness: 0.82, metallic: 0 },
  frame: { color: "#694329", roughness: 0.86, metallic: 0 },
  endGrain: { color: "#a16d42", roughness: 0.88, metallic: 0 }
});
const finite = Number.isFinite;
const safeId = value => String(value).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 72) || "object";

export function roundedBoxGeometry(size, radius, segments = 5) {
  const [sx, sy, sz] = size;
  if (![sx, sy, sz, radius].every(finite) || Math.min(sx, sy, sz) <= 0 || radius <= 0 || radius >= Math.min(sx, sy, sz) / 2) {
    throw new RangeError("Rounded-box dimensions and bevel radius are invalid.");
  }
  const h = [sx / 2, sy / 2, sz / 2];
  const inner = h.map(value => value - radius);
  const corners = [
    [[-h[0],-h[1],h[2]],[h[0],-h[1],h[2]],[h[0],h[1],h[2]],[-h[0],h[1],h[2]]],
    [[-h[0],-h[1],-h[2]],[-h[0],h[1],-h[2]],[h[0],h[1],-h[2]],[h[0],-h[1],-h[2]]],
    [[-h[0],-h[1],-h[2]],[-h[0],-h[1],h[2]],[-h[0],h[1],h[2]],[-h[0],h[1],-h[2]]],
    [[h[0],-h[1],-h[2]],[h[0],h[1],-h[2]],[h[0],h[1],h[2]],[h[0],-h[1],h[2]]],
    [[-h[0],h[1],-h[2]],[-h[0],h[1],h[2]],[h[0],h[1],h[2]],[h[0],h[1],-h[2]]],
    [[-h[0],-h[1],-h[2]],[h[0],-h[1],-h[2]],[h[0],-h[1],h[2]],[-h[0],-h[1],h[2]]]
  ];
  const positions = [], indices = [], vertexByPosition = new Map();
  for (const face of corners) {
    const [a,b,,d] = face;
    const grid = [];
    for (let y = 0; y <= segments; y++) for (let x = 0; x <= segments; x++) {
      const u = x / segments, v = y / segments;
      const p = [0,1,2].map(axis => a[axis] * (1-u) * (1-v) + b[axis] * u * (1-v) + d[axis] * (1-u) * v + face[2][axis] * u * v);
      const q = p.map((value, axis) => Math.max(-inner[axis], Math.min(inner[axis], value)));
      const delta = p.map((value, axis) => value - q[axis]);
      const length = Math.hypot(...delta);
      if (length < 1e-9) throw new Error("Rounded-box surface sample collapsed.");
      const point = q.map((value, axis) => value + delta[axis] / length * radius);
      const key = point.map(value => value.toFixed(8)).join(",");
      let vertex = vertexByPosition.get(key);
      if (vertex === undefined) {
        vertex = positions.length / 3;
        positions.push(...point);
        vertexByPosition.set(key, vertex);
      }
      grid.push(vertex);
    }
    for (let y = 0; y < segments; y++) for (let x = 0; x < segments; x++) {
      const i = y * (segments + 1) + x, j = i + segments + 1;
      indices.push(grid[i], grid[i + 1], grid[j + 1], grid[i], grid[j + 1], grid[j]);
    }
  }
  return { positions, indices };
}

function taperedLegGeometry(topWidth = 0.052, bottomWidth = 0.042, height = 0.405, spread = 0.018) {
  const top = topWidth / 2, bottom = bottomWidth / 2;
  const positions = [
    -bottom-spread,0,-bottom-spread, bottom-spread,0,-bottom-spread,
    bottom+spread,0,bottom+spread, -bottom-spread,0,bottom+spread,
    -top,height,-top, top,height,-top, top,height,top, -top,height,top
  ];
  const indices = [
    0,1,2,0,2,3, 4,6,5,4,7,6,
    0,5,1,0,4,5, 1,6,2,1,5,6,
    2,7,3,2,6,7, 3,4,0,3,7,4
  ];
  return { positions, indices };
}

function assertMesh(mesh) {
  if (!mesh || !Array.isArray(mesh.positions) || mesh.positions.length < 9 || mesh.positions.length % 3 ||
      !mesh.positions.every(finite) || !Array.isArray(mesh.indices) || mesh.indices.length < 3 ||
      mesh.indices.length % 3 || !mesh.indices.every(i => Number.isInteger(i) && i >= 0 && i < mesh.positions.length / 3)) {
    throw new TypeError("Object authoring produced invalid indexed geometry.");
  }
  if (mesh.positions.length / 3 > 20000 || mesh.indices.length / 3 > 40000) throw new RangeError("Object mesh exceeds canonical geometry limits.");
}

export function assertClosedOrientedManifold(mesh) {
  const edges = new Map();
  let signedVolume = 0;
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const tri = mesh.indices.slice(offset, offset + 3);
    if (new Set(tri).size !== 3) throw new Error("Object authoring produced a degenerate triangle.");
    const point = index => mesh.positions.slice(index * 3, index * 3 + 3);
    const [aPoint,bPoint,cPoint] = tri.map(point);
    signedVolume += (
      aPoint[0] * (bPoint[1]*cPoint[2]-bPoint[2]*cPoint[1]) +
      aPoint[1] * (bPoint[2]*cPoint[0]-bPoint[0]*cPoint[2]) +
      aPoint[2] * (bPoint[0]*cPoint[1]-bPoint[1]*cPoint[0])
    ) / 6;
    for (let edge = 0; edge < 3; edge++) {
      const a = tri[edge], b = tri[(edge + 1) % 3];
      const key = a < b ? a + ":" + b : b + ":" + a;
      const direction = a < b ? 1 : -1;
      const state = edges.get(key) || { count: 0, winding: 0 };
      state.count++; state.winding += direction; edges.set(key, state);
    }
  }
  for (const state of edges.values()) {
    if (state.count !== 2 || state.winding !== 0) throw new Error("Object authoring produced an open or inconsistently wound mesh edge.");
  }
  if (!finite(signedVolume) || signedVolume <= 1e-10) throw new Error("Object authoring produced inward-facing or zero-volume geometry.");
}

function buildStoolComponentGraph() {
  const meshes = [];
  const add = (name, conceptId, role, geometry, material, position) => {
    const mesh = { name, conceptId, role, geometry, material: { ...material }, position };
    assertMesh({ ...geometry });
    assertClosedOrientedManifold(geometry);
    meshes.push(mesh);
  };
  // Thick square seat with a baked, multi-segment softened perimeter.
  add("stool_seat", "furniture.stool", "seat", roundedBoxGeometry([0.42, 0.055, 0.42], 0.018, 6), WOOD.seat, [0, 0.4325, 0]);
  // Four distinct, slightly splayed and tapered load-bearing legs.
  const leg = taperedLegGeometry();
  for (const [name, x, z] of [
    ["front_left",-0.145,0.145],["front_right",0.145,0.145],
    ["rear_left",-0.145,-0.145],["rear_right",0.145,-0.145]
  ]) add("stool_leg_" + name, "furniture.stool", "leg", leg, WOOD.frame, [x, 0, z]);
  // Four independent horizontal stretchers connect adjacent legs on all sides.
  const railFrontBack = roundedBoxGeometry([0.255, 0.04, 0.04], 0.007, 3);
  const railLeftRight = roundedBoxGeometry([0.04, 0.04, 0.255], 0.007, 3);
  add("stool_rail_front", "furniture.stool", "horizontal-support-rail", railFrontBack, WOOD.endGrain, [0, 0.19, 0.145]);
  add("stool_rail_rear", "furniture.stool", "horizontal-support-rail", railFrontBack, WOOD.endGrain, [0, 0.19, -0.145]);
  add("stool_rail_left", "furniture.stool", "horizontal-support-rail", railLeftRight, WOOD.endGrain, [-0.145, 0.19, 0]);
  add("stool_rail_right", "furniture.stool", "horizontal-support-rail", railLeftRight, WOOD.endGrain, [0.145, 0.19, 0]);
  return meshes;
}

export function compileWorldForgeObjectAuthoringPlan({ semanticInterpretation, planId = "worldforge-object" } = {}) {
  if (semanticInterpretation?.schema !== "solo.worldforge.language/v1" || !Array.isArray(semanticInterpretation.objects)) {
    return { status: "blocked", geometryGenerated: false, blockers: ["A validated WorldForge semantic interpretation is required."], commands: [] };
  }
  const requested = semanticInterpretation.objects.find(item => item.id === "furniture.stool");
  if (!requested) return { status: "blocked", geometryGenerated: false, blockers: ["No object authoring skill matches the requested object."], commands: [] };
  if (requested.ambiguity) return { status: "needs_input", geometryGenerated: false, blockers: ["The object identity is ambiguous."], commands: [] };

  const meshes = buildStoolComponentGraph();
  const rootId = safeId(String(planId) + "-root");
  const commands = [{ op: "SCENE.OBJECT.CREATE", objectId: rootId, name: "Деревянный мастерской табурет", parentId: null }];
  for (let index = 0; index < meshes.length; index++) {
    const mesh = meshes[index], objectId = safeId(rootId + "-object-" + index), componentId = safeId(rootId + "-component-" + index);
    commands.push({ op: "SCENE.OBJECT.CREATE", objectId, name: mesh.name, parentId: rootId });
    commands.push({
      op: "GEOMETRY.CREATE_MESH", name: mesh.name, positions: mesh.geometry.positions, indices: mesh.geometry.indices,
      material: mesh.material,
      position: { x: mesh.position[0], y: mesh.position[1], z: mesh.position[2] },
      rotationDeg: { x: 0, y: 0, z: 0 }
    });
    commands.push({
      op: "SCENE.COMPONENT.ATTACH", componentId, objectId, type: "mesh", meshName: mesh.name,
      metadata: { conceptId: mesh.conceptId, role: mesh.role, inferred: false, authoringSkillVersion: WORLDFORGE_OBJECT_AUTHORING_VERSION }
    });
  }
  return {
    status: "ready",
    schema: "solo.worldforge.scene-authoring-plan/v1",
    skillVersion: WORLDFORGE_OBJECT_AUTHORING_VERSION,
    scene: { id: "object.furniture.stool", label: "Деревянный мастерской табурет", scope: "single-object" },
    object: { conceptId: requested.id, label: requested.label, material: "wood", componentCount: meshes.length },
    commands,
    expected: {
      meshCount: meshes.length, objectCount: meshes.length + 1, meshNames: meshes.map(mesh => mesh.name),
      explicitConcepts: [requested.id], inferredConcepts: [],
      requiredRoles: { seat: 1, leg: 4, "horizontal-support-rail": 4 },
      proportions: { seatWidth: 0.42, seatDepth: 0.42, seatThickness: 0.055, totalHeight: 0.46, legHeight: 0.405 },
      spatialConstraints: ["four distinct legs", "four horizontal rails connect adjacent legs", "seat supported by legs"]
    },
    geometryGenerated: false, executionStarted: false, completionClaimAllowed: false
  };
}
