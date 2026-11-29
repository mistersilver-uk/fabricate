/**
 * `ToggleCard`'s switch described by its sub line in Fabricate's own use (issue 2892), mounted
 * directly with the in-app props the published seam does not take: a non-blank `sub` is the
 * switch's `aria-describedby`, disabled too, and a non-blank `toggleTitle` keeps the native title
 * as the description and writes none. An unavailable switch keeps its tab stop and refuses the
 * press. The root's raw class attribute is byte-identical to what the card wrote before it took a
 * tone whenever it is given none.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-toggle-card-description-',
  compiledModules: [
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/ToggleCard.svelte',
  ],
  componentPath: 'src/ui/svelte/components/ToggleCard.svelte',
});

const SUB = 'Recipes and salvage in this system can require it.';

before(() => harness.setup());
after(() => harness.teardown());

/** The switch and the sub line of a card mounted with `props`. */
async function cardWith(props) {
  const target = await harness.mount({ title: 'Enabled', on: true, ...props });
  return {
    toggle: target.querySelector('button'),
    subLine: target.querySelector('.manager-recipe-status-sub'),
  };
}

describe('ToggleCard in Fabricate’s own windows', () => {
  for (const disabled of [false, true]) {
    it(`describes the ${disabled ? 'disabled' : 'enabled'} switch by its sub line`, async () => {
      const { toggle, subLine } = await cardWith({ sub: SUB, disabled });
      assert.ok(subLine.id, 'the sub line has an id');
      assert.equal(toggle.getAttribute('aria-describedby'), subLine.id);
      assert.equal(toggle.disabled, disabled);
    });
  }

  it('keeps an unavailable switch focusable and described, and refuses its press', async () => {
    const presses = [];
    const { toggle, subLine } = await cardWith({
      sub: SUB,
      unavailable: true,
      onToggle: (next) => {
        presses.push(next);
      },
    });
    assert.equal(toggle.disabled, false, 'never natively disabled, so it keeps its tab stop');
    assert.equal(toggle.getAttribute('aria-disabled'), 'true');
    assert.ok(toggle.classList.contains('is-disabled'), toggle.className);
    assert.equal(toggle.getAttribute('aria-describedby'), subLine.id);
    toggle.focus();
    assert.ok(document.activeElement === toggle, 'it takes focus');
    toggle.click();
    assert.deepEqual(presses, [], 'the press is refused');
  });

  it('writes neither aria-disabled nor the disabled face on an available switch', async () => {
    const presses = [];
    const { toggle } = await cardWith({
      onToggle: (next) => {
        presses.push(next);
      },
    });
    assert.ok(!toggle.hasAttribute('aria-disabled'));
    assert.ok(!toggle.classList.contains('is-disabled'), toggle.className);
    toggle.click();
    assert.deepEqual(presses, [false]);
  });

  it('keeps a toggleTitle as the switch’s description and writes no aria-describedby', async () => {
    const reason = 'Save this Tool before changing its enabled state.';
    const { toggle, subLine } = await cardWith({ sub: SUB, toggleTitle: reason, disabled: true });
    assert.equal(toggle.getAttribute('title'), reason);
    assert.ok(!toggle.hasAttribute('aria-describedby'), 'the title is not displaced');
    assert.ok(!subLine.hasAttribute('id'));
  });

  it('describes it by its sub line again once the toggleTitle is blank', async () => {
    const { toggle, subLine } = await cardWith({ sub: SUB, toggleTitle: '' });
    assert.ok(!toggle.hasAttribute('title'));
    assert.equal(toggle.getAttribute('aria-describedby'), subLine.id);
  });
});

/** The raw `class` attribute of an on card mounted with `props`. */
async function rootClassOf(props) {
  const target = await harness.mount({ title: 'Enabled', on: true, ...props });
  return target.querySelector('.manager-recipe-status-card').getAttribute('class');
}

describe('ToggleCard’s root class attribute with no tone', () => {
  const NO_TONE = [
    ['omitted', {}],
    ['empty', { tone: '' }],
    ['neutral', { tone: 'neutral' }],
    ['unknown', { tone: 'danger' }],
    ['a prototype name', { tone: 'constructor' }],
    ['a non-string', { tone: 7 }],
  ];
  // The string the card wrote before it took a tone: the variant, or nothing, between two spaces.
  const WRITTEN = [
    ['no variant', {}, 'fabricate-toggle-card manager-recipe-status-card  is-on'],
    [
      'an empty variant',
      { variant: '' },
      'fabricate-toggle-card manager-recipe-status-card  is-on',
    ],
    [
      'an undefined variant, off',
      { variant: undefined, on: false },
      'fabricate-toggle-card manager-recipe-status-card  is-off',
    ],
    [
      'is-enabled',
      { variant: 'is-enabled' },
      'fabricate-toggle-card manager-recipe-status-card is-enabled is-on',
    ],
    [
      'is-info, off',
      { variant: 'is-info', on: false },
      'fabricate-toggle-card manager-recipe-status-card is-info is-off',
    ],
  ];
  for (const [variantClaim, variantProps, written] of WRITTEN) {
    for (const [toneClaim, toneProps] of NO_TONE) {
      it(`writes the same bytes for ${variantClaim} when the tone is ${toneClaim}`, async () => {
        assert.equal(await rootClassOf({ ...variantProps, ...toneProps }), written);
      });
    }
  }

  it('writes the tone class once beside a variant of its own, and only for a tone', async () => {
    assert.equal(
      await rootClassOf({ variant: 'is-info', tone: 'locked' }),
      'fabricate-toggle-card manager-recipe-status-card is-info is-locked is-on'
    );
    assert.equal(
      await rootClassOf({ tone: 'locked', on: false }),
      'fabricate-toggle-card manager-recipe-status-card is-locked is-off'
    );
  });
});
