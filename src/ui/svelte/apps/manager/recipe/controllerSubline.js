/**
 * Who plays a character, as the one sub-line the recipe editor's Access and Requirements tabs
 * share. `controlledBy` is a set, so it reads "{prefix} A", "{prefix} A, B" or "{prefix} A +N",
 * and `sharedWithAllPlayers` wins over any names, because naming one would say the opposite. No
 * controller reads `''`, so no attribution is invented.
 */

/**
 * The sub-line's words through `text(key, fallback)`: the shared-with-all text and the "Played by"
 * prefix, which `controllerSubline` takes as its `copy`.
 */
export const sublineCopyOf = (text) => ({
  sharedWithAllPlayers: text(
    'FABRICATE.Admin.Manager.Recipe.AccessTab.SharedWithAllPlayers',
    'Shared with all players'
  ),
  prefix: text('FABRICATE.Admin.Manager.Recipe.AccessTab.PlayedBy', 'Played by'),
});

/** The sub-line for `character` in the words `copy` holds, from `sublineCopyOf`. */
export function controllerSubline(character, { sharedWithAllPlayers, prefix }) {
  if (character?.sharedWithAllPlayers === true) return sharedWithAllPlayers;
  const controllers = Array.isArray(character?.controlledBy) ? character.controlledBy : [];
  if (controllers.length === 0) return '';
  if (controllers.length === 1) return `${prefix} ${controllers[0].name}`;
  if (controllers.length === 2) return `${prefix} ${controllers[0].name}, ${controllers[1].name}`;
  return `${prefix} ${controllers[0].name} +${controllers.length - 1}`;
}
