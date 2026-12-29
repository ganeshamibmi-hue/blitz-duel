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
      // stringers: a glowing strip along the outside of the flight, never buried in the steps
      for (const sg of [-1, 1]) { const hw = wd / 2 + .03, len = N * tr, rs = H * N / (N + 1), slope = Math.atan2(rs, len); const m = new THREE.Mesh(new THREE.BoxGeometry(.06, .12, Math.hypot(len, rs)), M.edge || MS.trim); m.position.set(ex - dx * len / 2 + (dz ? sg * hw : 0), y + rs / 2 + .2, ez - dz * len / 2 + (dx ? sg * hw : 0)); m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(dx, dz); m.rotation.x = -slope; K.group.add(m); }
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

  return { arena };
}
