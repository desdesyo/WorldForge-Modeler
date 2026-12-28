// SOLO WorldForge — fresh TEC-9 exterior game prop, authored from bespoke profile meshes.
// Visual-only asset: no operating internals, no moving mechanism, no manufacturing geometry.
// Canonical component geometry lives in scripts/tec9/commands.mjs; this module materializes
// those authored closed meshes in the blue Babylon.js Modeler.
import { commands as TEC9_COMMANDS, TEC9_MODEL_ID, TEC9_COMPONENTS, TEC9_ENVELOPE_MM, TEC9_MATERIALS, getTec9AuthoringManifest, auditTec9Manifest } from "../../scripts/tec9/commands.mjs";

export { TEC9_MODEL_ID, TEC9_COMPONENTS, TEC9_ENVELOPE_MM, getTec9AuthoringManifest, auditTec9Manifest };

export function createTec9Model(B, scene, options = {}) {
  if (!B?.Mesh || !B?.PBRMaterial || !B?.VertexData || !scene) {
    throw new TypeError("Babylon.js scene and mesh APIs are required.");
  }
  const root = new B.TransformNode("SOLO TEC-9 exterior visual prop r2", scene);
  const materials = {};
  for (const [key, spec] of Object.entries(TEC9_MATERIALS)) {
    const m = new B.PBRMaterial("TEC-9 | " + key, scene);
    m.albedoColor = B.Color3.FromHexString(spec.color);
    m.metallic = spec.metallic;
    m.roughness = spec.roughness;
    m.alpha = 1;
    m.transparencyMode = B.PBRMaterial.PBRMATERIAL_OPAQUE;
    m.useAlphaFromAlbedoTexture = false;
    m.useAlphaFromDiffuseTexture = false;
    m.forceDepthWrite = true;
    m.backFaceCulling = true;
    m.twoSidedLighting = false;
    m.environmentIntensity = .9;
    materials[key] = m;
  }

  const meshes = [];
  for (const command of TEC9_COMMANDS) {
    const material = materials[command.material];
    if (!material) throw new Error("Unknown TEC-9 material role: " + command.material);
    const mesh = new B.Mesh(command.name, scene);
    mesh.setVerticesData(B.VertexBuffer.PositionKind, command.positions, true, 3);
    const normals = [];
    B.VertexData.ComputeNormals(command.positions, command.indices, normals);
    mesh.setVerticesData(B.VertexBuffer.NormalKind, normals, true, 3);
    mesh.setIndices(command.indices);
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = true;
    mesh.visibility = 1;
    mesh.metadata = {
      worldForge: {
        modelId: TEC9_MODEL_ID,
        visualOnly: true,
        component: command.name,
        materialRole: command.material,
        renderContract: "opaque-depth-writing-backface-culled"
      }
    };
    meshes.push(mesh);
  }

  root.position.set(options.x || 0, options.y || 0, options.z || 0);
  root.scaling.setAll(options.scale || 1);
  root.metadata = {
    worldForge: {
      modelId: TEC9_MODEL_ID,
      visualOnly: true,
      components: [...TEC9_COMPONENTS],
      componentCount: meshes.length,
      construction: "bespoke closed lofts, swept shells, rounded hard-surface plates and shallow exterior insets",
      notFunctional: true,
      manufacturingModel: false,
      renderContract: "opaque-depth-writing-backface-culled"
    }
  };
  root.computeWorldMatrix(true);
  for (const mesh of meshes) mesh.computeWorldMatrix(true);
  const bounds = meshes.reduce((out, mesh) => {
    const b = mesh.getBoundingInfo().boundingBox;
    return {
      min: [0,1,2].map(i => Math.min(out.min[i], [b.minimumWorld.x,b.minimumWorld.y,b.minimumWorld.z][i])),
      max: [0,1,2].map(i => Math.max(out.max[i], [b.maximumWorld.x,b.maximumWorld.y,b.maximumWorld.z][i]))
    };
  }, {min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
  root.metadata.worldForge.bounds = bounds;
  return {
    root,
    meshes: [root, ...meshes],
    components: [...TEC9_COMPONENTS],
    metadata: {
      modelId: TEC9_MODEL_ID,
      visualOnly: true,
      meshCount: meshes.length,
      triangleCount: meshes.reduce((n, mesh) => n + (mesh.getTotalIndices?.() || 0) / 3, 0),
      bounds
    }
  };
}
