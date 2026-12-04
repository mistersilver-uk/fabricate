/**
 * The recipe editor Preview's press scripts (issue 3013): each View Lab press case's script,
 * replayed over the lab's Preview world through the dry run's own functions, reaches the state its
 * frame is named for, under any seed, within 8 presses. A press with an outcome is taken in Choose
 * mode, at that tier of its own action's plan; a Roll-mode press rolls Foundry's dice, so a script holding one is only checked to name
 * library actions.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { PREVIEW_PRESS_SCRIPTS } from '../scripts/lib/view-lab-cases/managerRecipePreview.js';
import { VIEW_LAB_CASES } from '../scripts/lib/viewLabCases.js';
import { normalizeIterativeLibrary } from '../src/systems/normalize/iterativeLibrary.js';
import {
  createDryRun,
  dryRunStepCount,
  dryRunTerms,
  nextDryRunStep,
  startDryRunStep,
  takeDryRunAction,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import {
  chosenCheckSummary,
  previewCheckPlan,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { LabMersenneTwister } from './view-lab/foundry/labRandom.js';
import { buildLabContent, LAB_SYSTEM_IDS } from './view-lab/world/labContent.js';
import { seedIterativeRecipes, seedIterativeState } from './view-lab/world/labIterative.js';

const BRENNA = Object.freeze({ id: 'pc-brenna', getRollData: () => ({ abilities: {} }) });
const SEEDS = [1, 7, 8, 20_260_601, 4_294_967_295];
const MAX_PRESSES = 8;
const ROW = (id) => id.replace('manager-recipe-edit-iterative-preview-', '');

/** The Ironworks and recipe a press case opens, as its query and first steps name them. */
function caseWorld(viewCase) {
  const content = buildLabContent();
  seedIterativeState(content, viewCase.query.iterative);
  seedIterativeRecipes(content, [], viewCase.query.iterativeRecipes);
  const persisted = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.IRONWORKS);
  const system = { ...persisted, iterative: normalizeIterativeLibrary(persisted.iterative) };
  const edit = viewCase.steps.find((step) => /data-recipe-edit="/.test(step?.selector ?? ''));
  const recipeId = /data-recipe-edit="([^"]+)"/.exec(edit.selector)[1];
  const raw = content.recipes.find((entry) => entry.id === recipeId);
  // A stored draft carries its metadata; without it `Recipe.fromJSON` stamps it from `game`.
  const draft = { metadata: { version: '1.0.0' }, ...structuredClone(raw) };
  return { system, draft, terms: dryRunTerms(draft, system) };
}

/** Each press, with Start implied at each step's first press: the dry run after every entry. */
function replay(script, { system, terms }, seed) {
  // Each press is taken at its own action's plan, as the Preview's press builds it.
  const planOf = (actionId) =>
    previewCheckPlan({
      terms,
      system,
      actor: BRENNA,
      action: terms.iterative.actions.find((entry) => entry.id === actionId),
    });
  let dry = createDryRun({ terms, actor: BRENNA, seed, Twister: LabMersenneTwister });
  let presses = 0;
  for (const entry of script) {
    if (entry === 'next') {
      dry = nextDryRunStep(dry);
      continue;
    }
    if (dry.phase === 'ready') dry = startDryRunStep(dry);
    const check = entry.outcome ? chosenCheckSummary(planOf(entry.action), entry.outcome) : null;
    if (entry.outcome) assert.ok(check, `${entry.action} can take ${entry.outcome}`);
    dry = takeDryRunAction(dry, entry.action, check, {
      checkResult: entry.outcome ? { mode: 'chosen', outcomeId: entry.outcome } : null,
    });
    presses += 1;
  }
  return { dry, presses };
}

/** The state each replayable case's frame is named for. */
const EXPECTED = Object.freeze({
  result: (dry) => {
    assert.equal(dry.phase, 'running');
    assert.equal(dry.last.entry.actionId, 'stoke');
    assert.equal(dry.last.entry.check, null);
  },
  choose: (dry) => assert.equal(dry.last.checkResult.mode, 'chosen'),
  refusal: (dry) => {
    assert.equal(dry.phase, 'running');
    assert.equal(dry.last.refusal.reason, 'expression-invalid');
    assert.equal(dry.requestCount, 0);
  },
  sessions: (dry) => {
    assert.equal(dry.phase, 'running');
    assert.equal(dry.state.log.length, 6);
  },
  'step-done': (dry) => {
    assert.deepEqual([dry.phase, dry.stepIndex, dry.ended.kind], ['ended', 0, 'success']);
  },
  // Issue 3081: the step that ends rests in the terms, and the dry run ends it without waiting.
  'rest-end': (dry) => {
    assert.deepEqual([dry.phase, dry.stepIndex, dry.ended.kind], ['ended', 0, 'success']);
    assert.equal(dry.terms.recipe.steps[0].iterative.rest.label, 'Tempering');
  },
  'next-ready': (dry) => {
    assert.deepEqual([dry.phase, dry.stepIndex], ['ready', 1]);
    const carried = startDryRunStep(dry).state.counters;
    const ended = dry.steps[0].iterative.counters;
    const values = (rows) => rows.map(({ counterId, value }) => [counterId, value]);
    assert.deepEqual(values(carried), values(ended), 'step 2 starts with step 1’s counters');
  },
  finished: (dry) => {
    assert.deepEqual([dry.phase, dry.ended.kind], ['ended', 'success']);
    assert.equal(dry.stepIndex, dryRunStepCount(dry) - 1, 'on the last step');
    assert.equal(dry.produced.at(-1).group.id, 'iw-edge-fine');
  },
  // Issue 3020: the edge step ends on its fine group, which links a macro in the three macro states.
  ...Object.fromEntries(
    ['macro', 'macro-off', 'macro-missing', 'macro-many'].map((row) => [
      row,
      (dry) => {
        assert.deepEqual([dry.phase, dry.ended.kind], ['ended', 'success']);
        assert.equal(dry.ended.resultGroupId, 'iw-edge-fine');
      },
    ])
  ),
  failed: (dry) => assert.deepEqual([dry.phase, dry.ended.kind], ['ended', 'failure']),
  // Issue 3184: Molten rides out step 1 at 1 session, runs out in step 2's session, and still names the end.
  'failed-carried': (dry) => {
    assert.deepEqual([dry.phase, dry.stepIndex, dry.ended.kind], ['ended', 1, 'failure']);
    const carried = dry.steps[0].iterative.statuses;
    assert.deepEqual(
      carried.map(({ statusId, remaining }) => [statusId, remaining]),
      [['molten', 1]]
    );
    assert.deepEqual(dry.ended.rules, [{ source: 'status', op: 'in', statusIds: ['molten'] }]);
    assert.deepEqual(dry.state.statuses, [], 'the countdown has removed it');
  },
  narrow: (dry) => assert.deepEqual([dry.phase, dry.stepIndex], ['running', 1]),
  // Issue 3089: each stoke applies Roaring, and every session then cools the piece.
  statuses: (dry) => {
    assert.equal(dry.phase, 'running');
    assert.deepEqual(
      dry.state.statuses.map((row) => row.statusId),
      ['roaring']
    );
  },
  'every-session': (dry) => {
    assert.equal(dry.phase, 'running');
    assert.ok(
      dry.last.entry.everySession.some((row) => row.delta !== 0),
      'every session moves'
    );
  },
  // Issue 3090: each session names the circumstance it was worked in, starting Normal.
  'circumstance-log': (dry) => {
    assert.equal(dry.phase, 'running');
    const worked = dry.state.log.map((entry) => entry.circumstance?.id);
    assert.equal(worked.length, 2);
    assert.equal(worked[0], 'normal');
    assert.ok(
      worked.every((circumstanceId) => ['normal', 'good', 'poor'].includes(circumstanceId)),
      `${worked} are the library's`
    );
  },
  used: (dry) => {
    assert.equal(dry.phase, 'running');
    const used = dry.state.log.flatMap((entry) => entry.used);
    const coal = { type: 'component', componentId: 'iw-coal' };
    const row = { materialId: 'fuel', optionId: 'coal', match: coal, quantity: 1 };
    assert.deepEqual(used, [row, row], 'each stoke uses up fuel’s first option');
  },
  // Issue 3088: step 2 is ready after step 1, its requirements treated as met in the case's clicks.
  'requirements-later-step': (dry) => assert.deepEqual([dry.phase, dry.stepIndex], ['ready', 1]),
  // Issue 3088: Bellows adds 1 to Stoke's heat gain, and the entry records it.
  modifier: (dry) => {
    assert.equal(dry.phase, 'running');
    assert.deepEqual(
      dry.last.entry.adjustments.flatMap((row) => row.adjustmentIds),
      ['bellows']
    );
  },
});

const pressCases = () =>
  Object.keys(PREVIEW_PRESS_SCRIPTS).map((id) => VIEW_LAB_CASES.find((entry) => entry.id === id));
/** Whether a script takes a checked action in Roll mode, which rolls Foundry's own dice. */
function rollsFoundryDice(viewCase) {
  const { system } = caseWorld(viewCase);
  const checked = new Set(
    system.iterative.actions.filter((entry) => entry.check === 'roll').map((entry) => entry.id)
  );
  return PREVIEW_PRESS_SCRIPTS[viewCase.id].some(
    (entry) => entry !== 'next' && !entry.outcome && checked.has(entry.action)
  );
}

before(() => installFoundryUtilsEnv());
after(() => {
  delete globalThis.foundry;
});

describe('the Preview press scripts', () => {
  it('each name a Preview case and only the actions its library holds', () => {
    for (const viewCase of pressCases()) {
      assert.ok(viewCase, 'a script names a case');
      const { system } = caseWorld(viewCase);
      const ids = new Set(system.iterative.actions.map((entry) => entry.id));
      for (const entry of PREVIEW_PRESS_SCRIPTS[viewCase.id]) {
        if (entry !== 'next') assert.ok(ids.has(entry.action), `${viewCase.id}: ${entry.action}`);
      }
    }
  });

  it('state every replayable case, so a case that rolls Foundry’s dice is the only kind left out', () => {
    const replayable = pressCases()
      .filter((viewCase) => !rollsFoundryDice(viewCase))
      .map((viewCase) => ROW(viewCase.id));
    const byName = (left, right) => left.localeCompare(right);
    assert.deepEqual(replayable.sort(byName), Object.keys(EXPECTED).sort(byName));
  });

  it('each case’s clicks take its script: Start before a first press and after each Next', () => {
    const START = /\[data-iterative-preview-start\]$/;
    const NEXT = /\[data-iterative-preview-next\]$/;
    const MODE = /\[data-iterative-preview-mode-option="(\w+)"\]$/;
    const TIER = /\.fabricate-popover \[data-iterative-preview-tier="(\w+)"\]$/;
    const CARD = /\[data-iterative-action="(\w+)"\] \.fabricate-list-row-open$/;
    for (const viewCase of pressCases()) {
      const decoded = [];
      const asks = [];
      let started = false;
      let startClicks = 0;
      let mode = 'roll';
      for (const { selector = '' } of viewCase.steps) {
        if (START.test(selector)) {
          started = true;
          startClicks += 1;
        } else if (NEXT.test(selector)) {
          started = false;
          decoded.push('next');
          asks.push(false);
        } else if (MODE.test(selector)) mode = MODE.exec(selector)[1];
        else if (CARD.test(selector)) {
          assert.ok(started, `${viewCase.id}: a press before its step is started`);
          decoded.push({ action: CARD.exec(selector)[1] });
          asks.push(mode === 'choose');
        } else if (TIER.test(selector)) {
          assert.equal(mode, 'choose', `${viewCase.id}: a tier is asked for in Choose mode`);
          decoded.at(-1).outcome = TIER.exec(selector)[1];
        }
      }
      for (const [at, asked] of asks.entries()) {
        if (asked) assert.ok(decoded[at].outcome, `${viewCase.id}: a Choose press asks for a tier`);
      }
      const script = PREVIEW_PRESS_SCRIPTS[viewCase.id];
      assert.deepEqual(decoded, script, viewCase.id);
      const nexts = script.filter((entry) => entry === 'next').length;
      const expected = 1 + nexts - (script.at(-1) === 'next' ? 1 : 0);
      assert.equal(startClicks, expected, `${viewCase.id}: each step is started once`);
    }
  });

  for (const row of Object.keys(EXPECTED)) {
    it(`reach ${row} under every seed, within ${MAX_PRESSES} presses`, () => {
      const viewCase = VIEW_LAB_CASES.find((entry) => ROW(entry.id) === row);
      const world = caseWorld(viewCase);
      for (const seed of SEEDS) {
        const { dry, presses } = replay(PREVIEW_PRESS_SCRIPTS[viewCase.id], world, seed);
        assert.ok(presses <= MAX_PRESSES, `${row} takes ${presses} presses`);
        EXPECTED[row](dry);
      }
    });
  }
});
