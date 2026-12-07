// 가짜 서버(브라우저 저장소 localStorage): 교사 api-teacher.js·학생 api-student.js 와 같은 모양. 배포하지 않아요(site/ 밖).
// 같은 브라우저에서 교사 화면 탭과 학생 화면 탭이 같은 데이터를 보고, 교사가 넘기면 학생이 따라와요.
import { aggregate } from "../site/js/aggregate.js";

const KEY = "cm-demo-v1";
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const STUDENTS = ["파란고래", "노란여우", "초록거북", "빨간참새", "보라나비", "하늘토끼"].map((nickname, i) => ({ id: `stu-${i + 1}`, grade: 3, class_no: 2, number: i + 1, nickname }));
const MY = STUDENTS[6 - 1];   // 학생 화면의 "나"

const seed = () => {
  const set = "set-1";
  const q = (id, pos, o) => ({ id, set_id: set, position: pos, options: null, scale_min: null, scale_max: null, scale_min_label: null, scale_max_label: null, display_format: null, result_mode: "teacher", show_names: false, ...o });
  return {
    sets: [{ id: set, title: "우리 반 학급 규칙 정하기" }],
    questions: [
      q("q1", 0, { type: "word_cloud", text: "우리 반이 어떤 반이면 좋겠나요? 떠오르는 낱말을 써요.", display_format: "cloud" }),
      q("q2", 1, { type: "multiple_choice", text: "쉬는 시간에 가장 하고 싶은 것은?", result_mode: "live", options: [{ id: "o1", label: "운동장 놀이" }, { id: "o2", label: "책 읽기" }, { id: "o3", label: "보드게임" }, { id: "o4", label: "친구와 이야기" }] }),
      q("q3", 2, { type: "scale", text: "오늘 수업은 얼마나 재미있었나요?", scale_min: 1, scale_max: 5, scale_min_label: "별로", scale_max_label: "아주 재미있어요", show_names: true }),
      q("q4", 3, { type: "open_ended", text: "선생님께 하고 싶은 말을 적어 보세요." }),
      q("q5", 4, { type: "ranking", text: "가장 중요한 학급 규칙의 순서를 정해요.", options: [{ id: "o1", label: "서로 존중하기" }, { id: "o2", label: "약속 지키기" }, { id: "o3", label: "깨끗이 쓰기" }] }),
      q("q6", 5, { type: "quiz", text: "다음 중 물은 어떤 상태일까요? (정답 공개)", options: [{ id: "o1", label: "고체" }, { id: "o2", label: "액체", correct: true }, { id: "o3", label: "기체" }] }),
    ],
    rounds: [], participants: [], responses: [], reveals: [],
  };
};
let db = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { return seed(); } })();
const sync = () => { try { db = JSON.parse(localStorage.getItem(KEY)) || db; } catch { /* 첫 사용 */ } };
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
export const reset = () => { localStorage.removeItem(KEY); db = seed(); save(); };
const qsOf = (setId) => db.questions.filter((q) => q.set_id === setId).sort((a, b) => a.position - b.position);
const stuOf = (id) => STUDENTS.find((s) => s.id === id) || null;
const delay = () => new Promise((r) => setTimeout(r, 30));
export const nameOf = (s) => (s ? `${s.number}번 · ${s.nickname}` : "이름 없음");

export const teacher = {
  async listSets() { sync(); await delay(); return db.sets.map((s) => ({ ...s, question_count: qsOf(s.id).length, round_count: db.rounds.filter((r) => r.set_id === s.id).length, running: db.rounds.some((r) => r.set_id === s.id && r.status === "running") })); },
  async getSet(id) { sync(); return db.sets.find((s) => s.id === id) || null; },
  async createSet(title) { sync(); const s = { id: uid(), title }; db.sets.push(s); save(); return s; },
  async renameSet(id, title) { sync(); const s = db.sets.find((x) => x.id === id); s.title = title; save(); return s; },
  async deleteSet(id) { sync(); db.sets = db.sets.filter((s) => s.id !== id); save(); },
  async listQuestions(setId) { sync(); return qsOf(setId); },
  async saveQuestion(setId, v) {
    sync();
    if (v.id) { Object.assign(db.questions.find((q) => q.id === v.id), v); save(); return v; }
    const q = { ...v, id: uid(), set_id: setId, position: qsOf(setId).length }; db.questions.push(q); save(); return q;
  },
  async deleteQuestion(id) { sync(); db.questions = db.questions.filter((q) => q.id !== id); db.responses = db.responses.filter((r) => r.question_id !== id); save(); },
  async responseCount(qid) { sync(); return db.responses.filter((r) => r.question_id === qid).length; },
  async reorder(list) { sync(); list.forEach((q, i) => { db.questions.find((x) => x.id === q.id).position = i; }); save(); },
  async listRounds(setId) { sync(); return db.rounds.filter((r) => r.set_id === setId).sort((a, b) => a.round_number - b.round_number); },
  async startRound(setId) {
    sync();
    db.rounds.forEach((r) => { if (r.set_id === setId && r.status === "running") r.status = "ended"; });
    const r = { id: uid(), set_id: setId, round_number: db.rounds.filter((x) => x.set_id === setId).length + 1, status: "running", current_question_id: qsOf(setId)[0]?.id || null, started_at: new Date().toISOString(), ended_at: null };
    db.rounds.push(r); save(); return r;
  },
  async endRound(id) { sync(); const r = db.rounds.find((x) => x.id === id); r.status = "ended"; save(); },
  async setCurrent(id, qid) { sync(); db.rounds.find((x) => x.id === id).current_question_id = qid; save(); },
  async loadLive(roundId, qid) {
    sync();
    const withStu = (r) => ({ ...r, student: stuOf(r.student_id) });
    const rev = db.reveals.find((x) => x.round_id === roundId && x.question_id === qid);
    return { participants: db.participants.filter((p) => p.round_id === roundId).map(withStu), responses: db.responses.filter((r) => r.round_id === roundId && r.question_id === qid).map(withStu), shown: rev ? rev.shown : null };
  },
  async setShown(setId, roundId, qid, shown) {
    sync(); const rev = db.reveals.find((x) => x.round_id === roundId && x.question_id === qid);
    if (rev) rev.shown = shown; else db.reveals.push({ round_id: roundId, question_id: qid, shown }); save();
  },
  async loadCompare(qid) { sync(); return db.responses.filter((r) => r.question_id === qid).map((r) => ({ ...r, student: stuOf(r.student_id) })); },
};

// 선생님 화면용: 응답 행의 student 를 aggregate 가 쓰는 who 로 맞춰 줘요(진짜 api-teacher 도 같은 모양: student: {id,grade,class_no,number,nickname})
/** 시안 전용: 가짜 학생들이 지금 질문에 답하게 해요(선생님 화면을 채워 보려고) */
export function fakeAnswers(roundId, qid, n = 4) {
  sync();
  const q = db.questions.find((x) => x.id === qid);
  const words = ["친절", "웃음", "정직", "배려", "즐거움", "친절", "웃음", "도전"];
  const texts = ["급식이 맛있었으면 좋겠어요", "숙제가 조금 적었으면 해요", "체육을 더 하고 싶어요", "선생님 감사해요"];
  STUDENTS.slice(0, n).forEach((s, i) => {
    if (!db.participants.some((p) => p.round_id === roundId && p.student_id === s.id)) db.participants.push({ round_id: roundId, student_id: s.id, joined_at: new Date().toISOString() });
    if (db.responses.some((r) => r.round_id === roundId && r.question_id === qid && r.student_id === s.id)) return;
    let answer;
    if (q.type === "word_cloud") answer = { word: words[i % words.length] };
    else if (q.type === "open_ended") answer = { text: texts[i % texts.length] };
    else if (q.type === "scale") answer = { value: 3 + (i % 3) };
    else if (q.type === "ranking") answer = { order: ["o2", "o1", "o3"] };
    else answer = { option_id: q.options[i % q.options.length].id };
    db.responses.push({ id: uid(), round_id: roundId, question_id: qid, student_id: s.id, answer, created_at: new Date().toISOString() });
  });
  save();
}

export function createStudentApi() {
  const view = (round, q, qs) => ({ ...q, index: qs.findIndex((x) => x.id === q.id), total: qs.length });
  const state = () => {
    sync();
    const round = db.rounds.find((r) => r.status === "running");
    const set = db.sets[0];
    if (!round) return { ok: true, set: { title: set.title }, idle: db.rounds.length ? "ended" : "waiting", round: null, question: null, answered: false, last: false, result: null };
    if (!db.participants.some((p) => p.round_id === round.id && p.student_id === MY.id)) { db.participants.push({ round_id: round.id, student_id: MY.id, joined_at: new Date().toISOString() }); save(); }
    const qs = qsOf(round.set_id);
    const q = qs.find((x) => x.id === round.current_question_id);
    const pub = { id: q.id, index: qs.indexOf(q), total: qs.length, type: q.type, text: q.text, options: q.options ? q.options.map((o) => ({ id: o.id, label: o.label })) : null,
      scale: q.type === "scale" ? { min: q.scale_min, max: q.scale_max, min_label: q.scale_min_label || "", max_label: q.scale_max_label || "" } : null, display_format: q.display_format, show_names: !!q.show_names };
    const answered = db.responses.some((r) => r.round_id === round.id && r.question_id === q.id && r.student_id === MY.id);
    const rev = db.reveals.find((x) => x.round_id === round.id && x.question_id === q.id);
    const visible = rev ? rev.shown : q.result_mode === "live" && answered;
    const rows = db.responses.filter((r) => r.round_id === round.id && r.question_id === q.id).map((r) => ({ ...r, student: stuOf(r.student_id) }));
    return { ok: true, set: { title: set.title }, idle: null, round: { number: round.round_number }, question: pub, answered, last: qs.indexOf(q) === qs.length - 1, result: visible ? aggregate(q, rows, { names: q.show_names, correct: true }) : null };
  };
  return {
    async state() { await delay(); return state(); },
    async answer(qid, answer) {
      sync();
      const round = db.rounds.find((r) => r.status === "running");
      if (!round || round.current_question_id !== qid) { const e = new Error("선생님이 다음 질문으로 넘어갔어요."); e.code = "moved"; throw e; }
      if (!db.responses.some((r) => r.round_id === round.id && r.question_id === qid && r.student_id === MY.id)) { db.responses.push({ id: uid(), round_id: round.id, question_id: qid, student_id: MY.id, answer, created_at: new Date().toISOString() }); save(); }
      return state();
    },
  };
}
export const me = { id: MY.id, label: `${MY.number}번 · ${MY.nickname}`, call: async () => { throw new Error("미리보기에는 서버가 없어요"); } };
