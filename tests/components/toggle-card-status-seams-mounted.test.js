/** `ToggleCard` mounted directly, for the two props only the Overview status cards pass. */
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// ToggleCard mounted directly, to constrain the two props only the Overview status cards pass.
// `ComponentEditView` passes neither, so without this they would be unverified seams — present,
// but not proven to emit anything.
const cardHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-toggle-card-',
  rawModules: [],
  compiledModules: [
    // `ToggleCard` composes the shared switch.
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/ToggleCard.svelte',
  ],
  componentPath: 'src/ui/svelte/components/ToggleCard.svelte',
});

describe('ToggleCard — the Overview status-card seams', () => {
  before(() => cardHarness.setup());
  after(() => cardHarness.teardown());

  const mountCard = (overrides = {}) =>
    cardHarness.mount({ title: 'Enabled', sub: 'Craftable by players', on: true, ...overrides });

  it('toggleTitle emits a tooltip on the SWITCH, not on the card', async () => {
    // The Overview Enabled card's conditional tooltip is the only explanation a GM gets
    // for a validation-disabled switch. Named `toggleTitle` because `title` is already
    // the card heading — a collision the Overview card would otherwise hit.
    const target = await mountCard({
      toggleTitle: 'Resolve the issues on the Validation tab.',
      disabled: true,
    });
    const button = target.querySelector('button.fabricate-toggle');
    assert.equal(button.getAttribute('title'), 'Resolve the issues on the Validation tab.');
    assert.equal(button.disabled, true);
    assert.equal(
      target.querySelector('.manager-recipe-status-card').getAttribute('title'),
      null,
      'the tooltip lands on the control, not the card'
    );
    cardHarness.remount();
  });

  it('an empty toggleTitle emits NO title attribute', async () => {
    const target = await mountCard();
    assert.equal(target.querySelector('button.fabricate-toggle').hasAttribute('title'), false);
    cardHarness.remount();
  });

  it('subDataAttr emits the sub-line hook the Locked card needs', async () => {
    // Mirrors `data-recipe-locked-state` on the Overview Locked card.
    const target = await mountCard({ subDataAttr: 'data-recipe-locked-state' });
    assert.ok(
      target.querySelector('.manager-recipe-status-sub[data-recipe-locked-state]'),
      'the hook lands on the sub-line'
    );
    cardHarness.remount();
  });

  it('an unset subDataAttr adds no stray attribute', async () => {
    const target = await mountCard();
    const sub = target.querySelector('.manager-recipe-status-sub');
    assert.deepEqual(
      [...sub.attributes].map((a) => a.name).sort((x, y) => x.localeCompare(y)),
      ['class', 'id'],
      'the sub-line carries only its class and the id the switch is described by'
    );
    cardHarness.remount();
  });

  /*
   * The one assertion in this repository that reads the status card's rendered root.
   */
  it('writes `fabricate-toggle-card` first on its root div, ahead of its own card class', async () => {
    const target = await mountCard({ variant: 'is-enabled' });
    const card_ = target.querySelector('.manager-recipe-status-card');
    assert.ok(Boolean(card_), 'the primitive must render its root at all');
    assert.equal(card_.tagName.toLowerCase(), 'div');
    assert.equal(
      card_.className.replaceAll(/ ?svelte-[a-z0-9]+/g, ''),
      'fabricate-toggle-card manager-recipe-status-card is-enabled is-on',
      'the root must carry the primitive`s own namespace class FIRST -- every re-rooted rule in ' +
        '`styles/fabricate.css` names it as the leading compound -- then the card`s own class, ' +
        'then the caller`s variant, then the on/off state'
    );
    cardHarness.remount();
  });

  it('writes it on the ROOT div and not on the copy column inside it', async () => {
    // THE MUTATION CONTROL'S TARGET, stated as an assertion so the control has something to flip.
    const target = await mountCard();
    const copy = target.querySelector('.manager-recipe-status-copy');
    assert.ok(Boolean(copy), 'the copy column must render, or this control has no subject');
    assert.ok(
      !copy.classList.contains('fabricate-toggle-card'),
      'the copy column carries the family root, which belongs on the card`s own root div: every ' +
        'rule in the sheet roots at it as an ancestor of this column, so a root here matches ' +
        'nothing the column contains'
    );
    assert.ok(
      Boolean(copy.closest('.fabricate-toggle-card')),
      'and the column must still sit UNDER the root, which is the relationship the sheet encodes'
    );
    cardHarness.remount();
  });

  it('the switch it COMPOSES keeps its own root and takes none of this family`s', async () => {
    // The card owns the glyph, the copy and the state class; `StatusToggle` owns the track.
    const target = await mountCard();
    const button = target.querySelector('button.fabricate-toggle');
    assert.ok(Boolean(button), 'the composed switch must render');
    assert.ok(
      button.classList.contains('fabricate-toggle'),
      'the switch keeps `StatusToggle`s own namespace root'
    );
    assert.ok(
      !button.classList.contains('fabricate-toggle-card'),
      'and it must not gain this family`s: a rule reaching the switch from the card`s root is ' +
        'gated on the Toggle entry and has no re-rooting form that satisfies both'
    );
    assert.ok(
      Boolean(button.closest('.fabricate-toggle-card')),
      'while still sitting under the card, which is what makes the two families NESTED rather ' +
        'than co-rooted'
    );
    cardHarness.remount();
  });

  it('the switch carries aria-pressed and no role=switch', async () => {
    const on = await mountCard({ on: true });
    assert.equal(on.querySelector('button.fabricate-toggle').getAttribute('aria-pressed'), 'true');
    cardHarness.remount();
    const off = await mountCard({ on: false });
    const button = off.querySelector('button.fabricate-toggle');
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.equal(button.getAttribute('role'), null, 'the repo uses no role=switch anywhere');
    cardHarness.remount();
  });
});
