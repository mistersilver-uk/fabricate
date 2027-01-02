/**
 * The player-safe component index: what each shown recipe uses and makes, the one entry a
 * shared component gets, and the absence of every field from a redacted summary.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import { ResolutionModeService } from '../src/systems/ResolutionModeService.js';
import { RECIPE_COMPONENT_FIELDS } from '../src/ui/presenters/componentIndex.js';
import { CraftingListingBuilder } from '../src/ui/presenters/CraftingListingBuilder.js';

const byCode = (a, b) => a.localeCompare(b);
const PLAYER = { id: 'user-1', isGM: false };
const GM = { id: 'gm-1', isGM: true };
const SHOWN = { visible: true, reason: 'ok' };
const TEASER = { visible: true, reason: 'teaser', teaserState: { isTeaser: true } };

const comp = (id, extra = {}) => ({ id, name: `Name ${id}`, img: `${id}.webp`, ...extra });
const need = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
const group = (...options) => ({ id: `g-${options.length}`, options });
const set = (id, ...groups) => ({ id, ingredientGroups: groups });
const made = (componentId, extra = {}) => ({
  id: `res-${componentId}`,
  componentId,
  quantity: 1,
  ...extra,
});
const outputs = (...results) => [{ id: 'grp', name: 'Out', checkOutcomeIds: [], results }];
const HIDDEN = { hidden: true, hiddenName: 'Mystery' };

function system(id, components, extra = {}) {
  return {
    id,
    name: `System ${id}`,
    resolutionMode: 'simple',
    features: { multiStepRecipes: true },
    craftingCheck: { simple: {}, routed: {}, progressive: {} },
    components,
    componentCategories: ['Herbs', 'Plants'],
    componentCategoryTree: { parents: { herbs: 'plants' }, disabled: [], order: {} },
    ...extra,
  };
}

function recipe(id, craftingSystemId, data) {
  return Recipe.fromJSON({
    id,
    name: id,
    craftingSystemId,
    ingredientSets: [],
    metadata: { version: '1.0.0' },
    ...data,
  });
}

/** Items are matched to components by name, so a held stack names its component's name. */
const held = (id, quantity) => ({
  uuid: `Item.${id}.${quantity}`,
  name: `Name ${id}`,
  system: { quantity },
});

function world({ systems, entries, actors = [] }) {
  const craftingSystemManager = {
    getSystem: (id) => systems.find((entry) => entry.id === id) ?? null,
    getSystems: () => systems,
    getRecipeItemDefinition: () => null,
  };
  const builder = new CraftingListingBuilder({
    recipeManager: {
      getRecipe: () => null,
      getRecipes: () => entries.map((entry) => entry.recipe),
    },
    recipeVisibility: {
      getVisibleRecipes: () => entries,
      evaluateRecipeAccess: () => SHOWN,
      isKnowledgeItemExhausted: () => false,
    },
    resolutionModeService: new ResolutionModeService(craftingSystemManager),
    craftingSystemManager,
    localize: (key) => key,
    nowWorldTime: () => 0,
    resolveComponentForItem: (item, components) =>
      components.find((component) => component.name === item?.name) ?? null,
  });
  return (viewer = PLAYER) => {
    const [craftingActor, ...componentSourceActors] = actors;
    return builder.buildListing({
      craftingActor: craftingActor ?? null,
      componentSourceActors,
      viewer,
    });
  };
}

const entry = (recipeValue, access = SHOWN) => ({ recipe: recipeValue, access });
const summaryOf = (listing, id) => listing.summaries.find((row) => row.id === id);
const ids = (listing) => listing.components.map((component) => component.id);

describe('component index: what a shown recipe uses and makes', () => {
  const library = ['c-a', 'c-b', 'c-c', 'c-d', 'c-e', 'c-f', 'c-g', 'c-h', 'c-i'].map((id) =>
    comp(id)
  );
  const s1 = system('s1', library);

  it('reads every step, alternative, All-of row, choice and outcome group', () => {
    const stepped = recipe('stepped', 's1', {
      steps: [
        {
          id: 'st1',
          name: 'One',
          ingredientSets: [set('a', group(need('c-a')))],
          resultGroups: outputs(made('c-b')),
        },
        {
          id: 'st2',
          name: 'Two',
          ingredientSets: [set('b', group(need('c-c'), { allOf: [need('c-d'), need('c-e')] }))],
          resultGroups: [
            { id: 'ok', name: 'Ok', checkOutcomeIds: ['t1'], results: [made('c-f')] },
            { id: 'win', name: 'Win', producedWhen: { end: 'success' }, results: [made('c-g')] },
          ],
        },
      ],
    });
    const choice = recipe('choice', 's1', {
      ingredientSets: [set('a', group(need('c-a')))],
      resultGroups: outputs({
        id: 'pick',
        alternatives: [
          made('c-h'),
          { id: 'both', allOf: [made('c-i'), made('c-b', { id: 'res-b2' })] },
        ],
      }),
    });
    const listing = world({ systems: [s1], entries: [entry(stepped), entry(choice)] })();

    const steppedRow = summaryOf(listing, 'stepped');
    assert.deepEqual([...steppedRow.usesComponentIds].toSorted(byCode), [
      'c-a',
      'c-c',
      'c-d',
      'c-e',
    ]);
    assert.deepEqual([...steppedRow.makesComponentIds].toSorted(byCode), ['c-b', 'c-f', 'c-g']);
    const choiceRow = summaryOf(listing, 'choice');
    assert.deepEqual([...choiceRow.makesComponentIds].toSorted(byCode), ['c-b', 'c-h', 'c-i']);
  });

  it('leaves out a result hidden from the player until the character has made it', () => {
    const hidden = recipe('hidden', 's1', {
      ingredientSets: [set('a', group(need('c-a')))],
      resultGroups: outputs(made('c-b', { disclosure: HIDDEN }), made('c-c')),
    });
    const listing = world({ systems: [s1], entries: [entry(hidden)] })();
    assert.deepEqual(summaryOf(listing, 'hidden').makesComponentIds, ['c-c']);
    assert.ok(!ids(listing).includes('c-b'), 'the hidden component is not listed');

    const gmListing = world({ systems: [s1], entries: [entry(hidden)] })(GM);
    assert.deepEqual([...summaryOf(gmListing, 'hidden').makesComponentIds].toSorted(byCode), [
      'c-b',
      'c-c',
    ]);

    const maker = {
      id: 'actor-1',
      items: [],
      getFlag: (scope, key) =>
        scope === 'fabricate' && key === 'fabricate.discoveredResults'
          ? { hidden: { 'c-b': { discoveredAt: 1 } } }
          : undefined,
    };
    const made1 = world({ systems: [s1], entries: [entry(hidden)], actors: [maker] })();
    assert.deepEqual([...summaryOf(made1, 'hidden').makesComponentIds].toSorted(byCode), [
      'c-b',
      'c-c',
    ]);
  });

  it('drops an id its system does not define', () => {
    const dangling = recipe('dangling', 's1', {
      ingredientSets: [set('a', group(need('c-a'), need('c-gone')))],
      resultGroups: outputs(made('c-b')),
    });
    const listing = world({ systems: [s1], entries: [entry(dangling)] })();
    assert.deepEqual(summaryOf(listing, 'dangling').usesComponentIds, ['c-a']);
  });
});

describe('component index: what a tag or essence requirement is met by', () => {
  const tags = (tagMatch, ...names) => ({
    quantity: 1,
    match: { type: 'tags', tags: names, tagMatch },
  });
  const essence = { quantity: 1, match: { type: 'essence', essenceId: 'fire', amount: 2 } };
  const features = { multiStepRecipes: true, essences: true };
  const library = [
    comp('c-out'),
    comp('c-rune', { tags: ['runic'] }),
    comp('c-both', { tags: ['runic', 'holy'] }),
    comp('c-ember', { essences: { fire: 1 } }),
    comp('c-plain'),
  ];
  const s1 = system('s1', library, { features });
  const carrier = { id: 'a1', items: library.map(({ id }) => held(id, 1)) };
  const asking = (option, id = 'asks') =>
    recipe(id, 's1', {
      ingredientSets: [set('a', group(option))],
      resultGroups: outputs(made('c-out')),
    });
  const read = (recipes, { actors = [carrier], systems = [s1], access = SHOWN } = {}) =>
    world({ systems, entries: recipes.map((entry_) => entry(entry_, access)), actors })();
  const usesOf = (listing, id = 'asks') =>
    [...summaryOf(listing, id).usesComponentIds].toSorted(byCode);

  it('answers each held component carrying any of the tags', () => {
    const listing = read([asking(tags('any', 'runic', 'holy'))]);
    assert.deepEqual(usesOf(listing), ['c-both', 'c-rune']);
    assert.ok(ids(listing).includes('c-rune'), 'so it can be ticked');
  });

  it('answers only a component carrying every tag when all are asked for', () => {
    assert.deepEqual(usesOf(read([asking(tags('all', 'runic', 'holy'))])), ['c-both']);
  });

  it('answers a held component carrying the essence, only while the system uses essences', () => {
    assert.deepEqual(usesOf(read([asking(essence)])), ['c-ember']);
    const without = system('s1', library, { features: { multiStepRecipes: true } });
    assert.deepEqual(usesOf(read([asking(essence)], { systems: [without] })), []);
  });

  it('answers an essence the whole ingredient set asks for', () => {
    const whole = recipe('asks', 's1', {
      ingredientSets: [{ ...set('a', group(need('c-plain'))), essences: { fire: 1 } }],
      resultGroups: outputs(made('c-out')),
    });
    assert.deepEqual(usesOf(read([whole])), ['c-ember', 'c-plain']);
  });

  it('never tells a player of a tagged component they neither hold nor see named', () => {
    const listing = read([asking(tags('any', 'runic'))], { actors: [] });
    assert.deepEqual(usesOf(listing), []);
    assert.ok(!JSON.stringify(listing.components).includes('c-rune'));
  });

  it('answers an unheld component another shown recipe names, in either order', () => {
    const naming = asking(need('c-rune'), 'names');
    const open = asking(tags('any', 'runic'));
    for (const recipes of [
      [open, naming],
      [naming, open],
    ]) {
      assert.deepEqual(usesOf(read(recipes, { actors: [] })), ['c-rune']);
    }
  });

  it('gives an undiscovered recipe no match', () => {
    const listing = read([asking(tags('any', 'runic'))], { access: TEASER });
    assert.ok(!Object.hasOwn(summaryOf(listing, 'asks'), 'usesComponentIds'));
    assert.deepEqual(listing.components, []);
  });
});

describe('component index: privacy', () => {
  const library = [comp('c-open'), comp('c-secret-in'), comp('c-secret-out'), comp('c-shared')];
  const s1 = system('s1', library);
  const shown = recipe('shown', 's1', {
    ingredientSets: [set('a', group(need('c-open')))],
    resultGroups: outputs(made('c-shared')),
  });
  const teaser = recipe('teaser', 's1', {
    ingredientSets: [set('a', group(need('c-secret-in'), need('c-shared')))],
    resultGroups: outputs(made('c-secret-out')),
  });
  const entries = [entry(shown), entry(teaser, TEASER)];

  it('gives a redacted summary neither key, not even an empty list', () => {
    const row = summaryOf(world({ systems: [s1], entries })(), 'teaser');
    assert.equal(row.redaction.redacted, true);
    for (const key of RECIPE_COMPONENT_FIELDS) {
      assert.ok(!Object.hasOwn(row, key), `${key} is absent`);
    }
    assert.ok(!JSON.stringify(row).includes('c-secret'), 'no component of it appears anywhere');
  });

  it('lists nothing reached only through a redacted recipe', () => {
    const listing = world({ systems: [s1], entries })();
    assert.deepEqual(ids(listing), ['c-open', 'c-shared']);
    assert.ok(!JSON.stringify(listing.components).includes('c-secret'));
  });

  it('lists a component a redacted recipe shares with a shown one, and only by the shown one', () => {
    const listing = world({ systems: [s1], entries })();
    assert.deepEqual(summaryOf(listing, 'shown').makesComponentIds, ['c-shared']);
    assert.ok(ids(listing).includes('c-shared'));
  });

  it('lists no component when every recipe is redacted', () => {
    const listing = world({
      systems: [s1],
      entries: [entry(shown, TEASER), entry(teaser, TEASER)],
    })();
    assert.deepEqual(listing.components, []);
    for (const row of listing.summaries) assert.ok(!Object.hasOwn(row, 'usesComponentIds'));
  });
});

describe('component index: how each used component is asked for', () => {
  const library = ['c-a', 'c-b', 'c-c', 'c-x', 'c-y'].map((id) => comp(id));
  const tagged = [comp('c-rune', { tags: ['runic'] }), comp('c-ember', { essences: { fire: 1 } })];
  const s1 = system('s1', [...library, ...tagged], {
    resolutionMode: 'routedByIngredients',
    features: { multiStepRecipes: true, essences: true },
  });
  const carrier = { id: 'a1', items: tagged.map(({ id }) => held(id, 1)) };
  const read = (recipes, viewer = PLAYER) =>
    world({ systems: [s1], entries: recipes.map((value) => entry(value)), actors: [carrier] })(
      viewer
    );
  const usesIn = (listing, id) => summaryOf(listing, id).componentUses;
  const routed = recipe('routed', 's1', {
    ingredientSets: [
      { ...set('one', group(need('c-a'))), resultGroupId: 'g1' },
      { ...set('two', group(need('c-b', 4))), resultGroupId: 'g2' },
    ],
    resultGroups: [
      { id: 'g1', name: 'One', checkOutcomeIds: [], results: [made('c-x')] },
      {
        id: 'g2',
        name: 'Two',
        checkOutcomeIds: [],
        results: [made('c-y', { disclosure: HIDDEN })],
      },
    ],
  });

  it('gives each its amount and whether it is a first choice, the first row naming it winning', () => {
    const choice = recipe('choice', 's1', {
      ingredientSets: [
        set('a', group(need('c-a', 2), need('c-b', 3)), group(need('c-a', 5)), group(need('c-c'))),
      ],
      resultGroups: outputs(made('c-x')),
    });
    const uses = usesIn(read([choice]), 'choice');
    assert.deepEqual(uses['c-a'], {
      quantity: 2,
      alternativeTo: null,
      routeId: null,
      with: [],
      or: [[{ id: 'c-b', quantity: 3 }]],
    });
    assert.deepEqual(uses['c-b'], {
      quantity: 3,
      alternativeTo: ['c-a'],
      routeId: null,
      with: null,
      or: null,
    });
    assert.equal(uses['c-c'].quantity, 1);
  });

  it('spells out the rest of a first choice and each other option, or leaves one unspelled', () => {
    const runic = { quantity: 1, match: { type: 'tags', tags: ['runic'], tagMatch: 'any' } };
    const spelled = recipe('spelled', 's1', {
      ingredientSets: [
        set(
          'a',
          group({ allOf: [need('c-a', 2), need('c-c')] }, need('c-b', 3), need('c-gone', 2)),
          group({ allOf: [need('c-x', 2), runic] })
        ),
      ],
      resultGroups: outputs(made('c-y')),
    });
    const uses = usesIn(read([spelled]), 'spelled');
    assert.deepEqual(uses['c-a'].with, [{ id: 'c-c', quantity: 1 }]);
    assert.deepEqual(uses['c-a'].or, [[{ id: 'c-b', quantity: 3 }], null], 'an unlisted option');
    assert.equal(uses['c-x'].with, null, 'a tag row leaves the rest unspelled');
  });

  it('gives a tag row its amount and an essence none', () => {
    const asks = recipe('asks', 's1', {
      ingredientSets: [
        {
          ...set(
            'a',
            group({ quantity: 3, match: { type: 'tags', tags: ['runic'], tagMatch: 'any' } })
          ),
          essences: { fire: 2 },
        },
      ],
      resultGroups: outputs(made('c-x')),
    });
    const uses = usesIn(read([asks]), 'asks');
    assert.equal(uses['c-rune'].quantity, 3);
    assert.equal(uses['c-ember'].quantity, null);
  });

  it('names a route by what it makes, unless that is hidden from the viewer', () => {
    const uses = usesIn(read([routed]), 'routed');
    assert.equal(uses['c-a'].routeId, 'c-x');
    assert.equal(uses['c-b'].routeId, null);
    assert.equal(uses['c-b'].quantity, 4);
    assert.equal(usesIn(read([routed], GM), 'routed')['c-b'].routeId, 'c-y');
  });

  it('names no route where the mode awards no group by the set', () => {
    const plain = system('s1', library, { resolutionMode: 'simple' });
    const listing = world({ systems: [plain], entries: [entry(routed)] })();
    assert.equal(usesIn(listing, 'routed')['c-a'].routeId, null);
  });

  it('never names a hidden result as a route, even where the recipe names it otherwise', () => {
    const named = recipe('named', 's1', {
      ingredientSets: [
        { ...set('one', group(need('c-a'))), resultGroupId: 'g1' },
        { ...set('two', group(need('c-b', 4), need('c-y'))), resultGroupId: 'g2' },
      ],
      resultGroups: routed.resultGroups,
    });
    const uses = usesIn(read([named]), 'named');
    assert.ok(Object.hasOwn(uses, 'c-y'), 'the hidden component is named as an ingredient');
    assert.equal(uses['c-b'].routeId, null);
    assert.equal(usesIn(read([named], GM), 'named')['c-b'].routeId, 'c-y');
  });

  it('names no component the listing does not, as an alternative or a route', () => {
    const dangling = recipe('dangling', 's1', {
      ingredientSets: [set('a', group(need('c-gone'), need('c-a')))],
      resultGroups: outputs(made('c-x')),
    });
    const listing = read([dangling, routed]);
    assert.deepEqual(usesIn(listing, 'dangling')['c-a'].alternativeTo, []);
    const listed = new Set(ids(listing));
    for (const row of listing.summaries) {
      for (const [id, how] of Object.entries(row.componentUses)) {
        const named = [id, ...(how.alternativeTo ?? []), ...(how.routeId ? [how.routeId] : [])];
        assert.ok(
          named.every((each) => listed.has(each)),
          `${row.id} names only listed components`
        );
      }
    }
    assert.ok(!JSON.stringify(listing.summaries).includes('c-gone'));
    assert.ok(!JSON.stringify(listing.summaries).includes('c-y'), 'no hidden result as a route');
  });
});

describe('component index: how each made component is given', () => {
  const library = ['c-a', 'c-x', 'c-y', 'c-z'].map((id) => comp(id));
  const plain = system('s1', library);
  const read = (recipes, systems = [plain], viewer = PLAYER) =>
    world({ systems, entries: recipes.map((value) => entry(value)) })(viewer);
  const makesIn = (listing, id) => summaryOf(listing, id).componentMakes;
  const giving = (id, systemId, resultGroups) =>
    recipe(id, systemId, { ingredientSets: [set('a', group(need('c-a')))], resultGroups });

  it('says "always" only of what every craft gives, with its fixed amount', () => {
    const sure = giving('sure', 's1', outputs(made('c-x', { quantity: 2 })));
    const choice = giving('choice', 's1', outputs({ id: 'pick', alternatives: [made('c-y')] }));
    // A rolled amount keeps the authored `quantity` it falls back to, as the model stores it.
    const rolled = giving(
      'rolled',
      's1',
      outputs(made('c-x', { quantity: 1, quantityFormula: '1d4' }))
    );
    const listing = read([sure, choice, rolled]);
    assert.deepEqual(makesIn(listing, 'sure'), { 'c-x': { quantity: 2, always: true } });
    assert.equal(makesIn(listing, 'choice')['c-y'].always, false, 'a choice');
    assert.deepEqual(makesIn(listing, 'rolled')['c-x'], { quantity: null, always: false });
  });

  it('says "can make" in every mode where an outcome, a check or a count decides', () => {
    const checks = {
      rolled: { craftingCheck: { simple: { rollFormula: '1d20' }, routed: {}, progressive: {} } },
      counted: {
        craftingCheck: {
          simple: { evaluation: { product: 'count' } },
          routed: {},
          progressive: {},
        },
      },
      routedByCheck: { resolutionMode: 'routedByCheck' },
      progressive: { resolutionMode: 'progressive' },
      alchemy: { resolutionMode: 'alchemy' },
      iterative: { resolutionMode: 'iterative' },
    };
    for (const [id, extra] of Object.entries(checks)) {
      const listing = read(
        [giving('one', id, outputs(made('c-x', { quantity: 2 })))],
        [system(id, library, extra)]
      );
      assert.deepEqual(makesIn(listing, 'one')['c-x'], { quantity: 2, always: false }, id);
    }
  });

  it('says "always" only of the group the engine awards, in simple mode the first success', () => {
    const groups = [
      { id: 'fail', name: 'Fail', role: 'failure', checkOutcomeIds: [], results: [made('c-z')] },
      { id: 'won', name: 'Won', checkOutcomeIds: ['stale'], results: [made('c-x')] },
      { id: 'more', name: 'More', checkOutcomeIds: [], results: [made('c-y')] },
    ];
    const given = makesIn(read([giving('groups', 's1', groups)]), 'groups');
    assert.equal(given['c-x'].always, true, 'a tier left over from another mode is not read');
    assert.equal(given['c-y'].always, false, 'a second group is never awarded');
    assert.equal(given['c-z'].always, false, 'the failure group comes only on a failure');
  });

  it('says a route can make its result, not that it always does', () => {
    const routes = recipe('routes', 's3', {
      ingredientSets: [
        { ...set('one', group(need('c-a'))), resultGroupId: 'g1' },
        { ...set('two', group(need('c-a'))), resultGroupId: 'g2' },
      ],
      resultGroups: [
        { id: 'g1', name: 'One', checkOutcomeIds: [], results: [made('c-x')] },
        { id: 'g2', name: 'Two', checkOutcomeIds: [], results: [made('c-y')] },
      ],
    });
    const mapped = system('s3', library, { resolutionMode: 'routedByIngredients' });
    const given = makesIn(read([routes], [mapped]), 'routes');
    assert.equal(given['c-x'].always, false);
    assert.equal(given['c-y'].always, false);
    const one = recipe('one', 's3', {
      ingredientSets: [{ ...set('only', group(need('c-a'))), resultGroupId: 'g2' }],
      resultGroups: [
        { id: 'g1', name: 'One', checkOutcomeIds: [], results: [made('c-x')] },
        { id: 'g2', name: 'Two', checkOutcomeIds: [], results: [made('c-y')] },
      ],
    });
    const routedOnce = makesIn(read([one], [mapped]), 'one');
    assert.equal(routedOnce['c-y'].always, true, 'the one set always takes its route');
    assert.equal(routedOnce['c-x'].always, false, 'a group no set leads to');
  });

  it('gives a hidden result nothing, and never lets it change what a shown one reads', () => {
    const mixed = giving(
      'mixed',
      's1',
      outputs(made('c-x'), made('c-y', { disclosure: HIDDEN, quantity: 3 }))
    );
    const player = makesIn(read([mixed]), 'mixed');
    assert.deepEqual(Object.keys(player), ['c-x']);
    assert.deepEqual(player['c-x'], makesIn(read([mixed], [plain], GM), 'mixed')['c-x']);
    assert.ok(!JSON.stringify(read([mixed]).summaries).includes('c-y'));
  });
});

describe('component index: one identity across systems', () => {
  const herb = (category) => comp('c-herb', { category });
  const s1 = system('s1', [herb('Herbs')]);
  const s2 = system('s2', [herb('Herbs')], {
    componentCategoryTree: { parents: {}, disabled: [], order: {} },
  });
  const one = recipe('one', 's1', {
    ingredientSets: [set('a', group(need('c-herb', 2)))],
    resultGroups: outputs(made('c-herb')),
  });
  const two = recipe('two', 's2', {
    ingredientSets: [set('a', group(need('c-herb')))],
    resultGroups: outputs(made('c-herb')),
  });

  it('gives a component two systems share one entry that both recipes name', () => {
    const listing = world({ systems: [s1, s2], entries: [entry(one), entry(two)] })();
    assert.deepEqual(ids(listing), ['c-herb']);
    assert.deepEqual(summaryOf(listing, 'one').usesComponentIds, ['c-herb']);
    assert.deepEqual(summaryOf(listing, 'two').usesComponentIds, ['c-herb']);
  });

  it('counts held stock once across systems and across every source', () => {
    const crafter = { id: 'a1', items: [held('c-herb', 3), held('c-herb', 2)] };
    const helper = { id: 'a2', items: [held('c-herb', 4)] };
    const listing = world({
      systems: [s1, s2],
      entries: [entry(one), entry(two)],
      actors: [crafter, helper, crafter],
    })();
    assert.equal(listing.components[0].held, 9);
  });

  it('walks the character inventory once, not once per system or recipe', () => {
    let reads = 0;
    const crafter = {
      id: 'a1',
      get items() {
        reads += 1;
        return [held('c-herb', 3)];
      },
    };
    world({ systems: [s1, s2], entries: [entry(one), entry(two)], actors: [crafter] })();
    assert.equal(reads, 1);
  });

  it('reads zero held without a character', () => {
    assert.equal(world({ systems: [s1], entries: [entry(one)] })().components[0].held, 0);
  });

  it('nests under a parent only where every system placing the category agrees', () => {
    const together = world({
      systems: [s1, system('s3', [herb('Herbs')])],
      entries: [
        entry(one),
        entry(recipe('x', 's3', { ingredientSets: [set('a', group(need('c-herb')))] })),
      ],
    })();
    assert.equal(together.components[0].categoryParent, 'Plants');
    const apart = world({ systems: [s1, s2], entries: [entry(one), entry(two)] })();
    assert.equal(apart.components[0].category, 'Herbs');
    assert.equal(apart.components[0].categoryParent, '');
  });

  it('answers the same entry whichever system the listing meets first', () => {
    const other = system('s2', [comp('c-herb', { name: 'Other name', category: 'Plants' })]);
    const crafter = { id: 'a1', items: [held('c-herb', 3)] };
    const read = (entries) => world({ systems: [s1, other], entries, actors: [crafter] })();
    const forward = read([entry(one), entry(two)]);
    const backward = read([entry(two), entry(one)]);
    assert.deepEqual(backward.components, forward.components);
    assert.equal(forward.components[0].name, 'Name c-herb');
    assert.equal(forward.components[0].held, 3);
  });

  it('files an uncategorised component under the general bucket with no parent', () => {
    const plain = system('s1', [comp('c-plain')]);
    const row = recipe('p', 's1', { ingredientSets: [set('a', group(need('c-plain')))] });
    const [component] = world({ systems: [plain], entries: [entry(row)] })().components;
    assert.equal(component.category, 'general');
    assert.equal(component.categoryParent, '');
    assert.deepEqual(
      Object.keys(component).toSorted(byCode),
      [
        'categoryLabel',
        'categoryParent',
        'categoryRank',
        'category',
        'held',
        'id',
        'img',
        'name',
      ].toSorted(byCode)
    );
  });
});
