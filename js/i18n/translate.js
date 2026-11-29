import { EN } from "./en.js";

// The game runs in Korean internally (logic and saves compare Korean strings), so English is applied
// to what is on screen: after each render, every visible text node and label is swapped for its English.
const STORAGE_KEY = "the-anomaly:lang";
const HANGUL = /[가-힣]/;
let lang = "ko";
try {
  lang = globalThis.localStorage?.getItem(STORAGE_KEY) === "en" ? "en" : "ko";
} catch {
  lang = "ko";
}

export const getLang = () => lang;

export function setLang(next) {
  lang = next === "en" ? "en" : "ko";
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, lang);
  } catch {
    // preference just won't persist
  }
  applyDocumentLang();
}

export function applyDocumentLang() {
  document.documentElement.lang = lang;
  document.title = lang === "en" ? "The Anomaly" : "더 어노말리";
}

// Korean particle markers as written in templates, and the forms fixParticles may have turned them into.
const MARKERS = {
  "이(가)": "(?:이\\(가\\)|이|가)",
  "을(를)": "(?:을\\(를\\)|을|를)",
  "은(는)": "(?:은\\(는\\)|은|는)",
  "과(와)": "(?:과\\(와\\)|과|와)",
  "와(과)": "(?:와\\(과\\)|과|와)",
  "(으)로": "(?:\\(으\\)로|으로|로)",
};
const PARTICLE_GROUP = "((?:[은는이가을를과와]|으로|로)?)";
const TOKEN = /\{(\d+)\}|이\(가\)|을\(를\)|은\(는\)|과\(와\)|와\(과\)|\(으\)로/g;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Journal and report lines are rendered with a leading "· " or "◆ "; match keys without it.
const PREFIX = /^[·◆•]\s*/;
const normalize = (text) => text.trim().replace(/\s+/g, " ").replace(PREFIX, "");
const EXACT = new Map(Object.entries(EN).map(([key, value]) => [normalize(key), value]));
const hangulCount = (text) => (text.match(/[가-힣]/g) ?? []).length;

// Keys with {n} slots or particle markers become anchored patterns, most specific first.
// Patterns with almost no Korean of their own (e.g. "{0} {1}일") would split names wrongly; those cases fall
// through to the term and number rules below instead.
const TEMPLATES = [...EXACT.keys()]
  .filter((key) => (/\{\d+\}/.test(key) || /\(가\)|\(를\)|\(는\)|\(와\)|\(과\)|\(으\)로/.test(key)) && hangulCount(key.replace(TOKEN, "")) >= 2)
  .map((key) => {
    const en = EXACT.get(key);
    const used = new Set([...en.matchAll(/\{(\d+)\}/g)].map((match) => match[1]));
    let pattern = "";
    let last = 0;
    let previousSlotEnd = -1;
    const order = [];
    for (const match of key.matchAll(TOKEN)) {
      pattern += escapeRegex(key.slice(last, match.index));
      if (match[1] !== undefined) {
        // A slot glued to the previous slot and dropped in English is a bare particle, e.g. "{0}{1} 겁쟁이라".
        const particle = previousSlotEnd === match.index && !used.has(match[1]);
        pattern += particle ? PARTICLE_GROUP : "(.*?)";
        order.push(match[1]);
        previousSlotEnd = match.index + match[0].length;
      } else {
        pattern += MARKERS[match[0]];
      }
      last = match.index + match[0].length;
    }
    pattern += escapeRegex(key.slice(last));
    const literal = key.replace(TOKEN, "");
    return { re: new RegExp(`^${pattern}$`, "s"), order, en, korean: hangulCount(literal), literal: literal.length };
  })
  // The template that accounts for the most Korean wins when several match.
  .sort((a, b) => b.korean - a.korean || b.literal - a.literal);

// Plain terms (faction, item, injury, job names...) for leftovers, longest first.
const TERMS = [...EXACT.keys()]
  .filter((key) => !/\{\d+\}/.test(key) && key.length >= 2 && HANGUL.test(key) && !/[.!?]$/.test(key))
  .sort((a, b) => b.length - a.length);

// Numbers with Korean counters.
const UNITS = [
  [/^(\d+)일$/, "Day $1"],
  [/(\d+)일 차/g, "Day $1"],
  [/외 (\d+)/g, "+$1 more"],
  [/(\d+)일째/g, "day $1"],
  [/(\d+)일차/g, "day $1"],
  [/(\d+)일/g, "$1d"],
  [/(\d+)(?:명|마리)/g, "$1"],
  [/(\d+)세/g, "$1"],
];

// "John는" -> "John": English names don't take Korean particles.
const dropParticle = (text) => text.replace(/([A-Za-z0-9)\]'.])(?:은|는|이|가|을|를|과|와|으로|로|의)(?=$|[\s.,!?·:)(])/g, "$1");

const missing = new Set();
globalThis.__missingKo = missing; // for playtests: Korean that no rule covered

const memo = new Map();
function translateCore(text, depth) {
  if (!HANGUL.test(text)) return text;
  const memoKey = `${depth}|${text}`;
  if (memo.has(memoKey)) return memo.get(memoKey);
  const result = translateCoreUncached(text, depth);
  memo.set(memoKey, result);
  return result;
}

function translateCoreUncached(text, depth) {
  const key = normalize(text);
  if (EXACT.has(key)) return EXACT.get(key);
  if (depth < 5) {
    // Try every template that matches, in order of specificity, and keep the first that comes out fully English.
    // (Sentences with many Korean words can match several templates that split them differently.)
    let first = null;
    for (const template of TEMPLATES) {
      const match = key.match(template.re);
      if (!match) continue;
      const values = {};
      template.order.forEach((slot, index) => { values[slot] = match[index + 1] ?? ""; });
      const out = template.en.replace(/\{(\d+)\}/g, (_, slot) => translateValue(values[slot] ?? "", depth + 1));
      if (!HANGUL.test(out)) return out;
      first ??= out;
    }
    if (first !== null) {
      missing.add(text);
      return first;
    }
  }
  // Pieces: a trailing "(+2)" score, then " · " and ", " separated parts, each translated on its own.
  const scored = key.match(/^(.*\S)\s(\([+-]?\d+\))$/);
  if (scored && depth < 6) return `${translateCore(scored[1], depth + 1)} ${scored[2]}`;
  for (const separator of [" · ", ", "]) {
    if (key.includes(separator) && depth < 6) return key.split(separator).map((part) => translateValue(part, depth + 1)).join(separator);
  }
  let result = key;
  for (const [pattern, replacement] of UNITS) result = result.replace(pattern, replacement);
  for (const term of TERMS) if (result.includes(term)) result = result.split(term).join(EXACT.get(term));
  result = result.split(" ").map((word) => EXACT.get(word) ?? word).join(" ");
  result = dropParticle(result);
  if (!HANGUL.test(result)) return result;
  missing.add(text);
  return key; // better the whole Korean line than a half-translated one
}

// A slot value (may be a list; translateCore splits it if needed).
function translateValue(value, depth) {
  const lead = value.match(/^\s*[·◆]\s*/)?.[0] ? " · " : ""; // keep a " · " that joins this value to the text before it
  return lead + dropParticle(translateCore(value, depth)); // lists are split inside translateCore only if the whole doesn't match
}

const cache = new Map();
export function translate(text) {
  if (lang !== "en" || !HANGUL.test(text)) return text;
  if (cache.has(text)) return cache.get(text);
  const lead = text.match(/^\s*/)[0];
  const tail = text.match(/\s*$/)[0];
  const prefix = text.trim().match(PREFIX)?.[0] ?? "";
  const result = lead + prefix + translateCore(text.trim().replace(/\s+/g, " "), 0) + tail;
  cache.set(text, result);
  return result;
}

const ATTRIBUTES = ["aria-label", "alt", "placeholder", "title"];

export function translateDom(root) {
  if (lang !== "en") return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    if (HANGUL.test(node.nodeValue) && !node.parentElement?.closest("[data-keep-text]")) node.nodeValue = translate(node.nodeValue);
  });
  root.querySelectorAll(ATTRIBUTES.map((name) => `[${name}]`).join(",")).forEach((element) => {
    ATTRIBUTES.forEach((name) => {
      const value = element.getAttribute(name);
      if (value && HANGUL.test(value)) element.setAttribute(name, translate(value));
    });
  });
  // Inputs keep what the player typed; only the untouched Korean default is swapped.
  root.querySelectorAll("input").forEach((input) => {
    if (input.value in EN) input.value = EN[input.value];
  });
}
