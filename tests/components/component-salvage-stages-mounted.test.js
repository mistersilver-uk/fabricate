/** The progressive salvage stage list forwards every edit to the view that owns it. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createRawSnippet } from 'svelte';

import { componentCatalogue } from '../../src/ui/svelte/components/resultRows.js';
import { callRecorder, componentCardHarness } from '../helpers/componentEditViewModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const harness = componentCardHarness('ComponentSalvageStages');
const SUMMARY = 'FABRICATE.Admin.Manager.Component.Complications.Summary';
const EDITOR = 'FABRICATE.Admin.Manager.Component.SalvageEditor';
let restoreI18n;
/** The host's `text`: the localized string, as the editor hands it down. */
const hostText = (key) => game.i18n.localize(key);

const COMPONENTS = Object.freeze([
  { id: 'cmp-scrap', name: 'Scrap Metal', difficulty: 4 },
  {
    id: 'cmp-dust',
    name: 'Dust',
    complications: [
      { id: 'cx-1', name: 'Choking cloud', severity: 'minor', activities: { salvage: true } },
      { id: 'cx-2', name: 'Craft only', severity: 'minor', activities: { crafting: true } },
    ],
  },
]);
const STAGES = Object.freeze([
  { id: 'res-1', componentId: 'cmp-scrap', quantity: 1 },
  { id: 'res-2', componentId: 'cmp-dust', quantity: 1 },
]);
const GROUP = Object.freeze({ id: 'grp-1', name: '', results: STAGES });
const DC_CARD = createRawSnippet(() => ({ render: () => '<section data-test-dc-card></section>' }));

async function mountWith(overrides = {}) {
  const { calls, record } = callRecorder();
  const target = await harness.mount({
    text: hostText,
    stageGroup: GROUP,
    stages: STAGES,
    resultKinds: ['component'],
    catalogue: componentCatalogue(COMPONENTS),
    nameProps: { 'data-salvage-result-component': '' },
    componentOptions: COMPONENTS,
    componentName: (id) => COMPONENTS.find((option) => option.id === id)?.name || '',
    onAddStage: record('add'),
    onRemoveStage: record('remove'),
    onMoveStage: record('move'),
    onUpdateResult: record('update'),
    onOpenComponent: record('open'),
    ...overrides,
  });
  return { calls, target };
}

const stage = (target, n) => target.querySelector(`[data-salvage-stage="${n}"]`);

describe('ComponentSalvageStages', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('draws every stage when two of them share an id', async () => {
    const twins = [
      { id: 'dup', componentId: 'cmp-scrap', quantity: 1 },
      { id: 'dup', componentId: 'cmp-dust', quantity: 1 },
    ];
    const { target } = await mountWith({ stages: twins, stageGroup: { ...GROUP, results: twins } });
    assert.ok(Boolean(stage(target, 1)) && Boolean(stage(target, 2)), 'both stages draw');
    harness.remount();
  });

  it('RED: forwards add, remove, move, a cleared pick and the one row Edit link', async () => {
    const { calls, target } = await mountWith();
    target.querySelector(':scope .manager-salvage-stage-add [data-add-salvage-result]').click();
    stage(target, 2).querySelector('[data-remove-salvage-result]').click();
    stage(target, 1).querySelector('[data-sortable-move="down"]').click();
    stage(target, 1).querySelector('[data-recipe-option-clear]').click();
    stage(target, 1).querySelector('[data-salvage-result-edit]').click();
    stage(target, 2).querySelector('[data-salvage-result-edit]').click();

    assert.deepEqual(
      calls.map(([name, ...args]) =>
        name === 'update' ? [name, args[0], args[1].id] : [name, ...args]
      ),
      [
        ['add'],
        ['remove', 'res-2'],
        ['move', 0, 1],
        ['update', 'grp-1', 'res-1'],
        ['open', 'cmp-scrap'],
        ['open', 'cmp-dust'],
      ]
    );
    assert.ok(
      !target.querySelector('[data-salvage-stage-complications-edit]'),
      'the stage row’s own Edit is the one route to the component that owns the complications'
    );
    harness.remount();
  });

  it('RED: the row Edit link’s name and tooltip name complications as well as difficulty', async () => {
    const { target } = await mountWith();
    const edit = stage(target, 2).querySelector('[data-salvage-result-edit]');
    assert.equal(edit.getAttribute('title'), localized(`${EDITOR}.EditDcHint`));
    assert.equal(
      edit.getAttribute('aria-label'),
      rendered(`${EDITOR}.EditResult`, { name: COMPONENTS[1].name })
    );
    harness.remount();
  });

  it('names the row Edit link literally for a component whose name carries $ patterns', async () => {
    const name = "Dust $& $` $' end";
    const { target } = await mountWith({ componentName: (id) => (id === 'cmp-dust' ? name : '') });
    assert.equal(
      stage(target, 2).querySelector('[data-salvage-result-edit]').getAttribute('aria-label'),
      rendered(`${EDITOR}.EditResult`, { name })
    );
    harness.remount();
  });

  // GUARD: red when the yield's macro names are not passed to the list.
  it('GUARD: the list’s trigger sentence names the macro the complication runs', async () => {
    const [scrap, dust] = COMPONENTS;
    const burst = {
      ...dust.complications[0],
      when: { stageMissed: true },
      macroUuid: 'Macro.burst',
    };
    const macro = { uuid: 'Macro.burst', name: 'Shrapnel Burst' };
    const { target } = await mountWith({
      macroOptions: [macro],
      componentOptions: [scrap, { ...dust, complications: [burst] }],
    });
    assert.equal(
      stage(target, 2).querySelector('.fab-complication-row-body').getAttribute('title'),
      rendered(`${SUMMARY}.SentenceWithEffects`, {
        clauses: localized(`${SUMMARY}.StageMissed`),
        effects: rendered(`${SUMMARY}.EffectMacro`, { name: macro.name }),
      })
    );
    harness.remount();
  });

  it('names a salvage trigger by its own label when a crafting trigger shares its id', async () => {
    const [scrap, dust] = COMPONENTS;
    const snapped = { ...dust.complications[0], when: { checkTrigger: 'trig-snap' } };
    const triggers = [
      { id: 'trig-snap', label: 'the spring snaps', activity: 'crafting' },
      { id: 'trig-snap', label: 'the salvage jams', activity: 'salvage' },
    ];
    const { target } = await mountWith({
      componentOptions: [scrap, { ...dust, complications: [snapped] }],
      complicationTriggerOptions: triggers,
    });
    const sentence = stage(target, 2)
      .querySelector('.fab-complication-row-body')
      .getAttribute('title');
    assert.equal(
      sentence,
      rendered(`${SUMMARY}.Sentence`, {
        clauses: rendered(`${SUMMARY}.CheckTriggerNamed`, { name: triggers[1].label }),
      }),
      'the salvage trigger keeps its own label'
    );
    assert.ok(!sentence.includes(triggers[0].label), 'a crafting trigger does not overwrite it');
    harness.remount();
  });

  // GUARD: red when the salvage activity filter is dropped.
  it('GUARD: draws each stage’s DC and only its yield’s salvage complications', async () => {
    const { target } = await mountWith();
    assert.equal(
      stage(target, 1).querySelector('[data-salvage-result-difficulty]').textContent,
      `${localized(`${EDITOR}.DifficultyShort`)} ${COMPONENTS[0].difficulty}`
    );
    assert.equal(
      stage(target, 2).querySelector('[data-salvage-result-difficulty]').textContent,
      localized(`${EDITOR}.DifficultyUnset`)
    );
    const band = target.querySelectorAll('[data-stage-complication]');
    assert.equal(band.length, 1, 'the crafting-only complication is filtered out');
    assert.ok(!stage(target, 1).classList.contains('has-band'), 'a stage with no band draws none');
    assert.ok(stage(target, 2).classList.contains('has-band'), 'the stage with a band is marked');
    assert.ok(!target.querySelector('[data-test-dc-card]'), 'no DC card without the snippet');
    assert.ok(!target.querySelector('[data-progressive-stage-threshold]'), 'nor any threshold');
    harness.remount();
  });

  it('puts the adder under the empty message, as the add-group control, and closes with the DC card', async () => {
    const { calls, target } = await mountWith({
      stageGroup: null,
      stages: [],
      difficultyCard: DC_CARD,
    });
    assert.ok(mentions(target.textContent, `${EDITOR}.NoResultsYet`));
    const adder = target.querySelector('[data-add-salvage-result]');
    assert.ok(adder.hasAttribute('data-add-salvage-group'), 'with no group it adds the group');
    adder.click();
    assert.deepEqual(calls, [['add']]);
    const card = target.querySelector('[data-test-dc-card]');
    assert.ok(Boolean(card), 'the view’s DC card renders');
    assert.ok(
      adder.compareDocumentPosition(card) === globalThis.window.Node.DOCUMENT_POSITION_FOLLOWING,
      'after the adder, closing the list'
    );
    harness.remount();
  });

  it('GUARD: a stage whose yield authors only crafting complications draws no body', async () => {
    // Red when the salvage activity filter is dropped: the crafting-only list would draw.
    const crafting = [{ ...COMPONENTS[1], complications: [COMPONENTS[1].complications[1]] }];
    const { target } = await mountWith({ componentOptions: [COMPONENTS[0], ...crafting] });
    const row = stage(target, 2);
    assert.ok(!row.querySelector('.fab-kicker'), 'no Complications kicker');
    assert.ok(!row.querySelector('[data-stage-complications]'), 'no list');
    assert.ok(!row.classList.contains('has-band'), 'and no has-band, so the body is hidden');
    assert.equal(row.querySelector('.fabricate-sortable-list-body').textContent.trim(), '');
    harness.remount();
  });

  // GUARD: red when the nested complication list is left reorderable.
  it('GUARD: holds every control while saving, and nothing anywhere reorders', async () => {
    const { calls, target } = await mountWith({ saving: true });
    assert.ok(Boolean(target.querySelector('[data-stage-complications]')), 'a list draws');
    assert.ok(!target.querySelector('[data-sortable-move]'), 'no list is reorderable');
    const disabled = [
      '[data-remove-salvage-result]',
      '[data-salvage-result-edit]',
      '[data-add-salvage-result]',
    ].map((selector) => [selector, target.querySelector(selector).disabled]);
    assert.deepEqual(
      disabled,
      disabled.map(([selector]) => [selector, true])
    );
    target.querySelector('[data-remove-salvage-result]').click();
    assert.deepEqual(calls, []);
    harness.remount();
  });
});
