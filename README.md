# 수업 참여형 웹앱 (멘티미터 클론)

동일한 질문 세트를 여러 차시(1~7차시)에 걸쳐 반복 사용하는 실시간 학생 참여 앱입니다.
참여 인원 제한이 없고, 학생은 로그인 없이 참여 코드만으로 접속합니다.

## 폴더 구조

```
src/
  pages/
    TeacherLogin.jsx    교사 로그인
    Dashboard.jsx        질문 세트 목록 / 생성
    SlideEditor.jsx       질문(슬라이드) 편집
    Present.jsx          차시 시작·진행·실시간 결과 (교사)
    RoundCompare.jsx     차시별 결과 비교
    Join.jsx             참여 코드 입력 (학생)
    Play.jsx              실시간 응답 화면 (학생)
  components/slides/    질문 유형별 응답 폼 + 결과 뷰
    WordCloudSlide.jsx / MultipleChoiceSlide.jsx / ScaleSlide.jsx /
    OpenEndedSlide.jsx / QuizSlide.jsx / RankingSlide.jsx / registry.js
  lib/api/               Supabase 호출 함수 (테이블별로 분리)
    questionSets.js / slides.js / rounds.js / participants.js / responses.js
sql/schema.sql          Supabase에 실행할 테이블 + RLS + Realtime 설정
```

## 설정 순서

1. **Supabase 프로젝트 준비**
   - supabase.com에서 새 프로젝트 생성 (또는 기존 프로젝트 사용)
   - SQL Editor에서 `sql/schema.sql` 전체 내용을 실행
   - Authentication → Providers에서 Email 로그인 활성화
   - Authentication → Users에서 교사 계정을 직접 추가(초대 이메일 없이 비밀번호 지정 가능)

2. **환경 변수 설정**
   ```bash
   cp .env.example .env
   ```
   `.env`에 Supabase 프로젝트의 URL과 anon key를 입력하세요. (Project Settings → API에서 확인)

3. **설치 및 로컬 실행**
   ```bash
   npm install
   npm run dev
   ```
   - 교사 화면: `http://localhost:5173/teacher`
   - 학생 화면: `http://localhost:5173/join`

4. **Netlify 배포**
   - GitHub 리포지토리에 push 후 Netlify에서 연결
   - Build command: `npm run build`, Publish directory: `dist`
   - Netlify 환경변수(Site settings → Environment variables)에도 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 동일하게 등록

## 사용 흐름

1. 교사가 로그인 후 대시보드에서 질문 세트를 만들고(`SlideEditor`) 7차시 동안 쓸 질문들을 구성
2. `차시 진행` 화면에서 "차시 시작하기" → 6자리 참여 코드 발급
3. 학생은 `/join`에서 코드 입력 → 닉네임(선택) 입력 → 실시간으로 문제 풀이
4. 교사가 "다음 질문"을 누르면 모든 학생 화면이 함께 넘어감 (Supabase Realtime으로 `rounds.current_slide_id` 변경 감지)
5. 차시가 끝나면 "차시 종료" → 다음에 "차시 시작하기"를 누르면 2차시가 자동으로 이어서 생성됨 (같은 질문 세트, 새 `round_number`)
6. `차시 비교` 화면에서 질문 하나를 골라 1~7차시 결과를 나란히 확인

## 참고

- 참여 인원 제한은 코드상 없지만, Supabase 무료 플랜의 동시 접속(Realtime connection) 한도는 확인이 필요합니다. 학급 규모(30명 내외)라면 무료 플랜으로 충분합니다.
- 참여 코드는 차시마다 새로 발급됩니다. 이전 차시 학생이 실수로 재접속하는 것을 막기 위한 설계입니다.
- 아직 구현하지 않은 것: 결과 CSV/이미지 내보내기, QR코드 표시. 필요하시면 추가로 요청해주세요.
