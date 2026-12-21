// In-game accounts with no server and no sign-up anywhere: nickname + PIN profiles kept in this browser
// (several students can share one school computer), plus an account code that carries progress to another computer.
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
const okPin = p => /^\d{4,8}$/.test(p);

const ADMK = 'blitzduel_admins';
const admins = () => { try { return JSON.parse(ls.get(ADMK)) || []; } catch (e) { return []; } };
export const isAdmin = () => admins().includes(currentAccount() || '#guest');
export function grantAdmin() { const a = admins(), k = currentAccount() || '#guest'; if (!a.includes(k)) { a.push(k); ls.set(ADMK, JSON.stringify(a)); } }
export function list() { return Object.keys(all()); }
export async function register(name, pin) {
  name = clean(name); if (name.length < 2) return '닉네임은 2~12자로 정해 주세요';
  if (!okPin(pin)) return 'PIN은 숫자 4~8자리예요'; const a = all(); if (a[name]) return '이 컴퓨터에 이미 있는 닉네임이에요. 로그인해 주세요';
  a[name] = { h: await pinHash(name, pin), t: Date.now() }; keep(a);
  // a guest who signs up keeps the coins and items earned so far
  if (!currentAccount()) { const g = ls.get(SHOP); if (g) { ls.set(SHOP + ':' + name, g); ls.del(SHOP); } }
  ls.set(CUR, name); return '';
}
export async function login(name, pin) {
  name = clean(name); const a = all()[name]; if (!a) return '이 컴퓨터에 없는 계정이에요. 새로 만들거나 계정 코드로 가져오세요';
  if (a.h !== await pinHash(name, pin)) return 'PIN이 틀렸어요'; ls.set(CUR, name); return '';
}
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
  if (d.h !== await pinHash(n, pin)) return 'PIN이 틀렸어요';
  const a = all(); a[n] = { h: d.h, t: Date.now() }; keep(a);
  if (typeof d.s === 'string' && d.s) { try { JSON.parse(d.s); ls.set(SHOP + ':' + n, d.s); } catch (e) { } }
  ls.set(CUR, n); if (d.a) grantAdmin(); return '';
}
