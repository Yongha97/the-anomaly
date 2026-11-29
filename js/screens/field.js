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
        ${briefingHtml(state)}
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
        <div class="panel-head"><div><span class="eyebrow">SURVIVORS</span><h2>현장 인원</h2></div><button class="recommend" data-action="auto-assign"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>추천 배치</button></div>
        <div class="panel-body member-list">${state.members.map((member) => memberCard(member)).join("")}</div>
      </section>

      <div class="cta-bar">${awayButton(state) ?? `<button class="primary" data-action="pass-day">하루 보내기</button>`}</div>
    </main>
  `;
}

const TONE_ORDER = { bad: 0, warn: 1, good: 2, info: 3 };
const byTone = (a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone];

// Field briefing: last night in one line, what needs attention (each with what to do about it),
// and the latest news. Night and hunger entries live only in the first two parts, so nothing repeats.
function briefing(state) {
  const recent = (day) => day >= state.day - 1;
  const home = state.members.filter((member) => member.task !== "원정");
  const assigned = (task) => home.some((member) => member.task === task);
  const clinic = state.facilities.find((item) => item.id === "clinic")?.level ?? 0;
  const alerts = [];

  const hungry = state.members.filter((member) => member.hungerDays > 0);
  const foodDays = home.length ? Math.floor(state.resources.food / home.length) : Infinity;
  if (hungry.length) {
    alerts.push({ tone: "bad", text: `굶주림 · ${hungry.map((member) => `${member.name} ${member.hungerDays}일째`).join(", ")}`, hint: "농사 배치를 늘리거나 원정으로 식량을 구하세요. 굶을수록 체력이 크게 깎입니다." });
  } else if (foodDays < 3) {
    alerts.push({ tone: foodDays < 1 ? "bad" : "warn", text: foodDays < 1 ? `식량이 떨어졌습니다 · 남은 식량 ${state.resources.food}` : `식량 ${foodDays}일치 남음 · 남은 식량 ${state.resources.food}`, hint: "농사 배치를 늘리거나 원정으로 식량을 구하세요." });
  }

  const injured = state.members.filter((member) => member.injuries?.length);
  if (injured.length) {
    const worst = (member) => member.injuries.reduce((a, b) => (b.daysRemaining > a.daysRemaining ? b : a));
    const list = injured.map((member) => {
      const injury = worst(member);
      const more = member.injuries.length > 1 ? ` 외 ${member.injuries.length - 1}` : "";
      return `${member.name} ${injury.name} ${Math.max(1, Math.ceil(injury.daysRemaining ?? 0))}일${more}`;
    });
    const hint = clinic < 1 ? "의무실이 없어 치료가 멈춰 있습니다. 관리에서 의무실을 지으세요."
      : !assigned("의학") ? "의학 담당이 없어 치료가 멈춰 있습니다. 의학에 배치하세요."
      : "치료가 진행 중입니다. 요리 담당이 있으면 회복이 빨라집니다.";
    alerts.push({ tone: clinic < 1 || !assigned("의학") ? "bad" : "warn", text: `부상 ${injured.length}명 · ${list.join(", ")}`, hint });
  }

  const burnout = state.members.filter((member) => member.burnoutDays > 0);
  if (burnout.length) alerts.push({ tone: "bad", text: `번아웃 · ${burnout.map((member) => `${member.name} ${member.burnoutDays}일`).join(", ")}`, hint: "자동으로 휴식에 들어갑니다. 좋은 대화와 식사가 회복을 돕습니다." });
  if (state.members.length && state.morale < 45) alerts.push({ tone: state.morale < 25 ? "bad" : "warn", text: `사기 ${state.morale} · 공동체가 흔들리고 있습니다`, hint: "다툼과 이탈이 늘어납니다. 요리와 휴식으로 무드를 올리세요." });
  Object.values(state.factions)
    .filter((faction) => faction.retaliationDays > 0)
    .forEach((faction) => alerts.push({ tone: "bad", text: `${faction.name} 보복 중 · ${faction.retaliationDays}일 남음`, hint: "밤 습격이 잦아집니다. 경계를 늘리세요." }));
  const away = state.expedition?.status === "away" ? state.expedition : null;
  if (away) {
    const daysLeft = Math.max(0, away.returnDay - state.day);
    alerts.push(home.length
      ? { tone: "info", text: `${away.destination.name} 원정 중 · ${daysLeft}일 뒤 귀환`, hint: `${away.members.length}명이 나가 있어 거점 일손이 줄었습니다.` }
      : { tone: "warn", text: `거점이 비어 있습니다 · ${away.destination.name} 원정대 ${daysLeft}일 뒤 귀환`, hint: "밤에 무언가 오면 막을 사람이 없어 물자를 털릴 수 있습니다." });
  }
  if (home.length >= 2 && !assigned("경계")) alerts.push({ tone: "warn", text: "경계 담당이 없습니다", hint: "밤 습격을 만날 확률이 크게 오르고, 강도를 놓치기 쉽습니다." });

  // Latest news from the journal (night and hunger are already covered above).
  const news = state.logs
    .filter((log) => recent(log.day) && (log.type === "bad" || log.type === "good") && !log.kind)
    .slice(0, 4)
    .map((log) => ({ tone: log.type, text: log.text }));
  // Mood swings that hit several people at once; one-on-one chats are left to the roster.
  const moodHits = {};
  state.members.forEach((member) => (member.moodNotes ?? [])
    .filter((note) => recent(note.day) && note.amount < 0 && !note.reason.includes("대화") && note.reason !== "굶주림")
    .forEach((note) => { moodHits[note.reason] = (moodHits[note.reason] ?? 0) + 1; }));
  Object.entries(moodHits)
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .forEach(([reason, count]) => news.push({ tone: "warn", text: `${reason} · ${count}명의 무드가 떨어졌습니다` }));

  return {
    night: state.lastNight ? { tone: state.lastNight.type === "good" ? "good" : "bad", text: state.lastNight.text } : null,
    alerts: alerts.sort(byTone).slice(0, 5),
    news: news.sort(byTone).slice(0, 5),
  };
}

function awayButton(state) {
  const away = state.expedition?.status === "away" ? state.expedition : null;
  if (!away || state.members.some((member) => member.task !== "원정")) return null;
  const daysLeft = Math.max(1, away.returnDay - state.day);
  return `<button class="primary" data-action="wait-expedition">원정대 귀환까지 기다리기 · ${daysLeft}일</button>`;
}

function briefingHtml(state) {
  const { night, alerts, news } = briefing(state);
  const row = ({ tone, text, hint }) => `<li class="${tone}"><span>${escapeHtml(text)}</span>${hint ? `<small>${escapeHtml(hint)}</small>` : ""}</li>`;
  return `
    <div class="briefing">
      <div class="briefing-head"><span class="eyebrow">SITUATION</span><b>현장 요약</b>${alerts.length ? `<em class="alert-count">주의 ${alerts.length}</em>` : ""}</div>
      ${night ? `<p class="brief-night ${night.tone}"><b>지난밤</b>${escapeHtml(night.text)}</p>` : ""}
      ${alerts.length ? `<h3 class="brief-title">주의</h3><ul>${alerts.map(row).join("")}</ul>` : `<p class="brief-calm">지금 급한 문제는 없습니다.</p>`}
      ${news.length ? `<h3 class="brief-title">최근 소식</h3><ul>${news.map(row).join("")}</ul>` : ""}
    </div>
  `;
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
