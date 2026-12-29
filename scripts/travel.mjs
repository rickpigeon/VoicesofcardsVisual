import { loc } from "./constants.mjs";
import { travelDie, travelOutcome } from "./rules.mjs";
import { getBoard } from "./store.mjs";
import { endDayNow, gmTravelRoll, request } from "./engine.mjs";
import { postTravelRoll } from "./chat.mjs";
import { lookfarReady, openLookfarTravel, waitForDice } from "./lookfar.mjs";

export function canRoll(board, user = game.user) {
  if ( !board?.travel?.pending ) return false;
  return user.isGM || board.config.rollBy === "players";
}

export function usesLookfar(board) {
  return !!board?.config.lookfar && lookfarReady();
}

let busy = false;

export async function rollTravelNow(boardId) {
  if ( busy ) return;
  busy = true;
  try {
    let board = getBoard(boardId);
    if ( !board ) return;
    if ( game.user.isGM ) {
      if ( !usesLookfar(board) ) return await gmTravelRoll(boardId);
      if ( !board.travel.pending ) {
        await endDayNow(boardId);
        board = getBoard(boardId);
      }
      return await startLookfar(boardId, board);
    }
    if ( board.config.rollBy !== "players" ) return ui.notifications.warn(loc("Reason.gmRolls"));
    if ( !board.travel.pending ) return ui.notifications.warn(loc("Reason.noPending"));
    if ( usesLookfar(board) ) return await startLookfar(boardId, board);
    return await playerRoll(boardId, board);
  } finally {
    busy = false;
  }
}

async function startLookfar(boardId, board) {
  const res = await request("lookfarStart", { boardId });
  if ( res?.ok ) openLookfarTravel(getBoard(boardId) ?? board);
}

async function playerRoll(boardId, board) {
  const { day, threat } = board.travel.pending;
  const { baseDie, die } = travelDie(board.config, threat);
  const roll = await new foundry.dice.Roll(`1d${die}`).evaluate();
  const { outcome, discoveryMax } = travelOutcome(board.config, roll.total);
  const r = { day, threat, baseDie, die, total: roll.total, outcome, discoveryMax, reroll: false, roll };
  const speaker = foundry.documents.ChatMessage.implementation.getSpeaker();
  const message = await postTravelRoll(board, r, { speaker });
  await waitForDice(message?.id);
  return request("travelResult", { boardId, day, die, total: roll.total });
}
