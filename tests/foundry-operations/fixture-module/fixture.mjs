/**
 * A test-only module for the operations check, never part of the shipped module. It registers one
 * consumer effect handler that marks an actor, and only when its world setting says when: in its
 * own `ready` hook, or once Fabricate announces `fabricate.ready`. What it saw on the way is kept
 * in `globalThis.fabricateOperationsFixture` for the check to read.
 */

const MODULE_ID = 'fabricate-operations-fixture';
const SETTING = 'registration';
const HANDLER = Object.freeze({ module: MODULE_ID, handler: 'markActor', version: 1 });

const evidence = { readyAt: null, fabricateReadyAt: null, registration: null };
Reflect.set(globalThis, 'fabricateOperationsFixture', evidence);

/** The setting: `{ when: 'off' | 'ready' | 'fabricateReady', operationId }`. */
function wanted() {
  const value = game.settings.get(MODULE_ID, SETTING);
  return value && typeof value === 'object' ? value : { when: 'off', operationId: null };
}

/** Where this browser holds the mark of `operationId` on the actor, or `null`. */
function markOf(data, operationId) {
  const actor = game.actors.get(data?.actorId);
  return actor?.getFlag(MODULE_ID, 'applied')?.[operationId] ?? null;
}

const handler = {
  ...HANDLER,
  validate: (data) => typeof data?.actorId === 'string',
  async apply({ data, marker }) {
    const actor = game.actors.get(data.actorId);
    const at = Date.now();
    await actor.update({ [`flags.${MODULE_ID}.applied.${marker.operationId}`]: at });
    return { status: 'applied', receipt: { at } };
  },
  async probe({ data, marker }) {
    const at = markOf(data, marker.operationId);
    return at === null ? { status: 'uncertain' } : { status: 'applied', receipt: { at } };
  },
};

/** Register the handler, keeping what this browser's copy showed of the operation just before. */
async function register(when, operationId) {
  const composed = Boolean(game.fabricate?.companionOperations);
  // A local read only: no claim, no server call and no write.
  const before = composed
    ? await game.fabricate.readCompanionOperation({ operationId }).catch(() => null)
    : null;
  const registering = game.fabricate.registerConsumerEffectHandler(handler);
  evidence.registration = { when, at: Date.now(), composed, before };
  evidence.registration.answer = await registering;
}

Hooks.once('init', () => {
  game.settings.register(MODULE_ID, SETTING, {
    scope: 'world',
    config: false,
    type: Object,
    default: { when: 'off', operationId: null },
  });
});

Hooks.once('ready', () => {
  evidence.readyAt = Date.now();
  const { when, operationId } = wanted();
  if (when === 'ready') void register(when, operationId);
});

Hooks.once('fabricate.ready', () => {
  evidence.fabricateReadyAt = Date.now();
  const { when, operationId } = wanted();
  if (when === 'fabricateReady') void register(when, operationId);
});
