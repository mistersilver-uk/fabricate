import { updateInteractableBehaviorStrict } from '../canvas/interactableSocketBridge.js';
import { readInteractableBehaviorSystem } from '../canvas/regions/interactableRegionFlags.js';

import { depleteNodeOnce, nodeExtraFields, normalizeNodeConfig } from './gatheringNodeConfig.js';
import { interactablePoolKey, queuePoolWrite } from './gatheringPoolQueue.js';
import {
  keyedPoolWriteFields,
  poolWriteRecoveryError,
  poolWriteState,
  settleKeyedWrite,
} from './gatheringPoolWriteKey.js';
import {
  cloneJson,
  durationToSeconds,
  nonNegativeInteger,
  arrayOrEmpty,
  numberOrNull,
} from './gatheringRichStateInternals.js';
import { resolveAccrualAnchor, respawnNodeOnce } from './nodeRespawnMath.js';

/**
 * The finite resource-node subsystem of {@link GatheringRichStateService}, which delegates its
 * node methods here: state resolution, the environment or interactable node source, restock,
 * respawn and the library-config merge. Every collaborator is injected, with no globals; the
 * arithmetic is the pure `nodeRespawnMath` and `gatheringNodeConfig`.
 */
export class GatheringNodeService {
  /**
   * `secondsPerUnit` is calendar-aware. `depleteEnvironmentNode({ environmentId, taskId })` is the
   * active-GM writer of an unkeyed environment-pool decrement, a world setting a player cannot
   * write; without it the write is direct. `nodesEnabled(systemId)` lets that writer re-check the
   * economy toggle.
   */
  constructor({
    environmentStore = null,
    getConfig,
    secondsPerUnit = null,
    rollD100,
    evaluateExpression = null,
    callHook = () => {},
    nowWorldTime = () => 0,
    resolveRegionBehavior = null,
    writeInteractableBehavior = null,
    depleteEnvironmentNode = null,
    nodesEnabled = null,
  } = {}) {
    this.environmentStore = environmentStore;
    this.getConfig = getConfig;
    this.secondsPerUnit = typeof secondsPerUnit === 'function' ? secondsPerUnit : () => 3600;
    this.rollD100 = rollD100;
    this.evaluateExpression = evaluateExpression;
    this.callHook = typeof callHook === 'function' ? callHook : () => {};
    this.nowWorldTime = typeof nowWorldTime === 'function' ? nowWorldTime : () => 0;
    this.resolveRegionBehavior =
      typeof resolveRegionBehavior === 'function' ? resolveRegionBehavior : null;
    this.writeInteractableBehavior =
      typeof writeInteractableBehavior === 'function' ? writeInteractableBehavior : null;
    this.depleteEnvironmentNode =
      typeof depleteEnvironmentNode === 'function' ? depleteEnvironmentNode : null;
    this.nodesEnabled = typeof nodesEnabled === 'function' ? nodesEnabled : null;
  }

  async restockNode({ environmentId, taskId, current = null, max = null } = {}) {
    let kept = null;
    const updated = await this.environmentStore?.patchNodeRuntime?.(
      environmentId,
      (runtime, environment) => {
        const existing = this._currentNodeState(environment, taskId);
        if (!existing) return null;
        // The library config is authoritative, so a `nonRegenerating` pool is never restocked,
        // whatever a stale snapshot says: no write and no `nodeRestocked` hook.
        const effective = this._mergeNodeConfigState(
          this._libraryNodeConfigs(environment.craftingSystemId).get(String(taskId)) || null,
          existing
        );
        if (effective?.respawn?.policy === 'nonRegenerating') {
          kept = existing;
          return null;
        }
        // A null/undefined max keeps the existing cap (don't let Number(null)→0 wipe it).
        const nextMax =
          max === null || max === undefined
            ? Number(existing.max || 0)
            : nonNegativeInteger(max, existing.max);
        const node = {
          ...existing,
          enabled: true,
          max: nextMax,
          current: Math.min(nonNegativeInteger(current, nextMax), nextMax),
        };
        return { ...runtime, [taskId]: node };
      }
    );
    if (!updated) return kept;
    this.callHook('fabricate.gathering.nodeRestocked', { environmentId, taskId, current, max });
    return updated;
  }

  /** The environment's runtime pool, else a full pool from the library config, else `null`. */
  _currentNodeState(environment, taskId) {
    const runtime = environment?.nodeRuntime?.[taskId];
    if (runtime) return runtime;
    const libraryTasks =
      this.getConfig().systems?.[String(environment?.craftingSystemId || '')]?.tasks || [];
    const config = normalizeNodeConfig(
      arrayOrEmpty(libraryTasks).find((task) => task?.id === taskId)?.nodes
    );
    return config ? { ...config, current: config.max } : null;
  }

  /**
   * `interactableRef` when its behaviour is the gathering interactable for this environment and
   * task, else `null`. A listing enumerates many rows, and {@link _resolveNodeSource} does not check
   * identity, so this keeps one interactable's pool on its own row. A blind environment
   * matches on the environment alone, because its attempt draws the task and still routes to the
   * interactable's pool.
   */
  interactableRefFor({ environment, task, interactableRef = null } = {}) {
    if (!interactableRef || typeof this.resolveRegionBehavior !== 'function') return null;
    let view;
    try {
      const behavior = this.resolveRegionBehavior(interactableRef);
      view = behavior ? readInteractableBehaviorSystem(behavior) : null;
    } catch {
      return null;
    }
    if (view?.interactableType !== 'gatheringTask') return null;
    if (!environment?.id || view.environmentId !== String(environment.id)) return null;
    if (environment.selectionMode === 'blind') return interactableRef;
    return task?.id && view.taskId === String(task.id) ? interactableRef : null;
  }

  /**
   * The attempt's node source as a `{ kind, routed, read, deplete }` handle. An
   * `interactableRef` whose behaviour is `taskNodeLink: 'unlinked'` with a node selects that
   * self-authoritative pool, with no library merge; anything else, including a
   * throwing resolver, is the environment pool. `deplete()` takes one unit from the pool as
   * stored, answering `{ node, consumed }`, or nothing when routed to the GM.
   */
  _resolveNodeSource({ environment, task, interactableRef = null } = {}) {
    const target = { environmentId: environment?.id, taskId: task?.id };
    const environmentSource = {
      kind: 'environment',
      // When routed this client never learns the count the GM wrote, so callers must not
      // publish their local `current` as fact (`commitAcceptedAttempt`).
      routed: !!this.depleteEnvironmentNode,
      read: () => task?.nodes ?? null,
      deplete: () =>
        this.depleteEnvironmentNode
          ? this.depleteEnvironmentNode(target)
          : this._depleteEnvironmentPool(target),
    };

    if (!interactableRef || typeof this.resolveRegionBehavior !== 'function') {
      return environmentSource;
    }

    let view = null;
    try {
      const behavior = this.resolveRegionBehavior(interactableRef);
      view = behavior ? readInteractableBehaviorSystem(behavior) : null;
    } catch {
      view = null;
    }
    if (!view || view.taskNodeLink !== 'unlinked' || !view.node) {
      return environmentSource;
    }

    return {
      kind: 'interactable',
      // Written here on the GM, where every start runs. A write the behaviour writer relays from
      // another client would be unordered, so its receipt says `relayed`.
      routed: false,
      read: () => view.node,
      deplete: () => this._depleteInteractablePool(interactableRef),
    };
  }

  /**
   * The active-GM edge of a routed depletion: take one unit from the GM's own stored state, never
   * a node off the wire, so concurrent gatherers add up and a forged request costs one unit.
   * `null` when the environment, the node config or the node economy is absent.
   */
  async applyEnvironmentNodeDepletion({ environmentId, taskId } = {}) {
    const environment = this.environmentStore?.get?.(environmentId);
    if (!environment) return null;
    if (this.nodesEnabled && this.nodesEnabled(environment.craftingSystemId) !== true) return null;
    return this._depleteEnvironmentPool({ environmentId, taskId });
  }

  /** One unit from the stored pool in the store's queue, answering `{ node, consumed }` or `null`. */
  async _depleteEnvironmentPool({ environmentId, taskId }) {
    let consumed = 0;
    const updated = await this.environmentStore?.patchNodeRuntime?.(
      environmentId,
      (runtime, environment) => {
        const existing = this._currentNodeState(environment, taskId);
        if (!existing) return null;
        // Library config is authoritative, so a stale snapshot cannot resurrect an old policy or cap.
        const effective = this._mergeNodeConfigState(
          this._libraryNodeConfigs(environment.craftingSystemId).get(String(taskId)) || null,
          existing
        );
        const node = depleteNodeOnce(effective, { worldTime: Number(this.nowWorldTime?.() ?? 0) });
        if (!node) return null;
        consumed = Number(effective.current || 0) - Number(node.current || 0);
        return { ...runtime, [taskId]: node };
      }
    );
    const node = updated?.nodeRuntime?.[taskId];
    return node ? { node, consumed } : null;
  }

  /** One unit from an unlinked interactable's own pool, re-read inside its queue turn. */
  async _depleteInteractablePool(ref) {
    return queuePoolWrite(interactablePoolKey(ref), async () => {
      const stored = this._interactableNode(ref);
      const node = depleteNodeOnce(stored, { worldTime: Number(this.nowWorldTime?.() ?? 0) });
      if (!node) return null;
      const written = await this.writeInteractableBehavior?.(ref, { node });
      const consumed = Number(stored.current || 0) - Number(node.current || 0);
      return { node, consumed, relayed: written?.relayed === true };
    });
  }

  /**
   * Move one node pool by `delta` units as the keyed write `{ key, seq }` (see
   * `gatheringPoolWriteKey.js`): `-1` takes a unit as `depleteNodeOnce` does, a positive `delta`
   * returns units capped at the pool's current max. An environment pool with no stored entry is an
   * unwritten pool at sequence 0, starting from the library config. Answers `{ node, change }`,
   * the persisted pool and what really moved; throws when the pool no longer answers for the plan.
   */
  async applyKeyedNodeChange({ scope, environmentId, taskId, interactableRef, delta, key, seq }) {
    const turn = (effective) => this._keyedNodeTurn(effective, { delta, key, seq });
    const answer =
      scope === 'interactable'
        ? await this._keyedInteractableChange(interactableRef, turn, key)
        : await this._keyedEnvironmentChange({ environmentId, taskId }, turn, key);
    if (!answer?.node) throw poolWriteRecoveryError('node');
    return { node: cloneJson(answer.node), change: Number(answer.change) || 0 };
  }

  /** The keyed write over `effective`, the pool as read in its own turn. */
  _keyedNodeTurn(effective, { delta, key, seq }) {
    const status = poolWriteState(effective, { key, seq });
    if (status === 'applied') return { node: effective, change: effective.poolWriteChange };
    if (status !== 'pending') return null;
    const worldTime = Number(this.nowWorldTime?.() ?? 0);
    const max = numberOrNull(effective.max);
    const raised = Number(effective.current || 0) + Number(delta || 0);
    const next =
      delta < 0
        ? depleteNodeOnce(effective, { worldTime })
        : { ...cloneJson(effective), current: max === null ? raised : Math.min(max, raised) };
    const change = Number(next.current || 0) - Number(effective.current || 0);
    return {
      node: { ...next, ...keyedPoolWriteFields(effective, key, change) },
      change,
      write: true,
    };
  }

  /** The environment pool as the keyed write reads it, library config merged; `null` when gone. */
  _effectiveEnvironmentNode(environment, taskId) {
    const existing = environment ? this._currentNodeState(environment, taskId) : null;
    if (!existing) return null;
    const library = this._libraryNodeConfigs(environment.craftingSystemId).get(String(taskId));
    return this._mergeNodeConfigState(library || null, existing);
  }

  async _keyedEnvironmentChange({ environmentId, taskId }, turn, key) {
    let answer = null;
    const landed = await settleKeyedWrite({
      key,
      reread: () =>
        this._effectiveEnvironmentNode(this.environmentStore?.get?.(environmentId), taskId),
      write: async () => {
        await this.environmentStore?.patchNodeRuntime?.(
          environmentId,
          (runtime, environment) => {
            answer = turn(this._effectiveEnvironmentNode(environment, taskId));
            return answer?.write ? { ...runtime, [taskId]: answer.node } : null;
          },
          { keyed: true }
        );
        return null;
      },
    });
    return landed?.applied ? { node: landed.entry, change: landed.change } : answer;
  }

  async _keyedInteractableChange(ref, turn, key) {
    return queuePoolWrite(interactablePoolKey(ref), async () => {
      const answer = turn(this._interactableNode(ref));
      if (!answer?.write) return answer;
      const landed = await settleKeyedWrite({
        key,
        reread: () => this._interactableNode(ref),
        write: () =>
          updateInteractableBehaviorStrict(this.resolveRegionBehavior?.(ref), {
            system: { node: answer.node },
          }),
      });
      return landed?.applied ? { node: landed.entry, change: landed.change } : answer;
    });
  }

  /** An unlinked interactable's own stored node, or `null`; never throws. */
  _interactableNode(ref) {
    try {
      const view = readInteractableBehaviorSystem(this.resolveRegionBehavior?.(ref));
      return view?.taskNodeLink === 'unlinked' ? (view.node ?? null) : null;
    } catch {
      return null;
    }
  }

  /**
   * The commit evidence of one depletion. `remaining` and `consumed` are the stored pool's when
   * this client wrote it. Otherwise they are guesses, marked `authoritative: false`, which
   * consumers publishing a durable number (`GatheringEngine#_postGatheringChatMessage`) suppress;
   * `redactRichEvidence` still reads `remaining` for blind `available` reporting.
   */
  async depleteForCommit(source, taskId) {
    const answer = await source.deplete();
    const evidence = { taskId, scope: source.kind };
    if (answer?.node) {
      // A stored pool came back, so this client wrote it: the depletion writer applies on the GM.
      const authoritative = answer.relayed !== true;
      return {
        ...evidence,
        consumed: answer.consumed,
        remaining: answer.node.current,
        authoritative,
      };
    }
    const read = source.read();
    // A request routed to the GM is guessed as one unit; a local write with no receipt took none.
    if (source.routed === true) {
      const guess = depleteNodeOnce(read, { worldTime: 0 });
      return { ...evidence, consumed: 1, remaining: guess?.current ?? 0, authoritative: false };
    }
    return {
      ...evidence,
      consumed: 0,
      remaining: Number(read?.current ?? 0),
      authoritative: false,
    };
  }

  /**
   * Respawn one environment's `overTime` pools as world time passes; the caller gates on
   * `nodes.enabled`. Expression amounts are rolled first, up to each pool's room, then every pool
   * is re-read and advanced in one queued write, so a depletion landing while the dice rolled is
   * kept; if that depletion left a pool more room, the shortfall is rolled and the write retried. A pool that has
   * gone is skipped. `nodeRespawned` fires after the write, once per pool that gained.
   */
  async respawnNodes({ environment, worldTime } = {}) {
    if (!environment) return null;
    const now = Number(worldTime);
    if (!Number.isFinite(now)) return null;

    // `nodeRuntime` holds only state; the config is always the current library task's, or a
    // pool seeded under an older policy would never respawn. Sequential, as expressions await.
    const libNodes = this._libraryNodeConfigs(environment.craftingSystemId);
    const effective = (taskId, node) =>
      this._mergeNodeConfigState(libNodes.get(String(taskId)) || null, node);
    const rolls = new Map();
    const rollFor = async (runtime) => {
      for (const [taskId, node] of Object.entries(runtime ?? {})) {
        const held = rolls.get(taskId) ?? [];
        rolls.set(
          taskId,
          await this._prerollRespawn(effective(taskId, node), now, environment, held)
        );
      }
    };
    const short = (runtime) =>
      Object.entries(runtime).some(
        ([taskId, node]) =>
          this._respawnRollsNeeded(effective(taskId, node), now) > (rolls.get(taskId)?.length ?? 0)
      );

    let gains = [];
    let shortRuntime = null;
    const write = (final) =>
      this.environmentStore.patchNodeRuntime(environment.id, (runtime) => {
        // A depletion since the snapshot widened a pool's room: roll outside the turn, retry once.
        if (!final && short(runtime)) {
          shortRuntime = runtime;
          return null;
        }
        gains = [];
        let changed = false;
        for (const [taskId, node] of Object.entries(runtime)) {
          const result = this._respawnWithRolls(effective(taskId, node), now, rolls.get(taskId));
          if (!result.changed) continue;
          changed = true;
          runtime[taskId] = result.node;
          if (result.gained)
            gains.push({ environmentId: environment.id, taskId, ...result.gained });
        }
        return changed ? runtime : null;
      });
    await rollFor(environment.nodeRuntime);
    let updated = await write(false);
    if (shortRuntime) {
      await rollFor(shortRuntime);
      updated = await write(true);
    }
    if (!updated) return null;
    for (const gain of gains) this.callHook('fabricate.gathering.nodeRespawned', gain);
    return updated;
  }

  /** A system's library node configs by task id. */
  _libraryNodeConfigs(systemId) {
    const tasks = this.getConfig().systems?.[String(systemId || '')]?.tasks;
    const map = new Map();
    if (Array.isArray(tasks)) {
      for (const task of tasks) {
        if (task?.id && task.nodes) map.set(String(task.id), task.nodes);
      }
    }
    return map;
  }

  /**
   * The library node config, `max` included, with only the stored state kept: `current`,
   * clamped to the library cap, and the respawn anchor and roll. `stored` alone when the library
   * task has no node config.
   */
  _mergeNodeConfigState(libNode, stored) {
    if (!libNode) return stored;
    const storedRespawn = stored?.respawn || {};
    const max = Number(libNode.max);
    const storedCurrent = Number(stored?.current);
    const merged = {
      ...nodeExtraFields(stored),
      ...cloneJson(libNode),
      current: Number.isFinite(storedCurrent)
        ? Number.isFinite(max)
          ? Math.min(storedCurrent, max)
          : storedCurrent
        : libNode.current,
      respawn: {
        ...cloneJson(libNode.respawn || { policy: 'manual' }),
        lastEvaluatedWorldTime: numberOrNull(storedRespawn.lastEvaluatedWorldTime),
        nextEvaluationWorldTime: numberOrNull(storedRespawn.nextEvaluationWorldTime),
        lastRoll:
          storedRespawn.lastRoll && typeof storedRespawn.lastRoll === 'object'
            ? cloneJson(storedRespawn.lastRoll)
            : null,
      },
    };
    if (stored?.showCountsToPlayers === true) merged.showCountsToPlayers = true;
    return merged;
  }

  /**
   * How many expression amounts one `overTime` pool can use at `now`: one per elapsed interval,
   * at most its room, as `respawnNodeOnce` bounds them. The anchor must come from
   * `resolveAccrualAnchor`, since a `null` anchor reads as 0 to a finiteness test.
   */
  _respawnRollsNeeded(nodes, now) {
    const respawn = nodes?.respawn;
    if (respawn?.policy !== 'overTime' || (respawn.gainMode || 'guaranteed') !== 'expression') {
      return 0;
    }
    const interval = respawn.intervalUnit
      ? durationToSeconds(this.secondsPerUnit, respawn.intervalAmount, respawn.intervalUnit)
      : Number(respawn.intervalSeconds || 0);
    const last = resolveAccrualAnchor(respawn.lastEvaluatedWorldTime, now);
    if (!(interval > 0) || now <= last) return 0;
    const room = Math.max(0, Number(nodes.max || 0) - Number(nodes.current || 0));
    return Math.min(Math.max(0, Math.floor((now - last) / interval)), room);
  }

  /** Rolls what `nodes` can use at `now` beyond the `rolls` already held, outside any turn. */
  async _prerollRespawn(nodes, now, environment = null, rolls = []) {
    const needed = this._respawnRollsNeeded(nodes, now);
    for (let i = rolls.length; i < needed; i++) {
      rolls.push(
        await this._respawnExpressionAmount({
          expression: nodes.respawn.amountExpression,
          environment,
        })
      );
    }
    return rolls;
  }

  /**
   * One synchronous `respawnNodeOnce` step over pre-rolled amounts, answering `{ changed, node }`
   * and, when the count rose, `gained: { amount, current, max }`.
   */
  _respawnWithRolls(nodes, now, rolls = []) {
    const respawn = nodes?.respawn;
    if (!nodes || !respawn || respawn.policy !== 'overTime') {
      return { changed: false, node: nodes };
    }
    let cursor = 0;
    const before = Number(nodes.current || 0);
    const { changed, node } = respawnNodeOnce(nodes, {
      now,
      secondsPerUnit: (unit) => this._respawnIntervalSecondsSeam(respawn, unit),
      // A raw 1..100 roll; the math hits on `roll <= chance*100` and persists it in `lastRoll`.
      rollChance: () => Number(this.rollD100()),
      rollExpression: () => Number(rolls[cursor++] || 0),
    });
    const current = Number(node?.current ?? before);
    // A seed or an anchor advance with no room changes the node but gains nothing.
    if (!changed || current === before) return { changed, node };
    const max = Number(node?.max ?? nodes.max ?? 0);
    return { changed, node, gained: { amount: current - before, current, max } };
  }

  /**
   * Respawn one self-authoritative interactable pool, with no library merge. Answers
   * `{ changed, node }`. Given `ref` and `write`, the pool is re-read and written in its queue
   * turn after the dice roll; otherwise the caller persists the node.
   */
  async respawnInteractableNode({ node, worldTime, ref = null, write = null } = {}) {
    const now = Number(worldTime);
    if (!node || node.respawn?.policy !== 'overTime' || !Number.isFinite(now)) {
      return { changed: false, node };
    }
    const rolls = await this._prerollRespawn(node, now);
    if (!ref || typeof write !== 'function') return this._respawnWithRolls(node, now, rolls);
    const turn = (final) =>
      queuePoolWrite(interactablePoolKey(ref), async () => {
        const stored = this._interactableNode(ref);
        if (!stored) return { changed: false, node: null };
        if (!final && this._respawnRollsNeeded(stored, now) > rolls.length)
          return { short: stored };
        const result = this._respawnWithRolls(stored, now, rolls);
        if (result.changed) await write(result.node);
        return result;
      });
    const first = await turn(false);
    if (!first.short) return first;
    // A depletion since the read widened the room: roll the shortfall outside the turn, retry once.
    await this._prerollRespawn(first.short, now, null, rolls);
    return turn(true);
  }

  /** One calendar-aware unit; the math falls back to legacy `intervalSeconds` itself. */
  _respawnIntervalSecondsSeam(respawn, unit) {
    return durationToSeconds(this.secondsPerUnit, 1, unit);
  }

  /**
   * One interval's gain for an `expression` respawn, a non-negative integer. There is no actor,
   * so `@actor.*` resolves to 0; never throws.
   */
  async _respawnExpressionAmount({ expression, environment = null } = {}) {
    if (expression === null || expression === undefined || String(expression).trim() === '')
      return 0;
    let value;
    try {
      value =
        typeof this.evaluateExpression === 'function'
          ? await this.evaluateExpression({
              expression: String(expression),
              provider: null,
              actor: null,
              kind: 'nodeRespawn',
              system: null,
              environment,
            })
          : // No Roll available (e.g. headless): a plain number still resolves.
            Number(expression);
    } catch {
      // A malformed formula gains nothing rather than abort the environment's respawn.
      return 0;
    }
    const numeric = Number(value);
    return Math.max(0, Math.round(Number.isFinite(numeric) ? numeric : 0));
  }
}
