/**
 * The parity capture's switched-off rows, GA09-GA17 and GA19-GA21, driven against a scripted page: they follow
 * the mode-card rows, seed once, size a narrow window before the first press, fail as a problem
 * when an assertion a still cannot show is false, and restore every write they make.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PARITY_ROW_CODES } from '../scripts/foundry-smoke/parity/rowState.mjs';

const MANAGER = '#fabricate-crafting-system-manager';
const SYSTEMS = Object.freeze({
  waiting: { id: 'fern', name: 'Fernbrake Cutting' },
  long: { id: 'salt', name: 'Saltmarsh' },
  ready: { id: 'thorn', name: 'Thornbank Picking' },
  simple: { id: 'rush', name: 'Rushford Gathering' },
  routedOff: { id: 'bracken', name: 'Brackenmoor Digging' },
  d100Off: { id: 'cinder', name: 'Cinderfell Sifting' },
});
const REASON = 'It was authored for Routed by check.';
const HINT = 'It stays off until its saved results fit this system’s mode.';
const offSwitch = {
  present: true,
  on: false,
  pressed: 'false',
  unavailable: true,
  nativeDisabled: false,
  tabIndex: 0,
  focusable: true,
  tooltip: REASON,
  description: HINT,
  waitingHint: HINT,
};
/** The library's switch is described by its reason; the editor's by the waiting hint. */
const LIBRARY_SWITCH = '[data-gathering-task-switch-waiting]';
const switchFor = ({ selector }) =>
  selector.includes(LIBRARY_SWITCH) ? { ...offSwitch, description: REASON } : offSwitch;

/**
 * A page whose evaluated bodies answer from `answers`, by the body's name; a function answer is
 * called with its argument and the calls so far. Every press, hover, size and evaluation lands on
 * `events` in order.
 */
function scriptedPage(answers = {}) {
  const events = [];
  const note = (event) => {
    events.push(event);
  };
  // A task editor's Overview draws no mode picker, and no absence check finds anything, unless
  // `answers` says otherwise.
  const answer = (name, arg) => {
    const value = { overviewModePickers: [], matching: [], ...answers }[name];
    return typeof value === 'function' ? value(arg, events) : value;
  };
  const locator = (selector) => {
    const handle = {
      first: () => handle,
      locator: (inner) => locator(`${selector} ${inner}`),
      count: async () => (selector === MANAGER ? 1 : 0),
      isVisible: async () => true,
      isDisabled: async () => true,
      click: async () => note({ kind: 'click', selector }),
      hover: async () => note({ kind: 'hover', selector }),
      press: async (key) => note({ kind: 'press', selector, key }),
      fill: async () => {},
      scrollIntoViewIfNeeded: async () => note({ kind: 'scroll', selector }),
      waitFor: async () => note({ kind: 'wait', selector }),
    };
    return handle;
  };
  const page = {
    locator,
    async evaluate(fn, arg) {
      events.push({ kind: 'evaluate', name: fn.name, arg });
      if (fn.name === 'placeApp') events.push({ kind: 'size', width: arg.width });
      return answer(fn.name, arg);
    },
    // A wait on an in-page state: met when its body answers truthy, else timed out.
    async waitForFunction(fn, arg) {
      events.push({ kind: 'evaluate', name: fn.name, arg });
      if (!answer(fn.name, arg)) throw new Error(`timed out waiting for ${fn.name}`);
    },
    setViewportSize: async () => {},
    waitForTimeout: async () => {},
  };
  return { page, events };
}

/** The switched-off seed's writes: each system made under its spec name, Hedgerow's slice read. */
const BY_NAME = Object.fromEntries(Object.values(SYSTEMS).map((system) => [system.name, system]));
const SEEDED = {
  createGatheringSystem: ({ name }) => ({
    id: BY_NAME[name]?.id ?? 'salt',
    name,
    components: { herb: 'c-herb', root: 'c-root', moss: 'c-moss', frond: 'c-frond' },
  }),
  storedSlice: { tasks: [{ id: 'parity-glean-nettle', dropRows: [{ componentId: 'c-root' }] }] },
  reasonText: REASON,
  tooltipOn: REASON,
  switchFacts: switchFor,
  tooltipClosed: true,
  storedTask: { enabled: false, marker: { mode: 'routed', reason: 'otherMode' } },
  awaitSwitchedOn: { enabled: true, marker: null },
  awaitCheck: true,
  railFacts: {
    rail: true,
    simulator: 0,
    odds: 0,
    previewAs: 0,
    liveSwitch: 1,
    digests: 1,
    digestShown: true,
  },
};

/** d100 rolls no formula, so its rail has no digest to scroll to and no Preview as. */

const context = (page) => ({
  gm: page,
  ids: { actorId: 'akra' },
  awaitGm: async () => {},
  gathering: Promise.resolve({ systemId: 'wild', legacyId: 'hedge' }),
});

const load = () => import('../scripts/foundry-smoke/parity/switchedOffRows.mjs');
const rowOf = async (id) => (await load()).SWITCHED_OFF_ROWS.find((row) => row.id === id);
const named = (events, name) => events.filter((event) => event.name === name);

describe('the switched-off parity rows', () => {
  it('follow the mode-card rows, and switch a task or check on only after every row reading it', async () => {
    const { ROWS } = await import('../scripts/foundry-smoke/parity/rows.mjs');
    const ids = ROWS.map((row) => row.id);
    const at = ids.indexOf('GA09');
    const expected = Array.from(
      { length: 12 },
      (_, i) => `GA${String(i + 9 + (i > 8)).padStart(2, '0')}`
    );
    assert.deepEqual(
      ids.slice(at - 12, at),
      [
        'GA38',
        'GA70',
        'GA71',
        'GA72',
        'GA73',
        'GA74',
        'GA121',
        'GA122',
        'GA123',
        'GA92',
        'GA93',
        'GA97',
      ],
      'after the mode-card rows and the player rows'
    );
    assert.deepEqual(ids.slice(at, at + 12), expected);
    assert.deepEqual(
      ids.slice(at + 9, at + 12),
      ['GA19', 'GA20', 'GA21'],
      'the writing rows come last'
    );
    // GA18 shows a system with no stored mode, so it walks with the upgrade rows, before the reload.
    assert.deepEqual(ids.slice(at + 12, at + 15), ['GA07', 'GA08', 'GA18']);
  });

  it('seed their systems once, after the mode-card seed, and open each on its own system', async () => {
    // Hedgerow's marked task keeps its plain switch: no stored mode, nothing new.
    const { page, events } = scriptedPage(SEEDED);
    const c = context(page);
    for (const [id, systemId] of Object.entries({
      GA10: 'fern',
      GA13: 'thorn',
      GA15: 'rush',
      GA16: 'bracken',
    })) {
      const before = events.length;
      const shown = await (await rowOf(id)).drive(c);
      const opened = events
        .slice(before)
        .some((event) => event.selector?.includes(`[data-system-id="${systemId}"]`));
      assert.ok(opened, `${id} opens ${systemId}`);
      assert.equal(shown.root, MANAGER);
    }
    // Seeded once: six systems made, their slices stored, Hedgerow's marked task added to it.
    assert.equal(named(events, 'createGatheringSystem').length, Object.keys(SYSTEMS).length);
    assert.equal(named(events, 'storeGatheringSlices').length, 1);
    const marked = named(events, 'patchGatheringSlice');
    assert.equal(marked.length, 1);
    assert.equal(marked[0].arg.systemId, 'hedge');
    assert.equal(marked[0].arg.append[0].id, 'parity-glean-burdock');
    assert.equal(marked[0].arg.append[0].resultGroups[0].results[0].componentId, 'c-root');
  });

  it('wait only on selectors that can match: no manager prefix inside a :has() or after a hook', async () => {
    const { SWITCHED_OFF_ROWS } = await load();
    const libraryOk = {
      filterLabel: 'a',
      allLabel: 'a',
      listed: ['parity-thorn-haw', 'parity-thorn-sloe'],
    };
    for (const row of SWITCHED_OFF_ROWS) {
      const { page, events } = scriptedPage({
        ...SEEDED,
        switchFacts: switchFor,
        libraryFacts: libraryOk,
      });
      await row.drive(context(page));
      const doubled = events
        .filter(
          (event) => event.kind === 'wait' && event.selector.includes('.fabricate-manager', 1)
        )
        .map((event) => event.selector);
      assert.deepEqual(doubled, [], row.id);
    }
  });

  it('size the narrow rows before their first press', async () => {
    const { NARROW_SIZE } = await import('../scripts/foundry-smoke/parity/gatheringNav.mjs');
    for (const id of ['GA11', 'GA14']) {
      const { page, events } = scriptedPage(SEEDED);
      const shown = await (await rowOf(id)).drive(context(page));
      const firstPress = events.findIndex((event) => event.kind === 'click');
      const sizes = events.slice(0, firstPress).filter((event) => event.kind === 'size');
      assert.equal(sizes.at(-1)?.width, NARROW_SIZE.width, id);
      assert.ok(
        events.filter((event) => event.kind === 'size').every((event) => event.width === 1000),
        `${id} is never sized back to the GM window`
      );
      assert.deepEqual(shown.size, NARROW_SIZE);
    }
  });

  it('record the library switch assertions, and fail when the tooltip is not the reason', async () => {
    const { page, events } = scriptedPage(SEEDED);
    const shown = await (await rowOf('GA09')).drive(context(page));
    assert.match(shown.note, /the tooltip text equals the reason/);
    const hover = events.findIndex((event) => event.kind === 'hover');
    const press = events.findIndex(
      (event) =>
        event.kind === 'click' && event.selector.endsWith('[data-gathering-task-switch-waiting]')
    );
    assert.ok(hover !== -1 && press > hover, 'hovered, then pressed');
    const wrong = scriptedPage({ ...SEEDED, tooltipOn: 'Toggle Cut Frost Fronds' });
    await assert.rejects((await rowOf('GA09')).drive(context(wrong.page)), (error) => {
      assert.equal(error.code, PARITY_ROW_CODES.ASSERTION_FALSE);
      assert.deepEqual(error.failed, ['the tooltip text equals the reason']);
      return true;
    });
    // Foundry's tooltip cleared the switch's own description as it closed.
    const SETTLED = 'once the tooltip has closed, the switch is still described by the reason';
    assert.match(shown.note, new RegExp(SETTLED));
    const settle = events.findIndex((event) => event.name === 'settlePointer');
    const read = events.findIndex(
      (event) => event.name === 'switchFacts' && event.arg.selector.endsWith(LIBRARY_SWITCH)
    );
    assert.ok(settle !== -1 && read > settle, 'the description is read after the pointer settles');
    const cleared = scriptedPage({ ...SEEDED, switchFacts: offSwitch });
    await assert.rejects((await rowOf('GA09')).drive(context(cleared.page)), (error) => {
      assert.deepEqual(error.failed, [SETTLED]);
      return true;
    });
    const open = scriptedPage({ ...SEEDED, tooltipClosed: false });
    await assert.rejects((await rowOf('GA09')).drive(context(open.page)), (error) => {
      assert.deepEqual(error.failed, [SETTLED]);
      return true;
    });
    const pressed = scriptedPage({ ...SEEDED, storedTask: { enabled: true, marker: null } });
    await assert.rejects((await rowOf('GA09')).drive(context(pressed.page)), {
      code: PARITY_ROW_CODES.ASSERTION_FALSE,
    });
  });

  it('fail the editor row when a Space press switches the task on, or the hint is not alone', async () => {
    const { page, events } = scriptedPage(SEEDED);
    const shown = await (await rowOf('GA12')).drive(context(page));
    assert.match(shown.note, /a Space press does nothing/);
    assert.deepEqual(
      events.filter((event) => event.kind === 'press').map((event) => event.key),
      ['Space']
    );
    const spaced = (_, events) =>
      events.some((event) => event.kind === 'press') ? { ...offSwitch, on: true } : offSwitch;
    const turned = scriptedPage({ ...SEEDED, switchFacts: spaced });
    await assert.rejects((await rowOf('GA12')).drive(context(turned.page)), (error) => {
      assert.deepEqual(error.failed, ['a Space press does nothing']);
      return true;
    });
    const wordy = scriptedPage({
      ...SEEDED,
      switchFacts: { ...offSwitch, description: `${HINT} ${REASON}` },
    });
    await assert.rejects((await rowOf('GA12')).drive(context(wordy.page)), (error) => {
      assert.deepEqual(error.failed, ['its description is the short hint only']);
      return true;
    });
  });

  it('fail the check-off rows when the rail still offers a preview', async () => {
    for (const [id, rail, refused] of [
      ['GA16', SEEDED.railFacts, [{ digestShown: false }, { previewAs: 1 }]],
      ['GA17', SEEDED.railFacts, [{ digestShown: false }, { previewAs: 1 }]],
    ]) {
      const { page, events } = scriptedPage({ ...SEEDED, railFacts: rail });
      await (await rowOf(id)).drive(context(page));
      assert.ok(
        events.some((event) => event.kind === 'scroll'),
        `${id} scrolls its digest into view`
      );
      for (const drawn of [{ simulator: 1 }, { odds: 1 }, ...refused]) {
        const facts = { ...rail, ...drawn };
        const offered = scriptedPage({ ...SEEDED, railFacts: facts });
        await assert.rejects((await rowOf(id)).drive(context(offered.page)), (error) => {
          assert.equal(error.failed.length, 1, `${id} refuses ${JSON.stringify(drawn)} alone`);
          assert.deepEqual(error.facts, facts);
          return true;
        });
      }
    }
  });

  it('restore each switch-on after its record, and before a false assertion rethrows', async () => {
    // The switch-on rows' writes are slice patches after the seed's one; the check's its own.
    const restores = {
      GA19: 'patchGatheringSlice',
      GA20: 'patchGatheringSlice',
      GA21: 'storeCheckEnabled',
    };
    const seedWrites = { patchGatheringSlice: 1, storeCheckEnabled: 0 };
    const refused = {
      GA19: { awaitSwitchedOn: { enabled: false, marker: { mode: 'd100', reason: 'otherMode' } } },
      GA20: { awaitSwitchedOn: { enabled: false, marker: { mode: 'd100', reason: 'otherMode' } } },
      GA21: { awaitCheck: false },
    };
    const libraryOk = {
      filterLabel: 'All gathering tasks',
      allLabel: 'All gathering tasks',
      listed: ['parity-thorn-sloe', 'parity-thorn-haw'],
      notice: false,
    };
    for (const [id, restore] of Object.entries(restores)) {
      const { page, events } = scriptedPage({ ...SEEDED, libraryFacts: libraryOk });
      const shown = await (await rowOf(id)).drive(context(page));
      const seeded = seedWrites[restore];
      assert.equal(
        named(events, restore).length,
        seeded,
        `${id} restores nothing before its record`
      );
      await shown.after();
      assert.equal(named(events, restore).length, seeded + 1, id);
      const failing = scriptedPage({ ...SEEDED, libraryFacts: libraryOk, ...refused[id] });
      await assert.rejects((await rowOf(id)).drive(context(failing.page)), {
        code: PARITY_ROW_CODES.ASSERTION_FALSE,
      });
      assert.equal(
        named(failing.events, restore).length,
        seeded + 1,
        `${id} restores before rethrowing`
      );
    }
    const restoredTask = scriptedPage({ ...SEEDED, libraryFacts: libraryOk });
    await (await (await rowOf('GA19')).drive(context(restoredTask.page))).after();
    assert.deepEqual(named(restoredTask.events, 'patchGatheringSlice').at(-1).arg, {
      systemId: 'thorn',
      tasks: {
        'parity-thorn-sloe': {
          enabled: false,
          modeSwitchOff: { mode: 'routed', reason: 'otherMode' },
        },
      },
    });
  });

  it('fail the fallback row while the filter still reads Switched off', async () => {
    const stuck = scriptedPage({
      ...SEEDED,
      libraryFacts: {
        filterLabel: 'Switched off',
        allLabel: 'All gathering tasks',
        listed: ['parity-thorn-sloe'],
        notice: false,
      },
    });
    await assert.rejects((await rowOf('GA20')).drive(context(stuck.page)), (error) => {
      assert.deepEqual(error.failed, ['the status filter reads all', 'every task is listed again']);
      return true;
    });
  });
});

describe('the switched-off rows wait for a settled screen before an absence', () => {
  it('read the cleared notice only once the switched-on row is drawn on', async () => {
    const libraryOk = {
      filterLabel: 'a',
      allLabel: 'a',
      listed: ['parity-thorn-haw', 'parity-thorn-sloe'],
    };
    const { page, events } = scriptedPage({ ...SEEDED, libraryFacts: libraryOk });
    await (await rowOf('GA20')).drive(context(page));
    const settled = events.findIndex(
      (event) =>
        event.kind === 'wait' && event.selector.includes('[data-gathering-task-switch].is-on')
    );
    const absence = events.findIndex((event) => event.name === 'matching');
    assert.ok(settled !== -1 && absence > settled, 'the absence is read after the settled sign');
    const still = scriptedPage({
      ...SEEDED,
      libraryFacts: libraryOk,
      matching: (selectors) => selectors,
    });
    await assert.rejects((await rowOf('GA20')).drive(context(still.page)), {
      code: PARITY_ROW_CODES.ASSERTION_FALSE,
    });
  });
});
