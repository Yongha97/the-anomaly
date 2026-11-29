import { getState, jobModLines, STAT_KEYS, TASKS } from "../core/state.js";
import { fatigueLabel, moodLabel } from "../core/member-system.js";
import { TRAIT_EFFECTS } from "../core/trait-system.js";
import { itemIconUrl, portraitUrl } from "../three/portrait.js";

export const itemIcon = (id, extraClass = "") => `<img class="item-icon ${extraClass}" src="${itemIconUrl(id)}" alt="">`;

// Resolve "이(가)"-style particle markers against the syllable before them (받침 or not).
const PARTICLES = { "이(가)": ["이", "가"], "을(를)": ["을", "를"], "은(는)": ["은", "는"], "과(와)": ["과", "와"], "와(과)": ["과", "와"] };
const finalConsonant = (syllable) => (syllable.charCodeAt(0) - 0xac00) % 28; // 0 = no 받침, 8 = ㄹ
export const fixParticles = (text) => String(text)
  .replace(/([가-힣])(이\(가\)|을\(를\)|은\(는\)|과\(와\)|와\(과\))/g, (_, syllable, marker) => syllable + PARTICLES[marker][finalConsonant(syllable) ? 0 : 1])
  .replace(/([가-힣])\(으\)로/g, (_, syllable) => syllable + ([0, 8].includes(finalConsonant(syllable)) ? "로" : "으로"));

export const escapeHtml = (value = "") => fixParticles(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

export function faceHtml(member, extraClass = "") {
  return `
    <div class="pixel-face face-3d ${extraClass}">
      <img src="${portraitUrl(member.appearance, member.equipment?.armor)}" alt="${escapeHtml(member.name)} 얼굴">
    </div>
  `;
}

export function topBar() {
  const state = getState();
  const resourceItems = [
    ["food", state.resources.food, "식량"],
    ["material", state.resources.material, "자재"],
    ["medicine", state.resources.medicine, "의약품"],
    ["ammo", state.resources.ammo, "탄약"],
    ["silver", state.resources.silver, "은"],
  ];
  return `
    <header class="topbar">
      <div class="status-line">
        <div class="day"><strong>${state.day}일</strong><span>${escapeHtml(state.faction)}</span></div>
      </div>
      <div class="resources">
        ${resourceItems.map(([key, value, label]) => `
          <div class="resource ${key}">
            <i aria-hidden="true"></i>
            <b>${label}</b>
            <span>${value}</span>
          </div>
        `).join("")}
      </div>
      <div class="weather"><span>10월 27일 · 흐림 · 11°C</span><span>사기 <b>${state.morale}</b></span></div>
    </header>
  `;
}

export function bottomNav() {
  const active = getState().activeTab;
  const tabs = [
    ["field", "현장", '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'],
    ["members", "생존자", '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.8.7 3 2.5 3 5.2"/>'],
    ["expedition", "원정", '<path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20z"/><path d="M9 4v13.5M15 6.5V20"/>'],
    ["base", "관리", '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.4 2.4-2.6-.6-.6-2.6z"/>'],
  ];
  return `
    <nav class="bottom-nav" aria-label="주요 화면">
      ${tabs.map(([id, label, icon]) => `
        <button class="nav-btn ${active === id ? "active" : ""}" data-action="tab" data-tab="${id}" ${active === id ? 'aria-current="page"' : ""}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>${label}
        </button>
      `).join("")}
    </nav>
  `;
}

export function memberCard(member, editable = true, withStats = !editable) {
  const away = member.task === "원정";
  const statusText = [
    member.burnoutDays > 0 ? `번아웃 ${member.burnoutDays}일` : "",
    member.injuries?.map((injury) => `${injury.name} ${injury.daysRemaining}일`).join(", "),
    member.rehabDays > 0 ? `재활 ${member.rehabDays}일` : "",
  ].filter(Boolean).join(" · ");
  return `
    <article class="member ${member.leader ? "leader" : ""}">
      <div class="portrait">${faceHtml(member)}</div>
      <div>
        <div class="member-name">${escapeHtml(member.name)}${member.leader ? "<small>리더</small>" : ""}</div>
        <div class="identity-set">
          <div class="member-meta">${member.gender === "female" ? "여" : "남"} · ${member.age}세 · ${editable ? escapeHtml(member.trait) : `<span class="identity trait-identity">${traitNameButton(member)}</span>`} · ${editable ? escapeHtml(member.background) : `<span class="identity job-identity">${jobNameButton(member)}</span>`}${member.membership === "mercenary" ? ` · 용병 ${member.contract.daysRemaining}일` : ""}</div>
          ${editable ? "" : `${traitPanel(member)}${jobPanel(member)}`}
        </div>
        <div class="status-bars">
          ${statusBar("체력", member.hp, `${member.hp}`)}
          ${statusBar("피로", member.fatigue, fatigueLabel(member.fatigue), "fatigue")}
          ${statusBar("무드", member.mood, moodLabel(member.mood), "mood")}
        </div>
        ${statusText ? `<div class="condition-line">${escapeHtml(statusText)}</div>` : ""}
        ${withStats ? statStrip(member) : ""}
      </div>
      ${editable ? `
        <select class="task-select" data-action="assign" data-id="${member.id}" ${away || member.burnoutDays > 0 ? "disabled" : ""} aria-label="${escapeHtml(member.name)} 임무">
          ${TASKS.map((task) => `<option ${member.task === task ? "selected" : ""}>${task}</option>`).join("")}
          ${away ? '<option selected>원정</option>' : ""}
        </select>
      ` : `<span class="badge">${escapeHtml(member.task)}</span>`}
    </article>
  `;
}

export function statStrip(member) {
  return `
    <div class="stat-strip">
      ${STAT_KEYS.map(({ key, label }) => `<div class="stat"><span>${label}</span><b>${member.stats[key]}</b></div>`).join("")}
    </div>
  `;
}

export function traitNameButton(member) {
  return `<button type="button" class="trait-name" aria-describedby="trait-${member.id}">${escapeHtml(member.trait)}</button>`;
}

export function jobNameButton(member) {
  return `<button type="button" class="trait-name" aria-describedby="job-${member.id}">${escapeHtml(member.background)}</button>`;
}

export function traitPanel(member) {
  const lines = TRAIT_EFFECTS[member.trait] ?? ["드러난 특성이 없습니다."];
  return `
    <div class="trait-pop" id="trait-${member.id}" role="tooltip">
      <b>${escapeHtml(member.trait)}</b>
      ${lines.map((line) => `<small>${escapeHtml(line)}</small>`).join("")}
    </div>
  `;
}

export function jobPanel(member) {
  const lines = jobModLines(member.background);
  return `
    <div class="trait-pop job-pop" id="job-${member.id}" role="tooltip">
      <b>${escapeHtml(member.background)}</b>
      ${lines.map((line) => `<small>${escapeHtml(line)}</small>`).join("")}
    </div>
  `;
}

function statusBar(label, value, text, className = "") {
  return `
    <div class="status-row ${className}">
      <span>${label}</span>
      <div class="bar"><i style="width:${Math.max(0, Math.min(100, value))}%"></i></div>
      <b>${text}</b>
    </div>
  `;
}

export function reportModal() {
  const report = getState().report;
  if (!report) return "";
  const labels = { food: "식량", material: "자재", medicine: "의약품", silver: "은", morale: "사기" };
  const changes = Object.entries(report.deltas).filter(([, value]) => value !== 0);
  return `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="하루 보고서">
      <section class="modal">
        <div class="modal-head">
          <span class="eyebrow">DAILY REPORT</span>
          <h2>${report.day}일 차 보고서</h2>
          ${report.headline ? `<p class="report-headline ${report.headline.tone}">${escapeHtml(report.headline.text)}</p>` : ""}
        </div>
        <div class="modal-body">
          ${changes.length ? `
            <div class="report-delta">
              ${changes.map(([key, value]) => `
                <div class="delta"><span>${labels[key]}</span><b class="${value < 0 ? "minus" : ""}">${value > 0 ? "+" : ""}${value}</b></div>
              `).join("")}
            </div>
          ` : `<p class="report-still">자원 변화 없음</p>`}
          ${(report.sections ?? [{ title: "", lines: report.notes ?? [] }]).map((section) => `
            <section class="report-section ${section.tone ?? ""}">
              ${section.title ? `<h3 class="brief-title">${section.title}</h3>` : ""}
              <ul>${section.lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
            </section>
          `).join("")}
        </div>
        <div class="modal-actions"><button class="primary" data-action="close-report">확인하고 계속</button></div>
      </section>
    </div>
  `;
}

export function toastView() {
  const message = getState().toast;
  return message ? `<div class="toast" role="status">${escapeHtml(message)}</div>` : "";
}
