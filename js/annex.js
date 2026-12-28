// The newer half of the base: two wings with a second floor each (living quarters to the west, training and engineering to
// the east) and the outer yards of the shooting range.
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;
export const YARD = [-76, 76, -180, -48]; // the whole open-air range
export const ANNEX_ROOMS = [
  [-22, -18, 10, 17, 3.8], [-45, -22, 13, 17, 3.8], [-76, -45, -14, 20, 8.6], [-62, -58, -48, -14, 3.8],
  [18, 22, 10, 17, 3.8], [22, 45, 13, 17, 3.8], [45, 76, -14, 20, 8.6], [58, 62, -48, -14, 3.8],
];
export function buildAnnex(info, C) {
  const { addBox, dbox, mesh, collide, label, board, door, group, MS, mat, anims, paint, floorText, scrM, mergeStatic } = C;
  const T7 = '#7af7a8', TY = '#ffd166', TO = '#ff5a1f', TP = '#b46bff', TT = '#2de2c9', TB = '#6fb8ff';
  const S = (c, r = .6, m = .1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), white = S(0xe6eaee, .4), cream = S(0xd9cfb8, .8), navy = S(0x27395c, .8), red = S(0xb23a30, .6), wood = S(0x9a6d42, .7, 0), dark = S(0x2a2f39, .5, .35), green = S(0x3d6b4a, .85), org = S(0xd9782e, .5, .2), steel = MS.steel, scr = c => new THREE.MeshBasicMaterial({ color: c }), scT = scr(0x1c6f78), scB = scr(0x24508f), scO = scr(0x9a4a1a), lampM = scr(0xe4f3ff);
  const box = (x, y, z, w, h, d, m, solid = false) => { dbox(x, y, z, w, h, d, m, false); if (solid) collide(x, y, z, w, h, d); };
  const cyl = (x, y, z, r, h, m, solid = false, n = 14) => { mesh(new THREE.CylinderGeometry(r, r, h, n), m, x, y + h / 2, z, false); if (solid) collide(x, y, z, r * 1.7, h, r * 1.7); };
  door(info, -44.5, 15, 4, 'z', 9, { name: '생활동', sub: '식당 · 휴게실 · 2층', col: TY }); door(info, 44.5, 15, 4, 'z', 9, { name: '훈련동', sub: '체력단련 · 격납고 · 2층', col: TB });
  door(info, -60, -14.5, 4, 'x', 9, { name: '사격장', sub: '서쪽 훈련구역', col: T7 }); door(info, 60, -14.5, 4, 'x', 9, { name: '사격장', sub: '동쪽 훈련구역', col: T7 });
  door(info, -60, -47.5, 4, 'x', 8, { name: '생활동', col: TY }); door(info, 60, -47.5, 4, 'x', 8, { name: '훈련동', col: TB });
  board(-21.9, 2.6, 8.4, Math.PI / 2, '↓ 생활동', '식당 · 의무실', TY); board(21.9, 2.6, 8.4, -Math.PI / 2, '훈련동 ↓', '체력단련 · 격납고', TB);
  // ---- a wing: U-shaped upper floor round an open court, with a wide stair ----
  const F2 = 4.2;
  for (const s of [-1, 1]) {
    const X = x => s * x, slab = (x0, x1, z0, z1) => { const w = x1 - x0, d = z1 - z0; addBox(X((x0 + x1) / 2), F2 - .3, (z0 + z1) / 2, w, .3, d, 'baseFloor', 3); box(X((x0 + x1) / 2), F2 - .34, (z0 + z1) / 2, w - .1, .04, d - .1, dark); for (let x = x0 + 2.5; x < x1 - 1; x += 5) for (let z = z0 + 2.5; z < z1 - 1; z += 4) box(X(x), F2 - .4, z, 2, .05, .4, lampM); };
    slab(45, 76, 8, 20); slab(45, 76, -14, -4); slab(70, 76, -4, 8);
    for (let i = 0; i < 9; i++) addBox(X(61.5 + i), 0, 2, 1, (i + 1) * F2 / 9, 2.6, 'metal');
    const rail = (x0, z0, x1, z1) => { const w = Math.abs(x1 - x0) || .08, d = Math.abs(z1 - z0) || .08, x = X((x0 + x1) / 2), z = (z0 + z1) / 2; dbox(x, F2, z, w, .95, d, MS.glass, false); collide(x, F2, z, Math.max(w, .1), 1.05, Math.max(d, .1)); dbox(x, F2 + .95, z, Math.max(w, .14), .06, Math.max(d, .14), s < 0 ? MS.glowO : MS.glowT, false); dbox(x, F2 - .36, z, Math.max(w, .16), .4, Math.max(d, .16), dark, false); };
    rail(45, 8, 70, 8); rail(45, -4, 70, -4); rail(70, -4, 70, .7); rail(70, 3.3, 70, 8);
    for (const q of [.7, 3.3]) { const o = dbox(X(65.5), F2 / 2 + .85, q, Math.hypot(9, F2), .07, .07, s < 0 ? MS.glowO : MS.glowT, false); o.rotation.z = s * Math.atan2(F2, 9); }
    for (const x of [51, 57.5, 64]) for (const z of [8.3, -4.3]) { addBox(X(x), 0, z, .55, F2 - .3, .55, 'dark'); box(X(x), .3, z, .6, 3.2, .12, s < 0 ? MS.glowO : MS.glowT); }
    label('2층', s < 0 ? '숙소 · 의무실' : '관제실 · 전시관', s < 0 ? TY : TB, X(66), F2 + 2.6, 2, 2.4);
    // night windows along the outer wall of the court
    for (let i = 0; i < 4; i++) { box(X(75.95), 5, -11 + i * 8.4, .1, 2.6, 5, scr(0x1c2c4a)); for (const k of [-1.6, 0, 1.6]) box(X(75.9), 5, -11 + i * 8.4 + k, .14, 2.6, .1, dark); }
  }
  const plant = (x, y, z, k = 1) => { box(x, y, z, .7 * k, .6 * k, .7 * k, dark, true); for (let i = 0; i < 4; i++) { const a = i * 1.7; box(x + Math.cos(a) * .2 * k, y + (.55 + i * .22) * k, z + Math.sin(a) * .2 * k, .5 * k, .4 * k, .5 * k, i % 2 ? MS.leaf : MS.leaf2); } };
  const sofa = (x, y, z, w, ry, m) => { const c = Math.cos(ry), n = Math.sin(ry), p = (u, v) => [x + c * u + n * v, z - n * u + c * v], put = (u, yy, v, a, h, b, mm) => { const [q, r] = p(u, v), t = Math.abs(n) > .5; box(q, y + yy, r, t ? b : a, h, t ? a : b, mm); }; put(0, .12, 0, w, .34, .9, m); put(0, .45, -.36, w, .5, .22, m); for (const k of [-1, 1]) put(k * (w / 2 - .1), .4, 0, .2, .26, .9, m); collide(x, y, z, Math.abs(n) > .5 ? .9 : w, .5, Math.abs(n) > .5 ? w : .9); };
  // ================= west: living quarters =================
  // court: lounge island under a hanging light, planters, notice screen
  board(-45.1, 6.3, 2, -Math.PI / 2, '생활동', '1층 식당 · 오락실   2층 숙소 · 의무실', TY, 6);
  for (const [x, z] of [[-48, 6], [-48, -2], [-58.5, 6.4]]) plant(x, 0, z, 1.4);
  sofa(-53.5, 0, 4.6, 3.4, Math.PI, navy); sofa(-53.5, 0, -.6, 3.4, 0, navy); box(-53.5, 0, 2, 2, .42, 1.1, wood, true); { const h = mesh(new THREE.TorusGeometry(2.2, .09, 6, 40), lampM, -53.5, 6.6, 2, false); h.rotation.x = Math.PI / 2; h.userData.dyn = true; anims.push(t => { h.position.y = 6.6 + Math.sin(t * .8) * .08; h.rotation.z = t * .1; }); }
  // mess hall, south side
  label('식당', '', TY, -56, 3.2, 9.4, 1.8);
  for (const x of [-51, -57, -63]) for (const z of [11.4, 18]) { box(x, .72, z, 3.8, .07, 1.1, wood); for (const k of [-1.5, 1.5]) box(x + k, 0, z, .12, .72, .8, dark); collide(x, 0, z, 3.8, .8, 1.1); for (const q of [-1, 1]) { box(x, .4, z + q * .95, 3.6, .07, .36, org); for (const k of [-1.4, 1.4]) box(x + k, 0, z + q * .95, .08, .4, .3, dark); } for (const k of [-1.1, .1, 1.2]) { box(x + k, .79, z + (k > 0 ? .2 : -.2), .5, .03, .34, white); box(x + k - .1, .82, z + (k > 0 ? .2 : -.2), .16, .06, .16, k > 0 ? red : green); } }
  addBox(-71, 0, 14, .9, 1.05, 9, 'lobbyWall'); box(-71, 1.05, 14, 1.1, .06, 9.2, steel); for (let i = 0; i < 6; i++) { box(-71, 1.1, 10.4 + i * 1.45, .7, .1, 1.1, dark); box(-71, 1.18, 10.4 + i * 1.45, .55, .06, .9, [red, green, cream, org][i % 4]); } box(-71, 2.4, 14, .9, .08, 9, MS.glass); box(-71, 2.9, 14, 1.4, .7, 9.4, dark); box(-70.28, 3, 14, .02, .5, 8.8, scO);
  for (let i = 0; i < 4; i++) { box(-75.3, 0, 10.6 + i * 2.2, 1.2, 1, 2, steel, i === 0); box(-75.3, 1, 10.6 + i * 2.2, .9, .06, 1.6, dark); } collide(-75.3, 0, 14, 1.2, 1, 9);
  for (const [i, c] of [[0, scB], [1, scO], [2, scT]]) { box(-48 - i * 1.5, 0, 19.5, 1.3, 2.1, .9, dark, true); box(-48 - i * 1.5, .7, 19.03, 1, 1.2, .04, c); box(-48 - i * 1.5, .25, 19.03, .8, .25, .05, MS.black); }
  // rec room, north side: arcade cabinets, pool table, a wall screen
  label('오락실', '', TP, -51, 3.2, -5.2, 1.8);
  for (let i = 0; i < 5; i++) { const x = -47 - i * 1.5, c = [scT, scO, scB, new THREE.MeshBasicMaterial({ color: 0x7a2a9a }), scT][i]; box(x, 0, -13.2, 1, 1.95, 1, [red, navy, green, org, dark][i], true); box(x, 1.05, -12.66, .8, .6, .05, c); box(x, .85, -12.5, .9, .1, .45, MS.black); for (const k of [-.2, .05, .25]) box(x + k, .95, -12.45, .07, .05, .07, k < 0 ? MS.glowO : MS.glowT); box(x, 1.75, -12.64, .9, .18, .04, i % 2 ? MS.neonP : MS.neonC); }
  box(-49.5, 0, -8, 3, .7, 1.6, wood, true); box(-49.5, .7, -8, 3.2, .16, 1.8, wood); box(-49.5, .82, -8, 2.8, .06, 1.4, green); for (let i = 0; i < 9; i++) mesh(new THREE.SphereGeometry(.05, 8, 6), [red, cream, navy, org][i % 4], -50.6 + (i * .37) % 2.3, .93, -8.5 + (i * .53) % 1, false);
  sofa(-69.5, 0, -6.4, 4, Math.PI, red); box(-69.5, 0, -13.6, 5, .6, .7, wood, true); box(-69.5, .8, -13.9, 4.4, 2.3, .12, MS.black); box(-69.5, .9, -13.82, 4.2, 2.1, .02, scB); box(-69.5, 0, -9.4, 2.2, .4, 1, dark, true); for (const k of [-1, 1]) box(-69.5 + k * 3, 0, -13.5, .8, 1.7, .7, MS.black, true);
  for (const z of [-6, -9]) { box(-75.4, 0, z, .9, 2.4, 2.4, wood, true); for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) box(-74.98, .2 + r * .57, z - 1 + k * .25, .06, .32 + ((k * 7 + r) % 3) * .05, .17, [red, navy, green, org, cream][(k + r * 2) % 5]); }
  // upper south: bunk room
  label('숙소', '', TY, -56, F2 + 2.9, 9.2, 1.8);
  for (let i = 0; i < 6; i++) { const x = -48 - i * 4.4; for (const y of [.35, 1.55]) { box(x, F2 + y, 18.4, 1.1, .14, 2.3, dark); box(x, F2 + y + .14, 18.4, 1, .16, 2.2, white); box(x, F2 + y + .2, 18, 1.04, .14, 1.4, i % 2 ? navy : green); box(x, F2 + y + .3, 19.2, .7, .12, .4, cream); } for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * .54, F2, 18.4 + b * 1.14, .08, 2, .08, steel); collide(x, F2, 18.4, 1.2, 2, 2.4); box(x + 1.5, F2, 19.4, .9, 1.9, .8, i % 2 ? navy : dark, true); box(x + 1.5, F2 + 1.2, 18.98, .5, .04, .03, steel); }
  for (const x of [-52, -62]) { box(x, F2 + .7, 12, 2.4, .07, 1.2, wood); collide(x, F2, 12, 2.4, .76, 1.2); box(x, F2, 12, .3, .7, .6, dark); for (const k of [-1.7, 1.7]) box(x + k, F2, 12, .5, .45, .5, org, true); box(x - .5, F2 + .78, 12, .5, .3, .04, scT); } plant(-46.2, F2, 9.4); plant(-69, F2, 9.4);
  // upper north: medical bay
  label('의무실', '', TT, -56, F2 + 2.9, -5.2, 1.8);
  for (let i = 0; i < 5; i++) { const x = -48 - i * 4.3; box(x, F2 + .35, -12.4, 1.1, .16, 2.2, steel); box(x, F2 + .5, -12.4, 1, .18, 2.1, white); box(x, F2 + .56, -11.9, 1.04, .14, 1.1, i % 2 ? scT : S(0x8fc7c0, .9, 0)); box(x, F2 + .66, -13.2, .7, .12, .4, cream); for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * .48, F2, -12.4 + b, .07, .36, .07, steel); collide(x, F2, -12.4, 1.1, .8, 2.2); box(x + 1.1, F2, -13.4, .5, 1.3, .5, white, true); const m = box(x + 1.1, F2 + 1.32, -13.4, .6, .45, .1, MS.black); box(x + 1.1, F2 + 1.36, -13.34, .52, .36, .02, scT); const beat = dbox(x + 1.1, F2 + 1.5, -13.32, .06, .06, .01, MS.glowT, false); beat.userData.dyn = true; anims.push(t => { const k = (t * .6 + i * .3) % 1; beat.position.x = x + .88 + k * .44; beat.position.y = F2 + 1.52 + (Math.abs(k - .5) < .06 ? .1 : 0); }); if (i < 4) { box(x + 2.15, F2 + .3, -12.4, .05, 1.9, 2.6, S(0xbfe0dc, .95, 0)); collide(x + 2.15, F2, -12.4, .08, 2.2, 2.6); } }
  box(-73.5, F2, -11, 1, 2.3, 4, white, true); box(-72.98, F2 + 1.3, -11, .02, .9, 3.6, MS.glass); box(-75.7, F2 + 1.4, -6, .1, 1.2, .4, red); box(-75.7, F2 + 1.8, -6, .1, .4, 1.2, red); box(-66, F2, -7, 2.4, 1, 1, white, true); box(-66, F2 + 1, -7, .6, .4, .05, scT);
  box(-73, F2, 2, 1.4, .45, 3.4, navy, true); box(-75.6, F2 + 1.3, 2, .1, 1.5, 3.2, scr(0x1c2c4a));
  // ================= east: training and engineering =================
  board(45.1, 6.3, 2, Math.PI / 2, '훈련동', '1층 체력단련 · 정비고   2층 관제실 · 전시관', TB, 6);
  { // the walker in the bay: a big blocky machine on its service stand, breathing
    const g = new THREE.Group(), up = new THREE.Group(); g.position.set(54, 0, 2); group.add(g); g.add(up); const b = (p, x, y, z, w, h, d, m, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); p.add(o); }, hull = S(0xc9ced6, .35, .4), hd = S(0x323a48, .4, .5);
    for (const q of [-1, 1]) { b(g, q * 1, .22, -.2, 1, .44, 1.8, hd); b(g, q * 1, .95, .1, .6, 1.2, .7, hull, .18); b(g, q * 1, 1.62, .02, .72, .4, .8, org); b(g, q * .95, 2.25, -.1, .68, 1.1, .8, hull, -.2); b(up, q * 1.75, 4.5, 0, 1, .9, 1.3, hull, 0, q * -.15); b(up, q * 1.75, 4.95, 0, 1.05, .12, 1.36, org, 0, q * -.15); b(up, q * 1.95, 3.55, 0, .55, 1.2, .6, hd); b(up, q * 1.95, 2.75, -.7, .62, .62, 1.9, hull); b(up, q * 1.95, 2.75, -1.9, .3, .3, .7, hd); }
    b(up, 0, 2.95, 0, 1.6, .5, 1, hd); b(up, 0, 4.1, 0, 2.3, 1.9, 1.5, hull); b(up, 0, 4.3, -.8, 1.4, .9, .2, hd); b(up, 0, 4.35, -.92, 1.1, .5, .04, MS.glowT); b(up, 0, 5.35, -.1, .9, .55, .9, hull); b(up, 0, 5.38, -.57, .7, .14, .05, MS.glowO); b(up, .35, 5.85, .1, .05, .6, .05, hd); b(up, 0, 4.2, 1, 1.5, 1.4, .6, hd);
    g.rotation.y = -Math.PI / 2 - .35; mergeStatic(g); mergeStatic(up); up.userData.dyn = true; collide(54, 0, 2, 3.4, 5.6, 3); anims.push(t => { up.position.y = Math.sin(t * 1.1) * .04; up.rotation.y = Math.sin(t * .35) * .1; });
    for (const z of [-1.8, 5.8]) { addBox(54, 0, z, .5, 6.6, .5, 'dark'); box(54, .4, z, .56, 5.8, .12, MS.barrelY); } box(54, 6.6, 2, .5, .4, 8, dark); paint(54, 2, 7, 7, MS.paintO);
  }
  // gym, south side
  label('체력단련실', '', TB, 56, 3.2, 9.4, 1.8);
  for (let i = 0; i < 4; i++) { const x = 48 + i * 2.4; box(x, .12, 18.2, 1, .2, 2.4, MS.black); box(x, .32, 18.2, .8, .03, 2.2, dark); for (const k of [-.46, .46]) box(x + k, .3, 19.2, .07, 1.1, .07, steel); box(x, 1.35, 19.2, 1, .35, .12, dark); box(x, 1.4, 19.12, .7, .22, .02, scT); collide(x, 0, 18.2, 1, .34, 2.4); collide(x, 0, 19.2, 1, 1.7, .2); }
  for (const x of [60, 64]) { box(x, .4, 17, .5, .12, 1.6, red); box(x, 0, 17, .2, .4, 1.2, dark); collide(x, 0, 17, .6, .55, 1.7); for (const k of [-.7, .7]) box(x + k, 0, 17.9, .1, 1.4, .1, steel); box(x, 1.25, 17.9, 2.4, .06, .06, steel); for (const k of [-1.05, 1.05]) { const o = mesh(new THREE.CylinderGeometry(.34, .34, .14, 18), MS.black, x + k, 1.28, 17.9, false); o.rotation.z = Math.PI / 2; } }
  addBox(69.5, 0, 14, 5.6, .7, 5.6, 'dark'); box(69.5, .7, 14, 5.5, .04, 5.5, cream); for (const a of [-1, 1]) for (const b of [-1, 1]) { box(69.5 + a * 2.65, .7, 14 + b * 2.65, .16, 1.3, .16, a * b > 0 ? red : scB, true); } for (const y of [1.1, 1.5, 1.9]) for (const q of [-1, 1]) { box(69.5, y, 14 + q * 2.65, 5.3, .04, .04, white); if (q > 0) box(69.5 + q * 2.65, y, 14, .04, .04, 5.3, white); } addBox(66.2, 0, 14, 1, .35, 1.6, 'dark');
  for (let i = 0; i < 3; i++) { const g = new THREE.Group(); g.position.set(49 + i * 2.6, 3.85, 10.6); group.add(g); g.userData.dyn = true; const c = mesh(new THREE.CylinderGeometry(.24, .24, 1.3, 12), i % 2 ? navy : red, 0, 0, 0, false); g.add(c); c.position.y = -2.1; const r = mesh(new THREE.CylinderGeometry(.02, .02, 1.5, 6), steel, 0, 0, 0, false); g.add(r); r.position.y = -.75; anims.push(t => { g.rotation.x = Math.sin(t * 1.4 + i * 2) * .07; g.rotation.z = Math.cos(t * 1.1 + i) * .05; }); }
  // workshop, north side: benches, a buggy on a lift, tool walls
  label('정비고', '', TO, 51, 3.2, -5.2, 1.8);
  for (const x of [47.4, 51.2]) { box(x, 0, -13.2, 3.4, .95, 1.1, dark, true); box(x, .95, -13.2, 3.5, .06, 1.2, wood); box(x, 1.4, -13.9, 3.4, 1.4, .06, steel); for (let k = 0; k < 7; k++) box(x - 1.4 + k * .46, 1.6 + (k % 3) * .2, -13.84, .09, .5 + (k % 2) * .2, .05, [red, dark, org][k % 3]); box(x + .8, 1, -13.1, .5, .3, .35, k_(x), false); }
  function k_(x) { return x < 50 ? org : navy; }
  { const x = 68.5, z = -9; for (const k of [-1.2, 1.2]) { box(x + k, 0, z, .35, .8, 3.4, MS.barrelY, false); } collide(x, 0, z, 3.4, 2.3, 4.6); box(x, .95, z, 2, .3, 4, dark); box(x, 1.2, z - 1.3, 1.9, .5, 1.3, green); box(x, 1.2, z + 1.5, 1.9, .6, 1, green); box(x, 1.25, z + .3, 1.2, .5, .8, MS.black); for (const a of [-1, 1]) { for (const b of [-1.35, 1.35]) { const w = mesh(new THREE.CylinderGeometry(.5, .5, .36, 18), MS.black, x + a * 1.15, .95, z + b, false); w.rotation.z = Math.PI / 2; const h = mesh(new THREE.CylinderGeometry(.22, .22, .38, 10), steel, x + a * 1.15, .95, z + b, false); h.rotation.z = Math.PI / 2; } box(x + a * .85, 1.7, z - .5, .08, .9, .08, dark); box(x + a * .85, 1.7, z + 1, .08, .9, .08, dark); box(x + a * .6, 1.4, z - 1.98, .3, .18, .05, lampM); } box(x, 2.6, z + .25, 1.8, .06, 1.6, dark); }
  for (const [x, z, h] of [[74.8, -5.6, 1.2], [74.8, -7, 1.2], [74.8, -6.3, 2.4]]) { box(x, h - 1.2, z, 1.2, 1.2, 1.2, org, true); }
  // upper south: control room
  label('관제실', '', TB, 56, F2 + 2.9, 9.2, 1.8);
  for (let i = 0; i < 6; i++) for (const y of [1.2, 2.5]) { box(48 + i * 4.1, F2 + y, 19.8, 3.8, 1.2, .1, MS.black); const m = dbox(48 + i * 4.1, F2 + y + .06, 19.73, 3.6, 1.08, .02, [scT, scB, scO][(i + (y > 2 ? 1 : 0)) % 3], false); for (let k = 0; k < 5; k++) box(46.8 + i * 4.1 + k * .6, F2 + y + .12, 19.71, .34, .15 + ((k * 5 + i * 3) % 6) * .13, .02, i % 2 ? MS.glowT : MS.neonC); }
  for (const z of [16.2, 12.8]) for (const x of [50, 56, 62]) { box(x, F2, z, 4, .9, .9, dark, true); box(x, F2 + .9, z, 4.1, .05, 1, steel); for (const k of [-1.2, 0, 1.2]) { box(x + k, F2 + 1.02, z + .25, .9, .5, .05, MS.black); box(x + k, F2 + 1.06, z + .22, .82, .42, .02, k ? scT : scB); } box(x, F2 + .45, z - 1.1, .6, .1, .6, navy); box(x, F2 + .5, z - 1.4, .6, .7, .1, navy); box(x, F2, z - 1.1, .12, .45, .12, steel); }
  { const g = new THREE.Group(); g.position.set(71.5, F2 + 1.9, 14); group.add(g); g.userData.dyn = true; const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.9, 2), new THREE.MeshBasicMaterial({ color: 0x46a8ff, wireframe: true, transparent: true, opacity: .55 })); g.add(m); anims.push(t => { m.rotation.y = t * .4; }); cyl(71.5, F2, 14, 1.1, .8, dark, true, 20); cyl(71.5, F2 + .8, 14, 1, .04, MS.neonC, false, 20); }
  // upper north: exhibition hall
  label('전시관', '', TP, 56, F2 + 2.9, -5.2, 1.8);
  for (let i = 0; i < 6; i++) { const x = 48.4 + i * 4.2, y = F2 + .95; box(x, F2, -11.4, 1.5, .9, 1.5, dark, true); box(x, F2 + .9, -11.4, 1.54, .05, 1.54, i % 2 ? MS.glowT : MS.glowO); dbox(x, y, -11.4, 1.3, 1.6, 1.3, MS.glass, false); collide(x, y, -11.4, 1.4, 1.6, 1.4); const g = new THREE.Group(); g.position.set(x, y + .75, -11.4); group.add(g); g.userData.dyn = true; const b = (a, h, d, px, py, pz, m, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, h, d), m); o.position.set(px, py, pz); o.rotation.z = rz; g.add(o); };
    if (i === 0) { b(.5, .1, .5, 0, -.5, 0, MS.gold); b(.12, .4, .12, 0, -.3, 0, MS.gold); b(.6, .5, .5, 0, .15, 0, MS.gold); for (const q of [-1, 1]) b(.1, .35, .1, q * .4, .18, 0, MS.gold); } else if (i === 1) { b(.55, .5, .5, 0, 0, 0, green); b(.6, .12, .6, 0, -.2, 0, dark); b(.4, .12, .05, 0, .05, -.26, MS.glowT); } else if (i === 2) { b(.08, 1.1, .16, 0, .1, 0, steel, .5); b(.36, .08, .2, .25, -.36, 0, MS.gold, .5); b(.08, 1.1, .16, 0, .1, .1, steel, -.5); b(.36, .08, .2, -.25, -.36, .1, MS.gold, -.5); } else if (i === 3) { b(.7, .7, .06, 0, 0, 0, navy); b(.5, .5, .08, 0, 0, 0, MS.gold, .785); b(.2, .2, .1, 0, 0, 0, red, .785); } else if (i === 4) { for (let k = 0; k < 5; k++) b(.16, .16, .16, Math.cos(k * 1.26) * .28, Math.sin(k * 1.26) * .28, 0, MS.neonP, k); b(.28, .28, .28, 0, 0, 0, MS.black, .5); } else { b(.9, .14, .16, 0, 0, 0, dark); b(.3, .1, .1, -.55, .02, 0, steel); b(.14, .34, .1, .15, -.2, 0, org); b(.3, .1, .1, 0, .13, 0, MS.black); }
    mergeStatic(g); anims.push(t => { g.rotation.y = t * .5 + i; }); }
  for (const x of [50, 56, 62]) { box(x, F2, -6.8, 2.6, .45, .7, wood, true); }
  box(73, F2, 2, 1.4, .45, 3.4, navy, true);

  // ================= the outer range =================
  // the long line: a sniping deck on the canopy roof, plates out to 120 m
  for (let i = 0; i < 10; i++) addBox(-39.5 + i, 0, -50, 1, (i + 1) * .465, 2.4, 'metal'); board(-40.2, 2.4, -48.05, Math.PI, '저격 발판 ↗', '100m · 120m', TT, 3.4); for (const x of [-24, -12, 0, 12, 24]) { addBox(x, 4.65, -54.7, 5, .8, .35, 'low'); }
  for (const d of [90, 100, 110, 120]) { paint(0, -52 - d, 70, .12, MS.paintW); floorText(d + 'm', -32, -52 - d + .9, 2.4); }
  for (const [x, d] of [[-10, 100], [8, 100], [0, 120], [-18, 120]]) { info.dummies.push({ p: new V3(x, 0, -52 - d), yaw: Math.PI }); label(d + 'm', '', '#f2c14e', x, 2.7, -52 - d, 2); }
  for (const [x, z, a, s] of [[8, -92, 7, .7], [-6, -146, 12, .8]]) info.dummies.push({ p: new V3(x, 0, z), yaw: Math.PI, move: { amp: a, speed: s } });
  // west: close-quarters house with catwalks over it
  { const X = -60, Z = -78, w = (x, z, a, d, h = 3.1) => addBox(X + x, 0, Z + z, a, h, d, 'wall2');
    label('근접전 훈련장', '방 6개 · 위쪽 통로', TO, X, 6.6, Z + 17, 3.4); for (const x of [-13, 13]) w(x, 0, .3, 34); for (const [x, a] of [[-8, 10], [8, 10]]) for (const z of [-17, 17]) w(x, z, a, .3);
    w(-7.8, 6, 10, .3); w(8.8, 6, 8, .3); w(-9, -6, 7.7, .3); w(6, -6, 11, .3); w(0, 12.2, .3, 6); w(-4, -12.5, .3, 5); w(4, -9, .3, 3); w(4, 0, .3, 6); w(-5, 1.5, .3, 5);
    for (const [x, z] of [[-9, 11], [8, 10], [-8.5, 0], [9, 0], [-9, -12], [8.5, -12]]) info.dummies.push({ p: new V3(X + x, 0, Z + z), yaw: x < 0 ? -Math.PI / 2 : Math.PI / 2 });
    for (const [x, z] of [[-3, 9], [2, 2], [-1.5, -9], [10, 3.5], [-11, 3.6]]) addBox(X + x, 0, Z + z, 1.2, 1.1, 1.2, 'crate');
    for (const [x, z, a, d] of [[0, 6, 26, 1.8], [0, -6, 26, 1.8], [-12, 0, 1.8, 10.2], [12, 0, 1.8, 10.2]]) addBox(X + x, 3.1, Z + z, a, .2, d, 'metal'); for (let i = 0; i < 7; i++) addBox(X + 20.5 - i, 0, Z + 6, 1, (i + 1) * 3.3 / 7, 1.8, 'metal'); for (const [x, z, a, d] of [[0, 6.9, 26, .06], [0, -6.9, 26, .06]]) { dbox(X + x, 4.2, Z + z, a, .06, d, MS.glowO, false); } }
  // west, further out: a four-storey tower to clear on the way up
  { const X = -60, Z = -124; label('점령 타워', '층마다 표적', TP, X, 14.6, Z, 3.6);
    for (let f = 1; f <= 4; f++) { const y = f * 3.2; addBox(X, y - .25, Z, 10, .25, 10, 'plat'); if (f < 4) info.dummies.push({ p: new V3(X + (f % 2 ? 2.5 : -2.5), y, Z + (f % 2 ? -2 : 2)), yaw: f % 2 ? 0 : Math.PI }); for (const [x, z, w, d] of [[0, f % 2 ? -4.9 : 4.9, 10, .2], [f % 2 ? -4.9 : 4.9, 0, .2, 10]]) addBox(X + x, y, Z + z, w, .9, d, 'low'); addBox(X + (f % 2 ? -1.5 : 1.5), y, Z + (f % 2 ? 1 : -1), 1.4, 1.1, 1.4, 'crate');
      const s = f % 2 ? 1 : -1, y0 = y - 3.2; for (let i = 0; i < 7; i++) { const h = (i + 1) * 3.2 / 7; addBox(X + s * 6.1, y0 + (y0 ? h - .46 : 0), Z - s * (4.5 - i), 2.2, y0 ? .46 : h, 1, 'metal'); } if (f < 4) addBox(X + s * 6.1, y - .25, Z + s * 3.8, 2.2, .25, 2.4, 'metal'); else addBox(X + s * 6.1, y - .25, Z + s * 3.8, 2.2, .25, 2.4, 'metal'); addBox(X - s * 6.1, y - .25, Z + s * 4.2, 2.2, .25, 1.6, 'metal'); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) addBox(X + a * 4.7, 0, Z + b * 4.7, .5, 12.6, .5, 'dark'); }
  // east: the climbing course, against the clock
  { const X = 60; label('파쿠르 코스', '출발선을 밟으면 시작', TT, 50, 4.4, -56, 3.2); C.padZone(50, -56, '#2de2c9', '파쿠르', '초록 끝까지', 'trialRun', info.zones);
    const P = [[55, -60, .8, 3.4], [60, -63, 1.6, 3], [66, -66, 2.4, 3], [70, -72, 3.2, 2.6], [66, -78, 4, 2.6], [60, -80, 4.6, 2.4], [54, -83, 5.2, 2.4], [50, -89, 5.8, 2.6], [54, -95, 6.4, 2.2], [60, -98, 7, 2.2], [66, -101, 7.4, 2.4], [70, -107, 8, 2.6], [65, -112, 8.6, 2.2], [59, -115, 9.2, 2.2], [53, -118, 9.6, 2.6], [51, -125, 8.4, 3], [56, -131, 7.6, 2.4], [63, -134, 7.6, 5]];
    P.forEach(([x, z, y, w], i) => { const e = i === P.length - 1; addBox(x, y - .4, z, w, .4, w, e ? 'plat' : 'metal'); box(x, y - .46, z, w + .1, .07, w + .1, e ? MS.glowT : MS.glowO); addBox(x, 0, z, .5, y - .4, .5, 'dark'); }); const G = P[P.length - 1]; cyl(G[0], G[2], G[1], 1.5, .06, MS.glowT, false, 24); info.zones.push({ kind: 'trialGoal', p: new V3(G[0], G[2], G[1]), r: 1.7, y: G[2] }); label('도착', '', T7, G[0], G[2] + 3, G[1], 2.4); info.pads.push(new V3(48, 0, -72), new V3(72, 0, -96)); }
  // centre back: blast pit for launchers and grenades; timed shoot at the firing line
  { const X = 32, Z = -152; label('폭발물 구역', '로켓 · 수류탄', TO, X, 7.4, Z + 8, 3); for (const [x, z, w, d] of [[0, 8, 16, .8], [-8, 0, .8, 16], [8, 0, .8, 16]]) addBox(X + x, 0, Z + z, w, z ? 1.1 : 2.6, d, 'sandBrick'); for (const [x, y, z] of [[-3, 0, -2], [-1, 0, -2], [-2, 2, -2], [3, 0, 1], [3, 2, 1], [4.9, 0, 1]]) addBox(X + x, y, Z + z, 2, 2, 2, 'crate'); info.dummies.push({ p: new V3(X, 0, Z - 4.5), yaw: Math.PI }, { p: new V3(X + 1.6, 0, Z - 4.5), yaw: Math.PI }, { p: new V3(X - 1.6, 0, Z - 4.5), yaw: Math.PI }); }
  C.padZone(-9, -49.8, '#ffd166', '타임어택', '30초 · 표적 많이 쓰러뜨리기', 'trialShoot', info.zones);
}
