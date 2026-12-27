/**
 * What a d100 task's Drops tab says before its rules: the intro for the Rewards rule, the three
 * rules a hit reads as each stands now, and the tab's own name and count.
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

// Each string as its key, so the assertions read keys and never English.
const text = (key) => key;
const NOTES = 'FABRICATE.Admin.Manager.Environment.Tasks.DropRuleNotes';
const RULES = 'FABRICATE.Admin.Manager.Environment.Rules';
const DROPS = 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs.Drops';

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
          `${RULES}.Effective.ModifierMultiplicative ${NOTES}.ModifierSources`,
        ],
        [
          'biomeModifierAggregation',
          `${RULES}.BiomeAggregationDominant`,
          `${RULES}.Effective.BiomeDominant`,
        ],
      ]
    );
  });
});

describe('the d100 task’s Drops tab', () => {
  it('names the Results tab Drops and counts its rules under d100', () => {
    const d100 = taskTabsFor('d100', 4).find((tab) => tab.id === 'results');
    assert.equal(d100.labelKey, DROPS);
    assert.equal(d100.count, 4);
    for (const mode of ['routed', 'simple', 'progressive']) {
      const tab = taskTabsFor(mode, 4).find((entry) => entry.id === 'results');
      assert.notEqual(tab.labelKey, DROPS, mode);
    }
    assert.deepEqual(taskTabsFor(null, 4), TASK_TABS, 'no mode: unchanged');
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
