// How bodies move. Every foot is planted on a spot in the world and stays there until its step is over, so nobody skates;
// the hips ride over the planted leg, the shoulders counter-turn, and weight carries into starts, stops, jumps and landings.
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, ss = (a, b, v) => sm((v - a) / (b - a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const L1 = .4, L2 = .42, HIP = .9, ANK = .08, HX = .105, TOE = .15;

function state(b) {
  const f = () => ({ p: new V3(), from: new V3(), s: -1, yaw: 0, y0: 0, x: 0, y: ANK, z: 0, pitch: 0 });
  return { ph: 0, f: [f(), f()], fresh: true, spd: 0, vx: 0, vz: 0, ax: 0, az: 0, lx: 0, lz: 0, drop: 0, dv: 0, air: 0, wasAir: false, vy: 0, fp: 0, fpv: 0, fr: 0, frv: 0, hp: b.hp, look: 0, lookT: 0, lookG: 0, r: 0, hipX: 0, tw: 0, cy: 1, sy: 0, px: 0, pz: 0, moving: false, slide: 0 };
}
// one leg: put the ankle at (x, y, z) in body space, knee bending forward, foot pitched by `pitch` against the ground
export function leg(b, i, x, y, z, pitch = 0, turn = 0) {
  const g = b.legs[i], k = b.knees[i], h = g.position; let dx = x - h.x, dy = y - h.y, dz = z - h.z, L = Math.hypot(dx, dy, dz); const M = L1 + L2 - .004;
  if (L > M) { const q = M / L; dx *= q; dy *= q; dz *= q; L = M; } if (L < .2) { dy -= .2 - L; L = Math.hypot(dx, dy, dz); }
  const a = Math.acos(clamp((L1 * L1 + L * L - L2 * L2) / (2 * L1 * L), -1, 1)), kn = PI - Math.acos(clamp((L1 * L1 + L2 * L2 - L * L) / (2 * L1 * L2), -1, 1)), dn = Math.sqrt(dx * dx + dy * dy), ax = Math.atan2(-dz, dn) + a;
  g.rotation.set(ax, 0, dy < 0 ? Math.atan2(dx, -dy) : 0); k.rotation.x = -kn; if (b.feet) b.feet[i].rotation.set(clamp(pitch - (ax - kn), -1.1, .8), turn, 0);
}
// lower or shift the hips; everything above follows
export function pelvis(b, drop, x = 0, z = 0, yaw = 0, roll = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), W = b.hipW || HX; b.hips.position.set(x, .95 - drop, z); b.hips.rotation.set(0, yaw, roll);
  for (const i of [0, 1]) { const q = i ? W : -W; b.legs[i].position.set(x + q * c, HIP - drop + q * roll, z - q * s); }
  b.torso.position.set(x, 1 - drop, z);
}
const W3 = new V3();
export function move(b, dt, o) {
  const m = b.mo || (b.mo = state(b)), S = b.g.scale.y || 1, fz = b.gait || 0, armed = o.armed, cy = Math.cos(b.yaw), sy = Math.sin(b.yaw); dt = Math.max(dt, 1e-4);
  if (Math.abs(b.pos.x - m.px) + Math.abs(b.pos.z - m.pz) > 1.6) m.fresh = true; m.px = b.pos.x; m.pz = b.pos.z;
  // --- how the body is really moving, and the push behind it
  const k = 1 - Math.exp(-14 * dt), ovx = m.vx, ovz = m.vz; if (m.fresh) { m.vx = b.vel.x; m.vz = b.vel.z; } else { m.vx += (b.vel.x - m.vx) * k; m.vz += (b.vel.z - m.vz) * k; }
  m.ax = damp(m.ax, m.fresh ? 0 : clamp((m.vx - ovx) / dt, -40, 40), 9, dt); m.az = damp(m.az, m.fresh ? 0 : clamp((m.vz - ovz) / dt, -40, 40), 9, dt);
  const spd = Math.hypot(m.vx, m.vz) / S, loc = (x, z) => [x * cy - z * sy, x * sy + z * cy], [lvx, lvz] = loc(m.vx, m.vz), [lax, laz] = loc(m.ax, m.az), ground = b.onGround;
  const r = m.r = ss(2.3, 5, spd), fast = ss(6, 9.5, spd), nd = spd > .01 ? 1 / (spd * S) : 0, dx = lvx * nd, dz = lvz * nd, side = Math.abs(dx), back = Math.max(0, dz);
  // --- in the air / landing
  if (!ground) { m.air = damp(m.air, 1, 12, dt); m.vy = b.vel.y; m.wasAir = true; } else { if (m.wasAir) { m.wasAir = false; m.dv += clamp(-m.vy, 0, 14) * .26; for (const f of m.f) { f.s = -1; plant(f, f.x, f.z); } } m.air = damp(m.air, 0, 18, dt); }
  m.dv += (-190 * m.drop - 19 * m.dv) * dt; m.drop = clamp(m.drop + m.dv * dt, -.05, .4);
  // --- flinch when hurt
  if (b.hp < m.hp - .5) { const q = clamp((m.hp - b.hp) / 40, .25, 1) * (b.heavy || 1); m.fpv += (Math.random() < .3 ? -2.2 : 3.4) * q; m.frv += (Math.random() - .5) * 8 * q; } m.hp = b.hp;
  m.fpv += (-150 * m.fp - 15 * m.fpv) * dt; m.fp += m.fpv * dt; m.frv += (-150 * m.fr - 15 * m.frv) * dt; m.fr += m.frv * dt;
  // --- gait clock: longer strides and shorter ground contact the faster you go
  const W = (b.hipW || HX) * lerp(1.15, .55, r) * (b.wide || 1);
  let stride = Math.min(.75 + .48 * spd, 4.3) * (1 - .24 * side * r - .22 * back) * (fz ? .86 : 1), duty = Math.min(lerp(.62, .34, r), .98 / stride); const travel = stride * duty, ahead = travel * lerp(.5, .4, r);
  const moving = ground && spd > .4;
  function plant(f, x, z) { f.p.set(b.pos.x + (x * cy + z * sy) * S, b.pos.y, b.pos.z + (-x * sy + z * cy) * S); f.yaw = b.yaw; }
  const local = (f, out) => { const x = (f.x - b.pos.x) / S, z = (f.z - b.pos.z) / S; out.x = x * cy - z * sy; out.z = x * sy + z * cy; out.y = clamp((f.y - b.pos.y) / S, -.3, .35); return out; };
  if (moving && !m.moving) { // first step with the leg that is behind
    const q = m.f.map(f => { local(f.p, W3); return W3.x * dx + W3.z * dz; }); m.ph = q[0] < q[1] ? duty : (duty + .5) % 1; }
  m.moving = moving;
  if (moving) m.ph = (m.ph + spd / stride * dt) % 1;
  // where feet rest when standing: squared and loose, or bladed behind a gun
  const st = armed ? [[-.13, -.13, .05], [.15, .15, -.5]] : [[-.115, .02, .12], [.12, -.03, -.16]];
  if (b.wide) for (const q of st) q[0] *= b.wide;
  let lead = 0;
  for (const i of [0, 1]) {
    const f = m.f[i], q = i ? W : -W, slow = i && fz === 1; if (m.fresh) { plant(f, st[i][0], st[i][1]); f.s = -1; }
    let p = (m.ph + i * .5) % 1, lift = 0, pitch = 0, lx, lz, ly = 0;
    if (moving) {
      if (p < duty) { if (f.s >= 0) { plant(f, f.x, f.z); f.s = -1; } }
      else { if (f.s < 0) f.from.copy(f.p); f.s = (p - duty) / (1 - duty); }
      if (f.s < 0) { local(f.p, W3); lx = W3.x; lz = W3.z; ly = W3.y; const u = p / duty; pitch = -ss(.52, 1, u) * lerp(.5, .75, r) + (1 - ss(0, .18, u)) * lerp(.26, .06, r) * (1 - back - side * .7); }
      else {
        const s = f.s, tx = q + dx * ahead, tz = dz * ahead; local(f.from, W3); // glide from lift-off to the next footfall
        const e = sm(Math.pow(s, .92)), ox = W3.x, oz = W3.z, carry = s * (1 - duty) * stride; // take-off point as it was at lift-off, relative to the hips
        lx = lerp(ox + dx * carry, tx, e) + (i ? 1 : -1) * .02 * Math.sin(PI * s); lz = lerp(oz + dz * carry, tz, e) ; ly = W3.y * (1 - e);
        const base = lerp(.075, .4, clamp((spd - 1.4) / 6, 0, 1)) * (1 - .45 * back - .3 * side) * (fz ? .6 : 1) * (slow ? .3 : 1);
        lift = base * Math.sin(PI * Math.pow(s, lerp(.9, .72, r))); pitch = lerp(-lerp(.5, 1.15, r) * (1 - back), lerp(.26, .06, r) * (1 - back - side * .7), ss(.05, .85, s)); if (slow) pitch = -.5 * (1 - ss(.7, 1, s));
      }
    } else {
      const hx = st[i][0], hz = st[i][1], hy = st[i][2]; local(f.p, W3); const other = m.f[1 - i];
      if (f.s < 0) { // standing: step again only when the body has turned or drifted away from the foot
        const er = Math.hypot(W3.x - hx, W3.z - hz), ey = Math.abs(wrap(f.yaw - b.yaw)); if (ground && (er > .17 || ey > .6) && other.s < 0) { f.from.copy(f.p); f.s = 0; } lx = W3.x; lz = W3.z; ly = W3.y;
      }
      if (f.s >= 0) { f.s += dt / .24; const e = sm(f.s); local(f.from, W3); lx = lerp(W3.x, hx, e); lz = lerp(W3.z, hz, e); ly = W3.y * (1 - e); lift = .075 * Math.sin(PI * clamp(f.s, 0, 1)); pitch = -.35 * Math.sin(PI * clamp(f.s * 1.2, 0, 1)); if (f.s >= 1) { f.s = -1; plant(f, hx, hz); lx = hx; lz = hz; ly = 0; lift = 0; pitch = 0; } }
    }
    f.x = lx; f.z = lz; f.y = ANK + ly + lift; f.pitch = pitch; lead += (i ? -1 : 1) * (lx * dx + lz * dz);
  }
  m.fresh = false;
  // --- hips: low over a planted leg when running, high when walking; they sway over the leg that carries you
  const c2 = Math.cos(TAU * 2 * (m.ph - duty * .45)), c1 = Math.cos(TAU * (m.ph - duty * .45)), mv = clamp(spd / 1.2, 0, 1) * (1 - m.air), t = o.now;
  const idle = 1 - mv, sd = (b.seed || 0) * 7.3, shift = Math.sin(t * .37 + sd) + .5 * Math.sin(t * .83 + sd * 2), breathe = Math.sin(t * 1.75 + sd);
  let drop = m.drop + (armed ? .045 : .012) * idle + mv * (lerp(.03 - .016 * c2, .075 + .032 * c2, r) + fast * .02) + clamp(-(lax * lvx + laz * lvz) * .004, 0, .1) - breathe * .0025 * idle;
  if (fz) drop += .05 + (fz === 1 ? .035 * Math.max(0, -c1) * mv : 0);
  const pyaw = clamp(-lead * .3, -.26, .26) * mv + (armed ? -.22 * idle : 0), swayX = -c1 * .024 * mv * (1 - .5 * r) * (b.wide || 1) + shift * (armed ? .008 : .022) * idle, roll = c1 * .05 * mv * (1 - .3 * r) - shift * (armed ? .01 : .035) * idle;
  // --- slide: one leg out, the other folded under
  m.slide = damp(m.slide, b.sliding ? 1 : 0, 11, dt); const sl = m.slide;
  pelvis(b, clamp(drop + sl * .52 + m.air * .02, -.03, .6), swayX, sl * .12, pyaw, roll);
  // --- legs
  const up = clamp(b.vel.y / 6, -1, 1), A = m.air;
  for (const i of [0, 1]) {
    const f = m.f[i], bend = Math.sin(clamp(-f.pitch, 0, 1.2)); let x = f.x, y = f.y + (f.s < 0 ? TOE * bend * .75 : 0), z = f.z - (f.s < 0 ? TOE * (1 - Math.cos(f.pitch)) : 0), pt = f.pitch;
    if (A > .01) { const fr = i === 0, ax = (i ? 1 : -1) * .12, ay = fr ? lerp(.2, .42, up * .5 + .5) : lerp(.12, .16, up * .5 + .5), az = fr ? -.24 : lerp(.05, .34, up * .5 + .5); x = lerp(x, ax, A); y = lerp(y, ay, A); z = lerp(z, az, A); pt = lerp(pt, fr ? -.25 : -.8, A); }
    if (sl > .01) { x = lerp(x, i ? .16 : -.1, sl); y = lerp(y, i ? .1 : .09, sl); z = lerp(z, i ? -.18 : -.7, sl); pt = lerp(pt, i ? -.2 : .5, sl); }
    leg(b, i, x, y, z, pt, !moving && !A ? st[i][2] * .8 : 0);
  }
  // --- trunk: leans into the way it accelerates, leans on speed, counter-turns against the hips, breathes
  m.lx = damp(m.lx, clamp(lax * .012 + lvx * .008, -.24, .24), 9, dt); m.lz = damp(m.lz, clamp(laz * .013 + lvz * lerp(.012, .024, r), -.36, .22), 9, dt);
  // turning: the eyes go first, the chest follows, the hips come last; every shot rocks the shoulder back
  const yr = m.fresh || m.oy == null ? 0 : clamp(wrap(b.yaw - m.oy) / dt, -9, 9); m.oy = b.yaw; m.yr = damp(m.yr || 0, yr, 10, dt);
  if (b.fireFlash > (m.ff || 0) + .01) { m.fpv += .9; m.frv += (Math.random() - .5) * 1.6; } m.ff = Math.max(0, b.fireFlash || 0);
  m.tw = -pyaw * (armed ? .35 : 1.05) * mv + (armed ? -.2 : 0) + clamp(m.yr * .035, -.24, .24);
  b.torso.rotation.set(m.lz - .02 * r + m.fp * .3 + (armed ? -.06 : 0) - clamp(m.drop, 0, .3) * 1.1 + breathe * .008 * idle + .45 * sl - .1 * A + .02 * c2 * mv * r, m.tw, -m.lx - roll * .75 + m.fr * .12 + clamp(m.yr * .02 * spd / 5, -.14, .14));
  // --- head: keeps level, glances about when nothing is going on
  m.lookT -= dt; if (m.lookT <= 0) { m.lookT = 1.4 + Math.random() * 3; m.lookG = Math.random() < .4 ? 0 : (Math.random() - .5) * 1.1; } m.look = damp(m.look, o.calm ? m.lookG * (.35 + .65 * idle) : 0, 4, dt);
  b.head.rotation.y = m.look + clamp(m.yr * .05, -.35, .35); b.head.rotation.z = m.fr * .2 - m.lx * .25 + (o.aiming ? -.09 : 0); if (b.head.rotation.x === m.hOut) b.head.rotation.x -= m.hAdd; m.hAdd = m.fp * .25 + breathe * .01 * idle; b.head.rotation.x += m.hAdd; m.hOut = b.head.rotation.x; // whoever steers the head sets x; this only adds to it
  // shoulders turn with the chest
  const sx = b.shX || .3, ct = Math.cos(m.tw), sn = Math.sin(m.tw), rz = b.torso.rotation.z * .6; b.armR.sh.set(sx * ct, .03 + sx * rz, -sx * sn); b.armL.sh.set(-sx * ct, .03 - sx * rz, sx * sn);
  m.lead = lead; m.mv = mv; m.fast = fast; m.breathe = breathe; m.c2 = c2; m.c1 = c1; return m;
}
// empty hands: the arm swings from the shoulder against the leg on its side; elbows fold up as you run
export function swingArm(b, i, out) { // i 0 = left
  const m = b.mo, s = i ? 1 : -1, r = m.r, ph = m.lead / .75, amp = lerp(.42, .85, r) * m.mv, a = clamp((i ? -1 : 1) * -ph, -1, .85) * amp + lerp(.02, -.1, r) + m.breathe * .012, el = lerp(.22, 1.5, r) * m.mv + .16 * (1 - m.mv) + Math.max(0, a) * .35 * m.mv, sh = (i ? b.armR : b.armL).sh, w = lerp(.1, .13, r) + m.air * .45, a2 = a + el;
  out.set(sh.x + s * (.3 * w + .3 * (w * .7 - .22 * r)), sh.y - .3 * Math.cos(a) - .3 * Math.cos(a2) + m.air * .16, sh.z - .3 * Math.sin(a) - .3 * Math.sin(a2)); return out;
}
// a body going down: the knees give, then it topples the way it was hit and settles, limbs loose
const E3 = new V3();
export function fall(b, dt, o) {
  let d = b.fallS; if (!d || b.deathT <= dt * 1.01 || d.t > b.deathT + .1) { let q = Math.random() < .6 ? 1 : -1, sd = (Math.random() - .5) * .7; const from = o.from; if (from) { const x = from.x - b.pos.x, z = from.z - b.pos.z, fw = -(x * Math.sin(b.yaw) + z * Math.cos(b.yaw)); q = fw > 0 ? 1 : -1; if (Math.random() < .2) q = -q; } d = b.fallS = { q, sd, k: .85 + Math.random() * .3, a: [Math.random(), Math.random(), Math.random(), Math.random()], yaw: (Math.random() - .5) * .8, tx: b.torso.rotation.x, legs: [0, 1].map(i => [b.legs[i].rotation.x, b.knees[i].rotation.x]) }; }
  d.t = b.deathT; const t = b.deathT * d.k, buck = ss(0, .3, t), tip0 = clamp((t - .12) / .46, 0, 1), tip = tip0 * tip0, land = t > .58 ? Math.exp(-(t - .58) * 9) * Math.sin((t - .58) * 22) * .07 : 0, lie = ss(.4, .85, t), S = b.g.scale.y;
  const drop = .34 * buck * (1 - lie * .75); pelvis(b, drop, 0, 0, d.yaw * .3 * tip, 0);
  for (const i of [0, 1]) { const L = d.legs[i], u = d.a[i]; b.legs[i].rotation.set(lerp(lerp(L[0], .75 + u * .2, buck), d.q > 0 ? .1 + u * .55 : -.05 + u * .2, lie), 0, (i ? 1 : -1) * (.06 + u * .2) * lie); b.knees[i].rotation.x = lerp(lerp(L[1], -1.35, buck), d.q > 0 ? -.15 - u * .9 : -.1 - u * .3, lie); b.feet[i].rotation.set(-.5 * lie, (i ? -1 : 1) * .5 * lie, 0); }
  b.torso.rotation.set(lerp(d.tx, d.q > 0 ? -.35 : -.5, buck) * (1 - lie * .9), d.yaw * .25 * tip, d.sd * .25 * buck);
  b.head.rotation.set(d.q > 0 ? lerp(-.45, .22, lie) * buck : lerp(-.5, .1, lie) * buck, d.yaw * lie, d.sd * .5);
  const y = lerp(0, .15, tip) + Math.abs(land); b.g.rotation.set(d.q * 1.5 * tip + d.q * -land * .4, b.yaw + d.yaw * tip, d.sd * .3 * tip); b.g.position.set(b.pos.x, b.pos.y + y * S, b.pos.z);
  const back = d.q * .45 * tip * S; b.g.position.x -= Math.sin(b.yaw) * back; b.g.position.z -= Math.cos(b.yaw) * back;
  o.attach(b); b.arms.rotation.x = 0; for (const i of [0, 1]) { const s = i ? 1 : -1, u = d.a[2 + i], a = i ? b.armR : b.armL; o.arm(a, E3.set(s * lerp(.3, .46 + u * .2, tip), lerp(-.5, .1 - u * .42, tip), lerp(-.12, d.q > 0 ? .06 : -.1, tip) + land), s); a.hand.rotation.set(0, 0, s * .6 * tip); }
  const h = b.held && b.held[b.slot]; if (h) { h.root.position.copy(b.armR.hand.position); h.root.rotation.set(0, .3, 1.4 * tip); }
}
