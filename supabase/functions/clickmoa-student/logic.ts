// 클릭모아 학생 함수의 순수 로직(시험 가능: DB·네트워크를 쓰지 않음).
// 실행: node --experimental-strip-types --test supabase/functions/clickmoa-student/logic.test.ts
export const APP_ENTRY_ID = "00000000-0000-4000-8000-00000000a99a";
export const SLUG = "clickmoa";
/** 학생이 쓰는 글의 길이 제한(화면에서 한 번, 여기서 다시, DB 는 응답 크기로 한 번 더 막는다) */
export const LIMITS = { word: 20, text: 200 };

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export type Option = { id: string; label: string; correct?: boolean };
export type QuestionRow = {
  id: string; position: number; type: "word_cloud" | "multiple_choice" | "scale" | "open_ended" | "quiz" | "ranking";
  text: string; options: Option[] | null; scale_min: number | null; scale_max: number | null;
  scale_min_label: string | null; scale_max_label: string | null; display_format: "cloud" | "bar" | null;
  result_mode: "live" | "teacher"; show_names: boolean;
};

const CONTROL = new RegExp("[\\u0000-\\u001f\\u007f\\u200b-\\u200f\\u2028\\u2029\\ufeff]", "g");

/** 글 한 줄 정리: 유니코드 정규형, 제어 문자 제거, 공백 모으기. 비었거나 길면 null */
export function cleanLine(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.normalize("NFC").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
  if (!t || [...t].length > max) return null;
  return t;
}

type Bad = { error: string; message: string };
const bad = (error: string, message: string): Bad => ({ error, message });

/**
 * 학생이 낸 답(b.answer)을 질문 유형에 맞게 검사해 저장할 모양으로 돌려준다. 알 수 없는 칸은 버린다.
 * 퀴즈의 정답 여부(is_correct)는 여기서(서버가) 계산한다. 학생 기기는 정답을 모른다.
 */
export function checkAnswer(q: QuestionRow, raw: unknown): { answer: Record<string, unknown>; is_correct: boolean | null } | Bad {
  const a = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  if (!a) return bad("bad_answer", "답을 보내지 못했어요. 다시 해 주세요.");
  switch (q.type) {
    case "word_cloud": {
      const word = cleanLine(a.word, LIMITS.word);
      return word ? { answer: { word }, is_correct: null } : bad("bad_answer", `단어를 ${LIMITS.word}글자 안으로 입력해 주세요.`);
    }
    case "open_ended": {
      const text = cleanLine(a.text, LIMITS.text);
      return text ? { answer: { text }, is_correct: null } : bad("bad_answer", `의견을 ${LIMITS.text}글자 안으로 입력해 주세요.`);
    }
    case "multiple_choice":
    case "quiz": {
      const opt = (q.options ?? []).find((o) => o.id === a.option_id);
      if (!opt) return bad("bad_answer", "보기를 다시 골라 주세요.");
      return { answer: { option_id: opt.id }, is_correct: q.type === "quiz" ? opt.correct === true : null };
    }
    case "scale": {
      const v = a.value;
      if (!Number.isInteger(v) || (v as number) < (q.scale_min ?? 0) || (v as number) > (q.scale_max ?? 0)) return bad("bad_answer", "범위 안의 숫자를 골라 주세요.");
      return { answer: { value: v }, is_correct: null };
    }
    case "ranking": {
      const ids = (q.options ?? []).map((o) => o.id);
      const order = a.order;
      const ok = Array.isArray(order) && order.length === ids.length && new Set(order).size === ids.length && order.every((x) => ids.includes(x as string));
      return ok ? { answer: { order: order as string[] }, is_correct: null } : bad("bad_answer", "순서를 다시 정해 주세요.");
    }
    default:
      return bad("bad_answer", "알 수 없는 질문이에요.");
  }
}

/** 학생에게 보내는 질문: 퀴즈 정답 표시(correct)와 교사용 설정은 뺀다 */
export function publicQuestion(q: QuestionRow, index: number, total: number) {
  return {
    id: q.id, index, total, type: q.type, text: q.text,
    options: q.options ? q.options.map((o) => ({ id: o.id, label: o.label })) : null,
    scale: q.type === "scale" ? { min: q.scale_min, max: q.scale_max, min_label: q.scale_min_label ?? "", max_label: q.scale_max_label ?? "" } : null,
    display_format: q.type === "word_cloud" ? q.display_format : null,
    show_names: q.show_names === true,
  };
}

/**
 * 이 학생에게 결과를 보여 줄지.
 *  - 선생님이 공개/숨김을 정했으면(reveal) 그대로(공개면 답하지 않은 학생에게도)
 *  - 정하지 않았으면 질문의 방식을 따른다: 바로 공개(live)는 내가 답한 뒤, 선생님이 공개(teacher)는 안 보임
 */
export function resultVisible(mode: "live" | "teacher", reveal: { shown: boolean } | null | undefined, answered: boolean): boolean {
  if (reveal) return reveal.shown === true;
  return mode === "live" && answered;
}

/** 현재 질문의 위치: 질문 목록(순서대로)에서 현재 질문의 index. 없으면 -1 */
export const indexOfQuestion = (list: { id: string }[], id: string | null | undefined) => (id ? list.findIndex((q) => q.id === id) : -1);
