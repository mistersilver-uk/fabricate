/** A keyboard-only Craft on the recipe header opens its roll prompt in the window it started from. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const HEADER = 'src/ui/svelte/apps/crafting/RecipeDetailHeader.svelte';
const HOST = 'src/ui/svelte/apps/crafting/rollPromptHost.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-roll-prompt-origin-',
  rawModules: [...CRAFTING_APP_RAW_MODULES, HOST, 'src/ui/theme.js'],
  compiledModules: [...CRAFTING_APP_COMPILED_MODULES, HEADER],
  componentPath: HEADER,
  rootClass: 'fabricate-app',
});

describe('roll prompt origin (mounted)', () => {
  before(() => harness.setup());
  after(() => harness.teardown());

  it('hosts a keyboard-activated Craft in its own window with no root focused or hovered', async () => {
    const { openRollPromptModal } = await harness.loadRawModule(HOST);
    const targets = [];
    const prompt = () =>
      openRollPromptModal(
        {},
        {
          doc: document,
          loadComponent: async () => ({ default: 'RollPrompt' }),
          mountComponent: (component, { target, props }) => {
            targets.push(target);
            props.onDismiss();
            return {};
          },
          unmountComponent: () => {},
        }
      );
    let settled;
    const root = await harness.mount({
      recipe: { id: 'r1', name: 'Horseshoe' },
      craftLabel: 'Craft',
      onCraft: () => {
        // The Craft button disables itself, so focus leaves the window before the prompt opens.
        document.activeElement?.blur?.();
        settled = Promise.resolve().then(prompt);
        return settled;
      },
    });
    const button = root.querySelector(':scope [data-recipe-header] [data-crafting-craft]');
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    await settled;

    assert.ok(!root.matches(':hover'), 'the pointer rests outside the window');
    assert.ok(document.activeElement === document.body, 'focus is nowhere when the prompt opens');
    assert.equal(targets.length, 1);
    assert.ok(targets[0] === root, 'the prompt hosts in the window the Craft started from');
    assert.ok(
      !document.querySelector('.fabricate-standalone-overlay'),
      'no standalone layer opened'
    );
  });
});
