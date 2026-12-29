// What the older rooms of the base and the new corners of the range can be used for (the actions live in base.js).
import * as THREE from '../three.module.js';
const V3 = THREE.Vector3;
export function buildUses(info, { use }) {
  const U = (x, y, z, title, sub, act, o = {}) => use({ p: new V3(x, y, z), r: 1.7, title, sub, act, ...o }), F2 = 4.2;
  const seat = (x, y, z, ry, r = 1.2) => U(x + Math.sin(ry) * .8, y, z + Math.cos(ry) * .8, '앉기', '', 'sit', { seat: [x, y + .5, z, Math.atan2(-Math.sin(ry), -Math.cos(ry))], r });
  U(0, 0, 4.9, '본부 안내도', '원하는 곳으로 이동', 'guide', { r: 2 }); U(0, 0, 18.4, '조작법', '키 모아 보기', 'help', { r: 2 });
  for (const s of [-1, 1]) seat(s * 9.5, 0, 4.4, -s * Math.PI / 2);
  U(0, 0, -21, '동력로', '조명 모드 바꾸기', 'reactor', { r: 1.9 });
  U(0, 0, -32.6, '작전 지도', '모드 · 맵 고르기', 'menu', { tab: 'match', r: 1.8 }); for (const x of [-8, 8]) for (const z of [-33, -35.4]) seat(x, 0, z, 0, 1.3);
  U(30.5, 0, -3.6, '작전 지구본', '온라인 접속', 'menu', { tab: 'online', r: 1.8 }); U(33, 0, 9.7, '통신 콘솔', '온라인 상태', 'menu', { tab: 'online', r: 2.2 }); U(37.6, 0, 8.6, '서버', '연결 점검', 'server', { r: 1.6 }); U(37.6, 0, -8.6, '서버', '연결 점검', 'server', { r: 1.6 });
  U(34, 0, -24.5, '실험대', '부패의 씨앗 심기', 'inv', { r: 2 }); [[30.5, -19], [34, -19], [37.5, -19], [30.5, -33], [37.5, -33]].forEach(([x, z]) => U(x, 0, z + (z > -26 ? -1.7 : 1.7), '표본 탱크', '자극 주기', 'tank', { at: new V3(x, 1.9, z), r: 1.3 }));
  U(-36.8, 0, -8, '책 읽기', '전투 요령', 'book', { r: 1.6 });
  for (const [x, z] of [[-21.4, -9], [-21.4, -14], [21.4, -9], [21.4, -14], [-18.6, 8], [18.6, 8]]) U(x - Math.sign(x) * (Math.abs(x) > 20 ? 1 : -1), 0, z, '사물함', '장비 고르기', 'menu', { tab: 'load', r: 1.2 });
  // training wing
  for (let i = 0; i < 4; i++) U(48 + i * 2.4, 0, 16.4, '러닝머신', '10초 달리기', 'arcade', { id: 'tread', r: 1.1 });
  for (const x of [60, 64]) U(x, 0, 15.6, '벤치 프레스', '무게 올리기', 'arcade', { id: 'lift', r: 1.3 });
  for (let i = 0; i < 3; i++) U(49 + i * 2.6, 0, 9.4, '샌드백', '10초 콤보', 'arcade', { id: 'bag', r: 1.2, bag: i });
  U(66.2, .3, 14, '링 스파링', '근접 1대1 · 3점', 'spar', { r: 1.9 }); info.ring = { x0: 67.2, x1: 71.8, z0: 11.7, z1: 16.3, y: .76 };
  U(57.4, 0, 2, '워커 시동', '', 'walker', { r: 2 }); for (const x of [47.4, 51.2]) U(x, 0, -11.9, '작업대', '장비 고르기', 'menu', { tab: 'load', r: 1.7 }); U(65.9, 0, -9, '차량 리프트', '올리기 · 내리기', 'buggy', { r: 1.8 });
  for (const x of [50, 56, 62]) for (const z of [16.2, 12.8]) U(x, F2, z - 1.6, 'CCTV', '카메라 돌려 보기', 'cctv', { r: 1.6 }); U(71.5, F2, 12.2, '작전 홀로그램', '매치 시작', 'menu', { tab: 'match', r: 1.6 });
  for (let i = 0; i < 6; i++) U(48.4 + i * 4.2, F2, -9.9, '전시품', '내 기록 보기', 'exhibit', { n: i, r: 1.4 }); for (const x of [50, 56, 62]) seat(x, F2, -6.8, Math.PI, 1.1); seat(72.8, F2, 2, -Math.PI / 2, 1.3);
  U(4, 0, -49.2, '훈련 안내판', '코스로 바로 이동', 'range', { r: 1.7 });
}
export function buildRange(info, C) {
  const { addBox, dbox, label, MS, padZone, paint, scrM, group } = C, TO = '#ff5a1f', TT = '#2de2c9', TP = '#b46bff', TY = '#ffd166';
  { const o = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .6), scrM('훈련 안내판', 'G', TT)); o.position.set(4, 1.5, -48.1); o.rotation.y = Math.PI; o.position.z = -48.12; group.add(o); dbox(4, 1.05, -48.06, 2.1, .9, .08, MS.black, false); }
  padZone(-21, -49.8, TT, '조준 훈련', '30초 · 뜨는 표적', 'drill:aim', info.zones); padZone(9, -49.8, TO, '클레이 사격', '날아가는 접시 20개', 'drill:clay', info.zones); padZone(21, -49.8, TP, '추적 훈련', '20초 · 조준 유지', 'drill:track', info.zones);
  const court = (X, Z, w, d, col, text, sub, gz) => { // a walled court with a wide way in on the side nearer the base
    for (const s of [-1, 1]) { addBox(X + s * w / 2, 0, Z, .5, 3.4, d + .5, 'wall2'); addBox(X + s * (w / 4 + 1.25), 0, gz, w / 2 - 2.5, 3.4, .5, 'wall2'); dbox(X + s * w / 2, 3.4, Z, .56, .08, d + .56, col, false); dbox(X + s * 2.4, 3.4, gz, .2, 1, .2, col, false); } addBox(X, 0, Z - d / 2, w, 3.4, .5, 'wall2'); dbox(X, 3.4, Z - d / 2, w, .08, .56, col, false); label(text, sub, sub.c || TO, X, 5.6, gz, 4); };
  { // 1 v 1 against a thinking dummy
    const X = -60, Z = -157, w = 28, d = 32; court(X, Z, w, d, MS.glowO, '1대1 경기장', 'G로 난이도 고르기', Z + d / 2); paint(X, Z, w - 1, d - 1, MS.paintO); info.duel = { x0: X - w / 2 + .5, x1: X + w / 2 - .5, z0: Z - d / 2 + .5, z1: Z + d / 2 - .5, y: 0 };
    for (const [x, z, a, h, b] of [[0, 0, 5, 1.2, 1.2], [0, 0, 1.2, 2.8, 5], [-8, 7, 3.4, 1.2, .8], [8, -7, 3.4, 1.2, .8], [-8.5, -6, .8, 2.4, 4], [8.5, 6, .8, 2.4, 4], [-3.5, -11, 2, 2, 2], [3.5, 11, 2, 2, 2]]) addBox(X + x, 0, Z + z, a, h, b, h === 2 ? 'crate' : 'low');
    C.use({ p: new V3(X + 3.6, 0, Z + d / 2 + 1.4), r: 2.4, title: '1대1 신청', sub: '더미와 3점 먼저', act: 'duel' }); dbox(X + 3.6, 0, Z + d / 2 + .5, .9, 1.2, .4, MS.black, false); dbox(X + 3.6, .8, Z + d / 2 + .72, .7, .34, .02, MS.glowO, false); }
  { // dummies that hit back
    const X = 60, Z = -157, w = 28, d = 32; court(X, Z, w, d, MS.glowT, '반격 더미', '들어가면 공격해요', Z + d / 2); paint(X, Z, w - 1, d - 1, MS.paintT); info.counter = { x0: X - w / 2 + .5, x1: X + w / 2 - .5, z0: Z - d / 2 + .5, z1: Z + d / 2 - .5, y: 0 };
    for (const [x, z, a, h, b] of [[-6, 8, 3, 1.2, .8], [6, 8, 3, 1.2, .8], [0, 3, 1, 2.6, 3], [-9, 0, .8, 1.2, 4], [9, 0, .8, 1.2, 4], [-4.5, -4, 3, 1.2, .8], [4.5, -4, 3, 1.2, .8]]) addBox(X + x, 0, Z + z, a, h, b, h > 2 ? 'crate' : 'low');
    for (const [x, z, k] of [[-9, -12, 'gun'], [0, -13, 'gun'], [9, -12, 'gun'], [-5, -7.5, 'rush'], [5, -7.5, 'rush'], [0, -8.5, 'lob']]) info.dummies.push({ p: new V3(X + x, 0, Z + z), yaw: Math.PI, atk: k }); }
}
