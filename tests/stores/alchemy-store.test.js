import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { serializedOperationResult } from '../../src/systems/journalRunReply.js';
import { SignatureValidator } from '../../src/systems/SignatureValidator.js';
import { versionedTransitionResult } from '../../src/systems/versionedCommandResults.js';
import { toAlchemyRecords } from '../helpers/alchemySubmissionRecords.js';
import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';
import { createLangBackedI18n } from '../helpers/langBackedI18n.js';
import { createKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { CLAIM, press, wireRetainedClaim } from '../helpers/retainedClaimDialogWorld.js';
import { repoRoot } from '../helpers/sourceScan.js';
import { expectedMemberKinds, storeMemberKinds } from '../helpers/storeMemberKinds.js';

let compiler;
let createAlchemyStore;

function concreteRecipe(id, name, concrete, resultName = 'Result') {
  const groups = Object.entries(concrete).map(([componentId, quantity]) => ({
    options: [{ componentId, name: componentId, img: null, quantity }],
  }));
  return {
    id,
    name,
    img: null,
    concrete,
    result: { componentId: `${id}-out`, name: resultName, img: null, quantity: 1 },
    signatureSummary: [{ setId: `${id}-set`, groups, essences: [], result: null }],
  };
}

function richRecipe(id, name) {
  return {
    id,
    name,
    img: null,
    concrete: null, // rich signature -> fail-safe to untried
    result: { componentId: `${id}-out`, name: 'Rich', img: null, quantity: 1 },
    signatureSummary: [
      {
        setId: `${id}-set`,
        groups: [{ options: [{ componentId: 'a', name: 'A', img: null, quantity: 1 }, { componentId: 'b', name: 'B', img: null, quantity: 1 }] }],
        essences: [{ id: 'fire', name: 'Fire', icon: null, quantity: 1 }],
        result: null,
      },
    ],
  };
}

function baseListing(overrides = {}) {
  return {
    denied: false,
    selectedActorId: 'pc',
    activeSystemId: 'sys-a',
    activeSystemName: 'Herbalism',
    systems: [{ id: 'sys-a', name: 'Herbalism', img: null, description: '', knownCount: 1, totalCount: 2 }],
    recipes: [concreteRecipe('vigor', 'Elixir of Vigor', { emberroot: 1, springwater: 2 }, 'Vigor')],
    undiscoveredCount: 1,
    components: [
      { componentId: 'emberroot', name: 'Emberroot', img: null, held: 4 },
      { componentId: 'springwater', name: 'Spring Water', img: null, held: 6 },
      { componentId: 'ashsalt', name: 'Ashsalt', img: null, held: 3 },
    ],
    fizzleKeys: [],
    ...overrides,
  };
}

const { lookup } = createLangBackedI18n(repoRoot);
/** Resolve a dotted `lang/en.json` path to its string leaf, or undefined. */
const langLeaf = (key) => (typeof lookup(key) === 'string' ? lookup(key) : undefined);

const slotted = createKeyedI18n({ fillSlots: true }).localize; // the notices fill the token's slots
const REFUSAL = 'FABRICATE.Check.AdditionalDiceRefusal';
const DICE = 'FABRICATE.App.RollPrompt.AdditionalDice';

// Replies in the shapes the command layer serializes and `executePublicBrew` merges.
function brewRun(status) {
  const live = status === 'inProgress' || status === 'waitingTime';
  return { id: 'run-1', status, runRevision: 2, currentStepIndex: live ? 0 : null };
}

function startReply(status = 'inProgress', canExecuteImmediately = true) {
  return serializedOperationResult({
    ...versionedTransitionResult(brewRun(status), { success: true, disposition: 'started' }),
    started: true,
    requiresExecution: status !== 'waitingTime',
    canExecuteImmediately,
  });
}

function executeReply(outcome, options = {}) {
  const status = outcome.success ? 'succeeded' : 'failed';
  return serializedOperationResult(versionedTransitionResult(brewRun(status), outcome), options);
}

function afterStart(settled) {
  const { disposition: _started, createdResultUuids: _none, ...run } = startReply();
  return { ...run, ...settled };
}

function makeServices(overrides = {}) {
  const calls = { list: [], submit: [], notify: [], setSystem: [] };
  let listing = overrides.listing ?? baseListing();
  let alchemySystem = overrides.alchemySystem ?? 'sys-a';
  const services = {
    listAlchemyForActor: async (opts) => {
      calls.list.push(opts);
      return typeof listing === 'function' ? listing(opts) : listing;
    },
    submitAlchemyAttempt:
      overrides.submitAlchemyAttempt ??
      (async (opts) => {
        calls.submit.push(opts);
        return afterStart(executeReply({ success: true, disposition: 'succeeded' }));
      }),
    notify: (message) => calls.notify.push(message),
    craftErrorMessage: () => 'failed',
    // The REAL shipped strings: an echoing stub would hide a missing lang leaf.
    localize: overrides.localize ?? ((key) => langLeaf(key) ?? key),
    getSelectedCraftingActorId: () => overrides.actorId ?? 'pc',
    getCraftingComponentSourceIds: () => overrides.sourceIds ?? [],
    getSelectedAlchemySystemId: () => alchemySystem,
    setSelectedAlchemySystemId: (id) => {
      calls.setSystem.push(id);
      alchemySystem = id;
    },
  };
  return {
    services,
    calls,
    setListing: (next) => {
      listing = next;
    },
  };
}

async function loadedStore(setup = {}) {
  const harness = makeServices(setup);
  const store = createAlchemyStore({ services: harness.services });
  await store.load();
  flushSync();
  return { store, ...harness };
}

const ALCHEMY_STORE_SHAPE = {
  getters: [
    'activeSystemId', 'benchChips', 'benchEmpty', 'benchEssences', 'benchKey', 'brewEnabled',
    'brewInFlight', 'canSwitch', 'componentSearch', 'components', 'denied', 'error',
    'hasOwnedComponents', 'knownCount', 'knownRecipes', 'lastBrew', 'listing', 'loadedOnce',
    'loading', 'missing', 'mode', 'needsChooser', 'search', 'selectedRecipe', 'selectedRecipeId',
    'systems', 'target', 'undiscoveredCount',
  ],
  methods: [
    'add', 'brew', 'chooseSystem', 'clear', 'load', 'removeAll', 'removeOne', 'selectRecipe',
    'setComponentSearch', 'setSearch', 'signatureKey', 'switchDiscipline',
  ],
};

describe('alchemyStore', () => {
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-alchemy-store-');
    compiler.copyPlain('src/utils/alchemySignatureKey.js');
    // The authority-refusal wording the brew path falls back to. A
    // dependency the store imports but the compiler does not copy CANCELS this suite.
    compiler.copyPlain('src/ui/presenters/journalRunReasons.js');
    // The additional-dice notice a brew raises, and its import closure.
    for (const module of [
      'src/ui/presenters/additionalDicePrompt.js',
      'src/systems/additionalDiceReach.js',
      'src/systems/countTriggerReach.js',
      'src/systems/countEvaluation.js',
      'src/systems/checkEvaluation.js',
      'src/systems/expressionReader.js',
      'src/systems/checkTarget.js',
      'src/systems/normalize/checkEvaluation.js',
      'src/utils/fillPlaceholders.js',
      'src/utils/localizeWithFallback.js',
    ]) {
      compiler.copyPlain(module);
    }
    compiler.copyPlain('src/ui/svelte/stores/alchemyBrewBanner.js');
    compiler.compile('src/ui/svelte/stores/browseListing.svelte.js');
    ({ createAlchemyStore } = await compiler.load('src/ui/svelte/stores/alchemyStore.svelte.js'));
  });

  after(() => compiler.cleanup());

  it('returns exactly the 40 public members the alchemy view reads, each still a getter', () => {
    const store = createAlchemyStore({ services: makeServices().services });
    const shape = expectedMemberKinds(ALCHEMY_STORE_SHAPE);

    assert.deepEqual(Object.keys(store).sort(), Object.keys(shape));
    assert.deepEqual(storeMemberKinds(store), shape);
  });

  it('loads the listing scoped to the active system and sets loadedOnce', async () => {
    const { store, calls } = await loadedStore();
    assert.equal(store.loadedOnce, true);
    assert.equal(store.knownCount, 1);
    assert.equal(store.undiscoveredCount, 1);
    assert.equal(calls.list[0].craftingSystemId, 'sys-a');
  });

  it('is `empty` with an empty bench and Brew disabled', async () => {
    const { store } = await loadedStore();
    assert.equal(store.mode, 'empty');
    assert.equal(store.brewEnabled, false);
  });

  it('empty inventory -> empty mode + Brew disabled', async () => {
    const { store } = await loadedStore({ listing: baseListing({ components: [] }) });
    assert.equal(store.components.length, 0);
    assert.equal(store.mode, 'empty');
    assert.equal(store.brewEnabled, false);
  });

  it('selecting a known concrete recipe auto-loads its signature and reads `ready`', async () => {
    const { store } = await loadedStore();
    store.selectRecipe('vigor');
    flushSync();
    assert.deepEqual(
      Object.fromEntries(store.benchChips.map((c) => [c.componentId, c.qty])),
      { emberroot: 1, springwater: 2 }
    );
    assert.equal(store.mode, 'ready');
    assert.equal(store.target.id, 'vigor');
    assert.equal(store.brewEnabled, true);
  });

  it('a strict subset of the selected recipe reads `assembling` with the still-needed rows', async () => {
    const { store } = await loadedStore();
    store.selectRecipe('vigor');
    flushSync();
    store.removeOne('springwater'); // now emberroot:1, springwater:1 -> subset
    flushSync();
    assert.equal(store.mode, 'assembling');
    assert.equal(store.brewEnabled, false, 'assembling cannot brew');
    assert.deepEqual(store.missing, [{ componentId: 'springwater', name: 'Spring Water', img: null, need: 1 }]);
  });

  it('the 1x vs 2x quantity boundary flips assembling -> ready', async () => {
    const { store } = await loadedStore();
    store.selectRecipe('vigor');
    flushSync();
    store.removeOne('springwater'); // springwater:1 (short) -> assembling
    flushSync();
    assert.equal(store.mode, 'assembling');
    store.add('springwater'); // back to springwater:2 -> ready
    flushSync();
    assert.equal(store.mode, 'ready');
  });

  it('a bench matching NO known concrete recipe reads `untried` (undiscovered -> untried)', async () => {
    // ashsalt is owned but no KNOWN recipe uses it; this is exactly the case of an
    // undiscovered recipe or a never-tried dead-end -> both present as untried.
    const { store } = await loadedStore();
    store.add('ashsalt');
    flushSync();
    assert.equal(store.mode, 'untried');
    assert.equal(store.brewEnabled, true, 'the player can experiment');
  });

  it('a remembered fizzle flips untried -> no-reaction', async () => {
    const { store } = await loadedStore({ listing: baseListing({ fizzleKeys: ['ashsalt:1'] }) });
    store.add('ashsalt');
    flushSync();
    assert.equal(store.mode, 'no-reaction');
    assert.equal(store.brewEnabled, true, 'the player may experiment anyway');
  });

  it('a rich-signature known recipe fails safe to `untried` (never a false ready/assembling)', async () => {
    const listing = baseListing({
      recipes: [richRecipe('volatile', 'Volatile Elixir')],
      components: [{ componentId: 'a', name: 'A', img: null, held: 2 }],
    });
    const { store } = await loadedStore({ listing });
    store.selectRecipe('volatile');
    flushSync();
    // No auto-fill (concrete is null) and no false ready/assembling.
    assert.equal(store.benchEmpty, true);
    store.add('a');
    flushSync();
    assert.equal(store.mode, 'untried');
  });

  it('a known recipe whose components are no longer held cannot assemble (zero availability)', async () => {
    const listing = baseListing({
      recipes: [concreteRecipe('vigor', 'Elixir of Vigor', { emberroot: 1, springwater: 2 })],
      components: [], // owns none
    });
    const { store } = await loadedStore({ listing });
    store.selectRecipe('vigor');
    flushSync();
    assert.equal(store.benchEmpty, true, 'nothing auto-fills when unheld');
    assert.equal(store.mode, 'empty');
  });

  it('duplicate/identical learned signatures fail safe to `untried` (the engine fizzles)', async () => {
    // Identical signatures are rejected at enable time, and a non-unique maximum fizzles.
    const listing = baseListing({
      recipes: [
        concreteRecipe('first', 'First Brew', { emberroot: 1 }, 'A'),
        concreteRecipe('second', 'Second Brew', { emberroot: 1 }, 'B'),
      ],
    });
    const { store } = await loadedStore({ listing });
    store.add('emberroot');
    flushSync();
    assert.equal(store.mode, 'untried', 'a non-unique maximum yields no confident ready');
    assert.equal(store.target, null);
  });

  it('a bench that is a superset of one concrete and EQUALS another reads `ready` for the most-specific', async () => {
    // A={emberroot} ⊂ B={emberroot, springwater}. A bench {emberroot, springwater}
    // contains both; the most-specific (B) must win — never a false ready for A.
    const listing = baseListing({
      recipes: [
        concreteRecipe('base', 'Base Brew', { emberroot: 1 }, 'A'),
        concreteRecipe('super', 'Super Brew', { emberroot: 1, springwater: 1 }, 'B'),
      ],
    });
    const { store } = await loadedStore({ listing });
    store.add('emberroot');
    flushSync();
    assert.equal(store.target?.id, 'base', '{emberroot} alone → the base recipe');
    store.add('springwater');
    flushSync();
    assert.equal(store.mode, 'ready');
    assert.equal(store.target?.id, 'super', '{emberroot,springwater} → the most-specific superset recipe');
  });

  // The client prediction MUST name the same recipe the engine brews.
  it('the store prediction agrees with the engine most-specific pick', async () => {
    const componentIds = ['c1', 'c2', 'c3'];
    // Engine side.
    const engineComponents = componentIds.map((id) => ({
      id,
      name: id,
      tags: [],
      registeredItemUuid: `Item.${id}`,
      originItemUuid: `Item.${id}`,
    }));
    const engineRecipe = (id, ids) => ({
      id,
      name: id,
      craftingSystemId: 'sys-a',
      enabled: true,
      ingredientSets: [
        {
          id: `${id}-set`,
          ingredientGroups: ids.map((cid) => ({
            id: `${id}-${cid}`,
            options: [{ match: { type: 'component', componentId: cid } }],
          })),
          essences: {},
        },
      ],
      resultGroups: [{ id: 'rg1', name: 'Result', results: [] }],
      getExecutionSteps: () => [],
    });
    const engineRecipes = [engineRecipe('base', ['c1', 'c2']), engineRecipe('super', ['c1', 'c2', 'c3'])];
    const engine = new CraftingEngine({ getRecipes: () => [] });
    const validator = new SignatureValidator({
      getSystem: () => null,
      getRecipesForSystem: () => [],
      getComponentsForSystem: () => engineComponents,
    });
    const enginePick = (ids) => {
      const submissions = ids.map((id) => ({
        uuid: `Item.${id}`,
        _stats: { compendiumSource: `Item.${id}` },
        flags: {},
      }));
      const result = engine['_matchAlchemySignature'](
        toAlchemyRecords(submissions, engineComponents, undefined),
        engineRecipes,
        engineComponents,
        validator,
        {}
      );
      return result.matched ? result.recipe.id : null;
    };

    // Store side: the same recipe family projected as concrete listing recipes.
    const listing = baseListing({
      recipes: [
        concreteRecipe('base', 'Base Brew', { c1: 1, c2: 1 }, 'Base'),
        concreteRecipe('super', 'Super Brew', { c1: 1, c2: 1, c3: 1 }, 'Super'),
      ],
      components: componentIds.map((id) => ({ componentId: id, name: id, img: null, held: 4 })),
    });
    const { store } = await loadedStore({ listing });

    const storePick = (ids) => {
      store.clear();
      for (const id of ids) store.add(id);
      flushSync();
      return store.target?.id ?? null;
    };

    for (const bench of [['c1', 'c2'], ['c1', 'c2', 'c3']]) {
      assert.equal(
        storePick(bench),
        enginePick(bench),
        `client and engine must agree for bench {${bench.join(',')}}`
      );
    }
  });

  it('Switch discipline resets bench / selection / last-brew / search and reloads', async () => {
    const { store, calls } = await loadedStore({
      listing: baseListing({
        systems: [
          { id: 'sys-a', name: 'A', img: null, description: '', knownCount: 1, totalCount: 1 },
          { id: 'sys-b', name: 'B', img: null, description: '', knownCount: 0, totalCount: 1 },
        ],
      }),
    });
    store.selectRecipe('vigor');
    store.setSearch('vig');
    flushSync();
    assert.equal(store.canSwitch, true);
    store.switchDiscipline();
    flushSync();
    assert.equal(store.selectedRecipeId, null);
    assert.equal(store.benchEmpty, true);
    assert.equal(store.search, '');
    assert.equal(store.lastBrew, null);
    assert.ok(calls.setSystem.includes(''), 'active system is cleared on switch');
  });

  it('choosing a discipline scopes the reload to that system id', async () => {
    const { store, calls } = await loadedStore({
      alchemySystem: '',
      listing: baseListing({
        activeSystemId: null,
        systems: [
          { id: 'sys-a', name: 'A', img: null, description: '', knownCount: 0, totalCount: 1 },
          { id: 'sys-b', name: 'B', img: null, description: '', knownCount: 0, totalCount: 1 },
        ],
      }),
    });
    assert.equal(store.needsChooser, true);
    store.chooseSystem('sys-b');
    flushSync();
    await Promise.resolve();
    assert.ok(calls.list.some((opts) => opts.craftingSystemId === 'sys-b'));
  });

  it('exactly one discipline auto-enters (no chooser)', async () => {
    const { store, calls } = await loadedStore({
      alchemySystem: '',
      listing: baseListing({ systems: [{ id: 'sys-a', name: 'A', img: null, description: '', knownCount: 1, totalCount: 1 }] }),
    });
    assert.equal(store.needsChooser, false);
    assert.equal(store.activeSystemId, 'sys-a');
    assert.ok(calls.setSystem.includes('sys-a'));
  });

  it('a quiet pass a loud load overtook commits nothing, and leaves loading to the loud pass', async () => {
    const pending = [];
    const harness = makeServices({
      alchemySystem: '',
      listing: () => new Promise((resolve) => pending.push(() => resolve(baseListing()))),
    });
    const store = createAlchemyStore({ services: harness.services });

    const quietPass = store.load(true);
    const loudPass = store.load();
    flushSync();
    assert.equal(store.loading, true, 'the loud pass raised loading');

    pending[0]();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(pending.length, 2, 'the overtaken quiet pass commits, so auto-enters, nothing');
    assert.equal(store.loading, true, 'and leaves loading alone');

    pending[1]();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(pending.length, 3, 'the loud pass auto-entered the sole discipline');
    pending[2]();
    await Promise.all([quietPass, loudPass]);
    flushSync();
    assert.equal(store.loading, false, 'the loud pass clears loading in its own finally');
  });

  it('brew submits the expanded bench, clears it, and banners a discovery', async () => {
    const harness = makeServices();
    // After the brew, reload reveals the newly-learned recipe.
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    store.add('ashsalt'); // untried, 2x ashsalt
    flushSync();
    harness.setListing(
      baseListing({
        recipes: [
          concreteRecipe('vigor', 'Elixir of Vigor', { emberroot: 1, springwater: 2 }, 'Vigor'),
          concreteRecipe('smoke', 'Smoke Bomb', { ashsalt: 2 }, 'Smoke'),
        ],
        undiscoveredCount: 0,
      })
    );
    await store.brew();
    flushSync();
    assert.deepEqual(harness.calls.submit[0].submittedComponentIds, ['ashsalt', 'ashsalt']);
    assert.equal(harness.calls.submit[0].interactive, true);
    assert.equal(store.benchEmpty, true, 'the bench clears after a brew');
    assert.equal(store.lastBrew.status, 'success');
    assert.equal(store.lastBrew.discovered, 'Smoke Bomb');
  });

  it('raises one additional-dice notice for a refused brew and returns it quietly', async () => {
    const replies = [
      {
        success: false,
        cancelled: true, data: { boughtDice: { count: 5 } },
        additionalDiceRefusal: 'spendUnconfirmed',
        additionalDiceNotice: { dice: 1, limit: 1, available: 2, label: '', source: 'path' },
      },
      {
        success: false,
        misconfigured: true,
        message: 'The check is misconfigured.',
        data: { boughtDice: { count: 2, source: 'macro' } },
      },
      { success: false, cancelled: true },
    ];
    const harness = makeServices({ localize: slotted, submitAlchemyAttempt: async () => replies.shift() });
    const actor = { id: 'pc', name: 'Brenna' };
    harness.services.getCraftingSourceActors = () => [actor];
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    const brewOnce = async () => {
      store.add('ashsalt');
      flushSync();
      return store.brew();
    };
    const refused = await brewOnce();
    assert.equal(refused.cancelled, true);
    assert.deepEqual(harness.calls.notify, [
      rendered(`${REFUSAL}.SpendUnconfirmedUnlabelled`, { actor: actor.name, n: 1 }),
    ]);
    assert.equal(store.lastBrew, null, 'a refused brew records no banner');
    await brewOnce();
    assert.equal(harness.calls.notify[1], rendered(`${DICE}.SpentUnlabelled`, { n: 2 }));
    const before = harness.calls.notify.length;
    assert.equal((await brewOnce()).cancelled, true, 'positive control: the dismissal ran');
    assert.equal(harness.calls.notify.length, before, 'a dismissal raises nothing');
  });

  it('raises one warning for a Journal-shaped refused brew, and banners its reason', async () => {
    const notice = { label: 'Focus', source: 'path', actorName: 'Brenna' };
    const sentence = rendered(`${REFUSAL}.SpendUnconfirmed`, { actor: notice.actorName, resource: notice.label, n: 1 });
    const replies = [
      {
        success: false,
        reason: 'additional-dice-refused',
        additionalDiceRefusal: 'spendUnconfirmed',
        additionalDiceNotice: { dice: 1, ...notice },
      },
      {
        success: false,
        reason: 'roll-unavailable',
        message: 'The check is misconfigured.',
        boughtDice: 2,
        additionalDiceNotice: { dice: 2, ...notice },
      },
    ];
    const harness = makeServices({ localize: slotted, submitAlchemyAttempt: async () => replies.shift() });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    const brewOnce = async () => {
      store.add('ashsalt');
      flushSync();
      await store.brew();
      flushSync();
    };
    await brewOnce();
    assert.deepEqual(harness.calls.notify, [sentence], 'one warning, worded by its reason');
    assert.deepEqual([store.lastBrew.status, store.lastBrew.message], ['refused', sentence]);
    await brewOnce();
    assert.deepEqual(harness.calls.notify.slice(1), [
      rendered(`${DICE}.Spent`, { n: 2, resource: notice.label }),
      'The check is misconfigured.',
    ]);
  });

  it('a fizzled brew banners a no-reaction (no discovery) and runs no roll expectation', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => ({ success: false, disposition: 'no-match', message: 'FIZZLE', consumed: true }),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();
    assert.equal(store.lastBrew.status, 'no-match-fizzle');
    assert.equal(store.lastBrew.discovered, null);
    assert.equal(store.benchEmpty, true);
  });

  // A `success: false` with no disposition is a started run, not a fizzle.
  it('a started time-gated brew banners as brewing, not as a fizzle, and toasts nothing', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => ({
        success: false,
        results: null,
        disposition: 'timed-start',
        message: 'Step "Brew" is still in progress (3600s remaining)',
      }),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();
    assert.equal(store.lastBrew.status, 'brewing');
    assert.equal(
      store.lastBrew.message,
      '',
      'the untranslated engine string must not reach the banner'
    );
    assert.deepEqual(harness.calls.notify ?? [], [], 'a started brew is not an error to toast');
    assert.equal(store.benchEmpty, true);
  });

  // A `{success: false, reason}` with no `message` is an authority refusal, not a fizzle.
  it('banners and toasts an authority refusal instead of reporting a fizzle', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => ({ success: false, reason: 'ledger-missing' }),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();

    const expected = langLeaf('FABRICATE.App.Journal.Actions.LedgerMissing');
    assert.equal(store.lastBrew.status, 'refused', 'a refusal is not a no-reaction fizzle');
    assert.equal(store.lastBrew.message, expected, 'the banner carries the worded reason');
    assert.deepEqual(harness.calls.notify, [expected], 'a refused brew is never silent');
  });

  // A failed CHECK is an outcome, not "no reaction" and not an error.
  it('banners a resolved failed check as its own outcome rather than a fizzle', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => ({
        success: false,
        runId: 'run-1',
        status: 'failed',
        runRevision: 2,
        reason: null,
        message: null,
        disposition: 'failed',
        terminal: true,
      }),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();

    assert.equal(store.lastBrew.status, 'check-failed', 'the bench reacted; the check failed');
    assert.notEqual(store.lastBrew.status, 'no-match-fizzle');
    assert.notEqual(store.lastBrew.status, 'refused', 'and it is not a refusal either');
    assert.equal(store.lastBrew.message, '', 'the banner words itself from the status');
    assert.deepEqual(harness.calls.notify, [], 'an outcome with a banner needs no error toast');
  });

  it('keeps a failure that AWARDED its reserved results on the produced-on-failure banner', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => ({
        success: false,
        results: [{ name: 'Sludge' }],
        disposition: 'produced-on-failure',
      }),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();

    assert.equal(store.lastBrew.status, 'produced-on-failure', 'the awarded failure keeps its banner');
  });

  it('never passes a non-string to notify on a refused or failed brew', async () => {
    const shapes = [
      { success: false, reason: 'command-timeout' },
      { success: false, reason: 'a-reason-nobody-mapped' },
      { success: false, reason: 'ledger-missing', message: 42 },
      { success: false, message: 'Plain engine failure' },
    ];
    for (const shape of shapes) {
      const harness = makeServices({ submitAlchemyAttempt: async () => shape });
      const store = createAlchemyStore({ services: harness.services });
      await store.load();
      flushSync();
      store.add('ashsalt');
      flushSync();
      await store.brew();
      flushSync();
      const label = JSON.stringify(shape);
      assert.equal(harness.calls.notify.length, 1, `one notification for ${label}`);
      assert.equal(typeof harness.calls.notify[0], 'string', `a string for ${label}`);
      assert.notEqual(harness.calls.notify[0], 'undefined', `never "undefined" for ${label}`);
      assert.equal(typeof store.lastBrew.message, 'string', `a string banner for ${label}`);
    }
  });

  it('removeAll deletes every placed unit of a component (removes the key)', async () => {
    const { store } = await loadedStore();
    store.add('ashsalt');
    store.add('ashsalt');
    flushSync();
    assert.equal(store.benchChips.find((c) => c.componentId === 'ashsalt').qty, 2);
    store.removeAll('ashsalt');
    flushSync();
    assert.equal(store.benchEmpty, true, 'removeAll clears the whole stack');
  });

  it('componentSearch filters the owned-component inventory by name; hasOwnedComponents ignores the filter', async () => {
    const { store } = await loadedStore();
    assert.equal(store.hasOwnedComponents, true);
    assert.equal(store.components.length, 3);
    store.setComponentSearch('ash');
    flushSync();
    assert.deepEqual(store.components.map((c) => c.componentId), ['ashsalt']);
    assert.equal(store.hasOwnedComponents, true, 'ownership is independent of the search filter');
    assert.equal(store.componentSearch, 'ash');
    store.setComponentSearch('');
    flushSync();
    assert.equal(store.components.length, 3, 'clearing the search restores the full list');
  });

  it('left-click add respects the owned availability cap', async () => {
    const { store } = await loadedStore({
      listing: baseListing({ components: [{ componentId: 'ashsalt', name: 'Ashsalt', img: null, held: 1 }] }),
    });
    store.add('ashsalt');
    store.add('ashsalt'); // second add exceeds the held cap of 1 -> no-op
    flushSync();
    assert.equal(store.benchChips.find((c) => c.componentId === 'ashsalt').qty, 1, 'capped at owned availability');
  });

  it('a dismissed interactive roll is returned quietly (bench preserved)', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => ({ success: false, cancelled: true }),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.selectRecipe('vigor');
    flushSync();
    const result = await store.brew();
    flushSync();
    assert.equal(result.cancelled, true);
    assert.equal(store.benchEmpty, false, 'a cancelled roll leaves the bench intact');
  });

  // The start spent the bench, so the reply reads as the live run it left.
  const INTERRUPTED = 'FABRICATE.App.Alchemy.Banner.Interrupted';
  const liveRunReplies = [
    [
      'a roll dismissed after the start',
      afterStart({ success: false, cancelled: true, reason: 'roll-cancelled' }),
      'interrupted',
      [],
    ],
    [
      'an execute refused after the start',
      afterStart({ success: false, reason: 'stale-run' }),
      'interrupted',
      [INTERRUPTED],
    ],
    ['a start the call did not resolve', startReply('inProgress', false), 'started', []],
    ['a start waiting on world time', startReply('waitingTime', false), 'brewing', []],
  ];
  for (const [label, reply, status, toastKeys] of liveRunReplies) {
    it(`${label} clears the bench and banners the live run as ${status}`, async () => {
      const harness = makeServices({ submitAlchemyAttempt: async () => reply });
      const store = createAlchemyStore({ services: harness.services });
      await store.load();
      flushSync();
      store.selectRecipe('vigor');
      flushSync();
      await store.brew();
      flushSync();
      assert.equal(store.benchEmpty, true, 'the spent bench is cleared');
      assert.equal(store.lastBrew.status, status, 'never a success or a refusal');
      assert.equal(harness.calls.list.length, 2, 'the listing reloads');
      assert.deepEqual(harness.calls.notify, toastKeys.map(langLeaf));
      for (const key of toastKeys) assert.ok(langLeaf(key), `${key} is shipped`);
    });
  }

  it('a brew that throws keeps the bench, reloads, and claims nothing about consumption', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => {
        throw new Error('raw socket failure');
      },
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();
    const worded = langLeaf('FABRICATE.App.Alchemy.Banner.Unknown');
    assert.ok(worded, 'the neutral copy is shipped');
    assert.equal(store.benchEmpty, false, 'the outcome is unknown, so the bench stays');
    assert.equal(harness.calls.list.length, 2, 'holdings refresh');
    assert.deepEqual([store.lastBrew.status, store.lastBrew.message], ['refused', worded]);
    assert.deepEqual(harness.calls.notify, [worded]);
  });

  it('does not switch discipline while a brew is in flight', async () => {
    let settle;
    const system = (id, name) => ({ id, name, img: null, description: '', knownCount: 0 });
    const harness = makeServices({
      listing: baseListing({ systems: [system('sys-a', 'Herbalism'), system('sys-b', 'Venoms')] }),
      submitAlchemyAttempt: () => new Promise((resolve) => (settle = resolve)),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    const brewing = store.brew();
    flushSync();
    store.switchDiscipline();
    flushSync();
    assert.equal(store.activeSystemId, 'sys-a', 'the discipline is kept mid-brew');
    settle(afterStart(executeReply({ success: true, disposition: 'succeeded' })));
    await brewing;
  });

  for (const [success, status] of [
    [true, 'success'],
    [false, 'check-failed'],
  ]) {
    it(`a secretly checked brew that ${success ? 'passed' : 'failed'} reads ${status}`, async () => {
      const reply = afterStart(executeReply({ success }, { secret: true }));
      const harness = makeServices({ submitAlchemyAttempt: async () => reply });
      const store = createAlchemyStore({ services: harness.services });
      await store.load();
      flushSync();
      store.add('ashsalt');
      flushSync();
      await store.brew();
      flushSync();
      assert.equal(store.lastBrew.status, status);
      assert.deepEqual(harness.calls.notify, [], 'a secret outcome raises no refusal toast');
    });
  }

  it('reads a reply with neither reason nor disposition as refused, not a fizzle', async () => {
    const harness = makeServices({
      submitAlchemyAttempt: async () => ({
        success: false,
        results: null,
        message: 'FABRICATE.App.Alchemy.NoIngredients',
        disposition: 'error',
      }),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();
    const worded = langLeaf('FABRICATE.App.Alchemy.NoIngredients');
    assert.ok(worded, 'the key is shipped');
    assert.deepEqual([store.lastBrew.status, store.lastBrew.message], ['refused', worded]);
    assert.deepEqual(harness.calls.notify, [worded]);
  });

  it('a failed version-1 brew that created results reads produced-on-failure', async () => {
    const reply = afterStart(
      executeReply({ success: false, disposition: 'failed', createdResultUuids: ['Item.sludge'] })
    );
    const harness = makeServices({ submitAlchemyAttempt: async () => reply });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    await store.brew();
    flushSync();
    assert.equal(store.lastBrew.status, 'produced-on-failure');
  });

  it('leaves the bench inert while a brew is in flight', async () => {
    let settle;
    const harness = makeServices({
      submitAlchemyAttempt: () => new Promise((resolve) => (settle = resolve)),
    });
    const store = createAlchemyStore({ services: harness.services });
    await store.load();
    flushSync();
    store.add('ashsalt');
    flushSync();
    const brewing = store.brew();
    flushSync();
    assert.equal(store.brewInFlight, true);
    store.add('emberroot');
    store.removeOne('ashsalt');
    store.removeAll('ashsalt');
    store.clear();
    store.selectRecipe('vigor');
    flushSync();
    assert.deepEqual(
      store.benchChips.map((chip) => [chip.componentId, chip.qty]),
      [['ashsalt', 1]]
    );
    settle(afterStart(executeReply({ success: true, disposition: 'succeeded' })));
    await brewing;
  });

  // The only progress signal an essence-authored recipe gets: with no `concrete` multiset
  // its resolution fails safe to `untried`.
  describe('benchEssences (aggregate essence readout)', () => {
    const essenceListing = () =>
      baseListing({
        components: [
          {
            componentId: 'venomgland',
            name: 'Venom Gland',
            img: null,
            held: 4,
            essences: [{ id: 'toxic', name: 'Toxic', icon: 'fas fa-skull', quantity: 2 }],
          },
          {
            componentId: 'springwater',
            name: 'Spring Water',
            img: null,
            held: 4,
            essences: [
              { id: 'water', name: 'Water', icon: 'fas fa-droplet', quantity: 1 },
              { id: 'toxic', name: 'Toxic', icon: 'fas fa-skull', quantity: 1 },
            ],
          },
          { componentId: 'ashsalt', name: 'Ashsalt', img: null, held: 3, essences: [] },
        ],
      });

    it('is empty for an empty bench', async () => {
      const { store } = await loadedStore({ listing: essenceListing() });
      assert.deepEqual(store.benchEssences, []);
    });

    it('multiplies per-unit essences by the placed quantity', async () => {
      const { store } = await loadedStore({ listing: essenceListing() });
      store.add('venomgland');
      store.add('venomgland');
      flushSync();
      assert.deepEqual(
        store.benchEssences.map((e) => [e.id, e.quantity]),
        [['toxic', 4]],
        'Venom Gland x2 at 2 Toxic per unit -> Toxic x4'
      );
    });

    it('sums one essence across different components and sorts by name', async () => {
      const { store } = await loadedStore({ listing: essenceListing() });
      store.add('venomgland'); // Toxic 2
      store.add('springwater'); // Toxic 1 + Water 1
      flushSync();
      assert.deepEqual(
        store.benchEssences.map((e) => [e.id, e.quantity]),
        [
          ['toxic', 3],
          ['water', 1],
        ]
      );
      assert.equal(store.benchEssences[0].icon, 'fas fa-skull', 'carries the essence icon through');
    });

    it('omits components that carry no essences', async () => {
      const { store } = await loadedStore({ listing: essenceListing() });
      store.add('ashsalt');
      flushSync();
      assert.deepEqual(store.benchEssences, [], 'an essence-less component contributes nothing');
    });

    it('drops back out when the component leaves the bench', async () => {
      const { store } = await loadedStore({ listing: essenceListing() });
      store.add('venomgland');
      flushSync();
      assert.equal(store.benchEssences.length, 1);
      store.removeAll('venomgland');
      flushSync();
      assert.deepEqual(store.benchEssences, []);
    });
  });

  // Essence-only recipes resolve off essence TOTALS, mirroring the engine's `>=`
  // rule (`_matchAlchemySignature`) so surplus essences still read as `ready`.
  describe('essence-aware resolution', () => {
    const REQUIREMENT = [
      { id: 'toxic', name: 'Toxic', icon: 'fas fa-skull', quantity: 2 },
      { id: 'water', name: 'Water', icon: 'fas fa-droplet', quantity: 1 },
    ];

    function essenceRecipe(overrides = {}) {
      return {
        id: 'bladevenom',
        name: 'Blade Venom',
        img: null,
        concrete: null,
        essenceRequirement: REQUIREMENT,
        result: { componentId: 'bv', name: 'Blade Venom', img: null, quantity: 1 },
        signatureSummary: [],
        ...overrides,
      };
    }

    function essenceStore(recipe = essenceRecipe()) {
      return loadedStore({
        listing: baseListing({
          recipes: [recipe],
          undiscoveredCount: 0,
          components: [
            {
              componentId: 'venomgland',
              name: 'Venom Gland',
              img: null,
              held: 4,
              essences: [{ id: 'toxic', name: 'Toxic', icon: 'fas fa-skull', quantity: 2 }],
            },
            {
              componentId: 'voidichor',
              name: 'Void Ichor',
              img: null,
              held: 4,
              essences: [{ id: 'water', name: 'Water', icon: 'fas fa-droplet', quantity: 1 }],
            },
          ],
        }),
      });
    }

    it('is `ready` when the bench essence totals meet the requirement exactly', async () => {
      const { store } = await essenceStore();
      store.add('venomgland'); // Toxic 2
      store.add('voidichor'); // Water 1
      flushSync();
      assert.equal(store.mode, 'ready');
      assert.equal(store.target.id, 'bladevenom');
      assert.equal(store.brewEnabled, true);
    });

    it('is still `ready` with SURPLUS essences (engine matches with >=)', async () => {
      const { store } = await essenceStore();
      store.add('venomgland');
      store.add('venomgland'); // Toxic 4 (surplus)
      store.add('voidichor'); // Water 1
      flushSync();
      assert.equal(store.mode, 'ready', 'surplus essences must not fall back to untried');
    });

    it('is `untried` when the requirement is unmet and nothing is selected', async () => {
      const { store } = await essenceStore();
      store.add('venomgland'); // Toxic 2, no Water
      flushSync();
      assert.equal(store.mode, 'untried');
      assert.equal(store.brewEnabled, true, 'an unmet bench can still be experimented with');
    });

    it('is `assembling` toward a SELECTED essence recipe, reporting the shortfall', async () => {
      const { store } = await essenceStore();
      store.selectRecipe('bladevenom');
      flushSync();
      store.add('venomgland'); // Toxic 2 of 2, Water 0 of 1
      flushSync();
      assert.equal(store.mode, 'assembling');
      assert.deepEqual(
        store.missing.map((row) => [row.componentId, row.need]),
        [['water', 1]],
        'only the unmet essence is still needed'
      );
    });

    it('selecting an essence recipe does not auto-fill the bench', async () => {
      const { store } = await essenceStore();
      store.selectRecipe('bladevenom');
      flushSync();
      assert.equal(store.benchEmpty, true, 'no unique component solution -> never guess');
      assert.equal(store.mode, 'empty');
    });

    it('never emits a false `ready` for a set mixing groups with essences', async () => {
      // The builder projects `essenceRequirement: null` for such a set, so even a
      // bench that satisfies the essence half must fail safe to `untried`.
      const { store } = await essenceStore(essenceRecipe({ essenceRequirement: null }));
      store.add('venomgland');
      store.add('voidichor');
      flushSync();
      assert.equal(store.mode, 'untried');
    });
  });

  // A refusal the retained claim causes: a GM is offered the release prompt before the brew returns.
  describe('a brew refused by a retained claim', () => {
    const REFUSED = { success: false, reason: 'recovery-required' };
    const refusalText = langLeaf('FABRICATE.App.Journal.Actions.ClaimRetained');
    const releasedText = langLeaf('FABRICATE.App.Journal.Recovery.Released');
    const dialogFailure = () => {
      throw new Error('dialog failed');
    };

    /** Brew once from a recipe-loaded bench against a world answering `reply`. */
    async function inWorld({ reply = REFUSED, seam = true, ...wiring } = {}, body) {
      const calls = { started: 0 };
      const harness = makeServices({
        submitAlchemyAttempt: async () => {
          calls.started += 1;
          return reply;
        },
      });
      const world = seam ? wireRetainedClaim(harness.services, wiring) : null;
      try {
        const store = createAlchemyStore({ services: harness.services });
        await store.load();
        store.selectRecipe('vigor');
        flushSync();
        await body({ store, world, notify: harness.calls.notify, started: calls });
      } finally {
        world?.restore();
      }
    }

    for (const [label, disposition] of [
      ['checked', 'reconciled'],
      ['abandoned', 'abandoned'],
    ]) {
      it(`records ${label} as the release, and notifies the refusal first`, async () => {
        await inWorld({ answer: press(disposition) }, async ({ store, world, notify }) => {
          const result = await store.brew();
          flushSync();
          assert.equal(result.reason, 'recovery-required');
          assert.equal(world.dialogs.length, 1);
          assert.deepEqual(world.reconciles, [{ claimId: CLAIM.claimId, disposition }]);
          assert.deepEqual(notify, [refusalText, releasedText]);
        });
      });
    }

    it('keeps the bench and the selection, because nothing was spent', async () => {
      await inWorld({ answer: press('cancel') }, async ({ store }) => {
        await store.brew();
        flushSync();
        assert.equal(store.benchEmpty, false);
        assert.equal(store.selectedRecipeId, 'vigor');
      });
    });

    it('still clears the bench when a started run was refused at its execute', async () => {
      const reply = afterStart({ success: false, reason: 'recovery-required' });
      await inWorld({ reply, answer: press('reconciled') }, async ({ store, world, notify }) => {
        await store.brew();
        flushSync();
        assert.equal(store.benchEmpty, true, 'the start spent the bench');
        assert.equal(store.selectedRecipeId, null);
        assert.equal(world.dialogs.length, 1, 'the merged refusal still prompts');
        assert.equal(world.reconciles.length, 1);
        assert.equal(notify.length, 2, 'the refusal, then the release');
      });
    });

    for (const [label, answer] of [
      ['Cancel', press('cancel')],
      ['closing the window', (options) => options.close?.()],
    ]) {
      it(`records nothing on ${label}`, async () => {
        await inWorld({ answer }, async ({ store, world, notify }) => {
          await store.brew();
          assert.equal(world.dialogs.length, 1);
          assert.deepEqual(world.reconciles, []);
          assert.deepEqual(notify, [refusalText]);
        });
      });
    }

    for (const [label, wiring] of [
      ['a player or a GM with no claim, whose seam answers null', { claim: null }],
      ['a bag without the seam', { seam: false }],
    ]) {
      it(`shows ${label} only the refusal`, async () => {
        await inWorld({ ...wiring, answer: press('reconciled') }, async ({ store, world, notify }) => {
          await store.brew();
          assert.deepEqual(world?.dialogs ?? [], []);
          assert.deepEqual(notify, [refusalText]);
        });
      });
    }

    for (const reason of ['claim-held', 'ledger-missing', 'reconstruction-failed']) {
      it(`opens no dialog for a ${reason} refusal, even with a claim cached`, async () => {
        await inWorld({ reply: { success: false, reason }, answer: press('reconciled') }, async ({ store, world, notify }) => {
          await store.brew();
          assert.deepEqual(world.dialogs, []);
          assert.equal(notify.length, 1, 'only the refusal toast');
        });
      });
    }

    for (const [label, reply] of [
      ['a success', afterStart(executeReply({ success: true, disposition: 'succeeded' }))],
      ['a resolved failed check', afterStart(executeReply({ success: false, disposition: 'failed' }))],
    ]) {
      it(`opens no dialog for ${label}`, async () => {
        await inWorld({ reply, answer: press('reconciled') }, async ({ store, world }) => {
          await store.brew();
          assert.deepEqual(world.dialogs, []);
        });
      });
    }

    it('starts one brew and opens one dialog for a second press while the dialog is open', async () => {
      await inWorld({}, async ({ store, world, started }) => {
        const first = store.brew();
        await new Promise((resolve) => setTimeout(resolve, 0));
        assert.equal(world.dialogs.length, 1, 'the prompt is open');
        assert.equal(await store.brew(), null, 'the second press is refused');
        assert.equal(started.started, 1);
        assert.equal(world.dialogs.length, 1);
        press('cancel')(world.dialogs[0]);
        await first;
        flushSync();
        assert.equal(store.brewInFlight, false);
      });
    });

    it('raises no second toast when the dialog fails, and frees the brew', async () => {
      const consoleError = console.error;
      const logged = [];
      console.error = (...args) => {
        logged.push(args);
      };
      try {
        await inWorld({ answer: dialogFailure }, async ({ store, world, notify }) => {
          const result = await store.brew();
          flushSync();
          assert.equal(result.reason, 'recovery-required', 'the refusal is still what comes back');
          assert.deepEqual(notify, [refusalText], 'a plain refusal is never re-reported as unknown');
          assert.equal(world.dialogs.length, 1, 'the dialog was attempted once');
          assert.equal(logged.length, 1, 'the failure is logged once');
          assert.equal(store.brewInFlight, false);
          assert.equal(store.benchEmpty, false);
        });
      } finally {
        console.error = consoleError;
      }
    });

    // The banner reads "A GM must release it", which is false once the claim is released.
    it('clears the refusal banner once the claim is released', async () => {
      await inWorld({ answer: press('reconciled') }, async ({ store }) => {
        await store.brew();
        flushSync();
        assert.equal(store.lastBrew, null);
      });
    });

    for (const [label, wiring] of [
      ['the GM cancels', { answer: press('cancel') }],
      [
        'the authority refuses the release',
        {
          answer: press('reconciled'),
          reconcile: async () => ({ success: false, reason: 'claim-held' }),
        },
      ],
    ]) {
      it(`keeps the refusal banner when ${label}`, async () => {
        await inWorld(wiring, async ({ store }) => {
          await store.brew();
          flushSync();
          assert.deepEqual([store.lastBrew.status, store.lastBrew.message], ['refused', refusalText]);
        });
      });
    }
  });
});
