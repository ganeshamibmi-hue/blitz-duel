// People and the infected, sculpted instead of assembled: every body part is a distance field (rounded bones, muscle,
// cloth, wounds) turned into one smooth mesh. The heavy part is plain maths and runs in a worker while you are in the
// lobby, so nothing hitches; main.js animates the result with the same rig as every other character.
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;

// ---- pure maths, no imports: this function is also the worker's whole source ----
function core() {
  const { sin, cos, abs, min, max, sqrt, floor, hypot, PI, pow } = Math;
  const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const N = (x, y, z) => {
    const X = floor(x), Y = floor(y), Z = floor(z); let u = x - X, v = y - Y, w = z - Z; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const a = mix(h3(X, Y, Z), h3(X + 1, Y, Z), u), b = mix(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), c = mix(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), d = mix(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u);
    return mix(mix(a, b, v), mix(c, d, v), w);
  };
  const fbm = (x, y, z) => N(x, y, z) * .62 + N(x * 2.3 + 7, y * 2.3, z * 2.3) * .38;
  const lin = c => c <= .04045 ? c / 12.92 : pow((c + .055) / 1.055, 2.4);
  const hex = (h, a = 0) => [lin((h >> 16 & 255) / 255), lin((h >> 8 & 255) / 255), lin((h & 255) / 255), a];
  const mc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)];
  const rng = s => () => { s = Math.imul(s ^ s >>> 15, 1 | s); s ^= s + Math.imul(s ^ s >>> 7, 61 | s); return ((s ^ s >>> 14) >>> 0) / 4294967296; };
  // ---- primitives: { d(x,y,z), k: blend radius, c: colour, sub: carve } ----
  const cap = (a, b, r0, r1, c, k = .02) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz || 1e-9; return { c, k, d: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = cl((px * bx + py * by + pz * bz) / L); return hypot(px - bx * t, py - by * t, pz - bz * t) - mix(r0, r1, t); } }; };
  const ell = (p, r, c, k = .02, sub) => ({ c, k, sub, d: (x, y, z) => { const a = (x - p[0]) / r[0], b = (y - p[1]) / r[1], q = (z - p[2]) / r[2], k0 = sqrt(a * a + b * b + q * q); if (k0 < 1e-4) return -min(r[0], r[1], r[2]); const k1 = hypot(a / r[0], b / r[1], q / r[2]); return k0 * (k0 - 1) / k1; } });
  const ball = (p, r, c, k) => ell(p, [r, r, r], c, k);
  const box = (p, r, c, k = .006, e = .012) => ({ c, k, hard: 1, d: (x, y, z) => { const a = abs(x - p[0]) - r[0] + e, b = abs(y - p[1]) - r[1] + e, q = abs(z - p[2]) - r[2] + e; return hypot(max(a, 0), max(b, 0), max(q, 0)) + min(max(a, b, q), 0) - e; } });
  const both = f => [f(1), f(-1)].flat();
  let best = null;
  const field = ps => (x, y, z, id) => {
    let d = 9, nd = 9; if (id) best = null;
    for (const p of ps) {
      const e = p.d(x, y, z);
      if (p.sub) { const k = p.k, a = -e, h = max(k - abs(d - a), 0) / k; if (id && a > d - .004) { nd = -9; best = p; } d = max(d, a) + h * h * k * .25; }
      else { const k = p.k, h = max(k - abs(d - e), 0) / k; if (id && e < nd) { nd = e; best = p; } d = min(d, e) - h * h * k * .25; }
    } return d;
  };
  // ---- surface nets: smooth mesh from a field; far blocks are skipped ----
  function net(f, col, b, h, uk = 1) {
    const nx = Math.ceil((b[3] - b[0]) / h) + 1, ny = Math.ceil((b[4] - b[1]) / h) + 1, nz = Math.ceil((b[5] - b[2]) / h) + 1, V = new Float32Array(nx * ny * nz), S = 4, half = h * S * .87 * 1.25 + .012;
    for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
      const c = f(b[0] + (i + 1.5) * h, b[1] + (j + 1.5) * h, b[2] + (k + 1.5) * h), far = abs(c) > half;
      for (let q = k; q < min(nz, k + S); q++) for (let p = j; p < min(ny, j + S); p++) for (let o = i; o < min(nx, i + S); o++) V[o + nx * (p + ny * q)] = far ? c : f(b[0] + o * h, b[1] + p * h, b[2] + q * h);
    }
    const P = [], id = new Int32Array(nx * ny * nz).fill(-1), I = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], O = C.map(c => c[0] + nx * (c[1] + ny * c[2]));
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = i + nx * (j + ny * k); let m = 0; for (let e = 0; e < 8; e++) if (V[q + O[e]] < 0) m |= 1 << e; if (!m || m === 255) continue;
      let x = 0, y = 0, z = 0, n = 0; for (const [a, c] of E) { const A = m >> a & 1, B = m >> c & 1; if (A === B) continue; const va = V[q + O[a]], vb = V[q + O[c]], t = va / (va - vb); x += mix(C[a][0], C[c][0], t); y += mix(C[a][1], C[c][1], t); z += mix(C[a][2], C[c][2], t); n++; }
      id[q] = P.length / 3; P.push(b[0] + (i + x / n) * h, b[1] + (j + y / n) * h, b[2] + (k + z / n) * h);
    }
    const quad = (a, c, d, e, flip) => { if (a < 0 || c < 0 || d < 0 || e < 0) return; if (flip) I.push(a, d, c, a, e, d); else I.push(a, c, d, a, d, e); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const q = i + nx * (j + ny * k), s = V[q] < 0;
      if (s !== V[q + 1] < 0) quad(id[q - nx - nx * ny], id[q - nx * ny], id[q], id[q - nx], !s);
      if (s !== V[q + nx] < 0) quad(id[q - 1 - nx * ny], id[q - 1], id[q], id[q - nx * ny], !s);
      if (s !== V[q + nx * ny] < 0) quad(id[q - 1 - nx], id[q - nx], id[q], id[q - 1], !s);
    }
    const nv = P.length / 3, nn = new Float32Array(P.length), cc = new Float32Array(nv * 4), uv = new Float32Array(nv * 2), e = h * .6;
    for (let v = 0; v < nv; v++) {
      let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      nn[v * 3] = gx; nn[v * 3 + 1] = gy; nn[v * 3 + 2] = gz; cc.set(col(x, y, z, f, gx, gy, gz), v * 4); uv[v * 2] = (z * 1.9 + x * 2.3) * 2.2 * uk; uv[v * 2 + 1] = (y * 2.4 + x * .7) * 2.2 * uk;
    }
    return { p: P, n: Array.from(nn), c: Array.from(cc), u: Array.from(uv), i: I };
  }
  // ---- hard little things stuck on the surface ----
  function cone(g, p, d, len, r, c, seg = 6) { const l = hypot(...d) || 1, y = d.map(v => v / l), t = abs(y[1]) < .9 ? [0, 1, 0] : [1, 0, 0], a = [y[1] * t[2] - y[2] * t[1], y[2] * t[0] - y[0] * t[2], y[0] * t[1] - y[1] * t[0]], la = hypot(...a), x = a.map(v => v / la), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], s = g.p.length / 3, dk = [c[0] * .45, c[1] * .4, c[2] * .35, c[3]];
    for (let i = 0; i <= seg; i++) { const q = i / seg * 2 * PI, n = [0, 1, 2].map(k => x[k] * cos(q) + z[k] * sin(q)); for (const e of [0, 1]) { g.p.push(...[0, 1, 2].map(k => p[k] - y[k] * r * .5 + n[k] * r * (1 - e) + y[k] * len * e)); g.n.push(...n.map((v, k) => v * .97 + y[k] * .2)); g.c.push(...(e ? c : dk)); g.u.push(0, 0); } }
    for (let i = 0; i < seg; i++) { const q = s + i * 2; g.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } }
  function bead(g, p, r, c, sy = 1, w = 9, hh = 6) { const s = g.p.length / 3; for (let j = 0; j <= hh; j++) for (let i = 0; i <= w; i++) { const a = i / w * 2 * PI, b = j / hh * PI, n = [cos(a) * sin(b), cos(b), sin(a) * sin(b)]; g.p.push(p[0] + n[0] * r, p[1] + n[1] * r * sy, p[2] + n[2] * r); g.n.push(...n); g.c.push(...c); g.u.push(0, 0); } for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const a = s + i + j * (w + 1), b = a + w + 1; g.i.push(a, a + 1, b, b, a + 1, b + 1); } }
  function cord(g, pts, r, c, seg = 6) { const s = g.p.length / 3, n = pts.length; for (let i = 0; i < n; i++) { const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, y = d.map(v => v / l), t = abs(y[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; let x = [y[1] * t[2] - y[2] * t[1], y[2] * t[0] - y[0] * t[2], y[0] * t[1] - y[1] * t[0]]; const lx = hypot(...x) || 1; x = x.map(v => v / lx); const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], R = r * (1 - pow(i / (n - 1), 3) * .8) * (i ? 1 : .8); for (let q = 0; q <= seg; q++) { const an = q / seg * 2 * PI, m = [0, 1, 2].map(k => x[k] * cos(an) + z[k] * sin(an)); g.p.push(...m.map((v, k) => pts[i][k] + v * R)); g.n.push(...m); g.c.push(...c); g.u.push(0, 0); } } for (let i = 0; i < n - 1; i++) for (let q = 0; q < seg; q++) { const a = s + i * (seg + 1) + q, b = a + seg + 1; g.i.push(a, b, a + 1, a + 1, b, b + 1); } }
  // walk in from outside to the skin; returns the point and its normal
  function land(f, o, d) { let x = o[0], y = o[1], z = o[2]; const l = hypot(...d); d = d.map(v => v / l); for (let i = 0; i < 60; i++) { const q = f(x, y, z); if (q < .0015) { const e = .004, n = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], m = hypot(...n) || 1; return { p: [x, y, z], n: n.map(v => v / m) }; } const s = max(q * .8, .002); x += d[0] * s; y += d[1] * s; z += d[2] * s; } return null; }

  // ============ characters ============
  const BONE = hex(0xcdb98a, .3), MEAT = hex(0x5a0f12, 1), DARK = hex(0x14040a, .8), GLOW = hex(0x9aff2a, 2), PUS = hex(0x6f8a22, 1.22), VEIN = hex(0x33142e, .5), EMBER = hex(0xff5a20, 2.4);
  function make(o) {
    const R = rng(o.seed || 1), rr = (a, b) => a + R() * (b - a), Z = !!o.z, fit = o.fit, w = o.bulk || 1, sd = o.seed * 3.7, side = R() < .5 ? 1 : -1, fus = o.boss === 'fusion', big = w > 1.15;
    const skin = hex(o.skin), top = hex(fit.top), shirt = hex(fit.shirt ?? fit.top), legC = hex(fit.pants ?? 0x333333), hair = hex(fit.hair ?? 0x111111), shoe = hex(fit.shoe ?? 0x181410), tie = fit.tie != null ? hex(fit.tie) : null, skirt = fit.skirt != null ? hex(fit.skirt) : null, sock = hex(fit.sock ?? 0xe8e8ea), stripe = fit.stripe != null ? hex(fit.stripe) : null, apron = fit.apron != null ? hex(fit.apron) : null;
    const arm = !!fit.armor, TEAM = (x, y, z) => { const v = .72 + fbm(x * 40, y * 40, z * 40) * .3 - sst(.74, .8, N(x * 90, y * 90, z * 90)) * .35; return [v, v, v, -1]; }, GEAR = (x, y, z) => { const v = .7 + N(x * 70, y * 70, z * 70) * .6; return [.028 * v, .031 * v, .036 * v, .25]; };
    const torn = Z ? (o.torn ?? .5) : 0;
    // living skin: warm blotches. infected skin: pale, bruised, veined, raw and wet where it has split
    const flesh = (x, y, z, s = 0) => {
      const a = fbm(x * 14 + sd, y * 14 + s, z * 14), b = N(x * 42, y * 42 + sd, z * 42);
      if (!Z) return mc(skin, [skin[0] * .86, skin[1] * .66, skin[2] * .6, .12], sst(.5, .85, a) * .55 + b * .08);
      let c = mc([skin[0] * .8, skin[1] * .82, skin[2] * .74, .35], hex(0x4a3550, .5), sst(.52, .78, a) * .85); c = mc(c, [c[0] * .55, c[1] * .5, c[2] * .5, .6], b * .6);
      c = mc(c, MEAT, sst(.61, .7, fbm(x * 9 + sd * 2, y * 9 - s, z * 9 + 3)) * (.75 + b * .25));
      const v = abs(N(x * 21 + sd, y * 13 + 5, z * 21) - .5); c = mc(c, VEIN, sst(.045, .012, v) * .9); if (o.glow && v < .016) c = mc(c, GLOW, .55); return c;
    };
    const cloth = (c, x, y, z) => { const t = fbm(x * 11, y * 17 + sd, z * 11); let k = [c[0] * (.72 + t * .5), c[1] * (.72 + t * .5), c[2] * (.72 + t * .5), 0]; if (Z) { k = mc(k, hex(0x2a2018, 0), sst(.5, .8, fbm(x * 7 + 9, y * 7 + sd, z * 7)) * .75); k = mc(k, hex(0x4a0606, .85), sst(.6, .68, fbm(x * 8 - sd, y * 6 + 3, z * 8))); } return k; };
    // ragged holes: below 0 the cloth is gone
    const rag = (x, y, z, s) => Z ? fbm(x * 8 + s + sd, y * 8, z * 8 - s) - .28 - torn * .3 : 1;
    const wrinkle = (x, y, z) => { const a = sin(y * 34 + N(x * 7, y * 5, z * 7) * 11); return a * a * a * .0022 + (N(x * 12, y * 15, z * 12) - .5) * .005; };
    const lump = (x, y, z) => Z ? (fbm(x * 26 + sd, y * 26, z * 26) - .5) * .016 : 0;
    const out = {};
    const part = (name, ps, b, h, clothAt, extra, uk) => {
      const base = field(ps), f = (x, y, z, id) => { const d = base(x, y, z, id); if (d > .06 && !id) return d - .012; const c = clothAt ? clothAt(x, y, z) : -1; return c > 0 ? d - .0105 * sst(0, .035, c) - wrinkle(x, y, z) : d - lump(x, y, z); };
      const g = net(f, (x, y, z, ff, nx, ny, nz) => { const c = clothAt ? clothAt(x, y, z) : -1; base(x, y, z, true); const m = best; if (m && m.hard) return typeof m.c === 'function' ? m.c(x, y, z) : m.c; if (c > 0) return cloth(extra && extra.dye ? extra.dye(x, y, z, nz) : top, x, y, z); return m && m.c ? (typeof m.c === 'function' ? m.c(x, y, z) : m.c) : flesh(x, y, z, name.length); }, b, h * (name === 'head' || name.startsWith('hand') ? (Z ? 1.4 : 1.15) : name === 'mass' ? 1.15 : name === 'torso' ? (Z ? 1.6 : arm ? 1.25 : .9) : Z ? 1.75 : arm ? 1.5 : 1.2), uk);
      if (extra && extra.add) extra.add(g, f); out[name] = g; return f;
    };
    const boils = (g, f, n, box, dir) => { for (let i = 0; i < n; i++) { const c = [rr(box[0], box[3]), rr(box[1], box[4]), rr(box[2], box[5])], q = dir(c); for (let k = 0; k < 4; k++) { const h = land(f, q[0].map((v, j) => v + rr(-.03, .03)), q[1]); if (!h) continue; const r = rr(.006, .016) * (big ? 1.4 : 1); bead(g, h.p.map((v, j) => v - h.n[j] * r * .15), r, k === 0 && R() < .5 ? GLOW : PUS, 1, 7, 5); } } };
    const spur = (g, f, from, dir, len, r, lean = [0, 0, 0]) => { const h = land(f, from, dir); if (h) cone(g, h.p, h.n.map((v, i) => v + lean[i]), len, r, BONE, 7); };
    const vine = (g, f, y0, y1, a0, tw, R0) => { const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18, a = a0 + tw * t, h = land(f, [cos(a) * .6, mix(y0, y1, t), sin(a) * .6], [-cos(a), 0, -sin(a)]); if (h) pts.push(h.p.map((v, k) => v + h.n[k] * R0 * .5)); } if (pts.length > 5) cord(g, pts, R0, hex(0x2a0f16, 1), 5); };

    // ---- head (pivot: base of the skull) ----
    const headPrims = (s = 1, px = 0, py = 0, pz = 0, mouth = Z) => {
      const e = (p, r, c, k, sub) => ell([px + p[0] * s, py + p[1] * s, pz + p[2] * s], r.map(v => v * s), c, k * s, sub), c = (a, b, r0, r1, col, k) => cap([px + a[0] * s, py + a[1] * s, pz + a[2] * s], [px + b[0] * s, py + b[1] * s, pz + b[2] * s], r0 * s, r1 * s, col, k * s);
      const jw = mouth ? .018 : 0, H = [
        e([0, .062, .014], [.077, .087, .097], null, .02), e([0, .0, -.03], [.058, .078, .066], null, .04), c([-.018, -.07 - jw, -.058], [.018, -.07 - jw, -.058], .021, .021, null, .03),
        ...both(q => [e([q * .043, .008, -.066], [.022, .019, .022], null, .02), c([q * .056, -.02, .0], [q * .024, -.068 - jw, -.05], .018, .017, null, .03), e([q * .08, .014, .012], [.010, .031, .019], null, .008)]),
        c([-.036, .052, -.079], [.036, .052, -.079], .0135, .0135, null, .016), c([0, .044, -.088], [0, .004, -.107], .008, .0125, null, .012), ...both(q => [e([q * .0095, .001, -.1], [.008, .007, .009], null, .006)]),
        ...both(q => [e([q * .032, .027, -.103], [.021, .0145, .019], mouth ? DARK : null, .012, true)]), c([0, -.02, .02], [0, -.16, .03], .05, .056, null, .03)];
      if (mouth) { const m = e([0, -.045, -.094], [.027, .03, .034], DARK, .012, true); m.hard = 1; H.push(m); const ck = e([side * .05, -.03, -.07], [.022, .024, .02], MEAT, .012, true); ck.hard = 1; H.push(ck); }
      else H.push(c([-.015, -.034, -.0865], [.015, -.034, -.0865], .0062, .0062, (x, y, z) => mc(flesh(x, y, z), hex(0x8a3a34, .3), .55), .006), c([-.012, -.0425, -.0855], [.012, -.0425, -.0855], .0065, .0065, (x, y, z) => mc(flesh(x, y, z), hex(0x9a4a40, .3), .5), .006));
      return H;
    };
    const st = fit.style, HP = headPrims(), hc = (x, y, z) => { const t = N(x * 90, y * 14, z * 90); return [hair[0] * (.6 + t), hair[1] * (.6 + t), hair[2] * (.6 + t), .3]; };
    const hairP = (p, r, k = .012) => { const q = ell(p, r, hc, k); q.hard = 1; return q; }, strand = (a, b, r0, r1) => { const q = cap(a, b, r0, r1, hc, .012); q.hard = 1; return q; };
    if (st !== 'bald' && !(o.boss && o.boss !== 'coach')) {
      const scalp = ell([0, .072, .02], [.085, .09, .101], hc, .006), D0 = scalp.d; scalp.hard = 1;
      // hairline: up at the brow, down at the nape, patches fallen out on the infected
      scalp.d = (x, y, z) => max(D0(x, y, z) + (N(x * 60, y * 12, z * 60) - .5) * .009, (.072 - (z + .02) * .75 + (N(x * 70, 0, z * 70) - .5) * .02) - y, Z ? (fbm(x * 13 + sd, y * 13, z * 13) - .56) * .12 : -9); HP.push(scalp);
      if (st === 'short') HP.push(...[-2, -1, 0, 1, 2].map(i => strand([i * .018, .135, -.03], [i * .02 + .006, .108, -.09], .02, .009)));
      if (st === 'messy') for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, q = [cos(a) * .06, .12 + (i % 3) * .012, .01 + sin(a) * .07]; HP.push(strand(q, [q[0] * 1.4, q[1] - .03 + (i % 2) * .04, q[2] * 1.35], .02, .006)); }
      if (st === 'bob' || st === 'pony') { HP.push(...[-2, -1, 0, 1, 2].map(i => strand([i * .016, .13, -.045], [i * .021, .072, -.094], .017, .008))); for (const q of [1, -1]) HP.push(strand([q * .078, .09, -.03], [q * .086, st === 'bob' ? -.055 : .0, -.03], .018, .012)); }
      if (st === 'bob') HP.push(strand([-.05, .05, .07], [-.06, -.06, .05], .045, .03), strand([.05, .05, .07], [.06, -.06, .05], .045, .03), strand([0, .05, .09], [0, -.065, .07], .045, .03));
      if (st === 'pony') { HP.push(hairP([0, .085, .115], [.026, .026, .022]), strand([0, .085, .125], [0, .0, .165], .026, .03), strand([0, .0, .165], [0, -.13, .14], .03, .01)); }
      if (st === 'cap') { const cp = ell([0, .1, .01], [.093, .07, .11], hex(0xe8e8e2), .006), cd = cp.d; cp.hard = 1; cp.d = (x, y, z) => max(cd(x, y, z), .088 - y); HP.push(cp); }
    }
    if (arm) {
      const hel = ell([0, .082, .014], [.107, .104, .124], TEAM, .004), hd = hel.d; hel.hard = 1; hel.d = (x, y, z) => max(hd(x, y, z), (z < 0 ? .066 : mix(.066, -.005, cl(z / .05))) - y); HP.push(hel, box([0, .168, .02], [.012, .02, .085], GEAR));
      const vs = ell([0, .03, -.086], [.066, .029, .034], (x, y) => abs(x) > .056 || abs(y - .03) > .02 ? GEAR(x, y, 0) : hex(0x1d3a46, 1), .003); vs.hard = 1; HP.push(vs, ...both(q => [box([q * .097, .022, .012], [.016, .034, .028], GEAR)]));
      const msk = ell([0, -.03, -.045], [.063, .06, .066], (x, y, z) => cloth(hex(0x24282c), x, y, z), .015); msk.hard = 1; HP.push(msk);
    }
    if (o.boss === 'pe' || (big && !fus)) { const pl = ell([0, .1, -.02], [.083, .06, .095], BONE, .01); pl.hard = 1; if (o.boss === 'pe') HP.push(pl); }
    if (Z && R() < .7) { const wd = ell([side * .06, .1, -.02], [.03, .035, .04], (x, y, z) => N(x * 60, y * 60, z * 60) > .55 ? MEAT : BONE, .01, true); wd.hard = 1; HP.push(wd); }
    if (Z && R() < .6) for (let i = 0; i < 4; i++) HP.push(ball([-side * .05 + rr(-.02, .02), .06 + rr(-.04, .05), rr(-.05, .05)], rr(.02, .034), null, .03));
    part('head', HP, [-.14, -.17, -.15, .14, .19, .21], .0085, null, { add: (g, f) => {
      if (!arm) for (const q of [1, -1]) { // eyes set in the sockets
        if (!Z) { bead(g, [q * .032, .027, -.082], .0135, hex(0xe6e2da, 1), .62, 12, 9); bead(g, [q * .0315, .0275, -.0905], .0064, hex(fit.eye ?? 0x2a1a10, 1), .98, 10, 6); bead(g, [q * .033, .0295, -.0962], .0014, hex(0xffffff, 2)); cord(g, [-1, -.5, 0, .5, 1].map(t => [q * (.032 + t * .0145), .0275 + (1 - t * t) * .0062, -.0945 + abs(t) * .006]), .0036, mc(skin, [0, 0, 0, 0], .25), 6); cord(g, [-1, -.5, 0, .5, 1].map(t => [q * (.032 + t * .017), .0505 + (1 - t * t) * .004, -.0985 + abs(t) * .006]), .0028, hc(.03, .05, .1), 5); cord(g, [-1, -.5, 0, .5, 1].map(t => [q * (.032 + t * .0135), .0285 + (1 - t * t) * .0048, -.0975 + abs(t) * .006]), .0013, hex(0x120c0a, .2), 5); }
        else if (o.boss !== 'coach' || q > 0) { bead(g, [q * .032, .027, -.085], .0145, hex(0xb8a860, 1), 1, 12, 9); bead(g, [q * .032, .027, -.0955], .0066, o.boss ? EMBER : GLOW, 1, 10, 6); }
      }
      if (fit.glasses) for (const q of [1, -1]) { cord(g, Array.from({ length: 13 }, (_, i) => [q * .033 + cos(i / 12 * 6.283) * .021, .027 + sin(i / 12 * 6.283) * .017, -.111]), .0017, hex(0x101010, .8), 5); cord(g, [[q * .054, .03, -.108], [q * .078, .032, -.05], [q * .083, .03, .0]], .0018, hex(0x101010, .8), 5); }
      if (Z) { const n = o.boss === 'coach' ? 11 : 8; for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1, l = o.boss ? .026 : .015; cone(g, [t * .023, -.021 - (1 - t * t) * .004, -.098 + t * t * .018], [t * .2, -1, -.1], l * rr(.7, 1.2), .0035, BONE, 5); cone(g, [t * .021, -.07 + t * t * .008, -.092 + t * t * .018], [t * .2, 1, -.15], l * rr(.6, 1.1), .0034, BONE, 5); }
        boils(g, f, big ? 3 : 1, [0, 0, 0, 0, 0, 0], () => [[-side * .3, .07 + rr(-.05, .05), rr(-.08, .08)], [side, 0, 0]]);
        for (let i = 0; i < 3; i++) cord(g, Array.from({ length: 5 }, (_, k) => [-.012 + i * .012, -.075 - k * .012 * (i + 1) * .6, -.082 - k * .002]), .0026, hex(0x6a8a18, 1.4), 5); // drool
        if (o.boss === 'coach') cord(g, [[0, -.05, -.09], [.004, -.08, -.118], [.0, -.12, -.125], [-.01, -.165, -.112], [-.012, -.19, -.13]], .011, hex(0x6a1420, 1), 8); }
    } }, 1.6);
    if (o.only === 'head') return out;

    // ---- torso (pivot: waist) ----
    const sh = .155 * (big ? 1.22 : fit.skirt != null ? .9 : 1), TP = [
      ell([0, .06, .002], [.122 * w, .15, .088 * w], null, .04), ell([0, .31, .004], [.152 * w, .2, .107 * w], null, .06), cap([-sh, .455, .012], [sh, .455, .012], .056 * w, .056 * w, null, .05),
      ...both(q => [ell([q * .065 * w, .37, -.066 * w], [.066 * w, .05, .042], null, .03), cap([q * .1, .485, .02], [0, .57, .028], .036, .04, null, .04)]), cap([0, .5, .02], [0, .635, .014], .052 * sqrt(w), .049, null, .03)];
    if (big && !fus) TP.push(ell([0, .1, -.06], [.17, .16, .13], null, .06));
    const hole = Z && (o.boss !== 'pe') ? [side * .055 * w, fus ? .16 : .3, -.09 * w] : null;
    if (hole && !fus) { const c = ell(hole, [.07 * w, .095, .062], (x, y, z) => { const t = N(x * 45, y * 45, z * 45); return t > .7 ? hex(0x8a1a1c, 1) : t < .25 ? DARK : MEAT; }, .015, true); c.hard = 1; TP.push(c); }
    const mut = Z && !o.boss || fus ? side : 0; if (mut) for (let i = 0; i < (big ? 9 : 5); i++) TP.push(ball([mut * (sh + rr(-.05, .03)), .47 + rr(-.05, .09), rr(-.03, .09)], rr(.035, .062) * (big ? 1.35 : 1), null, .035));
    if (o.boss === 'pe') for (const [p, r] of [[[.08, .38, -.1], [.08, .06, .035]], [[-.08, .38, -.1], [.08, .06, .035]], [[0, .24, -.12], [.09, .045, .03]], [[0, .15, -.13], [.08, .04, .03]], [[.2, .5, 0], [.09, .06, .1]], [[-.2, .5, 0], [.09, .06, .1]]]) { const q = ell(p, r.map(v => v * w * .95), (x, y, z) => mc(BONE, DARK, sst(.42, .3, N(x * 30, y * 50, z * 30)) * .8), .006); q.hard = 1; TP.push(q); }
    if (arm) TP.push(box([0, .335, -.112], [.115, .145, .028], TEAM), box([0, .335, .118], [.12, .16, .03], TEAM), ...both(q => [box([q * .088, .475, 0], [.026, .03, .115], GEAR), box([q * .142, .2, 0], [.018, .06, .075], GEAR)]), ...[-1, 0, 1].map(i => box([i * .076, .175, -.132], [.031, .055, .027], GEAR)), box([-.085, .43, -.146], [.022, .034, .014], GEAR), box([.0, .33, .165], [.085, .12, .03], GEAR), box([0, -.05, 0], [.142, .024, .108], GEAR));
    const dyeT = (x, y, z, nz) => {
      if (apron && z < -.02 && abs(x) < .13) return apron; if (stripe && abs(abs(x) - .125 * w) < .012) return stripe;
      if (tie && nz < 0 && abs(x) < .013 + max(0, .5 - y) * .05 && y > .16 && y < .56) return tie; if (fit.shirt != null && fit.shirt !== fit.top && z < 0 && abs(x) < (y - .16) * .19) return shirt; if (y > .535 && fit.shirt != null) return shirt;
      if (y < -.045) return hex(0x15110e); return top; };
    const neckline = y => .575 - y;
    part('torso', TP, [-.36 * w, -.13, -.26 * w, .36 * w, .66, .24 * w], big ? .018 : .0145, (x, y, z) => { const b = min(neckline(y), rag(x, y, z, 1)); return mut && !fit.keep ? min(b, (hypot(x - mut * (sh + .02), y - .5, z) - .14 * w) * 1) : b; }, { dye: dyeT, add: (g, f) => {
      if (fit.hood) cord(g, Array.from({ length: 11 }, (_, i) => { const a = -.4 + i / 10 * 3.94; return [cos(a) * .088, .545 - sin(a) * .015 + (sin(a) > 0 ? 0 : -.02), .02 + sin(a) * .085]; }), .03, cloth(top, 0, .5, 0), 8);
      if (fit.shirt != null && !fit.hood) for (const q of [1, -1]) cord(g, [[q * .055, .565, .02], [q * .05, .56, -.03], [q * .018, .535, -.062]], .0115, cloth(shirt, q * .1, .5, 0), 6);
      if (fit.badge) bead(g, [-.09 * w, .4, -.128 * w], .02, hex(0xd8b04a, 1));
      if (!Z) return;
      if (hole && !fus) { for (let i = 0; i < 4; i++) { const y = hole[1] - .06 + i * .04; cord(g, Array.from({ length: 9 }, (_, k) => { const t = k / 8 * 2 - 1; return [hole[0] + t * .072 * w, y - abs(t) * .012 + t * .01 * side, -(.112 - t * t * .012 - (hole[0] + t * .072) * (hole[0] + t * .072) * .9) * w]; }), .0085, BONE, 6); } bead(g, [hole[0] - side * .01, hole[1] + .01, -.062 * w], .03, hex(0xb8e030, 1.8), 1.2, 12, 9); }
      const front = c => [[c[0], c[1], -.5], [0, 0, 1]], back = c => [[c[0], c[1], .5], [0, 0, -1]], sideD = c => [[mut * .6, c[1], c[2]], [-mut, 0, 0]];
      boils(g, f, big ? 4 : 2, [-.12, .05, 0, .12, .45, 0], front); boils(g, f, big ? 4 : 2, [-.12, .1, 0, .12, .5, 0], back); if (mut) boils(g, f, big ? 6 : 3, [0, .42, -.04, 0, .56, .08], sideD);
      for (let i = 0; i < 7; i++) spur(g, f, [rr(-.006, .006), .1 + i * .07, .5], [0, 0, -1], .035 + (i > 3 ? .03 : 0) * rr(.6, 1.3) + (big ? .03 : 0), .011, [0, .6, 0]); // spine
      if (mut) for (let i = 0; i < (big ? 9 : 5); i++) spur(g, f, [mut * (sh + rr(-.05, .06)), .9, rr(-.04, .09)], [0, -1, 0], rr(.03, .085) * (big ? 1.6 : 1), rr(.008, .015), [mut * rr(.1, .7), .2, rr(-.3, .5)]);
      for (let i = 0; i < (o.boss || big ? 4 : 2); i++) vine(g, f, rr(-.05, .1), rr(.4, .52), rr(0, 6.28), rr(3, 6) * (i % 2 ? 1 : -1), rr(.006, .011));
      for (let i = 0; i < 5; i++) { const h = land(f, [rr(-.1, .1), rr(.05, .3), -.5], [0, 0, 1]); if (h) cord(g, [[...h.p], [h.p[0], h.p[1] - .02, h.p[2] - .008], [h.p[0], h.p[1] - rr(.05, .1), h.p[2] - .008]], .004, hex(0x7ab020, 1.4), 5); }
    } });
    // ---- pelvis, skirt ----
    const PP = [ell([0, -.01, .005], [.13 * w, .11, .096 * w], null, .03), ...both(q => [ell([q * .06, -.05, .045], [.07 * w, .075, .065 * w], null, .03)])];
    if (skirt) { const s = { c: skirt, k: .02, d: (x, y, z) => { const t = cl((.06 - y) / .4), a = Math.atan2(z, x), r = mix(.125, .2, t) + sin(a * 14) * .007 * t, d = hypot(x, z * 1.18) - r; return max(d, y - .07, -.33 - y + (Z ? (N(x * 20, 0, z * 20) - .5) * .12 : 0)) * .8; } }; s.c = (x, y, z) => cloth(mc(skirt, [0, 0, 0, 0], .28 - .28 * sin(Math.atan2(z, x) * 14)), x, y, z); s.hard = 1; PP.push(s); }
    part('hips', PP, [-.27 * w, skirt ? -.37 : -.16, -.23 * w, .27 * w, .12, .23 * w], .016, () => 1, { dye: (x, y) => y > .055 ? hex(0x15110e) : legC });
    // ---- legs ----
    for (const q of [1, -1]) {
      const L = q > 0 ? 'R' : 'L', lw = w * (o.boss === 'coach' ? .88 : 1), bare = !!skirt, cut = Z && torn > .3 && R() < .45 ? rr(-.34, -.15) : -9;
      part('thigh' + L, [...(arm ? [box([q * .078, -.19, 0], [.022, .07, .045], GEAR)] : []), cap([q * -.004, .02, .004], [0, -.39, 0], .083 * lw, .053 * lw, null, .02), ell([0, -.16, -.018], [.062 * lw, .17, .062 * lw], null, .03), ball([0, -.4, -.006], .054 * lw, null, .02)], [-.13 * w, -.48, -.12 * w, .13 * w, .13, .12 * w], .0155, (x, y, z) => bare ? -1 : min(rag(x, y, z, 3 + q), cut > -9 ? y - cut : 1), { dye: () => legC });
      const ft = (x, y, z) => mc(shoe, hex(0xd8d4cc), y < -.487 ? .8 : 0), sh1 = cap([0, -.462, .028], [0, -.474, -.115], .04 * sqrt(lw), .036 * sqrt(lw), ft, .02), sd1 = sh1.d; sh1.hard = 1; sh1.d = (x, y, z) => max(sd1(x, y, z), -.5 - y);
      part('shin' + L, [cap([0, .01, 0], [0, -.43, .012], .051 * lw, .034 * lw, null, .02), ell([0, -.13, .026], [.047 * lw, .105, .043 * lw], null, .03), sh1, ...(arm ? [box([0, -.0, -.05], [.042, .055, .018], TEAM), box([0, -.17, -.042], [.034, .08, .014], GEAR)] : [])], [-.1 * w, -.52, -.19, .1 * w, .08, .11], .0135, (x, y, z) => bare ? (y < -.2 ? rag(x, y, z, 6) : -1) : min(y + .452, cut > -9 ? -1 : rag(x, y, z, 5 + q) + .05), { dye: () => bare ? sock : legC, add: (g, f) => { if (Z) { boils(g, f, 1, [0, 0, 0, 0, 0, 0], () => [[q * .4, rr(-.3, -.05), rr(-.02, .02)], [-q, 0, 0]]); if (R() < .5) { spur(g, f, [0, rr(-.2, -.08), -.4], [0, 0, 1], .06, .01, [0, .5, 0]); } } } });
    }
    // ---- arms: up/fore are unit length along +y in the rig, so y is divided out at the end ----
    for (const q of [1, -1]) {
      const L = q > 0 ? 'R' : 'L', club = big && !o.boss && q === side ? 1.75 : fus ? 1.35 : 1, aw = (big ? 1.4 : 1) * club * (o.boss === 'coach' ? .9 : 1), short = fit.sleeves === 'short' || apron || (Z && torn > .35 && R() < .7), sx = short ? rr(.12, .22) : 9;
      part('up' + L, [...(arm ? [box([q * .022, .06, 0], [.04, .062, .055], TEAM, .006, .02)] : []), cap([0, .01, 0], [0, .3, 0], .043 * aw, .034 * aw, null, .02), ell([0, .035, 0], [.047 * aw, .075, .049 * aw], null, .03), ell([0, .17, -.006], [.039 * aw, .08, .041 * aw], null, .03)], [-.09 * aw, -.09, -.09 * aw, .09 * aw, .36, .09 * aw], .0125 * sqrt(aw), (x, y, z) => mut === q && big ? -1 : min(sx - y, rag(x, y, z, 8 + q) + .06), { dye: (x) => stripe && abs(x) < .01 ? stripe : top });
      part('fo' + L, [...(arm ? [box([0, .16, -.006], [.043, .055, .043], GEAR, .006, .016)] : []), cap([0, 0, 0], [0, .285, 0], .042 * aw, .0275 * aw * (club > 1.5 ? 1.5 : 1), null, .02), ell([0, .08, 0], [.044 * aw, .09, .042 * aw], null, .03)], [-.085 * aw, -.06, -.085 * aw, .085 * aw, .34, .085 * aw], .0118 * sqrt(aw), (x, y, z) => short ? -1 : min(.262 - y, rag(x, y, z, 11 + q)), { dye: () => top, add: (g, f) => { if (!Z) return; boils(g, f, club > 1.5 ? 4 : 1, [0, 0, 0, 0, 0, 0], () => { const a = rr(0, 6.28); return [[cos(a) * .4, rr(.05, .25), sin(a) * .4], [-cos(a), 0, -sin(a)]]; }); for (let i = 0; i < (club > 1.3 ? 8 : o.boss ? 4 : 1); i++) { const a = rr(0, 6.28); spur(g, f, [cos(a) * .4, rr(.04, .24), sin(a) * .4], [-cos(a), 0, -sin(a)], rr(.03, .07) * sqrt(aw), .009 * sqrt(aw), [0, -.6, 0]); } } });
      // hand: a closed fist for those who hold things, long hooked fingers for the infected
      const k = sqrt(aw) * (club > 1.5 ? 1.25 : 1), H = [], cl0 = Z ? 1 : 0, len = o.boss === 'coach' ? 1.5 : fus ? 1.35 : 1.12;
      if (!cl0) { H.push(ell([0, -.004, .012], [.036, .044, .042], null, .02), cap([0, 0, .03], [0, .0, .065], .03, .029, null, .02)); for (let i = 0; i < 4; i++) { const y = .032 - i * .0205; H.push(cap([q * .03, y, -.004], [q * .018, y, -.036], .0105, .0105, null, .006), cap([q * .018, y, -.036], [-q * .022, y, -.03], .0102, .0095, null, .006)); } H.push(cap([-q * .018, .034, .02], [-q * .008, .044, -.024], .012, .0105, null, .008)); }
      else { H.push(ell([0, 0, -.028 * k], [.04 * k, .021 * k, .05 * k], null, .02), cap([0, 0, .035], [0, 0, -.02], .03 * k, .03 * k, null, .02)); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .0215 * k, a = (i - 1.5) * .16; H.push(cap([x, .004, -.065 * k], [x + a * .045 * k, -.004, (-.065 - .042 * len) * k], .0112 * k, .0096 * k, null, .008), cap([x + a * .045 * k, -.004, (-.065 - .042 * len) * k], [x + a * .07 * k, -.03 * k, (-.065 - .072 * len) * k], .0092 * k, .0072 * k, null, .006)); } H.push(cap([-q * .032 * k, 0, -.02 * k], [-q * .062 * k, -.012 * k, -.068 * k], .013 * k, .009 * k, null, .012)); }
      if (arm) for (const p of H) { p.c = GEAR; p.hard = 1; }
      part('hand' + L, H, cl0 ? [-.1 * k, -.075 * k, -.2 * k, .1 * k, .05 * k, .08] : [-.06, -.07, -.065, .06, .07, .105], .0072 * k, null, { add: g => { if (!cl0) return; for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .0215 * k, a = (i - 1.5) * .16; cone(g, [x + a * .07 * k, -.03 * k, (-.065 - .072 * len) * k], [a * .3, -.75, -.7], (o.boss ? .055 : .026) * k, .0065 * k, hex(0x2a221a, .6), 5); } } }, 1.6);
    }
    // ---- the fusion: the bodies that grew into it ----
    if (fus) {
      const M = [ell([0, 1.12, .08], [.4, .36, .26], null, .08), ell([.2, .86, .02], [.26, .24, .24], null, .08), ell([-.22, .9, .06], [.24, .26, .24], null, .08), ell([0, 1.42, .16], [.32, .2, .2], null, .08), ell([.34, 1.4, .1], [.17, .17, .17], null, .08), ell([-.36, 1.34, .1], [.18, .19, .18], null, .08)];
      for (let i = 0; i < 26; i++) { const a = rr(0, 6.28), b = rr(-1, 1); M.push(ball([cos(a) * .36 * sqrt(1 - b * b), 1.12 + b * .36, .1 + sin(a) * .24 * sqrt(1 - b * b)], rr(.04, .09), null, .05)); }
      const faces = [[.3, 1.36, -.02, 1.15], [-.34, 1.26, -.06, 1.05], [.16, .84, -.19, .95], [-.14, .78, -.17, .85], [.02, 1.62, .04, .9]];
      for (const [x, y, z, s] of faces) M.push(...headPrims(s, x, y, z, true).slice(0, -1).map(p => (p.k = max(p.k, .012), p)));
      const cav = ell([0, 1.12, -.3], [.18, .18, .19], (x, y, z) => { const t = N(x * 30, y * 30, z * 30); return t > .62 ? hex(0x9a1c14, 1.35) : t < .3 ? DARK : MEAT; }, .03, true); cav.hard = 1; M.push(cav);
      part('mass', M, [-.62, .52, -.36, .62, 1.86, .46], .0215, null, { add: (g, f) => {
        for (const [x, y, z, s] of faces) { for (const q of [1, -1]) { bead(g, [x + q * .032 * s, y + .027 * s, z - .086 * s], .015 * s, hex(0xc8b060, 1), 1, 10, 8); bead(g, [x + q * .032 * s, y + .027 * s, z - .098 * s], .0065 * s, EMBER, 1, 8, 6); } for (let i = 0; i < 7; i++) { const t = i / 6 * 2 - 1; cone(g, [x + t * .022 * s, y - .022 * s, z - .1 * s], [0, -1, -.1], .018 * s, .004 * s, BONE, 5); cone(g, [x + t * .02 * s, y - .07 * s, z - .096 * s], [0, 1, -.1], .016 * s, .004 * s, BONE, 5); } }
        for (let i = 0; i < 26; i++) { const a = rr(0, 6.28); spur(g, f, [cos(a) * 1.2, rr(.9, 1.6), .1 + sin(a) * 1.2], [-cos(a), 0, -sin(a)], rr(.06, .2), rr(.012, .024), [0, rr(.2, 1), 0]); }
        boils(g, f, 22, [0, .7, 0, 0, 1.55, 0], c => { const a = rr(0, 6.28); return [[cos(a) * 1.2, c[1], .1 + sin(a) * 1.2], [-cos(a), 0, -sin(a)]]; });
        for (let v = 0; v < 9; v++) { const pts = [], y0 = rr(.7, 1), y1 = rr(1.2, 1.6), a0 = rr(0, 6.28), tw = rr(2, 5) * (v % 2 ? 1 : -1); for (let i = 0; i <= 34; i++) { const t = i / 34, a = a0 + tw * t, h = land(f, [cos(a) * 1.2, mix(y0, y1, t), .1 + sin(a) * 1.2], [-cos(a), 0, -sin(a)]); if (h && !(abs(h.p[0]) < .16 && abs(h.p[1] - 1.12) < .16 && h.p[2] < 0)) pts.push(h.p); } if (pts.length > 6) cord(g, pts, rr(.012, .024), hex(0x2a0f16, 1), 7); }
      } });
    }
    for (const k in out) if (k.startsWith('up') || k.startsWith('fo')) { const g = out[k]; for (let i = 1; i < g.p.length; i += 3) g.p[i] /= .3; for (let i = 0; i < g.n.length; i += 3) { g.n[i + 1] *= .3; const l = hypot(g.n[i], g.n[i + 1], g.n[i + 2]) || 1; g.n[i] /= l; g.n[i + 1] /= l; g.n[i + 2] /= l; } }
    return out;
  }
  // the far-away version shares the vertices: corners that fall in the same small cell become one
  function lod(g, k) { const c = k === 'head' ? .021 : k === 'mass' ? .045 : .029, sy = k.startsWith('up') || k.startsWith('fo') ? .3 : 1, M = new Map(), n = g.p.length / 3, rep = new Int32Array(n), out = []; for (let i = 0; i < n; i++) { const q = floor(g.p[i * 3] / c + .5) * 73856093 ^ floor(g.p[i * 3 + 1] * sy / c + .5) * 19349663 ^ floor(g.p[i * 3 + 2] / c + .5) * 83492791; const m = M.get(q); if (m === undefined) { M.set(q, i); rep[i] = i; } else rep[i] = m; } for (let i = 0; i < g.i.length; i += 3) { const a = rep[g.i[i]], b = rep[g.i[i + 1]], d = rep[g.i[i + 2]]; if (a !== b && b !== d && a !== d) out.push(a, b, d); } return out; }
  const pack = o => { const r = {}; for (const k in o) r[k] = { l: new (o[k].p.length / 3 > 65535 ? Uint32Array : Uint16Array)(lod(o[k], k)), p: new Float32Array(o[k].p), n: new Float32Array(o[k].n), c: new Float32Array(o[k].c), u: new Float32Array(o[k].u), i: o[k].p.length / 3 > 65535 ? new Uint32Array(o[k].i) : new Uint16Array(o[k].i) }; return r; };
  return spec => pack(make(spec));
}

// ---- main-thread side ----
const DONE = new Map(), WAIT = new Map(); let worker, local = null;
const toGeo = parts => { const r = {}; for (const k in parts) { const q = parts[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(q.c, 4)); g.setAttribute('uv', new THREE.BufferAttribute(q.u, 2)); g.setIndex(new THREE.BufferAttribute(q.i, 1)); g.computeBoundingSphere(); const f = new THREE.BufferGeometry(); for (const a in g.attributes) f.setAttribute(a, g.attributes[a]); f.setIndex(new THREE.BufferAttribute(q.l, 1)); f.boundingSphere = g.boundingSphere; g.lod = f; r[k] = g; } return r; };
const keyOf = s => JSON.stringify(s);
// make a figure ahead of time, off the main thread
export function presculpt(specs) {
  if (worker === undefined) { try { const u = URL.createObjectURL(new Blob([`const f=(${core})();onmessage=e=>{const r=f(e.data.s),t=[];for(const k in r)for(const a in r[k])t.push(r[k][a].buffer);postMessage({k:e.data.k,r},t)}`], { type: 'text/javascript' })); worker = new Worker(u); worker.onmessage = e => { if (!DONE.has(e.data.k)) DONE.set(e.data.k, toGeo(e.data.r)); WAIT.delete(e.data.k); }; worker.onerror = () => { worker = null; WAIT.clear(); }; } catch (e) { worker = null; } }
  for (const s of specs) { const k = keyOf(s); if (DONE.has(k) || WAIT.has(k) || !worker) continue; WAIT.set(k, 1); worker.postMessage({ k, s }); }
}
export const sculptReady = specs => specs.every(s => DONE.has(keyOf(s)));
export function sculpt(s) { const k = keyOf(s); let g = DONE.get(k); if (!g) { local ||= core(); g = toGeo(local(s)); DONE.set(k, g); } return g; }

// skin / cloth material: vertex alpha carries wetness (0…1) and glow (above 1)
let detail = null;
function detailMaps() {
  if (detail) return detail; const S = 256, mk = (draw, srgb) => { const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const spots = Array.from({ length: 520 }, () => [Math.random() * S, Math.random() * S, 1 + Math.random() * 7, Math.random()]);
  const draw = (g, base, lo, hi) => { g.fillStyle = base; g.fillRect(0, 0, S, S); for (const [x, y, r, k] of spots) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -8 || x + dx > S + 8 || y + dy < -8 || y + dy > S + 8) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, k > .5 ? hi : lo); q.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } };
  return detail = { map: mk(g => draw(g, '#e4e4e4', 'rgba(120,115,115,.5)', 'rgba(255,255,255,.55)'), true), bump: mk(g => draw(g, '#808080', 'rgba(20,20,20,.7)', 'rgba(240,240,240,.7)'), false) };
}
const patch = ( team, rim ) => s => {
  s.uniforms.uRim = { value: rim };
  s.uniforms.uTeam = { value: team };
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= mix( vColor.rgb, vColor.rgb * uTeam, clamp( -vColor.a * 5., 0., 1. ) );').replace('#include <common>', '#include <common>\nuniform vec3 uTeam;\nuniform float uRim;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, .2, clamp( vColor.a, 0., 1. ) );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * max( vColor.a - 1.08, 0. ) * 1.5; { float rm = 1. - clamp( dot( normal, normalize( vViewPosition ) ), 0., 1. ); totalEmissiveRadiance += ( vColor.rgb * .5 + vec3( .03, .035, .04 ) ) * uRim * ( rm * rm * rm + .12 ); }');
};
export function bodyMat(z = true, team = 0xffffff) { const d = z && detailMaps(), m = new THREE.MeshStandardMaterial({ vertexColors: true, map: d ? d.map : null, bumpMap: d ? d.bump : null, bumpScale: 1.6, roughness: .84, metalness: 0 }), tc = new THREE.Color(team); m.userData = {}; m.onBeforeCompile = patch(tc, z ? 1.5 : .5); m.customProgramCacheKey = () => 'sculpt3'; return m; }

const nothing = new THREE.BufferGeometry(); nothing.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
export function buildSculpt(s, team) {
  const G = sculpt(s), mat = bodyMat(!!s.z, team), g = new THREE.Group(), grp = (p, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); p.add(o); return o; }, put = (p, k, sh = true) => { const m = new THREE.Mesh(G[k], mat); m.castShadow = sh; m.receiveShadow = true; p.add(m); parts.push({ m, hi: G[k], lo: G[k].lod, sh }); return m; }, parts = [];
  const w = s.bulk || 1, hipX = .083 * Math.sqrt(w), hips = grp(g, 0, .95, 0); put(hips, 'hips'); const mass = s.boss === 'fusion' ? put(g, 'mass') : null;
  const legs = [], knees = []; for (const q of [-1, 1]) { const L = q > 0 ? 'R' : 'L', hip = grp(g, q * hipX, .9, 0); put(hip, 'thigh' + L); const knee = grp(hip, 0, -.4, 0); put(knee, 'shin' + L); legs.push(hip); knees.push(knee); }
  const torso = grp(g, 0, 1, 0); put(torso, 'torso'); const head = grp(g, 0, 1.62, 0); put(head, 'head'); const arms = grp(g, 0, 1.38, 0), shx = (w > 1.15 ? .235 : s.fit.skirt != null ? .158 : .172);
  const arm = q => { const L = q > 0 ? 'R' : 'L', e = () => { const m = new THREE.Mesh(nothing, mat); m.visible = false; arms.add(m); return m; }, hand = grp(arms, 0, 0, 0); put(hand, 'hand' + L, false); return { up: put(arms, 'up' + L), fo: put(arms, 'fo' + L), el: e(), pad: e(), hand, sh: new V3(q * shx, .085, .01) }; };
  const armR = arm(1), armL = arm(-1);
  return { g, legs, knees, head, torso, arms, armR, armL, mats: [mat], visor: null, human: true, sculpted: true, G, mat, lodN: 0, mass, setLod(n) { if (n === this.lodN) return; this.lodN = n; for (const p of parts) { p.m.geometry = n ? p.lo : p.hi; p.m.castShadow = p.sh && n < 2; } } };
}
