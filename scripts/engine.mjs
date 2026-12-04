/**
 * Rules engine. Every change to a board runs on a GM client: players send a query to the
 * active GM (request()), the GM validates, writes the world setting, and every client
 * animates the difference when the setting update arrives.
 */
import { GM_ACTIONS, MODULE_ID, QUERY_NAME, clamp, loc, maxThreat } from "./constants.mjs";
import { cellAt, cellThreat, isAdjacent, isPassable, revealAround, travelDie, travelOutcome } from "./rules.mjs";
import { getActiveBoardId, getBoard, getOptions, getTerrainMap, mutateBoard } from "./store.mjs";
import {
  drawOutcomeTable, postDangerReminder, postDayEnd, postEnterMessage, postTravelRoll, postVeteranChange
} from "./chat.mjs";

const fail = reason => ({ ok: false, reason, write: false });
const wait = ms => new Promise(r => setTimeout(r, ms));

/* -------------------------------------------- */
/*  Client side: ask the GM                      */
/* -------------------------------------------- */

/** Run an action on the GM. A GM runs it locally. Shows a warning when it is refused. */
export async function request(action, data = {}) {
  const payload = { ...data, action, userId: game.user.id };
  let result;
  if ( game.user.isGM ) result = await handleQuery(payload);
  else {
    const gm = game.users.activeGM;
    if ( !gm ) {
      ui.notifications.warn(loc("Notify.noGM"));
      return { ok: false, reason: "noGM" };
    }
    try {
      result = await gm.query(QUERY_NAME, payload, { timeout: 15000 });
    } catch(err) {
      console.error(`${MODULE_ID} |`, err);
      ui.notifications.error(loc("Notify.queryFailed"));
      return { ok: false, reason: "queryFailed" };
    }
  }
  if ( result && !result.ok && result.reason ) ui.notifications.warn(loc(`Reason.${result.reason}`));
  return result ?? { ok: false };
}

/** Query handler registered in CONFIG.queries. Only the GM answers. */
export async function handleQuery(data = {}) {
  if ( !game.user.isGM ) return fail("notGM");
  const user = game.users.get(data.userId);
  if ( !user ) return fail("noUser");
  const isGM = user.isGM;
  if ( !isGM && data.boardId !== getActiveBoardId() ) return fail("notActive");
  try {
    switch ( data.action ) {
      case "walk": {
        if ( !isGM && game.settings.get(MODULE_ID, "movePermission") !== "all" ) return fail("gmOnlyMove");
        return strip(await walk(data.boardId, Number(data.x), Number(data.y), { gm: isGM }));
      }
      case "option": return strip(await runOption(data.boardId, String(data.optionId), user));
      case "travelResult": return strip(await applyTravelResult(data.boardId, data, user));
      case "lookfarStart": return strip(await markLookfar(data.boardId, user));
      case "veteran": return strip(await setVeteran(data.boardId, data.on === true, user));
      default: return fail("unknownAction");
    }
  } catch(err) {
    console.error(`${MODULE_ID} |`, err);
    return fail("error");
  }
}

function strip(result) {
  return { ok: !!result?.ok, reason: result?.reason ?? null };
}

/* -------------------------------------------- */
/*  Movement                                     */
/* -------------------------------------------- */

/** One step of the group to an adjacent card, with all travel bookkeeping. */
export async function walk(boardId, x, y, { gm = false } = {}) {
  const terrains = getTerrainMap();
  const effects = [];
  const result = await mutateBoard(boardId, async board => {
    if ( !board.party ) return fail("noParty");
    if ( board.travel.locked && !gm ) return fail("locked");
    // A day that ended without its Travel Roll has to be rolled before the group goes on.
    if ( board.travel.pending && !gm && board.config.rollBy !== "auto" ) return fail("rollPending");
    const target = cellAt(board, x, y);
    if ( !target ) return fail("noCard");
    if ( !isAdjacent(board, board.party, { x, y }) ) return fail("notAdjacent");
    if ( !isPassable(target, terrains) ) {
      // Walking into a hidden obstacle turns it face up, so everyone sees why.
      if ( !target.revealed ) {
        target.revealed = true;
        return { ok: false, reason: "impassable" };
      }
      return fail("impassable");
    }
    const t = board.travel;
    if ( !t.dayThreat ) t.dayThreat = cellThreat(cellAt(board, board.party.x, board.party.y), terrains);
    board.party = { x, y };
    const firstVisit = !target.visited;
    target.visited = true;
    revealAround(board, x, y, board.config.revealRadius);
    const feelsMana = !!target.mana && !target.manaHidden && board.config.manaChat !== false;
    if ( firstVisit && (target.text || target.link || feelsMana) ) effects.push({ type: "enter", cell: { ...target } });
    await countStep(board, terrains, effects, cellThreat(target, terrains));
    return { ok: true };
  });
  await runEffects(boardId, effects, terrains);
  return result;
}

/** GM places the group anywhere (no travel day is spent). */
export async function placeParty(boardId, x, y) {
  return mutateBoard(boardId, board => {
    const cell = cellAt(board, x, y);
    if ( !cell ) return fail("noCard");
    board.party = { x, y };
    cell.visited = true;
    revealAround(board, x, y, board.config.revealRadius);
    board.travel.dayThreat = null;
    return { ok: true };
  });
}

async function countStep(board, terrains, effects, threat) {
  const t = board.travel;
  t.steps += 1;
  t.dayThreat = maxThreat(t.dayThreat, threat);
  if ( t.steps >= Math.max(1, Number(board.config.movesPerDay) || 1) ) await endDay(board, terrains, effects);
}

/** Close the current travel day: roll (or flag the roll for the GM) and start the next one. */
async function endDay(board, terrains, effects, { manual = false, defer = false } = {}) {
  const t = board.travel;
  const here = board.party ? cellAt(board, board.party.x, board.party.y) : null;
  const threat = t.dayThreat || cellThreat(here, terrains);
  if ( !defer && (board.config.rollBy === "auto" || manual) ) {
    effects.push({ type: "travel", r: await rollTravel(board, threat, t.day) });
    t.pending = null;
  }
  else {
    // The GM or a player rolls it (from the status line or through Lookfar).
    t.pending = { threat, day: t.day };
    t.awaitLookfar = null;
    effects.push({ type: "dayEnd", day: t.day, threat, die: travelDie(board.config, threat).die });
  }
  t.day += 1;
  t.steps = 0;
  t.dayThreat = here ? cellThreat(here, terrains) : null;
}

/* -------------------------------------------- */
/*  Travel Roll (Livro Básico p. 106-109)        */
/* -------------------------------------------- */

async function rollTravel(board, threat, day, { reroll = false, die = null } = {}) {
  const dice = travelDie(board.config, threat);
  const useDie = die ?? dice.die;
  const roll = await new foundry.dice.Roll(`1d${useDie}`).evaluate();
  return { ...resolveTravel(board, { day, threat, baseDie: dice.baseDie, die: useDie, total: roll.total, reroll }), roll };
}

/** Record a Travel Roll result on the board (last result, danger lock). */
function resolveTravel(board, { day, threat, baseDie, die, total, reroll = false, variant = false, by = null, source = "atlas" }) {
  const { outcome, discoveryMax } = travelOutcome(board.config, total, { variant });
  const last = { day, threat, baseDie, die, total, outcome, discoveryMax, reroll, by, source };
  const prev = board.travel.last;
  board.travel.last = last;
  if ( board.config.lockOnDanger ) {
    if ( outcome === "danger" ) board.travel.locked = true;
    else if ( reroll && prev?.outcome === "danger" ) board.travel.locked = false;
  }
  return last;
}

/**
 * A Travel Roll made on another client: by a player (the roll message is already in the chat)
 * or through Lookfar. The GM checks it belongs to the pending day and uses the right die.
 */
export async function applyTravelResult(boardId, data, user) {
  const terrains = getTerrainMap();
  const effects = [];
  const source = data.source === "lookfar" ? "lookfar" : "atlas";
  const result = await mutateBoard(boardId, board => {
    const t = board.travel;
    if ( !t.pending ) return fail("noPending");
    if ( Number(data.day) !== t.pending.day ) return fail("noPending");
    if ( !user.isGM && source === "atlas" && board.config.rollBy !== "players" ) return fail("gmRolls");
    const dice = travelDie(board.config, t.pending.threat);
    const die = Math.round(Number(data.die));
    // Lookfar lets the roller change the threat in its dialog; our own rolls must match.
    if ( source === "atlas" && die !== dice.die ) return fail("badDie");
    const total = Math.round(Number(data.total));
    if ( !Number.isFinite(total) || total < 1 || total > die ) return fail("badDie");
    const last = resolveTravel(board, {
      day: t.pending.day, threat: t.pending.threat, baseDie: dice.baseDie, die, total,
      variant: !!data.variant, by: user.id, source
    });
    t.pending = null;
    t.awaitLookfar = null;
    effects.push({ type: "travel", r: last, posted: true, source });
    return { ok: true };
  });
  await runEffects(boardId, effects, terrains);
  return result;
}

/** Someone opened Lookfar's Travel Check for the pending day: accept that user's next roll. */
export async function markLookfar(boardId, user) {
  return mutateBoard(boardId, board => {
    const t = board.travel;
    if ( !t.pending ) return fail("noPending");
    if ( !user.isGM && board.config.rollBy !== "players" ) return fail("gmRolls");
    t.awaitLookfar = { userId: user.id, day: t.pending.day };
    return { ok: true };
  });
}

/**
 * Mark (or unmark) that someone in the group has Viajante Experiente (LB p. 177). The effect is
 * the same however many characters have it, so it is one mark for the group. `on` is the wanted
 * state, not a toggle: two players clicking at once give one change, not two.
 * A pending day's die follows the mark, so it can still be marked before that day is rolled.
 */
export async function setVeteran(boardId, on, user) {
  const effects = [];
  const result = await mutateBoard(boardId, board => {
    if ( !user.isGM && !board.config.playersVeteran ) return fail("gmOnlyVeteran");
    if ( board.config.veteran === on ) return { ok: true, write: false };
    board.config.veteran = on;
    board.config.veteranBy = on ? user.id : "";
    effects.push({ type: "veteran", on, userId: user.id });
    return { ok: true };
  });
  await runEffects(boardId, effects, getTerrainMap());
  return result;
}

/** GM: close the current day now without rolling, so it can be rolled by hand or through Lookfar. */
export async function endDayNow(boardId) {
  const terrains = getTerrainMap();
  const effects = [];
  const result = await mutateBoard(boardId, async board => {
    if ( board.travel.pending ) return { ok: true, write: false };
    await endDay(board, terrains, effects, { defer: true });
    return { ok: true };
  });
  await runEffects(boardId, effects, terrains);
  return result;
}

/** GM button: roll the pending day, or end the current day now and roll it. */
export async function gmTravelRoll(boardId) {
  const terrains = getTerrainMap();
  const effects = [];
  const result = await mutateBoard(boardId, async board => {
    const t = board.travel;
    if ( t.pending ) {
      effects.push({ type: "travel", r: await rollTravel(board, t.pending.threat, t.pending.day) });
      t.pending = null;
    }
    else await endDay(board, terrains, effects, { manual: true });
    return { ok: true };
  });
  await runEffects(boardId, effects, terrains);
  return result;
}

/** Roll the last Travel Roll again and keep the new result (Cartografia, Atlas Natural p. 130). */
export async function rerollTravel(boardId) {
  const terrains = getTerrainMap();
  const effects = [];
  const result = await mutateBoard(boardId, async board => {
    const last = board.travel.last;
    if ( !last ) return fail("noRoll");
    effects.push({ type: "travel", r: await rollTravel(board, last.threat, last.day, { reroll: true, die: last.die }) });
    return { ok: true };
  });
  await runEffects(boardId, effects, terrains);
  return result;
}

/** Reveal cards around the group, optionally spending one card of the travel day. */
export async function revealAroundParty(boardId, radius, { step = false } = {}) {
  const terrains = getTerrainMap();
  const effects = [];
  const result = await mutateBoard(boardId, async board => {
    if ( !board.party ) return fail("noParty");
    revealAround(board, board.party.x, board.party.y, clamp(Number(radius) || 1, 0, 6));
    if ( step ) await countStep(board, terrains, effects, cellThreat(cellAt(board, board.party.x, board.party.y), terrains));
    return { ok: true };
  });
  await runEffects(boardId, effects, terrains);
  return result;
}

/** Hand cards that need the GM: Travel Roll, reroll, reveal, or anything that spends a step. */
export async function runOption(boardId, optionId, user) {
  const option = getOptions().find(o => o.id === optionId);
  if ( !option || !option.enabled ) return fail("noOption");
  if ( option.gmOnly && !user.isGM ) return fail("gmOnlyOption");
  switch ( option.action ) {
    case "travelRoll": return gmTravelRoll(boardId);
    case "reroll": return rerollTravel(boardId);
    case "reveal": return revealAroundParty(boardId, option.value || 1, { step: option.step });
    default: {
      if ( !option.step ) return { ok: true };
      const terrains = getTerrainMap();
      const effects = [];
      const result = await mutateBoard(boardId, async board => {
        const here = board.party ? cellAt(board, board.party.x, board.party.y) : null;
        await countStep(board, terrains, effects, cellThreat(here, terrains));
        return { ok: true };
      });
      await runEffects(boardId, effects, terrains);
      return result;
    }
  }
}

export function needsGM(option) {
  return GM_ACTIONS.has(option.action) || !!option.step;
}

/* -------------------------------------------- */
/*  GM board edits                               */
/* -------------------------------------------- */

/** Apply cell patches: [{i, data}] merges data into the card; data === null removes the card. */
export function patchCells(boardId, patches) {
  return mutateBoard(boardId, board => {
    for ( const { i, data } of patches ) {
      if ( i < 0 || i >= board.cells.length ) continue;
      if ( data === null ) {
        board.cells[i] = null;
        continue;
      }
      board.cells[i] = { ...(board.cells[i] ?? { terrain: "plains" }), ...data };
    }
    if ( board.party && !cellAt(board, board.party.x, board.party.y) ) board.party = null;
    return { ok: true };
  });
}

export function setAllRevealed(boardId, revealed) {
  return mutateBoard(boardId, board => {
    for ( const c of board.cells ) if ( c ) c.revealed = revealed;
    if ( !revealed && board.party ) revealAround(board, board.party.x, board.party.y, board.config.revealRadius);
    return { ok: true };
  });
}

export function setLocked(boardId, locked) {
  return mutateBoard(boardId, board => {
    board.travel.locked = !!locked;
    return { ok: true };
  });
}

export function resetTravel(boardId) {
  return mutateBoard(boardId, board => {
    board.travel = { day: 1, steps: 0, dayThreat: null, locked: false, pending: null, last: null };
    for ( const c of board.cells ) if ( c ) c.visited = false;
    if ( board.party ) cellAt(board, board.party.x, board.party.y).visited = true;
    return { ok: true };
  });
}

/* -------------------------------------------- */
/*  Effects (chat) after the write               */
/* -------------------------------------------- */

async function runEffects(boardId, effects, terrains) {
  if ( !effects.length ) return;
  const board = getBoard(boardId);
  if ( !board ) return;
  for ( const e of effects ) {
    try {
      if ( e.type === "enter" ) await postEnterMessage(board, e.cell, terrains.get(e.cell.terrain));
      else if ( e.type === "dayEnd" ) await postDayEnd(board, e);
      else if ( e.type === "veteran" ) await postVeteranChange(board, e);
      else if ( e.type === "travel" ) {
        if ( !e.posted ) {
          await wait(650); // let the cards finish turning first
          await postTravelRoll(board, e.r);
        }
        if ( e.r.outcome === "danger" ) await postDangerReminder(board);
        // Lookfar already generated the danger or discovery.
        if ( e.source !== "lookfar" ) await drawOutcomeTable(board, e.r.outcome);
      }
    } catch(err) {
      console.error(`${MODULE_ID} |`, err);
    }
  }
}
