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
const flatMat = m => (m.isMeshStandardMaterial || m.isMeshBasicMaterial) && (m.userData.micro || !m.map && !m.roughnessMap) && !m.normalMap && !m.emissiveMap && !m.alphaMap && !m.transparent && !m.vertexColors && m.side === THREE.FrontSide && !m.wireframe && m.blending === THREE.NormalBlending;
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
function sphere(p, r, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), m); o.position.set(x, y, z); p.add(o); return o; }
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

// ---------------- hand-held items ----------------
export function kunai(p) {
  const k = G(p);
  C(k, .0075, .0075, .075, M.leather, 0, 0, .02, 8);
  for (let i = 0; i < 4; i++) C(k, .0085, .0085, .006, M.orange, 0, 0, -.008 + i * .018, 8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.012, .0025, 6, 16), M.steel); ring.position.z = .07; ring.rotation.y = Math.PI / 2; k.add(ring);
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(.03, .016); s.lineTo(.13, 0); s.lineTo(.03, -.016); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .003, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0015, bevelSegments: 1 }); g.translate(0, 0, -.0015); g.rotateY(Math.PI / 2);
  const bl = new THREE.Mesh(g, M.chrome); bl.position.z = -.018; k.add(bl);
  return k;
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

export const UTILS = {
  medkit: () => utilBase(UTIL_ITEMS.medkit), pad: () => utilBase(UTIL_ITEMS.pad), c4: buildC4Util, grenade: () => utilBase(UTIL_ITEMS.grenade),
  flash: () => utilBase(UTIL_ITEMS.flash), smoke: () => utilBase(UTIL_ITEMS.smoke), horn: () => { const m = utilBase(UTIL_ITEMS.horn); m.rh.position.set(.07, -.02, 0); return m; },
  molotov: () => utilBase(UTIL_ITEMS.molotov), mine: () => utilBase(UTIL_ITEMS.mine), iceray: () => utilBase(iceRayItem),
};
const THROWN = new Map(); // built once, copied after that
export function thrownModel(kind) { let g = THROWN.get(kind); if (!g) THROWN.set(kind, g = makeThrown(kind)); return g.clone(true); }
function makeThrown(kind) {
  const g = new THREE.Group();
  if (kind === 'dagger') { const k = kunai(g); k.scale.setScalar(1.6); return g; }
  if (kind === 'pebble') return pebbleModel();
  const fn = UTIL_ITEMS[kind]; const inner = G(g); fn(inner, null); mergeStatic(inner); inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.scale.setScalar(1.6);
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
