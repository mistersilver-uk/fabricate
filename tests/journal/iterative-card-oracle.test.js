/**
 * The iterative cards against the authority (issue 3011, D-1 and D-9): each card the Journal
 * projects is drawn from a real run, then pressed through the real `takeAction` command in a
 * fresh world at the same state. An enabled card is never refused for a preflight reason, and a
 * disabled one is refused for exactly the reason its note states; a material card is pressed with
 * the choices it shows (issue 3070).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  affordsCurrencySpends,
  buildCurrencyAffordProbe,
} from '../../src/systems/currencyAffordance.js';
import { ITERATIVE_MATERIAL_REFUSALS } from '../../src/systems/iterative/attemptMaterials.js';
import { ITERATIVE_ATTEMPT_REFUSALS } from '../../src/systems/iterative/preflightAttempt.js';
import { ITERATIVE_SUPPLY_REFUSALS } from '../../src/systems/iterative/sessionSupply.js';
import {
  materialChoices,
  materialViews,
} from '../../src/ui/presenters/iterative/iterativeMaterials.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import { forgeLibrary, iterativeCommandWorld } from '../helpers/iterativeCommandWorld.js';
import { workpieceLocalize } from '../helpers/iterativeJournalListing.js';

const PREFLIGHT_REASONS = new Set([
  ...Object.values(ITERATIVE_ATTEMPT_REFUSALS),
  ...Object.values(ITERATIVE_MATERIAL_REFUSALS),
  ...Object.values(ITERATIVE_SUPPLY_REFUSALS),
]);
const PLAYER = { id: 'player', isGM: false };

/** The forge library plus one action gated on heat and one whose cost names an untracked counter. */
function oracleLibrary() {
  const library = forgeLibrary();
  const [stoke] = library.actions;
  library.actions.push(
    {
      ...structuredClone(stoke),
      id: 'temper',
      label: 'Temper',
      availability: {
        combine: 'all',
        rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 2 }],
      },
    },
    {
      ...structuredClone(stoke),
      id: 'quench',
      label: 'Quench',
      costs: [{ id: 'water', counterId: 'water', amount: '1', needsEnough: true }],
    }
  );
  library.counters.push({ id: 'water', label: 'Water', limit: 'none' });
  return library;
}

async function startedWorld(options) {
  const world = iterativeCommandWorld({ library: oracleLibrary(), ...options });
  const started = await world.start();
  assert.equal(started.success, true, JSON.stringify(started));
  return world;
}

/** The run's model as the Journal draws it for the owning player. */
function drawn(world) {
  const builder = new RunJournalBuilder({
    craftingRunManager: world.manager,
    recipeManager: world.recipeManager,
    resolutionModeService: world.modes,
    recipeVisibility: world.visibility,
    getSystem: world.systems.getSystem,
    localize: workpieceLocalize,
    nowWorldTime: () => globalThis.game.time.worldTime,
  });
  return builder.buildListing({ actor: world.actor, viewer: PLAYER }).activeRuns[0];
}

describe('every card agrees with the authority', () => {
  for (const fuel of [6, 3]) {
    test(`fuel ${fuel}`, async () => {
      const { iterative, actions } = drawn(await startedWorld({ fuel }));
      assert.equal(actions.takeAction, true);
      assert.ok(iterative.cards.some((card) => card.enabled));
      const notes = new Set(iterative.cards.map((card) => card.note));
      for (const note of fuel === 3 ? ['cost', 'needs', 'setup', 'rolls'] : ['needs', 'setup']) {
        assert.ok(notes.has(note), `fuel ${fuel} draws a "${note}" card`);
      }
      await pressEach(iterative.cards, { fuel });
    });
  }
});

/** Presses each card in a fresh world started with `options`, as its own state stood. */
async function pressEach(cards, options) {
  for (const card of cards) {
    const world = await startedWorld(options);
    const reply = await world.take(card.actionId);
    if (card.enabled) {
      assert.ok(
        reply.success === true || !PREFLIGHT_REASONS.has(reply.reason),
        `${card.actionId} is enabled but refused ${reply.reason}`
      );
    } else {
      assert.equal(reply.success, false, card.actionId);
      assert.equal(reply.reason, card.reason, `${card.actionId} states ${card.note}`);
    }
  }
}

describe('every card agrees with the authority while the check is off', () => {
  test('a rolling card lands, so the authority takes it', async () => {
    const library = oracleLibrary();
    library.check = { enabled: false, landingOutcomeId: null };
    const { iterative } = drawn(await startedWorld({ library }));
    const hammer = iterative.cards.find((card) => card.actionId === 'hammer');
    assert.equal(hammer.enabled, true);
    await pressEach(iterative.cards, { library });
    const world = await startedWorld({ library });
    assert.equal((await world.take('hammer')).iterative.attempt.check.landed, true);
  });
});

/** Takes `actionId` as the owning player, or as an observer who owns nothing. */
function takeAs(world, actionId, user) {
  if (user === 'player') return world.take(actionId);
  const request = {
    requestId: `oracle-${actionId}`,
    sessionId: 'oracle',
    actorUuid: world.actor.uuid,
    runType: 'crafting',
    runId: world.runId,
    expectedRevision: world.revision(),
    action: 'takeAction',
    payload: { actionId, attemptId: `oracle-${actionId}` },
  };
  return world.service.handleRequest(request, user);
}

const pauseOf = (world) =>
  world.service.executeJournalRunCommand(
    {
      actorUuid: world.actor.uuid,
      runType: 'crafting',
      runId: world.runId,
      expectedRevision: world.revision(),
      action: 'pause',
      payload: {},
    },
    { interactive: false }
  );

describe('each run-level cause disables every card, and the authority refuses each', () => {
  const CAUSES = {
    'time gate': { options: { timeRequirement: { hours: 1 } } },
    paused: {
      options: { timeRequirement: { hours: 1 } },
      arrange: async (world) => assert.equal((await pauseOf(world)).success, true),
    },
    boundary: {
      arrange: async (world) => {
        for (let attempt = 0; attempt < 4; attempt += 1) await world.take('stoke');
        assert.equal(world.run().currentStepIndex, 1);
      },
    },
    'not owner': {
      arrange: (world) => Object.defineProperty(world.actor, 'isOwner', { value: false }),
      user: 'observer',
    },
  };
  for (const [cause, { options = {}, arrange, user = 'player' }] of Object.entries(CAUSES)) {
    test(cause, async () => {
      const world = await startedWorld(options);
      await arrange?.(world);
      const { iterative, actions } = drawn(world);
      assert.equal(actions.takeAction, false);
      assert.ok(iterative.cards.length > 0);
      for (const card of iterative.cards) {
        assert.equal(card.enabled, false, card.actionId);
        const reply = await takeAs(world, card.actionId, user);
        assert.equal(reply.success, false, `${card.actionId} is refused while ${cause}`);
      }
    });
  }
});

describe('every material card agrees with the authority (issue 3070)', () => {
  const coal = (id = 'coal', quantity = 1, componentId = 'coal') => ({
    id,
    quantity,
    match: { type: 'component', componentId },
  });
  const silver = (id, amount) => ({
    id,
    quantity: 1,
    match: { type: 'currency', unit: 'sp', amount },
  });

  /** The forge with `materials` on `idle`, started; `stocks` and `currency` seat the sources. */
  async function materialWorld(materials, options = {}) {
    const library = forgeLibrary();
    library.actions.find((action) => action.id === 'idle').materials = structuredClone(materials);
    const world = iterativeCommandWorld({ library, ...options });
    const started = await world.start();
    assert.equal(started.success, true, JSON.stringify(started));
    return world;
  }

  /** The `idle` card as the player's Journal draws it, reading the run's real sources and purse. */
  function idleCard(world) {
    const seams = () => world.engine._currencySeams();
    const builder = new RunJournalBuilder({
      craftingRunManager: world.manager,
      recipeManager: {
        ...world.recipeManager,
        _resolveNormalizedCurrencyUnits: () => world.currencyConfigStore.get().units,
      },
      resolutionModeService: world.modes,
      recipeVisibility: world.visibility,
      getSystem: world.systems.getSystem,
      localize: workpieceLocalize,
      nowWorldTime: () => globalThis.game.time.worldTime,
      getComponentSourceActors: () => [world.actor],
      resolveComponentForItem: (item, components) =>
        components.find((entry) => entry.id === item?.componentId) ?? null,
      affordCurrency: ({ actor, recipe, match }) =>
        buildCurrencyAffordProbe(actor, recipe, seams())(match),
      affordCurrencySpends: ({ actor, recipe, currencySpends }) =>
        affordsCurrencySpends(actor, recipe, currencySpends, seams()),
    });
    const run = builder.buildListing({ actor: world.actor, viewer: PLAYER }).activeRuns[0];
    const card = run.iterative.cards.find((entry) => entry.actionId === 'idle');
    return { card, judge: run.iterative.materialJudge };
  }

  const ROWS = {
    covered: { materials: [{ id: 'fuel', options: [coal()] }], stocks: { coal: 3 }, ok: true },
    short: { materials: [{ id: 'fuel', options: [coal()] }], stocks: { coal: 0 }, ok: false },
    'one option short': {
      materials: [{ id: 'fuel', options: [coal(), coal('charcoal', 2, 'charcoal')] }],
      stocks: { coal: 0, charcoal: 4 },
      ok: true,
    },
    currency: {
      materials: [{ id: 'fee', options: [silver('silver', 2)] }],
      options: { currency: true },
      ok: true,
    },
    'two materials sharing stock for one': {
      materials: [
        { id: 'one', options: [coal()] },
        { id: 'two', options: [coal()] },
      ],
      stocks: { coal: 1 },
      ok: false,
    },
    'two materials sharing stock, claimed by quantity': {
      materials: [
        { id: 'heavy', options: [coal('heavy', 2, 'charcoal')] },
        { id: 'light', options: [coal('light', 1, 'charcoal')] },
      ],
      stocks: { charcoal: 2 },
      ok: false,
    },
    'two currency materials affordable singly, not together': {
      materials: [
        { id: 'fee', options: [silver('silver', 6)] },
        { id: 'toll', options: [silver('silver', 6)] },
      ],
      options: { currency: true },
      ok: false,
    },
  };

  for (const [name, { materials, stocks = {}, options = {}, ok }] of Object.entries(ROWS)) {
    test(name, async () => {
      const world = await materialWorld(materials, { stocks, ...options });
      const { card, judge } = idleCard(world);
      assert.equal(card.enabled, ok, `${name}: ${card.note} ${card.noteText}`);
      if (!ok) assert.deepEqual([card.note, card.reason], ['materials', 'material-short']);
      const choices = materialChoices(card.materials, judge);
      const reply = await world.take('idle', { payload: { materialChoices: choices } });
      if (ok) assert.equal(reply.success, true, JSON.stringify(reply));
      else assert.equal(reply.reason, 'material-short', JSON.stringify(reply));
    });
  }

  test('a currency option affordable alone but not beside the other pick is disabled', async () => {
    const world = await materialWorld(
      [
        { id: 'fee', options: [silver('dear', 6)] },
        { id: 'toll', options: [silver('dear', 6), silver('cheap', 2)] },
      ],
      { currency: true }
    );
    const { card, judge } = idleCard(world);
    assert.equal(card.enabled, true);
    const views = materialViews({ card, judge, localize: workpieceLocalize });
    const toll = views.find((entry) => entry.id === 'toll');
    const reading = (id) => toll.options.find((entry) => entry.id === id);
    assert.deepEqual([reading('dear').disabled, reading('dear').reason], [true, 'Not enough']);
    assert.equal(reading('cheap').disabled, false);
    const reply = await world.take('idle', {
      payload: { materialChoices: materialChoices(card.materials, judge) },
    });
    assert.equal(reply.success, true, JSON.stringify(reply));
  });
});

describe('every card agrees with the authority while the check is off, at each fuel', () => {
  for (const fuel of [6, 3]) {
    test(`fuel ${fuel}`, async () => {
      const library = oracleLibrary();
      library.check = { enabled: false, landingOutcomeId: null };
      const { iterative } = drawn(await startedWorld({ library, fuel }));
      await pressEach(iterative.cards, { library, fuel });
      const hammer = iterative.cards.find((card) => card.actionId === 'hammer');
      if (!hammer.enabled) return;
      const world = await startedWorld({ library, fuel });
      assert.equal((await world.take('hammer')).iterative.attempt.check.landed, true);
    });
  }
});
