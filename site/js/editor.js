// 질문 편집: 질문 목록(순서 바꾸기·고치기·지우기)과 질문 추가·고치기 창.
// 질문 유형은 만든 뒤 바꾸지 못해요(응답 모양이 유형마다 달라서). 유형을 바꾸려면 새 질문을 만들어요.
import { h, fill, put, TYPES, MODES, LIMITS, typeOf, friendly } from "./common.js";
import { ask, openModal, emptyBox } from "/shared/dialog.js";

const summary = (q) => {
  if (q.options) return q.options.map((o) => (o.correct ? `✓ ${o.label}` : o.label)).join(" / ");
  if (q.type === "scale") return `${q.scale_min}~${q.scale_max}${q.scale_min_label || q.scale_max_label ? ` (${q.scale_min_label || ""} ↔ ${q.scale_max_label || ""})` : ""}`;
  if (q.type === "word_cloud") return q.display_format === "bar" ? "결과를 막대로 보여요" : "결과를 단어 구름으로 보여요";
  return "";
};

export function mountEditor({ root, api, setId, getQuestions, reload, onToast }) {
  const list = h("ol", { class: "cm-qlist" });
  const addBtn = h("button", { class: "ss-btn ss-btn--main", type: "button", text: "+ 질문 추가", onclick: () => openForm() });
  root.replaceChildren(h("div", { class: "cm-bar-row" }, h("p", { class: "cm-hint", text: "같은 질문 세트를 여러 차시에 다시 쓸 수 있어요. 학생에게는 위에서부터 차례로 보여요." }), addBtn), list);

  function draw() {
    const qs = getQuestions();
    if (!qs.length) { fill(list, h("li", { class: "cm-qempty" }, emptyBox("아직 질문이 없어요", "+ 질문 추가 를 눌러 첫 질문을 만들어 보세요."))); return; }
    fill(list, qs.map((q, i) => h("li", { class: "cm-qcard" },
      h("span", { class: "cm-qcard__no", text: String(i + 1) }),
      h("div", { class: "cm-qcard__main" },
        h("div", { class: "cm-qcard__tags" },
          h("span", { class: "ss-badge", text: typeOf(q.type).label }),
          h("span", { class: "ss-badge", text: q.result_mode === "live" ? "바로 공개" : "선생님이 공개" }),
          q.show_names ? h("span", { class: "ss-badge ss-badge--admin", text: "이름 표시" }) : null),
        h("p", { class: "cm-qcard__text", text: q.text }),
        summary(q) ? h("p", { class: "cm-qcard__sum", text: summary(q) }) : null),
      h("span", { class: "cm-qcard__acts" },
        h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "↑", "aria-label": `${i + 1}번 질문 위로`, disabled: i === 0, onclick: () => move(i, -1) }),
        h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "↓", "aria-label": `${i + 1}번 질문 아래로`, disabled: i === qs.length - 1, onclick: () => move(i, 1) }),
        h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "고치기", "aria-label": `${i + 1}번 질문 고치기`, onclick: () => openForm(q) }),
        h("button", { class: "ss-btn ss-btn--sm ss-btn--danger", type: "button", text: "지우기", "aria-label": `${i + 1}번 질문 지우기`, onclick: () => remove(q, i) })))));
  }

  async function move(i, d) {
    const qs = [...getQuestions()];
    [qs[i], qs[i + d]] = [qs[i + d], qs[i]];
    try { await api.reorder(qs); await reload(); } catch (e) { onToast(e.message || friendly(e)); await reload(); }
  }

  async function remove(q, i) {
    let n = 0;
    try { n = await api.responseCount(q.id); } catch { /* 세어 보지 못해도 지우기 확인은 해요 */ }
    const ok = await ask({ title: `${i + 1}번 질문을 지울까요?`, text: n > 0 ? `이 질문에 받은 응답 ${n}개도 모든 차시에서 함께 지워져요. 되돌릴 수 없어요.` : "되돌릴 수 없어요.", ok: "지우기", danger: true });
    if (!ok) return;
    try { await api.deleteQuestion(q.id); await reload(); } catch (e) { onToast(e.message || friendly(e)); }
  }

  /** 질문 추가(q 없음)·고치기(q 있음) 창 */
  async function openForm(q = null) {
    const edit = !!q;
    let nResp = 0;
    if (edit) { try { nResp = await api.responseCount(q.id); } catch { /* 경고만 못 보여 줘요 */ } }
    const f = { type: q?.type || "multiple_choice", mode: q?.result_mode || "live", names: q?.show_names || false, format: q?.display_format || "cloud" };
    if (!edit) f.mode = typeOf(f.type).mode;

    const typeSel = h("select", { class: "ss-select", "aria-label": "질문 유형", disabled: edit },
      TYPES.map((t) => h("option", { value: t.id, text: t.label, selected: t.id === f.type })));
    const typeHint = h("p", { class: "cm-hint" });
    const text = h("input", { class: "ss-input", type: "text", maxlength: LIMITS.question, value: q?.text || "", placeholder: "학생에게 물어볼 질문", "aria-label": "질문" });
    const optArea = h("textarea", { class: "ss-textarea", rows: 5, placeholder: "보기를 한 줄에 하나씩 써요\n예)\n봄\n여름\n가을\n겨울", "aria-label": "보기" });
    optArea.value = (q?.options || []).map((o) => o.label).join("\n");
    const correctSel = h("select", { class: "ss-select", "aria-label": "정답 보기" });
    const scMin = h("select", { class: "ss-select", "aria-label": "가장 작은 숫자" }, [0, 1].map((v) => h("option", { value: v, text: String(v), selected: v === (q?.scale_min ?? 1) })));
    const scMax = h("select", { class: "ss-select", "aria-label": "가장 큰 숫자" }, [2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => h("option", { value: v, text: String(v), selected: v === (q?.scale_max ?? 5) })));
    const scMinL = h("input", { class: "ss-input", type: "text", maxlength: LIMITS.scaleLabel, value: q?.scale_min_label || "", placeholder: "작은 쪽 설명 (예: 전혀 아니다)", "aria-label": "작은 쪽 설명" });
    const scMaxL = h("input", { class: "ss-input", type: "text", maxlength: LIMITS.scaleLabel, value: q?.scale_max_label || "", placeholder: "큰 쪽 설명 (예: 매우 그렇다)", "aria-label": "큰 쪽 설명" });
    const radios = (name, items, cur, onPick) => h("div", { class: "cm-radios", role: "radiogroup" }, items.map((it) => {
      const input = h("input", { type: "radio", name, value: it.id, checked: it.id === cur });
      input.addEventListener("change", () => onPick(it.id));
      return h("label", { class: "cm-radio" }, input, h("span", {}, h("b", { text: it.label }), it.hint ? h("small", { text: it.hint }) : null));
    }));
    const modeBox = radios("cm-mode", MODES, f.mode, (v) => { f.mode = v; });
    const fmtBox = radios("cm-fmt", [{ id: "cloud", label: "단어 구름" }, { id: "bar", label: "막대 그래프" }], f.format, (v) => { f.format = v; });
    const namesBox = h("input", { type: "checkbox", checked: f.names });
    namesBox.addEventListener("change", () => { f.names = namesBox.checked; });
    const namesRow = h("label", { class: "cm-check" }, namesBox, h("span", {}, h("b", { text: "결과에 학생 이름표 함께 보이기" }), h("small", { text: "켜면 누가 골랐는지·썼는지가 결과 화면에 보여요. 학생 화면에는 번호·별명이, 선생님 컴퓨터에는 학생 명단의 실명이 보여요. 끄면 아무 이름도 보이지 않아요." })));
    const err = h("div", { class: "cm-formerr" });
    const warn = nResp > 0 ? h("p", { class: "ss-alert ss-alert--warn", text: `이 질문에는 이미 응답 ${nResp}개가 있어요. 보기 순서나 개수를 바꾸면 받은 응답의 뜻이 달라질 수 있어요. 글만 고칠 때는 괜찮아요.` }) : null;

    const lines = () => optArea.value.split("\n").map((t) => t.trim()).filter(Boolean);
    const fieldFor = {
      options: h("label", { class: "ss-label" }, "보기 (한 줄에 하나, 2~8개)", optArea),
      correct: h("label", { class: "ss-label" }, "정답 보기", correctSel),
      scale: h("div", { class: "cm-grid2" }, h("label", { class: "ss-label" }, "가장 작은 숫자", scMin), h("label", { class: "ss-label" }, "가장 큰 숫자", scMax), scMinL, scMaxL),
      format: h("div", { class: "ss-label" }, h("span", { text: "결과 보여 주는 방법" }), fmtBox),
    };
    const refreshCorrect = () => {
      const ls = lines(), cur = correctSel.value || String(q?.options?.findIndex((o) => o.correct) ?? 0);
      fill(correctSel, ls.map((l, i) => h("option", { value: String(i), text: `${i + 1}. ${l}`, selected: String(i) === cur })));
    };
    optArea.addEventListener("input", refreshCorrect);
    if (edit && q.type === "quiz") correctSel.value = String(q.options.findIndex((o) => o.correct));
    const sync = () => {
      const t = f.type;
      fieldFor.options.hidden = !["multiple_choice", "ranking", "quiz"].includes(t);
      fieldFor.correct.hidden = t !== "quiz";
      fieldFor.scale.hidden = t !== "scale";
      fieldFor.format.hidden = t !== "word_cloud";
      namesRow.hidden = !typeOf(t).names;
      typeHint.textContent = typeOf(t).hint;
      if (t === "quiz") refreshCorrect();
    };
    typeSel.addEventListener("change", () => { f.type = typeSel.value; if (!edit) { f.mode = typeOf(f.type).mode; fill(modeBox, ...radios("cm-mode", MODES, f.mode, (v) => { f.mode = v; }).children); } sync(); });
    sync();

    const save = h("button", { class: "ss-btn ss-btn--main", type: "button", text: edit ? "저장" : "추가" });
    const m = openModal({
      title: edit ? "질문 고치기" : "질문 추가", wide: true,
      body: [warn,
        h("label", { class: "ss-label" }, "질문 유형", typeSel), typeHint,
        h("label", { class: "ss-label" }, "질문", text),
        fieldFor.options, fieldFor.correct, fieldFor.scale, fieldFor.format,
        h("div", { class: "ss-label" }, h("span", { text: "결과 공개 방식" }), modeBox),
        namesRow, err],
      foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close(false) }), save], focus: text,
    });
    save.addEventListener("click", async () => {
      const bad = (msg) => { fill(err, h("p", { class: "ss-alert ss-alert--error", role: "alert", text: msg })); };
      const t = f.type, qt = text.value.trim();
      if (!qt) return bad("질문을 입력해 주세요.");
      const v = { id: q?.id, type: t, text: qt, result_mode: f.mode, show_names: typeOf(t).names && f.names, display_format: f.format, position: getQuestions().length };
      if (["multiple_choice", "ranking", "quiz"].includes(t)) {
        const ls = lines();
        if (ls.length < LIMITS.optionsMin || ls.length > LIMITS.optionsMax) return bad(`보기는 ${LIMITS.optionsMin}개에서 ${LIMITS.optionsMax}개 사이로 써 주세요.`);
        if (ls.some((l) => [...l].length > LIMITS.option)) return bad(`보기 하나는 ${LIMITS.option}글자 안으로 써 주세요.`);
        if (new Set(ls).size !== ls.length) return bad("같은 보기가 두 번 있어요. 하나씩만 써 주세요.");
        const right = Number(correctSel.value);
        v.options = ls.map((label, i) => ({ id: `o${i + 1}`, label, ...(t === "quiz" && i === right ? { correct: true } : {}) }));
      }
      if (t === "scale") {
        v.scale_min = Number(scMin.value); v.scale_max = Number(scMax.value);
        if (v.scale_min >= v.scale_max) return bad("가장 큰 숫자가 가장 작은 숫자보다 커야 해요.");
        v.scale_min_label = scMinL.value.trim(); v.scale_max_label = scMaxL.value.trim();
      }
      save.disabled = true;
      try { await api.saveQuestion(setId, v); m.close(true); await reload(); }
      catch (e) { save.disabled = false; bad(e.message || friendly(e)); }
    });
  }

  draw();
  return { draw, add: () => openForm() };
}
