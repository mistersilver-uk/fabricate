/**
 * InteractableManager.register() installs no canvasReady hook and no canvas-stage pointer listener.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { InteractableManager } from '../../src/canvas/InteractableManager.js';

const GLOBAL_KEYS = ['foundry', 'CONFIG', 'Hooks', 'canvas', 'PIXI', 'Tile', 'MouseInteractionManager', 'game'];

const STAGE_FLAG = '_fabricateInteractableStageDoubleClickBound';

function snapshot() {
  const saved = {};
  for (const key of GLOBAL_KEYS) saved[key] = globalThis[key];
  return saved;
}
function restore(saved) {
  for (const key of GLOBAL_KEYS) {
    if (saved[key] === undefined) delete globalThis[key];
    else globalThis[key] = saved[key];
  }
}

function makeFakeStage() {
  const listeners = {};
  return {
    listeners,
    on(event, handler) { (listeners[event] ??= []).push(handler); },
    off(event, handler) {
      const list = listeners[event];
      if (!list) return;
      const i = list.indexOf(handler);
      if (i >= 0) list.splice(i, 1);
    }
  };
}

test('register() installs no canvas.stage pointerdown listener, even once the canvas is ready', () => {
  const saved = snapshot();
  try {
    const boundHooks = [];
    globalThis.Hooks = { on: (name, handler) => boundHooks.push({ name, handler }) };
    const stage = makeFakeStage();
    globalThis.canvas = { stage, tiles: { placeables: [] } };
    globalThis.game = {};

    new InteractableManager().register();

    // canvasReady only re-reads a showing Extension Interactable prompt.
    for (const { name, handler } of boundHooks) if (name === 'canvasReady') handler();
    assert.equal(stage.listeners.pointerdown, undefined, 'no stage pointerdown listener is installed');
    assert.notEqual(stage[STAGE_FLAG], true, 'the stage idempotency flag is never set');
  } finally {
    restore(saved);
  }
});

test('register() is a no-op (no throw) regardless of canvas.stage availability', () => {
  const saved = snapshot();
  try {
    globalThis.Hooks = { on: () => {} };
    globalThis.game = {};
    delete globalThis.canvas;
    const manager = new InteractableManager();
    assert.doesNotThrow(() => manager.register());
  } finally {
    restore(saved);
  }
});
