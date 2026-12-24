import * as THREE from '../three.module.js';
import { A, audioInit, setVol, S, updateListener, stopLoops, audioTick } from './audio.js';
import { M, TX, placeSeg, BUILD, VARIANTS, buildBot, buildHuman, rocketModel, thrownModel, arrowModel } from './models.js';
import { createMaps, MAP_INFO, LOBBY_MAP, PRACTICE_MAP, STORY_MAP } from './maps.js';
import { createShop } from './shop.js';
import * as ACC from './account.js';

const V3 = THREE.Vector3;
const $ = id => document.getElementById(id);
let shop = null; const SHOP_DEF = () => shop ? shop.buff('def') : 1, SB = k => shop ? shop.buff(k) : 1;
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
function kf(p, keys) {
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
const camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.05, 400);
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
const maps = createMaps({ scene, renderer, sky, sun, hemi });
const solids = maps.solids;
// ---------- adaptive graphics quality (keeps the frame rate up on any machine) ----------
const QL = [{ pr: .55, sh: 0 }, { pr: .7, sh: 0 }, { pr: .85, sh: 1024 }, { pr: 1, sh: 1024 }, { pr: 1.25, sh: 2048 }, { pr: 1.6, sh: 2048 }];
const QMODE = { auto: 3, high: 5, mid: 3, low: 0 };
const qual = { mode: 'auto', lvl: 3, acc: 0, n: 0, good: 0, cool: 3 };
function applyQuality(l) {
  qual.lvl = l = clamp(l, 0, QL.length - 1); const L = QL[l], dpr = Math.max(1, window.devicePixelRatio || 1);
  renderer.setPixelRatio(Math.min(L.pr, dpr)); renderer.setSize(innerWidth, innerHeight, false);
  sun.castShadow = L.sh > 0;
  if (L.sh && sun.shadow.mapSize.x !== L.sh) { sun.shadow.mapSize.set(L.sh, L.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  renderer.shadowMap.needsUpdate = true;
}
function autoQuality(rdt) {
  if (qual.mode !== 'auto' || !(PLAY_STATES.has(game.state) || isFree()) || game.menuOpen || game.paused || document.hidden || rdt > .3) { qual.acc = qual.n = 0; return; }
  qual.acc += rdt; qual.n++; qual.cool -= rdt;
  if (qual.acc < 1.2) return;
  const avg = qual.acc / qual.n; qual.acc = qual.n = 0;
  if (qual.cool > 0) return;
  if (avg > 1 / 50 && qual.lvl > 0) { applyQuality(qual.lvl - 1); qual.cool = 1.2; qual.good = 0; }
  else if (avg < 1 / 110) { if (++qual.good >= 4 && qual.lvl < 4) { applyQuality(qual.lvl + 1); qual.cool = 3; qual.good = 0; } }
  else qual.good = 0;
}
function setQualMode(m) { qual.mode = QMODE[m] != null ? m : 'auto'; applyQuality(QMODE[qual.mode]); qual.cool = 2; }
let mapInfo = null;
// image-based lighting captured from the real map, so metal and gloss reflect the actual sky and surroundings
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
function rebuildEnv() {
  sky.material.uniforms.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
  sky.position.set(0, 0, 0);
  scene.environment = null; vmScene.environment = null;
  const py = scene.position.y; scene.position.y = -1.7; scene.updateMatrixWorld(true);
  const rt = pmrem.fromScene(scene, 0.03, 0.1, 650);
  scene.position.y = py; scene.updateMatrixWorld(true);
  if (envRT) envRT.dispose(); envRT = rt;
  scene.environment = rt.texture; vmScene.environment = rt.texture;
}

// ================= COLLISION / RAYS =================
function ovl(x, y, z, r, h, b) { return x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z && y + h > b.min.y && y < b.max.y; }
function overlapAny(x, y, z, r, h) { for (const b of solids) if (ovl(x, y, z, r, h, b)) return b; return null; }
function resolveH(e, a) {
  for (const b of solids) {
    if (!ovl(e.pos.x, e.pos.y, e.pos.z, e.r, e.h, b)) continue;
    const rise = b.max.y - e.pos.y;
    if (rise > 0 && rise <= 0.56 && e.wasGround && !overlapAny(e.pos.x, b.max.y + 0.002, e.pos.z, e.r, e.h)) { e.pos.y = b.max.y + 0.002; continue; }
    const c = (b.min[a] + b.max[a]) / 2;
    e.pos[a] = e.pos[a] < c ? b.min[a] - e.r - 0.001 : b.max[a] + e.r + 0.001;
    e.vel[a] = 0;
  }
}
function moveEntity(e, dt) {
  e.wasGround = e.onGround;
  const mx = Math.max(Math.abs(e.vel.x), Math.abs(e.vel.y), Math.abs(e.vel.z)) * dt;
  const steps = clamp(Math.ceil(mx / 0.12), 1, 24), sdt = dt / steps;
  let ground = false;
  for (let s = 0; s < steps; s++) {
    e.pos.x += e.vel.x * sdt; resolveH(e, 'x');
    e.pos.z += e.vel.z * sdt; resolveH(e, 'z');
    e.pos.y += e.vel.y * sdt;
    for (const b of solids) {
      if (!ovl(e.pos.x, e.pos.y, e.pos.z, e.r, e.h, b)) continue;
      if (e.vel.y <= 0) { e.pos.y = b.max.y; ground = true; } else e.pos.y = b.min.y - e.h - 0.001;
      e.vel.y = 0;
    }
    if (e.pos.y <= 0) { e.pos.y = 0; if (e.vel.y < 0) e.vel.y = 0; ground = true; }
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
  let best = null;
  if (d.y < -1e-6) { const t = -o.y / d.y; if (t >= 0 && t < maxT) best = { t, n: new V3(0, 1, 0) }; }
  for (const b of solids) {
    const h = rayBox(o, d, b.min, b.max, best ? best.t : maxT);
    if (h && (!best || h.t < best.t)) { const n = new V3(); n[h.axis] = h.sign; best = { t: h.t, n }; }
  }
  if (best) best.p = o.clone().addScaledVector(d, best.t);
  return best;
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
function worldFlash(pos, color, peak, dur, dist = 10) { const f = flashLights[flIdx++ % flashLights.length]; f.l.position.copy(pos); f.l.color.set(color); f.l.distance = dist; f.peak = peak; f.t = dur; f.max = dur; }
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
    if (q.p.y < 0.02) { q.p.y = 0.02; q.v.y *= -.35; q.v.x *= .6; q.v.z *= .6; }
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
for (let i = 0; i < 140; i++) { const m = new THREE.Mesh(decGeo, decMat); m.visible = false; scene.add(m); decals.push(m); }
let dIdx = 0;
function decal(p, n, size, mat = decMat) { const m = decals[dIdx++ % decals.length]; m.material = mat; m.visible = true; m.scale.set(size, size, 1); m.position.copy(p).addScaledVector(n, .012); _tq.copy(m.position).add(n); m.lookAt(_tq); m.rotateZ(rand(0, TAU)); }
let shake = 0;

// ================= WEAPON DEFINITIONS =================
const AR_EVENTS = [[.12, 'magOut'], [.62, 'magIn'], [.78, 'boltBack'], [.85, 'boltFwd']];
const WD = [
  // ---- primary ----
  { id: 'ar', slot: 'p', name: '돌격소총', en: 'AR-7 VANGUARD', desc: '안정적인 자동 연사. 모든 거리에서 믿음직한 만능 무기.', type: 'auto',
    dmg: 19, head: 1.5, rate: .095, mag: 30, reload: 2.1, spread: .024, adsSpread: .003, moveSpread: .016, bloom: .004, maxBloom: .02, range: 150, fall: [25, 70, .7],
    adsFov: 55, adsSpeed: 10, recoil: .008, recoilYaw: .0025, kick: .022, kickR: .045, equip: .45, hip: [.2, -.22, -.52], tracer: 0xffd27a, shell: 'brass',
    snd: { crackF: 2200, crack: .7, bodyF: 2600, bodyD: .17, body: 1, thumpF: 70, thump: .9, thumpD: .12, rev: .4, vol: .5 }, stats: [55, 85, 70, 80], events: AR_EVENTS },
  { id: 'sg', slot: 'p', name: '샷건', en: 'BRAWLER-12', desc: '펌프액션 9펠릿. 근거리에서 한 방에 승부를 낸다.', type: 'pump',
    dmg: 12, head: 1.25, pellets: 9, rate: .85, mag: 6, shellT: .46, spread: .075, adsSpread: .055, moveSpread: .01, range: 45, fall: [7, 22, .25],
    adsFov: 68, adsSpeed: 11, recoil: .045, recoilYaw: .008, kick: .07, kickR: .16, equip: .5, hip: [.21, -.21, -.5], tracer: 0xffc070, shell: 'red', speed: 1.04,
    snd: { crackF: 1500, crack: .9, bodyF: 1700, bodyD: .38, body: 1.3, thumpF: 48, thump: 1.4, thumpD: .26, rev: .55, vol: .72 }, stats: [95, 25, 20, 85] },
  { id: 'br', slot: 'p', name: '점사소총', en: 'TRIAD-3', desc: '정밀 3점사. 중거리 헤드샷으로 순식간에 끝낸다.', type: 'burst',
    dmg: 24, head: 1.6, burst: 3, burstGap: .065, rate: .36, mag: 24, reload: 2.2, spread: .016, adsSpread: .002, moveSpread: .014, range: 160, fall: [35, 90, .75],
    adsFov: 48, adsSpeed: 9, recoil: .006, recoilYaw: .0018, kick: .018, kickR: .035, equip: .45, hip: [.2, -.21, -.48], tracer: 0x8ff7ff, shell: 'brass',
    snd: { crackF: 3000, crack: .8, bodyF: 3300, bodyD: .13, body: .9, thumpF: 85, thump: .8, thumpD: .1, rev: .4, vol: .48, ring: 1400 }, stats: [65, 60, 85, 80],
    events: [[.1, 'magOut'], [.6, 'magIn'], [.78, 'boltBack'], [.84, 'boltFwd']] },
  { id: 'sn', slot: 'p', name: '저격소총', en: 'LONGSHOT .50', desc: '볼트액션 대구경. 헤드샷 즉사, 우클릭으로 스코프 줌.', type: 'bolt',
    dmg: 95, head: 2.2, rate: .25, bolt: .95, mag: 5, reload: 2.9, spread: .09, adsSpread: 0, moveSpread: .02, range: 400, fall: [100, 300, 1],
    adsFov: 18, adsSpeed: 6.5, recoil: .05, recoilYaw: .008, kick: .09, kickR: .2, equip: .6, hip: [.2, -.21, -.5], tracer: 0xffffff, shell: 'big', speed: .92,
    snd: { crackF: 1800, crack: 1.1, bodyF: 2100, bodyD: .55, body: 1.4, thumpF: 42, thump: 1.6, thumpD: .36, rev: .9, vol: .82 }, stats: [100, 10, 100, 70],
    events: [[.1, 'magOut'], [.42, 'magIn']] },
  { id: 'bw', slot: 'p', name: '활', en: 'WINDREAPER', desc: '당길수록 강해지는 화살. 들고 있으면 더블 점프 가능.', type: 'bow', proj: 'arrow',
    dmg: 30, dmgMax: 105, head: 1.8, rate: .1, nock: .5, drawTime: .85, mag: 1, spread: .004, adsSpread: 0, moveSpread: .008, dj: true,
    adsFov: 52, adsSpeed: 8, recoil: .004, kick: .02, kickR: .02, equip: .45, hip: [-.08, -.06, -.76], hipR: [.03, -.1, -.3], speed: 1.02, stats: [80, 30, 75, 90] },
  { id: 'rp', slot: 'p', name: 'RPG', en: 'BLASTER-R', desc: '범위 폭발. 발밑이나 벽에 쏘면 로켓 점프로 날아오른다.', type: 'rocket',
    dmg: 100, radius: 5.5, rate: .5, mag: 1, reload: 1.4, spread: .006, adsSpread: 0,
    adsFov: 62, adsSpeed: 7, recoil: .04, recoilYaw: .006, kick: .12, kickR: .12, equip: .6, hip: [.23, -.19, -.5], speed: .95, stats: [100, 10, 50, 75],
    events: [[.5, 'shellIn'], [.72, 'magIn']] },
  { id: 'gb', slot: 'p', name: '총검', en: 'DUALEDGE', desc: '명중 시 총↔검 변신. 검 모드 우클릭 대쉬. 탄이 없으면 총 고정.', type: 'gunblade',
    dmg: 28, head: 1.6, rate: .27, mag: 6, reload: 1.6, spread: .015, adsSpread: .003, moveSpread: .012, range: 120, fall: [25, 60, .75], swordDmg: 52, swordRate: .55,
    swordDash: { v: 19, t: .2, cd: 1.6 },
    adsFov: 58, adsSpeed: 10, recoil: .016, recoilYaw: .005, kick: .04, kickR: .08, equip: .45, hip: [.21, -.22, -.5], tracer: 0xff6a6a, shell: 'brass', speed: 1.06,
    snd: { crackF: 2600, crack: .85, bodyF: 2400, bodyD: .22, body: 1.1, thumpF: 60, thump: 1.1, thumpD: .15, rev: .45, vol: .6, ring: 1900 }, stats: [75, 50, 60, 90],
    events: [[.12, 'magOut'], [.6, 'magIn'], [.8, 'boltFwd']] },
  { id: 'mg', slot: 'p', name: '미니건', en: 'BUZZSAW M6', desc: '총열이 돌아간 뒤 초고속 연사. 들고 있으면 느려진다.', type: 'auto', spin: .45,
    dmg: 11, head: 1.4, rate: .048, mag: 120, reload: 3.2, spread: .035, adsSpread: .018, moveSpread: .02, bloom: .002, maxBloom: .018, range: 110, fall: [18, 50, .6],
    adsFov: 68, adsSpeed: 7, recoil: .003, recoilYaw: .0035, kick: .01, kickR: .02, equip: .7, hip: [.22, -.25, -.52], tracer: 0xffd27a, shell: 'brass', speed: .82,
    snd: { crackF: 2400, crack: .6, bodyF: 2200, bodyD: .1, body: .8, thumpF: 75, thump: .7, thumpD: .08, rev: .3, vol: .4 }, stats: [40, 100, 55, 30],
    events: [[.1, 'magOut'], [.55, 'magIn'], [.78, 'boltBack'], [.84, 'boltFwd']] },
  { id: 'ft', slot: 'p', name: '화염방사기', en: 'DRAGONBREATH', desc: '근거리 화염 분사. 맞은 적은 불타며 지속 피해를 입는다.', type: 'flame',
    dmg: 6, tick: .08, range: 9, mag: 100, reload: 2.4, equip: .55, hip: [.22, -.24, -.5], speed: 1.0, noAds: true, stats: [70, 95, 15, 80],
    events: [[.15, 'magOut'], [.6, 'magIn'], [.82, 'slideRel']] },
  { id: 'xb', slot: 'p', name: '석궁', en: 'NIGHTSTING', desc: '빠른 볼트 투사체. 헤드샷이 강력하고 스코프 줌이 가능.', type: 'semi', proj: 'bolt',
    dmg: 72, head: 2.0, rate: .3, mag: 1, reload: 1.45, projSpeed: 95, spread: .012, adsSpread: 0, moveSpread: .012,
    adsFov: 36, adsSpeed: 8, recoil: .02, recoilYaw: .004, kick: .04, kickR: .06, equip: .45, hip: [.2, -.21, -.48], speed: 1.0, stats: [85, 20, 85, 85],
    events: [[.3, 'boltBack'], [.62, 'shellIn'], [.8, 'boltFwd']] },
  // ---- secondary ----
  { id: 'pistol', slot: 's', name: '권총', en: 'P9 SIDEKICK', desc: '가볍고 정확한 반자동 권총. 빠른 교체와 기동성.', type: 'semi',
    dmg: 24, head: 1.6, rate: .15, mag: 12, reload: 1.3, spread: .013, adsSpread: .002, moveSpread: .01, range: 120, fall: [20, 50, .7],
    adsFov: 62, adsSpeed: 12, recoil: .011, recoilYaw: .004, kick: .03, kickR: .09, equip: .3, hip: [.16, -.17, -.4], tracer: 0xffd27a, shell: 'brass', speed: 1.08,
    snd: { crackF: 2800, crack: .75, bodyF: 2600, bodyD: .14, body: .9, thumpF: 90, thump: .8, thumpD: .1, rev: .35, vol: .5 }, stats: [45, 70, 55, 95],
    events: [[.14, 'magOut'], [.58, 'magIn'], [.8, 'slideRel']] },
  { id: 'uzi', slot: 's', name: '우지', en: 'BUZZ-9', desc: '초고속 연사 기관단총. 근거리 난사에 강하다.', type: 'auto',
    dmg: 12, head: 1.4, rate: .058, mag: 32, reload: 1.6, spread: .038, adsSpread: .018, moveSpread: .01, bloom: .004, maxBloom: .018, range: 80, fall: [12, 35, .55],
    adsFov: 66, adsSpeed: 12, recoil: .006, recoilYaw: .004, kick: .014, kickR: .03, equip: .32, hip: [.17, -.18, -.42], tracer: 0xffd27a, shell: 'brass', speed: 1.07,
    snd: { crackF: 3200, crack: .6, bodyF: 3000, bodyD: .1, body: .8, thumpF: 100, thump: .6, thumpD: .08, rev: .3, vol: .42 }, stats: [35, 100, 35, 95], events: AR_EVENTS },
  { id: 'revolver', slot: 's', name: '리볼버', en: 'THUNDER .44', desc: '6연발 대구경. 묵직한 한 발, 헤드샷 2방.', type: 'semi',
    dmg: 52, head: 1.8, rate: .5, mag: 6, reload: 2.0, spread: .01, adsSpread: .001, moveSpread: .013, range: 150, fall: [30, 80, .75],
    adsFov: 58, adsSpeed: 11, recoil: .045, recoilYaw: .008, kick: .06, kickR: .28, equip: .35, hip: [.16, -.17, -.4], tracer: 0xffe0a0, speed: 1.05,
    snd: { crackF: 1800, crack: 1, bodyF: 2000, bodyD: .35, body: 1.3, thumpF: 55, thump: 1.3, thumpD: .22, rev: .6, vol: .72 }, stats: [80, 30, 75, 90],
    events: [[.12, 'cylOut'], [.28, 'eject'], [.6, 'speedload'], [.82, 'cylIn']] },
  { id: 'shorty', slot: 's', name: '쇼티', en: 'SNUB-2', desc: '쌍열 소드오프 샷건. 2연속 근접 폭딜.', type: 'semi',
    dmg: 11, head: 1.2, pellets: 8, rate: .28, mag: 2, reload: 1.5, spread: .1, adsSpread: .08, moveSpread: .005, range: 35, fall: [5, 16, .25],
    adsFov: 70, adsSpeed: 12, recoil: .05, recoilYaw: .01, kick: .08, kickR: .3, equip: .32, hip: [.17, -.18, -.42], tracer: 0xffc070, speed: 1.06,
    snd: { crackF: 1500, crack: .9, bodyF: 1600, bodyD: .32, body: 1.25, thumpF: 50, thump: 1.3, thumpD: .22, rev: .5, vol: .7 }, stats: [90, 45, 15, 95],
    events: [[.14, 'breakOpen'], [.52, 'shellIn'], [.62, 'shellIn'], [.82, 'breakClose']] },
  { id: 'daggers', slot: 's', name: '투척 단검', en: 'KUNAI ×3', desc: '빠른 투척 단검 3자루. 들고 있으면 더블 점프 가능.', type: 'throw',
    dmg: 42, head: 1.5, rate: .34, mag: 3, reload: 1.4, projSpeed: 50, spread: .004, dj: true, equip: .3, hip: [.2, -.2, -.38], hipR: [.3, 0, -.25], speed: 1.08,
    stats: [55, 55, 60, 95], events: [[.4, 'slideRel']] },
  { id: 'sling', slot: 's', name: '슬링샷', en: 'PEBBLE KING', desc: '빠르게 연사하는 새총. 돌멩이는 벽에 7번까지 튕긴 뒤 사라진다.', type: 'auto', proj: 'pebble',
    dmg: 16, head: 1.5, rate: .19, nock: .15, mag: 16, reload: 1.5, projSpeed: 58, spread: .014, adsSpread: .006, moveSpread: .008,
    adsFov: 60, adsSpeed: 10, recoil: .003, kick: .015, kickR: .02, equip: .3, hip: [-.02, -.1, -.5], speed: 1.06, stats: [55, 45, 55, 95] },
  { id: 'flare', slot: 's', name: '플레어건', en: 'SUNFLARE', desc: '맞은 적에게 불이 붙는다. 바닥에 떨어지면 작은 불길.', type: 'semi', proj: 'flare',
    dmg: 28, head: 1.3, rate: .3, mag: 1, reload: 1.3, projSpeed: 48, spread: .006, adsSpread: 0, moveSpread: .01,
    adsFov: 62, adsSpeed: 11, recoil: .03, recoilYaw: .006, kick: .05, kickR: .25, equip: .3, hip: [.16, -.17, -.4], speed: 1.06, stats: [50, 30, 50, 95],
    events: [[.14, 'breakOpen'], [.55, 'shellIn'], [.82, 'breakClose']] },
  // ---- melee ----
  { id: 'fists', slot: 'm', name: '주먹', en: 'KNUCKLES', desc: '빠른 연타. 들고 있으면 더블 점프 가능.', type: 'melee', combo: true,
    dmg: 24, rate: .3, hitAt: .3, range: 2.4, arc: .6, dj: true, equip: .25, hip: [0, -.16, -.36], speed: 1.08 },
  { id: 'knife', slot: 'm', name: '칼', en: 'FANG', desc: '등 뒤를 찌르면 한 방에 처치. 이동 속도 +10%.', type: 'melee', backstab: true,
    dmg: 40, rate: .42, hitAt: .3, range: 2.6, arc: .6, equip: .25, hip: [.2, -.2, -.38], hipR: [.35, .2, -.15], speed: 1.1,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.15, .05, .05, .04, .2, -.45, -.6], [.38, -.22, -.06, -.12, -.25, .7, .75], [.55, -.2, -.08, -.1, -.3, .75, .8], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'hammer', slot: 'm', name: '해머', en: 'GROUNDBREAKER', desc: '느리지만 묵직한 내려찍기. 맞은 적을 밀어낸다.', type: 'melee', knock: 9,
    dmg: 72, rate: 1.05, hitAt: .48, range: 3.1, arc: .5, equip: .45, hip: [.24, -.24, -.48], hipR: [.75, -.2, -.25], speed: .95,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.32, .02, .1, .1, .7, 0, .1], [.5, -.06, -.18, -.12, -1.5, 0, .05], [.72, -.06, -.18, -.12, -1.5, 0, .05], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'saw', slot: 'm', name: '전기톱', en: 'RIPPER', desc: '누르는 동안 갈아버리며 더 빨리 달린다. 연료는 쓰지 않으면 자동 충전.', type: 'saw',
    dmg: 6, tick: .1, range: 2.5, arc: .55, equip: .5, hip: [.2, -.25, -.46], speed: .95, useSpeed: 1.3, mag: 100, reload: 2.2,
    events: [[.12, 'cylOut'], [.4, 'refuel'], [.86, 'cylIn']] },
  { id: 'scythe', slot: 'm', name: '낫', en: 'REAPER', desc: '넓은 휘두르기. 우클릭으로 길게 대쉬하며 벤다.', type: 'melee',
    dmg: 55, rate: .8, hitAt: .38, range: 3.7, arc: .45, dash: { v: 25, t: .34, cd: 3.5 }, dashDmg: 30, equip: .45, hip: [.24, -.22, -.5], hipR: [.55, -.35, -.35], speed: 1.0,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.22, .12, .06, .06, .1, -.6, -.25], [.45, -.4, -.05, -.12, -.1, 1.2, .35], [.62, -.4, -.05, -.12, -.1, 1.25, .35], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'katana', slot: 'm', name: '카타나', en: 'MOONCUT', desc: '빠르고 긴 베기. 우클릭·Q로 2초간 총알 반사 (폭발·화염·화살·근접은 반사 불가).', type: 'melee',
    dmg: 38, rate: .5, hitAt: .32, range: 3.2, arc: .5, reflect: { t: 2.2, cd: 9 }, equip: .35, hip: [.22, -.22, -.46], hipR: [.5, -.3, -.4], speed: 1.06,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.2, .1, .06, .04, .2, -.7, -.5], [.42, -.36, -.06, -.12, -.2, 1.1, .6], [.6, -.36, -.08, -.12, -.2, 1.15, .65], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'bat', slot: 'm', name: '야구배트', en: 'HOME RUN', desc: '맞은 적을 멀리 날려 보내는 풀스윙.', type: 'melee', knock: 13, lift: 7,
    dmg: 55, rate: .8, hitAt: .42, range: 3, arc: .5, equip: .4, hip: [.24, -.24, -.46], hipR: [.6, -.2, -.6], speed: 1.0,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.3, .12, .08, .1, .3, -.9, -.3], [.5, -.38, -.05, -.12, -.2, 1.3, .4], [.7, -.38, -.06, -.12, -.2, 1.35, .4], [1, 0, 0, 0, 0, 0, 0]] },
  // ---- utility ----
  { id: 'medkit', slot: 'u', name: '구급상자', en: 'PATCH KIT', desc: '체력 40 회복. 라운드당 2회.', type: 'util', util: 'medkit', mag: 2, heal: 40 },
  { id: 'pad', slot: 'u', name: '점프패드', en: 'BOUNCE PAD', desc: '던져서 설치. 밟으면 높이 튀어 오른다. 2개.', type: 'util', util: 'pad', mag: 2 },
  { id: 'c4', slot: 'u', name: 'C4', en: 'REMOTE C4', desc: '붙여 두고 다시 클릭해 원격 폭파. 로켓 점프에도 쓸 수 있다.', type: 'util', util: 'c4', mag: 1 },
  { id: 'grenade', slot: 'u', name: '수류탄', en: 'FRAG', desc: '튕기며 굴러가 2초 뒤 폭발. 2개.', type: 'util', util: 'grenade', mag: 2 },
  { id: 'flash', slot: 'u', name: '섬광탄', en: 'FLASHBANG', desc: '터지는 곳을 본 적의 시야를 빼앗는다. 2개.', type: 'util', util: 'flash', mag: 2 },
  { id: 'smoke', slot: 'u', name: '연막탄', en: 'SMOKE', desc: '10초간 연막 구름. 적의 시야를 막는다. 2개.', type: 'util', util: 'smoke', mag: 2 },
  { id: 'horn', slot: 'u', name: '전쟁의 뿔', en: 'WAR HORN', desc: '6초간 이동 속도 35% 증가.', type: 'util', util: 'horn', mag: 1 },
  { id: 'molotov', slot: 'u', name: '화염병', en: 'MOLOTOV', desc: '닿는 곳에 6초간 불바다. 2개.', type: 'util', util: 'molotov', mag: 2 },
  { id: 'mine', slot: 'u', name: '지뢰', en: 'LANDMINE', desc: '바닥에 설치, 적이 밟으면 폭발. 2개.', type: 'util', util: 'mine', mag: 2 },
  // ---- hidden: rewards for clearing the secret story ----
  { id: 'warp', slot: 'p', hidden: 'story', name: '왜곡', en: 'DISTORTION', desc: '공간을 비트는 광선. 일직선 위의 적을 모두 꿰뚫고, 맞은 적은 잠시 느려진다.', type: 'semi', pierce: true,
    dmg: 44, head: 1.45, rate: .4, mag: 8, reload: 1.8, spread: .004, adsSpread: 0, moveSpread: .012, range: 140,
    adsFov: 60, adsSpeed: 11, recoil: .03, recoilYaw: .008, kick: .06, kickR: .2, equip: .36, hip: [.17, -.18, -.42], tracer: 0xc48aff, speed: 1.0,
    snd: { crackF: 3400, crack: .45, bodyF: 900, bodyD: .3, body: 1.0, thumpF: 45, thump: 1.2, thumpD: .25, rev: .7, vol: .6 }, stats: [70, 45, 90, 80],
    events: [[.12, 'magOut'], [.62, 'magIn']] },
  { id: 'dual', slot: 's', hidden: 'story', name: '더블 피스톨', en: 'TWIN FANGS', desc: '양손에 한 자루씩. 좌우를 번갈아 가며 빠르게 쏟아붓는다.', type: 'auto', dual: true,
    dmg: 19, head: 1.5, rate: .1, mag: 24, reload: 1.6, spread: .02, moveSpread: .008, range: 100, fall: [16, 45, .65],
    recoil: .009, recoilYaw: .006, kick: .025, kickR: .08, equip: .32, hip: [0, -.17, -.4], tracer: 0xffd27a, shell: 'brass', speed: 1.07, stats: [45, 90, 45, 95],
    events: [[.18, 'magOut'], [.55, 'magIn'], [.84, 'slideRel']] },
  { id: 'spear', slot: 'm', hidden: 'story', name: '창', en: 'LONGFANG', desc: '가장 긴 찌르기. 멀리서 꿰뚫고, 우클릭으로 돌진하며 찌른다.', type: 'melee',
    dmg: 62, rate: .72, hitAt: .3, range: 4.3, arc: .4, dash: { v: 23, t: .3, cd: 4 }, dashDmg: 40, equip: .4, hip: [.2, -.22, -.5], hipR: [.12, -.05, -.08], speed: 1.04,
    swingKeys: [[0, 0, 0, 0, 0, 0, 0], [.22, .03, .03, .14, .06, .02, 0], [.4, -.05, .02, -.42, -.06, 0, 0], [.58, -.05, .02, -.4, -.06, 0, 0], [1, 0, 0, 0, 0, 0, 0]] },
  { id: 'iceray', slot: 'u', hidden: 'story', name: '얼음광선', en: 'CRYO RAY', desc: '맞은 적을 5초 동안 꽁꽁 얼린다. 2회.', type: 'util', util: 'iceray', mag: 2 },
];
// balance pass: lower damage overall, heavy weapons slow you down (more while firing)
const BAL = {
  ar: { dmg: 14, rate: .1 }, sg: { dmg: 13.5, rate: .8, spread: .062, adsSpread: .045, fall: [8, 24, .3] }, br: { dmg: 19 }, sn: { dmg: 58, head: 1.75, inflate: .22, bolt: .85, recoil: .085, recoilYaw: .02, camKick: 1, kick: .12, kickR: .3 }, bw: { dmg: 25, dmgMax: 90 },
  gb: { dmg: 22, swordDmg: 45 }, mg: { dmg: 6, rate: .05, spread: .045, adsSpread: .026, speed: .7, fireSlow: .7, stats: [25, 100, 45, 15] },
  ft: { dmg: 4, range: 7.5, speed: .8, fireSlow: .8, stats: [45, 95, 10, 35] }, xb: { dmg: 60, adsFov: 40 }, rp: { speed: .9 },
  pistol: { dmg: 18 }, uzi: { dmg: 9, rate: .065, spread: .045, adsSpread: .022, moveSpread: .014, stats: [28, 95, 30, 95] }, revolver: { dmg: 42 },
  shorty: { dmg: 12.5, spread: .085, adsSpread: .07 }, daggers: { dmg: 34 },  flare: { dmg: 20 },
  fists: { dmg: 30 }, knife: { dmg: 50 }, hammer: { dmg: 75 }, scythe: { dmg: 58, dashDmg: 35 }, bat: { dmg: 58 }, katana: { dmg: 52 },
};
const byId = {};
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
  const prep = m => { m.root.visible = false; vmRoot.add(m.root); if (!m.rhRest) m.rhRest = m.rh.position.clone(); m.root.traverse(o => { if (o.isMesh || o.isSprite) o.frustumCulled = false; }); return m; };
  w.m = w.mBase = prep(BUILD[w.id]());
  // weapon skins = other guns of the same class, built up front and swapped in place of the stock model
  w.vars = {}; for (const [vid, fn] of Object.entries(VARIANTS[w.id] || {})) w.vars[vid] = prep(fn());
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
function keepIn(e) {
  const bd = mapInfo && mapInfo.bounds; if (!bd) return;
  const r = (e.r || .35) + .05, x0 = bd[0] + r, x1 = bd[1] - r, z0 = bd[2] + r, z1 = bd[3] - r;
  if (e.pos.x < x0) { e.pos.x = x0; if (e.vel.x < 0) e.vel.x = 0; } else if (e.pos.x > x1) { e.pos.x = x1; if (e.vel.x > 0) e.vel.x = 0; }
  if (e.pos.z < z0) { e.pos.z = z0; if (e.vel.z < 0) e.vel.z = 0; } else if (e.pos.z > z1) { e.pos.z = z1; if (e.vel.z > 0) e.vel.z = 0; }
  if (e.pos.y > 40) { e.pos.y = 40; if (e.vel.y > 0) e.vel.y = 0; }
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
  // blocky (Roblox-style) arms: square sleeves, square cuff, one rectangular hand
  const up = new THREE.BoxGeometry(.1, 1, .1); up.translate(0, .5, 0);
  const fo = new THREE.BoxGeometry(.088, 1, .088); fo.translate(0, .5, 0);
  const elb = new THREE.BoxGeometry(.1, .1, .1), cuffG = new THREE.BoxGeometry(.094, .05, .094);
  // hand = separate blocks: glove back, bare-skin fingers wrapped around the grip, thumb, knuckle plate
  const palmG = new THREE.BoxGeometry(.03, .1, .086), fingG = new THREE.BoxGeometry(.068, .02, .026), thumbG = new THREE.BoxGeometry(.026, .026, .056), knG = new THREE.BoxGeometry(.034, .082, .02);
  const side = left => {
    const s = { up: new THREE.Mesh(up, M.sleeve), fo: new THREE.Mesh(fo, M.sleeve), el: new THREE.Mesh(elb, M.sleeve), cuff: new THREE.Group(), hand: new THREE.Group() };
    s.cuff.add(new THREE.Mesh(cuffG, M.cuff));
    if (left) { const wt = new THREE.Mesh(new THREE.BoxGeometry(.034, .036, .014), M.watch); wt.position.set(0, 0, -.052); s.cuff.add(wt); }
    const inner = new THREE.Group();
    const palm = new THREE.Mesh(palmG, M.glove); palm.position.set(.046, -.004, -.006); inner.add(palm);
    const kn = new THREE.Mesh(knG, M.knuckle); kn.position.set(.04, -.006, -.05); inner.add(kn);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(fingG, M.skin); f.position.set(.014, .034 - i * .0235, -.058 + i * .002); f.scale.x = 1 - i * .07; inner.add(f); }
    const th = new THREE.Mesh(thumbG, M.skin); th.position.set(-.022, .05, -.034); th.rotation.x = .35; inner.add(th);
    if (left) { inner.rotation.x = Math.PI / 2; inner.scale.x = -1; inner.position.set(-.006, -.03, 0); }
    s.hand.add(inner);
    s.wrist = left ? new V3(-.03, -.078, .045) : new V3(.03, -.056, .07);
    for (const o of [s.up, s.fo, s.el, s.cuff, s.hand]) { vmScene.add(o); o.traverse(x => x.frustumCulled = false); }
    return s;
  };
  ARM.R = side(false); ARM.L = side(true);
  ARM.rh = ARM.R.hand; ARM.lh = ARM.L.hand;
}
// katana guard glow in front of the viewmodel
let guardFlash = 0;
const vmGuard = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.ring, color: 0xa8dcff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
vmGuard.position.set(-.02, -.03, -.5); vmGuard.scale.setScalar(.55); vmGuard.visible = false; vmScene.add(vmGuard);
const FSH_R = new V3(.2, -.31, .16), FSH_L = new V3(-.21, -.32, .13), FPOLE_R = new V3(.75, -1, .2).normalize(), FPOLE_L = new V3(-.6, -1, .1).normalize();
const _fe = new V3(), _fw = new V3(), _fd = new V3();
function placeFPArm(A, sh, pole, show) {
  for (const k of ['up', 'fo', 'el', 'cuff', 'hand']) A[k].visible = show;
  if (!show) return;
  A.hand.updateMatrixWorld(true);
  _fw.copy(A.wrist).applyMatrix4(A.hand.matrixWorld);
  // arms stretch a little rather than leaving a gap when the weapon is pushed far forward
  const reach = _fw.distanceTo(sh), k = Math.max(1, reach / (.59 * .97));
  ik2(sh, _fw, .3 * k, .29 * k, pole, _fe);
  placeArm(A.up, sh, _fe); placeArm(A.fo, _fe, _fw); A.el.position.copy(_fe);
  A.cuff.position.copy(_fw); _fd.subVectors(_fw, _fe).normalize(); A.cuff.quaternion.setFromUnitVectors(_up, _fd);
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
  duel: { name: '라운드 대결', en: 'DUEL', desc: '라운드제 섬멸전. 5라운드 선승, 라운드 사이 장비 변경.', team: true, rounds: true },
  tdm: { name: '팀 데스매치', en: 'TDM', desc: '팀 대 팀, 죽으면 부활. 목표 처치 수를 먼저 채우면 승리.', team: true, respawn: true },
  ffa: { name: '개인전', en: 'FFA', desc: '모두가 적. 가장 먼저 15킬을 달성하면 승리.', respawn: true },
  gungame: { name: '건게임', en: 'GUN GAME', desc: '처치할 때마다 다음 무기로. 마지막 칼 처치로 승리.', respawn: true },
  online: { name: '온라인', en: 'ONLINE', desc: '친구와 함께하는 온라인 개인전', respawn: true, hidden: true },
};
const WIN = 5, ROUND_TIME = 100, MATCH_TIME = 300, LOADOUT_TIME = 15, RESPAWN_T = 3;
const game = { state: 'boot', paused: false, menuOpen: false, mode: 'duel', modeSel: 'duel', size: 1, diff: 'normal', mapSel: 0, map: 0, score: [0, 0], teamKills: [0, 0], round: 1, t: 0, clock: ROUND_TIME, count: 0, target: 0, matchOver: false, winner: null };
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
  if (att === player) { damageBot(t, dmg, !!o.head, o.w || { name }, o.p || new V3(t.pos.x, t.pos.y + 1.1, t.pos.z), o.melee, o.quiet); return; }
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
const wc = { slot: 0, state: 'equip', t: 0, cd: 0, ads: 0, bloom: 0, burstLeft: 0, burstT: 0, draw: 0, drawing: false, nockP: 1, boltP: 1, pumpP: 1, reloadP: 0, shellPhase: '', shellT: 0, needPump: false, swing: -1, swingDur: 1, hitAt: .3, swingHit: false, act: '', trans: 0, transTo: 0, pendingMode: null, kz: 0, vkz: 0, kr: 0, vkr: 0, flashT: 0, bobP: 0, lastShot: -9, autoReload: false, stringVib: 9, combo: false, sawOn: false, sawT: 0, c4: null, inserted: false, slideK: 0, sprintK: 0, spinK: 0, spinAng: 0, flameOn: false, flameT: 0, ck: 0, vck: 0, cr: 0, vcr: 0, lookDX: 0, lookDY: 0, swX: 0, swY: 0, vswX: 0, vswY: 0, roll: 0, parryT: -9, guardT0: -9 };
const cur = () => kit[wc.slot] || kit[0];
let now = 0;
// viewmodel spring (gives reloads and impacts a snappy, weighty settle)
const vs = { p: new V3(), pv: new V3(), r: new V3(), rv: new V3() };
const IMP = { magOut: [0, -.012, .004, -.07, .01, .05], magIn: [0, .02, -.012, .2, .02, -.1], boltBack: [0, 0, .022, .06, -.05, .12], boltFwd: [0, .004, -.024, -.1, .04, -.12], slideRel: [0, .012, .02, .14, 0, -.06], cylOut: [-.006, 0, 0, 0, 0, .22], cylIn: [.006, .012, 0, .12, 0, -.24], breakOpen: [0, -.012, 0, -.16, 0, 0], breakClose: [0, .016, 0, .22, 0, .04], shellIn: [0, .008, -.008, .07, 0, 0], pump: [0, 0, .022, .07, 0, 0], speedload: [0, .01, 0, .08, 0, .06], eject: [0, .014, 0, -.14, 0, 0], equip: [0, .025, 0, .16, 0, .04], boltUp: [0, 0, 0, 0, 0, .1], boltDown: [0, -.004, 0, 0, 0, -.12], land: [0, -.03, 0, -.1, 0, 0], jump: [0, -.015, 0, .06, 0, 0], done: [0, .012, -.006, .1, 0, 0] };
function vmImpulse(a, k = 1) { if (!a) return; const f = 24 * k; vs.pv.x += a[0] * f; vs.pv.y += a[1] * f; vs.pv.z += a[2] * f; vs.rv.x += a[3] * f; vs.rv.y += a[4] * f; vs.rv.z += a[5] * f; }
function sfx(name) { S[name](); vmImpulse(IMP[name]); }
function hideAllModels() { for (const w of WD) w.m.root.visible = false; for (const w of WD) if (w.m.P.trail && w.m.P.trail.parent) w.m.P.trail.parent.remove(w.m.P.trail); }
function stopSaw() { wc.sawOn = false; S.sawStop(); }
function stopFlame() { if (wc.flameOn) { wc.flameOn = false; S.flameStop(); } }
function stopSpin() { if (wc.spinK > 0) S.spinDown(); wc.spinK = 0; }
// a reload cancelled (weapon switch, quick melee/util, firing a pump) at >= 70% counts as complete
const RELOAD_KEEP = .7;
function settleReload() {
  const w = cur(); if (!w || wc.state !== 'reload') return false;
  let p;
  if (w.type === 'pump') { const need = Math.max(1, w.mag - (wc.pumpFrom ?? w.ammo)); p = (w.ammo - (wc.pumpFrom ?? w.ammo)) / need; }
  else p = wc.reloadP;
  if (p >= RELOAD_KEEP && w.ammo < w.mag) { w.ammo = w.mag; if (w.type === 'rocket') w.m.P.rocket.visible = true; updateAmmoUI(); hint('장전 완료'); return true; }
  return false;
}
function equip(slot, force, fast = 0, keepQuick = false) {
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
  wc.burstLeft = 0; wc.cd = Math.min(wc.cd, .05);
  // tactical reload (round still chambered): faster, no charging handle / slide release
  wc.tac = w.ammo > 0 && !!w.m.P.mag && ['auto', 'burst', 'semi', 'gunblade'].includes(w.type);
  if (w.type === 'pump') { wc.pumpFrom = w.ammo; wc.state = 'reload'; wc.shellPhase = 'start'; wc.shellT = 0; wc.needPump = w.ammo === 0; return; }
  wc.state = 'reload'; wc.reloadP = 0; wc.boltP = 1;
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
  const d = coneDir(spreadNow()), muz = muzzleWorld(w), hm = rayMap(_o, d, w.range), maxT = hm ? hm.t : w.range, end = hm ? hm.p.clone() : _o.clone().addScaledVector(d, w.range);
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
    if (b.alive) b.warpT = 1.4;
  }
  if (hm) { decal(hm.p, hm.n, .14); puff(hm.p.clone().addScaledVector(hm.n, .05), new V3(), .2, 1.2, .35, .55, 0xb46bff, true, TX.ring); burst(hm.p, 8, hm.n, 4, 0xc48aff, .35); }
  worldFlash(muz, 0xb46bff, 5, .08, 6); S.warp(null);
  return hits.length > 0;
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
  if (h.bot) { damageBot(h.bot, 8, false, w, h.p); freezeEnt(h.bot, 5); }
  else if (h.n) { puff(h.p.clone().addScaledVector(h.n, .05), new V3(), .3, 1.1, .6, .6, 0xbfeeff, true, TX.ring); burst(h.p, 10, h.n, 3, 0xdff8ff, .5); }
}
function fireHitscan(w) {
  if (w.pierce) return fireWarp(w);
  aimBasis();
  const n = w.pellets || 1, sp = spreadNow(), muz = muzzleWorld(w), acc = new Map(); let anyHit = false;
  for (let i = 0; i < n; i++) {
    const d = coneDir(sp), h = traceShot(_o, d, w.range, w.inflate || (n > 1 ? .1 : .06));
    if (i < 4 || n === 1) tracer(muz, h.p, w.tracer, w.type === 'bolt' ? 900 : 420, w.type === 'bolt' ? .04 : .022);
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
  const m = wc.ads > .5 ? .7 : 1;
  player.pitch = clamp(player.pitch + w.recoil * m, -1.55, 1.55);
  player.yaw += (Math.random() - .5) * 2 * w.recoilYaw * m;
  wc.vkz += w.kick * 28 * (wc.ads > .5 ? .55 : 1); wc.vkr += w.kickR * 28 * (wc.ads > .5 ? .45 : 1);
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
  const mp = muzzleWorld(w); worldFlash(mp, 0xffb060, 8 * big, .06, 7);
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
    S.gun(w.snd, null); muzzleFx(w, w.pellets ? 1.4 : w.type === 'bolt' ? 1.6 : w.id === 'revolver' ? 1.3 : 1);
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
  if (chk) { explode(chk.p.clone().addScaledVector(chk.n, .1), chk.n, ROCKET_BLAST); return; } // point blank (against a wall) → instant blast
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
    puff(muz.clone().addScaledVector(_f, .2), v, rand(.15, .3), rand(1.3, 2.2), Math.min(.55, reach / 14 + .05), .9, 0xffffff, true, TX.flame);
  }
  if (Math.random() < .4) puff(muz.clone().addScaledVector(_f, reach * .7), new V3(0, 1.2, 0), .5, 2, .9, .25, 0x555048);
  if (hit && Math.random() < .3) spark(hit.p, hit.n.clone().multiplyScalar(2), 0xffa040, .5, -1);
  worldFlash(muz.clone().addScaledVector(_f, 2), 0xff8a3a, 14, .1, 8);
  for (const b of targetsOfPlayer()) {
    const c = new V3(b.pos.x, b.pos.y + 1, b.pos.z), to = c.clone().sub(_o), d = to.length();
    if (d > w.range + .4) continue; to.multiplyScalar(1 / d);
    if (to.dot(_f) < .86 && d > 1.4) continue;
    if (rayMap(_o, to, Math.max(0, d - .4))) continue;
    damageBot(b, w.dmg, false, w, c, false, true); igniteEnt(b, 3, player);
  }
  shake = Math.max(shake, .02); wc.lastShot = now;
}
function startAction(dur, hitAt, act = '') { wc.swing = 0; wc.swingDur = dur; wc.hitAt = hitAt; wc.swingHit = false; wc.act = act; }
function tryDash(w, cfg) {
  if (!cfg || w._dcd > 0 || player.dashT > 0 || !player.alive) return;
  w._dcd = cfg.cd; player.dashT = cfg.t; player.dashV = cfg.v; player.dashW = w; player.dashHit.clear();
  player.dashDir.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  player.airLock = cfg.t + .05; S.dash(); shake = Math.max(shake, .08);
  updateAmmoUI(true);
}
function updateWeapon(dt) {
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
    if (w.type === 'pump') updateShotgunReload(w, dt);
    else {
      const prev = wc.reloadP; wc.reloadP = Math.min(1, wc.reloadP + dt * SB('reload') / (w.reload * (wc.tac ? .85 : 1)));
      if (w.events) for (const [t, s] of w.events) if (prev < t && wc.reloadP >= t) {
        if (wc.tac && (s === 'boltBack' || s === 'boltFwd' || s === 'slideRel')) continue;
        sfx(s); if (s === 'eject') revolverEject(w);
        if (s === 'magOut' && !wc.tac) S.magDrop();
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
    if (!wc.swingHit && wc.swing >= wc.hitAt) { wc.swingHit = true; if (player.alive) actionHit(w); }
    if (wc.swing >= 1) wc.swing = -1;
  }
  if (wc.pendingMode && wc.cd <= w.rate * .35 && wc.swing < 0) { setMode(wc.pendingMode); wc.pendingMode = null; }
  const wantAds = input.R && canAds() && canAct;
  if (wantAds !== !!wc.wasAds) { wc.wasAds = wantAds; vmImpulse(wantAds ? [0, -.012, .012, -.06, 0, .05] : [0, .006, -.008, .05, 0, -.04]); }
  const spr = !!player.sprinting; if (spr !== !!wc.wasSpr) { wc.wasSpr = spr; vmImpulse(spr ? [.006, -.012, 0, .14, -.04, -.12] : [-.004, .01, 0, -.1, .03, .1]); }
  wc.ads = damp(wc.ads, wantAds ? 1 : 0, w.adsSpeed, dt); if (wc.ads < .001) wc.ads = 0;
  if (wc.sawOn && (!attackOK || w.type !== 'saw' || !(input.L || (wc.quick && wc.quick.saw > 0)) || w.ammo <= 0 || wc.state !== 'idle')) stopSaw();
  if (wc.flameOn && (!attackOK || w.type !== 'flame' || !input.L || w.ammo <= 0 || wc.state !== 'idle')) stopFlame();
  if (!canAct) { wc.burstLeft = 0; if (w.type === 'bow') { wc.drawing = false; wc.draw = damp(wc.draw, 0, 10, dt); } return; }
  // right-click abilities
  if (input.rPress > 0) {
    if (w.type === 'gunblade' && w.mode === 'sword' && wc.trans > .9) { input.rPress = 0; tryDash(w, w.swordDash); }
    else if (w.dash) { input.rPress = 0; tryDash(w, w.dash); }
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
      if ((input.L || input.press > 0) && wc.cd <= 0 && wc.swing < 0) { input.press = 0; meleeSwing(w); }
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
    if (w.knock) { const f = new V3(_f.x, 0, _f.z).normalize(); best.vel.addScaledVector(f, w.knock); best.vel.y += w.lift || 5; best.onGround = false; shake = Math.max(shake, .2); }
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
  wc.cd = w.rate; wc.combo = !wc.combo; startAction(w.rate, w.hitAt, 'melee');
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
// Q = quick melee (or its skill), E = quick utility; returns to the previous weapon afterwards
function quickUse(kind) {
  const canAct = player.alive && (game.state === 'fight' || isFree()) && !game.menuOpen;
  if (!canAct || wc.quick) return;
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
  const q = wc.quick; q.t += dt;
  if (!canAct) { wc.quick = null; return; }
  if (!q.started) {
    if (wc.state !== 'idle' || wc.swing >= 0) return;
    q.started = true; wc.cd = 0; input.press = 0;
    if (q.kind === 'u') { if (!utilPress(w)) q.fail = true; }
    else if (w.reflect && w._dcd <= 0) startReflect(w);
    else if (w.dash && w._dcd <= 0) { tryDash(w, w.dash); S.swing(1.1); }
    else if (w.type === 'saw') { if (w.ammo > 0) q.saw = .7; }
    else meleeSwing(w);
    return;
  }
  if (q.saw > 0) { q.saw -= dt; if (q.saw > 0) return; }
  if (!q.fail && q.t < 5 && (wc.swing >= 0 || player.dashT > 0 || player.reflectT > 0 || q.t < .12)) return;
  wc.quick = null;
  if (q.ret >= 0 && q.ret < kit.length) equip(q.ret, true, .22);
}
function useUtil(w) {
  if (w.ammo <= 0) return;
  w.ammo--; updateAmmoUI(true);
  if (w.util === 'medkit') { player.hp = Math.min(admMaxHp(), player.hp + w.heal * SB('heal')); updateHP(); S.heal(); healT = .6; return; }
  if (w.util === 'horn') { player.buffT = 6; S.horn(); message('전쟁의 뿔', '6초간 이동 속도 증가', 1.2); return; }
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
  explode(q.p.clone(), q.n || new V3(0, 1, 0), C4_BLAST);
}

// ================= PROJECTILES / AREAS =================
const ROCKET_BLAST = { dmg: 72, r: 5.5, knock: 11, self: 22, name: 'RPG' };
const GRENADE_BLAST = { dmg: 62, r: 5, knock: 8, self: 30, name: '수류탄' };
const C4_BLAST = { dmg: 85, r: 6, knock: 14, self: 30, name: 'C4', big: 1.2 };
const MINE_BLAST = { dmg: 58, r: 3.5, knock: 8, self: 25, name: '지뢰' };
const PDEF = { rocket: { g: 0 }, arrow: { g: 9.8 }, bolt: { g: 3 }, flare: { g: 7 }, dagger: { g: 5 }, pebble: { g: 9.8 }, grenade: { g: 14 }, flash: { g: 14 }, smoke: { g: 14 }, molotov: { g: 14 }, c4: { g: 14 }, mine: { g: 16 }, pad: { g: 16 } };
const projs = [], areas = [], pads = [];
const _z = new V3(0, 0, -1), _y = new V3(0, 1, 0);
function flareModel() {
  const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd0a0 })); g.add(m);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: 0xff6a2a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.set(1.1, 1.1, 1); g.add(s); return g;
}
function spawnProj(type, p, v, extra = {}) {
  let g;
  if (type === 'rocket') g = rocketModel();
  else if (type === 'arrow') { g = new THREE.Group(); arrowModel(g).position.z = .38; }
  else if (type === 'bolt') { g = new THREE.Group(); const a = arrowModel(g); a.scale.setScalar(.6); a.position.z = .22; }
  else if (type === 'flare') g = flareModel();
  else g = thrownModel(type === 'dagger' ? 'dagger' : type);
  g.position.copy(p); scene.add(g);
  const q = Object.assign({ type, g, p: p.clone(), v: v.clone(), life: 8, age: 0, bounces: 0, stuck: false, rest: false, n: null, trail: 0, armT: 0, beep: 0, owner: player }, extra);
  projs.push(q); return q;
}
function removeProj(i) { const q = projs[i]; scene.remove(q.g); projs.splice(i, 1); if (q === wc.c4) { wc.c4 = null; updateAmmoUI(true); } }
function clearWorldObjects() {
  for (const q of projs) scene.remove(q.g); projs.length = 0; wc.c4 = null;
  for (const p of pads) scene.remove(p.g); pads.length = 0;
  areas.length = 0;
  for (const d of decals) d.visible = false;
}
function reflect(v, n, rest, fric = .8) { const dn = v.dot(n); v.addScaledVector(n, -(1 + rest) * dn); const vn = n.clone().multiplyScalar(v.dot(n)); const vt = v.clone().sub(vn).multiplyScalar(fric); v.copy(vt.add(vn)); }
function updateProjs(dt) {
  for (let i = projs.length - 1; i >= 0; i--) {
    const q = projs[i]; q.age += dt; q.life -= dt;
    if (q.type === 'grenade' && q.age >= 2.2) { explode(q.p.clone().add(new V3(0, .1, 0)), q.rest ? new V3(0, 1, 0) : null, { ...GRENADE_BLAST, owner: q.owner }); removeProj(i); continue; }
    if (q.type === 'flash' && q.age >= 1.5) { flashBurst(q.p.clone().add(new V3(0, .15, 0)), q.owner); removeProj(i); continue; }
    if (q.type === 'smoke' && q.age >= 1.5) { makeSmoke(q.p.clone()); removeProj(i); continue; }
    if (q.life <= 0) { if (q.type === 'rocket') explode(q.p.clone(), null, { ...ROCKET_BLAST, owner: q.owner }); removeProj(i); continue; }
    if (q.stuck || q.rest) {
      if (q.type === 'c4') { q.beep -= dt; if (q.beep <= 0) { q.beep = 1; S.c4beep(q.p); } }
      if (q.type === 'mine') {
        q.armT -= dt;
        if (q.armT <= 0 && !q.armed) { q.armed = true; S.mineArm(q.p); }
        if (q.armed) for (const b of enemiesOf(q.owner)) if (Math.hypot(b.pos.x - q.p.x, b.pos.z - q.p.z) < 1.5 && Math.abs(b.pos.y - q.p.y) < 1.2) { explode(q.p.clone().add(new V3(0, .2, 0)), new V3(0, 1, 0), { ...MINE_BLAST, owner: q.owner }); removeProj(i); break; }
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
    if (q.type === 'rocket' || q.type === 'arrow' || q.type === 'dagger' || q.type === 'bolt') q.g.quaternion.setFromUnitVectors(_z, dir);
    else if (q.type !== 'flare') { q.g.rotation.x += dt * 9; q.g.rotation.z += dt * 5; }
    if (q.type === 'rocket') { q.trail -= dt; if (q.trail <= 0) { q.trail = .018; puff(q.p.clone().addScaledVector(dir, -.25), new V3(rand(-.3, .3), rand(0, .4), rand(-.3, .3)), .25, 1.1, 1.1, .4, 0xd8d8d8); spark(q.p.clone().addScaledVector(dir, -.2), dir.clone().multiplyScalar(-6).add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1))), 0xffa040, .15, 0); } }
    if (q.type === 'molotov' || q.type === 'flare') { q.trail -= dt; if (q.trail <= 0) { q.trail = q.type === 'flare' ? .02 : .05; spark(q.p.clone(), new V3(rand(-.5, .5), rand(0, 1), rand(-.5, .5)), 0xffa040, .4, -1); if (q.type === 'flare') puff(q.p.clone(), new V3(0, .5, 0), .15, .6, .6, .25, 0xffb080); } }
  }
}
function onImpact(q, i, hp, n, bot, hb, dir) {
  switch (q.type) {
    case 'rocket': explode(bot ? hp : hp.clone().addScaledVector(n, .15), bot ? null : n, { ...ROCKET_BLAST, direct: bot, owner: q.owner }); removeProj(i); return;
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
    case 'molotov': igniteAt(hp, n, q.owner); removeProj(i); return;
    case 'c4':
      q.stuck = true; q.p.copy(hp).addScaledVector(n, .03); q.n = n.clone(); q.v.set(0, 0, 0); q.g.position.copy(q.p); q.g.quaternion.setFromUnitVectors(_y, n); S.click(1500, .6, .05, 0, hp); return;
    case 'mine': case 'pad':
      if (q.type === 'pad' && !bot) { makePad(hp, false, n); removeProj(i); return; }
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
  const owner = cfg.owner || player, mul = owner === player || owner.net ? 1 : DIFF[game.diff].dmg;
  if (game.mode === 'online' && owner === player && !cfg.remote) netSend({ t: 'boom', p: [p.x, p.y, p.z], n: cfg.name });
  // online: each player's own client computes the splash it takes (from the 'boom' message), so no double hits
  if (!cfg.remote && !(game.mode === 'online' && owner === player)) for (const b of enemiesOf(owner)) {
    if (b === player) continue;
    const c = new V3(b.pos.x, b.pos.y + .9, b.pos.z), d = c.distanceTo(p);
    if (b === cfg.direct || d < R) { const dm = (b === cfg.direct ? cfg.dmg : lerp(cfg.dmg * .9, 20, d / R)) * mul; hurt(b, dm, owner, { name: cfg.name, p: c }); b.vel.addScaledVector(c.clone().sub(p).normalize(), 8 * Math.max(0, 1 - d / R)); b.vel.y += 4; b.onGround = false; }
  }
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
        player.vel.addScaledVector(dir, cfg.knock * 2 * kk + 4); player.vel.y += 9 * kk;
        player.vel.y = Math.min(player.vel.y, 27); player.airLock = .4;
      } else { player.vel.addScaledVector(dir, cfg.knock * k + 2); player.vel.y += 3 * k; player.airLock = .25; }
      player.onGround = false;
      // your own explosives never hurt you (rocket / C4 jumps are free)
      if (owner !== player && isEnemy(owner, player)) hurt(player, lerp(cfg.dmg * .9, 20, d / R) * mul, owner, { name: cfg.name, from: p });
    } else if (cfg.direct === player && owner !== player) hurt(player, cfg.dmg * mul, owner, { name: cfg.name, from: p });
  }
}
function flashBurst(p, owner = player) {
  S.flashbang(p); worldFlash(p, 0xffffff, 250, .3, 30);
  puff(p, new V3(), .4, 7, .35, 1, 0xffffff, true, TX.dot); burst(p, 40, null, 10, 0xffffff, .4);
  for (const b of enemiesOf(owner)) {
    if (b === player) continue;
    const e = new V3(b.pos.x, b.pos.y + 1.55, b.pos.z), d = e.distanceTo(p); if (d > 30) continue;
    if (!rayMap(p, e.clone().sub(p).normalize(), d)) b.blind = Math.max(b.blind, 4.2 * (1 - d / 36));
  }
  aimBasis();
  const d = _o.distanceTo(p);
  if (d < 30 && player.alive && (owner === player || isEnemy(owner, player))) {
    const to = p.clone().sub(_o).normalize();
    if (!rayMap(_o, to, d - .2)) { const k = (to.dot(_f) > .3 ? 1 : .3) * (1 - d / 32); player.flashT = Math.max(player.flashT, 3.2 * k); if (k > .2) S.ring(k); }
  }
}
function makeSmoke(p) { S.hiss(p); areas.push({ kind: 'smoke', p: p.clone(), r: 4.6, life: 10, max: 10, t: 0 }); for (let i = 0; i < 10; i++) puff(p.clone().add(new V3(rand(-1, 1), rand(.2, 1), rand(-1, 1))), new V3(rand(-3, 3), rand(.5, 2), rand(-3, 3)), 1, 4.5, 3, .9, 0xdfe2e4); }
function igniteAt(p, n, owner = player) {
  let gp = p.clone();
  if (!n || n.y < .5) { const o = p.clone().addScaledVector(n || new V3(), .2); const h = rayMap(o, new V3(0, -1, 0), 30); gp = h ? h.p : new V3(p.x, 0, p.z); }
  S.glass(gp); S.ignite(gp); decal(gp.clone(), new V3(0, 1, 0), 5, scMat);
  areas.push({ kind: 'fire', p: gp, r: 3, life: 6, max: 6, t: 0, tick: 0, snd: 0, owner });
  burst(gp, 30, new V3(0, 1, 0), 6, 0xffa040, .6);
}
const PAD_R = 1.7;
function makePad(p, quiet, n = new V3(0, 1, 0)) {
  n = n.clone().normalize();
  const g = new THREE.Group(); const inner = thrownModel('pad'); g.add(inner); g.position.copy(p).addScaledVector(n, .02); scene.add(g);
  g.quaternion.setFromUnitVectors(_y, n);
  const ring = new THREE.Mesh(new THREE.RingGeometry(PAD_R * .82, PAD_R, 40), new THREE.MeshBasicMaterial({ color: 0x6bff7a, transparent: true, opacity: .7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring);
  inner.scale.setScalar(5.6);
  pads.push({ g, p: g.position.clone(), n, wall: n.y < .6, ring, cd: 0 }); if (!quiet) { S.click(1400, .6, .05, 0, p); S.mineArm(p); }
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
        for (const b of enemiesOf(own)) if (inF(b)) { hurt(b, a.r > 2 ? 6 : 4, own, { name: '화염', p: new V3(b.pos.x, b.pos.y + 1, b.pos.z), quiet: true, from: a.p }); igniteEnt(b, 1.5, own); }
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
      if (!pd.wall) e.vel.y = 19;
      else { const keep = e.vel.clone().addScaledVector(pd.n, -e.vel.dot(pd.n)); e.vel.copy(keep).multiplyScalar(1.1).addScaledVector(pd.n, 22); e.vel.y = Math.max(e.vel.y, 0) + 9; }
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
function makeBot(o) {
  const mesh = o.human ? buildHuman(o.human) : buildBot(o.color, o.accent ?? (o.team === 0 ? 0x2de2c9 : 0xffd166)); scene.add(mesh.g);
  if (o.dummy) mesh.visor.color.setHex(0xffb000);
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
const pickId = a => byId[a[Math.floor(Math.random() * a.length)]];
function setBotKit(b) {
  if (game.mode === 'gungame' && !isFree()) {
    const lw = byId[LADDER[Math.min(b.gg, LADDER.length - 1)]];
    b.kit = [null, null, null, null]; b.kit[SLOTS.indexOf(lw.slot)] = lw; if (!b.kit[2]) b.kit[2] = byId.knife;
  } else b.kit = [pickId(BOT_P), pickId(BOT_S), pickId(BOT_M), pickId(BOT_U)];
  b.ammo = b.kit.map(w => w ? w.mag : 0); b.slot = b.kit.findIndex(w => w); b.utilN = b.kit[3] ? b.kit[3].mag : 0;
  for (const h of b.held) if (h) b.arms.remove(h.root);
  b.held = b.kit.map((w, i) => {
    if (!w) return null;
    const root = shop ? shop.stockClone(w.mBase.root) : w.mBase.root.clone(true);
    root.traverse(x => { x.frustumCulled = true; if (x.isMesh) { x.castShadow = false; x.receiveShadow = false; } });
    root.visible = i === b.slot; b.arms.add(root); return { root, w };
  });
}
function removeAllBots() { for (const b of bots) { scene.remove(b.g); scene.remove(b.mf); scene.remove(b.guardFx); b.tag.remove(); } bots.length = 0; }
function placeEnt(e, p, yaw) { e.pos.copy(p); e.vel.set(0, 0, 0); e.yaw = yaw; }
function reviveBot(b) {
  b.hp = 100; b.alive = true; b.deathT = 0; b.see = false; b.seeT = 0; b.hasSeen = false; b.blind = 0; b.burnT = 0; b.target = null; b.targetT = 0;
  b.g.visible = true; b.g.rotation.set(0, 0, 0); b.hitFlash = 0; b.mats.forEach(m => m.emissive.setHex(0)); b.wanderT = 0; b.tagTxt = '';
  resetBotCombat(b);
  b.frozenT = 0; b.warpT = 0; if (b.ice) b.ice.visible = false;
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
function botArm(part, sh, hand, pole) {
  ik2(sh, hand, .3, .3, pole, _bE);
  placeArm(part.up, sh, _bE); placeArm(part.fo, _bE, hand);
  part.el.position.copy(_bE); part.pad.position.copy(sh); part.hand.position.copy(hand);
}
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
    const sw = Math.sin(b.walk) * .12 * clamp(Math.hypot(b.vel.x, b.vel.z) / 6, 0, 1);
    botArm(b.armR, BSH_R, _bR.set(.3, -.52, -.03 + sw), BPOLE_R); botArm(b.armL, BSH_L, _bL.set(-.3, -.52, -.03 - sw), BPOLE_L);
    b.armR.hand.rotation.set(0, 0, 0); b.armL.hand.rotation.set(0, 0, 0); return;
  }
  for (let i = 0; i < b.held.length; i++) if (b.held[i]) b.held[i].root.visible = i === b.slot;
  const P = holdPose(w);
  let ox = 0, oy = 0, oz = 0, rx = P.rot[0], ry = P.rot[1], rz = P.rot[2];
  // breathing + walk sway
  const hs = Math.hypot(b.vel.x, b.vel.z), wk = clamp(hs / 6, 0, 1.3);
  oy += Math.sin(now * 1.8 + b.seed) * .006 + Math.abs(Math.sin(b.walk)) * .015 * wk; ox += Math.sin(b.walk) * .012 * wk;
  // weapon switch: lower out of view and raise again
  if (b.switchT > 0) { const k = Math.sin(Math.PI * clamp(1 - b.switchT / b.switchDur, 0, 1)); oy -= .28 * k; rx -= .9 * k; rz += .2 * k; }
  // reload: cant the weapon, support hand goes to the magazine
  let rl = 0, rp = 0;
  if (b.reloadT > 0) { rp = 1 - b.reloadT / b.reloadDur; rl = Math.sin(Math.PI * clamp(rp * 1.15, 0, 1)); rz -= .5 * rl; rx += .28 * rl; oy -= .05 * rl; ox -= .03 * rl; }
  // recoil
  b.kick = damp(b.kick, 0, 16, dt); oz += .07 * b.kick; rx += .14 * b.kick;
  // sprint / searching: muzzle down at low ready
  b.lowK = damp(b.lowK, b.sprinting ? 1 : 0, 6, dt); rx -= .55 * b.lowK; ry += .35 * b.lowK; oy -= .06 * b.lowK; ox -= .05 * b.lowK;
  // melee swing (windup → strike → recover)
  if (b.swing >= 0) { const k = kf(b.swing, [[0, 0, 0, 0, 0], [.28, .9, .5, .1, .12], [.5, -1.2, -.6, -.06, -.25], [.7, -1.25, -.62, -.06, -.25], [1, 0, 0, 0, 0]]); rx += k[0]; ry += k[1]; oy += k[2]; oz += k[3]; }
  // throw
  if (b.act && b.act.kind !== 'medkit' && b.act.kind !== 'horn') { const t = clamp(b.act.t, 0, 1), k = kf(t, [[0, 0, 0], [.4, .32, .25], [.62, -.25, -.12], [1, 0, 0]]); oz += k[0]; oy += k[1]; rx -= k[0] * 1.5; }
  b.throwK = damp(b.throwK, 0, 7, dt); oz -= .2 * Math.sin(b.throwK * Math.PI); oy += .12 * b.throwK;
  // katana guard: blade held up across the body
  if (b.reflectT > 0) { rx += .95; rz += 1.2; ox -= .14; oy += .14; oz -= .05; }
  // place weapon so its grip sits in the right hand
  _beu.set(rx, ry, rz); _bq.setFromEuler(_beu);
  _bR.set(P.rh.x + ox, P.rh.y + oy, P.rh.z + oz);
  h.root.quaternion.copy(_bq); h.root.position.copy(w.hi.rh).applyQuaternion(_bq).negate().add(_bR);
  if (P.two && !(w.type === 'gunblade' && b.swing >= 0)) {
    _bL.copy(w.hi.lh).applyQuaternion(_bq).add(h.root.position);
    if (rl > 0 && w.m.magBottom) { const mag = w.m.magBottom.clone().applyQuaternion(_bq).add(h.root.position); mag.y -= .22 * Math.sin(Math.PI * clamp((rp - .2) / .5, 0, 1)); _bL.lerp(mag, clamp(rl * 1.6, 0, 1)); }
  } else {
    const sw = Math.sin(b.walk) * .1 * wk;
    _bL.set(-.29, -.5, -.02 - sw);
    if (b.act && b.act.kind === 'medkit') _bL.set(-.06, -.12, -.3);
  }
  botArm(b.armR, BSH_R, _bR, BPOLE_R); botArm(b.armL, BSH_L, _bL, BPOLE_L);
  b.armR.hand.quaternion.copy(_bq); b.armL.hand.quaternion.copy(_bq);
}
function animateBotBody(b, dt) {
  b.g.position.copy(b.pos); b.g.rotation.y = b.yaw;
  const hs = Math.hypot(b.vel.x, b.vel.z); b.walk += hs * dt * 2.2;
  const k = clamp(hs / 6, 0, 1.3), sw = Math.sin(b.walk) * k * .7;
  b.legs[0].rotation.x = sw; b.legs[1].rotation.x = -sw;
  b.knees[0].rotation.x = Math.max(0, -Math.sin(b.walk)) * 1.1 * k + (b.onGround ? 0 : .6); b.knees[1].rotation.x = Math.max(0, Math.sin(b.walk)) * 1.1 * k + (b.onGround ? 0 : .6);
  // lean into strafes and lean forward when sprinting
  const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), lat = b.vel.x * cy - b.vel.z * sy, fwd = -(b.vel.x * sy + b.vel.z * cy);
  b.lean = damp(b.lean, clamp(-lat * .025, -.15, .15), 8, dt);
  b.torso.position.y = 1.0 + Math.abs(Math.cos(b.walk)) * .03 * k; b.torso.rotation.x = -.05 * k - (b.sprinting ? .14 : 0) - clamp(fwd * .008, -.05, .05);
  b.torso.rotation.z = b.lean; b.torso.rotation.y = Math.sin(b.walk) * .06 * k;
  b.hitFlash -= dt; const e = b.hitFlash > 0 ? .9 : b.prot > 0 ? .25 + Math.sin(now * 20) * .15 : 0; b.mats.forEach(m => m.emissive.setScalar(e));
  b.fireFlash -= dt; b.mf.visible = b.fireFlash > 0 && b.alive;
  b.guardFx.visible = b.reflectT > 0 && b.alive;
  if (b.guardFx.visible) { b.guardFx.position.set(b.pos.x - Math.sin(b.yaw) * .55, b.pos.y + 1.25, b.pos.z - Math.cos(b.yaw) * .55); b.guardFx.material.opacity = .35 + Math.sin(now * 18) * .15; }
  if (b.burnT > 0 && Math.random() < dt * 14) puff(new V3(b.pos.x + rand(-.3, .3), b.pos.y + rand(.3, 1.6), b.pos.z + rand(-.3, .3)), new V3(0, 1.5, 0), .3, .9, .45, .9, 0xffffff, true, TX.flame);
  if (b.alive) poseBotArms(b, dt);
}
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
    b.deathT += dt; const k = Math.min(1, b.deathT / .5); b.g.rotation.x = -k * 1.45; b.g.position.y = b.pos.y + Math.sin(k * Math.PI) * .2 - k * .1;
    b.respawnT -= dt; if (b.respawnT <= 0) { reviveBot(b); b.pos.copy(b.home); b.yaw = b.homeYaw; }
    return;
  }
  if (b.move) { const px = b.pos.x; b.pos.x = b.home.x + Math.sin(now * b.move.speed) * b.move.amp; b.vel.x = (b.pos.x - px) / Math.max(dt, 1e-4); }
  // knockback from bats/explosions still pushes dummies around briefly
  if (b.vel.y !== 0 || b.pos.y > 0 || Math.abs(b.vel.z) > .1 || (!b.move && Math.abs(b.vel.x) > .1)) { const sx = b.vel.x; if (b.move) b.vel.x = 0; b.vel.y -= 21 * dt; moveEntity(b, dt); if (b.move) b.vel.x = sx; if (b.onGround) { b.vel.z *= .8; if (!b.move) b.vel.x *= .8; } }
  b.regenT -= dt; if (b.regenT <= 0 && b.hp < 100) b.hp = 100;
  if (b.pos.distanceTo(b.home) > 14) { b.pos.copy(b.home); b.vel.set(0, 0, 0); }
  b.yaw = b.homeYaw; updateBurn(b, dt);
  animateBotBody(b, dt);
}
function spawnYaw(p) { return Math.atan2(p.x, p.z); }
const SP = { A: [], B: [], F: [] };
function computeSpawns() {
  SP.A = []; SP.B = []; SP.F = [];
  if (mapInfo.kind !== 'arena') return;
  const k = mapInfo.scale || 1, E = 31 * k - 3.5;
  for (const z of [E, E - 2.5, E - 5]) for (const x of [0, -3, 3, -6, 6, -9, 9, -12, 12, -15, 15, -18, 18]) { if (free(x, z)) SP.A.push(new V3(x, 0, z)); if (free(-x, -z)) SP.B.push(new V3(-x, 0, -z)); }
  const F = Math.floor((31 * k - 4) / 3) * 3;
  for (let x = -F; x <= F; x += 3) for (let z = -F; z <= F; z += 3) if (free(x, z) && free(x + .8, z) && free(x - .8, z) && free(x, z + .8) && free(x, z - .8)) SP.F.push(new V3(x, 0, z));
}
const ffaLike = () => game.mode === 'ffa' || game.mode === 'gungame' || game.mode === 'online';
function pickSpawn(e) {
  const list = ffaLike() ? SP.F : e.team === 0 ? SP.A : SP.B;
  let best = null, bs = -1e9;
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
function pickTarget(b) {
  let best = null, bs = 1e9;
  for (const e of allEnts()) {
    if (e === b || !e.alive || !isEnemy(e, b) || e.dummy || (e === player && ADM.on && ADM.invis)) continue;
    const d = b.pos.distanceTo(e.pos), vis = canSee(b, e);
    const hpK = (e.hp || 100) / (e.maxHp || 100);
    const sc = d * (vis ? 1 : 2.5) + (e === b.target ? -4 : 0) - (1 - hpK) * 8 - (b.hurtBy === e && now - b.hurtT < 3 ? 6 : 0);
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
function igniteEnt(b, t, src) { if (!b.alive || !src || (b === player && (src === player || !isEnemy(src, player))) || (b.prot > 0)) return; b.burnT = Math.max(b.burnT, t); b.burnSrc = src; }
function damageBot(b, dmg, head, w, p, melee, quiet) {
  if (!b.alive || !isEnemy(player, b) || b.prot > 0) return;
  b.hurtBy = player; b.hurtT = now;
  if (ADM.on && ADM.dmg != null) dmg = ADM.dmg;
  dmg = Math.max(1, Math.round(dmg));
  if (b.net) { netSend({ t: 'hit', to: b.net, dmg, h: !!head, w: w ? w.name : '' }); b.hitFlash = .1; dmgNumber(p || b.pos, dmg, head); hitmarker(head, false); S.hit(head); return; }
  b.hp -= dmg; b.hitFlash = .1;
  if (!b.dummy) { b.hasSeen = true; b.lastSeen.copy(player.pos); b.lastSeenT = now; b.seeT = Math.max(b.seeT, DIFF[game.diff].react * .6); if (!b.target || !b.target.alive) b.target = player; }
  else { b.regenT = 2.5; pdmg.push({ t: now, d: dmg }); }
  dmgNumber(p, dmg, head);
  const killed = b.hp <= 0;
  if (!quiet || killed) { hitmarker(head, killed); S.hit(head); }
  if (killed) killBot(b, w.name, head, player);
}
function damageByBot(t, dmg, att, name = '') {
  if (!t.alive || t.prot > 0 || game.state !== 'fight' || t.isPlayer) return;
  if (att && att !== t && !isEnemy(att, t)) return;
  t.hp -= dmg; t.hitFlash = .1;
  if (att && att !== t) { t.hurtBy = att; t.hurtT = now; }
  if (att && att !== t && att.alive) { t.target = att; t.lastSeen.copy(att.pos); t.lastSeenT = now; t.hasSeen = true; }
  if (t.hp <= 0) killBot(t, name, false, att);
}
function killBot(b, wname, head, killer) {
  b.alive = false; b.hp = 0; b.deathT = 0; b.tag.style.display = 'none'; b.burnT = 0;
  if (killer === player) { S.kill(); killFlash(b, head); } S.shatter(b.pos);
  const c = new V3(b.pos.x, b.pos.y + 1, b.pos.z);
  if (b.zombie) { burst(c, 40, null, 7, 0x9adf3a, .7); burst(c, 24, null, 5, 0x5a1010, .6); } else { burst(c, 50, null, 8, 0x5cfff0, .8); burst(c, 30, null, 6, 0xff7a3a, .6); }
  for (let i = 0; i < 5; i++) puff(c.clone().add(new V3(rand(-.4, .4), rand(-.4, .4), rand(-.4, .4))), new V3(rand(-1, 1), rand(.5, 2), rand(-1, 1)), .4, 1.6, 1.2, .4, 0x777777);
  if (b.dummy) { b.respawnT = 1.6; return; }
  onKill(killer, b, wname, head);
}
// a quick, clean kill confirm: a light streak across the screen, a soft edge glow, an X on the crosshair and a beam of
// light where they fell (gold on a headshot); short and low-contrast so it never strains the eyes
function killFlash(b, head) {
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
  if (shop && killer === player && victim !== player) shop.onPlayerKill(victim, cur(), head, game.mode !== 'none' && game.mode !== 'story' && !victim.dummy && game.state === 'fight');
  if (game.mode === 'story' && victim.zombie) { if (victim.stageId === story.stage && story.phase === 'fight') story.kills++; if (killer === player && shop) shop.addCoins(3); }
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
  if (b.frozenT > 0 && b.alive) {
    b.frozenT -= dt; b.vel.x = b.vel.z = 0; b.vel.y -= 21 * dt; moveEntity(b, dt); b.g.position.copy(b.pos); b.mf.visible = false;
    b.hitFlash -= dt; b.mats.forEach(m => m.emissive.setScalar(b.hitFlash > 0 ? .9 : 0));
    if (b.frozenT <= 0) { b.ice.visible = false; S.glass(b.pos); burst(new V3(b.pos.x, b.pos.y + 1, b.pos.z), 20, null, 5, 0xdff8ff, .5); }
    return;
  }
  if (b.ice && b.ice.visible) b.ice.visible = false;
  if (b.warpT > 0) b.warpT -= dt;
  if (b.zombie) { updateZombie(b, dt); return; }
  if (b.student) { updateStudent(b, dt); return; }
  if (b.dummy) { updateDummy(b, dt); return; }
  if (b.net) { updateNetBot(b, dt); return; }
  const D = DIFF[game.diff];
  if (!b.alive) {
    b.deathT += dt; const k = Math.min(1, b.deathT / .5);
    b.g.rotation.x = -k * 1.45; b.g.position.y = b.pos.y + Math.sin(k * Math.PI) * .2 - k * .1;
    if (b.deathT > 3) b.g.visible = false;
    b.guardFx.visible = false; b.mf.visible = false;
    if (b.respawnT > 0 && game.state === 'fight') { b.respawnT -= dt; if (b.respawnT <= 0) { reviveBot(b); const p = pickSpawn(b); placeEnt(b, p, ffaLike() ? spawnYaw(p) : b.team === 0 ? 0 : Math.PI); b.prot = 1.5; } }
    return;
  }
  const fight = game.state === 'fight';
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
    b.see = fight && b.blind <= 0 && !rayMap(_be, toP, dist) && !smokeBlocks(_be, _pe);
  } else b.see = false;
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
      const goal = b.see ? tgt.pos : (now - b.lastSeenT < 4 && b.hasSeen) ? b.lastSeen : tgt.pos;
      const f = new V3(goal.x - b.pos.x, 0, goal.z - b.pos.z); const fd = f.length(); if (fd > 1e-3) f.multiplyScalar(1 / fd);
      const rgt = new V3(-f.z, 0, f.x);
      b.retreatCd = (b.retreatCd || 0) - dt; b.perchCd = (b.perchCd ?? rand(2, 8)) - dt;
      // hurt and being shot at: fall back somewhere out of sight (bots reload/heal there)
      if (b.see && !melee && b.hp < 38 && b.retreatCd <= 0 && NAV.on && game.diff !== 'easy') { b.retreatCd = 7; const c = coverSpot(b, tgt.pos); if (c) { b.coverP = c; b.coverT = 2.6; b.perch = null; } }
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
          if (fd > mx) mv.add(navDir(b.pos, goal, _bd2) || f); else if (fd < mn) mv.addScaledVector(f, -1); else mv.addScaledVector(f, b.fwdBias);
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
      if (b.wanderT <= 0 || Math.hypot(b.wander.x - b.pos.x, b.wander.z - b.pos.z) < 1.5) { b.wanderT = rand(2, 4); { const bd = mapInfo.bounds; b.wander.set(clamp(b.pos.x + rand(-12, 12), bd[0] + 3, bd[1] - 3), 0, clamp(b.pos.z + rand(-12, 12), bd[2] + 3, bd[3] - 3)); } }
      mv.copy(navDir(b.pos, b.wander, _bd2) || _bd2.set(b.wander.x - b.pos.x, 0, b.wander.z - b.pos.z).normalize()).multiplyScalar(.6);
    }
  }
  // get out from under grenades and rockets about to land
  if (fight && game.diff !== 'easy') for (const q of projs) { if (q.owner === b || (q.owner && !isEnemy(q.owner, b) && q.owner !== player) || !(q.type === 'grenade' || q.type === 'molotov' || q.type === 'rocket')) continue; const dx = b.pos.x - q.p.x, dz = b.pos.z - q.p.z, dd = Math.hypot(dx, dz); if (dd < 5.5 && dd > 1e-3) { mv.add(new V3(dx / dd, 0, dz / dd).multiplyScalar(2.2)); b.sprinting = true; } }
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
    if (game.diff !== 'easy' && b.see && b.onGround && b.jumpCd <= 0 && Math.random() < dt * (game.diff === 'hard' ? .35 : .12)) { b.vel.y = 7.4; b.jumpCd = 1.4; }
    mv.multiplyScalar(ml);
  } else b.sprinting = false;
  b.jumpCd -= dt;
  // ---- locomotion: real acceleration, weapon weight, sprint, saw rush ----
  let spd = 6.0 * (w.speed || 1) * (b.sprinting ? 1.32 : 1) * (b.buffT > 0 ? 1.3 : 1);
  if (b.sawOn) spd *= w.useSpeed || 1;
  if (b.warpT > 0) spd *= .5;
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
  const look = b.see ? tgt.pos : b.hasSeen && b.blind <= 0 ? b.lastSeen : null;
  const fx = look ? look.x - b.pos.x : b.vel.x, fz = look ? look.z - b.pos.z : b.vel.z;
  if (Math.abs(fx) + Math.abs(fz) > .01) { const ty = Math.atan2(-fx, -fz); let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-9 * dt)); }
  if (b.c4) botC4(b);
  if (fight) botAttack(b, tgt, dist, D, dt);
  const pitch = b.see ? Math.asin(clamp(toP.y, -1, 1)) : 0; b.aimPitch = damp(b.aimPitch, pitch, 10, dt); b.head.rotation.x = b.aimPitch * .6;
  b.visor.color.setHex(b.blind > 0 ? 0xffffff : 0x7ff9ff);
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
  if (!player.alive || game.state !== 'fight' || dmg <= 0 || player.prot > 0) return;
  { const cw = cur(); if (cw && (cw.type === 'melee' || cw.type === 'saw')) dmg *= .78; } // closing in with a blade: harder to put down
  dmg *= SHOP_DEF();
  if (attacker && !self) { const o = player.hitOrder || (player.hitOrder = []); if (!o.includes(attacker)) o.push(attacker); }
  player.hp -= dmg; S.hurt(); vigT = .35; shake = Math.max(shake, .06);
  if (game.mode === 'story') { story.lastHit = now; if (attacker && attacker.zombie) story.inf = Math.min(100, story.inf + attacker.zk.inf); }
  if (from && !self) showIndicator(from);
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
  const dashCd = w.type === 'gunblade' ? (w.mode === 'sword' ? Math.ceil(Math.max(0, w._dcd) * 10) : -1) : (w.dash || w.reflect) ? Math.ceil(Math.max(0, w._dcd) * 10) : -1;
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
  else if (w.dash) { cls = dashCd > 0 ? 'lock' : 'gun'; txt = dashCd > 0 ? `대쉬 ${(dashCd / 10).toFixed(1)}초` : '우클릭 대쉬 준비'; }
  else if (w.reflect) { cls = player.reflectT > 0 ? 'sword' : dashCd > 0 ? 'lock' : 'gun'; txt = player.reflectT > 0 ? '반사 중!' : dashCd > 0 ? `반사 ${(dashCd / 10).toFixed(1)}초` : '우클릭·Q 총알 반사'; }
  else if (w.backstab) { cls = 'gun'; txt = '백스탭 한방 · 이속 +10%'; }
  else if (w.dj) { cls = 'gun'; txt = '더블 점프 가능'; }
  else if (w.util === 'c4' && wc.c4) { cls = 'sword'; txt = '좌클릭으로 폭파'; }
  else if (w.type === 'saw') { cls = 'sword'; txt = '좌클릭 유지 · 사용 중 이동 속도 증가'; }
  else if (w.type === 'flame') { cls = 'sword'; txt = '좌클릭 유지 · 발사 중 감속'; }
  else if (w.spin) { cls = 'sword'; txt = '좌클릭 유지 · 회전 후 발사'; }
  wm.hidden = !txt; wm.className = cls; wm.textContent = txt;
}
function updateSlots() { $('slots').innerHTML = kit.map((w, i) => `<div class="${i === wc.slot ? 'on' : ''}"><b>${i + 1}</b>${esc(w.name)}${w.type === 'util' ? ` <small>×${w.ammo}</small>` : ''}</div>`).join(''); }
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
  const adsDot = gunLike && wc.ads > .5 && w.type !== 'bolt' && w.id !== 'xb';
  xs[4].style.opacity = !player.alive ? 0 : ((w.type === 'bow' || w.type === 'rocket' || !gunLike || adsDot) ? 1 : xo) * (1 - wc.sprintK * .7);
  hud.xh.classList.toggle('ads', adsDot);
  hud.xh.classList.toggle('on', aimOnEnemy);
  hud.scope.style.opacity = w.type === 'bolt' && wc.ads > .85 ? clamp((wc.ads - .85) / .1, 0, 1) : 0;
  hud.scope.style.transform = `translate(${(wc.cr * 500).toFixed(1)}px, ${(wc.ck * 700).toFixed(1)}px)`;
  $('xscope').style.opacity = w.id === 'xb' && wc.ads > .8 && player.alive ? clamp((wc.ads - .8) / .12, 0, 1) : 0;
  hud.charge.style.opacity = w.type === 'bow' && wc.draw > .02 ? 1 : 0; hud.charge.firstChild.style.width = (wc.draw * 100) + '%'; hud.charge.classList.toggle('full', wc.draw >= 1);
  $('rl').style.opacity = wc.state === 'reload' ? 1 : 0;
  hmT -= dt; hud.hm.style.opacity = hmT > 0 ? clamp(hmT * 6, 0, 1) : 0;
  vigT -= dt; hud.vig.style.opacity = clamp(vigT * 2.5, 0, .9);
  healT -= dt; $('healv').style.opacity = clamp(healT * 2, 0, .8);
  $('lowhp').style.opacity = player.alive && player.hp < 35 && game.state === 'fight' ? .6 + Math.sin(now * 5) * .2 : 0;
  $('flashOv').style.opacity = clamp(player.flashT, 0, 1);
  const bf = $('buff');
  if (player.buffT > 0) { bf.hidden = false; bf.textContent = `전쟁의 뿔 · ${player.buffT.toFixed(1)}초`; }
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
    if (!b.alive || !b.g.visible) { b.tag.style.display = 'none'; continue; }
    const head = new V3(b.pos.x, b.pos.y + 2.15, b.pos.z), pr = project(head), dd = b.pos.distanceTo(player.pos);
    const ally = !isEnemy(player, b);
    let vis = false;
    if (pr.ok) {
      if (ally) vis = dd < 80;
      else { const d = head.clone().sub(_eye), L = d.length(); d.normalize(); b.visTo = !rayMap(_eye, d, L - .3) && !smokeBlocks(_eye, head); vis = b.visTo && (dd < 45 || b.dummy) || dd < 6 || !!b._xr; }
    }
    b.tag.style.display = vis ? 'block' : 'none';
    if (vis) {
      b.tag.style.left = pr.x + 'px'; b.tag.style.top = pr.y + 'px'; b.tag.querySelector('b').style.width = Math.max(0, b.hp / (b.maxHp || 100) * 100) + '%';
      const t = (b.dummy ? `훈련용 더미${b.move ? ' · 이동' : ''}` : b.zombie || b.student ? b.name : `${b.name}${ffaLike() ? '' : ally ? ' · 아군' : ''}${b.blind > 0 ? ' · 실명' : ''}`) + (b.burnT > 0 ? ' · 화상' : '') + (b.frozenT > 0 ? ' · 빙결' : '');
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
    $('rnd').textContent = '해오름고 탈출'; $('clock').textContent = STAGES[story.stage].name; $('pips').innerHTML = ''; return;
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
    $('rnd').textContent = gg ? `건게임 · ${byId[LADDER[Math.min(player.gg, LADDER.length - 1)]].name}` : m === 'online' ? `온라인 · 방 ${net.room} · ${bots.length + 1}명` : `개인전 · 목표 ${game.target}킬`;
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
  Object.assign(player, { hp: admMaxHp(), alive: true, slideT: 0, airLock: 0, dashT: 0, buffT: 0, flashT: 0, airJumped: false, prot: 0, respawnT: 0, sprinting: false, pitch: 0, deathT: 0 });
  player.vel.set(0, 0, 0);
  Object.assign(wc, { state: 'idle', cd: 0, burstLeft: 0, draw: 0, drawing: false, nockP: 1, boltP: 1, pumpP: 1, swing: -1, trans: 0, transTo: 0, pendingMode: null, autoReload: false, bloom: 0, c4: null, sprintK: 0, spinK: 0 });
  stopSaw(); stopFlame();
}
function setHudMode() {
  const free = isFree();
  $('top').hidden = free; $('area').hidden = !free; $('dps').hidden = !free;
  $('area').innerHTML = '<b>본부</b> · <kbd>Tab</kbd> 메뉴 · 발판을 밟거나 상점 주인에게 말 걸기 · 뒤쪽 사격장에서 연습';
}
function loadMap(i, scale = 1) { mapInfo = maps.build(i, scale); rebuildEnv(); computeSpawns(); buildNav(); }
// ---- bot navigation: a 1 m height map of the arena (stairs and decks included) + cached flow fields per goal cell ----
const NAV = { on: false, fields: new Map() };
function buildNav() {
  NAV.on = false; NAV.fields.clear();
  if (!mapInfo || mapInfo.kind !== 'arena') return;
  const bd = mapInfo.bounds, X0 = Math.floor(bd[0]) - 1, Z0 = Math.floor(bd[2]) - 1, NX = Math.ceil(bd[1]) - X0 + 1, NZ = Math.ceil(bd[3]) - Z0 + 1, n = NX * NZ;
  const cellS = new Array(n), r = .3;
  for (const sb of maps.solids) {
    if (sb.min.y > 5) continue;
    for (let z = Math.max(0, Math.floor(sb.min.z - r - Z0)); z <= Math.min(NZ - 1, Math.floor(sb.max.z + r - Z0)); z++)
      for (let x = Math.max(0, Math.floor(sb.min.x - r - X0)); x <= Math.min(NX - 1, Math.floor(sb.max.x + r - X0)); x++) {
        const cx = X0 + x + .5, cz = Z0 + z + .5; if (cx < sb.min.x - r || cx > sb.max.x + r || cz < sb.min.z - r || cz > sb.max.z + r) continue;
        const k = x + z * NX; (cellS[k] || (cellS[k] = [])).push(sb);
      }
  }
  const H = new Float32Array(n), ok = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    let h = 0; const L = cellS[k];
    if (L) for (let it = 0; it < 6; it++) { let ch = false; for (const sb of L) if (sb.min.y <= h + .6 && sb.max.y > h + .001) { h = sb.max.y; ch = true; } if (!ch) break; }
    H[k] = h; ok[k] = h < 4.3 ? 1 : 0;
    if (ok[k] && L) for (const sb of L) if (sb.min.y > h + .6 && sb.min.y < h + 1.8) { ok[k] = 0; break; } // no headroom
  }
  Object.assign(NAV, { on: true, X0, Z0, NX, NZ, H, ok });
}
const navCell = (x, z) => { const cx = Math.floor(x) - NAV.X0, cz = Math.floor(z) - NAV.Z0; return cx < 0 || cz < 0 || cx >= NAV.NX || cz >= NAV.NZ ? -1 : cx + cz * NAV.NX; };
const NB8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function navStep(from, to) { const dh = NAV.H[to] - NAV.H[from]; return dh <= .6 ? 1 : dh <= 1.15 ? 3 : 0; } // 3 = needs a hop
function navField(gk) {
  let f = NAV.fields.get(gk); if (f) { NAV.fields.delete(gk); NAV.fields.set(gk, f); return f; }
  const { NX, n = NAV.NX * NAV.NZ } = NAV; f = new Uint16Array(n).fill(65535);
  // Dijkstra-lite: small integer costs with a bucket queue
  const buckets = [[gk]]; f[gk] = 0;
  for (let d = 0; d < buckets.length; d++) {
    const B = buckets[d]; if (!B) continue;
    for (const u of B) {
      if (f[u] !== d) continue; const ux = u % NX;
      for (const [dx, dz] of NB8) {
        const xx = ux + dx; if (xx < 0 || xx >= NX) continue; const v = u + dx + dz * NX; if (v < 0 || v >= n || !NAV.ok[v]) continue;
        if (dx && dz && (!NAV.ok[u + dx] || !NAV.ok[u + dz * NX] || Math.abs(NAV.H[u + dx] - NAV.H[u]) > .6 || Math.abs(NAV.H[u + dz * NX] - NAV.H[u]) > .6)) continue;
        const st = navStep(v, u); if (!st) continue;   // moving v → u
        const nd = d + st * (dx && dz ? 3 : 2); if (nd >= f[v]) continue; f[v] = nd; (buckets[nd] || (buckets[nd] = [])).push(v);
      }
    }
  }
  NAV.fields.set(gk, f); if (NAV.fields.size > 96) NAV.fields.delete(NAV.fields.keys().next().value);
  return f;
}
const _nv = new V3(), _nv2 = new V3(), _bd2 = new V3();
// direction (xz, unit) from p toward goal along the walkable field; null when there is no route
function navDir(p, goal, out) {
  if (!NAV.on) return null;
  let gk = navCell(goal.x, goal.z), k = navCell(p.x, p.z); if (gk < 0 || k < 0) return null;
  if (!NAV.ok[gk]) { for (const [dx, dz] of NB8) { const j = gk + dx + dz * NAV.NX; if (j >= 0 && j < NAV.ok.length && NAV.ok[j]) { gk = j; break; } } if (!NAV.ok[gk]) return null; }
  const f = navField(gk); if (f[k] === 65535) { // standing in a blocked cell (pressed to a wall): step to the best neighbour
    let bj = -1, bv = 65535; for (const [dx, dz] of NB8) { const j = k + dx + dz * NAV.NX; if (j >= 0 && j < f.length && f[j] < bv) { bv = f[j]; bj = j; } } if (bj < 0) return null; k = bj;
    return out.set(NAV.X0 + (bj % NAV.NX) + .5 - p.x, 0, NAV.Z0 + Math.floor(bj / NAV.NX) + .5 - p.z).normalize();
  }
  // walk up to 4 cells down the field, aim at the farthest one in clear sight at knee height
  let cur = k, aim = -1; _nv.set(p.x, p.y + .4, p.z);
  for (let s = 0; s < 4; s++) {
    let bj = -1, bv = f[cur]; const ux = cur % NAV.NX;
    for (const [dx, dz] of NB8) { const xx = ux + dx; if (xx < 0 || xx >= NAV.NX) continue; const j = cur + dx + dz * NAV.NX; if (j < 0 || j >= f.length || f[j] >= bv || !navStep(cur, j)) continue; if (dx && dz && (!NAV.ok[cur + dx] || !NAV.ok[cur + dz * NAV.NX])) continue; bv = f[j]; bj = j; }
    if (bj < 0) break; cur = bj;
    const tx = NAV.X0 + (cur % NAV.NX) + .5, tz = NAV.Z0 + Math.floor(cur / NAV.NX) + .5;
    _nv2.set(tx - p.x, 0, tz - p.z); const L = _nv2.length();
    if (s === 0 || (!rayMap(_nv, _nv2.clone().multiplyScalar(1 / L), L) && Math.abs(NAV.H[cur] - p.y) < .7)) aim = cur; else break;
  }
  if (aim < 0) return null;
  out.set(NAV.X0 + (aim % NAV.NX) + .5 - p.x, 0, NAV.Z0 + Math.floor(aim / NAV.NX) + .5 - p.z); const L = out.length(); if (L < 1e-3) return null;
  return out.multiplyScalar(1 / L);
}
const LONG_W = new Set(['ar', 'br', 'sn', 'mg', 'bw', 'xb', 'rp', 'gb']);
// a spot near the bot that the enemy cannot see (for falling back when hurt)
function coverSpot(b, from) {
  _be.set(from.x, from.y + 1.5, from.z); let best = null, bd = 1e9;
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + Math.random() * .3, r = 3 + (i % 3) * 2.2, x = b.pos.x + Math.sin(a) * r, z = b.pos.z + Math.cos(a) * r;
    const k = NAV.on ? navCell(x, z) : -1; if (NAV.on && (k < 0 || !NAV.ok[k])) continue;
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
  loadMap(LOBBY_MAP);
  for (const d of mapInfo.dummies) makeBot({ dummy: true, team: 1, name: '더미', color: 0xd8c9a0, accent: 0xf2c14e, pos: d.p, yaw: d.yaw, move: d.move });
  for (const p of mapInfo.pads) makePad(p, true);
  for (const z of mapInfo.zones) z.in = false;
  applyLoadout(); refill(WD); resetPlayerState();
  { const sp = kind === 'practice' && mapInfo.spawnRange || mapInfo.spawn; placeEnt(player, sp.p, sp.yaw); player.yaw = sp.yaw; }
  equip(0, true); updateHP();
  $('hud').hidden = false; $('pause').hidden = true; $('end').hidden = true; $('between').hidden = true; $('board').hidden = true;
  setHudMode(); updateAmmoUI(true);
  message(kind === 'lobby' ? '로비' : '연습장', kind === 'lobby' ? '발판을 밟거나 Tab으로 메뉴 열기' : '거리별 표적 · 이동 표적 · 백스탭 더미 · 점프 코스', 2);
}
function startMatch() {
  audioInit();
  game.menuOpen = false; $('menu').hidden = true;
  if (story.on) leaveStory();
  const mode = game.modeSel; game.mode = mode;
  game.map = game.mapSel < 0 ? Math.floor(Math.random() * maps.count) : game.mapSel;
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
function toLobby() { game.paused = false; closeMenuQuiet(); enterFree('lobby'); lock(); }
const PLAY_STATES = new Set(['count', 'fight', 'roundEnd']);
function pause() { if (!PLAY_STATES.has(game.state) || game.paused) return; game.paused = true; stopSaw(); stopFlame(); $('pause').hidden = false; input.L = input.R = false; input.keys = {}; }
function resume() { game.paused = false; $('pause').hidden = true; audioInit(); }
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
  let fx = 0, fz = 0;
  if (canMove) { if (k.KeyW) fz -= 1; if (k.KeyS) fz += 1; if (k.KeyA) fx -= 1; if (k.KeyD) fx += 1; }
  const len = Math.hypot(fx, fz); if (len > 0) { fx /= len; fz /= len; }
  // with the aimbot locked on, WASD follows the heading your mouse steers, not the view glued to the target
  const myaw = ADM.on && ADM.aim && ADM.lockT ? player.moveYaw : player.yaw;
  const cy = Math.cos(myaw), sy = Math.sin(myaw);
  const wx = fx * cy + fz * sy, wz = -fx * sy + fz * cy;
  player.reflectT = Math.max(0, player.reflectT - dt); if (player.alive) updateBurn(player, dt);
  player.airLock -= dt; player.slideCd -= dt; player.jumpBuf -= dt; player.buffT = Math.max(0, player.buffT - dt); player.flashT = Math.max(0, player.flashT - dt); player.prot = Math.max(0, player.prot - dt);
  // sprint (Shift): faster, weapon raised, no attacks
  const wasSprint = player.sprinting;
  player.sprinting = canMove && !!(k.ShiftLeft || k.ShiftRight) && len > 0 && fz <= 0 && wc.state !== 'reload' && wc.swing < 0 && !wc.drawing && !wc.flameOn && !wc.sawOn && wc.spinK <= 0 && player.slideT <= 0 && player.dashT <= 0 && !(input.R && !w.noAds);
  if (player.sprinting && !wasSprint) { S.sprint(); wc.burstLeft = 0; }
  wc.sprintK = damp(wc.sprintK, player.sprinting ? 1 : 0, player.sprinting ? 9 : 12, dt); if (wc.sprintK < .002) wc.sprintK = 0;
  let speed = 8.2 * w.speed * SB('speed') * (ADM.on ? ADM.speed : 1) * (player.buffT > 0 ? 1.35 : 1) * (player.sprinting ? 1.38 : 1);
  if (wc.ads > .5) speed *= w.type === 'bolt' ? .55 : .72;
  if (w.type === 'bow' && wc.drawing) speed *= .75;
  // heavy weapons drag you down, more so while firing; a running chainsaw pulls you forward
  if (wc.sawOn) speed *= w.useSpeed || 1;
  if (wc.flameOn) speed *= w.fireSlow || .9;
  if (wc.spinK > 0) speed *= lerp(1, w.fireSlow || .8, wc.spinK);
  if (player.reflectT > 0) speed *= .85;
  const grounded = player.onGround && player.airLock <= 0;
  if (player.onGround) player.airJumped = false;
  player.coyote = grounded ? .1 : player.coyote - dt;
  const hs = Math.hypot(player.vel.x, player.vel.z);
  if (input.slidePress && canMove && grounded && hs > 4 && player.slideCd <= 0) {
    player.slideT = .75; player.slideCd = .9; player.sprinting = false;
    const nx = len > 0 ? wx : player.vel.x / hs, nz = len > 0 ? wz : player.vel.z / hs, sp = Math.max(hs + 4, 13);
    player.vel.x = nx * sp; player.vel.z = nz * sp; S.slide(300, 160, .6, .35);
  }
  input.slidePress = false;
  if (player.dashT > 0) {
    player.dashT -= dt;
    player.vel.x = player.dashDir.x * player.dashV; player.vel.z = player.dashDir.z * player.dashV; player.vel.y = Math.max(player.vel.y, 0);
    if (Math.random() < .5) puff(player.pos.clone().add(new V3(0, .9, 0)), new V3(), .3, 1, .35, .35, 0xffffff);
    const dw = player.dashW;
    if (dw && dw.dashDmg) for (const b of targetsOfPlayer()) if (!player.dashHit.has(b) && b.pos.distanceTo(player.pos) < 1.7) { player.dashHit.add(b); damageBot(b, dw.dashDmg, false, dw, new V3(b.pos.x, b.pos.y + 1.2, b.pos.z), true); S.stab(); }
    if (player.dashT <= 0) { player.vel.x *= .45; player.vel.z *= .45; }
  } else if (grounded) {
    if (player.slideT > 0) {
      player.slideT -= dt; const f = Math.exp(-1.6 * dt); player.vel.x *= f; player.vel.z *= f;
      if (Math.hypot(player.vel.x, player.vel.z) < 5) player.slideT = 0;
    } else { player.vel.x = wx * speed; player.vel.z = wz * speed; } // no ground inertia: instant start / stop
    if (player.lunge && player.lunge.t > 0) { player.lunge.t -= dt; player.vel.x += player.lunge.x; player.vel.z += player.lunge.z; }
  } else {
    // air: direct steering at normal speeds, keep extra momentum from rocket jumps / pads
    if (hs <= speed * 1.05) { const kk = 1 - Math.exp(-(len > 0 ? 12 : 4) * dt); player.vel.x += (wx * speed - player.vel.x) * kk; player.vel.z += (wz * speed - player.vel.z) * kk; }
    else { const ac = 18 * dt, cv = player.vel.x * wx + player.vel.z * wz, add = clamp(speed - cv, 0, ac * speed / 2); player.vel.x += wx * add; player.vel.z += wz * add; }
  }
  if (canMove && player.jumpBuf > 0) {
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
  moveEntity(player, dt);
  if (!was && player.onGround && player.lastVy < -7) { player.landDip = clamp(-player.lastVy * .006, 0, .08); S.land(); vmImpulse(IMP.land, clamp(-player.lastVy / 12, .5, 1.6)); }
  if (!isFinite(player.pos.x + player.pos.y + player.pos.z) || player.pos.y < -20) { player.pos.copy(mapInfo.spawn ? mapInfo.spawn.p : pickSpawn(player)); player.vel.set(0, 0, 0); }
  player.eye = damp(player.eye, !player.alive ? .4 : player.slideT > 0 ? 1.0 : 1.62, 12, dt);
  player.landDip = damp(player.landDip, 0, 8, dt);
  // footfalls drive both the step sounds and the head bob, so they stay in sync
  const hsC = player.onGround && player.slideT <= 0 && canMove ? Math.hypot(player.vel.x, player.vel.z) : 0;
  const ph0 = player.camP; player.camP += hsC * dt * (player.sprinting ? 1.08 : 1.31);
  if (hsC > 1 && Math.floor(ph0 / Math.PI) !== Math.floor(player.camP / Math.PI)) { player.stepAlt = !player.stepAlt; S.step(player.stepAlt, null, player.sprinting); }
  player.bobK = damp(player.bobK, camShake * clamp(hsC / 8, 0, 1.4) * (1 - .8 * ease(wc.ads)), 9, dt);
  // lobby / practice pads
  if (isFree() && mapInfo && player.alive && !game.menuOpen) for (const z of mapInfo.zones) {
    const inside = Math.hypot(player.pos.x - z.p.x, player.pos.z - z.p.z) < z.r && player.pos.y < 1;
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
  const tf = lerp(BASE_FOV + (player.slideT > 0 || player.dashT > 0 ? 6 : 0) + (player.buffT > 0 ? 4 : 0) + wc.sprintK * 5, w.adsFov, af);
  if (Math.abs(camera.fov - tf) > .01) { camera.fov = tf; camera.updateProjectionMatrix(); }
  const vf = lerp(VM_FOV, w.type === 'bolt' ? 42 : w.id === 'xb' ? 46 : 54, af);
  if (Math.abs(vmCam.fov - vf) > .01) { vmCam.fov = vf; vmCam.updateProjectionMatrix(); }
}
function zoneTrigger(z) {
  if (z.kind === 'match') openMenu('match');
  else if (z.kind === 'loadout') openMenu('load');
  else if (z.kind === 'shop') openMenu('shop');
  else if (z.kind === 'shopkeeper') openNpc();
  else if (z.kind === 'online') openMenu('online');
  else if (z.kind === 'practice') { S.whoosh(null, .8); enterFree('practice'); }
  else if (z.kind === 'lobby') { S.whoosh(null, .8); enterFree('lobby'); }
}

// ================= VIEWMODEL ANIMATION =================
const _lh = new V3(), _rh = new V3(), _tmp = new V3(), _tmp2 = new V3(), _q = new THREE.Quaternion();
function applyKeys(P, keys, p) { const o = kf(p, keys); P.x += o[0]; P.y += o[1]; P.z += o[2]; P.rx += o[3]; P.ry += o[4]; P.rz += o[5]; }
function magReload(m, P, p, keysPose, lhKeys, magKeys, hideA, hideB) {
  applyKeys(P, keysPose, p);
  const mo = kf(p, magKeys); m.P.mag.position.set(m.P.magRest.x, m.P.magRest.y + mo[0], m.P.magRest.z + mo[1]); m.P.mag.rotation.x = mo[2];
  m.P.mag.visible = !(p > hideA && p < hideB);
  const lv = kf(p, lhKeys); _lh.set(lv[0], lv[1], lv[2]);
}
// AR-style reload: tilt, mag drop, new mag in with a firm seat-and-tap, charging handle with a crisp snap back
function rifleMagReload(m, P, p, pullCh) {
  const lr = m.lhRest, mb = m.magBottom, ch = pullCh ? (m.ch || mb) : new V3(lr.x, lr.y - .03, lr.z + .05);
  magReload(m, P, p,
    [[0, 0, 0, 0, 0, 0, 0], [.1, -.015, -.02, .005, .06, .03, -.2], [.16, -.02, -.035, .01, .2, .06, -.55], [.45, -.02, -.04, .02, .22, .06, -.55], [.58, -.02, -.025, .01, .2, .06, -.52], [.62, -.02, -.04, .0, .28, .06, -.5], [.68, .005, -.02, .02, .1, .02, -.28], [.74, .01, -.015, .035, .12, .02, -.22], [.8, .01, -.02, .035, .1, .02, -.2], [.86, .01, -.022, .0, .07, .0, -.14], [1, 0, 0, 0, 0, 0, 0]],
    [[0, lr.x, lr.y, lr.z], [.1, mb.x - .01, mb.y, mb.z], [.12, mb.x - .01, mb.y, mb.z], [.3, mb.x - .03, mb.y - .32, mb.z + .05], [.42, mb.x - .08, mb.y - .45, mb.z + .1], [.5, mb.x - .02, mb.y - .32, mb.z + .02], [.6, mb.x, mb.y - .02, mb.z], [.62, mb.x, mb.y + .01, mb.z], [.66, mb.x, mb.y - .01, mb.z], [.74, ch.x, ch.y, ch.z], [.78, ch.x, ch.y, ch.z + .07], [.8, ch.x, ch.y, ch.z + .07], [.9, lr.x, lr.y - .02, lr.z + .04], [1, lr.x, lr.y, lr.z]],
    [[0, 0, 0, 0], [.12, 0, 0, 0], [.28, -.32, .03, .4], [.44, -.4, .06, .5], [.5, -.3, 0, .2], [.6, -.012, 0, 0], [.62, .004, 0, 0], [.64, 0, 0, 0], [1, 0, 0, 0]], .3, .46);
  if (pullCh && m.P.ch) { const pull = Math.max(0, Math.min(seg(p, .74, .78), 1 - seg(p, .8, .84))); m.P.ch.position.z = m.P.chRest + .07 * pull; }
}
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
function animate(w, P) {
  const m = w.m;
  _lh.copy(m.lhRest); P.lhHide = !!m.oneHand;
  m.rh.position.copy(m.rhRest);
  const since = now - wc.lastShot, reloading = wc.state === 'reload', p = wc.reloadP, sw = wc.swing;
  switch (w.id) {
    case 'ar': case 'br': case 'gb': case 'uzi': case 'mg': case 'ft': case 'warp':
      if (m.P.ch) m.P.ch.position.z = m.P.chRest;
      if (reloading) rifleMagReload(m, P, p, w.id !== 'gb' && w.id !== 'ft' && !wc.tac);
      else { m.P.mag.position.copy(m.P.magRest); m.P.mag.rotation.x = 0; m.P.mag.visible = true; }
      if ((w.id === 'ar' || w.id === 'uzi') && m.P.ch && !reloading) m.P.ch.position.z = m.P.chRest + (since < .05 ? .03 * (1 - since / .05) : 0);
      if (w.id === 'mg') { m.P.barrels.rotation.z = wc.spinAng; if (wc.spinK > 0) { P.x += rand(-1, 1) * .002 * wc.spinK; P.y += rand(-1, 1) * .002 * wc.spinK; } if (m.P.belt) m.P.belt.visible = !reloading || p > .6; }
      if (w.id === 'ft') { m.P.pilot.visible = !reloading; const fl = .8 + Math.random() * .4; m.P.pilot.scale.set(.03 * fl, .045 * fl, 1); if (wc.flameOn) { P.x += rand(-1, 1) * .0025; P.y += rand(-1, 1) * .0025; P.z += .01; } }
      break;
    case 'dual': {
      const R = m.P.R, Lp = m.P.L, last = (w._shots || 0) & 1;
      for (const [g, side] of [[R, 0], [Lp, 1]]) { const k = since < .07 && last === side ? .032 * (1 - since / .07) : 0; g.sl.position.z = g.slRest + (w.ammo === 0 && !reloading ? .03 : k); g.g.position.z = last === side && since < .08 ? .02 * (1 - since / .08) : 0; }
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.15, 0, -.04, .02, .55, 0, 0], [.75, 0, -.04, .02, .58, 0, 0], [.85, 0, .01, 0, -.08, 0, 0], [1, 0, 0, 0, 0, 0, 0]], p);
        const mo = kf(p, [[0, 0, 0], [.18, 0, 0], [.3, -.3, 0], [.45, -.3, 0], [.55, 0, 0], [1, 0, 0]]);
        for (const g of [R, Lp]) { g.mag.position.set(g.magRest.x, g.magRest.y + mo[0], g.magRest.z); g.mag.visible = !(p > .28 && p < .46); g.sl.position.z = g.slRest + (p < .84 ? .03 : 0); }
        R.g.rotation.z = -.08 - .5 * Math.sin(Math.PI * clamp(p, 0, 1)); Lp.g.rotation.z = .08 + .5 * Math.sin(Math.PI * clamp(p, 0, 1));
      } else { for (const g of [R, Lp]) { g.mag.position.copy(g.magRest); g.mag.visible = true; } R.g.rotation.z = -.08; Lp.g.rotation.z = .08; }
      break;
    }
    case 'pistol': {
      let back = since < .07 ? .035 * (1 - since / .07) : 0; if (w.ammo === 0 && !reloading) back = .035;
      if (reloading) {
        const lr = m.lhRest, mb = m.magBottom, ch = m.ch;
        magReload(m, P, p,
          [[0, 0, 0, 0, 0, 0, 0], [.15, -.03, .02, .02, .3, .1, -.45], [.6, -.03, .02, .02, .32, .1, -.45], [.64, -.03, .0, .02, .38, .1, -.45], [.76, -.01, .02, .0, .2, .05, -.2], [1, 0, 0, 0, 0, 0, 0]],
          [[0, lr.x, lr.y, lr.z], [.12, mb.x, mb.y, mb.z], [.3, mb.x - .04, mb.y - .3, mb.z + .05], [.45, mb.x - .05, mb.y - .35, mb.z], [.58, mb.x, mb.y, mb.z], [.7, ch.x, ch.y, ch.z], [.78, ch.x, ch.y, ch.z + .04], [.85, lr.x, lr.y, lr.z], [1, lr.x, lr.y, lr.z]],
          [[0, 0, 0, 0], [.12, 0, 0, 0], [.28, -.25, .02, .2], [.45, -.3, 0, .2], [.58, 0, 0, 0], [1, 0, 0, 0]], .3, .46);
        back = p < .78 && !wc.tac ? .035 : 0;
      } else { m.P.mag.position.copy(m.P.magRest); m.P.mag.rotation.x = 0; m.P.mag.visible = true; }
      m.P.slide.position.z = m.P.slideRest + back;
      break;
    }
    case 'revolver': {
      const cyl = m.P.cyl;
      cyl.rotation.z = ((w._shots || 0) % 6) * TAU / 6;
      m.P.ham.rotation.x = since < .06 ? 0 : -.6 * Math.min(1, (since - .06) / Math.max(.05, w.rate - .1));
      cyl.position.copy(m.P.cylRest);
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.12, -.04, .03, .02, .35, .2, .55], [.3, -.03, .06, .03, .7, .2, .4], [.4, -.05, .0, .02, .25, .2, .6], [.75, -.05, .0, .02, .25, .2, .6], [.88, 0, 0, 0, .05, 0, .1], [1, 0, 0, 0, 0, 0, 0]], p);
        const out = es(p, .08, .16) * (1 - es(p, .8, .86));
        cyl.position.x = m.P.cylRest.x - .05 * out; cyl.rotation.z += p * 4;
        const lv = kf(p, [[0, m.lhRest.x, m.lhRest.y, m.lhRest.z], [.1, -.06, .0, .0], [.4, -.06, -.02, .0], [.48, -.08, -.3, .05], [.6, -.07, .0, .0], [.82, -.06, .0, .0], [.95, m.lhRest.x, m.lhRest.y, m.lhRest.z]]); _lh.set(lv[0], lv[1], lv[2]);
      }
      break;
    }
    case 'shorty': case 'flare': {
      const brl = m.P.brl; brl.rotation.x = 0; m.P.shells.visible = false;
      if (reloading) {
        applyKeys(P, [[0, 0, 0, 0, 0, 0, 0], [.12, -.03, .03, .02, .35, .1, -.3], [.8, -.03, .03, .02, .35, .1, -.3], [.86, -.02, .05, 0, .55, 0, -.1], [1, 0, 0, 0, 0, 0, 0]], p);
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
        P.rz += -.55 * e; P.rx += .12 * e; P.x += -.02 * e; P.y += -.02 * e;
        if (ph === 'shell') {
          const q = t / w.shellT, port = m.port;
          const lv = kf(q, [[0, -.02, -.28, .04], [.4, port.x, port.y - .06, port.z + .02], [.55, port.x, port.y - .02, port.z], [.65, port.x, port.y - .005, port.z - .05], [.78, port.x - .01, port.y - .07, port.z], [1, -.02, -.28, .04]]);
          _lh.set(lv[0], lv[1], lv[2]);
          if (q < .62) { m.P.shell.visible = true; m.P.shell.position.set(_lh.x, _lh.y + .04, _lh.z - .01); }
          P.rx += .02 * Math.sin(q * TAU);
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
        magReload(m, P, Math.min(p / .58, 1),
          [[0, 0, 0, 0, 0, 0, 0], [.15, -.02, -.03, .02, .14, .04, -.45], [.8, -.02, -.03, .02, .16, .04, -.45], [1, -.01, -.02, 0, .1, .02, -.2]],
          [[0, m.lhRest.x, m.lhRest.y, m.lhRest.z], [.12, 0, -.11, -.06], [.32, -.03, -.45, -.02], [.55, -.03, -.42, -.06], [.75, 0, -.11, -.06], [.85, 0, -.11, -.06], [1, m.lhRest.x, m.lhRest.y, m.lhRest.z]],
          [[0, 0, 0, 0], [.12, 0, 0, 0], [.3, -.3, .02, .3], [.55, -.3, 0, .3], [.75, 0, 0, 0], [1, 0, 0, 0]], .28, .56);
        if (p > .58) q = seg(p, .58, 1);
      } else { m.P.mag.position.copy(m.P.magRest); m.P.mag.visible = true; m.P.mag.rotation.x = 0; }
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
  if (w.dash && player.dashT > 0 && player.dashW === w) { P.rx += -.4; P.ry += .7; P.z -= .1; }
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
  by += Math.sin(now * 1.7) * .0018 * (1 - a * .8);
  for (const [x, v] of [['kz', 'vkz'], ['kr', 'vkr']]) { const acc = -300 * wc[x] - 16 * wc[v]; wc[v] += acc * dt; wc[x] += wc[v] * dt; }
  // impulse spring (reload snaps, landings)
  { const K = 420, C = 15; const sdt = Math.min(dt, 1 / 30);
    vs.pv.addScaledVector(vs.p, -K * sdt).multiplyScalar(Math.max(0, 1 - C * sdt)); vs.p.addScaledVector(vs.pv, sdt);
    vs.rv.addScaledVector(vs.r, -K * sdt).multiplyScalar(Math.max(0, 1 - C * sdt)); vs.r.addScaledVector(vs.rv, sdt);
    vs.p.clampLength(0, .1); vs.r.clampLength(0, .75); }
  const air = player.onGround ? 0 : clamp(player.vel.y * -.004, -.03, .03);
  animate(w, pose);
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
  const scoped = (w.type === 'bolt' || w.id === 'xb') && wc.ads > .88;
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
  if (locked) { lockFails = 0; if (game.paused) resume(); $('pauseNote').textContent = '게임 화면을 클릭하면 마우스가 잠기고 재개됩니다.'; }
  else if (PLAY_STATES.has(game.state)) pause();
  else if (isFree() && !game.menuOpen && !caseFx) openMenu();
});
document.addEventListener('pointerlockerror', () => lockFailed());
const inPlay = () => (PLAY_STATES.has(game.state) || isFree()) && !game.paused && !game.menuOpen;
// any user gesture (or coming back to the tab) un-suspends the audio context
for (const ev of ['pointerdown', 'mousedown', 'touchstart']) addEventListener(ev, () => { if (A.ctx && A.ctx.state !== 'running') audioInit(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && A.ctx && A.ctx.state !== 'running') audioInit(); });
addEventListener('keydown', e => {
  if (A.ctx && A.ctx.state !== 'running') audioInit();
  if (e.code === 'KeyC' && e.ctrlKey && e.shiftKey && e.altKey) { e.preventDefault(); openAdmBox(); return; }
  if (chatOpen || !$('admBox').hidden) return;
  if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Slash') && game.state !== 'loadout' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); openChat(e.code === 'Slash' ? '/' : ''); return; }
  if (e.code === 'Tab') {
    e.preventDefault(); if (e.repeat) return;
    if (isFree()) { if (game.menuOpen) closeMenu(); else openMenu(game.state === 'practice' ? 'load' : 'match'); return; }
    if (PLAY_STATES.has(game.state)) { boardOpen = true; boardT = 0; $('board').hidden = false; }
    return;
  }
  if (game.state === 'loadout' && e.code === 'Enter') { e.preventDefault(); readyUp(false); return; }
  if (!inPlay()) return;
  if (['Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft'].includes(e.code)) e.preventDefault();
  const k = input.keys, wasDown = k[e.code]; k[e.code] = true;
  if (e.repeat || wasDown) return;
  if (e.code === 'Space') player.jumpBuf = .15;
  if (e.code === 'KeyV' || e.code === 'KeyC' || e.code === 'ControlLeft') input.slidePress = true;
  if (e.code === 'KeyR') startReload();
  if (ADM.aim && /^(Digit[1-4]|Key[QEFGR])$/.test(e.code)) { if (ADM.aimFire) { ADM.aimFire = false; input.L = false; } ADM.holdT = now + .35; }
  if (/^Digit[1-4]$/.test(e.code)) equip(+e.code.slice(5) - 1);
  if (e.code === 'KeyQ') quickUse('m');
  if (e.code === 'KeyE') quickUse('u');
  if (e.code === 'KeyG' && game.state === 'lobby' && mapInfo && mapInfo.portal && $('useP').classList.contains('on')) { portalGo = true; return; }
  if (e.code === 'KeyF' || e.code === 'KeyG') equip(kit.length - 1);
});
addEventListener('keyup', e => { input.keys[e.code] = false; if (e.code === 'Tab' && boardOpen) { boardOpen = false; $('board').hidden = true; } });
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
  const opts = [{ v: -1, name: '랜덤', desc: '매치마다 무작위', color: '#9aa3b2' }, ...MAP_INFO.map((m, i) => ({ v: i, ...m }))];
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
function closeMenuQuiet() { game.menuOpen = false; $('menu').hidden = true; $('hud').hidden = false; }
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
const thumbOf = w => (w.m !== w.mBase && thumbs[w.id + ':' + Object.keys(w.vars).find(k => w.vars[k] === w.m)]) || thumbs[w.id];
function makeThumbs() {
  const out = {};
  try {
    const ts = new THREE.Scene(); ts.environment = scene.environment;
    ts.add(new THREE.HemisphereLight(0xe0ecff, 0x5a4a3c, 1.2)); const kl = new THREE.DirectionalLight(0xffffff, 2.4); kl.position.set(1, 1.5, .5); ts.add(kl);
    const rl = new THREE.DirectionalLight(0x8fc8ff, 1.1); rl.position.set(-1, .5, -1); ts.add(rl);
    const W = 360, H = 170, pr = renderer.getPixelRatio();
    if (canvas.height < H * pr || canvas.width < W * pr) return out;
    const cam = new THREE.PerspectiveCamera(28, W / H, .01, 20);
    const c2 = document.createElement('canvas'); c2.width = W * 2; c2.height = H * 2; const g2 = c2.getContext('2d');
    renderer.setClearColor(0x11141b, 1);
    for (const [key, w, m] of WD.flatMap(w => [[w.id, w, w.mBase], ...Object.entries(w.vars).map(([v, m]) => [w.id + ':' + v, w, m])])) {
      const r = m.root, parent = r.parent, vis = r.visible;
      ts.add(r); r.visible = true; r.position.set(0, 0, 0); r.rotation.set(0, 0, 0);
      if (m.P.det) m.P.det.visible = false;
      if (w.type === 'util') r.rotation.set(-.3, .6, 0);
      if (w.id === 'xb') placeStrings(m, new V3(0, .045, m.P.nockDrawn));
      const box = new THREE.Box3().setFromObject(r);
      if (!box.isEmpty()) {
        const ctr = box.getCenter(new V3()), sz = box.getSize(new V3());
        const span = Math.max(sz.z / cam.aspect, sz.y, sz.x / cam.aspect) * 1.2;
        const dist = Math.max(.2, span / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
        cam.position.set(ctr.x + dist * .97, ctr.y + dist * .18, ctr.z + dist * .12); cam.lookAt(ctr);
        renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H); renderer.setScissorTest(true);
        renderer.clear(); renderer.render(ts, cam);
        g2.clearRect(0, 0, c2.width, c2.height);
        g2.drawImage(canvas, 0, canvas.height - H * pr, W * pr, H * pr, 0, 0, c2.width, c2.height);
        out[key] = c2.toDataURL('image/png');
      }
      r.rotation.set(0, 0, 0); parent.add(r); r.visible = vis;
    }
  } catch (e) { console.warn('thumb', e); }
  renderer.setScissorTest(false); renderer.setViewport(0, 0, canvas.width / renderer.getPixelRatio(), canvas.height / renderer.getPixelRatio()); renderer.setClearColor(0x000000, 1);
  return out;
}

// ================= LOOP =================
// compile every shader the round can need up front, so the first shot / first enemy weapon never hitches
let warmed = null;
function warmShaders() {
  if (!warmed) { warmed = new THREE.Group(); for (const w of WD) for (const m of allModels(w)) { const c = m.root.clone(true); c.visible = true; c.traverse(x => { if (x.isMesh) x.castShadow = false; }); warmed.add(c); } }
  warmed.position.copy(camera.position).add(new V3(0, -50, 0)); scene.add(warmed);
  const tmp = [];
  for (const b of bots) for (const h of b.held) if (h && !h.root.visible) { h.root.visible = true; tmp.push(h.root); }
  try { renderer.compile(scene, camera); } catch (e) { }
  for (const r of tmp) r.visible = false;
  scene.remove(warmed);
}
function warmViewmodels() {
  const ms = WD.flatMap(allModels), vis = ms.map(m => m.root.visible); ms.forEach(m => m.root.visible = true); vmRoot.visible = true;
  try { renderer.compile(vmScene, vmCam); } catch (e) { }
  ms.forEach((m, i) => m.root.visible = vis[i]);
}
function onResize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = vmCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); }
addEventListener('resize', onResize);
let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  let dt = (t - last) / 1000; last = t;
  autoQuality(dt);
  audioTick(Math.min(dt, .1));
  if (!(dt > 0)) dt = 0; dt = Math.min(dt, 1 / 20);
  try { step(dt); if (shop) shop.updateFx(dt); caseTick(dt); npcLook(dt); if (net.on) { netTick(dt); roomFlush(); } } catch (e) { console.error(e); }
  render();
}
function hideVM() { vmRoot.visible = false; placeFPArm(ARM.R, FSH_R, FPOLE_R, false); placeFPArm(ARM.L, FSH_L, FPOLE_L, false); mf.visible = false; }
function orbitCam(dt) {
  now += dt; maps.tick(now);
  const a = now * .08; camera.position.set(Math.sin(a) * 30, 12, Math.cos(a) * 30); camera.lookAt(0, 1, 0);
  if (camera.fov !== BASE_FOV) { camera.fov = BASE_FOV; camera.updateProjectionMatrix(); }
  hideVM(); updateParts(dt); updateSprites(dt); updateTracers(dt);
  for (const b of bots) b.tag.style.display = 'none';
}
function step(dt) {
  if (game.state === 'loadout') { game.t -= dt; const s = Math.max(0, Math.ceil(game.t)); $('bTimer').textContent = s; orbitCam(dt); if (game.t <= 0) readyUp(true); return; }
  if (game.state === 'end' || game.state === 'boot') { orbitCam(dt); return; }
  if (game.paused) return;
  now += dt; maps.tick(now);
  if (MATCH.has(game.state)) updateGame(dt);
  if (game.state === 'loadout' || game.state === 'end') return;
  updatePlayer(dt);
  updateWeapon(dt);
  for (const b of bots) updateBot(b, dt);
  updateProjs(dt); updateAreas(dt);
  if (isFree()) lobbyTick(dt);
  updateParts(dt); updateSprites(dt); updateTracers(dt); updateShells(dt);
  for (const f of flashLights) { f.t -= dt; f.l.intensity = f.t > 0 ? f.peak * (f.t / f.max) : 0; }
  if (isFree()) for (const w of kit) if (w.type === 'util' && w.ammo < w.mag && !(w.util === 'c4' && wc.c4)) { w._rf = (w._rf || 0) + dt; if (w._rf > 2) { w._rf = 0; w.ammo = w.mag; updateAmmoUI(true); } }
  camera.updateMatrixWorld();
  updateViewmodel(dt);
  updateHUD(dt);
  updateAmmoUI();
  updateListener(camera);
}
let frameN = 0;
function render() {
  sky.position.copy(camera.position);
  if ((frameN++ & 1) === 0 && sun.castShadow) renderer.shadowMap.needsUpdate = true;
  renderer.clear();
  renderer.render(scene, camera);
  if (PLAY_STATES.has(game.state) || isFree()) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
onResize();
// ================= SECRET STORY: 해오름고 탈출 (zombie school) =================
// The shop's left bookshelf opens onto a rift. Escape the school with the students (melee only), stage by stage:
// classroom → corridor → gym → schoolyard → front gate. HP comes back on its own; zombie hits raise infection, which
// fades again after a while without being hit. Clearing it unlocks the hidden weapons and every rot wrap.
const ZK = {
  walker: { name: '좀비', hp: 90, spd: 3.8, dmg: 7, inf: 8, reach: 1.55, cd: 1.2, col: 0x6f8a52, acc: 0x7a1f1f, scale: 1 },
  runner: { name: '러너', hp: 55, spd: 6.0, dmg: 5, inf: 6, reach: 1.45, cd: .95, col: 0x9aa860, acc: 0x8a2a1a, scale: .93 },
  brute: { name: '거구', hp: 380, spd: 3.2, dmg: 16, inf: 15, reach: 2.05, cd: 1.7, col: 0x485a36, acc: 0x5a1010, scale: 1.38 },
};
const STAGES = [
  { name: '1. 3학년 A반', obj: '문을 부수고 들어오는 감염자들을 막아라', quota: 9, max: 4, run: 0, next: '복도로 나가자' },
  { name: '2. 본관 복도', obj: '복도를 정리하라 · 체육관 방화 셔터가 올라간다', quota: 15, max: 6, run: .25, next: '체육관으로' },
  { name: '3. 체육관', obj: '지호가 반대편 셔터를 손으로 올리는 동안 버텨라', survive: 45, max: 8, run: .3, brute: [18], next: '운동장으로' },
  { name: '4. 운동장', obj: '운동장의 감염자 무리를 뚫어라', quota: 18, max: 8, run: .35, brute: [8, 20], next: '정문 경비실로' },
  { name: '5. 정문', obj: '서연이 비상 개폐기를 여는 동안 곁을 지켜라', hold: 25, holdR: 7, max: 9, run: .4, brute: [10], next: '정문 밖으로!' },
];
const STUDENT_NAMES = ['민준', '서연', '지호', '하린'], STUDENT_W = ['bat', 'knife', 'hammer', 'fists'], STUDENT_FIT = ['boyUniform', 'girlUniform', 'hoodie', 'cardigan'];
const story = { on: false, stage: 0, phase: 'intro', t: 0, kills: 0, spawned: 0, spawnT: 0, prog: 0, inf: 0, lastHit: -99, brutes: 0, failT: 0, studentsAlive: 4, FF: null, ffT: 0, pool: [], students: [] };
MODES.story = { name: '해오름고 탈출', en: 'STORY', desc: '숨겨진 이야기', hidden: true };
function storyInfo() { return mapInfo && mapInfo.story; }
// ---- story script: prologue, dialogue, reactions, epilogue ----
const PROLOGUE = [
  ['h', '차원문 너머 · 사립 해오름고등학교 · 오후 3시 42분'],
  ['', '6교시가 끝나기 직전, 급식실 쪽에서 첫 비명이 들렸다.'],
  ['', '10분 만에 교내 방송이 끊겼다. 복도로 나간 선생님들은 돌아오지 않았다.'],
  ['', '3학년 A반에 숨어 있는 학생은 넷 — 민준, 서연, 지호, 하린.'],
  ['', '그때, 교실 뒤 사물함 사이로 보라색 빛이 갈라졌다.'],
  ['', '너는 이 세계 사람이 아니다. 하지만 지금 총을 든 사람은 너뿐이다.'],
];
const SCRIPT = [
  { intro: [['민준', '…누, 누구세요? 방금 어디서 나온 거예요?'], ['하린', '총이야… 아니, 그런 거 따질 때 아니야!'], ['지호', '문! 문 밀린다! 책상으로는 오래 못 버텨!'], ['교내 방송', '치직— 전교생은… 절대 본관 복도로… 나오지… 치지직—']],
    mid: [['서연', '창문 쪽은 철망이라 못 나가. 결국 복도로 나가야 돼.']], move: [['민준', '지금이야. 다들 붙어서, 복도로.']] },
  { intro: [['지호', '저… 저 사람 3반 담임 쌤이잖아…'], ['하린', '보지 마. 이제 선생님 아니야.']],
    mid: [['민준', '체육관만 지나면 운동장이야. 거기서 정문까지 가면 돼.']], move: [['지호', '방화 셔터 올라간다! 체육관으로!']] },
  { intro: [['지호', '반대편 셔터는 수동이야. 내가 핸들 돌릴게, 시간 좀 벌어줘!'], ['하린', '혼자 두면 안 돼. 내가 지호 옆에 붙어 있을게.']],
    mid: [['지호', '반! 반 올라왔어! 팔 떨어질 것 같아!']], move: [['지호', '열렸다!! 운동장으로 나가!']] },
  { intro: [['서연', '스쿨버스… 기사님이 없어. 문은 열려 있는데.'], ['민준', '정문까지 200미터. 숨 고르고, 같이 가자.']],
    mid: [['하린', '구급차까지 왔었구나… 저 안에 있던 사람들은…']], move: [['서연', '정문 비상 개폐기는 경비실 옆이야. 내가 열게, 엄호해줘.']] },
  { intro: [['무전', '치직— 여기는 구조대… 해오름고 정문 앞… 생존자 있으면 응답… 치직'], ['민준', '구조대야! 문만 열면 돼!']],
    mid: [['서연', '거의 다 됐어! 조금만 더 버텨줘!']], move: [['서연', '열렸어!! 다들 밖으로!']] },
];
const BRUTE_LINE = ['민준', '저 덩치… 경비 아저씨야. 총 맞아도 안 쓰러져, 계속 쏴요!'];
const SPK_COL = { '민준': '#7ab8ff', '서연': '#ff9ab0', '지호': '#9be37a', '하린': '#ffcf6a' };
const voc = n => n + ((n.charCodeAt(n.length - 1) - 0xac00) % 28 ? '아' : '야');
const sayQ = []; let sayT = 0, proOn = false, proDone = null, proTimers = [];
function storySay(lines, front) { if (front) sayQ.unshift(...lines); else sayQ.push(...lines); }
function aliveStudentName(pref) {
  const al = story.students.filter(s => s.alive); if (!al.length) return null;
  const p = pref && al.find(s => STUDENT_NAMES[s.idx] === pref); return STUDENT_NAMES[(p || al[(Math.random() * al.length) | 0]).idx];
}
function sayTick(dt) {
  const el = $('stSub');
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) el.classList.remove('on'); return; }
  sayT -= dt; if (sayT > -.3 || !sayQ.length) return;
  let [who, txt] = sayQ.shift();
  if (SPK_COL[who]) { const n = aliveStudentName(who); if (!n) return; if (n !== who) return; }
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
addEventListener('keydown', e => { if (proOn && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); e.stopPropagation(); endPro(); } }, true);
addEventListener('mousedown', e => { if (proOn) { e.stopPropagation(); endPro(); } }, true);
function enterStory() {
  if (net.ws || net.rm || net.pp) netClose(true);
  audioInit(); stopLoops(); clearWorldObjects(); removeAllBots(); pdmg.length = 0; if (!$('npc').hidden) closeNpc(true);
  game.menuOpen = false; $('menu').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('between').hidden = true; $('hud').hidden = false; game.paused = false;
  game.mode = 'story'; game.state = 'fight'; game.clock = 1e9; game.target = 1e9; game.matchOver = false; game.score = [0, 0]; game.teamKills = [0, 0];
  loadMap(STORY_MAP);
  Object.assign(story, { on: true, stage: 0, inf: 0, pool: [], students: [], bruteSaid: false });
  const si = storyInfo();
  // zombies come from a fixed pool (built once, reused) so there is no hitch when a wave spawns
  const ZFITS = ['boyUniform', 'girlUniform', 'pe', 'hoodie', 'teacher', 'cardigan', 'boyUniform', 'cook', 'girlUniform', 'janitor', 'pe', 'boyUniform'];
  const ZSKIN = [0x9aa48a, 0x8e9886, 0xa3a593, 0x95a08c];
  for (let i = 0; i < 15; i++) {
    const brute = i >= 12;
    const b = makeBot({ team: 1, name: '좀비', pos: new V3(0, -50, 0), human: { outfit: brute ? (i === 12 ? 'guard' : i === 13 ? 'pe' : 'janitor') : ZFITS[i], zombie: true, torn: Math.random() < .5, skin: ZSKIN[i % 4], over: brute && i === 13 ? { top: 0x1a1a1a, stripe: 0xb02020 } : null } });
    b.zombie = true; b.bruteModel = brute; stripKit(b); b.alive = false; b.g.visible = false; b.pooled = true; b.groanT = rand(1, 5); b.atk = 0; b.atkCd = 0; b.losT = 0;
    story.pool.push(b);
  }
  si.students.forEach((p, i) => {
    const b = makeBot({ team: 0, name: '학생 · ' + STUDENT_NAMES[i], pos: p, yaw: 0, human: { outfit: STUDENT_FIT[i], skin: [0xe3bc96, 0xeccaa8, 0xd8ae88, 0xe8c4a0][i] } });
    b.student = true; b.idx = i; b.maxHp = 120; b.hp = 120;
    b.kit = [null, null, byId[STUDENT_W[i]], null]; b.slot = 2; b.ammo = [0, 0, 0, 0];
    for (const h of b.held) if (h) b.arms.remove(h.root);
    const root = shop ? shop.stockClone(byId[STUDENT_W[i]].mBase.root) : byId[STUDENT_W[i]].mBase.root.clone(true);
    root.traverse(x => { x.frustumCulled = true; if (x.isMesh) { x.castShadow = false; x.receiveShadow = false; } }); b.arms.add(root);
    b.held = [null, null, { root, w: byId[STUDENT_W[i]] }, null];
    story.students.push(b);
  });
  for (const e of allEnts()) { e.kills = 0; e.deaths = 0; }
  warmShaders(); startStage(0, true);
  setHudMode(); $('inf').hidden = false; $('stObj').hidden = false;
  S.portal(); lock();
}
function stripKit(b) { for (const h of b.held || []) if (h) b.arms.remove(h.root); b.kit = [null, null, null, null]; b.held = [null, null, null, null]; b.slot = 0; b.ammo = [0, 0, 0, 0]; }
function parkZombie(b) { b.alive = false; b.g.visible = false; b.pooled = true; b.tag.style.display = 'none'; b.pos.set(0, -50, 0); b.vel.set(0, 0, 0); b.frozenT = 0; if (b.ice) b.ice.visible = false; b.burnT = 0; }
function startStage(i, first) {
  const si = storyInfo(), st = STAGES[i], ck = si.ck[i];
  story.stage = i; story.phase = 'intro'; story.t = 0; story.kills = 0; story.spawned = 0; story.spawnT = 1.5; story.prog = 0; story.brutes = 0; story.failT = 0;
  for (const z of story.pool) parkZombie(z);
  si.gates.forEach((g, j) => { if (!g) return; if (j < i) { g.open(); g.k = 1; } else g.close(); });
  // gates already behind you snap open (no waiting on a retry)
  clearWorldObjects();
  applyLoadout(); refill(WD); resetPlayerState(); player.hp = admMaxHp(); story.inf = 0; story.lastHit = -99;
  placeEnt(player, ck.p, ck.yaw); player.yaw = ck.yaw; equip(0, true);
  story.students.forEach((b, k) => {
    reviveBot(b); b.maxHp = 120; b.hp = 120; b.kit = [null, null, byId[STUDENT_W[k]], null]; b.slot = 2; b.tag.style.display = '';
    const o = studentSlot(k, ck.yaw); placeEnt(b, new V3(ck.p.x + o.x, 0, ck.p.z + o.z), ck.yaw);
  });
  story.studentsAlive = story.students.length;
  updateHP(); updateAmmoUI(true); updateScoreUI();
  sayQ.length = 0; sayT = 0; $('stSub').classList.remove('on'); story.midSaid = false; story.lowSaid = false; story.infSaid = false;
  if (first) {
    story.phase = 'prologue';
    showPro(PROLOGUE, () => { if (!story.on) return; story.phase = 'intro'; story.t = -3; message(st.name, '학생들을 지키며 학교를 탈출하라', 2.4); storySay(SCRIPT[0].intro); lock();
      setTimeout(() => story.on && story.stage === 0 && hint('체력은 저절로 차오르고, 감염도는 한동안 안 맞으면 내려가요 · 학생이 모두 쓰러지면 실패'), 6000); });
  } else { message(st.name, '체크포인트에서 다시 시작', 2.4); bark(['…다시. 이번엔 침착하게.', '괜찮아, 아직 끝난 거 아니야.', '숨 쉬어. 할 수 있어.'][(Math.random() * 3) | 0]); }
}
function zombieSpawnPoint() {
  const list = storyInfo().sp[story.stage]; let best = null, bs = -1;
  for (const p of list) { const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); if (d < 9) continue; const sc = Math.random() * 10 + Math.min(d, 30) * .1; if (sc > bs) { bs = sc; best = p; } }
  return (best || list[(Math.random() * list.length) | 0]).clone().add(new V3(rand(-.8, .8), 0, rand(-.8, .8)));
}
function spawnZombie(kind) {
  const b = story.pool.find(z => z.pooled && !z.alive && !!z.bruteModel === (kind === 'brute')); if (!b) return null;
  const Z = ZK[kind]; b.zk = Z; b.zkind = kind;
  reviveBot(b); stripKit(b); b.pooled = false; b.name = Z.name; b.maxHp = b.hp = Math.round(Z.hp * (1 + story.stage * .06)); b.hs = Z.scale; b.r = .35 * Math.min(1.25, Z.scale);
  b.g.scale.setScalar(Z.scale * (kind === 'brute' ? 1 : rand(.94, 1.06))); b.spdMul = kind === 'brute' ? 1 : rand(.85, 1.15); b.atk = 0; b.atkCd = .5; b.losT = 0; b.groanT = rand(.5, 3); b.tagTxt = '';
  const p = zombieSpawnPoint(); placeEnt(b, p, 0); b.g.visible = true;
  puff(p.clone().add(new V3(0, .6, 0)), new V3(0, 1, 0), .6, 2.2, .9, .4, 0x2a3a22);
  b.stageId = story.stage; story.spawned++; return b;
}
// ---- flow field on the map grid (zombies route round walls and through doors) ----
function bfs(srcs) {
  const G = storyInfo().grid || mapInfo.grid, n = G.NX * G.NZ;
  const out = new Int16Array(n).fill(32767), q = new Int32Array(n); let qh = 0, qt = 0;
  for (const p of srcs) { const x = Math.floor(p.x) - G.X0, z = Math.floor(p.z) - G.Z0; if (x < 0 || z < 0 || x >= G.NX || z >= G.NZ) continue; const k = x + z * G.NX; if (out[k] !== 0) { out[k] = 0; q[qt++] = k; } }
  while (qh < qt) {
    const k = q[qh++], d = out[k] + 1, x = k % G.NX;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const xx = x + dx; if (xx < 0 || xx >= G.NX) continue; const j = k + dx + dz * G.NX; if (j < 0 || j >= n || G.cell[j] !== 1 || out[j] <= d) continue;
      if (dx && dz && (G.cell[k + dx] !== 1 || G.cell[k + dz * G.NX] !== 1)) continue;
      out[j] = d; q[qt++] = j;
    }
  }
  return out;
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
  for (const e of cand) { if (!e.alive || (e === player && ADM.on && ADM.invis)) continue; const d = Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) * (e === player ? 1 : .85) + (e === b.target ? -2 : 0); if (d < bs) { bs = d; best = e; } }
  return best;
}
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
function deadAnim(b, dt) { b.deathT += dt; const k = Math.min(1, b.deathT / .6); b.g.rotation.x = -k * 1.45; b.g.position.copy(b.pos); b.g.position.y = b.pos.y + Math.sin(k * Math.PI) * .15 - k * .1; if (b.deathT > 2.5) b.g.visible = false; }
function updateZombie(b, dt) {
  if (!b.alive) { if (!b.pooled) { deadAnim(b, dt); if (b.deathT > 2.6) parkZombie(b); } return; }
  const Z = b.zk || ZK.walker, fight = game.state === 'fight';
  b.prot = 0; updateBurn(b, dt); if (!b.alive) return;
  b.targetT -= dt; if (b.targetT <= 0 || !b.target || !b.target.alive) { b.targetT = .5; b.target = zTarget(b); }
  const t = b.target; let dist = 99; const mv = _zm.set(0, 0, 0);
  if (t && fight) {
    dist = Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z);
    b.losT -= dt; if (b.losT <= 0) { b.losT = .3 + Math.random() * .1; b.los = dist < 20 && canSee(b, t); }
    let gx = t.pos.x, gz = t.pos.z;
    if (!b.los && story.FF) { const n = flowNext(b.pos, story.FF.z, _zg); if (n) { gx = n.x; gz = n.z; } }
    mv.set(gx - b.pos.x, 0, gz - b.pos.z); const L = mv.length(); if (L > .05) mv.multiplyScalar(1 / L);
    if (dist < Z.reach * .7) mv.multiplyScalar(.1);
  }
  for (const o of story.pool) { if (o === b || !o.alive) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, dd = dx * dx + dz * dz; if (dd < 1 && dd > 1e-4) { const q = Math.sqrt(dd); mv.x += dx / q * (1 - q) * 1.4; mv.z += dz / q * (1 - q) * 1.4; } }
  if (mv.lengthSq() > 1e-3) { mv.normalize(); steerAround(b, mv); }
  // attack: wind up, then bite/swipe if still in reach
  b.atkCd -= dt;
  if (b.atk > 0) {
    b.atk -= dt; mv.multiplyScalar(.2);
    if (b.atk <= 0) {
      if (t && t.alive && Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) < Z.reach + .45 && Math.abs(t.pos.y - b.pos.y) < 1.6) {
        hurt(t, Z.dmg, b, { name: Z.name, melee: true, p: botChest(t) }); S.zbite(t === player ? null : t.pos);
        burst(botChest(t), 10, null, 4, 0x7a1010, .4);
        if (t === player) { shake = Math.max(shake, b.zkind === 'brute' ? .3 : .12); vmImpulse([0, -.02, .03, -.1, 0, .08]); }
        if (b.zkind === 'brute') { const f = new V3(t.pos.x - b.pos.x, 0, t.pos.z - b.pos.z).normalize(); t.vel.addScaledVector(f, 8); t.vel.y += 4; t.onGround = false; }
      }
      b.atkCd = Z.cd;
    }
  } else if (t && fight && dist < Z.reach && b.atkCd <= 0 && b.frozenT <= 0) { b.atk = b.zkind === 'brute' ? .55 : .36; b.atkT0 = now; }
  const spd = Z.spd * (b.spdMul || 1) * (b.warpT > 0 ? .5 : 1) * (b.burnT > 0 ? .85 : 1);
  const k = b.onGround ? 10 : 2;
  b.vel.x = damp(b.vel.x, mv.x * spd, k, dt); b.vel.z = damp(b.vel.z, mv.z * spd, k, dt); b.vel.y -= 21 * dt; b.jumpCd -= dt;
  moveEntity(b, dt);
  if (b.pos.y < -20 || !isFinite(b.pos.x + b.pos.z)) { parkZombie(b); return; }
  // look + body
  const fx = t ? t.pos.x - b.pos.x : b.vel.x, fz = t ? t.pos.z - b.pos.z : b.vel.z;
  if (Math.abs(fx) + Math.abs(fz) > .01) { const ty = Math.atan2(-fx, -fz); let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-7 * dt)); }
  b.groanT -= dt; if (b.groanT <= 0) { b.groanT = rand(3.5, 8); if (b.pos.distanceToSquared(player.pos) < 600) S.groan(b.pos, Z.scale); }
  b.aimPitch = 0; b.head.rotation.x = .25 + Math.sin(now * 3 + b.seed * 9) * .08; b.head.rotation.z = Math.sin(now * 1.7 + b.seed * 5) * .18;
  animateBotBody(b, dt);
  // hunched shamble, arms reaching out (and lunging on an attack)
  b.torso.rotation.x += .38 + Math.sin(now * 2 + b.seed) * .05;
  const lg = b.atk > 0 ? Math.sin(Math.PI * clamp(1 - b.atk / (b.zkind === 'brute' ? .55 : .36), 0, 1)) : 0, sw = Math.sin(b.walk * .5) * .06;
  b.arms.rotation.x = -.15 - lg * .4;
  botArm(b.armR, BSH_R, _bR.set(.2 + sw, -.05 + lg * .1, -.5 - lg * .25), BPOLE_R); botArm(b.armL, BSH_L, _bL.set(-.2 - sw, -.08 + lg * .1, -.48 - lg * .25), BPOLE_L);
}
// followers keep behind the player (two by two), out of the line of fire
function studentSlot(i, yaw) { const back = i < 2 ? 2.2 : 3.6, side = i % 2 ? 1.3 : -1.3, fx = -Math.sin(yaw), fz = -Math.cos(yaw); return { x: -fx * back + -fz * side, z: -fz * back + fx * side }; }
function updateStudent(b, dt) {
  if (!b.alive) { deadAnim(b, dt); return; }
  const w = b.kit[2] || byId.fists, fight = game.state === 'fight';
  b.prot = Math.max(0, b.prot - dt); updateBurn(b, dt); if (!b.alive) return;
  if (b.hp < (b.prevHp ?? b.hp)) b.lastHitT = now; b.prevHp = b.hp;
  if (now - (b.lastHitT || -99) > 4 && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + 6 * dt);
  // pick a zombie close to me or to the player
  b.targetT -= dt;
  if (b.targetT <= 0 || (b.target && !b.target.alive)) {
    b.targetT = .35; let best = null, bd = 1e9;
    for (const z of story.pool) { if (!z.alive) continue; const d = z.pos.distanceTo(b.pos), dp = z.pos.distanceTo(player.pos); if ((d < 7.5 || dp < 6) && d < 14 && d < bd) { bd = d; best = z; } }
    b.target = best;
  }
  const t = b.target, mv = _zm.set(0, 0, 0);
  let goal = null, stop = 0;
  if (t && fight) { goal = t.pos; stop = Math.max(.9, w.range * .55); }
  else { const o = studentSlot(b.idx, player.yaw); goal = _zg.set(player.pos.x + o.x, 0, player.pos.z + o.z); stop = .8; }
  const d = Math.hypot(goal.x - b.pos.x, goal.z - b.pos.z), dPl = b.pos.distanceTo(player.pos);
  if (d > stop) {
    let gx = goal.x, gz = goal.z;
    b.losT = (b.losT || 0) - dt; if (b.losT <= 0) { b.losT = .4; b.los = canSee(b, t || player); }
    if (!b.los && story.FF) { const n = flowNext(b.pos, story.FF.p, _zs); if (n) { gx = n.x; gz = n.z; } }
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
  const spd = (dPl > 8 && !t ? 6.8 : 5.6) * (b.swing >= 0 ? .6 : 1);
  b.sprinting = dPl > 8 && !t;
  const k = b.onGround ? 11 : 2.5;
  b.vel.x = damp(b.vel.x, mv.x * spd, k, dt); b.vel.z = damp(b.vel.z, mv.z * spd, k, dt); b.vel.y -= 21 * dt; b.jumpCd -= dt;
  moveEntity(b, dt);
  // fell behind badly (stuck): catch up to the player
  if (dPl > 30 && !t) { const a = b.idx * Math.PI / 2; const p = new V3(player.pos.x + Math.sin(a) * 1.5, player.pos.y, player.pos.z + Math.cos(a) * 1.5); if (free(p.x, p.z)) placeEnt(b, p, player.yaw); }
  const look = t ? t.pos : null, fx = look ? look.x - b.pos.x : b.vel.x, fz = look ? look.z - b.pos.z : b.vel.z;
  if (Math.abs(fx) + Math.abs(fz) > .01) { const ty = Math.atan2(-fx, -fz); let dy = ty - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * (1 - Math.exp(-9 * dt)); }
  b.aimPitch = 0; b.head.rotation.x = 0;
  animateBotBody(b, dt);
}
function storyTick(dt) {
  const si = storyInfo(); if (!si) return;
  const st = STAGES[story.stage];
  sayTick(dt);
  if (story.phase === 'prologue') { updateStoryUI(); return; }
  story.t += dt;
  // flow fields: zombies chase everyone, students follow the player
  story.ffT -= dt;
  if (story.ffT <= 0) { story.ffT = .35; story.FF = { z: bfs([player.alive ? player.pos : null, ...story.students.filter(s => s.alive).map(s => s.pos)].filter(Boolean)), p: bfs([player.pos]) }; }
  // health regen + infection
  if (player.alive) {
    const since = now - story.lastHit;
    if (since > 2.5 && player.hp < admMaxHp()) { player.hp = Math.min(admMaxHp(), player.hp + 12 * dt); updateHP(); }
    if (story.inf < 100 && since > 3 && story.inf > 0) story.inf = Math.max(0, story.inf - 8 * dt);
    if (story.inf >= 100) { story.inf = 100; player.hp = 0; player.alive = false; player.deathT = 0; stopSaw(); stopFlame(); stopSpin(); updateHP(); message('감염됐다…', '정신이 흐려진다', 2.5); S.groan(null, 1.2); }
  }
  updateInfUI();
  const aliveS = story.students.filter(s => s.alive).length;
  if (aliveS < story.studentsAlive && story.phase !== 'fail') {
    const down = story.students.find(s => !s.alive && !s.downSaid); if (down) { down.downSaid = true; const n = STUDENT_NAMES[down.idx]; if (aliveS) storySay([[aliveStudentName(), [`${voc(n)}!!`, `${n}${(n.charCodeAt(n.length - 1) - 0xac00) % 28 ? '이가' : '가'} 쓰러졌어!`, `안 돼, ${voc(n)}!`][(Math.random() * 3) | 0]]], true); }
    message('학생이 쓰러졌다', aliveS ? `남은 학생 ${aliveS}명` : '', 1.6);
  }
  for (const s of story.students) if (s.alive) s.downSaid = false;
  if (player.alive && player.hp < 35 && !story.lowSaid && story.phase === 'fight') { story.lowSaid = true; bark(['피 많이 나요! 잠깐 뒤로 빠져요!', '괜찮아요?! 우리가 막을게요!'][(Math.random() * 2) | 0]); }
  if (story.inf >= 60 && !story.infSaid) { story.infSaid = true; bark('눈이… 빨개졌어요. 괜찮은 거 맞죠?'); }
  if (story.inf < 30) story.infSaid = false;
  story.studentsAlive = aliveS;
  // failure: player down or every student lost → back to the checkpoint
  if (story.phase !== 'fail' && story.phase !== 'done' && (!player.alive || aliveS === 0)) {
    story.phase = 'fail'; story.failT = 3.5;
    if (player.alive) message('실패', '학생들을 모두 잃었다', 3); else if (story.inf < 100) message('쓰러졌다', '체크포인트에서 다시 시작', 3);
  }
  if (story.phase === 'fail') { story.failT -= dt; if (story.failT <= 0) startStage(story.stage, false); updateStoryUI(); return; }
  if (story.phase === 'done') { updateStoryUI(); return; }
  if (story.phase === 'intro') { if (story.t > 2.5) { story.phase = 'fight'; story.t = 0; S.alarm(); } updateStoryUI(); return; }
  if (story.phase === 'fight') {
    const alive = story.pool.filter(z => z.alive).length;
    const more = st.quota ? story.spawned < st.quota : true;
    story.spawnT -= dt;
    if (more && alive < st.max && story.spawnT <= 0) { story.spawnT = rand(.7, 1.6) * (st.hold ? .8 : 1); spawnZombie(Math.random() < st.run ? 'runner' : 'walker'); }
    if (st.brute && story.brutes < st.brute.length && story.t >= st.brute[story.brutes]) { if (spawnZombie('brute')) { story.brutes++; message('거구가 나타났다!', '', 1.4); S.groan(null, 1.5); if (!story.bruteSaid) { story.bruteSaid = true; storySay([BRUTE_LINE], true); } } }
    let done = false;
    if (st.quota) done = story.kills >= st.quota;
    else if (st.survive) { story.prog = story.t / st.survive; done = story.t >= st.survive; }
    else if (st.hold) { const c = si.zones[3]; if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < st.holdR) story.prog = Math.min(1, story.prog + dt / st.hold); done = story.prog >= 1; }
    const pr = st.quota ? story.kills / st.quota : story.prog;
    if (!story.midSaid && pr >= .5) { story.midSaid = true; storySay(SCRIPT[story.stage].mid); }
    if (done) {
      storySay(SCRIPT[story.stage].move);
      story.phase = 'move'; const g = si.gates[story.stage]; if (g) { g.open(); S.door(new V3(player.pos.x, 1, player.pos.z), true); }
      message('구역 확보', st.next, 2); S.beep(990, .2, .35);
    }
  } else if (story.phase === 'move') {
    // keep a trickle coming so the walk is never quite safe
    const alive = story.pool.filter(z => z.alive).length; story.spawnT -= dt;
    if (alive < 3 && story.spawnT <= 0) { story.spawnT = 3; const z = spawnZombie('walker'); if (z) z.stageId = -1; }
    const z = si.zones[story.stage];
    if (Math.hypot(player.pos.x - z.x, player.pos.z - z.z) < (story.stage === 4 ? 3.2 : 3.6)) {
      if (story.stage === STAGES.length - 1) storyClear(); else { startStageKeep(story.stage + 1); }
    }
  }
  updateStoryUI();
}
// moving on from a cleared stage: keep the zombies that are still chasing you, the students' state, HP and infection
function startStageKeep(i) {
  const si = storyInfo(); story.stage = i; story.phase = 'intro'; story.t = 0; story.kills = 0; story.spawned = 0; story.spawnT = 2; story.prog = 0; story.brutes = 0;
  for (const s of story.students) if (!s.alive) { storySay([[STUDENT_NAMES[s.idx], '…아직 살아 있어. 갈 수 있어.']]); reviveBot(s); s.maxHp = 120; s.hp = 60; s.kit = [null, null, byId[STUDENT_W[s.idx]], null]; s.slot = 2; placeEnt(s, player.pos.clone().add(new V3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))), player.yaw); }
  for (const w of kit) if (w.type === 'util') w.ammo = w.mag;
  updateAmmoUI(true); message(STAGES[i].name, STAGES[i].obj, 2.2); story.midSaid = false; story.lowSaid = false;
  storySay(SCRIPT[i].intro);
}
function storyClear() {
  story.phase = 'done';
  for (const z of story.pool) if (z.alive) { burst(new V3(z.pos.x, z.pos.y + 1, z.pos.z), 20, null, 5, 0x9adf3a, .6); parkZombie(z); }
  const r = shop ? shop.unlockStory() : { first: false, wraps: [] };
  try { if (ACC.push) ACC.push(); } catch (e) { }
  S.kill(); S.beep(1320, .3, .4);
  const nAlive = story.students.filter(s => s.alive).length;
  const epi = [['h', '해오름고 정문 밖 · 오후 5시 10분'], ['', '구조대의 헤드라이트가 학생들의 얼굴을 비췄다.'], ['', '민준이 뒤돌아봤다. "…고마워요. 이름이라도 알려—"'], ['', '대답하기도 전에, 등 뒤에서 보라색 빛이 다시 갈라졌다.'], ['', `해오름고 생존자 기록, 3학년 A반 ${nAlive}명. 총을 든 낯선 사람에 대한 기록은 어디에도 없다.`]];
  sayQ.length = 0; $('stSub').classList.remove('on'); input.L = input.R = false;
  showPro(epi, () => storyReward(r, nAlive));
}
function storyReward(r, nAlive) {
  const items = [['왜곡', '히든 주무기 · 일직선 관통 광선'], ['더블 피스톨', '히든 보조무기 · 양손 연사'], ['창', '히든 근접무기 · 긴 찌르기 · 돌진'], ['얼음광선', '히든 유틸리티 · 5초 빙결']];
  const el = $('storyEnd');
  el.innerHTML = `<h2>탈출 성공!</h2><div class="dim">학생 ${nAlive}명과 함께 해오름고를 빠져나왔다</div><ul>${items.map(([a, b]) => `<li><b>${a}</b> · ${b}</li>`).join('')}<li><b>부패 테마 래핑 ${5}종</b> · 이끼 · 녹 · 역병 · 뼈 · 진액</li>${r.first ? '<li><b>🪙 1000 코인</b></li>' : ''}</ul><div class="dim">${r.first ? '장비 메뉴에서 히든 무기를 고를 수 있어요' : '이미 받은 보상이에요 · 다시 클리어해도 좋아요'}</div><div class="row" style="justify-content:center;margin-top:12px"><button class="big" id="seOk">본부로 돌아가기</button></div>`;
  el.hidden = false; game.paused = true; input.L = input.R = false; input.keys = {}; unlock();
  $('seOk').onclick = () => { el.hidden = true; leaveStory(); toLobby(); };
}
function leaveStory() { story.on = false; sayQ.length = 0; $('stSub').classList.remove('on'); if (proOn) { proDone = null; endPro(); } $('inf').hidden = true; $('stObj').hidden = true; $('infOv').style.opacity = 0; $('storyEnd').hidden = true; }
function updateInfUI() {
  const v = Math.round(story.inf), f = $('infF'); f.style.width = v + '%'; $('infN').textContent = v + '%'; $('inf').classList.toggle('hot', v >= 60);
  $('infOv').style.opacity = clamp((story.inf - 30) / 70, 0, .9);
}
let stTxt = '';
function updateStoryUI() {
  const st = STAGES[story.stage]; let sub = st.obj, pg = -1;
  if (story.phase === 'move') sub = st.next + ' →';
  else if (story.phase === 'fight') { if (st.quota) sub += ` · ${Math.min(story.kills, st.quota)}/${st.quota}`; if (st.survive) pg = story.prog; if (st.hold) { pg = story.prog; const c = storyInfo().zones[3]; if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) >= st.holdR) sub = '제어판 곁으로 돌아가라!'; } }
  else if (story.phase === 'fail') sub = '체크포인트로 돌아가는 중…';
  const h = `<b>${st.name}</b>${esc(sub)}${pg >= 0 ? `<div class="pg"><i style="width:${(pg * 100).toFixed(1)}%"></i></div>` : ''}`;
  if (h !== stTxt) { stTxt = h; $('stObj').innerHTML = h; }
  const sc = story.students.filter(x => x.alive).length + ':' + story.pool.filter(z => z.alive).length + ':' + story.stage; if (sc !== updateStoryUI.sc) { updateStoryUI.sc = sc; updateScoreUI(); }
}
// ---- lobby: automatic doors + the secret bookshelf ----
let portalT = 0, warping = false, portalGo = false;
function lobbyTick(dt) {
  if (!mapInfo) return;
  for (const d of mapInfo.doors || []) {
    let near = Math.hypot(player.pos.x - d.c.x, player.pos.z - d.c.z) < 4.2;
    if (!near) for (const b of bots) if (b.alive && !b.dummy && Math.hypot(b.pos.x - d.c.x, b.pos.z - d.c.z) < 3.5) { near = true; break; }
    if (near !== d.open) { d.open = near; S.door(d.c, near); }
    const tg = near ? 1 : 0; if (d.k === tg) continue;
    d.k = near ? Math.min(1, d.k + dt * 3.2) : Math.max(0, d.k - dt * 2.2);
    const e = d.k * d.k * (3 - 2 * d.k); for (const p of d.panels) p.g.position.copy(p.base).addScaledVector(p.off, e);
  }
  const P = mapInfo.portal; if (!P || game.state !== 'lobby') { if (portalGo || $('useP').classList.contains('on')) { portalGo = false; $('useP').classList.remove('on'); } return; }
  const dd = Math.hypot(player.pos.x - P.c.x, player.pos.z - P.c.z);
  P.near = clamp((3.2 - dd) / 2, 0, 1);
  const close = dd < 2.4 && player.alive && !game.menuOpen && !warping;
  if (!close) portalGo = false;
  $('useP').classList.toggle('on', close && !portalGo);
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
function p2pStatus() { const P = net.pp; if (P) netStatus(`방 "${net.room}" · ${net.peers.size + 1}명 접속 중 — 친구가 같은 방 코드로 들어오면 자동으로 연결돼요`); }
function p2pSend(m) {
  const P = net.pp; if (!P || !P.send) return;
  const x = { ...m }; if ('to' in x) x.to = ppLabel(x.to); if ('by' in x) x.by = ppLabel(x.by);
  if (m.t === 'hit') { if (x.to) P.send(x, x.to); } else P.send(x);
}
async function p2pJoin(name, code) {
  const P = net.pp = { room: null, me: '', ids: new Map(), next: 0, send: null };
  netStatus('온라인 연결 준비 중…');
  let mod; try { mod = await import('./p2p.js'); } catch (e) { if (net.pp === P) net.pp = null; netStatus('온라인 기능을 불러오지 못했어요. 인터넷 연결을 확인하세요.'); return; }
  if (net.pp !== P) return;
  let room; try { room = mod.joinRoom({ appId: P2P_APP }, roomName(code)); } catch (e) { net.pp = null; netStatus('방 참가 실패: ' + (e && e.message || e)); return; }
  P.room = room;
  const act = room.makeAction('g');
  P.send = (m, target) => act.send(m, target ? { target } : undefined).catch(() => { });
  room.getSelf().then(s => { if (s) P.me = s.peerId; }).catch(() => { });
  room.onError && room.onError(e => console.warn('p2p', e && e.code, e && e.message));
  room.onPeerJoin(({ peerId }) => { if (net.pp === P) P.send({ t: 'hello', nm: player.name }, peerId); });
  room.onPeerLeave(({ peerId }) => { if (net.pp !== P) return; const id = P.ids.get(peerId); if (id) { P.ids.delete(peerId); netOn({ t: 'left', id }); } p2pStatus(); });
  act.onMessage((m, ctx) => {
    if (net.pp !== P || !m || typeof m !== 'object' || !ctx) return;
    const peerId = ctx.peerId; let id = P.ids.get(peerId);
    if (m.t === 'hello') { if (!id) { if (net.peers.size >= 9) return; id = ++P.next; P.ids.set(peerId, id); netOn({ t: 'join', id, name: String(m.nm || '플레이어').slice(0, 12) }); P.send({ t: 'hello', nm: player.name }, peerId); } p2pStatus(); return; }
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
  if (!id) { if (net.peers.size >= 9) return; id = ++R.next; R.ids.set(pe.peer, id); R.last.set(pe.peer, Math.max(0, ...[...(Array.isArray(pr.ev) ? pr.ev : []), ...(Array.isArray(pr.fx) ? pr.fx : [])].map(e => e && Number.isFinite(e.n) ? e.n : 0))); netOn({ t: 'join', id, name: String(pr.nm || '플레이어').slice(0, 12) }); }
  if (pr.st && typeof pr.st === 'object') netOn({ ...pr.st, t: 'st', id });
  let last = R.last.get(pe.peer) || 0; const evs = [...(Array.isArray(pr.ev) ? pr.ev : []), ...(Array.isArray(pr.fx) ? pr.fx : [])].filter(e => e && typeof e === 'object' && Number.isFinite(e.n)).sort((a, b) => a.n - b.n);
  for (const e of evs) { if (e.n <= last) continue; last = e.n; if (!['fire', 'boom', 'hit', 'died', 'chat'].includes(e.t)) continue; const m = { ...e, id }; if ('to' in e) m.to = rmId(e.to); if ('by' in e) m.by = rmId(e.by); try { netOn(m); } catch (err) { console.error(err); } }
  R.last.set(pe.peer, last);
}
async function roomJoin(name, code) {
  net.rm = { room: null, me: null, ids: new Map(), last: new Map(), next: 0, seq: 0, ev: [], fx: [], st: null, dirty: false, unsub: [] };
  const R = net.rm; netStatus('웹사이트 온라인 방에 연결 중…');
  let lobby = null; try { lobby = await window.claude.use('room'); } catch (e) { }
  if (net.rm !== R) return;
  if (!lobby) { net.rm = null; netStatus('이 화면에서는 실시간 방을 쓸 수 없어요. Claude에 로그인한 상태로, 공유받은 링크로 열어 주세요. (또는 아래 \'서버 주소\'에 직접 띄운 서버를 넣으세요)'); return; }
  let room; try { room = await lobby.join(roomName(code)); } catch (e) { if (net.rm === R) net.rm = null; netStatus('방 참가 실패: ' + (e && e.code || e)); return; }
  if (net.rm !== R) { room.leave(); return; }
  R.room = room; player.name = name; net.room = code; net.id = RM_ME; net.on = true; $('netLeave').hidden = false; $('netJoin').hidden = true;
  enterOnline(roomMap(code)); R.dirty = true; roomFlush();
  R.unsub.push(room.onPeers(ch => {
    if (net.rm !== R) return;
    for (const pe of ch.peers) if (pe.sameTab) R.me = pe.peer;
    for (const pe of ch.left) { const id = R.ids.get(pe.peer); if (id) { R.ids.delete(pe.peer); netOn({ t: 'left', id }); } }
    for (const pe of [...ch.joined, ...ch.updated]) roomPeer(pe);
    netStatus(`방 "${code}" · ${net.peers.size + 1}명 접속 중 (같은 방 코드를 입력한 친구와 함께 플레이)`);
  }, e => { if (net.rm === R) { netStatus('방 연결이 끊겼어요: ' + e.code); netClose(true); if (game.mode === 'online') enterFree('lobby'); } }));
  netStatus(`방 "${code}" 참가 완료 · 친구를 기다리는 중…`);
}
function netStatus(t) { const e = $('netStatus'); if (e) e.textContent = t; }
function netDefaultUrl() { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host; }
function netJoin() {
  if (net.ws || net.rm || net.pp) return;
  const name = ($('netName').value || '').trim().slice(0, 12) || '플레이어', room = ($('netRoom').value || '').trim().slice(0, 10) || 'public';
  try { localStorage.setItem('blitzduel_net', JSON.stringify({ url: $('netUrl').value, name, room })); } catch (e) { }
  if (!($('netUrl').value || '').trim()) {
    if (window.claude && typeof window.claude.use === 'function') { roomJoin(name, room); return; }
    // our own Node server answers /health: use its WebSocket relay; any other host (static site, file) goes peer-to-peer
    if (location.protocol === 'file:') { p2pJoin(name, room); return; }
    net.pp = { probing: true }; netStatus('연결 방식 확인 중…');
    fetch('/health', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '').then(h => { net.pp = null; if (String(h).trim() === 'ok') wsJoin(name, room, netDefaultUrl()); else p2pJoin(name, room); });
    return;
  }
  wsJoin(name, room, ($('netUrl').value || '').trim());
}
function wsJoin(name, room, url) {
  if (!/^wss?:\/\//.test(url) || /^wss?:\/\/(null)?$/.test(url)) { netStatus('서버 주소가 올바르지 않아요 (예: wss://my-server.onrender.com)'); return; }
  netStatus('연결 중… ' + url);
  let ws; try { ws = new WebSocket(url); } catch (e) { netStatus('연결 실패: ' + e.message); return; }
  net.ws = ws; player.name = name;
  ws.onopen = () => { netStatus('연결됨 · 방 참가 중…'); netSend({ t: 'join', room, name }); };
  ws.onerror = () => netStatus('서버에 연결할 수 없어요. 서버 주소와 서버 실행 여부를 확인하세요.');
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
function renderNetPlayers() { const e = $('netPlayers'); if (!e) return; e.innerHTML = net.on ? [`<span>● ${esc(player.name)} (나)</span>`, ...[...net.peers.values()].map(b => `<span>${esc(b.name)} · ${b.kills}킬</span>`)].join('') : ''; }
function setNetWeapon(b, id) {
  const w = byId[id]; if (!w || b.netW === id) return; b.netW = id;
  for (const h of b.held) if (h) b.arms.remove(h.root);
  const root = shop ? shop.stockClone(w.mBase.root) : w.mBase.root.clone(true);
  root.traverse(x => { x.frustumCulled = true; if (x.isMesh) { x.castShadow = false; x.receiveShadow = false; } });
  root.visible = true; b.arms.add(root);
  b.kit = [w, null, null, null]; b.held = [{ root, w }, null, null, null]; b.slot = 0; b.ammo = [w.mag, 0, 0, 0];
}
function enterOnline(mapIdx) {
  if (story.on) leaveStory();
  audioInit(); stopLoops(); clearWorldObjects(); removeAllBots(); net.peers.clear();
  game.menuOpen = false; $('menu').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('between').hidden = true; $('hud').hidden = false; game.paused = false;
  game.mode = 'online'; game.map = mapIdx; loadMap(mapIdx, arenaScale('online'));
  for (const p of mapInfo.pads || []) makePad(p, true);
  player.kills = 0; player.deaths = 0; game.target = 1e9; game.clock = 1e9; game.matchOver = false; game.winner = null; game.score = [0, 0]; game.teamKills = [0, 0];
  game.state = 'fight'; warmShaders(); respawnPlayer();
  message('온라인', `방 ${net.room} · ${MAP_INFO[mapIdx] ? MAP_INFO[mapIdx].name : ''}`, 2.2); lock();
}
function netOn(m) {
  if (m.t === 'welcome') {
    net.id = m.id; net.room = m.room; net.on = true; $('netLeave').hidden = false; $('netJoin').hidden = true;
    netStatus(`방 "${m.room}" 참가 완료 · ${m.players.length + 1}명`);
    enterOnline(m.map | 0);
    for (const p of m.players) addNetPeer(p.id, p.name);
    renderNetPlayers(); return;
  }
  if (m.t === 'full') { netStatus('방이 가득 찼어요 (최대 10명)'); netClose(true); return; }
  if (!net.on) return;
  if (m.t === 'join') { addNetPeer(m.id, m.name); return; }
  if (m.t === 'left') { const b = net.peers.get(m.id); if (b) addFeed(`<b>${esc(b.name)}</b><em>퇴장</em>`); removeNetPeer(m.id); return; }
  const b = net.peers.get(m.id); if (!b) return;
  if (m.t === 'st') {
    const p = m.p; if (!Array.isArray(p) || !p.every(Number.isFinite)) return;
    b.tp.set(p[0], p[1], p[2]); if (Array.isArray(m.v)) b.tv.set(+m.v[0] || 0, +m.v[1] || 0, +m.v[2] || 0);
    b.tyaw = +m.y || 0; b.tpitch = +m.pi || 0; if (m.w) setNetWeapon(b, m.w);
    b.hp = clamp(+m.hp || 0, 0, 100); b.inv = !!m.iv;
    if (m.a && !b.alive) { reviveBot(b); b.pos.copy(b.tp); b.prot = 0; }
    if (!m.a && b.alive && b.deathT === 0 && b.hp <= 0) { b.alive = false; }
    b.lastSt = now; return;
  }
  if (m.t === 'fire') {
    const a = m.a, c = m.b; if (!Array.isArray(a) || !Array.isArray(c)) return;
    const w = byId[m.w], from = new V3(+a[0], +a[1], +a[2]), to = new V3(+c[0], +c[1], +c[2]);
    if (!Number.isFinite(from.x + from.y + from.z + to.x + to.y + to.z)) return;
    tracer(from, to, w && w.tracer || 0xffd27a); if (w && w.snd) S.gun(w.snd, from, .9); b.fireFlash = .06; return;
  }
  if (m.t === 'chat') { chatAdd(b.name, String(m.m || '').slice(0, 120)); return; }
  if (m.t === 'boom') { const p = m.p; if (!Array.isArray(p) || !p.every(Number.isFinite)) return; const cfg = BLASTS[m.n] || ROCKET_BLAST; explode(new V3(p[0], p[1], p[2]), null, { ...cfg, owner: b, remote: true }); return; }
  if (m.t === 'hit') { if (m.to !== net.id) return; const d = clamp(+m.dmg || 0, 0, 200); hurtPlayer(d, b.pos.clone(), false, String(m.w || '').slice(0, 20), b); return; }
  if (m.t === 'died') {
    const killer = m.by === net.id ? player : net.peers.get(m.by) || null;
    if (b.alive || b.hp > 0) killBot(b, String(m.w || '').slice(0, 20), !!m.h, killer); else onKill(killer, b, String(m.w || ''), !!m.h);
    renderNetPlayers(); return;
  }
}
function updateNetBot(b, dt) {
  if (!b.alive) {
    b.deathT += dt; const k = Math.min(1, b.deathT / .5);
    b.g.rotation.x = -k * 1.45; b.g.position.y = b.pos.y + Math.sin(k * Math.PI) * .2 - k * .1;
    if (b.deathT > 2.5) b.g.visible = false; b.guardFx.visible = false; b.mf.visible = false; return;
  }
  const k = 1 - Math.exp(-14 * dt);
  if (b.pos.distanceTo(b.tp) > 6) b.pos.copy(b.tp); else b.pos.lerp(b.tp, k);
  b.vel.copy(b.tv); b.onGround = b.tv.y === 0;
  let dy = b.tyaw - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * k;
  b.aimPitch = b.tpitch; b.reflectT = 0; b.prot = 0; b.see = false; b.g.visible = !b.inv;
  b.fireFlash = Math.max(0, (b.fireFlash || 0) - dt);
  animateBotBody(b, dt);
}
function netTick(dt) {
  net.sendT -= dt; if (net.sendT > 0) return; net.sendT = 1 / 20;
  const w = cur();
  netSend({ t: 'st', p: [+player.pos.x.toFixed(2), +player.pos.y.toFixed(2), +player.pos.z.toFixed(2)], v: [+player.vel.x.toFixed(1), +player.vel.y.toFixed(1), +player.vel.z.toFixed(1)], y: +player.yaw.toFixed(3), pi: +player.pitch.toFixed(3), w: w ? w.id : '', hp: Math.round(player.hp), a: player.alive, iv: ADM.on && ADM.invis ? 1 : 0 });
}
if (!window.claude) netStatus('같은 방 코드를 입력한 친구들과 FFA로 싸워요 (최대 10명). 서버 주소는 비워 두세요.');
{ try { const s = JSON.parse(localStorage.getItem('blitzduel_net')); if (s) { $('netUrl').value = s.url || ''; $('netName').value = s.name || ''; $('netRoom').value = s.room || ''; } } catch (e) { } }
$('netJoin').addEventListener('click', netJoin);
$('netLeave').addEventListener('click', () => { netClose(); enterFree('lobby'); openMenu('online'); });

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
  if (!player.alive || !inPlay() || game.menuOpen || chatOpen || !$('admBox').hidden) return stop();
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

function npcLook(dt) { const n = mapInfo && mapInfo.npc; if (!n) return; const h = n.userData.head, dx = player.pos.x - n.position.x, dz = player.pos.z - n.position.z, d = Math.hypot(dx, dz); const want = d < 14 ? clamp(Math.atan2(dx, dz) - n.rotation.y, -1, 1) : 0; h.rotation.y += (want - h.rotation.y) * Math.min(1, dt * 6); }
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
    ['캐릭터 · 래핑 구경할게요', () => { closeNpc(true); shop.setTab('char'); openMenu('shop'); }],
    ['보관함 보여 줘요', () => { closeNpc(true); shop.setTab('inv'); openMenu('shop'); }],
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
  if (w) { const src = drop.vid && w.vars[drop.vid] ? w.vars[drop.vid].root : w.mBase.root; prize = shop.stockClone(src); prize.visible = true; prize.traverse(o => { o.visible = true; if (o.isMesh) o.castShadow = false; }); const pg = new THREE.Group(); pg.add(prize); prize.rotation.y = Math.PI / 2; prize.position.set(0, 0, 0); pg.scale.setScalar(.001); pg.position.y = .5; g.add(pg); prize = pg; }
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
function showCaseCard(d) {
  const el = $('caseCard'), col = shop.rcol(d.r);
  el.style.setProperty('--rc', col);
  el.innerHTML = `<small style="color:${col}">${shop.RARITY[d.r].name}</small><div class="sw" style="${shop.thumbCss(d.k)}"></div><b>${esc(d.title)}</b><span>${esc(d.sub)}</span><div class="row actions"><button class="big" id="ccEq">바로 장착</button><button class="ghost" id="ccOk">닫기</button>${shop.st.cases[d.kind] ? `<button class="ghost" id="ccMore">하나 더 열기 (${shop.st.cases[d.kind]})</button>` : ''}</div>`;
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

shop = createShop({ onOpenCase: k => openCaseFx(k), key: ACC.shopKey(), WD, byId, M, scene, burst, puff, worldFlash, S, addFeed, hint, $, setModel: setWeaponModel, thumb: k => thumbs[k] });
loadMap(LOBBY_MAP);
thumbs = makeThumbs();
setQualMode(qual.mode);
enterFree('lobby');
warmViewmodels(); warmShaders();
openMenu('match');
window.__bd = { dev: { blocked: (x, z) => !!overlapAny(x, 0.3, z, .4, 1.4), applyLoadout, startRound, enterFree, maps, enterLoadout, openMenu, closeMenu, setMap: i => loadMap(i), get mapInfo() { return mapInfo; } }, vmRoot, vmCam, camera, game, player, wc, WD, byId, bots, equip, startMatch, input, S, loadout, readyUp, t: () => now, get kit() { return kit; }, projs, areas, pads, net, get shop() { return shop; }, ADM, story, enterStory, STAGES, freezeEnt, closeNpc, get mapInfo() { return mapInfo; } };
requestAnimationFrame(frame);
