import { MODULE_ID } from "./constants.mjs";
import { defaultOptions, defaultTerrains } from "./defaults.mjs";
import { compactBoard, normalizeBoard } from "./rules.mjs";

export function registerSettings() {
  const hidden = (key, type, def) => game.settings.register(MODULE_ID, key, {
    scope: "world", config: false, type, default: def
  });
  hidden("boards", Object, {});
  hidden("activeBoard", String, "");
  hidden("terrains", Object, {});
  hidden("terrainsOffered", Object, {});
  hidden("options", Object, {});

  game.settings.register(MODULE_ID, "movePermission", {
    name: "CARDATLAS.Settings.movePermission.name",
    hint: "CARDATLAS.Settings.movePermission.hint",
    scope: "world", config: true, type: String, default: "all",
    choices: {
      all: "CARDATLAS.Settings.movePermission.all",
      gm: "CARDATLAS.Settings.movePermission.gm"
    }
  });
  game.settings.register(MODULE_ID, "flipSound", {
    name: "CARDATLAS.Settings.flipSound.name",
    hint: "CARDATLAS.Settings.flipSound.hint",
    scope: "world", config: true, type: String, default: `modules/${MODULE_ID}/sounds/flip.wav`
  });
  game.settings.register(MODULE_ID, "volume", {
    name: "CARDATLAS.Settings.volume.name",
    hint: "CARDATLAS.Settings.volume.hint",
    scope: "client", config: true, type: Number, default: 0.6,
    range: { min: 0, max: 1, step: 0.05 }
  });
  game.settings.register(MODULE_ID, "language", {
    name: "Idioma do Atlas de Cartas / Card Atlas language",
    hint: "Português: o módulo aparece em português mesmo com o Foundry em outro idioma. Idioma do Foundry: segue o idioma do Foundry. Recarregue a página depois de mudar.",
    scope: "client", config: true, type: String, default: "pt-BR", requiresReload: true,
    choices: { "pt-BR": "Português (Brasil)", foundry: "Idioma do Foundry / Foundry's language" }
  });
  game.settings.register(MODULE_ID, "autoOpen", {
    name: "CARDATLAS.Settings.autoOpen.name",
    hint: "CARDATLAS.Settings.autoOpen.hint",
    scope: "client", config: true, type: Boolean, default: true
  });
}

export function getBoards() {
  const raw = game.settings.get(MODULE_ID, "boards");
  return (raw && typeof raw === "object") ? raw : {};
}

export function getBoard(id) {
  if ( !id ) return null;
  return normalizeBoard(getBoards()[id]);
}

export function listBoards() {
  return Object.values(getBoards())
    .filter(b => b?.id)
    .map(b => ({ id: b.id, name: b.name }))
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

export function getActiveBoardId() {
  return game.settings.get(MODULE_ID, "activeBoard") || "";
}

function readList(key) {
  const stored = game.settings.get(MODULE_ID, key);
  if ( Array.isArray(stored) ) return stored;
  if ( Array.isArray(stored?.list) ) return stored.list;
  return null;
}

export function getTerrains() {
  const stored = readList("terrains");
  return stored?.length ? stored : defaultTerrains();
}

export async function offerNewTerrains() {
  const defaults = defaultTerrains();
  const stored = readList("terrains");
  const offeredRaw = game.settings.get(MODULE_ID, "terrainsOffered");
  const offered = new Set(Array.isArray(offeredRaw?.list) ? offeredRaw.list : []);
  const first = !offered.size;
  let added = 0;
  if ( stored?.length ) {
    const have = new Set(stored.map(t => t?.id));
    const fresh = defaults.filter(t => !have.has(t.id) && !offered.has(t.id) && !(first && t.group === "basic"));
    if ( fresh.length ) {
      await game.settings.set(MODULE_ID, "terrains", { list: [...stored, ...fresh] });
      added = fresh.length;
    }
  }
  if ( defaults.some(t => !offered.has(t.id)) ) await game.settings.set(MODULE_ID, "terrainsOffered", { list: defaults.map(t => t.id) });
  return added;
}

export function getTerrainMap() {
  return new Map(getTerrains().map(t => [t.id, t]));
}

export function getOptions() {
  return readList("options") ?? defaultOptions();
}

let queue = Promise.resolve();

function enqueue(task) {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
}

export function mutateBoard(id, fn) {
  return enqueue(async () => {
    const boards = foundry.utils.deepClone(getBoards());
    const board = normalizeBoard(boards[id]);
    if ( !board ) return { ok: false, reason: "noBoard", write: false };
    const result = (await fn(board)) ?? { ok: true };
    if ( result.write === false ) return result;
    boards[id] = compactBoard(board);
    await game.settings.set(MODULE_ID, "boards", boards);
    return result;
  });
}

export function saveBoard(board) {
  return enqueue(async () => {
    const boards = foundry.utils.deepClone(getBoards());
    boards[board.id] = compactBoard(normalizeBoard(board));
    await game.settings.set(MODULE_ID, "boards", boards);
    return board.id;
  });
}

export function deleteBoard(id) {
  return enqueue(async () => {
    const boards = foundry.utils.deepClone(getBoards());
    delete boards[id];
    await game.settings.set(MODULE_ID, "boards", boards);
    if ( getActiveBoardId() === id ) await game.settings.set(MODULE_ID, "activeBoard", "");
  });
}

export function setActiveBoard(id) {
  return game.settings.set(MODULE_ID, "activeBoard", id || "");
}

export function saveTerrains(list) {
  return game.settings.set(MODULE_ID, "terrains", list ? { list } : {});
}

export function saveOptions(list) {
  return game.settings.set(MODULE_ID, "options", list ? { list } : {});
}
