/**
 * The essence label's one localized template: the noun is dropped only where the name already
 * holds it as a whole word, case ignored. The templates are read as keys and data; the noun the
 * name is checked against is the English one, so a name can hold it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  essenceAmountLabel,
  essenceNameLabel,
  namesEssenceNoun,
} from '../../src/systems/essenceAmountLabel.js';
import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';

const NOUN = 'FABRICATE.Labels.Essence.Noun';
const keyed = createKeyedI18n();
/** Keyed templates, and the English noun, which a name is matched against. */
const localize = (key, data) => (key === NOUN ? 'essence' : keyed.format(key, data));

describe('the essence amount label', () => {
  for (const [name, key] of [
    ['Tide Essence', 'FABRICATE.Labels.Essence.AmountNamed'],
    ['Tide essence', 'FABRICATE.Labels.Essence.AmountNamed'],
    ['ESSENCE of ash', 'FABRICATE.Labels.Essence.AmountNamed'],
    ['Fire', 'FABRICATE.Labels.Essence.Amount'],
    ['Quintessence', 'FABRICATE.Labels.Essence.Amount'],
    ['Essences', 'FABRICATE.Labels.Essence.Amount'],
  ]) {
    it(`reads ${name} through ${key.split('.').at(-1)}`, () => {
      assert.equal(essenceAmountLabel(3, name, localize), localized(key, { amount: 3, name }));
    });
  }

  it('names an essence with the noun unless the name holds it', () => {
    assert.equal(
      essenceNameLabel('Fire', localize),
      localized('FABRICATE.Labels.Essence.Named', { name: 'Fire' })
    );
    assert.equal(essenceNameLabel('Tide Essence', localize), 'Tide Essence');
  });

  it('matches the localized noun as a whole word in any script', () => {
    assert.ok(namesEssenceNoun('Feuer-Essenz', 'Essenz'));
    assert.ok(!namesEssenceNoun('Feueressenz', 'Essenz'));
    assert.ok(namesEssenceNoun('эссенция огня', 'Эссенция'));
    assert.ok(!namesEssenceNoun('Fire', ''));
  });

  it('draws the English templates with no localizer', () => {
    assert.equal(
      essenceAmountLabel(3, 'Fire', () => undefined),
      '3x Fire essence'
    );
    assert.equal(
      essenceAmountLabel(3, 'Tide Essence', () => undefined),
      '3x Tide Essence'
    );
  });
});
