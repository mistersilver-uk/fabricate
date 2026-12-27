/**
 * The readers of a gathering task's results take a currency row as a currency: Save accepts it
 * and refuses another kind as the start gate does, normalization and import keep it and report a
 * unit the world lacks, the Item award passes it over, and the Journal projects the credit effect
 * as crafting's, an opaque one as nothing.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createGatheringResultCreator } from '../src/gatheringResultCreation.js';
import { normalizeGatheringResultGroups } from '../src/systems/gatheringResultGroups.js';
import {
  REFERENCE_KINDS,
  resolveImportReferences,
} from '../src/systems/importReferenceResolver.js';
import { effectReceiptRows } from '../src/ui/presenters/runJournalEffectKinds.js';
import { taskResultSetErrors } from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

const GOLD = {
  id: 'r-gold',
  kind: 'currency',
  unit: 'gp',
  quantity: 2,
  quantityFormula: '1d4',
  label: 'Bounty',
  reason: 'For the wolves',
};
const sets = (results, extra = {}) => [{ id: 'win', name: 'Yield', results, ...extra }];

describe('a gathering currency row, read', () => {
  it('is saved in a Simple, Routed or d100 Failure set, and refused as knowledge', () => {
    const save = (branch, groups) => taskResultSetErrors(branch, groups, {}, 'Task');
    assert.deepEqual(save('simple', sets([GOLD])), []);
    assert.deepEqual(save('d100', sets([GOLD], { role: 'failure' })), []);
    const knowledge = { id: 'k', kind: 'knowledge', recipeId: 'taught', quantity: 1 };
    const refused = save('simple', sets([knowledge]));
    assert.ok(
      refused.some((error) => error.endsWith('Gathering result must award a component')),
      refused.join(' | ')
    );
  });

  it('keeps its kind, unit, amount, label and reason through normalization', () => {
    const [result] = normalizeGatheringResultGroups(sets([GOLD]))[0].results;
    for (const key of ['kind', 'unit', 'quantity', 'quantityFormula', 'label', 'reason']) {
      assert.equal(result[key], GOLD[key], key);
    }
  });

  it("reports on import a task's currency unit the world lacks", async () => {
    const payload = (units) => ({
      system: { id: 'sys', components: [] },
      currencyConfig: { units },
      gatheringConfig: {
        system: { tasks: [{ id: 't', name: 'Forage', resultGroups: sets([GOLD]) }] },
      },
    });
    const reported = async (units) =>
      (await resolveImportReferences(payload(units))).unresolvedReferences.map(
        ({ kind, referenceValue }) => [kind, referenceValue]
      );
    assert.deepEqual(await reported([{ id: 'gp' }]), []);
    assert.deepEqual(await reported([]), [[REFERENCE_KINDS.CURRENCY_UNIT, 'gp']]);
  });

  it('is no Item: the award neither resolves nor creates one for it', async () => {
    const creator = createGatheringResultCreator(null);
    const actor = { uuid: 'Actor.a', items: [], createEmbeddedDocuments: async () => [] };
    const created = await creator.create({
      actor,
      system: { id: 'sys' },
      resultGroups: sets([GOLD]),
    });
    assert.deepEqual(created, []);
  });

  it("projects the credit effect's rows on the Journal, and an opaque one's as none", () => {
    const credit = { resultId: 'r-gold', unit: 'gp', amount: 3 };
    const effect = (receipt) => ({ effectId: 'rewards', kind: 'awardRewards', receipt });
    assert.deepEqual(effectReceiptRows(effect({ currencyCredits: [credit] })).entries, [credit]);
    assert.deepEqual(effectReceiptRows(effect({ applied: true })).entries, []);
  });
});
