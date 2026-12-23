/**
 * An Extension Interactable is inert until a kind can drive it: no prompt, no socket activation,
 * no GM grant, no marker write, no re-source and no node pool. Manage and Config show its row.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { validateAndGrant } from '../../src/canvas/interactableGrant.js';
import { validateActivatePayload } from '../../src/canvas/interactableSocket.js';
import { onRegionEnter, promptForTokenInsideRegion } from '../../src/canvas/regionEnterPrompt.js';
import {
  planConfigureSource,
  summarizeInteractable,
} from '../../src/canvas/regions/interactableConfigActions.js';
import { syncInteractableMarkers } from '../../src/canvas/regions/interactableMarkerDepletion.js';
import { buildExtensionBehaviorSystem } from '../../src/canvas/regions/interactableRegionFlags.js';
import { buildInteractableRow } from '../../src/canvas/regions/interactableSceneScan.js';
import { GatheringNodeService } from '../../src/systems/GatheringNodeService.js';
import { interactableSystem, placedBehavior } from '../helpers/interactableFixtures.js';

const PLAYER = Object.freeze({ id: 'u-1', isGM: false });
const OWNED_TOKEN = Object.freeze({
  isOwner: true,
  actor: { id: 'actor-1' },
  actorId: 'actor-1',
  document: { isOwner: true, actor: { id: 'actor-1' }, actorId: 'actor-1' },
});

function extensionSystem(overrides = {}) {
  return {
    ...buildExtensionBehaviorSystem({
      extension: { providerId: 'fabricate-premium', kind: 'board', entryId: 'b-1' },
      name: 'Guildhall',
    }),
    ...overrides,
  };
}

function promptDeps(behaviors) {
  const shown = [];
  const deps = {
    getPromptAppClass: () => ({
      show: (args) => {
        shown.push(args.behaviorRef);
      },
    }),
    currentUser: () => ({ ...PLAYER }),
    currentUserId: () => 'u-1',
    viewsScene: () => true,
    requestActivation: () => {},
    behaviorsContainingToken: () => behaviors.map((behavior) => ({ behavior })),
  };
  return { deps, shown };
}

test('entering an extension region raises no prompt', () => {
  const { deps, shown } = promptDeps([]);
  const behavior = placedBehavior({ system: extensionSystem() });
  onRegionEnter({ user: { ...PLAYER }, data: { token: OWNED_TOKEN } }, behavior, deps);
  assert.equal(shown.length, 0);
});

test('the in-region re-prompt passes an extension row and prompts the next behaviour', () => {
  const extension = placedBehavior({ system: extensionSystem() });
  const tool = { ...placedBehavior(), id: 'beh-2' };
  const { deps, shown } = promptDeps([extension, tool]);
  assert.equal(promptForTokenInsideRegion(OWNED_TOKEN, deps), true);
  assert.deepEqual(shown, ['scene-1.region-1.beh-2']);

  const alone = promptDeps([extension]);
  assert.equal(promptForTokenInsideRegion(OWNED_TOKEN, alone.deps), false);
  assert.equal(alone.shown.length, 0);
});

test('the socket drops an extension activation and passes a tool one', () => {
  const payload = {
    action: 'interactableActivate',
    sceneId: 'scene-1',
    regionId: 'region-1',
    behaviorId: 'beh-1',
    userId: 'u-1',
  };
  assert.equal(validateActivatePayload({ ...payload, interactableType: 'extension' }), null);
  assert.equal(
    validateActivatePayload({ ...payload, interactableType: 'tool' }).behaviorId,
    'beh-1'
  );
});

test('the GM re-check denies an extension row as a type mismatch before any other check', async () => {
  const consulted = [];
  const emitted = [];
  const consult = (name, answer) => () => {
    consulted.push(name);
    return answer;
  };
  const granted = await validateAndGrant(
    {
      action: 'interactableActivate',
      sceneId: 'scene-1',
      regionId: 'region-1',
      behaviorId: 'beh-1',
      interactableType: 'extension',
      actorId: 'actor-1',
      userId: 'u-1',
    },
    {
      resolveBehavior: () => placedBehavior({ system: extensionSystem() }),
      currentUserId: () => 'gm-1',
      emit: (message) => {
        emitted.push(message);
      },
      worldTime: consult('worldTime', 0),
      getUser: consult('getUser', { isGM: false }),
      canControlActor: consult('canControlActor', true),
      sourceExists: consult('sourceExists', true),
      environmentExists: consult('environmentExists', true),
      tokenInside: consult('tokenInside', true),
    }
  );
  assert.equal(granted, false);
  assert.deepEqual(consulted, []);
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].action, 'interactableActivationDenied');
  assert.equal(emitted[0].reason, 'TYPE_MISMATCH');
});

test('Manage lists an extension row and Config summarizes it by its entry id', () => {
  const behavior = placedBehavior({ system: extensionSystem() });
  assert.equal(buildInteractableRow(behavior, {}).interactableType, 'extension');
  const view = summarizeInteractable(behavior, { resolveVisual: () => null });
  assert.equal(
    `${view.interactableType}|${view.referenceId}`,
    `extension|${view.extension.entryId}`
  );
  assert.equal(buildInteractableRow(placedBehavior(), {}).interactableType, 'tool');
});

test('an extension row is never re-sourced as a tool or task', () => {
  const selection = { interactableType: 'tool', systemId: 'sysA', toolId: 'tool-1' };
  assert.equal(planConfigureSource(extensionSystem(), selection), null);
  assert.equal(planConfigureSource(interactableSystem(), selection).system.toolId, 'tool-1');
});

test('the marker sync writes nothing to an extension row marker', async () => {
  const writes = [];
  const tile = {
    uuid: 'Scene.scene-1.Tile.t1',
    hidden: false,
    flags: {
      fabricate: {
        isInteractableVisual: true,
        linkedRegionUuid: 'Scene.scene-1.Region.region-1',
        linkedBehaviorId: 'beh-1',
      },
    },
  };
  const disabled = (system) => ({
    ...system,
    state: { ...system.state, enabled: false },
    linkedVisual: { uuid: tile.uuid, documentName: 'Tile', mode: 'marker', missingPolicy: 'warn' },
  });
  const sceneWith = (system) => [
    {
      tiles: { get: () => tile },
      regions: [{ behaviors: [{ type: 'fabricate.interactable', system }] }],
    },
  ];
  const deps = {
    isActiveGM: () => true,
    applyTileImage: (_tile, update) => {
      writes.push(update);
    },
  };

  await syncInteractableMarkers({ scenes: sceneWith(disabled(extensionSystem())), ...deps });
  assert.equal(writes.length, 0);
  await syncInteractableMarkers({ scenes: sceneWith(disabled(interactableSystem())), ...deps });
  assert.deepEqual(writes, [{ hidden: true }]);
});

test('the gathering node service never routes to an extension row', () => {
  const service = new GatheringNodeService({
    getConfig: () => ({ systems: {} }),
    resolveRegionBehavior: () =>
      placedBehavior({ system: extensionSystem({ taskId: 'task-1', environmentId: 'env-1' }) }),
  });
  const interactableRef = { sceneId: 'scene-1', regionId: 'region-1', behaviorId: 'beh-1' };
  const environment = { id: 'env-1', selectionMode: 'blind' };
  assert.equal(
    service.interactableRefFor({ environment, task: { id: 'task-1' }, interactableRef }),
    null
  );
  assert.equal(service._resolveNodeSource({ environment, interactableRef }).kind, 'environment');
});
