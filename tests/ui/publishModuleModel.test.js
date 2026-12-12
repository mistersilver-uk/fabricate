/** The Publish modal's view model: prefill, selection, row and summary projections, Download's reason. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  PUBLISH_KEY,
  classChips,
  downloadBlock,
  fieldsForModuleId,
  findingTableRows,
  footerStatus,
  initialModuleFields,
  initialSelection,
  latestPublication,
  mergePlannedRows,
  moduleFieldErrors,
  pageOf,
  publishedUrl,
  referencesCount,
  splitAtSlot,
  summaryHeadline,
  systemRows,
  versionHints,
  warningCount,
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

test('the project URL is checked only while it is ticked, and a ticked blank one is required', () => {
  const fields = { id: 'mod', title: 'T', version: '1.0.0', authors: '', url: 'not-a-url' };
  const context = { gameSystemId: 'dnd5e', installedPackageIds: [], records: {} };
  assert.deepEqual(moduleFieldErrors(fields, { ...context, urlEnabled: false }), {});
  assert.deepEqual(moduleFieldErrors({ ...fields, url: ' ' }, { ...context, urlEnabled: true }), {
    url: { code: 'urlRequired' },
  });
  assert.deepEqual(moduleFieldErrors({ ...fields, url: '' }, context), {}, 'untyped is off');
  assert.equal(publishedUrl(fields, false), '');
  assert.equal(publishedUrl(fields, true), fields.url);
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

test('an unselected row shows no counts, even when an earlier plan counted it', () => {
  const cache = mergePlannedRows({}, planned);
  const [row] = systemRows([{ id: 'sys-a', name: 'Alpha' }], {
    selected: [],
    versions: {},
    planned: cache,
  });
  assert.equal(row.counts, null);
  assert.deepEqual(row.suggestion, { version: '1.0.1', reason: 'changed' });
});

test('a typed version that differs from the suggestion offers to restore it', () => {
  const row = {
    selected: true,
    version: '2.0.0',
    suggestion: { version: '1.0.1', reason: 'changed' },
    lastPublished: '1.0.0',
  };
  assert.deepEqual(versionHints(row), {
    restore: '1.0.1',
    reason: null,
    last: { key: 'Systems.Last', version: '1.0.0' },
  });
  assert.deepEqual(versionHints({ ...row, version: '1.0.1' }), {
    restore: '',
    reason: { reason: 'changed', tone: 'accent' },
    last: { key: 'Systems.From', version: '1.0.0' },
  });
  assert.equal(
    versionHints({ ...row, selected: false }).restore,
    '',
    'an unselected row offers none'
  );
  assert.equal(versionHints({ ...row, selected: false }).reason.tone, 'subtle');
});

test('each reason takes its tone, and only a recorded system names its last version', () => {
  const hint = (reason, lastPublished) =>
    versionHints({
      selected: true,
      version: '1.0.0',
      suggestion: { version: '1.0.0', reason },
      lastPublished,
    });
  assert.deepEqual(hint('new', ''), {
    restore: '',
    reason: { reason: 'new', tone: 'info' },
    last: null,
  });
  assert.deepEqual(hint('unchanged', '1.0.0').reason.tone, 'subtle');
  assert.deepEqual(hint('unchanged', '1.0.0').last, { key: 'Systems.As', version: '1.0.0' });
  assert.deepEqual(versionHints({ selected: true, version: '', suggestion: null }), {
    restore: '',
    reason: null,
    last: null,
  });
});

test('a table opens on the page that holds a row', () => {
  const ids = Array.from({ length: 20 }, (_, index) => `sys-${index}`);
  assert.equal(pageOf(ids, 'sys-0', 8), 0);
  assert.equal(pageOf(ids, 'sys-8', 8), 1);
  assert.equal(pageOf(ids, 'sys-19', 16), 1);
  assert.equal(pageOf(ids, 'gone', 8), 0);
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

test('reference rows: blockers first in system order, then warnings grouped by kind', () => {
  const rows = findingTableRows(planned, t);
  assert.deepEqual(
    rows.map(({ severity, kind, kindTone }) => [severity, kind, kindTone]),
    [
      ['blocker', 'unresolvedItem', 'danger'],
      ['warning', 'assetPath', 'warning'],
      ['warning', 'worldDocument', 'warning'],
    ]
  );
  assert.equal(rows[0].owner, 'Ore');
  assert.equal(rows[0].context, 'Alpha');
  assert.equal(rows[0].reference, 'Item.x');
  assert.deepEqual(rows[0].data, { 'data-publish-finding-system': 'sys-a' });
  assert.equal(rows[2].owner, t(`${PUBLISH_KEY}.Owner.Payload`, { path: 'system.macroUuid' }));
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
  const [whole, system] = findingTableRows(summary, t);
  assert.equal(whole.owner, t(`${PUBLISH_KEY}.Summary.WholePublication`, undefined));
  assert.equal(whole.context, '', 'a finding owned by its context names it once');
  assert.deepEqual(whole.data, { 'data-publish-finding-system': '' });
  assert.equal(whole.reference, 'a, A');
  assert.equal(system.owner, t(`${PUBLISH_KEY}.Owner.NotRaised`, { version: '1.0.0' }));
});

test('one reference of one kind in one system is one row, its owners joined', () => {
  const ref = (code, documentName, uuid = 'Item.x') => ({
    code,
    uuid,
    source: 'document',
    documentName,
  });
  const other = {
    ...planned.systems[0],
    systemId: 'sys-b',
    name: 'Beta',
    blockers: [ref('unresolvedItem', 'Gem')],
    warnings: [],
  };
  const summary = {
    systems: [
      {
        ...planned.systems[0],
        blockers: [
          ref('unresolvedItem', 'Ore'),
          ref('unresolvedItem', 'Ash'),
          ref('unresolvedItem', 'Ore'),
        ],
        warnings: [ref('worldDocument', 'Ore')],
      },
      other,
    ],
    blockers: [],
  };
  const rows = findingTableRows(summary, t, (owners) => owners.join(' + '));
  assert.deepEqual(
    rows.map(({ kind, owner, context }) => [kind, owner, context]),
    [
      ['unresolvedItem', 'Ore + Ash', 'Alpha'],
      ['unresolvedItem', 'Gem', 'Beta'],
      ['worldDocument', 'Ore', 'Alpha'],
    ],
    'another system and another code stay their own rows'
  );
  assert.equal(new Set(rows.map(({ key }) => key)).size, rows.length, 'keys are unique');
});

test('a system-level finding shows its owner once, with no context line', () => {
  const summary = {
    systems: [
      {
        ...planned.systems[0],
        blockers: [{ code: 'packNameCollision', value: 'x' }],
        warnings: [],
      },
    ],
    blockers: [],
  };
  const [row] = findingTableRows(summary, t);
  assert.deepEqual([row.owner, row.context], ['Alpha', '']);
});

test('the References caption leaves out a part that counts none', () => {
  const key = (suffix) => `${PUBLISH_KEY}.References.${suffix}`;
  assert.equal(
    referencesCount({ problems: 2, warnings: 1 }, t),
    t(key('Count'), {
      problems: t(key('ProblemsOther'), { count: 2 }),
      warnings: t(key('WarningsOne'), { count: 1 }),
    })
  );
  assert.equal(
    referencesCount({ problems: 1, warnings: 0 }, t),
    t(key('ProblemsOne'), { count: 1 })
  );
  assert.equal(
    referencesCount({ problems: 0, warnings: 3 }, t),
    t(key('WarningsOther'), { count: 3 })
  );
});

test('a ready plan with warnings counts them in a second sentence', () => {
  const base = { planning: false, planFailed: false, selectedCount: 2, problemCount: 0 };
  assert.deepEqual(summaryHeadline(base), {
    key: `${PUBLISH_KEY}.Summary.ReadyOther`,
    data: { count: 2 },
  });
  assert.deepEqual(summaryHeadline({ ...base, warningCount: 1 }).warnings, {
    key: `${PUBLISH_KEY}.Summary.ReadyWarningsOne`,
    data: { count: 1 },
  });
  assert.equal(summaryHeadline({ ...base, problemCount: 1, warningCount: 3 }).warnings, undefined);
  assert.equal(warningCount(planned), 2);
  assert.equal(warningCount(null), 0);
});

test('the footer status: building, the saved file, a reason, or nothing beside the blocked notice', () => {
  const block = { key: `${PUBLISH_KEY}.DownloadReason.FixFields` };
  assert.deepEqual(footerStatus({ building: true, block }), { kind: 'building', tone: '' });
  assert.deepEqual(footerStatus({ block: null }), { kind: 'saves', tone: '' });
  assert.deepEqual(footerStatus({ block, blocked: true }), { kind: '', tone: '' });
  assert.deepEqual(footerStatus({ block }), {
    kind: 'reason',
    tone: '',
    key: block.key,
    data: undefined,
  });
  assert.equal(footerStatus({ block, planFailed: true }).tone, 'danger');
});

test('a template splits around its slot', () => {
  assert.deepEqual(splitAtSlot('a {file} b', 'file'), ['a ', ' b']);
  assert.deepEqual(splitAtSlot('no slot', 'file'), ['no slot', '']);
});

test('a repeated plan failure names its attempt, so the live headline changes', () => {
  const base = { planning: false, planFailed: true, selectedCount: 1, problemCount: 0 };
  assert.deepEqual(summaryHeadline(base), { key: `${PUBLISH_KEY}.Summary.PlanFailed` });
  assert.deepEqual(summaryHeadline({ ...base, failedAttempts: 3 }), {
    key: `${PUBLISH_KEY}.Summary.PlanFailedAgain`,
    data: { count: 3 },
  });
});
