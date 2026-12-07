# 클릭모아 (ClickMoa)

학생들의 의견을 모아 한눈에 보는 쌤허브 앱입니다(정답을 맞히는 퀴즈가 아니라 설문에 가깝습니다).

- 쌤허브 공통 규칙 기준 날짜: **2026-12-07**
- 앱 이름 클릭모아 · slug `clickmoa` · 사이트 주소 `/clickmoa/` · 앱 버전 1.0 · 애플 기본 스타일

## 하는 일

- 질문 세트를 만들어 두고 수업마다 **차시**로 시작합니다(차시마다 결과를 따로 모으고, 비교하거나 합쳐 볼 수 있습니다).
- 질문 유형 6가지: 단어 구름 · 객관식 · 척도 · 주관식 · 퀴즈(정답 공개만, 점수·순위·시간 없음) · 순위 정하기.
- 교사가 "다음 질문"으로 넘기면 학생 화면이 따라옵니다. 답하는 동안 교사 화면에는 응답 인원만 보이고, **결과 공개**를 누르면 큰 화면으로 보여 줍니다.
- 학생이 결과를 볼 때: 질문마다 *바로 공개* / *선생님이 공개* 중 고르고, 교사가 언제든 공개·숨김을 바꿉니다.
- 질문마다 *결과에 학생 이름표 보이기*(가명 표시: "7번 · 파란고래", 교사 컴퓨터에 실명 표가 있으면 실명)를 켤 수 있습니다.

## 구조

```
site/                         사이트(포털이 /clickmoa 로 합침)
  index.html  css/clickmoa.css  js/*.js(맨 처음 js/main.js)
supabase/migrations/          DB(표 clickmoa_*, RLS, 차시 시작 함수)
supabase/tests/               권한 시험(clickmoa_rls_test.sql)
supabase/functions/clickmoa-student/   학생용 서버 함수(질문 읽기·답 내기)
preview/                      가짜 서버로 화면 확인(배포 안 함)
reference/dev-react/          옛 개발판(참고용)
```

## 시험

```bash
node --experimental-strip-types --test supabase/functions/clickmoa-student/logic.test.ts
```

## 배포

`main` 에 합치면 `.github/workflows/deploy.yml` 이 학생 함수를 배포하고 포털 사이트를 다시 빌드합니다. 필요한 GitHub 비밀 값: `SUPABASE_ACCESS_TOKEN`, `PORTAL_READ_TOKEN`, `CF_PAGES_DEPLOY_HOOK`. DB 변경은 자동 적용하지 않고 개발 DB 에 직접 적용합니다.
