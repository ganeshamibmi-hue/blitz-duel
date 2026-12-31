// Arena maps: themed geometry + collision boxes
import * as THREE from '../three.module.js';
import { mergeStatic, fuse } from './models.js';
import { ANNEX_ROOMS, YARD, buildAnnex } from './annex.js';
import { createLevels } from './levels.js';
import { buildMega, MEGA } from './mega.js';
import { buildTower, TOWER } from './tower.js';
import { buildRange, buildUses } from './facility.js';
import { buildOutside } from './school.js';
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);

export const MAP_INFO = [
  { name: '선셋 기지', desc: '순환 데크와 망루', color: '#ff7a3d' },
  { name: '컨테이너 야드', desc: '컨테이너와 2층 통로', color: '#2f6fb5' },
  { name: '고대 정원', desc: '회랑과 제단', color: '#6f9a4a' },
  { name: '모놀리스 광장', desc: '고가 다리', color: '#9a6fa8' },
  { name: '사막 유적', desc: '피라미드', color: '#d59a62' },
  { name: '설원 전초기지', desc: '오두막과 언 연못', color: '#8fd3ff' },
  { name: '비계 공장', desc: '작고 높은 맵', color: '#e0b040' },
  { name: '메가플렉스', desc: '층마다 다른 세계 · 7층', color: '#46e8ff', huge: true },
];
export const LOBBY_MAP = 8, PRACTICE_MAP = 8, STORY_MAP = 9, ONLINE_MAP = 7;
// seeded random for anything solid, so every player in an online room gets the very same map
const seeded = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// the base by day, at dusk and at night (sleeping in a bed moves the clock)
export const LOBBY_TIME = {
  day: { sky: [0x2f7fd0, 0xb4dcf0, 0xb4dcf0], fog: [0xb4dcf0, 140, 390], sun: [0xfff2dc, 2.3, -34, 46, 26], hemi: [0xffffff, 0xa8a49c, 2.7] },
  sunset: { sky: [0x3a4a8c, 0xf8a47c, 0xf8a47c], fog: [0xf0a080, 130, 390], sun: [0xffc48a, 2.1, -52, 24, 18], hemi: [0xffeedd, 0x968c92, 2.7] },
  night: { sky: [0x0b1330, 0x2c3862, 0x2c3862], fog: [0x2c3862, 110, 390], sun: [0xc4d4ff, 1.1, -40, 40, 20], hemi: [0xe8ecff, 0x7f8294, 2.5] },
};
export function createMaps({ scene, renderer, sky, sun, hemi }) {
  const group = new THREE.Group(); scene.add(group);
  const solids = [];
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const texCache = {}, matCache = {};
  function canvasTex(draw) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g0 = c.getContext('2d'); g0.scale(2, 2); draw(g0, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
  }
  function noise(g, s, n = 2200, a = .06) { for (let i = 0; i < n; i++) { const v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rand(.02, a)})`; g.fillRect(Math.random() * s, Math.random() * s, rand(1, 3), rand(1, 3)); } }
  const TEX = {
    grid: (base, line, sub, stripe) => canvasTex((g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const q = s / 2, X = x * q, Y = y * q; g.fillStyle = shade(base, rand(-7, 7)); g.fillRect(X, Y, q, q); const gr = g.createLinearGradient(X, Y, X + q * .3, Y + q); gr.addColorStop(0, 'rgba(255,255,255,.09)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.13)'); g.fillStyle = gr; g.fillRect(X, Y, q, q); }
      for (let i = 0; i < 9; i++) { const x = rand(0, s), y = rand(0, s), r = rand(18, 60), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(30,24,18,${rand(.03, .09)})`); gr.addColorStop(1, 'rgba(30,24,18,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      noise(g, s, 3600, .05);
      if (stripe) { g.fillStyle = stripe; g.fillRect(0, s * .44, s, s * .12); g.fillStyle = base; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(i * 26, s * .56); g.lineTo(i * 26 + 13, s * .56); g.lineTo(i * 26 + 26, s * .44); g.lineTo(i * 26 + 13, s * .44); g.fill(); } }
      for (const [w, col, o] of [[3.2, line, 0], [1, 'rgba(0,0,0,.42)', 0], [1, 'rgba(255,255,255,.22)', 2]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (const k of [0, s / 2, s]) { g.moveTo(k + o, 0); g.lineTo(k + o, s); g.moveTo(0, k + o); g.lineTo(s, k + o); } g.stroke(); }
      for (const X of [0, s / 2]) for (const Y of [0, s / 2]) for (const [a, b] of [[9, 9], [s / 2 - 9, 9], [9, s / 2 - 9], [s / 2 - 9, s / 2 - 9]]) { g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(X + a, Y + b, 2.4, 0, 7); g.fill(); g.fillStyle = sub; g.beginPath(); g.arc(X + a - .5, Y + b - .6, 1.7, 0, 7); g.fill(); }
      for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${rand(.04, .13)})`; g.lineWidth = rand(.4, 1); const x = rand(0, s), y = rand(0, s), a = rand(-.5, .5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * rand(8, 40), y + Math.sin(a) * rand(8, 40)); g.stroke(); }
    }),
    // smooth plaster / tile for the mall
    plaster: (base, band) => canvasTex((g, s) => { g.fillStyle = base; g.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { const x = rand(0, s), y = rand(0, s), r = rand(20, 80), gr = g.createRadialGradient(x, y, 0, x, y, r), v = Math.random() < .5 ? 0 : 255; gr.addColorStop(0, `rgba(${v},${v},${v},.045)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } noise(g, s, 3000, .04); if (band) { g.fillStyle = band; g.fillRect(0, s * .82, s, s * .05); } g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, .7); g.lineTo(s, .7); g.moveTo(.7, 0); g.lineTo(.7, s); g.stroke(); }),
    terrazzo: (base, cols) => canvasTex((g, s) => { g.fillStyle = base; g.fillRect(0, 0, s, s); for (let i = 0; i < 900; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.globalAlpha = rand(.3, .8); g.beginPath(); g.ellipse(rand(0, s), rand(0, s), rand(.8, 3.2), rand(.6, 2), rand(0, 3), 0, 7); g.fill(); } g.globalAlpha = 1; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.5; for (const k of [0, s / 2]) { g.beginPath(); g.moveTo(k + .7, 0); g.lineTo(k + .7, s); g.moveTo(0, k + .7); g.lineTo(s, k + .7); g.stroke(); } }),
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
    schoolWall: () => canvasTex((g, s) => { g.fillStyle = '#d9d2bf'; g.fillRect(0, 0, s, s); for (let i = 0; i < 26; i++) { const x = rand(0, s), y = rand(0, s * .7), r = rand(14, 60), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${Math.random() < .6 ? '70,56,36' : '255,250,236'},${rand(.04, .1)})`); gr.addColorStop(1, 'rgba(80,60,40,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < 9; i++) { const x = rand(0, s), h = rand(20, 80), gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(60,44,26,.2)'); gr.addColorStop(1, 'rgba(60,44,26,0)'); g.fillStyle = gr; g.fillRect(x, 0, rand(1, 4), h); }
      const T = s / 12, y0 = s * .72; g.fillStyle = '#2f4a40'; g.fillRect(0, y0, s, s - y0); for (let y = 0; y < 3; y++) for (let x = 0; x < 12; x++) { g.fillStyle = shade('#4f7564', rand(-9, 9)); g.fillRect(x * T + .7, y0 + 5 + y * T + .7, T - 1.4, T - 1.4); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x * T + 1, y0 + 5 + y * T + 1, T - 2, 1.4); }
      g.fillStyle = '#6b5238'; g.fillRect(0, y0 - 1, s, 5); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, y0 - 1, s, 1); g.fillStyle = '#2a2622'; g.fillRect(0, s * .975, s, s * .025); noise(g, s, 1800, .035); }),
    ceilTile: () => canvasTex((g, s) => { g.fillStyle = '#cfcdc4'; g.fillRect(0, 0, s, s); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(70,66,58,${rand(.12, .4)})`; g.fillRect(rand(0, s), rand(0, s), 1, 1); } g.strokeStyle = '#8b887e'; g.lineWidth = 3; for (const k of [0, s / 2, s]) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, s); g.moveTo(0, k); g.lineTo(s, k); g.stroke(); } }),
    nightWin: () => canvasTex((g, s) => { const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#1c1220'); gr.addColorStop(.55, '#6a2430'); gr.addColorStop(1, '#2a1418'); g.fillStyle = gr; g.fillRect(0, 0, s, s); for (let x = 0; x < s;) { const w = rand(16, 40), h = rand(30, 120); g.fillStyle = '#120c12'; g.fillRect(x, s - h, w, h); for (let k = 0; k < 6; k++) { g.fillStyle = Math.random() < .4 ? '#d9a050' : '#1e1620'; g.fillRect(x + rand(2, w - 5), s - rand(6, h - 4), 3, 4); } x += w; } g.fillStyle = 'rgba(200,220,255,.07)'; g.beginPath(); g.moveTo(s * .1, 0); g.lineTo(s * .45, 0); g.lineTo(s * .15, s); g.lineTo(-s * .2, s); g.fill(); }),
    notice: () => canvasTex((g, s) => { g.fillStyle = '#8a6844'; g.fillRect(0, 0, s, s); noise(g, s, 2600, .1); const C = ['#f0ece0', '#e8d9a0', '#bcd4e4', '#e6bcb4', '#c8dcb8']; for (let i = 0; i < 15; i++) { g.save(); g.translate(rand(24, s - 24), rand(24, s - 24)); g.rotate(rand(-.09, .09)); const w = rand(28, 52), h = rand(34, 62); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-w / 2 + 2, -h / 2 + 2, w, h); g.fillStyle = C[i % 5]; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = 'rgba(40,40,50,.55)'; g.fillRect(-w / 2 + 4, -h / 2 + 5, w - 8, 4); for (let k = 13; k < h - 5; k += 4) g.fillRect(-w / 2 + 4, -h / 2 + k, rand(w * .5, w - 8), 1.3); g.fillStyle = '#c03a30'; g.beginPath(); g.arc(0, -h / 2 + 3, 2, 0, 7); g.fill(); g.restore(); } }),
    oldConc: () => canvasTex((g, s) => { g.fillStyle = '#7d776d'; g.fillRect(0, 0, s, s); for (let i = 0; i < 30; i++) { const x = rand(0, s), y = rand(0, s), r = rand(12, 60), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${Math.random() < .7 ? '34,30,28' : '176,168,150'},${rand(.06, .22)})`); gr.addColorStop(1, 'rgba(40,36,32,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } g.strokeStyle = 'rgba(28,24,22,.55)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); g.lineWidth = 1; for (let i = 0; i < 5; i++) { let x = rand(0, s), y = rand(0, s); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += rand(-22, 22); y += rand(-22, 22); g.lineTo(x, y); } g.stroke(); } g.fillStyle = 'rgba(74,86,42,.55)'; for (let i = 0; i < 40; i++) g.fillRect(rand(0, s), Math.random() < .5 ? rand(0, 5) : rand(s - 5, s), rand(1, 4), rand(1, 4)); noise(g, s, 3200, .09); }),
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
    mallWall: () => TEX.plaster('#d8d3c8', '#2de2c9'), mallWall2: () => TEX.plaster('#7f8fa8', '#ff8a3a'), mallWall3: () => TEX.plaster('#c98f6a', '#46e8ff'), mallFloor: () => TEX.terrazzo('#b9b4aa', ['#8a857c', '#e8e4da', '#5a6a72', '#c7825a']), mallFloor2: () => TEX.terrazzo('#39424f', ['#5c6a7d', '#2de2c9', '#222831', '#8a96a8']), mallRail: () => TEX.plaster('#4a5566'), mallShelf: () => TEX.planks('#a8764a'),
    hedge: () => TEX.hedge(),
    carpet: () => canvasTex((g, s) => { g.fillStyle = '#5a1f28'; g.fillRect(0, 0, s, s); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.save(); g.translate((x + .5) * s / 2, (y + .5) * s / 2); g.rotate(Math.PI / 4); g.strokeStyle = '#8a4a34'; g.lineWidth = 3; g.strokeRect(-34, -34, 68, 68); g.fillStyle = '#7a3428'; g.fillRect(-20, -20, 40, 40); g.strokeStyle = '#c89a4a'; g.lineWidth = 1.5; g.strokeRect(-26, -26, 52, 52); g.restore(); } noise(g, s, 5200, .09); }),
    arcade: () => canvasTex((g, s) => { g.fillStyle = '#12101f'; g.fillRect(0, 0, s, s); const C = ['#ff4fd8', '#46e8ff', '#ffd166', '#7af7a8', '#b46bff']; for (let i = 0; i < 26; i++) { g.save(); g.translate(rand(10, s - 10), rand(10, s - 10)); g.rotate(rand(0, 6)); g.strokeStyle = C[i % 5]; g.globalAlpha = .75; g.lineWidth = 2.5; g.beginPath(); if (i % 4 === 0) g.arc(0, 0, 7, 0, 7); else if (i % 4 === 1) { g.moveTo(-8, 6); g.lineTo(0, -8); g.lineTo(8, 6); g.closePath(); } else if (i % 4 === 2) { g.moveTo(-14, 0); for (let k = 0; k < 5; k++) g.lineTo(-10 + k * 6, k % 2 ? 5 : -5); } else g.rect(-3, -3, 6, 6); g.stroke(); g.restore(); } noise(g, s, 1500, .04); }),
    aqua: () => canvasTex((g, s) => { g.fillStyle = '#1c4a6a'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(150,225,255,.3)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = rand(0, s), y = rand(0, s), r = rand(14, 40); g.beginPath(); for (let k = 0; k <= 9; k++) { const a = k / 9 * 6.283, q = r * (.75 + .25 * Math.sin((k % 9) * 3 + i)); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); } noise(g, s, 1800, .05); g.strokeStyle = 'rgba(8,30,46,.6)'; g.strokeRect(0, 0, s, s); }),
    fConcrete: () => TEX.grid('#7a8494', '#5c6575', '#717b8b'), fAsphalt: () => TEX.grid('#5d636b', '#4a4f56', '#565c64', null), fGrass: () => TEX.grass(),
    fLobby: () => TEX.grid('#2a3140', '#8fa3c4', '#323a4b'), lobbyWall: () => TEX.grid('#d9dee8', '#aab3c4', '#cfd5e0'), metal: () => TEX.grid('#6d7480', '#4b515b', '#646b77'),
    rust: () => TEX.container('#7a4a32', 'rgba(40,15,5,.4)'), windows: () => TEX.windows(),
    fSand: () => TEX.sandGrain(), sandBrick: () => TEX.stone('#d8b27a', '#a07c4c'), fSnow: () => TEX.snowGround(), snowWall: () => TEX.stone('#f1f5f9', '#c6d3df'),
    ice: () => TEX.ice(), wood: () => TEX.planks('#8a5a36'), woodDark: () => TEX.planks('#5a3a24'), woodLight: () => TEX.planks('#b08a5c'), woodF: () => TEX.planks('#c79a68'), deck: () => TEX.planks('#a98a68'), marbleS: () => canvasTex((g, s) => { g.fillStyle = '#e6e3dc'; g.fillRect(0, 0, s, s); for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(150,145,138,${rand(.08, .3)})`; g.lineWidth = rand(1, 3); g.beginPath(); let x = rand(0, s), y = rand(0, s); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rand(-40, 60); y += rand(-20, 50); g.lineTo(x, y); } g.stroke(); } g.strokeStyle = 'rgba(120,116,110,.5)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); }), baseWall: () => TEX.grid('#a9adb3', '#74797f', '#b8bcc2'), schoolWall: () => TEX.schoolWall(), ceilTile: () => TEX.ceilTile(), nightWin: () => TEX.nightWin(), notice: () => TEX.notice(), oldConc: () => TEX.oldConc(), lino: () => TEX.lino(), gymWood: () => TEX.gymWood(), brick: () => TEX.brick(), chalk: () => TEX.chalk(), gymWall: () => TEX.stone('#c9cfd6', '#9aa3ad'), baseFloor: () => TEX.grid('#62666e', '#474a51', '#6d727a'),
  };
  const ROUGH = { woodLight: .6, woodF: .4, deck: .7, marbleS: .2, carpet: .95, arcade: .5, aqua: .25, mallWall: .8, mallWall2: .8, mallWall3: .8, mallFloor: .32, mallFloor2: .3, mallRail: .5, mallShelf: .8,  fSand: .95, sandBrick: .9, fSnow: .7, snowWall: .8, ice: .12, wood: .85, woodDark: .85, baseWall: .5, baseFloor: .35, hedge: 1, stone: .88, stoneDark: .88, sand: .9, crate: .62, low: .55, wall2: .6, plat: .5, dark: .55, metal: .4, rust: .7, lobbyWall: .45, conRed: .5, conBlue: .5, conGreen: .5, conYellow: .5 };
  const METAL = { baseWall: .2, metal: .6, plat: .25, conRed: .35, conBlue: .35, conGreen: .35, conYellow: .35, rust: .3, dark: .15 };
  function mat(k) {
    if (!matCache[k]) {
      const map = MATDEF[k]();
      const m = new THREE.MeshStandardMaterial({ map, ...(k === 'hedge' || k.startsWith('stone') || k === 'sandBrick' ? { bumpMap: map, bumpScale: 2.5 } : {}), /* panel seams are painted into the texture, no need to pay for bump */ roughness: ROUGH[k] ?? .7, metalness: METAL[k] ?? 0, vertexColors: true });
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
    const c = new Float32Array(72), p = g.attributes.position, flat = h < .6; for (let i = 0; i < 24; i++) { const f = i >> 2, lo = p.getY(i) < 0, v = f === 3 ? .5 : f === 2 ? 1 : lo ? (flat ? .8 : .58) : 1; c[i * 3] = v; c[i * 3 + 1] = v * (v < 1 ? 1.01 : 1); c[i * 3 + 2] = v * (v < 1 ? 1.05 : 1); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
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
    const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: fk === 'fGrass' || fk === 'fSand' ? .95 : fk === 'fSnow' ? .75 : .58, metalness: fk === 'fGrass' || fk === 'fSand' || fk === 'fSnow' ? 0 : .05 }); fm.envMapIntensity = fk === 'fGrass' || fk === 'fSand' ? .3 : .75;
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
  const DOOR = { panel: new THREE.MeshStandardMaterial({ color: 0xc2703a, roughness: .42, metalness: .3 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, roughness: .05, metalness: 0, transparent: true, opacity: .28, depthWrite: false }),
    edge: new THREE.MeshBasicMaterial({ color: 0x46e8ff }), frame: new THREE.MeshStandardMaterial({ color: 0x343b48, roughness: .45, metalness: .4 }), warn: new THREE.MeshBasicMaterial({ color: 0xffb020 }) };
  // a doorway in a wall one cell thick: solid jambs and lintel round a horizontally split blast door. The upper half rises
  // into the lintel and the lower half sinks under the floor, so nothing ever pokes out of the walls beside it.
  // along: the axis the opening runs on. W: width of the gap in the wall, top: height to close above the door
  const lampR = 0xff3b30, lampG = 0x3bff8a;
  function door(info, cx, cz, W, along, top, o = {}) {
    const dw = o.w || Math.min(W - .9, 2.8), H = o.h || 2.9, z = along === 'z', D = 1.02, jw = (W - dw) / 2 + .04;
    const bx = (u0, u1, y0, y1, d, m, k) => { const w = u1 - u0, h = y1 - y0, u = (u0 + u1) / 2; if (k) { const b = z ? addBox(cx, y0, cz + u, d, h, w, k) : addBox(cx + u, y0, cz, w, h, d, k); b.castShadow = false; return b; } return z ? dbox(cx, y0, cz + u, d, h, w, m, false) : dbox(cx + u, y0, cz, w, h, d, m, false); };
    bx(-W / 2 - .04, -dw / 2, 0, top, D, null, 'baseWall'); bx(dw / 2, W / 2 + .04, 0, top, D, null, 'baseWall'); bx(-dw / 2, dw / 2, H, top, D, null, 'baseWall');
    // heavy frame proud of the wall, with a light line round the opening
    bx(-dw / 2 - .3, -dw / 2, 0, H + .3, D + .22, DOOR.frame); bx(dw / 2, dw / 2 + .3, 0, H + .3, D + .22, DOOR.frame); bx(-dw / 2, dw / 2, H, H + .3, D + .22, DOOR.frame);
    for (const sg of [-1, 1]) bx(sg * (dw / 2 + .15) - .025, sg * (dw / 2 + .15) + .025, .25, H + .05, D + .26, DOOR.edge); bx(-dw / 2, dw / 2, H + .13, H + .17, D + .26, DOOR.edge);
    bx(-dw / 2, dw / 2, 0, .015, D, DOOR.warn);
    const g = new THREE.Group(); g.position.set(cx, 0, cz); if (!z) g.rotation.y = Math.PI / 2; group.add(g); // local: opening along z, wall plane x = 0
    const lm = new THREE.MeshBasicMaterial({ color: lampR }); for (const sd of [-1, 1]) for (const e of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.05, .1, .34), lm); l.position.set(sd * (D / 2 + .13), H + .15, e * dw * .3); g.add(l); }
    const nameM = o.name && new THREE.MeshBasicMaterial({ map: textTex(o.name, o.sub || '', o.col || '#2de2c9'), transparent: true });
    if (o.name) for (const sd of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, .72), nameM); m.position.set(sd * (D / 2 + .13), H + .78, 0); m.rotation.y = sd * Math.PI / 2; g.add(m); }
    const upper = new THREE.Group(), lower = new THREE.Group(), h2 = H / 2, P = (par, w, h, d, m, x, y, zz) => { const q = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), m); q.position.set(x, y, zz); par.add(q); return q; };
    for (const [pg, y0] of [[upper, h2], [lower, 0]]) { P(pg, dw, h2, .26, DOOR.panel, 0, y0 + h2 / 2, 0); for (const sx of [-1, 1]) { P(pg, dw * .8, h2 * .52, .04, DOOR.frame, sx * .14, y0 + h2 * .5, 0); for (const e of [-1, 1]) { P(pg, .14, h2 * .84, .05, MS.steel, sx * .145, y0 + h2 / 2, e * dw * .44); for (const v of [.18, .82]) P(pg, .06, .06, .07, MS.trim, sx * .15, y0 + h2 * v, e * dw * .44); } } }
    // seam: hazard teeth that lock into each other, a slot window above
    for (const sx of [-1, 1]) { P(upper, dw, .09, .03, DOOR.warn, sx * .145, h2 + .06, 0); P(lower, dw, .09, .03, DOOR.warn, sx * .145, h2 - .06, 0); P(upper, dw * .5, .22, .05, DOOR.edge, sx * .15, h2 + h2 * .56, 0); P(lower, dw * .3, .05, .05, DOOR.edge, sx * .165, h2 * .5, 0); }
    mergeStatic(g); fuse(upper); fuse(lower); g.add(upper, lower);
    const sol = { min: new V3(cx - (z ? .16 : dw / 2), 0, cz - (z ? dw / 2 : .16)), max: new V3(cx + (z ? .16 : dw / 2), H, cz + (z ? dw / 2 : .16)) }; solids.push(sol);
    const d = { c: new V3(cx, 1, cz), k: 0, open: false, H, ax: z ? 'x' : 'z', lm, sol, lock: o.lock || null, r: o.r || 3.4,
      set(k) { d.k = k; const e = k * k * (3 - 2 * k); upper.position.y = e * (h2 + .04); lower.position.y = -e * (h2 + .04); lm.color.setHex(d.open ? lampG : lampR); if (k > .55) { sol.min.y = -60; sol.max.y = -59; } else { sol.min.y = 0; sol.max.y = H; } } };
    (info.doors || (info.doors = [])).push(d); return d;
  }
  // gates for the story: a real collision box that rises (or slides) away once opened
  function gate(info, x, z, w, d, h, kind = 'shutter', y0 = 0) {
    const g = new THREE.Group(); g.position.set(x, y0, z); group.add(g);
    const parts = [];
    if (kind === 'shutter' || kind === 'wood') {
      if (kind === 'wood') { // sliding school doors: framed leaves with a glass light and a sunk handle, they run into the wall
        const wm = new THREE.MeshStandardMaterial({ color: 0x8a6038, roughness: .7 }), fm = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: .7 }), gm = new THREE.MeshStandardMaterial({ color: 0x9ab8c8, roughness: .1, metalness: .3 }), n = Math.max(2, Math.round(w / 1.5)), lw = w / n, bx = (g, w, h, d, m, x, y, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
        for (const s of [-1, 1]) { const half = new THREE.Group(); half.position.set(s * w / 4, h / 2, 0); g.add(half);
          for (let i = 0; i < n / 2; i++) { const x = (i + .5) * lw - w / 4, z = (i % 2) * .03; bx(half, lw - .01, h, d * .55, wm, x, 0, z); for (const q of [-1, 1]) { bx(half, .1, h, d * .8, fm, x + q * (lw / 2 - .05), 0, z); bx(half, lw - .01, .14, d * .8, fm, x, q * (h / 2 - .07), z); } bx(half, lw - .01, .08, d * .8, fm, x, .12, z); bx(half, lw * .62, h * .24, d * .62, gm, x, h * .26, z); bx(half, .05, .3, d * .9, MS.steel, x - s * lw * .34, -h * .12, z); }
          mergeStatic(half); parts.push({ m: half, off: new V3(s * (w / 2 - .02), 0, 0), base: half.position.clone() }); }
      } else {
      const wood = false, m = new THREE.Mesh(worldBox(w, h, d, 1), wood ? new THREE.MeshStandardMaterial({ color: 0x7a5434, roughness: .75 }) : mat('metal')); m.position.y = h / 2; g.add(m); parts.push({ m, off: new V3(0, h - .3, 0), base: m.position.clone() });
      if (wood) { const along = w > d, L = Math.max(w, d), win = new THREE.Mesh(new THREE.BoxGeometry(along ? L * .3 : d + .04, h * .25, along ? d + .04 : L * .3), new THREE.MeshStandardMaterial({ color: 0x9ab8c8, roughness: .1, metalness: .3 })); win.position.y = h * .22; m.add(win); const kn = new THREE.Mesh(new THREE.BoxGeometry(along ? .08 : d + .14, .08, along ? d + .14 : .08), MS.steel); kn.position.set(along ? L * .38 : 0, -h * .05, along ? 0 : L * .38); m.add(kn); }
      { for (let i = 1; i < 8; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(w + (w < d ? .04 : 0), .05, d + (w < d ? 0 : .04)), MS.trim); r.position.y = -h / 2 + i * h / 8; m.add(r); }
        const st = new THREE.Mesh(new THREE.BoxGeometry(w + .02, .2, d + .06), DOOR.warn); st.position.y = -h / 2 + .1; m.add(st); } }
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
    const o = { k: 0, isOpen: false, jit: 0, solid, y0, c: new V3(x, y0 + h / 2, z),
      open() { if (o.isOpen) return; o.isOpen = true; const i = solids.indexOf(solid); if (i >= 0) solids.splice(i, 1); },
      close() { o.isOpen = false; o.k = 0; o.jit = 0; if (!solids.includes(solid)) solids.push(solid); for (const p of parts) { p.m.visible = true; p.m.position.copy(p.base); p.m.rotation.set(0, 0, 0); } },
      // forced up by hand, a little at a time (0..1): it sinks back as soon as nobody holds it
      peek(k) { if (o.isOpen) return; for (const p of parts) { p.m.position.copy(p.base).addScaledVector(p.off, k * .3); } },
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
  const LV = createLevels({ addBox, dbox, mesh, MS, mat, unscaled, group, textTex, anims });
  // cover pieces for the plans: (x, y, z, turned, side, scale)
  const wallLow = (k, h = 1.1, w = 2.9, t = .5) => (x, y, z, r, g, s) => addBox(x, y, z, r ? t : w * s, h, r ? w * s : t, k);
  const stack = (k, k2 = k) => (x, y, z, r, g) => { addBox(x, y, z, 1.6, 1.5, 1.6, k); addBox(x + 1.3 * g, y, z + .3 * g, 1, .9, 1, k2); addBox(x - .15 * g, y + 1.5, z, .9, .8, .9, k2); };
  const block = (k, w, h, d) => (x, y, z, r, g, s) => addBox(x, y, z, (r ? d : w) * s, h, (r ? w : d) * s, k);
  const deckLow = k => (x, y, z, r, g, s) => { addBox(x, y, z, r ? .5 : 1.5 * s, 1, r ? 1.5 * s : .5, k); };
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
        LV.arena(info, 0, { slab: 'plat', slab2: 'wall2', stair: 'plat', rail: 'low', wall: 'wall', walls: ['wall', 'wall2'], col: 'dark', edge: MS.glowO }, { low: [wallLow('low'), stack('crate', 'low'), wallLow('wall2', 1.3)], tall: [block('dark', 2.2, 6, 2.2), block('wall2', 3, 4, 1)], deck: [deckLow('crate')] });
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
        addBox(0, 0, 0, 6, 2.6, 2.5, 'conRed'); addBox(0, 2.6, 0, 2.5, 2.6, 6, 'conBlue'); sym(3.6, 0, 1.8, 1.4, 1.3, 1.4, 'crate');
        LV.arena(info, 1, { slab: 'metal', slab2: 'rust', stair: 'metal', rail: 'low', wall: 'conBlue', walls: ['conRed', 'conBlue'], col: 'conYellow', edge: MS.barrelY }, { low: [stack('crate'), wallLow('low'), wallLow('conGreen', 1.25, 3, .9)], tall: [block('conYellow', 6, 2.6, 2.4), block('conGreen', 5.6, 5.2, 2.4)], deck: [deckLow('conYellow')] });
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
        LV.arena(info, 2, { slab: 'stone', slab2: 'sand', stair: 'sand', rail: 'stoneDark', wall: 'stone', walls: ['stone', 'sand'], col: 'stoneDark', edge: MS.gold, door: MS.gold }, { low: [wallLow('stone', 1.15, 3, .8), wallLow('hedge', 1.3, 3.4, .9), stack('sand', 'stone')], tall: [block('hedge', 4, 3, 1), block('stoneDark', 1.6, 6, 1.6)], deck: [deckLow('hedge')] });
        ragged('hedge', rng);
        fillCover([(x, z, r) => addBox(x, 0, z, r ? .8 : 6, 2.4, r ? 6 : .8, 'hedge'), (x, z) => addBox(x, 0, z, 1.1, 4.2 * fTV, 1.1, 'stone'), (x, z, r) => addBox(x, 0, z, r ? .8 : 4, 1.2, r ? 4 : .8, 'stone'),
          (x, z) => tree(x, z, 1.1), (x, z) => { addBox(x, 0, z, 5, .5, 5, 'sand'); addBox(x, 0, z, 3, 1, 3, 'sand'); }], rng);
      } },
    { theme: { sky: [0x1f2140, 0x9a6fa8, 0xe3a07a], fog: [0x7f6a8e, 45, 150], sun: [0xffb98a, 1.9, -36, 26, -20], hemi: [0xb8a8e0, 0x3a3048, .95] },
      build(info, rng) {
        // MONOLITH PLAZA: wide-open floor, a handful of very tall slabs, almost no low clutter
        floorAndWalls('fAsphalt', 'metal'); trim(); spawnZones(); skylineCity(56); clouds(8, 90);
        lamp(-29, -29, 6, Math.PI / 4); lamp(29, 29, 6, -Math.PI * .75);
        addBox(0, 0, 0, 3, 11, 3, 'dark'); dbox(0, 11 * TV, 0, 3.3, .2, 3.3, MS.trim, false);
        for (const g of [1, -1]) dbox(0, .2, 1.52 * g, .12, 11 * TV - .4, .06, MS.neonP, false);
        for (const p of [[9, 0, 0], [-9, 0, 0]]) info.pads.push(new V3(...p));
        LV.arena(info, 3, { slab: 'dark', slab2: 'metal', stair: 'plat', rail: 'metal', wall: 'metal', walls: ['metal', 'plat'], col: 'dark', edge: MS.neonP, door: MS.neonC }, { low: [wallLow('low'), wallLow('plat', 1.25, 3.2, .8)], tall: [block('dark', 5, 8, 1.5), block('metal', 2, 9, 2)], deck: [deckLow('low')] });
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
        LV.arena(info, 4, { slab: 'sandBrick', slab2: 'sand', stair: 'sandBrick', rail: 'sand', wall: 'sandBrick', walls: ['sandBrick', 'sand'], col: 'stoneDark', edge: MS.gold, door: MS.gold }, { low: [wallLow('sandBrick', 1.15, 3, .9), stack('sandBrick', 'sand')], tall: [(x, y, z) => { addBox(x, y, z, 1.6, 8, 1.6, 'stoneDark'); const t = mesh(new THREE.ConeGeometry(1.15, 1.4, 4), MS.gold, x, y + 8.7, z, false); t.rotation.y = Math.PI / 4; }], deck: [deckLow('sandBrick')] });
        for (const [x, z] of [[-27, -14], [27, 14], [-25, 26], [25, -26], [-28, 6], [28, -6]]) palm(x, z, 1.1);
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
        LV.arena(info, 5, { slab: 'wood', slab2: 'woodDark', stair: 'woodDark', rail: 'woodDark', wall: 'wood', walls: ['wood', 'woodDark'], col: 'woodDark', edge: MS.snow, door: MS.lampOn }, { low: [wallLow('snowWall', 1.2, 3.2, .9), stack('crate'), block('ice', 2, 1.4, 1.6)], tall: [block('snowWall', 1.9, 6, 1.9), block('ice', 3, 3.4, 1.6)], deck: [deckLow('snowWall')] });
        for (const [x, z] of [[-24, -9], [-22.4, -9]]) for (const sg of [1, -1]) at(x * sg, z * sg, (x, z) => { mesh(new THREE.CylinderGeometry(.75, .75, 2.4, 18), MS.barrelR, x, 1.2, z); collide(x, 0, z, 1.5, 2.4, 1.5); });
        for (const [x, z, s] of [[-27, 22, 1.2], [27, -22, 1.2], [-27, -27, 1], [27, 27, 1], [-8, 27, .9], [8, -27, .9], [-28, 2, 1.1], [28, -2, 1.1]]) pine(x, z, s, true);
        // falling snow
        { const N = 900, g = new THREE.BufferGeometry(), P = new Float32Array(N * 3), H = 34 * SX; for (let i = 0; i < N; i++) { P[i * 3] = rand(-H, H); P[i * 3 + 1] = rand(0, 22); P[i * 3 + 2] = rand(-H, H); } g.setAttribute('position', new THREE.BufferAttribute(P, 3));
          const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: .12, transparent: true, opacity: .85, depthWrite: false })); group.add(pts);
          let last = 0; anims.push(t => { const dt = Math.min(.05, Math.max(0, t - last)); last = t; for (let i = 0; i < N; i++) { P[i * 3 + 1] -= dt * (1.2 + (i % 7) * .15); P[i * 3] += Math.sin(t + i) * dt * .3; if (P[i * 3 + 1] < 0) P[i * 3 + 1] = 22; } g.attributes.position.needsUpdate = true; }); }
        fillCover([(x, z, r) => addBox(x, 0, z, r ? .9 : 5, 1.2, r ? 5 : .9, 'snowWall'), (x, z) => addBox(x, 0, z, 2, 2.2, 2, 'ice'), (x, z) => pine(x, z, 1.1, true), (x, z) => { addBox(x, 0, z, 2, 2, 2, 'crate'); addBox(x + 1.6, 0, z + .4, 1.2, 1.2, 1.2, 'crate'); },
          (x, z, r) => addBox(x, 0, z, r ? 5 : 7, 3.2, r ? 7 : 5, 'wood')], rng);
      } },
    { small: .62, theme: { sky: [0x2a3a5a, 0xe0905a, 0x6a4a3a], fog: [0x8a6a5a, 40, 120], sun: [0xffb070, 2.2, -30, 30, 24], hemi: [0xffd8b0, 0x4a4040, .9] },
      build(info, rng) {
        // 비계 공장: a cramped yard of steel decks and stairs — whoever holds the top wins
        floorAndWalls('fAsphalt', 'rust'); trim(); spawnZones(); skylineCity(40); clouds(6, 60);
        LV.arena(info, 6, { slab: 'metal', slab2: 'plat', stair: 'metal', rail: 'low', wall: 'rust', walls: ['rust', 'metal'], col: 'conYellow', edge: MS.barrelY }, { low: [wallLow('low', 1.1, 1.6, .4), (x, y, z) => addBox(x, y, z, 1, 1.1, 1, 'crate')], tall: [(x, y, z) => addBox(x, y, z, 1.1, 3.4, 1.1, 'conRed')], deck: [() => { }] });
        lamp(-28, -28, 5, Math.PI / 4); lamp(28, 28, 5, -Math.PI * .75);
      } },
    { huge: true, theme: { sky: [0x1c4f96, 0xffc890, 0xf0a070], fog: [0xe6b490, 90, 260], sun: [0xffdcb0, 2.7, 46, 60, 24], hemi: [0xdfe8ff, 0x9a8a80, 1.35] }, shadow: 124,
      build(info) {
        const tex = mat('mallFloor').map.clone(); tex.needsUpdate = true; tex.repeat.set(84, 84);
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), new THREE.MeshStandardMaterial({ map: tex, roughness: .38 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = false; group.add(fl);
        const st = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), MS.city); st.rotation.x = -Math.PI / 2; st.position.y = -.3; group.add(st);
        buildMega(info, { addBox, mesh, MS, mat, group, solids, textTex, anims, decon }); skylineCity(150); clouds(14, 110);
      } },
    { kind: 'lobby', theme: LOBBY_TIME.sunset, shadow: 30,
      build(info) {
        // HQ: an indoor base of rooms joined by corridors (several ways round), the shop with its keeper, the ops room for
        // online play, the briefing room for matches, and the shooting range out the back
        const ROOMS = [
          // x0, x1, z0, z1, ceiling (0 = open air)
          [-6, 6, 14, 20, 4.6], [-2, 2, 9, 14, 3.8], [-12, 12, -8, 9, 7.6], // arrivals, entry airlock, hall
          [-18, -12, -2, 2, 3.8], [-22, -18, -32, 10, 3.8], [-26, -22, -2, 2, 3.8], [-40, -26, -12, 12, 6], // west street → shop
          [12, 18, -2, 2, 3.8], [18, 22, -32, 10, 3.8], [22, 26, -2, 2, 3.8], [26, 40, -12, 12, 6], // east street → ops
          [-2, 2, -14, -8, 3.8], [-9, 9, -18, -14, 3.8], [-9, -6, -26, -18, 3.8], [6, 9, -26, -18, 3.8], [-2, 2, -20, -18, 3.8], [-4, 4, -24, -20, 5], // fork round the reactor
          [-12, 12, -38, -26, 5.4], [-18, -12, -32, -28, 3.8], [12, 18, -32, -28, 3.8], // briefing room, cross streets
          [-27, -22, -28, -24, 3.8], [-41, -27, -36, -16, 5.4], [22, 27, -28, -24, 3.8], [27, 41, -36, -16, 5.4], // armoury and lab behind airlocks
          [-3, 3, -48, -38, 3.8], [-36, -32, -48, -36, 3.8], [32, 36, -48, -36, 3.8], [...YARD, 0], ...ANNEX_ROOMS,
        ];
        info.bounds = [-76, 76, -180, 20];
        const ftex = mat('baseFloor').map.clone(); ftex.needsUpdate = true; ftex.repeat.set(52, 70);
        const fm = new THREE.MeshStandardMaterial({ map: ftex, roughness: .3, metalness: .15 }); fm.envMapIntensity = .9;
        ftex.repeat.set(1, 1); for (const [a, b, c, d] of [[-78, 78, -49, TOWER.z0 - .5], [-78, TOWER.x0 - .5, TOWER.z0 - .5, 25], [TOWER.x0 - .5, TOWER.x1 + .5, TOWER.z1 + .5, 25], [TOWER.x1 + .5, 78, TOWER.z0 - .5, 25]]) { const ge = new THREE.PlaneGeometry(b - a, d - c), uv = ge.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (a + uv.getX(i) * (b - a)) / 3, -(d - uv.getY(i) * (d - c)) / 3); const fl = new THREE.Mesh(ge, fm); fl.rotation.x = -Math.PI / 2; fl.position.set((a + b) / 2, 0, (c + d) / 2); fl.receiveShadow = true; group.add(fl); }
        for (const [a, b, c, d] of [[-78, 500, -500, -16], [-43, 500, -16, 25]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(b - a, d - c), new THREE.MeshStandardMaterial({ color: 0x4c5560, roughness: 1 })); o.rotation.x = -Math.PI / 2; o.position.set((a + b) / 2, -.6, (c + d) / 2); group.add(o); }
        const rangeTex = mat('fConcrete').map.clone(); rangeTex.needsUpdate = true; rangeTex.repeat.set(67, 66);
        const rf = new THREE.Mesh(new THREE.PlaneGeometry(152, 132), new THREE.MeshStandardMaterial({ map: rangeTex, roughness: .6 })); rf.rotation.x = -Math.PI / 2; rf.position.set(0, .005, -114); rf.receiveShadow = true; group.add(rf);
        const roofM = new THREE.MeshStandardMaterial({ color: 0x6b7078, roughness: .8, metalness: .1 }), stripM = new THREE.MeshBasicMaterial({ color: 0xd4ecff }), ribM = new THREE.MeshStandardMaterial({ color: 0x4a4f58, roughness: .6, metalness: .3 });
        const pilM = new THREE.MeshStandardMaterial({ color: 0x3b4250, roughness: .5, metalness: .35 }), scrM = (a, b, c) => new THREE.MeshBasicMaterial({ map: textTex(a, b, c), transparent: true });
        info.rooms = ROOMS; for (const [x0, x1, z0, z1, h] of ROOMS) if (h && h !== TOWER.top) {
          const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lng = d > w, L = Math.max(w, d), Wd = Math.min(w, d);
          const r = new THREE.Mesh(new THREE.BoxGeometry(w, .4, d), roofM); r.position.set(cx, h + .2, cz); group.add(r); solids.push({ min: new V3(x0, h, z0), max: new V3(x1, h + .4, z1) });
          // coffered ceiling: ribs across, light panels between them
          const st = Wd > 6 ? 4 : 2.5, n = Math.max(1, Math.round(L / st));
          for (let i = 0; i <= n; i++) { const t = -L / 2 + i * L / n; if (i && i < n) dbox(cx + (lng ? 0 : t), h - .22, cz + (lng ? t : 0), lng ? w : .26, .22, lng ? .26 : d, ribM, false); }
          for (let i = 0; i < n; i++) { const t = -L / 2 + (i + .5) * L / n; for (const o of Wd > 6 ? [-Wd / 4, Wd / 4] : [0]) dbox(cx + (lng ? o : t), h - .06, cz + (lng ? t : o), lng ? .5 : L / n * .55, .05, lng ? L / n * .55 : .5, stripM, false); }
          if (Wd <= 4) for (const sd of [-1, 1]) { const o = sd * (Wd / 2 - .2); pipeRun(lng ? cx + o : x0 + .3, lng ? z0 + .3 : cz + o, lng ? cx + o : x1 - .3, lng ? z1 - .3 : cz + o, h - .42, .07, sd < 0 ? MS.steel : MS.barrelY); }
        }
        carve(ROOMS, -80, -184, 160, 208, (cx, cz, w, d, top, open) => {
          if (Math.abs(top - TOWER.top) < .01) return; // the tower builds its own walls
          const H = open ? 8 : top + .4, m = addBox(cx, 0, cz, w, H, d, open ? 'wall' : 'baseWall');
          if (!open) { m.castShadow = false; dbox(cx, 0, cz, w + .1, .34, d + .1, MS.trim, false); dbox(cx, 1.02, cz, w + .05, .1, d + .05, pilM, false); dbox(cx, 1.15, cz, w + .04, .03, d + .04, MS.glowT, false);
            // buttresses break up long walls
            const long = Math.max(w, d); if (long > 5) for (let t = -long / 2 + 2; t < long / 2 - 1; t += 3) dbox(cx + (w > d ? t : 0), 0, cz + (w > d ? 0 : t), w > d ? .5 : w + .24, Math.min(3.7, top), w > d ? d + .24 : .5, pilM, false); }
        });
        // ---- doors and airlocks ----
        const T7 = '#7af7a8', TY = '#ffd166', TO = '#ff5a1f', TP = '#b46bff', TT = '#2de2c9', TG = '#9aff2a';
        const lock = (a, b) => { const L = { a, b, st: a, t: 0, want: a }; a.lock = b.lock = L; (info.locks || (info.locks = [])).push(L); };
        lock(door(info, 0, 13.5, 4, 'x', 5, { name: '중앙 홀', sub: 'AIRLOCK 1', col: TT }), door(info, 0, 9.5, 4, 'x', 8, { name: '입구', sub: 'AIRLOCK 1', col: TT }));
        door(info, -12.5, 0, 4, 'z', 8, { name: '서쪽 구역', sub: '상점 · 무기고', col: TY }); door(info, 12.5, 0, 4, 'z', 8, { name: '동쪽 구역', sub: '온라인 · 연구실', col: TP });
        door(info, 0, -8.5, 4, 'x', 8, { name: '브리핑실', sub: '매치 · 사격장', col: TO });
        door(info, -25.5, 0, 4, 'z', 6.4, { name: '보급소', sub: '상점', col: TY }); door(info, 25.5, 0, 4, 'z', 6.4, { name: '작전실', sub: '온라인', col: TP });
        door(info, 0, -19, 4, 'x', 5.4, { name: '동력로', sub: '출입 주의', col: TT, w: 2.2 });
        for (const x of [-7.5, 7.5]) door(info, x, -25.5, 3, 'x', 5.8, { w: 2.1, name: '브리핑실', sub: '매치 시작', col: TO });
        door(info, -12.5, -30, 4, 'z', 5.8, { name: '서쪽 통로', sub: '무기고', col: TT }); door(info, 12.5, -30, 4, 'z', 5.8, { name: '동쪽 통로', sub: '연구실', col: TG });
        lock(door(info, -22.5, -26, 4, 'z', 4.2, { name: '무기고', sub: 'AIRLOCK 2', col: TT }), door(info, -26.5, -26, 4, 'z', 5.8, { name: '통로', sub: 'AIRLOCK 2', col: TT }));
        lock(door(info, 22.5, -26, 4, 'z', 4.2, { name: '연구실', sub: 'AIRLOCK 3', col: TG }), door(info, 26.5, -26, 4, 'z', 5.8, { name: '통로', sub: 'AIRLOCK 3', col: TG }));
        lock(door(info, 0, -38.5, 6, 'x', 5.8, { name: '사격장', sub: 'AIRLOCK 4', col: T7, w: 3.4 }), door(info, 0, -47.5, 6, 'x', 8, { name: '본부', sub: 'AIRLOCK 4', col: T7, w: 3.4 }));
        door(info, -34, -36.5, 4, 'x', 5.8, { name: '사격장', sub: '뒷길', col: T7 }); door(info, 34, -36.5, 4, 'x', 5.8, { name: '사격장', sub: '뒷길', col: T7 });
        door(info, -34, -47.5, 4, 'x', 8, { name: '무기고', col: T7 }); door(info, 34, -47.5, 4, 'x', 8, { name: '연구실', col: T7 });
        // airlock chambers: hazard floor, vents, ribs
        for (const [x, z, a] of [[0, 11.5, 0], [-24.5, -26, 1], [24.5, -26, 1], [0, -43, 0]]) { const L = z === -43 ? 7 : 2.6, w = z === -43 ? 5.4 : 3.5; for (const s of [-1, 1]) { const q = (u, v) => a ? [x + v, z + u] : [x + u, z + v]; const [px, pz] = q(s * w / 2, 0); dbox(px, .02, pz, a ? L : .24, .03, a ? .24 : L, DOOR.warn, false); for (let k = -1; k <= 1; k++) { const [vx, vz] = q(s * (w / 2 + .1), k * L / 3); dbox(vx, 1.7, vz, a ? .5 : .1, .9, a ? .1 : .5, MS.black, false); } } }
        // coloured lines on the floor lead to every room
        const way = (pts, col, off = 0) => { const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .75, polygonOffset: true, polygonOffsetFactor: -2 }); for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], hz = ax !== bx; paint((ax + bx) / 2 + (hz ? 0 : off), (az + bz) / 2 + (hz ? off : 0), hz ? Math.abs(bx - ax) + .12 : .12, hz ? .12 : Math.abs(bz - az) + .12, m); } };
        way([[0, 8], [0, -13]], 0xff5a1f); way([[-9, -16], [9, -16]], 0xff5a1f); for (const x of [-7.5, 7.5]) way([[x, -16], [x, -25]], 0xff5a1f);
        way([[-6, .4], [-25, .4]], 0xffd166); way([[-6, -.4], [-19.6, -.4]], 0x2de2c9); way([[-19.6, -.4], [-19.6, -26]], 0x2de2c9); way([[-19.6, -26], [-26, -26]], 0x2de2c9);
        way([[6, .4], [25, .4]], 0xb46bff); way([[6, -.4], [19.6, -.4]], 0x9aff2a); way([[19.6, -.4], [19.6, -26]], 0x9aff2a); way([[19.6, -26], [26, -26]], 0x9aff2a); way([[-18, -30], [-13, -30]], 0x2de2c9); way([[13, -30], [18, -30]], 0x9aff2a);
        // arrow boards at the forks
        const board = (x, y, z, ry, a, b, c, w = 2.9) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .3125), scrM(a, b, c)); o.position.set(x + Math.sin(ry) * .16, y, z + Math.cos(ry) * .16); o.rotation.y = ry; group.add(o); };
        board(-21.9, 2.6, 0 - 5, Math.PI / 2, '무기고 →', '이 통로 끝', TT); board(-21.9, 2.6, 5, Math.PI / 2, '← 보급소', '상점', TY); board(21.9, 2.6, -5, -Math.PI / 2, '← 연구실', '표본 보관', TG); board(21.9, 2.6, 5, -Math.PI / 2, '작전실 →', '온라인', TP);
        board(0, 2.75, -17.93, 0, '← 브리핑실 →', '어느 쪽이든', TO, 2.4);
        // ---- arrivals: crates and a big screen ----
        dbox(0, 1.3, 19.9, 7, 2.6, .1, new THREE.MeshBasicMaterial({ map: textTex('BLITZ DUEL', '1v1 ~ 5v5 · FFA · 건게임 · TDM', '#2de2c9') }), false);
        for (const [x, z] of [[-5, 18.8], [5, 18.8], [5, 15.2]]) { addBox(x, 0, z, 1.3, 1.1, 1.3, 'crate'); dbox(x, 1.1, z, 1.36, .05, 1.36, MS.trim, false); }
        // ---- hall: two storeys, a gallery over the north door, holo monument ----
        addBox(0, 3.5, -6.4, 24, .25, 3.2, 'metal');
        for (const sg of [-1, 1]) { for (let i = 0; i < 7; i++) addBox(sg * (10.5 - i), Math.max(0, i * .47 - .6), -4, 1, (i + 1) * .47 - Math.max(0, i * .47 - .6), 1.6, 'metal'); addBox(sg * 3, 3.5, -4, 2, .25, 1.6, 'metal'); addBox(sg * 7.95, 3.75, -4.86, 8, 1, .1, 'baseWall'); addBox(sg * 3, 3.75, -3.25, 2, 1, .1, 'baseWall'); addBox(sg * 2.05, 3.75, -4, .1, 1, 1.6, 'baseWall'); dbox(sg * 6.9, 1.9, -3.2, Math.hypot(7, 3.3), .06, .06, MS.glowT, false).rotation.z = sg * -.44; }
        addBox(0, 3.75, -4.86, 4.1, 1, .1, 'baseWall'); dbox(0, 4.75, -4.86, 24, .05, .16, MS.glowT, false); dbox(0, 3.42, -4.8, 24, .06, .1, MS.glowO, false);
        for (const x of [-9, -5, 5, 9]) { dbox(x, 3.75, -7.6, 1.8, .95, .7, pilM); collide(x, 3.75, -7.6, 1.8, .95, .7); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .9), new THREE.MeshBasicMaterial({ color: x < 0 ? 0x2de2c9 : 0xff8a3a, transparent: true, opacity: .4, side: THREE.DoubleSide })); m.position.set(x, 5.1, -7.6); group.add(m); }
        for (const [x, y, z, ry, a, b, c] of [[0, 5.9, -7.9, 0, '작전 현황', '온라인 서버 · 정상', TT], [-11.9, 5.2, 4.8, Math.PI / 2, '무기고 개방', '진열대 앞에서 G로 장착', TT], [11.9, 5.2, 4.8, -Math.PI / 2, '경보', '이상 신호 없음…?', TP]]) board(x, y, z, ry, a, b, c, 4.4);
        for (const [x, z] of [[-11.4, 8.4], [11.4, 8.4], [-11.4, -2.6], [11.4, -2.6]]) { dbox(x, 0, z, 1, 7.6, 1, pilM); collide(x, 0, z, 1, 7.6, 1); dbox(x - Math.sign(x) * .5, .4, z, .05, 6.6, .16, MS.glowT, false); }
        addBox(0, 0, 1.5, 5, .45, 5, 'plat'); addBox(0, .45, 1.5, 3.2, .45, 3.2, 'plat'); for (const [y, w] of [[.45, 5.04], [.9, 3.24]]) dbox(0, y - .07, 1.5, w, .05, w, MS.glowO, false);
        mesh(new THREE.CylinderGeometry(.9, 1.1, 1.2, 8), pilM, 0, 1.5, 1.5); collide(0, .9, 1.5, 1.8, 1.2, 1.8);
        const holo = new THREE.Group(); holo.position.set(0, 3.7, 1.5); group.add(holo);
        const hm = new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .5, wireframe: true });
        holo.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.95, 1), hm)); const hr = new THREE.Mesh(new THREE.TorusGeometry(1.6, .03, 6, 64), new THREE.MeshBasicMaterial({ color: 0xff5a1f })); hr.rotation.x = Math.PI / 2; holo.add(hr);
        const hb = new THREE.Mesh(new THREE.CylinderGeometry(1.3, .7, 2.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); hb.position.y = -.5; holo.add(hb);
        anims.push(t => { holo.rotation.y = t * .5; holo.children[0].rotation.x = t * .3; hr.rotation.z = t; holo.position.y = 3.7 + Math.sin(t) * .12; });
        for (const [x, z] of [[-8, 6.4], [8, 6.4]]) { addBox(x, 0, z, 2.6, .7, 1.2, 'stoneDark'); for (let k = -1; k <= 1; k++) { const b = mesh(new THREE.IcosahedronGeometry(.5, 1), k ? MS.leaf2 : MS.leaf, x + k * .75, 1.05, z); b.scale.y = 1.2; } }
        for (const z of [4.4]) for (const x of [-9.5, 9.5]) { dbox(x, .4, z, .6, .1, 2.4, MS.pallet); collide(x, 0, z, .6, .5, 2.4); }
        // ---- the streets: wall lockers, cable trays, crates ----
        for (const [x, z] of [[-21.4, -9], [-21.4, -14], [21.4, -9], [21.4, -14], [-18.6, 8], [18.6, 8]]) { addBox(x, 0, z, 1, 2.1, 1.8, 'dark'); for (const k of [-.6, 0, .6]) dbox(x + (Math.abs(x) > 20 ? -Math.sign(x) : Math.sign(x)) * .51, .15, z + k, .03, 1.8, .5, MS.trim, false); }
        // ---- reactor ----
        { const rc = new THREE.MeshBasicMaterial({ color: 0x46e8ff, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }); addBox(0, 0, -22.6, 2, .8, 2, 'dark'); addBox(0, 4.1, -22.6, 2, .9, 2, 'dark'); mesh(new THREE.CylinderGeometry(.5, .5, 3.3, 20), rc, 0, 2.45, -22.6, false); mesh(new THREE.CylinderGeometry(.75, .75, 3.3, 24, 1, true), MS.glass, 0, 2.45, -22.6, false); collide(0, .8, -22.6, 1.4, 3.3, 1.4);
          for (let k = 0; k < 3; k++) { const o = mesh(new THREE.TorusGeometry(.95, .05, 8, 36), MS.glowT, 0, 1.4 + k, -22.6, false); o.rotation.x = Math.PI / 2; o.userData.dyn = true; anims.push(t => { o.position.y = 1.1 + ((t * .9 + k) % 3) * .93; }); } anims.push(t => { rc.opacity = .45 + Math.sin(t * 5) * .15; }); for (const x of [-3.4, 3.4]) { addBox(x, 0, -22.6, .9, 2.4, 2.2, 'dark'); for (let i = 0; i < 5; i++) dbox(x - Math.sign(x) * .46, .5 + i * .38, -22.6 + (i % 2 ? .4 : -.3), .02, .07, .5, i % 2 ? MS.glowO : MS.glowT, false); } }
        // ---- briefing room ----
        padZone(0, -29.2, '#ff5a1f', '매치 시작', '모드 · 인원 · 맵 선택', 'match', info.zones);
        addBox(0, 0, -34.4, 6, .95, 2.2, 'dark'); dbox(0, .95, -34.4, 5.7, .05, 2, new THREE.MeshBasicMaterial({ color: 0x163a44 }), false);
        { const g2 = new THREE.Group(); g2.position.set(0, 1.02, -34.4); group.add(g2); const hm3 = new THREE.MeshBasicMaterial({ color: 0x2de2c9, transparent: true, opacity: .45 }), r = seeded(9); for (let i = 0; i < 26; i++) { const h = .1 + r() * .5, m = new THREE.Mesh(new THREE.BoxGeometry(.18 + r() * .2, h, .18 + r() * .2), hm3); m.position.set((r() - .5) * 5, h / 2, (r() - .5) * 1.6); g2.add(m); } mergeStatic(g2); anims.push(t => { hm3.opacity = .4 + Math.sin(t * 2.2) * .12; }); }
        for (const [x, a, b, c] of [[-7.5, '적 분석', '고지대를 먼저 잡아라', TO], [7.5, '오늘의 훈련', '좌우로 움직이며 쏘기', T7]]) board(x, 3.1, -37.9, 0, a, b, c, 4.6);
        for (const x of [-8, 8]) for (const z of [-33, -35.4]) { addBox(x, 0, z, 3.6, .45, .6, 'plat'); addBox(x, .45, z - .25, 3.6, .5, .12, 'plat'); }
        // ---- ops room ----
        { const tb = new THREE.Group(); tb.position.set(30.5, 0, -5.5); group.add(tb); const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, .95, 24), pilM); base.position.y = .47; tb.add(base); const top = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshBasicMaterial({ color: 0x14304a })); top.rotation.x = -Math.PI / 2; top.position.y = .96; tb.add(top); collide(30.5, 0, -5.5, 2.6, 1, 2.6);
          const globe = new THREE.Mesh(new THREE.SphereGeometry(.62, 18, 12), new THREE.MeshBasicMaterial({ color: 0xb46bff, wireframe: true, transparent: true, opacity: .7 })); globe.position.y = 1.85; tb.add(globe); anims.push(t => { globe.rotation.y = t * .6; }); }
        padZone(33, 2.5, '#b46bff', '온라인', '친구와 함께 · 메가플렉스', 'online', info.zones);
        for (const z of [-10, -7, 7, 10]) { addBox(39, 0, z, 1.2, 4.6, 2.4, 'dark'); for (let i = 0; i < 6; i++) { const led = dbox(38.38, .6 + i * .65, z + rand(-.8, .8), .02, .06, .14, Math.random() < .5 ? MS.glowT : MS.glowO, false); led.userData.dyn = true; anims.push(t => { led.visible = Math.sin(t * (3 + i) + z) > -.4; }); } }
        for (const z of [-3, 0, 3]) { board(39.9, 2.6, z, -Math.PI / 2, ['KR-01', 'SYNC', 'P2P'][(z + 3) / 3], '연결 정상', TP, 2.6); }
        addBox(33, 0, 11, 7, 1, 1.2, 'dark'); for (const x of [30.5, 33, 35.5]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1), new THREE.MeshBasicMaterial({ color: 0x5b3a9a, side: THREE.DoubleSide })); m.position.set(x, 1.7, 11.2); m.rotation.y = Math.PI; group.add(m); }
        // ---- lab: rot specimens in tanks ----
        { const liq = new THREE.MeshPhysicalMaterial({ color: 0x9aff2a, emissive: 0x3f9a08, emissiveIntensity: .8, transparent: true, opacity: .38, roughness: .05, depthWrite: false }), core = new THREE.MeshStandardMaterial({ color: 0x3a1218, roughness: .4, emissive: 0x4a8a10, emissiveIntensity: .5 });
          [[30.5, -19], [34, -19], [37.5, -19], [30.5, -33], [37.5, -33]].forEach(([x, z], i) => { mesh(new THREE.CylinderGeometry(.95, 1.05, .6, 24), pilM, x, .3, z); mesh(new THREE.CylinderGeometry(.95, .95, .45, 24), pilM, x, 3.5, z); mesh(new THREE.CylinderGeometry(.82, .82, 2.7, 24), liq, x, 1.95, z, false); collide(x, 0, z, 1.9, 3.7, 1.9); const c = mesh(new THREE.IcosahedronGeometry(.34 + (i % 3) * .06, 1), core, x, 1.9, z, false); c.userData.dyn = true; const p = c.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const q = 1 + .35 * Math.sin(p.getX(k) * 19 + i) * Math.sin(p.getY(k) * 17); p.setXYZ(k, p.getX(k) * q, p.getY(k) * q, p.getZ(k) * q); } c.geometry.computeVertexNormals(); anims.push(t => { c.position.y = 1.9 + Math.sin(t * .8 + i) * .22; c.rotation.y = t * .3 + i; c.scale.setScalar(1 + Math.pow(Math.max(0, Math.sin(t * 2.6 + i)), 6) * .16); }); });
          addBox(34, 0, -26, 4.4, .95, 1.6, 'lobbyWall'); for (const x of [32.6, 34, 35.4]) mesh(new THREE.CylinderGeometry(.07, .07, .3, 12), liq, x, 1.1, -26, false); board(40.9, 3.2, -26, -Math.PI / 2, '부패의 씨앗', '하나 더 심으면 깨어난다', TG, 4.4); }
        // ---- armoury: every weapon on show; main.js fills the stands ----
        { const st = info.racks = [], stand = (x, z, ry) => { st.push({ x, z, ry }); };
          for (let i = 0; i < 9; i++) stand(-40.5, -34.4 + i * 2.05, Math.PI / 2); for (const x of [-39, -37.1, -30.9, -29]) stand(x, -35.5, 0); // primaries: west and north walls
          for (const s of [-1, 1]) for (let i = 0; i < 7; i++) stand(-33.7 + s * .55, -32.1 + i * 2, s > 0 ? Math.PI / 2 : -Math.PI / 2); // both faces of the centre island
          for (let i = 0; i < 6; i++) stand(-38.6 + i * 1.95, -16.5, Math.PI); for (const z of [-34.4, -32.4, -30.4, -21.6, -19.6, -17.6]) stand(-27.5, z, -Math.PI / 2);
          addBox(-33.7, 0, -26.1, .5, 2.5, 14, 'dark'); dbox(-33.7, 2.5, -26.1, .62, .06, 14.1, MS.glowT, false); dbox(-33.7, 0, -26.1, 2.1, .14, 14.4, pilM);
          board(-26.94 - .1, 3.6, -26, -Math.PI / 2, '무기고', '진열대 앞에서 G = 장착', TT, 3.4); }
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

        label('상점', '말을 걸면 물건을 보여줘요', '#ffd166', -35, 4.2, 0, 3.4);
        const npc = new THREE.Group(); npc.position.set(-37.4, 0, 0); npc.rotation.y = Math.PI / 2; group.add(npc);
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
        // firing line under a canopy: booths with counters you can walk between
        dbox(0, 4.4, -51.5, 60, .25, 7, new THREE.MeshStandardMaterial({ color: 0x7a808a, roughness: .7, metalness: .1 })); collide(0, 4.4, -51.5, 60, .25, 7); dbox(0, 4.3, -55, 60, .35, .12, MS.glowT, false);
        for (let x = -30; x <= 30; x += 6) { addBox(x, 0, -53.6, .22, 2.4, 2.6, 'metal'); dbox(x, 2.4, -53.6, .3, .06, 2.7, MS.glowO, false); addBox(x, 0, -54.8, .35, 4.4, .35, 'dark'); if (x < 30) { dbox(x + 3, 4.25, -51.5, 3.4, .05, .4, new THREE.MeshBasicMaterial({ color: 0xd4ecff }), false); if (Math.abs(x + 3) > 4) { addBox(x + 1.6, 0, -54.6, 2.2, 1, .7, 'dark'); dbox(x + 1.6, 1, -54.6, 2.3, .06, .8, MS.pallet, false); } const m = scrM('LANE ' + ((x + 36) / 6), '', '#7af7a8'), o = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .6), m); o.position.set(x + 3, 3.75, -54.95); group.add(o); } }
        for (let x = -30; x <= 30; x += 6) paint(x, -116, .1, 122, MS.paintW);
        // earth berm and target wall at the far end
        for (let k = 0; k < 4; k++) addBox(0, k * 1.2, -179 + k * .5 - .5, 150, 1.2, 3.4 - k * .7, 'sandBrick');
        // two-storey shoot house
        { const X = 24, Z = -100; for (const [x, z, w, d] of [[-5, 0, .3, 12], [5, -3.6, .3, 4.8], [5, 3.6, .3, 4.8], [-3.3, -6, 3.4, .3], [3.3, -6, 3.4, .3], [-3.3, 6, 3.4, .3], [3.3, 6, 3.4, .3], [0, -1.8, .3, 5.2], [-2.6, 1.6, 2.4, .3]]) addBox(X + x, 0, Z + z, w, 2.95, d, 'wall2'); addBox(X, 2.95, Z, 10.4, .25, 12.4, 'plat'); for (let i = 0; i < 6; i++) addBox(X - 10.7 + i, 0, Z + 4, 1, (i + 1) * .46, 2.2, 'plat');
          for (const [x, z, w, d] of [[5, 0, .2, 12], [0, -6, 10, .2], [0, 6, 10, .2], [-5, -2.2, .2, 7.4]]) addBox(X + x, 3.2, Z + z, w, .95, d, 'low'); addBox(X + 1, 3.2, Z, 1.6, 1.3, 1.6, 'crate'); label('실내 훈련장', '2층 구조', '#ff8a3a', X, 5.6, Z, 3); info.dummies.push({ p: new V3(X + 2.5, 0, Z - 3), yaw: 0 }, { p: new V3(X - 2.5, 3.2, Z - 3), yaw: 0 }); }
        lamp(-40, -70, 5, Math.PI / 2); lamp(40, -90, 5, -Math.PI / 2); lamp(-40, -110, 5, Math.PI / 2); lamp(40, -130, 5, -Math.PI / 2);
        info.uses = []; const use = o => (info.uses.push(o), o), K = { addBox, dbox, mesh, collide, label, board, door, group, MS, mat, anims, paint, floorText, scrM, mergeStatic, padZone, solids, use, canvasTex, decon };
        buildAnnex(info, K); buildTower(info, K); buildRange(info, K); buildUses(info, K);
        { const n = group.children.length; skylineCity(140); for (const o of group.children.slice(n)) { o.position.z -= 80; if (o.position.x < -70 || o.position.z > 14) group.remove(o); } } clouds(10, 80);
        info.spawn = { p: new V3(0, 0, 16), yaw: 0 }; info.spawnRange = { p: new V3(0, 0, -51), yaw: 0 };
      } },
    { kind: 'story', theme: { sky: [0x1c1b24, 0x5f443a, 0x2a2020], fog: [0x231a1e, 26, 125], sun: [0xffb48a, 1.05, 40, 45, -30], hemi: [0xb8b4cc, 0x4a4850, 1.6] }, shadow: 60,
      build(info) {
        // 사립 해오름 고등학교, 4 floors + roof. Floors sit side by side (never above each other on the map grid) and are
        // joined by real staircases, so the zombie flow field stays 2-D while you climb.
        const F1 = 0, F2 = 4.5, F3 = 9, F4 = 13.5, RF = 18;
        const ROOMS = []; // [x0, x1, z0, z1, floorY, ceilH (0 = open sky), floor texture]
        const R = (x0, x1, z0, z1, y, ch, fk = 'lino') => { ROOMS.push([x0, x1, z0, z1, y, ch, fk]); };
        // 1F: 3-A, 3-B, corridor, east hall, south hall, side rooms (ambush doors), stair A up
        R(-9, 9, 6, 20, F1, 4.2, 'wood'); R(-1, 1, 4, 6, F1, 4.2);
        R(16, 34, 6, 20, F1, 4.2, 'wood'); R(24, 26, 4, 6, F1, 4.2);
        R(-34, -16, 6, 20, F1, 4.2, 'wood'); R(-26, -24, 4, 6, F1, 4.2);
        R(-40, 44, -2, 4, F1, 4.2);
        R(38, 44, -70, -2, F1, 4.2); R(-40, 44, -76, -70, F1, 4.2);
        R(26, 36, -34, -24, F1, 4.2); R(36, 38, -30, -28, F1, 4.2);
        R(26, 36, -62, -52, F1, 4.2); R(36, 38, -58, -56, F1, 4.2);
        R(-8, 8, -68, -58, F1, 4.2); R(-1, 1, -70, -68, F1, 4.2);
        R(-34, -22, -68, -58, F1, 4.2); R(-29, -27, -70, -68, F1, 4.2);
        R(-52, -40, -76, -70, F1, 8.7, 'stone');
        // the long way round (the east hall has come down): old wing, its west link and the way back, with two rooms he can burst out of
        R(-36, 38, -18, -12, F1, 4.2); R(-36, -30, -46, -18, F1, 4.2); R(-30, 38, -46, -40, F1, 4.2);
        R(4, 14, -10, -4, F1, 4.2); R(8, 10, -12, -10, F1, 4.2); R(-14, -4, -56, -48, F1, 4.2); R(-10, -8, -48, -46, F1, 4.2);
        // 2F: landing, long corridor, auditorium (+ its doors), backstage stair B
        R(-58, -52, -76, -70, F2, 4.2); R(-130, -58, -76, -68, F2, 4.2);
        R(-126, -76, -60, -14, F2, 8.5, 'gymWood'); R(-104, -98, -68, -60, F2, 4.2);
        R(-84, -78, -14, -2, F2, 8.7, 'stone');
        // the rooms that carry the longer story: broadcast room (2F), library (3F), science lab (4F)
        R(-74, -58, -66, -48, F2, 4.2, 'wood'); R(-67, -65, -68, -66, F2, 4.2);
        R(-118, -88, -12, 4, F3, 4.2, 'wood'); R(-103, -101, 4, 6, F3, 4.2);
        R(-95, -83, 24, 46, F4, 4.4); R(-90, -88, 46, 48, F4, 4.4);
        // 3F: landing, corridor, multipurpose gym (boss), cafeteria, stair C
        R(-84, -78, -2, 6, F3, 4.2); R(-138, -56, 6, 12, F3, 4.2);
        R(-80, -56, 14, 40, F3, 6.5, 'gymWood'); R(-71, -65, 12, 14, F3, 4.2);
        R(-128, -98, 14, 40, F3, 4.2); R(-115, -111, 12, 14, F3, 4.2);
        R(-138, -132, 12, 24, F3, 8.7, 'stone');
        // 4F: approach, the big hall, roof stair D, stair hut, roof
        R(-138, -132, 24, 48, F4, 4.4); R(-138, -60, 48, 66, F4, 4.8);
        R(-66, -60, 66, 78, F4, 8.9, 'stone'); R(-66, -60, 78, 86, RF, 3.4);
        R(-100, -40, 86, 130, RF, 0, 'oldConc');
        // the switch room (2F) and the annex across an open bridge (3F): first-year rooms, the pool with a sunken basin, the nurse's room
        R(-56, -54, -70, -68, F2, 4.2); R(-57, -43, -68, -50, F2, 4.2);
        R(-56, -38, 6, 12, F3, 4.2); R(-44, -38, 12, 44, F3, 0, 'oldConc'); R(-44, 30, 44, 50, F3, 4.2);
        R(-17, -15, 42, 44, F3, 4.2); R(-24, -8, 26, 42, F3, 4.2, 'wood'); R(11, 13, 42, 44, F3, 4.2); R(4, 20, 26, 42, F3, 4.2, 'wood');
        R(-21, -19, 50, 52, F3, 4.2); for (const [a, b, c, d] of [[-36, -4, 52, 58], [-36, -4, 78, 84], [-36, -30, 58, 78], [-10, -4, 58, 78]]) R(a, b, c, d, F3, 7); R(-30, -10, 58, 78, F3 - 1.1, 8.1);
        R(-4, -2, 67, 69, F3, 4.2); R(-2, 14, 60, 76, F3, 4.2, 'wood');
        info.bounds = [-140, 46, -78, 132];
        const X0 = -142, Z0 = -80, NX = 190, NZ = 214, cell = new Uint8Array(NX * NZ), fy = new Float32Array(NX * NZ), top = new Float32Array(NX * NZ);
        for (const [x0, x1, z0, z1, y, ch] of ROOMS) for (let z = Math.ceil(z0); z < z1; z++) for (let x = Math.ceil(x0); x < x1; x++) { const k = (x - X0) + (z - Z0) * NX; cell[k] = 1; fy[k] = y; top[k] = Math.max(top[k], y + (ch ? ch + .4 : 1.6)); }
        // walls: every empty cell next to a room, as tall as the tallest neighbour (parapets on the open roof)
        const code = new Int16Array(NX * NZ);
        for (let z = 1; z < NZ - 1; z++) for (let x = 1; x < NX - 1; x++) { const k = x + z * NX; if (cell[k]) continue; let h = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const q = k + dx + dz * NX; if (cell[q]) h = Math.max(h, top[q]); } if (h) code[k] = Math.round(h * 10); }
        const used = new Uint8Array(NX * NZ), walls = [], RAIL = Math.round((F3 + 1.6) * 10); // the bridge gets its own low walls
        for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
          const k = x + z * NX, h = code[k]; if (!h || used[k]) continue;
          let w = 1; while (x + w < NX && code[k + w] === h && !used[k + w]) w++;
          let d = 1; outer: while (z + d < NZ) { for (let i = 0; i < w; i++) { const q = x + i + (z + d) * NX; if (code[q] !== h || used[q]) break outer; } d++; }
          for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) used[x + i + (z + j) * NX] = 1;
          const H = h / 10; walls.push([X0 + x, Z0 + z, w, d, H]); if (h === RAIL) continue; const m = addBox(X0 + x + w / 2, 0, Z0 + z + d / 2, w, H, d, 'schoolWall', 4.5); m.castShadow = H > 18;
        }
        const grid = { X0, Z0, NX, NZ, cell, block(x, z, w, d, pad = .3) { for (let zz = Math.floor(z - d / 2 - pad); zz <= Math.ceil(z + d / 2 + pad) - 1; zz++) for (let xx = Math.floor(x - w / 2 - pad); xx <= Math.ceil(x + w / 2 + pad) - 1; xx++) { const q = (xx - X0) + (zz - Z0) * NX; if (q >= 0 && q < cell.length) cell[q] = 0; } } };
        info.grid = grid;
        { const hi = new Float32Array(NX * NZ); for (let k = 0; k < hi.length; k++) hi[k] = top[k] ? top[k] - 1.5 : 0; for (const [x0, x1, z0, z1, y, ch] of ROOMS) if (!ch) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) hi[(x - X0) + (z - Z0) * NX] = y === F3 ? y + 3.4 : 60; info.cells = { X0, Z0, NX, NZ, cell: cell.slice(), lo: fy.slice(), hi }; }
        // wherever a tall room meets a lower one, the wall carries on above the lower ceiling (no way onto the ceilings)
        { const seg = (axis, c, a, b, lo, hiY) => { const h = hiY - lo; if (axis === 'x') addBox(c, lo, (a + b) / 2, .3, h, b - a, 'schoolWall', 4.5); else addBox((a + b) / 2, lo, c, b - a, h, .3, 'schoolWall', 4.5); };
          const run = (axis, N, M, at) => { for (let i = 1; i < N; i++) { let s0 = -1, key = ''; for (let j = 0; j <= M; j++) { let k = ''; if (j < M) { const p = at(i - 1, j), q = at(i, j); if (cell[p] && cell[q]) { const a = top[p], b = top[q]; if (Math.abs(a - b) > .35 && Math.min(a, b) > 0) { const oa = a - fy[p] < 2, ob = b - fy[q] < 2; if (!(oa || ob)) k = (Math.min(a, b) - .4).toFixed(2) + '|' + (Math.max(a, b) - .05).toFixed(2); } } } if (k !== key) { if (key) { const [lo, up] = key.split('|').map(Number); seg(axis, (axis === 'x' ? X0 : Z0) + i, (axis === 'x' ? Z0 : X0) + s0, (axis === 'x' ? Z0 : X0) + j, lo, up); } key = k; s0 = j; } } } };
          run('x', NX, NZ, (i, j) => i + j * NX); run('z', NZ, NX, (i, j) => j + i * NX); }
        // floors (raised floors are solid slabs), ceilings, light panels
        const flm = {};
        const flMat = (k, rep) => { const key = k + rep; if (!flm[key]) { const t = mat(k).map.clone(); t.needsUpdate = true; t.repeat.set(1 / rep, 1 / rep); t.wrapS = t.wrapT = THREE.RepeatWrapping; flm[key] = new THREE.MeshStandardMaterial({ map: t, roughness: k === 'gymWood' ? .35 : .7, metalness: 0 }); } return flm[key]; };
        const fl = (x0, x1, z0, z1, y, k, rep = 2) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (z1 - z0)); const m = new THREE.Mesh(g, flMat(k, rep)); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y + .003, (z0 + z1) / 2); m.receiveShadow = true; group.add(m); if (y > 0) collide((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, y, z1 - z0); };
        const ceil = new THREE.MeshStandardMaterial({ map: mat('ceilTile').map, emissiveMap: mat('ceilTile').map, emissive: 0x6a655c, roughness: .95 }), lampM = new THREE.MeshBasicMaterial({ color: 0xf4f1e0 });
        for (const [x0, x1, z0, z1, y, ch, fk] of ROOMS) {
          if (fk !== 'stone') fl(x0, x1, z0, z1, y, fk, fk === 'gymWood' ? 4 : fk === 'oldConc' ? 4 : 2);
          if (!ch) continue;
          const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = y + ch;
          const r = new THREE.Mesh(worldBox(w, .3, d, 2.4), ceil); r.position.set(cx, ry + .15, cz); group.add(r); solids.push({ min: new V3(x0, ry, z0), max: new V3(x1, ry + .3, z1) });
          if (w * d > 20 && fk !== 'stone') for (let x = x0 + 3; x < x1 - 1; x += 6) for (let z = z0 + 2; z < z1 - 1; z += Math.max(4, d / 2)) { dbox(x, ry - .05, z, 1.8, .05, .5, lampM, false); dbox(x, ry - .07, z - .29, 1.96, .07, .08, MS.steel, false); dbox(x, ry - .07, z + .29, 1.96, .07, .08, MS.steel, false); }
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
        // ---- furniture and wall dressing (all of it merges into a handful of draw calls) ----
        const M_ = c => new THREE.MeshStandardMaterial({ color: c, roughness: .65 }), birch = M_(0xc79a62), birchD = M_(0x9a7040), legM = new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: .4, metalness: .6 }), frameM = M_(0xe4e0d4), creamM = M_(0xcfc6ae), redM_ = M_(0xb02a22), curtM = new THREE.MeshStandardMaterial({ color: 0x8f9a86, roughness: 1 }), plasticM = M_(0x3f6fa8), lockA = M_(0x5f7f8c), lockB = M_(0x7a94a0), greenGlow = new THREE.MeshBasicMaterial({ color: 0x46e08a });
        const paneM = new THREE.MeshBasicMaterial({ map: mat('nightWin').map }), notM = new THREE.MeshStandardMaterial({ map: mat('notice').map, roughness: .9 });
        const part = (g, x, y, z, w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
        const drop = (g, sh) => { g.updateMatrix(); for (const o of [...g.children]) { o.updateMatrix(); o.matrix.premultiply(g.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); o.castShadow = !!sh; o.receiveShadow = true; group.add(o); } };
        const grp = (x, y, z, ry = 0, rx = 0, rz = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); return g; };
        const desk = (x, y, z, ry = 0, tip = 0) => { const g = grp(x, y + (tip ? .32 : 0), z, ry, tip); part(g, 0, .735, 0, 1.15, .035, .58, birch); part(g, 0, .62, .03, 1, .13, .44, legM); for (const a of [-1, 1]) { for (const b of [-1, 1]) part(g, a * .5, .36, b * .22, .035, .72, .035, legM); part(g, a * .5, .04, 0, .035, .035, .5, legM); } drop(g, true); };
        const chair = (x, y, z, ry = 0, tip = 0) => { const g = grp(x, y + (tip ? .22 : 0), z, ry, tip); part(g, 0, .44, 0, .42, .03, .4, birch); part(g, 0, .78, .19, .42, .22, .025, birch); for (const a of [-1, 1]) { part(g, a * .18, .22, -.16, .025, .44, .025, legM); part(g, a * .18, .45, .18, .025, .9, .025, legM); } drop(g); };
        // on a wall: (x, z) is the wall face, ry turns it so its front looks along +z
        const win_ = (x, y, z, ry, w = 2.6, h = 1.7) => { const g = grp(x, y, z, ry); part(g, 0, 1.15 + h / 2, .015, w, h, .02, paneM); for (const a of [-.5, 0, .5]) part(g, a * w, 1.15 + h / 2, .05, a ? .1 : .06, h + .1, .08, frameM); for (const a of [0, .68, 1]) part(g, 0, 1.15 + h * a, .05, w + .1, a === .68 ? .05 : .1, .08, frameM); part(g, 0, 1.08, .12, w + .3, .05, .24, frameM); part(g, 0, .55, .12, w * .8, .6, .16, frameM); for (let i = 0; i < 9; i++) part(g, (i / 8 - .5) * w * .74, .55, .21, .05, .52, .03, creamM); if (Math.random() < .3) for (let i = 0; i < 4; i++) { if (Math.random() < .2) continue; const o = part(g, rand(-.1, .1), 1.3 + i * h * .27, .13, w + .35, .24, .04, i % 2 ? birchD : birch); o.rotation.z = rand(-.12, .12); } drop(g); };
        const curtain = (x, y, z, ry, w = 2.6) => { const g = grp(x, y, z, ry); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) part(g, s * (w / 2 + .12 - i * .1), 1.95, .12 + (i % 2) * .05, .11, 2.1, .06, curtM); part(g, 0, 3.03, .13, w + .5, .05, .05, legM); drop(g); };
        const notice_ = (x, y, z, ry, w = 2.6) => { const g = grp(x, y, z, ry); part(g, 0, 2, .03, w, 1.25, .03, notM); for (const a of [-1, 1]) { part(g, a * w / 2, 2, .04, .07, 1.35, .06, birchD); part(g, 0, 2 + a * .65, .04, w + .07, .07, .06, birchD); } drop(g); };
        const extin = (x, y, z, ry) => { const g = grp(x, y, z, ry); part(g, 0, .75, .06, .36, .62, .06, redM_); part(g, 0, .75, .1, .22, .46, .05, M_L); drop(g); const c = mesh(new THREE.CylinderGeometry(.07, .07, .4, 10), redM_, x + Math.sin(ry) * .14, y + .72, z + Math.cos(ry) * .14, false); c.scale.setScalar(1); };
        const M_L = M_(0xd8d8d2), M_C = new THREE.MeshStandardMaterial({ color: 0x7a1424, roughness: 1 }), M_B = M_(0xd2691e);
        const clockM = new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: .4 });
        const clock_ = (x, y, z, ry) => { const g = grp(x, y, z, ry); part(g, 0, 2.95, .05, .5, .5, .06, legM); part(g, 0, 2.95, .085, .42, .42, .02, clockM); part(g, 0, 3.02, .1, .025, .16, .01, MS.black); part(g, .05, 2.95, .1, .12, .025, .01, MS.black); drop(g); };
        const fount = (x, y, z, ry) => { const g = grp(x, y, z, ry); part(g, 0, .45, .22, 1.7, .9, .42, M_L); part(g, 0, .92, .24, 1.8, .06, .5, MS.steel); part(g, 0, 1.25, .04, 1.8, .6, .05, creamM); for (const a of [-.55, 0, .55]) { part(g, a, 1.05, .16, .04, .22, .04, MS.steel); part(g, a, 1.15, .24, .04, .04, .18, MS.steel); } drop(g); };
        const lockers = (x, y, z, ry, n) => { const g = grp(x, y, z, ry); for (let i = 0; i < n; i++) { const X = (i - (n - 1) / 2) * .46, m = i % 5 === 3 ? lockB : lockA, open = Math.random() < .08; part(g, X, 1, .2, .45, 1.95, .4, m); if (open) { const d = part(g, X - .3, 1.05, .52, .03, 1.75, .4, lockB); d.rotation.y = -.5; part(g, X, 1.05, .405, .39, 1.75, .01, MS.black); } else { part(g, X, 1.05, .41, .4, 1.78, .02, m); for (const k of [0, .06, .12]) part(g, X, 1.68 + k, .423, .22, .02, .01, MS.black); part(g, X + .14, 1.02, .43, .03, .14, .03, MS.steel); } } part(g, 0, .03, .2, n * .46, .08, .36, MS.black); drop(g); };
        const pilaster = (x, y, z, ry, h) => { const g = grp(x, y, z, ry); part(g, 0, h / 2, .1, .5, h, .2, creamM); part(g, 0, .12, .12, .58, .24, .26, MS.trim); part(g, 0, h - .14, .12, .58, .18, .26, frameM); drop(g); };
        const cable = (x0, x1, y, z) => { for (const [k, r, m] of [[0, .07, legM], [.2, .045, redM_], [.34, .03, MS.steel]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, x1 - x0, 6), m); c.rotation.z = Math.PI / 2; c.position.set((x0 + x1) / 2, y, z + k); group.add(c); } };
        // a row of things along a wall: every `st` metres, the next kind from the list
        const along = (axis, c, a0, a1, y, ry, st, kinds, skip = []) => { let n = 0; for (let a = a0; a <= a1; a += st, n++) { if (skip.some(([p, q]) => a > p - 1.4 && a < q + 1.4)) continue; const k = kinds[n % kinds.length], [x, z] = axis === 'x' ? [a, c] : [c, a]; if (k) k(x, y, z, ry); } };
        // door openings: frame, lintel up to the ceiling, threshold
        const plain = m => { const u = m.geometry.attributes.uv; let mx = .01; for (let i = 0; i < u.count; i++) mx = Math.max(mx, u.getY(i)); const k = Math.min(1, .5 / mx); for (let i = 0; i < u.count; i++) u.setY(i, .46 + u.getY(i) * k); }; // only the painted upper half of the wall texture
        const doorway = (x, z, ax, w, y, ch, h = 3.05) => { const T = 2; if (ax === 'z') { plain(addBox(x, y + h, z, w, ch - h, T, 'schoolWall', 4.5)); for (const s of [-1, 1]) { deco(x + s * (w / 2 - .05), y, z, .1, h, T + .16, birchD); } deco(x, y + h - .1, z, w, .1, T + .16, birchD); } else { plain(addBox(x, y + h, z, T, ch - h, w, 'schoolWall', 4.5)); for (const s of [-1, 1]) deco(x, y, z + s * (w / 2 - .05), T + .16, h, .1, birchD); deco(x, y + h - .1, z, T + .16, .1, w, birchD); } };
        for (const x of [0, 25, -25]) doorway(x, 5, 'z', 2, F1, 4.2);
        doorway(37, -29, 'x', 2, F1, 4.2); doorway(37, -57, 'x', 2, F1, 4.2); doorway(0, -69, 'z', 2, F1, 4.2); doorway(-28, -69, 'z', 2, F1, 4.2); doorway(9, -11, 'z', 2, F1, 4.2); doorway(-9, -47, 'z', 2, F1, 4.2);
        doorway(-66, -67, 'z', 2, F2, 4.2); doorway(-102, 5, 'z', 2, F3, 4.2); doorway(-89, 47, 'z', 2, F4, 4.4);
        doorway(-101, -61, 'z', 6, F2, 4.2, 3.65); doorway(-68, 13, 'z', 6, F3, 4.2, 3.4); doorway(-113, 13, 'z', 4, F3, 4.2, 3.4);
        // corridors
        { const W = win_, N = notice_, P = (x, y, z, ry) => pilaster(x, y, z, ry, 4.15), P4 = (x, y, z, ry) => pilaster(x, y, z, ry, 4.75);
          along('x', -2, -37, 36, F1, 0, 4, [W, W, N, W, fount, W, clock_]); along('x', -2, -39, 37, F1, 0, 8, [P]);
          along('x', 4, -36, 35, F1, Math.PI, 8, [P], [[-27, -23], [-1.5, 1.5], [23, 27]]);
          for (const [a, n] of [[33, 8], [-12, 8], [-28, 8]]) lockers(a, F1, -12, Math.PI, n);
          for (const [a, n] of [[-32, 8], [-19, 10], [-10, 14], [7, 14], [15, 14], [31.5, 14]]) lockers(a, F1, 4, Math.PI, n);
          along('z', 44, -66, 0, F1, -Math.PI / 2, 4.4, [W, W, N, W, extin]); along('z', 44, -68, 2, F1, -Math.PI / 2, 8.8, [P]);
          along('z', 38, -66, -6, F1, Math.PI / 2, 5, [N, clock_, extin], [[-31, -27], [-59, -55]]);
          along('x', -76, -36, 36, F1, 0, 4.5, [W, N, W, extin, W]); along('x', -76, -38, 40, F1, 0, 9, [P]);
          along('x', -70, -34, 34, F1, Math.PI, 6, [N, clock_, N, fount], [[-29, -27], [-1, 1]]);
          along('x', -76, -127, -60, F2, 0, 4.2, [W, W, N, W, extin, W]); along('x', -76, -129, -60, F2, 0, 8.4, [P]);
          for (const [a, n] of [[-120, 16], [-110, 14], [-90, 16], [-80, 16]]) lockers(a, F2, -68, Math.PI, n);
          along('x', 6, -128, -60, F3, 0, 4.2, [W, N, W, W, clock_, W], [[-84, -78], [-103.4, -100.6]]); along('x', 6, -130, -58, F3, 0, 8.4, [P], [[-84, -78], [-103.4, -100.6]]);
          for (const [a, n] of [[-124, 16], [-104, 18], [-93, 16], [-61, 10]]) lockers(a, F3, 12, Math.PI, n);
          along('x', 48, -128, -64, F4, 0, 4.2, [W, W, N, W, extin], [[-90.4, -87.6]]); along('x', 48, -130, -64, F4, 0, 8.4, [P4], [[-90.4, -87.6]]); along('z', -138, 51, 63, F4, Math.PI / 2, 4, [W]);
          for (let a = -132; a < -70; a += 10) lockers(a, F4, 66, Math.PI, 16);
          for (const x of [-116, -100, -84]) { addBox(x, F4, 57, .8, 4.8, .8, 'schoolWall', 4.5); deco(x, F4, 57, .95, .25, .95, MS.trim); deco(x, F4 + 4.5, 57, 1, .3, 1, frameM); grid.block(x, 57, .8, .8); }
          along('z', -138, 27, 45, F4, Math.PI / 2, 4.5, [N, W]);
          along('x', -18, -28, 35, F1, 0, 5.5, [W, null, N, W, extin]); along('x', -12, -33, 35, F1, Math.PI, 7, [N, null, W, clock_], [[7, 11]]); along('x', -46, -27, 35, F1, 0, 6, [W, N, null, W], [[-11, -7]]); along('x', -40, -27, 35, F1, Math.PI, 7.5, [null, N, W, fount]); along('z', -36, -43, -16, F1, Math.PI / 2, 5, [W, null, W, N]);
          cable(-35.8, 37.8, 3.95, -17.7); cable(-29.8, 37.8, 3.95, -45.7); cable(-39.8, 37.8, 3.95, -1.7); cable(-129.8, -58.2, F2 + 3.95, -75.7); cable(-137.8, -56.2, F3 + 3.95, 6.3); cable(-137.8, -60.2, F4 + 4.5, 48.4); }
        // exit signs over the ways out
        for (const [x, y, z, ax] of [[37.8, 3.3, 1, 'x'], [41, 3.3, -69.6, 'z'], [-39.6, 3.3, -73, 'x'], [-63, F4 + 3.7, 65.7, 'z'], [-101, F2 + 3.8, -67.8, 'z']]) { deco(x, y, z, ax === 'x' ? .1 : .9, .3, ax === 'x' ? .9 : .1, MS.black); deco(x, y + .04, z, ax === 'x' ? .13 : .82, .22, ax === 'x' ? .82 : .13, greenGlow); }
        // stairwells: windows on the outer wall, tiled landings, wall rails
        const rail_ = (x0, y0, z0, x1, y1, z1) => { const a = new V3(x0, y0, z0), b = new V3(x1, y1, z1), c = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, a.distanceTo(b), 6), birchD); c.position.copy(a).lerp(b, .5); c.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); group.add(c); };
        for (const s of [-75.88, -70.12]) rail_(-41, F1 + 1, s, -52, F2 + 1, s);
        for (const s of [-83.88, -78.12]) rail_(s, F2 + 1, -13, s, F3 + 1, -2);
        for (const s of [-137.88, -132.12]) rail_(s, F3 + 1, 13, s, F4 + 1, 24);
        for (const s of [-65.88, -60.12]) rail_(s, F4 + 1, 67, s, RF + 1, 78);
        win_(-46, F2 + .4, -76, 0, 3, 2); win_(-84, F3 + .2, -7, Math.PI / 2, 3, 2); win_(-138, F4 + .2, 18, Math.PI / 2, 3, 2); win_(-60, RF, 71, -Math.PI / 2, 3, 2);
        // ---- classrooms 3-A / 3-B / 3-C ----
        const classroom = (cx, name, packed) => {
          for (const dx of [-6, -2, 2, 6]) for (const z of [9.5, 12, 14.5, 17]) {
            const x = cx + dx; if (packed && Math.random() < .3) { desk(x, 0, z, Math.random() * 3, Math.PI / 2 * .98); chair(x + .7, 0, z + .5, Math.random() * 6, Math.PI / 2); continue; }
            collide(x, 0, z, 1.15, .75, .58); desk(x, 0, z); chair(x + rand(-.1, .1), 0, z + .55, rand(-.3, .3)); if (Math.random() < .5) deco(x + rand(-.3, .3), .755, z, .3, .03, .22, [redM_, plasticM, frameM][Math.floor(Math.random() * 3)]); if (Math.random() < .5) deco(x - .62, .3, z + .1, .16, .4, .3, [plasticM, MS.black, redM_][Math.floor(Math.random() * 3)]); grid.block(x, z + .2, 1.2, 1.2, .1);
          }
          collide(cx, 0, 18.4, 1.5, 1.1, .7); grid.block(cx, 18.4, 1.5, .7); deco(cx, 0, 18.4, 1.3, 1.02, .6, birchD); deco(cx, 1.02, 18.4, 1.5, .06, .75, birch); deco(cx, .2, 18.08, .9, .6, .03, birch);
          addBox(cx, 0, 19.4, 9, .14, 1.2, 'woodDark');
          deco(cx, 1.2, 19.9, 7, 1.7, .06, chalkM); for (const [w, h, x, y] of [[7.2, .1, 0, 1.12], [7.2, .1, 0, 2.9], [.1, 1.88, -3.6, 1.12], [.1, 1.88, 3.6, 1.12]]) deco(cx + x, y, 19.88, w, h, .1, birchD); deco(cx, 1.1, 19.78, 7, .04, .16, MS.steel);
          deco(cx - 6.3, 1.9, 19.75, 1.9, 1.1, .12, MS.black); deco(cx - 6.3, 1.96, 19.68, 1.78, .98, .02, new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: .15 })); clock_(cx + 5.4, 0, 20, Math.PI);
          notice_(cx - 5.2, 0, 6, 0, 4); notice_(cx + 5.2, 0, 6, 0, 3); for (const z of [8.6, 12.6, 16.6]) for (const s of [-1, 1]) { win_(cx + s * 9, 0, z, -s * Math.PI / 2, 2.6, 1.7); curtain(cx + s * 9, 0, z, -s * Math.PI / 2); }
          lockers(cx + 6.4, 0, 6, 0, 8); deco(cx - 8.6, 0, 18.8, .5, .7, .5, plasticM);
          for (const z of [10.6, 15.4]) deco(cx, 4.0, z, 17.6, .2, .14, creamM);
          label3(name, '', '#f0e8d0', cx, 3.6, 4.6, 1.6);
        };
        classroom(0, '3-A'); classroom(25, '3-B', true); classroom(-25, '3-C');
        // 3-A: the barricade the students threw up against the door (shoved aside once the door is breached)
        for (const [x, z, r] of [[-2.2, 6.9, .3], [2.4, 7.1, -.2], [0, 7.6, 1.4]]) { desk(x, 0, z, r); }
        // ---- 1F corridor: lockers, doors, boards, rubble at the dead end ----
        for (let i = 0; i < 9; i++) { const s = rand(.8, 1.8); addBox(-38.5 + rand(-1, 1), 0, rand(-1.5, 3.5), s, s * .7, s, 'stone'); }
        grid.block(-38.5, 1, 4, 6);
        label3('비상계단 ✕', '무너짐', '#ff5a5a', -37, 3.2, 1, 1.6);
        // ---- chase route: east hall + south hall, crammed with obstacles (go round or vault the low ones) ----
        const lockerFall = (x, z, w, d) => { collide(x, 0, z, w, 1.2, d); grid.block(x, z, w, d); const L = Math.max(w, d), n = Math.round(L / .46), ax = w > d; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .46, m = i % 4 === 2 ? lockB : lockA; if (ax) { deco(x + a, 0, z, .45, 1.1 + (i % 3) * .04, .85, m); deco(x + a, 1.12, z, .36, .1, .74, m); } else { deco(x, 0, z + a, .85, 1.1 + (i % 3) * .04, .45, m); deco(x, 1.12, z + a, .74, .1, .36, m); } } };
        const deskPile = (x, z) => { collide(x, 0, z, 1.4, 1.5, 1.4); grid.block(x, z, 1.4, 1.4); desk(x, 0, z - .35, .1); desk(x + .05, 0, z + .35, -.15); desk(x, .77, z, 1.5); chair(x + .2, 1.5, z, 2, 1.2); chair(x - .5, .1, z + .5, 1, 1.4); };
        const bench = (x, z, w, d) => { collide(x, 0, z, w, .85, d); grid.block(x, z, w, d); deco(x, .74, z, w, .1, d, birch); deco(x, .3, z, w * .96, .08, d * .8, birchD); const ax = w > d, L = Math.max(w, d); for (const a of [-.45, 0, .45]) deco(x + (ax ? a * L : 0), 0, z + (ax ? 0 : a * L), ax ? .1 : d * .9, .74, ax ? d * .9 : .1, legM); };
        for (const [z, side] of [[-10, -1], [-17, 1], [-24, 0], [-36, -1], [-43, 1], [-50, 0], [-60, -1], [-66, 1]]) {
          if (side === 0) { deskPile(41, z); } else if (side < 0) lockerFall(39.8, z, 3.6, .9); else lockerFall(42.2, z, 3.6, .9);
        }
        bench(41, -30, 6, .6); bench(42.2, -55, 3.6, .6);
        for (const [x, side] of [[34, 1], [26, -1], [18, 0], [10, 1], [2, -1], [-6, 0], [-14, 1], [-20, -1], [-30, 0], [-36, 1]]) {
          if (side === 0) deskPile(x, -73); else if (side > 0) lockerFall(x, -71.8, .9, 3.6); else lockerFall(x, -74.2, .9, 3.6);
        }
        bench(22, -71.8, .6, 3.6); bench(-25, -74.2, .6, 3.6);
        // the east hall has come down: slabs, beams and bent lockers up to the ceiling
        { const hole = new THREE.MeshStandardMaterial({ color: 0x5f594f, roughness: 1 }), bar = M_(0x5a3a28); collide(41, 0, -20.6, 6, 4.2, 1.8); grid.block(41, -20.6, 6, 1.8);
          for (let i = 0; i < 46; i++) { const h = rand(0, 3.7), s = rand(.5, 1.5) * (1.15 - h * .12), o = deco(38 + rand(.3, 5.7), h, -20.6 + rand(-.5, .5) * (2.9 - h * .3), s, s * rand(.35, .8), s * rand(.5, 1), i % 5 === 4 ? lockA : hole); o.rotation.set(rand(-.5, .5), rand(0, 3), rand(-.5, .5)); }
          for (let i = 0; i < 9; i++) { const o = deco(38 + rand(.5, 5.5), rand(.8, 3), -20.6 + rand(-.8, .8), .06, rand(1.5, 3), .06, bar); o.rotation.set(rand(-1, 1), 0, rand(-1, 1)); }
          label3('← 2층 계단', '돌아가는 길', '#7af7a8', 40, 3.4, -17.6, 1.7); label3('← 2층 계단', '', '#7af7a8', -33, 3.4, -44.6, 1.5); label3('2층 계단 →', '', '#7af7a8', 40.6, 3.4, -45.6, 1.5); label3('구관', '과학 · 미술', '#9a8a7a', 35, 3.4, -12.5, 1.2);
          for (const [x, z] of [[9, -7], [-9, -52]]) { for (let i = 0; i < 3; i++) addBox(x + (i < 2 ? -3 : 3), 0, z + (i - 1) * 1.7, 1, 1, 1, 'woodDark'); for (const y of [.3, 1, 1.7, 2.4]) deco(x + 3, y, z + (z < -40 ? -3.6 : 2.6), 2.6, .05, .5, MS.steel); }
          lockerFall(23, -13.1, 3.4, .9); deskPile(-14, -13.4); bench(-4, -16.2, .6, 3.6); deskPile(-33, -30); lockerFall(-15, -44.9, 3.4, .9); deskPile(12, -43); bench(22.5, -44.2, .6, 3.6); lockerFall(34, -41.1, 3.4, .9); }
        // furniture along that way: it stands against the wall until he comes, then it goes over
        info.topples = []; const rnd_ = i => { const q = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; };
        const topple = (x, z, ry, kind, wreck) => { const g = new THREE.Group(), sx = Math.sin(ry), cz_ = Math.cos(ry), D = .82, w = kind === 'vend' ? 1.7 : kind === 'shelf' ? 3.2 : 2.76, h = kind === 'shelf' ? 2.85 : 2.6, along_ = Math.abs(cz_) > .5; g.rotation.order = 'YXZ'; g.position.set(x + sx * D, 0, z + cz_ * D); g.rotation.y = ry; g.userData.dyn = true; group.add(g);
          const DZ = D / .5, b = (px, y, pz, a, e, c, m) => part(g, px, y, pz * DZ - D, a, e, c > .3 ? c * DZ : c, m);
          if (kind === 'vend') { b(0, h / 2, .25, w, h, .5, redM_); b(0, h * .62, .51, w * .8, h * .5, .02, new THREE.MeshBasicMaterial({ color: 0x9adcf0 })); for (let i = 0; i < 12; i++) b((i % 4 - 1.5) * .22, h * .46 + (i / 4 | 0) * .3, .525, .1, .2, .02, [plasticM, M_B, frameM][i % 3]); b(0, .3, .51, w * .7, .22, .03, MS.black); }
          else if (kind === 'shelf') { for (const s of [-1, 1]) b(s * (w / 2 - .03), h / 2, .22, .06, h, .44, birchD); b(0, h / 2, .02, w, h, .04, birchD); for (let i = 0; i < 6; i++) b(0, .06 + i * (h - .1) / 5, .22, w, .05, .44, birch); for (let i = 0; i < 5; i++) for (let q = 0; q < 12; q++) if (Math.random() < .8) b(-w / 2 + .2 + q * .25, .26 + i * (h - .1) / 5, .25, .17, .3, .26, [redM_, plasticM, creamM, M_B][(q * 3 + i) % 4]); }
          else for (let i = 0; i < 6; i++) { const X = (i - 2.5) * .46, m = i % 3 === 2 ? lockB : lockA; b(X, h / 2, .2, .45, h, .4, m); b(X, h / 2, .41, .4, h * .9, .02, m); for (const k of [0, .06, .12]) b(X, 1.68 + k, .423, .22, .02, .01, MS.black); b(X + .14, 1.02, .43, .03, .14, .03, MS.steel); }
          mergeStatic(g); for (const o of g.children) { o.castShadow = true; o.receiveShadow = true; }
          const bxs = (lo, hi, H) => { const ax = x + sx * lo, az = z + cz_ * lo, bx = x + sx * hi, bz = z + cz_ * hi, W = w / 2; return { min: new V3(along_ ? x - W : Math.min(ax, bx), 0, along_ ? Math.min(az, bz) : z - W), max: new V3(along_ ? x + W : Math.max(ax, bx), H, along_ ? Math.max(az, bz) : z + W) }; };
          const up = bxs(0, D, h), down = bxs(D, D + h, D), gc = bxs(0, wreck ? D : D + h, 1); if (wreck) down.only = {}; grid.block((gc.min.x + gc.max.x) / 2, (gc.min.z + gc.max.z) / 2, gc.max.x - gc.min.x, gc.max.z - gc.min.z, .05); solids.push(up);
          const q = { g, up, down, s: 0, t: 0, c: new V3((down.min.x + down.max.x) / 2, 0, (down.min.z + down.max.z) / 2), set(f) { const drop_ = f ? up : down, add_ = f ? down : up, i = solids.indexOf(drop_); if (i >= 0) solids.splice(i, 1); if (!solids.includes(add_)) solids.push(add_); g.rotation.x = f ? Math.PI / 2 : 0; q.s = f ? 2 : 0; q.t = 0; }, wreck: !!wreck }; info.topples.push(q); return q; };
        // two places where the corridor closes completely but for a gap: [x, z, the way you are running]
        info.wrecks = [[-16, -15, -1], [-10, -73, -1]].map(([x, z, dir]) => {
          const tp = [topple(x, z - 3, 0, 'locker', true), topple(x, z + 3, Math.PI, 'shelf', true)], g = new THREE.Group(); g.position.set(x, 0, z); g.userData.dyn = true; group.add(g);
          const bit = (px, y, pz, a, e, c, m, rx = 0, ry = 0, rz = 0) => { const o = part(g, px, y, pz, a, e, c, m); if (o && o.rotation) o.rotation.set(rx, ry, rz); return o; };
          for (const s of [-1, 1]) {
            bit(-.15, 1.02, s * 1.72, .8, 2.7, .84, lockA, -s * .86, 0, .06); bit(.5, 1.55, s * 1.5, .7, 2.3, .6, lockB, -s * .55, .12, -.12); bit(-.62, 1.5, s * 2.1, .5, 2.5, 1.3, birchD, -s * .3, -.15, .2); // cupboards leaning on each other
            for (let i = 0; i < 3; i++) { const y = .42 + i * .62, pz = s * (1.0 + i * .62), rz = [.5, -.7, 1.1][i] * s; bit([.55, -.55, .3][i], y, pz, 1.1, .05, .62, birch, .3 * s, .4 * i, rz); for (const lx of [-.45, .45]) bit([.55, -.55, .3][i] + lx, y - .3, pz + .1 * s, .05, .68, .05, MS.steel, .5 * s, 0, rz); }
            for (let i = 0; i < 5; i++) bit(rnd_(i * 3 + s) * 1.1, .2 + (i % 3) * .3, s * (.7 + (i % 3) * .34), .42, .06, .42, [plasticM, birch, redM_][i % 3], i * .9, i, i * 1.3);
            bit(0, 2.5, s * 1.75, 1.7, .4, 2, birchD, s * .12, .1, .1); bit(.1, .35, s * 2.4, 1.9, .7, 1.1, lockB, 0, .15, 0);
            for (let i = 0; i < 12; i++) bit(rnd_(i + s * 7) * 1.4, .05 + (i % 4) * .04, s * (.4 + i * .2), .3, .05, .22, [creamM, redM_, M_B][i % 3], 0, i, .1);
          }
          mergeStatic(g); for (const o of g.children) { o.castShadow = true; o.receiveShadow = true; } g.visible = false;
          const solid = { min: new V3(x - 1.15, 0, z - 3.1), max: new V3(x + 1.15, 4, z + 3.1), only: {} }; return { x, z, dir, tp, g, solid, s: 0, t: 0 };
        });
        for (const [x, z, ry, k] of [[29, -12, Math.PI, 'shelf'], [5.5, -18, 0, 'locker'], [.5, -12, Math.PI, 'locker'], [-8.9, -18, 0, 'vend'], [-24.5, -12, Math.PI, 'shelf'], [-36, -38, Math.PI / 2, 'locker'], [-30, -25, -Math.PI / 2, 'shelf'], [-22.2, -40, Math.PI, 'locker'], [9, -46, 0, 'shelf'], [3, -40, Math.PI, 'vend'], [18.2, -46, 0, 'locker'], [27, -46, 0, 'shelf'], [38, -48.2, Math.PI / 2, 'locker'], [29.25, -76, 0, 'locker'], [6, -70, Math.PI, 'locker'], [-31.6, -70, Math.PI, 'locker']]) topple(x, z, ry, k);
        info.fires = [[39.5, -19.2, 1.5], [42.5, -19, 1.7], [41, -22.2, 1.4], [20.5, -17.3, 1.1], [-1, -17.4, 1], [-16.5, -17.3, 1.3], [-34.8, -45, 1.5], [-31, -35, 1], [-19, -45.3, 1.1], [-3, -45.3, 1.2], [23.5, -40.7, 1.1], [43.2, -51, 1.2], [38.8, -66, 1.1], [24, -75.3, 1.2], [-3, -75.3, 1.2], [-17, -70.8, 1.1], [-39, -75.2, 1.4]];
        for (const [x, z, s] of info.fires) for (let i = 0; i < 5; i++) { const q = rand(.2, .5) * s, o = deco(x + rand(-.5, .5), 0, z + rand(-.4, .4), q, q * .5, q, MS.black); o.rotation.y = rand(0, 3); }
        // a janitor's cart and a vending machine knocked over
        block(43, -6, 1, 1.6, 1.1, 'dark'); deco(43, 1.1, -6, .9, .05, 1.5, MS.barrelY);
        block(-10, -71, 2, .9, 1.9, 'dark'); deco(-10, .9, -70.5, 1.6, .8, .05, new THREE.MeshBasicMaterial({ color: 0x5ac8ff }));
        // dark side rooms (the coach bursts out of these)
        for (const [x, z] of [[31, -29], [31, -57], [0, -63], [-28, -63]]) { for (let i = 0; i < 4; i++) addBox(x + rand(-3, 3), 0, z + rand(-3, 3), 1, 1, 1, 'woodDark'); for (const s of [-1, 1]) for (const y of [.3, 1, 1.7, 2.4]) deco(x + s * 2.5, y, z - 4.6, 3.6, .05, .5, MS.steel); }
        label3('창고', '', '#9a8a7a', 37.9, 3.4, -29, 1.2); label3('보건실', '', '#9a8a7a', 37.9, 3.4, -57, 1.2); label3('문서고', '', '#9a8a7a', 0, 3.4, -69.9, 1.2); label3('교무실', '', '#9a8a7a', -28, 3.4, -69.9, 1.2);
        label3('계단 ↑ 2층', '', '#ffd166', -44, 3.6, -70.4, 1.6);
        // ---- broadcast room: the mixing desk under a dead monitor wall ----
        { const Y = F2, scr = new THREE.MeshBasicMaterial({ color: 0x2b6f8a }), scr2 = new THREE.MeshBasicMaterial({ color: 0x18242c });
          label3('방송실', 'ON AIR', '#ff7a5a', -66, Y + 3.5, -68.4, 1.4); block(-66, -49.4, 8, 1.4, .95, 'dark', Y); deco(-66, Y + .95, -49.6, 7.8, .08, 1.1, legM);
          for (let i = 0; i < 22; i++) { deco(-69.4 + i * .32, Y + 1.03, -49.9 + (i % 3) * .16, .09, .05, .1, [redM_, greenGlow, frameM, plasticM][i % 4]); }
          for (let i = 0; i < 4; i++) { deco(-69 + i * 2, Y + 1.75, -48.2, 1.7, 1.05, .12, MS.black); deco(-69 + i * 2, Y + 1.8, -48.28, 1.55, .92, .02, i % 2 ? scr2 : scr); }
          deco(-66, Y + 1.0, -49.9, .05, .5, .05, MS.steel); deco(-66, Y + 1.48, -50, .12, .12, .2, MS.black);
          for (const x of [-73.3, -58.7]) for (const z of [-62, -58, -54]) { block(x, z, 1, 2.6, 2.1, 'dark', Y); for (let k = 0; k < 5; k++) deco(x + (x < -66 ? .52 : -.52), Y + .4 + k * .35, z, .03, .06, 2.1, k % 2 ? greenGlow : legM); }
          block(-70, -60, 2.2, 1, .75, 'woodDark', Y); block(-62.5, -57, 1, 2, .75, 'woodDark', Y); chair(-66.8, Y, -51.6, .4); chair(-63.4, Y, -52, 2, Math.PI / 2); notice_(-70.5, Y, -66, 0, 3); clock_(-61, Y, -66, 0); }
        // ---- library: tall shelves in rows, reading tables by the door ----
        { const Y = F3, cols = [redM_, plasticM, M_(0x3f7a4a), M_(0xc7a24a), M_(0x5a3f7a), creamM];
          label3('도서관', 'LIBRARY', '#ffd166', -102, Y + 3.5, 6.3, 1.5);
          for (const x of [-114, -110, -97, -93]) { block(x, -5, .9, 9, 2.5, 'woodDark', Y); for (const s of [-1, 1]) for (let sh = 0; sh < 4; sh++) for (let q = 0; q < 14; q++) if (Math.random() < .86) deco(x + s * .47, Y + .22 + sh * .58, -9.1 + q * .62, .1, .3 + Math.random() * .16, .5, cols[Math.floor(Math.random() * 6)]); }
          for (const [x, z] of [[-105.5, -1], [-100.5, -4.5], [-105.5, -8]]) { block(x, z, 2.6, 1.3, .76, 'wood', Y); chair(x - .6, Y, z + 1, 0); chair(x + .7, Y, z - 1, 3.1); deco(x + .3, Y + .77, z, .3, .06, .4, redM_); deco(x - .5, Y + .77, z + .2, .26, .05, .36, plasticM); }
          for (let i = 0; i < 26; i++) { const o = deco(-103 + rand(-13, 13), Y + .03, -4 + rand(-7, 7), .26, .06, .36, cols[i % 6]); o.rotation.y = Math.random() * 6; }
          for (const x of [-113, -91]) win_(x, Y, -12, 0, 3); clock_(-103, Y, -12, 0); notice_(-108, Y, 4, Math.PI, 3); }
        // ---- science lab: benches with sinks and flasks, the fume cupboard at the back ----
        { const Y = F4, gl = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .35, roughness: .1, transparent: true, opacity: .8 }), fl_ = [gl(0x6affb0), gl(0x6ab8ff), gl(0xffb04a), gl(0xd07aff)];
          label3('과학실', 'LAB', '#7af7a8', -89, Y + 3.6, 48.4, 1.4);
          for (const z of [30.5, 35, 39.5]) for (const x of [-92, -86]) { block(x, z, 3.2, 1.3, .92, 'dark', Y); deco(x, Y + .92, z, 3.3, .05, 1.4, frameM); for (let k = 0; k < 4; k++) { const f = mesh(new THREE.CylinderGeometry(.03, .1, .24, 10), fl_[(k + (z | 0)) % 4], x - 1.2 + k * .75, Y + 1.09, z + (k % 2) * .3 - .15, false); f.castShadow = false; } }
          block(-89, 25, 6, 1.4, .92, 'dark', Y); deco(-89, Y + .92, 25, 6.1, .05, 1.5, MS.steel); deco(-89, Y + 2.9, 24.7, 6, .5, 1.2, MS.steel); for (let k = 0; k < 6; k++) { mesh(new THREE.SphereGeometry(.13, 12, 8), fl_[k % 4], -91 + k * .8, Y + 1.1, 24.9, false); }
          for (const z of [29, 34, 39]) for (const s of [-1, 1]) win_(-89 + s * 6, Y, z, -s * Math.PI / 2, 2.4); notice_(-92.6, Y, 46, Math.PI, 2.6); }
        // ---- 2F corridor: lockers, broken windows, a toppled trophy case ----
        block(-86, -71, 2.4, .9, 1.8, 'woodDark', F2); block(-116, -73, 1.2, 1.2, 1.1, 'crate', F2); block(-70, -74, 2, .9, 1.1, 'low', F2);
        label3('강당', 'AUDITORIUM', '#ffd166', -101, F2 + 3.6, -68.4, 2);
        // ---- auditorium: rows of folding chairs, the stage, banners, the backstage exit ----
        const chairM = new THREE.MeshStandardMaterial({ color: 0x2a3a5a, roughness: .7 });
        for (let r = 0; r < 7; r++) for (let c = 0; c < 12; c++) { if (c === 5 || c === 6) continue; const x = -121 + c * 3.4, z = -54 + r * 3.6; const t = Math.random() < .25, g = grp(x, F2 + (t ? .22 : 0), z, t ? Math.random() * 6 : 0, t ? Math.PI / 2 : 0); part(g, 0, .45, 0, .46, .05, .44, chairM); part(g, 0, .8, .22, .46, .36, .04, chairM); for (const a of [-1, 1]) { part(g, a * .21, .3, .1, .03, .7, .03, legM).rotation.x = .5; part(g, a * .21, .3, -.02, .03, .7, .03, legM).rotation.x = -.5; } drop(g); }
        block(-104, -18, 38, 7, 1.2, 'woodDark', F2); addBox(-104, F2, -22.75, 10, .4, .5, 'woodDark'); addBox(-104, F2, -22.25, 10, .8, .5, 'woodDark');
        deco(-104, F2 + 1.2, -14.4, 38, 6.5, .1, new THREE.MeshStandardMaterial({ color: 0x6a1020, roughness: .9 }));
        label3('제 31회 해오름 축제', '', '#f0d080', -104, F2 + 6.2, -14.6, 3);
        label3('비상구 →', '무대 뒤', '#7af7a8', -81, F2 + 3.4, -14.6, 1.4);
        // the sad find: piles of school bags and a blanket where the 1st-years waited
        for (let i = 0; i < 16; i++) { const bp = deco(-118 + rand(0, 12), F2 + .12, -34 + rand(-4, 4), .35, .45, .2, new THREE.MeshStandardMaterial({ color: [0x2a3a6a, 0x7a2a2a, 0x2a2a2a, 0x3a5a3a, 0x6a4a8a][i % 5], roughness: .9 })); bp.rotation.set(Math.PI / 2, 0, Math.random() * 6); }
        deco(-112, F2 + .01, -34, 6, .02, 4, new THREE.MeshStandardMaterial({ color: 0x8a8a6a, roughness: 1 }));
        // ---- 3F: corridor, gym (PE boss), cafeteria (food + water) ----
        label3('다목적 체육실', '', '#ffd166', -68, F3 + 3.6, 11.6, 1.6); label3('급식실', '', '#ffd166', -113, F3 + 3.6, 11.6, 1.6); label3('계단 ↑ 4층', '', '#ffd166', -135, F3 + 3.4, 11.6, 1.4);
        // gym: mats, vaulting horse, a ball cart, hoops
        for (const [x, z] of [[-74, 22], [-62, 30], [-70, 34]]) block(x, z, 3, 2, .35, 'plat', F3);
        block(-63, 20, 2.2, .9, 1.2, 'woodDark', F3); block(-75, 30, 1.6, 1.6, 1, 'crate', F3);
        for (const x of [-79.6, -56.4]) deco(x, F3 + 3.2, 27, .1, 1.1, 1.8, new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
        paint(-68, 27, 22, .12, MS.paintW);
        // cafeteria: long tables, a serving counter, the storeroom shelves
        for (const z of [20, 26, 32]) for (const x of [-122, -112]) { collide(x, F3, z, 6, .78, 1.2); grid.block(x, z, 6, 1.2); deco(x, F3 + .73, z, 6, .05, 1.2, frameM); for (const a of [-2.6, 0, 2.6]) { deco(x + a, F3, z, .08, .73, .9, legM); } for (const s of [-1, 1]) { deco(x, F3 + .42, z + s * .95, 5.6, .05, .34, plasticM); for (const a of [-2.4, 2.4]) deco(x + a, F3, z + s * .95, .06, .42, .28, legM); } for (let k = 0; k < 4; k++) deco(x + rand(-2.6, 2.6), F3 + .78, z + rand(-.35, .35), .42, .03, .3, MS.steel); }
        block(-102, 26, 1.2, 18, 1.1, 'metal', F3); deco(-102, F3 + 1.1, 26, 1.3, .05, 18.2, MS.steel);
        for (const z of [36.5, 38.5]) block(-116, z, 18, .8, 2.2, 'metal', F3);
        // ---- 4F: the long hall ----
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
          const inM = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: .8 }), bx = (w, h, d, x, y, z, m, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
          bx(2.7, .16, 4.4, 0, .78, 0, inM); bx(2.74, .1, 4.44, 0, .68, 0, redM); bx(2.7, .22, 4.6, 0, 3.12, 0, bodyM); bx(1.5, .36, 2.4, 0, 3.36, .3, bodyM); // floor, roof, engine
          bx(2.7, 2.3, .14, 0, 1.95, 2.24, bodyM); bx(2.5, 2, .05, 0, 1.9, 2.15, inM); for (const s of [-1, 1]) { bx(.12, 2.3, .3, s * 1.3, 1.95, 2.05, bodyM); bx(.12, 2.3, .3, s * 1.3, 1.95, -2.05, bodyM); bx(.05, .05, 3.8, s * 1.22, 2.92, 0, MS.steel); bx(.5, .1, .5, s * .7, 1.2, -2.75, inM); bx(.5, .7, .1, s * .7, 1.5, -2.5, inM); }
          bx(2.7, .9, 1.7, 0, 1.15, -3, bodyM); bx(2.3, .7, .9, 0, 1.05, -4.1, bodyM); bx(2.5, 1.25, .08, 0, 2.2, -3.75, glassH, -.45); bx(2.72, .2, 1.5, 0, 3.02, -2.85, bodyM); for (const s of [-1, 1]) bx(.08, 1.3, 1.2, s * 1.31, 2.2, -2.85, glassH); bx(2.76, .26, .5, 0, 1.3, 2.05, redM); bx(2.72, .2, 1.72, 0, 1.3, -3, redM);
          const tail = new THREE.Mesh(new THREE.CylinderGeometry(.45, .18, 6, 4, 1, false, Math.PI / 4), bodyM); tail.rotation.x = -Math.PI / 2; tail.position.set(0, 2.4, 5.2); g.add(tail);
          const fin = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.4, .9), redM); fin.position.set(0, 2.8, 8); g.add(fin);
          for (const sx of [-1.1, 1.1]) { const sk = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, 4.4), MS.black); sk.position.set(sx, .1, 0); g.add(sk); for (const z of [-1.2, 1.2]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.08, .9, .08), MS.black); l.position.set(sx * .9, .55, z); g.add(l); } }
          const rotor = new THREE.Group(); rotor.position.y = 3.55; g.add(rotor); for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(.3, .05, 11), MS.black); bl.rotation.y = i * Math.PI / 2 + .3; rotor.add(bl); }
          const tr = new THREE.Group(); tr.position.set(.25, 2.8, 8.2); g.add(tr); for (let i = 0; i < 2; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(.04, 1.8, .15), MS.black); bl.rotation.x = i * Math.PI / 2; tr.add(bl); }
          const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3030, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); beacon.scale.setScalar(2.5); beacon.position.set(0, .8, 0); g.add(beacon);
          info.heli = { g, rotor, tr, beacon };
          anims.push(t => { if (!g.visible) return; rotor.rotation.y = t * 26; tr.rotation.x = t * 40; beacon.visible = Math.floor(t * 3) % 2 === 0; }); }
        // ---- big rooms and the roof ----
        { const beamM = M_(0x6a5a48), padM = M_(0x2f5f9a), matM = M_(0x3a8a6a);
          for (const z of [-54, -46, -38, -30, -22]) { deco(-101, F2 + 8.05, z, 50, .4, .35, beamM); for (const s of [-1, 1]) deco(-101 + s * 24.75, F2, z, .5, 8.1, .6, creamM); }
          for (const s of [-1, 1]) for (const z of [-50, -42, -34, -26]) { const g = grp(-101 + s * 25, F2 + 2.4, z, -s * Math.PI / 2); part(g, 0, 2, .02, 2.6, 3, .02, paneM); for (const a of [-1.3, 0, 1.3]) part(g, a, 2, .05, .1, 3.1, .08, frameM); for (const a of [.5, 2, 3.5]) part(g, 0, a, .05, 2.7, .1, .08, frameM); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) part(g, q * (1.5 - i * .1), 1.9, .13 + (i % 2) * .05, .12, 3.7, .06, M_C); drop(g); }
          for (const x of [-121, -112.5, -104, -95.5, -87]) { deco(x, F2 + 7.4, -20.5, .5, .4, .4, MS.black); deco(x, F2 + 7.3, -20.5, .34, .1, .3, MS.lampOn); } deco(-104, F2 + 7.8, -20.5, 36, .08, .08, MS.steel);
          for (let x = -122.5; x < -85; x += .7) deco(x, F2 + 1.2, -14.5, .4, 6.4, .16, M_C); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) deco(-104 + s * (18.6 - i * .45), F2 + 1.2, -21 + (i % 2) * .18, .42, 6.4, .2, M_C); deco(-104, F2 + 6.6, -21.2, 38, 1, .25, M_C); deco(-104, F2 + 6.5, -21.35, 38, .1, .05, MS.gold);
          collide(-116, F2 + 1.2, -19.5, 1, 1.2, .6); deco(-116, F2 + 1.2, -19.5, .9, 1.1, .5, birchD); deco(-116, F2 + 2.3, -19.5, 1.05, .06, .65, birch); for (const s of [-1, 1]) deco(-104 + s * 20.4, F2 + .1, -21, 1, 2.2, .9, MS.black);
          for (const z of [16, 22, 28, 34, 39]) deco(-68, F3 + 6.1, z, 24, .35, .3, beamM);
          for (const s of [-1, 1]) { for (let z = 15.5; z < 39.5; z += 1.5) deco(-68 + s * 11.94, F3 + .3, z, .1, 1.6, 1.44, padM); const X = -68 + s * 11.2; deco(X, F3 + 2.9, 27, .06, 1.1, 1.8, frameM); deco(X - s * .04, F3 + 3.05, 27, .04, .4, .55, redM_); deco(X + s * .4, F3 + 3.3, 27, .8, .1, .1, legM); const rg = mesh(new THREE.TorusGeometry(.24, .02, 6, 20), redM_, X - s * .3, F3 + 3.05, 27, false); rg.rotation.x = Math.PI / 2; for (const z of [18, 36]) { const g = grp(-68 + s * 12, F3 + 2.2, z, -s * Math.PI / 2); part(g, 0, 1.6, .03, 3, 1.4, .02, paneM); for (const a of [-1.5, 0, 1.5]) part(g, a, 1.6, .05, .08, 1.5, .06, legM); drop(g); } }
          for (let i = 0; i < 6; i++) { const b = mesh(new THREE.SphereGeometry(.13, 12, 8), i % 2 ? M_B : M_L, -75 + rand(-.6, .6), F3 + 1.12, 30 + rand(-.6, .6), false); b.position.y += (i > 3 ? .15 : 0); }
          paint(-68, 15.4, 22, .08, MS.paintW); paint(-68, 38.6, 22, .08, MS.paintW); { const c = new THREE.Mesh(new THREE.RingGeometry(1.75, 1.83, 40), MS.paintW); c.rotation.x = -Math.PI / 2; c.position.set(-68, F3 + .012, 27); group.add(c); }
          along('z', -128, 17, 37, F3, Math.PI / 2, 5, [win_]); deco(-101.6, F3 + 2.6, 26, .9, .12, 18, MS.steel); for (let z = 18; z < 35; z += 2.4) { deco(-101.6, F3 + 1.16, z, .7, .18, 1.6, MS.steel); deco(-101.6, F3 + 2.5, z, .4, .06, 1, MS.lampOn); } notice_(-98, F3, 20, -Math.PI / 2); clock_(-113, F3, 40, Math.PI);
          // roof: hut door frame, ducts, pipes, antenna, puddles, low rail along the sides the boss does not use
          deco(-63, RF + 3.2, 86.1, 6.6, .5, .3, MS.trim); for (const s of [-1, 1]) deco(-63 + s * 3.15, RF, 86.1, .3, 3.3, .3, MS.trim);
          for (const [x0, z0, x1, z1] of [[-99.8, 86.4, -99.8, 129.6], [-99.6, 129.8, -40.4, 129.8]]) { const L = Math.hypot(x1 - x0, z1 - z0), ax = x1 !== x0; for (const y of [1.95, 2.3]) deco((x0 + x1) / 2, RF + y, (z0 + z1) / 2, ax ? L : .05, .05, ax ? .05 : L, MS.steel); for (let a = 0; a <= L; a += 2.4) deco(ax ? x0 + a : x0, RF + 1.5, ax ? z0 : z0 + a, .05, .85, .05, MS.steel); }
          for (const [x, z, w, d] of [[-92, 101, .5, 7], [-48, 93, .5, 7], [-88, 118, 6, .5]]) { deco(x, RF + .25, z, w, .45, d, MS.steel); for (let k = -1; k < 2; k++) deco(x + (w > d ? k * 2.4 : 0), RF, z + (w > d ? 0 : k * 2.8), w > d ? .12 : w + .1, .75, w > d ? d + .1 : .12, MS.trim); }
          for (const [x, z] of [[-52, 120], [-84, 110], [-56, 104], [-78, 92]]) { const f = mesh(new THREE.CylinderGeometry(.55, .55, .08, 20), MS.black, x, RF + 1.44, z, false); deco(x, RF + 1.46, z, 1.1, .03, .06, MS.steel); deco(x, RF + 1.46, z, .06, .03, 1.1, MS.steel); for (let k = 0; k < 7; k++) deco(x, RF + .2 + k * .16, z - .81, 1.9, .05, .04, MS.trim); f.castShadow = false; }
          for (const [x, z] of [[-96, 90], [-44, 126]]) { deco(x, RF, z, .12, 7, .12, MS.steel); for (const y of [4, 5, 6]) deco(x, RF + y, z, 1.8 - (y - 4) * .5, .05, .05, MS.steel); }
          const wet = new THREE.MeshStandardMaterial({ color: 0x2a2226, roughness: .05, metalness: .5, transparent: true, opacity: .55, depthWrite: false }); for (const [x, z, r] of [[-80, 100, 2.2], [-60, 122, 2.8], [-94, 113, 1.6], [-50, 110, 1.8]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(r, 28), wet); p.rotation.x = -Math.PI / 2; p.scale.y = .6; p.position.set(x, RF + .012, z); group.add(p); }
        }
        // ---- aftermath details: blood, paper, glass, flicker ----
        {
          const bloodTex = canvasTex((g, s) => { g.clearRect(0, 0, s, s); const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(70,6,4,${a})`); gr.addColorStop(.7, `rgba(90,10,6,${a * .8})`); gr.addColorStop(1, 'rgba(60,4,2,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
            blob(s / 2, s / 2, s * .3, .95); for (let i = 0; i < 26; i++) { const a = Math.random() * 7, d = s * (.15 + Math.random() * .3); blob(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (.02 + Math.random() * .07), .9); }
            g.strokeStyle = 'rgba(80,8,4,.85)'; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.lineWidth = s * .03; g.beginPath(); g.moveTo(s / 2, s / 2); const a = Math.random() * 7; g.lineTo(s / 2 + Math.cos(a) * s * .45, s / 2 + Math.sin(a) * s * .45); g.stroke(); } });
          bloodTex.wrapS = bloodTex.wrapT = THREE.ClampToEdgeWrapping; bloodTex.repeat.set(1, 1);
          const bm = new THREE.MeshStandardMaterial({ map: bloodTex, transparent: true, depthWrite: false, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2 });
          const decal = (x, z, sc, y = .015, wall) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc), bm); if (wall === undefined) { m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 7; } else m.rotation.y = wall; m.position.set(x, y, z); group.add(m); };
          const spots = [[-3, 7.5, 0], [5, 13, 0], [0, 5, 0], [-18, 1.2, 0], [9, .8, 0], [24, 2.4, 0], [25, 12, 0], [20, 16, 0], [30, 9, 0], [41, -14, 0], [40, -40, 0], [42, -62, 0], [30, -73, 0], [6, -72, 0], [-18, -74, 0], [26, -14, 0], [4, -16, 0], [-13, -14, 0], [-33, -26, 0], [-24, -43, 0], [0, -42, 0], [20, -44, 0], [-46, -73, 0],
            [-70, -72, F2], [-92, -70, F2], [-120, -73, F2], [-101, -64, F2], [-110, -40, F2], [-96, -30, F2], [-88, -50, F2], [-81, -10, F2 + 2.3], [-100, 9, F3], [-70, 25, F3], [-120, 28, F3], [-134, 30, F4], [-110, 58, F4], [-84, 54, F4], [-63, 72, F4 + 2.6], [-70, 96, RF], [-56, 116, RF]];
          for (const [x, z, y] of spots) decal(x, z, rand(1.1, 2.3), y + .015);
          for (const [x, y, z, ry] of [[-10, 1.4, -1.94, 0], [17, 1.2, -1.94, 0], [-30, 1.6, 3.9, Math.PI], [43.9, 2, -12, -Math.PI / 2], [-110, F2 + 2, -75.9, 0], [-79.9, F3 + 2, 25, -Math.PI / 2]]) decal(x, z, 1.1, y, ry);
          const paperM = new THREE.MeshStandardMaterial({ color: 0xeeeae0, roughness: 1, side: THREE.DoubleSide });
          const papers = (x0, x1, z0, z1, y, n) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.21, .3), paperM); m.rotation.set(-Math.PI / 2, 0, Math.random() * 7); m.position.set(rand(x0, x1), y + .012 + Math.random() * .004, rand(z0, z1)); group.add(m); } };
          papers(-8, 8, 5, 19, 0, 20); papers(-38, 42, -1.5, 3.4, 0, 30); papers(17, 33, 7, 19, 0, 16); papers(-35, 37, -17.6, -12.4, 0, 46); papers(-35, 37, -45.6, -40.4, 0, 46); papers(-35.6, -30.4, -40, -18, 0, 16); papers(38.5, 43.5, -68, -4, 0, 20); papers(-128, -60, -75, -69, F2, 24); papers(-136, -58, 7, 11, F3, 18); papers(-136, -62, 49, 65, F4, 24);
          const glassM = new THREE.MeshStandardMaterial({ color: 0x9ab8c8, roughness: .1, metalness: .2, transparent: true, opacity: .5 });
          for (const [x, z, y] of [[-27, 1, 0], [3, 1, 0], [27, 1, 0], [-124, -75, F2], [-90, -75, F2], [-66, -75, F2]]) for (let k = 0; k < 6; k++) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(rand(.08, .25), rand(.08, .3)), glassM); sh.rotation.set(-Math.PI / 2, 0, Math.random() * 6); sh.position.set(x + rand(-1, 1), y + .02, z + rand(-.6, .6)); group.add(sh); }
          const flick = new THREE.MeshBasicMaterial({ color: 0xf4f1e0 });
          for (const [x, y, z] of [[-18, 4.1, 1], [6, 4.1, 1], [0, 4.1, 12], [41, 4.1, -30], [10, 4.1, -73], [-100, F2 + 4.1, -72], [-104, F2 + 8.4, -36], [-90, F3 + 4.1, 9], [-100, F4 + 4.7, 57]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, .05, .5), flick); m.position.set(x, y, z); group.add(m); m.userData.dyn = true; }
          anims.push(t => { const on = Math.sin(t * 37) > -.2 && Math.sin(t * 5.3 + 1) > -.85 && !(Math.floor(t * 3) % 7 === 0 && Math.sin(t * 61) > 0); flick.color.setHex(on ? 0xf4f1e0 : 0x3a3830); });
          const tapeM = new THREE.MeshBasicMaterial({ color: 0xf2d02a, side: THREE.DoubleSide });
          for (const y of [1, 1.6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, .08), tapeM); m.position.set(-36.5, y, 1); m.rotation.y = Math.PI / 2; m.rotation.x = (y - 1.3) * .1; group.add(m); }
        }
        // ---- switch room ----
        { const Y = F2; doorway(-55, -69, 'z', 2, F2, 4.2); label3('전기실', '위험', '#ffd166', -55, Y + 3.5, -70.4, 1.3);
          for (const z of [-64, -59, -54]) { block(-43.6, z, 1, 3.4, 2.4, 'metal', Y); for (let k = 0; k < 4; k++) deco(-44.14, Y + .5 + k * .45, z + (k % 2 ? .6 : -.6), .03, .22, .9, k % 3 ? MS.black : greenGlow); deco(-44.15, Y + 2.1, z, .03, .18, 2.8, redM_); }
          for (const [x, z] of [[-53, -60], [-49, -55]]) block(x, z, 2.4, 1.2, 1.3, 'dark', Y); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 17.6, 6), i % 2 ? legM : redM_); c.rotation.x = Math.PI / 2; c.position.set(-56.6 + i * .2, Y + 3.8, -59); group.add(c); } extin(-50, Y, -50, Math.PI); }
        // ---- the annex ----
        { const Y = F3, tile = new THREE.MeshStandardMaterial({ color: 0x6fb4c4, roughness: .3 }), tileD = new THREE.MeshStandardMaterial({ color: 0x2f7f9a, roughness: .3 });
          doorway(-16, 43, 'z', 2, Y, 4.2); doorway(12, 43, 'z', 2, Y, 4.2); doorway(-20, 51, 'z', 2, Y, 4.2); doorway(-3, 68, 'x', 2, Y, 4.2);
          label3('별관 →', '구름다리', '#ffd166', -57.4, Y + 3.5, 9, 1.5); label3('별관', '1학년', '#f0e8d0', -41, Y + 3.7, 43.6, 1.8); label3('1-2', '', '#f0e8d0', -16, Y + 3.5, 44.4, 1.3); label3('음악실', '', '#f0e8d0', 12, Y + 3.5, 44.4, 1.3); label3('수영장', 'POOL', '#7ad8ff', -20, Y + 3.5, 49.6, 1.4); label3('보건실', '+', '#9af7c8', -4.4, Y + 3.6, 68, 1.3);
          lockerFall(-42.6, 21, 2.6, .9); lockerFall(-39.4, 31, 2.6, .9); deskPile(-41, 38);
          along('x', 50, -40, 28, Y, Math.PI, 4.4, [win_, notice_, win_, extin, win_, clock_], [[-21, -19]]); along('x', 44, -36, 26, Y, 0, 8.6, [notice_, win_], [[-17, -15], [11, 13]]); lockers(-28, Y, 44, 0, 14); lockers(-2, Y, 44, 0, 16); lockers(22, Y, 44, 0, 12); cable(-43.6, 29.6, Y + 3.95, 49.6);
          deskPile(-30, 48.4); lockerFall(-6, 45.4, 3.6, .9); lockerFall(8, 48.6, 3.6, .9); for (let i = 0; i < 9; i++) { const q = rand(.8, 1.7); addBox(28 + rand(-1, 1), Y, 47 + rand(-2.4, 2.4), q, q * .7, q, 'stone'); } grid.block(28, 47, 4, 6);
          for (const [cx, n] of [[-16, 0], [12, 1]]) { deco(cx, Y + 1.2, 26.1, 7, 1.7, .06, chalkM); clock_(cx + 5, Y, 26, 0); for (const z of [30, 34, 38]) for (const q of [-1, 1]) win_(cx + q * 8, Y, z, -q * Math.PI / 2, 2.6, 1.7);
            if (!n) { for (const dx of [-5, -1.7, 1.7, 5]) for (const z of [30.5, 33.5, 36.5]) { const x = cx + dx; if (Math.random() < .3) { desk(x, Y, z, rand(0, 3), 1.5); continue; } collide(x, Y, z, 1.15, .75, .58); desk(x, Y, z, Math.PI); chair(x, Y, z + .6, 0); grid.block(x, z + .2, 1.2, 1.2, .1); } }
            else { block(cx - 4, 30, 2.4, 1.7, 1.05, 'dark', Y); deco(cx - 4, Y + 1.05, 30, 2.5, .06, 1.8, MS.black); deco(cx - 4, Y + .78, 31, 2, .05, .3, frameM); for (let i = 0; i < 12; i++) chair(cx + rand(-1, 6), Y, 31 + rand(0, 8), rand(0, 6), Math.random() < .4 ? Math.PI / 2 : 0); } }
          // the pool: tiled basin with lanes, starting blocks, a drain valve on the west wall
          for (const [x, z, w, d] of [[-20, 58.04, 20, .08], [-20, 77.96, 20, .08], [-29.96, 68, .08, 20], [-10.04, 68, .08, 20]]) deco(x, Y - 1.1, z, w, 1.1, d, tile); for (const [x, z, w, d] of [[-20, 57.8, 20.8, .4], [-20, 78.2, 20.8, .4], [-30.2, 68, .4, 20], [-9.8, 68, .4, 20]]) deco(x, Y + .004, z, w, .035, d, tileD);
          for (const x of [-26, -22, -18, -14]) deco(x, Y - 1.1 + .006, 68, .28, .012, 19, tileD); for (const x of [-28, -24, -20, -16, -12]) { deco(x, Y, 57, .6, .5, .6, creamM); deco(x, Y + .5, 57, .7, .06, .7, plasticM); }
          for (const x of [-32, -24, -16, -8]) win_(x, Y + 1.6, 84, Math.PI, 3, 2.6); for (const z of [61, 75]) win_(-4, Y + 1.6, z, -Math.PI / 2, 3, 2.6);
          for (const [x, z] of [[-34, 55], [-7, 81]]) { block(x, z, 1, 1, 1.8, 'metal', Y); deco(x, Y + 1.8, z, 1.3, .1, 1.3, redM_); }
          deco(-35.8, Y + .3, 68, .3, 2.2, .3, legM); deco(-35.8, Y + .3, 70, .2, 4, .2, plasticM); const vl = new THREE.Mesh(new THREE.TorusGeometry(.34, .05, 8, 24), redM_); vl.rotation.y = Math.PI / 2; vl.position.set(-35.5, Y + 1.25, 68); vl.userData.dyn = 1; group.add(vl); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.04, .66, .04), redM_); b.rotation.z = i * Math.PI / 3; vl.add(b); }
          const wm = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x1f6f86, roughness: .06, metalness: .25, transparent: true, opacity: .74 })); wm.rotation.x = -Math.PI / 2; wm.position.set(-20, Y - .25, 68); wm.userData.dyn = 1; group.add(wm); info.water = { m: wm, valve: vl, y0: Y - .25, y1: Y - 1.07 };
          // the nurse's room
          for (const z of [63, 73]) for (const x of [2, 7, 12]) { block(x, z, 1.1, 2.1, .55, 'dark', Y); deco(x, Y + .55, z, 1, .14, 2, frameM); deco(x, Y + .69, z + (z < 68 ? -.7 : .7), .7, .1, .4, creamM); deco(x + .9, Y + 2.3, z, .04, .04, 2.6, legM); deco(x + .9, Y + .5, z + .7, .05, 1.8, 1, curtM); }
          block(13.4, 68, 1, 4, 2.1, 'metal', Y); for (let i = 0; i < 12; i++) deco(12.86, Y + .5 + (i % 3) * .55, 66.4 + (i / 3 | 0) * 1, .12, .22, .3, [redM_, frameM, greenGlow, plasticM][i % 4]); block(5, 68, 2, 1, .8, 'woodDark', Y); chair(6.6, Y, 68, -1.4); notice_(4, Y, 60, 0, 3); clock_(9, Y, 60, 0); }
        // gates: classroom doors, the stair shutters, auditorium doors, the roof door
        // the wall carries on over the wide doors and shutters, so nothing shows through round the edges
        for (const [x, y, z, w, d, h, top] of [[-101, F2, -64, 6, .6, 3.6, 4.2], [-81, F2, -13.6, 6, .6, 4.2, 8.7], [-135, F3, 12.4, 6, .6, 4.2, 8.7], [-63, RF, 85.6, 6, .6, 3.2, 3.4]]) {
          plain(addBox(x, y + h, z, w, top - h, d, 'schoolWall', 4.5));
          if (h < 4) { deco(x, y + h - .05, z, w, .1, d + .12, frameM); for (const s of [-1, 1]) deco(x + s * (w / 2 - .04), y, z, .08, h, d + .12, frameM); deco(x, y, z, w, .02, d, MS.steel); }
        }
        const G = {
          A: gate(info, 0, 5, 2.4, .25, 3.06, 'wood'), B: gate(info, 25, 5, 2.4, .25, 3.06, 'wood'),
          C: gate(info, -25, 5, 2.4, .25, 3.06, 'wood'), bc: gate(info, -66, -67, 2.4, .25, 3.06, 'wood', F2), lib: gate(info, -102, 5, 2.4, .25, 3.06, 'wood', F3), lab: gate(info, -89, 47, 2.4, .25, 3.06, 'wood', F4),
          stairA: gate(info, -53, -73, .3, 6, 4.2, 'shutter', F2),
          aud: gate(info, -101, -64, 6, .3, 3.6, 'wood', F2), back: gate(info, -81, -13.6, 6, .3, 4.2, 'shutter', F2),
          stairB: gate(info, -81, -1.5, 6, .3, 4.2, 'shutter', F3), stairC: gate(info, -135, 12.4, 6, .3, 4.2, 'shutter', F3), roof: gate(info, -63, 85.6, 6, .3, 3.2, 'shutter', RF),
          bridge: gate(info, -55.5, 9, .3, 6, 4.2, 'shutter', F3), annex: gate(info, -41, 44.2, 6, .3, 4.2, 'shutter', F3), pool: gate(info, -20, 51, 2.4, .25, 3.06, 'wood', F3), med: gate(info, -3, 68, .25, 2.4, 3.06, 'shutter', F3),
        };
        // ceilings that gave way: hanging panels, a dangling lamp, wires, plaster on the floor
        { const pl = new THREE.MeshStandardMaterial({ color: 0xa8a396, roughness: 1 }), gap = new THREE.MeshBasicMaterial({ color: 0x0c0a0b }); for (const [x, z, y, ch] of [[-14, 1, F1, 4.2], [14, .4, F1, 4.2], [31, 1.4, F1, 4.2], [10, -15, F1, 4.2], [-24, -15, F1, 4.2], [-33, -40, F1, 4.2], [2, -43, F1, 4.2], [26, -43, F1, 4.2], [-6, -73, F1, 4.2], [-72, -72, F2, 4.2], [-96, -72, F2, 4.2], [-114, -72, F2, 4.2], [-69, 9, F3, 4.2], [-95, 9, F3, 4.2], [-121, 9, F3, 4.2], [-47, 9, F3, 4.2], [-34, 47, F3, 4.2], [2, 47, F3, 4.2], [18, 47, F3, 4.2], [-124, 53, F4, 4.8], [-88, 60, F4, 4.8], [-76, 54, F4, 4.8]]) {
          const Y = y + ch; deco(x, Y - .012, z, 2.4, .02, 1.6, gap); for (let i = 0; i < 3; i++) { const o = deco(x + rand(-1.2, 1.2), Y - .5, z + rand(-.8, .8), 1.15, .04, .56, pl); o.rotation.set(rand(-.9, .9), rand(0, 1), rand(-.6, .6)); } { const o = deco(x + .5, Y - .85, z, 1.5, .06, .26, MS.steel); o.rotation.z = .5; } for (let i = 0; i < 4; i++) { const l = rand(.5, 1.4), o = deco(x + rand(-1, 1), Y - l, z + rand(-.7, .7), .025, l, .025, i % 2 ? MS.black : redM_); o.rotation.z = rand(-.12, .12); }
          for (let i = 0; i < 9; i++) { const q = rand(.08, .4), o = deco(x + rand(-1.5, 1.5), y, z + rand(-1.2, 1.2), q, q * .25, q * .8, pl); o.rotation.y = rand(0, 3); } } }
        buildOutside(info, { mat, group, X0, Z0, NX, NZ, cell: info.cells.cell, top, fy, code, ROOMS, walls, F3, RF, cloudTex, anims, collide });
        info.spawn = { p: new V3(0, 0, 12.5), yaw: 0 };
        info.story = { G, water: info.water, lamps: [[lampM, 'color'], [ceil, 'emissive'], [paneM, 'color']], F: [F1, F2, F3, F4, RF], heli: info.heli, heliPad: info.heliPad,
          students: [new V3(-4, 0, 11), new V3(4, 0, 11), new V3(-4, 0, 15.5), new V3(4, 0, 15.5)],
          // the coach's ambush doors along the chase: [trigger point the player passes, where he bursts out]
          topples: info.topples, wrecks: info.wrecks, fires: info.fires, out: info.out,
          ambush: [[new V3(16, 0, -15), new V3(9, 0, -11)], [new V3(-16, 0, -43), new V3(-9, 0, -47)], [new V3(41, 0, -49), new V3(37, 0, -57)], [new V3(8, 0, -73), new V3(0, 0, -69.2)], [new V3(-20, 0, -73), new V3(-28, 0, -69.2)]],
        };
      } },
  ];
  // two boxes whose faces lie in one plane fight over every pixel: push the smaller one a few millimetres proud
  function decon(root) {
    const B = [], F = new Map(), a3 = ['x', 'y', 'z'];
    for (const o of root.children) { if (!o.isMesh || o.geometry.type !== 'BoxGeometry' || o.rotation.x || o.rotation.y || o.rotation.z || o.material.transparent || !o.visible || o.userData.dyn) continue; const g = o.geometry.parameters, s = o.scale, h = [g.width * s.x / 2, g.height * s.y / 2, g.depth * s.z / 2], p = o.position, c = [p.x, p.y, p.z]; const b = { o, h, lo: [0, 1, 2].map(i => c[i] - h[i]), hi: [0, 1, 2].map(i => c[i] + h[i]), out: [0, 0, 0, 0, 0, 0] }; B.push(b);
      for (let f = 0; f < 6; f++) { const ax = f >> 1, v = f & 1 ? b.hi[ax] : b.lo[ax]; if (f === 2 && v < .002 && v > -.01) continue; const k = f + ':' + Math.round(v * 125 + .1); (F.get(k) || F.set(k, []).get(k)).push(b); } }
    let n = 0;
    for (const [k, L] of F) { if (L.length < 2) continue; const f = +k[0], ax = f >> 1, u = (ax + 1) % 3, v = (ax + 2) % 3, A = b => b.h[u] * b.h[v]; L.sort((a, b) => a.lo[u] - b.lo[u]); const pairs = [];
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j].lo[u] < L[i].hi[u] - .012; j++) { const a = L[i], b = L[j], ov = Math.min(a.hi[v], b.hi[v]) - Math.max(a.lo[v], b.lo[v]); if (ov < .012 || (a.o.material === b.o.material && !a.o.material.map)) continue; pairs.push(A(a) >= A(b) ? [a, b] : [b, a]); }
      pairs.sort((p, q) => A(q[0]) - A(p[0])); for (const [a, b] of pairs) { if (b.out[f] <= a.out[f]) { b.out[f] = Math.min(4, a.out[f] + 1); n++; } } }
    for (const b of B) { let any = 0; for (let ax = 0; ax < 3; ax++) { const l = b.out[ax * 2] * .006, r = b.out[ax * 2 + 1] * .006; if (!l && !r) continue; any = 1; const w = b.h[ax] * 2, k = a3[ax]; b.o.scale[k] *= (w + l + r) / w; b.o.position[k] += (r - l) / 2; } if (any) b.o.updateMatrix(); }
    decon.n = (decon.n || 0) + n; return n;
  }
  function theme(t, info) {
    sky.material.uniforms.top.value.set(t.sky[0]); sky.material.uniforms.mid.value.set(t.sky[1]); sky.material.uniforms.bot.value.set(t.sky[2]);
    scene.fog.color.set(t.fog[0]); scene.fog.near = t.fog[1] * info.scale; scene.fog.far = t.fog[2] * Math.max(1, info.scale * .9);
    sun.color.set(t.sun[0]); sun.intensity = t.sun[1]; const FS = info.huge ? 3 : Math.max(1, info.scale); sun.position.set(t.sun[2], t.sun[3], t.sun[4]).multiplyScalar(FS);
    const S = info.shadow; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, far: 200 * FS }); sun.shadow.camera.updateProjectionMatrix();
    const ms = S > 50 ? 2048 : 1024; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
    hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2];
  }
  function build(i, scale = 1) {
    i = Math.max(0, Math.min(MAPS.length - 1, i | 0));
    for (const c of [...group.children]) { group.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !Object.values(matCache).includes(o.material) && !Object.values(MS).includes(o.material)) { if (o.material.map && !Object.values(matCache).some(m => m.map === o.material.map)) o.material.map.dispose(); o.material.dispose(); } }); }
    solids.length = 0; anims.length = 0;
    const M = MAPS[i], arena = !M.kind;
    SX = arena && !M.huge ? (M.small || Math.max(1, scale)) : 1; TV = Math.sqrt(SX);
    const info = { kind: M.kind || 'arena', zones: [], dummies: [], pads: [], spawn: null, half: 31 * SX, scale: SX, bounds: [-31 * SX, 31 * SX, -31 * SX, 31 * SX], shadow: (M.shadow || 40) * SX }; if (M.huge) { info.half = MEGA.S; info.huge = true; info.bounds = [-MEGA.S, MEGA.S, -MEGA.S, MEGA.S]; }
    info.surface = i === 5 ? 'snow' : i === 2 || i === 4 ? 'grass' : 'concrete';
    try { M.build(info, seeded(1000 + i * 97 + Math.round(SX * 100))); } finally { if (arena) for (const p of info.pads) { p.x *= SX; p.z *= SX; } SX = TV = 1; }
    theme(M.theme, info);
    group.traverse(o => { if (o.isMesh) o.matrixAutoUpdate = true; });
    group.traverse(o => { if (o.isMesh && o.material.vertexColors && !o.geometry.attributes.color) o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 3).fill(1), 3)); });
    decon(group);
    // lag: static map pieces sharing a material become one draw call
    info.merged = mergeStatic(group, o => o.material.transparent);
    return info;
  }
  const tick = t => { for (const f of anims) f(t); };
  return { group, solids, build, tick, theme, decon, count: MAP_INFO.length };
}
