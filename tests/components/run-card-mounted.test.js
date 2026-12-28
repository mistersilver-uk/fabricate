// Mounted coverage for RunCard: status chip + data hooks.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import { runAttentionPresentation } from '../../src/ui/svelte/apps/journal/journalRunStatus.js';
import { chipToneOf } from '../helpers/chipTone.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  WORKPIECE_ACTOR,
  WORKPIECE_NOW,
  WORKPIECE_PLAYER,
  installWorkpieceEnv,
  workpieceActor,
  workpieceContent,
  workpieceListing,
  workpieceKeyedLocalize,
  workpieceModel,
  workpieceRuns
} from '../helpers/iterativeJournalListing.js';
import { makeCraftingRun } from '../helpers/journal-fixtures.js';
import { NON_PHRASING_CONTENT } from '../helpers/listRowContract.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import { assertMatchesBaseline, normalizedMarkup } from '../helpers/markupBaseline.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness
} from '../helpers/svelte-component-harness.js';
import { makeGetFlag, seedFabricateFlag } from '../view-lab/world/labFlags.js';
import { seedIterativeWorkpieces } from '../view-lab/world/labIterativeRuns.js';
import { seedSupplyEntries } from '../view-lab/world/labIterativeSupply.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const RUN_CARD_BASELINE = resolve(import.meta.dirname, '../fixtures/runCardBaseline.json');
const JOURNAL = 'FABRICATE.App.Journal';
const compact = (unit, count) => localized(`${JOURNAL}.Duration.Compact${unit}`, { count });
const eightMinutes20 = `${compact('Minute', 8)} ${compact('Second', 20)}`;
const STATUS = `${JOURNAL}.Status`;
let restoreI18n;

/** A name from content, as accname computes one: hidden nodes skipped, an `aria-label` taken whole. */
function nameFromContent(node) {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1 || node.getAttribute('aria-hidden') === 'true') return '';
  return node.getAttribute('aria-label') ?? [...node.childNodes].map(nameFromContent).join(' ');
}

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-run-card-',
  rawModules: [
    // The raw closure the shared `<Select>` reaches through
    // `SearchablePopover`, which the compiled `<Chip>` closure below arrives with.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/formatDuration.js',
    'src/systems/foundryCalendar.js',
    'src/ui/presenters/runStageAnchor.js',
    'src/ui/svelte/apps/journal/journalRunStatus.js',
    // The Resting meta words its time, and the badge reads the supply.
    'src/ui/presenters/worldTimeLabel.js',
    'src/ui/presenters/iterative/iterativeSupply.js',
    'src/systems/iterative/sessionSupply.js',
    'src/systems/iterative/iterativeRefusals.js',
    'src/config/flags.js',
    'src/systems/normalize/checkEvaluation.js',
    'src/systems/iterative/counterRule.js',
    'src/systems/normalize/iterativeRecord.js',
    'src/systems/normalize/iterativeCounterRule.js',
    'src/systems/normalize/everySessionEffects.js',
    'src/systems/iterative/actionCategory.js',
    'src/systems/normalize/iterativeAdjustments.js',
    'src/systems/normalize/iterativeCheck.js',
    'src/systems/normalize/iterativeCircumstances.js',
    'src/systems/normalize/iterativeStartRules.js',
    'src/systems/normalize/workpieceStatuses.js',
    'src/systems/normalize/iterativeLibrary.js',
    'src/systems/normalize/iterativeRuleLists.js',
    'src/systems/normalize/iterativeSessionSupply.js',
    'src/utils/scalars.js',
    'src/systems/runLifecycleState.js',
    // The run's status is a `<Chip>`.
    ...STATUS_TONE_RAW_MODULES
  ],
  compiledModules: [
    // The journal's status pill is the shared chip, which arrives with the searchable popover.
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    // The shared primitives this tree draws.
    ...PLAYER_APP_COMPILED_MODULES,
    'src/ui/svelte/components/RunProgress.svelte',
    'src/ui/svelte/components/StageBars.svelte',
    'src/ui/svelte/apps/journal/RunCard.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/journal/RunCard.svelte'
});

describe('RunCard mounted behavior', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('renders the name, status chip, and stable data hooks', async () => {
    const run = makeCraftingRun();
    const target = await harness.mount({ run, now: 0 });
    const card = target.querySelector('.journal-run-card');
    assert.equal(card.getAttribute('data-run-id'), 'run-craft-1');
    assert.equal(card.getAttribute('data-run-type'), 'crafting');
    assert.equal(card.getAttribute('data-run-status'), 'waiting');
    assert.ok(card.textContent.includes(run.names.title), 'run name rendered');
    // The run status is the shared chip. `data-run-status` is restated at the call
    // site through the chip's rest spread, because it is the caller's fact rather than the
    // primitive's — and the tone is read off the class the chip itself emits, not off a second
    // copy of the tone in a `data-*` attribute of its own.
    const chip = card.querySelector('.journal-run-status');
    assert.equal(chip.getAttribute('data-run-status'), 'waiting', 'chip carries the run status');
    assert.equal(chip.textContent.trim(), localized(`${STATUS}.inProgress`), 'chip renders the merged label');
    assert.equal(chipToneOf(chip), 'info', 'an unpaused active run wears the in-progress chip');
    assert.ok(chip.classList.contains('is-list'), 'the row pill takes the list density');
  });

  it('gives a waiting run and an in-progress run the one merged badge', async () => {
    const seen = [];
    for (const derivedStatus of ['waiting', 'inProgress']) {
      const target = await harness.mount({ run: { ...makeCraftingRun(), derivedStatus }, now: 0 });
      const chip = target.querySelector('.journal-run-status');
      seen.push({
        status: chip.getAttribute('data-run-status'),
        text: chip.textContent.trim(),
        tone: chipToneOf(chip),
        icon: chip.querySelector('i')?.className
      });
      harness.remount();
    }
    assert.equal(seen[0].text, seen[1].text, 'one word for both');
    assert.equal(seen[0].tone, seen[1].tone, 'one tone for both');
    assert.equal(seen[0].icon, seen[1].icon, 'one glyph for both');
    assert.equal(seen[0].text, localized(`${STATUS}.inProgress`), 'and the surviving word is In progress');
    assert.deepEqual(
      seen.map((entry) => entry.status),
      ['waiting', 'inProgress'],
      'the projection still distinguishes what the player is shown as one state'
    );
  });

  it('routes the vocabulary tones the chip does NOT share through the map', async () => {
    // `ready` and `succeeded` return `tone: 'success'`, which `Chip` does not paint.
    for (const [derivedStatus, tone] of [
      ['ready', 'positive'],
      ['succeeded', 'positive'],
      ['cancelled', 'neutral'],
      ['inProgress', 'info'],
      ['waiting', 'info'],
      ['failed', 'danger']
    ]) {
      const target = await harness.mount({ run: { ...makeCraftingRun(), derivedStatus }, now: 0 });
      assert.equal(
        chipToneOf(target.querySelector('.journal-run-status')),
        tone,
        `a ${derivedStatus} run wears the ${tone} chip`
      );
      harness.remount();
    }
  });

  // An Active row must say which of the player's runs is waiting on them.
  for (const [label, run, kind, tone, labelKey] of [
    ['a choice', { awaitingChoice: true }, 'choice', 'accent', 'awaitingChoice'],
    ['materials', { actions: { disabledReason: 'selectionRequired' } }, 'materials', 'warning', 'needsMaterials'],
  ]) {
    it(`marks an Active row waiting on ${label}`, async () => {
      const target = await harness.mount({ run: { ...makeCraftingRun(), ...run }, now: 0 });
      const chip = target.querySelector('[data-run-attention]');
      assert.equal(chip.getAttribute('data-run-attention'), kind);
      assert.equal(chipToneOf(chip), tone);
      assert.equal(chip.textContent.trim(), localized(`${STATUS}.${labelKey}`));
      // The status chip is still there.
      assert.ok(target.querySelector('.journal-run-status'));
    });
  }

  // A gathering row projected by the builder wears the same Needs tools signal a
  // crafting stage does while its Tool is neither held nor supplied by a station.
  for (const [label, toolsMissing] of [['lacks', true], ['has', false]]) {
    it(`a ready gathering run that ${label} its Tool ${toolsMissing ? 'shows' : 'does not show'} Needs tools`, async () => {
      const [run] = new RunJournalBuilder({
        gatheringRunSource: {
          getActiveRuns: () => [{
            id: 'g1', craftingSystemId: 'sys-1', environmentId: 'env-1', taskId: 't1',
            status: 'waitingTime', lifecycleVersion: 1, runRevision: 0,
            timeGate: { requiredSeconds: 60, availableAt: 100 },
          }],
          getRunHistory: () => []
        },
        getGatheringTask: () => ({ name: 'Forage', resolutionMode: 'straight' }),
        gatheringToolsMissing: () => toolsMissing,
        nowWorldTime: () => 200
      }).buildListing({ actor: { id: 'a', uuid: 'Actor.a', isOwner: true }, viewer: { isGM: false } }).activeRuns;
      const target = await harness.mount({ run, now: 200 });
      const chip = target.querySelector('[data-run-attention]');
      assert.equal(Boolean(chip), toolsMissing);
      if (!toolsMissing) return;
      assert.equal(chip.getAttribute('data-run-attention'), 'tools');
      assert.equal(chipToneOf(chip), 'warning');
      assert.equal(chip.textContent.trim(), localized(`${STATUS}.needsTools`));
    });
  }

  // The one state that needs an irreversible click gets an Active-row signal: a timed stage with
  // every requirement met and its start untaken projects `inProgress` with no gate, no
  // attention and no notice, so under the merged badge it would read exactly like a run counting
  // down. In a list of six runs the player must see which one is waiting for them.
  it('marks an Active row that is waiting for the player to begin it', async () => {
    const base = makeCraftingRun();
    const run = {
      ...base,
      derivedStatus: 'inProgress',
      timeGate: null,
      actions: { ...base.actions, atStageStart: true, beginStep: true, disabledReason: 'stageNotStarted' }
    };
    const target = await harness.mount({ run, now: 0 });
    const chip = target.querySelector('[data-run-attention]');
    assert.equal(chip.getAttribute('data-run-attention'), 'start');
    assert.equal(chipToneOf(chip), 'accent', 'the "your move" family, not the blocked one');
    assert.equal(chip.textContent.trim(), localized(`${STATUS}.readyToBegin`));
    assert.ok(target.querySelector('.journal-run-status'), 'beside the status, never instead of it');
  });

  // The chip reads the projection's own "`beginVersionedStage` would commit this" answer.
  it('does not invite a begin the command would refuse', async () => {
    const base = makeCraftingRun();
    const run = {
      ...base,
      derivedStatus: 'inProgress',
      timeGate: null,
      actions: { ...base.actions, atStageStart: true, beginStep: false, disabledReason: 'selectionRequired' }
    };
    const target = await harness.mount({ run, now: 0 });
    assert.equal(target.querySelector('[data-run-attention]').dataset.runAttention, 'materials');
  });

  it('claims nothing of the player on a row that is merely counting down', async () => {
    const target = await harness.mount({ run: makeCraftingRun(), now: 0 });
    assert.ok(target.querySelector('.journal-run-status'), 'the row rendered');
    assert.ok(!target.querySelector('[data-run-attention]'), 'the same hook finds nothing here');
  });

  it('shows a remaining countdown while waiting and a progress bar', async () => {
    const run = makeCraftingRun();
    const target = await harness.mount({ run, now: 500 });
    const countdown = target.querySelector('[data-run-countdown]');
    assert.ok(
      countdown.textContent.includes(localized(`${JOURNAL}.Countdown.Remaining`, { time: eightMinutes20 })),
      'the remaining countdown carries availableAt - now (1000 - 500 = 500s)'
    );
    const progress = target.querySelector('[data-run-progress]');
    assert.equal(progress.getAttribute('data-run-progress'), '50', 'progress is 50% at the halfway point');
    // The wrapper carries no role; the bars are a named group of stage progress bars.
    assert.ok(!progress.hasAttribute('role'), 'the wrapper is layout and a hook only');
    const group = progress.querySelector('[role="group"]');
    assert.equal(
      group.getAttribute('aria-label'),
      localized(`${JOURNAL}.Progress.Label`),
      'the stage group carries the localized progress label'
    );
    assert.ok(!group.hasAttribute('aria-labelledby'), 'exactly one naming route');
    assert.ok(!group.querySelector('.fab-stage-bars-caption'), 'the card draws no captions');
    const bar = group.querySelector('[role="progressbar"]');
    assert.equal(bar.getAttribute('aria-valuenow'), '50', 'the one stage reads its clock');
    assert.equal(bar.getAttribute('aria-label'), run.steps[0].stepName, 'and is named by its stage');
  });

  it('shows "ready to continue" once the gate has matured', async () => {
    const target = await harness.mount({ run: makeCraftingRun(), now: 2000 });
    const countdown = target.querySelector('[data-run-countdown]');
    assert.equal(
      countdown.textContent.trim(),
      localized(`${JOURNAL}.Countdown.ReadyToContinue`),
      'a matured gate reads ready, not a frozen timer'
    );
  });

  it('draws no clock on a closed run listed while it owes a pick', async () => {
    const closed = { status: 'succeeded', derivedStatus: 'succeeded', steps: [] };
    const run = { ...makeCraftingRun(), ...closed };
    const target = await harness.mount({ run, now: 2000 });
    assert.equal(target.querySelector('[data-run-countdown]') === null, true, 'no countdown');
    assert.equal(target.querySelector('[data-run-progress]') === null, true, 'no gauge');
  });

  // Only a closed run gives up its gate: a waiting one, crafting's or gathering's, counts down.
  it('still draws the clock of a waiting run, crafting and gathering', async () => {
    const crafting = await harness.mount({ run: makeCraftingRun(), now: 500 });
    assert.equal(crafting.querySelector('[data-run-countdown]') !== null, true, 'crafting');
    harness.remount();
    const [gathering] = new RunJournalBuilder({
      gatheringRunSource: {
        getActiveRuns: () => [{
          id: 'g1', craftingSystemId: 'sys-1', environmentId: 'env-1', taskId: 't1',
          status: 'waitingTime', lifecycleVersion: 1, runRevision: 0,
          timeGate: { requiredSeconds: 600, availableAt: 900 },
        }],
        getRunHistory: () => []
      },
      getGatheringTask: () => ({ name: 'Forage', resolutionMode: 'straight' }),
      nowWorldTime: () => 500
    }).buildListing({ actor: { id: 'a', uuid: 'Actor.a', isOwner: true }, viewer: { isGM: false } }).activeRuns;
    const target = await harness.mount({ run: gathering, now: 500 });
    assert.equal(target.querySelector('[data-run-countdown]') !== null, true, 'gathering');
  });

  it('reads "ready to finish" instead once the matured gate is the final step', async () => {
    const run = { ...makeCraftingRun(), isFinalStep: true };
    const target = await harness.mount({ run, now: 2000 });
    const countdown = target.querySelector('[data-run-countdown]');
    assert.equal(countdown.textContent.trim(), localized(`${JOURNAL}.Countdown.ReadyToFinish`));
    assert.ok(!mentions(countdown.textContent, `${JOURNAL}.Countdown.ReadyToContinue`));
  });

  // Between its stages a multi-step run holds no `timeGate`, and the timing block must not be
  // suppressed on that predicate: `Minor Elixir of Mending`, step 2 of 3, would show nothing
  // where `Build Round Shield` shows a bar. Both wear one badge, so the bar is the only thing
  // left on the row separating a run counting down from one waiting on the player, so it has
  // to survive. It reads completed stages over total, with the current
  // stage at zero, because that is how far through the run actually is.
  it('keeps a progress reading on a multi-step run between its stages', async () => {
    const base = makeCraftingRun();
    const run = {
      ...base,
      derivedStatus: 'inProgress',
      timeGate: null,
      stepIndex: 1,
      steps: [
        { ...base.steps[0], status: 'succeeded', timeGate: null },
        { ...base.steps[1], status: 'inProgress' }
      ],
      currentStep: null
    };
    const target = await harness.mount({ run, now: 0 });
    const progress = target.querySelector('[data-run-progress]');
    assert.ok(progress, 'the bar survives a stage with no clock');
    // The hook states what the tracks draw, completed stages over total. Each
    // track is its own progress bar, so the reading is per stage as well.
    assert.equal(progress.getAttribute('data-run-progress'), '50', 'one of two stages is complete');
    const tracks = [...target.querySelectorAll('[data-stage-bars-stage]')];
    assert.equal(tracks.length, 2, 'one track per authored stage');
    assert.deepEqual(
      tracks.map((track) => track.dataset.stageBarsState),
      ['success', 'accent'],
      'the finished stage reads done and the unbegun one reads current'
    );
    assert.deepEqual(
      tracks.map((track) => track.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')),
      ['100', '0']
    );
    // A countdown needs a deadline and this stage has none. `None` is the string a MATURED wait
    // prints, so the row says nothing about time rather than something false.
    assert.ok(!target.querySelector('[data-run-countdown]'), 'and invents no countdown for it');
  });

  it('draws no stage rail for a run that has no stages at all', async () => {
    // Gathering and salvage project `steps: []`. A lone empty track would assert a sequence the
    // run does not have, so the whole timing block stays suppressed for them.
    const target = await harness.mount({
      run: { ...makeCraftingRun(), derivedStatus: 'inProgress', timeGate: null, steps: [], currentStep: null },
      now: 0
    });
    assert.ok(!target.querySelector('[data-run-progress]'));
    assert.ok(!target.querySelector('.journal-run-card-timing'));
  });

  // The rail draws between the stages of a multi-step run, not for an unstarted single-stage run.
  it('draws no stage rail for an unstarted SINGLE-stage run', async () => {
    const base = makeCraftingRun();
    const target = await harness.mount({
      run: {
        ...base,
        derivedStatus: 'inProgress',
        timeGate: null,
        stepIndex: 0,
        steps: [{ ...base.steps[0], status: 'inProgress', timeGate: null }],
        currentStep: null
      },
      now: 0
    });
    assert.ok(!target.querySelector('[data-run-progress]'), 'no lone empty track');
    assert.ok(!target.querySelector('.journal-run-card-timing'), 'and no timing block around it');
  });

  // The gated single-stage run keeps its bar: there the fraction is a CLOCK reading.
  it('keeps the clock bar on a single-stage run that IS counting down', async () => {
    const target = await harness.mount({ run: makeCraftingRun(), now: 500 });
    const progress = target.querySelector('[data-run-progress]');
    assert.ok(progress, 'a gated run still reports its clock');
    assert.equal(progress.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '50');
  });

  it('marks the selected card with aria-pressed and the selection class', async () => {
    const target = await harness.mount({ run: makeCraftingRun(), now: 0, selected: true });
    const card = target.querySelector('.journal-run-card');
    assert.equal(card.getAttribute('aria-pressed'), 'true');
    assert.equal(card.getAttribute('data-selected'), 'true');
    assert.ok(card.classList.contains('is-selected'), 'selected card carries the highlight class');
  });

  it('freezes paused countdown and progress after the old gate deadline', async () => {
    for (const now of [500, 5000]) {
      const run = makeCraftingRun({ derivedStatus: 'paused', pauseState: { pausedAt: 500, remainingSeconds: 500 } });
      const target = await harness.mount({ run, now });
      assert.ok(
        target
          .querySelector('[data-run-countdown]')
          .textContent.includes(localized(`${JOURNAL}.Countdown.Remaining`, { time: eightMinutes20 }))
      );
      const shown = target.querySelector('[data-run-countdown]').textContent;
      assert.ok(!mentions(shown, `${JOURNAL}.Countdown.ReadyToContinue`));
      assert.ok(!mentions(shown, `${JOURNAL}.Countdown.ReadyToFinish`));
      assert.equal(target.querySelector('[data-run-progress]').getAttribute('data-run-progress'), '50');
      harness.remount();
    }
  });

  // The projection's `completesAsTimePasses` is the world-time scan's own eligibility,
  // so the card draws exactly what it is given and invents no rule of its own.
  it('draws the named bolt before the status chip only for a run that finishes its stage as time passes', async () => {
    const boltLabel = localized(`${JOURNAL}.WorldClock.FinishesStageAsTimePasses`);
    const target = await harness.mount({ run: { ...makeCraftingRun(), completesAsTimePasses: true }, now: 0 });
    const bolt = target.querySelector('[data-run-completes-as-time-passes]');
    assert.ok(Boolean(bolt), 'the bolt renders');
    assert.equal(bolt.getAttribute('role'), 'img', 'a glyph alone, so it takes the img role');
    assert.equal(bolt.getAttribute('aria-label'), boltLabel);
    assert.equal(bolt.dataset.tooltip, boltLabel, 'the hover text is the same one key');
    assert.equal(bolt.querySelector('i').getAttribute('aria-hidden'), 'true');
    assert.ok(bolt.nextElementSibling.classList.contains('journal-run-status'), 'before the status');
    harness.remount();
    for (const completesAsTimePasses of [false, undefined]) {
      const other = await harness.mount({ run: { ...makeCraftingRun(), completesAsTimePasses }, now: 0 });
      assert.ok(!other.querySelector('[data-run-completes-as-time-passes]'), String(completesAsTimePasses));
      harness.remount();
    }
  });

  // The card is ListRow's one button, named by the run, then each state it draws.
  it('names the card by the run and the states it draws, and describes its context and timing', async () => {
    const run = {
      ...makeCraftingRun(),
      completesAsTimePasses: true,
      awaitingChoice: true,
      blindSecretPreview: true,
    };
    const target = await harness.mount({ run, now: 500 });
    const card = target.querySelector('.journal-run-card');
    assert.equal(card.tagName, 'BUTTON', 'a native button');
    assert.equal(card.getAttribute('data-keyboard-focus'), 'true');
    assert.deepEqual(card.getAttribute('aria-label').split(', '), [
      run.names.title,
      localized(`${JOURNAL}.WorldClock.FinishesStageAsTimePasses`),
      localized(`${STATUS}.inProgress`),
      localized(`${STATUS}.awaitingChoice`),
      localized(`${JOURNAL}.BlindSecret.Badge`),
    ]);
    const described = card
      .getAttribute('aria-describedby')
      .split(' ')
      .map((id) => target.querySelector(`[id="${id}"]`));
    assert.ok(described.every(Boolean), 'every description resolves');
    const timing = described.at(-1).querySelector('.journal-run-card-timing');
    assert.ok(timing, 'the last description is the timing aside');
    assert.ok(!card.contains(timing), 'which sits outside the button');
    assert.equal(timing.querySelectorAll('button, a, input, select, [tabindex]').length, 0);
    assert.ok(nameFromContent(described[0]).includes(run.stepLabel), 'the context names the step');
  });

  it('draws the run at the 30px mark, truncated, with phrasing content only inside its button', async () => {
    const run = { ...makeCraftingRun(), completesAsTimePasses: true, awaitingChoice: true, blindSecretPreview: true };
    const target = await harness.mount({ run, now: 500 });
    const card = target.querySelector('.journal-run-card');
    const row = card.closest('[data-list-row]');
    assert.ok(row.classList.contains('is-truncated'), 'the name ellipsizes beside its badges');
    assert.equal(card.querySelector('.fab-medallion').style.width, '30px', "the run's 30px mark");
    const inside = [...card.querySelectorAll(NON_PHRASING_CONTENT)].map((node) => node.tagName.toLowerCase());
    assert.deepEqual(inside, [], 'no block content inside the button');
    assert.ok(row.querySelectorAll(NON_PHRASING_CONTENT).length > 0, 'while the timing beside it holds some');
  });

  it('invokes onSelect with the composite-identity run on click', async () => {
    let selectedId = null;
    const target = await harness.mount({ run: makeCraftingRun(), now: 0, onSelect: (id) => { selectedId = id; } });
    target.querySelector('.journal-run-card').click();
    assert.equal(selectedId.id, 'run-craft-1', 'clicking the card selects the native run object');
  });
});

// The lab's real `workpiece` runs, as the real builder lists them.
describe('RunCard for an iterative workpiece', () => {
  before(async () => {
    await harness.setup();
    installWorkpieceEnv();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  const localize = workpieceKeyedLocalize;
  const listed = () => {
    const { active, history } = workpieceRuns('iterative-list');
    return workpieceListing({ active: Object.values(active), history, localize }).activeRuns;
  };
  const byId = (id) => listed().find((run) => run.id === id);

  it('reads Ready, the step line and the goal of the focus step on a workpiece being worked', async () => {
    const run = byId('iw-run-longsword');
    const target = await harness.mount({ run, now: 0 });
    const chip = target.querySelector('.journal-run-status');
    assert.equal(chip.getAttribute('data-run-status'), 'ready');
    assert.equal(chip.textContent.trim(), localized(`${STATUS}.ready`));
    assert.ok(!target.querySelector('[data-run-attention]'), 'a worked step owes no begin');
    assert.equal(
      target.querySelector('.journal-run-card-step').textContent,
      localized(`${JOURNAL}.Iterative.StepLabel.Many`, { index: 1, count: 2, sessions: 3 })
    );
    const bars = [...target.querySelector('[data-run-progress]').querySelectorAll('[role="progressbar"]')];
    assert.deepEqual(
      bars.map((bar) => bar.getAttribute('aria-valuenow')),
      ['33', '0'],
      'the rail reads the workpiece progress, Shape 20 of 60'
    );
    assert.equal(
      target.querySelector('[data-run-progress]').getAttribute('data-run-progress'),
      '17',
      'the hook is the mean of the drawn fills, (33 + 0) / 2'
    );
  });

  for (const [id, key, data] of [
    ['iw-run-boundary', 'StepLabel.One', { index: 1, count: 2, sessions: 1 }],
    ['iw-run-spear', 'StepLabel.SingleOne', { index: 1, count: 1, sessions: 1 }],
  ]) {
    it(`reads ${id} with the singular session line`, async () => {
      const target = await harness.mount({ run: byId(id), now: 0 });
      assert.equal(
        target.querySelector('.journal-run-card-step').textContent,
        localized(`${JOURNAL}.Iterative.${key}`, data)
      );
    });
  }

  // Day 4 is 0-based, so the card names day 5; hour and minute differ so a swap shows.
  const readyMoment = localized(`${JOURNAL}.Time.DayWithClock`, { day: 5, time: '09:30' });
  const restingRun = () => {
    const { content } = workpieceContent('resting');
    const { craftingRuns } = seedIterativeWorkpieces(
      { actorUuid: WORKPIECE_ACTOR.uuid, userId: WORKPIECE_PLAYER.id, systems: content.systems, recipes: content.recipes },
      'iterative-resting'
    );
    return workpieceListing({ active: Object.values(craftingRuns.active), iterative: 'resting', localize }).activeRuns[0];
  };

  it('badges a resting workpiece with its rest as authored, and reads when it is ready', async () => {
    const run = restingRun();
    const services = { getWorldTimeComponents: () => ({ day: 4, hour: 9, minute: 30 }) };
    const target = await harness.mount({ run, now: 0, services });
    const badge = target.querySelector('[data-run-attention="resting"]');
    assert.equal(badge.textContent.trim(), localized(`${STATUS}.restLabel`, { label: run.iterative.rest.label }));
    assert.equal(badge.getAttribute('data-run-attention'), 'resting');
    assert.equal(chipToneOf(badge), 'info');
    assert.equal(
      target.querySelector('.journal-run-card-step').textContent,
      localized(`${JOURNAL}.Iterative.StepLabel.Ready`, { index: 1, count: 2, when: readyMoment })
    );
  });

  it('reads a single-step resting workpiece as ready at the calendar moment', async () => {
    const run = restingRun();
    const progress = { ...run.iterative.progress, stages: run.iterative.progress.stages.slice(0, 1) };
    run.iterative = { ...run.iterative, progress };
    const services = { getWorldTimeComponents: () => ({ day: 4, hour: 9, minute: 30 }) };
    const target = await harness.mount({ run, now: 0, services });
    assert.equal(
      target.querySelector('.journal-run-card-step').textContent,
      localized(`${JOURNAL}.Iterative.StepLabel.ReadySingle`, { when: readyMoment })
    );
  });

  it('says the rest is over once world time reaches it', async () => {
    const run = restingRun();
    const target = await harness.mount({ run, now: run.iterative.rest.readyAt });
    assert.equal(
      target.querySelector('[data-run-attention="resting"]').textContent.trim(),
      localized(`${STATUS}.restOver`, { label: run.iterative.rest.label })
    );
  });

  it('keeps the shipped step line when no calendar can name the ready moment', async () => {
    const run = restingRun();
    const services = { getWorldTimeComponents: () => null };
    const target = await harness.mount({ run, now: 0, services });
    const line = target.querySelector('.journal-run-card-step').textContent;
    assert.ok(!mentions(line, `${JOURNAL}.Iterative.StepLabel.Ready`));
    assert.ok(!mentions(line, `${JOURNAL}.Iterative.StepLabel.ReadySingle`));
    assert.equal(line, run.stepLabel, 'the line reads the shipped step label');
  });

  it('badges a worked workpiece with no session left, and none on a tick that accrues one', async () => {
    const actor = workpieceActor();
    seedSupplyEntries([actor], 'supplyUncapped');
    seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { 'lab-ironworks': { available: 0, accruedThrough: WORKPIECE_NOW } });
    actor.getFlag = makeGetFlag(actor);
    const run = workpieceModel('iterative-cards', { iterative: 'supplyUncapped', actor });
    const target = await harness.mount({ run, now: WORKPIECE_NOW });
    assert.equal(chipToneOf(target.querySelector('[data-run-attention="noSessions"]')), 'warning');
    harness.remount();
    const later = await harness.mount({ run, now: WORKPIECE_NOW + 8 * 3600 });
    assert.ok(!later.querySelector('[data-run-attention]'), 'a tick accrued one, so nothing is owed');
  });

  it('reads Step done beside In progress at a step boundary', async () => {
    const run = byId('iw-run-boundary');
    assert.ok(run.iterative.boundary, 'the fixture is at a boundary');
    const target = await harness.mount({ run, now: 0 });
    assert.equal(target.querySelector('.journal-run-status').getAttribute('data-run-status'), 'inProgress');
    const chip = target.querySelector('[data-run-attention]');
    assert.equal(chip.getAttribute('data-run-attention'), 'stepDone');
    assert.equal(chipToneOf(chip), 'positive', 'the success family');
    assert.equal(chip.textContent.trim(), localized(`${STATUS}.stepDone`));
    assert.ok(chip.querySelector('.fa-check'), 'with its check glyph');
    assert.ok(mentions(target.querySelector('.journal-run-card').getAttribute('aria-label'), `${STATUS}.stepDone`));
    assert.equal(target.querySelector('[data-run-progress]').getAttribute('data-run-progress'), '50');
  });

  it('keeps the workpiece rail over its clock while a timed step waits', async () => {
    const run = workpieceModel('iterative-waiting');
    assert.ok(run.timeGate?.availableAt, 'the fixture is gated');
    const target = await harness.mount({ run, now: 0 });
    const bars = [...target.querySelector('[data-run-progress]').querySelectorAll('[role="progressbar"]')];
    assert.deepEqual(bars.map((bar) => bar.getAttribute('aria-valuenow')), ['33', '0']);
    assert.ok(target.querySelector('[data-run-countdown]'), 'the countdown still states the wait');
  });

  it('draws no rail for a single-step workpiece', async () => {
    const target = await harness.mount({ run: byId('iw-run-spear'), now: 0 });
    assert.ok(!target.querySelector('[data-run-progress]'));
  });

  it('still says Step done when the next step cannot begin for an unnamed reason, and names a shortfall', () => {
    const run = byId('iw-run-boundary');
    const refused = (disabledReason) => ({
      ...run,
      actions: { ...run.actions, beginStep: false, disabledReason }
    });
    const stepDone = runAttentionPresentation(refused('notOwner'));
    assert.equal(stepDone.kind, 'stepDone');
    assert.equal(localized(stepDone.labelKey), localized(`${STATUS}.stepDone`), 'the label is the step done key');
    assert.equal(runAttentionPresentation(refused('selectionRequired')).kind, 'materials');
    assert.equal(runAttentionPresentation(byId('iw-run-longsword')), null);
  });

  // An archived run has no step index; its rail marks the step it ended on.
  for (const [derivedStatus, statuses, marked, percent] of [
    ['failed', ['failed', 'pending'], 0, '0'],
    ['failed', ['succeeded', 'failed', 'pending'], 1, '33'],
    ['cancelled', ['succeeded', 'succeeded', 'pending'], 1, '67']
  ]) {
    it(`marks step ${marked + 1} of an archived ${derivedStatus} ${statuses.join('/')} run`, async () => {
      const base = makeCraftingRun();
      const steps = statuses.map((status, index) => ({ ...base.steps[0], index, status, timeGate: null }));
      const run = {
        ...base,
        lifecycleContract: 'current',
        derivedStatus,
        stepIndex: null,
        steps,
        stepCount: steps.length,
        currentStep: null,
        timeGate: null
      };
      const target = await harness.mount({ run, now: 0 });
      const rail = target.querySelector('[data-run-progress]');
      const bars = [...rail.querySelectorAll('[role="progressbar"]')];
      assert.deepEqual(
        bars.map((bar) => bar.getAttribute('aria-current') === 'step'),
        steps.map((_, index) => index === marked)
      );
      assert.equal(rail.getAttribute('data-run-progress'), percent, 'the fill is unchanged');
      const state = (index) =>
        rail.querySelector(`[data-stage-bars-stage="${index}"]`).getAttribute('data-stage-bars-state');
      if (statuses[marked] === 'failed') assert.equal(state(marked), 'danger');
    });
  }

  it('marks the focus step as current on the rail', async () => {
    const target = await harness.mount({ run: byId('iw-run-boundary'), now: 0 });
    const bars = [...target.querySelector('[data-run-progress]').querySelectorAll('[role="progressbar"]')];
    assert.deepEqual(bars.map((bar) => bar.hasAttribute('aria-current')), [true, false]);
  });

  it('rounds a fraction of a goal to the nearest percent', async () => {
    const target = await harness.mount({ run: workpieceModel('iterative-failed-nothing'), now: 0 });
    assert.equal(target.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '17');
  });

  it('draws no rail for a timed single-step workpiece, and still counts down', async () => {
    const timed = workpieceModel('iterative-single', {
      mutate: (run) => {
        run.status = 'waitingTime';
        run.steps[0].status = 'waitingTime';
        run.steps[0].timeGate = {
          requiredSeconds: 14_400,
          initiatedAt: WORKPIECE_NOW - 3600,
          availableAt: WORKPIECE_NOW + 10_800,
        };
      },
    });
    const target = await harness.mount({ run: timed, now: 0 });
    assert.ok(!target.querySelector('[data-run-progress]'), 'one step draws no rail');
    assert.ok(target.querySelector('[data-run-countdown]'), 'the clock still shows');
  });

  it('ranks a pending reward or choice over Step done, and leaves a run that is not iterative alone', () => {
    const run = byId('iw-run-boundary');
    assert.equal(runAttentionPresentation({ ...run, awardChoicePending: true }).kind, 'reward');
    assert.equal(runAttentionPresentation({ ...run, awaitingChoice: true }).kind, 'choice');
    const begin = { atStageStart: true, beginStep: true };
    assert.equal(runAttentionPresentation({ actions: begin }).kind, 'start');
    assert.equal(runAttentionPresentation({ iterative: { boundary: null }, actions: begin }).kind, 'start');
    assert.equal(
      runAttentionPresentation({
        actions: { atStageStart: true, beginStep: false, disabledReason: 'stageNotStarted' },
      }),
      null
    );
  });

  // The rows of a run that is not iterative are drawn as they were before the Iterative Attempt
  // work gave the card a services prop, a rest line and an attention `data`.
  it('draws every non-iterative card state as it drew before the rest line', async () => {
    const states = {
      waiting: { run: makeCraftingRun(), now: 0 },
      selected: { run: makeCraftingRun(), now: 0, selected: true },
      ready: { run: makeCraftingRun({ derivedStatus: 'inProgress' }), now: 5000 },
      paused: {
        run: makeCraftingRun({ derivedStatus: 'paused', pauseState: { pausedAt: 500, remainingSeconds: 500 } }),
        now: 5000
      },
      choice: { run: { ...makeCraftingRun(), awaitingChoice: true }, now: 0 }
    };
    const found = {};
    // The recorded markup carries the harness's own key-as-text localizer, so the keyed one steps aside.
    restoreI18n();
    try {
      for (const [state, props] of Object.entries(states)) {
        found[state] = normalizedMarkup(await harness.mount(props));
        harness.remount();
      }
    } finally {
      restoreI18n = installKeyedI18n();
    }
    assertMatchesBaseline(RUN_CARD_BASELINE, found);
  });
});
