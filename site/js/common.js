// 클릭모아 화면 공통 도구. 교사·학생이 입력한 글은 모두 textContent 로만 넣어요(h()의 text·자식 글자).
import { h } from "/shared/ui.js";
export { h };

export const SLUG = "clickmoa";
export const APP_NAME = "클릭모아";
export const VERSION = "1.1";   // 선생님이 정할 때만 올려요. initApp({ appVersion }) 로 넘겨 쌤허브 앱 이름표에 보여요

/** append/replaceChildren 은 null·false 를 글자로 넣으므로, 빈 값을 걸러서 넣어요 */
const only = (a) => a.flat().filter((x) => x != null && x !== false && x !== "");
export const put = (el, ...kids) => el.append(...only(kids));
export const fill = (el, ...kids) => el.replaceChildren(...only(kids));
/** 막대 길이·글자 크기처럼 값에 따라 달라지는 모양은 CSS 변수로만 넘겨요(인라인 스타일 속성을 쓰지 않음) */
export const setVar = (el, name, value) => { el.style.setProperty(name, String(value)); return el; };

/** 질문 유형. mode = 새 질문의 기본 결과 공개 방식(live 바로 공개 / teacher 선생님이 공개) */
export const TYPES = [
  { id: "multiple_choice", label: "객관식 투표", mode: "live", names: true, hint: "보기 중 하나를 골라요" },
  { id: "scale", label: "척도", mode: "live", names: false, hint: "1~5처럼 숫자로 정도를 골라요" },
  { id: "ranking", label: "순위 매기기", mode: "live", names: false, hint: "보기를 순서대로 늘어놓아요" },
  { id: "word_cloud", label: "단어 구름", mode: "teacher", names: true, hint: "한 단어씩 모아 구름이나 막대로 봐요" },
  { id: "open_ended", label: "주관식", mode: "teacher", names: true, hint: "짧은 의견을 글로 써요" },
  { id: "quiz", label: "퀴즈(정답 공개)", mode: "teacher", names: true, hint: "정답이 있는 문제. 점수는 없고 정답을 공개해요" },
];
export const typeOf = (id) => TYPES.find((t) => t.id === id) || TYPES[0];
export const MODES = [
  { id: "live", label: "바로 공개", hint: "학생이 답하면 곧바로 결과를 볼 수 있어요" },
  { id: "teacher", label: "선생님이 공개", hint: "선생님이 결과 공개를 누르면 모두에게 보여요" },
];

export const LIMITS = { setTitle: 80, question: 200, option: 60, optionsMin: 2, optionsMax: 8, scaleLabel: 20, word: 20, text: 200 };

/** 결과의 글쓴이 이름표. resolver: 교사 화면은 nameOf, 학생 화면은 (s) => labelFor(s, me). 지워진 학생(null)은 "이름 없음" */
export const whoLabel = (s, resolver) => (s ? String(resolver ? resolver(s) : "") || "이름 없음" : "이름 없음");

export const when = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}/${d.getDate()}`;
};

/** 같은 기기의 쓰던 글(질문 편집 창)은 쓰지 않아요. 오류 문구 한 곳 */
export function friendly(err) {
  const m = String(err?.message || "");
  if (err?.code === "42501" || /row-level security|permission denied/i.test(m)) return "권한이 없어요. 로그인 상태와 선생님 인증을 확인해 주세요.";
  if (err?.code === "23514") return m && !/violates check/.test(m) ? m : "입력한 내용이 규칙에 맞지 않아요. 글자 수와 보기 개수를 확인해 주세요.";
  if (err?.code === "23505") return "이미 있는 값이에요. 다시 확인해 주세요.";
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "인터넷 연결이 불안정해요. 연결을 확인하고 다시 해 주세요.";
  return "저장하지 못했어요. 잠시 뒤에 다시 해 주세요.";
}
