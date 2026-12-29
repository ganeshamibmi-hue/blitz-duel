// What an awakened weapon can do that no other weapon can.
//  always on: a shot sends a spore on to the next enemy · a swing throws a red crescent · a blast pulls everyone in and bursts again
//  V (once the gauge is full): 붉은 눈, a great eye opens over the fight, burns whoever it sees, and the weapon never runs dry
import * as THREE from '../three.module.js';
import { irisMat, awkFlesh, awkBone } from './rot.js';
const V3 = THREE.Vector3, RED = 0xff2a50, PINK = 0xffa0b4, BLASTERS = { 'RPG': 1, '수류탄': 1, 'C4': 1, '지뢰': 1 };
export function createPower(X) {
  const { scene, renderer, camera, player, S, TX } = X, rand = (a, b) => a + Math.random() * (b - a);
  const P = { g: 0, on: 0, echo: false }, seeds = [], arcs = [], wells = [], ghosts = []; let eye = null, beamT = 0, seedT = 0, ui = '', told = false, len = 8;
  const el = document.getElementById('awkG'), chest = b => new V3(b.pos.x, b.pos.y + 1.05 * (b.hs || 1), b.pos.z);
  const src = (name, id) => ({ name, id: '', awkEcho: true });
  const seedM = new THREE.SpriteMaterial({ map: TX.dot, color: 0xff3a60, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const arcG = new THREE.RingGeometry(.78, 1.3, 28, 1, .35, Math.PI - .7), arcM = new THREE.MeshBasicMaterial({ color: 0xff2a50, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), arcM2 = arcM.clone(); arcM2.color.set(0xffd0dc);
  function makeEye() {
    const g = new THREE.Group(), ball = new THREE.Group(), R = 1; ball.add(new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshStandardMaterial({ color: 0x3a0a14, roughness: .2, emissive: 0x3a000c })));
    const cap = new THREE.SphereGeometry(R * 1.004, 36, 14, 0, Math.PI * 2, 0, .62), u = cap.attributes.uv, p = cap.attributes.position, q = R * Math.sin(.62) * 2; for (let i = 0; i < u.count; i++) u.setXY(i, .5 + p.getX(i) / q, .5 + p.getZ(i) / q);
    const lids = []; g.add(ball); // it looks both ways: at them, and back at you
    for (const back of [0, 1]) { const iris = new THREE.Mesh(cap, irisMat()); iris.rotation.x = back ? -Math.PI / 2 : Math.PI / 2; ball.add(iris); const h = new THREE.Group(); h.rotation.y = back * Math.PI; g.add(h);
      for (const s of [1, -1]) { const l = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 24, 10, s > 0 ? 0 : Math.PI, Math.PI, 0, Math.PI / 2), awkFlesh()); m.rotation.x = s > 0 ? 0 : Math.PI; l.add(m); for (let i = 0; i < 9; i++) { const a = Math.PI * (.14 + i / 8 * .72), t = new THREE.Mesh(new THREE.ConeGeometry(.045, .26 + (i % 2) * .14, 5), awkBone()); t.position.set(Math.cos(a) * R * 1.06, s * .04, Math.sin(a) * R * 1.06); t.rotation.x = Math.PI / 2 - s * .5; l.add(t); } h.add(l); lids.push({ l, s }); } }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: RED, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(5); g.add(halo);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, .025, 6, 60), new THREE.MeshBasicMaterial({ color: 0xff4a6a, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(ring);
    g.visible = false; scene.add(g); return { g, ball, lids, halo, ring, open: 0, pos: new V3(), yaw: 0 };
  }
  const has = () => X.kit().some(w => X.isAwk(w));
  function seed(from, to, dmg, tint) { if (seeds.length > 13) return; const s = new THREE.Sprite(seedM); s.scale.setScalar(.42); s.position.copy(from); scene.add(s); seeds.push({ s, to, dmg, t: 0, v: new V3(rand(-5, 5), rand(3, 7), rand(-5, 5)) }); }
  // a hit with an awakened weapon (its own echoes never set off more echoes)
  function onHit(b, w, dmg) {
    if (w.awkEcho) return;
    const st = X.story(); if (P.on <= 0) { P.g = Math.min(1, P.g + Math.min(dmg, b.maxHp || 100) / (st ? 2600 : 420)); if (P.g >= 1 && !told) { told = true; X.hint('V 붉은 눈', 3); S.sting && S.sting(); } }
    if (w.type === 'melee' || w.type === 'saw' || BLASTERS[w.name] || X.now() < seedT) return;
    seedT = X.now() + .14; const from = chest(b); let best = null, bd = 100; for (const o of X.targets()) { if (o === b || !o.alive) continue; const d = o.pos.distanceToSquared(b.pos); if (d < bd) { bd = d; best = o; } }
    if (best) seed(from, best, Math.max(st ? 26 : 5, dmg * (st ? .6 : .3)));
  }
  function onSwing(w) { // the swing goes on without the blade
    if (arcs.length > 4) return; X.aim(); const g = new THREE.Group(), a = new THREE.Mesh(arcG, arcM), b = new THREE.Mesh(arcG, arcM2); b.scale.set(.93, .93, 1); b.position.z = .02; g.add(a, b); const tilt = rand(-.7, .7);
    g.position.copy(X.o).addScaledVector(X.f, .8); g.quaternion.copy(camera.quaternion); g.rotateX(-1.25); g.rotateZ(tilt * .4); g.rotateY(tilt); scene.add(g); arcs.push({ g, d: X.f.clone(), t: 0, hit: new Set(), dmg: Math.max(X.story() ? 60 : 16, w.dmg * (X.story() ? .9 : .35)) }); S.whoosh && S.whoosh(null, .5);
  }
  function onBlast(p, cfg) { if (BLASTERS[cfg.name] && X.isAwk(X.byName(cfg.name)) && wells.length < 3) wells.push({ p: p.clone().add(new V3(0, .8, 0)), t: 0, dmg: cfg.dmg * (X.story() ? .9 : .4), r: cfg.r * 1.35 }); }
  function press() {
    if (!has() || P.on > 0 || !player.alive) return; if (P.g < 1) { X.hint(`붉은 눈 ${Math.floor(P.g * 100)}%`, 1.2); return; }
    P.g = 0; told = false; len = X.story() ? 9 : 6; P.on = len; beamT = .7; eye = eye || makeEye(); place(eye, 1); eye.open = 0; X.message('붉은 눈', '', 1.3); S.roar && S.roar(null, 2); S.sting && S.sting(); X.flash(eye.pos, RED, 26, .5, 22); X.shake(.35);
    for (let i = 0; i < 46; i++) { const a = rand(0, 6.28), r = rand(1, 3.4); X.spark(eye.pos.clone().add(new V3(Math.cos(a) * r, rand(-1, 1), Math.sin(a) * r)), new V3(-Math.cos(a) * r * 2.4, rand(-1, 1), -Math.sin(a) * r * 2.4), i % 3 ? RED : PINK, rand(.4, .8), 0); }
    X.send({ t: 'fx', k: 'eye', p: eye.pos.toArray().map(v => +v.toFixed(1)), d: len });
  }
  // it floats ahead of you, above the fight, but never inside a wall or a ceiling
  function place(e, k) {
    const f = new V3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)), o = new V3(player.pos.x, player.pos.y + 1.7, player.pos.z), up = X.ray(o, new V3(0, 1, 0), 5), y = o.y + Math.max(.35, Math.min(1.9, (up ? up.t : 5) - 1.05)); o.y = y;
    const h = X.ray(o, f, 8), t = o.clone().addScaledVector(f, Math.max(1.6, Math.min(5, (h ? h.t : 8) - 1.1))); e.pos.lerp(t, k); e.low = up && up.t < 3.2;
  }
  const _w = new V3(), _z = new V3(0, 0, 1);
  function eyeTick(e, on, look, dt) {
    e.open += ((on ? 1 : 0) - e.open) * Math.min(1, dt * 7); const s = (e.low ? .75 : 1.15) * Math.min(1, e.open * 1.3), t = X.now(); e.g.visible = s > .03; if (!e.g.visible) return;
    e.g.position.copy(e.pos); e.g.position.y += Math.sin(t * 1.8) * .1; e.g.scale.setScalar(s); _w.subVectors(look, e.pos); const yaw = Math.atan2(_w.x, _w.z); let d = yaw - e.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); e.yaw += d * Math.min(1, dt * 9); e.g.rotation.set(0, e.yaw, 0);
    e.ball.rotation.x = Math.max(-.6, Math.min(.8, -Math.atan2(_w.y, Math.hypot(_w.x, _w.z)))); const bl = Math.pow(Math.max(0, Math.sin(t * 1.7)), 60); for (const { l, s: q } of e.lids) l.rotation.x = -q * (.08 + e.open * .72 * (1 - bl)); e.ring.rotation.set(t * .9, t * 1.3, 0); e.halo.material.opacity = .4 + Math.sin(t * 9) * .1;
  }
  function beam(a, b) { X.tracer(a.clone(), b.clone(), RED, 900, .07); X.tracer(a.clone(), b.clone(), 0xffe0e6, 900, .022); X.burst(b, 9, null, 5, RED, .35); }
  function tick(dt) {
    const w = X.cur(), tg = seeds.length || arcs.length || wells.length || P.on > 0 ? X.targets() : null;
    for (let i = seeds.length - 1; i >= 0; i--) { const q = seeds[i]; q.t += dt; const c = q.to.alive ? chest(q.to) : null, d = c ? c.sub(q.s.position) : null; let end = q.t > 1.6 || !c;
      if (c) { const L = d.length(); if (L < .55) { end = true; X.burst(q.s.position, 8, null, 4, RED, .3); X.damage(q.to, q.dmg, false, src('추적 포자'), q.s.position.clone(), false, true); } else { q.v.lerp(d.multiplyScalar(22 / L), Math.min(1, dt * (3 + q.t * 14))); q.s.position.addScaledVector(q.v, dt); X.spark(q.s.position, q.v.clone().multiplyScalar(-.05), RED, .22, 0); } }
      if (end) { scene.remove(q.s); seeds.splice(i, 1); } }
    for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.t += dt; const st = 27 * dt, h = X.ray(a.g.position, a.d, st + .3); a.g.position.addScaledVector(a.d, st); a.g.scale.setScalar(1 + a.t * 1.6); X.spark(a.g.position.clone().add(new V3(rand(-.8, .8), rand(-.2, .2), rand(-.8, .8))), new V3(0, .4, 0), RED, .3, 0);
      for (const b of tg) if (b.alive && !a.hit.has(b) && a.hit.size < 9) { const c = chest(b); if (Math.hypot(c.x - a.g.position.x, c.z - a.g.position.z) < 1.35 + a.t * 1.2 && Math.abs(c.y - a.g.position.y) < 1.7) { a.hit.add(b); X.damage(b, a.dmg, false, src('붉은 참격'), c, false, true); X.burst(c, 10, null, 5, RED, .35); } }
      if (h || a.t > .62) { if (h) X.burst(h.p, 14, h.n, 5, RED, .35); scene.remove(a.g); arcs.splice(i, 1); } }
    for (let i = wells.length - 1; i >= 0; i--) { const q = wells[i]; q.t += dt; const k = q.t / .55;
      for (let n = 0; n < 4; n++) { const a = rand(0, 6.28), r = q.r * (1 - k * .5); X.spark(q.p.clone().add(new V3(Math.cos(a) * r, rand(-.4, 1), Math.sin(a) * r)), new V3(-Math.cos(a) * r * 4, 0, -Math.sin(a) * r * 4), RED, .22, 0); }
      for (const b of tg) if (b.alive && !b.bossKind && !b.net) { const dx = q.p.x - b.pos.x, dz = q.p.z - b.pos.z, d = Math.hypot(dx, dz); if (d < q.r && d > .8 && Math.abs(b.pos.y + .8 - q.p.y) < 2.6) { const f = 34 * dt / d; b.vel.x += dx * f; b.vel.z += dz * f; } }
      if (k >= 1) { wells.splice(i, 1); X.burst(q.p, 46, null, 11, RED, .6); X.puff(q.p, new V3(), .5, q.r * 1.5, .4, .8, RED, true, TX.ring); X.flash(q.p, RED, 22, .25, 14); S.boom(q.p, .6); X.blast(tg.filter(b => b.alive && b.pos.distanceTo(q.p) < q.r), q.dmg, src('연쇄 폭발'), q.p); } }
    if (P.on > 0) {
      P.on -= dt; if (!player.alive || !has()) P.on = 0; place(eye, Math.min(1, dt * 3)); if (X.isAwk(w) && w.type !== 'util' && w.ammo < w.mag) { w.ammo = w.mag; X.ammoUI(); }
      let best = null, bs = 1e9; for (const b of tg) { if (!b.alive || b.prot > 0) continue; const d = b.pos.distanceTo(eye.pos); if (d < 34 && d < bs) { _w.copy(chest(b)).sub(eye.pos); const L = _w.length(); if (X.ray(eye.pos, _w.multiplyScalar(1 / L), L - .4)) continue; bs = d; best = b; } }
      eye.at = best ? chest(best) : eye.pos.clone().add(new V3(-Math.sin(player.yaw) * 5, -1, -Math.cos(player.yaw) * 5));
      if ((beamT -= dt) <= 0) { beamT = X.story() ? .2 : .5; if (best) { const a = eye.pos.clone().add(eye.at.clone().sub(eye.pos).normalize().multiplyScalar(.9)); beam(a, eye.at); X.flash(eye.at, RED, 7, .1, 7); S.zap ? S.zap(eye.pos) : S.click(1900, .35, .07, 0, eye.pos); X.damage(best, X.story() ? 130 : 15, false, src('붉은 눈'), eye.at.clone(), false, true); X.send({ t: 'fx', k: 'beam', a: a.toArray().map(v => +v.toFixed(1)), b: eye.at.toArray().map(v => +v.toFixed(1)) }); } }
      if (P.on <= 0) { P.on = 0; S.whoosh && S.whoosh(null, .8); }
    }
    if (eye && (P.on > 0 || eye.open > .02)) eyeTick(eye, P.on > 0, eye.at || player.pos, dt); else if (eye) eye.g.visible = false;
    for (let i = ghosts.length - 1; i >= 0; i--) { const e = ghosts[i]; e.t -= dt; eyeTick(e, e.t > 0, e.at || player.pos, dt); if (e.t < -1) { scene.remove(e.g); ghosts.splice(i, 1); } }
    const show = X.fighting() && has(), s = !show ? '' : P.on > 0 ? 'o' + Math.ceil(P.on / len * 40) : 'g' + Math.floor(P.g * 40); if (s !== ui) { ui = s; el.hidden = !show; if (show) { const k = P.on > 0 ? P.on / len : P.g; el.style.setProperty('--k', (k * 360).toFixed(0) + 'deg'); el.className = P.on > 0 ? 'on' : P.g >= 1 ? 'full' : ''; } }
    if (show && !eye) { eye = makeEye(); try { eye.g.visible = true; renderer.compile(eye.g, camera, scene); eye.g.visible = false; } catch (e) { } }
  }
  function net(m) { const ok = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite); if (m.k === 'eye' && ok(m.p)) { const e = makeEye(); e.pos.set(...m.p); e.t = Math.min(12, +m.d || 6); ghosts.push(e); if (ghosts.length > 4) scene.remove(ghosts.shift().g); S.roar && S.roar(e.pos, 1.6); } else if (m.k === 'beam' && ok(m.a) && ok(m.b)) { const a = new V3(...m.a), b = new V3(...m.b); beam(a, b); for (const e of ghosts) if (e.pos.distanceTo(a) < 6) { e.pos.lerp(a, .5); e.at = b; } } }
  function reset(full) { for (const q of seeds) scene.remove(q.s); for (const a of arcs) scene.remove(a.g); for (const e of ghosts) scene.remove(e.g); seeds.length = arcs.length = wells.length = ghosts.length = 0; P.on = 0; if (eye) { eye.open = 0; eye.g.visible = false; } if (full) { P.g = 0; told = false; } }
  return { P, onHit, onSwing, onBlast, press, tick, net, reset };
}
