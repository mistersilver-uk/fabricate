/**
 * The Pool Write Key facts from real Foundry, driven through the module's own services in the
 * page: one document update per keyed write on each store, counted from the real update hooks; one
 * key applied twice moving its pool once; a region behaviour's `node` keeping extra fields; a keyed
 * write on an unlinked token landing in its delta; and failed attempts under `half` and `none`,
 * targeted by the GM and blind by a joined player, reaching chat with their net stamina while the
 * player-side record of the opaque run holds no node plan. Last, the GM's page crashes part-way
 * through two starts and recovers them on reload (`foundryPoolCrashProbes.js`). GA91's signed
 * refund write runs with the store facts (`foundryTriggerSettlementProbes.js`). A companion of the
 * flag-merge check.
 */

import {
  CONSUME_CRASHES,
  POOL_CRASHES,
  poolCrashAssertions,
  runPoolCrashProbes,
} from './foundryPoolCrashProbes.js';
import { joinAs, openSessionContext, SESSION_USERS } from './foundrySessions.js';
import {
  negativeRefundArgs,
  negativeRefundAssertions,
  probeNegativeRefund,
} from './foundryTriggerSettlementProbes.js';

const SPEC = Object.freeze({
  system: 'Pool Write Key Probe',
  taskId: 'pool-key-task',
  keyedEnvironmentId: 'pool-key-keyed',
  cost: 3,
  max: 10,
  nodeMax: 2,
  player: SESSION_USERS.P,
});

/** The four failed attempts: place, policy, and what each must leave. */
const ATTEMPTS = Object.freeze([
  {
    id: 'targeted-half',
    blind: false,
    policy: { failureStamina: 'half', failureDepletesNode: true },
    net: 2,
    node: 1,
  },
  {
    id: 'targeted-none',
    blind: false,
    policy: { failureStamina: 'none', failureDepletesNode: false },
    net: 0,
    node: 2,
  },
  {
    id: 'blind-half',
    blind: true,
    policy: { failureStamina: 'half', failureDepletesNode: true },
    net: 2,
    node: 1,
  },
  {
    id: 'blind-none',
    blind: true,
    policy: { failureStamina: 'none', failureDepletesNode: false },
    net: 0,
    node: 2,
  },
]);

/** In page, as the GM: the system, its task, one place per attempt, the actors and the player. */
async function seedPoolKeyWorld({ spec, attempts }) {
  const { Actor, CONST, Item, User, foundry, game } = globalThis;
  if (!game.users.get(spec.player.id)) {
    await User.createDocuments(
      [
        {
          _id: spec.player.id,
          name: spec.player.name,
          role: CONST.USER_ROLES.PLAYER,
          password: '',
        },
      ],
      { keepId: true }
    );
  }
  const csm = game.fabricate.getCraftingSystemManager();
  const types = [...(game.documentTypes?.Item ?? [])];
  const [item] = await Item.createDocuments([
    {
      name: 'Pool Key Ore',
      type: types.includes('loot') ? 'loot' : types.find((t) => t !== 'base'),
    },
  ]);
  const system = await csm.createSystem({
    name: spec.system,
    description: 'Pool Write Key probe.',
  });
  const componentId = (await csm.addItemFromUuid(system.id, item.uuid)).item.id;
  await csm.updateSystem(system.id, {
    features: { gathering: true, chatOutput: true },
    gatheringCraftingCheck: {
      enabled: true,
      failureResultPolicy: 'never',
      simple: { rollFormula: '1d20', dc: 21 },
    },
  });
  const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
  const nodes = {
    enabled: true,
    max: spec.nodeMax,
    current: spec.nodeMax,
    depletionTiming: 'onStart',
    respawn: { policy: 'manual' },
  };
  const task = {
    id: spec.taskId,
    name: 'Probe Vein',
    enabled: true,
    staminaCost: spec.cost,
    dropRows: [],
    nodes,
    resultGroups: [
      { id: 'pk-yield', name: 'Yield', results: [{ id: 'pk-r', componentId, quantity: 1 }] },
    ],
  };
  const stamina = { enabled: true, max: String(spec.max), start: '', regen: { policy: 'none' } };
  config.systems = {
    ...config.systems,
    [system.id]: {
      resolutionMode: 'simple',
      economy: { stamina, nodes: { enabled: true } },
      tasks: [task],
    },
  };
  await game.settings.set('fabricate', 'gatheringConfig', config);
  const store = game.fabricate.getGatheringEnvironmentStore();
  const places = [
    { id: spec.keyedEnvironmentId, blind: false },
    ...attempts.map(({ id, blind }) => ({ id: `pool-key-${id}`, blind })),
  ];
  for (const place of places) {
    await store.create({
      id: place.id,
      craftingSystemId: system.id,
      name: `Pool Key ${place.id}`,
      enabled: true,
      selectionMode: place.blind ? 'blind' : 'targeted',
      compositionMode: 'manual',
      enabledTaskIds: [spec.taskId],
    });
  }
  const type = Actor.TYPES.find((entry) => entry !== 'base') ?? Actor.TYPES[0];
  const ownership = { default: 0, [spec.player.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER };
  const actors = await Actor.createDocuments(
    ['keyed', ...attempts.map(({ id }) => id)].map((id) => ({
      name: `Pool Key ${id}`,
      type,
      ownership,
    }))
  );
  const actorIds = Object.fromEntries(actors.map((actor) => [actor.name.slice(9), actor.id]));
  return { systemId: system.id, itemId: item.id, actorIds, placeIds: places.map(({ id }) => id) };
}

/** In page: a keyed stamina write applied twice on a world actor, with its `updateActor` hooks. */
async function probeKeyedStamina({ seeded }) {
  const { Hooks, foundry, game } = globalThis;
  const rich = game.fabricate.getGatheringRichStateService();
  const actor = game.actors.get(seeded.actorIds.keyed);
  const systemId = seeded.systemId;
  await rich.staminaService.seedActorStaminaIfNeeded({ actor, systemId });
  const updates = [];
  const hookId = Hooks.on('updateActor', (document, changed) => {
    if (document.id === actor.id && !document.isToken) {
      updates.push(
        foundry.utils.deepClone(
          changed?.flags?.fabricate?.gatheringState?.stamina?.[systemId] ?? null
        )
      );
    }
  });
  try {
    const seq =
      Number(actor.getFlag('fabricate', 'gatheringState')?.stamina?.[systemId]?.poolWriteSeq) || 0;
    const write = { systemId, delta: -2, key: 'probe-op:economy:stamina', seq };
    const first = await rich.staminaService.applyKeyedChange(actor, write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const afterFirst = updates.length;
    const second = await rich.staminaService.applyKeyedChange(actor, write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const pool = foundry.utils.deepClone(
      actor.getFlag('fabricate', 'gatheringState').stamina[systemId]
    );
    return { updates, afterFirst, changes: [first.change, second.change], pool };
  } finally {
    Hooks.off('updateActor', hookId);
  }
}

/** In page: a keyed node write applied twice on an unwritten environment pool. */
async function probeKeyedEnvironment({ spec }) {
  const { Hooks, game } = globalThis;
  const rich = game.fabricate.getGatheringRichStateService();
  const writes = [];
  const hookId = Hooks.on('updateSetting', (document, changed) => {
    if (document.key !== 'fabricate.gatheringEnvironments') return;
    let list = changed?.value;
    try {
      list = typeof list === 'string' ? JSON.parse(list) : list;
    } catch {
      list = null;
    }
    const environment = Array.isArray(list)
      ? list.find(({ id }) => id === spec.keyedEnvironmentId)
      : null;
    writes.push(environment?.nodeRuntime?.[spec.taskId] ?? null);
  });
  try {
    const write = {
      scope: 'environment',
      environmentId: spec.keyedEnvironmentId,
      taskId: spec.taskId,
      delta: -1,
      key: 'probe-op:economy:node',
      seq: 0,
    };
    const first = await rich.nodeService.applyKeyedNodeChange(write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const afterFirst = writes.length;
    const second = await rich.nodeService.applyKeyedNodeChange(write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const stored = game.fabricate.getGatheringEnvironmentStore().get(spec.keyedEnvironmentId);
    return {
      writes,
      afterFirst,
      changes: [first.change, second.change],
      pool: stored?.nodeRuntime?.[spec.taskId] ?? null,
    };
  } finally {
    Hooks.off('updateSetting', hookId);
  }
}

/** In page: a keyed write applied twice on an unlinked interactable's own pool, extra field kept. */
async function probeKeyedInteractable({ seeded, spec }) {
  const { Hooks, Scene, foundry, game } = globalThis;
  const rich = game.fabricate.getGatheringRichStateService();
  const scene = await Scene.create({ name: 'Pool Key probe scene' });
  const node = {
    enabled: true,
    max: 3,
    current: 3,
    depletionTiming: 'onStart',
    respawn: { policy: 'manual' },
    extraField: 'kept',
  };
  const [region] = await scene.createEmbeddedDocuments('Region', [
    {
      name: 'Pool Key probe node',
      shapes: [{ type: 'rectangle', x: 0, y: 0, width: 200, height: 200 }],
      behaviors: [
        {
          type: 'fabricate.interactable',
          system: {
            interactableType: 'gatheringTask',
            systemId: seeded.systemId,
            taskId: spec.taskId,
            environmentId: spec.keyedEnvironmentId,
            taskNodeLink: 'unlinked',
            node,
          },
        },
      ],
    },
  ]);
  const behavior = region.behaviors.find((entry) => entry.type === 'fabricate.interactable');
  const updates = [];
  const hookId = Hooks.on('updateRegionBehavior', (document, changed) => {
    if (document.id === behavior.id)
      updates.push(foundry.utils.deepClone(changed?.system?.node ?? null));
  });
  try {
    const ref = { sceneId: scene.id, regionId: region.id, behaviorId: behavior.id };
    const write = {
      scope: 'interactable',
      interactableRef: ref,
      environmentId: spec.keyedEnvironmentId,
      taskId: spec.taskId,
      delta: -1,
      key: 'probe-op:economy:node',
      seq: 0,
    };
    const first = await rich.nodeService.applyKeyedNodeChange(write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const afterFirst = updates.length;
    const second = await rich.nodeService.applyKeyedNodeChange(write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const source = foundry.utils.deepClone(behavior._source.system.node);
    return { updates, afterFirst, changes: [first.change, second.change], source };
  } finally {
    Hooks.off('updateRegionBehavior', hookId);
    await scene.delete();
  }
}

/** In page: a keyed stamina write on an unlinked token's actor, applied twice. */
async function probeKeyedToken({ seeded }) {
  const { Actor, Hooks, Scene, foundry, game } = globalThis;
  const rich = game.fabricate.getGatheringRichStateService();
  const systemId = seeded.systemId;
  const type = Actor.TYPES.find((entry) => entry !== 'base') ?? Actor.TYPES[0];
  const actor = await Actor.create({ name: 'Pool Key token probe', type });
  const scene = await Scene.create({ name: 'Pool Key token scene' });
  const counts = { updateActor: 0, updateActorDelta: 0 };
  const hookIds = [];
  try {
    const [token] = await scene.createEmbeddedDocuments('Token', [
      { actorId: actor.id, actorLink: false, name: 'probe', x: 0, y: 0 },
    ]);
    const synthetic = token.actor;
    await rich.staminaService.seedActorStaminaIfNeeded({ actor: synthetic, systemId });
    hookIds.push(
      [
        'updateActor',
        Hooks.on('updateActor', (document) => {
          if (document.isToken && document.token?.id === token.id) counts.updateActor += 1;
        }),
      ],
      [
        'updateActorDelta',
        Hooks.on('updateActorDelta', (document) => {
          if (document.parent?.id === token.id) counts.updateActorDelta += 1;
        }),
      ]
    );
    const write = { systemId, delta: -2, key: 'probe-op:economy:stamina', seq: 0 };
    const first = await rich.staminaService.applyKeyedChange(synthetic, write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const afterFirst = { ...counts };
    const second = await rich.staminaService.applyKeyedChange(synthetic, write);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const read = (source) =>
      foundry.utils.deepClone(
        source?.flags?.fabricate?.gatheringState?.stamina?.[systemId] ?? null
      );
    return {
      changes: [first.change, second.change],
      afterFirst,
      afterSecond: { ...counts },
      delta: read(token.delta?._source),
      baseActor: read(actor._source),
      synthetic: read({
        flags: { fabricate: { gatheringState: synthetic.getFlag('fabricate', 'gatheringState') } },
      }),
    };
  } finally {
    for (const [name, id] of hookIds) Hooks.off(name, id);
    await scene.delete();
    await actor.delete();
  }
}

/** In page, as the GM: write one attempt's policy and collect every chat card from now on. */
async function prepareAttempt({ seeded, policy }) {
  const { Hooks, game } = globalThis;
  const csm = game.fabricate.getCraftingSystemManager();
  const prior = csm.getSystem(seeded.systemId).gatheringCraftingCheck;
  await csm.updateSystem(seeded.systemId, { gatheringCraftingCheck: { ...prior, ...policy } });
  // The page keeps the collected cards between evaluations, so they live on the page's global.
  const cards = globalThis.fabricatePoolKeyCards ?? [];
  cards.length = 0;
  const hook =
    globalThis.fabricatePoolKeyHook ??
    Hooks.on('createChatMessage', (message) => {
      cards.push(String(message?.content ?? ''));
    });
  Object.assign(globalThis, { fabricatePoolKeyCards: cards, fabricatePoolKeyHook: hook });
  return csm.getSystem(seeded.systemId).gatheringCraftingCheck;
}

/** In page: the public attempt for `actorId` at `environmentId`; a blind place takes no task. */
async function attemptAt({ actorId, environmentId, taskId }) {
  const { game } = globalThis;
  await game.fabricate.setSelectedGatheringActorId(actorId);
  const result = await game.fabricate.startGatheringAttempt({
    rememberedActorId: actorId,
    environmentId,
    ...(taskId && { taskId }),
  });
  const runs = game.actors.get(actorId).getFlag('fabricate', 'gatheringRuns') ?? {};
  const record =
    Object.values(runs.history ?? {}).find((entry) => entry?.environmentId === environmentId) ??
    null;
  return {
    result: JSON.parse(JSON.stringify(result ?? null)),
    record: JSON.parse(JSON.stringify(record)),
  };
}

/** In page, as the GM: the newest gathering card's stamina figure, the pools, after the run. */
async function settledAttempt({ seeded, spec, actorId, environmentId }) {
  const { DOMParser, game } = globalThis;
  const deadline = Date.now() + 15_000;
  const cards = () =>
    globalThis.fabricatePoolKeyCards.filter((content) => content.includes('fabricate-gather-chat'));
  while (cards().length === 0 && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 200));
  const content = cards().at(-1) ?? null;
  let net = null;
  if (content) {
    const document = new DOMParser().parseFromString(content, 'text/html');
    const stat = [...document.querySelectorAll('.fabricate-gather-chat__stat')].find((entry) =>
      entry.querySelector('.fa-bolt')
    );
    const value = stat?.querySelector('.fabricate-gather-chat__stat-value')?.textContent;
    net = value === undefined ? null : Number(value);
  }
  const pool =
    game.actors.get(actorId).getFlag('fabricate', 'gatheringState')?.stamina?.[seeded.systemId] ??
    null;
  const node =
    game.fabricate.getGatheringEnvironmentStore().get(environmentId)?.nodeRuntime?.[spec.taskId] ??
    null;
  return {
    cards: cards().length,
    failedCard: Boolean(content?.includes('--failure')),
    net,
    stamina: pool?.current ?? null,
    node: node?.current ?? null,
  };
}

/** In page, as the GM: remove everything the probe made. */
async function cleanPoolKeyWorld({ seeded }) {
  const { Actor, Hooks, Item, game } = globalThis;
  if (globalThis.fabricatePoolKeyHook)
    Hooks.off('createChatMessage', globalThis.fabricatePoolKeyHook);
  const store = game.fabricate.getGatheringEnvironmentStore();
  for (const id of seeded.placeIds ?? []) await store.delete(id).catch(() => {});
  await game.fabricate
    .getCraftingSystemManager()
    .deleteSystem(seeded.systemId)
    .catch(() => {});
  await Actor.deleteDocuments(Object.values(seeded.actorIds ?? {})).catch(() => {});
  await Item.deleteDocuments([seeded.itemId]).catch(() => {});
}

/** Run one failed attempt, on the player's page for a blind place, and observe it. */
async function runAttempt({ gm, player, seeded, attempt }) {
  const check = await gm.evaluate(prepareAttempt, { seeded, policy: attempt.policy });
  const environmentId = `pool-key-${attempt.id}`;
  const actorId = seeded.actorIds[attempt.id];
  const page = attempt.blind ? player : gm;
  const taskId = attempt.blind ? null : SPEC.taskId;
  const played = await page.evaluate(attemptAt, { actorId, environmentId, taskId });
  const settled = await gm.evaluate(settledAttempt, { seeded, spec: SPEC, actorId, environmentId });
  return { ...attempt, check, ...played, settled };
}

/** One probe's answer, or the error that stopped it, so the others still report. */
async function settle(probe) {
  try {
    return await probe();
  } catch (error) {
    return { error: String(error?.message ?? error) };
  }
}

/** Every probe, with the GM's page booted and a player joined in a context of its own. */
export async function runPoolKeyProbes({ browser, page: gm, foundryUrl, log }) {
  const crashPlaces = [...POOL_CRASHES, ...CONSUME_CRASHES].map(({ id }) => ({ id, blind: false }));
  const seeded = await gm.evaluate(seedPoolKeyWorld, {
    spec: SPEC,
    attempts: [...ATTEMPTS, ...crashPlaces],
  });
  const context = await openSessionContext(browser);
  try {
    const stores = {
      stamina: await settle(() => gm.evaluate(probeKeyedStamina, { seeded })),
      environment: await settle(() => gm.evaluate(probeKeyedEnvironment, { spec: SPEC })),
      interactable: await settle(() => gm.evaluate(probeKeyedInteractable, { seeded, spec: SPEC })),
      token: await settle(() => gm.evaluate(probeKeyedToken, { seeded })),
      refund: await settle(() => gm.evaluate(probeNegativeRefund, negativeRefundArgs(seeded))),
    };
    const session = { page: await context.newPage() };
    await joinAs(session, { foundryUrl, userName: SPEC.player.name, log });
    // A paused world refuses every attempt, and the pause must reach the player's client too.
    await gm.evaluate(() => globalThis.game.togglePause(false, { broadcast: true }));
    await session.page.waitForFunction(() => globalThis.game?.paused === false, null, {
      timeout: 30_000,
    });
    const attempts = [];
    for (const attempt of ATTEMPTS) {
      const run = () => runAttempt({ gm, player: session.page, seeded, attempt });
      attempts.push({ ...attempt, settled: {}, ...(await settle(run)) });
    }
    // Last, since each crash reloads the GM's page.
    const crashes = await runPoolCrashProbes({ page: gm, seeded, spec: SPEC });
    return { taskId: SPEC.taskId, stores, attempts, crashes };
  } finally {
    await context.close().catch(() => {});
    await gm.evaluate(cleanPoolKeyWorld, { seeded }).catch(() => {});
  }
}

const KEY_FIELDS = ['poolWriteSeq', 'poolWriteKey', 'poolWriteChange'];
const keyed = (entry) => Boolean(entry) && KEY_FIELDS.every((field) => field in entry);

/** A store's one-update and once-per-key verdicts. */
function storeAssertions(name, probe, { moved, updates = [] }) {
  const [first] = updates;
  return [
    {
      id: `keyed-${name}-one-update-with-its-key`,
      passed: probe.afterFirst === 1 && keyed(first) && 'current' in (first ?? {}),
      detail: { afterFirst: probe.afterFirst, first, error: probe.error },
    },
    {
      id: `keyed-${name}-same-key-twice-moves-once`,
      passed: updates.length === 1 && probe.changes?.[0] === moved && probe.changes?.[1] === moved,
      detail: { updates: updates.length, changes: probe.changes },
    },
  ];
}

/** The verdicts of the four failed attempts. */
function attemptAssertions(attempts, taskId) {
  return attempts.flatMap((attempt) => {
    const { settled } = attempt;
    const verdicts = [
      {
        id: `failed-${attempt.id}-chat-net-stamina`,
        passed:
          settled.failedCard &&
          settled.net === attempt.net &&
          settled.stamina === SPEC.max - attempt.net &&
          // An unwritten pool is full: a blind run that keeps its node never writes it.
          (settled.node ?? SPEC.nodeMax) === attempt.node,
        detail: {
          want: { net: attempt.net, stamina: SPEC.max - attempt.net, node: attempt.node },
          settled,
          check: attempt.check,
          result: attempt.result?.state ?? attempt.result,
          error: attempt.error,
        },
      },
    ];
    if (!attempt.blind) return verdicts;
    const text = JSON.stringify(attempt.record ?? null);
    const economy = attempt.record?.executionJournal?.effects?.find(
      (effect) => effect.effectId === 'economy'
    );
    const leaks = [taskId, 'poolWrite', 'nodePlan', 'nodeWriteKey', 'restoreGatheringNode'].filter(
      (word) => text.includes(word)
    );
    verdicts.push({
      id: `failed-${attempt.id}-player-record-holds-no-node-plan`,
      passed: Boolean(attempt.record) && economy?.planned?.node == null && leaks.length === 0,
      detail: {
        found: Boolean(attempt.record),
        plannedNode: economy?.planned?.node ?? null,
        leaks,
      },
    });
    return verdicts;
  });
}

/** Every verdict of {@link runPoolKeyProbes}. */
export function poolKeyAssertions(pool) {
  const { stamina, environment, interactable, token } = pool.stores;
  return [
    ...storeAssertions('stamina', stamina, { moved: -2, updates: stamina.updates }),
    ...storeAssertions('environment', environment, { moved: -1, updates: environment.writes }),
    ...storeAssertions('interactable', interactable, { moved: -1, updates: interactable.updates }),
    {
      id: 'behaviour-node-keeps-extra-and-key-fields',
      passed: interactable.source?.extraField === 'kept' && keyed(interactable.source),
      detail: interactable.source ?? interactable,
    },
    {
      id: 'token-keyed-write-lands-in-delta-and-reread-sees-it',
      passed:
        keyed(token.delta) &&
        token.delta.current === 8 &&
        !keyed(token.baseActor) &&
        token.changes?.[1] === -2 &&
        token.synthetic?.poolWriteKey === token.delta.poolWriteKey &&
        JSON.stringify(token.afterFirst) === JSON.stringify(token.afterSecond),
      detail: token,
    },
    ...negativeRefundAssertions(pool.stores.refund),
    ...attemptAssertions(pool.attempts, pool.taskId),
    ...poolCrashAssertions(pool.crashes ?? [], SPEC),
  ];
}

/** What is recorded without a verdict. */
export function poolKeyObservations(pool) {
  return { tokenUpdateHooks: pool.stores.token.afterFirst };
}
