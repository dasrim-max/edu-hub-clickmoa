// 클릭모아 시안 입구(가짜 서버, 서버 연결 없음). 배포하지 않아요(site/ 밖). 실제 입구는 site/js/main.js
//   ./                 교사: 세트 목록      ./?c=set-1  교사: 세트(?tab=run|result)
//   ./?as=student      학생               ./?reset=1  예시 처음으로   ./?fake=1  (진행 중 질문에 가짜 학생 4명이 답)
import * as demo from "./api-demo.js";
import { APP_NAME, VERSION } from "../site/js/common.js";
import { mountList } from "../site/js/list.js";
import { mountSetView } from "../site/js/setview.js";
import { mountStudent } from "../site/js/student.js";

const q = new URLSearchParams(location.search);
const root = document.getElementById("app");
const barHost = document.getElementById("bar");
if (q.get("reset")) { demo.reset(); }
window.__fake = (n = 4) => { const api = demo.teacher; return api.listRounds("set-1").then((rs) => { const r = rs.find((x) => x.status === "running"); return r && demo.fakeAnswers(r.id, r.current_question_id, n); }); };
const setTitle = (t) => (document.title = `${t} · ${APP_NAME}`);

if (q.get("as") === "student") {
  document.body.classList.add("cm-body--stu");
  barHost.remove();
  await mountStudent({ root, api: demo.createStudentApi(), me: demo.me, onTitle: setTitle });
} else {
  const { mountAppBadge } = await import("/shared/appbadge.js");
  barHost.replaceChildren();
  document.documentElement.setAttribute("data-ss-appbadge", "");
  mountAppBadge({ name: APP_NAME, version: VERSION, home: "./" });
  const hub = { recordActivity: async () => {}, removeActivity: async () => {} };
  const c = q.get("c");
  if (c) await mountSetView({ root, api: demo.teacher, setId: c, nameOf: demo.nameOf, onInvite: () => alert("학생 초대 창(시안)"), onTitle: setTitle, startTab: q.get("tab") || "edit", onBack: () => { location.href = "./"; } });
  else await mountList({ root, api: demo.teacher, hub, onOpen: (id) => { location.href = `?c=${id}`; } });
}
