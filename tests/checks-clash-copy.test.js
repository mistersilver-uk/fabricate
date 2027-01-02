/**
 * The words of the Checks "Changed elsewhere" Notice and leave prompt (#3847), read through a
 * localizer that answers each key with the data it was given, so no sentence is asserted.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  checksClashLeaveContent,
  checksClashNotice,
} from '../src/ui/svelte/apps/manager/checks/checksClashCopy.js';

import { localized } from './helpers/localizedCopy.js';

const K = 'FABRICATE.Admin.Manager.Checks.Clash.';
/** A localizer that answers `key` and its data, so a test reads which words were chosen. */
const say = (key, _fallback, data = null) => (data ? `${key}${JSON.stringify(data)}` : key);
const parse = (text) => {
  const at = text.indexOf('{');
  return at === -1
    ? { key: text, data: null }
    : { key: text.slice(0, at), data: JSON.parse(text.slice(at)) };
};

const dc = { activity: 'salvage', slot: 'salvageSimple', key: 'dc', stored: 15, draft: 14 };

test('one held difficulty names its check, setting and section, and both values', () => {
  const notice = checksClashNotice({ entries: [dc], partial: false }, say);

  const title = parse(notice.title);
  assert.equal(title.key, `${K}Title`);
  assert.deepEqual(title.data, {
    check: 'FABRICATE.Admin.Manager.Checks.Salvage.PageTitle',
    field: `${K}Fields.Dc`,
  });
  const detail = parse(notice.detail);
  assert.equal(detail.key, `${K}DetailValues`);
  assert.deepEqual(detail.data, {
    tab: 'FABRICATE.Admin.Manager.Checks.Sections.Roll',
    stored: `${K}DcValue{"value":15}`,
    draft: `${K}DcValue{"value":14}`,
  });
  assert.deepEqual(notice.rows, []);
  assert.equal(notice.useTheirs.label, `${K}UseTheirs`);
  assert.deepEqual(parse(notice.useTheirs.ariaLabel).data, { field: `${K}Fields.Dc` });
  assert.equal(notice.keepMine.label, `${K}KeepMine`);
});

test('after a partial save the detail leads with the other changes saved', () => {
  // Break: drop `partial` from the words, and a partial save reads as a full one.
  const notice = checksClashNotice({ entries: [dc], partial: true }, say);
  assert.ok(notice.detail.startsWith(`${K}OthersSaved `), notice.detail);
});

test('a held list says Keep mine replaces the saved list, and counts each side', () => {
  const triggers = {
    activity: 'gathering',
    slot: 'gatheringSimple',
    key: 'checkBreakage',
    stored: { triggers: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
    draft: { triggers: [{ id: 'a' }] },
  };
  const detail = parse(checksClashNotice({ entries: [triggers], partial: false }, say).detail);
  assert.equal(detail.key, `${K}DetailList`);
  assert.equal(detail.data.stored, `${K}Count.Triggers{"count":3}`);
  assert.equal(detail.data.draft, `${K}Count.TriggersOne`);
});

test('a setting with no readable value is named by its section alone', () => {
  const advantage = { ...dc, key: 'advantage', stored: { mode: 'x' }, draft: { mode: 'y' } };
  const detail = parse(checksClashNotice({ entries: [advantage], partial: false }, say).detail);
  assert.equal(detail.key, `${K}Detail`);
});

test('several held settings share one title, one choice and a row each', () => {
  const formula = {
    ...dc,
    activity: 'crafting',
    slot: 'checkSimple',
    key: 'rollFormula',
    stored: '',
    draft: '2d10',
  };
  const notice = checksClashNotice({ entries: [dc, formula], partial: false }, say);
  assert.deepEqual(parse(notice.title), { key: `${K}TitleMany`, data: { count: 2 } });
  assert.deepEqual(
    notice.rows.map((row) => parse(row).key),
    [`${K}RowValues`, `${K}RowValues`]
  );
  assert.equal(parse(notice.rows[1]).data.stored, `${K}NoFormula`);
  assert.deepEqual(parse(notice.useTheirs.ariaLabel).data, {
    field: `${K}TheseSettings{"count":2}`,
  });
});

test('the leave prompt names the held setting, and counts several', () => {
  const one = parse(
    checksClashLeaveContent({ activities: ['Salvage'], clash: { entries: [dc] } }, say)
  );
  assert.deepEqual(one, {
    key: `${K}LeaveContent`,
    data: { activities: 'Salvage', field: `${K}Fields.Dc` },
  });
  const many = parse(
    checksClashLeaveContent({ activities: ['Salvage'], clash: { entries: [dc, dc] } }, say)
  );
  assert.deepEqual(many, {
    key: `${K}LeaveContentMany`,
    data: { activities: 'Salvage', count: 2 },
  });
});

test('every key the words read is in en.json', () => {
  // `localized` throws for a key en.json lacks, so each sentence and value the copy asks for exists.
  const present = (key, _fallback, data = null) => `${localized(key)}${JSON.stringify(data)}`;
  const lists = ['tiers', 'relativeOutcomes', 'checkBreakage'].map((key) => ({
    ...dc,
    slot: key === 'tiers' ? 'gatheringRouted' : 'gatheringSimple',
    key,
    stored: [1, 2],
    draft: [1],
  }));
  const values = ['rollFormula', 'name', 'advantage', 'offerSituationalBonus', 'failureBelow'].map(
    (key) => ({ ...dc, key, stored: 'a', draft: 'b' })
  );
  for (const entries of [
    [dc],
    [dc, dc],
    ...lists.map((entry) => [entry]),
    ...values.map((entry) => [entry]),
  ]) {
    checksClashNotice({ entries, partial: true }, present);
    checksClashLeaveContent({ activities: ['x'], clash: { entries } }, present);
  }
});
