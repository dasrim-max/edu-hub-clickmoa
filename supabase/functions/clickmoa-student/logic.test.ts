// 실행: node --experimental-strip-types --test supabase/functions/clickmoa-student/logic.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkAnswer, cleanLine, indexOfQuestion, publicQuestion, resultVisible, LIMITS, type QuestionRow } from "./logic.ts";
import { aggregate } from "./aggregate.js";

const Q = (o: Partial<QuestionRow>): QuestionRow => ({
  id: "q1", position: 0, type: "multiple_choice", text: "질문", options: null, scale_min: null, scale_max: null,
  scale_min_label: null, scale_max_label: null, display_format: null, result_mode: "live", show_names: false, ...o,
});
const OPTS = [{ id: "o1", label: "봄" }, { id: "o2", label: "여름" }, { id: "o3", label: "가을" }];
const QUIZ = [{ id: "o1", label: "고체" }, { id: "o2", label: "액체", correct: true }, { id: "o3", label: "기체" }];
const S = (n: number) => ({ id: `s${n}`, grade: 3, class_no: 2, number: n, nickname: `별명${n}` });

test("집계 코드는 사이트와 서버가 같은 파일", () => {
  assert.equal(readFileSync(new URL("./aggregate.js", import.meta.url), "utf8"), readFileSync(new URL("../../../site/js/aggregate.js", import.meta.url), "utf8"),
    "site/js/aggregate.js 를 고쳤으면 supabase/functions/clickmoa-student/aggregate.js 로 복사하세요");
});

test("글 정리: 공백·제어 문자·길이", () => {
  assert.equal(cleanLine("  안녕\n  하세요  ", 20), "안녕 하세요");
  assert.equal(cleanLine("a\u0000b​c", 20), "a b c");
  assert.equal(cleanLine("   ", 20), null);
  assert.equal(cleanLine(5, 20), null);
  assert.equal(cleanLine("가".repeat(20), 20), "가".repeat(20));
  assert.equal(cleanLine("가".repeat(21), 20), null);
  assert.equal(cleanLine("😀".repeat(20), 20), "😀".repeat(20), "이모지는 한 글자로 센다");
});

test("답 검사: 단어 구름·주관식은 글자 수 제한(서버에서도)", () => {
  const w = Q({ type: "word_cloud", display_format: "cloud" });
  assert.deepEqual(checkAnswer(w, { word: "  행복 " }), { answer: { word: "행복" }, is_correct: null });
  assert.equal((checkAnswer(w, { word: "가".repeat(LIMITS.word + 1) }) as { error: string }).error, "bad_answer");
  assert.equal((checkAnswer(w, { word: "" }) as { error: string }).error, "bad_answer");
  assert.equal((checkAnswer(w, "행복") as { error: string }).error, "bad_answer");
  assert.equal((checkAnswer(w, null) as { error: string }).error, "bad_answer");
  const o = Q({ type: "open_ended" });
  assert.deepEqual(checkAnswer(o, { text: "의견", extra: "버려짐" }), { answer: { text: "의견" }, is_correct: null });
  assert.equal((checkAnswer(o, { text: "가".repeat(LIMITS.text + 1) }) as { error: string }).error, "bad_answer");
  assert.ok("answer" in (checkAnswer(o, { text: "가".repeat(LIMITS.text) }) as object));
});

test("답 검사: 객관식·퀴즈(정답은 서버가 계산)·척도·순위", () => {
  const mc = Q({ type: "multiple_choice", options: OPTS });
  assert.deepEqual(checkAnswer(mc, { option_id: "o2" }), { answer: { option_id: "o2" }, is_correct: null });
  assert.equal((checkAnswer(mc, { option_id: "x" }) as { error: string }).error, "bad_answer");
  const quiz = Q({ type: "quiz", options: QUIZ });
  assert.equal((checkAnswer(quiz, { option_id: "o2", is_correct: false }) as { is_correct: boolean }).is_correct, true, "학생이 보낸 정답 여부는 믿지 않는다");
  assert.equal((checkAnswer(quiz, { option_id: "o1", is_correct: true }) as { is_correct: boolean }).is_correct, false);
  const sc = Q({ type: "scale", scale_min: 1, scale_max: 5 });
  assert.ok("answer" in (checkAnswer(sc, { value: 5 }) as object));
  for (const v of [0, 6, 2.5, "3", null]) assert.equal((checkAnswer(sc, { value: v }) as { error: string }).error, "bad_answer", String(v));
  const rk = Q({ type: "ranking", options: OPTS });
  assert.deepEqual(checkAnswer(rk, { order: ["o3", "o1", "o2"] }), { answer: { order: ["o3", "o1", "o2"] }, is_correct: null });
  for (const order of [["o1", "o2"], ["o1", "o1", "o2"], ["o1", "o2", "x"], "o1o2o3", null]) assert.equal((checkAnswer(rk, { order }) as { error: string }).error, "bad_answer", JSON.stringify(order));
});

test("학생에게 보내는 질문에는 정답 표시·교사용 설정이 없다", () => {
  const p = publicQuestion(Q({ type: "quiz", options: QUIZ, result_mode: "teacher", show_names: true }), 1, 4);
  assert.deepEqual(p.options, [{ id: "o1", label: "고체" }, { id: "o2", label: "액체" }, { id: "o3", label: "기체" }]);
  assert.equal(JSON.stringify(p).includes("correct"), false);
  assert.equal(JSON.stringify(p).includes("result_mode"), false);
  assert.equal(p.index, 1); assert.equal(p.total, 4); assert.equal(p.show_names, true);
  const s = publicQuestion(Q({ type: "scale", scale_min: 1, scale_max: 5, scale_min_label: "낮음", scale_max_label: "높음" }), 0, 1);
  assert.deepEqual(s.scale, { min: 1, max: 5, min_label: "낮음", max_label: "높음" });
  assert.equal(publicQuestion(Q({ type: "word_cloud", display_format: "bar" }), 0, 1).display_format, "bar");
});

test("결과 공개 규칙: 바로 공개는 답한 뒤, 선생님 공개는 공개해야, 선생님이 정하면 그대로", () => {
  assert.equal(resultVisible("live", null, false), false, "바로 공개라도 답하기 전에는 안 보임");
  assert.equal(resultVisible("live", null, true), true);
  assert.equal(resultVisible("teacher", null, true), false, "선생님이 공개할 때까지 안 보임");
  assert.equal(resultVisible("teacher", { shown: true }, false), true, "공개하면 답하지 않은 학생에게도");
  assert.equal(resultVisible("live", { shown: false }, true), false, "선생님이 숨기면 바로 공개 문항도 숨김");
  assert.equal(resultVisible("live", { shown: true }, false), true);
});

test("현재 질문 위치", () => {
  const l = [{ id: "a" }, { id: "b" }];
  assert.equal(indexOfQuestion(l, "b"), 1);
  assert.equal(indexOfQuestion(l, "z"), -1);
  assert.equal(indexOfQuestion(l, null), -1);
});

test("집계: 객관식(이름 표시 꺼짐이면 who 없음, 지워진 학생은 null)", () => {
  const q = Q({ type: "multiple_choice", options: OPTS });
  const rows = [{ answer: { option_id: "o1" }, student: S(1) }, { answer: { option_id: "o1" }, student: null }, { answer: { option_id: "o3" }, student: S(2) }, { answer: { option_id: "zzz" }, student: S(3) }];
  const r = aggregate(q, rows);
  assert.equal(r.total, 4);
  assert.deepEqual(r.items.map((i: { count: number }) => i.count), [2, 0, 1]);
  assert.equal(JSON.stringify(r).includes("who"), false);
  assert.equal(JSON.stringify(r).includes("별명"), false, "이름 표시를 끄면 학생 정보가 결과에 없다");
  const n = aggregate(q, rows, { names: true });
  assert.deepEqual(n.items[0].who.map((w: { number: number } | null) => w && w.number), [1, null]);
});

test("집계: 퀴즈는 정답 표시를 공개할 때만, 맞힌 수는 현재 정답 기준", () => {
  const q = Q({ type: "quiz", options: QUIZ });
  const rows = [{ answer: { option_id: "o2" } }, { answer: { option_id: "o2" } }, { answer: { option_id: "o1" } }];
  const hidden = aggregate(q, rows);
  assert.equal(JSON.stringify(hidden).includes("correct"), false);
  const open = aggregate(q, rows, { correct: true });
  assert.deepEqual(open.items.map((i: { correct: boolean }) => i.correct), [false, true, false]);
  assert.equal(open.correct_count, 2);
});

test("집계: 척도 평균·분포", () => {
  const q = Q({ type: "scale", scale_min: 1, scale_max: 5, scale_min_label: "낮음", scale_max_label: "높음" });
  const r = aggregate(q, [{ answer: { value: 5 } }, { answer: { value: 4 } }, { answer: { value: 4 } }, { answer: { value: 99 } }, { answer: { value: "x" } }]);
  assert.deepEqual(r.scale.values.map((v: { count: number }) => v.count), [0, 0, 0, 2, 1]);
  assert.equal(r.scale.avg, 4.3);
  assert.equal(aggregate(q, []).scale.avg, null);
});

test("집계: 순위는 평균 순위가 작은 순서", () => {
  const q = Q({ type: "ranking", options: OPTS });
  const r = aggregate(q, [{ answer: { order: ["o2", "o1", "o3"] } }, { answer: { order: ["o2", "o3", "o1"] } }, { answer: { order: ["o1", "o2", "o3"] } }]);
  assert.deepEqual(r.ranking.map((x: { id: string }) => x.id), ["o2", "o1", "o3"]);
  assert.equal(r.ranking[0].avg, 1.33);
  assert.equal(aggregate(q, []).ranking.every((x: { avg: number | null }) => x.avg === null), true);
});

test("집계: 단어 구름은 대소문자 무시·많은 순, 이름 표시", () => {
  const q = Q({ type: "word_cloud", display_format: "cloud" });
  const rows = [{ answer: { word: "Happy" }, student: S(1) }, { answer: { word: "happy" }, student: S(2) }, { answer: { word: "행복" }, student: S(3) }, { answer: { word: "가나" }, student: S(4) }];
  const r = aggregate(q, rows);
  assert.deepEqual(r.words.map((w: { count: number }) => w.count), [2, 1, 1]);
  assert.equal(r.words[0].word, "Happy");
  assert.deepEqual(r.words.slice(1).map((w: { word: string }) => w.word), ["가나", "행복"]);
  assert.equal(JSON.stringify(r).includes("별명"), false);
  assert.equal(aggregate(q, rows, { names: true }).words[0].who.length, 2);
  const many = Array.from({ length: 80 }, (_, i) => ({ answer: { word: `w${i}` } }));
  assert.equal(aggregate(q, many).words.length, 60);
});

test("집계: 주관식은 새 글이 앞, 이름은 켰을 때만", () => {
  const q = Q({ type: "open_ended" });
  const rows = [{ answer: { text: "첫째" }, created_at: "2026-12-07T01:00:00Z", student: S(1) }, { answer: { text: "둘째" }, created_at: "2026-12-07T02:00:00Z", student: S(2) }];
  const r = aggregate(q, rows);
  assert.deepEqual(r.texts.map((t: { text: string }) => t.text), ["둘째", "첫째"]);
  assert.equal(r.texts[0].who, undefined);
  assert.equal(aggregate(q, rows, { names: true }).texts[0].who[0].number, 2);
  assert.deepEqual(aggregate(q, [{ answer: { text: "x" }, student: null }], { names: true }).texts[0].who, [null]);
});

test("주관식: 같은 글은 묶고 개수·순서(많은 순 → 최근 순)", () => {
  const q = Q({ type: "open_ended" });
  const row = (text: unknown, at: string, n = 1) => ({ answer: { text }, created_at: at, student: S(n) });
  const rows = [
    row("  급식 최고 ", "2026-12-01T01:00:00Z", 1),
    row("Hello", "2026-12-01T02:00:00Z", 2),
    row("급식 최고", "2026-12-01T03:00:00Z", 3),
    row("hello", "2026-12-01T04:00:00Z", 4),
    row("HELLO", "2026-12-01T05:00:00Z", 5),
    row("혼자 쓴 글", "2026-12-01T06:00:00Z", 6),
    row("   ", "2026-12-01T07:00:00Z", 7),
    row(42, "2026-12-01T08:00:00Z", 8),
  ];
  const r = aggregate(q, rows);
  assert.equal(r.total, 8);
  assert.deepEqual(r.texts, [
    { text: "Hello", count: 3 },
    { text: "급식 최고", count: 2 },
    { text: "혼자 쓴 글", count: 1 },
  ]);
  const n = aggregate(q, rows, { names: true }).texts;
  assert.deepEqual(n[0].who.map((w: { number: number }) => w.number), [2, 4, 5]);
  // 개수가 같으면 최근에 쓴 글이 앞
  const tie = aggregate(q, [row("먼저", "2026-12-01T01:00:00Z"), row("나중", "2026-12-01T02:00:00Z")]);
  assert.deepEqual(tie.texts.map((t: { text: string }) => t.text), ["나중", "먼저"]);
});
