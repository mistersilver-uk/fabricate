/**
 * The parity capture's rows of the upgraded mixed world, driven against a scripted page: the runs a
 * release left waiting and their finish, the manager rows scoped to their system, the second
 * reload, the import and the new systems, each failing loudly when an assertion is false.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SPEC_ITEMS,
  STARTED,
  answering,
  context,
  rowsOf,
  scriptedPage,
  world,
} from './helpers/parityUpgrade.js';

describe('the upgrade rows', () => {
  it('start the runs a release left waiting under their own mode, store them as it did, then the world', async () => {
    const { mixedUpgrade } = await import('../scripts/foundry-smoke/parity/upgradeRows.mjs');
    const { d100, mixed, mixedAfter } = await world();
    const { page, events } = scriptedPage(answering([d100, mixed, mixedAfter]));
    const upgrade = await mixedUpgrade(context(page));
    const mode = (arg) => arg.set?.resolutionMode ?? (arg.unset ? null : undefined);
    const writes = events
      .filter((e) =>
        [
          'storeMigrationVersion',
          'patchGatheringSlice',
          'startTimedRun',
          'storeRunSnapshot',
          'storeCheckEnabled',
        ].includes(e.name)
      )
      .map((e) => {
        if (e.name === 'patchGatheringSlice') return [e.name, mode(e.arg)];
        if (e.name === 'storeRunSnapshot') return [e.name, e.arg.snapshot?.task.resolutionMode];
        if (e.name === 'storeCheckEnabled') return [e.name, e.arg.enabled];
        return [e.name, e.arg.version ?? e.arg.taskId];
      });
    assert.deepEqual(writes.slice(1), [
      ['storeMigrationVersion', '1.40.0'],
      ['patchGatheringSlice', 'd100'],
      ['startTimedRun', 'parity-fen-eels'],
      ['patchGatheringSlice', null],
      // The eel run keeps a start snapshot as v1.16.0 stored it; the sorrel run keeps none.
      ['storeRunSnapshot', 'd100'],
      ['patchGatheringSlice', 'simple'],
      ['startTimedRun', 'parity-mill-sorrel'],
      ['patchGatheringSlice', null],
      ['storeRunSnapshot', undefined],
      // A third, with none, on the task the upgrade switches off: the library resolves it.
      // A d100 start needs the check on: Millbrook stores it off, so it is on for the start alone.
      ['patchGatheringSlice', 'd100'],
      ['storeCheckEnabled', true],
      ['startTimedRun', 'parity-mill-mint'],
      ['storeCheckEnabled', false],
      ['patchGatheringSlice', null],
      ['storeRunSnapshot', undefined],
      ['storeMigrationVersion', '1.37.0'],
    ]);
    const eel = events.find((e) => e.name === 'storeRunSnapshot').arg.snapshot;
    assert.equal('checkEnabled' in eel.task, false, 'no stamp a release never wrote');
    assert.equal(events.findLast((e) => e.name === 'storeRunSnapshot').arg.snapshot, null);
    assert.deepEqual(
      Object.keys(upgrade.released).toSorted((a, b) => a.localeCompare(b)),
      ['automatic', 'manual', 'switchedOff']
    );
    const failing = scriptedPage(
      answering([d100], {
        startTimedRun: () => {
          throw new Error('refused');
        },
      })
    );
    const c = context(failing.page);
    await assert.rejects(mixedUpgrade(c), /refused/);
    const restored = failing.events
      .filter((e) => e.name === 'patchGatheringSlice')
      .map((e) => mode(e.arg));
    assert.deepEqual(restored, ['d100', null], 'the slice is put back even when the start fails');
    // A failed world is not kept: the next row makes it again.
    assert.equal(c.upgradeMixed, undefined);
    // It failed after it began writing: later rows fail at once, naming it, and never remake it.
    const starts = failing.events.filter((e) => e.name === 'startTimedRun').length;
    await assert.rejects(mixedUpgrade(c), { failedWorld: 'upgradeMixed', firstCause: 'refused' });
    assert.equal(failing.events.filter((e) => e.name === 'startTimedRun').length, starts);
  });

  it('finish the manual run from the Journal button and both world-time runs by the clock', async () => {
    const rowOf = await rowsOf();
    // As a release stored it: beside its rules, the place's own event values and the flag.
    const stored = (mode) => ({
      ...STARTED,
      task: { id: 'parity-fen-eels', resolutionMode: mode },
      useLegacyTaskItemSelectionMode: true,
      eventSelectionMode: 'allDrops',
      eventLimit: 1,
      eventPolicy: 'successWithEvent',
    });
    const asReleased = {
      manual: { runId: 'run-1', mode: 'd100', stored: stored('d100') },
      automatic: { runId: 'run-2', mode: 'simple', stored: null },
      switchedOff: { runId: 'run-3', mode: 'd100', stored: null },
    };
    const marked = { mode: 'd100', reason: 'otherMode' };
    const walk = ({
      released = asReleased,
      marker = marked,
      offRun = { status: 'succeeded', awarded: ['Wild Mint x1'], planned: [] },
      status = 'succeeded',
      automatic = 'succeeded',
      waiting = 'waitingTime',
      refused = false,
      receipt = ['Fen Eel x1'],
      shown = 'Fen Eel Effective roll 40 · Cleared the roll ×1 100%',
    } = {}) => {
      const held = { 'Fen Eel': 3, 'Marsh Root': 7, 'Wild Mint': 2 };
      const answers = {
        itemName: (id) => (id === SPEC_ITEMS.herb ? 'Wild Mint' : 'Marsh Root'),
        heldCount: ({ name }) => held[name]++,
        runState: ({ runId }) => ({ status: runId === 'run-1' ? waiting : 'succeeded' }),
        // A versioned history saves its plan before its effects: `planned` is empty by design.
        awaitRunSettled: ({ runId }) => {
          if (runId === 'run-3') return offRun;
          return runId === 'run-2'
            ? { status: automatic, awarded: ['Marsh Root x1'], planned: [] }
            : { status, awarded: receipt, planned: [] };
        },
        journalProduced: [shown],
        producedOne: ({ name }) => shown.includes(name) && /×\s*1(?!\d)/.test(shown),
        '': undefined,
      };
      const { page, events } = scriptedPage(answers, {
        disabled: (selector) => refused && selector.includes('[data-run-action="primary"]'),
      });
      const c = context(page);
      c.upgradeMixed = Promise.resolve({
        runId: 'run-1',
        automaticRunId: 'run-2',
        switchedOffRunId: 'run-3',
        released,
        systems: { millbrook: { id: 'sys-millbrook' } },
        after: {
          gatheringConfig: {
            systems: {
              'sys-millbrook': {
                tasks: [{ id: 'parity-mill-mint', enabled: false, modeSwitchOff: marker }],
              },
            },
          },
        },
      });
      c.toastsHidden = true;
      return { run: rowOf('GA31').drive(c), events };
    };
    const good = walk();
    assert.match((await good.run).note, /the run succeeded/);
    const presses = good.events.filter((event) => event.kind === 'click').map((e) => e.selector);
    assert.ok(presses.some((selector) => selector.includes('[data-run-action="primary"]')));
    await assert.rejects(walk({ status: 'cancelled' }).run, { failed: ['the run succeeded'] });
    // The switched-off run with no snapshot: resolved from the library in its marker's mode, or the
    // row fails, whether it never finishes or finishes awarding nothing, as Simple would.
    await assert.rejects(
      walk({ offRun: { status: 'waitingTime', awarded: null } }).run,
      (error) => {
        assert.ok(error.failed.includes('the switched-off run finished on the clock alone'));
        return true;
      }
    );
    await assert.rejects(walk({ offRun: { status: 'succeeded', awarded: [], planned: [] } }).run, {
      failed: ['its journal receipt awards its d100 drop'],
    });
    await assert.rejects(walk({ marker: null }).run, {
      failed: ['the upgrade switched its task off, marked d100'],
    });
    await assert.rejects(
      walk({
        released: { ...asReleased, switchedOff: { ...asReleased.switchedOff, stored: STARTED } },
      }).run,
      { failed: ['the switched-off run was stored with no start snapshot'] }
    );
    // A run stored in any shape but the released one fails the row: it would test no release.
    const stamped = { ...STARTED.task, resolutionMode: 'd100', checkEnabled: true };
    await assert.rejects(
      walk({
        released: {
          ...asReleased,
          manual: { ...asReleased.manual, stored: { ...STARTED, task: stamped } },
        },
      }).run,
      { failed: ['the manual run was stored with a v1.16.0 start snapshot'] }
    );
    await assert.rejects(
      walk({ released: { ...asReleased, automatic: { ...asReleased.automatic, stored: STARTED } } })
        .run,
      { failed: ['the world-time run was stored with no start snapshot'] }
    );
    await assert.rejects(walk({ automatic: 'waitingTime' }).run, {
      failed: ['the world-time run finished on the clock alone'],
    });
    // The award is the journal's applied receipt and what the Journal shows, never the count alone.
    await assert.rejects(walk({ receipt: null }).run, {
      failed: ['its journal receipt awards its drop'],
    });
    await assert.rejects(walk({ shown: 'Fen Eel Missed the roll ×0 100%' }).run, {
      failed: ["the Journal's history shows the player the drop, one of it"],
    });
    // A refused button is a defect to report, never a run to finish some other way.
    await assert.rejects(
      walk({ refused: true }).run,
      /PRODUCT DEFECT\? .*refuses .*It is switched off/
    );
  });

  it('import a 1.37.0 bundle and delete the copy, even when the report never shows', async () => {
    const rowOf = await rowsOf();
    const { mixed } = await world();
    const switched = {
      kind: 'gatheringTaskSwitchedOff',
      owner: 'Read the Ash Signs',
      reference: 'It was authored for Routed by check.',
    };
    // As the lab draws it: the converted task's own component link still needs attention.
    const link = { kind: 'componentLink', owner: 'Pick Rowan Berries', reference: 'herb' };
    const reported = {
      attention: [link, switched],
      changed: [{ kind: 'gatheringTaskConverted', owner: 'Pick Rowan Berries', reference: 'd100' }],
      attentionCount: 2,
      headlineCount: 2,
    };
    const walk = (rows) => {
      const scripted = scriptedPage({ '': ['sys-a'], reportRows: rows });
      const c = context(scripted.page);
      c.upgradeMixed = Promise.resolve({
        systems: { ashgrove: { id: 'sys-ashgrove' } },
        before: mixed,
      });
      c.toastsHidden = true;
      return { run: rowOf('GA32').drive(c), events: scripted.events };
    };
    const { run, events } = walk(reported);
    const shown = await run;
    assert.match(shown.note, /names the routed task, switched off/);
    const file = events.find((event) => event.kind === 'file').file;
    const bundle = JSON.parse(file.buffer.toString('utf8'));
    assert.equal(bundle.fabricateVersion, '1.37.0');
    assert.equal(bundle.gatheringConfig.system.resolutionMode, undefined, 'a mode-less slice');
    await shown.after();
    assert.deepEqual(events.findLast((event) => event.kind === 'evaluate').arg, {
      keep: ['sys-a'],
    });
    const unnamed = walk({ ...reported, attention: [link, { ...switched, owner: 'Other' }] });
    await assert.rejects(unnamed.run, {
      failed: ['the attention table names the routed task, switched off'],
    });
    // The conversion counted as needing attention, or listed in that table, fails the row.
    const counted = walk({ ...reported, attentionCount: 3, headlineCount: 3 });
    await assert.rejects(counted.run, {
      failed: ['the attention count is the attention table, without the conversion'],
    });
    const misplaced = walk({
      ...reported,
      attention: [...reported.attention, reported.changed[0]],
      changed: [],
      attentionCount: 3,
      headlineCount: 3,
    });
    await assert.rejects(misplaced.run, (error) => {
      assert.ok(error.failed.includes('the converted task is not in the attention table'));
      assert.ok(error.failed.includes('the changed table names the no-roll task, converted'));
      return true;
    });
    assert.deepEqual(unnamed.events.findLast((event) => event.kind === 'evaluate').arg, {
      keep: ['sys-a'],
    });
  });

  it('scope each upgraded manager row to its system, and fail one drawn for another', async () => {
    const rowOf = await rowsOf();
    const systems = {
      ashgrove: { id: 'sys-ashgrove', name: 'Ashgrove Gathering' },
      brindle: { id: 'sys-brindle', name: 'Brindle Fen Trapping' },
    };
    const walk = (id, scope) => {
      const { page, events } = scriptedPage({ scopedSystem: scope });
      const c = context(page);
      c.upgradeMixed = Promise.resolve({ systems });
      c.toastsHidden = true;
      return { run: rowOf(id).drive(c), events };
    };
    for (const [id, key] of [
      ['GA24', 'ashgrove'],
      ['GA25', 'ashgrove'],
      ['GA26', 'ashgrove'],
      ['GA27', 'brindle'],
      ['GA28', 'brindle'],
    ]) {
      const { run, events } = walk(id, systems[key].name);
      assert.match((await run).note, new RegExp(`scoped to ${systems[key].name}`), id);
      assert.ok(
        events.some((e) => e.selector?.includes(`[data-system-id="${systems[key].id}"]`)),
        `${id} opens ${key}`
      );
      const other = key === 'brindle' ? systems.ashgrove.name : systems.brindle.name;
      await assert.rejects(walk(id, other).run, {
        failed: [`the manager is scoped to ${systems[key].name}`],
      });
    }
  });

  it('remove the Simple run after its record, and before a failed drive rethrows', async () => {
    const rowOf = await rowsOf();
    const walk = (answers = {}) => {
      const { page, events } = scriptedPage({
        startTimedRun: 'run-simple',
        '': { label: 'No roll', header: 'Mill Sorrel · No roll' },
        ...answers,
      });
      const c = context(page);
      c.upgradeMixed = Promise.resolve({ systems: {} });
      c.toastsHidden = true;
      return { run: rowOf('GA29').drive(c), events };
    };
    const { run, events } = walk();
    const shown = await run;
    const cleared = () => events.filter((e) => e.name === 'clearRun');
    assert.equal(cleared().length, 0, 'nothing is removed before the record');
    await shown.after();
    assert.deepEqual(cleared()[0].arg, { actorId: 'akra', runId: 'run-simple' });
    const failed = walk({ '': { label: 'No roll', header: 'Mill Sorrel · d100' } });
    await assert.rejects(failed.run, {
      failed: ["the run header carries the Simple mode's label"],
    });
    assert.equal(failed.events.filter((e) => e.name === 'clearRun').length, 1);
  });

  it('count every Fabricate world setting written across the second reload', async () => {
    const { settingWrites } = await import('../scripts/foundry-smoke/parity/upgradeRows.mjs');
    const rowOf = await rowsOf();
    const { mixedAfter } = await world();
    const settings = [
      { key: 'fabricate.gatheringConfig', value: '{}', written: 10 },
      { key: 'fabricate.migrationVersion', value: '"1.38.0"', written: 10 },
    ];
    const walk = (after) => {
      const readings = [settings, after];
      const { page } = scriptedPage(
        answering([mixedAfter, mixedAfter], { fabricateWorldSettings: () => readings.shift() })
      );
      const c = context(page);
      c.upgradeMixed = Promise.resolve({ systems: { ashgrove: { id: 'sys-ashgrove' } } });
      c.toastsHidden = true;
      return rowOf('GA30').drive(c);
    };
    assert.match((await walk(settings)).note, /no Fabricate world setting was written/);
    const failed = ['no Fabricate world setting was written, nor one added or removed'];
    // The same value stored again is a write; so is a setting added or removed.
    const rewritten = [settings[0], { ...settings[1], written: 11 }];
    await assert.rejects(walk(rewritten), { failed });
    await assert.rejects(walk([...settings, { key: 'fabricate.x', value: '1', written: 11 }]), {
      failed,
    });
    await assert.rejects(walk(settings.slice(1)), { failed });
    assert.deepEqual(settingWrites(settings, rewritten), ['fabricate.migrationVersion']);
  });

  it('create a system of its own for each new-system row and delete it after, or on a failure', async () => {
    const rowOf = await rowsOf();
    for (const id of ['GA33', 'GA34']) {
      const known = ['sys-a'];
      const walk = (answers = {}) => {
        const { page, events } = scriptedPage({
          '': (arg) => (Array.isArray(arg) ? { id: 'sys-new', name: 'New System' } : known),
          worldSnapshot: {
            systems: [{ id: 'sys-new', gatheringCraftingCheck: { enabled: true } }],
            gatheringConfig: { systems: { 'sys-new': { resolutionMode: 'd100' } } },
          },
          ...answers,
        });
        const c = context(page);
        c.upgradeMixed = Promise.resolve({ systems: {} });
        c.toastsHidden = true;
        return { run: rowOf(id).drive(c), events };
      };
      const deleted = (events) => events.filter((e) => e.name === 'deleteSystemsExcept');
      const { run, events } = walk();
      const shown = await run;
      assert.equal(deleted(events).length, 0, `${id} deletes nothing before its record`);
      await shown.after();
      assert.deepEqual(deleted(events)[0].arg, { keep: known }, id);
      const returned = events.findLastIndex(
        (e) => e.kind === 'click' && e.selector.includes('.manager-scope-return')
      );
      assert.ok(returned > events.indexOf(deleted(events)[0]), `${id} returns to the library`);
    }
    const stuck = scriptedPage({
      '': (arg) => (Array.isArray(arg) ? { id: 'sys-new', name: 'New System' } : ['sys-a']),
      worldSnapshot: { systems: [], gatheringConfig: { systems: {} } },
    });
    const c = context(stuck.page);
    c.upgradeMixed = Promise.resolve({ systems: {} });
    c.toastsHidden = true;
    await assert.rejects(rowOf('GA33').drive(c), {
      failed: ['it stores d100', 'it stores its check on'],
    });
    assert.equal(stuck.events.filter((e) => e.name === 'deleteSystemsExcept').length, 1);
  });
});
