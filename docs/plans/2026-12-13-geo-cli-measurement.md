# GEO 측정 — 구독 CLI(웹 검색) 병행

> 작성 2026-12-13 · 결정: 사용자(API 측정 유지 + 구독 CLI 병행, Perplexity 미사용)

## 왜
2026-12-13 batch-geo run #5 답변 20건(ChatGPT·Claude API)을 읽어 보니 언급률 0% 는 측정 결함이 아니었다.
- ChatGPT API 는 **웹 검색 없이** 기억으로 답한다 — 같은 병원 주소를 세 번 다르게 대고 없는 도메인을 지어낸다. 365mc·아이디·뷰 같은 전국 대형 브랜드만 나온다.
- Claude API 는 병원 이름을 대지 않고 강남언니·바비톡·네이버 지도로 안내한다.

즉 지금 수치는 "AI 가 원래 아는 병원"이다. 환자가 검색 켠 AI 앱에서 보는 답과 다르다.

## 무엇을
| 계열 | 어디서 | 출처 표기 | 비고 |
|---|---|---|---|
| API(기억) | GitHub Actions `batch-geo`, 월 04:00 KST | `connector` | 그대로 유지 |
| CLI(검색) | 맥 launchd 주 1회 | `cli` | Claude Code(WebSearch)·Codex(`--search`)·Gemini CLI(google_web_search), 구독 계정 |

- 질문은 같은 GEO 질문 세트(`Keyword.purpose ∈ geo_query, both`, 최대 10)를 쓴다 — 두 계열을 나란히 비교하려고.
- 결과는 기존 `POST /sites/:id/geo-visibility-reports` 로 올린다(agent-caio 서비스 토큰). 새 테이블·마이그레이션 없음.
- searchops 변경은 출처 값 `cli` 하나: 실측 비율에 넣고 화면에 "CLI 검색" 으로 표시.

## 측정 오염 방지 (필수)
세 CLI 는 운영 규칙 파일(`~/.claude/CLAUDE.md`·`~/.codex/AGENTS.md`·`~/.gemini/GEMINI.md`)과 훅을 자동으로 읽는다. 의료광고·단정 금지 지시가 들어 있어 답이 일반 환자의 답과 달라진다. → **격리 HOME**(`~/.geo-cli/home`)에서, 빈 작업 폴더로, 도구는 웹 검색만 켜고 돌린다. 격리 HOME 은 처음 한 번 사람이 각 CLI 에 로그인한다.

## 안 하는 것
- 로그인 없이 브라우저로 AI 사이트를 긁기 — 약관·봇 차단, 11월 메타 "자동화" 제한과 같은 위험.
- Perplexity(사용자 결정), Gemini API 검색 붙이기(무료 등급 대부분 모델 미지원 — 결제 프로젝트는 월 5,000회 무료, ⚠️ 요금 페이지 발췌 기준).

## 한계 (보고서에 그대로 적는다)
- CLI 에이전트는 앱과 기본 지시가 달라 **근사치**다.
- 맥이 꺼진 주는 빠진다.
- 구독의 자동 실행 허용 범위 ⚠️검증필요 — 본인 계정·주 1회·질문 30건 규모.

## 수용 기준
- [ ] 격리 HOME 에서 세 CLI 가 질문 1개에 답하고 URL 을 낸다(수동 1회).
- [ ] 주간 잡 1회 → GEO 화면에 "CLI 검색" 행 30건, 실측 비율 100%.
- [ ] 같은 주 API 계열과 언급률을 나란히 볼 수 있다.

## 되돌리기
launchd 잡을 내리면 끝. searchops 쪽 `cli` 값은 남아도 무해.
