/**
 * The Session Supply lab states, each over the workpiece library with its own
 * `sessionSupply` policy: the player's `supply*` and rest states, whose journal actors hold the
 * entry each names, and the manager's `sessions*` states, which also seed five more player characters
 * and every character's supply entry, only under those states, and answer three Saves with a seam:
 * a Save naming Vosk never resolves, Idrin's row is refused `actor-not-found`, and a Save naming
 * Wren is refused `active-gm-required` with no rows answered.
 */
import { buildCastActors } from './labActors.js';
import { ICON_BASE, LAB_SYSTEM_IDS } from './labContent.js';
import { seedFabricateFlag } from './labFlags.js';
import { describedStatusLibrary } from './labWorkpieceStatuses.js';

const NOW = 1_209_600;
const HOUR = 3600;
const IRONWORKS = LAB_SYSTEM_IDS.IRONWORKS;

const policyOf = (sessionSupply) => (workpiece) => ({
  ...structuredClone(workpiece),
  sessionSupply,
});
const BOTH = { mode: 'both', start: 3, every: 8, unit: 'hours', bankLimited: true, bankLimit: 5 };

export const GLASSWORKS = 'lab-glassworks';
const ENAMELWORKS = 'lab-enamelworks';
/** The iterative systems a supply state adds after Ironworks, in the order it adds them. */
export const ADDED_SYSTEM_IDS = Object.freeze([GLASSWORKS, ENAMELWORKS]);
const entryOf = (available, hoursAgo = 0) => ({
  available,
  accruedThrough: NOW - hoursAgo * HOUR,
});

/**
 * Each player state: the `library` it makes from the workpiece one, the `entry` every lab actor
 * holds for Ironworks, `second` for those that add a second iterative system, and `longNames` for
 * the one that also adds a third and names every system and the crafter long. The rest
 * states (`resting`, `restDue`, `rested`, `restAhead`) keep the library and its default policy;
 * `restingStatuses` is the player's `statuses` library with the tempering rest.
 */
export const LAB_SUPPLY_STATES = Object.freeze({
  // Both sources, bank 5, 3 left, anchored two hours back, so the next one is six hours away.
  supply: { library: policyOf(BOTH), entry: entryOf(3, 2) },
  supplyUncapped: {
    library: policyOf({ ...BOTH, mode: 'time', bankLimited: false }),
    entry: entryOf(3, 2),
  },
  supplyEmpty: { library: policyOf({ ...BOTH, mode: 'gm', start: 0 }), entry: entryOf(0) },
  // Game time only, no bank, none left, so the empty pool still names the next one six hours away.
  supplyDrained: {
    library: policyOf({ ...BOTH, mode: 'time', bankLimited: false }),
    entry: entryOf(0, 2),
  },
  supplyFull: { library: policyOf({ ...BOTH, mode: 'time' }), entry: entryOf(5) },
  supplyUnlimited: { library: policyOf({ ...BOTH, mode: 'none' }), entry: null },
  // Kept as authored: no mode the build reads, so every count is unavailable.
  supplyInvalid: { library: policyOf({ mode: 'sometimes' }), entry: null },
  supplyTwoSystems: { library: policyOf(BOTH), entry: entryOf(3, 2), second: true },
  supplyThreeSystemsLong: {
    library: policyOf(BOTH),
    entry: entryOf(3, 2),
    second: true,
    longNames: true,
  },
  resting: { library: (workpiece) => structuredClone(workpiece), entry: null },
  restDue: { library: (workpiece) => structuredClone(workpiece), entry: null },
  rested: { library: (workpiece) => structuredClone(workpiece), entry: null },
  restAhead: { library: (workpiece) => structuredClone(workpiece), entry: null },
  restingStatuses: { library: describedStatusLibrary, entry: null },
});

export const isSupplyState = (state) => Object.hasOwn(LAB_SUPPLY_STATES, state);

/** The states whose Ironworks also holds the tempering recipe their rests need. */
export const isRestState = (state) =>
  ['resting', 'restDue', 'rested', 'restAhead', 'restingStatuses'].includes(state);

/** Glassworks' own policy: one session a day, no bank, so its chip names its own wait. */
export const GLASSWORKS_POLICY = Object.freeze({
  mode: 'time',
  start: 2,
  every: 1,
  unit: 'days',
  bankLimited: false,
  bankLimit: 5,
});

const LONG_SYSTEM_NAMES = Object.freeze({
  [IRONWORKS]: 'The Ironworks of the Ninefold Anvil at Ashfall',
  [GLASSWORKS]: 'The Glassworks of the Lantern Coast Furnaces',
});
const LONG_CRAFTER_NAME = 'Brenna Karrunsdottir of the Ninefold Anvil, Smith of Ashfall';

/**
 * Ironworks and Glassworks named long, and Enamelworks, a third system with Glassworks' limited
 * policy, named longer still, so the top bar holds three long-named chips.
 */
export function nameSystemsLong(content) {
  for (const system of content.systems) {
    if (Object.hasOwn(LONG_SYSTEM_NAMES, system.id)) system.name = LONG_SYSTEM_NAMES[system.id];
  }
  const glassworks = content.systems.find((entry) => entry.id === GLASSWORKS);
  content.systems.push({
    ...structuredClone(glassworks),
    id: ENAMELWORKS,
    name: 'The Enamelworks of the Saltmarsh Kilns and Drying Sheds',
    description: 'Enamel work in sessions.',
  });
}

/**
 * Writes each supply state's entries onto every lab actor, which includes the Journal's own, and
 * names the first character long under a `longNames` state.
 */
export function seedSupplyEntries(actors, state) {
  if (LAB_SUPPLY_STATES[state]?.longNames) {
    const character = actors.find((entry) => (entry.type ?? 'character') === 'character');
    if (character) character.name = LONG_CRAFTER_NAME;
  }
  const entry = LAB_SUPPLY_STATES[state]?.entry;
  if (!entry) return;
  const entries = { [IRONWORKS]: { ...entry } };
  if (LAB_SUPPLY_STATES[state].second) entries[GLASSWORKS] = entryOf(1, 6);
  for (const actor of actors) seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], entries);
}

/** The manager's Sessions screen states, each a library made from the workpiece one. */
export const LAB_SESSIONS_STATES = Object.freeze({
  sessions: policyOf(BOTH),
  sessionsNone: policyOf({ ...BOTH, mode: 'none' }),
  sessionsTime: policyOf({ ...BOTH, mode: 'time' }),
  sessionsGm: policyOf({ ...BOTH, mode: 'gm' }),
  // Kept as authored: no mode the build reads, so the screen only blocks.
  sessionsInvalid: policyOf({ mode: 'sometimes' }),
  sessionsNoCharacters: policyOf(BOTH),
});

export const isSessionsState = (state) => Object.hasOwn(LAB_SESSIONS_STATES, state);

/** The five player characters the `sessions*` states add to the lab's three; two have no art. */
export const LAB_SESSION_CHARACTERS = Object.freeze([
  {
    id: 'lab-actor-tamsin',
    name: 'Tamsin Reed',
    img: `${ICON_BASE}/equipment/head/crown-gold-blue.webp`,
  },
  {
    id: 'lab-actor-akra',
    name: 'Akra Stonehide',
    img: `${ICON_BASE}/commodities/gems/pearl-water.webp`,
  },
  { id: 'lab-actor-wren', name: 'Wren Ashby', img: '' },
  {
    id: 'lab-actor-corvin',
    name: 'Corvin Hale',
    img: `${ICON_BASE}/consumables/mushrooms/campanulate-bell-shiny-blue.webp`,
  },
  { id: 'lab-actor-marta', name: 'Marta Quill', img: '' },
]);

/** Each character's stored entry; Vosk holds none, so he reads the policy's `start`. */
const ENTRIES = Object.freeze({
  'lab-actor-brenna': { available: 2, accruedThrough: NOW - 2 * HOUR },
  'lab-actor-idrin': { available: 4, accruedThrough: NOW - HOUR },
  'lab-actor-tamsin': { available: 1, accruedThrough: NOW },
  'lab-actor-akra': { available: 5, accruedThrough: NOW },
  'lab-actor-wren': { available: 0, accruedThrough: NOW - 3 * HOUR },
  'lab-actor-corvin': { available: 3, accruedThrough: NOW },
  'lab-actor-marta': { available: 2, accruedThrough: NOW },
});

/**
 * Seeds the `sessions*` states' characters onto `actors`: the five extra player characters and
 * every entry; `sessionsNoCharacters` seeds none, and loses its player characters at the mount.
 */
export function seedSessionCharacters(content, actors, state) {
  if (!isSessionsState(state) || state === 'sessionsNoCharacters') return;
  actors.push(
    ...buildCastActors(content, { definitions: LAB_SESSION_CHARACTERS, inventories: {} })
  );
  for (const actor of actors) {
    const entry = ENTRIES[actor.id];
    if (entry)
      seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { [IRONWORKS]: { ...entry } });
  }
}

const SEAM = Object.freeze({
  never: 'lab-actor-vosk',
  refused: 'lab-actor-idrin',
  notActiveGm: 'lab-actor-wren',
});

/**
 * The refused row's answer, the rest applied for real, in the request's own order. Only the seamed
 * row is refused `actor-not-found`; a row the real answer left out keeps that answer's own reason.
 */
async function refuseRow(request, apply) {
  const rest = request.adjustments.filter((row) => row.actorId !== SEAM.refused);
  const applied =
    rest.length > 0 ? await apply({ ...request, adjustments: rest }) : { results: [] };
  const byActor = new Map((applied.results ?? []).map((row) => [row.actorId, row]));
  const unanswered = (actorId) => ({
    actorId,
    success: false,
    reason: actorId === SEAM.refused ? 'actor-not-found' : applied.reason || 'operation-failed',
  });
  const results = request.adjustments.map(
    (row) => byActor.get(row.actorId) ?? unanswered(row.actorId)
  );
  const failed = request.adjustments.filter((_, index) => !results[index].success);
  return {
    success: false,
    results,
    requestId: request.requestId,
    retry: { ...request, requestId: `${request.requestId}-retry`, adjustments: failed },
  };
}

/** Answers the three seamed Saves of a `sessions*` frame, leaving every other Save real. */
export function installSessionSupplySeam(services, state) {
  if (!services || !isSessionsState(state)) return services;
  // After the world's settings chose their actors, so only the roster sees no player character.
  if (state === 'sessionsNoCharacters') {
    for (const actor of globalThis.game.actors.contents) {
      if (actor.type === 'character') actor.type = 'npc';
    }
  }
  const apply = services.adjustCraftingSessions;
  services.adjustCraftingSessions = (request) => {
    const named = new Set(request.adjustments.map((row) => row.actorId));
    if (named.has(SEAM.never)) return new Promise(() => {});
    if (named.has(SEAM.notActiveGm)) {
      return Promise.resolve({
        success: false,
        reason: 'active-gm-required',
        requestId: request.requestId,
        retry: request,
      });
    }
    return named.has(SEAM.refused) ? refuseRow(request, apply) : apply(request);
  };
  return services;
}
