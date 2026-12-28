/**
 * What the gathering editor's readers make of a result set holding a choice group: storage keeps
 * the group whole, so a saved task reloads it; and the rail's words name it by how many
 * alternatives it offers, how many an up-to-N group draws, and who chooses.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

  it('reads in the rail by its alternatives, its draw when up to N, and who chooses', () => {
    const words = (entry) =>
      resultsWords([{ id: 'r1', componentId: 'herb', quantity: 2 }, entry], {
        components: [{ id: 'herb', name: 'Herb' }],
        text: (key, _fallback, data) => rendered(key, data),
      });
    const draw = { count: 2, draw: '1d3' };
    assert.deepEqual(words(GROUP), [
      rendered(`${TRY}.ResultAmount`, { amount: 2, name: 'Herb' }),
      rendered(`${TRY}.ResultChoiceUpToRolled`, draw),
    ]);
    const { chooser: _rolled, ...picked } = GROUP;
    assert.deepEqual(words(picked)[1], rendered(`${TRY}.ResultChoiceUpToPlayer`, draw));
    const anyOne = { ...GROUP, awardStrategy: 'anyOne' };
    assert.deepEqual(words(anyOne)[1], rendered(`${TRY}.ResultChoiceRolled`, { count: 2 }));
    const { chooser: _again, ...anyOnePicked } = anyOne;
    assert.deepEqual(words(anyOnePicked)[1], rendered(`${TRY}.ResultChoicePlayer`, { count: 2 }));
  });

  it('keeps the clause after the dot on the count’s line, in the catalogue and the fallback', () => {
    const catalogue = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
    const words = catalogue.FABRICATE.Admin.Manager.Environment.Tasks.Try;
    const fallbacks = [];
    resultsWords(
      ['playerChooses', 'rolled'].flatMap((chooser) =>
        ['anyOne', 'upTo'].map((awardStrategy) => ({ ...GROUP, chooser, awardStrategy }))
      ),
      {
        text: (_key, fallback) => {
          fallbacks.push(fallback);
          return fallback;
        },
      }
    );
    const held = [
      words.ResultChoicePlayer,
      words.ResultChoiceRolled,
      words.ResultChoiceUpToPlayer,
      words.ResultChoiceUpToRolled,
    ];
    for (const text of [...held, ...fallbacks]) {
      assert.equal(text.includes('\u{A0}·\u{A0}'), true, text);
    }
    assert.equal(fallbacks.length, 4);
  });
});
