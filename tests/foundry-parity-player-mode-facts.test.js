/**
 * GA71 and GA72 driven against a scripted page: each records only when the player page draws the
 * mode's facts, and puts back the system it wrote; the in-page bodies write and restore the check
 * and the mode, and read the strips and the inspector.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { answering, context, rowsOf, scriptedPage, world } from './helpers/parityUpgrade.js';

const made = { systemId: 'wild', previousCheck: { enabled: true }, previousMode: 'd100' };
const LABELS = ['No roll', 'Pass / fail'];
const strips = (rolls, value, over = {}) => ({
  rows: 4,
  rolls: Array.from({ length: 4 }, () => rolls),
  values: Array.from({ length: 4 }, () => value),
  chances: 0,
  ...over,
});
const detail = (over = {}) => ({
  duration: 'Takes 2 hours',
  rule: 'natural1',
  ruleText: 'A natural 1',
  ruleLabel: 'A natural 1',
  chance: true,
  ...over,
});

async function walk(id, answers) {
  const rowOf = await rowsOf();
  const { d100 } = await world();
  const { page, events } = scriptedPage(
    answering([d100], { storeModeFacts: made, localizedLabels: LABELS, ...answers })
  );
  return { run: rowOf(id).drive(context(page)), events };
}

/** A strip read that answers `off` first and `on` after it. */
const stripReads = (off, on) => {
  let calls = 0;
  return () => (calls++ === 0 ? off : on);
};

describe('the player mode fact rows', () => {
  it('GA71 records the timed d100 inspector under a natural 1, then restores the check', async () => {
    const { run, events } = await walk('GA71', { timedDetailFacts: detail() });
    const shown = await run;
    const write = events.find((e) => e.name === 'storeModeFacts');
    assert.equal(write.arg.check.d100.failureRule, 'natural1');
    await shown.after();
    assert.deepEqual(events.at(-1), { kind: 'evaluate', name: 'restoreModeFacts', arg: made });
  });

  it('GA71 fails, restoring the check, when a fact is missing', async () => {
    for (const [over, name] of [
      [{ duration: '' }, 'the inspector names the wait'],
      [{ rule: null }, 'the finds name the natural 1 rule in the localized words'],
      [{ ruleText: 'other' }, 'the finds name the natural 1 rule in the localized words'],
      [{ chance: false }, 'the task row keeps its success chance'],
    ]) {
      const { run, events } = await walk('GA71', { timedDetailFacts: detail(over) });
      await assert.rejects(run, (error) => error.failed.includes(name));
      assert.ok(
        events.some((e) => e.name === 'restoreModeFacts'),
        name
      );
    }
  });

  it('GA72 reads the strips with the check off, then on, and restores the system', async () => {
    const reads = stripReads(strips('false', LABELS[0]), strips('true', LABELS[1]));
    const { run, events } = await walk('GA72', { stripFacts: reads });
    const shown = await run;
    const writes = events.filter((e) => e.name === 'storeModeFacts');
    assert.equal(writes[0].arg.mode, 'simple');
    assert.equal(writes[0].arg.check.enabled, false);
    assert.equal(writes[1].arg.check.enabled, true);
    const order = events.filter((e) => e.kind === 'evaluate').map((e) => e.name);
    assert.ok(order.indexOf('stripFacts') > order.indexOf('storeModeFacts'));
    await shown.after();
    assert.deepEqual(events.at(-1), { kind: 'evaluate', name: 'restoreModeFacts', arg: made });
  });

  it('GA72 fails when a strip claims the wrong state or a chance', async () => {
    for (const [off, on, name] of [
      [
        strips('true', LABELS[1]),
        strips('true', LABELS[1]),
        'with the check off every strip reads No roll',
      ],
      [
        strips('false', LABELS[0]),
        strips('false', LABELS[0]),
        'with the check on every strip reads Pass / fail',
      ],
      [
        strips('false', LABELS[0]),
        strips('true', LABELS[1], { chances: 1 }),
        'no Simple row draws a chance',
      ],
      [
        strips('false', LABELS[0], { rows: 0 }),
        strips('true', LABELS[1]),
        'with the check off every strip reads No roll',
      ],
    ]) {
      const { run } = await walk('GA72', { stripFacts: stripReads(off, on) });
      await assert.rejects(run, (error) => error.failed.includes(name));
    }
  });
});

describe('the player mode fact in-page bodies', () => {
  const saved = { game: globalThis.game, foundry: globalThis.foundry };
  afterEach(() => Object.assign(globalThis, saved));

  function install(check, config) {
    const settings = { gatheringConfig: config };
    const system = { gatheringCraftingCheck: check };
    // ratchet-exempt(lint): the in-page bodies read Foundry's `foundry` and `game` globals, which these stand in for.
    globalThis.foundry = { utils: { deepClone: structuredClone } };
    // ratchet-exempt(lint): see the `foundry` stand-in above.
    globalThis.game = {
      settings: {
        get: (_scope, key) => settings[key],
        set: async (_scope, key, value) => {
          settings[key] = value;
        },
      },
      fabricate: {
        getCraftingSystemManager: () => ({
          getSystem: () => system,
          updateSystem: async (_id, update) => Object.assign(system, update),
        }),
      },
    };
    return { settings, system };
  }

  it('writes the check and the mode, and puts both back as they were', async () => {
    const { storeModeFacts, restoreModeFacts } =
      await import('../scripts/foundry-smoke/parity/playerModeFactRows.mjs');
    const check = { enabled: true, d100: { failureRule: 'none' } };
    const config = { systems: { wild: { resolutionMode: 'd100', tasks: [] } } };
    const { settings, system } = install(structuredClone(check), structuredClone(config));
    const made = await storeModeFacts({
      systemId: 'wild',
      check: { enabled: false },
      mode: 'simple',
    });
    assert.equal(system.gatheringCraftingCheck.enabled, false);
    assert.equal(settings.gatheringConfig.systems.wild.resolutionMode, 'simple');
    await restoreModeFacts(made);
    assert.deepEqual(system.gatheringCraftingCheck, check);
    assert.deepEqual(settings.gatheringConfig, config);
  });
});
