/**
 * The parity capture's player gathering row, driven against a scripted page: the locked card is
 * recorded only when its realm chip is drawn whole, and the world it wrote is put back.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { answering, context, rowsOf, scriptedPage, world } from './helpers/parityUpgrade.js';

const KEY = 'FABRICATE.App.Gathering.Environments.RealmLockedChip';
const facts = (over = {}) => ({
  text: 'chip',
  label: 'chip',
  tooltip: 'reason',
  truncated: false,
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
  return { run, events };
}

describe('the player gathering row', () => {
  it('records the locked card once its realm chip is whole, and removes what it wrote', async () => {
    const { run, events } = await walk(facts());
    const shown = await run;
    assert.equal(shown.page !== undefined, true);
    assert.match(shown.note, /the chip says the localized state in full/);
    const order = events.filter((e) => e.kind === 'evaluate').map((e) => e.name);
    assert.ok(order.indexOf('createRealmLockedEnvironment') < order.indexOf('realmChipFacts'));
    assert.deepEqual(events.find((e) => e.name === 'realmChipFacts').arg.labelKey, KEY);
    const wait = events.find((e) => e.kind === 'wait' && e.selector.includes('.is-locked'));
    assert.ok(wait, 'waited for the locked card');
    await shown.after();
    const removal = events.findLast((e) => e.name === 'removeRealmLockedEnvironment');
    assert.deepEqual(removal.arg, made);
  });

  it('fails, removing what it wrote, when the chip is missing, clipped, truncated or unnamed', async () => {
    const cases = [
      [null, 'the locked card draws the realm chip'],
      [facts({ clipped: true }), 'the chip is whole, neither truncated nor clipped'],
      [facts({ truncated: true }), 'the chip is whole, neither truncated nor clipped'],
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
      truncated: false,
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
