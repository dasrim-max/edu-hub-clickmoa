// 클릭모아 학생 쪽. 학생은 DB 를 직접 쓰지 못하고 이 함수만 거친다(세션·참여 자격은 공통 입구 studentRequest 가 확인).
//   content_id = 질문 세트 id                    : 그 세트 하나
//   content_id = APP_ENTRY_ID(앱 전체 링크·앱 묶음) : "sets" 로 지금 진행 중인 세트 목록 → 고른 세트 id 를 content_id 로 state·answer
//     (studentRequest 의 entry: 앱 전체 자격으로 이 앱의 다른 세트도 통과. 그 세트가 이 학생의 선생님 것인지는 아래에서 s.teacher_id 로 확인)
// action
//   sets    진행 중인 차시가 있는 세트 목록(고르기 화면용)
//   state   지금 질문·내가 답했는지·(공개된 경우) 결과. 부를 때마다 접속 명단에 올린다
//   answer  지금 질문에 답하기(질문마다 한 번). 돌려주는 값은 state 와 같다
// 결과 공개: 질문의 방식(바로 공개 = 내가 답한 뒤 / 선생님이 공개)과 선생님이 누른 공개·숨김(clickmoa_reveals)으로 서버가 정한다.
//   공개가 아니면 집계 자체를 보내지 않는다. 퀴즈의 정답 표시는 결과가 공개될 때만 나간다.
// 학생 id 로만 기록한다(실명·별명을 복사해 두지 않음). 이름 표시를 켠 질문의 결과에만 번호·별명을 붙인다.
import { json } from "../_shared/common.ts";
import { studentRequest } from "../_shared/student-app.ts";
import { aggregate } from "./aggregate.js";
import { APP_ENTRY_ID, SLUG, checkAnswer, indexOfQuestion, isUuid, publicQuestion, resultVisible, type QuestionRow } from "./logic.ts";

const ACTIONS = ["sets", "state", "answer"];
const Q_COLS = "id, position, type, text, options, scale_min, scale_max, scale_min_label, scale_max_label, display_format, result_mode, show_names";
const STUDENT = "student:students(id, grade, class_no, number, nickname)";
const SEEN_EVERY_MS = 30_000;

Deno.serve(async (req: Request) => {
  const r = await studentRequest(req, SLUG, { entry: true });
  if ("res" in r) return r.res;
  const { admin, s, b, content_id } = r;
  const action = String(b.action ?? "");
  if (!ACTIONS.includes(action)) return json(req, { error: "bad_request" }, 400);
  const fail = (status: number, error: string, message: string) => json(req, { error, message }, status);

  // 앱 전체로 들어온 학생: 지금 진행 중인 세트 고르기
  if (action === "sets") {
    if (content_id !== APP_ENTRY_ID) return json(req, { error: "bad_request" }, 400);
    const { data } = await admin.from("clickmoa_rounds")
      .select("set_id, round_number, set:clickmoa_sets!inner(id, title, teacher_id)")
      .eq("status", "running").eq("set.teacher_id", s.teacher_id).limit(50);
    // deno-lint-ignore no-explicit-any
    const sets = (data ?? []).map((x: any) => ({ id: x.set.id as string, title: x.set.title as string, round_number: x.round_number as number }));
    return json(req, { ok: true, sets });
  }

  const setId = content_id === APP_ENTRY_ID ? b.set_id : content_id;
  if (!isUuid(setId)) return json(req, { error: "bad_request" }, 400);
  // 이 학생의 선생님 세트만(다른 선생님 세트 번호를 넣어도 찾지 못한다)
  const { data: set } = await admin.from("clickmoa_sets").select("id, title").eq("id", setId).eq("teacher_id", s.teacher_id).maybeSingle();
  if (!set) return fail(404, "not_found", "질문을 찾지 못했어요. 선생님께 확인해 주세요.");
  const me = s.student_id;

  /** 지금 상태를 만들어 돌려준다(state·answer 가 함께 쓴다) */
  async function state() {
    const { data: round } = await admin.from("clickmoa_rounds").select("id, round_number, current_question_id")
      .eq("set_id", set!.id).eq("status", "running").maybeSingle();
    if (!round) {
      const { count } = await admin.from("clickmoa_rounds").select("id", { count: "exact", head: true }).eq("set_id", set!.id);
      return { ok: true, set: { title: set!.title }, idle: (count ?? 0) > 0 ? "ended" : "waiting", round: null, question: null, answered: false, result: null };
    }
    // 접속 명단: 처음이면 올리고, 30초가 지났으면 마지막 접속 시각만 고친다
    const { data: seen } = await admin.from("clickmoa_participants").select("last_seen_at").eq("round_id", round.id).eq("student_id", me).maybeSingle();
    if (!seen) await admin.from("clickmoa_participants").upsert({ round_id: round.id, student_id: me }, { onConflict: "round_id,student_id", ignoreDuplicates: true });
    else if (Date.now() - new Date(seen.last_seen_at).getTime() > SEEN_EVERY_MS) await admin.from("clickmoa_participants").update({ last_seen_at: new Date().toISOString() }).eq("round_id", round.id).eq("student_id", me);

    const { data: list } = await admin.from("clickmoa_questions").select(Q_COLS).eq("set_id", set!.id).order("position").order("created_at");
    const questions = (list ?? []) as QuestionRow[];
    const idx = indexOfQuestion(questions, round.current_question_id);
    const roundInfo = { number: round.round_number as number };
    if (idx < 0) return { ok: true, set: { title: set!.title }, idle: "waiting", round: roundInfo, question: null, answered: false, result: null };
    const q = questions[idx];

    const { data: mine } = await admin.from("clickmoa_responses").select("id").eq("round_id", round.id).eq("question_id", q.id).eq("student_id", me).maybeSingle();
    const answered = !!mine;
    const { data: reveal } = await admin.from("clickmoa_reveals").select("shown").eq("round_id", round.id).eq("question_id", q.id).maybeSingle();
    let result = null;
    if (resultVisible(q.result_mode, reveal, answered)) {
      const { data: rows } = await admin.from("clickmoa_responses").select(`answer, created_at, ${STUDENT}`).eq("round_id", round.id).eq("question_id", q.id).limit(2000);
      result = aggregate(q, rows ?? [], { names: q.show_names, correct: true });
    }
    return { ok: true, set: { title: set!.title }, idle: null, round: roundInfo, question: publicQuestion(q, idx, questions.length), answered, last: idx === questions.length - 1, result };
  }

  if (action === "state") return json(req, await state());

  // answer: 지금 질문에만, 질문마다 한 번
  if (!isUuid(b.question_id)) return json(req, { error: "bad_request" }, 400);
  const { data: round } = await admin.from("clickmoa_rounds").select("id, current_question_id").eq("set_id", set.id).eq("status", "running").maybeSingle();
  if (!round) return fail(409, "no_round", "지금은 답할 수 없어요. 선생님이 시작하면 다시 해 주세요.");
  if (round.current_question_id !== b.question_id) return fail(409, "moved", "선생님이 다음 질문으로 넘어갔어요.");
  const { data: q } = await admin.from("clickmoa_questions").select(Q_COLS).eq("id", b.question_id).eq("set_id", set.id).maybeSingle();
  if (!q) return fail(404, "not_found", "질문을 찾지 못했어요.");
  const checked = checkAnswer(q as QuestionRow, b.answer);
  if ("error" in checked) return fail(400, checked.error, checked.message);
  const { error } = await admin.from("clickmoa_responses").insert({
    set_id: set.id, round_id: round.id, question_id: q.id, student_id: me, answer: checked.answer, is_correct: checked.is_correct,
  });
  // 이미 답했으면(두 번 눌렀거나 다른 기기) 오류 없이 지금 상태를 돌려준다
  if (error && error.code !== "23505") return fail(500, "server_error", "답을 저장하지 못했어요. 다시 해 주세요.");
  return json(req, await state());
});
