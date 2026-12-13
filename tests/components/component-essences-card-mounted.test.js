/** The rules editor's Essence contribution card reports quantities and the switch. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  callRecorder,
  componentCardHarness,
  keyedCardFormat,
  keyedCardText,
} from '../helpers/componentEditViewModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = componentCardHarness('ComponentEssencesCard');
const EDIT = 'FABRICATE.Admin.Manager.Component.EssencesEdit';
const muted = (target) => target.querySelector('.manager-muted')?.textContent.trim();
let restoreI18n;

const DRAFT = Object.freeze([
  { id: 'fire', name: 'Fire', icon: '', enabled: true, quantity: 2 },
  { id: 'water', name: 'Water', icon: '', enabled: true, quantity: 0 },
  // Disabled but carried at a positive quantity, so it is still offered.
  { id: 'void', name: 'Void', icon: '', enabled: false, quantity: 1 },
  // Disabled and not carried, so it is withheld.
  { id: 'aether', name: 'Aether', icon: '', enabled: false, quantity: 0 },
]);

async function mountWith(overrides = {}) {
  const { calls, record } = callRecorder();
  const target = await harness.mount({
    text: keyedCardText,
    format: keyedCardFormat,
    systemLabel: 'Alchemy',
    essenceDraft: DRAFT,
    essenceNote: { tone: 'warning', state: 'overridden', icon: 'fas fa-pen', text: 'Overridden' },
    onQuantityChange: record('quantity'),
    onInheritChange: record('inherit'),
    ...overrides,
  });
  return { calls, target };
}

const tile = (target, id) => target.querySelector(`[data-component-edit-essence="${id}"]`);

describe('ComponentEssencesCard', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it('offers the enabled and carried essences, and reports a stepped quantity', async () => {
    const { calls, target } = await mountWith();
    const offered = [...target.querySelectorAll('[data-component-edit-essence]')].map(
      (node) => node.dataset.componentEditEssence
    );
    assert.deepEqual(offered, ['fire', 'water', 'void']);
    assert.equal(
      target.querySelector('.manager-component-rules-card-sub').textContent.trim(),
      rendered(`${EDIT}.Hint`, { count: String(offered.length), system: 'Alchemy' })
    );

    tile(target, 'water').querySelector('[data-stepper-increment]').click();
    tile(target, 'fire').querySelector('[data-stepper-decrement]').click();
    assert.deepEqual(calls, [
      ['quantity', 'water', 1],
      ['quantity', 'fire', 1],
    ]);
    harness.remount();
  });

  it('reports the NEXT inherit value from the switch, and locks the tiles to the world map', async () => {
    const { calls, target } = await mountWith({
      essenceInheritOffered: true,
      essenceInheritStaged: true,
      essenceLocked: true,
      worldEssenceMap: { fire: 5 },
    });
    assert.equal(tile(target, 'fire').querySelector('[data-stepper-input]').value, '5');
    assert.ok(
      tile(target, 'fire').querySelector('[data-stepper-increment]').disabled,
      'a locked tile is inert'
    );
    target.querySelector('[data-scoped-inherit-toggle="essences"]').click();
    assert.deepEqual(calls, [['inherit', false]]);
    harness.remount();
  });

  it('holds the switch and every tile while saving', async () => {
    const { calls, target } = await mountWith({ essenceInheritOffered: true, saving: true });
    const toggle = target.querySelector('[data-scoped-inherit-toggle="essences"]');
    assert.ok(toggle.disabled, 'the switch is inert');
    toggle.click();
    assert.ok(
      [
        ...target.querySelectorAll(':scope [data-component-edit-essence] [data-stepper-increment]'),
      ].every((button) => button.disabled),
      'every tile is inert'
    );
    assert.deepEqual(calls, []);
    harness.remount();
  });

  it('withholds the switch where the world authored no map, and forks its two empty states', async () => {
    const { target } = await mountWith({ essenceDraft: [] });
    assert.ok(!target.querySelector('[data-scoped-inherit-toggle]'), 'no switch is offered');
    assert.equal(muted(target), rendered(`${EDIT}.NoEssences`));
    harness.remount();

    const disabledOnly = await mountWith({ essenceDraft: [DRAFT[3]] });
    assert.equal(muted(disabledOnly.target), rendered(`${EDIT}.NoEnabledEssences`));
    harness.remount();
  });
});
