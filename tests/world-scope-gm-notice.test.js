/**
 * The GM notices. The `toast(...)` helper mirrors the composer's join policy, so these tests cover
 * key and data identity, not the separator.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { TOLERATED_WARNINGS } from '../scripts/lib/viewLabCases.js';
import {
  getHighestRegisteredMigrationVersion,
  MigrationRunner,
} from '../src/migration/MigrationRunner.js';
import { buildWorldEssenceMergeRemapNotice } from '../src/systems/remapWorldScopeIdentityFlags.js';
import { ASSISTANT_GM, asLabUser, recordNoticeOutput } from './helpers/bootContractProbes.js';
import { withFabricateLifecycleReplay } from './helpers/extension-composition-harness.js';
import { createKeyedI18n, localized, localizedIn, mentions } from './helpers/localizedCopy.js';
import {
  brokenActor,
  detailLine,
  dispatchMigrationSummary,
  PLAYER,
} from './helpers/migrationPassDriver.js';

import {
  buildWorldEssenceMergeNotice,
  buildWorldScopeEntityNotice,
  buildWorldScopeIdentityRemapNotice,
  describeWorldEssenceMerge,
} from '../src/systems/worldScopeEntityNotice.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const LANG = JSON.parse(readFileSync(resolve(HERE, '..', 'lang', 'en.json'), 'utf8'));
const EMPTY = Object.freeze({ message: '', detail: '' });

/** No localizer, for the compositions whose assertions are about structure and severity. */
const noLocalizer = () => undefined;

const SCOPE = 'FABRICATE.Migration.WorldScopeEntities.';
const MERGE = 'FABRICATE.Migration.WorldEssenceMerge.';
const POINTER_KEY = 'FABRICATE.Migration.ConsoleDetails';
const POINTER = localized(POINTER_KEY);
const scope = (name, data = {}) => localized(`${SCOPE}${name}`, data);
const merge = (name, data = {}) => localized(`${MERGE}${name}`, data);
/** A toast: its clauses, then the console pointer, joined the way the composition joins them. */
const toast = (...clauses) => [...clauses, POINTER].join(' ');
/** A slot-filling localizer over the shipped templates: the toast shows only the slots its template has. */
const filling = createKeyedI18n({ fillSlots: true });
const filled = (key, data) => filling.format(key, data);
const keysOf = (text) => localizedIn(text).map(({ key }) => key);
/** Logged lines with each detail label cut to the migration version it opens with, which is not copy. */
const byVersion = (logged) => logged.map(([level, message, text]) => [level, message, String(text).replace(/^(\d+\.\d+\.\d+)[^\n]*/, '$1')]);

/** `game.i18n.format` over `lang/en.json`, so a composition reads the shipped strings. */
function localizeLang(key, data) {
  const template = key.split('.').reduce((node, segment) => node?.[segment], LANG);
  if (typeof template !== 'string') return undefined;
  return Object.entries(data ?? {}).reduce(
    (text, [token, value]) => text.replaceAll(`{${token}}`, String(value)),
    template
  );
}

/** A report with one of everything, so every clause is reachable from one fixture. */
function fullReport(overrides = {}) {
  return {
    createdEntities: { components: 3, essences: 2, tools: 1 },
    mergedGroups: [
      { entityType: 'components', entityId: 'c1', systemIds: ['sys-a', 'sys-b'] },
      { entityType: 'tools', entityId: 't1', systemIds: ['sys-a', 'sys-b'] },
    ],
    transitiveGroups: [{ entityType: 'components', entityId: 'c1', members: [] }],
    renames: [
      {
        entityType: 'components',
        entityId: 'c1',
        systemId: 'sys-b',
        donorSystemId: 'sys-a',
        oldId: 'c9',
        newId: 'c1',
        changedFields: ['name'],
      },
    ],
    overriddenRecords: 6,
    refusals: [{ systemId: 'sys-c', entityType: 'components', reason: 'outputIdCollision' }],
    flaggedForReview: [{ systemId: 'sys-a', entityType: 'tools', referenceId: 'ghost-tool' }],
    payloadRewriteRepairs: 0,
    ...overrides,
  };
}

/** The same report with every optional list emptied. */
const createdOnly = () =>
  fullReport({ mergedGroups: [], transitiveGroups: [], renames: [], refusals: [], flaggedForReview: [] });

test('the CREATED counts are the numbers the report carries, per entity type', () => {
  // A SUM, which is exactly what a source-text grep cannot pin.
  const { message, detail } = buildWorldScopeEntityNotice(fullReport(), localized);
  const counts = { components: 3, essences: 2, tools: 1 };
  assert.ok(message.includes(scope('Created', counts)));
  assert.ok(detail.includes(scope('CreatedDetail', counts)));
});

test('each optional clause appears only when its list is non-empty, and names its count', () => {
  const full = buildWorldScopeEntityNotice(fullReport(), localized);
  assert.deepEqual(
    full.message,
    toast(
      scope('Created', { components: 3, essences: 2, tools: 1 }),
      scope('Renames', { count: 1 }),
      scope('Refusals', { count: 1 }),
      scope('FlaggedForReview', { count: 1 })
    ),
    'the RENAMES, REFUSALS and FLAGGED clauses are counted in the toast, the rest are not'
  );
  assert.ok(full.detail.includes(scope('Merged', { count: 2 })), 'the MERGED clause is console detail');
  assert.ok(
    full.detail.includes(scope('TransitiveGroups', { count: 1 })),
    'the TRANSITIVE clause is console detail'
  );
  assert.ok(!mentions(full.message, `${SCOPE}TransitiveGroups`), 'neither reaches the toast');
  assert.ok(!mentions(full.message, `${SCOPE}Merged`));

  const bare = buildWorldScopeEntityNotice(createdOnly(), localized);
  assert.deepEqual(keysOf(bare.message), [`${SCOPE}Created`, POINTER_KEY], 'the created clause always appears');
  assert.deepEqual(
    keysOf(bare.detail),
    [`${SCOPE}CreatedDetail`],
    'an empty list contributes NO clause to either channel'
  );
});

test('EVERY rename is named in the detail, with both systems and both ids, and none in the toast', () => {
  const report = fullReport({
    renames: [
      {
        entityType: 'components',
        entityId: 'c1',
        systemId: 'sys-b',
        donorSystemId: 'sys-a',
        oldId: 'c9',
        newId: 'c1',
        changedFields: [],
      },
      {
        entityType: 'tools',
        entityId: 't1',
        systemId: 'sys-c',
        donorSystemId: 'sys-a',
        oldId: 't7',
        newId: 't1',
        changedFields: ['img'],
      },
    ],
  });
  const { message, detail } = buildWorldScopeEntityNotice(report, localized);
  for (const rename of report.renames) {
    assert.ok(detail.includes(rename.oldId), `${rename.oldId} must be named`);
    assert.ok(detail.includes(rename.newId), `${rename.newId} must be named`);
    assert.ok(detail.includes(rename.systemId));
    assert.ok(detail.includes(rename.donorSystemId));
  }
  assert.ok(message.includes(scope('Renames', { count: 2 })));
  assert.ok(!/→|t7|c9/.test(message), 'the uncapped rename list stays out of the toast');
});

test('every refusal is named in the detail with its system and its REASON', () => {
  const { message, detail } = buildWorldScopeEntityNotice(
    fullReport({
      refusals: [
        { systemId: 'sys-c', entityType: 'components', reason: 'outputIdCollision' },
        { systemId: 'sys-d', entityType: 'tools', reason: 'nonDisjointMap' },
      ],
    }),
    localized
  );
  assert.ok(
    detail.includes(
      scope('RefusalsDetail', {
        count: 2,
        refusals: 'sys-c (components: outputIdCollision), sys-d (tools: nonDisjointMap)',
      })
    )
  );
  assert.ok(message.includes(scope('Refusals', { count: 2 })));
  assert.ok(!/outputIdCollision|nonDisjointMap/.test(message));
});

test('SEVERITY is derived: a rename, a refusal or a prune makes it a permanent warning', () => {
  const created = buildWorldScopeEntityNotice(createdOnly(), noLocalizer);
  assert.equal(created.severity, 'info', 'a pass that merely created entities is informational');

  for (const key of ['renames', 'refusals', 'flaggedForReview']) {
    const only = buildWorldScopeEntityNotice(
      { ...createdOnly(), [key]: fullReport()[key] },
      noLocalizer
    );
    assert.equal(only.severity, 'warn', `${key} alone must make the notice a warning`);
  }
});

test('a pass that changed NOTHING produces no message and no detail', () => {
  // A notice that always fires is a notice nobody reads.
  const { message, detail } = buildWorldScopeEntityNotice(
    {
      createdEntities: { components: 0, essences: 0, tools: 0 },
      mergedGroups: [],
      transitiveGroups: [],
      renames: [],
      refusals: [],
      flaggedForReview: [],
    },
    noLocalizer
  );
  assert.deepEqual({ message, detail }, EMPTY);
});

test('the composition is TOTAL: a null or malformed report never throws', () => {
  for (const report of [null, undefined, {}, 'nonsense', { createdEntities: 'nope', renames: 7 }]) {
    assert.doesNotThrow(() => buildWorldScopeEntityNotice(report, noLocalizer));
  }
  assert.doesNotThrow(() =>
    buildWorldScopeEntityNotice(fullReport(), () => {
      throw new Error('a broken localizer');
    })
  );
});

test('a real localizer is USED, and a missing key falls back to the composed sentence', () => {
  const marker = 'LOCALIZED 3/2/1';
  const fallsBack = `${SCOPE}Renames`;
  // The un-localized Renames clause, as the composer itself words it when the localizer is absent.
  const fallbackClause = (() => {
    const only = buildWorldScopeEntityNotice(
      { ...createdOnly(), renames: fullReport().renames },
      (key) => {
        if (key === `${SCOPE}Created`) return marker;
        return key === POINTER_KEY ? POINTER : undefined;
      }
    ).message;
    return only.slice(marker.length, only.length - POINTER.length).trim();
  })();
  const { message } = buildWorldScopeEntityNotice(fullReport(), (key, data) => {
    if (key === `${SCOPE}Created`) return marker;
    return key === fallsBack ? undefined : localized(key, data);
  });
  assert.ok(message.startsWith(`${marker} `));
  const refusals = scope('Refusals', { count: 1 });
  assert.ok(!mentions(message, fallsBack), 'the missing key is not rendered as a token');
  const between = message.slice(marker.length, message.indexOf(refusals)).trim();
  assert.ok(fallbackClause.length > 0, 'the premise');
  assert.equal(between, fallbackClause, 'the un-localized clause still falls back');
  assert.ok(
    buildWorldScopeEntityNotice(fullReport(), noLocalizer).message.includes(fallbackClause),
    'and it is the clause the no-localizer composition produces'
  );
});

test('the shipped Created string is the one the View Lab tolerates as a warning', () => {
  const shipped = LANG.FABRICATE.Migration.WorldScopeEntities.Created;
  assert.ok(
    TOLERATED_WARNINGS.some((pattern) => pattern.test(shipped)),
    'the lang string must match a TOLERATED_WARNINGS pattern'
  );
});

test('the shipped Created toast leads the notice, and the detail keeps its own clause', () => {
  const { message, detail } = buildWorldScopeEntityNotice(fullReport(), localized);
  const counts = { components: 3, essences: 2, tools: 1 };
  assert.ok(message.startsWith(scope('Created', counts)), 'the Created clause opens the toast');
  assert.ok(message.endsWith(POINTER), 'and the console pointer closes it');
  assert.ok(detail.startsWith(scope('CreatedDetail', counts)));
  assert.ok(detail.includes('c9 → c1 (sys-b ← sys-a)'));
});

// The remap notice: its locked-pack and unsafe-systemId counts.

test('the remap notice counts the unsafe systemId skips and the detail names them', () => {
  const { message, detail } = buildWorldScopeIdentityRemapNotice(
    { unsafeSystemIdSkips: ['sys.dotted', 'other.id'], lockedSkips: 4 },
    localized
  );
  const unsafe = { count: 2, systems: 'sys.dotted, other.id' };
  assert.equal(message, toast(scope('UnsafeSystemIds', unsafe), scope('LockedSkips', { count: 4 })));
  assert.equal(
    detail,
    [scope('UnsafeSystemIdsDetail', unsafe), scope('LockedSkips', { count: 4 })].join('\n'),
    'the detail stands on its own'
  );
  // Ids are console detail: the shipped toast template has no slot for them, so none is rendered.
  const shown = buildWorldScopeIdentityRemapNotice(
    { unsafeSystemIdSkips: ['sys.dotted', 'other.id'], lockedSkips: 4 },
    filled
  );
  assert.doesNotMatch(shown.message, /sys\.dotted|other\.id/, 'no id reaches the toast');
  assert.match(shown.detail, /sys\.dotted, other\.id/, 'the detail names them');
});

test('the remap notice is SILENT on a clean pass', () => {
  for (const summary of [
    { unsafeSystemIdSkips: [], lockedSkips: 0 },
    {},
    null,
    { unsafeSystemIdSkips: 'nonsense', lockedSkips: 'nonsense' },
  ]) {
    assert.deepEqual(buildWorldScopeIdentityRemapNotice(summary, noLocalizer), EMPTY);
  }
});

test('each half of the remap notice appears independently of the other', () => {
  const unsafeOnly = buildWorldScopeIdentityRemapNotice(
    { unsafeSystemIdSkips: ['sys.dotted'], lockedSkips: 0 },
    localized
  ).message;
  assert.equal(
    unsafeOnly,
    toast(scope('UnsafeSystemIds', { count: 1, systems: 'sys.dotted' }))
  );

  const lockedOnly = buildWorldScopeIdentityRemapNotice(
    { unsafeSystemIdSkips: [], lockedSkips: 1 },
    localized
  );
  assert.equal(lockedOnly.message, scope('LockedSkips', { count: 1 }), 'and no console pointer');
  assert.equal(lockedOnly.detail, '', 'a toast with nothing more to say points nowhere');
});

test('a failed remap document says INCOMPLETE and names the re-run command in the detail', () => {
  const { message, detail } = buildWorldScopeIdentityRemapNotice({ skippedErrors: 3 }, localized);
  assert.equal(message, toast(scope('SkippedErrors', { count: 3 })));
  assert.equal(detail, scope('SkippedErrorsDetail', { count: 3 }));
});

// The `1.34.0` remap notice — the essence half's GM channel

test('the essence remap notice counts the refused groups and both skips, and the detail names the ids', () => {
  // `partitionSafeEssencePairs` refuses a whole group whose survivor or any loser is not a safe
  // flag-path segment, which leaves the world merged in its settings and un-merged in its actor
  // flags — a reachable state the GM is told about rather than left to find.
  const { message, detail } = buildWorldEssenceMergeRemapNotice(
    {
      unsafeEssenceIdSkips: ['fire.dotted', 'ash id'],
      refusedGroups: 1,
      lockedSkips: 4,
      skippedErrors: 2,
    },
    localized
  );
  const refused = { count: 1, essences: 'fire.dotted, ash id' };
  assert.equal(
    message,
    toast(
      merge('UnsafeEssenceIds', refused),
      merge('RemapLockedSkips', { count: 4 }),
      merge('RemapSkippedErrors', { count: 2 })
    )
  );
  assert.equal(
    detail,
    [
      merge('UnsafeEssenceIdsDetail', refused),
      merge('RemapLockedSkips', { count: 4 }),
      merge('RemapSkippedErrorsDetail', { count: 2 }),
    ].join('\n'),
    'a transient failure withholds the clear and says so'
  );
  const shown = buildWorldEssenceMergeRemapNotice(
    { unsafeEssenceIdSkips: ['fire.dotted', 'ash id'], refusedGroups: 1 },
    filled
  );
  assert.doesNotMatch(shown.message, /fire\.dotted|ash id/, 'no id reaches the toast');
  assert.match(shown.detail, /fire\.dotted, ash id/, 'the detail names them');
});

test('the essence remap notice is SILENT on a clean pass and TOTAL on junk', () => {
  for (const summary of [
    { unsafeEssenceIdSkips: [], refusedGroups: 0, lockedSkips: 0, skippedErrors: 0 },
    {},
    null,
    undefined,
    { unsafeEssenceIdSkips: 'nonsense', refusedGroups: 'nonsense', lockedSkips: 'nonsense' },
  ]) {
    assert.deepEqual(buildWorldEssenceMergeRemapNotice(summary, noLocalizer), EMPTY);
  }
});

test('each clause of the essence remap notice appears independently of the others', () => {
  const clauseOf = (summary) => buildWorldEssenceMergeRemapNotice(summary, localized).message;
  assert.equal(
    clauseOf({ unsafeEssenceIdSkips: ['fire.dotted'], refusedGroups: 1 }),
    toast(merge('UnsafeEssenceIds', { count: 1, essences: 'fire.dotted' }))
  );
  assert.doesNotMatch(
    buildWorldEssenceMergeRemapNotice({ unsafeEssenceIdSkips: ['fire.dotted'], refusedGroups: 1 }, filled)
      .message,
    /fire\.dotted/,
    'the refused group is counted, never named, in the toast'
  );
  assert.equal(clauseOf({ lockedSkips: 1 }), merge('RemapLockedSkips', { count: 1 }));
  assert.equal(clauseOf({ skippedErrors: 1 }), toast(merge('RemapSkippedErrors', { count: 1 })));
});

// The `1.34.0` equivalent-essence merge notice. These assertions hold the toast to readable
// names: no id enumeration, and no `oldId → newId` arrow of the kind the `Renames` clause prints.

/** A merge report with one of everything, in the shape `buildWorldEssenceEquivalence` emits. */
function mergeReport(overrides = {}) {
  return {
    mergedGroups: [
      { survivorId: 'iron', loserIds: ['b1c2d3e4-f5a6'], systemIds: ['sys-a', 'sys-b'] },
    ],
    refusals: [
      {
        survivorId: 'ash',
        loserIds: ['99887766-5544'],
        systemIds: ['sys-c'],
        reason: 'outputIdCollision',
      },
    ],
    declined: [{ essenceId: 'water', sections: ['macro'], reason: 'memberDisagreement' }],
    orphaned: [{ essenceId: 'ghost', name: 'Ghost' }],
    retired: {
      'b1c2d3e4-f5a6': { name: 'Iron', icon: 'icons/iron.webp', systems: ['sys-b'] },
      '99887766-5544': { name: 'Ash', systems: ['sys-c'] },
    },
    ...overrides,
  };
}

test('one merged set reads as one clause plus the console pointer', () => {
  const report = { ...mergeReport(), refusals: [], declined: [] };
  const { message, detail } = buildWorldEssenceMergeNotice(report, localized);
  const merged = { count: 1, names: 'Iron' };
  assert.equal(message, toast(merge('Merged', merged)));
  assert.equal(
    detail,
    [
      merge('MergedDetail', merged),
      merge('ItemOverrideScopeDetail'),
      describeWorldEssenceMerge(report),
    ].join('\n')
  );
});

test('the merge notice names every group BY NAME and never enumerates a retired id', () => {
  const { message, detail } = buildWorldEssenceMergeNotice(mergeReport(), localized);
  assert.equal(
    message,
    toast(
      merge('Merged', { count: 1, names: 'Iron' }),
      merge('Refusals', { count: 1, refusals: 'Ash' }),
      merge('Declined', { count: 1, essences: 'water' })
    ),
    'the tombstone carries the readable name'
  );
  assert.ok(detail.includes(merge('RefusalsDetail', { count: 1, refusals: 'Ash (outputIdCollision)' })));
  assert.ok(detail.includes(merge('DeclinedDetail', { count: 1, essences: 'water (macro)' })));
  // The equivalence key case-folds the name, so a readable name always exists and a raw UUID
  // never reaches the toast as the only thing a GM gets.
  assert.doesNotMatch(message, /b1c2d3e4-f5a6|99887766-5544/, 'no id pair reaches the toast');
  assert.doesNotMatch(message, /outputIdCollision/);
  assert.doesNotMatch(
    message,
    /→/,
    "and no `oldId → newId` arrow, which is the Renames clause's shape"
  );
});

test('the notice is SILENT when nothing merged, was refused or was declined', () => {
  assert.deepEqual(buildWorldEssenceMergeNotice(null, noLocalizer), EMPTY);
  assert.deepEqual(buildWorldEssenceMergeNotice({}, noLocalizer), EMPTY);
  assert.deepEqual(
    buildWorldEssenceMergeNotice({ mergedGroups: [], refusals: [], declined: [] }, noLocalizer),
    EMPTY
  );
  assert.deepEqual(
    buildWorldEssenceMergeNotice({ orphaned: [{ essenceId: 'ghost' }] }, noLocalizer),
    EMPTY,
    'an ORPHAN changed nothing: a world essence with no live member is left exactly as it is'
  );
});

test('each clause appears independently of the others', () => {
  const only = (key, value) =>
    buildWorldEssenceMergeNotice(
      { ...mergeReport(), mergedGroups: [], refusals: [], declined: [], [key]: value },
      localized
    );
  const mergedOnly = only('mergedGroups', mergeReport().mergedGroups).message;
  assert.equal(mergedOnly, toast(merge('Merged', { count: 1, names: 'Iron' })));
  const refusedOnly = only('refusals', mergeReport().refusals);
  assert.equal(refusedOnly.message, toast(merge('Refusals', { count: 1, refusals: 'Ash' })));
  assert.ok(
    refusedOnly.detail.includes(
      merge('RefusalsDetail', { count: 1, refusals: 'Ash (outputIdCollision)' })
    ),
    'the remedy is console detail'
  );
  const declinedOnly = only('declined', mergeReport().declined).message;
  assert.equal(declinedOnly, toast(merge('Declined', { count: 1, essences: 'water' })));
});

test('the detail DISCLOSES that the item-override remap reaches owned actor items only', () => {
  // A world Item, a compendium Item and an unlinked synthetic token actor are never walked, so
  // their `flags.fabricate.essences` override stays stale permanently; only the GM can find those
  // documents, so the console detail the toast points at states the scope rather than implying it.
  const merged = buildWorldEssenceMergeNotice(mergeReport(), localized);
  const scopeKey = `${MERGE}ItemOverrideScopeDetail`;
  assert.ok(merged.detail.includes(merge('ItemOverrideScopeDetail')));
  assert.ok(!mentions(merged.message, scopeKey), 'the scope bound is not toast copy');
  // Only a merge retires an id, so a refusal-only pass has no stale override to disclose.
  const refusedOnly = buildWorldEssenceMergeNotice(
    { ...mergeReport(), mergedGroups: [] },
    localized
  );
  assert.ok(!mentions(refusedOnly.detail, scopeKey));
});

test('the toast CAPS its enumeration and the console keeps every name and id', () => {
  const many = Array.from({ length: 8 }, (unused, index) => ({
    survivorId: `survivor-${index}`,
    loserIds: [`loser-${index}`],
    systemIds: ['sys-a'],
    name: `Essence ${index}`,
  }));
  const { message, detail } = buildWorldEssenceMergeNotice({ mergedGroups: many }, localized);
  const names = (count) =>
    Array.from({ length: count }, (unused, index) => `Essence ${index}`).join(', ');
  assert.equal(
    message,
    toast(
      merge('Merged', {
        count: 8,
        names: `${names(5)} ${merge('Overflow', { count: 3 })}`,
      })
    ),
    'capped at the first 5, while the COUNT in the sentence stays exact'
  );
  assert.ok(
    detail.includes(merge('MergedDetail', { count: 8, names: names(8) })),
    'the detail names every group'
  );
  // Each `; `-joined enumeration entry as the ids it carries, in the order it states them.
  const idsIn = (text, ids) => text.split('; ').map((entry) => ids.filter((id) => entry.includes(id)).sort((a, b) => entry.indexOf(a) - entry.indexOf(b)));
  assert.deepEqual(idsIn(detail.split('\n').at(-1), ['survivor-7', 'loser-7']).at(-1), ['loser-7', 'survivor-7'], 'and ends with every id');
  const IDS = ['b1c2d3e4-f5a6', 'iron', 'sys-a', 'sys-b', '99887766-5544', 'ash', 'outputIdCollision', 'water', 'macro', 'ghost'];
  assert.deepEqual(idsIn(describeWorldEssenceMerge(mergeReport()), IDS), [IDS.slice(0, 4), IDS.slice(4, 7), IDS.slice(7, 9), ['ghost']]);
  assert.equal(describeWorldEssenceMerge(null), '');
});

test('the entry name wins, and a MALFORMED report still degrades readably', () => {
  // `buildWorldEssenceEquivalence` carries a `name` on every merged, refused and declined entry,
  // so the rest of the chain is a guard, not a path: the report arrives on a transient field no
  // schema validates, and a malformed one must still read as a sentence, not `undefined`.
  const { message } = buildWorldEssenceMergeNotice(
    { mergedGroups: [{ survivorId: 'nameless', loserIds: ['gone'] }] },
    localized
  );
  assert.equal(message, toast(merge('Merged', { count: 1, names: 'nameless' })));
  assert.doesNotMatch(message, /undefined/);
  const preferred = buildWorldEssenceMergeNotice(
    {
      mergedGroups: [{ survivorId: 'iron', loserIds: ['x'], name: 'From the entry' }],
      retired: { x: { name: 'From the tombstone' } },
    },
    localized
  ).message;
  assert.ok(preferred.includes('From the entry'), "the producer's own `name` is what the GM reads");
  assert.ok(!preferred.includes('From the tombstone'));
});

test('the shipped report shape — a `name` on every entry — needs no fallback at all', () => {
  // `buildWorldEssenceEquivalence` carries an absence-preserving `name` on each of the three entry
  // types, so a regression that dropped it from the producer surfaces here as a wall of UUIDs.
  const { message, detail } = buildWorldEssenceMergeNotice(
    {
      mergedGroups: [{ survivorId: 'd3adb33f-1111', loserIds: ['c0ffee-2222'], name: 'Iron' }],
      refusals: [
        {
          survivorId: 'feedface-3333',
          loserIds: ['badc0de-4444'],
          name: 'Ash',
          reason: 'outputIdCollision',
        },
      ],
      declined: [{ essenceId: 'deadbeef-5555', name: 'Water', sections: ['macro'] }],
    },
    localized
  );
  assert.equal(
    message,
    toast(
      merge('Merged', { count: 1, names: 'Iron' }),
      merge('Refusals', { count: 1, refusals: 'Ash' }),
      merge('Declined', { count: 1, essences: 'Water' })
    )
  );
  assert.ok(detail.includes(merge('RefusalsDetail', { count: 1, refusals: 'Ash (outputIdCollision)' })));
  assert.ok(detail.includes(merge('DeclinedDetail', { count: 1, essences: 'Water (macro)' })));
  assert.doesNotMatch(
    message,
    /[0-9a-f]{6,}-\d{4}/,
    'not one id reaches the toast when the producer supplies every name'
  );
});

test('the 1.34.0 and 1.30.0 remap fallbacks and their lang/en.json strings compose the SAME notices', () => {
  // Existence is not agreement: the key-exists guards stayed green while an inline English fallback
  // kept a sentence `lang/en.json` had already been corrected away from.
  const many = Array.from({ length: 7 }, (unused, index) => ({
    survivorId: `s-${index}`,
    loserIds: [`l-${index}`],
    name: `Essence ${index}`,
    reason: 'outputIdCollision',
    sections: ['macro'],
  }));
  for (const report of [mergeReport(), { mergedGroups: many, refusals: many, declined: many }]) {
    assert.deepEqual(
      buildWorldEssenceMergeNotice(report, noLocalizer),
      buildWorldEssenceMergeNotice(report, localizeLang)
    );
  }
  const summary = { unsafeEssenceIdSkips: ['a.b'], refusedGroups: 1, lockedSkips: 2, skippedErrors: 3 };
  assert.deepEqual(
    buildWorldEssenceMergeRemapNotice(summary, noLocalizer),
    buildWorldEssenceMergeRemapNotice(summary, localizeLang)
  );
  // Not `buildWorldScopeEntityNotice`: its Created fallback differs from lang on purpose, for the
  // View Lab anchor `tests/view-lab-world-migration.test.js` guards.
  const remapSummary = { unsafeSystemIdSkips: ['a.b'], lockedSkips: 2, skippedErrors: 3 };
  assert.deepEqual(
    buildWorldScopeIdentityRemapNotice(remapSummary, noLocalizer),
    buildWorldScopeIdentityRemapNotice(remapSummary, localizeLang)
  );
});

test('the shipped English strings carry the same substitutions the fallbacks do', () => {
  // `localizeWith` refuses a missing key but never an incomplete one, so a localized string that
  // drops a placeholder renders worse than the fallback, with nothing else to catch it.
  const block = LANG.FABRICATE.Migration.WorldEssenceMerge;
  for (const [key, placeholders] of [
    ['Merged', ['{count}', '{names}']],
    ['MergedDetail', ['{count}', '{names}']],
    ['Refusals', ['{count}', '{refusals}']],
    ['RefusalsDetail', ['{count}', '{refusals}']],
    ['Declined', ['{count}', '{essences}']],
    ['DeclinedDetail', ['{count}', '{essences}']],
    ['Overflow', ['{count}']],
    ['UnsafeEssenceIds', ['{count}']],
    ['UnsafeEssenceIdsDetail', ['{count}', '{essences}']],
    ['RemapLockedSkips', ['{count}']],
    ['RemapSkippedErrors', ['{count}']],
    ['RemapSkippedErrorsDetail', ['{count}']],
  ]) {
    for (const placeholder of placeholders) {
      assert.ok(block[key].includes(placeholder), `${key} must interpolate ${placeholder}`);
    }
  }
  assert.doesNotMatch(
    block.ItemOverrideScopeDetail,
    /\{/,
    'the scope disclosure interpolates nothing'
  );
});

// Every key a notice REQUESTS, recorded as the four builders compose over reports that reach each
// clause, so a key the module spells but never asks for is not counted.

test('every localization key the four notices request exists in lang/en.json', () => {
  const requested = new Set();
  const recording = (key) => {
    requested.add(key);
    return undefined;
  };
  const overflowing = Array.from({ length: 7 }, (unused, index) => ({
    survivorId: `s-${index}`,
    loserIds: [`l-${index}`],
    name: `Essence ${index}`,
    reason: 'outputIdCollision',
    sections: ['macro'],
  }));
  const incomplete = {
    unsafeSystemIdSkips: ['a.b'],
    unsafeEssenceIdSkips: ['a.b'],
    refusedGroups: 1,
    lockedSkips: 2,
    skippedErrors: 3,
  };
  buildWorldScopeEntityNotice(fullReport(), recording);
  buildWorldEssenceMergeNotice(mergeReport(), recording);
  buildWorldEssenceMergeNotice(
    { mergedGroups: overflowing, refusals: overflowing, declined: overflowing },
    recording
  );
  buildWorldScopeIdentityRemapNotice(incomplete, recording);
  buildWorldEssenceMergeRemapNotice(incomplete, recording);

  const within = (namespace) => [...requested].filter((key) => key.startsWith(namespace));
  assert.ok(within('FABRICATE.Migration.WorldScopeEntities.').length >= 15, 'the premise');
  assert.ok(within('FABRICATE.Migration.WorldEssenceMerge.').length >= 13, 'the premise');
  for (const key of requested) {
    assert.equal(typeof localizeLang(key), 'string', `${key} must exist in lang/en.json`);
  }
});

// The startup pass that DISPATCHES the migration notices. An omitted dispatch fails SILENT — each
// consumer is guarded on a report that is `null` unless its migration ran — so it is driven.

test('the 1.30.0 world-scope notice takes the channel its composed severity selects', async () => {
  for (const [report, channel, options] of [
    [fullReport(), 'warn', { permanent: true }],
    [createdOnly(), 'info', undefined],
  ]) {
    const notice = buildWorldScopeEntityNotice(report, noLocalizer);
    const { posted, logged } = await dispatchMigrationSummary({ worldScopeEntityReport: report });
    assert.deepEqual(posted, [[channel, notice.message, options]], `a ${notice.severity} notice`);
    const detail = notice.detail ? [detailLine('1.30.0', notice.detail)] : [];
    assert.deepEqual(byVersion(logged), detail, 'the names the toast only counts reach the console, under a 1.30.0 label');
  }
});

test('the 1.34.0 merge notice is ALWAYS a permanent warning, off a key the runner emits', async () => {
  const notice = buildWorldEssenceMergeNotice(mergeReport(), noLocalizer);
  const { posted, logged } = await dispatchMigrationSummary({
    worldEssenceMergeReport: mergeReport(),
  });
  assert.deepEqual(posted, [['warn', notice.message, { permanent: true }]]);
  assert.deepEqual(
    byVersion(logged),
    [detailLine('1.34.0', notice.detail)],
    'one info line through the helper the release build keeps, and no bare console statement'
  );

  // The key the pass reads is one the real runner emits, so the notice cannot be dead code.
  const store = new Map([['migrationVersion', getHighestRegisteredMigrationVersion()]]);
  const summary = await new MigrationRunner({
    getSetting: (key) => store.get(key),
    setSetting: async (key, value) => store.set(key, value),
  }).run();
  assert.ok(Object.hasOwn(summary, 'worldEssenceMergeReport'), Object.keys(summary).join(', '));
});

test('the migration notices reach the active GM alone', async () => {
  const summary = { worldScopeEntityReport: fullReport(), worldEssenceMergeReport: mergeReport() };
  assert.equal((await dispatchMigrationSummary(summary)).posted.length, 2, 'the premise');
  for (const user of [ASSISTANT_GM, PLAYER]) {
    const { posted, logged } = await dispatchMigrationSummary(summary, user);
    assert.deepEqual([posted, logged], [[], []], `${user.id} is told nothing`);
  }
});

// The two remap repairs `src/main.js` declares, reached through the module entry's own install.

test('both remap repairs post their notice to a GM, permanent, with the detail logged', { timeout: 300000 }, async () => {
  await withFabricateLifecycleReplay(async ({ loadModule }) => {
    const migrations = await loadModule('/src/bootstrap/migrations.js');
    const game = globalThis.game;
    const labLocalize = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
    const player = game.users.get('user-lab-player');
    // A bare run-container read that throws is one document the identity remap cannot update.
    const actors = game.actors;
    game.actors = [brokenActor()];
    const repairs = [
      [
        'applyWorldScopeIdentityFlagRemap',
        { 'sys-a': { components: { a: 'b' } } },
        '1.30.0',
        buildWorldScopeIdentityRemapNotice,
      ],
      [
        'applyWorldEssenceMergeFlagRemap',
        { systems: { 'sys-a': { essences: { 'fire.dotted': 'fire' } } } },
        '1.34.0',
        buildWorldEssenceMergeRemapNotice,
      ],
    ];
    try {
      for (const [repair, map, label, compose] of repairs) {
        const run = (user) =>
          recordNoticeOutput(() => asLabUser(user, () => migrations[repair](map)));
        const posted = await run(game.user);
        const notice = compose(posted.result, labLocalize);
        assert.ok(notice.message, `the premise: ${repair} reports something the GM must act on`);
        assert.deepEqual(posted.posted, [['warn', notice.message, { permanent: true }]]);
        assert.deepEqual(
          byVersion(posted.logged.filter(([level]) => level === 'info')),
          [detailLine(label, notice.detail)]
        );
        assert.deepEqual((await run(player)).posted, [], `${repair} tells a player nothing`);
      }
    } finally {
      game.actors = actors;
    }
  });
});
