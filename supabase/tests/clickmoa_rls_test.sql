-- 클릭모아 RLS 시험. 한 트랜잭션 안에서 실행하고 마지막에 롤백한다 → 가짜 데이터는 남지 않음.
-- 실행: Supabase SQL Editor 또는 MCP execute_sql 에 그대로 붙여 넣는다. 마지막 결과 표의 pass 가 모두 true 여야 한다.
begin;
set local search_path = public;
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('11111111-1111-4111-8111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t1@test.invalid','{"provider":"kakao"}','{"name":"교사A"}',now(),now()),
       ('22222222-2222-4222-8222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t2@test.invalid','{"provider":"kakao"}','{"name":"교사B"}',now(),now()),
       ('33333333-3333-4333-8333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','t3@test.invalid','{"provider":"kakao"}','{"name":"미인증"}',now(),now());
update profiles set teacher_status='verified' where id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
insert into students (id, teacher_id, grade, class_no, number) values
  ('aaaaaaaa-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111',3,2,1),
  ('aaaaaaaa-0000-4000-8000-000000000002','11111111-1111-4111-8111-111111111111',3,2,2),
  ('bbbbbbbb-0000-4000-8000-000000000001','22222222-2222-4222-8222-222222222222',4,1,1);

-- 세트 A(교사A): 단어 구름·퀴즈·객관식·척도 / 세트 B(교사B): 객관식 / 세트 C(교사A): 질문 없음
insert into clickmoa_sets (id, teacher_id, title) values
  ('50000000-0000-4000-8000-00000000000a','11111111-1111-4111-8111-111111111111','A 세트'),
  ('50000000-0000-4000-8000-00000000000b','22222222-2222-4222-8222-222222222222','B 세트'),
  ('50000000-0000-4000-8000-00000000000c','11111111-1111-4111-8111-111111111111','빈 세트');
insert into clickmoa_questions (id, set_id, position, type, text, options, scale_min, scale_max, display_format, result_mode) values
  ('a0000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-00000000000a',0,'word_cloud','떠오르는 단어',null,null,null,'cloud','teacher'),
  ('a0000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-00000000000a',1,'quiz','물의 상태',
     '[{"id":"o1","label":"고체"},{"id":"o2","label":"액체","correct":true},{"id":"o3","label":"기체"}]',null,null,null,'teacher'),
  ('a0000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-00000000000a',2,'multiple_choice','좋아하는 계절',
     '[{"id":"o1","label":"봄"},{"id":"o2","label":"여름"}]',null,null,null,'live'),
  ('a0000000-0000-4000-8000-000000000004','50000000-0000-4000-8000-00000000000a',3,'scale','오늘 기분',null,1,5,null,'live'),
  ('b0000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-00000000000b',0,'multiple_choice','B 질문',
     '[{"id":"o1","label":"가"},{"id":"o2","label":"나"}]',null,null,null,'live');
-- 끝난 1차시(세트 A)와 진행 중인 세트 B 의 차시. 응답·접속은 서버 함수가 하는 일이라 여기서는 직접 넣는다
insert into clickmoa_rounds (id, set_id, round_number, status, current_question_id, ended_at) values
  ('c0000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-00000000000a',1,'ended','a0000000-0000-4000-8000-000000000003',now());
insert into clickmoa_rounds (id, set_id, round_number, status, current_question_id) values
  ('c0000000-0000-4000-8000-00000000000b','50000000-0000-4000-8000-00000000000b',1,'running','b0000000-0000-4000-8000-000000000001');
insert into clickmoa_participants (round_id, student_id) values
  ('c0000000-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000002'),
  ('c0000000-0000-4000-8000-00000000000b','bbbbbbbb-0000-4000-8000-000000000001');
insert into clickmoa_responses (set_id, round_id, question_id, student_id, answer, is_correct) values
  ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003','aaaaaaaa-0000-4000-8000-000000000001','{"option_id":"o1"}',null),
  ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003','aaaaaaaa-0000-4000-8000-000000000002','{"option_id":"o2"}',null),
  ('50000000-0000-4000-8000-00000000000b','c0000000-0000-4000-8000-00000000000b','b0000000-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000001','{"option_id":"o1"}',null);

create temp table r (n int generated always as identity, name text, pass bool) on commit drop;
grant all on r to authenticated, anon; grant usage, select on sequence r_n_seq to authenticated, anon;

-- ------------------------------------------------------------------
-- 서버 함수(service 키)가 하는 일의 규칙: 한 번만, 같은 세트끼리만
-- ------------------------------------------------------------------
do $$ begin
  insert into clickmoa_responses (set_id, round_id, question_id, student_id, answer) values
    ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003','aaaaaaaa-0000-4000-8000-000000000001','{"option_id":"o2"}');
  insert into r(name,pass) values ('서버: 같은 학생이 같은 질문에 두 번 응답 못 함', false);
exception when unique_violation then insert into r(name,pass) values ('서버: 같은 학생이 같은 질문에 두 번 응답 못 함', true); end $$;
do $$ begin
  insert into clickmoa_responses (set_id, round_id, question_id, student_id, answer) values
    ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000001','{"option_id":"o1"}');
  insert into r(name,pass) values ('서버: 다른 세트의 질문에 응답 못 함', false);
exception when foreign_key_violation then insert into r(name,pass) values ('서버: 다른 세트의 질문에 응답 못 함', true); end $$;
do $$ begin
  insert into clickmoa_responses (set_id, round_id, question_id, student_id, answer) values
    ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-00000000000b','a0000000-0000-4000-8000-000000000003','aaaaaaaa-0000-4000-8000-000000000001','{"option_id":"o1"}');
  insert into r(name,pass) values ('서버: 다른 세트의 차시에 응답 못 함', false);
exception when foreign_key_violation then insert into r(name,pass) values ('서버: 다른 세트의 차시에 응답 못 함', true); end $$;
do $$ begin
  insert into clickmoa_responses (set_id, round_id, question_id, student_id, answer) values
    ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004','aaaaaaaa-0000-4000-8000-000000000001','"문자열"');
  insert into r(name,pass) values ('서버: 응답은 객체만', false);
exception when check_violation then insert into r(name,pass) values ('서버: 응답은 객체만', true); end $$;

-- ------------------------------------------------------------------
-- 교사A
-- ------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
insert into r(name,pass) select '교사A: 자기 세트만 보임', (select count(*) from clickmoa_sets)=2;
insert into r(name,pass) select '교사A: 다른 교사의 질문·차시·응답·접속·공개 안 보임',
  (select count(*) from clickmoa_questions)=4 and (select count(*) from clickmoa_rounds)=1
  and (select count(*) from clickmoa_responses)=2 and (select count(*) from clickmoa_participants)=2;
insert into r(name,pass) select '교사A: 세트 목록 함수는 자기 세트만(질문 수·차시 수)',
  (select count(*) from clickmoa_set_counts())=2
  and (select question_count from clickmoa_set_counts() where set_id='50000000-0000-4000-8000-00000000000a')=4
  and (select round_count from clickmoa_set_counts() where set_id='50000000-0000-4000-8000-00000000000a')=1;
insert into clickmoa_sets (teacher_id, title) values ('11111111-1111-4111-8111-111111111111','새 세트');
insert into r(name,pass) select '교사A: 세트 만들기', (select count(*) from clickmoa_sets where title='새 세트')=1;
do $$ begin
  insert into clickmoa_sets (teacher_id, title) values ('22222222-2222-4222-8222-222222222222','남의 이름으로');
  insert into r(name,pass) values ('교사A: 다른 교사 이름으로 세트 못 만듦', false);
exception when others then insert into r(name,pass) values ('교사A: 다른 교사 이름으로 세트 못 만듦', true); end $$;
do $$ begin
  update clickmoa_sets set teacher_id='22222222-2222-4222-8222-222222222222' where id='50000000-0000-4000-8000-00000000000a';
  insert into r(name,pass) values ('교사A: 세트 주인 못 바꿈', false);
exception when others then insert into r(name,pass) values ('교사A: 세트 주인 못 바꿈', true); end $$;
do $$ begin
  insert into clickmoa_sets (teacher_id, title) values ('11111111-1111-4111-8111-111111111111','   ');
  insert into r(name,pass) values ('교사A: 빈 제목 막힘', false);
exception when check_violation then insert into r(name,pass) values ('교사A: 빈 제목 막힘', true); end $$;

-- 질문 모양 검사
insert into clickmoa_questions (set_id, position, type, text, options, result_mode, show_names)
values ('50000000-0000-4000-8000-00000000000a',4,'multiple_choice','새 객관식','[{"id":"o1","label":"가"},{"id":"o2","label":"나"},{"id":"o3","label":"다"}]','live',false);
insert into clickmoa_questions (set_id, position, type, text, show_names)
values ('50000000-0000-4000-8000-00000000000a',5,'open_ended','자유 의견',true);
insert into clickmoa_questions (set_id, position, type, text, options)
values ('50000000-0000-4000-8000-00000000000a',6,'ranking','순위','[{"id":"o1","label":"가"},{"id":"o2","label":"나"}]');
insert into r(name,pass) select '교사A: 객관식·주관식(이름 표시)·순위 질문 만들기',
  (select count(*) from clickmoa_questions where set_id='50000000-0000-4000-8000-00000000000a')=7
  and (select show_names from clickmoa_questions where text='자유 의견')
  and (select result_mode from clickmoa_questions where text='자유 의견')='teacher';
do $$ begin
  insert into clickmoa_questions (set_id, type, text, options) values ('50000000-0000-4000-8000-00000000000a','multiple_choice','보기 하나','[{"id":"o1","label":"가"}]');
  insert into r(name,pass) values ('질문: 보기 1개 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 보기 1개 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, options) values ('50000000-0000-4000-8000-00000000000a','multiple_choice','보기 아홉','[{"id":"1","label":"a"},{"id":"2","label":"a"},{"id":"3","label":"a"},{"id":"4","label":"a"},{"id":"5","label":"a"},{"id":"6","label":"a"},{"id":"7","label":"a"},{"id":"8","label":"a"},{"id":"9","label":"a"}]');
  insert into r(name,pass) values ('질문: 보기 9개 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 보기 9개 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, options) values ('50000000-0000-4000-8000-00000000000a','multiple_choice','같은 id','[{"id":"o1","label":"가"},{"id":"o1","label":"나"}]');
  insert into r(name,pass) values ('질문: 보기 id 중복 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 보기 id 중복 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, options) values ('50000000-0000-4000-8000-00000000000a','multiple_choice','정답 표시','[{"id":"o1","label":"가","correct":true},{"id":"o2","label":"나"}]');
  insert into r(name,pass) values ('질문: 객관식에 정답 표시 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 객관식에 정답 표시 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, options) values ('50000000-0000-4000-8000-00000000000a','quiz','정답 없음','[{"id":"o1","label":"가"},{"id":"o2","label":"나"}]');
  insert into r(name,pass) values ('질문: 퀴즈 정답 0개 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 퀴즈 정답 0개 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, options) values ('50000000-0000-4000-8000-00000000000a','quiz','정답 둘','[{"id":"o1","label":"가","correct":true},{"id":"o2","label":"나","correct":true}]');
  insert into r(name,pass) values ('질문: 퀴즈 정답 2개 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 퀴즈 정답 2개 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, scale_min, scale_max) values ('50000000-0000-4000-8000-00000000000a','scale','척도 거꾸로',5,1);
  insert into r(name,pass) values ('질문: 척도 최소가 최대보다 크면 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 척도 최소가 최대보다 크면 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, scale_min, scale_max) values ('50000000-0000-4000-8000-00000000000a','scale','척도 너무 넓음',0,11);
  insert into r(name,pass) values ('질문: 척도 범위 초과 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 척도 범위 초과 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text) values ('50000000-0000-4000-8000-00000000000a','word_cloud','표시 방식 없음');
  insert into r(name,pass) values ('질문: 단어 구름은 표시 방식 필요', false);
exception when check_violation then insert into r(name,pass) values ('질문: 단어 구름은 표시 방식 필요', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text, options) values ('50000000-0000-4000-8000-00000000000a','open_ended','주관식에 보기','[{"id":"o1","label":"가"},{"id":"o2","label":"나"}]');
  insert into r(name,pass) values ('질문: 주관식에 보기 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 주관식에 보기 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text) values ('50000000-0000-4000-8000-00000000000a','open_ended',repeat('가',201));
  insert into r(name,pass) values ('질문: 질문 글 200자 초과 막힘', false);
exception when check_violation then insert into r(name,pass) values ('질문: 질문 글 200자 초과 막힘', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text) values ('50000000-0000-4000-8000-00000000000a','open_ended','결과 방식'); update clickmoa_questions set result_mode='아무때나' where text='결과 방식';
  insert into r(name,pass) values ('질문: 결과 공개 방식은 live·teacher 만', false);
exception when check_violation then insert into r(name,pass) values ('질문: 결과 공개 방식은 live·teacher 만', true); end $$;
do $$ begin
  insert into clickmoa_questions (set_id, type, text) values ('50000000-0000-4000-8000-00000000000b','open_ended','남의 세트');
  insert into r(name,pass) values ('교사A: 다른 교사 세트에 질문 못 넣음', false);
exception when others then insert into r(name,pass) values ('교사A: 다른 교사 세트에 질문 못 넣음', true); end $$;
do $$ begin
  update clickmoa_questions set type='open_ended', options=null where id='a0000000-0000-4000-8000-000000000003';
  insert into r(name,pass) values ('교사A: 질문 유형은 바꾸지 못함', false);
exception when others then insert into r(name,pass) values ('교사A: 질문 유형은 바꾸지 못함', true); end $$;
update clickmoa_questions set result_mode='teacher', show_names=true, position=9 where id='a0000000-0000-4000-8000-000000000003';
insert into r(name,pass) select '교사A: 결과 공개 방식·이름 표시·순서 고치기',
  (select result_mode='teacher' and show_names and position=9 from clickmoa_questions where id='a0000000-0000-4000-8000-000000000003');
update clickmoa_questions set result_mode='live', show_names=false, position=2 where id='a0000000-0000-4000-8000-000000000003';

-- 차시
do $$ begin
  perform clickmoa_start_round('50000000-0000-4000-8000-00000000000c');
  insert into r(name,pass) values ('차시: 질문 없는 세트는 시작 못 함', false);
exception when check_violation then insert into r(name,pass) values ('차시: 질문 없는 세트는 시작 못 함', true); end $$;
do $$ begin
  perform clickmoa_start_round('50000000-0000-4000-8000-00000000000b');
  insert into r(name,pass) values ('차시: 다른 교사 세트는 시작 못 함', false);
exception when insufficient_privilege then insert into r(name,pass) values ('차시: 다른 교사 세트는 시작 못 함', true); end $$;
do $$ begin perform clickmoa_start_round('50000000-0000-4000-8000-00000000000a'); end $$;
insert into r(name,pass) select '차시: 시작하면 2차시·진행 중·첫 질문',
  (select round_number=2 and status='running' and current_question_id='a0000000-0000-4000-8000-000000000001'
     from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and round_number=2);
do $$ begin perform clickmoa_start_round('50000000-0000-4000-8000-00000000000a'); end $$;
insert into r(name,pass) select '차시: 다시 시작하면 3차시, 진행 중인 차시는 하나뿐',
  (select count(*) from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and status='running')=1
  and (select status from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and round_number=2)='ended'
  and (select round_number from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and status='running')=3;
do $$ begin
  insert into clickmoa_rounds (set_id, round_number) values ('50000000-0000-4000-8000-00000000000a', 9);
  insert into r(name,pass) values ('차시: 교사가 직접 차시를 만들지 못함(함수로만)', false);
exception when insufficient_privilege then insert into r(name,pass) values ('차시: 교사가 직접 차시를 만들지 못함(함수로만)', true); end $$;
update clickmoa_rounds set current_question_id='a0000000-0000-4000-8000-000000000002'
 where set_id='50000000-0000-4000-8000-00000000000a' and status='running';
insert into r(name,pass) select '차시: 다음 질문으로 넘기기',
  (select current_question_id from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and status='running')='a0000000-0000-4000-8000-000000000002';
do $$ begin
  update clickmoa_rounds set current_question_id='b0000000-0000-4000-8000-000000000001' where set_id='50000000-0000-4000-8000-00000000000a' and status='running';
  insert into r(name,pass) values ('차시: 다른 세트의 질문으로 못 넘김', false);
exception when foreign_key_violation then insert into r(name,pass) values ('차시: 다른 세트의 질문으로 못 넘김', true); end $$;
do $$ begin
  update clickmoa_rounds set status='running', ended_at=null where set_id='50000000-0000-4000-8000-00000000000a' and round_number=1;
  insert into r(name,pass) values ('차시: 끝난 차시는 다시 못 엶', false);
exception when others then insert into r(name,pass) values ('차시: 끝난 차시는 다시 못 엶', true); end $$;
do $$ begin
  update clickmoa_rounds set status='ended' where set_id='50000000-0000-4000-8000-00000000000a' and status='running';
  insert into r(name,pass) values ('차시: ended 인데 끝난 시각 없으면 막힘', false);
exception when check_violation then insert into r(name,pass) values ('차시: ended 인데 끝난 시각 없으면 막힘', true); end $$;
update clickmoa_rounds set status='ended', ended_at=now() where set_id='50000000-0000-4000-8000-00000000000a' and status='running';
insert into r(name,pass) select '차시: 끝내기', (select count(*) from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and status='running')=0;

-- 결과 공개
insert into clickmoa_reveals (round_id, question_id, set_id, shown)
select id, 'a0000000-0000-4000-8000-000000000001', set_id, true from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and round_number=3;
update clickmoa_reveals set shown=false where question_id='a0000000-0000-4000-8000-000000000001';
insert into r(name,pass) select '공개: 교사가 자기 차시의 공개 상태를 켜고 끔', (select count(*) from clickmoa_reveals)=1 and (select shown from clickmoa_reveals)=false;
do $$ begin
  insert into clickmoa_reveals (round_id, question_id, set_id, shown) values ('c0000000-0000-4000-8000-00000000000b','b0000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-00000000000b',true);
  insert into r(name,pass) values ('공개: 다른 교사 차시는 못 바꿈', false);
exception when others then insert into r(name,pass) values ('공개: 다른 교사 차시는 못 바꿈', true); end $$;
do $$ begin
  insert into clickmoa_reveals (round_id, question_id, set_id, shown)
  select id, 'a0000000-0000-4000-8000-000000000002', set_id, true from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and round_number=3;
  insert into clickmoa_reveals (round_id, question_id, set_id, shown)
  select id, 'b0000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-00000000000a', true from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a' and round_number=3;
  insert into r(name,pass) values ('공개: 다른 세트의 질문은 못 공개', false);
exception when foreign_key_violation then insert into r(name,pass) values ('공개: 다른 세트의 질문은 못 공개', true); end $$;

-- 응답·접속은 교사가 쓰지 못한다(서버 함수만). 지우기는 자기 것만
do $$ begin
  insert into clickmoa_responses (set_id, round_id, question_id, answer) values ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004','{"value":3}');
  insert into r(name,pass) values ('교사A: 응답을 직접 못 넣음', false);
exception when insufficient_privilege then insert into r(name,pass) values ('교사A: 응답을 직접 못 넣음', true); end $$;
do $$ begin
  insert into clickmoa_participants (round_id, student_id) values ('c0000000-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000001');
  insert into r(name,pass) values ('교사A: 접속 명단을 직접 못 넣음', false);
exception when insufficient_privilege then insert into r(name,pass) values ('교사A: 접속 명단을 직접 못 넣음', true); end $$;
do $$ begin
  update clickmoa_responses set answer='{"option_id":"o2"}' where question_id='a0000000-0000-4000-8000-000000000003';
  insert into r(name,pass) values ('교사A: 응답을 고치지 못함', false);
exception when insufficient_privilege then insert into r(name,pass) values ('교사A: 응답을 고치지 못함', true); end $$;
delete from clickmoa_responses where set_id='50000000-0000-4000-8000-00000000000b';   -- 남의 것이라 0행(아래 교사B 시험에서 그대로 1개인지 확인)

-- ------------------------------------------------------------------
-- 교사B·미인증 교사·로그인 안 한 사람
-- ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
insert into r(name,pass) select '교사B: 자기 것만 보임(세트 1·차시 1·응답 1·접속 1)',
  (select count(*) from clickmoa_sets)=1 and (select count(*) from clickmoa_rounds)=1
  and (select count(*) from clickmoa_responses)=1 and (select count(*) from clickmoa_participants)=1
  and (select count(*) from clickmoa_questions)=1 and (select count(*) from clickmoa_reveals)=0;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
insert into r(name,pass) select '미인증 교사: 아무것도 안 보임', (select count(*) from clickmoa_sets)=0 and (select count(*) from clickmoa_questions)=0;
do $$ begin
  insert into clickmoa_sets (teacher_id, title) values ('33333333-3333-4333-8333-333333333333','미인증 세트');
  insert into r(name,pass) values ('미인증 교사: 세트 못 만듦', false);
exception when others then insert into r(name,pass) values ('미인증 교사: 세트 못 만듦', true); end $$;
do $$ begin
  perform clickmoa_start_round('50000000-0000-4000-8000-00000000000a');
  insert into r(name,pass) values ('미인증 교사: 차시 못 시작', false);
exception when insufficient_privilege then insert into r(name,pass) values ('미인증 교사: 차시 못 시작', true); end $$;
reset role;
set local role anon;
do $$ begin
  perform count(*) from clickmoa_responses;
  insert into r(name,pass) values ('로그인 안 한 사람(학생 기기 포함): 응답 표 못 읽음', false);
exception when insufficient_privilege then insert into r(name,pass) values ('로그인 안 한 사람(학생 기기 포함): 응답 표 못 읽음', true); end $$;
do $$ begin
  perform count(*) from clickmoa_questions;
  insert into r(name,pass) values ('로그인 안 한 사람: 질문 표(정답 포함) 못 읽음', false);
exception when insufficient_privilege then insert into r(name,pass) values ('로그인 안 한 사람: 질문 표(정답 포함) 못 읽음', true); end $$;
do $$ begin
  insert into clickmoa_responses (set_id, round_id, question_id, answer) values ('50000000-0000-4000-8000-00000000000a','c0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000004','{"value":3}');
  insert into r(name,pass) values ('로그인 안 한 사람: 응답 못 씀', false);
exception when insufficient_privilege then insert into r(name,pass) values ('로그인 안 한 사람: 응답 못 씀', true); end $$;
do $$ begin
  perform clickmoa_start_round('50000000-0000-4000-8000-00000000000a');
  insert into r(name,pass) values ('로그인 안 한 사람: 차시 못 시작', false);
exception when insufficient_privilege then insert into r(name,pass) values ('로그인 안 한 사람: 차시 못 시작', true); end $$;
reset role;

-- ------------------------------------------------------------------
-- 지우기: 학생·질문·세트
-- ------------------------------------------------------------------
delete from students where id='aaaaaaaa-0000-4000-8000-000000000001';
insert into r(name,pass) select '학생 삭제: 응답은 남고 학생 칸만 비며 접속 명단에서 빠짐',
  (select count(*) from clickmoa_responses where round_id='c0000000-0000-4000-8000-000000000001')=2
  and (select count(*) from clickmoa_responses where round_id='c0000000-0000-4000-8000-000000000001' and student_id is null)=1
  and (select count(*) from clickmoa_participants where round_id='c0000000-0000-4000-8000-000000000001')=1;
delete from clickmoa_questions where id='a0000000-0000-4000-8000-000000000003';
insert into r(name,pass) select '질문 삭제: 그 질문의 응답·공개 상태도 함께 지워지고 차시는 남음',
  (select count(*) from clickmoa_responses where question_id='a0000000-0000-4000-8000-000000000003')=0
  and (select count(*) from clickmoa_rounds where id='c0000000-0000-4000-8000-000000000001')=1
  and (select current_question_id is null from clickmoa_rounds where id='c0000000-0000-4000-8000-000000000001');
delete from clickmoa_sets where id='50000000-0000-4000-8000-00000000000a';
insert into r(name,pass) select '세트 삭제: 질문·차시·응답·접속·공개 상태도 함께 지워짐',
  (select count(*) from clickmoa_questions where set_id='50000000-0000-4000-8000-00000000000a')=0
  and (select count(*) from clickmoa_rounds where set_id='50000000-0000-4000-8000-00000000000a')=0
  and (select count(*) from clickmoa_responses where set_id='50000000-0000-4000-8000-00000000000a')=0
  and (select count(*) from clickmoa_reveals where set_id='50000000-0000-4000-8000-00000000000a')=0
  and (select count(*) from clickmoa_participants where round_id='c0000000-0000-4000-8000-000000000001')=0;

select n, name, pass from r order by n;
rollback;
