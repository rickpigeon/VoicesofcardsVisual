import { ELEMENT_KEYS } from "./constants.mjs";

const THREATS = ["minimal", "low", "medium", "high", "veryHigh"];
const THREAT_DICE = { minimal: 6, low: 8, medium: 10, high: 12, veryHigh: 20 };
const DICE = [6, 8, 10, 12, 20];
export const ROLL_BY = ["auto", "gm", "players"];
export const PARTY_TOKENS = ["party", "banner", "caravan", "ship", "airship", "compass", "custom"];
export const PARTY_FRAMES = ["ring", "none"];

export function defaultConfig() {
  return {
    revealRadius: 1,
    diagonal: false,
    movesPerDay: 3,
    rollBy: "auto",
    lookfar: false,
    lockOnDanger: true,
    veteran: false,
    veteranBy: "",
    playersVeteran: true,
    treasureHunter: 0,
    practical: 0,
    messageMode: "public",
    dangerTable: "",
    discoveryTable: "",
    tilt: 18,
    partyToken: "party",
    partyImg: "",
    partyFrame: "ring",
    partyColor: "#d8b25e",
    partyScale: 100,
    partyLabel: "",
    manaChat: true,
    manaMessage: "",
    manaMessages: {},
    backImg: "",
    follow: true
  };
}

export function normalizeConfig(raw = {}) {
  const c = { ...defaultConfig(), ...raw };
  if ( !ROLL_BY.includes(raw.rollBy) ) c.rollBy = raw.autoRoll === false ? "gm" : "auto";
  delete c.autoRoll;
  if ( !PARTY_TOKENS.includes(raw.partyToken) ) c.partyToken = raw.partyImg ? "custom" : "party";
  if ( !PARTY_FRAMES.includes(c.partyFrame) ) c.partyFrame = "ring";
  const scale = Math.round(Number(c.partyScale));
  c.partyScale = Number.isFinite(scale) ? Math.min(200, Math.max(50, scale)) : 100;
  c.lookfar = !!c.lookfar;
  c.veteran = !!c.veteran;
  c.veteranBy = c.veteran && typeof c.veteranBy === "string" ? c.veteranBy : "";
  c.playersVeteran = c.playersVeteran !== false;
  c.manaChat = c.manaChat !== false;
  c.manaMessage = cleanText(c.manaMessage);
  const byElement = raw.manaMessages && typeof raw.manaMessages === "object" ? raw.manaMessages : {};
  c.manaMessages = {};
  for ( const k of ELEMENT_KEYS ) {
    const text = cleanText(byElement[k]);
    if ( text ) c.manaMessages[k] = text;
  }
  return c;
}

export const MANA_TEXT_MAX = 600;

function cleanText(value) {
  return typeof value === "string" ? value.trim().slice(0, MANA_TEXT_MAX) : "";
}

export function travelDie(config, threat) {
  const baseDie = THREAT_DICE[threat] ?? 8;
  const die = config?.veteran ? DICE[Math.max(0, DICE.indexOf(baseDie) - 1)] : baseDie;
  return { baseDie, die };
}

export function travelOutcome(config, total, { variant = false } = {}) {
  const hunter = Math.max(0, Math.min(2, Number(config?.treasureHunter) || 0));
  const discoveryMax = variant ? 3 : 1 + hunter;
  const outcome = total >= 6 ? "danger" : (total <= discoveryMax ? "discovery" : "calm");
  return { outcome, discoveryMax };
}

export function defaultTravel() {
  return { day: 1, steps: 0, dayThreat: null, locked: false, pending: null, last: null };
}

export function index(board, x, y) {
  if ( x < 0 || y < 0 || x >= board.cols || y >= board.rows ) return -1;
  return (y * board.cols) + x;
}

export function coords(board, i) {
  return { x: i % board.cols, y: Math.floor(i / board.cols) };
}

export function cellAt(board, x, y) {
  const i = index(board, x, y);
  return i < 0 ? null : (board.cells[i] ?? null);
}

export function isAdjacent(board, a, b) {
  if ( !a || !b ) return false;
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if ( board.config.diagonal ) return Math.max(dx, dy) === 1;
  return (dx + dy) === 1;
}

export function distance(board, a, b) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return board.config.diagonal ? Math.max(dx, dy) : dx + dy;
}

export function cellsInRadius(board, x, y, radius) {
  const out = [];
  const r = Math.max(0, Math.floor(radius));
  for ( let yy = y - r; yy <= y + r; yy++ ) {
    for ( let xx = x - r; xx <= x + r; xx++ ) {
      const i = index(board, xx, yy);
      if ( i < 0 || !board.cells[i] ) continue;
      if ( distance(board, { x, y }, { x: xx, y: yy }) <= r ) out.push(i);
    }
  }
  return out;
}

export function revealAround(board, x, y, radius) {
  const changed = [];
  for ( const i of cellsInRadius(board, x, y, radius) ) {
    const cell = board.cells[i];
    if ( !cell.revealed ) {
      cell.revealed = true;
      changed.push(i);
    }
  }
  return changed;
}

export function neighbors(board, x, y) {
  const out = [];
  for ( let dy = -1; dy <= 1; dy++ ) {
    for ( let dx = -1; dx <= 1; dx++ ) {
      if ( !dx && !dy ) continue;
      const p = { x: x + dx, y: y + dy };
      if ( !isAdjacent(board, { x, y }, p) ) continue;
      const i = index(board, p.x, p.y);
      if ( i >= 0 && board.cells[i] ) out.push({ ...p, i });
    }
  }
  return out;
}

export function cellThreat(cell, terrains) {
  if ( !cell ) return "low";
  if ( THREATS.includes(cell.threat) ) return cell.threat;
  const t = terrains.get(cell.terrain);
  return THREATS.includes(t?.threat) ? t.threat : "low";
}

export function isPassable(cell, terrains) {
  if ( !cell ) return false;
  if ( typeof cell.passable === "boolean" ) return cell.passable;
  const t = terrains.get(cell.terrain);
  return t ? (t.passable !== false) : true;
}

export function compactCell(c) {
  if ( !c ) return null;
  const out = { terrain: c.terrain || "plains" };
  if ( c.revealed ) out.revealed = true;
  if ( c.visited ) out.visited = true;
  for ( const k of ["label", "img", "threat", "note", "text", "link", "mana"] ) {
    if ( typeof c[k] === "string" && c[k].trim() ) out[k] = c[k].trim();
  }
  if ( typeof c.passable === "boolean" ) out.passable = c.passable;
  if ( out.mana && c.manaHidden ) out.manaHidden = true;
  const manaText = cleanText(c.manaText);
  if ( out.mana && manaText ) out.manaText = manaText;
  return out;
}

export function compactBoard(board) {
  return {
    id: board.id,
    name: board.name,
    cols: board.cols,
    rows: board.rows,
    cells: board.cells.map(compactCell),
    party: board.party ? { x: board.party.x, y: board.party.y } : null,
    config: normalizeConfig(board.config),
    travel: { ...defaultTravel(), ...board.travel }
  };
}

export function normalizeBoard(raw) {
  if ( !raw || typeof raw !== "object" ) return null;
  const cols = Math.max(1, Math.min(80, Math.floor(Number(raw.cols) || 1)));
  const rows = Math.max(1, Math.min(80, Math.floor(Number(raw.rows) || 1)));
  const cells = [];
  for ( let i = 0; i < cols * rows; i++ ) {
    const c = Array.isArray(raw.cells) ? raw.cells[i] : null;
    cells.push(c && typeof c === "object" ? { ...c, terrain: c.terrain || "plains" } : null);
  }
  const board = {
    id: String(raw.id || ""),
    name: String(raw.name || "?"),
    cols,
    rows,
    cells,
    party: null,
    config: normalizeConfig(raw.config ?? {}),
    travel: { ...defaultTravel(), ...(raw.travel ?? {}) }
  };
  const p = raw.party;
  if ( p && Number.isInteger(p.x) && Number.isInteger(p.y) && cellAt(board, p.x, p.y) ) board.party = { x: p.x, y: p.y };
  return board;
}

export function resizeBoard(board, cols, rows, fill = "plains") {
  const cells = [];
  for ( let y = 0; y < rows; y++ ) {
    for ( let x = 0; x < cols; x++ ) {
      const old = (x < board.cols && y < board.rows) ? board.cells[(y * board.cols) + x] : undefined;
      cells.push(old === undefined ? { terrain: fill } : old);
    }
  }
  board.cols = cols;
  board.rows = rows;
  board.cells = cells;
  if ( board.party && (board.party.x >= cols || board.party.y >= rows || !cellAt(board, board.party.x, board.party.y)) ) {
    board.party = null;
  }
  return board;
}
