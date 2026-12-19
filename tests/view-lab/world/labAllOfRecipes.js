/**
 * The rail's All-of fixtures: Smithing recipes whose band offers an option spending two components
 * together. The held haft and leather meet the first; silver ore is held by nobody, so the second
 * recipe's All-of reads short, and the third holds no option it can fund at all. The fourth spends
 * every steel ingot on a fixed requirement above two bands, so its All-of reads short through
 * claims; only Brenna holds steel ingots, so pooling every character's stock changes nothing.
 * `recipe` is the lab's recipe factory, passed in by `labContent.js`, which spreads these beside its
 * other Smithing recipes.
 */
export function labAllOfRecipes({ recipe, systemId }) {
  return [
    recipe(
      'sm-r-allof-met',
      'Wrap a Hafted Axe',
      systemId,
      'weapons/swords/sword-guard-worn.webp',
      {
        description: 'A haft and a leather strip together, or a deep sapphire instead.',
        categories: ['Weaponsmithing'],
        ingredientSets: [
          {
            id: 'sm-set-allof-met',
            name: 'Hafted stock',
            ingredientGroups: [
              {
                id: 'sm-set-allof-met-g1',
                name: 'Grip',
                options: [
                  {
                    allOf: [
                      { componentId: 'sm-oak-haft', quantity: 1 },
                      { componentId: 'sm-leather', quantity: 1 },
                    ],
                  },
                  { componentId: 'sm-sapphire', quantity: 1 },
                ],
              },
            ],
          },
        ],
        resultGroups: [{ id: 'rg', results: [{ componentId: 'sm-dagger', quantity: 1 }] }],
        check: { enabled: true, rollFormula: '1d20 + @prof', thresholds: { success: 15 } },
      }
    ),
    recipe(
      'sm-r-allof-short',
      'Wrap a Silvered Axe',
      systemId,
      'weapons/swords/sword-guard-worn.webp',
      {
        description: 'Coal alone will do; a haft with silver ore is the finer way.',
        categories: ['Weaponsmithing'],
        ingredientSets: [
          {
            id: 'sm-set-allof-short',
            name: 'Silvered stock',
            ingredientGroups: [
              {
                id: 'sm-set-allof-short-g1',
                name: 'Binding',
                options: [
                  { componentId: 'sm-coal', quantity: 1 },
                  {
                    allOf: [
                      { componentId: 'sm-oak-haft', quantity: 1 },
                      { componentId: 'sm-silver-ore', quantity: 1 },
                    ],
                  },
                ],
              },
            ],
          },
        ],
        resultGroups: [{ id: 'rg', results: [{ componentId: 'sm-dagger', quantity: 1 }] }],
        check: { enabled: true, rollFormula: '1d20 + @prof', thresholds: { success: 15 } },
      }
    ),
    recipe(
      'sm-r-allof-none',
      'Wrap a Moonsilver Axe',
      systemId,
      'weapons/swords/sword-guard-worn.webp',
      {
        description: 'Silver ore either way, and nobody holds any.',
        categories: ['Weaponsmithing'],
        ingredientSets: [
          {
            id: 'sm-set-allof-none',
            name: 'Moonsilver stock',
            ingredientGroups: [
              {
                id: 'sm-set-allof-none-g1',
                name: 'Inlay',
                options: [
                  { componentId: 'sm-silver-ore', quantity: 2 },
                  {
                    allOf: [
                      { componentId: 'sm-oak-haft', quantity: 1 },
                      { componentId: 'sm-silver-ore', quantity: 1 },
                    ],
                  },
                ],
              },
            ],
          },
        ],
        resultGroups: [{ id: 'rg', results: [{ componentId: 'sm-dagger', quantity: 1 }] }],
        check: { enabled: true, rollFormula: '1d20 + @prof', thresholds: { success: 15 } },
      }
    ),
    recipe(
      'sm-r-allof-claimed',
      'Wrap a Bound Axe',
      systemId,
      'weapons/swords/sword-guard-worn.webp',
      {
        description:
          'Every steel ingot goes into the head, so the grip takes coal; then a whetstone or a ruby.',
        categories: ['Weaponsmithing'],
        ingredientSets: [
          {
            id: 'sm-set-allof-claimed',
            name: 'Bound stock',
            ingredientGroups: [
              {
                id: 'sm-set-allof-claimed-g1',
                name: 'Head',
                options: [{ componentId: 'sm-steel-ingot', quantity: 4 }],
              },
              {
                id: 'sm-set-allof-claimed-g2',
                name: 'Grip',
                options: [
                  {
                    allOf: [
                      { componentId: 'sm-steel-ingot', quantity: 1 },
                      { componentId: 'sm-leather', quantity: 1 },
                    ],
                  },
                  { componentId: 'sm-coal', quantity: 1 },
                ],
              },
              {
                id: 'sm-set-allof-claimed-g3',
                name: 'Edge',
                options: [
                  { componentId: 'sm-whetstone', quantity: 1 },
                  { componentId: 'sm-ruby', quantity: 1 },
                ],
              },
            ],
          },
        ],
        resultGroups: [{ id: 'rg', results: [{ componentId: 'sm-dagger', quantity: 1 }] }],
        check: { enabled: true, rollFormula: '1d20 + @prof', thresholds: { success: 15 } },
      }
    ),
  ];
}
