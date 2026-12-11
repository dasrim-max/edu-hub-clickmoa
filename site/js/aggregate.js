// 클릭모아 결과 집계. 교사 화면(site/js)과 학생용 서버 함수(supabase/functions/clickmoa-student)가 같은 코드를 쓴다.
//   원본은 이 파일 하나. 서버 함수 폴더의 aggregate.js 는 복사본이고, 두 파일이 같은지 logic.test.ts 가 확인한다(복사: npm 없이 cp).
// 순수 함수(화면·DB·네트워크를 쓰지 않음)라서 node 로 시험한다. 학생은 학생 id 와 번호·별명만 있고 실명은 없다(쌤허브 학생 가명 방식).
//
//   aggregate(question, rows, { names, correct }) → 결과
//     question  { type, options?, scale_min?, scale_max?, scale_min_label?, scale_max_label? }
//     rows      [{ answer, created_at?, student? }]   student = { id, grade, class_no, number, nickname } 또는 null(지워진 학생)
//     names     true 면 누가 골랐는지·썼는지(who)를 함께 넣는다(질문의 show_names 가 켜졌을 때만)
//     correct   true 면 퀴즈의 정답 표시(correct)와 맞힌 수(correct_count)를 넣는다(정답을 공개할 때만)
//   돌려주는 모양(type 마다 하나만 있다)
//     choice(multiple_choice·quiz)  items: [{ id, label, count, correct?, who? }]
//     scale                         scale: { min, max, min_label, max_label, values: [{ value, count, who? }], avg }
//     ranking                       ranking: [{ id, label, avg, count }]   (avg 가 작은 순서)
//     word_cloud                    words: [{ word, count, who? }]   (많은 순서, 60개까지)
//     open_ended                    texts: [{ text, count, who? }]   (같은 글은 한 줄로 묶음: 많은 순, 같으면 최근 순, 200개까지)

export const MAX_WORDS = 60;
export const MAX_TEXTS = 200;

const byTime = (a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""));
const who = (s) => (s ? { id: s.id ?? null, grade: s.grade ?? null, class_no: s.class_no ?? null, number: s.number ?? null, nickname: s.nickname ?? null } : null);
/** 같은 단어로 세는 기준: 대소문자·유니코드 정규형을 맞춘다 */
export const wordKey = (w) => String(w).normalize("NFC").toLowerCase();

export function aggregate(q, rows, { names = false, correct = false } = {}) {
  const list = [...(rows || [])].sort(byTime);
  const out = { type: q.type, total: list.length };

  if (q.type === "multiple_choice" || q.type === "quiz") {
    const quiz = q.type === "quiz";
    const items = (q.options || []).map((o) => ({
      id: o.id, label: o.label, count: 0,
      ...(quiz && correct ? { correct: o.correct === true } : {}),
      ...(names ? { who: [] } : {}),
    }));
    const byId = new Map(items.map((i) => [i.id, i]));
    let right = 0;
    for (const r of list) {
      const it = byId.get(r.answer?.option_id);
      if (!it) continue;
      it.count += 1;
      if (names) it.who.push(who(r.student));
      if (quiz && (q.options || []).some((o) => o.id === it.id && o.correct === true)) right += 1;
    }
    out.items = items;
    if (quiz && correct) out.correct_count = right;
  } else if (q.type === "scale") {
    const min = q.scale_min, max = q.scale_max;
    const values = [];
    for (let v = min; v <= max; v += 1) values.push({ value: v, count: 0, ...(names ? { who: [] } : {}) });
    const byV = new Map(values.map((x) => [x.value, x]));
    let sum = 0, n = 0;
    for (const r of list) {
      const v = r.answer?.value;
      const it = Number.isInteger(v) ? byV.get(v) : null;
      if (!it) continue;
      it.count += 1; sum += v; n += 1;
      if (names) it.who.push(who(r.student));
    }
    out.scale = { min, max, min_label: q.scale_min_label ?? "", max_label: q.scale_max_label ?? "", values, avg: n ? Math.round((sum / n) * 10) / 10 : null };
  } else if (q.type === "ranking") {
    const acc = new Map((q.options || []).map((o) => [o.id, { id: o.id, label: o.label, sum: 0, count: 0 }]));
    for (const r of list) {
      const order = Array.isArray(r.answer?.order) ? r.answer.order : [];
      order.forEach((id, i) => { const a = acc.get(id); if (a) { a.sum += i + 1; a.count += 1; } });
    }
    out.ranking = [...acc.values()]
      .map((a) => ({ id: a.id, label: a.label, count: a.count, avg: a.count ? Math.round((a.sum / a.count) * 100) / 100 : null }))
      .sort((a, b) => (a.avg ?? 1e9) - (b.avg ?? 1e9));
  } else if (q.type === "word_cloud") {
    const map = new Map();
    for (const r of list) {
      const w = r.answer?.word;
      if (typeof w !== "string" || !w) continue;
      const k = wordKey(w);
      const it = map.get(k) || { word: w, count: 0, ...(names ? { who: [] } : {}) };
      it.count += 1;
      if (names) it.who.push(who(r.student));
      map.set(k, it);
    }
    out.words = [...map.values()].sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "ko")).slice(0, MAX_WORDS);
  } else if (q.type === "open_ended") {
    // 같은 글(앞뒤 공백 없이, 영문 대소문자 구분 없이)은 한 줄로 묶고 개수를 센다. 많은 순 → 같으면 최근에 쓴 순
    const map = new Map();
    for (const r of list) {
      const t = typeof r.answer?.text === "string" ? r.answer.text.trim() : "";
      if (!t) continue;
      const k = wordKey(t);
      const it = map.get(k) || { text: t, count: 0, latest: "", ...(names ? { who: [] } : {}) };
      it.count += 1;
      it.latest = String(r.created_at ?? "");
      if (names) it.who.push(who(r.student));
      map.set(k, it);
    }
    out.texts = [...map.values()]
      .sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest))
      .slice(0, MAX_TEXTS)
      .map(({ latest, ...t }) => t);
  }
  return out;
}
