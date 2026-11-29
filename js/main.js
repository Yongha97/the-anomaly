import {
  assignTask,
  autoAssign,
  autoSquad,
  waitForExpedition,
  closeReport,
  dismissGuide,
  closeCombatReport,
  closeEventResult,
  autoEquip,
  equipMember,
  finishExpedition,
  getState,
  launchExpedition,
  hireMercenary,
  acceptRecruit,
  refuseRecruit,
  openBaseView,
  passDay,
  rerollStartingMembers,
  resolvePendingEvent,
  selectDestination,
  setExpeditionLeader,
  setMembersView,
  askExpel,
  cancelExpel,
  confirmExpel,
  askAppointLeader,
  cancelAppointLeader,
  confirmAppointLeader,
  setRationPlan,
  setRecruitPolicy,
  setRiskPolicy,
  setBattleTactic,
  setTab,
  startGame,
  armNewGame,
  loadState,
  newGame,
  snapshot,
  subscribe,
  toggleSquad,
  toggleBattleMember,
  tradeFaction,
  upgradeFacility,
  startFactionBattle,
} from "./core/state.js";
import { bottomNav, escapeHtml, faceHtml, jobNameButton, jobPanel, reportModal, toastView, topBar, traitNameButton, traitPanel } from "./components/common.js";
import { renderField } from "./screens/field.js";
import { renderMembers } from "./screens/members.js";
import { renderExpedition } from "./screens/expedition.js";
import { renderBase } from "./screens/base.js";
import { combatReportModal, eventModal, eventResultModal, expeditionResultModal, recruitModal } from "./components/event-modal.js";
import { mountFieldScene } from "./three/field-scene.js";
import { clearSave, readNativeSave, readSave, writeSave } from "./core/save.js";
import { applyDocumentLang, getLang, setLang, translateDom } from "./i18n/translate.js";
import { mountEventScene } from "./three/event-scene.js";

const app = document.querySelector("#app");
const screens = {
  field: renderField,
  members: renderMembers,
  expedition: renderExpedition,
  base: renderBase,
};

function render() {
  const state = getState();
  if (!state.started) {
    app.innerHTML = renderTitle();
    translateDom(app);
    return;
  }
  const screen = screens[state.activeTab] || renderField;
  app.innerHTML = `
    <div class="app">
      ${topBar()}
      ${screen()}
      ${bottomNav()}
      ${reportModal()}
      ${eventModal(state)}
      ${combatReportModal(state)}
      ${eventResultModal(state)}
      ${expeditionResultModal(state)}
      ${recruitModal(state)}
      ${toastView()}
    </div>
  `;
  const sceneSlot = app.querySelector('[data-scene="field"]');
  if (sceneSlot) mountFieldScene(sceneSlot, state);
  const eventSlot = app.querySelector('[data-scene="event"]');  // only one modal with a scene is ever visible
  if (eventSlot) mountEventScene(eventSlot, state);
  translateDom(app); // English mode: swap the visible Korean for English
}

function renderTitle() {
  const state = getState();
  return `
    <div class="app title-screen">
      <div class="lang-switch" role="group" aria-label="Language" data-keep-text>
        <button type="button" class="${getLang() === "ko" ? "active" : ""}" data-action="lang" data-value="ko">한국어</button>
        <button type="button" class="${getLang() === "en" ? "active" : ""}" data-action="lang" data-value="en">English</button>
      </div>
      <div class="title-logo">
        <small>SURVIVAL MANAGEMENT</small>
        <h1>더<br>어노말리</h1>
        <p>무너진 도시, 살아남은 사람들.<br>오늘의 선택이 내일의 공동체를 만듭니다.</p>
      </div>
      ${resumable ? `
        <section class="continue-card">
          <div><span class="eyebrow">SAVED GAME</span><b>${escapeHtml(resumable.faction)} · ${resumable.day}일차</b><small>생존자 ${resumable.members.length}명 · 식량 ${resumable.resources.food}</small></div>
          <button class="primary" type="button" data-action="continue">이어하기</button>
        </section>
      ` : ""}
      <form class="setup" id="start-form">
        <div class="field">
          <label for="faction">세력 이름</label>
          <input id="faction" name="faction" maxlength="12" value="${escapeHtml(state.faction)}" autocomplete="off">
        </div>
        <p class="leader-hint">리더십이 가장 높은 사람이 시작 리더입니다. 시작한 뒤에는 관리에서 바꿀 수 있습니다.</p>
        <div class="start-party">
          ${state.members.map((member) => `
            <div class="start-member ${member.leader ? "is-leader" : ""}">
              ${faceHtml(member)}
              <div class="start-copy">
                <small>${member.gender === "female" ? "여" : "남"} · ${member.age}세${member.leader ? " · 리더" : ""}</small>
                <b>${escapeHtml(member.name)}</b>
                <em>
                  <span class="identity">${traitNameButton(member)}${traitPanel(member)}</span>
                  ·
                  <span class="identity">${jobNameButton(member)}${jobPanel(member)}</span>
                </em>
              </div>
            </div>
          `).join("")}
        </div>
        <button class="secondary reroll" type="button" data-action="reroll-start">↻ 다시 뽑기</button>
        ${resumable && overwriteArmed ? `<p class="overwrite-warn">◆ 새로 시작하면 ${resumable.day}일차 저장이 지워집니다. 한 번 더 누르면 시작합니다.</p>` : ""}
        <button class="primary ${resumable && overwriteArmed ? "danger" : ""}" type="submit">${resumable ? (overwriteArmed ? "저장을 지우고 새로 시작" : "새 게임 시작") : "생존 시작"}</button>
      </form>
    </div>
  `;
}

app.addEventListener("submit", (event) => {
  if (event.target.id !== "start-form") return;
  event.preventDefault();
  // Starting over when a save exists takes a second press, so a stray tap can't wipe a run.
  if (resumable && !overwriteArmed) {
    overwriteArmed = true;
    render();
    return;
  }
  resumable = null;
  overwriteArmed = false;
  clearSave();
  const data = new FormData(event.target);
  startGame({
    faction: data.get("faction"),
    names: [],
  });
});

app.addEventListener("change", (event) => {
  if (event.target.dataset.action === "assign") {
    assignTask(event.target.dataset.id, event.target.value);
  }
  if (event.target.dataset.action === "expedition-leader") {
    setExpeditionLeader(event.target.value);
  }
  if (event.target.dataset.action === "equip") {
    equipMember(event.target.dataset.id, event.target.value);
  }
});

app.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const { action, id, tab, plan, value, choice, faction, item, direction, view } = target.dataset;
  const actions = {
    tab: () => setTab(tab),
    "auto-assign": autoAssign,
    "auto-equip": autoEquip,
    "reroll-start": rerollStartingMembers,
    "pass-day": () => { passDay(); window.scrollTo({ top: 0 }); },
    lang: () => { setLang(value); if (!getState().started) rerollStartingMembers(); else render(); },
    continue: () => { const save = resumable; resumable = null; overwriteArmed = false; loadState(save); window.scrollTo({ top: 0 }); },
    "ask-new-game": () => armNewGame(true),
    "cancel-new-game": () => armNewGame(false),
    "confirm-new-game": () => { clearTimeout(saveTimer); saveTimer = null; clearSave(); resumable = null; newGame(); window.scrollTo({ top: 0 }); },
    "auto-squad": autoSquad,
    "wait-expedition": () => { waitForExpedition(); window.scrollTo({ top: 0 }); },
    destination: () => selectDestination(id),
    ration: () => setRationPlan(plan),
    "risk-policy": () => setRiskPolicy(value),
    "recruit-policy": () => setRecruitPolicy(value),
    squad: () => toggleSquad(id),
    launch: launchExpedition,
    "finish-expedition": () => { finishExpedition(); window.scrollTo({ top: 0 }); },
    upgrade: () => upgradeFacility(id),
    "close-report": closeReport,
    "dismiss-guide": dismissGuide,
    "resolve-event": () => resolvePendingEvent(choice),
    "members-view": () => setMembersView(view),
    "ask-expel": () => askExpel(id),
    "cancel-expel": cancelExpel,
    "confirm-expel": confirmExpel,
    "ask-appoint": () => askAppointLeader(id),
    "cancel-appoint": cancelAppointLeader,
    "confirm-appoint": confirmAppointLeader,
    "open-base-view": () => openBaseView(view, faction),
    trade: () => tradeFaction(faction, item, direction),
    hire: () => hireMercenary(faction),
    "accept-recruit": acceptRecruit,
    "refuse-recruit": refuseRecruit,
    "battle-member": () => toggleBattleMember(id),
    "battle-tactic": () => setBattleTactic(value),
    "start-battle": () => startFactionBattle(faction),
    "close-combat-report": closeCombatReport,
    "close-event-result": closeEventResult,
  };
  actions[action]?.();
});

// Autosave: every state change once a run has started, batched so a burst of clicks writes once.
let resumable = readSave()?.started ? readSave() : null;
let overwriteArmed = false;
let saveTimer = null;
function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (getState().started) writeSave(snapshot());
}
subscribe(() => {
  if (!getState().started || saveTimer) return;
  saveTimer = setTimeout(flushSave, 250);
});
// Phones can kill a backgrounded tab without warning: write immediately when the page is hidden.
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSave(); });
window.addEventListener("pagehide", flushSave);

applyDocumentLang();
subscribe(render);
render();
// Native app only: if localStorage was wiped but Preferences still has the run, offer it on the title screen.
if (!resumable) readNativeSave().then((save) => { if (save?.started && !getState().started) { resumable = save; render(); } });
