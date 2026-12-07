// 교사 첫 화면: 내 질문 세트 목록. 만들기·이름 바꾸기·지우기, 누르면 세트 화면으로.
// 세트를 만들면 "내가 만든 활동"에 남기고(hub.recordActivity), 지우면 뺀다(hub.removeActivity).
import { h, fill, put, LIMITS, SLUG, friendly } from "./common.js";
import { ask, openModal, emptyBox, errorBox, loadingBox } from "/shared/dialog.js";

export async function mountList({ root, api, hub, onOpen, openNew = false }) {
  const head = h("header", { class: "cm-head" },
    h("div", { class: "cm-head__tools" }, h("span", { class: "cm-head__sp" }), h("button", { class: "ss-btn ss-btn--main cm-menu-btn", type: "button", text: "+ 새 질문 세트", onclick: () => create() })),
    h("h1", { class: "cm-title", text: "내 질문 세트" }),
    h("p", { class: "cm-desc", text: "질문을 모아 세트로 만들어 두고, 수업마다 새 차시로 시작해요. 학생이 고른 의견을 한눈에 볼 수 있어요." }));
  const listEl = h("div", { class: "cm-sets", "aria-live": "polite" });
  root.replaceChildren(head, listEl);

  const activityUrl = (id) => `${location.origin}${location.pathname}?c=${encodeURIComponent(id)}`;

  async function load() {
    fill(listEl, loadingBox("질문 세트를 불러오는 중이에요"));
    let sets;
    try { sets = await api.listSets(); }
    catch (e) { fill(listEl, errorBox(e.message || "불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.", load)); return; }
    if (!sets.length) {
      fill(listEl, h("div", { class: "cm-empty" }, emptyBox("아직 질문 세트가 없어요", "위의 + 새 질문 세트 를 눌러 첫 세트를 만들어 보세요."),
        h("button", { class: "ss-btn ss-btn--main", type: "button", text: "+ 새 질문 세트", onclick: () => create() })));
      return;
    }
    fill(listEl, h("ul", { class: "cm-setlist" }, sets.map(card)));
  }

  function card(s) {
    const open = () => onOpen(s.id);
    return h("li", { class: "cm-setcard" },
      h("button", { class: "cm-setcard__main", type: "button", onclick: open },
        h("span", { class: "cm-setcard__title", text: s.title }),
        h("span", { class: "cm-setcard__meta", text: `질문 ${s.question_count}개 · ${s.round_count}차시 진행` }),
        s.running ? h("span", { class: "ss-badge ss-badge--live", text: "진행 중" }) : null),
      h("span", { class: "cm-setcard__acts" },
        h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "이름 바꾸기", "aria-label": `${s.title} 이름 바꾸기`, onclick: () => rename(s) }),
        h("button", { class: "ss-btn ss-btn--sm ss-btn--danger", type: "button", text: "지우기", "aria-label": `${s.title} 지우기`, onclick: () => remove(s) })));
  }

  /** 제목 입력 창. 저장하면 바뀐 세트를 돌려준다 */
  function titleModal({ heading, value = "", okText, save }) {
    const input = h("input", { class: "ss-input", type: "text", maxlength: LIMITS.setTitle, value, placeholder: "예: 우리 반 의견 모으기", "aria-label": "질문 세트 이름" });
    const err = h("div", { class: "cm-formerr" });
    const okBtn = h("button", { class: "ss-btn ss-btn--main", type: "button", text: okText });
    const go = async () => {
      const t = input.value.trim();
      if (!t) { fill(err, errorBox("이름을 입력해 주세요.")); input.focus(); return; }
      okBtn.disabled = true;
      try { await save(t); m.close(true); }
      catch (e) { okBtn.disabled = false; fill(err, errorBox(e.message || friendly(e))); }
    };
    okBtn.addEventListener("click", go);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
    const m = openModal({ title: heading, body: [h("label", { class: "ss-label" }, "이름", input), err], foot: [h("button", { class: "ss-btn", type: "button", text: "취소", onclick: () => m.close(false) }), okBtn], focus: input });
    input.focus(); input.select();
  }

  function create() {
    titleModal({ heading: "새 질문 세트", okText: "만들기", save: async (title) => {
      const s = await api.createSet(title);
      hub.recordActivity({ appSlug: SLUG, contentId: s.id, title: s.title, url: activityUrl(s.id) }).catch(() => {});
      onOpen(s.id);   // 만들면 바로 질문을 넣으러 가요
    } });
  }
  function rename(s) {
    titleModal({ heading: "이름 바꾸기", value: s.title, okText: "저장", save: async (title) => {
      await api.renameSet(s.id, title);
      hub.recordActivity({ appSlug: SLUG, contentId: s.id, title, url: activityUrl(s.id) }).catch(() => {});
      await load();
    } });
  }
  async function remove(s) {
    const ok = await ask({ title: `"${s.title}" 세트를 지울까요?`, text: `질문 ${s.question_count}개와 지금까지 받은 모든 차시의 응답이 함께 지워져요. 되돌릴 수 없어요.`, ok: "지우기", danger: true });
    if (!ok) return;
    try { await api.deleteSet(s.id); hub.removeActivity({ appSlug: SLUG, contentId: s.id }).catch(() => {}); await load(); }
    catch (e) { put(listEl, errorBox(e.message || friendly(e))); }
  }

  await load();
  if (openNew) create();
}

