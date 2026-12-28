// Keeps camera near/far tight around the model. A wide range (0.01..1000) leaves a 16-bit
// depth buffer (possible on phones) with millimetre steps: rear faces bleed through front ones.
export function depthRange(distance, halfDiagonal) {
  const h = Math.max(halfDiagonal, 0.01);
  const near = Math.max(h * 0.06, distance - h * 1.15);
  return { near, far: Math.max(distance + h * 1.15, distance + 30) };
}
export function installDepthRange(scene, camera, getRoot) {
  let root = null, bounds = null, frame = 0;
  return scene.onBeforeRenderObservable.add(() => {
    const next = getRoot();
    if (!next || next.isDisposed?.()) { root = null; return; }
    if (next !== root || frame++ % 30 === 0) { root = next; bounds = next.getHierarchyBoundingVectors(true); }
    const size = bounds.max.subtract(bounds.min).length();
    if (!Number.isFinite(size) || size <= 0) return;
    const centre = bounds.min.add(bounds.max).scale(0.5);
    const forward = camera.target.subtract(camera.position).normalize();
    const along = forward.x * (centre.x - camera.position.x) + forward.y * (centre.y - camera.position.y) + forward.z * (centre.z - camera.position.z);
    const { near, far } = depthRange(along, size / 2);
    camera.minZ = near; camera.maxZ = far;
  });
}
