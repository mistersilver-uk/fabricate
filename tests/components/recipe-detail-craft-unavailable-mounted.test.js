import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { focusPaneControl } from '../../src/ui/svelte/apps/crafting/detailPaneDismiss.js';
import { craftability, multiStepRecipe, recipe } from '../helpers/crafting-fixtures.js';
import {
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-recipe-detail-craft-unavailable-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/RecipeDetail.svelte',
});

const CHECK = { dc: 15, rollFormula: '1d20', skill: null, optional: false, mandatory: true };
const band = {
  kind: 'option',
  band: true,
  groupId: 'g-haft',
  groupName: 'Haft',
  selectedOptionIndex: 1,
  options: [
    { optionIndex: 0, satisfied: true, parts: [{ name: 'Oak Haft', have: 3, need: 1 }] },
    { optionIndex: 1, satisfied: false, parts: [{ name: 'Ash Haft', have: 0, need: 1 }] },
  ],
};
const UNMET = { unmet: [{ id: 'trained', name: 'Trained crafter' }], actor: 'Akra', names: '' };

const CASES = [
  ['simple', recipe({ modeToken: 'simple' }), {}],
  ['ingredient-routed', recipe({ modeToken: 'routedByIngredients' }), {}],
  ['routed by check', recipe({ modeToken: 'routedByCheck', check: CHECK }), {}],
  ['progressive', recipe({ modeToken: 'progressive', check: CHECK }), {}],
  [
    'iterative',
    recipe({
      modeToken: 'iterative',
      iterative: { goal: {}, workpiece: null, requirements: { actor: 'Akra', unmet: [] } },
    }),
    {},
  ],
  [
    'iterative with an unmet prerequisite',
    recipe({
      modeToken: 'iterative',
      iterative: { goal: {}, workpiece: null, requirements: UNMET },
    }),
    { canCraft: true },
  ],
  ['multi-step', multiStepRecipe(), {}],
  ['a player choice not made yet', recipe(), { ingredientChoices: [band] }],
];

const craftOf = (target) =>
  target.querySelector(':scope [data-recipe-header] [data-crafting-craft]');

describe('The Craft button while a recipe cannot be crafted', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  for (const [name, fixture, live] of CASES) {
    it(`stays in place, unavailable and inert, for a ${name} recipe`, async () => {
      const crafted = [];
      const target = await harness.mount({
        recipe: fixture,
        selectedSetId: fixture.defaultSetId,
        craftability: craftability({ canCraft: false, ...live }),
        onCraft: () => {
          crafted.push('craft');
        },
      });
      const craft = craftOf(target);
      assert.ok(Boolean(craft), 'Craft keeps its place in the header');
      assert.equal(craft.getAttribute('aria-disabled'), 'true');
      assert.equal(craft.disabled, false, 'it stays focusable');
      assert.equal(craft.getAttribute('data-crafting-craft-disabled'), 'true');
      assert.ok(craft.className.includes('is-unavailable'));
      const reasonId = craft.getAttribute('aria-describedby');
      assert.ok(craft.querySelector(`[id="${reasonId}"]`)?.textContent.trim(), 'it says why');
      craft.click();
      assert.deepEqual(crafted, [], 'no press starts a craft');
    });
  }

  it('describes the unavailable button with the status the header states', async () => {
    const target = await harness.mount({
      recipe: recipe({ browseStatus: 'missingMaterials' }),
      craftability: craftability({ canCraft: false }),
    });
    const craft = craftOf(target);
    const chip = target.querySelector(':scope .player-detail-header-meta [data-crafting-status]');
    const reason = craft.querySelector(`[id="${craft.getAttribute('aria-describedby')}"]`);
    assert.equal(reason.textContent.trim(), chip.textContent.trim());
  });

  it('leaves a craftable recipe pressable when the GM authority refuses it', async () => {
    const crafted = [];
    const target = await harness.mount({
      recipe: recipe(),
      craftability: craftability({ canCraft: true }),
      authorityRefusal: 'No active GM',
      onCraft: () => {
        crafted.push('craft');
      },
    });
    const craft = craftOf(target);
    assert.ok(!craft.hasAttribute('aria-disabled'));
    craft.click();
    assert.equal(crafted.length, 1);
  });

  it('follows the listing when nothing evaluated the craftability', async () => {
    const blocked = await harness.mount({
      recipe: recipe({ browseStatus: 'missingMaterials' }),
      craftability: null,
    });
    assert.equal(craftOf(blocked).getAttribute('aria-disabled'), 'true');
    harness.remount();
    const unknown = await harness.mount({
      recipe: recipe({ browseStatus: 'available' }),
      craftability: null,
    });
    assert.ok(!craftOf(unknown), 'no claim either way');
  });

  it('takes focus to the close button, not the unavailable button, after a dismissal', async () => {
    const target = await harness.mount({
      recipe: recipe(),
      craftability: craftability({ canCraft: false }),
    });
    const close = target.ownerDocument.createElement('button');
    close.setAttribute('data-crafting-detail-close', '');
    target.appendChild(close);
    assert.equal(focusPaneControl(target), true);
    assert.ok(target.ownerDocument.activeElement === close);
  });

  const hiding = (hiddenFields, overrides = {}) =>
    recipe({
      redaction: { redacted: true, hiddenFields },
      browseStatus: 'discovery',
      ...overrides,
    });
  const TEASERS = [
    ['simple', hiding(['ingredients'])],
    ['available in the listing', hiding(['ingredients'], { browseStatus: 'available' })],
    ['short in the listing', hiding(['ingredients'], { browseStatus: 'missingMaterials' })],
    [
      'routed by check',
      hiding(['ingredients', 'results'], { modeToken: 'routedByCheck', check: CHECK }),
    ],
    ['progressive', hiding([], { modeToken: 'progressive', check: CHECK })],
    [
      'iterative',
      hiding(['ingredients', 'results', 'description'], {
        modeToken: 'iterative',
        iterative: { goal: {}, workpiece: { runId: 'run-1', counters: [] } },
      }),
    ],
    [
      'multi-step',
      hiding(['results'], {
        ...multiStepRecipe(),
        redaction: { redacted: true, hiddenFields: ['results'] },
        browseStatus: 'discovery',
      }),
    ],
  ];

  it('draws the same unavailable Craft button on every redacted teaser, and it does nothing', async () => {
    const seen = [];
    for (const [name, teaser] of TEASERS) {
      const crafted = [];
      const target = await harness.mount({
        recipe: teaser,
        craftability: craftability({ canCraft: name === 'simple' }),
        rollResult: name === 'simple' ? { success: true, results: null } : null,
        onCraft: () => {
          crafted.push('craft');
        },
        onContinue: () => {
          crafted.push('continue');
        },
      });
      const craft = craftOf(target);
      assert.ok(Boolean(craft), `${name}: the button keeps its place`);
      assert.equal(craft.getAttribute('aria-disabled'), 'true');
      craft.click();
      assert.deepEqual(crafted, [], `${name}: a press starts nothing`);
      assert.ok(!target.querySelector('[data-crafting-continue]'), `${name}: no Continue`);
      assert.ok(!target.querySelector('[data-recipe-add-to-list]'), `${name}: no Add to list`);
      const reason = craft.querySelector(`[id="${craft.getAttribute('aria-describedby')}"]`);
      seen.push(
        [
          craft.textContent.trim(),
          craft.querySelector('i')?.className,
          reason?.textContent.trim(),
        ].join('|')
      );
      harness.remount();
    }
    assert.equal(new Set(seen).size, 1, 'label, icon and reason are the same for every teaser');
    assert.ok(seen[0].split('|', 3)[2], 'and it says why');
  });

  it('keeps the busy and continue primaries as they were', async () => {
    const busy = await harness.mount({
      recipe: recipe(),
      craftability: craftability({ canCraft: false }),
      busy: true,
    });
    assert.ok(!craftOf(busy).className.includes('is-unavailable'), 'busy is not unavailable');
    assert.equal(craftOf(busy).getAttribute('aria-busy'), 'true');
    harness.remount();
    const continuing = await harness.mount({
      recipe: recipe({
        modeToken: 'iterative',
        iterative: { goal: {}, workpiece: { runId: 'run-1', counters: [] } },
      }),
      craftability: craftability({ canCraft: false }),
    });
    assert.ok(Boolean(continuing.querySelector('[data-crafting-continue]')));
    assert.ok(!continuing.querySelector('[data-crafting-craft]'));
  });
});
