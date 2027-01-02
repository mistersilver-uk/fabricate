/**
 * What a row and the details notice say when the Tool that is short is a group holding Tools
 * needed together: the browse probe marks the group, the gap carries that, and the sentences read
 * true for the pair. The Tool states come from `RecipeManager`, not a fixture.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';

installFoundryUtilsEnv();
Reflect.set(globalThis, 'game', { user: { isGM: true, name: 'GM' } });

const { RecipeManager } = await import('../src/systems/RecipeManager.js');
const { deriveRequirementGap } = await import('../src/ui/presenters/craftingRequirementGap.js');
const { createToolReadySetsProbe } = await import('../src/ui/presenters/summaryToolPresence.js');
const { shortfallNotice } = await import('../src/ui/svelte/apps/crafting/recipeShortfall.js');
const { craftingRowStatus, craftingRowStatusLabel, craftingShortfallLabel } =
  await import('../src/ui/svelte/util/craftingRecipeStatus.js');

const LIBRARY = [
  { id: 'tongs', name: 'Tongs' },
  { id: 'mortar', name: 'Mortar' },
  { id: 'pestle', name: 'Pestle' },
];
const manager = new RecipeManager({ getCraftingSystem: () => ({ id: 's1', tools: LIBRARY }) });
const PAIR_ONLY = { id: 'g', toolIds: [], allOf: [{ id: 'p', toolIds: ['mortar', 'pestle'] }] };
const EITHER = { id: 'g', toolIds: ['tongs'], allOf: [{ id: 'p', toolIds: ['mortar', 'pestle'] }] };
const recipeOf = (group) => ({ craftingSystemId: 's1', toolAlternatives: [group] });

/** The gap of a recipe whose Tools are all missing, read through the browse probe. */
function gapOf(recipe) {
  const probe = createToolReadySetsProbe({ recipeManager: manager, craftSources: [{ items: [] }] });
  return deriveRequirementGap({
    materials: null,
    toolsBlocked: probe(recipe)?.length === 0,
    missingToolsBySet: probe.missingBySet(recipe),
    system: null,
  });
}

/** The live reading's Tool states for a crafter holding nothing. */
const statesOf = (recipe) =>
  manager.resolveToolStates(recipe, manager.getToolsForSet(recipe, null), [{ items: [] }], {});

describe('a shortfall in a group holding a pair', () => {
  it('marks the gap as a group with Tools needed together, naming no one Tool', () => {
    const gap = gapOf(recipeOf(EITHER));
    assert.equal(gap.kind, 'tool');
    assert.equal(gap.name, null);
    assert.equal(gap.together, true);
  });

  it('words a group of plain alternatives as before, with no mark', () => {
    const gap = gapOf(recipeOf({ id: 'g', toolIds: ['tongs', 'mortar'] }));
    assert.equal(gap.kind, 'tool');
    assert.ok(!('together' in gap));
    assert.equal(craftingShortfallLabel(gap).key, 'FABRICATE.App.Crafting.Shortfall.ToolAnyOf');
  });

  it('says so in the details notice when the group holds a pair', () => {
    const gap = gapOf(recipeOf(EITHER));
    assert.equal(
      craftingShortfallLabel(gap).key,
      'FABRICATE.App.Crafting.Shortfall.ToolAnyOfTogether'
    );
    assert.equal(
      craftingRowStatus({ browseStatus: 'missingMaterials', requirementGap: gap }).kind,
      'tool'
    );
    assert.equal(
      craftingRowStatusLabel({ browseStatus: 'missingMaterials', requirementGap: gap }).key,
      'FABRICATE.App.Crafting.RequirementGap.MissingToolAnyOf'
    );
  });

  it('counts a lone pair as its two Tools, each needed', () => {
    const gap = gapOf(recipeOf(PAIR_ONLY));
    assert.equal(gap.kind, 'tools');
    assert.equal(gap.count, 2);
  });

  it('reads a group holding a pair as one short Tool state, with no component short', () => {
    const recipe = recipeOf(EITHER);
    const states = statesOf(recipe);
    assert.equal(states.length, 1);
    assert.equal(states[0].available, false);
    const notice = shortfallNotice({
      kind: 'tool',
      gap: gapOf(recipe),
      craftability: { toolStates: states, ingredientStates: [], essenceStates: [] },
      localize: (key) => key,
    });
    assert.equal(notice.title.key, 'FABRICATE.App.Crafting.Shortfall.ToolAnyOfTogether');
    assert.equal(notice.detail.key, 'FABRICATE.App.Crafting.Shortfall.AskForTool');
    assert.equal(notice.offersAdd, false);
  });

  it('is met by the pair once both Tools are held, and by neither of them alone', () => {
    const recipe = recipeOf(EITHER);
    const stateWith = (...ids) =>
      manager.resolveToolStates(recipe, manager.getToolsForSet(recipe, null), [{ items: [] }], {
        presentTools: { systemId: 's1', toolIds: ids, componentIds: [] },
      })[0];
    assert.equal(stateWith('mortar').available, false);
    assert.equal(stateWith('mortar', 'pestle').available, true);
    assert.equal(stateWith('tongs').available, true);
  });
});
