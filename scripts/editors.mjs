/**
 * GM editors: board settings, terrain library, travel options (the players' hand).
 */
import {
  ELEMENTS, ELEMENT_KEYS, MODULE_ID, OPTION_ACTIONS, THREAT_DIE, THREAT_KEYS, PATH, confirmButtons, elementLabel, fillManaText, loc,
  threatLabel, txt
} from "./constants.mjs";
import { MANA_TEXT_MAX, PARTY_FRAMES, PARTY_TOKENS, ROLL_BY, normalizeConfig, resizeBoard } from "./rules.mjs";
import { GROUPS, groupOf } from "./places.mjs";
import { defaultOptions } from "./defaults.mjs";
import { getBoard, getOptions, getTerrains, mutateBoard, saveOptions, saveTerrains } from "./store.mjs";
import { guardActions, reportError } from "./errors.mjs";
import { lookfarActive } from "./lookfar.mjs";

const tokenArt = id => `${PATH}/assets/tokens/${id}.svg`;

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

function readForm(form) {
  const flat = new foundry.applications.ux.FormDataExtended(form).object;
  return foundry.utils.expandObject(flat);
}

/** {"0": {...}, "1": {...}} → array in index order. */
function toArray(obj) {
  if ( Array.isArray(obj) ) return obj;
  return Object.keys(obj ?? {}).sort((a, b) => Number(a) - Number(b)).map(k => obj[k]);
}

function threatChoices() {
  return Object.fromEntries(THREAT_KEYS.map(k => [k, `${threatLabel(k)} (d${THREAT_DIE[k]})`]));
}

/** Accept a document dragged from the sidebar into a UUID text field. */
function bindUuidDrop(root, selector) {
  for ( const input of root.querySelectorAll(selector) ) {
    input.addEventListener("dragover", ev => ev.preventDefault());
    input.addEventListener("drop", ev => {
      ev.preventDefault();
      const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
      if ( data?.uuid ) input.value = data.uuid;
    });
  }
}

/* -------------------------------------------- */
/*  Board settings                               */
/* -------------------------------------------- */

export class BoardConfigApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.boardId = options.boardId;
  }

  static DEFAULT_OPTIONS = {
    id: "card-atlas-config-{id}",
    classes: ["card-atlas-editor"],
    tag: "form",
    window: { title: "CARDATLAS.Config.title", icon: "fa-solid fa-gear", resizable: true },
    position: { width: 560, height: "auto" },
    form: { handler: BoardConfigApp.#onSubmit, submitOnChange: false, closeOnSubmit: true }
  };

  static PARTS = {
    form: { template: `${PATH}/templates/board-config.hbs`, scrollable: [".ca-scroll"] }
  };

  _initializeApplicationOptions(options) {
    options = super._initializeApplicationOptions(options);
    options.uniqueId = options.boardId ?? "board";
    return options;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const board = getBoard(this.boardId);
    context.board = board;
    context.config = board?.config ?? {};
    // Players can mark Viajante Experiente while this window is open: saving keeps their mark
    // unless the GM changed the box (see #onSubmit).
    this.veteranShown = !!board?.config.veteran;
    context.threatChoices = threatChoices();
    context.modeChoices = { public: loc("Config.modePublic"), gm: loc("Config.modeGM") };
    context.revealChoices = { 0: "0", 1: "1", 2: "2", 3: "3" };
    context.hunterChoices = { 0: loc("Config.none"), 1: "NP 1", 2: "NP 2" };
    context.practicalChoices = { 0: loc("Config.none"), 1: "NP 1", 2: "NP 2", 3: "NP 3", 4: "NP 4" };
    context.rollByChoices = Object.fromEntries(ROLL_BY.map(k => [k, loc(`Config.rollBy_${k}`)]));
    context.lookfarActive = lookfarActive();
    const c = context.config;
    context.tokenChoices = PARTY_TOKENS.map(id => ({
      id, label: loc(`Token.${id}`), selected: c.partyToken === id,
      img: id === "custom" ? (c.partyImg || "") : tokenArt(id)
    }));
    context.frameChoices = Object.fromEntries(PARTY_FRAMES.map(k => [k, loc(`Config.frame_${k}`)]));
    context.manaMax = MANA_TEXT_MAX;
    context.manaDefault = loc("Chat.mana");
    const general = c.manaMessage?.trim() || context.manaDefault;
    context.manaElements = ELEMENT_KEYS.map(id => ({
      id, label: elementLabel(id), icon: ELEMENTS[id].icon, color: ELEMENTS[id].color,
      value: c.manaMessages?.[id] ?? "",
      placeholder: fillManaText(general, { element: elementLabel(id) })
    }));
    context.manaByElementOpen = context.manaElements.some(e => e.value);
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    bindUuidDrop(this.element, 'input[data-uuid-drop]');
    this.#bindToken();
    this.#bindMana();
  }

  /** The per-element fields preview the general message (or the default) while the GM types it. */
  #bindMana() {
    const general = this.element.querySelector('[name="config.manaMessage"]');
    if ( !general ) return;
    general.addEventListener("input", () => {
      try {
        const template = general.value.trim() || loc("Chat.mana");
        for ( const input of this.element.querySelectorAll("input[data-mana-element]") ) {
          input.placeholder = fillManaText(template, { element: elementLabel(input.dataset.manaElement) });
        }
      } catch ( err ) {
        reportError(err, "config");
      }
    });
  }

  /** Token fieldset: live preview, and an Actor dropped on it gives its token image. */
  #bindToken() {
    const form = this.element;
    const zone = form.querySelector("[data-actor-drop]");
    if ( !zone ) return;
    const refresh = () => {
      try { this.#previewToken(); } catch ( err ) { reportError(err, "config"); }
    };
    form.addEventListener("change", refresh);
    form.addEventListener("input", refresh);
    zone.addEventListener("dragover", ev => { ev.preventDefault(); zone.classList.add("is-over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("is-over"));
    zone.addEventListener("drop", async ev => {
      ev.preventDefault();
      zone.classList.remove("is-over");
      try {
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
        const doc = data?.uuid ? await foundry.utils.fromUuid(data.uuid) : null;
        const actor = doc?.documentName === "Actor" ? doc : (doc?.actor ?? null);
        const src = actor?.prototypeToken?.texture?.src || actor?.img || doc?.texture?.src || "";
        if ( !src ) return ui.notifications.warn(loc("Notify.noActorImage"));
        const picker = form.querySelector('[name="config.partyImg"]');
        picker.value = src;
        const custom = form.querySelector('input[name="config.partyToken"][value="custom"]');
        if ( custom ) custom.checked = true;
        if ( actor?.name && !form.querySelector('[name="config.partyLabel"]').value ) {
          form.querySelector('[name="config.partyLabel"]').value = actor.name;
        }
        refresh();
      } catch ( err ) {
        reportError(err, "config");
      }
    });
    refresh();
  }

  #previewToken() {
    const form = this.element;
    const val = name => form.querySelector(`[name="config.${name}"]`)?.value ?? "";
    const preset = form.querySelector('input[name="config.partyToken"]:checked')?.value ?? "party";
    const img = preset === "custom" ? (val("partyImg") || tokenArt("party")) : tokenArt(preset);
    const pawn = form.querySelector(".ca-token-preview .ca-pawn");
    pawn.querySelector(".ca-pawn__img").style.backgroundImage = `url("${img}")`;
    pawn.classList.toggle("is-frameless", val("partyFrame") === "none");
    const scale = Math.min(200, Math.max(50, Number(val("partyScale")) || 100));
    pawn.style.setProperty("--ca-pawn-scale", String(scale / 100));
    pawn.style.setProperty("--ca-pawn-ring", val("partyColor") || "#d8b25e");
    const label = pawn.querySelector(".ca-pawn__label");
    label.textContent = val("partyLabel").trim();
    label.hidden = !label.textContent;
    const out = form.querySelector(".ca-scale-value");
    if ( out ) out.textContent = `${scale}%`;
    const customThumb = form.querySelector('.ca-token-choice[data-token="custom"] .ca-token-thumb');
    if ( customThumb && val("partyImg") ) customThumb.style.backgroundImage = `url("${val("partyImg")}")`;
  }

  /** @this {BoardConfigApp} */
  static async #onSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const c = data.config ?? {};
    const int = (v, min, max, d) => {
      const n = Math.floor(Number(v));
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
    };
    await mutateBoard(this.boardId, board => {
      board.name = String(data.name || board.name).trim();
      const cols = int(data.cols, 2, 80, board.cols);
      const rows = int(data.rows, 2, 80, board.rows);
      if ( cols !== board.cols || rows !== board.rows ) resizeBoard(board, cols, rows, data.fill || "plains");
      Object.assign(board.config, {
        revealRadius: int(c.revealRadius, 0, 3, 1),
        diagonal: !!c.diagonal,
        movesPerDay: int(c.movesPerDay, 1, 50, 3),
        rollBy: ROLL_BY.includes(c.rollBy) ? c.rollBy : "auto",
        lookfar: !!c.lookfar,
        lockOnDanger: !!c.lockOnDanger,
        veteran: !!c.veteran === this.veteranShown ? board.config.veteran : !!c.veteran,
        playersVeteran: !!c.playersVeteran,
        treasureHunter: int(c.treasureHunter, 0, 2, 0),
        practical: int(c.practical, 0, 4, 0),
        messageMode: c.messageMode === "gm" ? "gm" : "public",
        dangerTable: String(c.dangerTable ?? "").trim(),
        discoveryTable: String(c.discoveryTable ?? "").trim(),
        tilt: int(c.tilt, 0, 40, 18),
        partyToken: PARTY_TOKENS.includes(c.partyToken) ? c.partyToken : "party",
        partyImg: String(c.partyImg ?? "").trim(),
        partyFrame: PARTY_FRAMES.includes(c.partyFrame) ? c.partyFrame : "ring",
        partyColor: /^#[0-9a-f]{6}$/i.test(String(c.partyColor ?? "")) ? c.partyColor : "#d8b25e",
        partyScale: int(c.partyScale, 50, 200, 100),
        partyLabel: String(c.partyLabel ?? "").trim().slice(0, 40),
        manaChat: !!c.manaChat,
        manaMessage: String(c.manaMessage ?? ""),
        manaMessages: { ...(c.manaMessages ?? {}) },
        backImg: String(c.backImg ?? "").trim(),
        follow: !!c.follow
      });
      // Trims, length limit and unknown elements are handled in one place.
      board.config = normalizeConfig(board.config);
      return { ok: true };
    });
  }
}

/* -------------------------------------------- */
/*  Terrain library                              */
/* -------------------------------------------- */

export class TerrainLibraryApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.rows = getTerrains().map(t => ({ ...t, name: txt(t.name), description: txt(t.description) }));
  }

  static DEFAULT_OPTIONS = {
    id: "card-atlas-terrains",
    classes: ["card-atlas-editor"],
    tag: "form",
    window: { title: "CARDATLAS.Terrains.title", icon: "fa-solid fa-mountain-sun", resizable: true },
    position: { width: 860, height: 720 },
    form: { handler: TerrainLibraryApp.#onSubmit, submitOnChange: false, closeOnSubmit: true },
    actions: guardActions({
      addRow: TerrainLibraryApp.#onAdd,
      deleteRow: TerrainLibraryApp.#onDelete,
      resetDefaults: TerrainLibraryApp.#onReset
    })
  };

  static PARTS = {
    form: { template: `${PATH}/templates/terrain-library.hbs`, scrollable: [".ca-scroll"] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.rows = this.rows.map(r => ({ ...r, groupKey: groupOf(r) }));
    context.threatChoices = threatChoices();
    const present = new Set(context.rows.map(r => r.groupKey));
    context.groupChoices = [["all", loc("Group.all")], ...[...GROUPS, "custom"].filter(g => present.has(g)).map(g => [g, loc(`Group.${g}`)])]
      .map(([value, label]) => ({ value, label, selected: value === (this.filterGroup ?? "all") }));
    context.filterText = this.filterText ?? "";
    return context;
  }

  #capture() {
    const data = readForm(this.element);
    this.rows = toArray(data.terrains).map((r, n) => ({ ...this.rows[n], ...r }));
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const group = this.element.querySelector("[data-role=groupFilter]");
    const text = this.element.querySelector("[data-role=textFilter]");
    const apply = () => {
      this.filterGroup = group.value;
      this.filterText = text.value;
      const q = text.value.trim().toLowerCase();
      for ( const row of this.element.querySelectorAll(".ca-terrain-row") ) {
        const name = String(row.querySelector(".ca-name")?.value ?? "").toLowerCase();
        row.hidden = (group.value !== "all" && row.dataset.group !== group.value) || (q && !name.includes(q));
      }
    };
    group?.addEventListener("change", apply);
    text?.addEventListener("input", apply);
    if ( group && text ) apply();
  }

  /** @this {TerrainLibraryApp} */
  static #onAdd() {
    this.#capture();
    this.rows.push({
      id: `t-${foundry.utils.randomID(8)}`, name: loc("Terrains.newName"), img: "", color: "#6b7a3a",
      threat: "medium", passable: true, banner: false, description: ""
    });
    this.render();
  }

  /** @this {TerrainLibraryApp} */
  static #onDelete(event, target) {
    this.#capture();
    const n = Number(target.closest("[data-row]").dataset.row);
    this.rows.splice(n, 1);
    this.render();
  }

  /** @this {TerrainLibraryApp} */
  static async #onReset() {
    const ok = await DialogV2.confirm({
      window: { title: loc("Terrains.reset") }, content: `<p>${loc("Terrains.resetConfirm")}</p>`, ...confirmButtons(), rejectClose: false
    });
    if ( !ok ) return;
    await saveTerrains(null);
    this.close();
  }

  /** @this {TerrainLibraryApp} */
  static async #onSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const rows = toArray(data.terrains).map((r, n) => ({
      id: String(this.rows[n]?.id || r.id || `t-${foundry.utils.randomID(8)}`),
      name: String(r.name ?? "").trim() || loc("Terrains.newName"),
      img: String(r.img ?? "").trim(),
      color: String(r.color || "#6b7a3a"),
      threat: THREAT_KEYS.includes(r.threat) ? r.threat : "medium",
      passable: !!r.passable,
      banner: !!r.banner,
      description: String(r.description ?? "").trim(),
      ...(this.rows[n]?.group ? { group: this.rows[n].group } : {})
    }));
    await saveTerrains(rows);
  }
}

/* -------------------------------------------- */
/*  Travel options (players' hand)               */
/* -------------------------------------------- */

function choicesToText(choices) {
  return (choices ?? []).map(c => [txt(c.label), txt(c.cost), txt(c.text)].join(" | ").replace(/( \| )+$/, "")).join("\n");
}

function textToChoices(text) {
  return String(text ?? "").split("\n").map(l => l.trim()).filter(Boolean).map(line => {
    const [label = "", cost = "", ...rest] = line.split("|").map(s => s.trim());
    return { label, cost, text: rest.join(" | ") };
  });
}

export class OptionsEditorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.rows = getOptions().map(o => OptionsEditorApp.toRow(o));
  }

  static toRow(o) {
    return {
      ...o,
      name: txt(o.name),
      description: txt(o.description),
      cost: txt(o.cost),
      prompt: txt(o.prompt),
      source: txt(o.source),
      choicesText: choicesToText(o.choices)
    };
  }

  static DEFAULT_OPTIONS = {
    id: "card-atlas-options",
    classes: ["card-atlas-editor"],
    tag: "form",
    window: { title: "CARDATLAS.Options.title", icon: "fa-solid fa-hand", resizable: true },
    position: { width: 900, height: 760 },
    form: { handler: OptionsEditorApp.#onSubmit, submitOnChange: false, closeOnSubmit: true },
    actions: guardActions({
      addRow: OptionsEditorApp.#onAdd,
      deleteRow: OptionsEditorApp.#onDelete,
      moveUp: OptionsEditorApp.#onMoveUp,
      moveDown: OptionsEditorApp.#onMoveDown,
      resetDefaults: OptionsEditorApp.#onReset
    })
  };

  static PARTS = {
    form: { template: `${PATH}/templates/options-editor.hbs`, scrollable: [".ca-scroll"] }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.rows = this.rows;
    context.actionChoices = Object.fromEntries(OPTION_ACTIONS.map(a => [a, loc(`Action.${a}`)]));
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    bindUuidDrop(this.element, 'input[data-uuid-drop]');
  }

  #capture() {
    const data = readForm(this.element);
    this.rows = toArray(data.options).map((r, n) => ({ ...this.rows[n], ...r }));
  }

  /** @this {OptionsEditorApp} */
  static #onAdd() {
    this.#capture();
    this.rows.push(OptionsEditorApp.toRow({
      id: `o-${foundry.utils.randomID(8)}`, name: loc("Options.newName"), description: "", source: "",
      icon: "fa-solid fa-star", img: "", cost: "", action: "chat", value: "", step: false,
      gmOnly: false, enabled: true, confirm: true, prompt: "", choices: []
    }));
    this.render();
  }

  /** @this {OptionsEditorApp} */
  static #onDelete(event, target) {
    this.#capture();
    this.rows.splice(Number(target.closest("[data-row]").dataset.row), 1);
    this.render();
  }

  /** @this {OptionsEditorApp} */
  static #onMoveUp(event, target) {
    this.#capture();
    const n = Number(target.closest("[data-row]").dataset.row);
    if ( n > 0 ) [this.rows[n - 1], this.rows[n]] = [this.rows[n], this.rows[n - 1]];
    this.render();
  }

  /** @this {OptionsEditorApp} */
  static #onMoveDown(event, target) {
    this.#capture();
    const n = Number(target.closest("[data-row]").dataset.row);
    if ( n < this.rows.length - 1 ) [this.rows[n + 1], this.rows[n]] = [this.rows[n], this.rows[n + 1]];
    this.render();
  }

  /** @this {OptionsEditorApp} */
  static async #onReset() {
    const ok = await DialogV2.confirm({
      window: { title: loc("Options.reset") }, content: `<p>${loc("Options.resetConfirm")}</p>`, ...confirmButtons(), rejectClose: false
    });
    if ( !ok ) return;
    await saveOptions(null);
    this.rows = defaultOptions().map(o => OptionsEditorApp.toRow(o));
    this.close();
  }

  /** @this {OptionsEditorApp} */
  static async #onSubmit(event, form, formData) {
    const data = foundry.utils.expandObject(formData.object);
    const list = toArray(data.options).map((r, n) => ({
      id: String(this.rows[n]?.id || `o-${foundry.utils.randomID(8)}`),
      name: String(r.name ?? "").trim() || loc("Options.newName"),
      description: String(r.description ?? "").trim(),
      source: String(r.source ?? "").trim(),
      icon: String(r.icon ?? "").trim() || "fa-solid fa-star",
      img: String(r.img ?? "").trim(),
      cost: String(r.cost ?? "").trim(),
      action: OPTION_ACTIONS.includes(r.action) ? r.action : "chat",
      value: String(r.value ?? "").trim(),
      step: !!r.step,
      gmOnly: !!r.gmOnly,
      enabled: !!r.enabled,
      confirm: !!r.confirm,
      prompt: String(r.prompt ?? "").trim(),
      choices: textToChoices(r.choicesText)
    }));
    await saveOptions(list);
  }
}
