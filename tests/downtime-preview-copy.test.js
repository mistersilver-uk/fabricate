/** Every composed copy key of the Core Downtime preview resolves, and no slot is left without copy. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import {
  CORE_DOWNTIME_PREVIEW_TAB_IDS,
  downtimePreviewDefinition,
} from '../src/ui/svelte/apps/manager/downtime/worldDowntimePreviewProvider.js';

const lang = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
const downtime = lang.FABRICATE.Admin.Manager.World.Downtime;

const TAB_FIELDS = ['Label', 'AccessibleName', 'Tooltip'];
const PREVIEW_FIELDS = [
  'Title',
  'Subtitle',
  'Headline',
  'Description',
  'PreviewTitle',
  'PreviewSubtitle',
];
const ROW_FIELDS = ['Primary', 'Secondary'];
/** The words each tab's rows add beyond a name and a line: a status, a category or a standing note. */
const KIND_ROW_FIELDS = {
  tracking: ['Value'],
  activities: ['Value', 'Badge'],
  boards: ['Value', 'Badge'],
  factions: ['Badge'],
  settings: [],
};
const FEATURE_FIELDS = ['Title', 'Description'];

const filled = (value) => typeof value === 'string' && value.trim() !== '';

/** The leaf keys of one slot group that are missing or empty, as dotted paths. */
function unresolved(group, count, fields, path) {
  const missing = [];
  for (let slot = 1; slot <= count; slot += 1) {
    for (const field of fields) {
      if (!filled(group?.[slot]?.[field])) missing.push(`${path}.${slot}.${field}`);
    }
  }
  return missing;
}

test('the preview has one tab per core id, each with its own definition', () => {
  assert.equal(CORE_DOWNTIME_PREVIEW_TAB_IDS.length, 5);
  const keys = CORE_DOWNTIME_PREVIEW_TAB_IDS.map((id) => downtimePreviewDefinition(id).key);
  assert.equal(new Set(keys).size, keys.length, 'no two tabs share a lang segment');
});

for (const id of CORE_DOWNTIME_PREVIEW_TAB_IDS) {
  test(`the ${id} tab resolves every composed copy key, and no key beyond its slots`, () => {
    const { key, kind, rows, features } = downtimePreviewDefinition(id);
    const tab = downtime.Tabs[key];
    const preview = downtime.Preview[key];
    assert.ok(Boolean(tab && preview), `${key} has its Tabs and Preview groups`);

    const missing = [
      ...TAB_FIELDS.filter((field) => !filled(tab[field])).map((field) => `Tabs.${key}.${field}`),
      ...PREVIEW_FIELDS.filter((field) => !filled(preview[field])).map(
        (field) => `Preview.${key}.${field}`
      ),
      ...unresolved(
        preview.Rows,
        rows.length,
        [...ROW_FIELDS, ...KIND_ROW_FIELDS[kind]],
        `Preview.${key}.Rows`
      ),
      ...(kind === 'settings' && !filled(preview.Rows[3]?.Value)
        ? ['Preview.Settings.Rows.3.Value']
        : []),
      ...rows.flatMap((row, index) =>
        (row.bars ?? []).flatMap((_, bar) =>
          filled(preview.Rows[index + 1]?.Bars?.[bar + 1]?.Label)
            ? []
            : [`Preview.${key}.Rows.${index + 1}.Bars.${bar + 1}.Label`]
        )
      ),
      ...rows.flatMap((row, index) =>
        (row.rewards ?? []).flatMap((_, reward) =>
          filled(preview.Rows[index + 1]?.Rewards?.[reward + 1]?.Label)
            ? []
            : [`Preview.${key}.Rows.${index + 1}.Rewards.${reward + 1}.Label`]
        )
      ),
      ...rows.flatMap((row, index) =>
        row.rewards && !filled(preview.Rows[index + 1]?.NextRank)
          ? [`Preview.${key}.Rows.${index + 1}.NextRank`]
          : []
      ),
      ...rows.flatMap((row, index) =>
        row.claim && !filled(preview.Rows[index + 1]?.Claim)
          ? [`Preview.${key}.Rows.${index + 1}.Claim`]
          : []
      ),
      ...rows.flatMap((row, index) =>
        row.hidden && !filled(preview.Rows[index + 1]?.Badge2)
          ? [`Preview.${key}.Rows.${index + 1}.Badge2`]
          : []
      ),
      ...(kind === 'tracking' && !filled(preview.Clock) ? [`Preview.${key}.Clock`] : []),
      ...unresolved(preview.Features, features.length, FEATURE_FIELDS, `Preview.${key}.Features`),
    ];
    assert.deepEqual(missing, []);

    assert.equal(Object.keys(preview.Rows).length, rows.length, 'a row of copy has a slot');
    assert.equal(
      Object.keys(preview.Features).length,
      features.length,
      'a feature of copy has a slot'
    );
    assert.ok(!(rows.length + 1 in preview.Rows), 'no copy past the last row slot');
    assert.ok(!(features.length + 1 in preview.Features), 'no copy past the last feature slot');
  });
}
