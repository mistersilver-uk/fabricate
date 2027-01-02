/**
 * The Tools tab's rows over Tools needed together: an `allOf` entry is an All-of option of parts,
 * an option still naming a Tool is held in `pending` and never written, and every edit leaves the
 * scope in the shape a recipe saves and reads back.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';

installFoundryUtilsEnv();
Reflect.set(globalThis, 'game', { user: { isGM: true, name: 'GM' }, i18n: {} });

const { Recipe } = await import('../src/models/Recipe.js');
const {
  editToolRequirement,
  firstNamedTool,
  groupHoldsTool,
  removeToolRequirement,
  toolRequirementGroups,
  usedToolIds,
} = await import('../src/ui/svelte/apps/manager/recipe/toolRequirementRows.js');

const option = (toolId) => ({ match: { type: 'tool', toolId }, quantity: 1 });
const pairOf = (id, ...toolIds) => ({ ...(id && { id }), allOf: toolIds.map(option) });
const toolsOf = (opt) =>
  opt.allOf ? opt.allOf.map((part) => part.match.toolId) : [opt.match.toolId];
const mint = () => 'minted';
const scope = {
  toolIds: ['hammer'],
  toolAlternatives: [{ id: 'g1', toolIds: ['a'], allOf: [{ id: 'p1', toolIds: ['b', 'c'] }] }],
};

describe('the rows of a group holding a pair', () => {
  it('draws each stored entry as an option of its parts, after the group’s own Tools', () => {
    const [group] = toolRequirementGroups(scope);
    assert.deepEqual(group.options.map(toolsOf), [['a'], ['b', 'c']]);
    assert.equal(group.options[1].id, 'p1');
  });

  it('draws a draft pair after the stored ones and before the rows still being named', () => {
    const pending = { g1: 1, 'pair:g1': [{ id: 'd', toolIds: ['x', null] }] };
    const [group] = toolRequirementGroups(scope, pending);
    assert.deepEqual(group.options.map(toolsOf), [['a'], ['b', 'c'], ['x', null], [null]]);
  });

  it('draws a requirement that exists only as a draft, and counts its Tools as used', () => {
    const pending = { 'pair:new:1': [{ toolIds: ['x', null] }] };
    const groups = toolRequirementGroups({ toolIds: [], toolAlternatives: [] }, pending);
    assert.deepEqual(
      groups.map((group) => [group.id, group.options.map(toolsOf)]),
      [['new:1', [['x', null]]]]
    );
    assert.ok(usedToolIds(scope, pending).has('x'));
    assert.ok(usedToolIds(scope, pending).has('c'));
  });
});

describe('editing a group holding a pair', () => {
  const options = (...entries) => ({ options: entries });

  it('keeps a stored pair and its id through an edit elsewhere in the group', () => {
    const { patch, pending } = editToolRequirement(
      scope,
      {},
      'g1',
      options(option('a'), option('z'), pairOf('p1', 'b', 'c')),
      mint
    );
    assert.deepEqual(patch.toolAlternatives, [
      { id: 'g1', toolIds: ['a', 'z'], allOf: [{ id: 'p1', toolIds: ['b', 'c'] }] },
    ]);
    assert.deepEqual(pending, {});
  });

  it('holds a pair with a part unnamed, and writes it once every part is named', () => {
    const held = editToolRequirement(
      scope,
      {},
      'g1',
      options(option('a'), pairOf('p1', 'b', 'c'), pairOf(null, 'x', null)),
      mint
    );
    assert.deepEqual(held.patch.toolAlternatives[0].allOf, [{ id: 'p1', toolIds: ['b', 'c'] }]);
    assert.deepEqual(held.pending, { 'pair:g1': [{ toolIds: ['x', null] }] });

    const done = editToolRequirement(
      { ...scope, ...held.patch },
      held.pending,
      'g1',
      options(option('a'), pairOf('p1', 'b', 'c'), pairOf(null, 'x', 'y')),
      mint
    );
    assert.deepEqual(done.patch.toolAlternatives[0].allOf.at(-1), {
      id: 'minted',
      toolIds: ['x', 'y'],
    });
    assert.deepEqual(done.pending, {});
  });

  it('never writes a pair naming one Tool twice', () => {
    const { patch, pending } = editToolRequirement(
      scope,
      {},
      'g1',
      options(option('a'), pairOf('p1', 'b', 'b')),
      mint
    );
    assert.equal(patch.toolAlternatives[0].allOf, undefined);
    assert.deepEqual(pending['pair:g1'], [{ id: 'p1', toolIds: ['b', 'b'] }]);
  });

  it('holds a pair beside a single Tool, and makes a group of them once it is named', () => {
    const held = editToolRequirement(
      scope,
      {},
      'single:hammer',
      options(option('hammer'), pairOf(null, 'x', null)),
      mint
    );
    assert.deepEqual(held.patch.toolIds, ['hammer']);
    assert.deepEqual(held.patch.toolAlternatives, scope.toolAlternatives);
    assert.deepEqual(held.pending, { 'pair:single:hammer': [{ toolIds: ['x', null] }] });

    const { patch, pending } = editToolRequirement(
      scope,
      held.pending,
      'single:hammer',
      options(option('hammer'), pairOf(null, 'x', 'y')),
      mint
    );
    assert.deepEqual(patch.toolIds, []);
    assert.deepEqual(patch.toolAlternatives.at(-1), {
      id: 'minted',
      toolIds: ['hammer'],
      allOf: [{ id: 'minted', toolIds: ['x', 'y'] }],
    });
    assert.deepEqual(pending, {});
  });

  it('makes a group of a pair alone, with no Tool of its own', () => {
    const { patch } = editToolRequirement(
      { toolIds: [], toolAlternatives: [] },
      { 'new:1': 1 },
      'new:1',
      options(pairOf(null, 'x', 'y')),
      mint
    );
    assert.deepEqual(patch.toolAlternatives, [
      { id: 'minted', toolIds: [], allOf: [{ id: 'minted', toolIds: ['x', 'y'] }] },
    ]);
  });

  it('keeps a draft under its own key while nothing is named yet', () => {
    const { patch, pending } = editToolRequirement(
      { toolIds: [], toolAlternatives: [] },
      { 'new:1': 1 },
      'new:1',
      options(pairOf(null, null, null)),
      mint
    );
    assert.deepEqual(patch, { toolIds: [], toolAlternatives: [] });
    assert.deepEqual(pending, { 'pair:new:1': [{ toolIds: [null, null] }] });
  });

  it('turns the parts of a dissolved pair into Tools needed on their own', () => {
    const { patch, pending } = editToolRequirement(
      scope,
      {},
      'g1',
      [option('b'), option('c')],
      mint
    );
    assert.deepEqual(patch, { toolIds: ['hammer', 'b', 'c'], toolAlternatives: [] });
    assert.deepEqual(pending, {});
  });

  it('leaves a part not yet named as a row to name', () => {
    const { patch, pending } = editToolRequirement(
      scope,
      {},
      'g1',
      [option('b'), option(null)],
      mint
    );
    assert.deepEqual(patch.toolIds, ['hammer', 'b']);
    assert.deepEqual(pending, { 'new:g1': 1 });
  });

  it('removes a group, its drafts included', () => {
    const result = removeToolRequirement(
      scope,
      { g1: 1, 'pair:g1': [{ toolIds: ['x', null] }] },
      'g1'
    );
    assert.deepEqual(result.pending, {});
    assert.deepEqual(result.patch.toolAlternatives, []);
  });

  it('names the Tool a focus follows, in a part too, and the group holding it', () => {
    assert.equal(firstNamedTool(options(option(null), pairOf(null, null, 'c'))), 'c');
    assert.equal(firstNamedTool([option(null)]), null);
    const [group] = toolRequirementGroups(scope);
    assert.ok(groupHoldsTool(group, 'c'));
    assert.ok(!groupHoldsTool(group, 'hammer'));
  });
});

describe('a saved pair', () => {
  it('reads back from a recipe as the editor wrote it, whatever the order the rows were edited in', () => {
    const { patch } = editToolRequirement(
      { toolIds: [], toolAlternatives: [] },
      { 'new:1': 1 },
      'new:1',
      { options: [option('a'), pairOf(null, 'c', 'b'), option('d')] },
      mint
    );
    const recipe = new Recipe({ id: 'r', name: 'R', ...patch });
    const json = recipe.toJSON();
    assert.deepEqual(json.toolAlternatives, [
      { id: 'minted', toolIds: ['a', 'd'], allOf: [{ id: 'minted', toolIds: ['c', 'b'] }] },
    ]);
    assert.deepEqual(Recipe.fromJSON(JSON.parse(JSON.stringify(json))).toJSON(), json);
  });

  it('is the shape a group without a pair always saved', () => {
    const { patch } = editToolRequirement(
      { toolIds: [], toolAlternatives: [] },
      {},
      'new:1',
      { options: [option('a'), option('b')] },
      mint
    );
    assert.deepEqual(patch.toolAlternatives, [{ id: 'minted', toolIds: ['a', 'b'] }]);
  });
});
