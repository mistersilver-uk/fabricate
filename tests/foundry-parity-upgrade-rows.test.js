/**
 * The parity capture's upgrade rows up to the mixed world's notice, driven against a scripted page:
 * the rows recorded awaiting the upgrade, the d100 world upgraded and listed, and the notice the
 * mixed upgrade shows, each failing loudly when an assertion is false.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildGatheringModeElectionNotice } from '../src/systems/gatheringModeElectionNotice.js';

import {
  LANG,
  NOTICE,
  NOTICE_LANG,
  answering,
  context,
  english,
  fill,
  rowsOf,
  scriptedPage,
  upgrade,
  world,
} from './helpers/parityUpgrade.js';

describe('the upgrade rows', () => {
  it('expect a reason only for the tasks this upgrade switched off', async () => {
    const { markersAdded } = await import('../scripts/foundry-smoke/parity/upgradeRows.mjs');
    const world = (tasks) => ({ gatheringConfig: { systems: { sys: { tasks } } } });
    const off = (id, mode) => ({ id, modeSwitchOff: { mode, reason: 'otherMode' } });
    const earlier = off('earlier', 'routed');
    assert.deepEqual(
      markersAdded(
        world([earlier, { id: 'kept' }, { id: 'moved' }]),
        world([earlier, { id: 'kept' }, off('moved', 'd100')])
      ),
      [{ taskId: 'moved', mode: 'd100', reason: 'otherMode' }]
    );
  });

  it('record the rows that show a system with no stored mode before the first reload', async () => {
    const rowOf = await rowsOf();
    const { d100 } = await world();
    const { page, events } = scriptedPage(answering([d100]));
    const reloads = [];
    const shown = await rowOf('GA07').drive(context(page, { reloads }));
    assert.match(shown.note, /stored at 1\.37\.0 before the reload/);
    assert.deepEqual(reloads, []);
    const order = events.filter((e) => e.kind === 'evaluate').map((e) => e.name);
    assert.ok(order.indexOf('storeMigrationVersion') < order.indexOf('worldSnapshot'));
    assert.ok(order.includes('closeApplication'), 'the next manager reads the world again');
    const seededSystems = events.filter((e) => e.name === 'createGatheringSystem');
    assert.deepEqual(
      seededSystems.map((e) => e.arg.name),
      ['Copperleaf Foraging'],
      'the d100 world is seeded through the shared writes'
    );
  });

  it('upgrade the d100 world by reloading, and fail when it is not upgraded or a notice shows', async () => {
    const rowOf = await rowsOf();
    const { d100, d100After } = await world();
    const { page, events } = scriptedPage(answering([d100, d100After]));
    const reloads = [];
    const shown = await rowOf('GA22').drive(context(page, { reloads }));
    assert.deepEqual(reloads, ['reload']);
    assert.match(shown.note, /no gathering mode notice shows/);
    const stale = scriptedPage(answering([d100, { ...d100 }]));
    await assert.rejects(rowOf('GA22').drive(context(stale.page)), (error) => {
      assert.ok(error.failed.includes('the stored version is 1.38.0'));
      return true;
    });
    // The library's notice and chips are looked for only once every task row's switch is drawn.
    const settledAt = events.findIndex(
      (e) => e.kind === 'wait' && e.selector.includes('.manager-status-cell .fabricate-toggle')
    );
    assert.ok(settledAt !== -1 && settledAt < events.findIndex((e) => e.name === 'matching'));
    const chipped = scriptedPage(
      answering([d100, d100After], { matching: (selectors) => selectors.slice(1) })
    );
    await assert.rejects(rowOf('GA22').drive(context(chipped.page)), (error) => {
      assert.ok(error.failed.some((name) => name.includes('[data-gathering-task-switched-off]')));
      return true;
    });
    const noisy = scriptedPage(answering([d100, d100After]));
    await assert.rejects(rowOf('GA22').drive(context(noisy.page, { lines: [[`${NOTICE}x`]] })), {
      failed: ['no gathering mode notice shows, as a toast or console detail'],
    });
    // A toast is the notice by its copy key, whatever the words: a reworded toast still fails.
    const reworded = { text: fill(NOTICE_LANG.ConvertedMany, { count: 3 }), severity: 'info' };
    const toasted = scriptedPage(answering([d100, d100After], { toastFacts: [reworded] }));
    await assert.rejects(rowOf('GA22').drive(context(toasted.page)), {
      failed: ['no gathering mode notice shows, as a toast or console detail'],
    });
    // A copy that never loaded cannot pass the absence vacuously.
    const unloaded = scriptedPage(
      answering([d100, d100After], { noticeCopy: { lead: null, switchedOff: {}, converted: {} } })
    );
    await assert.rejects(rowOf('GA22').drive(context(unloaded.page)), {
      failed: ['the notice copy is localized, so its absence is measurable'],
    });
  });

  it('list the awaiting world with every task blocked and refuse a start that spends nothing', async () => {
    const rowOf = await rowsOf();
    const { spec, d100 } = await world();
    // The row chip says a word or two; the inspector names the pending upgrade in full.
    const label = LANG.App.Gathering.Detail.Chip.Pending;
    const reason = LANG.App.Gathering.Detail.Callout.NotUpgraded;
    const tasks = spec.d100.copperleaf.tasks.map((task) => task.id);
    const listing = (row = () => ({ blocked: true, chips: [label] }), extra = {}) => ({
      label,
      reason,
      rows: tasks.map((taskId) => ({ taskId, ...row(taskId) })),
      attempt: { blocked: true, reason: `Can't attempt — ${reason}` },
      ...extra,
    });
    // A refused start answers an empty run id, as Foundry's GM does.
    const refused = { accepted: false, codes: ['GATHERING_NOT_UPGRADED'], runId: '' };
    const walk = ({ facts = listing(), spent = ['same', 'same'], start = refused } = {}) => {
      const reloads = [];
      const queue = [...spent];
      const { page, events } = scriptedPage(
        answering([d100], {
          listingFacts: facts,
          spentState: () => queue.shift(),
          attemptStart: start,
        })
      );
      return { run: rowOf('GA36').drive(context(page, { reloads })), events, reloads };
    };
    const { run, events, reloads } = walk();
    const shown = await run;
    assert.match(shown.note, /stored at 1\.37\.0 before the reload/);
    assert.match(shown.note, /the refused start spent nothing/);
    assert.deepEqual(reloads, [], 'the world awaits its upgrade in-session, with no reload');
    const order = events.filter((e) => e.kind === 'evaluate').map((e) => e.name);
    assert.ok(order.indexOf('storeMigrationVersion') < order.indexOf('listingFacts'));
    assert.ok(order.indexOf('closeApplication') < order.indexOf('listingFacts'), 'reopened');
    assert.deepEqual(
      order.filter((name) => ['spentState', 'attemptStart'].includes(name)),
      ['spentState', 'attemptStart', 'spentState']
    );
    // The spend is read again only once the listing shows the Attempt still blocked.
    const at = (match) => events.findIndex(match);
    const blocked = at(
      (e) => e.kind === 'wait' && e.selector.includes('[data-gathering-attempt-blocked="true"]')
    );
    assert.ok(blocked > at((e) => e.name === 'attemptStart'), 'waited after the start');
    assert.ok(blocked < events.findLastIndex((e) => e.name === 'spentState'), 'before the read');
    const fails = async (options, expected) =>
      assert.rejects(walk(options).run, (error) => {
        for (const name of expected) assert.ok(error.failed.includes(name), name);
        return true;
      });
    await fails({ spent: ['before', 'after'] }, ['the refused start spent nothing']);
    await fails({ start: { accepted: true, codes: [], runId: 'run-9' } }, [
      'the start is refused as awaiting the upgrade',
    ]);
    await fails(
      { facts: listing((taskId) => ({ blocked: taskId !== tasks[1], chips: [label] })) },
      ['every task is blocked, its chip naming the pending upgrade']
    );
    await fails({ facts: listing(() => ({ blocked: true, chips: [] }), { label: 'x.y' }) }, [
      'every task is blocked, its chip naming the pending upgrade',
    ]);
    await fails(
      {
        facts: listing(() => ({ blocked: true, chips: [label] }), {
          label: 'FABRICATE.App.Gathering.Detail.Chip.Pending',
        }),
      },
      ['the pending chip and reason are localized, so their presence or absence is measurable']
    );
    await fails({ facts: listing(undefined, { attempt: { blocked: true, reason: 'Paused' } }) }, [
      "the selected task's Attempt is blocked, the inspector naming the pending upgrade",
    ]);
    await fails({ facts: listing(undefined, { rows: [] }) }, [
      'the listing holds every task of the system',
    ]);
  });

  it('list the upgraded world with every task ready after its reload, and fail on a pending task', async () => {
    const rowOf = await rowsOf();
    const { spec, d100, d100After } = await world();
    const label = LANG.App.Gathering.Detail.Chip.Pending;
    const tasks = spec.d100.copperleaf.tasks.map((task) => task.id);
    const ready = {
      label,
      reason: LANG.App.Gathering.Detail.Callout.NotUpgraded,
      rows: tasks.map((taskId) => ({ taskId, blocked: false, chips: [] })),
      attempt: { blocked: false, reason: '' },
    };
    const walk = (after = d100After, facts = ready) => {
      const reloads = [];
      const { page } = scriptedPage(answering([d100, after], { listingFacts: facts }));
      return { run: rowOf('GA37').drive(context(page, { reloads })), reloads };
    };
    const { run, reloads } = walk();
    const shown = await run;
    assert.deepEqual(reloads, ['reload']);
    assert.match(shown.note, /the reload stored the elected mode, d100, with its check on/);
    const pending = {
      ...ready,
      rows: ready.rows.map((row) => ({ ...row, blocked: true, chips: [label] })),
    };
    await assert.rejects(walk(d100After, pending).run, {
      failed: ['no task is blocked or names the pending upgrade'],
    });
    await assert.rejects(walk({ ...d100 }).run, {
      failed: ['the reload stored the elected mode, d100, with its check on'],
    });
  });

  it('record the mixed upgrade notice in full where Foundry draws it, and fail when a task is lost', async () => {
    const rowOf = await rowsOf();
    const { d100After, mixed, mixedAfter } = await world();
    const { report } = upgrade(mixed);
    const notice = buildGatheringModeElectionNotice(report, english);
    const detail = `${NOTICE}${notice.detail}`;
    const toast = { text: notice.message, severity: 'warning' };
    const drawn = {
      frame: { left: 700, top: 10, width: 400, height: 140 },
      warnings: [{ text: notice.message, shown: true, inside: true, opacity: 1 }],
    };
    const walk = (after, frame = drawn, toasts = [toast], lines = [detail]) => {
      const { page } = scriptedPage(
        answering([mixed, after], { toastFacts: toasts, noticeFrame: frame })
      );
      const c = context(page, { lines: [lines] });
      c.upgradeD100 = Promise.resolve({ systems: {}, snapshot: d100After });
      return rowOf('GA23').drive(c);
    };
    const shown = await walk(mixedAfter);
    assert.equal(shown.root, '#notifications');
    const toastCheck = 'a warning toast leads the notice and counts the 3 tasks switched off';
    // No toast, a wrong count, a toast naming the conversion, or a detail missing a name fails.
    await assert.rejects(walk(mixedAfter, drawn, []), (error) => {
      assert.ok(error.failed.includes(toastCheck));
      return true;
    });
    const wrong = {
      ...toast,
      text: `${NOTICE_LANG.Lead} ${fill(NOTICE_LANG.SwitchedOffMany, { count: 2 })}`,
    };
    await assert.rejects(walk(mixedAfter, drawn, [wrong]), (error) => {
      assert.ok(error.failed.includes(toastCheck));
      return true;
    });
    const both = { ...toast, text: `${notice.message} ${NOTICE_LANG.ConvertedOne}` };
    await assert.rejects(walk(mixedAfter, drawn, [both]), {
      failed: ['no toast mentions the conversion'],
    });
    await assert.rejects(
      walk(mixedAfter, drawn, [toast], [detail.replace('Set Eel Traps', 'Set Traps')]),
      (error) => {
        assert.ok(
          error.failed.includes('the console detail names every task it moved or switched off')
        );
        return true;
      }
    );
    assert.equal(shown.size, null, 'no application to size: recorded where it stands');
    assert.ok(shown.note.includes('Set Eel Traps') && shown.note.includes(toast.text), 'in full');
    assert.equal(typeof shown.after, 'function', 'the toasts are hidden again after the record');
    const lost = structuredClone(mixedAfter);
    lost.gatheringConfig.systems['sys-brindle'].tasks.pop();
    await assert.rejects(walk(lost), (error) => {
      assert.ok(error.failed.includes('no task, result set or drop row is missing'));
      return true;
    });
    const faded = { ...drawn, warnings: [{ ...drawn.warnings[0], opacity: 0 }] };
    await assert.rejects(walk(mixedAfter, faded), {
      failed: ['the warning toast is drawn, opaque, inside it'],
    });
    await assert.rejects(walk(mixedAfter, { frame: null, warnings: [] }), (error) => {
      assert.ok(error.failed.includes("Foundry's notification area has a size"));
      return true;
    });
  });
});
