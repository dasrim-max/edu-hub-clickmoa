// 교사용 저장소: 교사는 자기 세트만 읽고 써요(권한은 DB 의 RLS 가 지켜요). 응답·접속은 읽기만 하고, 쓰는 것은 학생용 서버 함수(clickmoa-student)만 해요.
// 학생은 학생 id 로만 기록돼 있어서, 학생 정보는 students(id, grade, class_no, number, nickname) 만 붙여 읽어요(실명은 서버에 없어요).
import { friendly } from "./common.js";

const STUDENT = "student:students(id, grade, class_no, number, nickname)";
const Q_COLS = "id, set_id, position, type, text, options, scale_min, scale_max, scale_min_label, scale_max_label, display_format, result_mode, show_names, created_at";

export function createTeacherApi(hub) {
  const sb = hub.sb;
  /** supabase 응답에서 오류면 한국어 문구로 던지고, 아니면 data */
  const take = ({ data, error }) => {
    if (error) { const e = new Error(friendly(error)); e.code = error.code; throw e; }
    return data;
  };

  return {
    // ── 질문 세트 ──
    async listSets() {
      const [sets, counts] = await Promise.all([
        sb.from("clickmoa_sets").select("id, title, created_at, updated_at").order("updated_at", { ascending: false }).then(take),
        sb.rpc("clickmoa_set_counts").then(take),
      ]);
      const by = new Map((counts ?? []).map((c) => [c.set_id, c]));
      return (sets ?? []).map((s) => ({ ...s, question_count: Number(by.get(s.id)?.question_count ?? 0), round_count: Number(by.get(s.id)?.round_count ?? 0), running: !!by.get(s.id)?.running }));
    },
    async getSet(id) {
      return take(await sb.from("clickmoa_sets").select("id, title, created_at, updated_at").eq("id", id).maybeSingle());
    },
    async createSet(title) {
      return take(await sb.from("clickmoa_sets").insert({ teacher_id: hub.user.id, title }).select("id, title").single());
    },
    async renameSet(id, title) {
      return take(await sb.from("clickmoa_sets").update({ title }).eq("id", id).select("id, title").single());
    },
    async deleteSet(id) {
      take(await sb.from("clickmoa_sets").delete().eq("id", id));
    },

    // ── 질문 ──
    async listQuestions(setId) {
      return take(await sb.from("clickmoa_questions").select(Q_COLS).eq("set_id", setId).order("position").order("created_at")) ?? [];
    },
    /** v.id 가 있으면 고치기(유형은 못 바꿔요), 없으면 새로 만들기 */
    async saveQuestion(setId, v) {
      const body = {
        text: v.text, options: v.options ?? null, scale_min: v.scale_min ?? null, scale_max: v.scale_max ?? null,
        scale_min_label: v.scale_min_label || null, scale_max_label: v.scale_max_label || null,
        display_format: v.type === "word_cloud" ? (v.display_format || "cloud") : null, result_mode: v.result_mode, show_names: !!v.show_names,
      };
      if (v.id) return take(await sb.from("clickmoa_questions").update(body).eq("id", v.id).select(Q_COLS).single());
      return take(await sb.from("clickmoa_questions").insert({ ...body, set_id: setId, type: v.type, position: v.position ?? 0 }).select(Q_COLS).single());
    },
    async deleteQuestion(id) {
      take(await sb.from("clickmoa_questions").delete().eq("id", id));
    },
    /** 이 질문에 쌓인 응답 수(지우기·보기 고치기 전에 알려 줄 때) */
    async responseCount(questionId) {
      const { count, error } = await sb.from("clickmoa_responses").select("id", { count: "exact", head: true }).eq("question_id", questionId);
      if (error) throw new Error(friendly(error));
      return count ?? 0;
    },
    /** 순서 바꾸기: 새 순서대로 position 을 0,1,2… 로 다시 매겨요(바뀐 것만) */
    async reorder(list) {
      const changed = list.map((q, i) => ({ q, i })).filter(({ q, i }) => q.position !== i);
      await Promise.all(changed.map(({ q, i }) => sb.from("clickmoa_questions").update({ position: i }).eq("id", q.id).then(take)));
    },

    // ── 차시(진행) ──
    async listRounds(setId) {
      return take(await sb.from("clickmoa_rounds").select("id, set_id, round_number, status, current_question_id, started_at, ended_at").eq("set_id", setId).order("round_number")) ?? [];
    },
    /** 새 차시 시작: 진행 중인 차시는 끝나고 다음 번호로 시작해요(DB 함수) */
    async startRound(setId) {
      return take(await sb.rpc("clickmoa_start_round", { p_set: setId }));
    },
    async endRound(roundId) {
      take(await sb.from("clickmoa_rounds").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", roundId));
    },
    async setCurrent(roundId, questionId) {
      take(await sb.from("clickmoa_rounds").update({ current_question_id: questionId }).eq("id", roundId));
    },
    /** 진행 화면이 몇 초마다 읽는 것: 이 차시의 접속 명단·이 질문의 응답·공개 상태(응답마다 학생 정보는 번호·별명만) */
    async loadLive(roundId, questionId) {
      const [participants, responses, reveal] = await Promise.all([
        sb.from("clickmoa_participants").select(`student_id, joined_at, last_seen_at, ${STUDENT}`).eq("round_id", roundId).order("joined_at").then(take),
        sb.from("clickmoa_responses").select(`id, answer, created_at, student_id, ${STUDENT}`).eq("round_id", roundId).eq("question_id", questionId).limit(2000).then(take),
        sb.from("clickmoa_reveals").select("shown").eq("round_id", roundId).eq("question_id", questionId).maybeSingle().then(take),
      ]);
      return { participants: participants ?? [], responses: responses ?? [], shown: reveal ? reveal.shown : null };
    },
    /** 학생에게 결과를 공개(true)·숨김(false) */
    async setShown(setId, roundId, questionId, shown) {
      take(await sb.from("clickmoa_reveals").upsert({ round_id: roundId, question_id: questionId, set_id: setId, shown }, { onConflict: "round_id,question_id" }));
    },

    // ── 결과 비교 ──
    /** 한 질문의 모든 차시 응답(차시 번호는 rounds 로 맞춰요) */
    async loadCompare(questionId) {
      return take(await sb.from("clickmoa_responses").select(`id, round_id, answer, created_at, ${STUDENT}`).eq("question_id", questionId).limit(5000)) ?? [];
    },
  };
}
