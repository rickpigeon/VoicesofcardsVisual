import { GROUPS, groupOf } from "./places.mjs";

export const MODULE_ID = "card-atlas";
export const PATH = `modules/${MODULE_ID}`;
export const QUERY_NAME = `${MODULE_ID}.request`;
export const SOCKET_NAME = `module.${MODULE_ID}`;

export const THREAT_KEYS = ["minimal", "low", "medium", "high", "veryHigh"];
export const THREAT_DIE = { minimal: 6, low: 8, medium: 10, high: 12, veryHigh: 20 };
export const DIE_STEPS = [6, 8, 10, 12, 20];

export const ELEMENTS = {
  air: { icon: "ca-ic ca-ic-wind", color: "#9be7c4" },
  bolt: { icon: "ca-ic ca-ic-zap", color: "#ffe34d" },
  dark: { icon: "ca-ic ca-ic-moon", color: "#a77bff" },
  earth: { icon: "ca-ic ca-ic-mountain", color: "#d3a356" },
  fire: { icon: "ca-ic ca-ic-flame", color: "#ff7a2f" },
  ice: { icon: "ca-ic ca-ic-snowflake", color: "#8fe3ff" },
  light: { icon: "ca-ic ca-ic-sun", color: "#fff1a8" },
  poison: { icon: "ca-ic ca-ic-poison", color: "#d670a0" }
};
export const ELEMENT_KEYS = Object.keys(ELEMENTS);

export function elementLabel(key) {
  return ELEMENTS[key] ? loc(`Element.${key}`) : "";
}

const MANA_FIELDS = { elemento: "element", element: "element", lugar: "place", place: "place" };

export function fillManaText(template, { element = "", place = null } = {}) {
  const values = { element, place };
  return String(template ?? "").replace(/[{]([A-Za-z]+)[}]/g, (match, name) => {
    const field = MANA_FIELDS[name];
    if ( !field || values[field] === null ) return match;
    return String(values[field]);
  });
}

export function manaTemplate(config, element) {
  const pick = v => (typeof v === "string" ? v.trim() : "");
  return pick(config?.manaMessages?.[element]) || pick(config?.manaMessage) || loc("Chat.mana");
}

export function manaMessage(config, cell, place = null) {
  if ( !ELEMENTS[cell?.mana] ) return "";
  const own = typeof cell.manaText === "string" ? cell.manaText.trim() : "";
  return fillManaText(own || manaTemplate(config, cell.mana), { element: elementLabel(cell.mana), place });
}

const OPTION_ICONS = {
  "fa-star": "star", "fa-campground": "tent", "fa-flask": "flask", "fa-basket-shopping": "basket", "fa-sailboat": "sailboat",
  "fa-map-location-dot": "map-pinned", "fa-binoculars": "binoculars", "fa-compass-drafting": "compass-drawing", "fa-fire": "flame"
};

export function iconClass(value) {
  const icon = String(value ?? "").trim();
  if ( !icon ) return "ca-ic ca-ic-star";
  const known = icon.split(/\s+/).map(c => OPTION_ICONS[c]).find(Boolean);
  return known ? `ca-ic ca-ic-${known}` : icon;
}

export function labelButtons(root) {
  for ( const el of root.querySelectorAll("button[data-tooltip]:not([aria-label])") ) {
    if ( !el.textContent.trim() ) el.setAttribute("aria-label", el.dataset.tooltip);
  }
}

export const GM_ACTIONS = new Set(["travelRoll", "reroll", "reveal"]);
export const OPTION_ACTIONS = ["chat", "travelRoll", "reroll", "reveal", "macro"];

export function loc(key, data) {
  const text = game.i18n.localize(`CARDATLAS.${key}`);
  if ( !data ) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in data ? String(data[name]) : match));
}

export function txt(value) {
  if ( typeof value !== "string" ) return "";
  return value.startsWith("CARDATLAS.") ? game.i18n.localize(value) : value;
}

export function threatOrder(key) {
  const i = THREAT_KEYS.indexOf(key);
  return i < 0 ? 1 : i;
}

export function maxThreat(a, b) {
  if ( !a ) return b || null;
  if ( !b ) return a;
  return threatOrder(a) >= threatOrder(b) ? a : b;
}

export function stepDownDie(die, steps = 0) {
  const i = DIE_STEPS.indexOf(die);
  if ( i < 0 ) return die;
  return DIE_STEPS[Math.max(0, i - Math.max(0, steps))];
}

export function threatLabel(key) {
  return loc(`Threat.${THREAT_KEYS.includes(key) ? key : "low"}`);
}

export function confirmButtons() {
  return {
    yes: { label: loc("Common.yes"), icon: "ca-ic ca-ic-check" },
    no: { label: loc("Common.no"), icon: "ca-ic ca-ic-x" }
  };
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function terrainOptions(terrains, selected = "") {
  const by = new Map();
  for ( const t of terrains ) {
    const g = groupOf(t);
    if ( !by.has(g) ) by.set(g, []);
    by.get(g).push(t);
  }
  return [...GROUPS, "custom"].filter(g => by.has(g)).map(g => `<optgroup label="${esc(loc(`Group.${g}`))}">`
    + by.get(g).map(t => `<option value="${esc(t.id)}"${t.id === selected ? " selected" : ""}>${esc(txt(t.name))}</option>`).join("")
    + "</optgroup>").join("");
}

export function esc(value) {
  return foundry.utils.escapeHTML(String(value ?? ""));
}
