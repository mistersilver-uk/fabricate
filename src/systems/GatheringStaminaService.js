import { isSafeFlagKeySegment, markForcedDeletion } from '../config/flags.js';

import { updateActorState } from './gatheringPoolQueue.js';
import {
  keyedPoolWriteFields,
  poolWriteRecoveryError,
  poolWriteState,
  settleKeyedWrite,
} from './gatheringPoolWriteKey.js';
import {
  cloneJson,
  durationToSeconds,
  nonNegativeNumber,
  numberOrNull,
  readState,
  withHistory,
} from './gatheringRichStateInternals.js';

const warnedUnsafeKeys = new Set();

/**
 * The partial `gatheringState` tree that writes `entry` into one pool, deleting the retired keys a
 * rebuilt pool drops: the legacy `provider` always, and `maxOverride` when `clearsOverride`. The
 * list is fixed, so a stored key no writer knows survives. Foundry splits a dotted system id into
 * nested keys, so that pool is never read back; it is written as before and warned about once.
 */
function poolPatch(key, stored, entry, { clearsOverride = false, history = null } = {}) {
  const node = { ...entry };
  const retired = ['provider', ...(clearsOverride ? ['maxOverride'] : [])];
  if (isSafeFlagKeySegment(key)) {
    for (const field of retired) if (stored && field in stored) markForcedDeletion(node, field);
  } else if (!warnedUnsafeKeys.has(key)) {
    warnedUnsafeKeys.add(key);
    console.warn(
      `Fabricate | Stamina for system "${key}" is not read back: its id is not a safe flag key`
    );
  }
  return { stamina: { [key]: node }, ...(history && { history }) };
}

/**
 * Owns the per-actor stamina subsystem extracted from
 * {@link GatheringRichStateService}: seeding pools from system expression
 * templates, GM set/adjust, and world-time regeneration. Behaviour and
 * persisted shapes are identical to the prior in-place implementation; the
 * parent delegates its public stamina methods here.
 *
 * All Foundry/calendar/economy coupling is injected, so this collaborator never
 * reaches for globals: the economy block is read through `getSystemEconomy`
 * (the parent's single normalized read path), expressions resolve through the
 * same `evaluateExpression` seam d100 uses, regen interval lengths come from the
 * calendar-aware `secondsPerUnit`, history ids/world-time come from the parent's
 * `historyEvent`/`now`, and hooks fire through `callHook`.
 */
export class GatheringStaminaService {
  /**
   * @param {object} options
   * @param {Function} options.getSystemEconomy Normalized economy block reader
   *   keyed by system id (the parent's `_systemEconomy`).
   * @param {Function} [options.evaluateExpression] Async expression evaluator.
   * @param {Function} [options.secondsPerUnit] Seam resolving one regen unit to
   *   seconds (calendar-aware day/week lengths).
   * @param {Function} [options.now] Current world-time getter.
   * @param {Function} [options.callHook] Hook dispatcher.
   * @param {Function} [options.historyEvent] History-event factory (id + worldTime).
   */
  constructor({
    getSystemEconomy,
    evaluateExpression = null,
    secondsPerUnit = null,
    now = () => 0,
    callHook = () => {},
    historyEvent = null,
  } = {}) {
    this.getSystemEconomy = getSystemEconomy;
    this.evaluateExpression = evaluateExpression;
    this.secondsPerUnit = typeof secondsPerUnit === 'function' ? secondsPerUnit : () => 3600;
    this.now = typeof now === 'function' ? now : () => 0;
    this.callHook = typeof callHook === 'function' ? callHook : () => {};
    this.historyEvent =
      typeof historyEvent === 'function'
        ? historyEvent
        : (type, data = {}) => ({ type, ...cloneJson(data) });
  }

  getActorStamina(actor, systemId = null) {
    return this._staminaView(readState(actor).stamina?.[systemId || 'default'] || {});
  }

  /** A stored pool as read. */
  _staminaView(stamina) {
    // Pools are materialized per character at seed time (the system max/start
    // expressions are rolled once into numbers), so this stays synchronous and
    // simply reads the stored values. A character with no pool reads `null`.
    // `max` is the rolled value; an optional GM `maxOverride` layers over it.
    const rolledMax = numberOrNull(stamina.max);
    const maxOverride = numberOrNull(stamina.maxOverride);
    const max = maxOverride ?? rolledMax; // effective cap
    const storedCurrent = numberOrNull(stamina.current);
    const current = storedCurrent ?? max;
    return {
      current,
      max,
      rolledMax,
      maxOverride,
      // Read-time compatibility: a never-rewritten legacy pool persisted with
      // `provider: 'external'` reads back as a read-only max.
      maxReadOnly: stamina.maxReadOnly === true || stamina.provider === 'external',
      regenerationMode: stamina.regenerationMode || 'manual',
    };
  }

  /**
   * Materialize a character's stamina pool from the system `max`/`start`
   * expression templates, rolling them once and persisting the resulting
   * numbers. Idempotent: a character that already has a pool keeps it unless
   * `force` is set (the GM Roll/Reset path). No-ops when stamina is disabled or
   * when the max template is blank/non-finite (⇒ no pool, stamina unenforced).
   *
   * @param {object} payload
   * @returns {Promise<object|null>} The materialized pool, or null on no-op.
   */
  async seedActorStaminaIfNeeded({
    actor,
    systemId,
    system = null,
    environment = null,
    force = false,
  } = {}) {
    const key = systemId || 'default';
    const econ = this.getSystemEconomy(key);
    if (econ.stamina?.enabled !== true) return null;

    const existing = readState(actor).stamina?.[key];
    if (!force && existing && numberOrNull(existing.max) != null) {
      return cloneJson(existing);
    }

    const maxValue = await this._evaluateStaminaExpression({
      expression: econ.stamina?.max,
      actor,
      system,
      environment,
      kind: 'staminaMax',
    });
    if (maxValue == null) return null; // no max configured ⇒ leave unseeded (stamina unenforced)
    const max = Math.max(0, Math.round(maxValue));

    const startRaw = await this._evaluateStaminaExpression({
      expression: econ.stamina?.start,
      actor,
      system,
      environment,
      kind: 'staminaStart',
    });
    const start = startRaw == null ? max : Math.max(0, Math.round(startRaw)); // blank start ⇒ full

    const entry = {
      maxReadOnly: false,
      regenerationMode: econ.stamina?.regen?.policy === 'overTime' ? 'auto' : 'manual',
      current: Math.min(start, max),
      max,
      lastRegenWorldTime: this.now(),
    };
    // Rolled first; a pool another write seeded while the dice rolled is kept unless `force`.
    const answer = await updateActorState(actor, (state) => {
      const stored = state.stamina?.[key];
      if (!force && stored && numberOrNull(stored.max) != null) return { result: stored };
      const event = this.historyEvent('stamina.seed', {
        systemId: key,
        current: entry.current,
        max,
      });
      const history = withHistory(state, event);
      return { patch: poolPatch(key, stored, entry, { clearsOverride: true, history }) };
    });
    if (answer.result) return cloneJson(answer.result);
    this.callHook('fabricate.gathering.staminaSeeded', {
      actor,
      systemId: key,
      stamina: cloneJson(entry),
    });
    return cloneJson(entry);
  }

  /**
   * Evaluate a stamina expression template against an actor, returning a finite
   * number or null when the template is blank/unresolvable. Reuses the same
   * Roll-backed `evaluateExpression` seam regen uses.
   */
  async _evaluateStaminaExpression({
    expression,
    actor,
    system = null,
    environment = null,
    kind = 'stamina',
  } = {}) {
    if (expression == null || expression === '') return null;
    const value =
      typeof this.evaluateExpression === 'function'
        ? await this.evaluateExpression({
            expression: String(expression),
            provider: null,
            actor,
            kind,
            system,
            environment,
          })
        : Number(expression);
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  }

  async setActorStamina(actor, { systemId = 'default', ...values } = {}) {
    const key = systemId || 'default';
    const { result: next } = await updateActorState(actor, (state) => {
      const stored = state.stamina?.[key];
      const { entry, override } = this._setEntry(stored || {}, values);
      const event = this.historyEvent('stamina.set', {
        systemId: key,
        current: entry.current,
        max: entry.max,
        maxOverride: override,
      });
      // The anchor is carried in the answer, never re-sent: a GM set does not move the regen clock.
      const { lastRegenWorldTime: _anchor, ...written } = entry;
      const history = withHistory(state, event);
      const clearsOverride = override == null;
      return { patch: poolPatch(key, stored, written, { clearsOverride, history }), result: entry };
    });
    this.callHook('fabricate.gathering.staminaAdjusted', {
      actor,
      systemId: key,
      stamina: cloneJson(next),
    });
    return cloneJson(next);
  }

  /** The pool a GM set writes over `previous`, and the override it leaves. */
  _setEntry(
    previous,
    {
      current = null,
      max = null,
      maxOverride,
      maxReadOnly,
      // Legacy API back-compat: a `provider: 'external'` argument maps to a
      // read-only max. Any other legacy provider value is treated as writable.
      provider,
      regenerationMode = 'manual',
    }
  ) {
    // Resolve the read-only-max flag from the incoming arg (preferring the new
    // boolean, falling back to a legacy `provider: 'external'`) and, when the
    // arg is silent, from the prior entry (including its own legacy provider).
    const argMaxReadOnly =
      maxReadOnly === undefined
        ? provider === undefined
          ? undefined
          : provider === 'external'
        : maxReadOnly === true;
    const priorMaxReadOnly = previous.maxReadOnly === true || previous.provider === 'external';
    const effectiveMaxReadOnly = argMaxReadOnly === undefined ? priorMaxReadOnly : argMaxReadOnly;
    const priorMax = numberOrNull(previous.max);
    const providedMax = numberOrNull(max);
    // `max` is the rolled cap. When omitted, the prior rolled max is preserved
    // (the panel only edits current + override). When provided: writable pools
    // accept it freely; a read-only-max pool's maximum is fixed once
    // established, but an as-yet unset pool may still be initialized.
    const rolledMax =
      providedMax != null && (!effectiveMaxReadOnly || priorMax == null) ? providedMax : priorMax;
    // `maxOverride`: undefined preserves the prior override; a finite number
    // sets it; null/'' clears it. The effective cap is the override, else rolled.
    const override =
      maxOverride === undefined
        ? numberOrNull(previous.maxOverride)
        : maxOverride === null || maxOverride === ''
          ? null
          : nonNegativeNumber(maxOverride, 0);
    const effectiveMax = override ?? rolledMax;
    let currentValue = nonNegativeNumber(current, previous.current ?? 0);
    if (Number.isFinite(Number(effectiveMax)))
      currentValue = Math.min(currentValue, Number(effectiveMax));
    const next = {
      maxReadOnly: effectiveMaxReadOnly,
      regenerationMode: regenerationMode || previous.regenerationMode || 'manual',
      current: currentValue,
      max: rolledMax,
      ...(!(override == null) && { maxOverride: override }),
      // Preserve the regen anchor so a manual GM set does not reset the clock.
      ...(!(previous.lastRegenWorldTime === undefined) && {
        lastRegenWorldTime: previous.lastRegenWorldTime,
      }),
    };
    return { entry: next, override };
  }

  /**
   * Spend one accepted attempt's stamina and return its evidence. A later commit of a run passes
   * `startCommit`, what its start recorded: it spends none and keeps that record, or reports the
   * cost when the run kept none (a legacy waiting run).
   */
  async spendForCommit({ actor, systemId, system, environment, task, startCommit, resolveCost }) {
    if (startCommit?.stamina !== undefined) return cloneJson(startCommit.stamina);
    const base = Number(task?.staminaCost || 0);
    if (this.getSystemEconomy(systemId).stamina?.enabled !== true || base <= 0) return null;
    await this.seedActorStaminaIfNeeded({ actor, systemId, system, environment });
    // Only spend when a pool exists (max configured); no max ⇒ no stamina limit.
    if (this.getActorStamina(actor, systemId).max == null) return null;
    const cost = await resolveCost();
    if (cost <= 0) return null;
    if (!startCommit) await this.adjustActorStamina(actor, { systemId, delta: -cost });
    return { spent: cost, base };
  }

  /**
   * Move one pool by `delta` as the keyed write `{ key, seq }` (see `gatheringPoolWriteKey.js`):
   * the value, clamped to `[0, max]`, and the three Pool Write Key fields in one update. Answers
   * `{ entry, change }`, `change` being what really moved, read back when the write had already
   * landed; throws when the pool no longer answers for the plan.
   */
  async applyKeyedChange(actor, { systemId = 'default', delta = 0, key, seq } = {}) {
    const poolKey = systemId || 'default';
    const answer = await settleKeyedWrite({
      key,
      reread: () => readState(actor).stamina?.[poolKey] ?? null,
      write: () =>
        updateActorState(actor, (state) => this._keyedChange(state, { poolKey, delta, key, seq })),
    });
    if (answer?.recoveryRequired) throw poolWriteRecoveryError('stamina');
    if (answer.written) {
      this.callHook('fabricate.gathering.staminaAdjusted', {
        actor,
        systemId: poolKey,
        stamina: cloneJson(answer.entry),
      });
    }
    return { entry: cloneJson(answer.entry), change: Number(answer.change) || 0 };
  }

  /** One keyed stamina turn over fresh `state`; see {@link applyKeyedChange}. */
  _keyedChange(state, { poolKey, delta, key, seq }) {
    const stored = state.stamina?.[poolKey];
    const status = poolWriteState(stored, { key, seq });
    if (status === 'applied') return { entry: stored, change: stored.poolWriteChange };
    if (status !== 'pending') return { recoveryRequired: true };
    const view = this._staminaView(stored);
    const before = Number(view.current || 0);
    const raised = Math.max(0, before + Number(delta || 0));
    const current = view.max === null ? raised : Math.min(raised, view.max);
    const change = current - before;
    const written = { current, ...keyedPoolWriteFields(stored, key, change) };
    const event = this.historyEvent('stamina.adjust', {
      systemId: poolKey,
      delta: change,
      current,
    });
    return {
      patch: { stamina: { [poolKey]: written }, history: withHistory(state, event) },
      entry: { ...stored, ...written },
      change,
      written: true,
    };
  }

  async adjustActorStamina(actor, { systemId = 'default', delta = 0 } = {}) {
    const key = systemId || 'default';
    const { result: entry } = await updateActorState(actor, (state) => {
      const previous = state.stamina?.[key] || {};
      const effective = this._staminaView(previous);
      const next = Math.max(0, Number(effective.current || 0) + Number(delta || 0));
      const clamped = effective.max === null ? next : Math.min(next, effective.max);
      // Preserve the stored max verbatim (null stays null) so the system default
      // max stays authoritative when no per-actor override exists.
      const previousOverride = numberOrNull(previous.maxOverride);
      const written = {
        maxReadOnly: previous.maxReadOnly === true || previous.provider === 'external',
        regenerationMode: previous.regenerationMode || effective.regenerationMode || 'manual',
        current: clamped,
        max: numberOrNull(previous.max),
        ...(!(previousOverride == null) && { maxOverride: previousOverride }),
      };
      const event = this.historyEvent('stamina.adjust', {
        systemId: key,
        delta: Number(delta || 0),
        current: clamped,
      });
      const patch = poolPatch(key, previous, written, {
        clearsOverride: previousOverride == null,
        history: withHistory(state, event),
      });
      const anchor = previous.lastRegenWorldTime;
      return {
        patch,
        result: { ...written, ...(anchor !== undefined && { lastRegenWorldTime: anchor }) },
      };
    });
    this.callHook('fabricate.gathering.staminaAdjusted', {
      actor,
      systemId: key,
      stamina: cloneJson(entry),
    });
    return cloneJson(entry);
  }

  /**
   * Regenerate one actor's stamina for a stamina-mode system as world time
   * passes. Adds the configured per-interval amount once for each whole
   * `regen.unit` elapsed since the last evaluation, clamps to the pool max, and
   * advances the persisted anchor by exactly the consumed intervals so the
   * fractional remainder accrues toward the next tick. No-ops when the system
   * does not have stamina enabled, regen is off, the pool has no max, or world
   * time has not advanced a full interval.
   *
   * `lastRegenWorldTime` is an accrual anchor and is monotonic
   * non-decreasing, in three cases:
   *  - absent (no key, or a non-finite value) → seed it at `now` and persist. This
   *    is the pool `setActorStamina` produces on an actor with no prior entry (it
   *    carries the anchor forward only when a previous one existed), so a GM
   *    `setGatheringStamina` on a fresh actor lands here. Freezing instead of
   *    seeding would stop that pool regenerating permanently and invisibly.
   *  - present and `now < anchor` (world time ran backwards) → freeze: write no
   *    actor state at all. Re-anchoring would mint free stamina on the way
   *    forward again.
   *  - present and `now === anchor` → nothing to do.
   * The anchor may therefore legitimately sit AHEAD of `now` — after a rewind, or
   * on an actor imported from a world whose timeline ran further ahead.
   *
   * @param {object} payload
   * @returns {Promise<object|null>} The updated stamina entry, or null on no-op.
   */
  async regenerateActorStamina({
    actor,
    systemId,
    system = null,
    environment = null,
    worldTime,
  } = {}) {
    const key = systemId || 'default';
    const econ = this.getSystemEconomy(key);
    if (econ.stamina?.enabled !== true) return null;
    const regen = econ.stamina?.regen || {};
    if (regen.policy !== 'overTime') return null;
    const interval = durationToSeconds(this.secondsPerUnit, 1, regen.unit);
    if (!(interval > 0)) return null;

    const now = Number(worldTime);
    if (!Number.isFinite(now)) return null;
    // The amount is rolled outside the turn, only once a turn finds it is needed, and that
    // turn then re-reads the pool, so a write landing while the dice rolled is never lost.
    let perInterval = null;
    for (;;) {
      const answer = await updateActorState(actor, (state) =>
        this._regenChange(state, { key, now, interval, perInterval })
      );
      if (answer?.needsAmount !== true) return this._regenerated(actor, key, answer);
      perInterval = await this._regenAmountPerInterval({ actor, system, environment, regen });
    }
  }

  /** One regeneration turn over fresh `state`; see {@link regenerateActorStamina}. */
  _regenChange(state, { key, now, interval, perInterval }) {
    const entry = state.stamina?.[key];
    if (!entry) return null; // regen only tops up materialized pools, never creates them
    // Effective cap: the GM override if set, else the rolled max.
    const max = numberOrNull(entry.maxOverride) ?? numberOrNull(entry.max);
    if (max == null) return null;
    const anchorPatch = (anchor) => ({ stamina: { [key]: { lastRegenWorldTime: anchor } } });
    // Absent anchor FIRST, ahead of the backward comparison (see the doc block):
    // seed at `now` and persist, so a pool materialized without an anchor starts
    // accruing from this instant instead of freezing forever. Nullish OR
    // non-finite, mirroring `numberOrNull`, so a garbage anchor cannot persist as
    // `NaN`. A seed is not a regeneration, so it grants no backlog.
    const storedAnchor = entry.lastRegenWorldTime;
    if (storedAnchor == null || !Number.isFinite(Number(storedAnchor))) {
      return { patch: anchorPatch(now) };
    }
    const last = Number(storedAnchor);
    // World time stood still or ran backwards: freeze the accrual anchor and
    // write no actor state at all.
    if (now <= last) return null;
    const intervals = Math.floor((now - last) / interval);
    if (intervals <= 0) return null; // keep the anchor so the remainder accrues

    const before = Number(entry.current || 0);
    const advancedAnchor = last + intervals * interval;
    if (before >= max) return { patch: anchorPatch(advancedAnchor) };
    if (perInterval === null) return { needsAmount: true };

    const nextCurrent = perInterval > 0 ? Math.min(max, before + perInterval * intervals) : before;
    const changed = { current: nextCurrent, lastRegenWorldTime: advancedAnchor };
    const event = this.historyEvent('stamina.regen', {
      systemId: key,
      amount: nextCurrent - before,
      current: nextCurrent,
      max,
    });
    return {
      patch: { stamina: { [key]: changed }, history: withHistory(state, event) },
      result: { next: { ...entry, ...changed }, amount: nextCurrent - before },
    };
  }

  /** The regenerated pool, announced after its write; `null` when the turn only moved an anchor. */
  _regenerated(actor, key, answer) {
    if (!answer?.result) return null;
    const { next, amount } = answer.result;
    this.callHook('fabricate.gathering.staminaRegenerated', {
      actor,
      systemId: key,
      amount,
      stamina: cloneJson(next),
    });
    return cloneJson(next);
  }

  /**
   * The stamina an actor regenerates per elapsed `regen.unit`: `regen.amount`
   * evaluated per actor as a single expression (a plain number or a formula
   * with character references, e.g. "1 + @abilities.con.mod"). Floored at 0 and
   * rounded to an integer so multi-interval catch-up is deterministic.
   *
   * @param {object} payload
   * @returns {Promise<number>} Non-negative integer amount per interval.
   */
  async _regenAmountPerInterval({
    actor,
    systemId: _systemId,
    system = null,
    environment = null,
    regen,
  } = {}) {
    const expression = regen?.amount;
    if (expression == null || expression === '') return 0;
    const value =
      typeof this.evaluateExpression === 'function'
        ? await this.evaluateExpression({
            expression: String(expression),
            provider: null,
            actor,
            kind: 'staminaRegen',
            system,
            environment,
          })
        : // No Roll available (e.g. headless): a plain number still resolves.
          Number(expression);
    const numeric = Number(value);
    return Math.max(0, Math.round(Number.isFinite(numeric) ? numeric : 0));
  }
}
