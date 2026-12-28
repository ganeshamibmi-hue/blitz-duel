// Every weapon you can hold. Guns are drawn as machined parts: side profiles extruded with rounded corners and worn, bevelled
// edges, turned barrels, rails, pins and screws. pack() then folds each moving part into one mesh per finish.
import * as THREE from '../three.module.js';
import { M, TX, G, C, D, anchor, placeSeg, mergeStatic, arrowModel, kunai, UTILS, UTIL_ITEMS } from './models.js';
const V3 = THREE.Vector3, TAU = Math.PI * 2, V2 = THREE.Vector2;
const rand = (a, b) => a + Math.random() * (b - a);
const phys = (color, metalness, roughness, cc = .5, ccr = .3, extra = {}) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat: cc, clearcoatRoughness: ccr, ...extra });
const mk = (r, P, o) => Object.assign({ root: r, P }, o);

// ---------------- finishes ----------------
M.ivory = phys(0xe8dcc0, 0, .4, .5, .2); M.glowC = new THREE.MeshBasicMaterial({ color: 0x5ff6ff }); M.pearl = phys(0xf2f4f6, .1, .3, .8, .1);
M.goldF = phys(0xd8a84a, 1, .22, .4, .2);
M.gunE = phys(0x6d737b, .85, .36, .1, .5);   // bare metal showing through on worn edges
M.blade = phys(0xb4bac2, .92, .27, .15, .3); // ground and polished, not a mirror
M.rub = phys(0x131416, 0, .88, 0, 1);        // rubber
M.dark = new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 1, metalness: 0 }); // ports, slots, bores
for (const k of ['ivory', 'pearl', 'blade', 'gunE']) M[k].envMapIntensity = .85; M.goldF.envMapIntensity = 1.1; M.dark.envMapIntensity = 0;
{ // fine surface detail (kept out of the way when parts are baked together for bots: userData.micro)
  const tx = (s, draw, rx, ry, srgb) => { const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); draw(g, s); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };
  const noise = (g, s, n, a, b, al) => { for (let i = 0; i < n; i++) { const v = rand(a, b) | 0; g.fillStyle = `rgba(${v},${v},${v},${al})`; g.fillRect(rand(0, s), rand(0, s), rand(1, 2.5), rand(1, 2.5)); } };
  const grain = tx(256, (g, s) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, s, s); noise(g, s, 9000, 140, 255, .5); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(90,90,90,${rand(.15, .5)})`; g.lineWidth = rand(.4, 1); g.beginPath(); const x = rand(0, s), y = rand(0, s); g.moveTo(x, y); g.lineTo(x + rand(-40, 40), y + rand(-10, 10)); g.stroke(); } }, 9, 9);
  const brush = tx(256, (g, s) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, s, s); for (let i = 0; i < 900; i++) { const v = rand(110, 255) | 0; g.fillStyle = `rgba(${v},${v},${v},.3)`; g.fillRect(rand(-40, s), rand(0, s), rand(20, 120), 1); } }, 6, 14);
  const pebble = tx(256, (g, s) => { g.fillStyle = '#999'; g.fillRect(0, 0, s, s); for (let i = 0; i < 2600; i++) { const v = Math.random() < .5 ? 225 : 90; g.fillStyle = `rgba(${v},${v},${v},.45)`; g.beginPath(); g.arc(rand(0, s), rand(0, s), rand(1, 2.4), 0, 7); g.fill(); } }, 22, 22);
  const wood = tx(512, (g, s) => { g.fillStyle = '#c9b8a6'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 230; i++) { const y0 = rand(0, s), a = rand(2, 14), f = rand(.004, .012), ph = rand(0, 6); g.strokeStyle = Math.random() < .6 ? `rgba(70,34,16,${rand(.06, .34)})` : `rgba(255,226,190,${rand(.05, .2)})`; g.lineWidth = rand(.6, 3.4); for (const dy of [-s, 0, s]) { g.beginPath(); for (let x = 0; x <= s; x += 16) { const w = Math.sin(x / s * TAU + ph) * a + Math.sin(x / s * TAU * 3 + ph * 2) * a * .3; x ? g.lineTo(x, y0 + dy + w) : g.moveTo(x, y0 + dy + w); } g.stroke(); } }
    noise(g, s, 2500, 40, 90, .12); }, 2.2, 7, true);
  const mat = (k, o) => { Object.assign(M[k], o); M[k].userData.micro = true; };
  for (const k of ['gun', 'gunL', 'olive', 'tan', 'white', 'teal', 'orange', 'yellow', 'red']) mat(k, { roughnessMap: grain });
  for (const k of ['steel', 'blade']) mat(k, { roughnessMap: brush });
  mat('poly', { roughnessMap: pebble, bumpMap: pebble, bumpScale: .35 }); mat('rub', { bumpMap: pebble, bumpScale: .8 });
  mat('wood', { map: wood, roughnessMap: grain }); M.wood.color.setHex(0x74452a);
}
const EDGE = new Map([[M.gun, M.gunE], [M.wood, null]]);

// ---------------- geometry kit ----------------
// split shared vertices and smooth only across shallow angles: crisp machined edges, soft curves
function crease(g0, deg = 32) {
  const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = p.count, F = new Float32Array(n), N = new Float32Array(n * 3), at = new Map(), cs = Math.cos(deg * Math.PI / 180);
  const a = new V3(), b = new V3(), c = new V3(), fn = [];
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const q = b.sub(a).cross(c.sub(a)), A = q.length(); fn.push([A ? q.x / A : 0, A ? q.y / A : 1, A ? q.z / A : 0, A]); }
  const key = i => Math.round(p.getX(i) * 2e4) + '_' + Math.round(p.getY(i) * 2e4) + '_' + Math.round(p.getZ(i) * 2e4), ks = [];
  for (let i = 0; i < n; i++) { const k = key(i); ks.push(k); (at.get(k) || at.set(k, []).get(k)).push((i / 3) | 0); }
  for (let i = 0; i < n; i++) { const f = fn[(i / 3) | 0]; let x = 0, y = 0, z = 0; for (const j of at.get(ks[i])) { const q = fn[j]; if (f[0] * q[0] + f[1] * q[1] + f[2] * q[2] >= cs) { x += q[0] * q[3]; y += q[1] * q[3]; z += q[2] * q[3]; } } const L = Math.hypot(x, y, z) || 1; if (L === 1 && !x && !y && !z) { x = f[0]; y = f[1]; z = f[2]; } N[i * 3] = x / L; N[i * 3 + 1] = y / L; N[i * 3 + 2] = z / L; }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g;
}
// move the triangles a test picks to the end and remember where they start (they become the worn edge when packed)
function markEdge(g, test) {
  const n = g.attributes.position.count / 3, keep = [], edge = []; const N = g.attributes.normal; for (let i = 0; i < n; i++) (test(N.getX(i * 3), N.getY(i * 3), N.getZ(i * 3)) ? edge : keep).push(i);
  if (!edge.length || !keep.length) return g; const o = [...keep, ...edge];
  for (const k of ['position', 'normal', 'uv']) { const A = g.attributes[k], s = A.itemSize * 3, src = A.array.slice(); o.forEach((t, i) => A.array.set(src.subarray(t * s, t * s + s), i * s)); }
  g.clearGroups(); g.userData.edgeFrom = keep.length * 3; return g;
}
// polygon with rounded corners: [x, y, radius]
function outline(pts, S = THREE.Shape) {
  const s = new S(), n = pts.length, a = new V2(), b = new V2();
  for (let i = 0; i < n; i++) {
    const [x, y, r = 0] = pts[i], P = pts[(i + n - 1) % n], Q = pts[(i + 1) % n]; a.set(P[0] - x, P[1] - y); b.set(Q[0] - x, Q[1] - y); const la = a.length(), lb = b.length(), k = Math.min(r, la * .49, lb * .49);
    if (k > 1e-4) { a.multiplyScalar(k / la); b.multiplyScalar(k / lb); i ? s.lineTo(x + a.x, y + a.y) : s.moveTo(x + a.x, y + a.y); s.quadraticCurveTo(x, y, x + b.x, y + b.y); } else i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.closePath(); return s;
}
function extr(pts, d, o) {
  const s = outline(pts); for (const h of o.h || []) s.holes.push(outline(h, THREE.Path));
  const b = Math.min(o.b ?? .0022, d * .45);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: o.rd ? 3 : 1, curveSegments: o.cs || 4 }); g.translate(0, 0, -Math.max(1e-4, d - 2 * b) / 2); return g;
}
const put = (p, g, m, o) => { const q = new THREE.Mesh(g, m); q.position.set(o.x || 0, o.y || 0, o.z || 0); q.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); p.add(q); return q; };
// side profile [z, y, r] extruded w wide across x. o: b bevel, h holes, rd rounded (grips), x y z rx ry rz
function X(p, w, pts, m, o = {}) {
  const f = q => q.map(([z, y, r]) => [-z, y, r]), g = extr(f(pts), w, { ...o, h: (o.h || []).map(f) }); g.rotateY(Math.PI / 2);
  const c = crease(g, o.rd ? 50 : 32); return put(p, o.rd ? c : markEdge(c, x => Math.abs(x) > .2 && Math.abs(x) < .97), m, o);
}
// front profile [x, y, r] extruded d long along z
function F(p, d, pts, m, o = {}) { const c = crease(extr(pts, d, o), o.rd ? 50 : 32); return put(p, o.rd ? c : markEdge(c, (x, y, z) => Math.abs(z) > .2 && Math.abs(z) < .97), m, o); }
const rect = (w, h, r = .003, y = 0) => [[-w / 2, y - h / 2, r], [w / 2, y - h / 2, r], [w / 2, y + h / 2, r], [-w / 2, y + h / 2, r]];
const oct = (w, h, c, y = 0) => [[-w / 2 + c, y - h / 2], [w / 2 - c, y - h / 2], [w / 2, y - h / 2 + c], [w / 2, y + h / 2 - c], [w / 2 - c, y + h / 2], [-w / 2 + c, y + h / 2], [-w / 2, y + h / 2 - c], [-w / 2, y - h / 2 + c]];
const slot = (z0, z1, y0, y1, r = .004) => [[z0, y0, r], [z1, y0, r], [z1, y1, r], [z0, y1, r]];
// chamfered box
function B(p, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const s = Math.min(w, h, d); let g;
  if (s < .007) g = new THREE.BoxGeometry(w, h, d);
  else { const b = Math.min(.0026, s * .16), a = w / 2, c = h / 2, e = d / 2, v = [], q = (A, B, C, D) => v.push(...A, ...B, ...C, ...A, ...C, ...D), add = (ax, s1) => { // one face
      const H = [a, c, e], i = ax, j = (ax + 1) % 3, k = (ax + 2) % 3, P = (u, w2) => { const o = [0, 0, 0]; o[i] = s1 * H[i]; o[j] = u * (H[j] - b); o[k] = w2 * (H[k] - b); return o; }; s1 > 0 ? q(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)) : q(P(-1, 1), P(1, 1), P(1, -1), P(-1, -1)); };
    for (let i = 0; i < 3; i++) { add(i, 1); add(i, -1); }
    const eg = v.length / 3, H = [a, c, e], pt = (i, si, j, sj, k, sk, on) => { const o = [0, 0, 0]; o[i] = si * (on === i ? H[i] : H[i] - b); o[j] = sj * (on === j ? H[j] : H[j] - b); o[k] = sk * (on === k ? H[k] : H[k] - b); return o; };
    const tri = (A, B, C) => { const n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])]; n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) > 0 ? v.push(...A, ...B, ...C) : v.push(...A, ...C, ...B); };
    for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3; for (const si of [-1, 1]) for (const sj of [-1, 1]) { const A = pt(i, si, j, sj, k, -1, i), Bq = pt(i, si, j, sj, k, 1, i), Cq = pt(i, si, j, sj, k, 1, j), Dq = pt(i, si, j, sj, k, -1, j); tri(A, Bq, Cq); tri(A, Cq, Dq); } }
    for (const x1 of [-1, 1]) for (const y1 of [-1, 1]) for (const z1 of [-1, 1]) tri(pt(0, x1, 1, y1, 2, z1, 0), pt(0, x1, 1, y1, 2, z1, 1), pt(0, x1, 1, y1, 2, z1, 2));
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals(); g.userData.edgeFrom = eg; }
  return put(p, g, m, { x, y, z, rx, ry, rz });
}
// turned part along z: [z, radius] from back to front
function L(p, pts, m, x = 0, y = 0, z = 0, sg = 20) { const g = new THREE.LatheGeometry(pts.map(a => new V2(Math.max(a[1], 1e-5), -a[0])), sg); g.rotateX(-Math.PI / 2); return put(p, crease(g, 34), m, { x, y, z }); }
function T(p, pts, r, m, n = 16, rs = 8) { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => new V3(...a)), false, 'catmullrom', .3), n, r, rs), m); p.add(o); return o; }
const sphere = (p, r, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), m); o.position.set(x, y, z); p.add(o); return o; };
const pin = (p, z, y, w, r = .004, m = M.gunL) => { const o = D(p, r, r, w, m, 0, y, z, 10); o.rotation.z = Math.PI / 2; B(p, w + .0006, .001, r * 1.3, M.dark, 0, y, z, .6); return o; };
const ring = (p, R, r, m, x, y, z, seg = 24) => { const o = new THREE.Mesh(new THREE.TorusGeometry(R, r, 8, seg), m); o.position.set(x, y, z); p.add(o); return o; };
// picatinny rail from z1 (rear) to z0 (front), top at y
function rail(p, z0, z1, y, w = .021, m = M.gun) {
  F(p, z1 - z0, [[-w * .3, y - .011], [w * .3, y - .011], [w * .3, y - .0075], [w * .5, y - .005], [w * .42, y - .0035], [-w * .42, y - .0035], [-w * .5, y - .005], [-w * .3, y - .0075]], m, { z: (z0 + z1) / 2, b: 0 });
  const n = Math.floor((z1 - z0) / .0105); for (let i = 0; i < n; i++) B(p, w * .86, .0045, .0058, m, 0, y - .0022, z0 + .005 + i * .0105);
}
// side rail
function sideRail(p, z0, z1, x, y, m = M.gun) { const g = G(p, x, y, 0); g.rotation.z = x > 0 ? -Math.PI / 2 : Math.PI / 2; rail(g, z0, z1, .008, .018, m); return g; }
const guard = (p, z0, z1, y0, y1, w = .01, m = M.gun, t = .0035) => X(p, w, [[z1, y1], [z0, y1], [z0 + .002, y0, .014], [z1 - .003, y0, .012]], m, { b: .0012, h: [[[z1 - t, y1 - t * .3], [z0 + t, y1 - t * .3], [z0 + t + .002, y0 + t, .012], [z1 - t - .003, y0 + t, .01]]] });
const trig = (p, z, y, m = M.gunL) => X(p, .0065, [[z + .005, y + .006], [z - .004, y + .006], [z - .003, y - .008, .01], [z - .009, y - .021], [z - .005, y - .022], [z + .003, y - .009, .01]], m, { b: .001 });
// pistol grip with finger swell, stippled panels and a base plate
function grip(p, z, y, m = M.poly, w = .031, len = .1, lean = .3) {
  const g = G(p, 0, y, z); g.rotation.x = -lean;
  X(g, w, [[-.024, .012], [.026, .012, .008], [.031, -.012, .012], [.027, -len * .55, .03], [.031, -len, .005], [-.021, -len, .005], [-.02, -len * .72, .012], [-.025, -len * .55, .012], [-.02, -len * .38, .012], [-.026, -.012, .01]], m, { rd: 1, b: .0085 });
  X(g, w + .0016, [[-.014, -.012, .006], [.019, -.012, .006], [.018, -len * .55, .01], [.022, -len + .012, .004], [-.012, -len + .012, .004]], M.rub, { b: .0015 });
  for (let i = 0; i < 6; i++) B(g, w + .003, .0014, .024, m, 0, -.022 - i * .0115, .004);
  return g;
}
// optics
function bore(p, z, y, r, m = M.dark) { const o = new THREE.Mesh(new THREE.CircleGeometry(r, 18), m); o.position.set(0, y, z); o.rotation.y = Math.PI; p.add(o); return o; }
function redDot(p, y, z, w = .046, col = M.glowR) { // closed reflex sight on a riser
  const h = .044, o = oct(w + .009, h + .011, .009, y), i = oct(w, h, .007, y);
  F(p, .03, o, M.gun, { z, h: [i.slice().reverse()], b: .0016 }); F(p, .012, oct(w + .012, h + .014, .01, y), M.poly, { z: z - .014, h: [oct(w + .001, h + .001, .007, y).reverse()], b: .0012 });
  X(p, .03, [[z + .034, y - .046], [z - .03, y - .046], [z - .024, y - .027, .003], [z + .03, y - .027, .003]], M.gun); B(p, .037, .008, .05, M.gun, 0, y - .042, z);
  D(p, .0058, .0058, .012, M.gunL, w / 2 + .008, y, z + .002, 14).rotation.z = Math.PI / 2; B(p, .007, .012, .02, M.poly, -(w / 2 + .006), y - .006, z);
  for (const s of [-1, 1]) { const b = D(p, .0036, .0036, .006, M.gunL, s * .019, y - .043, z - .012, 8); b.rotation.z = Math.PI / 2; }
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.glass); gl.position.set(0, y, z - .012); p.add(gl); sphere(p, .0013, col, 0, y, z - .013);
}
function holo(p, y, z, col = M.glowR) { redDot(p, y, z, .046, M.glowR === col ? col : col); const r = ring(p, .008, .0007, col, 0, y, z - .0135, 32); return r; }
function scope(p, y, z, len = .3, mat = M.gun, big = .036) {
  p.userData.scoped = true; const sc = G(p, 0, y, z), h = len / 2, f = -h - .09, e = h + .055;
  L(sc, [[e, .0245], [e, .0285], [e - .012, .0295], [e - .05, .0285], [e - .062, .0195], [.04, .0175], [.038, .0215], [-.05, .0215], [-.052, .0175], [-h + .01, .0175], [-h - .04, big - .002], [f + .012, big], [f + .01, big + .0014], [f, big + .0014], [f, big - .004]], mat, 0, 0, 0, 28);
  for (let i = 0; i < 9; i++) ring(sc, .0292, .0007, M.rub, 0, 0, e - .016 - i * .0035, 24);
  for (const [x, yy, rz] of [[0, .026, 0], [.026, 0, Math.PI / 2]]) { const t = G(sc, x, yy, -.006); t.rotation.z = -rz; D(t, .0125, .0135, .012, mat, 0, 0, 0, 20); D(t, .0115, .0115, .013, M.gunL, 0, .011, 0, 20); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; B(t, .0014, .011, .0014, M.dark, Math.cos(a) * .0116, .011, Math.sin(a) * .0116); } B(t, .0012, .004, .0012, M.white, 0, .004, .0134); }
  const l1 = new THREE.Mesh(new THREE.CircleGeometry(big - .004, 28), M.glass); l1.position.z = f + .004; l1.rotation.y = Math.PI; sc.add(l1); const l2 = new THREE.Mesh(new THREE.CircleGeometry(.0245, 24), M.glass); l2.position.z = e - .003; sc.add(l2);
  for (const q of [-h * .62, h * .42]) { F(sc, .017, [[-.0225, -.006], [-.0225, .012, .01], [-.012, .0225, .01], [.012, .0225, .01], [.0225, .012, .01], [.0225, -.006], [.0165, -.024], [.0165, -.042], [-.0165, -.042], [-.0165, -.024]], M.gun, { z: q, h: [[[-.016, -.007, .009], [-.009, .016, .009], [.009, .016, .009], [.016, -.007, .009], [0, -.018, .01]]] }); for (const s of [-1, 1]) for (const d of [-.004, .004]) D(sc, .0018, .0018, .003, M.gunL, s * .0195, .0185, q + d, 6); }
  return sc;
}
const post = (p, z, y, h = .02, dot = M.glowO, wings = true) => { X(p, .003, [[z + .004, y - h], [z - .004, y - h], [z - .0015, y], [z + .003, y]], M.gun, { b: .0006 }); if (dot) sphere(p, .0016, dot, 0, y - .001, z + .0036); if (wings) for (const s of [-1, 1]) X(p, .0028, [[z + .008, y - h], [z - .008, y - h], [z - .004, y + .004, .004], [z + .004, y + .004, .004]], M.gun, { x: s * .0115, b: .0007 }); };
const notch = (p, z, y, w = .02, h = .012) => F(p, .008, [[-w / 2, y - h], [w / 2, y - h], [w / 2, y + .001], [.0035, y + .001], [.0035, y - .006], [-.0035, y - .006], [-.0035, y + .001], [-w / 2, y + .001]], M.gun, { z, b: .0007 });
const ghost = (p, z, y) => { const r = ring(p, .0075, .0016, M.gun, 0, y, z, 20); F(p, .012, [[-.012, y - .02], [.012, y - .02], [.006, y - .008], [-.006, y - .008]], M.gun, { z }); return r; };
// muzzle devices, front at z
function birdcage(p, z, y, r = .0115, len = .048, m = M.gun) { L(p, [[z + len, r * .85], [z + len, r], [z + len - .004, r * 1.08], [z + .004, r * 1.08], [z, r * .95], [z, r * .55]], m, 0, y, 0, 18); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI + .3; const s = B(p, .003, .003, len * .55, M.dark, Math.cos(a) * r * 1.03, y + Math.sin(a) * r * 1.03, z + len * .42); s.rotation.z = a; } bore(p, z - .0004, y, r * .5); }
function brake(p, z, y, w = .034, h = .026, len = .075, m = M.gun, n = 3) { X(p, w, [[z + len, y - h * .35, .003], [z + len, y + h * .35, .003], [z + len - .014, y + h / 2, .003], [z, y + h / 2, .003], [z, y - h / 2, .003], [z + len - .014, y - h / 2, .003]], m, { b: .004, h: Array.from({ length: n }, (_, i) => slot(z + .01 + i * (len - .026) / n, z + .01 + i * (len - .026) / n + .011, y - h * .33, y + h * .33, .002)) }); bore(p, z - .0004, y, .007); }
function suppressor(p, z, y, len = .2, r = .021, m = M.gun) { L(p, [[z + len, r * .6], [z + len, r * .92], [z + len - .012, r], [z + .008, r], [z, r * .9], [z, r * .4]], m, 0, y, 0, 24); for (let i = 0; i < 3; i++) ring(p, r, .0008, M.dark, 0, y, z + len * (.2 + i * .3), 28); bore(p, z - .0004, y, r * .38); }
const barrel = (p, z0, z1, y, r, m = M.gun, sg = 18) => L(p, [[z1, r], [z0 + .003, r], [z0, r * .85], [z0, r * .55]], m, 0, y, 0, sg);
// curved or straight box magazine in the group's own space: top at y 0, floorplate at the bottom
function boxMag(g, w, len, d, m, o = {}) {
  const n = 6, c = o.curve || 0, lean = o.lean || 0, f = [], b = []; for (let i = 0; i <= n; i++) { const t = i / n, y = -len * t, z = -(lean * t * len + c * t * t * len); f.push([z - d / 2, y + .01]); b.push([z + d / 2, y + .01]); }
  X(g, w, [...f, ...b.reverse()], m, { b: .003 });
  const e = f[n], a = Math.atan(lean + 2 * c); const base = G(g, 0, e[1], e[0] + d / 2); base.rotation.x = a; B(base, w + .005, .011, d + .007, o.base || M.poly, 0, -.003, 0);
  for (let i = 0; i < (o.ribs ?? 3); i++) { const t = .3 + i * .17, y = -len * t + .01, z = -(lean * t * len + c * t * t * len); B(g, w + .0016, .0028, d * .76, o.rib || M.dark, 0, y, z, Math.atan(lean + 2 * c * t)); }
  if (o.window) X(g, w + .001, [[-(lean * .2 + c * .04) * len + d * .3, -len * .2], [-(lean * .2 + c * .04) * len + d * .18, -len * .2], [-(lean * .8 + c * .64) * len + d * .18, -len * .8], [-(lean * .8 + c * .64) * len + d * .3, -len * .8]], M.dark, { b: .0004 });
  X(g, w * .62, [[d * .3, .012], [-d * .42, .012], [-d * .5, .018, .003], [-d * .36, .023, .003], [d * .3, .021]], M.brass, { b: .003 });
}
const rivets = (p, list, w, r = .0035, m = M.gunL) => { for (const [z, y] of list) { const o = D(p, r, r, w, m, 0, y, z, 8); o.rotation.z = Math.PI / 2; } };
const swivel = (p, z, y) => { const o = ring(p, .0095, .0016, M.gunL, 0, y - .009, z, 14); o.rotation.y = Math.PI / 2; };

// merge everything that never moves on its own; parts the animations hold on to (P) stay separate
const uvs = (g, W) => { // box projection in metres so grain and finishes run evenly over the whole weapon
  const p = g.attributes.position, n = g.attributes.normal; if (!p || !n) return; const u = new Float32Array(p.count * 2), v = new V3(), N = new V3(), R = new THREE.Matrix3().getNormalMatrix(W);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(W); N.fromBufferAttribute(n, i).applyMatrix3(R); const ax = Math.abs(N.x), ay = Math.abs(N.y), az = Math.abs(N.z); if (az > ax && az > ay) { u[i * 2] = v.x; u[i * 2 + 1] = v.y; } else if (ay > ax) { u[i * 2] = v.z; u[i * 2 + 1] = v.x + .37; } else { u[i * 2] = v.z; u[i * 2 + 1] = v.y; } }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); };
// the same mapping for a loose model (thrown items wearing a finish)
export function metreUV(root) { root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(); root.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) { o.geometry = o.geometry.clone(); uvs(o.geometry, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); } }); }
export function pack(m) {
  const keep = new Set(), look = (v, d) => { if (!v || typeof v !== 'object') return; if (v.isObject3D) { keep.add(v); return; } if (d < 3) for (const q of Array.isArray(v) ? v : Object.values(v)) look(q, d + 1); }; look(m.P, 0);
  const groups = []; m.root.traverse(o => { if (!o.isMesh && !o.isSprite) groups.push(o); });
  m.root.updateMatrixWorld(true); const inv = m.root.matrixWorld.clone().invert();
  for (const g of groups) for (const o of [...g.children]) {
    if (!o.isMesh || o.material.isMeshBasicMaterial || o.material.map === TX.slash) continue;
    if (!keep.has(o) || o === m.P.ch || o === m.P.ham) { const W = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); o.geometry = o.geometry.clone(); uvs(o.geometry, W); }
    const e = o.geometry.userData.edgeFrom, em = EDGE.get(o.material); if (e === undefined || !em || keep.has(o)) continue;
    const g0 = o.geometry, cut = (a, b) => { const q = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const A = g0.attributes[k]; q.setAttribute(k, new THREE.BufferAttribute(A.array.slice(a * A.itemSize, b * A.itemSize), A.itemSize)); } return q; };
    const wear = new THREE.Mesh(cut(e, g0.attributes.position.count), em); wear.position.copy(o.position); wear.quaternion.copy(o.quaternion); wear.scale.copy(o.scale); g.add(wear); o.geometry = cut(0, e);
  }
  for (const g of groups) mergeStatic(g, o => keep.has(o));
  return m;
}

// ---------------- PRIMARY ----------------
function arLower(r, m = M.gun) { // forged lower + controls shared by the AR family
  X(r, .026, [[.105, .012], [.105, -.008, .012], [.075, -.03, .012], [-.055, -.03], [-.07, -.014], [-.2, -.01], [-.2, .012]], m, { b: .003 });
  X(r, .036, [[-.076, .01], [-.074, -.066, .004], [-.176, -.05, .004], [-.182, .0, .01], [-.2, .01]], m, { b: .003 });
  X(r, .0375, [[-.088, -.012, .003], [-.088, -.05, .003], [-.164, -.04, .003], [-.166, -.012, .003]], m, { b: .001 });
  guard(r, -.072, .018, -.063, -.028, .012, m); trig(r, -.022, -.032);
  for (const s of [-1, 1]) { X(r, .003, [[.032, -.002, .003], [.026, -.006, .003], [.004, .001, .003], [.006, .005, .003]], M.gunL, { x: s * .0148, b: .0008 }); }
  X(r, .003, [[-.052, .008], [-.064, .008], [-.067, -.016, .003], [-.055, -.016, .003]], M.gunL, { x: -.0195, b: .0008 }); D(r, .0042, .0042, .004, M.gunL, .0195, -.006, -.066, 10).rotation.z = Math.PI / 2;
  for (const [z, y] of [[-.03, -.012], [-.004, -.012], [.086, .002], [-.19, .002]]) pin(r, z, y, z === .086 || z === -.19 ? .037 : .0275, .0034);
}
function carbineStock(r, y, z0, z1, m = M.poly) { // collapsible stock on a buffer tube
  L(r, [[z1 - .02, .0145], [z0, .0145]], M.gun, 0, y, 0, 18); L(r, [[z0 + .012, .0195], [z0, .0195]], M.gunL, 0, y, 0, 14);
  X(r, .036, [[z0 + .055, y + .017, .005], [z1 - .012, y + .024, .006], [z1 - .008, y - .11, .01], [z1 - .05, y - .098, .012], [z0 + .1, y - .03, .03], [z0 + .055, y - .022, .008]], m, { rd: 1, b: .006, h: [[[z1 - .045, y - .032, .008], [z1 - .05, y - .076, .008], [z0 + .125, y - .036, .008]]] });
  X(r, .04, [[z1 - .01, y + .025, .004], [z1 + .006, y + .02, .006], [z1 + .01, y - .106, .008], [z1 - .006, y - .112, .004]], M.rub, { b: .004 }); B(r, .02, .008, .05, M.poly, 0, y - .03, z0 + .085); swivel(r, z1 - .06, y - .092);
}
function buildAR() { // carbine: free-float handguard, micro reflex sight
  const r = new THREE.Group(), P = {}, y = .04;
  X(r, .037, [[.1, .012], [.1, .056, .012], [.088, .071], [-.215, .071], [-.215, .012]], M.gun, { b: .004 }); arLower(r);
  B(r, .003, .02, .062, M.dark, .0184, .042, -.045); X(r, .004, [[-.012, .03], [-.078, .03], [-.078, .024], [-.012, .024]], M.gunL, { x: .0195, b: .0008 }); B(r, .0035, .011, .05, M.steel, .0178, .044, -.05);
  { const fa = C(r, .0085, .0085, .034, M.gun, .021, .05, .035, 12); fa.rotation.y = -.45; }
  X(r, .008, [[-.004, .056], [-.012, .034], [.006, .034]], M.gun, { x: .02, b: .0015 });
  // handguard with see-through slots over the barrel
  F(r, .37, oct(.046, .056, .013, y), M.gun, { z: -.4, b: .001, h: [oct(.036, .046, .011, y).reverse()] });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = -.262 - i * .054; X(r, .0012, slot(z, z - .036, y - .006, y + .006, .006), M.dark, { x: s * .0231, b: .0002 }); X(r, .0012, slot(z - .003, z - .033, -.006, .006, .006), M.dark, { x: s * .0175, y: .019, rz: s * .785, b: .0002 }); }
  rail(r, -.582, .092, .083); L(r, [[-.2, .0245], [-.222, .0245]], M.gunL, 0, y, 0, 20);
  barrel(r, -.795, -.5, y, .0088); L(r, [[-.6, .0125], [-.628, .0125]], M.gun, 0, y, 0, 16); birdcage(r, -.846, y, .0118, .05);
  const fg = G(r, 0, .01, -.47); X(fg, .026, [[.034, .004], [-.036, .004], [-.03, -.012, .008], [.014, -.036, .01], [.034, -.03, .008]], M.poly, { rd: 1, b: .006 });
  carbineStock(r, .035, .1, .315); grip(r, .042, -.026);
  const mag = G(r, 0, -.05, -.126); boxMag(mag, .0265, .142, .062, M.poly, { curve: .16, lean: .1, ribs: 4 }); P.mag = mag; P.magRest = mag.position.clone();
  const ch = G(r, 0, .064, .1); X(ch, .016, [[.012, .003, .002], [-.02, .003], [-.02, -.004], [.012, -.004, .002]], M.gun, { b: .001 }); F(ch, .009, [[-.024, -.004, .003], [.024, -.004, .003], [.024, .004, .003], [-.024, .004, .003]], M.gunL, { z: .008, b: .0015 }); P.ch = ch; P.chRest = ch.position.z;
  redDot(r, .135, -.06); for (const z of [-.54]) { X(r, .012, [[z + .016, .078], [z - .016, .078], [z - .012, .09, .003], [z + .012, .09, .003]], M.gun); }
  return mk(r, P, { sightY: .135, adsZ: .38, muzzle: anchor(r, 0, y, -.86), eject: anchor(r, .04, .045, -.04), rh: anchor(r, 0, -.075, .05), lh: anchor(r, 0, -.025, -.43), lhRest: new V3(0, -.025, -.43), magBottom: new V3(0, -.2, -.17), ch: new V3(-.03, .075, .1) });
}
const shellIn = (p, x, y, z) => { const g = G(p, x, y, z); g.rotation.x = Math.PI / 2; C(g, .0098, .0098, .05, M.shellRed, 0, 0, -.004, 12); C(g, .0104, .0104, .013, M.brass, 0, 0, .026, 12); return g; };
function buildSG() { // pump shotgun, oiled walnut
  const r = new THREE.Group(), P = {};
  X(r, .04, [[.12, .0], [.125, .038, .02], [.092, .073, .02], [-.16, .073, .004], [-.17, .064, .004], [-.17, -.016, .004], [.04, -.02], [.1, -.02, .01]], M.gun, { b: .0045 });
  B(r, .003, .026, .078, M.dark, .0194, .048, -.05); X(r, .003, slot(-.014, -.086, .037, .056, .004), M.steel, { x: .0188, b: .0006 }); for (const [z, y] of [[.05, .0], [.015, -.006], [-.03, .058]]) pin(r, z, y, .041, .004);
  X(r, .0045, slot(.09, .03, .02, .03, .003), M.gun, { x: -.0205, b: .001 });
  barrel(r, -.765, -.15, .052, .0128, M.gun, 22); L(r, [[-.15, .017], [-.2, .0155], [-.24, .0132]], M.gun, 0, .052, 0, 20); bore(r, -.7654, .052, .0095);
  barrel(r, -.63, -.16, .008, .0128, M.gun, 20); L(r, [[-.622, .0148], [-.65, .0148], [-.66, .011]], M.gunL, 0, .008, 0, 18); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; B(r, .0016, .0016, .024, M.dark, Math.cos(a) * .0148, .008 + Math.sin(a) * .0148, -.636); }
  X(r, .013, [[-.585, .0], [-.61, .0], [-.615, .056, .005], [-.58, .056, .005]], M.gun, { b: .002 });
  // vent rib
  X(r, .008, [[-.17, .0715], [-.755, .0715], [-.755, .068], [-.17, .068]], M.gun, { b: .0006 }); for (let i = 0; i < 12; i++) B(r, .005, .006, .008, M.gun, 0, .066, -.2 - i * .049);
  const pump = G(r, 0, 0, -.36); F(pump, .2, [[-.021, .024, .008], [-.0285, .008, .02], [-.024, -.016, .014], [0, -.024, .02], [.024, -.016, .014], [.0285, .008, .02], [.021, .024, .008], [.014, .03], [.014, .008, .01], [0, -.0072, .012], [-.014, .008, .01], [-.014, .03]], M.wood, { rd: 1, b: .006 });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const q = B(pump, .003, .022, .0022, M.dark, s * .0268, .004, -.064 + i * .016); q.rotation.z = s * .1; } L(pump, [[-.1, .0175], [-.112, .0175]], M.gun, 0, .008, 0, 18); for (const s of [-1, 1]) B(pump, .004, .008, .12, M.gun, s * .0165, .012, .13);
  P.pump = pump; P.pumpRest = pump.position.z;
  X(r, .04, [[.105, .028], [.13, .036, .02], [.2, .012, .05], [.41, .012, .008], [.418, -.112, .008], [.25, -.058, .06], [.168, -.052, .02], [.142, -.142, .014], [.086, -.146, .012], [.074, -.06, .03], [.07, -.016]], M.wood, { rd: 1, b: .0125, cs: 6 });
  X(r, .042, [[.408, .013, .004], [.426, .01, .006], [.434, -.112, .008], [.414, -.116, .004]], M.rub, { b: .004 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const q = B(r, .0012, .0012, .05, M.dark, s * .0202, -.08 - i * .011, .108 + i * .002); q.rotation.x = .3; }
  guard(r, -.03, .06, -.056, -.018, .013); trig(r, .014, -.022); sphere(r, .0036, M.brass, 0, .0765, -.752);
  // side saddle with spare shells
  X(r, .004, slot(.03, -.115, .0, .05, .004), M.poly, { x: -.0218, b: .001 }); for (let i = 0; i < 4; i++) shellIn(r, -.0325, .03, .008 - i * .031); B(r, .012, .012, .13, M.rub, -.034, .026, -.0385);
  const sh = G(r); C(sh, .0105, .0105, .05, M.shellRed, 0, 0, -.01, 14); C(sh, .0112, .0112, .015, M.brass, 0, 0, .02, 14); sh.visible = false; P.shell = sh; swivel(r, .36, -.09); swivel(r, -.6, .002);
  return mk(r, P, { sightY: .08, adsZ: .5, muzzle: anchor(r, 0, .052, -.78), eject: anchor(r, .04, .045, -.05), rh: anchor(r, 0, -.08, .08), lh: anchor(r, 0, -.03, -.36), lhRest: new V3(0, -.03, -.36), port: new V3(0, -.03, -.04) });
}
function buildBR() { // bullpup burst rifle
  const r = new THREE.Group(), P = {}, y = .03;
  X(r, .05, [[.235, .078, .02], [.245, -.066, .016], [.17, -.07, .016], [.148, -.044, .01], [.045, -.044, .01], [.02, -.052, .01], [-.2, -.046, .02], [-.335, -.014, .03], [-.352, .02, .01], [-.35, .056, .012], [-.3, .078, .012]], M.white, { b: .008, h: [slot(-.245, -.33, .016, .044, .01)] });
  X(r, .052, [[.23, .03, .008], [.236, -.02, .008], [.02, -.034, .01], [-.21, -.03, .01], [-.21, .0, .01], [.0, .012, .01]], M.poly, { b: .002 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) X(r, .001, [[-.05 - i * .026, .032, .002], [-.062 - i * .026, .032, .002], [-.07 - i * .026, .06, .002], [-.058 - i * .026, .06, .002]], M.dark, { x: s * .0251, b: .0002 });
  B(r, .003, .022, .066, M.dark, .0252, .05, .06); B(r, .003, .012, .055, M.steel, .0256, .052, .058); X(r, .012, [[.03, .064], [.012, .04], [.03, .04]], M.poly, { x: .024, b: .002 });
  rail(r, -.34, .06, .09); X(r, .04, [[.225, .074], [.06, .074], [.075, .088, .012], [.21, .09, .012]], M.rub, { rd: 1, b: .007 });
  X(r, .044, [[.234, .076, .004], [.252, .07, .008], [.262, -.062, .01], [.24, -.07, .004]], M.rub, { b: .005 });
  grip(r, -.085, -.036, M.poly, .031, .1, .28); X(r, .018, [[-.03, -.044], [-.145, -.044], [-.15, -.07, .03], [-.052, -.082, .02], [-.032, -.066, .008]], M.poly, { b: .003, h: [[[-.052, -.05], [-.056, -.072, .01], [-.138, -.064, .014], [-.136, -.05]]] }); trig(r, -.115, -.044);
  { const g = G(r, 0, -.03, -.3); g.rotation.x = .08; X(g, .029, [[-.02, .012], [.022, .012], [.019, -.03, .02], [.021, -.082, .012], [-.02, -.082, .012], [-.017, -.03, .02]], M.poly, { rd: 1, b: .008 }); for (let i = 0; i < 5; i++) B(g, .0305, .002, .026, M.rub, 0, -.018 - i * .012, 0); }
  barrel(r, -.53, -.33, y, .0098); L(r, [[-.35, .019], [-.37, .017]], M.gunL, 0, y, 0, 18); brake(r, -.592, y, .03, .028, .064, M.gun, 3); C(r, .0055, .0055, .05, M.gunL, 0, y + .024, -.37, 10);
  const mag = G(r, 0, -.04, .1); boxMag(mag, .027, .135, .062, M.poly, { curve: .16, lean: .06, ribs: 4 }); P.mag = mag; P.magRest = mag.position.clone();
  const ch = G(r, -.03, .06, -.2); X(ch, .014, slot(.012, -.012, -.005, .005, .004), M.gunL, { b: .0015 }); P.ch = ch; P.chRest = ch.position.z; X(r, .001, slot(-.06, -.225, .056, .064, .003), M.dark, { x: -.0252, b: .0002 });
  holo(r, .14, -.18, M.glowT); for (const [z, q] of [[.2, .04], [.18, -.05], [-.26, .0]]) pin(r, z, q, .0525, .004); swivel(r, .2, -.066); swivel(r, -.335, .0);
  return mk(r, P, { sightY: .14, adsZ: .36, muzzle: anchor(r, 0, y, -.6), eject: anchor(r, .045, .04, .06), rh: anchor(r, 0, -.09, -.07), lh: anchor(r, 0, -.1, -.3), lhRest: new V3(0, -.1, -.3), magBottom: new V3(0, -.19, .1), ch: new V3(-.055, .06, -.2) });
}
function snBolt(r, P, z, y = .05, knobMat = M.poly, len = .14, drop = 0) {
  const bolt = G(r, 0, y, z); L(bolt, [[len / 2 + .008, .008], [len / 2, .0125], [-len / 2, .0125]], M.steel, 0, 0, 0, 18); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .6; B(bolt, .002, .002, len * .8, M.dark, Math.cos(a) * .0122, Math.sin(a) * .0122, -.01).rotation.z = a; }
  const arm = G(bolt, 0, 0, .04); T(arm, [[0, 0, 0], [.03, -drop * .4 - .002, 0], [.056, -drop * .8, .004], [.072, -drop, .006]], .0052, M.steel, 10); sphere(arm, .0125, knobMat, .074, -drop, .006); 
  P.bolt = bolt; P.boltRest = bolt.position.clone(); P.knob = new V3(.072, -drop, .04);
}
function bipod(r, z, y, m = M.gun) { B(r, .04, .016, .03, m, 0, y, z); for (const s of [-1, 1]) { L(r, [[z + .01, .0065], [z - .13, .0065], [z - .131, .0048], [z - .2, .0048], [z - .2, .008], [z - .212, .008]], m, s * .02, y - .008, 0, 12); ring(r, .0065, .0014, M.gunL, s * .02, y - .008, z - .12, 12); } }
function buildSN() { // precision bolt rifle in a moulded stock
  const r = new THREE.Group(), P = {}, y = .038;
  L(r, [[.115, .0195], [-.17, .0195], [-.172, .0215], [-.19, .0215], [-.24, .0175]], M.gun, 0, y, 0, 24); B(r, .003, .02, .085, M.dark, .0186, y + .004, -.045); X(r, .012, [[.12, .045], [.09, .045], [.095, .03], [.118, .03]], M.gunL, { x: 0, b: .001 });
  X(r, .044, [[.1, .024], [-.49, .024, .006], [-.525, .008, .014], [-.51, -.026, .02], [-.2, -.036, .02], [-.13, -.04], [.045, -.034], [.068, -.05, .02], [.082, -.13, .014], [.13, -.137, .014], [.15, -.066, .03], [.19, -.042, .03], [.405, -.084, .01], [.41, .04, .008], [.2, .046, .02], [.165, .012, .03], [.12, .012, .02]], M.olive, { rd: 1, b: .0125, cs: 6 });
  for (const s of [-1, 1]) { X(r, .001, [[-.21, .008, .008], [-.44, .004, .008], [-.44, -.012, .008], [-.21, -.02, .008]], M.rub, { x: s * .0218, b: .0003 }); for (let i = 0; i < 6; i++) B(r, .0012, .0014, .03, M.rub, s * .0212, -.072 - i * .009, .104 + i * .002, .25); }
  X(r, .036, [[.35, .038], [.17, .038], [.185, .064, .012], [.34, .066, .012]], M.tan, { rd: 1, b: .009 }); pin(r, .23, .03, .046, .006, M.steel); pin(r, .3, .03, .046, .006, M.steel);
  X(r, .042, [[.4, .04, .004], [.42, .036, .008], [.428, -.08, .01], [.404, -.088, .004]], M.rub, { b: .005 });
  L(r, [[-.2, .0155], [-.3, .0135], [-1.06, .0105]], M.gun, 0, y, 0, 22); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; const f = B(r, .0035, .002, .52, M.dark, Math.cos(a) * .0112, y + Math.sin(a) * .0112, -.72); f.rotation.z = a + Math.PI / 2; }
  brake(r, -1.155, y, .036, .03, .095, M.gun, 4); bipod(r, -.44, -.028);
  X(r, .03, [[.03, -.032], [-.12, -.036], [-.118, -.046, .004], [.028, -.044, .004]], M.gun); guard(r, -.012, .066, -.074, -.04, .012); trig(r, .034, -.046);
  const mag = G(r, 0, -.03, -.06); boxMag(mag, .034, .066, .082, M.gun, { ribs: 1, base: M.gun }); P.mag = mag; P.magRest = mag.position.clone();
  rail(r, -.17, .1, .068, .02); scope(r, .125, -.05, .3, M.gun, .034); { const l = X(r, .004, slot(.02, -.02, .148, .158, .003), M.gunL, { b: .001, z: -.03 }); l.position.y = .012; }
  snBolt(r, P, .06, .046, M.poly, .13, .018); swivel(r, .35, -.07); swivel(r, -.36, -.03);
  return mk(r, P, { sightY: .125, adsZ: .2, muzzle: anchor(r, 0, y, -1.17), eject: anchor(r, .04, .05, .0), rh: anchor(r, 0, -.08, .11), rhRest: new V3(0, -.08, .11), lh: anchor(r, 0, -.045, -.36), lhRest: new V3(0, -.045, -.36), magBottom: new V3(0, -.1, -.06) });
}
const strCyl = new THREE.CylinderGeometry(.0018, .0018, 1, 6), bandCyl = new THREE.CylinderGeometry(.004, .004, 1, 8);
function buildBW() { // machined-riser recurve
  const r = new THREE.Group(), P = {};
  X(r, .026, [[.018, .155], [-.022, .16], [-.05, .09, .03], [-.055, .045, .02], [-.012, .025, .01], [-.012, -.045, .02], [-.052, -.075, .03], [-.03, -.155], [.018, -.155], [.0, -.1, .03], [.03, -.045, .02], [.022, .02, .02], [-.012, .06, .02], [.0, .1, .02]], M.gun, { b: .0035, h: [[[-.016, .148, .005], [-.036, .09, .012], [-.02, .078, .008], [-.004, .12, .008]], [[-.018, -.145, .005], [-.038, -.088, .012], [-.02, -.09, .01], [-.004, -.128, .008]]] });
  X(r, .032, [[.032, .014, .01], [-.006, .014, .008], [-.006, -.052, .01], [.036, -.05, .02]], M.wood, { rd: 1, b: .009 });
  const limbs = [];
  for (const s of [1, -1]) {
    const lg = G(r, 0, .13 * s, 0); const q = t => [-.012 - Math.sin(t * Math.PI * .95) * .05 + t * t * t * .062, (.0 + t * .375) * s], n = 14, a = [], b = []; for (let i = 0; i <= n; i++) { const t = i / n, [z, y] = q(t), h = .0065 * (1 - t * .45); a.push([z - h, y]); b.push([z + h, y]); }
    X(lg, .03, s > 0 ? [...a, ...b.reverse()] : [...a, ...b.reverse()].reverse(), M.teal, { b: .002 });
    const mid = []; for (let i = 0; i <= n; i++) { const [z, y] = q(i / n); mid.push([z, y]); } X(lg, .0306, [...mid.map(([z, y]) => [z - .0012, y]), ...mid.slice().reverse().map(([z, y]) => [z + .0012, y])], M.white, { b: 0 });
    B(lg, .034, .026, .034, M.gun, 0, .012 * s, -.018); D(lg, .006, .006, .036, M.gunL, 0, .012 * s, -.018, 12).rotation.z = Math.PI / 2; B(lg, .02, .014, .016, M.gun, 0, .372 * s, .036);
    limbs.push({ g: lg, tip: anchor(lg, 0, .38 * s, .035), s });
  }
  P.limbs = limbs; P.tips = limbs.map(l => l.tip);
  L(r, [[-.05, .0055], [-.3, .0055], [-.3, .012], [-.335, .012], [-.34, .008]], M.gun, 0, -.09, 0, 14); // stabiliser
  B(r, .006, .006, .05, M.gunL, -.018, .052, -.03); B(r, .003, .05, .003, M.gunL, -.02, .072, -.055); ring(r, .013, .0018, M.gun, -.004, .078, -.056, 22); sphere(r, .002, M.glowG, -.004, .078, -.056); B(r, .014, .003, .008, M.gunL, -.006, -.009, -.028); 
  P.s1 = new THREE.Mesh(strCyl, M.string); P.s2 = new THREE.Mesh(strCyl, M.string); r.add(P.s1, P.s2);
  P.arrow = arrowModel(r); P.nockRest = .1; P.arrow.position.z = P.nockRest;
  r.updateMatrixWorld(true); const n = new V3(0, 0, P.nockRest); placeSeg(P.s1, r.worldToLocal(P.tips[0].getWorldPosition(new V3())), n); placeSeg(P.s2, n, r.worldToLocal(P.tips[1].getWorldPosition(new V3())));
  return mk(r, P, { sightY: .05, adsZ: .7, muzzle: anchor(r, 0, 0, -.6), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.01, .12), lh: anchor(r, 0, -.02, .012), lhRest: new V3(0, -.02, .012) });
}
function buildRP() { // shoulder launcher
  const r = new THREE.Group(), P = {};
  L(r, [[.38, .07], [.38, .076], [.37, .078], [.29, .056], [.24, .05], [.22, .05], [.22, .0545], [.2, .0545], [.2, .05], [.02, .05], [.02, .0555], [-.0, .0555], [-.0, .05], [-.44, .05], [-.44, .0555], [-.462, .0555], [-.462, .05], [-.6, .05], [-.6, .057], [-.645, .057], [-.65, .053], [-.65, .0455]], M.olive, 0, 0, 0, 32);
  L(r, [[.14, .053], [.045, .053]], M.rub, 0, 0, 0, 28); for (let i = 0; i < 7; i++) ring(r, .053, .0012, M.dark, 0, 0, .055 + i * .012, 30); { const c = new THREE.Mesh(new THREE.RingGeometry(.03, .07, 30), M.dark); c.position.z = .372; r.add(c); }
  F(r, .3, [[-.006, .046], [.006, .046], [.006, .06, .002], [-.006, .06, .002]], M.gun, { z: -.24 });
  for (const s of [-1, 1]) X(r, .0008, slot(-.1, -.26, -.012, .014, .002), M.yellow, { x: s * .0498, b: .0002 }); 
  X(r, .03, [[.075, -.046], [-.08, -.046], [-.07, -.066, .006], [.07, -.066, .006]], M.gun, { b: .003 }); grip(r, .035, -.06, M.poly, .032, .1, .22); guard(r, -.055, .02, -.092, -.062, .012); trig(r, -.018, -.064);
  { const g = G(r, 0, -.05, -.3); X(g, .03, [[.022, .01], [-.022, .01], [-.018, -.03, .02], [-.021, -.1, .012], [.019, -.1, .012], [.018, -.03, .02]], M.wood, { rd: 1, b: .009 }); F(g, .03, [[-.03, .002], [.03, .002], [.02, -.01, .004], [-.02, -.01, .004]], M.gun); }
  // optical sight on the left
  X(r, .008, [[-.05, .02], [-.15, .02], [-.13, .085, .008], [-.06, .085, .008]], M.gun, { x: -.056, b: .002 }); F(r, .09, rect(.05, .052, .01, .09), M.gun, { x: -.08, z: -.1, h: [rect(.04, .042, .007, .09).reverse()], b: .003 }); for (const z of [-.146, -.055]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(.04, .042), M.glass); g.position.set(-.08, .09, z); r.add(g); } F(r, .012, rect(.056, .058, .012, .09), M.rub, { x: -.08, z: -.05, h: [rect(.04, .042, .007, .09).reverse()] });
  D(r, .008, .008, .012, M.gunL, -.08, .124, -.1, 14); sphere(r, .0016, M.glowR, -.08, .09, -.14); B(r, .0006, .03, .0006, M.dark, -.08, .09, -.141); B(r, .03, .0006, .0006, M.dark, -.08, .09, -.141);
  T(r, [[.045, .03, .18], [.09, -.05, .05], [.085, -.09, -.2], [.045, .02, -.45]], .0065, M.leather, 22, 6);
  const rk = G(r, 0, 0, -.62); L(rk, [[.05, .04], [-.1, .041], [-.104, .043], [-.12, .043], [-.124, .041], [-.17, .036], [-.22, .024], [-.258, .011], [-.262, .006], [-.285, .006], [-.285, .001]], M.olive, 0, 0, 0, 26); ring(rk, .0415, .0016, M.brass, 0, 0, -.105, 28); ring(rk, .0405, .002, M.yellow, 0, 0, -.135, 28); L(rk, [[-.257, .0112], [-.264, .0068], [-.288, .0062], [-.289, .001]], M.steel, 0, 0, 0, 16);
  for (let i = 0; i < 4; i++) { const f = B(rk, .003, .046, .06, M.gun, 0, 0, .02); f.rotation.z = i * Math.PI / 2; f.translateY(.032); }
  P.rocket = rk; P.rocketRest = rk.position.clone();
  return mk(r, P, { sightY: .09, sightX: -.08, adsZ: .44, muzzle: anchor(r, 0, 0, -.78), eject: anchor(r, 0, 0, .4), rh: anchor(r, 0, -.11, .04), lh: anchor(r, 0, -.1, -.3), lhRest: new V3(0, -.1, -.3) });
}
function buildGB() { // gunblade: heavy auto pistol with a folding sword blade
  const r = new THREE.Group(), P = {};
  X(r, .034, [[.085, .058, .008], [-.21, .064, .004], [-.24, .05, .006], [-.24, .032], [.09, .032, .004]], M.gun, { b: .0045 }); X(r, .035, [[.07, .0645], [-.19, .069], [-.2, .062], [.07, .0575]], M.red, { b: .0015 });
  X(r, .03, [[.09, .034], [.1, .012, .01], [.08, -.018, .012], [-.05, -.02], [-.21, -.014, .01], [-.235, .01, .008], [-.235, .034]], M.steel, { b: .003 });
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) X(r, .001, [[.074 - i * .008, .036], [.071 - i * .008, .036], [.067 - i * .008, .056], [.07 - i * .008, .056]], M.dark, { x: s * .0172, b: .0002 });
  B(r, .003, .016, .05, M.dark, .0165, .05, -.06); B(r, .003, .009, .042, M.steel, .017, .051, -.058); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) X(r, .001, slot(-.12 - i * .024, -.134 - i * .024, .038, .054, .004), M.dark, { x: s * .0172, b: .0002 });
  barrel(r, -.42, -.2, .047, .0105, M.gun, 18); brake(r, -.458, .047, .026, .026, .05, M.gun, 2);
  grip(r, .052, -.012, M.poly, .031, .11, .34); guard(r, -.05, .038, -.052, -.016, .012, M.steel); trig(r, -.008, -.02); post(r, -.2, .0885, .02, M.glowR, false); notch(r, .06, .0885, .024, .026); X(r, .006, [[.092, .045], [.078, .045], [.083, .064, .003], [.1, .068, .003]], M.gunL);
  const mag = G(r, 0, -.12, .085); { const g = G(mag, 0, 0, 0); g.rotation.x = -.34; X(g, .024, slot(.016, -.018, -.03, .06, .002), M.gunL); B(g, .032, .012, .052, M.poly, 0, -.03, 0); } P.mag = mag; P.magRest = mag.position.clone();
  const piv = G(r, .032, -.005, -.2); D(piv, .017, .017, .013, M.gun, 0, .0, -.0, 20).rotation.z = Math.PI / 2; D(piv, .009, .009, .0155, M.steel, 0, 0, 0, 6).rotation.z = Math.PI / 2;
  X(piv, .0085, [[.02, -.016, .006], [-.56, -.024], [-.71, .014], [-.6, .03], [-.09, .028, .01], [.015, .018, .006]], M.blade, { b: .0034, h: [slot(-.12, -.36, .004, .012, .004), slot(-.385, -.44, .005, .012, .003), slot(-.46, -.5, .006, .012, .003)] }); X(piv, .0095, [[-.02, .019], [-.075, .022, .006], [-.085, -.012, .01], [-.02, -.013]], M.gun, { b: .002 }); B(piv, .0015, .0016, .52, M.glowR, 0, -.0228, -.3);
  P.piv = piv;
  P.trail = new THREE.Mesh(new THREE.RingGeometry(.55, .95, 32, 1, 0, Math.PI * .9), new THREE.MeshBasicMaterial({ map: TX.slash, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xff6a4a }));
  return mk(r, P, { sightY: .0885, adsZ: .4, muzzle: anchor(r, 0, .047, -.46), eject: anchor(r, .04, .04, -.02), rh: anchor(r, 0, -.08, .07), lh: anchor(r, 0, -.0, -.3), lhRest: new V3(0, -.0, -.3), magBottom: new V3(0, -.18, .1) });
}
function buildMG() { // rotary machine gun
  const r = new THREE.Group(), P = {};
  L(r, [[.13, .05], [.13, .062], [-.02, .062], [-.022, .068], [-.05, .068], [-.052, .06], [-.13, .06], [-.15, .05]], M.gun, 0, 0, 0, 28); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; C(r, .0035, .0035, .004, M.gunL, Math.cos(a) * .058, Math.sin(a) * .058, .1315, 6); } for (let i = 0; i < 6; i++) ring(r, .062, .0016, M.dark, 0, 0, .1 - i * .017, 30);
  X(r, .1, [[.2, .045, .012], [.09, .06, .01], [.08, -.05, .01], [.2, -.05, .014]], M.gun, { b: .006 }); L(r, [[.17, .024], [.165, .029], [.02, .029], [.012, .02]], M.gunL, .068, .035, 0, 20); for (let i = 0; i < 6; i++) ring(r, .029, .0014, M.dark, .068, .035, .04 + i * .018, 20); // drive motor
  X(r, .05, [[.19, .035, .008], [.31, .03, .012], [.315, -.075, .012], [.19, -.045, .01]], M.poly, { rd: 1, b: .008 }); X(r, .056, [[.306, .034, .006], [.324, .03, .008], [.328, -.074, .008], [.308, -.08, .006]], M.rub, { b: .005 });
  grip(r, .13, -.045, M.poly, .033, .11, .3); guard(r, .02, .1, -.085, -.047, .013); trig(r, .058, -.05);
  T(r, [[0, .055, .1], [0, .1, .085], [0, .108, .05], [0, .108, -.06], [0, .1, -.095], [0, .055, -.11]], .0085, M.gun, 26, 10); T(r, [[0, .108, .045], [0, .108, -.055]], .0125, M.rub, 4, 12);
  B(r, .034, .012, .07, M.gun, 0, .118, -.02); redDot(r, .163, -.02);
  { const g = G(r, 0, -.055, -.2); g.rotation.x = .06; X(g, .03, [[-.02, .012], [.022, .012], [.019, -.03, .02], [.021, -.1, .012], [-.02, -.1, .012], [-.017, -.03, .02]], M.poly, { rd: 1, b: .008 }); for (let i = 0; i < 6; i++) B(g, .0315, .002, .026, M.rub, 0, -.02 - i * .012, 0); } L(r, [[-.15, .058], [-.22, .058], [-.222, .052]], M.gun, 0, 0, 0, 26);
  const brl = G(r, 0, 0, -.16);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6, cx = Math.cos(a) * .034, cy = Math.sin(a) * .034; L(brl, [[0, .0115], [-.2, .0105], [-.63, .0088], [-.655, .0088], [-.655, .005]], M.gun, cx, cy, 0, 12); const o = new THREE.Mesh(new THREE.CircleGeometry(.0055, 10), M.dark); o.position.set(cx, cy, -.6552); o.rotation.y = Math.PI; brl.add(o); }
  for (const [z, R, d] of [[-.09, .05, .02], [-.36, .0485, .014], [-.6, .0475, .02]]) L(brl, [[z + d, .02], [z + d, R], [z, R], [z, .02]], M.gunL, 0, 0, 0, 28); C(brl, .012, .012, .64, M.steel, 0, 0, -.32, 12);
  P.barrels = brl;
  const mag = G(r, 0, -.08, 0); X(mag, .1, [[.085, -.004, .006], [-.085, -.004, .006], [-.085, -.13, .01], [.085, -.13, .01]], M.olive, { b: .005 }); for (const s of [-1, 1]) { X(mag, .002, slot(.065, -.065, -.112, -.024, .008), M.olive, { x: s * .0508, b: .0008 }); B(mag, .004, .02, .018, M.gunL, s * .052, -.012, .0); } B(mag, .104, .008, .174, M.gun, 0, -.006, 0); X(mag, .0006, slot(.05, -.05, -.09, -.06, .002), M.yellow, { x: -.0522, b: .0001 });
  P.mag = mag; P.magRest = mag.position.clone();
  const belt = G(r, .066, -.02, -.02); for (let i = 0; i < 7; i++) { const a = i * .22, g = G(belt, -Math.sin(a) * .012 + .004, -i * .0125 + .01, 0); L(g, [[.028, .0055], [-.012, .0055], [-.018, .0032], [-.02, .0032]], M.brass, 0, 0, 0, 10); L(g, [[-.02, .003], [-.034, .001]], M.goldF, 0, 0, 0, 8); B(g, .004, .009, .012, M.gun, .002, 0, .006); } P.belt = belt;
  return mk(r, P, { sightY: .163, adsZ: .4, muzzle: anchor(r, 0, 0, -.82), eject: anchor(r, .07, -.02, .0), rh: anchor(r, 0, -.1, .11), lh: anchor(r, 0, -.11, -.2), lhRest: new V3(0, -.11, -.2), magBottom: new V3(0, -.2, -.0), ch: new V3(.07, .03, .0) });
}
function buildFT() { // flamethrower
  const r = new THREE.Group(), P = {};
  L(r, [[.02, .03], [-.36, .03]], M.gun, 0, 0, 0, 22); L(r, [[-.01, .034], [-.012, .0385], [-.35, .0385], [-.36, .034]], M.gunL, 0, 0, 0, 24); // perforated shroud
  for (let i = 0; i < 9; i++) for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + (i % 2) * .35, o = new THREE.Mesh(new THREE.CircleGeometry(.0072, 10), M.dark); o.position.set(Math.cos(a) * .0389, Math.sin(a) * .0389, -.04 - i * .034); o.quaternion.setFromUnitVectors(new V3(0, 0, 1), new V3(Math.cos(a), Math.sin(a), 0)); r.add(o); }
  L(r, [[-.36, .036], [-.38, .046], [-.44, .05], [-.485, .044], [-.49, .044], [-.49, .034], [-.42, .03]], M.gun, 0, 0, 0, 26); L(r, [[-.4, .022], [-.52, .017], [-.535, .017], [-.535, .011]], M.steel, 0, 0, 0, 18); bore(r, -.5355, 0, .011);
  T(r, [[0, -.045, -.2], [0, -.055, -.3], [0, -.052, -.44], [0, -.042, -.49]], .004, M.brass, 16, 7); sphere(r, .005, M.glowO, 0, -.042, -.492);
  const pf = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x88aaff })); pf.scale.set(.03, .045, 1); pf.position.set(0, -.04, -.505); r.add(pf); P.pilot = pf;
  X(r, .052, [[.16, .04, .01], [.02, .045, .008], [-.01, .035, .004], [-.01, -.036, .006], [.17, -.04, .012]], M.gun, { b: .005 }); X(r, .054, [[.15, .036, .006], [.03, .04, .006], [.03, .018, .006], [.152, .014, .006]], M.red, { b: .0015 });
  X(r, .04, [[.15, .03, .008], [.33, .026, .01], [.335, -.075, .012], [.28, -.06, .02], [.2, -.02, .02], [.15, -.03, .006]], M.poly, { rd: 1, b: .009, h: [[[.3, -.004, .008], [.3, -.046, .008], [.225, -.006, .008]]] }); X(r, .044, [[.326, .03, .006], [.344, .026, .008], [.348, -.074, .008], [.328, -.08, .006]], M.rub, { b: .005 });
  grip(r, .1, -.034, M.poly, .031, .1, .3); guard(r, -.0, .078, -.07, -.036, .012); trig(r, .036, -.038);
  { const g = G(r, 0, -.036, -.25); X(g, .029, [[-.02, .012], [.022, .012], [.019, -.03, .02], [.021, -.095, .012], [-.02, -.095, .012], [-.017, -.03, .02]], M.poly, { rd: 1, b: .008 }); for (let i = 0; i < 6; i++) B(g, .0305, .002, .026, M.rub, 0, -.018 - i * .012, 0); B(g, .046, .01, .034, M.gun, 0, .006, 0); }
  const mag = G(r, 0, -.09, -.06); L(mag, [[.148, .001], [.146, .02], [.132, .042], [.12, .046], [-.12, .046], [-.132, .042], [-.146, .02], [-.148, .001]], M.red, 0, 0, 0, 26); for (const z of [-.08, .08]) L(mag, [[z + .008, .0482], [z - .008, .0482]], M.gun, 0, 0, 0, 26); C(mag, .009, .009, .02, M.brass, 0, 0, .15, 12);
  { const g = G(mag, -.047, .004, .0); g.rotation.z = Math.PI / 2; D(g, .015, .015, .008, M.steel, 0, 0, 0, 20); D(g, .0125, .0125, .0086, M.white, 0, 0, 0, 20); B(g, .001, .0092, .01, M.red, .002, 0, -.002, 0, .5); } X(mag, .0004, slot(.055, .02, -.012, .012, .002), M.yellow, { x: -.0466, b: 0 });
  P.mag = mag; P.magRest = mag.position.clone();
  T(r, [[0, -.085, .09], [.045, -.1, .135], [.05, -.055, .15], [.028, -.012, .13]], .0068, M.rub, 18, 8); for (let i = 0; i < 2; i++) C(r, .0085, .0085, .012, M.brass, i ? .03 : .004, i ? -.014 : -.086, i ? .128 : .096, 10);
  rail(r, -.0, .14, .054); post(r, -.0, .095, .042, M.glowO); notch(r, .125, .095, .024, .042);
  return mk(r, P, { sightY: .096, adsZ: .45, muzzle: anchor(r, 0, 0, -.55), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.09, .115), lh: anchor(r, 0, -.09, -.25), lhRest: new V3(0, -.09, -.25), magBottom: new V3(0, -.15, -.06) });
}
function buildXB() { // hunting crossbow
  const r = new THREE.Group(), P = {};
  X(r, .036, [[.29, .022, .008], [.2, .03, .02], [.12, .026, .02], [-.33, .026, .006], [-.35, .008, .01], [-.3, -.014, .02], [-.09, -.03, .03], [.035, -.028], [.055, -.05, .02], [.076, -.122, .012], [.12, -.126, .012], [.128, -.06, .03], [.165, -.035, .02], [.28, -.095, .012], [.296, -.09, .008]], M.wood, { rd: 1, b: .011, cs: 6 }); X(r, .04, [[.286, .024, .004], [.304, .02, .008], [.312, -.09, .01], [.29, -.098, .004]], M.rub, { b: .005 });
  X(r, .018, [[.06, .042], [-.36, .042], [-.36, .024], [.06, .024]], M.gun, { b: .002 }); B(r, .003, .001, .4, M.dark, 0, .0424, -.15); X(r, .026, [[.095, .058, .008], [.03, .058, .008], [.02, .03], [.1, .03]], M.gun, { b: .003 }); guard(r, -.03, .05, -.066, -.03, .012); trig(r, .014, -.034);
  F(r, .05, [[-.05, .012, .006], [.05, .012, .006], [.05, .036, .006], [-.05, .036, .006]], M.gun, { z: -.35, b: .003 }); T(r, [[-.02, .012, -.375], [-.026, .0, -.43], [0, -.006, -.455], [.026, .0, -.43], [.02, .012, -.375]], .0042, M.steel, 20, 8);
  const tips = [];
  for (const sx of [-1, 1]) {
    const lg = G(r, sx * .045, .025, -.35), q = t => [sx * (.002 + t * .2), -.012 - Math.sin(t * Math.PI * .8) * .022 + t * t * .088]; const a = [], b = []; for (let i = 0; i <= 10; i++) { const [x, z] = q(i / 10), h = .008 - i * .0004; a.push([x, z - h]); b.push([x, z + h]); }
    const g = crease(extr([...a, ...b.reverse()], .026, { b: .002 })); g.rotateX(Math.PI / 2); put(lg, g, M.poly, {}); const g2 = crease(extr([...a.map(([x, z], i) => [x, z + .006 - i * .0002]), ...b.map(([x, z]) => [x, z - .006])], .0266, { b: 0 })); g2.rotateX(Math.PI / 2); put(lg, g2, M.teal, {});
    B(lg, .03, .034, .03, M.gun, sx * .012, 0, -.014); B(lg, .012, .02, .014, M.gun, sx * .198, 0, .064); tips.push(anchor(lg, sx * .2, 0, .065));
  }
  P.tips = tips; P.nockRest = -.3; P.nockDrawn = .0;
  P.s1 = new THREE.Mesh(strCyl, M.string); P.s2 = new THREE.Mesh(strCyl, M.string); r.add(P.s1, P.s2);
  P.bolt = G(r, 0, .05, 0); const ar = arrowModel(P.bolt); ar.scale.setScalar(.55); P.bolt.position.z = P.nockDrawn;
  rail(r, .0, .11, .066, .018); scope(r, .108, .05, .16, M.gun, .024);
  { const q = G(r, .04, -.02, -.2); for (let i = 0; i < 3; i++) { C(q, .0035, .0035, .26, M.gun, 0, -i * .013, .04, 8); L(q, [[-.09, .0035], [-.112, .0008]], M.steel, 0, -i * .013, 0, 8); } X(q, .008, slot(-.03, .0, -.036, .01, .004), M.poly); X(q, .008, slot(.09, .12, -.036, .01, .004), M.poly); B(r, .03, .01, .02, M.poly, .028, -.012, -.21); }
  return mk(r, P, { sightY: .108, adsZ: .34, muzzle: anchor(r, 0, .05, -.45), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.085, .09), lh: anchor(r, 0, -.03, -.2), lhRest: new V3(0, -.03, -.2) });
}

// ---------------- SECONDARY ----------------
// slide group at (0, .03, z): returns it so the animation can run it back
function slide(r, z, len, w, h, m, o = {}) {
  const sl = G(r, 0, .03, z), a = len / 2; X(sl, w, [[a, -h / 2], [a, h / 2 - .004, .004], [a - .006, h / 2, .002], [-a + .012, h / 2, .003], [-a, h / 2 - .008, .004], [-a, -h / 2 + .006, .004], [-a + .008, -h / 2]], m, { b: o.b ?? .0042 });
  for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) X(sl, .001, [[a - .012 - i * .006, -h / 2 + .005], [a - .0145 - i * .006, -h / 2 + .005], [a - .0175 - i * .006, h / 2 - .007], [a - .015 - i * .006, h / 2 - .007]], M.dark, { x: s * w / 2, b: .0001 }); if (o.front) for (let i = 0; i < 4; i++) X(sl, .001, [[-a + .034 - i * .006, -h / 2 + .006], [-a + .0315 - i * .006, -h / 2 + .006], [-a + .0285 - i * .006, h / 2 - .008], [-a + .031 - i * .006, h / 2 - .008]], M.dark, { x: s * w / 2, b: .0001 }); }
  X(sl, w * .62, slot(-.006, -.05, h / 2 - .011, h / 2 + .0006, .002), M.steel, { b: .001, x: w * .19 }); B(sl, .001, .004, .022, M.gunL, w / 2 + .0002, h / 2 - .013, .008);
  L(sl, [[-a + .004, .0082], [-a - .006, .0082], [-a - .007, .0072], [-a - .007, .0045]], M.steel, 0, h / 2 - .0135, 0, 16); bore(sl, -a - .0073, h / 2 - .0135, .0045); return sl;
}
const pSights = (sl, a, h, y, col = M.glowG) => { X(sl, .0035, [[-a + .016, h / 2 - .001], [-a + .008, h / 2 - .001], [-a + .01, y - .03, .001], [-a + .014, y - .03, .001]], M.gun, { b: .0006 }); sphere(sl, .0013, col, 0, y - .032, -a + .0145); const g = F(sl, .008, [[-.0095, h / 2 - .001], [.0095, h / 2 - .001], [.0085, y - .0295], [.0026, y - .0295], [.0026, y - .034], [-.0026, y - .034], [-.0026, y - .0295], [-.0085, y - .0295]], M.gun, { z: a - .016, b: .0005 }); for (const s of [-1, 1]) sphere(sl, .0012, col, s * .0055, y - .0325, a - .0115); return g; };
function pFrame(r, m, o = {}) { // polymer / alloy frame with one-piece grip
  const w = o.w || .026; X(r, w, [[.052, .013], [.056, .0, .006], [.066, -.003, .004], [.05, -.02, .012], [.052, -.034, .02], [.066, -.112, .004], [.022, -.122, .004], [.006, -.05, .02], [-.002, -.02, .008], [-.142, -.013, .004], [-.146, .013, .002]], m, { b: .0042 });
  X(r, w + .0035, [[.046, -.03, .006], [.06, -.106, .004], [.024, -.114, .004], [.0095, -.05, .014], [.012, -.03, .006]], o.panel || M.rub, { rd: 1, b: .005 });
  for (let i = 0; i < 3; i++) B(r, w + .0008, .0035, .005, M.dark, 0, -.0105, -.096 - i * .013); guard(r, -.05, .006, -.047, -.012, .011, m, .0036); trig(r, -.02, -.018, o.trig || M.gunL);
  X(r, .003, slot(.018, -.026, .004, .009, .002), M.gunL, { x: -w / 2 - .0008, b: .0006 }); D(r, .0035, .0035, .003, M.gunL, -w / 2 - .001, -.024, .008, 10).rotation.z = Math.PI / 2; pin(r, .036, .0, w + .0004, .0022); pin(r, -.004, -.004, w + .0004, .0022);
}
const pMag = (r, m = M.gunL, base = M.poly) => { const mag = G(r, 0, -.06, .025); const g = G(mag); g.rotation.x = -.2; X(g, .019, slot(.018, -.016, -.056, .035, .002), m); X(g, .0285, slot(.023, -.022, -.0665, -.056, .003), base, { b: .002 }); return mag; };
function buildPistol() { // service 9 mm
  const r = new THREE.Group(), P = {}; const sl = slide(r, -.052, .196, .0265, .036, M.gun, { front: 1 }); pSights(sl, .098, .036, .056); P.slide = sl; P.slideRest = sl.position.z;
  pFrame(r, M.poly); const mag = pMag(r); P.mag = mag; P.magRest = mag.position.clone(); X(r, .006, [[.056, .012], [.046, .012], [.05, .034, .003], [.062, .036, .003]], M.gunL, { b: .001 });
  return mk(r, P, { sightY: .056, adsZ: .38, muzzle: anchor(r, 0, .034, -.19), eject: anchor(r, .02, .045, -.04), rh: anchor(r, 0, -.06, .03), lh: anchor(r, -.012, -.08, .035), lhRest: new V3(-.012, -.08, .035), magBottom: new V3(0, -.12, .04), ch: new V3(-.03, .035, .02) });
}
function buildUzi() { // compact submachine gun
  const r = new THREE.Group(), P = {};
  X(r, .042, [[.075, .054, .004], [-.165, .054, .004], [-.17, .046], [-.17, .004, .004], [-.15, -.012, .008], [.075, -.012, .004]], M.gun, { b: .004 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) X(r, .0016, slot(.055, -.14, .006 + i * .013, .01 + i * .013, .002), M.gun, { x: s * .0212, b: .0006 });
  B(r, .003, .022, .055, M.dark, .0213, .034, -.05); B(r, .002, .012, .05, M.steel, .0208, .034, -.05); X(r, .006, slot(.03, -.13, .0535, .055, .001), M.dark, { b: 0 });
  X(r, .044, [[-.075, .006, .004], [-.17, .006, .004], [-.17, -.02, .01], [-.09, -.028, .012], [-.075, -.022, .006]], M.poly, { rd: 1, b: .006 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B(r, .0012, .02, .0026, M.rub, s * .0222, -.008, -.09 - i * .012);
  L(r, [[-.17, .0145], [-.19, .0145], [-.192, .011]], M.gunL, 0, .022, 0, 16); barrel(r, -.235, -.17, .022, .0082); bore(r, -.2354, .022, .0045);
  X(r, .031, [[.026, -.01], [.03, -.03, .01], [.022, -.055, .02], [.026, -.108, .004], [-.024, -.108, .004], [-.022, -.05, .02], [-.026, -.01]], M.poly, { rd: 1, b: .005 }); for (let i = 0; i < 7; i++) B(r, .0322, .002, .036, M.rub, 0, -.036 - i * .009, .001); B(r, .008, .05, .004, M.gunL, 0, -.05, .0272);
  guard(r, -.076, -.022, -.05, -.01, .011); trig(r, -.045, -.014);
  const mag = G(r, 0, -.1, .0); X(mag, .0215, slot(.0145, -.0145, -.12, .02, .002), M.gunL); B(mag, .026, .01, .036, M.gun, 0, -.121, 0); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.CircleGeometry(.0022, 8), M.dark); o.position.set(s * .0109, -.03 - i * .022, .004); o.rotation.y = s * Math.PI / 2; mag.add(o); } P.mag = mag; P.magRest = mag.position.clone();
  // short end cap with a sling loop: a sidearm, no shoulder stock
  X(r, .036, [[.074, .05, .004], [.088, .044, .006], [.088, .004, .006], [.074, -.006, .004]], M.gun, { b: .003 }); ring(r, .008, .0018, M.gunL, 0, .004, .094, 16).rotation.y = Math.PI / 2;
  post(r, -.148, .0745, .021, null); X(r, .026, [[.062, .053], [.03, .053], [.034, .062, .003], [.058, .062, .003]], M.gun); notch(r, .046, .0745, .02, .014);
  P.ch = B(r, .016, .012, .018, M.gunL, 0, .06, -.1); P.chRest = P.ch.position.z; swivel(r, -.16, -.012);
  return mk(r, P, { sightY: .0745, adsZ: .38, muzzle: anchor(r, 0, .022, -.24), eject: anchor(r, .03, .04, -.04), rh: anchor(r, 0, -.06, .01), lh: anchor(r, 0, -.03, -.13), lhRest: new V3(0, -.03, -.13), magBottom: new V3(0, -.19, .0), ch: new V3(-.03, .075, -.1) });
}
function revCyl(r, P, rad = .0235, len = .056, mat = M.gun) {
  const cyl = G(r, 0, .022, -.005); L(cyl, [[len / 2, rad * .9], [len / 2 - .002, rad], [-len / 2 + .004, rad], [-len / 2, rad * .88], [-len / 2, .004]], mat, 0, 0, 0, 30);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + Math.PI / 2, b = a + TAU / 12; L(cyl, [[-len * .08, .0045], [-len / 2 - .0006, .0055]], M.dark, Math.cos(b) * rad * 1.03, Math.sin(b) * rad * 1.03, 0, 10); C(cyl, .0062, .0062, .0016, M.brass, Math.cos(a) * rad * .63, Math.sin(a) * rad * .63, len / 2 + .0008, 14); C(cyl, .0022, .0022, .002, M.gunL, Math.cos(a) * rad * .63, Math.sin(a) * rad * .63, len / 2 + .001, 8); const o = new THREE.Mesh(new THREE.CircleGeometry(.0046, 12), M.dark); o.position.set(Math.cos(a) * rad * .63, Math.sin(a) * rad * .63, -len / 2 - .0003); o.rotation.y = Math.PI; cyl.add(o); }
  P.cyl = cyl; P.cylRest = cyl.position.clone();
}
const revHam = (r, P, m) => { P.ham = X(r, .0075, [[.004, -.006], [-.006, -.006], [-.006, .014, .003], [.006, .02, .002], [.02, .021, .003], [.016, .0145, .003], [.007, .008, .004]], m, { b: .001, y: .034, z: .046 }); };
function revFrame(r, m, w = .0215) {
  X(r, w, [[.05, .046, .006], [.03, .058, .004], [-.044, .058, .003], [-.044, -.012, .004], [-.012, -.016], [.032, -.018, .008], [.056, -.036], [.074, -.018, .01], [.062, .012, .02]], m, { b: .0032, h: [slot(.0245, -.0355, -.0035, .0475, .002)] });
  guard(r, -.034, .034, -.05, -.012, .0105, m, .0036); trig(r, .004, -.016); for (const [z, y] of [[-.026, -.008], [.034, -.004], [.05, .012]]) pin(r, z, y, w + .0006, .0026); X(r, .004, [[.052, .012, .002], [.04, .012, .002], [.04, .024, .003], [.05, .026, .003]], M.gunL, { x: -w / 2 - .001, b: .0008 });
}
const revGrip = (r, m, w = .031) => X(r, w, [[.04, -.006], [.066, .0, .008], [.078, -.034, .02], [.09, -.07, .03], [.112, -.108, .012], [.072, -.12, .012], [.052, -.075, .03], [.038, -.046, .016], [.03, -.02]], m, { rd: 1, b: .009, cs: 6 });
function buildRevolver() { // .357 with a full underlug
  const r = new THREE.Group(), P = {}; revFrame(r, M.steel); L(r, [[-.04, .0125], [-.236, .0105], [-.24, .0095], [-.24, .0055]], M.steel, 0, .037, 0, 18); bore(r, -.2404, .037, .0052);
  X(r, .014, [[-.042, .034], [-.236, .034, .003], [-.236, .02, .008], [-.22, .014, .006], [-.042, .01]], M.steel, { b: .003 }); X(r, .0085, [[-.042, .056, .001], [-.238, .056, .001], [-.238, .044], [-.042, .044]], M.steel, { b: .0012, h: [0, 1, 2, 3].map(i => slot(-.07 - i * .04, -.094 - i * .04, .0465, .0515, .002)) }); L(r, [[-.05, .0036], [-.16, .0036]], M.gunL, 0, .014, 0, 10);
  X(r, .0035, [[-.2, .055], [-.236, .055], [-.232, .068, .001], [-.226, .07, .001]], M.gun, { b: .0006 }); B(r, .0036, .006, .002, M.glowO, 0, .066, -.2275); notch(r, .034, .0695, .017, .012);
  revCyl(r, P); revHam(r, P, M.gun); revGrip(r, M.wood); for (const s of [-1, 1]) { D(r, .0055, .0055, .0014, M.brass, s * .0156, -.035, .058, 16).rotation.z = Math.PI / 2; for (let i = 0; i < 6; i++) { B(r, .0008, .0009, .032, M.dark, s * .0156, -.056 - i * .007, .07 + i * .003, .5); B(r, .0008, .0009, .032, M.dark, s * .0156, -.056 - i * .007, .07 + i * .003, -.7); } }
  return mk(r, P, { sightY: .07, adsZ: .38, muzzle: anchor(r, 0, .037, -.245), eject: anchor(r, 0, .022, 0), rh: anchor(r, 0, -.045, .065), lh: anchor(r, -.012, -.065, .07), lhRest: new V3(-.012, -.065, .07) });
}
function buildShorty() { // sawn-off side-by-side
  const r = new THREE.Group(), P = {};
  X(r, .042, [[.06, .018, .02], [.03, .038, .012], [-.046, .04], [-.046, .0], [-.07, -.012, .006], [-.02, -.022, .01], [.04, -.02, .01]], M.steel, { b: .0045 }); for (const s of [-1, 1]) { X(r, .001, [[.028, .012, .012], [.012, .028, .01], [-.036, .028, .008], [-.036, -.006, .01], [.01, -.01, .01]], M.gunL, { x: s * .0212, b: .0004 }); for (let i = 0; i < 3; i++) { const q = ring(r, .006 + i * .0035, .0005, M.dark, s * .0219, .01, -.012, 20); q.rotation.y = Math.PI / 2; } }
  X(r, .036, [[.035, .022], [.062, .016, .02], [.082, -.03, .03], [.112, -.106, .014], [.076, -.122, .014], [.054, -.07, .03], [.03, -.03, .012], [.02, -.018]], M.wood, { rd: 1, b: .0115, cs: 6 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { B(r, .0008, .0009, .034, M.dark, s * .0182, -.05 - i * .008, .068 + i * .0035, .5); B(r, .0008, .0009, .034, M.dark, s * .0182, -.05 - i * .008, .068 + i * .0035, -.7); }
  guard(r, -.03, .036, -.05, -.018, .011); trig(r, .012, -.022); trig(r, -.01, -.02); for (const s of [-1, 1]) X(r, .006, [[.03, .032], [.018, .032], [.02, .046, .003], [.034, .054, .003], [.038, .05, .002], [.03, .042, .003]], M.gun, { x: s * .013, b: .001 }); X(r, .005, slot(.045, .016, .037, .043, .002), M.gunL);
  const brl = G(r, 0, .02, -.045); for (const s of [-1, 1]) { L(brl, [[0, .0148], [-.05, .0142], [-.23, .0128], [-.232, .012], [-.232, .0098]], M.gun, s * .0145, .008, 0, 20); const o = new THREE.Mesh(new THREE.CircleGeometry(.0098, 18), M.dark); o.position.set(s * .0145, .008, -.2318); o.rotation.y = Math.PI; brl.add(o); const e = new THREE.Mesh(new THREE.CircleGeometry(.0098, 18), M.dark); e.position.set(s * .0145, .008, .0004); brl.add(e); }
  X(brl, .007, [[0, .021], [-.23, .02], [-.23, .015], [0, .015]], M.gun, { b: .001 }); X(brl, .038, [[-.012, -.002], [-.15, .0, .01], [-.156, -.012, .01], [-.1, -.022, .02], [-.012, -.024, .008]], M.wood, { rd: 1, b: .009 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B(brl, .0008, .0009, .02, M.dark, s * .0192, -.012, -.035 - i * .014, .7); sphere(brl, .0032, M.brass, 0, .0225, -.222);
  P.brl = brl; const sh = G(r); for (const s of [-1, 1]) { C(sh, .012, .012, .05, M.shellRed, s * .015, 0, 0, 14); C(sh, .0126, .0126, .012, M.brass, s * .015, 0, .025, 14); } sh.visible = false; P.shells = sh;
  return mk(r, P, { sightY: .048, adsZ: .4, muzzle: anchor(r, 0, .028, -.28), eject: anchor(r, 0, .03, -.05), rh: anchor(r, 0, -.055, .06), lh: anchor(r, 0, -.015, -.12), lhRest: new V3(0, -.015, -.12) });
}
function buildFlare() { // signal pistol
  const r = new THREE.Group(), P = {};
  X(r, .034, [[.045, .03, .012], [.02, .046, .008], [-.044, .046], [-.046, .002], [-.02, -.018, .01], [.03, -.018, .01], [.05, .0, .01]], M.orange, { b: .005 }); X(r, .034, [[.03, -.01], [.054, -.004, .01], [.072, -.05, .03], [.088, -.108, .008], [.048, -.118, .008], [.036, -.06, .03], [.022, -.02]], M.orange, { rd: 1, b: .009 }); X(r, .0365, [[.05, -.03, .008], [.064, -.055, .02], [.076, -.1, .006], [.052, -.106, .006], [.042, -.06, .02], [.036, -.034, .008]], M.rub, { rd: 1, b: .004 });
  guard(r, -.034, .034, -.05, -.014, .011, M.orange); trig(r, .004, -.018, M.poly); X(r, .008, [[.05, .03], [.036, .03], [.04, .052, .003], [.054, .058, .003]], M.gun); for (const [z, y] of [[.024, .01], [-.03, .012], [.0, .03]]) pin(r, z, y, .035, .004); ring(r, .008, .0016, M.gunL, 0, -.124, .068, 14).rotation.y = Math.PI / 2;
  const brl = G(r, 0, .022, -.045); L(brl, [[0, .0225], [0, .026], [-.02, .026], [-.022, .0235], [-.17, .0235], [-.172, .0265], [-.196, .0265], [-.2, .0245], [-.2, .0185]], M.orange, 0, .008, 0, 26); L(brl, [[-.171, .0268], [-.197, .0268]], M.gun, 0, .008, 0, 26); for (let i = 0; i < 4; i++) ring(brl, .0236, .0009, M.dark, 0, .008, -.05 - i * .012, 26); bore(brl, -.1998, .008, .0186); { const o = new THREE.Mesh(new THREE.CircleGeometry(.0186, 20), M.dark); o.position.set(0, .008, .0005); brl.add(o); } X(brl, .004, [[-.18, .033], [-.196, .033], [-.194, .046, .002], [-.188, .046, .002]], M.gun, { b: .0008 });
  P.brl = brl; const sh = G(r); C(sh, .018, .018, .06, M.red, 0, 0, 0, 18); C(sh, .0195, .0195, .012, M.brass, 0, 0, .03, 18); sh.visible = false; P.shells = sh;
  return mk(r, P, { sightY: .068, adsZ: .38, muzzle: anchor(r, 0, .03, -.27), eject: anchor(r, 0, .03, -.05), rh: anchor(r, 0, -.06, .06), lh: anchor(r, -.012, -.08, .07), lhRest: new V3(-.012, -.08, .07) });
}
function buildDual() { // a matched pair of compensated pistols
  const r = new THREE.Group(), P = {};
  const one = (x, mirror) => {
    const g = G(r, x, 0, 0); g.rotation.z = mirror ? .08 : -.08; const sl = slide(g, -.046, .19, .0265, .034, M.steel, { front: 1 }); pSights(sl, .095, .034, .056, M.glowR); X(sl, .027, [[-.095, .015, .003], [-.123, .015, .003], [-.123, -.014, .004], [-.095, -.014]], M.gun, { b: .003 }); for (let i = 0; i < 2; i++) B(sl, .014, .002, .006, M.dark, 0, .0145, -.103 - i * .011);
    pFrame(g, M.gun, { panel: M.red, trig: M.red }); const mag = pMag(g, M.gunL, M.gun); return { g, sl, mag, slRest: sl.position.z, magRest: mag.position.clone(), muzzle: anchor(g, 0, .032, -.18), grip: anchor(g, 0, -.06, .035) };
  };
  P.R = one(.13, false); P.L = one(-.13, true); const muzzle = anchor(r, .13, .032, -.18);
  return mk(r, P, { noAds: true, muzzle, eject: anchor(r, .15, .045, -.04), rh: anchor(r, .13, -.06, .035), lh: anchor(r, -.13, -.06, .035), lhRest: new V3(-.13, -.06, .035), magBottom: new V3(0, -.12, .04), ch: new V3(0, .03, .02) });
}
function buildDaggers() {
  const r = new THREE.Group(), P = {}; P.item = kunai(r); P.item.rotation.set(.2, 0, 0);
  const spare = G(r, -.05, -.06, .06); kunai(spare).rotation.set(.3, .2, .5); kunai(spare).rotation.set(.2, -.1, .9); P.spare = spare;
  return mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.15), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.0, .02), lh: anchor(r, 0, 0, 0), lhRest: new V3(0, 0, 0) });
}
function buildSling() { // carved forked branch
  const r = new THREE.Group(), P = {};
  T(r, [[0, -.125, .004], [.002, -.08, .0], [0, -.03, 0], [-.004, -.004, 0]], .0145, M.wood, 14, 12); for (const s of [-1, 1]) { T(r, [[0, -.02, 0], [s * .02, .01, 0], [s * .046, .04, 0], [s * .057, .08, 0], [s * .058, .104, 0]], .0105, M.wood, 16, 10); D(r, .0125, .0125, .012, M.leather, s * .058, .092, 0, 14); sphere(r, .0106, M.wood, s * .058, .104, 0); } sphere(r, .0146, M.wood, 0, -.125, .004);
  for (let i = 0; i < 9; i++) { const o = ring(r, .0152, .0024, M.leather, 0, -.045 - i * .0058, .0005, 16); o.rotation.x = Math.PI / 2 + .12 * (i % 2 ? 1 : -1); }
  P.tips = [anchor(r, -.058, .095, 0), anchor(r, .058, .095, 0)]; P.s1 = new THREE.Mesh(bandCyl, M.band); P.s2 = new THREE.Mesh(bandCyl, M.band); r.add(P.s1, P.s2);
  P.pouch = G(r, 0, .09, .05); const pc = new THREE.Mesh(new THREE.SphereGeometry(.018, 14, 8, 0, TAU, Math.PI * .45, Math.PI * .5), M.leather); pc.scale.set(1.1, .8, .8); pc.position.y = .01; P.pouch.add(pc); P.pebble = sphere(P.pouch, .013, new THREE.MeshStandardMaterial({ color: 0x8b8780, roughness: .8 }), 0, .012, 0); P.nockRest = .05;
  r.updateMatrixWorld(true); placeSeg(P.s1, P.tips[0].position, P.pouch.position); placeSeg(P.s2, P.tips[1].position, P.pouch.position);
  return mk(r, P, { sightY: .09, adsZ: .5, muzzle: anchor(r, 0, .09, -.1), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, .07, .07), lh: anchor(r, 0, -.06, 0), lhRest: new V3(0, -.06, 0) });
}

// ---------------- MELEE ----------------
function buildFists() { // taped hands with knuckle guards
  const r = new THREE.Group(), P = {}; const rh = anchor(r, .11, -.02, 0), lh = anchor(r, -.11, -.02, 0);
  for (const h of [rh, lh]) { B(h, .076, .03, .07, M.tape, 0, .02, -.015); B(h, .076, .028, .028, M.tape, 0, -.01, .045); for (let i = 0; i < 4; i++) B(h, .078, .0014, .0745, M.leather, 0, .012 + i * .007, -.015, i % 2 ? .03 : -.03); for (let i = 0; i < 4; i++) B(h, .015, .016, .01, M.gunL, -.0285 + i * .019, .02, -.052); }
  return mk(r, P, { noAds: true, rh, lh, rhRest: new V3(.11, -.02, 0), lhRest: new V3(-.11, -.02, 0), muzzle: anchor(r, 0, 0, -.2), eject: anchor(r, 0, 0, 0) });
}
const oneH = (r, P, z = -.25, o = {}) => mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, z), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .0), lh: anchor(r, 0, 0, 0), lhRest: new V3(0, 0, 0), ...o });
// two-sided ground blade: spine profile with a thin bright edge bevel
function blade(p, pts, edge, th = .0044, m = M.blade, o = {}) { X(p, th, pts, m, { b: th * .3, ...o }); if (edge) X(p, th * .55, edge, M.steel, { b: th * .2 }); }
function buildKnife() { // combat knife: clip point, saw back, fuller
  const r = new THREE.Group(), P = {};
  X(r, .024, [[.058, .013, .006], [.03, .0155, .012], [-.044, .013, .006], [-.046, -.013, .006], [-.03, -.012, .008], [-.018, -.017, .01], [.0, -.0125, .01], [.018, -.0175, .01], [.04, -.013, .01], [.06, -.018, .006]], M.poly, { rd: 1, b: .0075 }); for (let i = 0; i < 9; i++) B(r, .0246, .02, .0022, M.rub, 0, -.001, -.034 + i * .0095);
  X(r, .012, [[-.044, .026, .004], [-.054, .028, .004], [-.056, -.034, .004], [-.046, -.032, .004]], M.gun, { b: .002 }); X(r, .018, [[.068, .011, .003], [.056, .013], [.058, -.016], [.07, -.012, .003]], M.gun); ring(r, .0045, .0012, M.steel, 0, -.002, .0706, 12).rotation.y = Math.PI / 2;
  const top = [[-.05, .0145]]; for (let i = 0; i < 9; i++) { top.push([-.07 - i * .0085, .0145], [-.0735 - i * .0085, .0105]); } blade(r, [...top, [-.152, .0145], [-.176, .011, .02], [-.248, -.0035], [-.222, -.0125, .03], [-.18, -.0165, .03], [-.05, -.0165]], [[-.06, -.0135], [-.182, -.0135, .03], [-.222, -.01, .03], [-.249, -.0035], [-.222, -.0148, .03], [-.182, -.0188, .03], [-.06, -.0188]], .005);
  X(r, .0052, slot(-.066, -.158, .001, .0055, .002), M.gun, { b: .0002 }); return oneH(r, P);
}
function buildHammer() { // forged sledge on an ash handle
  const r = new THREE.Group(), P = {}; const q = [[.09, .0215], [.082, .0225], [.04, .0165], [-.1, .0158], [-.4, .0152], [-.5, .0175], [-.6, .0185], [-.606, .014]]; const h0 = L(r, q, M.wood, 0, 0, 0, 20); h0.scale.set(.82, 1.08, 1);
  for (let i = 0; i < 12; i++) { const o = ring(r, .0168, .0022, M.leather, 0, 0, .05 - i * .0085, 18); o.scale.set(.84, 1.08, 1); }
  const h = G(r, 0, 0, -.55), face = (s) => { const g = G(h, 0, s * .0, 0); g.rotation.x = -s * Math.PI / 2; L(g, [[-.03, .038], [-.062, .042], [-.07, .05], [-.146, .05], [-.153, .046], [-.153, .001]], M.steel, 0, 0, 0, 8).rotation.z = Math.PI / 8; ring(g, .0505, .0012, M.dark, 0, 0, -.078, 8).rotation.z = Math.PI / 8; return g; }; face(1); face(-1);
  X(h, .08, [[.05, .036, .01], [-.05, .036, .01], [-.05, -.036, .01], [.05, -.036, .01]], M.gun, { b: .008 }); X(h, .082, slot(.03, -.03, -.016, .016, .004), M.gunL, { b: .001 }); B(h, .034, .012, .006, M.steel, 0, 0, -.056); 
  return mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.6), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .02), lh: anchor(r, 0, 0, -.12), lhRest: new V3(0, 0, -.12) });
}
function buildSaw() { // chainsaw
  const r = new THREE.Group(), P = {};
  X(r, .078, [[.12, .03, .02], [.09, .066, .02], [-.06, .062, .02], [-.13, .03, .02], [-.135, -.05, .012], [.11, -.06, .014], [.128, -.02, .01]], M.orange, { b: .009 }); X(r, .096, [[.075, .03, .016], [-.03, .036, .016], [-.05, -.02, .012], [-.03, -.052, .01], [.08, -.05, .012]], M.poly, { b: .006 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) X(r, .001, [[.062 - i * .014, .022, .002], [.055 - i * .014, .022, .002], [.05 - i * .014, -.036, .002], [.057 - i * .014, -.036, .002]], M.dark, { x: s * .0482, b: .0002 }); D(r, .018, .018, .1, M.gunL, 0, -.03, -.09, 20).rotation.z = Math.PI / 2; for (const s of [-1, 1]) D(r, .006, .006, .104, M.steel, 0, -.012, -.105 + s * .0, 6).rotation.z = Math.PI / 2;
  X(r, .06, [[.06, .06], [-.05, .058], [-.04, .078, .01], [.05, .08, .01]], M.gun, { b: .004 }); D(r, .013, .013, .008, M.poly, .02, .084, .03, 16); X(r, .03, [[-.06, -.02], [-.14, -.03], [-.15, -.05, .004], [-.06, -.06]], M.gun, { x: .036 });
  T(r, [[-.05, -.01, -.03], [-.056, .06, -.035], [-.04, .115, -.03], [0, .125, -.022], [.04, .115, -.03], [.056, .06, -.035], [.05, -.01, -.03]], .0085, M.poly, 36, 10); T(r, [[-.026, .122, -.024], [0, .1255, -.022], [.026, .122, -.024]], .0115, M.rub, 10, 10);
  X(r, .05, [[-.066, .05], [-.076, .05], [-.112, .125, .008], [-.1, .13, .006]], M.poly, { b: .003 }); X(r, .032, [[.09, .05, .012], [.2, .034, .03], [.236, -.02, .03], [.215, -.07, .014], [.1, -.058, .01], [.1, -.034], [.185, -.042, .02], [.198, -.018, .02], [.176, .008, .02], [.09, .016]], M.poly, { rd: 1, b: .008 }); trig(r, .165, .004); 
  const bar = G(r, 0, -.01, -.13); X(bar, .0075, [[.01, .029], [-.4, .031, .02], [-.443, .0, .05], [-.4, -.031, .02], [.01, -.029]], M.steel, { b: .001, h: [slot(-.1, -.17, -.005, .005, .005), slot(-.2, -.27, -.005, .005, .005)] }); D(bar, .008, .008, .009, M.gunL, 0, 0, -.405, 14).rotation.z = Math.PI / 2;
  const chain = G(bar); for (let i = 0; i < 13; i++) for (const s of [1, -1]) { const z = -.008 - i * .033; B(chain, .0085, .0065, .02, M.gunL, 0, s * .0325, z); X(chain, .0115, [[z + .008, s * .034], [z - .006, s * .034], [z - .008, s * .0425], [z + .002, s * .0405]], M.steel, { b: .001 }); } P.chain = chain; { const n = G(bar); for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i + .5) / 6 * Math.PI, b = B(n, .0105, .009, .016, M.steel, 0, Math.sin(a) * .034, -.412 - Math.cos(a) * .034); b.rotation.x = a; } }
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, -.01, -.55), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.0, .2), lh: anchor(r, 0, .125, -.02), lhRest: new V3(0, .125, -.02) });
}
function buildScythe() {
  const r = new THREE.Group(), P = {}; L(r, [[.23, .015], [.2, .0165], [-.4, .0145], [-.88, .0158], [-.92, .0158]], M.wood, 0, 0, 0, 16); L(r, [[.245, .012], [.24, .0185], [.2, .0185]], M.steel, 0, 0, 0, 16);
  for (let i = 0; i < 12; i++) { ring(r, .0162, .002, M.leather, 0, 0, .16 - i * .008, 16); ring(r, .0155, .002, M.leather, 0, 0, -.22 - i * .008, 16); } L(r, [[-.82, .017], [-.83, .022], [-.93, .023], [-.96, .012]], M.gun, 0, 0, 0, 18); for (const z of [-.85, -.9]) D(r, .004, .004, .052, M.steel, 0, 0, z, 8);
  const s = [[.02, -.03], [-.02, -.045], [-.3, -.075, .2], [-.5, .0, .16], [-.63, .17], [-.47, .055, .16], [-.28, -.012, .2], [.0, .02], [.03, .02]], g = crease(extr(s, .008, { b: .0026, cs: 10 })); g.rotateX(-Math.PI / 2); put(r, g, M.blade, { z: -.9 });
  const e = crease(extr([[-.03, -.038], [-.3, -.069, .2], [-.5, .004, .16], [-.632, .172], [-.505, -.006, .16], [-.3, -.082, .2], [-.03, -.051]], .003, { b: .0008, cs: 10 })); e.rotateX(-Math.PI / 2); put(r, e, M.steel, { z: -.9 });
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.9), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .12), lh: anchor(r, 0, 0, -.26), lhRest: new V3(0, 0, -.26) });
}
function buildKatana() { // ray skin and silk grip, iron guard, visible temper line
  const r = new THREE.Group(), P = {}; const g = L(r, [[.14, .0125], [.03, .0118], [-.076, .0132]], M.white, 0, 0, 0, 18); g.scale.set(.86, 1.12, 1);
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const o = ring(r, .0136, .0022, M.poly, 0, 0, .13 - i * .0165, 18); o.scale.set(.86, 1.1, 1); o.rotation.x = s * .42; } const k = L(r, [[.152, .008], [.149, .0145], [.134, .0145]], M.gun, 0, 0, 0, 18); k.scale.set(.86, 1.12, 1); const k2 = L(r, [[-.066, .0145], [-.08, .015]], M.gun, 0, 0, 0, 18); k2.scale.set(.86, 1.12, 1);
  const ts = [], n = 40; for (let i = 0; i < n; i++) { const a = i / n * TAU, R = .037 + .0022 * Math.cos(a * 4); ts.push([Math.cos(a) * R * .94, Math.sin(a) * R]); } F(r, .0055, ts, M.gun, { z: -.085, b: .0014, h: [[[.014, -.02, .006], [.024, -.012, .006], [.022, .004, .006], [.015, .002, .004]].reverse(), [[-.014, -.02, .006], [-.024, -.012, .006], [-.022, .004, .006], [-.015, .002, .004]]] }); L(r, [[-.088, .0105], [-.108, .0095]], M.brass, 0, .001, 0, 14).scale.set(.6, 1.25, 1);
  const c = (z) => { const t = (-z - .1) / .74; return t * t * .034; }, sp = [], ed = [], hm = []; for (let i = 0; i <= 16; i++) { const z = -.1 - i / 16 * .7; sp.push([z, .0125 + c(z)]); ed.push([z, -.0125 + c(z)]); hm.push([z, -.0125 + c(z) + .0075 + Math.sin(i * 1.9) * .0016]); }
  X(r, .0062, [...sp, [-.846, .031 + .006], ...ed.slice().reverse()], M.blade, { b: .0018 }); X(r, .0064, [...hm, [-.838, .0335], ...ed.slice().reverse().map(([z, y]) => [z, y + .0015])], M.steel, { b: .0024 }); X(r, .0066, [...sp.slice(0, 14).map(([z, y]) => [z, y - .003]), ...sp.slice(0, 14).reverse().map(([z, y]) => [z, y - .006])], M.gunL, { b: .0002 });
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.8), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .0), lh: anchor(r, 0, 0, .1), lhRest: new V3(0, 0, .1) });
}
const BATP = [[.078, .001], [.076, .016], [.07, .0225], [.062, .0225], [.052, .0145], [-.05, .0128], [-.2, .0165], [-.36, .0265], [-.48, .0325], [-.66, .0335], [-.705, .031], [-.722, .024], [-.728, .012], [-.729, .001]];
function buildBat() { // turned ash bat
  const r = new THREE.Group(), P = {}; L(r, BATP, M.wood, 0, 0, 0, 28); for (let i = 0; i < 17; i++) ring(r, .0136 + (i < 3 ? .0004 : 0), .0019, i % 2 ? M.tape : M.rub, 0, 0, .046 - i * .0062, 18); L(r, [[-.4, .0296], [-.408, .0302]], M.dark, 0, 0, 0, 26); L(r, [[-.42, .0308], [-.424, .031]], M.dark, 0, 0, 0, 26);
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.7), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .03), lh: anchor(r, 0, 0, -.06), lhRest: new V3(0, 0, -.06) });
}
function buildSpear() { // LONGFANG: black lacquer and gold wire, a broad split blade with an ember down its spine, two swept wings
  const root = new THREE.Group(), r = G(root, 0, 0, .52), P = {}, lac = phys(0x14101a, .25, .22, 1, .08), gold = phys(0xd9a441, 1, .24, .4, .2), glow = P.glow = new THREE.MeshStandardMaterial({ color: 0x3a0a06, emissive: 0xff4a18, emissiveIntensity: 1.2, roughness: .3 });
  L(r, [[.3, .0125], [-1.16, .0125], [-1.2, .0135]], lac, 0, 0, 0, 18);
  L(r, [[.47, .0006], [.4, .011], [.375, .0125], [.36, .019], [.335, .02], [.32, .0145], [.29, .0145]], gold, 0, 0, 0, 18); // butt spike
  for (const [a, b] of [[-.52, -.3], [-.86, -.62], [-1.06, -1.0]]) { const n = Math.round((b - a) / .0062); for (let i = 0; i < n; i++) ring(r, .0136, .0019, i % 6 ? M.leather : gold, 0, 0, a + i * .0062, 14); for (const z of [a - .01, b + .004]) L(r, [[z + .008, .0145], [z + .005, .0165], [z - .005, .0165], [z - .008, .0145]], gold, 0, 0, 0, 18); }
  for (let i = 0; i < 26; i++) { const a = i * .62; for (const q of [0, Math.PI]) { const o = B(r, .0035, .0035, .02, gold, Math.cos(a + q) * .0135, Math.sin(a + q) * .0135, -.5 - i * .0135); o.rotation.set(0, 0, a + q); } } // twin gold vines up the shaft
  L(r, [[-1.12, .0145], [-1.13, .021], [-1.155, .024], [-1.18, .021], [-1.2, .026], [-1.225, .026], [-1.25, .017], [-1.3, .013]], gold, 0, 0, 0, 22); ring(r, .0262, .0026, glow, 0, 0, -1.212, 22);
  // blade: two halves with the ember between them
  for (const s of [-1, 1]) { const g = crease(extr([[s * .004, 0], [s * .03, .015, .01], [s * .052, .075, .03], [s * .05, .15, .05], [s * .03, .27, .06], [s * .0035, .44]], .012, { b: .0048, cs: 8 })); g.rotateX(-Math.PI / 2); g.scale(1.45, 1.45, 1.25); put(r, g, M.blade, { z: -1.26 }); }
  { const g = extr([[-.0045, .0], [-.0055, .1], [-.0035, .3], [0, .4], [.0035, .3], [.0055, .1], [.0045, .0]], .009, { b: .001 }); g.rotateX(-Math.PI / 2); g.scale(1.7, 1.6, 1.25); put(r, g, glow, { z: -1.26 }); }
  for (const s of [-1, 1]) { // wings, hooked forward
    const g = crease(extr([[s * .012, .0], [s * .06, -.03, .02], [s * .115, .01, .04], [s * .135, .1], [s * .1, .045, .03], [s * .058, .022, .02], [s * .014, .04]], .01, { b: .004, cs: 6 })); g.rotateX(-Math.PI / 2); g.scale(1.3, 1.3, 1.3); put(r, g, M.blade, { z: -1.2 });
    const e = extr([[s * .05, -.012], [s * .1, .018], [s * .096, .024], [s * .05, -.004]], .0125, { b: .0006 }); e.rotateX(-Math.PI / 2); e.scale(1.3, 1.35, 1.3); put(r, e, glow, { z: -1.2 });
  }
  const red = new THREE.MeshStandardMaterial({ color: 0xa3151f, roughness: .85, side: THREE.DoubleSide }), black = new THREE.MeshStandardMaterial({ color: 0x1a1218, roughness: .9 });
  for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, t = new THREE.Mesh(new THREE.ConeGeometry(.0052, .105 + (i % 3) * .018, 5), i % 4 ? red : black); t.rotation.set(-Math.PI / 2 + .35 + Math.sin(a) * .35, 0, 0); t.position.set(Math.cos(a) * .019, Math.sin(a) * .019 - .008, -1.09); t.rotation.z = Math.cos(a) * .38; r.add(t); }
  for (const [x, w, l] of [[-.012, .016, .26], [.014, .013, .2]]) { const g = new THREE.PlaneGeometry(w, l, 1, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .5 - p.getY(i) / l; p.setZ(i, Math.sin(k * 5 + x * 90) * .018 * k); } g.translate(0, -l / 2, 0); g.computeVertexNormals(); const q = new THREE.Mesh(g, red); q.position.set(x, -.02, -1.11); q.rotation.set(.35, x * 20, x * 6); r.add(q); }
  const aura = P.aura = new THREE.Mesh(new THREE.ConeGeometry(.075, .62, 7, 1, true).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); aura.position.z = -1.48; aura.visible = false; aura.userData.dyn = true; r.add(aura);
  return mk(root, P, { noAds: true, muzzle: anchor(root, 0, 0, -1.3), eject: anchor(root, 0, 0, 0), rh: anchor(root, 0, 0, .12), lh: anchor(root, 0, 0, -.2), lhRest: new V3(0, 0, -.2) });
}

// ---------------- HIDDEN (story mode rewards) ----------------
const warpGlow = new THREE.MeshBasicMaterial({ color: 0xc48aff }), warpCore = new THREE.MeshBasicMaterial({ color: 0xf2e4ff }), warpShell = phys(0x2a1f3d, .55, .32, .6, .2), warpTrim = phys(0xd8c7ff, .9, .18, .5, .1);

function buildWarp() { // "왜곡": a distortion-field rifle; coils around an open lens, glowing core cell
  const r = new THREE.Group(), P = {};
  X(r, .05, [[.1, .07, .012], [-.2, .078, .01], [-.24, .06, .01], [-.24, .0, .012], [-.06, -.03, .01], [.1, -.022, .012]], warpShell, { b: .006 }); X(r, .052, [[.06, .05, .004], [-.2, .056, .004], [-.19, .044, .004], [.06, .038, .004]], warpGlow, { b: .001 }); rail(r, -.2, .08, .09, .02, warpTrim);
  // split barrel: two rails with the field between them
  for (const s of [-1, 1]) { B(r, .014, .05, .42, warpShell, s * .034, .03, -.44); B(r, .004, .02, .4, warpGlow, s * .026, .03, -.44); }
  const coils = G(r, 0, .03, -.44); for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.05 - i * .003, .006, 6, 24), i % 2 ? warpTrim : warpGlow); t.position.z = .16 - i * .08; coils.add(t); }
  P.coils = coils;
  const lens = new THREE.Mesh(new THREE.TorusGeometry(.055, .01, 8, 28), warpTrim); lens.position.set(0, .03, -.68); r.add(lens);
  const orb = sphere(r, .02, warpCore, 0, .03, -.66); P.orb = orb;
  X(r, .036, [[.1, .06, .008], [.31, .068, .012], [.32, -.07, .014], [.26, -.06, .02], [.18, .0, .03], [.1, .006]], warpShell, { rd: 1, b: .009, h: [slot(.28, .19, .018, .036, .008)] }); X(r, .037, slot(.29, .13, .055, .059, .001), warpGlow, { b: .0004 }); X(r, .04, [[.31, .07, .006], [.326, .064, .008], [.334, -.066, .01], [.312, -.074, .006]], M.rub, { b: .005 });
  grip(r, .045, -.024); guard(r, -.07, .02, -.064, -.026, .012, warpShell); trig(r, -.022, -.03, warpTrim);
  const mag = G(r, 0, -.05, -.14); X(mag, .034, [[.036, .02], [-.036, .02], [-.05, -.1, .01], [.022, -.106, .01]], warpShell, { b: .005 }); X(mag, .035, [[.018, -.02, .008], [-.024, -.02, .008], [-.032, -.082, .008], [.01, -.084, .008]], warpGlow, { b: .001 }); P.mag = mag; P.magRest = mag.position.clone();
  redDot(r, .13, -.06, .05, warpGlow);
  return mk(r, P, { sightY: .13, adsZ: .38, muzzle: anchor(r, 0, .03, -.7), eject: anchor(r, .04, .045, -.04), rh: anchor(r, 0, -.075, .05), lh: anchor(r, 0, -.02, -.36), lhRest: new V3(0, -.02, -.36), magBottom: new V3(0, -.18, -.15), ch: new V3(-.03, .09, .07) });
}

// ---------------- WEAPON SKINS: alternate guns of the same class ----------------
// identical part keys (mag, bolt, slide, pump...) and anchors, so every reload / fire animation works unchanged
// ---- assault rifles ----
const arMk = (r, P, o) => mk(r, P, { sightY: .11, adsZ: .4, muzzle: anchor(r, 0, .036, -.84), eject: anchor(r, .04, .05, -.04), rh: anchor(r, 0, -.075, .06), lh: anchor(r, 0, -.025, -.4), lhRest: new V3(0, -.025, -.4), magBottom: new V3(0, -.2, -.2), ch: new V3(.03, .07, .02), ...o });
const setMag = (P, mag) => { P.mag = mag; P.magRest = mag.position.clone(); };
function buildAK() { // stamped receiver, laminated wood, curved steel magazine
  const r = new THREE.Group(), P = {}, y = .036;
  X(r, .034, [[.1, .058, .004], [-.25, .058], [-.25, -.004], [-.11, -.012], [.1, -.012, .004]], M.gun, { b: .0025 }); X(r, .031, [[.098, .056], [.098, .07, .01], [.07, .084, .01], [-.2, .084, .008], [-.2, .056]], M.gun, { rd: 1, b: .009 }); for (let i = 0; i < 5; i++) X(r, .0318, slot(.05 - i * .05, .043 - i * .05, .066, .0835, .002), M.gunL, { b: .006 });
  X(r, .004, [[.085, .036, .004], [-.02, .05, .003], [-.02, .056, .003], [.09, .045, .004]], M.gunL, { x: .0185, b: .001 }); B(r, .002, .014, .07, M.dark, .0172, .05, -.055); rivets(r, [[.085, .02], [.085, 0], [-.2, .02], [-.2, .002], [-.1, .004], [-.225, .04], [.03, .0]], .0352, .003);
  X(r, .042, [[-.25, .034], [-.27, .036, .006], [-.45, .032, .008], [-.45, .002, .012], [-.38, -.012, .03], [-.27, -.01, .01], [-.25, -.002]], M.wood, { rd: 1, b: .011 }); X(r, .032, [[-.255, .058], [-.255, .088, .012], [-.43, .084, .01], [-.43, .06]], M.wood, { rd: 1, b: .01 }); F(r, .012, rect(.036, .078, .008, .036), M.gun, { z: -.456 }); F(r, .008, rect(.044, .05, .008, .012), M.gun, { z: -.255 });
  barrel(r, -.78, -.25, y, .0085); L(r, [[-.45, .0095], [-.62, .0095], [-.62, .0075]], M.gun, 0, .07, 0, 14); X(r, .02, [[-.6, .026], [-.632, .026], [-.64, .06], [-.615, .08, .006], [-.598, .078]], M.gun); X(r, .02, [[-.68, .026], [-.712, .026], [-.708, .06], [-.688, .06]], M.gun); post(r, -.698, .11, .05, null); L(r, [[-.775, .0115], [-.775, .0125], [-.83, .0125], [-.842, .0105], [-.835, .006]], M.gun, 0, y, 0, 16);
  X(r, .02, [[-.23, .084], [-.3, .088], [-.3, .096, .003], [-.25, .1, .004], [-.225, .11, .003]], M.gun); notch(r, -.232, .1105, .016, .01);
  X(r, .036, [[.1, .046], [.13, .044, .03], [.33, .016, .008], [.336, -.1, .008], [.2, -.03, .04], [.12, -.012, .01], [.1, -.008]], M.wood, { rd: 1, b: .0115 }); X(r, .037, [[.33, .017, .004], [.34, .014, .004], [.346, -.102, .004], [.334, -.104, .004]], M.gun);
  { const g = G(r, 0, -.012, .058); g.rotation.x = -.34; X(g, .03, [[-.018, .01], [.02, .01], [.026, -.05, .03], [.028, -.096, .01], [-.016, -.096, .01], [-.02, -.05, .03]], M.wood, { rd: 1, b: .009 }); } guard(r, -.055, .036, -.052, -.01, .014); trig(r, -.008, -.014); X(r, .006, [[-.058, -.012], [-.066, -.012], [-.062, -.05, .004], [-.054, -.046, .004]], M.gunL);
  const mag = G(r, 0, -.01, -.13); boxMag(mag, .027, .17, .066, M.gun, { curve: .42, lean: .16, ribs: 5, rib: M.gunL, base: M.gun }); setMag(P, mag);
  P.ch = B(r, .03, .008, .012, M.gunL, .03, .06, .0); P.chRest = P.ch.position.z; swivel(r, .3, -.085); return arMk(r, P, { ch: new V3(.03, .07, .0) });
}
function buildSCAR() { // monolithic tan upper, folding stock
  const r = new THREE.Group(), P = {}, y = .045;
  X(r, .046, [[.11, .016], [.11, .08, .006], [-.5, .08, .004], [-.5, .012, .006], [-.22, .012], [-.2, .016]], M.tan, { b: .006 }); rail(r, -.5, .1, .092); X(r, .032, [[.1, .016], [.1, -.02, .012], [.06, -.034, .008], [-.06, -.034], [-.066, -.07, .004], [-.178, -.056, .004], [-.186, .016]], M.tan, { b: .004 });
  for (const s of [-1, 1]) { X(r, .001, slot(-.02, -.24, .056, .066, .004), M.dark, { x: s * .0232, b: .0002 }); sideRail(r, -.49, -.33, s * .0225, .04); for (let i = 0; i < 3; i++) X(r, .001, slot(-.27 - i * .02, -.283 - i * .02, .028, .05, .004), M.dark, { x: s * .0232, b: .0002 }); } B(r, .002, .02, .066, M.steel, .0236, .044, -.05); rivets(r, [[.09, .03], [-.21, .03], [-.46, .024], [-.03, -.01], [0, -.012]], .0475, .0034);
  barrel(r, -.7, -.5, y, .0095); L(r, [[-.52, .014], [-.56, .014], [-.56, .01]], M.gun, 0, y, 0, 16); X(r, .018, [[-.535, .05], [-.565, .05], [-.56, .078], [-.54, .078]], M.gun); birdcage(r, -.77, y, .013, .07); post(r, -.55, .108, .03, null);
  X(r, .036, [[.112, .07, .006], [.3, .07, .008], [.31, -.055, .01], [.27, -.05, .02], [.2, .0, .03], [.112, .012]], M.tan, { rd: 1, b: .008, h: [slot(.28, .2, .02, .035, .006)] }); X(r, .03, [[.28, .068], [.15, .068], [.16, .086, .01], [.27, .086, .01]], M.poly, { rd: 1, b: .008 }); X(r, .04, [[.302, .072, .004], [.318, .066, .006], [.326, -.054, .008], [.306, -.06, .004]], M.rub, { b: .004 });
  grip(r, .05, -.028); guard(r, -.064, .024, -.064, -.03, .012, M.tan); trig(r, -.016, -.034); const mag = G(r, 0, -.05, -.12); boxMag(mag, .03, .14, .074, M.gun, { curve: .06, lean: .06, base: M.poly }); setMag(P, mag);
  P.ch = B(r, .024, .011, .014, M.gun, -.032, .061, -.21); P.chRest = P.ch.position.z; holo(r, .145, -.08);
  return arMk(r, P, { sightY: .145, adsZ: .38, muzzle: anchor(r, 0, y, -.79), lh: anchor(r, 0, .0, -.4), lhRest: new V3(0, .0, -.4), rh: anchor(r, 0, -.075, .05), ch: new V3(-.05, .07, -.21) });
}
function buildAUG() { // bullpup with an integral scope and a clear magazine
  const r = new THREE.Group(), P = {}, y = .034; r.userData.scoped = true;
  X(r, .05, [[.27, .06, .02], [.28, -.07, .02], [.18, -.07, .02], [.155, -.05, .01], [.07, -.05, .01], [.05, -.035, .02], [-.12, -.03], [-.2, -.03, .02], [-.21, .02], [-.05, .058, .02]], M.olive, { rd: 1, b: .012 }); X(r, .036, [[.12, .06], [-.21, .06, .006], [-.26, .05, .01], [-.26, .014, .01], [-.2, .01], [.1, .03]], M.gun, { b: .004 });
  X(r, .026, [[.03, -.03], [.07, -.03, .01], [.08, -.09, .02], [.082, -.138, .01], [.044, -.14, .01], [.034, -.09, .02], [.02, -.05]], M.olive, { rd: 1, b: .009 }); X(r, .02, [[.05, -.13], [-.07, -.125, .03], [-.09, -.03], [-.075, -.03], [-.06, -.105, .025], [.04, -.112]], M.olive, { rd: 1, b: .006 }); trig(r, -.01, -.036, M.poly);
  barrel(r, -.56, -.25, y, .0092); L(r, [[-.255, .018], [-.3, .018], [-.32, .012]], M.gun, 0, y, 0, 18); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI + .3; const q = B(r, .003, .003, .05, M.dark, Math.cos(a) * .0112, y + Math.sin(a) * .0112, -.585); q.rotation.z = a; } L(r, [[-.55, .011], [-.62, .0115], [-.625, .006]], M.gun, 0, y, 0, 16);
  L(r, [[.03, .006], [-.02, .0115], [-.055, .0115], [-.06, .005]], M.poly, 0, 0, 0, 12).position.set(0, -.05, -.3); { const g = G(r, 0, .02, -.3); X(g, .024, [[-.018, .01], [.018, .01], [.02, -.105, .012], [-.016, -.105, .012]], M.olive, { rd: 1, b: .009 }); }
  X(r, .016, [[.07, .06], [-.13, .06], [-.11, .115, .01], [-.02, .1, .02], [.05, .115, .01]], M.gun, { b: .003 }); L(r, [[.1, .017], [.095, .019], [.05, .019], [.03, .0155], [-.1, .0165], [-.14, .0215], [-.17, .0215]], M.gun, 0, .135, 0, 24); for (const [z, rr, f] of [[.096, .016, 0], [-.168, .0205, 1]]) { const o = new THREE.Mesh(new THREE.CircleGeometry(rr, 22), M.glass); o.position.set(0, .135, z); if (f) o.rotation.y = Math.PI; r.add(o); }
  const mag = G(r, 0, -.045, .12); boxMag(mag, .028, .14, .064, M.white, { curve: .22, lean: .1, ribs: 5, base: M.olive }); setMag(P, mag); X(r, .052, [[.278, .05, .006], [.288, .044, .006], [.297, -.066, .01], [.28, -.072, .006]], M.rub, { b: .005 }); B(r, .002, .024, .07, M.dark, .0252, .03, .12);
  P.ch = B(r, .02, .013, .024, M.gunL, -.028, .05, -.13); P.chRest = P.ch.position.z; const m = arMk(r, P, { sightY: .16, adsZ: .36, muzzle: anchor(r, 0, y, -.64), rh: anchor(r, 0, -.075, .045), lh: anchor(r, 0, -.05, -.3), lhRest: new V3(0, -.05, -.3), magBottom: new V3(0, -.19, .12), ch: new V3(-.05, .06, -.13) }); post(r, -.1, .16, .012, M.glowR, false); notch(r, .05, .16, .016, .012); return m;
}
// ---- burst rifles ----
const brMk = (r, P, o) => mk(r, P, { sightY: .145, adsZ: .4, muzzle: anchor(r, 0, .04, -.87), eject: anchor(r, .04, .045, -.04), rh: anchor(r, 0, -.075, .05), lh: anchor(r, 0, -.0, -.4), lhRest: new V3(0, -.0, -.4), magBottom: new V3(0, -.2, -.17), ch: new V3(-.02, .08, .1), ...o });
function buildFAMAS() {
  const r = new THREE.Group(), P = {}, y = .03;
  X(r, .05, [[.24, .07, .02], [.25, -.07, .02], [.16, -.066, .02], [.14, -.044], [.05, -.044], [-.1, -.05, .01], [-.3, -.02, .02], [-.33, .01, .02], [-.31, .06, .02], [-.05, .074, .02]], M.poly, { rd: 1, b: .009 }); X(r, .036, [[.17, .07], [-.29, .066], [-.28, .084, .006], [.16, .086, .006]], M.gun);
  X(r, .024, [[.16, .08], [.12, .146, .02], [-.32, .142, .02], [-.34, .125, .012], [-.29, .06], [-.265, .06], [-.3, .122, .012], [.105, .126, .02], [.13, .08]], M.poly, { rd: 1, b: .006 }); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) X(r, .001, slot(-.14 - i * .023, -.153 - i * .023, .0, .048, .005), M.dark, { x: s * .0252, b: .0002 });
  post(r, -.315, .18, .04, null); notch(r, .105, .1805, .018, .034); barrel(r, -.49, -.31, y, .0092); for (let i = 0; i < 5; i++) ring(r, .0102, .0014, M.gun, 0, y, -.38 - i * .013, 16); birdcage(r, -.535, y, .012, .05);
  for (const s of [-1, 1]) { L(r, [[-.13, .0045], [-.4, .0035], [-.402, .006], [-.415, .006]], M.gunL, s * .032, .002, 0, 8); pin(r, -.15 + s * .001, .002, .066, .005); } X(r, .052, [[.246, .07, .004], [.262, .064, .008], [.27, -.066, .01], [.25, -.074, .004]], M.rub, { b: .005 });
  grip(r, -.085, -.04, M.poly, .03, .1, .28); X(r, .02, [[-.05, -.044], [-.17, -.044], [-.18, -.06, .02], [-.09, -.084, .02], [-.055, -.075, .01]], M.poly, { b: .003, h: [[[-.066, -.05], [-.07, -.07, .01], [-.16, -.057, .01], [-.158, -.05]]] }); trig(r, -.118, -.046); B(r, .002, .024, .07, M.dark, .0252, .035, .08);
  const mag = G(r, 0, -.04, .1); boxMag(mag, .026, .13, .064, M.gun, { curve: .02, lean: .04, base: M.gun }); setMag(P, mag); P.ch = B(r, .02, .014, .022, M.gunL, 0, .1, -.18); P.chRest = P.ch.position.z;
  return brMk(r, P, { sightY: .18, adsZ: .36, muzzle: anchor(r, 0, y, -.55), eject: anchor(r, .045, .04, .06), rh: anchor(r, 0, -.09, -.07), lh: anchor(r, 0, -.05, -.26), lhRest: new V3(0, -.05, -.26), magBottom: new V3(0, -.19, .1), ch: new V3(0, .1, -.18) });
}
function buildM16() { // carry handle, round ribbed handguard, fixed stock
  const r = new THREE.Group(), P = {}, y = .04; X(r, .036, [[.1, .012], [.1, .058, .012], [.085, .07], [-.215, .07], [-.215, .012]], M.gun, { b: .004 }); arLower(r); B(r, .003, .02, .062, M.dark, .0182, .042, -.045); B(r, .0035, .011, .05, M.steel, .0174, .044, -.05); { const fa = C(r, .0085, .0085, .034, M.gun, .021, .05, .035, 12); fa.rotation.y = -.45; }
  X(r, .017, [[.075, .068], [.07, .13, .008], [.03, .137, .006], [-.12, .122, .02], [-.2, .068], [-.165, .068], [-.105, .104, .02], [.02, .114, .01], [.04, .108, .01], [.04, .068]], M.gun, { b: .003 }); ghost(r, .052, .145); D(r, .008, .008, .006, M.gunL, .012, .128, .052, 14).rotation.z = Math.PI / 2;
  L(r, [[-.215, .03], [-.225, .034], [-.24, .034], [-.245, .031], [-.54, .0265], [-.545, .029], [-.555, .029], [-.555, .012]], M.poly, 0, y, 0, 26); for (let i = 0; i < 15; i++) ring(r, .0312 - i * .0003, .0016, M.poly, 0, y, -.26 - i * .0185, 26); barrel(r, -.83, -.55, y, .0092); birdcage(r, -.876, y, .0115, .048);
  X(r, .016, [[-.64, .03], [-.67, .03], [-.655, .118, .004], [-.645, .118, .004], [-.6, .052]], M.gun, { b: .003, h: [[[-.632, .056], [-.648, .056], [-.646, .092]]] }); post(r, -.65, .145, .03, null);
  X(r, .036, [[.1, .058, .004], [.36, .058, .006], [.368, -.07, .008], [.3, -.055, .03], [.18, .008, .04], [.1, .014]], M.poly, { rd: 1, b: .007 }); X(r, .037, [[.36, .058, .004], [.37, .054, .004], [.378, -.07, .004], [.366, -.074, .004]], M.gun); grip(r, .042, -.026, M.poly, .029, .096, .32);
  const mag = G(r, 0, -.05, -.126); boxMag(mag, .0255, .14, .062, M.gunL, { curve: .1, lean: .08, rib: M.gun, base: M.gun }); setMag(P, mag); const ch = G(r, 0, .063, .1); F(ch, .009, [[-.022, -.004, .003], [.022, -.004, .003], [.022, .004, .003], [-.022, .004, .003]], M.gunL, { z: .008, b: .0015 }); P.ch = ch; P.chRest = ch.position.z; swivel(r, .34, -.06); swivel(r, -.655, .034);
  return brMk(r, P, { muzzle: anchor(r, 0, y, -.89), ch: new V3(-.02, .08, .11) });
}
function buildM14() { // full-length walnut battle rifle
  const r = new THREE.Group(), P = {}, y = .045; X(r, .036, [[.09, .06, .02], [-.16, .066, .006], [-.18, .03], [.1, .026]], M.gun, { b: .006 }); X(r, .044, [[.1, .044, .01], [.13, .038, .02], [.17, .014, .04], [.36, .012, .008], [.37, -.115, .008], [.24, -.07, .05], [.14, -.074, .02], [.1, -.08, .02], [.05, -.036, .03], [-.05, -.03], [-.2, -.02, .02], [-.5, .008, .01], [-.505, .036, .008], [-.2, .036]], M.wood, { rd: 1, b: .0125 });
  X(r, .034, [[-.18, .05], [-.19, .07, .01], [-.49, .064, .008], [-.49, .045]], M.wood, { rd: 1, b: .01 }); barrel(r, -.82, -.49, y, .0082); L(r, [[-.5, .0105], [-.62, .0105], [-.625, .007]], M.gun, 0, .02, 0, 14); X(r, .016, [[-.6, .012], [-.63, .012], [-.63, .06], [-.6, .06]], M.gun); birdcage(r, -.89, y, .0112, .075); F(r, .01, rect(.05, .05, .012, .028), M.gun, { z: -.47 }); X(r, .018, [[-.77, .036], [-.8, .036], [-.795, .06], [-.775, .06]], M.gun); post(r, -.785, .1, .045, null); ghost(r, .06, .1); X(r, .02, [[.08, .058], [.03, .058], [.05, .084, .01], [.07, .084, .01]], M.gun);
  guard(r, -.05, .05, -.066, -.032, .012); trig(r, .0, -.034); const mag = G(r, 0, -.028, -.115); boxMag(mag, .03, .1, .072, M.gun, { curve: .06, lean: .04, base: M.gun, ribs: 2, rib: M.gunL }); setMag(P, mag); X(r, .045, [[.362, .014, .004], [.376, .01, .004], [.386, -.116, .004], [.368, -.12, .004]], M.rub); T(r, [[.0, .062, .02], [.024, .058, .0], [.026, .05, -.1]], .004, M.gunL, 10, 6);
  P.ch = B(r, .026, .01, .014, M.steel, .03, .056, -.02); P.chRest = P.ch.position.z; swivel(r, .3, -.095); swivel(r, -.45, .008); return brMk(r, P, { sightY: .1, muzzle: anchor(r, 0, y, -.9), rh: anchor(r, 0, -.065, .1), lh: anchor(r, 0, -.015, -.38), lhRest: new V3(0, -.015, -.38), magBottom: new V3(0, -.16, -.13), ch: new V3(.03, .07, -.02) });
}
// ---- snipers ----
const snMk = (r, P, o) => mk(r, P, { sightY: .125, adsZ: .2, muzzle: anchor(r, 0, .038, -1.18), eject: anchor(r, .04, .05, .0), rh: anchor(r, 0, -.08, .11), rhRest: new V3(0, -.08, .11), lh: anchor(r, 0, -.045, -.36), lhRest: new V3(0, -.045, -.36), magBottom: new V3(0, -.1, -.06), ...o });
function buildAWM() { // thumbhole stock, fluted barrel
  const r = new THREE.Group(), P = {}, y = .038; X(r, .036, [[.12, .062, .006], [-.2, .062, .006], [-.2, .014], [.12, .014]], M.gun, { b: .006 }); B(r, .003, .02, .085, M.dark, .0182, y + .006, -.045);
  X(r, .05, [[.12, .02], [-.5, .02, .008], [-.52, -.004, .012], [-.5, -.036, .014], [-.02, -.046], [.05, -.044, .01], [.068, -.12, .014], [.11, -.13, .014], [.15, -.09, .02], [.3, -.1, .02], [.39, -.1, .01], [.4, .06, .01], [.2, .064, .02], [.15, .05, .02]], M.olive, { rd: 1, b: .011, h: [[[.112, -.02, .014], [.12, -.076, .014], [.152, -.06, .02], [.2, -.03, .02], [.18, .016, .02], [.13, .014, .014]]] });
  X(r, .036, [[.34, .058], [.2, .058], [.21, .08, .01], [.33, .08, .01]], M.gun, { rd: 1, b: .008 }); X(r, .046, [[.392, .062, .004], [.412, .056, .008], [.418, -.094, .01], [.394, -.102, .004]], M.rub, { b: .005 }); for (const [z, q] of [[.09, .0], [-.14, -.014], [-.3, -.012], [.36, .02], [.36, -.06]]) pin(r, z, q, .051, .005);
  L(r, [[-.2, .016], [-.32, .014], [-1.07, .0115]], M.gun, 0, y, 0, 22); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, f = B(r, .0045, .0022, .56, M.dark, Math.cos(a) * .0122, y + Math.sin(a) * .0122, -.72); f.rotation.z = a + Math.PI / 2; } L(r, [[-1.06, .0175], [-1.16, .0175], [-1.165, .007]], M.gun, 0, y, 0, 20); for (let i = 0; i < 3; i++) B(r, .036, .012, .012, M.dark, 0, y, -1.085 - i * .025); bipod(r, -.46, -.03);
  guard(r, -.02, .055, -.08, -.044, .012); trig(r, .026, -.05); const mag = G(r, 0, -.03, -.08); boxMag(mag, .034, .075, .09, M.gun, { ribs: 2, base: M.gun, rib: M.gunL }); setMag(P, mag); rail(r, -.18, .1, .072); scope(r, .125, -.06, .32, M.gun, .037); snBolt(r, P, .06, .046, M.poly, .13, .016); return snMk(r, P, { muzzle: anchor(r, 0, y, -1.18) });
}
function buildMosin() { // long wooden bolt rifle with a bent bolt
  const r = new THREE.Group(), P = {}, y = .038; L(r, [[.12, .016], [-.14, .017], [-.17, .0185], [-.24, .015]], M.gun, 0, y, 0, 20); B(r, .003, .016, .08, M.dark, .0162, y + .004, -.045);
  X(r, .04, [[.12, .03, .01], [.16, .01, .04], [.41, -.018, .008], [.418, -.13, .008], [.26, -.074, .06], [.15, -.07, .03], [.1, -.072, .02], [.06, -.04, .02], [-.1, -.036], [-.3, -.02, .02], [-.86, .004, .008], [-.865, .036, .008], [-.2, .036]], M.wood, { rd: 1, b: .011 }); X(r, .03, [[-.21, .045], [-.22, .062, .008], [-.8, .056, .006], [-.8, .042]], M.wood, { rd: 1, b: .009 });
  for (const z of [-.46, -.76]) { F(r, .014, rect(.044, .062, .014, .026), M.gun, { z }); D(r, .003, .003, .05, M.gunL, 0, -.004, z, 8).rotation.z = Math.PI / 2; } barrel(r, -1.17, -.8, y, .0082); X(r, .01, [[-1.13, .044], [-1.16, .044], [-1.156, .074, .002], [-1.146, .074, .002]], M.gun); L(r, [[-.86, .0035], [-1.1, .0035], [-1.11, .005], [-1.125, .005]], M.gunL, 0, .012, 0, 10); X(r, .041, [[.41, -.016, .004], [.422, -.02, .004], [.43, -.132, .004], [.414, -.134, .004]], M.gun);
  for (const s of [-1, 1]) X(r, .001, slot(.31, .28, -.05, -.036, .006), M.brass, { x: s * .0202, b: .0003 }); X(r, .022, [[.02, -.036], [-.1, -.036], [-.095, -.085, .008], [-.01, -.066, .01]], M.gun); guard(r, -.012, .064, -.07, -.036, .011); trig(r, .032, -.04); const mag = G(r, 0, -.036, -.055); X(mag, .024, [[.04, .01], [-.05, .01], [-.045, -.05, .006], [.03, -.034, .008]], M.gun); setMag(P, mag);
  X(r, .006, [[.02, .03], [-.1, .03], [-.09, .09], [.0, .09]], M.gun, { x: -.021 }); scope(r, .12, -.04, .22, M.gun, .024); snBolt(r, P, .06, .044, M.steel, .13, .036); return snMk(r, P, { sightY: .12, rh: anchor(r, 0, -.055, .11), rhRest: new V3(0, -.055, .11) });
}
function buildSVD() { // slim marksman rifle, skeleton stock, ribbed handguard
  const r = new THREE.Group(), P = {}, y = .038; X(r, .034, [[.12, .058, .006], [-.2, .06], [-.2, -.004], [-.12, -.02], [.1, -.02, .006]], M.gun, { b: .003 }); X(r, .031, [[.115, .056], [.11, .078, .01], [-.16, .08, .008], [-.17, .056]], M.gun, { rd: 1, b: .009 }); B(r, .003, .016, .08, M.dark, .0172, .046, -.05); X(r, .004, [[.09, .02, .004], [-.02, .034, .003], [-.02, .04, .003], [.094, .03, .004]], M.gunL, { x: .0185, b: .001 });
  X(r, .042, [[-.2, .062, .006], [-.5, .056, .01], [-.5, .008, .012], [-.36, -.014, .04], [-.2, -.006]], M.wood, { rd: 1, b: .011 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) X(r, .001, slot(-.25 - i * .038, -.272 - i * .038, .034, .044, .005), M.dark, { x: s * .0208, b: .0004 }); barrel(r, -1.08, -.5, y, .0085); L(r, [[-.5, .008], [-.7, .008]], M.gun, 0, .062, 0, 12); X(r, .018, [[-.69, .026], [-.725, .026], [-.72, .074, .004], [-.69, .074, .004]], M.gun); post(r, -.98, .088, .04, null); X(r, .016, [[-.96, .028], [-1., .028], [-.99, .05], [-.97, .05]], M.gun); birdcage(r, -1.15, y, .0125, .075);
  X(r, .036, [[.1, .046, .006], [.16, .048, .02], [.39, .012, .008], [.4, -.11, .01], [.3, -.098, .02], [.15, -.13, .016], [.09, -.136, .014], [.075, -.08, .02], [.07, -.018]], M.wood, { rd: 1, b: .0105, h: [[[.125, .012, .014], [.12, -.05, .02], [.14, -.092, .014], [.3, -.064, .02], [.34, -.05, .02], [.33, -.012, .02]]] }); X(r, .034, [[.32, .028], [.18, .046], [.19, .066, .01], [.31, .05, .01]], M.leather, { rd: 1, b: .009 }); X(r, .037, [[.39, .014, .004], [.402, .01, .004], [.412, -.11, .004], [.396, -.114, .004]], M.rub);
  guard(r, -.03, .056, -.062, -.018, .012); trig(r, .018, -.022); const mag = G(r, 0, -.018, -.085); boxMag(mag, .03, .085, .08, M.gun, { curve: .16, lean: .06, ribs: 3, rib: M.gunL, base: M.gun }); setMag(P, mag); X(r, .008, [[.02, .02], [-.1, .02], [-.08, .1], [.0, .1]], M.gun, { x: -.021 }); const sc = scope(r, .125, -.03, .2, M.gun, .027); X(sc, .02, slot(-.02, -.05, -.045, -.018, .004), M.gun); L(sc, [[.145, .031], [.13, .03], [.1, .0285]], M.rub, 0, 0, 0, 22); snBolt(r, P, .05, .046, M.steel, .12, .01); return snMk(r, P, { muzzle: anchor(r, 0, y, -1.16), rh: anchor(r, 0, -.075, .1), rhRest: new V3(0, -.075, .1), lh: anchor(r, 0, -.02, -.36), lhRest: new V3(0, -.02, -.36) });
}
function buildBarrett() { // anti-materiel rifle
  const r = new THREE.Group(), P = {}, y = .04; X(r, .05, [[.18, .07, .006], [-.5, .07, .006], [-.52, .05], [-.52, .014, .006], [.18, .014]], M.tan, { b: .006, h: [0, 1, 2, 3, 4].map(i => slot(-.24 - i * .055, -.28 - i * .055, .05, .061, .005)) }); X(r, .046, [[.2, .016], [.2, -.03, .012], [.12, -.05, .01], [-.02, -.05], [-.03, -.06], [-.16, -.056], [-.2, -.02, .02], [-.42, -.01, .01], [-.44, .016]], M.tan, { b: .005 }); rail(r, -.5, .16, .082);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) X(r, .001, slot(-.24 - i * .055, -.28 - i * .055, .024, .034, .005), M.dark, { x: s * .0252, b: .0002 }); B(r, .003, .024, .1, M.dark, .0252, .042, -.05); B(r, .003, .014, .09, M.steel, .0256, .043, -.05); L(r, [[-.52, .019], [-.6, .017], [-1.04, .0145]], M.gun, 0, y, 0, 22); for (let i = 0; i < 8; i++) ring(r, .0175, .0016, M.gun, 0, y, -.56 - i * .02, 20);
  X(r, .06, [[-1.04, .024, .004], [-1.04, .056, .004], [-1.08, .066, .004], [-1.12, .058], [-1.16, .07, .004], [-1.18, .06, .004], [-1.18, .02, .004], [-1.16, .01, .004], [-1.12, .022], [-1.08, .014, .004]], M.gun, { b: .005, h: [slot(-1.075, -1.1, .026, .054, .004), slot(-1.13, -1.158, .026, .054, .004)] }); bore(r, -1.1804, y, .01);
  X(r, .044, [[.2, .066, .006], [.36, .062, .01], [.366, -.05, .012], [.28, -.058, .02], [.2, -.03]], M.tan, { b: .006 }); X(r, .05, [[.36, .066, .006], [.39, .06, .01], [.395, -.05, .012], [.364, -.058, .006]], M.rub, { b: .006 }); X(r, .04, [[.33, .064], [.2, .066], [.21, .088, .012], [.32, .084, .012]], M.rub, { rd: 1, b: .01 }); grip(r, .085, -.044); guard(r, -.02, .064, -.082, -.046, .012); trig(r, .026, -.05); bipod(r, -.42, -.012); L(r, [[0, .008], [-.09, .008]], M.gun, 0, -.062, .3, 12).rotation.x = Math.PI / 2;
  const mag = G(r, 0, -.045, -.09); boxMag(mag, .038, .1, .11, M.gun, { ribs: 3, rib: M.gunL, base: M.gun }); setMag(P, mag); scope(r, .13, -.02, .3, M.gun, .035); snBolt(r, P, .06, .048, M.steel, .13, .0); return snMk(r, P, { sightY: .13, muzzle: anchor(r, 0, y, -1.2), rh: anchor(r, 0, -.09, .1), rhRest: new V3(0, -.09, .1), lh: anchor(r, 0, -.03, -.34), lhRest: new V3(0, -.03, -.34), magBottom: new V3(0, -.14, -.09) });
}
function buildLightPitty() { // original energy rifle: pearl shell, glowing cells
  const r = new THREE.Group(), P = {}, y = .045; X(r, .05, [[.12, .062, .01], [-.16, .072, .02], [-.66, .058, .01], [-.7, .03, .01], [-.62, .0, .02], [-.2, -.02, .02], [.1, -.03, .01]], M.pearl, { rd: 1, b: .011 }); X(r, .052, [[-.1, .036, .004], [-.62, .036, .004], [-.6, .026, .004], [-.1, .024, .004]], M.glowC, { b: .001 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) X(r, .001, [[-.2 - i * .08, .012, .004], [-.255 - i * .08, .012, .004], [-.245 - i * .08, -.0, .004], [-.2 - i * .08, -.004, .004]], M.gun, { x: s * .0252, b: .0004 });
  for (const s of [-1, 1]) X(r, .012, [[-.68, .066, .004], [-1.02, .058, .006], [-1.06, .045, .006], [-1.02, .034, .006], [-.68, .024, .004]], M.pearl, { x: s * .0185, b: .003 }); L(r, [[-.68, .0095], [-1.08, .0095]], M.gun, 0, y, 0, 16); for (let i = 0; i < 5; i++) ring(r, .0118, .0026, M.glowC, 0, y, -.72 - i * .07, 20); L(r, [[-1.05, .017], [-1.1, .026], [-1.13, .026], [-1.14, .016]], M.pearl, 0, y, 0, 8); ring(r, .0205, .0024, M.glowC, 0, y, -1.137, 24);
  X(r, .042, [[.1, .06, .01], [.38, .07, .012], [.392, -.09, .014], [.33, -.09, .02], [.2, -.035, .03], [.1, -.02]], M.pearl, { rd: 1, b: .01, h: [[[.17, .034, .012], [.33, .04, .014], [.34, -.046, .02], [.22, .0, .02]]] }); X(r, .043, [[.36, .076, .001], [.14, .068, .001], [.14, .063, .001], [.36, .071, .001]], M.glowC, { b: .0005 }); grip(r, .08, -.024, M.gun, .03, .1, .28); guard(r, -.03, .056, -.062, -.024, .012, M.pearl); trig(r, .018, -.028, M.glowC);
  const mag = G(r, 0, -.03, -.08); X(mag, .032, [[.05, .02], [-.05, .02], [-.04, -.06, .012], [.036, -.06, .012]], M.pearl, { b: .005 }); X(mag, .033, slot(.026, -.03, -.044, -.01, .008), M.glowC, { b: .001 }); setMag(P, mag); const sc = scope(r, .125, -.06, .3, M.pearl, .034); for (const z of [-.12, .1]) ring(sc, .0185, .0022, M.glowC, 0, 0, z, 26); snBolt(r, P, .06, .05, M.glowC, .13, .012); return snMk(r, P, { muzzle: anchor(r, 0, y, -1.16), lh: anchor(r, 0, -.03, -.4), lhRest: new V3(0, -.03, -.4) });
}
// ---- shotguns ----
function sgShell(P) { const sh = new THREE.Group(); C(sh, .0105, .0105, .05, M.shellRed, 0, 0, -.01, 14); C(sh, .0112, .0112, .015, M.brass, 0, 0, .02, 14); sh.visible = false; P.shell = sh; return sh; }
const sgMk = (r, P, o) => { r.add(sgShell(P)); return mk(r, P, { sightY: .08, adsZ: .5, muzzle: anchor(r, 0, .052, -.78), eject: anchor(r, .04, .045, -.05), rh: anchor(r, 0, -.08, .08), lh: anchor(r, 0, -.03, -.36), lhRest: new V3(0, -.03, -.36), port: new V3(0, -.03, -.04), ...o }); };
const pumpOf = (r, P, z) => { const g = G(r, 0, 0, z); P.pump = g; P.pumpRest = z; return g; };
function buildSPAS() { // heat shield, folding metal stock with a hook
  const r = new THREE.Group(), P = {}; X(r, .046, [[.13, .06, .02], [-.16, .078, .004], [-.17, -.02, .004], [.06, -.03], [.13, -.01, .02]], M.gun, { b: .005 }); B(r, .003, .026, .08, M.dark, .0232, .05, -.05); pin(r, .04, -.004, .047); pin(r, -.01, -.008, .047); L(r, [[-.17, .022], [-.56, .022], [-.565, .018]], M.gun, 0, .055, 0, 24); for (let i = 0; i < 11; i++) for (const a of [.5, Math.PI - .5, 1.2, Math.PI - 1.2]) { const q = B(r, .001, .0085, .018, M.dark, Math.cos(a) * .0219, .055 + Math.sin(a) * .0219, -.2 - i * .032); q.rotation.z = a; }
  barrel(r, -.735, -.5, .055, .013); L(r, [[-.7, .016], [-.735, .0165], [-.737, .011]], M.gun, 0, .055, 0, 18); bore(r, -.7374, .055, .0098); L(r, [[-.16, .0148], [-.63, .0148], [-.632, .0165], [-.655, .0165], [-.66, .01]], M.gun, 0, .006, 0, 20); X(r, .013, [[-.6, .0], [-.625, .0], [-.63, .056], [-.6, .056]], M.gun);
  const p = pumpOf(r, P, -.34); F(p, .2, [[-.024, .02, .006], [-.03, -.002, .01], [-.022, -.024, .008], [.022, -.024, .008], [.03, -.002, .01], [.024, .02, .006]], M.poly, { b: .004 }); for (let i = 0; i < 14; i++) B(p, .058, .003, .006, M.rub, 0, -.0265 + .002, -.085 + i * .013); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) B(p, .002, .003, .18, M.rub, s * (.0275 + (i < 2 ? .001 : 0)), .012 - i * .008, 0);
  for (const s of [-1, 1]) T(r, [[s * .02, .062, .11], [s * .02, .068, .2], [s * .02, .066, .33]], .004, M.gun, 10, 8); X(r, .044, [[.32, .078, .006], [.335, .074, .006], [.345, -.05, .008], [.33, -.054, .006]], M.gun, { b: .003 }); T(r, [[0, -.045, .335], [0, -.085, .32], [0, -.09, .28], [0, -.07, .262]], .0045, M.gun, 14, 8); grip(r, .075, -.018); guard(r, -.03, .054, -.062, -.026, .013); trig(r, .012, -.03); sphere(r, .0035, M.glowO, 0, .0905, -.71); X(r, .006, [[-.69, .07], [-.72, .07], [-.715, .089], [-.7, .089]], M.gun); notch(r, .08, .091, .02, .02); return sgMk(r, P, { sightY: .0915, muzzle: anchor(r, 0, .055, -.75), lh: anchor(r, 0, -.035, -.34), lhRest: new V3(0, -.035, -.34) });
}
function buildKSG() { // bullpup pump, twin tubes
  const r = new THREE.Group(), P = {}; X(r, .052, [[.32, .07, .014], [.33, -.075, .02], [.24, -.075, .02], [.2, -.046, .02], [.06, -.04, .01], [-.2, -.034, .01], [-.21, .062, .008], [-.05, .074, .01]], M.poly, { b: .007 }); rail(r, -.7, .24, .088); X(r, .018, [[-.2, .072], [-.7, .072], [-.7, .06], [-.2, .06]], M.gun); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) X(r, .001, [[.27 - i * .034, .05, .003], [.25 - i * .034, .05, .003], [.24 - i * .034, -.02, .003], [.26 - i * .034, -.02, .003]], M.dark, { x: s * .0262, b: .0002 });
  barrel(r, -.71, -.2, .042, .013); bore(r, -.7104, .042, .0098); for (const s of [-1, 1]) L(r, [[-.2, .0135], [-.64, .0135], [-.645, .0155], [-.665, .0155], [-.67, .009]], M.gun, s * .0145, .008, 0, 18); X(r, .04, [[-.6, -.004], [-.63, -.004], [-.63, .056], [-.6, .056]], M.gun, { b: .004 });
  const p = pumpOf(r, P, -.4); F(p, .19, [[-.031, .03, .006], [-.0345, .008, .012], [-.03, -.014, .012], [.03, -.014, .012], [.0345, .008, .012], [.031, .03, .006]], M.poly, { b: .004 }); X(p, .028, [[-.02, -.012], [-.066, -.012], [-.066, -.09, .012], [-.03, -.09, .012]], M.poly, { rd: 1, b: .009 }); for (let i = 0; i < 6; i++) B(p, .0705, .024, .003, M.rub, 0, .008, -.02 + i * .016);
  X(r, .054, [[.324, .072, .006], [.344, .066, .008], [.352, -.07, .012], [.33, -.078, .006]], M.rub, { b: .006 }); grip(r, .065, -.044); guard(r, -.044, .044, -.08, -.04, .014); trig(r, .0, -.044); post(r, -.62, .114, .022, M.glowG); notch(r, .18, .115, .022, .024); return sgMk(r, P, { sightY: .115, muzzle: anchor(r, 0, .042, -.72), eject: anchor(r, .04, -.04, .22), rh: anchor(r, 0, -.09, .08), lh: anchor(r, 0, -.05, -.445), lhRest: new V3(0, -.05, -.445), port: new V3(0, -.08, .22) });
}
function buildTrench() { // exposed hammer, vented heat shield, bayonet
  const r = new THREE.Group(), P = {}; X(r, .038, [[.1, .03, .02], [.07, .06, .01], [-.15, .07, .008], [-.16, -.016, .004], [.08, -.022, .01]], M.gun, { b: .005 }); X(r, .008, [[.1, .042], [.085, .042], [.09, .066, .003], [.108, .074, .003], [.108, .066, .003]], M.steel); B(r, .003, .022, .07, M.dark, .0192, .046, -.05); barrel(r, -.72, -.15, .05, .0118); bore(r, -.7204, .05, .0092); L(r, [[-.16, .0125], [-.5, .0125], [-.505, .008]], M.gun, 0, .008, 0, 18);
  X(r, .036, [[-.37, .062], [-.62, .062], [-.62, .08, .008], [-.37, .08, .008]], M.gun, { rd: 1, b: .008 }); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) { const o = new THREE.Mesh(new THREE.CircleGeometry(.0042, 8), M.dark); o.position.set(s * (.009 + k * .0095), .0803 - k * .004, -.39 - i * .026); o.rotation.x = -Math.PI / 2; o.rotation.y = s * k * .5; r.add(o); } F(r, .016, rect(.042, .066, .012, .046), M.gun, { z: -.5 }); F(r, .02, rect(.036, .06, .01, .044), M.gun, { z: -.63 });
  X(r, .006, [[-.6, .012], [-.66, .014], [-.99, .012, .01], [-1.02, .004], [-.98, -.004, .01], [-.66, -.006], [-.6, -.006]], M.blade, { b: .0022 }); X(r, .024, [[-.52, .016, .006], [-.63, .016, .004], [-.63, -.01, .004], [-.52, -.01, .006]], M.wood, { rd: 1, b: .006 }); X(r, .01, [[-.63, .024], [-.64, .024], [-.64, -.02], [-.63, -.02]], M.steel);
  const p = pumpOf(r, P, -.3); L(p, [[.075, .02], [.07, .0235], [-.07, .0235], [-.075, .02], [-.075, .012]], M.wood, 0, .008, 0, 20); for (let i = 0; i < 11; i++) ring(p, .0236, .0011, M.dark, 0, .008, -.055 + i * .011, 24); X(r, .036, [[.08, .03], [.12, .024, .03], [.4, -.012, .008], [.408, -.13, .008], [.24, -.072, .05], [.14, -.07, .03], [.1, -.07, .02], [.06, -.018]], M.wood, { rd: 1, b: .011 }); X(r, .037, [[.4, -.01, .004], [.412, -.014, .004], [.42, -.132, .004], [.404, -.134, .004]], M.gun); guard(r, -.03, .056, -.058, -.018, .012); trig(r, .014, -.022); sphere(r, .0035, M.brass, 0, .087, -.66); X(r, .005, [[-.65, .06], [-.67, .06], [-.665, .085]], M.gun); swivel(r, .34, -.106); return sgMk(r, P, { sightY: .0885, muzzle: anchor(r, 0, .05, -.74), rh: anchor(r, 0, -.055, .11), lh: anchor(r, 0, -.03, -.3), lhRest: new V3(0, -.03, -.3) });
}
// ---- pistols ----
const pMk = (r, P, o) => mk(r, P, { sightY: .056, adsZ: .38, muzzle: anchor(r, 0, .034, -.19), eject: anchor(r, .02, .045, -.04), rh: anchor(r, 0, -.06, .03), lh: anchor(r, -.012, -.08, .035), lhRest: new V3(-.012, -.08, .035), magBottom: new V3(0, -.12, .04), ch: new V3(-.03, .035, .02), ...o });
function buildDeagle() { // big-bore, triangular barrel
  const r = new THREE.Group(), P = {}; const sl = G(r, 0, .035, -.02); X(sl, .032, [[.075, -.02], [.075, .018, .005], [.06, .024], [-.06, .024], [-.06, -.006], [-.12, -.006], [-.12, -.02]], M.steel, { b: .0045 }); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) X(sl, .001, [[.066 - i * .006, -.012], [.0635 - i * .006, -.012], [.0605 - i * .006, .016], [.063 - i * .006, .016]], M.dark, { x: s * .0162, b: .0001 }); B(sl, .001, .014, .05, M.dark, .0163, .012, -.03); P.slide = sl; P.slideRest = sl.position.z;
  F(r, .2, [[-.0155, .03], [.0155, .03], [.0155, .044, .002], [.008, .064, .002], [-.008, .064, .002], [-.0155, .044, .002]], M.steel, { z: -.118, b: .002 }); rail(r, -.2, -.09, .0725, .015, M.steel); bore(r, -.2184, .046, .0072); post(r, -.2, .083, .012, null, false); notch(sl, .062, .048, .02, .022); pFrame(r, M.steel, { w: .03, trig: M.gunL }); X(r, .006, [[.062, .016], [.05, .016], [.054, .04, .003], [.068, .044, .003]], M.gun); const mag = pMag(r, M.gun, M.gun); setMag(P, mag); return pMk(r, P, { sightY: .083, adsZ: .4, muzzle: anchor(r, 0, .046, -.225) });
}
function build1911() { // blued steel, checkered walnut
  const r = new THREE.Group(), P = {}; const sl = slide(r, -.056, .206, .0245, .034, M.steel, {}); pSights(sl, .103, .034, .056, M.glowO); P.slide = sl; P.slideRest = sl.position.z; pFrame(r, M.steel, { w: .023, panel: M.wood }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { B(r, .0008, .0008, .024, M.dark, s * .0137, -.045 - i * .01, .032 + i * .002, .5); B(r, .0008, .0008, .024, M.dark, s * .0137, -.045 - i * .01, .032 + i * .002, -.7); } for (const y of [-.04, -.1]) for (const s of [-1, 1]) D(r, .0032, .0032, .0012, M.brass, s * .0137, y, .025 + (y < -.08 ? .016 : 0), 10).rotation.z = Math.PI / 2;
  X(r, .006, [[.056, .012], [.044, .012], [.05, .036, .003], [.066, .044, .003], [.07, .038, .003], [.058, .028, .003]], M.gun); X(r, .008, [[.05, .004], [.05, -.004], [.078, .008, .005], [.074, .016, .004]], M.steel, { b: .002 }); setMag(P, pMag(r, M.gunL, M.steel)); return pMk(r, P);
}
function buildLuger() { // toggle-lock classic with a slender barrel
  const r = new THREE.Group(), P = {}; const sl = G(r, 0, .03, -.02); X(sl, .022, [[.07, -.012], [.076, .004, .006], [.05, .014, .006], [-.06, .014, .004], [-.07, -.012]], M.gun, { b: .003 }); for (const s of [-1, 1]) { D(sl, .0115, .0115, .008, M.gun, s * .0155, .012, .012, 20).rotation.z = Math.PI / 2; for (let i = 0; i < 3; i++) ring(sl, .0035 + i * .003, .0006, M.gunL, s * .0197, .012, .012, 16).rotation.y = Math.PI / 2; } X(sl, .014, [[.055, .012], [.05, .024, .006], [-.02, .022, .008], [-.05, .012]], M.gun, { b: .002 }); P.slide = sl; P.slideRest = sl.position.z;
  L(r, [[-.075, .0125], [-.095, .0125], [-.11, .0085], [-.215, .0062], [-.218, .0085], [-.232, .0085], [-.234, .0045]], M.gun, 0, .032, 0, 18); X(r, .004, [[-.216, .038], [-.232, .038], [-.226, .056, .001], [-.221, .056, .001]], M.gun, { b: .0006 }); notch(sl, .062, .0265, .014, .012);
  X(r, .023, [[.054, .018, .004], [.058, .0, .008], [.052, -.02, .01], [.09, -.112, .008], [.052, -.12, .006], [.012, -.04, .02], [-.0, -.014, .006], [-.1, -.01, .004], [-.1, .018]], M.gun, { b: .004 }); X(r, .0285, [[.052, -.024, .006], [.082, -.106, .006], [.054, -.112, .006], [.02, -.036, .01], [.026, -.018, .008]], M.wood, { rd: 1, b: .006 }); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { B(r, .0008, .0007, .026, M.dark, s * .0144, -.034 - i * .0095, .042 + i * .0036, .5); B(r, .0008, .0007, .026, M.dark, s * .0144, -.034 - i * .0095, .042 + i * .0036, -.75); }
  guard(r, -.058, .014, -.046, -.01, .009); trig(r, -.02, -.014); { const mag = G(r, 0, -.06, .035), g = G(mag); g.rotation.x = -.38; X(g, .017, slot(.015, -.015, -.06, .03, .002), M.gunL); L(g, [[.017, .009], [-.017, .009]], M.wood, 0, -.064, 0, 14); setMag(P, mag); } return pMk(r, P, { muzzle: anchor(r, 0, .032, -.24), rh: anchor(r, 0, -.055, .042) });
}
function buildG18() { // machine pistol: ported slide, long magazine
  const r = new THREE.Group(), P = {}; const sl = slide(r, -.05, .196, .0272, .037, M.gun, { front: 1, b: .003 }); for (let i = 0; i < 4; i++) X(sl, .016, slot(-.052 - i * .011, -.058 - i * .011, .0165, .0192, .001), M.dark, { b: .0002 }); pSights(sl, .098, .037, .057, M.glowG); B(sl, .006, .006, .004, M.steel, -.014, .004, .078); P.slide = sl; P.slideRest = sl.position.z; pFrame(r, M.poly, { w: .0275 }); L(r, [[-.146, .0085], [-.168, .011], [-.2, .011], [-.201, .005]], M.gunL, 0, .034, 0, 14);
  const mag = G(r, 0, -.06, .025), g = G(mag); g.rotation.x = -.2; X(g, .019, slot(.018, -.016, -.125, .035, .002), M.poly); X(g, .0285, slot(.023, -.022, -.137, -.125, .003), M.poly); for (let i = 0; i < 4; i++) B(g, .0195, .0016, .028, M.dark, 0, -.068 - i * .013, .001); setMag(P, mag); return pMk(r, P, { sightY: .057, muzzle: anchor(r, 0, .034, -.21) });
}
// ---- submachine guns ----
const smgMk = (r, P, o) => mk(r, P, { sightY: .095, adsZ: .38, muzzle: anchor(r, 0, .03, -.41), eject: anchor(r, .03, .04, -.04), rh: anchor(r, 0, -.06, .07), lh: anchor(r, 0, -.01, -.26), lhRest: new V3(0, -.01, -.26), magBottom: new V3(0, -.18, -.14), ch: new V3(-.03, .075, -.2), ...o });
function buildMP5() { // the stubby one: no stock, vertical foregrip, barely longer than a pistol
  const r = new THREE.Group(), P = {}, y = .03; X(r, .034, [[.1, .054, .008], [-.18, .056, .004], [-.18, .0], [-.06, -.01], [.1, .0]], M.gun, { rd: 1, b: .008 }); L(r, [[-.17, .0105], [-.24, .0105], [-.245, .007]], M.gun, 0, .066, 0, 16); for (const s of [-1, 1]) X(r, .0012, slot(.06, -.16, .03, .036, .002), M.gunL, { x: s * .0172, b: .0004 }); B(r, .003, .016, .05, M.dark, .0172, .042, -.04);
  X(r, .044, [[-.17, .048, .01], [-.235, .044, .012], [-.24, .012, .01], [-.17, -.008, .01]], M.poly, { rd: 1, b: .011 }); X(r, .026, [[-.18, .0], [-.224, .006], [-.232, -.066, .012], [-.196, -.07, .012]], M.poly, { rd: 1, b: .009 }); X(r, .02, [[-.232, .01], [-.24, .012], [-.252, -.018, .004], [-.24, -.016, .004]], M.poly, { b: .003 }); barrel(r, -.268, -.235, y, .0085); bore(r, -.2684, y, .005);
  F(r, .01, rect(.032, .036, .015, .095), M.gun, { z: -.225, h: [rect(.026, .03, .012, .095).reverse()] }); X(r, .003, [[-.223, .066], [-.227, .066], [-.226, .095], [-.224, .095]], M.gun, { b: .0005 }); X(r, .014, [[-.21, .05], [-.238, .05], [-.234, .08], [-.215, .08]], M.gun); L(r, [[.012, .0125], [-.012, .0125]], M.gun, 0, 0, 0, 18).position.set(0, .088, .065); ghost(r, .062, .095); X(r, .016, [[.085, .054], [.045, .054], [.05, .076], [.08, .076]], M.gun);
  X(r, .036, [[.1, .012], [.1, -.014, .008], [.08, -.024, .006], [-.03, -.022], [-.045, .002]], M.poly, { b: .004 }); grip(r, .058, -.018, M.poly, .03, .098, .26); guard(r, -.035, .034, -.052, -.02, .011, M.poly); trig(r, .002, -.024); X(r, .003, [[.058, -.002, .003], [.046, -.006, .003], [.03, .003, .002], [.034, .008, .002]], M.red, { x: -.019, b: .0008 }); X(r, .03, [[-.065, .0], [-.13, .004], [-.126, -.03, .003], [-.072, -.032, .003]], M.gun); X(r, .036, [[.1, .052, .004], [.112, .046, .006], [.112, .004, .006], [.1, -.002, .004]], M.poly, { b: .004 }); swivel(r, .105, .0);
  const mag = G(r, 0, -.022, -.098); boxMag(mag, .021, .1, .038, M.gun, { curve: .24, lean: .14, ribs: 2, rib: M.gunL, base: M.gun }); setMag(P, mag); P.ch = X(r, .008, [[.007, -.006, .004], [-.007, -.006, .004], [-.005, .014, .003], [.005, .014, .003]], M.gunL, { x: -.016, y: .07, z: -.19, rz: .9, b: .0015 }); P.chRest = P.ch.position.z; return smgMk(r, P, { muzzle: anchor(r, 0, y, -.29), lh: anchor(r, 0, -.03, -.21), lhRest: new V3(0, -.03, -.21), ch: new V3(-.03, .075, -.19) });
}
function buildMAC10() { // tiny box receiver, short suppressor
  const r = new THREE.Group(), P = {}, y = .025; X(r, .046, [[.07, .056, .004], [-.135, .056, .004], [-.14, -.008, .004], [.07, -.012, .006]], M.gun, { b: .003 }); B(r, .003, .02, .05, M.dark, .0232, .034, -.05); X(r, .048, slot(.068, -.136, .02, .023, .001), M.gunL, { b: .0004 }); L(r, [[-.14, .012], [-.158, .012]], M.gunL, 0, y, 0, 14); suppressor(r, -.275, y, .12, .02, M.poly); X(r, .032, [[.034, -.01], [.036, -.06], [.032, -.115, .004], [-.022, -.115, .004], [-.02, -.01]], M.gun, { b: .004 }); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) B(r, .001, .0018, .04, M.dark, s * .0162, -.035 - i * .01, .007);
  guard(r, -.075, -.018, -.05, -.01, .01); trig(r, -.042, -.014); const mag = G(r, 0, -.1, .008); X(mag, .0215, slot(.0145, -.0145, -.09, .02, .002), M.gunL); B(mag, .026, .01, .036, M.gun, 0, -.092, 0); setMag(P, mag); B(r, .034, .018, .008, M.gunL, 0, .018, .073); T(r, [[0, -.008, -.125], [0, -.04, -.13], [0, -.065, -.1], [0, -.05, -.085]], .004, M.leather, 14, 6); post(r, -.12, .0835, .028, null, false); notch(r, .05, .0835, .024, .028); P.ch = L(r, [[.008, .008], [-.008, .008]], M.gunL, 0, .062, -.07, 14); P.chRest = P.ch.position.z;
  return smgMk(r, P, { sightY: .083, muzzle: anchor(r, 0, y, -.285), rh: anchor(r, 0, -.06, .025), lh: anchor(r, 0, -.03, -.115), lhRest: new V3(0, -.03, -.115), magBottom: new V3(0, -.18, .02), ch: new V3(-.02, .08, -.07) });
}
function buildScorpion() { // pocket machine pistol: slim barrel, wood grip, short curved magazine
  const r = new THREE.Group(), P = {}, y = .034; X(r, .034, [[.07, .058, .006], [-.13, .058, .004], [-.135, .05], [-.135, .006, .004], [-.05, -.012, .006], [.07, -.01, .006]], M.gun, { b: .004 }); B(r, .003, .016, .045, M.dark, .0172, .04, -.055); for (const s of [-1, 1]) X(r, .001, slot(.055, -.02, .012, .02, .003), M.gunL, { x: s * .0172, b: .0004 }); barrel(r, -.215, -.135, y, .0072); bore(r, -.2154, y, .0042); L(r, [[-.135, .0125], [-.15, .0125], [-.155, .009]], M.gun, 0, y, 0, 16); X(r, .006, [[-.195, .038], [-.212, .038], [-.208, .078, .002], [-.2, .078, .002]], M.gun);
  { const g = G(r, 0, -.012, .045); g.rotation.x = -.2; X(g, .031, [[-.02, .008], [.022, .008], [.026, -.05, .02], [.022, -.1, .01], [-.018, -.1, .01], [-.016, -.05, .02]], M.wood, { rd: 1, b: .009 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) B(g, .001, .0012, .03, M.dark, s * .0156, -.026 - i * .011, .003); } guard(r, -.04, .024, -.05, -.01, .011); trig(r, -.012, -.014); const mag = G(r, 0, -.006, -.078); boxMag(mag, .02, .1, .034, M.gun, { curve: .3, lean: .08, ribs: 2, rib: M.gunL, base: M.gun }); setMag(P, mag); X(r, .026, [[-.055, .0], [-.105, .002], [-.102, -.022, .003], [-.06, -.024, .003]], M.gun);
  // wire stock folded flat over the top
  for (const s of [-1, 1]) T(r, [[s * .0195, .03, .06], [s * .0195, .064, .05], [s * .0195, .066, -.02], [s * .0195, .064, -.12]], .0028, M.gunL, 14, 7); T(r, [[-.0195, .064, -.12], [-.012, .05, -.146], [.012, .05, -.146], [.0195, .064, -.12]], .0028, M.gunL, 12, 7); notch(r, .05, .0785, .014, .02); P.ch = L(r, [[.006, .006], [-.006, .006]], M.gunL, -.021, .044, -.09, 12); P.chRest = P.ch.position.z;
  return smgMk(r, P, { sightY: .078, muzzle: anchor(r, 0, y, -.225), rh: anchor(r, 0, -.06, .055), lh: anchor(r, -.012, -.08, .055), lhRest: new V3(-.012, -.08, .055), magBottom: new V3(0, -.14, -.09), ch: new V3(-.035, .045, -.09) });
}
function buildTec9() { // pistol frame behind a long ventilated barrel shroud
  const r = new THREE.Group(), P = {}, y = .034; L(r, [[.095, .001], [.094, .02], [.085, .0215], [-.1, .0215]], M.gun, 0, y, 0, 24); X(r, .034, [[.075, .02], [-.13, .02], [-.13, -.012, .004], [.075, -.014, .006]], M.poly, { b: .004 }); L(r, [[-.1, .019], [-.225, .019], [-.232, .0155], [-.232, .009]], M.gun, 0, y, 0, 22); for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + .52, o = new THREE.Mesh(new THREE.CircleGeometry(.0045, 10), M.dark); o.position.set(Math.cos(a) * .0192, y + Math.sin(a) * .0192, -.118 - i * .0185); o.quaternion.setFromUnitVectors(new V3(0, 0, 1), new V3(Math.cos(a), Math.sin(a), 0)); r.add(o); }
  barrel(r, -.262, -.22, y, .0078); bore(r, -.2624, y, .0044); B(r, .003, .014, .045, M.dark, .0205, .042, -.05); X(r, .03, [[.034, -.01], [.05, -.1, .008], [.012, -.106, .008], [-.004, -.03, .01], [-.006, -.01]], M.poly, { rd: 1, b: .007 }); for (let i = 0; i < 6; i++) B(r, .0305, .0018, .03, M.rub, 0, -.036 - i * .01, .022 + i * .002, -.12); guard(r, -.05, .002, -.05, -.012, .011, M.poly); trig(r, -.022, -.016);
  X(r, .026, [[-.06, -.01], [-.112, -.01], [-.112, -.036, .003], [-.06, -.036, .003]], M.poly); const mag = G(r, 0, -.03, -.086); boxMag(mag, .021, .11, .036, M.gun, { ribs: 3, rib: M.gunL, base: M.gun }); setMag(P, mag); post(r, -.215, .0715, .018, null, false); notch(r, .07, .0715, .016, .016); P.ch = L(r, [[.006, .006], [-.006, .006]], M.gunL, -.026, .042, -.06, 12); P.chRest = P.ch.position.z; T(r, [[0, .02, .094], [0, .004, .112], [0, -.018, .106], [0, -.024, .09]], .0028, M.gunL, 14, 7);
  return smgMk(r, P, { sightY: .071, muzzle: anchor(r, 0, y, -.27), rh: anchor(r, 0, -.055, .02), lh: anchor(r, -.012, -.075, .022), lhRest: new V3(-.012, -.075, .022), magBottom: new V3(0, -.18, -.086), ch: new V3(-.04, .045, -.06) });
}
// ---- revolvers ----
const rvMk = (r, P, o) => mk(r, P, { sightY: .07, adsZ: .38, muzzle: anchor(r, 0, .037, -.3), eject: anchor(r, 0, .022, 0), rh: anchor(r, 0, -.045, .065), lh: anchor(r, -.012, -.065, .07), lhRest: new V3(-.012, -.065, .07), ...o });
function buildSAA() { // single action: slim barrel, ivory grips
  const r = new THREE.Group(), P = {}; revFrame(r, M.steel, .021); L(r, [[-.042, .0115], [-.28, .009], [-.283, .008], [-.283, .0052]], M.steel, 0, .037, 0, 18); bore(r, -.2834, .037, .005); L(r, [[-.04, .0062], [-.18, .0062], [-.182, .004]], M.steel, .008, .016, 0, 12); X(r, .003, [[-.262, .045], [-.28, .045], [-.276, .066, .004], [-.268, .066, .004]], M.steel, { b: .0005 }); notch(r, .03, .0665, .014, .009); revCyl(r, P, .0235, .056, M.steel); revHam(r, P, M.steel);
  X(r, .029, [[.038, -.01], [.064, .002, .008], [.076, -.03, .03], [.092, -.07, .03], [.122, -.094, .012], [.1, -.118, .016], [.072, -.108, .01], [.05, -.06, .03], [.032, -.03, .01]], M.ivory, { rd: 1, b: .009 }); X(r, .012, [[.034, -.02], [.05, -.06, .03], [.074, -.11, .01], [.102, -.122, .01], [.106, -.117, .01], [.076, -.104, .01], [.054, -.058, .03], [.04, -.02]], M.steel, { b: .001 }); for (const s of [-1, 1]) D(r, .0065, .0065, .0012, M.goldF, s * .0148, -.04, .064, 5).rotation.z = Math.PI / 2; return rvMk(r, P, { sightY: .066 });
}
function buildAnaconda() { // polished magnum, ported underlug
  const r = new THREE.Group(), P = {}; revFrame(r, M.steel, .024); X(r, .021, [[-.042, .054, .002], [-.29, .054, .002], [-.29, .012, .012], [-.262, .002, .01], [-.042, -.002]], M.steel, { b: .005 }); bore(r, -.2904, .036, .0062); X(r, .012, [[-.042, .0635], [-.29, .0635], [-.29, .052], [-.042, .052]], M.steel, { b: .0012, h: [0, 1, 2, 3, 4].map(i => slot(-.075 - i * .042, -.1 - i * .042, .0545, .0595, .002)) }); for (const s of [-1, 1]) X(r, .001, slot(-.07, -.25, .012, .022, .005), M.dark, { x: s * .0106, b: .0002 });
  X(r, .004, [[-.25, .062], [-.288, .062], [-.284, .077, .001], [-.276, .079, .001]], M.gun, { b: .0006 }); B(r, .0042, .006, .002, M.glowR, 0, .074, -.275); notch(r, .034, .0785, .018, .02); revCyl(r, P, .0255, .058, M.steel); revHam(r, P, M.steel); revGrip(r, M.rub, .033); for (let i = 0; i < 3; i++) B(r, .034, .004, .012, M.poly, 0, -.05 - i * .02, .05 + i * .008, -.4); return rvMk(r, P, { sightY: .078 });
}
function buildSnub() { // two-inch pocket revolver
  const r = new THREE.Group(), P = {}; revFrame(r, M.gun, .022); L(r, [[-.042, .0125], [-.125, .0115], [-.128, .007]], M.gun, 0, .037, 0, 18); X(r, .018, [[-.042, .03], [-.122, .03], [-.12, .012, .006], [-.1, .004, .006], [-.042, .0]], M.gun, { b: .004 }); bore(r, -.1284, .037, .0056); X(r, .0045, [[-.085, .046], [-.126, .046], [-.12, .064, .006], [-.1, .058, .01]], M.gun, { b: .0008 }); B(r, .005, .006, .002, M.glowO, 0, .06, -.1185); notch(r, .03, .0665, .014, .01); revCyl(r, P, .024, .052, M.steel); revHam(r, P, M.gunL); revGrip(r, M.wood, .031); for (const s of [-1, 1]) D(r, .0048, .0048, .0014, M.brass, s * .0158, -.036, .058, 14).rotation.z = Math.PI / 2; return rvMk(r, P, { sightY: .066, muzzle: anchor(r, 0, .037, -.14) });
}
// ---- double barrels ----
function buildOverUnder() { // stacked barrels, engraved gold sideplates
  const r = new THREE.Group(), P = {}; X(r, .04, [[.055, .022, .02], [.025, .05, .012], [-.046, .052], [-.046, -.02, .004], [.03, -.024, .012]], M.steel, { b: .005 }); for (const s of [-1, 1]) { X(r, .0012, [[.035, .012, .014], [.012, .038, .01], [-.036, .04, .006], [-.036, -.01, .006], [.02, -.014, .01]], M.goldF, { x: s * .0204, b: .0005 }); for (let k = 0; k < 4; k++) { const q = ring(r, .003 + k * .0028, .0006, M.dark, s * .0212, .014, -.008, 16); q.rotation.y = Math.PI / 2; } }
  X(r, .036, [[.035, .026], [.062, .018, .02], [.082, -.03, .03], [.112, -.106, .014], [.076, -.122, .014], [.054, -.07, .03], [.03, -.03, .012], [.02, -.02]], M.wood, { rd: 1, b: .0115 }); guard(r, -.03, .036, -.052, -.02, .011, M.goldF); trig(r, .006, -.024, M.goldF); X(r, .005, slot(.045, .016, .05, .056, .002), M.goldF);
  const brl = G(r, 0, .02, -.045); for (const y of [.02, -.008]) { L(brl, [[0, .0142], [-.05, .0136], [-.25, .0126], [-.252, .0095]], M.gun, 0, y, 0, 20); const o = new THREE.Mesh(new THREE.CircleGeometry(.0096, 18), M.dark); o.position.set(0, y, -.2518); o.rotation.y = Math.PI; brl.add(o); } X(brl, .009, [[0, .038], [-.25, .038], [-.25, .032], [0, .032]], M.gun, { b: .001 }); X(brl, .036, [[-.012, .012, .004], [-.16, .008, .01], [-.166, -.012, .012], [-.1, -.034, .02], [-.012, -.034, .008]], M.wood, { rd: 1, b: .01 }); sphere(brl, .0032, M.goldF, 0, .041, -.24); X(brl, .0085, slot(-.0, -.012, -.03, .034, .002), M.gunL); P.brl = brl;
  const sh = G(r); for (const y of [-.014, .014]) { C(sh, .012, .012, .05, M.shellRed, 0, y, 0, 14); C(sh, .0125, .0125, .012, M.brass, 0, y, .025, 14); } sh.visible = false; P.shells = sh; return mk(r, P, { sightY: .066, adsZ: .4, muzzle: anchor(r, 0, .03, -.3), eject: anchor(r, 0, .03, -.05), rh: anchor(r, 0, -.055, .06), lh: anchor(r, 0, -.022, -.12), lhRest: new V3(0, -.022, -.12) });
}
// ---- blades and clubs ----
function buildKarambit() { // hooked claw with a finger ring
  const r = new THREE.Group(), P = {}; X(r, .018, [[.05, .02, .01], [.0, .014, .03], [-.05, .012, .01], [-.055, -.014, .008], [-.03, -.012, .01], [-.012, -.018, .01], [.008, -.012, .01], [.03, -.014, .01], [.052, -.004, .008]], M.poly, { rd: 1, b: .006 }); { const q = ring(r, .0145, .0038, M.blade, 0, .012, .066, 26); q.rotation.y = Math.PI / 2; } rivets(r, [[-.03, .0], [.0, .0], [.03, .004]], .0192, .0032, M.steel);
  X(r, .0048, [[-.05, .013], [-.1, .013, .03], [-.16, -.012, .04], [-.188, -.07], [-.15, -.042, .04], [-.1, -.02, .03], [-.05, -.014]], M.blade, { b: .0015, h: [slot(-.075, -.088, -.003, .004, .003)], cs: 8 }); X(r, .0026, [[-.056, -.014], [-.1, -.02, .03], [-.15, -.042, .04], [-.189, -.072], [-.152, -.046, .04], [-.1, -.0245, .03], [-.056, -.018]], M.steel, { b: .0008, cs: 8 }); return oneH(r, P);
}
function buildBayonet() { // long bayonet, wood scales
  const r = new THREE.Group(), P = {}; X(r, .021, [[.062, .015, .004], [-.05, .013, .003], [-.05, -.013, .003], [.0, -.0145, .03], [.05, -.014, .006], [.066, -.02, .006]], M.wood, { rd: 1, b: .007 }); X(r, .008, [[.062, .0155], [-.05, .0135], [-.05, -.0135], [.064, -.02]], M.steel, { b: .001 }); rivets(r, [[-.028, 0], [.034, 0]], .0218, .0038, M.brass); X(r, .013, [[-.049, .034, .006], [-.057, .036, .006], [-.058, -.032, .004], [-.05, -.028, .004]], M.gun, { h: [slot(-.0505, -.0565, .02, .03, .002)] }); X(r, .02, [[.074, .013, .003], [.06, .015], [.062, -.02], [.078, -.016, .003]], M.steel); X(r, .006, [[-.055, .012], [-.24, .011, .02], [-.296, -.002], [-.25, -.011, .02], [-.055, -.013]], M.blade, { b: .0021 }); X(r, .0064, slot(-.07, -.225, -.0015, .0045, .003), M.gunL, { b: .0002 }); return oneH(r, P, -.3);
}
function buildButterfly() { // split handles, skeletonised
  const r = new THREE.Group(), P = {}; for (const s of [-1, 1]) { const g = G(r, 0, s * .0085, .0); g.rotation.x = s * .02; X(g, .012, [[.07, .0065, .004], [-.05, .0068, .003], [-.05, -.0068, .003], [.07, -.0065, .004]], M.blade, { b: .0018, h: [0, 1, 2, 3, 4].map(i => { const z = .054 - i * .022; return slot(z, z - .013, -.0032, .0032, .003); }) }); } X(r, .006, [[.074, .02, .003], [.07, .02, .003], [.066, -.014, .003], [.072, -.016, .003]], M.gunL); rivets(r, [[-.046, .0085], [-.046, -.0085], [.066, .0085], [.066, -.0085]], .0135, .003, M.goldF); X(r, .0044, [[-.05, .0125, .003], [-.15, .013, .04], [-.236, -.004], [-.16, -.0125, .03], [-.05, -.0125]], M.steel, { b: .0016 }); X(r, .0046, slot(-.07, -.16, .002, .007, .002), M.gun, { b: .0002 }); return oneH(r, P, -.24);
}
function buildAluBat() { const r = new THREE.Group(), P = {}; L(r, BATP, M.blade, 0, 0, 0, 30); for (let i = 0; i < 20; i++) ring(r, .0134, .0021, M.rub, 0, 0, .05 - i * .0082, 18).rotation.y = .14; L(r, [[-.37, .0275], [-.385, .0285], [-.39, .0288]], M.red, 0, 0, 0, 28); L(r, [[-.4, .0296], [-.5, .0332], [-.6, .034], [-.61, .0338]], M.gun, 0, 0, 0, 30); L(r, [[-.625, .0341], [-.635, .0341]], M.red, 0, 0, 0, 30); L(r, [[-.7, .0315], [-.728, .026], [-.731, .001]], M.rub, 0, 0, 0, 26); return buildBatEnd(r, P); }
const buildBatEnd = (r, P) => mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.7), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .03), lh: anchor(r, 0, 0, -.06), lhRest: new V3(0, 0, -.06) });
function buildNailBat() { const r = new THREE.Group(), P = {}; L(r, BATP, M.wood, 0, 0, 0, 26); for (let i = 0; i < 17; i++) { const q = ring(r, .0136, .0024, M.tape, 0, 0, .048 - i * .0066, 16); q.rotation.y = i % 2 ? .1 : -.06; } for (let i = 0; i < 26; i++) { const a = i * 2.4, z = -.42 - i * .0105, g = G(r, 0, 0, z); g.rotation.z = a; g.rotation.x = Math.sin(i * 3) * .15; D(g, .0016, .0016, .034, M.steel, 0, .044, 0, 6); if (i % 2) D(g, .0045, .0045, .002, M.gunL, 0, .061, 0, 8); else D(g, .0002, .0016, .012, M.steel, 0, .066, 0, 6); } { const pts = []; for (let i = 0; i <= 70; i++) { const a = i / 70 * TAU * 5; pts.push([Math.cos(a) * .0355, Math.sin(a) * .0355, -.5 - i / 70 * .15]); } T(r, pts, .0014, M.gunL, 150, 5); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU * 5, b = B(r, .002, .014, .002, M.gunL, Math.cos(a) * .0365, Math.sin(a) * .0365, -.5 - i / 20 * .15); b.rotation.set(.8, 0, a); } } return buildBatEnd(r, P); }
function buildCrowbar() { const r = new THREE.Group(), P = {}; T(r, [[0, .0, .08], [0, 0, -.2], [0, 0, -.62], [0, .008, -.68], [0, .045, -.72], [0, .09, -.7], [0, .115, -.655]], .0125, M.red, 60, 6); X(r, .028, [[-.66, .105, .003], [-.678, .115, .003], [-.625, .145, .002], [-.618, .14, .002]], M.steel, { b: .003 }); X(r, .026, [[.07, .012], [.07, -.012], [.13, -.024, .004], [.134, -.018, .004]], M.steel, { b: .003 }); for (let i = 0; i < 12; i++) ring(r, .0128, .0022, M.rub, 0, 0, .05 - i * .012, 6); return buildBatEnd(r, P); }
function buildWarHammer() { // flanged war hammer with a back spike
  const r = new THREE.Group(), P = {}; L(r, [[.09, .001], [.088, .02], [.07, .022], [.055, .0165], [-.58, .0155]], M.gun, 0, 0, 0, 14); for (let i = 0; i < 12; i++) ring(r, .0172, .0026, M.leather, 0, 0, .048 - i * .0105, 16); for (const z of [-.12, -.2, -.44]) L(r, [[z, .0165], [z - .01, .021], [z - .02, .0165]], M.goldF, 0, 0, 0, 14); const h = G(r, 0, 0, -.55);
  X(h, .062, [[.046, .034, .008], [-.046, .034, .008], [-.046, -.034, .008], [.046, -.034, .008]], M.steel, { b: .008 }); { const g = G(h, 0, -.034, 0); g.rotation.x = Math.PI / 2; L(g, [[0, .03], [-.05, .028], [-.06, .04], [-.1, .044], [-.11, .034], [-.11, .001]], M.steel, 0, 0, 0, 6); } X(h, .024, [[.034, .03], [-.034, .03], [-.03, .08, .02], [.004, .19], [.014, .1, .03]], M.steel, { b: .008 }); X(h, .016, [[-.046, .02], [-.046, -.02], [-.12, .0]], M.steel, { b: .006 }); for (const s of [-1, 1]) { X(h, .002, slot(.03, -.03, -.02, .02, .008), M.goldF, { x: s * .0312, b: .0008 }); ring(h, .012, .002, M.gun, s * .0325, 0, 0, 18).rotation.y = Math.PI / 2; } return mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.6), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .02), lh: anchor(r, 0, 0, -.12), lhRest: new V3(0, 0, -.12) });
}
function buildSabre() { // cavalry sabre with a brass knuckle bow
  const r = new THREE.Group(), P = {}; const g = L(r, [[.12, .014], [.1, .0125], [.03, .0135], [-.07, .0125]], M.leather, 0, 0, 0, 16); g.scale.set(.85, 1.1, 1); for (let i = 0; i < 12; i++) ring(r, .0136, .0007, M.goldF, 0, 0, .1 - i * .014, 16).rotation.x = .12; L(r, [[.15, .001], [.147, .01], [.13, .0165], [.115, .015]], M.goldF, 0, 0, 0, 16); T(r, [[0, .008, .14], [0, -.035, .125], [0, -.058, .06], [0, -.05, -.03], [0, -.026, -.078]], .0044, M.goldF, 26, 8); F(r, .005, [[-.03, .02, .02], [.03, .02, .02], [.032, -.03, .02], [-.032, -.03, .02]], M.goldF, { z: -.08, b: .0014 }); X(r, .009, [[-.074, .02], [-.084, .02], [-.09, .05, .006], [-.08, .05, .006]], M.goldF);
  const c = z => Math.pow((-z - .08) / .76, 2) * .075, sp = [], ed = []; for (let i = 0; i <= 14; i++) { const z = -.08 - i / 14 * .72; sp.push([z, .0125 + c(z)]); ed.push([z, -.0135 + c(z)]); } X(r, .006, [...sp, [-.856, .094], ...ed.slice().reverse()], M.blade, { b: .0021 }); X(r, .0064, [...sp.slice(0, 12).map(([z, y]) => [z, y - .003]), ...sp.slice(0, 12).reverse().map(([z, y]) => [z, y - .01])], M.gunL, { b: .0002 }); return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.8), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .0), lh: anchor(r, 0, 0, .1), lhRest: new V3(0, 0, .1) });
}

function buildAxe() { // fire axe: red-tipped head, ash handle
  const r = new THREE.Group(), P = {}; X(r, .026, [[.09, .02, .01], [.05, .012, .02], [-.3, .013, .1], [-.62, .015], [-.62, -.015], [-.3, -.013, .1], [.05, -.018, .02], [.1, -.026, .012]], M.wood, { rd: 1, b: .009 }); for (let i = 0; i < 11; i++) B(r, .0275, .032, .004, M.rub, 0, -.001, .05 - i * .0105); const h = G(r, 0, 0, -.56);
  X(h, .034, [[.036, .03, .01], [-.036, .03, .01], [-.034, -.04, .01], [.034, -.04, .01]], M.red, { b: .006 }); X(h, .02, [[.03, -.03], [.052, -.1, .03], [.066, -.15, .006], [0, -.158, .05], [-.066, -.15, .006], [-.052, -.1, .03], [-.03, -.03]], M.red, { b: .006 }); X(h, .008, [[.064, -.142, .004], [.07, -.166, .004], [0, -.178, .05], [-.07, -.166, .004], [-.064, -.142, .004], [0, -.152, .05]], M.blade, { b: .003 }); X(h, .018, [[.022, .028], [-.022, .028], [-.008, .13, .004], [.0, .135, .004]], M.red, { b: .005 }); X(h, .008, [[.004, .12], [-.012, .12], [-.004, .155]], M.blade, { b: .002 });
  return mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.6), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .02), lh: anchor(r, 0, 0, -.12), lhRest: new V3(0, 0, -.12) });
}
function buildRapier() { // swept-hilt rapier
  const r = new THREE.Group(), P = {}; const g = L(r, [[.1, .009], [.05, .0125], [0, .0115], [-.05, .0105]], M.leather, 0, 0, 0, 16); for (let i = 0; i < 15; i++) ring(r, .0124, .0008, M.goldF, 0, 0, .092 - i * .0092, 16).rotation.x = .1; L(r, [[.15, .001], [.146, .01], [.13, .0175], [.114, .012], [.1, .0105]], M.steel, 0, 0, 0, 18); L(r, [[-.05, .012], [-.058, .034], [-.075, .05], [-.079, .05], [-.066, .03], [-.062, .008]], M.steel, 0, 0, 0, 30); T(r, [[0, -.046, -.074], [0, -.066, -.02], [0, -.058, .06], [0, -.018, .118]], .0036, M.steel, 24, 8); T(r, [[-.075, .01, -.07], [-.04, 0, -.055], [.04, 0, -.055], [.075, -.01, -.07]], .0038, M.steel, 20, 8); for (const s of [-1, 1]) { sphere(r, .0072, M.goldF, s * .076, -s * .01, -.07); T(r, [[s * .046, .0, -.076], [s * .034, -.04, -.03], [0, -.063, .01]], .0028, M.steel, 14, 7); }
  X(r, .0072, [[-.06, .0095], [-.9, .0036], [-.955, 0], [-.9, -.0036], [-.06, -.0095]], M.blade, { b: .003 }); X(r, .0076, slot(-.08, -.4, -.0018, .0018, .001), M.gunL, { b: .0002 }); return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.85), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .02), lh: anchor(r, 0, 0, .12), lhRest: new V3(0, 0, .12) });
}

// ---------------- UTILITY ITEMS (hand-held and thrown share these) ----------------
const Ly = (p, pts, m, sg = 24) => { const g = G(p); g.rotation.x = Math.PI / 2; return L(g, pts.map(([y, q]) => [-y, q]), m, 0, 0, 0, sg); }; // lathe standing on y
const fuzeTop = (g, y, w = .026) => { Ly(g, [[y, .012], [y + .008, .014], [y + .02, .0125], [y + .026, .008]], M.gunL, 18); { const s = G(g); s.rotation.y = Math.PI / 2; X(s, .011, [[.004, y + .028, .003], [-.014, y + .03, .006], [-w - .008, y + .012, .012], [-w - .006, y - .055, .006], [-w - .003, y - .055], [-w - .004, y + .008, .01], [-.01, y + .024, .004], [.004, y + .023]], M.steel, { b: .0012 }); } const q = ring(g, .0115, .0014, M.steel, -.02, y + .012, 0, 18); q.rotation.set(.3, 1.2, 0); };
Object.assign(UTIL_ITEMS, {
  grenade(g) { Ly(g, [[-.046, .001], [-.045, .016], [-.036, .028], [-.012, .0345], [.012, .0335], [.03, .024], [.038, .013]], M.olive); for (let i = 0; i < 5; i++) { const y = -.03 + i * .0135; ring(g, [.0312, .0336, .0348, .0342, .0308][i] - .0002, .0011, M.gunE, 0, y, 0, 24).rotation.x = Math.PI / 2; } for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, p = []; for (let i = 0; i <= 8; i++) { const y = -.04 + i * .0088, q = .0352 * Math.sqrt(Math.max(.02, 1 - ((y + .003) / .049) ** 2)); p.push([Math.cos(a) * q, y, Math.sin(a) * q]); } T(g, p, .001, M.gunE, 12, 5); } Ly(g, [[.0, .0349], [.004, .0349]], M.yellow); fuzeTop(g, .038); g.position.set(0, .03, -.03); },
  flash(g) { Ly(g, [[-.055, .001], [-.055, .024], [-.05, .0265], [-.04, .0265]], M.gun); Ly(g, [[.032, .0265], [.044, .0265], [.048, .022], [.048, .001]], M.gun); Ly(g, [[-.042, .0165], [.034, .0165]], M.white); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; B(g, .0065, .078, .0075, M.gun, Math.cos(a) * .0225, -.004, Math.sin(a) * .0225, 0, -a, 0); } for (const y of [-.018, .01]) ring(g, .0235, .0022, M.gun, 0, y, 0, 24).rotation.x = Math.PI / 2; Ly(g, [[-.048, .0268], [-.044, .0268]], M.teal); fuzeTop(g, .046, .022); g.position.set(0, .03, -.03); },
  smoke(g) { Ly(g, [[-.06, .001], [-.06, .026], [-.057, .0282], [-.053, .0265], [.044, .0265], [.047, .0282], [.05, .026], [.052, .001]], M.olive); Ly(g, [[.012, .0268], [.03, .0268]], M.white); Ly(g, [[-.034, .0268], [-.03, .0268]], M.white); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; D(g, .003, .003, .002, M.dark, Math.cos(a) * .018, .0525, Math.sin(a) * .018, 10); } fuzeTop(g, .05, .024); g.position.set(0, .03, -.03); },
  medkit(g) { X(g, .148, [[.034, .05, .008], [-.034, .05, .008], [-.034, .004, .002], [.034, .004, .002]], M.white, { b: .006 }); X(g, .148, [[.034, .001, .002], [-.034, .001, .002], [-.034, -.048, .008], [.034, -.048, .008]], M.white, { b: .006 }); X(g, .144, slot(.031, -.031, -.002, .006, .001), M.rub); for (const s of [-1, 1]) { B(g, .05, .015, .002, M.red, 0, .001, s * .0352); B(g, .015, .05, .002, M.red, 0, .001, s * .0352); } for (const s of [-1, 1]) X(g, .016, [[.0385, .016, .002], [.034, .016], [.034, -.014], [.0385, -.014, .002]], M.gunL, { x: s * .05, b: .0015 }); T(g, [[-.036, .05, 0], [-.032, .072, 0], [0, .076, 0], [.032, .072, 0], [.036, .05, 0]], .0045, M.poly, 22, 8); g.position.set(-.02, .04, -.04); },
  c4(g) { for (let i = 0; i < 3; i++) X(g, .036, [[.042, .017, .005], [-.042, .017, .005], [-.042, -.017, .005], [.042, -.017, .005]], M.tan, { x: -.038 + i * .038, b: .004 }); for (const z of [-.024, .024]) X(g, .121, [[z + .007, .0185, .001], [z - .007, .0185, .001], [z - .007, -.0185, .001], [z + .007, -.0185, .001]], M.poly, { b: .001 }); X(g, .044, [[.02, .032, .003], [-.018, .032, .003], [-.02, .016], [.02, .016]], M.gun, { x: .024, b: .002 }); B(g, .026, .001, .012, M.dark, .024, .0326, -.004); B(g, .006, .0025, .006, M.glowR, .036, .033, .012); for (const [m, x, k] of [[M.red, -.03, .012], [M.gunL, -.022, .008], [M.yellow, -.014, .004]]) T(g, [[x, .016, .036], [x + .004, .034, .02], [x + .01, .034, -.004 + k], [.004, .026, k]], .0016, m, 16, 6); g.position.set(0, .03, -.04); },
  mine(g) { Ly(g, [[-.016, .001], [-.016, .076], [-.01, .08], [.004, .08], [.012, .072], [.014, .05]], M.olive, 32); Ly(g, [[.008, .05], [.018, .048], [.021, .042], [.021, .001]], M.gun, 28); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const q = B(g, .022, .003, .006, M.gunE, Math.cos(a) * .062, .0135, Math.sin(a) * .062, 0, -a, 0); } for (let i = 0; i < 3; i++) D(g, .002, .0025, .026, M.steel, Math.cos(i * 2.1) * .016, .032, Math.sin(i * 2.1) * .016, 8); B(g, .008, .004, .008, M.glowR, 0, .021, .034); g.rotation.x = 1.0; g.position.set(0, .03, -.04); },
  molotov(g, P) { Ly(g, [[-.06, .001], [-.06, .026], [-.056, .029], [.022, .029], [.044, .02], [.056, .0115], [.098, .0105], [.1, .0125], [.108, .0125], [.108, .009]], M.bottle, 28); Ly(g, [[-.056, .0262], [.004, .0262], [.004, .001]], M.wood, 24); Ly(g, [[-.036, .0293], [.006, .0293]], M.tape, 28); for (let i = 0; i < 3; i++) { const q = T(g, [[(i - 1) * .004, .1, 0], [(i - 1) * .008, .122, .002], [(i - 1) * .018, .134 - i * .006, (i - 1) * .006], [(i - 1) * .024, .11 - i * .008, .01]], .006, M.rag, 12, 7); } const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); f.scale.set(.07, .1, 1); f.position.set(0, .16, 0); g.add(f); if (P) P.flame = f; g.position.set(0, .02, -.03); },
});

export const VARIANTS = {
  ar: { ak47: buildAK, scarh: buildSCAR, aug: buildAUG },
  br: { famas: buildFAMAS, m16a4: buildM16, m14: buildM14 },
  sn: { awm: buildAWM, mosin: buildMosin, lightpitty: buildLightPitty, svd: buildSVD, barrett: buildBarrett },
  sg: { spas12: buildSPAS, ksg: buildKSG, trench: buildTrench },
  pistol: { deagle: buildDeagle, m1911: build1911, luger: buildLuger, g18: buildG18 },
  uzi: { mp5: buildMP5, mac10: buildMAC10, scorpion: buildScorpion, tec9: buildTec9 },
  revolver: { saa: buildSAA, anaconda: buildAnaconda, snub: buildSnub },
  shorty: { overunder: buildOverUnder },
  knife: { karambit: buildKarambit, bayonet: buildBayonet, butterfly: buildButterfly },
  bat: { alubat: buildAluBat, nailbat: buildNailBat, crowbar: buildCrowbar },
  hammer: { warhammer: buildWarHammer, axe: buildAxe }, katana: { sabre: buildSabre, rapier: buildRapier },
};
export const BUILD = {
  ar: buildAR, sg: buildSG, br: buildBR, sn: buildSN, bw: buildBW, rp: buildRP, gb: buildGB, mg: buildMG, ft: buildFT, xb: buildXB, warp: buildWarp,
  pistol: buildPistol, uzi: buildUzi, revolver: buildRevolver, shorty: buildShorty, daggers: buildDaggers, sling: buildSling, flare: buildFlare, dual: buildDual,
  fists: buildFists, knife: buildKnife, hammer: buildHammer, saw: buildSaw, scythe: buildScythe, katana: buildKatana, bat: buildBat, spear: buildSpear, ...UTILS,
};
// the drawing kit, shared with skins.js
export const KIT = { X, F, L, B, T, sphere, ring, pin, rail, guard, trig, grip, bore, redDot, scope, post, notch, birdcage, brake, suppressor, barrel, boxMag, rivets, swivel, bipod, snBolt, slide, pSights, pFrame, pMag, revCyl, revHam, revFrame, revGrip, blade, slot, rect, oct, extr, crease, put, phys, mk, arMk, brMk, snMk, sgMk, pumpOf, pMk, smgMk, rvMk, oneH, setMag, Ly, fuzeTop, strCyl, bandCyl, buildBatEnd };
