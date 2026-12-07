-- 클릭모아(clickmoa): 학생 의견을 모아 결과를 함께 보는 설문 앱.
-- 질문 세트를 만들어 여러 차시에 반복해서 쓴다. 정답 맞추기·점수·순위 경쟁은 없다(퀴즈 문항은 정답을 "공개"만 한다).
-- 교사는 자기 것만 다룬다(RLS). 학생은 표에 직접 접근하지 못하고 서버 함수(clickmoa-student)만 거친다.
-- 학생은 학생 id 로만 기록한다(쌤허브 학생 개인정보 관리 v1.0: 실명·별명을 복사해 두지 않는다).
-- 이 파일은 표·권한·교사용 함수만 만든다. apps 표 등록은 포털 관리자 화면에서 한다.

-- ------------------------------------------------------------------
-- 1. 표
-- ------------------------------------------------------------------
create table public.clickmoa_sets (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clickmoa_sets_teacher_idx on public.clickmoa_sets (teacher_id, updated_at desc);

-- 보기(options) 모양 검사: 객관식·순위·퀴즈 [{id,label}] 2~8개, 퀴즈는 correct:true 가 정확히 1개
create function public.clickmoa_options_ok(p_options jsonb, p_quiz boolean) returns boolean
  language sql immutable set search_path = '' as $$
  select p_options is not null
     and jsonb_typeof(p_options) = 'array'
     and jsonb_array_length(p_options) between 2 and 8
     and not exists (
       select 1 from jsonb_array_elements(p_options) e
        where jsonb_typeof(e) <> 'object'
           or coalesce(jsonb_typeof(e -> 'id'), '') <> 'string'
           or coalesce(jsonb_typeof(e -> 'label'), '') <> 'string'
           or char_length(e ->> 'id') not between 1 and 20
           or char_length(btrim(e ->> 'label')) not between 1 and 60
           or (not p_quiz and e ? 'correct')
           or (p_quiz and e ? 'correct' and jsonb_typeof(e -> 'correct') <> 'boolean'))
     and (select count(distinct e ->> 'id') from jsonb_array_elements(p_options) e) = jsonb_array_length(p_options)
     and (not p_quiz or (select count(*) from jsonb_array_elements(p_options) e where e -> 'correct' = 'true'::jsonb) = 1)
$$;

create table public.clickmoa_questions (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.clickmoa_sets(id) on delete cascade,
  position int not null default 0,
  type text not null check (type in ('word_cloud', 'multiple_choice', 'scale', 'open_ended', 'quiz', 'ranking')),
  text text not null check (char_length(btrim(text)) between 1 and 200),
  options jsonb,
  scale_min smallint,
  scale_max smallint,
  scale_min_label text check (scale_min_label is null or char_length(scale_min_label) <= 20),
  scale_max_label text check (scale_max_label is null or char_length(scale_max_label) <= 20),
  display_format text check (display_format in ('cloud', 'bar')),   -- 단어 구름만: 구름 / 막대
  result_mode text not null default 'teacher' check (result_mode in ('live', 'teacher')),   -- 바로 공개 / 선생님이 공개
  show_names boolean not null default false,   -- 켜면 결과에 글쓴이(학생 가명)를 함께 보여 준다. 주관식·단어 구름에서만 뜻이 있다
  created_at timestamptz not null default now(),
  unique (id, set_id),
  check (case type
    when 'word_cloud'      then options is null and scale_min is null and scale_max is null and display_format is not null
    when 'open_ended'      then options is null and scale_min is null and scale_max is null and display_format is null
    when 'multiple_choice' then public.clickmoa_options_ok(options, false) and scale_min is null and scale_max is null and display_format is null
    when 'ranking'         then public.clickmoa_options_ok(options, false) and scale_min is null and scale_max is null and display_format is null
    when 'quiz'            then public.clickmoa_options_ok(options, true) and scale_min is null and scale_max is null and display_format is null
    when 'scale'           then options is null and display_format is null
                                and scale_min is not null and scale_max is not null
                                and scale_min >= 0 and scale_max <= 10 and scale_min < scale_max
  end)
);
create index clickmoa_questions_set_idx on public.clickmoa_questions (set_id, position);

-- 차시: 같은 질문 세트를 여러 번 쓴다. 세트마다 진행 중인 차시는 많아야 하나
create table public.clickmoa_rounds (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.clickmoa_sets(id) on delete cascade,
  round_number int not null check (round_number >= 1),
  status text not null default 'running' check (status in ('running', 'ended')),
  current_question_id uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (set_id, round_number),
  unique (id, set_id),
  foreign key (current_question_id, set_id) references public.clickmoa_questions(id, set_id) on delete set null (current_question_id),
  check ((status = 'ended') = (ended_at is not null))
);
create unique index clickmoa_rounds_one_running on public.clickmoa_rounds (set_id) where status = 'running';

-- 접속한 학생(교사 화면의 접속 명단)
create table public.clickmoa_participants (
  round_id uuid not null references public.clickmoa_rounds(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (round_id, student_id)
);

-- 응답: 차시·질문·학생마다 하나. 학생이 지워지면 student_id 만 비고 응답은 남는다
create table public.clickmoa_responses (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null,
  round_id uuid not null,
  question_id uuid not null,
  student_id uuid references public.students(id) on delete set null,
  answer jsonb not null check (jsonb_typeof(answer) = 'object' and char_length(answer::text) <= 1000),
  is_correct boolean,   -- 퀴즈만. 점수·순위에는 쓰지 않고 정답을 공개할 때만 쓴다
  created_at timestamptz not null default now(),
  foreign key (round_id, set_id) references public.clickmoa_rounds(id, set_id) on delete cascade,
  foreign key (question_id, set_id) references public.clickmoa_questions(id, set_id) on delete cascade,
  unique (round_id, question_id, student_id)
);
create index clickmoa_responses_q_idx on public.clickmoa_responses (question_id, round_id);

-- 결과 공개 상태: 행이 있으면 shown 이 바로 공개 여부, 없으면 질문의 result_mode 를 따른다
create table public.clickmoa_reveals (
  round_id uuid not null,
  question_id uuid not null,
  set_id uuid not null,
  shown boolean not null,
  updated_at timestamptz not null default now(),
  primary key (round_id, question_id),
  foreign key (round_id, set_id) references public.clickmoa_rounds(id, set_id) on delete cascade,
  foreign key (question_id, set_id) references public.clickmoa_questions(id, set_id) on delete cascade
);

-- ------------------------------------------------------------------
-- 2. 고친 시각·차시 규칙
-- ------------------------------------------------------------------
create function public.clickmoa_touch() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create function public.clickmoa_bump_set() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  update public.clickmoa_sets set updated_at = now()
   where id = coalesce(new.set_id, old.set_id) and updated_at < now() - interval '2 seconds';
  return null;
end $$;
-- 끝난 차시는 다시 열거나 현재 질문을 다른 질문으로 바꾸지 못한다(질문을 지워서 칸이 비는 것은 허용)
create function public.clickmoa_round_guard() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if old.status = 'ended' and (new.status <> 'ended' or (new.current_question_id is not null and new.current_question_id is distinct from old.current_question_id)) then
    raise exception '끝난 차시는 바꿀 수 없어요' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.clickmoa_touch(), public.clickmoa_bump_set(), public.clickmoa_round_guard() from public, anon, authenticated;
create trigger clickmoa_sets_touch before update on public.clickmoa_sets for each row execute function public.clickmoa_touch();
create trigger clickmoa_reveals_touch before update on public.clickmoa_reveals for each row execute function public.clickmoa_touch();
create trigger clickmoa_questions_bump after insert or update or delete on public.clickmoa_questions for each row execute function public.clickmoa_bump_set();
create trigger clickmoa_rounds_guard before update on public.clickmoa_rounds for each row execute function public.clickmoa_round_guard();

-- ------------------------------------------------------------------
-- 3. 권한(RLS). 교사: 인증된 교사 + 자기 세트. 학생: 정책 없음(서버 함수가 service 키로 접근)
-- ------------------------------------------------------------------
create function public.clickmoa_owns_set(p_set uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select (select private.is_verified_teacher())
     and exists (select 1 from public.clickmoa_sets s where s.id = p_set and s.teacher_id = (select auth.uid()))
$$;
create function public.clickmoa_owns_round(p_round uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select (select private.is_verified_teacher())
     and exists (select 1 from public.clickmoa_rounds r join public.clickmoa_sets s on s.id = r.set_id
                 where r.id = p_round and s.teacher_id = (select auth.uid()))
$$;
revoke execute on function public.clickmoa_owns_set(uuid), public.clickmoa_owns_round(uuid) from public, anon;
grant execute on function public.clickmoa_owns_set(uuid), public.clickmoa_owns_round(uuid) to authenticated;

alter table public.clickmoa_sets         enable row level security;
alter table public.clickmoa_questions    enable row level security;
alter table public.clickmoa_rounds       enable row level security;
alter table public.clickmoa_participants enable row level security;
alter table public.clickmoa_responses    enable row level security;
alter table public.clickmoa_reveals      enable row level security;
revoke all on public.clickmoa_sets, public.clickmoa_questions, public.clickmoa_rounds,
              public.clickmoa_participants, public.clickmoa_responses, public.clickmoa_reveals from anon, authenticated;

-- 교사가 쓸 수 있는 칸만 열어 둔다. 응답·접속 명단은 교사가 쓰지 못한다(서버 함수만). 질문 유형은 만든 뒤 바꾸지 못한다
grant select, delete on public.clickmoa_sets to authenticated;
grant insert (teacher_id, title), update (title) on public.clickmoa_sets to authenticated;
grant select, delete on public.clickmoa_questions to authenticated;
grant insert (set_id, position, type, text, options, scale_min, scale_max, scale_min_label, scale_max_label, display_format, result_mode, show_names),
      update (position, text, options, scale_min, scale_max, scale_min_label, scale_max_label, display_format, result_mode, show_names)
  on public.clickmoa_questions to authenticated;
grant select, delete on public.clickmoa_rounds to authenticated;          -- 차시는 clickmoa_start_round 로만 만든다
grant update (current_question_id, status, ended_at) on public.clickmoa_rounds to authenticated;
grant select on public.clickmoa_participants to authenticated;
grant select, delete on public.clickmoa_responses to authenticated;
grant select, delete on public.clickmoa_reveals to authenticated;
grant insert (round_id, question_id, set_id, shown), update (shown) on public.clickmoa_reveals to authenticated;

create policy clickmoa_sets_owner on public.clickmoa_sets for all to authenticated
  using (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()))
  with check (teacher_id = (select auth.uid()) and (select private.is_verified_teacher()));
create policy clickmoa_questions_owner on public.clickmoa_questions for all to authenticated
  using ((select public.clickmoa_owns_set(set_id))) with check ((select public.clickmoa_owns_set(set_id)));
create policy clickmoa_rounds_owner on public.clickmoa_rounds for all to authenticated
  using ((select public.clickmoa_owns_set(set_id))) with check ((select public.clickmoa_owns_set(set_id)));
create policy clickmoa_participants_read on public.clickmoa_participants for select to authenticated
  using ((select public.clickmoa_owns_round(round_id)));
create policy clickmoa_responses_read on public.clickmoa_responses for select to authenticated
  using ((select public.clickmoa_owns_set(set_id)));
create policy clickmoa_responses_delete on public.clickmoa_responses for delete to authenticated
  using ((select public.clickmoa_owns_set(set_id)));
create policy clickmoa_reveals_owner on public.clickmoa_reveals for all to authenticated
  using ((select public.clickmoa_owns_set(set_id))) with check ((select public.clickmoa_owns_set(set_id)));

-- ------------------------------------------------------------------
-- 4. 교사용 함수
-- ------------------------------------------------------------------
-- 새 차시 시작: 진행 중인 차시를 끝내고, 다음 번호의 차시를 첫 질문으로 시작한다
create function public.clickmoa_start_round(p_set uuid) returns public.clickmoa_rounds
  language plpgsql security definer set search_path = '' as $$
declare
  r public.clickmoa_rounds;
  first_q uuid;
begin
  if not (select public.clickmoa_owns_set(p_set)) then
    raise exception '권한이 없어요' using errcode = '42501';
  end if;
  perform 1 from public.clickmoa_sets where id = p_set for update;
  select id into first_q from public.clickmoa_questions where set_id = p_set order by position, created_at limit 1;
  if first_q is null then
    raise exception '질문이 없어요' using errcode = '23514';
  end if;
  update public.clickmoa_rounds set status = 'ended', ended_at = now() where set_id = p_set and status = 'running';
  insert into public.clickmoa_rounds (set_id, round_number, current_question_id)
  values (p_set, coalesce((select max(round_number) from public.clickmoa_rounds where set_id = p_set), 0) + 1, first_q)
  returning * into r;
  return r;
end $$;
revoke execute on function public.clickmoa_start_round(uuid) from public, anon;
grant execute on function public.clickmoa_start_round(uuid) to authenticated;

-- 세트 목록의 질문 수·차시 수·진행 중 여부. 부른 교사의 권한(RLS)으로 센다
create function public.clickmoa_set_counts() returns table (set_id uuid, question_count bigint, round_count bigint, running boolean)
  language sql stable security invoker set search_path = '' as $$
  select s.id,
         (select count(*) from public.clickmoa_questions q where q.set_id = s.id),
         (select count(*) from public.clickmoa_rounds r where r.set_id = s.id),
         exists (select 1 from public.clickmoa_rounds r where r.set_id = s.id and r.status = 'running')
    from public.clickmoa_sets s
$$;
revoke execute on function public.clickmoa_set_counts() from public, anon;
grant execute on function public.clickmoa_set_counts() to authenticated;
