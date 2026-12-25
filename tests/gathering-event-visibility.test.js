import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { blindView } from '../src/systems/gatheringBlindView.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { resolveEventVisibility } from '../src/systems/gatheringEventVisibility.js';

import { environment, makeFakeActor, makeRichState } from './helpers/gathering.js';

const EVENT = { id: 'cave-in', name: 'Cave-in', dropRate: 35 };
const PLAYER = { id: 'player-1', isGM: false };
const GM = { id: 'gm-1', isGM: true };
const MODIFIERS = { rows: [{ rowId: 'ore' }], events: [{ eventId: 'cave-in' }] };
const TIERS = ['dangerLevelOnly', 'encounterChance', 'full'];

function environmentAt(eventVisibility, overrides = {}) {
  return environment({
    id: 'env-1',
    events: [EVENT],
    rules: eventVisibility === undefined ? {} : { eventVisibility },
    ...overrides,
  });
}

function taskEvents(env, viewer) {
  const { service } = makeRichState({ config: { systems: {} } });
  const metadata = service.buildListingMetadata({
    environment: env,
    task: { id: 'task-1' },
    actor: makeFakeActor(),
    viewer,
    view: blindView({ environment: env, viewer }),
  });
  return metadata.events;
}

test('the tier is full for a GM and the stored tier for anyone else', () => {
  for (const tier of TIERS) {
    assert.equal(resolveEventVisibility(environmentAt(tier), GM), 'full');
    assert.equal(resolveEventVisibility(environmentAt(tier), PLAYER), tier);
  }
});

test('a missing or unknown tier falls back to encounterChance, never to full', () => {
  assert.equal(resolveEventVisibility(environmentAt(undefined), PLAYER), 'encounterChance');
  assert.equal(resolveEventVisibility(environmentAt('everything'), PLAYER), 'encounterChance');
  assert.equal(resolveEventVisibility(null, null), 'encounterChance');
});

test('a targeted task names its events to a player only at full', () => {
  assert.deepEqual(taskEvents(environmentAt('full'), PLAYER), [EVENT]);
  for (const tier of ['dangerLevelOnly', 'encounterChance', undefined]) {
    assert.deepEqual(taskEvents(environmentAt(tier), PLAYER), [], `tier ${tier}`);
  }
});

test('a GM reads the events at every tier', () => {
  for (const tier of TIERS) {
    assert.deepEqual(taskEvents(environmentAt(tier), GM), [EVENT]);
  }
});

test('a blind task stays redacted at every tier', () => {
  for (const tier of TIERS) {
    const env = environmentAt(tier, { selectionMode: 'blind' });
    assert.deepEqual(taskEvents(env, PLAYER), [], `tier ${tier}`);
  }
});

function engineWithStoredRun(env, environments = [env]) {
  // A record written before the task payload honoured the tier still carries the event details.
  const run = {
    id: 'run-1',
    status: 'succeeded',
    craftingSystemId: env.craftingSystemId,
    environmentId: env.id,
    taskId: 'task-1',
    economyEvidence: { risk: 'safe', events: [EVENT], characterModifierSnapshot: MODIFIERS },
    checkResult: { events: [EVENT], characterModifierSnapshot: MODIFIERS },
  };
  const actor = makeFakeActor();
  return new GatheringEngine({
    environmentStore: { list: () => environments },
    getSystems: () => [
      { id: env.craftingSystemId, enabled: true, features: { gathering: true }, components: [] },
    ],
    getSelectableActors: () => [actor],
    isActorSelectable: () => true,
    evaluator: { evaluateVisibility: async () => ({ visible: true }) },
    sceneAccess: { canAttempt: () => ({ allowed: true }) },
    runManager: {
      getActiveRuns: () => [{ ...run, id: 'run-2', status: 'waitingTime' }],
      getRunHistory: () => [run],
      findActiveRunForTask: () => null,
    },
    localize: (key) => key,
  });
}

test('a stored run lists its event details only where the tier is full', async () => {
  for (const tier of TIERS) {
    const env = environmentAt(tier);
    for (const viewer of [PLAYER, GM]) {
      const listing = await engineWithStoredRun(env).listForActor({ viewer });
      const named = tier === 'full' || viewer.isGM;
      for (const run of [...listing.activeRuns, ...listing.history]) {
        const label = `${run.id} at ${tier}, GM ${viewer.isGM}`;
        assert.deepEqual(run.economyEvidence.events, named ? [EVENT] : [], label);
        const modifiers = named ? MODIFIERS : { ...MODIFIERS, events: [] };
        assert.deepEqual(run.economyEvidence.characterModifierSnapshot, modifiers, label);
        assert.equal(run.economyEvidence.risk, 'safe', 'the rest of the evidence is kept');
      }
      const { checkResult } = listing.history[0];
      assert.deepEqual(checkResult.events, [EVENT], 'an event that fired is always named');
      assert.deepEqual(checkResult.characterModifierSnapshot.events, named ? MODIFIERS.events : []);
      assert.equal(listing.activeRuns.length + listing.history.length, 2);
    }
  }
});

test('a stored blind run stays redacted for a player at every tier', async () => {
  for (const tier of TIERS) {
    const env = environmentAt(tier, { selectionMode: 'blind' });
    const { history } = await engineWithStoredRun(env).listForActor({ viewer: PLAYER });
    assert.deepEqual(history[0].economyEvidence.events, [], `tier ${tier}`);
  }
});

test('a run whose environment is gone reads as blind to a player and in full to a GM', async () => {
  const engine = engineWithStoredRun(environmentAt('full'), []);
  const forPlayer = await engine.listForActor({ viewer: PLAYER });
  const forGm = await engine.listForActor({ viewer: GM });
  assert.deepEqual(forPlayer.history[0].economyEvidence.events, []);
  assert.deepEqual(forGm.history[0].economyEvidence.events, [EVENT]);
});

test('every gathering mode the Journal shows has a label', () => {
  const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
  const labels = lang.FABRICATE.App.Journal.Mode;
  for (const mode of ['straight', 'd100', 'routed', 'progressive']) {
    assert.equal(typeof labels[mode], 'string', mode);
  }
});

test('the Journal names each gathering mode as the mode cards do, and a Simple run as no roll', () => {
  const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
  const journal = lang.FABRICATE.App.Journal.Mode;
  const manager = lang.FABRICATE.Admin.Manager;
  const cards = manager.GatheringMode;
  assert.deepEqual(
    [journal.d100, journal.routed, journal.progressive, journal.straight],
    [
      cards.D100.Label,
      cards.Routed.Label,
      cards.Progressive.Label,
      manager.Environment.Tasks.Resolution.Straight,
    ]
  );
  assert.notEqual(journal.simple, cards.Simple.Label, 'a Simple run reads as having no roll');
});
