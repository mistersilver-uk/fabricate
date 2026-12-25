/**
 * GA73 and GA74 driven against a scripted page: each records only when the player page draws the
 * Simple inspector's facts, and puts back the system it wrote.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { answering, context, rowsOf, scriptedPage, world } from './helpers/parityUpgrade.js';

const made = { systemId: 'wild', previousCheck: { enabled: true }, previousMode: 'd100' };
const ON_LABELS = ['On a pass', 'On a fail', 'Awards nothing.', 'meet or beat'];
const OFF_LABELS = ['This task needs no roll.', 'Every attempt'];
const onFacts = (over = {}) => ({
  card: 'rolls',
  dc: 'DC 12 · meet or beat',
  badge: '',
  note: '',
  outcomes: 'rolls',
  tiers: ['On a pass', 'On a fail'],
  empty: ['', 'Awards nothing.'],
  chance: false,
  labels: ON_LABELS,
  ...over,
});
const offFacts = (over = {}) => ({
  card: 'no-roll',
  dc: '',
  badge: '',
  note: 'Gathering check This task needs no roll.',
  outcomes: 'no-roll',
  tiers: ['Every attempt'],
  empty: [''],
  chance: false,
  labels: OFF_LABELS,
  ...over,
});

async function walk(id, facts) {
  const rowOf = await rowsOf();
  const { d100 } = await world();
  const { page, events } = scriptedPage(
    answering([d100], { storeModeFacts: made, simpleDetailFacts: facts })
  );
  return { run: rowOf(id).drive(context(page)), events };
}

describe('the player Simple inspector rows', () => {
  for (const [id, facts, enabled] of [
    ['GA73', onFacts(), true],
    ['GA74', offFacts(), false],
  ]) {
    it(`${id} writes Simple with the check ${enabled ? 'on' : 'off'}, records, and restores`, async () => {
      const { run, events } = await walk(id, facts);
      const shown = await run;
      const write = events.find((e) => e.name === 'storeModeFacts');
      assert.equal(write.arg.mode, 'simple');
      assert.equal(write.arg.check.enabled, enabled);
      await shown.after();
      assert.deepEqual(events.at(-1), { kind: 'evaluate', name: 'restoreModeFacts', arg: made });
    });
  }

  it('GA73 fails, restoring the system, when a fact is missing', async () => {
    for (const [over, name] of [
      [{ dc: '' }, 'the check card names the DC and how the roll compares'],
      [{ dc: 'DC 12' }, 'the check card names the DC and how the roll compares'],
      [{ badge: 'Required' }, 'the check card draws no Required badge'],
      [{ tiers: ['On a pass'] }, 'the outcomes are a pass tier and a fail tier'],
      [{ empty: ['', ''] }, 'the fail tier awards nothing'],
      [{ chance: true }, 'no chance is drawn'],
    ]) {
      const { run, events } = await walk('GA73', onFacts(over));
      await assert.rejects(run, (error) => error.failed.includes(name));
      assert.ok(
        events.some((e) => e.name === 'restoreModeFacts'),
        name
      );
    }
  });

  it('GA74 fails when the inspector claims a check, two tiers or a chance', async () => {
    for (const [over, name] of [
      [{ card: 'rolls' }, 'one sentence says no roll is needed'],
      [{ tiers: ['Every attempt', 'On a fail'] }, 'one tier stands for every attempt'],
      [{ chance: true }, 'no chance is drawn'],
    ]) {
      const { run } = await walk('GA74', offFacts(over));
      await assert.rejects(run, (error) => error.failed.includes(name));
    }
  });
});
