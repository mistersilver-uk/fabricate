/**
 * What the gathering editor's readers make of a result set holding a choice group: storage keeps
 * the group whole, so a saved task reloads it; and the rail's words name it by how many
 * alternatives it offers and who chooses.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { normalizeGatheringResultGroups } from '../src/systems/gatheringResultGroups.js';
import { resultsWords } from '../src/ui/svelte/apps/manager/gathering-task/gatheringResultWords.js';

import { installKeyedI18n, rendered } from './helpers/localizedCopy.js';

const TRY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try';
const GROUP = Object.freeze({
  id: 'g1',
  chooser: 'rolled',
  awardStrategy: 'upTo',
  awardCountFormula: '1d3',
  withReplacement: true,
  selectionFormula: '1d20',
  alternatives: [
    { id: 'a1', componentId: 'herb', quantity: 1, selectionRange: { from: 1, to: 10 } },
    { id: 'a2', kind: 'currency', unit: 'gp', quantity: 5, selectionRange: { from: 11, to: 20 } },
  ],
});

let restore;
before(() => {
  restore = installKeyedI18n({ fillSlots: true });
});
after(() => restore?.());

describe('a gathering set holding a choice group', () => {
  it('is stored whole, so a saved task reloads its group', () => {
    const [set] = normalizeGatheringResultGroups([{ id: 's1', name: 'Win', results: [GROUP] }]);
    const [group] = set.results;
    assert.deepEqual(
      {
        id: group.id,
        chooser: group.chooser,
        awardStrategy: group.awardStrategy,
        awardCountFormula: group.awardCountFormula,
        withReplacement: group.withReplacement,
        selectionFormula: group.selectionFormula,
        alternatives: group.alternatives.map((entry) => [entry.id, entry.selectionRange?.to]),
      },
      {
        id: 'g1',
        chooser: 'rolled',
        awardStrategy: 'upTo',
        awardCountFormula: '1d3',
        withReplacement: true,
        selectionFormula: '1d20',
        alternatives: [
          ['a1', 10],
          ['a2', 20],
        ],
      }
    );
  });

  it('reads in the rail by its alternatives and who chooses', () => {
    const words = (entry) =>
      resultsWords([{ id: 'r1', componentId: 'herb', quantity: 2 }, entry], {
        components: [{ id: 'herb', name: 'Herb' }],
        text: (key, _fallback, data) => rendered(key, data),
      });
    assert.deepEqual(words(GROUP), [
      rendered(`${TRY}.ResultAmount`, { amount: 2, name: 'Herb' }),
      rendered(`${TRY}.ResultChoiceRolled`, { count: 2 }),
    ]);
    const { chooser: _rolled, ...picked } = GROUP;
    assert.deepEqual(words(picked)[1], rendered(`${TRY}.ResultChoicePlayer`, { count: 2 }));
  });
});
