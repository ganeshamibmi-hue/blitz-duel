// 부패의 씨앗: turns a weapon into something grown rather than built. Every surface is swollen and re-skinned in wet flesh,
// then teeth, boils, an eye, vines and slime are grown out of it by casting rays onto the actual model.
import * as THREE from '../three.module.js';
import { mergeStatic } from './models.js';
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const T = { t: 0 };
// kept outside userData: Object3D.clone() JSON-copies userData, which would mangle geometry / material references
const ORIG = new WeakMap(), ROT = new WeakMap(), BASE = new WeakMap();
export const baseMat = o => { if (!BASE.has(o)) BASE.set(o, o.material); return BASE.get(o); };
function tex(draw, srgb = true) { const c = document.createElement('canvas'); c.width = c.height = 512; draw(c.getContext('2d'), 512); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
let MAT = null;
function mats() {
  if (MAT) return MAT;
  const blobs = [], veins = [];
  for (let i = 0; i < 260; i++) blobs.push([rand(0, 512), rand(0, 512), rand(8, 46), Math.random()]);
  for (let i = 0; i < 20; i++) { let x = rand(0, 512), y = rand(0, 512), a = rand(0, 6.28); const p = [[x, y]]; for (let k = 0; k < 26; k++) { a += rand(-.7, .7); x += Math.cos(a) * 15; y += Math.sin(a) * 15; p.push([x, y]); } veins.push([p, rand(1.4, 4.2)]); }
  const wrap = (g, fn) => { for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
  const drawVeins = (g, col, k) => wrap(g, () => { g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; for (const [p, w] of veins) { for (let i = 1; i < p.length; i++) { g.lineWidth = w * k * (1 - i / p.length * .75); g.beginPath(); g.moveTo(...p[i - 1]); g.lineTo(...p[i]); g.stroke(); } } });
  const map = tex((g, s) => {
    g.fillStyle = '#3a1218'; g.fillRect(0, 0, s, s);
    wrap(g, () => { for (const [x, y, r, k] of blobs) { const gr = g.createRadialGradient(x, y, 0, x, y, r); const c = k < .42 ? '96,24,30' : k < .66 ? '58,70,22' : k < .85 ? '22,8,14' : '128,96,58'; gr.addColorStop(0, `rgba(${c},.75)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } });
    drawVeins(g, 'rgba(12,4,8,.7)', 3); drawVeins(g, 'rgba(120,190,40,.85)', 1);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '190,120,90'},${rand(.05, .22)})`; g.fillRect(rand(0, s), rand(0, s), rand(1, 3), rand(1, 3)); }
  });
  const em = tex((g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); drawVeins(g, 'rgba(90,255,40,.28)', 3.2); drawVeins(g, '#a8ff3a', .8); });
  const bump = tex((g, s) => { g.fillStyle = '#666'; g.fillRect(0, 0, s, s); wrap(g, () => { for (const [x, y, r, k] of blobs) { const gr = g.createRadialGradient(x, y, 0, x, y, r); const v = k > .5 ? 255 : 0; gr.addColorStop(0, `rgba(${v},${v},${v},.55)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } }); drawVeins(g, '#fff', 2); }, false);
  const flesh = new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 3, emissiveMap: em, emissive: 0x9aff2a, emissiveIntensity: 1.2, roughness: .42, metalness: 0, clearcoat: 1, clearcoatRoughness: .18, envMapIntensity: 1 });
  const bone = new THREE.MeshPhysicalMaterial({ color: 0xcdb98a, roughness: .45, clearcoat: .5, clearcoatRoughness: .3 });
  const boil = new THREE.MeshPhysicalMaterial({ color: 0x8fd028, emissive: 0x6fe010, emissiveIntensity: .9, roughness: .15, clearcoat: 1, transparent: true, opacity: .9 });
  const slime = new THREE.MeshPhysicalMaterial({ color: 0x7ab020, emissive: 0x3f8a08, emissiveIntensity: .6, roughness: .08, clearcoat: 1, transparent: true, opacity: .78 });
  const vine = new THREE.MeshPhysicalMaterial({ color: 0x2a0f16, roughness: .35, clearcoat: 1, clearcoatRoughness: .2, bumpMap: bump, bumpScale: 2 });
  const white = new THREE.MeshPhysicalMaterial({ map: tex((g, s) => {
    g.fillStyle = '#d8cf9c'; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(150,20,20,.55)'; for (let i = 0; i < 46; i++) { g.lineWidth = rand(1, 4); g.beginPath(); let x = rand(0, s), y = rand(0, s); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rand(-30, 30); y += rand(-22, 22); g.lineTo(x, y); } g.stroke(); }
  }), roughness: .08, clearcoat: 1 });
  const iris = new THREE.MeshBasicMaterial({ map: tex((g, s) => { const c = s / 2, gr = g.createRadialGradient(c, c, 20, c, c, c); gr.addColorStop(0, '#f4ff8a'); gr.addColorStop(.45, '#9be81a'); gr.addColorStop(.85, '#2c5a08'); gr.addColorStop(1, '#0a1402'); g.fillStyle = gr; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(20,40,0,.5)'; g.lineWidth = 4; for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283; g.beginPath(); g.moveTo(c + Math.cos(a) * 60, c + Math.sin(a) * 60); g.lineTo(c + Math.cos(a) * 240, c + Math.sin(a) * 240); g.stroke(); } g.fillStyle = '#050802'; g.beginPath(); g.ellipse(c, c, 44, 190, 0, 0, 7); g.fill(); }) });
  return MAT = { flesh, bone, boil, slime, vine, white, iris };
}
// awakened: the same growth burnt black, lit from inside in crimson
let AWK = null;
function awkMats() {
  if (AWK) return AWK; const M = mats(), c = (m, o) => { const q = m.clone(); Object.assign(q, o); return q; }, H = h => new THREE.Color(h);
  return AWK = { ...M, flesh: c(M.flesh, { color: H(0x8a6a86), emissive: H(0xff2048), emissiveIntensity: 1.6, roughness: .25 }), bone: c(M.bone, { color: H(0x17101c), roughness: .16, metalness: .5, clearcoat: 1 }), boil: c(M.boil, { color: H(0x9a0a22), emissive: H(0x8a0418) }), slime: c(M.slime, { color: H(0x8a0a24), emissive: H(0xb00828) }), vine: c(M.vine, { color: H(0x0c060c) }), iris: c(M.iris, { color: H(0xff5a5a) }), edge: new THREE.MeshBasicMaterial({ color: 0xff3a60 }), halo: new THREE.MeshBasicMaterial({ color: 0xff4a6a, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }) };
}
export const irisMat = () => awkMats().iris, awkBone = () => awkMats().bone, awkFlesh = () => awkMats().flesh;
const n3 = (x, y, z) => Math.sin(x * 61 + y * 23) * Math.sin(y * 71 - z * 19 + 1.3) * Math.sin(z * 47 + x * 31 + .7) + .5 * Math.sin(x * 143 + z * 87) * Math.sin(y * 131 - z * 97 + 2);
const _v = new V3(), _n = new V3();
// swell a part: subdivide boxes, push vertices out along smooth normals with noise that is continuous across the weapon
function swell(o, inv, amt) {
  let g = o.geometry; const p = g.parameters;
  if (g.type === 'BufferGeometry') return swellMesh(g, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), amt);
  if (g.type === 'BoxGeometry') { const s = d => Math.max(1, Math.min(9, Math.round(d / .022))); g = new THREE.BoxGeometry(p.width, p.height, p.depth, s(p.width), s(p.height), s(p.depth)); } else g = g.clone();
  g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new V3()), h = bb.getSize(new V3()).multiplyScalar(.5), box = p && p.width != null;
  const small = Math.min(h.x, h.y, h.z), k = amt * Math.min(1, .35 + small / .025);
  const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i); const w = _v.clone().applyMatrix4(m);
    if (box) { _n.set((_v.x - c.x) / h.x, (_v.y - c.y) / h.y, (_v.z - c.z) / h.z); const q = Math.pow(Math.abs(_n.x), 6) + Math.pow(Math.abs(_n.y), 6) + Math.pow(Math.abs(_n.z), 6); // round the hard edges off
      const r = Math.pow(q, -1 / 6); _v.set(c.x + _n.x * h.x * r, c.y + _n.y * h.y * r, c.z + _n.z * h.z * r); _n.set(Math.sign(_n.x) * Math.pow(Math.abs(_n.x), 5) / h.x, Math.sign(_n.y) * Math.pow(Math.abs(_n.y), 5) / h.y, Math.sign(_n.z) * Math.pow(Math.abs(_n.z), 5) / h.z).normalize(); }
    else _n.fromBufferAttribute(nor, i);
    const d = k * (.55 + n3(w.x, w.y, w.z)); _v.addScaledVector(_n, d); pos.setXYZ(i, _v.x, _v.y, _v.z);
    if (uv) uv.setXY(i, w.z * 3.1 + w.x * 1.7, w.y * 4.3 + w.x * 2.9);
  }
  g.computeVertexNormals(); return g;
}
// the same for a merged mesh: split every edge longer than a couple of centimetres (each edge decides alone, so
// neighbours always agree and no cracks open), then weld by position and push out along the shared normal
function swellMesh(g0, m, amt) {
  const s = g0.index ? g0.toNonIndexed() : g0, P = s.attributes.position; let max = .03, out;
  for (;;) {
    const mm = max * max, st = []; out = []; for (let i = P.count - 3; i >= 0; i -= 3) st.push([P.getX(i), P.getY(i), P.getZ(i), P.getX(i + 1), P.getY(i + 1), P.getZ(i + 1), P.getX(i + 2), P.getY(i + 2), P.getZ(i + 2)]);
    while (st.length && out.length < 45000) {
      const t = st.pop(), d = (a, b) => (t[a] - t[b]) ** 2 + (t[a + 1] - t[b + 1]) ** 2 + (t[a + 2] - t[b + 2]) ** 2, A = d(0, 3), B = d(3, 6), C = d(6, 0), M = Math.max(A, B, C);
      if (M <= mm) { out.push(t); continue; }
      const [i, j, k] = M === A ? [0, 3, 6] : M === B ? [3, 6, 0] : [6, 0, 3], h = [(t[i] + t[j]) / 2, (t[i + 1] + t[j + 1]) / 2, (t[i + 2] + t[j + 2]) / 2], c = q => [t[q], t[q + 1], t[q + 2]];
      st.push([...c(i), ...h, ...c(k)], [...h, ...c(j), ...c(k)]);
    }
    if (!st.length) break; max *= 1.6; // too dense: coarser
  }
  const pos = new Float32Array(out.length * 9), uv = new Float32Array(out.length * 6), id = new Uint32Array(out.length * 3), key = new Map(), N = []; out.forEach((t, i) => pos.set(t, i * 9));
  for (let i = 0; i < id.length; i++) { const k = Math.round(pos[i * 3] * 5e3) + ',' + Math.round(pos[i * 3 + 1] * 5e3) + ',' + Math.round(pos[i * 3 + 2] * 5e3); let q = key.get(k); if (q === undefined) { q = N.length; key.set(k, q); N.push([0, 0, 0]); } id[i] = q; }
  const shared = () => { for (const n of N) n[0] = n[1] = n[2] = 0; for (let i = 0; i < id.length; i += 3) { const a = i * 3, ux = pos[a + 3] - pos[a], uy = pos[a + 4] - pos[a + 1], uz = pos[a + 5] - pos[a + 2], vx = pos[a + 6] - pos[a], vy = pos[a + 7] - pos[a + 1], vz = pos[a + 8] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (let k = 0; k < 3; k++) { const n = N[id[i + k]]; n[0] += x; n[1] += y; n[2] += z; } } for (const n of N) { const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l; } };
  shared(); const D = new Float32Array(N.length), seen = new Uint8Array(N.length), nor = new Float32Array(pos.length);
  for (let i = 0; i < id.length; i++) { const q = id[i]; _v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(m); if (!seen[q]) { seen[q] = 1; D[q] = amt * .85 * (.55 + n3(_v.x, _v.y, _v.z)); } uv[i * 2] = _v.z * 3.1 + _v.x * 1.7; uv[i * 2 + 1] = _v.y * 4.3 + _v.x * 2.9; }
  for (let i = 0; i < id.length; i++) { const n = N[id[i]], d = D[id[i]]; for (let k = 0; k < 3; k++) pos[i * 3 + k] += n[k] * d; }
  shared(); for (let i = 0; i < id.length; i++) nor.set(N[id[i]], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
function tube(pts, r, m, seg = 28, rs = 7) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rs), pos = g.attributes.position, ce = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i <= seg; i++) { const c = ce.getPointAt(i / seg), k = (1 - Math.pow(i / seg, 2.2) * .85) * (1 + .22 * Math.sin(i * 1.9)); for (let j = 0; j <= rs; j++) { const q = i * (rs + 1) + j; _v.fromBufferAttribute(pos, q).sub(c).multiplyScalar(k).add(c); pos.setXYZ(q, _v.x, _v.y, _v.z); } }
  g.computeVertexNormals(); return new THREE.Mesh(g, m);
}
export function growRot(model, o = {}) {
  const root = model.root; if (ROT.has(root)) return ROT.get(root);
  const M = o.awake ? awkMats() : mats(), keep = o.keep || (() => false), pv = root.visible;
  root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(), meshes = [];
  root.traverse(x => { if (x.isMesh && x.geometry && x.geometry.attributes.position && x.geometry.attributes.normal) meshes.push(x); });
  const swapped = [], solid = [];
  for (const x of meshes) {
    const m = baseMat(x); if (m.transparent || m.isMeshBasicMaterial || keep(x)) continue;
    x.updateWorldMatrix(true, false); const g0 = x.geometry, m0 = m; x.geometry = swell(x, inv, o.amt ?? .0042); x.material = M.flesh; ORIG.set(x, { g: g0, m: m0 }); swapped.push(x);
    let vis = true; for (let q = x; q && q !== root; q = q.parent) if (!q.visible) vis = false; if (vis) solid.push(x);
  }
  // ---- growths ----
  const box = new THREE.Box3(), tb = new THREE.Box3(); for (const x of solid) { x.geometry.computeBoundingBox(); box.union(tb.copy(x.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, x.matrixWorld))); }
  const parts = [], R = { M, anim: [], eyes: [], boils: [], drips: [], parts, swapped, hurt: 0 }, L = box.max.z - box.min.z, sightY = model.sightY || 9;
  const rc = new THREE.Raycaster(), rm = root.matrixWorld;
  const cast = (from, dir) => { rc.set(from.clone().applyMatrix4(rm), dir.clone().transformDirection(rm)); rc.near = 0; rc.far = 3; const h = rc.intersectObjects(solid, false)[0]; if (!h) return null; return { p: h.point.clone().applyMatrix4(inv), n: h.face.normal.clone().transformDirection(h.object.matrixWorld).transformDirection(inv), o: h.object }; };
  const holders = new Map();
  const hold = ob => { const par = ob.parent; if (!holders.has(par)) { const g = new THREE.Group(); g.userData.rotFx = true; par.add(g); parts.push(g); par.updateWorldMatrix(true, false); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(par.matrixWorld.clone().invert(), rm)); holders.set(par, g); } return holders.get(par); };
  const clear = p => p.y < sightY - .022 || Math.abs(p.x) > .045; // never block the sight picture
  const grips = [model.rh, model.lh].filter(Boolean).map(a => a.getWorldPosition(new V3()).applyMatrix4(inv)), nearGrip = (p, r = .062) => grips.some(g => g.distanceTo(p) < r);
  const at = (z, a) => { const cy = Math.max(box.min.y + .03, Math.min(.03, box.max.y - .02)), d = new V3(-Math.cos(a), -Math.sin(a), 0); return cast(new V3(Math.cos(a) * .5, cy + Math.sin(a) * .5, z), d); };
  const orient = (ob, n, sink = 0) => { ob.quaternion.setFromUnitVectors(new V3(0, 1, 0), n); return ob; };
  const S = Math.max(.7, Math.min(1.25, L / .8));
  // teeth and bone spurs, biggest toward the muzzle
  for (let i = 0; i < Math.round(26 * S); i++) {
    const z = rand(box.min.z + .02, box.max.z - .03), h = at(z, rand(-.6, Math.PI + .6)); if (!h || !clear(h.p.clone().addScaledVector(h.n, .04)) || nearGrip(h.p)) continue;
    const f = 1 - (z - box.min.z) / L, len = rand(.018, .034) + f * .02; const t = new THREE.Mesh(new THREE.ConeGeometry(.0045 + len * .1, len, 6), M.bone); t.geometry.translate(0, len * .42, 0);
    orient(t, h.n.clone().add(new V3(0, 0, -rand(.2, .9))).normalize()); t.position.copy(h.p); hold(h.o).add(t);
  }
  // jaw round the muzzle
  if (model.muzzle && !o.melee) { const mz = model.muzzle.getWorldPosition(new V3()).applyMatrix4(inv), g = new THREE.Group(); g.userData.rotFx = true; g.position.copy(mz); root.add(g); parts.push(g); const jaw = [];
    const lip = new THREE.Mesh(new THREE.TorusGeometry(.03, .0095, 8, 20), M.flesh); lip.position.z = .012; g.add(lip); lip.userData.dyn = true;
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + .2, pv2 = new THREE.Group(); pv2.position.set(Math.cos(a) * .03, Math.sin(a) * .03, .008); pv2.rotation.z = a - Math.PI / 2; const len = rand(.034, .052), t = new THREE.Mesh(new THREE.ConeGeometry(.0065, len, 6), M.bone); t.geometry.translate(0, len / 2, 0); t.rotation.x = -1.15; pv2.add(t); g.add(pv2); jaw.push(t); }
    R.jaw = jaw; R.lip = lip; }
  // boils
  for (let c = 0; c < 6; c++) { const z = rand(box.min.z + .06, box.max.z - .02), a0 = rand(-.3, Math.PI + .3); for (let i = 0; i < 5; i++) { const h = at(z + rand(-.035, .035), a0 + rand(-.35, .35)); if (!h || !clear(h.p) || nearGrip(h.p, .055)) continue; const r = rand(.005, .0165) * S, b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), M.boil); b.position.copy(h.p).addScaledVector(h.n, r * .25); b.userData.dyn = true; hold(h.o).add(b); R.boils.push({ b, ph: rand(0, 6), sp: rand(1.6, 3.4) }); } }
  // the eye(s): on the side facing the player, one more on the far side
  const eye = (z, a, r) => { let h = at(z, a); if (!h) return; const g = new THREE.Group(); g.userData.dyn = true; g.position.copy(h.p).addScaledVector(h.n, r * .2); hold(h.o).add(g); const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), M.white), ir = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 18, 8, 0, 6.283, 0, .62), M.iris); ir.rotation.x = Math.PI / 2;
    { const u = ir.geometry.attributes.uv, p = ir.geometry.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, .5 + p.getX(i) / (r * 1.2), .5 + p.getZ(i) / (r * 1.2)); }
    const spin = new THREE.Group(); spin.add(ball, ir); g.add(spin); const lids = []; for (const s of [1, -1]) { const lid = new THREE.Mesh(new THREE.SphereGeometry(r * 1.16, 18, 8, 0, 6.283, 0, Math.PI / 2), M.flesh); const lp = new THREE.Group(); lp.add(lid); if (s < 0) lid.rotation.z = Math.PI; g.add(lp); lids.push([lp, s]); }
    g.quaternion.setFromUnitVectors(new V3(0, 0, 1), h.n.clone().add(new V3(0, .25, .55)).normalize()); R.eyes.push({ spin, lids, look: [0, 0], to: [0, 0], next: 0, blink: rand(1, 3), bk: 0 }); };
  const mid = box.max.z - L * .34; eye(o.melee ? mid : -.02, Math.PI - .15, .024 * S); eye(o.melee ? mid - .08 : -.22, Math.PI - .5, .013 * S); eye(-.16, .2, .017 * S);
  // vines strangling the body
  for (let v = 0; v < 4; v++) { const pts = [], z0 = rand(box.max.z - L * .3, box.max.z - .03), z1 = rand(box.min.z + .03, box.min.z + L * .45), tw = rand(1.6, 2.6) * (v % 2 ? 1 : -1), a0 = rand(0, 6.28); let last = null; for (let i = 0; i <= 18; i++) { const k = i / 18, h = at(z0 + (z1 - z0) * k, a0 + tw * 6.283 * k); if (!h) continue; const p = h.p.clone().addScaledVector(h.n, .004); if (!clear(p)) continue; if (last && last.distanceTo(p) > .11) continue; pts.push(p); last = p; } if (pts.length > 4) { const m = tube(pts, rand(.0055, .0085), M.vine, 60); const g = new THREE.Group(); g.userData.rotFx = true; g.add(m); root.add(g); parts.push(g); } }
  // slime hanging off the underside
  for (let i = 0; i < 9; i++) { const z = rand(box.min.z + .05, box.max.z - .05), h = cast(new V3(rand(-.02, .02), box.min.y - .2, z), new V3(0, 1, 0)); if (!h || nearGrip(h.p, .05)) continue; const len = rand(.03, .085), g = new THREE.Group(); g.position.copy(h.p); g.userData.dyn = true; const s = new THREE.Mesh(new THREE.CylinderGeometry(.0042, .0013, len, 6), M.slime); s.geometry.translate(0, -len / 2, 0); const d = new THREE.Mesh(new THREE.SphereGeometry(.0052, 8, 7), M.slime); d.position.y = -len; d.scale.y = 1.5; g.add(s, d); hold(h.o).add(g); R.drips.push({ g, ph: rand(0, 6), len }); }
  for (const g of holders.values()) mergeStatic(g);
  if (o.awake) { // splinters of itself hang in the air beside it, and a ring of light turns round the front
    const zf = box.min.z + L * .16, g = new THREE.Group(); g.userData.rotFx = true; g.userData.dyn = true; root.add(g); parts.push(g); R.shards = [];
    for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, k = i / 9, a = -.25 - (i % 3) * .55, h = rand(.035, .07), q = new THREE.Group(), c = new THREE.Mesh(new THREE.OctahedronGeometry(1), M.bone), e = new THREE.Mesh(new THREE.OctahedronGeometry(1), M.edge); c.scale.set(.009, h, .013); e.scale.set(.0035, h * 1.06, .0145); q.add(c, e); g.add(q); q.userData = { s, a, z: box.min.z + L * (.06 + k * .42), r: .085 + (i % 3) * .022, ph: i * 1.7 }; R.shards.push(q); }
    const cy = model.muzzle ? model.muzzle.getWorldPosition(new V3()).applyMatrix4(inv).y : 0; R.halo = []; for (let i = 0; i < 2; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.062 + i * .014, .0016, 5, 5 + i * 3), M.halo); t.position.set(0, cy, zf - i * .05); g.add(t); R.halo.push(t); }
  }
  root.traverse(x => { if (x.isMesh) x.frustumCulled = false; });
  ROT.set(root, R); root.visible = pv; return R;
}
export function shedRot(root) { const R = ROT.get(root); if (!R) return; for (const x of R.swapped) { const q = ORIG.get(x); x.geometry.dispose(); x.geometry = q.g; x.material = q.m; ORIG.delete(x); } for (const g of R.parts) if (g.parent) g.parent.remove(g); ROT.delete(root); }
// a copy of a weapon in its stock look (bots, prizes): original geometry and materials, no growths
export function stockCopy(root) {
  const c = root.clone(true), a = [], b = [], kill = []; root.traverse(x => a.push(x)); c.traverse(x => b.push(x));
  for (let i = 0; i < a.length; i++) { if (a[i].userData.rotFx) kill.push(b[i]); else if (a[i].isMesh) { const q = ORIG.get(a[i]); if (q) b[i].geometry = q.g; if (BASE.has(a[i])) b[i].material = BASE.get(a[i]); } }
  for (const x of kill) if (x.parent) x.parent.remove(x); return c;
}
export const rotKick = root => { const R = ROT.get(root); if (R) R.hurt = 1; };
export function rotTick(root, dt, sway = 0) {
  const R = ROT.get(root); if (!R) return; const t = T.t += dt, M = R.M; R.hurt = Math.max(0, R.hurt - dt * 4);
  const beat = Math.pow(Math.max(0, Math.sin(t * 4.2)), 6) + .6 * Math.pow(Math.max(0, Math.sin(t * 4.2 - .9)), 8);
  M.flesh.emissiveIntensity = .75 + beat * 1.5 + R.hurt * 3; M.boil.emissiveIntensity = .7 + beat * .8 + R.hurt * 2;
  for (const q of R.boils) q.b.scale.setScalar(1 + Math.sin(t * q.sp + q.ph) * .16 + R.hurt * .4);
  for (const q of R.drips) { const k = 1 + Math.sin(t * 1.7 + q.ph) * .22; q.g.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); q.g.rotation.set(Math.sin(t * 2.3 + q.ph) * .12, 0, Math.sin(t * 1.9 + q.ph) * .14 + sway); }
  if (R.shards) { for (const q of R.shards) { const u = q.userData, a = u.a + Math.sin(t * 1.1 + u.ph) * .3, r = u.r + Math.sin(t * 2.3 + u.ph) * .008 + R.hurt * .06; q.position.set(u.s * Math.cos(a) * r, Math.sin(a) * r, u.z + Math.sin(t * .9 + u.ph) * .02); q.rotation.set(-1.2 + Math.sin(t + u.ph) * .2, t * .7 + u.ph, u.s * .5); } R.halo.forEach((h, i) => { h.rotation.z = t * (i ? -1.6 : 1.1); h.scale.setScalar(1 + beat * .06 + R.hurt * .35); }); }
  if (R.jaw) { const o = -1.15 + Math.sin(t * 1.8) * .1 + R.hurt * .95; for (const j of R.jaw) j.rotation.x = o; R.lip.scale.setScalar(1 + R.hurt * .25 + beat * .04); }
  for (const e of R.eyes) {
    if ((e.next -= dt) <= 0) { e.next = rand(.25, 1.9); e.to = [rand(-.55, .55), rand(-.5, .5)]; } const k = 1 - Math.exp(-18 * dt); e.look[0] += (e.to[0] - e.look[0]) * k; e.look[1] += (e.to[1] - e.look[1]) * k; e.spin.rotation.set(e.look[1], e.look[0], 0);
    if ((e.blink -= dt) <= 0) { e.blink = rand(1.2, 4.5); e.bk = 1; } e.bk = Math.max(0, e.bk - dt * 6); const c = Math.sin(e.bk * Math.PI), open = (1 - c) * (.62 + R.hurt * .35); for (const [lp, s] of e.lids) lp.rotation.x = -s * open;
  }
}
