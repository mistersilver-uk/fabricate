/**
 * All-of Tool alternatives on a gathering task: the start gate and wear reach every Tool of the
 * chosen pair, the listing and the editor's preview read the pair whole, and the manager's Tools
 * editor carries an all-of entry it does not draw.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyGatheringToolStates } from '../src/gatheringToolRuntime.js';
import { presentToolsAvailability, resolveTaskTools } from '../src/systems/gatheringTaskTools.js';
import {
  previewTools,
  toolsMissing,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskPlayerPreviewModel.js';
import { staleToolReferences } from '../src/ui/svelte/apps/manager/gathering-task/taskToolReferences.js';
import {
  editToolRequirement,
  usedToolIds,
} from '../src/ui/svelte/apps/manager/recipe/toolRequirementRows.js';

import {
  gatherTask,
  held,
  matcher,
  PICK,
  SHOVEL,
  start,
  usesOf,
  world,
} from './helpers/gatheringToolAlternativesWorld.js';

const SIEVE = { ...PICK, id: 'tool-sieve', componentId: 'comp-sieve' };
const LIBRARY = [PICK, SHOVEL, SIEVE];
const GROUP = Object.freeze({
  id: 'dig',
  toolIds: ['tool-sieve'],
  allOf: [{ id: 'pair', toolIds: ['tool-pick', 'tool-shovel'] }],
});
const task = () => gatherTask({ toolAlternatives: [GROUP] });
const blockedCodes = (result) => (result.blockedReasons ?? []).map(({ code }) => code);

/** Start with `items` held, Tool-specific authority so each use counts. */
async function startHolding(items, library = LIBRARY) {
  const { engine } = world({
    task: task(),
    library,
    items,
    system: { toolBreakage: { authority: 'toolSpecific' } },
  });
  return start(engine);
}

describe('a gathering task’s pair', () => {
  it('starts only when both Tools of the pair are held, and wears each once', async () => {
    const [pick, shovel] = [held('comp-pick'), held('comp-shovel')];
    assert.deepEqual(blockedCodes(await startHolding([held('comp-pick')])), ['TOOL_BLOCKED']);
    assert.equal((await startHolding([pick, shovel])).accepted, true);
    assert.deepEqual([usesOf(pick), usesOf(shovel)], [1, 1]);
  });

  it('wears only the first held alternative, never the pair beside it', async () => {
    const [sieve, pick, shovel] = [held('comp-sieve'), held('comp-pick'), held('comp-shovel')];
    assert.equal((await startHolding([pick, shovel, sieve])).accepted, true);
    assert.deepEqual([usesOf(sieve), usesOf(pick), usesOf(shovel)], [1, 0, 0]);
  });

  it('drops the pair when one of its Tools is switched off or gone', () => {
    const off = [PICK, { ...SHOVEL, enabled: false }, SIEVE];
    for (const library of [off, [PICK, SIEVE]]) {
      const { environment } = world({ task: task(), library });
      const { tools } = resolveTaskTools({ environment, task: task() });
      assert.deepEqual(
        tools.map((tool) => tool.id),
        ['tool-sieve']
      );
    }
  });

  it('classifies the pair as missing until both are held, and a station must supply both', () => {
    const { environment, system } = world({ task: task(), library: LIBRARY });
    const [standIn] = resolveTaskTools({ environment, task: task() }).tools;
    const [, pair] = standIn.alternatives;
    const state = (items) =>
      classifyGatheringToolStates({
        actor: { items },
        system,
        task: task(),
        tools: [pair],
        craftingSystemManager: matcher,
      })[0].state;
    assert.equal(state([held('comp-pick')]), 'missing');
    assert.equal(state([held('comp-pick'), held('comp-shovel')]), 'present');
    const present = (...toolIds) =>
      presentToolsAvailability({
        tools: [standIn],
        presentTools: { systemId: system.id, toolIds, componentIds: [] },
        system,
        task: task(),
      }).available;
    assert.deepEqual([present('tool-pick'), present('tool-pick', 'tool-shovel')], [false, true]);
  });
});

describe('the gathering task editor', () => {
  const tools = LIBRARY.map((tool) => ({ ...tool, name: tool.id }));

  it('previews a lacking pair as missing, and a held one as enough', () => {
    const preview = previewTools({ toolIds: [], toolAlternatives: [GROUP] }, tools);
    const scope = { toolIds: [], toolAlternatives: [GROUP] };
    assert.equal(toolsMissing(scope, preview, ['tool-sieve', 'tool-shovel']), true);
    assert.equal(toolsMissing(scope, preview, ['tool-sieve']), false);
    const sieve = preview.find((entry) => entry.id === 'tool-sieve');
    assert.ok(sieve.orNames.includes('tool-pick') && sieve.orNames.includes('tool-shovel'));
  });

  it('flags a stale Tool of a pair', () => {
    const stale = staleToolReferences({ toolAlternatives: [GROUP] }, [PICK, SIEVE]);
    assert.deepEqual(
      stale.map((entry) => entry.toolId),
      ['tool-shovel']
    );
  });

  it('carries an all-of entry through an edit of its group’s own Tools', () => {
    const scope = { toolIds: [], toolAlternatives: [GROUP] };
    assert.ok(usedToolIds(scope).has('tool-shovel'));
    const mint = () => 'minted';
    for (const next of [{ options: [] }, { options: [{ match: { toolId: 'tool-hoe' } }] }]) {
      const { patch } = editToolRequirement(scope, {}, 'dig', next, mint);
      assert.deepEqual(patch.toolAlternatives[0].allOf, GROUP.allOf);
      assert.equal(patch.toolAlternatives[0].id, 'dig');
    }
  });
});
