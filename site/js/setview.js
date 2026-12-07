// 질문 세트 화면(교사): 위쪽 제목 + 탭 [질문 | 진행 | 결과]. 질문 목록은 세 탭이 함께 쓰므로 여기서 한 번만 읽어요.
import { h, fill, friendly } from "./common.js";
import { mountEditor } from "./editor.js";
import { mountRun } from "./run.js";
import { mountCompare } from "./compare.js";
import { emptyBox, errorBox, loadingBox } from "/shared/dialog.js";

const TABS = [["edit", "질문"], ["run", "진행"], ["result", "결과·비교"]];

export async function mountSetView({ root, api, setId, nameOf, onInvite, onTitle, onBack, startTab = "edit" }) {
  const title = h("h1", { class: "cm-title" });
  const toast = h("p", { class: "ss-alert ss-alert--warn cm-toast", role: "status", hidden: true });
  const tabsEl = h("div", { class: "cm-tabs", role: "tablist", "aria-label": "질문 세트 화면" });
  const panel = h("div", { class: "cm-panel", role: "tabpanel" });
  const head = h("header", { class: "cm-head" },
    h("div", { class: "cm-head__tools" },
      h("button", { class: "ss-btn cm-menu-btn", type: "button", text: "← 내 질문 세트", onclick: onBack }),
      h("span", { class: "cm-head__sp" }),
      h("button", { class: "ss-btn cm-menu-btn", type: "button", text: "학생 초대", onclick: () => onInvite(set) })),
    title, tabsEl);
  root.replaceChildren(head, toast, panel);

  let set = null, questions = [], tab = null, run = null, tabBtns = {}, toastTimer = 0, running = false;
  const showToast = (t) => { toast.textContent = t; toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast.hidden = true), 5000); };
  const getQuestions = () => questions;

  async function reload() { questions = await api.listQuestions(setId); drawTab(true); }

  function drawTabs() {
    tabBtns = {};
    fill(tabsEl, TABS.map(([id, label]) => {
      const b = h("button", { class: `cm-tab${id === tab ? " is-on" : ""}`, type: "button", role: "tab", "aria-selected": String(id === tab), onclick: () => show(id) },
        label, id === "run" && running ? h("span", { class: "cm-tab__live", text: "진행 중" }) : null);
      tabBtns[id] = b;
      return b;
    }));
  }

  async function show(id) {
    if (tab === "run" && id !== "run") { run?.stop(); run = null; }
    tab = id;
    drawTabs();
    drawTab(false);
  }

  function drawTab() {
    const box = h("div", { class: "cm-tabbody" });
    fill(panel, box);
    if (tab === "edit") {
      const ed = mountEditor({ root: box, api, setId, getQuestions, reload, onToast: showToast });
      ed.draw();
    } else if (tab === "run") {
      run?.stop();
      run = mountRun({ root: box, api, setId, getQuestions, nameOf, onToast: showToast, onInvite: () => onInvite(set),
        onRoundChange: (v) => { if (running !== v) { running = v; drawTabs(); } } });
      run.init();
    } else {
      mountCompare({ root: box, api, setId, getQuestions, nameOf }).init();
    }
  }

  fill(panel, loadingBox("질문 세트를 불러오는 중이에요"));
  try {
    set = await api.getSet(setId);
    if (!set) { fill(root, h("div", { class: "cm-empty" }, emptyBox("질문 세트를 찾지 못했어요", "지워졌거나 다른 선생님의 세트예요."), h("button", { class: "ss-btn ss-btn--main", type: "button", text: "내 질문 세트로", onclick: onBack }))); return; }
    questions = await api.listQuestions(setId);
    const rounds = await api.listRounds(setId);
    running = rounds.some((r) => r.status === "running");
  } catch (e) { fill(panel, errorBox(e.message || friendly(e), () => mountSetView({ root, api, setId, nameOf, onInvite, onTitle, onBack, startTab }))); return; }
  title.textContent = set.title;
  onTitle(set.title);
  await show(running && startTab === "edit" ? "run" : startTab);
}
