/**
 * The least face a rolled d100 rule needs never sits on a face the failure rule fails: a rule
 * whose chance the rule caps reads the cap's first passing face, as its listed chance does.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { runGatheringSandbox } from '../src/systems/gatheringSandboxAttempt.js';
import { d100TryReading } from '../src/ui/svelte/apps/manager/gathering-task/gatheringD100TryModel.js';

import { economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';

const text = (key, fallback, data) => (data ? `${key}|${JSON.stringify(data)}` : key);
const rule = (id, dropRate) => ({
  id,
  componentId: 'comp-ore',
  quantity: 1,
  dropRate,
  enabled: true,
});

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/** One draft attempt on `face` under `d100`, holding `rows`; its reading. */
async function readOn(face, d100, rows) {
  restore = installTriggerGlobals().restore;
  const economy = economyWorld({ rolls: [face], check: { d100 } });
  const { engine, actor } = economy.world;
  const system = structuredClone(economy.world.systems[0]);
  const library = economy.world.settings.get(SETTING_KEYS.GATHERING_CONFIG);
  const stored = library.systems[system.id].tasks.find((task) => task.id === TASK_ID);
  const draft = { ...structuredClone(stored), dropRows: rows };
  const result = await runGatheringSandbox(engine, {
    system,
    taskId: TASK_ID,
    mode: 'd100',
    actor,
    draft,
  });
  return d100TryReading({ system, result, components: [], text });
}

const needs = (reading) => reading.rules.map((entry) => [entry.percent, entry.needs]);

describe('the face a rolled d100 rule needs', () => {
  it('sits above a natural 1 for a sure rule, matching its capped chance', async () => {
    const reading = await readOn(50, { failureRule: 'natural1' }, [rule('a', 100), rule('b', 40)]);
    assert.deepEqual(needs(reading), [
      [99, 2],
      [40, 61],
    ]);
  });

  it('sits at the bar under a threshold rule', async () => {
    const reading = await readOn(50, { failureRule: 'threshold', failureBelow: 20 }, [
      rule('a', 95),
    ]);
    assert.deepEqual(needs(reading), [[81, 20]]);
  });

  it('starts at 1 when no face fails', async () => {
    const reading = await readOn(50, { failureRule: 'none' }, [rule('a', 100)]);
    assert.deepEqual(needs(reading), [[100, 1]]);
  });
});
