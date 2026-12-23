/**
 * The re-prompt after a window closes, on a client with Foundry's canvas turned off: it views no
 * scene and draws no token, and is prompted from the token's and region's own documents.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { InteractableManager } from '../../src/canvas/InteractableManager.js';
import { placedBehavior } from '../helpers/interactableFixtures.js';

const saved = { game: globalThis.game, canvas: globalThis.canvas };
afterEach(() => Object.assign(globalThis, saved));

/** How many prompts a close raises for a 100-wide token at `x`, by a region from 40 to 140. */
function repromptsAt(x, { canvasOff = true } = {}) {
  const behavior = placedBehavior();
  const region = behavior.parent;
  const scene = region.parent;
  Object.assign(region, {
    behaviors: { contents: [behavior] },
    testPoint: (point) => point.x >= 40 && point.x <= 140,
  });
  const token = {
    actorId: 'actor-1',
    isOwner: true,
    object: null,
    parent: scene,
    x,
    y: 0,
    width: 1,
    height: 1,
  };
  Object.assign(scene, {
    grid: { size: 100 },
    regions: { contents: [region] },
    tokens: { contents: [token] },
  });
  Object.assign(globalThis, {
    canvas: { scene: null },
    game: {
      user: { id: 'u-1', isGM: false },
      scenes: { get: (id) => (id === scene.id ? scene : null) },
      settings: { get: (scope, key) => canvasOff && scope === 'core' && key === 'noCanvas' },
    },
  });
  const prompts = [];
  const manager = new InteractableManager({
    getPromptAppClass: () => ({
      show: (shown) => {
        prompts.push(shown.behaviorRef);
      },
    }),
  });
  manager._repromptAfterInteractableClose({
    ref: { sceneId: scene.id, regionId: region.id, behaviorId: behavior.id },
    actorId: 'actor-1',
  });
  return prompts.length;
}

test('closing prompts again while the token is inside, and not once it has left', () => {
  assert.equal(repromptsAt(0), 1, 'its centre is inside, though its corner is not');
  assert.equal(repromptsAt(500), 0);
});

test('a canvas that is on and views no scene prompts nothing', () => {
  assert.equal(repromptsAt(0, { canvasOff: false }), 0);
});
