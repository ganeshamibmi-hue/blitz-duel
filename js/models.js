// Procedural 3D models: viewmodel weapons, projectiles, bots
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

function canvasTex(s, draw) {
  const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const TX = {
  dot: canvasTex(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }),
  smoke: canvasTex(128, (g, s) => {
    for (let i = 0; i < 26; i++) { const x = s / 2 + rand(-22, 22), y = s / 2 + rand(-22, 22), rr = rand(18, 40); const r = g.createRadialGradient(x, y, 0, x, y, rr); r.addColorStop(0, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }
  }),
  flash: canvasTex(128, (g, s) => {
    g.translate(s / 2, s / 2);
    for (let i = 0; i < 7; i++) { g.rotate(TAU / 7 + rand(-.2, .2)); const L = rand(40, 62); const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -5); g.lineTo(L, 0); g.lineTo(0, 5); g.fill(); }
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 34); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(.4, 'rgba(255,190,90,.8)'); r.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fill();
  }),
  flame: canvasTex(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s * .62, 0, s / 2, s * .55, s * .45); r.addColorStop(0, 'rgba(255,250,200,1)'); r.addColorStop(.35, 'rgba(255,170,60,.85)'); r.addColorStop(.7, 'rgba(230,70,20,.35)'); r.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = r; g.beginPath(); g.moveTo(s * .5, s * .05); g.quadraticCurveTo(s * .9, s * .55, s * .5, s * .95); g.quadraticCurveTo(s * .1, s * .55, s * .5, s * .05); g.fill();
  }),
  hole: canvasTex(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(10,10,10,1)'); r.addColorStop(.3, 'rgba(20,18,16,.95)'); r.addColorStop(.45, 'rgba(60,55,50,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }),
  scorch: canvasTex(128, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(5,5,5,.95)'); r.addColorStop(.5, 'rgba(20,15,10,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }),
  slash: canvasTex(256, (g, s) => { const gr = g.createLinearGradient(0, 0, s, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.7, 'rgba(255,200,150,.5)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }),
  ring: canvasTex(128, (g, s) => { g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 10; g.shadowColor = '#fff'; g.shadowBlur = 16; g.beginPath(); g.arc(s / 2, s / 2, s * .36, 0, TAU); g.stroke(); }),
};

const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
// clear-coated physically based material for weapon finishes (sharp specular + real environment reflections)
const phys = (color, metalness, roughness, cc = .5, ccr = .3, extra = {}) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness, clearcoat: cc, clearcoatRoughness: ccr, ...extra });
// realistic finishes: parkerized steel, matte polymer, cerakote earth tones, oiled wood
export const M = {
  gun: phys(0x2a2d31, .62, .46, .22, .5), gunL: phys(0x55595f, .8, .34, .2, .4), poly: phys(0x1d1e21, .05, .68, .08, .7), tan: phys(0x9c8462, .04, .7, .08, .7),
  olive: phys(0x4f5638, .06, .66, .1, .65), white: phys(0x9e978a, .05, .62, .1, .6), wood: phys(0x6b3d22, 0, .46, .45, .25), brass: phys(0xc99a45, 1, .24, .2, .3),
  orange: phys(0x8a6e4e, .05, .62, .1, .6), teal: phys(0x4a5236, .06, .64, .1, .6), red: phys(0x6e2620, .05, .55, .2, .4), chrome: phys(0xd8dce2, 1, .08, .6, .06),
  steel: phys(0x9aa0a8, 1, .24, .3, .2), leather: std(0x4a2f1f, .05, .72), tape: std(0x8f8a7c, 0, .86), yellow: phys(0x8f7c4c, .05, .6, .1, .6),
  glass: std(0x0d2230, 1, .02, { transparent: true, opacity: .5 }),
  bottle: std(0x4d8a3c, .1, .05, { transparent: true, opacity: .65 }),
  glowR: new THREE.MeshBasicMaterial({ color: 0xff2020 }), glowT: new THREE.MeshBasicMaterial({ color: 0xd6ffc4 }),
  glowO: new THREE.MeshBasicMaterial({ color: 0xffb070 }), glowG: new THREE.MeshBasicMaterial({ color: 0x9dff7a }),
  glove: std(0x6a5844, 0, .86), knuckle: std(0x2e2c2a, .05, .7), sleeve: std(0x4e5341, 0, .93), cuff: std(0x232427, 0, .8),
  string: new THREE.MeshBasicMaterial({ color: 0xd8d2c2 }), band: std(0x4a4a3a, 0, .7),
  shellRed: std(0x8a2a22, 0, .5), fletch: std(0x7a3424, 0, .7, { side: THREE.DoubleSide }),
  rag: std(0xcfc2a4, 0, .9), skin: std(0xc69276, 0, .62), watch: std(0x151618, .4, .35),
};
for (const k in M) if ('envMapIntensity' in M[k]) M[k].envMapIntensity = ['chrome', 'glass', 'steel', 'gunL', 'brass'].includes(k) ? 1.1 : .8;

export function G(p, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }
export function B(p, w, h, d, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; }
// cylinder along z
export function C(p, r1, r2, len, m, x = 0, y = 0, z = 0, sg = 18) { const g = new THREE.CylinderGeometry(r1, r2, len, sg); g.rotateX(Math.PI / 2); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; }
// cylinder along y
export function D(p, r1, r2, h, m, x = 0, y = 0, z = 0, sg = 20) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, sg), m); o.position.set(x, y, z); p.add(o); return o; }
export function anchor(p, x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; }
export function placeSeg(m, a, b) { const d = new V3().subVectors(b, a), L = d.length(); m.position.copy(a).addScaledVector(d, .5); if (L > 1e-5) m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.multiplyScalar(1 / L)); m.scale.set(1, Math.max(L, 1e-4), 1); }
// fewer draw calls: the static mesh children of one parent that share a material become one mesh
// (keep(o) → leave it alone; only position/normal/uv are kept, which every primitive here has)
export function mergeStatic(parent, keep = () => false) {
  const groups = new Map();
  for (const o of parent.children) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.children.length || keep(o) || o.userData.dyn || !o.geometry.attributes.position || Array.isArray(o.material)) continue;
    const k = o.material.uuid + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + (o.visible ? 1 : 0) + (o.renderOrder | 0);
    (groups.get(k) || groups.set(k, []).get(k)).push(o);
  }
  let saved = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    let nv = 0, ni = 0;
    for (const o of list) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const COL = list[0].material.vertexColors ? new Float32Array(nv * 3).fill(1) : null;
    let vo = 0, io = 0; const v = new V3(), nm = new THREE.Matrix3();
    for (const o of list) {
      o.updateMatrix(); const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, c = pa.count; if (COL && g.attributes.color) COL.set(g.attributes.color.array, vo * 3);
      nm.getNormalMatrix(o.matrix);
      for (let i = 0; i < c; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(o.matrix); P[(vo + i) * 3] = v.x; P[(vo + i) * 3 + 1] = v.y; P[(vo + i) * 3 + 2] = v.z;
        if (na) { v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N[(vo + i) * 3] = v.x; N[(vo + i) * 3 + 1] = v.y; N[(vo + i) * 3 + 2] = v.z; }
        if (ua) { U[(vo + i) * 2] = ua.getX(i); U[(vo + i) * 2 + 1] = ua.getY(i); }
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) I[io++] = g.index.getX(i) + vo; else for (let i = 0; i < c; i++) I[io++] = i + vo;
      vo += c;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (COL) geo.setAttribute('color', new THREE.BufferAttribute(COL, 3));
    geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
    const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.renderOrder = list[0].renderOrder; m.userData.merged = list.length;
    for (const o of list) parent.remove(o);
    parent.add(m); m.updateMatrix(); m.matrixAutoUpdate = false; saved += list.length - 1;
  }
  return saved;
}
// plain-coloured parts of any material collapse into one mesh with the colours stored per vertex: a soldier, a gun or a door
// costs a couple of draw calls instead of dozens. deep: also swallow nested groups (things whose parts never move on their own)
export const FUSE_STD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .16 }), FUSE_METAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .62 }), FUSE_GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });
const flatMat = m => (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && !m.map && !m.normalMap && !m.roughnessMap && !m.emissiveMap && !m.alphaMap && !m.transparent && !m.vertexColors && m.side === THREE.FrontSide && !m.wireframe && m.blending === THREE.NormalBlending;
export function paint(geo, col) { const g = geo.clone(), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
export function fuse(parent, { std = FUSE_STD, metal = FUSE_METAL, deep = false, keep = () => false } = {}) {
  const items = [], gone = [], c = new THREE.Color();
  const walk = (o, M4) => { for (const q of [...o.children]) {
    if (!q.visible || keep(q)) continue; q.updateMatrix(); const W = new THREE.Matrix4().multiplyMatrices(M4, q.matrix);
    if (q.isMesh && !q.isInstancedMesh && !q.isSkinnedMesh && !Array.isArray(q.material) && q.geometry.attributes.position && (deep || !q.children.length)) { items.push([q, W]); gone.push(q); }
    if (deep && q.children.length) walk(q, W);
  } };
  walk(parent, new THREE.Matrix4()); const tmp = new THREE.Group();
  for (const [q, W] of items) {
    const m = q.material; let geo = q.geometry, mat = m; const o = new THREE.Mesh();
    if (flatMat(m)) { c.copy(m.color); if (m.isMeshBasicMaterial) mat = FUSE_GLOW; else { if (m.emissive) { const k = m.emissiveIntensity; c.r += m.emissive.r * k; c.g += m.emissive.g * k; c.b += m.emissive.b * k; } mat = m.metalness > .5 ? metal : std; } geo = paint(geo, c); }
    o.geometry = geo; o.material = mat; o.applyMatrix4(W); o.castShadow = q.castShadow; o.receiveShadow = q.receiveShadow; o.renderOrder = q.renderOrder; tmp.add(o);
  }
  for (const q of gone) if (q.parent) q.parent.remove(q);
  mergeStatic(tmp); for (const o of [...tmp.children]) { o.geometry.userData.fused = true; parent.add(o); } return parent;
}
const unitCyl = new THREE.CylinderGeometry(.0022, .0022, 1, 6);
const bandCyl = new THREE.CylinderGeometry(.004, .004, 1, 6);
function sphere(p, r, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), m); o.position.set(x, y, z); p.add(o); return o; }
function redDot(p, y, z, w = .052, col = M.glowR) {
  B(p, .042, .02, .07, M.gun, 0, y - .028, z);
  B(p, w + .012, .008, .05, M.gun, 0, y + .03, z); B(p, .008, .06, .05, M.gun, -(w / 2 + .002), y, z); B(p, .008, .06, .05, M.gun, w / 2 + .002, y, z);
  B(p, w, .05, .002, M.glass, 0, y, z - .02);
  sphere(p, .0016, col, 0, y, z - .022);
}
export function arrowModel(p) {
  const a = G(p);
  C(a, .0045, .0045, .74, M.gun, 0, 0, -.37, 8);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.012, .05, 4), M.chrome); tip.rotation.x = -Math.PI / 2; tip.position.z = -.76; a.add(tip);
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(.022, .09), M.fletch); const an = i * TAU / 3 + Math.PI / 2; f.position.set(Math.cos(an) * .011, Math.sin(an) * .011, -.06); f.rotation.set(0, 0, i * TAU / 3); f.rotateY(Math.PI / 2); a.add(f); }
  C(a, .006, .006, .015, M.orange, 0, 0, -.005, 8);
  return a;
}
export function rocketModel() {
  const g = new THREE.Group();
  C(g, .042, .042, .14, M.olive, 0, 0, .05, 12);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.042, .16, 12), M.red); cone.rotation.x = -Math.PI / 2; cone.position.z = -.1; g.add(cone);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0xffa040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); glow.scale.set(.6, .6, 1); glow.position.z = .16; g.add(glow);
  return g;
}
export function pebbleModel() { const g = new THREE.Group(); const s = sphere(g, .03, std(0x8b8780, 0, .8)); s.scale.set(1, .85, 1.1); return g; }

function mk(r, P, o) { return Object.assign({ root: r, P }, o); }

// ---------------- PRIMARY ----------------
function buildAR() {
  const r = new THREE.Group(), P = {};
  B(r, .07, .085, .36, M.gun, 0, .03, -.1); B(r, .066, .06, .2, M.gun, 0, -.025, -.06); B(r, .072, .01, .3, M.gunL, 0, .0, -.12);
  B(r, .05, .016, .44, M.gun, 0, .082, -.12);
  for (let i = 0; i < 11; i++) B(r, .058, .01, .016, M.gunL, 0, .093, -.33 + i * .04);
  B(r, .082, .084, .3, M.poly, 0, .03, -.44);
  for (let i = 0; i < 4; i++) { B(r, .084, .012, .045, M.orange, 0, .05, -.35 - i * .065); B(r, .084, .012, .045, M.poly, 0, .01, -.35 - i * .065); }
  C(r, .013, .013, .2, M.gun, 0, .04, -.68); C(r, .022, .02, .075, M.gunL, 0, .04, -.8);
  for (let i = 0; i < 3; i++) B(r, .046, .006, .01, M.gun, 0, .04, -.775 - i * .018);
  C(r, .016, .016, .16, M.gun, 0, .035, .14);
  B(r, .055, .1, .14, M.poly, 0, .012, .26); B(r, .058, .11, .02, M.orange, 0, .012, .335);
  B(r, .042, .11, .058, M.poly, 0, -.09, .04, -.35); B(r, .008, .01, .07, M.gun, 0, -.06, -.03);
  const mag = G(r, 0, -.05, -.13); B(mag, .046, .15, .074, M.poly, 0, -.075, -.012, .2); B(mag, .049, .02, .08, M.gunL, 0, -.152, -.03, .2);
  P.mag = mag; P.magRest = mag.position.clone();
  P.ch = B(r, .03, .014, .03, M.gunL, 0, .083, .07); P.chRest = P.ch.position.z;
  B(r, .002, .03, .06, M.gunL, .036, .04, -.04);
  redDot(r, .135, -.08);
  B(r, .006, .028, .006, M.gunL, 0, -.03, -.005, .25); B(r, .028, .006, .09, M.gun, 0, -.058, -.02); B(r, .028, .03, .006, M.gun, 0, -.045, .025);
  B(r, .004, .012, .026, M.gunL, -.037, .02, .03, .4); B(r, .004, .03, .014, M.gunL, -.037, -.005, -.13); C(r, .011, .011, .03, M.gunL, .03, .062, .03, 10);
  B(r, .002, .026, .074, M.gun, .0365, .044, -.05); B(r, .003, .004, .07, M.brass, .0367, .03, -.05);
  B(r, .012, .05, .012, M.gun, 0, .095, -.58); B(r, .03, .012, .02, M.gun, 0, .072, -.58);
  D(r, .01, .01, .012, M.gunL, -.045, .03, .2, 10).rotation.z = Math.PI / 2;
  for (let i = 0; i < 3; i++) B(mag, .05, .008, .072, M.gun, 0, -.04 - i * .035, -.012, .2);
  for (const z of [-.2, -.3, -.4, -.5]) { D(r, .005, .005, .086, M.gunL, 0, .03, z, 8).rotation.z = Math.PI / 2; }
  return mk(r, P, { sightY: .135, adsZ: .38, muzzle: anchor(r, 0, .04, -.86), eject: anchor(r, .04, .045, -.04), rh: anchor(r, 0, -.075, .05), lh: anchor(r, 0, -.025, -.43), lhRest: new V3(0, -.025, -.43), magBottom: new V3(0, -.2, -.17), ch: new V3(-.03, .09, .07) });
}
function buildSG() {
  const r = new THREE.Group(), P = {};
  B(r, .072, .1, .3, M.gun, 0, .02, -.02); B(r, .074, .03, .1, M.gunL, 0, .03, -.03);
  C(r, .019, .019, .6, M.gun, 0, .052, -.46); C(r, .024, .022, .03, M.gunL, 0, .052, -.75);
  C(r, .016, .016, .48, M.gun, 0, .0, -.4); C(r, .019, .019, .02, M.gunL, 0, 0, -.645);
  const pump = G(r, 0, 0, -.36); B(pump, .078, .07, .2, M.wood, 0, -.005, 0); for (let i = 0; i < 6; i++) B(pump, .082, .072, .008, M.poly, 0, -.005, -.08 + i * .032);
  P.pump = pump; P.pumpRest = pump.position.z;
  const st = G(r, 0, -.02, .14); B(st, .062, .095, .32, M.wood, 0, -.035, .14, .14); B(st, .066, .11, .025, M.poly, 0, -.058, .3, .14);
  B(r, .044, .11, .06, M.wood, 0, -.085, .07, -.45); B(r, .008, .01, .07, M.gun, 0, -.04, .0);
  sphere(r, .006, M.glowO, 0, .078, -.74);
  B(r, .008, .02, .02, M.gun, -.012, .08, .08); B(r, .008, .02, .02, M.gun, .012, .08, .08);
  B(r, .008, .008, .25, M.orange, .038, .02, -.02);
  const sh = G(r); C(sh, .011, .011, .045, M.shellRed, 0, 0, -.01, 10); C(sh, .0115, .0115, .016, M.brass, 0, 0, .02, 10); sh.visible = false; P.shell = sh;
  B(r, .006, .028, .006, M.gunL, 0, -.03, .01, .25); B(r, .026, .006, .08, M.gun, 0, -.055, .0);
  B(r, .002, .03, .08, M.gun, .0365, .03, -.03); B(r, .004, .014, .014, M.gunL, .03, .07, .05);
  for (const z of [-.2, -.5, -.68]) C(r, .024, .024, .014, M.gunL, 0, .03, z, 12);
  D(r, .009, .009, .012, M.gunL, 0, -.03, .26, 10).rotation.z = Math.PI / 2;
  return mk(r, P, { sightY: .079, adsZ: .5, muzzle: anchor(r, 0, .052, -.78), eject: anchor(r, .04, .03, -.02), rh: anchor(r, 0, -.08, .08), lh: anchor(r, 0, -.04, -.36), lhRest: new V3(0, -.04, -.36), port: new V3(0, -.03, -.04) });
}
function buildBR() {
  const r = new THREE.Group(), P = {};
  B(r, .078, .11, .62, M.white, 0, .02, -.08); B(r, .08, .035, .5, M.teal, 0, -.03, -.12); B(r, .081, .012, .42, M.poly, 0, .055, -.12);
  B(r, .06, .02, .3, M.gun, 0, .085, -.22);
  C(r, .016, .016, .18, M.gun, 0, .03, -.48); C(r, .026, .024, .06, M.poly, 0, .03, -.56);
  for (let i = 0; i < 3; i++) B(r, .084, .03, .012, M.poly, 0, .03, -.3 - i * .03);
  B(r, .068, .12, .03, M.poly, 0, .0, .23); B(r, .042, .11, .055, M.poly, 0, -.1, -.08, -.3); B(r, .03, .085, .03, M.poly, 0, -.08, -.3); B(r, .008, .01, .07, M.gun, 0, -.045, -.14);
  const mag = G(r, 0, -.04, .1); B(mag, .044, .14, .07, M.gun, 0, -.07, 0, .12); B(mag, .046, .02, .075, M.teal, 0, -.14, -.008, .12);
  P.mag = mag; P.magRest = mag.position.clone();
  P.ch = B(r, .02, .02, .03, M.teal, -.045, .06, -.2); P.chRest = P.ch.position.z;
  const hs = G(r, 0, 0, -.18); B(hs, .05, .018, .1, M.gun, 0, .1, 0);
  B(hs, .068, .008, .05, M.gun, 0, .17, -.02); B(hs, .008, .062, .05, M.gun, -.032, .14, -.02); B(hs, .008, .062, .05, M.gun, .032, .14, -.02);
  B(hs, .056, .054, .002, M.glass, 0, .14, -.04);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.009, .0009, 6, 32), M.glowT); ring.position.set(0, .14, -.042); hs.add(ring);
  sphere(hs, .0012, M.glowT, 0, .14, -.042);
  return mk(r, P, { sightY: .14, adsZ: .36, muzzle: anchor(r, 0, .03, -.6), eject: anchor(r, .045, .04, .06), rh: anchor(r, 0, -.09, -.07), lh: anchor(r, 0, -.11, -.3), lhRest: new V3(0, -.11, -.3), magBottom: new V3(0, -.19, .1), ch: new V3(-.06, .06, -.2) });
}
function buildSN() {
  const r = new THREE.Group(), P = {};
  B(r, .068, .07, .32, M.gun, 0, .03, -.02); B(r, .076, .07, .5, M.olive, 0, -.01, -.3);
  C(r, .015, .013, .62, M.gun, 0, .035, -.78);
  const brake = G(r, 0, .035, -1.11); B(brake, .05, .036, .1, M.gun); for (let i = 0; i < 3; i++) B(brake, .052, .028, .012, M.gunL, 0, 0, -.03 + i * .03);
  const st = G(r, 0, -.02, .16); B(st, .06, .1, .32, M.olive, 0, -.02, .1); B(st, .062, .04, .16, M.tan, 0, .055, .05); B(st, .066, .12, .025, M.poly, 0, -.02, .27);
  B(r, .046, .1, .055, M.olive, 0, -.09, .1, -.25); B(r, .008, .01, .07, M.gun, 0, -.035, .04);
  C(r, .006, .006, .25, M.gun, .02, -.05, -.52, 8); C(r, .006, .006, .25, M.gun, -.02, -.05, -.52, 8);
  const mag = G(r, 0, -.03, -.06); B(mag, .05, .07, .09, M.gun, 0, -.035, 0); P.mag = mag; P.magRest = mag.position.clone();
  const sc = G(r, 0, .125, -.06);
  C(sc, .022, .022, .3, M.poly, 0, 0, 0, 24); C(sc, .036, .024, .08, M.poly, 0, 0, -.17, 24); C(sc, .03, .03, .03, M.poly, 0, 0, -.225, 24); C(sc, .026, .03, .06, M.poly, 0, 0, .15, 24);
  C(sc, .033, .033, .004, M.glass, 0, 0, -.24, 24); C(sc, .024, .024, .004, M.glass, 0, 0, .18, 24);
  D(sc, .014, .014, .03, M.gunL, 0, .03, -.01, 16); const tr2 = D(sc, .014, .014, .03, M.gunL, .03, 0, -.01, 16); tr2.rotation.z = Math.PI / 2;
  B(sc, .006, .03, .03, M.orange, 0, .048, -.01);
  B(r, .03, .05, .025, M.gun, 0, .085, -.14); B(r, .03, .05, .025, M.gun, 0, .085, .03);
  const bolt = G(r, 0, .05, .06); C(bolt, .014, .014, .14, M.chrome, 0, 0, 0, 12);
  const arm = G(bolt, 0, 0, .04); B(arm, .07, .012, .012, M.chrome, .035, 0, 0); sphere(arm, .016, M.poly, .072, 0, 0);
  P.bolt = bolt; P.boltRest = bolt.position.clone(); P.knob = new V3(.072, 0, .04);
  B(r, .006, .028, .006, M.gunL, 0, -.02, .05, .25); B(r, .026, .006, .08, M.gun, 0, -.045, .045);
  for (let i = 0; i < 6; i++) B(r, .078, .014, .03, M.poly, 0, -.01, -.2 - i * .06);
  B(r, .03, .01, .3, M.gunL, 0, .068, -.06); for (let i = 0; i < 8; i++) B(r, .034, .006, .01, M.gun, 0, .075, -.2 + i * .035);
  D(r, .01, .01, .014, M.gunL, -.04, -.02, .3, 10).rotation.z = Math.PI / 2; B(r, .004, .01, .02, M.gunL, .035, .04, .1);
  return mk(r, P, { sightY: .125, adsZ: .2, muzzle: anchor(r, 0, .035, -1.17), eject: anchor(r, .04, .05, .02), rh: anchor(r, 0, -.08, .11), rhRest: new V3(0, -.08, .11), lh: anchor(r, 0, -.05, -.4), lhRest: new V3(0, -.05, -.4), magBottom: new V3(0, -.1, -.06) });
}
function bowStrings(r, P) {
  r.updateMatrixWorld(true);
  const t1 = r.worldToLocal(P.tips[0].getWorldPosition(new V3())), t2 = r.worldToLocal(P.tips[1].getWorldPosition(new V3())), n = new V3(0, 0, P.nockRest);
  placeSeg(P.s1, t1, n); placeSeg(P.s2, n, t2);
}
function buildBW() {
  const r = new THREE.Group(), P = {};
  B(r, .04, .28, .06, M.gun, 0, 0, 0); B(r, .042, .16, .02, M.teal, 0, .02, -.035); B(r, .034, .1, .055, M.poly, 0, -.02, .005);
  B(r, .032, .05, .04, M.orange, 0, .11, -.01); B(r, .032, .05, .04, M.orange, 0, -.13, -.01); B(r, .012, .02, .04, M.gunL, -.018, .04, -.01);
  const limbs = [];
  for (const s of [1, -1]) {
    const lg = G(r, 0, .13 * s, 0);
    B(lg, .03, .17, .045, M.gun, 0, .085 * s, -.01, -.12 * s);
    B(lg, .028, .15, .04, M.teal, 0, .23 * s, -.015, .05 * s); B(lg, .03, .02, .042, M.white, 0, .3 * s, -.005, .2 * s);
    B(lg, .022, .09, .03, M.gun, 0, .34 * s, .01, .45 * s);
    limbs.push({ g: lg, tip: anchor(lg, 0, .38 * s, .035), s });
  }
  P.limbs = limbs; P.tips = limbs.map(l => l.tip);
  P.s1 = new THREE.Mesh(unitCyl, M.string); P.s2 = new THREE.Mesh(unitCyl, M.string); r.add(P.s1, P.s2);
  P.arrow = arrowModel(r); P.nockRest = .1; P.arrow.position.z = P.nockRest;
  bowStrings(r, P);
  return mk(r, P, { sightY: .05, adsZ: .7, muzzle: anchor(r, 0, 0, -.6), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.01, .12), lh: anchor(r, 0, -.02, 0), lhRest: new V3(0, -.02, 0) });
}
function buildRP() {
  const r = new THREE.Group(), P = {};
  C(r, .052, .052, .9, M.olive, 0, 0, -.2, 24); C(r, .058, .058, .05, M.gun, 0, 0, -.62, 24); C(r, .058, .058, .04, M.gun, 0, 0, .0, 24); C(r, .075, .05, .14, M.gun, 0, 0, .3, 24);
  C(r, .056, .056, .03, M.orange, 0, 0, -.5, 24); C(r, .056, .056, .03, M.orange, 0, 0, .18, 24);
  B(r, .046, .12, .06, M.poly, 0, -.1, .02, -.2); B(r, .04, .11, .05, M.poly, 0, -.1, -.3, -.1); B(r, .01, .01, .06, M.gun, 0, -.06, -.04);
  B(r, .02, .07, .02, M.gun, -.07, .05, -.1); B(r, .05, .05, .07, M.gun, -.08, .09, -.1); B(r, .044, .04, .002, M.glass, -.08, .09, -.136);
  sphere(r, .0018, M.glowR, -.08, .09, -.14);
  const rk = G(r, 0, 0, -.62);
  C(rk, .042, .042, .12, M.olive, 0, 0, -.06, 18);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.042, .16, 18), M.red); cone.rotation.x = -Math.PI / 2; cone.position.z = -.2; rk.add(cone);
  C(rk, .043, .043, .015, M.brass, 0, 0, -.12, 18);
  for (let i = 0; i < 4; i++) { const f = B(rk, .004, .05, .06, M.gun, 0, 0, .02); f.rotation.z = i * Math.PI / 2; f.translateY(.035); }
  P.rocket = rk; P.rocketRest = rk.position.clone();
  return mk(r, P, { sightY: .09, sightX: -.08, adsZ: .44, muzzle: anchor(r, 0, 0, -.78), eject: anchor(r, 0, 0, .4), rh: anchor(r, 0, -.11, .04), lh: anchor(r, 0, -.1, -.3), lhRest: new V3(0, -.1, -.3) });
}
function buildGB() {
  const r = new THREE.Group(), P = {};
  B(r, .06, .09, .32, M.gun, 0, .02, -.06); B(r, .062, .02, .26, M.red, 0, .07, -.08); B(r, .063, .012, .2, M.gunL, 0, -.015, -.1);
  C(r, .028, .028, .08, M.chrome, 0, .02, .02, 10);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; C(r, .006, .006, .082, M.gun, Math.cos(a) * .02, .02 + Math.sin(a) * .02, .02, 6); }
  C(r, .013, .013, .26, M.gun, 0, .045, -.3); C(r, .019, .019, .05, M.gunL, 0, .045, -.43); B(r, .05, .03, .14, M.gun, 0, .005, -.3);
  B(r, .044, .12, .058, M.poly, 0, -.085, .07, -.35); B(r, .046, .02, .062, M.red, 0, -.14, .09, -.35);
  B(r, .01, .02, .02, M.glowR, 0, .095, -.2); B(r, .012, .022, .012, M.gun, -.012, .09, .06); B(r, .012, .022, .012, M.gun, .012, .09, .06);
  sphere(r, .0035, M.glowR, 0, .088, -.2);
  const mag = G(r, 0, -.12, .085); B(mag, .036, .08, .045, M.gunL, 0, -.03, 0, -.35); P.mag = mag; P.magRest = mag.position.clone();
  const piv = G(r, .05, -.005, -.2);
  const sh = new THREE.Shape(); sh.moveTo(0, -.022); sh.lineTo(.6, -.022); sh.lineTo(.72, .012); sh.lineTo(.62, .03); sh.lineTo(.08, .03); sh.lineTo(0, .015); sh.closePath();
  const bg = new THREE.ExtrudeGeometry(sh, { depth: .008, bevelEnabled: true, bevelThickness: .003, bevelSize: .003, bevelSegments: 1 }); bg.translate(0, 0, -.004); bg.rotateY(Math.PI / 2);
  piv.add(new THREE.Mesh(bg, M.chrome));
  B(piv, .004, .004, .58, M.glowR, 0, -.024, -.3); B(piv, .016, .05, .04, M.red, 0, .004, -.02);
  P.piv = piv;
  P.trail = new THREE.Mesh(new THREE.RingGeometry(.55, .95, 32, 1, 0, Math.PI * .9), new THREE.MeshBasicMaterial({ map: TX.slash, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xff6a4a }));
  return mk(r, P, { sightY: .088, adsZ: .4, muzzle: anchor(r, 0, .045, -.46), eject: anchor(r, .04, .04, -.02), rh: anchor(r, 0, -.08, .07), lh: anchor(r, 0, -.0, -.3), lhRest: new V3(0, -.0, -.3), magBottom: new V3(0, -.18, .1) });
}

// ---------------- SECONDARY ----------------
function buildPistol() {
  const r = new THREE.Group(), P = {};
  const sl = G(r, 0, .03, -.06); B(sl, .034, .036, .2, M.gun); for (let i = 0; i < 5; i++) B(sl, .036, .028, .004, M.gunL, 0, 0, .06 + i * .008);
  B(sl, .004, .008, .006, M.gun, 0, .022, -.09); sphere(sl, .0018, M.glowO, 0, .026, -.093);
  B(sl, .022, .008, .006, M.gun, 0, .022, .09); sphere(sl, .0015, M.glowG, -.007, .025, .093); sphere(sl, .0015, M.glowG, .007, .025, .093);
  B(sl, .036, .01, .05, M.orange, 0, .0, -.06);
  P.slide = sl; P.slideRest = sl.position.z;
  C(r, .009, .009, .03, M.gunL, 0, .032, -.17, 10);
  B(r, .03, .024, .17, M.poly, 0, .0, -.05); B(r, .028, .012, .06, M.poly, 0, -.016, -.1);
  B(r, .032, .1, .046, M.poly, 0, -.06, .025, -.22); B(r, .034, .07, .01, M.orange, 0, -.055, .05, -.22);
  B(r, .006, .01, .05, M.gun, 0, -.026, -.02);
  const mag = G(r, 0, -.06, .025); B(mag, .026, .02, .04, M.gunL, 0, -.05, .01, -.22); P.mag = mag; P.magRest = mag.position.clone();
  B(r, .005, .022, .005, M.gunL, 0, -.022, -.03, .25); B(r, .026, .005, .055, M.poly, 0, -.038, -.04);
  B(sl, .002, .02, .05, M.gun, .0175, .005, -.02); B(sl, .002, .02, .05, M.gun, -.0175, .005, -.02);
  B(r, .004, .012, .014, M.gunL, -.017, .006, -.005); for (let i = 0; i < 4; i++) B(r, .034, .004, .04, M.gunL, 0, -.03 - i * .02, .036 + i * .004, -.22);
  return mk(r, P, { sightY: .056, adsZ: .38, muzzle: anchor(r, 0, .032, -.19), eject: anchor(r, .02, .045, -.04), rh: anchor(r, 0, -.06, .03), lh: anchor(r, -.012, -.08, .035), lhRest: new V3(-.012, -.08, .035), magBottom: new V3(0, -.12, .04), ch: new V3(-.03, .035, .02) });
}
function buildUzi() {
  const r = new THREE.Group(), P = {};
  B(r, .046, .062, .24, M.gun, 0, .02, -.05); B(r, .048, .014, .22, M.gunL, 0, .056, -.05);
  C(r, .009, .009, .07, M.gun, 0, .02, -.2, 10); C(r, .014, .014, .02, M.gunL, 0, .02, -.18, 12);
  B(r, .036, .1, .05, M.poly, 0, -.06, .0, -.1);
  const mag = G(r, 0, -.1, .0); B(mag, .028, .14, .034, M.gunL, 0, -.05, 0, -.1); P.mag = mag; P.magRest = mag.position.clone();
  B(r, .006, .006, .2, M.gunL, -.02, .02, .17); B(r, .006, .006, .2, M.gunL, .02, .02, .17); B(r, .05, .05, .01, M.gunL, 0, .01, .27);
  B(r, .004, .016, .006, M.gun, 0, .07, -.15); B(r, .02, .014, .006, M.gun, 0, .07, .04);
  B(r, .036, .03, .06, M.poly, 0, -.02, -.12); B(r, .05, .012, .05, M.orange, 0, .0, -.05);
  P.ch = B(r, .018, .012, .02, M.gunL, 0, .068, -.1); P.chRest = P.ch.position.z;
  return mk(r, P, { sightY: .074, adsZ: .38, muzzle: anchor(r, 0, .02, -.24), eject: anchor(r, .03, .04, -.04), rh: anchor(r, 0, -.06, .01), lh: anchor(r, 0, -.03, -.13), lhRest: new V3(0, -.03, -.13), magBottom: new V3(0, -.19, .0), ch: new V3(-.03, .075, -.1) });
}
function buildRevolver() {
  const r = new THREE.Group(), P = {};
  B(r, .032, .056, .11, M.steel, 0, .02, 0);
  B(r, .022, .03, .19, M.steel, 0, .038, -.14); B(r, .008, .008, .19, M.gun, 0, .057, -.14); B(r, .016, .012, .18, M.gun, 0, .02, -.13);
  B(r, .005, .014, .012, M.gun, 0, .065, -.225); sphere(r, .0022, M.glowO, 0, .069, -.228);
  B(r, .018, .008, .02, M.gun, 0, .06, .04);
  const cyl = G(r, 0, .022, -.005); C(cyl, .025, .025, .058, M.gun, 0, 0, 0, 16);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; C(cyl, .006, .006, .06, M.brass, Math.cos(a) * .015, Math.sin(a) * .015, .002, 8); }
  P.cyl = cyl; P.cylRest = cyl.position.clone();
  P.ham = B(r, .01, .03, .014, M.gun, 0, .055, .055); P.ham.geometry.translate(0, .01, 0);
  B(r, .03, .1, .046, M.wood, 0, -.045, .06, -.4); B(r, .032, .06, .01, M.brass, 0, -.04, .075, -.4);
  B(r, .006, .012, .05, M.gun, 0, -.02, .01);
  return mk(r, P, { sightY: .07, adsZ: .38, muzzle: anchor(r, 0, .038, -.24), eject: anchor(r, 0, .022, 0), rh: anchor(r, 0, -.045, .065), lh: anchor(r, -.012, -.065, .07), lhRest: new V3(-.012, -.065, .07) });
}
function buildShorty() {
  const r = new THREE.Group(), P = {};
  B(r, .05, .05, .09, M.gun, 0, .01, 0); B(r, .052, .01, .07, M.orange, 0, .03, 0);
  B(r, .04, .1, .05, M.wood, 0, -.055, .055, -.4); B(r, .006, .012, .05, M.gun, 0, -.02, .02);
  const brl = G(r, 0, .02, -.045);
  C(brl, .015, .015, .23, M.gun, -.0155, .008, -.115, 14); C(brl, .015, .015, .23, M.gun, .0155, .008, -.115, 14);
  B(brl, .01, .008, .23, M.gunL, 0, .024, -.115); B(brl, .046, .024, .12, M.wood, 0, -.016, -.08);
  sphere(brl, .004, M.glowO, 0, .03, -.225);
  P.brl = brl;
  const sh = G(r); C(sh, .012, .012, .05, M.shellRed, -.015, 0, 0, 10); C(sh, .012, .012, .05, M.shellRed, .015, 0, 0, 10); C(sh, .0125, .0125, .012, M.brass, -.015, 0, .025, 10); C(sh, .0125, .0125, .012, M.brass, .015, 0, .025, 10); sh.visible = false; P.shells = sh;
  return mk(r, P, { sightY: .055, adsZ: .4, muzzle: anchor(r, 0, .028, -.28), eject: anchor(r, 0, .03, -.05), rh: anchor(r, 0, -.055, .06), lh: anchor(r, 0, -.015, -.12), lhRest: new V3(0, -.015, -.12) });
}
function kunai(p) {
  const k = G(p);
  C(k, .0075, .0075, .075, M.leather, 0, 0, .02, 8);
  for (let i = 0; i < 4; i++) C(k, .0085, .0085, .006, M.orange, 0, 0, -.008 + i * .018, 8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.012, .0025, 6, 16), M.steel); ring.position.z = .07; ring.rotation.y = Math.PI / 2; k.add(ring);
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(.03, .016); s.lineTo(.13, 0); s.lineTo(.03, -.016); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .003, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0015, bevelSegments: 1 }); g.translate(0, 0, -.0015); g.rotateY(Math.PI / 2);
  const bl = new THREE.Mesh(g, M.chrome); bl.position.z = -.018; k.add(bl);
  return k;
}
function buildDaggers() {
  const r = new THREE.Group(), P = {};
  P.item = kunai(r); P.item.rotation.set(.2, 0, 0);
  const spare = G(r, -.05, -.06, .06); kunai(spare).rotation.set(.3, .2, .5); kunai(spare).rotation.set(.2, -.1, .9); P.spare = spare;
  return mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.15), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.0, .02), lh: anchor(r, 0, 0, 0), lhRest: new V3(0, 0, 0) });
}
function buildSling() {
  const r = new THREE.Group(), P = {};
  B(r, .028, .11, .028, M.wood, 0, -.06, 0); B(r, .03, .03, .03, M.leather, 0, -.03, 0);
  B(r, .02, .11, .02, M.wood, -.035, .04, 0, 0, 0, .45); B(r, .02, .11, .02, M.wood, .035, .04, 0, 0, 0, -.45);
  B(r, .022, .02, .022, M.orange, -.058, .09, 0); B(r, .022, .02, .022, M.orange, .058, .09, 0);
  P.tips = [anchor(r, -.058, .095, 0), anchor(r, .058, .095, 0)];
  P.s1 = new THREE.Mesh(bandCyl, M.band); P.s2 = new THREE.Mesh(bandCyl, M.band); r.add(P.s1, P.s2);
  P.pouch = G(r, 0, .09, .05); B(P.pouch, .035, .016, .025, M.leather);
  P.pebble = sphere(P.pouch, .014, std(0x8b8780, 0, .8), 0, .012, 0);
  P.nockRest = .05;
  r.updateMatrixWorld(true); placeSeg(P.s1, P.tips[0].position, P.pouch.position); placeSeg(P.s2, P.tips[1].position, P.pouch.position);
  return mk(r, P, { sightY: .09, adsZ: .5, muzzle: anchor(r, 0, .09, -.1), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, .07, .07), lh: anchor(r, 0, -.06, 0), lhRest: new V3(0, -.06, 0) });
}

// ---------------- MELEE ----------------
function buildFists() {
  const r = new THREE.Group(), P = {};
  const rh = anchor(r, .11, -.02, 0), lh = anchor(r, -.11, -.02, 0);
  for (const h of [rh, lh]) { B(h, .076, .03, .07, M.tape, 0, .02, -.015); B(h, .076, .028, .028, M.tape, 0, -.01, .045); }
  return mk(r, P, { noAds: true, rh, lh, rhRest: new V3(.11, -.02, 0), lhRest: new V3(-.11, -.02, 0), muzzle: anchor(r, 0, 0, -.2), eject: anchor(r, 0, 0, 0) });
}
function buildKnife() {
  const r = new THREE.Group(), P = {};
  C(r, .013, .015, .1, M.poly, 0, 0, .0, 12); for (let i = 0; i < 4; i++) C(r, .0155, .0155, .006, M.orange, 0, 0, -.035 + i * .022, 12);
  C(r, .017, .014, .02, M.steel, 0, 0, .06, 12); B(r, .055, .012, .012, M.steel, 0, 0, -.056);
  const s = new THREE.Shape(); s.moveTo(0, -.014); s.lineTo(.15, -.016); s.lineTo(.205, .006); s.lineTo(.15, .017); s.lineTo(.06, .017); s.lineTo(0, .015); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .004, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0015, bevelSegments: 1 }); g.translate(0, 0, -.002); g.rotateY(Math.PI / 2);
  const bl = new THREE.Mesh(g, M.chrome); bl.position.z = -.06; r.add(bl); B(r, .0055, .004, .14, M.gun, 0, .012, -.12);
  return mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.25), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .0), lh: anchor(r, 0, 0, 0), lhRest: new V3(0, 0, 0) });
}
function buildHammer() {
  const r = new THREE.Group(), P = {};
  C(r, .017, .019, .62, M.wood, 0, 0, -.22, 12); for (let i = 0; i < 5; i++) C(r, .0195, .0195, .012, M.leather, 0, 0, .03 - i * .025, 12);
  C(r, .022, .022, .02, M.steel, 0, 0, .085, 12);
  const h = G(r, 0, 0, -.55); B(h, .11, .3, .13, M.gun); B(h, .114, .04, .134, M.orange, 0, .06, 0); B(h, .114, .04, .134, M.orange, 0, -.06, 0);
  B(h, .13, .03, .15, M.steel, 0, .15, 0); B(h, .13, .03, .15, M.steel, 0, -.15, 0);
  return mk(r, P, { noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.6), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .02), lh: anchor(r, 0, 0, -.12), lhRest: new V3(0, 0, -.12) });
}
function buildSaw() {
  const r = new THREE.Group(), P = {};
  B(r, .11, .13, .26, M.orange, 0, 0, 0); B(r, .114, .08, .12, M.poly, 0, -.012, .03); B(r, .06, .05, .04, M.gun, -.06, .02, .05);
  for (let i = 0; i < 4; i++) B(r, .116, .006, .08, M.gun, 0, .035 - i * .014, .06);
  B(r, .02, .016, .15, M.poly, 0, .125, -.0); B(r, .02, .07, .02, M.poly, 0, .09, -.06); B(r, .02, .07, .02, M.poly, 0, .09, .06);
  B(r, .03, .045, .11, M.poly, 0, -.02, .18);
  const bar = G(r, 0, -.01, -.13); B(bar, .016, .064, .42, M.steel, 0, 0, -.21); C(bar, .032, .032, .016, M.steel, 0, 0, -.42, 16).rotation.set(0, Math.PI / 2, 0);
  const chain = G(bar); for (let i = 0; i < 13; i++) { B(chain, .02, .01, .016, M.gun, 0, .035, -.01 - i * .033); B(chain, .02, .01, .016, M.gun, 0, -.035, -.01 - i * .033); }
  P.chain = chain;
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, -.01, -.55), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.025, .18), lh: anchor(r, 0, .125, .0), lhRest: new V3(0, .125, .0) });
}
function buildScythe() {
  const r = new THREE.Group(), P = {};
  C(r, .014, .016, 1.15, M.wood, 0, 0, -.35, 12); C(r, .018, .018, .03, M.steel, 0, 0, .23, 12);
  for (let i = 0; i < 3; i++) C(r, .0165, .0165, .015, M.orange, 0, 0, -.1 - i * .2, 12);
  C(r, .022, .022, .07, M.gun, 0, 0, -.9, 12);
  const s = new THREE.Shape(); s.moveTo(0, -.03); s.quadraticCurveTo(-.32, -.08, -.62, .16); s.quadraticCurveTo(-.34, .03, 0, .06); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .008, bevelEnabled: true, bevelThickness: .003, bevelSize: .003, bevelSegments: 1 }); g.translate(0, 0, -.004); g.rotateX(-Math.PI / 2);
  const bl = new THREE.Mesh(g, M.chrome); bl.position.z = -.9; r.add(bl);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(.4, .003, 4, 24, .9), M.glowT); edge.rotation.set(Math.PI / 2, 0, Math.PI * .62); edge.position.set(-.3, 0, -.62); r.add(edge);
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.9), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .12), lh: anchor(r, 0, 0, -.26), lhRest: new V3(0, 0, -.26) });
}

// ---------------- NEW WEAPONS ----------------
function buildMG() {
  const r = new THREE.Group(), P = {};
  B(r, .12, .13, .34, M.gun, 0, 0, .02); B(r, .124, .03, .3, M.orange, 0, .05, .02); B(r, .126, .012, .2, M.gunL, 0, -.03, .02);
  B(r, .045, .12, .06, M.poly, 0, -.11, .12, -.3); B(r, .006, .016, .05, M.gun, 0, -.06, .07);
  B(r, .03, .025, .24, M.poly, 0, .1, -.02); B(r, .02, .05, .02, M.poly, 0, .075, .08); B(r, .02, .05, .02, M.poly, 0, .075, -.12);
  redDot(r, .135, -.02);
  B(r, .03, .11, .035, M.poly, 0, -.1, -.24); B(r, .034, .02, .04, M.orange, 0, -.15, -.24);
  const brl = G(r, 0, 0, -.16);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; C(brl, .011, .011, .64, M.gun, Math.cos(a) * .034, Math.sin(a) * .034, -.32, 10); }
  C(brl, .052, .052, .03, M.gunL, 0, 0, -.06, 18); C(brl, .05, .05, .025, M.gunL, 0, 0, -.38, 18); C(brl, .048, .048, .025, M.orange, 0, 0, -.62, 18);
  C(brl, .016, .016, .66, M.steel, 0, 0, -.33, 10);
  P.barrels = brl;
  const mag = G(r, -.0, -.08, -.0); B(mag, .11, .13, .17, M.olive, 0, -.065, 0); B(mag, .114, .02, .174, M.gun, 0, -.003, 0); B(mag, .03, .02, .05, M.gun, 0, -.13, 0);
  P.mag = mag; P.magRest = mag.position.clone();
  const belt = G(r, .06, -.04, -.02); for (let i = 0; i < 5; i++) C(belt, .006, .006, .03, M.brass, 0, -i * .012, 0, 6).rotation.y = Math.PI / 2; P.belt = belt;
  B(r, .05, .09, .14, M.poly, 0, -.01, .24); B(r, .052, .1, .02, M.orange, 0, -.01, .31);
  return mk(r, P, { sightY: .135, adsZ: .4, muzzle: anchor(r, 0, 0, -.82), eject: anchor(r, .07, -.02, .0), rh: anchor(r, 0, -.1, .1), lh: anchor(r, 0, -.12, -.24), lhRest: new V3(0, -.12, -.24), magBottom: new V3(0, -.2, -.0), ch: new V3(.07, .03, .0) });
}
function buildFT() {
  const r = new THREE.Group(), P = {};
  C(r, .034, .034, .52, M.gunL, 0, 0, -.16, 16);
  for (let i = 0; i < 7; i++) C(r, .042, .042, .012, M.gun, 0, 0, -.06 - i * .05, 16);
  C(r, .048, .036, .09, M.gun, 0, 0, -.44, 16); C(r, .02, .024, .06, M.steel, 0, 0, -.5, 12);
  B(r, .02, .02, .04, M.gun, 0, -.04, -.45); sphere(r, .006, M.glowO, 0, -.05, -.47);
  const pf = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x88aaff })); pf.scale.set(.03, .045, 1); pf.position.set(0, -.045, -.49); r.add(pf); P.pilot = pf;
  B(r, .06, .07, .16, M.gun, 0, .0, .06); B(r, .062, .02, .14, M.red, 0, .04, .06);
  B(r, .04, .11, .05, M.poly, 0, -.08, .1, -.3); B(r, .006, .016, .05, M.gun, 0, -.05, .05);
  B(r, .035, .1, .035, M.poly, 0, -.07, -.25);
  B(r, .045, .08, .2, M.poly, 0, -.005, .24);
  const mag = G(r, 0, -.09, -.06); C(mag, .048, .048, .26, M.red, 0, 0, 0, 18); C(mag, .05, .05, .02, M.gun, 0, 0, .13, 18); C(mag, .05, .05, .02, M.gun, 0, 0, -.13, 18);
  D(mag, .018, .018, .03, M.white, 0, .05, .05, 14); B(mag, .03, .004, .03, M.yellow, 0, -.04, 0);
  P.mag = mag; P.magRest = mag.position.clone();
  const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(0, -.09, .07), new V3(.07, -.14, .12), new V3(.03, -.03, .1)), 10, .008, 6), M.poly); r.add(hose);
  B(r, .045, .045, .09, M.gun, 0, .065, -.02);
  return mk(r, P, { sightY: .095, adsZ: .45, muzzle: anchor(r, 0, 0, -.55), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.09, .08), lh: anchor(r, 0, -.12, -.25), lhRest: new V3(0, -.12, -.25), magBottom: new V3(0, -.15, -.06) });
}
function buildXB() {
  const r = new THREE.Group(), P = {};
  B(r, .045, .06, .56, M.wood, 0, 0, -.06); B(r, .03, .02, .5, M.gun, 0, .035, -.14); B(r, .05, .1, .13, M.wood, 0, -.03, .23); B(r, .052, .1, .02, M.gun, 0, -.03, .3);
  B(r, .035, .1, .045, M.poly, 0, -.075, .08, -.35); B(r, .006, .014, .04, M.gun, 0, -.035, .03);
  C(r, .017, .017, .2, M.gun, 0, .1, 0, 14); C(r, .022, .02, .04, M.gun, 0, .1, -.11, 14); C(r, .021, .021, .03, M.gun, 0, .1, .1, 14);
  B(r, .012, .03, .012, M.gun, 0, .07, -.05); B(r, .012, .03, .012, M.gun, 0, .07, .06);
  { const lens = new THREE.Mesh(new THREE.CircleGeometry(.017, 16), M.glass); lens.position.set(0, .1, -.131); lens.rotation.y = Math.PI; r.add(lens); }
  B(r, .09, .04, .05, M.gun, 0, .02, -.35); B(r, .05, .05, .02, M.orange, 0, .02, -.38);
  const tips = [];
  for (const sx of [-1, 1]) { const lg = G(r, sx * .045, .025, -.35); B(lg, .2, .02, .035, M.gun, sx * .1, 0, .02, 0, -sx * .28, 0); B(lg, .06, .022, .037, M.teal, sx * .17, 0, .045, 0, -sx * .28, 0); tips.push(anchor(lg, sx * .2, 0, .065)); }
  P.tips = tips; P.nockRest = -.3; P.nockDrawn = .0;
  P.s1 = new THREE.Mesh(unitCyl, M.string); P.s2 = new THREE.Mesh(unitCyl, M.string); r.add(P.s1, P.s2);
  P.bolt = G(r, 0, .05, 0); const ar = arrowModel(P.bolt); ar.scale.setScalar(.55); P.bolt.position.z = P.nockDrawn;
  return mk(r, P, { sightY: .1, adsZ: .34, muzzle: anchor(r, 0, .05, -.45), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.085, .09), lh: anchor(r, 0, -.02, -.2), lhRest: new V3(0, -.02, -.2) });
}
function buildFlare() {
  const r = new THREE.Group(), P = {};
  B(r, .042, .05, .09, M.orange, 0, .01, 0); B(r, .036, .1, .05, M.orange, 0, -.055, .05, -.35); B(r, .038, .03, .03, M.poly, 0, -.08, .06, -.35);
  B(r, .006, .012, .04, M.gun, 0, -.02, .01); B(r, .03, .006, .05, M.gun, 0, -.03, .0);
  B(r, .014, .02, .02, M.gun, 0, .04, .045);
  const brl = G(r, 0, .022, -.045);
  C(brl, .025, .025, .2, M.orange, 0, .008, -.1, 18); C(brl, .027, .027, .03, M.gun, 0, .008, -.19, 18); C(brl, .027, .027, .02, M.gun, 0, .008, -.02, 18);
  B(brl, .006, .01, .01, M.gun, 0, .036, -.19);
  P.brl = brl;
  const sh = G(r); C(sh, .02, .02, .06, M.red, 0, 0, 0, 12); C(sh, .022, .022, .012, M.brass, 0, 0, .03, 12); sh.visible = false; P.shells = sh;
  return mk(r, P, { sightY: .068, adsZ: .38, muzzle: anchor(r, 0, .03, -.27), eject: anchor(r, 0, .03, -.05), rh: anchor(r, 0, -.06, .06), lh: anchor(r, -.012, -.08, .07), lhRest: new V3(-.012, -.08, .07) });
}
function buildKatana() {
  const r = new THREE.Group(), P = {};
  C(r, .014, .015, .22, M.poly, 0, 0, .03, 10);
  for (let i = 0; i < 7; i++) { const d = B(r, .022, .022, .012, M.white, 0, 0, .12 - i * .03); d.rotation.z = Math.PI / 4; }
  C(r, .018, .018, .015, M.brass, 0, 0, .145, 12);
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .008, 24), M.gun); tsuba.rotation.x = Math.PI / 2; tsuba.scale.set(1, 1, .8); tsuba.position.z = -.085; r.add(tsuba);
  C(r, .016, .015, .02, M.brass, 0, 0, -.1, 10);
  const s = new THREE.Shape(); s.moveTo(0, -.013); s.quadraticCurveTo(.38, -.013, .74, .02); s.lineTo(.7, .028); s.quadraticCurveTo(.36, .02, 0, .013); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .003, bevelEnabled: true, bevelThickness: .0016, bevelSize: .002, bevelSegments: 1, curveSegments: 16 }); g.translate(0, 0, -.0015); g.rotateY(Math.PI / 2);
  const bl = new THREE.Mesh(g, M.chrome); bl.position.z = -.105; r.add(bl);
  const hamon = new THREE.Mesh(new THREE.BoxGeometry(.0002, .002, .6), M.chrome); hamon.position.set(.0035, .0, -.42); r.add(hamon);
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.8), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .0), lh: anchor(r, 0, 0, .1), lhRest: new V3(0, 0, .1) });
}
function buildBat() {
  const r = new THREE.Group(), P = {};
  C(r, .016, .042, .76, M.wood, 0, 0, -.32, 18);
  C(r, .024, .024, .016, M.wood, 0, 0, .065, 16);
  for (let i = 0; i < 5; i++) C(r, .0175, .0175, .018, i % 2 ? M.tape : M.poly, 0, 0, .04 - i * .022, 12);
  C(r, .043, .043, .03, M.orange, 0, 0, -.58, 18);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.042, 16, 8, 0, TAU, 0, Math.PI / 2), M.wood); cap.rotation.x = -Math.PI / 2; cap.position.z = -.7; r.add(cap);
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -.7), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .03), lh: anchor(r, 0, 0, -.06), lhRest: new V3(0, 0, -.06) });
}

// ---------------- HIDDEN (story mode rewards) ----------------
const warpGlow = new THREE.MeshBasicMaterial({ color: 0xc48aff }), warpCore = new THREE.MeshBasicMaterial({ color: 0xf2e4ff }), warpShell = phys(0x2a1f3d, .55, .32, .6, .2), warpTrim = phys(0xd8c7ff, .9, .18, .5, .1);
function buildWarp() { // "왜곡": a distortion-field rifle; coils around an open lens, glowing core cell
  const r = new THREE.Group(), P = {};
  B(r, .075, .09, .34, warpShell, 0, .03, -.08); B(r, .07, .05, .2, M.poly, 0, -.03, -.04); B(r, .08, .012, .3, warpTrim, 0, .078, -.1);
  // split barrel: two rails with the field between them
  for (const s of [-1, 1]) { B(r, .014, .05, .42, warpShell, s * .034, .03, -.44); B(r, .004, .02, .4, warpGlow, s * .026, .03, -.44); }
  const coils = G(r, 0, .03, -.44); for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.05 - i * .003, .006, 6, 24), i % 2 ? warpTrim : warpGlow); t.position.z = .16 - i * .08; coils.add(t); }
  P.coils = coils;
  const lens = new THREE.Mesh(new THREE.TorusGeometry(.055, .01, 8, 28), warpTrim); lens.position.set(0, .03, -.68); r.add(lens);
  const orb = sphere(r, .02, warpCore, 0, .03, -.66); P.orb = orb;
  C(r, .016, .016, .16, M.gun, 0, .035, .14); B(r, .055, .1, .14, warpShell, 0, .012, .26); B(r, .058, .02, .15, warpGlow, 0, .065, .26);
  B(r, .042, .11, .058, M.poly, 0, -.09, .04, -.35); B(r, .008, .01, .07, M.gun, 0, -.06, -.03);
  const mag = G(r, 0, -.05, -.14); B(mag, .05, .12, .07, warpShell, 0, -.06, 0, .15); B(mag, .03, .08, .072, warpGlow, 0, -.06, 0, .15); P.mag = mag; P.magRest = mag.position.clone();
  redDot(r, .13, -.06, .05, warpGlow);
  return mk(r, P, { sightY: .13, adsZ: .38, muzzle: anchor(r, 0, .03, -.7), eject: anchor(r, .04, .045, -.04), rh: anchor(r, 0, -.075, .05), lh: anchor(r, 0, -.02, -.36), lhRest: new V3(0, -.02, -.36), magBottom: new V3(0, -.18, -.15), ch: new V3(-.03, .09, .07) });
}
function buildDual() { // two compact pistols, one in each hand
  const r = new THREE.Group(), P = {};
  const one = (x, mirror) => {
    const g = G(r, x, 0, 0); g.rotation.z = mirror ? .08 : -.08;
    const sl = G(g, 0, .03, -.05); B(sl, .032, .034, .19, M.chrome); for (let i = 0; i < 5; i++) B(sl, .034, .026, .004, M.gun, 0, 0, .05 + i * .008);
    sphere(sl, .0018, M.glowG, 0, .024, -.09);
    C(g, .009, .009, .03, M.gun, 0, .032, -.16, 10);
    B(g, .03, .024, .16, M.gun, 0, .0, -.04); B(g, .032, .1, .046, M.poly, 0, -.06, .03, -.22); B(g, .034, .07, .01, M.red, 0, -.055, .055, -.22);
    const mag = G(g, 0, -.06, .03); B(mag, .026, .02, .04, M.gunL, 0, -.05, .01, -.22);
    return { g, sl, mag, slRest: sl.position.z, magRest: mag.position.clone(), muzzle: anchor(g, 0, .032, -.18), grip: anchor(g, 0, -.06, .035) };
  };
  P.R = one(.13, false); P.L = one(-.13, true);
  const muzzle = anchor(r, .13, .032, -.18);
  return mk(r, P, { noAds: true, muzzle, eject: anchor(r, .15, .045, -.04), rh: anchor(r, .13, -.06, .035), lh: anchor(r, -.13, -.06, .035), lhRest: new V3(-.13, -.06, .035), magBottom: new V3(0, -.12, .04), ch: new V3(0, .03, .02) });
}
function buildSpear() { // "창": long ash shaft, leaf blade, red tassel
  const r = new THREE.Group(), P = {};
  C(r, .014, .016, 1.5, M.wood, 0, 0, -.5, 12); C(r, .017, .017, .03, M.steel, 0, 0, .25, 12);
  for (let i = 0; i < 4; i++) C(r, .016, .016, .014, M.leather, 0, 0, .1 - i * .03, 12);
  C(r, .02, .016, .08, M.steel, 0, 0, -1.28, 12);
  const s = new THREE.Shape(); s.moveTo(-.035, 0); s.quadraticCurveTo(-.05, .12, 0, .3); s.quadraticCurveTo(.05, .12, .035, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .006, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 1 }); g.translate(0, 0, -.003); g.rotateX(-Math.PI / 2);
  const bl = new THREE.Mesh(g, M.chrome); bl.position.z = -1.32; r.add(bl);
  B(r, .004, .003, .26, M.gunL, 0, .006, -1.44);
  const ts = std(0xb0262a, 0, .9); for (let i = 0; i < 6; i++) { const t = B(r, .008, .07, .008, ts, Math.cos(i) * .014, -.04, -1.25 + Math.sin(i) * .01); t.rotation.x = .3; }
  return mk(r, P, { noAds: true, muzzle: anchor(r, 0, 0, -1.6), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, 0, .18), lh: anchor(r, 0, 0, -.28), lhRest: new V3(0, 0, -.28) });
}
const iceGlow = new THREE.MeshBasicMaterial({ color: 0x9fe8ff });
function iceRayItem(g, P) {
  B(g, .05, .06, .16, M.white); B(g, .052, .02, .12, M.gun, 0, .035, 0); C(g, .02, .03, .07, M.steel, 0, .005, -.11, 12);
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.024, .004, 6, 18), iceGlow); t.position.set(0, .005, -.1 - i * .025); g.add(t); }
  const cr = new THREE.Mesh(new THREE.OctahedronGeometry(.022), new THREE.MeshPhysicalMaterial({ color: 0xbff4ff, roughness: .05, transmission: .4, transparent: true, opacity: .85 })); cr.position.set(0, .06, .02); g.add(cr); if (P) P.crystal = cr;
  B(g, .03, .07, .035, M.poly, 0, -.05, .04, -.25);
  g.position.set(0, .02, -.05);
}
// ---------------- UTILITY ----------------
function utilBase(build, o = {}) {
  const r = new THREE.Group(), P = {};
  P.item = G(r); build(P.item, P);
  return mk(r, P, Object.assign({ noAds: true, oneHand: true, muzzle: anchor(r, 0, 0, -.1), eject: anchor(r, 0, 0, 0), rh: anchor(r, 0, -.03, .03), lh: anchor(r, 0, 0, 0), lhRest: new V3(0, 0, 0) }, o));
}
export const UTIL_ITEMS = {
  medkit(g) { B(g, .15, .1, .06, M.white); B(g, .08, .024, .062, M.red); B(g, .024, .08, .062, M.red); B(g, .07, .014, .014, M.poly, 0, .06, 0); B(g, .152, .012, .062, M.gun, 0, -.04, 0); g.position.set(-.02, .04, -.04); },
  pad(g) { D(g, .09, .1, .025, M.gun); D(g, .07, .07, .027, M.poly); const t = new THREE.Mesh(new THREE.TorusGeometry(.065, .006, 6, 24), M.glowG); t.rotation.x = Math.PI / 2; t.position.y = .014; g.add(t); B(g, .02, .028, .05, M.glowG, 0, .0, 0); g.rotation.x = 1.1; g.position.set(0, .03, -.04); },
  c4(g) { B(g, .12, .04, .08, M.tan); B(g, .122, .042, .012, M.gun, 0, 0, -.02); B(g, .122, .042, .012, M.gun, 0, 0, .02); B(g, .03, .012, .02, M.glowR, .03, .025, 0); B(g, .004, .004, .07, M.red, -.03, .022, 0, 0, .3); B(g, .004, .004, .07, M.teal, -.02, .022, 0, 0, -.3); g.position.set(0, .03, -.04); },
  grenade(g) { const s = sphere(g, .035, M.olive); s.scale.set(1, 1.2, 1); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.035, .003, 6, 20), M.gun); t.rotation.x = Math.PI / 2; t.position.y = -.025 + i * .025; g.add(t); } D(g, .014, .016, .025, M.gunL, 0, .05, 0); B(g, .01, .06, .006, M.gunL, .018, .03, 0, 0, 0, -.2); const ring = new THREE.Mesh(new THREE.TorusGeometry(.012, .002, 6, 16), M.steel); ring.position.set(-.02, .06, 0); g.add(ring); g.position.set(0, .03, -.03); },
  flash(g) { D(g, .026, .026, .1, M.gunL); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; B(g, .008, .02, .004, M.poly, Math.cos(a) * .026, .02, Math.sin(a) * .026, 0, -a, 0); } D(g, .0265, .0265, .012, M.teal, 0, -.02, 0); D(g, .014, .016, .02, M.gun, 0, .06, 0); B(g, .008, .07, .006, M.gun, .02, .04, 0); g.position.set(0, .03, -.03); },
  smoke(g) { D(g, .027, .027, .11, std(0x6f7a5e, .2, .6)); D(g, .0275, .0275, .02, M.white, 0, .02, 0); D(g, .014, .016, .02, M.gun, 0, .065, 0); B(g, .008, .07, .006, M.gun, .02, .04, 0); g.position.set(0, .03, -.03); },
  horn(g) {
    const curve = new THREE.QuadraticBezierCurve3(new V3(.03, 0, .1), new V3(.1, .02, -.05), new V3(-.02, .03, -.2));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .016, 8), M.brass));
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(.055, .018, .1, 18, 1, true), M.brass); bell.material.side = THREE.DoubleSide;
    bell.position.set(-.04, .032, -.24); bell.rotation.set(-Math.PI / 2 - .1, 0, -.4); g.add(bell);
    C(g, .02, .02, .03, M.leather, .07, .01, 0); C(g, .009, .006, .03, M.gun, .03, 0, .115);
  },
  molotov(g, P) { D(g, .028, .03, .12, M.bottle); D(g, .011, .014, .05, M.bottle, 0, .085, 0); B(g, .03, .05, .02, M.rag, 0, .12, 0, 0, 0, .3); const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); f.scale.set(.07, .1, 1); f.position.set(0, .16, 0); g.add(f); if (P) P.flame = f; g.position.set(0, .02, -.03); },
  mine(g) { D(g, .075, .08, .03, M.olive); D(g, .05, .05, .034, M.gun); B(g, .01, .01, .01, M.glowR, 0, .02, .03); for (let i = 0; i < 3; i++) B(g, .004, .03, .004, M.steel, Math.cos(i * 2.1) * .02, .03, Math.sin(i * 2.1) * .02); g.rotation.x = 1.0; g.position.set(0, .03, -.04); },
};
function buildC4Util() {
  const m = utilBase(UTIL_ITEMS.c4);
  const det = G(m.root, 0, 0, -.02); B(det, .04, .085, .026, M.poly); B(det, .022, .01, .02, M.red, 0, .045, 0); D(det, .003, .003, .08, M.gun, -.012, .08, 0, 6);
  B(det, .008, .008, .004, M.glowR, .01, .03, -.014); det.visible = false; m.P.det = det;
  return m;
}

// ---------------- WEAPON SKINS: alternate guns of the same class ----------------
// Each variant is a different gun with the same handling: identical part keys (mag, bolt, slide, pump...)
// and anchors (grip, support hand, muzzle, mag well), so every reload / fire animation works unchanged.
M.ivory = phys(0xe8dcc0, 0, .4, .5, .2); M.glowC = new THREE.MeshBasicMaterial({ color: 0x5ff6ff }); M.pearl = phys(0xf2f4f6, .1, .3, .8, .1);
M.goldF = phys(0xd8a84a, 1, .22, .4, .2); M.ivory.envMapIntensity = M.pearl.envMapIntensity = .8; M.goldF.envMapIntensity = 1.1;
function holo(p, y, z, col = M.glowR) {
  B(p, .05, .016, .1, M.gun, 0, y - .04, z);
  B(p, .066, .008, .06, M.gun, 0, y + .03, z - .01); B(p, .008, .066, .06, M.gun, -.032, y, z - .01); B(p, .008, .066, .06, M.gun, .032, y, z - .01);
  B(p, .056, .056, .002, M.glass, 0, y, z - .03);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.008, .0009, 6, 28), col); ring.position.set(0, y, z - .032); p.add(ring); sphere(p, .0012, col, 0, y, z - .032);
}
function scope(p, y, z, len = .3, mat = M.poly, big = .036) {
  const sc = G(p, 0, y, z);
  C(sc, .021, .021, len, mat, 0, 0, 0, 24); C(sc, big, .023, .08, mat, 0, 0, -len / 2 - .03, 24); C(sc, big - .005, big - .005, .02, mat, 0, 0, -len / 2 - .08, 24);
  C(sc, .026, .03, .06, mat, 0, 0, len / 2, 24);
  C(sc, big - .003, big - .003, .004, M.glass, 0, 0, -len / 2 - .092, 24); C(sc, .024, .024, .004, M.glass, 0, 0, len / 2 + .032, 24);
  D(sc, .013, .013, .03, M.gunL, 0, .03, -.01, 16); D(sc, .013, .013, .03, M.gunL, .03, 0, -.01, 16).rotation.z = Math.PI / 2;
  B(p, .028, .045, .022, M.gun, 0, y - .04, z - len * .35); B(p, .028, .045, .022, M.gun, 0, y - .04, z + len * .3);
  return sc;
}
// sniper bolt: same rig as the stock rifle (rotate up, pull back, push, lock)
function snBolt(r, P, z, y = .05, knobMat = M.poly, len = .14, drop = 0) {
  const bolt = G(r, 0, y, z); C(bolt, .014, .014, len, M.chrome, 0, 0, 0, 12);
  const arm = G(bolt, 0, 0, .04); B(arm, .07, .012, .012, M.chrome, .035, -drop / 2, 0, 0, 0, drop ? -.5 : 0); sphere(arm, .016, knobMat, .072, -drop, 0);
  P.bolt = bolt; P.boltRest = bolt.position.clone(); P.knob = new V3(.072, -drop, .04);
}
function curvedMag(mag, mat, n = 4, w = .044, step = .045, bend = .12, x0 = 0) {
  for (let i = 0; i < n; i++) B(mag, w, step + .006, .078 - i * .002, mat, x0, -.02 - i * step, -i * i * .006, bend * i);
}

// ---- assault rifle ----
function buildAK() { // AK-47
  const r = new THREE.Group(), P = {};
  B(r, .064, .075, .36, M.gun, 0, .028, -.08); B(r, .06, .03, .34, M.gunL, 0, .078, -.08); B(r, .062, .012, .02, M.gun, 0, .066, .085);
  B(r, .072, .072, .22, M.wood, 0, .02, -.38); B(r, .046, .032, .2, M.wood, 0, .084, -.37); B(r, .074, .01, .06, M.gun, 0, .02, -.26);
  C(r, .012, .012, .34, M.gun, 0, .036, -.62); C(r, .009, .009, .26, M.gunL, 0, .07, -.57, 8);
  C(r, .019, .016, .06, M.gun, 0, .036, -.8); B(r, .02, .01, .03, M.gun, 0, .052, -.81);
  B(r, .03, .03, .03, M.gun, 0, .065, -.67); B(r, .008, .045, .008, M.gun, 0, .09, -.67);
  B(r, .03, .024, .05, M.gun, 0, .1, -.27); B(r, .01, .008, .01, M.gun, 0, .112, -.27);
  const st = G(r, 0, .0, .1); B(st, .048, .07, .32, M.wood, 0, -.02, .14, .14); B(st, .054, .12, .02, M.gun, 0, -.055, .3, .14);
  B(r, .04, .11, .055, M.wood, 0, -.085, .05, -.32); B(r, .008, .01, .07, M.gun, 0, -.035, -.0);
  B(r, .006, .028, .006, M.gunL, 0, -.025, -.005, .25); B(r, .026, .006, .09, M.gun, 0, -.05, -.02);
  B(r, .006, .02, .1, M.gunL, .034, .045, -.04); // safety lever
  const mag = G(r, 0, -.03, -.15); curvedMag(mag, M.orange, 4, .044, .042, .16);
  P.mag = mag; P.magRest = mag.position.clone();
  P.ch = B(r, .04, .014, .016, M.gunL, .045, .06, .02); P.chRest = P.ch.position.z;
  return mk(r, P, { sightY: .11, adsZ: .4, muzzle: anchor(r, 0, .036, -.84), eject: anchor(r, .04, .05, -.04), rh: anchor(r, 0, -.075, .06), lh: anchor(r, 0, -.025, -.4), lhRest: new V3(0, -.025, -.4), magBottom: new V3(0, -.2, -.24), ch: new V3(.03, .07, .02) });
}
function buildSCAR() { // SCAR-H
  const r = new THREE.Group(), P = {};
  B(r, .07, .07, .62, M.tan, 0, .05, -.2); B(r, .064, .06, .24, M.tan, 0, -.005, -.04); B(r, .05, .014, .58, M.gun, 0, .093, -.2);
  for (let i = 0; i < 14; i++) B(r, .056, .008, .014, M.gunL, 0, .102, -.46 + i * .04);
  for (const s of [-1, 1]) B(r, .006, .014, .24, M.gun, .037 * s, .04, -.4);
  C(r, .015, .015, .2, M.gun, 0, .045, -.6); C(r, .022, .02, .07, M.gun, 0, .045, -.72); for (let i = 0; i < 4; i++) B(r, .046, .004, .012, M.gunL, 0, .045, -.7 - i * .015);
  const st = G(r, 0, .02, .12); B(st, .05, .09, .26, M.tan, 0, 0, .12); B(st, .056, .03, .14, M.poly, 0, .055, .06); B(st, .06, .12, .025, M.poly, 0, -.01, .26);
  B(r, .044, .11, .058, M.poly, 0, -.085, .06, -.3); B(r, .008, .01, .07, M.gun, 0, -.04, -.0);
  B(r, .006, .028, .006, M.gunL, 0, -.03, .0, .25); B(r, .028, .006, .09, M.gun, 0, -.058, -.01);
  B(r, .03, .03, .05, M.poly, 0, -.01, -.42);
  const mag = G(r, 0, -.04, -.12); B(mag, .05, .15, .08, M.gun, 0, -.075, -.01, .08); B(mag, .052, .02, .086, M.poly, 0, -.15, -.02, .08);
  for (let i = 0; i < 3; i++) B(mag, .052, .006, .08, M.gunL, 0, -.04 - i * .035, -.01, .08);
  P.mag = mag; P.magRest = mag.position.clone();
  P.ch = B(r, .04, .016, .02, M.gun, -.05, .06, -.26); P.chRest = P.ch.position.z;
  holo(r, .145, -.08);
  return mk(r, P, { sightY: .145, adsZ: .38, muzzle: anchor(r, 0, .045, -.77), eject: anchor(r, .04, .05, -.04), rh: anchor(r, 0, -.075, .05), lh: anchor(r, 0, -.025, -.4), lhRest: new V3(0, -.025, -.4), magBottom: new V3(0, -.2, -.15), ch: new V3(-.05, .07, -.26) });
}

// ---- burst rifle ----
function buildFAMAS() { // FAMAS (bullpup, long carry handle)
  const r = new THREE.Group(), P = {};
  B(r, .074, .1, .56, M.poly, 0, .02, -.04); B(r, .076, .03, .4, M.gun, 0, -.03, -.1); B(r, .05, .02, .44, M.gun, 0, .08, -.08);
  // big carry handle with sights at both ends
  B(r, .03, .02, .5, M.poly, 0, .145, -.1); B(r, .03, .07, .03, M.poly, 0, .11, -.33); B(r, .03, .07, .03, M.poly, 0, .11, .13);
  B(r, .02, .024, .03, M.gun, 0, .165, -.34); B(r, .006, .012, .006, M.gun, 0, .182, -.34); B(r, .03, .02, .03, M.gun, 0, .165, .12);
  for (let i = 0; i < 6; i++) B(r, .078, .05, .01, M.gunL, 0, .02, -.22 - i * .03);
  C(r, .014, .014, .16, M.gun, 0, .03, -.42); C(r, .022, .02, .06, M.gunL, 0, .03, -.5); for (let i = 0; i < 4; i++) B(r, .046, .005, .01, M.gun, 0, .03, -.48 - i * .014);
  for (const s of [-1, 1]) { B(r, .008, .008, .26, M.gunL, .042 * s, -.0, -.26); B(r, .014, .014, .02, M.gun, .042 * s, -.0, -.4); }
  B(r, .068, .13, .03, M.poly, 0, -.005, .245); B(r, .07, .02, .06, M.gun, 0, -.065, .22);
  B(r, .042, .11, .055, M.poly, 0, -.1, -.08, -.3); B(r, .05, .03, .17, M.poly, 0, -.07, -.1); B(r, .008, .01, .07, M.gun, 0, -.045, -.14);
  const mag = G(r, 0, -.04, .1); B(mag, .044, .14, .07, M.gun, 0, -.07, 0, .1); B(mag, .046, .02, .075, M.poly, 0, -.14, -.008, .1);
  P.mag = mag; P.magRest = mag.position.clone();
  P.ch = B(r, .02, .02, .03, M.gunL, 0, .105, -.18); P.chRest = P.ch.position.z;
  return mk(r, P, { sightY: .18, adsZ: .36, muzzle: anchor(r, 0, .03, -.54), eject: anchor(r, .045, .04, .06), rh: anchor(r, 0, -.09, -.07), lh: anchor(r, 0, -.06, -.3), lhRest: new V3(0, -.06, -.3), magBottom: new V3(0, -.19, .1), ch: new V3(0, .1, -.18) });
}
function buildM16() { // M16A4 (classic carry-handle rifle)
  const r = new THREE.Group(), P = {};
  B(r, .068, .08, .34, M.gun, 0, .03, -.08); B(r, .064, .06, .2, M.gun, 0, -.025, -.05);
  C(r, .036, .034, .3, M.poly, 0, .035, -.4, 16); for (let i = 0; i < 7; i++) C(r, .037, .037, .008, M.gun, 0, .035, -.28 - i * .035, 16);
  C(r, .04, .04, .02, M.gun, 0, .035, -.25, 16);
  C(r, .012, .012, .3, M.gun, 0, .04, -.68); C(r, .016, .016, .05, M.gunL, 0, .04, -.84);
  B(r, .02, .06, .03, M.gun, 0, .08, -.58); B(r, .006, .028, .006, M.gun, 0, .125, -.58);
  B(r, .028, .022, .26, M.gun, 0, .1, -.08); B(r, .026, .04, .03, M.gun, 0, .125, .04); B(r, .006, .014, .01, M.gunL, 0, .148, .04);
  const st = G(r, 0, .02, .1); B(st, .055, .08, .3, M.poly, 0, -.01, .15, .08); B(st, .058, .11, .02, M.gun, 0, -.03, .3, .08);
  B(r, .042, .11, .058, M.poly, 0, -.09, .05, -.35); B(r, .008, .01, .07, M.gun, 0, -.06, -.02);
  B(r, .006, .028, .006, M.gunL, 0, -.03, -.005, .25); B(r, .028, .006, .09, M.gun, 0, -.058, -.02);
  B(r, .03, .012, .012, M.gunL, -.035, .02, -.15); B(r, .004, .016, .02, M.gunL, .036, .04, .0);
  const mag = G(r, 0, -.05, -.13); B(mag, .046, .14, .07, M.gunL, 0, -.07, -.01, .14); B(mag, .049, .016, .076, M.gun, 0, -.143, -.02, .14);
  P.mag = mag; P.magRest = mag.position.clone();
  P.ch = B(r, .04, .012, .02, M.gunL, 0, .07, .1); P.chRest = P.ch.position.z;
  return mk(r, P, { sightY: .145, adsZ: .4, muzzle: anchor(r, 0, .04, -.87), eject: anchor(r, .04, .045, -.04), rh: anchor(r, 0, -.075, .05), lh: anchor(r, 0, -.0, -.4), lhRest: new V3(0, -.0, -.4), magBottom: new V3(0, -.2, -.17), ch: new V3(-.02, .08, .1) });
}

// ---- sniper ----
function buildAWM() { // AWM (thumbhole stock, fluted barrel)
  const r = new THREE.Group(), P = {};
  B(r, .068, .07, .32, M.gun, 0, .03, -.02);
  B(r, .08, .09, .46, M.olive, 0, -.02, -.28); B(r, .082, .02, .3, M.gun, 0, -.06, -.12);
  C(r, .016, .014, .64, M.gun, 0, .035, -.8); for (let i = 0; i < 4; i++) B(r, .004, .02, .5, M.gunL, 0, .035, -.76, 0, 0, i * Math.PI / 4);
  const brake = G(r, 0, .035, -1.14); C(brake, .026, .026, .09, M.gun, 0, 0, 0, 14); for (let i = 0; i < 3; i++) B(brake, .056, .018, .01, M.gunL, 0, 0, -.03 + i * .025);
  const st = G(r, 0, -.02, .16); B(st, .06, .05, .32, M.olive, 0, .045, .1); B(st, .06, .06, .3, M.olive, 0, -.06, .12, .1); B(st, .06, .14, .04, M.olive, 0, -.01, .24); B(st, .064, .14, .02, M.poly, 0, -.01, .27);
  B(st, .03, .03, .14, M.gun, 0, -.09, .2);
  B(r, .046, .1, .055, M.olive, 0, -.09, .1, -.15); B(r, .008, .01, .07, M.gun, 0, -.035, .04);
  B(r, .006, .028, .006, M.gunL, 0, -.02, .05, .25); B(r, .026, .006, .08, M.gun, 0, -.045, .045);
  for (const s of [-1, 1]) B(r, .012, .012, .2, M.gun, .02 * s, -.08, -.56, -.1);
  const mag = G(r, 0, -.03, -.06); B(mag, .052, .08, .09, M.gun, 0, -.04, 0); P.mag = mag; P.magRest = mag.position.clone();
  scope(r, .125, -.06, .32, M.gun, .04);
  snBolt(r, P, .06);
  return mk(r, P, { sightY: .125, adsZ: .2, muzzle: anchor(r, 0, .035, -1.2), eject: anchor(r, .04, .05, .02), rh: anchor(r, 0, -.08, .11), rhRest: new V3(0, -.08, .11), lh: anchor(r, 0, -.05, -.4), lhRest: new V3(0, -.05, -.4), magBottom: new V3(0, -.11, -.06) });
}
function buildMosin() { // Mosin-Nagant (wood, bent bolt, long barrel)
  const r = new THREE.Group(), P = {};
  B(r, .056, .06, .28, M.gun, 0, .035, -.02);
  B(r, .07, .07, .74, M.wood, 0, -.01, -.42); B(r, .05, .03, .5, M.wood, 0, .045, -.5);
  for (const z of [-.3, -.62]) B(r, .074, .076, .02, M.gun, 0, .0, z);
  C(r, .012, .01, .42, M.gun, 0, .035, -.98); B(r, .008, .03, .012, M.gun, 0, .055, -1.17); C(r, .006, .006, .5, M.gunL, 0, -.025, -.9, 8);
  const st = G(r, 0, -.03, .12); B(st, .06, .08, .34, M.wood, 0, -.025, .14, .2); B(st, .062, .14, .02, M.gun, 0, -.06, .31, .2);
  B(r, .05, .1, .06, M.wood, 0, -.075, .08, -.2); B(r, .006, .028, .006, M.gunL, 0, -.02, .05, .25); B(r, .026, .006, .08, M.gun, 0, -.045, .045);
  const mag = G(r, 0, -.03, -.06); B(mag, .05, .06, .09, M.gun, 0, -.03, 0); P.mag = mag; P.magRest = mag.position.clone();
  scope(r, .12, -.04, .26, M.gun, .03);
  snBolt(r, P, .06, .05, M.gun, .14, .03);
  return mk(r, P, { sightY: .12, adsZ: .2, muzzle: anchor(r, 0, .035, -1.2), eject: anchor(r, .04, .05, .02), rh: anchor(r, 0, -.08, .11), rhRest: new V3(0, -.08, .11), lh: anchor(r, 0, -.05, -.4), lhRest: new V3(0, -.05, -.4), magBottom: new V3(0, -.1, -.06) });
}
function buildLightPitty() { // "라이트 피티": original sleek energy-sniper, pearl shell + glowing cells
  const r = new THREE.Group(), P = {};
  B(r, .066, .08, .36, M.pearl, 0, .03, -.02); B(r, .07, .05, .62, M.pearl, 0, .0, -.4); B(r, .072, .01, .58, M.glowC, 0, .03, -.4);
  for (let i = 0; i < 5; i++) B(r, .074, .018, .03, M.gun, 0, -.01, -.2 - i * .09);
  C(r, .018, .014, .5, M.gun, 0, .045, -.86); for (let i = 0; i < 4; i++) C(r, .022, .022, .012, M.glowC, 0, .045, -.72 - i * .08, 14);
  const brake = G(r, 0, .045, -1.12); C(brake, .03, .024, .07, M.pearl, 0, 0, 0, 6); C(brake, .031, .031, .006, M.glowC, 0, 0, .02, 6);
  const st = G(r, 0, -.01, .16); B(st, .056, .04, .3, M.pearl, 0, .05, .1); B(st, .05, .05, .3, M.gun, 0, -.04, .1, .12); B(st, .06, .16, .03, M.pearl, 0, .0, .26); B(st, .062, .01, .26, M.glowC, 0, .074, .1);
  B(r, .044, .1, .055, M.gun, 0, -.09, .1, -.25); B(r, .008, .01, .07, M.gun, 0, -.035, .04);
  B(r, .006, .028, .006, M.glowC, 0, -.02, .05, .25); B(r, .026, .006, .08, M.pearl, 0, -.045, .045);
  const mag = G(r, 0, -.03, -.06); B(mag, .05, .07, .09, M.pearl, 0, -.035, 0); B(mag, .052, .012, .06, M.glowC, 0, -.04, 0); P.mag = mag; P.magRest = mag.position.clone();
  const sc = scope(r, .125, -.06, .3, M.pearl, .036); C(sc, .022, .022, .01, M.glowC, 0, 0, -.06, 24); C(sc, .022, .022, .01, M.glowC, 0, 0, .06, 24);
  snBolt(r, P, .06, .05, M.glowC);
  return mk(r, P, { sightY: .125, adsZ: .2, muzzle: anchor(r, 0, .045, -1.17), eject: anchor(r, .04, .05, .02), rh: anchor(r, 0, -.08, .11), rhRest: new V3(0, -.08, .11), lh: anchor(r, 0, -.03, -.4), lhRest: new V3(0, -.03, -.4), magBottom: new V3(0, -.1, -.06) });
}

// ---- shotgun ----
function sgShell(P) { const sh = new THREE.Group(); C(sh, .011, .011, .045, M.shellRed, 0, 0, -.01, 10); C(sh, .0115, .0115, .016, M.brass, 0, 0, .02, 10); sh.visible = false; P.shell = sh; return sh; }
function buildSPAS() { // SPAS-12 (heat shield, folding stock)
  const r = new THREE.Group(), P = {};
  B(r, .072, .11, .3, M.gun, 0, .02, -.02); B(r, .074, .02, .12, M.gunL, 0, .03, -.03);
  C(r, .026, .026, .42, M.gun, 0, .058, -.4, 16); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) sphere(r, .006, M.poly, .024 * s, .062, -.24 - i * .06);
  C(r, .019, .019, .1, M.gun, 0, .055, -.66); C(r, .023, .021, .03, M.gunL, 0, .055, -.72);
  C(r, .018, .018, .5, M.gun, 0, .0, -.4); C(r, .021, .021, .02, M.gunL, 0, 0, -.65);
  const pump = G(r, 0, 0, -.34); B(pump, .08, .074, .2, M.poly, 0, -.005, 0); for (let i = 0; i < 8; i++) B(pump, .084, .008, .2, M.gun, 0, -.04 + i * .01, 0, 0, 0, 0);
  P.pump = pump; P.pumpRest = pump.position.z;
  const st = G(r, 0, .03, .14); B(st, .012, .012, .3, M.gun, .03, .03, .14); B(st, .012, .012, .3, M.gun, -.03, .03, .14); B(st, .072, .1, .02, M.gun, 0, -.0, .3); B(st, .07, .06, .02, M.gun, 0, -.07, .27, .6);
  B(r, .046, .12, .06, M.poly, 0, -.09, .08, -.3); B(r, .008, .01, .07, M.gun, 0, -.04, .0);
  sphere(r, .005, M.glowO, 0, .09, -.7);
  B(r, .006, .028, .006, M.gunL, 0, -.03, .01, .25); B(r, .026, .006, .08, M.gun, 0, -.055, .0);
  r.add(sgShell(P));
  return mk(r, P, { sightY: .09, adsZ: .5, muzzle: anchor(r, 0, .055, -.74), eject: anchor(r, .04, .03, -.02), rh: anchor(r, 0, -.08, .08), lh: anchor(r, 0, -.04, -.34), lhRest: new V3(0, -.04, -.34), port: new V3(0, -.03, -.04) });
}
function buildKSG() { // KSG-style bullpup pump (twin tubes)
  const r = new THREE.Group(), P = {};
  B(r, .074, .13, .52, M.poly, 0, .0, .06); B(r, .05, .02, .5, M.gun, 0, .075, -.0);
  for (let i = 0; i < 12; i++) B(r, .054, .008, .014, M.gunL, 0, .088, -.22 + i * .04);
  C(r, .018, .018, .5, M.gun, 0, .045, -.44); C(r, .023, .021, .04, M.gunL, 0, .045, -.7);
  for (const s of [-1, 1]) { C(r, .017, .017, .56, M.gun, .02 * s, -.0, -.36); }
  const pump = G(r, 0, -.005, -.4); B(pump, .086, .07, .18, M.poly, 0, -.005, 0); B(pump, .03, .1, .04, M.poly, 0, -.07, -.05, .2); for (let i = 0; i < 5; i++) B(pump, .09, .072, .006, M.gun, 0, -.005, -.06 + i * .03);
  P.pump = pump; P.pumpRest = pump.position.z;
  B(r, .072, .14, .03, M.gun, 0, -.0, .33);
  B(r, .044, .12, .058, M.poly, 0, -.11, .08, -.3); B(r, .06, .03, .15, M.poly, 0, -.07, .06); B(r, .008, .01, .07, M.gun, 0, -.05, .02);
  B(r, .008, .03, .03, M.gun, 0, .1, -.18); B(r, .03, .03, .03, M.gun, 0, .1, .2); sphere(r, .004, M.glowG, 0, .117, -.18);
  r.add(sgShell(P));
  return mk(r, P, { sightY: .115, adsZ: .5, muzzle: anchor(r, 0, .045, -.72), eject: anchor(r, .04, -.04, .22), rh: anchor(r, 0, -.09, .08), lh: anchor(r, 0, -.04, -.4), lhRest: new V3(0, -.04, -.4), port: new V3(0, -.08, .22) });
}

// ---- pistol ----
function buildDeagle() { // Desert Eagle
  const r = new THREE.Group(), P = {};
  const sl = G(r, 0, .035, -.07); B(sl, .04, .044, .24, M.steel); B(sl, .02, .012, .24, M.gunL, 0, .028, 0);
  for (let i = 0; i < 6; i++) B(sl, .042, .032, .004, M.gun, 0, -.002, .08 + i * .008);
  B(sl, .006, .012, .008, M.gun, 0, .036, -.11); B(sl, .024, .01, .008, M.gun, 0, .036, .11);
  B(sl, .042, .008, .2, M.gun, 0, -.015, -.01);
  P.slide = sl; P.slideRest = sl.position.z;
  B(r, .036, .03, .2, M.steel, 0, -.005, -.06); B(r, .028, .016, .08, M.gun, 0, -.025, -.12);
  B(r, .036, .11, .05, M.poly, 0, -.07, .035, -.22); for (let i = 0; i < 5; i++) B(r, .038, .006, .04, M.gun, 0, -.03 - i * .02, .04 + i * .004, -.22);
  B(r, .008, .012, .05, M.gun, 0, -.034, -.03); B(r, .005, .024, .005, M.gunL, 0, -.028, -.03, .25); B(r, .028, .005, .06, M.steel, 0, -.05, -.04);
  B(r, .012, .02, .012, M.gun, 0, .05, .06);
  const mag = G(r, 0, -.07, .035); B(mag, .03, .02, .046, M.gun, 0, -.055, .012, -.22); P.mag = mag; P.magRest = mag.position.clone();
  return mk(r, P, { sightY: .078, adsZ: .4, muzzle: anchor(r, 0, .035, -.2), eject: anchor(r, .022, .05, -.04), rh: anchor(r, 0, -.065, .04), lh: anchor(r, -.012, -.085, .045), lhRest: new V3(-.012, -.085, .045), magBottom: new V3(0, -.13, .05), ch: new V3(-.03, .04, .02) });
}
function build1911() { // M1911 (steel, wood grips)
  const r = new THREE.Group(), P = {};
  const sl = G(r, 0, .03, -.065); B(sl, .03, .032, .21, M.steel); for (let i = 0; i < 7; i++) B(sl, .032, .026, .003, M.gunL, 0, 0, .06 + i * .007);
  B(sl, .004, .008, .006, M.gun, 0, .02, -.095); B(sl, .02, .008, .006, M.gun, 0, .02, .095);
  P.slide = sl; P.slideRest = sl.position.z;
  C(r, .008, .008, .02, M.gunL, 0, .03, -.175, 10);
  B(r, .028, .022, .18, M.steel, 0, .0, -.06); B(r, .01, .02, .016, M.gun, 0, .045, .05);
  B(r, .03, .1, .044, M.steel, 0, -.06, .03, -.22); for (const s of [-1, 1]) B(r, .004, .08, .036, M.wood, .017 * s, -.06, .03, -.22);
  B(r, .006, .01, .05, M.gun, 0, -.026, -.02); B(r, .005, .022, .005, M.gunL, 0, -.022, -.03, .25); B(r, .026, .005, .055, M.steel, 0, -.038, -.04);
  const mag = G(r, 0, -.06, .03); B(mag, .026, .02, .04, M.gunL, 0, -.05, .01, -.22); P.mag = mag; P.magRest = mag.position.clone();
  return mk(r, P, { sightY: .054, adsZ: .38, muzzle: anchor(r, 0, .03, -.19), eject: anchor(r, .02, .045, -.04), rh: anchor(r, 0, -.06, .035), lh: anchor(r, -.012, -.08, .04), lhRest: new V3(-.012, -.08, .04), magBottom: new V3(0, -.12, .045), ch: new V3(-.03, .035, .02) });
}

// ---- SMG ----
function buildMP5() { // MP5 (curved mag ahead of grip, drum rear sight)
  const r = new THREE.Group(), P = {};
  B(r, .05, .066, .3, M.gun, 0, .025, -.06); C(r, .02, .02, .2, M.gun, 0, .07, -.12, 12); B(r, .046, .02, .3, M.gun, 0, .05, -.06);
  B(r, .06, .07, .14, M.poly, 0, .015, -.27); C(r, .01, .01, .06, M.gun, 0, .03, -.36, 10); for (let i = 0; i < 3; i++) C(r, .012, .012, .006, M.gunL, 0, .03, -.38 - i * .01, 10);
  B(r, .012, .04, .014, M.gun, 0, .09, -.19); C(r, .014, .014, .03, M.gunL, 0, .095, .06, 12).rotation.y = Math.PI / 2;
  B(r, .04, .1, .05, M.poly, 0, -.065, .07, -.25); B(r, .05, .03, .12, M.poly, 0, -.03, .05); B(r, .006, .02, .006, M.gunL, 0, -.03, .02, .25);
  B(r, .05, .06, .22, M.poly, 0, .02, .2); B(r, .054, .09, .02, M.gun, 0, .01, .31);
  const mag = G(r, 0, -.02, -.1); curvedMag(mag, M.gunL, 4, .028, .038, .14);
  P.mag = mag; P.magRest = mag.position.clone();
  P.ch = B(r, .012, .03, .014, M.gunL, -.03, .07, -.2); P.chRest = P.ch.position.z;
  return mk(r, P, { sightY: .095, adsZ: .38, muzzle: anchor(r, 0, .03, -.41), eject: anchor(r, .03, .04, -.04), rh: anchor(r, 0, -.06, .07), lh: anchor(r, 0, -.01, -.26), lhRest: new V3(0, -.01, -.26), magBottom: new V3(0, -.18, -.14), ch: new V3(-.03, .075, -.2) });
}
function buildMAC10() { // MAC-10 with suppressor
  const r = new THREE.Group(), P = {};
  B(r, .05, .07, .2, M.gun, 0, .02, -.04); B(r, .052, .012, .18, M.gunL, 0, .058, -.04);
  C(r, .026, .026, .22, M.poly, 0, .025, -.25, 16); for (let i = 0; i < 6; i++) C(r, .027, .027, .006, M.gun, 0, .025, -.17 - i * .03, 16);
  B(r, .036, .1, .05, M.gun, 0, -.065, .02, -.05);
  const mag = G(r, 0, -.1, .02); B(mag, .028, .15, .034, M.gunL, 0, -.05, 0, -.05); P.mag = mag; P.magRest = mag.position.clone();
  B(r, .008, .008, .18, M.gun, -.024, .0, .13); B(r, .008, .008, .18, M.gun, .024, .0, .13); B(r, .056, .04, .008, M.gun, 0, -.0, .22);
  B(r, .004, .02, .006, M.gun, 0, .075, -.12); B(r, .02, .02, .006, M.gun, 0, .075, .04);
  B(r, .02, .02, .01, M.leather, 0, -.03, -.13); 
  P.ch = B(r, .016, .016, .02, M.gunL, 0, .07, -.08); P.chRest = P.ch.position.z;
  return mk(r, P, { sightY: .083, adsZ: .38, muzzle: anchor(r, 0, .025, -.37), eject: anchor(r, .03, .04, -.04), rh: anchor(r, 0, -.06, .03), lh: anchor(r, 0, -.0, -.2), lhRest: new V3(0, -.0, -.2), magBottom: new V3(0, -.2, .02), ch: new V3(-.02, .08, -.08) });
}

// ---- revolver ----
function revCyl(r, P, rad = .025, len = .058, mat = M.gun) {
  const cyl = G(r, 0, .022, -.005); C(cyl, rad, rad, len, mat, 0, 0, 0, 16);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; C(cyl, .006, .006, len + .002, M.brass, Math.cos(a) * rad * .6, Math.sin(a) * rad * .6, .002, 8); }
  P.cyl = cyl; P.cylRest = cyl.position.clone();
}
function buildSAA() { // single-action army: long thin barrel, ivory grips
  const r = new THREE.Group(), P = {};
  B(r, .03, .052, .1, M.steel, 0, .02, 0); C(r, .011, .011, .25, M.steel, 0, .038, -.17, 12); C(r, .007, .007, .17, M.gunL, 0, .018, -.12, 8);
  B(r, .004, .014, .01, M.steel, 0, .052, -.29); B(r, .016, .01, .016, M.steel, 0, .05, .045);
  revCyl(r, P, .023, .055, M.steel);
  P.ham = B(r, .01, .034, .014, M.steel, 0, .052, .056); P.ham.geometry.translate(0, .012, 0);
  B(r, .03, .1, .044, M.ivory, 0, -.045, .065, -.5); B(r, .032, .012, .046, M.steel, 0, -.095, .09, -.5);
  B(r, .006, .012, .05, M.steel, 0, -.02, .01);
  return mk(r, P, { sightY: .066, adsZ: .38, muzzle: anchor(r, 0, .038, -.3), eject: anchor(r, 0, .022, 0), rh: anchor(r, 0, -.045, .065), lh: anchor(r, -.012, -.065, .07), lhRest: new V3(-.012, -.065, .07) });
}
function buildAnaconda() { // heavy magnum: vent rib, full underlug, chrome
  const r = new THREE.Group(), P = {};
  B(r, .034, .058, .11, M.chrome, 0, .02, 0);
  B(r, .026, .034, .24, M.chrome, 0, .036, -.17); B(r, .026, .03, .22, M.chrome, 0, .01, -.16);
  B(r, .012, .012, .24, M.chrome, 0, .059, -.17); for (let i = 0; i < 6; i++) B(r, .013, .006, .012, M.gun, 0, .06, -.08 - i * .035);
  B(r, .006, .016, .014, M.gun, 0, .07, -.28); sphere(r, .0024, M.glowR, 0, .075, -.284); B(r, .02, .01, .02, M.gun, 0, .066, .04);
  revCyl(r, P, .027, .06, M.chrome);
  P.ham = B(r, .01, .03, .014, M.chrome, 0, .055, .056); P.ham.geometry.translate(0, .01, 0);
  B(r, .034, .11, .05, M.poly, 0, -.05, .065, -.35); for (let i = 0; i < 4; i++) B(r, .036, .006, .046, M.gun, 0, -.02 - i * .022, .058 + i * .008, -.35);
  B(r, .006, .012, .05, M.gun, 0, -.02, .01);
  return mk(r, P, { sightY: .078, adsZ: .38, muzzle: anchor(r, 0, .036, -.29), eject: anchor(r, 0, .022, 0), rh: anchor(r, 0, -.045, .065), lh: anchor(r, -.012, -.065, .07), lhRest: new V3(-.012, -.065, .07) });
}

// ---- shorty ----
function buildOverUnder() { // engraved over-under, gold inlay
  const r = new THREE.Group(), P = {};
  B(r, .044, .06, .09, M.steel, 0, .012, 0); for (const s of [-1, 1]) B(r, .002, .04, .06, M.goldF, .023 * s, .012, 0);
  B(r, .036, .1, .05, M.wood, 0, -.055, .055, -.4); B(r, .006, .012, .05, M.gun, 0, -.02, .02);
  const brl = G(r, 0, .02, -.045);
  C(brl, .015, .015, .24, M.gun, 0, .02, -.12, 14); C(brl, .015, .015, .24, M.gun, 0, -.01, -.12, 14);
  B(brl, .008, .006, .24, M.gunL, 0, .037, -.12); B(brl, .04, .03, .12, M.wood, 0, -.03, -.08);
  sphere(brl, .004, M.goldF, 0, .044, -.235);
  P.brl = brl;
  const sh = G(r); for (const y of [-.015, .015]) { C(sh, .012, .012, .05, M.shellRed, 0, y, 0, 10); C(sh, .0125, .0125, .012, M.brass, 0, y, .025, 10); } sh.visible = false; P.shells = sh;
  return mk(r, P, { sightY: .068, adsZ: .4, muzzle: anchor(r, 0, .04, -.29), eject: anchor(r, 0, .03, -.05), rh: anchor(r, 0, -.055, .06), lh: anchor(r, 0, -.015, -.12), lhRest: new V3(0, -.015, -.12) });
}

// weapon id -> { skin id: builder }
export const VARIANTS = {
  ar: { ak47: buildAK, scarh: buildSCAR },
  br: { famas: buildFAMAS, m16a4: buildM16 },
  sn: { awm: buildAWM, mosin: buildMosin, lightpitty: buildLightPitty },
  sg: { spas12: buildSPAS, ksg: buildKSG },
  pistol: { deagle: buildDeagle, m1911: build1911 },
  uzi: { mp5: buildMP5, mac10: buildMAC10 },
  revolver: { saa: buildSAA, anaconda: buildAnaconda },
  shorty: { overunder: buildOverUnder },
};

export const BUILD = {
  ar: buildAR, sg: buildSG, br: buildBR, sn: buildSN, bw: buildBW, rp: buildRP, gb: buildGB,
  pistol: buildPistol, uzi: buildUzi, revolver: buildRevolver, shorty: buildShorty, daggers: buildDaggers, sling: buildSling,
  fists: buildFists, knife: buildKnife, hammer: buildHammer, saw: buildSaw, scythe: buildScythe,
  medkit: () => utilBase(UTIL_ITEMS.medkit), pad: () => utilBase(UTIL_ITEMS.pad), c4: buildC4Util, grenade: () => utilBase(UTIL_ITEMS.grenade),
  flash: () => utilBase(UTIL_ITEMS.flash), smoke: () => utilBase(UTIL_ITEMS.smoke), horn: () => { const m = utilBase(UTIL_ITEMS.horn); m.rh.position.set(.07, -.02, 0); return m; },
  molotov: () => utilBase(UTIL_ITEMS.molotov), mine: () => utilBase(UTIL_ITEMS.mine),
  mg: buildMG, ft: buildFT, xb: buildXB, flare: buildFlare, katana: buildKatana, bat: buildBat,
  warp: buildWarp, dual: buildDual, spear: buildSpear, iceray: () => utilBase(iceRayItem),
};
// world model for thrown things (fresh group)
export function thrownModel(kind) {
  const g = new THREE.Group();
  if (kind === 'dagger') { const k = kunai(g); k.scale.setScalar(1.6); return g; }
  if (kind === 'pebble') return pebbleModel();
  const fn = UTIL_ITEMS[kind]; const inner = G(g); fn(inner, null); inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.scale.setScalar(1.6);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------- BOT ----------------
const CAPG = {};
function capsule(p, r, len, m, x = 0, y = 0, z = 0) { const k = r + ':' + len; const g = CAPG[k] || (CAPG[k] = new THREE.CapsuleGeometry(r, len, 4, 12)); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; }
function limb(p, a, b, r, m) { const d = new V3().subVectors(b, a), L = d.length(); const o = capsule(p, r, Math.max(.01, L - r), m); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); return o; }
const BOT_LIMB_UP = (() => { const g = new THREE.BoxGeometry(.12, 1, .12); g.translate(0, .5, 0); return g; })();
const BOT_LIMB_FO = (() => { const g = new THREE.BoxGeometry(.105, 1, .105); g.translate(0, .5, 0); return g; })();
const BOT_JOINT = new THREE.BoxGeometry(.12, .12, .12);
const BOT_PAD = (() => { const g = new THREE.BoxGeometry(.11, .1, .2); g.translate(0, .02, .05); return g; })();
// ---------- people (story mode): same rig as buildBot so main.js animates them the same way ----------
const HMAT = {};
function hm(col, rough = .8, extra) { const k = col + ':' + rough + (extra ? ':' + extra : ''); return HMAT[k] || (HMAT[k] = new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: 0, ...(extra === 'wet' ? { roughness: .35 } : {}) })); }
const HUMAN_PAD = (() => { const g = new THREE.BoxGeometry(.15, .12, .17); g.translate(0, -.01, 0); return g; })();
const HEAD_GEO = (() => { const g = new THREE.SphereGeometry(.118, 14, 12); g.scale(1, 1.16, 1.06); return g; })();
const HAIR_GEO = (() => { const g = new THREE.SphereGeometry(.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * .56); g.scale(1, 1.12, 1.1); return g; })();
export const OUTFITS = {
  boyUniform: { top: 0x1f2a44, shirt: 0xeef0f2, tie: 0x8a1f2a, pants: 0x464a52, shoe: 0x1a1512, hair: 0x15110e, style: 'short' },
  girlUniform: { top: 0x1f2a44, shirt: 0xeef0f2, tie: 0x8a1f2a, skirt: 0x2f3e52, sock: 0xe8e8ea, shoe: 0x1a1512, hair: 0x2a1c14, style: 'pony' },
  hoodie: { top: 0x6f747d, hood: true, shirt: 0x6f747d, pants: 0x23262c, shoe: 0xdedede, hair: 0x1d1612, style: 'messy' },
  cardigan: { top: 0xc4ad84, shirt: 0xeef0f2, tie: 0x2a3a6a, skirt: 0x2f3e52, sock: 0x1e1e22, shoe: 0x2a1a12, hair: 0x0f0c0a, style: 'bob' },
  pe: { top: 0x2a4a8a, stripe: 0xf0f0f0, pants: 0x2a4a8a, shoe: 0xe0e0e0, hair: 0x1a1410, style: 'short', sleeves: 'long' },
  teacher: { top: 0x9cb4cc, shirt: 0x9cb4cc, tie: 0x3a2a4a, pants: 0x3a3630, shoe: 0x1a1210, hair: 0x3a3634, style: 'short', glasses: true },
  cook: { top: 0xe8e6e0, apron: 0xf4f4f0, pants: 0x3a3a3a, shoe: 0x2a2a2a, hair: 0x2a2018, style: 'cap' },
  janitor: { top: 0x55604e, pants: 0x55604e, shoe: 0x2a2014, hair: 0x6a6660, style: 'short' },
  guard: { top: 0x1c1f26, shirt: 0x1c1f26, pants: 0x7a6a4c, shoe: 0x141210, hair: 0x000000, style: 'bald', badge: true },
};
export function buildHuman(o = {}) {
  const fit = { ...OUTFITS[o.outfit || 'boyUniform'], ...(o.over || {}) }, Z = !!o.zombie;
  const skin = hm(o.skin ?? (Z ? 0x9aa48a : 0xe3bc96), Z ? .55 : .7), top = hm(fit.top, .85).clone(), pants = hm(fit.pants ?? fit.skirt ?? 0x333333, .9).clone(); // own copies: hit flashes tint them
  const shirt = hm(fit.shirt ?? fit.top, .8), shoe = hm(fit.shoe, .6), hair = hm(fit.hair, .95), dark = hm(0x16100e, .9);
  const blood = hm(0x4a0a08, .35, 'wet'), blood2 = hm(0x6a120e, .4, 'wet');
  const eye = new THREE.MeshBasicMaterial({ color: Z ? 0xc9b060 : 0x1a1410 });
  const g = new THREE.Group();
  // hips + legs
  const hips = G(g, 0, .95, 0);
  B(hips, .32, .18, .2, fit.skirt ? shirt : pants, 0, 0, 0);
  if (fit.skirt) { const sk = D(hips, .17, .26, .3, hm(fit.skirt, .9), 0, -.08, 0, 12); sk.scale.z = .82; }
  else B(hips, .33, .04, .21, hm(0x1a1612, .6), 0, .08, 0);
  const legs = [], knees = [];
  const legM = fit.skirt ? skin : pants, shinM = fit.skirt ? hm(fit.sock, .9) : pants;
  for (const sd of [-1, 1]) {
    const hip = G(g, sd * .09, .9, 0);
    B(hip, .135, .42, .15, legM, 0, -.2, 0);
    const knee = G(hip, 0, -.4, 0);
    B(knee, .12, .4, .13, shinM, 0, -.2, 0);
    B(knee, .125, .08, .26, shoe, 0, -.42, -.045); B(knee, .128, .02, .27, hm(0xd8d4cc, .8), 0, -.455, -.045);
    if (Z && sd === 1) B(knee, .124, .1, .135, blood, 0, -.12, -.005);
    legs.push(hip); knees.push(knee);
  }
  // torso
  const torso = G(g, 0, 1.0, 0);
  B(torso, .31, .26, .19, fit.apron ? hm(fit.apron) : top, 0, .12, 0);
  const chest = B(torso, .39, .34, .22, top, 0, .4, 0);
  if (fit.shirt && fit.shirt !== fit.top) { B(torso, .1, .3, .01, shirt, 0, .43, -.111); B(torso, .16, .05, .2, shirt, 0, .6, 0); }
  if (fit.tie) { B(torso, .04, .26, .012, hm(fit.tie, .6), 0, .42, -.119); B(torso, .05, .04, .014, hm(fit.tie, .6), 0, .56, -.12); }
  if (fit.stripe) for (const sd of [-1, 1]) { B(torso, .02, .6, .23, hm(fit.stripe), sd * .19, .27, 0); }
  if (fit.apron) B(torso, .3, .55, .012, hm(fit.apron), 0, .28, -.12);
  if (fit.hood) { B(torso, .3, .1, .15, top, 0, .6, .09); B(torso, .04, .14, .01, hm(0xdedede), .05, .45, -.115); B(torso, .04, .14, .01, hm(0xdedede), -.05, .45, -.115); B(torso, .22, .1, .015, hm(0x5a5f68), 0, .22, -.105); }
  if (fit.badge) { B(torso, .06, .07, .01, hm(0xd8b04a, .4), -.11, .48, -.115); B(torso, .39, .04, .225, hm(0x111111), 0, .02, 0); }
  if (Z) { B(torso, .16, .14, .012, blood, -.06, .5, -.115); B(torso, .1, .22, .012, blood2, .1, .3, -.112); B(torso, .2, .1, .012, blood, .02, .14, -.1); B(torso, .12, .18, .012, blood2, -.08, .35, .115); }
  D(torso, .055, .06, .09, skin, 0, .6, 0, 10);
  // head
  const head = G(g, 0, 1.62, 0);
  const hd = new THREE.Mesh(HEAD_GEO, skin); hd.position.set(0, .03, 0); head.add(hd);
  for (const sd of [-1, 1]) {
    B(head, .03, .05, .03, skin, sd * .118, .02, 0);
    if (Z) B(head, .05, .035, .01, dark, sd * .045, .045, -.117);
    B(head, .032, .02, .008, eye, sd * .045, .045, -.122);
    B(head, .045, .012, .01, hm(fit.style === 'bald' ? 0x3a2a20 : fit.hair), sd * .045, .075, -.123);
  }
  B(head, .028, .045, .03, skin, 0, .01, -.13);
  B(head, Z ? .06 : .05, Z ? .03 : .01, .01, Z ? hm(0x1a0606) : hm(0x8a5a4a, .6), 0, -.045, -.122);
  if (Z) { B(head, .05, .06, .01, blood, .01, -.09, -.11); B(head, .03, .08, .01, blood2, .07, .0, -.11); }
  if (fit.glasses) { B(head, .2, .012, .01, dark, 0, .05, -.132); for (const sd of [-1, 1]) B(head, .055, .04, .006, hm(0xbfd8ff, .1), sd * .045, .045, -.133); }
  const st = fit.style;
  if (st !== 'bald') {
    const hr = new THREE.Mesh(HAIR_GEO, hair); hr.position.set(0, .04, .006); head.add(hr);
    if (st === 'cap') { B(head, .26, .06, .26, hm(0xf4f4f0), 0, .12, 0); }
    if (st === 'messy') for (let i = 0; i < 5; i++) B(head, .06, .05, .06, hair, (i - 2) * .045, .15 + (i % 2) * .02, -.04 + (i % 3) * .05, .3 * (i - 2), 0, .2 * (i - 2));
    if (st === 'long' || st === 'bob') B(head, .25, st === 'bob' ? .17 : .32, .1, hair, 0, st === 'bob' ? -.02 : -.1, .07);
    if (st === 'bob') for (const sd of [-1, 1]) B(head, .04, .15, .14, hair, sd * .12, -.01, -.0);
    if (st === 'pony') { B(head, .07, .07, .07, hair, 0, .06, .13); B(head, .06, .24, .06, hair, 0, -.08, .16, .25); for (const sd of [-1, 1]) B(head, .03, .12, .1, hair, sd * .12, .0, .02); }
    if (st === 'short') B(head, .24, .1, .06, hair, 0, .02, .1);
    if (Z && st !== 'cap') B(head, .08, .05, .05, skin, .06, .14, .02); // a torn patch
  }
  // arms (placed every frame by main.js)
  const arms = G(g, 0, 1.38, 0);
  const sleeveShort = fit.sleeves === 'short' || fit.apron || (Z && o.torn);
  const arm = (sd) => {
    const upM = top, foM = sleeveShort && sd > 0 ? skin : top;
    const up = new THREE.Mesh(BOT_LIMB_UP, upM), fo = new THREE.Mesh(BOT_LIMB_FO, foM), el = new THREE.Mesh(BOT_JOINT, upM);
    const pad = new THREE.Mesh(HUMAN_PAD, top), hand = new THREE.Group();
    B(hand, .075, .1, .09, skin); B(hand, .03, .05, .03, skin, -.045 * sd, .01, -.03);
    if (Z && sd < 0) B(hand, .078, .05, .092, blood, 0, -.02, 0);
    [up, fo, el, pad, hand].forEach(x => arms.add(x)); return { up, fo, el, pad, hand };
  };
  const armR = arm(1), armL = arm(-1);
  g.traverse(x => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
  const skinM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: .04 });
  for (const p of [g, hips, torso, head, ...legs, ...knees, armR.hand, armL.hand]) fuse(p, { std: skinM, metal: skinM, keep: x => x.material === eye });
  for (const A of [armR, armL]) for (const k of ['up', 'fo', 'el', 'pad']) { const q = A[k]; q.geometry = paint(q.geometry, q.material.color); q.geometry.userData.fused = true; q.material = skinM; }
  for (const A of [armR, armL]) for (const q of [A.el, A.pad, ...A.hand.children]) q.castShadow = false;
  return { g, legs, knees, head, torso, arms, armR, armL, mats: [skinM], visor: eye, acc: top, human: true };
}
export function buildBot(color, accent = 0x2de2c9) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: .38, metalness: .2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f37, roughness: .78, metalness: .1 });
  const joint = new THREE.MeshStandardMaterial({ color: 0x17191e, roughness: .4, metalness: .75 });
  const acc = new THREE.MeshStandardMaterial({ color: accent, roughness: .4, metalness: .1, emissive: accent, emissiveIntensity: .35 });
  const visor = new THREE.MeshBasicMaterial({ color: 0x7ff9ff });
  // pelvis + belt
  const hips = G(g, 0, .95, 0); const pel = capsule(hips, .14, .12, dark); pel.rotation.z = Math.PI / 2; pel.scale.set(1, 1, .8);
  B(hips, .36, .05, .25, joint, 0, .07, 0); B(hips, .08, .05, .02, acc, 0, .07, -.13);
  B(hips, .08, .1, .06, joint, .17, -.02, -.04); B(hips, .08, .1, .06, joint, -.17, -.02, .04);
  // legs: hip -> knee -> boot
  const legs = [], knees = [];
  for (const s of [-1, 1]) {
    const hip = G(g, s * .12, .9, 0);
    capsule(hip, .085, .22, dark, 0, -.19, 0); B(hip, .14, .16, .06, body, 0, -.16, -.07);
    const knee = G(hip, 0, -.4, 0);
    sphere(knee, .075, joint);
    capsule(knee, .072, .24, dark, 0, -.2, 0); B(knee, .13, .22, .05, body, 0, -.19, -.065);
    B(knee, .15, .09, .27, joint, 0, -.43, -.04); B(knee, .152, .02, .2, acc, 0, -.395, -.05);
    legs.push(hip); knees.push(knee);
  }
  // torso
  const torso = G(g, 0, 1.0, 0);
  capsule(torso, .16, .1, dark, 0, .1, 0);
  const chest = capsule(torso, .2, .12, body, 0, .36, 0); chest.scale.set(1.4, 1, .82);
  B(torso, .3, .2, .05, joint, 0, .34, -.165); B(torso, .34, .035, .03, acc, 0, .43, -.18); B(torso, .06, .06, .02, acc, -.1, .32, -.19);
  B(torso, .34, .36, .15, dark, 0, .34, .2); B(torso, .3, .05, .16, acc, 0, .48, .2); B(torso, .1, .14, .06, joint, .1, .26, .29);
  D(torso, .006, .006, .36, joint, .12, .68, .24, 6); sphere(torso, .014, acc, .12, .87, .24);
  for (const s of [-1, 1]) { const sp = sphere(torso, .1, body, s * .3, .5, 0); sp.scale.set(1.15, .8, 1); B(torso, .05, .02, .16, acc, s * .34, .55, 0); }
  // head
  const head = G(g, 0, 1.62, 0);
  D(head, .06, .07, .1, joint, 0, -.1, 0, 10);
  const hel = sphere(head, .17, body, 0, .03, 0); hel.scale.set(1, 1.02, 1.1);
  B(head, .27, .15, .06, joint, 0, -.0, -.15); B(head, .25, .05, .02, visor, 0, .015, -.182);
  for (const s of [-1, 1]) C(head, .04, .04, .05, joint, s * .17, 0, 0, 12).rotation.y = Math.PI / 2;
  B(head, .04, .03, .3, acc, 0, .19, .01); D(head, .004, .004, .14, joint, .1, .2, .08, 5);
  // arms pivot (pitch); limbs and held weapon are placed every frame by main.js
  const arms = G(g, 0, 1.38, 0);
  const arm = () => {
    const up = new THREE.Mesh(BOT_LIMB_UP, dark), fo = new THREE.Mesh(BOT_LIMB_FO, dark), el = new THREE.Mesh(BOT_JOINT, joint);
    const pad = new THREE.Mesh(BOT_PAD, body), hand = new THREE.Group();
    B(hand, .085, .095, .1, joint); B(hand, .09, .03, .05, dark, 0, .03, -.03);
    [up, fo, el, pad, hand].forEach(o => arms.add(o)); return { up, fo, el, pad, hand };
  };
  const armR = arm(), armL = arm();
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const skinM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .52, metalness: .22 });
  for (const p of [g, hips, torso, head, ...legs, ...knees, armR.hand, armL.hand]) fuse(p, { std: skinM, metal: skinM, keep: x => x.material === visor });
  for (const A of [armR, armL]) for (const k of ['up', 'fo', 'el', 'pad']) { const q = A[k]; q.geometry = paint(q.geometry, q.material.color); q.geometry.userData.fused = true; q.material = skinM; }
  for (const A of [armR, armL]) for (const q of [A.el, A.pad, ...A.hand.children]) q.castShadow = false;
  return { g, legs, knees, head, torso, arms, armR, armL, mats: [skinM], visor, acc };
}
