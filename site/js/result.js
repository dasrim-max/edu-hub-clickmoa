// 결과 그리기(막대·단어 구름·글 목록). 외부 라이브러리 없이 HTML·CSS 로만 그려요. 교사 화면(진행·결과·비교)과 학생 화면이 같이 써요.
//   renderResult(result, { resolver, format, big }) → 요소
//     result    aggregate() 가 만든 결과(site/js/aggregate.js)
//     resolver  이름 표시를 켠 질문에서 who(학생)를 글자로 바꾸는 함수(교사 nameOf / 학생 labelFor). 이름 표시가 꺼지면 who 가 없어요
//     format    단어 구름만: "cloud"(구름) / "bar"(막대)
//     big       교실 앞 화면에 크게 보여 줄 때(글자·막대를 크게)
import { h, setVar, whoLabel } from "./common.js";

const pct = (n, total) => (total > 0 ? Math.round((n / total) * 100) : 0);

function whoLine(list, resolver) {
  if (!Array.isArray(list) || !list.length) return null;
  return h("span", { class: "cm-who", text: list.map((s) => whoLabel(s, resolver)).join(", ") });
}

/** 가로 막대 한 줄: 이름(보기) · 막대 · 응답 수(비율). 정답이면 표시 */
function barRow({ label, count, total, max, right, who, resolver, mark }) {
  const fill = h("span", { class: "cm-bar__fill" });
  setVar(fill, "--cm-w", max > 0 ? `${(count / max) * 100}%` : "0%");
  return h("li", { class: `cm-barrow${right ? " is-right" : ""}` },
    h("div", { class: "cm-barrow__head" },
      h("span", { class: "cm-barrow__label", text: label }),
      mark ? h("span", { class: "ss-badge cm-barrow__mark", text: mark }) : null,
      h("span", { class: "cm-barrow__count", text: `${count}명${total > 0 ? ` · ${pct(count, total)}%` : ""}` })),
    h("span", { class: "cm-bar", role: "presentation" }, fill),
    whoLine(who, resolver));
}

function bars(rows, extraClass = "") {
  return h("ol", { class: `cm-bars ${extraClass}`.trim() }, rows);
}

function empty() {
  return h("p", { class: "cm-result__empty", text: "아직 응답이 없어요" });
}

export function renderResult(result, { resolver = null, format = "cloud", big = false } = {}) {
  const root = h("div", { class: `cm-result${big ? " cm-result--big" : ""}`, "data-type": result.type });
  const total = result.total || 0;
  if (!total) { root.append(empty()); return root; }

  if (result.items) {                                          // 객관식·퀴즈
    const max = Math.max(...result.items.map((i) => i.count), 1);
    if (result.correct_count != null) root.append(h("p", { class: "cm-result__sum", text: `맞힌 학생 ${result.correct_count}명 / ${total}명` }));
    root.append(bars(result.items.map((i) => barRow({ label: i.label, count: i.count, total, max, right: i.correct === true, mark: i.correct === true ? "정답" : null, who: i.who, resolver }))));
  } else if (result.scale) {                                    // 척도
    const sc = result.scale;
    const max = Math.max(...sc.values.map((v) => v.count), 1);
    if (sc.avg != null) root.append(h("p", { class: "cm-result__sum", text: `평균 ${sc.avg}` }));
    root.append(bars(sc.values.map((v) => barRow({
      label: v.value === sc.min && sc.min_label ? `${v.value} · ${sc.min_label}` : v.value === sc.max && sc.max_label ? `${v.value} · ${sc.max_label}` : String(v.value),
      count: v.count, total, max, who: v.who, resolver })), "cm-bars--scale"));
  } else if (result.ranking) {                                   // 순위: 평균 순위가 작을수록 앞
    const n = result.ranking.length;
    root.append(bars(result.ranking.map((r, i) => {
      const row = barRow({ label: `${i + 1}위 ${r.label}`, count: 0, total: 0, max: 1, resolver });
      const fill = row.querySelector(".cm-bar__fill");
      setVar(fill, "--cm-w", r.avg == null ? "0%" : `${((n - r.avg + 1) / n) * 100}%`);
      row.querySelector(".cm-barrow__count").textContent = r.avg == null ? "응답 없음" : `평균 ${r.avg}순위`;
      return row;
    }), "cm-bars--rank"));
    root.append(h("p", { class: "cm-hint", text: "막대가 길수록 평균적으로 앞 순위예요." }));
  } else if (result.words) {                                     // 단어 구름
    const named = result.words.some((w) => w.who);
    if (format === "bar" || named) {
      const max = Math.max(...result.words.map((w) => w.count), 1);
      root.append(bars(result.words.slice(0, 15).map((w) => barRow({ label: w.word, count: w.count, total, max, who: w.who, resolver }))));
    } else {
      const max = Math.max(...result.words.map((w) => w.count), 1);
      const cloud = h("div", { class: "cm-cloud" });
      result.words.forEach((w, i) => {
        const el = h("span", { class: `cm-cloud__word cm-c${i % 4}` }, w.word, h("sup", { text: String(w.count) }));
        setVar(el, "--cm-s", (w.count / max).toFixed(3));
        cloud.append(el);
      });
      root.append(cloud);
    }
  } else if (result.texts) {                                     // 주관식
    root.append(h("ul", { class: "cm-notes" }, result.texts.map((t, i) => h("li", { class: `cm-note cm-n${i % 4}` },
      h("span", { class: "cm-note__row" },
        h("span", { class: "cm-note__text", text: t.text }),
        t.count > 1 ? h("span", { class: "ss-badge cm-note__count", text: `${t.count}개`, "aria-label": `같은 답 ${t.count}개` }) : null),
      whoLine(t.who, resolver)))));
  }
  return root;
}
