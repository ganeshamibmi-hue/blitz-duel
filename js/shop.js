// Coins, shop, inventory and cosmetics: weapon skins (random cases), wraps (solid colours),
// characters with small buffs, and kill finishers (random weapon + random effect).
import * as THREE from '../three.module.js';
import { growRot, shedRot, stockCopy, baseMat } from './rot.js';
import { FINS, finById, finTex } from './finishes.js';
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------- catalogue ----------------
export const RARITY = {
  common: { name: '일반', col: '#a9b4c2', w: 60 }, rare: { name: '희귀', col: '#3a9bff', w: 27 },
  epic: { name: '영웅', col: '#b46bff', w: 10 }, legend: { name: '전설', col: '#ffb020', w: 3 },
};
// two kinds of skin: another gun of the same class (guns.js VARIANTS, same handling), and a finish painted over a gun
export const SKINS = [
  { id: 'ak47', w: 'ar', name: 'AK-47', r: 'common' }, { id: 'scarh', w: 'ar', name: 'SCAR-H', r: 'rare' }, { id: 'aug', w: 'ar', name: 'AUG A3', r: 'epic' },
  { id: 'm16a4', w: 'br', name: 'M16A4', r: 'common' }, { id: 'famas', w: 'br', name: 'FAMAS', r: 'rare' }, { id: 'm14', w: 'br', name: 'M14', r: 'epic' },
  { id: 'mosin', w: 'sn', name: '모신 나강', r: 'rare' }, { id: 'svd', w: 'sn', name: '드라구노프', r: 'rare' }, { id: 'awm', w: 'sn', name: 'AWM', r: 'epic' }, { id: 'barrett', w: 'sn', name: '바렛 M82', r: 'legend' }, { id: 'lightpitty', w: 'sn', name: '라이트 피티', r: 'legend' },
  { id: 'spas12', w: 'sg', name: 'SPAS-12', r: 'common' }, { id: 'trench', w: 'sg', name: '트렌치 건', r: 'rare' }, { id: 'ksg', w: 'sg', name: 'KSG', r: 'epic' },
  { id: 'm1911', w: 'pistol', name: 'M1911', r: 'common' }, { id: 'g18', w: 'pistol', name: '글록 18', r: 'rare' }, { id: 'luger', w: 'pistol', name: '루거 P08', r: 'epic' }, { id: 'deagle', w: 'pistol', name: '데저트 이글', r: 'epic' },
  { id: 'mp5', w: 'uzi', name: 'MP5K', r: 'common' }, { id: 'mac10', w: 'uzi', name: 'MAC-10 (소음기)', r: 'rare' }, { id: 'scorpion', w: 'uzi', name: '스콜피온', r: 'epic' }, { id: 'tec9', w: 'uzi', name: 'TEC-9', r: 'epic' },
  { id: 'saa', w: 'revolver', name: '피스메이커', r: 'rare' }, { id: 'snub', w: 'revolver', name: '포켓 스너브', r: 'epic' }, { id: 'anaconda', w: 'revolver', name: '크롬 아나콘다', r: 'legend' },
  { id: 'overunder', w: 'shorty', name: '골드 오버언더', r: 'epic' },
  { id: 'bayonet', w: 'knife', name: '바요넷', r: 'rare' }, { id: 'butterfly', w: 'knife', name: '버터플라이', r: 'epic' }, { id: 'karambit', w: 'knife', name: '카람빗', r: 'legend' },
  { id: 'alubat', w: 'bat', name: '알루미늄 배트', r: 'common' }, { id: 'nailbat', w: 'bat', name: '못 박은 방망이', r: 'rare' }, { id: 'crowbar', w: 'bat', name: '빠루', r: 'rare' },
  { id: 'axe', w: 'hammer', name: '소방 도끼', r: 'rare' }, { id: 'warhammer', w: 'hammer', name: '전쟁 망치', r: 'epic' }, { id: 'sabre', w: 'katana', name: '기병도', r: 'epic' }, { id: 'rapier', w: 'katana', name: '레이피어', r: 'legend' },
].map(d => ({ ...d, vid: d.id }));
{ // every weapon gets ten finishes on its stock model and three on each alternate one, spread over all rarities
  const by = r => FINS.filter(f => f.r === r), P = { common: by('common'), rare: by('rare'), epic: by('epic'), legend: by('legend') }, used = { common: 0, rare: 0, epic: 0, legend: 0 };
  const take = (r, n) => Array.from({ length: n }, () => P[r][used[r]++ % P[r].length]);
  const add = (w, f, m) => SKINS.push({ id: (m ? m.id : w) + '~' + f.id, w, vid: m ? m.id : null, fin: f.id, name: (m ? m.name + ' | ' : '') + f.name, r: f.r });
  const models = SKINS.slice();
  for (const w of ['ar', 'sg', 'br', 'sn', 'bw', 'rp', 'gb', 'mg', 'ft', 'xb', 'pistol', 'uzi', 'revolver', 'shorty', 'flare', 'daggers', 'sling', 'knife', 'hammer', 'saw', 'scythe', 'katana', 'bat', 'fists']) for (const [r, n] of [['common', 3], ['rare', 3], ['epic', 2], ['legend', 2]]) for (const f of take(r, n)) add(w, f);
  for (const w of ['medkit', 'pad', 'c4', 'grenade', 'flash', 'smoke', 'horn', 'molotov', 'mine']) for (const [r, n] of [['common', 2], ['rare', 2], ['epic', 2], ['legend', 1]]) for (const f of take(r, n)) add(w, f);
  for (const m of models) if (m.id !== 'lightpitty') for (const r of ['rare', 'epic', 'legend']) add(m.w, take(r, 1)[0], m);
}
export const WRAPS = [
  { id: 'black', name: '매트 블랙', col: 0x151618, price: 60 }, { id: 'white', name: '세라믹 화이트', col: 0xe8e6e1, price: 60 },
  { id: 'red', name: '레이싱 레드', col: 0xb0262a, price: 80 }, { id: 'blue', name: '코발트 블루', col: 0x2257b8, price: 80 },
  { id: 'green', name: '포레스트 그린', col: 0x2f5a35, price: 80 }, { id: 'purple', name: '로얄 퍼플', col: 0x5b2a8f, price: 100 },
  { id: 'pink', name: '핫 핑크', col: 0xe0508f, price: 100 }, { id: 'orange', name: '세이프티 오렌지', col: 0xff7a1a, price: 100 },
  { id: 'chrome', name: '크롬', col: 0xd8dce2, price: 180, metal: 1, rough: .08 }, { id: 'gold', name: '골드', col: 0xd8a84a, price: 220, metal: 1, rough: .2 },
  // 부패 (rot) theme: only from clearing the hidden story
  { id: 'rot_moss', name: '부패 · 이끼', col: 0x5a6a3a, hidden: true, rot: ['#3a4a22', '#6f8a3a', '#2a2a18', '#9aa860'], rough: .95, metal: 0 },
  { id: 'rot_rust', name: '부패 · 녹', col: 0x8a4a2a, hidden: true, rot: ['#5a2a14', '#a8582a', '#3a1a0c', '#c88a4a'], rough: .9, metal: .5 },
  { id: 'rot_plague', name: '부패 · 역병', col: 0x5a3a6a, hidden: true, rot: ['#2a1a34', '#5a3a6a', '#1a1220', '#8adf5a'], rough: .8, metal: .1, glow: 0x6aff3a },
  { id: 'rot_bone', name: '부패 · 뼈', col: 0xd8cdb0, hidden: true, rot: ['#d8cdb0', '#b8a888', '#5a4a3a', '#efe6d0'], rough: .75, metal: 0 },
  { id: 'rot_seed', name: '부패의 씨앗', col: 0x1a2a10, hidden: true, seed: true, rot: ['#1a2410', '#3f5a1c', '#0c1008', '#b6ff3a'], rough: .55, metal: .15, glow: 0x9aff2a },
  { id: 'rot_ooze', name: '부패 · 진액', col: 0x1a2a1a, hidden: true, rot: ['#101810', '#1f3320', '#0a0c0a', '#4aff6a'], rough: .4, metal: .2, glow: 0x3aff5a },
];
// mottled decay texture for the rot wraps
const rotTex = {};
function rotMap(wr) {
  if (rotTex[wr.id]) return rotTex[wr.id];
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), [a, b, d, e] = wr.rot, R = (x, y) => x + Math.random() * (y - x);
  g.fillStyle = a; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { const x = R(0, 256), y = R(0, 256), r = R(6, 34), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, i % 3 ? b : d); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.globalAlpha = R(.3, .8); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.strokeStyle = d; g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) { g.beginPath(); let x = R(0, 256), y = R(0, 256); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += R(-22, 22); y += R(-22, 22); g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = e; g.globalAlpha = R(.4, .9); g.beginPath(); g.arc(R(0, 256), R(0, 256), R(1, 4), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
  let em = null;
  if (wr.glow) { const c2 = document.createElement('canvas'); c2.width = c2.height = 256; const h = c2.getContext('2d'); h.fillStyle = '#000'; h.fillRect(0, 0, 256, 256); h.drawImage(c, 0, 0); const id = h.getImageData(0, 0, 256, 256), px = id.data; for (let i = 0; i < px.length; i += 4) { const gl = px[i + 1] > 150 && px[i] < 160 ? 255 : 0; px[i] = px[i + 2] = 0; px[i + 1] = gl; } h.putImageData(id, 0, 0); em = new THREE.CanvasTexture(c2); em.colorSpace = THREE.SRGBColorSpace; }
  return (rotTex[wr.id] = { map: t, em });
}
const wrapCss = w => w.rot ? `radial-gradient(circle at 30% 30%,${w.rot[1]},transparent 45%),radial-gradient(circle at 70% 65%,${w.rot[3]}66,transparent 40%),${w.rot[0]}` : '#' + w.col.toString(16).padStart(6, '0');
export const CHARS = [
  { id: 'base', name: '기본 요원', price: 0, buff: {}, desc: '버프 없음', col: 0x2de2c9, acc: 0xffffff },
  { id: 'scout', name: '스카우트', price: 600, buff: { speed: 1.06 }, desc: '이동 속도 +6%', col: 0x7af7a8, acc: 0x1d2b3a },
  { id: 'tank', name: '저거넛', price: 800, buff: { def: .9 }, desc: '받는 피해 -10%', col: 0x6b6f7a, acc: 0xff5a1f },
  { id: 'engineer', name: '엔지니어', price: 700, buff: { reload: 1.15 }, desc: '재장전 속도 +15%', col: 0xf2a531, acc: 0x2a2e36 },
  { id: 'ninja', name: '닌자', price: 900, buff: { melee: 1.2, speed: 1.03 }, desc: '근접 피해 +20% · 이속 +3%', col: 0x1d1f26, acc: 0xe0386a },
  { id: 'medic', name: '메딕', price: 750, buff: { heal: 1.5 }, desc: '회복 아이템 효과 +50%', col: 0xf5f5f5, acc: 0xd94040 },
];
export const FINISHERS = [
  { id: 'firework', name: '불꽃놀이', r: 'common' }, { id: 'confetti', name: '컨페티', r: 'common' },
  { id: 'ice', name: '얼음 파편', r: 'rare' }, { id: 'ghost', name: '유령 승천', r: 'rare' },
  { id: 'lightning', name: '천둥 번개', r: 'epic' }, { id: 'blackhole', name: '블랙홀', r: 'epic' },
  { id: 'coinburst', name: '코인 폭포', r: 'legend' },
];
export const PRICES = { skinCase: 250, finCase: 300 };
export const COIN = { kill: 20, head: 8, win: 80, play: 25 };

function rollRarity(have) { const e = Object.entries(RARITY).filter(([k]) => !have || have.has(k)); let r = Math.random() * e.reduce((s, [, v]) => s + v.w, 0); for (const [k, v] of e) if ((r -= v.w) < 0) return k; return e[0][0]; }

// ---------------- shop ----------------
export function createShop(ctx) {
  const { WD, byId, M, scene, burst, puff, worldFlash, S, addFeed, hint, $, setModel, thumb } = ctx;
  const KEY = ctx.key || 'blitzduel_shop1';
  let st = { coins: 300, skins: [], wraps: [], chars: ['base'], fins: [], eq: { skin: {}, wrap: {}, char: 'base', fin: {} }, uid: 1, cases: { skin: 0, fin: 0 }, unlock: {}, seeds: 0, rotW: [] };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s.coins === 'number') st = Object.assign(st, s, { eq: Object.assign(st.eq, s.eq || {}), cases: Object.assign({ skin: 0, fin: 0 }, s.cases || {}) }); } catch (e) { }
  // old pattern skins (before skins became real guns): refund them
  let refundN = 0;
  { const old = st.skins.filter(s => !SKINS.some(d => d.id === s.skin && d.w === s.w)); if (old.length) { st.coins += old.length * 150; st.skins = st.skins.filter(s => !old.includes(s)); for (const k in st.eq.skin) if (!st.skins.some(s => s.uid === st.eq.skin[k])) delete st.eq.skin[k]; refundN = old.length; } }
  if (!Array.isArray(st.rotW)) st.rotW = []; st.seeds = st.seeds | 0;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
  const skinDef = id => SKINS.find(s => s.id === id), wrapDef = id => WRAPS.find(w => w.id === id), finDef = id => FINISHERS.find(f => f.id === id);
  const gunWeapons = () => WD.filter(w => w.slot !== 'u');

  // ---- cosmetics on the first-person models ----
  const BODY = new Set([M.gun, M.poly, M.olive, M.tan, M.white, M.teal, M.orange, M.wood, M.yellow, M.red, M.leather, M.steel, M.pearl, M.ivory, M.blade, M.gunE, M.tape]), UBODY = new Set([...BODY, M.brass, M.bottle, M.gunL]);
  const GRAIN = { p: 1, s: 1.5, m: 1.4, u: 1.9 }; // small things get a finer pattern
  const matCache = {};
  const baseOf = baseMat;
  function coat(b, f, wr, k = 1) {
    const key = b.uuid + '|' + (wr ? wr.id : f.id) + '|' + k; if (matCache[key]) return matCache[key];
    const m = b.clone(), edge = b === M.gunE; m.userData = {};
    if (wr) {
      m.map = null; m.color.set(wr.col); if (edge && !wr.rot) m.color.lerp(new THREE.Color(0xffffff), .18); if (wr.metal != null) m.metalness = wr.metal; if (wr.rough != null) m.roughness = wr.rough;
      if (wr.rot) { const r = rotMap(wr); m.map = r.map; m.color.set(0xffffff); if (r.em) { m.emissiveMap = r.em; m.emissive = new THREE.Color(wr.glow); m.emissiveIntensity = .9; } }
    } else {
      const t = finTex(f, k); if (b === M.bottle) { m.transparent = false; m.opacity = 1; } const poly = b === M.poly || b === M.leather, dark = poly ? .42 : edge ? 1 : .92; m.map = t.map; m.color.setScalar(dark);
      m.metalness = f.metal ?? Math.min(b.metalness, .15); m.roughness = f.rough ?? .55; m.clearcoat = f.coat ?? .25; m.clearcoatRoughness = .12; m.envMapIntensity = 1;
      if (f.metal > .9) m.roughnessMap = null; if (t.em) { m.emissiveMap = t.em; m.emissive = new THREE.Color(f.glow); m.emissiveIntensity = (f.glowK || 1) * (poly ? .5 : 1); }
    }
    m.needsUpdate = true; return (matCache[key] = m);
  }
  function dress(root, f, wr, slot) {
    const set = slot === 'u' ? UBODY : BODY;
    root.traverse(o => {
      if (!o.isMesh) return; const b = baseOf(o);
      o.material = !set.has(b) || (!wr && !f) || (!wr && f.keepWood && (b === M.wood || b === M.poly || b === M.ivory || b === M.leather)) ? b : coat(b, f, wr, GRAIN[slot]);
    });
  }
  const modelOf = (w, sd) => (sd && sd.vid && w.vars[sd.vid]) || w.mBase;
  function applyCosmetics(w) {
    for (const m of [w.mBase, ...Object.values(w.vars || {})]) shedRot(m.root);
    const sk = st.eq.skin[w.id] && st.skins.find(s => s.uid === st.eq.skin[w.id]);
    const sd = sk && skinDef(sk.skin);
    setModel(w, sd ? sd.vid : null);
    const rotted = st.rotW.includes(w.id), wr = rotted ? null : st.eq.wrap[w.id] && wrapDef(st.eq.wrap[w.id]);
    dress(w.m.root, rotted ? null : sd && finById[sd.fin], wr, w.slot);
    if (rotted) growRot(w.m, { melee: w.type === 'melee' });
  }
  // a free-standing copy of a weapon wearing a skin (case prize, thumbnails). key: 'weapon' or 'weapon:skin'
  function dressed(key) {
    const [wid, sid] = key.split(':'), w = byId[wid], sd = sid && skinDef(sid); if (!w) return null; const c = stockCopy(modelOf(w, sd).root); dress(c, sd && finById[sd.fin], null, w.slot); return { root: c, w, m: modelOf(w, sd) };
  }
  // what leaves the hand wears the same skin
  function dressThrown(wid, root) {
    const w = byId[wid]; if (!w) return; const sk = st.eq.skin[wid] && st.skins.find(s => s.uid === st.eq.skin[wid]), sd = sk && skinDef(sk.skin), wr = st.eq.wrap[wid] && wrapDef(st.eq.wrap[wid]);
    if (!(sd && sd.fin) && !wr) return; ctx.metreUV(root); dress(root, sd && finById[sd.fin], wr, 'u');
  }
  const keyOf = w => { const sk = st.eq.skin[w.id] && st.skins.find(s => s.uid === st.eq.skin[w.id]); return sk ? w.id + ':' + sk.skin : w.id; };
  function applyAll() { for (const w of WD) applyCosmetics(w); }
  // bots carry the stock look
  function stockClone(root) { return stockCopy(root); }

  // a painted skin and a wrap cannot both show: putting the skin on takes the wrap off
  function wearSkin(wid, uid) { st.eq.skin[wid] = uid; const s = st.skins.find(x => x.uid === uid), d = s && skinDef(s.skin); if (d && d.fin) delete st.eq.wrap[wid]; }

  // ---- buffs ----
  const ch = () => CHARS.find(c => c.id === st.eq.char) || CHARS[0];
  const buff = k => (ch().buff[k] ?? 1);

  // ---- coins ----
  function addCoins(n, why) { st.coins += n; save(); updateCoinUI(); if (why) addFeed(`<span style="color:#ffd166">+${n} 코인</span><em>${esc(why)}</em>`); }
  function updateCoinUI() { document.querySelectorAll('.coinN').forEach(e => e.textContent = st.coins.toLocaleString()); }

  // ---- finishers ----
  const fx = [];
  const finFor = w => { const u = w && st.eq.fin[w.id]; const f = u && st.fins.find(x => x.uid === u); return f ? f.fx : null; };
  // finishers: big, layered, colourful set pieces (solid meshes with simple physics + particles + light)
  const bits = [];
  const coinM = new THREE.MeshStandardMaterial({ color: 0xffcc33, metalness: 1, roughness: .25, emissive: 0x553300 });
  const iceM = new THREE.MeshPhysicalMaterial({ color: 0xbfefff, roughness: .05, metalness: 0, transparent: true, opacity: .85, clearcoat: 1, emissive: 0x1a4a66 });
  const glowM = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  function bit(geo, mat, p, v, life, o = {}) { const m = new THREE.Mesh(geo, mat); m.position.copy(p); if (o.rot) m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6)); scene.add(m); bits.push(Object.assign({ m, v: v.clone(), life, max: life, g: o.g ?? 9, spin: o.spin ?? 0, bounce: o.bounce ?? 0, grow: o.grow, fade: o.fade, floorY: o.floorY ?? 0 }, o)); return m; }
  function ringWave(p, col, r1 = 4, life = .6, y = .05) { const m = bit(new THREE.RingGeometry(.8, 1, 48), glowM(col), new V3(p.x, y, p.z), new V3(), life, { g: 0, grow: [.3, r1], fade: 1 }); m.rotation.x = -Math.PI / 2; return m; }
  function pillar(p, col, h = 12, life = .7, r = .5) { const m = bit(new THREE.CylinderGeometry(r * .6, r, h, 24, 1, true), glowM(col), new V3(p.x, h / 2, p.z), new V3(), life, { g: 0, fade: 1 }); return m; }
  function playFinisher(id, victim) {
    const p = new V3(victim.pos.x, victim.pos.y + 1, victim.pos.z), fy = victim.pos.y;
    const COLS = [0xff4060, 0x40c0ff, 0xffd040, 0x7aff7a, 0xff70ff, 0xffffff];
    if (id === 'firework') {
      pillar(p, 0xffd040, 6, .35, .25);
      for (let i = 0; i < 7; i++) fx.push({ t: -i * .14, d: 1.2, kind: 'rocket', p: p.clone().add(new V3(rand(-.4, .4), 0, rand(-.4, .4))), v: new V3(rand(-2.5, 2.5), rand(13, 17), rand(-2.5, 2.5)), col: pick(COLS) });
    } else if (id === 'confetti') {
      ringWave(new V3(p.x, fy, p.z), 0xff70ff, 5, .6); worldFlash(p, 0xff70ff, 6, .3, 12);
      for (let i = 0; i < 90; i++) { const c = pick(COLS); bit(new THREE.PlaneGeometry(.12, .07), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }), p.clone().add(new V3(0, .8, 0)), new V3(rand(-4, 4), rand(6, 11), rand(-4, 4)), rand(2, 3.2), { g: 6, spin: rand(6, 14), rot: 1, drag: 1.6, floorY: fy + .02 }); }
      for (let i = 0; i < 6; i++) burst(p.clone().add(new V3(0, 1.5, 0)), 12, null, 7, pick(COLS), 1.4, 3);
    } else if (id === 'ice') {
      tintBody(victim, 0x9fe8ff, 1.2); worldFlash(p, 0x9fe8ff, 10, .5, 14); ringWave(new V3(p.x, fy, p.z), 0x9fe8ff, 6, .8);
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + rand(-.2, .2), r = rand(.5, 1.6), h = rand(1, 2.6); const m = bit(new THREE.ConeGeometry(.22, h, 5), iceM, new V3(p.x + Math.cos(a) * r, fy - h / 2, p.z + Math.sin(a) * r), new V3(0, 0, 0), 1.6, { g: 0, rise: h * .55, fade: .3 }); m.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); }
      fx.push({ t: -.9, d: .1, kind: 'shatter', p: p.clone() });
    } else if (id === 'ghost') {
      fx.push({ t: 0, d: 1.8, kind: 'ghost', v: victim }); pillar(p, 0xcfe0ff, 14, 1.6, .9); ringWave(new V3(p.x, fy, p.z), 0xe8f0ff, 3.5, 1.2);
      const halo = bit(new THREE.TorusGeometry(.32, .035, 8, 32), glowM(0xfff4c0), p.clone().add(new V3(0, 1.1, 0)), new V3(0, 1.6, 0), 1.8, { g: 0, fade: .6 }); halo.rotation.x = Math.PI / 2;
      fx.push({ t: 0, d: 1.8, kind: 'wisp', p: p.clone() });
    } else if (id === 'lightning') {
      for (let i = 0; i < 3; i++) fx.push({ t: -i * .16, d: .4, kind: 'bolt', p: p.clone().add(new V3(rand(-.6, .6), 0, rand(-.6, .6))) });
      worldFlash(p, 0xcfe0ff, 18, .45, 34); burst(p, 50, null, 10, 0xcfe0ff, .6); ringWave(new V3(p.x, fy, p.z), 0x9fb8ff, 7, .5); S.boom && S.boom(p, .6);
      const sc = bit(new THREE.CircleGeometry(1.6, 24), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: .7, depthWrite: false }), new V3(p.x, fy + .02, p.z), new V3(), 3, { g: 0, fade: .4 }); sc.rotation.x = -Math.PI / 2;
    } else if (id === 'blackhole') { fx.push({ t: 0, d: 1.7, kind: 'hole', p: p.clone(), v: victim }); }
    else if (id === 'coinburst') {
      pillar(p, 0xffcc33, 16, 1.4, .8); worldFlash(p, 0xffcc33, 12, .8, 16); ringWave(new V3(p.x, fy, p.z), 0xffcc33, 5, .9); S.heal && S.heal();
      for (let i = 0; i < 60; i++) bit(new THREE.CylinderGeometry(.13, .13, .03, 14), coinM, p.clone().add(new V3(0, .6, 0)), new V3(rand(-3.2, 3.2), rand(7, 13), rand(-3.2, 3.2)), rand(2.2, 3.4), { g: 16, spin: rand(8, 18), rot: 1, bounce: .45, floorY: fy + .03 });
      burst(p.clone().add(new V3(0, .8, 0)), 40, new V3(0, 1, 0), 8, 0xffe080, 1.2, 10);
    }
  }
  // the victim's own meshes only (never the weapon it holds: those materials are shared with your viewmodel)
  function bodyMeshes(v) { const out = [], held = new Set((v.held || []).filter(Boolean).map(h => h.root)); const walk = o => { if (held.has(o)) return; if (o.isMesh) out.push(o); for (const c of o.children) walk(c); }; if (v.g) walk(v.g); return out; }
  function tintBody(v, col, t) { if (!v.g) return; bodyMeshes(v).forEach(o => { if (o.material && o.material.emissive) { o.userData.fe = o.userData.fe ?? o.material.emissive.getHex(); o.material.emissive.setHex(col); } }); setTimeout(() => v.g && bodyMeshes(v).forEach(o => { if (o.userData.fe != null) { o.material.emissive.setHex(o.userData.fe); delete o.userData.fe; } }), t * 1000); }
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xb46bff, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  function updateFx(dt) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i], m = b.m; b.life -= dt; const k = 1 - b.life / b.max;
      if (b.rise) { m.position.y += Math.min(dt * 14, Math.max(0, b.rise - (b.risen || 0))) ; b.risen = (b.risen || 0) + dt * 14; }
      b.v.y -= b.g * dt; if (b.drag) b.v.multiplyScalar(Math.exp(-b.drag * dt));
      m.position.addScaledVector(b.v, dt);
      if (m.position.y < b.floorY && b.g > 0) { m.position.y = b.floorY; if (b.bounce && Math.abs(b.v.y) > 1.5) { b.v.y = -b.v.y * b.bounce; b.v.x *= .6; b.v.z *= .6; } else { b.v.set(0, 0, 0); b.spin *= .9; } }
      if (b.spin) { m.rotation.x += b.spin * dt; m.rotation.y += b.spin * .7 * dt; }
      if (b.grow) { const s = b.grow[0] + (b.grow[1] - b.grow[0]) * (1 - Math.pow(1 - k, 3)); m.scale.setScalar(s); }
      if (b.fade != null && m.material.transparent !== undefined) { m.material.transparent = true; m.material.opacity = Math.max(0, Math.min(1, (1 - k) / Math.max(.01, b.fade))) * (b.op0 ?? (b.op0 = m.material.opacity, m.material.opacity)); }
      if (b.life <= 0) { scene.remove(m); m.geometry.dispose(); if (m.material !== coinM && m.material !== iceM) m.material.dispose(); bits.splice(i, 1); }
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; if (f.t < 0) continue;
      if (f.kind === 'rocket') {
        if (!f.m) { f.m = bit(new THREE.SphereGeometry(.09, 8, 6), glowM(f.col), f.p, f.v, f.d, { g: 9 }); S.click && S.click(600, .35, .12, 0, f.p); }
        if (Math.random() < .9) burst(f.m.position.clone(), 1, null, .4, 0xffc070, .35, 0);
        if (!f.done && (f.t > f.d * .72 || f.m.position.y > f.p.y + 11)) { f.done = true; const q = f.m.position.clone(); burst(q, 60, null, 9, f.col, 1.3, 2.5); burst(q, 20, null, 4, 0xffffff, .6, 1); worldFlash(q, f.col, 8, .35, 18); ringWave(q, f.col, 3.4, .5, q.y).rotation.x = rand(-1, 1); S.click && S.click(1200, .6, .08, 0, q); f.m.visible = false; }
      }
      if (f.kind === 'shatter' && !f.done) { f.done = true; burst(f.p, 70, null, 9, 0xdff6ff, 1, 12); for (let k = 0; k < 18; k++) bit(new THREE.TetrahedronGeometry(rand(.06, .16)), iceM, f.p.clone(), new V3(rand(-5, 5), rand(2, 7), rand(-5, 5)), rand(1, 1.6), { g: 14, spin: 10, rot: 1, bounce: .3 }); S.glass && S.glass(f.p); worldFlash(f.p, 0xdff6ff, 8, .3, 12); }
      if (f.kind === 'wisp') { for (let k = 0; k < 2; k++) { const a = f.t * 6 + k * Math.PI; puff(new V3(f.p.x + Math.cos(a) * .7, f.p.y + f.t * 2.4, f.p.z + Math.sin(a) * .7), new V3(0, 1, 0), .25, .8, .7, .5, 0xcfe0ff, true); } }
      if (f.kind === 'ghost' && f.v.g) { if (Math.random() < .6) puff(new V3(f.v.pos.x + rand(-.3, .3), f.v.pos.y + 1 + f.t * 2.2, f.v.pos.z + rand(-.3, .3)), new V3(0, 1.5, 0), .4, 1.2, .8, .3, 0xe8f0ff, true); const ms = f.ms || (f.ms = bodyMeshes(f.v)); f.v.g.position.y += dt * 1.4; ms.forEach(o => { o.material.transparent = true; o.material.opacity = Math.max(0, 1 - f.t / f.d); }); if (f.t >= f.d) ms.forEach(o => { o.material.opacity = 1; o.material.transparent = false; }); }
      if (f.kind === 'bolt') {
        if (!f.m) { f.m = new THREE.Group(); const mk = (x0, y0, z0, n, w) => { let y = y0, x = x0, z = z0; for (let s = 0; s < n && y > 0; s++) { const ny = Math.max(0, y - rand(1.5, 3.5)), nx = x + rand(-1, 1), nz = z + rand(-1, 1); const a = new V3(x, y, z), b = new V3(nx, ny, nz), L = a.distanceTo(b); const sg = new THREE.Mesh(new THREE.CylinderGeometry(w, w, L, 5), boltMat); sg.position.copy(a).lerp(b, .5); sg.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); f.m.add(sg); if (Math.random() < .25 && w > .04) mk(nx, ny, nz, 3, w * .5); x = nx; y = ny; z = nz; } }; mk(0, 30, 0, 30, .09); f.m.position.set(f.p.x, f.p.y - 1, f.p.z); scene.add(f.m); burst(f.p, 30, new V3(0, 1, 0), 9, 0xe8f0ff, .5); }
        boltMat.opacity = Math.max(0, 1 - f.t / f.d) * (Math.random() < .3 ? .3 : 1);
      }
      if (f.kind === 'hole') {
        if (!f.m) { f.m = new THREE.Group(); f.m.add(new THREE.Mesh(new THREE.SphereGeometry(.5, 24, 16), holeMat)); for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.9 + k * .35, .06 - k * .015, 8, 48), k === 1 ? glowM(0xff70ff) : ringMat); r.rotation.x = Math.PI / 2 + k * .25; f.m.add(r); } const disk = new THREE.Mesh(new THREE.RingGeometry(.6, 2.2, 48), glowM(0x6a2aff)); disk.rotation.x = -Math.PI / 2; f.m.add(disk); f.m.position.copy(f.p).add(new V3(0, .4, 0)); scene.add(f.m); worldFlash(f.p, 0xb46bff, 10, 1.4, 14); }
        const k = f.t / f.d, sc = k < .75 ? Math.min(1, k / .25) : 1 - (k - .75) / .25 * .99; f.m.scale.setScalar(Math.max(.01, sc * 1.5));
        f.m.children.forEach((c, j) => { if (j) c.rotation.z += dt * (6 + j * 3) * (j % 2 ? 1 : -1); });
        for (let q = 0; q < 3; q++) { const d = new V3(rand(-1, 1), rand(-.4, 1), rand(-1, 1)).normalize(); spiral(f.p.clone().add(new V3(0, .4, 0)), d, pick([0xb46bff, 0xff70ff, 0x6a2aff])); }
        if (f.v && f.v.g && k < .75) { f.v.g.scale.setScalar(Math.max(.05, 1 - k / .75)); f.v.g.position.lerp(f.p.clone().add(new V3(0, -.6, 0)), dt * 3); }
        if (!f.imp && k > .75) { f.imp = true; worldFlash(f.p, 0xffffff, 16, .35, 18); burst(f.p, 80, null, 11, 0xd0a0ff, .9, 2); ringWave(f.p, 0xb46bff, 6, .5, f.p.y); S.boom && S.boom(f.p, .4); }
        if (f.t >= f.d && f.v && f.v.g) f.v.g.scale.setScalar(1);
      }
      if (f.t >= f.d) { if (f.m && f.kind !== 'rocket') { scene.remove(f.m); f.m.traverse(o => o.geometry && o.geometry.dispose()); } fx.splice(i, 1); }
    }
  }
  function spiral(c, d, col) { burst(c.clone().addScaledVector(d, 2.6), 1, d.clone().multiplyScalar(-1), 3.5, col, .5, 0); }

  // ---- match hooks ----
  function onPlayerKill(victim, w, head, inMatch) {
    if (inMatch) addCoins(COIN.kill + (head ? COIN.head : 0), head ? '헤드샷 처치' : '처치');
    const f = finFor(w); if (f) playFinisher(f, victim);
  }
  function onMatchEnd(won) { addCoins(COIN.play + (won ? COIN.win : 0), won ? '매치 승리' : '매치 참여'); }

  // ---- UI ----
  let tab = 'case', invW = null, lastDrop = null, dexW = 'ar'; const lastWs = [];
  const inCase = d => !byId[d.w].hidden;
  const rcol = r => RARITY[r].col;
  const thumbCss = k => { const u = thumb && thumb(k); return u ? `background:#262d38 url(${u}) center/contain no-repeat` : 'background:#2a2d31'; };
  // skin photos are taken one per frame, so a long page opens at once and fills in
  const have = new Set(); let lazyT = 0;
  const lazyCss = k => have.has(k) || !k.includes(':') ? thumbCss(k) + '"' : `background:#262d38" data-ph="${esc(k)}"`;
  function lazyFill() { if (lazyT) return; const step = () => { lazyT = 0; const el = document.querySelector('#shopBody [data-ph]'); if (!el || !el.offsetParent) return; const k = el.dataset.ph; el.removeAttribute('data-ph'); el.style.cssText = thumbCss(k); have.add(k); lazyT = setTimeout(step, 30); }; lazyT = setTimeout(step, 30); }
  const caseRow = () => `<div class="sect">보관 중인 케이스</div><div class="cases">
    <div class="case"><div class="cimg" style="background:linear-gradient(135deg,#3a9bff,#b46bff)">🎁</div><b>스킨 케이스 × ${st.cases.skin || 0}</b><span>로비에서 상자가 나와 열려요</span><button class="big" data-open="skin" ${st.cases.skin ? '' : 'disabled'}>열기</button></div>
    <div class="case"><div class="cimg" style="background:linear-gradient(135deg,#ff5a1f,#ffd166)">💥</div><b>피니셔 팩 × ${st.cases.fin || 0}</b><span>무작위 무기 + 무작위 처치 연출</span><button class="big" data-open="fin" ${st.cases.fin ? '' : 'disabled'}>열기</button></div></div>`;
  function render() {
    const el = $('shopBody'); if (!el) return;
    document.querySelectorAll('#stabs button').forEach(b => b.classList.toggle('on', b.dataset.s === tab));
    let h = '';
    if (tab === 'case') {
      h += `<div class="cases">
        <div class="case"><div class="cimg" style="background:linear-gradient(135deg,#3a9bff,#b46bff)">🎁</div><b>스킨 케이스</b><span>총·근접무기·유틸리티 스킨 총 ${SKINS.length}종 · 이미 가진 스킨은 안 나와요</span><span class="odds">${Object.values(RARITY).map(r => `<i style="color:${r.col}">${r.name} ${r.w}%</i>`).join(' ')}</span><button class="big buy" data-buy="skinCase">🪙 ${PRICES.skinCase} · 보관함으로</button></div>
        <div class="case"><div class="cimg" style="background:linear-gradient(135deg,#ff5a1f,#ffd166)">💥</div><b>피니셔 케이스</b><span>무작위 무기 + 무작위 처치 연출</span><span class="odds">${FINISHERS.map(f => `<i style="color:${rcol(f.r)}">${f.name}</i>`).join(' ')}</span><button class="big buy" data-buy="finCase">🪙 ${PRICES.finCase} · 보관함으로</button></div>
      </div>${caseRow()}`;
      const dw = byId[dexW], own = new Set(st.skins.map(x => x.w + ':' + x.skin)), list = SKINS.filter(d => d.w === dexW).sort((a, b) => (a.fin ? 1 : 0) - (b.fin ? 1 : 0)), all = SKINS.filter(d => own.has(d.w + ':' + d.id)).length;
      const dex = `<div class="sect">스킨 도감 · ${all}/${SKINS.length} 수집</div><div class="wsel">${[...new Set(SKINS.map(d => d.w))].map(id => `<button class="${id === dexW ? 'on' : ''}" data-dex="${id}">${esc(byId[id].name)}</button>`).join('')}</div><div class="grid">${list.map(d => { const k = d.w + ':' + d.id, o = own.has(k); return `<div class="item" style="border-color:${rcol(d.r)}${o ? '' : ';opacity:.72'}"><div class="sw" style="${lazyCss(k)}></div><b style="color:${rcol(d.r)}">${esc(d.name)}</b><span>${RARITY[d.r].name}${o ? ' · 보유' : ''}</span></div>`; }).join('')}</div>`;
      if (lastDrop) h += `<div class="drop" style="border-color:${rcol(lastDrop.r)}">${lastDrop.k ? `<div class="sw" style="height:90px;width:100%;border-radius:8px;${thumbCss(lastDrop.k)}"></div>` : ''}<small style="color:${rcol(lastDrop.r)}">${RARITY[lastDrop.r].name}</small><b>${esc(lastDrop.title)}</b><span>${esc(lastDrop.sub)}</span><button class="ghost sm" data-eqdrop="1">바로 장착</button></div>`;
      h += dex;
    } else if (tab === 'char') {
      h += `<div class="grid">` + CHARS.map(c => { const own = st.chars.includes(c.id), on = st.eq.char === c.id; return `<div class="item${on ? ' on' : ''}"><div class="sw" style="background:linear-gradient(160deg,#${c.col.toString(16).padStart(6, '0')} 55%,#${c.acc.toString(16).padStart(6, '0')} 55%)"></div><b>${esc(c.name)}</b><span>${esc(c.desc)}</span>${own ? `<button class="ghost sm" data-char="${c.id}">${on ? '사용 중' : '선택'}</button>` : `<button class="big sm buy" data-buychar="${c.id}">🪙 ${c.price}</button>`}</div>`; }).join('') + `</div>`;
    } else if (tab === 'wrap') {
      h += `<p class="dim">래핑을 구매한 뒤 보관함에서 원하는 무기에 입히세요. 스킨(다른 총)에도 함께 입혀져요.</p><div class="grid">` + WRAPS.filter(w => !w.hidden || st.wraps.includes(w.id)).map(w => { const own = st.wraps.includes(w.id); return `<div class="item"><div class="sw" style="background:${wrapCss(w)}"></div><b>${esc(w.name)}</b>${own ? `<span>보유 중</span>` : `<button class="big sm buy" data-buywrap="${w.id}">🪙 ${w.price}</button>`}</div>`; }).join('') + `</div>`;
    } else if (tab === 'inv') {
      const ws = WD.filter(w => w.type !== 'none'); invW = invW && byId[invW] ? invW : ws[0].id; const w = byId[invW];
      h += caseRow();
      h += `<div class="wsel">${ws.map(x => `<button class="${x.id === invW ? 'on' : ''}" data-inv="${x.id}">${esc(x.name)}${st.eq.skin[x.id] || st.eq.wrap[x.id] || st.eq.fin[x.id] ? ' •' : ''}</button>`).join('')}</div>`;
      if (w.slot !== 'u' && (st.seeds > 0 || st.rotW.length)) {
        const rotted = st.rotW.includes(w.id);
        h += `<div class="seedBox"><div><b>🌱 부패의 씨앗 × ${st.seeds}</b><small>무기에 심으면 부패 스킨 · 전용 이펙트/효과음 · 데미지 1.2배 · 맞은 적 5초간 속도 0.8배</small>${st.rotW.length ? `<small>부패한 무기: ${st.rotW.map(id => esc(byId[id] ? byId[id].name : id)).join(', ')}</small>` : ''}</div>${rotted ? '<span class="rotOn">부패함</span>' : `<button class="sm" data-seed="${w.id}" ${st.seeds > 0 ? '' : 'disabled'}>${esc(w.name)}에 심기</button>`}</div>`;
      }
      const mySkins = st.skins.filter(s => s.w === w.id), myFins = st.fins.filter(f => f.w === w.id);
      h += `<div class="sect">스킨 · ${esc(w.name)}</div><div class="grid">`;
      h += `<div class="item${!st.eq.skin[w.id] ? ' on' : ''}"><div class="sw" style="${thumbCss(w.id)}"></div><b>기본</b><button class="ghost sm" data-eqskin="">${!st.eq.skin[w.id] ? '사용 중' : '장착'}</button></div>`;
      h += mySkins.map(s => { const d = skinDef(s.skin), on = st.eq.skin[w.id] === s.uid; return `<div class="item${on ? ' on' : ''}" style="border-color:${rcol(d.r)}"><div class="sw" style="${lazyCss(w.id + ':' + d.id)}></div><b style="color:${rcol(d.r)}">${esc(d.name)}</b><button class="ghost sm" data-eqskin="${s.uid}">${on ? '사용 중' : '장착'}</button></div>`; }).join('');
      h += `</div><div class="sect">래핑</div><div class="grid">`;
      h += `<div class="item${!st.eq.wrap[w.id] ? ' on' : ''}"><div class="sw" style="background:#2a2d31"></div><b>없음</b><button class="ghost sm" data-eqwrap="">${!st.eq.wrap[w.id] ? '사용 중' : '해제'}</button></div>`;
      h += st.wraps.filter(wrapDef).map(id => { const d = wrapDef(id), on = st.eq.wrap[w.id] === id; return `<div class="item${on ? ' on' : ''}"><div class="sw" style="background:${wrapCss(d)}"></div><b>${esc(d.name)}</b><button class="ghost sm" data-eqwrap="${id}">${on ? '사용 중' : '입히기'}</button></div>`; }).join('');
      h += `</div>`;
      if (w.slot !== 'u') { h += `<div class="sect">피니셔</div><div class="grid">`;
      h += `<div class="item${!st.eq.fin[w.id] ? ' on' : ''}"><b>없음</b><button class="ghost sm" data-eqfin="">${!st.eq.fin[w.id] ? '사용 중' : '해제'}</button></div>`;
      h += myFins.map(f => { const d = finDef(f.fx), on = st.eq.fin[w.id] === f.uid; return `<div class="item${on ? ' on' : ''}" style="border-color:${rcol(d.r)}"><b style="color:${rcol(d.r)}">${esc(d.name)}</b><button class="ghost sm" data-eqfin="${f.uid}">${on ? '사용 중' : '장착'}</button></div>`; }).join('');
      h += `</div>`; }
      if (!mySkins.length && !myFins.length && !st.wraps.length) h += `<p class="dim">이 무기용 아이템이 아직 없어요. 케이스를 열어 보세요!</p>`;
    }
    el.innerHTML = h; updateCoinUI(); lazyFill();
  }
  // cases are kept in the inventory; opening one (in the lobby, with its own animation) rolls the prize
  function buyCase(kind) {
    if (!spend(kind === 'skin' ? PRICES.skinCase : PRICES.finCase)) return false;
    st.cases[kind] = (st.cases[kind] || 0) + 1; save(); updateCoinUI(); S.equip && S.equip();
    hint(`${kind === 'skin' ? '스킨 케이스' : '피니셔 팩'}를 보관함에 넣었어요 · 보관함에서 열 수 있어요`); return true;
  }
  function openCase(kind) {
    if (!(st.cases[kind] > 0)) return null; st.cases[kind]--;
    let drop;
    if (kind === 'skin') {
      // never one you already have: roll a rarity that still has something new in it; only a finished collection repeats
      const own = new Set(st.skins.map(x => x.w + ':' + x.skin)), left = SKINS.filter(s => inCase(s) && !own.has(s.w + ':' + s.id)), src = left.length ? left : SKINS.filter(inCase);
      const r = rollRarity(new Set(src.map(s => s.r))), all = src.filter(s => s.r === r), guns = all.filter(s => !s.fin), pool = guns.length && Math.random() < .35 ? guns : all; // whole new models stay common enough to find
      const byW = [...new Set(pool.map(s => s.w))], seen = byW.filter(w => !lastWs.includes(w)), wid = pick(seen.length ? seen : byW), sd = pick(pool.filter(s => s.w === wid)); // spread over weapons too
      lastWs.push(wid); if (lastWs.length > 8) lastWs.shift();
      const w = byId[sd.w], dup = st.skins.find(s => s.w === w.id && s.skin === sd.id);
      if (dup) { const back = { common: 80, rare: 130, epic: 200, legend: 320 }[sd.r]; st.coins += back; drop = { kind, w: w.id, vid: sd.vid, k: w.id + ':' + sd.id, r: sd.r, title: `${w.name} → ${sd.name}`, sub: `이미 가진 스킨이라 🪙${back}로 바꿔드렸어요`, eq: () => { wearSkin(w.id, dup.uid); invW = w.id; } }; }
      else { const it = { uid: st.uid++, w: w.id, skin: sd.id }; st.skins.push(it); drop = { kind, w: w.id, vid: sd.vid, k: w.id + ':' + sd.id, r: sd.r, title: `${w.name} → ${sd.name}`, sub: '스킨 획득!', eq: () => { wearSkin(w.id, it.uid); invW = w.id; } }; }
    } else {
      const combos = FINISHERS.flatMap(f => gunWeapons().filter(w => !w.hidden || (st.unlock && st.unlock[w.hidden])).map(w => [f, w])), fresh = combos.filter(([f, w]) => !st.fins.some(x => x.w === w.id && x.fx === f.id)), src = fresh.length ? fresh : combos;
      const r = rollRarity(new Set(src.map(([f]) => f.r))), [fd, w] = pick(src.filter(([f]) => f.r === r)), it = { uid: st.uid++, w: w.id, fx: fd.id }; st.fins.push(it);
      drop = { kind, w: w.id, fx: fd.id, k: w.id, r: fd.r, title: `${w.name} | ${fd.name}`, sub: '피니셔 획득! 이 무기로 처치하면 연출이 나와요', eq: () => { st.eq.fin[w.id] = it.uid; invW = w.id; } };
    }
    lastDrop = drop; save(); updateCoinUI(); return drop;
  }
  // the secret story: hidden weapons + every rot wrap (+ coins once)
  function unlockStory() {
    const first = !(st.unlock && st.unlock.story); st.unlock = Object.assign({}, st.unlock, { story: true });
    const got = []; for (const w of WRAPS) if (w.rot && !w.seed && !st.wraps.includes(w.id)) { st.wraps.push(w.id); got.push(w.name); }
    const coins = first ? 10000 : 5000; st.coins += coins; st.seeds = (st.seeds | 0) + 1;
    save(); updateCoinUI(); return { first, wraps: got, coins, seeds: st.seeds };
  }
  function equipDrop(dr) { (dr || lastDrop) && (dr || lastDrop).eq(); lastDrop = null; save(); applyAll(); }
  function spend(n) { if (st.coins < n) { hint('코인이 부족해요 — 매치에서 처치하면 코인을 얻어요'); S.empty && S.empty(); return false; } st.coins -= n; return true; }
  function onClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.s) { tab = d.s; render(); return; }
    if (d.buy === 'skinCase' || d.buy === 'finCase') { buyCase(d.buy === 'skinCase' ? 'skin' : 'fin'); render(); }
    if (d.open) { if (ctx.onOpenCase) ctx.onOpenCase(d.open); else { openCase(d.open); render(); } }
    if (d.eqdrop && lastDrop) { lastDrop.eq(); lastDrop = null; save(); applyAll(); tab = 'inv'; render(); }
    if (d.buychar) { const c = CHARS.find(x => x.id === d.buychar); if (c && spend(c.price)) { st.chars.push(c.id); st.eq.char = c.id; save(); render(); S.heal && S.heal(); } }
    if (d.char) { st.eq.char = d.char; save(); render(); }
    if (d.buywrap) { const w = wrapDef(d.buywrap); if (w && !w.hidden && spend(w.price)) { st.wraps.push(w.id); save(); render(); S.equip && S.equip(); } }
    if (d.inv) { invW = d.inv; render(); }
    if (d.dex) { dexW = d.dex; render(); }
    if (d.seed && st.seeds > 0 && byId[d.seed] && !st.rotW.includes(d.seed)) { st.seeds--; st.rotW.push(d.seed); save(); applyCosmetics(byId[d.seed]); render(); S.groan && S.groan(null, 1.3); hint(`${byId[d.seed].name}에 부패의 씨앗을 심었다…`); }
    if ('eqskin' in d) { if (d.eqskin) wearSkin(invW, +d.eqskin); else delete st.eq.skin[invW]; save(); applyCosmetics(byId[invW]); render(); }
    if ('eqwrap' in d) { if (d.eqwrap) st.eq.wrap[invW] = d.eqwrap; else delete st.eq.wrap[invW]; save(); applyCosmetics(byId[invW]); render(); }
    if ('eqfin' in d) { if (d.eqfin) st.eq.fin[invW] = +d.eqfin; else delete st.eq.fin[invW]; save(); render(); }
  }
  const panel = $('tabShop'); if (panel) panel.addEventListener('click', onClick);
  applyAll(); updateCoinUI();
  if (refundN) { save(); setTimeout(() => hint(`스킨이 '다른 총' 방식으로 바뀌어서 예전 스킨 ${refundN}개를 🪙${refundN * 150}로 환불했어요`), 1500); }
  const isRot = id => st.rotW.includes(id);
  return { st, dressThrown, applyCosmetics, isRot, dressed, keyOf, buff, char: ch, unlockStory, buyCase, openCase, equipDrop, playFinisher, rcol, RARITY, thumbCss, setTab: t => { tab = t; }, addCoins, onPlayerKill, onMatchEnd, updateFx, render, applyAll, stockClone, updateCoinUI };
}
