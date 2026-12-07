// 진행 화면(교사): 차시 시작 → 질문 보여 주기 → 학생이 답하는 동안은 응답 인원만 → "결과 공개" 로 전체 화면 결과 → 다음 질문.
//   · 학생 화면은 선생님이 넘기는 질문을 저절로 따라가요(학생이 몇 초마다 다시 읽어요).
//   · 결과를 학생에게 보일지는 질문의 방식(바로 공개 / 선생님이 공개)과 여기서 누르는 공개·숨김이 정해요(DB clickmoa_reveals).
//   · 접속한 학생 명단은 nameOf(학생)(교사 컴퓨터에 실명 표가 있으면 실명, 없으면 "7번 · 파란고래"), 응답한 학생은 색으로 구분해요.
import { h, fill, put, typeOf, friendly, whoLabel } from "./common.js";
import { aggregate } from "./aggregate.js";
import { renderResult } from "./result.js";
import { startPolling } from "./poll.js";
import { ask, openModal, emptyBox, errorBox, loadingBox } from "/shared/dialog.js";

const POLL_MS = 3000;

export function mountRun({ root, api, setId, getQuestions, nameOf, onToast, onInvite, onRoundChange }) {
  const view = h("div", { class: "cm-run", "aria-live": "polite" });
  root.replaceChildren(view);

  let rounds = [], round = null;
  let live = { participants: [], responses: [], shown: null };
  let poll = null, sig = "", overlay = null, overlayFmt = null;
  let els = null;   // 다시 그리지 않고 고쳐 쓰는 자리(응답 수·명단·상태 문구)

  const running = () => rounds.find((r) => r.status === "running") || null;
  const qs = () => getQuestions();
  const curIndex = () => Math.max(0, qs().findIndex((q) => q.id === round?.current_question_id));
  const curQ = () => qs()[curIndex()] || null;

  // ── 읽기 ──
  async function refreshRounds() {
    rounds = await api.listRounds(setId);
    const next = running();
    const changed = (next?.id || "") !== (round?.id || "");
    round = next;
    if (changed) onRoundChange?.(!!round);
  }
  async function refreshLive() {
    if (!round) return;
    const q = curQ();
    if (!q) return;
    live = await api.loadLive(round.id, q.id);
  }
  /** 3초마다: 차시·접속·응답·공개 상태를 읽고 바뀐 곳만 고쳐 그려요 */
  async function tick() {
    await refreshRounds();
    await refreshLive();
    paint();
  }
  function ensurePolling() {
    if (round && !poll) poll = startPolling(tick, POLL_MS, { onError: () => { if (els?.net) els.net.hidden = false; }, onOk: () => { if (els?.net) els.net.hidden = true; } });
    if (!round && poll) { poll.stop(); poll = null; }
  }

  // ── 그리기: 구조가 바뀔 때만 다시 만들고(drawStructure), 나머지는 paint 가 숫자·명단만 고쳐요 ──
  function paint() {
    const key = round ? `${round.id}|${round.current_question_id}|${live.shown}|${qs().length}` : `none|${rounds.length}|${qs().length}`;
    if (key !== sig) { sig = key; drawStructure(); }
    ensurePolling();
    if (!round || !els) return;
    const q = curQ();
    const answered = new Set(live.responses.map((r) => r.student_id).filter(Boolean));
    els.count.textContent = `응답 ${live.responses.length}명`;
    els.joined.textContent = `접속 ${live.participants.length}명`;
    fill(els.roster, live.participants.length
      ? live.participants.map((p) => h("li", { class: `cm-chip${answered.has(p.student_id) ? " is-done" : ""}` },
          h("span", { class: "cm-chip__dot", "aria-hidden": "true" }),
          h("span", { text: p.student ? String(nameOf ? nameOf(p.student) : "") || "이름 없음" : "이름 없음" }),
          h("span", { class: "cm-chip__state", text: answered.has(p.student_id) ? "응답함" : "기다리는 중" })))
      : h("li", { class: "cm-roster__empty", text: "아직 접속한 학생이 없어요. 학생 초대로 QR·참여 코드를 보여 주세요." }));
    if (overlay && q) paintOverlay(q);
  }

  function statusText(q) {
    if (live.shown === true) return "학생에게 결과를 공개했어요.";
    if (live.shown === false) return "결과를 숨겼어요. 학생에게 보이지 않아요.";
    return q.result_mode === "live" ? "바로 공개: 학생은 답하면 곧바로 결과를 볼 수 있어요." : "선생님이 공개: 결과 공개를 누르기 전에는 학생에게 보이지 않아요.";
  }

  function drawStructure() {
    els = null;
    if (!round) {
      const all = qs();
      const next = rounds.length + 1;
      fill(view, h("div", { class: "cm-start" },
        h("h2", { class: "cm-start__title", text: next === 1 ? "처음 시작해요" : `${next}차시를 시작해요` }),
        h("p", { class: "cm-start__text", text: all.length ? `질문 ${all.length}개를 차례로 물어봐요. 시작하면 학생 화면에 첫 질문이 나타나요. 학생은 학생 초대의 QR·참여 코드로 들어와요.` : "질문이 아직 없어요. 질문 탭에서 먼저 질문을 만들어 주세요." }),
        h("div", { class: "cm-start__acts" },
          h("button", { class: "ss-btn ss-btn--main ss-btn--lg", type: "button", text: `${next}차시 시작`, disabled: !all.length, onclick: start }),
          h("button", { class: "ss-btn ss-btn--lg", type: "button", text: "학생 초대", onclick: () => onInvite() })),
        rounds.length ? h("p", { class: "cm-hint", text: `지금까지 ${rounds.length}차시를 진행했어요. 결과 탭에서 차시별로 비교해 볼 수 있어요.` }) : null));
      return;
    }
    const q = curQ();
    const all = qs();
    if (!q) { fill(view, emptyBox("질문을 찾지 못했어요", "질문이 지워졌어요. 차시를 끝내고 다시 시작해 주세요."), h("button", { class: "ss-btn", type: "button", text: "차시 끝내기", onclick: end })); return; }
    const i = curIndex();
    els = {
      count: h("span", { class: "cm-run__num cm-run__num--resp" }), joined: h("span", { class: "cm-run__num" }),
      roster: h("ul", { class: "cm-roster" }), net: h("p", { class: "ss-alert ss-alert--warn", hidden: true, role: "status", text: "인터넷이 잠깐 끊겼어요. 다시 연결하는 중이에요…" }),
    };
    const shown = live.shown === true;
    fill(view,
      h("div", { class: "cm-run__bar" },
        h("span", { class: "ss-badge ss-badge--live", text: `${round.round_number}차시 진행 중` }),
        h("span", { class: "cm-run__sp" }),
        h("button", { class: "ss-btn ss-btn--sm", type: "button", text: "학생 초대", onclick: () => onInvite() }),
        h("button", { class: "ss-btn ss-btn--sm ss-btn--danger", type: "button", text: "차시 끝내기", onclick: end })),
      els.net,
      h("section", { class: "cm-run__q", "aria-label": "지금 질문" },
        h("p", { class: "cm-run__eyebrow", text: `${typeOf(q.type).label} · ${i + 1} / ${all.length}` }),
        h("h2", { class: "cm-run__text", text: q.text }),
        h("p", { class: "cm-run__hint", text: statusText(q) }),
        h("div", { class: "cm-run__nums" }, els.count, els.joined),
        h("p", { class: "cm-hint", text: "학생이 답하는 동안은 몇 명이 답했는지만 보여요. 결과는 결과 공개를 눌러야 큰 화면에 나와요." }),
        h("div", { class: "cm-run__acts" },
          h("button", { class: "ss-btn ss-btn--lg", type: "button", text: "← 이전 질문", disabled: i === 0, onclick: () => go(i - 1) }),
          shown ? h("button", { class: "ss-btn ss-btn--lg", type: "button", text: "결과 크게 보기", onclick: () => openOverlay() }) : null,
          shown ? h("button", { class: "ss-btn ss-btn--lg", type: "button", text: "결과 숨기기", onclick: () => setShown(false) })
                : h("button", { class: "ss-btn ss-btn--main ss-btn--lg", type: "button", text: "결과 공개", onclick: async () => { if (await setShown(true)) openOverlay(); } }),
          h("button", { class: "ss-btn ss-btn--main ss-btn--lg", type: "button", text: i === all.length - 1 ? "마지막 질문이에요" : "다음 질문 →", disabled: i === all.length - 1, onclick: () => go(i + 1) }))),
      h("section", { class: "cm-run__who", "aria-label": "접속한 학생" },
        h("h3", { class: "cm-run__sub", text: "접속한 학생" }),
        els.roster,
        h("p", { class: "cm-hint", text: "색이 채워진 학생은 이 질문에 답했어요." })));
  }

  // ── 하는 일 ──
  async function start() {
    try { round = await api.startRound(setId); await tick(); onRoundChange?.(true); sig = ""; paint(); }
    catch (e) { onToast(e.message || friendly(e)); }
  }
  async function end() {
    const ok = await ask({ title: "차시를 끝낼까요?", text: "끝내면 학생 화면이 '오늘 질문이 끝났어요'로 바뀌어요. 받은 응답은 그대로 남아 있어요.", ok: "끝내기", danger: true });
    if (!ok || !round) return;
    try { await api.endRound(round.id); closeOverlay(); live = { participants: [], responses: [], shown: null }; await refreshRounds(); sig = ""; paint(); }
    catch (e) { onToast(e.message || friendly(e)); }
  }
  async function go(i) {
    const q = qs()[i];
    if (!q || !round) return;
    try { await api.setCurrent(round.id, q.id); round = { ...round, current_question_id: q.id }; live = { participants: live.participants, responses: [], shown: null }; closeOverlay(); sig = ""; paint(); poll?.now(); }
    catch (e) { onToast(e.message || friendly(e)); }
  }
  async function setShown(v) {
    const q = curQ();
    if (!q || !round) return false;
    try { await api.setShown(setId, round.id, q.id, v); live = { ...live, shown: v }; if (!v) closeOverlay(); sig = ""; paint(); return true; }
    catch (e) { onToast(e.message || friendly(e)); return false; }
  }

  // ── 전체 화면 결과 ──
  function resultOf(q) {
    return aggregate(q, live.responses, { names: q.show_names, correct: true });
  }
  function paintOverlay(q) {
    const res = resultOf(q);
    fill(overlay.holder, h("p", { class: "cm-overlay__n", text: `응답 ${res.total}명` }), renderResult(res, { resolver: nameOf, format: overlayFmt || q.display_format || "cloud", big: true }));
    if (overlay.fmtBtn) overlay.fmtBtn.hidden = q.type !== "word_cloud" || !!q.show_names;
  }
  function openOverlay() {
    const q = curQ();
    if (!q || overlay) return;
    overlayFmt = q.display_format || "cloud";
    const holder = h("div", { class: "cm-overlay__body" });
    const fmtBtn = h("button", { class: "ss-btn", type: "button", text: "구름 ↔ 막대", onclick: () => { overlayFmt = overlayFmt === "bar" ? "cloud" : "bar"; paintOverlay(curQ()); } });
    const m = openModal({
      title: q.text, wide: true, body: [holder],
      foot: [fmtBtn,
        h("button", { class: "ss-btn", type: "button", text: "결과 숨기기", onclick: async () => { m.close(); await setShown(false); } }),
        h("button", { class: "ss-btn ss-btn--main", type: "button", text: "닫기", onclick: () => m.close() })],
      onClose: () => { overlay = null; },
    });
    m.el.classList.add("cm-full");
    overlay = { m, holder, fmtBtn };
    paintOverlay(q);
  }
  function closeOverlay() { overlay?.m.close(); overlay = null; }

  async function init() {
    fill(view, loadingBox("차시 정보를 불러오는 중이에요"));
    try { await refreshRounds(); await refreshLive(); }
    catch (e) { fill(view, errorBox(e.message || "불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.", init)); return; }
    sig = ""; paint();
  }
  return {
    init, repaint: () => { sig = ""; paint(); },
    stop: () => { poll?.stop(); poll = null; closeOverlay(); },
    isRunning: () => !!round,
  };
}
