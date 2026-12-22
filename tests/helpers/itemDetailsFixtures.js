/**
 * A Crafting tab recipe whose rows open item details, shared by the mounted item-details suites:
 * one ingredient, one Tool, an openable output, a veiled one and a plain one.
 */
import { flushSync } from '../../node_modules/svelte/src/index-client.js';

import { craftability, recipe } from './crafting-fixtures.js';

export const entry = (overrides = {}) => ({
  kind: 'ingredient',
  veiled: false,
  discovered: false,
  name: 'Binding Chalk',
  img: null,
  tags: ['reagent'],
  owned: 4,
  description: { mode: 'component', paragraphs: ['Use it dry.'] },
  hint: '',
  ...overrides,
});

export function detailed(itemDetails, overrides = {}) {
  const ingredient = {
    groupId: 'g1',
    componentId: 'c-chalk',
    name: 'Binding Chalk',
    need: 2,
    have: 4,
    satisfied: true,
  };
  const tool = { toolId: 't1', name: 'Anvil', available: true, img: null };
  return recipe({
    ingredientSets: [
      {
        id: 'set-a',
        label: 'Option A',
        craftability: craftability({ ingredientStates: [ingredient], toolStates: [tool] }),
        products: [],
      },
    ],
    result: {
      items: [
        { name: 'Horseshoe', img: null, qty: 4, detailsKey: 'result:r1' },
        {
          name: 'Unknown item',
          img: null,
          glyph: 'fa-solid fa-question',
          qty: 1,
          veiled: true,
          detailsKey: 'result:r2',
        },
        { name: 'Plain', img: null, qty: 1 },
      ],
    },
    itemDetails,
    ...overrides,
  });
}

export const entries = () => ({
  'ingredient:set-a:g1:0': entry(),
  'tool:t1': entry({ kind: 'tool', name: 'Anvil', owned: 1, breakable: true, tags: [] }),
  'result:r1': entry({ kind: 'result', name: 'Horseshoe', owned: 0, resultId: 'r1' }),
  'result:r2': entry({
    kind: 'result',
    name: 'Unknown item',
    veiled: true,
    owned: null,
    tags: [],
    description: { mode: 'none', paragraphs: [] },
    hint: 'A sketch in the margin.',
    resultId: 'r2',
  }),
});

export const services = (store) => ({ crafting: store, craftingSources: null, actorBar: null });
export const modal = () => document.documentElement.querySelector(':scope [data-manager-modal]');
export const press = async (button) => {
  button.click();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
};
