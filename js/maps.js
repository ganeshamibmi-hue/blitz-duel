// Arena maps: themed geometry + collision boxes
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);

export const MAP_INFO = [
  { name: '선셋 기지', desc: '중앙 단상과 양쪽 망루가 있는 기본 아레나', color: '#ff7a3d' },
  { name: '컨테이너 야드', desc: '컨테이너 미로 · 근중거리 엄폐 싸움', color: '#2f6fb5' },
  { name: '고대 정원', desc: '돌기둥, 생울타리, 계단식 제단', color: '#6f9a4a' },
  { name: '모놀리스 광장', desc: '탁 트인 광장 · 거대한 석판 엄폐 · 점프패드', color: '#9a6fa8' },
  { name: '사막 메사', desc: '마주 보는 고원과 바위 첨탑 · 고저차 싸움', color: '#d59a62' },
];
export const LOBBY_MAP = 5, PRACTICE_MAP = 6;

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
  };
  const ROUGH = { hedge: 1, stone: .88, stoneDark: .88, sand: .9, crate: .62, low: .55, wall2: .6, plat: .5, dark: .55, metal: .4, rust: .7, lobbyWall: .45, conRed: .5, conBlue: .5, conGreen: .5, conYellow: .5 };
  const METAL = { metal: .6, plat: .25, conRed: .35, conBlue: .35, conGreen: .35, conYellow: .35, rust: .3, dark: .15 };
  function mat(k) {
    if (!matCache[k]) {
      const map = MATDEF[k]();
      const m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: k === 'hedge' || k.startsWith('stone') || k === 'sand' ? 2.5 : 1, roughness: ROUGH[k] ?? .7, metalness: METAL[k] ?? 0 });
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
    pallet: solid(0x9b7650, { roughness: .9, metalness: 0 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x9fc6e8, roughness: .05, metalness: 0, transmission: 0, transparent: true, opacity: .35, clearcoat: 1 }),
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
  function addBox(x, y, z, w, h, d, k, tile = 2) {
    const m = new THREE.Mesh(worldBox(w, h, d, k.startsWith('con') ? 2.6 : tile), mat(k));
    m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; group.add(m);
    solids.push({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2) });
  }
  const sym = (x, y, z, w, h, d, k) => { addBox(x, y, z, w, h, d, k); addBox(-x, y, -z, w, h, d, k); };
  const collide = (x, y, z, w, h, d) => solids.push({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2) });
  function mesh(geo, m, x, y, z, shadow = true) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; group.add(o); return o; }
  const dbox = (x, y, z, w, h, d, m, shadow = true) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, shadow);
  function barrel(x, z, m = MS.barrelR) {
    const g = new THREE.CylinderGeometry(.38, .38, 1.1, 20); mesh(g, m, x, .55, z);
    for (const y of [.22, .88]) mesh(new THREE.TorusGeometry(.385, .02, 6, 24), MS.trim, x, y, z, false).rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(.3, .3, .02, 16), MS.trim, x, 1.105, z, false); collide(x, 0, z, .76, 1.1, .76);
  }
  const symBarrel = (x, z, m) => { barrel(x, z, m); barrel(-x, -z, m); };
  function lamp(x, z, h = 4.2, rot = 0) {
    mesh(new THREE.CylinderGeometry(.07, .1, h, 10), MS.trim, x, h / 2, z); collide(x, 0, z, .22, h, .22);
    const arm = dbox(x + Math.sin(rot) * .35, h - .08, z + Math.cos(rot) * .35, .08, .08, .8, MS.trim, false); arm.rotation.y = rot;
    const hx = x + Math.sin(rot) * .7, hz = z + Math.cos(rot) * .7;
    dbox(hx, h - .25, hz, .34, .14, .5, MS.black, false).rotation.y = rot; dbox(hx, h - .28, hz, .26, .04, .4, MS.lampOn, false).rotation.y = rot;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 })); sp.scale.set(1.6, 1.6, 1); sp.position.set(hx, h - .35, hz); group.add(sp);
  }
  function tree(x, z, s = 1) {
    mesh(new THREE.CylinderGeometry(.16 * s, .24 * s, 2.4 * s, 10), MS.bark, x, 1.2 * s, z); collide(x, 0, z, .5 * s, 2.4 * s, .5 * s);
    for (let i = 0; i < 5; i++) { const r = rand(.9, 1.4) * s; const o = mesh(new THREE.IcosahedronGeometry(r, 1), i % 2 ? MS.leaf : MS.leaf2, x + rand(-.7, .7) * s, (2.6 + rand(0, 1.2)) * s, z + rand(-.7, .7) * s); o.rotation.set(rand(0, 3), rand(0, 3), 0); }
  }
  function pipeRun(x1, z1, x2, z2, y, r = .12, m = MS.steel) {
    const a = new V3(x1, y, z1), b = new V3(x2, y, z2), L = a.distanceTo(b);
    const o = mesh(new THREE.CylinderGeometry(r, r, L, 12), m, (x1 + x2) / 2, y, (z1 + z2) / 2, false);
    o.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
    for (let t = 0; t <= L; t += 4) { const p = a.clone().lerp(b, t / L); mesh(new THREE.CylinderGeometry(r * 1.4, r * 1.4, .1, 12), MS.trim, p.x, p.y, p.z, false).quaternion.copy(o.quaternion); }
  }
  function trim(half = 31, hgt = 8) {
    for (const [x, z, w, d] of [[0, -half + .05, 2 * half, .3], [0, half - .05, 2 * half, .3], [-half + .05, 0, .3, 2 * half], [half - .05, 0, .3, 2 * half]]) {
      dbox(x, 0, z, w, .45, d, MS.trim, false); dbox(x, hgt - .3, z, w, .3, d, MS.trim, false);
    }
    for (let t = -half + 6; t < half - 2; t += 8) for (const [x, z, w, d] of [[t, -half + .15, .5, .5], [t, half - .15, .5, .5], [-half + .15, t, .5, .5], [half - .15, t, .5, .5]]) dbox(x, 0, z, w, hgt, d, MS.trim, false);
  }
  function skylineCity(r0 = 48) {
    for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2 + rand(-.05, .05), r = r0 + rand(0, 40), w = rand(6, 14), h = rand(14, 48); const o = mesh(new THREE.BoxGeometry(w, h, w), i % 3 ? mat('windows') : MS.city, Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r, false); o.rotation.y = rand(0, 3); o.material.map && (o.material.map.repeat.set(1, h / 14)); }
  }
  function skylineMountains() {
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + rand(-.1, .1), r = rand(80, 120), h = rand(25, 60), w = rand(25, 45); mesh(new THREE.ConeGeometry(w, h, 7), MS.mount, Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r, false); if (h > 45) mesh(new THREE.ConeGeometry(w * .28, h * .28, 7), MS.snow, Math.cos(a) * r, h - 2 - h * .14 + .1, Math.sin(a) * r, false); }
    for (let i = 0; i < 40; i++) { const a = rand(0, Math.PI * 2), r = rand(38, 60); const o = mesh(new THREE.ConeGeometry(rand(1.5, 2.6), rand(5, 9), 8), MS.leaf, Math.cos(a) * r, 3, Math.sin(a) * r, false); }
  }
  function clouds(n = 14, y = 70) { for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: rand(.5, .9) })); const a = rand(0, 6.28), r = rand(60, 160); sp.position.set(Math.cos(a) * r, y + rand(-15, 25), Math.sin(a) * r); const sc = rand(40, 80); sp.scale.set(sc, sc / 2, 1); group.add(sp); } }
  function paint(x, z, w, d, m) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, .012, z); group.add(o); return o; }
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
    const tex = mat(fk).map.clone(); tex.needsUpdate = true; tex.repeat.set(32, 32);
    const fm = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1, roughness: fk === 'fGrass' ? .95 : .58, metalness: fk === 'fGrass' ? 0 : .05 }); fm.envMapIntensity = fk === 'fGrass' ? .3 : .75;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), fm); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; group.add(fl);
    addBox(0, 0, -32, 66, 8, 2, wk); addBox(0, 0, 32, 66, 8, 2, wk); addBox(-32, 0, 0, 2, 8, 62, wk); addBox(32, 0, 0, 2, 8, 62, wk);
  }
  const MAPS = [
    { theme: { sky: [0x2f6fd6, 0xb7dcf7, 0xe9cfae], fog: [0xc9dcee, 70, 190], sun: [0xfff0d8, 2.6, 28, 46, 18], hemi: [0xd6e8ff, 0x7a6450, .85] },
      build() {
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
      } },
    { theme: { sky: [0x4a6d8c, 0xc9d6df, 0xa9b3b8], fog: [0xbfcbd4, 50, 150], sun: [0xfff5e8, 2.1, -22, 44, 26], hemi: [0xdfe8f0, 0x5d6266, 1.0] },
      build() {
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
      } },
    { theme: { sky: [0x3d8be0, 0xf3e2b8, 0xe0c08a], fog: [0xf0dcb4, 60, 170], sun: [0xffe0b0, 2.8, 34, 30, -14], hemi: [0xfff0d0, 0x5f7a3a, .8] },
      build() {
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
      } },
    { theme: { sky: [0x1f2140, 0x9a6fa8, 0xe3a07a], fog: [0x7f6a8e, 45, 150], sun: [0xffb98a, 1.9, -36, 26, -20], hemi: [0xb8a8e0, 0x3a3048, .95] },
      build(info) {
        // MONOLITH PLAZA: wide-open floor, a handful of very tall slabs, almost no low clutter
        floorAndWalls('fAsphalt', 'metal'); trim(); spawnZones(); skylineCity(56); clouds(8, 90);
        lamp(-29, -29, 6, Math.PI / 4); lamp(29, 29, 6, -Math.PI * .75);
        addBox(0, 0, 0, 3, 11, 3, 'dark'); dbox(0, 11, 0, 3.3, .2, 3.3, MS.trim, false);
        sym(-10, 0, 7, 2, 9, 6, 'dark'); sym(11, 0, 15, 7, 8, 1.6, 'metal'); sym(-20, 0, -4, 1.6, 7, 8, 'metal');
        sym(20, 0, 19, 2.4, 10, 2.4, 'dark'); sym(-4, 0, 19, 5, 1.1, .7, 'low');
        sym(22, 0, 4, 6, 3, 6, 'plat'); for (let i = 0; i < 4; i++) sym(22, 0, 7.5 + i, 3, 2.4 - i * .6, 1, 'plat');
        for (const p of [[9, 0, 0], [-9, 0, 0]]) info.pads.push(new V3(...p));
      } },
    { theme: { sky: [0x3f8fe0, 0xf6d8a8, 0xd59a62], fog: [0xe8c49a, 55, 170], sun: [0xffd9a0, 3, 30, 38, 10], hemi: [0xffe6c4, 0x8a5a36, .8] },
      build(info) {
        // DESERT MESA: two raised mesas facing each other over an open canyon floor, rock spires for tall cover
        floorAndWalls('fConcrete', 'sand'); trim(31, 8); skylineMountains(); clouds(10, 70);
        sym(0, 0, 21, 22, 3.2, 7, 'sand'); for (let i = 0; i < 4; i++) sym(-14.5 + i, 0, 21, 1, 3.2 - (3 - i) * .8, 4, 'sand');
        sym(5, 3.2, 21, 2, 3, 2, 'stoneDark'); sym(-6, 3.2, 22, 3, 1.1, .8, 'stone');
        sym(-18, 0, 2, 2.6, 9, 2.6, 'stoneDark'); sym(7, 0, 6, 2.2, 7.5, 2.2, 'stone'); sym(-5, 0, -4, 1.6, 6, 3.4, 'stoneDark');
        sym(24, 0, -6, 3, 1, 1.4, 'stone'); sym(-12, 0, 10, .9, 1.2, 4, 'stone');
        for (const p of [[-22, 0, 9], [22, 0, -9]]) info.pads.push(new V3(...p));
      } },
    { kind: 'lobby', theme: { sky: [0x1d2b55, 0xe9a38a, 0x4a3a52], fog: [0x6b6a86, 60, 160], sun: [0xffc9a0, 1.6, -30, 30, 22], hemi: [0xc8d4ff, 0x4a3c48, .9] }, shadow: 26,
      build(info) {
        const H = 22; info.bounds = [-H + 1, H - 1, -H + 1, H - 1];
        const tex = mat('fLobby').map.clone(); tex.needsUpdate = true; tex.repeat.set(22, 22);
        const fm = new THREE.MeshPhysicalMaterial({ map: tex, roughness: .22, metalness: .1, clearcoat: .6, clearcoatRoughness: .15 }); fm.envMapIntensity = 1;
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * H, 2 * H), fm); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; group.add(fl);
        addBox(0, 0, -H, 2 * H + 2, 7, 2, 'lobbyWall'); addBox(0, 0, H, 2 * H + 2, 7, 2, 'lobbyWall'); addBox(-H, 0, 0, 2, 7, 2 * H, 'lobbyWall'); addBox(H, 0, 0, 2, 7, 2 * H, 'lobbyWall');
        trim(H - 1, 7);
        for (const z of [-H + 1.05, H - 1.05]) for (let x = -16; x <= 16; x += 8) { dbox(x, 2.4, z, 5, 2.6, .1, MS.glass, false); dbox(x, 2.3, z, 5.2, .1, .14, MS.trim, false); }
        for (const x of [-H + 1.05, H - 1.05]) dbox(x, 6.2, 0, .1, .12, 2 * H - 4, MS.glowT, false);
        skylineCity(40); clouds(12, 70);
        // central monument
        addBox(0, 0, 0, 5, .5, 5, 'plat'); addBox(0, .5, 0, 3, .5, 3, 'plat');
        mesh(new THREE.CylinderGeometry(.9, 1.1, 1.6, 8), MS.marble, 0, 1.8, 0); collide(0, 1, 0, 1.8, 1.6, 1.8);
        const holo = new THREE.Group(); holo.position.set(0, 4.2, 0); group.add(holo);
        const hm = new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .55, wireframe: true });
        holo.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), hm)); const hr = new THREE.Mesh(new THREE.TorusGeometry(1.8, .03, 6, 64), new THREE.MeshBasicMaterial({ color: 0xff5a1f })); hr.rotation.x = Math.PI / 2; holo.add(hr);
        anims.push(t => { holo.rotation.y = t * .5; holo.children[0].rotation.x = t * .3; hr.rotation.z = t; holo.position.y = 4.2 + Math.sin(t) * .15; });
        label('BLITZ DUEL', '로비', '#ff5a1f', 0, 6.4, 0, 5);
        // pads
        padZone(-9, -12, '#7af7a8', '연습장', '사격장 · 이동 연습', 'practice', info.zones);
        padZone(0, -12, '#ff5a1f', '매치 시작', '모드 · 인원 · 맵 선택', 'match', info.zones);
        padZone(9, -12, '#2de2c9', '장비', '로드아웃 변경', 'loadout', info.zones);
        padZone(-10, 11, '#ffd166', '상점', '스킨 · 캐릭터 · 래핑 · 피니셔', 'shop', info.zones);
        padZone(10, 11, '#b46bff', '온라인', '친구와 함께 플레이', 'online', info.zones);
        // shooting corner
        addBox(13, 0, 2, .5, 1.1, 12, 'low'); label('사격 연습', '자유롭게 쏴 보세요', '#f2c14e', 13, 2.4, 2, 2.6);
        for (const z of [-3, 2, 7]) info.dummies.push({ p: new V3(18.5, 0, z), yaw: Math.PI / 2 });
        // seating, plants, pillars
        for (const [x, z] of [[-15, 4], [-15, -2], [-15, 10]]) { dbox(x, .4, z, .6, .1, 3, MS.pallet); dbox(x, 0, z - 1.2, .5, .4, .2, MS.trim); dbox(x, 0, z + 1.2, .5, .4, .2, MS.trim); collide(x, 0, z, .6, .5, 3); }
        for (const [x, z] of [[-7, 7], [7, 7], [-7, -5], [7, -5]]) { mesh(new THREE.CylinderGeometry(.45, .35, .7, 14), MS.trim, x, .35, z); collide(x, 0, z, .8, .7, .8); const b = mesh(new THREE.IcosahedronGeometry(.7, 1), MS.leaf2, x, 1.2, z); b.scale.y = 1.2; }
        for (const [x, z] of [[-H + 3, -H + 3], [H - 3, -H + 3], [-H + 3, H - 3], [H - 3, H - 3]]) addBox(x, 0, z, 1.4, 7, 1.4, 'dark');
        lamp(-6, 15, 4.2, 0); lamp(6, 15, 4.2, 0);
        dbox(-H + 1.1, 1.5, -8, .1, 3, 7, new THREE.MeshBasicMaterial({ map: textTex('BLITZ DUEL', '1v1 ~ 5v5 · FFA · 건게임 · TDM', '#2de2c9', 512, 160) }), false).rotation.y = 0;
        info.spawn = { p: new V3(0, 0, 14), yaw: 0 };
      } },
    { kind: 'practice', theme: { sky: [0x3c7fd8, 0xcfe4f5, 0xdcd2c2], fog: [0xd2e0ec, 80, 220], sun: [0xfff2dc, 2.5, 24, 50, 30], hemi: [0xdbe9ff, 0x7a6a58, .9] }, shadow: 64,
      build(info) {
        const W = 16, Z0 = -66, Z1 = 46, L = Z1 - Z0, ZC = (Z0 + Z1) / 2; info.bounds = [-W + 1, W - 1, Z0 + 1, Z1 - 1];
        const tex = mat('fConcrete').map.clone(); tex.needsUpdate = true; tex.repeat.set(W, L / 2);
        const fm = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, roughness: .6 }); fm.envMapIntensity = .7;
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, L), fm); fl.rotation.x = -Math.PI / 2; fl.position.z = ZC; fl.receiveShadow = true; group.add(fl);
        addBox(0, 0, Z0, 2 * W + 2, 8, 2, 'wall'); addBox(0, 0, Z1, 2 * W + 2, 8, 2, 'wall'); addBox(-W, 0, ZC, 2, 8, L, 'wall'); addBox(W, 0, ZC, 2, 8, L, 'wall');
        skylineCity(70); clouds(12, 70);
        for (let d = 10; d <= 100; d += 10) { const z = 40 - d; if (z < Z0 + 2) break; paint(0, z, 2 * W - 2, .12, MS.paintW); floorText(d + 'm', -W + 3, z + .9, 2.4); }
        // static targets at fixed distances (face the spawn)
        for (const [x, d] of [[0, 10], [-4, 20], [4, 35], [0, 55], [0, 80]]) { info.dummies.push({ p: new V3(x, 0, 40 - d), yaw: Math.PI }); label(d + 'm', '', '#f2c14e', x, 2.7, 40 - d, 1.4); }
        info.dummies.push({ p: new V3(0, 0, 28), yaw: Math.PI, move: { amp: 6, speed: .9 } }); label('이동 표적', '', '#ff5a1f', -8, 2.6, 28, 2);
        info.dummies.push({ p: new V3(0, 0, 10), yaw: Math.PI, move: { amp: 8, speed: 1.5 } });
        info.dummies.push({ p: new V3(-11, 0, 30), yaw: 0 }); label('백스탭 연습', '등 뒤에서 칼로', '#2de2c9', -11, 2.8, 30, 2.4);
        // movement course on the right: ledges for rocket / double jumps
        addBox(12.5, 0, 26, 5, 2.5, 3, 'plat'); addBox(12.5, 0, 19, 5, 4.5, 3, 'plat'); addBox(12.5, 0, 12, 5, 6.5, 3, 'plat');
        addBox(12.5, 0, 33, 5, 8, 1, 'wall2'); label('RPG · 더블 점프', '벽 / 발밑 로켓 점프', '#ff5a1f', 12.5, 9.2, 26, 3);
        info.pads.push(new V3(8.5, 0, 30));
        // grenade / cover area
        for (const [x, z] of [[-8, 4], [-4, 0], [-10, -6]]) addBox(x, 0, z, 3, 1.1, .6, 'low');
        addBox(6, 0, -10, 2, 2, 2, 'crate'); addBox(-6, 0, -24, 2, 2, 2, 'crate'); addBox(8, 0, -38, 4, 1.1, .6, 'low');
        lamp(-W + 1.2, 10, 5, Math.PI / 2); lamp(W - 1.2, -10, 5, -Math.PI / 2); lamp(-W + 1.2, -30, 5, Math.PI / 2);
        padZone(9, 41.5, '#ff5a1f', '로비로', '연습 종료', 'lobby', info.zones);
        padZone(-9, 41.5, '#2de2c9', '장비', '로드아웃 변경', 'loadout', info.zones);
        info.spawn = { p: new V3(0, 0, 40), yaw: 0 };
      } },
  ];
  function build(i) {
    i = Math.max(0, Math.min(MAPS.length - 1, i | 0));
    for (const c of [...group.children]) { group.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !Object.values(matCache).includes(o.material) && !Object.values(MS).includes(o.material)) { if (o.material.map && !Object.values(matCache).some(m => m.map === o.material.map)) o.material.map.dispose(); o.material.dispose(); } }); }
    solids.length = 0; anims.length = 0;
    const M = MAPS[i], info = { kind: M.kind || 'arena', zones: [], dummies: [], pads: [], spawn: null, half: 31, bounds: [-31, 31, -31, 31], shadow: M.shadow || 40 };
    M.build(info);
    const t = M.theme;
    sky.material.uniforms.top.value.set(t.sky[0]); sky.material.uniforms.mid.value.set(t.sky[1]); sky.material.uniforms.bot.value.set(t.sky[2]);
    scene.fog.color.set(t.fog[0]); scene.fog.near = t.fog[1]; scene.fog.far = t.fog[2];
    sun.color.set(t.sun[0]); sun.intensity = t.sun[1]; sun.position.set(t.sun[2], t.sun[3], t.sun[4]);
    const S = info.shadow; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, far: 200 }); sun.shadow.camera.updateProjectionMatrix();
    if (info.kind === 'practice') sun.target.position.set(0, 0, -10); else sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
    hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2];
    group.traverse(o => { if (o.isMesh) o.matrixAutoUpdate = true; });
    return info;
  }
  const tick = t => { for (const f of anims) f(t); };
  return { group, solids, build, tick, count: 5 };
}
