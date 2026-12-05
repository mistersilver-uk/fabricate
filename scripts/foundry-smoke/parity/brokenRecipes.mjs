/**
 * The faulty Forgecraft recipes G37–G41 open. Each is two steps, like the prototype's review states
 * on the two-step Forge a Longsword: step 1 carries the fault and step 2 is a valid copy with its
 * own success rule. `brokenRecipeSpecs` builds them in Node; `seedBrokenRecipes` is the
 * `page.evaluate` body that creates them.
 */

const SHAPE_RULE = Object.freeze({ source: 'counter', counterId: 'shape', op: '>=', value: 40 });

/** The specs by row key, each with `steps: [faulty, copy]` and recipe-wide counters. */
export function brokenRecipeSpecs({ iron, horseshoe }) {
  const ingredientSets = [
    {
      ingredientGroups: [
        {
          name: 'Iron ingot',
          options: [{ quantity: 1, match: { type: 'component', componentId: iron } }],
        },
      ],
    },
  ];
  const produce = [
    {
      name: 'Horseshoe',
      producedWhen: [{ end: 'success', rules: [] }],
      results: [{ componentId: horseshoe, quantity: 1 }],
    },
  ];
  const config = (extra = {}) => ({
    actions: { mode: 'only', actionIds: ['hammer'] },
    hiddenCounterIds: [],
    lockedCounterIds: [],
    success: [{ ...SHAPE_RULE }],
    failure: [],
    ...extra,
  });
  // Step 2 copies step 1's inputs and results, and takes the valid configuration step 1 broke.
  const steps = (faulty, { resultGroups = produce, copy = config() } = {}) =>
    [
      { id: 's1', name: 'Shape the shoe', iterative: faulty },
      { id: 's2', name: 'Finish the shoe', iterative: copy },
    ].map((step) => ({ ...step, ingredientSets, resultGroups }));
  const shape = [{ counterId: 'shape', start: 0, visible: true, target: 40 }];
  return {
    empty: {
      name: 'Parity: empty step',
      iterative: { counters: [] },
      // The recipe tracks no counter, so step 2 ends on a session count instead.
      steps: steps(config({ actions: { mode: 'only', actionIds: [] }, success: [] }), {
        copy: config({ success: [{ source: 'sessionCount', op: '>=', value: 3 }] }),
      }),
    },
    bounds: {
      name: 'Parity: bad bounds',
      iterative: {
        counters: [{ counterId: 'heat', start: 90, visible: true, max: 80 }, ...shape],
      },
      steps: steps(config()),
    },
    missing: {
      name: 'Parity: missing counter',
      iterative: { counters: shape },
      steps: steps(config({ success: [{ ...SHAPE_RULE, counterId: 'fit' }] })),
    },
    nothing: {
      name: 'Parity: produces nothing',
      iterative: { counters: shape },
      steps: steps(config(), { resultGroups: [] }),
    },
  };
}

/**
 * Create each of `specs` in `systemId`, incomplete and silently; answers their names by key.
 * Playwright sends this body to the page as source text, so it may reach only `game` and
 * built-ins: no module-scope name.
 */
export async function seedBrokenRecipes({ systemId, specs }) {
  const rm = game.fabricate.getRecipeManager();
  const names = {};
  for (const [key, spec] of Object.entries(specs)) {
    try {
      await rm.createRecipe(
        { craftingSystemId: systemId, img: 'icons/svg/item-bag.svg', ...spec },
        { allowIncomplete: true, notify: false }
      );
    } catch (error) {
      throw new Error(`the broken recipe ${key} was not created: ${error?.message ?? error}`, {
        cause: error,
      });
    }
    names[key] = spec.name;
  }
  return names;
}
