/** The Checks route's per-activity words. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  activityWordFor,
  failurePolicyInertNote,
  recordNounFor,
  recordNounPluralFor,
  subsystemModeLabel,
} from '../src/ui/svelte/apps/manager/checks/checksActivityCopy.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const text = (key) => createKeyedI18n({ fillSlots: true }).localize(key);
const CHECKS = 'FABRICATE.Admin.Manager.Checks';
const SETTINGS = 'FABRICATE.Admin.SystemSettings';

test('each activity names its records and itself in its own words', () => {
  const noun = (name) => rendered(`${CHECKS}.RecordNoun.${name}`);
  const word = (name) => rendered(`${CHECKS}.Simulator.Activity${name}`);
  assert.deepEqual(
    ['crafting', 'salvage', 'gathering', 'unknown'].map((activity) => [
      recordNounFor(activity, text),
      recordNounPluralFor(activity, text),
      activityWordFor(activity, text),
    ]),
    [
      [noun('Crafting'), noun('CraftingPlural'), word('Crafting')],
      [noun('Salvage'), noun('SalvagePlural'), word('Salvage')],
      [noun('Gathering'), noun('GatheringPlural'), word('Gathering')],
      [noun('Crafting'), noun('CraftingPlural'), ''],
    ]
  );
});

test('an authored mode reads its picker words, and an unmapped one reads as itself', () => {
  const mode = (vocabulary, name) => subsystemModeLabel(vocabulary, name, text);
  assert.equal(
    mode('crafting', 'routedByIngredients'),
    rendered('FABRICATE.Admin.Manager.ResolutionRoutedByIngredients')
  );
  assert.equal(mode('crafting', 'iterative'), rendered(`${SETTINGS}.ResolutionIterative`));
  assert.equal(mode('alchemy', 'none'), rendered(`${SETTINGS}.Alchemy.CheckModeNone`));
  assert.equal(
    mode('gathering', 'd100'),
    rendered('FABRICATE.Admin.Manager.GatheringMode.D100.Label')
  );
  assert.equal(
    mode('gathering', 'simple'),
    rendered('FABRICATE.Admin.Manager.GatheringMode.Simple.Label')
  );
  assert.equal(mode('salvage', 'future'), 'future');
});

test('the failure policy states why it has no reach, and nothing where it applies', () => {
  const note = (input) => failurePolicyInertNote(input, text);
  const inert = (name) => rendered(`${CHECKS}.FailureResults.${name}`);
  // A d100 On failure tab is its own callout, so the policy card carries no gathering note.
  assert.equal(note({ activity: 'gathering', resolutionMode: 'routedByIngredients' }), '');
  assert.equal(
    note({ activity: 'crafting', resolutionMode: 'routedByIngredients' }),
    inert('InertRoutedByIngredients')
  );
  assert.equal(note({ activity: 'salvage', salvageProgressive: true }), inert('InertProgressive'));
  assert.equal(note({ activity: 'crafting', resolutionMode: 'routedByCheck' }), '');
});
