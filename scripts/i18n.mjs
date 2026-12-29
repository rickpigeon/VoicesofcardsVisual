import { MODULE_ID } from "./constants.mjs";

let data = null;
let ready = false;

function wanted() {
  try {
    return game.settings.get(MODULE_ID, "language") || "pt-BR";
  } catch {
    return "pt-BR";
  }
}

export function startLanguage() {
  if ( wanted() !== "pt-BR" ) return;
  fetch(new URL("../lang/pt-BR.json", import.meta.url))
    .then(response => response.json())
    .then(json => {
      data = json;
      merge();
    })
    .catch(err => console.error(`${MODULE_ID} | could not load lang/pt-BR.json`, err));
}

Hooks.once("i18nInit", () => {
  ready = true;
  merge();
});

function merge() {
  if ( !data || !ready ) return;
  if ( game.i18n.lang === "pt-BR" ) return;
  foundry.utils.mergeObject(game.i18n.translations, data, { inplace: true });
  foundry.applications.instances.get("card-atlas-board")?.render();
}
