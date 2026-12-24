import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gatheringHistoryYield,
  gatheringLiveYield,
  recordedGatheringMode,
} from '../src/ui/presenters/gatheringRunYield.js';

const RECORDED_MODES = ['simple', 'd100', 'routed', 'progressive', 'straight'];

function historyReaders(calls = []) {
  return {
    dropEntries: (rows, systemId) => {
      calls.push(['dropEntries', systemId]);
      return [{ drops: rows.length }];
    },
    checkModel: (result, need) => {
      calls.push(['checkModel', need]);
      return { model: result?.outcome ?? null };
    },
    components: () => [],
  };
}

function liveReaders() {
  return {
    rowEntry: (row, systemId, index, chance) => ({ id: row.id, systemId, index, chance }),
    setEntries: (task, systemId) => [{ set: task.id, systemId }],
    routedTiers: (task, system, systemId) => [{ tier: task.id, systemId }],
    ladderRule: (routed) => (routed?.rule ? { ladderRule: routed.rule } : null),
    actualRoll: (run) => run.checkResult?.value ?? null,
  };
}

const recordedRun = (mode, checkResult = {}) => ({
  craftingSystemId: 'sys',
  resolutionSnapshot: { mode },
  checkResult,
  createdResults: [],
});

describe('recordedGatheringMode', () => {
  it('reads each recorded mode as itself when the result has no outcome key', () => {
    const read = RECORDED_MODES.map((mode) =>
      recordedGatheringMode(recordedRun(mode, { success: true }))
    );
    assert.deepEqual(read, RECORDED_MODES);
  });

  it('keeps a recorded mode whatever outcome key the result carries', () => {
    const read = RECORDED_MODES.map((mode) =>
      recordedGatheringMode(recordedRun(mode, { outcome: null }))
    );
    assert.deepEqual(read, RECORDED_MODES);
  });

  it('reads an outcome key as routed only for a run that recorded no mode', () => {
    const unrecorded = { checkResult: { outcome: 'Great' }, createdResults: [] };
    assert.equal(recordedGatheringMode(unrecorded), 'routed');
    const snapshotOnly = {
      ...unrecorded,
      economyEvidence: { runtimeSnapshot: { task: { resolutionMode: 'progressive' } } },
    };
    assert.equal(recordedGatheringMode(snapshotOnly), 'routed');
  });

  it('reads a d100 provider as d100 before the outcome key', () => {
    const run = recordedRun('progressive', { provider: 'd100', outcome: 'Great' });
    assert.equal(recordedGatheringMode(run), 'd100');
  });

  it("falls back to the snapshot task's mode, and answers null for none or an unknown one", () => {
    const snapshotRun = {
      checkResult: {},
      economyEvidence: { runtimeSnapshot: { task: { resolutionMode: 'progressive' } } },
    };
    assert.equal(recordedGatheringMode(snapshotRun), 'progressive');
    assert.equal(recordedGatheringMode({ checkResult: {} }), null);
    assert.equal(recordedGatheringMode(recordedRun('iterative')), null);
  });
});

describe('gatheringHistoryYield', () => {
  it('maps a d100 run through the drop-entry reader and reads no check', () => {
    const calls = [];
    const yielded = gatheringHistoryYield({
      run: recordedRun('d100', { provider: 'd100', itemRows: [] }),
      system: {},
      readers: historyReaders(calls),
    });
    assert.equal(yielded.source, 'recorded');
    assert.equal(yielded.mode, 'd100');
    assert.deepEqual(yielded.entries, [{ drops: 0 }]);
    assert.equal(yielded.check, null);
    assert.deepEqual(calls, [['dropEntries', 'sys']]);
  });

  it('reads the check model for routed and progressive runs, with no entries', () => {
    for (const mode of ['routed', 'progressive']) {
      const calls = [];
      const result = mode === 'routed' ? { outcome: 'Great' } : { success: true };
      const yielded = gatheringHistoryYield({
        run: recordedRun(mode, result),
        system: { gatheringCraftingCheck: { routed: {} } },
        readers: historyReaders(calls),
      });
      assert.equal(yielded.mode, mode);
      assert.deepEqual(yielded.entries, []);
      assert.deepEqual(yielded.check, { model: result.outcome ?? null });
      assert.deepEqual(calls, [['checkModel', null]]);
    }
  });

  it("reads a rolled Simple run's check from its own slot, under crafting's label", () => {
    const calls = [];
    const simple = { rollFormula: '1d20', dc: 15 };
    const run = {
      ...recordedRun('simple', { success: true, outcome: 'pass' }),
      resolutionSnapshot: { kind: 'check', mode: 'simple' },
    };
    const yielded = gatheringHistoryYield({
      run,
      system: { gatheringCraftingCheck: { simple } },
      readers: historyReaders(calls),
    });
    assert.equal(yielded.mode, 'simple');
    assert.equal(yielded.rolled, true);
    assert.equal(yielded.labelKey, 'FABRICATE.App.Journal.Mode.Standard');
    assert.deepEqual(yielded.check, { model: 'pass' });
    assert.deepEqual(calls, [['checkModel', null]]);
    const under = { ...simple, evaluation: { product: 'sum', direction: 'under' } };
    const underYield = gatheringHistoryYield({
      run,
      system: { gatheringCraftingCheck: { simple: under } },
      readers: historyReaders(),
    });
    assert.equal(underYield.labelKey, 'FABRICATE.App.Journal.Mode.StandardCheck');
  });

  it('reads neither entries nor a check for a Simple run', () => {
    const calls = [];
    const yielded = gatheringHistoryYield({
      run: recordedRun('simple', { success: true }),
      system: {},
      readers: historyReaders(calls),
    });
    assert.deepEqual([yielded.mode, yielded.entries, yielded.check], ['simple', [], null]);
    assert.deepEqual(calls, []);
  });

  it('yields nothing for a run with no recorded mode or a blind result', () => {
    const readers = historyReaders();
    assert.equal(gatheringHistoryYield({ run: { checkResult: {} }, system: {}, readers }), null);
    const blind = recordedRun('d100', { provider: 'd100', blind: true });
    assert.equal(gatheringHistoryYield({ run: blind, system: {}, readers }), null);
  });
});

describe('gatheringLiveYield', () => {
  const liveRun = (checkResult = {}) => ({ craftingSystemId: 'sys', checkResult });
  const context = (resolutionMode, extra = {}) => ({
    task: { id: 'task', resolutionMode, ...extra },
    snapshot: null,
  });
  const live = (mode, extra = {}, run = liveRun({ value: 7 })) =>
    gatheringLiveYield({
      run,
      system: { gatheringCraftingCheck: { routed: { rule: 'under' } } },
      context: context(mode, extra),
      readers: liveReaders(),
    });

  it('lists every result set for a mode that awards without a roll', () => {
    for (const mode of ['simple', 'straight']) {
      assert.deepEqual(live(mode), {
        mode,
        entries: [{ set: 'task', systemId: 'sys' }],
        roll: 7,
        tiers: [],
      });
    }
  });

  it('marks a Simple run stamped to roll, and only a stamp of true', () => {
    assert.equal(live('simple', { checkEnabled: true }).rolled, true);
    assert.equal(
      live('simple', { checkEnabled: true }).labelKey,
      'FABRICATE.App.Journal.Mode.Standard'
    );
    for (const checkEnabled of [false, undefined, 'true']) {
      assert.equal(live('simple', { checkEnabled }).rolled, undefined, String(checkEnabled));
    }
    assert.equal(
      live('straight', { checkEnabled: true }).rolled,
      undefined,
      'straight never rolls'
    );
  });

  it('claims a certain chance for a set that awards without a roll, and none once it rolls', () => {
    const asked = [];
    const readers = {
      ...liveReaders(),
      setEntries: (task, systemId, chance) => {
        asked.push(chance);
        return [];
      },
    };
    for (const [mode, checkEnabled] of [
      ['straight', true],
      ['simple', false],
      ['simple', true],
    ]) {
      gatheringLiveYield({
        run: liveRun(),
        system: {},
        context: context(mode, { checkEnabled }),
        readers,
      });
    }
    assert.deepEqual(asked, [100, 100, null]);
  });

  it('previews each enabled d100 row with its chance and threshold, d100 by default', () => {
    const dropRows = [
      { id: 'ore', dropRate: 40 },
      { id: 'off', dropRate: 90, enabled: false },
    ];
    for (const mode of ['d100', undefined]) {
      const yielded = live(mode, { dropRows });
      assert.equal(yielded.mode, 'd100');
      assert.deepEqual(yielded.entries, [
        { id: 'ore', systemId: 'sys', index: 0, chance: 40, threshold: 61 },
      ]);
      assert.deepEqual(yielded.tiers, []);
    }
  });

  it('lists routed tiers and the ladder rule, with no entries', () => {
    assert.deepEqual(live('routed'), {
      mode: 'routed',
      entries: [],
      roll: 7,
      tiers: [{ tier: 'task', systemId: 'sys' }],
      ladderRule: 'under',
    });
  });

  it('yields nothing for progressive, a run with no task, or a blind result', () => {
    assert.equal(live('progressive'), null);
    const readers = liveReaders();
    assert.equal(gatheringLiveYield({ run: liveRun(), system: {}, context: {}, readers }), null);
    assert.equal(live('d100', {}, liveRun({ blind: true })), null);
  });
});
