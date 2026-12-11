/** The Publish modal's view model: prefill, selection, row and summary projections, Download's reason. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  PUBLISH_KEY,
  classChips,
  downloadBlock,
  fieldsForModuleId,
  findingWells,
  initialModuleFields,
  initialSelection,
  latestPublication,
  mergePlannedRows,
  moduleFieldErrors,
  summaryHeadline,
  systemRows,
} from '../../src/ui/model/publishModuleModel.js';

const t = (key, data) => (data ? `${key} ${JSON.stringify(data)}` : key);

const entry = (id, publishedAt, extra = {}) => ({
  module: {
    id,
    title: `T-${id}`,
    description: 'd',
    authors: ['A', 'B'],
    version: '1.2.3',
    url: '',
  },
  systemIds: ['sys-a'],
  publishedAt,
  ...extra,
});

test('the latest entry is the one with the greatest publishedAt', () => {
  const records = {
    old: entry('old', '2025-01-01T00:00:00.000Z'),
    new: entry('new', '2026-01-01T00:00:00.000Z'),
    undated: entry('undated', null),
  };
  assert.equal(latestPublication(records).module.id, 'new');
  assert.equal(latestPublication({}), null);
});

test('the prefill bumps the recorded module version and joins the authors', () => {
  const fields = initialModuleFields({ mod: entry('mod', '2026-01-01T00:00:00.000Z') }, 'World');
  assert.deepEqual(fields, {
    id: 'mod',
    title: 'T-mod',
    description: 'd',
    authors: 'A, B',
    url: '',
    version: '1.2.4',
  });
});

test('with no entry the id and title come from the world title', () => {
  const fields = initialModuleFields({}, '  The Iron Coast! ');
  assert.equal(fields.id, 'the-iron-coast');
  assert.equal(fields.title, 'The Iron Coast!');
  assert.equal(fields.version, '1.0.0');
});

test('editing the id to another entry re-prefills from it; an unknown id keeps the typing', () => {
  const records = { other: entry('other', '2025-01-01T00:00:00.000Z') };
  const typed = { id: 'x', title: 'Mine', description: '', authors: '', url: '', version: '9.9.9' };
  assert.equal(fieldsForModuleId(records, typed, 'other').title, 'T-other');
  assert.equal(fieldsForModuleId(records, typed, 'other').version, '1.2.4');
  assert.deepEqual(fieldsForModuleId(records, typed, 'fresh'), { ...typed, id: 'fresh' });
  assert.equal(fieldsForModuleId(records, typed, 'constructor').title, 'Mine');
});

test('the initial selection is the latest entry systems that still exist, else every system', () => {
  const systems = [{ id: 'sys-a' }, { id: 'sys-b' }];
  const records = {
    mod: entry('mod', '2026-01-01T00:00:00.000Z', { systemIds: ['sys-b', 'gone'] }),
  };
  assert.deepEqual(initialSelection(systems, records), ['sys-b']);
  assert.deepEqual(initialSelection(systems, {}), ['sys-a', 'sys-b']);
});

test('field errors are keyed by field', () => {
  const errors = moduleFieldErrors(
    { id: 'dnd5e', title: ' ', version: '1.0', authors: '', url: 'example.invalid/pack' },
    { gameSystemId: 'dnd5e', installedPackageIds: [], records: {} }
  );
  assert.deepEqual(errors, {
    id: { code: 'reservedId' },
    title: { code: 'blank' },
    version: { code: 'invalidVersion' },
    url: { code: 'invalidUrl' },
  });
});

const planned = {
  systems: [
    {
      systemId: 'sys-a',
      name: 'Alpha',
      exportVersion: null,
      suggestedExportVersion: '1.0.1',
      suggestionReason: 'changed',
      recorded: { exportVersion: '1.0.0' },
      counts: { recipes: 2, components: 3, packItems: 4 },
      classes: { packaged: 4, external: 0, sourceWorldOnly: 1, unresolved: 1 },
      blockers: [
        { code: 'unresolvedItem', uuid: 'Item.x', source: 'document', documentName: 'Ore' },
      ],
      warnings: [
        { code: 'worldDocument', uuid: 'Macro.m', source: 'payload', path: 'system.macroUuid' },
        { code: 'assetPath', path: 'img', value: 'worlds/x.webp' },
      ],
    },
  ],
  blockers: [],
};

test('rows carry the plan suggestion, the last published version and the counts', () => {
  const cache = mergePlannedRows({}, planned);
  const rows = systemRows(
    [
      { id: 'sys-a', name: 'Alpha' },
      { id: 'sys-b', name: ' ' },
    ],
    { selected: ['sys-a'], versions: { 'sys-a': '1.0.1' }, planned: cache }
  );
  assert.deepEqual(rows[0].suggestion, { version: '1.0.1', reason: 'changed' });
  assert.equal(rows[0].lastPublished, '1.0.0');
  assert.equal(rows[0].problemCount, 1);
  assert.equal(rows[0].versionValid, true);
  assert.deepEqual(rows[1], {
    id: 'sys-b',
    name: 'sys-b',
    selected: false,
    version: '',
    versionValid: false,
    suggestion: null,
    lastPublished: '',
    counts: null,
    problemCount: 0,
  });
});

test('Download names its first reason in priority order', () => {
  const ready = {
    planning: false,
    planFailed: false,
    selectedCount: 1,
    problemCount: 0,
    fieldErrorCount: 0,
  };
  assert.equal(downloadBlock(ready), null);
  assert.equal(
    downloadBlock({ ...ready, planning: true, selectedCount: 0 }).key,
    `${PUBLISH_KEY}.DownloadReason.Checking`
  );
  assert.equal(
    downloadBlock({ ...ready, planFailed: true }).key,
    `${PUBLISH_KEY}.DownloadReason.PlanFailed`
  );
  assert.equal(
    downloadBlock({ ...ready, selectedCount: 0, problemCount: 2 }).key,
    `${PUBLISH_KEY}.DownloadReason.SelectSystem`
  );
  assert.deepEqual(downloadBlock({ ...ready, problemCount: 2, fieldErrorCount: 1 }), {
    key: `${PUBLISH_KEY}.DownloadReason.ProblemsOther`,
    data: { count: 2 },
  });
  assert.equal(
    downloadBlock({ ...ready, fieldErrorCount: 1 }).key,
    `${PUBLISH_KEY}.DownloadReason.FixFields`
  );
});

test('class chips hide zero counts and keep class order', () => {
  const chips = classChips(planned, t);
  assert.deepEqual(
    chips.map(({ cls, tone, count }) => [cls, tone, count]),
    [
      ['packaged', 'neutral', 4],
      ['sourceWorldOnly', 'warning', 1],
      ['unresolved', 'danger', 1],
    ]
  );
  assert.equal(chips[1].label, t(`${PUBLISH_KEY}.Summary.Class.sourceWorldOnlyOne`, { count: 1 }));
});

test('each system with findings is a well, blockers first, warnings grouped by kind', () => {
  const [well] = findingWells(planned, t);
  assert.equal(well.id, 'sys-a');
  assert.deepEqual(
    well.rows.map(({ severity, kind, kindTone }) => [severity, kind, kindTone]),
    [
      ['blocker', 'unresolvedItem', 'danger'],
      ['warning', 'assetPath', 'warning'],
      ['warning', 'worldDocument', 'warning'],
    ]
  );
  assert.equal(well.rows[0].owner, 'Ore');
  assert.equal(well.rows[0].reference, 'Item.x');
  assert.equal(well.rows[2].owner, t(`${PUBLISH_KEY}.Owner.Payload`, { path: 'system.macroUuid' }));
});

test('a version not raised names the installed version that will not update', () => {
  const summary = {
    systems: [
      {
        ...planned.systems[0],
        blockers: [],
        warnings: [{ code: 'exportVersionNotRaised', value: '1.0.0', recordedVersion: '1.0.0' }],
      },
    ],
    blockers: [{ code: 'packNameCollision', systemIds: ['a', 'A'] }],
  };
  const [whole, system] = findingWells(summary, t);
  assert.equal(whole.id, '');
  assert.equal(whole.rows[0].reference, 'a, A');
  assert.equal(system.rows[0].owner, t(`${PUBLISH_KEY}.Owner.NotRaised`, { version: '1.0.0' }));
});

test('a system with blockers comes before one with warnings only, so Show problems lands on a blocker', () => {
  const warned = { ...planned.systems[0], systemId: 'sys-w', name: 'Warned', blockers: [] };
  const summary = { systems: [warned, planned.systems[0]], blockers: [] };
  assert.deepEqual(
    findingWells(summary, t).map(({ id }) => id),
    ['sys-a', 'sys-w']
  );
});

test('a repeated plan failure names its attempt, so the live headline changes', () => {
  const base = { planning: false, planFailed: true, selectedCount: 1, problemCount: 0 };
  assert.deepEqual(summaryHeadline(base), { key: `${PUBLISH_KEY}.Summary.PlanFailed` });
  assert.deepEqual(summaryHeadline({ ...base, failedAttempts: 3 }), {
    key: `${PUBLISH_KEY}.Summary.PlanFailedAgain`,
    data: { count: 3 },
  });
});
