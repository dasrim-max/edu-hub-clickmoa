-- =========================================================
-- 실시간 수업 참여형 앱 스키마 (7차시 반복 사용, 참여 인원 제한 없음)
-- Supabase SQL Editor에서 순서대로 실행하세요.
-- =========================================================

create extension if not exists "pgcrypto";

-- 1. 교사가 만든 질문 세트 (7차시 동안 재사용)
create table question_sets (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid references auth.users(id) not null,
  title text not null,
  total_rounds int not null default 7,
  created_at timestamptz default now()
);

-- 2. 질문 세트에 속한 개별 슬라이드
create table slides (
  id uuid primary key default gen_random_uuid(),
  question_set_id uuid references question_sets(id) on delete cascade not null,
  order_index int not null,
  type text not null check (type in ('word_cloud','multiple_choice','scale','open_ended','quiz','ranking')),
  question text not null,
  options jsonb,           -- multiple_choice/ranking 보기 배열, quiz 정답 포함
  scale_min int,
  scale_max int,
  scale_min_label text,
  scale_max_label text,
  created_at timestamptz default now()
);

-- 3. 차시(회차) 실행 기록 — 1~7차시
create table rounds (
  id uuid primary key default gen_random_uuid(),
  question_set_id uuid references question_sets(id) on delete cascade not null,
  round_number int not null,
  join_code text not null,
  status text not null default 'waiting' check (status in ('waiting','running','ended')),
  current_slide_id uuid references slides(id),
  started_at timestamptz,
  ended_at timestamptz,
  unique (question_set_id, round_number)
);

create index idx_rounds_join_code on rounds(join_code) where status = 'running';

-- 4. 차시별 참여자 (익명, 로그인 없음)
create table participants (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references rounds(id) on delete cascade not null,
  nickname text,
  joined_at timestamptz default now()
);

-- 5. 슬라이드별 응답 — round_id로 차시 구분 (핵심)
create table responses (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references rounds(id) on delete cascade not null,
  slide_id uuid references slides(id) on delete cascade not null,
  participant_id uuid references participants(id) on delete cascade,
  answer jsonb not null,       -- 유형별 형태: word_cloud={word}, multiple_choice={option_id},
                                -- scale={value}, open_ended={text}, quiz={option_id}, ranking={order:[...]}
  is_correct boolean,
  response_time_ms int,
  created_at timestamptz default now()
);

create index idx_responses_round_slide on responses(round_id, slide_id);

-- =========================================================
-- RLS (Row Level Security)
-- 교사: 본인 데이터만 CRUD
-- 학생: 로그인 없이 responses/participants에 INSERT만 가능,
--       rounds/slides는 join_code로 찾은 진행 중인 라운드만 SELECT 가능
-- =========================================================

alter table question_sets enable row level security;
alter table slides enable row level security;
alter table rounds enable row level security;
alter table participants enable row level security;
alter table responses enable row level security;

-- 교사용 정책 (question_sets / slides)
create policy "teacher manages own question sets"
  on question_sets for all
  using (auth.uid() = teacher_id)
  with check (auth.uid() = teacher_id);

create policy "teacher manages own slides"
  on slides for all
  using (exists (select 1 from question_sets qs where qs.id = slides.question_set_id and qs.teacher_id = auth.uid()))
  with check (exists (select 1 from question_sets qs where qs.id = slides.question_set_id and qs.teacher_id = auth.uid()));

-- 교사용 정책 (rounds) — 학생도 join_code로 조회는 가능해야 하므로 SELECT는 별도 공개 정책 추가
create policy "teacher manages own rounds"
  on rounds for all
  using (exists (select 1 from question_sets qs where qs.id = rounds.question_set_id and qs.teacher_id = auth.uid()))
  with check (exists (select 1 from question_sets qs where qs.id = rounds.question_set_id and qs.teacher_id = auth.uid()));

-- 학생용: 진행 중(running)인 라운드는 누구나 조회 가능 (참여 코드 입력 화면용)
create policy "anyone can read running rounds"
  on rounds for select
  using (status = 'running');

-- 학생용: 진행 중인 라운드에 속한 슬라이드는 누구나 조회 가능
create policy "anyone can read slides of running rounds"
  on slides for select
  using (exists (
    select 1 from rounds r
    where r.question_set_id = slides.question_set_id and r.status = 'running'
  ));

-- 학생용: 참여자 등록 (INSERT만, 로그인 없이)
create policy "anyone can join as participant"
  on participants for insert
  with check (true);

create policy "anyone can read participants of running round"
  on participants for select
  using (exists (select 1 from rounds r where r.id = participants.round_id and r.status = 'running'));

-- 학생용: 응답 제출 (INSERT만)
create policy "anyone can submit responses"
  on responses for insert
  with check (exists (select 1 from rounds r where r.id = responses.round_id and r.status = 'running'));

-- 교사/학생 모두 결과 집계를 위해 응답 조회 가능하게 (교사 화면 실시간 결과 + 학생 실시간 결과 표시용)
create policy "anyone can read responses of a round they know"
  on responses for select
  using (true);

-- =========================================================
-- Realtime 활성화
-- =========================================================
alter publication supabase_realtime add table rounds;
alter publication supabase_realtime add table responses;
alter publication supabase_realtime add table participants;
