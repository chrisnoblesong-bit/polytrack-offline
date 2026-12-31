# 폴리 러시 (Poly Rush) — 로우폴리 3D 타임어택 레이싱

브라우저에서 바로 즐기는 로우폴리 3D 타임어택 레이싱 게임입니다. 설치·로그인 없이 실행되며, 한 번 열면 **완전 오프라인(PWA)** 으로도 플레이할 수 있습니다.

- 라이브: https://polytrack-offline.vercel.app/
- 단독 오프라인 파일: `polytrack-app/index.html` (Pickle 미니앱/파일로 열기용, 외부 참조 0)

## 기능

- **3D 로우폴리 비주얼**: 플랫 셰이딩, 파스텔/네온 팔레트, 하늘·구름·나무·마을·언덕, 3인칭 추격 카메라(추격/멀리/후드 3종)
- **주행 (v3)**: 가속·브레이크·후진·조향(부드러운 스무딩), 드리프트, 점프 램프·경사로·뱅크·루프, **양쪽 가드레일 충돌**(긁어도 떨어지지 않고 미끄러지듯 진행), **월드 바닥(잔디) 충돌**(트랙 밖으로 떨어져도 허공 추락 없이 바닥에 착지 → 잠시 달린 뒤 마지막 체크포인트로 복귀), **뱅크/월라이드 물리**(빠른 진입=벽 타기 보상, 느린 진입=안쪽 흘러내림+감속)
- **타임어택 (v3)**: 출발선에서 **00:00.000 대기** → **가속(W/↑/▲)을 누르는 첫 순간 초시계 시작**(브레이크·조향만으론 출발 안 함, 고스트도 함께 출발) → 체크포인트 순서 → 결승선, 트랙별 금/은/동 메달 컷, 개인 최고 기록, 반투명 **고스트 카**, 즉시 재시작(R)
- **프리셋 트랙 5개 (v3 대형 맵: 블록 12m·도로 폭 7.2m·코너 반경 6m)**: **썸머 스피드웨이**(대표 코스: 고속 스위퍼 → 내리막 드롭 + 55° 뱅크 월라이드 스네이크(CP1) → 오르막 코너 → 점프·결승 스퍼트) · 썬셋 오벌 · 점프 하이웨이 · 그랑프리 서킷 · 루프 아레나
  - v3 메달 컷(오토파일럿 실측): summer-1 20.5/22.5/25.5 · sunset-oval 9.0/10.5/12.5 · jump-highway 17.5/20.5/25.0 · grand-prix 20.5/22.5/26.0 · loop-arena 22.0/23.5/27.0
  - summer-1 금메달은 CP1 월라이드/뱅크 구간을 전속으로 공략해야 닿고, 안전하게 감속 진입하면 은메달 선에 머뭅니다(오토파일럿 공격 19.82s vs 안전 21.54s).
- **트랙 에디터**: 블록(직진/좌·우 90°/오르막/내리막/점프/뱅크/루프/체크포인트/결승)을 그리드에 배치·회전·삭제·실행취소, 저장/불러오기, 테스트 주행(메달 컷 자동 추정), 커스텀 트랙 최고 기록
- **차고 · 리버리**: 프리셋 6종 + 차체/포인트/휠/유리 색 직접 선택(팔레트 12색 + 컬러 피커), 스트라이프 패턴 4종, 2자리 레이싱 번호, 3D 라이브 프리뷰, localStorage 저장
- **🏆 랭킹 (v2 온라인 + 오프라인)**:
  - `🌐 온라인 랭킹`: Vercel Serverless Function(`/api/leaderboard`) + **Vercel Blob** 에 저장되는 실시간 트랙별 Top 10 (닉네임별 최고 기록)
  - `💾 내 기록`: `localStorage` 기반 오프라인 Top 10 (커스텀 트랙 포함)
  - 닉네임(기본 `songkokyeol`, 랭킹 화면에서 변경), 리버리 스와치, 메달, 달성 날짜, **비교 기준 = 온라인 1위 기록** 대비 `+0.000/-0.000` 표시(온라인 기록이 없거나 오프라인이면 금컷 기준으로 폴백). 결과 화면·HUD에도 온라인 1위 대비/`신기록 · 온라인 1위!` 표시
  - 완주(신기록) 시 자동 온라인 등록, 오프라인이면 대기열에 저장 후 **연결 복귀 시 자동 제출**(+ 수동 제출 버튼)
  - 온라인 기록의 **👻 고스트 도전**(서버에서 고스트를 받아 바로 대결), **📋 기록 복사**(공유 텍스트), 본인 제출 기록 삭제(1회용 토큰)
  - 오프라인/서버 오류 시 "오프라인 모드 · 내 기록만 표시 중" 안내와 함께 내 기록으로 자동 폴백

## 조작

| 동작 | 키보드 | 모바일 터치 |
|---|---|---|
| 가속 | `W` / `↑` | 우하단 가속 페달 |
| 브레이크·후진 | `S` / `↓` | 우하단 브레이크 페달 |
| 조향 | `A` `D` / `←` `→` | 좌하단 좌/우 버튼 |
| 드리프트·핸드브레이크 | `Space` | 드리프트 버튼 |
| 재시작 | `R` | HUD 재시작 버튼 |
| 카메라 전환 | `C` | HUD 카메라 버튼 |
| 메뉴/일시정지 | `Esc` | HUD 메뉴 버튼 |

## 기술 / 오프라인 PWA

- three.js(로컬 번들, esbuild 인라인) — 런타임 CDN 의존 0
- Service Worker `polytrack-offline-v3`: 앱 셸·manifest·아이콘 6개 precache(6/6), cache-first, `/api/*` 는 캐시하지 않고 Network-Only (v2/v1 캐시는 업그레이드 시 자동 삭제)
- `manifest.json` + 아이콘 3종(192/512/apple-touch), iOS Safari "홈 화면에 추가" 후 비행기 모드에서도 실행
- 저장 데이터는 모두 `localStorage` (`polytrack_best_v3`, `polytrack_local_ranks_v3`, `polytrack_livery_v1`, `polytrack_custom_tracks_v1`, `polytrack_profile_v1`, `polytrack_pending_v1`, `polytrack_delete_tokens_v1`) — v3에서 맵이 커지며 기록 키를 v3로 올려 이전 맵의 최고 기록과 섞이지 않게 했습니다.

## 온라인 랭킹 API

- `GET /api/leaderboard?track=<trackId>` — 해당 트랙 Top 10 (닉네임별 최고 기록, `Cache-Control: no-store`)
- `GET /api/leaderboard?track=<trackId>&ghost=<entryId>` — 기록의 고스트 데이터
- `POST /api/leaderboard` — `{ track, nickname, timeMs, livery, ghost? }` 등록 (트랙 화이트리스트, 닉네임 1~16자, 비현실적 기록 차단, IP 레이트 리밋, 메달 서버 계산)
- `DELETE /api/leaderboard` — `{ track, id, deleteToken }` (등록 시 1회 발급되는 토큰의 해시로 본인 기록만 삭제)
- 저장소: Vercel 프로젝트에 연결된 **Vercel Blob** 스토어(`polytrack-offline-blob`, private, sfo1). 다른 프로젝트/외부 DB는 사용하지 않습니다.

## 파일 구성

- `index.html` — 게임 본체(단일 HTML, three.js/JS/CSS 인라인)
- `sw.js` — Service Worker (`polytrack-offline-v3`)
- `manifest.json`, `icons/*` — PWA manifest & 아이콘
- `api/leaderboard.js`, `api/_lib.js` — 온라인 랭킹 Serverless Function & 검증 로직
- `package.json` — `@vercel/blob` 의존성 (Node 22)
- `vercel.json` — SW/manifest 캐시 헤더, `/api/*` no-store

## 테스트 (로컬 검증 기록)

- `node polytrack-tests/engine-test.mjs` — 물리/트랙/고스트/리버리 399 passed, 0 failed
- `node polytrack-tests/api-test.mjs` — 랭킹 검증/정렬/레이트리밋 126 passed, 0 failed
- Playwright `polytrack-tests/live-verify.js` — 메뉴/차고/주행/에디터/랭킹/오프라인 전체 흐름(로컬 215 passed, 0 failed; 라이브 실서버 검증 별도)
- `node polytrack-tests/app-test.js` — 단독 단일 HTML 오프라인 14 passed, 0 failed
- `node polytrack-tests/probe-mobile.js` — 아이폰 세로/가로 터치 UI 26 passed, 0 failed
