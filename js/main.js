import * as THREE from '../three.module.js';
import { createBase } from './base.js';
import { createGates } from './gate.js';
import { createPower } from './power.js';
import { Song, songPrep, songFree, songLoad, songSet, songDel, songOn } from './song.js';
import { A, SMP, bakeSounds, audioInit, setVol, S, updateListener, stopLoops, audioTick } from './audio.js';
import { buildBlocks, preblock, bodyParts } from './blocks.js';
import { createCrowd } from './crowd.js';
import { move, leg, pelvis, swingArm, fall } from './motion.js';
import { M, TX, placeSeg, mergeStatic, fuse, OUTFITS, rocketModel, thrownModel, arrowModel } from './models.js';
import { BUILD, VARIANTS, pack, metreUV } from './guns.js';
import { LOBBY_TIME, createMaps, MAP_INFO, LOBBY_MAP, PRACTICE_MAP, STORY_MAP, ONLINE_MAP } from './maps.js';
import { SKINS, createShop } from './shop.js';
import { rotTick, rotKick, irisMat, awkBone, awkFlesh } from './rot.js';
import * as ACC from './account.js';
import { FY, ROOF_EDGE, BEATS, BI, SCRIPT, PROLOGUE, EPILOGUE, SCENES, ITEMS, STUDENT_NAMES, SPK_COL } from './story.js';

const V3 = THREE.Vector3;
const $ = id => document.getElementById(id);
let shop = null, base = null, gates = null, power = null; const SHOP_DEF = () => (shop ? shop.buff('def') : 1) * (base ? base.mul('def') : 1), SB = k => (shop ? shop.buff(k) : 1) * (base ? base.mul(k) : 1);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeBack = t => { const c = 2.2; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const seg = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
const es = (p, a, b) => ease(seg(p, a, b));
const rand = (a, b) => a + Math.random() * (b - a);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const TAU = Math.PI * 2;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Keyframes with weight: each segment gets its own timing from how hard the move is compared with the rest of the
// animation. Forceful moves (yank the mag, slam it home, rack the handle) gather briefly, then snap and stop dead
// with a small rebound when they land on a hold; light moves (bring the hand over, lift the gun) drift lazily.
const _kfInfo = new WeakMap();
function kfSegs(keys) {
  let info = _kfInfo.get(keys); if (info) return info;
  const n = keys.length - 1, mags = [], spd = [];
  for (let i = 0; i < n; i++) {
    const a = keys[i], b = keys[i + 1]; let m = 0; for (let j = 1; j < a.length; j++) m += Math.abs(b[j] - a[j]) * (a.length === 7 && j <= 3 ? 6 : a.length === 4 ? 6 : 1);
    mags.push(m); spd.push(m / Math.max(.005, b[0] - a[0]));
  }
  const moving = spd.filter((v, i) => mags[i] > 1e-4).sort((x, y) => x - y), med = moving.length ? moving[moving.length >> 1] : 1;
  info = spd.map((v, i) => {
    if (mags[i] <= 1e-4) return 0;
    const hold = i + 1 < n && mags[i + 1] < mags[i] * .2;
    return v > med * 1.5 ? (hold ? 3 : 2) : v < med * .6 ? 1 : 0;
  });
  _kfInfo.set(keys, info); return info;
}
const easeLazy = t => .5 - .5 * Math.cos(Math.PI * t);
const easePower = t => t < .22 ? .1 * (t / .22) * (t / .22) : .1 + .9 * (1 - Math.pow(1 - (t - .22) / .78, 3));
const easeSlam = t => { if (t < .2) return .08 * (t / .2) * (t / .2); const u = (t - .2) / .8, c = 1.5; const v = u - 1; return .08 + .92 * (1 + (c + 1) * v * v * v + c * v * v); };
const KF_EASE = [ease, easeLazy, easePower, easeSlam];
// Reloads run on one continuous curve instead: the hand never stops at a key it is only passing through, it slows down
// where the path turns, and it stops dead only at the moments something is struck (KC = the times of those hits).
let KC = null;
function kc(p, keys, hits) {
  const n = keys.length; if (p <= keys[0][0]) return keys[0].slice(1); if (p >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0; while (p >= keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], h = B[0] - A[0], t = (p - A[0]) / h, t2 = t * t, t3 = t2 * t, L = keys[i - 1], R = keys[i + 2], out = [], hit = k => hits && hits.some(q => Math.abs(q - k[0]) < .006), hA = hit(A), hB = hit(B);
  const tan = (a, b, c, j) => { const u = (b[j] - a[j]) / (b[0] - a[0]), v = (c[j] - b[j]) / (c[0] - b[0]); return u * v <= 0 ? 0 : 2 * u * v / (u + v); };
  for (let j = 1; j < A.length; j++) { const sec = (B[j] - A[j]) / h, m0 = hA || !L ? 0 : tan(L, A, B, j), m1 = hB ? sec * 2.4 : R ? tan(A, B, R, j) : 0; out.push((2 * t3 - 3 * t2 + 1) * A[j] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * B[j] + (t3 - t2) * h * m1); }
  return out;
}
function kf(p, keys) {
  if (KC) return kc(p, keys, KC);
  if (p <= keys[0][0]) return keys[0].slice(1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (p < b[0]) { const t = KF_EASE[kfSegs(keys)[i]]((p - a[0]) / (b[0] - a[0])); const o = []; for (let j = 1; j < a.length; j++) o.push(lerp(a[j], b[j], t)); return o; }
  }
  return keys[keys.length - 1].slice(1);
}

// ================= RENDERER =================
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('err').textContent = '이 브라우저에서 WebGL을 사용할 수 없어 게임을 실행할 수 없습니다.'; throw e; }
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // refreshed every other frame in render()
renderer.autoClear = false;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9dcee, 70, 190);
const camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.09, 400);
camera.rotation.order = 'YXZ';
const vmScene = new THREE.Scene();
const VM_FOV = 74;
const vmCam = new THREE.PerspectiveCamera(VM_FOV, innerWidth / innerHeight, 0.01, 10);
const BASE_FOV = 80;
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x2f6fd6) }, mid: { value: new THREE.Color(0xb7dcf7) }, bot: { value: new THREE.Color(0xe9cfae) }, sunDir: { value: new V3(.5, .7, .3) } },
  vertexShader: 'varying vec3 vP;\nvoid main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: 'uniform vec3 top;uniform vec3 mid;uniform vec3 bot;uniform vec3 sunDir;varying vec3 vP;\nvoid main(){float h=vP.y;vec3 c=h>0.0?mix(mid,top,pow(h,0.55)):mix(mid,bot,pow(-h,0.5));float s=max(dot(normalize(vP),normalize(sunDir)),0.0);c+=vec3(1.0,0.85,0.6)*(pow(s,600.0)*4.0+pow(s,12.0)*0.25);gl_FragColor=vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
}));
sky.renderOrder = -10; scene.add(sky);
const hemi = new THREE.HemisphereLight(0xd6e8ff, 0x7a6450, .85); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.position.set(28, 46, 18); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun); scene.add(sun.target);
// hidden things (pooled effects, holstered guns, far props) skip their matrix work until they are shown again
THREE.Object3D.prototype.updateMatrixWorld = function (force) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); this.matrixWorldNeedsUpdate = false; force = true; }
  const L = this.children; for (let i = 0, l = L.length; i < l; i++) { const c = L[i]; if (!c.visible) { c.matrixWorldNeedsUpdate = true; continue; } if (c.matrixWorldAutoUpdate === true || force === true) c.updateMatrixWorld(force); }
};
const maps = createMaps({ scene, renderer, sky, sun, hemi });
const solids = maps.solids;
// ---------- adaptive graphics quality (keeps the frame rate up on any machine) ----------
const QL = [{ pr: .55, sh: 0 }, { pr: .7, sh: 0 }, { pr: .85, sh: 1024 }, { pr: 1, sh: 1024 }, { pr: 1.25, sh: 2048 }, { pr: 1.6, sh: 2048 }];
const QMODE = { auto: 3, high: 5, mid: 3, low: 0 };
const qual = { mode: 'auto', lvl: 3, acc: 0, n: 0, good: 0, cool: 3 };
function applyQuality(l) {
  qual.lvl = l = clamp(l, 0, QL.length - 1); const L = QL[l], dpr = Math.max(1, window.devicePixelRatio || 1);
  renderer.setPixelRatio(Math.min(L.pr, dpr)); renderer.setSize(innerWidth, innerHeight, false);
  // switching shadows off would rebuild every shader (a visible hitch), so the low levels keep one still picture of the map's own shadows
  const sh = qual.mode === 'high' ? 2048 : 1024; // resizing the shadow map stalls the picture, so auto never does it
   qual.still = !L.sh; qual.redraw = true;
  if (sun.shadow.mapSize.x !== sh) { sun.shadow.mapSize.set(sh, sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
}
function autoQuality(rdt) {
  if (qual.mode !== 'auto' || !(PLAY_STATES.has(game.state) || isFree()) || game.menuOpen || game.paused || document.hidden || rdt > .3) { qual.acc = qual.n = 0; return; }
  qual.acc += rdt; qual.n++; qual.cool -= rdt;
  if (qual.acc < 1.2) return;
  const avg = qual.acc / qual.n; qual.acc = qual.n = 0;
  if (qual.cool > 0) return;
  // aim for a steady 60: give up resolution early, win it back slowly, and never retry a level that was already too heavy
  if (avg > 1 / 55 && qual.lvl > 0) { if (qual.upAt && performance.now() - qual.upAt < 15000) qual.cap = qual.lvl - 1; applyQuality(qual.lvl - (avg > 1 / 35 ? 2 : 1)); qual.cool = 1; qual.good = 0; }
  else if (avg < (qual.lvl < 3 ? 1 / 58 : 1 / 110) && game.state !== 'fight' && !(story.on && story.phase === 'fight')) { if (++qual.good >= 6 && qual.lvl < Math.min(4, qual.cap ?? 4)) { applyQuality(qual.lvl + 1); qual.upAt = performance.now(); qual.cool = 2; qual.good = 0; } }
  else qual.good = 0;
}
function setQualMode(m) { qual.mode = QMODE[m] != null ? m : 'auto'; qual.cap = null; applyQuality(QMODE[qual.mode]); qual.cool = 2; }
let mapInfo = null;
// image-based lighting captured from the real map, so metal and gloss reflect the actual sky and surroundings
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
const tickle = () => new Promise(r => setTimeout(r, 0));
let envFull = false, envRTw = null, ENVQ = null; // until its shaders are ready the reflections come from the sky alone
const envAs = f => { const tm = renderer.toneMapping; envRTw ||= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(envRTw); try { f(); } catch (e) { } renderer.setRenderTarget(null); renderer.toneMapping = tm; };
function rebuildEnv() {
  sky.material.uniforms.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
  sky.position.set(0, 0, 0);
  scene.environment = null; vmScene.environment = null;
  const py = scene.position.y; scene.position.y = -1.7; scene.updateMatrixWorld(true);
  const huge = !envFull || (mapInfo && mapInfo.huge), hid = envFull ? [] : bots.map(b => b.g).filter(g => g.visible); hid.forEach(g => g.visible = false); if (huge) maps.group.visible = false; // the big complex is lit by its sky alone
  const rt = pmrem.fromScene(scene, 0.03, 0.1, 650);
  maps.group.visible = true; hid.forEach(g => g.visible = true);
  scene.position.y = py; scene.updateMatrixWorld(true);
  if (envRT) envRT.dispose(); envRT = rt;
  scene.environment = rt.texture; vmScene.environment = rt.texture;
}

// ================= COLLISION / RAYS =================
function ovl(x, y, z, r, h, b) { return x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z && y + h > b.min.y && y < b.max.y; }
// uniform XZ grid over the solids: movement and rays only test boxes near them instead of the whole map
const GRID = { ver: -1, C: 4, x0: 0, z0: 0, nx: 0, nz: 0, cell: [], stamp: 0, seen: new Map() };
let solidVer = 0;
{ const push = solids.push, splice = solids.splice; solids.push = function (...a) { solidVer++; return push.apply(this, a); }; solids.splice = function (...a) { solidVer++; return splice.apply(this, a); }; }
function gridSync() {
  if (GRID.ver === solidVer && GRID.len === solids.length) return;
  GRID.ver = solidVer; GRID.len = solids.length; const C = GRID.C; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const b of solids) { x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); if (b._q == null) b._q = 0; }
  if (!solids.length) { GRID.nx = GRID.nz = 0; return; }
  GRID.x0 = x0; GRID.z0 = z0; GRID.nx = Math.max(1, Math.ceil((x1 - x0) / C)); GRID.nz = Math.max(1, Math.ceil((z1 - z0) / C)); GRID.cell = new Array(GRID.nx * GRID.nz);
  for (const b of solids) for (let z = gz(b.min.z), ze = gz(b.max.z); z <= ze; z++) for (let x = gx(b.min.x), xe = gx(b.max.x); x <= xe; x++) { const k = x + z * GRID.nx; (GRID.cell[k] || (GRID.cell[k] = [])).push(b); }
}
const gx = v => clamp(Math.floor((v - GRID.x0) / GRID.C), 0, GRID.nx - 1), gz = v => clamp(Math.floor((v - GRID.z0) / GRID.C), 0, GRID.nz - 1);
const _near = [];
function near(x0, x1, z0, z1, out = _near) {
  gridSync(); out.length = 0; if (!GRID.nx) return out; const q = ++GRID.stamp;
  for (let z = gz(z0), ze = gz(z1); z <= ze; z++) for (let x = gx(x0), xe = gx(x1); x <= xe; x++) { const L = GRID.cell[x + z * GRID.nx]; if (L) for (const b of L) if (b._q !== q) { b._q = q; out.push(b); } }
  return out;
}
const _ova = [], _rsh = [];
function overlapAny(x, y, z, r, h) { for (const b of near(x - r, x + r, z - r, z + r, _ova)) if (ovl(x, y, z, r, h, b)) return b; return null; }
function resolveH(e, a) {
  for (const b of near(e.pos.x - e.r, e.pos.x + e.r, e.pos.z - e.r, e.pos.z + e.r, _rsh)) {
    if (!ovl(e.pos.x, e.pos.y, e.pos.z, e.r, e.h, b) || b.only && (b.off || b.only !== e)) continue;
    const rise = b.max.y - e.pos.y;
    if (rise > 0 && rise <= 0.56 && e.wasGround && !overlapAny(e.pos.x, b.max.y + 0.002, e.pos.z, e.r, e.h)) { e.pos.y = b.max.y + 0.002; continue; }
    const c = (b.min[a] + b.max[a]) / 2;
    e.pos[a] = e.pos[a] < c ? b.min[a] - e.r - 0.001 : b.max[a] + e.r + 0.001;
    e.vel[a] = 0;
  }
}
const groundAt = (x, z) => { const L = mapInfo && mapInfo.low; return L && x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1 ? L.y : 0; };
function moveEntity(e, dt) {
  e.wasGround = e.onGround;
  const mx = Math.max(Math.abs(e.vel.x), Math.abs(e.vel.y), Math.abs(e.vel.z)) * dt;
  const steps = clamp(Math.ceil(mx / 0.12), 1, 24), sdt = dt / steps;
  let ground = false;
  for (let s = 0; s < steps; s++) {
    e.pos.x += e.vel.x * sdt; resolveH(e, 'x');
    e.pos.z += e.vel.z * sdt; resolveH(e, 'z');
    e.pos.y += e.vel.y * sdt;
    for (const b of near(e.pos.x - e.r, e.pos.x + e.r, e.pos.z - e.r, e.pos.z + e.r)) {
      if (!ovl(e.pos.x, e.pos.y, e.pos.z, e.r, e.h, b) || b.only && (b.off || b.only !== e)) continue;
      if (e.vel.y <= 0) { e.pos.y = b.max.y; ground = true; } else e.pos.y = b.min.y - e.h - 0.001;
      e.vel.y = 0;
    }
    const gy = groundAt(e.pos.x, e.pos.z); if (e.pos.y <= gy) { e.pos.y = gy; if (e.vel.y < 0) e.vel.y = 0; ground = true; }
  }
  e.onGround = ground; keepIn(e);
}
const AX = ['x', 'y', 'z'];
function rayBox(o, d, min, max, maxT) {
  let tmin = 0, tmax = maxT, axis = -1, sign = 0;
  for (const a of AX) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < min[a] || o[a] > max[a]) return null; continue; }
    const inv = 1 / d[a]; let t1 = (min[a] - o[a]) * inv, t2 = (max[a] - o[a]) * inv, s = -1;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = a; sign = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (axis < 0) return { t: 0, axis: 'y', sign: 1 };
  return { t: tmin, axis, sign };
}
function rayMap(o, d, maxT) {
  let bt = maxT, hit = null, ax = 'y', sg = 1;
  if (d.y < -1e-6) { let t = -o.y / d.y; if (mapInfo && mapInfo.low && (o.y < 0 || groundAt(o.x + d.x * t, o.z + d.z * t) < 0)) t = (mapInfo.low.y - o.y) / d.y; if (t >= 0 && t < maxT) { bt = t; hit = 1; } }
  gridSync();
  if (GRID.nx) {
    const C = GRID.C, X1 = GRID.x0 + GRID.nx * C, Z1 = GRID.z0 + GRID.nz * C, q = ++GRID.stamp;
    // clip to the grid, then walk its cells front to back (2-D DDA)
    let t0 = 0, t1 = bt;
    for (const [p, v, a, b] of [[o.x, d.x, GRID.x0, X1], [o.z, d.z, GRID.z0, Z1]]) { if (Math.abs(v) < 1e-9) { if (p < a || p > b) t1 = -1; continue; } let u = (a - p) / v, w = (b - p) / v; if (u > w) { const k = u; u = w; w = k; } if (u > t0) t0 = u; if (w < t1) t1 = w; }
    if (t0 <= t1) {
      let cx = gx(o.x + d.x * (t0 + 1e-6)), cz = gz(o.z + d.z * (t0 + 1e-6)); const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1, ix = Math.abs(d.x) < 1e-9 ? Infinity : 1 / d.x, iz = Math.abs(d.z) < 1e-9 ? Infinity : 1 / d.z;
      let tx = ix === Infinity ? Infinity : (GRID.x0 + (cx + (sx > 0 ? 1 : 0)) * C - o.x) * ix, tz = iz === Infinity ? Infinity : (GRID.z0 + (cz + (sz > 0 ? 1 : 0)) * C - o.z) * iz; const dx = Math.abs(C * ix), dz = Math.abs(C * iz);
      for (let enter = t0; enter <= bt;) {
        const L = GRID.cell[cx + cz * GRID.nx];
        if (L) for (const b of L) { if (b._q === q) continue; b._q = q; const h = rayBox(o, d, b.min, b.max, bt); if (h && (!hit || h.t < bt)) { bt = h.t; hit = b; ax = h.axis; sg = h.sign; } }
        if (tx < tz) { enter = tx; tx += dx; cx += sx; if (cx < 0 || cx >= GRID.nx) break; } else { enter = tz; tz += dz; cz += sz; if (cz < 0 || cz >= GRID.nz) break; }
      }
    }
  }
  if (!hit) return null;
  const n = new V3(); n[ax] = sg; return { t: bt, n, p: o.clone().addScaledVector(d, bt) };
}
function raySphere(o, d, c, r, maxT) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - cc;
  if (disc < 0) return -1; const t = -b - Math.sqrt(disc); return t >= 0 && t < maxT ? t : -1;
}
const _bmin = new V3(), _bmax = new V3(), _hc = new V3();
function rayBot(o, d, bot, maxT, inflate = 0) {
  let best = -1, head = false;
  const k = bot.hs || 1;
  _hc.set(bot.pos.x, bot.pos.y + 1.64 * k, bot.pos.z);
  const th = raySphere(o, d, _hc, 0.25 * k + inflate, maxT); if (th >= 0) { best = th; head = true; }
  _bmin.set(bot.pos.x - .32 * k - inflate, bot.pos.y, bot.pos.z - .32 * k - inflate); _bmax.set(bot.pos.x + .32 * k + inflate, bot.pos.y + 1.44 * k, bot.pos.z + .32 * k + inflate);
  const hb = rayBox(o, d, _bmin, _bmax, best >= 0 ? best : maxT);
  if (hb && (best < 0 || hb.t < best)) { best = hb.t; head = false; }
  return best >= 0 ? { t: best, head } : null;
}
const free = (x, z) => !overlapAny(x, .05, z, .5, 1.8);

// ================= EFFECTS =================
const flashLights = []; for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffb060, 0, 10, 2); scene.add(l); flashLights.push({ l, t: 0, max: 0, peak: 0 }); }
let flIdx = 0;
function worldFlash(pos, color, peak, dur, dist = 10) { const f = flashLights[dk > .3 ? 1 : flIdx++ % flashLights.length]; f.l.position.copy(pos); f.l.color.set(color); f.l.distance = dist; f.peak = peak; f.t = dur; f.max = dur; }
const PN = 1200, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), parts = [];
for (let i = 0; i < PN; i++) { parts.push({ life: 0, max: 1, p: new V3(), v: new V3(), c: new THREE.Color(), g: 9, drag: 0 }); pPos[i * 3 + 1] = -999; }
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .09, map: TX.dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
pts.frustumCulled = false; scene.add(pts);
let pIdx = 0;
function spark(p, v, color, life = .4, g = 9, drag = 1) { const q = parts[pIdx++ % PN]; q.p.copy(p); q.v.copy(v); q.c.set(color); q.life = q.max = life; q.g = g; q.drag = drag; }
function burst(p, n, n0, speed, color, life = .4, g = 9) { for (let i = 0; i < n; i++) { const v = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(.3, 1)); if (n0) v.addScaledVector(n0, speed * .6); spark(p, v, color, life * rand(.5, 1), g); } }
function updateParts(dt) {
  for (let i = 0; i < PN; i++) {
    const q = parts[i];
    if (q.life <= 0) { pPos[i * 3 + 1] = -999; continue; }
    q.life -= dt; q.v.y -= q.g * dt; q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.p.addScaledVector(q.v, dt);
    if (q.p.y < 0.02 && !(q.p.y > -9 && groundAt(q.p.x, q.p.z) < 0)) { q.p.y = groundAt(q.p.x, q.p.z) + .02; q.v.y *= -.35; q.v.x *= .6; q.v.z *= .6; }
    const k = Math.max(0, q.life / q.max);
    pPos[i * 3] = q.p.x; pPos[i * 3 + 1] = q.p.y; pPos[i * 3 + 2] = q.p.z;
    pCol[i * 3] = q.c.r * k; pCol[i * 3 + 1] = q.c.g * k; pCol[i * 3 + 2] = q.c.b * k;
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}
const sprites = [];
for (let i = 0; i < 320; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.smoke, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); sprites.push({ s, life: 0, max: 1, v: new V3(), g0: 1, g1: 2, o: .5 }); }
let sIdx = 0;
function puff(p, v, size0, size1, life, opacity, color = 0xffffff, additive = false, tex = TX.smoke) {
  const q = sprites[sIdx++ % sprites.length]; q.s.visible = true; q.s.position.copy(p); q.v.copy(v); q.life = q.max = life; q.g0 = size0; q.g1 = size1; q.o = opacity;
  q.s.material.color.set(color); q.s.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending; q.s.material.map = tex; q.s.material.rotation = tex === TX.flame ? 0 : rand(0, TAU);
}
function updateSprites(dt) {
  for (const q of sprites) {
    if (q.life <= 0) { if (q.s.visible) q.s.visible = false; continue; }
    q.life -= dt; const k = 1 - q.life / q.max;
    q.s.position.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.exp(-2 * dt));
    const sz = lerp(q.g0, q.g1, 1 - Math.pow(1 - k, 2)); q.s.scale.set(sz, sz, 1);
    q.s.material.opacity = q.o * (1 - k);
  }
}
const tracers = [];
const trGeo = new THREE.BoxGeometry(1, 1, 1); trGeo.translate(0, 0, -.5);
for (let i = 0; i < 64; i++) { const m = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); tracers.push({ m, a: new V3(), dir: new V3(), dist: 0, trav: 0, speed: 0, w: 0 }); }
let tIdx = 0;
function tracer(a, b, color = 0xffd27a, speed = 380, w = .022) {
  const q = tracers[tIdx++ % tracers.length]; q.a.copy(a); q.dir.subVectors(b, a); q.dist = q.dir.length(); if (q.dist < .05) return;
  q.dir.multiplyScalar(1 / q.dist); q.trav = 0; q.speed = speed; q.w = w; q.m.material.color.set(color); q.m.visible = true;
}
const _tq = new V3();
function updateTracers(dt) {
  for (const q of tracers) {
    if (!q.m.visible) continue;
    q.trav += q.speed * dt;
    const head = Math.min(q.trav, q.dist), tail = Math.max(0, q.trav - 7);
    if (tail >= q.dist) { q.m.visible = false; continue; }
    q.m.position.copy(q.a).addScaledVector(q.dir, tail); _tq.copy(q.m.position).add(q.dir); q.m.lookAt(_tq);
    q.m.scale.set(q.w, q.w, Math.max(.01, head - tail)); q.m.material.opacity = .9;
  }
}
const decals = []; const decGeo = new THREE.PlaneGeometry(1, 1);
const decMat = new THREE.MeshBasicMaterial({ map: TX.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const scMat = new THREE.MeshBasicMaterial({ map: TX.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: .85 });
for (let i = 0; i < 140; i++) { const m = new THREE.Mesh(decGeo.clone(), decMat); m.visible = m.frustumCulled = false; scene.add(m); decals.push(m); }
let dIdx = 0;
const _dn = new V3(), _dx = new V3(), _dy = new V3(), _do = new V3();
function decal(p, n, size, mat = decMat) {
  const m = decals[dIdx++ % decals.length], big = size >= .3; let r = size / 2, u = r, d = r, l = r; m.visible = false; _do.copy(p);
  if (big) { // a scorch only covers what is really there: never hangs in the air past an edge
    _dn.copy(n).negate(); const h = rayMap(_do.addScaledVector(n, .3), _dn, .9); if (!h) return; _do.copy(h.p); }
  m.material = mat; m.position.copy(_do).addScaledVector(n, .012); _tq.copy(m.position).add(n); m.lookAt(_tq);
  if (big) { const c = m.position, R = size / 2, side = (ax, sg) => { let lo = 0, hi = R; for (let i = 0; i < 6; i++) { const q = i ? (lo + hi) / 2 : R, h = rayMap(_do.copy(c).addScaledVector(ax, q * sg).addScaledVector(n, .1), _dn, .2); if (h && Math.abs(h.t - .112) < .03) { lo = q; if (!i) break; } else hi = q; } return lo; };
    _dx.set(1, 0, 0).applyQuaternion(m.quaternion); _dy.set(0, 1, 0).applyQuaternion(m.quaternion); r = side(_dx, 1); l = side(_dx, -1); u = side(_dy, 1); d = side(_dy, -1); }
  const P = m.geometry.attributes.position, U = m.geometry.attributes.uv, a = rand(0, TAU), ca = Math.cos(a) / size, sa = Math.sin(a) / size; // the picture is turned, not the quad
  for (let i = 0; i < 4; i++) { const x = i & 1 ? r : -l, y = i & 2 ? -d : u; P.setXY(i, x, y); U.setXY(i, .5 + x * ca - y * sa, .5 + x * sa + y * ca); }
  P.needsUpdate = U.needsUpdate = true; m.visible = true;
}
let shake = 0;

// ================= WEAPON DEFINITIONS =================
const AR_EVENTS = [[.172, 'magOut'], [.565, 'magIn'], [.635, 'magTap'], [.772, 'boltBack'], [.8, 'boltFwd']];
const WD = [
  // ---- primary ----
  { id: 'ar', slot: 'p', name: '돌격소총', en: 'AR-7 VANGUARD', desc: '만능 자동 연사', type: 'auto',
    dmg: 19, head: 1.5, rate: .095, mag: 30, reload: 2.4, spread: .024, adsSpread: .003, moveSpread: .016, bloom: .004, maxBloom: .02, range: 150, fall: [25, 70, .7],
    adsFov: 55, adsSpeed: 10, recoil: .008, recoilYaw: .0025, kick: .022, kickR: .045, equip: .45, hip: [.2, -.22, -.52], tracer: 0xffd27a, shell: 'brass',
    snd: { crackF: 2200, crack: .7, bodyF: 2600, bodyD: .17, body: 1, thumpF: 70, thump: .9, thumpD: .12, rev: .4, vol: .5 }, stats: [55, 85, 70, 80], events: AR_EVENTS },
  { id: 'sg', slot: 'p', name: '샷건', en: 'BRAWLER-12', desc: '근거리 한 방', type: 'pump',
    dmg: 12, head: 1.25, pellets: 9, rate: .85, mag: 6, shellT: .46, spread: .075, adsSpread: .055, moveSpread: .01, range: 45, fall: [7, 22, .25],
    adsFov: 68, adsSpeed: 11, recoil: .045, recoilYaw: .008, kick: .07, kickR: .16, equip: .5, hip: [.21, -.21, -.5], tracer: 0xffc070, shell: 'red', speed: 1.04,
    snd: { crackF: 1500, crack: .9, bodyF: 1700, bodyD: .38, body: 1.3, thumpF: 48, thump: 1.4, thumpD: .26, rev: .55, vol: .72 }, stats: [95, 25, 20, 85] },
  { id: 'br', slot: 'p', name: '점사소총', en: 'TRIAD-3', desc: '정밀 3점사', type: 'burst',
    dmg: 24, head: 1.6, burst: 3, burstGap: .065, rate: .36, mag: 24, reload: 2.2, spread: .016, adsSpread: .002, moveSpread: .014, range: 160, fall: [35, 90, .75],
    adsFov: 48, adsSpeed: 9, recoil: .006, recoilYaw: .0018, kick: .018, kickR: .035, equip: .45, hip: [.2, -.21, -.48], tracer: 0x8ff7ff, shell: 'brass',
    snd: { crackF: 3000, crack: .8, bodyF: 3300, bodyD: .13, body: .9, thumpF: 85, thump: .8, thumpD: .1, rev: .4, vol: .48, ring: 1400 }, stats: [65, 60, 85, 80],
    events: AR_EVENTS },
  { id: 'sn', slot: 'p', name: '저격소총', en: 'LONGSHOT .50', desc: '헤드샷 즉사 · 우클릭 줌', type: 'bolt',
    dmg: 95, head: 2.2, rate: .25, bolt: .95, mag: 5, reload: 3.1, spread: .09, adsSpread: 0, moveSpread: .02, range: 400, fall: [100, 300, 1],
    adsFov: 18, adsSpeed: 6.5, recoil: .05, recoilYaw: .008, kick: .09, kickR: .2, equip: .6, hip: [.2, -.21, -.5], tracer: 0xffffff, shell: 'big', speed: .92,
    snd: { crackF: 1800, crack: 1.1, bodyF: 2100, bodyD: .55, body: 1.4, thumpF: 42, thump: 1.6, thumpD: .36, rev: .9, vol: .82 }, stats: [100, 10, 100, 70],
    events: [[.149, 'magOut'], [.49, 'magIn'], [.551, 'magTap']] },
  { id: 'bw', slot: 'p', name: '활', en: 'WINDREAPER', desc: '당길수록 강해짐 · 더블 점프', type: 'bow', proj: 'arrow',
    dmg: 30, dmgMax: 105, head: 1.8, rate: .1, nock: .5, drawTime: .85, mag: 1, spread: .004, adsSpread: 0, moveSpread: .008, dj: true,
    adsFov: 52, adsSpeed: 8, recoil: .004, kick: .02, kickR: .02, equip: .45, hip: [.01, -.08, -.76], hipR: [.03, .3, -.5], speed: 1.02, stats: [80, 30, 75, 90] },
  { id: 'rp', slot: 'p', name: 'RPG', en: 'BLASTER-R', desc: '범위 폭발 · 로켓 점프', type: 'rocket',
    dmg: 100, radius: 5.5, rate: .5, mag: 1, reload: 1.4, spread: .006, adsSpread: 0,
    adsFov: 62, adsSpeed: 7, recoil: .04, recoilYaw: .006, kick: .12, kickR: .12, equip: .6, hip: [.23, -.19, -.5], speed: .95, stats: [100, 10, 50, 75],
    events: [[.5, 'shellIn'], [.72, 'magIn']] },
  { id: 'gb', slot: 'p', name: '총검', en: 'DUALEDGE', desc: '명중하면 총↔검 변신', type: 'gunblade',
    dmg: 28, head: 1.6, rate: .27, mag: 6, reload: 1.6, spread: .015, adsSpread: .003, moveSpread: .012, range: 120, fall: [25, 60, .75], swordDmg: 52, swordRate: .55,
    swordDash: { v: 19, t: .2, cd: 1.6 },
    adsFov: 58, adsSpeed: 10, recoil: .016, recoilYaw: .005, kick: .04, kickR: .08, equip: .45, hip: [.21, -.22, -.5], tracer: 0xff6a6a, shell: 'brass', speed: 1.06,
    snd: { crackF: 2600, crack: .85, bodyF: 2400, bodyD: .22, body: 1.1, thumpF: 60, thump: 1.1, thumpD: .15, rev: .45, vol: .6, ring: 1900 }, stats: [75, 50, 60, 90],
    events: [[.172, 'magOut'], [.565, 'magIn'], [.635, 'magTap']] },
  { id: 'mg', slot: 'p', name: '미니건', en: 'BUZZSAW M6', desc: '예열 후 초고속 연사', type: 'auto', spin: .45,
    dmg: 11, head: 1.4, rate: .048, mag: 120, reload: 3.9, spread: .035, adsSpread: .018, moveSpread: .02, bloom: .002, maxBloom: .018, range: 110, fall: [18, 50, .6],
    adsFov: 68, adsSpeed: 7, recoil: .003, recoilYaw: .0035, kick: .01, kickR: .02, equip: .7, hip: [.22, -.25, -.52], tracer: 0xffd27a, shell: 'brass', speed: .82,
    snd: { crackF: 2400, crack: .6, bodyF: 2200, bodyD: .1, body: .8, thumpF: 75, thump: .7, thumpD: .08, rev: .3, vol: .4 }, stats: [40, 100, 55, 30],
    events: AR_EVENTS },
  { id: 'ft', slot: 'p', name: '화염방사기', en: 'DRAGONBREATH', desc: '근거리 화염 · 지속 피해', type: 'flame',
    dmg: 6, tick: .08, range: 9, mag: 100, reload: 2.9, equip: .55, hip: [.22, -.24, -.5], speed: 1.0, noAds: true, stats: [70, 95, 15, 80],
    events: [[.172, 'magOut'], [.565, 'magIn'], [.635, 'magTap']] },
  { id: 'xb', slot: 'p', name: '석궁', en: 'NIGHTSTING', desc: '강한 헤드샷 · 우클릭 줌', type: 'semi', proj: 'bolt',
    dmg: 72, head: 2.0, rate: .3, mag: 1, reload: 1.45, projSpeed: 95, spread: .012, adsSpread: 0, moveSpread: .012,
    adsFov: 36, adsSpeed: 8, recoil: .02, recoilYaw: .004, kick: .04, kickR: .06, equip: .45, hip: [.2, -.21, -.48], speed: 1.0, stats: [85, 20, 85, 85],
    events: [[.3, 'boltBack'], [.62, 'shellIn'], [.8, 'boltFwd']] },
  // ---- secondary ----
  { id: 'pistol', slot: 's', name: '권총', en: 'P9 SIDEKICK', desc: '가볍고 정확함', type: 'semi',
    dmg: 24, head: 1.6, rate: .15, mag: 12, reload: 1.3, spread: .013, adsSpread: .002, moveSpread: .01, range: 120, fall: [20, 50, .7],
    adsFov: 62, adsSpeed: 12, recoil: .011, recoilYaw: .004, kick: .03, kickR: .09, equip: .3, hip: [.16, -.17, -.4], tracer: 0xffd27a, shell: 'brass', speed: 1.08,
    snd: { crackF: 2800, crack: .75, bodyF: 2600, bodyD: .14, body: .9, thumpF: 90, thump: .8, thumpD: .1, rev: .35, vol: .5 }, stats: [45, 70, 55, 95],
    events: [[.135, 'magOut'], [.55, 'magIn'], [.64, 'magTap'], [.8, 'boltBack'], [.84, 'slideRel']] },
  { id: 'uzi', slot: 's', name: '우지', en: 'BUZZ-9', desc: '근거리 난사', type: 'auto',
    dmg: 12, head: 1.4, rate: .058, mag: 32, reload: 2.05, spread: .038, adsSpread: .018, moveSpread: .01, bloom: .004, maxBloom: .018, range: 80, fall: [12, 35, .55],
    adsFov: 66, adsSpeed: 12, recoil: .006, recoilYaw: .004, kick: .014, kickR: .03, equip: .32, hip: [.17, -.18, -.42], tracer: 0xffd27a, shell: 'brass', speed: 1.07,
    snd: { crackF: 3200, crack: .6, bodyF: 3000, bodyD: .1, body: .8, thumpF: 100, thump: .6, thumpD: .08, rev: .3, vol: .42 }, stats: [35, 100, 35, 95], events: AR_EVENTS },
  { id: 'revolver', slot: 's', name: '리볼버', en: 'THUNDER .44', desc: '묵직한 6연발', type: 'semi',
    dmg: 52, head: 1.8, rate: .5, mag: 6, reload: 2.0, spread: .01, adsSpread: .001, moveSpread: .013, range: 150, fall: [30, 80, .75],
    adsFov: 58, adsSpeed: 11, recoil: .045, recoilYaw: .008, kick: .06, kickR: .28, equip: .35, hip: [.16, -.17, -.4], tracer: 0xffe0a0, speed: 1.05,
    snd: { crackF: 1800, crack: 1, bodyF: 2000, bodyD: .35, body: 1.3, thumpF: 55, thump: 1.3, thumpD: .22, rev: .6, vol: .72 }, stats: [80, 30, 75, 90],
    events: [[.12, 'cylOut'], [.28, 'eject'], [.6, 'speedload'], [.82, 'cylIn']] },
  { id: 'shorty', slot: 's', name: '쇼티', en: 'SNUB-2', desc: '2연속 근접 폭딜', type: 'semi',
    dmg: 11, head: 1.2, pellets: 8, rate: .28, mag: 2, reload: 1.5, spread: .1, adsSpread: .08, moveSpread: .005, range: 35, fall: [5, 16, .25],
    adsFov: 70, adsSpeed: 12, recoil: .05, recoilYaw: .01, kick: .08, kickR: .3, equip: .32, hip: [.17, -.18, -.42], tracer: 0xffc070, speed: 1.06,
    snd: { crackF: 1500, crack: .9, bodyF: 1600, bodyD: .32, body: 1.25, thumpF: 50, thump: 1.3, thumpD: .22, rev: .5, vol: .7 }, stats: [90, 45, 15, 95],
    events: [[.14, 'breakOpen'], [.52, 'shellIn'], [.62, 'shellIn'], [.82, 'breakClose']] },
  { id: 'daggers', slot: 's', name: '투척 단검', en: 'KUNAI ×3', desc: '단검 3자루 · 더블 점프', type: 'throw',
    dmg: 42, head: 1.5, rate: .34, mag: 3, reload: 1.4, projSpeed: 50, spread: .004, dj: true, equip: .3, hip: [.2, -.2, -.38], hipR: [.3, 0, -.25], speed: 1.08,
    stats: [55, 55, 60, 95], events: [[.4, 'slideRel']] },
  { id: 'sling', slot: 's', name: '슬링샷', en: 'PEBBLE KING', desc: '7번 튕기는 돌', type: 'auto', proj: 'pebble',
    dmg: 16, head: 1.5, rate: .19, nock: .15, mag: 16, reload: 1.5, projSpeed: 58, spread: .014, adsSpread: .006, moveSpread: .008,
    adsFov: 60, adsSpeed: 10, recoil: .003, kick: .015, kickR: .02, equip: .3, hip: [.12, -.1, -.55], hipR: [0, .4, -.1], speed: 1.06, stats: [55, 45, 55, 95] },
  { id: 'flare', slot: 's', name: '플레어건', en: 'SUNFLARE', desc: '맞으면 불이 붙음', type: 'semi', proj: 'flare',
    dmg: 28, head: 1.3, rate: .3, mag: 1, reload: 1.3, projSpeed: 48, spread: .006, adsSpread: 0, moveSpread: .01,
    adsFov: 62, adsSpeed: 11, recoil: .03, recoilYaw: .006, kick: .05, kickR: .25, equip: .3, hip: [.16, -.17, -.4], speed: 1.06, stats: [50, 30, 50, 95],
    events: [[.14, 'breakOpen'], [.55, 'shellIn'], [.82, 'breakClose']] },
  // ---- melee ----
  { id: 'fists', slot: 'm', name: '주먹', en: 'KNUCKLES', desc: '빠른 연타 · 더블 점프', type: 'melee', combo: true,
    dmg: 24, rate: .3, hitAt: .3, range: 2.4, arc: .6, dj: true, equip: .25, hip: [0, -.16, -.36], speed: 1.08 },
  { id: 'knife', slot: 'm', name: '칼', en: 'FANG', desc: '등 뒤는 한 방 · 이동 +10%', type: 'melee', backstab: true,
    dmg: 40, rate: .42, hitAt: .3, range: 2.6, arc: .6, equip: .25, hip: [.2, -.2, -.38], hipR: [.35, .2, -.15], speed: 1.1,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.15, .05, .05, .04, .2, -.45, -.6], [.38, -.22, -.06, -.12, -.25, .7, .75], [.55, -.2, -.08, -.1, -.3, .75, .8], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'hammer', slot: 'm', name: '해머', en: 'GROUNDBREAKER', desc: '묵직한 한 방 · 밀쳐냄', type: 'melee', knock: 9,
    dmg: 72, rate: 1.05, hitAt: .48, range: 3.1, arc: .5, equip: .45, hip: [.24, -.24, -.48], hipR: [.75, -.2, -.25], speed: .95,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.32, .02, .1, .1, .7, 0, .1], [.5, -.06, -.18, -.12, -1.5, 0, .05], [.72, -.06, -.18, -.12, -1.5, 0, .05], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'saw', slot: 'm', name: '전기톱', en: 'RIPPER', desc: '누르는 동안 연속 피해', type: 'saw',
    dmg: 6, tick: .1, range: 2.5, arc: .55, equip: .5, hip: [.2, -.3, -.5], hipR: [.25, .6, -.5], speed: .95, useSpeed: 1.3, mag: 100, reload: 2.2,
    events: [[.12, 'cylOut'], [.4, 'refuel'], [.86, 'cylIn']] },
  { id: 'scythe', slot: 'm', name: '낫', en: 'REAPER', desc: '넓은 베기 · 우클릭 대쉬', type: 'melee',
    dmg: 55, rate: .8, hitAt: .38, range: 3.7, arc: .45, dash: { v: 25, t: .34, cd: 3.5 }, dashDmg: 30, equip: .45, hip: [.24, -.22, -.5], hipR: [.55, -.35, -.35], speed: 1.0,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.22, .12, .06, .06, .1, -.6, -.25], [.45, -.4, -.05, -.12, -.1, 1.2, .35], [.62, -.4, -.05, -.12, -.1, 1.25, .35], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'katana', slot: 'm', name: '카타나', en: 'MOONCUT', desc: '우클릭으로 총알 반사', type: 'melee',
    dmg: 38, rate: .5, hitAt: .32, range: 3.2, arc: .5, reflect: { t: 2.2, cd: 9 }, equip: .35, hip: [.22, -.22, -.46], hipR: [.5, -.3, -.4], speed: 1.06,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.2, .1, .06, .04, .2, -.7, -.5], [.42, -.36, -.06, -.12, -.2, 1.1, .6], [.6, -.36, -.08, -.12, -.2, 1.15, .65], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'bat', slot: 'm', name: '야구배트', en: 'HOME RUN', desc: '멀리 날려 보냄', type: 'melee', knock: 13, lift: 7,
    dmg: 55, rate: .8, hitAt: .42, range: 3, arc: .5, equip: .4, hip: [.24, -.24, -.46], hipR: [.6, -.2, -.6], speed: 1.0,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.3, .12, .08, .1, .3, -.9, -.3], [.5, -.38, -.05, -.12, -.2, 1.3, .4], [.7, -.38, -.06, -.12, -.2, 1.35, .4], [1, 0, 0, 0, 0, 0, 0]] },
  // ---- utility ----
  { id: 'medkit', slot: 'u', name: '구급상자', en: 'PATCH KIT', desc: '체력 40 회복', type: 'util', util: 'medkit', mag: 2, heal: 40 },
  { id: 'pad', slot: 'u', name: '점프패드', en: 'BOUNCE PAD', desc: '밟으면 높이 점프', type: 'util', util: 'pad', mag: 2 },
  { id: 'c4', slot: 'u', name: 'C4', en: 'REMOTE C4', desc: '원격 폭파', type: 'util', util: 'c4', mag: 1 },
  { id: 'grenade', slot: 'u', name: '수류탄', en: 'FRAG', desc: '2초 뒤 폭발', type: 'util', util: 'grenade', mag: 2 },
  { id: 'flash', slot: 'u', name: '섬광탄', en: 'FLASHBANG', desc: '시야를 빼앗음', type: 'util', util: 'flash', mag: 2 },
  { id: 'smoke', slot: 'u', name: '연막탄', en: 'SMOKE', desc: '10초 연막', type: 'util', util: 'smoke', mag: 2 },
  { id: 'horn', slot: 'u', name: '전쟁의 뿔', en: 'WAR HORN', desc: '6초간 이동 +35%', type: 'util', util: 'horn', mag: 1 },
  { id: 'molotov', slot: 'u', name: '화염병', en: 'MOLOTOV', desc: '6초간 불바다', type: 'util', util: 'molotov', mag: 2 },
  { id: 'mine', slot: 'u', name: '지뢰', en: 'LANDMINE', desc: '밟으면 폭발', type: 'util', util: 'mine', mag: 2 },
  // ---- hidden: rewards for clearing the secret story ----
  { id: 'warp', slot: 'p', hidden: 'story', name: '왜곡', en: 'DISTORTION', desc: '일직선 관통 · 강한 둔화 · 우클릭 붕괴', type: 'auto', pierce: true, noAds: true, slowT: 3, collapse: { t: 5, dmg: 50, cd: 10 },
    dmg: 44, head: 1.45, rate: .27, mag: 12, reload: 1.8, spread: .004, adsSpread: 0, moveSpread: .012, range: 140,
    adsFov: 60, adsSpeed: 11, recoil: .03, recoilYaw: .008, kick: .06, kickR: .2, equip: .36, hip: [.17, -.18, -.42], tracer: 0xc48aff, speed: 1.0,
    snd: { crackF: 3400, crack: .45, bodyF: 900, bodyD: .3, body: 1.0, thumpF: 45, thump: 1.2, thumpD: .25, rev: .7, vol: .6 }, stats: [85, 65, 90, 80],
    events: AR_EVENTS },
  { id: 'warper', slot: 's', name: '워퍼', en: 'WARPER', desc: '게이트 두 개로 순간이동', type: 'gate', noAds: true,
    dmg: 0, rate: .4, mag: 2, reload: 1, spread: 0, moveSpread: 0, range: 70, recoil: .012, recoilYaw: .004, kick: .035, kickR: .14, equip: .28, hip: [.16, -.17, -.4], speed: 1.08, stats: [0, 40, 85, 100], events: [] },
  { id: 'dual', slot: 's', hidden: 'story', name: '더블 피스톨', en: 'TWIN FANGS', desc: '양손 연사', type: 'auto', dual: true,
    dmg: 19, head: 1.5, rate: .1, mag: 24, reload: 2.1, spread: .02, moveSpread: .008, range: 100, fall: [16, 45, .65],
    recoil: .009, recoilYaw: .006, kick: .025, kickR: .08, equip: .32, hip: [0, -.17, -.4], tracer: 0xffd27a, shell: 'brass', speed: 1.07, stats: [45, 90, 45, 95],
    events: [[.18, 'magOut'], [.55, 'magIn'], [.84, 'slideRel']] },
  { id: 'spear', slot: 'm', hidden: 'story', name: '창', en: 'LONGFANG', desc: '3연속 찌르기 · 우클릭 유지 → 돌진', type: 'melee',
    dmg: 15, flurry: 3, rate: .4, swingT: .29, hitAt: .14, range: 6, arc: .4, dash: { v: 23, t: .3, cd: 4, charge: .9, min: .35, max: 1.46 }, dashDmg: 40, equip: .4, hip: [.27, -.27, -.5], hipR: [.2, .3, -.55], speed: 1.04 },
  { id: 'iceray', slot: 'u', hidden: 'story', name: '얼음광선', en: 'CRYO RAY', desc: '5초 동안 얼림', type: 'util', util: 'iceray', mag: 2 },
];
// balance pass: lower damage overall, heavy weapons slow you down (more while firing)
const BAL = {
  ar: { dmg: 14.6, rate: .1 }, sg: { dmg: 13.5, rate: .8, spread: .062, adsSpread: .045, fall: [8, 24, .3] }, br: { dmg: 20 }, sn: { dmg: 70, head: 1.75, inflate: .22, bolt: .85, recoil: .085, recoilYaw: .02, camKick: 1, kick: .12, kickR: .3 }, bw: { dmg: 27, dmgMax: 115 },
  gb: { dmg: 27, swordDmg: 48 }, mg: { dmg: 7.4, rate: .05, spread: .045, adsSpread: .026, speed: .72, fireSlow: .72, stats: [30, 100, 45, 15] },
  ft: { dmg: 6, range: 8, speed: .85, fireSlow: .82, stats: [55, 95, 12, 40] }, xb: { dmg: 74, adsFov: 40 }, rp: { speed: .92 }, warp: { dmg: 54 },
  pistol: { dmg: 20 }, uzi: { dmg: 9, rate: .065, spread: .042, adsSpread: .021, moveSpread: .013, stats: [30, 95, 30, 95] }, revolver: { dmg: 50 }, dual: { dmg: 13.5, stats: [35, 90, 45, 95] },
  shorty: { dmg: 12.5, spread: .085, adsSpread: .07 }, daggers: { dmg: 40 }, flare: { dmg: 32 }, sling: { dmg: 17 },
  fists: { dmg: 25 }, knife: { dmg: 44 }, hammer: { dmg: 88 }, scythe: { dmg: 58, dashDmg: 35 }, bat: { dmg: 60 }, katana: { dmg: 47 }, saw: { dmg: 8 },
};
const byId = {};
for (const w of WD) if (w.snd) w.snd.id = w.id;
WD.find(w => w.id === 'dual').snd = WD.find(w => w.id === 'pistol').snd;
const vmRoot = new THREE.Group(); vmScene.add(vmRoot);
const HIP_OFF = [.05, -.045, -.07];
for (const w of WD) {
  Object.assign(w, BAL[w.id] || {});
  // global TTK pass: guns ~18% weaker (sniper tuned by hand), melee easier to land
  if (!['melee', 'saw', 'util'].includes(w.type) && w.id !== 'sn') { w.dmg = Math.max(2, Math.round(w.dmg * .82)); if (w.dmgMax) w.dmgMax = Math.round(w.dmgMax * .82); }
  if (w.type === 'melee') { w.range = (w.range || 2.5) + .7; w.arc = Math.min(w.arc ?? .6, .42); if (w.hitAt) w.hitAt = Math.min(w.hitAt, .22); }
  byId[w.id] = w;
  w.equip ??= .4; w.speed ??= 1; w.adsFov ??= 70; w.adsSpeed ??= 10; w.spread ??= 0; w.adsSpread ??= 0; w.moveSpread ??= 0;
  w.hip ??= [.2, -.2, -.38]; w.mag ??= 0; w.recoil ??= 0; w.recoilYaw ??= 0; w.kick ??= 0; w.kickR ??= 0;
  w.hip = w.hip.map((v, i) => v + HIP_OFF[i]);
  if (['melee', 'saw', 'util', 'throw', 'flame'].includes(w.type)) w.noAds = true;
  const prep = m => { pack(m); m.root.visible = false; vmRoot.add(m.root); if (!m.rhRest) m.rhRest = m.rh.position.clone(); m.root.traverse(o => { if (o.isMesh || o.isSprite) o.frustumCulled = false; }); return m; };
  w.m = w.mBase = prep(BUILD[w.id]());
  // weapon skins = other guns of the same class, built up front and swapped in place of the stock model
  // (each is built the first time something asks for it; only built ones are enumerable)
  w.vars = {}; for (const [vid, fn] of Object.entries(VARIANTS[w.id] || {})) Object.defineProperty(w.vars, vid, { configurable: true, enumerable: false, get() { const v = prep(fn()); Object.defineProperty(w.vars, vid, { value: v, enumerable: true, configurable: true }); return v; } });
  w.ammo = w.mag; w.mode = 'gun'; w._dcd = 0;
  if (w.m.noAds) w.noAds = true;
  // grip / support-hand / muzzle in the model's own space (used to put the weapon in bots' hands)
  vmRoot.updateMatrixWorld(true); const r = w.m.root, wp = o => r.worldToLocal(o.getWorldPosition(new V3()));
  w.hi = { mz: wp(w.m.muzzle), rh: wp(w.m.rh), lh: wp(w.m.lh) };
  w.br = botRange(w);
}
const allModels = w => [w.mBase, ...Object.values(w.vars)];
function setWeaponModel(w, vid) {
  const nm = (vid && w.vars[vid]) || w.mBase; if (nm === w.m) return;
  const vis = w.m.root.visible; w.m.root.visible = false; nm.root.visible = vis; w.m = nm;
}
// invisible, infinitely tall boundary: nothing leaves the arena (rocket jumps, pads, dashes, cancels)
// rooms-only maps carry a walkable-cell map: whoever ends up inside a wall, under a floor or outside the building is put back
const inRoom = (x, y, z) => { const Q = mapInfo && mapInfo.cells; if (!Q) return true; const a = Math.floor(x) - Q.X0, b = Math.floor(z) - Q.Z0, k = a + b * Q.NX; return a >= 0 && b >= 0 && a < Q.NX && b < Q.NZ && !!Q.cell[k] && y > Q.lo[k] - .35 && y < Q.hi[k]; };
function keepRoom(e) {
  const Q = mapInfo.cells; if (!Q || e.bossKind || (e.zk && e !== player)) return;
  const cx = Math.floor(e.pos.x) - Q.X0, cz = Math.floor(e.pos.z) - Q.Z0, k = cx + cz * Q.NX, L = e.safe || (e.safe = new V3().copy(e.pos));
  const ok = cx >= 0 && cz >= 0 && cx < Q.NX && cz < Q.NZ && Q.cell[k] && e.pos.y > Q.lo[k] - .35 && e.pos.y < Q.hi[k];
  if (ok) { if (e.onGround || L.distanceToSquared(e.pos) > 9) L.copy(e.pos); e.safeA = (e.safeA || (e.safeA = new V3())).copy(e.pos); return; }
  if (!e.safeA) return;
  // slide along the invisible wall first; fall back to the last solid footing
  const px = e.pos.x, pz = e.pos.z, inC = (x, z) => { const a = Math.floor(x) - Q.X0, b = Math.floor(z) - Q.Z0, j = a + b * Q.NX; return a >= 0 && b >= 0 && a < Q.NX && b < Q.NZ && Q.cell[j] && e.pos.y > Q.lo[j] - .35 && e.pos.y < Q.hi[j]; };
  if (inC(px, e.safeA.z)) { e.pos.z = e.safeA.z; e.vel.z = 0; } else if (inC(e.safeA.x, pz)) { e.pos.x = e.safeA.x; e.vel.x = 0; }
  else if (inC(e.safeA.x, e.safeA.z)) { e.pos.x = e.safeA.x; e.pos.z = e.safeA.z; e.vel.x = e.vel.z = 0; }
  else { e.pos.copy(L); e.vel.set(0, 0, 0); }
}
function keepIn(e) {
  if (mapInfo && mapInfo.cells) keepRoom(e);
  const bd = mapInfo && mapInfo.bounds; if (!bd) return;
  const r = (e.r || .35) + .05, x0 = bd[0] + r, x1 = bd[1] - r, z0 = bd[2] + r, z1 = bd[3] - r;
  if (e.pos.x < x0) { e.pos.x = x0; if (e.vel.x < 0) e.vel.x = 0; } else if (e.pos.x > x1) { e.pos.x = x1; if (e.vel.x > 0) e.vel.x = 0; }
  if (e.pos.z < z0) { e.pos.z = z0; if (e.vel.z < 0) e.vel.z = 0; } else if (e.pos.z > z1) { e.pos.z = z1; if (e.vel.z > 0) e.vel.z = 0; }
  const cy = mapInfo.huge ? 62 : 40; if (e.pos.y > cy) { e.pos.y = cy; if (e.vel.y > 0) e.vel.y = 0; }
}
function botRange(w) {
  switch (w.id) {
    case 'sg': return [2, 8, 18]; case 'shorty': return [1.5, 6, 11]; case 'sn': case 'xb': case 'bw': return [14, 30, 80];
    case 'rp': return [7, 20, 45]; case 'mg': return [6, 18, 50]; case 'ft': return [1.5, w.range - 2, w.range + .3];
    case 'flare': case 'sling': case 'daggers': return [5, 14, 26]; case 'pistol': case 'revolver': case 'uzi': return [4, 14, 40]; case 'gb': return [3, 10, 30];
  }
  if (w.type === 'melee' || w.type === 'saw') return [0, (w.range || 2.5) * .7, (w.range || 2.5) + .5];
  if (w.type === 'util') return [6, 20, 30];
  return [8, 22, 60];
}
const SLOTS = ['p', 's', 'm', 'u'];
const SLOT_NAME = { p: '주무기', s: '보조무기', m: '근접무기', u: '유틸리티' };
const loadout = { p: 'ar', s: 'pistol', m: 'knife', u: 'grenade' };
const LADDER = ['ar', 'mg', 'sg', 'br', 'sn', 'uzi', 'xb', 'revolver', 'shorty', 'pistol', 'sling', 'knife'];
let kit = SLOTS.map(s => byId[loadout[s]]);

// viewmodel lights / flash / arms / shells
const vmHemi = new THREE.HemisphereLight(0xf0f2f5, 0x5a4a3c, 1.0); vmScene.add(vmHemi);
const vmKey = new THREE.DirectionalLight(0xfff2e0, 2.2); vmKey.position.set(.6, 1, .5); vmScene.add(vmKey);
const vmRim = new THREE.DirectionalLight(0xd6e4ff, .5); vmRim.position.set(-1, .3, -1); vmScene.add(vmRim);
const vmFlash = new THREE.PointLight(0xffb060, 0, 1.6, 2); vmScene.add(vmFlash);
const mf = new THREE.Group(); vmScene.add(mf);
{
  const mat = new THREE.MeshBasicMaterial({ map: TX.flash, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  mf.add(new THREE.Mesh(new THREE.PlaneGeometry(.16, .16), mat));
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(.1, .32), mat); p2.rotation.y = Math.PI / 2; p2.position.z = -.12; mf.add(p2);
  const p3 = new THREE.Mesh(new THREE.PlaneGeometry(.1, .32), mat); p3.rotation.set(0, Math.PI / 2, Math.PI / 2); p3.position.z = -.12; mf.add(p3);
  mf.visible = false;
}
const ARM = {};
{
  // one solid block per arm: sleeve at the back, bare fist end at the front, no separate hand
  const bev = (y0, y1) => { const w = .041, e = .006, sh = new THREE.Shape(); sh.moveTo(-w + e, -w); sh.lineTo(w - e, -w); sh.lineTo(w, -w + e); sh.lineTo(w, w - e); sh.lineTo(w - e, w); sh.lineTo(-w + e, w); sh.lineTo(-w, w - e); sh.lineTo(-w, -w + e); const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g; };
  const side = () => {
    const s = { box: new THREE.Group(), hand: new THREE.Group() };
    s.sl = new THREE.Mesh(bev(0, 1), M.sleeve); s.sk = new THREE.Mesh(bev(0, 1), M.skin); s.box.add(s.sl, s.sk);
    for (const o of [s.box, s.hand]) { vmScene.add(o); o.traverse(x => x.frustumCulled = false); }
    return s;
  };
  ARM.R = side(false); ARM.L = side(true);
  ARM.rh = ARM.R.hand; ARM.lh = ARM.L.hand;
}
// katana guard glow in front of the viewmodel
let guardFlash = 0, rotIdleT = 2;
const vmGuard = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.ring, color: 0xa8dcff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
vmGuard.position.set(-.02, -.03, -.5); vmGuard.scale.setScalar(.55); vmGuard.visible = false; vmScene.add(vmGuard);
const FSH_R = new V3(.2, -.31, .16), FSH_L = new V3(-.21, -.32, .13), FPOLE_R = new V3(.75, -1, .2).normalize(), FPOLE_L = new V3(-.6, -1, .1).normalize();
const _fe = new V3(), _fw = new V3(), _fd = new V3();
const FIST = .17;
function placeFPArm(A, sh, pole, show) {
  A.box.visible = show; if (!show) return;
  A.hand.updateMatrixWorld(true); _fw.setFromMatrixPosition(A.hand.matrixWorld); _fd.subVectors(_fw, sh); const L = _fd.length() + .035; _fd.normalize();
  A.box.position.copy(sh); A.box.quaternion.setFromUnitVectors(_up, _fd); A.sl.scale.y = L - FIST; A.sk.position.y = L - FIST; A.sk.scale.y = FIST;
}
const shells = [];
{
  const g1 = new THREE.CylinderGeometry(.005, .005, .028, 8), g2 = new THREE.CylinderGeometry(.01, .01, .04, 10), g3 = new THREE.CylinderGeometry(.007, .007, .045, 8);
  for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(g1, M.brass); m.visible = false; vmScene.add(m); shells.push({ m, v: new V3(), av: new V3(), life: 0 }); }
  shells.geo = { brass: g1, red: g2, big: g3 };
}
let shIdx = 0;
function ejectShell(w, kind = w.shell, from = null) {
  if (!kind) return;
  const s = shells[shIdx++ % shells.length], m = s.m;
  m.geometry = shells.geo[kind]; m.material = kind === 'red' ? M.shellRed : M.brass;
  if (from) m.position.copy(from); else w.m.eject.getWorldPosition(m.position);
  m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
  s.v.set(rand(1.2, 2), rand(1.2, 2), rand(-.2, .4)); if (from) s.v.set(rand(-.3, .3), rand(-.5, .5), rand(.2, .6));
  s.av.set(rand(-20, 20), rand(-20, 20), rand(-20, 20)); s.life = .7; m.visible = true;
  S.tink(.35 + rand(0, .1));
}
function updateShells(dt) { for (const s of shells) { if (s.life <= 0) { s.m.visible = false; continue; } s.life -= dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.av.x * dt; s.m.rotation.y += s.av.y * dt; s.m.rotation.z += s.av.z * dt; } }

// ================= GAME / PLAYER / INPUT STATE =================
const MODES = {
  duel: { name: '라운드 대결', en: 'DUEL', desc: '5라운드 선승', team: true, rounds: true },
  tdm: { name: '팀 데스매치', en: 'TDM', desc: '목표 처치 수를 먼저', team: true, respawn: true },
  ffa: { name: '개인전', en: 'FFA', desc: '먼저 15킬', respawn: true },
  gungame: { name: '건게임', en: 'GUN GAME', desc: '처치마다 다음 무기로', respawn: true },
  online: { name: '온라인', en: 'ONLINE', desc: '온라인 개인전', respawn: true, hidden: true },
};
const WIN = 5, ROUND_TIME = 100, MATCH_TIME = 300, LOADOUT_TIME = 15, RESPAWN_T = 3;
const game = { state: 'boot', paused: false, menuOpen: false, mode: 'duel', modeSel: 'duel', size: 1, diff: 'normal', mapSel: 0, map: 0, score: [0, 0], teamKills: [0, 0], round: 1, t: 0, clock: ROUND_TIME, count: 0, target: 0, matchOver: false, winner: null };
function flashScreen(c) { let e = $('gflash'); if (!e) { e = document.createElement('div'); e.id = 'gflash'; e.style.cssText = 'position:fixed;inset:0;z-index:20;pointer-events:none;opacity:0'; document.body.appendChild(e); } const h = '#' + c.toString(16).padStart(6, '0'); e.style.background = `radial-gradient(circle,${h}22 0,${h}aa 100%)`; e.style.transition = 'none'; e.style.opacity = 1; void e.offsetWidth; e.style.transition = 'opacity .35s'; e.style.opacity = 0; }
const FREE = new Set(['lobby', 'practice']), MATCH = new Set(['count', 'fight', 'roundEnd']);
const isFree = () => FREE.has(game.state);
const player = { isPlayer: true, team: 0, name: '나', kills: 0, deaths: 0, gg: 0, prot: 0, respawnT: 0, deathT: 0, pos: new V3(), vel: new V3(), r: .35, h: 1.8, onGround: false, wasGround: false, hp: 100, alive: true, yaw: 0, pitch: 0, slideT: 0, slideCd: 0, eye: 1.62, coyote: 0, jumpBuf: 0, airLock: 0, stepD: 0, stepAlt: false, lastVy: 0, landDip: 0, airJumped: false, dashT: 0, dashV: 0, dashDir: new V3(), dashW: null, dashHit: new Set(), buffT: 0, flashT: 0, sprinting: false, reflectT: 0, burnT: 0, burnTick: 0, burnSrc: null, camP: 0, bobK: 0 };
// admin mode (unlocked per account with the admin code, switched on with /admin activate): my own overrides only
const ADM = { on: false, dmg: null, hp: 100, jump: 1, speed: 1, xray: false, fly: false, invis: false, aim: false, aimFire: false };
const admMaxHp = () => ADM.on ? ADM.hp : 100;
const input = { keys: {}, L: false, R: false, press: 0, rPress: 0, mdx: 0, mdy: 0, slidePress: false };
let sens = 1, camShake = .6, locked = false, lockUnavailable = false, aimOnEnemy = false;
const bots = [];
const allEnts = () => [player, ...bots];
const isEnemy = (a, b) => a.team !== b.team;
// everyone the owner may damage (bots never target practice dummies)
function enemiesOf(o) {
  const r = [];
  if (o !== player && player.alive && isEnemy(o, player)) r.push(player);
  for (const b of bots) if (b !== o && b.alive && isEnemy(o, b) && (!b.dummy || o === player)) r.push(b);
  return r;
}
// single damage router: player → bot, bot → player, bot → bot
function hurt(t, dmg, att, o = {}) {
  if (!t || !t.alive || dmg <= 0) return;
  const name = o.name || (o.w && o.w.name) || '';
  if (t === player) { hurtPlayer(Math.round(dmg), o.from || (att && att !== player ? att.pos : o.p), att === player, name, att === player ? null : att); return; }
  if (att === player) { damageBot(t, dmg, !!o.head, o.w || WD.find(w => w.name === name) || { name }, o.p || new V3(t.pos.x, t.pos.y + 1.1, t.pos.z), o.melee, o.quiet); return; }
  if (t.student) dmg *= story.phase === 'move' ? .3 : t.flee || BEATS[story.stage].type === 'work' ? .28 : BEATS[story.stage].f === 4 ? .22 : .36; // they do not come back: be fair
  damageByBot(t, Math.max(1, Math.round(dmg)), att, name);
}
const BULLET = new Set(['auto', 'semi', 'burst', 'pump', 'bolt', 'gunblade']);
const isBullet = w => !!w && BULLET.has(w.type) && !w.proj && !(w.type === 'gunblade' && w.mode === 'sword');
const facingTo = (e, p) => { const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), dx = p.x - e.pos.x, dz = p.z - e.pos.z, L = Math.hypot(dx, dz) || 1; return (fx * dx + fz * dz) / L > .3; };
// katana guard: bullets bounce back at the shooter
function reflectShot(def, shooter, dmg, at) {
  const from = at ? at.clone() : new V3(def.pos.x, def.pos.y + 1.25, def.pos.z);
  const to = shooter.isPlayer ? new V3(shooter.pos.x, shooter.pos.y + shooter.eye - .35, shooter.pos.z) : new V3(shooter.pos.x, shooter.pos.y + 1.2, shooter.pos.z);
  if (def === player) { wc.parryT = now; guardFlash = .18; aimBasis(); from.copy(_o).addScaledVector(_f, .7).addScaledVector(_u, -.15); vmImpulse([0, .012, .02, -.14, .06, .12]); shake = Math.max(shake, .05); }
  tracer(from, to, 0xcfeaff, 520, .03); burst(from, 12, null, 7, 0xdff4ff, .25); worldFlash(from, 0xbfe4ff, 6, .08, 4);
  S.parry(from); if (Math.random() < .5) S.ricochet(from);
  hurt(shooter, dmg * .7, def, { name: '반사', p: to });
}

// ================= WEAPON CONTROLLER =================
// anything with a real scope on it (the marksman guns, the crossbow, skins with one built in) is aimed through that scope
const scopedW = w => w.type === 'bolt' || !!w.m.root.userData.scoped;
const wc = { slot: 0, chg: -1, state: 'equip', t: 0, cd: 0, ads: 0, bloom: 0, burstLeft: 0, burstT: 0, draw: 0, drawing: false, nockP: 1, boltP: 1, pumpP: 1, reloadP: 0, shellPhase: '', shellT: 0, needPump: false, swing: -1, swingDur: 1, hitAt: .3, swingHit: false, act: '', trans: 0, transTo: 0, pendingMode: null, kz: 0, vkz: 0, kr: 0, vkr: 0, flashT: 0, bobP: 0, lastShot: -9, autoReload: false, stringVib: 9, combo: false, sawOn: false, sawT: 0, c4: null, inserted: false, slideK: 0, sprintK: 0, spinK: 0, spinAng: 0, flameOn: false, flameT: 0, ck: 0, vck: 0, cr: 0, vcr: 0, lookDX: 0, lookDY: 0, swX: 0, swY: 0, vswX: 0, vswY: 0, roll: 0, parryT: -9, guardT0: -9 };
const cur = () => kit[wc.slot] || kit[0];
let now = 0;
// viewmodel spring (gives reloads and impacts a snappy, weighty settle)
const vs = { p: new V3(), pv: new V3(), r: new V3(), rv: new V3() };
const IMP = { magOut: [0, -.012, .004, -.07, .01, .05], magIn: [0, .03, -.012, .26, .02, -.12], magTap: [0, .02, 0, .14, -.02, -.06], boltBack: [0, 0, .022, .06, -.05, .12], boltFwd: [0, .004, -.024, -.1, .04, -.12], slideRel: [0, .012, .02, .14, 0, -.06], cylOut: [-.006, 0, 0, 0, 0, .22], cylIn: [.006, .012, 0, .12, 0, -.24], breakOpen: [0, -.012, 0, -.16, 0, 0], breakClose: [0, .016, 0, .22, 0, .04], shellIn: [0, .008, -.008, .07, 0, 0], pump: [0, 0, .022, .07, 0, 0], speedload: [0, .01, 0, .08, 0, .06], eject: [0, .014, 0, -.14, 0, 0], equip: [0, .025, 0, .16, 0, .04], boltUp: [0, 0, 0, 0, 0, .1], boltDown: [0, -.004, 0, 0, 0, -.12], land: [0, -.03, 0, -.1, 0, 0], jump: [0, -.015, 0, .06, 0, 0], done: [0, .012, -.006, .1, 0, 0] };
function vmImpulse(a, k = 1) { if (!a) return; const f = 24 * k; vs.pv.x += a[0] * f; vs.pv.y += a[1] * f; vs.pv.z += a[2] * f; vs.rv.x += a[3] * f; vs.rv.y += a[4] * f; vs.rv.z += a[5] * f; }
const CAMK = { magOut: [-.05, .1], magIn: [.16, -.12], magTap: [.08, .05], boltBack: [-.05, -.12], boltFwd: [.1, .08], slideRel: [.12, -.06], cylIn: [.1, .1], breakClose: [.12, 0], shellIn: [.05, 0], speedload: [.06, 0] }; // the view takes the knock too
function sfx(name) { if (name === 'magTap') S.click(900, .5, .045); else S[name](); vmImpulse(IMP[name], 1.25); const c = CAMK[name]; if (c) { wc.vck += c[0]; wc.vcr += c[1]; } }
function hideAllModels() { for (const w of WD) w.m.root.visible = false; for (const w of WD) if (w.m.P.trail && w.m.P.trail.parent) w.m.P.trail.parent.remove(w.m.P.trail); }
function stopSaw() { wc.sawOn = false; S.sawStop(); }
function stopFlame() { if (wc.flameOn) { wc.flameOn = false; S.flameStop(); } }
function stopSpin() { if (wc.spinK > 0) S.spinDown(); wc.spinK = 0; }
// a reload cancelled (weapon switch, quick melee/util, firing a pump) at >= 70% counts as complete
const RELOAD_KEEP = .7, RELOAD_MIN = 1.15, LONG_RL = new Set(['ar', 'mg', 'ft', 'uzi', 'dual', 'sn']); // rapid-fire guns and the sniper: a real pause, never shorter than this many seconds
const reloadTime = w => { const l = LONG_RL.has(w.id), t = w.reload * (wc.tac ? l ? .9 : .85 : 1) / (SB('reload') * rk(w)); return l ? Math.max(RELOAD_MIN, t) : t; };
function settleReload() {
  const w = cur(); if (!w || wc.state !== 'reload') return false;
  let p;
  if (w.type === 'pump') { const need = Math.max(1, w.mag - (wc.pumpFrom ?? w.ammo)); p = (w.ammo - (wc.pumpFrom ?? w.ammo)) / need; }
  else p = wc.reloadP;
  if (p >= RELOAD_KEEP && w.ammo < w.mag && (!LONG_RL.has(w.id) || (wc.relT || 0) >= 1)) { w.ammo = w.mag; if (w.type === 'rocket') w.m.P.rocket.visible = true; updateAmmoUI(); hint('장전 완료'); return true; }
  return false;
}
const meleeOnly = () => !!(base && base.live && base.live.melee); // blades-only bouts: every other slot stays shut
function equip(slot, force, fast = 0, keepQuick = false) {
  if (meleeOnly() && kit[slot] && kit[slot].slot !== 'm') { hint('근접 무기만 쓸 수 있어요'); slot = kit.findIndex(w => w.slot === 'm'); if (slot < 0 || slot === wc.slot) return; }
  if (slot < 0 || slot >= kit.length || (slot === wc.slot && !force)) return;
  settleReload();
  if (!keepQuick) wc.quick = null;
  player.reflectT = 0;
  hideAllModels(); stopSaw(); stopFlame(); wc.spinK = 0; wc.equipT = fast || 0;
  wc.slot = slot; const w = cur(); w.m.root.visible = true;
  Object.assign(wc, { state: 'equip', t: 0, cd: 0, burstLeft: 0, draw: 0, drawing: false, swing: -1, pendingMode: null, autoReload: false, needPump: false, boltP: 1, pumpP: 1 });
  wc.nockP = 1;
  if (w.type === 'gunblade') { if (w.ammo <= 0) w.mode = 'gun'; wc.trans = wc.transTo = w.mode === 'sword' ? 1 : 0; }
  if (w.type === 'rocket') w.m.P.rocket.visible = w.ammo > 0;
  if (w.type === 'bow') w.ammo = 1;
  S.equip(); vmImpulse(IMP.equip, .5); updateSlots(); updateAmmoUI(true);
}
const RELOADABLE = new Set(['auto', 'semi', 'pump', 'burst', 'bolt', 'rocket', 'gunblade', 'throw']);
// fuel weapons: no reload — fuel recharges on its own when not in use; running dry overheats (locked until 35%)
const FUEL = { saw: { regen: 26, delay: .7, unlock: 35 }, flame: { regen: 30, delay: .8, unlock: 35 } };
function fuelTick(dt) {
  for (const w of kit) {
    const F = w && FUEL[w.type]; if (!F) continue;
    const using = (w.type === 'saw' && wc.sawOn && cur() === w) || (w.type === 'flame' && wc.flameOn && cur() === w);
    if (using) { w.fuelIdle = 0; if (w.ammo <= 0) w.over = true; continue; }
    w.fuelIdle = (w.fuelIdle || 0) + dt;
    if (w.fuelIdle > F.delay && w.ammo < w.mag) {
      const before = w.ammo; w.ammo = Math.min(w.mag, w.ammo + F.regen * dt * (w.over ? .8 : 1));
      if (w.over && w.ammo >= F.unlock) { w.over = false; if (cur() === w) { S.click(1400, .35, .05); hint('연료 충전 · 사용 가능'); } }
      if (cur() === w && Math.floor(before) !== Math.floor(w.ammo)) updateAmmoUI();
    }
  }
}
function startReload() {
  const w = cur();
  if (wc.state !== 'idle' || !player.alive || !RELOADABLE.has(w.type) || wc.swing >= 0) return;
  if (w.type === 'gunblade' && w.mode === 'sword') { setMode('gun'); wc.autoReload = w.ammo < w.mag; return; }
  if (w.ammo >= w.mag) return;
  if (w.type === 'bolt' && wc.boltP < 1) { wc.autoReload = true; return; }
  stopFlame(); stopSpin(); if (wc.sawOn) stopSaw();
  wc.burstLeft = 0; wc.cd = Math.min(wc.cd, .05); wc.relT = 0;
  // tactical reload (round still chambered): faster, no charging handle / slide release
  wc.tac = w.ammo > 0 && !!w.m.P.mag && ['auto', 'burst', 'semi', 'gunblade'].includes(w.type);
  if (w.type === 'pump') { wc.pumpFrom = w.ammo; wc.state = 'reload'; wc.shellPhase = 'start'; wc.shellT = 0; wc.needPump = w.ammo === 0; return; }
  wc.state = 'reload'; wc.reloadP = 0; wc.boltP = 1; if (isRotW(w)) S.rotReload();
}
function setMode(mode) {
  const w = cur(); if (w.type !== 'gunblade' || w.mode === mode) return;
  if (mode === 'sword' && w.ammo <= 0) return;
  w.mode = mode; wc.transTo = mode === 'sword' ? 1 : 0; S.transform(mode === 'sword'); updateAmmoUI(true);
}
function canAds() {
  const w = cur();
  if (!player.alive || wc.state !== 'idle' || w.noAds || wc.swing >= 0 || player.sprinting || wc.sprintK > .3) return false;
  if (w.type === 'bolt' && wc.boltP < 1) return false;
  if (w.type === 'gunblade' && (w.mode === 'sword' || wc.trans > .05)) return false;
  return true;
}
function spreadNow() {
  const w = cur(); const a = wc.ads * wc.ads;
  let s = lerp(w.spread, w.adsSpread, a) + wc.bloom;
  const hs = Math.hypot(player.vel.x, player.vel.z);
  s += w.moveSpread * clamp(hs / 8, 0, 1) * (1 - .6 * a);
  if (!player.onGround) s += w.moveSpread * 1.2 + (w.type === 'bolt' ? .03 : 0);
  if (w.type === 'bolt' && wc.ads > .97) s = hs > 3 ? .01 : 0;
  return s;
}
const _f = new V3(), _r = new V3(), _u = new V3(), _o = new V3(), _d = new V3();
function aimBasis() { camera.updateMatrixWorld(); _o.copy(camera.position); _f.set(0, 0, -1).applyQuaternion(camera.quaternion); _r.set(1, 0, 0).applyQuaternion(camera.quaternion); _u.set(0, 1, 0).applyQuaternion(camera.quaternion); }
function coneDir(spread) { if (ADM.on && ADM.aim) spread = 0; const a = spread * Math.sqrt(Math.random()), th = Math.random() * TAU, ta = Math.tan(a); return _d.copy(_f).addScaledVector(_r, Math.cos(th) * ta).addScaledVector(_u, Math.sin(th) * ta).normalize().clone(); }
const _mw = new V3();
function vmToWorld(v) { const k = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(vmCam.fov / 2)); v.x *= k; v.y *= k; return v.applyMatrix4(camera.matrixWorld); }
function muzzleWorld(w) { vmRoot.updateMatrixWorld(true); w.m.muzzle.getWorldPosition(_mw); return vmToWorld(_mw).clone(); }
const targetsOfPlayer = () => bots.filter(b => b.alive && isEnemy(player, b));
function traceShot(o, d, range, inf = .06) {
  if (base && base.targets.length) base.ray(o, d, range);
  const hm = rayMap(o, d, range); let maxT = hm ? hm.t : range, hb = null, bot = null;
  for (const b of bots) { if (!b.alive || !isEnemy(player, b)) continue; const h = rayBot(o, d, b, maxT, inf); if (h) { maxT = h.t; hb = h; bot = b; } }
  if (bot) return { t: hb.t, p: o.clone().addScaledVector(d, hb.t), bot, head: hb.head };
  if (hm) return { t: hm.t, p: hm.p, n: hm.n };
  return { t: range, p: o.clone().addScaledVector(d, range) };
}
function falloff(w, t) { if (!w.fall) return 1; const [a, b, m] = w.fall; return t <= a ? 1 : t >= b ? m : lerp(1, m, (t - a) / (b - a)); }
// 왜곡: one beam through every enemy on the line (walls still stop it); hit enemies are slowed for a moment
function fireWarp(w) {
  aimBasis();
  const d = coneDir(spreadNow()); if (base && base.targets.length) base.ray(_o, d, w.range); const muz = muzzleWorld(w), hm = rayMap(_o, d, w.range), maxT = hm ? hm.t : w.range, end = hm ? hm.p.clone() : _o.clone().addScaledVector(d, w.range);
  const hits = [];
  for (const b of bots) { if (!b.alive || !isEnemy(player, b)) continue; const h = rayBot(_o, d, b, maxT, .14); if (h) hits.push([b, h]); }
  tracer(muz, end, 0xc48aff, 1400, .07); tracer(muz, end, 0xf2e4ff, 1400, .025);
  const L = muz.distanceTo(end), ax = end.clone().sub(muz).normalize(), u = new V3(0, 1, 0).cross(ax).normalize(), v = ax.clone().cross(u);
  for (let i = 0; i < 18; i++) { const t = (i / 18) * Math.min(L, 40), a = t * 1.8 + now * 9, p = muz.clone().addScaledVector(ax, t).addScaledVector(u, Math.cos(a) * .12).addScaledVector(v, Math.sin(a) * .12); spark(p, u.clone().multiplyScalar(Math.cos(a) * .8).addScaledVector(v, Math.sin(a) * .8), i % 3 ? 0xc48aff : 0xffffff, .3, 0); }
  if (net.on) netSend({ t: 'fire', w: w.id, a: [+muz.x.toFixed(2), +muz.y.toFixed(2), +muz.z.toFixed(2)], b: [+end.x.toFixed(2), +end.y.toFixed(2), +end.z.toFixed(2)] });
  for (const [b, h] of hits) {
    const p = _o.clone().addScaledVector(d, h.t);
    burst(p, 12, null, 5, 0xc48aff, .4); puff(p, new V3(), .2, 1.6, .3, .6, 0xb46bff, true, TX.ring);
    damageBot(b, w.dmg * (h.head ? w.head : 1), h.head, w, p);
    if (b.alive) b.warpT = Math.max(b.warpT || 0, w.slowT * rk(w));
  }
  if (hm) { decal(hm.p, hm.n, .14); puff(hm.p.clone().addScaledVector(hm.n, .05), new V3(), .2, 1.2, .35, .55, 0xb46bff, true, TX.ring); burst(hm.p, 8, hm.n, 4, 0xc48aff, .35); }
  worldFlash(muz, 0xb46bff, 5, .08, 6); S.warp(null);
  return hits.length > 0;
}
// right click: every enemy still slowed is crushed by its own distortion, 50 health over 5 seconds
const COLLAPSE = { name: '왜곡 붕괴', slowT: .8 };
function warpCollapse(w) {
  if (w._dcd > 0) return; const v = bots.filter(b => b.alive && isEnemy(player, b) && b.warpT > 0 && !(b.prot > 0));
  if (!v.length) { hint('둔화된 적이 없다', 1.2); return; }
  w._dcd = w.collapse.cd; vmImpulse([0, .02, .05, .12, 0, .1]); S.warp(null); S.whoosh(null, .8);
  for (const b of v) { b.crushN = 10; b.crushT = .5; b.warpT = Math.max(b.warpT, w.collapse.t); const c = botChest(b); puff(c, new V3(), 3, .3, .45, .8, 0xb46bff, true, TX.ring); burst(c, 24, null, 6, 0xc48aff, .6); worldFlash(c, 0xb46bff, 6, .25, 9); }
  hint(`왜곡 붕괴 · ${v.length}명`, 1.4);
}
function crushTick(b, dt) {
  b.crushT -= dt; const c = botChest(b);
  if (Math.random() < dt * 20) { const o = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); spark(c.clone().addScaledVector(o, 1.3), o.multiplyScalar(-4), 0xc48aff, .3, 0); }
  if (b.crushT > 0) return; b.crushT += .5; b.crushN--;
  puff(c, new V3(), 1.6, .2, .3, .6, 0xb46bff, true, TX.ring); damageBot(b, 5, false, COLLAPSE, c, false, true); b.hitFlash = 0;
}
const ICE_MAT = new THREE.MeshPhysicalMaterial({ color: 0xbfeeff, roughness: .08, metalness: 0, transparent: true, opacity: .55, clearcoat: 1, depthWrite: false });
const ICE_GEO = new THREE.IcosahedronGeometry(1, 1);
function freezeEnt(b, t) {
  if (!b || !b.alive || b.net) return;
  if (!b.ice) { b.ice = new THREE.Mesh(ICE_GEO, ICE_MAT); b.ice.scale.set(.62, 1.15, .62); b.ice.position.y = 1; b.ice.renderOrder = 2; b.g.add(b.ice); }
  b.frozenT = t; b.ice.visible = true; b.swing = -1; b.sawOn = false; S.freeze(b.pos);
  burst(new V3(b.pos.x, b.pos.y + 1, b.pos.z), 24, null, 4, 0xbfeeff, .6);
}
function fireIceRay(w) {
  aimBasis();
  const muz = muzzleWorld(w), h = traceShot(_o, _f, 70, .2);
  tracer(muz, h.p, 0x9fe8ff, 1100, .08); tracer(muz, h.p, 0xffffff, 1100, .025); S.iceBeam();
  const L = Math.min(muz.distanceTo(h.p), 30), ax = h.p.clone().sub(muz).normalize();
  for (let i = 0; i < 12; i++) spark(muz.clone().addScaledVector(ax, rand(0, L)), new V3(rand(-1, 1), rand(-.2, 1), rand(-1, 1)), 0xcff6ff, .45, 2);
  worldFlash(muz, 0x9fe8ff, 4, .1, 6);
  if (h.bot) { damageBot(h.bot, 8, false, w, h.p); freezeEnt(h.bot, 5 * rk(w)); }
  else if (h.n) { puff(h.p.clone().addScaledVector(h.n, .05), new V3(), .3, 1.1, .6, .6, 0xbfeeff, true, TX.ring); burst(h.p, 10, h.n, 3, 0xdff8ff, .5); }
}
// rot seed: a weapon with the seed planted hits 1.2x and slows what it hits (0.8x speed for 5 s)
// a rotted round leaves a sagging streak of bile that hangs in the air and drips
function rotTrail(a, b, main = true, awk = false) {
  tracer(a, b, awk ? 0xff2a50 : 0x8dff1e, 260, awk ? .085 : .06); if (!main) return; tracer(a, b, awk ? 0xffe0e6 : 0xe6ffb0, 260, .018);
  const d = b.clone().sub(a), L = d.length(); if (L < .5) return; d.multiplyScalar(1 / L); const n = Math.min(16, Math.ceil(Math.min(L, 40) / 1.3)), st = Math.min(L, 40) / n;
  for (let i = 0; i < n; i++) { const p = a.clone().addScaledVector(d, (i + Math.random()) * st); spark(p, new V3(rand(-.25, .25), rand(-.1, .3), rand(-.25, .25)), awk ? (i % 3 ? 0xff2a50 : 0xffa0b4) : i % 3 ? 0x7be01a : 0xc8ff5a, rand(.35, .8), 2.6, 1); if (i % 4 === 1) puff(p, new V3(0, -.12, 0), .1, .42, .7, .32, 0x6fae22); }
}
const isAwk = w => !!(w && w.id && shop && shop.isAwake && shop.isAwake(w.id)), rotHex = w => isAwk(w) ? 0xff3358 : 0x9aff2a;
const rk = w => isAwk(w) ? 1.4 : isRotW(w) ? 1.2 : 1; // everything a rotted item does is 1.2x: damage, blast, duration, healing, lift, handling
const isRotW = w => !!(w && w.id && shop && shop.isRot && shop.isRot(w.id));
const rotSlow = e => (e && e.rotUntil > now ? e.rotK || .8 : 1) * (e && e.warpT > 0 ? (e.bossKind ? .65 : .3) : 1);
function fireHitscan(w) {
  if (w.pierce) return fireWarp(w);
  aimBasis();
  const n = w.pellets || 1, sp = spreadNow(), muz = muzzleWorld(w), acc = new Map(); let anyHit = false;
  for (let i = 0; i < n; i++) {
    const d = coneDir(sp), h = traceShot(_o, d, w.range, w.inflate || (n > 1 ? .1 : .06));
    if (isRotW(w)) rotTrail(muz, h.p, i < 4 || n === 1, isAwk(w));
    else if (i < 4 || n === 1) tracer(muz, h.p, w.tracer, w.type === 'bolt' ? 900 : 420, w.type === 'bolt' ? .04 : .022);
    if (i === 0 && net.on) netSend({ t: 'fire', w: w.id, a: [+muz.x.toFixed(2), +muz.y.toFixed(2), +muz.z.toFixed(2)], b: [+h.p.x.toFixed(2), +h.p.y.toFixed(2), +h.p.z.toFixed(2)] });
    if (h.bot) {
      anyHit = true;
      const dm = w.dmg * (h.head ? w.head : 1) * falloff(w, h.t) * (n > 1 && h.t < 3.5 ? 1.15 : 1); // buckshot at point blank hits hardest
      const e = acc.get(h.bot) || { dmg: 0, head: false, p: h.p }; e.dmg += dm; e.head = e.head || h.head; acc.set(h.bot, e);
      burst(h.p, 5, null, 4, h.head ? 0xff5040 : 0xffb050, .3);
    } else if (h.n) {
      decal(h.p, h.n, n > 1 ? .07 : .1);
      burst(h.p, n > 1 ? 2 : 6, h.n, 5, 0xffc070, .35);
      if (Math.random() < .5 || n === 1) puff(h.p.clone().addScaledVector(h.n, .1), h.n.clone().multiplyScalar(.6), .15, .6, .6, .35, 0xcfc6b8);
    }
  }
  for (const [b, e] of acc) { if (b.reflectT > 0 && facingTo(b, player.pos)) reflectShot(b, player, e.dmg, e.p); else damageBot(b, e.dmg, e.head, w, e.p); }
  return anyHit;
}
// recoil is applied straight to the aim (no smoothing / auto-return → no screen inertia)
function doRecoil(w) {
  const m = (wc.ads > .5 ? .7 : 1) / rk(w);
  player.pitch = clamp(player.pitch + w.recoil * m, -1.55, 1.55);
  player.yaw += (Math.random() - .5) * 2 * w.recoilYaw * m;
  wc.vkz += w.kick / rk(w) * 28 * (wc.ads > .5 ? .55 : 1); wc.vkr += w.kickR * 28 * (wc.ads > .5 ? .45 : 1);
  wc.bloom = Math.min(wc.bloom + (w.bloom || 0), w.maxBloom || .05);
  shake = Math.max(shake, w.type === 'rocket' ? .25 : w.type === 'bolt' ? .16 : .03);
  // visual camera punch that springs back (on top of the real aim kick) + a meaty viewmodel jolt
  const ck = w.camKick ?? clamp(w.recoil * 3, .02, .3);
  wc.vck += ck * (w.type === 'bolt' ? 1.6 : 1); wc.vcr += (Math.random() - .5) * ck * (w.type === 'bolt' ? 1.2 : .5);
  vmImpulse([(Math.random() - .5) * .004, .002 + w.kick * .02, .004 + w.kick * .05, .03 + w.kickR * .25, (Math.random() - .5) * .04, (Math.random() - .5) * (.04 + w.kickR * .3)], wc.ads > .5 ? .45 : 1);
  if (w.type === 'bolt') { player.yaw += (Math.random() - .5) * .01; }
}
function muzzleFx(w, big = 1) {
  wc.flashT = .05; mf.scale.setScalar(rand(.8, 1.2) * big);
  const mp = muzzleWorld(w), rot = isRotW(w); worldFlash(mp, rot ? rotHex(w) : 0xffb060, 8 * big, .06, 7);
  if (rot) { puff(mp, _f.clone().multiplyScalar(1.4), .1, .8, .6, .5, 0x6fae22); puff(mp, _f.clone().multiplyScalar(2.4), .06, .4, .18, .8, 0xb6ff3a, true); burst(mp, 7, _f, 4, 0xb6ff3a, .45); }
  if (big > 1.2) puff(mp, _f.clone().multiplyScalar(1.2), .1, .5, .5, .25, 0xdddddd);
}
function shoot() {
  const w = cur(); if (w.ammo <= 0) return false;
  w.ammo--; wc.lastShot = now; w._shots = (w._shots || 0) + 1;
  if (w.dual) { w._side = w._shots & 1; w.m.muzzle.position.set(w._side ? -.13 : .13, .032, -.18); w.m.eject.position.set(w._side ? -.15 : .15, .045, -.04); }
  if (w.type === 'rocket') fireRocket(w);
  else if (w.proj) fireProjWeapon(w);
  else {
    const hit = fireHitscan(w);
    if (isRotW(w)) { S.rotFire(null, w.rate < .08 ? .62 : w.rate < .12 ? .8 : 1.05, w.rate < .12 ? .34 : 0); rotKick(w.m.root); } else S.gun(w.snd, null); muzzleFx(w, w.pellets ? 1.4 : w.type === 'bolt' ? 1.6 : w.id === 'revolver' ? 1.3 : 1);
    if (w.type !== 'pump' && w.type !== 'bolt' && w.id !== 'revolver' && w.id !== 'shorty') ejectShell(w);
    if (w.type === 'gunblade' && hit && w.ammo > 0) wc.pendingMode = 'sword';
  }
  doRecoil(w); updateAmmoUI();
  return true;
}
function fireProjWeapon(w) {
  aimBasis();
  const d = coneDir(spreadNow());
  let start = _o.clone().addScaledVector(d, .45).addScaledVector(_r, .06);
  if (rayMap(_o, d, .6)) start = _o.clone();
  if (w.proj === 'bolt') { spawnProj('bolt', start, d.multiplyScalar(w.projSpeed), { dmg: w.dmg, head: w.head, src: w, life: 6 }); S.xbow(); }
  else if (w.proj === 'pebble') { spawnProj('pebble', start, d.multiplyScalar(w.projSpeed), { dmg: w.dmg, head: w.head, src: w, life: 5 }); S.snap(.75); wc.nockP = 0; wc.stringVib = 0; }
  else { spawnProj('flare', start, d.multiplyScalar(w.projSpeed), { dmg: w.dmg, head: w.head, src: w, life: 5 }); S.flare(); muzzleFx(w, 1.4); }
}
function fireRocket(w) {
  aimBasis();
  const d = coneDir(spreadNow());
  const chk = rayMap(_o, d, 1.0);
  w.m.P.rocket.visible = false; S.launch(); muzzleFx(w, 1.3);
  if (chk) { explode(chk.p.clone().addScaledVector(chk.n, .1), chk.n, rotBlast(ROCKET_BLAST, isRotW(cur()))); return; } // point blank (against a wall) → instant blast
  const start = _o.clone().addScaledVector(d, .6).addScaledVector(_r, .12).addScaledVector(_u, -.08);
  spawnProj('rocket', start, d.multiplyScalar(40), { life: 6 });
  const back = _o.clone().addScaledVector(_f, -.4).addScaledVector(_r, .2);
  for (let i = 0; i < 4; i++) puff(back, _f.clone().multiplyScalar(-rand(2, 4)).add(new V3(rand(-.5, .5), rand(0, .5), rand(-.5, .5))), .3, 1.4, .9, .35, 0xdcdcdc);
}
function flameTick(w) {
  aimBasis(); const muz = muzzleWorld(w);
  const hit = rayMap(_o, _f, w.range); const reach = hit ? hit.t : w.range;
  for (let i = 0; i < 3; i++) {
    const v = _f.clone().multiplyScalar(rand(12, 16)).add(new V3(rand(-1, 1), rand(-.6, 1), rand(-1, 1)));
    puff(muz.clone().addScaledVector(_f, .2), v, rand(.15, .3), rand(1.3, 2.2), Math.min(.55, reach / 14 + .05), .9, isRotW(w) ? 0x8dff2e : 0xffffff, true, isRotW(w) ? TX.smoke : TX.flame);
  }
  if (Math.random() < .4) puff(muz.clone().addScaledVector(_f, reach * .7), new V3(0, 1.2, 0), .5, 2, .9, .25, 0x555048);
  if (hit && Math.random() < .3) spark(hit.p, hit.n.clone().multiplyScalar(2), 0xffa040, .5, -1);
  worldFlash(muz.clone().addScaledVector(_f, 2), isRotW(w) ? 0x7dff2a : 0xff8a3a, 14, .1, 8);
  for (const b of targetsOfPlayer()) {
    const c = new V3(b.pos.x, b.pos.y + 1, b.pos.z), to = c.clone().sub(_o), d = to.length();
    if (d > w.range + .4) continue; to.multiplyScalar(1 / d);
    if (to.dot(_f) < .86 && d > 1.4) continue;
    if (rayMap(_o, to, Math.max(0, d - .4))) continue;
    damageBot(b, w.dmg, false, w, c, false, true); igniteEnt(b, 3, player);
  }
  shake = Math.max(shake, .02); wc.lastShot = now;
}
function startAction(dur, hitAt, act = '') { wc.swing = 0; wc.flur = 0; wc.swingDur = dur; wc.hitAt = hitAt; wc.swingHit = false; wc.act = act; if (isRotW(cur())) { S.rotFire(null, .7, .5); rotKick(cur().m.root); } }
const DASH_K = 1.28, SLIDE_K = 1.25; // how much quicker a dash / slide covers the same distance
// the spear: hold right click to brace and level it, let go to charge. The longer the wind-up, the further it carries you
function chargeTick(w, dt, canAct) {
  const c = w && w.dash && w.dash.charge ? w.dash : null, ok = c && canAct && wc.state === 'idle' && !wc.quick && w._dcd <= 0 && player.dashT <= 0 && wc.swing < 0;
  if (!ok) { if (wc.chg >= 0) wc.chg = -1; if (c && input.rPress > 0 && w._dcd > 0) input.rPress = 0; return; }
  if (wc.chg >= 0) {
    const was = wc.chg; wc.chg = Math.min(1, wc.chg + dt / c.charge); player.sprinting = false;
    if (!input.R) { const k = wc.chg; wc.chg = -1; tryDash(w, { ...c, t: c.t * lerp(c.min, c.max, k) }); player.dashDmg = lerp(25, 60, k); S.swing(.8 + k * .5); if (k > .6) { S.whoosh(null, .7 + k * .5); worldFlash(player.pos, 0xff5a2a, 6 * k, .15, 9); } vmImpulse([0, 0, -.06, -.1, 0, 0]); return; }
    if (was < 1 && wc.chg >= 1) { S.clang(); S.beep(1500, .06, .12); vmImpulse([0, .01, .02, .05, 0, 0]); }
    if (Math.random() < dt * (6 + wc.chg * 40)) { vmRoot.updateMatrixWorld(true); aimBasis(); const p = muzzleWorld(w), a = rand(0, TAU), q = rand(.15, .4); p.addScaledVector(_r, Math.cos(a) * q).addScaledVector(_u, Math.sin(a) * q); spark(p, _r.clone().multiplyScalar(-Math.cos(a) * q * 4).addScaledVector(_u, -Math.sin(a) * q * 4), wc.chg >= 1 ? 0xffe0a0 : 0xff7a3a, .22, 0); }
  } else if (input.R) { input.rPress = 0; wc.chg = 0; S.draw(); }
}
function spearStreak(w) { aimBasis(); const m = muzzleWorld(w), k = wc.flur - 2; for (let i = 0; i < 7; i++) spark(m.clone().addScaledVector(_f, i * .12), _f.clone().multiplyScalar(9).addScaledVector(_r, rand(-.5, .5) + k * .4).addScaledVector(_u, rand(-.4, .4)), isRotW(w) ? rotHex(w) : i % 2 ? 0xffd9a8 : 0xff6a2a, .16, 0); vmImpulse([k * .004, 0, -.014, .02, 0, 0]); }
function tryDash(w, cfg) {
  player.dashDmg = 0;
  if (!cfg || w._dcd > 0 || player.dashT > 0 || !player.alive) return;
  w._dcd = cfg.cd; player.dashT = cfg.t / DASH_K; player.dashV = cfg.v * DASH_K; player.dashW = w; player.dashHit.clear();
  // along the view, up and down too
  { const c = Math.cos(player.pitch); player.dashDir.set(-Math.sin(player.yaw) * c, Math.sin(player.pitch), -Math.cos(player.yaw) * c); if (player.onGround && player.dashDir.y < .12) { player.dashDir.y = 0; player.dashDir.normalize(); } }
  if (player.dashDir.y > 0) { player.onGround = false; player.coyote = 0; } player.airLock = player.dashT + .05; S.dash(); shake = Math.max(shake, .08);
  updateAmmoUI(true);
}
// tap: open or move that gate. hold: take it back.
function gateInput(w, dt) {
  const h = wc.gh || (wc.gh = [0, 0]);
  for (const [k, b, i] of [['press', 'L', 0], ['rPress', 'R', 1]]) {
    const G = gates.G[i];
    if (input[k] > 0) { input[k] = 0; if (G) h[i] = 1e-4; else gateFire(w, i); }
    else if (h[i] > 0) {
      if (!G) h[i] = 0;
      else if (!input[b]) { h[i] = 0; G.hold = 0; gateFire(w, i); }
      else if ((h[i] += dt) >= .4) { h[i] = 0; gates.remove(i); w.ammo = Math.min(w.mag, w.ammo + 1); updateAmmoUI(true); }
      else G.hold = clamp((h[i] - .12) / .28, 0, 1);
    }
  }
}
function gateFire(w, i) {
  if (wc.cd > 0) return; if (w.ammo < 1) { S.empty(); return; }
  wc.cd = w.rate; aimBasis(); const mz = muzzleWorld(w), h = rayMap(_o, _f, 70), e = h ? h.p : _o.clone().addScaledVector(_f, 70); tracer(mz, e, i ? 0xff5ab4 : 0x2de2c9, 260, .05); doRecoil(w); S.xbow();
  if (gates.place(i, _o.clone(), _f.clone())) { w.ammo--; w._rf = 0; wc.lastShot = now; hint(gates.G[1 - i] ? '꾹 누르면 그 게이트가 사라져요' : i ? '왼쪽 클릭으로 다른 게이트' : '오른쪽 클릭으로 다른 게이트'); } else { S.empty(); hint('여기엔 열 수 없어요'); }
  updateAmmoUI(true);
}
function updateWeapon(dt) {
  if (wc.gh && (wc.gh[0] || wc.gh[1]) && (cur().type !== 'gate' || !player.alive || player.sprinting || game.menuOpen)) { wc.gh[0] = wc.gh[1] = 0; for (const g of gates.G) if (g) g.hold = 0; }
  const w = cur(); if (!w) return;
  fuelTick(dt);
  wc.cd -= dt; wc.bloom = Math.max(0, wc.bloom - dt * .08);
  input.press = Math.max(0, input.press - dt); input.rPress = Math.max(0, input.rPress - dt);
  for (const d of WD) if (d._dcd > 0) d._dcd -= dt;
  const canAct = player.alive && (game.state === 'fight' || isFree()) && !game.menuOpen;
  // sprinting: weapon held up, no attacks until you stop or release Shift
  const attackOK = canAct && !player.sprinting && wc.sprintK < .25 && player.reflectT <= 0;
  if (w.type === 'gunblade') { wc.trans = damp(wc.trans, wc.transTo, 14, dt); if (Math.abs(wc.trans - wc.transTo) < .002) wc.trans = wc.transTo; if (w.ammo <= 0 && w.mode === 'sword') setMode('gun'); }
  if (wc.state === 'equip') { wc.t += dt; if (wc.t >= (wc.equipT || w.equip)) wc.state = 'idle'; }
  if (wc.quick) { updateQuick(w, dt, canAct); if (cur() !== w) return; }
  if (wc.boltP < 1) {
    const prev = wc.boltP; wc.boltP = Math.min(1, wc.boltP + dt / w.bolt);
    for (const [t, s] of [[.05, 'boltUp'], [.25, 'boltBack'], [.55, 'boltFwd'], [.82, 'boltDown']]) if (prev < t && wc.boltP >= t) sfx(s);
    if (prev < .4 && wc.boltP >= .4) ejectShell(w);
  }
  if (wc.pumpP < 1) {
    const prev = wc.pumpP; wc.pumpP = Math.min(1, wc.pumpP + dt / .55);
    if (prev < .05 && wc.pumpP >= .05) { S.pump(); vmImpulse(IMP.pump); }
    if (prev < .45 && wc.pumpP >= .45) vmImpulse(IMP.pump, -1);
    if (prev < .4 && wc.pumpP >= .4) ejectShell(w);
  }
  if (w.id === 'sling' && wc.nockP < 1) wc.nockP = Math.min(1, wc.nockP + dt / w.nock);
  if (w.type === 'bow' && wc.nockP < 1) {
    const prev = wc.nockP; wc.nockP = Math.min(1, wc.nockP + dt / w.nock);
    if (prev < .35 && wc.nockP >= .35) S.nock();
    if (wc.nockP >= 1) w.ammo = 1;
  }
  wc.stringVib += dt;
  if (w.spin) {
    const want = attackOK && input.L && wc.state === 'idle' && w.ammo > 0;
    const prev = wc.spinK; wc.spinK = clamp(wc.spinK + (want ? 1 : -.7) * dt / w.spin, 0, 1);
    if (prev === 0 && wc.spinK > 0) S.spinUp();
    if (prev >= 1 && wc.spinK < 1) S.spinDown();
    wc.spinAng += wc.spinK * 40 * dt;
  }
  if (wc.state === 'reload') {
    wc.relT = (wc.relT || 0) + dt;
    if (w.type === 'pump') updateShotgunReload(w, dt);
    else {
      const prev = wc.reloadP; wc.reloadP = Math.min(1, wc.reloadP + dt / reloadTime(w));
      if (w.events) for (const [t, s] of w.events) if (prev < t && wc.reloadP >= t) {
        if (wc.tac && (s === 'boltBack' || s === 'boltFwd' || s === 'slideRel')) continue;
        sfx(s); if (s === 'eject') revolverEject(w);
        if (s === 'magOut') { if (!wc.tac) S.magDrop(); if (w.id === 'dual') { dropMag(w.m.P.R.mag, new V3(.12, -.5, 0)); dropMag(w.m.P.L.mag, new V3(-.12, -.5, 0)); } else dropMag(w.m.P.mag, new V3(-.12, -.5, .04)); }
      }
      if (w.type === 'bolt') for (const [t, s] of [[.6, 'boltUp'], [.68, 'boltBack'], [.8, 'boltFwd'], [.9, 'boltDown']]) if (prev < t && wc.reloadP >= t) sfx(s);
      if (w.id === 'shorty' && prev < .26 && wc.reloadP >= .26) { ejectShell(w, 'red'); ejectShell(w, 'red'); }
      if (w.id === 'flare' && prev < .28 && wc.reloadP >= .28) ejectShell(w, 'red');
      if (w.type === 'rocket' && prev < .2 && wc.reloadP >= .2) w.m.P.rocket.visible = true;
      if (wc.reloadP >= 1) { w.ammo = w.mag; wc.state = 'idle'; wc.cd = .05; vmImpulse(IMP.done); updateAmmoUI(); }
    }
  }
  if (wc.swing >= 0) {
    wc.swing += dt / wc.swingDur;
    if (w.flurry && wc.act === 'melee') { const n = Math.floor(wc.swing * w.flurry + .62); if (n > wc.flur && wc.flur < w.flurry && player.alive) { wc.flur++; if (wc.flur > 1) S.swing(1.45 + wc.flur * .1); spearStreak(w); meleeHit(w); } }
    else if (!wc.swingHit && wc.swing >= wc.hitAt) { wc.swingHit = true; if (player.alive) actionHit(w); }
    if (wc.swing >= 1) wc.swing = -1;
  }
  if (wc.pendingMode && wc.cd <= w.rate * .35 && wc.swing < 0) { setMode(wc.pendingMode); wc.pendingMode = null; }
  const wantAds = input.R && canAds() && canAct;
  if (wantAds !== !!wc.wasAds) { wc.wasAds = wantAds; vmImpulse(wantAds ? [0, -.012, .012, -.06, 0, .05] : [0, .006, -.008, .05, 0, -.04]); }
  const spr = !!player.sprinting; if (spr !== !!wc.wasSpr) { wc.wasSpr = spr; vmImpulse(spr ? [.006, -.012, 0, .14, -.04, -.12] : [-.004, .01, 0, -.1, .03, .1]); }
  wc.ads = damp(wc.ads, wantAds ? 1 : 0, w.adsSpeed, dt); if (wc.ads < .001) wc.ads = 0;
  if (wc.sawOn && (!attackOK || w.type !== 'saw' || !(input.L || (wc.quick && wc.quick.saw > 0)) || w.ammo <= 0 || wc.state !== 'idle')) stopSaw();
  if (wc.flameOn && (!attackOK || w.type !== 'flame' || !input.L || w.ammo <= 0 || wc.state !== 'idle')) stopFlame();
  chargeTick(w, dt, canAct);
  if (!canAct) { wc.burstLeft = 0; if (w.type === 'bow') { wc.drawing = false; wc.draw = damp(wc.draw, 0, 10, dt); } return; }
  // right-click abilities
  if (input.rPress > 0) {
    if (w.type === 'gunblade' && w.mode === 'sword' && wc.trans > .9) { input.rPress = 0; tryDash(w, w.swordDash); }
    else if (w.dash && !w.dash.charge) { input.rPress = 0; tryDash(w, w.dash); }
    else if (w.collapse) { input.rPress = 0; warpCollapse(w); }
    else if (w.reflect) { input.rPress = 0; startReflect(w); }
  }
  if (wc.burstLeft > 0) {
    wc.burstT -= dt;
    if (wc.burstT <= 0) {
      if (w.ammo > 0 && wc.state === 'idle') { shoot(); wc.burstLeft--; wc.burstT = w.burstGap; if (wc.burstLeft === 0) wc.cd = w.rate; }
      else { wc.burstLeft = 0; wc.cd = w.rate; }
    }
  }
  if (wc.state === 'reload' && w.type === 'pump') {
    if (attackOK && (input.press > 0 || input.L) && w.ammo > 0 && wc.shellPhase === 'shell' && !wc.needPump) { settleReload(); wc.state = 'idle'; wc.cd = .12; input.press = 0; }
    return;
  }
  if (wc.state !== 'idle') return;
  if (!attackOK) { if (w.type === 'bow' && wc.drawing) { wc.drawing = false; wc.draw = 0; } return; }
  if (wc.quick && !(wc.quick.saw > 0)) return;
  switch (w.type) {
    case 'bow': updateDraw(w, dt); return;
    case 'melee':
      if ((input.L || input.press > 0) && wc.cd <= 0 && wc.swing < 0 && !(wc.chg >= 0)) { input.press = 0; meleeSwing(w); }
      return;
    case 'saw':
      if (w.ammo <= 0 || w.over) { if ((input.press > 0 || input.L) && wc.cd <= 0) { input.press = 0; wc.cd = .5; hint('연료 과열 · 자동 충전 중'); S.click(300, .3, .06); } return; }
      if (input.L || (wc.quick && wc.quick.saw > 0)) {
        if (!wc.sawOn) { wc.sawOn = true; wc.sawT = 0; S.sawStart(); }
        wc.sawT -= dt;
        if (wc.sawT <= 0) { wc.sawT = w.tick; const hit = meleeHit(w); w.ammo = Math.max(0, w.ammo - (hit ? 2 : 1.1)); S.sawCut(hit); if (hit) shake = Math.max(shake, .05); updateAmmoUI(); if (w.ammo <= 0) { w.over = true; stopSaw(); } }
      }
      return;
    case 'flame':
      if (w.ammo <= 0 || w.over) { if ((input.press > 0 || input.L) && wc.cd <= 0) { input.press = 0; wc.cd = .5; hint('연료 과열 · 자동 충전 중'); S.click(300, .3, .06); } return; }
      if (input.L) { if (!wc.flameOn) { wc.flameOn = true; wc.flameT = 0; S.flameStart(); } wc.flameT -= dt; if (wc.flameT <= 0) { wc.flameT = w.tick; w.ammo--; flameTick(w); updateAmmoUI(); } }
      return;
    case 'throw':
      if (w.ammo <= 0) { if (wc.cd <= 0 && wc.swing < 0) startReload(); return; }
      if ((input.L || input.press > 0) && wc.cd <= 0 && wc.swing < 0) { input.press = 0; wc.cd = w.rate; startAction(.42, .32, 'throw'); S.throwIt(); }
      return;
    case 'util': updateUtil(w); return;
    case 'gate': gateInput(w, dt);
      return;
  }
  if (w.type === 'gunblade' && w.mode === 'sword') {
    if (input.press > 0 && wc.cd <= 0 && wc.trans > .9 && wc.swing < 0) { input.press = 0; wc.cd = w.swordRate; startAction(w.swordRate, .3, 'sword'); S.swing(); }
    return;
  }
  if (w.type === 'gunblade' && wc.trans > .1) return;
  if (w.ammo <= 0) {
    if (wc.cd <= 0 && wc.burstLeft === 0 && (w.type !== 'bolt' || wc.boltP >= 1)) { if (input.press > 0) { S.empty(); input.press = 0; } startReload(); }
    return;
  }
  if (wc.autoReload && wc.cd <= 0 && wc.boltP >= 1) { wc.autoReload = false; startReload(); return; }
  if (wc.cd > 0) return;
  if (w.type === 'bolt' && wc.boltP < 1) return;
  if (w.type === 'pump' && wc.pumpP < 1) return;
  if (w.type === 'auto') { if (input.L && (!w.spin || wc.spinK >= 1)) { shoot(); wc.cd = w.rate; } }
  else if (w.type === 'burst') { if (input.press > 0 && wc.burstLeft === 0) { input.press = 0; wc.burstLeft = w.burst; wc.burstT = 0; wc.cd = 99; } }
  else if (input.press > 0) {
    input.press = 0; shoot(); wc.cd = w.rate;
    if (w.type === 'pump' && w.ammo > 0) wc.pumpP = 0;
    if (w.type === 'bolt' && w.ammo > 0) wc.boltP = 0;
  }
}
function updateShotgunReload(w, dt) {
  wc.shellT += dt;
  if (wc.shellPhase === 'start') { if (wc.shellT >= .28) { wc.shellPhase = 'shell'; wc.shellT = 0; } }
  else if (wc.shellPhase === 'shell') {
    const p = wc.shellT / w.shellT;
    if (p >= .62 && !wc.inserted) { wc.inserted = true; w.ammo = Math.min(w.mag, w.ammo + 1); sfx('shellIn'); updateAmmoUI(); }
    if (p >= 1) { wc.inserted = false; wc.shellT = 0; if (w.ammo >= w.mag) { wc.shellPhase = 'end'; if (wc.needPump) { S.pump(); vmImpulse(IMP.pump); } } }
  } else if (wc.shellPhase === 'end') { if (wc.shellT >= (wc.needPump ? .6 : .3)) { wc.state = 'idle'; wc.needPump = false; wc.cd = .05; vmImpulse(IMP.done); } }
}
function updateDraw(w, dt) {
  if (input.L && wc.nockP >= 1 && w.ammo > 0) {
    if (!wc.drawing) { wc.drawing = true; w.proj === 'arrow' ? S.draw() : S.stretch(); }
    wc.draw = Math.min(1, wc.draw + dt / w.drawTime);
  } else if (wc.drawing) {
    wc.drawing = false;
    if (wc.draw > .12) fireDrawn(w, wc.draw);
    wc.draw = 0;
  } else wc.draw = damp(wc.draw, 0, 12, dt);
}
function fireDrawn(w, ch) {
  aimBasis();
  const d = coneDir(spreadNow() + (1 - ch) * .01), start = _o.clone().addScaledVector(d, .3);
  const dmg = lerp(w.dmg, w.dmgMax, ch * ch);
  if (w.proj === 'arrow') spawnProj('arrow', start, d.multiplyScalar(28 + 62 * ch), { dmg, head: w.head, src: w, life: 8 });
  else spawnProj('pebble', start, d.multiplyScalar(26 + 40 * ch), { dmg, head: w.head, src: w, life: 4 });
  w.ammo = 0; wc.nockP = 0; wc.stringVib = 0; wc.lastShot = now;
  w.proj === 'arrow' ? S.twang(ch) : S.snap(ch); doRecoil(w); updateAmmoUI();
}
function revolverEject(w) {
  vmRoot.updateMatrixWorld(true);
  const p = new V3(); w.m.P.cyl.getWorldPosition(p);
  for (let i = 0; i < 6; i++) ejectShell(w, 'brass', p.clone().add(new V3(rand(-.01, .01), rand(-.01, .01), .02)));
}
function actionHit(w) {
  switch (wc.act) {
    case 'melee': meleeHit(w); break;
    case 'sword': swordHit(w); break;
    case 'throw': throwDagger(w); break;
    case 'det': detonateC4(); break;
    case 'util': useUtil(w); break;
  }
}
function swordHit(w) {
  const hit = meleeHit({ ...w, dmg: w.swordDmg, range: 3.4, arc: .55, id: 'gbsword', type: 'melee' });
  if (hit) { wc.pendingMode = 'gun'; S.clang(); }
  player.vel.x += _f.x * 3.5; player.vel.z += _f.z * 3.5;
}
function meleeHit(w) {
  aimBasis();
  let best = null, bd = 1e9;
  for (const b of targetsOfPlayer()) {
    const c = new V3(b.pos.x, b.pos.y + 1.0, b.pos.z), to = c.clone().sub(_o), d = to.length();
    if (d > w.range + .35) continue;
    const dir = to.clone().normalize();
    if (dir.dot(_f) < w.arc && d > 1.1) continue;
    if (rayMap(_o, dir, Math.max(0, d - .35))) continue;
    if (d < bd) { bd = d; best = b; }
  }
  if (best) {
    const p = new V3(best.pos.x, best.pos.y + 1.2, best.pos.z);
    let dmg = w.dmg * SB('melee');
    if (w.backstab) {
      const bf = new V3(-Math.sin(best.yaw), 0, -Math.cos(best.yaw)), tp = new V3(player.pos.x - best.pos.x, 0, player.pos.z - best.pos.z).normalize();
      if (bf.dot(tp) < -.15) { dmg = 999; S.backstab(); }
    }
    damageBot(best, dmg, false, w, p, true);
    if (w.id === 'spear') for (const o of targetsOfPlayer()) { // the spear runs through everyone lined up behind the first
      if (o === best) continue; const c = new V3(o.pos.x, o.pos.y + 1.0, o.pos.z), to = c.clone().sub(_o), d = to.length();
      if (d > w.range + .5 || to.normalize().dot(_f) < .9 || rayMap(_o, to, Math.max(0, d - .35))) continue;
      damageBot(o, dmg * .8, false, w, c, true); burst(c, 10, null, 5, 0xff7050, .35);
    }
    if (w.id === 'fists') S.punch(); else if (w.id === 'hammer') S.smash(); else if (w.id === 'bat') S.wood(); else if (w.type !== 'saw') S.stab();
    burst(p, w.type === 'saw' ? 6 : 16, null, w.type === 'saw' ? 5 : 6, w.type === 'saw' ? 0xffd070 : 0xff7050, .4);
    if (w.knock) { const f = new V3(_f.x, 0, _f.z).normalize(); best.vel.addScaledVector(f, w.knock * rk(w)); best.vel.y += w.lift || 5; best.onGround = false; shake = Math.max(shake, .2); }
    if (w.type !== 'saw') { shake = Math.max(shake, .1); vmImpulse([0, 0, .02, -.12, 0, 0]); }
    return true;
  }
  const h = rayMap(_o, _f, w.range);
  if (h) { burst(h.p, w.type === 'saw' ? 4 : 10, h.n, 5, 0xffd080, .3); if (w.type !== 'saw') { S.click(w.id === 'fists' ? 600 : 3000, .5, .05); vmImpulse([0, 0, .025, -.15, 0, 0]); } if (w.id === 'hammer') { shake = Math.max(shake, .15); decal(h.p, h.n, .5, scMat); } }
  return false;
}
function throwDagger(w) {
  if (w.ammo <= 0) return;
  aimBasis(); const d = coneDir(w.spread);
  const start = _o.clone().addScaledVector(d, .4).addScaledVector(_r, .1);
  if (rayMap(_o, d, .5)) start.copy(_o);
  spawnProj('dagger', start, d.multiplyScalar(w.projSpeed), { dmg: w.dmg, head: w.head, src: w, life: 6 });
  w.ammo--; updateAmmoUI(); wc.lastShot = now;
}
// ---------- utilities ----------
const UTIL_TIMING = { medkit: [1.0, .62], horn: [1.1, .3], iceray: [.6, .22] };
function utilPress(w) {
  if (w.util === 'c4' && wc.c4) { wc.cd = .35; startAction(.3, .12, 'det'); S.click(2600, .5, .03); return true; }
  if (w.ammo <= 0) { S.empty(); hint(isFree() ? '잠시 후 다시 채워집니다' : '이번 라운드에 쓸 수 있는 수량을 모두 썼습니다'); return false; }
  if (w.util === 'medkit' && player.hp >= 100) { hint('체력이 가득 차 있습니다'); return false; }
  const [dur, hitAt] = UTIL_TIMING[w.util] || [.55, .4];
  startAction(dur, hitAt, 'util'); wc.cd = dur + .08;
  if (w.util === 'medkit') S.zip(); else if (w.util !== 'horn' && w.util !== 'iceray') { if (['grenade', 'flash', 'smoke'].includes(w.util)) S.pin(); S.throwIt(); }
  return true;
}
function updateUtil(w) {
  if (input.press > 0 && wc.cd <= 0 && wc.swing < 0) { input.press = 0; utilPress(w); }
}
function meleeSwing(w) {
  if (isAwk(w)) power.onSwing(w); wc.cd = w.rate; wc.combo = !wc.combo; startAction(w.swingT || w.rate, w.hitAt, 'melee');
  // magnetic lunge: a light step toward the nearest enemy in front, so swings connect
  aimBasis(); let best = null, bd = w.range + 2.2;
  for (const b of targetsOfPlayer()) { const to = _tmp.set(b.pos.x - player.pos.x, 0, b.pos.z - player.pos.z), d = to.length(); if (d < bd && d > .9 && to.normalize().dot(_tmp2.set(_f.x, 0, _f.z).normalize()) > .55 && Math.abs(b.pos.y - player.pos.y) < 1.6) { bd = d; best = b; } }
  if (best) { const k = Math.min(9, (bd - .9) * 4.5); _tmp.set(best.pos.x - player.pos.x, 0, best.pos.z - player.pos.z).normalize(); player.lunge = { x: _tmp.x * k, z: _tmp.z * k, t: .16 }; }
  if (w.id === 'hammer' || w.id === 'bat') S.heavySwing(); else S.swing(w.id === 'fists' ? 1.4 : w.id === 'katana' ? 1.2 : 1);
}
function startReflect(w) {
  if (!w.reflect || w._dcd > 0 || player.reflectT > 0 || !player.alive) return false;
  player.reflectT = w.reflect.t; w._dcd = w.reflect.cd; wc.swing = -1; wc.guardT0 = now; S.swing(1.3);
  S.guard(); vmImpulse([0, .02, 0, .22, 0, .12]); updateAmmoUI(true); return true;
}
// Q = quick melee, a right click during it = its skill, E = quick utility; returns to the previous weapon afterwards
function quickUse(kind) {
  const canAct = player.alive && (game.state === 'fight' || isFree()) && !game.menuOpen;
  if (!canAct || wc.quick) return;
  if (kind !== 'm' && meleeOnly()) { hint('근접 무기만 쓸 수 있어요'); return; }
  const si = kit.findIndex(x => x.slot === kind); if (si < 0) { hint(kind === 'm' ? '근접 무기가 없습니다' : '유틸리티가 없습니다'); return; }
  const w = kit[si];
  if (kind === 'u' && !(w.util === 'c4' && wc.c4)) {
    if (w.ammo <= 0) { S.empty(); hint(isFree() ? '잠시 후 다시 채워집니다' : '이번 라운드에 쓸 수 있는 수량을 모두 썼습니다'); return; }
    if (w.util === 'medkit' && player.hp >= 100) { hint('체력이 가득 차 있습니다'); return; }
  }
  player.sprinting = false; wc.sprintK = Math.min(wc.sprintK, .2); input.press = 0;
  const ret = wc.slot === si ? -1 : wc.slot;
  if (wc.slot !== si) equip(si, true, kind === 'm' ? .13 : .16, true);
  else if (wc.state === 'reload') { settleReload(); wc.state = 'idle'; }
  wc.quick = { ret, kind, started: false, saw: 0, t: 0 };
}
function updateQuick(w, dt, canAct) {
  const q = wc.quick; q.t += dt; if (q.kind === 'm' && input.rPress > 0) { input.rPress = 0; input.R = false; q.want = true; }
  if (!canAct) { wc.quick = null; return; }
  if (!q.started) {
    if (wc.state !== 'idle' || wc.swing >= 0) return;
    q.started = true; wc.cd = 0; input.press = 0;
    if (q.kind === 'u') { if (!utilPress(w)) q.fail = true; }
    else if (w.type === 'saw') { if (w.ammo > 0) q.saw = .7; }
    else meleeSwing(w);
    return;
  }
  if (q.want && !q.sk && w.type === 'melee') { // the swing turns into the skill
    q.want = false; if (!w.dash && !w.reflect) { } else if (w._dcd > 0) hint(`${w.name} 스킬 ${w._dcd.toFixed(1)}초`, .9);
    else { q.sk = true; wc.swing = -1; if (w.reflect) startReflect(w); else { const c = w.dash; if (c.charge) { tryDash(w, { ...c, t: c.t * lerp(c.min, c.max, .6) }); player.dashDmg = 46; S.whoosh(null, .9); } else tryDash(w, c); S.swing(1.1); } }
  }
  if (q.saw > 0) { q.saw -= dt; if (q.saw > 0) return; }
  if (!q.fail && q.t < 5 && (wc.swing >= 0 || player.dashT > 0 || player.reflectT > 0 || q.t < .12)) return;
  wc.quick = null;
  if (q.ret >= 0 && q.ret < kit.length) equip(q.ret, true, .22);
}
function useUtil(w) {
  if (w.ammo <= 0) return;
  w.ammo--; updateAmmoUI(true);
  if (w.util === 'medkit') { player.hp = Math.min(admMaxHp(), player.hp + w.heal * rk(w) * SB('heal')); updateHP(); S.heal(); healT = .6; return; }
  if (w.util === 'horn') { player.buffT = 6 * rk(w); player.buffK = 1 + .35 * rk(w); S.horn(); message('전쟁의 뿔', '', 1); return; }
  if (w.util === 'iceray') { fireIceRay(w); return; }
  aimBasis();
  const speeds = { grenade: 18, flash: 20, smoke: 18, molotov: 17, c4: 15, mine: 9, pad: 9 };
  const v = _f.clone().multiplyScalar(speeds[w.util] || 15); v.y += w.util === 'mine' || w.util === 'pad' ? 2 : 3.5;
  v.x += player.vel.x * .4; v.z += player.vel.z * .4;
  let start = _o.clone().addScaledVector(_f, .5).addScaledVector(_r, .15).addScaledVector(_u, -.1);
  if (rayMap(_o, start.clone().sub(_o).normalize(), .65)) start = _o.clone();
  const q = spawnProj(w.util, start, v, { src: w, life: w.util === 'c4' || w.util === 'mine' || w.util === 'pad' ? 999 : 12 });
  if (w.util === 'c4') wc.c4 = q;
  if (w.util === 'molotov') S.ignite(null);
}
function detonateC4() {
  const q = wc.c4; wc.c4 = null; updateAmmoUI(true);
  if (!q) return;
  const i = projs.indexOf(q); if (i >= 0) projs.splice(i, 1); scene.remove(q.g);
  explode(q.p.clone(), q.n || new V3(0, 1, 0), rotBlast(C4_BLAST, q.rot));
}

// ================= PROJECTILES / AREAS =================
const ROCKET_BLAST = { dmg: 80, r: 5.5, knock: 11, self: 22, name: 'RPG' };
const GRENADE_BLAST = { dmg: 74, r: 5, knock: 8, self: 30, name: '수류탄' };
const C4_BLAST = { dmg: 85, r: 6, knock: 14, self: 30, name: 'C4', big: 1.2 };
const MINE_BLAST = { dmg: 72, r: 3.5, knock: 8, self: 25, name: '지뢰' };
const PDEF = { rocket: { g: 0 }, arrow: { g: 9.8 }, bolt: { g: 3 }, flare: { g: 7 }, dagger: { g: 5 }, pebble: { g: 9.8 }, grenade: { g: 14 }, flash: { g: 14 }, smoke: { g: 14 }, molotov: { g: 14 }, c4: { g: 14 }, mine: { g: 16 }, pad: { g: 16 } };
const projs = [], areas = [], pads = [];
const _z = new V3(0, 0, -1), _y = new V3(0, 1, 0);
function flareModel() {
  const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd0a0 })); g.add(m);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0xff6a2a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.set(1.1, 1.1, 1); g.add(s); return g;
}
function spawnProj(type, p, v, extra = {}) {
  let g;
  const mine = shop && !(extra && extra.owner && extra.owner !== player);
  if (type === 'rocket') g = mine ? shop.thrown('rp', rocketModel) : rocketModel();
  else if (type === 'arrow') { g = new THREE.Group(); arrowModel(g).position.z = .38; }
  else if (type === 'bolt') { g = new THREE.Group(); const a = arrowModel(g); a.scale.setScalar(.6); a.position.z = .22; }
  else if (type === 'flare') g = flareModel();
  else g = mine && byId[type === 'dagger' ? 'daggers' : type] ? shop.thrown(type === 'dagger' ? 'daggers' : type, () => thrownModel(type)) : thrownModel(type);
  g.position.copy(p); scene.add(g);
  const q = Object.assign({ type, g, p: p.clone(), v: v.clone(), life: 8, age: 0, bounces: 0, stuck: false, rest: false, n: null, trail: 0, armT: 0, beep: 0, owner: player }, extra);
  if (q.owner === player && ROT_P.has(type) && isRotW(cur())) { q.rot = true; S.rotFire(null, .9); rotKick(cur().m.root); }
  projs.push(q); return q;
}
function removeProj(i) { const q = projs[i]; scene.remove(q.g); projs.splice(i, 1); if (q === wc.c4) { wc.c4 = null; updateAmmoUI(true); } }
const lvl = () => base && base.live && base.live.diff || game.diff; // bots in a sparring match use its own setting
function clearWorldObjects() {
  gates.reset(); if (base) base.stop(); blastQ.length = 0; if (power) power.reset(game.mode !== 'story');
  for (const q of projs) scene.remove(q.g); projs.length = 0; wc.c4 = null;
  for (const p of pads) scene.remove(p.g); pads.length = 0;
  areas.length = 0;
  for (const d of decals) d.visible = false;
}
const ROT_P = new Set(['arrow', 'bolt', 'pebble', 'flare', 'dagger', 'rocket', 'grenade', 'flash', 'smoke', 'molotov', 'c4', 'mine', 'pad']);
// a blast config, stronger when the thing that blew up was rotted
const rotBlast = (c, rot) => rot ? { ...c, r: c.r * 1.1, knock: c.knock * 1.2, rot: true } : c;
function reflect(v, n, rest, fric = .8) { const dn = v.dot(n); v.addScaledVector(n, -(1 + rest) * dn); const vn = n.clone().multiplyScalar(v.dot(n)); const vt = v.clone().sub(vn).multiplyScalar(fric); v.copy(vt.add(vn)); }
function updateProjs(dt) {
  for (let i = projs.length - 1; i >= 0; i--) {
    const q = projs[i]; q.age += dt; q.life -= dt;
    if (q.type === 'grenade' && q.age >= 2.2) { explode(q.p.clone().add(new V3(0, .1, 0)), q.rest ? new V3(0, 1, 0) : null, { ...rotBlast(GRENADE_BLAST, q.rot), owner: q.owner }); removeProj(i); continue; }
    if (q.type === 'flash' && q.age >= 1.5) { flashBurst(q.p.clone().add(new V3(0, .15, 0)), q.owner, q.rot ? 1.2 : 1); removeProj(i); continue; }
    if (q.type === 'smoke' && q.age >= 1.5) { makeSmoke(q.p.clone(), q.rot ? 1.2 : 1); removeProj(i); continue; }
    if (q.life <= 0) { if (q.type === 'rocket') explode(q.p.clone(), null, { ...rotBlast(ROCKET_BLAST, q.rot), owner: q.owner }); removeProj(i); continue; }
    if (q.stuck || q.rest) {
      if (q.type === 'c4') { q.beep -= dt; if (q.beep <= 0) { q.beep = 1; S.c4beep(q.p); } }
      if (q.type === 'mine') {
        q.armT -= dt;
        if (q.armT <= 0 && !q.armed) { q.armed = true; S.mineArm(q.p); }
        if (q.armed) for (const b of enemiesOf(q.owner)) if (Math.hypot(b.pos.x - q.p.x, b.pos.z - q.p.z) < 1.5 && Math.abs(b.pos.y - q.p.y) < 1.2) { explode(q.p.clone().add(new V3(0, .2, 0)), new V3(0, 1, 0), { ...rotBlast(MINE_BLAST, q.rot), owner: q.owner }); removeProj(i); break; }
      }
      continue;
    }
    const pd = PDEF[q.type]; q.v.y -= pd.g * dt;
    const step = q.v.length() * dt; if (step < 1e-6) continue;
    const dir = q.v.clone().multiplyScalar(1 / (step / dt));
    const hm = rayMap(q.p, dir, step); let maxT = hm ? hm.t : step, hitBot = null, hb = null;
    for (const b of enemiesOf(q.owner)) { const h = rayBot(q.p, dir, b, maxT, q.type === 'rocket' ? .15 : .07); if (h) { maxT = h.t; hitBot = b; hb = h; } }
    if (hitBot || hm) {
      const hp = q.p.clone().addScaledVector(dir, maxT), n = hitBot ? dir.clone().negate() : hm.n;
      onImpact(q, i, hp, n, hitBot, hb, dir);
      continue;
    }
    q.p.addScaledVector(dir, step); q.g.position.copy(q.p);
    if (q.rot && (q.rotT = (q.rotT || 0) - dt) <= 0) { q.rotT = .016; spark(q.p, new V3(rand(-.4, .4), rand(-.2, .3), rand(-.4, .4)), 0x9aff2a, rand(.4, .8), 3); if (Math.random() < .35) puff(q.p, new V3(0, .1, 0), .1, .5, .7, .35, 0x6fae22); }
    if (q.type === 'rocket' || q.type === 'arrow' || q.type === 'dagger' || q.type === 'bolt') q.g.quaternion.setFromUnitVectors(_z, dir);
    else if (q.type !== 'flare') { q.g.rotation.x += dt * 9; q.g.rotation.z += dt * 5; }
    if (q.type === 'rocket') { q.trail -= dt; if (q.trail <= 0) { q.trail = .018; puff(q.p.clone().addScaledVector(dir, -.25), new V3(rand(-.3, .3), rand(0, .4), rand(-.3, .3)), .25, 1.1, 1.1, .4, 0xd8d8d8); spark(q.p.clone().addScaledVector(dir, -.2), dir.clone().multiplyScalar(-6).add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1))), 0xffa040, .15, 0); } }
    if (q.type === 'molotov' || q.type === 'flare') { q.trail -= dt; if (q.trail <= 0) { q.trail = q.type === 'flare' ? .02 : .05; spark(q.p.clone(), new V3(rand(-.5, .5), rand(0, 1), rand(-.5, .5)), 0xffa040, .4, -1); if (q.type === 'flare') puff(q.p.clone(), new V3(0, .5, 0), .15, .6, .6, .25, 0xffb080); } }
  }
}
function onImpact(q, i, hp, n, bot, hb, dir) {
  switch (q.type) {
    case 'rocket': explode(bot ? hp : hp.clone().addScaledVector(n, .15), bot ? null : n, { ...rotBlast(ROCKET_BLAST, q.rot), direct: bot, owner: q.owner }); removeProj(i); return;
    case 'arrow': case 'dagger': case 'bolt':
      if (bot) { hurt(bot, q.dmg * (hb.head ? q.head : 1), q.owner, { head: hb.head, w: q.src, p: hp }); burst(hp, 8, null, 4, 0xffb050, .3); if (q.type === 'dagger') S.stab(); removeProj(i); return; }
      q.g.position.copy(hp).addScaledVector(dir, q.type === 'arrow' ? -.3 : q.type === 'bolt' ? -.15 : -.05); q.g.quaternion.setFromUnitVectors(_z, dir); q.stuck = true; q.life = 5; q.p.copy(hp);
      burst(hp, 5, n, 3, 0xd8c8a8, .3); S.click(q.type === 'dagger' ? 3200 : 1200, .3, .05, 0, hp); return;
    case 'flare':
      if (bot) { hurt(bot, q.dmg * (hb.head ? q.head : 1), q.owner, { head: hb.head, w: q.src, p: hp }); igniteEnt(bot, 4, q.owner); }
      else { burst(hp, 20, n, 4, 0xffa040, .6); if (n.y > .5) areas.push({ kind: 'fire', p: hp.clone(), r: 1.2, life: 2.5, max: 2.5, t: 0, tick: 0, snd: 0, owner: q.owner }); }
      S.ignite(hp); removeProj(i); return;
    case 'pebble':
      if (bot) { hurt(bot, q.dmg * (hb.head ? q.head : 1) * Math.max(.55, 1 - .06 * q.bounces), q.owner, { head: hb.head, w: q.src, p: hp }); burst(hp, 6, null, 3, 0xc8c0b0, .3); removeProj(i); return; }
      q.bounces++; if (q.bounces > 7) { burst(hp, 6, n, 3, 0xc8c0b0, .3); removeProj(i); return; }
      reflect(q.v, n, .8, .95); q.p.copy(hp).addScaledVector(n, .04); S.bounce(hp); burst(hp, 4, n, 3, 0xd0c8b8, .2); return;
    case 'molotov': igniteAt(hp, n, q.owner, q.rot ? 1.2 : 1); removeProj(i); return;
    case 'c4':
      q.stuck = true; q.p.copy(hp).addScaledVector(n, .03); q.n = n.clone(); q.v.set(0, 0, 0); q.g.position.copy(q.p); q.g.quaternion.setFromUnitVectors(_y, n); S.click(1500, .6, .05, 0, hp); return;
    case 'mine': case 'pad':
      if (q.type === 'pad' && !bot) { makePad(hp, false, n, q.rot ? 1.2 : 1); removeProj(i); return; }
      if (n.y > .6 && !bot) {
        q.rest = true; q.p.copy(hp); q.g.position.copy(hp); q.g.rotation.set(0, rand(0, TAU), 0); q.armT = .9; S.click(1200, .6, .05, 0, hp); return;
      }
      reflect(q.v, n, .2, .5); q.p.copy(hp).addScaledVector(n, .05); return;
    default:
      reflect(q.v, n, .35, .7); q.p.copy(hp).addScaledVector(n, .04); q.g.position.copy(q.p);
      if (q.v.length() > 2) S.bounce(hp);
      if (n.y > .7 && q.v.length() < 1.5) { q.rest = true; q.v.set(0, 0, 0); }
  }
}
function explode(p, n, cfg) {
  const R = cfg.r;
  S.boom(p, cfg.big || 1); shake = Math.max(shake, clamp(.9 - p.distanceTo(player.pos) / 30, .1, .8));
  worldFlash(p, 0xff9a40, 120, .35, 18);
  puff(p, new V3(), .5, R * .9, .25, 1, 0xffc070, true, TX.dot); puff(p, new V3(), .5, R * .6, .4, .9, 0xff7030, true, TX.flash);
  for (let i = 0; i < 14; i++) puff(p.clone().add(new V3(rand(-.5, .5), rand(0, .6), rand(-.5, .5))), new V3(rand(-4, 4), rand(1, 5), rand(-4, 4)), .8, 3.2, rand(1.2, 2.2), .55, i < 5 ? 0x555048 : 0x9a948a);
  burst(p, 70, n, 14, 0xffa040, .8, 12); burst(p, 30, n, 7, 0xff5020, .5, 6);
  if (n) decal(p.clone().addScaledVector(n, -.15), n, n.y > .5 ? 3.2 : 2.4, scMat);
  const owner = cfg.owner || player, mul = owner === player || owner.net ? 1 : DIFF[lvl()].dmg;
  if (game.mode === 'online' && owner === player && !cfg.remote) netSend({ t: 'boom', p: [p.x, p.y, p.z], n: cfg.name, r: cfg.rot ? 1 : 0 });
  // online: each player's own client computes the splash it takes (from the 'boom' message), so no double hits
  if (!cfg.remote && !(game.mode === 'online' && owner === player)) for (const b of enemiesOf(owner)) {
    if (b === player) continue;
    const c = new V3(b.pos.x, b.pos.y + .9, b.pos.z), d = c.distanceTo(p);
    if (b === cfg.direct || d < R) { const dm = (b === cfg.direct ? cfg.dmg : lerp(cfg.dmg * .9, 20, d / R)) * mul; if (b.mob) { blastQ.push({ b, dm, src: WD.find(w => w.name === cfg.name) || { name: cfg.name }, p, own: owner, d, R }); continue; } coreBlast.p.copy(p); coreBlast.r = b === cfg.direct ? 99 : R; hurt(b, dm, owner, { name: cfg.name, p: c }); coreBlast.r = 0; b.vel.addScaledVector(c.clone().sub(p).normalize(), 8 * Math.max(0, 1 - d / R)); b.vel.y += 4; b.onGround = false; }
  }
  if (blastQ.length > 1) blastQ.sort((a, b) => a.d - b.d);
  if (owner === player && !cfg.remote) power.onBlast(p, cfg);
  if (player.alive) {
    const c = new V3(player.pos.x, player.pos.y + .9, player.pos.z), d = c.distanceTo(p);
    if (d < R) {
      const dir = c.clone().sub(p); if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0); dir.normalize();
      // always lift: rocket/C4 jumps work off walls as well as floors
      dir.y = Math.max(dir.y, .55); dir.normalize();
      const k = 1 - d / R;
      if (owner === player) {
        // your own blast = launch pad: strong, predictable flight (rocket / C4 / grenade jumps)
        const kk = .5 + .5 * k;
        // the push goes where you are steering (or already moving), so a forward rocket jump really flies forward
        const F = cfg.knock * 2 * kk + 4, kd = input.keys, fz = (kd.KeyW ? 1 : 0) - (kd.KeyS ? 1 : 0), fx = (kd.KeyD ? 1 : 0) - (kd.KeyA ? 1 : 0), sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), hv = Math.hypot(player.vel.x, player.vel.z);
        let wx = -sy * fz + cy * fx, wz = -cy * fz - sy * fx, wl = Math.hypot(wx, wz); if (!wl && hv > 3) { wx = player.vel.x; wz = player.vel.z; wl = hv; }
        if (wl) { wx /= wl; wz /= wl; const keep = Math.max(0, player.vel.x * wx + player.vel.z * wz), H = keep + Math.max(10, F * .72); player.vel.x = wx * H; player.vel.z = wz * H; player.vel.y += F * dir.y; }
        else player.vel.addScaledVector(dir, F);
        player.vel.y += 9 * kk;
        player.vel.y = Math.min(player.vel.y, 27); player.airLock = .4;
      } else { player.vel.addScaledVector(dir, cfg.knock * k + 2); player.vel.y += 3 * k; player.airLock = .25; }
      player.onGround = false;
      // your own explosives never hurt you (rocket / C4 jumps are free)
      if (owner !== player && isEnemy(owner, player)) hurt(player, lerp(cfg.dmg * .9, 20, d / R) * mul, owner, { name: cfg.name, from: p });
    } else if (cfg.direct === player && owner !== player) hurt(player, cfg.dmg * mul, owner, { name: cfg.name, from: p });
  }
}
// a blast in a crowd rolls outward: the nearest fall first, a handful every frame, so a full corridor never costs one long frame
const blastQ = [], _bk = new V3();
function blastTick(dt) {
  for (let i = 0, n = Math.min(blastQ.length, Math.max(4, Math.ceil(blastQ.length / 9))); i < n; i++) {
    const { b, dm, src, p, own, R } = blastQ.shift(); if (!b.alive) continue; const c = botChest(b), k = Math.max(0, 1 - c.distanceTo(p) / 7);
    coreBlast.p.copy(p); coreBlast.r = R || 0; if (own === player) damageBot(b, dm, false, src, c, false, true); else hurt(b, dm, own, { name: src.name, p: c }); coreBlast.r = 0;
    _bk.subVectors(c, p).normalize(); b.vel.addScaledVector(_bk, 8 * k); b.vel.y += 4; b.onGround = false;
  }
}
// how much of a show a kill gets: with many in a moment only the first few get all of it
const KB = { hot: 0, at: 0, w: '', L: new Map(), co: 0, fin: -9, fl: -9 };
function killHot() { KB.hot = Math.max(0, KB.hot - (now - KB.at) * 14) + 1; KB.at = now; return KB.hot; }
function flushKills() { for (const [k, e] of KB.L) addFeed(`${k} ▸ <span class="d">좀비</span>${e.n > 1 ? ` ×${e.n}` : ''}<em>${esc(e.w || '')}${e.h ? ' · 헤드샷' : ''}</em>`); KB.L.clear(); KB.w = ''; if (KB.co && shop) shop.addCoins(KB.co); KB.co = 0; updateScoreUI(); }
const sndAt = {}, once = (k, g = .025) => now - (sndAt[k] ?? -9) < g ? false : (sndAt[k] = now, true); // the same sound or number many times in one frame is only heard once
function flashBurst(p, owner = player, rk = 1) {
  S.flashbang(p); worldFlash(p, 0xffffff, 250, .3, 30);
  puff(p, new V3(), .4, 7, .35, 1, 0xffffff, true, TX.dot); burst(p, 40, null, 10, 0xffffff, .4);
  for (const b of enemiesOf(owner)) {
    if (b === player) continue;
    const e = new V3(b.pos.x, b.pos.y + 1.55, b.pos.z), d = e.distanceTo(p); if (d > 30) continue;
    if (!rayMap(p, e.clone().sub(p).normalize(), d)) b.blind = Math.max(b.blind, 4.2 * rk * (1 - d / 36));
  }
  aimBasis();
  const d = _o.distanceTo(p);
  if (d < 30 && player.alive && (owner === player || isEnemy(owner, player))) {
    const to = p.clone().sub(_o).normalize();
    if (!rayMap(_o, to, d - .2)) { const k = (to.dot(_f) > .3 ? 1 : .3) * (1 - d / 32); player.flashT = Math.max(player.flashT, 3.2 * k); if (k > .2) S.ring(k); }
  }
}
function makeSmoke(p, rk = 1) { S.hiss(p); areas.push({ kind: 'smoke', p: p.clone(), r: 4.6, life: 10 * rk, max: 10 * rk, t: 0 }); for (let i = 0; i < 10; i++) puff(p.clone().add(new V3(rand(-1, 1), rand(.2, 1), rand(-1, 1))), new V3(rand(-3, 3), rand(.5, 2), rand(-3, 3)), 1, 4.5, 3, .9, 0xdfe2e4); }
function igniteAt(p, n, owner = player, rk = 1) {
  let gp = p.clone();
  if (!n || n.y < .5) { const o = p.clone().addScaledVector(n || new V3(), .2); const h = rayMap(o, new V3(0, -1, 0), 30); gp = h ? h.p : new V3(p.x, 0, p.z); }
  S.glass(gp); S.ignite(gp); decal(gp.clone(), new V3(0, 1, 0), 5, scMat);
  areas.push({ kind: 'fire', p: gp, r: 3, life: 6 * rk, max: 6 * rk, t: 0, tick: 0, snd: 0, owner, rk });
  burst(gp, 30, new V3(0, 1, 0), 6, 0xffa040, .6);
}
const PAD_R = 1.7;
function makePad(p, quiet, n = new V3(0, 1, 0), rk = 1) {
  n = n.clone().normalize();
  const g = new THREE.Group(); const inner = !quiet && shop ? shop.thrown('pad', () => thrownModel('pad')) : thrownModel('pad'); g.add(inner); g.position.copy(p).addScaledVector(n, .02); scene.add(g);
  g.quaternion.setFromUnitVectors(_y, n);
  const ring = new THREE.Mesh(new THREE.RingGeometry(PAD_R * .82, PAD_R, 40), new THREE.MeshBasicMaterial({ color: 0x6bff7a, transparent: true, opacity: .7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring);
  inner.scale.setScalar(5.6);
  pads.push({ g, p: g.position.clone(), n, wall: n.y < .6, ring, cd: 0, rk }); if (!quiet) { S.click(1400, .6, .05, 0, p); S.mineArm(p); }
}
function smokeBlocks(a, b) {
  for (const s of areas) {
    if (s.kind !== 'smoke' || s.life < .8) continue;
    const ab = b.clone().sub(a), L = ab.length(); if (L < 1e-4) continue; ab.multiplyScalar(1 / L);
    const c = s.p.clone().add(new V3(0, 1.2, 0));
    const t = clamp(c.clone().sub(a).dot(ab), 0, L);
    if (a.clone().addScaledVector(ab, t).distanceTo(c) < s.r * .85) return true;
  }
  return false;
}
function updateAreas(dt) {
  for (let i = areas.length - 1; i >= 0; i--) {
    const a = areas[i]; a.life -= dt; a.t -= dt;
    if (a.life <= 0) { areas.splice(i, 1); continue; }
    if (a.kind === 'smoke') {
      if (a.t <= 0 && a.life > 1.5) { a.t = .1; const ang = rand(0, TAU), rr = rand(0, a.r * .8); puff(a.p.clone().add(new V3(Math.cos(ang) * rr, rand(.3, 2.6), Math.sin(ang) * rr)), new V3(rand(-.3, .3), rand(0, .3), rand(-.3, .3)), 2.5, 4.5, 2.6, .85, 0xdfe2e4); }
    } else {
      if (a.t <= 0) { a.t = a.r > 2 ? .05 : .1; const ang = rand(0, TAU), rr = Math.sqrt(Math.random()) * a.r; const fp = a.p.clone().add(new V3(Math.cos(ang) * rr, .05, Math.sin(ang) * rr)); puff(fp, new V3(0, rand(1, 2.2), 0), rand(.5, .9), rand(1.2, 1.8), rand(.4, .7), .9, 0xffffff, true, TX.flame); if (Math.random() < .5) spark(fp, new V3(rand(-.5, .5), rand(1.5, 3), rand(-.5, .5)), 0xffb040, .6, -1); }
      if (Math.random() < dt * 4) worldFlash(a.p.clone().add(new V3(0, .8, 0)), 0xff7a2a, 25, .25, 9);
      a.snd -= dt; if (a.snd <= 0) { a.snd = .35; S.crackle(a.p); }
      a.tick -= dt;
      if (a.tick <= 0) {
        a.tick = .25;
        const own = a.owner || player, inF = e => Math.hypot(e.pos.x - a.p.x, e.pos.z - a.p.z) < a.r && Math.abs(e.pos.y - a.p.y) < 1.5;
        for (const b of enemiesOf(own)) if (inF(b)) { hurt(b, (a.r > 2 ? 6 : 4) * (a.rk || 1), own, { name: '화염', p: new V3(b.pos.x, b.pos.y + 1, b.pos.z), quiet: true, from: a.p }); igniteEnt(b, 1.5 * (a.rk || 1), own); if (a.rk > 1) b.rotUntil = now + 5; }
      }
    }
  }
  for (const pd of pads) {
    pd.cd -= dt; pd.ring.material.opacity = .45 + Math.sin(now * 6) * .25;
    // floor pads fire straight up; wall / ramp pads throw you off along their face
    const launch = e => {
      if (pd.cd > 0 && e === pd.last) return false;
      if (!pd.wall) return Math.hypot(e.pos.x - pd.p.x, e.pos.z - pd.p.z) < PAD_R && e.pos.y >= pd.p.y - .3 && e.pos.y <= pd.p.y + .7 && e.vel.y <= 4;
      const c = new V3(e.pos.x, e.pos.y + .9, e.pos.z).sub(pd.p), along = c.dot(pd.n);
      return along > -.2 && along < 1.1 && c.addScaledVector(pd.n, -along).length() < PAD_R + .2;
    };
    const fling = e => {
      pd.cd = .35; pd.last = e;
      if (!pd.wall) e.vel.y = 19 * (pd.rk || 1);
      else { const keep = e.vel.clone().addScaledVector(pd.n, -e.vel.dot(pd.n)); e.vel.copy(keep).multiplyScalar(1.1).addScaledVector(pd.n, 22 * (pd.rk || 1)); e.vel.y = Math.max(e.vel.y, 0) + 9; }
      e.onGround = false; S.boing(pd.p); puff(pd.p.clone(), pd.n.clone().multiplyScalar(2), .6, 3, .4, .6, 0x6bff7a, true, TX.ring);
    };
    if (player.alive && launch(player)) { fling(player); player.airLock = .25; player.airJumped = false; vmImpulse(IMP.land, -1.5); }
    for (const b of bots) if (b.alive && !b.dummy && launch(b)) fling(b);
  }
}

// ================= ENTITIES: BOTS & DUMMIES =================
const DIFF = { easy: { react: .95, acc: .16, dmg: .5, strafe: .55 }, normal: { react: .62, acc: .27, dmg: .62, strafe: .85 }, hard: { react: .4, acc: .44, dmg: .8, strafe: 1 } };
const BOT_P = ['ar', 'sg', 'br', 'sn', 'mg', 'gb', 'rp', 'bw', 'xb', 'ft'], BOT_S = ['pistol', 'uzi', 'revolver', 'shorty', 'flare', 'sling'], BOT_U = ['grenade', 'molotov', 'flash', 'smoke', 'medkit', 'horn', 'mine', 'c4'];
const BOT_M = WD.filter(w => w.slot === 'm' && !w.hidden).map(w => w.id);
const ENEMY_COL = [0xff5a1f, 0xe0386a, 0xf2a531, 0xd94040, 0xff8a3a], ALLY_COL = [0x2de2c9, 0x3a9bff, 0x7af7a8, 0x46c8ff];
const FFA_COL = [0xff5a1f, 0x3a9bff, 0xf2a531, 0xb46bff, 0x7af7a8, 0xe0386a, 0x46c8ff, 0xffd166, 0xff8ad8];
const BOT_FLASH_MAT = new THREE.SpriteMaterial({ map: TX.flash, color: 0xffc080, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
const GUARD_MAT = new THREE.SpriteMaterial({ map: TX.ring || TX.dot, color: 0x9fd8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: .55 });
const SOLDIER = { seed: 1, fit: { armor: 1, top: 0x3a4048, pants: 0x31363c, shoe: 0x15130f, style: 'bald' }, skin: 0xe3bc96 };
const bodySpec = h => ({ seed: h.seed || 1, z: h.zombie ? 1 : 0, fit: { ...OUTFITS[h.outfit || 'boyUniform'], ...(h.over || {}) }, skin: h.skin, bulk: h.bulk || 1, boss: h.boss || '', torn: h.torn ?? .5, glow: h.glow ? 1 : 0 });
const ZHUMAN = ['boyUniform', 'girlUniform', 'pe', 'hoodie', 'teacher', 'cardigan', 'cook', 'janitor'].map((outfit, i) => ({ outfit, zombie: true, seed: 21 + i * 7, torn: .35 + (i % 3) * .2, glow: i % 2, skin: [0x9aa48a, 0x8e9886, 0xa3a593, 0x95a08c][i % 4] }));
const BHUMAN = [{ outfit: 'guard', zombie: true, seed: 91, bulk: 1.35, glow: 1, skin: 0x8e9886 }, { outfit: 'janitor', zombie: true, seed: 97, bulk: 1.38, glow: 1, torn: .6, skin: 0x95a08c, over: { top: 0x2a2f36, stripe: 0xb02020 } }];
const BOSSH = {
  coach: { outfit: 'pe', zombie: true, seed: 7, bulk: .95, boss: 'coach', glow: 1, torn: .6, skin: 0x9aa48a, over: { top: 0x1a2a5a, stripe: 0xf2f2f2 } },
  pe: { outfit: 'pe', zombie: true, seed: 8, bulk: 1.35, boss: 'pe', glow: 1, skin: 0x8e9886, over: { top: 0x8a1a1a, stripe: 0x1a1a1a } },
  fusion: { outfit: 'janitor', zombie: true, seed: 9, bulk: 1.4, boss: 'fusion', glow: 1, torn: .7, skin: 0x5a3a48 },
};
const TURNED_H = i => ({ outfit: STUDENT_FIT[i], zombie: true, seed: 23 + i, glow: 1, torn: .4, skin: 0x93a084 });
const STUDENT_H = i => ({ outfit: STUDENT_FIT[i], seed: 3 + i, skin: [0xe3bc96, 0xeccaa8, 0xd8ae88, 0xe8c4a0][i] });
function makeBot(o) {
  const mesh = buildBlocks(o.human ? bodySpec(o.human) : SOLDIER, o.dummy ? 0xffb000 : o.color); scene.add(mesh.g);
  const tag = document.createElement('div'); tag.className = 'tag' + (o.team === player.team && !o.dummy ? ' ally' : ''); tag.innerHTML = '<span></span><i><b></b></i>'; $('tags').appendChild(tag);
  const mf = new THREE.Sprite(BOT_FLASH_MAT); mf.visible = false; scene.add(mf);
  const guardFx = new THREE.Sprite(GUARD_MAT); guardFx.visible = false; guardFx.scale.setScalar(1.3); scene.add(guardFx);
  const b = { name: o.name, team: o.team, dummy: !!o.dummy, move: o.move || null, home: (o.pos || new V3()).clone(), homeYaw: o.yaw || 0, ...mesh, tag, mf, guardFx, pos: (o.pos || new V3()).clone(), vel: new V3(), r: .35, h: 1.8, onGround: false, wasGround: false, hp: 100, alive: true, yaw: o.yaw || 0, see: false, seeT: 0, lastSeen: new V3(), lastSeenT: -99, hasSeen: false, strafe: 1, strafeT: 0, fwdBias: 0, jumpCd: 0, walk: 0, hitFlash: 0, deathT: 0, wander: new V3(), wanderT: 0, fireFlash: 0, blind: 0, tagTxt: '', target: null, targetT: 0, kills: 0, deaths: 0, gg: 0, prot: 0, respawnT: 0, burnT: 0, burnTick: 0, burnSrc: null, regenT: 0, visTo: false, seed: Math.random() * 10, aimPitch: 0, lean: 0, stepD: 0, stepAlt: false, kit: [null, null, null, null], held: [], ammo: [0, 0, 0, 0], slot: 0 };
  resetBotCombat(b);
  if (!b.dummy) setBotKit(b);
  bots.push(b); return b;
}
function resetBotCombat(b) {
  Object.assign(b, { perch: null, coverP: null, coverT: 0, unstuckT: 0, cd: 1, burst: 0, switchT: 0, switchDur: .4, reloadT: 0, reloadDur: 1, swing: -1, swingDur: .5, swingAt: .3, swingHit: false, swingW: null, act: null, utilCd: rand(3, 7), utilN: 0, reflectT: 0, reflCd: rand(1, 4), reflectPend: false, dashT: 0, dashV: 0, dashDir: new V3(), dashCd: 1, dashHit: false, spinK: 0, sawOn: false, sawTick: 0, sawSnd: 0, flameT: 0, flSnd: 0, draw: 0, drawGoal: 1, kick: 0, throwK: 0, lastFire: -9, buffT: 0, thinkT: 0, sprinting: false, lowK: 0, c4: null });
}
setTimeout(() => preblock([...[0, 1, 2, 3].map(i => bodySpec(STUDENT_H(i))), ...[0, 1, 2, 3].map(i => bodySpec(TURNED_H(i))), ...ZHUMAN.map(bodySpec), ...BHUMAN.map(bodySpec), ...Object.values(BOSSH).map(bodySpec)]), 1500);
const pickId = a => byId[a[Math.floor(Math.random() * a.length)]];
// the gun a soldier carries: one fused copy per weapon, shared by everyone holding it
const HELD = new Map();
function heldGun(w) {
  let src = HELD.get(w.id);
  if (!src) { src = shop ? shop.stockClone(w.mBase.root) : w.mBase.root.clone(true); src.visible = true; fuse(src, { deep: true }); src.traverse(x => { x.frustumCulled = true; if (x.isMesh) { x.castShadow = false; x.receiveShadow = false; } }); if (shop) HELD.set(w.id, src); }
  return src.clone(true);
}
function setBotKit(b) {
  if (game.mode === 'gungame' && !isFree()) {
    const lw = byId[LADDER[Math.min(b.gg, LADDER.length - 1)]];
    b.kit = [null, null, null, null]; b.kit[SLOTS.indexOf(lw.slot)] = lw; if (!b.kit[2]) b.kit[2] = byId.knife;
  } else if (b.meleeOnly) b.kit = [null, null, pickId(['knife', 'bat', 'fists', 'hammer']), null];
  else b.kit = [pickId(BOT_P), pickId(BOT_S), pickId(BOT_M), pickId(BOT_U)];
  b.ammo = b.kit.map(w => w ? w.mag : 0); b.slot = b.kit.findIndex(w => w); b.utilN = b.kit[3] ? b.kit[3].mag : 0;
  for (const h of b.held) if (h) b.arms.remove(h.root);
  b.held = b.kit.map((w, i) => {
    if (!w) return null;
    const root = heldGun(w);
    root.visible = i === b.slot; b.arms.add(root); return { root, w };
  });
}
function removeAllBots() { for (const b of bots) if (b.beam) scene.remove(b.beam); dropAvatar(); if (story.crowd) { story.crowd.dispose(); story.crowd = null; } for (const b of bots) { b.g.traverse(o => { if (o.isMesh && o.geometry.userData.fused && !(b.held || []).some(h => h && h.root === o.parent)) o.geometry.dispose(); }); scene.remove(b.g); scene.remove(b.mf); scene.remove(b.guardFx); b.tag.remove(); } bots.length = 0; }
function placeEnt(e, p, yaw) { e.safe = e.safeA = null; e.pos.copy(p); e.vel.set(0, 0, 0); e.yaw = yaw; }
function reviveBot(b) {
  b.hp = 100; b.alive = true; b.deathT = 0; b.see = false; b.seeT = 0; b.hasSeen = false; b.blind = 0; b.burnT = 0; b.target = null; b.targetT = 0;
  b.g.visible = true; b.g.rotation.set(0, 0, 0); b.hitFlash = 0; b.mats.forEach(m => m.emissive.setHex(0)); b._em = 0; b.wanderT = 0; b.tagTxt = '';
  resetBotCombat(b);
  b.frozenT = 0; b.warpT = 0; b.crushN = 0; if (b.ice) b.ice.visible = false;
  if (!b.dummy && !b.zombie && !b.student) setBotKit(b);
}
// ---------- two-bone IK (shared by bot arms and first-person arms) ----------
const _ikA = new V3(), _ikP = new V3();
function ik2(sh, tgt, L1, L2, pole, outE) {
  const d = _ikA.subVectors(tgt, sh); let L = d.length();
  if (L < 1e-5) { outE.copy(sh).addScaledVector(pole, L1); return; }
  d.multiplyScalar(1 / L); L = clamp(L, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-4);
  const a = (L1 * L1 - L2 * L2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  _ikP.copy(pole).addScaledVector(d, -pole.dot(d)); if (_ikP.lengthSq() < 1e-8) _ikP.set(0, -1, 0); _ikP.normalize();
  outE.copy(sh).addScaledVector(d, a).addScaledVector(_ikP, h);
}
const BSH_R = new V3(.27, .1, 0), BSH_L = new V3(-.27, .1, 0), BPOLE_R = new V3(.7, -1, .45).normalize(), BPOLE_L = new V3(-.7, -1, .45).normalize();
const _bE = new V3(), _bR = new V3(), _bL = new V3(), _bq = new THREE.Quaternion(), _beu = new THREE.Euler();
function botArm(part, sh, hand, pole, len = .3) {
  sh = part.sh || sh; ik2(sh, hand, len, len, pole, _bE);
  placeArm(part.up, sh, _bE); placeArm(part.fo, _bE, hand);
  part.el.position.copy(_bE); part.pad.position.copy(sh); part.hand.position.copy(hand);
}
// an arm with nothing in it: swings with the stride, elbow behind, hand in line with the forearm
const POLE_BK = [new V3(-.35, -.1, 1).normalize(), new V3(.35, -.1, 1).normalize()];
function freeArm(b, i, v) { const a = i ? b.armR : b.armL; swingArm(b, i, v); botArm(a, null, v, POLE_BK[i]); a.hand.quaternion.copy(a.fo.quaternion).multiply(FLIP); }
const FLIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0));
// hold pose per weapon family (arms space: pivot at shoulder height, -z forward)
function holdPose(w) {
  if (w._bp) return w._bp;
  let rh, rot = [0, 0, 0];
  if (w.type === 'util' || w.type === 'throw') rh = new V3(.2, -.18, -.26);
  else if (w.type === 'melee' || w.type === 'saw') { rh = new V3(.2, -.24, -.3); rot = w.hipR ? [w.hipR[0], w.hipR[1], w.hipR[2]] : [0, 0, 0]; }
  else if (w.slot === 's') rh = new V3(.06, -.02, -.44);
  else rh = new V3(.14, -.1, -.2);
  return (w._bp = { rh, rot, two: !w.m.oneHand && w.type !== 'util' && w.type !== 'throw' });
}
function poseBotArms(b, dt) {
  const w = b.kit[b.slot], h = b.held[b.slot];
  b.arms.rotation.x = b.dummy || !b.alive ? 0 : b.aimPitch * (w && (w.type === 'melee' || w.type === 'saw') ? .5 : 1);
  if (!w || !h) { // empty hands: relaxed at the sides
    b.arms.rotation.x = 0; freeArm(b, 1, _bR); freeArm(b, 0, _bL); return;
  }
  for (let i = 0; i < b.held.length; i++) if (b.held[i]) b.held[i].root.visible = i === b.slot;
  const P = holdPose(w);
  let ox = 0, oy = 0, oz = 0, rx = P.rot[0], ry = P.rot[1], rz = P.rot[2];
  // the gun is heavy: it dips on every footfall, lags the chest a little and breathes with you
  const M = b.mo, mv = M.mv, run = M.r;
  oy += M.breathe * .005 - M.c2 * lerp(.006, .02, run) * mv; ox += -M.c1 * lerp(.008, .02, run) * mv; oz += M.c2 * .008 * run * mv; rz += M.c1 * .05 * run * mv; rx += M.c2 * .03 * run * mv - clamp(M.drop, 0, .3) * .8;
  // weapon switch: lower out of view and raise again
  if (b.switchT > 0) { const k = Math.sin(Math.PI * clamp(1 - b.switchT / b.switchDur, 0, 1)); oy -= .28 * k; rx -= .9 * k; rz += .2 * k; }
  // reload: the muzzle comes up and the gun rolls in, then every pull and push of the support hand shows in it
  let rl = 0, rp = 0, rk = null; const shellR = w.type === 'pump';
  if (b.reloadT > 0) { rp = 1 - b.reloadT / b.reloadDur; rl = es(rp, 0, .1) * (1 - es(rp, .88, 1)); if (shellR) { const n = Math.max(1, Math.round(b.reloadDur / (w.shellT || .4))), q = (rp * n) % 1; rk = kc(q, BR_SHELL, BR_HIT); } else rk = kc(rp, BR_MAG, BR_HIT); rz -= .55 * rl + rk[4]; rx += .2 * rl + rk[3]; oy += -.03 * rl + rk[3] * .12; ox -= .04 * rl; }
  // recoil
  b.kick = damp(b.kick, 0, 16, dt); oz += .07 * b.kick; rx += .14 * b.kick;
  // sprint / searching: muzzle down at low ready
  b.lowK = damp(b.lowK, b.sprinting ? 1 : b.see || b.net || now - b.lastFire < 1.5 || b.avatar ? 0 : .62, 7, dt); rx -= .62 * b.lowK; ry += .5 * b.lowK; oy -= .1 * b.lowK; ox -= .07 * b.lowK;
  if (b.sprinting) { const q = clamp(M.lead, -1, 1) * mv; ry += .16 * q; ox += .035 * q; oz += .03 * Math.abs(q); }
  // melee swing (windup → strike → recover)
  if (b.swing >= 0) { const k = kf(b.swing, [[0, 0, 0, 0, 0], [.28, .9, .5, .1, .12], [.5, -1.2, -.6, -.06, -.25], [.7, -1.25, -.62, -.06, -.25], [1, 0, 0, 0, 0]]); rx += k[0]; ry += k[1]; oy += k[2]; oz += k[3]; }
  // throw
  if (b.act && b.act.kind !== 'medkit' && b.act.kind !== 'horn') { const t = clamp(b.act.t, 0, 1), k = kf(t, [[0, 0, 0], [.4, .32, .25], [.62, -.25, -.12], [1, 0, 0]]); oz += k[0]; oy += k[1]; rx -= k[0] * 1.5; }
  b.throwK = damp(b.throwK, 0, 7, dt); oz -= .2 * Math.sin(b.throwK * Math.PI); oy += .12 * b.throwK;
  // katana guard: blade held up across the body
  if (b.reflectT > 0) { rx += .95; rz += 1.2; ox -= .14; oy += .14; oz -= .05; }
  let freeL = false;
  // place weapon so its grip sits in the right hand
  _beu.set(rx, ry, rz); _bq.setFromEuler(_beu);
  _bR.set(P.rh.x + ox, P.rh.y + oy, P.rh.z + oz);
  h.root.quaternion.copy(_bq); h.root.position.copy(w.hi.rh).applyQuaternion(_bq).negate().add(_bR);
  if (P.two && !(w.type === 'gunblade' && b.swing >= 0)) {
    _bL.copy(w.hi.lh).applyQuaternion(_bq).add(h.root.position);
    if (rk) { const mg = w.m.port || w.m.magBottom; if (mg) { _bG.copy(mg).applyQuaternion(_bq).add(h.root.position); const ch = w.m.ch || mg; _bC.copy(ch).applyQuaternion(_bq).add(h.root.position); _bC.z += rk[5]; _bB.set(-.24, -.52, .02); _bL.lerp(_bG, rk[0]).lerp(_bB, rk[1]).lerp(_bC, rk[2]); } }
  } else {
    swingArm(b, 0, _bL); freeL = !(b.act && b.act.kind === 'medkit');
    if (b.act && b.act.kind === 'medkit') _bL.set(-.06, -.12, -.3);
  }
  botArm(b.armR, BSH_R, _bR, BPOLE_R); botArm(b.armL, BSH_L, _bL, BPOLE_L);
  b.armR.hand.quaternion.copy(_bq); if (freeL) b.armL.hand.quaternion.copy(b.armL.fo.quaternion).multiply(FLIP); else b.armL.hand.quaternion.copy(_bq);
}
// [p, on the magazine, at the belt, on the handle, gun pitch, gun roll, handle pull]
const BR_MAG = [[0, 0, 0, 0, 0, 0, 0], [.12, 1, 0, 0, .05, .1, 0], [.2, 1, 0, 0, -.06, .05, 0], [.36, 1, 1, 0, 0, 0, 0], [.42, 1, 1, 0, 0, 0, 0], [.56, 1, .12, 0, .02, .08, 0], [.6, 1, 0, 0, .14, -.04, 0], [.66, 1, 0, 0, .02, 0, 0], [.74, 1, 0, 1, 0, -.2, 0], [.8, 1, 0, 1, .06, -.24, .09], [.86, .6, 0, .6, -.03, -.06, 0], [.95, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]];
const BR_HIT = [.6, .55, .8];
const BR_SHELL = [[0, 1, .9, 0, 0, 0, 0], [.4, 1, 0, 0, .02, 0, 0], [.55, 1, 0, 0, .07, -.02, 0], [.7, 1, .1, 0, 0, 0, 0], [1, 1, .9, 0, 0, 0, 0]];
const _bG = new V3(), _bB = new V3(), _bC = new V3();
// neck and shoulders follow the torso, whichever way it leans
const _tE = new THREE.Euler();
function attachTop(b) { _tE.set(b.torso.rotation.x, b.torso.rotation.y, b.torso.rotation.z); b.head.position.set(0, .62, 0).applyEuler(_tE).add(b.torso.position); b.arms.position.set(0, .38, 0).applyEuler(_tE).add(b.torso.position); }
function animateBotBody(b, dt) {
  b.g.position.copy(b.pos); b.g.rotation.set(0, b.yaw, 0);
  const w = b.kit[b.slot], gun = !!(w && b.held[b.slot]) && w.type !== 'util' && w.type !== 'throw' && w.type !== 'melee'; b.walk += Math.hypot(b.vel.x, b.vel.z) * dt * 2.2;
  move(b, dt, { now, armed: gun, aiming: gun && b.see && !b.sprinting, calm: !b.zombie && !b.see && !b.avatar && !b.dummy && !b.net });
  b.hitFlash -= dt; // students stay their own colour (only during the coach's chase do they shimmer)
  const calm = b.student && !(BEATS[story.stage] && BEATS[story.stage].type === 'chase' && story.phase === 'fight');
  const e = calm || b.avatar ? 0 : b.hitFlash > 0 ? (b.zk ? .05 : .3) : b.prot > 0 ? .12 + Math.sin(now * 20) * .07 : 0; if (b._em !== e) { b._em = e; b.mats[0].emissive.setScalar(e); }
  attachTop(b);
  const cd = b.g.position.distanceToSquared(camera.position); b.setLod(cd > 900 ? 2 : cd > 150 ? 1 : 0);
  b.fireFlash -= dt; b.mf.visible = b.fireFlash > 0 && b.alive;
  b.guardFx.visible = b.reflectT > 0 && b.alive;
  if (b.guardFx.visible) { b.guardFx.position.set(b.pos.x - Math.sin(b.yaw) * .55, b.pos.y + 1.25, b.pos.z - Math.cos(b.yaw) * .55); b.guardFx.material.opacity = .35 + Math.sin(now * 18) * .15; }
  if (b.burnT > 0 && Math.random() < dt * 14) puff(new V3(b.pos.x + rand(-.3, .3), b.pos.y + rand(.3, 1.6), b.pos.z + rand(-.3, .3)), new V3(0, 1.5, 0), .3, .9, .45, .9, 0xffffff, true, TX.flame);
  if (b.alive) poseBotArms(b, dt);
}
const LIMP = [new V3(-.5, -.4, .8).normalize(), new V3(.5, -.4, .8).normalize()];
function goDown(b, dt) { fall(b, dt, { from: b.hurtBy ? b.hurtBy.pos : null, attach: attachTop, arm: (a, v, s) => botArm(a, null, v, LIMP[s > 0 ? 1 : 0]) }); }
function updateBurn(b, dt) {
  if (b.burnT <= 0 || !b.alive) return;
  b.burnT -= dt; b.burnTick -= dt;
  if (b.burnTick <= 0) {
    b.burnTick = .3;
    if (b.burnSrc) hurt(b, 4, b.burnSrc, { name: '화상', quiet: true, p: new V3(b.pos.x, b.pos.y + 1.3, b.pos.z) });
  }
}
function updateDummy(b, dt) {
  if (!b.alive) {
    b.deathT += dt; goDown(b, dt);
    b.respawnT -= dt; if (b.respawnT <= 0) { reviveBot(b); b.pos.copy(b.home); b.yaw = b.homeYaw; }
    return;
  }
  if (b.atk) base.atkDummy(b, dt);
  if (b.move) { const px = b.pos.x; b.pos.x = b.home.x + Math.sin(now * b.move.speed) * b.move.amp; b.vel.x = (b.pos.x - px) / Math.max(dt, 1e-4); }
  // knockback from bats/explosions still pushes dummies around briefly
  if (b.vel.y !== 0 || b.pos.y > 0 || Math.abs(b.vel.z) > .1 || (!b.move && Math.abs(b.vel.x) > .1)) { const sx = b.vel.x; if (b.move) b.vel.x = 0; b.vel.y -= 21 * dt; moveEntity(b, dt); if (b.move) b.vel.x = sx; if (b.onGround && b.atk !== 'rush') { b.vel.z *= .8; if (!b.move) b.vel.x *= .8; } }
  b.regenT -= dt; if (b.regenT <= 0 && b.hp < 100) b.hp = 100;
  if (b.pos.distanceTo(b.home) > (b.atk ? 60 : 14)) { b.pos.copy(b.home); b.vel.set(0, 0, 0); }
  if (!b.atk) b.yaw = b.homeYaw; updateBurn(b, dt);
  animateBotBody(b, dt);
}
function spawnYaw(p) { return Math.atan2(p.x, p.z); }
const SP = { A: [], B: [], F: [] };
function computeSpawns() {
  SP.A = []; SP.B = []; SP.F = [];
  if (mapInfo.kind !== 'arena') return;
  if (mapInfo.huge) { // every storey: open spots on a 4 m lattice; teams start in opposite wings
    for (let l = 0; l < mapInfo.L; l++) for (let x = -80; x <= 80; x += 5) for (let z = -80; z <= 80; z += 5) { const y = l * mapInfo.H; if (Math.max(Math.abs(x), Math.abs(z)) < mapInfo.A + 2) continue; if (overlapAny(x, y + .06, z, .7, 1.9)) continue; if (l && !overlapAny(x, y - .1, z, .3, .08)) continue; const p = new V3(x, y, z); SP.F.push(p); if (!l && Math.abs(x) < 40) { if (z > 54 && z < 72) SP.A.push(p); if (z < -54 && z > -72) SP.B.push(p); } }
    return;
  }
  const k = mapInfo.scale || 1, E = 31 * k - 3.5;
  for (const z of [E, E - 2.5, E - 5]) for (const x of [0, -3, 3, -6, 6, -9, 9, -12, 12, -15, 15, -18, 18]) { if (free(x, z)) SP.A.push(new V3(x, 0, z)); if (free(-x, -z)) SP.B.push(new V3(-x, 0, -z)); }
  const F = Math.floor((31 * k - 4) / 3) * 3;
  for (let x = -F; x <= F; x += 3) for (let z = -F; z <= F; z += 3) if (free(x, z) && free(x + .8, z) && free(x - .8, z) && free(x, z + .8) && free(x, z - .8)) SP.F.push(new V3(x, 0, z));
}
const ffaLike = () => game.mode === 'ffa' || game.mode === 'gungame' || game.mode === 'online';
function pickSpawn(e) {
  const list = ffaLike() ? SP.F : e.team === 0 ? SP.A : SP.B;
  let best = null, bs = -1e9;
  if (mapInfo.huge && list === SP.F) { // seven storeys: come back on a storey where somebody is, in range but out of sight
    const E = allEnts().filter(o => o !== e && o.alive && isEnemy(o, e) && o.pos.y > -5), o = E[Math.floor(Math.random() * E.length)];
    const fy = o ? Math.round(o.pos.y / mapInfo.H) * mapInfo.H : 0, L = list.filter(p => Math.abs(p.y - fy) < 1);
    for (let i = 0; i < 60 && L.length; i++) { const p = L[Math.floor(Math.random() * L.length)]; let md = 60; for (const u of E) if (Math.abs(u.pos.y - p.y) < 3) md = Math.min(md, Math.hypot(u.pos.x - p.x, u.pos.z - p.z)); const sc = -Math.abs(md - 42) + Math.random() * 6; if (sc > bs) { bs = sc; best = p; } }
    if (best) return best.clone(); bs = -1e9;
  }
  for (const p of list) {
    let md = 1e9, blocked = false;
    for (const o of allEnts()) { if (o === e || !o.alive) continue; const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < 1.3) { blocked = true; break; } if (isEnemy(o, e)) md = Math.min(md, d); }
    if (blocked) continue;
    const sc = Math.min(md, 40) + Math.random() * (ffaLike() ? 8 : 25);
    if (sc > bs) { bs = sc; best = p; }
  }
  return (best || list[0] || new V3(0, 0, 0)).clone();
}
function canSee(b, e) {
  if (e === player && ADM.on && ADM.invis) return false;
  const a = new V3(b.pos.x, b.pos.y + 1.55, b.pos.z), c = new V3(e.pos.x, e.pos.y + (e.isPlayer ? e.eye : 1.55), e.pos.z);
  const d = c.clone().sub(a), L = d.length(); if (L < 1e-3) return true; d.multiplyScalar(1 / L);
  return !rayMap(a, d, L) && !smokeBlocks(a, c);
}
// AI has eyes in the front of its head: a cone (wider once it is already watching you), plus ears for gunfire, landing
// shots and somebody sprinting right behind it. Sounds only tell it roughly where to look.
const VIEW = { easy: .62, normal: .5, hard: .36 };
function inView(b, e) {
  const dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z, L = Math.hypot(dx, dz); if (L < .5) return true;
  return (-Math.sin(b.yaw) * dx - Math.cos(b.yaw) * dz) / L > (b.see && b.target === e ? .12 : VIEW[lvl()]);
}
function hears(b, e) {
  const d = b.pos.distanceTo(e.pos), shot = e === player ? now - wc.lastShot : now - (b.lastFire ? e.lastFire ?? -9 : -9);
  if (shot < .12 && d < 38) return true;
  return d < 7 && Math.abs(e.pos.y - b.pos.y) < 2 && !!e.sprinting && Math.hypot(e.vel.x, e.vel.z) > 7;
}
function noticeNoise(b, e) { const er = Math.min(5, b.pos.distanceTo(e.pos) * .14); b.lastSeen.set(e.pos.x + rand(-er, er), e.pos.y, e.pos.z + rand(-er, er)); b.lastSeenT = now; b.hasSeen = true; }
// nobody in sight and nothing heard: search the map. Points ahead come first, and somebody close by who has not been
// noticed has no pull at all: the search only drifts toward a fight that is far away.
function huntPoint(b, tgt) {
  b.huntT = (b.huntT || 0) - 1 / 60;
  if (!b.hunt || b.huntT <= 0 || Math.hypot(b.hunt.x - b.pos.x, b.hunt.z - b.pos.z) < 2) {
    b.huntT = rand(6, 11); let bs = 1e9; const L = SP.F.length ? SP.F : null; b.hunt = b.hunt || new V3();
    if (!L) b.hunt.copy(tgt.pos); else {
      const far = b.pos.distanceTo(tgt.pos) > 34, fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
      for (let i = 0; i < 9; i++) {
        const p = L[(Math.random() * L.length) | 0], dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz); if (d < 5) continue;
        const s = rand(0, 30) + (far ? Math.hypot(p.x - tgt.pos.x, p.z - tgt.pos.z) * .7 + Math.abs(p.y - tgt.pos.y) * 3 : Math.abs(p.y - b.pos.y) * 2) + ((dx * fx + dz * fz) / d < .2 ? 40 : 0);
        if (s < bs) { bs = s; b.hunt.copy(p); }
      }
    }
  } return b.hunt;
}
function pickTarget(b) {
  let best = null, bs = 1e9;
  for (const e of allEnts()) {
    if (e === b || !e.alive || !isEnemy(e, b) || e.dummy || (e === player && ADM.on && ADM.invis)) continue;
    const d = b.pos.distanceTo(e.pos), vis = inView(b, e) && canSee(b, e);
    const hpK = (e.hp || 100) / (e.maxHp || 100);
    const sc = d * (vis ? 1 : 2.5) + (e === b.target ? -4 : 0) - (1 - hpK) * 8 - (b.hurtBy === e && now - b.hurtT < 3 ? 6 : 0);
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
function igniteEnt(b, t, src) { if (!b.alive || !src || (b === player && (src === player || !isEnemy(src, player))) || (b.prot > 0)) return; b.burnT = Math.max(b.burnT, t); b.burnSrc = src; }
function damageBot(b, dmg, head, w, p, melee, quiet) {
  if (!b.alive || !isEnemy(player, b) || b.prot > 0) return;
  if (b.bossKind) { dmg = bossDmg(b, dmg, p, true, melee || quiet && w && w.range); if (dmg <= 0) return; }
  b.hurtBy = player; b.hurtT = now;
  if (isRotW(w)) { dmg *= rk(w); b.rotUntil = now + 5; b.rotK = isAwk(w) ? .65 : .8; if (once('rot', .03)) { burst(p || new V3(b.pos.x, b.pos.y + 1, b.pos.z), 6, null, 3, rotHex(w), .45); if (Math.random() < .3) S.squelch(p || b.pos); } }
  if (ADM.on && ADM.dmg != null) dmg = ADM.dmg;
  dmg = Math.max(1, Math.round(dmg)); if (b.zkind === 'fusion' && (dmg = fuseCap(b, dmg)) <= 0) return;
  if (b.net) { netSend({ t: 'hit', to: b.net, dmg, h: !!head, w: w ? w.name : '', r: isRotW(w) ? 1 : 0, s: w && w.slowT || 0 }); b.hitFlash = .1; dmgNumber(p || b.pos, dmg, head); hitmarker(head, false); S.hit(head); return; }
  b.hp -= dmg; b.hitFlash = .1;
  if (!b.dummy) { noticeNoise(b, player); b.seeT = Math.max(b.seeT, DIFF[lvl()].react * .6); if (!b.target || !b.target.alive) b.target = player; }
  else { b.regenT = 2.5; pdmg.push({ t: now, d: dmg }); }
  if (!b.mob || KB.hot < 7 || once('dn', .05)) dmgNumber(p || b.pos, dmg, head);
  const killed = b.hp <= 0; if (isAwk(w)) power.onHit(b, w, dmg);
  if (!quiet || killed) { hitmarker(head, killed); if (once('hit')) S.hit(head); }
  if (killed) { killBot(b, w.name, head, player); if (isAwk(w)) spores(b); }
}
// an awakened weapon's kill bursts: everyone standing near the body takes 45
function spores(b) {
  const c = new V3(b.pos.x, b.pos.y + 1, b.pos.z); if (once('spore', .09)) { puff(c, new V3(), .6, 7, .4, .8, 0xff3358, true, TX.ring); worldFlash(c, 0xff2a50, 9, .22, 10); S.squelch(c); } burst(c, KB.hot > 5 ? 8 : 34, null, 9, 0xff3358, .6);
  for (const o of targetsOfPlayer()) if (o !== b && o.pos.distanceTo(b.pos) < 3.6) { if (o.mob) blastQ.push({ b: o, dm: 45, src: { name: '각성 포자' }, p: c, own: player, d: 1 }); else damageBot(o, 45, false, { name: '각성 포자' }, botChest(o), false, true); }
}
function damageByBot(t, dmg, att, name = '') {
  if (!t.alive || t.prot > 0 || game.state !== 'fight' || t.isPlayer) return;
  if (att && att !== t && !isEnemy(att, t)) return;
  if (t.bossKind) { dmg = bossDmg(t, dmg, null, false); if (dmg <= 0) return; }
  if (t.zkind === 'fusion' && (dmg = fuseCap(t, dmg)) <= 0) return;
  t.hp -= dmg; t.hitFlash = .1;
  if (att && att !== t) { t.hurtBy = att; t.hurtT = now; }
  if (att && att !== t && att.alive) { t.target = att; t.lastSeen.copy(att.pos); t.lastSeenT = now; t.hasSeen = true; }
  if (t.hp <= 0) killBot(t, name, false, att);
}
function killBot(b, wname, head, killer) {
  b.alive = false; b.hp = 0; b.deathT = 0; b.tagOn = false; b.tag.style.display = 'none'; b.burnT = 0;
  if (b.zkind === 'bomber') setTimeout(() => bombPop(b), 90);
  const hot = b.mob ? killHot() : 0;
  if (killer === player) { if (once('kill', .05)) S.kill(); killFlash(b, head, hot); } if (b.zombie) { if (!b.mob || now - (story.dieT || 0) > .07) { story.dieT = now; S.zdie(b.pos); } } else S.shatter(b.pos);
  const c = new V3(b.pos.x, b.pos.y + 1, b.pos.z);
  if (hot > 5) { burst(c, 6, null, 6, 0x9adf3a, .5); onKill(killer, b, wname, head); if (!b.fallV && hot < 12) puff(c, new V3(0, 1, 0), .4, 1.5, .8, .3, 0x777777); return; }
  if (b.mob) { burst(c, 12, null, 6, 0x9adf3a, .6); burst(c, 8, null, 5, 0x5a1010, .5); if (b.fallV) return onKill(killer, b, wname, head); }
  else if (b.zombie) { burst(c, 40, null, 7, 0x9adf3a, .7); burst(c, 24, null, 5, 0x5a1010, .6); } else { burst(c, 50, null, 8, 0x5cfff0, .8); burst(c, 30, null, 6, 0xff7a3a, .6); }
  for (let i = 0; i < (b.mob ? 1 : 5); i++) puff(c.clone().add(new V3(rand(-.4, .4), rand(-.4, .4), rand(-.4, .4))), new V3(rand(-1, 1), rand(.5, 2), rand(-1, 1)), .4, 1.6, 1.2, .4, 0x777777);
  if (b.live) { base.kill(b, killer, head); return; }
  if (b.dummy) { if (trial && killer === player) trial.n++; b.respawnT = killer === player && shop && shop.finish(b) ? 2.8 : 1.6; if (b.atk) base.dummyDown(b); return; }
  onKill(killer, b, wname, head);
}
// a quick, clean kill confirm: a light streak across the screen, a soft edge glow, an X on the crosshair and a beam of
// light where they fell (gold on a headshot); short and low-contrast so it never strains the eyes
function killFlash(b, head, hot = 0) {
  if (hot > 5 || now - KB.fl < .06 && b.mob) return; KB.fl = now;
  const col = head ? '#ffd166' : '#9ff6ff', k = $('kfx'), xh = hud.xh;
  for (const el of [k, document.documentElement]) el.style.setProperty('--kc', col);
  k.classList.remove('go'); xh.classList.remove('kill'); void k.offsetWidth; k.classList.add('go'); xh.classList.add('kill');
  clearTimeout(killFlash.t); killFlash.t = setTimeout(() => { k.classList.remove('go'); xh.classList.remove('kill'); }, 550);
  const p = new V3(b.pos.x, b.pos.y, b.pos.z), c = head ? 0xffd166 : 0x7ff0ff;
  worldFlash(p.clone().add(new V3(0, 1.2, 0)), c, head ? 9 : 6, .28, 10);
  puff(p.clone().add(new V3(0, .08, 0)), new V3(), .4, 3.2, .45, .55, c, true, TX.ring);
  for (let i = 0; i < 14; i++) spark(p.clone().add(new V3(rand(-.3, .3), rand(.2, 1.6), rand(-.3, .3))), new V3(0, rand(4, 9), 0), c, rand(.3, .6), 0);
}
function entName(e) {
  if (!e) return '';
  const cls = e === player ? 'k' : ffaLike() ? 'd' : e.team === player.team ? 'a' : 'd';
  return `<span class="${cls}">${esc(e.name)}</span>`;
}
function onKill(killer, victim, wname, head) {
  victim.deaths++;
  if (killer && killer !== victim) killer.kills++;
  if (shop && killer === player && victim !== player) shop.onPlayerKill(victim, head, game.mode !== 'none' && game.mode !== 'story' && !victim.dummy && game.state === 'fight', victim.mob && now - KB.fin < .35);
  if (killer === player && victim.mob && now - KB.fin >= .35) KB.fin = now;
  if (game.mode === 'story' && victim.zombie) { if (victim.stageId === story.stage && (story.phase === 'fight' || story.phase === 'intro')) story.kills++; if (killer === player) KB.co += 3;
    if (victim.mob && !killer) { KB.w = '1'; return; }
    if (victim.mob && killer) { const k = entName(killer), e = KB.L.get(k) || { n: 0 }; e.n++; e.w = wname; e.h = head; KB.L.set(k, e); KB.w = '1'; return; } KB.w = '1'; }
  addFeed(killer && killer !== victim ? `${entName(killer)} ▸ ${entName(victim)}<em>${esc(wname || '')}${head ? ' · 헤드샷' : ''}</em>` : `${entName(victim)} ▸ 자멸<em>${esc(wname || '')}</em>`);
  if (MODES[game.mode].respawn) victim.respawnT = RESPAWN_T;
  if (game.state === 'fight' && killer && killer !== victim) {
    if (game.mode === 'tdm' && isEnemy(killer, victim)) { game.teamKills[killer.team]++; if (game.teamKills[killer.team] >= game.target) finishMatch(killer.team === player.team, killer.team === player.team ? '목표 처치 수 달성' : '적 팀이 목표를 달성했습니다'); }
    if (game.mode === 'ffa' && killer.kills >= game.target) finishMatch(killer === player, killer === player ? `${game.target}킬 달성` : `${killer.name}이(가) ${game.target}킬 달성`);
    if (game.mode === 'gungame') {
      killer.gg++;
      if (killer.gg >= LADDER.length) finishMatch(killer === player, killer === player ? '마지막 무기로 처치!' : `${killer.name}이(가) 건게임을 끝냈습니다`);
      else if (killer === player) { setGGKit(); message(`${killer.gg + 1} / ${LADDER.length}`, `다음 무기: ${byId[LADDER[killer.gg]].name}`, 1.2); }
      else if (!killer.isPlayer) { setBotKit(killer); killer.switchT = killer.switchDur = .4; }
    }
  }
  if (game.mode === 'duel') checkElimination();
  updateScoreUI();
}
function teamAlive(t) { let n = player.team === t && player.alive ? 1 : 0; for (const b of bots) if (b.team === t && b.alive) n++; return n; }
function checkElimination() {
  if (game.state !== 'fight' || game.mode !== 'duel') return;
  const a0 = teamAlive(0), a1 = teamAlive(1);
  if (a1 === 0) roundOver(true); else if (a0 === 0) roundOver(false);
  else if (!player.alive) message('사망', `아군 ${a0}명 생존 · 관전 중`, 2);
}
const _bv = new V3(), _be = new V3(), _pe = new V3();
function updateBot(b, dt) {
  if (b.frozenT > 0 && (b.noIce || b.cling || b.wallT != null)) b.frozenT = 0;
  if (b.frozenT > 0 && b.alive) {
    b.frozenT -= dt; b.vel.x = b.vel.z = 0; b.vel.y -= 21 * dt; moveEntity(b, dt); b.g.position.copy(b.pos); b.mf.visible = false;
    b.hitFlash -= dt;
    if (b.frozenT <= 0) { b.ice.visible = false; S.glass(b.pos); burst(new V3(b.pos.x, b.pos.y + 1, b.pos.z), 20, null, 5, 0xdff8ff, .5); }
    return;
  }
  if (b.ice && b.ice.visible) b.ice.visible = false;
  if (b.warpT > 0) b.warpT -= dt; if (b.crushN > 0 && b.alive) { crushTick(b, dt); if (!b.alive) return; }
  if (b.zombie) { updateZombie(b, dt); return; }
  if (b.student) { updateStudent(b, dt); return; }
  if (b.dummy) { updateDummy(b, dt); return; }
  if (b.net) { updateNetBot(b, dt); return; }
  const D = DIFF[lvl()];
  if (!b.alive) {
    b.deathT += dt; goDown(b, dt);
    if (b.deathT > 3) b.g.visible = false;
    b.guardFx.visible = false; b.mf.visible = false;
    if (b.respawnT > 0 && game.state === 'fight') { b.respawnT -= dt; if (b.respawnT <= 0) { reviveBot(b); const p = pickSpawn(b); placeEnt(b, p, ffaLike() ? spawnYaw(p) : b.team === 0 ? 0 : Math.PI); b.prot = 1.5; } }
    return;
  }
  const fight = game.state === 'fight' || base.fighting(b);
  b.prot = Math.max(0, b.prot - dt);
  if (b.blind > 0) b.blind -= dt;
  b.reflectT = Math.max(0, b.reflectT - dt); b.reflCd -= dt; b.dashCd -= dt; b.utilCd -= dt; b.buffT = Math.max(0, b.buffT - dt);
  updateBurn(b, dt); if (!b.alive) return;
  b.targetT -= dt; if (b.targetT <= 0 || (b.target && !b.target.alive)) { b.targetT = .3; b.target = fight ? pickTarget(b) : null; }
  const tgt = b.target;
  let dist = 99, toP = new V3(0, 0, -1);
  if (tgt) {
    _be.set(b.pos.x, b.pos.y + 1.55, b.pos.z); _pe.set(tgt.pos.x, tgt.pos.y + (tgt.isPlayer ? tgt.eye : 1.4), tgt.pos.z);
    toP = _pe.clone().sub(_be); dist = toP.length(); toP.multiplyScalar(1 / Math.max(dist, 1e-4));
    b.see = fight && b.blind <= 0 && inView(b, tgt) && !rayMap(_be, toP, dist) && !smokeBlocks(_be, _pe);
  } else b.see = false;
  if (!b.see && fight && tgt && hears(b, tgt)) noticeNoise(b, tgt);
  if (b.see) { b.seeT += dt; b.lastSeen.copy(tgt.pos); b.lastSeenT = now; b.hasSeen = true; } else b.seeT = Math.max(0, b.seeT - dt * 2);
  updateBotWeapon(b, dt, D);
  if (fight) { botThink(b, tgt, dist, D, dt); botUtil(b, tgt, dist, D, dt); }
  const w = b.kit[b.slot] || byId.fists, R = w.br, melee = w.type === 'melee' || w.type === 'saw';
  // ---- movement intent ----
  const mv = new V3();
  b.sprinting = false;
  if (fight) {
    b.strafeT -= dt;
    if (b.strafeT <= 0) { b.strafeT = rand(.45, 1.7); const r = Math.random(); b.strafe = r < .18 ? 0 : r < .59 ? -1 : 1; b.fwdBias = rand(-.35, .35); }
    if (b.blind > 0) mv.set(Math.sin(now * 2 + b.pos.x), 0, Math.cos(now * 1.7 + b.pos.z)).multiplyScalar(.6);
    else if (tgt) {
      const goal = b.see ? tgt.pos : (now - b.lastSeenT < 5 && b.hasSeen) ? b.lastSeen : huntPoint(b, tgt);
      const f = new V3(goal.x - b.pos.x, 0, goal.z - b.pos.z); const fd = f.length(); if (fd > 1e-3) f.multiplyScalar(1 / fd);
      const rgt = new V3(-f.z, 0, f.x);
      b.retreatCd = (b.retreatCd || 0) - dt; b.perchCd = (b.perchCd ?? rand(2, 8)) - dt;
      // hurt and being shot at: fall back somewhere out of sight (bots reload/heal there)
      if (b.see && !melee && b.hp < 38 && b.retreatCd <= 0 && NAV.on && lvl() !== 'easy') { b.retreatCd = 7; const c = coverSpot(b, tgt.pos); if (c) { b.coverP = c; b.coverT = 2.6; b.perch = null; } }
      // marksmen take the high ground when nobody is in their face
      const perches = mapInfo.perches;
      if (!b.perch && !b.coverT && perches && perches.length && b.perchCd <= 0 && !melee && LONG_W.has(w.id) && (!b.see || dist > 12) && NAV.on) {
        b.perchCd = rand(9, 16); let bp = null, bd = 32;
        const mates = bots.filter(o => o.alive && !o.dummy && (ffaLike() ? o === b : o.team === b.team)), held = mates.filter(o => o.perch).length;
        if (Math.random() < .35 || held >= Math.max(1, Math.floor(mates.length / 2))) bd = -1;
        for (const pc of perches) { const d = Math.hypot(pc.top.x - b.pos.x, pc.top.z - b.pos.z); if (d < bd && !bots.some(o => o !== b && o.alive && o.perch === pc)) { bd = d; bp = pc; } }
        if (bp) { b.perch = bp; b.perchT = rand(8, 15); }
      }
      let decided = false;
      if (b.coverT > 0 && b.coverP) {
        decided = true; b.coverT -= dt; const cd = Math.hypot(b.coverP.x - b.pos.x, b.coverP.z - b.pos.z);
        if (cd > .7) { mv.copy(navDir(b.pos, b.coverP, _bd2) || _bd2.set(b.coverP.x - b.pos.x, 0, b.coverP.z - b.pos.z).normalize()); b.sprinting = true; }
        if (b.coverT <= 0) b.coverP = null;
      } else if (b.perch) {
        decided = true; const pc = b.perch, on = Math.hypot(pc.top.x - b.pos.x, pc.top.z - b.pos.z) < 1.6 && b.pos.y > pc.h - .35;
        if (on) {
          b.perchT -= dt * (b.see ? .5 : now - b.lastSeenT > 5 ? 2 : 1);
          mv.addScaledVector(rgt, b.strafe * .45);
          const back = Math.hypot(pc.top.x - b.pos.x, pc.top.z - b.pos.z); if (back > .9) mv.add(_bd2.set(pc.top.x - b.pos.x, 0, pc.top.z - b.pos.z).normalize());
          if (b.perchT <= 0 || b.hp < 38 || (b.see && dist < 6)) { b.perch = null; b.perchCd = rand(6, 12); }
        } else {
          const d = navDir(b.pos, pc.top, _bd2);
          if (!d || (b.see && dist < 7) || b.hp < 30) { b.perch = null; b.perchCd = rand(4, 8); }
          else { mv.copy(d); if (!b.see) b.sprinting = true; else mv.multiplyScalar(.85); }
        }
      }
      if (decided) { /* cover / perch */ }
      else if (b.see) {
        const [mn, mx] = R;
        if (melee || b.reflectT > 0) { mv.add(navDir(b.pos, goal, _bd2) || f); mv.addScaledVector(rgt, b.strafe * .35 * D.strafe); }
        else {
          if (fd > mx) mv.add(navDir(b.pos, goal, _bd2) || f); else if (fd < mn) mv.addScaledVector(f, -1); else mv.addScaledVector(f, tgt === player && b.see && wc.state === 'reload' && b.reloadT <= 0 && lvl() !== 'easy' ? .8 : b.fwdBias);
          mv.addScaledVector(rgt, b.strafe * D.strafe);
        }
        // steady the aim for precision weapons
        if ((w.type === 'bolt' || w.id === 'xb' || (w.type === 'bow' && b.draw > .2)) && b.cd < .6) mv.multiplyScalar(.25);
      } else {
        mv.addScaledVector(navDir(b.pos, goal, _bd2) || f, .9); if (fd < 1.5) b.hasSeen = false;
        if (fd > 9 && b.act === null) b.sprinting = true;
      }
    } else {
      b.wanderT -= dt;
      if (b.wanderT <= 0 || Math.hypot(b.wander.x - b.pos.x, b.wander.z - b.pos.z) < 1.5) { b.wanderT = rand(2, 4); { const bd = mapInfo.bounds; b.wander.set(clamp(b.pos.x + rand(-12, 12), bd[0] + 3, bd[1] - 3), b.pos.y, clamp(b.pos.z + rand(-12, 12), bd[2] + 3, bd[3] - 3)); } }
      mv.copy(navDir(b.pos, b.wander, _bd2) || _bd2.set(b.wander.x - b.pos.x, 0, b.wander.z - b.pos.z).normalize()).multiplyScalar(.6);
    }
  }
  // get out from under grenades and rockets about to land
  if (fight && lvl() !== 'easy') for (const q of projs) { if (q.owner === b || (q.owner && !isEnemy(q.owner, b) && q.owner !== player) || !(q.type === 'grenade' || q.type === 'molotov' || q.type === 'rocket')) continue; const dx = b.pos.x - q.p.x, dz = b.pos.z - q.p.z, dd = Math.hypot(dx, dz); if (dd < 5.5 && dd > 1e-3) { mv.add(new V3(dx / dd, 0, dz / dd).multiplyScalar(2.2)); b.sprinting = true; } }
  // unstick: if we have been trying to move and are not getting anywhere, sidestep and hop
  if (fight || b.wander) {
    b.stuckT = (b.stuckT || 0) + dt;
    if (b.stuckT > 1.1) { const moved = Math.hypot(b.pos.x - (b.stuckX ?? b.pos.x), b.pos.z - (b.stuckZ ?? b.pos.z)); if (mv.lengthSq() > .2 && moved < .35 && !b.see) { b.unstuckT = .55; const sd = Math.random() < .5 ? 1 : -1; b.unstuckDir = new V3(-mv.z * sd, 0, mv.x * sd).normalize(); if (b.onGround) { b.vel.y = 7.4; b.jumpCd = .8; } } b.stuckT = 0; b.stuckX = b.pos.x; b.stuckZ = b.pos.z; }
    if (b.unstuckT > 0) { b.unstuckT -= dt; mv.copy(b.unstuckDir); }
  }
  for (const a of areas) if (a.kind === 'fire') { const dx = b.pos.x - a.p.x, dz = b.pos.z - a.p.z, dd = Math.hypot(dx, dz); if (dd < a.r + .5 && dd > 1e-3) mv.add(new V3(dx / dd, 0, dz / dd).multiplyScalar(2)); }
  for (const o of allEnts()) { if (o === b || !o.alive) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, dd = Math.hypot(dx, dz); if (dd < 1.2 && dd > 1e-3) mv.add(new V3(dx / dd, 0, dz / dd).multiplyScalar((1.2 - dd) * 1.5)); }
  if (mv.lengthSq() > 1e-4) {
    const ml = Math.min(1, mv.length()); mv.normalize();
    _bv.set(b.pos.x, b.pos.y + .35, b.pos.z);
    const blk = rayMap(_bv, mv, 1.1);
    if (blk && Math.abs(blk.n.y) < .5) {
      const box = overlapAny(blk.p.x - blk.n.x * .05, b.pos.y + .3, blk.p.z - blk.n.z * .05, .01, .1);
      const hgt = box ? box.max.y - b.pos.y : 9;
      if (hgt < 1.25 && b.onGround && b.jumpCd <= 0) { b.vel.y = 7.4; b.jumpCd = .8; }
      else { const side = new V3(-mv.z, 0, mv.x).multiplyScalar(b.strafe >= 0 ? 1 : -1); if (rayMap(_bv, side, 1.1)) side.negate(); mv.copy(side); b.strafe = b.strafe >= 0 ? 1 : -1; }
    }
    if (lvl() !== 'easy' && b.see && b.onGround && b.jumpCd <= 0 && Math.random() < dt * (lvl() === 'hard' ? .35 : .12)) { b.vel.y = 7.4; b.jumpCd = 1.4; }
    mv.multiplyScalar(ml);
  } else b.sprinting = false;
  b.jumpCd -= dt;
  // ---- locomotion: real acceleration, weapon weight, sprint, saw rush ----
  let spd = 6.0 * (w.speed || 1) * (b.sprinting ? 1.32 : 1) * (b.buffT > 0 ? 1.3 : 1) * rotSlow(b);
  if (b.sawOn) spd *= w.useSpeed || 1;
  if (w.spin && b.spinK > 0) spd *= lerp(1, w.fireSlow || .8, b.spinK);
  if (w.type === 'flame' && now - b.lastFire < .2) spd *= w.fireSlow || .85;
  if (b.reflectT > 0) spd *= .85;
  if (b.dashT > 0) {
    b.dashT -= dt; b.vel.x = b.dashDir.x * b.dashV; b.vel.z = b.dashDir.z * b.dashV;
    if (Math.random() < .5) puff(b.pos.clone().add(new V3(0, .9, 0)), new V3(), .3, 1, .35, .3, 0xffffff);
    if (!b.dashHit && tgt && tgt.alive && b.pos.distanceTo(tgt.pos) < 1.8) { b.dashHit = true; hurt(tgt, (w.dashDmg || 20) * D.dmg, b, { name: w.name, melee: true }); S.stab(); }
    if (b.dashT <= 0) { b.vel.x *= .4; b.vel.z *= .4; }
  } else {
    const k = b.onGround ? 11 : 2.5;
    b.vel.x = damp(b.vel.x, mv.x * spd, k, dt); b.vel.z = damp(b.vel.z, mv.z * spd, k, dt);
  }
  b.vel.y -= 21 * dt;
  const wasG = b.onGround, vy = b.vel.y;
  moveEntity(b, dt);
  if (!wasG && b.onGround && vy < -6) S.step(true, b.pos, true, 1.2);
  if (!isFinite(b.pos.x + b.pos.y + b.pos.z) || b.pos.y < -20) { b.pos.copy(pickSpawn(b)); b.vel.set(0, 0, 0); }
  const hs = Math.hypot(b.vel.x, b.vel.z);
  if (b.onGround && hs > 1.2) { b.stepD += hs * dt; if (b.stepD > (b.sprinting ? 2.9 : 2.3)) { b.stepD = 0; b.stepAlt = !b.stepAlt; if (b.pos.distanceToSquared(player.pos) < 625) S.step(b.stepAlt, b.pos, b.sprinting, .9); } }
  // ---- look ----
  const look = b.see ? tgt.pos : b.hasSeen && now - b.lastSeenT < 5 && b.blind <= 0 ? b.lastSeen : null;
  const fx = look ? look.x - b.pos.x : b.vel.x, fz = look ? look.z - b.pos.z : b.vel.z;
  // turning takes time, and while searching the head keeps sweeping from side to side
  if (Math.abs(fx) + Math.abs(fz) > .01) { const ty = Math.atan2(-fx, -fz) + (look ? 0 : Math.sin(now * 1.1 + b.seed * 9) * .5), mx = (lvl() === 'easy' ? 3.4 : lvl() === 'hard' ? 7 : 5) * (b.see ? 1.8 : look ? 1 : .5) * dt; let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += clamp(dy * (1 - Math.exp(-9 * dt)), -mx, mx); }
  if (b.c4) botC4(b);
  if (fight) botAttack(b, tgt, dist, D, dt);
  const pitch = b.see ? Math.asin(clamp(toP.y, -1, 1)) : 0; b.aimPitch = damp(b.aimPitch, pitch, 10, dt); b.head.rotation.x = b.aimPitch * .6;
  animateBotBody(b, dt);
}
// ---------- bot weapon handling ----------
function botChest(b) { return new V3(b.pos.x, b.pos.y + 1.3, b.pos.z); }
function botMuzzle(b) {
  const h = b.held[b.slot]; if (!h) return new V3(b.pos.x, b.pos.y + 1.45, b.pos.z);
  b.g.updateMatrixWorld(true);
  const p = h.root.localToWorld(h.w.hi.mz.clone());
  // never spawn shots inside a wall the bot is hugging
  const c = new V3(b.pos.x, b.pos.y + 1.45, b.pos.z), d = p.clone().sub(c), L = d.length();
  if (L > 1e-3 && rayMap(c, d.multiplyScalar(1 / L), L)) return c;
  return p;
}
function botSwitch(b, i, t = .4) {
  if (i === b.slot || !b.kit[i]) return;
  if (b.reloadT > 0 && b.reloadDur > 0 && 1 - b.reloadT / b.reloadDur >= RELOAD_KEEP && b.kit[b.slot]) b.ammo[b.slot] = b.kit[b.slot].mag;
  b.slot = i; b.switchT = b.switchDur = t; b.reloadT = 0; b.burst = 0; b.draw = 0; b.spinK = 0; b.swing = -1; b.sawOn = false; b.cd = Math.max(b.cd, .05);
  if (b.held) b.held.forEach((h, k) => { if (h) h.root.visible = k === i; });
  S.click(900, .18, .04, 0, botChest(b));
}
function botReload(b) {
  const w = b.kit[b.slot]; if (!w || b.reloadT > 0 || w.type === 'bow' || w.type === 'melee' || w.type === 'util' || w.mag <= 0) return;
  if (b.ammo[b.slot] >= w.mag) return;
  b.reloadT = b.reloadDur = w.type === 'pump' ? .5 + (w.shellT || .4) * (w.mag - b.ammo[b.slot]) : (w.reload || 1.5) * 1.1;
  b.burst = 0; b.spinK = 0; b.sawOn = false;
  S.click(1500, .25, .05, 0, botChest(b));
}
function startBotReflect(b) {
  const k = b.kit[2]; if (!k || !k.reflect) return;
  b.reflectT = k.reflect.t; b.reflCd = k.reflect.cd + rand(1, 4);
  S.click(2400, .35, .06, 0, botChest(b)); S.whoosh(botChest(b), .4);
}
function updateBotWeapon(b, dt, D) {
  if (b.switchT > 0) { b.switchT -= dt; if (b.switchT <= 0 && b.reflectPend) { b.reflectPend = false; startBotReflect(b); } }
  if (b.reloadT > 0) { b.reloadT -= dt; if (b.reloadT <= 0) { b.reloadT = 0; b.ammo[b.slot] = b.kit[b.slot].mag; S.click(2300, .25, .03, 0, botChest(b)); } }
  if (b.swing >= 0) {
    b.swing += dt / b.swingDur;
    if (!b.swingHit && b.swing >= b.swingAt) {
      b.swingHit = true;
      const t = b.target, sw = b.swingW;
      if (t && t.alive && sw && b.pos.distanceTo(t.pos) < sw.range + .45 && facingTo(b, t.pos) && Math.abs(t.pos.y - b.pos.y) < 1.6) {
        hurt(t, sw.dmg * D.dmg, b, { name: sw.name, melee: true, p: botChest(t) });
        burst(botChest(t), 12, null, 5, 0xff7050, .35);
        if (t === player) { if (sw.id === 'hammer') S.smash(); else if (sw.id === 'bat') S.wood(); else if (sw.id === 'fists') S.punch(); else S.stab(); shake = Math.max(shake, .12); }
        else S.click(500, .4, .05, 0, botChest(t));
        if (sw.knock) { const f = new V3(t.pos.x - b.pos.x, 0, t.pos.z - b.pos.z).normalize(); t.vel.addScaledVector(f, sw.knock * .8); t.vel.y += (sw.lift || 5) * .8; t.onGround = false; if (t === player) player.airLock = .25; }
      }
    }
    if (b.swing >= 1) b.swing = -1;
  }
  if (b.act && b.switchT <= 0) {
    const a = b.act; a.t += dt / a.dur;
    if (!a.fired && a.t >= a.at) { a.fired = true; botUseUtil(b, a, D); }
    if (a.t >= 1) { b.act = null; botSwitch(b, a.prev >= 0 && b.kit[a.prev] ? a.prev : b.kit.findIndex(x => x && x.slot !== 'u'), .3); }
  }
}
// choose which weapon to hold: secondary when the primary runs dry up close, melee at arm's length, back to the primary after
function botThink(b, tgt, dist, D, dt) {
  b.thinkT -= dt; if (b.thinkT > 0) return; b.thinkT = rand(.2, .35);
  if (b.act || b.reflectT > 0 || b.reflectPend || b.switchT > 0) return;
  const P = b.kit[0], Sx = b.kit[1], Mx = b.kit[2], cw = b.kit[b.slot];
  const empty = i => { const w = b.kit[i]; return !w || (w.mag > 0 && w.type !== 'bow' && w.type !== 'melee' && b.ammo[i] <= 0); };
  // katana guard against incoming fire
  if (Mx && Mx.reflect && b.reflCd <= 0 && tgt && b.see && dist > 3 && dist < 35 && shootingBullets(tgt) && Math.random() < .35 + .25 * D.acc) {
    if (b.slot !== 2) { botSwitch(b, 2, .18); b.reflectPend = true; } else startBotReflect(b);
    return;
  }
  let want = b.slot;
  const close = b.see && dist < 2.8, gunInHand = cw && cw.slot !== 'm' && cw.slot !== 'u';
  if (Mx && close && cw && !cw.pellets && cw.type !== 'flame' && b.slot !== 2) want = 2;
  else if (Mx && Mx.type === 'saw' && b.see && dist < 7 && b.slot !== 2 && Math.random() < .3) want = 2;
  else if (b.slot === 2 && (dist > (Mx && Mx.type === 'saw' ? 9 : 5.5) || (!b.see && now - b.lastSeenT > 1.5))) want = P && !empty(0) ? 0 : Sx ? 1 : 0;
  else if (b.slot === 0 && b.see && dist < 14 && (empty(0) || (b.reloadT > 0 && b.reloadDur - b.reloadT < .4 && b.reloadT > .9)) && Sx && !empty(1)) want = 1;
  else if (b.slot === 0 && P && b.see && dist > P.br[2] && Sx && dist <= Sx.br[2]) want = 1;
  else if (b.slot === 1 && P && ((!b.see && now - b.lastSeenT > 1.2) || (b.see && dist >= P.br[0] && dist <= P.br[1] && !empty(0) && Math.random() < .15) || empty(1))) want = 0;
  if (!b.kit[want]) want = b.slot;
  if (want !== b.slot) { botSwitch(b, want, rand(.32, .45)); return; }
  // top up the magazine when nobody is in sight
  if (gunInHand && !b.see && b.reloadT <= 0 && now - b.lastSeenT > .8 && cw.mag > 1 && b.ammo[b.slot] < cw.mag * .65) botReload(b);
}
function shootingBullets(t) {
  if (t.isPlayer) return now - wc.lastShot < .35 && isBullet(cur());
  return now - t.lastFire < .35 && isBullet(t.kit[t.slot]);
}
// ---------- utilities used by bots ----------
function botUtil(b, tgt, dist, D, dt) {
  const u = b.kit[3]; if (!u || b.utilN <= 0 || b.utilCd > 0 || b.act || b.reflectT > 0 || b.switchT > 0 || b.swing >= 0 || b.dashT > 0) return;
  const seenRecently = b.hasSeen && now - b.lastSeenT < 2.5, ld = Math.hypot(b.lastSeen.x - b.pos.x, b.lastSeen.z - b.pos.z);
  let go = false, to = null;
  switch (u.util) {
    case 'grenade': case 'molotov': go = seenRecently && ld > 7 && ld < 24 && Math.random() < dt * .7; to = b.lastSeen; break;
    case 'flash': go = b.see && dist > 6 && dist < 20 && Math.random() < dt * .5; to = tgt && tgt.pos; break;
    case 'c4': go = !b.c4 && b.see && dist > 5 && dist < 15 && Math.random() < dt * .4; to = tgt && tgt.pos; break;
    case 'smoke': go = b.see && b.hp < 45 && Math.random() < dt * 1.2; to = tgt ? b.pos.clone().lerp(tgt.pos, .25) : b.pos; break;
    case 'medkit': go = b.hp < 60 && !b.see && Math.random() < dt * 2; break;
    case 'horn': go = tgt && !b.see && dist > 12 && Math.random() < dt * .35; break;
    case 'mine': go = (!tgt || (!b.see && now - b.lastSeenT > 3)) && Math.random() < dt * .12; to = b.pos.clone().addScaledVector(new V3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), 1.6); break;
  }
  if (!go) return;
  const [dur, at] = UTIL_TIMING[u.util] || [.55, .4];
  b.act = { kind: u.util, t: 0, dur, at, fired: false, prev: b.slot, to: to ? to.clone() : null };
  b.utilN--; b.utilCd = rand(7, 13);
  if (b.slot === 3) b.switchT = .2; else botSwitch(b, 3, .25);
}
function botUseUtil(b, a, D) {
  const u = b.kit[3];
  if (a.kind === 'medkit') { b.hp = Math.min(100, b.hp + (u.heal || 40)); S.click(700, .3, .1, 0, botChest(b)); burst(botChest(b), 10, null, 2, 0x8cff9a, .5); return; }
  if (a.kind === 'horn') { b.buffT = 6; S.whoosh(botChest(b), .6); S.beep(220, .5, .25, botChest(b)); return; }
  const fwd = new V3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
  const from = new V3(b.pos.x, b.pos.y + 1.6, b.pos.z).addScaledVector(fwd, .35);
  if (rayMap(new V3(b.pos.x, b.pos.y + 1.6, b.pos.z), fwd, .5)) from.set(b.pos.x, b.pos.y + 1.6, b.pos.z);
  let v;
  if (a.kind === 'mine') v = fwd.clone().multiplyScalar(4).add(new V3(0, 2, 0));
  else {
    const err = (1 - D.acc) * 2.6, to = (a.to || from.clone().addScaledVector(fwd, 10)).clone().add(new V3(rand(-err, err), 0, rand(-err, err)));
    const g = PDEF[a.kind].g, dx = to.x - from.x, dz = to.z - from.z, dh = Math.max(Math.hypot(dx, dz), .5);
    const hsp = clamp(dh * 1.15, 6, 17), T = dh / hsp, vy = (to.y + .2 - from.y + .5 * g * T * T) / T;
    v = new V3(dx / dh * hsp, vy, dz / dh * hsp);
  }
  const q = spawnProj(a.kind, from, v, { src: u, life: a.kind === 'c4' || a.kind === 'mine' ? 999 : 12, owner: b });
  if (a.kind === 'c4') { b.c4 = q; q.bornT = now; }
  if (a.kind === 'molotov') S.ignite(from);
  S.whoosh(from, .35);
}
function botC4(b) {
  const q = b.c4;
  if (!projs.includes(q)) { b.c4 = null; return; }
  const near = enemiesOf(b).some(e => e.pos.distanceTo(q.p) < 3.6);
  if ((near && b.pos.distanceTo(q.p) > 4.5) || now - q.bornT > 7) {
    const i = projs.indexOf(q); projs.splice(i, 1); scene.remove(q.g); b.c4 = null;
    S.click(2600, .4, .03, 0, botChest(b));
    explode(q.p.clone(), q.n || new V3(0, 1, 0), { ...C4_BLAST, owner: b });
  }
}
// ---------- attacking ----------
function botAttack(b, tgt, dist, D, dt) {
  const w = b.kit[b.slot]; if (!w) return;
  b.cd -= dt;
  const ready = !!tgt && b.see && b.seeT > D.react && b.switchT <= 0 && b.reloadT <= 0 && !b.act && b.dashT <= 0;
  if (w.spin) b.spinK = clamp(b.spinK + (ready && dist < w.br[2] && b.ammo[b.slot] > 0 ? 1 : -.7) * dt / w.spin, 0, 1);
  b.sawOn = w.type === 'saw' && ready && dist < 5 && b.ammo[b.slot] > 0;
  if (b.sawOn) { b.sawSnd -= dt; if (b.sawSnd <= 0) { b.sawSnd = .16; S.slide(95, 150, .16, .14, 0, botChest(b)); } }
  if (!ready || b.reflectT > 0) { if (w.type === 'bow' && !ready) b.draw = Math.max(0, b.draw - dt * 2); if (!ready) b.burst = 0; return; }
  const a = b.ammo[b.slot];
  const needsAmmo = !['melee', 'bow', 'util'].includes(w.type);
  if (needsAmmo && a <= 0) { botReload(b); return; }
  switch (w.type) {
    case 'util': return;
    case 'melee': {
      if (w.dash && b.dashCd <= 0 && dist > 3.5 && dist < 9 && Math.random() < .5) {
        b.dashCd = w.dash.cd + rand(.5, 2); b.dashT = w.dash.t; b.dashV = w.dash.v * .9; b.dashHit = false;
        b.dashDir.set(tgt.pos.x - b.pos.x, 0, tgt.pos.z - b.pos.z).normalize(); S.whoosh(botChest(b), .7); return;
      }
      if (dist < w.range * .9 && b.cd <= 0 && b.swing < 0) { b.cd = w.rate * rand(1.05, 1.4); botSwing(b, w, w); }
      return;
    }
    case 'saw':
      if (!b.sawOn) return;
      b.sawTick -= dt;
      if (b.sawTick <= 0) {
        b.sawTick = w.tick; b.ammo[b.slot] = Math.max(0, a - 1.1);
        if (dist < w.range + .2 && facingTo(b, tgt.pos)) { hurt(tgt, w.dmg * D.dmg, b, { name: w.name, melee: true, quiet: true }); if (Math.random() < .5) burst(botChest(tgt), 4, null, 5, 0xffd070, .3); }
      }
      return;
    case 'flame':
      if (dist > w.range + .3) return;
      b.flameT -= dt;
      if (b.flameT <= 0) { b.flameT = w.tick; b.ammo[b.slot] = a - 1; botFlame(b, tgt, dist, w, D); }
      return;
    case 'bow':
      if (b.cd > 0) return;
      if (b.draw === 0) { b.drawGoal = rand(.55, 1); S.click(500, .15, .1, 0, botChest(b)); }
      b.draw = Math.min(1, b.draw + dt / (w.drawTime || .8));
      if (b.draw >= b.drawGoal) { botProj(b, tgt, dist, w, D, b.draw); b.draw = 0; b.cd = (w.nock || .6) + rand(.15, .45); }
      return;
    case 'throw':
      if (b.cd > 0) return;
      botProj(b, tgt, dist, w, D, 1); b.ammo[b.slot] = a - 1; b.cd = w.rate * rand(1.2, 1.6); b.throwK = 1;
      return;
    case 'rocket':
      if (b.cd > 0 || dist < 4.5) return;
      botRocket(b, tgt, dist, D); b.ammo[b.slot] = a - 1; b.cd = w.rate + rand(.4, .9);
      return;
  }
  if (w.type === 'gunblade' && dist < 3 && b.swing < 0 && b.cd <= 0) { b.cd = (w.swordRate || .6) * 1.2; botSwing(b, { id: 'gbsword', name: w.name, dmg: w.swordDmg, range: 3.4, rate: w.swordRate || .6, hitAt: .3 }, w); return; }
  if (w.spin && b.spinK < 1) return;
  if (b.cd > 0) return;
  if (w.proj) { botProj(b, tgt, dist, w, D, 1); b.ammo[b.slot] = a - 1; b.cd = w.rate * rand(1.3, 1.8); return; }
  botFire(b, tgt, dist, w, D); b.ammo[b.slot] = a - 1;
  if (w.type === 'burst') {
    if (b.burst <= 0) b.burst = w.burst || 3;
    b.burst--; b.cd = b.burst > 0 ? (w.burstGap || .07) : w.rate + rand(.25, .6);
  } else if (w.type === 'auto') {
    if (b.burst <= 0) b.burst = Math.round(rand(4, 9) * (w.id === 'mg' ? 2.5 : 1));
    b.burst--; b.cd = b.burst > 0 ? w.rate : w.rate + rand(.3, .7);
  } else b.cd = w.rate * rand(1.25, 1.8) + (w.type === 'bolt' ? (w.bolt || .9) + .3 : 0) + (w.type === 'pump' ? .25 : 0);
}
function botSwing(b, sw, w) {
  b.swing = 0; b.swingDur = sw.rate || .6; b.swingAt = sw.hitAt || .35; b.swingHit = false; b.swingW = sw;
  if (sw.id === 'hammer' || sw.id === 'bat') S.whoosh(botChest(b), .6); else S.whoosh(botChest(b), .35);
}
function botFire(b, tgt, dist, w, D) {
  const mz = botMuzzle(b), n = w.pellets || 1, hs = Math.hypot(tgt.vel.x, tgt.vel.z);
  let p = D.acc * clamp(1.15 - dist / 55, .25, 1);
  if (w.type === 'bolt') p = clamp(D.acc * 1.25, 0, .85) * clamp(1.2 - dist / 120, .4, 1);
  if (w.id === 'mg' || w.id === 'uzi') p *= .72;
  if (hs > 9) p *= .7; else if (hs > 5) p *= .85;
  if (!tgt.onGround) p *= .75;
  if (n > 1) p = clamp(1.25 - dist / (w.id === 'shorty' ? 8 : 11), .05, .95) * (D.acc + .2);
  if (!tgt.isPlayer) p *= .8;
  if (b.sprinting) p *= .5;
  const refl = tgt.reflectT > 0 && facingTo(tgt, b.pos);
  let dmgT = 0, head = false, whizzed = false;
  for (let i = 0; i < n; i++) {
    const aim = new V3(tgt.pos.x, tgt.pos.y + rand(.6, 1.6), tgt.pos.z); let hitIt = false;
    if (Math.random() < p) { const h = Math.random() < (w.type === 'bolt' ? .15 : .1); head = head || h; dmgT += w.dmg * falloff(w, dist) * D.dmg * (h ? Math.min(w.head || 1.5, 2) : 1); hitIt = true; }
    else { aim.add(new V3(rand(-1, 1), rand(-.6, 1), rand(-1, 1)).normalize().multiplyScalar(rand(.6, 1.8))); whizzed = true; }
    const d = aim.clone().sub(mz), L = d.length(); d.normalize();
    if (i < 3) { const h = hitIt ? null : rayMap(mz, d, L + 25); const end = hitIt ? aim : h ? h.p : mz.clone().addScaledVector(d, L + 25); tracer(mz, end, b.team === player.team && !ffaLike() ? 0x8ff7ff : 0xffb08a, w.type === 'bolt' ? 700 : 320, w.type === 'bolt' ? .04 : .028); if (h && h.t > L + .5) { decal(h.p, h.n, .08); burst(h.p, 3, h.n, 4, 0xffc070, .25); } }
  }
  botFlash(b, mz, n > 1 ? 1.4 : w.type === 'bolt' ? 1.5 : 1);
  // cap overlapping distant gunshots so a 5v5 firefight doesn't flood the audio graph
  if (now - lastBotGun > .05 || mz.distanceTo(camera.position) < 18) { lastBotGun = now; S.gun(w.snd, mz, .8); }
  if (tgt === player && whizzed && Math.random() < .5) S.whiz(new V3(player.pos.x + rand(-1, 1), player.pos.y + 1.6, player.pos.z + rand(-1, 1)));
  if (dmgT > 0) { if (refl) reflectShot(tgt, b, dmgT, null); else hurt(tgt, dmgT, b, { name: w.name, head }); }
}
let lastBotGun = -9;
function botFlash(b, mz, k = 1) {
  b.kick = 1; b.lastFire = now; b.fireFlash = .05;
  b.mf.position.copy(mz); b.mf.material.rotation = rand(0, TAU); b.mf.scale.setScalar(.55 * k * rand(.8, 1.2));
  worldFlash(mz, 0xffb060, 6 * k, .05, 6);
}
function botProj(b, tgt, dist, w, D, ch) {
  const mz = botMuzzle(b);
  const type = w.proj || (w.type === 'throw' ? 'dagger' : 'arrow');
  let spd = w.projSpeed || 40, dmg = w.dmg;
  if (w.type === 'bow') { spd = w.id === 'bw' ? 28 + 62 * ch : 26 + 40 * ch; dmg = lerp(w.dmg, w.dmgMax || w.dmg, ch * ch); }
  const g = PDEF[type].g, aim = new V3(tgt.pos.x, tgt.pos.y + 1.15, tgt.pos.z);
  const T = dist / spd; aim.addScaledVector(tgt.vel, T * D.acc); aim.y += .5 * g * T * T;
  const err = (1 - D.acc) * .055 + (Math.hypot(tgt.vel.x, tgt.vel.z) > 5 ? .012 : 0);
  const d = aim.sub(mz).normalize(); d.x += rand(-err, err); d.y += rand(-err, err) * .7; d.z += rand(-err, err); d.normalize();
  spawnProj(type, mz, d.multiplyScalar(spd), { dmg: dmg * D.dmg, head: w.head || 1.5, src: w, life: 6, owner: b });
  if (type === 'flare') { botFlash(b, mz, 1.3); S.gun(w.snd || byId.revolver.snd, mz, .5); }
  else { b.kick = .6; b.lastFire = now; S.whoosh(mz, .3); S.click(type === 'bolt' ? 900 : 420, .3, .05, 0, mz); }
}
function botRocket(b, tgt, dist, D) {
  const mz = botMuzzle(b), aim = new V3(tgt.pos.x, tgt.pos.y + .35, tgt.pos.z);
  aim.addScaledVector(tgt.vel, dist / 40 * D.acc);
  const err = (1 - D.acc) * .05, d = aim.sub(mz).normalize(); d.x += rand(-err, err); d.z += rand(-err, err); d.normalize();
  spawnProj('rocket', mz.clone().addScaledVector(d, .3), d.clone().multiplyScalar(40), { life: 6, owner: b });
  botFlash(b, mz, 1.4); S.whoosh(mz, 1); S.click(180, .7, .09, 0, mz);
  for (let i = 0; i < 3; i++) puff(mz.clone().addScaledVector(d, -1.2), d.clone().multiplyScalar(-rand(2, 4)), .3, 1.3, .8, .3, 0xdcdcdc);
}
function botFlame(b, tgt, dist, w, D) {
  const mz = botMuzzle(b), dir = new V3(tgt.pos.x, tgt.pos.y + 1, tgt.pos.z).sub(mz).normalize();
  for (let i = 0; i < 2; i++) puff(mz.clone().addScaledVector(dir, .2), dir.clone().multiplyScalar(rand(11, 15)).add(new V3(rand(-1, 1), rand(-.5, 1), rand(-1, 1))), rand(.15, .3), rand(1.3, 2), Math.min(.55, dist / 14 + .05), .9, 0xffffff, true, TX.flame);
  worldFlash(mz.clone().addScaledVector(dir, 1.5), 0xff8a3a, 10, .1, 7);
  b.lastFire = now;
  if (dist < w.range && Math.random() < .85) { hurt(tgt, w.dmg * D.dmg, b, { name: w.name, quiet: true }); igniteEnt(tgt, 2.5, b); }
  b.flSnd -= w.tick; if (b.flSnd <= 0) { b.flSnd = .3; S.crackle(mz); }
}
function hurtPlayer(dmg, from, self, srcName, attacker) {
  if (!player.alive || (game.state !== 'fight' && !(base && base.live)) || dmg <= 0 || player.prot > 0) return;
  { const cw = cur(); if (cw && (cw.type === 'melee' || cw.type === 'saw')) dmg *= .78; } // closing in with a blade: harder to put down
  dmg *= SHOP_DEF();
  if (attacker && !self) { const o = player.hitOrder || (player.hitOrder = []); if (!o.includes(attacker)) o.push(attacker); }
  player.hp -= dmg; S.hurt(); vigT = .35; shake = Math.max(shake, .06);
  if (game.mode === 'story') { story.lastHit = now; if (attacker && attacker.zombie) story.inf = Math.min(100, story.inf + (attacker.mob ? 3 : 9)); }
  if (from && !self) showIndicator(from);
  if (player.hp <= 0 && game.state !== 'fight') { base.down(attacker); return; }
  if (player.hp <= 0) {
    player.hp = 0; player.alive = false; player.deathT = 0; stopSaw(); stopFlame(); stopSpin(); player.sprinting = false;
    onKill(self ? null : (attacker || null), player, srcName, false);
    if (game.mode === 'online') netSend({ t: 'died', by: attacker && attacker.net || 0, w: srcName || '' });
    if (MODES[game.mode].respawn && game.state === 'fight') message('처치당했습니다', `${attacker ? attacker.name + ' · ' : ''}${RESPAWN_T}초 후 부활`, 2);
  }
  updateHP();
}

// ================= HUD =================
const hud = { hm: $('hm'), xh: $('xh'), scope: $('scope'), charge: $('charge'), vig: $('vig'), msg: $('msg'), feed: $('feed') };
let hmT = 0, vigT = 0, msgT = 0, healT = 0;
const pdmg = [];
function hitmarker(head, kill) { hmT = kill ? .35 : .18; hud.hm.className = kill ? 'kill' : head ? 'head' : ''; }
const dnPool = []; for (let i = 0; i < 20; i++) { const d = document.createElement('div'); d.className = 'dn'; d.style.display = 'none'; $('tags').appendChild(d); dnPool.push({ d, p: new V3(), t: 0 }); }
let dnI = 0;
function dmgNumber(p, v, head) { const q = dnPool[dnI++ % dnPool.length]; q.p.copy(p).add(new V3(rand(-.2, .2), .2, rand(-.2, .2))); q.t = .8; q.d.textContent = v; q.d.className = 'dn' + (head ? ' h' : ''); q.d.style.display = 'block'; }
const indPool = []; for (let i = 0; i < 4; i++) { const e = document.createElement('i'); $('ind').appendChild(e); indPool.push({ e, from: new V3(), t: 0 }); }
let indI = 0;
function showIndicator(from) { const q = indPool[indI++ % indPool.length]; q.from.copy(from); q.t = 1.2; }
function addFeed(html) { const d = document.createElement('div'); d.innerHTML = html; hud.feed.appendChild(d); setTimeout(() => d.remove(), 4500); while (hud.feed.children.length > 6) hud.feed.firstChild.remove(); }
function message(text, sub = '', t = 1.6) { hud.msg.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); hud.msg.style.opacity = 1; msgT = t; }
let hintTm = 0;
function hint(text, t = 2.5) { const h = $('hint'); h.textContent = text; h.style.opacity = 1; clearTimeout(hintTm); hintTm = setTimeout(() => h.style.opacity = 0, t * 1000); }
function updateHP() { const v = Math.max(0, Math.ceil(player.hp)); $('hpN').textContent = v; $('hpF').style.width = Math.min(100, v / admMaxHp() * 100) + '%'; $('hpF').classList.toggle('low', v <= 35); }
let lastAmmoStr = '';
function updateAmmoUI(force) {
  const w = cur(); if (!w) return;
  const dashCd = w.type === 'gunblade' ? (w.mode === 'sword' ? Math.ceil(Math.max(0, w._dcd) * 10) : -1) : (w.dash || w.reflect || w.collapse) ? Math.ceil(Math.max(0, w._dcd) * 10) : -1;
  const s = [w.id, Math.ceil(w.ammo), w.mode, dashCd, !!wc.c4, player.reflectT > 0].join('|');
  if (s === lastAmmoStr && !force) return; lastAmmoStr = s;
  $('wName').textContent = w.name; $('wEn').textContent = w.en;
  const aN = $('aN'), aR = $('aR'), wm = $('wMode');
  aN.classList.remove('low');
  if (w.type === 'saw') { aN.textContent = Math.ceil(w.ammo) + '%'; aR.textContent = w.over ? '과열' : '연료'; aN.classList.toggle('low', w.ammo <= 25 || !!w.over); }
  else if (w.type === 'melee') { aN.textContent = '근접'; aR.textContent = ''; }
  else if (w.type === 'util') { aN.textContent = '×' + w.ammo; aR.textContent = ''; aN.classList.toggle('low', w.ammo <= 0); }
  else if (w.type === 'flame') { aN.textContent = Math.ceil(w.ammo) + '%'; aR.textContent = w.over ? '과열' : '연료'; aN.classList.toggle('low', w.ammo <= 25 || !!w.over); }
  else { aN.textContent = w.type === 'bow' ? (w.ammo > 0 ? '1' : '0') : String(w.ammo); aR.textContent = '/ ∞'; aN.classList.toggle('low', w.type !== 'bow' && w.mag > 1 && w.ammo <= Math.ceil(w.mag * .25)); }
  let txt = '', cls = '';
  if (w.type === 'gunblade') { const lk = w.ammo <= 0; cls = lk ? 'lock' : w.mode; txt = lk ? '총 모드 고정 · 장전 필요' : w.mode === 'sword' ? (dashCd > 0 ? `검 모드 · 대쉬 ${(dashCd / 10).toFixed(1)}초` : '검 모드 · 우클릭 대쉬') : '총 모드'; }
  else if (w.dash) { cls = dashCd > 0 ? 'lock' : 'gun'; txt = dashCd > 0 ? `대쉬 ${(dashCd / 10).toFixed(1)}초` : (w.dash.charge ? '우클릭 유지 · 놓으면 돌진' : '우클릭 대쉬 준비'); }
  else if (w.collapse) { cls = dashCd > 0 ? 'lock' : 'gun'; txt = dashCd > 0 ? `붕괴 ${(dashCd / 10).toFixed(1)}초` : '우클릭 붕괴 · 둔화된 적 −50'; }
  else if (w.reflect) { cls = player.reflectT > 0 ? 'sword' : dashCd > 0 ? 'lock' : 'gun'; txt = player.reflectT > 0 ? '반사 중!' : dashCd > 0 ? `반사 ${(dashCd / 10).toFixed(1)}초` : '우클릭·Q 총알 반사'; }
  else if (w.backstab) { cls = 'gun'; txt = '백스탭 한방 · 이속 +10%'; }
  else if (w.dj) { cls = 'gun'; txt = '더블 점프 가능'; }
  else if (w.util === 'c4' && wc.c4) { cls = 'sword'; txt = '좌클릭으로 폭파'; }
  else if (w.type === 'saw') { cls = 'sword'; txt = '좌클릭 유지 · 사용 중 이동 속도 증가'; }
  else if (w.type === 'flame') { cls = 'sword'; txt = '좌클릭 유지 · 발사 중 감속'; }
  else if (w.spin) { cls = 'sword'; txt = '좌클릭 유지 · 회전 후 발사'; }
  wm.hidden = !txt; wm.className = cls; wm.textContent = txt;
}
function updateSlots() { $('slots').innerHTML = kit.map((w, i) => `<div class="${i === wc.slot ? 'on' : ''}"${w.slot !== 'm' && meleeOnly() ? ' style="opacity:.3"' : ''}><b>${i + 1}</b>${esc(w.name)}${w.type === 'util' ? ` <small>×${w.ammo}</small>` : ''}</div>`).join(''); }
const _pp = new V3();
function project(p) { _pp.copy(p).project(camera); return { x: (_pp.x * .5 + .5) * innerWidth, y: (-_pp.y * .5 + .5) * innerHeight, ok: _pp.z < 1 && _pp.z > -1 }; }
let lastSlotsStr = '';
const _eye = new V3();
function updateHUD(dt) {
  const w = cur();
  const sp = spreadNow(), px = Math.tan(sp) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * innerHeight / 2, gap = 4 + px;
  const xs = hud.xh.children;
  xs[0].style.top = (-gap - 10) + 'px'; xs[1].style.top = gap + 'px'; xs[2].style.left = (-gap - 10) + 'px'; xs[3].style.left = gap + 'px';
  const gunLike = !['melee', 'saw', 'util', 'throw', 'flame'].includes(w.type) && !(w.type === 'gunblade' && w.mode === 'sword');
  let xo = gunLike ? 1 - clamp((wc.ads - .4) * 3, 0, 1) : 0; if (!player.alive) xo = 0;
  xo *= 1 - wc.sprintK;
  for (let i = 0; i < 4; i++) xs[i].style.opacity = xo;
  const adsDot = gunLike && wc.ads > .5 && !scopedW(w);
  xs[4].style.opacity = !player.alive ? 0 : ((w.type === 'bow' || w.type === 'rocket' || !gunLike || adsDot) ? 1 : xo) * (1 - wc.sprintK * .7);
  hud.xh.classList.toggle('ads', adsDot);
  hud.xh.classList.toggle('on', aimOnEnemy);
  hud.scope.style.opacity = scopedW(w) && player.alive && wc.ads > .85 ? clamp((wc.ads - .85) / .1, 0, 1) : 0;
  hud.scope.style.transform = `translate(${(wc.cr * 500).toFixed(1)}px, ${(wc.ck * 700).toFixed(1)}px)`;
  const chg = w.type === 'bow' ? wc.draw : wc.chg > 0 ? wc.chg : 0; hud.charge.style.opacity = chg > .02 ? 1 : 0; hud.charge.firstChild.style.width = (chg * 100) + '%'; hud.charge.classList.toggle('full', chg >= 1);
  $('rl').style.opacity = wc.state === 'reload' ? 1 : 0;
  hmT -= dt; hud.hm.style.opacity = hmT > 0 ? clamp(hmT * 6, 0, 1) : 0;
  vigT -= dt; hud.vig.style.opacity = clamp(vigT * 2.5, 0, .9);
  healT -= dt; $('healv').style.opacity = clamp(healT * 2, 0, .8);
  $('lowhp').style.opacity = player.alive && player.hp < 35 && game.state === 'fight' ? .6 + Math.sin(now * 5) * .2 : 0;
  $('flashOv').style.opacity = clamp(player.flashT, 0, 1);
  const bf = $('buff');
  if (player.gateT > 0) { bf.hidden = false; bf.textContent = `게이트 가속 · ${player.gateT.toFixed(1)}초`; }
  else if (player.buffT > 0) { bf.hidden = false; bf.textContent = `${isFree() ? '이동 속도 증가' : '전쟁의 뿔'} · ${player.buffT.toFixed(1)}초`; }
  else if (player.prot > 0) { bf.hidden = false; bf.textContent = `부활 보호 · ${player.prot.toFixed(1)}초`; }
  else if (!player.alive && player.respawnT > 0) { bf.hidden = false; bf.textContent = `부활까지 ${player.respawnT.toFixed(1)}초`; }
  else bf.hidden = true;
  msgT -= dt; if (msgT <= 0) hud.msg.style.opacity = 0;
  for (const q of indPool) {
    q.t -= dt; if (q.t <= 0) { q.e.style.opacity = 0; continue; }
    const ang = Math.atan2(q.from.x - player.pos.x, -(q.from.z - player.pos.z)) + player.yaw;
    q.e.style.transform = `rotate(${ang}rad)`; q.e.style.opacity = clamp(q.t, 0, 1);
  }
  _eye.copy(camera.position);
  for (const b of bots) {
    if ((ADM.on && ADM.xray) !== !!b._xr) xrayBot(b, ADM.on && ADM.xray);
    if (!b.alive || !b.g.visible || b.mob && now - (b.hurtT ?? -9) > 1.2) { if (b.tagOn !== false) { b.tagOn = false; b.tag.style.display = 'none'; } continue; } // one of the horde shows its bar only just after a hit
    const head = new V3(b.pos.x, b.pos.y + 2.15, b.pos.z), pr = project(head), dd = b.pos.distanceTo(player.pos);
    const ally = !isEnemy(player, b);
    let vis = false;
    if (pr.ok) {
      if (ally) vis = dd < 80;
      else { const d = head.clone().sub(_eye), L = d.length(); d.normalize(); b.visTo = !rayMap(_eye, d, L - .3) && !smokeBlocks(_eye, head); vis = b.visTo && (dd < 45 || b.dummy) || dd < 6 || !!b._xr; }
    }
    if (b.tagOn !== vis) { b.tagOn = vis; b.tag.style.display = vis ? 'block' : 'none'; }
    if (vis) {
      b.tag.style.left = pr.x + 'px'; b.tag.style.top = pr.y + 'px'; (b.tagB || (b.tagB = b.tag.querySelector('b'))).style.width = Math.max(0, b.hp / (b.maxHp || 100) * 100) + '%';
      const t = (b.dummy ? `훈련용 더미${b.move ? ' · 이동' : ''}` : b.student && b === story.worker ? `🔧 ${STUDENT_NAMES[b.idx]} · ${story.work.down ? '부상' : Math.round(story.prog * 100) + '%'}` : b.zombie || b.student ? b.name : `${b.name}${ffaLike() ? '' : ally ? ' · 아군' : ''}${b.blind > 0 ? ' · 실명' : ''}`) + (b.warpT > 0 ? ' · 둔화' : '') + (b.burnT > 0 ? ' · 화상' : '') + (b.frozenT > 0 ? ' · 빙결' : '');
      if (t !== b.tagTxt) { b.tagTxt = t; b.tag.querySelector('span').textContent = t; }
    }
  }
  // aim friction: is the crosshair resting on an enemy?
  aimOnEnemy = false;
  if (player.alive && !game.menuOpen) { aimBasis(); const hm = rayMap(_o, _f, 120), mt = hm ? hm.t : 120; for (const b of targetsOfPlayer()) if (rayBot(_o, _f, b, mt, .3)) { aimOnEnemy = true; break; } }
  for (const q of dnPool) {
    if (q.t <= 0) continue; q.t -= dt; q.p.y += dt * .9;
    if (q.t <= 0) { q.d.style.display = 'none'; continue; }
    const pr = project(q.p); if (!pr.ok) { q.d.style.display = 'none'; continue; }
    q.d.style.display = 'block'; q.d.style.left = pr.x + 'px'; q.d.style.top = pr.y + 'px'; q.d.style.opacity = clamp(q.t * 2.5, 0, 1);
  }
  if (MATCH.has(game.state) && game.mode !== 'story') { const s = Math.max(0, Math.ceil(game.clock)); const c = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if ($('clock').textContent !== c) $('clock').textContent = c; }
  const ss = kit.map(k => k.id + k.ammo).join() + wc.slot; if (ss !== lastSlotsStr) { lastSlotsStr = ss; updateSlots(); }
  if (isFree()) {
    while (pdmg.length && now - pdmg[0].t > 3) pdmg.shift();
    const tot = pdmg.reduce((s, x) => s + x.d, 0); const span = pdmg.length ? Math.max(.5, now - pdmg[0].t) : 1;
    const t = pdmg.length ? `최근 3초 피해 ${tot} · DPS ${Math.round(tot / span)}` : '더미를 공격하면 피해량이 표시됩니다';
    if ($('dps').textContent !== t) $('dps').textContent = t;
  }
  if (boardOpen) { boardT -= dt; if (boardT <= 0) { boardT = .3; renderBoard($('boardBody')); } }
}
function leader() { let best = null; for (const e of allEnts()) if (!best || (game.mode === 'gungame' ? e.gg > best.gg || (e.gg === best.gg && e.kills > best.kills) : e.kills > best.kills)) best = e; return best; }
function updateScoreUI() {
  if (!MODES[game.mode]) return;
  const m = game.mode;
  let h = '';
  if (m === 'story') {
    $('tL').textContent = '학생'; $('tR').textContent = '좀비'; $('sY').textContent = story.students.filter(x => x.alive).length; $('sB').textContent = story.pool.filter(z => z.alive).length;
    $('rnd').textContent = '해오름고 탈출'; $('clock').textContent = BEATS[story.stage].name; $('pips').innerHTML = ''; return;
  }
  if (m === 'duel') {
    const team = game.size > 1;
    $('tL').textContent = team ? '우리 팀' : '나'; $('tR').textContent = team ? '적 팀' : '봇'; $('sY').textContent = game.score[0]; $('sB').textContent = game.score[1]; $('rnd').textContent = `라운드 ${game.round} · ${game.size}v${game.size}`;
    for (let i = 0; i < WIN; i++) h += `<i class="${i < game.score[0] ? 'me' : ''}"></i>`; h += '<i style="background:none;width:6px"></i>'; for (let i = 0; i < WIN; i++) h += `<i class="${i < game.score[1] ? 'en' : ''}"></i>`;
  } else if (m === 'tdm') {
    $('tL').textContent = '우리 팀'; $('tR').textContent = '적 팀'; $('sY').textContent = game.teamKills[0]; $('sB').textContent = game.teamKills[1]; $('rnd').textContent = `팀 데스매치 · 목표 ${game.target}`;
  } else {
    const L = leader(), gg = m === 'gungame';
    $('tL').textContent = '나'; $('sY').textContent = gg ? `${Math.min(player.gg + 1, LADDER.length)}` : player.kills;
    $('tR').textContent = L === player ? '1위 (나)' : `1위 ${L ? L.name : ''}`; $('sB').textContent = L ? (gg ? Math.min(L.gg + 1, LADDER.length) : L.kills) : 0;
    $('rnd').textContent = gg ? `건게임 · ${byId[LADDER[Math.min(player.gg, LADDER.length - 1)]].name}` : m === 'online' ? `${1 + clamp(Math.floor((player.pos.y + .3) / mapInfo.H), 0, 6)}층 · ${bots.length + 1}명` : `개인전 · 목표 ${game.target}킬`;
  }
  $('pips').innerHTML = h;
}
let boardOpen = false, boardT = 0;
function renderBoard(el) {
  const ents = allEnts().slice();
  const gg = game.mode === 'gungame';
  const sortF = (a, b) => gg ? (b.gg - a.gg || b.kills - a.kills) : (b.kills - a.kills || a.deaths - b.deaths);
  const row = e => `<tr class="${e === player ? 'me' : ''}"><td>${esc(e.name)}</td><td>${e.kills}</td><td>${e.deaths}</td>${gg ? `<td>${Math.min(e.gg + 1, LADDER.length)}/${LADDER.length}</td>` : ''}<td>${e.alive ? '' : '☠'}</td></tr>`;
  const head = `<tr><th>이름</th><th>처치</th><th>사망</th>${gg ? '<th>무기</th>' : ''}<th></th></tr>`;
  if (MODES[game.mode]?.team) {
    const t0 = ents.filter(e => e.team === 0).sort(sortF), t1 = ents.filter(e => e.team === 1).sort(sortF);
    el.innerHTML = `<div class="bt a"><h4>우리 팀</h4><table>${head}${t0.map(row).join('')}</table></div><div class="bt e"><h4>적 팀</h4><table>${head}${t1.map(row).join('')}</table></div>`;
  } else el.innerHTML = `<div class="bt"><table>${head}${ents.sort(sortF).map(row).join('')}</table></div>`;
}

// ================= GAME FLOW =================
function unlockedW(w) { return !!w && (!w.hidden || !!(shop && shop.st.unlock && shop.st.unlock[w.hidden])); }
function applyLoadout() {
  if (game.mode === 'gungame' && !isFree()) { const w = byId[LADDER[Math.min(player.gg, LADDER.length - 1)]]; kit = w.id === 'knife' ? [w] : [w, byId.knife]; }
  else kit = SLOTS.map(s => unlockedW(byId[loadout[s]]) && byId[loadout[s]].slot === s ? byId[loadout[s]] : WD.find(w => w.slot === s));
}
function refill(list) { for (const w of list) { w.ammo = w.mag; w.over = false; w.mode = 'gun'; w._dcd = 0; w._shots = 0; if (w.m.P.rocket) w.m.P.rocket.visible = true; } }
function setGGKit() { applyLoadout(); refill(kit); equip(0, true); updateScoreUI(); }
function resetPlayerState() {
  player.hitOrder = [];
  Object.assign(player, { hp: admMaxHp(), alive: true, slideT: 0, airLock: 0, dashT: 0, buffT: 0, gateT: 0, flashT: 0, warpT: 0, airJumped: false, prot: 0, respawnT: 0, sprinting: false, pitch: 0, deathT: 0 });
  player.vel.set(0, 0, 0);
  Object.assign(wc, { state: 'idle', cd: 0, burstLeft: 0, draw: 0, drawing: false, nockP: 1, boltP: 1, pumpP: 1, swing: -1, trans: 0, transTo: 0, pendingMode: null, autoReload: false, bloom: 0, c4: null, sprintK: 0, spinK: 0 });
  stopSaw(); stopFlame();
}
function setHudMode() {
  const free = isFree();
  $('top').hidden = free; $('area').hidden = !free; $('dps').hidden = !free;
  $('area').innerHTML = '<b>본부</b> · <span style="color:#2de2c9">무기고</span> <span style="color:#ffd166">상점</span> <span style="color:#ff5a1f">매치</span> <span style="color:#b46bff">온라인</span> · <kbd>Tab</kbd> 메뉴';
}
function loadMap(i, scale = 1) { mapInfo = maps.build(i, scale); rebuildEnv(); computeSpawns(); buildNav(); if (NAV.on && mapInfo.huge) for (const k of ['A', 'B', 'F']) SP[k] = SP[k].filter(p => { const q = navNode(p.x, p.y, p.z); return q >= 0 && NAV.ok[q]; }); SMP.surface = mapInfo.surface || 'concrete'; }
// ---- bot navigation: every walkable surface on a 1 m grid (several storeys per cell), linked by steps, hops and drops,
// with cached flow fields per goal ----
const NAV = { on: false, fields: new Map(), budget: 0, bt: -1 };
const NB8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function buildNav() {
  NAV.on = false; NAV.fields.clear(); NAVW.ask.clear();
  if (!mapInfo || mapInfo.kind !== 'arena' || (mapInfo.huge && game.mode === 'online')) return; // no bots in the online building
  const bd = mapInfo.bounds, X0 = Math.floor(bd[0]) - 1, Z0 = Math.floor(bd[2]) - 1, NX = Math.ceil(bd[1]) - X0 + 1, NZ = Math.ceil(bd[3]) - Z0 + 1, n = NX * NZ;
  const cellS = new Array(n), near1 = new Array(n), r = .34, R = .85, TOP = mapInfo.huge ? 38.5 : 10.2;
  for (const sb of maps.solids) {
    if (sb.min.y > TOP + .8) continue;
    for (let z = Math.max(0, Math.floor(sb.min.z - R - Z0)); z <= Math.min(NZ - 1, Math.floor(sb.max.z + R - Z0)); z++)
      for (let x = Math.max(0, Math.floor(sb.min.x - R - X0)); x <= Math.min(NX - 1, Math.floor(sb.max.x + R - X0)); x++) {
        const cx = X0 + x + .5, cz = Z0 + z + .5, k = x + z * NX; if (cx < sb.min.x - R || cx > sb.max.x + R || cz < sb.min.z - R || cz > sb.max.z + R) continue;
        (near1[k] || (near1[k] = [])).push(sb); if (cx < sb.min.x - r || cx > sb.max.x + r || cz < sb.min.z - r || cz > sb.max.z + r) continue; (cellS[k] || (cellS[k] = [])).push(sb);
      }
  }
  // surfaces: tops of boxes (or the ground) with head room above
  const start = new Int32Array(n + 1), ys = [], cs = [];
  for (let k = 0; k < n; k++) {
    start[k] = ys.length; const L = cellS[k], cand = [0], cx = X0 + k % NX + .5, cz = Z0 + Math.floor(k / NX) + .5; if (L) for (const b of L) if (b.max.y < TOP && Math.min(b.max.x - b.min.x, b.max.z - b.min.z) >= .5 && cx > b.min.x - .06 && cx < b.max.x + .06 && cz > b.min.z - .06 && cz < b.max.z + .06) cand.push(b.max.y);
    cand.sort((a, b) => a - b); let prev = -9;
    for (const h of cand) { if (h - prev < .02) continue; if (L && L.some(b => b.min.y < h + 1.75 && (b.max.y > h + .57 || (b.max.y > h + .03 && cx > b.min.x - .06 && cx < b.max.x + .06 && cz > b.min.z - .06 && cz < b.max.z + .06)))) continue; prev = h; ys.push(h); cs.push(k); }
  }
  start[n] = ys.length; const m = ys.length, H = Float32Array.from(ys), C = Int32Array.from(cs);
  // forward links v → u, stored backwards (the fields run from the goal outward)
  const fw = new Int32Array(m * 8).fill(-1), fc = new Uint8Array(m * 8), deg = new Int32Array(m + 1);
  const land = (a, k) => { let b = -1; for (let q = start[k]; q < start[k + 1]; q++) if (H[q] <= H[a] + 1.15) b = q; if (b >= 0 && H[b] < H[a] - .7) { const L = cellS[k], cx = X0 + k % NX + .5, cz = Z0 + Math.floor(k / NX) + .5; if (L) for (const s of L) if (s.max.y > H[b] + .1 && s.min.y < H[a] + 1.6 && cx > s.min.x - .06 && cx < s.max.x + .06 && cz > s.min.z - .06 && cz < s.max.z + .06) return -1; } return b; }; // a drop needs an open shaft
  // anything standing between two neighbouring cells: 0 clear, 1 low enough to vault, 2 a wall
  const between = (k, dx, dz, h) => { const L = near1[k]; if (!L) return 0; const cx = X0 + k % NX + .5, cz = Z0 + Math.floor(k / NX) + .5, w = .37, x0 = Math.min(cx, cx + dx) - (dx ? 0 : w), x1 = Math.max(cx, cx + dx) + (dx ? 0 : w), z0 = Math.min(cz, cz + dz) - (dz ? 0 : w), z1 = Math.max(cz, cz + dz) + (dz ? 0 : w); let v = 0; for (const b of L) if (b.max.y > h + .57 && b.min.y < h + 1.7 && b.max.x > x0 && b.min.x < x1 && b.max.z > z0 && b.min.z < z1) { if (b.max.y > h + 1.01) return 2; v = 1; } return v; };
  for (let a = 0; a < m; a++) { const k = C[a], x = k % NX;
    for (let e = 0; e < 8; e++) { const [dx, dz] = NB8[e]; if (x + dx < 0 || x + dx >= NX) continue; const kk = k + dx + dz * NX; if (kk < 0 || kk >= n) continue; const b = land(a, kk); if (b < 0) continue; const dh = H[b] - H[a]; let hop = dh > .6;
      if (dx && dz) { // corner to corner only over open, level floor
        const p = land(a, k + dx), q = land(a, k + dz * NX); if (p < 0 || q < 0 || Math.abs(H[p] - H[a]) > .6 || Math.abs(H[q] - H[a]) > .6 || Math.abs(dh) > .6) continue;
        if (between(k, dx, 0, H[a]) || between(k, 0, dz, H[a]) || between(kk, -dx, 0, H[b]) || between(kk, 0, -dz, H[b])) continue;
      } else { const v = between(k, dx, dz, dh > .6 ? H[b] - .37 : dh > 0 ? H[a] : H[a]); if (v === 2 || (v && dh > .1)) continue; if (v) hop = true; }
      fw[a * 8 + e] = b; fc[a * 8 + e] = (hop ? 40 : dh < -1.5 ? 2 : 1) * (dx && dz ? 3 : 2); deg[b + 1]++; } }
  for (let i = 0; i < m; i++) deg[i + 1] += deg[i];
  const rv = new Int32Array(deg[m]), rc = new Uint8Array(deg[m]), fill = deg.slice(); for (let a = 0; a < m; a++) for (let e = 0; e < 8; e++) { const b = fw[a * 8 + e]; if (b >= 0) { rv[fill[b]] = a; rc[fill[b]++] = fc[a * 8 + e]; } }
  Object.assign(NAV, { X0, Z0, NX, NZ, H, C, start, m, fw, fc, rs: deg, rv, rc });
  // keep only what can be reached on foot from a spawn (tops of walls and the like drop out)
  const ok = new Uint8Array(m), s0 = SP.A[0] || SP.F[0]; NAV.ok = ok; if (s0) { const st = [navNode(s0.x, s0.y, s0.z)]; if (st[0] >= 0) { ok[st[0]] = 1; while (st.length) { const a = st.pop(); for (let e = 0; e < 8; e++) { const b = fw[a * 8 + e]; if (b >= 0 && !ok[b]) { ok[b] = 1; st.push(b); } } } } }
  NAV.on = true;
  if (mapInfo.perches) mapInfo.perches = mapInfo.perches.filter(p => { const q = navNode(p.top.x, p.h, p.top.z); return q >= 0 && ok[q] && Math.abs(H[q] - p.h) < .3; }); // props may have taken the spot
}
const navCell = (x, z) => { const cx = Math.floor(x) - NAV.X0, cz = Math.floor(z) - NAV.Z0; return cx < 0 || cz < 0 || cx >= NAV.NX || cz >= NAV.NZ ? -1 : cx + cz * NAV.NX; };
// surface under a point at height y
function navNode(x, y, z) { const k = navCell(x, z); if (k < 0) return -1; let b = -1, bd = 1e9; for (let q = NAV.start[k]; q < NAV.start[k + 1]; q++) { const d = NAV.H[q] <= y + .6 ? y - NAV.H[q] : (NAV.H[q] - y) * 4; if (d < bd) { bd = d; b = q; } } return b; }
function navNear(x, y, z) { // reachable surface closest to a point, looking up to 2 m around
  let b = -1, bd = 1e9; const X = Math.floor(x), Z = Math.floor(z);
  for (let r = 0; r <= 2 && b < 0; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const k = navCell(X + dx + .5, Z + dz + .5); if (k < 0) continue; for (let q = NAV.start[k]; q < NAV.start[k + 1]; q++) { const h = Math.abs(NAV.H[q] - y); if (!NAV.ok[q] || h > 1.3) continue; const d = h * 2 + Math.hypot(X + dx + .5 - x, Z + dz + .5 - z); if (d < bd) { bd = d; b = q; } } }
  if (b >= 0) return b; const g = navNode(x, y, z); return g >= 0 && NAV.ok[g] ? g : -1;
}
// small maps: a field is worked out at once, a few per frame. The big building has far too many cells for that, so its
// fields grow a slice at a time (callers keep following their previous field until the new one is ready).
let navJob = null; const NAV_MS = 2;
function navRun(J, until) {
  const { rs, rv, rc } = NAV, { f, buckets } = J;
  for (; J.d < buckets.length; J.d++, J.i = 0) { const B = buckets[J.d], d = J.d; if (!B) continue;
    for (; J.i < B.length; J.i++) { if (until && !(J.i & 255) && performance.now() > until) return false; const u = B[J.i]; if (f[u] !== d) continue; for (let q = rs[u], e = rs[u + 1]; q < e; q++) { const v = rv[q], nd = d + rc[q]; if (nd >= f[v] || nd > 65000) continue; f[v] = nd; (buckets[nd] || (buckets[nd] = [])).push(v); } } buckets[d] = null; }
  return true;
}
function navKeep(gk, f) { NAV.fields.set(gk, f); if (NAV.fields.size > (NAV.m > 60000 ? 24 : NAV.m > 9000 ? 48 : 96)) NAV.fields.delete(NAV.fields.keys().next().value); return f; }
const navNew = gk => { const f = new Uint16Array(NAV.m).fill(65535); f[gk] = 0; return { gk, f, buckets: [[gk]], d: 0, i: 0, of: NAV.H }; };
// the big building's fields are worked out on another thread; if that is not allowed (or it goes quiet) the slices above take over
const NAVW = { w: null, of: null, id: 0, ask: new Map() };
const NAVW_SRC = `let g;onmessage=e=>{const m=e.data;if(m.rs){g=m;return}if(!g||m.id!==g.id)return;const{rs,rv,rc,m:n}=g,f=new Uint16Array(n).fill(65535),K=[[m.gk]];f[m.gk]=0;
for(let d=0;d<K.length;d++){const B=K[d];if(!B)continue;for(let i=0;i<B.length;i++){const u=B[i];if(f[u]!==d)continue;for(let q=rs[u],z=rs[u+1];q<z;q++){const v=rv[q],t=d+rc[q];if(t>=f[v]||t>65000)continue;f[v]=t;(K[t]||(K[t]=[])).push(v)}}K[d]=null}postMessage({gk:m.gk,id:m.id,f},[f.buffer])}`;
function navAsk(gk) {
  const W = NAVW; if (W.w === false) return false;
  if (!W.w) try { const u = URL.createObjectURL(new Blob([NAVW_SRC], { type: 'text/javascript' })); W.w = new Worker(u); W.w.onerror = () => { W.w = false; W.ask.clear(); }; W.w.onmessage = e => { const d = e.data; if (d.id !== W.id || W.of !== NAV.H) return; W.ask.delete(d.gk); navKeep(d.gk, d.f); }; } catch (e) { W.w = false; return false; }
  if (W.of !== NAV.H) { W.of = NAV.H; W.id++; W.ask.clear(); W.w.postMessage({ id: W.id, m: NAV.m, rs: NAV.rs, rv: NAV.rv, rc: NAV.rc }); }
  for (const t of W.ask.values()) if (now - t > 1.5 || now < t) return false; // no answer
  if (!W.ask.has(gk) && W.ask.size < 3) { W.ask.set(gk, now); W.w.postMessage({ id: W.id, gk }); }
  return true;
}
function navField(gk) {
  let f = NAV.fields.get(gk); if (f) { NAV.fields.delete(gk); NAV.fields.set(gk, f); return f; }
  const big = NAV.m > 30000; if (big && navAsk(gk)) return null;
  if (NAV.bt !== now) { NAV.bt = now; NAV.budget = NAV.m > 9000 ? 1 : 3; if (big && navJob && navJob.of === NAV.H) { if (navRun(navJob, performance.now() + NAV_MS)) { navKeep(navJob.gk, navJob.f); navJob = null; } } }
  if (big) { if (!navJob || navJob.of !== NAV.H) navJob = navNew(gk); return null; }
  if (NAV.budget-- <= 0) return null; // spread the work over frames
  const J = navNew(gk); navRun(J, 0); return navKeep(gk, J.f);
}
const _nv = new V3(), _nv2 = new V3(), _bd2 = new V3();
const navX = q => NAV.X0 + (NAV.C[q] % NAV.NX) + .5, navZ = q => NAV.Z0 + Math.floor(NAV.C[q] / NAV.NX) + .5;
// direction (xz, unit) from p toward goal along the walkable field; null when there is no route
function navDir(p, goal, out) {
  if (!NAV.on) return null;
  let gx = goal.x, gz = goal.z; if (Math.hypot(gx - p.x, gz - p.z) > 9) { gx = Math.floor(gx / 3) * 3 + 1.5; gz = Math.floor(gz / 3) * 3 + 1.5; } // far goals share fields
  let gk = navNear(gx, goal.y, gz); if (gk < 0) gk = navNear(goal.x, goal.y, goal.z); let cur = navNode(p.x, p.y, p.z); if (gk < 0) return null; if (cur >= 0 && NAV.H[cur] > p.y + .3) cur = -1; // beside a step, not on it
  let f = navField(gk); if (!f) { f = p._f && p._fm === NAV.m ? p._f : null; if (!f) return null; } p._f = f; p._fm = NAV.m;
  if (cur < 0 || f[cur] === 65535 || NAV.H[cur] < p.y - 1.4) { // pressed to a wall or on a ledge: step to the best neighbour
    let b = -1, bv = 1e9; for (let e = 0; e < 9; e++) { const dx = e < 8 ? NB8[e][0] : 0, dz = e < 8 ? NB8[e][1] : 0, q = navNode(p.x + dx, p.y, p.z + dz); if (q < 0 || f[q] === 65535 || NAV.H[q] > p.y + 1.2) continue; const x = navX(q), z = navZ(q), dh = NAV.H[q] - p.y;
      let c = f[q] + Math.hypot(x - p.x, z - p.z) * 4 + (dh > .62 ? 45 : 0) - (p._nb === q ? 8 : 0); if (overlapAny((x + p.x) / 2, p.y + .6, (z + p.z) / 2, .3, .9)) c += 60; if (dh < -.7 && overlapAny(x, p.y - .1, z, .36, .05)) c += overlapAny(x, p.y - .1, z, .08, .05) ? 60 : 2; if (c < bv) { bv = c; b = q; } } p._nb = b;
    if (b < 0) return null;
    if (Math.hypot(navX(b) - p.x, navZ(b) - p.z) < .15) { let bb = b, v = 1e9; for (let e = 0; e < 8; e++) { const j = NAV.fw[b * 8 + e]; if (j >= 0 && f[j] < f[b] && f[j] + NAV.fc[b * 8 + e] < v) { v = f[j] + NAV.fc[b * 8 + e]; bb = j; } } b = bb; }
    return out.set(navX(b) - p.x, 0, navZ(b) - p.z).normalize();
  }
  p._nb = -1; let aim = -1; _nv.set(p.x, p.y + .4, p.z);
  for (let s = 0; s < 4; s++) {
    let b = -1, bv = 1e9; for (let e = 0; e < 8; e++) { const j = NAV.fw[cur * 8 + e]; if (j >= 0 && f[j] < f[cur] && f[j] + NAV.fc[cur * 8 + e] < bv) { bv = f[j] + NAV.fc[cur * 8 + e]; b = j; } }
    if (b < 0) break; cur = b; _nv2.set(navX(cur) - p.x, 0, navZ(cur) - p.z); const L = _nv2.length();
    if (s === 0) { aim = cur; continue; } if (Math.abs(NAV.H[cur] - p.y) > .7) break;
    let clear = true; for (let t = .3; t < L && clear; t += .3) { const x = p.x + _nv2.x / L * t, z = p.z + _nv2.z / L * t, q = navNode(x, p.y, z); if (q < 0 || Math.abs(NAV.H[q] - p.y) > .7 || overlapAny(x, p.y + .6, z, .36, .9)) clear = false; } if (clear) aim = cur; else break;
  }
  if (aim < 0) return null;
  out.set(navX(aim) - p.x, 0, navZ(aim) - p.z); const L = out.length(); return L < 1e-3 ? null : out.multiplyScalar(1 / L);
}
const LONG_W = new Set(['ar', 'br', 'sn', 'mg', 'bw', 'xb', 'rp', 'gb']);
// a spot near the bot that the enemy cannot see (for falling back when hurt)
function coverSpot(b, from) {
  _be.set(from.x, from.y + 1.5, from.z); let best = null, bd = 1e9;
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + Math.random() * .3, r = 3 + (i % 3) * 2.2, x = b.pos.x + Math.sin(a) * r, z = b.pos.z + Math.cos(a) * r;
    const k = NAV.on ? navNode(x, b.pos.y, z) : -1; if (NAV.on && (k < 0 || !NAV.ok[k] || Math.abs(NAV.H[k] - b.pos.y) > 3.4)) continue;
    const y = NAV.on ? NAV.H[k] : 0, t = new V3(x, y + 1.3, z), d = t.clone().sub(_be), L = d.length(); d.multiplyScalar(1 / L);
    if (!rayMap(_be, d, L - .2)) continue;
    const sc = r + Math.hypot(x - from.x, z - from.z) * -.15; if (sc < bd) { bd = sc; best = new V3(x, y, z); }
  }
  return best;
}
// same motif, more room: 1v1/2v2 play the compact arena, bigger fights a stretched one, online rooms the biggest
function arenaScale(mode, size) { if (mode === 'online') return 2.2; const n = MODES[mode] && MODES[mode].team ? size : Math.ceil(size * 2 / 2); return n <= 2 ? 1 : n === 3 ? 1.3 : n === 4 ? 1.45 : 1.6; }
function enterFree(kind) {
  if (story.on) leaveStory();
  if (net.ws || net.rm || net.pp) netClose(true);
  stopLoops(); clearWorldObjects(); removeAllBots(); pdmg.length = 0;
  game.mode = 'none'; game.state = kind; game.paused = false;
  loadMap(LOBBY_MAP); buildArmoury();
  for (const d of mapInfo.dummies) makeBot({ dummy: true, team: 1, name: '더미', color: 0xd8c9a0, accent: 0xf2c14e, pos: d.p, yaw: d.yaw, move: d.move }).atk = d.atk; base.setup();
  for (const p of mapInfo.pads) makePad(p, true);
  for (const z of mapInfo.zones) z.in = false;
  applyLoadout(); refill(WD); resetPlayerState();
  { const sp = kind === 'practice' && mapInfo.spawnRange || mapInfo.spawn; placeEnt(player, sp.p, sp.yaw); player.yaw = sp.yaw; }
  equip(0, true); updateHP();
  $('hud').hidden = false; $('pause').hidden = true; $('end').hidden = true; $('between').hidden = true; $('board').hidden = true;
  setHudMode(); updateAmmoUI(true);
  message(kind === 'lobby' ? '로비' : '연습장', kind === 'lobby' ? 'Tab 메뉴' : '', 2);
}
function startMatch() {
  audioInit();
  game.menuOpen = false; $('menu').hidden = true;
  if (story.on) leaveStory();
  const mode = game.modeSel; game.mode = mode;
  game.map = game.mapSel < 0 ? (L => L[Math.floor(Math.random() * L.length)])(MAP_INFO.map((m, i) => i).filter(i => !MAP_INFO[i].huge || arenaScale(mode, game.size) >= 1.45)) : game.mapSel;
  game.state = 'count';
  stopLoops(); clearWorldObjects(); removeAllBots();
  loadMap(game.map, arenaScale(mode, game.size));
  const n = game.size;
  if (MODES[mode].team) {
    for (let i = 0; i < n - 1; i++) makeBot({ team: 0, name: `아군-${i + 1}`, color: ALLY_COL[i % ALLY_COL.length], accent: 0xffffff });
    for (let i = 0; i < n; i++) makeBot({ team: 1, name: `적-${i + 1}`, color: ENEMY_COL[i % ENEMY_COL.length], accent: 0xffd166 });
  } else for (let i = 0; i < n * 2 - 1; i++) makeBot({ team: 1 + i, name: `BOT-${i + 1}`, color: FFA_COL[i % FFA_COL.length], accent: 0xffffff });
  for (const e of allEnts()) { e.kills = 0; e.deaths = 0; e.gg = 0; }
  game.score = [0, 0]; game.teamKills = [0, 0]; game.round = 1; game.matchOver = false; game.winner = null;
  game.target = mode === 'tdm' ? 10 + 5 * n : mode === 'ffa' ? 15 : LADDER.length;
  $('end').hidden = true; $('pause').hidden = true; $('between').hidden = true; $('hud').hidden = false;
  game.paused = false;
  startRound(); lock();
}
function startRound() {
  clearWorldObjects();
  for (const p of mapInfo.pads || []) makePad(p, true);
  game.state = 'count';
  applyLoadout(); refill(WD); resetPlayerState();
  for (const b of bots) reviveBot(b);
  warmShaders();
  if (ffaLike()) { for (const e of allEnts()) e.alive = false; for (const e of allEnts()) { const p = pickSpawn(e); e.alive = true; placeEnt(e, p, spawnYaw(p)); } }
  else {
    const t0 = allEnts().filter(e => e.team === 0), t1 = allEnts().filter(e => e.team === 1);
    t0.forEach((e, i) => placeEnt(e, (SP.A[i % SP.A.length] || new V3(0, 0, 27)).clone(), 0)); t1.forEach((e, i) => placeEnt(e, (SP.B[i % SP.B.length] || new V3(0, 0, -27)).clone(), Math.PI));
  }
  player.alive = true; player.hp = admMaxHp(); player.yaw = player.yaw;
  equip(0, true);
  game.t = 3; game.count = 4; game.clock = MODES[game.mode].rounds ? ROUND_TIME : MATCH_TIME;
  updateHP(); setHudMode(); updateScoreUI(); updateAmmoUI(true);
  const mapName = MAP_INFO[game.map].name;
  if (MODES[game.mode].rounds) message(`라운드 ${game.round}`, `${mapName}${game.score[0] === WIN - 1 && game.score[1] === WIN - 1 ? ' · 결승 라운드' : ''}`, 1.2);
  else message(MODES[game.mode].name, `${mapName} · ${game.mode === 'tdm' ? `${game.size}v${game.size} · 목표 ${game.target}킬` : game.mode === 'ffa' ? `봇 ${bots.length}명 · 목표 ${game.target}킬` : `봇 ${bots.length}명 · 무기 ${LADDER.length}단계`}`, 1.6);
}
function roundOver(win, reason) {
  if (game.state !== 'fight') return;
  game.state = 'roundEnd'; game.t = 2.6; stopSaw(); stopFlame(); stopSpin();
  if (win === true) game.score[0]++; else if (win === false) game.score[1]++;
  updateScoreUI();
  if (win === true) { message('라운드 승리', reason || '적을 모두 처치했습니다', 2.4); S.beep(880, .18); S.beep(1320, .25); }
  else if (win === false) message('라운드 패배', reason || '우리 팀이 전멸했습니다', 2.4);
  else message('무승부', '시간 종료', 2.4);
}
function finishMatch(win, reason) {
  if (game.state !== 'fight') return;
  game.matchOver = true; game.winner = win;
  if (shop) shop.onMatchEnd(win === true);
  game.state = 'roundEnd'; game.t = 3; stopSaw(); stopFlame(); stopSpin();
  message(win === true ? '승리!' : win === false ? '패배' : '무승부', reason || '', 2.8);
  if (win) { S.beep(880, .18); S.beep(1320, .25); }
}
function enterLoadout() {
  game.state = 'loadout'; game.t = LOADOUT_TIME;
  $('bTitle').textContent = `라운드 ${game.round + 1} 준비`;
  $('bScore').textContent = `${game.score[0]} : ${game.score[1]}`;
  $('bSlot').appendChild($('loadout')); renderLoadout();
  $('between').hidden = false; $('hud').hidden = true; $('board').hidden = true;
  unlock();
}
function readyUp(auto) {
  if (game.state !== 'loadout') return;
  if (!auto) audioInit();
  $('between').hidden = true; $('hud').hidden = false; $('menuLoadout').appendChild($('loadout'));
  game.round++; startRound();
  if (auto && !lockUnavailable) { pause(); $('pauseNote').textContent = '다음 라운드가 준비되었습니다. 클릭하면 시작합니다.'; }
  else lock();
}
function endMatch() {
  game.state = 'end'; stopLoops();
  let win = game.winner;
  if (game.mode === 'duel') win = game.score[0] > game.score[1];
  $('endT').textContent = win === true ? '승리!' : win === false ? '패배' : '무승부'; $('endT').className = win === true ? 'win' : win === false ? 'lose' : '';
  $('endS').textContent = game.mode === 'duel' ? `${game.score[0]} : ${game.score[1]}` : game.mode === 'tdm' ? `${game.teamKills[0]} : ${game.teamKills[1]}` : `${MODES[game.mode].name} · ${player.kills}킬 ${player.deaths}데스`;
  renderBoard($('endBoard'));
  $('end').hidden = false; $('hud').hidden = true; $('board').hidden = true; unlock();
}
function toLobby() { game.paused = false; S.musicStop(.4); closeMenuQuiet(); enterFree('lobby'); lock(); }
const PLAY_STATES = new Set(['count', 'fight', 'roundEnd']);
function pause() { if (!PLAY_STATES.has(game.state) || game.paused) return; game.paused = true; S.musicDuck(true); stopSaw(); stopFlame(); $('pause').hidden = false; input.L = input.R = false; input.keys = {}; }
function resume() { game.paused = false; S.musicDuck(false); $('pause').hidden = true; audioInit(); }
function updateGame(dt) {
  if (game.state === 'count') {
    game.t -= dt; const c = Math.ceil(game.t);
    if (c !== game.count && c > 0) { game.count = c; if (c <= 3) { message(String(c), '', .9); S.beep(660, .1); } }
    if (game.t <= 0) { game.state = 'fight'; message('FIGHT!', '', .8); S.beep(1320, .25, .4); }
  } else if (game.state === 'fight') {
    if (game.mode === 'story') { storyTick(dt); return; }
    game.clock -= dt;
    if (game.mode === 'duel') {
      if (game.clock <= 0) { const hp = t => allEnts().filter(e => e.team === t).reduce((s, e) => s + Math.max(0, e.alive ? e.hp : 0), 0); const a = hp(0), b = hp(1); roundOver(a > b ? true : a < b ? false : null, '시간 종료 · 남은 체력 비교'); }
    } else {
      if (!player.alive && player.respawnT > 0) { player.respawnT -= dt; if (player.respawnT <= 0) respawnPlayer(); }
      if (game.clock <= 0) {
        if (game.mode === 'tdm') finishMatch(game.teamKills[0] > game.teamKills[1] ? true : game.teamKills[0] < game.teamKills[1] ? false : null, '시간 종료');
        else { const L = leader(), key = e => game.mode === 'gungame' ? e.gg * 1000 + e.kills : e.kills, tie = allEnts().filter(e => key(e) === key(L)).length > 1; finishMatch(tie ? null : L === player, '시간 종료'); }
      }
    }
  } else if (game.state === 'roundEnd') {
    game.t -= dt;
    if (game.t <= 0) { if (game.matchOver || game.score[0] >= WIN || game.score[1] >= WIN) endMatch(); else enterLoadout(); }
  }
}
function respawnPlayer() {
  const p = pickSpawn(player);
  resetPlayerState(); placeEnt(player, p, ffaLike() ? spawnYaw(p) : 0); player.yaw = ffaLike() ? spawnYaw(p) : 0;
  applyLoadout(); refill(kit); equip(0, true); player.prot = 1.5; player.hitOrder = []; updateHP();
}

// ================= PLAYER UPDATE =================
const _cb = new V3();
function updatePlayer(dt) {
  const k = input.keys, w = cur();
  const canMove = player.alive && (game.state === 'fight' || game.state === 'roundEnd' || isFree()) && !game.menuOpen;
  // look: raw mouse delta straight into the view angles (no smoothing / inertia); slight slowdown on target
  const zoomK = camera.fov / BASE_FOV;
  const s = .0018 * sens * (wc.ads > .5 ? Math.max(zoomK, .2) : 1) * (aimOnEnemy ? .72 : 1);
  if (player.moveYaw == null || !(ADM.on && ADM.aim)) player.moveYaw = player.yaw;
  if (player.alive) { player.yaw -= input.mdx * s; player.moveYaw -= input.mdx * s; player.pitch = clamp(player.pitch - input.mdy * s, -1.55, 1.55); }
  if (player.alive) { wc.lookDX += input.mdx * s; wc.lookDY += input.mdy * s; }
  // cursor-aim fallback (no pointer lock available): holding the cursor at a screen edge keeps turning
  if (lockUnavailable && player.alive && inPlay() && input.cx != null) {
    const ex = input.cx < .05 ? -1 : input.cx > .95 ? 1 : 0, ey = input.cy < .06 ? -1 : input.cy > .94 ? 1 : 0;
    player.yaw -= ex * 2.4 * sens * dt; player.pitch = clamp(player.pitch - ey * 1.6 * sens * dt, -1.55, 1.55);
  }
  input.mdx = input.mdy = 0;
  if (ADM.on && ADM.aim) aimbotTick(); else if (ADM.aimFire) { ADM.aimFire = false; input.L = false; }
  const held = isFree() && !game.menuOpen && base.holding() && base.move(dt);
  let fx = 0, fz = 0;
  if (canMove && !held) { if (k.KeyW) fz -= 1; if (k.KeyS) fz += 1; if (k.KeyA) fx -= 1; if (k.KeyD) fx += 1; }
  const len = Math.hypot(fx, fz); if (len > 0) { fx /= len; fz /= len; }
  // with the aimbot locked on, WASD follows the heading your mouse steers, not the view glued to the target
  const myaw = ADM.on && ADM.aim && ADM.lockT ? player.moveYaw : player.yaw;
  const cy = Math.cos(myaw), sy = Math.sin(myaw);
  const wx = fx * cy + fz * sy, wz = -fx * sy + fz * cy;
  player.reflectT = Math.max(0, player.reflectT - dt); if (player.warpT > 0) player.warpT -= dt; if (player.alive) updateBurn(player, dt);
  player.airLock -= dt; player.slideCd -= dt; player.jumpBuf -= dt; player.buffT = Math.max(0, player.buffT - dt); player.gateT = Math.max(0, (player.gateT || 0) - dt); player.flashT = Math.max(0, player.flashT - dt); player.prot = Math.max(0, player.prot - dt);
  // sprint (Shift): faster, weapon raised, no attacks
  const wasSprint = player.sprinting;
  player.sprinting = canMove && !!(k.ShiftLeft || k.ShiftRight) && len > 0 && fz <= 0 && wc.state !== 'reload' && wc.swing < 0 && !wc.drawing && !wc.flameOn && !wc.sawOn && wc.spinK <= 0 && player.slideT <= 0 && player.dashT <= 0 && !(input.R && !w.noAds);
  if (player.sprinting && !wasSprint) { S.sprint(); wc.burstLeft = 0; }
  wc.sprintK = damp(wc.sprintK, player.sprinting ? 1 : 0, player.sprinting ? 9 : 12, dt); if (wc.sprintK < .002) wc.sprintK = 0;
  let speed = 8.2 * w.speed * SB('speed') * (ADM.on ? ADM.speed : 1) * (player.buffT > 0 ? player.buffK || 1.35 : 1) * (player.gateT > 0 ? 1.35 : 1) * (base.wet ? .62 : 1) * (player.sprinting ? 1.38 : 1) * rotSlow(player);
  if (wc.ads > .5) speed *= w.type === 'bolt' ? .55 : .72;
  if (w.type === 'bow' && wc.drawing) speed *= .75;
  // heavy weapons drag you down, more so while firing; a running chainsaw pulls you forward
  if (wc.sawOn) speed *= w.useSpeed || 1;
  if (wc.flameOn) speed *= w.fireSlow || .9;
  if (wc.spinK > 0) speed *= lerp(1, w.fireSlow || .8, wc.spinK);
  if (player.reflectT > 0) speed *= .85;
  if (wc.chg >= 0) speed *= lerp(.8, .5, wc.chg);
  const grounded = player.onGround && player.airLock <= 0;
  if (player.onGround) player.airJumped = false;
  player.coyote = grounded ? .1 : player.coyote - dt;
  const hs = Math.hypot(player.vel.x, player.vel.z);
  if (input.slidePress && canMove && grounded && hs > 4 && player.slideCd <= 0) {
    player.slideT = .75 / SLIDE_K; player.slideCd = .9; player.sprinting = false;
    const nx = len > 0 ? wx : player.vel.x / hs, nz = len > 0 ? wz : player.vel.z / hs, sp = Math.max(hs + 4, 13) * SLIDE_K;
    player.vel.x = nx * sp; player.vel.z = nz * sp; S.slide(300, 160, .6, .35);
  }
  input.slidePress = false;
  if (player.dashT > 0) {
    player.dashT -= dt;
    player.vel.x = player.dashDir.x * player.dashV; player.vel.z = player.dashDir.z * player.dashV; player.vel.y = player.dashDir.y ? player.dashDir.y * player.dashV : Math.max(player.vel.y, 0);
    if (Math.random() < .5) puff(player.pos.clone().add(new V3(0, .9, 0)), new V3(), .3, 1, .35, .35, 0xffffff);
    const dw = player.dashW;
    if (dw && dw.dashDmg) for (const b of targetsOfPlayer()) if (!player.dashHit.has(b) && b.pos.distanceTo(player.pos) < 1.7) { player.dashHit.add(b); damageBot(b, player.dashDmg || dw.dashDmg, false, dw, new V3(b.pos.x, b.pos.y + 1.2, b.pos.z), true); S.stab(); }
    if (player.dashT <= 0) { player.vel.x *= .36; player.vel.z *= .36; if (player.dashDir.y) player.vel.y *= .2; }
  } else if (grounded) {
    if (player.slideT > 0) {
      player.slideT -= dt; const f = Math.exp(-1.6 * SLIDE_K * dt); player.vel.x *= f; player.vel.z *= f;
      if (Math.hypot(player.vel.x, player.vel.z) < 5 * SLIDE_K) player.slideT = 0;
    } else { player.vel.x = wx * speed; player.vel.z = wz * speed; } // no ground inertia: instant start / stop
    if (player.lunge && player.lunge.t > 0) { player.lunge.t -= dt; player.vel.x += player.lunge.x; player.vel.z += player.lunge.z; }
  } else {
    // air: direct steering at normal speeds, keep extra momentum from rocket jumps / pads
    if (hs <= speed * 1.05) { const kk = 1 - Math.exp(-(len > 0 ? 12 : 4) * dt); player.vel.x += (wx * speed - player.vel.x) * kk; player.vel.z += (wz * speed - player.vel.z) * kk; }
    else { const ac = 18 * dt, cv = player.vel.x * wx + player.vel.z * wz, add = clamp(speed - cv, 0, ac * speed / 2); player.vel.x += wx * add; player.vel.z += wz * add; }
  }
  if (canMove && !held && player.jumpBuf > 0) {
    if (player.coyote > 0) { player.vel.y = 7.6 * (ADM.on ? ADM.jump : 1); player.jumpBuf = 0; player.coyote = 0; player.onGround = false; player.airLock = .05; player.slideT = 0; vmImpulse(IMP.jump); }
    else if (w.dj && !player.airJumped) {
      player.airJumped = true; player.jumpBuf = 0;
      const hv0 = Math.hypot(player.vel.x, player.vel.z), flying = hv0 > speed * 1.15 || player.vel.y > 9;
      if (flying) {
        // cancel: a double jump mid-launch keeps all momentum and adds a kick in the wished direction
        const boost = 1.18, dx = len > 0 ? wx : player.vel.x / Math.max(hv0, 1e-3), dz = len > 0 ? wz : player.vel.z / Math.max(hv0, 1e-3);
        const hv = Math.max(hv0 * boost, speed); player.vel.x = dx * hv; player.vel.z = dz * hv;
        player.vel.y = Math.max(player.vel.y, 0) + 6.5;
      } else {
        player.vel.y = 7.4 * (ADM.on ? ADM.jump : 1);
        if (len > 0) { const hv = Math.max(hv0, speed * .8); player.vel.x = wx * hv; player.vel.z = wz * hv; }
      }
      S.djump(); vmImpulse(IMP.jump, 1.5); puff(player.pos.clone().add(new V3(0, .1, 0)), new V3(), .3, 1.6, .4, .6, 0xffffff, true, TX.ring);
    }
  }
  if (ADM.on && ADM.fly && player.alive) {
    // admin flight: Space up, C / Ctrl down, no gravity, no fall damage
    const fs = speed * 1.4; player.vel.x = wx * fs; player.vel.z = wz * fs;
    player.vel.y = ((k.Space ? 1 : 0) - (k.KeyC || k.ControlLeft ? 1 : 0)) * 10; player.slideT = 0;
  } else player.vel.y -= 21 * dt;
  player.lastVy = player.vel.y;
  const was = player.onGround;
  if (!player.alive) { player.vel.x = player.vel.z = 0; }
  if (story.ride) ridePlayer(dt); else if (held) player.vel.set(0, 0, 0); else moveEntity(player, dt);
  if (!was && player.onGround && player.lastVy < -7) { player.landDip = clamp(-player.lastVy * .006, 0, .08); S.land(); vmImpulse(IMP.land, clamp(-player.lastVy / 12, .5, 1.6)); }
  if (!isFinite(player.pos.x + player.pos.y + player.pos.z) || player.pos.y < -20) { player.pos.copy(mapInfo.spawn ? mapInfo.spawn.p : pickSpawn(player)); player.vel.set(0, 0, 0); }
  if (!held) player.eye = damp(player.eye, !player.alive ? .4 : player.slideT > 0 ? 1.0 : 1.62, 12, dt);
  player.landDip = damp(player.landDip, 0, 8, dt);
  // footfalls drive both the step sounds and the head bob, so they stay in sync
  const hsC = player.onGround && player.slideT <= 0 && canMove ? Math.hypot(player.vel.x, player.vel.z) : 0;
  const ph0 = player.camP; player.camP += hsC * dt * (player.sprinting ? 1.08 : 1.31);
  if (hsC > 1 && Math.floor(ph0 / Math.PI) !== Math.floor(player.camP / Math.PI)) { player.stepAlt = !player.stepAlt; S.step(player.stepAlt, null, player.sprinting); }
  player.bobK = damp(player.bobK, camShake * clamp(hsC / 8, 0, 1.4) * (1 - .8 * ease(wc.ads)), 9, dt);
  // lobby / practice pads
  if (isFree() && mapInfo && player.alive && !game.menuOpen) for (const z of mapInfo.zones) {
    if (z.kind === 'shopkeeper') continue; // you talk to him yourself (G)
    const inside = Math.hypot(player.pos.x - z.p.x, player.pos.z - z.p.z) < z.r && Math.abs(player.pos.y - (z.y || 0)) < 1;
    if (inside && !z.in) { z.in = true; zoneTrigger(z); return; }
    z.in = inside;
  }
  if (!player.alive) player.deathT += dt;
  // camera: position shake only — rotation is exactly the player's aim
  shake = Math.max(0, shake - dt * 1.8);
  const sh = shake * shake * .12;
  const spec = !player.alive && game.mode === 'duel' && player.deathT > 1.6 ? bots.find(b => b.alive && b.team === player.team) : null;
  if (spec) {
    const back = new V3(Math.sin(spec.yaw), 0, Math.cos(spec.yaw));
    _cb.set(spec.pos.x, spec.pos.y + 2.3, spec.pos.z).addScaledVector(back, 3.2);
    camera.position.lerp(_cb, 1 - Math.exp(-8 * dt)); camera.lookAt(spec.pos.x, spec.pos.y + 1.5, spec.pos.z);
  } else {
    const ph = player.camP, bk = player.bobK, sp = player.sprinting ? 1.5 : 1;
    const bY = -Math.abs(Math.sin(ph)) * .042 * bk * sp + .021 * bk * sp, bX = Math.sin(ph) * .022 * bk * sp;
    camera.position.set(player.pos.x + rand(-1, 1) * sh + Math.cos(player.yaw) * bX, player.pos.y + player.eye - player.landDip + bY + rand(-1, 1) * sh, player.pos.z + rand(-1, 1) * sh - Math.sin(player.yaw) * bX);
    { const sdt = Math.min(dt, 1 / 30); wc.vck += (-260 * wc.ck - 20 * wc.vck) * sdt; wc.ck += wc.vck * sdt; wc.vcr += (-260 * wc.cr - 20 * wc.vcr) * sdt; wc.cr += wc.vcr * sdt; wc.ck = clamp(wc.ck, -.05, .12); wc.cr = clamp(wc.cr, -.05, .05); }
    camera.rotation.set(player.pitch + wc.ck + Math.sin(ph * 2) * .0035 * bk * sp, player.yaw + wc.cr * .5, (player.alive ? 0 : .5) + Math.sin(ph) * .0075 * bk * sp + player.landDip * .15 * camShake + wc.cr);
  }
  const af = ease(wc.ads);
  const tf = lerp(BASE_FOV + (player.slideT > 0 || player.dashT > 0 ? (player.dashDmg ? 14 : 6) : 0) - (wc.chg > 0 ? wc.chg * 7 : 0) + (player.buffT > 0 || player.gateT > 0 ? 4 : 0) + wc.sprintK * 5, scopedW(w) ? Math.min(w.adsFov, 40) : w.adsFov, af);
  if (Math.abs(camera.fov - tf) > .01) { camera.fov = tf; camera.updateProjectionMatrix(); }
  const vf = lerp(VM_FOV, w.type === 'bolt' ? 42 : scopedW(w) ? 46 : 54, af);
  if (Math.abs(vmCam.fov - vf) > .01) { vmCam.fov = vf; vmCam.updateProjectionMatrix(); }
}
// ---- the range against the clock: 30 seconds of targets, or the climbing course from pad to pad ----
let trial = null;
function trialZone(kind) {
  if (kind === 'trialGoal') { if (trial && trial.kind === 'run') trialEnd(true); return; }
  trial = { kind: kind === 'trialRun' ? 'run' : 'shoot', t: 0, n: 0 }; S.beep(900, .12, .2); hint(trial.kind === 'run' ? '출발!' : '30초 시작!');
}
function trialEnd(ok) {
  const T = trial; trial = null; $('trial').hidden = true; if (!ok) return;
  const key = 'bd_trial_' + T.kind, old = parseFloat(localStorage.getItem(key)), v = T.kind === 'run' ? T.t : T.n, best = !(old > 0) || (T.kind === 'run' ? v < old : v > old); if (best && v > 0) try { localStorage.setItem(key, v); } catch (e) { }
  const f = x => T.kind === 'run' ? x.toFixed(2) + '초' : x + '개'; message(f(v), best && v > 0 ? '신기록' : `최고 ${f(old || 0)}`, 3); S.sting && S.beep(1400, .2, .25);
}
function trialTick(dt) {
  if (!trial) return; if (!isFree() || !player.alive || player.pos.z > -46) { trialEnd(false); return; }
  trial.t += dt; const e = $('trial'), s = trial.kind === 'run' ? trial.t.toFixed(1) : `${Math.max(0, 30 - trial.t).toFixed(1)} · ${trial.n}개`; if (e.hidden) e.hidden = false; if (trial.s !== s) e.textContent = trial.s = s;
  if (trial.kind === 'shoot' && trial.t >= 30) trialEnd(true); else if (trial.t > 300) trialEnd(false);
}
function zoneTrigger(z) {
  if (z.kind === 'match') openMenu('match');
  else if (z.kind === 'loadout') openMenu('load');
  else if (z.kind === 'shop') openMenu('shop');
  else if (z.kind === 'shopkeeper') openNpc();
  else if (z.kind.startsWith('drill:')) { if (trial) trialEnd(false); base.startDrill(z.kind.slice(6)); }
  else if (z.kind.startsWith('trial')) { base.endDrill(); trialZone(z.kind); }
  else if (z.kind === 'online') { S.whoosh(null, .8); netJoin(); }
  else if (z.kind === 'practice') { S.whoosh(null, .8); enterFree('practice'); }
  else if (z.kind === 'lobby') { S.whoosh(null, .8); enterFree('lobby'); }
}

// ================= VIEWMODEL ANIMATION =================
const _lh = new V3(), _rh = new V3(), _tmp = new V3(), _tmp2 = new V3(), _q = new THREE.Quaternion();
function applyKeys(P, keys, p) { const o = kf(p, keys); P.x += o[0]; P.y += o[1]; P.z += o[2]; P.rx += o[3]; P.ry += o[4]; P.rz += o[5]; }
// Box magazine reload, the way it is really done: the gun comes back into the shoulder pocket and rolls so the well faces
// the support hand, a flick of the wrist lets the empty one drop while that hand is already on its way to the belt, the
// fresh one is brought up tilted, found against the well, driven home and slapped. On an empty chamber the hand then
// rakes the handle. The gun sags and wavers while only one hand holds it, and every blow goes through it.
function boxReload(m, P, p, ch, amp = 1, bolt = false) {
  const lr = m.lhRest, mb = m.magBottom, at = (o, x, y, z) => [o.x + x, o.y + y, o.z + z];
  const G = [[0, 0, 0, 0, 0, 0, 0], [.045, .002, -.008, .008, -.03, 0, .02], [.145, -.05, .05, .05, .24, .1, -.42], [.172, -.047, .064, .044, .3, .05, -.25], [.215, -.052, .044, .054, .19, .11, -.47], [.33, -.058, .034, .058, .15, .13, -.5], [.49, -.062, .046, .058, .22, .14, -.53], [.535, -.062, .038, .06, .19, .14, -.54], [.565, -.06, .072, .05, .32, .1, -.45], [.602, -.06, .048, .055, .22, .13, -.5], [.635, -.058, .069, .05, .31, .1, -.45], [.668, -.055, .046, .054, .2, .1, -.42]];
  const H = [[0, ...at(lr, 0, 0, 0)], [.045, ...at(lr, -.004, -.012, .01)], [.12, ...at(lr, -.07, -.13, .1)], [.25, ...at(mb, -.2, -.46, .2)], [.315, ...at(mb, -.19, -.49, .19)], [.41, ...at(mb, -.12, -.27, .1)], [.49, ...at(mb, -.016, -.09, .022)], [.535, ...at(mb, -.002, -.07, .003)], [.565, ...at(mb, 0, 0, 0)], [.602, ...at(mb, -.014, -.075, .012)], [.635, ...at(mb, 0, -.004, 0)], [.662, ...at(mb, -.02, -.035, .012)]];
  if (ch) { G.push([.735, -.045, .03, .062, .12, -.05, .13], [.772, -.05, .02, .098, .19, -.09, .19], [.8, -.043, .03, .04, .04, -.02, .09], [.84, -.034, .02, .044, .07, 0, .03]); H.push([.725, ...at(ch, -.02, .025, -.03)], [.742, ...at(ch, 0, 0, 0)], [.772, ...at(ch, -.004, 0, .085)], [.805, ...at(ch, -.055, .005, .1)], [.9, ...at(lr, -.03, -.035, .04)]); }
  else if (bolt) G.push([.74, -.03, .012, .035, .1, .05, -.1], [.93, -.028, .012, .034, .09, .04, -.06]);
  if (!ch) H.push([bolt ? .7 : .77, ...at(lr, -.03, -.05, .04)]);
  G.push([ch ? .925 : bolt ? .97 : .9, .003, -.014, -.01, -.05, 0, .02], [1, 0, 0, 0, 0, 0, 0]);
  const back = ch ? .94 : bolt ? .75 : .85; H.push([back, ...at(lr, 0, .003, 0)], [1, ...at(lr, 0, 0, 0)]);
  const up = kf(p, [[0, 0], [.045, 0], [.15, .85], [.3, .9], [.5, 1], [.68, .85], [ch ? .78 : .72, .45], [ch ? .925 : .9, 0], [1, 0]])[0]; P.x -= .05 * up; P.y += .085 * up; P.z -= .05 * up; P.ry += .16 * up; P.rx += .1 * up; if (m.bull) { P.z -= .2 * up; P.y += .05 * up; P.x += .02 * up; P.rz -= .3 * up; }
  const g = kf(p, G), h = kf(p, H); P.x += g[0] * amp; P.y += g[1] * amp; P.z += g[2] * amp; P.rx += g[3] * amp; P.ry += g[4] * amp; P.rz += g[5] * amp; _lh.set(h[0], h[1], h[2]);
  const one = es(p, .05, .13) * (1 - es(p, back - .06, back)); P.rx += (Math.sin(now * 5.3) * .007 + Math.sin(now * 8.9) * .004 - .025) * one; P.ry += Math.sin(now * 4.1 + 1) * .007 * one; P.y += Math.sin(now * 5.3 + .6) * .0016 * one;
  const M = m.P.mag; if (M) { const held = p > .3 && p < .565; M.visible = p < .172 || p > .3; if (held) { M.position.set(m.P.magRest.x + _lh.x - mb.x, m.P.magRest.y + _lh.y - mb.y, m.P.magRest.z + _lh.z - mb.z); const k = kf(p, [[.3, .75, .4], [.41, .42, .24], [.49, .14, .05], [.535, .04, 0], [.565, 0, 0]]); M.rotation.set(k[0], 0, k[1]); } else { M.position.copy(m.P.magRest); M.rotation.set(0, 0, 0); } }
  if (ch && m.P.ch) m.P.ch.position.z = m.P.chRest + .085 * Math.max(0, Math.min(ease(seg(p, .742, .772)), 1 - seg(p, .79, .802)));
}
// the empty magazine leaves the gun for good: a copy tumbles away under gravity
const dropped = [];
function dropMag(src, v = new V3(-.55, -.35, .1)) {
  if (!src || !vmRoot.visible) return; src.updateWorldMatrix(true, true); const g = src.clone(true); src.matrixWorld.decompose(g.position, g.quaternion, g.scale); g.visible = true; g.traverse(o => { o.frustumCulled = false; }); vmScene.add(g);
  dropped.push({ g, v: v.clone().add(new V3(rand(-.1, .1), rand(-.1, .1), rand(-.1, .1))), a: new V3(rand(3, 7), rand(-2, 2), rand(4, 9)), t: 0 }); if (dropped.length > 6) vmScene.remove(dropped.shift().g);
}
function updateDropped(dt) { for (let i = dropped.length - 1; i >= 0; i--) { const d = dropped[i]; d.t += dt; d.v.y -= 6.5 * dt; d.g.position.addScaledVector(d.v, dt); d.g.rotation.x += d.a.x * dt; d.g.rotation.z += d.a.z * dt; if (d.t > .8 || story.cut) { vmScene.remove(d.g); dropped.splice(i, 1); } } }
const THROW_KEYS = [[0, 0, 0, 0, 0, 0, 0], [.25, .05, .1, .14, .7, 0, -.2], [.42, -.04, .03, -.2, -.6, 0, .15], [.6, 0, -.22, -.05, -.9, 0, 0], [.8, 0, -.3, 0, -.5, 0, 0], [1, 0, 0, 0, 0, 0, 0]];
const MED_KEYS = [[0, 0, 0, 0, 0, 0, 0], [.25, -.14, .08, .12, .3, .5, .3], [.75, -.14, .08, .12, .3, .5, .3], [1, 0, 0, 0, 0, 0, 0]];
const HORN_KEYS = [[0, 0, 0, 0, 0, 0, 0], [.3, -.16, .13, .24, .6, .35, 0], [.85, -.16, .13, .24, .6, .35, 0], [1, 0, 0, 0, 0, 0, 0]];
const ICE_KEYS = [[0, 0, 0, 0, 0, 0, 0], [.18, -.08, .05, -.12, .12, .05, 0], [.3, -.08, .06, -.15, .16, .05, 0], [.7, -.08, .05, -.12, .12, .05, 0], [1, 0, 0, 0, 0, 0, 0]];
const DET_KEYS = [[0, 0, 0, 0, 0, 0, 0], [.3, 0, -.02, -.03, -.2, 0, 0], [1, 0, 0, 0, 0, 0, 0]];
const GB_SWING = [[0, 0, 0, 0, 0, 0, 0], [.2, .08, .1, .06, .45, -.3, -.5], [.42, -.34, -.14, -.12, -.7, .95, .8], [.6, -.33, -.16, -.1, -.75, 1.0, .85], [1, 0, 0, 0, 0, 0, 0]];
function placeStrings(m, nock) {
  m.root.updateMatrixWorld(true);
  const t1 = m.root.worldToLocal(m.P.tips[0].getWorldPosition(new V3())), t2 = m.root.worldToLocal(m.P.tips[1].getWorldPosition(new V3()));
  placeSeg(m.P.s1, t1, nock); placeSeg(m.P.s2, nock, t2);
}
const RL_HITS = new Map();
function animate(w, P) {
  const m = w.m;
  _lh.copy(m.lhRest); P.lhHide = !!m.oneHand;
  m.rh.position.copy(m.rhRest);
  KC = wc.state === 'reload' ? RL_HITS.get(w.id) || (RL_HITS.set(w.id, w.id === 'sn' ? [.565, .635] : w.type === 'pump' ? [.62] : (w.events || []).filter(e => !/Out|Open|Back/.test(e[1])).map(e => e[0])), RL_HITS.get(w.id)) : null;
  const since = now - wc.lastShot, reloading = wc.state === 'reload', p = wc.reloadP, sw = wc.swing;
  switch (w.id) {
    case 'ar': case 'br': case 'gb': case 'uzi': case 'mg': case 'ft': case 'warp':
      if (m.P.ch) m.P.ch.position.z = m.P.chRest;
      m.bull = w.id === 'br'; if (reloading) boxReload(m, P, p, w.id !== 'gb' && w.id !== 'ft' && !wc.tac ? m.ch || m.magBottom : null, w.id === 'uzi' ? .9 : 1);
      else { m.P.mag.position.copy(m.P.magRest); m.P.mag.rotation.set(0, 0, 0); m.P.mag.visible = true; }
      if ((w.id === 'ar' || w.id === 'uzi') && m.P.ch && !reloading) m.P.ch.position.z = m.P.chRest + (since < .05 ? .03 * (1 - since / .05) : 0);
      if (w.id === 'mg') { m.P.barrels.rotation.z = wc.spinAng; if (wc.spinK > 0) { P.x += rand(-1, 1) * .002 * wc.spinK; P.y += rand(-1, 1) * .002 * wc.spinK; } if (m.P.belt) m.P.belt.visible = !reloading || p > .6; }
      if (w.id === 'ft') { m.P.pilot.visible = !reloading; const fl = .8 + Math.random() * .4; m.P.pilot.scale.set(.03 * fl, .045 * fl, 1); if (wc.flameOn) { P.x += rand(-1, 1) * .0025; P.y += rand(-1, 1) * .0025; P.z += .01; } }
      break;
    case 'dual': {
      const R = m.P.R, Lp = m.P.L, last = (w._shots || 0) & 1;
      for (const [g, side] of [[R, 0], [Lp, 1]]) { const k = since < .07 && last === side ? .032 * (1 - since / .07) : 0; g.sl.position.z = g.slRest + (w.ammo === 0 && !reloading ? .03 : k); g.g.position.z = last === side && since < .08 ? .02 * (1 - since / .08) : 0; }
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.08, 0, -.03, 0, -.15, 0, 0], [.17, 0, .1, .03, .85, 0, 0], [.3, 0, -.12, .06, .3, 0, 0], [.46, 0, -.1, .06, .25, 0, 0], [.55, 0, -.2, .02, -.1, 0, 0], [.62, 0, -.06, .03, .3, 0, 0], [.76, 0, .02, .05, .4, 0, 0], [.84, 0, .06, -.02, -.2, 0, 0], [1, 0, 0, 0, 0, 0, 0]], p);
        const mo = kf(p, [[0, 0, 0], [.18, 0, 0], [.3, -.3, 0], [.45, -.3, 0], [.55, 0, 0], [1, 0, 0]]);
        for (const g of [R, Lp]) { g.mag.position.set(g.magRest.x, g.magRest.y + mo[0], g.magRest.z); g.mag.visible = !(p > .18 && p < .4); g.sl.position.z = g.slRest + (p < .84 ? .03 : 0); }
        R.g.rotation.z = -.08 - .5 * Math.sin(Math.PI * clamp(p, 0, 1)); Lp.g.rotation.z = .08 + .5 * Math.sin(Math.PI * clamp(p, 0, 1));
      } else { for (const g of [R, Lp]) { g.mag.position.copy(g.magRest); g.mag.visible = true; } R.g.rotation.z = -.08; Lp.g.rotation.z = .08; }
      break;
    }
    case 'pistol': {
      let back = since < .07 ? .035 * (1 - since / .07) : 0; if (w.ammo === 0 && !reloading) back = .035;
      if (reloading) {
        // up into the eye line, the magazine drops free, a new one from the belt, then the slide is racked over the top
        const lr = m.lhRest, mb = m.magBottom, ch = m.ch, tac = wc.tac, at = (o, x, y, z) => [o.x + x, o.y + y, o.z + z];
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.045, 0, -.006, .004, -.03, 0, .02], [.115, -.06, .062, .06, .3, .16, -.3], [.135, -.056, .074, .054, .37, .1, -.16], [.18, -.062, .058, .064, .24, .18, -.36], [.32, -.066, .052, .066, .2, .2, -.4], [.47, -.07, .06, .068, .26, .2, -.42], [.52, -.07, .054, .07, .23, .2, -.43], [.55, -.066, .088, .058, .4, .14, -.34], [.59, -.068, .062, .066, .25, .18, -.4], [.64, -.064, .078, .06, .34, .14, -.34],
          ...(tac ? [] : [[.735, -.045, .05, .07, .1, .22, .22], [.8, -.05, .042, .112, .17, .28, .32], [.84, -.04, .054, .04, -.02, .12, .14]]), [.93, .002, -.012, -.008, -.05, 0, .02], [1, 0, 0, 0, 0, 0, 0]], p);
        const up = kf(p, [[0, 0], [.045, 0], [.13, .85], [.3, .9], [.5, 1], [.66, .9], [.8, .5], [.93, 0], [1, 0]])[0]; P.x -= .03 * up; P.y += .075 * up; P.z -= .05 * up;
        const lv = kf(p, [[0, ...at(lr, 0, 0, 0)], [.05, ...at(lr, -.01, -.02, .006)], [.11, ...at(lr, -.08, -.12, .05)], [.23, ...at(mb, -.17, -.4, .15)], [.3, ...at(mb, -.16, -.42, .14)], [.4, ...at(mb, -.09, -.22, .07)], [.47, ...at(mb, -.014, -.085, .016)], [.52, ...at(mb, -.002, -.066, .002)], [.55, ...at(mb, 0, 0, 0)], [.59, ...at(mb, -.014, -.07, .01)], [.64, ...at(mb, 0, -.004, 0)], [.665, ...at(mb, -.02, -.03, .01)],
          ...(tac ? [[.8, ...at(lr, -.02, -.03, .01)]] : [[.72, ...at(ch, -.02, .03, -.01)], [.745, ...at(ch, 0, .004, 0)], [.8, ...at(ch, 0, .004, .045)], [.84, ...at(ch, -.06, -.005, .075)], [.92, ...at(lr, -.03, -.01, .03)]]), [.955, ...at(lr, 0, 0, 0)], [1, ...at(lr, 0, 0, 0)]]); _lh.set(lv[0], lv[1], lv[2]);
        const M = m.P.mag; M.visible = p < .135 || p > .28; if (p > .28 && p < .55) { M.position.set(m.P.magRest.x + _lh.x - mb.x, m.P.magRest.y + _lh.y - mb.y, m.P.magRest.z + _lh.z - mb.z); const k = kf(p, [[.28, .7], [.4, .34], [.47, .1], [.55, 0]]); M.rotation.x = k[0]; } else { M.position.copy(m.P.magRest); M.rotation.x = 0; }
        const one = es(p, .05, .12) * (1 - es(p, .88, .95)); P.rx += (Math.sin(now * 5.6) * .008 + Math.sin(now * 9.4) * .004) * one; P.ry += Math.sin(now * 4.3) * .008 * one;
        back = tac ? 0 : p < .75 ? .03 : p < .84 ? lerp(.03, .042, seg(p, .75, .8)) : .042 * (1 - seg(p, .84, .855));
      } else { m.P.mag.position.copy(m.P.magRest); m.P.mag.rotation.x = 0; m.P.mag.visible = true; }
      m.P.slide.position.z = m.P.slideRest + back;
      break;
    }
    case 'revolver': {
      const cyl = m.P.cyl;
      cyl.rotation.z = ((w._shots || 0) % 6) * TAU / 6;
      m.P.ham.rotation.x = since < .06 ? 0 : .6 * Math.min(1, (since - .06) / Math.max(.05, w.rate - .1));
      cyl.position.copy(m.P.cylRest);
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.06, .01, -.02, 0, -.1, 0, -.12], [.12, -.05, .05, .03, .4, .22, .7], [.22, -.03, .08, .03, .6, .2, .5], [.28, -.02, .15, .02, 1.05, .15, .35], [.38, -.05, .02, .04, .3, .22, .66], [.54, -.05, .02, .04, .3, .22, .66], [.6, -.05, -.02, .03, .12, .2, .6], [.68, -.05, .03, .04, .32, .22, .66], [.77, -.06, .04, .04, .35, .24, .8], [.83, .0, .03, -.01, .1, -.04, -.35], [.92, 0, -.01, -.01, -.06, 0, .05], [1, 0, 0, 0, 0, 0, 0]], p);
        const out = es(p, .08, .16) * (1 - es(p, .8, .86));
        cyl.position.x = m.P.cylRest.x - .05 * out; cyl.rotation.z += p * 4 + 14 * es(p, .8, 1);
        const lv = kf(p, [[0, m.lhRest.x, m.lhRest.y, m.lhRest.z], [.1, -.06, .0, .0], [.4, -.06, -.02, .0], [.48, -.08, -.3, .05], [.6, -.07, .0, .0], [.82, -.06, .0, .0], [.95, m.lhRest.x, m.lhRest.y, m.lhRest.z]]); _lh.set(lv[0], lv[1], lv[2]);
      }
      break;
    }
    case 'shorty': case 'flare': {
      const brl = m.P.brl; brl.rotation.x = 0; m.P.shells.visible = false;
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.07, 0, -.03, 0, -.14, 0, .06], [.15, -.04, .03, .03, .2, .12, -.4], [.26, -.03, .12, .06, .85, .1, -.25], [.36, -.045, .03, .04, .36, .14, -.45], [.5, -.045, .03, .04, .36, .14, -.45], [.53, -.045, .015, .035, .28, .13, -.42], [.58, -.045, .03, .04, .36, .14, -.45], [.62, -.045, .015, .035, .28, .13, -.42], [.72, -.05, -.02, .05, .1, .16, -.55], [.82, -.01, .1, -.01, .62, -.02, .06], [.91, 0, -.02, -.01, -.1, 0, .03], [1, 0, 0, 0, 0, 0, 0]], p);
        brl.rotation.x = -.75 * es(p, .1, .2) * (1 - es(p, .78, .84));
        const lv = kf(p, [[0, m.lhRest.x, m.lhRest.y, m.lhRest.z], [.12, 0, -.02, -.1], [.3, -.03, -.3, .05], [.4, -.02, -.28, .05], [.55, 0, .02, -.02], [.66, 0, .03, -.02], [.74, 0, -.02, -.12], [1, m.lhRest.x, m.lhRest.y, m.lhRest.z]]); _lh.set(lv[0], lv[1], lv[2]);
        if (p > .34 && p < .64) { m.P.shells.visible = true; m.P.shells.position.set(_lh.x, _lh.y + .04, _lh.z - .02); m.P.shells.rotation.x = -.6; }
      }
      break;
    }
    case 'xb': {
      let nz = w.ammo > 0 ? m.P.nockDrawn : m.P.nockRest, boltVis = w.ammo > 0;
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.15, -.02, -.05, .04, .45, .1, -.3], [.75, -.02, -.05, .04, .45, .1, -.3], [.86, 0, .012, 0, -.06, 0, .05], [1, 0, 0, 0, 0, 0, 0]], p);
        nz = lerp(m.P.nockRest, m.P.nockDrawn, es(p, .22, .5)); boltVis = p > .62;
        const reach = es(p, .1, .2) * (1 - es(p, .5, .6));
        _tmp.set(0, .045, nz + .02); m.rh.position.copy(m.rhRest).lerp(_tmp, reach);
        const lv = kf(p, [[0, m.lhRest.x, m.lhRest.y, m.lhRest.z], [.5, m.lhRest.x, m.lhRest.y, m.lhRest.z], [.56, -.04, -.12, .05], [.62, 0, .07, -.05], [.7, 0, .06, -.04], [.82, m.lhRest.x, m.lhRest.y, m.lhRest.z]]); _lh.set(lv[0], lv[1], lv[2]);
      }
      if (wc.stringVib < .4) nz += Math.sin(wc.stringVib * 80) * .012 * Math.exp(-wc.stringVib * 10);
      placeStrings(m, new V3(0, .045, nz));
      m.P.bolt.visible = boltVis; m.P.bolt.position.z = nz;
      break;
    }
    case 'sg': {
      const pump = m.P.pump; let po = 0;
      if (wc.pumpP < 1) { const q = wc.pumpP; po = q < .45 ? es(q, .05, .4) : 1 - es(q, .5, .9); P.rx += -.04 * Math.sin(q * Math.PI); P.z += .015 * Math.sin(q * Math.PI); }
      m.P.shell.visible = false;
      if (reloading) {
        const ph = wc.shellPhase, t = wc.shellT;
        const e = ph === 'start' ? ease(clamp(t / .28, 0, 1)) : ph === 'end' ? 1 - ease(clamp(t / (wc.needPump ? .6 : .3), 0, 1)) : 1;
        P.rz += -.62 * e; P.rx += .2 * e; P.ry += .12 * e; P.x += -.05 * e; P.y += .055 * e; P.z -= .05 * e;
        if (ph === 'shell') {
          const q = t / w.shellT, port = m.port;
          const lv = kf(q, [[0, -.02, -.28, .04], [.4, port.x, port.y - .06, port.z + .02], [.55, port.x, port.y - .02, port.z], [.65, port.x, port.y - .005, port.z - .05], [.78, port.x - .01, port.y - .07, port.z], [1, -.02, -.28, .04]]);
          _lh.set(lv[0], lv[1], lv[2]);
          if (q < .62) { m.P.shell.visible = true; m.P.shell.position.set(_lh.x, _lh.y + .04, _lh.z - .01); }
          const push = kf(q, [[0, 0], [.42, 0], [.52, -.25], [.62, 1], [.76, -.2], [1, 0]])[0], vary = Math.sin(w.ammo * 2.4); P.y += .013 * push; P.rx += .055 * push + .012 * vary; P.rz += .05 * push + .02 * vary; P.z -= .006 * push; P.y += Math.sin(now * 5) * .0015;
        } else if (ph === 'start') _lh.lerp(new V3(-.02, -.28, .04), ease(clamp(t / .28, 0, 1)));
        else { const q = clamp(t / (wc.needPump ? .6 : .3), 0, 1); _lh.set(-.02, -.28, .04).lerp(m.lhRest, es(q, 0, .5)); if (wc.needPump) po = q < .7 ? (q < .5 ? 0 : es(q, .5, .6)) - es(q, .62, .7) : 0; }
      }
      pump.position.z = m.P.pumpRest + .11 * po;
      if (!reloading || wc.shellPhase === 'end') _lh.z += .11 * po;
      break;
    }
    case 'sn': {
      const bolt = m.P.bolt; let q = wc.boltP < 1 ? wc.boltP : -1;
      if (reloading) {
        boxReload(m, P, p < .58 ? p / .58 * .668 : lerp(.668, 1, (p - .58) / .42), null, .9, true);
        if (p > .58) q = seg(p, .58, 1);
      } else { m.P.mag.position.copy(m.P.magRest); m.P.mag.visible = true; m.P.mag.rotation.set(0, 0, 0); }
      if (q >= 0) {
        bolt.rotation.z = kf(q, [[0, 0], [.15, 1.2], [.8, 1.2], [.95, 0]])[0];
        bolt.position.z = m.P.boltRest.z + kf(q, [[0, 0], [.18, 0], [.42, .1], [.52, .1], [.75, 0], [1, 0]])[0];
        const reach = es(q, 0, .12) * (1 - es(q, .88, 1));
        bolt.updateMatrix(); _tmp.copy(m.P.knob).applyMatrix4(bolt.matrix);
        m.rh.position.copy(m.rhRest).lerp(_tmp, reach);
        P.rz += .1 * reach; P.rx += .04 * reach; P.x -= .01 * reach;
      } else { bolt.rotation.z = 0; bolt.position.copy(m.P.boltRest); }
      break;
    }
    case 'bw': case 'sling': {
      const isBow = w.id === 'bw', nk = wc.nockP;
      if (!isBow) wc.slingD = lerp(wc.slingD || 0, nk >= 1 && w.ammo > 0 && wc.state !== 'reload' ? .75 : 0, .25);
      const d = isBow ? ease(wc.draw) : wc.slingD;
      if (!isBow && reloading) { applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.2, -.02, -.08, .03, .5, 0, .2], [.8, -.02, -.08, .03, .5, 0, .2], [1, 0, 0, 0, 0, 0, 0]], p); wc.nockP = Math.min(wc.nockP, p); }
      if (isBow) for (const L of m.P.limbs) L.g.rotation.x = L.s * d * .22;
      let nockZ = m.P.nockRest + (isBow ? .3 : .28) * d;
      if (wc.stringVib < .5) nockZ += Math.sin(wc.stringVib * 70) * .025 * Math.exp(-wc.stringVib * 9);
      const ny = isBow ? 0 : .09, nock = new V3(0, ny, nockZ);
      placeStrings(m, nock);
      const loaded = nk >= .55;
      if (isBow) m.P.arrow.visible = loaded; else { m.P.pouch.position.set(0, ny, nockZ); m.P.pebble.visible = loaded; }
      if (nk < 1) {
        const hand = kf(nk, [[0, .02, ny - .02, nockZ + .05], [.3, .12, -.3, .4], [.55, .02, ny - .08, .45], [.8, .0, ny - .01, m.P.nockRest + .12], [1, 0, ny - .01, m.P.nockRest + .02]]);
        m.rh.position.set(hand[0], hand[1], hand[2]);
        if (isBow) m.P.arrow.position.set(hand[0], hand[1] + .01, Math.max(hand[2] - .02, nockZ));
        P.rz += .1 * Math.sin(nk * Math.PI);
      } else { m.rh.position.set(0, ny - .01, nockZ + .02); if (isBow) m.P.arrow.position.set(0, 0, nockZ); }
      P.rz += -.12 * d; P.z += .04 * d; P.x += -.02 * d;
      break;
    }
    case 'rp': {
      const rk = m.P.rocket;
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.18, -.04, .0, .03, .22, -.15, .3], [.75, -.04, .0, .03, .24, -.15, .32], [.8, -.04, -.02, .04, .2, -.15, .3], [1, 0, 0, 0, 0, 0, 0]], p);
        const rp = kf(p, [[0, 0, -.5, -.7], [.2, 0, -.5, -.7], [.45, 0, -.08, -1.0], [.55, 0, 0, -.92], [.72, 0, 0, -.62], [1, 0, 0, -.62]]); rk.position.set(rp[0], rp[1], rp[2]);
        const lv = kf(p, [[0, m.lhRest.x, m.lhRest.y, m.lhRest.z], [.15, -.05, -.45, -.4], [.22, 0, -.55, -.62], [.45, 0, -.13, -.92], [.55, 0, -.05, -.84], [.72, 0, -.05, -.54], [.85, m.lhRest.x, m.lhRest.y, m.lhRest.z]]); _lh.set(lv[0], lv[1], lv[2]);
      } else rk.position.copy(m.P.rocketRest);
      break;
    }
    case 'daggers':
      if (reloading) applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.3, 0, -.3, .05, -.6, 0, 0], [.6, 0, -.3, .05, -.6, 0, 0], [1, 0, 0, 0, 0, 0, 0]], p);
      m.P.item.visible = (w.ammo > 0 && !(sw >= 0 && sw > .32 && sw < .8)) || (reloading && p > .55);
      m.P.spare.visible = w.ammo > 1 || (reloading && p > .55);
      if (sw >= 0 && wc.act === 'throw') applyKeys(P, THROW_KEYS, sw);
      break;
    case 'fists': {
      const hands = [[m.rh, m.rhRest, 1], [m.lh, m.lhRest, -1]];
      for (const [h, rest, s] of hands) h.position.copy(rest).add(new V3(0, Math.sin(now * 3 + s) * .006, 0));
      if (sw >= 0) {
        const active = wc.combo ? hands[0] : hands[1];
        const pk = sw < .3 ? ease(sw / .3) : 1 - ease((sw - .3) / .6);
        active[0].position.add(new V3(-.08 * active[2], .05, -.3).multiplyScalar(pk));
        P.ry += .12 * active[2] * pk; P.rz += -.05 * active[2] * pk;
      }
      _lh.copy(m.lh.position);
      break;
    }
    case 'saw':
      if (reloading) {
        // refuel: tip the saw, unscrew the cap, pour, cap it
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.15, -.05, .06, .02, .3, .3, .7], [.85, -.05, .06, .02, .32, .3, .72], [1, 0, 0, 0, 0, 0, 0]], p);
        _lh.set(-.06 + Math.sin(p * 40) * .006 * (p > .2 && p < .35 ? 1 : 0), .1, .06);
        if (p > .35 && p < .8) P.y += Math.sin(p * 60) * .002;
      }
      if (m.P.chain) m.P.chain.position.z = wc.sawOn ? -((now * 2.4) % .033) : 0;
      if (wc.sawOn) { P.x += rand(-1, 1) * .004; P.y += rand(-1, 1) * .004; P.z += -.05; P.rx += .05; }
      else P.x += Math.sin(now * 40) * .0008;
      break;
    case 'medkit': case 'horn': case 'grenade': case 'flash': case 'smoke': case 'molotov': case 'mine': case 'pad': case 'c4': case 'iceray': {
      const inAct = sw >= 0 && wc.act === 'util';
      if (inAct) applyKeys(P, w.util === 'medkit' ? MED_KEYS : w.util === 'horn' ? HORN_KEYS : w.util === 'iceray' ? ICE_KEYS : THROW_KEYS, sw);
      if (m.P.crystal) { m.P.crystal.rotation.y = now * 2; m.P.crystal.position.y = .06 + Math.sin(now * 3) * .004; }
      if (sw >= 0 && wc.act === 'det') applyKeys(P, DET_KEYS, sw);
      const releasing = inAct && sw > wc.hitAt && !['medkit', 'horn', 'iceray'].includes(w.util);
      let show = w.ammo > 0 && !releasing;
      if (inAct && (w.util === 'medkit' || w.util === 'horn' || w.util === 'iceray')) show = true;
      if (w.util === 'c4') { show = show && !wc.c4; m.P.det.visible = !!wc.c4 || releasing; }
      if (inAct && sw > .8 && w.ammo > 0 && !wc.c4) show = true;
      m.P.item.visible = show;
      if (m.P.flame) m.P.flame.material.rotation = Math.sin(now * 20) * .2;
      if (w.util === 'medkit' && inAct && sw > .5 && sw < .7) P.y += Math.sin(sw * 90) * .004;
      break;
    }
  }
  if (w.type === 'melee' && sw >= 0 && w.swingKeys) applyKeys(P, w.swingKeys, sw);
  if (w.reflect) {
    wc.guardK = damp(wc.guardK || 0, player.reflectT > 0 ? 1 : 0, 14, 1 / 60); const g = wc.guardK;
    // guard stance: blade upright across the body
    P.x += -.16 * g; P.y += .06 * g; P.z += -.04 * g; P.rx += .25 * g; P.ry += .2 * g; P.rz += 1.25 * g;
    // activation flourish: whip the blade round in front, then snap into guard
    const ft = now - wc.guardT0;
    if (ft < .42) applyKeys(P, [[0, .1, -.05, .05, -.6, .5, -1.1], [.3, -.05, .08, -.08, .4, -.6, .9], [.6, -.02, .02, -.02, .15, -.15, .2], [1, 0, 0, 0, 0, 0, 0]], ft / .42);
    if (player.reflectT > 0) { const br = Math.sin(now * 9) * .004; P.x += br; P.y += Math.sin(now * 13) * .003; P.rz += Math.sin(now * 7) * .03; }
    // each deflected bullet: a sharp parry flick
    const pt = now - wc.parryT;
    if (pt < .22) { const k = Math.sin(Math.PI * pt / .22); P.x += .05 * k; P.ry += -.35 * k; P.rz += -.3 * k; P.z += -.03 * k; }
  }
  if (w.id === 'spear') {
    if (sw >= 0 && wc.act === 'melee') { // three quick thrusts, each from a slightly different line
      const n = Math.min(2, Math.floor(sw * 3)), f = sw * 3 - n, side = [0, .055, -.05][n], out = f < .24 ? -.16 * ease(f / .24) : f < .42 ? lerp(-.16, 1, ease((f - .24) / .18)) : 1 - ease((f - .42) / .58);
      const on = clamp(sw * 7, 0, 1) * clamp((1 - sw) * 5, 0, 1); wc.stab = Math.max(0, out);
      P.z += -.6 * out; P.x += -.1 * on + side * out; P.y += .05 * on + (n - 1) * -.03 * out; P.rx += -.12 * on; P.ry += -.14 * on - side; P.rz += .25 * on + [.1, -.55, .5][n] * out;
    }
    const c = wc.chgV = damp(wc.chgV || 0, wc.chg >= 0 ? .35 + .65 * ease(wc.chg) : 0, wc.chg >= 0 ? 11 : 16, 1 / 60), k = Math.max(0, wc.chg); // braced: drawn back past the hip, point level with the eye line, trembling when it is full
    P.x += -.05 * c; P.y += .09 * c; P.z += .2 * c; P.rx += -.2 * c; P.ry += -.14 * c; P.rz += -.2 * c; if (k > .5) { P.x += rand(-1, 1) * .0022 * k; P.y += rand(-1, 1) * .0022 * k; }
    const d = wc.lungeV = damp(wc.lungeV || 0, player.dashT > 0 && player.dashW === w ? 1 : 0, player.dashT > 0 ? 26 : 9, 1 / 60); P.z -= .3 * d; P.x -= .1 * d; P.y += .07 * d; P.rx -= .2 * d; P.ry -= .16 * d; P.rz += 1.2 * d;
    if (m.P.glow) m.P.glow.emissiveIntensity = 1.1 + Math.sin(now * 3) * .25 + c * 5 + d * 5;
    if (m.P.aura) { const q = Math.max(k, d, (wc.stab || 0) * .8); wc.stab = 0; m.P.aura.visible = q > .02; m.P.aura.material.opacity = q * .5; m.P.aura.scale.set(1 + q * .5, 1 + q * .5, 1 + d * .8); m.P.aura.rotation.z = now * 9; }
  } else if (w.dash && player.dashT > 0 && player.dashW === w) { P.rx += -.4; P.ry += .7; P.z -= .1; }
  if (w.id === 'gb') {
    const te = wc.trans;
    m.P.piv.rotation.y = Math.PI * (1 - te) * .96;
    P.x += .07 * te; P.y += -.07 * te; P.z += -.06 * te; P.rx += .95 * te; P.ry += -.25 * te; P.rz += -.35 * te;
    P.rz += Math.sin(te * Math.PI) * .5;
    if (te > .5) P.lhHide = true;
    if (player.dashT > 0 && player.dashW === w) { P.rx += -.9; P.z -= .12; }
    const tr = m.P.trail;
    if (sw >= 0 && wc.act === 'sword') {
      applyKeys(P, GB_SWING, sw);
      if (!tr.parent) vmScene.add(tr);
      tr.visible = sw > .24 && sw < .58; tr.material.opacity = Math.max(0, 1 - Math.abs(sw - .36) / .2) * .75;
      tr.position.set(.05, -.1, -.55); tr.rotation.set(-.4, 0, -.9 + sw * 2);
    } else if (tr.parent) tr.visible = false;
  }
  if (w.id === 'warp') { m.P.coils.rotation.z = now * 4; const k = 1 + Math.sin(now * 8) * .15 + (since < .12 ? (1 - since / .12) * 1.2 : 0); m.P.orb.scale.setScalar(k); }
  if (w.id !== 'fists') m.lh.position.copy(_lh);
}
const pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, lhHide: false };
const _up = new V3(0, 1, 0), _sd = new V3(), _iq = new THREE.Quaternion();
function placeArm(mesh, elbow, hand) { const d = _tmp.subVectors(hand, elbow), L = d.length(); mesh.position.copy(elbow); mesh.quaternion.setFromUnitVectors(_up, d.multiplyScalar(1 / Math.max(L, 1e-4))); mesh.scale.set(1, L, 1); }
function updateViewmodel(dt) {
  const w = cur(), m = w.m;
  for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz']) pose[k] = 0;
  const a = ease(wc.ads), hip = w.hip;
  const adz = (m.adsZ || .4) + .07, drop = .052 * adz / .4 + (m.sightY || 0) * .12;
  let bx = lerp(hip[0], -(m.sightX || 0), a), by = lerp(hip[1], -(m.sightY || 0) - drop, a), bz = lerp(hip[2], -adz, a);
  const hs = player.onGround ? Math.hypot(player.vel.x, player.vel.z) : 0;
  const amt = player.slideT > 0 ? 0 : clamp(hs / 8, 0, 1.5);
  wc.bobP += dt * hs * (player.sprinting ? 1.05 : 1.25);
  const bm = 1 - .85 * a, sk = ease(wc.sprintK);
  bx += Math.sin(wc.bobP) * .011 * amt * bm * (1 + sk * 1.6); by += -Math.abs(Math.cos(wc.bobP)) * .013 * amt * bm * (1 + sk * 1.4);
  by += Math.sin(now * 1.7) * .0018 * (1 - a * .8); bx += Math.sin(now * .85 + 1) * .0012 * (1 - a * .8);
  const step2 = Math.cos(wc.bobP * 2), stepK = amt * bm; pose.rz += Math.sin(wc.bobP) * .016 * stepK * (1 + sk * 3.2); pose.ry += Math.cos(wc.bobP) * .012 * stepK * (1 + sk * 4); pose.rx += -step2 * .009 * stepK * (1 + sk * 2.6); pose.x += Math.sin(wc.bobP) * .03 * sk * amt * bm; pose.y += -step2 * .012 * sk * amt * bm;
  { const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw), vl = player.vel.x * cy - player.vel.z * sy, vf = player.vel.x * sy + player.vel.z * cy; wc.lgX = damp(wc.lgX || 0, vl, 9, dt); wc.lgZ = damp(wc.lgZ || 0, vf, 9, dt); const lx = clamp(vl - wc.lgX, -9, 9), lz = clamp(vf - wc.lgZ, -9, 9); pose.x -= lx * .0028 * bm; pose.z -= lz * .0032 * bm; pose.rx += lz * .006 * bm; pose.rz += lx * .007 * bm; }
  for (const [x, v] of [['kz', 'vkz'], ['kr', 'vkr']]) { const acc = -300 * wc[x] - 16 * wc[v]; wc[v] += acc * dt; wc[x] += wc[v] * dt; }
  // impulse spring (reload snaps, landings)
  { const K = 420, C = 15; const sdt = Math.min(dt, 1 / 30);
    vs.pv.addScaledVector(vs.p, -K * sdt).multiplyScalar(Math.max(0, 1 - C * sdt)); vs.p.addScaledVector(vs.pv, sdt);
    vs.rv.addScaledVector(vs.r, -K * sdt).multiplyScalar(Math.max(0, 1 - C * sdt)); vs.r.addScaledVector(vs.rv, sdt);
    vs.p.clampLength(0, .1); vs.r.clampLength(0, .75); }
  const air = player.onGround ? 0 : clamp(player.vel.y * -.004, -.03, .03);
  animate(w, pose); KC = null; updateDropped(dt);
  pose.x += vs.p.x; pose.y += vs.p.y; pose.z += vs.p.z; pose.rx += vs.r.x; pose.ry += vs.r.y; pose.rz += vs.r.z;
  // sprint: weapon held up and across the chest
  if (sk > 0) { pose.rx += .95 * sk; pose.ry += -.3 * sk; pose.rz += -.4 * sk; pose.x += .03 * sk; pose.y += -.09 * sk; pose.z += .04 * sk; }
  if (wc.state === 'equip') { const e = 1 - easeBack(clamp(wc.t / (wc.equipT || w.equip), 0, 1)); pose.y -= .32 * e; pose.rx -= .8 * e; pose.rz += .3 * e; pose.ry += .15 * e; }
  if (!player.alive) { pose.y -= .4; pose.rx -= .5; }
  wc.slideK = damp(wc.slideK, player.slideT > 0 ? 1 : 0, 10, dt);
  const hr = w.hipR || [0, .04, 0];
  // weapon sway: the gun trails the mouse and settles with a spring (the camera itself never lags)
  { const sdt = Math.min(dt, 1 / 30), heavy = clamp(1.15 - (w.speed || 1) * .3, .6, 1.2);
    wc.vswX += wc.lookDX * 2.2 * heavy; wc.vswY += wc.lookDY * 2.2 * heavy; wc.lookDX = wc.lookDY = 0;
    wc.vswX += (-170 * wc.swX - 15 * wc.vswX) * sdt; wc.vswY += (-170 * wc.swY - 15 * wc.vswY) * sdt;
    wc.swX = clamp(wc.swX + wc.vswX * sdt, -.14, .14); wc.swY = clamp(wc.swY + wc.vswY * sdt, -.12, .12);
    const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw), lat = player.vel.x * cy - player.vel.z * sy;
    wc.roll = damp(wc.roll, clamp(-lat * .007, -.07, .07) * (1 - .7 * a), 8, dt); }
  const swk = 1 - .75 * a;
  vmRoot.position.set(bx + pose.x - wc.slideK * .03 + wc.swX * .09 * swk, by + pose.y + air - player.landDip * .6 - wc.slideK * .02 + wc.swY * .06 * swk, bz + pose.z + wc.kz * (1 - .5 * a));
  vmRoot.rotation.set(pose.rx + hr[0] * (1 - a) + wc.kr * (1 - .4 * a) + wc.swY * .6 * swk, pose.ry + hr[1] * (1 - a) + wc.swX * .7 * swk, pose.rz + hr[2] * (1 - a) + wc.slideK * .25 + wc.roll + wc.swX * .5 * swk);
  if (isRotW(w) && !story.cut && player.alive) { rotTick(m.root, dt, clamp(-wc.swX * 3, -.5, .5)); if ((rotIdleT -= dt) <= 0) { rotIdleT = rand(4, 9); S.rotIdle(); } if (Math.random() < dt * 5) { m.muzzle.getWorldPosition(_tmp2); spark(vmToWorld(_tmp2), new V3(rand(-.1, .1), 0, rand(-.1, .1)), 0x9aff2a, .5, 4); } }
  mf.children[0].material.color.set(isRotW(w) ? rotHex(w) : 0xffffff);
  vmRoot.updateMatrixWorld(true);
  // viewmodel key light follows the map's sun so highlights match the world
  _iq.copy(camera.quaternion).invert(); _sd.copy(sun.position).sub(sun.target.position).normalize().applyQuaternion(_iq);
  vmKey.position.copy(_sd); vmKey.color.copy(sun.color); vmKey.intensity = sun.intensity * .85;
  vmHemi.color.copy(hemi.color); vmHemi.groundColor.copy(hemi.groundColor); vmHemi.intensity = hemi.intensity * 1.1;
  wc.flashT -= dt;
  const fon = wc.flashT > 0 && w.type !== 'bow';
  mf.visible = fon; vmFlash.intensity = fon ? 6 : wc.flameOn ? 3 + Math.random() * 2 : 0;
  if (fon) { m.muzzle.getWorldPosition(mf.position); m.muzzle.getWorldQuaternion(mf.quaternion); mf.rotateZ(rand(0, TAU)); vmFlash.position.copy(mf.position); }
  else if (wc.flameOn) m.muzzle.getWorldPosition(vmFlash.position);
  m.rh.getWorldPosition(_rh); m.lh.getWorldPosition(_lh); m.root.getWorldQuaternion(_q);
  ARM.rh.position.copy(_rh); ARM.rh.quaternion.copy(_q); ARM.lh.position.copy(_lh); ARM.lh.quaternion.copy(_q);
  if (w.id === 'bw' || w.id === 'sling') { ARM.lh.rotateZ(Math.PI / 2); ARM.rh.rotateZ(Math.PI / 2); }
  const scoped = scopedW(w) && wc.ads > .88;
  const show = !scoped && player.alive;
  vmRoot.visible = show;
  placeFPArm(ARM.R, FSH_R, FPOLE_R, show);
  placeFPArm(ARM.L, FSH_L, FPOLE_L, show && !pose.lhHide);
  guardFlash = Math.max(0, guardFlash - dt);
  vmGuard.visible = show && player.reflectT > 0;
  if (vmGuard.visible) { vmGuard.material.opacity = .14 + Math.sin(now * 14) * .05 + guardFlash * 3; vmGuard.scale.setScalar(.55 + guardFlash * 1.2); vmGuard.material.rotation += dt * 2; }
  if (m.P.trail && m.P.trail.parent && scoped) m.P.trail.visible = false;
}

// ================= INPUT =================
let lockFails = 0;
// pointer lock: the view turns forever while the cursor is captured. A failed request only counts when it came from a
// real click outside Chrome's ~1 s re-lock cooldown after Esc, so a few refusals never strand you in cursor-aim mode.
let lastUnlockT = -1e9, lockByUser = false;
function lock() {
  if (lockUnavailable || !canvas.requestPointerLock) { lockUnavailable = true; return; }
  lockByUser = !navigator.userActivation || navigator.userActivation.isActive;
  try {
    const r = canvas.requestPointerLock({ unadjustedMovement: true });
    if (r && r.catch) r.catch(() => { try { const r2 = canvas.requestPointerLock(); if (r2 && r2.catch) r2.catch(() => lockFailed()); } catch (e) { lockFailed(); } });
  } catch (e) { try { canvas.requestPointerLock(); } catch (e2) { lockFailed(); } }
}
function lockFailed() {
  const cooldown = performance.now() - lastUnlockT < 2200;
  if (lockByUser && !cooldown && ++lockFails >= 4) { lockUnavailable = true; if (game.paused) resume(); hint('이 화면에서는 마우스 잠금이 지원되지 않아 커서 이동으로 조준합니다', 4); return; }
  const t = cooldown ? '잠시 후 다시 클릭하면 마우스가 잠기고 재개됩니다' : '화면을 클릭하면 마우스가 잠깁니다';
  if (game.paused) $('pauseNote').textContent = t; else hint(t);
}
function unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } }
document.addEventListener('pointerlockchange', () => {
  const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked) lastUnlockT = performance.now();
  if (locked && isFree() && game.menuOpen) { unlock(); return; }
  if (locked) { lockFails = 0; if (game.paused) resume(); $('pauseNote').textContent = '게임 화면을 클릭하면 마우스가 잠기고 재개됩니다.'; }
  else if (PLAY_STATES.has(game.state)) pause();
  else if (isFree() && !game.menuOpen && !caseFx && !awk) openMenu();
});
document.addEventListener('pointerlockerror', () => lockFailed());
const inPlay = () => (PLAY_STATES.has(game.state) || isFree()) && !game.paused && !game.menuOpen;
// any user gesture (or coming back to the tab) un-suspends the audio context
for (const ev of ['pointerdown', 'mousedown', 'touchstart']) addEventListener(ev, () => { if (A.ctx && A.ctx.state !== 'running') audioInit(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && A.ctx && A.ctx.state !== 'running') audioInit(); });
addEventListener('keydown', e => {
  if (A.ctx && A.ctx.state !== 'running') audioInit();
  if (e.code === 'KeyC' && e.ctrlKey && e.shiftKey && e.altKey) { e.preventDefault(); openAdmBox(); return; }
  if (e.code === 'KeyM' && e.ctrlKey && e.shiftKey && e.altKey) { e.preventDefault(); if ($('admBox').hidden) openSongBox(); return; }
  if (chatOpen || !$('admBox').hidden || !$('songBox').hidden) return;
  if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Slash') && game.state !== 'loadout' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); openChat(e.code === 'Slash' ? '/' : ''); return; }
  if (e.code === 'Tab') {
    e.preventDefault(); if (e.repeat) return;
    if (isFree()) { if (game.menuOpen) closeMenu(); else openMenu(game.state === 'practice' ? 'load' : 'match'); return; }
    if (PLAY_STATES.has(game.state)) { boardOpen = true; boardT = 0; $('board').hidden = false; }
    return;
  }
  if (game.state === 'loadout' && e.code === 'Enter') { e.preventDefault(); readyUp(false); return; }
  if (!inPlay()) return;
  if (['Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'CapsLock'].includes(e.code)) e.preventDefault();
  const k = input.keys, wasDown = k[e.code]; k[e.code] = true;
  if (e.repeat || wasDown) return;
  if (e.code === 'Space') player.jumpBuf = .15;
  if (e.code === 'CapsLock') { input.slidePress = true; delete k.CapsLock; capsT = performance.now(); }
  if (e.code === 'KeyR') { if (cur().type === 'gate') { gates.clear(true); hint('게이트를 거뒀어요'); } else startReload(); }
  if (ADM.aim && /^(Digit[1-4]|Key[QEFGR])$/.test(e.code)) { if (ADM.aimFire) { ADM.aimFire = false; input.L = false; } ADM.holdT = now + .35; }
  if (/^Digit[1-4]$/.test(e.code)) equip(+e.code.slice(5) - 1);
  if (e.code === 'KeyQ') quickUse('m');
  if (e.code === 'KeyE') quickUse('u');
  if (e.code === 'KeyV') power.press();
  if (e.code === 'KeyG' && isFree() && ARMO && ARMO.cur && !game.menuOpen) { takeWeapon(ARMO.cur); return; }
  if (e.code === 'KeyG' && isFree() && (base.cam || (base.near && !(NPC.near || (ARMO && ARMO.cur)))) && !game.menuOpen) { base.use(); return; }
  if (e.code === 'KeyG' && isFree() && NPC.near && !game.menuOpen && !e.repeat) { openNpc(); return; }
  if (e.code === 'KeyG' && isFree() && mapInfo && mapInfo.portal && $('useP').classList.contains('on')) { portalGo = true; return; }
  if (e.code === 'KeyG' && !e.repeat && squeeze()) return;
  if (e.code === 'KeyG' && story.on && story.canInject && !e.repeat) { injectBoss(); return; }
  if (e.code === 'KeyF' || e.code === 'KeyG') equip(kit.length - 1);
});
// a Mac reports Caps Lock as down when it turns on and up when it turns off: both presses should slide
let capsT = 0; const isMac = /Mac/.test(navigator.platform || '');
addEventListener('keyup', e => { if (e.code === 'CapsLock' && isMac && inPlay() && performance.now() - capsT > 60) input.slidePress = true; input.keys[e.code] = false; if (e.code === 'Tab' && boardOpen) { boardOpen = false; $('board').hidden = true; } });
addEventListener('blur', () => { input.keys = {}; input.L = input.R = false; stopSaw(); stopFlame(); if (boardOpen) { boardOpen = false; $('board').hidden = true; } });
canvas.addEventListener('mousedown', e => {
  audioInit();
  if (game.paused && !lockUnavailable) { lock(); return; }
  if (!inPlay()) return;
  if (!locked && !lockUnavailable) lock();
  if (e.button === 0) { input.L = true; input.press = .18; }
  if (e.button === 2) { input.R = true; input.rPress = .15; }
});
addEventListener('mouseup', e => { if (e.button === 0) input.L = false; if (e.button === 2) input.R = false; });
addEventListener('mousemove', e => {
  if (!inPlay() || (!locked && !lockUnavailable)) return;
  input.cx = e.clientX / innerWidth; input.cy = e.clientY / innerHeight;
  const dx = e.movementX || 0, dy = e.movementY || 0;
  if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
  input.mdx += dx; input.mdy += dy;
});
addEventListener('wheel', e => { if (!inPlay()) return; const d = Math.sign(e.deltaY); if (d) equip((wc.slot + d + kit.length) % kit.length); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());

// ================= MENU & LOADOUT UI =================
let thumbs = {}, ltab = 'p', mtab = 'match';
function segPick(id, cb) { const el = $(id); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v); }); }
function segSet(id, v) { $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === String(v))); }
try {
  const s = JSON.parse(localStorage.getItem('blitzduel3') || '{}');
  if (s.sens) sens = clamp(+s.sens, .2, 3); if (s.cs != null) camShake = clamp(+s.cs, 0, 1.5); if (QMODE[s.q] != null) qual.mode = s.q; if (s.vol != null) A.vol = clamp(+s.vol, 0, 1);
  if (s.lo) for (const sl of SLOTS) if (byId[s.lo[sl]] && byId[s.lo[sl]].slot === sl) loadout[sl] = s.lo[sl];
  if (s.map != null) game.mapSel = clamp(s.map | 0, -1, maps.count - 1);
  if (MODES[s.mode]) game.modeSel = s.mode; if (s.size) game.size = clamp(s.size | 0, 1, 5); if (DIFF[s.diff]) game.diff = s.diff;
} catch (e) { }
function save() { try { localStorage.setItem('blitzduel3', JSON.stringify({ sens, cs: camShake, q: qual.mode, vol: A.vol, lo: loadout, map: game.mapSel, mode: game.modeSel, size: game.size, diff: game.diff })); } catch (e) { } }
$('sens').value = sens; $('sensV').textContent = sens.toFixed(2); $('vol').value = A.vol; $('shake').value = camShake; $('shakeV').textContent = Math.round(camShake * 100) + '%';
$('shake').addEventListener('input', e => { camShake = +e.target.value; $('shakeV').textContent = Math.round(camShake * 100) + '%'; save(); });
$('sens').addEventListener('input', e => { sens = +e.target.value; $('sensV').textContent = sens.toFixed(2); save(); });
$('vol').addEventListener('input', e => { setVol(+e.target.value); save(); });
// your own track for the fusion fight
let songT = 0; const songUI = m => { $('songN').textContent = m || Song.name || '게임 전용 곡'; $('songDel').hidden = !Song.name; $('songTry').textContent = Song.name ? '이음새 듣기' : '미리 듣기'; };
const songHush = () => { clearTimeout(songT); if (songT) { songT = 0; S.music(null); if (!story.on) songFree(); } };
const songSwap = () => { if (story.on && A.mus && (A.mus.kind === 'theme' || A.mus.kind === 'fusion')) { S.music(null); S.music('fusion'); } }; // takes effect in the middle of the fight too
$('songPick').onclick = () => { audioInit(); $('songF').click(); };
$('songF').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; audioInit(); songHush(); $('songAsk').hidden = true; songUI('읽는 중…'); songSay('읽는 중…'); try { await songSet(A.ctx, f); songOn(true); songUI(); songSay('켜졌어요 · 융합체전에서 이 곡이 나와요', 1600); songSwap(); } catch (er) { await songLoad(); songUI('이 파일은 쓸 수 없어요'); songSay('이 파일은 쓸 수 없어요'); } if (!story.on) songFree(); };
$('songTry').onclick = async () => { audioInit(); if (songT) { songHush(); return; } if (story.on) return; if (!Song.name || !Song.on) { S.music('fusion'); songT = setTimeout(songHush, 164000); } else if (await songPrep(A.ctx)) { S.music('fusion', Math.max(0, Song.b - 6)); songT = setTimeout(songHush, 14000); } };
$('songDel').onclick = async () => { songHush(); await songDel().catch(() => { }); songUI(); };
songLoad().then(() => songUI());
// Ctrl+Shift+Alt+M, then the code: turns the track kept in this browser on or off (the first time it asks for the file)
let songBT = 0; const songClose = () => { clearTimeout(songBT); $('songBox').hidden = true; $('songCode').blur(); };
const songSay = (m, close) => { if ($('songBox').hidden) return; $('songMsg').textContent = m; clearTimeout(songBT); if (close) songBT = setTimeout(songClose, close); };
$('songAsk').onclick = () => $('songF').click();
function openSongBox() { clearTimeout(songBT); $('songAsk').hidden = true; $('songBox').hidden = false; $('songCode').value = ''; input.keys = {}; input.L = input.R = false; $('songMsg').textContent = !Song.name ? '코드를 입력하고 Enter' : Song.on ? '지금 켜져 있어요 · 코드를 넣으면 꺼져요' : '지금 꺼져 있어요 · 코드를 넣으면 켜져요'; $('songCode').focus(); }
$('songCode').addEventListener('keydown', e => {
  e.stopPropagation(); if (e.key === 'Escape') { songClose(); return; } if (e.key !== 'Enter') return;
  const ok = $('songCode').value.trim() === ADM_CODE; $('songCode').value = '';
  if (!ok) { songSay('코드가 틀렸어요'); S.empty && S.empty(); return; }
  songHush();
  if (!Song.name) { songSay('음악 파일을 골라 주세요 (처음 한 번만)'); $('songAsk').hidden = false; if (document.pointerLockElement) document.exitPointerLock(); $('songF').click(); audioInit(); return; }
  audioInit(); songOn(!Song.on); songSay(Song.on ? '켜졌어요 · 융합체전에서 내 곡이 나와요' : '꺼졌어요 · 게임 전용 곡이 나와요', 1600); songSwap();
});
$('songBox').addEventListener('mousedown', e => { if (e.target === $('songBox')) songClose(); });
segPick('segSize', v => { game.size = +v; save(); renderModes(); });
segPick('segDiff', v => { game.diff = v; save(); });
segSet('segSize', game.size); segSet('segDiff', game.diff);
segPick('segQual', v => { setQualMode(v); save(); }); segSet('segQual', qual.mode);
function renderModes() {
  $('modes').innerHTML = Object.entries(MODES).filter(([, m]) => !m.hidden).map(([k, m]) => `<button class="modec${k === game.modeSel ? ' on' : ''}" data-v="${k}"><span class="en">${m.en}</span><b>${esc(m.name)}</b><span>${esc(m.desc)}</span></button>`).join('');
  const ffa = !MODES[game.modeSel].team;
  $('segSize').querySelectorAll('button').forEach(b => b.textContent = ffa ? `봇 ${b.dataset.v * 2 - 1}` : `${b.dataset.v}v${b.dataset.v}`);
  $('sizeLab').textContent = ffa ? '상대 수' : '인원';
}
$('modes').addEventListener('click', e => { const b = e.target.closest('.modec'); if (!b) return; game.modeSel = b.dataset.v; save(); renderModes(); });
function renderMaps() {
  const opts = [{ v: -1, name: '랜덤', desc: '', color: '#9aa3b2' }, ...MAP_INFO.map((m, i) => ({ v: i, ...m }))];
  $('maps').innerHTML = opts.map(o => `<button class="mapc${o.v === game.mapSel ? ' on' : ''}" data-v="${o.v}"><i style="background:${o.color}"></i><b>${esc(o.name)}</b><span>${esc(o.desc)}</span></button>`).join('');
}
$('maps').addEventListener('click', e => { const b = e.target.closest('.mapc'); if (!b) return; game.mapSel = +b.dataset.v; save(); renderMaps(); });
function renderLoadout() {
  $('ltabs').innerHTML = SLOTS.map(s => `<button class="lt${s === ltab ? ' on' : ''}" data-s="${s}"><span>${SLOT_NAME[s]}</span><b>${esc(byId[loadout[s]].name)}</b></button>`).join('');
  const lab = ['피해', '연사', '사거리', '기동'];
  $('lgrid').innerHTML = WD.filter(w => w.slot === ltab).map(w => !unlockedW(w) ? `<button class="wc locked" disabled><div class="img"></div><h3>???</h3><div class="en">HIDDEN</div><p>어딘가에 숨겨진 이야기를 끝내면 열린다…</p></button>` : `<button class="wc${loadout[ltab] === w.id ? ' on' : ''}" data-id="${w.id}"><div class="img">${thumbOf(w) ? `<img alt="" src="${thumbOf(w)}">` : ''}</div><h3>${esc(w.name)}</h3><div class="en">${esc(w.en)}</div><p>${esc(w.desc)}</p>${w.stats ? `<div class="st">${w.stats.map((v, j) => `<span>${lab[j]}</span><i><b style="width:${v}%"></b></i>`).join('')}</div>` : ''}</button>`).join('');
}
$('ltabs').addEventListener('click', e => { const b = e.target.closest('.lt'); if (!b) return; ltab = b.dataset.s; renderLoadout(); });
$('lgrid').addEventListener('click', e => {
  const b = e.target.closest('.wc'); if (!b || b.disabled) return; loadout[ltab] = b.dataset.id; save(); renderLoadout(); audioInit(); S.equip();
  if (isFree()) { const keep = wc.slot; applyLoadout(); refill(kit); equip(Math.min(keep, kit.length - 1), true); }
});
function setMenuTab(t) {
  mtab = t;
  document.querySelectorAll('#mtabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $('tabMatch').hidden = t !== 'match'; $('tabLoad').hidden = t !== 'load'; $('tabSet').hidden = t !== 'set'; $('tabShop').hidden = t !== 'shop'; if ($('tabOnline')) $('tabOnline').hidden = t !== 'online'; $('tabAcc').hidden = t !== 'acc'; if (t === 'acc') renderAcc();
  if (t === 'shop' && shop) shop.render();
}
$('mtabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setMenuTab(b.dataset.t); });
function openMenu(tab) {
  if (!isFree()) return;
  game.menuOpen = true; input.keys = {}; input.L = input.R = false; stopSaw(); stopFlame(); stopSpin(); player.sprinting = false;
  $('menuLoadout').appendChild($('loadout')); renderLoadout(); renderModes(); renderMaps();
  const pr = game.state === 'practice';
  $('mctx').textContent = pr ? '연습장' : '로비';
  $('goPractice').hidden = pr; $('goLobby').hidden = !pr; $('closeMenu').textContent = pr ? '연습 계속' : '로비 둘러보기';
  setMenuTab(tab || mtab);
  $('menu').hidden = false; $('hud').hidden = true; unlock();
}
function closeMenuQuiet() { game.menuOpen = false; NPC.sell = false; $('menu').hidden = true; $('hud').hidden = false; }
function closeMenu() { audioInit(); closeMenuQuiet(); lock(); }
$('start').addEventListener('click', startMatch);
$('goPractice').addEventListener('click', () => { audioInit(); closeMenuQuiet(); enterFree('practice'); lock(); });
$('goLobby').addEventListener('click', toLobby);
$('closeMenu').addEventListener('click', closeMenu);
$('resume').addEventListener('click', () => { audioInit(); if (lockUnavailable) resume(); else lock(); });
$('quit').addEventListener('click', toLobby);
$('again').addEventListener('click', startMatch);
$('toMenu').addEventListener('click', toLobby);
$('ready').addEventListener('click', () => readyUp(false));
$('bLobby').addEventListener('click', toLobby);
const thumbOf = w => { const k = shop && shop.keyOf(w); if (k && k !== w.id && !(k in thumbs) && TH.length) { TH.push(k); thumbs[k] = null; } return (k && (thumbs[k] || (!TH.length && thumbFor(k)))) || thumbs[w.id]; };
// skins are photographed the first time a screen asks for them
function thumbFor(k) { if (TH.includes(k)) thumbNow(k); if (!(k in thumbs)) { const d = shop && k.includes(':') && shop.dressed(k); Object.assign(thumbs, { [k]: null }, d ? makeThumbs([[k, d.w, { root: d.root, P: {}, x: d.m }]]) : {}); } return thumbs[k]; }
let thStage = null;
function thumbStage() {
  if (!thStage) { const ts = thStage = new THREE.Scene();
    ts.add(new THREE.HemisphereLight(0xe8f0ff, 0x7a6a58, 2.6)); const kl = new THREE.DirectionalLight(0xffffff, 4.2); kl.position.set(1.2, 1.1, .7); ts.add(kl);
    const rl = new THREE.DirectionalLight(0x9fd0ff, 2.6); rl.position.set(.5, .7, -1.4); ts.add(rl);
  }
  thStage.environment = scene.environment; return thStage;
}
function thumbNow(k) { const i = TH.indexOf(k); if (i >= 0) TH.splice(i, 1); if (byId[k]) Object.assign(thumbs, makeThumbs([[k, byId[k], byId[k].mBase]])); else { delete thumbs[k]; thumbFor(k); } }
function makeThumbs(list) {
  const out = {};
  try {
    const ts = thumbStage();
    const W = 360, H = 170, pr = renderer.getPixelRatio();
    if (canvas.height < H * pr || canvas.width < W * pr) return out;
    const cam = new THREE.PerspectiveCamera(28, W / H, .01, 20);
    const c2 = document.createElement('canvas'); c2.width = W * 2; c2.height = H * 2; const g2 = c2.getContext('2d');
    renderer.setClearColor(0x262d38, 1);
    for (const [key, w, m] of list || WD.map(w => [w.id, w, w.mBase])) {
      const r = m.root, parent = r.parent, vis = r.visible;
      ts.add(r); r.visible = true; r.position.set(0, 0, 0); r.rotation.set(0, 0, 0);
      if (m.P.det) m.P.det.visible = false;
      if (w.type === 'util') r.rotation.set(-.3, .6, 0);
      if (w.id === 'xb' && m.P.s1) placeStrings(m, new V3(0, .045, m.P.nockDrawn));
      const box = new THREE.Box3().setFromObject(r);
      if (!box.isEmpty()) {
        const ctr = box.getCenter(new V3()), sz = box.getSize(new V3());
        const span = Math.max(sz.z / cam.aspect, sz.y) * 1.2;
        const dist = Math.max(.2, span / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) + sz.x / 2;
        cam.position.set(ctr.x + dist * .97, ctr.y + dist * .18, ctr.z + dist * .12); cam.lookAt(ctr);
        renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H); renderer.setScissorTest(true);
        renderer.clear(); renderer.render(ts, cam);
        g2.clearRect(0, 0, c2.width, c2.height);
        g2.drawImage(canvas, 0, canvas.height - H * pr, W * pr, H * pr, 0, 0, c2.width, c2.height);
        out[key] = c2.toDataURL('image/png');
      }
      r.rotation.set(0, 0, 0); if (parent) parent.add(r); else ts.remove(r); r.visible = vis;
    }
  } catch (e) { console.warn('thumb', e); }
  renderer.setScissorTest(false); renderer.setViewport(0, 0, canvas.width / renderer.getPixelRatio(), canvas.height / renderer.getPixelRatio()); renderer.setClearColor(0x000000, 1);
  return out;
}

// ================= LOOP =================
// compile every shader the round can need up front, so the first shot / first enemy weapon never hitches
// Nothing here may freeze the page: shaders are only requested (the driver builds them side by side), then frames keep
// ticking until they are ready, and the first real draws are handed out in small bites.
let warmed = null, WARM = null, BG = null, bgState = 0;
const PAR = !!renderer.getContext().getExtension('KHR_parallel_shader_compile'), doneMat = new Set(); // without PAR (software rendering, old drivers) asking for many at once would block: go one by one
const WL = 30, progsReady = () => { for (const p of renderer.info.programs) if (!p.isReady()) return false; return true; };
function warmItems(sc, cam, root = sc) { // one object per material is enough
  const seen = new Set(), out = [];
  root.traverse(o => { if (!o.material || !o.geometry) return; const k = (Array.isArray(o.material) ? o.material.map(m => m.uuid).join() : o.material.uuid) + (o.isInstancedMesh ? 'i' : ''); if (!seen.has(k)) { seen.add(k); out.push([sc, cam, o]); } });
  return out;
}
// real draws into a single pixel: shaders link, textures and buffers go up now and not in the middle of a fight
function warmDraw(list, sh) {
  const [sc, cam] = list[0], back = [], mask = cam.layers.mask;
  sc.traverse(o => { if (o.isLight) o.layers.enable(WL); });
  for (const [, , o] of list) { back.push([o, o.frustumCulled, o.layers.mask]); o.frustumCulled = false; o.layers.enable(WL); for (let p = o; p; p = p.parent) if (!p.visible) { p.visible = true; back.push([p]); } }
  const vp = renderer.getViewport(new THREE.Vector4()); renderer.setViewport(0, 0, 1, 1); cam.layers.set(WL); if (sh) renderer.shadowMap.needsUpdate = true;
  try { renderer.render(sc, cam); } catch (e) { }
  renderer.setViewport(vp); cam.layers.mask = mask;
  for (const [o, fc, m] of back.reverse()) if (fc === undefined) o.visible = false; else { o.frustumCulled = fc; o.layers.mask = m; }
}
function warmTake(q, n) { const sc = q[0][0]; let k = 1; while (k < n && q[k] && q[k][0] === sc) k++; return q.splice(0, k); }
function warmExtras() {
  if (!warmed) { warmed = new THREE.Group(); for (const k of ['dagger', 'pebble', 'grenade', 'flash', 'smoke', 'molotov', 'mine', 'pad', 'c4']) try { warmed.add(thrownModel(k)); } catch (e) { } { const h = heartOrb(.1), ic = new THREE.Mesh(ICE_GEO, ICE_MAT); warmed.add(h, ic); } for (const w of WD) for (const m of allModels(w)) { const c = m.root.clone(true); c.visible = true; c.traverse(x => { if (x.isMesh) x.castShadow = false; }); warmed.add(c); } }
  warmed.position.copy(camera.position).add(new V3(0, -50, 0)); scene.add(warmed);
}
function warmShaders() {
  if (bgState) warmExtras();
  if (story.crowd) story.crowd.show();
  const n0 = renderer.info.programs.length; let items = warmItems(scene, camera), nl = 0;
  if (PAR) {
    try { renderer.compile(scene, camera); if (BG) renderer.compile(vmScene, vmCam); } catch (e) { }
    if (renderer.info.programs.length === n0 && progsReady() && !BG) { scene.remove(warmed); return; }
  } else {
    scene.traverseVisible(o => { if (o.isLight) nl++; }); const key = o => nl + (o.isInstancedMesh ? 'i' : '') + (o.isSkinnedMesh ? 's' : '') + [].concat(o.material).map(m => m.type + (m.map ? 1 : 0) + (m.normalMap ? 1 : 0) + (m.roughnessMap ? 1 : 0) + (m.transparent ? 1 : 0) + m.side + (m.flatShading ? 1 : 0) + (m.vertexColors ? 1 : 0) + (m.clearcoat > 0 ? 1 : 0) + (m.sheen > 0 ? 1 : 0) + (m.emissiveMap ? 1 : 0) + (m.onBeforeCompile && m.customProgramCacheKey ? m.customProgramCacheKey().length : 0) + (m.fog ? 1 : 0)).join();
    items = items.filter(x => { const k = key(x[2]); if (doneMat.has(k)) return false; doneMat.add(k); return true; });
    if (!items.length && !BG) { scene.remove(warmed); return; }
  }
  if (!bgState) items.push(...warmItems(vmScene, vmCam).filter(x => { for (let p = x[2]; p; p = p.parent) if (!p.visible) return false; return true; }));
  WARM = { q: [...items, ...(BG ? BG.q.filter(x => x[0] === vmScene) : [])], t: performance.now(), n: 0 }; WARM.n = WARM.q.length; if (BG) BG.q.length = 0;
  $('boot').hidden = false; renderer.setSize(16, 16, false); // covered: nothing to show, so nothing to fill
}
function warmTick() { // true while the loading cover is up
  const t0 = performance.now();
  if (WARM.wait !== false) { $('boot').hidden = isFree() && game.menuOpen; if (!progsReady() && t0 - WARM.t < 9000) return true; WARM.wait = false; }
  $('boot').hidden = isFree() && game.menuOpen;
  let first = WARM.q.length === WARM.n;
  while (WARM.q.length && performance.now() - t0 < 120) { warmDraw(warmTake(WARM.q, PAR ? 4 : 1), first); first = false; }
  if (WARM.q.length) return true;
  WARM = null; shadowOf = null; onResize(); if (warmed) scene.remove(warmed); $('boot').hidden = true;
  if (!bgState) { // the lobby is up; the rest gets ready behind the menu
    bgState = 1; warmExtras(); BG = { q: [], t: performance.now() };
    if (PAR) try { renderer.compile(warmed, camera, scene); renderer.compile(vmScene, vmCam); } catch (e) { }
    BG.q.push(...warmItems(scene, camera, warmed), ...warmItems(vmScene, vmCam));
  }
  return false;
}
const TH = []; let thAsked = false; // weapon pictures still to be taken
function bgTick() {
  if (TH.length && isFree() && game.menuOpen && $('lgrid').offsetParent) { // the weapon grid is on screen: its pictures come first
    if (!thAsked) { thAsked = true; if (PAR) { const ts = thumbStage(), cam = new THREE.PerspectiveCamera(); try { for (const w of WD) renderer.compile(w.mBase.root, cam, ts); } catch (e) { } return; } }
    if (progsReady() || !PAR) { const k = TH.find(k => byId[k] && byId[k].slot === ltab) || TH[0]; thumbNow(k); const im = thumbs[k] && document.querySelector(`.wc[data-id="${k}"] .img`); if (im) im.innerHTML = `<img alt="" src="${thumbs[k]}">`; if (!TH.length) renderLoadout(); return; }
  }
  if (BG) {
    if (!progsReady() && performance.now() - BG.t < 30000) return;
    if (BG.q.length) { warmDraw(warmTake(BG.q, 1)); return; }
    if (warmed) scene.remove(warmed); BG = null; return;
  }
  if (!envFull && isFree()) { // now the real surroundings for the reflections
    if (!ENVQ) { ENVQ = { q: warmItems(scene, camera), t: performance.now() }; if (PAR) { scene.environment = null; envAs(() => renderer.compile(scene, camera)); scene.environment = envRT.texture; } return; }
    if (PAR && !progsReady() && performance.now() - ENVQ.t < 30000) return;
    if (ENVQ.q.length) { const l = warmTake(ENVQ.q, PAR ? 4 : 1), e = scene.environment; scene.environment = null; envAs(() => warmDraw(l)); scene.environment = e; return; }
    ENVQ = null; envFull = true; rebuildEnv(); return;
  }
  if (!TH.length || !isFree()) return;
  if (!thAsked) { thAsked = true; if (!PAR) return; const ts = thumbStage(), cam = new THREE.PerspectiveCamera(); try { for (const w of WD) renderer.compile(w.mBase.root, cam, ts); } catch (e) { } return; }
  if (!progsReady()) return;
  thumbNow(TH[0]); if (!TH.length && !$('menu').hidden) renderLoadout();
}
function onResize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = vmCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); }
addEventListener('resize', () => { if (!WARM && bgState) onResize(); });
let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  let dt = (t - last) / 1000; last = t;
  if (WARM && warmTick()) { if (net.on) { netTick(Math.min(dt, .05)); roomFlush(); } return; }
  if (bgState) bgTick();
  autoQuality(dt);
  audioTick(Math.min(dt, .1));
  if (!(dt > 0)) dt = 0; dt = Math.min(dt, 1 / 20);
  try { step(dt); if (shop) shop.updateFx(dt); caseTick(dt); npcLook(dt); tutTick(dt); if (net.on) { netTick(dt); roomFlush(); } } catch (e) { console.error(e); }
  render();
}
function hideVM() { vmRoot.visible = false; placeFPArm(ARM.R, FSH_R, FPOLE_R, false); placeFPArm(ARM.L, FSH_L, FPOLE_L, false); mf.visible = false; }
function orbitCam(dt) {
  now += dt; { const o = mapInfo && mapInfo.story && mapInfo.story.out; if (o) { const c = camera.position; o.visible = c.y > 19.5 || c.y > 16.5 && c.z > 62 || c.y > 7 && c.y < 13.4 && c.x > -92 && c.x < 6 && c.z > 2 && c.z < 54 && (c.z < 13 || c.z > 43 || c.x > -48 && c.x < -34) || !!(window.__bd && __bd.dev.shotCam); } } maps.tick(now);
  const a = now * .08; camera.position.set(Math.sin(a) * 30, 12, Math.cos(a) * 30); camera.lookAt(0, 1, 0);
  if (camera.fov !== BASE_FOV) { camera.fov = BASE_FOV; camera.updateProjectionMatrix(); }
  hideVM(); updateParts(dt); updateSprites(dt); updateTracers(dt);
  for (const b of bots) b.tag.style.display = 'none';
}
function gateFuel(dt) { for (const w of kit) if (w.type === 'gate' && w.ammo < w.mag) { w._rf = (w._rf || 0) + dt; if (w._rf > 1.2) { w._rf = 0; w.ammo++; updateAmmoUI(true); } } }
function step(dt) {
  if (game.state === 'loadout') { game.t -= dt; const s = Math.max(0, Math.ceil(game.t)); $('bTimer').textContent = s; orbitCam(dt); if (game.t <= 0) readyUp(true); return; }
  if (game.state === 'end' || game.state === 'boot') { orbitCam(dt); return; }
  if (game.paused) return;
  now += dt; { const o = mapInfo && mapInfo.story && mapInfo.story.out; if (o) { const c = camera.position; o.visible = c.y > 19.5 || c.y > 16.5 && c.z > 62 || c.y > 7 && c.y < 13.4 && c.x > -92 && c.x < 6 && c.z > 2 && c.z < 54 && (c.z < 13 || c.z > 43 || c.x > -48 && c.x < -34) || !!(window.__bd && __bd.dev.shotCam); } } maps.tick(now);
  if (MATCH.has(game.state)) updateGame(dt);
  if (game.state === 'loadout' || game.state === 'end') return;
  updatePlayer(dt);
  updateWeapon(dt);
  for (const b of bots) updateBot(b, dt);
  updateProjs(dt); updateAreas(dt); blastTick(dt); power.tick(dt); if (KB.w) flushKills();
  if (awk) awkTick(dt);
  if (isFree() || trial) trialTick(dt);
  gates.tick(dt); gateFuel(dt);
  if (isFree()) { base.tick(dt); lobbyTick(dt); }
  updateParts(dt); updateSprites(dt); updateTracers(dt); updateShells(dt);
  for (const f of flashLights) { f.t -= dt; f.l.intensity = f.t > 0 ? f.peak * (f.t / f.max) : 0; } if (dk > .02 && story.on) torch();
  if (isFree()) for (const w of kit) if (w.type === 'util' && w.ammo < w.mag && !(w.util === 'c4' && wc.c4)) { w._rf = (w._rf || 0) + dt; if (w._rf > 2) { w._rf = 0; w.ammo = w.mag; updateAmmoUI(true); } }
  camera.updateMatrixWorld();
  updateViewmodel(dt);
  if (isFree()) { base.view(dt); camera.updateMatrixWorld(); }
  if (story.on && story.cut) { cutCam(dt); camera.updateMatrixWorld(); }
  updateHUD(dt);
  updateAmmoUI();
  updateListener(camera);
}
let frameN = 0, shadowOf = null;
function render() {
  if (window.__bd && __bd.dev.noRender && !snapping) return; // test hook
  sky.position.copy(camera.position);
  // shadows move with every frame (even pacing, no stutter); inside the base nothing that casts one moves, so they are drawn once
  frameN++; const huge = mapInfo && mapInfo.huge;
  const still = huge || qual.still;
  if (still && sun.castShadow && (shadowOf !== mapInfo || qual.redraw)) { // a map that never moves (or a slow machine): shadows are drawn once, without the players
    const hid = bots.filter(b => b.g.visible); hid.forEach(b => b.g.visible = false); if (huge) mapInfo.floors.forEach(f => f.visible = true); renderer.shadowMap.needsUpdate = true; shadowOf = mapInfo; qual.redraw = false; renderer.render(scene, camera); hid.forEach(b => b.g.visible = true);
  }
  if (!still && sun.castShadow && (game.state !== 'lobby' || player.pos.z < -40 || shadowOf !== mapInfo)) { renderer.shadowMap.needsUpdate = true; shadowOf = mapInfo; }
  renderer.clear();
  if (awk) { renderer.render(awk.scene, awk.cam); return; }
  const sc = window.__bd && __bd.dev.shotCam; if (sc) { camera.position.set(...sc[0]); camera.lookAt(...sc[1]); camera.updateMatrixWorld(); } // test hook: fixed camera
  if (huge) mapInfo.cull(camera.position); else if (mapInfo && mapInfo.cullTower) mapInfo.cullTower(camera.position);
  if (story.crowd) story.crowd.draw(camera);
  renderer.render(scene, camera);
  if (PLAY_STATES.has(game.state) || isFree()) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
let snapping = false; const snap = () => { snapping = true; render(); snapping = false; return canvas.toDataURL('image/jpeg', .85); }; // test hook: one frame as a picture
onResize();
// ================= SECRET STORY: 해오름고 탈출 (zombie school) =================
// The shop's left bookshelf opens onto a rift. Escape the school with the students (melee only), stage by stage:
// classroom → corridor → gym → schoolyard → front gate. HP comes back on its own; zombie hits raise infection, which
// fades again after a while without being hit. Clearing it unlocks the hidden weapons and every rot wrap.
const ZK = {
  walker: { name: '좀비', hp: 150, spd: 4.7, dmg: 13, inf: 9, reach: 1.55, cd: 1.15, scale: 1 },
  runner: { name: '속도형 변이', hp: 95, spd: 7.4, dmg: 10, inf: 9, reach: 1.45, cd: .9, scale: .93 },
  brute: { name: '체력형 변이', hp: 850, spd: 3.9, dmg: 30, inf: 9, reach: 2.05, cd: 1.6, scale: 1.38 },
  coach: { name: '김 선생', hp: 1e6, spd: 13.2, dmg: 20, inf: 9, reach: 1.8, cd: 1.1, scale: 1.06 },
  pe: { name: '체육선생님', hp: 4600, spd: 3.9, dmg: 36, inf: 9, reach: 2.5, cd: 1.6, scale: 1.6 },
  screamer: { name: '비명형 변이', hp: 330, spd: 3.5, dmg: 10, inf: 9, reach: 1.5, cd: 1.3, scale: 1.1 },
  bomber: { name: '폭발형 변이', hp: 170, spd: 5.9, dmg: 10, inf: 9, reach: 1.5, cd: 1.3, scale: 1.14 },
  clone: { name: '분신', hp: 300, spd: 4.6, dmg: 11, inf: 9, reach: 2.1, cd: 1.3, scale: 1.4 },
  shard: { name: '핵 조각', hp: 1e6, spd: 0, dmg: 11, inf: 9, reach: 1.3, cd: 1, scale: .8 },
  fusion: { name: '융합체', hp: 12000, spd: 8, dmg: 30, inf: 9, reach: 2.9, cd: 1.1, scale: 2.2 },
};
// chapters, lines and scenes live in story.js
const STUDENT_W = ['bat', 'knife', 'hammer', 'fists'], STUDENT_FIT = ['boyUniform', 'girlUniform', 'hoodie', 'cardigan'];
const isRun = st => !!st && (st.type === 'chase' || st.type === 'flee');
const POOL_N = 150; // the whole horde, corpses included
const story = { on: false, stage: 0, phase: 'intro', t: 0, kills: 0, spawned: 0, spawnT: 0, prog: 0, inf: 0, lastHit: -99, brutes: 0, failT: 0, studentsAlive: 4, FF: null, ffT: 0, pool: [], students: [], cut: null, boss: null, items: [], acid: [] };
MODES.story = { name: '해오름고 탈출', en: 'STORY', desc: '숨겨진 이야기', hidden: true };
function storyInfo() { return mapInfo && mapInfo.story; }
const bp = (b, a) => new V3(a[0], FY[b.f] ?? 0, a[1]);
const voc = n => n + ((n.charCodeAt(n.length - 1) - 0xac00) % 28 ? '아' : '야');
const sayQ = []; let sayT = 0, proOn = false, proDone = null, proTimers = [];
function storySay(lines, front) { if (front) sayQ.unshift(...lines); else sayQ.push(...lines); }
function aliveStudentName(pref) {
  const al = story.students.filter(s => s.alive); if (!al.length) return null;
  const p = pref && al.find(s => STUDENT_NAMES[s.idx] === pref); return STUDENT_NAMES[(p || al[(Math.random() * al.length) | 0]).idx];
}
const isLost = n => { const s = story.students[STUDENT_NAMES.indexOf(n)]; return !!s && !s.alive; };
// nobody speaks for the dead, and nobody talks to them
const sayOK = l => !isLost(l[0]) && !STUDENT_NAMES.some(n => isLost(n) && new RegExp(n + '(아|야|이|가|는|은|한테|를|을)').test(l[1]));
function sayTick(dt) {
  const el = $('stSub');
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) { el.classList.remove('on'); story.spk = null; } return; }
  sayT -= dt; if (sayT > -.3 || !sayQ.length) return;
  let [who, txt] = sayQ.shift(); if (isLost(who) || !sayOK([who, txt]) && !/쓰러졌어|변했|안 돼|^.{1,4}!!$/.test(txt)) return;
  if (STUDENT_NAMES.includes(who) && !story.cut) { const n = aliveStudentName(who); if (n !== who) return; }
  story.spk = who;
  const pa = !SPK_COL[who];
  el.className = pa ? 'pa' : ''; el.innerHTML = `<b style="color:${SPK_COL[who] || '#b9c2b0'}">${who}</b>${txt}`; void el.offsetWidth; el.classList.add('on');
  sayT = 1.8 + txt.length * .06;
}
function bark(text, pref) { const n = aliveStudentName(pref); if (n && sayQ.length < 2) storySay([[n, text]]); }
function showPro(lines, done) {
  const el = $('stPro'); proTimers.forEach(clearTimeout); proTimers = [];
  el.innerHTML = lines.map(([c, t]) => `<p class="${c}">${t}</p>`).join('') + '<small>Space · 클릭 — 건너뛰기</small>';
  el.classList.add('on'); proOn = true; proDone = done;
  [...el.querySelectorAll('p')].forEach((p, i) => proTimers.push(setTimeout(() => p.classList.add('on'), 500 + i * 2300)));
  proTimers.push(setTimeout(endPro, 500 + lines.length * 2300 + 1600));
}
function endPro() { if (!proOn) return; proOn = false; proTimers.forEach(clearTimeout); proTimers = []; $('stPro').classList.remove('on'); const f = proDone; proDone = null; if (f) f(); }
addEventListener('keydown', e => {
  if (proOn && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); e.stopPropagation(); endPro(); return; }
  if (story.on && story.cut && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); e.stopPropagation(); skipCut(); }
}, true);
addEventListener('mousedown', e => { if (proOn) { e.stopPropagation(); endPro(); } }, true);
// ---- in-engine cutscenes: camera shots with dialogue; the world holds still around them ----
function playCut(shots, onEnd, opt = {}) {
  shots = shots.map(s => { if (!s.say) return s; const say = s.say.filter(sayOK); return say.length === s.say.length ? s : say.length ? { ...s, say, d: opt.keep ? s.d : lineT(say) } : s.fn || opt.keep ? { ...s, say: null, d: opt.keep ? s.d : 1.5 } : null; }).filter(Boolean);
  story.cut = { shots, i: -1, t: 0, onEnd }; if (!opt.noBody) showAvatar(); if (opt.face) story.cut.face = opt.face; nextShot();
  $('cutBars').classList.add('on'); $('hud').style.opacity = 0; input.keys = {}; input.L = input.R = false; stopSaw(); stopFlame(); stopSpin();
}
function nextShot() {
  const c = story.cut; if (!c) return; c.i++; c.t = 0; laters = [];
  if (c.i >= c.shots.length) { endCut(); return; }
  const s = c.shots[c.i]; if (s.fn) s.fn(); if (s.say) { sayQ.length = 0; sayT = 0; storySay(s.say); }
}
function skipCut() { const c = story.cut; if (!c) return; for (let i = c.i + 1; i < c.shots.length; i++) if (c.shots[i].fn) c.shots[i].fn(); c.i = c.shots.length; endCut(); }
function endCut() { const c = story.cut; story.cut = null; dropAvatar(); $('cutBars').classList.remove('on'); $('hud').style.opacity = ''; sayQ.length = 0; sayT = 0; $('stSub').classList.remove('on'); if (c && c.onEnd) c.onEnd(); }
// ---- the stage kit the scenes in story.js are written with ----
const CUT_X = { eunji: { outfit: 'girlUniform', seed: 12, skin: 0xe2c4ae, over: { hair: 0x3a2014 } } };
const lineT = L => L.reduce((t, l) => t + 2.15 + l[1].length * .06, .35);
let actors = [], props = [], laters = [], hideMe = false;
function clearActors() { for (const b of actors) { scene.remove(b.g); scene.remove(b.mf); scene.remove(b.guardFx); b.tag.remove(); } for (const m of props) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } actors = []; props = []; laters = []; hideMe = false; for (const b of [...story.students, ...story.pool]) { b.cutTo = null; b.pose = ''; } story.spk = null; }
function stageKit() {
  const G = storyInfo().G; let Y = 0; const A = a => typeof a === 'number' ? story.students[a] : a, yawTo = (x, z, l) => Math.atan2(-(l[0] - x), -(l[1] - z));
  const k = { S, G, floor(f) { Y = FY[f]; },
    put(i, x, z, look, pose = '') { const b = A(i); if (!b || !b.alive) return; placeEnt(b, new V3(x, Y + .01, z), yawTo(x, z, look)); b.cutTo = null; b.pose = pose; b.walk = 0; b.onGround = true; b.flee = false; },
    pose(a, p) { const b = A(a); if (b) b.pose = p; }, face(i, x, z) { k.faceB(A(i), x, z); }, faceB(b, x, z) { if (b) b.cutYaw = yawTo(b.pos.x, b.pos.z, [x, z]); },
    at(b, x, z, y = 0) { b.pos.set(x, Y + y, z); b.cutTo = null; }, go(a, x, z, spd = 2, y = 0) { const b = A(a); if (b) { b.cutTo = new V3(x, Y + y, z); b.cutSpd = spd; } },
    me(x, z, look) { placeEnt(player, new V3(x, Y + .02, z), yawTo(x, z, look)); player.yaw = yawTo(x, z, look); player.pitch = 0; }, showMe(on) { hideMe = !on; },
    extra(kind, x, z, look, pose = '', y = 0) { const n = bots.length, b = makeBot({ team: 0, name: '', color: 0xffffff, pos: new V3(x, Y + y, z), yaw: yawTo(x, z, look), human: CUT_X[kind] || BOSSH[kind] }); bots.length = n; stripKit(b); b.tag.style.display = 'none'; b.extra = true; b.calm = true; b.onGround = true; b.pose = pose; if (kind === 'coach') { b.g.scale.setScalar(ZK.coach.scale); b.speaker = '김 선생'; } else b.speaker = '은지'; actors.push(b); return b; },
    zom(x, z, look, kind = 'walker', pose = '', y = 0) { const b = spawnZombie(kind, new V3(x, Y + y, z)); if (b) { b.yaw = yawTo(x, z, look); b.cutYaw = null; b.cutTo = null; b.pose = pose; } return b; },
    prop(w, h, d, col, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: .6 })); m.position.set(x, Y + y, z); m.castShadow = true; scene.add(m); props.push(m); return m; },
    sh(p, p2, look, say, o = {}) { const f = a => [a[0], Y + a[1], a[2]]; return { p: f(p), p2: p2 ? f(p2) : null, look: f(look), d: say ? lineT(say) : 2, say, ...o }; },
    later(t, f) { laters.push({ t, f }); }, clearZ() { for (const z of story.pool) if (z.alive) parkZombie(z); },
    flash(x, y, z, col) { const c = new V3(x, Y + y, z); worldFlash(c, col, 14, .6, 14); burst(c, 70, null, 6, col, .9); burst(c, 30, null, 4, 0x46e8ff, .7); }, chips(c) { burst(c, 40, null, 7, 0x7a5434, .6); },
    steam(x, y, z) { for (let i = 0; i < 14; i++) puff(new V3(x + rand(-.3, .3), Y + y, z + rand(-.2, .2)), new V3(rand(-.2, .2), rand(.6, 1.3), rand(-.2, .2)), .2, 1.2, 1.4, .3, 0xb8ffd8); },
    whistle(v) { S.beep(2650, .28, v); laters.push({ t: .38, f: () => S.beep(2650, .5, v) }); }, stairY: z => z < 67 ? -4.5 : Math.min((Math.floor(z - 67) + 1) * .45, 4.5) - 4.5 };
  return k;
}
// plays one scene from story.js; everybody is where the scene left them when it ends
function playScene(id, onEnd) {
  clearActors(); for (const z of story.pool) if (z.alive) parkZombie(z);
  const sc = SCENES[id](stageKit()); S.music(id === 'aud' || id === 'eunji' || id === 'coachEnd' || id === 'radio' || id === 'meal' ? 'sad' : null); sc.place();
  playCut(sc.shots, () => { if (!story.on) return; clearActors(); if (sc.end) sc.end(); clearActors(); onEnd(); });
}
// actors walk to their marks, turn, and hold a pose
function cutMove(b, dt) {
  b.vel.set(0, 0, 0); b.onGround = true;
  if (b.cutTo) { const d = _zs.subVectors(b.cutTo, b.pos), L = d.length(), st = b.cutSpd * dt; if (L <= st) { b.pos.copy(b.cutTo); b.cutTo = null; } else { b.vel.copy(d).multiplyScalar(b.cutSpd / L); b.pos.addScaledVector(b.vel, dt); b.cutYaw = Math.atan2(-d.x, -d.z); b.vel.y = 0; } }
  if (b.cutYaw != null) { let dy = b.cutYaw - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-8 * dt)); if (Math.abs(dy) < .01 && !b.cutTo) b.cutYaw = null; }
  if (!b.cutTo && b.walk) { b.walk = 0; }
}
function handsFree(b) { for (const h of b.held || []) if (h) h.root.visible = false; b.armR.hand.rotation.set(0, 0, 0); b.armL.hand.rotation.set(0, 0, 0); b.arms.rotation.x = 0; }
const poseArms = (b, x, y, z, x2 = -x, y2 = y, z2 = z) => { botArm(b.armR, BSH_R, _bR.set(x, y, z), BPOLE_R); botArm(b.armL, BSH_L, _bL.set(x2, y2, z2), BPOLE_L); };
function personPose(b) {
  const p = b.pose, talk = story.cut && story.spk && story.spk === (b.speaker || STUDENT_NAMES[b.idx]), q = now * 7 + b.seed; handsFree(b);
  if (p === 'z') { b.torso.rotation.x -= .25; attachTop(b); poseArms(b, .2, -.1, -.46, -.18, -.2, -.42); return; }
  if (p === 'kneel') { pelvis(b, .4); leg(b, 0, -.14, .09, -.3, 0); leg(b, 1, .13, .11, .5, -1.1); b.torso.rotation.x = -.2; }
  else if (p === 'sit') { pelvis(b, .42); leg(b, 0, -.13, .08, -.42, 0, .1); leg(b, 1, .13, .08, -.36, 0, -.12); b.torso.rotation.x = -.1; }
  else if (p === 'hurt') { pelvis(b, .8); leg(b, 0, -.14, .1, -.76, .5, .25); leg(b, 1, .15, .1, -.52, .1, -.2); b.torso.rotation.x = .14; }
  attachTop(b);
  if (p === 'work') { b.torso.rotation.x = -.22; attachTop(b); poseArms(b, .13 + Math.sin(q * 1.3) * .05, -.2 + Math.sin(q) * .07, -.44, -.13, -.2 - Math.sin(q) * .07, -.42); b.head.rotation.x = -.3; }
  else if (p === 'lift') { b.torso.rotation.x = -.12; attachTop(b); poseArms(b, .26, .3 + Math.sin(q * 1.6) * .05, -.36, -.26, .3 - Math.sin(q * 1.6) * .03, -.36); b.head.rotation.x = .25; }
  else if (p === 'block') { poseArms(b, .75, .1, -.12); b.torso.rotation.x = -.18 + Math.sin(q * 2) * .03; attachTop(b); }
  else if (p === 'hurt') { poseArms(b, .05, -.22, -.24, -.2, -.36, -.12); b.head.rotation.x = -.2 + (talk ? Math.sin(q) * .06 : 0); }
  else if (talk) { poseArms(b, .22 + Math.sin(q * .7) * .05, -.16 + Math.sin(q * .9) * .07, -.36, -.3, -.5, -.05); b.head.rotation.x = Math.sin(q) * .07; b.head.rotation.y = Math.sin(q * .45) * .1; return; }
  else if (p === 'kneel' || p === 'sit') poseArms(b, .2, -.36, -.26);
  if (!talk) b.head.rotation.y = 0;
}
function actorsTick(dt) { for (const q of [...laters]) { q.t -= dt; if (q.t <= 0) { laters.splice(laters.indexOf(q), 1); q.f(); } } for (const b of actors) { cutMove(b, dt); animateBotBody(b, dt); personPose(b); } }
// your own character, standing where you stand, holding exactly what you hold
let avatar = null;
function showAvatar() {
  dropAvatar(); const w = cur(), c = shop && shop.char(), n = bots.length;
  avatar = makeBot({ team: 0, name: '', color: c ? c.col : 0x2de2c9, pos: player.pos.clone(), yaw: player.yaw }); bots.length = n; avatar.avatar = true; avatar.tag.style.display = 'none';
  for (const h of avatar.held) if (h) avatar.arms.remove(h.root);
  const root = w.m.root.clone(true); root.visible = true; root.traverse(o => { o.frustumCulled = true; }); avatar.arms.add(root); avatar.kit = [w, null, null, null]; avatar.held = [{ root, w }, null, null, null]; avatar.slot = 0;
}
function dropAvatar() { if (!avatar) return; const a = avatar; avatar = null; scene.remove(a.g); scene.remove(a.mf); scene.remove(a.guardFx); a.tag.remove(); }
const _cp = new V3(), _cl = new V3();
function cutCam(dt) {
  const c = story.cut; if (!c) return;
  const s = c.shots[c.i]; if (!s) return;
  c.t += dt; const k = clamp(c.t / s.d, 0, 1), e = k * k * (3 - 2 * k);
  _cp.set(...s.p).lerp(_cl.set(...(s.p2 || s.p)), e); camera.position.copy(_cp);
  if (s.shake) camera.position.add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(s.shake));
  const L = s.look ? (typeof s.look === 'function' ? s.look() : _cl.set(...s.look).lerp(new V3(...(s.look2 || s.look)), e)) : player.pos;
  camera.lookAt(L); { const fv = s.fov || 50; if (camera.fov !== fv) { camera.fov = fv; camera.updateProjectionMatrix(); } }
  hideVM(); actorsTick(dt); if (!story.cut) return;
  if (avatar) { avatar.g.visible = !hideMe; avatar.pos.copy(player.pos); avatar.vel.set(0, 0, 0); avatar.onGround = true; if (c.face) { const f = c.face(); avatar.yaw = Math.atan2(-(f.x - avatar.pos.x), -(f.z - avatar.pos.z)); } else avatar.yaw = player.yaw; animateBotBody(avatar, dt); }
  if (c.t >= s.d) nextShot();
}
// ---- story HUD bits ----
function bossUI() {
  const b = story.boss, el = $('bossBar');
  if (!b || !b.alive || story.cut) { if (!el.hidden) el.hidden = true; return; }
  { const r = $('stObj').getBoundingClientRect(); el.style.top = Math.round(r.bottom + 10) + 'px'; }
  el.hidden = false; const k = b.zkind === 'coach' ? 1 : clamp(b.hp / b.maxHp, 0, 1);
  const t = `${b.zk.name}${b.zkind === 'coach' ? ' · 쓰러뜨릴 수 없다' : ''}${b.zkind !== 'fusion' ? '' : b.ph === 'down' ? ` · 회복제를 꽂아라 ${Math.max(0, Math.ceil(b.phT))}초` : b.ph === 'inject' ? '' : ` · ${b.phase}페이즈${b.ph === 'rest' ? ' · 핵 노출!' : b.ph === 'split' ? ' · 회복 중' : ''}`}`;
  if (el.dataset.t !== t) { el.dataset.t = t; $('bossN').textContent = t; }
  $('bossF').style.width = (k * 100).toFixed(1) + '%'; el.classList.toggle('core', b.zkind === 'fusion' && b.ph === 'rest'); el.classList.toggle('coach', b.zkind === 'coach');
}
function enterStory() {
  if (net.ws || net.rm || net.pp) netClose(true);
  audioInit(); lock(); stopLoops(); clearWorldObjects(); removeAllBots(); pdmg.length = 0; if (!$('npc').hidden) closeNpc(true); // the mouse is taken at the click itself, before the long load
  game.menuOpen = false; $('menu').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('between').hidden = true; $('hud').hidden = false; game.paused = false;
  game.mode = 'story'; game.state = 'fight'; game.clock = 1e9; game.target = 1e9; game.matchOver = false; game.score = [0, 0]; game.teamKills = [0, 0];
  loadMap(STORY_MAP);
  Object.assign(story, { on: true, stage: 0, inf: 0, pool: [], students: [], bruteSaid: false, cut: null, boss: null, items: [], acid: [], bosses: {}, ck: { l: [], k: [] }, lost: new Set(), turnedDead: new Set(), turned: [], clones: [], shards: [], drops: [], ride: null, fph: 1, rideCk: false, back: [] });
  const si = storyInfo();
  // zombies come from a fixed pool (built once, reused) so there is no hitch when a wave spawns
  if (story.crowd) story.crowd.dispose(); story.crowd = createCrowd(scene, POOL_N);
  for (let i = 0; i < POOL_N; i++) {
    const brute = i >= POOL_N - 10, human = brute ? BHUMAN[i % 2] : ZHUMAN[i % 8];
    const b = makeBot({ team: 1, name: '좀비', pos: new V3(0, -50, 0), human }); story.crowd.add(b, bodySpec(human));
    b.zombie = true; b.seed = Math.random(); b.bruteModel = brute; stripKit(b); b.alive = false; b.g.visible = false; b.pooled = true; b.groanT = rand(1, 5); b.atk = 0; b.atkCd = 0; b.losT = 0;
    story.pool.push(b);
  }
  // the three named infected
  const mk = (kind, human) => { const b = makeBot({ team: 1, name: ZK[kind].name, pos: new V3(0, -50, 0), human }); b.zombie = true; b.seed = Math.random(); b.bossKind = kind; b.heavy = kind === 'coach' ? .6 : .25; stripKit(b); b.alive = false; b.g.visible = false; b.pooled = true; b.atk = 0; b.atkCd = 0; b.losT = 0; b.groanT = 2; story.bosses[kind] = b; return b; };
  mk('coach', BOSSH.coach); mk('pe', BOSSH.pe); buildFusion(mk('fusion', BOSSH.fusion)); fzBuild(story.bosses.fusion);
  for (let i = 0; i < 4; i++) { // what each student would become
    const b = makeBot({ team: 1, name: STUDENT_NAMES[i], pos: new V3(0, -50, 0), human: TURNED_H(i) }); Object.assign(b, { zombie: true, special: true, turned: i, seed: .2 + i * .2, groanT: 2, atk: 0, atkCd: 0, losT: 0 }); stripKit(b); parkZombie(b); story.pool.push(b); story.turned.push(b);
  }
  for (let i = 0; i < 2; i++) { const b = makeBot({ team: 1, name: '분신', pos: new V3(0, -50, 0), human: BOSSH.fusion }); Object.assign(b, { zombie: true, special: true, clone: true, noIce: true, seed: .3 + i * .4, groanT: 2, atk: 0, atkCd: 0, losT: 0 }); stripKit(b); buildFusion(b); parkZombie(b); story.pool.push(b); story.clones.push(b); }
  for (let i = 0; i < 4; i++) { const b = makeBot({ team: 1, name: '핵 조각', pos: new V3(0, -50, 0), human: ZHUMAN[0] }); Object.assign(b, { zombie: true, bossKind: 'shard', zkind: 'shard', zk: ZK.shard, noIce: true, seed: i / 4 }); stripKit(b); for (const c of b.g.children) c.visible = false; b.orb = heartOrb(.62); b.orb.position.y = .75; b.g.add(b.orb); parkZombie(b); story.shards.push(b); }
  si.students.forEach((p, i) => {
    const b = makeBot({ team: 0, name: '학생 · ' + STUDENT_NAMES[i], pos: p, yaw: 0, human: STUDENT_H(i) });
    b.student = true; b.idx = i; b.maxHp = 100; b.hp = 100;
    b.kit = [null, null, byId[STUDENT_W[i]], null]; b.slot = 2; b.ammo = [0, 0, 0, 0];
    for (const h of b.held) if (h) b.arms.remove(h.root);
    const root = heldGun(byId[STUDENT_W[i]]); b.arms.add(root);
    b.held = [null, null, { root, w: byId[STUDENT_W[i]] }, null];
    story.students.push(b);
  });
  // things to find
  const foodM = new THREE.MeshStandardMaterial({ color: 0xd8a060, roughness: .7 }), waterM = new THREE.MeshStandardMaterial({ color: 0x5ab8ff, roughness: .2, metalness: .1, transparent: true, opacity: .85 });
  const ICOL = { f: 0xffd080, w: 0x80d0ff, kit: 0xff8a8a, light: 0xffe9a0, radio: 0x9aff9a, note: 0xffb0e0, shoe: 0xffffff, tag: 0xffd166, fuse: 0xffc860 }, im = c => new THREE.MeshStandardMaterial({ color: c, roughness: .6 });
  const PARTS = { kit: [[.5, .32, .24, 0xe8e8e4, 0, .16, 0], [.2, .07, .25, 0xd02020, 0, .17, 0], [.07, .2, .25, 0xd02020, 0, .17, 0]], fuse: [[.12, .3, .12, 0xd8d0b8, 0, .2, 0], [.16, .07, .16, 0xc08a3a, 0, .06, 0], [.16, .07, .16, 0xc08a3a, 0, .34, 0]], light: [[.12, .12, .42, 0x22262c, 0, .08, 0], [.18, .18, .1, 0xf2d02a, 0, .09, -.24]], radio: [[.2, .36, .1, 0x1c2024, 0, .18, 0], [.03, .28, .03, 0x9aa0a8, .06, .48, 0], [.13, .1, .11, 0x6aff9a, 0, .26, 0]], note: [[.34, .05, .44, 0xff8ac0, 0, .03, 0], [.3, .03, .4, 0xffffff, .01, .06, 0]], shoe: [[.16, .1, .38, 0xffffff, 0, .06, 0], [.17, .1, .12, 0xff7a8a, 0, .1, .12]], tag: [[.3, .03, .12, 0xf2d060, 0, .03, 0], [.2, .035, .04, 0x222222, 0, .032, 0]] };
  for (const beat in ITEMS) for (const [x, z, h, k, name, say] of ITEMS[beat]) {
    const g = new THREE.Group(); g.position.set(x, FY[BEATS[BI(beat)].f] + h, z); scene.add(g);
    if (k === 'f') { const m = new THREE.Mesh(new THREE.BoxGeometry(.55, .35, .4), foodM); m.position.y = .18; g.add(m); }
    else if (k === 'w') for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .32, 8), waterM); m.position.set((i % 2) * .16 - .08, .16, (i >> 1) * .16 - .08); g.add(m); }
    else for (const [a, b, c, col, px, py, pz] of PARTS[k]) { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), im(col)); m.position.set(px, py, pz); g.add(m); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: ICOL[k], transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(1.2); glow.position.y = .3; g.add(glow);
    story.items.push({ g, k, got: false, beat, name, say, col: ICOL[k] });
  }
  for (const e of allEnts()) { e.kills = 0; e.deaths = 0; }
  story.save = BI(localStorage.getItem('bd_story') || ''); warmShaders(); startStage(0, true);
  setHudMode(); $('inf').hidden = false; $('stObj').hidden = false;
  S.portal(); lock();
}
// the fusion: a hulking body with more bodies grown into it, and a glowing core behind a cage of ribs
function buildFusion(b) {
  const root = new THREE.Group(); b.g.add(root); b.fx = { root }; 
  const arms = b.fx.arms = [];
  // the heart, in a cavity behind a cage of ribs that swings open while it rests
  const coreM = new THREE.MeshStandardMaterial({ color: 0x8a1410, emissive: 0xff2a10, emissiveIntensity: 1.2, roughness: .22 }), hg = new THREE.BoxGeometry(.2, .22, .16);
  const core = new THREE.Mesh(hg, coreM); core.position.set(0, 1.12, -.25); root.add(core); core.rotation.z = .3;
  for (const [x, y, r] of [[.03, .14, .03], [-.05, .13, .022], [.07, .09, .018]]) { const t = new THREE.Mesh(new THREE.BoxGeometry(r * 2, .1, r * 2), coreM); t.position.set(x, y, 0); t.rotation.z = -x * 6; core.add(t); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0xff4020, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(.8); core.add(glow);
  const FM = fusionMats();
  const ribs = []; for (let i = 0; i < 8; i++) { const side = i < 4 ? 1 : -1, g = new THREE.Group(); g.position.set(side * .2, 1.0 + (i % 4) * .085, -.2); for (const [w, d, x, z] of [[.035, .2, 0, -.06], [.17, .035, -side * .075, -.15]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(w, .035, d), FM.ivory); r.position.set(x, 0, z); r.castShadow = true; g.add(r); } root.add(g); ribs.push({ g, side }); }
  for (const l of b.legs) l.scale.set(1.2, 1, 1.25); b.head.scale.setScalar(1.15);
  Object.assign(b.fx, { core, coreM, glow, ribs, arms, blob: b.mass }); regalia(b, root, FM);
}
// what it is made of: the infected it swallowed. Their heads still snap, their arms still grab, tentacles feel around by themselves
let FMATS = null;
function fusionMats() { return FMATS || (FMATS = { ivory: new THREE.MeshStandardMaterial({ color: 0xd8caa0, roughness: .5 }), wet: new THREE.MeshStandardMaterial({ color: 0x5a1214, roughness: .25, emissive: 0x1c0204 }), dark: new THREE.MeshBasicMaterial({ color: 0x080405 }), meat: new THREE.MeshStandardMaterial({ color: 0x5c6a40, roughness: .6 }), lime: new THREE.MeshBasicMaterial({ color: 0xb4ff3c }), eye: new THREE.MeshBasicMaterial({ color: 0xe8f0b0 }) }); }
const EYES = [[.3, 1.5, -.27, .1], [.2, 1.6, -.22, .065], [.4, 1.52, -.16, .075], [-.24, 1.55, -.26, .085], [-.36, 1.44, -.22, .06], [.44, 1.1, -.24, .08], [.36, 1.02, -.3, .055], [-.42, .92, -.24, .095], [-.34, .82, -.28, .06], [.24, .98, -.33, .05], [-.2, .66, -.28, .07], [.5, 1.32, .06, .08], [-.5, 1.3, .1, .075], [.04, 1.66, -.2, .055], [-.12, 1.46, -.3, .05]];
const TENT = [ // x, y, z, turn round the body, lift, length of a joint, width
  [.42, 1.4, .22, -1.9, .75, .21, .2], [-.42, 1.4, .22, 1.9, .75, .21, .2], [.3, 1.55, .3, -2.6, 1.05, .22, .19], [-.3, 1.55, .3, 2.6, 1.05, .22, .19],
  [.46, .98, .14, -1.45, .2, .17, .17], [-.46, .98, .14, 1.45, .2, .17, .17], [.24, .74, -.12, -.5, -.35, .12, .13], [-.24, .74, -.12, .5, -.35, .12, .13], [0, 1.2, .46, 3.14, .5, .2, .22]], TN = 9;
const _nP = new V3(), _nQ = new THREE.Quaternion(), _nE = new THREE.Euler(0, 0, 0, 'YXZ'), _nS = new V3(), _nM = new THREE.Matrix4(), _nD = new V3(), _nR = new THREE.Quaternion(), _lU = new V3(0, 1, 0), _lA = new V3(), _lT = new V3(), _lG = new V3(), _lP = new V3(), _lE = new V3(), _nR3 = new V3();
function regalia(b, root, F) {
  const box = (p, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; }, grp = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const tent = new THREE.InstancedMesh(b.G.tent, b.mat, TENT.length * TN); tent.frustumCulled = false; tent.castShadow = true; root.add(tent);
  // heads of the others, each on a stump of neck
  const heads = [[.47, 1.62, .02, -.45, .15, .95, 0], [-.46, 1.58, -.02, .5, -.2, .9, 3], [.36, 1.3, -.34, -.3, .3, .8, 4], [-.3, 1.36, -.36, .25, -.35, .78, 6], [.5, .96, -.16, -.8, .5, .72, 1], [-.52, 1.06, -.12, .8, -.4, .76, 7], [.34, .6, -.22, -.5, 2.6, .68, 2], [.16, 1.56, .44, 3, .2, .85, 5]].map(([x, y, z, ry, rz, k, kind], i) => {
    const P = bodyParts(bodySpec(ZHUMAN[kind])), g = grp(root, x, y, z); g.rotation.set(-.1, ry, rz); g.scale.setScalar(k); const nk = new THREE.Mesh(b.G.neck, b.mat); nk.position.set(0, -.16, .05); g.add(nk); const h = grp(g, 0, 0, 0), m = new THREE.Mesh(P[8], b.mat); m.castShadow = true; h.add(m);
    const jaw = new THREE.Mesh(b.G.jaw, b.mat); jaw.position.set(0, -.12, -.02); h.add(jaw); return { g, h, jaw, ry, rz, k, grow: 1, ph: i * 1.9, t: 0 }; });
  // the arms of the others: sleeves, bare skin, whatever they came with
  for (const [x, y, z, rz, rx, kind, k] of [[.5, 1.5, .1, -.7, .5, 1, 1], [-.5, 1.46, .1, .7, .6, 3, 1], [.5, 1.2, .16, -1.5, -.4, 4, .9], [-.5, 1.18, .16, 1.5, -.3, 6, .9], [.3, .86, -.26, -.8, -1.6, 0, .8], [-.34, .9, -.24, .8, -1.5, 5, .8], [.16, 1.62, .3, -.25, .9, 2, 1], [-.14, 1.6, .32, .3, 1.1, 7, 1]]) {
    const P = bodyParts(bodySpec(ZHUMAN[kind])), L = x < 0 ? 12 : 9, g = grp(root, x, y, z); g.rotation.set(rx, 0, rz); const f = grp(g, 0, .33 * k, 0), up = new THREE.Mesh(P[L], b.mat), fo = new THREE.Mesh(P[L + 1], b.mat), h = new THREE.Mesh(P[L + 2], b.mat); up.scale.set(.85 * k, .33 * k, .85 * k); fo.scale.set(.85 * k, .33 * k, .85 * k); h.position.y = .34 * k; h.rotation.x = Math.PI / 2; h.scale.setScalar(.95 * k); f.add(fo, h); g.add(up); for (const m of [up, fo]) m.castShadow = true; b.fx.arms.push({ g, f, rx }); }
  // its own face: a jaw that opens too far, teeth, a tongue
  const jaw = grp(b.head, 0, -.1, .04); box(jaw, .27, .08, .27, F.meat, 0, -.06, -.12); box(jaw, .22, .04, .22, F.wet, 0, -.02, -.12); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) box(jaw, .026, .06 + (i % 2) * .035, .026, F.ivory, (i - 2.5) * .042, .02, -.235 + r * .08); mergeStatic(jaw);
  const maw = grp(b.head, 0, -.1, -.12); box(maw, .22, .1, .05, F.dark, 0, 0, .02); for (let i = 0; i < 6; i++) box(maw, .028, .09 - (i % 2) * .035, .028, F.ivory, (i - 2.5) * .044, .035, -.045); mergeStatic(maw);
  const tongue = []; { let p = grp(b.head, 0, -.13, -.12); for (let i = 0; i < 6; i++) { box(p, .075 - i * .009, .03, .1, F.wet, 0, 0, -.045); tongue.push(p); if (i < 5) p = grp(p, 0, 0, -.088); } }
  // light the rot gives off: a haze behind it and lamps of slime in the meat
  const sp = (x, y, z, k, o) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0x9dff2e, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.setScalar(k); m.position.set(x, y, z); root.add(m); return m; };
  const slime = grp(root, 0, 0, 0), aura = sp(0, 1.35, .5, 3, .3), lamps = [[.44, 1.42, -.24], [-.46, 1.24, -.22], [.34, .82, -.3], [-.2, 1.62, -.2], [.1, 1.5, .55]].map(([x, y, z]) => { for (let i = 0; i < 4; i++) box(slime, .07, .07, .07, F.lime, x + (i % 2 - .5) * .09, y + ((i >> 1) - .5) * .09, z + .03 * (i % 3), i, i * 2, 0); return sp(x, y, z - .05, .55, .6); });
  mergeStatic(slime);
  // legs of bone out of its back, a second mouth down the belly, eyes wherever there was room, a neck that is too long
  const limb = new THREE.InstancedMesh(new THREE.CylinderGeometry(.5, .28, 1, 5), F.ivory, 18); limb.frustumCulled = false; limb.castShadow = true; b.g.add(limb);
  const gut = grp(root, 0, .76, -.31), flaps = [-1, 1].map(s => { const f = grp(gut, s * .015, 0, 0); box(f, .1, .44, .07, F.wet, s * .05, 0, 0); box(f, .05, .4, .05, F.meat, s * .11, 0, -.01); for (let i = 0; i < 7; i++) box(f, .085 + (i % 2) * .03, .022, .022, F.ivory, -s * .005, -.18 + i * .06, -.05, 0, 0, s * rand(-.2, .2)); mergeStatic(f); return { f, s }; }); box(gut, .16, .4, .02, F.dark, 0, 0, .03);
  const eg = new THREE.BoxGeometry(1, 1, 1), eyeB = new THREE.InstancedMesh(eg, F.eye, EYES.length), eyeP = new THREE.InstancedMesh(eg, F.dark, EYES.length); eyeB.frustumCulled = eyeP.frustumCulled = false; root.add(eyeB, eyeP);
  for (let i = 0; i < 3; i++) { const n = new THREE.Mesh(b.G.neck, b.mat); n.position.set(Math.sin(i * 2) * .02, -.2 - i * .11, .05 + i * .02); n.scale.set(.85 - i * .06, .7, .85 - i * .06); b.head.add(n); }
  Object.assign(b.fx, { tent, heads, jaw, tongue, aura, lamps, limb, flaps, eyeB, eyeP }); root.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
}
function regaliaAnim(b, k, dt) {
  const f = b.fx, t = now + b.seed * 3, rage = (b.phase || 1) - 1, open = f.open = damp(f.open || 0, b.atk > 0 || k > .3 || b.trans > 0 ? 1 : .22 + .16 * Math.sin(t * 1.3) + (Math.sin(t * 9) > .93 ? .3 : 0), 9, dt);
  f.jaw.rotation.x = open * .95; f.jaw.position.y = -.1 - open * .07; f.tongue.forEach((g, i) => { g.rotation.x = i ? -.28 * open + Math.sin(t * 5 - i * .9) * .22 : -.25 - open * .3; g.rotation.y = Math.sin(t * 3.1 - i * .8) * .16; }); f.tongue[0].scale.z = .5 + open * .9;
  // a neck too long for it, and a head that snaps from one angle to the next
  if ((f.snapT = (f.snapT || 0) - dt) <= 0) { f.snapT = Math.random() < .35 ? rand(.05, .16) : rand(.5, 1.7); f.snapA = rand(-.75, .75); } f.snap = damp(f.snap || 0, f.snapA, 24, dt); b.head.rotation.z += f.snap; _nD.set(0, .2, -.1).applyEuler(b.torso.rotation); b.head.position.add(_nD);
  const L = f.lean || 0; f.reach = damp(f.reach || 0, f.reachT || 0, 10, dt); const rt = f.root, th = -1.12 * L; rt.rotation.x = th; rt.position.set(0, .82 - Math.cos(th) * .82, -Math.sin(th) * .82);
  for (const q of f.flaps) q.f.rotation.y = -q.s * (.15 + open * .75 + Math.sin(t * 6) * .08);
  _nM.identity(); for (let i = 0; i < EYES.length; i++) { const [x, y, z, s] = EYES[i], bl = Math.sin(t * .9 + i * 2.3) > .965 ? .12 : 1, g = Math.floor(t * 1.3 + i * .37), dx = Math.sin(g * 12.9 + i) * .22, dy = Math.cos(g * 7.7 + i * 3) * .2, w = s * (1 + .1 * Math.sin(t * 5 + i)); _nQ.identity(); f.eyeB.setMatrixAt(i, _nM.compose(_nP.set(x, y, z), _nQ, _nS.set(w, w * bl, w))); f.eyeP.setMatrixAt(i, _nM.compose(_nP.set(x + dx * s, y + dy * s, z - w * .42), _nQ, _nS.set(w * .42, w * .5 * bl, w * .3))); } f.eyeB.instanceMatrix.needsUpdate = f.eyeP.instanceMatrix.needsUpdate = true;
  { let n = 0; const run = b.quadT === 2 ? 1 : 0, bone = (p, q, w) => { _nD.subVectors(q, p); const len = _nD.length() || .01; _nQ.setFromUnitVectors(_lU, _nD.multiplyScalar(-1 / len)); _nP.addVectors(p, q).multiplyScalar(.5); f.limb.setMatrixAt(n++, _nM.compose(_nP, _nQ, _nS.set(w, len, w))); };
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, r = i >> 1, w = t * 2.1 + i * 1.3, g = b.walk * .5 + r * 2.1 + (s > 0 ? Math.PI : 0), ay = 1.42 - r * .2, az = .26, cy = Math.cos(th), sy = Math.sin(th); _lA.set(s * (.22 + r * .04), .82 + (ay - .82) * cy - az * sy, (ay - .82) * sy + az * cy);
      _lT.set(s * (1.15 + r * .12 + Math.sin(w) * .1), 1.25 - r * .42 + Math.sin(w * 1.3) * .14 + open * .25, -.35 + r * .42 + Math.cos(w) * .12); _lG.set(s * (.95 + r * .12), .02 + Math.max(0, Math.sin(g)) * .4 * run, -.95 + r * .75 - Math.cos(g) * .35 * run); _lT.lerp(_lG, L);
      ik2(_lA, _lT, .82, .95, _lP.set(s * .7, 1, .25).normalize(), _lE); bone(_lA, _lE, .11); bone(_lE, _lT, .08); _lG.copy(_lT).add(_nR3.set(-s * .1, -.2, -.05)); bone(_lT, _lG, .05); } f.limb.instanceMatrix.needsUpdate = true; }
  for (const h of f.heads) { if (h.grow < 1) { h.grow = Math.min(1, h.grow + dt / 6); h.g.scale.setScalar(Math.max(.001, h.k * clamp(h.grow, 0, 1))); } const w = t * 1.7 + h.ph, bite = Math.max(0, Math.sin(w * 2.3 + Math.sin(w) * 2)); h.h.rotation.set(Math.sin(w) * .18 + open * .15, Math.sin(w * .63) * .4, Math.sin(w * 1.21) * .2); h.jaw.rotation.x = .1 + bite * (.45 + open * .3); }
  const T = f.tent, sp = 1.5 + rage * .5, whip = open * .5; // the tentacles: each joint lags the one before it, so a wave runs out to the tip
  for (let i = 0; i < TENT.length; i++) { const [x, y, z, turn, lift, len, wd] = TENT[i], ph = i * 1.7, rc = f.reach, ln = len * (1 + rc * 1.1); _nP.set(x, y, z); _nQ.setFromEuler(_nE.set(-(Math.PI / 2 - lerp(lift, -.12, rc)), turn, 0));
    for (let j = 0; j < TN; j++) { const q = j / (TN - 1), a = t * sp + ph - j * .62; _nR.setFromEuler(_nE.set(Math.sin(a) * (.1 + q * .22) - (lift > 0 ? .13 : -.1) * (1 - whip) * (1 - rc) + whip * .16 * Math.sin(a * 2.1), 0, Math.cos(a * .83) * (.08 + q * .24))); _nQ.multiply(_nR); const w = wd * (1 - q * .74) * (1 + Math.sin(t * 4 - j * .9 + ph) * .06); _nM.compose(_nP, _nQ, _nS.set(w, ln, w)); T.setMatrixAt(i * TN + j, _nM); _nP.addScaledVector(_nD.set(0, 1, 0).applyQuaternion(_nQ), ln); } }
  T.instanceMatrix.needsUpdate = true;
  f.aura.material.opacity = .2 + rage * .1 + Math.sin(t * 4) * .06; f.aura.scale.setScalar(2.8 + rage * .4 + k * .5); f.lamps.forEach((l, i) => { const g = .5 + .5 * Math.sin(t * 3.3 + i * 1.6); l.material.opacity = .35 + g * .45; l.scale.setScalar(.4 + g * .22 + rage * .08); });
  if (b.g.visible && b.alive && Math.random() < dt * 9) { const a = rand(0, TAU); spark(new V3(b.pos.x + Math.cos(a) * 1.1, b.pos.y + rand(1.4, 3.4), b.pos.z + Math.sin(a) * 1.1), new V3(rand(-.4, .4), rand(-.6, .3), rand(-.4, .4)), 0xa6ff2e, .9, 2.5); }
}
function stripKit(b) { for (const h of b.held || []) if (h) b.arms.remove(h.root); b.kit = [null, null, null, null]; b.held = [null, null, null, null]; b.slot = 0; b.ammo = [0, 0, 0, 0]; }
function parkZombie(b) { b.alive = false; b.grab = null; b.tint = null; b.wallT = null; b.cling = null; dropCarrier(b); b.g.visible = false; b.pooled = true; b.tagOn = false; b.tag.style.display = 'none'; b.pos.set(0, -50, 0); b.vel.set(0, 0, 0); b.frozenT = 0; if (b.ice) b.ice.visible = false; b.burnT = 0; }
function spawnBoss(kind, at) {
  const b = story.bosses[kind], Z = ZK[kind]; b.zk = Z; b.zkind = kind;
  reviveBot(b); stripKit(b); b.pooled = false; b.name = Z.name; b.maxHp = b.hp = Z.hp; b.hs = Z.scale; b.r = kind === 'fusion' ? .7 : .42;
  b.g.scale.setScalar(Z.scale); b.spdMul = 1; b.atk = 0; b.atkCd = 1; b.losT = 0; b.tagTxt = ''; b.stunT = 0; b.slowT = 0; b.ph = 'chase'; b.phT = 0; b.cyc = 0; b.coreHit = false; b.amb = 0; b.bangT = 0; b.wreck = null; b.noIce = kind === 'fusion'; if (kind === 'fusion') { for (const q of b.bits || []) scene.remove(q.g); Object.assign(b, { phase: 1, trans: 0, fin: false, sink: 0, spT: 0, acT: 0, boomed: false, bits: [], smash: null, quadT: 0, quad: 0, spin: 0, stagT: 0, phK: 0, patN: 5, last1: '', last2: '', splitAt: 0, sideT: 5, air2: false, px: 1e9, pz: 1e9 }); for (const h of b.fx.heads) h.grow = 1; b.fx.reachT = b.fx.reach = 0; fuseBody(b, true); clearFinale(); }
  placeEnt(b, at, 0); b.g.visible = true; b.stageId = story.stage; story.boss = b; return b;
}
function doorPlan(i) {
  // doors: everything behind this beat is open, everything ahead is shut (a few are locked again behind you)
  const at = id => i - BI(id), O = (id, from = 0) => at(id) >= from ? 'o' : 'c';
  return { A: i >= 1 ? 's' : 'c', C: O('c', 1), B: O('coach'), stairA: at('coach') <= 0 ? 'o' : 'c', bc: O('bc'), aud: at('aud') > 0 ? 'o' : at('aud') === 0 ? 's' : 'c', back: O('aud', 1), stairB: at('aud') > 0 ? 'c' : 'o', lib: at('lib') === 0 ? 'o' : 'c', stairC: O('food', 1), lab: O('lab'), roof: 'c', bridge: at('bridge') >= 0 && at('fire') <= 0 ? 'o' : 'c', annex: at('annex') >= 0 ? 'o' : 'c', pool: at('pool') >= 0 ? 'o' : 'c', med: at('med') >= 0 ? 'o' : 'c' };
}
function startStage(i, first) {
  const si = storyInfo(), st = BEATS[i], G = si.G;
  story.FF = null; story.ffT = 0;
  story.stage = i; story.phase = 'intro'; story.t = 0; story.kills = 0; story.spawned = 0; story.spawnT = 1.5; story.prog = 0; story.brutes = 0; story.failT = 0;
  story.cut = null; $('cutBars').classList.remove('on'); $('hud').style.opacity = '';
  for (const z of story.pool) parkZombie(z); for (const s of story.students) { s.grab = null; s.tagTxt = ''; } story.grab = null; while (chunks.length) dropOne(0); for (const k in story.bosses) parkZombie(story.bosses[k]); story.boss = null; clearAcid(); clearFinale(); story.ride = null; clearActors(); story.worker = null;
  const want = doorPlan(i);
  for (const k in G) { const g = G[k], w = want[k]; g.close(); if (w === 'o') { g.open(); g.k = 1; g.snap(); } else if (w === 's') g.smash(); }
  for (const it of story.items) { it.got = i > BI(it.beat); it.g.visible = !it.got; }
  if (si.heli) si.heli.g.visible = false;
  clearWorldObjects();
  applyLoadout(); refill(WD); resetPlayerState(); player.hp = admMaxHp(); story.inf = 0; story.lastHit = -99;
  const ck = st.ck, cp = new V3(ck[0], FY[ck[1]] + .02, ck[2]);
  placeEnt(player, cp, ck[3]); player.yaw = ck[3]; player.pitch = 0; equip(0, true);
  story.students.forEach((b, k) => {
    reviveBot(b); b.maxHp = 100; b.hp = 100; b.kit = [null, null, byId[STUDENT_W[k]], null]; b.slot = 2; b.tag.style.display = '';
    const o = studentSlot(k, ck[3]); placeEnt(b, new V3(cp.x + o.x, cp.y, cp.z + o.z), ck[3]);
  });
  // whoever was gone when this chapter began stays gone
  story.lost = new Set(story.ck.l); story.turnedDead = new Set(story.ck.k); for (const s of story.students) { s.gone = false; if (story.lost.has(s.idx)) sendAway(s); }
  story.studentsAlive = story.students.filter(s => s.alive).length;
  updateHP(); updateAmmoUI(true); updateScoreUI();
  sayQ.length = 0; sayT = 0; $('stSub').classList.remove('on'); story.midSaid = false; story.lowSaid = false; story.infSaid = false;
  if (first) {
    story.phase = 'prologue'; S.music(null);
    const go = () => { if (story.on) { beginBeat(); lock(); } };
    if (story.save > 0) askResume(story.save, () => showPro(PROLOGUE, go)); else showPro(PROLOGUE, go);
  } else { beginBeat(true); bark(['…다시. 이번엔 침착하게.', '괜찮아, 아직 끝난 거 아니야.', '숨 쉬어. 할 수 있어.'][(Math.random() * 3) | 0]); }
}
// a long story: pick up at the chapter you reached last time
function askResume(i, fresh) {
  const el = $('storyEnd'); el.innerHTML = `<h2>이어서 할까요?</h2><div class="dim">지난번에 도착한 곳 · ${BEATS[i].name}</div><div class="row" style="justify-content:center;margin-top:14px"><button class="big" id="srGo">이어하기</button><button class="ghost" id="srNew">처음부터</button></div>`;
  el.hidden = false; game.paused = true; unlock(); const off = () => { el.hidden = true; game.paused = false; };
  $('srGo').onclick = () => { off(); story.ck = readLost(); if (story.ck.l.length > 3) story.ck = { l: [], k: [] }; startStage(i, false); lock(); }; $('srNew').onclick = () => { off(); fresh(); lock(); };
}
const waterAt = k => { const W = storyInfo().water; if (!W) return; W.k = k; W.m.position.y = lerp(W.y0, W.y1, k); W.m.visible = k < .99; };
// what a beat does when it begins (fresh start, retry or walking in)
function beginBeat(retry) {
  const i = story.stage, st = BEATS[i], si = storyInfo(), G = si.G;
  story.phase = 'intro'; story.t = 0; story.kills = 0; story.spawned = 0; story.spawnT = 1.5; story.prog = 0; story.brutes = 0; story.midSaid = false; story.lowSaid = false; story.worker = null; story.t = 0; story.waveT = 0; story.packN = 0; story.ffT = 0;
  if (!retry) { story.ck = { l: [...story.lost], k: [...story.turnedDead] }; story.fph = 1; story.rideCk = false; }
  if (i > 0) try { localStorage.setItem('bd_story', st.id); localStorage.setItem('bd_story_lost', JSON.stringify(story.ck)); } catch (e) { }
  story.evDone = new Set(); story.fallN = 0; story.rageT = 0; if (!st.dark) story.darkT = 0; packAt.length = 0; fireStop(); waterAt(i > BI('pool') ? 1 : 0);
  story.back = [...story.lost].filter(q => !story.turnedDead.has(q)); // the turned who were not put down follow you
  if (st.cut && !retry && st.cut !== 'fusion' && !story.cutSeen) { // the scene first, then the chapter
    story.phase = 'cut'; if (st.boss || st.type === 'chase') { const b = spawnBoss(st.boss || 'coach', st.boss ? bp(st, st.bossAt) : new V3(-2, 0, 1)); b.yaw = st.boss ? 0 : -Math.PI / 2; b.stunT = 1; }
    playScene(st.cut, () => { story.cutSeen = true; beginBeat(false); story.cutSeen = false; }); return;
  }
  if (!retry) message(st.name, st.obj, 2.4); else message(st.name, '체크포인트에서 다시 시작', 2.2);
  const intro = SCRIPT[st.id].intro;
  S.music(st.type === 'chase' || st.type === 'flee' ? 'chase' : st.type === 'boss' ? 'boss' : i >= 1 ? 'tension' : null); if (i >= BI('stairs') && i <= BI('fusion')) songPrep(A.ctx);
  if (st.breach) { story.phase = 'breach'; story.t = 0; G.A.close(); storySay(intro); return; }
  if (st.open && G[st.open]) { G[st.open].open(); }
  if (st.pre) for (let k = 0; k < st.pre; k++) { const z = spawnZombie(Math.random() < .3 ? 'runner' : 'walker', new V3(rand(17.5, 32.5), 0, rand(7.5, 18.5))); if (z) z.targetT = rand(.3, 1.2); }
  if (st.type === 'flee' || st.type === 'chase') fireStart(st); toppleAll(i > BI('coach'));
  if (st.type === 'chase') {
    const c = spawnBoss('coach', new V3(-2, 0, 1)); c.stunT = 1.1; c.yaw = -Math.PI / 2; S.roar(c.pos, 1); S.sting(); shake = Math.max(shake, .25);
    story.ambush = (si.ambush || []).map(a => ({ at: a[0], from: a[1], done: false }));
    for (const p of [[-20, -15], [-33, -38], [6, -43], [41, -62], [20, -73], [-32, -74]]) spawnZombie('walker', new V3(p[0], 0, p[1]));
  }
  if (st.type === 'work') { story.work = { at: new V3(st.at[0], FY[st.wf ?? st.f] + .02, st.at[1]), stop: 0, down: false }; story.work.FF = bfs([story.work.at]); pickWorker(st, true); }
  if (st.type === 'boss' && st.boss === 'pe') { const b = spawnBoss('pe', bp(st, st.bossAt)); b.stunT = 1; S.roar(b.pos, 1.3); }
  if (st.lock && G[st.lock]) G[st.lock].close(); if (!retry) gatherStudents(false);
  if (st.id === 'aud') G.aud.smash();
  if (st.cut === 'fusion') { story.phase = 'cut'; fusionCut(retry); return; }
  if (st.type === 'heli' && retry && story.rideCk) { boardHeli(true); return; }
  if (st.type === 'heli') { story.heliT = 0; storySay(intro); story.phase = 'fight'; S.music('heli'); return; }
  storySay(intro);
}
function fusionCut(retry) {
  const Y = FY[4], st = BEATS[BI('fusion')];
  S.music(null);
  for (const z of story.pool) if (z.alive) parkZombie(z);
  const b = spawnBoss('fusion', new V3(CLIMB.x0, Y - 7, 112)); b.cutRise = 1; b.yaw = Math.PI / 2; b.climbT = null;
  const go = () => { if (!story.on) return; b.cutRise = 0; placeEnt(b, bp(st, st.bossAt), Math.PI / 2); if (story.fph > 1) { b.phase = story.fph - 1; b.hp = 1; b.trans = 1; } story.phase = 'intro'; story.t = 0; S.music('fusion'); storySay(SCRIPT.fusion.intro); };
  if (retry) { go(); return; }
  playCut([
    { p: [-64.5, Y + 2.1, 90.5], p2: [-63.6, Y + 2, 91.5], look: [-50, Y + 1.3, 106], d: 2.6, say: [['지호', '…벽 쪽에서 무슨 소리야?']], fn: () => S.groan(new V3(-40, Y, 112), 2) },
    { p: [-42.6, Y + 2.35, 110.2], p2: [-42.2, Y + 2.3, 110.8], look: [-39.5, Y + 1.7, 111.6], look2: [-39.5, Y + 1.7, 112.1], d: 2.35, fov: 46, fn: () => { b.cutRise = 2; b.climbT = 0; b.climbZ = 112; } },
    { p: [-44, Y + 1.35, 110.4], p2: [-44.6, Y + 1.3, 110.2], look: [-39.5, Y + 2.2, 112], look2: [-39.6, Y + 3.3, 112], d: 3.05, fov: 50, say: [['하린', '저게… 사람이었던 거야?']] },
    { p: [-49.4, Y + .7, 109.6], p2: [-48.2, Y + .8, 110.4], look: () => new V3(b.pos.x, Math.max(Y, b.pos.y) + 2.5, b.pos.z), d: 3.6, fov: 48, say: [['서연', '가슴 쪽! 저게 심장이야!']] },
  ], go, { keep: true, face: () => new V3(-39.5, Y, 112) });
}
const reaches = (st, p) => { const F = story.FF && story.FF.z, G = mapInfo.grid; if (!F || !G || st.sp === ROOF_EDGE || st.pf != null) return true; const a = Math.floor(p.x) - G.X0, c = Math.floor(p.z) - G.Z0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (F[a + i + (c + j) * G.NX] < 32767) return true; return false; };
function zombieSpawnPoint() {
  const st = BEATS[story.stage], list = st.sp; if (list !== ROOF_EDGE && st.type !== 'boss' && Math.random() < .6) { const p = ringSpawn(st); if (p) return p; } let best = null, bs = -1;
  for (const a of list) { const p = bp(st, a); const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); if (d < 8 || !reaches(st, p)) continue; const sc = Math.random() * 10 + Math.min(d, 30) * .1; if (sc > bs) { bs = sc; best = p; } }
  return (best || bp(st, list[(Math.random() * list.length) | 0])).add(list === ROOF_EDGE ? new V3() : new V3(rand(-.8, .8), 0, rand(-.8, .8)));
}
// ---- packs: small groups that come from every side without a break, never standing on each other's heels ----
const packAt = [];
function packWave(n, o = {}) {
  const st = BEATS[story.stage], G = mapInfo.grid, F = story.FF && story.FF.p; if (!F) return 0;
  const y = o.y ?? FY[st.f], lo = o.lo ?? 22, hi = o.hi ?? 58, e = _gd.set(player.pos.x, player.pos.y + 1.5, player.pos.z).clone(), fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rad = Math.min(hi, 66), M = [];
  const lo_ = mapInfo.cells && mapInfo.cells.lo, ok = (x, z) => { if (lo_ && Math.abs(lo_[Math.floor(x) - G.X0 + (Math.floor(z) - G.Z0) * G.NX] - y) > .3) return false; const h = rayMap(_go.set(x, y + 1.2, z), DOWN, 1.6); return h && Math.abs(h.p.y - y) < .2 && !overlapAny(x, y + .3, z, .42, 1.4); };
  let sx = 0, sz = 0, sc = -1e9;
  for (let i = 0, good = 0; i < 240 && good < 7; i++) {
    const a = Math.floor(player.pos.x + rand(-rad, rad)) - G.X0, c = Math.floor(player.pos.z + rand(-rad, rad)) - G.Z0; if (a < 0 || c < 0 || a >= G.NX || c >= G.NZ) continue;
    const k = a + c * G.NX; if (G.cell[k] !== 1 || F[k] < lo || F[k] > hi) continue; const x = G.X0 + a + .5, z = G.Z0 + c + .5, dx = x - e.x, dz = z - e.z, D = Math.hypot(dx, dz), front = (dx * fx + dz * fz) / D;
    if (o.behind && front > -.1 || !ok(x, z)) continue; const d = _ln.set(dx, y + 1.2 - e.y, dz), L = d.length(); if (L < (o.behind ? 16 : 30) && !rayMap(e, d.multiplyScalar(1 / L), L)) continue;
    good++; let s = rand(0, 9); for (const q of packAt) s += Math.min(24, Math.hypot(q[0] - x, q[1] - z)) * .5; if (s > sc) { sc = s; sx = x; sz = z; }
  }
  if (sc < -1e8) return o.last ? 0 : packWave(n, { ...o, lo: 14, hi: 66, behind: false, last: true });
  packAt.push([sx, sz]); if (packAt.length > 2) packAt.shift();
  for (let i = 0; i < n * 14 && M.length < n; i++) {
    const r = rand(0, 3 + n * .45), t = rand(0, TAU), x = sx + Math.cos(t) * r, z = sz + Math.sin(t) * r, k = Math.floor(x) - G.X0 + (Math.floor(z) - G.Z0) * G.NX; if (!(G.cell[k] === 1 && F[k] >= Math.min(lo, 14) && F[k] < 32000) || M.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.7) || !ok(x, z)) continue;
    const b = spawnZombie(o.kind || (Math.random() < st.run ? 'runner' : 'walker'), new V3(x, y + .02, z), true); if (!b) break; b.yaw = Math.atan2(x - player.pos.x, z - player.pos.z); M.push([x, z]);
  }
  return M.length;
}
// ---- things that go wrong while a chapter runs (story.js: `ev`) ----
const liveZ = () => { let n = 0; for (const z of story.pool) if (z.alive) n++; return n; };
function evTick(st, pr) {
  if (!st.ev) return;
  st.ev.forEach((e, i) => { if (story.evDone.has(i) || (e[0] < 1 ? pr < e[0] : story.t < e[0])) return; if (story.grab && e[1] === 'grab') return; story.evDone.add(i); crisis(e[1], e[2]); });
}
function crisis(kind, n) {
  const st = BEATS[story.stage];
  if (kind === 'dark') { story.darkT = n || 12; S.spinDown && S.spinDown(); S.doorBang(player.pos, .8); message('정전', '', 1.6); bark(['불이 나갔어! 손전등 따라와!', '안 보여…! 소리 잘 들어!'][(Math.random() * 2) | 0]); }
  else if (kind === 'flank') { const m = packWave(n, { behind: true, lo: 15, hi: 40 }); if (m) { S.groan(null, 1.6); S.sting(); shake = Math.max(shake, .12); message('뒤쪽!', '', 1.3); bark(['뒤에서도 온다!', '뒤야! 뒤 봐!'][(Math.random() * 2) | 0]); } }
  else if (kind === 'grab') grabStart();
  else if (kind === 'fall') { story.fallN = n; story.fallT = 0; message('천장이 무너진다', '', 1.5); S.doorBreak(player.pos); shake = Math.max(shake, .3); }
  else if (kind === 'scream') { const z = specialZ('screamer'); if (z && !story.seenS) { story.seenS = true; message('비명형', '소리 지르기 전에 먼저 쏴라', 2.4); } }
  else if (kind === 'bomb') { let z = null; for (let i = 0; i < n; i++) z = specialZ('bomber') || z; if (z && !story.seenB) { story.seenB = true; message('폭발형', '멀리서 쏘면 주변까지 터진다', 2.4); } }
  else if (kind === 'rise') { S.whoosh(null, 1); S.groan(null, 1.5); for (let i = 0; i < n; i++) { const p = new V3(rand(-28.5, -11.5), FY[2] - 1.08, rand(59.5, 76.5)); if (spawnZombie(i % 3 ? 'walker' : 'runner', p, true)) burst(p.clone().add(new V3(0, .9, 0)), 14, new V3(0, 1, 0), 4, 0x9ad8ff, .6); } }
}
function specialZ(kind) { const p = BEATS[story.stage].sp === ROOF_EDGE ? null : packSpot(); const z = spawnZombie(kind, p || undefined, true); if (z) S.groan(z.pos, 1.7); return z; }
function packSpot() { const p = ringSpawn(BEATS[story.stage]); return p || zombieSpawnPoint(); }
// a student is held: they lose health until the ones holding them are down
function grabStart() {
  const al = story.students.filter(s => s.alive && s !== story.worker && s.hp > 45 && s.pos.distanceTo(player.pos) < 22 && s.onGround !== false); if (!al.length) return; const s = al[(Math.random() * al.length) | 0], Z = [];
  for (const a of [.6, -.6, Math.PI]) { if (Z.length > 1) break; const x = s.pos.x + Math.sin(s.yaw + a) * .85, z = s.pos.z + Math.cos(s.yaw + a) * .85; if (overlapAny(x, s.pos.y + .3, z, .35, 1.4)) continue; const b = spawnZombie('walker', new V3(x, s.pos.y + .02, z)); if (b) { b.hp = b.maxHp = Math.round(b.maxHp * 1.6); Z.push(b); } }
  if (!Z.length) return; for (const b of Z) b.grab = s; s.grab = Z; story.grab = s; s.tagTxt = '붙잡힘!'; const n = STUDENT_NAMES[s.idx]; message(`${n} 붙잡힘!`, '매달린 감염자를 떼어 내라', 2.4); S.sting(); S.groan(s.pos, 1.5); storySay([[n, '놔! 이거 놔!! 도와줘!']], true);
}
function grabTick(b, dt) { // the student's side of it
  if (!b.grab.some(z => z.alive && z.grab === b)) { b.grab = null; story.grab = null; b.tagTxt = ''; b.prot = 2; b.flee = false; b.prevHp = b.hp; storySay([[STUDENT_NAMES[b.idx], ['…살았다. 고마워.', '하아… 진짜 끝인 줄 알았어.'][(Math.random() * 2) | 0]]], true); return false; }
  const z = b.grab.find(q => q.alive); b.prot = .3; b.vel.x = b.vel.z = 0; b.vel.y -= 21 * dt; moveEntity(b, dt); b.lastHitT = now; b.hp -= 4.2 * dt; b.prevHp = b.hp; b.walk = 0; if (Math.random() < dt * 2) S.doorBang(b.pos, .3);
  animateBotBody(b, dt); b.pose = 'hurt'; personPose(b); b.torso.rotation.z = Math.sin(now * 13) * .12; if (b.hp <= 0) { for (const q of b.grab) q.grab = null; b.grab = null; story.grab = null; b.tagTxt = ''; killBot(b, '감염자', false, z); } return true;
}
function holdTick(b, dt) { // and the infected holding on
  const s = b.grab; if (!s.alive || !s.grab) { b.grab = null; return false; }
  b.vel.x = b.vel.z = 0; b.vel.y -= 21 * dt; moveEntity(b, dt); const ty = Math.atan2(-(s.pos.x - b.pos.x), -(s.pos.z - b.pos.z)); b.yaw = ty; b.g.position.copy(b.pos); animateBotBody(b, dt); b.torso.rotation.x -= .4; attachTop(b); b.arms.rotation.x = 0; const q = Math.sin(now * 11 + b.seed * 9) * .06; poseArms(b, .16, .05 + q, -.5, -.16, .02 - q, -.5); return true;
}
// 비명형: stops, throws its head back and calls a pack. 폭발형: runs at you and bursts, taking everyone round it along
function screamTick(b, dt, dist) {
  b.scT = (b.scT ?? 1.5) - dt; if (b.scW > 0) { b.scW -= dt; b.vel.x = b.vel.z = 0; const k = 1 - b.scW / 1.5; b.tint = [.5 * k + .2, .05, .7 * k + .2]; b.head.rotation.x = .7; if (Math.random() < dt * 20) spark(new V3(b.pos.x, b.pos.y + 1.7, b.pos.z), new V3(rand(-3, 3), rand(1, 4), rand(-3, 3)), 0xd07aff, .4, 0);
    if (b.scW <= 0) { b.scT = 10; b.tint = [.2, .02, .3]; S.roar(b.pos, .55); shake = Math.max(shake, .22); worldFlash(botChest(b), 0xb46bff, 10, .3, 16); ringPulse(b.pos, 9); story.rageT = 5; const st = BEATS[story.stage]; if (liveZ() < (st.max || 20) + 14 && st.sp !== ROOF_EDGE) packWave(8, { lo: 16, hi: 44 }); } return true; }
  if (b.scT <= 0 && dist < 26 && b.los) { b.scW = 1.5; S.groan(b.pos, .6); return true; } return false;
}
function ringPulse(p, r) { const m = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 48), new THREE.MeshBasicMaterial({ color: 0xc48aff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, p.y + .08, p.z); scene.add(m); story.rings.push({ m, t: 0, r }); }
function bombPop(b) {
  if (b.popped) return; b.popped = true; const c = botChest(b); if (b.alive) { b.alive = false; b.hp = 0; b.deathT = 0; onKill(null, b, '', false); }
  S.boom(c, .5); S.squelch(c); worldFlash(c, 0xd8ff3a, 30, .3, 14); burst(c, 60, null, 11, 0xc8ff3a, .7); for (let i = 0; i < 6; i++) puff(c, new V3(rand(-3, 3), rand(.5, 3), rand(-3, 3)), .5, 2.8, 1.1, .45, 0x7a9a3a); ringPulse(b.pos, 4.4); shake = Math.max(shake, clamp(.6 - c.distanceTo(player.pos) / 22, 0, .5));
  for (const z of story.pool) if (z.alive && z !== b && z.pos.distanceTo(b.pos) < 4.6) blastQ.push({ b: z, dm: 170, src: { name: '폭발형', awkEcho: true }, p: c, own: player, d: z.pos.distanceTo(b.pos) });
  if (player.alive && player.pos.distanceTo(b.pos) < 3.7) hurtPlayer(17, b.pos, false, '폭발형', null); for (const s of story.students) if (s.alive && s.pos.distanceTo(b.pos) < 3) hurt(s, 22, b, { name: '폭발형' });
}
// the ceiling: a red ring where a piece is about to land
const chunks = []; let chunkG = null, chunkM = null;
function dropChunk(x, y, z, wait = 1.15) {
  chunkG = chunkG || new THREE.BoxGeometry(1, .5, .9); chunkM = chunkM || new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 1 });
  const m = new THREE.Mesh(chunkG, chunkM), r = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.6, 36), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.set(x, y + .05, z); m.position.set(x, y + 4, z); m.visible = false; m.scale.setScalar(rand(.9, 1.5)); scene.add(m, r); chunks.push({ m, r, x, y, z, t: 0, w: wait });
}
function chunkTick(dt) {
  if (story.fallN > 0 && (story.fallT -= dt) <= 0) { story.fallT = rand(.25, .55); story.fallN--; const G = mapInfo.grid; for (let i = 0; i < 12; i++) { const near = i < 3 && story.fallN % 3 === 0, x = player.pos.x + (near ? player.vel.x * .5 : rand(-7, 7)), z = player.pos.z + (near ? player.vel.z * .5 : rand(-7, 7)); if (G.cell[Math.floor(x) - G.X0 + (Math.floor(z) - G.Z0) * G.NX] !== 1) continue; const h = rayMap(new V3(x, player.pos.y + 1, z), DOWN, 3); if (h) { dropChunk(x, h.p.y, z); break; } } }
  for (let i = chunks.length - 1; i >= 0; i--) {
    const c = chunks[i]; c.t += dt; c.r.material.opacity = .45 + Math.sin(c.t * 22) * .35; const k = (c.t - c.w + .3) / .3; if (k > 0 && !c.hit) { c.m.visible = true; c.m.position.y = c.y + 4 * (1 - Math.min(1, k * k)) + .2; c.m.rotation.set(k * 2, k, k * 1.4); }
    if (k >= 1 && !c.hit) { c.hit = true; const p = new V3(c.x, c.y + .3, c.z); S.doorBreak(p); shake = Math.max(shake, .18); burst(p, 20, new V3(0, 1, 0), 6, 0xb8a890, .6); for (let q = 0; q < 4; q++) puff(p, new V3(rand(-2, 2), rand(.4, 1.6), rand(-2, 2)), .5, 2.4, 1.1, .4, 0xa8a096); c.r.visible = false;
      if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 1.7 && Math.abs(player.pos.y - c.y) < 2) hurtPlayer(18, p, false, '낙석', null); for (const z of story.pool) if (z.alive && Math.hypot(z.pos.x - c.x, z.pos.z - c.z) < 1.8) damageBot(z, 220, false, { name: '낙석', awkEcho: true }, botChest(z), false, true); }
    if (c.t > c.w + 1.6) { c.m.position.y -= dt; if (c.t > c.w + 2.4) { dropOne(i); } }
  }
}
function dropOne(i) { const c = chunks[i]; scene.remove(c.m, c.r); c.r.geometry.dispose(); c.r.material.dispose(); chunks.splice(i, 1); }
// lights: 0 = as built, 1 = dark. Only numbers already in the shaders change, so it costs nothing
let dk = 0, dkBase = null;
function setDark(k) {
  const si = storyInfo(); if (!si || !si.lamps) return; if (!dkBase || dkBase.si !== si) dkBase = { si, h: hemi.intensity, s: sun.intensity, n: scene.fog.near, f: scene.fog.far, c: scene.fog.color.clone(), L: si.lamps.map(([m, p]) => [m[p], m[p].clone()]) };
  const B = dkBase; hemi.intensity = B.h * (1 - k * .975); sun.intensity = B.s * (1 - k * .97); scene.fog.near = lerp(B.n, 1, k); scene.fog.far = lerp(B.f, 25, k); scene.fog.color.copy(B.c).multiplyScalar(1 - k * .96); renderer.toneMappingExposure = 1 - k * .5; for (const [c, o] of B.L) c.copy(o).multiplyScalar(1 - k * .97);
}
function darkTick(dt) {
  const st = BEATS[story.stage]; if (story.darkT > 0 && !story.cut) story.darkT -= dt; const on = !story.cut && story.phase !== 'done' && (story.darkT > 0 || st.dark && story.phase !== 'move'), was = dk; dk = damp(dk, on ? 1 : 0, on ? 9 : 5, dt); if (dk < .01 && !on) dk = 0; if (on && Math.random() < dt * .5) dk *= .7;
  if (dk !== was) setDark(dk); if (!on && was > .5 && dk <= .5) S.beep(500, .1, .2);
}
function torch() { const f = flashLights[0]; f.t = 0; aimBasis(); const h = rayMap(_o, _f, 7), d = Math.max(.6, Math.min(5, (h ? h.t : 7) - 1)); f.l.position.copy(_o).addScaledVector(_f, d * .72); f.l.color.set(0xfff0d0); f.l.distance = 10; f.l.intensity = dk * (1.5 + d * 1.35); }
// ---- 불길: fire eats its way along the route behind you ----
let FIRE = null;
function firePath(st) { const P = st.path, L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, L, all: L[L.length - 1] }; }
function fireAt(q, s, o) { const { P, L } = q; let i = 1; while (i < P.length - 1 && L[i] < s) i++; const k = (s - L[i - 1]) / (L[i] - L[i - 1]), a = P[i - 1], b = P[i], n = L[i] - L[i - 1]; o.x = lerp(a[0], b[0], k); o.z = lerp(a[1], b[1], k); o.dx = (b[0] - a[0]) / n; o.dz = (b[1] - a[1]) / n; return o; }
function fireProg(q, p) { const { P, L } = q; let bd = 1e9, r = 0; for (let i = 1; i < P.length; i++) { const ax = P[i - 1][0], az = P[i - 1][1], bx = P[i][0] - ax, bz = P[i][1] - az, n = L[i] - L[i - 1], t = clamp(((p.x - ax) * bx + (p.z - az) * bz) / (n * n), 0, 1), d = Math.hypot(ax + bx * t - p.x, az + bz * t - p.z), s = L[i - 1] + t * n, w = d + Math.max(0, Math.abs(s - (q.pp || 0)) - 9) * .5; if (w < bd) { bd = w; r = s; } } return r; }
function fireStart(st) {
  fireStop(); FIRE = { ...firePath(st), s: -9, pp: 0, t: 0, dmg: 0, next: 12, bt: 1.5, o: {}, sp: [], st: [], chase: st.type === 'chase', ev: [38, 78, 118, 158, 196, 236, 278] }; const y = FY[st.f];
  if (FIRE.chase) for (const [x, z, k] of storyInfo().fires) for (let i = 0; i < 3; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame, color: i % 2 ? 0xff8a3a : 0xffc860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .8 })); m.center.set(.5, .08); m.position.set(x + rand(-.45, .45) * k, y, z + rand(-.45, .45) * k); scene.add(m); FIRE.st.push({ m, z: k * rand(.9, 1.4), p: rand(0, 9) }); }
  for (let i = 0; i < 72; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.flame, color: i % 3 ? 0xff8a3a : 0xffc860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); m.center.set(.5, .12); scene.add(m); FIRE.sp.push({ m, life: rand(-.8, 0), max: 1 }); }
  if (FIRE.chase) return;
  const c = new V3(st.path[0][0] + 5, y + 1.6, st.path[0][1]); S.boom(null, 1.2); S.doorBreak(c); shake = 1; worldFlash(c, 0xff9040, 90, .7, 40); burst(c, 90, null, 15, 0xff8030, 1); for (let i = 0; i < 12; i++) puff(c, new V3(rand(-6, 2), rand(1, 4), rand(-5, 5)), .8, 4, 1.4, .6, i % 2 ? 0xff7a30 : 0x2a2624); flashScreen('#ff8a3a');
}
function fireStop() { if (!FIRE) return; for (const q of [...FIRE.sp, ...FIRE.st]) { scene.remove(q.m); q.m.material.dispose(); } FIRE = null; }
function fireTick(st, dt, out) {
  const q = FIRE; if (!q) return; const y = FY[st.f], o = q.o; q.t += dt; q.pp = fireProg(q, player.pos);
  if (q.chase) { if (!out) q.s = Math.min(q.s + 12 * dt, Math.max(q.s, q.pp - 17)); } else if (!out) { const gap = q.pp - q.s; q.s += (gap > 28 ? 13 : gap > 14 ? 9.5 : 6.4) * (q.hold > 0 ? .3 : 1) * dt; q.hold = (q.hold || 0) - dt; q.s = Math.min(q.s, q.all - 6); }
  const front = Math.max(0, q.s);
  for (const f of q.sp) { f.life -= dt; if (f.life <= 0) { if (out) { f.m.visible = false; continue; } f.max = f.life = rand(.5, .95); fireAt(q, Math.max(0, front - Math.pow(Math.random(), 1.8) * 9), o); const w = rand(-2.9, 2.9); f.m.position.set(o.x - o.dz * w, y + rand(-.1, Math.random() < .3 ? 2.4 : .3), o.z + o.dx * w); f.sz = rand(2, 4); f.m.material.rotation = rand(-.25, .25); } const k = 1 - f.life / f.max; f.m.scale.set(f.sz * (.7 + k * .3), f.sz * (1 + k * .7), 1); f.m.material.opacity = Math.sin(Math.PI * Math.min(1, k * 1.15)) * .85; f.m.position.y += dt * 1.4; }
  for (const f of q.st) { const k = 1 + Math.sin(now * 9 + f.p) * .15 + Math.sin(now * 21 + f.p * 2) * .06, on = Math.abs(f.m.position.x - camera.position.x) + Math.abs(f.m.position.z - camera.position.z) < 75; f.m.visible = on; if (on) f.m.scale.set(f.z * (2 - k), f.z * 1.5 * k, 1); }
  if (out) return; fireAt(q, front, o); const L = flashLights[dk > .3 ? 1 : 0]; L.t = .12; L.max = .12; L.peak = 55 + Math.sin(now * 23) * 14; L.l.distance = 22; L.l.color.set(0xff7a2a); L.l.position.set(o.x, y + 1.8, o.z);
  if (Math.random() < dt * 14) puff(new V3(o.x + o.dx * 2 + rand(-2, 2), y + 3.2, o.z + o.dz * 2 + rand(-2, 2)), new V3(o.dx * 4, .2, o.dz * 4), 1, 3.4, 1.4, .5, 0x1c1816);
  if (Math.random() < dt * 5) burst(new V3(o.x, y + 1, o.z), 5, new V3(o.dx, .6, o.dz), 6, 0xffa040, .7, -1);
  if (q.chase) { chaseTick(q, y, dt); return; }
  q.bt -= dt; if (q.bt <= 0) { q.bt = rand(2.2, 3.6); S.boom(new V3(o.x, y + 1, o.z), .5); shake = Math.max(shake, .22); if (player.pos.distanceTo(new V3(o.x, y, o.z)) < 40) story.fallN = (story.fallN || 0) + 1; }
  // whoever it reaches burns
  q.dmg -= dt; if (q.dmg <= 0) { q.dmg = .5; if (q.pp < front - .3 && story.t > 1.5) { q.hold = 1.1; hurtPlayer(4, new V3(o.x, y, o.z), false, '불길', null); } for (const z of story.pool) if (z.alive && z.pos.distanceTo(player.pos) < 60 && fireProgZ(q, z.pos) < front - 1) damageByBot(z, 60, null, '불길'); }
  while (q.pp > q.next - 16 && q.next < q.all - 12) { fireAt(q, q.next, o); for (let i = 0; i < 3 && liveZ() < st.max; i++) { const w = rand(-2, 2), p = new V3(o.x - o.dz * w + o.dx * i * 1.5, y + .02, o.z + o.dx * w + o.dz * i * 1.5); if (!overlapAny(p.x, y + .3, p.z, .4, 1.4) && p.distanceTo(player.pos) > 7) spawnZombie(Math.random() < st.run ? 'runner' : 'walker', p); } q.next += 13; }
}
// ---- 김 선생: things blow up along the way, and whatever stands against the wall comes down in front of you ----
function chaseTick(q, y, dt) {
  if (q.ev.length && q.pp > q.ev[0]) { q.ev.shift(); fireAt(q, Math.min(q.all - 4, q.pp + 11), q.o); const w = Math.random() < .5 ? -2.6 : 2.6, c = new V3(q.o.x - q.o.dz * w, y + 1.6, q.o.z + q.o.dx * w); S.boom(c, .9); S.doorBreak(c); shake = Math.max(shake, .4); worldFlash(c, 0xff9040, 60, .5, 26); burst(c, 50, new V3(q.o.dz * Math.sign(w), .4, -q.o.dx * Math.sign(w)), 12, 0xff8030, .8); for (let i = 0; i < 8; i++) puff(c, new V3(rand(-4, 4), rand(.6, 3), rand(-4, 4)), .7, 3.4, 1.3, .55, i % 2 ? 0xff7a30 : 0x2a2624); story.fallN = (story.fallN || 0) + 1; }
}
const toppleAll = f => { for (const q of storyInfo().topples || []) { q.gone = f && !!q.wreck; q.set(f); q.hit = false; } for (const w of storyInfo().wrecks || []) wreckSet(w, f ? 3 : 0); SQ = null; };
// ---- the way is shut: cupboards from both walls come down on each other and leave a gap just wide enough to squeeze through ----
let SQ = null; const WOODS = [0xb08a58, 0x6e7f94, 0x8fa3b5, 0xd8cfc0, 0x5a4630], PAPER = [0xf2efe4, 0xe8e2cf, 0xc84a3a, 0x3f6fae];
function wreckSet(w, s) { w.s = s; w.g.visible = s === 2; w.g.position.set(w.x, 0, w.z); w.solid.off = false; const i = solids.indexOf(w.solid); if (s === 2) { w.solid.only = player; if (i < 0) solids.push(w.solid); } else if (i >= 0) solids.splice(i, 1); if (s === 3) for (const q of w.tp) { q.gone = true; q.hit = true; const j = solids.indexOf(q.down); if (j >= 0) solids.splice(j, 1); } }
function crash(c, big, wide = 1.5) { const p = new V3(c.x, .1, c.z); S.doorBreak(c); S.boom(c, big * .7); shake = Math.max(shake, big * clamp(1.25 - Math.hypot(player.pos.x - c.x, player.pos.z - c.z) / 26, .25, 1)); debris(p, 26 * big | 0, 6.5, .9, WOODS, .26, 0); debris(p, 24 * big | 0, 5, 1.3, PAPER, .15, 0); dust(p, 16 * big | 0, 4.5 * wide, 0x9a9288, 3.6); burst(p, 30, new V3(0, 1, 0), 7, 0xb8a890, .6); }
function wreckTick(dt, live) {
  const L = storyInfo().wrecks; if (!L) return; const c = story.bosses.coach, p = player.pos; let near = false;
  for (const w of L) {
    if (w.s === 3) continue; const al = (p.x - w.x) * w.dir, lat = Math.abs(p.z - w.z), cal = (c.pos.x - w.x) * w.dir, chased = c.alive && Math.abs(c.pos.z - w.z) < 3.5 && cal < 0;
    if (w.s === 0) { if (live && lat < 3.2 && al > -10.5 && al < -4) { w.s = 1; w.t = 0; for (const q of w.tp) { q.s = 1; q.t = 0; } S.doorBang({ x: w.x, y: 1.5, z: w.z }, 1.1); S.sting(); } continue; }
    if (w.s === 1) { w.t += dt; if (w.t < .85) continue; wreckSet(w, 2); w.bang = 2.3; crash(new V3(w.x, 1, w.z), 1.5, 1.4); if (al > -1.7 && al < 1.9) { p.x = w.x + (al > .4 ? 1.95 : -1.75) * w.dir; player.vel.x = 0; }
      if (al <= .4) { if (c.alive && c.pos.distanceTo(p) < 24) { c.stunT = Math.max(c.stunT, 2.1); c.atk = 0; crash(c.pos, .8); S.roar(c.pos, 1.3); } storySay([['지호', '길이 막혔어! 가운데 틈으로 비집고 들어가!']], true); } continue; }
    // the ones behind you slip through the same gap
    for (const s of story.students) if (s.alive && Math.abs(s.pos.x - w.x) < 2.4 && Math.abs(s.pos.z - w.z) < 3) s.pos.z = damp(s.pos.z, w.z, 9, dt);
    if (!SQ && live && player.alive && al < 0 && al > -3.4 && lat < 3) { near = true; w.near = true; }
    const thru = al > .9 || SQ && SQ.w === w;
    if (chased && thru && cal > -3.2) { // he cannot get his shoulders in: an arm comes through instead, then the whole pile goes
      c.wreck = w; if ((w.kn = (w.kn || 0) - dt) <= 0) { w.kn = rand(.3, .5); S.doorBang({ x: w.x, y: 1.2, z: w.z }, 1.2); shake = Math.max(shake, .4); w.g.position.set(w.x + rand(0, .09) * w.dir, 0, w.z + rand(-.05, .05)); debris(new V3(w.x, 1.2, w.z), 5, 4, .8, WOODS, .16, 0); if (Math.random() < .5) S.roar(c.pos, 1.2); }
      if (SQ && SQ.w === w) { if ((w.grab = (w.grab ?? .5) - dt) <= 0) { w.grab = 1; if (al < .8) { hurtPlayer(11, c.pos, false, '김 선생', c); SQ.k = Math.max(0, SQ.k - .05); S.zbite(null); hint('붙잡힌다! G 연타!', 1); } } }
      else if ((w.bang -= dt) <= 0) { wreckSet(w, 3); c.wreck = null; c.stunT = .35; crash(new V3(w.x, 1, w.z), 1.6, 1.8); S.roar(c.pos, 1.6); S.sting(); }
    } else if (c.wreck === w) c.wreck = null;
  }
  if (SQ) {
    const w = SQ.w; if (!live || !player.alive || w.s !== 2) { w.solid.off = false; SQ = null; usePrompt(false); return; }
    SQ.k += dt * .27; const k = Math.min(1, SQ.k), st = Math.sin(SQ.k * 26); p.x = w.x + lerp(-1.75, 1.95, k) * w.dir; p.z = damp(p.z, w.z + st * .05, 10, dt); player.vel.set(0, 0, 0); if (FIRE) FIRE.hold = Math.max(FIRE.hold || 0, .25);
    shake = Math.max(shake, .16 + .1 * Math.abs(st)); if ((SQ.snd -= dt) <= 0) { SQ.snd = rand(.35, .6); S.heartbeat(); S.click(rand(180, 420), .5, .16, 0, w.solid.min); debris(new V3(w.x, 1.8, w.z), 3, 2, .3, PAPER, .12, 0); }
    usePrompt(true, '빨리! 연타', `비집고 들어가는 중 ${Math.round(k * 100)}%`); if (k >= 1) { SQ = null; w.solid.off = false; usePrompt(false); S.whoosh(null, .6); player.vel.x = 6 * w.dir; }
  } else if (near) usePrompt(true, '비집고 들어가기', '좁은 틈'); else for (const w of L) if (w.near) { w.near = false; usePrompt(false); }
}
function squeeze() { const L = story.on && storyInfo() && storyInfo().wrecks; if (!L) return false; if (SQ) { SQ.k += .045; S.click(rand(300, 600), .4, .08); return true; } const w = L.find(w => w.s === 2 && w.near); if (!w) return false; SQ = { w, k: 0, snd: 0 }; w.near = false; w.solid.off = true; w.grab = .7; stopSaw(); stopFlame(); stopSpin(); return true; }
function toppleTick(dt, live) {
  for (const q of storyInfo().topples || []) {
    q.g.visible = !q.gone && camera.position.y < 4.4 && Math.abs(q.c.x - camera.position.x) + Math.abs(q.c.z - camera.position.z) < 85;
    if (q.s === 0) { if (live && !q.wreck && Math.hypot(player.pos.x - q.c.x, player.pos.z - q.c.z) < 10.5) { q.s = 1; q.t = 0; S.doorBang({ x: q.c.x, y: 1.5, z: q.c.z }, .7); } }
    else if (q.s === 1) {
      q.t += dt / .85; const k = Math.min(1, q.t); q.g.rotation.x = Math.PI / 2 * k * k * k + Math.sin(q.t * 40) * .02 * (1 - k); if (k < 1) continue;
      const D = q.down, p = player.pos, on = p.y < .5 && p.x > D.min.x - .35 && p.x < D.max.x + .35 && p.z > D.min.z - .35 && p.z < D.max.z + .35;
      if (!q.hit) { q.hit = true; if (!q.wreck) crash(q.c, 1); if (on && !q.wreck) hurtPlayer(9, q.c, false, '가구', null); }
      if (on && !q.wreck) { const dx = p.x - q.c.x, dz = p.z - q.c.z; if (Math.abs(dx) / (D.max.x - D.min.x) > Math.abs(dz) / (D.max.z - D.min.z)) player.vel.x = Math.sign(dx) * 9; else player.vel.z = Math.sign(dz) * 9; continue; } // out from under it first, then it is solid
      q.hit = false; q.set(true);
    }
  }
}
const fireProgZ = (q, p) => { const pp = q.pp; q.pp = Math.max(0, q.s); const r = fireProg(q, p); q.pp = pp; return r; };
const DOWN = new V3(0, -1, 0);
function spawnZombie(kind, at, quiet) {
  const b = story.pool.find(z => z.pooled && !z.alive && !z.special && !!z.bruteModel === (kind === 'brute')); if (!b) return null;
  const Z = ZK[kind]; b.zk = Z; b.zkind = kind;
  const mk = kind !== 'brute' && BEATS[story.stage].mob || 1; b.mob = mk < 1 ? mk : 0; b.hurtT = -9;
  reviveBot(b); stripKit(b); b.pooled = false; b.name = Z.name; b.maxHp = b.hp = Math.round(Z.hp * (1 + story.stage * .0185) * mk); b.hs = Z.scale; b.r = .35 * Math.min(1.25, Z.scale);
  b.g.scale.setScalar(Z.scale * (kind === 'brute' ? 1 : rand(.94, 1.06))); b.spdMul = kind === 'brute' ? 1 : rand(.85, 1.15); b.gait = kind === 'walker' && Math.random() < .6 ? 1 : 2; b.wide = kind === 'brute' ? 1.3 : 1; if (b.mo) b.mo.fresh = true; b.atk = 0; b.atkCd = .5; b.losT = 0; b.groanT = rand(.5, 3); b.tagTxt = ''; b.lane = rand(-1, 1); b.lnT = 0; b.wallT = null; b.cling = null; b.carrier = false; b.grab = null; b.popped = false; b.scT = 1.5; b.scW = 0; b.tint = kind === 'screamer' ? [.2, .02, .3] : kind === 'bomber' ? [.24, .22, 0] : null;
  if (BEATS[story.stage].sp === ROOF_EDGE && !at) { roofClimb(b); b.g.visible = true; b.hp = b.maxHp = Math.round(b.maxHp * (kind === 'brute' ? .7 : .6)); b.stageId = story.stage; story.spawned++; return b; }
  const p = at || zombieSpawnPoint(); placeEnt(b, p, 0); b.g.visible = true;
  if (!quiet) puff(p.clone().add(new V3(0, .6, 0)), new V3(0, 1, 0), .6, 2.2, .9, .4, 0x2a3a22);
  b.stageId = story.stage; story.spawned++; return b;
}
// ---- flow field on the map grid (zombies route round walls and through doors) ----
// cells taken up by the doors that are shut on this floor: nobody walks through those
function shutCells(y) {
  const G = mapInfo.grid, out = []; if (!G) return out;
  for (const g of mapInfo.gates || []) if (!g.isOpen && Math.abs(g.y0 - y) < 1) for (let x = Math.floor(g.solid.min.x); x <= Math.floor(g.solid.max.x); x++) for (let z = Math.floor(g.solid.min.z); z <= Math.floor(g.solid.max.z); z++) { const a = x - G.X0, c = z - G.Z0; if (a >= 0 && c >= 0 && a < G.NX && c < G.NZ) out.push(a + c * G.NX); }
  return out;
}
// steps from the nearest source; `soft` makes the cells along a wall cost more, so a crowd fills the middle of a corridor first
let WALLD = null;
function wallCost(G) { // extra cost per cell: right beside a wall +3, one further +1
  if (WALLD && WALLD.G === G) return WALLD.c; const n = G.NX * G.NZ, c = new Uint8Array(n); for (let k = G.NX * 2; k < n - G.NX * 2; k++) { if (G.cell[k] !== 1) continue; let m = 0; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (G.cell[k + dx + dz * G.NX] !== 1) m = Math.max(m, Math.abs(dx) < 2 && Math.abs(dz) < 2 ? 3 : 1); c[k] = m; }
  WALLD = { G, c }; return c;
}
const QB = Array.from({ length: 8 }, () => []);
function softField(srcs, shut) {
  const G = mapInfo.grid, W = wallCost(G), n = G.NX * G.NZ, out = new Int16Array(n).fill(32767); for (const q of QB) q.length = 0; if (shut) for (const k of shut) out[k] = -1; let left = 0;
  for (const p of srcs) { const x = Math.floor(p.x) - G.X0, z = Math.floor(p.z) - G.Z0; if (x < 0 || z < 0 || x >= G.NX || z >= G.NZ) continue; const k = x + z * G.NX; if (out[k] !== 0) { out[k] = 0; QB[0].push(k); left++; } }
  for (let d = 0; left > 0; d++) {
    const q = QB[d & 7]; for (let i = 0; i < q.length; i++) {
      const k = q[i]; if (out[k] !== d) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const j = k + dx + dz * G.NX; if (j < 0 || j >= n || G.cell[j] !== 1) continue; const v = d + (dx && dz ? 3 : 2) + W[j]; if (out[j] <= v) continue;
        if (dx && dz && (G.cell[k + dx] !== 1 || G.cell[k + dz * G.NX] !== 1)) continue; out[j] = v; QB[v & 7].push(j); left++;
      }
    }
    left -= q.length; q.length = 0;
  }
  if (shut) for (const k of shut) if (out[k] < 0) out[k] = 32767; return out;
}
// someone up on a desk or a crate: the way to them ends on the floor beside it, on their side of any wall
const _ot = new V3(), _od = new V3();
function offTable(p) {
  const G = storyInfo().grid || mapInfo.grid, X = Math.floor(p.x), Z = Math.floor(p.z), at = (x, z) => x < G.X0 || z < G.Z0 || x >= G.X0 + G.NX || z >= G.Z0 + G.NZ ? 0 : G.cell[x - G.X0 + (z - G.Z0) * G.NX]; if (at(X, Z) === 1) return p;
  let best = null, any = null, bd = 1e9, ad = 1e9; _ot.set(p.x, p.y + 1.2, p.z);
  for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) { if (at(X + dx, Z + dz) !== 1) continue; const x = X + dx + .5, z = Z + dz + .5, d = Math.hypot(x - p.x, z - p.z); if (d < ad) { ad = d; any = [x, z]; } if (d >= bd || d < .01 || rayMap(_ot, _od.set((x - p.x) / d, 0, (z - p.z) / d), d)) continue; bd = d; best = [x, z]; }
  const c = best || any; return c ? new V3(c[0], p.y, c[1]) : p;
}
function bfs(srcs, shut) {
  const G = storyInfo().grid || mapInfo.grid, n = G.NX * G.NZ;
  const out = new Int16Array(n).fill(32767), q = new Int32Array(n); let qh = 0, qt = 0; if (shut) for (const k of shut) out[k] = -1;
  for (const p of srcs) { const x = Math.floor(p.x) - G.X0, z = Math.floor(p.z) - G.Z0; if (x < 0 || z < 0 || x >= G.NX || z >= G.NZ) continue; const k = x + z * G.NX; if (out[k] !== 0) { out[k] = 0; q[qt++] = k; } }
  while (qh < qt) {
    const k = q[qh++], d = out[k] + 1, x = k % G.NX;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const xx = x + dx; if (xx < 0 || xx >= G.NX) continue; const j = k + dx + dz * G.NX; if (j < 0 || j >= n || G.cell[j] !== 1 || out[j] <= d) continue;
      if (dx && dz && (G.cell[k + dx] !== 1 || G.cell[k + dz * G.NX] !== 1)) continue;
      out[j] = d; q[qt++] = j;
    }
  }
  if (shut) for (const k of shut) if (out[k] < 0) out[k] = 32767;
  return out;
}
// every infected keeps its own lane: it follows the way the field runs, but across the whole width of the corridor
const _ln = new V3(), _lp = new V3();
function flowLane(b, F, dt, out) {
  b.lnT = (b.lnT || 0) - dt; if (b.lnT > 0 && b.lnP) return b.lnOK ? out.copy(b.lnP) : flowNext(b.pos, F, out);
  b.lnT = .18 + Math.random() * .1; b.lnP = b.lnP || new V3(); b.lnOK = false;
  const G = mapInfo.grid, at = (x, z) => { const i = Math.floor(x) - G.X0, j = Math.floor(z) - G.Z0; return i >= 0 && j >= 0 && i < G.NX && j < G.NZ && G.cell[i + j * G.NX] === 1 && F[i + j * G.NX] < 32767; };
  _lp.copy(b.pos); let n = 0; for (; n < 6; n++) { if (!flowNext(_lp, F, _ln)) break; _lp.copy(_ln); } if (!n) return null;
  let dx = _lp.x - b.pos.x, dz = _lp.z - b.pos.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  const wide = s => { let w = 0; while (w < 6 && at(_lp.x - dz * s * (w + 1), _lp.z + dx * s * (w + 1))) w++; return w; };
  const l = b.lane || 0, r = wide(1), q = wide(-1), offC = (r - q) / 2 + l * Math.max(0, (r + q) / 2 - .35); // never right against the wall
  for (const k of [1, .5, .2]) {
    const tx = _lp.x - dz * offC * k, tz = _lp.z + dx * offC * k, D = Math.hypot(tx - b.pos.x, tz - b.pos.z); let ok = true;
    for (let d = .6; d < D && ok; d += .7) ok = at(b.pos.x + (tx - b.pos.x) * d / D, b.pos.z + (tz - b.pos.z) * d / D);
    if (ok) { b.lnP.set(tx, 0, tz); b.lnOK = true; return out.copy(b.lnP); }
  }
  return flowNext(b.pos, F, out);
}
// a place out of sight somewhere around the player, any direction they could walk in from
function ringSpawn(st) {
  const G = mapInfo.grid, F = story.FF && story.FF.p; if (!F || Math.abs(player.pos.y - FY[st.f]) > 1.5) return null;
  const lo = st.type === 'work' ? 20 : 15, e = _gd.set(player.pos.x, player.pos.y + 1.5, player.pos.z).clone(), fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(player.pos.x + rand(-32, 32)) + .5, z = Math.floor(player.pos.z + rand(-32, 32)) + .5, a = Math.floor(x) - G.X0, c = Math.floor(z) - G.Z0; if (a < 0 || c < 0 || a >= G.NX || c >= G.NZ) continue;
    const k = a + c * G.NX; if (G.cell[k] !== 1 || F[k] < lo || F[k] > 40 || mapInfo.cells && Math.abs(mapInfo.cells.lo[k] - FY[st.f]) > .3) continue; const y = FY[st.f], p = new V3(x, y + .02, z), h = rayMap(new V3(x, y + 1.2, z), new V3(0, -1, 0), 1.6);
    if (!h || Math.abs(h.p.y - y) > .2 || overlapAny(x, y + .3, z, .45, 1.4)) continue;
    const d = new V3(x - e.x, y + 1.2 - e.y, z - e.z), L = d.length(); d.multiplyScalar(1 / L); if (!rayMap(e, d, L) && (L < 24 || d.x * fx + d.z * fz > .2)) continue;
    return p;
  }
  return null;
}
function flowNext(pos, F, out) {
  const G = mapInfo.grid; if (!G || !F) return null;
  const x = Math.floor(pos.x) - G.X0, z = Math.floor(pos.z) - G.Z0; if (x < 1 || z < 1 || x >= G.NX - 1 || z >= G.NZ - 1) return null;
  const k = x + z * G.NX; let best = -1, bv = F[k];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const j = k + dx + dz * G.NX; if (G.cell[j] !== 1) continue; if (dx && dz && (G.cell[k + dx] !== 1 || G.cell[k + dz * G.NX] !== 1)) continue; if (F[j] < bv) { bv = F[j]; best = j; } }
  if (best < 0) return null;
  return out.set(G.X0 + (best % G.NX) + .5, 0, G.Z0 + Math.floor(best / G.NX) + .5);
}
function zTarget(b) {
  let best = null, bs = 1e9;
  const cand = [player, ...story.students];
  // at most two go for the student with the job; the rest come for whoever is guarding, and nobody touches one who is down
  let on = 0; if (story.worker) for (const z of story.pool) if (z !== b && z.alive && z.target === story.worker) on++;
  for (const e of cand) { if (!e.alive || (e === player && ADM.on && ADM.invis) || (e === story.worker && (story.work.down || on >= 2))) continue; const d = Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) * (e === player ? 1 : e === story.worker ? .9 : 1.1) + (e === b.target ? -1.5 : 0) + (e.flee ? 8 : 0); if (d < bs) { bs = d; best = e; } }
  return best;
}
const ZH = { head: new Array(1024).fill(null) }, zhKey = (x, z) => (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0 & 1023;
// once a tick: who stands where, and who is already biting whom (only so many can reach one person at a time)
function zombieIndex() { ZH.head.fill(null); player.bite = 0; for (const s of story.students) s.bite = 0; for (const b of story.pool) if (b.alive) { const k = zhKey(Math.floor(b.pos.x / 1.4), Math.floor(b.pos.z / 1.4)); b._zn = ZH.head[k]; ZH.head[k] = b; if (b.mob && b.target && (b.atk > 0 || b.atkCd > .35)) b.target.bite = (b.target.bite || 0) + 1; } }
const _zm = new V3(), _zg = new V3(), _zs = new V3();
function steerAround(b, mv) {
  _bv.set(b.pos.x, b.pos.y + .35, b.pos.z);
  const blk = rayMap(_bv, mv, .9);
  if (blk && Math.abs(blk.n.y) < .5) {
    const box = overlapAny(blk.p.x - blk.n.x * .05, b.pos.y + .3, blk.p.z - blk.n.z * .05, .01, .1), hgt = box ? box.max.y - b.pos.y : 9;
    if (hgt < 1.25 && b.onGround && b.jumpCd <= 0) { b.vel.y = 7.2; b.jumpCd = .9; }
    else { const side = _zs.set(-mv.z, 0, mv.x).multiplyScalar(b.seed > .5 ? 1 : -1); if (rayMap(_bv, side, .9)) side.negate(); mv.lerp(side, .8).normalize(); }
  }
}
function deadAnim(b, dt) { b.deathT += dt; goDown(b, dt); if (b.deathT > 2.5) b.g.visible = false; }
const Z_SWIPE = [[0, 0], [.42, -.7], [.8, 1], [1, .6]];
function updateZombie(b, dt) {
  if (!b.alive) { if (!b.pooled) { if (b.turned != null) story.turnedDead.add(b.turned); if (b.cling || b.wallT > -9 && b.wallT != null) { b.fallV = (b.fallV || 0) - 16 * dt; b.pos.y += b.fallV * dt; b.pos.x += (b.fallX || 0) * dt; } deadAnim(b, dt); if (b.deathT > 2.6) { b.fallV = 0; parkZombie(b); } } return; }
  if (b.bossKind) { updateBossZ(b, dt); return; }
  if (story.cut && !story.cut.live) { cutMove(b, dt); b.head.rotation.x = -.05; animateBotBody(b, dt); b.torso.rotation.x -= .3 + b.seed * .2; attachTop(b); b.arms.rotation.x = 0; const lg = b.pose === 'bang' ? Math.abs(Math.sin(now * 6 + b.seed * 9)) * .3 : 0; poseArms(b, .2, .02 + lg, -.45, -.18, -.1 + (b.pose === 'bang' ? .3 - lg : 0), -.42); return; }
  const Z = b.zk || ZK.walker, fight = game.state === 'fight';
  b.prot = 0; updateBurn(b, dt); if (!b.alive) return;
  if (b.grab && holdTick(b, dt)) return;
  if (b.cling) { clingTick(b, dt); return; } if (b.wallT != null) { wallTick(b, dt); return; } if (b.fx) fusionAnim(b, dt, 0);
  b.targetT -= dt; if (b.targetT <= 0 || !b.target || !b.target.alive) { b.targetT = .5; b.target = zTarget(b); }
  // shut in somewhere (a door closed on it, a corner it cannot leave): it comes in another way, so an area can always be finished
  if (b.stageId === story.stage && story.phase === 'fight' && !isRun(BEATS[story.stage]) && !(b.nb > 0) && (b.shutT = (b.shutT || 0) + dt) > 5) { const q = b.shutP || (b.shutP = new V3(0, 999, 0)); if (!b.los && b.pos.distanceTo(q) < 1.2 && b.target && b.pos.distanceTo(b.target.pos) > 5) { placeEnt(b, zombieSpawnPoint(), b.yaw); b.lnT = 0; } q.copy(b.pos); b.shutT = 0; }
  const t = b.target; let dist = 99; const mv = _zm.set(0, 0, 0);
  if (t && fight) {
    dist = Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z);
    b.losT -= dt; if (b.losT <= 0) { b.losT = .3 + Math.random() * .1; b.los = dist < 20 && canSee(b, t); }
    let gx = t.pos.x, gz = t.pos.z;
    b.laneT = (b.laneT || 0) - dt; if (b.laneT <= 0) { b.laneT = rand(4, 9); b.lane = rand(-1, 1); }
    if (!b.los && story.FF) { const n = flowLane(b, story.FF.z, dt, _zg); if (n) { gx = n.x; gz = n.z; } }
    else if (dist > 2.6) { const w = b.lane * Math.min(4.5, dist * .45) / dist, ox = gx - b.pos.x, oz = gz - b.pos.z; gx -= oz * w; gz += ox * w; } // close in from the sides, not in single file
    mv.set(gx - b.pos.x, 0, gz - b.pos.z); const L = mv.length(); if (L > .05) mv.multiplyScalar(1 / L);
    if (dist < Z.reach * .7) mv.multiplyScalar(.1);
  }
  { // room for each other: neighbours come out of a small hash grid; a pack stands shoulder to shoulder
    const R = b.mob ? 1.2 : 1.3, cx = Math.floor(b.pos.x / 1.4), cz = Math.floor(b.pos.z / 1.4); let nb = 0, ahead = 0;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let o = ZH.head[zhKey(cx + i, cz + j)]; o; o = o._zn) { if (o === b) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, dd = dx * dx + dz * dz; if (dd < R * R && dd > 1e-4 && Math.abs(o.pos.y - b.pos.y) < 1.8) { const q = Math.sqrt(dd), f = (R - q) * (b.mob ? 2.1 : 1.3) / q; mv.x += dx * f; mv.z += dz * f; nb++; if (dist > 3 && (dx * mv.x + dz * mv.z) < -.4 * q) ahead++; } }
    for (const o of [player, t]) if (o && o.alive && (o === player || t !== player)) { const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, dd = dx * dx + dz * dz; if (dd < 1 && dd > 1e-4 && Math.abs(o.pos.y - b.pos.y) < 1.8) { const q = Math.sqrt(dd), f = (1 - q) * 5 / q; mv.x += dx * f; mv.z += dz * f; } } // never standing inside anybody
    b.nb = nb; b.jam = damp(b.jam || 0, ahead ? 1 : 0, 5, dt);
  }
  if (mv.lengthSq() > 1e-3) { const ml = b.mob ? Math.min(1, mv.length()) : 1; mv.normalize(); if (!b.mob || !b.los || (b.stT = (b.stT || 0) - dt) <= 0) { b.stT = .1; steerAround(b, mv); } mv.multiplyScalar(ml); }
  if (b.zkind === 'screamer' && fight && t) { if (screamTick(b, dt, dist)) mv.set(0, 0, 0); else if (dist < 11 && b.los) mv.multiplyScalar(-.5); }
  else if (b.zkind === 'bomber' && t) { const h = .16 + Math.abs(Math.sin(now * (dist < 6 ? 16 : 6))) * .4; b.tint = [h, h * .9, 0]; if (dist < 1.9) { bombPop(b); return; } }
  // attack: wind up, then bite/swipe if still in reach
  b.atkCd -= dt;
  if (b.atk > 0) {
    b.atk -= dt; mv.multiplyScalar(.2);
    if (b.atk <= 0) {
      if (t && t.alive && Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) < Z.reach + .45 && Math.abs(t.pos.y - b.pos.y) < 1.6) {
        hurt(t, Z.dmg * (b.mob ? .5 : 1), b, { name: Z.name, melee: true, p: botChest(t) }); S.zbite(t === player ? null : t.pos);
        burst(botChest(t), 10, null, 4, 0x7a1010, .4);
        if (t === player) { shake = Math.max(shake, b.zkind === 'brute' ? .3 : .12); vmImpulse([0, -.02, .03, -.1, 0, .08]); }
        if (b.zkind === 'brute') { const f = new V3(t.pos.x - b.pos.x, 0, t.pos.z - b.pos.z).normalize(); t.vel.addScaledVector(f, 8); t.vel.y += 4; t.onGround = false; }
      }
      b.atkCd = Z.cd;
    }
  } else if (t && fight && dist < Z.reach && b.atkCd <= 0 && b.frozenT <= 0 && (!b.mob || (t.bite || 0) < (t === player ? 4 : 2))) { if (b.mob) t.bite++; b.atk = b.zkind === 'brute' ? .55 : .36; b.atkT0 = now; }
  const spd = Z.spd * (b.spdMul || 1) * (b.burnT > 0 ? .85 : 1) * rotSlow(b) * (story.rageT > 0 ? 1.22 : 1);
  const k = b.onGround ? 10 : 2;
  b.vel.x = damp(b.vel.x, mv.x * spd, k, dt); b.vel.z = damp(b.vel.z, mv.z * spd, k, dt); b.vel.y -= 21 * dt; b.jumpCd -= dt;
  moveEntity(b, dt);
  if (b.pos.y < -20 || !isFinite(b.pos.x + b.pos.z)) { parkZombie(b); return; }
  // look + body
  const fx = t ? t.pos.x - b.pos.x : b.vel.x, fz = t ? t.pos.z - b.pos.z : b.vel.z;
  if (Math.abs(fx) + Math.abs(fz) > .01) { const ty = Math.atan2(-fx, -fz); let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-7 * dt)); }
  b.groanT -= dt; if (b.groanT <= 0) { b.groanT = rand(6, 13); const dq = b.pos.distanceToSquared(player.pos); if (dq < 600 && now - (story.groanAt || 0) > .3) { story.groanAt = now; S.groan(b.pos, Z.scale); } }
  b.aimPitch = 0; b.head.rotation.x = -.05 + Math.sin(now * 3 + b.seed * 9) * .08; b.head.rotation.z = Math.sin(now * 1.7 + b.seed * 5) * .2 + (b.seed - .5) * .3;
  animateBotBody(b, dt);
  // hunched shamble, arms reaching out (and lunging on an attack)
  b.torso.rotation.x -= .3 + b.seed * .22 + Math.sin(now * 2 + b.seed) * .05; b.torso.rotation.z += Math.sin(b.walk) * .07; attachTop(b);
  // a swipe: the weight goes back first, then the whole trunk is thrown in
  const lg = b.atk > 0 ? kc(clamp(1 - b.atk / (b.zkind === 'brute' ? .55 : .36), 0, 1), Z_SWIPE, null)[0] : 0, sw = Math.sin(b.walk * .5) * .06, side = b.seed > .5 ? 1 : -1;
  if (lg) { b.torso.rotation.x -= lg * .28; b.torso.rotation.y += lg * .4 * side; attachTop(b); }
  b.arms.rotation.x = -lg * .3;
  botArm(b.armR, BSH_R, _bR.set(.18 + sw, -.02 - b.seed * .16 + lg * .12, -.44 - lg * .16), BPOLE_R); botArm(b.armL, BSH_L, _bL.set(-.16 - sw, -.2 + b.seed * .2 + lg * .12, -.42 - lg * .18), BPOLE_L);
}
// followers keep behind the player (two by two), out of the line of fire
function studentSlot(i, yaw) { const back = i < 2 ? 2.2 : 3.6, side = i % 2 ? 1.3 : -1.3, fx = -Math.sin(yaw), fz = -Math.cos(yaw); return { x: -fx * back + -fz * side, z: -fz * back + fx * side }; }
// where a hurt student runs: the open spot around them that is farthest from every infected, without losing the player
function fleeSpot(b, out, dt) {
  b.fleeT = (b.fleeT || 0) - dt;
  if (b.fleeT <= 0 || !b.fleeP) {
    b.fleeT = .3; b.fleeP = b.fleeP || new V3(); const G = mapInfo.grid; let bs = -1e9; b.fleeP.copy(b.pos);
    for (let i = 0; i <= 32; i++) {
      const a = (i % 16) / 16 * TAU, r = i === 32 ? 0 : i < 16 ? 3 : 6.5, x = b.pos.x + Math.sin(a) * r, z = b.pos.z + Math.cos(a) * r;
      if (r) { let ok = true; for (let q = 1; q <= r && ok; q += .9) { const cx = Math.floor(b.pos.x + Math.sin(a) * q) - G.X0, cz = Math.floor(b.pos.z + Math.cos(a) * q) - G.Z0; ok = cx > 0 && cz > 0 && cx < G.NX - 1 && cz < G.NZ - 1 && G.cell[cx + cz * G.NX] === 1; } if (!ok) continue; }
      let sc = 0; for (const o of [...story.pool, story.boss]) { if (!o || !o.alive || Math.abs(o.pos.y - b.pos.y) > 2.5) continue; const d = Math.hypot(o.pos.x - x, o.pos.z - z), m = Math.hypot(o.pos.x - (b.pos.x + x) / 2, o.pos.z - (b.pos.z + z) / 2); sc -= 10 / (d * d + .6) + 5 / (m * m + .6); }
      const dp = Math.hypot(player.pos.x - x, player.pos.z - z); sc -= Math.max(0, dp - 9) * .35; if (sc > bs) { bs = sc; b.fleeP.set(x, 0, z); }
    }
  }
  return out.copy(b.fleeP);
}
// the student with a job: walks to it, keeps both hands on it, never fights. Every hit makes them slip and costs progress;
// badly hurt they crouch and the work sinks back until they can go on.
function updateWorker(b, dt) {
  const st = BEATS[story.stage], W = story.work; b.prot = Math.max(0, b.prot - dt); updateBurn(b, dt); if (!b.alive) return;
  const lost = (b.prevHp ?? b.hp) - b.hp; b.prevHp = b.hp; b.flee = false; b.target = null; b.swing = -1;
  if (lost > .5) { b.lastHitT = now; W.stop = 1; b.prot = 1.2; /* a finished quarter is never lost */ const was = story.prog, k = .015 + lost * .0015; story.prog = Math.max(Math.floor(was * 4) / 4, was - k); W.hitT = now; const n = STUDENT_NAMES[b.idx];
    S.doorBang({ x: b.pos.x, y: b.pos.y + 1, z: b.pos.z }, .6); burst(new V3(b.pos.x, b.pos.y + 1.2, b.pos.z), 8, null, 3, 0xffc060, .3); if (was > .005) W.lostP = (now - (W.lostT || -9) < 1.2 ? W.lostP : 0) + (was - story.prog); W.lostT = now;
    if (now - (W.said || -99) > 6) { W.said = now; storySay([[n, ['아악! 놓쳤어, 밀린다!', '윽…! 다시 잡을게, 막아 줘!', '손이 미끄러졌어! 나 좀 봐 줘!'][(Math.random() * 3) | 0]]], true); } }
  if (now - (b.lastHitT || -99) > 2.2 && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + (W.down ? 14 : 9) * dt); if (W.down) b.prot = Math.max(b.prot, .3);
  if (!W.down && b.hp < 28) { W.down = true; hint(`${STUDENT_NAMES[b.idx]} 부상! 회복할 때까지 지켜라`, 2.4); } else if (W.down && b.hp > 55) W.down = false;
  const dx = W.at.x - b.pos.x, dz = W.at.z - b.pos.z, d = Math.hypot(dx, dz), there = d < .45 && Math.abs(W.at.y - b.pos.y) < 1.2; W.stop -= dt; W.on = there && W.stop <= 0 && !W.down;
  const mv = _zm.set(0, 0, 0);
  if (!there && !W.down) { let gx = W.at.x, gz = W.at.z; if (d > 1.6) { const n = flowNext(b.pos, W.FF, _zs); if (n) { gx = n.x; gz = n.z; } } mv.set(gx - b.pos.x, 0, gz - b.pos.z).normalize(); if (d > 1.6) steerAround(b, mv); }
  const spd = d < 1 ? 2.6 : 6.6; b.vel.x = damp(b.vel.x, mv.x * spd, 11, dt); b.vel.z = damp(b.vel.z, mv.z * spd, 11, dt); b.vel.y -= 21 * dt; b.jumpCd -= dt; moveEntity(b, dt);
  W.walkT = there ? 0 : (W.walkT || 0) + dt; if (W.walkT > 14) { W.walkT = 0; placeEnt(b, W.at.clone(), st.at[2]); }
  const ty = there ? st.at[2] : Math.atan2(-b.vel.x, -b.vel.z); let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-9 * dt));
  b.sprinting = !there; b.aimPitch = 0; b.head.rotation.x = 0; animateBotBody(b, dt); b.pose = W.down ? 'kneel' : W.on ? (st.shutter ? 'lift' : 'work') : ''; personPose(b);
  if (W.on) { W.snd = (W.snd || 0) - dt; if (W.snd <= 0) { W.snd = rand(.7, 1.3); S.click(rand(500, 1300), .25, .04, 0, b.pos); const f = new V3(b.pos.x - Math.sin(b.yaw) * .55, b.pos.y + (st.shutter ? 1.7 : 1.15), b.pos.z - Math.cos(b.yaw) * .55); for (let i = 0; i < 4; i++) spark(f, new V3(rand(-1.5, 1.5), rand(.5, 2.5), rand(-1.5, 1.5)), 0xffc860, .3, 6); } }
}
// nobody mixes anything until the door is shut; it holds for a while
function labDoor(W, dt) {
  const g = storyInfo().G.lab, w = story.worker, Y = FY[3], inside = e => e.pos.z < 45.6 && Math.abs(e.pos.y - Y) < 2 && Math.abs(e.pos.x + 89) < 16;
  if (!W.dk) { W.stop = Math.max(W.stop, .2); if (!inside(w) || !inside(player)) { if (inside(w) && !W.call && (W.call = 1)) storySay([['민준', '빨리 들어와! 문 잠글게!']], true); return; }
    for (const s of story.students) if (s.alive && s !== w && !inside(s)) placeEnt(s, new V3(-89 + rand(-1.5, 1.5), Y + .02, 44.2), 0);
    W.dk = 1; W.dt = 17; g.close(); S.door(g.c, false); S.doorBang(g.c, .8); storySay([['민준', '문 잠갔어. 창문도 이상 없고.'], ['서연', '환기구도 열었어. 이제 섞는다. 순서 틀리면 다 날아가니까 시간 좀 벌어 줘!']], true); }
  else if (W.dk === 1) { W.dt -= dt; if (W.dt > 12) return; g.jit = Math.min(.09, .015 + (12 - W.dt) * .006); if ((W.bk = (W.bk || 0) - dt) <= 0) { W.bk = rand(.35, .9) * (W.dt < 5 ? .6 : 1); S.doorBang(g.c, 1.3 - W.dt * .04); shake = Math.max(shake, .05); } if (W.dt < 5 && !W.warn && (W.warn = 1)) storySay([['지호', '문 못 버텨! 다들 준비해!']], true);
    if (W.dt <= 0) { W.dk = 2; g.smash(); S.doorBreak(g.c); S.sting(); shake = Math.max(shake, .6); burst(g.c, 50, new V3(0, 0, -1), 8, 0x7a5434, .7); debris(new V3(-89, Y + .8, 46.4), 26, 6, .8, WOODS, .24, Y); for (let k = 0; k < 5; k++) spawnZombie(k % 2 ? 'walker' : 'runner', new V3(-89 + rand(-1, 1), Y, 49 + k * .8)); } }
}
function pickWorker(st, first) {
  const al = story.students.filter(s => s.alive); if (!al.length) return; const b = first && story.students[st.who].alive ? story.students[st.who] : al[0];
  story.worker = b; b.prevHp = b.hp; b.lastHitT = -99; b.tagTxt = ''; story.work.stop = 0; story.work.down = false; story.work.walkT = 0;
  if (!first) { story.prog = Math.max(0, story.prog - .12); storySay([[STUDENT_NAMES[b.idx], '내가 이어서 할게! 계속 막아 줘!']], true); }
}
function updateStudent(b, dt) {
  if (!b.alive) {
    if (b.gone) return; deadAnim(b, dt); story.lost.add(b.idx);
    if (b.deathT > 2.1 && !story.cut && story.phase !== 'fail' && !story.ride) { const at = b.pos.clone(); sendAway(b); turnStudent(b.idx, at); const n = STUDENT_NAMES[b.idx], al = aliveStudentName(); message(`${n} 감염`, '더는 우리가 알던 친구가 아니다', 2.2); if (al) storySay([[al, `${n}… 변했어…`]], true); }
    return;
  }
  if (story.ride) { rideStudent(b, dt); return; }
  if (story.cut) { cutMove(b, dt); animateBotBody(b, dt); personPose(b); return; }
  if (b.grab && grabTick(b, dt)) return;
  if (story.worker === b && (story.phase === 'fight' || story.phase === 'intro')) { updateWorker(b, dt); return; }
  const chasing = isRun(BEATS[story.stage]) && story.phase === 'fight';
  const w = b.kit[2] || byId.fists, fight = game.state === 'fight';
  b.prot = Math.max(0, b.prot - dt); updateBurn(b, dt); if (!b.alive) return;
  if (b.hp < (b.prevHp ?? b.hp)) b.lastHitT = now; b.prevHp = b.hp;
  const moving = chasing || story.phase === 'move'; // the way on is open: run with the player, never stop for a fight
  if (now - (b.lastHitT || -99) > (b.flee ? 1.2 : 2.5) && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + (b.flee ? 14 : 8) * dt);
  // under half: turn and run from the infected; back in the fight at 80
  if (!b.flee && b.hp < b.maxHp * .5) { b.flee = true; b.target = null; b.targetT = 0; if (now - (story.fleeSay || -99) > 9 && !moving) { story.fleeSay = now; bark(['아파…! 잠깐 뒤로 빠질게요!', '못 버티겠어, 뒤로 갈게!', '나 좀 엄호해 줘!'][(Math.random() * 3) | 0]); } }
  else if (b.flee && b.hp >= b.maxHp * .8) { b.flee = false; b.targetT = 0; }
  // pick a zombie close to me or to the player
  b.targetT -= dt;
  if (b.targetT <= 0 || (b.target && !b.target.alive)) {
    b.targetT = .35; let best = null, bd = 1e9;
    for (const z of story.boss && story.boss.alive && story.boss.zkind !== 'coach' ? [...story.pool, story.boss] : story.pool) { if (!z.alive) continue; const d = z.pos.distanceTo(b.pos) * (z.grab ? .35 : 1), dp = z.pos.distanceTo(player.pos); // moving or hurt: only what blocks the way
      if (moving || b.flee ? d < w.range + .5 && d < bd : (d < 6 || dp < 6) && dp < 9.5 && d < bd) { bd = d; best = z; } }
    b.target = best;
  }
  const t = chasing ? null : b.target, engage = t && !moving && !b.flee && b.pos.distanceTo(player.pos) < 11, mv = _zm.set(0, 0, 0);
  let goal = null, stop = 0;
  if (engage && fight) { goal = t.pos; stop = Math.max(.9, w.range * .55); }
  else if (b.flee && !moving) { goal = fleeSpot(b, _zg, dt); stop = .5; }
  else { const o = studentSlot(b.idx, player.yaw); goal = _zg.set(player.pos.x + o.x, 0, player.pos.z + o.z); stop = .8; }
  const d = Math.hypot(goal.x - b.pos.x, goal.z - b.pos.z), dPl = b.pos.distanceTo(player.pos);
  if (d > stop) {
    let gx = goal.x, gz = goal.z;
    b.losT = (b.losT || 0) - dt; if (b.losT <= 0) { b.losT = .4; b.los = canSee(b, engage ? t : player); }
    if (!b.los && story.FF && (!b.flee || moving)) { const n = flowNext(b.pos, story.FF.p, _zs); if (n) { gx = n.x; gz = n.z; } }
    mv.set(gx - b.pos.x, 0, gz - b.pos.z).normalize();
  }
  for (const o of allEnts()) { if (o === b || !o.alive) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, dd = dx * dx + dz * dz; if (dd < .9 && dd > 1e-4) { const q = Math.sqrt(dd); mv.x += dx / q * (.95 - q) * 1.5; mv.z += dz / q * (.95 - q) * 1.5; } }
  if (mv.lengthSq() > 1e-3) { const ml = Math.min(1, mv.length()); mv.normalize(); steerAround(b, mv); mv.multiplyScalar(ml); }
  // melee
  b.cd -= dt;
  if (b.swing >= 0) {
    b.swing += dt / b.swingDur;
    if (!b.swingHit && b.swing >= b.swingAt) {
      b.swingHit = true;
      if (t && t.alive && t.pos.distanceTo(b.pos) < w.range + .4) { hurt(t, w.dmg * .5, b, { name: w.name, melee: true, p: botChest(t) }); burst(botChest(t), 10, null, 5, 0xff7050, .35); S.click(500, .4, .05, 0, botChest(t)); if (w.knock) { const f = new V3(t.pos.x - b.pos.x, 0, t.pos.z - b.pos.z).normalize(); t.vel.addScaledVector(f, w.knock * .6); } }
    }
    if (b.swing >= 1) b.swing = -1;
  } else if (t && fight && t.pos.distanceTo(b.pos) < w.range - .1 && b.cd <= 0) { b.swing = 0; b.swingDur = (w.rate || .6) * 1.15; b.swingAt = .42; b.swingHit = false; b.swingW = w; b.cd = (w.rate || .6) * 1.5; S.swing(1); }
  const spd = chasing ? 11.2 : moving ? clamp(5.8 + (dPl - 3) * .7, 5.8, 11.5) : (b.flee ? 8.6 : dPl > 7 && !engage ? 7.6 : 5.6) * (b.swing >= 0 ? .6 : 1);
  b.sprinting = b.flee || dPl > 5 && !engage;
  const k = b.onGround ? 11 : 2.5;
  b.vel.x = damp(b.vel.x, mv.x * spd, k, dt); b.vel.z = damp(b.vel.z, mv.z * spd, k, dt); b.vel.y -= 21 * dt; b.jumpCd -= dt;
  moveEntity(b, dt);
  // fell behind badly (stuck): catch up to the player
  b.lostT = (Math.abs(b.pos.y - player.pos.y) > 2 || dPl > 22) && player.alive ? (b.lostT || 0) + dt : 0;
  if (b.lostT > 2.5 && story.phase !== 'cut' && story.worker !== b) { b.lostT = 0; gatherStudents(false); }
  if (dPl > (moving || isRun(BEATS[story.stage]) ? 16 : 30)) { const a = b.idx * Math.PI / 2; const p = new V3(player.pos.x + Math.sin(a) * 1.5, player.pos.y, player.pos.z + Math.cos(a) * 1.5); if (free(p.x, p.z)) placeEnt(b, p, player.yaw); }
  const look = t && (engage || b.swing >= 0) ? t.pos : null, fx = look ? look.x - b.pos.x : b.vel.x, fz = look ? look.z - b.pos.z : b.vel.z;
  if (Math.abs(fx) + Math.abs(fz) > .01) { const ty = Math.atan2(-fx, -fz); let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-9 * dt)); }
  b.aimPitch = 0; b.head.rotation.x = 0;
  animateBotBody(b, dt);
}
// ---- named infected ----
const _bm = new V3(), _bg = new V3();
function zSteer(b, mv) { const before = mv.clone(); steerAround(b, mv); return before.dot(mv) < .9; }
function zFace(b, x, z, dt, k = 7) { const fx = x - b.pos.x, fz = z - b.pos.z; if (Math.abs(fx) + Math.abs(fz) > .01) { const ty = Math.atan2(-fx, -fz); let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-k * dt * Math.min(1, Math.hypot(fx, fz)))); } }
// walk toward (gx, gz) using the flow field when out of sight; returns true when an obstacle got in the way
function zWalk(b, dt, t, spd, field) {
  const mv = _bm.set(0, 0, 0); let blocked = false;
  if (t) {
    let gx = t.pos.x, gz = t.pos.z;
    b.losT -= dt; if (b.losT <= 0) { b.losT = .25; b.los = t.fake ? true : canSee(b, t); }
    if ((!b.los || Math.abs(t.pos.y - b.pos.y) > 1.2) && field) { const n = flowNext(b.pos, field, _bg); if (n) { gx = n.x; gz = n.z; } }
    mv.set(gx - b.pos.x, 0, gz - b.pos.z); const L = mv.length(); if (L > .05) mv.multiplyScalar(1 / L);
    const near = story.bosses[b.zkind] === b && Math.abs(t.pos.y - b.pos.y) < 1.4 ? Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) : 9; // a boss stands in front of you, never inside you
    if (near < 1.25) mv.multiplyScalar(near < .95 ? -.35 : 0); else if (mv.lengthSq() > 1e-3) blocked = zSteer(b, mv);
  }
  const k = b.onGround ? 10 : 2;
  b.vel.x = damp(b.vel.x, mv.x * spd, k, dt); b.vel.z = damp(b.vel.z, mv.z * spd, k, dt); b.vel.y -= 21 * dt; b.jumpCd -= dt;
  moveEntity(b, dt);
  return blocked;
}
// no two of them move alike: one drags an arm, one claws the air, one runs with its arms thrown back, one lurches from side to side
const _za = new V3(), _zb = new V3();
function shamble(b, dt, lunge, hunch) {
  const sd = b.seed * 97.3, st = b._sty ?? (b._sty = Math.floor(sd) % 4), t = now + sd, v = Math.hypot(b.vel.x, b.vel.z), run = clamp((v - 2.5) / 3.5, 0, 1), L = clamp(lunge, 0, 1), stepS = b.mo ? b.mo.c1 : 0, tw = .16 * Math.pow(Math.max(0, Math.sin(t * 2.6)), 24);
  b.torso.rotation.x -= hunch * (.75 + (st === 2 ? .5 : .2) * run) + Math.sin(t * 2) * .05 + L * .22; b.torso.rotation.z += stepS * (st === 3 ? .2 : .09) + tw; b.torso.rotation.y += Math.sin(t * 1.3) * .1 + stepS * .12;
  b.head.rotation.z += [.38, -.22, .06, -.45][st] + Math.sin(t * 1.7) * .1 - tw * 2; b.head.rotation.x += .12 + .2 * run + Math.sin(t * 2.3) * .06; attachTop(b); b.arms.rotation.x = -.1 - L * .45;
  const w = Math.sin(t * (3 + run * 4)), r = _za.set(.2 + w * .07, -.03 + w * .06 + L * .15, -.5 - L * .3), l = _zb.set(-.2 - w * .06, -.07 - w * .07 + L * .15, -.48 - L * .3), q = 1 - L;
  if (st === 0) l.set(lerp(l.x, -.34, q), lerp(l.y, -.5, q), lerp(l.z, .06 + stepS * .16, q)); // a dead arm swinging
  else if (st === 1) { r.y += .2 * Math.sin(t * 6) * q * (.4 + run); r.z -= .08 * Math.cos(t * 6) * q; l.y -= .2 * Math.sin(t * 6) * q * (.4 + run); l.z += .08 * Math.cos(t * 6) * q; } // clawing
  else if (st === 2 && run > .1) { const k = run * q; r.set(lerp(r.x, .42, k), lerp(r.y, -.3 + w * .06, k), lerp(r.z, .3, k)); l.set(lerp(l.x, -.42, k), lerp(l.y, -.3 - w * .06, k), lerp(l.z, .3, k)); } // head first, arms trailing
  botArm(b.armR, BSH_R, r, BPOLE_R); botArm(b.armL, BSH_L, l, BPOLE_L); b.armL.hand.rotation.set(-.3 * q, 0, .2 * w); b.armR.hand.rotation.set(-.3 * q, 0, .2 * w);
}
const _cf = new V3();
function zPose(b, dt, lunge, hunch = .38) {
  if (b.mob && b.alive) { camera.getWorldDirection(_cf); if ((b.pos.x - camera.position.x) * _cf.x + (b.pos.z - camera.position.z) * _cf.z < -3) { b.g.position.copy(b.pos); b.g.rotation.set(0, b.yaw, 0); b.hitFlash -= dt; return; } } // behind you: nobody sees the pose
  b.aimPitch = 0; b.head.rotation.x = 0; animateBotBody(b, dt); // the poses below only add to the head: start level every frame, or it winds up and spins
  if (b.mob || !b.special && story.bosses[b.zkind] !== b) { shamble(b, dt, lunge, hunch); return; }
  if (story.bosses[b.zkind] === b) { lunge = b.lg = damp(b.lg || 0, lunge, 17, dt); hunch = b.hn = damp(b.hn ?? hunch, hunch, 9, dt); } // a blow ends as a movement, not in one frame
  b.torso.rotation.x -= hunch + Math.sin(now * 2 + b.seed) * .05; attachTop(b);
  const sw = Math.sin(b.walk * .5) * .06;
  b.arms.rotation.x = -.15 - lunge * .5;
  botArm(b.armR, BSH_R, _bR.set(.2 + sw, -.05 + lunge * .15, -.5 - lunge * .3), BPOLE_R); if (b.zkind === 'coach' && Math.abs(lunge) < .05) { freeArm(b, 0, _bL); if (story.phase === 'fight') freeArm(b, 1, _bR); } else { botArm(b.armL, BSH_L, _bL.set(-.2 - sw, -.08 + lunge * .15, -.48 - lunge * .3), BPOLE_L); b.armL.hand.rotation.set(0, 0, 0); b.armR.hand.rotation.set(0, 0, 0); }
}
function shockwave(p, r, dmg, att, col = 0xa0ff60) {
  const m = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(p.x, p.y + .08, p.z); scene.add(m); story.rings.push({ m, t: 0, r });
  burst(new V3(p.x, p.y + .3, p.z), 40, new V3(0, 1, 0), 9, 0x8a7a5a, .7); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; puff(new V3(p.x + Math.cos(a) * 1.5, p.y + .3, p.z + Math.sin(a) * 1.5), new V3(Math.cos(a) * 4, .6, Math.sin(a) * 4), .5, 2.4, .8, .45, 0x8a8070); }
  worldFlash(new V3(p.x, p.y + 1, p.z), col, 6, .25, 14); S.doorBreak(p); shake = Math.max(shake, .35);
  for (const e of [player, ...story.students]) {
    if (!e.alive) continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
    if (d < r && e.pos.y - p.y < .6) { hurt(e, dmg * (1 - d / r * .4), att, { name: att.zk.name, p: botChest(e) }); const f = new V3(e.pos.x - p.x, 0, e.pos.z - p.z).normalize(); e.vel.addScaledVector(f, 9); e.vel.y += 6; e.onGround = false; }
  }
}
function updateRings(dt) { for (let i = story.rings.length - 1; i >= 0; i--) { const q = story.rings[i]; q.t += dt; const k = q.t / .55; q.m.scale.setScalar(.3 + q.r * Math.min(1, k)); q.m.material.opacity = Math.max(0, .8 * (1 - k)); if (k >= 1) { scene.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); story.rings.splice(i, 1); } } }
// acid blobs spat by the fusion
const ACID_RG = new THREE.RingGeometry(.85, 1.1, 24), ACID_RM = new THREE.MeshBasicMaterial({ color: 0x9aff2a, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false });
const ACID_G = new THREE.SphereGeometry(.22, 10, 8), ACID_M = new THREE.MeshBasicMaterial({ color: 0x9aff2a });
function spitAcid(b, at, src) {
  if (story.acid.length > 44) return; const from = src ? src.clone() : new V3(b.pos.x, b.pos.y + 3.4, b.pos.z), T = src ? 1.35 : .95, v = new V3((at.x - from.x) / T, 0, (at.z - from.z) / T); v.y = (at.y + .9 - from.y) / T + 12 * T / 2;
  const m = new THREE.Mesh(ACID_G, ACID_M); m.position.copy(from); scene.add(m); const r = new THREE.Mesh(ACID_RG, ACID_RM); r.rotation.x = -Math.PI / 2; r.position.set(at.x, FY[4] + .05, at.z); scene.add(r); story.acid.push({ m, r, v, t: 0, b, dmg: src ? 7 : 13 }); S.squelch(from);
}
function clearAcid() { for (const a of story.acid) { scene.remove(a.m); scene.remove(a.r); } story.acid.length = 0; for (const q of story.rings || []) { scene.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); } story.rings = []; }
function updateAcid(dt) {
  for (let i = story.acid.length - 1; i >= 0; i--) {
    const a = story.acid[i]; a.t += dt; a.v.y -= 12 * dt; a.m.position.addScaledVector(a.v, dt);
    if (Math.random() < .6) spark(a.m.position, new V3(rand(-.5, .5), rand(-.5, .5), rand(-.5, .5)), 0x9aff2a, .3, 2);
    const p = a.m.position; let hit = false;
    for (const e of [player, ...story.students]) if (e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 1.1 && p.y - e.pos.y < 2 && p.y - e.pos.y > -.4) { hurt(e, a.dmg, a.b, { name: '산성 체액', p: botChest(e) }); hit = true; break; }
    if (hit || p.y < FY[4] + .05 || a.t > 3) { burst(p, 26, new V3(0, 1, 0), 5, 0x9aff2a, .6); puff(p, new V3(0, .6, 0), .4, 1.6, .9, .45, 0x5a8a2a); S.squelch(p); scene.remove(a.m); scene.remove(a.r); story.acid.splice(i, 1); }
  }
}
// coreBlast: the explosion being dealt out right now (its damage point is the chest, not where it went off)
const coreW = new V3(), coreBlast = { p: new V3(), r: 0 };
// the shot stops on the body in front of the heart: what counts is whether its line runs through the open ribs
function coreLine(b, p) {
  const ex = player.pos.x, ey = player.pos.y + player.eye, ez = player.pos.z, dx = p.x - ex, dy = p.y - ey, dz = p.z - ez, L = Math.hypot(dx, dy, dz) || 1, cx = coreW.x - ex, cy = coreW.y - ey, cz = coreW.z - ez;
  if (cx * Math.sin(b.yaw) + cz * Math.cos(b.yaw) < 0) return false; // from behind there is no opening
  const t = (cx * dx + cy * dy + cz * dz) / L; return t > 0 && cx * cx + cy * cy + cz * cz - t * t < .8;
}
function bossDmg(b, dmg, p, byPlayer, wide) {
  if (b.zkind === 'coach') { b.slowT = Math.max(b.slowT, .18); if (byPlayer && Math.random() < .08) hint('도망쳐!', 1.4); return 0; }
  if (b.zkind === 'pe') { if (Math.random() < .5) { const q = p || botChest(b); spark(q, new V3(rand(-3, 3), rand(1, 4), rand(-3, 3)), 0xfff0a0, .25, 6); burst(q, 6, null, 6, 0xfff0a0, .2); if (byPlayer) { S.ricochet(q); dmgNumber(q, '튕김', false); } return 0; } return dmg; }
  if (b.zkind === 'shard') { // the pieces of the heart are the heart: what hits one, hits all of it
    const f = story.bosses.fusion; if (f.alive && f.ph === 'sky' && !f.trans) { const d = fuseCap(f, Math.round(dmg)); if (d > 0) { f.hp -= d; f.hitFlash = .1; b.flash = .1; if (byPlayer) { dmgNumber(p || botChest(b), d, false); hitmarker(false, false); S.hit(false); } } } return 0;
  }
  if (b.zkind === 'fusion') {
    if (b.fin) return dmg;
    if (b.trans || b.ph === 'trans' || b.ph === 'inject' || b.sink > .5) return 0;
    if (b.ph === 'down') { if (byPlayer && now - (b.noT || -9) > 2) { b.noT = now; hint('총으로는 못 죽인다! 회복제를 꽂아라', 2); } return 0; }
    if (b.ph === 'sky') return dmg;
    if (b.ph === 'rest' && !b.coreHit && p) { b.fx.core.getWorldPosition(coreW); if (wide || p.distanceTo(coreW) < 1 || byPlayer && coreLine(b, p) || coreBlast.r && coreBlast.p.distanceTo(coreW) < coreBlast.r) { b.coreHit = true; const d = b.maxHp * .2; worldFlash(coreW, 0xff4020, 14, .4, 18); burst(coreW, 60, null, 9, 0xff4020, .8); S.roar(b.pos, 2.4); shake = Math.max(shake, .3); message('핵 적중!', '−20%', 1.4); b.phT = Math.min(b.phT, .6); return d; } }
    if (Math.random() < .5) { if (byPlayer) dmgNumber(p || botChest(b), '무효', false); return 0; }
    return dmg;
  }
  return dmg;
}
// ---- what the fusion fights with: rubble, warnings on the floor, tentacles out of the ground, heads that go off ----
let FZ = null; const ROCK = [0x8a8478, 0x6e6a62, 0xa39a8a, 0x7a4a3a], GIB = [0x66794a, 0x4a5a30, 0x5a1214, 0x9adf3a, 0xd8caa0, 0x39422a], RN = 240, _zc = new THREE.Color();
function fzBuild(b) {
  fzDrop(); const rk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .9 }), RN); rk.frustumCulled = false; for (let i = 0; i < RN; i++) rk.setColorAt(i, _zc.setHex(ROCK[i % 4])); rk.count = 0;
  const sp = new THREE.InstancedMesh(b.G.tent, b.mat, 12 * 8); sp.frustumCulled = false; sp.count = 0;
  const marks = [], rg = new THREE.RingGeometry(.93, 1, 40), dg = new THREE.CircleGeometry(1, 32);
  for (let i = 0; i < 18; i++) { const mt = o => new THREE.MeshBasicMaterial({ color: 0xff4020, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }), g = new THREE.Group(), r = new THREE.Mesh(rg, mt(.9)), d = new THREE.Mesh(dg, mt(.22)); g.add(r, d); g.rotation.x = -Math.PI / 2; g.visible = false; scene.add(g); marks.push({ g, r, d, on: false }); }
  scene.add(rk, sp); FZ = { rk, sp, marks, rocks: [], spikes: [], bombs: [], b, dg, rg };
}
function fzClear() { if (!FZ) return; FZ.rocks.length = FZ.spikes.length = 0; FZ.rk.count = FZ.sp.count = 0; for (const q of FZ.marks) { q.on = false; q.g.visible = false; } for (const q of FZ.bombs) scene.remove(q.g); FZ.bombs.length = 0; }
function fzDrop() { if (!FZ) return; fzClear(); scene.remove(FZ.rk, FZ.sp); FZ.rk.geometry.dispose(); FZ.rk.material.dispose(); FZ.rk.dispose(); FZ.sp.dispose(); for (const q of FZ.marks) { scene.remove(q.g); q.r.material.dispose(); q.d.material.dispose(); } FZ.dg.dispose(); FZ.rg.dispose(); FZ = null; }
function debris(p, n, sp, up = 1, cols = ROCK, size = .3, fl = null) {
  if (!FZ) return; for (let i = 0; i < n && FZ.rocks.length < RN; i++) { const a = rand(0, TAU), v = sp * rand(.35, 1), s = size * rand(.35, 1.5); FZ.rocks.push({ x: p.x + Math.cos(a) * rand(0, 1.2), y: p.y + rand(0, .5), z: p.z + Math.sin(a) * rand(0, 1.2), vx: Math.cos(a) * v, vy: rand(.5, 1.25) * sp * up, vz: Math.sin(a) * v, rx: rand(0, 6), ry: rand(0, 6), w: rand(-9, 9), sx: s, sy: s * rand(.5, 1), sz: s * rand(.6, 1.1), t: 0, fl, l: rand(1.8, 3.2), c: cols[(Math.random() * cols.length) | 0] }); }
}
function dust(p, n, r, col = 0x9a9080, size = 3.4) { for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(-.2, .2); puff(new V3(p.x + Math.cos(a) * rand(.3, 1.4), p.y + rand(.1, .8), p.z + Math.sin(a) * rand(.3, 1.4)), new V3(Math.cos(a) * r * rand(.5, 1), rand(.4, 2.6), Math.sin(a) * r * rand(.5, 1)), .8, size * rand(.7, 1.3), rand(.9, 1.9), .5, col); } }
function fzHit(p, r, dmg, name, o = {}) { // everyone on your side inside the circle, unless they are above it
  let n = 0; for (const e of [player, ...story.students]) { if (!e.alive || e.pos.y - p.y > (o.high ?? .6)) continue; const dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = Math.hypot(dx, dz); if (d > r) continue; if (o.once) { if (now - (e.spikeT ?? -9) < .7) continue; e.spikeT = now; } hurt(e, dmg * (o.fall ? 1 - d / r * o.fall : 1), FZ ? FZ.b : null, { name, p: botChest(e) }); const k = (o.push || 0) / (d || 1); e.vel.x += dx * k; e.vel.z += dz * k; if (o.up) { e.vel.y = Math.max(e.vel.y, o.up); e.onGround = false; } if (e === player) n++; } return n;
}
function warnAt(x, z, r, wait, fn, col = 0xff4020) { const q = FZ && FZ.marks.find(q => !q.on); if (!q) return null; Object.assign(q, { on: true, t: 0, wait, fn }); q.g.position.set(x, FY[4] + .07, z); q.g.scale.setScalar(r); q.r.material.color.setHex(col); q.d.material.color.setHex(col); q.g.visible = true; return q; }
function spikeAt(x, z, dmg) { if (!FZ) return; const p = new V3(x, FY[4], z); FZ.spikes.push({ x, z, t: 0, a: rand(0, TAU) }); debris(p, 9, 6, 1.1, ROCK, .2); dust(p, 4, 2, 0x9a9080, 1.8); S.stab && S.stab(); S.squelch(p); shake = Math.max(shake, .22); fzHit(p, 1.45, dmg, '촉수', { up: 7, high: 1.6, once: true }); }
// it pulls one of its own heads off and throws it; the stump grows another
function throwHead(b, at, dmg) {
  const L = b.fx.heads.filter(h => (h.grow ?? 1) >= 1); if (!L.length || !FZ) return; const h = L[(Math.random() * L.length) | 0], from = h.g.getWorldPosition(new V3()), g = h.h.clone(); h.grow = -.15; g.scale.setScalar(b.zk.scale * h.k); g.position.copy(from); scene.add(g);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0xb4ff3c, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(.9); g.add(gl); burst(from, 24, null, 6, 0x9adf3a, .6); S.squelch(from);
  const T = .85, Y = FY[4] + .45; roofClamp(at); FZ.bombs.push({ g, gl, t: 0, T, v: new V3((at.x - from.x) / T, (Y - from.y) / T + 9 * T, (at.z - from.z) / T), dmg, bt: 0 }); warnAt(at.x, at.z, 4.6, T + 1.15, null, 0xb4ff3c);
}
function headBoom(q) {
  const p = q.g.position; worldFlash(p, 0xa0ff40, 20, .4, 20); burst(p, 70, null, 12, 0xb4ff3c, .9); debris(p, 22, 9, .9, GIB, .22); debris(p, 8, 8, 1, ROCK, .25); for (let i = 0; i < 12; i++) puff(p, new V3(rand(-4, 4), rand(.5, 4), rand(-4, 4)), .6, 3, rand(.7, 1.3), .55, i % 3 ? 0x6fae2a : 0x3a4a22); S.boom(p, .8); S.squelch(p); shake = Math.max(shake, .55);
  fzHit(new V3(p.x, FY[4], p.z), 4.6, q.dmg, '머리 폭탄', { fall: .55, push: 8, up: 5, high: 3 });
}
function fzTick(dt) {
  if (!FZ) return; const Y = FY[4];
  if (FZ.rocks.length || FZ.rk.count) { const L = FZ.rocks; for (let i = L.length - 1; i >= 0; i--) if ((L[i].t += dt) > L[i].l) L.splice(i, 1);
    L.forEach((r, i) => { r.vy -= 20 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; const on = r.fl != null || r.x > -100 && r.x < -40 && r.z > 87 && r.z < 130.5, y0 = r.fl ?? Y; if (on && r.y < y0 + r.sy * .5 && r.vy < 0) { r.y = y0 + r.sy * .5; r.vy *= -.32; r.vx *= .55; r.vz *= .55; r.w *= .4; } r.rx += r.w * dt; r.ry += r.w * .7 * dt; const k = clamp((r.l - r.t) / .4, 0, 1); _nM.compose(_nP.set(r.x, r.y, r.z), _nQ.setFromEuler(_nE.set(r.rx, r.ry, 0)), _nS.set(r.sx * k, r.sy * k, r.sz * k)); FZ.rk.setMatrixAt(i, _nM); FZ.rk.setColorAt(i, _zc.setHex(r.c)); });
    FZ.rk.count = L.length; FZ.rk.instanceMatrix.needsUpdate = true; FZ.rk.instanceColor.needsUpdate = true; }
  for (const q of FZ.marks) if (q.on) { q.t += dt; const k = clamp(q.t / q.wait, 0, 1); q.d.scale.setScalar(Math.max(.01, k)); q.r.material.opacity = .55 + .4 * Math.sin(q.t * (14 + k * 30)); if (k >= 1) { q.on = false; q.g.visible = false; if (q.fn) q.fn(); } }
  if (FZ.spikes.length || FZ.sp.count) { let n = 0; for (let i = FZ.spikes.length - 1; i >= 0; i--) if ((FZ.spikes[i].t += dt) > .95) FZ.spikes.splice(i, 1);
    for (const s of FZ.spikes.slice(-12)) { const up = clamp(s.t / .1, 0, 1) * (1 - clamp((s.t - .6) / .35, 0, 1)); _nP.set(s.x, Y - 3.6 * (1 - up), s.z); _nQ.setFromEuler(_nE.set(0, s.a, 0)); for (let j = 0; j < 8; j++) { const q = j / 7, w = .62 * (1 - q * .85); _nR.setFromEuler(_nE.set(Math.sin(s.t * 13 - j * .7) * .13 + .05, 0, Math.cos(s.t * 11 - j * .6) * .08)); _nQ.multiply(_nR); _nM.compose(_nP, _nQ, _nS.set(w, .46, w)); FZ.sp.setMatrixAt(n++, _nM); _nP.addScaledVector(_nD.set(0, 1, 0).applyQuaternion(_nQ), .46); } }
    FZ.sp.count = n; FZ.sp.instanceMatrix.needsUpdate = true; }
  for (let i = FZ.bombs.length - 1; i >= 0; i--) { const q = FZ.bombs[i]; q.t += dt; if (q.t < q.T) { q.v.y -= 18 * dt; q.g.position.addScaledVector(q.v, dt); q.g.rotation.x += dt * 9; q.g.rotation.z += dt * 5; if (Math.random() < .5) spark(q.g.position, new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0xb4ff3c, .4, 4); }
    else { const k = (q.t - q.T) / 1.15; q.g.position.y = Y + .45 + Math.abs(Math.sin(q.t * 16)) * .12; q.g.rotation.x = -.3 + Math.sin(q.t * 40) * .15; q.g.rotation.z = Math.sin(q.t * 31) * .2; q.gl.scale.setScalar(1 + k * 1.6 + Math.sin(q.t * (20 + k * 50)) * .3); q.gl.material.opacity = .5 + k * .5; if ((q.bt -= dt) <= 0) { q.bt = .26 - k * .18; S.beep(500 + k * 700, .05, .16); } if (k >= 1) { headBoom(q); scene.remove(q.g); q.gl.material.dispose(); FZ.bombs.splice(i, 1); } } }
}
// how it holds itself for each attack, laid over the usual pose. Angles and lengths are in its own (unscaled) space
function fuseHand(b, s, x, y, z, len = .42) { botArm(s > 0 ? b.armR : b.armL, s > 0 ? BSH_R : BSH_L, _bg.set(s * x, y, z), s > 0 ? BPOLE_R : BPOLE_L, len); }
function fusePose(b, dt) {
  const fx = b.fx, q = b.quad = damp(b.quad || 0, b.quadT ? 1 : 0, 9, dt), sm = b.smash; fx.lean = q;
  if (q > .02) { // on all fours: spine level, hands and feet hitting the ground in pairs
    const w = b.walk * .42 + now * (b.quadT === 2 ? 0 : 1.5), run = b.quadT === 2 ? 1 : .25; b.torso.rotation.x = lerp(b.torso.rotation.x, -1.28 + Math.sin(w * 2) * .12 * run, q); b.torso.rotation.z *= 1 - q; attachTop(b); b.arms.rotation.x *= 1 - q; b.head.rotation.x = lerp(b.head.rotation.x, 1.0, q); b.g.position.y -= .28 * q;
    for (const s of [-1, 1]) { const a = w + (s > 0 ? .7 : 0), lift = Math.max(0, Math.sin(a)); fuseHand(b, s, .34, lerp(-.2, -.72 + lift * .34 * run, q), lerp(-.4, -.22 - Math.cos(a) * .42 * run, q), lerp(.36, .46, q)); const l = b.legs[s > 0 ? 1 : 0], n = b.knees[s > 0 ? 1 : 0]; l.rotation.x = lerp(l.rotation.x, .75 + Math.sin(a + 2.4) * .75 * run, q); n.rotation.x = lerp(n.rotation.x, -1.05 - Math.max(0, Math.cos(a + 2.4)) * .7 * run, q); } }
  if (sm) { b.arms.rotation.x = 0; const up = es(sm.k, 0, .55), hit = es(sm.k, .62, .8), low = sm.low; for (const s of sm.s === 0 ? [-1, 1] : [sm.s]) low ? fuseHand(b, s, .42, lerp(-.62, .75, hit), lerp(.15 * up, -.6, hit), .46) : fuseHand(b, s, lerp(.5, .12, hit), lerp(lerp(-.1, .7, up), -.62, hit), lerp(lerp(-.4, .3, up), -.92, hit), .52); b.torso.rotation.x += low ? lerp(-.4 * up, .5, hit) : lerp(.35 * up, -.45, hit); b.torso.rotation.y = -(sm.s || 0) * lerp(-.5 * up, .5, hit); attachTop(b); }
  if (b.spin) b.g.rotation.y = b.yaw + b.spin;
}
const FD = { chase: 1, charge: 3, slam: 1.75, spit: 2, summon: 1.3, rest: 3.4, burrow: 3.4, split: 9, combo: 2.35, whip: 1.55, fling: 1.6, head: 1.5, stab: 2 };
// never the same thing twice in a row, and what it picks depends on where you stand
function fusePick(b, dist, P2) {
  const near = dist < 5.5, far = dist > 12, W = near ? { combo: 4, whip: 3, fling: 3, slam: 1, stab: 1.5, head: 1 } : far ? { charge: 4, head: 3, stab: 2.5, spit: 2, slam: 2 } : { charge: 3, whip: 1.2, stab: 3, slam: 2.5, head: 3, spit: 1.5, fling: 1 };
  if (P2) { W.burrow = 2.8; if (now > (b.splitAt || 0) && b.hp < b.maxHp * .85) W.split = 4; } else if (story.pool.filter(z => z.alive && !z.special).length < 5) W.summon = 1.6;
  let sum = 0; for (const k in W) { if (k === b.last1) W[k] = 0; else if (k === b.last2) W[k] *= .35; sum += W[k]; } let r = Math.random() * sum; for (const k in W) if ((r -= W[k]) <= 0) return k; return 'charge';
}
function fuseNext(b, dist, P2, force) {
  let ph = force; b.smash = null; b.spin = 0; b.quadT = 0; b.did = 0; b.coreHit = false; b.air = false;
  if (!ph) { if (b.ph === 'chase' || b.ph === 'rest' && P2) { if ((b.patN = b.patN ?? 5) <= 0) { ph = 'rest'; b.patN = 6 + (Math.random() * 4 | 0); } else { ph = fusePick(b, dist, P2); b.patN--; b.last2 = b.last1; b.last1 = ph; } } else ph = 'chase'; }
  b.ph = ph; b.phT = ph === 'chase' ? (Math.random() < (P2 ? .4 : .2) ? .12 : P2 ? rand(.35, 1) : rand(.6, 1.5)) : ph === 'whip' && P2 ? 2.4 : ph === 'stab' && P2 ? 2.7 : ph === 'head' && P2 ? 1.9 : FD[ph]; b.phK = 0;
  if (ph === 'charge') { b.runs = P2 ? 1 + (Math.random() * 3 | 0) : 1 + (Math.random() * 1.6 | 0); b.runK = 0; b.chDir = null; b.quadT = 1; S.roar(b.pos, 2); }
  if (ph === 'slam' || ph === 'whip') S.roar(b.pos, 1.7); if (ph === 'fling') S.groan(b.pos, 2.6); if (ph === 'summon') S.roar(b.pos, 2.6); if (ph === 'rest') { S.groan(b.pos, 2.4); hint('핵을 쏴라!', 2.5); }
  if (ph === 'burrow') { S.roar(b.pos, 1.8); hint('땅속으로 숨었다! 발밑을 조심해라', 2); } if (ph === 'split') { b.splitAt = now + 34; splitStart(b); }
}
const inFront = (b, e, r, c = .25) => { const dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 1; return d < r && (d < 1.6 || (-Math.sin(b.yaw) * dx - Math.cos(b.yaw) * dz) / d > c) && Math.abs(e.pos.y - b.pos.y) < 2.6; };
// thrown right across the roof, but never over the edge
function sendFlying(b, e, dmg, far = 16) { const q = roofClamp(new V3(e.pos.x - Math.sin(b.yaw) * far, 0, e.pos.z - Math.cos(b.yaw) * far)); hurt(e, dmg, b, { name: '날려 버리기', melee: true, p: botChest(e) }); e.vel.set((q.x - e.pos.x) * .95, 11, (q.z - e.pos.z) * .95); e.onGround = false; }
// it never does only one thing: while it swings at you, something else is already on its way
function fuseSide(b, t, DM, P2) {
  const q = Math.random(), a = t.pos.x + t.vel.x * .6, c = t.pos.z + t.vel.z * .6;
  if (q < .5 || b.ph === 'head' || b.ph === 'stab') { const L = Math.hypot(t.vel.x, t.vel.z), dx = L > 1 ? t.vel.x / L : Math.sin(b.yaw), dz = L > 1 ? t.vel.z / L : Math.cos(b.yaw); for (let i = 0; i < (P2 ? 4 : 3); i++) { const x = clamp(a + dx * i * 2.3, -98, -42), z = clamp(c + dz * i * 2.3, 89, 128); warnAt(x, z, 1.45, .7 + i * .13, () => spikeAt(x, z, 14 * DM)); } }
  else if (q < .78) throwHead(b, new V3(a, 0, c), 26 * DM);
  else for (let i = 0; i < 4; i++) spitAcid(b, new V3(a + rand(-3, 3), t.pos.y, c + rand(-3, 3)));
}
function fuseFight(b, dt, t, dist) { // returns how far it lunges, whether it rests and how fast it walks
  const P2 = b.phase >= 2, rage = clamp(1 - b.hp / b.maxHp, 0, 1), hs = (P2 ? 1.36 : 1.18) + rage * .24, DM = P2 ? 1.6 : 1.35, Y = FY[4], ph = b.ph, was = b.phK || 0, k = b.phK = was + dt * hs, cue = s => was < s && k >= s, end = f => { if (b.phT <= 0) fuseNext(b, dist, P2, f); }; let lunge = 0, rest = 0, mv = 0, face = 6, own = false; b.phT -= dt * hs;
  if (t && ph !== 'rest' && ph !== 'burrow' && (b.sideT = (b.sideT ?? 5) - dt) <= 0) { b.sideT = (P2 ? rand(2.4, 3.6) : rand(3.8, 5.4)) * (1 - rage * .3); fuseSide(b, t, DM, P2); }
  const fwd = () => new V3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), front = r => { const f = fwd(); return new V3(b.pos.x + f.x * r, Y, b.pos.z + f.z * r); };
  if (ph === 'chase') { mv = b.zk.spd * (P2 ? 1.12 : 1); if (dist < 3.4 && k > .12) b.phT = 0; end(); }
  else if (ph === 'combo') { // left, right, then both fists
    const H = [.55, 1.05, 1.8], i = k < H[0] + .12 ? 0 : k < H[1] + .12 ? 1 : 2, st = i ? H[i - 1] + .12 : 0; b.smash = { s: i === 2 ? 0 : i ? 1 : -1, k: clamp((k - st) / (H[i] - st) * .8, 0, 1) }; const lock = k > H[i] - .16; mv = lock || k > 1.85 ? 0 : 8.5; face = lock ? 0 : 9; lunge = .3;
    H.forEach((h, j) => { if (!cue(h)) return; const p = front(2.4); debris(p, j === 2 ? 34 : 12, j === 2 ? 9 : 6, 1, ROCK, j === 2 ? .3 : .2); dust(p, j === 2 ? 14 : 6, j === 2 ? 5 : 2.5); S.doorBreak(p); shake = Math.max(shake, j === 2 ? .85 : .4); for (const e of [player, ...story.students]) if (e.alive && inFront(b, e, j === 2 ? 4.6 : 3.7)) { hurt(e, (j === 2 ? 20 : 13) * DM, b, { name: '주먹', melee: true, p: botChest(e) }); const f = fwd(); e.vel.addScaledVector(f, j === 2 ? 11 : 5); if (j === 2) { e.vel.y = 6; e.onGround = false; } } }); end();
  } else if (ph === 'whip') { // the tentacles stretch out and sweep the whole circle at knee height: jump
    face = k < .7 ? 6 : 0; b.fx.reachT = k > .15 && b.phT > .35 ? 1 : 0; if (cue(.05)) { warnAt(b.pos.x, b.pos.z, 7.2, .9 / hs); if (!b.whipT) { b.whipT = 1; hint('촉수 휘두르기! 점프해라', 1.6); } } if (P2 && cue(1.1)) warnAt(b.pos.x, b.pos.z, 7.2, .75 / hs);
    for (const h of P2 ? [.95, 1.85] : [.95]) { if (cue(h)) { fzHit(b.pos, 7.2, 20 * DM, '촉수', { push: 9, up: 4, high: .55 }); S.whoosh(b.pos, 1.4); dust(b.pos, 16, 7, 0x9a9080, 2.6); debris(b.pos, 14, 10, .4, ROCK, .16); shake = Math.max(shake, .5); } } const sp = es(k, .78, 1.12) * TAU; b.spin = P2 && k > 1.3 ? -es(k, 1.68, 2.02) * TAU : sp; lunge = -.3; end();
  } else if (ph === 'fling') { // both arms low, then up through you
    b.smash = { s: 0, low: true, k: clamp(k / .9 * .8, 0, 1) }; face = k > .6 ? 0 : 10; if (k > .5 && k < .74) { own = true; const f = fwd(), v = 24 * clamp((dist - 2) / 3, 0, 1); b.vel.x = f.x * v; b.vel.z = f.z * v; } else if (k > .5) own = true, b.vel.x = b.vel.z = 0;
    if (cue(.76)) { const p = front(2); debris(p, 26, 9, 1.5); dust(p, 9, 3); S.whoosh(b.pos, 1.5); S.doorBreak(p); shake = Math.max(shake, .6); let got = false; for (const e of [player, ...story.students]) if (e.alive && inFront(b, e, 4)) { sendFlying(b, e, 18 * DM); got = got || e === player; } if (got) { shake = 1.1; b.air2 = P2; } }
    if (b.phT <= 0) { const f = b.air2; b.air2 = false; fuseNext(b, dist, P2, f ? 'slam' : null); }
  } else if (ph === 'head') { // tears a head off and throws it
    b.smash = { s: 1, k: clamp((k % .5) / .5, 0, 1) }; if (t) for (const h of P2 ? [.42, .84, 1.26] : [.42]) if (cue(h)) throwHead(b, new V3(t.pos.x + t.vel.x * .6 + (h > .5 ? rand(-4, 4) : 0), 0, t.pos.z + t.vel.z * .6 + (h > .5 ? rand(-4, 4) : 0)), 28 * DM); if (cue(.1) && !b.headT) { b.headT = 1; hint('머리를 던진다! 터지기 전에 벗어나라', 2); } end();
  } else if (ph === 'stab') { // tentacles under the floor, one after another along your path
    lunge = -.9 + Math.sin(now * 18) * .1; b.smash = { s: 0, k: .8 }; shake = Math.max(shake, .1); const N = P2 ? 9 : 6; if (t && b.did < N && k > .3 + b.did * .2) { const j = b.did++, r = j % 3 === 2 ? 3 : .4, x = clamp(t.pos.x + t.vel.x * .55 + rand(-r, r), -98, -42), z = clamp(t.pos.z + t.vel.z * .55 + rand(-r, r), 89, 128); warnAt(x, z, 1.45, .72, () => spikeAt(x, z, 15 * DM)); } end();
  } else if (ph === 'charge') { // drops to all fours and runs you down; turns and comes again
    own = true; b.runK += dt * (b.quadT === 2 ? 1 : hs); const q = b.runK, W = b.did ? .5 : .95; face = 0;
    if (q < W) { b.quadT = 1; b.vel.x = damp(b.vel.x, 0, 7, dt); b.vel.z = damp(b.vel.z, 0, 7, dt); if (t) zFace(b, t.pos.x, t.pos.z, dt, 10); if (Math.random() < dt * 22) { dust(b.pos, 2, 2, 0x9a9080, 1.6); debris(b.pos, 2, 4, 1, ROCK, .14); } shake = Math.max(shake, .15); b.phT = 1; }
    else if (q < W + 1.35) { if (!b.chDir) { b.quadT = 2; const l = t ? Math.min(.3, dist / 40) : 0; b.chDir = new V3(t ? t.pos.x + t.vel.x * l - b.pos.x : 0, 0, t ? t.pos.z + t.vel.z * l - b.pos.z : 1).normalize(); b.yaw = Math.atan2(-b.chDir.x, -b.chDir.z); b.hitC = false; b.stp = 0; S.roar(b.pos, 2.3); }
      const v = 24; b.vel.x = b.chDir.x * v; b.vel.z = b.chDir.z * v; b.phT = 1; if ((b.stp -= dt) <= 0) { b.stp = .13; dust(b.pos, 3, 2.4, 0x9a9080, 2.2); debris(b.pos, 5, 6, 1, ROCK, .18); shake = Math.max(shake, clamp(1 - dist / 26, .25, .75)); S.doorBang(b.pos, .7); }
      if (!b.hitC) for (const e of [player, ...story.students]) if (e.alive && Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) < 2.5 && e.pos.y - b.pos.y < 2) { if (e === player) b.hitC = true; hurt(e, 24 * DM, b, { name: '돌진', melee: true, p: botChest(e) }); e.vel.addScaledVector(b.chDir, 14); e.vel.y = 7; e.onGround = false; shake = Math.max(shake, .8); }
      const wall = q > W + .2 && (Math.hypot(b.pos.x - (b.px ?? 1e9), b.pos.z - (b.pz ?? 1e9)) < v * dt * .35); b.px = b.pos.x; b.pz = b.pos.z; if (wall) { shake = 1.2; debris(front(1.4), 46, 9, 1.1, ROCK, .34); dust(b.pos, 18, 5); S.doorBreak(b.pos); S.boom(b.pos, .6); b.runK = 0; b.chDir = null; b.did = 1; if (--b.runs <= 0) { b.stagT = .8; b.phT = 0; } } }
    else { b.runK = 0; b.chDir = null; b.did = 1; if (--b.runs <= 0) b.phT = 0; } if (b.phT <= 0) { b.vel.x *= .2; b.vel.z *= .2; b.px = b.pz = 1e9; fuseNext(b, dist, P2, dist < 5 && Math.random() < .5 ? (Math.random() < .5 ? 'whip' : 'combo') : null); }
  } else if (ph === 'slam') { // up, and down where you are standing
    if (k < .45) { lunge = -1; b.smash = { s: 0, k: k / .45 * .5 }; } else if (!b.did) { b.did = 1; const T = .95, to = roofClamp((t ? t.pos : b.pos).clone()); if (t) { to.x += clamp(t.vel.x * .4, -3, 3); to.z += clamp(t.vel.z * .4, -3, 3); roofClamp(to); } b.vel.set((to.x - b.pos.x) / T, 21 * T / 2, (to.z - b.pos.z) / T); b.onGround = false; b.air = true; warnAt(to.x, to.z, 6.2, T); }
    else if (b.air) { b.smash = { s: 0, k: clamp(.5 + (k - .45) * .15, 0, .62) }; if (b.onGround && b.vel.y <= 0) { b.air = false; shockwave(b.pos, 6.2, 24 * DM, b, 0xff6040); debris(b.pos, 60, 12, 1, ROCK, .34); dust(b.pos, 26, 7); S.boom(b.pos, .8); shake = 1.2; b.vel.x = b.vel.z = 0; } } else b.smash = { s: 0, k: 1 }; own = b.did && (b.air || k < 1.9); if (!b.air) end();
  } else if (ph === 'spit') { const s = Math.floor((k - .3) / .5) + 1; if (t && k > .3 && b.did < Math.min(3, s)) { b.did++; for (let i = 0; i < (P2 ? 5 : 4); i++) spitAcid(b, new V3(t.pos.x + t.vel.x * .6 + rand(-2.6, 2.6), t.pos.y, t.pos.z + t.vel.z * .6 + rand(-2.6, 2.6))); lunge = 1; } end();
  } else if (ph === 'summon') { lunge = -.8 + Math.sin(now * 16) * .2; shake = Math.max(shake, .12); if (cue(.45)) for (let s = 0; s < 5; s++) { const a = s / 5 * TAU + rand(-.3, .3), z = spawnZombie('runner', new V3(clamp(b.pos.x + Math.cos(a) * 4, -98, -42), Y, clamp(b.pos.z + Math.sin(a) * 4, 88, 128))); if (z) { z.stageId = -1; debris(z.pos, 5, 5, 1, ROCK, .16); dust(z.pos, 3, 1.5, 0x9a9080, 1.6); } } end();
  } else if (ph === 'burrow') { lunge = burrowTick(b, dt, t, FD.burrow - b.phT, DM); if (b.phT <= 0) b.sink = 0; end(); own = true; b.vel.x = b.vel.z = 0;
  } else if (ph === 'split') { lunge = -.5 + Math.sin(now * 9) * .1; const n = story.clones.filter(c => c.alive).length; healTick(b, dt, n); if (!n && k > .3) { message('회복 차단!', '핵이 드러났다', 1.8); fuseNext(b, dist, P2, 'rest'); } else end();
  } else if (ph === 'rest') { rest = 1; face = 0; if (b.phT <= 0) { S.roar(b.pos, 2.2); fuseNext(b, dist, P2, P2 ? null : 'chase'); } } else fuseNext(b, dist, P2, 'chase');
  if (ph !== 'whip') b.fx.reachT = ph === 'stab' ? .4 : 0;
  if (own) { b.vel.y -= 21 * dt; moveEntity(b, dt); } else zWalk(b, dt, mv ? t : null, mv * rotSlow(b), story.FF && story.FF.z);
  if (t && face && !rest) zFace(b, t.pos.x, t.pos.z, dt, face); return { lunge, rest, ph };
}
// ---- the cure takes: it fights it with everything it has left, swells, and comes apart ----
function fuseDie(b) {
  const Y = FY[4], c = b.pos, clear = (a, r, h) => { const p = roofClamp(new V3(c.x + Math.cos(a) * r, Y + h, c.z + Math.sin(a) * r)), o = new V3(c.x, Y + 2.6, c.z), d = p.clone().sub(o), L = d.length(), q = rayMap(o, d.multiplyScalar(1 / L), L); return (q ? q.t / L : 1) * Math.min(1, Math.hypot(p.x - c.x, p.z - c.z) / r); };
  let A = 0, best = -1; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, s = clear(a, 5, 2.4) + clear(a + .5, 9, 1.4) + clear(a - .25, 15, 5) * 1.5; if (s > best) { best = s; A = a; } }
  const P = (a, r, h) => { const p = roofClamp(new V3(c.x + Math.cos(A + a) * r, 0, c.z + Math.sin(A + a) * r)); return [p.x, Y + h, p.z]; }, L = (h, dx = 0) => [c.x + dx, Y + h, c.z];
  story.phase = 'cut'; b.ph = 'die'; b.dieT = 0; b.dieY = Math.atan2(-Math.cos(A), -Math.sin(A)); b.sink = 0; b.smash = null; b.quadT = 0; S.musicStop(9.5); clearAcid(); fzClear(); for (const z of story.pool) if (z.alive && z.pos.distanceTo(c) < 7) parkZombie(z);
  { const q = P(2.6, 12, .05); player.pos.set(q[0], Y + .05, q[2]); player.vel.set(0, 0, 0); player.yaw = Math.atan2(q[0] - c.x, q[2] - c.z); player.pitch = 0; for (const s of story.students) if (s.alive && s.pos.distanceTo(c) < 9) { const a = A + 2.6 + rand(-.5, .5), w = roofClamp(new V3(c.x + Math.cos(a) * 13, Y + .05, c.z + Math.sin(a) * 13)); s.pos.set(w.x, Y + .05, w.z); s.vel.set(0, 0, 0); } }
  playCut([{ p: P(0, 5.2, 2.2), p2: P(.12, 4.2, 2.7), look: L(2.5), d: 2.3, fov: 50 }, { p: P(.45, 9.5, 1.1), p2: P(.62, 8.6, 1.5), look: L(2.3), d: 3.1, fov: 56, shake: .05 }, { p: P(-.2, 5.4, 1), p2: P(-.05, 4.4, .8), look: L(2.8), look2: L(3.2), d: 2.4, fov: 52, shake: .04 }, { p: P(-.25, 14.5, 4.2), p2: P(-.32, 17, 5.6), look: L(2.4), look2: L(3.4), d: 4.6, fov: 58 }], () => {
    if (!story.on) return; fuseBoom(b); b.fin = true; b.prot = 0; b.trans = 0; b.phase = 5; damageBot(b, 1e6, false, { name: '회복제' }, botChest(b)); if (b.alive) killBot(b, '회복제', false, player); b.g.visible = false; b.deathT = 2.4; story.phase = 'fight'; }, { keep: true });
}
function fuseBoom(b) {
  if (b.boomed) return; b.boomed = true; const c = new V3(b.pos.x, FY[4] + 2.4, b.pos.z); b.g.visible = false; debris(c, 170, 15, .95, GIB, .62); debris(new V3(c.x, FY[4], c.z), 60, 11, 1.1, ROCK, .36); for (const q of [0xb4ff3c, 0x60ffa0, 0x9adf3a]) burst(c, 110, null, 18, q, 1.4);
  for (let i = 0; i < 46; i++) puff(c.clone().add(new V3(rand(-2, 2), rand(-2, 2), rand(-2, 2))), new V3(rand(-8, 8), rand(.5, 9), rand(-8, 8)), 1, rand(4, 7), rand(1.4, 3), .6, [0x6fce2a, 0x4a9a22, 0x2e4a1c][i % 3]); shockwave(new V3(b.pos.x, FY[4], b.pos.z), 7, 0, b, 0xb4ff3c); dust(new V3(c.x, FY[4], c.z), 34, 11, 0x6a8a3a, 5);
  for (const h of b.fx.heads) if ((h.grow ?? 1) > .5 && FZ) { const g = h.h.clone(), p = h.g.getWorldPosition(new V3()), a = Math.atan2(p.z - c.z, p.x - c.x); g.scale.setScalar(b.zk.scale * h.k); g.position.copy(p); scene.add(g); b.bits.push({ g, v: new V3(Math.cos(a) * rand(6, 13), rand(7, 14), Math.sin(a) * rand(6, 13)) }); }
  worldFlash(c, 0xb4ff3c, 40, 1.1, 50); S.boom(c, 1.4); S.doorBreak(c); S.squelch(c); shake = 1.6; for (const z of story.pool) if (z.alive) { z.wallT = null; damageBot(z, 1e5, false, { name: '폭발' }, botChest(z), false, true); }
}
function fuseDying(b, dt) {
  const was = b.dieT, k = b.dieT = was + dt, cue = s => was < s && k >= s, Y = FY[4], amp = es(k, 2.2, 3), cr = es(k, 5.3, 6), sw = es(k, 5.4, 7.7), ch = () => new V3(b.pos.x + rand(-1.4, 1.4), Y + rand(.8, 4.4), b.pos.z + rand(-1.4, 1.4));
  if (!b.boomed) {
    b.vel.set(0, b.vel.y - 21 * dt, 0); moveEntity(b, dt); b.yaw = b.dieY + Math.sin(k * 3.7) * .5 * amp * (1 - cr); b.bits = b.bits || []; if (cue(.05)) { S.roar(b.pos, 3); S.squelch(b.pos); } if (cue(2.3) || cue(3.6)) S.roar(b.pos, 2.8); if (cue(5.4)) S.groan(b.pos, 3);
    const BT = .46, j = Math.floor((k - 2.3) / BT), q = ((k - 2.3) % BT) / BT; b.smash = k > 2.3 && k < 5.3 ? { s: j % 3 === 2 ? 0 : j % 2 ? 1 : -1, k: clamp(q * 1.15, 0, 1) } : null; if (k > 2.3 && k < 5.3 && Math.floor((was - 2.3) / BT) !== Math.floor((k - 2.3) / BT)) { const p = new V3(b.pos.x - Math.sin(b.yaw) * 2, Y, b.pos.z - Math.cos(b.yaw) * 2); debris(p, 26, 9, 1.1); dust(p, 10, 3.5); S.doorBreak(p); shake = Math.max(shake, .8); }
    zPose(b, dt, k < 2.3 ? -.6 - Math.sin(k * 30) * .15 : .1, lerp(k < 2.3 ? .1 : .35, -.45, cr)); b.fx.reachT = k > 2.3 ? .35 + .3 * amp : 0; fusionAnim(b, dt, clamp(k / 2, .4, 1)); fusePose(b, dt); if (k < 2.3) b.g.position.y -= 1.5 * (1 - es(k, .1, 1.1)); b.head.rotation.x = .55 * cr + Math.sin(k * 23) * .2 * amp; b.head.rotation.z = Math.sin(k * 17) * .3 * amp;
    b.g.scale.setScalar(b.zk.scale * (1 + sw * .3 + Math.sin(k * 44) * .025 * (amp + sw))); const g = clamp(k / 7.5, 0, 1) * (.6 + .4 * Math.sin(k * (6 + k * 2))); b.mats[0].emissive.setRGB(.06 * g, .34 * g, .03 * g); b._em = -1; shake = Math.max(shake, .1 + .3 * amp + .25 * sw);
    if (Math.random() < dt * (8 + k * 7)) puff(ch(), new V3(rand(-1, 1), rand(.8, 3), rand(-1, 1)), .4, rand(1.6, 3), rand(.8, 1.5), .4 + .2 * sw, Math.random() < .6 ? 0x6fce2a : 0x3a6a22); for (let i = 0; i < 1 + sw * 3; i++) spark(ch(), new V3(rand(-5, 5), rand(1, 7), rand(-5, 5)), 0xb4ff3c, .6, 5);
    for (const [s, i] of [[5.7, 0], [6.1, 3], [6.45, 1], [6.8, 5]]) if (cue(s)) { const h = b.fx.heads[i], p = h.g.getWorldPosition(new V3()); h.grow = -9; burst(p, 40, null, 9, 0xb4ff3c, .8); debris(p, 12, 8, .8, GIB, .2); worldFlash(p, 0xb4ff3c, 14, .25, 16); S.squelch(p); S.boom(p, .35); }
    if (k > 5.4 && (b.hbT = (b.hbT || 0) - dt) <= 0) { b.hbT = lerp(.5, .16, sw); S.heartbeat(); } if (k >= 8.15) fuseBoom(b); return;
  }
  b.g.visible = false; for (const q of b.bits || []) { q.v.y -= 20 * dt; q.g.position.addScaledVector(q.v, dt); q.g.rotation.x += dt * 7; q.g.rotation.z += dt * 5; if (q.g.position.y < Y + .3 && q.v.y < 0 && q.g.position.x > -100 && q.g.position.x < -40) { q.g.position.y = Y + .3; q.v.y *= -.35; q.v.x *= .6; q.v.z *= .6; } }
  if (Math.random() < dt * 14) puff(new V3(b.pos.x + rand(-3, 3), Y + rand(.2, 2), b.pos.z + rand(-3, 3)), new V3(rand(-.6, .6), rand(.5, 1.6), rand(-.6, .6)), 1.4, 5, 2.4, .4, Math.random() < .5 ? 0x5fae2a : 0x33521f);
}
function updateBossZ(b, dt) {
  const Z = b.zk, Y = b.pos.y, t = player.alive ? player : zTarget(b); b.prot = 0;
  const dist = t ? Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) : 99;
  b.stunT -= dt; b.slowT -= dt; b.atkCd -= dt;
  let lunge = 0;
  if (b.zkind === 'shard') { shardTick(b, dt); return; }
  if (b.zkind === 'coach') {
    if (b.bangT > 0) { // locked out: bangs on the stair shutter, then gives up
      const G = storyInfo().G.stairA; b.bangT -= dt; const tg = { pos: new V3(-51.3, 0, -73), fake: true }; const dd = Math.hypot(tg.pos.x - b.pos.x, tg.pos.z - b.pos.z);
      if (dd > .8) zWalk(b, dt, tg, 7, null); else { b.vel.set(0, b.vel.y - 21 * dt, 0); moveEntity(b, dt); b.atkT = (b.atkT || 0) - dt; if (b.atkT <= 0) { b.atkT = rand(.35, .6); S.doorBang(G.c, 1.2); G.jit = .07; setTimeout(() => G.jit = 0, 140); } lunge = Math.abs(Math.sin(now * 9)); }
      zFace(b, -60, -73, dt); zPose(b, dt, lunge, .15); b.head.rotation.x = .1;
      if (b.bangT <= 0) parkZombie(b); return;
    }
    if (game.state !== 'fight' || story.phase !== 'fight' || b.stunT > 0) { b.vel.x = damp(b.vel.x, 0, 8, dt); b.vel.z = damp(b.vel.z, 0, 8, dt); b.vel.y -= 21 * dt; moveEntity(b, dt); if (t) zFace(b, t.pos.x, t.pos.z, dt); zPose(b, dt, b.stunT > 0 ? .6 + Math.sin(now * 20) * .2 : 0, -.1); b.head.rotation.x = -.3; return; }
    if (b.wreck) { b.vel.set(0, b.vel.y - 21 * dt, 0); moveEntity(b, dt); b.atk = 0; if (t) zFace(b, t.pos.x, t.pos.z, dt, 9); zPose(b, dt, .6 + .6 * Math.abs(Math.sin(now * 8)), .45); b.head.rotation.x = .1; return; }
    // ambush: lose him and he comes out of a side door ahead
    for (const a of story.ambush || []) if (!a.done && Math.hypot(player.pos.x - a.at.x, player.pos.z - a.at.z) < 6.5) { a.done = true; if (dist > 11 || !b.los) { placeEnt(b, a.from, 0); b.stunT = 1.15; S.sting(); S.roar(a.from, 1.1); shake = Math.max(shake, .2); burst(new V3(a.from.x, 1.2, a.from.z), 20, null, 6, 0x6a5a4a, .5); message('!!', '', .5); } }
    const spd = (dist > 15 ? Z.spd : lerp(9.4, 12.4, dist / 15)) * (b.slowT > 0 ? .5 : 1) * (dist > 26 && !b.los ? 1.3 : 1) * rotSlow(b); // right behind you as long as you keep running; he gets you when you stop
    if (zWalk(b, dt, t, spd, story.FF && story.FF.p)) b.slowT = Math.max(b.slowT, .3);
    if (b.atk > 0) { b.atk -= dt; lunge = 1 - b.atk / .25; if (b.atk <= 0 && t && Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) < Z.reach + .5) { hurt(t, Z.dmg * (b.mob ? .5 : 1), b, { name: Z.name, melee: true, p: botChest(t) }); S.zbite(null); shake = Math.max(shake, .25); const f = new V3(t.pos.x - b.pos.x, 0, t.pos.z - b.pos.z).normalize(); t.vel.addScaledVector(f, 7); t.vel.y += 3; b.stunT = 1.7; S.roar(b.pos, 1); } }
    else if (t && dist < Z.reach && b.atkCd <= 0) { b.atk = .25; b.atkCd = Z.cd; }
    if (t) zFace(b, t.pos.x, t.pos.z, dt, 10);
    b.sprinting = true; zPose(b, dt, lunge, .5); b.head.rotation.x = .1;
    b.groanT -= dt; if (b.groanT <= 0) { b.groanT = rand(1.2, 2.5); S.groan(b.pos, 1.1); }
    return;
  }
  if (b.zkind === 'pe') {
    const fight = game.state === 'fight' && story.phase === 'fight';
    b.slamCd = (b.slamCd ?? 5) - dt;
    if (b.ph === 'slam') { // arms up, then down: shockwave
      b.phT -= dt; b.vel.x = damp(b.vel.x, 0, 10, dt); b.vel.z = damp(b.vel.z, 0, 10, dt); b.vel.y -= 21 * dt; moveEntity(b, dt);
      const k = 1 - b.phT / .95; lunge = k < .8 ? -k * 1.4 : 1.5; if (t) zFace(b, t.pos.x, t.pos.z, dt, 4);
      if (b.phT <= 0) { b.ph = 'chase'; shockwave(b.pos, 6.5, 20, b); }
      zPose(b, dt, lunge, .2); return;
    }
    if (!fight || b.stunT > 0) { b.vel.x = damp(b.vel.x, 0, 8, dt); b.vel.z = damp(b.vel.z, 0, 8, dt); b.vel.y -= 21 * dt; moveEntity(b, dt); if (t) zFace(b, t.pos.x, t.pos.z, dt); zPose(b, dt, .5, .1); return; }
    if (t && dist < 7 && b.slamCd <= 0 && b.atk <= 0) { b.ph = 'slam'; b.phT = .95; b.slamCd = rand(7, 9); S.roar(b.pos, 1.4); }
    zWalk(b, dt, b.atk > 0 ? null : t, Z.spd * rotSlow(b), story.FF && story.FF.z);
    if (b.atk > 0) { b.atk -= dt; lunge = Math.sin(Math.PI * clamp(1 - b.atk / .6, 0, 1)); if (b.atk <= 0 && t && Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) < Z.reach + .5) { hurt(t, Z.dmg * (b.mob ? .5 : 1), b, { name: Z.name, melee: true, p: botChest(t) }); S.zbite(t === player ? null : t.pos); shake = Math.max(shake, .3); const f = new V3(t.pos.x - b.pos.x, 0, t.pos.z - b.pos.z).normalize(); t.vel.addScaledVector(f, 9); t.vel.y += 4; t.onGround = false; } }
    else if (t && dist < Z.reach && b.atkCd <= 0) { b.atk = .6; b.atkCd = Z.cd; }
    if (t) zFace(b, t.pos.x, t.pos.z, dt, 5);
    zPose(b, dt, lunge, .25);
    b.groanT -= dt; if (b.groanT <= 0) { b.groanT = rand(2.5, 4); S.groan(b.pos, 1.5); }
    return;
  }
  if (b.zkind === 'fusion') {
    const fx = b.fx, Yr = FY[4];
    if (b.cutRise) { // climbing over the parapet in the intro
      b.vel.set(0, 0, 0);
      fusionClimb(b, dt); fusionAnim(b, dt, 0); return;
    }
    if (b.ph === 'die') { fuseDying(b, dt); return; }
    const fight = game.state === 'fight' && story.phase === 'fight';
    if (!fight) { b.vel.x = damp(b.vel.x, 0, 8, dt); b.vel.z = damp(b.vel.z, 0, 8, dt); b.vel.y -= 21 * dt; moveEntity(b, dt); zPose(b, dt, .3, .4); fusionAnim(b, dt, 0); return; }
    if (fuseLate(b, dt, t)) return; if (b.stagT > 0) { b.stagT -= dt; b.vel.x = b.vel.z = 0; b.vel.y -= 21 * dt; moveEntity(b, dt); b.quadT = 1; zPose(b, dt, -.5, .8); fusionAnim(b, dt, 0); fusePose(b, dt); b.head.rotation.z = Math.sin(now * 12) * .3; return; }
    const R = fuseFight(b, dt, t, dist); if (b.trans) return;
    zPose(b, dt, R.lunge, R.rest ? .9 : R.ph === 'split' ? .8 : .45); if (b.sink > 0) b.g.position.y -= b.sink * 4.6;
    fusionAnim(b, dt, R.rest); fusePose(b, dt);
    b.groanT -= dt; if (b.groanT <= 0) { b.groanT = rand(1.5, 3); S.groan(b.pos, 2.2); }
    if (b.pos.y < Yr - 6) { const q = BEATS[BI('fusion')]; placeEnt(b, bp(q, q.bossAt), 0); };
  }
}
// one hand over the parapet, then the other; it hauls itself up in heaves, swings over and drops onto the roof
const CLIMB = { x0: -38.35, top: 1.8, hx: -39.5 };
function climbHand(b, part, side, k, T) {
  const top = _bm.set(CLIMB.hx, FY[4] + CLIMB.top, b.climbZ + side * 1.05), low = _bg.set(-38.1, FY[4] - 2.6, b.climbZ + side * 1.3); low.lerp(top, k); low.y += Math.sin(Math.PI * k) * 1.1; low.x += Math.sin(Math.PI * k) * .3;
  b.arms.worldToLocal(low); if (T) low.lerp(T, T.k || 0); const L = low.distanceTo(part.sh); botArm(part, part.sh, low, side > 0 ? BPOLE_R : BPOLE_L, Math.max(.3, L * .505)); part.hand.rotation.set(-b.arms.rotation.x * .5 + (1 - k) * 1.2, 0, 0);
}
function fusionClimb(b, dt) {
  const Y = FY[4], cue = (t, f) => { if (b.climbT >= t && b.climbT - dt < t) f(); };
  if (b.cutRise !== 2) { b.pos.y = Y - 7; b.g.position.copy(b.pos); return; }
  if (b.climbT == null) { b.climbT = 0; b.climbZ = b.pos.z; } b.climbT += dt; const t = b.climbT;
  const slap = s => { const p = new V3(CLIMB.hx, Y + CLIMB.top, b.climbZ + s * 1.05); shake = Math.max(shake, .3); S.doorBreak(p); burst(p, 34, new V3(-.3, 1, 0), 6, 0xb8b0a0, .8); for (let i = 0; i < 7; i++) puff(p, new V3(rand(-2, 1), rand(.3, 1.4), rand(-1.5, 1.5)), .3, 1.7, rand(.6, 1.1), .5, 0x9a948a); };
  cue(.85, () => slap(-1)); cue(1.95, () => slap(1)); cue(2.7, () => S.groan(b.pos, 2.4)); cue(3.7, () => { S.groan(b.pos, 2.6); shake = Math.max(shake, .12); }); cue(4.7, () => S.roar(b.pos, 2));
  const up = es(t, 2.3, 3.1) * .42 + es(t, 3.5, 4.3) * .58, over = es(t, 4.5, 5.5), fall = clamp((t - 5.5) / .42, 0, 1);
  b.pos.set(lerp(lerp(CLIMB.x0, -39.7, over), -42.9, fall), lerp(lerp(Y - 3.9, Y - .55, up), Y + 1.75, over) + (fall > 0 ? Math.sin(fall * Math.PI) * .5 - 1.75 * fall * fall : 0), b.climbZ);
  cue(5.92, () => { shockwave(new V3(b.pos.x, Y, b.pos.z), 5, 0, b, 0xff6040); shake = .55; }); cue(6.5, () => { S.roar(b.pos, 2.6); shake = Math.max(shake, .35); });
  const land = clamp((t - 5.92) / .5, 0, 1), roar = es(t, 6.35, 6.7) * (1 - es(t, 8.2, 8.8));
  b.vel.set(0, 0, 0); b.onGround = true; b.walk = 0; b.aimPitch = 0; animateBotBody(b, dt); b.g.position.copy(b.pos);
  b.torso.rotation.set(-.2 - .3 * up * (1 - fall) - .5 * Math.sin(Math.PI * land) + .45 * roar, 0, Math.sin(t * 5) * .06 * (1 - over)); attachTop(b); b.arms.rotation.x = 0;
  b.head.rotation.x = .25 * (1 - over) + .4 * roar; b.head.rotation.z = Math.sin(t * 3) * .15;
  const kick = (1 - fall) * up; for (const s of [0, 1]) { const w = Math.max(0, Math.sin(t * 5 + s * Math.PI)); b.legs[s].rotation.x = kick * (.3 + w * .9) + .7 * Math.sin(Math.PI * land); b.knees[s].rotation.x = -kick * (.3 + w * .8) - 1.3 * Math.sin(Math.PI * land); }
  b.g.updateMatrixWorld(true);
  const rest = s => { const v = new V3(s * (.2 + .5 * roar), -.12 + .32 * roar, -.42 + .4 * roar); v.k = es(t, 5.35, 5.75); return v; };
  climbHand(b, b.armR, 1, easeSlam(seg(t, .3, .87)), rest(1)); climbHand(b, b.armL, -1, easeSlam(seg(t, 1.4, 1.97)), rest(-1));
}
function fusionAnim(b, dt, rest) {
  const fx = b.fx; if (!fx) return; b.coreK = damp(b.coreK || 0, rest, 6, dt); const k = b.coreK;
  for (const r of fx.ribs) r.g.rotation.y = -r.side * k * 1.25;
  fx.core.scale.setScalar(1 + k * .6 + Math.sin(now * (rest ? 14 : 5)) * .08); fx.coreM.emissiveIntensity = .6 + k * 2.4 + Math.sin(now * 14) * .3 * k; fx.glow.material.opacity = .3 + k * .7; fx.glow.scale.setScalar(.6 + k * 1.2);
  fx.blob.scale.set(1 + Math.sin(now * 3) * .04, 1 + Math.sin(now * 3 + 1) * .05, 1);
  regaliaAnim(b, k, dt);
  fx.arms.forEach((a, i) => { a.g.rotation.x = a.rx + Math.sin(now * 3.1 + i * 1.7) * .3; a.f.rotation.x = -.8 + Math.sin(now * 4.3 + i * 2.3) * .45; });
}

// ---- the last hour: climbing infected, the fusion's later phases, the ride out ----
// the outer wall: they come up hand over hand, get an arm over the edge and roll onto the roof
function roofClimb(b) {
  const q = Math.random(), side = q < .37 ? 0 : q < .74 ? 1 : 2, W = side === 0 ? { x: -100.5, z: rand(90, 129), nx: -1, nz: 0 } : side === 1 ? { x: -39.5, z: rand(90, 129), nx: 1, nz: 0 } : { x: rand(-97, -43), z: 130.5, nx: 0, nz: 1 };
  b.wall = W; b.wallT = 0; b.wallD = rand(1.3, 2.1); b.fallX = W.nx * 1.5; b.fallV = 0; placeEnt(b, new V3(W.x + W.nx * .75, FY[4] - 3.2, W.z + W.nz * .75), Math.atan2(W.nx, W.nz));
}
function wallTick(b, dt) {
  b.wallT += dt; const W = b.wall, Y = FY[4], D = b.wallD, t = b.wallT, up = clamp(t / D, 0, 1), over = clamp((t - D) / .55, 0, 1), e = over * over * (3 - 2 * over), out = lerp(.62, -1.05, e);
  const heave = up + Math.sin(up * 6 * Math.PI) * .025; b.vel.set(0, 0, 0); b.onGround = false;
  b.pos.set(W.x + W.nx * out, lerp(Y - 3.2, Y + .55, heave) + e * 1.45, W.z + W.nz * out);
  if (Math.random() < dt * 5) puff(new V3(W.x + W.nx * .3, b.pos.y + 1, W.z + W.nz * .3), new V3(0, -.6, 0), .1, .5, .6, .35, 0x8a8478);
  animateBotBody(b, dt); const s = Math.sin(up * 6 * Math.PI); b.torso.rotation.x = -.15 - e * .8; b.head.rotation.x = .35 - e * .5; attachTop(b); b.arms.rotation.x = 0;
  poseArms(b, .2, .42 + s * .24 - e * .5, -.34, -.2, .42 - s * .24 - e * .5, -.34);
  for (const k of [0, 1]) { const v = Math.max(0, k ? s : -s); b.legs[k].rotation.x = .25 + v * .9 + e * .6; b.knees[k].rotation.x = -.35 - v * 1.1 - e * .5; }
  if (over >= 1) { b.wallT = null; b.vel.set(-W.nx * 3, .5, -W.nz * 3); b.g.rotation.set(0, b.yaw, 0); if (b.mo) b.mo.fresh = true; }
}
// -- pieces --
const VIAL_M = new THREE.MeshStandardMaterial({ color: 0x40ffa0, emissive: 0x20ff90, emissiveIntensity: 1.6, roughness: .2 }), VCAP_M = new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: .4 });
function makeVial() {
  const g = new THREE.Group(), box = (w, h, d, y, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.y = y; g.add(o); }; box(.14, .34, .14, 0, VIAL_M); box(.17, .06, .17, .2, VCAP_M); box(.17, .06, .17, -.2, VCAP_M); box(.03, .16, .03, -.3, VCAP_M);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0x40ffa0, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(1.5); g.add(gl); return g;
}
function heartOrb(r) {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x8a1410, emissive: 0xff2a10, emissiveIntensity: 1.8, roughness: .22 });
  for (const [w, h, d, x, y, z, a] of [[1, 1.1, .9, 0, 0, 0, .3], [.5, .5, .5, .45, .3, .1, .9], [.45, .5, .45, -.4, -.3, -.2, .5], [.25, .5, .25, .1, .75, 0, .1]]) { const o = new THREE.Mesh(new THREE.BoxGeometry(w * r, h * r, d * r), m); o.position.set(x * r, y * r, z * r); o.rotation.set(a, a * 2, a); g.add(o); }
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0xff4020, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(r * 4); g.add(gl); g.userData = { m, gl }; return g;
}
function fuseBody(b, on) { // in the sky only the heart is left of it
  const core = b.fx.core; for (const c of b.g.children) if (c !== b.fx.root && c !== b.fx.sky) c.visible = on; for (const c of b.fx.root.children) c.visible = on;
  if (!b.fx.sky) { b.fx.sky = heartOrb(.8); b.fx.sky.position.y = 1.12; b.g.add(b.fx.sky); } b.fx.sky.visible = !on; b.fly = !on; core.visible = on;
}
function clearFinale() { fzClear(); for (const s of story.shards || []) parkZombie(s); for (const d of story.drops || []) scene.remove(d.g); story.drops = []; for (const z of story.pool) dropCarrier(z); story.vial = false; story.canInject = false; if (story.mark) story.mark.visible = false; }
function dropCarrier(z) { z.carrier = false; if (z.vial) z.vial.visible = false; }
// emptying the bar ends a phase; the next one starts with a full bar again
function fuseCap(b, dmg) {
  if (b.fin) return dmg; if (b.trans) return 0;
  const lo = 1, d = Math.min(dmg, b.hp - lo); if (b.hp - d <= lo + .5) b.trans = 1; return Math.max(0, d);
}
const roofClamp = p => { p.x = clamp(p.x, -97, -43); p.z = clamp(p.z, 90, 127); return p; };
// phase 2: under the floor, then out of it beneath you
function burrowTick(b, dt, t, k, DM) {
  const Y = FY[4]; if (!story.mark) { story.mark = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 40), new THREE.MeshBasicMaterial({ color: 0xff5030, transparent: true, opacity: .7, side: THREE.DoubleSide, depthWrite: false })); story.mark.rotation.x = -Math.PI / 2; scene.add(story.mark); } const M = story.mark; if (!M.parent) scene.add(M);
  if (k < .8) { b.sink = ease(k / .8); if (Math.random() < .7) puff(new V3(b.pos.x + rand(-1.4, 1.4), Y + .2, b.pos.z + rand(-1.4, 1.4)), new V3(0, 1, 0), .3, 1.8, .6, .5, 0x8a8070); shake = Math.max(shake, .06); return -.8; }
  if (k < 2.4) {
    b.sink = 1; if (t && k < 1.95) { b.pos.x = damp(b.pos.x, t.pos.x + t.vel.x * .25, 5, dt); b.pos.z = damp(b.pos.z, t.pos.z + t.vel.z * .25, 5, dt); roofClamp(b.pos); }
    M.visible = true; M.position.set(b.pos.x, Y + .06, b.pos.z); const lock = k > 1.95; M.material.opacity = lock ? .55 + Math.sin(now * 40) * .4 : .35; M.scale.setScalar(lock ? 1.25 : 1); shake = Math.max(shake, lock ? .1 : .035);
    puff(new V3(b.pos.x + rand(-1.8, 1.8), Y + .15, b.pos.z + rand(-1.8, 1.8)), new V3(rand(-1, 1), rand(.6, lock ? 3 : 1.4), rand(-1, 1)), .2, 1.3, .5, .5, 0x8a8070); if (Math.random() < dt * 6) S.doorBang({ x: b.pos.x, y: Y, z: b.pos.z }, .5); return -.8;
  }
  if (b.did !== 1) { b.did = 1; M.visible = false; b.pos.y = Y + .05; b.vel.y = 9.5; b.onGround = false; shockwave(b.pos, 5, 28 * DM, b, 0xff5030); const p = new V3(b.pos.x, Y, b.pos.z); debris(p, 130, 14, 1.15, ROCK, .5); dust(p, 40, 9, 0x9a9080, 5); dust(p, 14, 3, 0x6e6658, 6); burst(new V3(b.pos.x, Y + .5, b.pos.z), 90, new V3(0, 1, 0), 13, 0x8a8070, 1); S.boom(p, 1.2); S.doorBreak(p); S.roar(b.pos, 2.4); shake = 1.7;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rand(-.4, .4), d = rand(5, 11), x = clamp(p.x + Math.cos(a) * d, -98, -42), z = clamp(p.z + Math.sin(a) * d, 89, 128); warnAt(x, z, 1.3, rand(.8, 1.25), () => { const q = new V3(x, Y, z); debris(q, 12, 6, .8, ROCK, .34); dust(q, 5, 2, 0x9a9080, 2); S.doorBang(q, .8); shake = Math.max(shake, .3); fzHit(q, 1.3, 11 * DM, '돌덩이', { high: 1.6 }); }, 0xffa040); } }
  b.sink = Math.max(0, 1 - (k - 2.4) / .16); return 1.2;
}
// phase 2: it tears itself apart, and feeds on the pieces while they live
function splitStart(b) {
  S.roar(b.pos, 2.4); S.squelch(b.pos); message('분신!', '분신을 없애 회복을 끊어라', 2.4); shake = Math.max(shake, .25); burst(botChest(b), 80, null, 9, 0x9adf3a, .9);
  story.clones.forEach((c, i) => {
    if (c.alive) return; const Z = ZK.clone, a = b.yaw + (i ? 1.6 : -1.6); c.zk = Z; c.zkind = 'clone'; reviveBot(c); stripKit(c); c.pooled = false; c.name = Z.name; c.hp = c.maxHp = Z.hp; c.hs = Z.scale; c.r = .5; c.g.scale.setScalar(Z.scale); c.spdMul = 1; c.gait = 2; c.wide = 1.3; if (c.mo) c.mo.fresh = true; c.atk = 0; c.atkCd = 1; c.losT = 0; c.lane = i ? .9 : -.9; c.wallT = null; c.cling = null; c.stageId = -1;
    placeEnt(c, roofClamp(new V3(b.pos.x - Math.sin(a) * 3.4, FY[4] + .05, b.pos.z - Math.cos(a) * 3.4)), b.yaw); c.vel.y = 5; c.onGround = false; c.g.visible = true;
  });
}
function healTick(b, dt, n) {
  if (!n) return; b.hp = Math.min(b.maxHp, b.hp + 34 * n * dt);
  for (const c of story.clones) if (c.alive && Math.random() < dt * 26) { const p = botChest(c), v = botChest(b).sub(p).multiplyScalar(1.6); spark(p, v, 0x60ff8a, .6, 0); }
}
// phase changes, the sky phase, the fall and the cure. Returns true while it runs the show.
function fuseLate(b, dt, t) {
  const Y = FY[4], climb = (max, every) => { b.spT -= dt; if (b.spT > 0) return; b.spT = every * rand(.7, 1.3); let n = 0; for (const z of story.pool) if (z.alive && !z.special) n++; if (n < max) { const z = spawnZombie(Math.random() < .6 ? 'runner' : 'walker'); if (z) z.stageId = -1; } };
  if (b.trans === 1) { b.trans = 2; for (const c of story.clones) if (c.alive) { burst(botChest(c), 40, null, 7, 0x9adf3a, .7); parkZombie(c); } b.ph = 'trans'; b.phT = b.phase === 3 ? 0 : 2.4; b.sink = 0; b.air = false; b.smash = null; b.quadT = 0; b.quad = 0; b.spin = 0; b.fx.reachT = 0; fzClear(); if (story.mark) story.mark.visible = false; if (b.phase < 3) { S.roar(b.pos, 2.8); S.sting(); shake = Math.max(shake, .4); } }
  if (b.ph === 'trans') {
    b.phT -= dt; const k = 1 - b.phT / 2.4;
    if (b.phase < 3) { b.hp = Math.max(1, b.maxHp * clamp(k * 1.15, 0, 1)); b.vel.set(0, b.vel.y - 21 * dt, 0); moveEntity(b, dt); shake = Math.max(shake, .08 + k * .1); zPose(b, dt, -1 - Math.sin(now * 30) * .15, -.1); fusionAnim(b, dt, k); b.g.scale.setScalar(b.zk.scale * (1 + Math.sin(now * 28) * .02 + k * .08)); if (Math.random() < .5) spark(botChest(b), new V3(rand(-5, 5), rand(0, 6), rand(-5, 5)), 0xff4020, .5, 5); }
    if (b.phT > 0) return true;
    b.g.scale.setScalar(b.zk.scale); b.trans = 0; b.did = 0; b.cyc = 0; b.coreHit = false; b.phase++;
    if (b.phase === 2) { story.fph = 2; b.ph = 'burrow'; b.phT = FD.burrow; b.phK = 0; b.patN = 5; message('2페이즈', '바닥을 조심하고, 분신을 없애라', 2.6); shockwave(b.pos, 7, 14, b, 0xff6040); }
    else if (b.phase === 3) startSky(b); else fallDown(b);
    return true;
  }
  if (b.ph === 'sky') {
    // the heart circles over the roof; its pieces dive, acid rains and the walls are alive
    b.skyA += dt * .38; const cx = -70 + Math.cos(b.skyA) * 15, cz = 109 + Math.sin(b.skyA * 1.3) * 11, tx = t ? lerp(cx, t.pos.x, .35) : cx, tz = t ? lerp(cz, t.pos.z, .35) : cz;
    b.pos.x = damp(b.pos.x, tx, 1.2, dt); b.pos.z = damp(b.pos.z, tz, 1.2, dt); b.pos.y = damp(b.pos.y, Y + 3.6 + Math.sin(now * 1.3) * .9, 2, dt); b.vel.set(0, 0, 0); b.g.position.copy(b.pos); b.g.rotation.set(0, now * .7, 0);
    const o = b.fx.sky, fl = b.hitFlash > 0; b.hitFlash -= dt; o.scale.setScalar(1 + Math.sin(now * 7) * .07); o.userData.m.emissiveIntensity = fl ? 4 : 1.8 + Math.sin(now * 7) * .5; if (Math.random() < dt * 18) spark(new V3(b.pos.x, b.pos.y + 2.4, b.pos.z), new V3(rand(-2, 2), rand(-3, 0), rand(-2, 2)), 0xff5030, .5, 6);
    b.acT -= dt; if (b.acT <= 0 && t) { b.acT = rand(2.3, 3.3); const from = new V3(b.pos.x, b.pos.y + 2, b.pos.z); for (let i = 0; i < 4; i++) spitAcid(b, new V3(t.pos.x + t.vel.x * .5 + rand(-5, 5), Y, t.pos.z + t.vel.z * .5 + rand(-4, 4)), from); }
    climb(17, .6); b.groanT -= dt; if (b.groanT <= 0) { b.groanT = rand(2, 4); S.groan(b.pos, 2.4); } return true;
  }
  if (b.ph === 'down') {
    b.phT -= dt; b.vel.x = damp(b.vel.x, 0, 6, dt); b.vel.z = damp(b.vel.z, 0, 6, dt); b.vel.y -= 21 * dt; const was = b.onGround; moveEntity(b, dt); if (!was && b.onGround) { shockwave(b.pos, 5, 0, b, 0xff6040); }
    zPose(b, dt, -.1 + Math.sin(now * 3) * .05, 1); b.g.position.y -= 1.5; b.head.rotation.x = -.4; fusionAnim(b, dt, .5);
    climb(27, .3); cureTick(b, dt); b.groanT -= dt; if (b.groanT <= 0) { b.groanT = rand(1.5, 3); S.groan(b.pos, 2.6); }
    b.acT -= dt; if (b.acT <= 0 && t) { b.acT = rand(2.8, 4); for (let i = 0; i < 3; i++) { const r = i * 2.2, x = clamp(t.pos.x + t.vel.x * .5 + rand(-r, r), -98, -42), z = clamp(t.pos.z + t.vel.z * .5 + rand(-r, r), 89, 128); setTimeout(() => { if (b.alive && b.ph === 'down') warnAt(x, z, 1.45, .85, () => spikeAt(x, z, 11)); }, i * 180); } }
    if (b.phT <= 0 && b.ph === 'down') { b.hp = Math.round(b.maxHp * .12); clearFinale(); usePrompt(false); S.music('fusion'); message('융합체가 되살아났다!', '다시 떨어뜨려라', 2.6); b.phase = 3; startSky(b); }
    return true;
  }
  if (b.ph !== 'rest') climb(b.phase >= 2 ? 9 : 6, 1.5); return false;
}
function startSky(b) {
  story.fph = 3; b.ph = 'sky'; b.phT = 0; b.skyA = Math.atan2(b.pos.z - 109, b.pos.x + 70); b.acT = 2; b.spT = 0; b.trans = 0; const c = botChest(b); burst(c, 120, null, 12, 0xff4020, 1); burst(c, 60, null, 9, 0x9adf3a, .9); worldFlash(c, 0xff4020, 14, .5, 24); S.squelch(c); S.sting(); fuseBody(b, false); b.pos.y += 1; b.r = .5;
  message('3페이즈', '핵이 갈라졌다! 하늘을 쏴라', 2.8);
  story.shards.forEach((s, i) => { reviveBot(s); s.pooled = false; s.name = '핵 조각'; s.hp = s.maxHp = 1e6; s.hs = .8; s.g.scale.setScalar(1); s.g.visible = true; for (const q of s.g.children) q.visible = q === s.orb; s.st = 'orbit'; s.dv = 3 + i * 1.6; s.ac = 3 + i * 1.8; placeEnt(s, c.clone(), 0); });
}
function shardTick(s, dt) {
  const f = story.bosses.fusion, i = story.shards.indexOf(s); if (!s.alive) return; if (!f.alive || f.ph !== 'sky') { parkZombie(s); return; }
  s.vel.set(0, 0, 0); s.prot = 0; s.burnT = 0; const a = now * .95 + i * Math.PI / 2, R = 5 + Math.sin(now * .8 + i) * 1.8, home = _bm.set(f.pos.x + Math.cos(a) * R, f.pos.y + 1.6 + Math.sin(now * 1.7 + i * 2) * 1.1, f.pos.z + Math.sin(a) * R); let hot = 1;
  if (s.st === 'orbit') {
    s.pos.x = damp(s.pos.x, home.x, 3, dt); s.pos.y = damp(s.pos.y, home.y, 3, dt); s.pos.z = damp(s.pos.z, home.z, 3, dt);
    s.ac -= dt; if (s.ac <= 0) { s.ac = rand(6, 9); const t = Math.random() < .7 && player.alive ? player : zTarget(f); if (t) spitAcid(f, new V3(t.pos.x + rand(-3, 3), FY[4], t.pos.z + rand(-3, 3)), new V3(s.pos.x, s.pos.y + .7, s.pos.z)); }
    s.dv -= dt; if (s.dv <= 0) { s.st = 'aim'; s.at = .85; s.tg = Math.random() < .75 && player.alive ? player : zTarget(f); S.beep(420, .2, .15); }
  } else if (s.st === 'aim') { s.at -= dt; hot = 2.6; s.pos.y += dt * 1.5; if (s.at <= 0) { const t = s.tg; if (!t || !t.alive) { s.st = 'orbit'; s.dv = 2; } else { s.st = 'dive'; s.at = 1.4; s.dir = new V3(t.pos.x - s.pos.x, t.pos.y + .35 - s.pos.y, t.pos.z - s.pos.z).normalize(); S.whoosh(s.pos, .8); } } }
  else { s.at -= dt; hot = 2; s.pos.addScaledVector(s.dir, 19 * dt); spark(new V3(s.pos.x, s.pos.y + .75, s.pos.z), new V3(0, 0, 0), 0xff5030, .35, 0);
    for (const e of [player, ...story.students]) if (e.alive && s.at > 0 && Math.hypot(e.pos.x - s.pos.x, e.pos.z - s.pos.z) < 1.15 && Math.abs(e.pos.y + .5 - s.pos.y) < 1.4) { hurt(e, ZK.shard.dmg, f, { name: '핵 조각', p: botChest(e) }); e.vel.addScaledVector(s.dir, 6); e.vel.y = Math.max(e.vel.y, 3); s.at = 0; }
    if (s.pos.y < FY[4] + .1) { burst(s.pos, 22, new V3(0, 1, 0), 6, 0xff5030, .5); s.at = 0; } if (s.at <= 0) { s.pos.y = Math.max(s.pos.y, FY[4] + .2); s.st = 'orbit'; s.dv = rand(4.5, 7); } }
  s.flash = (s.flash || 0) - dt; s.g.position.copy(s.pos); s.orb.rotation.set(now * 2 + i, now * 3, 0); s.orb.scale.setScalar(1 + (hot - 1) * .25 + Math.sin(now * 9 + i) * .06); s.orb.userData.m.emissiveIntensity = s.flash > 0 ? 4 : 1.8 * hot; s.mf.visible = false;
}
function fallDown(b) {
  b.phase = 4; b.hp = 1; b.ph = 'down'; b.phT = 30; b.r = .7; fuseBody(b, true); for (const s of story.shards) if (s.alive) { burst(s.pos, 30, null, 7, 0xff4020, .7); parkZombie(s); } for (const a of story.acid) a.t = 9;
  roofClamp(b.pos); let q = b.pos.clone(); for (let i = 0; i < 40 && overlapAny(q.x, FY[4] + .3, q.z, 1.1, 2.5); i++) q = roofClamp(new V3(b.pos.x + rand(-1, 1) * (2 + i * .3), b.pos.y, b.pos.z + rand(-1, 1) * (2 + i * .3))); b.pos.copy(q); b.vel.set(0, -4, 0); b.onGround = false;
  S.roar(b.pos, 2.6); shake = Math.max(shake, .5); b.acT = 3.5; S.musicStop(2.5); S.music('terror'); message('최후의 발악', '회복제를 가진 좀비를 잡아, 융합체에게 꽂아라', 3.6); storySay([['서연', '초록색 약병! 저걸 가진 놈을 잡아!'], ['민준', '30초밖에 없어! 다시 일어나기 전에!']], true); b.carT = 0;
}
// the cure: some of them still carry one from the science room
function cureTick(b, dt) {
  const al = story.pool.filter(z => z.alive && !z.special && z.wallT == null && !z.carrier && z.zkind !== 'brute'), car = story.pool.filter(z => z.carrier && z.alive); b.carT -= dt;
  if (!story.vial && car.length + story.drops.length < 3 && b.carT <= 0 && al.length) {
    b.carT = 1.2; al.sort((p, q) => p.pos.distanceTo(player.pos) - q.pos.distanceTo(player.pos)); const z = al[Math.min(al.length - 1, (Math.random() * 4) | 0)]; z.carrier = true; z.name = '💉 회복제'; z.hp = Math.min(z.hp, 110);
    if (!z.vial) { z.vial = makeVial(); z.vial.scale.setScalar(1.1); z.vial.position.set(0, .3, .32); z.torso.add(z.vial); } z.vial.visible = true;
  }
  for (const z of story.pool) if (z.carrier && !z.alive && !z.pooled) { dropCarrier(z); const g = makeVial(), p = roofClamp(new V3(z.pos.x, FY[4] + .55, z.pos.z)); g.position.copy(p); scene.add(g); story.drops.push({ g }); S.pickup(); }
  for (let i = story.drops.length - 1; i >= 0; i--) { const g = story.drops[i].g; g.rotation.y += dt * 2.5; g.position.y = FY[4] + .6 + Math.sin(now * 4) * .1; if (!story.vial && player.alive && Math.hypot(g.position.x - player.pos.x, g.position.z - player.pos.z) < 1.9) { story.vial = true; scene.remove(g); story.drops.splice(i, 1); S.pickup(); message('회복제 획득', '융합체에게 가서 G', 2.2); } }
  story.canInject = story.vial && player.alive && Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z) < 3.8; usePrompt(story.canInject, '회복제 꽂기', '융합체'); if (story.vial && Math.random() < dt * 14) spark(new V3(b.pos.x + rand(-1, 1), b.pos.y + 2 + rand(0, 1), b.pos.z + rand(-1, 1)), new V3(0, 3, 0), 0x40ffa0, .7, 0);
}
function injectBoss() {
  const b = story.bosses.fusion; if (!b.alive || b.ph !== 'down') return; story.vial = false; story.canInject = false; usePrompt(false); vmImpulse([0, .04, -.22, .1, 0, 0]); S.stab(); burst(botChest(b), 50, null, 7, 0x40ffa0, .8); clearFinale(); fuseDie(b);
}
// ---- the ride: the helicopter lifts off with the dead hanging from it ----
const RIDE_MANY = 5, RIDE_N = 16, RIDE_SLOT = []; for (const x of [-1, 1]) for (const z of [-1.7, -.85, 0, .85, 1.7]) RIDE_SLOT.push([x * 1.62, -.62, z]); for (const x of [-1, 1]) for (const z of [-1.3, 0, 1.3]) RIDE_SLOT.push([x * 2, -1.2, z]);
function boardHeli(retry) {
  const si = storyInfo(), H = si.heli; story.rideCk = true; story.phase = 'ride'; story.t = 0; clearAcid(); S.music('heli'); input.keys = retry ? {} : input.keys;
  H.g.visible = true; H.g.position.copy(si.heliPad); H.g.rotation.set(0, Math.PI, 0); player.slideT = player.dashT = 0; if (!retry) player.hp = Math.max(player.hp, 70); updateHP(); story.inf = Math.min(story.inf, 40);
  story.ride = { t: 0, on: 0, killed: 0, sent: 0, total: RIDE_N, open: true, next: .8, run: 0, over: 0, alt: 0, z: 0, tilt: 0, lx: 0, lz: 0, crash: 0, slot: RIDE_SLOT.map(() => null) };
  for (const z of story.pool) if (z.alive && z.wallT != null) parkZombie(z);
  message('이륙!', '매달린 좀비를 모두 떨쳐내라', 3); storySay([['무전', '너무 무겁다! 매달린 것들을 떼어내!'], ['민준', '양쪽 문이야! 떨어뜨려!!']], true);
}
function rideStudent(b, dt) {
  const g = storyInfo().heli.g, i = b.idx; b.pos.set(i % 2 ? .8 : -.8, .86, i < 2 ? 1.75 : -1.75); g.localToWorld(b.pos); b.prot = .5; b.vel.set(0, 0, 0); b.onGround = true; b.yaw = g.rotation.y + (i < 2 ? 0 : Math.PI); b.cutTo = null; if (b.mo) b.mo.fresh = true; animateBotBody(b, dt); b.pose = 'kneel'; personPose(b); b.pose = '';
}
function ridePlayer(dt) {
  const R = story.ride, g = storyInfo().heli.g, c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y), sp = .34, vx = player.vel.x * sp * dt, vz = player.vel.z * sp * dt;
  R.lx = clamp(R.lx + vx * c - vz * s, -.95, .95); R.lz = clamp(R.lz + vx * s + vz * c, -1.05, 1.05);
  player.pos.set(R.lx, .87, R.lz); g.updateMatrixWorld(true); g.localToWorld(player.pos); player.vel.y = 0; player.onGround = true; player.dashT = 0; player.slideT = 0;
}
function rideTick(dt) {
  const R = story.ride, si = storyInfo(), H = si.heli.g, pad = si.heliPad; if (!R) return; R.t += dt;
  R.on = 0; for (let i = 0; i < R.slot.length; i++) { const z = R.slot[i]; if (!z) continue; if (!z.alive || z.cling == null) { if (!z.alive) R.killed++; R.slot[i] = null; } else R.on++; }
  if (!R.crash && story.phase === 'ride') {
    if (R.open) {
      // the ones on the roof run for it and jump up from right beside it
      R.next -= dt; R.run -= dt; const near = story.pool.filter(q => q.alive && !q.special && !q.cling && q.wallT == null && q.zkind !== 'brute');
      if (R.next <= 0 && R.t > 1) { let bi = -1, bz = null, bd = 3.3; R.slot.forEach((o, i) => { if (o) return; const w = H.localToWorld(new V3(...RIDE_SLOT[i])); for (const q of near) { const d = Math.hypot(q.pos.x - w.x, q.pos.z - w.z); if (d < bd) { bd = d; bi = i; bz = q; } } });
        if (bz) { const z = bz; dropCarrier(z); z.stageId = -1; z.hp = z.maxHp = 110; z.cling = { i: bi, t: 0, from: z.pos.clone(), up: 0, cd: rand(1, 2.5) }; z.fallV = 0; z.fallX = RIDE_SLOT[bi][0] * -1.2; R.slot[bi] = z; R.sent++; R.next = .28; } }
      if (R.run <= 0 && near.length < R.total - R.sent) { R.run = .25; const a = rand(0, TAU), q = roofClamp(new V3(pad.x + Math.cos(a) * 12, FY[4] + .02, pad.z + Math.sin(a) * 12)); if (!overlapAny(q.x, q.y + .3, q.z, .45, 1.4)) spawnZombie('runner', q); }
      if (R.sent >= RIDE_N || R.t > 9 && R.sent) { R.open = false; R.total = R.sent; }
    }
    const many = R.on >= RIDE_MANY; R.over = R.open ? 0 : clamp(R.over + (many ? dt : -dt), 0, 31); if (many && R.over > 15 && !R.said) { R.said = true; storySay([['무전', '고도가 안 올라간다! 이대로면 추락한다!']], true); }
    if (many && Math.random() < dt * 1.2) S.beep(880, .12, .18);
    if (R.over >= 30) { R.crash = .001; story.phase = 'fail'; story.failT = 5.2; S.music(null); S.sting(); message('추락', '좀비를 너무 오래 매달고 있었다', 4); }
    else if (!R.open && R.killed >= R.total) { story.kills = 0; message('모두 떨쳐냈다!', '', 1.6); storyClear(); return; }
  }
  const pr = R.open ? 0 : R.killed / R.total;
  if (R.crash) {
    R.crash += dt; const k = R.crash; R.alt += (-1 - k * 5) * dt; R.spin = (R.spin || 0) + k * 2.2 * dt; R.tilt = damp(R.tilt, .55, 1.5, dt); shake = Math.max(shake, .15 + k * .06); if (Math.random() < .6) puff(H.position.clone().add(new V3(0, 3, 0)), new V3(rand(-1, 1), 2, rand(-1, 1)), .5, 3, 1, .6, 0x2a2624);
    if (R.alt < .3 && !R.boom) { R.boom = true; R.alt = .3; const c = H.position.clone().add(new V3(0, 1, 0)); worldFlash(c, 0xffa050, 20, .7, 40); burst(c, 120, null, 16, 0xff8030, 1.1); for (let i = 0; i < 22; i++) puff(c, new V3(rand(-6, 6), rand(1, 7), rand(-6, 6)), .8, 4, 1.4, .6, i % 2 ? 0xff7a30 : 0x2a2624); S.doorBreak(c); shake = 1; if (player.alive) { player.hp = 0; player.alive = false; player.deathT = 0; stopSaw(); stopFlame(); stopSpin(); updateHP(); } for (const z of R.slot) if (z) parkZombie(z); }
  } else { const want = R.open ? 1.75 : 9 + pr * 24 - Math.max(0, R.on - 4) * .3; R.alt = damp(R.alt, want, R.open ? 1.2 : .5, dt); R.z = damp(R.z, R.open ? 0 : 6 + pr * 30, .4, dt); let bal = 0; for (let i = 0; i < R.slot.length; i++) if (R.slot[i]) bal += Math.sign(RIDE_SLOT[i][0]); R.tilt = damp(R.tilt, clamp(bal * .022, -.16, .16) + Math.sin(now * 1.7) * .02 * (1 + R.on * .12), 2, dt); }
  H.visible = true; H.position.set(pad.x + Math.sin(now * .6) * .7 * Math.min(1, R.t / 3), pad.y + R.alt + Math.sin(now * 1.9) * .1, pad.z + R.z); H.rotation.set(Math.sin(now * 1.1) * .025, Math.PI + Math.sin(now * .35) * .12 + (R.spin || 0), R.tilt); H.updateMatrixWorld(true);
  if (!story.heliSnd || now - story.heliSnd > .9) { story.heliSnd = now; S.whoosh(H.position, .35); }
}
function clingTick(b, dt) {
  const R = story.ride, H = storyInfo().heli.g, C = b.cling; if (!R) { b.cling = null; return; } C.t += dt; const sl = RIDE_SLOT[C.i], side = Math.sign(sl[0]), k = clamp(C.t / .75, 0, 1), e = k * k * (3 - 2 * k), low = sl[1] < -1;
  if (k >= 1 && !low) C.up = Math.min(1, C.up + dt / 5.5);
  const up = low ? 0 : ease(C.up) * .5, p = H.localToWorld(_bm.set(sl[0], sl[1] + up + Math.sin(now * 2.3 + b.seed * 9) * .05, sl[2])); b.vel.set(0, 0, 0); b.onGround = false;
  if (k < 1) { b.pos.lerpVectors(C.from, p, e); b.pos.y += Math.sin(k * Math.PI) * 1.2; } else b.pos.copy(p); if (k >= 1 && !C.hit) { C.hit = true; S.doorBang(b.pos, .7); shake = Math.max(shake, .06); }
  b.yaw = H.rotation.y + side * Math.PI / 2; if (b.mo) b.mo.fresh = true; animateBotBody(b, dt); b.head.rotation.x = .35 - up * .5; b.head.rotation.z = Math.sin(now * 2 + b.seed * 5) * .2; b.torso.rotation.x = -.12 - up * .5; attachTop(b); b.arms.rotation.x = 0;
  C.cd -= dt; let lg = 0; if (C.sw > 0) { C.sw -= dt; lg = Math.sin(Math.PI * clamp(1 - C.sw / .5, 0, 1)); if (C.sw <= 0 && C.sw > -1 && player.alive && b.pos.distanceTo(player.pos) < 2.7) { hurt(player, 8, b, { name: b.name, melee: true, p: botChest(player) }); S.zbite(null); shake = Math.max(shake, .12); } } else if (C.up >= 1 && C.cd <= 0) { C.cd = rand(2.6, 4); C.sw = .5; S.groan(b.pos, 1); }
  poseArms(b, .2, .5 - up * .7 + lg * .1, -.34 - lg * .3, -.2, .52 - up * .7, -.34); const s = Math.sin(now * 3 + b.seed * 9); for (const q of [0, 1]) { b.legs[q].rotation.x = .15 + (q ? s : -s) * .35; b.knees[q].rotation.x = -.45 - Math.max(0, q ? s : -s) * .5; }
}
// ---- the beat runner ----
function storyTick(dt) {
  const si = storyInfo(); if (!si) return;
  const st = BEATS[story.stage], G = si.G;
  zombieIndex(); sayTick(dt); bossUI(); updateRings(dt); updateAcid(dt);
  if (story.phase === 'prologue') { updateStoryUI(); return; }
  for (const it of story.items) if (!it.got) { it.g.rotation.y += dt * 1.5; it.g.position.y += Math.sin(now * 3) * .002; }
  if (story.cut) { input.keys = {}; input.L = input.R = false; player.vel.x = player.vel.z = 0; player.prot = .5; for (const s of story.students) s.prot = .5; fzTick(dt); heliTick(dt); updateStoryUI(); return; }
  story.t += dt;
  // flow fields: zombies chase everyone, students (and the coach) follow the player
  story.ffT -= dt;
  if (story.ffT <= 0) { story.ffT = .35; const shut = shutCells(FY[BEATS[story.stage].f]); const me = offTable(player.pos); story.FF = { z: softField([player.alive ? me : null, ...story.students.filter(s => s.alive).map(s => offTable(s.pos))].filter(Boolean), shut), p: bfs([me], shut) }; }
  if (isRun(st)) for (const s of story.students) s.prot = .3;
  darkTick(dt); fzTick(dt); chunkTick(dt); if (story.rageT > 0) story.rageT -= dt; toppleTick(dt, st.type === 'chase' && story.phase === 'fight'); wreckTick(dt, st.type === 'chase' && story.phase === 'fight'); if (FIRE) fireTick(st, dt, story.phase !== 'fight' && story.phase !== 'intro');
  // health regen + infection
  if (player.alive) {
    const since = now - story.lastHit;
    if (since > 4.5 && player.hp < admMaxHp()) { player.hp = Math.min(admMaxHp(), player.hp + 7 * dt); updateHP(); }
    if (story.inf < 100 && since > 7 && story.inf > 0) story.inf = Math.max(0, story.inf - 2.5 * dt);
    if (story.inf >= 100) { story.inf = 100; player.hp = 0; player.alive = false; player.deathT = 0; stopSaw(); stopFlame(); stopSpin(); updateHP(); message('감염됐다…', '정신이 흐려진다', 2.5); S.groan(null, 1.2); }
    if (player.pos.y < -15) { player.hp = 0; player.alive = false; updateHP(); }
  }
  updateInfUI();
  const aliveS = story.students.filter(s => s.alive).length;
  if (aliveS < story.studentsAlive && story.phase !== 'fail') {
    const down = story.students.find(s => !s.alive && !s.downSaid); if (down) { down.downSaid = true; const n = STUDENT_NAMES[down.idx]; if (aliveS) storySay([[aliveStudentName(), [`${voc(n)}!!`, `${n}${(n.charCodeAt(n.length - 1) - 0xac00) % 28 ? '이가' : '가'} 쓰러졌어!`, `안 돼, ${voc(n)}!`][(Math.random() * 3) | 0]]], true); }
    message('학생이 쓰러졌다', aliveS ? `다시 일어나지 못한다 · 남은 학생 ${aliveS}명` : '', 2);
  }
  for (const s of story.students) if (s.alive) s.downSaid = false;
  if (player.alive && player.hp < 35 && !story.lowSaid && story.phase === 'fight') { story.lowSaid = true; bark(['피 많이 나요! 잠깐 뒤로 빠져요!', '괜찮아요?! 우리가 막을게요!'][(Math.random() * 2) | 0]); }
  if (story.inf >= 60 && !story.infSaid) { story.infSaid = true; bark('눈이… 빨개졌어요. 괜찮은 거 맞죠?'); }
  if (story.inf < 30) story.infSaid = false;
  story.studentsAlive = aliveS;
  if (story.phase !== 'fail' && story.phase !== 'done' && (!player.alive || aliveS === 0)) {
    story.phase = 'fail'; story.failT = 3.5; S.music(null);
    if (player.alive) message('실패', '학생들을 모두 잃었다', 3); else if (story.inf < 100) message('쓰러졌다', '체크포인트에서 다시 시작', 3);
  }
  if (story.phase === 'ride') { rideTick(dt); updateStoryUI(); return; }
  if (story.phase === 'fail') { if (story.ride) rideTick(dt); story.failT -= dt; if (story.failT <= 0) startStage(story.stage, false); updateStoryUI(); return; }
  if (story.phase === 'done') { updateStoryUI(); return; }
  heliTick(dt);
  // 3-A: the door holds for a while, then gives
  if (story.phase === 'breach') {
    const d = G.A; d.jit = Math.min(.09, .015 + story.t * .008);
    story.bangT = (story.bangT || 0) - dt; if (story.bangT <= 0) { story.bangT = rand(.35, .9) * (story.t > 6 ? .6 : 1); S.doorBang(d.c, .8 + story.t * .05); shake = Math.max(shake, .03); if (Math.random() < .5) puff(new V3(d.c.x + rand(-1, 1), d.c.y + rand(-1, 1), 5.3), new V3(0, -.2, .4), .1, .5, .7, .35, 0xb8a890); }
    if (story.t > 5 && !story.breachSaid) { story.breachSaid = true; storySay(SCRIPT.a.breach); }
    if (story.t > 9.5) {
      story.breachSaid = false; d.smash(); S.doorBreak(d.c); S.sting(); shake = Math.max(shake, .35); burst(d.c, 50, new V3(0, 0, 1), 8, 0x7a5434, .7); worldFlash(d.c, 0xffd0a0, 4, .2, 8);
      for (let k = 0; k < 3; k++) spawnZombie(k ? 'walker' : 'runner', new V3(rand(-1, 1), 0, 3 - k * .8));
      story.phase = 'fight'; story.t = 0; S.music('tension');
    }
    updateStoryUI(); return;
  }
  if (story.phase === 'intro') { if (st.pack && story.packN < 3 && story.t > .4 + story.packN * .5) { story.packN++; packWave(st.pack, { lo: 26, hi: 66 }); if (story.packN === 1) S.groan(null, 1.6); } if (story.t > 2.5 || st.type === 'flee' && story.t > .6) { story.phase = 'fight'; story.t = 0; if (!isRun(st)) S.alarm(); } updateStoryUI(); return; }
  const alive = story.pool.filter(z => z.alive).length;
  if (story.phase === 'fight') {
    let more = true, pr = 0, done = false;
    if (st.type === 'quota') { more = story.kills + story.pool.filter(z => z.alive && z.stageId === story.stage).length < st.quota; pr = story.kills / st.quota; done = story.kills >= st.quota; }
    else if (st.type === 'survive' || st.type === 'heli') { story.prog = story.t / st.survive; pr = story.prog; done = story.t >= st.survive; }
    else if (st.type === 'work') {
      const W = story.work; if (!story.worker || !story.worker.alive) pickWorker(st, false);
      if (st.id === 'lab') labDoor(W, dt);
      if (W.on) story.prog += dt / st.work; else if (story.prog > 0) story.prog = Math.max(0, Math.floor(story.prog * 4) / 4, story.prog - dt * (W.down ? .006 : 0));
      pr = story.prog; done = pr >= 1; if (st.water) waterAt(pr); if (st.shutter) G[st.shutter].peek(clamp(pr + (W.on ? Math.sin(now * 9) * .012 : 0), 0, 1)); else if (st.wood) G[st.wood].jit = W.on ? .012 : 0;
      if (done) { story.worker.pose = ''; story.worker.tagTxt = ''; story.worker.prevHp = story.worker.hp; story.worker = null; if (st.shutter) G[st.shutter].k = .3; if (st.wood) G[st.wood].jit = 0; }
    }
    else if (st.type === 'flee') { pr = clamp((FIRE ? FIRE.pp : 0) / (FIRE ? FIRE.all : 1), 0, 1); done = FIRE && FIRE.pp > FIRE.all - 3.5; }
    else if (st.type === 'chase') { done = player.pos.x < -53.7 && player.pos.y > FY[1] - .7; pr = FIRE ? clamp(FIRE.pp / FIRE.all, 0, 1) : 0; }
    else if (st.type === 'boss') { const b = story.boss; pr = b ? 1 - b.hp / b.maxHp : 0; done = !!b && !b.alive; if (done && b.zkind !== 'fusion') { const c = new V3(b.pos.x, b.pos.y + 1.5, b.pos.z); burst(c, 120, null, 10, 0x9adf3a, 1); burst(c, 60, null, 7, 0x7a1010, .9); worldFlash(c, 0xff6030, 12, .5, 20); shake = Math.max(shake, .5); S.roar(b.pos, 2.6); } }
    else if (st.type === 'collect') {
      const mine = story.items.filter(x => x.beat === st.id);
      for (const it of mine) if (!it.got && Math.hypot(it.g.position.x - player.pos.x, it.g.position.z - player.pos.z) < 1.8 && Math.abs(it.g.position.y - player.pos.y) < 2.4) { it.got = true; it.g.visible = false; S.pickup(); const n = mine.filter(x => x.got).length; hint(`${it.name} · ${n}/${mine.length}`, 1.6); burst(it.g.position, 16, new V3(0, 1, 0), 3, it.col, .5); if (it.say && n < mine.length) storySay([it.say], true); }
      story.prog = mine.filter(x => x.got).length / mine.length; pr = story.prog; done = story.prog >= 1;
    }
    if (story.back.length && story.t > 7 && st.type !== 'boss' && st.type !== 'chase' && (story.backT = (story.backT || 0) - dt) <= 0) { story.backT = 6; const i = story.back.shift(), at = st.sp === ROOF_EDGE ? new V3(rand(-95, -80), FY[4] + .02, rand(112, 126)) : zombieSpawnPoint(); turnStudent(i, at); bark(`저기… ${STUDENT_NAMES[i]}…?`); }
    story.spawnT -= dt;
    evTick(st, pr);
    if (story.kills !== story.stK || more) { story.stK = story.kills; story.stT = 0; } else if (st.type === 'quota' && (story.stT += dt) > 12) { story.stT = 0; for (const z of story.pool) if (z.alive && !z.grab && z.pos.distanceTo(player.pos) > 12) placeEnt(z, zombieSpawnPoint(), z.yaw); } // the last ones never get lost somewhere
    if (more && st.pack && alive < st.max - 3 && (story.waveT -= dt) <= 0) { story.waveT = rand(1.1, 2) * (alive < st.max * .4 ? .5 : 1); const left = st.quota ? st.quota - story.kills - alive : st.pack; packWave(Math.min(left, st.pack, st.max - alive)); if (Math.random() < .25) S.groan(null, 1.4); }
    if (more && st.max && !st.pack && st.type !== 'flee' && alive < st.max && story.spawnT <= 0) { story.spawnT = st.every ? rand(st.every * .7, st.every * 1.3) : rand(.35, .95) * (st.type === 'heli' ? .32 : 1); spawnZombie(Math.random() < st.run ? 'runner' : 'walker'); }
    if (st.brute && story.brutes < st.brute.length && story.t >= st.brute[story.brutes]) { if (spawnZombie('brute')) { story.brutes++; S.groan(null, 1.5); shake = Math.max(shake, .12); } }
    if (!story.midSaid && pr >= .5) { story.midSaid = true; storySay(SCRIPT[st.id].mid); }
    if (done) {
      story.phase = 'move'; story.t = 0; if (!isRun(st) && st.type !== 'heli') thinOut();
      if (st.type === 'flee') { S.beep(990, .2, .35); shake = .8; S.boom(new V3(-41, FY[2], 24), 1.1); }
      if (st.closeDone) { G[st.closeDone].close(); S.door(G[st.closeDone].c, false); }
      if (st.openDone && G[st.openDone]) { G[st.openDone].open(); S.door(G[st.openDone].c, true); }
      if (st.type === 'chase') { G.stairA.close(); const c = story.bosses.coach; if (c.alive) { if (c.pos.x < -52.6) placeEnt(c, new V3(-41, 0, -73), Math.PI / 2); c.bangT = 7; } story.boss = null; S.doorBreak(G.stairA.c); shake = Math.max(shake, .2); storySay(SCRIPT.coach.move); startStageKeep(story.stage + 1); updateStoryUI(); return; }
      if (st.type === 'heli') { message('헬기 착륙!', '헬기에 타라!', 2.2); S.beep(990, .2, .35); }
      else if (st.next && st.type !== 'boss') { message('구역 확보', st.next, 2); S.beep(990, .2, .35); }
      if (st.type === 'boss') { story.boss = null; S.music(null); }
      if (st.cutDone) { playScene(st.cutDone, () => { story.phase = 'move'; story.t = 0; S.music('tension'); storySay(SCRIPT[st.id].move); }); updateStoryUI(); return; }
      storySay(SCRIPT[st.id].move);
    }
  } else if (story.phase === 'move') {
    story.spawnT -= dt;
    if (st.type === 'heli') { if (alive < 18 && story.spawnT <= 0) { story.spawnT = .4; const z = spawnZombie(Math.random() < .7 ? 'runner' : 'walker'); if (z) z.stageId = -1; } }
    if (st.auto && story.t > st.auto) { startStageKeep(story.stage + 1); updateStoryUI(); return; }
    if (st.type === 'boss' && story.t > 3.2) { startStageKeep(story.stage + 1); updateStoryUI(); return; }
    if (st.type === 'heli') { const p = si.heliPad; if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 4.6) boardHeli(); updateStoryUI(); return; }
    if (st.zone) { const zy = FY[st.zoneF ?? st.f]; if (Math.hypot(player.pos.x - st.zone[0], player.pos.z - st.zone[1]) < 3.6 && Math.abs(player.pos.y - zy) < 2.6) startStageKeep(story.stage + 1); }
  }
  updateStoryUI();
}
// the helicopter: flies in over the last 15 s of the hold, lands on the pad
function heliTick(dt) {
  const si = storyInfo(), H = si && si.heli, st = BEATS[story.stage]; if (!H || st.type !== 'heli') return;
  if (story.escapeT) story.escapeT += dt; if (story.ride) return;
  if (story.gone) { const q = story.gone; q.t += dt; H.g.visible = true; H.g.position.set(q.p.x, q.p.y + q.t * 1.6, q.p.z + q.t * q.t * 1.9); H.g.rotation.set(.12, Math.PI, Math.sin(now * .8) * .03); if (!story.heliSnd || now - story.heliSnd > .9) { story.heliSnd = now; S.whoosh(H.g.position, .5); } return; }
  // it only comes in while the roof is being held (never during the scene before it)
  const T = story.phase === 'fight' ? story.t : story.phase === 'move' ? st.survive : -99, pad = si.heliPad, land = st.survive;
  if (T < land - 16) { H.g.visible = false; return; }
  H.g.visible = true;
  const a = clamp((T - (land - 16)) / 12, 0, 1), e = 1 - Math.pow(1 - a, 2), d = clamp((T - (land - 4)) / 4, 0, 1);
  H.g.position.set(pad.x + (1 - e) * 10, pad.y + (1 - e) * 50 + 9 * (1 - d), pad.z + (1 - e) * 140);
  H.g.rotation.set(-(1 - e) * .25, Math.PI, Math.sin(now * .8) * .03 * (1 - d));
  if (Math.random() < dt * 8 && T > land - 2) puff(new V3(pad.x + rand(-5, 5), pad.y + .3, pad.z + rand(-5, 5)), new V3(rand(-3, 3), .3, rand(-3, 3)), .5, 2.2, .7, .3, 0xb0a898);
  if (!story.heliSnd || now - story.heliSnd > .9) { story.heliSnd = now; S.whoosh(H.g.position, .5); }
}
// moving on from a cleared beat: keep the zombies that are still chasing you, the students' state, HP and infection
// bring students who fell behind (another floor, the wrong side of a shutter) to the player
const _gd = new V3(), _go = new V3();
function gatherStudents(force) {
  let k = 0;
  for (const s of story.students) {
    if (!s.alive || (s === story.worker && story.work.on)) continue;
    const dy = Math.abs(s.pos.y - player.pos.y), d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
    _go.set(player.pos.x, player.pos.y + 1, player.pos.z); _gd.set(s.pos.x - player.pos.x, s.pos.y - player.pos.y, s.pos.z - player.pos.z); const L = _gd.length();
    const seen = L < .1 || !rayMap(_go, _gd.normalize(), L);
    if (!force && dy < 1.6 && d < 14 && seen) continue;
    for (let a = 0; a < 16; a++) {
      const ang = player.yaw + (k % 2 ? 1 : -1) * (.5 + a * .37), r = 1.4 + (a % 3) * .7, x = player.pos.x - Math.sin(ang) * r, z = player.pos.z - Math.cos(ang) * r;
      _gd.set(x - player.pos.x, 0, z - player.pos.z); const l = _gd.length();
      if (overlapAny(x, player.pos.y + .3, z, .45, 1.4) || rayMap(_go, _gd.normalize(), l + .5)) continue;
      placeEnt(s, new V3(x, player.pos.y + .05, z), player.yaw); s.target = null; puff(new V3(x, player.pos.y + .8, z), new V3(0, .5, 0), .3, 1.2, .5, .25, 0x8a8a8a); break;
    }
    k++;
  }
}
const readLost = () => { try { const o = JSON.parse(localStorage.getItem('bd_story_lost') || '{}'); return { l: o.l || [], k: o.k || [] }; } catch (e) { return { l: [], k: [] }; } };
function sendAway(s) { s.alive = false; s.gone = true; s.hp = 0; s.g.visible = false; s.tag.style.display = 'none'; s.pos.set(0, -50, 0); }
// a dead student gets up again as one of them, still with the name
function turnStudent(i, at) {
  const z = story.turned[i]; if (!z || z.alive || story.turnedDead.has(i)) return;
  const Z = { ...ZK.walker, name: STUDENT_NAMES[i], hp: 260, spd: 5.6, dmg: 14 }; z.zk = Z; z.zkind = 'walker'; reviveBot(z); stripKit(z); z.pooled = false; z.name = STUDENT_NAMES[i]; z.maxHp = z.hp = Math.round(Z.hp * (1 + story.stage * .014)); z.hs = 1; z.r = .35;
  z.spdMul = 1; z.gait = 1; if (z.mo) z.mo.fresh = true; z.atk = 0; z.atkCd = 1.4; z.losT = 0; z.groanT = .1; z.lane = rand(-1, 1); z.wallT = null; z.cling = null; z.carrier = false; placeEnt(z, at, rand(0, TAU)); z.stageId = -1; z.g.visible = true;
  puff(at.clone().add(new V3(0, .5, 0)), new V3(0, .8, 0), .5, 2, .9, .45, 0x2a3a22); S.groan(at, 1.1);
}
// an area is won: the far ones are gone, the near ones are on their last legs
function thinOut() {
  let near = 0;
  for (const z of story.pool) { if (!z.alive || z.bossKind) continue; const d = z.pos.distanceTo(player.pos); if (d > 14 || ++near > 4) { puff(new V3(z.pos.x, z.pos.y + .9, z.pos.z), new V3(0, .4, 0), .4, 1.4, .7, .3, 0x5a6a4a); parkZombie(z); } else z.hp = Math.min(z.hp, 30); }
}
function startStageKeep(i) {
  story.stage = i;
  // zombies left behind a shutter or on another floor are dropped (they would hold pool slots forever)
  for (const z of story.pool) if (z.alive && (Math.abs(z.pos.y - player.pos.y) > 2.5 || Math.hypot(z.pos.x - player.pos.x, z.pos.z - player.pos.z) > 45)) parkZombie(z);
  for (const s of story.students) if (!s.alive && !s.gone) { story.lost.add(s.idx); sendAway(s); }
  for (const w of kit) if (w.type === 'util') w.ammo = w.mag;
  { const G = storyInfo().G, want = doorPlan(i); for (const k in G) if (want[k] === 'o' && !G[k].isOpen) { G[k].open(); S.door(G[k].c, true); } } // playing on or starting here: the same doors are open
  updateAmmoUI(true);
  beginBeat(false);
  gatherStudents(false);
}
function storyClear() {
  story.phase = 'done'; story.ride = null; S.music('heli');
  const si = storyInfo(), pad = si.heliPad;
  const r = shop ? shop.unlockStory() : { first: false, wraps: [], coins: 0, seeds: 0 };
  try { if (ACC.push) ACC.push(); } catch (e) { }
  const nAlive = story.students.filter(s => s.alive).length;
  sayQ.length = 0; $('stSub').classList.remove('on'); input.L = input.R = false;
  const H = si.heli, p0 = H.g.position.clone(); story.gone = { t: 0, p: p0 };
  for (const s of story.students) s.g.visible = false;
  playCut([
    { p: [p0.x + 9, p0.y + 3, p0.z - 7], p2: [p0.x + 12, p0.y + 1, p0.z - 12], look: () => H.g.position.clone().add(new V3(0, 1.5, 0)), d: 4.6, say: [['무전', '…전부 떨어졌다. 이탈한다. 다들, 잘 버텼다.']] },
  ], () => {
    for (const z of story.pool) if (z.alive) parkZombie(z); H.g.visible = false; story.gone = null;
    const epi = EPILOGUE(nAlive, STUDENT_NAMES.filter(isLost)); try { localStorage.removeItem('bd_story'); localStorage.removeItem('bd_story_lost'); } catch (e) { }
    showPro(epi, () => storyReward(r, nAlive));
  }, { noBody: true });
  story.cut.live = true;
}
function storyReward(r, nAlive) {
  S.music(null);
  const items = [['🌱 부패의 씨앗 ×1', '원하는 무기에 심으면 부패 스킨 · 이펙트 · 효과음 · 데미지 1.2배 · 맞은 적 5초간 0.8배 속도'], ['왜곡', '히든 주무기 · 관통 광선 · 강한 둔화 · 우클릭 붕괴'], ['더블 피스톨', '히든 보조무기 · 양손 연사'], ['창', '히든 근접무기 · 긴 찌르기 · 돌진'], ['얼음광선', '히든 유틸리티 · 5초 빙결']];
  const el = $('storyEnd');
  el.innerHTML = `<h2>탈출 성공!</h2><div class="dim">학생 ${nAlive}명과 함께 해오름고를 빠져나왔다</div><ul>${items.map(([a, b]) => `<li><b>${a}</b> · ${b}</li>`).join('')}<li><b>부패 테마 래핑 5종</b> · 이끼 · 녹 · 역병 · 뼈 · 진액</li><li><b>🪙 ${(r.coins || 0).toLocaleString()} 코인</b>${r.first ? ' · 첫 클리어 보너스' : ''}</li></ul><div class="dim">씨앗은 상점 → 보관함에서 무기를 골라 심을 수 있어요 (보유 ${r.seeds || 0}개)</div><div class="row" style="justify-content:center;margin-top:12px"><button class="big" id="seOk">본부로 돌아가기</button></div>`;
  el.hidden = false; game.paused = true; input.L = input.R = false; input.keys = {}; unlock();
  $('seOk').onclick = () => { el.hidden = true; leaveStory(); toLobby(); };
}
function leaveStory() {
  fireStop(); while (chunks.length) dropOne(0); story.darkT = 0; if (dk) { dk = 0; setDark(0); } renderer.toneMappingExposure = 1; dkBase = null;
  for (const q of (story.bosses && story.bosses.fusion && story.bosses.fusion.bits) || []) scene.remove(q.g); fzDrop(); story.on = false; sayQ.length = 0; $('stSub').classList.remove('on'); if (proOn) { proDone = null; endPro(); } story.cut = null; story.worker = null; clearActors(); dropAvatar(); $('cutBars').classList.remove('on'); $('hud').style.opacity = ''; $('bossBar').hidden = true;
  S.music(null); songFree(); clearAcid(); for (const it of story.items) scene.remove(it.g); story.items = []; story.escapeT = 0; story.gone = null; story.ride = null; clearFinale(); $('useP').classList.remove('on');
  $('inf').hidden = true; $('stObj').hidden = true; $('infOv').style.opacity = 0; $('storyEnd').hidden = true;
}
function updateInfUI() {
  const v = Math.round(story.inf), f = $('infF'); f.style.width = v + '%'; $('infN').textContent = v + '%'; $('inf').classList.toggle('hot', v >= 60);
  $('infOv').style.opacity = clamp((story.inf - 30) / 70, 0, .9);
}
let stTxt = '';
function updateStoryUI() {
  const st = BEATS[story.stage]; let sub = st.obj, pg = -1, bad = false;
  if (story.phase === 'ride' && story.ride) { const R = story.ride; pg = Math.min(1, R.over / 30); bad = R.on >= RIDE_MANY; sub = `좀비를 떨쳐내라 · 매달림 ${R.on} · 남음 ${R.open ? '…' : R.total - R.killed}${R.over > 0 ? ` · 추락 위험 ${Math.floor(R.over)}/30초` : ''}`; }
  else if (story.phase === 'move') sub = st.type === 'heli' ? '헬기에 타라! →' : st.next ? st.next + ' →' : '…';
  else if (story.phase === 'breach') sub = '문이 버티는 동안 자리를 잡아라';
  else if (story.phase === 'fight') {
    if (st.type === 'quota') sub += ` · ${Math.min(story.kills, st.quota)}/${st.quota}`;
    if (st.type === 'work' || st.type === 'collect') pg = story.prog;
    if (st.type === 'work' && story.worker) { const W = story.work, n = STUDENT_NAMES[story.worker.idx], hit = now - (W.lostT || -9) < 1.2; bad = hit || W.down; sub = hit && W.lostP > .005 ? `${n} 피격! 진행도 −${Math.max(1, Math.round(W.lostP * 100))}%` : W.down ? `${n} 부상 · 회복 중` : `${n} · ${W.on ? st.verb : '이동 중'} · ${Math.round(pg * 100)}%`; }
    if (st.type === 'heli') { pg = story.prog; sub = `헬기 도착까지 ${Math.max(0, Math.ceil(st.survive - story.t))}초`; }
    if (st.type === 'survive') { pg = story.prog; sub += ` · ${Math.max(0, Math.ceil(st.survive - story.t))}초`; }
    if (st.type === 'flee' && FIRE) { pg = FIRE.pp / FIRE.all; const g = Math.max(0, Math.round(FIRE.pp - FIRE.s)); bad = g < 6; sub += ` · 불길 ${g}m`; }
    if (story.grab) { bad = true; sub = `${STUDENT_NAMES[story.grab.idx]} 붙잡힘! 구해라 · ${sub}`; }
    if (st.type === 'collect') sub += ` · ${story.items.filter(x => x.beat === st.id && x.got).length}/${ITEMS[st.id].length}`;
  } else if (story.phase === 'fail') sub = story.ride ? '추락한다!' : '체크포인트로 돌아가는 중…';
  else if (story.phase === 'cut') sub = '…';
  const h = `<b>${st.name}</b>${esc(sub)}${pg >= 0 ? `<div class="pg${bad ? ' bad' : ''}"><i style="width:${(pg * 100).toFixed(1)}%"></i></div>` : ''}`;
  if (h !== stTxt) { stTxt = h; $('stObj').innerHTML = h; }
  const sc = story.students.filter(x => x.alive).length + ':' + story.pool.filter(z => z.alive).length + ':' + story.stage; if (sc !== updateStoryUI.sc) { updateStoryUI.sc = sc; updateScoreUI(); }
}
// ---- lobby: automatic doors + the secret bookshelf ----
let portalT = 0, warping = false, portalGo = false;
// blast doors open for whoever is near; an airlock never opens both of its doors at once: it seals, vents, then opens ahead
function doorsTick(dt) {
  const near = (d, r) => { if (Math.hypot(player.pos.x - d.c.x, player.pos.z - d.c.z) < r) return true; for (const b of bots) if (b.alive && !b.dummy && Math.hypot(b.pos.x - d.c.x, b.pos.z - d.c.z) < r) return true; return false; };
  for (const L of mapInfo.locks || []) {
    const { a, b } = L, ax = a.ax, lo = Math.min(a.c[ax], b.c[ax]), hi = Math.max(a.c[ax], b.c[ax]), o = ax === 'x' ? 'z' : 'x', u = player.pos[ax], inside = u > lo && u < hi && Math.abs(player.pos[o] - a.c[o]) < 3.2;
    const da = Math.abs(u - a.c[ax]), db = Math.abs(u - b.c[ax]);
    if (!inside) { L.in = false; L.t = 0; L.st = da < db ? a : b; }
    else { if (!L.in) { L.in = true; L.from = da < db ? a : b; } const other = L.from === a ? b : a, dF = L.from === a ? da : db;
      const want = dF > 1.05 ? other : L.from; if (want !== L.want2) { L.want2 = want; }
      if (L.st !== want && L.st) { L.st = null; L.t = 0; S.door(L.from.c, false); }
      if (!L.st) { if (a.k === 0 && b.k === 0) { if (L.t === 0) { S.whoosh(null, .5); } L.t += dt; for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { const s = Math.random() < .5 ? -1 : 1, p = new V3(), v = new V3(); p[ax] = rand(lo + .5, hi - .5); p[o] = a.c[o] + s * 1.7; p.y = rand(1.6, 2.6); v[o] = -s * 2.4; v.y = -.6; puff(p, v, .2, 1.5, .8, .32, 0xe8f2ff); } if (L.t > .75) { L.st = want; L.t = 0; } } }
      if (L.st === other && L.st.k > .9) L.from = dF > hi - lo - 1.2 ? other : L.from; }
  }
  for (const d of mapInfo.doors || []) {
    const L = d.lock, open = L ? (L.in ? L.st === d : L.st === d && near(d, d.r) && (L.a === d ? L.b : L.a).k === 0) : near(d, d.r);
    if (open !== d.open) { d.open = open; S.door(d.c, open); d.lm.color.setHex(open ? 0x3bff8a : 0xff3b30); }
    const tg = open ? 1 : 0; if (d.k === tg) continue;
    if (!open && Math.abs(player.pos[d.ax] - d.c[d.ax]) < .62 && near(d, 1.8)) continue; // never close on somebody
    d.set(open ? Math.min(1, d.k + dt * 4.2) : Math.max(0, d.k - dt * 3));
  }
}
// ---------- the armoury: every weapon on its own stand; look at one and press G to take it ----------
let ARMO = null;
function bakeInto(buckets, root, M4) { // flatten a model into per-material buckets
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
  const walk = (o, vis) => { if (!vis || !o.visible) return; if (o.isMesh && o.geometry.attributes.position && o.geometry.attributes.normal && !Array.isArray(o.material)) { const m = new THREE.Mesh(o.geometry, o.material); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(M4, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); m.matrix.decompose(m.position, m.quaternion, m.scale); buckets.add(m); } for (const c of o.children) walk(c, true); };
  root.visible = true; walk(root, true);
}
function buildArmoury() {
  ARMO = null; const R = mapInfo.racks; if (!R) return;
  const g = new THREE.Group(), list = [], order = SLOTS.flatMap(sl => WD.filter(w => w.slot === sl)), tmp = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const c = cv.getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'middle';
  const panel = new THREE.MeshStandardMaterial({ color: 0x59606c, roughness: .6, metalness: .2 }), rim = new THREE.MeshBasicMaterial({ color: 0x2de2c9 }), TINT = { p: '#ff8a3a', s: '#2de2c9', m: '#ff5a7a', u: '#ffd166' }, lab = [];
  order.forEach((w, i) => {
    const q = R[i]; if (!q) return; const ok = unlockedW(w), f = new V3(Math.sin(q.ry), 0, Math.cos(q.ry)), r = new V3(f.z, 0, -f.x);
    const add = (geo, m, y, dz) => { const o = new THREE.Mesh(geo, m); o.position.set(q.x + f.x * dz, y, q.z + f.z * dz); o.rotation.y = q.ry; tmp.add(o); return o; };
    add(new THREE.BoxGeometry(1.7, 1.15, .06), panel, 1.55, .04); add(new THREE.BoxGeometry(1.74, .03, .1), rim, 2.14, .05); add(new THREE.BoxGeometry(1.7, .06, .34), panel, .96, .18);
    if (ok) {
      const src = shop ? shop.stockClone(w.mBase.root) : w.mBase.root.clone(true); src.position.set(0, 0, 0); src.rotation.set(0, 0, 0); src.scale.setScalar(1); src.visible = true;
      const bb = new THREE.Box3().setFromObject(src), sz = bb.getSize(new V3()), ce = bb.getCenter(new V3()), k = Math.min(1.45 / Math.max(sz.z, sz.x, .01), .95 / Math.max(sz.y, .01), 2.1);
      const M4 = new THREE.Matrix4().compose(new V3(q.x + f.x * .3, 1.55, q.z + f.z * .3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q.ry + (sz.z >= sz.x ? Math.PI / 2 : 0), 0)), new V3(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-ce.x, -ce.y, -ce.z));
      bakeInto(tmp, src, M4);
    }
    const X = (i % 4) * 256, Y = Math.floor(i / 4) * 100; c.fillStyle = '#0c1220'; c.fillRect(X + 3, Y + 3, 250, 94); c.fillStyle = TINT[w.slot]; c.fillRect(X + 3, Y + 3, 9, 94); c.fillStyle = '#fff'; c.font = '900 38px "Noto Sans KR",sans-serif'; c.fillText(ok ? w.name : '???', X + 132, Y + 38, 226); c.fillStyle = TINT[w.slot]; c.font = '700 20px "Noto Sans KR",sans-serif'; c.fillText(ok ? SLOT_NAME[w.slot] : '잠김', X + 132, Y + 74);
    const pg = new THREE.PlaneGeometry(1, .39), uv = pg.attributes.uv; for (let v = 0; v < 4; v++) uv.setXY(v, (X + uv.getX(v) * 256) / 1024, 1 - (Y + (1 - uv.getY(v)) * 100) / 1024); lab.push([pg, q, f]);
    if (ok) list.push({ w, x: q.x + f.x * .3, z: q.z + f.z * .3, f, q });
  });
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const lm = new THREE.MeshBasicMaterial({ map: tx }); for (const [pg, q, f] of lab) { const o = new THREE.Mesh(pg, lm); o.position.set(q.x + f.x * .36, .74, q.z + f.z * .36); o.rotation.set(-.35, q.ry, 0, 'YXZ'); tmp.add(o); }
  mergeStatic(tmp); g.add(tmp); g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const ring = col => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.23, .03), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; g.add(m); return m; };
  maps.group.add(g); ARMO = { g, list, eq: SLOTS.map(() => ring(0x7af7a8)), focus: ring(0x2de2c9), cur: null, key: '' };
}
const usePrompt = (on, title, sub) => { const e = $('useP'); if (on) { const k = title + sub; if (e.dataset.k !== k) { e.dataset.k = k; e.querySelector('div').innerHTML = `${esc(title)}<small>${esc(sub)}</small>`; } } e.classList.toggle('on', !!on); };
function armouryTick() {
  if (!ARMO) return; const inR = isFree() && player.pos.x < -14 && player.pos.x > -44 && player.pos.z < -10 && player.pos.z > -52 && Math.abs(player.pos.y) < 6; ARMO.g.visible = inR; ARMO.cur = null; if (!inR || game.menuOpen) return;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw); let best = null, bs = 2.3;
  for (const q of ARMO.list) { const dx = q.x - player.pos.x, dz = q.z - player.pos.z, d = Math.hypot(dx, dz); if (d > 2.4 || (player.pos.x - q.q.x) * q.f.x + (player.pos.z - q.q.z) * q.f.z < .1) continue; const s = d + (1 - (dx * fx + dz * fz) / (d || 1)) * 1.6; if (s < bs) { bs = s; best = q; } }
  ARMO.cur = best; const place = (m, q) => { m.visible = !!q; if (q) { m.position.set(q.q.x + q.f.x * .1, 1.55, q.q.z + q.f.z * .1); m.rotation.y = q.q.ry; } };
  place(ARMO.focus, best); ARMO.focus.material.opacity = .28 + Math.sin(now * 6) * .12; SLOTS.forEach((sl, i) => place(ARMO.eq[i], ARMO.list.find(q => q.w.id === loadout[sl])));
  ARMO.prompt = !!best; if (best) usePrompt(true, loadout[best.w.slot] === best.w.id ? '장착 중' : best.w.name + ' 장착', `${SLOT_NAME[best.w.slot]} · ${best.w.desc}`);
}
function takeWeapon(q) {
  const w = q.w, i = SLOTS.indexOf(w.slot); loadout[w.slot] = w.id; save(); renderLoadout(); applyLoadout(); refill(kit); equip(i, true); S.equip(); hint(`${w.name} 장착!`);
  burst(new V3(q.x, 1.5, q.z), 14, q.f, 3, 0x2de2c9, .4);
}
const BAKE = [['equip', [], -1], ['kill', [], -1], ['hurt', [], -1], ['stab', [], -1], ['clang', [], -1], ['pin', [], -1], ['throwIt', [], -1], ['draw', [], -1], ['hit', [true], -1], ['hit', [false], -1], ['swing', [1], -1], ['swing', [.8], -1], ['heartbeat', [], -1], ['squelch', ['@'], 0], ['squelch', ['@'], 1], ['shatter', ['@'], 1], ['whiz', ['@'], 0], ['bounce', ['@'], 0], ['bounce', ['@'], 1], ['groan', ['@', 1], 0], ['groan', ['@', 1], 1], ['doorBang', ['@', 1], 1], ['boom', ['@', 1], 1], ['boom', ['@', 1], 2]].concat([.37, .38, .39, .4, .41, .42, .43, .44, .45].map(k => ['tink', [k], -1]));
function lobbyTick(dt) {
  if (!mapInfo) return;
  doorsTick(dt); armouryTick(dt); if (A.ctx && !A.baked) bakeSounds(BAKE);
  if (game.state === 'lobby') { const pz = base.holding() ? camera.position.z : player.pos.z, px = base.holding() ? camera.position.x : player.pos.x; for (const b of bots) if (b.dummy) { const near = (pz < -40 || (base.holding() && camera.position.y > 14)) && (Math.abs(b.home.x) < 42 || Math.hypot(b.home.x - px, b.home.z - pz) < 62); if (b.far !== !near) { b.far = !near; b.g.visible = near; } } } // the range is out of sight from the base
  const P = mapInfo.portal; if (!P || !isFree()) { if (portalGo || $('useP').classList.contains('on')) { portalGo = false; $('useP').classList.remove('on'); } return; }
  if (ARMO && ARMO.cur) return;
  if (base.near && !(mapInfo.npc && Math.hypot(player.pos.x - (mapInfo.npc.position.x + 3.4), player.pos.z - mapInfo.npc.position.z) < 2.3 && Math.abs(player.pos.y) < 1)) { NPC.near = false; usePrompt(true, base.near.title, base.near.sub || ''); return; }
  { const n = mapInfo.npc; NPC.near = !!n && player.alive && !game.menuOpen && !caseFx && !awk && Math.hypot(player.pos.x - (n.position.x + 3.4), player.pos.z - n.position.z) < 2.3 && Math.abs(player.pos.y) < 1; if (NPC.near) { usePrompt(true, '말 걸기', '상점 주인'); return; } }
  const dd = Math.hypot(player.pos.x - P.c.x, player.pos.z - P.c.z);
  P.near = clamp((3.2 - dd) / 2, 0, 1);
  const close = dd < 2.4 && player.alive && !game.menuOpen && !warping;
  if (!close) portalGo = false;
  usePrompt(close && !portalGo, '입장', '수상한 책장');
  if (close && dd < 3 && !portalGo && P.k < .02 && Math.random() < dt * 2) spark(new V3(-38.9, rand(.5, 3.6), 8 + rand(-1.4, 1.4)), new V3(rand(.2, .6), 0, 0), 0xc48aff, .25, 0);
  if (portalGo) { if (portalT === 0) { S.portal(); shake = Math.max(shake, .15); hint('…책장이 갈라진다'); } portalT += dt; P.k = Math.min(1, P.k + dt / 1.4); }
  else { portalT = 0; P.k = Math.max(0, P.k - dt / 1.2); }
  if (P.k > .5 && Math.random() < dt * 30) spark(new V3(-38.9, rand(.5, 3.6), 8 + rand(-1.4, 1.4)), new V3(rand(.5, 2), rand(-1, 1), rand(-1, 1)), Math.random() < .5 ? 0xc48aff : 0x46e8ff, .5, 0);
  if (P.k >= 1 && portalT > 1.6 && !warping) {
    warping = true; portalGo = false; $('useP').classList.remove('on'); const ov = $('warpOv'); ov.style.opacity = 1; S.portal(); S.whoosh(null, 1);
    setTimeout(() => { try { enterStory(); } finally { warping = false; setTimeout(() => { ov.style.opacity = 0; }, 250); } }, 600);
  }
}

// ================= ONLINE (WebSocket relay; see server/server.js) =================
const net = { ws: null, on: false, id: 0, room: '', peers: new Map(), sendT: 0, lastW: '' };
const BLASTS = { 'RPG': ROCKET_BLAST, '수류탄': GRENADE_BLAST, 'C4': C4_BLAST, '지뢰': MINE_BLAST };
function netSend(m) { if (net.pp) p2pSend(m); else if (net.rm) roomSend(m); else if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(m)); }
// ---- serverless transport for a plain static website (e.g. GitHub Pages): players connect to each other
// directly (WebRTC); free public relays are only used to find each other. No accounts, no server to run.
const P2P_APP = 'blitz-duel-fps-v1';
const ppLabel = id => id === RM_ME ? net.pp.me : ([...net.pp.ids].find(([, i]) => i === id) || [null])[0];
const ppId = lab => (lab && lab === net.pp.me) ? RM_ME : (lab && net.pp.ids.get(lab)) || 0;
function p2pStatus() { const P = net.pp; if (P) netStatus(`${net.peers.size + 1}명 접속 중`); }
function p2pSend(m) {
  const P = net.pp; if (!P || !P.send) return;
  const x = { ...m }; if ('to' in x) x.to = ppLabel(x.to); if ('by' in x) x.by = ppLabel(x.by);
  if (m.t === 'hit') { if (x.to) P.send(x, x.to); } else P.send(x);
}
async function p2pJoin(name, code) {
  const P = net.pp = { room: null, me: '', ids: new Map(), next: 0, send: null, t0: Date.now() };
  netStatus('연결 중…');
  let mod; try { mod = await import('./p2p.js'); } catch (e) { if (net.pp === P) net.pp = null; netStatus('인터넷 연결을 확인하세요'); return; }
  if (net.pp !== P) return;
  let room; try { room = mod.joinRoom({ appId: P2P_APP }, roomName(code)); } catch (e) { net.pp = null; netStatus('연결 실패: ' + (e && e.message || e)); return; }
  P.room = room;
  const act = room.makeAction('g');
  P.send = (m, target) => act.send(m, target ? { target } : undefined).catch(() => { });
  room.getSelf().then(s => { if (s) P.me = s.peerId; }).catch(() => { });
  room.onError && room.onError(e => console.warn('p2p', e && e.code, e && e.message));
  room.onPeerJoin(({ peerId }) => { if (net.pp === P) P.send({ t: 'hello', nm: player.name, t0: P.t0 }, peerId); });
  room.onPeerLeave(({ peerId }) => { if (net.pp !== P) return; const id = P.ids.get(peerId); if (id) { P.ids.delete(peerId); netOn({ t: 'left', id }); } p2pStatus(); });
  act.onMessage((m, ctx) => {
    if (net.pp !== P || !m || typeof m !== 'object' || !ctx) return;
    const peerId = ctx.peerId; let id = P.ids.get(peerId);
    if (m.t === 'full') { if (!P.ids.size || Date.now() - P.t0 < 15000) netHop(name, code); return; }
    if (m.t === 'hello') { if (!id) { if (net.peers.size >= 9) { if (!(+m.t0 < P.t0)) P.send({ t: 'full' }, peerId); return; } id = ++P.next; P.ids.set(peerId, id); netOn({ t: 'join', id, name: String(m.nm || '플레이어').slice(0, 12) }); P.send({ t: 'hello', nm: player.name, t0: P.t0 }, peerId); } p2pStatus(); return; }
    if (!id || !['st', 'fire', 'boom', 'hit', 'died', 'chat'].includes(m.t)) return;
    const x = { ...m, id }; if ('to' in m) x.to = ppId(m.to); if ('by' in m) x.by = ppId(m.by);
    try { netOn(x); } catch (err) { console.error(err); }
  });
  player.name = name; net.room = code; net.id = RM_ME; net.on = true; $('netLeave').hidden = false; $('netJoin').hidden = true;
  enterOnline(roomMap(code)); p2pStatus();
}
// ---- built-in transport: the website's own real-time room (no server to run) ----
// State and a short rolling log of events ride in each player's presence, so everyone who can open the page can play.
const RM_ME = 999;
const roomName = code => 'bd-' + (code.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'public');
const roomMap = code => { let h = 7; for (const c of code) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 5; };
function rmLabel(id) { if (id === RM_ME) return net.rm.me; for (const [lab, i] of net.rm.ids) if (i === id) return lab; return null; }
function rmId(lab) { if (lab && lab === net.rm.me) return RM_ME; return (lab && net.rm.ids.get(lab)) || 0; }
function roomSend(m) {
  const R = net.rm; if (!R || !R.room) return;
  if (m.t === 'st') { R.st = m; }
  else {
    const e = { ...m, n: ++R.seq, at: Date.now() };
    if ('to' in e) e.to = rmLabel(e.to); if ('by' in e) e.by = rmLabel(e.by);
    if (m.t === 'fire') { R.fx.push(e); if (R.fx.length > 6) R.fx.shift(); } else { R.ev.push(e); if (R.ev.length > 20) R.ev.shift(); }
  }
  R.dirty = true;
}
function roomFlush() {
  const R = net.rm; if (!R || !R.room || !R.dirty) return; R.dirty = false;
  const t = Date.now(); R.ev = R.ev.filter(e => t - e.at < 4000); R.fx = R.fx.filter(e => t - e.at < 600);
  const strip = a => a.map(({ at, ...e }) => e);
  R.room.presence({ g: 'bd', nm: player.name, st: R.st || null, ev: strip(R.ev), fx: strip(R.fx) }).catch(() => { });
}
function roomPeer(pe) {
  const R = net.rm; if (pe.sameTab || pe.kind !== 'viewer') return;
  const pr = pe.presence || {}; if (pr.g !== 'bd') return;
  let id = R.ids.get(pe.peer);
  if (!id) { if (net.peers.size >= 9) { if (Date.now() - R.t0 < 3000) netHop(player.name, net.room); return; } id = ++R.next; R.ids.set(pe.peer, id); R.last.set(pe.peer, Math.max(0, ...[...(Array.isArray(pr.ev) ? pr.ev : []), ...(Array.isArray(pr.fx) ? pr.fx : [])].map(e => e && Number.isFinite(e.n) ? e.n : 0))); netOn({ t: 'join', id, name: String(pr.nm || '플레이어').slice(0, 12) }); }
  if (pr.st && typeof pr.st === 'object') netOn({ ...pr.st, t: 'st', id });
  let last = R.last.get(pe.peer) || 0; const evs = [...(Array.isArray(pr.ev) ? pr.ev : []), ...(Array.isArray(pr.fx) ? pr.fx : [])].filter(e => e && typeof e === 'object' && Number.isFinite(e.n)).sort((a, b) => a.n - b.n);
  for (const e of evs) { if (e.n <= last) continue; last = e.n; if (!['fire', 'boom', 'hit', 'died', 'chat'].includes(e.t)) continue; const m = { ...e, id }; if ('to' in e) m.to = rmId(e.to); if ('by' in e) m.by = rmId(e.by); try { netOn(m); } catch (err) { console.error(err); } }
  R.last.set(pe.peer, last);
}
async function roomJoin(name, code) {
  net.rm = { room: null, me: null, ids: new Map(), last: new Map(), next: 0, seq: 0, ev: [], fx: [], st: null, dirty: false, unsub: [] };
  const R = net.rm; netStatus('연결 중…');
  let lobby = null; try { lobby = await window.claude.use('room'); } catch (e) { }
  if (net.rm !== R) return;
  if (!lobby) { net.rm = null; netStatus('여기서는 온라인이 안 돼요. 웹사이트 링크로 열어 주세요'); return; }
  let room; try { room = await lobby.join(roomName(code)); } catch (e) { if (net.rm === R) net.rm = null; netStatus('연결 실패: ' + (e && e.code || e)); return; }
  if (net.rm !== R) { room.leave(); return; }
  R.room = room; R.t0 = Date.now(); player.name = name; net.room = code; net.id = RM_ME; net.on = true; $('netLeave').hidden = false; $('netJoin').hidden = true;
  enterOnline(roomMap(code)); R.dirty = true; roomFlush();
  R.unsub.push(room.onPeers(ch => {
    if (net.rm !== R) return;
    for (const pe of ch.peers) if (pe.sameTab) R.me = pe.peer;
    for (const pe of ch.left) { const id = R.ids.get(pe.peer); if (id) { R.ids.delete(pe.peer); netOn({ t: 'left', id }); } }
    for (const pe of [...ch.joined, ...ch.updated]) roomPeer(pe);
    netStatus(`${net.peers.size + 1}명 접속 중`);
  }, e => { if (net.rm === R) { netStatus('방 연결이 끊겼어요: ' + e.code); netClose(true); if (game.mode === 'online') enterFree('lobby'); } }));
  netStatus('접속 완료');
}
function netStatus(t) { const e = $('netStatus'); if (e) e.textContent = t; if (!net.on && t && isFree() && !game.menuOpen) hint(t, 3); }
function netDefaultUrl() { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host; }
// a room holds ten; when it is full the next one is tried: public, public2, public3 …
function netHop(name, code) { const k = (+(/\d+$/.exec(code) || [1])[0]) + 1; netClose(true); if (k < 30) netConnect(name, 'public' + k); }
const netNick = () => ($('netName').value || '').trim().slice(0, 12) || (ACC.currentAccount() || '') || '플레이어' + (10 + Math.floor(Math.random() * 90));
function netJoin() {
  if (net.ws || net.rm || net.pp) return;
  const name = netNick(); $('netName').value = name;
  try { localStorage.setItem('blitzduel_net', JSON.stringify({ name })); } catch (e) { }
  netConnect(name, 'public');
}
function netConnect(name, room) {
  if (window.claude && typeof window.claude.use === 'function') { roomJoin(name, room); return; }
  // our own Node server answers /health: use its WebSocket relay; any other host (static site, file) goes peer-to-peer
  if (location.protocol === 'file:') { p2pJoin(name, room); return; }
  net.pp = { probing: true }; netStatus('연결 중…');
  fetch('/health', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '').then(h => { if (!net.pp || !net.pp.probing) return; net.pp = null; if (String(h).trim() === 'ok') wsJoin(name, room, netDefaultUrl()); else p2pJoin(name, room); });
}
function wsJoin(name, room, url) {
  netStatus('연결 중…');
  let ws; try { ws = new WebSocket(url); } catch (e) { netStatus('연결 실패: ' + e.message); return; }
  net.ws = ws; net.want = [name, room]; player.name = name;
  ws.onopen = () => { netSend({ t: 'join', room, name }); };
  ws.onerror = () => netStatus('서버에 연결할 수 없어요');
  ws.onclose = () => { const was = net.on; net.ws = null; net.on = false; for (const b of [...bots]) if (b.net) removeNetPeer(b.net); net.peers.clear(); $('netLeave').hidden = true; $('netJoin').hidden = false; if (was && game.mode === 'online') { message('연결 끊김', '로비로 돌아갑니다', 2); enterFree('lobby'); } };
  ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } try { netOn(m); } catch (e) { console.error(e); } };
}
function netClose(quiet) { const ws = net.ws, R = net.rm, PP = net.pp; net.on = false; net.rm = null; net.pp = null; if (PP && PP.room) PP.room.leave().catch(() => { }); if (R) { R.unsub.forEach(f => { try { f(); } catch (e) { } }); if (R.room) R.room.leave().catch(() => { }); } if (ws) { ws.onclose = null; try { ws.close(); } catch (e) { } } net.ws = null; for (const b of [...bots]) if (b.net) removeNetPeer(b.net); net.peers.clear(); $('netLeave').hidden = true; $('netJoin').hidden = false; if (!quiet) netStatus('연결을 끊었어요.'); }
function addNetPeer(id, name) {
  if (net.peers.has(id)) return net.peers.get(id);
  const b = makeBot({ team: 100 + id, name, color: FFA_COL[id % FFA_COL.length], accent: 0xffffff, pos: new V3(0, -50, 0) });
  b.net = id; b.tp = new V3(0, -50, 0); b.tv = new V3(); b.tyaw = 0; b.tpitch = 0; b.alive = false; b.g.visible = false; b.netW = '';
  net.peers.set(id, b); renderNetPlayers(); addFeed(`<b>${esc(name)}</b><em>입장</em>`); return b;
}
function removeNetPeer(id) {
  const b = net.peers.get(id); if (!b) return; net.peers.delete(id);
  scene.remove(b.g); scene.remove(b.mf); scene.remove(b.guardFx); b.tag.remove(); const i = bots.indexOf(b); if (i >= 0) bots.splice(i, 1);
  renderNetPlayers();
}
function renderNetPlayers() { const e = $('netPlayers'); if (!e) return; if (net.on) netStatus(`${net.peers.size + 1}명 접속 중`); e.innerHTML = net.on ? [`<span>● ${esc(player.name)} (나)</span>`, ...[...net.peers.values()].map(b => `<span>${esc(b.name)} · ${b.kills}킬</span>`)].join('') : ''; }
function setNetWeapon(b, id) {
  const w = byId[id]; if (!w || b.netW === id) return; b.netW = id;
  for (const h of b.held) if (h) b.arms.remove(h.root);
  const root = heldGun(w);
  root.visible = true; b.arms.add(root);
  b.kit = [w, null, null, null]; b.held = [{ root, w }, null, null, null]; b.slot = 0; b.ammo = [w.mag, 0, 0, 0];
}
function enterOnline(mapIdx) {
  if (story.on) leaveStory();
  audioInit(); stopLoops(); clearWorldObjects(); removeAllBots(); net.peers.clear();
  game.menuOpen = false; $('menu').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('between').hidden = true; $('hud').hidden = false; game.paused = false;
  mapIdx = ONLINE_MAP; game.mode = 'online'; game.map = mapIdx; loadMap(mapIdx, arenaScale('online'));
  for (const p of mapInfo.pads || []) makePad(p, true);
  player.kills = 0; player.deaths = 0; game.target = 1e9; game.clock = 1e9; game.matchOver = false; game.winner = null; game.score = [0, 0]; game.teamKills = [0, 0];
  game.state = 'fight'; setHudMode(); updateScoreUI(); warmShaders(); respawnPlayer();
  message('온라인', '친구를 기다리는 중', 2.2); lock();
}
function netOn(m) {
  if (m.t === 'welcome') {
    net.id = m.id; net.room = m.room; net.on = true; $('netLeave').hidden = false; $('netJoin').hidden = true;
    netStatus(`${m.players.length + 1}명 접속 중`);
    enterOnline(m.map | 0);
    for (const p of m.players) addNetPeer(p.id, p.name);
    renderNetPlayers(); return;
  }
  if (m.t === 'full') { netHop(...net.want); return; }
  if (!net.on) return;
  if (m.t === 'join') { addNetPeer(m.id, m.name); return; }
  if (m.t === 'left') { const b = net.peers.get(m.id); if (b) addFeed(`<b>${esc(b.name)}</b><em>퇴장</em>`); removeNetPeer(m.id); return; }
  const b = net.peers.get(m.id); if (!b) return;
  if (m.t === 'st') {
    const p = m.p; if (!Array.isArray(p) || !p.every(Number.isFinite)) return;
    b.tp.set(p[0], p[1], p[2]); if (Array.isArray(m.v)) b.tv.set(+m.v[0] || 0, +m.v[1] || 0, +m.v[2] || 0);
    b.tyaw = +m.y || 0; b.tpitch = +m.pi || 0; if (m.w) setNetWeapon(b, m.w);
    b.hp = clamp(+m.hp || 0, 0, 100); b.inv = !!m.iv; b.fl = m.f | 0;
    if (m.a && !b.alive) { reviveBot(b); b.pos.copy(b.tp); b.prot = 0; }
    if (!m.a && b.alive && b.deathT === 0 && b.hp <= 0) { b.alive = false; }
    b.lastSt = now; return;
  }
  if (m.t === 'fire') {
    const a = m.a, c = m.b; if (!Array.isArray(a) || !Array.isArray(c)) return;
    const w = byId[m.w], from = new V3(+a[0], +a[1], +a[2]), to = new V3(+c[0], +c[1], +c[2]);
    if (!Number.isFinite(from.x + from.y + from.z + to.x + to.y + to.z)) return;
    tracer(from, to, w && w.tracer || 0xffd27a); if (w && w.snd) S.gun(w.snd, from, .9); b.fireFlash = .06; b.kick = 1; return;
  }
  if (m.t === 'fx') { if (m.k === 'gate') gates.net(m.id, m); else power.net(m); return; }
  if (m.t === 'chat') { chatAdd(b.name, String(m.m || '').slice(0, 120)); return; }
  if (m.t === 'boom') { const p = m.p; if (!Array.isArray(p) || !p.every(Number.isFinite)) return; const cfg = BLASTS[m.n] || ROCKET_BLAST; const hp0 = player.hp; explode(new V3(p[0], p[1], p[2]), null, { ...cfg, dmg: cfg.dmg * (m.r ? 1.2 : 1), owner: b, remote: true }); if (m.r && player.hp < hp0) player.rotUntil = now + 5; return; }
  if (m.t === 'hit') { if (m.to !== net.id) return; const d = clamp(+m.dmg || 0, 0, 200); hurtPlayer(d, b.pos.clone(), false, String(m.w || '').slice(0, 20), b); if (m.r) player.rotUntil = now + 5; if (m.s) player.warpT = Math.max(player.warpT || 0, clamp(+m.s || 0, 0, 4)); return; }
  if (m.t === 'died') {
    const killer = m.by === net.id ? player : net.peers.get(m.by) || null;
    if (b.alive || b.hp > 0) killBot(b, String(m.w || '').slice(0, 20), !!m.h, killer); else onKill(killer, b, String(m.w || ''), !!m.h);
    renderNetPlayers(); return;
  }
}
function updateNetBot(b, dt) {
  if (!b.alive) {
    b.deathT += dt; goDown(b, dt);
    if (b.deathT > 2.5) b.g.visible = false; b.guardFx.visible = false; b.mf.visible = false; return;
  }
  const k = 1 - Math.exp(-14 * dt);
  if (b.pos.distanceTo(b.tp) > 6) b.pos.copy(b.tp); else b.pos.lerp(b.tp, k);
  b.vel.copy(b.tv); b.onGround = b.tv.y === 0;
  let dy = b.tyaw - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * k;
  b.aimPitch = b.tpitch; b.reflectT = 0; b.prot = 0; b.see = false; b.g.visible = !b.inv;
  const F = b.fl | 0, w = b.kit[b.slot]; b.sliding = !!(F & 1); b.sprinting = !!(F & 2);
  if (F & 4 && w) { if (b.reloadT <= 0) b.reloadT = b.reloadDur = w.type === 'pump' ? (w.shellT || .4) * w.mag : w.reload || 1.5; b.reloadT = Math.max(.001, b.reloadT - dt); } else b.reloadT = 0;
  if (b.swing >= 0) { b.swing += dt / .5; if (b.swing >= 1) b.swing = -1; } else if (F & 8) b.swing = 0;
  animateBotBody(b, dt);
}
function netTick(dt) {
  net.sendT -= dt; if (net.sendT > 0) return; net.sendT = 1 / 20; if ((net.uiN = (net.uiN | 0) + 1) % 10 === 0) updateScoreUI();
  const w = cur();
  netSend({ t: 'st', p: [+player.pos.x.toFixed(2), +player.pos.y.toFixed(2), +player.pos.z.toFixed(2)], v: [+player.vel.x.toFixed(1), +player.vel.y.toFixed(1), +player.vel.z.toFixed(1)], y: +player.yaw.toFixed(3), pi: +player.pitch.toFixed(3), w: w ? w.id : '', hp: Math.round(player.hp), a: player.alive, iv: ADM.on && ADM.invis ? 1 : 0, f: (player.slideT > 0 ? 1 : 0) | (player.sprinting ? 2 : 0) | (wc.state === 'reload' ? 4 : 0) | (wc.swing >= 0 ? 8 : 0) });
}
{ try { const s = JSON.parse(localStorage.getItem('blitzduel_net')); if (s) $('netName').value = s.name || ''; } catch (e) { } }
$('netJoin').addEventListener('click', netJoin);
$('netLeave').addEventListener('click', () => { netClose(); enterFree('lobby'); openMenu('online'); });

// ================= TUTORIAL =================
// one short line at a time in the practice range; every step ends the moment the player has done it
const tut = { on: false, i: 0, k: 0, a: null, done: 0 };
const TUT = [
  { t: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동', n: 6, f: dt => Math.hypot(player.vel.x, player.vel.z) * dt },
  { t: '<kbd>Shift</kbd> 달리기', n: 1, f: dt => player.sprinting ? dt : 0 },
  { t: '<kbd>Space</kbd> 점프', n: 2, f: () => edge('air', !player.onGround && player.vel.y > 2) },
  { t: '달리다가 <kbd>CapsLock</kbd> 슬라이딩', n: 1, f: () => edge('slide', player.slideT > 0) },
  { t: '<kbd>좌클릭</kbd> 표적 맞히기', n: 3, f: () => { const d = pdmg.length; const r = d > (tut.a.d ?? d) ? 1 : 0; tut.a.d = d; return r; }, in: () => equip(0, true) },
  { t: '<kbd>우클릭</kbd> 정조준', n: 1, f: dt => wc.ads > .8 ? dt : 0 },
  { t: '<kbd>R</kbd> 장전', n: 1, f: () => edge('rl', wc.state === 'reload'), in: () => { const w = kit[0]; if (w && w.ammo >= w.mag) w.ammo = Math.max(1, w.mag - 5); updateAmmoUI(true); } },
  { t: '<kbd>2</kbd> 보조무기', n: 1, f: () => wc.slot === 1 ? 1 : 0 },
  { t: '<kbd>Q</kbd> 근접 공격', n: 1, f: () => edge('me', wc.swing >= 0 || wc.slot === 2) },
  { t: '<kbd>E</kbd> 유틸리티', n: 1, f: () => edge('ut', wc.slot === kit.length - 1), in: () => { player.hp = Math.min(player.hp, 60); updateHP(); } },
];
function edge(k, v) { const was = tut.a[k]; tut.a[k] = v; return v && was === false ? 1 : 0; }
function tutShow() {
  const e = $('tut'), s = TUT[tut.i]; e.hidden = !tut.on; if (!tut.on) return;
  e.innerHTML = s ? `<small>${tut.i + 1}/${TUT.length}</small><b>${s.t}</b><i><s></s></i><em>Enter 건너뛰기</em>` : '<b>준비 끝!</b>';
}
function tutStart() { audioInit(); closeMenuQuiet(); enterFree('practice'); lock(); Object.assign(tut, { on: true, i: 0, k: 0, a: {}, done: 0 }); hud.msg.style.opacity = 0; try { localStorage.setItem('blitzduel_tut', '1'); } catch (e) { } $('tutAsk').hidden = true; tutShow(); }
function tutNext() { tut.i++; tut.k = 0; tut.a = {}; S.click(1800, .4, .05); const s = TUT[tut.i]; if (s && s.in) s.in(); if (!s) tut.done = 2.2; tutShow(); }
function tutTick(dt) {
  if (!tut.on) { if (tut.ask && game.state !== 'lobby') { tut.ask = false; $('tutAsk').hidden = true; } return; } if (game.state !== 'practice') { tut.on = false; tutShow(); return; }
  if (tut.done > 0) { tut.done -= dt; if (tut.done <= 0) { tut.on = false; tutShow(); } return; }
  const s = TUT[tut.i]; tut.k += s.f(dt); const b = $('tut').querySelector('s'); if (b) b.style.width = Math.min(100, tut.k / s.n * 100) + '%';
  if (tut.k >= s.n) tutNext();
}
addEventListener('keydown', e => { if (tut.on && e.key === 'Enter' && inPlay() && !tut.done) { e.preventDefault(); e.stopImmediatePropagation(); tutNext(); } }, true);
$('goTut').addEventListener('click', tutStart); $('tutYes').addEventListener('click', tutStart);
$('tutNo').addEventListener('click', () => { $('tutAsk').hidden = true; try { localStorage.setItem('blitzduel_tut', '1'); } catch (e) { } });
try { if (!localStorage.getItem('blitzduel_tut')) { $('tutAsk').hidden = false; tut.ask = true; } } catch (e) { }

// ================= CHAT + ADMIN COMMANDS =================
let chatOpen = false;
const ADM_CODE = '235711';
const normCmd = t => String(t).toLowerCase().replace(/\s+/g, '');
function chatAdd(who, text, cls = '') {
  const log = $('chatLog'), d = document.createElement('div'); if (cls) d.className = cls;
  if (who) { const b = document.createElement('b'); b.textContent = who; d.appendChild(b); }
  d.appendChild(document.createTextNode(text)); log.appendChild(d);
  while (log.children.length > 9) log.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 9000);
}
const sys = t => chatAdd('', t, 'sys'), err = t => chatAdd('', t, 'err');
function openChat(pre) {
  if (ADM.aimFire) ADM.aimFire = false;
  chatOpen = true; input.keys = {}; input.L = input.R = false;
  const el = $('chatIn'); el.hidden = false; el.value = pre || ''; $('chat').classList.add('open'); el.focus(); renderSug();
}
function closeChat() { chatOpen = false; const el = $('chatIn'); el.blur(); el.hidden = true; el.value = ''; $('chat').classList.remove('open'); $('chatSug').innerHTML = ''; }
// command templates for suggestions: [shown, what Tab fills in]
const CMDS = [['/admin activate', '/admin activate'], ['/admin deactivate', '/admin deactivate'], ['/set.damage@(숫자)', '/set.damage@'], ['/set.damage@original', '/set.damage@original'],
  ['/set.HP@(숫자)', '/set.HP@'], ['/set.jump@(숫자)', '/set.jump@'], ['/set.speed@(숫자)', '/set.speed@'], ['/@X-ray', '/@X-ray'], ['/@disX-ray', '/@disX-ray'], ['/@fly', '/@fly'], ['/@disfly', '/@disfly'],
  ['/kill.(닉네임)', '/kill.'], ['/@TP.(닉네임)', '/@TP.'], ['/@invisiable', '/@invisiable'], ['/@visiable', '/@visiable'], ['/@aimbot', '/@aimbot'], ['/@disaimbot', '/@disaimbot']];
function lev(a, b) { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
const otherNames = () => bots.filter(b => !b.dummy || true).map(b => b.name);
function suggest(raw) {
  const t = normCmd(raw).replace(/^\//, ''); if (!raw.startsWith('/')) return [];
  // typing a name after kill. / @tp.
  const nm = /^(kill\.|@tp\.)(.*)$/.exec(t);
  if (nm) { const pre = nm[1] === 'kill.' ? '/kill.' : '/@TP.', q = nm[2]; return [...new Set(otherNames())].map(n => [n, normCmd(n).startsWith(q) ? 0 : normCmd(n).includes(q) ? 1 : 2 + lev(q, normCmd(n).slice(0, q.length))]).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([n]) => [pre + n, pre + n]); }
  return CMDS.map(c => { const k = normCmd(c[1]).replace(/^\//, ''); const sc = (k.startsWith(t) || t.startsWith(k)) ? 0 : lev(t.slice(0, k.length), k.slice(0, Math.max(t.length, 1))); return [c, sc]; }).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]);
}
function renderSug() {
  const el = $('chatSug'), v = $('chatIn').value; el.innerHTML = '';
  if (!v.startsWith('/') || !(ADM.on || ACC.isAdmin())) return;
  suggest(v).forEach((c, i) => { const d = document.createElement('div'); d.textContent = c[0]; if (i === 0) d.className = 'top'; el.appendChild(d); });
}
function findByName(q) {
  const n = normCmd(q); if (!n) return null; let best = null, bs = 1e9;
  for (const b of bots) { if (b.dummy && game.state !== 'practice') continue; const bn = normCmd(b.name), sc = bn === n ? 0 : bn.startsWith(n) ? 1 : bn.includes(n) ? 2 : 3 + lev(n, bn); if (sc < bs) { bs = sc; best = b; } }
  return bs <= 4 ? best : null;
}
function setAdmin(on) {
  ADM.on = on; $('admBadge').hidden = !on;
  if (!on) { if (ADM.aimFire) input.L = false; Object.assign(ADM, { dmg: null, hp: 100, jump: 1, speed: 1, xray: false, fly: false, invis: false, aim: false, aimFire: false, lockT: null }); if (player.hp > 100) player.hp = 100; updateHP(); }
}
function runCommand(raw) {
  const t = normCmd(raw).replace(/^\//, ''), num = (re, lo, hi) => { const m = re.exec(t); if (!m) return null; const v = parseFloat(m[1]); return Number.isFinite(v) ? clamp(v, lo, hi) : NaN; };
  if (t === 'adminactivate') { if (!ACC.isAdmin()) { err('어드민 권한이 없어요. Ctrl+Shift+Alt+C로 코드를 입력하세요'); return; } setAdmin(true); sys('어드민 모드 ON'); return; }
  if (t === 'admindeactivate') { if (!ADM.on) { sys('어드민 모드가 이미 꺼져 있어요'); return; } setAdmin(false); sys('어드민 모드 OFF · 모든 설정이 원래대로 돌아갔어요'); return; }
  if (!ADM.on) { err(ACC.isAdmin() ? '어드민 모드가 꺼져 있어요. /admin activate 를 먼저 입력하세요' : '어드민 권한이 없어요'); return; }
  let v;
  if (t === 'set.damage@original') { ADM.dmg = null; sys('데미지를 원래대로 복구했어요'); return; }
  if ((v = num(/^set\.damage@([\d.]+)$/, 0, 100000)) !== null) { if (isNaN(v)) return err('숫자를 입력하세요'); ADM.dmg = v; sys(`모든 무기 한 방 데미지: ${v}`); return; }
  if ((v = num(/^set\.hp@([\d.]+)$/, 1, 100000)) !== null) { if (isNaN(v)) return err('숫자를 입력하세요'); ADM.hp = v; if (player.alive) player.hp = v; updateHP(); sys(`체력: ${v}`); return; }
  if ((v = num(/^set\.jump@([\d.]+)$/, 0, 30)) !== null) { if (isNaN(v)) return err('숫자를 입력하세요'); ADM.jump = v; sys(`점프력: ${v}배`); return; }
  if ((v = num(/^set\.speed@([\d.]+)$/, 0, 30)) !== null) { if (isNaN(v)) return err('숫자를 입력하세요'); ADM.speed = v; sys(`이동 속도: ${v}배`); return; }
  if (t === '@x-ray' || t === '@xray') { ADM.xray = true; sys('X-ray ON'); return; }
  if (t === '@disx-ray' || t === '@disxray') { ADM.xray = false; sys('X-ray OFF'); return; }
  if (t === '@fly') { ADM.fly = true; sys('비행 ON · Space 위로, C/Ctrl 아래로'); return; }
  if (t === '@disfly') { ADM.fly = false; sys('비행 OFF'); return; }
  if (t === '@invisiable' || t === '@invisible') { ADM.invis = true; for (const b of bots) if (b.target === player) b.target = null; sys('투명화 ON'); return; }
  if (t === '@visiable' || t === '@visible') { ADM.invis = false; sys('투명화 OFF'); return; }
  if (t === '@aimbot') { ADM.aim = true; sys('에임봇 ON (/@disaimbot 로 해제)'); return; }
  if (t === '@disaimbot') { ADM.aim = false; ADM.lockT = null; if (ADM.aimFire) { ADM.aimFire = false; input.L = false; } sys('에임봇 OFF'); return; }
  let m;
  if ((m = /^kill\.(.+)$/.exec(t))) {
    const b = findByName(m[1]); if (!b) return err(`'${m[1]}' 닉네임을 찾을 수 없어요`); if (!b.alive) return err(`${b.name}은(는) 이미 죽어 있어요`);
    if (b.net) { for (let i = 0; i < 5; i++) netSend({ t: 'hit', to: b.net, dmg: 200, h: true, w: '어드민' }); } else killBot(b, '어드민', true, player);
    sys(`${b.name} 처치`); return;
  }
  if ((m = /^@tp\.(.+)$/.exec(t))) {
    const b = findByName(m[1]); if (!b) return err(`'${m[1]}' 닉네임을 찾을 수 없어요`);
    const d = new V3(player.pos.x - b.pos.x, 0, player.pos.z - b.pos.z); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); d.normalize();
    player.pos.set(b.pos.x + d.x * 1.4, b.pos.y + .1, b.pos.z + d.z * 1.4); player.vel.set(0, 0, 0); sys(`${b.name}에게 순간이동`); return;
  }
  const near = suggest(raw)[0]; err(`알 수 없는 명령어예요${near ? ` — 혹시 ${near[0]} ?` : ''}`);
}
function chatSubmit() {
  const v = $('chatIn').value.trim(); closeChat(); if (!v) return;
  if (v.startsWith('/')) { runCommand(v); return; }
  chatAdd(player.name, v, 'me'); if (net.on) netSend({ t: 'chat', m: v.slice(0, 120) });
}
$('chatIn').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); chatSubmit(); }
  else if (e.key === 'Escape') { e.preventDefault(); closeChat(); }
  else if (e.key === 'Tab') { e.preventDefault(); const sg = suggest($('chatIn').value)[0]; if (sg) { $('chatIn').value = sg[1]; renderSug(); } }
});
$('chatIn').addEventListener('input', renderSug);
$('chatIn').addEventListener('blur', () => { if (chatOpen) setTimeout(() => { if (chatOpen && document.activeElement !== $('chatIn')) closeChat(); }, 100); });
function closeAdmBox() { $('admBox').hidden = true; $('admCode').blur(); }
function openAdmBox() {
  const box = $('admBox'), el = $('admCode'); box.hidden = false; el.value = ''; input.keys = {}; input.L = input.R = false;
  $('admMsg').textContent = ACC.isAdmin() ? '이미 어드민 권한이 있어요 · 채팅에 /admin activate' : '코드를 입력하고 Enter';
  el.focus();
}
$('admCode').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { closeAdmBox(); return; }
  if (e.key !== 'Enter') return;
  if ($('admCode').value.trim() === ADM_CODE) { ACC.grantAdmin(); $('admMsg').textContent = `어드민 권한 획득! (${ACC.currentAccount() || '게스트'} 계정에 영구 저장)`; S.heal && S.heal(); setTimeout(() => { closeAdmBox(); sys('어드민 권한을 얻었어요. Enter로 채팅을 열고 /admin activate 를 입력하세요'); }, 1300); }
  else { $('admMsg').textContent = '코드가 틀렸어요'; S.empty && S.empty(); $('admCode').value = ''; }
});
$('admBox').addEventListener('mousedown', e => { if (e.target === $('admBox')) closeAdmBox(); });
// X-ray: every other player drawn through walls (their own meshes only; held weapons share the viewmodel's materials)
function xrayBot(b, on) {
  b._xr = on; const held = new Set((b.held || []).filter(Boolean).map(h => h.root));
  const walk = o => { if (held.has(o)) return; if (o.isMesh && !Array.isArray(o.material)) { if (on) { if (!o.userData.xm) { o.userData.xm0 = o.material; const c = o.material.clone(); c.depthTest = false; c.transparent = true; c.opacity = .9; o.userData.xm = c; } o.material = o.userData.xm; o.renderOrder = 10; } else if (o.userData.xm0) { o.material = o.userData.xm0; o.renderOrder = 0; } } for (const c of o.children) walk(c); };
  walk(b.g);
}
// aimbot: the view locks onto the best target while movement stays free (see moveYaw); whoever hit you first
// (and is still alive and in sight) is always the first choice, then the closest visible enemy
function aimbotTick() {
  const stop = () => { ADM.lockT = null; if (ADM.aimFire) { ADM.aimFire = false; input.L = false; } };
  if (!player.alive || !inPlay() || game.menuOpen || chatOpen || !$('admBox').hidden || !$('songBox').hidden) return stop();
  const eye = new V3(player.pos.x, player.pos.y + player.eye, player.pos.z), vis = [];
  for (const b of targetsOfPlayer()) {
    if (!b.alive && b.alive !== undefined) continue;
    const h = new V3(b.pos.x, b.pos.y + (b.crouch ? 1.2 : 1.64), b.pos.z), d = h.clone().sub(eye), L = d.length(); if (L > 160) continue;
    if (rayMap(eye, d.clone().normalize(), L - .3)) continue; vis.push({ b, h, L });
  }
  if (!vis.length) { if (ADM.lockT) player.yaw = player.moveYaw; return stop(); }
  const order = player.hitOrder || [];
  vis.sort((p, q) => { const a = order.indexOf(p.b), c = order.indexOf(q.b); const ra = a < 0 ? 1e6 : a, rc = c < 0 ? 1e6 : c; return ra - rc || p.L - q.L; });
  const t = vis[0], w = cur(); ADM.lockT = t.b;
  const d = t.h.clone().sub(eye); player.yaw = Math.atan2(-d.x, -d.z); player.pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.55, 1.55);
  const inRange = !(w && (w.type === 'melee' || w.type === 'saw')) || t.L < (w.range || 3);
  const busy = wc.state === 'equip' || wc.state === 'reload' || wc.quick || now < (ADM.holdT || 0);
  if (inRange && !busy) { input.L = true; input.press = .18; ADM.aimFire = true; } else if (busy && ADM.aimFire) { ADM.aimFire = false; input.L = false; } else if (ADM.aimFire) { ADM.aimFire = false; input.L = false; }
}

const KEEPER = { seed: 41, z: 0, skin: 0xe0b48c, fit: { top: 0x2d5a4e, pants: 0x2a2522, shoe: 0x1a1512, apron: 0xa8783a, hair: 0x4a4038, style: 'short' } };
function npcLook(dt) { // a living shopkeeper: shifts his weight, one hand on the counter, watches you and talks with his hands
  const n = mapInfo && mapInfo.npc; if (!n || !(dt > 0) || player.pos.distanceToSquared(n.position) > 1600) return; let b = n.userData.b;
  if (!b) { b = n.userData.b = { ...buildBlocks(KEEPER, 0xffffff), pos: n.position.clone(), vel: new V3(), yaw: n.rotation.y + Math.PI, onGround: true, hp: 1, seed: .3 }; n.parent.add(b.g); }
  b.g.position.copy(b.pos); b.g.rotation.set(0, b.yaw, 0); move(b, dt, { now, armed: false, calm: true }); b.torso.rotation.x -= .06; attachTop(b);
  const dx = player.pos.x - b.pos.x, dz = player.pos.z - b.pos.z, d = Math.hypot(dx, dz); let want = d < 14 ? Math.atan2(-dx, -dz) - b.yaw : 0; want = clamp(Math.atan2(Math.sin(want), Math.cos(want)), -1.1, 1.1);
  n.userData.look = damp(n.userData.look || 0, want, 5, dt); if (d < 14) b.head.rotation.y = n.userData.look; const tk = n.userData.tk = damp(n.userData.tk || 0, n.userData.talk ? 1 : 0, 7, dt); b.head.rotation.x = -.04 + Math.sin(now * 6.5) * .05 * tk;
  _bL.set(-.27, -.27, -.33); botArm(b.armL, null, _bL, BPOLE_L); b.armL.hand.rotation.set(0, 0, 0);
  swingArm(b, 1, _bR); _bG.set(.2 + Math.sin(now * 3.1) * .07, -.2 + Math.sin(now * 4.7) * .07, -.36 + Math.sin(now * 2.3) * .04); _bR.lerp(_bG, tk); botArm(b.armR, null, _bR, POLE_BK[1]); b.armR.hand.quaternion.copy(b.armR.fo.quaternion).multiply(FLIP);
}
// ---- shopkeeper: buy by talking ----
const NPC = { open: false, typeT: 0 };
function npcSay(text, opts) {
  const tx = $('npcText'), op = $('npcOpts'); tx.textContent = ''; op.innerHTML = '';
  let i = 0; clearInterval(NPC.typeT); if (mapInfo && mapInfo.npc) mapInfo.npc.userData.talk = true;
  NPC.typeT = setInterval(() => { i += 2; tx.textContent = text.slice(0, i); if (i % 6 === 0) S.click(1500 + Math.random() * 600, .08, .01); if (i >= text.length) { clearInterval(NPC.typeT); if (mapInfo && mapInfo.npc) mapInfo.npc.userData.talk = false; } }, 28);
  opts.forEach(([label, fn, dis], k) => { const b = document.createElement('button'); b.className = k ? 'ghost' : 'big'; b.innerHTML = `<kbd>${k + 1}</kbd> ${label}`; b.disabled = !!dis; b.onclick = () => { S.click(2200, .25, .02); fn(); }; op.appendChild(b); });
}
function npcMain(first) {
  const c = shop.st.cases, has = (c.skin || 0) + (c.fin || 0), coins = shop.st.coins;
  const hello = first ? ['어서 와, 요원! 오늘은 뭘 찾나?', '왔구나! 새 물건이 들어왔어.', '코인 좀 모았어? 좋은 거 있지.'][(Math.random() * 3) | 0] : '또 필요한 거 있어?';
  npcSay(`${hello} (보유 🪙${coins.toLocaleString()})`, [
    ['스킨 케이스 주세요 · 🪙250', () => npcBuy('skin')],
    ['피니셔 팩 주세요 · 🪙300', () => npcBuy('fin')],
    [`케이스 열래요${has ? ` (보유 ${has})` : ''}`, () => npcOpenPick(), !has],
    ['캐릭터 · 래핑 구경할게요', () => { closeNpc(true); shop.setTab('char'); openMenu('shop'); NPC.sell = true; }],
    ['보관함 보여 줘요', () => { closeNpc(true); shop.setTab('inv'); openMenu('shop'); NPC.sell = true; }],
    ['다음에 올게요', () => closeNpc()],
  ]);
}
function npcBuy(kind) {
  const nm = kind === 'skin' ? '스킨 케이스' : '피니셔 팩';
  if (!shop.buyCase(kind)) { npcSay('음… 코인이 모자라네. 매치에서 적을 쓰러뜨리면 코인이 쌓여!', [['알겠어요', () => npcMain(false)], ['다음에 올게요', () => closeNpc()]]); return; }
  shop.render(); npcSay(`좋은 선택이야! ${nm}는 보관함에 넣어 뒀어. 지금 바로 열어 볼래?`, [['지금 열기!', () => { closeNpc(true); openCaseFx(kind); }], ['하나 더 살게요', () => npcBuy(kind)], ['다른 것도 볼게요', () => npcMain(false)]]);
}
function npcOpenPick() {
  const c = shop.st.cases;
  npcSay('어떤 걸 열어 볼까? 두근두근하지!', [[`스킨 케이스 (${c.skin || 0})`, () => { closeNpc(true); openCaseFx('skin'); }, !c.skin], [`피니셔 팩 (${c.fin || 0})`, () => { closeNpc(true); openCaseFx('fin'); }, !c.fin], ['다른 것도 볼게요', () => npcMain(false)]]);
}
function openNpc() {
  if (NPC.open && $('npc').hidden) NPC.open = false; // closed by something else: he is free to talk again
  if (!shop || NPC.open || game.menuOpen) return;
  NPC.open = true; game.menuOpen = true; input.keys = {}; input.L = input.R = false; stopSaw(); stopFlame(); stopSpin(); player.sprinting = false;
  $('npc').hidden = false; unlock(); npcMain(true);
}
function closeNpc(keepUnlocked) {
  if (!NPC.open) return; NPC.open = false; clearInterval(NPC.typeT); if (mapInfo && mapInfo.npc) mapInfo.npc.userData.talk = false;
  $('npc').hidden = true; game.menuOpen = false; if (!keepUnlocked) lock();
}
addEventListener('keydown', e => { if (!NPC.open) return; if (e.code === 'Escape' || e.code === 'Tab') { e.preventDefault(); closeNpc(); return; } const n = +e.key; if (n >= 1 && n <= 9) { const b = $('npcOpts').children[n - 1]; if (b && !b.disabled) b.click(); } }, true);

// ---- case opening in the lobby: the box drops in front of you, shakes, bursts open and the prize rises out ----
const CASE_COL = { skin: [0x3a9bff, 0xb46bff], fin: [0xff5a1f, 0xffd166] };
let caseFx = null;
function openCaseFx(kind) {
  if (!isFree()) { hint('케이스는 로비에서 열 수 있어요'); return; }
  if (caseFx) return;
  if (game.menuOpen) closeMenuQuiet();
  const drop = shop.openCase(kind); if (!drop) { hint('열 수 있는 케이스가 없어요'); return; }
  const f = new V3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); let dist = 3.4; { const h0 = rayMap(new V3(player.pos.x, player.pos.y + 1, player.pos.z), f, 4); if (h0) dist = Math.max(1.8, h0.d !== undefined ? h0.d - 1 : player.pos.distanceTo(h0.p) - 1); } const base = player.pos.clone().addScaledVector(f, dist);
  const hit = rayMap(new V3(base.x, player.pos.y + 2, base.z), new V3(0, -1, 0), 6); base.y = hit ? hit.p.y : player.pos.y;
  const [c1, c2] = CASE_COL[kind], rc = new THREE.Color(shop.rcol(drop.r)).getHex();
  const g = new THREE.Group(); g.position.copy(base).add(new V3(0, 7, 0)); g.rotation.y = player.yaw; scene.add(g);
  const shell = new THREE.MeshStandardMaterial({ color: 0x4a5368, roughness: .3, metalness: .6, emissive: 0x10141c }), edge = new THREE.MeshBasicMaterial({ color: c1 }), seam = new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, .62, .78), shell); body.position.y = .31; body.castShadow = true; g.add(body);
  for (const [x, z, w, d] of [[0, .4, 1.22, .04], [0, -.4, 1.22, .04], [.61, 0, .04, .82], [-.61, 0, .04, .82]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, .05, d), edge); e.position.set(x, .05, z); g.add(e); }
  const sm = new THREE.Mesh(new THREE.BoxGeometry(1.25, .05, .83), seam); sm.position.y = .63; g.add(sm);
  const lidP = new THREE.Group(); lidP.position.set(0, .64, -.39); g.add(lidP);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.22, .2, .8), shell); lid.position.set(0, .1, .39); lid.castShadow = true; lidP.add(lid);
  const emb = new THREE.Mesh(new THREE.BoxGeometry(.34, .03, .34), edge); emb.position.set(0, .215, .39); emb.rotation.y = Math.PI / 4; lidP.add(emb);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.25, .5, 9, 24, 1, true), new THREE.MeshBasicMaterial({ color: rc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 4.8; g.add(beam);
  let prize = null; const w = byId[drop.w];
  if (w) { prize = shop.dressed(drop.k).root; prize.visible = true; prize.traverse(o => { if (o.isMesh) o.castShadow = false; }); const pg = new THREE.Group(); pg.add(prize); prize.rotation.y = Math.PI / 2; prize.position.set(0, 0, 0); pg.scale.setScalar(.001); pg.position.y = .5; g.add(pg); prize = pg; }
  caseFx = { t: 0, kind, drop, g, lidP, sm, seam, beam, prize, base, rc, c1, c2, landed: false, popped: false, shown: false, fin: false };
  S.whoosh(null, .8); hint('케이스가 도착했어요!', 1.6);
}
function caseTick(dt) {
  const c = caseFx; if (!c) return; c.t += dt; const t = c.t, g = c.g, P = c.base;
  if (!isFree()) { endCaseFx(); return; }
  if (t < .55) { const k = t / .55; g.position.y = P.y + 7 * (1 - k * k); }
  else if (!c.landed) { c.landed = true; g.position.y = P.y; puff(P.clone().add(new V3(0, .1, 0)), new V3(), .4, 2.6, .6, .5, 0xcfd6e0); burst(P.clone().add(new V3(0, .1, 0)), 16, new V3(0, 1, 0), 3, 0xcfd6e0, .5); S.land(); shake = Math.max(shake, .12); }
  const L = c.drop.r === 'legend', E = c.drop.r === 'epic';
  const popAt = L ? 2.6 : 2.1;
  if (t > .55 && t < popAt) {
    // anticipation: wobble that grows, light leaking from the seam, cycling colours that settle on the rarity
    const k = (t - .55) / (popAt - .55), wob = k * k * .09;
    g.rotation.z = Math.sin(t * (18 + k * 30)) * wob; g.rotation.x = Math.cos(t * (15 + k * 26)) * wob * .6;
    g.position.y = P.y + Math.abs(Math.sin(t * (10 + k * 20))) * k * .06;
    const cyc = [0xa9b4c2, 0x3a9bff, 0xb46bff, 0xffb020], col = k > .8 ? c.rc : cyc[((t * 7) | 0) % (L ? 4 : E ? 3 : 2)];
    c.seam.color.setHex(col); c.seam.opacity = .25 + k * .75; if (Math.random() < k * .5) burst(g.position.clone().add(new V3(0, .64, 0)), 1, new V3(0, 1, 0), 1.5, col, .4, 2);
    if (((t * (4 + k * 10)) | 0) !== c.tick) { c.tick = (t * (4 + k * 10)) | 0; S.click(900 + k * 1600, .15 + k * .2, .02); }
  }
  if (t >= popAt && !c.popped) {
    c.popped = true; g.rotation.set(0, g.rotation.y, 0); const top = g.position.clone().add(new V3(0, .8, 0));
    worldFlash(top, c.rc, L ? 26 : 14, .5, 18); burst(top, L ? 120 : 70, new V3(0, 1, 0), L ? 11 : 8, c.rc, 1.1, 6); burst(top, 40, new V3(0, 1, 0), 6, 0xffffff, .6, 4);
    puff(top, new V3(0, 1.5, 0), .5, 3.5, .9, .5, c.rc, true, TX.ring); S.boom(top, .35); S.heal && S.heal(); shake = Math.max(shake, L ? .35 : .2);
    if (L) for (let i = 0; i < 3; i++) setTimeout(() => { if (caseFx === c) { burst(top.clone().add(new V3(0, 1 + i * .6, 0)), 50, null, 9, 0xffd166, 1, 3); worldFlash(top, 0xffd166, 12, .3, 14); } }, 250 + i * 220);
  }
  if (c.popped) {
    const k = Math.min(1, (t - popAt) / .35), o = 1 - Math.pow(1 - k, 3);
    c.lidP.rotation.x = -o * 2.1 + Math.sin(Math.min(1, (t - popAt) / .8) * Math.PI) * .12;
    c.beam.material.opacity = Math.max(0, .22 * (1 - (t - popAt) / 3.2)) + .05; c.beam.rotation.y += dt;
    if (c.prize) { const q = Math.min(1, (t - popAt) / .9), b = q < 1 ? 1 + 1.7 * Math.pow(q - 1, 3) + .7 * Math.pow(q - 1, 2) : 1; c.prize.scale.setScalar(Math.max(.001, b * 2.2)); c.prize.position.y = .5 + q * 1.0 + Math.sin(t * 2) * .05; if (!c.light) { c.light = new THREE.PointLight(c.rc, 6, 5); c.light.position.set(0, 1.8, .6); c.g.add(c.light); } c.prize.rotation.y += dt * 1.3; }
    if (c.drop.kind === 'fin' && !c.fin && t > popAt + 1) { c.fin = true; shop.playFinisher(c.drop.fx, { pos: g.position.clone().add(new V3(0, .6, 0)), g: null }); }
    if (!c.shown && t > popAt + 1.3) { c.shown = true; showCaseCard(c.drop); }
  }
}
// ---- awakening: the second seed. A stage of its own: the seed goes in, the weapon tears, everything is swallowed, then it opens its eye ----
let awk = null;
const AWK_T = { seed: 1.5, in: 2.9, still: 5.2, boom: 5.75, title: 6.7, end: 11 };
function awakenFx(w) {
  if (awk || !isFree()) return; closeMenuQuiet(); $('hud').hidden = true; game.menuOpen = true; unlock(); S.musicDuck && S.musicDuck(true);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .02, 80), add = o => { sc.add(o); return o; };
  sc.background = new THREE.Color(0x050308); sc.environment = scene.environment; sc.fog = new THREE.Fog(0x050308, 5, 26);
  const key = add(new THREE.DirectionalLight(0xffe2ea, 1.6)); key.position.set(2, 4, 3); const rim = add(new THREE.PointLight(0x9aff2a, 6, 9)); rim.position.set(-1.6, .6, -1.2); const core = add(new THREE.PointLight(0xff2a50, 0, 14)); core.position.set(0, .2, .6);
  // the weapon before and after, on the same spot
  const wrap = root => { const g = new THREE.Group(), c = root.clone(true); c.visible = true; c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.setScalar(1); g.add(c); const b = new THREE.Box3().setFromObject(c), z = b.getSize(new V3()), m = b.getCenter(new V3()); c.position.sub(m); const k = 1.5 / Math.max(z.x, z.y, z.z); g.scale.setScalar(k); add(g); return g; };
  const live = w.m.root, after = wrap(live), before = wrap(shop.stockClone(live)); after.visible = false;
  // the great eye that opens behind it
  const eye = add(new THREE.Group()); eye.position.set(0, .3, -7); const R = 3.1, white = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0x3a0a14, roughness: .2, clearcoat: 1, emissive: 0x2a0008 }));
  const cap = new THREE.SphereGeometry(R * 1.004, 48, 20, 0, TAU, 0, .62); { const u = cap.attributes.uv, p = cap.attributes.position, q = R * Math.sin(.62) * 2; for (let i = 0; i < u.count; i++) u.setXY(i, .5 + p.getX(i) / q, .5 + p.getZ(i) / q); } const iris = new THREE.Mesh(cap, irisMat()); iris.rotation.x = Math.PI / 2; const ball = new THREE.Group(); ball.add(white, iris); eye.add(ball);
  const lids = [1, -1].map(s => { const l = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 48, 20, 0, TAU, 0, Math.PI / 2), awkFlesh()); m.rotation.x = s > 0 ? 0 : Math.PI; l.add(m); for (let i = 0; i < 11; i++) { const a = Math.PI * (.14 + i / 10 * .72), t = new THREE.Mesh(new THREE.ConeGeometry(.12, .75 + (i % 2) * .4, 6), awkBone()); t.position.set(Math.cos(a) * R * 1.05, s * .1, Math.sin(a) * R * 1.05); t.rotation.set(Math.PI / 2 - s * .5, 0, 0); l.add(t); } eye.add(l); return { l, s }; }); eye.visible = false;
  const AD = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const seed = add(new THREE.Group()); seed.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.055, 1), new THREE.MeshStandardMaterial({ color: 0x2a4a10, emissive: 0x9aff2a, emissiveIntensity: 1.6, roughness: .3 })));
  { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0x9aff2a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(.5); seed.add(gl); }
  // shafts of light tearing out, vines lashing round, splinters
  const rays = Array.from({ length: 16 }, () => { const m = add(new THREE.Mesh(new THREE.ConeGeometry(.16, 5, 10, 1, true).translate(0, -2.5, 0), AD(0xff3a5a, 0))); m.quaternion.setFromUnitVectors(new V3(0, -1, 0), new V3(rand(-1, 1), rand(-1, 1), rand(-.4, 1)).normalize()); m.userData.at = rand(0, 1.9); return m; });
  const vines = Array.from({ length: 12 }, (_, i) => { const pts = [], a0 = i / 12 * TAU, tw = rand(1.4, 3) * (i % 2 ? 1 : -1); for (let k = 0; k <= 9; k++) { const q = k / 9, a = a0 + tw * q, r = .12 + Math.sin(q * Math.PI) * rand(.45, .62) + q * .12; pts.push(new V3(Math.cos(a) * r, Math.sin(a) * r, rand(-.05, .05) + (q - .5) * (i % 3 - 1) * 1.5)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .021, 7), m = add(new THREE.Mesh(g, awkBone())); g.setDrawRange(0, 0); m.userData.n = g.index.count; m.userData.at = rand(0, .9); return m; });
  const N = 620, pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 3), pv = []; for (let i = 0; i < N; i++) { const v = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 5)); pp.set([v.x, v.y, v.z], i * 3); pv.push(v.clone()); } pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); const dust = add(new THREE.Points(pg, new THREE.PointsMaterial({ map: TX.dot, color: 0x9aff2a, size: .05, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }))); dust.frustumCulled = false;
  const rings = [0, 1, 2].map(i => { const m = add(new THREE.Mesh(new THREE.TorusGeometry(1, .012, 6, 90), AD(i ? 0xff3a5a : 0xffffff, 0))); m.rotation.set(i * .9, i * .6, 0); return m; });
  const flash = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false }))); flash.scale.setScalar(9); flash.renderOrder = 9;
  awk = { t: 0, w, scene: sc, cam, live, before, after, eye, ball, lids, seed, rays, vines, dust, pv, pp, rings, flash, core, rim, key, hb: 0, k: {} };
  const el = $('awkT'); el.hidden = false; el.className = ''; el.querySelector('span').textContent = w.name; try { renderer.compile(sc, cam); } catch (e) { }
}
function awkOnce(n, t, f) { if (awk.t >= t && !awk.k[n]) { awk.k[n] = 1; f(); } }
function awkTick(dt) {
  const a = awk, T = AWK_T; a.t += dt; const t = a.t, A = Math.min(1, t / 1.2);
  cam: { const c = a.cam; c.aspect = innerWidth / innerHeight; let d, an, h, look = 0; if (t < T.in) { const k = ease(t / T.in); d = lerp(1.05, 2.5, k); an = lerp(1.9, .85, k); h = lerp(.05, .35, k); } else if (t < T.still) { const k = (t - T.in) / (T.still - T.in); d = lerp(2.5, 1.7, k * k); an = .85 - k * 1.1; h = .35 - k * .4; } else if (t < T.boom) { d = 1.7 - (t - T.still) * .5; an = -.25; h = -.05; } else { const k = 1 - Math.exp(-(t - T.boom) * 1.6); d = lerp(1.3, 2.9, k); an = lerp(-.25, .12, k) + (t - T.boom) * .035; h = lerp(-.05, -.4, k); look = k * .12; }
    a.eye.position.set(-Math.sin(an) * 7, .55, -Math.cos(an) * 7); a.eye.rotation.y = an;
    const sh = t < T.in ? 0 : t < T.still ? (t - T.in) * .014 : t < T.boom ? 0 : .09 * Math.exp(-(t - T.boom) * 2); c.position.set(Math.sin(an) * d + rand(-1, 1) * sh, h + rand(-1, 1) * sh, Math.cos(an) * d + rand(-1, 1) * sh); c.lookAt(0, look, 0); c.fov = innerWidth < innerHeight ? 70 : 42; c.updateProjectionMatrix(); }
  a.hb -= dt; if (a.hb <= 0 && t < T.still) { a.hb = lerp(.95, .28, t / T.still); S.heartbeat && S.heartbeat(); a.beat = 1; } a.beat = Math.max(0, (a.beat || 0) - dt * 4);
  const g = t < T.boom ? a.before : a.after; g.rotation.set(Math.sin(t * .7) * .06, Math.PI / 2 + Math.sin(t * .4) * .12, 0);
  // the seed spirals in
  { const k = clamp((t - .3) / (T.in - .3), 0, 1), e = k * k, r = 1.25 * (1 - e), q = k * 9; a.seed.visible = t < T.in; a.seed.position.set(Math.cos(q) * r, Math.sin(q * .8) * r * .55, Math.sin(q) * r); a.seed.scale.setScalar(1 + a.beat * .5); a.rim.intensity = 5 + a.beat * 9; }
  awkOnce('groan', T.seed, () => S.groan(null, 1.7)); awkOnce('in', T.in, () => { S.squelch(null); S.boom(null, .5); S.roar(null, 1.4); a.fl = 1; });
  // it tears: light, vines, convulsions
  if (t >= T.in && t < T.boom) {
    const u = t - T.in, k = clamp(u / (T.still - T.in), 0, 1), hold = t > T.still ? 1 - (t - T.still) / (T.boom - T.still) : 1; g.rotation.x += Math.sin(t * 34) * .05 * k; g.rotation.z = Math.sin(t * 27) * .07 * k; g.scale.setScalar((g.userData.k || (g.userData.k = g.scale.x)) * (1 + Math.sin(t * 22) * .03 * k) * (t > T.still ? .25 + hold * .75 : 1));
    for (const r of a.rays) { r.material.opacity = clamp((u - r.userData.at) * 2.5, 0, .3) * (.7 + .3 * Math.sin(t * 30 + r.userData.at * 9)) * hold; r.scale.setScalar(hold); }
    for (const v of a.vines) { v.geometry.setDrawRange(0, Math.floor(clamp((u - v.userData.at) / .8, 0, 1) * v.userData.n / 3) * 3); v.scale.setScalar(t > T.still ? hold * hold : 1); v.rotation.z = Math.sin(t * 2 + v.userData.at * 7) * .1; }
    a.core.intensity = k * 16 * hold; a.rim.color.lerpColors(new THREE.Color(0x9aff2a), new THREE.Color(0xff2a50), k); a.dust.material.color.copy(a.rim.color); if ((a.sq = (a.sq || 0) - dt) <= 0 && t < T.still) { a.sq = lerp(.4, .13, k); S.click(rand(120, 420), .6, .07); if (Math.random() < .5) S.squelch(null); }
  }
  awkOnce('still', T.still, () => { S.portal(); });
  for (let i = 0; i < a.pv.length; i++) { const v = a.pv[i], o = i * 3; let s; if (t < T.still) s = 1 + Math.sin(t * .6 + i) * .06 - clamp((t - T.in) / 9, 0, .25); else if (t < T.boom) s = .75 * Math.pow(1 - (t - T.still) / (T.boom - T.still), 2); else s = (1 - Math.exp(-(t - T.boom) * 2.2)) * 1.7 + (t - T.boom) * .03; const c = Math.cos(t * .22), n = Math.sin(t * .22); a.pp[o] = (v.x * c - v.z * n) * s; a.pp[o + 1] = v.y * s; a.pp[o + 2] = (v.x * n + v.z * c) * s; } a.dust.geometry.attributes.position.needsUpdate = true;
  awkOnce('boom', T.boom, () => { a.before.visible = false; for (const r of a.rays) r.visible = false; for (const v of a.vines) v.visible = false; a.after.visible = a.eye.visible = true; a.fl = 2.4; S.boom(null, 1); S.sting(); S.roar(null, 2.4); a.key.intensity = 2.4; a.dust.material.size = .075; });
  if (t >= T.boom) {
    const u = t - T.boom; rotTick(a.live, dt); a.after.scale.setScalar((a.after.userData.k || (a.after.userData.k = a.after.scale.x)) * (1.12 - .12 * Math.exp(-u * 3) + Math.sin(t * 2) * .01)); a.after.position.y = Math.sin(t * 1.3) * .03 + .06; a.core.intensity = 10 + Math.sin(t * 5) * 3 + 40 * Math.exp(-u * 3);
    a.rings.forEach((r, i) => { const q = u - i * .13; r.material.opacity = q > 0 ? Math.exp(-q * 1.7) * .9 : 0; r.scale.setScalar(.2 + Math.max(0, q) * 7); });
    const op = ease(clamp((u - .35) / .5, 0, 1)) * (1 - Math.pow(Math.max(0, Math.sin((u - 2.6) * 1.4)), 60)); for (const { l, s } of a.lids) l.rotation.x = -s * (.08 + op * .72); a.ball.rotation.set(Math.sin(t * .9) * .1 + .05, Math.sin(t * .63) * .22, 0); a.eye.scale.setScalar(1 + .02 * Math.sin(t * 5));
  }
  awkOnce('open', T.boom + .4, () => S.whoosh(null, 1)); awkOnce('title', T.title, () => { $('awkT').className = 'on'; S.sting(); a.fl = .7; });
  a.fl = Math.max(0, (a.fl || 0) - dt * 2.4); a.flash.material.opacity = Math.min(1, a.fl); a.flash.material.color.set(t < T.in + .3 ? 0xd8ff9a : 0xffd8e0);
  if (t >= T.end) endAwk();
}
function endAwk() {
  const a = awk; if (!a) return; awk = null; $('awkT').hidden = true; $('awkT').className = ''; game.menuOpen = false; $('hud').hidden = false; S.musicDuck && S.musicDuck(false);
  for (const o of [...a.rays, ...a.vines, ...a.rings, a.dust]) o.geometry.dispose(); applyLoadout(); hint(`${a.w.name} 각성`, 3); lock();
}
addEventListener('keydown', e => { if (awk && (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter')) { e.preventDefault(); e.stopPropagation(); if (awk.t > .5) endAwk(); } }, true);
function showCaseCard(d) {
  const el = $('caseCard'), col = shop.rcol(d.r);
  el.style.setProperty('--rc', col);
  el.innerHTML = `<small style="color:${col}">${shop.RARITY[d.r].name}</small>${d.k ? `<div class="sw" style="${shop.thumbCss(d.k)}"></div>` : ''}<b>${esc(d.title)}</b><span>${esc(d.sub)}</span><div class="row actions"><button class="big" id="ccEq">바로 장착</button><button class="ghost" id="ccOk">닫기</button>${shop.st.cases[d.kind] ? `<button class="ghost" id="ccMore">하나 더 열기 (${shop.st.cases[d.kind]})</button>` : ''}</div>`;
  el.hidden = false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); unlock();
  $('ccEq').onclick = () => { shop.equipDrop(d); endCaseFx(); hint('장착했어요!'); };
  $('ccOk').onclick = () => endCaseFx();
  if ($('ccMore')) $('ccMore').onclick = () => { const k = d.kind; endCaseFx(true); openCaseFx(k); };
}
function endCaseFx(again) {
  const c = caseFx; $('caseCard').hidden = true; if (!c) return; caseFx = null;
  scene.remove(c.g); c.g.traverse(o => { if (o.geometry && !(c.prize && c.prize.children.includes(o))) o.geometry.dispose(); });
  shop.render(); if (!again && isFree() && !game.menuOpen) lock();
}

// ---- in-game account (no server, no sign-up) ----
function renderAcc() {
  const n = ACC.currentAccount(); $('accTab').textContent = '👤 ' + (n || '게스트');
  $('accIn').hidden = !n; $('accOutBox').hidden = !!n; $('accName').textContent = n;
  const l = ACC.list(); $('accList').textContent = l.length ? '이 컴퓨터의 계정: ' + l.join(', ') : '';
}
const accMsg = t => { $('accMsg').textContent = t; };
async function accDo(fn) { const err = await fn(); if (err) { accMsg(err); S.empty && S.empty(); return; } accMsg('완료! 다시 불러오는 중…'); setTimeout(() => location.reload(), 300); }
const accGo = () => { if ($('accLogin').disabled) return; $('accLogin').disabled = true; accDo(() => ACC.login($('accN').value, $('accP').value, accMsg)).finally(() => { $('accLogin').disabled = false; }); };
$('accLogin').addEventListener('click', accGo);
$('accP').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); accGo(); } });
$('accN').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('accP').focus(); } });
// progress follows the account to other computers: pushed to the cloud shortly after it changes
setInterval(() => ACC.push(), 20000); addEventListener('visibilitychange', () => { if (document.hidden) ACC.push(); }); setTimeout(() => ACC.push(), 3000);
$('accImport').addEventListener('click', () => accDo(() => ACC.importCode($('accImp').value, $('accP').value)));
$('accOut').addEventListener('click', () => accDo(async () => { ACC.logout(); return ''; }));
$('accCopy').addEventListener('click', () => { const c = ACC.exportCode(), ta = $('accCode'); ta.hidden = false; ta.value = c; ta.select(); try { navigator.clipboard.writeText(c).then(() => accMsg('계정 코드를 복사했어요'), () => accMsg('위 코드를 직접 복사하세요')); } catch (e) { accMsg('위 코드를 직접 복사하세요'); } });
$('accP').addEventListener('keydown', e => { if (e.key === 'Enter') $('accLogin').click(); });
renderAcc();
if (ACC.currentAccount()) $('netName').value = ACC.currentAccount();

shop = createShop({ canBuy: () => NPC.sell, onAwake: w => awakenFx(w), camera, onOpenCase: k => openCaseFx(k), key: ACC.shopKey(), WD, byId, M, scene, burst, puff, worldFlash, S, addFeed, hint, $, setModel: setWeaponModel, thumb: k => thumbFor(k), metreUV });
await tickle();
TH.push(...WD.map(w => w.id)); setQualMode(qual.mode);
gates = createGates({ player, scene, S, puff, burst, spark, rayMap, overlapAny, inside: inRoom, ground: groundAt, worldFlash, TX, rand, now: () => now, send: m => { if (net.on) netSend(m); }, busy: () => !!(story.cut || (base && base.holding())), flash: c => flashScreen(c) });
power = createPower({ scene, renderer, camera, player, S, TX, spark, burst, puff, tracer, isAwk, hint, message, ray: rayMap, damage: damageBot, targets: () => targetsOfPlayer(), kit: () => kit, cur, now: () => now, story: () => game.mode === 'story', fighting: () => player.alive && !awk && !story.cut && (game.state === 'fight' || isFree()), byName: n => WD.find(w => w.name === n), aim: aimBasis, o: _o, f: _f, flash: worldFlash, shake: k => { shake = Math.max(shake, k); }, ammoUI: () => updateAmmoUI(true), send: m => { if (net.on) netSend(m); },
  blast: (L, dmg, src, p) => { for (const b of L) blastQ.push({ b, dm: dmg, src, p, own: player, d: b.pos.distanceTo(p) }); blastQ.sort((a, b) => a.d - b.d); } });
base = createBase({ player, game, S, $, hint, message, puff, spark, burst, tracer, worldFlash, camera, scene, bots, input, projs, TX, byId, rayMap, overlapAny, placeEnt, makeBot, setBotKit, heldGun, hurtPlayer, updateHP, hideVM, hitmarker: () => hitmarker(false, true), now: () => now, map: () => mapInfo, clearWorld: clearWorldObjects, heldSlot: () => wc.slot, equipAt: i => equip(i, true), shop: () => shop, maxHp: () => admMaxHp(), refill: () => { refill(WD); updateAmmoUI(true); },
  removeBot: b => { const i = bots.indexOf(b); if (i >= 0) bots.splice(i, 1); scene.remove(b.g); scene.remove(b.mf); scene.remove(b.guardFx); if (b.ice) scene.remove(b.ice); b.tag.remove(); }, equipSlot: s => { const i = kit.findIndex(w => w.slot === s); if (i >= 0) equip(i, true); },
  openMenu: t => { setTimeout(() => { openMenu(t); unlock(); }, 40); }, freeze: (on, keep) => { if (on) { game.menuOpen = true; input.keys = {}; input.L = input.R = false; stopSaw(); stopFlame(); stopSpin(); player.sprinting = false; $('useP').classList.remove('on'); unlock(); } else { game.menuOpen = false; if (!keep) lock(); } },
  setFov: f => { if (Math.abs(camera.fov - f) > .01) { camera.fov = f; camera.updateProjectionMatrix(); } }, hudShow: on => { $('hud').style.opacity = on ? '' : '0'; }, flash: () => flashScreen(0xff3040), setTheme: (t, quiet) => { maps.theme(t, mapInfo); qual.redraw = true; shadowOf = null; rebuildEnv(); },
  reactor: c => { const h = hemi; if (c == null) { maps.theme(LOBBY_TIME[base.time], mapInfo); } else h.color.setHex(c).lerp(new THREE.Color(0xffffff), .45); } });
enterFree('lobby'); await tickle();
renderer.setSize(16, 16, false);
warmShaders();
openMenu('match');
window.__bd = { get power() { return power; }, get base() { return base; }, get gates() { return gates; }, dev: { crisis, packWave, spawnZ: (k, p) => spawnZombie(k, p), explode: (p, w) => explode(new V3(p.x, p.y, p.z), null, { ...rotBlast(ROCKET_BLAST, w ? isRotW(w) : isRotW(byId.rpg)) }), snap, loadout, applyLoadout, makeBot, damageBot, rayMap, groundAt, maps, animateBotBody, goDown, removeBot: b => { bots.splice(bots.indexOf(b), 1); scene.remove(b.g); b.tag.remove(); }, playScene, BEATS, BI, SCENES, fuseNext, fuseBoom, navNode, navField, sim(n, dt = 1 / 30) { for (let i = 0; i < n; i++) { step(dt); if (shop) shop.updateFx(dt); } }, SKINS, thumbFor, get thumbs() { return thumbs; }, scene, vmScene, bfs, flowNext, dbg: p => { const c = navNode(p.x, p.y, p.z); if (c < 0 || !p._f) return { x: -9, y: 0, z: 0 }; const nx = [0, 1, 2, 3, 4, 5, 6, 7].map(e => NAV.fw[c * 8 + e]).filter(q => q >= 0).sort((a, b) => p._f[a] - p._f[b])[0]; return { x: NAV.H[c], y: p._f[c], z: nx == null ? -1 : NAV.H[nx] }; }, keepIn, rayMap, overlapAny, NAV, navDir, SP, renderer, solids, moveEntity, isRotW, ARM, SMP, blocked: (x, z) => !!overlapAny(x, 0.3, z, .4, 1.4), applyLoadout, startRound, enterFree, maps, enterLoadout, openMenu, closeMenu, setMap: i => loadMap(i), get mapInfo() { return mapInfo; } }, vmRoot, vmCam, camera, game, player, wc, WD, byId, bots, equip, startMatch, input, S, loadout, readyUp, t: () => now, get kit() { return kit; }, projs, areas, pads, net, get shop() { return shop; }, ADM, story, enterStory, damageBot, A, BEATS, FY, startStage, startStageKeep, skipCut, freezeEnt, closeNpc, get mapInfo() { return mapInfo; } };
requestAnimationFrame(frame);
