# 클릭모아(edu-hub-clickmoa) 작업 규칙

- 쌤허브 앱이다(설문·의견 조사 앱, 퀴즈 아님). 화면·디자인·공통 모듈 규칙은 포털 저장소(dasrim-max/edu-hub)의 `CLAUDE.md` 와 `packages/shared/ui/DESIGN.md` 를 따른다. 공통 모듈이 필요하면 고치지 말고 "포털에 요청할 것"으로 남긴다.
- 앱 기본 디자인은 애플 스타일(관리자 앱 등록 표의 스타일 번호 비움). 앱 CSS(`site/css/clickmoa.css`)는 `--as-*` 변수만 쓰고, 막대 길이·구름 글자 크기는 인라인 스타일이 아니라 CSS 변수(`--cm-w`, `--cm-s`)로 넘긴다.
- 사이트로 나가는 것은 `site/` 뿐이다. `preview/` 는 가짜 서버로 화면을 확인하는 것이라 배포하지 않는다. `reference/dev-react/` 는 옛 개발판 참고용이다.
- 학생은 학생 id 로만 기록한다(실명은 서버에 없다). 교사 화면은 `nameOf`, 학생 화면은 `me.label`·`labelFor`. 학생이 지워져도 깨지지 않게 만든다.
- 집계 코드는 `site/js/aggregate.js` 하나다. 고치면 `cp site/js/aggregate.js supabase/functions/clickmoa-student/aggregate.js` 로 서버 쪽 사본을 맞추고 `node --experimental-strip-types --test supabase/functions/clickmoa-student/logic.test.ts` 를 돌린다(사본이 다르면 시험이 실패한다).
- 질문의 결과 공개 방식(`result_mode`: 바로 공개 / 선생님이 공개)과 교사의 공개·숨김(`clickmoa_reveals`)이 학생이 결과를 볼 수 있는지를 정한다. 퀴즈 정답 표시는 결과가 보일 때만 학생에게 보낸다.
- DB 변경은 `supabase/migrations/` 에 쓰고 `supabase/tests/clickmoa_rls_test.sql` 로 권한을 확인한다. 실제 DB 적용은 사용자 승인 뒤에만.
- `main` 에 합치면 GitHub Actions 가 학생 함수(clickmoa-student)를 배포하고 포털 사이트를 다시 빌드한다.

## 대화 규칙

- 개발 용어(PR, 머지, 커밋, 브랜치, 배포, 마이그레이션, RLS 등)는 대화에서 처음 쓸 때 한 번, 괄호 안에 뜻이나 원래 단어를 함께 적는다. 예: PR(Pull Request, "제 변경을 합쳐 주세요"라는 요청서)
