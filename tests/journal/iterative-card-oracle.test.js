/**
 * The iterative cards against the authority: each card the Journal
 * projects is drawn from a real run, then pressed through the real `takeAction` command in a
 * fresh world at the same state. An enabled card is never refused for a preflight reason, and a
 * disabled one is refused for exactly the reason its note states; a material card is pressed with
 * the choices it shows.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  affordsCurrencySpends,
  buildCurrencyAffordProbe,
} from '../../src/systems/currencyAffordance.js';
import {
  ITERATIVE_ATTEMPT_REFUSALS,
  ITERATIVE_MATERIAL_REFUSALS,
  ITERATIVE_SUPPLY_REFUSALS,
} from '../../src/systems/iterative/iterativeRefusals.js';
import { iterativeEnginePort } from '../../src/systems/iterativeEnginePort.js';
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import {
  materialChoices,
  materialViews,
} from '../../src/ui/presenters/iterative/iterativeMaterials.js';
import { supplyViewOf, withSupply } from '../../src/ui/presenters/iterative/iterativeSupply.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import { COOLING, forgeLibrary, iterativeCommandWorld } from '../helpers/iterativeCommandWorld.js';
import { armGate } from '../helpers/iterativeGate.js';
import { KINDLED, KINDLED_ROW, kindledOwned } from '../helpers/kindledAdjustments.js';
import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { pf2eRollData, TRAINED } from '../helpers/pf2eRollData.js';

const PREFLIGHT_REASONS = new Set([
  ...Object.values(ITERATIVE_ATTEMPT_REFUSALS),
  ...Object.values(ITERATIVE_MATERIAL_REFUSALS),
  ...Object.values(ITERATIVE_SUPPLY_REFUSALS),
]);
const PLAYER = { id: 'player', isGM: false };
const FUEL = forgeLibrary().counters.find((counter) => counter.id === 'fuel');
const KEYED = createKeyedI18n();
const workpieceLocalize = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const ITERATIVE = 'FABRICATE.App.Journal.Iterative';
const L = (key, data = null) => localized(`${ITERATIVE}.${key}`, data);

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

describe('a journal listing card carries no setup detail', () => {
  test('a setup or cost card names no refusal detail', async () => {
    const { iterative } = drawn(await startedWorld({ fuel: 3 }));
    const notes = new Set(iterative.cards.map((card) => card.note));
    assert.ok(
      notes.has('setup') && notes.has('cost'),
      'the run draws both a setup and a cost card'
    );
    assert.ok(iterative.cards.every((card) => !('setupDetail' in card)));
  });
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
    'time gate': { arrange: (world) => armGate(world) },
    paused: {
      arrange: async (world) => {
        await armGate(world);
        assert.equal((await pauseOf(world)).success, true);
      },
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

describe('every material card agrees with the authority', () => {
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
    const seams = () => iterativeEnginePort(world.engine).materials.currencySeams();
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
    assert.deepEqual(
      [reading('dear').disabled, reading('dear').reason],
      [true, L('Material.NotEnough')]
    );
    assert.equal(reading('cheap').disabled, false);
    const reply = await world.take('idle', {
      payload: { materialChoices: materialChoices(card.materials, judge) },
    });
    assert.equal(reply.success, true, JSON.stringify(reply));
  });
});

describe('a rolling card while the check is off asks for no check', () => {
  const offLibrary = () => {
    const library = oracleLibrary();
    library.check = { enabled: false, landingOutcomeId: null };
    return library;
  };

  test('is drawn with no Check tag and the no-check note, and is never refused check-mismatch', async () => {
    const library = offLibrary();
    const { iterative } = drawn(await startedWorld({ library }));
    const hammer = iterative.cards.find((card) => card.actionId === 'hammer');
    assert.deepEqual([hammer.check, hammer.note, hammer.enabled], [false, 'none', true]);
    const world = await startedWorld({ library });
    const reply = await takeAs(world, 'hammer', 'player');
    assert.notEqual(reply.reason, 'check-mismatch');
    assert.equal(reply.success, true, JSON.stringify(reply));
  });

  test('still shows Check when the live system is turned off after the run started', async () => {
    const world = await startedWorld({});
    world.system.iterative.check = { enabled: false, landingOutcomeId: null };
    const { iterative } = drawn(world);
    const hammer = iterative.cards.find((card) => card.actionId === 'hammer');
    assert.deepEqual([hammer.check, hammer.note], [true, 'rolls']);
  });

  test('takes without describing a check, so no prepare token or roll is asked for', async () => {
    const world = await startedWorld({ library: offLibrary() });
    const reply = await world.service.handleRequest(
      {
        requestId: 'off-hammer',
        sessionId: 'oracle',
        actorUuid: world.actor.uuid,
        runType: 'crafting',
        runId: world.runId,
        expectedRevision: world.revision(),
        action: 'takeAction',
        payload: { actionId: 'hammer', attemptId: 'off-hammer' },
      },
      'gm'
    );
    assert.equal(reply.success, true, JSON.stringify(reply));
    assert.ok(!Object.hasOwn(reply, 'checkRequired'), 'the take never asks for a check');
    assert.ok(!Object.hasOwn(reply, 'prepareToken'));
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

describe('every card agrees with the authority under a Session Supply', () => {
  const EMPTY = { available: 0, accruedThrough: 1000 };

  /** A started forge under `policy`, its character holding `entry`. */
  async function suppliedWorld(policy, entry, options = {}) {
    const library = oracleLibrary();
    library.sessionSupply = policy;
    const world = await startedWorld({ library, ...options });
    if (entry) world.setSupply(entry);
    return world;
  }

  /** The cards as the workpiece draws them: the projection with the supply applied at world time. */
  function drawnCards(world) {
    const { iterative } = drawn(world);
    const view = supplyViewOf(iterative.supply, globalThis.game.time.worldTime);
    return iterative.cards.map((card) => withSupply(card, view, workpieceLocalize));
  }

  const FREE = (cards) => cards.filter((card) => card.free);

  test('a card noted noSessions is refused session-supply-empty, and a free one is never', async () => {
    const world = await suppliedWorld({ mode: 'gm', start: 0 }, EMPTY);
    const cards = drawnCards(world);
    assert.ok(FREE(cards).length > 0, 'the library holds a free action');
    for (const card of cards) {
      const reply = await (
        await suppliedWorld({ mode: 'gm', start: 0 }, EMPTY)
      ).take(card.actionId);
      if (card.free) {
        assert.equal(card.enabled, true, `${card.actionId} stays takeable`);
        assert.equal(reply.success, true, `${card.actionId}: ${JSON.stringify(reply)}`);
        continue;
      }
      assert.equal(card.note, 'noSessions', card.actionId);
      assert.equal(card.enabled, false, card.actionId);
      assert.equal(
        reply.reason,
        'session-supply-empty',
        `${card.actionId} is refused for want of one`
      );
    }
  });

  test('a card of an unreadable policy is refused session-supply-unavailable', async () => {
    /** A started run whose system's live policy was then kept as authored, no mode it reads. */
    const unreadable = async () => {
      const world = await suppliedWorld({ mode: 'gm', start: 2 }, null);
      world.system.iterative.sessionSupply = { mode: 'sometimes' };
      return world;
    };
    const cards = drawnCards(await unreadable());
    assert.ok(cards.some((card) => !card.free));
    for (const card of cards) {
      if (card.free) continue;
      assert.equal(card.note, 'supplyUnavailable', card.actionId);
      const reply = await (await unreadable()).take(card.actionId);
      assert.equal(reply.reason, 'session-supply-unavailable', card.actionId);
    }
  });

  test('a resting card is refused step-ended, whatever the supply holds', async () => {
    const library = forgeLibrary();
    library.sessionSupply = { mode: 'gm', start: 5 };
    const world = iterativeCommandWorld({ steps: 1, rest: COOLING, library });
    assert.equal((await world.start()).success, true);
    assert.equal((await world.take('blast')).success, true);
    assert.equal((await world.take('stoke')).success, true);
    world.setSupply(EMPTY);
    const cards = drawnCards(world);
    assert.ok(cards.length > 0);
    for (const card of cards) {
      assert.equal(card.note, 'resting', card.actionId);
      assert.equal(card.enabled, false, card.actionId);
      assert.equal((await world.take(card.actionId)).reason, 'step-ended', card.actionId);
    }
  });

  test('a version-unsupported card keeps its setup note and is refused version-unsupported', async () => {
    const world = await suppliedWorld({ mode: 'gm', start: 0 }, EMPTY);
    world.editTerms((terms) => {
      terms.iterative.version = ITERATIVE_LIBRARY_VERSION + 1;
    });
    const cards = drawnCards(world);
    assert.ok(cards.length > 0);
    for (const card of cards) {
      assert.deepEqual([card.note, card.reason], ['setup', 'version-unsupported'], card.actionId);
      assert.equal((await world.take(card.actionId)).reason, 'version-unsupported', card.actionId);
    }
  });
});

describe('a card needing a Workpiece Status agrees with the authority', () => {
  /** The oracle library with `glowing`, an action applying it and one needing it active. */
  function statusLibrary() {
    const library = oracleLibrary();
    const [stoke] = library.actions;
    const glow = { id: 'glow', when: { combine: 'all' }, op: 'apply', amount: '2' };
    library.statuses = [{ id: 'glowing', label: 'Glowing', maxStacks: 1 }];
    library.actions.push(
      {
        ...structuredClone(stoke),
        id: 'shape',
        label: 'Shape',
        availability: {
          combine: 'all',
          rules: [{ source: 'status', op: 'in', statusIds: ['glowing'] }],
        },
      },
      {
        ...structuredClone(stoke),
        id: 'kindle',
        label: 'Kindle',
        effects: [{ ...glow, target: { kind: 'status', statusId: 'glowing' } }],
      }
    );
    return library;
  }
  const shapeCard = (world) =>
    drawn(world).iterative.cards.find((card) => card.actionId === 'shape');

  test('needs the status, is refused until it is applied, then is taken', async () => {
    const world = iterativeCommandWorld({ library: statusLibrary() });
    assert.equal((await world.start()).success, true);
    const needing = shapeCard(world);
    assert.deepEqual([needing.enabled, needing.note], [false, 'needs']);
    assert.equal(
      needing.noteText,
      L('Card.Needs', {
        needs: L('Rule.StatusInInline', { statuses: statusLibrary().statuses[0].label }),
      })
    );
    const refused = await world.take('shape');
    assert.equal(refused.reason, needing.reason);
    assert.equal((await world.take('kindle')).success, true);
    assert.equal(shapeCard(world).enabled, true);
    assert.equal((await world.take('shape')).success, true);
  });
});

describe('a card needing a circumstance agrees with the authority', () => {
  const entry = (id, label, min, max) => ({
    id,
    label,
    tint: null,
    range: { min, max },
    next: null,
    checkBonus: 0,
  });
  const CALM = entry('calm', 'Calm', 1, 50);
  const STORM = entry('storm', 'Storm', 51, 100);
  /** Circumstances on, starting Calm; Temper needs a Storm session and Bank any but Calm. */
  function circumstanceLibrary() {
    const library = oracleLibrary();
    library.circumstances = {
      enabled: true,
      startId: 'calm',
      roll: '1d100',
      list: [CALM, STORM],
    };
    const gate = (actionId, rule) => {
      const action = library.actions.find((item) => item.id === actionId);
      action.availability = { combine: 'all', rules: [rule] };
    };
    gate('temper', { source: 'circumstance', op: 'in', circumstanceIds: ['storm'] });
    library.actions.push({ ...structuredClone(library.actions[0]), id: 'bank', label: 'Bank' });
    gate('bank', { source: 'circumstance', op: 'notIn', circumstanceIds: ['calm'] });
    return library;
  }

  test('each reads "Needs a session that is …", and the authority refuses it unavailable', async () => {
    const library = circumstanceLibrary();
    const { iterative } = drawn(await startedWorld({ library }));
    const card = (id) => iterative.cards.find((item) => item.actionId === id);
    assert.equal(card('temper').note, 'needs');
    const inStorm = L('Rule.CircumstanceIn', { circumstances: STORM.label });
    assert.equal(card('temper').noteText, L('Card.Needs', { needs: inStorm }));
    assert.equal(
      card('bank').noteText,
      L('Card.Needs', {
        needs: L('Rule.CircumstanceNotIn', { circumstances: CALM.label }),
      })
    );
    assert.equal(card('temper').availability, inStorm);
    await pressEach(iterative.cards, { library });
  });
});

describe('every prerequisite and Modifier card agrees with the authority', () => {
  /** The started workpiece made Kindled, the status that owns these Modifiers, in place. */
  const kindle = (world) => {
    const stored = world.actor._flags.fabricate['fabricate.craftingRuns'].active[world.runId];
    stored.steps[0].iterative.statuses = [structuredClone(KINDLED_ROW)];
    world.manager.invalidateCache(world.actor.id);
  };
  const prerequisite = (id, value) => ({ id, name: id, path: 'skill', op: 'gte', value });

  /**
   * The oracle forge with `stoke` gated on a met prerequisite, `hammer` on an unmet one, `idle`
   * on an id no store resolves, and a Modifier taking 2 off `heave`'s 5 fuel; the actor's skill is 3.
   */
  async function gatedWorld(edit = () => {}) {
    const library = oracleLibrary();
    const byId = (id) => library.actions.find((action) => action.id === id);
    byId('stoke').prerequisiteIds = ['met'];
    byId('hammer').prerequisiteIds = ['unmet'];
    byId('idle').prerequisiteIds = ['gone'];
    library.statuses = [...(library.statuses ?? []), KINDLED];
    library.actionAdjustments = [
      kindledOwned({
        id: 'lighter',
        name: 'Lighter',
        op: 'subtract',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'action', actionId: 'heave' },
        amount: '2',
      }),
    ];
    edit(library);
    const world = iterativeCommandWorld({ library });
    world.system.characterPrerequisites = [prerequisite('met', 3), prerequisite('unmet', 5)];
    const started = await world.start();
    assert.equal(started.success, true, JSON.stringify(started));
    kindle(world);
    return world;
  }

  test('a met gated card is enabled and taken; unmet and unresolved ones are refused as drawn', async () => {
    const { iterative } = drawn(await gatedWorld());
    const card = (id) => iterative.cards.find((entry) => entry.actionId === id);
    assert.equal(card('stoke').enabled, true);
    assert.equal(card('hammer').reason, 'prerequisite-unmet');
    assert.equal(card('idle').reason, 'prerequisite-unmet');
    assert.equal(card('heave').enabled, true);
    for (const id of ['stoke', 'hammer', 'idle', 'heave']) {
      const world = await gatedWorld();
      const reply = await world.take(id);
      if (card(id).enabled) assert.equal(reply.success, true, `${id}: ${JSON.stringify(reply)}`);
      else assert.equal(reply.reason, card(id).reason, id);
    }
  });

  test('the Journal judges a pf2e actor.-rooted prerequisite against the live roll data', async () => {
    const cardFor = async (getRollData) => {
      const library = oracleLibrary();
      library.actions[0].prerequisiteIds = ['trained'];
      const world = iterativeCommandWorld({ library });
      world.system.characterPrerequisites = [structuredClone(TRAINED)];
      world.actor.getRollData = getRollData;
      assert.equal((await world.start()).success, true);
      return drawn(world).iterative.cards.find((card) => card.actionId === 'stoke');
    };
    const live = pf2eRollData(2);
    assert.equal((await cardFor(() => live)).enabled, true);
    const cloned = await cardFor(() => structuredClone(live));
    assert.equal(cloned.reason, 'prerequisite-unmet', 'positive control: a clone loses the path');
  });

  test("an adjusted card's chip is the amount the authority pays", async () => {
    const world = await gatedWorld();
    const heave = drawn(world).iterative.cards.find((entry) => entry.actionId === 'heave');
    assert.deepEqual(
      heave.costs.map((chip) => chip.label),
      [L('Chip.Subtract', { counter: FUEL.label, amount: 3 })]
    );
    const { attempt } = (await world.take('heave')).iterative;
    assert.deepEqual(attempt.paid, [{ counterId: 'fuel', delta: -3 }]);
    assert.deepEqual(attempt.adjustments, [
      { kind: 'cost', entryId: 'lift', adjustmentIds: ['lighter'] },
    ]);
  });

  test("an adjusted hazard's chip is the amount the authority changes", async () => {
    const library = oracleLibrary();
    const singe = {
      id: 'singe',
      when: {
        combine: 'all',
        rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 0 }],
      },
      target: { kind: 'counter', counterId: 'fuel' },
      op: 'subtract',
      amount: '1',
    };
    library.actions.find((action) => action.id === 'idle').effects = [singe];
    library.statuses = [...(library.statuses ?? []), KINDLED];
    library.actionAdjustments = [
      kindledOwned({
        id: 'harsh',
        name: 'Harsh',
        op: 'add',
        target: 'reduction',
        counterId: null,
        from: { kind: 'all' },
        amount: '1',
      }),
    ];
    const world = await startedWorld({ library });
    kindle(world);
    const idle = drawn(world).iterative.cards.find((entry) => entry.actionId === 'idle');
    assert.deepEqual(
      idle.hazards.map((chip) => chip.label),
      [L('Chip.Subtract', { counter: FUEL.label, amount: 2 })]
    );
    const { attempt } = (await world.take('idle')).iterative;
    assert.deepEqual(attempt.changed, [{ counterId: 'fuel', delta: -2 }]);
  });

  test('an unmet gated card says which prerequisite it needs, muted and disabled', async () => {
    const world = await gatedWorld();
    const grade5 = 'Grade 5';
    world.editTerms((terms) => {
      for (const entry of terms.iterative.prerequisites) entry.name = `Grade ${entry.value}`;
    });
    const { iterative } = drawn(world);
    const card = (id) => iterative.cards.find((entry) => entry.actionId === id);
    assert.deepEqual(
      [card('hammer').note, card('hammer').noteText, card('hammer').noteTone],
      ['prerequisite', L('Card.Needs', { needs: grade5 }), 'muted']
    );
    assert.equal(card('hammer').enabled, false);
    assert.equal(card('hammer').prerequisites, grade5);
    assert.equal(card('stoke').note === 'prerequisite', false, 'a met prerequisite reads no note');
    // An id the run's terms do not resolve is never named.
    assert.deepEqual(
      [card('idle').note, card('idle').noteText, card('idle').prerequisites],
      ['prerequisite', L('Card.NeedsHidden'), '']
    );
  });

  test('the prerequisite note outranks an unmet requirement, as the authority refuses', async () => {
    const gate = (library) => {
      const temper = library.actions.find((action) => action.id === 'temper');
      temper.prerequisiteIds = ['unmet'];
      temper.availability.rules[0].value = 999;
    };
    const world = await gatedWorld(gate);
    const temper = drawn(world).iterative.cards.find((entry) => entry.actionId === 'temper');
    assert.equal(temper.note, 'prerequisite', 'not needs: prerequisites come first');
    assert.equal(temper.reason, 'prerequisite-unmet');
    assert.equal((await world.take('temper')).reason, temper.reason);
  });

  test('a terms snapshot with no prerequisites leaves an action naming no prerequisite enabled', async () => {
    const world = await startedWorld({});
    assert.equal((await world.take('blast')).success, true);
    world.editTerms((terms) =>
      assert.equal(Object.hasOwn(terms.iterative, 'prerequisites'), false)
    );
    const { iterative } = drawn(world);
    const temper = iterative.cards.find((entry) => entry.actionId === 'temper');
    assert.equal(temper.enabled, true, 'heat 3 meets its rule, and it names no prerequisite');
    assert.equal((await world.take('temper')).success, true);
  });
});
