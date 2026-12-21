// Coins, shop, inventory and cosmetics: weapon skins (random cases), wraps (solid colours),
// characters with small buffs, and kill finishers (random weapon + random effect).
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------- catalogue ----------------
export const RARITY = {
  common: { name: '일반', col: '#a9b4c2', w: 60 }, rare: { name: '희귀', col: '#3a9bff', w: 27 },
  epic: { name: '영웅', col: '#b46bff', w: 10 }, legend: { name: '전설', col: '#ffb020', w: 3 },
};
// skins are other guns of the same class (models.js VARIANTS): same handling, different weapon
export const SKINS = [
  { id: 'ak47', w: 'ar', name: 'AK-47', r: 'common' }, { id: 'scarh', w: 'ar', name: 'SCAR-H', r: 'rare' },
  { id: 'm16a4', w: 'br', name: 'M16A4', r: 'common' }, { id: 'famas', w: 'br', name: 'FAMAS', r: 'rare' },
  { id: 'mosin', w: 'sn', name: '모신 나강', r: 'rare' }, { id: 'awm', w: 'sn', name: 'AWM', r: 'epic' }, { id: 'lightpitty', w: 'sn', name: '라이트 피티', r: 'legend' },
  { id: 'spas12', w: 'sg', name: 'SPAS-12', r: 'common' }, { id: 'ksg', w: 'sg', name: 'KSG', r: 'epic' },
  { id: 'm1911', w: 'pistol', name: 'M1911', r: 'common' }, { id: 'deagle', w: 'pistol', name: '데저트 이글', r: 'epic' },
  { id: 'mp5', w: 'uzi', name: 'MP5', r: 'common' }, { id: 'mac10', w: 'uzi', name: 'MAC-10 (소음기)', r: 'rare' },
  { id: 'saa', w: 'revolver', name: '피스메이커', r: 'rare' }, { id: 'anaconda', w: 'revolver', name: '크롬 아나콘다', r: 'legend' },
  { id: 'overunder', w: 'shorty', name: '골드 오버언더', r: 'epic' },
];
export const WRAPS = [
  { id: 'black', name: '매트 블랙', col: 0x151618, price: 60 }, { id: 'white', name: '세라믹 화이트', col: 0xe8e6e1, price: 60 },
  { id: 'red', name: '레이싱 레드', col: 0xb0262a, price: 80 }, { id: 'blue', name: '코발트 블루', col: 0x2257b8, price: 80 },
  { id: 'green', name: '포레스트 그린', col: 0x2f5a35, price: 80 }, { id: 'purple', name: '로얄 퍼플', col: 0x5b2a8f, price: 100 },
  { id: 'pink', name: '핫 핑크', col: 0xe0508f, price: 100 }, { id: 'orange', name: '세이프티 오렌지', col: 0xff7a1a, price: 100 },
  { id: 'chrome', name: '크롬', col: 0xd8dce2, price: 180, metal: 1, rough: .08 }, { id: 'gold', name: '골드', col: 0xd8a84a, price: 220, metal: 1, rough: .2 },
];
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

function rollRarity() { let r = Math.random() * 100; for (const [k, v] of Object.entries(RARITY)) { if ((r -= v.w) < 0) return k; } return 'common'; }

// ---------------- shop ----------------
export function createShop(ctx) {
  const { WD, byId, M, scene, burst, puff, worldFlash, S, addFeed, hint, $, setModel, thumb } = ctx;
  const KEY = ctx.key || 'blitzduel_shop1';
  let st = { coins: 300, skins: [], wraps: [], chars: ['base'], fins: [], eq: { skin: {}, wrap: {}, char: 'base', fin: {} }, uid: 1 };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s.coins === 'number') st = Object.assign(st, s, { eq: Object.assign(st.eq, s.eq || {}) }); } catch (e) { }
  // old pattern skins (before skins became real guns): refund them
  let refundN = 0;
  { const old = st.skins.filter(s => !SKINS.some(d => d.id === s.skin && d.w === s.w)); if (old.length) { st.coins += old.length * 150; st.skins = st.skins.filter(s => !old.includes(s)); for (const k in st.eq.skin) if (!st.skins.some(s => s.uid === st.eq.skin[k])) delete st.eq.skin[k]; refundN = old.length; } }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } };
  const skinDef = id => SKINS.find(s => s.id === id), wrapDef = id => WRAPS.find(w => w.id === id), finDef = id => FINISHERS.find(f => f.id === id);
  const gunWeapons = () => WD.filter(w => w.slot !== 'u');

  // ---- cosmetics on the first-person models ----
  const BODY = new Set([M.gun, M.poly, M.olive, M.tan, M.white, M.teal, M.orange, M.wood, M.yellow, M.red, M.leather, M.steel, M.pearl, M.ivory]);
  const matCache = {};
  function baseOf(o) { if (!o.userData.base0) o.userData.base0 = o.material; return o.userData.base0; }
  function applyCosmetics(w) {
    const sk = st.eq.skin[w.id] && st.skins.find(s => s.uid === st.eq.skin[w.id]);
    const sd = sk && skinDef(sk.skin);
    setModel(w, sd ? sd.id : null);
    const wr = st.eq.wrap[w.id] && wrapDef(st.eq.wrap[w.id]);
    w.m.root.traverse(o => {
      if (!o.isMesh) return; const b = baseOf(o);
      if (!BODY.has(b) || !wr) { o.material = b; return; }
      const key = b.uuid + '|' + wr.id;
      let m = matCache[key];
      if (!m) { m = b.clone(); m.color.set(wr.col); if (wr.metal != null) m.metalness = wr.metal; if (wr.rough != null) m.roughness = wr.rough; m.needsUpdate = true; matCache[key] = m; }
      o.material = m;
    });
  }
  function applyAll() { for (const w of WD) applyCosmetics(w); }
  // bots carry the stock look
  function stockClone(root) { const c = root.clone(true); c.traverse(o => { if (o.isMesh && o.userData.base0) o.material = o.userData.base0; }); return c; }

  // ---- buffs ----
  const ch = () => CHARS.find(c => c.id === st.eq.char) || CHARS[0];
  const buff = k => (ch().buff[k] ?? 1);

  // ---- coins ----
  function addCoins(n, why) { st.coins += n; save(); updateCoinUI(); if (why) addFeed(`<span style="color:#ffd166">+${n} 코인</span><em>${esc(why)}</em>`); }
  function updateCoinUI() { document.querySelectorAll('.coinN').forEach(e => e.textContent = st.coins.toLocaleString()); }

  // ---- finishers ----
  const fx = [];
  const finFor = w => { const u = w && st.eq.fin[w.id]; const f = u && st.fins.find(x => x.uid === u); return f ? f.fx : null; };
  function playFinisher(id, victim) {
    const p = new V3(victim.pos.x, victim.pos.y + 1, victim.pos.z);
    S.kill && 0;
    if (id === 'firework') { for (let i = 0; i < 4; i++) fx.push({ t: -i * .18, d: 1, kind: 'fw', p: p.clone().add(new V3(rand(-1, 1), 2.5 + i * .5, rand(-1, 1))), col: pick([0xff4060, 0x40c0ff, 0xffd040, 0x7aff7a, 0xff70ff]) }); }
    else if (id === 'confetti') { for (let i = 0; i < 5; i++) burst(p.clone().add(new V3(0, 1.4, 0)), 14, null, 6, pick([0xff4060, 0x40c0ff, 0xffd040, 0x7aff7a, 0xff70ff]), 1.6, 4); }
    else if (id === 'ice') { burst(p, 40, null, 7, 0xbfefff, .9, 12); puff(p, new V3(0, .5, 0), 1, 3, 1.2, .5, 0xdff6ff); worldFlash(p, 0x9fe8ff, 6, .4); tintBody(victim, 0x9fe8ff, 1.5); }
    else if (id === 'ghost') { fx.push({ t: 0, d: 1.6, kind: 'ghost', v: victim }); puff(p, new V3(0, 2, 0), .8, 2.5, 1.5, .35, 0xe8f0ff, true); }
    else if (id === 'lightning') { fx.push({ t: 0, d: .45, kind: 'bolt', p: p.clone() }); worldFlash(p, 0xcfe0ff, 14, .35, 30); burst(p, 30, null, 9, 0xcfe0ff, .5); S.boom && S.boom(p, .5); }
    else if (id === 'blackhole') { fx.push({ t: 0, d: 1.3, kind: 'hole', p: p.clone() }); }
    else if (id === 'coinburst') { burst(p.clone().add(new V3(0, .8, 0)), 50, new V3(0, 1, 0), 8, 0xffcc33, 1.4, 14); worldFlash(p, 0xffcc33, 8, .5); S.heal && S.heal(); }
  }
  // the victim's own meshes only (never the weapon it holds: those materials are shared with your viewmodel)
  function bodyMeshes(v) { const out = [], held = new Set((v.held || []).filter(Boolean).map(h => h.root)); const walk = o => { if (held.has(o)) return; if (o.isMesh) out.push(o); for (const c of o.children) walk(c); }; if (v.g) walk(v.g); return out; }
  function tintBody(v, col, t) { if (!v.g) return; bodyMeshes(v).forEach(o => { if (o.material && o.material.emissive) { o.userData.fe = o.userData.fe ?? o.material.emissive.getHex(); o.material.emissive.setHex(col); } }); setTimeout(() => v.g && bodyMeshes(v).forEach(o => { if (o.userData.fe != null) { o.material.emissive.setHex(o.userData.fe); delete o.userData.fe; } }), t * 1000); }
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xb46bff, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; if (f.t < 0) continue;
      if (f.kind === 'fw' && !f.done) { f.done = true; burst(f.p, 34, null, 8, f.col, 1.1, 3); worldFlash(f.p, f.col, 6, .3, 14); S.click && S.click(900, .5, .05, 0, f.p); }
      if (f.kind === 'ghost' && f.v.g) { if (Math.random() < .5) puff(new V3(f.v.pos.x + rand(-.3, .3), f.v.pos.y + 1 + f.t * 2.2, f.v.pos.z + rand(-.3, .3)), new V3(0, 1.5, 0), .4, 1.2, .8, .3, 0xe8f0ff, true); const ms = f.ms || (f.ms = bodyMeshes(f.v)); ms.forEach(o => { o.material.transparent = true; o.material.opacity = Math.max(0, 1 - f.t / f.d); }); if (f.t >= f.d) ms.forEach(o => { o.material.opacity = 1; o.material.transparent = false; }); }
      if (f.kind === 'bolt') {
        if (!f.m) { f.m = new THREE.Group(); let y = 30, x = 0, z = 0; while (y > 0) { const ny = Math.max(0, y - rand(2, 4)), nx = x + rand(-.8, .8), nz = z + rand(-.8, .8); const a = new V3(x, y, z), b = new V3(nx, ny, nz), L = a.distanceTo(b); const s = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, L, 5), boltMat); s.position.copy(a).lerp(b, .5); s.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); f.m.add(s); x = nx; y = ny; z = nz; } f.m.position.set(f.p.x, f.p.y - 1, f.p.z); scene.add(f.m); }
        boltMat.opacity = Math.max(0, 1 - f.t / f.d) * (Math.random() < .3 ? .3 : 1);
      }
      if (f.kind === 'hole') {
        if (!f.m) { f.m = new THREE.Group(); f.m.add(new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 14), holeMat)); const r = new THREE.Mesh(new THREE.TorusGeometry(.9, .08, 8, 40), ringMat); r.rotation.x = Math.PI / 2; f.m.add(r); f.m.position.copy(f.p); scene.add(f.m); }
        const k = f.t / f.d, sc = k < .7 ? k / .7 : 1 - (k - .7) / .3 * .99; f.m.scale.setScalar(Math.max(.01, sc * 1.4)); f.m.children[1].rotation.z += dt * 8;
        if (Math.random() < .6) { const d = new V3(rand(-1, 1), rand(-.5, 1), rand(-1, 1)).normalize(); burst(f.p.clone().addScaledVector(d, 2.5), 1, null, .1, 0xb46bff, .3, 0); }
      }
      if (f.t >= f.d) { if (f.m) { scene.remove(f.m); f.m.traverse(o => o.geometry && o.geometry.dispose()); } fx.splice(i, 1); }
    }
  }

  // ---- match hooks ----
  function onPlayerKill(victim, w, head, inMatch) {
    if (inMatch) addCoins(COIN.kill + (head ? COIN.head : 0), head ? '헤드샷 처치' : '처치');
    const f = finFor(w); if (f) playFinisher(f, victim);
  }
  function onMatchEnd(won) { addCoins(COIN.play + (won ? COIN.win : 0), won ? '매치 승리' : '매치 참여'); }

  // ---- UI ----
  let tab = 'case', invW = null, lastDrop = null;
  const rcol = r => RARITY[r].col;
  const thumbCss = k => { const u = thumb && thumb(k); return u ? `background:#11141b url(${u}) center/contain no-repeat` : 'background:#2a2d31'; };
  function render() {
    const el = $('shopBody'); if (!el) return;
    document.querySelectorAll('#stabs button').forEach(b => b.classList.toggle('on', b.dataset.s === tab));
    let h = '';
    if (tab === 'case') {
      h += `<div class="cases">
        <div class="case"><div class="cimg" style="background:linear-gradient(135deg,#3a9bff,#b46bff)">🎁</div><b>스킨 케이스</b><span>같은 종류의 다른 총으로 외형 변경 (성능 동일)</span><span class="odds">${Object.values(RARITY).map(r => `<i style="color:${r.col}">${r.name} ${r.w}%</i>`).join(' ')}</span><span class="odds">${SKINS.map(d => `<i style="color:${rcol(d.r)}">${esc(byId[d.w].name)}: ${esc(d.name)}</i>`).join(' · ')}</span><button class="big buy" data-buy="skinCase">🪙 ${PRICES.skinCase}</button></div>
        <div class="case"><div class="cimg" style="background:linear-gradient(135deg,#ff5a1f,#ffd166)">💥</div><b>피니셔 케이스</b><span>무작위 무기 + 무작위 처치 연출</span><span class="odds">${FINISHERS.map(f => `<i style="color:${rcol(f.r)}">${f.name}</i>`).join(' ')}</span><button class="big buy" data-buy="finCase">🪙 ${PRICES.finCase}</button></div>
      </div>`;
      if (lastDrop) h += `<div class="drop" style="border-color:${rcol(lastDrop.r)}">${lastDrop.k ? `<div class="sw" style="height:90px;width:100%;border-radius:8px;${thumbCss(lastDrop.k)}"></div>` : ''}<small style="color:${rcol(lastDrop.r)}">${RARITY[lastDrop.r].name}</small><b>${esc(lastDrop.title)}</b><span>${esc(lastDrop.sub)}</span><button class="ghost sm" data-eqdrop="1">바로 장착</button></div>`;
    } else if (tab === 'char') {
      h += `<div class="grid">` + CHARS.map(c => { const own = st.chars.includes(c.id), on = st.eq.char === c.id; return `<div class="item${on ? ' on' : ''}"><div class="sw" style="background:linear-gradient(160deg,#${c.col.toString(16).padStart(6, '0')} 55%,#${c.acc.toString(16).padStart(6, '0')} 55%)"></div><b>${esc(c.name)}</b><span>${esc(c.desc)}</span>${own ? `<button class="ghost sm" data-char="${c.id}">${on ? '사용 중' : '선택'}</button>` : `<button class="big sm buy" data-buychar="${c.id}">🪙 ${c.price}</button>`}</div>`; }).join('') + `</div>`;
    } else if (tab === 'wrap') {
      h += `<p class="dim">래핑을 구매한 뒤 보관함에서 원하는 무기에 입히세요. 스킨(다른 총)에도 함께 입혀져요.</p><div class="grid">` + WRAPS.map(w => { const own = st.wraps.includes(w.id); return `<div class="item"><div class="sw" style="background:#${w.col.toString(16).padStart(6, '0')}"></div><b>${esc(w.name)}</b>${own ? `<span>보유 중</span>` : `<button class="big sm buy" data-buywrap="${w.id}">🪙 ${w.price}</button>`}</div>`; }).join('') + `</div>`;
    } else if (tab === 'inv') {
      const ws = gunWeapons(); invW = invW && byId[invW] ? invW : ws[0].id; const w = byId[invW];
      h += `<div class="wsel">${ws.map(x => `<button class="${x.id === invW ? 'on' : ''}" data-inv="${x.id}">${esc(x.name)}${st.eq.skin[x.id] || st.eq.wrap[x.id] || st.eq.fin[x.id] ? ' •' : ''}</button>`).join('')}</div>`;
      const mySkins = st.skins.filter(s => s.w === w.id), myFins = st.fins.filter(f => f.w === w.id);
      h += `<div class="sect">스킨 · ${esc(w.name)}</div><div class="grid">`;
      h += `<div class="item${!st.eq.skin[w.id] ? ' on' : ''}"><div class="sw" style="${thumbCss(w.id)}"></div><b>기본</b><button class="ghost sm" data-eqskin="">${!st.eq.skin[w.id] ? '사용 중' : '장착'}</button></div>`;
      h += mySkins.map(s => { const d = skinDef(s.skin), on = st.eq.skin[w.id] === s.uid; return `<div class="item${on ? ' on' : ''}" style="border-color:${rcol(d.r)}"><div class="sw" style="${thumbCss(w.id + ':' + d.id)}"></div><b style="color:${rcol(d.r)}">${esc(d.name)}</b><button class="ghost sm" data-eqskin="${s.uid}">${on ? '사용 중' : '장착'}</button></div>`; }).join('');
      h += `</div><div class="sect">래핑</div><div class="grid">`;
      h += `<div class="item${!st.eq.wrap[w.id] ? ' on' : ''}"><div class="sw" style="background:#2a2d31"></div><b>없음</b><button class="ghost sm" data-eqwrap="">${!st.eq.wrap[w.id] ? '사용 중' : '해제'}</button></div>`;
      h += st.wraps.map(id => { const d = wrapDef(id), on = st.eq.wrap[w.id] === id; return `<div class="item${on ? ' on' : ''}"><div class="sw" style="background:#${d.col.toString(16).padStart(6, '0')}"></div><b>${esc(d.name)}</b><button class="ghost sm" data-eqwrap="${id}">${on ? '사용 중' : '입히기'}</button></div>`; }).join('');
      h += `</div><div class="sect">피니셔</div><div class="grid">`;
      h += `<div class="item${!st.eq.fin[w.id] ? ' on' : ''}"><b>없음</b><button class="ghost sm" data-eqfin="">${!st.eq.fin[w.id] ? '사용 중' : '해제'}</button></div>`;
      h += myFins.map(f => { const d = finDef(f.fx), on = st.eq.fin[w.id] === f.uid; return `<div class="item${on ? ' on' : ''}" style="border-color:${rcol(d.r)}"><b style="color:${rcol(d.r)}">${esc(d.name)}</b><button class="ghost sm" data-eqfin="${f.uid}">${on ? '사용 중' : '장착'}</button></div>`; }).join('');
      h += `</div>`;
      if (!mySkins.length && !myFins.length && !st.wraps.length) h += `<p class="dim">이 무기용 아이템이 아직 없어요. 케이스를 열어 보세요!</p>`;
    }
    el.innerHTML = h; updateCoinUI();
  }
  function spend(n) { if (st.coins < n) { hint('코인이 부족해요 — 매치에서 처치하면 코인을 얻어요'); S.empty && S.empty(); return false; } st.coins -= n; return true; }
  function onClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.s) { tab = d.s; render(); return; }
    if (d.buy === 'skinCase' && spend(PRICES.skinCase)) {
      const r = rollRarity(); let pool = SKINS.filter(s => s.r === r); if (!pool.length) pool = SKINS;
      const sd = pick(pool), w = byId[sd.w];
      const dup = st.skins.find(s => s.w === w.id && s.skin === sd.id);
      if (dup) { const back = { common: 80, rare: 130, epic: 200, legend: 320 }[sd.r]; st.coins += back; lastDrop = { k: w.id + ':' + sd.id, r: sd.r, title: `${w.name} → ${sd.name}`, sub: `이미 가진 스킨이라 🪙${back}로 바꿔드렸어요`, eq: () => { st.eq.skin[w.id] = dup.uid; invW = w.id; } }; }
      else { const it = { uid: st.uid++, w: w.id, skin: sd.id }; st.skins.push(it);
      lastDrop = { k: w.id + ':' + sd.id, r: sd.r, title: `${w.name} → ${sd.name}`, sub: '스킨 획득!', eq: () => { st.eq.skin[w.id] = it.uid; invW = w.id; } }; }
      S.kill && S.kill(); save(); render();
    }
    if (d.buy === 'finCase' && spend(PRICES.finCase)) {
      const r = rollRarity(); let pool = FINISHERS.filter(f => f.r === r); if (!pool.length) pool = FINISHERS;
      const fd = pick(pool), w = pick(gunWeapons()), it = { uid: st.uid++, w: w.id, fx: fd.id }; st.fins.push(it);
      lastDrop = { r: fd.r, title: `${w.name} | ${fd.name}`, sub: '피니셔 획득! 이 무기로 처치하면 연출이 나와요', eq: () => { st.eq.fin[w.id] = it.uid; invW = w.id; } };
      S.kill && S.kill(); save(); render();
    }
    if (d.eqdrop && lastDrop) { lastDrop.eq(); lastDrop = null; save(); applyAll(); tab = 'inv'; render(); }
    if (d.buychar) { const c = CHARS.find(x => x.id === d.buychar); if (c && spend(c.price)) { st.chars.push(c.id); st.eq.char = c.id; save(); render(); S.heal && S.heal(); } }
    if (d.char) { st.eq.char = d.char; save(); render(); }
    if (d.buywrap) { const w = wrapDef(d.buywrap); if (w && spend(w.price)) { st.wraps.push(w.id); save(); render(); S.equip && S.equip(); } }
    if (d.inv) { invW = d.inv; render(); }
    if ('eqskin' in d) { if (d.eqskin) st.eq.skin[invW] = +d.eqskin; else delete st.eq.skin[invW]; save(); applyCosmetics(byId[invW]); render(); }
    if ('eqwrap' in d) { if (d.eqwrap) st.eq.wrap[invW] = d.eqwrap; else delete st.eq.wrap[invW]; save(); applyCosmetics(byId[invW]); render(); }
    if ('eqfin' in d) { if (d.eqfin) st.eq.fin[invW] = +d.eqfin; else delete st.eq.fin[invW]; save(); render(); }
  }
  const panel = $('tabShop'); if (panel) panel.addEventListener('click', onClick);
  applyAll(); updateCoinUI();
  if (refundN) { save(); setTimeout(() => hint(`스킨이 '다른 총' 방식으로 바뀌어서 예전 스킨 ${refundN}개를 🪙${refundN * 150}로 환불했어요`), 1500); }
  return { st, buff, char: ch, addCoins, onPlayerKill, onMatchEnd, updateFx, render, applyAll, stockClone, updateCoinUI };
}
