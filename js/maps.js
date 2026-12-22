// Arena maps: themed geometry + collision boxes
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);

export const MAP_INFO = [
  { name: '선셋 기지', desc: '중앙 단상과 양쪽 망루가 있는 기본 아레나', color: '#ff7a3d' },
  { name: '컨테이너 야드', desc: '컨테이너 미로 · 근중거리 엄폐 싸움', color: '#2f6fb5' },
  { name: '고대 정원', desc: '돌기둥, 생울타리, 계단식 제단', color: '#6f9a4a' },
  { name: '모놀리스 광장', desc: '탁 트인 광장 · 거대한 석판 엄폐 · 점프패드', color: '#9a6fa8' },
  { name: '사막 유적', desc: '모래 언덕 위 계단 피라미드 · 오벨리스크 · 고원 싸움', color: '#d59a62' },
  { name: '설원 전초기지', desc: '눈 덮인 오두막 · 얼음 블록 · 감시탑', color: '#8fd3ff' },
];
export const LOBBY_MAP = 6, PRACTICE_MAP = 6;
// seeded random for anything solid, so every player in an online room gets the very same map
const seeded = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export function createMaps({ scene, renderer, sky, sun, hemi }) {
  const group = new THREE.Group(); scene.add(group);
  const solids = [];
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const texCache = {}, matCache = {};
  function canvasTex(draw) {
    const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d'), 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
  }
  function noise(g, s, n = 2200, a = .06) { for (let i = 0; i < n; i++) { const v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rand(.02, a)})`; g.fillRect(Math.random() * s, Math.random() * s, rand(1, 3), rand(1, 3)); } }
  const TEX = {
    grid: (base, line, sub, stripe) => canvasTex((g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s); noise(g, s);
      g.strokeStyle = sub; g.lineWidth = 2;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * s / 4, 0); g.lineTo(i * s / 4, s); g.moveTo(0, i * s / 4); g.lineTo(s, i * s / 4); g.stroke(); }
      if (stripe) { g.fillStyle = stripe; g.fillRect(0, s * .44, s, s * .12); }
      g.strokeStyle = line; g.lineWidth = 8; g.strokeRect(0, 0, s, s);
    }),
    container: (base, dark) => canvasTex((g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s); noise(g, s, 1500, .08);
      for (let i = 0; i < 8; i++) { const x = i * s / 8; g.fillStyle = dark; g.fillRect(x + 4, 0, 10, s); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 14, 0, 3, s); }
      g.fillStyle = dark; g.fillRect(0, 0, s, 14); g.fillRect(0, s - 14, s, 14);
      g.fillStyle = 'rgba(80,40,20,.25)'; for (let i = 0; i < 30; i++) g.fillRect(Math.random() * s, Math.random() * s, rand(2, 6), rand(6, 30));
    }),
    stone: (base, mortar) => canvasTex((g, s) => {
      g.fillStyle = mortar; g.fillRect(0, 0, s, s);
      const rows = 4, h = s / rows;
      for (let r = 0; r < rows; r++) { const off = r % 2 ? s / 4 : 0; for (let c = -1; c < 3; c++) { const x = c * s / 2 + off; const l = rand(-12, 12); g.fillStyle = shade(base, l); g.fillRect(x + 3, r * h + 3, s / 2 - 6, h - 6); } }
      noise(g, s, 2600, .09);
    }),
    hedge: () => canvasTex((g, s) => { g.fillStyle = '#2f5a2a'; g.fillRect(0, 0, s, s); for (let i = 0; i < 1600; i++) { g.fillStyle = `hsl(${rand(95, 125)},${rand(35, 55)}%,${rand(18, 38)}%)`; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, rand(2, 6), 0, 7); g.fill(); } }),
    windows: () => canvasTex((g, s) => { g.fillStyle = '#20252e'; g.fillRect(0, 0, s, s); for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) { g.fillStyle = Math.random() < .35 ? `hsl(${rand(35, 50)},80%,${rand(55, 75)}%)` : '#2d3440'; g.fillRect(8 + x * 41, 6 + y * 31, 26, 18); } }),
    sandGrain: () => canvasTex((g, s) => { g.fillStyle = '#e2c38c'; g.fillRect(0, 0, s, s); for (let i = 0; i < 4200; i++) { g.fillStyle = `hsl(${rand(32, 42)},${rand(40, 60)}%,${rand(58, 78)}%)`; g.fillRect(Math.random() * s, Math.random() * s, rand(1, 2.5), rand(1, 2.5)); } g.strokeStyle = 'rgba(150,110,60,.18)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); const y = rand(0, s); g.moveTo(0, y); g.bezierCurveTo(s * .3, y + rand(-20, 20), s * .7, y + rand(-20, 20), s, y); g.stroke(); } }),
    snowGround: () => canvasTex((g, s) => { g.fillStyle = '#eef3f8'; g.fillRect(0, 0, s, s); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rand(150, 200)},${rand(180, 215)},${rand(215, 240)},${rand(.08, .25)})`; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, rand(1, 4), 0, 7); g.fill(); } }),
    planks: (base) => canvasTex((g, s) => { g.fillStyle = base; g.fillRect(0, 0, s, s); for (let y = 0; y < 8; y++) { g.fillStyle = shade(base, rand(-18, 14)); g.fillRect(0, y * s / 8 + 2, s, s / 8 - 4); g.fillStyle = 'rgba(40,20,5,.35)'; g.fillRect(rand(0, s), y * s / 8 + 6, 3, s / 8 - 12); } noise(g, s, 1800, .08); }),
    ice: () => canvasTex((g, s) => { const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#bfe8ff'); gr.addColorStop(1, '#8fc8ea'); g.fillStyle = gr; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; for (let i = 0; i < 14; i++) { g.beginPath(); let x = rand(0, s), y = rand(0, s); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rand(-40, 40); y += rand(-40, 40); g.lineTo(x, y); } g.stroke(); } }),
    grass: () => canvasTex((g, s) => { g.fillStyle = '#6a9446'; g.fillRect(0, 0, s, s); for (let i = 0; i < 3000; i++) { g.fillStyle = `hsl(${rand(80, 110)},${rand(35, 55)}%,${rand(30, 48)}%)`; g.fillRect(Math.random() * s, Math.random() * s, 2, rand(3, 7)); } g.strokeStyle = 'rgba(40,60,20,.25)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s); }),
  };
  function shade(hex, l) { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + l / 255))); return '#' + c.getHexString(); }
  const MATDEF = {
    wall: () => TEX.grid('#e9dcc6', '#c9b89c', '#ddcfb6'), wall2: () => TEX.grid('#ff7a3d', '#d4561f', '#f36f33'),
    plat: () => TEX.grid('#5c6a7d', '#3f4a59', '#556274'), crate: () => TEX.grid('#2aa99a', '#1b7b70', '#26998b', '#1f8a7e'),
    low: () => TEX.grid('#f2c14e', '#c99a2e', '#e8b744', '#2b2b2b'), dark: () => TEX.grid('#3b3f49', '#2a2d34', '#353841'),
    conRed: () => TEX.container('#b8382c', 'rgba(60,10,5,.35)'), conBlue: () => TEX.container('#2f6fb5', 'rgba(5,20,60,.35)'),
    conGreen: () => TEX.container('#3f8a52', 'rgba(5,40,15,.35)'), conYellow: () => TEX.container('#e0a62a', 'rgba(70,40,0,.35)'),
    stone: () => TEX.stone('#b9b2a4', '#7d776c'), stoneDark: () => TEX.stone('#8a8378', '#5a554d'), sand: () => TEX.stone('#e0c48e', '#a88f60'),
    hedge: () => TEX.hedge(),
    fConcrete: () => TEX.grid('#7a8494', '#5c6575', '#717b8b'), fAsphalt: () => TEX.grid('#5d636b', '#4a4f56', '#565c64', null), fGrass: () => TEX.grass(),
    fLobby: () => TEX.grid('#2a3140', '#8fa3c4', '#323a4b'), lobbyWall: () => TEX.grid('#d9dee8', '#aab3c4', '#cfd5e0'), metal: () => TEX.grid('#6d7480', '#4b515b', '#646b77'),
    rust: () => TEX.container('#7a4a32', 'rgba(40,15,5,.4)'), windows: () => TEX.windows(),
    fSand: () => TEX.sandGrain(), sandBrick: () => TEX.stone('#d8b27a', '#a07c4c'), fSnow: () => TEX.snowGround(), snowWall: () => TEX.stone('#f1f5f9', '#c6d3df'),
    ice: () => TEX.ice(), wood: () => TEX.planks('#8a5a36'), woodDark: () => TEX.planks('#5a3a24'), baseWall: () => TEX.grid('#6a7488', '#8a95ab', '#717c91'), baseFloor: () => TEX.grid('#3a4252', '#5a6680', '#414a5c'),
  };
  const ROUGH = { fSand: .95, sandBrick: .9, fSnow: .7, snowWall: .8, ice: .12, wood: .85, woodDark: .85, baseWall: .5, baseFloor: .35, hedge: 1, stone: .88, stoneDark: .88, sand: .9, crate: .62, low: .55, wall2: .6, plat: .5, dark: .55, metal: .4, rust: .7, lobbyWall: .45, conRed: .5, conBlue: .5, conGreen: .5, conYellow: .5 };
  const METAL = { baseWall: .2, metal: .6, plat: .25, conRed: .35, conBlue: .35, conGreen: .35, conYellow: .35, rust: .3, dark: .15 };
  function mat(k) {
    if (!matCache[k]) {
      const map = MATDEF[k]();
      const m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: k === 'hedge' || k.startsWith('stone') || k === 'sand' || k === 'sandBrick' ? 2.5 : 1, roughness: ROUGH[k] ?? .7, metalness: METAL[k] ?? 0 });
      if (k === 'ice') { m.transparent = true; m.opacity = .88; }
      if (k === 'windows') { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = map; m.emissiveIntensity = .55; }
      m.envMapIntensity = .7; matCache[k] = m;
    }
    return matCache[k];
  }
  const solid = (c, extra = {}) => Object.assign(new THREE.MeshStandardMaterial({ color: c, roughness: .5, metalness: .2 }), extra);
  const MS = {
    trim: solid(0x2a2e36, { roughness: .4, metalness: .5 }), steel: solid(0x9aa3ae, { roughness: .28, metalness: .85 }), black: solid(0x15171b, { roughness: .45, metalness: .5 }),
    lampOn: new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffe2a8, emissiveIntensity: 2.2 }), glowT: new THREE.MeshBasicMaterial({ color: 0x2de2c9 }), glowO: new THREE.MeshBasicMaterial({ color: 0xff5a1f }),
    bark: solid(0x5a3b24, { roughness: .95, metalness: 0 }), leaf: solid(0x3f7a34, { roughness: .9, metalness: 0 }), leaf2: solid(0x5d9443, { roughness: .9, metalness: 0 }),
    flower: solid(0xe05a7a, { roughness: .8, metalness: 0 }), city: solid(0x5d6776, { roughness: .9, metalness: 0 }), mount: solid(0x7d8b74, { roughness: 1, metalness: 0 }), snow: solid(0xf0f3f5, { roughness: .8, metalness: 0 }),
    barrelR: solid(0xb33a2a, { roughness: .45, metalness: .45 }), barrelB: solid(0x2f5f9a, { roughness: .45, metalness: .45 }), barrelY: solid(0xd9a42a, { roughness: .45, metalness: .45 }),
    pallet: solid(0x9b7650, { roughness: .9, metalness: 0 }), sea: solid(0x1f4f74, { roughness: .15, metalness: .3 }), cliff: solid(0xc48a55, { roughness: 1, metalness: 0, flatShading: true }), snowRock: solid(0x9aa7b4, { roughness: 1, metalness: 0, flatShading: true }),
    pineLeaf: solid(0x2f5d3a, { roughness: .95, metalness: 0, flatShading: true }), palmBark: solid(0x8a6a44, { roughness: .95, metalness: 0 }), palmLeaf: solid(0x4f8a3a, { roughness: .9, metalness: 0, side: THREE.DoubleSide }),
    sandstone: solid(0xd9b27a, { roughness: .95, metalness: 0, flatShading: true }), neonP: new THREE.MeshBasicMaterial({ color: 0xff4fd8 }), neonC: new THREE.MeshBasicMaterial({ color: 0x46e8ff }), glass: new THREE.MeshPhysicalMaterial({ color: 0x9fc6e8, roughness: .05, metalness: 0, transmission: 0, transparent: true, opacity: .35, clearcoat: 1 }),
    marble: new THREE.MeshPhysicalMaterial({ color: 0xe8e6e1, roughness: .18, metalness: 0, clearcoat: .8, clearcoatRoughness: .1 }), gold: solid(0xd8a84a, { roughness: .22, metalness: 1 }),
    paintT: new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    paintO: new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: .28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    paintW: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  for (const k in MS) if (MS[k].isMeshStandardMaterial) MS[k].envMapIntensity = .8;
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const cloudTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 40; i++) { const x = rand(40, 216), y = rand(40, 90), r = rand(18, 42); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  function worldBox(w, h, d, tile) {
    const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
    return g;
  }
  // Arena scale: 3v3+ and online rooms play on the same motif stretched out (SX across the floor, tall pieces grow
  // by TV); low cover, steps and anything you jump on keep their real height. Decoration keeps its own size.
  let SX = 1, TV = 1;
  const tallH = (y, h) => (y === 0 && h >= 4.5 ? h * TV : h);
  function addBox(x, y, z, w, h, d, k, tile = 2) {
    x *= SX; z *= SX; w *= SX; d *= SX; h = tallH(y, h);
    const m = new THREE.Mesh(worldBox(w, h, d, k.startsWith('con') ? 2.6 : tile), mat(k));
    m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; group.add(m);
    solids.push({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2) });
    return m;
  }
  const unscaled = fn => { const a = SX, b = TV; SX = TV = 1; try { return fn(); } finally { SX = a; TV = b; } };
  const sym = (x, y, z, w, h, d, k) => { addBox(x, y, z, w, h, d, k); addBox(-x, y, -z, w, h, d, k); };
  const collide = (x, y, z, w, h, d) => { x *= SX; z *= SX; w *= SX; d *= SX; solids.push({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2) }); };
  function mesh(geo, m, x, y, z, shadow = true) { const o = new THREE.Mesh(geo, m); o.position.set(x * SX, y, z * SX); o.castShadow = shadow; o.receiveShadow = true; group.add(o); return o; }
  const dbox = (x, y, z, w, h, d, m, shadow = true) => mesh(new THREE.BoxGeometry(w * SX, h, d * SX), m, x, y + h / 2, z, shadow);
  // decoration that keeps its real size wherever the scaled layout puts it
  const at = (x, z, fn) => { const X = x * SX, Z = z * SX; return unscaled(() => fn(X, Z)); };
  function barrel(x, z, m = MS.barrelR) {
    at(x, z, (x, z) => {
      const g = new THREE.CylinderGeometry(.38, .38, 1.1, 20); mesh(g, m, x, .55, z);
      for (const y of [.22, .88]) mesh(new THREE.TorusGeometry(.385, .02, 6, 24), MS.trim, x, y, z, false).rotation.x = Math.PI / 2;
      mesh(new THREE.CylinderGeometry(.3, .3, .02, 16), MS.trim, x, 1.105, z, false); collide(x, 0, z, .76, 1.1, .76);
    });
  }
  const symBarrel = (x, z, m) => { barrel(x, z, m); barrel(-x, -z, m); };
  function lamp(x, z, h = 4.2, rot = 0) {
    at(x, z, (x, z) => {
      mesh(new THREE.CylinderGeometry(.07, .1, h, 10), MS.trim, x, h / 2, z); collide(x, 0, z, .22, h, .22);
      const arm = dbox(x + Math.sin(rot) * .35, h - .08, z + Math.cos(rot) * .35, .08, .08, .8, MS.trim, false); arm.rotation.y = rot;
      const hx = x + Math.sin(rot) * .7, hz = z + Math.cos(rot) * .7;
      dbox(hx, h - .25, hz, .34, .14, .5, MS.black, false).rotation.y = rot; dbox(hx, h - .28, hz, .26, .04, .4, MS.lampOn, false).rotation.y = rot;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 })); sp.scale.set(1.6, 1.6, 1); sp.position.set(hx, h - .35, hz); group.add(sp);
    });
  }
  function tree(x, z, s = 1) {
    at(x, z, (x, z) => {
      mesh(new THREE.CylinderGeometry(.16 * s, .24 * s, 2.4 * s, 10), MS.bark, x, 1.2 * s, z); collide(x, 0, z, .5 * s, 2.4 * s, .5 * s);
      for (let i = 0; i < 5; i++) { const r = rand(.9, 1.4) * s; const o = mesh(new THREE.IcosahedronGeometry(r, 1), i % 2 ? MS.leaf : MS.leaf2, x + rand(-.7, .7) * s, (2.6 + rand(0, 1.2)) * s, z + rand(-.7, .7) * s); o.rotation.set(rand(0, 3), rand(0, 3), 0); }
    });
  }
  function pine(x, z, s = 1, snow = false) {
    at(x, z, (x, z) => {
      mesh(new THREE.CylinderGeometry(.14 * s, .2 * s, 1.6 * s, 8), MS.bark, x, .8 * s, z); collide(x, 0, z, .5 * s, 3 * s, .5 * s);
      for (let i = 0; i < 3; i++) { const r = (1.5 - i * .38) * s, y = (1.6 + i * 1.05) * s; mesh(new THREE.ConeGeometry(r, 1.7 * s, 8), MS.pineLeaf, x, y + .6 * s, z); if (snow) mesh(new THREE.ConeGeometry(r * .62, .6 * s, 8), MS.snow, x, y + 1.2 * s, z, false); }
    });
  }
  function palm(x, z, s = 1) {
    at(x, z, (x, z) => {
      let px = x, py = 0, pz = z; const lean = rand(0, 6.28), lx = Math.cos(lean) * .12 * s, lz = Math.sin(lean) * .12 * s;
      for (let i = 0; i < 7; i++) { mesh(new THREE.CylinderGeometry(.15 * s, .19 * s, .75 * s, 8), MS.palmBark, px, py + .37 * s, pz); px += lx * (i / 3); pz += lz * (i / 3); py += .72 * s; }
      collide(x, 0, z, .5 * s, 3 * s, .5 * s);
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + rand(-.2, .2); const f = mesh(new THREE.BoxGeometry(2.6 * s, .05, .55 * s), MS.palmLeaf, px + Math.cos(a) * 1.1 * s, py - .25 * s, pz + Math.sin(a) * 1.1 * s, false); f.rotation.y = -a; f.rotation.z = -.45; }
    });
  }
  function pipeRun(x1, z1, x2, z2, y, r = .12, m = MS.steel) {
    const a = new V3(x1 * SX, y, z1 * SX), b = new V3(x2 * SX, y, z2 * SX), L = a.distanceTo(b);
    unscaled(() => {
      const o = mesh(new THREE.CylinderGeometry(r, r, L, 12), m, (a.x + b.x) / 2, y, (a.z + b.z) / 2, false);
      o.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
      for (let t = 0; t <= L; t += 4) { const p = a.clone().lerp(b, t / L); mesh(new THREE.CylinderGeometry(r * 1.4, r * 1.4, .1, 12), MS.trim, p.x, p.y, p.z, false).quaternion.copy(o.quaternion); }
    });
  }
  function trim(half = 31, hgt = 8) {
    const H = hgt * TV;
    for (const [x, z, w, d] of [[0, -half + .05, 2 * half, .3], [0, half - .05, 2 * half, .3], [-half + .05, 0, .3, 2 * half], [half - .05, 0, .3, 2 * half]]) {
      dbox(x, 0, z, w, .45, d, MS.trim, false); dbox(x, H - .3, z, w, .3, d, MS.trim, false);
    }
    for (let t = -half + 6; t < half - 2; t += 8) for (const [x, z, w, d] of [[t, -half + .15, .5, .5], [t, half - .15, .5, .5], [-half + .15, t, .5, .5], [half - .15, t, .5, .5]]) dbox(x, 0, z, w, H, d, MS.trim, false);
  }
  function skylineCity(r0 = 48) {
    for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2 + rand(-.05, .05), r = r0 + rand(0, 40), w = rand(6, 14), h = rand(14, 48); const o = mesh(new THREE.BoxGeometry(w, h, w), i % 3 ? mat('windows') : MS.city, Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r, false); o.rotation.y = rand(0, 3); o.material.map && (o.material.map.repeat.set(1, h / 14)); }
  }
  function skylineMountains() {
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + rand(-.1, .1), r = rand(80, 120), h = rand(25, 60), w = rand(25, 45); mesh(new THREE.ConeGeometry(w, h, 7), MS.mount, Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r, false); if (h > 45) mesh(new THREE.ConeGeometry(w * .28, h * .28, 7), MS.snow, Math.cos(a) * r, h - 2 - h * .14 + .1, Math.sin(a) * r, false); }
    for (let i = 0; i < 40; i++) { const a = rand(0, Math.PI * 2), r = rand(38, 60); const o = mesh(new THREE.ConeGeometry(rand(1.5, 2.6), rand(5, 9), 8), MS.leaf, Math.cos(a) * r, 3, Math.sin(a) * r, false); }
  }
  function clouds(n = 14, y = 70) { for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: rand(.5, .9) })); const a = rand(0, 6.28), r = rand(60, 160); sp.position.set(Math.cos(a) * r, y + rand(-15, 25), Math.sin(a) * r); const sc = rand(40, 80); sp.scale.set(sc, sc / 2, 1); group.add(sp); } }
  function paint(x, z, w, d, m) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w * SX, d * SX), m); o.rotation.x = -Math.PI / 2; o.position.set(x * SX, .012, z * SX); group.add(o); return o; }
  function spawnZones() { paint(0, 27.5, 20, 5, MS.paintT); paint(0, -27.5, 20, 5, MS.paintO); }
  function textTex(text, sub, color, w = 512, h = 160) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = 'rgba(10,13,19,.72)'; g.beginPath(); g.roundRect ? g.roundRect(4, 4, w - 8, h - 8, 22) : g.rect(4, 4, w - 8, h - 8); g.fill();
    g.fillStyle = color; g.fillRect(4, h - 14, w - 8, 10);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `900 ${sub ? 64 : 76}px "Noto Sans KR",sans-serif`; g.fillText(text, w / 2, sub ? 82 : 104);
    if (sub) { g.fillStyle = '#c6ccd6'; g.font = '700 32px "Noto Sans KR",sans-serif'; g.fillText(sub, w / 2, 128); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function label(text, sub, color, x, y, z, sc = 2.6) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(text, sub, color), transparent: true, depthWrite: false })); sp.scale.set(sc, sc * 160 / 512, 1); sp.position.set(x, y, z); group.add(sp); return sp; }
  function floorText(text, x, z, sc = 3, color = '#ffffff') { const m = new THREE.MeshBasicMaterial({ map: textTex(text, '', color), transparent: true, depthWrite: false, opacity: .8, polygonOffset: true, polygonOffsetFactor: -2 }); const o = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc * 160 / 512), m); o.rotation.x = -Math.PI / 2; o.position.set(x, .015, z); group.add(o); }
  const anims = [];
  function padZone(x, z, color, text, sub, kind, zones) {
    const col = new THREE.Color(color);
    mesh(new THREE.CylinderGeometry(1.6, 1.75, .1, 40), MS.trim, x, .05, z, false);
    const disc = mesh(new THREE.CylinderGeometry(1.35, 1.35, .02, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .55 }), x, .11, z, false);
    const ring = mesh(new THREE.TorusGeometry(1.5, .04, 8, 48), new THREE.MeshBasicMaterial({ color: col }), x, .12, z, false); ring.rotation.x = Math.PI / 2;
    const beam = mesh(new THREE.CylinderGeometry(1.3, 1.4, 4, 32, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .12, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), x, 2.1, z, false);
    const lb = label(text, sub, color, x, 3.3, z, 3.2);
    anims.push(t => { beam.material.opacity = .09 + Math.sin(t * 2.4 + x) * .05; disc.material.opacity = .45 + Math.sin(t * 3 + x) * .15; lb.position.y = 3.3 + Math.sin(t * 1.6 + x) * .08; ring.scale.setScalar(1 + Math.sin(t * 3) * .02); });
    zones.push({ kind, p: new V3(x, 0, z), r: 1.5 });
  }
  function floorAndWalls(fk, wk) {
    const tex = mat(fk).map.clone(); tex.needsUpdate = true; tex.repeat.set(32 * SX, 32 * SX);
    const fm = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1, roughness: fk === 'fGrass' || fk === 'fSand' ? .95 : fk === 'fSnow' ? .75 : .58, metalness: fk === 'fGrass' || fk === 'fSand' || fk === 'fSnow' ? 0 : .05 }); fm.envMapIntensity = fk === 'fGrass' || fk === 'fSand' ? .3 : .75;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(64 * SX, 64 * SX), fm); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; group.add(fl);
    addBox(0, 0, -32, 66, 8, 2, wk); addBox(0, 0, 32, 66, 8, 2, wk); addBox(-32, 0, 0, 2, 8, 62, wk); addBox(32, 0, 0, 2, 8, 62, wk);
  }
  // rugged boundary: rock / ice / hedge / container chunks laid over the flat perimeter wall (looks only, the wall still collides)
  function ragged(kind, rng) {
    const H = 31 * SX, n = Math.round(30 * SX);
    for (let side = 0; side < 4; side++) for (let i = 0; i < n; i++) {
      const t = -H + (i + .5) / n * 2 * H, out = H + 1 + rng() * 1.5;
      const x = side < 2 ? t : (side === 2 ? -out : out), z = side < 2 ? (side === 0 ? -out : out) : t;
      let o;
      if (kind === 'rock' || kind === 'snowrock') {
        const w = 3 + rng() * 4, h = (7 + rng() * 7) * TV; o = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), kind === 'rock' ? MS.cliff : MS.snowRock); o.scale.set(w * .8, h * .62, w * .7); o.position.set(x, h * .3, z); o.rotation.set(rng() * .5, rng() * 6.28, rng() * .4);
        if (kind === 'snowrock' && rng() < .6) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), MS.snow); c.scale.set(w * .62, h * .18, w * .55); c.position.set(x, h * .62 + .3, z); group.add(c); }
      } else if (kind === 'hedge') {
        const h = 8.4 * TV + rng() * 1.2; o = new THREE.Mesh(new THREE.BoxGeometry(side < 2 ? 2 * H / n + .3 : 3.2, h, side < 2 ? 3.2 : 2 * H / n + .3), mat('hedge')); o.position.set(x, h / 2, z);
      } else if (kind === 'containers') {
        if (i % 3) continue; const len = 2 * H / n * 3; const lv = 2 + (rng() < .5 ? 1 : 0);
        for (let k = 0; k < lv; k++) { const c = new THREE.Mesh(worldBox(side < 2 ? len - .2 : 2.6, 2.6, side < 2 ? 2.6 : len - .2, 2.6), mat(['conRed', 'conBlue', 'conGreen', 'conYellow'][(rng() * 4) | 0])); c.position.set(x + (side < 2 ? (i + 1.5) / n * 0 : 0), 1.3 + k * 2.6, z); c.castShadow = true; group.add(c); }
        continue;
      }
      if (o) { o.castShadow = true; o.receiveShadow = true; group.add(o); }
    }
  }
  // fills the extra room of a scaled-up arena with cover of the map's own kind, mirrored so both sides stay fair
  let fTV = 1;
  function fillCover(pieces, rng) {
    if (SX < 1.15) return; fTV = TV;
    const H = 31 * SX, step = 7.5, near = (x, z, r) => solids.some(s => x > s.min.x - r && x < s.max.x + r && z > s.min.z - r && z < s.max.z + r && s.min.y < 2.5);
    for (let z = 3; z < H - 7; z += step) for (let x = -H + 5; x < H - 5; x += step) {
      const jx = x + (rng() - .5) * 3, jz = z + (rng() - .5) * 3; if (Math.hypot(jx, jz) < 7) continue;
      if (rng() > .62 || near(jx, jz, 3.4) || near(-jx, -jz, 3.4)) continue;
      const f = pieces[(rng() * pieces.length) | 0], rot = rng() < .5;
      unscaled(() => { f(jx, jz, rot, rng); f(-jx, -jz, rot, rng); });
    }
  }
  const MAPS = [
    { theme: { sky: [0x2f6fd6, 0xb7dcf7, 0xe9cfae], fog: [0xc9dcee, 70, 190], sun: [0xfff0d8, 2.6, 28, 46, 18], hemi: [0xd6e8ff, 0x7a6450, .85] },
      build(info, rng) {
        floorAndWalls('fConcrete', 'wall'); trim(); spawnZones(); skylineCity(); clouds();
        lamp(-29, -29, 5, Math.PI / 4); lamp(29, 29, 5, -Math.PI * .75); lamp(29, -29, 5, -Math.PI / 4); lamp(-29, 29, 5, Math.PI * .75);
        symBarrel(-27, 14, MS.barrelR); symBarrel(-26.1, 14.6, MS.barrelR); symBarrel(-27, 15.4, MS.barrelY); symBarrel(10, -26, MS.barrelB); symBarrel(10.9, -26.5, MS.barrelB);
        pipeRun(-30.6, -24, -30.6, 24, 5.6); pipeRun(30.6, -24, 30.6, 24, 5.6); pipeRun(-30.4, -24, -30.4, 24, 5.2, .07, MS.barrelY);
        dbox(0, 1.5, 0, 8.2, .08, 8.2, MS.trim, false); for (const [x, z] of [[3.6, 3.6], [-3.6, 3.6], [3.6, -3.6], [-3.6, -3.6]]) dbox(x, 1.58, z, .25, .06, .25, MS.glowO, false);
        addBox(0, 0, 0, 8, 1.5, 8, 'plat');
        sym(0, 0, 4.5, 3, 1, 1, 'plat'); sym(0, 0, 5.5, 3, .5, 1, 'plat'); sym(4.5, 0, 0, 1, 1, 3, 'plat'); sym(5.5, 0, 0, 1, .5, 3, 'plat');
        sym(-9, 0, 9, 6, 3, 1, 'wall2'); sym(10, 0, 12, 1, 3, 5, 'wall2'); sym(-20, 0, 6, 1, 3.4, 10, 'dark');
        sym(-4, 0, 14, 2, 2, 2, 'crate'); sym(-2.4, 0, 14.6, 1.2, 1.2, 1.2, 'crate');
        sym(10, 0, 2, .6, 1.1, 6, 'low'); sym(-6, 0, 24, 5, 1.1, .6, 'low'); sym(0, 0, 16, 4, 1.1, .6, 'low');
        sym(-14, 0, -3, 2, 6, 2, 'dark'); sym(20, 0, -10, 2, 6, 2, 'dark');
        sym(23, 0, 22, 6, 3, 6, 'plat'); for (let i = 0; i < 5; i++) sym(23, 0, 18.5 - i, 3, 2.5 - i * .5, 1, 'plat');
        // tall cover: sightline breakers you can't peek over
        sym(-13, 0, -14, 2.4, 7, 5, 'dark'); sym(17, 0, 5, 5, 6, 1.2, 'wall2');
        fillCover([(x, z, r) => addBox(x, 0, z, r ? .6 : 4, 1.1, r ? 4 : .6, 'low'), (x, z) => { addBox(x, 0, z, 2, 2, 2, 'crate'); addBox(x + 1.6, 0, z + .5, 1.2, 1.2, 1.2, 'crate'); },
          (x, z, r) => addBox(x, 0, z, r ? 1 : 5, 3, r ? 5 : 1, 'wall2'), (x, z) => addBox(x, 0, z, 2.2, 6 * fTV, 2.2, 'dark'), (x, z, r) => { addBox(x, 0, z, 5, 2.5, 5, 'plat'); for (let i = 0; i < 3; i++) addBox(x + (r ? 3 + i : 0), 0, z + (r ? 0 : 3 + i), r ? 1 : 2.5, 1.9 - i * .6, r ? 2.5 : 1, 'plat'); }], rng);
      } },
    { theme: { sky: [0x4a6d8c, 0xc9d6df, 0xa9b3b8], fog: [0xbfcbd4, 50, 150], sun: [0xfff5e8, 2.1, -22, 44, 26], hemi: [0xdfe8f0, 0x5d6266, 1.0] },
      build(info, rng) {
        floorAndWalls('fAsphalt', 'dark'); trim(); spawnZones(); skylineCity(52); clouds(10, 80);
        lamp(-29, 0, 6, Math.PI / 2); lamp(29, 0, 6, -Math.PI / 2); lamp(0, -29, 6, 0); lamp(0, 29, 6, Math.PI);
        // gantry crane silhouettes outside the yard
        for (const sx of [-1, 1]) { for (const zz of [-10, 10]) dbox(sx * 40, 0, zz, 1.2, 22, 1.2, MS.barrelY); dbox(sx * 40, 22, 0, 1.4, 1.4, 22, MS.barrelY); dbox(sx * 37, 18, 0, 8, 1, 1, MS.barrelY); }
        symBarrel(-5, 26.5, MS.barrelB); symBarrel(-4.2, 27.2, MS.barrelB); symBarrel(20, -14, MS.barrelR); symBarrel(-28, -22, MS.barrelY);
        for (const [x, z] of [[11, 17], [-12, 26], [27, -2]]) { sym(x, 0, z, 1.4, .25, 1.2, 'crate'); dbox(x, .25, z, 1.3, .5, 1.1, MS.pallet); dbox(-x, .25, -z, 1.3, .5, 1.1, MS.pallet); collide(x, 0, z, 1.3, .75, 1.1); collide(-x, 0, -z, 1.3, .75, 1.1); }
        paint(0, 0, 64, .25, MS.paintW).position.x = 0; paint(0, 12, .25, 30, MS.paintW); paint(0, -12, .25, 30, MS.paintW);
        addBox(0, 0, 0, 5, 2, 5, 'plat'); sym(0, 0, 3, 2.4, 1.5, 1, 'plat'); sym(0, 0, 4, 2.4, 1, 1, 'plat'); sym(0, 0, 5, 2.4, .5, 1, 'plat');
        sym(-8, 0, 20, 6, 2.6, 2.5, 'conRed'); sym(8, 0, 14, 2.5, 2.6, 6, 'conBlue');
        sym(-16, 0, 10, 6, 2.6, 2.5, 'conGreen'); sym(-16, 2.6, 10, 6, 2.6, 2.5, 'conYellow');
        sym(22, 0, 8, 2.5, 2.6, 6, 'conRed'); sym(24, 0, 20, 6, 2.6, 2.5, 'conBlue'); sym(-24, 0, 18, 2.5, 2.6, 6, 'conYellow');
        sym(-27, 0, 2, 2.5, 2.6, 6, 'conGreen'); sym(18, 0, -2, 2.5, 2.6, 6, 'conYellow');
        sym(-3, 0, 9, 2, 2, 2, 'crate');
        sym(-4, 0, 15, 4, 1.1, .6, 'low');
        sym(8, 2.6, 14, 2.5, 2.6, 6, 'conRed'); sym(-27, 2.6, 2, 2.5, 2.6, 6, 'conBlue');
        sym(-10, 0, -14, 6, 2.6, 2.5, 'conBlue'); sym(26, 0, -10, 2, 2, 2, 'crate');
        ragged('containers', rng);
        { const sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), MS.sea); sea.rotation.x = -Math.PI / 2; sea.position.y = -1.2; group.add(sea); anims.push(t => { MS.sea.color.setHSL(.56, .55, .3 + Math.sin(t * .7) * .015); }); }
        const CK = ['conRed', 'conBlue', 'conGreen', 'conYellow'];
        fillCover([(x, z, r, g) => addBox(x, 0, z, r ? 2.5 : 6, 2.6, r ? 6 : 2.5, CK[(g() * 4) | 0]), (x, z, r, g) => { addBox(x, 0, z, r ? 2.5 : 6, 2.6, r ? 6 : 2.5, CK[(g() * 4) | 0]); addBox(x, 2.6, z, r ? 2.5 : 6, 2.6, r ? 6 : 2.5, CK[(g() * 4) | 0]); },
          (x, z) => { addBox(x, 0, z, 2, 2, 2, 'crate'); addBox(x + .2, 2, z, 1.2, 1.2, 1.2, 'crate'); }, (x, z, r) => addBox(x, 0, z, r ? .6 : 4, 1.1, r ? 4 : .6, 'low')], rng);
      } },
    { theme: { sky: [0x3d8be0, 0xf3e2b8, 0xe0c08a], fog: [0xf0dcb4, 60, 170], sun: [0xffe0b0, 2.8, 34, 30, -14], hemi: [0xfff0d0, 0x5f7a3a, .8] },
      build(info, rng) {
        floorAndWalls('fGrass', 'stone'); trim(31, 8); skylineMountains(); clouds(16, 60);
        paint(0, 27.5, 14, 4, MS.paintT); paint(0, -27.5, 14, 4, MS.paintO);
        for (const [x, z, s] of [[-26, 8, 1.1], [26, -8, 1.1], [-6, 28, .9], [6, -28, .9], [18, 27, 1], [-18, -27, 1], [27, 24, .8], [-27, -24, .8], [-27, 18, .9], [27, -18, .9]]) tree(x, z, s);
        for (const [x, z] of [[5, 5], [-5, -5], [5, -5], [-5, 5]]) { mesh(new THREE.CylinderGeometry(.2, .26, .3, 10), MS.trim, x, .15, z, false); const fl = mesh(new THREE.IcosahedronGeometry(.45, 1), MS.flower, x, .55, z, false); fl.scale.y = .7; }
        for (const [x, z] of [[-9, 13], [9, -13], [13, 13], [-13, -13]]) { mesh(new THREE.CylinderGeometry(.18, .22, 1.2, 8), MS.stoneDark ?? MS.trim, x, .6, z); collide(x, 0, z, .4, 1.2, .4); mesh(new THREE.BoxGeometry(.4, .4, .4), MS.lampOn, x, 1.4, z, false); }
        addBox(0, 3.5, 0, 1.3, .1, 1.3, 'stoneDark'); mesh(new THREE.TorusGeometry(.5, .06, 8, 24), MS.gold, 0, 4.1, 0, false);
        addBox(0, 0, 0, 10, .5, 10, 'sand'); addBox(0, 0, 0, 7, 1, 7, 'sand'); addBox(0, 0, 0, 4, 1.5, 4, 'sand'); addBox(0, 1.5, 0, 1, 2, 1, 'stoneDark');
        sym(9, 0, 9, 1, 4, 1, 'stone'); sym(-9, 0, 9, 1, 4, 1, 'stone'); sym(12.7, 0, 0, 1, 4, 1, 'stone'); sym(0, 0, 12.7, 1, 4, 1, 'stone');
        sym(-7, 0, 17, 6, 1.2, .8, 'stone'); sym(8, 0, 18, .8, 2.6, 5, 'stoneDark'); sym(-16, 0, 6, .8, 2.6, 7, 'stoneDark'); sym(17, 0, 9, 5, 1.2, .8, 'stone');
        sym(-14, 0, 16, 8, 3, 1, 'hedge'); sym(22, 0, 4, 1, 3, 10, 'hedge');
        sym(-22, 0, -2, 1, 4, 1, 'stone'); sym(-22, 0, 3, 1, 4, 1, 'stone'); sym(-22, 4, .5, 1, .8, 6, 'stone');
        sym(3, 0, 22, 3, .9, 1.2, 'sand');
        sym(-24, 0, 12, 2.2, 8, 2.2, 'stoneDark'); sym(16, 0, 14, 2.2, 7, 2.2, 'stone');
        sym(-10, 0, 25, .8, 2.2, 3, 'hedge'); sym(26, 0, 14, 3, 2.2, .8, 'hedge'); sym(10, 0, 5, 1.2, 1.2, 1.2, 'stone');
        ragged('hedge', rng);
        // ruined arches you can run through
        for (const [x, z, r] of [[-4, 10, 0], [4, -10, 0], [18, -2, 1], [-18, 2, 1]]) { if (r) { addBox(x, 0, z - 2, 1, 4.2, 1, 'stone'); addBox(x, 0, z + 2, 1, 4.2, 1, 'stone'); addBox(x, 4.2, z, 1, .9, 5, 'stoneDark'); } else { addBox(x - 2, 0, z, 1, 4.2, 1, 'stone'); addBox(x + 2, 0, z, 1, 4.2, 1, 'stone'); addBox(x, 4.2, z, 5, .9, 1, 'stoneDark'); } }
        fillCover([(x, z, r) => addBox(x, 0, z, r ? .8 : 6, 2.4, r ? 6 : .8, 'hedge'), (x, z) => addBox(x, 0, z, 1.1, 4.2 * fTV, 1.1, 'stone'), (x, z, r) => addBox(x, 0, z, r ? .8 : 4, 1.2, r ? 4 : .8, 'stone'),
          (x, z) => tree(x, z, 1.1), (x, z) => { addBox(x, 0, z, 5, .5, 5, 'sand'); addBox(x, 0, z, 3, 1, 3, 'sand'); }], rng);
      } },
    { theme: { sky: [0x1f2140, 0x9a6fa8, 0xe3a07a], fog: [0x7f6a8e, 45, 150], sun: [0xffb98a, 1.9, -36, 26, -20], hemi: [0xb8a8e0, 0x3a3048, .95] },
      build(info, rng) {
        // MONOLITH PLAZA: wide-open floor, a handful of very tall slabs, almost no low clutter
        floorAndWalls('fAsphalt', 'metal'); trim(); spawnZones(); skylineCity(56); clouds(8, 90);
        lamp(-29, -29, 6, Math.PI / 4); lamp(29, 29, 6, -Math.PI * .75);
        addBox(0, 0, 0, 3, 11, 3, 'dark'); dbox(0, 11 * TV, 0, 3.3, .2, 3.3, MS.trim, false);
        for (const [x, z, h] of [[0, 1.52, 11], [-10, 4, 9], [10, -4, 9], [20, 20.22, 10], [-20, -20.22, 10]]) { dbox(x, .2, z, .12, h * TV - .4, .06, MS.neonP, false); }
        for (const [x, z] of [[11, 14.18], [-11, -14.18]]) dbox(x, 7 * TV, z, 7, .12, .06, MS.neonC, false);
        sym(-10, 0, 7, 2, 9, 6, 'dark'); sym(11, 0, 15, 7, 8, 1.6, 'metal'); sym(-20, 0, -4, 1.6, 7, 8, 'metal');
        sym(20, 0, 19, 2.4, 10, 2.4, 'dark'); sym(-4, 0, 19, 5, 1.1, .7, 'low');
        sym(22, 0, 4, 6, 3, 6, 'plat'); for (let i = 0; i < 4; i++) sym(22, 0, 7.5 + i, 3, 2.4 - i * .6, 1, 'plat');
        for (const p of [[9, 0, 0], [-9, 0, 0]]) info.pads.push(new V3(...p));
        fillCover([(x, z, r) => addBox(x, 0, z, r ? 1.6 : 6, 8 * fTV, r ? 6 : 1.6, 'metal'), (x, z) => addBox(x, 0, z, 2.2, 10 * fTV, 2.2, 'dark'), (x, z, r) => addBox(x, 0, z, r ? .7 : 5, 1.1, r ? 5 : .7, 'low')], rng);
      } },
    { theme: { sky: [0x4f9be8, 0xf8e2b6, 0xe6b27a], fog: [0xf0d2a4, 60, 200], sun: [0xffe2b0, 3.2, 30, 42, 10], hemi: [0xfff0d4, 0xa07040, .85] },
      build(info, rng) {
        // DESERT RUINS: sand sea, sandstone cliffs at the edge, a stepped pyramid in the middle, obelisks, broken
        // columns and palms; the great pyramids stand on the horizon
        floorAndWalls('fSand', 'sandBrick'); ragged('rock', rng); clouds(6, 90);
        // horizon: great pyramids and dunes
        for (const [a, r, sz] of [[.5, 150, 1], [.85, 175, 1.35], [1.2, 160, .8], [3.6, 165, 1.1], [4.4, 185, 1.5]]) { const h = 58 * sz, o = mesh(new THREE.ConeGeometry(46 * sz, h, 4, 1), MS.sandstone, Math.cos(a) * r / SX, h / 2 - 1, Math.sin(a) * r / SX, false); o.rotation.y = Math.PI / 4 + a; o.position.set(Math.cos(a) * r * Math.max(1, SX * .8), h / 2 - 1, Math.sin(a) * r * Math.max(1, SX * .8)); }
        for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28 + rand(-.1, .1), r = rand(70, 120) * Math.max(1, SX * .8), o = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), MS.sandstone); o.scale.set(rand(18, 34), rand(5, 11), rand(12, 22)); o.position.set(Math.cos(a) * r, -2, Math.sin(a) * r); o.rotation.y = a; group.add(o); }
        // center: stepped pyramid with a gold cap (every step is a jump high)
        addBox(0, 0, 0, 12, 1, 12, 'sandBrick'); addBox(0, 1, 0, 9, 1, 9, 'sandBrick'); addBox(0, 2, 0, 6, 1, 6, 'sandBrick'); addBox(0, 3, 0, 3, 1, 3, 'sandBrick');
        { const cap = mesh(new THREE.ConeGeometry(1.2, 1.5, 4), MS.gold, 0, 4.75, 0); cap.rotation.y = Math.PI / 4; collide(0, 4, 0, 1.4, 1.2, 1.4); }
        // the two mesas facing each other (spawn side), stairs up the side
        sym(0, 0, 21, 22, 3.2, 7, 'sand'); for (let i = 0; i < 4; i++) sym(-14.5 + i, 0, 21, 1, 3.2 - (3 - i) * .8, 4, 'sand');
        sym(5, 3.2, 21, 2, 3, 2, 'sandBrick'); sym(-6, 3.2, 22, 3, 1.1, .8, 'sandBrick');
        // obelisks (tall cover) with gold tips
        for (const [x, z, h] of [[-18, 2, 9], [7, 9, 7.5]]) { sym(x, 0, z, 1.6, h, 1.6, 'stoneDark'); for (const sg of [1, -1]) { const t = mesh(new THREE.ConeGeometry(1.15, 1.4, 4), MS.gold, x * sg, h * TV + .7, z * sg, false); t.rotation.y = Math.PI / 4; } }
        // broken colonnade + fallen columns
        for (const [x, z, h] of [[-9, -6, 4.5], [-9, -10, 2.2], [-9, -14, 3.6], [13, 4, 3], [17, 4, 1.4]]) { sym(x, 0, z, 1.2, h, 1.2, 'sandBrick'); }
        sym(-13, 0, -9, 4.5, 1, 1, 'sandBrick'); sym(20, 0, 11, 1, 1, 4.5, 'sandBrick');
        sym(24, 0, -6, 3, 1, 1.4, 'sandBrick'); sym(-12, 0, 13, .9, 1.2, 4, 'sandBrick'); sym(3, 0, 13, 4, 1.1, .9, 'sandBrick');
        for (const [x, z] of [[-27, -14], [27, 14], [-25, 26], [25, -26], [-28, 6], [28, -6]]) palm(x, z, 1.1);
        for (const p of [[-22, 0, 9], [22, 0, -9]]) info.pads.push(new V3(...p));
        fillCover([(x, z, r) => addBox(x, 0, z, r ? 1 : 4.5, 1.1, r ? 4.5 : 1, 'sandBrick'), (x, z) => addBox(x, 0, z, 1.4, 7 * fTV, 1.4, 'stoneDark'), (x, z) => { addBox(x, 0, z, 6, 1, 6, 'sandBrick'); addBox(x, 1, z, 3.5, 1, 3.5, 'sandBrick'); },
          (x, z) => palm(x, z, 1.1), (x, z, r) => { addBox(x, 0, z, 1.2, 3.5, 1.2, 'sandBrick'); addBox(x + (r ? 0 : 2.4), 0, z + (r ? 2.4 : 0), 1.2, 1.8, 1.2, 'sandBrick'); }], rng);
      } },
    { theme: { sky: [0x6d8fb3, 0xdfe8f0, 0xf1f4f7], fog: [0xdfe7ef, 35, 150], sun: [0xfff6ea, 1.8, -26, 40, 20], hemi: [0xe8f0ff, 0x7d8a99, 1.15] },
      build(info, rng) {
        // SNOW OUTPOST: cabins, ice blocks around a frozen pond, a watchtower, fuel tanks and pines; snow falls
        floorAndWalls('fSnow', 'snowWall'); ragged('snowrock', rng); skylineMountains();
        trim(31, 8); spawnZones();
        // frozen pond with ice blocks
        { const pond = new THREE.Mesh(new THREE.CircleGeometry(7 * SX, 40), new THREE.MeshPhysicalMaterial({ color: 0xa9dcf5, roughness: .05, metalness: 0, clearcoat: 1, transparent: true, opacity: .9 })); pond.rotation.x = -Math.PI / 2; pond.position.y = .02; group.add(pond); }
        for (const [x, z, w, h, d] of [[3.5, 2, 2, 2.2, 2], [-3, 3.5, 1.6, 1.4, 1.6], [0, -4.5, 2.4, 1.2, 1.4]]) sym(x, 0, z, w, h, d, 'ice');
        // cabins (solid) with pitched roofs, chimneys
        for (const [x, z, r] of [[-14, 11, 0], [15, 16, 1]]) for (const sg of [1, -1]) {
          const X = x * sg, Z = z * sg, w = r ? 5 : 7, d = r ? 7 : 5; addBox(X, 0, Z, w, 3.2, d, 'wood');
          // pitched roof: two sloped planes along the long side, snow on top
          { const span = (r ? w : d) * SX, len = (r ? d : w) * SX + .6, ang = .55, pw = span / 2 / Math.cos(ang) + .3;
            for (const sd of [1, -1]) for (const [m, dy, th] of [[mat('woodDark'), 0, .18], [MS.snow, .14, .1]]) {
              const o = new THREE.Mesh(new THREE.BoxGeometry(r ? pw : len, th, r ? len : pw), m); o.castShadow = true;
              const off = span / 4 * sd; o.position.set(X * SX + (r ? off : 0), 3.2 + Math.tan(ang) * span / 4 + .08 + dy, Z * SX + (r ? 0 : off));
              if (r) o.rotation.z = -ang * sd; else o.rotation.x = ang * sd; group.add(o);
            } }
          dbox(X + 1.4 * sg, 3.2, Z, .6, 2.4, .6, MS.trim); dbox(X, 1, Z + (d / 2 + .02) * sg, 1.2, 1, .05, MS.lampOn, false);
        }
        // watchtower you can climb
        sym(22, 0, -20, 4, 4.5, 4, 'wood'); for (let i = 0; i < 4; i++) sym(22, 0, -16.5 + i, 2, 3.6 - i * .9, 1, 'woodDark');
        sym(22, 4.5, -21.6, 4, 1, .25, 'woodDark');
        // fuel tanks, crates, snow walls
        for (const [x, z] of [[-24, -6], [-22.4, -6]]) for (const sg of [1, -1]) { mesh(new THREE.CylinderGeometry(.75, .75, 2.4, 18), MS.barrelR, x * sg, 1.2, z * sg); collide(x * sg, 0, z * sg, 1.5, 2.4, 1.5); }
        sym(-6, 0, 17, 5, 1.2, .9, 'snowWall'); sym(9, 0, 8, .9, 1.2, 5, 'snowWall'); sym(-20, 0, -14, 2, 2, 2, 'crate'); sym(-18.4, 0, -14.4, 1.2, 1.2, 1.2, 'crate');
        sym(-10, 0, -2, 1.8, 6.5, 1.8, 'snowWall'); sym(4, 0, 24, 4, 1.1, .8, 'snowWall');
        for (const [x, z, s] of [[-27, 22, 1.2], [27, -22, 1.2], [-27, -27, 1], [27, 27, 1], [-8, 27, .9], [8, -27, .9], [-28, 2, 1.1], [28, -2, 1.1]]) pine(x, z, s, true);
        // falling snow
        { const N = 900, g = new THREE.BufferGeometry(), P = new Float32Array(N * 3), H = 34 * SX; for (let i = 0; i < N; i++) { P[i * 3] = rand(-H, H); P[i * 3 + 1] = rand(0, 22); P[i * 3 + 2] = rand(-H, H); } g.setAttribute('position', new THREE.BufferAttribute(P, 3));
          const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: .12, transparent: true, opacity: .85, depthWrite: false })); group.add(pts);
          let last = 0; anims.push(t => { const dt = Math.min(.05, Math.max(0, t - last)); last = t; for (let i = 0; i < N; i++) { P[i * 3 + 1] -= dt * (1.2 + (i % 7) * .15); P[i * 3] += Math.sin(t + i) * dt * .3; if (P[i * 3 + 1] < 0) P[i * 3 + 1] = 22; } g.attributes.position.needsUpdate = true; }); }
        fillCover([(x, z, r) => addBox(x, 0, z, r ? .9 : 5, 1.2, r ? 5 : .9, 'snowWall'), (x, z) => addBox(x, 0, z, 2, 2.2, 2, 'ice'), (x, z) => pine(x, z, 1.1, true), (x, z) => { addBox(x, 0, z, 2, 2, 2, 'crate'); addBox(x + 1.6, 0, z + .4, 1.2, 1.2, 1.2, 'crate'); },
          (x, z, r) => addBox(x, 0, z, r ? 5 : 7, 3.2, r ? 7 : 5, 'wood')], rng);
      } },
    { kind: 'lobby', theme: { sky: [0x16203f, 0x5a6390, 0x2a2438], fog: [0x22283c, 60, 190], sun: [0xdfe8ff, 1.6, -30, 40, 22], hemi: [0xdfe6ff, 0x5a5468, 2.0] }, shadow: 30,
      build(info) {
        // HQ: an indoor base of rooms joined by corridors (several ways round), the shop with its keeper, the ops room for
        // online play, the briefing room for matches, and the shooting range out the back
        const ROOMS = [
          // x0, x1, z0, z1, roofed
          [-12, 12, -10, 10, 1], [-6, 6, 10, 20, 1], [-26, -12, -2.5, 2.5, 1], [-40, -26, -12, 12, 1], [12, 26, -2.5, 2.5, 1], [26, 40, -12, 12, 1],
          [-3, 3, -24, -10, 1], [-14, 14, -36, -24, 1], [-4, 4, -48, -36, 1], [-36, -31, -48, -12, 1], [31, 36, -48, -12, 1], [-36, 36, -140, -48, 0],
        ];
        info.bounds = [-40, 40, -140, 20];
        const X0 = -42, Z0 = -142, NX = 84, NZ = 164, cell = new Uint8Array(NX * NZ), open = new Uint8Array(NX * NZ);
        const at2 = (x, z) => (x - X0) + (z - Z0) * NX;
        for (const [x0, x1, z0, z1, roof] of ROOMS) for (let z = Math.ceil(z0); z < z1; z++) for (let x = Math.ceil(x0); x < x1; x++) { const k = at2(x, z); cell[k] = 1; if (!roof) open[k] = 1; }
        // floor + roofs
        const ftex = mat('baseFloor').map.clone(); ftex.needsUpdate = true; ftex.repeat.set(40, 80);
        const fm = new THREE.MeshPhysicalMaterial({ map: ftex, roughness: .28, metalness: .15, clearcoat: .5, clearcoatRoughness: .2 }); fm.envMapIntensity = .9;
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(84, 164), fm); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, -61); fl.receiveShadow = true; group.add(fl);
        const rangeTex = mat('fConcrete').map.clone(); rangeTex.needsUpdate = true; rangeTex.repeat.set(36, 46);
        const rf = new THREE.Mesh(new THREE.PlaneGeometry(72, 92), new THREE.MeshStandardMaterial({ map: rangeTex, roughness: .6 })); rf.rotation.x = -Math.PI / 2; rf.position.set(0, .005, -94); rf.receiveShadow = true; group.add(rf);
        const roofM = new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: .7, metalness: .2 }), stripM = new THREE.MeshBasicMaterial({ color: 0xbfe6ff });
        for (const [x0, x1, z0, z1, roof] of ROOMS) if (roof) {
          const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
          const r = new THREE.Mesh(new THREE.BoxGeometry(w, .4, d), roofM); r.position.set(cx, 6.2, cz); r.receiveShadow = true; group.add(r);
          solids.push({ min: new V3(x0, 6, z0), max: new V3(x1, 6.4, z1) });
          // ceiling light strips along the long side
          if (w >= d) for (const zz of d > 8 ? [cz - d / 4, cz + d / 4] : [cz]) dbox(cx, 5.96, zz, w - 1.5, .04, .22, stripM, false);
          else for (const xx of w > 8 ? [cx - w / 4, cx + w / 4] : [cx]) dbox(xx, 5.96, cz, .22, .04, d - 1.5, stripM, false);
        }
        // walls: every non-floor cell touching a floor cell, merged into rectangles
        const wallH = new Uint8Array(NX * NZ);
        for (let z = 1; z < NZ - 1; z++) for (let x = 1; x < NX - 1; x++) { const k = x + z * NX; if (cell[k]) continue; let f = 0, o = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = k + dx + dz * NX; if (cell[q]) { f = 1; if (open[q]) o = 1; } } if (f) wallH[k] = o ? 2 : 1; }
        const used = new Uint8Array(NX * NZ);
        for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
          const k = x + z * NX, h = wallH[k]; if (!h || used[k]) continue;
          let w = 1; while (x + w < NX && wallH[k + w] === h && !used[k + w]) w++;
          let d = 1; outer: while (z + d < NZ) { for (let i = 0; i < w; i++) { const q = x + i + (z + d) * NX; if (wallH[q] !== h || used[q]) break outer; } d++; }
          for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) used[x + i + (z + j) * NX] = 1;
          const H = h === 2 ? 8 : 6.4, m = addBox(X0 + x + w / 2, 0, Z0 + z + d / 2, w, H, d, h === 2 ? 'wall' : 'baseWall');
          if (h === 1) { m.castShadow = false; dbox(X0 + x + w / 2, 0, Z0 + z + d / 2, w + .04, .3, d + .04, MS.trim, false); dbox(X0 + x + w / 2, 2.6, Z0 + z + d / 2, w + .03, .06, d + .03, MS.glowT, false); }
        }
        // signs at the junctions
        const sign = (t, sub, col, x, y, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1), new THREE.MeshBasicMaterial({ map: textTex(t, sub, col), transparent: true })); o.position.set(x, y, z); o.rotation.y = ry; group.add(o); };
        sign('← 상점', '상점 주인에게 말 걸기', '#ffd166', -11.9, 5.2, 0, Math.PI / 2); sign('온라인 →', '친구와 함께', '#b46bff', 11.9, 5.2, 0, -Math.PI / 2);
        sign('↑ 브리핑실', '매치 시작 · 장비', '#ff5a1f', 0, 5.2, -9.9, 0); sign('↑ 사격장', '연습장', '#7af7a8', 0, 5.2, -35.9, 0);
        sign('사격장 ↑', '뒷길', '#7af7a8', -33.5, 5.2, -12.2, 0); sign('사격장 ↑', '뒷길', '#7af7a8', 33.5, 5.2, -12.2, 0);
        // hall: holo monument, benches, plants, big screen
        addBox(0, 0, 0, 5, .5, 5, 'plat'); addBox(0, .5, 0, 3, .5, 3, 'plat');
        mesh(new THREE.CylinderGeometry(.9, 1.1, 1.6, 8), MS.marble, 0, 1.8, 0); collide(0, 1, 0, 1.8, 1.6, 1.8);
        const holo = new THREE.Group(); holo.position.set(0, 4, 0); group.add(holo);
        const hm = new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .55, wireframe: true });
        holo.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.95, 1), hm)); const hr = new THREE.Mesh(new THREE.TorusGeometry(1.6, .03, 6, 64), new THREE.MeshBasicMaterial({ color: 0xff5a1f })); hr.rotation.x = Math.PI / 2; holo.add(hr);
        anims.push(t => { holo.rotation.y = t * .5; holo.children[0].rotation.x = t * .3; hr.rotation.z = t; holo.position.y = 4 + Math.sin(t) * .12; });
        label('BLITZ DUEL', 'HQ', '#ff5a1f', 0, 5.4, 0, 4);
        for (const [x, z] of [[-8, 6], [8, 6], [-8, -6], [8, -6]]) { mesh(new THREE.CylinderGeometry(.45, .35, .7, 14), MS.trim, x, .35, z); collide(x, 0, z, .8, .7, .8); const b = mesh(new THREE.IcosahedronGeometry(.7, 1), MS.leaf2, x, 1.2, z); b.scale.y = 1.2; }
        for (const z of [-3, 3]) { dbox(-10.6, .4, z, .6, .1, 3, MS.pallet); collide(-10.6, 0, z, .6, .5, 3); dbox(10.6, .4, z, .6, .1, 3, MS.pallet); collide(10.6, 0, z, .6, .5, 3); }
        dbox(0, 1.2, 19.6, 8, 3.4, .1, new THREE.MeshBasicMaterial({ map: textTex('BLITZ DUEL', '1v1 ~ 5v5 · FFA · 건게임 · TDM', '#2de2c9', 512, 160) }), false);
        // briefing room: match + loadout pads, mission table
        padZone(-6, -30, '#ff5a1f', '매치 시작', '모드 · 인원 · 맵 선택', 'match', info.zones);
        padZone(6, -30, '#2de2c9', '장비', '로드아웃 변경', 'loadout', info.zones);
        addBox(0, 0, -33.5, 6, 1, 2.4, 'dark'); dbox(0, 1, -33.5, 5.6, .05, 2, new THREE.MeshBasicMaterial({ color: 0x163a44 }), false);
        { const g2 = new THREE.Mesh(new THREE.TorusKnotGeometry(.35, .08, 64, 8), new THREE.MeshBasicMaterial({ color: 0x2de2c9, wireframe: true })); g2.position.set(0, 1.8, -33.5); group.add(g2); anims.push(t => { g2.rotation.y = t; }); }
        // ops room: online + loadout, server racks
        padZone(33, 4, '#b46bff', '온라인', '친구와 함께 플레이', 'online', info.zones);
        padZone(33, -6, '#2de2c9', '장비', '로드아웃 변경', 'loadout', info.zones);
        for (const z of [-10, -7, 7, 10]) { addBox(39, 0, z, 1.2, 4.6, 2.4, 'dark'); for (let i = 0; i < 6; i++) { const led = dbox(38.38, .6 + i * .65, z + rand(-.8, .8), .02, .06, .14, Math.random() < .5 ? MS.glowT : MS.glowO, false); anims.push(t => { led.visible = Math.sin(t * (3 + i) + z) > -.4; }); } }
        // shop: counter, shelves, the keeper
        addBox(-35, 0, 0, 1.2, 1.1, 8, 'wood'); dbox(-35, 1.1, 0, 1.4, .08, 8.2, MS.trim, false);
        for (const z of [-10, 10]) addBox(-38.6, 0, z * .8, 1.6, 4, 5, 'woodDark');
        for (const [z, y, c] of [[-9, 1.2, 0x3a9bff], [-7, 2.4, 0xb46bff], [7, 1.2, 0xffb020], [9, 2.4, 0xff5a1f], [-8, 3.4, 0x2de2c9], [8, 3.4, 0x7af7a8]]) { const b = mesh(new THREE.BoxGeometry(.7, .5, .9), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .35, roughness: .4 }), -37.7, y, z, false); }
        label('상점', '말을 걸면 물건을 보여줘요', '#ffd166', -35, 4.6, 0, 3.4);
        const npc = new THREE.Group(); npc.position.set(-37.4, 0, 0); npc.rotation.y = Math.PI / 2; group.add(npc);
        { const skin = solid(0xe8b98f, { roughness: .8, metalness: 0 }), cloth = solid(0x2d6a5a, { roughness: .8, metalness: 0 }), apron = solid(0xd9a441, { roughness: .8, metalness: 0 }), dark = solid(0x2a2522, { roughness: .9, metalness: 0 });
          const part = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; npc.add(o); return o; };
          part(new THREE.BoxGeometry(.5, .8, .3), dark, 0, .4, 0); part(new THREE.BoxGeometry(.62, .78, .36), cloth, 0, 1.2, 0); part(new THREE.BoxGeometry(.5, .6, .02), apron, 0, 1.08, .19);
          const head = part(new THREE.BoxGeometry(.42, .42, .42), skin, 0, 1.82, 0); npc.userData.head = head;
          const eyeM = new THREE.MeshBasicMaterial({ color: 0x111111 }); for (const x of [-.1, .1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, .02), eyeM); e.position.set(x, .04, .215); head.add(e); }
          const must = new THREE.Mesh(new THREE.BoxGeometry(.26, .05, .02), dark); must.position.set(0, -.08, .215); head.add(must);
          const hat = new THREE.Mesh(new THREE.BoxGeometry(.48, .12, .5), apron); hat.position.set(0, .25, 0); head.add(hat); const brim = new THREE.Mesh(new THREE.BoxGeometry(.48, .04, .22), apron); brim.position.set(0, .2, .3); head.add(brim);
          const armL = part(new THREE.BoxGeometry(.18, .66, .2), cloth, -.41, 1.24, 0), armR = part(new THREE.BoxGeometry(.18, .66, .2), cloth, .41, 1.24, 0);
          for (const a of [armL, armR]) { a.geometry.translate(0, -.3, 0); a.position.y += .3; }
          npc.userData.arm = armR;
          anims.push(t => { npc.position.y = Math.abs(Math.sin(t * 1.6)) * .02; armL.rotation.x = Math.sin(t * 1.6) * .08; if (!npc.userData.talk) armR.rotation.set(Math.sin(t * 1.6 + 1) * .08, 0, 0); else armR.rotation.set(-1.9 + Math.sin(t * 9) * .1, 0, -.3 + Math.sin(t * 9) * .25); });
        }
        info.npc = npc; collide(-37.4, 0, 0, .8, 2, .8);
        info.zones.push({ kind: 'shopkeeper', p: new V3(-33.2, 0, 0), r: 2.2 });
        // range: distance lines, targets, movement course, back-stab dummy
        for (let d = 10; d <= 80; d += 10) { const z = -52 - d; paint(0, z, 70, .12, MS.paintW); floorText(d + 'm', -32, z + .9, 2.4); }
        paint(0, -52, 70, .2, MS.paintT);
        for (const [x, d] of [[0, 10], [-4, 20], [4, 35], [0, 55], [0, 80]]) { info.dummies.push({ p: new V3(x, 0, -52 - d), yaw: Math.PI }); label(d + 'm', '', '#f2c14e', x, 2.7, -52 - d, 1.4); }
        info.dummies.push({ p: new V3(-14, 0, -64), yaw: Math.PI, move: { amp: 6, speed: .9 } }); label('이동 표적', '', '#ff5a1f', -14, 2.6, -64, 2);
        info.dummies.push({ p: new V3(-14, 0, -82), yaw: Math.PI, move: { amp: 8, speed: 1.5 } });
        info.dummies.push({ p: new V3(-26, 0, -60), yaw: 0 }); label('백스탭 연습', '등 뒤에서 칼로', '#2de2c9', -26, 2.8, -60, 2.4);
        addBox(26, 0, -62, 6, 2.5, 3, 'plat'); addBox(26, 0, -69, 6, 4.5, 3, 'plat'); addBox(26, 0, -76, 6, 6.5, 3, 'plat');
        addBox(26, 0, -55, 6, 8, 1, 'wall2'); label('RPG · 더블 점프', '벽 / 발밑 로켓 점프', '#ff5a1f', 26, 9.2, -62, 3);
        info.pads.push(new V3(21, 0, -58));
        for (const [x, z] of [[-8, -96], [-4, -100], [-10, -106], [10, -110]]) addBox(x, 0, z, 3, 1.1, .6, 'low');
        addBox(6, 0, -120, 2, 2, 2, 'crate'); addBox(-6, 0, -128, 2, 2, 2, 'crate');
        lamp(-35, -70, 5, Math.PI / 2); lamp(35, -90, 5, -Math.PI / 2); lamp(-35, -110, 5, Math.PI / 2); lamp(35, -130, 5, -Math.PI / 2);
        skylineCity(110); clouds(10, 80);
        info.spawn = { p: new V3(0, 0, 16), yaw: 0 }; info.spawnRange = { p: new V3(0, 0, -50), yaw: 0 };
      } },
  ];
  function build(i, scale = 1) {
    i = Math.max(0, Math.min(MAPS.length - 1, i | 0));
    for (const c of [...group.children]) { group.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !Object.values(matCache).includes(o.material) && !Object.values(MS).includes(o.material)) { if (o.material.map && !Object.values(matCache).some(m => m.map === o.material.map)) o.material.map.dispose(); o.material.dispose(); } }); }
    solids.length = 0; anims.length = 0;
    const M = MAPS[i], arena = !M.kind;
    SX = arena ? Math.max(1, scale) : 1; TV = Math.sqrt(SX);
    const info = { kind: M.kind || 'arena', zones: [], dummies: [], pads: [], spawn: null, half: 31 * SX, scale: SX, bounds: [-31 * SX, 31 * SX, -31 * SX, 31 * SX], shadow: (M.shadow || 40) * SX };
    try { M.build(info, seeded(1000 + i * 97 + Math.round(SX * 100))); } finally { if (arena) for (const p of info.pads) { p.x *= SX; p.z *= SX; } SX = TV = 1; }
    const t = M.theme;
    sky.material.uniforms.top.value.set(t.sky[0]); sky.material.uniforms.mid.value.set(t.sky[1]); sky.material.uniforms.bot.value.set(t.sky[2]);
    scene.fog.color.set(t.fog[0]); scene.fog.near = t.fog[1] * info.scale; scene.fog.far = t.fog[2] * Math.max(1, info.scale * .9);
    sun.color.set(t.sun[0]); sun.intensity = t.sun[1]; sun.position.set(t.sun[2], t.sun[3], t.sun[4]).multiplyScalar(Math.max(1, info.scale));
    const S = info.shadow; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, far: 200 * Math.max(1, info.scale) }); sun.shadow.camera.updateProjectionMatrix();
    const ms = S > 50 ? 2048 : 1024; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
    hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2];
    group.traverse(o => { if (o.isMesh) o.matrixAutoUpdate = true; });
    return info;
  }
  const tick = t => { for (const f of anims) f(t); };
  return { group, solids, build, tick, count: MAP_INFO.length };
}
