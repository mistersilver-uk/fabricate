/** The Crafting Action delete confirmation names each recipe whose difficulty override names it. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { confirmActionDelete } from '../src/ui/svelte/apps/manager/iterative/iterativeDeleteConfirm.js';
import { actionUses } from '../src/ui/svelte/apps/manager/iterative/iterativeLibraryModel.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const text = (key) => createKeyedI18n({ fillSlots: true }).localize(key);
const DELETE = 'FABRICATE.Admin.Manager.Iterative';
/** The dialog markup escapes the quotes in a keyed token's data. */
const html = (copy) => copy.replaceAll('"', '&quot;');
const line = (key, data = undefined) => html(rendered(`${DELETE}.${key}`, data));
const list = (items) => `<ul data-iterative-delete-uses="action">${items.join('')}</ul>`;
const LIBRARY = { actions: [{ id: 'hammer', label: 'Hammer' }] };
const overriding = (id, name, actionId = 'hammer') => ({
  id,
  name,
  iterative: { counters: [], actionDifficulty: [{ actionId, difficulty: { dc: 14 } }] },
});
const RECIPES = [
  overriding('r-blade', 'Blade'),
  overriding('r-axe', 'Axe', 'stoke'),
  overriding('r-shield', ' Shield '),
  { id: 'r-plain', name: 'Plain', iterative: { counters: [], actionDifficulty: 'kept' } },
];

/** The dialog content a confirmation shows, as keyed copy. */
async function confirmContent(uses) {
  let content = '';
  const confirmDialog = async (options) => {
    content = options.content;
    return true;
  };
  const confirmed = await confirmActionDelete({
    confirmDialog,
    text,
    action: { id: 'hammer', label: 'Hammer' },
    uses,
  });
  return { confirmed, content };
}

describe('actionUses overrides', () => {
  it('names each recipe whose override names the action, in recipe order', () => {
    assert.deepEqual(actionUses(LIBRARY, RECIPES, 'hammer').overrides, [
      { recipeId: 'r-blade', recipeName: 'Blade' },
      { recipeId: 'r-shield', recipeName: 'Shield' },
    ]);
    assert.deepEqual(actionUses(LIBRARY, RECIPES, 'quench').overrides, []);
  });
});

describe('confirmActionDelete', () => {
  it('lists the recipes whose overrides name the action, and counts them', async () => {
    const { confirmed, content } = await confirmContent(actionUses(LIBRARY, RECIPES, 'hammer'));
    assert.equal(confirmed, true);
    const override = (recipe) => `<li>${line('UseDifficultyOverride', { recipe })}</li>`;
    assert.equal(
      content,
      `<p>${line('DeleteActionUsed', { name: 'Hammer', count: '2' })}</p>` +
        list([override('Blade'), override('Shield')]) +
        `<p>${line('DeleteActionConsequence')}</p>`
    );
  });

  it('counts a Modifier that only names the action, with the used-one lead', async () => {
    const library = {
      ...LIBRARY,
      actionAdjustments: [
        {
          id: 'thrift',
          name: 'Thrift',
          op: 'subtract',
          target: 'cost',
          counterId: 'heat',
          from: { kind: 'action', actionId: 'hammer' },
          amount: '1',
        },
      ],
    };
    const uses = actionUses(library, [], 'hammer');
    assert.equal(uses.others.length, 1);
    const { confirmed, content } = await confirmContent(uses);
    assert.equal(confirmed, true);
    assert.equal(
      content,
      `<p>${line('DeleteActionUsedOne', { name: 'Hammer' })}</p>` +
        list([`<li>${line('UseAdjustment', { name: 'Thrift' })}</li>`]) +
        `<p>${line('DeleteActionConsequence')}</p>`
    );
  });

  it('confirms an action no recipe overrides with the unused sentence', async () => {
    const { content } = await confirmContent(actionUses(LIBRARY, [], 'hammer'));
    assert.equal(content, `<p>${line('DeleteActionUnused', { name: 'Hammer' })}</p>`);
  });
});
