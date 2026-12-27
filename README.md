# AI는 왜 그 브랜드를 골랐을까? — GenRank 순위 탐험 대시보드

GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작.

같은 질문에도 AI마다 1위가 다릅니다. 이 대시보드는
[GenRank.com](https://www.genrank.com) 한국 인덱스 데이터로
ChatGPT·Claude·Gemini·네이버 AI 등 6개 AI 서비스가 실제로 추천한
브랜드 순위를 카테고리별로 비교하고, 어떤 AI가 어떤 브랜드를
1위로 골랐는지 퀴즈로 맞혀볼 수 있게 합니다.

## 기능

- **AI마다 다른 1위**: 카테고리 질문들에서 각 AI가 가장 자주 1위로 꼽은 브랜드 카드
- **공식 순위**: 카테고리 순위와 전주 대비 변동, 점수 막대
- **AI별 언급률 히트맵**: 최근 4주 브랜드×AI 언급 비율
- **순위 변동 그래프**: 최근 12주 상위 5개 브랜드의 순위 추이 (SVG)
- **퀴즈 모드**: 실제 질문과 AI를 제시하고 그 AI의 1위 브랜드를 맞히기 (점수·연속 정답)
- **실제 질문 목록**: 질문별 AI들의 1위 브랜드 전체 공개

## 실행 방법

```bash
# 1) 로컬 실행 (API 키는 서버에서만 사용)
GENRANK_API_KEY=grk_... node server.js
# http://localhost:4173

# 2) 스냅샷만으로 실행 (키 없이 정적 파일만 서빙해도 동작)
node server.js   # public/snapshot.json 폴백 사용

# 스냅샷 갱신 (카테고리당 5회 호출, 분당 제한을 지키며 순차 수집)
GENRANK_API_KEY=grk_... node scripts/fetch-snapshot.mjs
```

의존성 없음(Node 18+). 빌드 단계 없음.

## 사용한 GenRank.com API v2 경로

모든 호출은 서버 측에서 `Authorization: Bearer $GENRANK_API_KEY`로 수행하며,
API 키는 저장소·브라우저에 포함되지 않습니다.

| 경로 | 용도 |
|---|---|
| `GET /api/v2/categories/{key}/rankings?language=ko` | 카테고리 공식 순위·전주 순위 |
| `GET /api/v2/categories/{key}/matrix?language=ko` | 브랜드×AI 언급률 히트맵 |
| `GET /api/v2/categories/{key}/history?language=ko` | 12주 순위 변동 |
| `GET /api/v2/categories/{key}/questions?language=ko` | 카테고리 질문 목록 |
| `GET /api/v2/questions/results?slugs=...&language=ko` | 질문별 AI 응답의 1위 브랜드 (퀴즈·모델 카드) |

서버는 카테고리 응답을 1시간 캐시하고, API 호출 간격을 6.5초 이상으로
유지해 분당 제한을 지킵니다. 라이브 호출이 실패하면
`public/snapshot.json` 저장본으로 폴백합니다.

## 배포

Vercel 기준: 정적 파일(`public/`) + 서버리스 함수(`api/dashboard.js`).
환경변수 `GENRANK_API_KEY`를 배포 플랫폼에 설정하면 실시간 데이터로 동작하고,
설정하지 않아도 스냅샷으로 동작합니다.

## 데이터·표기

- 데이터 출처: GenRank.com 한국 인덱스 (매주 일요일 측정)
- 순위는 브랜드의 품질·판매 순위가 아니라 AI 답변에서 추천된 정도입니다.
- AI 도구 사용 범위: AI 코딩 도구(Muse)의 도움을 받아 기획·구현·문서화를
  진행했습니다. 데이터 조회와 순위 계산은 GenRank.com API 응답을 그대로 사용합니다.
