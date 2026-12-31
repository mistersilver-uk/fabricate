import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES
} from '../helpers/svelte-component-harness.js';
import {
  craftability,
  essenceCraftability,
  fakeCraftingStore,
  listing,
  multiStepRecipe,
  recipe
} from '../helpers/crafting-fixtures.js';
import { assertIdentityHeader, primaryButtons } from '../helpers/playerDetailHeaderAssertions.js';
import { assertViewErrorTreatment } from '../helpers/playerViewStateAssertions.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-view-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte'
});

function services(store, extra = {}) {
  return { crafting: store, craftingSources: null, actorBar: null, ...extra };
}

describe('CraftingView mounted behavior', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('renders the loading state before the first load resolves', async () => {
    const store = fakeCraftingStore({ loading: true, loadedOnce: false, recipes: [] });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-crafting-state="loading"]'), 'loading state shown');
    assert.ok(target.querySelector('[data-crafting-state="populated"]') === null);
  });

  it('announces the loading root as busy, and does not once the view is ready', async () => {
    // Asserted on the RENDERED DOM.
    const loading = await harness.mount({
      services: services(fakeCraftingStore({ loading: true, loadedOnce: false, recipes: [] })),
    });
    const loadingRoot = loading.querySelector('[data-crafting-state="loading"]');
    assert.equal(loadingRoot.getAttribute('aria-busy'), 'true', 'the loading root is busy');
    assert.ok(
      loadingRoot.textContent.includes('FABRICATE.App.Crafting.Loading'),
      'and a VISIBLE label states what is loading'
    );

    harness.remount();
    const ready = await harness.mount({ services: services(fakeCraftingStore({ recipes: [recipe()] })) });
    assert.ok(ready.querySelector('[data-crafting-state="populated"]'), 'the ready view is populated');
    assert.ok(!ready.querySelector('[aria-busy]'), 'nothing in the ready view claims to be busy');
  });

  it('renders the error state when the store reports an error', async () => {
    const store = fakeCraftingStore({ error: 'boom', recipes: [] });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-crafting-state="error"]'), 'error state shown');
    assertViewErrorTreatment(target.querySelector('[data-crafting-state="error"]'), {
      view: 'crafting view',
      message: 'FABRICATE.App.Crafting.Error'
    });
  });

  it('renders the no-actor state when the listing has no selected actor', async () => {
    const store = fakeCraftingStore({ recipes: [], listing: listing([], { selectedActorId: null }) });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-crafting-state="no-actor"]'), 'no-actor state shown');
    assert.ok(target.querySelector('[data-crafting-state="empty"]') === null);
  });

  it('renders the empty state when an actor is selected but has no recipes', async () => {
    const store = fakeCraftingStore({ recipes: [] });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-crafting-state="empty"]'), 'empty state shown');
  });

  it('renders the populated 3-column layout with a recipe', async () => {
    const store = fakeCraftingStore({ recipes: [recipe()] });
    const target = await harness.mount({ services: services(store) });

    assert.ok(target.querySelector('[data-crafting-state="loading"]') === null, 'loading cleared');
    assert.ok(target.querySelector('[data-crafting-state="populated"]'), 'populated layout shown');
    assert.ok(target.querySelector('.crafting-view-column-left'), 'left column present');
    assert.ok(target.querySelector('.crafting-view-column-center'), 'center column present');
    assert.ok(target.querySelector('.crafting-view-column-right'), 'right column present');
    // The browser lists the recipe and the detail dispatcher resolves the body.
    assert.ok(target.querySelector('[data-recipe-id="recipe-1"]'), 'recipe row rendered in browser');
    assert.ok(target.querySelector('[data-crafting-detail-state="selected"]'), 'detail shows the selected recipe');
  });

  it('shows the shopping list in the right column by default (no completed run)', async () => {
    const store = fakeCraftingStore({ recipes: [recipe()] });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-crafting-shopping]'), 'shopping list rendered');
    assert.ok(
      target.querySelector('[data-crafting-run-summary]') === null,
      'no run summary without a result'
    );
  });

  it('swaps the right column to the run summary once the selected recipe has a roll result', async () => {
    const built = recipe();
    const store = fakeCraftingStore({
      recipes: [built],
      lastRollResult: { 'recipe-1': { success: true, results: [{ name: 'Healing Potion', img: null, system: { quantity: 1 } }] } }
    });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-crafting-run-summary]'), 'run summary rendered for a completed run');
    assert.ok(
      target.querySelector('[data-crafting-shopping]') === null,
      'shopping list hidden while the run summary is shown'
    );
  });

  it('a started workpiece shows no run summary, and Continue opens that run in the Journal', async () => {
    const opened = [];
    const workpiece = {
      runId: 'run-9',
      stepIndex: 0,
      stepName: 'Rough',
      stepCount: 1,
      counters: [],
      nextSession: 1
    };
    const store = fakeCraftingStore({
      recipes: [recipe({ modeToken: 'iterative', iterative: { goal: {}, workpiece } })],
      lastRollResult: { 'recipe-1': { success: true, results: [] } }
    });
    const target = await harness.mount({
      services: services(store, {
        getSelectedCraftingActorId: () => 'actor-crafter',
        navigateToJournalRun: (...args) => {
          opened.push(args);
        }
      })
    });
    assert.ok(!target.querySelector('[data-crafting-run-summary]'), 'no run summary beside Continue');
    assert.ok(Boolean(target.querySelector('[data-crafting-shopping]')), 'the shopping list stays');
    target.querySelector('[data-crafting-continue]').click();
    assert.deepEqual(opened, [['run-9', 'actor-crafter']], 'that run, for the crafting actor');
  });

  describe('starting a recipe', () => {
    const startable = (modeToken, extra = {}) =>
      recipe({ modeToken, iterative: modeToken === 'iterative' ? { goal: {}, workpiece: null } : undefined, ...extra });

    async function start(modeToken, result) {
      const opened = [];
      const store = fakeCraftingStore({
        recipes: [startable(modeToken)],
        craft: async () => result,
      });
      const target = await harness.mount({
        services: services(store, {
          getSelectedCraftingActorId: () => 'actor-crafter',
          journal: { load: async () => {} },
          navigateToJournalRun: (...args) => {
            opened.push(args);
          },
        }),
      });
      target.querySelector('[data-crafting-craft]').click();
      await new Promise((done) => setTimeout(done, 0));
      return opened;
    }

    it('opens the Journal on the new run when an iterative recipe starts', async () => {
      assert.deepEqual(await start('iterative', { success: true, runId: 'run-new' }), [
        ['run-new', 'actor-crafter'],
      ]);
    });

    it('stays put when an iterative start fails or names no run', async () => {
      assert.deepEqual(await start('iterative', { success: false, runId: 'run-new' }), []);
      harness.remount();
      assert.deepEqual(await start('iterative', { success: true }), []);
    });

    it('stays put when any other recipe is crafted', async () => {
      assert.deepEqual(await start('simple', { success: true, runId: 'run-new' }), []);
    });
  });

  it('an iterative recipe with no workpiece yet shows no run summary or roll result', async () => {
    const store = fakeCraftingStore({
      recipes: [recipe({ modeToken: 'iterative', iterative: { goal: {}, workpiece: null } })],
      lastRollResult: { 'recipe-1': { success: true, results: [] } }
    });
    const target = await harness.mount({ services: services(store) });
    assert.ok(Boolean(target.querySelector('[data-iterative-face="goal"]')));
    assert.ok(!target.querySelector('[data-crafting-run-summary]'), 'no Craft another beside Start');
    assert.ok(!target.querySelector('[data-recipe-section="roll-result"]'));
  });

  it('an outcome that left a reward to pick names it and opens that run in the Journal', async () => {
    const opened = [];
    const store = fakeCraftingStore({
      recipes: [recipe()],
      lastRollResult: { 'recipe-1': { success: true, runId: 'run-7', awardChoicePending: true } },
    });
    const target = await harness.mount({
      services: services(store, {
        navigateToJournalRun: (runId) => {
          opened.push(runId);
        },
      }),
    });
    const notice = target.querySelector('[data-crafting-award-pending]');
    assert.match(notice.textContent, /Crafting\.Run\.AwardPending/);
    notice.querySelector('button').click();
    assert.deepEqual(opened, ['run-7']);
  });

  it('an outcome that owes nothing names no reward', async () => {
    const store = fakeCraftingStore({
      recipes: [recipe()],
      lastRollResult: { 'recipe-1': { success: true, runId: 'run-7' } },
    });
    const target = await harness.mount({ services: services(store) });
    assert.ok(!target.querySelector('[data-crafting-award-pending]'));
  });

  it('once the reward is settled in the Journal the outcome stops naming it', async () => {
    const store = fakeCraftingStore({
      recipes: [recipe()],
      lastRollResult: { 'recipe-1': { success: true, runId: 'run-7', awardChoicePending: true } },
    });
    const journal = { awardChoiceSettled: (runId) => runId === 'run-7' };
    const target = await harness.mount({ services: services(store, { journal }) });
    assert.ok(Boolean(target.querySelector('[data-crafting-run-summary]')), 'the outcome shows');
    assert.ok(!target.querySelector('[data-crafting-award-pending]'), 'the settled pick is gone');
  });

  // A failed CHECK records an outcome too.
  it('paints the run summary as a failure when the recorded outcome is a failed check', async () => {
    const built = recipe();
    const store = fakeCraftingStore({
      recipes: [built],
      lastRollResult: {
        'recipe-1': {
          success: false,
          status: 'failed',
          disposition: 'failed',
          message: 'Your crafting check failed. The chat card has the full outcome.'
        }
      }
    });
    const target = await harness.mount({ services: services(store) });
    const box = target.querySelector('[data-recipe-section="roll-result"][data-roll-success="false"]');
    assert.ok(Boolean(box), 'the roll box renders in its failure state');
    assert.ok(
      box.classList.contains('is-failure') && !box.classList.contains('is-success'),
      'and takes the failure class, never the success one'
    );
    assert.match(
      box.textContent,
      /check failed/i,
      'the box states the failed check rather than standing empty'
    );
    assert.equal(
      /consumed/i.test(box.textContent),
      false,
      'and claims nothing about what the failure policy spent'
    );
  });

  // The run summary repeats the verb as a ghost, so the whole view has one primary.
  it('hands the roll to the detail, which renames its one primary Craft another', async () => {
    const store = fakeCraftingStore({
      recipes: [recipe()],
      lastRollResult: { 'recipe-1': { success: true, results: [] } },
    });
    const target = await harness.mount({ services: services(store) });
    const [primary] = primaryButtons(
      assertIdentityHeader(target.querySelector('[data-crafting-detail-state="selected"]'), {
        primaries: 1,
      })
    );
    assert.equal(primary.textContent.trim(), 'FABRICATE.App.Crafting.Button.CraftAnother');
    assertIdentityHeader(target, { primaries: 1 });
    const summary = target.querySelector('[data-crafting-run-summary]');
    const again = summary.querySelector('[data-crafting-craft]');
    assert.ok(again.matches('.fabricate-button.is-ghost'), 'the summary repeats it as a ghost');
    assert.ok(summary.querySelector('[data-crafting-run-dismiss]').matches('.is-ghost'));
  });

  it('disables the run summary "Craft another" when the selection is no longer craftable (non-progressive)', async () => {
    const built = recipe({
      ingredientSets: [{ id: 'set-a', label: 'Option A', craftability: craftability({ canCraft: false }) }]
    });
    const store = fakeCraftingStore({
      recipes: [built],
      selectedCraftability: craftability({ canCraft: false }),
      lastRollResult: { 'recipe-1': { success: true, results: [] } }
    });
    const target = await harness.mount({ services: services(store) });
    const button = target.querySelector('[data-crafting-run-summary] [data-crafting-craft]');
    assert.ok(button, 'run summary craft button present');
    assert.equal(
      button.getAttribute('data-crafting-craft-disabled'),
      'true',
      '"Craft another" is disabled while materials are insufficient'
    );
  });

  it('keeps the progressive run summary "Craft next step" enabled even when materials are insufficient', async () => {
    const built = recipe({
      modeToken: 'progressive',
      modeLabel: 'Progressive',
      ingredientSets: [{ id: 'set-a', label: 'Option A', craftability: craftability({ canCraft: false }) }]
    });
    const store = fakeCraftingStore({
      recipes: [built],
      selectedCraftability: craftability({ canCraft: false }),
      lastRollResult: { 'recipe-1': { success: true, results: [] } }
    });
    const target = await harness.mount({ services: services(store) });
    const button = target.querySelector('[data-crafting-run-summary] [data-crafting-craft]');
    assert.ok(button, 'run summary craft button present');
    assert.equal(
      button.getAttribute('data-crafting-craft-disabled'),
      'false',
      'the time-gated progressive advance stays enabled'
    );
  });

  it('draws the result card once: the run summary owns it, the recipe body does not', async () => {
    const store = fakeCraftingStore({
      recipes: [recipe()],
      lastRollResult: { 'recipe-1': { success: true, results: [] } },
    });
    const target = await harness.mount({ services: services(store) });
    const boxes = target.querySelectorAll('[data-recipe-section="roll-result"]');
    assert.equal(boxes.length, 1, 'one result card on screen');
    assert.ok(boxes[0].closest('[data-crafting-run-summary]') !== null, 'and it is the run summary\'s');
  });

  it('keeps the run summary up for a recipe the craft removed from the listing', async () => {
    const built = recipe({ name: 'Scroll of Sparks' });
    const outcome = { success: true, results: [{ name: 'Spark', img: null, system: { quantity: 1 } }] };
    const before = fakeCraftingStore({ recipes: [built], craft: async () => outcome });
    const target = await harness.mount({ services: services(before) });
    target.querySelector('[data-crafting-craft]').click();
    await new Promise((done) => setTimeout(done, 0));
    // The spent one-use scroll has left the listing: nothing is selected and nothing is listed.
    const after = fakeCraftingStore({
      recipes: [],
      lastRollResult: { 'recipe-1': outcome },
    });
    await harness.setProps({ services: services(after) });
    const summary = target.querySelector('[data-crafting-run-summary]');
    assert.ok(summary !== null, 'the run summary stands');
    assert.ok(target.querySelector('[data-crafting-state="empty"]') === null, 'no empty state over it');
    assert.ok(summary.textContent.includes('Scroll of Sparks'), 'it names the recipe just crafted');
    assert.ok(summary.querySelector('[data-recipe-section="roll-result"]') !== null, 'and holds its result');
    assert.equal(
      summary.querySelector('[data-crafting-craft]').getAttribute('data-crafting-craft-disabled'),
      'true',
      'Craft another is disabled, the recipe being gone'
    );
    summary.querySelector('[data-crafting-run-dismiss]').click();
    await harness.setProps({ services: services(after) });
    assert.ok(target.querySelector('[data-crafting-run-summary]') === null, 'dismissing ends it');
  });

  // ── Requirement rail wiring ───────────────────────────────────────────────

  function railRecipe(overrides = {}) {
    return recipe({
      ingredientSets: [
        { id: 'set-a', label: 'Option A', craftability: essenceCraftability(), products: [] }
      ],
      activeStepId: 'step-1',
      displayedStepId: 'step-1',
      ...overrides
    });
  }

  it('renders an interactive rail while the displayed step IS the step the engine would run', async () => {
    const store = fakeCraftingStore({ recipes: [railRecipe()] });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-recipe-section="requirement-rail"]'), 'rail rendered');
    assert.ok(
      !target.querySelector('[data-requirement-rail-readonly]'),
      'and it is not read-only'
    );
    assert.ok(target.querySelector('[data-recipe-section="essence-pool"]'), 'the pool auto-opened');
  });

  // A later step's rail describes a craft the button will not fire.
  it('renders the rail read-only when the displayed step is not the active step', async () => {
    const store = fakeCraftingStore({ recipes: [railRecipe({ activeStepId: 'step-2' })] });
    const target = await harness.mount({ services: services(store) });
    assert.equal(
      target.querySelector('[data-requirement-rail-readonly]')?.textContent.trim(),
      'FABRICATE.App.Crafting.Slots.ReadOnly',
      'a single rail that is not the active step\'s keeps the not-being-crafted copy'
    );
    assert.ok(!target.querySelector('[data-recipe-section="essence-pool"]'), 'no chooser opens');
  });

  // An armed time gate means the inputs were consumed when it was ARMED.
  it('renders the rail read-only while the active step time gate is armed', async () => {
    const store = fakeCraftingStore({
      recipes: [railRecipe({ activeStepTimeGateArmed: true })]
    });
    const target = await harness.mount({ services: services(store) });
    assert.equal(
      target.querySelector('[data-requirement-rail-readonly]')?.textContent.trim(),
      'FABRICATE.App.Crafting.Slots.ReadOnlyInProgress',
      'the active step is being crafted, so it never says it is not'
    );
  });

  // Step 2 is the step being crafted, so only step 1 may say it is not.
  it('words a parked run\'s two read-only rails differently: the displayed step is not crafted, the active one is', async () => {
    const parked = multiStepRecipe({ activeStepId: 'step-2', displayedStepId: 'step-1' });
    const store = fakeCraftingStore({ recipes: [parked] });
    const target = await harness.mount({ services: services(store) });
    const notes = [...target.querySelectorAll('[data-requirement-rail-readonly]')].map((note) =>
      note.textContent.trim()
    );
    assert.deepEqual(notes, [
      'FABRICATE.App.Crafting.Slots.ReadOnly',
      'FABRICATE.App.Crafting.Slots.ReadOnlyInProgress'
    ]);
  });

  it('routes the rail callbacks back to the store', async () => {
    const calls = { openSlot: [], allocate: [], pickForMe: [] };
    const store = fakeCraftingStore({
      recipes: [railRecipe()],
      openSlot: (slotId) => calls.openSlot.push(slotId),
      setEssenceAllocation: (itemKey, units) => calls.allocate.push([itemKey, units]),
      pickForMe: (announcement) => calls.pickForMe.push(announcement)
    });
    const target = await harness.mount({ services: services(store) });

    target.querySelector('[data-requirement-pick-for-me]').click();
    target.querySelector('[data-essence-carrier="Item.dusk-1"] [data-stepper-increment]').click();

    assert.match(calls.pickForMe.at(-1), /Slots\.PickedForYou/, 'the view owns the i18n');
    assert.deepEqual(calls.allocate.at(-1), ['Item.dusk-1', 2]);
  });

  // The listing is baked per load; the store re-evaluates craftability on an option override
  // and on a pool allocation. The header follows the live reading.
  for (const [name, live] of [
    [
      'an override to a short alternative',
      craftability({
        canCraft: false,
        ingredientStates: [
          {
            groupId: 'g-herb',
            name: 'Blue Herb',
            img: null,
            need: 1,
            have: 0,
            satisfied: false,
            hasChoice: true,
            choiceCount: 2,
          },
        ],
      }),
    ],
    ['a pool stepped below its need', essenceCraftability()],
  ]) {
    it(`drops the ready chip and the primary, and says why, after ${name}`, async () => {
      const store = fakeCraftingStore({ recipes: [recipe()], selectedCraftability: live });
      const target = await harness.mount({ services: services(store) });
      const header = target.querySelector('[data-recipe-header]');
      assert.ok(!header.querySelector('[data-crafting-craft]'), 'no Craft primary');
      assert.ok(
        !header.querySelector(':scope .player-detail-header-meta [data-crafting-status]'),
        'and no chip that still reads Ready to craft'
      );
      const notice = header.querySelector('[data-recipe-blocking]');
      assert.equal(notice.getAttribute('data-notice-tone'), 'danger');
      assert.ok(notice.textContent.includes('FABRICATE.App.Crafting.Blocking.MissingMaterials'));
      assert.ok(!notice.hasAttribute('data-recipe-authority-blocked'));
    });
  }

  // EVERY player-app craft routes through the versioned-run authority, so the run header
  // must not promise "Ready to craft" over a refused authority, which the Craft button could
  // only refuse. The header drops the chip and leads its blocking
  // callout with the refusal — worded by the SHARED `journalRunReasonMessage` vocabulary, not a
  // second map — while an available authority leaves the ready state exactly as it was.
  for (const [name, availability, ready] of [
    ['an available authority', { available: true, reason: null }, true],
    ['a refusal it can word', { available: false, reason: 'active-gm-missing' }, false],
    ['a reason nobody mapped', { available: false, reason: 'a-reason-nobody-mapped' }, false],
  ]) {
    it(`renders the ready chip ${ready ? 'with' : 'without'} it, given ${name}`, async () => {
      const store = fakeCraftingStore({ recipes: [recipe()] });
      const target = await harness.mount({
        services: services(store, { getJournalRunAuthorityAvailability: () => availability }),
      });
      const chip = target.querySelector('.player-detail-header-meta [data-crafting-status]');
      assert.equal(Boolean(chip), ready, `the ready chip is ${ready ? 'kept' : 'withheld'}`);
      const notice = target.querySelector('[data-recipe-blocking]');
      assert.equal(
        Boolean(notice),
        !ready,
        'a withheld chip is replaced by a stated reason, never by nothing'
      );
      if (ready) return;
      assert.equal(notice.getAttribute('data-recipe-authority-blocked'), 'true');
      assert.ok(
        notice.textContent.includes('FABRICATE.App.Journal.Actions.AuthorityUnavailable'),
        'and it is the shared vocabulary that words it'
      );
    });
  }

  // A retained claim belongs to no run, so the callout names the claim and never this run.
  it('words a retained claim as the claim, not as a run needing recovery', async () => {
    const store = fakeCraftingStore({ recipes: [recipe()] });
    const retained = { claimId: 'claim-9', requestKind: 'recovery', claimedAt: 4000 };
    const target = await harness.mount({
      services: services(store, {
        getJournalRunAuthorityAvailability: () => ({
          available: false,
          reason: 'recovery-required',
          retained,
        }),
      }),
    });
    const notice = target.querySelector('[data-recipe-blocking]');
    assert.equal(notice.getAttribute('data-recipe-authority-blocked'), 'true');
    assert.ok(notice.textContent.includes('FABRICATE.App.Journal.Actions.ClaimRetained'));
    assert.ok(!notice.textContent.includes('FABRICATE.App.Journal.Actions.RecoveryRequired'));
  });
});

/** THE CRAFTING TAB'S ADOPTION OF THE SHARED PRIMITIVES. */
describe('the crafting tab conversions and the routings they refused', () => {
  /** Source text with COMMENTS REMOVED, in both syntaxes. */
  function code(file) {
    return readFileSync(resolve(repoRoot, file), 'utf8')
      .replaceAll(/<!--[\s\S]*?-->/gu, '')
      .replaceAll(/\/\*[\s\S]*?\*\//gu, '');
  }

  /** Does `file` IMPORT the named component? */
  function imports(file, component) {
    return new RegExp(String.raw`import\s+${component}\s+from`, 'u').test(code(file));
  }

  const BROWSER = 'src/ui/svelte/apps/crafting/RecipeBrowser.svelte';

  it('leaves the browser empty line hand-rolled, because the note variant cannot centre', () => {
    const browser = code(BROWSER);
    assert.ok(!imports(BROWSER, 'EmptyState'), 'the browser draws no shared panel');
    assert.match(
      browser,
      /\.crafting-browser-empty \{[\s\S]*?text-align: center;/u,
      '`.manager-empty.is-note` declares `place-items: start` and `text-align: left` on ITSELF, ' +
        'so a caller cannot restore a centred line through a wrapper; and `filtered`, which ' +
        'centres, keeps the dashed panel, which is the box the frame-move rule forbids. This is ' +
        'the SAME line `InventoryGrid` was refused on one phase earlier, at the same rendered ' +
        'shape — a full-width centred sentence standing in for a whole list — and it carries its ' +
        'filtered/zero distinction in the TEXT the same way'
    );
    assert.match(
      browser,
      /isFiltering\s*\?/u,
      'which is that distinction: a ternary on the sentence, not a variant on the box'
    );
  });

  /** THE TAB'S FOUR ONE-LINE PANE EMPTIES, and the two sites that are NOT among them. */
  it('routes the tab`s remaining one-line empties through the released `note` panel', () => {
    // The sources bar is not in this list but keeps the treatment. Its picker is
    // the shared `SearchablePopover`, so the sentence reaches the same `EmptyState note`
    // panel through the primitive's `emptyDetail` prop rather than through markup of its own —
    // which is why the pair this loop asserts (imports `EmptyState` AND deleted its own class)
    // stopped being the readable proof for that file. `component-sources-bar-mounted.test.js`
    // holds it instead, on the RENDERED DOM: a `<p>` under the panel and no `<h3>`, which is
    // stronger than either half of the pair and is the assertion that would catch the one
    // mistake available here — routing a body sentence into `emptyHint`, whose slot is the
    // heading.
    const NOTE_SITES = [
      ['src/ui/svelte/apps/crafting/detail/ConsumptionPlanPanel.svelte', 'consumption-plan-empty'],
      ['src/ui/svelte/apps/crafting/detail/EssencePoolPanel.svelte', 'essence-pool-empty'],
      ['src/ui/svelte/apps/crafting/detail/OutcomeTierTable.svelte', 'crafting-tiers-empty'],
    ];
    for (const [file, deletedClass] of NOTE_SITES) {
      const source = code(file);
      assert.ok(imports(file, 'EmptyState'), `${file} renders the shared panel`);
      assert.match(
        source,
        /<EmptyState note hint=\{/u,
        `${file} passes the sentence as \`hint\`, not \`title\`: \`title\` renders an <h3>, and ` +
          'choosing it at every one-line empty would insert headings into the player app`s outline'
      );
      assert.ok(
        !source.includes(deletedClass),
        `${file} deletes \`.${deletedClass}\` with the markup rather than leaving a rule that ` +
          'paints nothing'
      );
    }
  });

  it('leaves the step label a 12px headline, on a standing refusal', () => {
    // A standing refusal, recorded so the kicker table is not re-litigated.
    const steps = 'src/ui/svelte/apps/crafting/detail/StepRequirementsList.svelte';
    assert.ok(!imports(steps, 'Kicker'), 'the step list draws no shared eyebrow');
    assert.match(
      code(steps),
      /\.crafting-step-label \{[\s\S]*?font-size: 12px;/u,
      'and the rule it keeps is the 12px one the earlier refusal named'
    );
  });
});
