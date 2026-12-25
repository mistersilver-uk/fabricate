/**
 * GA70 driven against a scripted page: the blind place is recorded only when the GM listing names
 * its tasks and events and the player listing names none of them, and the world it wrote is put
 * back.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { answering, context, rowsOf, scriptedPage, world } from './helpers/parityUpgrade.js';

const made = { systemId: 'wild', environmentId: 'parity-blind-bramble', previous: {} };
const SECRET_COUNT = 8;
const EVENTS = [{ id: 'e1', name: 'Event One' }];

/** A listing read that answers `gm` for the first call (the GM page) and `player` after it. */
function listings(gm, player) {
  let calls = 0;
  return (arg) => {
    calls += 1;
    if (calls === 1) return { rows: 2, opaque: 0, named: [...arg.secrets], eventEntries: 2, ...gm };
    return { rows: 1, opaque: 1, named: [], eventEntries: 0, ...player };
  };
}

async function walk(gm, player) {
  const rowOf = await rowsOf();
  const { d100 } = await world();
  const { page, events } = scriptedPage(
    answering([d100], { createBlindPlace: made, blindListingFacts: listings(gm, player) })
  );
  return { run: rowOf('GA70').drive(context(page)), events };
}

describe('the blind place parity row', () => {
  it('reads both listings after writing the place, then removes what it wrote', async () => {
    const { run, events } = await walk({}, {});
    const shown = await run;
    assert.match(shown.note, /the player listing names no task or event/);
    const reads = events.filter((e) => e.name === 'blindListingFacts');
    assert.equal(reads.length, 2);
    assert.equal(reads[0].arg.secrets.length, SECRET_COUNT);
    const order = events.filter((e) => e.kind === 'evaluate').map((e) => e.name);
    assert.ok(order.indexOf('createBlindPlace') < order.indexOf('blindListingFacts'));
    await shown.after();
    assert.deepEqual(events.at(-1), { kind: 'evaluate', name: 'removeBlindPlace', arg: made });
  });

  it('fails, removing what it wrote, when the player learns a task or the GM control is empty', async () => {
    const cases = [
      [{ named: [] }, {}, 'the GM listing names every task and event of the place'],
      [{}, { rows: 2 }, 'the player listing sends one opaque row'],
      [{}, { opaque: 0 }, 'the player listing sends one opaque row'],
      [{}, { named: ['Dig Bitterroot'] }, 'the player listing names no task or event'],
      [{}, { eventEntries: 2 }, 'the player listing sends no event entry'],
    ];
    for (const [gm, player, name] of cases) {
      const { run, events } = await walk(gm, player);
      await assert.rejects(run, (error) => error.failed.includes(name));
      assert.ok(
        events.some((e) => e.name === 'removeBlindPlace'),
        name
      );
    }
  });
});

describe('the blind place in-page bodies', () => {
  const saved = { game: globalThis.game, foundry: globalThis.foundry };
  afterEach(() => Object.assign(globalThis, saved));

  function install(stored, listing = null) {
    const settings = { gatheringConfig: stored };
    const places = new Map();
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
        listGatheringForActor: async () => listing,
        getGatheringEnvironmentStore: () => ({
          create: async (place) => places.set(place.id, place),
          delete: async (id) => places.delete(id),
        }),
      },
    };
    return { settings, places };
  }

  it('writes the rule, the events and a blind place, and puts the slice back as it was', async () => {
    const { createBlindPlace, removeBlindPlace } =
      await import('../scripts/foundry-smoke/parity/blindGatheringRow.mjs');
    const before = { systems: { wild: { tasks: [{ id: 'parity-gather-root' }] } } };
    const { settings, places } = install(structuredClone(before));
    const place = {
      id: 'bramble',
      name: 'Bramble',
      taskIds: ['parity-gather-root'],
      events: EVENTS,
    };
    const made = await createBlindPlace({ systemId: 'wild', place });
    const slice = settings.gatheringConfig.systems.wild;
    assert.equal(slice.rules.eventVisibility, 'dangerLevelOnly');
    assert.deepEqual(
      slice.events.map((event) => event.id),
      ['e1']
    );
    assert.equal(places.get('bramble').selectionMode, 'blind');
    assert.deepEqual(places.get('bramble').enabledEventIds, ['e1']);
    await removeBlindPlace(made);
    assert.deepEqual(settings.gatheringConfig, before);
    assert.equal(places.size, 0);
  });

  it("reports which secrets the place's listing JSON holds, and its opaque rows", async () => {
    const { blindListingFacts } =
      await import('../scripts/foundry-smoke/parity/blindGatheringRow.mjs');
    const row = { blind: true, name: null, rich: { events: [] } };
    const listing = { environments: [{ id: 'bramble', tasks: [row], note: 'Coiled Adder' }] };
    install({}, listing);
    const read = { actorId: 'a', environmentId: 'bramble', secrets: ['Coiled Adder', 'root'] };
    assert.deepEqual(await blindListingFacts(read), {
      rows: 1,
      opaque: 1,
      named: ['Coiled Adder'],
      eventEntries: 0,
    });
    assert.equal(await blindListingFacts({ ...read, environmentId: 'gone' }), null);
  });
});
