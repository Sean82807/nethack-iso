# NetHack — 심연의 회랑

원본 NetHack 5.0.1의 C 소스를 WebAssembly로 컴파일하고, 그 위에 직접 만든 쿼터뷰 그래픽과 한국어 화면을 얹은 브라우저 게임입니다. 규칙은 원본 C 코드가 그대로 실행하므로 따로 옮겨 적은 게임 로직이 없습니다. 모든 그림은 코드로 만든 자체 제작물입니다.

## 실행

```powershell
python -m http.server 8733 --directory web
```

브라우저에서 http://localhost:8733 을 엽니다. 처음 열 때 three.js 0.160을 unpkg에서 받으므로 인터넷 연결이 필요합니다.

진행 상황은 브라우저 안(IndexedDB)에 저장됩니다. `S`로 저장하고 나가며, 몇 턴마다 자동 저장도 되어 창이 갑자기 닫혀도 이어서 할 수 있습니다. 원작처럼 죽으면 세이브가 사라집니다.

## 조작

| 입력 | 동작 |
|---|---|
| 방향키, `hjklyubn`, 숫자 키패드 | 이동·공격 (Shift: 달리기) |
| 클릭·탭 | 이동·공격, 자신을 누르면 상황에 맞는 행동 |
| 오른쪽 클릭·길게 누르기 | 살펴보기 |
| 휠·두 손가락 | 확대·축소 |
| 끌기 | 둘러보기 |
| 오른쪽 버튼으로 끌기, `Ctrl`+방향키, ↺ ↻ 버튼 | 시점 돌리기·기울이기. 방향키도 돌린 화면에 맞춰 바뀌고 `hjklyubn`은 늘 같은 방위입니다 |
| 두 손가락 비틀기·나란히 위아래로 밀기 | 시점 돌리기·기울이기 |
| 나침반 버튼 | 기본 쿼터뷰로 돌아가기 |
| 가상 조이스틱 | 기울인 화면 방향으로 이동. 기본은 꺼져 있고 설정에서 켭니다 |
| 그 밖의 키 | 원작과 같음 (`?` 도움말, `#` 확장 명령) |

메뉴와 버튼은 한국어이고, 게임이 보내는 메시지는 원작의 영어 그대로입니다.

## 구조

| 위치 | 내용 |
|---|---|
| `engine/` | NetHack 5.0.1 소스. 고친 곳은 `nethack-iso` 또는 `WEB_GRAPHICS`로 찾을 수 있습니다 |
| `engine/win/web/` | 웹용 창 포트(`winweb.c`)와 비정상 종료 복구(`webrecover.c`) |
| `tools/` | 빌드와 엔진 테스트 |
| `web/js/engine.js` | 엔진과 화면 사이의 연결 |
| `web/js/world.js`, `shaders.js`, `build.js` | 쿼터뷰 렌더러 |
| `web/js/people.js`, `figure.js`, `monsters.js`, `objects.js`, `palette.js` | 모델과 지역별 색 |
| `web/js/ui.js`, `input.js`, `ko.js` | 화면, 입력, 한국어 문구 |
| `web/engine/` | 빌드 결과물 |

## 엔진 다시 빌드

Emscripten SDK가 필요합니다. 위치는 `EMSDK` 환경 변수로 정하며 기본값은 `~/Codes/emsdk`입니다. 화면 쪽(`web/js`)만 고칠 때는 빌드하지 않아도 됩니다.

```powershell
python tools/build.py
```

## 테스트

```powershell
node tools/test_port.mjs save
node tools/test_port.mjs levels
node tools/test_port.mjs stairs
node tools/headless.mjs 3 400 11
```

- 주소에 `?wizard`를 붙이면 새 게임이 디버그 모드로 시작합니다. `Ctrl+V`로 층을 옮기고 `Ctrl+F`로 지도를 밝힙니다.
- 브라우저 콘솔에서 `(await import('./js/sheet.js')).sheet('mon', 0, 60)`을 실행하면 모델을 한눈에 봅니다. `obj`, `feat`, `hero`도 됩니다.
- `(await import('./js/devtest.js')).soak(50000)`은 무작위로 플레이하며 오류를 찾습니다. `?wizard` 게임에서만 쓰세요.
- `await (await import('./js/touchtest.js')).touch()`은 휴대폰 크기 화면에서 조이스틱, 탭, 길게 누르기, 확대를 시험합니다.

## 라이선스

NetHack은 Stichting Mathematisch Centrum과 M. Stephenson 등의 저작물이며 NetHack General Public License로 배포됩니다. 이 프로젝트도 같은 라이선스를 따릅니다. 전문은 [LICENSE](LICENSE)에 있습니다. 배포할 때는 `engine/`의 수정된 소스를 함께 공개해야 합니다.
