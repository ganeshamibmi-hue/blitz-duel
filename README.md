# BLITZ DUEL

브라우저 아레나 FPS (three.js). 봇 대전 1v1~5v5, FFA/TDM/건게임, 연습장, 상점, 온라인 대전.

## 혼자 플레이 (오프라인)
- `blitz-duel-standalone.html` 파일을 더블클릭하면 바로 실행됩니다 (인터넷 불필요).
- 또는 이 폴더에서 아무 정적 서버나 실행: `python3 -m http.server 8000` → http://localhost:8000

## 친구와 온라인 플레이 — 웹사이트 안의 실시간 방 (서버 필요 없음)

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
- `js/shop.js` — 코인·상점·스킨·래핑·캐릭터·피니셔
- `server/server.js` — 온라인 서버 (정적 파일 + WebSocket 중계)
- `build_standalone.py` — 단일 HTML 파일 빌드
