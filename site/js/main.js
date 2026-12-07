// 클릭모아 입구. 쌤허브 공통 입구(initApp)가 주소로 교사·학생을 가르고, 여기서는 화면만 고릅니다.
//   /clickmoa/                         교사: 내 질문 세트 목록   (?mode=new 이면 바로 새 세트 만들기)
//   /clickmoa/?c=<세트 id>              교사: 질문 세트(질문·진행·결과)
//   /clickmoa/?as=student&c=<세트 id>   학생: 지금 진행 중인 질문
//   /clickmoa/?as=student&c=APP_ENTRY_ID  학생(수업 흐름 "앱 전체"): 진행 중인 세트 고르기(pickContent) → 질문
import { initApp } from "/shared/app.js";
import { pickContent } from "/shared/pick.js";
import { APP_ENTRY_ID } from "/shared/config.js";
import { isUuid } from "/shared/util.js";
import { SLUG, APP_NAME, VERSION } from "./common.js";
import { createTeacherApi } from "./api-teacher.js";
import { createStudentApi } from "./api-student.js";
import { mountList } from "./list.js";
import { mountSetView } from "./setview.js";
import { mountStudent } from "./student.js";

const q = new URLSearchParams(location.search);
const root = document.getElementById("app");
const setTitle = (t) => (document.title = `${t} · ${APP_NAME}`);
const studentUrl = q.get("as") === "student";
if (studentUrl) {
  document.body.classList.add("cm-body--stu");
  document.getElementById("bar").remove();        // 학생 화면에는 쌤허브 메뉴를 넣지 않아요
}

// appHome: 이름표의 "클릭모아"를 누르면 세트 목록. 앱 이름은 화면에 따로 넣지 않아요(이름표가 보여 줘요)
const app = await initApp({ appSlug: SLUG, appName: APP_NAME, appVersion: VERSION, appHome: "./", topbar: studentUrl ? undefined : "#bar" });

if (app.role === "student") {
  const me = app.me;
  const openSet = (id) => mountStudent({ root, api: createStudentApi({ me, setId: id }), me, onTitle: setTitle });
  if (app.isEntry) {
    // 수업 흐름 "앱 전체"로 들어온 학생: 지금 진행 중인 세트를 골라요(하나뿐이면 바로 열려요)
    await pickContent({ root, title: "참여할 질문을 골라요", text: `${me.label || ""} 학생으로 들어왔어요`,
      emptyTitle: "지금 진행 중인 질문이 없어요", emptyText: "선생님이 시작하면 여기에 보여요.",
      load: async () => (await me.call("clickmoa-student", { action: "sets", content_id: APP_ENTRY_ID })).sets
        .map((s) => ({ id: s.id, title: s.title })),
      onPick: (it) => { root.classList.remove("ss-pick"); return openSet(it.id); } });
  } else {
    await openSet(app.contentId);
  }
} else {
  const hub = app.hub;
  const api = createTeacherApi(hub);
  // 학생 실명은 이 컴퓨터에만(쌤허브 학생 가명 방식): 실명 표를 읽어 두고 nameOf 로 보여 줘요. 표가 없으면 "7번 · 파란고래"
  const roster = await import("/shared/roster.js").catch(() => null);
  await roster?.loadRoster(hub.user.id).catch(() => {});
  const nameOf = roster?.nameOf ?? null;
  const c = q.get("c");
  const invite = (s) => hub.openInvite({ appSlug: SLUG, contentId: s.id, title: s.title });
  if (isUuid(c) && c !== APP_ENTRY_ID) {
    await mountSetView({ root, api, setId: c, nameOf, onInvite: invite, onTitle: setTitle, startTab: q.get("tab") || "edit",
      onBack: () => { location.href = "./"; } });
  } else {
    await mountList({ root, api, hub, openNew: q.get("mode") === "new",
      onOpen: (id) => { location.href = `?c=${encodeURIComponent(id)}`; } });
  }
}
