// Arena maps: themed geometry + collision boxes
import * as THREE from '../three.module.js';
import { mergeStatic } from './models.js';
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);

export const MAP_INFO = [
  { name: '선셋 기지', desc: '중앙 단상과 양쪽 망루가 있는 기본 아레나', color: '#ff7a3d' },
  { name: '컨테이너 야드', desc: '컨테이너 미로 · 근중거리 엄폐 싸움', color: '#2f6fb5' },
  { name: '고대 정원', desc: '돌기둥, 생울타리, 계단식 제단', color: '#6f9a4a' },
  { name: '모놀리스 광장', desc: '탁 트인 광장 · 거대한 석판 엄폐 · 점프패드', color: '#9a6fa8' },
  { name: '사막 유적', desc: '모래 언덕 위 계단 피라미드 · 오벨리스크 · 고원 싸움', color: '#d59a62' },
  { name: '설원 전초기지', desc: '눈 덮인 오두막 · 얼음 블록 · 감시탑', color: '#8fd3ff' },
  { name: '비계 공장', desc: '작은 맵 · 빽빽한 고지대와 계단 · 위를 잡는 쪽이 이긴다', color: '#e0b040' },
];
export const LOBBY_MAP = 7, PRACTICE_MAP = 7, STORY_MAP = 8;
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
    schoolWall: () => canvasTex((g, s) => { g.fillStyle = '#ddd5c0'; g.fillRect(0, 0, s, s); noise(g, s, 2400, .05); g.fillStyle = '#4d6b58'; g.fillRect(0, s * .74, s, s * .26); g.fillStyle = '#2f4337'; g.fillRect(0, s * .735, s, s * .02); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, s * .96, s, s * .04); for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(60,40,20,${rand(.03, .08)})`; g.fillRect(rand(0, s), rand(0, s * .7), rand(10, 60), rand(20, 90)); } }),
    lino: () => canvasTex((g, s) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#b9b3a2' : '#8f8a7c'; g.fillRect(x * s / 4, y * s / 4, s / 4, s / 4); } noise(g, s, 2600, .07); g.strokeStyle = 'rgba(40,36,30,.35)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * s / 4, 0); g.lineTo(i * s / 4, s); g.moveTo(0, i * s / 4); g.lineTo(s, i * s / 4); g.stroke(); } }),
    gymWood: () => canvasTex((g, s) => { g.fillStyle = '#c08a52'; g.fillRect(0, 0, s, s); for (let y = 0; y < 16; y++) { const off = (y * 53) % s; for (let x = -1; x < 3; x++) { g.fillStyle = shade('#c08a52', rand(-18, 14)); g.fillRect(x * s / 2 + off % (s / 2), y * s / 16 + 1, s / 2 - 2, s / 16 - 2); } } noise(g, s, 1800, .05); }),
    brick: () => TEX.stone('#9a4a38', '#6a5a50'),
    chalk: () => canvasTex((g, s) => { g.fillStyle = '#25352c'; g.fillRect(0, 0, s, s); noise(g, s, 2000, .05); g.strokeStyle = 'rgba(230,230,220,.55)'; g.lineWidth = 3; g.font = '700 34px sans-serif'; g.fillStyle = 'rgba(235,235,225,.7)'; g.fillText('3-A', 24, 60); g.fillText('대피 경로 → 체육관', 24, 130); g.beginPath(); g.moveTo(30, 180); g.lineTo(200, 180); g.lineTo(200, 230); g.stroke(); g.fillText('살아서 나가자', 24, 300); }),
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
    ice: () => TEX.ice(), wood: () => TEX.planks('#8a5a36'), woodDark: () => TEX.planks('#5a3a24'), baseWall: () => TEX.grid('#6a7488', '#8a95ab', '#717c91'), schoolWall: () => TEX.schoolWall(), lino: () => TEX.lino(), gymWood: () => TEX.gymWood(), brick: () => TEX.brick(), chalk: () => TEX.chalk(), gymWall: () => TEX.stone('#c9cfd6', '#9aa3ad'), baseFloor: () => TEX.grid('#3a4252', '#5a6680', '#414a5c'),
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
  // rooms on a 1 m grid → walls only where solid cells touch floor, merged into rectangles; roofs per room.
  // ROOMS rows: [x0, x1, z0, z1, roofY (0 = open air)]; wallFn(cx, cz, w, d, roofTop, openAdj)
  function carve(ROOMS, X0, Z0, NX, NZ, wallFn) {
    const cell = new Uint8Array(NX * NZ), roof = new Float32Array(NX * NZ), at2 = (x, z) => (x - X0) + (z - Z0) * NX;
    for (const [x0, x1, z0, z1, ry] of ROOMS) for (let z = Math.ceil(z0); z < z1; z++) for (let x = Math.ceil(x0); x < x1; x++) { const k = at2(x, z); cell[k] = 1; roof[k] = Math.max(roof[k], ry); }
    const code = new Int16Array(NX * NZ);
    for (let z = 1; z < NZ - 1; z++) for (let x = 1; x < NX - 1; x++) { const k = x + z * NX; if (cell[k]) continue; let f = 0, o = 0, h = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = k + dx + dz * NX; if (cell[q]) { f = 1; if (!roof[q]) o = 1; h = Math.max(h, roof[q]); } } if (f) code[k] = 1 + (o ? 1 : 0) + Math.round(h * 10) * 2; }
    const used = new Uint8Array(NX * NZ);
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      const k = x + z * NX, h = code[k]; if (!h || used[k]) continue;
      let w = 1; while (x + w < NX && code[k + w] === h && !used[k + w]) w++;
      let d = 1; outer: while (z + d < NZ) { for (let i = 0; i < w; i++) { const q = x + i + (z + d) * NX; if (code[q] !== h || used[q]) break outer; } d++; }
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) used[x + i + (z + j) * NX] = 1;
      wallFn(X0 + x + w / 2, Z0 + z + d / 2, w, d, ((h - 1) >> 1) / 10, (h - 1) & 1);
    }
    return { X0, Z0, NX, NZ, cell, block(x, z, w, d, pad = .3) { for (let zz = Math.floor(z - d / 2 - pad); zz <= Math.ceil(z + d / 2 + pad) - 1; zz++) for (let xx = Math.floor(x - w / 2 - pad); xx <= Math.ceil(x + w / 2 + pad) - 1; xx++) { const q = (xx - X0) + (zz - Z0) * NX; if (q >= 0 && q < cell.length && cell[q] === 1) cell[q] = 2; } } };
  }
  // futuristic sliding doors: two panels part sideways when someone comes near (no collision, driven by main.js)
  const DOOR = { panel: new THREE.MeshStandardMaterial({ color: 0x3a4660, roughness: .25, metalness: .7, emissive: 0x0b1424 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, roughness: .05, metalness: 0, transparent: true, opacity: .28, depthWrite: false }),
    edge: new THREE.MeshBasicMaterial({ color: 0x46e8ff }), frame: new THREE.MeshStandardMaterial({ color: 0x1b2130, roughness: .35, metalness: .7 }), warn: new THREE.MeshBasicMaterial({ color: 0xffb020 }) };
  function door(info, cx, cz, width, along, H = 4.6, top = 6) {
    // sit the frame in the middle of the wall it is cut into (walls are a cell thick and start at the room edge)
    for (const sb of solids) {
      if (sb.min.y > 1 || sb.max.y < 3) continue;
      if (along === 'z') { const z = cz + width / 2 + .5; if (z >= sb.min.z && z <= sb.max.z && sb.max.x - sb.min.x <= 2.2 && Math.abs((sb.min.x + sb.max.x) / 2 - cx) < 1.2) { cx = (sb.min.x + sb.max.x) / 2; break; } }
      else { const x = cx + width / 2 + .5; if (x >= sb.min.x && x <= sb.max.x && sb.max.z - sb.min.z <= 2.2 && Math.abs((sb.min.z + sb.max.z) / 2 - cz) < 1.2) { cz = (sb.min.z + sb.max.z) / 2; break; } }
    }
    const g = new THREE.Group(); g.position.set(cx, 0, cz); if (along === 'x') g.rotation.y = Math.PI / 2; group.add(g);
    // local frame: the opening runs along local z, the wall plane is local x = 0
    const post = (z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.12, top, .3), DOOR.frame); m.position.set(0, top / 2, z); g.add(m); const s = new THREE.Mesh(new THREE.BoxGeometry(.72, top - .4, .04), DOOR.edge); s.position.set(0, top / 2, z + Math.sign(-z) * .16); g.add(s); };
    post(-width / 2 - .15); post(width / 2 + .15);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(1.12, top - H, width + .6), DOOR.frame); hd.position.set(0, H + (top - H) / 2, 0); g.add(hd);
    const hs = new THREE.Mesh(new THREE.BoxGeometry(.74, .06, width), DOOR.edge); hs.position.set(0, H + .1, 0); g.add(hs);
    const panels = [];
    for (const sd of [-1, 1]) {
      const pg = new THREE.Group(); g.add(pg);
      const pw = width / 2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(.14, H, pw), DOOR.panel); body.position.set(0, H / 2, 0); pg.add(body);
      const win = new THREE.Mesh(new THREE.BoxGeometry(.16, H * .45, pw * .5), DOOR.glass); win.position.set(0, H * .62, 0); pg.add(win);
      const e = new THREE.Mesh(new THREE.BoxGeometry(.17, H, .05), DOOR.edge); e.position.set(0, H / 2, -sd * (pw / 2 - .03)); pg.add(e);
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(.17, .12, pw * .8), DOOR.warn); w2.position.set(0, 1.1, 0); pg.add(w2);
      const base = new V3(0, 0, sd * pw / 2); pg.position.copy(base);
      panels.push({ g: pg, base, off: new V3(0, 0, sd * pw * .96) });
    }
    (info.doors || (info.doors = [])).push({ c: new V3(cx, 1, cz), panels, k: 0, open: false });
  }
  // gates for the story: a real collision box that rises (or slides) away once opened
  function gate(info, x, z, w, d, h, kind = 'shutter', y0 = 0) {
    const g = new THREE.Group(); g.position.set(x, y0, z); group.add(g);
    const parts = [];
    if (kind === 'shutter' || kind === 'wood') {
      const wood = kind === 'wood', m = new THREE.Mesh(worldBox(w, h, d, 1), wood ? new THREE.MeshStandardMaterial({ color: 0x7a5434, roughness: .75 }) : mat('metal')); m.position.y = h / 2; g.add(m); parts.push({ m, off: new V3(0, h - .3, 0), base: m.position.clone() });
      if (wood) { const along = w > d, L = Math.max(w, d), win = new THREE.Mesh(new THREE.BoxGeometry(along ? L * .3 : d + .04, h * .25, along ? d + .04 : L * .3), new THREE.MeshStandardMaterial({ color: 0x9ab8c8, roughness: .1, metalness: .3 })); win.position.y = h * .22; m.add(win); const kn = new THREE.Mesh(new THREE.BoxGeometry(along ? .08 : d + .14, .08, along ? d + .14 : .08), MS.steel); kn.position.set(along ? L * .38 : 0, -h * .05, along ? 0 : L * .38); m.add(kn); }
      else { for (let i = 1; i < 8; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(w + (w < d ? .04 : 0), .05, d + (w < d ? 0 : .04)), MS.trim); r.position.y = -h / 2 + i * h / 8; m.add(r); }
        const st = new THREE.Mesh(new THREE.BoxGeometry(w + .02, .2, d + .06), DOOR.warn); st.position.y = -h / 2 + .1; m.add(st); }
    } else {
      for (const sd of [-1, 1]) {
        const m = new THREE.Group(); m.position.set(sd * w / 4, 0, 0); g.add(m);
        for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, h, 8), MS.black); b.position.set(-w / 4 + (i + .5) * w / 18, h / 2, 0); m.add(b); }
        for (const y of [.4, h - .3]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w / 2, .12, .1), MS.black); b.position.y = y; m.add(b); }
        const sg = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - .4, .5, .06), MS.gold); sg.position.y = h * .7; m.add(sg);
        parts.push({ m, off: new V3(sd * (w / 2 - .3), 0, 0), base: m.position.clone() });
      }
    }
    const solid = { min: new V3(x - w / 2, y0, z - d / 2), max: new V3(x + w / 2, y0 + h + 6, z + d / 2) }; solids.push(solid);
    const o = { k: 0, isOpen: false, jit: 0, c: new V3(x, y0 + h / 2, z),
      open() { if (o.isOpen) return; o.isOpen = true; const i = solids.indexOf(solid); if (i >= 0) solids.splice(i, 1); },
      close() { o.isOpen = false; o.k = 0; o.jit = 0; if (!solids.includes(solid)) solids.push(solid); for (const p of parts) { p.m.visible = true; p.m.position.copy(p.base); p.m.rotation.set(0, 0, 0); } },
      // a door that is smashed in: the panel is gone at once
      smash() { o.open(); o.k = 1; o.jit = 0; for (const p of parts) p.m.visible = false; },
      snap() { for (const p of parts) p.m.position.copy(p.base).addScaledVector(p.off, o.k); } };
    let last = 0; anims.push(t => { const dt = Math.min(.05, Math.max(0, t - last)); last = t; const tg = o.isOpen ? 1 : 0;
      if (o.k !== tg) { o.k = o.k < tg ? Math.min(tg, o.k + dt * .7) : Math.max(tg, o.k - dt * 2); for (const p of parts) p.m.position.copy(p.base).addScaledVector(p.off, o.k); }
      if (o.jit > 0 && !o.isOpen) for (const p of parts) { p.m.position.copy(p.base); p.m.position.x += (Math.random() - .5) * o.jit * (w < d ? 1 : .2); p.m.position.z += (Math.random() - .5) * o.jit * (w < d ? .2 : 1); p.m.rotation.z = (Math.random() - .5) * o.jit * .2; } });
    (info.gates || (info.gates = [])).push(o); return o;
  }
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
  // ---- high ground: a solid raised block with stairs down one side and a knee-high parapet on the rest ----
  // x, z in map units (scaled like addBox); w, d, h in metres. dir: stairs leave on 0 +x, 1 -x, 2 +z, 3 -z
  function perch(info, x, z, w, d, h, k, dir) {
    const s = 1 / SX, X = x * SX, Z = z * SX;
    addBox(x, 0, z, w * s, h, d * s, k);
    dbox(x, h, z, (w + .06) * s, .07, (d + .06) * s, MS.trim, false);
    const ux = dir === 0 ? 1 : dir === 1 ? -1 : 0, uz = dir === 2 ? 1 : dir === 3 ? -1 : 0, edge = ux ? w / 2 : d / 2;
    const n = Math.ceil(h / .46), sh = h / n, sw = Math.min(2.4, (ux ? d : w) - .6);
    for (let i = 0; i < n - 1; i++) { const hh = h - (i + 1) * sh, o = edge + i + .5; addBox((X + ux * o) * s, 0, (Z + uz * o) * s, (ux ? 1 : sw) * s, hh, (ux ? sw : 1) * s, k); }
    if (info.twoWay) { info.twoWay = false; for (let i = 0; i < n - 1; i++) { const hh = h - (i + 1) * sh, o = edge + i + .5; addBox((X - ux * o) * s, 0, (Z - uz * o) * s, (ux ? 1 : sw) * s, hh, (ux ? sw : 1) * s, k); }
      (info.perches || (info.perches = [])).push({ top: new V3(X, h, Z), foot: new V3(X - ux * (edge + n), 0, Z - uz * (edge + n)), up: new V3(X - ux * (edge - .4), h, Z - uz * (edge - .4)), h });
      (info.perches).push({ top: new V3(X, h, Z), foot: new V3(X + ux * (edge + n), 0, Z + uz * (edge + n)), up: new V3(X + ux * (edge - .4), h, Z + uz * (edge - .4)), h });
      for (const sd of [-1, 1]) for (const e of [-1, 1]) addBox((X + e * w / 4) * s, h, (Z + sd * (d / 2 - .15)) * s, (w / 4) * s, .62, .3 * s, k);
      return; }
    const ph = .62, pt = .3;
    if (ux) { addBox((X - ux * (w / 2 - pt / 2)) * s, h, Z * s, pt * s, ph, d * s, k); for (const sd of [-1, 1]) addBox((X - ux * w / 4) * s, h, (Z + sd * (d / 2 - pt / 2)) * s, (w / 2) * s, ph, pt * s, k); }
    else { addBox(X * s, h, (Z - uz * (d / 2 - pt / 2)) * s, w * s, ph, pt * s, k); for (const sd of [-1, 1]) addBox((X + sd * (w / 2 - pt / 2)) * s, h, (Z - uz * d / 4) * s, pt * s, ph, (d / 2) * s, k); }
    (info.perches || (info.perches = [])).push({ top: new V3(X - ux * w * .12, h, Z - uz * d * .12), foot: new V3(X + ux * (edge + n), 0, Z + uz * (edge + n)), up: new V3(X + ux * (edge - .4), h, Z + uz * (edge - .4)), h });
  }
  // world-space footprint of a perch incl. its stairs and some walking room
  function perchBox(X, Z, w, d, h, dir, pad = 1.4) {
    const n = Math.ceil(h / .46), ux = dir === 0 ? 1 : dir === 1 ? -1 : 0, uz = dir === 2 ? 1 : dir === 3 ? -1 : 0;
    let x0 = X - w / 2, x1 = X + w / 2, z0 = Z - d / 2, z1 = Z + d / 2;
    if (ux > 0) x1 += n; if (ux < 0) x0 -= n; if (uz > 0) z1 += n; if (uz < 0) z0 -= n;
    return [x0 - pad, x1 + pad, z0 - pad, z1 + pad];
  }
  const boxFree = ([x0, x1, z0, z1]) => !solids.some(b => b.min.y < 3 && b.max.x > x0 && b.min.x < x1 && b.max.z > z0 && b.min.z < z1);
  // drop `want` mirrored pairs of perches wherever the arena still has open floor
  function autoPerches(info, k, rng, want = 3, hs = [1.6, 2.2, 2.8], pad = 1.4, sz = [4, 6.5], ex = 7, mid = 7.5) {
    const H = 31 * SX; let placed = 0;
    for (let t = 0; t < 400 && placed < want; t++) {
      const X = (rng() * 2 - 1) * (H - ex), Z = (rng() * 2 - 1) * (H - 10);
      if (Math.hypot(X, Z) < mid) continue;
      const w = sz[0] + rng() * (sz[1] - sz[0]), d = sz[0] + rng() * (sz[1] - sz[0]), h = hs[(rng() * hs.length) | 0], dir = (rng() * 4) | 0;
      const A = perchBox(X, Z, w, d, h, dir, pad), B = perchBox(-X, -Z, w, d, h, dir ^ 1, pad);
      if (Math.max(Math.abs(A[2]), Math.abs(A[3])) > H - 8.5 || Math.max(Math.abs(A[0]), Math.abs(A[1])) > H - 2.5) continue;
      if (!boxFree(A) || !boxFree(B) || (A[0] < B[1] && B[0] < A[1] && A[2] < B[3] && B[2] < A[3])) continue;
      perch(info, X / SX, Z / SX, w, d, h, k, dir); perch(info, -X / SX, -Z / SX, w, d, h, k, dir ^ 1); placed++;
    }
    return placed;
  }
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
        autoPerches(info, 'plat', rng);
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
        autoPerches(info, 'metal', rng);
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
        autoPerches(info, 'stone', rng);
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
        autoPerches(info, 'plat', rng);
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
        autoPerches(info, 'sandBrick', rng);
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
        autoPerches(info, 'wood', rng);
        fillCover([(x, z, r) => addBox(x, 0, z, r ? .9 : 5, 1.2, r ? 5 : .9, 'snowWall'), (x, z) => addBox(x, 0, z, 2, 2.2, 2, 'ice'), (x, z) => pine(x, z, 1.1, true), (x, z) => { addBox(x, 0, z, 2, 2, 2, 'crate'); addBox(x + 1.6, 0, z + .4, 1.2, 1.2, 1.2, 'crate'); },
          (x, z, r) => addBox(x, 0, z, r ? 5 : 7, 3.2, r ? 7 : 5, 'wood')], rng);
      } },
    { small: .62, theme: { sky: [0x2a3a5a, 0xe0905a, 0x6a4a3a], fog: [0x8a6a5a, 40, 120], sun: [0xffb070, 2.2, -30, 30, 24], hemi: [0xffd8b0, 0x4a4040, .9] },
      build(info, rng) {
        // 비계 공장: a cramped yard of steel decks and stairs — whoever holds the top wins
        floorAndWalls('fAsphalt', 'rust'); trim(); spawnZones(); skylineCity(40); clouds(6, 60);
        info.twoWay = true; perch(info, 0, 0, 4.4, 4.4, 3.4, 'metal', 0);
        dbox(0, 3.47, 0, 1.2, 2.6, .12, MS.trim); collide(0, 3.47, 0, 1.2, 2.6, .12);
        autoPerches(info, 'metal', rng, 9, [1.6, 2.2, 2.8, 3.2], .75, [3, 4.4], 3, 3.5);
        autoPerches(info, 'plat', rng, 6, [1.0, 1.4], .6, [2.4, 3.4], 2.5, 3.5);
        // low cover between the decks
        for (let t = 0, n = 0; t < 120 && n < 8; t++) { const X = (rng() * 2 - 1) * 15, Z = (rng() * 2 - 1) * 12, r = rng() < .5, w = r ? .7 : 2.6, d = r ? 2.6 : .7;
          if (Math.hypot(X, Z) < 4 || !boxFree([X - w / 2 - 1, X + w / 2 + 1, Z - d / 2 - 1, Z + d / 2 + 1]) || !boxFree([-X - w / 2 - 1, -X + w / 2 + 1, -Z - d / 2 - 1, -Z + d / 2 + 1])) continue;
          for (const sg of [1, -1]) addBox(sg * X / SX, 0, sg * Z / SX, w / SX, 1.1, d / SX, rng() < .5 ? 'crate' : 'low'); n++; }
        lamp(-28, -28, 5, Math.PI / 4); lamp(28, 28, 5, -Math.PI * .75);
      } },
    { kind: 'lobby', theme: { sky: [0x16203f, 0x5a6390, 0x2a2438], fog: [0x22283c, 60, 190], sun: [0xdfe8ff, 1.6, -30, 40, 22], hemi: [0xdfe6ff, 0x5a5468, 2.0] }, shadow: 30,
      build(info) {
        // HQ: an indoor base of rooms joined by corridors (several ways round), the shop with its keeper, the ops room for
        // online play, the briefing room for matches, and the shooting range out the back
        const ROOMS = [
          // x0, x1, z0, z1, roofed
          [-12, 12, -10, 10, 1], [-6, 6, 10, 20, 1], [-26, -12, -2.5, 2.5, 1], [-40, -26, -12, 12, 1], [12, 26, -2.5, 2.5, 1], [26, 40, -12, 12, 1],
          [-3, 3, -24, -10, 1], [-14, 14, -36, -24, 1], [-4, 4, -48, -36, 1], [-36, -31, -48, -12, 1], [31, 36, -48, -12, 1], [-41, 41, -140, -48, 0],
        ];
        info.bounds = [-41, 41, -140, 20];
        // floor + roofs
        const ftex = mat('baseFloor').map.clone(); ftex.needsUpdate = true; ftex.repeat.set(40, 80);
        const fm = new THREE.MeshPhysicalMaterial({ map: ftex, roughness: .28, metalness: .15, clearcoat: .5, clearcoatRoughness: .2 }); fm.envMapIntensity = .9;
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(84, 164), fm); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, -61); fl.receiveShadow = true; group.add(fl);
        const rangeTex = mat('fConcrete').map.clone(); rangeTex.needsUpdate = true; rangeTex.repeat.set(36, 46);
        const rf = new THREE.Mesh(new THREE.PlaneGeometry(82, 92), new THREE.MeshStandardMaterial({ map: rangeTex, roughness: .6 })); rf.rotation.x = -Math.PI / 2; rf.position.set(0, .005, -94); rf.receiveShadow = true; group.add(rf);
        const roofM = new THREE.MeshStandardMaterial({ color: 0x1c2230, roughness: .7, metalness: .2 }), stripM = new THREE.MeshBasicMaterial({ color: 0xbfe6ff }), floorGlow = new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .55 });
        for (const [x0, x1, z0, z1, roof] of ROOMS) if (roof) {
          const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
          const r = new THREE.Mesh(new THREE.BoxGeometry(w, .4, d), roofM); r.position.set(cx, 6.2, cz); r.receiveShadow = true; group.add(r);
          solids.push({ min: new V3(x0, 6, z0), max: new V3(x1, 6.4, z1) });
          // ceiling light strips along the long side, guide lights along the floor of the corridors
          if (w >= d) for (const zz of d > 8 ? [cz - d / 4, cz + d / 4] : [cz]) dbox(cx, 5.96, zz, w - 1.5, .04, .22, stripM, false);
          else for (const xx of w > 8 ? [cx - w / 4, cx + w / 4] : [cx]) dbox(xx, 5.96, cz, .22, .04, d - 1.5, stripM, false);
          if (Math.min(w, d) <= 8) { if (w > d) for (const zz of [z0 + .25, z1 - .25]) dbox(cx, 0, zz, w - 1, .02, .08, floorGlow, false); else for (const xx of [x0 + .25, x1 - .25]) dbox(xx, 0, cz, .08, .02, d - 1, floorGlow, false); }
        }
        carve(ROOMS.map(r => [r[0], r[1], r[2], r[3], r[4] ? 6 : 0]), -42, -142, 84, 164, (cx, cz, w, d, top, open) => {
          const H = open ? 8 : 6.4, m = addBox(cx, 0, cz, w, H, d, open ? 'wall' : 'baseWall');
          if (!open) { m.castShadow = false; dbox(cx, 0, cz, w + .04, .3, d + .04, MS.trim, false); dbox(cx, 2.6, cz, w + .03, .06, d + .03, MS.glowT, false); dbox(cx, 5.4, cz, w + .03, .03, d + .03, MS.glowO, false); }
        });
        // automatic doors at every doorway
        for (const [x, z, w, a] of [[-12, 0, 5, 'z'], [-26, 0, 5, 'z'], [12, 0, 5, 'z'], [26, 0, 5, 'z'], [0, -10, 6, 'x'], [0, -24, 6, 'x'], [0, -36, 8, 'x'], [0, -48, 8, 'x'],
          [-33.5, -12, 5, 'x'], [33.5, -12, 5, 'x'], [-33.5, -48, 5, 'x'], [33.5, -48, 5, 'x']]) door(info, x, z, w, a);
        // floating holo screens in the hall corners
        { const scr = [['작전 현황', '온라인 서버 · 정상', '#2de2c9'], ['보급품', '상점 영업 중', '#ffd166'], ['훈련', '사격장 개방', '#7af7a8'], ['경보', '이상 신호 없음…?', '#b46bff']];
          const hg = new THREE.Group(); group.add(hg);
          [[-10.6, -8.6, Math.PI / 4], [10.6, -8.6, -Math.PI / 4], [-10.6, 8.6, Math.PI * .75], [10.6, 8.6, -Math.PI * .75]].forEach(([x, z, ry], i) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .82), new THREE.MeshBasicMaterial({ map: textTex(scr[i][0], scr[i][1], scr[i][2]), transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false })); m.position.set(x, 3.2, z); m.rotation.y = ry; hg.add(m);
            anims.push(t => { m.material.opacity = .78 + Math.sin(t * 2 + i) * .06 + (Math.sin(t * 37 + i * 9) > .97 ? -.4 : 0); m.position.y = 3.2 + Math.sin(t * 1.2 + i) * .05; });
          }); }
        // lintels over the doors into the open-air range, and an archway onto the screen alcove
        for (const [x, w] of [[0, 8], [-33.5, 5], [33.5, 5]]) { const m = addBox(x, 6, -47.5, w + .8, 2, 1, 'wall'); m.castShadow = false; }
        dbox(0, 5.4, 10.5, 12.2, .6, 1, DOOR.frame, false); dbox(0, 5.35, 10.5, 11.6, .05, 1.04, MS.glowT, false);
        for (const x of [-5.9, 5.9]) { dbox(x, 0, 10.5, .5, 5.4, 1, DOOR.frame, false); dbox(x, .2, 10.5, .06, 5, 1.04, MS.glowT, false); }
        // ---- HQ dressing ----
        {
          // light pillars in the hall corners
          const pilM = new THREE.MeshStandardMaterial({ color: 0x1a2030, roughness: .35, metalness: .6 });
          for (const [x, z] of [[-11, -9], [11, -9], [-11, 9], [11, 9]]) { dbox(x, 0, z, 1, 6, 1, pilM); dbox(x + (x > 0 ? -.51 : .51), .4, z, .04, 5.2, .18, MS.glowT, false); dbox(x, .4, z + (z > 0 ? -.51 : .51), .18, 5.2, .04, MS.glowO, false); collide(x, 0, z, 1, 6, 1); }
          // floor emblem: glowing rings round the monument
          const ringM = new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .5, depthWrite: false }), ringO = new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: .45, depthWrite: false });
          for (const [r, m] of [[4.2, ringM], [5.6, ringO], [7.4, ringM]]) { const o = new THREE.Mesh(new THREE.RingGeometry(r, r + .08, 72), m); o.rotation.x = -Math.PI / 2; o.position.y = .012; group.add(o); }
          const ticks = new THREE.Group(); ticks.position.y = .013; group.add(ticks);
          for (let i = 0; i < 24; i++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(.08, .6), ringM); t.rotation.x = -Math.PI / 2; const a = i / 24 * Math.PI * 2; t.position.set(Math.sin(a) * 6.5, 0, Math.cos(a) * 6.5); t.rotation.z = -a; ticks.add(t); }
          anims.push(t => { ticks.rotation.y = t * .15; ringM.opacity = .42 + Math.sin(t * 2) * .1; });
          // ceiling ring light over the monument
          const cr = new THREE.Mesh(new THREE.TorusGeometry(4, .07, 8, 72), new THREE.MeshBasicMaterial({ color: 0xbfe6ff })); cr.rotation.x = Math.PI / 2; cr.position.set(0, 5.9, 0); group.add(cr);
          // light pulses running along the corridor floor strips
          const pulseM = new THREE.SpriteMaterial({ map: glowTex, color: 0x2de2c9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
          const runs = [[-26, -12, 0, 'x'], [12, 26, 0, 'x'], [-24, -10, 0, 'z'], [-48, -36, 0, 'z'], [-48, -12, -33.5, 'z'], [-48, -12, 33.5, 'z']];
          const pulses = [];
          runs.forEach(([a0, a1, c, ax], k) => { for (const off of [-1, 1]) for (let j = 0; j < 2; j++) { const sp = new THREE.Sprite(pulseM); sp.scale.setScalar(.7); group.add(sp); pulses.push({ sp, a0, a1, c, ax, off: ax === 'x' ? off * 2.25 : off * (k >= 4 ? 2.25 : k === 2 ? 2.75 : 3.75), ph: j * .5 + k * .13 + (off > 0 ? .25 : 0) }); } });
          anims.push(t => { for (const p of pulses) { const u = ((t * .35 + p.ph) % 1 + 1) % 1, v = p.a0 + (p.a1 - p.a0) * u; if (p.ax === 'x') p.sp.position.set(v, .06, p.c + p.off); else p.sp.position.set(p.c + p.off, .06, v); } });
          // hex wall panels with a slow glow in the hall
          const hexTex = canvasTex((g, sz) => { g.fillStyle = '#0c1220'; g.fillRect(0, 0, sz, sz); g.strokeStyle = '#2de2c9'; g.lineWidth = 3; const r = sz / 8; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { const cx = x * r * 1.75 + (y % 2) * r * .87, cy = y * r * 1.5; g.globalAlpha = .25 + ((x * 7 + y * 3) % 5) * .12; g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; g.lineTo(cx + Math.cos(a) * r * .9, cy + Math.sin(a) * r * .9); } g.closePath(); g.stroke(); } });
          const hexM = new THREE.MeshBasicMaterial({ map: hexTex, transparent: true, opacity: .8 });
          for (const [x, z, ry] of [[-11.95, -4.5, Math.PI / 2], [-11.95, 4.5, Math.PI / 2], [11.95, -4.5, -Math.PI / 2], [11.95, 4.5, -Math.PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), hexM); m.position.set(x, 3, z); m.rotation.y = ry; group.add(m); }
          anims.push(t => { hexM.opacity = .6 + Math.sin(t * .8) * .2; });
          // ops room: holographic map table
          { const tb = new THREE.Group(); tb.position.set(29.5, 0, 0); group.add(tb); const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, .95, 24), pilM); base.position.y = .47; tb.add(base); const top = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshBasicMaterial({ color: 0x14304a })); top.rotation.x = -Math.PI / 2; top.position.y = .96; tb.add(top); collide(29.5, 0, 0, 2.6, 1, 2.6);
            const hm2 = new THREE.MeshBasicMaterial({ color: 0xb46bff, wireframe: true, transparent: true, opacity: .7 }); const globe = new THREE.Mesh(new THREE.SphereGeometry(.55, 16, 10), hm2); globe.position.y = 1.8; tb.add(globe);
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.1, .9, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xb46bff, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); beam.position.y = 1.4; tb.add(beam);
            anims.push(t => { globe.rotation.y = t * .6; globe.position.y = 1.8 + Math.sin(t * 1.4) * .06; beam.material.opacity = .1 + Math.sin(t * 3) * .04; }); }
          // shop neon sign
          { const n = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.1), new THREE.MeshBasicMaterial({ map: textTex('SUPPLY', '보급 · 상점', '#ffd166'), transparent: true })); n.position.set(-26.06, 4.4, 7); n.rotation.y = -Math.PI / 2; group.add(n); anims.push(t => { n.material.opacity = Math.sin(t * 23) > .96 ? .35 : 1; }); }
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
        for (const z of [-10, -7, 7, 10]) { addBox(39, 0, z, 1.2, 4.6, 2.4, 'dark'); for (let i = 0; i < 6; i++) { const led = dbox(38.38, .6 + i * .65, z + rand(-.8, .8), .02, .06, .14, Math.random() < .5 ? MS.glowT : MS.glowO, false); led.userData.dyn = true; anims.push(t => { led.visible = Math.sin(t * (3 + i) + z) > -.4; }); } }
        // shop: counter, shelves, the keeper
        addBox(-35, 0, 0, 1.2, 1.1, 8, 'wood'); dbox(-35, 1.1, 0, 1.4, .08, 8.2, MS.trim, false);
        addBox(-38.6, 0, -8, 1.6, 4, 5, 'woodDark');
        for (const [z, y, c] of [[-9, 1.2, 0x3a9bff], [-7, 2.4, 0xb46bff], [-8, 3.4, 0x2de2c9]]) { const b = mesh(new THREE.BoxGeometry(.7, .5, .9), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .35, roughness: .4 }), -37.7, y, z, false); }
        // the left bookshelf: an ordinary-looking bookcase... that swings open onto a dimensional rift
        { collide(-38.6, 0, 8, 1.6, 4, 5);
          const wd = mat('woodDark'), bookM = [0x7a2a24, 0x2a4a7a, 0x2f5a35, 0x8a6a2a, 0x4a2f5a, 0x6a6a6a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 }));
          const halves = [];
          for (const sd of [-1, 1]) {
            const hinge = new THREE.Group(); hinge.position.set(-37.8, 0, 8 + sd * 2.5); group.add(hinge);
            const half = new THREE.Group(); half.position.set(-.8, 0, -sd * 1.25); hinge.add(half);
            const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; half.add(o); return o; };
            box(.1, 4, 2.5, -.75, 2, 0, wd); box(1.6, 4, .1, 0, 2, sd * 1.2, wd); box(1.6, .12, 2.5, 0, 3.94, 0, wd);
            for (let r = 0; r < 4; r++) { const y = .1 + r * .98; box(1.6, .08, 2.5, 0, y, 0, wd); let z = -1.15; while (z < 1.1) { const bw = .07 + Math.random() * .09, bh = .55 + Math.random() * .3; box(.9 + Math.random() * .2, bh, bw, -.2, y + .04 + bh / 2, z + bw / 2, bookM[(Math.random() * bookM.length) | 0]); z += bw + .01; if (Math.random() < .06) z += .2; } }
            mergeStatic(half); halves.push({ g: hinge, sd });
          }
          // the rift behind it
          const fx = new THREE.Group(); fx.position.set(-39.25, 2.1, 8); fx.rotation.y = Math.PI / 2; fx.visible = false; group.add(fx);
          const swirl = canvasTex((g, s) => { g.translate(s / 2, s / 2); for (let a = 0; a < 6; a++) { g.rotate(Math.PI / 3); const gr = g.createLinearGradient(0, 0, s / 2, 0); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(120,40,255,0)'); g.strokeStyle = gr; g.lineWidth = 14; g.beginPath(); for (let t = 0; t < 1; t += .02) { const r = t * s * .48, an = t * 4.2; g.lineTo(Math.cos(an) * r, Math.sin(an) * r); } g.stroke(); } const r = g.createRadialGradient(0, 0, 0, 0, 0, s * .5); r.addColorStop(0, 'rgba(250,240,255,1)'); r.addColorStop(.35, 'rgba(150,70,255,.5)'); r.addColorStop(1, 'rgba(40,0,90,0)'); g.fillStyle = r; g.fillRect(-s / 2, -s / 2, s, s); });
          const discs = [0xb46bff, 0x46e8ff, 0xffffff].map((c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4 - i * .7, 3.4 - i * .7), new THREE.MeshBasicMaterial({ map: swirl, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.z = i * .02; fx.add(m); return m; });
          const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, .05, 8, 48), new THREE.MeshBasicMaterial({ color: 0xd6b0ff })); fx.add(ring);
          const seam = new THREE.Mesh(new THREE.PlaneGeometry(.03, 3.6), new THREE.MeshBasicMaterial({ color: 0xc48aff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); seam.position.set(-37.78, 2, 8); seam.rotation.y = Math.PI / 2; group.add(seam);
          info.portal = { c: new V3(-37.2, 0, 8), k: 0, near: 0 };
          anims.push(t => { const P = info.portal, e = P.k * P.k * (3 - 2 * P.k); for (const h of halves) h.g.rotation.y = h.sd * -1.75 * e; fx.visible = P.k > .02; fx.scale.setScalar(.2 + .8 * e); discs.forEach((d, i) => { d.rotation.z = t * (1.5 + i) * (i % 2 ? -1 : 1); d.material.opacity = e * (.9 - i * .15); }); ring.scale.setScalar(1 + Math.sin(t * 6) * .03); seam.material.opacity = Math.min(.9, P.near * .6 + Math.sin(t * 3) * .05 * P.near) * (1 - e); });
        }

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
        lamp(-40, -70, 5, Math.PI / 2); lamp(40, -90, 5, -Math.PI / 2); lamp(-40, -110, 5, Math.PI / 2); lamp(40, -130, 5, -Math.PI / 2);
        skylineCity(110); clouds(10, 80);
        info.spawn = { p: new V3(0, 0, 16), yaw: 0 }; info.spawnRange = { p: new V3(0, 0, -50), yaw: 0 };
      } },
    { kind: 'story', theme: { sky: [0x120a16, 0x4a2030, 0x20141a], fog: [0x18141a, 26, 115], sun: [0xff9a6a, 1.05, 40, 45, -30], hemi: [0xb8b4cc, 0x4a4850, 1.6] }, shadow: 60,
      build(info) {
        // 사립 해오름 고등학교, 4 floors + roof. Floors sit side by side (never above each other on the map grid) and are
        // joined by real staircases, so the zombie flow field stays 2-D while you climb.
        const F1 = 0, F2 = 4.5, F3 = 9, F4 = 13.5, RF = 18;
        const ROOMS = []; // [x0, x1, z0, z1, floorY, ceilH (0 = open sky), floor texture]
        const R = (x0, x1, z0, z1, y, ch, fk = 'lino') => { ROOMS.push([x0, x1, z0, z1, y, ch, fk]); };
        // 1F: 3-A, 3-B, corridor, east hall, south hall, side rooms (ambush doors), stair A up
        R(-9, 9, 6, 20, F1, 4.2, 'wood'); R(-1.2, 1.2, 4, 6, F1, 4.2);
        R(16, 34, 6, 20, F1, 4.2, 'wood'); R(23.8, 26.2, 4, 6, F1, 4.2);
        R(-34, -16, 6, 20, F1, 4.2, 'wood'); R(-26.2, -23.8, 4, 6, F1, 4.2);
        R(-40, 44, -2, 4, F1, 4.2);
        R(38, 44, -70, -2, F1, 4.2); R(-40, 44, -76, -70, F1, 4.2);
        R(26, 36, -34, -24, F1, 4.2); R(36, 38, -30, -28, F1, 4.2);
        R(26, 36, -62, -52, F1, 4.2); R(36, 38, -58, -56, F1, 4.2);
        R(-8, 8, -68, -58, F1, 4.2); R(-1, 1, -70, -68, F1, 4.2);
        R(-34, -22, -68, -58, F1, 4.2); R(-29, -27, -70, -68, F1, 4.2);
        R(-52, -40, -76, -70, F1, 8.7, 'stone');
        // 2F: landing, long corridor, auditorium (+ its doors), backstage stair B
        R(-58, -52, -76, -70, F2, 4.2); R(-130, -58, -76, -68, F2, 4.2);
        R(-126, -76, -60, -14, F2, 8.5, 'gymWood'); R(-104, -98, -68, -60, F2, 4.2);
        R(-84, -78, -14, -2, F2, 8.7, 'stone');
        // 3F: landing, corridor, multipurpose gym (boss), cafeteria, stair C
        R(-84, -78, -2, 6, F3, 4.2); R(-138, -56, 6, 12, F3, 4.2);
        R(-80, -56, 14, 40, F3, 6.5, 'gymWood'); R(-71, -65, 12, 14, F3, 4.2);
        R(-128, -98, 14, 40, F3, 4.2); R(-115, -111, 12, 14, F3, 4.2);
        R(-138, -132, 12, 24, F3, 8.7, 'stone');
        // 4F: approach, the big hall, roof stair D, stair hut, roof
        R(-138, -132, 24, 48, F4, 4.4); R(-138, -60, 48, 66, F4, 4.8);
        R(-66, -60, 66, 78, F4, 8.9, 'stone'); R(-66, -60, 78, 86, RF, 3.4);
        R(-100, -40, 86, 130, RF, 0, 'fAsphalt');
        info.bounds = [-140, 46, -78, 132];
        const X0 = -142, Z0 = -80, NX = 190, NZ = 214, cell = new Uint8Array(NX * NZ), fy = new Float32Array(NX * NZ), top = new Float32Array(NX * NZ);
        for (const [x0, x1, z0, z1, y, ch] of ROOMS) for (let z = Math.ceil(z0); z < z1; z++) for (let x = Math.ceil(x0); x < x1; x++) { const k = (x - X0) + (z - Z0) * NX; cell[k] = 1; fy[k] = y; top[k] = Math.max(top[k], y + (ch ? ch + .4 : 1.6)); }
        // walls: every empty cell next to a room, as tall as the tallest neighbour (parapets on the open roof)
        const code = new Int16Array(NX * NZ);
        for (let z = 1; z < NZ - 1; z++) for (let x = 1; x < NX - 1; x++) { const k = x + z * NX; if (cell[k]) continue; let h = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = k + dx + dz * NX; if (cell[q]) h = Math.max(h, top[q]); } if (h) code[k] = Math.round(h * 10); }
        const used = new Uint8Array(NX * NZ);
        for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
          const k = x + z * NX, h = code[k]; if (!h || used[k]) continue;
          let w = 1; while (x + w < NX && code[k + w] === h && !used[k + w]) w++;
          let d = 1; outer: while (z + d < NZ) { for (let i = 0; i < w; i++) { const q = x + i + (z + d) * NX; if (code[q] !== h || used[q]) break outer; } d++; }
          for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) used[x + i + (z + j) * NX] = 1;
          const H = h / 10, m = addBox(X0 + x + w / 2, 0, Z0 + z + d / 2, w, H, d, H > 20 ? 'brick' : 'schoolWall', H > 20 ? 2 : 4.4); m.castShadow = H > 18;
        }
        const grid = { X0, Z0, NX, NZ, cell, block(x, z, w, d, pad = .3) { for (let zz = Math.floor(z - d / 2 - pad); zz <= Math.ceil(z + d / 2 + pad) - 1; zz++) for (let xx = Math.floor(x - w / 2 - pad); xx <= Math.ceil(x + w / 2 + pad) - 1; xx++) { const q = (xx - X0) + (zz - Z0) * NX; if (q >= 0 && q < cell.length) cell[q] = 0; } } };
        info.grid = grid;
        // floors (raised floors are solid slabs), ceilings, light panels
        const flm = {};
        const flMat = (k, rep) => { const key = k + rep; if (!flm[key]) { const t = mat(k).map.clone(); t.needsUpdate = true; t.repeat.set(1 / rep, 1 / rep); t.wrapS = t.wrapT = THREE.RepeatWrapping; flm[key] = new THREE.MeshStandardMaterial({ map: t, roughness: k === 'gymWood' ? .35 : .7, metalness: 0 }); } return flm[key]; };
        const fl = (x0, x1, z0, z1, y, k, rep = 2) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (z1 - z0)); const m = new THREE.Mesh(g, flMat(k, rep)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y + .003, (z0 + z1) / 2); m.receiveShadow = true; group.add(m); if (y > 0) collide((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, y, z1 - z0); };
        const ceil = new THREE.MeshStandardMaterial({ color: 0xd2d0c6, roughness: .9 }), lampM = new THREE.MeshBasicMaterial({ color: 0xf4f1e0 });
        for (const [x0, x1, z0, z1, y, ch, fk] of ROOMS) {
          if (fk !== 'stone') fl(x0, x1, z0, z1, y, fk, fk === 'gymWood' ? 4 : fk === 'fAsphalt' ? 4 : 2);
          if (!ch) continue;
          const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = y + ch;
          const r = new THREE.Mesh(new THREE.BoxGeometry(w, .3, d), ceil); r.position.set(cx, ry + .15, cz); group.add(r); solids.push({ min: new V3(x0, ry, z0), max: new V3(x1, ry + .3, z1) });
          if (w * d > 20 && fk !== 'stone') for (let x = x0 + 3; x < x1 - 1; x += 6) for (let z = z0 + 2; z < z1 - 1; z += Math.max(4, d / 2)) dbox(x, ry - .05, z, 1.8, .05, .5, lampM, false);
        }
        // staircases: 1 m flat, then 11 slots rising .45 each (last one is the upper floor's height)
        const stepM = 'stone';
        const stairs = (x0, x1, z0, z1, axis, dir, y0, y1) => {
          const L = axis === 'x' ? x1 - x0 : z1 - z0, W = axis === 'x' ? z1 - z0 : x1 - x0;
          fl(x0, x1, z0, z1, y0, 'lino');
          for (let i = 0; i < L - 1; i++) {
            const h = Math.min((i + 1) * .45, y1 - y0), a = dir > 0 ? (axis === 'x' ? x0 : z0) + 1 + i : (axis === 'x' ? x1 : z1) - 2 - i;
            if (axis === 'x') addBox(a + .5, y0, (z0 + z1) / 2, 1, h, W, stepM); else addBox((x0 + x1) / 2, y0, a + .5, W, h, 1, stepM);
            if (axis === 'x') dbox(a + (dir > 0 ? .05 : .95), y0 + h, (z0 + z1) / 2, .1, .03, W, MS.glowO, false); else dbox((x0 + x1) / 2, y0 + h, a + (dir > 0 ? .05 : .95), W, .03, .1, MS.glowO, false);
          }
          // a handrail down the middle of wide flights
          if (W >= 6) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, Math.hypot(L - 2, y1 - y0), 6), MS.steel); const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; m.position.set(cx, (y0 + y1) / 2 + 1, cz); if (axis === 'x') m.rotation.z = Math.PI / 2 - Math.atan2(y1 - y0, L - 2) * -dir; else m.rotation.x = Math.PI / 2 - Math.atan2(y1 - y0, L - 2) * dir; group.add(m); }
        };
        stairs(-52, -40, -76, -70, 'x', -1, F1, F2);
        stairs(-84, -78, -14, -2, 'z', 1, F2, F3);
        stairs(-138, -132, 12, 24, 'z', 1, F3, F4);
        stairs(-66, -60, 66, 78, 'z', 1, F4, RF);
        const block = (x, z, w, d, h, k, y = 0) => { addBox(x, y, z, w, h, d, k); grid.block(x, z, w, d); };
        const deco = (x, y, z, w, h, d, m) => dbox(x, y, z, w, h, d, m, false);
        const label3 = (t, s, c, x, y, z, sc = 1.6) => label(t, s, c, x, y, z, sc);
        const doorM = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: .7 }), boardM = new THREE.MeshStandardMaterial({ color: 0x3a5a3a, roughness: .9 }), chalkM = mat('chalk'), winM = new THREE.MeshBasicMaterial({ color: 0x8aa0b8 }), darkM = new THREE.MeshBasicMaterial({ color: 0x0a0808 });
        // ---- classrooms 3-A / 3-B / 3-C ----
        const classroom = (cx, name, packed) => {
          for (const dx of [-6, -2, 2, 6]) for (const z of [9.5, 12, 14.5, 17]) {
            const x = cx + dx; if (packed && Math.random() < .3) { const g = new THREE.Group(); g.position.set(x, .38, z); g.rotation.set(Math.PI / 2 * .98, Math.random() * 3, 0); const t = new THREE.Mesh(new THREE.BoxGeometry(1.2, .05, .6), mat('wood')); g.add(t); group.add(g); continue; }
            addBox(x, 0, z, 1.2, .75, .6, 'wood'); deco(x, 0, z + .55, .45, .45, .45, MS.trim); grid.block(x, z + .2, 1.2, 1.2, .1);
          }
          block(cx, 18.6, 2.4, .9, 1, 'woodDark');
          deco(cx, 1.2, 19.85, 7, 2, .08, chalkM);
          for (const z of [9, 13, 17]) deco(cx + (cx < 0 && cx > -20 ? -8.9 : 8.9), 1.4, z, .06, 1.6, 2.2, winM);
          label3(name, '', '#f0e8d0', cx, 3.6, 4.6, 1.6);
        };
        classroom(0, '3-A'); classroom(25, '3-B', true); classroom(-25, '3-C');
        // 3-A: the barricade the students threw up against the door (shoved aside once the door is breached)
        for (const [x, z, r] of [[-2.2, 6.9, .3], [2.4, 7.1, -.2], [0, 7.6, 1.4]]) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r; const t = new THREE.Mesh(new THREE.BoxGeometry(1.2, .75, .6), mat('wood')); t.position.y = .375; t.castShadow = true; g.add(t); group.add(g); }
        // ---- 1F corridor: lockers, doors, boards, rubble at the dead end ----
        for (let x = -38; x < 43; x += .9) { if (Math.abs(x) < 2.2 || [-25, 25].some(d => Math.abs(x - d) < 2.2) || (x > 36 && x < 44)) continue; deco(x, 0, 3.72, .82, 1.9, .5, mat('metal')); }
        for (const x of [-20, -6, 8, 18]) deco(x, 1.4, -1.95, 2.6, 1.2, .06, boardM);
        for (let i = 0; i < 9; i++) { const s = rand(.8, 1.8); addBox(-38.5 + rand(-1, 1), 0, rand(-1.5, 3.5), s, s * .7, s, 'stone'); }
        grid.block(-38.5, 1, 4, 6);
        label3('비상계단 ✕', '무너짐', '#ff5a5a', -37, 3.2, 1, 1.6);
        // ---- chase route: east hall + south hall, crammed with obstacles (go round or vault the low ones) ----
        const lockerFall = (x, z, w, d) => { block(x, z, w, d, 1.2, 'metal'); };
        const deskPile = (x, z) => { block(x, z, 1.4, 1.4, 1.5, 'wood'); };
        const bench = (x, z, w, d) => { block(x, z, w, d, .85, 'woodDark'); };
        for (const [z, side] of [[-10, -1], [-17, 1], [-24, 0], [-36, -1], [-43, 1], [-50, 0], [-60, -1], [-66, 1]]) {
          if (side === 0) { deskPile(41, z); } else if (side < 0) lockerFall(39.8, z, 3.6, .9); else lockerFall(42.2, z, 3.6, .9);
        }
        bench(41, -30, 6, .6); bench(41, -55, 6, .6);
        for (const [x, side] of [[34, 1], [26, -1], [18, 0], [10, 1], [2, -1], [-6, 0], [-14, 1], [-20, -1], [-30, 0], [-36, 1]]) {
          if (side === 0) deskPile(x, -73); else if (side > 0) lockerFall(x, -71.8, .9, 3.6); else lockerFall(x, -74.2, .9, 3.6);
        }
        bench(22, -73, .6, 6); bench(-25, -73, .6, 6);
        // a janitor's cart and a vending machine knocked over
        block(43, -6, 1, 1.6, 1.1, 'dark'); deco(43, 1.1, -6, .9, .05, 1.5, MS.barrelY);
        block(-10, -71, 2, .9, 1.9, 'dark'); deco(-10, .9, -70.5, 1.6, .8, .05, new THREE.MeshBasicMaterial({ color: 0x5ac8ff }));
        // dark side rooms (the coach bursts out of these)
        for (const [x, z] of [[31, -29], [31, -57], [0, -63], [-28, -63]]) { for (let i = 0; i < 4; i++) addBox(x + rand(-3, 3), 0, z + rand(-3, 3), 1, 1, 1, 'crate'); }
        label3('창고', '', '#9a8a7a', 37.9, 3.4, -29, 1.2); label3('보건실', '', '#9a8a7a', 37.9, 3.4, -57, 1.2); label3('방송실', '', '#9a8a7a', 0, 3.4, -69.9, 1.2); label3('교무실', '', '#9a8a7a', -28, 3.4, -69.9, 1.2);
        label3('계단 ↑ 2층', '', '#ffd166', -44, 3.6, -70.4, 1.6);
        // ---- 2F corridor: lockers, broken windows, a toppled trophy case ----
        for (let x = -128; x < -60; x += .9) { if (x > -105 && x < -97) continue; deco(x, F2, -68.3, .82, 1.9, .5, mat('metal')); }
        for (const x of [-124, -112, -90, -76, -66]) deco(x, F2 + 1.4, -75.95, 3, 1.4, .06, winM);
        block(-86, -71, 2.4, .9, 1.8, 'woodDark', F2); block(-116, -73, 1.2, 1.2, 1.1, 'crate', F2); block(-70, -74, 2, .9, 1.1, 'low', F2);
        label3('강당', 'AUDITORIUM', '#ffd166', -101, F2 + 3.6, -68.4, 2);
        // ---- auditorium: rows of folding chairs, the stage, banners, the backstage exit ----
        const chairM = new THREE.MeshStandardMaterial({ color: 0x2a3a5a, roughness: .7 });
        for (let r = 0; r < 7; r++) for (let c = 0; c < 12; c++) { if (c === 5 || c === 6) continue; const x = -121 + c * 3.4, z = -54 + r * 3.6; if (Math.random() < .25) { const m = deco(x, F2, z, .5, .45, .5, chairM); m.rotation.set(Math.PI / 2, 0, Math.random() * 3); continue; } deco(x, F2, z, .5, .45, .5, chairM); deco(x, F2 + .45, z + .23, .5, .5, .05, chairM); }
        block(-104, -18, 38, 7, 1.2, 'woodDark', F2); addBox(-104, F2, -22.75, 10, .4, .5, 'woodDark'); addBox(-104, F2, -22.25, 10, .8, .5, 'woodDark');
        deco(-104, F2 + 1.2, -14.4, 38, 6.5, .1, new THREE.MeshStandardMaterial({ color: 0x6a1020, roughness: .9 }));
        label3('제 31회 해오름 축제', '', '#f0d080', -104, F2 + 6.2, -14.6, 3);
        label3('비상구 →', '무대 뒤', '#7af7a8', -81, F2 + 3.4, -14.6, 1.4);
        // the sad find: piles of school bags and a blanket where the 1st-years waited
        for (let i = 0; i < 16; i++) { const bp = deco(-118 + rand(0, 12), F2 + .12, -34 + rand(-4, 4), .35, .45, .2, new THREE.MeshStandardMaterial({ color: [0x2a3a6a, 0x7a2a2a, 0x2a2a2a, 0x3a5a3a, 0x6a4a8a][i % 5], roughness: .9 })); bp.rotation.set(Math.PI / 2, 0, Math.random() * 6); }
        deco(-112, F2 + .01, -34, 6, .02, 4, new THREE.MeshStandardMaterial({ color: 0x8a8a6a, roughness: 1 }));
        // ---- 3F: corridor, gym (PE boss), cafeteria (food + water) ----
        for (let x = -136; x < -58; x += .9) { if ((x > -116 && x < -110) || (x > -72 && x < -64) || (x > -85 && x < -77)) continue; deco(x, F3, 11.7, .82, 1.9, .5, mat('metal')); }
        label3('다목적 체육실', '', '#ffd166', -68, F3 + 3.6, 11.6, 1.6); label3('급식실', '', '#ffd166', -113, F3 + 3.6, 11.6, 1.6); label3('계단 ↑ 4층', '', '#ffd166', -135, F3 + 3.4, 11.6, 1.4);
        // gym: mats, vaulting horse, a ball cart, hoops
        for (const [x, z] of [[-74, 22], [-62, 30], [-70, 34]]) block(x, z, 3, 2, .35, 'plat', F3);
        block(-63, 20, 2.2, .9, 1.2, 'woodDark', F3); block(-75, 30, 1.6, 1.6, 1, 'crate', F3);
        for (const x of [-79.6, -56.4]) deco(x, F3 + 3.2, 27, .1, 1.1, 1.8, new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
        paint(-68, 27, 22, .12, MS.paintW);
        // cafeteria: long tables, a serving counter, the storeroom shelves
        for (const z of [20, 26, 32]) for (const x of [-122, -112]) block(x, z, 6, 1.2, .78, 'wood', F3);
        block(-102, 26, 1.2, 18, 1.1, 'metal', F3); deco(-102, F3 + 1.1, 26, 1.3, .05, 18.2, MS.steel);
        for (const z of [36.5, 38.5]) block(-116, z, 18, .8, 2.2, 'metal', F3);
        // ---- 4F: the long hall ----
        for (let x = -136; x < -62; x += .9) deco(x, F4, 65.7, .82, 1.9, .5, mat('metal'));
        for (const [x, z] of [[-120, 54], [-104, 60], [-92, 52], [-80, 58], [-112, 50]]) block(x, z, 2.2, .9, 1.1, 'low', F4);
        for (const [x, z] of [[-128, 60], [-96, 56], [-72, 52]]) block(x, z, 1.4, 1.4, 1.4, 'crate', F4);
        label3('옥상 ↑', '', '#7af7a8', -63, F4 + 3.6, 65.6, 1.6);
        // ---- roof: water tanks, AC units, the helipad ----
        { const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: .8 })); pad.rotation.x = -Math.PI / 2; pad.position.set(-70, RF + .02, 110); group.add(pad);
          const ring = new THREE.Mesh(new THREE.RingGeometry(6.2, 6.6, 48), new THREE.MeshBasicMaterial({ color: 0xf2d02a })); ring.rotation.x = -Math.PI / 2; ring.position.set(-70, RF + .03, 110); group.add(ring);
          const hM = new THREE.MeshBasicMaterial({ color: 0xf2f2ee }); for (const [w, d, x] of [[.7, 4, -1.4], [.7, 4, 1.4], [2.2, .7, 0]]) dbox(-70 + x, RF + .02, 110, w, .02, d, hM, false); }
        for (const [x, z] of [[-92, 96], [-48, 98], [-90, 124]]) { mesh(new THREE.CylinderGeometry(1.6, 1.6, 3, 16), MS.steel, x, RF + 1.5, z); collide(x, RF, z, 3, 3, 3); grid.block(x, z, 3, 3); }
        for (const [x, z] of [[-52, 120], [-84, 110], [-56, 104], [-78, 92]]) block(x, z, 2.2, 1.6, 1.4, 'metal', RF);
        info.heliPad = new V3(-70, RF, 110);
        // the rescue helicopter (flown in by main.js)
        { const g = new THREE.Group(); g.visible = false; group.add(g); g.userData.dyn = true;
          const bodyM = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: .4, metalness: .4 }), redM = new THREE.MeshStandardMaterial({ color: 0xc02020, roughness: .5 }), glassH = new THREE.MeshStandardMaterial({ color: 0x223040, roughness: .1, metalness: .6 });
          const b = new THREE.Mesh(new THREE.SphereGeometry(1.8, 16, 12), bodyM); b.scale.set(1, .85, 1.7); b.position.y = 1.8; g.add(b);
          const gl = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), glassH); gl.scale.set(.95, .7, .8); gl.position.set(0, 2, -1.7); g.add(gl);
          const st = new THREE.Mesh(new THREE.BoxGeometry(3.7, .25, 1.2), redM); st.position.set(0, 1.4, 0); g.add(st);
          const tail = new THREE.Mesh(new THREE.CylinderGeometry(.18, .45, 6, 10), bodyM); tail.rotation.x = Math.PI / 2; tail.position.set(0, 2.2, 5.2); g.add(tail);
          const fin = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.4, .9), redM); fin.position.set(0, 2.8, 8); g.add(fin);
          for (const sx of [-1.1, 1.1]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, 4.4), MS.black); sk.position.set(sx, .1, 0); g.add(sk); for (const z of [-1.2, 1.2]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.08, .9, .08), MS.black); l.position.set(sx * .9, .55, z); g.add(l); } }
          const rotor = new THREE.Group(); rotor.position.y = 3.55; g.add(rotor); for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(.3, .05, 11), MS.black); bl.rotation.y = i * Math.PI / 2 + .3; rotor.add(bl); }
          const tr = new THREE.Group(); tr.position.set(.25, 2.8, 8.2); g.add(tr); for (let i = 0; i < 2; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(.04, 1.8, .15), MS.black); bl.rotation.x = i * Math.PI / 2; tr.add(bl); }
          const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3030, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); beacon.scale.setScalar(2.5); beacon.position.set(0, .8, 0); g.add(beacon);
          info.heli = { g, rotor, tr, beacon };
          anims.push(t => { if (!g.visible) return; rotor.rotation.y = t * 26; tr.rotation.x = t * 40; beacon.visible = Math.floor(t * 3) % 2 === 0; }); }
        // ---- aftermath details: blood, paper, glass, flicker ----
        {
          const bloodTex = canvasTex((g, s) => { g.clearRect(0, 0, s, s); const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(70,6,4,${a})`); gr.addColorStop(.7, `rgba(90,10,6,${a * .8})`); gr.addColorStop(1, 'rgba(60,4,2,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
            blob(s / 2, s / 2, s * .3, .95); for (let i = 0; i < 26; i++) { const a = Math.random() * 7, d = s * (.15 + Math.random() * .3); blob(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (.02 + Math.random() * .07), .9); }
            g.strokeStyle = 'rgba(80,8,4,.85)'; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.lineWidth = s * .03; g.beginPath(); g.moveTo(s / 2, s / 2); const a = Math.random() * 7; g.lineTo(s / 2 + Math.cos(a) * s * .45, s / 2 + Math.sin(a) * s * .45); g.stroke(); } });
          bloodTex.wrapS = bloodTex.wrapT = THREE.ClampToEdgeWrapping; bloodTex.repeat.set(1, 1);
          const bm = new THREE.MeshStandardMaterial({ map: bloodTex, transparent: true, depthWrite: false, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2 });
          const decal = (x, z, sc, y = .015, wall) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), bm); if (wall === undefined) { m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 7; } else m.rotation.y = wall; m.position.set(x, y, z); group.add(m); };
          const spots = [[-3, 7.5, 0], [5, 13, 0], [0, 5, 0], [-18, 1.2, 0], [9, .8, 0], [24, 2.4, 0], [25, 12, 0], [20, 16, 0], [30, 9, 0], [41, -14, 0], [40, -40, 0], [42, -62, 0], [30, -73, 0], [6, -72, 0], [-18, -74, 0], [-46, -73, 0],
            [-70, -72, F2], [-92, -70, F2], [-120, -73, F2], [-101, -64, F2], [-110, -40, F2], [-96, -30, F2], [-88, -50, F2], [-81, -10, F2 + 2.3], [-100, 9, F3], [-70, 25, F3], [-120, 28, F3], [-134, 30, F4], [-110, 58, F4], [-84, 54, F4], [-63, 72, F4 + 2.6], [-70, 96, RF], [-56, 116, RF]];
          for (const [x, z, y] of spots) decal(x, z, rand(1.1, 2.3), y + .015);
          for (const [x, y, z, ry] of [[-10, 1.4, -1.94, 0], [17, 1.2, -1.94, 0], [-30, 1.6, 3.9, Math.PI], [43.9, 2, -12, -Math.PI / 2], [-110, F2 + 2, -75.9, 0], [-79.9, F3 + 2, 25, -Math.PI / 2]]) decal(x, z, 1.1, y, ry);
          const paperM = new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 1, side: THREE.DoubleSide });
          const papers = (x0, x1, z0, z1, y, n) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.21, .3), paperM); m.rotation.set(-Math.PI / 2, 0, Math.random() * 7); m.position.set(rand(x0, x1), y + .012 + Math.random() * .004, rand(z0, z1)); group.add(m); } };
          papers(-8, 8, 5, 19, 0, 20); papers(-38, 42, -1.5, 3.4, 0, 30); papers(17, 33, 7, 19, 0, 16); papers(38.5, 43.5, -68, -4, 0, 20); papers(-128, -60, -75, -69, F2, 24); papers(-136, -58, 7, 11, F3, 18); papers(-136, -62, 49, 65, F4, 24);
          const glassM = new THREE.MeshStandardMaterial({ color: 0x9ab8c8, roughness: .1, metalness: .2, transparent: true, opacity: .5 });
          for (const [x, z, y] of [[-27, 1, 0], [3, 1, 0], [27, 1, 0], [-124, -75, F2], [-90, -75, F2], [-66, -75, F2]]) for (let k = 0; k < 6; k++) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(rand(.08, .25), rand(.08, .3)), glassM); sh.rotation.set(-Math.PI / 2, 0, Math.random() * 6); sh.position.set(x + rand(-1, 1), y + .02, z + rand(-.6, .6)); group.add(sh); }
          const flick = new THREE.MeshBasicMaterial({ color: 0xf4f1e0 });
          for (const [x, y, z] of [[-18, 4.1, 1], [6, 4.1, 1], [0, 4.1, 12], [41, 4.1, -30], [10, 4.1, -73], [-100, F2 + 4.1, -72], [-104, F2 + 8.4, -36], [-90, F3 + 4.1, 9], [-100, F4 + 4.7, 57]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, .05, .5), flick); m.position.set(x, y, z); group.add(m); m.userData.dyn = true; }
          anims.push(t => { const on = Math.sin(t * 37) > -.2 && Math.sin(t * 5.3 + 1) > -.85 && !(Math.floor(t * 3) % 7 === 0 && Math.sin(t * 61) > 0); flick.color.setHex(on ? 0xf4f1e0 : 0x3a3830); });
          const tapeM = new THREE.MeshBasicMaterial({ color: 0xf2d02a, side: THREE.DoubleSide });
          for (const y of [1, 1.6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, .08), tapeM); m.position.set(-36.5, y, 1); m.rotation.y = Math.PI / 2; m.rotation.x = (y - 1.3) * .1; group.add(m); }
        }
        // gates: classroom doors, the stair shutters, auditorium doors, the roof door
        const G = {
          A: gate(info, 0, 5, 2.4, .25, 3, 'wood'), B: gate(info, 25, 5, 2.4, .25, 3, 'wood'),
          stairA: gate(info, -53, -73, .3, 6, 4.2, 'shutter', F2),
          aud: gate(info, -101, -64, 6, .3, 3.6, 'wood', F2), back: gate(info, -81, -13.6, 6, .3, 4.2, 'shutter', F2),
          stairB: gate(info, -81, -1.5, 6, .3, 4.2, 'shutter', F3), stairC: gate(info, -135, 12.4, 6, .3, 4.2, 'shutter', F3), roof: gate(info, -63, 85.6, 6, .3, 3.2, 'shutter', RF),
        };
        skylineCity(150); clouds(10, 70);
        info.spawn = { p: new V3(0, 0, 12.5), yaw: 0 };
        info.story = { G, F: [F1, F2, F3, F4, RF], heli: info.heli, heliPad: info.heliPad,
          students: [new V3(-4, 0, 11), new V3(4, 0, 11), new V3(-4, 0, 15.5), new V3(4, 0, 15.5)],
          // the coach's ambush doors along the chase: [trigger point the player passes, where he bursts out]
          ambush: [[new V3(41, 0, -22), new V3(37, 0, -29)], [new V3(41, 0, -48), new V3(37, 0, -57)], [new V3(8, 0, -73), new V3(0, 0, -69.2)], [new V3(-20, 0, -73), new V3(-28, 0, -69.2)]],
        };
      } },
  ];
  function build(i, scale = 1) {
    i = Math.max(0, Math.min(MAPS.length - 1, i | 0));
    for (const c of [...group.children]) { group.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !Object.values(matCache).includes(o.material) && !Object.values(MS).includes(o.material)) { if (o.material.map && !Object.values(matCache).some(m => m.map === o.material.map)) o.material.map.dispose(); o.material.dispose(); } }); }
    solids.length = 0; anims.length = 0;
    const M = MAPS[i], arena = !M.kind;
    SX = arena ? (M.small || Math.max(1, scale)) : 1; TV = Math.sqrt(SX);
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
    // lag: static map pieces sharing a material become one draw call
    info.merged = mergeStatic(group, o => o.material.transparent);
    return info;
  }
  const tick = t => { for (const f of anims) f(t); };
  return { group, solids, build, tick, count: MAP_INFO.length };
}
