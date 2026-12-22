# BLITZ DUEL

브라우저 아레나 FPS (three.js). 봇 대전 1v1~5v5, FFA/TDM/건게임, 연습장, 상점, 온라인 대전.

## 혼자 플레이 (오프라인)
- `blitz-duel-standalone.html` 파일을 더블클릭하면 바로 실행됩니다 (인터넷 불필요).
- 또는 이 폴더에서 아무 정적 서버나 실행: `python3 -m http.server 8000` → http://localhost:8000

## 웹사이트로 플레이 (GitHub Pages · 무료 · 가입 없음)

이 저장소를 GitHub Pages로 켜면 `https://<아이디>.github.io/blitz-duel/` 링크 하나로 누구나 바로 플레이할 수 있어요.
온라인 탭에서 같은 방 코드를 넣으면 서버 없이 서로 직접 연결(P2P)돼요. 처음 서로를 찾을 때만 무료 공개 중계(Nostr 릴레이, 443 포트)를 씁니다.
학교·회사 네트워크가 기기 간 연결을 막으면 온라인 대전이 안 될 수 있어요 (봇전·연습장은 항상 가능).

계정 탭: 닉네임 + 비밀번호로 로그인 (가입 절차 없음, 처음이면 그대로 새 계정). 진행 상황은 암호화되어 공개 Nostr 릴레이에 저장되므로 다른 컴퓨터에서도 같은 닉네임·비밀번호로 이어서 할 수 있고, 한 번 로그인한 컴퓨터는 자동으로 로그인돼요. 인터넷이 막힌 곳에서는 '계정 코드'로 옮길 수 있어요.

로비는 실내 본부예요: 홀에서 복도를 따라 상점(상점 주인에게 말 걸어 구매), 브리핑실(매치 시작·장비), 작전실(온라인), 뒤쪽 사격장(연습)으로 이어져요. 산 케이스는 보관함에 들어가고, 열면 로비에 상자가 떨어져 열리는 연출이 나와요.

맵 크기: 1v1·2v2는 기본 크기, 3v3부터 같은 테마로 더 넓고 큰 구조물, 온라인 방은 훨씬 크게(2.2배) 만들어져요.

## 친구와 온라인 플레이 — Claude 아티팩트 안의 실시간 방

Claude 아티팩트로 열린 게임에서는 **상점 옆 '온라인' 탭 → 닉네임·방 코드 입력 → 방 참가**만 하면 됩니다.
서버 주소 칸은 비워 두세요. 같은 방 코드를 넣은 사람끼리(최대 10명) FFA로 싸웁니다.
친구는 아티팩트 공유 메뉴로 초대받아 Claude에 로그인한 상태로 링크를 열어야 해요 (로그인 안 한 공개 링크 방문자는 접속 불가).

## 친구와 온라인 플레이 (직접 띄우는 공개 서버)
`server/` 폴더의 Node.js 서버가 게임 파일을 제공하고, 같은 방 코드의 플레이어끼리 위치·사격·피해를 중계합니다.

로컬에서 실행:
```bash
cd server
npm install
npm start
```
→ http://localhost:8080 접속 → 메뉴 **온라인** 탭 → 닉네임·방 코드 입력 → **방 참가**.
같은 와이파이의 친구는 `http://<내 PC IP>:8080` 으로 접속.

인터넷 공개 서버로 배포 (예: Render 무료 플랜):
1. 이 폴더 전체를 GitHub 저장소에 올립니다.
2. Render → New → Web Service → 저장소 선택
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
3. 배포가 끝나면 `https://<이름>.onrender.com` 주소를 친구들에게 공유하면 끝.
   (서버 주소 칸은 비워 두면 접속한 사이트의 서버를 자동으로 사용합니다.)

Railway, Fly.io, Glitch, 개인 VPS 등 Node 18+ 를 실행할 수 있는 곳이면 어디든 같은 방식으로 동작합니다.

## 파일 구조
- `index.html` — UI / HUD / 메뉴
- `js/main.js` — 게임 루프, 무기, 이동, 봇 AI, 모드, 온라인 클라이언트
- `js/models.js` — 무기·캐릭터 3D 모델 (절차적 생성)
- `js/maps.js` — 맵
- `js/audio.js` — 합성 사운드 엔진 (오프라인 렌더 캐시 + 자동 복구)
- `js/shop.js` — 코인·상점·스킨·래핑·캐릭터·피니셔·케이스 보관함
- `js/account.js` · `js/cloud.js` — 닉네임+비밀번호 계정, 암호화 클라우드 저장 (서버 없음)
- `server/server.js` — 온라인 서버 (정적 파일 + WebSocket 중계)
- `build_standalone.py` — 단일 HTML 파일 빌드

## 채팅 · 어드민
- Enter(또는 /)로 채팅. 온라인 방에서는 같은 방 사람들에게 보입니다.
- Ctrl+Shift+Alt+C → 어드민 코드 입력 → 현재 계정에 영구 어드민 권한.
- 채팅에 `/admin activate` / `/admin deactivate`. 명령어: `/set.damage@숫자`, `/set.damage@original`, `/set.HP@숫자`, `/set.jump@숫자`, `/set.speed@숫자`, `/@X-ray`, `/@disX-ray`, `/@fly`, `/@disfly`, `/kill.닉네임`, `/@TP.닉네임`, `/@invisiable`, `/@visiable`, `/@aimbot`, `/@disaimbot`. 띄어쓰기·대소문자 무시, Tab으로 추천 명령어 자동완성.
