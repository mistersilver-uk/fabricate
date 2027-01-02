/**
 * The recipe details' Tools card over a tool alternative that needs several Tools together: the
 * option draws as a labelled well of one row per Tool, each with its own state, under the state of
 * the option as a whole. The states come from the domain's own builders, so the card reads what the
 * engine hands it. Copy is never asserted.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  toolAlternativeStandIn,
  toolStatesWithAlternatives,
} from '../../src/models/toolAlternatives.js';
import { craftability } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-io-tool-pair-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/detail/IoTable.svelte',
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const LIBRARY = [
  { id: 'tongs', name: 'Tongs' },
  { id: 'mortar', name: 'Mortar and Pestle' },
  { id: 'alembic', name: 'Alembic' },
];
const GROUP = {
  id: 'g',
  toolIds: ['tongs'],
  allOf: [{ id: 'p', toolIds: ['mortar', 'alembic'] }],
};

/** The Tool states of `GROUP` for a crafter holding `heldIds`, built as the engine builds them. */
function statesHolding(...heldIds) {
  const standIn = toolAlternativeStandIn(GROUP, LIBRARY);
  return toolStatesWithAlternatives([standIn], (tools) =>
    tools.map((tool) => ({
      toolId: tool.id,
      name: tool.name,
      available: heldIds.includes(tool.id),
      needsRepair: false,
    }))
  );
}

const pairIn = (target) =>
  target.querySelector(':scope [data-io-group="tools"] [data-io-tool-group] [data-io-tool-pair]');
const heldOf = (nodes) => [...nodes].map((node) => node.dataset.ioHeld);

describe('the Tools card draws a pair among the alternatives', () => {
  it('lists the Tool and the pair as options, the pair as a well of its Tools', async () => {
    const target = await harness.mount({
      craftability: craftability({ toolStates: statesHolding('mortar') }),
    });
    const group = target.querySelector(':scope [data-io-group="tools"] [data-io-tool-group]');
    const options = group.querySelectorAll(':scope > [data-io-tool-option]');
    assert.equal(options.length, 2, 'the single Tool and the pair');
    const pair = pairIn(target);
    assert.ok(pair, 'the pair is drawn as its own well');
    assert.ok(pair.closest('[data-io-tool-option]'), 'inside its option');
    const members = pair.querySelectorAll('[data-io-tool-member]');
    assert.equal(members.length, 2, 'one row per Tool');
    assert.deepEqual(
      [...members].map((member) => member.querySelector('.crafting-io-name').textContent.trim()),
      ['Mortar and Pestle', 'Alembic']
    );
  });

  it('states each Tool and the pair as a whole, and the pair is held only when both are', async () => {
    const one = await harness.mount({
      craftability: craftability({ toolStates: statesHolding('mortar') }),
    });
    assert.deepEqual(heldOf(pairIn(one).querySelectorAll('[data-io-tool-member]')), [
      'true',
      'false',
    ]);
    assert.equal(pairIn(one).dataset.ioHeld, 'false', 'one of two is not the pair');
    assert.equal(
      one.querySelector('[data-io-tool-group]').closest('[data-io-satisfied]').dataset.ioSatisfied,
      'false'
    );
    harness.remount();

    const both = await harness.mount({
      craftability: craftability({ toolStates: statesHolding('mortar', 'alembic') }),
    });
    assert.deepEqual(heldOf(pairIn(both).querySelectorAll('[data-io-tool-member]')), [
      'true',
      'true',
    ]);
    assert.equal(pairIn(both).dataset.ioHeld, 'true');
    assert.equal(
      both.querySelector('[data-io-tool-group]').closest('[data-io-satisfied]').dataset.ioSatisfied,
      'true',
      'the requirement is met by the pair alone'
    );
    assert.ok(
      pairIn(both).querySelector(':scope .crafting-io-pair-state .manager-chip i.fa-check'),
      'the option’s own chip is marked held'
    );
  });

  it('marks the Tool held and the pair missing when only the Tool is held', async () => {
    const target = await harness.mount({
      craftability: craftability({ toolStates: statesHolding('tongs') }),
    });
    const options = target.querySelectorAll(':scope [data-io-tool-group] > [data-io-tool-option]');
    assert.deepEqual(heldOf(options), ['true', 'false']);
    assert.equal(pairIn(target).dataset.ioHeld, 'false');
  });

  it('heads a lone group with its question and draws its options in the card, with no inner well', async () => {
    const target = await harness.mount({
      craftability: craftability({ toolStates: statesHolding('mortar') }),
    });
    const section = target.querySelector(':scope [data-io-group="tools"]');
    const group = section.querySelector('[data-io-tool-group]');
    assert.equal(group.tagName, 'UL', 'the marker stays on the list');
    assert.ok(!group.closest('.fab-well'), 'the options sit directly in the card');
    assert.match(section.textContent, /Io\.ToolsAnyOfOne/u);
    assert.doesNotMatch(section.textContent, /Io\.Tools(?!AnyOfOne)/u);
  });

  it('keeps the wells when the section holds several requirements', async () => {
    const [group] = statesHolding('mortar');
    const target = await harness.mount({
      craftability: craftability({
        toolStates: [{ name: 'Vise', available: true, toolId: 'vise' }, group],
      }),
    });
    const wrapper = target.querySelector(':scope [data-io-group="tools"] [data-io-tool-group]');
    assert.ok(wrapper.closest('.fab-well'), 'the group keeps its captioned well');
    assert.doesNotMatch(
      target.querySelector(':scope [data-io-group="tools"]').textContent,
      /Io\.ToolsAnyOfOne/u
    );
  });

  it('draws the set’s header as one row: glyph and label left, the set’s state right, named by its tools', async () => {
    const target = await harness.mount({
      craftability: craftability({ toolStates: statesHolding('mortar', 'alembic') }),
    });
    const pair = pairIn(target);
    const head = pair.querySelector(':scope > .crafting-io-pair-head');
    assert.ok(head, 'one header row inside the well');
    assert.ok(head.querySelector(':scope > i.fa-layer-group'), 'the glyph leads the row');
    assert.ok(
      head.querySelector(':scope > .crafting-io-pair-state .manager-chip'),
      'the chip ends it'
    );
    assert.ok(!pair.querySelector('.fab-well-label'), 'the well carries no label of its own');
    assert.equal(pair.getAttribute('role'), 'group');
    const name = pair.getAttribute('aria-label');
    assert.ok(
      name.includes('Mortar and Pestle') && name.includes('Alembic'),
      'the tools tell sets apart'
    );
  });
});
