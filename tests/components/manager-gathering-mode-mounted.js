/**
 * The task inspector reads the editing task's resolved mode, not its own authored one: a d100 task
 * in a routed system shows no drop inspector, and with no resolved mode, before the world is
 * upgraded, it shows none whatever the task authored.
 */
import assert from 'node:assert/strict';
import { afterEach, before, it } from 'node:test';

import { flushSync, mount, unmount } from 'svelte';

import { managerComponents, settleBetweenTests } from './manager-mounted-shared.js';

let GatheringTaskInspectorComponent;
let mounted;
let target;

/** Whether the inspector draws its d100 drop inspector for this authored and resolved mode. */
function showsDropInspector(authored, resolved) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(GatheringTaskInspectorComponent, {
    target,
    props: {
      editing: true,
      task: { id: 'task-1' },
      // The inspector no longer takes the editing task; an old prop it ignores.
      editingTask: { id: 'task-1', resolutionMode: authored },
      taskResolutionMode: resolved,
      characterModifierSearchTerm: '',
    },
  });
  flushSync();
  const shown = Boolean(target.querySelector('[data-gathering-task-drop-inspector]'));
  unmount(mounted);
  mounted = null;
  target.remove();
  return shown;
}

/** Register these cases in `manager-mounted.test.js`'s one describe. */
export function registerGatheringModeCases() {
  before(async () => {
    ({ GatheringTaskInspectorComponent } = await managerComponents());
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    await settleBetweenTests();
  });

  const CASES = [
    ['d100', 'd100', true],
    ['d100', 'routed', false],
    ['straight', 'd100', true],
    // No resolved mode is a world not yet upgraded: the task's own mode is never read.
    ['d100', null, false],
    ['routed', null, false],
  ];
  for (const [authored, resolved, shown] of CASES) {
    it(`draws the drop inspector off the resolved mode: ${authored} task, resolved ${resolved}`, () => {
      assert.equal(showsDropInspector(authored, resolved), shown);
    });
  }
}
