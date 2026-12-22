/** A hidden, unawarded stage with no stand-in name reads the localized hidden-item label in chat. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { complicationChatEntries } from '../src/systems/craftChatEntries.js';

import { hiddenResult, OUTPUTS, recipe, SECRET, system } from './helpers/leakScanWorld.js';
import { localized } from './helpers/localizedCopy.js';

const fired = (buckets) => [
  {
    resultId: 'res-hidden',
    componentId: SECRET.id,
    complicationId: 'cx',
    buckets,
    complication: { id: 'cx', name: 'Crack', visibility: 'visible' },
  },
];
const nameOf = (forge, buckets) =>
  complicationChatEntries(fired(buckets), system('progressive'), forge, localized)[0].componentName;

describe('complication chat line for a hidden stage', () => {
  const bare = recipe([
    { id: 'g1', name: 'Default', results: [hiddenResult('res-hidden', { hidden: true })] },
  ]);

  it('reads the localized hidden-item label when the GM gave no stand-in name', () => {
    assert.equal(nameOf(bare, ['halted']), localized('FABRICATE.Labels.HiddenItem'));
  });

  it('reads the authored stand-in name when there is one', () => {
    assert.equal(nameOf(recipe(OUTPUTS), ['halted']), 'Mystery');
  });

  it('names an awarded stage by its component', () => {
    assert.equal(nameOf(bare, ['full']), SECRET.name);
  });
});
