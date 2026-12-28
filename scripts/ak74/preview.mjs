// Offline geometry preview (orthographic z-buffer). Not the Modeler render.
import sharp from '/home/claude/.npm-global/lib/node_modules/sharp/dist/index.mjs';
import { commands } from './commands.mjs';
const [W, H] = [1600, 700], views = { right: [0, 0], three: [.65, .35], left: [Math.PI, 0] };
for (const [name, [yaw, pitch]] of Object.entries(views)) {
  const img = Buffer.alloc(W * H * 3, 40), z = new Float32Array(W * H).fill(1e9);
  const rot = (x, y, w) => { // viewer starts on the -Z (rifle right) side
    const X = x * Math.cos(yaw) + w * Math.sin(yaw), Z = -x * Math.sin(yaw) + w * Math.cos(yaw);
    return [W / 2 + X * 1560, H * .42 - (y * Math.cos(pitch) + Z * Math.sin(pitch)) * 1560, Z * Math.cos(pitch) - y * Math.sin(pitch)];
  };
  for (const c of commands) {
    const col = [1, 3, 5].map(i => Math.pow(parseInt(c.material.color.slice(i, i + 2), 16) / 255, 1));
    for (let t = 0; t < c.indices.length; t += 3) {
      const ids = c.indices.slice(t, t + 3), p = ids.map(i => rot(...c.positions.slice(i * 3, i * 3 + 3)));
      const u = [0, 1, 2].map(a => p[1][a] - p[0][a]), v = [0, 1, 2].map(a => p[2][a] - p[0][a]);
      const n = [u[1] * v[2] / 1560 - u[2] * v[1] / 1560, u[2] * v[0] / 1560 - u[0] * v[2] / 1560, (u[0] * v[1] - u[1] * v[0]) / 1560 / 1560];
      const nx = u[1] * v[2] * 1560 - u[2] * v[1] * 1560, ny = u[2] * v[0] * 1560 - u[0] * v[2] * 1560, nz = u[0] * v[1] - u[1] * v[0];
      const light = .45 + .55 * Math.abs((nx * .3 - ny * .6 - nz * .74) / (Math.hypot(nx, ny, nz) || 1));
      const base = c.colors ? [0, 1, 2].map(a => c.colors[ids[0] * 4 + a]) : col;
      const rgb = base.map(q => Math.min(255, Math.pow(q, 1 / 2.2) * 255 * light * 1.15));
      const area = u[0] * v[1] - u[1] * v[0]; if (Math.abs(area) < 1e-9) continue;
      for (let y = Math.max(0, Math.floor(Math.min(...p.map(q => q[1])))); y <= Math.min(H - 1, Math.ceil(Math.max(...p.map(q => q[1])))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(...p.map(q => q[0])))); x <= Math.min(W - 1, Math.ceil(Math.max(...p.map(q => q[0])))); x++) {
          const a = ((x - p[0][0]) * v[1] - (y - p[0][1]) * v[0]) / area, b = (u[0] * (y - p[0][1]) - u[1] * (x - p[0][0])) / area;
          if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue;
          const d = p[0][2] + a * u[2] + b * v[2], i = y * W + x;
          if (d < z[i]) { z[i] = d; img.set(rgb, i * 3); }
        }
    }
  }
  await sharp(img, { raw: { width: W, height: H, channels: 3 } }).png().toFile(`/tmp/ak_${name}.png`);
}
console.log(commands.length, 'parts', commands.reduce((s, c) => s + c.indices.length / 3, 0), 'triangles', Math.max(...commands.map(c => c.positions.length / 3)), 'max verts');
