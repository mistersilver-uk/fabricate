/**
 * The Preview model facade: the goal, start and results models answer disjoint
 * keys that make up the flat model, and reading it draws no die and changes no dry run.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createDryRun,
  dryRunTerms,
  nextDryRunStep,
  startDryRunStep,
  withDryRunGate,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { iterativePreviewModel } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativePreviewModel.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import {
  addEdge,
  IDRIN,
  localize,
  materialPreview,
  oneStep,
  preview as worldPreview,
  press,
  pressUntil,
  requiring,
  STEADY_HAND,
  system,
  twoSteps,
} from './helpers/iterativePreviewWorld.js';
import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

installFoundryUtilsEnv();

const KEYED = createKeyedI18n();
const keyed = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const preview = (draft, options = {}) => worldPreview(draft, { ...options, localize: keyed });
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';

/** The facade's keys as they stood before the split, each present on every face even when null. */
const sorted = (list) => [...list].sort((a, b) => (a < b ? -1 : 1));
const MODEL_KEYS = sorted([
  'attempts',
  'cards',
  'checks',
  'circumstance',
  'contributionsSkipped',
  'counters',
  'description',
  'end',
  'fxKey',
  'goal',
  'last',
  'multiStep',
  'noActions',
  'phase',
  'prerequisites',
  'produced',
  'produces',
  'start',
  'status',
  'stepCount',
  'stepIndex',
  'steps',
  'statuses',
  'title',
]);

describe('Used up, and what a card uses', () => {
  it('reads the dry run without changing it', () => {
    const { dryRun, model } = materialPreview();
    const dry = press(startDryRunStep(dryRun), 'stoke', 'idle');
    const before = JSON.stringify(dry);
    model(dry);
    model(dry);
    assert.equal(JSON.stringify(dry), before);
  });
});

describe('the end', () => {
  it('reads every failure finish line', () => {
    const single = preview(
      oneStep((json) => (json.iterative.step.success = [atLeast('heat', 99)]))
    );
    const one = single.model(pressUntil(startDryRunStep(single.dryRun), 'stoke')).end;
    assert.deepEqual(
      [one.title, one.detail, one.produce, one.finish],
      [
        localized(`${PREVIEW}.CraftingFailed`),
        localized(`${PREVIEW}.EndFailure`, {
          rules: localized('FABRICATE.App.Journal.Iterative.Rule.Counter', {
            counter: 'Fuel',
            op: '≤',
            value: 0,
          }),
          ender: localized(`${PREVIEW}.EnderSession`),
          outcome: localized('FABRICATE.App.Journal.Iterative.Card.NoCheck'),
        }),
        localized(`${PREVIEW}.ProducesSet`, { set: 'Slag' }),
        localized(`${PREVIEW}.FinishFailedSingle`),
      ]
    );
    const first = preview(
      twoSteps((json) => (json.steps[0].iterative.success = [atLeast('heat', 99)]))
    );
    const earlyModel = first.model(pressUntil(startDryRunStep(first.dryRun), 'stoke'));
    assert.equal(earlyModel.steps[0].tone, 'danger');
    const early = earlyModel.end;
    assert.deepEqual(
      [early.title, early.produce, early.finish, early.next],
      [
        localized(`${PREVIEW}.StepFailed`, { index: 1 }),
        localized(`${PREVIEW}.ProducesNothing`),
        localized(`${PREVIEW}.FinishFailedNext`, { index: 1, next: 2 }),
        null,
      ]
    );
    const last = preview(
      twoSteps((json) => (json.steps[1].iterative.success = [atLeast('heat', 99)]))
    );
    const second = nextDryRunStep(
      pressUntil(press(startDryRunStep(last.dryRun), 'blast'), 'stoke')
    );
    const late = last.model(pressUntil(startDryRunStep(second), 'stoke')).end;
    assert.equal(late.finish, localized(`${PREVIEW}.FinishFailedLast`, { index: 2 }));
  });
});

describe('the dry run’s dice', () => {
  it('building the model draws nothing from the dry run’s twister', () => {
    let draws = 0;
    class Twister {
      random() {
        draws += 1;
        return 0.5;
      }
    }
    const draft = oneStep(addEdge('5 + 1d6'));
    const sys = system();
    const terms = dryRunTerms(draft, sys);
    const plan = previewCheckPlan({ terms, system: sys, actor: IDRIN });
    const build = (dryRun) => iterativePreviewModel({ dryRun, system: sys, plan, localize });
    const previous = globalThis.CONFIG;
    let uniform = 0;
    Object.assign(globalThis, { CONFIG: { Dice: { randomUniform: () => (uniform += 1) && 0.5 } } });
    try {
      const ready = createDryRun({
        terms,
        actor: IDRIN,
        seed: 7,
        Twister,
        gate: { system: sys, recipe: draft, prerequisites: null },
      });
      build(ready);
      assert.equal(draws, 0, 'the ready face draws no start die');
      const running = startDryRunStep(ready);
      const started = draws;
      build(running);
      assert.equal(draws, started, 'the cards draw no effect die');
    } finally {
      Object.assign(globalThis, { CONFIG: previous });
    }
    assert.equal(uniform, 0, 'nor any die from Foundry’s own generator');
  });
});

describe('the requirements and Start', () => {
  const prerequisites = [STEADY_HAND];
  const multi = { ...system(), features: { multiStepRecipes: true } };

  it('keeps the rows on step 2, where they block nothing', () => {
    const { dryRun, model, gate } = preview(twoSteps(requiring), { prerequisites, sys: multi });
    const ended = pressUntil(startDryRunStep(withDryRunGate(dryRun, gate)), 'stoke');
    assert.equal(ended.ended?.kind, 'success', 'the premise: step 1 succeeded');
    const second = model(nextDryRunStep(ended));
    assert.equal(second.stepIndex, 1);
    assert.deepEqual(
      second.prerequisites.rows.map(({ id, met }) => [id, met]),
      [['steady', false]]
    );
    assert.deepEqual([second.start.disabled, second.start.noteState], [false, 'ready']);
    assert.equal(second.prerequisites.warning, null, 'only step 1 warns');
  });
});

describe('the three models', () => {
  const faces = () => {
    const world = preview(oneStep());
    const running = startDryRunStep(world.dryRun);
    const ended = pressUntil(running, 'stoke');
    assert.equal(ended.phase, 'ended', 'the premise: the step ended');
    return { world, faces: { ready: world.dryRun, running, ended } };
  };

  it('answer disjoint keys whose union is the facade’s keys on every face', () => {
    const { world, faces: byFace } = faces();
    for (const [face, dryRun] of Object.entries(byFace)) {
      const keySets = [world.goalModel, world.startModel, world.resultsModel].map((read) =>
        Object.keys(read(dryRun))
      );
      const all = keySets.flat();
      assert.equal(new Set(all).size, all.length, `${face}: no key is answered twice`);
      assert.deepEqual(sorted(all), MODEL_KEYS, `${face}: the union`);
      assert.deepEqual(sorted(Object.keys(world.model(dryRun))), MODEL_KEYS, `${face}: the facade`);
    }
  });

  it('reach the card lines with the character’s name through the start model’s own bag', () => {
    const { world, faces: byFace } = faces();
    const [first] = world.startModel(byFace.running).cards;
    assert.equal(first.card.actorName, 'Idrin');
  });
});
