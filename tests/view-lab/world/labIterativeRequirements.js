/**
 * The Character Prerequisite lab states (issue 3088): Strike's action prerequisites, Tempered
 * Blade's recipe requirements and a step's recipe values over Ironworks, and the world library they
 * pick from. Guild crafter is pf2e-shaped, read through the `actor.` root of live roll data.
 * This module imports nothing, so the world files that install it share no cycle.
 */

/** Two world entries: a dnd5e-shaped ability and a pf2e-shaped `actor.`-rooted rank. */
const STEADY_HAND = Object.freeze({
  id: 'lab-steady-hand',
  name: 'Steady hand',
  icon: 'fas fa-hand',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 2,
});
const GUILD_CRAFTER = Object.freeze({
  id: 'lab-guild-crafter',
  name: 'Guild crafter',
  icon: 'fas fa-hammer',
  path: 'actor.system.skills.crafting.rank',
  op: 'gte',
  value: 1,
});
const RETIRED = 'lab-retired-charter';

/** The world entries' ids, which the recipe Preview's requirement state names. */
export const LAB_PREREQUISITE_IDS = Object.freeze({
  steadyHand: STEADY_HAND.id,
  guildCrafter: GUILD_CRAFTER.id,
});

/** Strike with `prerequisiteIds`. */
const strikeNeeds = (library, prerequisiteIds) => ({
  ...library,
  actions: library.actions.map((action) =>
    action.id === 'strike' ? { ...action, prerequisiteIds } : action
  ),
});

/** The action editor's library states. */
export const LAB_REQUIREMENT_STATES = Object.freeze({
  actionPrerequisites: (library) => strikeNeeds(library, [STEADY_HAND.id, GUILD_CRAFTER.id]),
  actionPrerequisitesEmpty: (library) => library,
  // The world library is empty (see `WORLDS`), so the card offers Manage prerequisites.
  actionPrerequisitesNone: (library) => library,
  actionPrerequisiteUnknown: (library) => strikeNeeds(library, [STEADY_HAND.id, RETIRED]),
  // Only a prerequisite the world no longer holds, so nobody is said to be able to take it.
  actionPrerequisiteOnlyUnknown: (library) => strikeNeeds(library, [RETIRED]),
});

const bladeNeeds = (content, prerequisiteIds) => {
  const blade = content.recipes.find((entry) => entry.id === 'iw-r-blade');
  blade.iterative = { ...blade.iterative, prerequisiteIds };
};

/** The recipe editor's states, each over the authored Ironworks. */
export const LAB_REQUIREMENT_RECIPE_STATES = Object.freeze({
  requirements: (content) => bladeNeeds(content, [STEADY_HAND.id, GUILD_CRAFTER.id]),
  requirementsNone: () => {},
  // The world library is empty (see `WORLDS`).
  requirementsLibraryEmpty: () => {},
  requirementsGone: (content) => bladeNeeds(content, [GUILD_CRAFTER.id, RETIRED]),
  // No actor is a player character (see `WORLDS`).
  requirementsNoCharacters: (content) => bladeNeeds(content, [GUILD_CRAFTER.id]),
  // Brenna is played, Vosk is shared with all players and Idrin has no controller (see `WORLDS`).
  requirementsUncontrolled: (content) => bladeNeeds(content, [GUILD_CRAFTER.id]),
  // Tempered Blade's one step sets Quality, which the `recipeValues` library defines.
  stepValues: (content) => {
    const blade = content.recipes.find((entry) => entry.id === 'iw-r-blade');
    blade.iterative.step = {
      ...blade.iterative.step,
      values: [{ recipeValueId: 'quality', value: 4 }],
    };
  },
});

/** How each state's world differs: `prerequisites: 'none'` empties the library, `playerCharacters: 'none'` leaves no player character and `'uncontrolled'` leaves one no player controls. */
const WORLDS = Object.freeze({
  actionPrerequisitesNone: { prerequisites: 'none' },
  requirementsLibraryEmpty: { prerequisites: 'none' },
  requirementsNoCharacters: { playerCharacters: 'none' },
  requirementsUncontrolled: { playerCharacters: 'uncontrolled' },
});

const isRequirementState = (state) =>
  Object.hasOwn(LAB_REQUIREMENT_STATES, state) ||
  Object.hasOwn(LAB_REQUIREMENT_RECIPE_STATES, state) ||
  String(state ?? '').startsWith('previewRequirements');

/**
 * The pf2e `actor` root of live roll data: a class-instance view of the lab actor, as a real
 * document is, so a roll-data copy passes it through rather than walking the actor's items, which
 * point back at it.
 */
class ActorRoot {
  #actor;

  constructor(actor) {
    this.#actor = actor;
  }

  get system() {
    return this.#actor.system;
  }
}

/** Vosk is shared with all players and Idrin is controlled by none; Brenna keeps every player. */
function leaveControl(actor) {
  if (actor.id === 'lab-actor-vosk') actor.ownership = { default: 3 };
  if (actor.id === 'lab-actor-idrin') {
    actor.ownership = { default: 0 };
    actor.testUserPermission = () => false;
  }
}

/**
 * Brenna is a guild crafter, Vosk's hand is not steady, and every player character's roll data
 * carries the pf2e `actor` root, so the roster reads one who meets both and two who fail.
 */
function shapeCharacters(world, playerCharacters) {
  for (const actor of world.actorList) {
    if (actor.type !== 'character') continue;
    if (playerCharacters === 'none') {
      actor.type = 'npc';
      continue;
    }
    actor.system.skills = {
      ...actor.system.skills,
      crafting: { rank: actor.id === 'lab-actor-brenna' ? 2 : 0 },
    };
    if (actor.id === 'lab-actor-vosk') actor.system.abilities.str = { mod: 1 };
    if (playerCharacters === 'uncontrolled') leaveControl(actor);
    const root = new ActorRoot(actor);
    actor.getRollData = () => ({ ...actor.system, prof: 3, actor: root });
  }
}

/**
 * Seeds the world library through the Character Library store, as the roll prompt fixtures do,
 * and shapes the characters, for a frame whose `iterative` or `iterativeRecipes` state is one of
 * these; any other frame is untouched.
 */
export async function seedIterativeRequirements(world, { iterative, iterativeRecipes } = {}) {
  const state = [iterativeRecipes, iterative].find(isRequirementState);
  if (!world || !state) return;
  const { prerequisites, playerCharacters } = WORLDS[state] ?? {};
  const store = world.fabricate.characterLibrariesStore;
  await store.saveCharacterPrerequisites(
    prerequisites === 'none' ? [] : [{ ...STEADY_HAND }, { ...GUILD_CRAFTER }]
  );
  shapeCharacters(world, playerCharacters);
}
