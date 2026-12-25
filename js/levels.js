// Multi-storey structures. A map is a grid of tiles with up to three walkable levels: slabs, rooms (walls with doors and
// windows), stairs, railings, columns and cover are generated from a small plan, always mirrored by a half turn so both
// sides of a match are the same.
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;
const hash = (...a) => { let h = 2166136261; for (const v of a) { h ^= (v | 0) + 0x9e37; h = Math.imul(h, 16777619); h ^= h >>> 13; } h = Math.imul(h ^ h >>> 15, 0x5bd1e995); return ((h ^ h >>> 14) >>> 0) / 4294967296; };
const DIR = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0], n: [0, -1], u: [0, 1], '(': [-1, 0], ')': [1, 0] };
const SWAP = { '^': 'v', v: '^', '<': '>', '>': '<', n: 'u', u: 'n', '(': ')', ')': '(' };

export function createLevels(K) {
  const { addBox, dbox, mesh, MS, mat, unscaled } = K;
  // P: { n, T, H, floor: [ , Uint8Array, Uint8Array], room: [Int16Array…], stairs: [{ l, i, j, d:[dx,dz], len }], M, seed, … }
  function raise(info, P) {
    const { n, T, H, floor, room, stairs, M } = P, O = -n * T / 2, L = floor.length, at = (i, j) => i + j * n, sd = P.seed | 0;
    const box = (x0, y0, z0, x1, y1, z1, k) => { if (x1 - x0 < .02 || z1 - z0 < .02 || y1 - y0 < .02) return; addBox((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, k); };
    const inn = (i, j) => i >= 0 && j >= 0 && i < n && j < n, has = (l, i, j) => inn(i, j) && (l === 0 || (floor[l] && floor[l][at(i, j)] > 0));
    const ground = j => 0;
    // which tiles a flight occupies, on its own level and as a hole in the one above
    const stairAt = floor.map(() => new Int16Array(n * n).fill(-1));
    stairs.forEach((s, q) => { for (let k = 0; k < s.len; k++) { const i = s.i + s.d[0] * k, j = s.j + s.d[1] * k; stairAt[s.l][at(i, j)] = q; if (floor[s.l + 1]) floor[s.l + 1][at(i, j)] = 0; } });
    // ---- slabs: greedy rectangles ----
    for (let l = 1; l < L; l++) {
      const used = new Uint8Array(n * n), f = floor[l], y = l * H;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const v = f[at(i, j)]; if (!v || used[at(i, j)]) continue; let w = 1; while (i + w < n && f[at(i + w, j)] === v && !used[at(i + w, j)]) w++;
        let d = 1; o: while (j + d < n) { for (let q = 0; q < w; q++) if (f[at(i + q, j + d)] !== v || used[at(i + q, j + d)]) break o; d++; }
        for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used[at(i + a, j + b)] = 1;
        box(O + i * T, y - .28, O + j * T, O + (i + w) * T, y, O + (j + d) * T, v === 2 && M.slab2 ? M.slab2 : M.slab);
      }
    }
    // ---- stairs: .5 m risers on a 1 m tread, landing at the foot ----
    const N = Math.round(H / .5) - 1;
    for (const s of stairs) {
      const [dx, dz] = s.d, y = s.l * H, run = s.len * T, tr = Math.min(1, (run - .2) / N), wd = s.w || Math.min(T * .8, 3.4);
      const cx = O + (s.i + .5) * T, cz = O + (s.j + .5) * T, ex = cx + dx * (run - T / 2), ez = cz + dz * (run - T / 2); // e: top edge
      for (let k = 0; k < N; k++) { const a = (N - k) * tr, b = a - tr, h = (k + 1) * (H / (N + 1)), y0 = Math.max(y, y + h - 1.15);
        const xa = ex - dx * a, xb = ex - dx * b, za = ez - dz * a, zb = ez - dz * b, hw = wd / 2;
        if (dx) box(Math.min(xa, xb), y0, cz - hw, Math.max(xa, xb), y + h, cz + hw, M.stair); else box(cx - hw, y0, Math.min(za, zb), cx + hw, y + h, Math.max(za, zb), M.stair); }
      // stringers: slim side walls carrying the flight down to its floor, with a glowing edge
      for (const sg of [-1, 1]) { const hw = wd / 2 - .06, len = N * tr, slope = Math.atan2(H, len); const m = new THREE.Mesh(new THREE.BoxGeometry(.07, .05, Math.hypot(len, H)), M.edge || MS.trim); m.position.set(ex - dx * len / 2 + (dz ? sg * hw : 0), y + H / 2 + .16, ez - dz * len / 2 + (dx ? sg * hw : 0)); m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(dx, dz); m.rotation.x = -slope; K.group.add(m); }
      if (y0gap(s)) { /* open underneath */ }
    }
    function y0gap() { return true; }
    // ---- edges: walls between regions, railings over drops ----
    const runs = new Map(); // merge equal wall boxes standing in line
    const put = (ax, line, a, b, y0, y1, th, k) => { const key = ax + '|' + line + '|' + y0.toFixed(2) + '|' + y1.toFixed(2) + '|' + th + '|' + k; (runs.get(key) || runs.set(key, []).get(key)).push([a, b]); };
    // an edge and its half-turn twin share one random number
    const eh = (l, ax, i, j, salt) => { const a = ax ? n - 1 - i : n - i, b = ax ? n - j : n - 1 - j; const k1 = i + j * 64, k2 = a + b * 64; return hash(sd, l, ax, Math.min(k1, k2), salt); };
    for (let l = 0; l < L; l++) {
      const y = l * H, edges = [];
      for (let ax = 0; ax < 2; ax++) for (let j = 0; j <= (ax ? n : n - 1); j++) for (let i = 0; i <= (ax ? n - 1 : n); i++) { // ax 0: wall plane x = i; 1: plane z = j
        const i0 = ax ? i : i - 1, j0 = ax ? j - 1 : j, A = has(l, i0, j0), B = has(l, i, j); if (!A && !B) continue;
        const ra = A ? room[l][at(i0, j0)] : -1, rb = B ? room[l][at(i, j)] : -1, sa = A ? stairAt[l][at(i0, j0)] : -1, sb = B ? stairAt[l][at(i, j)] : -1;
        // the top of a flight coming up from below must stay open
        let mouth = false; if (l > 0) for (const s of stairs) if (s.l === l - 1) { const ti = s.i + s.d[0] * s.len, tj = s.j + s.d[1] * s.len, pi = ti - s.d[0], pj = tj - s.d[1]; if ((ti === i && tj === j && pi === i0 && pj === j0) || (ti === i0 && tj === j0 && pi === i && pj === j)) mouth = true; }
        if (mouth) continue;
        const e = { ax, i, j, A, B, ra, rb, a: (ax ? O + i * T : O + j * T), line: ax ? O + j * T : O + i * T };
        if (A && B && ra === rb) continue;
        if ((A && ra > 0) || (B && rb > 0)) {
          let t; const h = eh(l, ax, i, j, 1), open = P.airy ?? .45;
          // foot or side of a stair against a wall → keep it solid unless it is the way in
          const st = sa >= 0 ? stairs[sa] : sb >= 0 ? stairs[sb] : null;
          if (A && B) t = h < open ? 'door' : h < open + .27 ? 'win' : 'wall'; else t = h < .5 ? 'win' : 'wall';
          if (!inn(i0, j0) || !inn(i, j)) t = 'wall';
          if (st) { const foot = ax ? st.d[1] !== 0 : st.d[0] !== 0; t = foot ? 'arch' : 'wall'; }
          e.t = t; edges.push(e);
        } else if (l > 0 && A !== B) { // drop: railing with gaps to jump through
          if (sa >= 0 || sb >= 0) { const st = stairs[sa >= 0 ? sa : sb]; if (ax ? st.d[1] : st.d[0]) continue; }
          const h = eh(l, ax, i, j, 2), sg = A ? -1 : 1, ln = e.line + sg * .1, a = e.a;
          if (h < (P.rail ?? .68)) { const k = M.rail; if (h < .3 || T < 3) put(ax, ln, a, a + T, y, y + .95, .16, k); else { put(ax, ln, a, a + T * .3, y, y + .95, .16, k); put(ax, ln, a + T * .7, a + T, y, y + .95, .16, k); } }
          trimEdge(ax, e.line + sg * .02, a, y);
        }
      }
      // doors so that no room is ever sealed off
      const by = new Map(); for (const e of edges) if (e.A && e.B) { const k = Math.min(e.ra, e.rb) + ',' + Math.max(e.ra, e.rb); (by.get(k) || by.set(k, []).get(k)).push(e); }
      for (const g of by.values()) if (!g.some(e => e.t === 'door' || e.t === 'arch')) { const c = g.filter(e => stairAt[l][at(e.ax ? e.i : e.i - 1, e.ax ? e.j - 1 : e.j)] < 0 && stairAt[l][at(e.i, e.j)] < 0); if (c.length) { c.sort((p, q) => eh(l, p.ax, p.i, p.j, 3) - eh(l, q.ax, q.i, q.j, 3)); c[0].t = 'door'; const o = c.find(e => e.ax === c[0].ax && eh(l, e.ax, e.i, e.j, 3) === eh(l, c[0].ax, c[0].i, c[0].j, 3) && e !== c[0]); if (o) o.t = 'door'; } }
      const top = y + (floor[l + 1] ? H - .28 : Math.min(H - .28, P.openTop || H - .28)), wk = (M.walls && M.walls[l]) || M.wall, th = .24;
      for (const e of edges) {
        const a = e.a, b = a + T, dw = Math.min(T * .56, Math.max(1.45, T * .46)), c0 = a + (T - dw) / 2, c1 = c0 + dw, dh = y + Math.min(2.45, H - .5);
        if (e.t === 'wall') put(e.ax, e.line, a, b, y, top, th, wk);
        else if (e.t === 'arch') put(e.ax, e.line, a, b, dh + .1, top, th, wk);
        else if (e.t === 'door') { put(e.ax, e.line, a, c0, y, top, th, wk); put(e.ax, e.line, c1, b, y, top, th, wk); put(e.ax, e.line, c0, c1, dh, top, th, wk); frame(e, c0, c1, y, dh); }
        else { const s = y + 1.0, t2 = Math.min(top - .2, y + 2.25); put(e.ax, e.line, a, b, y, s, th, wk); put(e.ax, e.line, a, b, t2, top, th, wk); const w0 = a + T * .14, w1 = b - T * .14; put(e.ax, e.line, a, w0, s, t2, th, wk); put(e.ax, e.line, w1, b, s, t2, th, wk); sill(e, w0, w1, s); }
      }
    }
    for (const [key, list] of runs) { const [ax, line, y0, y1, th, k] = key.split('|'); list.sort((p, q) => p[0] - q[0]); let c = null; const out = []; for (const r of list) { if (c && r[0] <= c[1] + .01) c[1] = Math.max(c[1], r[1]); else out.push(c = [...r]); }
      const p = +line, h = +th / 2; for (const [a, b] of out) { const e = ax === '1' ? h : h - .004; const cor = v => { const q = (v - O) / T; return +th > .2 && Math.abs(q - Math.round(q)) < .01 ? .1 : 0; }; if (ax === '1') box(a - cor(a), +y0, p - e, b + cor(b), +y1, p + e, k); else box(p - e, +y0, a, p + e, +y1, b, k); } }
    function deco(x0, y0, z0, x1, y1, z1, m) { dbox((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, m, false); }
    function trimEdge(ax, line, a, y) { const m = M.edge || MS.trim; if (ax) deco(a, y - .2, line - .04, a + T, y - .1, line + .04, m); else deco(line - .04, y - .2, a, line + .04, y - .1, a + T, m); }
    function frame(e, c0, c1, y, dh) { const w = .17, m = MS.trim; if (e.ax) { deco(c0 - .1, y, e.line - w, c0 + .02, dh, e.line + w, m); deco(c1 - .02, y, e.line - w, c1 + .1, dh, e.line + w, m); deco(c0 - .1, dh - .02, e.line - w, c1 + .1, dh + .1, e.line + w, M.door || m); } else { deco(e.line - w, y, c0 - .1, e.line + w, dh, c0 + .02, m); deco(e.line - w, y, c1 - .02, e.line + w, dh, c1 + .1, m); deco(e.line - w, dh - .02, c0 - .1, e.line + w, dh + .1, c1 + .1, M.door || m); } }
    function sill(e, a, b, y) { const w = .2, m = MS.trim; if (e.ax) deco(a, y, e.line - w, b, y + .05, e.line + w, m); else deco(e.line - w, y, a, e.line + w, y + .05, b, m); }
    // ---- columns under open decks ----
    for (let l = 1; l < L; l++) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      if ((i + j) % 2) continue; const q = [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]; if (!q.some(([a, b]) => has(l, a, b)) || q.some(([a, b]) => inn(a, b) && has(l - 1, a, b) && (room[l - 1][at(a, b)] > 0 || stairAt[l - 1][at(a, b)] >= 0))) continue;
      if (!q.some(([a, b]) => has(l, a, b) && has(l - 1, a, b))) continue; if (l > 1 && !q.every(([a, b]) => has(l - 1, a, b))) continue;
      const x = O + i * T, z = O + j * T, w = .2; box(x - w, (l - 1) * H, z - w, x + w, l * H - .28, z + w, M.col || M.rail); deco(x - .3, l * H - .5, z - .3, x + .3, l * H - .28, z + .3, MS.trim);
    }
    // ---- places for marksmen ----
    const per = info.perches || (info.perches = []);
    for (let l = L - 1; l > 0; l--) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (!has(l, i, j) || (l === 1 && P.busy && P.busy(i, j)) || room[l][at(i, j)] > 0 || stairAt[l][at(i, j)] >= 0) continue; const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !has(l, i + a, j + b)); if (edge && Math.min(hash(sd, l, i, j, 9), hash(sd, l, n - 1 - i, n - 1 - j, 9)) < .3) { const p = new V3(O + (i + .5) * T, l * H, O + (j + .5) * T); per.push({ top: p, foot: p.clone().setY(0), up: p, h: l * H }); } }
    return { O, T, H, box, deco, has, stairAt, tile: (i, j, l = 0) => new V3(O + (i + .5) * T, l * H, O + (j + .5) * T) };
  }

  // ---------------- the seven arenas ----------------
  // . ground   o low cover   O tall cover   D deck (open underneath)   d deck with cover   R room, its roof is a deck
  // 2 two-storey tower with a roof deck   ^ v < > stairs up to the first deck   n u ( ) stairs from the first deck to the second
  const PLANS = [
    ['...............', '..o.v..O..v.o..', '.RR.v..o..v.RR.', '.22DDDdDdDDDRR.', '.nR...o...o.RD.', '.nD.........D..', 'o.D.o.....o.D.o', 'O.DD<<...>>DD.O'],
    ['...............', '..o..R>>D...o..', '.>>DDDo.D.RR...', '..o.D...D.RD<<.', '.O..22((dDDD.o.', '.RR.D......D...', '.RDDD.....oDD.O', 'o.D.o.....o.D.o'],
    ['...............', '..o.v.....v.o..', '.O..v.DDD.v..O.', '..RRRDDdDDRRR..', '..R.o.....o.R..', '.DDD.......DDD.', '.D.^..o.o....D.', 'oD.^.......v.Do'],
    ['...............', '...o.......o...', '.RR.O.....O.22.', '.RDDDDDDDDDD22.', '.D.^..o.o...Dn.', '.D.^........Dn.', '.d..o.....o.D..', '.DDDD.....DDDD.'],
    ['...............', '..o.........o..', '.>>RR.DDD.RR<<.', '...RRDDODDRR...', '.o.D...o...D.o.', '..DDD......DD..', '.22((.....oDD..', '.RD<<.....>>DR.'],
    ['...............', '..o..v.....o...', '.RRR.v..RR<<.o.', '.RRRDDdDRRo..O.', '.u.D...D.......', '.u.D...o..DDD..', '.22DD.....D.D..', 'o.D.o.....o.D.o'],
    ['...............', '..RR...>>DD....', '.>>DDDd..2D<<..', '..R..D.oonD.RR.', '.DDD.D..DnDDDD.', '.D.^.DD.D...^D.', '.Do^.o222o..^R.', '.DDD))222((DDD.'],
  ];
  function arena(info, idx, M, props) {
    const SX = info.scale, n = 15, T = 62 * SX / n, H = 3, A = PLANS[idx], g = [], at = (i, j) => i + j * n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.push(j <= 7 && !(j === 7 && i > 7) ? A[j][i] : SWAP[A[14 - j][14 - i]] || A[14 - j][14 - i]);
    const f1 = new Uint8Array(n * n), f2 = new Uint8Array(n * n), r0 = new Int16Array(n * n), r1 = new Int16Array(n * n), r2 = new Int16Array(n * n), stairs = [];
    for (let k = 0; k < g.length; k++) { const c = g[k]; if ('DdRr2nu()'.includes(c)) f1[k] = 'nu()'.includes(c) ? 1 : 'Rr2'.includes(c) ? 2 : 1; if (c === '2') { f2[k] = 1; r1[k] = 1; } if ('Rr2'.includes(c)) r0[k] = 1; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = g[at(i, j)], d = DIR[c]; if (!d) continue; const p = [i - d[0], j - d[1]]; if (p[0] >= 0 && p[1] >= 0 && p[0] < n && p[1] < n && g[at(...p)] === c) continue; let len = 1; while (g[at(i + d[0] * len, j + d[1] * len)] === c) len++; stairs.push({ l: 'nu()'.includes(c) ? 1 : 0, i, j, d, len }); }
    return unscaled(() => {
      const Q = raise(info, { n, T, H, floor: [null, f1, f2], room: [r0, r1, r2], stairs, M, seed: 40 + idx * 7, busy: (i, j) => 'dr'.includes(g[at(i, j)]), openTop: 2.7 });
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = g[at(i, j)], k2 = Math.min(at(i, j), at(n - 1 - i, n - 1 - j)), sg = at(i, j) === k2 ? 1 : -1, h = hash(idx, k2, 5), p = Q.tile(i, j, c === 'd' ? 1 : 0); if (c === 'd') { p.x += sg * T * .27; p.z += sg * T * .2; } const f = c === 'o' ? props.low : c === 'O' ? props.tall : c === 'd' ? props.deck || props.low : null; if (f) f[(h * f.length) | 0](p.x, p.y, p.z, hash(idx, k2, 6) < .5, sg, Math.min(1.35, T / 4.1)); }
      return Q;
    });
  }

  // ---------------- 메가플렉스: the online map. 120 m square, three floors ----------------
  function mega(info) {
    const n = 30, T = 4, H = 4, at = (i, j) => i + j * n, big = () => new Uint8Array(n * n), f1 = big(), f2 = big(), rm = [0, 1, 2].map(() => new Int16Array(n * n)), stairs = [];
    const M = { slab: 'mallFloor', slab2: 'mallFloor2', stair: 'metal', rail: 'mallRail', wall: 'mallWall', walls: ['mallWall', 'mallWall2', 'mallWall3'], col: 'plat', edge: MS.glowT, door: MS.glowO };
    const mir = (a, i, j, v) => { a[at(i, j)] = v; a[at(n - 1 - i, n - 1 - j)] = v; };
    const atr = (i, j) => i >= 11 && i <= 18 && j >= 11 && j <= 18, wing = (i, j) => (i >= 8 && i <= 21) || (j >= 8 && j <= 21), ring = (i, j) => i >= 8 && i <= 21 && j >= 8 && j <= 21;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (wing(i, j) && !atr(i, j)) f1[at(i, j)] = 1; if (wing(i, j) && !atr(i, j) && i >= 4 && i <= 25 && j >= 4 && j <= 25) f2[at(i, j)] = 1; }
    for (let k = 11; k <= 18; k++) { f1[at(14, k)] = f1[at(15, k)] = 2; f2[at(k, 14)] = f2[at(k, 15)] = 2; } // crossed bridges over the atrium
    // rooms: cut each wing into shops, a different cut on every floor; the gallery round the atrium stays open
    let id = 1; const rects = [];
    for (let l = 0; l < 3; l++) {
      const cut = (x0, x1, z0, z1, s) => { const w = x1 - x0, d = z1 - z0; if ((w <= 4 && d <= 4 && hash(l, x0, z0, s, 1) < .75) || (w <= 3 && d <= 3)) { const r = ++id; if (hash(l, x0, z0, 77) < .12) return; const r2 = ++id; for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { rm[l][at(i, j)] = r; rm[l][at(n - 1 - i, n - 1 - j)] = r2; } rects.push([l, x0, x1, z0, z1]); return; }
        if (w >= d) { const m = x0 + Math.max(2, Math.min(w - 2, Math.round(w * (.35 + .3 * hash(l, x0, z0, s, 2))))); cut(x0, m, z0, z1, s + 1); cut(m, x1, z0, z1, s + 2); } else { const m = z0 + Math.max(2, Math.min(d - 2, Math.round(d * (.35 + .3 * hash(l, x0, z0, s, 3))))); cut(x0, x1, z0, m, s + 1); cut(x0, x1, m, z1, s + 2); } };
      const lo = l === 2 ? 4 : 0; cut(8, 13, lo, 8, l * 10); cut(16, 22, lo, 8, l * 10 + 1); cut(lo, 8, 8, 13, l * 10 + 2); cut(lo, 8, 16, 22, l * 10 + 3); // a two/three-tile street runs down each wing
    }
    const add = (l, i, j, c, len = 2) => { const d = DIR[c]; for (const [a, b, e] of [[i, j, d], [n - 1 - i, n - 1 - j, [-d[0], -d[1]]]]) { stairs.push({ l, i: a, j: b, d: e, len }); for (let k = 0; k < len; k++) { rm[l][at(a + e[0] * k, b + e[1] * k)] = 0; } const ti = a + e[0] * len, tj = b + e[1] * len, bi = a - e[0], bj = b - e[1]; rm[l + 1][at(ti, tj)] = 0; if (bi >= 0 && bj >= 0 && bi < n && bj < n) rm[l][at(bi, bj)] = 0; } };
    add(0, 12, 12, '^'); add(1, 12, 9, '>'); add(0, 14, 5, '^'); add(1, 13, 2, 'v'); add(0, 3, 14, '>'); add(1, 2, 15, '>'); add(0, 6, 5, '>'); add(1, 9, 17, '^');
    // courtyards: a hedge garden with a belvedere (NW/SE), a scaffold yard with catwalks (NE/SW)
    for (const [i, j] of [[7, 2], [6, 2], [5, 2], [4, 2], [3, 2], [2, 2], [2, 1], [3, 1], [3, 3], [2, 3]]) mir(f1, i, j, 2);
    add(0, 3, 5, '^');
    for (let i = 22; i <= 28; i++) mir(f1, i, 2, 2); for (let j = 2; j <= 6; j++) mir(f1, 28, j, 2); for (let i = 24; i <= 28; i++) mir(f1, i, 6, 2);
    for (const [i, j] of [[24, 6], [24, 5], [23, 5], [22, 5]]) mir(f2, i, j, 2);
    add(0, 28, 0, 'v'); add(0, 26, 4, '^'); add(1, 26, 6, '<');
    return unscaled(() => {
      const Q = raise(info, { n, T, H, floor: [null, f1, f2], room: rm, stairs, M, seed: 777, airy: .36, rail: .75, openTop: 3 }), { box, deco, tile, stairAt } = Q;
      const pair = (i, j, f) => { const a = tile(i, j), b = tile(n - 1 - i, n - 1 - j); f(a.x, a.z, 1); f(b.x, b.z, -1); };
      const occ = (l, i, j) => stairAt[l][at(i, j)] >= 0 || stairs.some(s => s.l === l && s.i - s.d[0] === i && s.j - s.d[1] === j) || (l > 0 && stairs.some(s => s.l === l - 1 && s.i + s.d[0] * s.len === i && s.j + s.d[1] * s.len === j));
      const shelf = (x, y, z, r) => { const w = r ? .7 : 2.4, d = r ? 2.4 : .7; box(x - w / 2, y, z - d / 2, x + w / 2, y + 2.1, z + d / 2, 'mallShelf'); for (const h of [.5, 1.05, 1.6]) deco(x - w / 2 - .02, y + h, z - d / 2 - .02, x + w / 2 + .02, y + h + .05, z + d / 2 + .02, h === 1.05 ? MS.glowO : MS.trim); };
      const counter = (x, y, z, r) => { const w = r ? .8 : 2.4, d = r ? 2.4 : .8; box(x - w / 2, y, z - d / 2, x + w / 2, y + 1.05, z + d / 2, 'woodDark'); deco(x - w / 2 - .06, y + 1.05, z - d / 2 - .06, x + w / 2 + .06, y + 1.12, z + d / 2 + .06, MS.marble); };
      const crates = (x, y, z, r, s) => { box(x - .8, y, z - .8, x + .5, y + 1.3, z + .5, 'crate'); box(x + .5, y, z - .1 * s, x + 1.2, y + .7, z + .7, 'crate'); box(x - .5, y + 1.3, z - .5, x + .2, y + 2, z + .2, 'low'); };
      const planter = (x, y, z) => { box(x - 1, y, z - 1, x + 1, y + .8, z + 1, 'stoneDark'); for (let k = 0; k < 3; k++) { const m = mesh(new THREE.IcosahedronGeometry(.55 + k * .08, 1), k % 2 ? MS.leaf : MS.leaf2, x + (k - 1) * .5, y + 1.15 + (k % 2) * .3, z + (k % 2 ? .3 : -.2)); m.rotation.y = k; } };
      const pillar = (x, y, z) => { box(x - .55, y, z - .55, x + .55, y + 3.72, z + .55, 'plat'); deco(x - .58, y + 1.2, z - .58, x + .58, y + 1.28, z + .58, MS.glowT); deco(x - .58, y + 2.6, z - .58, x + .58, y + 2.64, z + .58, MS.glowO); };
      const PR = [shelf, counter, crates, planter, shelf, crates, pillar];
      const lampM = MS.lampOn;
      for (let l = 0; l < 3; l++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        if (at(i, j) > at(n - 1 - i, n - 1 - j)) continue; const inner = l === 0 ? wing(i, j) : l === 1 ? f1[at(i, j)] === 1 : f2[at(i, j)] === 1; if (!inner || occ(l, i, j)) continue;
        const h = hash(l, i, j, 21), room = rm[l][at(i, j)] > 0, y = l * H, r = hash(l, i, j, 22) < .5;
        if (l < 2 && !(l === 0 && atr(i, j)) && (i + j) % 2 === 0) for (const [a, b] of [[i, j], [n - 1 - i, n - 1 - j]]) if (Q.has(l + 1, a, b)) { const p = tile(a, b); deco(p.x - (r ? .09 : 1.1), y + H - .34, p.z - (r ? 1.1 : .09), p.x + (r ? .09 : 1.1), y + H - .285, p.z + (r ? 1.1 : .09), lampM); }
        const atrium = l === 0 && atr(i, j), edgeTile = i < 1 || j < 1; if (edgeTile && l === 0 && !room) continue;
        if (h < (room ? .4 : atrium ? .3 : .2)) { const f = l === 2 && hash(l, i, j, 23) < .5 ? planter : PR[(hash(l, i, j, 24) * (l === 2 ? 6 : 7)) | 0]; const a = tile(i, j, l), b = tile(n - 1 - i, n - 1 - j, l); f(a.x, a.y, a.z, r, 1); f(b.x, b.y, b.z, r, -1); }
      }
      // garden: hedge maze
      for (let ax = 0; ax < 2; ax++) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { if (hash(ax, i, j, 31) > .42 || (i < 1 && !ax) || (j < 1 && ax) || (Math.abs(i - 3) < 1 && j > 2 && j < 7) || (i > 4 && j > 3 && j < 7)) continue; const x = -60 + i * T, z = -60 + j * T, tall = hash(ax, i, j, 32) < .7; for (const s of [1, -1]) { const a = ax ? [x, z - .35, x + T, z + .35] : [x - .35, z, x + .35, z + T], q = s > 0 ? a : [-a[2], -a[3], -a[0], -a[1]]; box(q[0], 0, q[1], q[2], tall ? 2.3 : 1.05, q[3], 'hedge'); } }
      // yard: containers and pipes
      for (const [i, j, w, d, h, k] of [[22.4, 3.4, 1.5, .62, 1, 'conRed'], [24.2, 3.9, .62, 1.5, 2, 'conBlue'], [26.7, .7, .62, 1.5, 1, 'conGreen'], [23, .4, 1.5, .62, 2, 'conYellow'], [26.6, 4.6, 1.3, .62, 1, 'conRed'], [22.6, 6.6, 1.5, .62, 1, 'conBlue']]) for (let q = 0; q < h; q++) { const x = -60 + i * T, z = -60 + j * T, a = [x, z, x + w * T, z + d * T]; box(a[0], q * 2.5, a[1], a[2], q * 2.5 + 2.5, a[3], q ? 'conYellow' : k); box(-a[2], q * 2.5, -a[3], -a[0], q * 2.5 + 2.5, -a[1], q ? 'conYellow' : k); }
      for (const [i, j] of [[4, 6], [6, 0], [0, 4], [1, 6]]) pair(i, j, (x, z) => planter(x, 0, z));
      // atrium: a light column rising through all three floors, seen from everywhere
      { const c = new THREE.MeshBasicMaterial({ color: 0x46e8ff, transparent: true, opacity: .16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }); for (const [x, z] of [[-10, 10], [10, -10]]) { box(x - 1.1, 0, z - 1.1, x + 1.1, 1.1, z + 1.1, 'plat'); const b = mesh(new THREE.CylinderGeometry(.7, .95, 15, 20, 1, true), c, x, 8.6, z, false); const rings = []; for (let k = 0; k < 4; k++) { const t = mesh(new THREE.TorusGeometry(1.2, .05, 8, 40), k % 2 ? MS.glowO : MS.glowT, x, 3 + k * 3.4, z, false); t.rotation.x = Math.PI / 2; t.userData.dyn = true; rings.push(t); } K.anims.push(t => { rings.forEach((o, k) => { o.position.y = 2 + ((t * .8 + k * 3.4) % 13.6); o.scale.setScalar(1 + Math.sin(t * 2 + k) * .12); }); b.rotation.y = t; }); } }
      // shop fronts
      const NAMES = [['OXYGEN CAFE', '1F', '#2de2c9'], ['노바 레코드', '2F', '#ff4fd8'], ['24H 라멘', '1F', '#ff5a1f'], ['ARCADE', '3F', '#46e8ff'], ['북극성 서점', '2F', '#ffd166'], ['SKY DECK', '3F', '#7af7a8'], ['정비소', '1F', '#ff8a3a'], ['시네마', '2F', '#b46bff']];
      let q = 0; for (const [x, z, ry] of [[-9, -16.1, 0], [9, -16.1, 0], [-9, 16.1, Math.PI], [9, 16.1, Math.PI], [-16.1, -9, Math.PI / 2], [-16.1, 9, Math.PI / 2], [16.1, -9, -Math.PI / 2], [16.1, 9, -Math.PI / 2]]) for (const l of [1, 2]) { const a = NAMES[q++ % NAMES.length], m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.5), new THREE.MeshBasicMaterial({ map: K.textTex(...a), transparent: true, side: THREE.DoubleSide })); m.position.set(x, l * H - .95, z); m.rotation.y = ry; K.group.add(m); }
      for (const p of [[-13, 0, -2], [13, 0, 2], [-46, 0, -34], [46, 0, 34]]) info.pads.push(new V3(...p));
      return Q;
    });
  }
  return { arena, mega };
}
