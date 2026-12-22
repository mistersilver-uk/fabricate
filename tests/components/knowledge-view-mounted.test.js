// ratchet-exempt(file-size): the harness closure list gains the one raw module the shared armed control now imports
/** Mounted behaviour of the GM Knowledge surface. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  KNOWLEDGE_TAB_LEARNED_RECIPES,
  KNOWLEDGE_TAB_RECIPE_ITEMS,
  learnedRecipeSource,
  projectKnowledgeSnapshot,
  projectLearnedRecipeRow,
} from '../../src/ui/svelte/apps/manager/knowledge/knowledgeStudio.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import {
  makeKnowledge,
  makeProps,
  rawCharacter,
  rawCopy,
  rawLearned,
} from '../helpers/knowledgeViewFixtures.js';
import { assertButtonsHoldTheirLabels } from '../helpers/labelInNameRatchet.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-knowledge-view-',
  rawModules: [
    'src/ui/svelte/util/overlayHost.js',
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    // The editor tab strip's severity names localize through the app root's context.
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/utils/recipeCategories.js',
    // The one implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
    // The roster's lifted search term.
    'src/ui/model/managerBrowserViewState.js',
    'src/ui/svelte/apps/manager/knowledge/knowledgeStudio.js',
    // knowledgeStudio resolves a learned recipe's image through the shared chokepoint.
    // It is an import-free leaf, so this one entry suffices — but omitting
    // it HANGS this suite (`# cancelled`) rather than failing it.
    'src/ui/svelte/util/craftingImageDefaults.js',
    // The companion contract.
    'src/systems/companionContract.js',
    'src/systems/companionCheckEvaluation.js',
    'src/systems/normalize/checkEvaluation.js',
  ],
  // Both lists are inlined here, following the tool-studio-mounted precedent. A `.svelte` the
  // tree renders but the allowlist omits HANGS this file (reported as `# cancelled`) rather
  // than failing it — except for `Medallion`, which is on `SHARED_PRIMITIVES`, so
  // its omission is the named failure of `mounted-harness-primitive-allowlist.test.js`. It
  // is still listed here rather than reached through `CRAFTING_APP_COMPILED_MODULES`, which
  // this suite does not spread.
  compiledModules: [
    'src/ui/svelte/components/Medallion.svelte',
    // The actor portrait. The roster row and the detail header render it.
    'src/ui/svelte/components/Avatar.svelte',
    'src/ui/svelte/components/ArmedDangerButton.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    // The detail pane's load-failure notice.
    'src/ui/svelte/components/Notice.svelte',
    // The roster's loading form, over the notice.
    'src/ui/svelte/components/ListState.svelte',
    // The shared standing-statement strip both tab bodies render.
    'src/ui/svelte/components/Callout.svelte',
    // The shared chip. The tab bar's count badge and both row types render it.
    'src/ui/svelte/components/Chip.svelte',
    // The manager's editor tab strip. `KnowledgeTabs` is a caller of it, and
    // its badge is the Rail Marker Family's record-count vehicle, so
    // omitting it HANGS this suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/apps/manager/knowledge/KnowledgeTabs.svelte',
    'src/ui/svelte/apps/manager/knowledge/KnowledgeRoster.svelte',
    'src/ui/svelte/apps/manager/knowledge/KnowledgeOwnedCopyRow.svelte',
    'src/ui/svelte/apps/manager/knowledge/KnowledgeLearnedRow.svelte',
    'src/ui/svelte/apps/manager/knowledge/KnowledgeRecipeItemsTab.svelte',
    'src/ui/svelte/apps/manager/knowledge/KnowledgeLearnedRecipesTab.svelte',
    // The labelled push-button. Both resets and the owned-copy row's Expend use render it.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    // The `Field` the search field's labelled form renders.
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/apps/manager/KnowledgeView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/KnowledgeView.svelte',
});

const KN = 'FABRICATE.Admin.Manager.Knowledge';
const kn = (suffix, data = {}) => rendered(`${KN}.${suffix}`, data);
const tabCount = (suffix, count) =>
  rendered(`FABRICATE.Admin.Manager.TabCounts.${suffix}`, { count });

function fire(element, type, init = {}) {
  element.dispatchEvent(new Event(type, { bubbles: false, ...init }));
}

function pressEscape(element) {
  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

function armedState(target, token) {
  return target.querySelector(`[data-arm-token="${token}"]`)?.getAttribute('data-armed');
}

describe('KnowledgeView mounted behaviour', () => {
  let restoreI18n;
  let context;
  const mountView = (props) => harness.mount(props, { context });
  async function assertLabelsHeldInEnglish(props, selector) {
    harness.remount();
    restoreI18n();
    try {
      const target = await mountView(props);
      assertButtonsHoldTheirLabels(assert, target.querySelector(selector));
    } finally {
      restoreI18n = installKeyedI18n({ fillSlots: true });
    }
  }
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
    context = new Map([[APP_LOCALIZER, (key) => game.i18n.localize(key)]]);
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('renders the roster with per-character meta and a dimmed untracked row', async () => {
    const selected = [];
    const target = await mountView(
      makeProps({
        characters: undefined,
        onSelectActor: (id) => selected.push(id),
        knowledge: makeKnowledge({
          characters: [
            rawCharacter(),
            rawCharacter({ id: 'a2', name: 'Bran Coldwater', ownedCopies: [], learnedRecipes: [] }),
          ],
        }),
      })
    );

    const rows = target.querySelectorAll('[data-knowledge-actor]');
    assert.equal(rows.length, 2);
    const meta = (row) => row.querySelector('.manager-knowledge-roster-meta').textContent.trim();
    const tracked = rawCharacter();
    assert.equal(
      meta(rows[0]),
      kn('RosterMeta', {
        items: tracked.ownedCopies.length,
        learned: tracked.learnedRecipes.length,
      })
    );
    assert.equal(rows[0].getAttribute('aria-pressed'), 'true');
    assert.equal(rows[1].classList.contains('is-untracked'), true);
    assert.equal(meta(rows[1]), kn('NothingTracked'));
    assert.ok(rows[1].querySelector('[data-knowledge-untracked]'));

    rows[1].click();
    assert.deepEqual(selected, ['a2']);
  });

  it('filters the roster through the shared pure filter and reports no matches', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          characters: [rawCharacter(), rawCharacter({ id: 'a2', name: 'Bran Coldwater' })],
        }),
      })
    );

    const search = target.querySelector('[data-knowledge-search]');
    search.value = 'bran';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.setProps({});
    assert.equal(target.querySelectorAll('[data-knowledge-actor]').length, 1);

    search.value = 'nobody';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.setProps({});
    assert.equal(target.querySelectorAll('[data-knowledge-actor]').length, 0);
    const empty = target.querySelector(':scope .manager-knowledge-roster .manager-empty');
    assert.equal(empty.querySelector('h3').textContent, kn('RosterNoMatchTitle'));
    assert.equal(empty.querySelector('p').textContent, kn('RosterNoMatchHint'));
  });

  it('opens on the tab the store resolved once on surface entry', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({ definitionCount: 0, defaultTab: KNOWLEDGE_TAB_LEARNED_RECIPES }),
      })
    );

    assert.equal(
      target.querySelector('[data-knowledge-panel]').dataset.knowledgePanel,
      KNOWLEDGE_TAB_LEARNED_RECIPES
    );
    assert.ok(target.querySelector('[data-knowledge-learned-banner]'));
  });

  it('keeps a manual tab within a system and re-seeds the default after a system switch', async () => {
    const panel = (target) => target.querySelector('[data-knowledge-panel]').dataset.knowledgePanel;
    const target = await mountView(makeProps());
    assert.equal(panel(target), KNOWLEDGE_TAB_RECIPE_ITEMS);

    target.querySelector(`[data-knowledge-tab="${KNOWLEDGE_TAB_LEARNED_RECIPES}"]`).click();
    await harness.setProps({});
    assert.equal(panel(target), KNOWLEDGE_TAB_LEARNED_RECIPES);

    await harness.setProps({ knowledge: makeKnowledge() });
    assert.equal(panel(target), KNOWLEDGE_TAB_LEARNED_RECIPES, 'a same-system refresh keeps it');

    await harness.setProps({
      knowledge: makeKnowledge({ systemId: 'smithing', defaultTab: KNOWLEDGE_TAB_RECIPE_ITEMS }),
    });
    assert.equal(panel(target), KNOWLEDGE_TAB_RECIPE_ITEMS, 'a switch lands on the new default');
  });

  it('names what each tab`s record count counts', async () => {
    const target = await mountView(makeProps());
    const name = (id) =>
      target.querySelector(`[data-knowledge-tab="${id}"]`).getAttribute('aria-label');
    const named = (tab, counts) =>
      rendered('FABRICATE.Admin.Manager.TabCounts.TabNameWithCounts', {
        label: kn(`Tabs.${tab}`),
        counts,
      });
    assert.equal(
      name(KNOWLEDGE_TAB_RECIPE_ITEMS),
      named('RecipeItems', tabCount('RecipeItemsOne', 1))
    );
    assert.equal(
      name(KNOWLEDGE_TAB_LEARNED_RECIPES),
      named('LearnedRecipes', tabCount('LearnedRecipesOne', 1))
    );
    const ownedCopies = [rawCopy(), rawCopy({ itemId: 'i2', itemUuid: 'Actor.a1.Item.i2' })];
    await harness.setProps({
      knowledge: makeKnowledge({ characters: [rawCharacter({ ownedCopies })] }),
    });
    assert.equal(
      name(KNOWLEDGE_TAB_RECIPE_ITEMS),
      named('RecipeItems', tabCount('RecipeItemsOther', ownedCopies.length))
    );
  });

  it('points only the selected tab at its panel', async () => {
    const tab = (target, id) => target.querySelector(`[data-knowledge-tab="${id}"]`);
    const assertSelected = (target, selectedId, otherId) => {
      const selected = tab(target, selectedId);
      assert.equal(selected.getAttribute('aria-selected'), 'true');
      assert.equal(selected.getAttribute('aria-controls'), `knowledge-panel-${selectedId}`);
      const panel = target.querySelector(`#${selected.getAttribute('aria-controls')}`);
      assert.ok(panel?.matches('[data-knowledge-panel]'), 'aria-controls resolves to the panel');
      assert.equal(panel.getAttribute('role'), 'tabpanel');
      assert.equal(panel.getAttribute('aria-labelledby'), selected.id);
      assert.ok(!tab(target, otherId).hasAttribute('aria-controls'), 'the hidden panel is unnamed');
    };
    const target = await mountView(makeProps());
    assertSelected(target, KNOWLEDGE_TAB_RECIPE_ITEMS, KNOWLEDGE_TAB_LEARNED_RECIPES);

    tab(target, KNOWLEDGE_TAB_LEARNED_RECIPES).click();
    await harness.setProps({});
    assertSelected(target, KNOWLEDGE_TAB_LEARNED_RECIPES, KNOWLEDGE_TAB_RECIPE_ITEMS);
  });

  const [SPENT_SO_FAR, SPENT_ONCE] = [2, 1];
  // The five chip COMBINATIONS. `inert` is an independent chip.
  const CHIP_CASES = [
    {
      name: 'uncapped',
      copy: { itemId: 'c-unlimited', limitUses: false },
      chip: 'unlimited',
      label: kn('UsesUnlimited'),
      inert: false,
      expendDisabled: true,
    },
    {
      name: 'remaining',
      copy: { itemId: 'c-remaining', timesUsed: SPENT_SO_FAR },
      chip: 'remaining',
      label: kn('UsesRemaining', { used: SPENT_SO_FAR, max: rawCopy().maxUses }),
      inert: false,
      expendDisabled: false,
    },
    {
      name: 'spent',
      copy: { itemId: 'c-spent', timesUsed: 5 },
      chip: 'spent',
      label: kn('UsesSpent'),
      inert: false,
      expendDisabled: true,
    },
    {
      name: 'spent and inert',
      copy: { itemId: 'c-spent-inert', timesUsed: 5, inert: true },
      chip: 'spent',
      label: kn('UsesSpent'),
      inert: true,
      expendDisabled: true,
    },
    {
      name: 'inert but not spent',
      copy: { itemId: 'c-inert', timesUsed: SPENT_ONCE, inert: true },
      chip: 'remaining',
      label: kn('UsesRemaining', { used: SPENT_ONCE, max: rawCopy().maxUses }),
      inert: true,
      expendDisabled: false,
    },
  ];

  for (const testCase of CHIP_CASES) {
    it(`renders the ${testCase.name} copy state`, async () => {
      const props = makeProps({
        knowledge: makeKnowledge({
          characters: [rawCharacter({ ownedCopies: [rawCopy(testCase.copy)] })],
        }),
      });
      const target = await mountView(props);

      const row = target.querySelector(`[data-knowledge-copy="${testCase.copy.itemId}"]`);
      const usesChip = row.querySelector('[data-knowledge-uses-chip]');
      assert.equal(usesChip.dataset.knowledgeUsesChip, testCase.chip);
      assert.equal(usesChip.textContent.trim(), testCase.label);
      assert.equal(Boolean(row.querySelector('[data-knowledge-inert]')), testCase.inert);
      assert.equal(row.querySelector('[data-knowledge-expend]').disabled, testCase.expendDisabled);
      assert.equal(row.classList.contains('is-spent'), testCase.chip === 'spent');
      await assertLabelsHeldInEnglish(props, `[data-knowledge-copy="${testCase.copy.itemId}"]`);
    });
  }

  it('expends a capped copy and leaves the definition-facing metadata alone', async () => {
    const expended = [];
    const target = await mountView(makeProps({ onExpend: (...args) => expended.push(args) }));

    const expend = target.querySelector('[data-knowledge-expend="i1"]');
    expend.focus();
    expend.click();
    assert.deepEqual(expended, [['a1', 'i1']]);
    // Expend is NOT destructive: the row survives.
    assert.ok(target.ownerDocument.activeElement === expend, 'Expend keeps its own focus');
    // The type pill carries the count for a multi-recipe item.
    // renders a separate "N recipe(s) inside" chip stating the same number twice.
    assert.equal(
      target.querySelector('[data-knowledge-copy="i1"] [data-knowledge-type]').textContent.trim(),
      kn('TypeRecipeBook', { count: rawCopy().recipeCount })
    );
    assert.equal(
      target.querySelector('[data-knowledge-copy="i1"] [data-knowledge-type]').dataset
        .knowledgeType,
      'Book'
    );
  });

  it('shows the match-tier chip only for the actionable duplicate tier', async () => {
    const durable = await mountView(makeProps());
    const durableRow = durable.querySelector('[data-knowledge-copy="i1"]');
    assert.ok(
      durableRow.querySelector('[data-knowledge-match-tier]') === null,
      'a durable match is diagnostic, not actionable, so it earns no chip'
    );
    // The tier is still disclosed — in the row's title.
    assert.equal(
      durableRow.getAttribute('title'),
      kn('MatchTierTitle', { tier: kn('MatchIdentity') })
    );
    harness.remount();

    const ambiguous = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          characters: [rawCharacter({ ownedCopies: [rawCopy({ matchTier: 'duplicate' })] })],
        }),
      })
    );
    const chip = ambiguous.querySelector('[data-knowledge-match-tier="duplicate"]');
    assert.ok(chip, 'the low-confidence tier the auto-learn gate refuses earns a chip');
    assert.equal(chip.getAttribute('title'), kn('MatchDuplicateHint'));
    // Spoken beside the hidden label, not an `aria-label` on a bare span.
    assert.equal(chip.querySelector('.manager-chip-name').textContent, chip.getAttribute('title'));
  });

  it('raises the party-pool ordering warning only when the hazard is real', async () => {
    const safe = await mountView(makeProps());
    assert.ok(safe.querySelector('[data-knowledge-party-pool-warning]') === null);
    harness.remount();

    const hazardous = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          characters: [rawCharacter({ ownedCopies: [rawCopy({ learnScope: 'total' })] })],
        }),
      })
    );
    assert.ok(hazardous.querySelector('[data-knowledge-party-pool-warning]'));
  });

  it('renders both tab empty states without coupling the two lists', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          characters: [rawCharacter({ ownedCopies: [], learnedRecipes: [rawLearned()] })],
        }),
      })
    );

    assert.ok(target.querySelector('[data-knowledge-items-empty]'));
    target.querySelector('[data-knowledge-tab="learnedRecipes"]').click();
    await harness.setProps({});
    assert.equal(target.querySelectorAll('[data-knowledge-learned]').length, 1);
  });

  const [LOST_SOURCE, UNCAPPED_SOURCE] = ['Scroll of Elixirs', 'Uncapped Compendium'];
  it('states the learned source without promising slot recovery it cannot deliver', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          defaultTab: KNOWLEDGE_TAB_LEARNED_RECIPES,
          characters: [
            rawCharacter({
              learnedRecipes: [
                rawLearned(),
                rawLearned({
                  recipeId: 'r2',
                  recipeName: 'Elixir of Focus',
                  sourceOwned: false,
                  sourceItemName: '',
                  sourceDefinitionName: LOST_SOURCE,
                }),
                rawLearned({
                  recipeId: 'r3',
                  recipeName: 'Field Poultice',
                  sourceItemUuid: null,
                }),
                // The copy IS still owned here — only the learn cap is missing. This is
                // why the clause stays cause-specific: "no owned copy to refund" would
                // be a false statement about this row.
                rawLearned({
                  recipeId: 'r4',
                  recipeName: 'Tincture of Ash',
                  sourceCapped: false,
                  sourceItemName: UNCAPPED_SOURCE,
                }),
              ],
            }),
          ],
        }),
      })
    );

    const owned = target.querySelector('[data-knowledge-learned="r1"]');
    const lost = target.querySelector('[data-knowledge-learned="r2"]');
    const auto = target.querySelector('[data-knowledge-learned="r3"]');
    const uncapped = target.querySelector('[data-knowledge-learned="r4"]');

    // A refundable row carries the source line alone — no clause, no second sub-label.
    const sourceLine = (row) => row.querySelector('[data-knowledge-source] > span').textContent;
    const learnedFrom = (source) => kn('LearnedFrom', { source });
    assert.equal(sourceLine(owned), learnedFrom(rawLearned().sourceItemName));
    assert.ok(owned.querySelector('[data-knowledge-no-refund]') === null);

    // The other three state the reason as ONE icon-led clause inside the source line.
    const clause = (row) => row.querySelector('[data-knowledge-no-refund]');

    assert.equal(sourceLine(lost), learnedFrom(LOST_SOURCE));
    assert.equal(clause(lost).dataset.knowledgeNoRefund, 'notOwned');
    assert.equal(clause(lost).textContent.trim(), kn('NoRefundNotOwned'));
    assert.ok(clause(lost).querySelector('i.fas'), 'the clause leads with an icon');

    assert.equal(sourceLine(auto), kn('LearnedByCrafting'));
    assert.equal(clause(auto).dataset.knowledgeNoRefund, 'noSource');
    assert.equal(clause(auto).textContent.trim(), kn('NoRefundNoSource'));

    // Owned copy, no learn cap: the clause must NOT claim the copy is missing.
    assert.equal(sourceLine(uncapped), learnedFrom(UNCAPPED_SOURCE));
    assert.equal(clause(uncapped).dataset.knowledgeNoRefund, 'uncapped');
    assert.equal(clause(uncapped).textContent.trim(), kn('NoRefundUncapped'));
    assert.ok(mentions(lost.textContent, `${KN}.NoRefundNotOwned`), 'the owned-copy clause reads');
    assert.ok(!mentions(uncapped.textContent, `${KN}.NoRefundNotOwned`));

    // Every clause sits INSIDE the source line, never as a second sub-label.
    for (const row of [lost, auto, uncapped]) {
      assert.ok(
        row.querySelector('[data-knowledge-source] [data-knowledge-no-refund]'),
        'the clause must be nested in the source line'
      );
    }

    // Nothing anywhere still renders the retired sub-label.
    assert.ok(target.querySelector('[data-knowledge-frees-no-slot]') === null);
  });

  it('shows a per-character fact cluster and hides the zero-valued roll-ups', async () => {
    const quiet = await mountView(makeProps());
    assert.ok(quiet.querySelector('[data-knowledge-fact="other-systems"]') === null);
    assert.ok(quiet.querySelector('[data-knowledge-fact="orphans"]') === null);
    harness.remount();

    const noisy = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          characters: [rawCharacter({ otherSystemCount: 1, orphanCount: 1 })],
        }),
      })
    );
    for (const [name, label] of [
      ['other-systems', 'FactOtherSystems'],
      ['orphans', 'FactOrphans'],
    ]) {
      const fact = noisy.querySelector(`[data-knowledge-fact="${name}"]`);
      assert.equal(fact.querySelector('strong').textContent.trim(), '1');
      assert.equal(fact.querySelector('.manager-fact-label').textContent.trim(), kn(label));
    }
  });

  it('routes both reset grains to their own handler', async () => {
    const calls = [];
    const target = await mountView(
      makeProps({
        onResetSystem: (id) => calls.push(['system', id]),
        onResetAll: (id) => calls.push(['all', id]),
      })
    );

    target.querySelector('[data-knowledge-reset="system"]').click();
    target.querySelector('[data-knowledge-reset="all"]').click();
    assert.deepEqual(calls, [
      ['system', 'a1'],
      ['all', 'a1'],
    ]);
  });

  it('arms a destructive row action before executing it, keyed on the document id', async () => {
    const deleted = [];
    const target = await mountView(makeProps({ onDelete: (...args) => deleted.push(args) }));

    const deleteButton = target.querySelector('[data-arm-token="delete:i1"]');
    assert.equal(deleteButton.getAttribute('data-armed'), 'false');
    assert.equal(
      deleteButton.getAttribute('aria-label'),
      kn('DeleteLabel', { name: rawCopy().name })
    );
    // `describedBy` is optional (it names the bulk panels' impact list).
    assert.equal(
      deleteButton.hasAttribute('aria-describedby'),
      false,
      'a call site that passes no description renders exactly the markup it did before the prop existed'
    );

    deleteButton.click();
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i1'), 'true');
    assert.equal(deleted.length, 0, 'arming must not execute');
    // The armed affordance swaps the ICON as well as the label.
    assert.ok(target.querySelector(':scope [data-arm-token="delete:i1"] .fa-triangle-exclamation'));
    assert.equal(
      target.querySelector('[data-arm-token="delete:i1"]').getAttribute('aria-label'),
      kn('DeleteArmedLabel', { name: rawCopy().name })
    );

    target.querySelector('[data-arm-token="delete:i1"]').click();
    await harness.setProps({});
    assert.deepEqual(deleted, [['a1', 'i1']]);
    assert.equal(armedState(target, 'delete:i1'), 'false');
    // A destructive action DOES unmount the row that held focus.
    assert.ok(
      target.ownerDocument.activeElement === target.querySelector('[data-knowledge-panel]'),
      'focus lands on the owning tab panel after a destructive row action'
    );
  });

  it('holds exactly one armed token across rows and tabs', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          characters: [
            rawCharacter({
              ownedCopies: [rawCopy(), rawCopy({ itemId: 'i2', name: 'Scroll of Elixirs' })],
            }),
          ],
        }),
      })
    );

    target.querySelector('[data-arm-token="delete:i1"]').click();
    await harness.setProps({});
    target.querySelector('[data-arm-token="delete:i2"]').click();
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i1'), 'false');
    assert.equal(armedState(target, 'delete:i2'), 'true');

    target.querySelector('[data-knowledge-tab="learnedRecipes"]').click();
    await harness.setProps({});
    target.querySelector('[data-knowledge-tab="recipeItems"]').click();
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i2'), 'false');
  });

  it('disarms on Escape, on blur, and on a roster search change', async () => {
    const target = await mountView(makeProps());

    target.querySelector('[data-arm-token="delete:i1"]').click();
    await harness.setProps({});
    pressEscape(target.querySelector('[data-arm-token="delete:i1"]'));
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i1'), 'false');

    target.querySelector('[data-arm-token="delete:i1"]').click();
    await harness.setProps({});
    fire(target.querySelector('[data-arm-token="delete:i1"]'), 'blur');
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i1'), 'false');

    target.querySelector('[data-arm-token="delete:i1"]').click();
    await harness.setProps({});
    const search = target.querySelector('[data-knowledge-search]');
    search.value = 'ar';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i1'), 'false');
  });

  it('disarms when the selected character changes', async () => {
    const twoCharacters = {
      characters: [rawCharacter(), rawCharacter({ id: 'a2', name: 'Bran Coldwater' })],
    };
    const target = await mountView(makeProps({ knowledge: makeKnowledge(twoCharacters) }));

    target.querySelector('[data-arm-token="delete:i1"]').click();
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i1'), 'true');

    await harness.setProps({
      knowledge: makeKnowledge({ ...twoCharacters, selectedActorId: 'a2' }),
    });
    assert.equal(armedState(target, 'delete:i1'), 'false');
  });

  it('drops an armed token whose row disappears from a re-projection', async () => {
    const twoCopies = [rawCopy(), rawCopy({ itemId: 'i2', name: 'Scroll of Elixirs' })];
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({ characters: [rawCharacter({ ownedCopies: twoCopies })] }),
      })
    );

    target.querySelector('[data-arm-token="delete:i2"]').click();
    await harness.setProps({});
    assert.equal(armedState(target, 'delete:i2'), 'true');

    // Another client deletes i2 and the projection re-publishes without it.
    await harness.setProps({
      knowledge: makeKnowledge({ characters: [rawCharacter({ ownedCopies: [rawCopy()] })] }),
    });
    assert.ok(target.querySelector('[data-arm-token="delete:i2"]') === null);

    // It comes back (an undo, an import) — and must NOT still be armed.
    await harness.setProps({
      knowledge: makeKnowledge({ characters: [rawCharacter({ ownedCopies: twoCopies })] }),
    });
    assert.equal(armedState(target, 'delete:i2'), 'false');
  });

  it('arms and executes the learned-recipe erase on its own token namespace', async () => {
    const erased = [];
    const target = await mountView(
      makeProps({
        onErase: (...args) => erased.push(args),
        knowledge: makeKnowledge({ defaultTab: KNOWLEDGE_TAB_LEARNED_RECIPES }),
      })
    );

    target.querySelector('[data-arm-token="erase:r1"]').click();
    await harness.setProps({});
    assert.equal(armedState(target, 'erase:r1'), 'true');
    assert.equal(erased.length, 0);

    target.querySelector('[data-arm-token="erase:r1"]').click();
    await harness.setProps({});
    assert.deepEqual(erased, [['a1', 'r1']]);
  });

  // `$&`, `` $` `` and `$'` are `String.prototype.replace` replacement patterns: a
  // label built by `replace` would print the placeholder, or the text around it, for each.
  const DOLLAR_NAME = "Tome $& $` $' end";

  it('names an owned copy whose name carries $ patterns literally in every label', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          characters: [rawCharacter({ ownedCopies: [rawCopy({ name: DOLLAR_NAME })] })],
        }),
      })
    );
    const deleteButton = () => target.querySelector('[data-arm-token="delete:i1"]');
    assert.equal(
      deleteButton().getAttribute('aria-label'),
      kn('DeleteLabel', { name: DOLLAR_NAME })
    );
    assert.equal(
      target.querySelector('[data-knowledge-expend="i1"]').getAttribute('title'),
      kn('ExpendLabel', { name: DOLLAR_NAME })
    );

    deleteButton().click();
    await harness.setProps({});
    assert.equal(
      deleteButton().getAttribute('aria-label'),
      kn('DeleteArmedLabel', { name: DOLLAR_NAME })
    );
  });

  it('names a learned recipe whose name carries $ patterns literally in its erase label', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          defaultTab: KNOWLEDGE_TAB_LEARNED_RECIPES,
          characters: [rawCharacter({ learnedRecipes: [rawLearned({ recipeName: DOLLAR_NAME })] })],
        }),
      })
    );
    assert.equal(
      target.querySelector('[data-arm-token="erase:r1"]').getAttribute('aria-label'),
      kn('EraseLabel', { name: DOLLAR_NAME })
    );
  });

  // The GM-grant rungs.
  // All six rows sit on ONE character and are read from ONE mount, because the thing
  // under test is a three-way DISCRIMINANT: a per-case mount would prove each arm
  // fires when it is the only entry, which is exactly the assumption a shared default
  // arm satisfies too. `sourceLineParts` has one arm per kind, and with the granted
  // kinds falling to the `LearnedFrom` default instead, the labelled row would read
  // "Learned from Greenwarden Circle" — naming a book that does not exist — and the
  // label-less row "Learned from " with nothing after it.

  const GRANTED_LABEL = 'Greenwarden Circle';
  const LONG_LABEL = 'A'.repeat(200);
  // Each of these is a `String.prototype.replace` REPLACEMENT pattern. A row built by
  // `replace` renders `` $` `` as the text before the match, `$&` as the placeholder
  // itself and `$'` as the empty text after it — untrusted foreign text rewriting the
  // GM's audit line rather than appearing in it, while passing a `typeof` test, a
  // length clamp and Svelte's escaping. Foundry's `Localization#format` does the same.
  const DOLLAR_LABEL = "$` $& $' $1 $$";

  function grantedCharacter() {
    return rawCharacter({
      ownedCopies: [],
      learnedRecipes: [
        rawLearned({
          recipeId: 'g-labelled',
          recipeName: 'Brew Sunwake',
          sourceItemUuid: null,
          granted: true,
          grantedBy: GRANTED_LABEL,
        }),
        rawLearned({
          recipeId: 'g-unlabelled',
          recipeName: 'Steep Dusk',
          sourceItemUuid: null,
          granted: true,
        }),
        rawLearned({ recipeId: 'g-auto', recipeName: 'Grind Chalk', sourceItemUuid: null }),
        // BOTH fields alongside a real book uuid. The book provenance wins.
        rawLearned({
          recipeId: 'g-both',
          recipeName: 'Distil Ember',
          granted: true,
          grantedBy: GRANTED_LABEL,
        }),
        rawLearned({
          recipeId: 'g-nonstring',
          recipeName: 'Render Tallow',
          sourceItemUuid: null,
          granted: true,
          grantedBy: { module: 'some-companion' },
        }),
        rawLearned({
          recipeId: 'g-long',
          recipeName: 'Press Verbena',
          sourceItemUuid: null,
          granted: true,
          grantedBy: LONG_LABEL,
        }),
        rawLearned({
          recipeId: 'g-dollar',
          recipeName: 'Boil Rimewort',
          sourceItemUuid: null,
          granted: true,
          grantedBy: DOLLAR_LABEL,
        }),
      ],
    });
  }

  it('discriminates granted, label-less granted and auto-learn rows in one list', async () => {
    const target = await mountView(
      makeProps({
        knowledge: makeKnowledge({
          definitionCount: 0,
          defaultTab: KNOWLEDGE_TAB_LEARNED_RECIPES,
          characters: [grantedCharacter()],
        }),
      })
    );

    const row = (id) => target.querySelector(`[data-knowledge-learned="${id}"]`);
    const kind = (id) => row(id).querySelector('[data-knowledge-source]').dataset.knowledgeSource;
    const line = (id) => row(id).querySelector(':scope [data-knowledge-source] > span').textContent;
    const grantLine = (grantedBy) => kn('LearnedByGrant', { grantedBy });
    const label = (id) => row(id).querySelector('[data-knowledge-source-name]').textContent;
    const icon = (id) => row(id).querySelector(':scope [data-knowledge-source] > i').className;

    // The three kinds are DISTINCT, which is what makes the label-less rung.
    assert.equal(kind('g-labelled'), 'granted');
    assert.equal(kind('g-unlabelled'), 'grantedUnlabelled');
    assert.equal(kind('g-auto'), 'autoLearn');
    assert.equal(kind('g-both'), 'ownedCopy');

    assert.equal(line('g-labelled'), grantLine(GRANTED_LABEL));
    assert.equal(label('g-labelled'), GRANTED_LABEL);

    // No dangling "Learned by grant: " and no "Learned from " with nothing after it.
    assert.equal(line('g-unlabelled'), kn('LearnedByGrantUnlabelled'));
    assert.equal(label('g-unlabelled'), '');

    assert.equal(line('g-auto'), kn('LearnedByCrafting'));
    // The book rung, unchanged — a `grantedBy` beside a uuid is ignored for display.
    assert.equal(line('g-both'), kn('LearnedFrom', { source: rawLearned().sourceItemName }));

    // A non-string label is not a label. `String({})` would put "[object Object]" in
    // the GM's audit line, and the entry-boundary reader lets an ARRAY through too.
    assert.equal(kind('g-nonstring'), 'grantedUnlabelled');
    assert.equal(line('g-nonstring'), kn('LearnedByGrantUnlabelled'));
    assert.doesNotMatch(target.textContent, /\[object Object\]/);

    // Clamped INCLUSIVE of the ellipsis.
    assert.equal(kind('g-long'), 'granted');
    assert.equal(label('g-long'), `${'A'.repeat(63)}…`);
    assert.equal([...label('g-long')].length, 64);
    assert.equal(line('g-long'), grantLine(`${'A'.repeat(63)}…`));

    // The `$` patterns appear VERBATIM. Rendered through `replace`.
    assert.equal(label('g-dollar'), DOLLAR_LABEL);
    assert.equal(line('g-dollar'), grantLine(DOLLAR_LABEL));

    // A non-book line does not get a book glyph. "grant" against "crafting" is
    // otherwise the whole difference between the two, at 0.62rem muted text.
    for (const id of ['g-labelled', 'g-unlabelled', 'g-long', 'g-dollar', 'g-nonstring']) {
      assert.equal(icon(id), 'fas fa-hand-holding', `${id}: granted rows carry the non-book glyph`);
    }
    assert.equal(icon('g-auto'), 'fas fa-book');
    assert.equal(icon('g-both'), 'fas fa-book');

    // Every granted entry has `sourceItemUuid: null`.
    for (const id of ['g-labelled', 'g-unlabelled', 'g-long', 'g-dollar', 'g-nonstring']) {
      const clause = row(id).querySelector('[data-knowledge-source] [data-knowledge-no-refund]');
      assert.equal(clause.dataset.knowledgeNoRefund, 'noSource', `${id}: no-refund reason`);
      assert.equal(clause.textContent.trim(), kn('NoRefundNoSource'), `${id}: no-refund clause`);
    }

    // The label reaches NO attribute — not a link target.
    const granted = row('g-labelled');
    assert.ok(!granted.querySelector('[href]'), 'no learned row renders a link');
    for (const titled of granted.querySelectorAll('[title]')) {
      assert.ok(
        !titled.getAttribute('title').includes(GRANTED_LABEL),
        'no title carries the label'
      );
    }
  });

  it('offers a no-selection empty state when the roster is empty', async () => {
    const target = await mountView(makeProps({ knowledge: makeKnowledge({ characters: [] }) }));

    assert.ok(target.querySelector('[data-knowledge-no-selection]'));
    const empty = target.querySelector(':scope .manager-knowledge-roster .manager-empty');
    assert.equal(empty.querySelector('h3').textContent, kn('RosterEmptyTitle'));
    assert.equal(empty.querySelector('p').textContent, kn('RosterEmptyHint'));
    const none = target.querySelector('[data-knowledge-no-selection]');
    assert.equal(none.querySelector('h3').textContent, kn('NoSelectionTitle'));
    assert.equal(none.querySelector('p').textContent, kn('NoSelectionHint'));
  });

  it('draws a loading panel in both panes and marks the view busy', async () => {
    const target = await mountView(
      makeProps({ knowledge: projectKnowledgeSnapshot(null, { active: true, loading: true }) })
    );

    const view = target.querySelector('[data-knowledge-view]');
    assert.equal(view.getAttribute('aria-busy'), 'true');
    assert.ok(target.querySelector('[data-knowledge-loading]'), 'the detail pane is loading');
    // The roster's list loading form: a busy region under the kept hook, its status
    // line over dense skeleton rows, the roster's rows being the compact kind.
    const roster = target.querySelector(
      ':scope .manager-knowledge-roster [data-knowledge-roster-loading]'
    );
    assert.ok(roster, 'the roster is loading');
    assert.equal(roster.getAttribute('aria-busy'), 'true');
    assert.equal(roster.querySelector('[role="status"]')?.textContent, kn('RosterLoadingTitle'));
    const skeleton = roster.querySelectorAll('.fabricate-list-state-row');
    assert.ok(skeleton.length > 0, 'the roster draws skeleton rows');
    assert.ok(
      [...skeleton].every((row) => row.classList.contains('is-dense')),
      'every roster skeleton row is dense'
    );
    const loading = target.querySelector('[data-knowledge-loading]');
    assert.equal(loading.querySelector('h3').textContent, kn('LoadingTitle'));
    assert.equal(loading.querySelector('p').textContent, kn('LoadingHint'));
    assert.ok(mentions(target.textContent, `${KN}.RosterLoadingTitle`), 'the loading copy reads');
    assert.ok(!mentions(target.textContent, `${KN}.RosterEmptyTitle`));
    assert.ok(target.querySelector('[data-knowledge-no-selection]') === null);
    assert.ok(target.querySelector('[data-knowledge-error]') === null);
    assert.ok(target.querySelector('[data-knowledge-search]'), 'the search field stays');
  });

  it('draws a polite danger notice and no empty claim when the read failed', async () => {
    const target = await mountView(
      makeProps({ knowledge: projectKnowledgeSnapshot(null, { active: true, error: true }) })
    );

    const notice = target.querySelector('[data-knowledge-error]');
    assert.ok(notice, 'the detail pane carries the failure notice');
    assert.equal(notice.getAttribute('role'), 'status');
    assert.equal(notice.getAttribute('aria-live'), 'polite');
    assert.equal(notice.getAttribute('data-notice-tone'), 'danger');
    assert.equal(notice.querySelector('.fab-notice-title').textContent, kn('LoadError'));
    assert.equal(notice.querySelector('.fab-notice-detail').textContent, kn('LoadErrorHint'));
    assert.ok(target.querySelector('[data-knowledge-search]'), 'the roster keeps its search');
    assert.equal(target.querySelectorAll('.manager-empty').length, 0, 'no empty-state claim');
    assert.equal(target.querySelector('[data-knowledge-view]').hasAttribute('aria-busy'), false);
  });

  it('a populated projection is neither busy, loading nor in error', async () => {
    const target = await mountView(makeProps());

    assert.equal(target.querySelector('[data-knowledge-view]').hasAttribute('aria-busy'), false);
    assert.ok(target.querySelector('[data-knowledge-loading]') === null);
    assert.ok(target.querySelector('[data-knowledge-roster-loading]') === null);
    assert.ok(target.querySelector('[data-knowledge-error]') === null);
  });
});

// The grant rungs at the ladder, not the render.
const GRANT_LADDER_CASES = [
  // (label, raw) -> (kind, name)
  ['no uuid and no grant is still auto-learn', {}, 'autoLearn', ''],
  ['a bare grant is the label-less rung', { granted: true }, 'grantedUnlabelled', ''],
  [
    'a labelled grant names its source',
    { granted: true, grantedBy: 'Circle' },
    'granted',
    'Circle',
  ],
  ['a label is trimmed', { granted: true, grantedBy: '  Circle  ' }, 'granted', 'Circle'],
  [
    'whitespace is not a label',
    { granted: true, grantedBy: ' '.repeat(3) },
    'grantedUnlabelled',
    '',
  ],
  // `granted` is tested STRICTLY. The flag is public.
  ['a truthy string is not a grant', { granted: 'yes' }, 'autoLearn', ''],
  ['a truthy number is not a grant', { granted: 1 }, 'autoLearn', ''],
  ['an explicit false is not a grant', { granted: false, grantedBy: 'Circle' }, 'autoLearn', ''],
  // `grantedBy` is tested strictly too — coercion would render the writer's own shape.
  [
    'an object label is dropped',
    { granted: true, grantedBy: { id: 'x' } },
    'grantedUnlabelled',
    '',
  ],
  ['an array label is dropped', { granted: true, grantedBy: ['x'] }, 'grantedUnlabelled', ''],
  ['a numeric label is dropped', { granted: true, grantedBy: 7 }, 'grantedUnlabelled', ''],
];

describe('learnedRecipeSource grant rungs', () => {
  it('resolves every grant rung inside the no-uuid branch', () => {
    for (const [label, overrides, expectedKind, expectedName] of GRANT_LADDER_CASES) {
      const source = learnedRecipeSource({ sourceItemUuid: null, ...overrides });
      assert.equal(source.kind, expectedKind, `${label}: kind`);
      assert.equal(source.name, expectedName, `${label}: name`);
    }
  });

  it('lets real book provenance win over a grant on the same entry', () => {
    // The complement of the case above: a uuid-bearing entry has a source copy.
    const owned = learnedRecipeSource({
      sourceItemUuid: 'Actor.a.Item.i',
      sourceOwned: true,
      sourceItemName: 'Primer',
      granted: true,
      grantedBy: 'Circle',
    });
    assert.equal(owned.kind, 'ownedCopy');
    assert.equal(owned.name, 'Primer');

    const lost = learnedRecipeSource({
      sourceItemUuid: 'Actor.a.Item.gone',
      sourceDefinitionName: 'Grand Codex',
      granted: true,
      grantedBy: 'Circle',
    });
    assert.equal(lost.kind, 'lostCopy');
    assert.equal(lost.name, 'Grand Codex');
  });

  it('clamps an over-long label by code point, inclusive of the ellipsis', () => {
    const long = learnedRecipeSource({
      sourceItemUuid: null,
      granted: true,
      grantedBy: 'A'.repeat(200),
    });
    assert.equal(long.name, `${'A'.repeat(63)}…`);
    assert.equal([...long.name].length, 64, 'the ellipsis counts against the 64');

    // Exactly at the bound: a contract-legal label renders verbatim, un-ellipsised.
    const exact = learnedRecipeSource({
      sourceItemUuid: null,
      granted: true,
      grantedBy: 'B'.repeat(64),
    });
    assert.equal(exact.name, 'B'.repeat(64));

    // Astral plane. `String.prototype.slice(0, 63)` cuts BETWEEN the halves of the
    // 32nd surrogate pair and leaves a lone surrogate that renders as tofu.
    const astral = learnedRecipeSource({
      sourceItemUuid: null,
      granted: true,
      grantedBy: '🜂'.repeat(100),
    });
    assert.equal(astral.name, `${'🜂'.repeat(63)}…`);
    // `[...str]` iterates CODE POINTS, so a lone surrogate.
    const lone = [...astral.name].filter((point) => {
      const code = point.codePointAt(0);
      return code >= 0xd8_00 && code <= 0xdf_ff;
    });
    assert.equal(lone.length, 0, 'no half of a surrogate pair survives the clamp');
  });

  it('carries both grant fields through the projected row', () => {
    const row = projectLearnedRecipeRow({
      recipeId: 'r1',
      sourceItemUuid: null,
      granted: true,
      grantedBy: 'Circle',
    });
    assert.equal(row.sourceKind, 'granted');
    assert.equal(row.sourceName, 'Circle');
    // The projection keeps the DERIVED pair only.
    assert.ok(!('grantedBy' in row), 'the raw label is not republished');
    assert.ok(!('granted' in row), 'the raw flag is not republished');
    assert.equal(row.noRefundReason, 'noSource');
  });
});

describe('KnowledgeLearnedRow untrusted-text contract', () => {
  const source = readFileSync(
    resolve(repoRoot, 'src/ui/svelte/apps/manager/knowledge/KnowledgeLearnedRow.svelte'),
    'utf8'
  );

  it('renders the source line as text and nothing else', () => {
    assert.ok(!source.includes('{@html'), 'the row must never render raw HTML');
    assert.ok(!/\bhref\b/.test(source), 'the row must never render a link');
    // `title` is allowed — it carries the RECIPE name.
    for (const [, expression] of source.matchAll(/\btitle=\{([^}]*)\}/g)) {
      assert.doesNotMatch(
        expression,
        /source/i,
        `title must not carry the source name: ${expression}`
      );
    }
  });

  it('never substitutes through a mechanism that interprets $ patterns', () => {
    // `String.prototype.replace` interprets `$&`.
    assert.ok(!/\.replace\(/.test(source), 'no replace-based substitution');
    assert.ok(!/localize\([^)]*,/.test(source), 'no format-based substitution');
    assert.ok(
      source.includes('<span data-knowledge-source-name>'),
      'the label is rendered as its own text node between the translated fragments'
    );
  });
});
