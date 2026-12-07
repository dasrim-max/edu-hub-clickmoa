// 결과 탭(교사): 질문 하나를 골라 차시별로 나란히 비교하거나, 모든 차시를 합쳐서 봐요.
//   같은 질문 세트를 여러 차시에 다시 쓰므로 "지난번과 이번이 어떻게 달라졌는지"를 보는 화면이에요.
import { h, fill, typeOf, friendly, when } from "./common.js";
import { aggregate } from "./aggregate.js";
import { renderResult } from "./result.js";
import { emptyBox, errorBox, loadingBox } from "/shared/dialog.js";

export function mountCompare({ root, api, setId, getQuestions, nameOf }) {
  const sel = h("select", { class: "ss-select", "aria-label": "질문 고르기" });
  const mode = { v: "each" };
  const tabEach = h("button", { class: "cm-seg__b is-on", type: "button", text: "차시별 비교", "aria-pressed": "true" });
  const tabAll = h("button", { class: "cm-seg__b", type: "button", text: "합쳐 보기", "aria-pressed": "false" });
  const body = h("div", { class: "cm-cmp__body", "aria-live": "polite" });
  root.replaceChildren(
    h("div", { class: "cm-bar-row" },
      h("label", { class: "ss-label cm-cmp__pick" }, "질문", sel),
      h("div", { class: "cm-seg", role: "group", "aria-label": "보는 방법" }, tabEach, tabAll)),
    body);

  let rounds = [], rows = [], loadedFor = null;

  const q = () => getQuestions().find((x) => x.id === sel.value) || null;

  function setMode(v) {
    mode.v = v;
    for (const [b, on] of [[tabEach, v === "each"], [tabAll, v === "all"]]) { b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", String(on)); }
    draw();
  }
  tabEach.addEventListener("click", () => setMode("each"));
  tabAll.addEventListener("click", () => setMode("all"));
  sel.addEventListener("change", () => load());

  function fillSelect() {
    const all = getQuestions();
    const keep = sel.value;
    fill(sel, ...all.map((x, i) => h("option", { value: x.id, text: `${i + 1}. ${x.text.length > 40 ? `${x.text.slice(0, 40)}…` : x.text}` })));
    sel.value = all.some((x) => x.id === keep) ? keep : all[0]?.id || "";
  }

  async function load() {
    const question = q();
    if (!question) { fill(body, emptyBox("질문이 아직 없어요", "질문 탭에서 질문을 만들어 주세요.")); return; }
    fill(body, loadingBox("결과를 불러오는 중이에요"));
    try {
      [rounds, rows] = await Promise.all([api.listRounds(setId), api.loadCompare(question.id)]);
      loadedFor = question.id;
    } catch (e) { fill(body, errorBox(e.message || friendly(e), load)); return; }
    draw();
  }

  function draw() {
    const question = q();
    if (!question || loadedFor !== question.id) return;
    const opts = { names: question.show_names, correct: true };
    const fmt = question.display_format || "cloud";
    const shownRounds = [...rounds].sort((a, b) => a.round_number - b.round_number);
    if (!shownRounds.length) { fill(body, emptyBox("아직 진행한 차시가 없어요", "진행 탭에서 차시를 시작하면 여기에 결과가 쌓여요.")); return; }
    const head = h("div", { class: "cm-cmp__q" },
      h("p", { class: "cm-run__eyebrow", text: typeOf(question.type).label }),
      h("h2", { class: "cm-run__text", text: question.text }));
    if (mode.v === "all") {
      const res = aggregate(question, rows, opts);
      fill(body, head, h("section", { class: "cm-cmp__card" },
        h("h3", { class: "cm-run__sub", text: `모든 차시 합계 · 응답 ${res.total}명` }),
        renderResult(res, { resolver: nameOf, format: fmt })));
      return;
    }
    fill(body, head, h("div", { class: "cm-cmp__grid" }, shownRounds.map((r) => {
      const res = aggregate(question, rows.filter((x) => x.round_id === r.id), opts);
      return h("section", { class: "cm-cmp__card" },
        h("h3", { class: "cm-run__sub", text: `${r.round_number}차시${r.status === "running" ? " (진행 중)" : ""}` }),
        h("p", { class: "cm-hint", text: `${r.started_at ? when(r.started_at) : ""} · 응답 ${res.total}명` }),
        renderResult(res, { resolver: nameOf, format: fmt }));
    })));
  }

  return { init: async () => { fillSelect(); await load(); }, refresh: async () => { fillSelect(); await load(); } };
}
