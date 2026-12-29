const ChatMessageClass = () => foundry.documents.ChatMessage.implementation;

export function usesMessageMode() {
  return typeof ChatMessageClass().applyMode === "function";
}

export function visibilityOptions(mode) {
  const gm = mode === "gm";
  return usesMessageMode()
    ? { messageMode: gm ? "gm" : "public" }
    : { rollMode: gm ? "gmroll" : "publicroll" };
}

export function applyVisibility(chatData, mode) {
  const cls = ChatMessageClass();
  const gm = mode === "gm";
  if ( usesMessageMode() ) return cls.applyMode(chatData, gm ? "gm" : "public");
  return cls.applyRollMode(chatData, gm ? "gmroll" : "publicroll");
}
