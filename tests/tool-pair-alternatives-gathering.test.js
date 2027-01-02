/**
 * All-of Tool alternatives on a gathering task: the start gate and wear reach every Tool of the
 * chosen pair, the listing and the editor's preview read the pair whole, and the manager's Tools
 * editor keeps the all-of entries it draws.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyGatheringToolStates, heldToolMatches } from '../src/gatheringToolRuntime.js';
import { presentToolsAvailability, resolveTaskTools } from '../src/systems/gatheringTaskTools.js';
import {
  previewTools,
  toolsMissing,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskPlayerPreviewModel.js';
import { staleToolReferences } from '../src/ui/svelte/apps/manager/gathering-task/taskToolReferences.js';
import {
  editToolRequirement,
  removeToolRequirement,
  toolRequirementGroups,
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

/** Start `of` with `items` held, Tool-specific authority so each use counts. */
async function startHolding(items, library = LIBRARY, of = task(), toolRequirement = null) {
  const { engine } = world({
    task: of,
    library,
    items,
    toolRequirement,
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

  it('wears the next pair when a Tool of the first fails its gate', async () => {
    const gated = { ...SHOVEL, requirement: { id: 'strong' } };
    const pairs = gatherTask({
      toolAlternatives: [
        {
          id: 'dig',
          toolIds: [],
          allOf: [
            { id: 'a', toolIds: ['tool-pick', 'tool-shovel'] },
            { id: 'b', toolIds: ['tool-pick', 'tool-sieve'] },
          ],
        },
      ],
    });
    const items = [held('comp-pick'), held('comp-shovel'), held('comp-sieve')];
    const refuse = async () => ({ allowed: false });
    const result = await startHolding(items, [PICK, gated, SIEVE], pairs, refuse);
    assert.equal(result.accepted, true);
    assert.deepEqual(items.map(usesOf), [1, 0, 1]);
  });

  it('needs the whole pair beside a Tool it also requires alone, and wears that Tool once', async () => {
    const both = gatherTask({
      toolIds: ['tool-pick'],
      toolAlternatives: [{ ...GROUP, toolIds: [] }],
    });
    assert.deepEqual(blockedCodes(await startHolding([held('comp-pick')], LIBRARY, both)), [
      'TOOL_BLOCKED',
    ]);
    const items = [held('comp-pick'), held('comp-shovel')];
    assert.equal((await startHolding(items, LIBRARY, both)).accepted, true);
    assert.deepEqual(items.map(usesOf), [1, 1]);
  });

  it('requires each Tool of a group’s lone pair, and reads every Tool the task might hold', () => {
    const lone = gatherTask({ toolAlternatives: [{ ...GROUP, toolIds: [] }] });
    const { environment, system } = world({ task: lone, library: LIBRARY });
    const { tools } = resolveTaskTools({ environment, task: lone });
    assert.deepEqual(
      tools.map((tool) => tool.id),
      ['tool-pick', 'tool-shovel']
    );
    const [standIn] = resolveTaskTools({
      environment: world({ task: task(), library: LIBRARY }).environment,
      task: task(),
    }).tools;
    const shovel = held('comp-shovel');
    const matches = heldToolMatches({
      actor: { items: [shovel] },
      system,
      task: task(),
      tools: [standIn],
      craftingSystemManager: matcher,
    });
    assert.ok(matches.includes(shovel), 'a Tool of the pair is among the held matches');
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
    const broken = { ...held('comp-shovel'), getFlag: () => true };
    assert.equal(state([broken]), 'missing', 'one Tool missing and one damaged is missing');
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
    const pick = preview.find((entry) => entry.id === 'tool-pick');
    assert.deepEqual([pick.withNames, pick.orNames], ['tool-shovel', 'tool-sieve']);
  });

  it('names no pair while one of its Tools is switched off', () => {
    const off = tools.map((tool) =>
      tool.id === 'tool-shovel' ? { ...tool, enabled: false } : tool
    );
    const preview = previewTools({ toolIds: [], toolAlternatives: [GROUP] }, off);
    const byId = Object.fromEntries(preview.map((entry) => [entry.id, entry]));
    assert.equal(byId['tool-sieve'].orNames, '');
    assert.ok(!byId['tool-pick'].withNames, 'the pick alone is not named as enough with anything');
  });

  it('flags a stale Tool of a pair', () => {
    const stale = staleToolReferences({ toolAlternatives: [GROUP] }, [PICK, SIEVE]);
    assert.deepEqual(
      stale.map((entry) => entry.toolId),
      ['tool-shovel']
    );
  });

  it('removes a group whole, its all-of entries too', () => {
    const scope = { toolIds: ['tool-hoe'], toolAlternatives: [GROUP] };
    const { patch, pending } = removeToolRequirement(scope, { dig: 1 }, 'dig');
    assert.deepEqual([patch, pending], [{ toolIds: ['tool-hoe'], toolAlternatives: [] }, {}]);
  });

  it('keeps an all-of entry the editor hands back when its group’s own Tools are emptied', () => {
    const scope = { toolIds: [], toolAlternatives: [GROUP] };
    assert.ok(usedToolIds(scope).has('tool-shovel'));
    const mint = () => 'minted';
    const [pair] = toolRequirementGroups(scope)
      .find((group) => group.id === 'dig')
      .options.slice(1);
    for (const options of [[pair], [{ match: { toolId: 'tool-hoe' } }, pair]]) {
      const { patch } = editToolRequirement(scope, {}, 'dig', { options }, mint);
      assert.deepEqual(patch.toolAlternatives[0].allOf, GROUP.allOf);
      assert.equal(patch.toolAlternatives[0].id, 'dig');
    }
  });
});
