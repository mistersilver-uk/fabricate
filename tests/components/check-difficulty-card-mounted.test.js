/** The difficulty card, driven through its controls. */
import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { CHECKS_TREE_RAW_MODULES } from '../helpers/checksHarnessModules.js';
import { normalizeCheckEvaluation } from '../../src/systems/normalize/checkEvaluation.js';
import { evaluateCheckReadiness } from '../../src/ui/svelte/apps/manager/checks/checksReadiness.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const CHECKS = 'FABRICATE.Admin.Manager.Checks';
const DIFFICULTY = `${CHECKS}.Count.Difficulty`;
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-difficulty-',
  // The count callouts read the readiness evaluator, so the card takes the tree's closure.
  rawModules: CHECKS_TREE_RAW_MODULES,
  compiledModules: [
    'src/ui/svelte/components/RadioCardGroup.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/RollDataExpressionInput.svelte',
    'src/ui/svelte/apps/manager/checks/CheckCharacterValueField.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDifficultyCard.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/CheckDifficultyCard.svelte',
});

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

/** The real control inside a segment is the visually hidden radio. */
function choose(root, attr, value) {
  const radio = root.querySelector(`[${attr}="${value}"] input[type="radio"]`);
  assert.ok(radio, `a radio exists for ${attr}="${value}"`);
  radio.checked = true;
  radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
  return radio;
}

describe('the Difficulty card writes what its controls say', () => {
  it('CHOOSING a comparison segment emits the new threshold mode', async () => {
    const emitted = [];
    const root = await harness.mount({
      dc: 12,
      thresholdMode: 'meet',
      onChange: (patch) => emitted.push(patch),
    });
    assert.ok(
      root.querySelector('[data-threshold-mode-option="meet"]').classList.contains('is-active'),
      'the authored mode is the lit one before anything is touched'
    );
    choose(root, 'data-threshold-mode-option', 'exceed');
    assert.deepEqual(emitted.at(-1), { thresholdMode: 'exceed' });
  });

  it('re-choosing the mode already in force writes nothing', async () => {
    const emitted = [];
    const root = await harness.mount({
      dc: 12,
      thresholdMode: 'meet',
      onChange: (patch) => emitted.push(patch),
    });
    choose(root, 'data-threshold-mode-option', 'meet');
    assert.equal(emitted.length, 0, 'a no-op selection must not dirty the draft');
  });

  it('CHOOSING a DC source emits the new mode', async () => {
    const emitted = [];
    const root = await harness.mount({
      showDcSource: true,
      dc: 12,
      dcMode: 'static',
      onChange: (patch) => emitted.push(patch),
    });
    choose(root, 'data-dc-mode-option', 'dynamic');
    assert.deepEqual(emitted.at(-1), { dcMode: 'dynamic' });
  });

  it('re-choosing the DC source already in force writes nothing', async () => {
    const emitted = [];
    const root = await harness.mount({
      showDcSource: true,
      dc: 12,
      dcMode: 'dynamic',
      onChange: (patch) => emitted.push(patch),
    });
    choose(root, 'data-dc-mode-option', 'dynamic');
    assert.equal(emitted.length, 0);
  });

  it('withholds the DC-source chooser entirely when the slot carries no dcMode', async () => {
    const root = await harness.mount({ dc: 12 });
    assert.ok(
      root.querySelector('[data-dc-mode-option]') === null,
      'a chooser writing a field nothing reads must not render'
    );
    assert.ok(root.querySelector('[data-check-dc]'), 'the base DC still does');
  });

  it("puts the activity's own noun in the DC-source copy", async () => {
    const root = await harness.mount({ showDcSource: true, dc: 12, recordNoun: 'gathering task' });
    const text = root.querySelector('[data-dc-mode-option="static"]').textContent;
    assert.ok(
      text.includes(rendered(`${CHECKS}.Crafting.DcStaticDesc`, { record: 'gathering task' })),
      'the noun fills the placeholder'
    );
  });

  it('names the fixed number and its record override by gathering’s scope', async () => {
    const read = async (scope) => {
      const root = await harness.mount({ offersTiers: false, scope, recordNoun: 'task' });
      const copy = root.querySelector('[data-check-target-source-option="fixed"]').textContent;
      const label = root.querySelector('[data-check-dc]').getAttribute('aria-label');
      harness.remount();
      return { copy, label };
    };
    const record = { record: 'task' };
    const overridden = rendered(`${CHECKS}.Evaluation.SourceFixedDescOverride`, record);
    const system = rendered(`${CHECKS}.Evaluation.SourceFixedDescSystem`, record);
    const task = await read('task');
    assert.ok(task.copy.includes(overridden), 'each task overrides it');
    assert.equal(task.label, localized(`${CHECKS}.Gathering.DcScope.DefaultDc`));
    const one = await read('system');
    assert.ok(one.copy.includes(system) && !one.copy.includes(overridden), 'one DC for all');
    assert.equal(one.label, localized(`${CHECKS}.Gathering.DcScope.SystemDc`));
    const other = await read(null);
    assert.ok(other.copy.includes(overridden), 'a crafting or salvage record overrides it');
    assert.equal(other.label, localized(`${CHECKS}.Crafting.BaseDc`), 'crafting keeps Base DC');
  });
});

describe("a counting check's Difficulty card", () => {
  const counting = (pool = {}, rest = {}) =>
    normalizeCheckEvaluation({
      product: 'count',
      direction: 'under',
      // A kept character-value target, inert under a count.
      target: { source: 'attribute', expression: '@skills.craft.value' },
      pool: { die: 10, base: '2', threshold: '8', required: 2, ...pool },
      ...rest,
    });

  const calloutTexts = (root) =>
    [...root.querySelectorAll('[data-check-count-callout]')].map((node) => [
      node.getAttribute('data-check-count-callout'),
      node.textContent.trim(),
    ]);

  it('edits Successes needed, with no Comparison and no target source', async () => {
    const emitted = [];
    const evaluation = counting();
    const root = await harness.mount({
      showDcSource: true,
      dc: 12,
      thresholdMode: 'exceed',
      evaluation,
      onChange: (patch) => emitted.push(patch),
    });
    assert.ok(
      !root.querySelector('[data-threshold-mode-option]'),
      'the per-die test is the only thresholdMode editor'
    );
    assert.ok(
      !root.querySelector('[data-check-target-source-option]'),
      'a count reads no target source'
    );
    assert.ok(
      !root.querySelector('[data-check-attribute-fields]'),
      'a kept character value stays inert'
    );
    assert.ok(
      !root.querySelector('[data-check-dc]'),
      'the DC is not the number a count must reach'
    );
    assert.equal(
      root.querySelector('.manager-checks-card-description').textContent.trim(),
      localized(`${DIFFICULTY}.Lead`)
    );
    assert.ok(
      root
        .querySelector('[data-dc-mode-option="static"]')
        .textContent.includes(
          rendered(`${DIFFICULTY}.StaticDesc`, { owner: rendered(`${CHECKS}.RecordNoun.Crafting`) })
        ),
      'the counting static source, owned by the default record noun'
    );
    assert.ok(
      root
        .querySelector('[data-dc-mode-option="dynamic"]')
        .textContent.includes(localized(`${DIFFICULTY}.DynamicDesc`))
    );
    assert.equal(
      root.querySelector(':scope fieldset:has([data-dc-mode-option]) legend')?.textContent.trim(),
      localized(`${DIFFICULTY}.SourceTitle`)
    );

    const input = root.querySelector('[data-check-count-required]');
    assert.equal(input.value, '2');
    assert.equal(input.getAttribute('aria-label'), localized(`${DIFFICULTY}.Required`));
    assert.equal(input.getAttribute('data-validation-target'), 'checks-count-required');
    input.closest('.fab-stepper').querySelectorAll('.fab-stepper-adjunct')[1].click();
    assert.deepEqual(emitted.at(-1), {
      evaluation: { ...evaluation, pool: { ...evaluation.pool, required: 3 } },
    });
  });

  it('a summing check keeps its Comparison and DC', async () => {
    const evaluation = counting({}, { product: 'sum', target: { source: 'fixed' } });
    const root = await harness.mount({ dc: 12, evaluation });
    assert.ok(Boolean(root.querySelector('[data-threshold-mode-option="meet"]')));
    assert.ok(Boolean(root.querySelector('[data-check-dc]')));
    assert.ok(!root.querySelector('[data-check-count-required]'));
  });

  it("states Validation's own required-count row, word for word, and no impossibility", async () => {
    const evaluation = counting({
      required: 1,
      explode: { enabled: true, faces: { kind: 'best' }, once: false },
    });
    const tiers = [{ id: 't-master', name: 'Masterwork', dc: 10, successes: 3 }];
    const check = { dc: 12, thresholdMode: 'meet', tiers, evaluation };
    const readiness = evaluateCheckReadiness(check, { mode: 'simple', activity: 'crafting' });
    const raised = readiness.issues.filter((issue) => issue.id.startsWith('countRequiredExceeds'));
    assert.deepEqual(
      raised.map((issue) => issue.id),
      ['countRequiredExceedsMaxPool'],
      'the fixture raises the ceiling row in Validation'
    );
    const expected = [
      [
        'countRequiredExceedsMaxPool',
        rendered(`${CHECKS}.Validation.IssueCountRequiredExceedsMaxPool`, {
          names: tiers[0].name,
          ceiling: '2',
        }),
      ],
    ];

    const root = await harness.mount({ evaluation, countTiers: tiers });
    assert.deepEqual(calloutTexts(root), expected);
    assert.equal(
      root.querySelector('[data-check-count-callout]').getAttribute('data-callout-tone'),
      'danger'
    );
  });

  it('a pool that reads the character states no shortfall and no callout, as the reference frame draws it', async () => {
    const evaluation = counting({ base: '@skills.craft.value', required: 9 });
    const root = await harness.mount({ evaluation, countTiers: [] });
    assert.deepEqual(calloutTexts(root), [], 'the character-dependent tick is Validation only');
  });

  it('grades no required count where the check grades none (countTiers null)', async () => {
    const root = await harness.mount({ evaluation: counting({ required: 5 }), countTiers: null });
    assert.deepEqual(calloutTexts(root), []);
  });

  it('says a literal base of zero fails unless modifiers add dice, only while zero fails', async () => {
    const root = await harness.mount({
      evaluation: counting({ base: '0', required: 0 }),
      countTiers: [],
    });
    assert.deepEqual(calloutTexts(root), [['countZeroPool', localized(`${DIFFICULTY}.ZeroPool`)]]);
    await harness.setProps({
      evaluation: counting({ base: '0', required: 0, zeroPoolFails: false }),
    });
    assert.deepEqual(calloutTexts(root), []);
  });
});

describe('the Difficulty card names the owner of its tiers by the record noun', () => {
  const NOUN = 'FABRICATE.Admin.Manager.Checks.RecordNoun';
  const fixedCopy = (owner) =>
    rendered('FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixedDesc', { owner });

  for (const record of ['Crafting', 'Salvage', 'Gathering', 'Action']) {
    it(`names ${record} tiers with the ${record} noun`, async () => {
      const root = await harness.mount({ recordNoun: rendered(`${NOUN}.${record}`) });
      assert.ok(root.textContent.includes(fixedCopy(rendered(`${NOUN}.${record}`))));
    });
  }

  for (const record of ['Salvage', 'Gathering']) {
    it(`names the ${record} record, not a tier, when the screen offers no tier table`, async () => {
      const noun = rendered(`${NOUN}.${record}`);
      const root = await harness.mount({ recordNoun: noun, offersTiers: false });
      const key = 'FABRICATE.Admin.Manager.Checks.Evaluation';
      assert.ok(
        root.textContent.includes(rendered(`${key}.SourceFixedDescOverride`, { record: noun }))
      );
      assert.ok(!mentions(root.textContent, `${key}.SourceFixedDesc`));
    });
  }

  it('falls back to the crafting noun, localized, when no noun is passed', async () => {
    const root = await harness.mount({});
    assert.ok(root.textContent.includes(fixedCopy(rendered(`${NOUN}.Crafting`))));
  });
});
