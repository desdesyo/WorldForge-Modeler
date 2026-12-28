// New AK-74 visual game prop, emitted as typed GEOMETRY.CREATE_MESH commands.
// Exterior only. Units: metres; `m(mm)` measures from the butt plate, muzzle is +X, rifle right side is -Z.
const m = mm => (mm - 471.5) / 1000, k = mm => mm / 1000;
const lin = hex => [1, 3, 5].map(i => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
const toHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const linHex = hex => toHex(lin(hex)); // Babylon PBR reads albedo as linear
const STEEL = { color: linHex('#4a4d50'), roughness: .42, metallic: .75 };
const DARK = { color: linHex('#34373a'), roughness: .5, metallic: .7 };
const VOID = { color: linHex('#0b0c0d'), roughness: .9, metallic: 0 };
const BAKELITE = { color: linHex('#7c3419'), roughness: .38, metallic: .05 };

export const commands = [];
const r6 = v => Math.round(v * 1e6) / 1e6;
function emit(name, positions, indices, material, colors) {
  const c = { op: 'GEOMETRY.CREATE_MESH', name, positions: positions.map(r6), indices, material };
  if (colors) c.colors = colors.map(r6);
  commands.push(c);
}
// Skin a list of equal-length closed rings and cap both ends with a centre fan.
function skin(name, rings, material, paint) {
  const n = rings[0].length, P = [], I = [];
  for (const ring of rings) for (const p of ring) P.push(...p);
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + (i + 1) % n, c = a + n, d = b + n;
    I.push(a, b, d, a, d, c);
  }
  for (const [r, flip] of [[0, true], [rings.length - 1, false]]) {
    const mid = [0, 1, 2].map(x => rings[r].reduce((s, p) => s + p[x], 0) / n), ci = P.length / 3;
    P.push(...mid);
    for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; flip ? I.push(ci, b, a) : I.push(ci, a, b); }
  }
  let colors;
  if (paint) { colors = []; for (let i = 0; i < P.length; i += 3) colors.push(...paint(P[i], P[i + 1], P[i + 2]), 1); }
  emit(name, P, I, paint ? { ...material, color: '#ffffff' } : material, colors);
}
// Cross section in the YZ plane: superellipse (e=2 round, larger e = boxier).
const section = (x, yc, hh, hw, e = 4, n = 40, zc = 0) => Array.from({ length: n }, (_, i) => {
  const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
  return [x, yc + hh * Math.sign(s) * Math.abs(s) ** (2 / e), zc + hw * Math.sign(c) * Math.abs(c) ** (2 / e)];
});
const lerp = (a, b, t) => a + (b - a) * t;
function sample(keys, x) { // keys: [x, ...values], piecewise linear
  let i = 0; while (i < keys.length - 2 && x > keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], t = Math.max(0, Math.min(1, (x - A[0]) / (B[0] - A[0])));
  return A.slice(1).map((v, j) => lerp(v, B[j + 1], t));
}
// Loft along X from keys [mm, topMm, bottomMm, halfWidthMm], with a small end chamfer.
function loft(name, keys, material, { e = 4, steps = 24, n = 40, paint, ch = 1.2, zc = 0 } = {}) {
  const x0 = keys[0][0], x1 = keys.at(-1)[0], xs = new Set([x0, x1, x0 + ch, x1 - ch, ...keys.map(q => q[0])]);
  for (let i = 1; i < steps; i++) xs.add(lerp(x0, x1, i / steps));
  skin(name, [...xs].sort((a, b) => a - b).map(x => {
    const [top, bot, hw] = sample(keys, x), cut = (x === x0 || x === x1) ? ch : 0;
    return section(m(x), k((top + bot) / 2), k((top - bot) / 2 - cut), k(hw - cut), e, n, k(zc));
  }), material, paint);
}
// Body of revolution around an axis parallel to X: profile [[mm, radiusMm], ...]
const lathe = (name, profile, y, material, { z = 0, n = 28 } = {}) =>
  skin(name, profile.map(([x, r]) => section(m(x), k(y), k(r), k(r), 2, n, k(z))), material);
const rod = (name, x0, x1, y, r, material, o) => lathe(name, [[x0, r - .5], [x0 + .5, r], [x1 - .5, r], [x1, r - .5]], y, material, o);
// Pin / rivet head along Z.
function pin(name, x, y, z, r, depth, material = STEEL) {
  const ring = (dz, rr) => Array.from({ length: 16 }, (_, i) => { const t = i / 16 * Math.PI * 2; return [m(x) + k(rr) * Math.cos(t), k(y) + k(rr) * Math.sin(t), k(z + dz)]; });
  skin(name, [ring(-depth / 2, r * .75), ring(-depth / 4, r), ring(depth / 4, r), ring(depth / 2, r * .75)], material);
}
// Loft along a path in the side (XY) plane: stations [mmX, mmY, halfLength, halfWidth], section normal to the path.
function sweep(name, stations, material, { e = 5, n = 36, paint, zc = 0 } = {}) {
  skin(name, stations.map(([x, y, hl, hw], i) => {
    const a = stations[Math.max(0, i - 1)], b = stations[Math.min(stations.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dx, dy); dx /= len; dy /= len;
    return section(0, 0, hl, hw, e, n).map(([, u, w]) => [m(x) + k(-dy * u), k(y) + k(dx * u), k(zc) + k(w)]);
  }), material, paint);
}
const bar = (name, pts, hl, hw, material, o = {}) => sweep(name, pts.map(([x, y]) => [x, y, hl, hw]), material, o);

// Laminated wood: long grain lines and plies, as linear vertex colours.
const noise = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (a, b) => { const i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(noise(i, j), noise(i + 1, j), u), lerp(noise(i, j + 1), noise(i + 1, j + 1), u), v); };
const wood = (x, y, z) => {
  const X = x * 1000, Y = y * 1000, Z = z * 1000;
  const ply = .5 + .5 * Math.sin((Y + 2.2 * smooth(X / 55, Z / 20) + Z * .35) * 1.55);
  const fig = smooth(X / 28, (Y + Z) / 4.5);
  const t = .55 * fig + .3 * ply + .15 * smooth(X / 6, Y / 2.5);
  const lo = lin('#5a250e'), hi = lin('#ab5c24');
  return lo.map((v, i) => lerp(v, hi[i], t));
};
const W = { roughness: .34, metallic: 0 };

// --- stock ---
loft('buttstock', [[9, -2, -124, 17.5], [40, 0, -117, 18], [110, 6, -92, 17], [180, 12, -58, 15.5], [215, 15, -40, 14.5], [236, 17, -32, 15]], W, { e: 3.4, steps: 90, n: 56, paint: wood });
loft('buttplate', [[0, -3, -126, 17], [2, -1, -127, 18.5], [10, -1, -125, 18.5]], DARK, { e: 3.4, steps: 2, ch: 1 });
for (const s of [-1, 1]) loft('stock_groove_' + (s < 0 ? 'right' : 'left'), [[62, -36, -46, .6], [75, -31, -49, 1.2], [160, -17, -33, 1.2], [172, -17, -28, .6]], { color: linHex('#3a1808'), roughness: .5, metallic: 0 }, { e: 2.6, steps: 20, n: 20, zc: s * 16.4, ch: .2 });
for (const [i, y] of [[0, -30], [1, -100]]) lathe('buttplate_screw_' + i, [[-1, 2.5], [0, 4], [1.5, 4]], y, STEEL);
bar('rear_sling_loop', [[92, -100], [88, -112], [96, -117], [110, -112], [112, -96]], 1.6, 1.6, STEEL);

// --- receiver ---
loft('receiver', [[230, 17, -34, 15.5], [262, 18, -40, 16.5], [485, 18, -40, 16.5], [496, 17, -34, 15.5]], STEEL, { e: 9, steps: 8 });
loft('receiver_cover', [[236, 31, 15, 13], [256, 43, 15, 15.5], [478, 45, 15, 15.5], [486, 42, 15, 14.5]], STEEL, { e: 2.5, steps: 8 });
for (const [i, x] of [290, 318, 346].entries()) loft('cover_rib_' + i, [[x, 45.4, 30, 15.2], [x + 9, 45.6, 30, 15.9], [x + 18, 45.6, 30, 15.2]], STEEL, { e: 2.5, steps: 2, ch: .8 });
loft('cover_latch', [[229, 27, 17, 4], [238, 29, 17, 4]], DARK, { steps: 1 });
loft('ejection_port', [[380, 28, 13, 1], [386, 33, 12, 1], [452, 34, 12, 1], [458, 30, 13, 1]], VOID, { zc: -15.4, steps: 3, ch: .3 });
loft('bolt_carrier', [[398, 27, 18, 1], [456, 27, 18, 1]], { color: linHex('#8b8f92'), roughness: .3, metallic: .85 }, { zc: -16.2, steps: 1, ch: .3 });
bar('charging_handle', [[441, 23], [447, 22], [452, 19]], 4, 6, STEEL, { zc: -22 });
pin('charging_handle_knob', 452, 19, -28, 5, 7);
bar('selector_lever', [[264, 9], [300, 11], [345, 6], [395, -3], [412, -2]], 3.6, 1.2, DARK, { zc: -18.2 });
bar('selector_tab', [[408, -2], [416, -11]], 3, 1.8, DARK, { zc: -19 });
pin('selector_pivot', 266, 8, -18, 6, 4);
for (const [i, [x, y]] of [[243, 6], [243, -20], [272, -30], [330, -22], [352, -22], [478, 4], [478, -24], [462, -27]].entries())
  for (const s of [-1, 1]) pin(`rivet_${i}_${s < 0 ? 'r' : 'l'}`, x, y, s * 16.4, 3, 2.2);
for (const s of [-1, 1]) loft('magwell_dimple_' + (s < 0 ? 'right' : 'left'), [[398, -10, -15, .5], [406, -8, -18, 1.1], [438, -8, -18, 1.1], [446, -10, -15, .5]], DARK, { zc: s * 16.4, steps: 4, e: 2.5, ch: .2 });

// --- grip, trigger ---
sweep('pistol_grip', [[282, -38, 18, 12], [276, -54, 17, 12.5], [266, -76, 17.5, 14], [255, -100, 18, 14], [246, -122, 19, 14], [243, -130, 17, 12.5]], BAKELITE, { e: 3.2 });
pin('grip_screw', 250, -122, 0, 3, 29);
bar('trigger_guard', [[299, -40], [304, -62], [316, -70], [356, -70], [368, -64], [372, -40]], 1.4, 5.5, DARK);
bar('trigger', [[334, -39], [331, -50], [334, -58], [340, -63]], 2.2, 2.6, STEEL);
bar('magazine_catch', [[372, -40], [377, -54], [374, -66]], 2, 6, DARK);

// --- magazine: curved bakelite shell ---
const arc = t => { const R = 330, a = t * .60; return [420 + R * (1 - Math.cos(a)) + 3 * t, -30 - R * Math.sin(a)]; };
const mag = (hl, hw, from = 0, to = 1, off = 0) => Array.from({ length: 25 }, (_, i) => {
  const t = lerp(from, to, i / 24), [x, y] = arc(t), [x2, y2] = arc(t + .01), L = Math.hypot(x2 - x, y2 - y);
  return [x - (y2 - y) / L * off, y + (x2 - x) / L * off, hl, hw];
});
sweep('magazine_body', mag(32, 12.5), BAKELITE);
for (const [i, off] of [-17, 1, 19].entries()) sweep('magazine_rib_' + i, mag(3.2, 13.9, .14, .92, off), BAKELITE, { e: 2.4, n: 24 });
sweep('magazine_front_lip', mag(2.6, 13.4, 0, 1, 31), BAKELITE, { n: 20 });
sweep('magazine_rear_spine', mag(2.6, 13.4, 0, 1, -31), BAKELITE, { n: 20 });
sweep('magazine_floorplate', mag(36, 14.5, .985, 1.04), BAKELITE);

// --- front half ---
loft('rear_sight_block', [[486, 30, -18, 15], [492, 46, -20, 16], [540, 46, -20, 16], [552, 34, -14, 13]], STEEL, { e: 6, steps: 6 });
bar('rear_sight_leaf', [[548, 49], [520, 52], [492, 54]], 1.8, 5.5, DARK);
for (const s of [-1, 1]) loft('rear_sight_notch_' + (s < 0 ? 'r' : 'l'), [[488, 62, 52, 1.8], [496, 61, 52, 1.8]], DARK, { zc: s * 3.6, steps: 1, ch: .5 });
loft('rear_sight_slider', [[512, 57, 49, 8.5], [524, 57, 49, 8.5]], STEEL, { steps: 1 });
loft('lower_handguard', [[494, 4, -36, 18.5], [515, 4, -37, 19.5], [560, 4, -40, 21], [630, 3, -35, 19.5], [662, 2, -29, 17]], W, { e: 2.8, steps: 70, n: 56, paint: wood });
loft('upper_handguard', [[556, 41, 14, 13.5], [570, 45, 14, 15], [640, 44, 14, 15], [658, 40, 16, 13]], W, { e: 2.5, steps: 50, n: 48, paint: wood });
for (const s of [-1, 1]) for (const [i, x] of [568, 592, 616].entries())
  loft(`handguard_vent_${s < 0 ? 'r' : 'l'}_${i}`, [[x, 25, 21, .5], [x + 4, 27, 19, 1], [x + 13, 27, 19, 1], [x + 17, 25, 21, .5]], VOID, { zc: s * 14.7, steps: 3, e: 2.2, n: 16, ch: .2 });
rod('gas_tube', 548, 690, 29, 9.5, STEEL);
loft('handguard_ferrule', [[660, 7, -30, 17.5], [674, 7, -30, 17.5]], STEEL, { e: 3, steps: 1 });
rod('upper_ferrule', 655, 666, 29, 13.5, DARK);
rod('barrel', 490, 866, 0, 7.6, STEEL);
loft('gas_block', [[684, 40, -11, 9], [690, 41, -12, 11.5], [712, 24, -12, 11.5], [724, 10, -11, 9]], DARK, { e: 3.2, steps: 8 });
rod('front_sling_stud', 640, 652, -14, 4, STEEL, { z: 21 });
bar('front_sling_loop', [[634, -10], [633, -28], [646, -33], [659, -28], [658, -10]], 1.5, 1.5, STEEL, { zc: 24 });
rod('cleaning_rod', 662, 868, -14, 2.6, STEEL);
rod('cleaning_rod_head', 862, 874, -14, 3.6, DARK);
loft('front_sight_base', [[790, 12, -19, 10], [796, 16, -20, 11], [820, 16, -20, 11], [828, 10, -17, 10]], DARK, { e: 3, steps: 4 });
bar('front_sight_tower', [[806, 10], [810, 36], [812, 55]], 8, 6, DARK);
rod('front_sight_post', 810.5, 813.5, 66, 1.4, STEEL);
bar('front_sight_post_stem', [[812, 54], [812, 68]], 1.3, 1.3, STEEL);
for (const s of [-1, 1]) bar('front_sight_ear_' + (s < 0 ? 'r' : 'l'), [[812, 52], [812, 63], [812, 72], [812, 77]], 5, 1.7, DARK, { zc: s * 8 });
bar('bayonet_lug', [[800, -18], [800, -27], [826, -27]], 2.4, 4, DARK);

// --- muzzle brake ---
lathe('muzzle_brake', [[858, 9], [859, 11], [868, 11], [869, 9.2], [872, 9.2], [873, 12.6], [901, 12.6], [902, 10.4], [906, 10.4], [907, 12.6], [928, 12.6], [929, 11.2], [942, 11.2], [943, 10]], 0, DARK, { n: 36 });
for (const s of [-1, 1]) loft('brake_port_' + (s < 0 ? 'r' : 'l'), [[880, 5, -5, .6], [884, 7, -7, 1], [894, 7, -7, 1], [898, 5, -5, .6]], VOID, { zc: s * 12.2, steps: 3, e: 2.2, n: 20, ch: .2 });
loft('brake_top_port', [[912, 13.2, 10, 3], [925, 13.2, 10, 3]], VOID, { steps: 1, e: 2.4, ch: .3 });
lathe('muzzle_bore', [[943, 4], [943.6, 4]], 0, VOID, { n: 20 });
