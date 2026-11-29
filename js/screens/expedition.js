import { DESTINATIONS, getState } from "../core/state.js";
import { escapeHtml } from "../components/common.js";
import { expeditionBlockReason, getStat } from "../core/member-system.js";
import { soloExpeditionOk } from "../core/trait-system.js";

export function renderExpedition() {
  const state = getState();
  const destination = DESTINATIONS.find((item) => item.id === state.selectedDestination);
  const standardFood = destination.days * state.squad.length;
  const generousFood = Math.ceil(standardFood * 1.5);
  const packedFood = state.rationPlan === "generous" ? generousFood : standardFood;
  const carryCapacity = state.squad.length * (2 + destination.days);
  const alreadyDeparted = state.expeditionsToday >= 1;
  const safeReady = state.riskPolicy !== "safe" || state.rationPlan === "generous";
  const squadMembers = state.squad.map((id) => state.members.find((member) => member.id === id)).filter(Boolean);
  const partyReady = state.squad.length >= 2 || soloExpeditionOk(squadMembers);
  const squadLeader = state.members.find((member) => member.id === state.expeditionLeaderId && state.squad.includes(member.id));
  const routeLeader = squadLeader ?? state.members.find((member) => member.leader);
  const riskyBlocked = routeLeader?.trait === "겁쟁이";
  const safeBlocked = routeLeader?.trait === "낙천";
  const shortFood = Math.max(0, packedFood - state.resources.food);
  const hungry = state.resources.food < standardFood;
  const away = state.expedition?.status === "away" ? state.expedition : null;
  const daysLeft = away ? Math.max(0, away.returnDay - state.day) : 0;
  const canLaunch = partyReady
    && state.expeditionLeaderId
    && !alreadyDeparted
    && !away
    && safeReady;
  const launchBlock = away ? `${away.destination.name} 원정대가 ${daysLeft}일 뒤 돌아옵니다. 한 번에 한 원정대만 보낼 수 있습니다.`
    : alreadyDeparted ? ""
    : !state.squad.length ? "원정대원을 2명 이상 고르거나 추천 편성을 누르세요."
    : !partyReady ? "원정대가 2명 이상이어야 합니다. 혼자 갈 수 있는 건 외톨이 성격뿐입니다."
    : !state.expeditionLeaderId ? "원정대 리더를 정하세요."
    : !safeReady ? "안전 우선 규율은 넉넉한 배급을 골라야 합니다."
    : "";
  return `
    <main class="screen">
      <div class="screen-title">
        <div><p>OUTSIDE / ROUTE</p><h1>원정 준비</h1></div>
        <p>하루 1회 · 외톨이 1명 또는 2~5명</p>
      </div>

      ${away ? `
        <section class="panel away-panel">
          <div class="panel-head"><div><span class="eyebrow">ON EXPEDITION</span><h2>${escapeHtml(away.destination.name)} 원정 중</h2></div><span class="badge">${daysLeft}일 뒤 귀환</span></div>
          <div class="panel-body">
            <p class="save-note">${away.members.map((id) => escapeHtml(state.members.find((member) => member.id === id)?.name ?? "")).join(", ")} · ${away.departDay}일 출발 → ${away.returnDay}일 귀환 예정. 결과는 돌아오는 날 알 수 있습니다.</p>
          </div>
        </section>
      ` : ""}
      <section class="panel">
        <div class="panel-head"><div><span class="eyebrow">DESTINATION</span><h2>목적지 선택</h2></div></div>
        <div class="panel-body destination-grid">
          ${DESTINATIONS.map((item) => `
            <button class="destination ${item.id === state.selectedDestination ? "selected" : ""}" data-action="destination" data-id="${item.id}">
              <b>${item.name}</b>
              <span>위험 ${"◆".repeat(item.danger)} · ${item.days}일</span>
              <small>${item.reward}</small>
            </button>
          `).join("")}
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><span class="eyebrow">SQUAD</span><h2>원정대 편성 ${state.squad.length}/5</h2><small class="panel-sub">적재 ${carryCapacity}</small></div><button class="recommend" data-action="auto-squad" ${alreadyDeparted ? "disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>추천 편성</button></div>
        <div class="panel-body squad-picks">
          ${state.members.map((member) => {
            const blocked = member.task === "원정" ? "원정 중" : expeditionBlockReason(member);
            return `
            <button class="squad-pick ${state.squad.includes(member.id) ? "selected" : ""} ${blocked ? "blocked" : ""}" data-action="squad" data-id="${member.id}" ${blocked ? "disabled" : ""}>
              <div><b>${escapeHtml(member.name)}</b><small>${blocked ? escapeHtml(blocked) : `전투 ${getStat(member, "combat")} · 정찰 ${getStat(member, "scouting")}`}</small></div>
              <span class="check">✓</span>
            </button>
          `}).join("")}
          ${soloExpeditionOk(squadMembers) ? `<p class="policy-title">외톨이는 혼자 출발할 수 있습니다.</p>` : ""}
          ${state.squad.length ? `
            <label class="leader-select">
              <span>원정대 리더</span>
              <select data-action="expedition-leader">
                ${state.squad.map((id) => {
                  const member = state.members.find((item) => item.id === id);
                  return `<option value="${id}" ${state.expeditionLeaderId === id ? "selected" : ""}>${escapeHtml(member.name)} · 리더십 ${getStat(member, "leadership")} / 전투 ${getStat(member, "combat")}</option>`;
                }).join("")}
              </select>
            </label>
          ` : ""}
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><span class="eyebrow">ORDERS</span><h2>원정 규율</h2></div></div>
        <div class="panel-body">
          <p class="policy-title">행동 규율</p>
          <div class="policy-grid three">
            ${policyButton("risk-policy", "safe", "안전 우선", safeBlocked ? `${escapeHtml(routeLeader.name)}${particle(routeLeader.name, "은", "는")} 낙천이라 고를 수 없습니다` : "생존 우선 · 보상 감소", state.riskPolicy, safeBlocked)}
            ${policyButton("risk-policy", "risky", "위험 감수", riskyBlocked ? `${escapeHtml(routeLeader.name)}${particle(routeLeader.name, "은", "는")} 겁쟁이라 고를 수 없습니다` : "보상 증가 · 사망 위험", state.riskPolicy, riskyBlocked)}
            ${policyButton("risk-policy", "leader", "리더 판단", "리더십·전투로 자동 결정", state.riskPolicy)}
          </div>
          <p class="policy-title">구성원 영입</p>
          <div class="policy-grid">
            ${policyButton("recruit-policy", "active", "적극적", "타 세력 회유 가능", state.recruitPolicy)}
            ${policyButton("recruit-policy", "normal", "중간", "균형 잡힌 접촉", state.recruitPolicy)}
            ${policyButton("recruit-policy", "passive", "소극적", "무소속만 제한 접촉", state.recruitPolicy)}
            ${policyButton("recruit-policy", "leader", "리더 판단", "리더십으로 자동 결정", state.recruitPolicy)}
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head"><div><span class="eyebrow">SUPPLIES</span><h2>휴대 식량</h2></div></div>
        <div class="panel-body ration-grid">
          <button class="ration ${state.rationPlan === "standard" ? "selected" : ""}" data-action="ration" data-plan="standard">
            <b>기본 배급 · ${standardFood}</b><small>위험 경로만 선택 가능</small>
          </button>
          <button class="ration ${state.rationPlan === "generous" ? "selected" : ""}" data-action="ration" data-plan="generous">
            <b>넉넉한 배급 · ${generousFood}</b><small>안전 경로 선택 가능</small>
          </button>
        </div>
      </section>

      <div class="alert ${!shortFood && !alreadyDeparted ? "good" : ""}">
        <span>◆</span><div><strong>${destination.name} · 왕복 ${destination.days}일</strong><br>
        ${alreadyDeparted
          ? "오늘은 이미 원정대를 꾸렸습니다. 하루를 보내야 다시 출발할 수 있습니다."
          : !safeReady
            ? "안전 우선 규율은 넉넉한 배급을 선택해야 합니다."
          : !shortFood
            ? `식량 ${packedFood} · 최대 적재량 ${carryCapacity}. 멀고 인원이 많을수록 더 많이 운반합니다.`
            : hungry
              ? `식량이 ${shortFood} 부족합니다. 남은 식량 ${state.resources.food}만 들고 굶주린 채 출발합니다. 전투력과 운반량이 떨어지고 부상·사망 위험이 커지며, 돌아오면 체력과 무드가 떨어집니다.`
              : `넉넉한 배급에 식량이 ${shortFood} 모자라 기본 배급 수준인 ${state.resources.food}만 챙깁니다. 안전 경로는 탈 수 없습니다.`}</div>
      </div>
      <div class="cta-bar">
      ${launchBlock ? `<p class="launch-block">◆ ${launchBlock}</p>` : ""}
      <button class="primary ${hungry && !alreadyDeparted ? "danger" : ""}" data-action="launch" ${canLaunch ? "" : "disabled"}>${alreadyDeparted ? "오늘 원정 완료" : hungry ? "굶주린 채 출발 (위험)" : "원정 출발"}</button>
      </div>
    </main>
  `;
}

function particle(name, withBatchim, withoutBatchim) {
  const code = name.charCodeAt(name.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return withoutBatchim;
  return (code - 0xac00) % 28 ? withBatchim : withoutBatchim;
}

function policyButton(action, value, title, description, selectedValue, blocked = false) {
  return `
    <button class="policy ${selectedValue === value ? "selected" : ""} ${blocked ? "blocked" : ""}" data-action="${action}" data-value="${value}">
      <b>${title}</b><small>${description}</small>
    </button>
  `;
}
