// In-game accounts with no server and no sign-up anywhere: nickname + password. Progress is kept in this browser
// (several students can share one school computer) and, encrypted, in a cloud record that the same nickname +
// password finds again on any computer (see cloud.js). The last account used here stays signed in.
const ACC = 'blitzduel_accounts', CUR = 'blitzduel_cur', SHOP = 'blitzduel_shop1';
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } }, del: k => { try { localStorage.removeItem(k); } catch (e) { } } };
const all = () => { try { return JSON.parse(ls.get(ACC)) || {}; } catch (e) { return {}; } };
const keep = a => ls.set(ACC, JSON.stringify(a));
const clean = n => String(n || '').trim().replace(/[\u0000-\u001f<>"'`&]/g, '').slice(0, 12);
export const currentAccount = () => { const c = ls.get(CUR) || ''; return c && all()[c] ? c : ''; };
export const shopKey = () => { const a = currentAccount(); return a ? SHOP + ':' + a : SHOP; };
async function pinHash(name, pin) {
  const s = 'blitzduel|' + name + '|' + pin;
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return 'f' + h.toString(16); }
}
const b64e = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const sum = s => { let h = 7; for (const c of s) h = (h * 131 + c.charCodeAt(0)) >>> 0; return h.toString(36).slice(-4); };
const okPin = p => typeof p === 'string' && p.length >= 4 && p.length <= 32;
let cloud = null, pendingNew = ''; const C = () => cloud || (cloud = import('./cloud.js').catch(() => null));

const ADMK = 'blitzduel_admins';
const admins = () => { try { return JSON.parse(ls.get(ADMK)) || []; } catch (e) { return []; } };
export const isAdmin = () => admins().includes(currentAccount() || '#guest');
export function grantAdmin() { const a = admins(), k = currentAccount() || '#guest'; if (!a.includes(k)) { a.push(k); ls.set(ADMK, JSON.stringify(a)); } const e = all()[k]; if (e) { e.sync = '#'; const b = all(); b[k] = e; keep(b); pushSoon(500); } }
export function list() { return Object.keys(all()); }
function adopt(name, pin, keys, data) {
  const a = all(); a[name] = Object.assign(a[name] || {}, { h: a[name] && a[name].h || '', k: keys && { sk: keys.sk, ek: keys.ek, pk: keys.pk }, t: Date.now() });
  if (data && typeof data.s === 'string') { try { JSON.parse(data.s); ls.set(SHOP + ':' + name, data.s); a[name].sync = data.s; } catch (e) { } }
  keep(a); if (data && data.a) { const ad = admins(); if (!ad.includes(name)) { ad.push(name); ls.set(ADMK, JSON.stringify(ad)); } }
  ls.set(CUR, name);
}
// One button does it all: an account on this computer is checked against its password; otherwise the cloud record
// for nickname + password is fetched; with none anywhere a new account is made (guest progress moves into it).
export async function login(name, pin, onNote = () => { }) {
  name = clean(name); if (name.length < 2) return '닉네임은 2~12자로 정해 주세요';
  if (!okPin(pin)) return '비밀번호는 4~32자로 정해 주세요';
  const h = await pinHash(name, pin), loc = all()[name], wrongLocal = !!(loc && loc.h && loc.h !== h);
  const lib = await C(); let keys = null, got = null;
  if (lib) { keys = lib.deriveKeys(name, pin); onNote('계정을 찾는 중…'); try { got = await lib.load(keys); } catch (e) { got = null; } }
  const found = got && got.data && got.data.n && clean(got.data.n) === name;
  if (wrongLocal && !found) return '비밀번호가 틀렸어요';
  if (!loc && !found && pendingNew !== name + h) { pendingNew = name + h; return '처음 보는 닉네임·비밀번호예요. 이대로 새 계정을 만들려면 로그인을 한 번 더 누르세요 (오타가 없는지 확인!)'; }
  pendingNew = '';
  const a = all(); const mine = wrongLocal ? {} : (a[name] || {}); mine.h = h; a[name] = mine; keep(a);
  const localS = ls.get(SHOP + ':' + name);
  if (found) {
    // newer cloud progress wins unless this computer has unsynced changes since the last sync
    const dirty = localS && localS !== mine.sync;
    if (!localS || !dirty || (got.data.t || 0) > (mine.t || 0)) adopt(name, pin, keys, got.data); else adopt(name, pin, keys, null);
    pushSoon(0); return '';
  }
  if (!loc) {
    if (got && got.reached === 0) onNote('클라우드에 연결하지 못해 이 컴퓨터에만 저장해요 (나중에 자동 동기화)');
    if (!currentAccount()) { const g = ls.get(SHOP); if (g) { ls.set(SHOP + ':' + name, g); ls.del(SHOP); } }
  }
  adopt(name, pin, keys, null); pushSoon(0); return '';
}
export const register = login;
// ---- cloud sync of the signed-in account's progress
let pushT = 0, pushing = false;
export function pushSoon(ms = 4000) { clearTimeout(pushT); pushT = setTimeout(push, ms); }
export async function push() {
  const n = currentAccount(); if (!n || pushing) return; const a = all(), e = a[n]; if (!e || !e.k) return;
  const s = ls.get(SHOP + ':' + n) || ''; if (s === e.sync) return;
  const lib = await C(); if (!lib) return; pushing = true;
  try { const ok = await lib.save(e.k, { n, s, a: admins().includes(n) ? 1 : 0, t: Date.now() }); if (ok > 0) { const b = all(); if (b[n]) { b[n].sync = s; b[n].t = Date.now(); keep(b); } } } catch (er) { }
  pushing = false;
}
export const cloudReady = () => { const n = currentAccount(); return !!(n && all()[n] && all()[n].k); };
export function logout() { ls.del(CUR); }
export function remove(name) { const a = all(); delete a[name]; keep(a); ls.del(SHOP + ':' + name); if (ls.get(CUR) === name) ls.del(CUR); }
export function exportCode() {
  const n = currentAccount(); if (!n) return '';
  const body = b64e(JSON.stringify({ n, h: all()[n].h, s: ls.get(SHOP + ':' + n) || '', a: admins().includes(n) ? 1 : 0 })); return 'BD1-' + body + '-' + sum(body);
}
export async function importCode(code, pin) {
  const m = /^BD1-([A-Za-z0-9_-]+)-([a-z0-9]{1,4})$/.exec(String(code || '').replace(/\s+/g, '')); if (!m || sum(m[1]) !== m[2]) return '계정 코드가 올바르지 않아요 (전부 복사했는지 확인)';
  let d; try { d = JSON.parse(b64d(m[1])); } catch (e) { return '계정 코드가 올바르지 않아요'; }
  const n = clean(d.n); if (!n || typeof d.h !== 'string') return '계정 코드가 올바르지 않아요';
  if (d.h !== await pinHash(n, pin)) return '비밀번호가 틀렸어요';
  const a = all(); a[n] = { h: d.h, t: Date.now() }; keep(a);
  if (typeof d.s === 'string' && d.s) { try { JSON.parse(d.s); ls.set(SHOP + ':' + n, d.s); } catch (e) { } }
  ls.set(CUR, n); if (d.a) grantAdmin(); return '';
}
