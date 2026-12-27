// Everyone in the game, built from chunky blocks: people, soldiers, the infected and the bosses. Each body part is one
// small merged mesh, on the rig main.js animates (hips, legs + knees, torso, head, arms placed every frame).
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3, C = new THREE.Color();
const rng = s => () => { s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); return ((s ^ s >>> 14) >>> 0) / 4294967296; };
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// a list of blocks -> one geometry. Block: w,h,d, colour, x,y,z, { c: bevel, g: glow 0..1, r: [rx,ry,rz] }
function mesh(list, unitY) {
  const P = [], N = [], K = [], a = new V3(), b = new V3(), n = new V3();
  for (const [w, h, d, col, x = 0, y = 0, z = 0, o = {}] of list) {
    const H = [w / 2, h / 2, d / 2], c = Math.min(o.c ?? .014, H[0] * .45, H[1] * .45, H[2] * .45), eu = o.r && new THREE.Euler(...o.r); C.set(col);
    const v = (s, ax) => { const q = [0, 1, 2].map(i => s[i] * (i === ax ? H[i] : H[i] - c)); return new V3(...q); };
    const poly = ps => { a.subVectors(ps[1], ps[0]); b.subVectors(ps[2], ps[0]); n.crossVectors(a, b).normalize(); const m = ps.reduce((t, p) => t.add(p), new V3()); if (n.dot(m) < 0) { ps.reverse(); n.negate(); } const nn = n.clone(); if (eu) nn.applyEuler(eu); const q = ps.map(p => { const r = p.clone(); if (eu) r.applyEuler(eu); return r; }); for (let i = 1; i + 1 < q.length; i++) for (const p of [q[0], q[i], q[i + 1]]) { P.push(p.x + x, p.y + y, p.z + z); N.push(nn.x, nn.y, nn.z); K.push(C.r, C.g, C.b, o.g || 0); } };
    for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, w2 = (ax + 2) % 3; for (const s of [-1, 1]) poly([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => { const g = []; g[ax] = s; g[u] = p; g[w2] = q; return v(g, ax); }));
      if (c > .004) for (const p of [-1, 1]) for (const q of [-1, 1]) { const at = (e, k) => { const g = []; g[ax] = e; g[u] = p; g[w2] = q; return v(g, k); }; poly([at(1, u), at(-1, u), at(-1, w2), at(1, w2)]); } }
    if (c > .004) for (let i = 0; i < 8; i++) { const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]; poly([0, 1, 2].map(k => v(s, k))); }
  }
  if (unitY) for (let i = 1; i < P.length; i += 3) P[i] /= unitY; // arms are one unit long in the rig, then stretched to fit
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 4)); g.computeBoundingSphere(); return g;
}

function face(L, Z, boss, seed, s = 1, X = 0, Y = 0, F = -.176) { // front of the head is -z
  const q = (w, h, col, x, y, o) => L.push([w * s, h * s, .012 * s, col, X + x * s, Y + y * s, F, { c: 0, ...o }]);
  if (!Z) { for (const e of [-1, 1]) { q(.045, .075, 0x1b1d22, e * .075, .03); q(.016, .022, 0xffffff, e * .075 + .01, .05, { r: [0, 0, 0] }); L[L.length - 1][6] -= .004; } q(.1, .02, 0x7a3b30, 0, -.075); return; }
  const eye = boss ? 0xff3a1c : 0xe8ff4a;
  q(.085, .07, 0x12160f, -.078, .03); q(.085, .07, 0x12160f, .078, .03);
  q(.05, .04, eye, -.078, .03, { g: 1 }); L[L.length - 1][6] -= .004; q(seed % 2 ? .03 : .05, .04, eye, .078, .026, { g: 1 }); L[L.length - 1][6] -= .004;
  q(.19, .07, 0x2a0d0c, 0, -.085); for (let i = 0; i < 4; i++) { q(.026, .028, 0xe9e2c4, -.066 + i * .044, i % 2 ? -.105 : -.066); L[L.length - 1][6] -= .004; }
}

function make(s, team) {
  const f = s.fit, Z = !!s.z, R = rng((s.seed || 1) * 7919 + 13), big = (s.bulk || 1) > 1.15, fus = s.boss === 'fusion', thin = s.boss === 'coach', arm = !!f.armor, G = {};
  const W = big ? 1.26 : 1, skin = Z ? mix(s.skin ?? 0x9aa48a, 0x5f9a3c, .55) : s.skin ?? 0xe3bc96, skinD = mix(skin, 0x1d2a12, .4), grim = c => Z ? mix(c, 0x2a2c20, .28) : c;
  const top = arm ? team : grim(f.top), pants = grim(f.pants ?? f.skirt ?? 0x333333), shoe = grim(f.shoe ?? 0x222222), hair = f.hair ?? 0x15110e, legC = f.skirt != null ? skin : pants, shinC = f.skirt != null ? grim(f.sock ?? 0xe8e8ea) : pants, GEAR = 0x2b3038, POD = 0xa6ff2e;
  const tw = .47 * W, td = .25 * W, aw = .19 * (big ? 1.25 : thin ? .8 : 1), lw = .222 * (big ? 1.2 : 1);
  // rot growths: little glowing cubes
  const pods = (L, n, at) => { if (Z) for (let i = 0; i < n; i++) { const [x, y, z] = at(), k = .035 + R() * .05; L.push([k * 1.5, k * 1.5, k * 1.5, 0x4c6a22, x, y, z, { r: [R(), R(), R()] }], [k, k, k, POD, x * 1.08, y + k * .5, z * 1.1, { g: .9, r: [R(), R(), R()], c: .004 }]); } };
  { const L = [[tw - .01, .14, td - .01, f.skirt != null ? grim(f.skirt) : pants, 0, .0, 0]];
    if (f.skirt != null) L.push([tw + .03, .2, td + .07, grim(f.skirt), 0, -.1, 0]); else L.push([tw + .008, .045, td + .008, arm ? GEAR : 0x1c1814, 0, .055, 0, { c: .006 }], [.07, .05, .02, arm ? 0xd8dde4 : 0xb9a25a, 0, .055, -td / 2 - .008, { c: .004 }]);
    if (arm) for (const q of [-1, 1]) L.push([.07, .12, .1, GEAR, q * tw / 2, .0, 0]);
    G.hips = mesh(L); }
  for (const [q, k] of [[1, 'R'], [-1, 'L']]) {
    const L = [[lw, .44, lw + .005, legC, 0, -.19, 0]], S = [[lw - .006, .4, lw, shinC, 0, -.2, 0], [lw + .012, .11, lw + .08, shoe, 0, -.443, -.035], [lw + .018, .03, lw + .088, arm ? 0x15171b : 0xe6e2d8, 0, -.483, -.035, { c: .006 }]];
    if (arm) { S.push([lw * .8, .13, .035, team, 0, -.04, -lw / 2 - .008]); L.push([.045, .14, .12, GEAR, q * (lw / 2 + .01), -.18, 0]); }
    if (Z && f.skirt == null && R() < .75) S.push([lw + .002, .15, lw + .008, skin, 0, -.3, 0]);
    if (Z) L.push([lw * .5, .1, .012, skinD, q * .03, -.18 - R() * .1, -lw / 2 - .004, { c: 0 }]);
    if (big) pods(L, 1, () => [q * lw * .5, -.1 - R() * .2, .03]);
    G['thigh' + k] = mesh(L); G['shin' + k] = mesh(S);
  }
  { const h = .5, y0 = .235, F = -td / 2 - .005, L = [[tw, h, td, top, 0, y0, 0]], fl = (w, hh, c, x, y, z = 0, o) => L.push([w, hh, .014, c, x, y, F - z, { c: 0, ...o }]);
    if (f.shirt != null && f.shirt !== f.top) { fl(.14, .3, grim(f.shirt), 0, .33); fl(.03, .3, mix(top, 0x000000, .3), -.085, .33, .002); fl(.03, .3, mix(top, 0x000000, .3), .085, .33, .002); }
    if (f.tie != null) { fl(.045, .22, f.tie, 0, .34, .008); fl(.065, .045, f.tie, 0, .455, .01); }
    if (f.stripe != null) for (const q of [-1, 1]) L.push([.035, h + .004, td + .012, grim(f.stripe), q * (tw / 2 - .05), y0, 0, { c: 0 }]);
    if (f.apron != null) { fl(tw * .74, .42, grim(f.apron), 0, .19); fl(.16, .08, mix(f.apron, 0x888888, .3), 0, .1, .006); }
    if (f.hood) { L.push([tw * .8, .11, .12, mix(top, 0xffffff, .08), 0, .47, td / 2 + .02]); fl(.02, .14, 0xeeeeee, -.05, .4); fl(.02, .14, 0xeeeeee, .05, .4); fl(.26, .1, mix(top, 0x000000, .25), 0, .12); }
    if (f.badge) { fl(.07, .08, 0xe0b84a, -.12, .38); L.push([tw + .01, .05, td + .01, 0x111111, 0, .02, 0, { c: .006 }]); }
    if (arm) { L.push([tw * .8, .3, .05, GEAR, 0, .3, F - .012], [tw * .8, .34, .1, GEAR, 0, .28, td / 2 + .04]); fl(.1, .035, team, -.1, .39, .036); for (const x of [-.11, 0, .11]) L.push([.085, .1, .045, mix(GEAR, 0xffffff, .12), x, .2, F - .045]); L.push([.05, .12, .05, team, .12, .4, td / 2 + .09]); }
    if (Z) { const x = R() < .5 ? -1 : 1; fl(.13, .15, skin, x * .1, .14, .012); fl(.09, .02, skinD, x * .1, .17, .02); fl(.09, .02, skinD, x * .1, .12, .02); fl(.12, .08, 0x5a1512, -x * .1, .36, .012); L.push([.16, .2, .014, skin, -x * .08, .25, td / 2 + .005, { c: 0 }]);
      pods(L, big ? 5 : 2, () => [(R() < .5 ? -1 : 1) * tw * (.3 + R() * .22), .34 + R() * .16, (R() - .3) * td * .9]); for (let i = 0; i < (big ? 4 : 2); i++) L.push([.05, .05, .1, 0xcdbf90, 0, .12 + i * .1, td / 2 + .03, { r: [.6, 0, 0] }]); }
    if (big && Z && !fus) L.push([.24, .24, .26, mix(skin, top, .3), (R() < .5 ? -1 : 1) * tw * .42, .47, .02, { r: [0, .2, .25] }]);
    L.push([.15, .06, .15, skin, 0, .49, 0, { c: .004 }]); G.torso = mesh(L); }
  { const L = [[.34, .33, .34, arm ? team : skin, 0, .025, 0, { c: .03 }]], H = (w, h, d, x, y, z) => L.push([w, h, d, hair, x, y, z]);
    if (arm) { L.push([.3, .13, .04, 0x14181d, 0, .035, -.17], [.27, .075, .02, 0x7ff9ff, 0, .04, -.187, { g: .9, c: .005 }], [.36, .05, .36, GEAR, 0, -.075, 0], [.06, .035, .36, GEAR, 0, .2, 0]); for (const q of [-1, 1]) L.push([.04, .12, .12, GEAR, q * .18, .02, 0]); }
    else {
      face(L, Z, !!s.boss, s.seed | 0); const st = f.style;
      if (Z) { L.push([.08, .06, .012, skinD, .11, -.03, -.172, { c: 0 }], [.012, .12, .1, 0x5a1512, .172, 0, .03, { c: 0 }]); pods(L, big ? 3 : 1, () => [(R() < .5 ? -1 : 1) * .16, .05 + R() * .14, .02 + R() * .12]); }
      if (f.glasses) { for (const q of [-1, 1]) L.push([.11, .02, .014, 0x15171a, q * .075, .075, -.184, { c: 0 }], [.11, .02, .014, 0x15171a, q * .075, -.015, -.184, { c: 0 }], [.014, .1, .014, 0x15171a, q * .125, .03, -.184, { c: 0 }], [.014, .1, .014, 0x15171a, q * .025, .03, -.184, { c: 0 }]); }
      if (st === 'cap') L.push([.36, .1, .36, 0xf2f2ee, 0, .2, 0], [.3, .13, .3, 0xffffff, 0, .29, 0]);
      else if (st !== 'bald') {
        H(.37, .09, .37, 0, .19, .005); H(.37, .2, .09, 0, .08, .145); for (const q of [-1, 1]) H(.025, .11, .2, q * .176, .1, .06);
        if (Z) H(.12, .06, .03, -.1, .13, -.18); else H(.3, .055, .03, -.02, .14, -.18);
        if (st === 'messy') for (let i = 0; i < 6; i++) L.push([.09, .08, .09, hair, (R() - .5) * .28, .24, (R() - .5) * .28, { r: [R(), R(), R()] }]);
        if (st === 'pony') { H(.09, .09, .07, 0, .12, .215); H(.1, .26, .08, 0, -.03, .245); for (const q of [-1, 1]) H(.03, .2, .06, q * .176, .0, -.12); L.push([.1, .03, .08, 0xd8435a, 0, .1, .24, { c: .005 }]); }
        if (st === 'bob') { H(.37, .26, .08, 0, -.03, .15); for (const q of [-1, 1]) H(.04, .26, .28, q * .178, -.01, .03); }
      } else if (Z) L.push([.2, .02, .16, skinD, 0, .19, .02, { c: .005 }]);
    }
    if (s.boss === 'coach') L.push([.38, .035, .38, 0xd02a2a, 0, .13, 0, { c: .006 }]); if (s.boss === 'pe') L.push([.36, .07, .36, 0x1a1a1a, 0, .2, 0], [.3, .02, .14, 0x1a1a1a, 0, .175, -.22, { c: .005 }]);
    G.head = mesh(L); }
  for (const [q, k] of [[1, 'R'], [-1, 'L']]) { // arm and hand are one straight block with a bend in the middle
    const short = f.sleeves === 'short' || f.apron != null || Z && R() < .6, U = [[aw, .37, aw, top, 0, .13, 0]], O = [[aw - .004, .33, aw - .004, short ? skin : top, 0, .165, 0]];
    if (f.stripe != null) U.push([.012, .36, .04, grim(f.stripe), q * (aw / 2 + .003), .13, 0, { c: 0 }]);
    if (arm) { U.push([aw + .03, .11, aw + .03, GEAR, 0, .03, 0]); O.push([aw + .014, .13, aw + .014, GEAR, 0, .14, 0]); }
    if (Z) { U.push([aw + .004, .05, aw + .004, short ? skin : mix(top, 0x000000, .25), 0, .26, 0, { c: 0 }]); pods(big ? O : U, 1, () => [q * aw * .5, .1 + R() * .1, .02]); }
    G['up' + k] = mesh(U, .3); G['fo' + k] = mesh(O, .3);
    const hc = arm ? 0x1d2126 : skin, H = [[aw - .002, .15, aw - .002, hc, 0, 0, 0]]; if (Z) for (let i = 0; i < 3; i++) H.push([.03, .03, thin || fus ? .17 : .09, 0x24261a, (i - 1) * aw * .33, -.02, -aw / 2 - .03, { r: [-.25, 0, 0], c: .004 }]);
    G['hand' + k] = mesh(H);
  }
  if (fus) { // a heap of bodies: blocks piled round an opening for the heart, faces in some of them
    const cs = [f.top, 0x1f2a44, 0x2a4a8a, 0x6f747d, 0xc4ad84].map(grim), L = [[.72, .52, .3, mix(skin, 0x3a1512, .25), 0, 1.1, .18], [.24, .5, .34, cs[0], .33, 1.12, -.02], [.24, .5, .34, cs[1], -.33, 1.12, -.02], [.62, .22, .42, cs[2], 0, 1.42, .06], [.56, .2, .4, cs[3], 0, .8, .04], [.38, .34, .02, 0x3a0c0a, 0, 1.12, -.02, { c: 0 }]];
    for (let i = 0; i < 16; i++) { const a = R() * 6.28, c = Math.cos(a), z = Math.sin(a), y = .78 + R() * .74, k = .13 + R() * .13; if (Math.abs(c) < .6 && z < 0 && Math.abs(y - 1.12) < .3) continue; L.push([k, k, k, R() < .55 ? skin : cs[i % 5], c * .42, y, .08 + z * .26, { r: [R(), R(), R()] }]); }
    [[.33, 1.36, -.2, .26, 3], [-.34, 1.22, -.21, .24, 4], [.17, .8, -.2, .23, 5], [-.17, .76, -.19, .21, 6]].forEach(([x, y, z, k, sd]) => { L.push([k, k, k, skin, x, y, z, { c: .02 }]); face(L, true, true, sd, k / .34, x, y, z - k / 2 - .004); });
    pods(L, 12, () => { const a = R() * 3.1; return [Math.cos(a) * .46, .8 + R() * .7, .12 + Math.sin(a) * .26]; }); G.mass = mesh(L);
  }
  return G;
}

const DONE = new Map();
function body(s, team) { const k = JSON.stringify(s) + (s.fit.armor ? team : ''); let g = DONE.get(k); if (!g) DONE.set(k, g = make(s, team)); return g; }
// builds a few figures at a time while you are in the lobby, so starting a match never waits for them
export function preblock(specs, team = 0xffffff) { const q = specs.slice(), step = () => { const s = q.shift(); if (s) { body(s, team); setTimeout(step, 40); } }; step(); }
function mat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0 });
  // vertex alpha = how much that block glows by itself; the soft fill keeps figures readable in dark corridors
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * ( vColor.a * 1.3 + .07 );'); };
  m.customProgramCacheKey = () => 'block1'; return m;
}
const nothing = new THREE.BufferGeometry(); nothing.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
export function buildBlocks(s, team) {
  const G = body(s, team), m = mat(), g = new THREE.Group(), parts = [], big = (s.bulk || 1) > 1.15;
  const grp = (p, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); p.add(o); return o; }, put = (p, k, sh = true) => { const o = new THREE.Mesh(G[k], m); o.castShadow = sh; o.receiveShadow = true; p.add(o); if (sh) parts.push(o); return o; };
  const hips = grp(g, 0, .95, 0); put(hips, 'hips'); const mass = G.mass ? put(g, 'mass') : null, legs = [], knees = [];
  for (const q of [-1, 1]) { const L = q > 0 ? 'R' : 'L', hip = grp(g, q * (big ? .145 : .116), .9, 0); put(hip, 'thigh' + L); const knee = grp(hip, 0, -.4, 0); put(knee, 'shin' + L); legs.push(hip); knees.push(knee); }
  const torso = grp(g, 0, 1, 0); put(torso, 'torso'); const head = grp(g, 0, 1.62, 0); put(head, 'head'); const arms = grp(g, 0, 1.38, 0), shx = big ? .41 : .325;
  const arm = q => { const L = q > 0 ? 'R' : 'L', e = () => { const o = new THREE.Mesh(nothing, m); o.visible = false; arms.add(o); return o; }, hand = grp(arms, 0, 0, 0); put(hand, 'hand' + L, false); return { up: put(arms, 'up' + L), fo: put(arms, 'fo' + L), el: e(), pad: e(), hand, sh: new V3(q * shx, .03, 0) }; };
  const armR = arm(1), armL = arm(-1); let lod = 0;
  return { g, legs, knees, head, torso, arms, armR, armL, mats: [m], visor: null, human: true, G, mat: m, mass, setLod(n) { if (n === lod) return; lod = n; for (const p of parts) p.castShadow = n < 2; } };
}
