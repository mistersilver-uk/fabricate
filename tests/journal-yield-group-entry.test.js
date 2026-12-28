/**
 * A choice group read as one Journal yield entry: its caption, its glyph and its members' names,
 * joined and each on its own without an amount, at the chance its row was drawn at, with no
 * amount of its own.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { yieldEntry } from '../src/ui/presenters/journalYieldRows.js';
import { GROUP_GLYPH } from '../src/ui/presenters/resultOutputRows.js';
import { producedPreviewRows } from '../src/ui/svelte/apps/journal/runDetailPresentation.js';

const NAMES = { herb: 'Herb', ash: 'Ash' };
const GROUP = Object.freeze({
  id: 'cg',
  awardStrategy: 'anyOne',
  alternatives: [
    { id: 'm1', kind: 'component', componentId: 'herb', quantity: 1 },
    { id: 'm2', kind: 'component', componentId: 'ash', quantity: 2 },
  ],
});

/** A read whose mapped row names each member's component, and that veils nothing. */
const readOf = (result) => ({
  veiled: () => false,
  localize: (key) => key,
  mapped: () => ({ name: NAMES[result.componentId] ?? '' }),
  units: () => [],
  memberRead: readOf,
});

test('a choice group is one entry at its chance, naming its members with no amount', () => {
  const entry = yieldEntry(GROUP, 0, 40, readOf(GROUP));
  assert.equal(entry.kind, 'group');
  assert.equal(entry.id, 'cg');
  assert.equal(entry.icon, GROUP_GLYPH);
  assert.equal(entry.chance, 40);
  assert.equal(entry.detail, 'Herb · Ash');
  assert.deepEqual(entry.members, [{ name: 'Herb' }, { name: 'Ash' }], 'each named, no amount');
  assert.equal('qty' in entry, false, 'a group has no amount of its own');
  assert.equal(typeof entry.name === 'string' && entry.name !== '', true, 'its caption');
});

test("a stage's direct output lists a group of one as its member, with no amount", () => {
  // Break: name the row by its caption, which says to choose and names nothing.
  const entry = yieldEntry(
    { ...GROUP, alternatives: GROUP.alternatives.slice(0, 1) },
    0,
    1,
    readOf({})
  );
  const [row] = producedPreviewRows([entry], (key) => key);
  assert.deepEqual([row.name, row.quantityText, row.groupCaption], ['Herb', null, undefined]);
});
