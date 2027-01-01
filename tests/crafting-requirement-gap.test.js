/**
 * What a crafting row says it is missing: the gap a summary carries as tokens, the wording a row
 * draws from it, and the invariants that keep the two true when requirements share stock.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildInventorySnapshot } from '../src/systems/inventorySnapshot.js';
import { ResolutionModeService } from '../src/systems/ResolutionModeService.js';
import { CRAFTING_BROWSE_STATUS } from '../src/ui/presenters/craftingBrowseStatus.js';
import { CraftingListingBuilder } from '../src/ui/presenters/CraftingListingBuilder.js';
import { SUMMARY_AUDIENCE, projectRecipeSummary } from '../src/ui/presenters/summaryProjection.js';
import {
  craftingRecipeStatus,
  craftingRowStatusLabel,
} from '../src/ui/svelte/util/craftingRecipeStatus.js';

import { localized } from './helpers/localizedCopy.js';

const SYSTEM = Object.freeze({
  id: 'sys',
  name: 'Smithing',
  components: [
    { id: 'iron', name: 'Iron' },
    { id: 'wood', name: 'Wood', tags: ['plank'] },
    { id: 'leather', name: 'Leather' },
  ],
  essenceDefinitions: [{ id: 'fire', name: 'Fire' }],
});

const component = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
const tag = (tags, quantity = 1) => ({ quantity, match: { type: 'tags', tags, tagMatch: 'any' } });
const essence = (essenceId, amount) => ({
  quantity: 1,
  match: { type: 'essence', essenceId, amount },
});
const set = (id, groups, essences = {}) => ({ id, ingredientGroups: groups, essences });
const group = (...options) => ({ options });

/** A snapshot whose tallies hold `held` components, `tags`, and `essences`. */
function snapshotOf({ held = {}, tags = {}, essences = {} } = {}) {
  const tallies = {
    quantityByComponentId: new Map(Object.entries(held)),
    stacksByComponentId: new Map(Object.keys(held).map((id) => [id, 1])),
    essenceTotals: new Map(Object.entries(essences)),
    quantityByTag: new Map(Object.entries(tags)),
  };
  return { componentTallies: () => tallies };
}

const ACCESS = Object.freeze({ visible: true, reason: 'ok' });

function summaryOf(ingredientSets, inventory = {}, extra = {}) {
  return projectRecipeSummary({
    recipe: { id: 'r', name: 'R', craftingSystemId: 'sys', ingredientSets },
    system: SYSTEM,
    audience: SUMMARY_AUDIENCE.PLAYER,
    access: ACCESS,
    snapshot: snapshotOf(inventory),
    ...extra,
  });
}

const gapOf = (ingredientSets, inventory = {}, extra = {}) =>
  summaryOf(ingredientSets, inventory, extra).requirementGap;

describe('requirementGap over totalled demand', () => {
  it('says nothing is missing for a craftable recipe', () => {
    const summary = summaryOf([set('a', [group(component('iron', 2))])], { held: { iron: 2 } });
    assert.equal(summary.requirementGap.kind, 'none');
    assert.equal(summary.requirementGap.almost, false);
    assert.equal(summary.browseStatus, CRAFTING_BROWSE_STATUS.AVAILABLE);
  });

  it('names the one short component and how many units it lacks', () => {
    const gap = gapOf([set('a', [group(component('iron', 3))])], { held: { iron: 1 } });
    assert.deepEqual(gap, {
      kind: 'component',
      count: 1,
      componentId: 'iron',
      name: 'Iron',
      quantity: 2,
      toolId: null,
      almost: true,
    });
  });

  it('counts a component asked for by two groups once, against the total demand', () => {
    const sets = [set('a', [group(component('iron', 2)), group(component('iron', 2))])];
    const summary = summaryOf(sets, { held: { iron: 3 } });
    assert.equal(summary.requirementGap.count, 1);
    assert.equal(summary.requirementGap.quantity, 1);
    assert.equal(summary.browseStatus, CRAFTING_BROWSE_STATUS.MISSING_MATERIALS);
    assert.equal(summaryOf(sets, { held: { iron: 4 } }).browseStatus, 'available');
  });

  it('counts several short components without naming one, and is not almost', () => {
    const gap = gapOf([set('a', [group(component('iron')), group(component('wood'))])], {});
    assert.equal(gap.kind, 'components');
    assert.equal(gap.count, 2);
    assert.equal(gap.almost, false);
  });

  it('is short on an alternatives group only when no option is plausible', () => {
    const sets = [set('a', [group(component('iron'), component('wood'))])];
    assert.equal(gapOf(sets, { held: { wood: 1 } }).kind, 'none');
    const gap = gapOf(sets, {});
    assert.equal(gap.kind, 'component');
    assert.equal(gap.componentId, null);
    assert.equal(gap.name, null, 'an unnamed group is one more component');
    assert.equal(gap.almost, true);
  });

  it('names a choice group by its description', () => {
    const described = { ...group(component('iron'), component('wood')), description: 'a metal' };
    assert.equal(gapOf([set('a', [described])], {}).name, 'a metal');
  });

  it('counts what an alternatives group still lacks, net of what is held', () => {
    const sets = [set('a', [group(component('iron', 5), component('wood', 4))])];
    assert.equal(gapOf(sets, { held: { iron: 3 } }).quantity, 2);
  });

  it('counts what a tag or essence option still lacks, net of what is held', () => {
    const planks = { ...group(tag(['plank', 'beam'], 5)), description: 'Planks' };
    const gap = gapOf([set('a', [planks])], { tags: { plank: 2, beam: 1 } });
    assert.equal(gap.name, 'Planks');
    assert.equal(gap.quantity, 2);
    const fire = [set('a', [group(essence('fire', 5))])];
    assert.equal(gapOf(fire, { essences: { fire: 3 } }).quantity, 2);
  });

  it('never calls a tag-only shortfall almost craftable', () => {
    const gap = gapOf([set('a', [group(tag(['plank']))])], {});
    assert.equal(gap.kind, 'component');
    assert.equal(gap.almost, false);
    assert.equal(gapOf([set('a', [group(tag(['plank']))])], { tags: { plank: 1 } }).kind, 'none');
  });

  it('reads a short essence as an essence gap, never almost', () => {
    const gap = gapOf([set('a', [], { fire: 3 })], { essences: { fire: 1 } });
    assert.equal(gap.kind, 'essence');
    assert.equal(gap.name, 'Fire');
    assert.equal(gap.quantity, 2);
    assert.equal(gap.almost, false);
    const optionGap = gapOf([set('a', [group(essence('fire', 2))])], {});
    assert.equal(optionGap.kind, 'essence');
  });

  it('calls a short component beside a short essence mixed, never two components', () => {
    const gap = gapOf([set('a', [group(component('iron'))], { fire: 1 })], {});
    assert.equal(gap.kind, 'mixed');
    assert.equal(gap.count, 2);
    assert.equal(gap.almost, false);
  });

  it('keeps several short essences an essence gap, and totals the units of several groups', () => {
    const essences = gapOf([set('a', [], { fire: 3, ice: 3 })], {});
    assert.equal(essences.kind, 'essence');
    assert.equal(essences.count, 2);
    const sets = [set('a', [group(component('iron', 2)), group(component('wood', 3))])];
    assert.equal(gapOf(sets, {}).quantity, 5);
  });

  it('reports the closest set: fewest short groups, then fewest units', () => {
    const far = set('far', [group(component('iron')), group(component('wood'))]);
    const near = set('near', [group(component('leather', 5))]);
    const nearer = set('nearer', [group(component('leather', 2))]);
    assert.equal(gapOf([far, near], {}).componentId, 'leather');
    assert.equal(gapOf([near, nearer], {}).quantity, 2);
  });

  it('reads the first step of a multi-step recipe, as the browse status does', () => {
    const recipe = {
      id: 'r',
      craftingSystemId: 'sys',
      ingredientSets: [],
      steps: [
        { id: 's1', ingredientSets: [set('a', [group(component('iron', 2))])], resultGroups: [] },
        { id: 's2', ingredientSets: [set('b', [group(component('wood', 9))])], resultGroups: [] },
      ],
    };
    const gap = projectRecipeSummary({
      recipe,
      system: SYSTEM,
      access: ACCESS,
      snapshot: snapshotOf({ held: { iron: 1 } }),
    }).requirementGap;
    assert.equal(gap.componentId, 'iron');
  });
});

describe('requirementGap with Tools', () => {
  const forge = set('forge', [group(component('iron'))]);
  const cold = set('cold', [group(component('wood', 4))]);

  it('judges materials over the sets whose Tools are held', () => {
    const gap = gapOf([forge, cold], { held: { iron: 1 } }, { toolReadySets: [cold] });
    assert.equal(gap.componentId, 'wood');
    assert.equal(gap.quantity, 4);
  });

  it('names a single missing Tool', () => {
    const gap = gapOf(
      [forge],
      { held: { iron: 1 } },
      { toolReadySets: [], missingTools: [[{ toolId: 'oven', name: 'Bread Oven', anyOf: false }]] }
    );
    assert.equal(gap.kind, 'tool');
    assert.equal(gap.name, 'Bread Oven');
    assert.equal(gap.toolId, 'oven');
    assert.equal(gap.almost, false, 'a Tool gap is never almost craftable');
  });

  it('names no Tool when any one of several would do', () => {
    const gap = gapOf(
      [forge],
      {},
      {
        toolReadySets: [],
        missingTools: [[{ toolId: 'alternatives:g', name: 'Pan or pot', anyOf: true }]],
      }
    );
    assert.equal(gap.kind, 'tool');
    assert.equal(gap.name, null);
  });

  it('counts several missing Tools, taking the set that lacks fewest', () => {
    const tools = [{ toolId: 'a' }, { toolId: 'b' }];
    const gap = gapOf(
      [forge, cold],
      {},
      { toolReadySets: [], missingTools: [tools, [...tools, { toolId: 'c' }]] }
    );
    assert.equal(gap.kind, 'tools');
    assert.equal(gap.count, 2);
  });

  it('puts the Tool first when both a Tool and a component are missing', () => {
    const summary = summaryOf(
      [forge],
      {},
      { toolReadySets: [], missingTools: [[{ toolId: 'oven', name: 'Oven', anyOf: false }]] }
    );
    assert.equal(summary.requirementGap.kind, 'tool');
    assert.equal(summary.browseStatus, CRAFTING_BROWSE_STATUS.MISSING_MATERIALS);
  });
});

describe('requirementGap almost craftable', () => {
  const oneShort = [set('a', [group(component('iron', 3))])];

  it('holds only while the browse status is missing materials', () => {
    assert.equal(gapOf(oneShort, {}).almost, true);
    assert.equal(gapOf(oneShort, {}, { checkRefused: true }).almost, false);
    assert.equal(gapOf(oneShort, {}, { prerequisitesUnmet: true }).almost, false);
    assert.equal(gapOf(oneShort, {}, { exhausted: true }).almost, false);
    assert.equal(
      gapOf(oneShort, {}, { access: { visible: true, reason: 'knowledge' } }).almost,
      false
    );
  });
});

describe('requirementGap stays out of redacted and GM summaries', () => {
  const teaser = (hiddenFields) => ({
    visible: true,
    reason: 'teaser',
    teaserState: { isTeaser: true, hiddenFields },
  });

  it('is null for a teaser, including one that hides only the description', () => {
    for (const hiddenFields of [['ingredients'], ['description']]) {
      const summary = summaryOf(
        [set('a', [group(component('iron'))])],
        {},
        {
          access: teaser(hiddenFields),
        }
      );
      assert.equal(summary.requirementGap, null);
    }
  });

  it('carries only tokens and data', () => {
    const gap = gapOf([set('a', [group(component('iron'))])], {});
    assert.deepEqual(
      Object.keys(gap).sort((left, right) => left.localeCompare(right)),
      ['almost', 'componentId', 'count', 'kind', 'name', 'quantity', 'toolId']
    );
    assert.ok(!JSON.stringify(gap).includes('FABRICATE.'));
  });

  it('reads no gap for a surface with no snapshot', () => {
    const gap = projectRecipeSummary({
      recipe: { id: 'r', craftingSystemId: 'sys' },
      audience: SUMMARY_AUDIENCE.GM,
    }).requirementGap;
    assert.equal(gap.kind, 'none');
  });
});

describe('component resolution budget', () => {
  it('derives gaps for many recipes without resolving a component per recipe', () => {
    let resolutions = 0;
    const items = [{ uuid: 'i1', name: 'Iron', system: { quantity: 2 } }];
    const snapshot = buildInventorySnapshot({
      craftingActor: { id: 'a', items },
      resolveComponent: (item) => {
        resolutions++;
        return SYSTEM.components.find((entry) => entry.name === item.name) ?? null;
      },
    });
    const sets = [set('a', [group(component('iron', 5)), group(component('wood'))])];
    for (let index = 0; index < 25; index++) {
      const { requirementGap } = projectRecipeSummary({
        recipe: { id: `r${index}`, craftingSystemId: 'sys', ingredientSets: sets },
        system: SYSTEM,
        access: ACCESS,
        snapshot,
      });
      assert.equal(requirementGap.count, 2);
    }
    assert.equal(resolutions, items.length, 'one resolution per held document, as before');
  });
});

describe('requirementGap through the listing', () => {
  it('names the one Tool the actor and its sources lack', () => {
    const recipe = { id: 'r', craftingSystemId: 'sys', ingredientSets: [set('a', [])] };
    const manager = { getSystem: () => SYSTEM, getRecipeItemDefinition: () => null };
    const builder = new CraftingListingBuilder({
      recipeManager: {
        getToolsForSet: () => [{ id: 'anvil' }, { id: 'hammer' }],
        resolveToolStates: (_recipe, [tool]) => [
          { name: `The ${tool.id}`, available: tool.id === 'hammer' },
        ],
      },
      recipeVisibility: {
        getVisibleRecipes: () => [{ recipe, access: ACCESS }],
        isKnowledgeItemExhausted: () => false,
      },
      resolutionModeService: new ResolutionModeService(manager),
      craftingSystemManager: manager,
      localize: (key) => key,
      nowWorldTime: () => 0,
    });
    const { summaries } = builder.buildListing({
      craftingActor: { id: 'actor', items: [] },
      viewer: { id: 'user', isGM: false },
    });
    const { kind, name, toolId } = summaries[0].requirementGap;
    assert.deepEqual({ kind, name, toolId }, { kind: 'tool', name: 'The anvil', toolId: 'anvil' });
  });
});

describe('craftingRowStatusLabel', () => {
  const KEY = 'FABRICATE.App.Crafting.RequirementGap';
  const row = (browseStatus, requirementGap = null) => ({ browseStatus, requirementGap });
  const gap = (fields) => ({ kind: 'none', count: 0, name: null, quantity: 0, ...fields });
  const label = (recipe) => {
    const { key, data } = craftingRowStatusLabel(recipe);
    return localized(key, data);
  };

  it('reads craftable, and a teaser as a check with the GM', () => {
    assert.equal(label(row('available')), localized(`${KEY}.Craftable`));
    assert.equal(label(row('discovery')), localized(`${KEY}.CheckWithGm`));
  });

  it('words each gap kind', () => {
    const missing = (requirementGap) => label(row('missingMaterials', requirementGap));
    assert.equal(
      missing(gap({ kind: 'component', name: 'Iron', quantity: 2 })),
      localized(`${KEY}.NeedsComponent`, { quantity: 2, name: 'Iron' })
    );
    assert.equal(
      missing(gap({ kind: 'component', quantity: 1 })),
      localized(`${KEY}.NeedsOneMoreComponent`)
    );
    assert.equal(
      missing(gap({ kind: 'components', count: 3 })),
      localized(`${KEY}.NeedsComponents`, { count: 3 })
    );
    assert.equal(
      missing(gap({ kind: 'mixed', count: 2 })),
      localized('FABRICATE.App.Crafting.Status.MissingMaterials')
    );
    assert.equal(
      missing(gap({ kind: 'essence', name: 'Fire' })),
      localized(`${KEY}.NeedsEssence`, { name: 'Fire' })
    );
    assert.equal(missing(gap({ kind: 'essence' })), localized(`${KEY}.NeedsMoreEssence`));
    assert.equal(
      missing(gap({ kind: 'tool', name: 'Oven' })),
      localized(`${KEY}.NeedsTool`, { name: 'Oven' })
    );
    assert.equal(missing(gap({ kind: 'tool' })), localized(`${KEY}.MissingToolAnyOf`));
    assert.equal(
      missing(gap({ kind: 'tools', count: 2 })),
      localized(`${KEY}.NeedsTools`, { count: 2 })
    );
  });

  it('leaves a gap unsaid while another status outranks it', () => {
    const short = gap({ kind: 'component', name: 'Iron', quantity: 2 });
    for (const status of Object.values(CRAFTING_BROWSE_STATUS)) {
      if (['available', 'missingMaterials', 'discovery'].includes(status)) continue;
      assert.equal(label(row(status, short)), localized(craftingRecipeStatus(status).labelKey));
    }
  });

  it('keeps every other status wording, and a shortfall with no gap keeps its own', () => {
    assert.equal(label(row('locked')), localized('FABRICATE.App.Crafting.Status.Locked'));
    assert.equal(
      label(row('requirementsUnmet')),
      localized('FABRICATE.App.Crafting.Status.RequirementsUnmet')
    );
    assert.equal(
      label(row('missingMaterials')),
      localized('FABRICATE.App.Crafting.Status.MissingMaterials')
    );
  });
});
