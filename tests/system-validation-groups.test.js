import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  KIND_ORDER,
  systemValidationGroups,
  systemValidationSummary,
} from '../src/ui/svelte/apps/manager/systemValidationGroups.js';

import { createKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const text = (_key, fallback) => fallback;
const ITERATIVE = { resolutionMode: 'iterative' };

const issue = (kind, severity, extra = {}) => ({
  kind,
  severity,
  code: 'noScene',
  entityId: `${kind}-1`,
  entityName: `${kind} record`,
  ...extra,
});
const groupsOf = (issues, system = null) =>
  systemValidationGroups({ issues }, { system, text }).groups;
const ids = (groups) => groups.map((group) => group.id);
const clearIds = (groups) =>
  groups.filter((group) => group.rows.every((row) => row.status === 'pass')).map((g) => g.id);

describe('systemValidationGroups', () => {
  it('orders the groups as the page lists its kinds, whatever order the report arrives in', () => {
    const groups = groupsOf([
      issue('salvage', 'warning'),
      issue('recipe', 'critical'),
      issue('counter', 'critical', { kind: 'system', entityKind: 'counter' }),
      issue('system', 'critical', { entityKind: 'system', entityId: null }),
    ]);
    assert.deepEqual(ids(groups), ['system', 'counter', 'recipe', 'salvage']);
    assert.deepEqual(
      ids(groups).filter((id) => KIND_ORDER.includes(id)),
      KIND_ORDER.filter((id) => ids(groups).includes(id))
    );
  });

  it('draws the six library kinds of an iterative system as passing groups when clean', () => {
    const groups = groupsOf([], ITERATIVE);
    assert.deepEqual(clearIds(groups), [
      'system',
      'counter',
      'action',
      'sessions',
      'statusesAndAdjustments',
      'recipe',
    ]);
    assert.equal(groups.length, 6);
  });

  it('leaves the iterative-only kinds, and the gated gathering and salvage kinds, out by default', () => {
    assert.deepEqual(clearIds(groupsOf([])), ['system', 'recipe']);
  });

  it('draws gathering and salvage as passing groups only when their feature is on, in either mode', () => {
    const gathering = { features: { gathering: true } };
    assert.deepEqual(clearIds(groupsOf([], gathering)), [
      'system',
      'recipe',
      'environment',
      'task',
      'event',
    ]);
    assert.deepEqual(clearIds(groupsOf([], { features: { salvage: true } })), [
      'system',
      'recipe',
      'salvage',
    ]);
    assert.ok(clearIds(groupsOf([], { ...ITERATIVE, ...gathering })).includes('event'));
  });

  it('draws an issue of an unknown kind under Other and counts it, only when it has one', () => {
    assert.ok(!ids(groupsOf([])).includes('other'));
    const { groups, counts } = systemValidationGroups(
      { issues: [{ kind: 'weird', severity: 'critical', code: 'x' }] },
      { text }
    );
    assert.equal(ids(groups).at(-1), 'other');
    assert.equal(counts.blocking, 1);
    assert.equal(groups.at(-1).rows[0].status, 'block');
  });

  it('draws an info row as a warning but leaves it out of the tiles', () => {
    const { groups, counts } = systemValidationGroups(
      { issues: [issue('recipe', 'info'), issue('recipe', 'warning')] },
      { text }
    );
    assert.deepEqual(
      groups.find((group) => group.id === 'recipe').rows.map((row) => row.status),
      ['warn', 'warn']
    );
    assert.equal(counts.warnings, 1);
  });

  it('keeps a kind that carries an issue even when the system would not check it', () => {
    const groups = groupsOf([issue('system', 'critical', { entityKind: 'counter' })]);
    assert.ok(ids(groups).includes('counter'));
    assert.ok(!clearIds(groups).includes('counter'));
  });

  it('files a library issue under its entity kind and an unreadable supply under Sessions', () => {
    const groups = groupsOf(
      [
        issue('system', 'critical', { entityKind: 'action' }),
        issue('system', 'critical', { entityKind: 'status' }),
        issue('system', 'critical', {
          code: 'iterativeSessionSupplyInvalid',
          entityKind: 'system',
        }),
      ],
      ITERATIVE
    );
    const rowsOf = (id) => groups.find((group) => group.id === id).rows.length;
    assert.equal(rowsOf('action'), 1);
    assert.equal(rowsOf('statusesAndAdjustments'), 1);
    assert.equal(rowsOf('sessions'), 1);
  });

  it('tallies passing groups, warnings and blocking from the rows it draws', () => {
    const { counts } = systemValidationGroups(
      {
        issues: [
          issue('recipe', 'critical'),
          issue('recipe', 'critical'),
          issue('recipe', 'warning'),
          issue('environment', 'warning'),
        ],
      },
      { system: ITERATIVE, text }
    );
    assert.deepEqual(counts, { passing: 5, warnings: 2, blocking: 2 });
  });

  it('marks a row blocking for critical and warning otherwise, and links only what resolves', () => {
    const recipeGroup = groupsOf(
      [
        issue('recipe', 'critical', { entityId: 'r1' }),
        issue('recipe', 'warning', { entityId: null }),
      ],
      { resolutionMode: 'simple' }
    ).find((group) => group.id === 'recipe');
    const [linked, unlinked] = recipeGroup.rows;
    assert.deepEqual([linked.status, unlinked.status], ['block', 'warn']);
    assert.equal(linked.target, 'recipe');
    assert.ok(!('target' in unlinked), 'a record-less issue offers no View');
  });

  it('answers a row id with the issue behind it', () => {
    const own = issue('recipe', 'critical', { entityId: 'r9' });
    const { groups, issuesByRow } = systemValidationGroups({ issues: [own] }, { text });
    const row = groups.find((group) => group.id === 'recipe').rows[0];
    assert.equal(issuesByRow.get(row.recordId), own);
    assert.ok(row.recordId.startsWith('recipe:'), 'ids are prefixed with their group');
  });
});

describe('systemValidationSummary', () => {
  const system = { name: 'Ironworks' };
  const keyed = createKeyedI18n({ fillSlots: true });
  const keyedText = (key) => keyed.localize(key);
  const OVERVIEW = 'FABRICATE.Admin.Manager.SystemOverview';
  const verdictOf = (name, count, who = system.name) =>
    rendered(`${OVERVIEW}.${name}`, { count, system: who });

  it('words the singular, the unnamed system and the blocksSystem subtitle', () => {
    const one = systemValidationSummary({ passing: 0, warnings: 1, blocking: 0 }, null, keyedText);
    assert.equal(
      one.title,
      verdictOf('VerdictWarningsOne', 1, localized(`${OVERVIEW}.ThisSystem`))
    );
    const soft = systemValidationSummary(
      { passing: 0, warnings: 0, blocking: 2 },
      system,
      keyedText
    );
    const hard = systemValidationSummary(
      { passing: 0, warnings: 0, blocking: 2 },
      system,
      keyedText,
      true
    );
    assert.equal(hard.sub, localized(`${OVERVIEW}.VerdictBlockedSub`));
    assert.equal(soft.sub, localized(`${OVERVIEW}.VerdictBlockedSoftSub`));
  });

  it('reads blocking before warnings before clear, in the system’s name', () => {
    const verdict = (counts) => systemValidationSummary(counts, system, keyedText);
    assert.deepEqual(
      [
        verdict({ passing: 3, warnings: 2, blocking: 1 }),
        verdict({ passing: 3, warnings: 2, blocking: 0 }),
        verdict({ passing: 3, warnings: 0, blocking: 0 }),
      ].map((summary) => [summary.status, summary.title]),
      [
        ['block', verdictOf('VerdictBlockedOne', 1)],
        ['warn', verdictOf('VerdictWarnings', 2)],
        ['pass', verdictOf('VerdictReady', 0)],
      ]
    );
  });
});
