/**
 * The task editor's player preview over any-one-of Tool groups: each Tool switches once, a group
 * member says which group it stands in, and the task lacks tools only when a `toolIds` Tool or a
 * whole group is out of reach.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  previewTools,
  toolsMissing,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskPlayerPreviewModel.js';

import {
  TOOL_DISPLAY_PRECEDENCE_CASES,
  TOOL_PRECEDENCE_MANAGED_ITEMS,
} from './helpers/toolDisplayPrecedenceCases.js';

const LIBRARY = [
  { id: 'pick', label: 'Pickaxe', componentId: 'c-pick' },
  { id: 'shovel', label: 'Shovel', componentId: 'c-shovel' },
  { id: 'lamp', label: 'Lamp', componentId: 'c-lamp' },
  { id: 'saw', label: 'Saw', componentId: 'c-saw', enabled: false },
];
const join = (names) => new Intl.ListFormat(undefined, { type: 'disjunction' }).format(names);
const task = (toolIds, groups) => ({ id: 't', toolIds, toolAlternatives: groups });
const ids = (tools) => tools.map((tool) => tool.id);

describe('the preview tools over any-one-of groups', () => {
  it('lists each Tool once in the editor’s order, a group member naming its alternatives', () => {
    const draft = task(['lamp', 'pick'], [{ id: 'g', toolIds: ['pick', 'shovel'] }]);
    const tools = previewTools(draft, LIBRARY);
    assert.deepEqual(ids(tools), ['pick', 'shovel', 'lamp'], 'groups first, each Tool once');
    assert.equal(tools[0].orNames, '', 'a Tool also required alone is no alternative');
    assert.equal(tools[1].orNames, join(['Pickaxe']));
    assert.equal(tools[2].orNames, '', 'a single Tool belongs to no group');
  });

  it('marks a stale or switched-off member and names the group by what the library holds', () => {
    const draft = task([], [{ id: 'g', toolIds: ['gone', 'saw', 'shovel'] }]);
    const tools = previewTools(draft, LIBRARY);
    assert.deepEqual(
      tools.map(({ id, unavailable }) => [id, unavailable]),
      [
        ['gone', 'deleted'],
        ['saw', 'disabled'],
        ['shovel', null],
      ]
    );
    assert.equal(
      tools[2].orNames,
      '',
      'one usable member is that Tool alone, as the engine reads it'
    );
    const two = previewTools(
      task([], [{ id: 'g', toolIds: ['gone', 'pick', 'saw', 'shovel'] }]),
      LIBRARY
    );
    assert.deepEqual(
      two.map(({ id, orNames }) => [id, orNames]),
      [
        ['gone', ''],
        ['pick', join(['Shovel'])],
        ['saw', ''],
        ['shovel', join(['Pickaxe'])],
      ],
      'only usable members are named'
    );
  });

  it('lacks tools only when a single is out of reach or every member of a group is', () => {
    const draft = task(['lamp'], [{ id: 'g', toolIds: ['gone', 'pick', 'shovel'] }]);
    const tools = previewTools(draft, LIBRARY);
    assert.equal(toolsMissing(draft, tools, []), false, 'a stale first member blocks nothing');
    assert.equal(toolsMissing(draft, tools, ['pick']), false, 'the second member is owned');
    assert.equal(toolsMissing(draft, tools, ['pick', 'shovel']), true, 'no member is owned');
    assert.equal(toolsMissing(draft, tools, ['lamp']), true, 'a single is switched off');
    const disabledOnly = task([], [{ id: 'g', toolIds: ['saw', 'gone'] }]);
    assert.equal(toolsMissing(disabledOnly, previewTools(disabledOnly, LIBRARY), []), true);
  });

  it('names each Tool as every other surface does, so a group reads alike in the editor', () => {
    for (const { id, tool, expectedName, expectedImg } of TOOL_DISPLAY_PRECEDENCE_CASES) {
      const [entry] = previewTools(task([tool.id], []), [tool], TOOL_PRECEDENCE_MANAGED_ITEMS);
      assert.equal(entry.name, expectedName ?? tool.id, `${id}: the name`);
      assert.equal(entry.img || 'icons/svg/item-bag.svg', expectedImg, `${id}: the image`);
    }
  });
});
