import { getState } from "../core/state.js";
import { escapeHtml, memberCard } from "../components/common.js";

export function renderField() {
  const state = getState();
  const assigned = (task) => state.members.filter((member) => member.task === task).length;
  const guide = getGuide(state);

  return `
    <main class="screen">
      <div class="screen-title">
        <div><p>FIELD / SHELTER 09</p><h1>거점 현장</h1></div>
        <p>${state.members.length} / ${2 + state.facilities.find((item) => item.id === "barracks").level * 2}명</p>
      </div>

      ${!state.guideDismissed ? `
        <section class="guide-card">
          <div><span class="eyebrow">SURVIVAL GUIDE</span><b>${guide.title}</b><small>${guide.text}</small></div>
          <button class="icon-btn" data-action="dismiss-guide" aria-label="가이드 닫기">×</button>
        </section>
      ` : ""}

      <section class="panel">
        <div class="scene">
          <div class="scene-3d" data-scene="field"><div class="scene-labels"></div></div>
          <div class="scene-info"><span class="badge">거점 안정</span><span class="badge">소음 낮음</span></div>
        </div>
        <div class="briefing">
          <div class="briefing-head"><span class="eyebrow">SITUATION</span><b>현장 요약</b></div>
          <ul>
            ${briefing(state).map(({ tone, text }) => `<li class="${tone}">${escapeHtml(text)}</li>`).join("")}
          </ul>
          <small>경계의 전투·정찰이 높을수록 안전한 밤을 보낼 수 있습니다.</small>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><span class="eyebrow">TODAY'S OPERATION</span><h2>오늘의 임무</h2></div></div>
        <div class="panel-body">
          <div class="quick-grid">
            <div class="quick"><span>농사</span><b>${assigned("농사")}</b><em>식량 생산</em></div>
            <div class="quick"><span>경계</span><b>${assigned("경계")}</b><em>야간 방어</em></div>
            <div class="quick"><span>제작</span><b>${assigned("제작")}</b><em>물자 생산</em></div>
            <div class="quick"><span>휴식</span><b>${assigned("휴식")}</b><em>피로 회복</em></div>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><span class="eyebrow">SURVIVORS</span><h2>현장 인원</h2></div><button class="secondary" data-action="auto-assign">추천 배치</button></div>
        <div class="panel-body member-list">${state.members.map((member) => memberCard(member)).join("")}</div>
      </section>

      <button class="primary" data-action="pass-day">하루 보내기</button>
    </main>
  `;
}

const TONE_ORDER = { bad: 0, warn: 1, good: 2, info: 3 };

// The most important things to know right now: what just happened, who is hurting, and what is running out.
function briefing(state) {
  const recent = (day) => day >= state.day - 1;
  const items = [];
  if (state.lastNight) items.push({ tone: state.lastNight.type === "good" ? "good" : "bad", text: `지난밤 · ${state.lastNight.text}` });

  state.logs
    .filter((log) => recent(log.day) && (log.type === "bad" || log.type === "good") && log.text !== state.lastNight?.text)
    .slice(0, 4)
    .forEach((log) => items.push({ tone: log.type, text: log.text }));

  // Group recent mood drops by cause: "○○ 사망 · 3명 무드 하락".
  const moodHits = {};
  state.members.forEach((member) => (member.moodNotes ?? [])
    .filter((note) => recent(note.day) && note.amount < 0)
    .forEach((note) => { moodHits[note.reason] = (moodHits[note.reason] ?? 0) + 1; }));
  Object.entries(moodHits)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .forEach(([reason, count]) => items.push({ tone: count >= 2 ? "bad" : "warn", text: `${reason} · ${count}명 무드 하락` }));

  const injured = state.members.filter((member) => member.injuries?.length);
  if (injured.length) {
    const list = injured.map((member) => `${member.name}(${member.injuries.map((injury) => `${injury.name} ${Math.ceil(injury.daysRemaining ?? 0)}일`).join(", ")})`);
    items.push({ tone: "warn", text: `부상 치료 중 · ${list.join(", ")}` });
  }
  const hungry = state.members.filter((member) => member.hungerDays > 0);
  if (hungry.length) items.push({ tone: "bad", text: `굶주림 · ${hungry.map((member) => `${member.name} ${member.hungerDays}일째`).join(", ")}. 식량을 확보하세요` });
  const burnout = state.members.filter((member) => member.burnoutDays > 0);
  if (burnout.length) items.push({ tone: "bad", text: `번아웃 · ${burnout.map((member) => member.name).join(", ")} 휴식 필요` });
  if (state.members.length && state.morale < 45) items.push({ tone: "warn", text: `사기 저하 · 사기 ${state.morale}, 다툼과 이탈 위험이 커집니다` });
  const home = state.members.filter((member) => member.task !== "원정").length;
  const foodDays = home ? Math.floor(state.resources.food / home) : Infinity;
  if (foodDays < 3) items.push({ tone: foodDays < 1 ? "bad" : "warn", text: `식량 ${state.resources.food} · ${foodDays}일치 남음` });
  Object.values(state.factions)
    .filter((faction) => faction.retaliationDays > 0)
    .forEach((faction) => items.push({ tone: "bad", text: `${faction.name} 보복 중 · ${faction.retaliationDays}일간 밤 습격 주의` }));

  if (!items.length) return [{ tone: "info", text: "특별한 문제 없이 하루를 시작합니다." }];
  return items
    .map((item, index) => ({ ...item, index }))
    .sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || a.index - b.index)
    .slice(0, 8);
}

function getGuide(state) {
  const burnout = state.members.find((member) => member.burnoutDays > 0);
  if (burnout) return { title: "번아웃 발생", text: `${burnout.name}은(는) 휴식과 긍정적인 대화가 필요합니다.` };
  const injured = state.members.find((member) => member.injuries?.length);
  if (injured) return { title: "부상자 치료", text: "의무실을 1단계로 강화하고 의학 담당자를 배치하세요." };
  const tired = state.members.find((member) => member.fatigue >= 75);
  if (tired) return { title: "피로 위험", text: `${tired.name}의 작업 효율이 감소했습니다. 휴식을 배치하세요.` };
  if (state.resources.food < state.members.length * 3) return { title: "식량 부족", text: "보유 식량이 3일치 미만입니다. 농사 담당자를 배치하세요." };
  return { title: "첫날 가이드", text: "능력에 맞춰 임무를 배치하고 피로와 무드를 확인한 뒤 하루를 보내세요." };
}
