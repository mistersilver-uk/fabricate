/**
 * The parity capture's player gathering row, driven against a scripted page: the locked card is
 * recorded only when its realm chip is drawn whole, and the world it wrote is put back.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { createRealmLockedEnvironment } from '../scripts/foundry-smoke/parity/gatheringWrites.mjs';

import { answering, context, rowsOf, scriptedPage, world } from './helpers/parityUpgrade.js';

const KEY = 'FABRICATE.App.Gathering.Environments.RealmLockedChip';
const facts = (over = {}) => ({
  text: 'chip',
  label: 'chip',
  tooltip: 'reason',
  clipped: false,
  ...over,
});
const made = { systemId: 'wild', realmId: 'realm-1', environmentId: 'env-1', previous: {} };

async function walk(chip) {
  const rowOf = await rowsOf();
  const { d100 } = await world();
  const { page, events } = scriptedPage(
    answering([d100], { createRealmLockedEnvironment: made, realmChipFacts: chip })
  );
  const run = rowOf('GA38').drive(context(page));
  return { run, events, page };
}

describe('the player gathering row', () => {
  it('records the locked card once its realm chip is whole, and removes what it wrote', async () => {
    const { run, events } = await walk(facts());
    const shown = await run;
    assert.match(shown.note, /the chip says the localized state in full/);
    const order = events.filter((e) => e.kind === 'evaluate').map((e) => e.name);
    assert.ok(order.indexOf('createRealmLockedEnvironment') < order.indexOf('realmChipFacts'));
    assert.deepEqual(events.find((e) => e.name === 'realmChipFacts').arg.labelKey, KEY);
    const wait = events.find((e) => e.kind === 'wait' && e.selector.includes('.is-locked'));
    assert.ok(wait, 'waited for the locked card');
    await shown.after();
    const removal = events.findLast((e) => e.name === 'removeRealmLockedEnvironment');
    assert.deepEqual(removal.arg, made);
    const closed = events.findLast((e) => e.name === 'closeApplication');
    assert.ok(events.indexOf(closed) < events.indexOf(removal), 'the player app is closed first');
  });

  it('still removes what it wrote when the player app cannot be closed', async () => {
    const { run, events, page } = await walk(facts());
    const shown = await run;
    const evaluate = page.evaluate.bind(page);
    page.evaluate = async (fn, arg) => {
      if (fn.name === 'closeApplication') throw new Error('the player page is gone');
      return evaluate(fn, arg);
    };
    await assert.rejects(shown.after(), /the player page is gone/);
    assert.deepEqual(events.at(-1).arg, made);
    assert.equal(events.at(-1).name, 'removeRealmLockedEnvironment');
  });

  it('fails, removing what it wrote, when the chip is missing, clipped or unnamed', async () => {
    const cases = [
      [null, 'the locked card draws the realm chip'],
      [facts({ clipped: true }), 'the chip is whole, not clipped'],
      [facts({ text: 'chip, and its reason' }), 'the chip says the localized state in full'],
      [facts({ label: KEY, text: KEY }), 'the chip says the localized state in full'],
      [facts({ tooltip: '' }), 'the reason is the chip tooltip'],
    ];
    for (const [chip, name] of cases) {
      const { run, events } = await walk(chip);
      await assert.rejects(run, (error) => error.failed.includes(name));
      assert.ok(
        events.some((e) => e.name === 'removeRealmLockedEnvironment'),
        name
      );
    }
  });
});

describe('realmChipFacts', () => {
  const saved = { document: globalThis.document, game: globalThis.game };
  afterEach(() => Object.assign(globalThis, saved));
  const rect = (left, right) => ({ left, right, width: right - left });
  const install = (node) => {
    // ratchet-exempt(lint): the in-page body reads Foundry's `game` and `document` globals, which these stand in for.
    globalThis.game = { i18n: { localize: (key) => `localized ${key}` } };
    // ratchet-exempt(lint): see the `game` stand-in above.
    globalThis.document = {
      querySelector: () => ({
        getBoundingClientRect: () => rect(0, 100),
        querySelector: () => node,
      }),
    };
  };
  const chip = (over = {}) => ({
    textContent: ' Chip ',
    scrollWidth: 40,
    clientWidth: 40,
    classList: { contains: () => false },
    getAttribute: () => 'why',
    getBoundingClientRect: () => rect(10, 50),
    ...over,
  });
  const read = async () => {
    const { realmChipFacts } =
      await import('../scripts/foundry-smoke/parity/playerGatheringRows.mjs');
    return realmChipFacts({ card: '.card', chip: '.chip', labelKey: KEY });
  };

  it('reads a whole chip and flags one that overflows itself or its card', async () => {
    install(chip());
    assert.deepEqual(await read(), {
      text: 'Chip',
      label: `localized ${KEY}`,
      tooltip: 'why',
      clipped: false,
    });
    install(chip({ scrollWidth: 60 }));
    assert.equal((await read()).clipped, true, 'its text overflows it');
    install(chip({ getBoundingClientRect: () => rect(80, 120) }));
    assert.equal((await read()).clipped, true, 'it reaches past the card');
    install(null);
    assert.equal(await read(), null);
  });
});

describe('createRealmLockedEnvironment', () => {
  const saved = { game: globalThis.game };
  afterEach(() => Object.assign(globalThis, saved));

  /** Foundry stubs that record every write, failing the call `failAt` names. */
  function install(failAt = '') {
    const log = [];
    const step =
      (name, result = null) =>
      async (...args) => {
        log.push([name, ...args]);
        if (name === failAt) throw new Error(`${name} failed`);
        return result;
      };
    // ratchet-exempt(lint): the in-page body reads Foundry's `game` global, which this stands in for.
    globalThis.game = {
      fabricate: {
        getCraftingSystemManager: () => ({
          getSystem: () => ({ gatheringRealmSettings: { enabled: false, reveal: 'all' } }),
          updateSystem: step('updateSystem'),
        }),
        getGatheringRealmStore: () => ({
          create: step('createRealm', { id: 'realm-1' }),
          delete: step('deleteRealm'),
        }),
        getGatheringEnvironmentStore: () => ({ create: step('createEnvironment') }),
      },
    };
    return log;
  }
  const request = {
    systemId: 'wild',
    realmName: 'Vale',
    environment: { id: 'env', name: 'Hollow', taskIds: [] },
  };
  const names = (log) => log.map(([name]) => name);

  it('answers what a removal needs once everything is written', async () => {
    const log = install();
    const made = await createRealmLockedEnvironment(request);
    assert.deepEqual(names(log), ['updateSystem', 'createRealm', 'createEnvironment']);
    assert.deepEqual(made, {
      systemId: 'wild',
      realmId: 'realm-1',
      environmentId: 'env',
      previous: { enabled: false, reveal: 'all' },
    });
  });

  it('puts back the realm and the setting, then rethrows, when the environment is refused', async () => {
    const log = install('createEnvironment');
    await assert.rejects(createRealmLockedEnvironment(request), /createEnvironment failed/);
    assert.deepEqual(names(log).slice(3), ['deleteRealm', 'updateSystem']);
    assert.deepEqual(log.at(-1)[2], { gatheringRealmSettings: { enabled: false, reveal: 'all' } });
  });

  it('only restores the setting when the realm is refused', async () => {
    const log = install('createRealm');
    await assert.rejects(createRealmLockedEnvironment(request), /createRealm failed/);
    assert.deepEqual(names(log), ['updateSystem', 'createRealm', 'updateSystem']);
  });
});
