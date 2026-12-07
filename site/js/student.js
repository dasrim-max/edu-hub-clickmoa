// 학생 화면: 한 화면에 하나만. 선생님이 다음 질문으로 넘기면 저절로 따라 넘어가요(몇 초마다 다시 읽기).
//   기다리는 중 → 질문에 답하기 → (제출) → 결과(공개됐을 때) 또는 "결과 공개를 기다려요" → 다음 질문 …
// 글자 20px 이상·터치 52px 이상은 CSS(.cm-stu)에서. 학생 이름은 me.label·labelFor 만(실명을 적는 칸 없음).
import { h, fill, LIMITS } from "./common.js";
import { renderResult } from "./result.js";
import { startPolling } from "./poll.js";
import { errorBox, loadingBox } from "/shared/dialog.js";
import * as hubUtil from "/shared/util.js";

const POLL_MS = 3000;
const labelFor = (s, me) => (typeof hubUtil.labelFor === "function" && s ? hubUtil.labelFor(s, me) : "");

export function mountStudent({ root, api, me, onTitle = () => {} }) {
  root.classList.add("cm-stu");
  const meEl = h("span", { class: "cm-stu__me", text: me.label || "" });
  const progEl = h("span", { class: "cm-stu__prog" });
  const body = h("section", { class: "cm-stu__body", "aria-live": "polite" });
  const note = h("p", { class: "cm-stu__note", role: "status", hidden: true, text: "인터넷이 잠깐 끊겼어요. 다시 연결하는 중이에요…" });
  root.replaceChildren(h("header", { class: "cm-stu__bar" }, meEl, progEl), body, note);

  let shownKey = null;     // 지금 그려 둔 화면(질문·답했는지). 같으면 다시 그리지 않아 쓰던 글이 지워지지 않아요
  let resultHost = null;   // 결과가 들어갈 자리
  let resultSig = "";
  let poll = null;

  const resolver = (s) => labelFor(s, me);

  function apply(st) {
    note.hidden = true;
    onTitle(st.set?.title || "");
    progEl.textContent = st.question ? `${st.question.index + 1} / ${st.question.total}` : "";
    const key = `${st.idle || ""}|${st.question?.id || ""}|${st.answered ? 1 : 0}`;
    if (key !== shownKey) { shownKey = key; resultHost = null; resultSig = ""; draw(st); }
    if (resultHost) {
      const sig = JSON.stringify(st.result || null);
      if (sig !== resultSig) {
        resultSig = sig;
        if (st.result) fill(resultHost, h("h2", { class: "cm-stu__sub", text: "우리 반 결과" }), renderResult(st.result, { resolver, format: st.question.display_format || "cloud" }));
        else fill(resultHost, h("p", { class: "cm-stu__wait", text: st.last ? "모든 질문에 답했어요. 결과 공개를 기다려요." : "결과 공개를 기다려요. 선생님이 넘기면 다음 질문이 나와요." }));
      }
    }
  }

  function draw(st) {
    if (st.idle === "waiting") {
      fill(body, h("div", { class: "cm-stu__card cm-stu__center" }, h("p", { class: "cm-stu__big", "aria-hidden": "true", text: "⏳" }), h("h1", { text: "곧 시작해요" }), h("p", { text: "선생님이 시작하면 질문이 나타나요. 이 화면을 그대로 두세요." })));
    } else if (st.idle === "ended") {
      fill(body, h("div", { class: "cm-stu__card cm-stu__center" }, h("p", { class: "cm-stu__big", "aria-hidden": "true", text: "🎉" }), h("h1", { text: "오늘 질문이 끝났어요" }), h("p", { text: "참여해 주어서 고마워요. 이제 화면을 닫아도 돼요." })));
    } else if (st.answered) {
      resultHost = h("div", { class: "cm-stu__result" });
      fill(body, h("div", { class: "cm-stu__card" }, h("p", { class: "cm-stu__done", text: "✓ 제출했어요" }), h("h1", { class: "cm-stu__q", text: st.question.text }), resultHost));
    } else {
      fill(body, form(st.question));
    }
  }

  // ── 답하기 ──
  function form(q) {
    const err = h("div", { class: "cm-stu__err" });
    const submit = h("button", { class: "ss-btn ss-btn--main ss-btn--lg cm-stu__submit", type: "button", text: "제출", disabled: true });
    let payload = null;
    const ready = (p) => { payload = p; submit.disabled = !p; };
    const send = async () => {
      if (!payload || submit.disabled) return;
      submit.disabled = true; submit.textContent = "보내는 중…"; err.replaceChildren();
      try { apply(await api.answer(q.id, payload)); }
      catch (e) {
        submit.textContent = "제출"; submit.disabled = false;
        if (e?.code === "moved") { poll?.now(); return; }
        err.replaceChildren(errorBox(e?.message || "답을 보내지 못했어요. 다시 해 주세요."));
      }
    };
    submit.addEventListener("click", send);
    return h("div", { class: "cm-stu__card" }, h("h1", { class: "cm-stu__q", text: q.text }), answerField(q, ready, send), err, submit);
  }

  function answerField(q, ready, send) {
    if (q.type === "word_cloud") {
      const input = h("input", { class: "ss-input ss-input--lg cm-stu__input", type: "text", maxlength: LIMITS.word, placeholder: "한 단어로 써요", autocomplete: "off", "aria-label": "단어" });
      input.addEventListener("input", () => ready(input.value.trim() ? { word: input.value } : null));
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } });
      return input;
    }
    if (q.type === "open_ended") {
      const area = h("textarea", { class: "ss-textarea cm-stu__input cm-stu__area", maxlength: LIMITS.text, rows: 4, placeholder: "생각을 짧게 써요", "aria-label": "의견" });
      const count = h("p", { class: "cm-stu__count", text: `0 / ${LIMITS.text}` });
      area.addEventListener("input", () => { count.textContent = `${[...area.value].length} / ${LIMITS.text}`; ready(area.value.trim() ? { text: area.value } : null); });
      return h("div", {}, area, count);
    }
    if (q.type === "scale") {
      const sc = q.scale, row = h("div", { class: "cm-stu__scale", role: "radiogroup", "aria-label": q.text });
      for (let v = sc.min; v <= sc.max; v += 1) {
        const b = h("button", { class: "cm-stu__opt cm-stu__num", type: "button", role: "radio", "aria-checked": "false", text: String(v) });
        b.addEventListener("click", () => { row.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b))); ready({ value: v }); });
        row.append(b);
      }
      return h("div", {}, h("div", { class: "cm-stu__ends" }, h("span", { text: sc.min_label }), h("span", { text: sc.max_label })), row);
    }
    if (q.type === "ranking") return rankField(q, ready);
    // 객관식·퀴즈: 보기를 고른 뒤 제출(잘못 눌러도 고칠 수 있게)
    const list = h("div", { class: "cm-stu__opts", role: "radiogroup", "aria-label": q.text });
    q.options.forEach((o) => {
      const b = h("button", { class: "cm-stu__opt", type: "button", role: "radio", "aria-checked": "false", text: o.label });
      b.addEventListener("click", () => { list.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b))); ready({ option_id: o.id }); });
      list.append(b);
    });
    return list;
  }

  function rankField(q, ready) {
    let order = q.options.map((o) => o.id);
    const label = Object.fromEntries(q.options.map((o) => [o.id, o.label]));
    const ol = h("ol", { class: "cm-stu__rank" });
    const draw = () => {
      ol.replaceChildren(...order.map((id, i) => h("li", { class: "cm-stu__rankrow" },
        h("span", { class: "cm-stu__rankno", text: String(i + 1) }),
        h("span", { class: "cm-stu__ranktext", text: label[id] }),
        h("button", { class: "cm-stu__mv", type: "button", "aria-label": `${label[id]} 위로`, text: "↑", disabled: i === 0, onclick: () => move(i, -1) }),
        h("button", { class: "cm-stu__mv", type: "button", "aria-label": `${label[id]} 아래로`, text: "↓", disabled: i === order.length - 1, onclick: () => move(i, 1) }))));
    };
    const move = (i, d) => { const n = [...order]; [n[i], n[i + d]] = [n[i + d], n[i]]; order = n; draw(); ready({ order }); };
    draw(); ready({ order });   // 처음 순서 그대로도 낼 수 있어요
    return h("div", {}, h("p", { class: "cm-stu__hint", text: "화살표로 1순위가 맨 위에 오게 정해요." }), ol);
  }

  // ── 불러오기 ──
  async function first() {
    fill(body, loadingBox("불러오는 중이에요"));
    try {
      apply(await api.state());
    } catch (e) {
      fill(body, errorBox(e?.message || "불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.", first));
      return;
    }
    poll = startPolling(async () => { apply(await api.state()); }, POLL_MS, { onError: () => { note.hidden = false; } });
  }
  return first();
}
