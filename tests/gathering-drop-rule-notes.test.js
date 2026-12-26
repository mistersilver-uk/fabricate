/**
 * What a d100 task's Drops tab says before its rules: the intro for the Rewards rule, the three
 * rules a hit reads as each stands now, the rarity bands, and the tab's own name and count.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dropRuleNotes } from '../src/ui/svelte/apps/manager/gathering-task/gatheringDropRuleNotes.js';
import { gatheringTaskValidation } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import {
  TASK_TABS,
  taskTabFor,
  taskTabsFor,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskTabs.js';
import { dropRateRampKey } from '../src/ui/svelte/util/dropRateTier.js';

// Each string as its key, so the assertions read keys and never English.
const text = (key) => key;
const NOTES = 'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes';
const RULES = 'FABRICATE.Admin.Manager.Environment.Rules';
const DROPS = 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Drops';
const BAND_KEYS = Object.freeze({
  guaranteed: 'Guaranteed',
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  'very-rare': 'VeryRare',
  legendary: 'Legendary',
  none: 'None',
});

describe('dropRuleNotes', () => {
  it('opens with the intro its Rewards rule reads', () => {
    for (const [mode, intro] of [
      ['allDrops', 'IntroAll'],
      ['highestRankedDrop', 'IntroRanked'],
      ['limitedDrops', 'IntroRanked'],
      ['rarestDrop', 'IntroRarest'],
      ['limitedRarestDrops', 'IntroRarest'],
    ]) {
      assert.equal(dropRuleNotes({ rewardSelectionMode: mode }, text).intro, `${NOTES}.${intro}`);
    }
    assert.equal(dropRuleNotes(null, text).intro, `${NOTES}.IntroRanked`, 'the default rule');
  });

  it('names the Rewards rule, the modifier mode and the biome rule as each is set', () => {
    const { notes } = dropRuleNotes(
      {
        rewardSelectionMode: 'rarestDrop',
        dropModifierMode: 'multiplicative',
        biomeModifierAggregation: 'dominant',
      },
      text
    );
    assert.deepEqual(
      notes.map((note) => [note.id, note.label, note.effective]),
      [
        ['rewardSelectionMode', `${RULES}.RarestDrop`, `${RULES}.Effective.RewardRarestDrop`],
        [
          'dropModifierMode',
          `${RULES}.DropModifierModeMultiplicative`,
          `${RULES}.Effective.ModifierMultiplicative`,
        ],
        [
          'biomeModifierAggregation',
          `${RULES}.BiomeAggregationDominant`,
          `${RULES}.Effective.BiomeDominant`,
        ],
      ]
    );
  });

  it('lists the bands highest first, each named for the ramp its range paints', () => {
    const { bands } = dropRuleNotes(null, text);
    const floors = {
      guaranteed: 100,
      common: 70,
      uncommon: 35,
      rare: 15,
      'very-rare': 5,
      legendary: 1,
      none: 0,
    };
    assert.deepEqual(
      Object.keys(floors),
      bands.map((band) => band.id)
    );
    const ceilings = [100, 99, 69, 34, 14, 4, 0];
    for (const [index, band] of bands.entries()) {
      const [floor, ceiling] = [floors[band.id], ceilings[index]];
      assert.equal(dropRateRampKey(floor), band.id, `${band.id} starts at its floor`);
      assert.equal(dropRateRampKey(ceiling), band.id, `${band.id} ends at its ceiling`);
      const range = floor === ceiling ? `${floor}%` : `${floor}–${ceiling}%`;
      assert.ok(band.label.startsWith(`${range} ·`), `${band.id} reads ${range}`);
      assert.ok(band.label.endsWith(`· ${NOTES}.Band.${BAND_KEYS[band.id]}`), band.id);
    }
  });
});

describe('the d100 task’s Drops tab', () => {
  it('names the Results tab Drops and counts its rules only under d100', () => {
    const d100 = taskTabsFor('d100', 4).find((tab) => tab.id === 'results');
    assert.equal(d100.labelKey, DROPS);
    assert.equal(d100.count, 4);
    for (const mode of ['routed', 'simple', 'progressive', null]) {
      assert.deepEqual(taskTabsFor(mode, 4), TASK_TABS, `${mode}: unchanged`);
    }
    assert.equal(taskTabFor(null, 'd100'), null, 'no route stays no route');
  });

  it('groups Validation’s results rows under Drops in d100', () => {
    const groupOf = (mode) =>
      gatheringTaskValidation(
        { task: { name: 'Forage', dropRows: [] }, mode, validation: { errors: ['x'] } },
        text
      ).groups.find((group) => group.id === 'results');
    assert.equal(groupOf('d100').label, DROPS);
    assert.equal(groupOf('routed').label, 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Results');
  });
});
