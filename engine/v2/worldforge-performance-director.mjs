// SOLO WorldForge Performance Director.
// Device budgets are guardrails for authoring; live FPS adaptation never deletes authored geometry.
export const PERFORMANCE_BUDGETS = Object.freeze({
  mobile: Object.freeze({ label: 'Mobile / Redmi 12 class', targetFps: 30, preferredFps: 45, meshes: 420, vertices: 650000, triangles: 450000, materials: 48, textures: 64, textureMB: 128 }),
  desktop: Object.freeze({ label: 'Desktop', targetFps: 30, preferredFps: 60, meshes: 1400, vertices: 2400000, triangles: 1800000, materials: 140, textures: 180, textureMB: 512 })
});
const finite = Number.isFinite;
const round = value => Math.round(value * 10) / 10;

export function resolvePerformanceProfile({ profile = 'auto', userAgent = '', coarsePointer = false } = {}) {
  if (profile === 'mobile' || profile === 'desktop') return profile;
  return coarsePointer || /Android|iPhone|iPad|Mobile/i.test(userAgent) ? 'mobile' : 'desktop';
}

export function collectPerformanceMetrics(scene, engine = null) {
  const meshes = (scene?.meshes || []).filter(mesh => mesh && !mesh.isDisposed?.() && mesh.isEnabled?.() !== false && mesh.isVisible !== false && mesh.getTotalVertices?.() > 0);
  const materialSet = new Set(), textureSet = new Set();
  let vertices = 0, triangles = 0, instances = 0, textureBytes = 0;
  for (const mesh of meshes) {
    vertices += mesh.getTotalVertices?.() || 0;
    triangles += Math.floor((mesh.getIndices?.()?.length || 0) / 3);
    if (mesh.isAnInstance) instances++;
    if (mesh.material) {
      materialSet.add(mesh.material.uniqueId ?? mesh.material);
      for (const texture of mesh.material.getActiveTextures?.() || []) {
        const key = texture.uniqueId ?? texture;
        if (textureSet.has(key)) continue;
        textureSet.add(key);
        const size = texture.getSize?.();
        if (size?.width && size?.height) textureBytes += size.width * size.height * 4 * 1.33;
      }
    }
  }
  const fps = finite(engine?.getFps?.()) ? engine.getFps() : null;
  return {
    meshes: meshes.length, vertices, triangles, instances,
    materials: materialSet.size, textures: textureSet.size,
    textureMB: round(textureBytes / (1024 * 1024)),
    fps: fps === null ? null : round(fps),
    frameMs: fps > 0 ? round(1000 / fps) : null,
    hardwareScaling: finite(engine?.getHardwareScalingLevel?.()) ? engine.getHardwareScalingLevel() : 1,
    renderWidth: finite(engine?.getRenderWidth?.()) ? engine.getRenderWidth() : null,
    renderHeight: finite(engine?.getRenderHeight?.()) ? engine.getRenderHeight() : null
  };
}

export function evaluatePerformanceBudget(metrics, budget = PERFORMANCE_BUDGETS.mobile) {
  const checks = ['meshes', 'vertices', 'triangles', 'materials', 'textures', 'textureMB'].map(key => {
    const value = Number(metrics?.[key] || 0), limit = budget[key];
    const ratio = limit > 0 ? value / limit : 0;
    return { key, value, limit, ratio: round(ratio * 100), status: ratio > 1 ? 'critical' : ratio >= .85 ? 'warning' : 'ok' };
  });
  const critical = checks.filter(check => check.status === 'critical');
  const warnings = checks.filter(check => check.status === 'warning');
  return { profile: budget.label, targetFps: budget.targetFps, checks, critical, warnings, passed: critical.length === 0 };
}

export class PerformanceDirector {
  constructor(scene, engine, { profile = 'auto', userAgent = '', coarsePointer = false, onUpdate = null, pixelRatio = 1, minimumResolution = { width: 1280, height: 720 } } = {}) {
    this.scene = scene;
    this.engine = engine;
    this.profile = resolvePerformanceProfile({ profile, userAgent, coarsePointer });
    this.budget = PERFORMANCE_BUDGETS[this.profile];
    this.onUpdate = typeof onUpdate === 'function' ? onUpdate : null;
    this.pixelRatio = finite(pixelRatio) ? Math.max(1, pixelRatio) : 1;
    this.minimumResolution = minimumResolution;
    this.maximumHardwareScaling = this.computeMaximumHardwareScaling();
    this.lastSampleAt = 0;
    this.lowSamples = 0;
    this.highSamples = 0;
    this.metrics = collectPerformanceMetrics(scene, engine);
    this.audit = evaluatePerformanceBudget(this.metrics, this.budget);
    this.adaptation = 'normal';
  }
  computeMaximumHardwareScaling() {
    if (this.profile !== 'mobile') return 2;
    const canvas = this.engine?.getRenderingCanvas?.();
    const width = Math.max(1, canvas?.clientWidth || canvas?.width || 1) * this.pixelRatio;
    const height = Math.max(1, canvas?.clientHeight || canvas?.height || 1) * this.pixelRatio;
    const minWidth = Math.max(1, Number(this.minimumResolution?.width) || 1280);
    const minHeight = Math.max(1, Number(this.minimumResolution?.height) || 720);
    return Math.max(1, Math.min(2, width / minWidth, height / minHeight));
  }
  update(now = (globalThis.performance?.now?.() ?? Date.now())) {
    if (now - this.lastSampleAt < 500) return null;
    this.lastSampleAt = now;
    this.metrics = collectPerformanceMetrics(this.scene, this.engine);
    this.audit = evaluatePerformanceBudget(this.metrics, this.budget);
    const fps = this.metrics.fps;
    if (fps !== null && fps < this.budget.targetFps) {
      this.lowSamples++; this.highSamples = 0;
    } else if (fps !== null && fps >= this.budget.preferredFps) {
      this.highSamples++; this.lowSamples = 0;
    } else {
      this.lowSamples = Math.max(0, this.lowSamples - 1);
      this.highSamples = 0;
    }
    this.maximumHardwareScaling = this.computeMaximumHardwareScaling();
    const currentScaling = this.engine.getHardwareScalingLevel?.() || 1;
    if (currentScaling > this.maximumHardwareScaling + .001) {
      this.engine.setHardwareScalingLevel?.(this.maximumHardwareScaling);
      this.adaptation = 'resolution-limit';
    }
    if (this.lowSamples >= 3) {
      const next = Math.min(this.maximumHardwareScaling, Math.round(((this.engine.getHardwareScalingLevel?.() || 1) + .15) * 100) / 100);
      this.engine.setHardwareScalingLevel?.(next);
      this.adaptation = next >= this.maximumHardwareScaling - .001 ? 'resolution-limit' : 'reduced-resolution';
      this.lowSamples = 0;
    } else if (this.highSamples >= 10) {
      const current = this.engine.getHardwareScalingLevel?.() || 1;
      const next = Math.max(1, Math.round((current - .05) * 100) / 100);
      this.engine.setHardwareScalingLevel?.(round(next));
      this.adaptation = next > 1 ? 'recovering-resolution' : 'normal';
      this.highSamples = 0;
    }
    const result = this.snapshot();
    this.onUpdate?.(result);
    return result;
  }
  snapshot() {
    return { profile: this.profile, budget: this.budget, metrics: this.metrics, audit: this.audit, adaptation: this.adaptation };
  }
  auditNow() {
    this.metrics = collectPerformanceMetrics(this.scene, this.engine);
    this.audit = evaluatePerformanceBudget(this.metrics, this.budget);
    return this.snapshot();
  }
}
