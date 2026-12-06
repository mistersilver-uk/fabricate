/**
 * The capture's world beyond Forgecraft, and the workpiece drives. The exported async functions and
 * `readRun` are `page.evaluate` bodies that run in a Foundry page and reach Fabricate only through
 * `game.fabricate`; `relativeCheck` is a Node-side builder the row table reads, and `PARITY_ROSTER`
 * Node-side data the capture passes to `seedRoster`. Each seed creates its documents under the
 * ids its Node-side `*Ids` builder pins and finds them by those ids, never by position.
 */

import { parityId } from './determinism.mjs';

/** The pinned ids of the player and the actor `seedCrafter` creates. */
export function crafterIds({ actorName, userName }) {
  return { user: parityId('user', userName), actor: parityId('actor', actorName) };
}

/**
 * Akra, a dnd5e character proficient with Smith's Tools, and the no-password player who owns her.
 * Her Strength score is pinned at 10, the score G16e/f roll under; dnd5e fills the other abilities.
 */
export async function seedCrafter({ actorName, userName, ids }) {
  const [user] = await User.createDocuments(
    [{ _id: ids.user, name: userName, role: CONST.USER_ROLES.PLAYER, password: '' }],
    { keepId: true }
  );
  const data = {
    _id: ids.actor,
    name: actorName,
    type: 'character',
    img: 'icons/svg/mystery-man.svg',
    system: {
      abilities: { str: { value: 10 } },
      tools: { smith: { value: 1, ability: 'dex' } },
    },
    ownership: { default: 0, [user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
  };
  const actor = await Actor.create(data, { keepId: true });
  await user.update({ character: actor.id });
  return { actorId: actor.id, userId: user.id };
}

/**
 * The prototype's `SUP_ROSTER` other than Akra (seeded apart), each with its player: the join form
 * matches a user by substring either way, so no player names part of an existing user or holds one.
 */
export const PARITY_ROSTER = Object.freeze(
  [
    ['Brannoc Ironhand', 'Matthew'],
    ['Tamsin Reed', 'Ana'],
    ['Wren Ashby', 'Priya'],
    ['Ildri Vasker', 'Sam'],
    ['Corvin Hale', 'Leah'],
    ['Marta Quill', 'Ben'],
    ['Oswin Pell', 'Ravi'],
    ['Sela Duskwater', 'Mia'],
    ['Torin Blackbriar', 'Owen'],
    ['Nessa Thorn', 'Isla'],
    ['Bram Holloway', 'Tom'],
    ['Yara Coldbrook', 'Zoe'],
    ['Fenn Marlow', 'Kit'],
    ['Dagny Ironsong', 'Ada'],
    ['Lio Sandral', 'Nico'],
    ['Petra Vane', 'Cleo'],
    ['Rook Ellery', 'Finn'],
    ['Sunniva Gale', 'Eva'],
    ['Tobias Wick', 'Jude'],
    ['Ulla Brandt', 'Noor'],
    ['Vesna Kell', 'Ivy'],
    ['Wilmer Oakes', 'Max'],
    ['Xan Merrow', 'Rae'],
    ['Ysolde Fairweather', 'Tess'],
    ['Zeke Harrow', 'Dan'],
    ['Agna Rill', 'Lou'],
    ['Bastian Crowe', 'Ed'],
    ['Cerys Penhallow', 'Ruth'],
    ['Dorian Slate', 'Gus'],
    ['Elin Morrow', 'Fay'],
    ['Gideon Ashcombe', 'Hal'],
    ['Hesper Lowe', 'June'],
    ['Ivo Brightwater', 'Kai'],
    ['Jorunn Skarde', 'Liv'],
    ['Kasimir Dane', 'Mo'],
  ].map(([name, player]) => Object.freeze({ name, player }))
);

/** `roster` with each entry's pinned `userId` and `actorId`, as `seedRoster` takes it. */
export function pinRoster(roster) {
  return roster.map((entry) => ({
    ...entry,
    userId: parityId('user', entry.player),
    actorId: parityId('actor', entry.name),
  }));
}

/**
 * Seed a `pinRoster` roster as never-joined, no-password players, each owning one Smith’s
 * Tools-proficient character, in one create call per document type and one call linking each
 * user’s character, every document under its pinned id.
 */
export async function seedRoster({ roster }) {
  // A partial failure leaves its documents behind in the disposable capture world.
  const seeded = (made, what, key) => {
    const found = new Set(made.map((document) => document.id));
    const count = roster.filter((entry) => found.has(entry[key])).length;
    if (count !== roster.length) throw new Error(`seeded ${count} ${what} of ${roster.length}`);
  };
  const created = await User.createDocuments(
    roster.map(({ player, userId }) => ({
      _id: userId,
      name: player,
      role: CONST.USER_ROLES.PLAYER,
      password: '',
    })),
    { keepId: true }
  );
  seeded(created, 'users', 'userId');
  const { OWNER } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const made = await Actor.createDocuments(
    roster.map(({ name, userId, actorId }) => ({
      _id: actorId,
      name,
      type: 'character',
      img: 'icons/svg/mystery-man.svg',
      system: { tools: { smith: { value: 1, ability: 'dex' } } },
      ownership: { default: 0, [userId]: OWNER },
    })),
    { keepId: true }
  );
  seeded(made, 'actors', 'actorId');
  await User.updateDocuments(
    roster.map(({ userId, actorId }) => ({ _id: userId, character: actorId }))
  );
  return {
    userIds: roster.map((entry) => entry.userId),
    actorIds: roster.map((entry) => entry.actorId),
  };
}

/**
 * A relative routed check rolled as `formula` at DC 10, as the prototype's `sumOverTiered`: three
 * tiers offset from the DC, so the Action editor draws a difficulty (issue 3210).
 */
function relativeCheck(formula, names) {
  return {
    rollFormula: formula,
    type: 'relative',
    dc: 10,
    relativeOutcomes: [
      { id: 'failure', name: names[0], success: false, dc: -100 },
      { id: 'success', name: names[1], success: true, dc: 0 },
      { id: 'great', name: names[2], success: true, dc: 10 },
    ],
    fixedOutcomes: [],
  };
}

/** The pinned ids of the items `seedOtherSystems` creates and the stacks it gives the actor. */
export function otherSystemIds() {
  const item = (key) => parityId('item', `other:${key}`);
  return {
    items: { chalk: item('chalk'), candle: item('candle'), sigil: item('sigil'), rod: item('rod') },
    stacks: { chalk: parityId('stack', 'chalk'), candle: parityId('stack', 'candle') },
  };
}

/**
 * The Ritual Circle system and its one-step recipe Bind a Ward, the kit for it on `actorId`; a
 * routed-by-check system with two plain recipes for the switch-in rows; and an iterative system
 * with an empty library. Items and stacks are created under their `ids` (`otherSystemIds`).
 */
export async function seedOtherSystems({ actorId, ids }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const rm = game.fabricate.getRecipeManager();
  const types = [...(game.documentTypes?.Item ?? [])];
  const type = types.includes('loot') ? 'loot' : types.find((t) => t !== 'base') || types[0];
  const check = (formula, names) => ({
    rollFormula: formula,
    type: 'fixed',
    fixedOutcomes: [
      { id: 'failure', name: names[0], success: false, start: -100, end: 9 },
      { id: 'success', name: names[1], success: true, start: 10, end: 19 },
      { id: 'great', name: names[2], success: true, start: 20, end: 999 },
    ],
  });
  const ingredient = (componentId, name, quantity) => ({
    name,
    options: [{ quantity, match: { type: 'component', componentId } }],
  });
  const effect = (id, counterId, op, amount, outcomes = null) => ({
    id,
    when: outcomes ? { combine: 'all', checkOutcomeIds: outcomes } : { combine: 'all' },
    target: { kind: 'counter', counterId },
    op,
    amount: String(amount),
  });
  const action = (id, label, extra) => ({
    id,
    label,
    categories: [],
    usesSession: true,
    availability: { combine: 'all', rules: [] },
    costs: [],
    check: 'none',
    effects: [],
    ...extra,
  });
  /** The items `[_id, name]` of `entries`, in that order, each found by its pinned id. */
  const makeItems = async (entries, img) => {
    const made = await Item.createDocuments(
      entries.map(([_id, name]) => ({ _id, name, type, img })),
      { keepId: true }
    );
    const byId = new Map(made.map((item) => [item.id, item]));
    return entries.map(([_id, name]) => {
      if (!byId.has(_id)) throw new Error(`the item ${name} was not created`);
      return byId.get(_id);
    });
  };
  const componentOf = async (systemId, item) =>
    (await csm.addItemFromUuid(systemId, item.uuid)).item.id;

  // Ritual Circle.
  const [chalk, candle, sigil] = await makeItems(
    [
      [ids.items.chalk, 'Silver chalk'],
      [ids.items.candle, 'Candle'],
      [ids.items.sigil, 'Ward sigil'],
    ],
    'icons/svg/book.svg'
  );
  const ritual = await csm.createSystem({
    name: 'Ritual Circle',
    description: 'Bind wards over several sittings, keeping the circle stable.',
  });
  const chalkId = await componentOf(ritual.id, chalk);
  const candleId = await componentOf(ritual.id, candle);
  const sigilId = await componentOf(ritual.id, sigil);
  const ritualNow = csm.getSystem(ritual.id);
  await csm.updateSystem(ritual.id, {
    resolutionMode: 'iterative',
    visibilityMode: 'global',
    craftingCheck: {
      ...ritualNow.craftingCheck,
      routed: check('1d20 + @abilities.wis.mod', ['Backlash', 'Holds', 'Resonates']),
    },
    iterative: {
      version: 4,
      counters: [
        {
          id: 'resonance',
          label: 'Resonance',
          description: 'How strongly the ward answers.',
          limit: 'global',
          min: 0,
        },
        {
          id: 'stability',
          label: 'Stability',
          description: 'How steady the circle is.',
          limit: 'perRecipe',
          min: 0,
          max: 40,
        },
        {
          id: 'mana',
          label: 'Mana',
          description: 'What the binder has left to give.',
          limit: 'perRecipe',
          min: 0,
          max: 40,
        },
      ],
      actions: [
        action('chant', 'Chant', {
          description: 'Raise the ward’s voice.',
          costs: [{ id: 'chantMana', counterId: 'mana', amount: '5', needsEnough: true }],
          check: 'roll',
          effects: [
            effect('chantHold', 'resonance', 'add', 8, ['success', 'great']),
            effect('chantBack', 'stability', 'subtract', 6, ['failure']),
          ],
        }),
        action('anchor', 'Anchor', {
          description: 'Steady the circle.',
          costs: [{ id: 'anchorMana', counterId: 'mana', amount: '10', needsEnough: true }],
          effects: [effect('anchorHold', 'stability', 'add', 15)],
        }),
      ],
    },
  });
  const wardRecipe = await rm.createRecipe({
    name: 'Bind a Ward',
    description: 'Draw the circle and bind the ward.',
    craftingSystemId: ritual.id,
    img: 'icons/svg/shield.svg',
    ingredientSets: [
      {
        ingredientGroups: [
          ingredient(chalkId, 'Silver chalk', 1),
          ingredient(candleId, 'Candle', 2),
        ],
      },
    ],
    resultGroups: [
      {
        name: 'Ward sigil',
        producedWhen: [{ end: 'success', rules: [] }],
        results: [{ componentId: sigilId, quantity: 1 }],
      },
    ],
    iterative: {
      counters: [
        { counterId: 'resonance', start: 0, visible: true, target: 50 },
        { counterId: 'stability', start: 30, visible: true, max: 40 },
        { counterId: 'mana', start: 40, visible: true, max: 40 },
      ],
      step: {
        actions: { mode: 'only', actionIds: ['chant', 'anchor'] },
        hiddenCounterIds: [],
        lockedCounterIds: [],
        success: [{ source: 'counter', counterId: 'resonance', op: '>=', value: 50 }],
        failure: [{ source: 'counter', counterId: 'stability', op: '<=', value: 0 }],
      },
    },
  });
  if (rm.getRecipe(wardRecipe.id)?.enabled !== true) {
    await rm.updateRecipe(wardRecipe.id, { enabled: true }, { notify: false });
  }
  const actor = game.actors.get(actorId);
  const stack = (item, quantity, _id) => {
    const data = item.toObject();
    delete data.folder;
    return {
      ...data,
      _id,
      system: { ...data.system, quantity },
      flags: { core: { sourceId: item.uuid } },
      _stats: { compendiumSource: item.uuid },
    };
  };
  await actor.createEmbeddedDocuments(
    'Item',
    [stack(chalk, 3, ids.stacks.chalk), stack(candle, 6, ids.stacks.candle)],
    { keepId: true }
  );

  // The switch-in system: routed by check, two plain recipes, a library ready for Iterative.
  const [rod] = await makeItems(
    [[ids.items.rod, 'Bronze rod']],
    'icons/commodities/metal/ingot-iron.webp'
  );
  const switchIn = await csm.createSystem({
    name: 'Forgecraft (switch-in)',
    description: 'Routed by check, about to become iterative.',
  });
  const rodId = await componentOf(switchIn.id, rod);
  const switchNow = csm.getSystem(switchIn.id);
  await csm.updateSystem(switchIn.id, {
    resolutionMode: 'routedByCheck',
    craftingCheck: {
      ...switchNow.craftingCheck,
      routed: check('1d20', ['Miss', 'Hit', 'Strong hit']),
    },
    iterative: {
      version: 4,
      counters: [
        {
          id: 'shape',
          label: 'Shape',
          description: 'How close the piece is.',
          limit: 'global',
          min: 0,
        },
      ],
      actions: [action('tap', 'Tap', { effects: [effect('tapShape', 'shape', 'add', 5)] })],
    },
  });
  for (const name of ['Cast a rod', 'Draw a wire']) {
    const made = await rm.createRecipe(
      {
        name,
        craftingSystemId: switchIn.id,
        img: 'icons/svg/item-bag.svg',
        ingredientSets: [{ ingredientGroups: [ingredient(rodId, 'Bronze rod', 1)] }],
        resultGroups: [
          { name, checkOutcomeIds: ['success'], results: [{ componentId: rodId, quantity: 1 }] },
        ],
      },
      { allowIncomplete: true, notify: false }
    );
    if (!made) throw new Error(`the switch-in recipe ${name} was not created`);
  }

  // An iterative system with nothing in its library yet.
  const empty = await csm.createSystem({
    name: 'Empty forge',
    description: 'Iterative, with no counters or actions yet.',
  });
  await csm.updateSystem(empty.id, {
    resolutionMode: 'iterative',
    iterative: { version: 4, counters: [], actions: [] },
  });
  if (csm.getSystem(empty.id)?.resolutionMode !== 'iterative') {
    throw new Error('the empty forge did not save as iterative');
  }
  return {
    ritualId: ritual.id,
    wardRecipeId: wardRecipe.id,
    switchInId: switchIn.id,
    emptyId: empty.id,
  };
}

/** Start `recipeId` for `actorId` on the GM; answers the run id. */
export async function startRun({ actorId, recipeId }) {
  const actor = game.actors.get(actorId);
  const recipe = game.fabricate.getRecipeManager().getRecipe(recipeId);
  const result = await game.fabricate.craft(actor, recipe, {
    interactive: false,
    componentSourceActors: [actor],
  });
  if (result?.success !== true || !result.runId) {
    throw new Error(`could not start ${recipe?.name}: ${result?.message ?? result?.reason}`);
  }
  return result.runId;
}

/**
 * Take each `[actionIds, materialChoices?, fraction?]` of `steps` on the run, topping the actor's
 * Session Supply up by one first. `actionIds` may name alternatives (`'power|hammer|normalise'`),
 * tried in order while the last refuses as unaffordable. With `untilRefused`, the first other
 * refusal ends the walk instead of failing it, which is how a drive stops once its step has ended.
 */
export async function takeSteps({ actorId, runId, systemId, steps, untilRefused = false }) {
  CONFIG.Dice.parityOriginal ??= CONFIG.Dice.randomUniform;
  const log = [];
  const stokeFuel = [{ materialId: 'stokeFuel', optionId: 'stokeFuel1' }];
  const normaliseFuel = [{ materialId: 'normaliseFuel', optionId: 'normaliseFuel1' }];
  const materialsOf = (actionId, given) =>
    given ?? { stoke: stokeFuel, normalise: normaliseFuel }[actionId] ?? null;
  let stopped = null;
  for (const [actionIds, materialChoices, fraction] of steps) {
    let reply = null;
    for (const actionId of actionIds.split('|')) {
      await game.fabricate
        .adjustCraftingSessions({ systemId, adjustments: [{ actorId, delta: 1 }] })
        .catch(() => null);
      const materials = materialsOf(actionId, materialChoices);
      // Foundry rolls `ceil((1 - u) * faces)`, so a small `u` rolls high.
      CONFIG.Dice.randomUniform = () => fraction ?? 0.2;
      try {
        reply = await game.fabricate.takeCraftingAction({
          actorId,
          runId,
          actionId,
          ...(materials && { materialChoices: materials }),
          interactive: false,
        });
      } finally {
        CONFIG.Dice.randomUniform = CONFIG.Dice.parityOriginal;
      }
      log.push({ actionId, success: reply?.success, reason: reply?.reason ?? reply?.message });
      if (reply?.success === true || reply?.reason !== 'cost-unaffordable') break;
    }
    if (reply?.success !== true) {
      if (untilRefused) {
        stopped = reply?.reason ?? reply?.message ?? 'refused';
        break;
      }
      throw new Error(
        `${actionIds} refused: ${reply?.reason ?? reply?.message} (${JSON.stringify(log)})`
      );
    }
  }
  const actor = game.actors.get(actorId);
  const run = game.fabricate.getCraftingRunManager().getActiveRun(actor, runId);
  return { log, stopped, revision: run?.runRevision ?? null, active: Boolean(run) };
}

/** The run's live counters and terminal state, as the GM reads them. */
export function readRun({ actorId, runId }) {
  const actor = game.actors.get(actorId);
  const run = game.fabricate.getCraftingRunManager().getActiveRun(actor, runId);
  if (!run) return { active: false };
  return {
    active: true,
    revision: run.runRevision ?? null,
    state: JSON.parse(JSON.stringify(run.iterative ?? run.state ?? {})),
  };
}

export { relativeCheck };
