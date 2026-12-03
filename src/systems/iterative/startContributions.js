/**
 * Starting-counter contributions (`recipes-and-steps` § Starting-counter contributions): what each
 * component a step start consumes adds to the starting value of each counter the recipe tracks.
 * Pure; dice come from the injected `rollDie`, and nothing given is mutated.
 */
import { arrayOrEmpty } from '../../utils/scalars.js';
import { startRuleFault } from '../normalize/iterativeStartRules.js';

import { clampToBounds, effectiveBounds, expressionRoots } from './attemptLibrary.js';
import { evaluateIterativeExpression } from './expression.js';
import {
  ITERATIVE_ATTEMPT_REFUSALS,
  ITERATIVE_CONTRIBUTION_REFUSALS,
  refuse,
} from './iterativeRefusals.js';
import { expressionRefusal } from './preflightAttempt.js';

const ruleFault = (entryId) =>
  refuse(ITERATIVE_ATTEMPT_REFUSALS.invalidEntry, { entryId, kind: 'startRule' });

/**
 * Each consumed row with the rules it applies: the option's override (`source: 'recipe'`), else
 * its component's (`'component'`). `{ refusal }` for a rule list or rule kept as authored.
 */
function ruleSources(consumed, componentRules) {
  const byComponent = new Map(
    arrayOrEmpty(componentRules).map((entry) => [entry?.componentId, entry?.rules])
  );
  const sources = [];
  for (const row of arrayOrEmpty(consumed)) {
    const source = row.override == null ? 'component' : 'recipe';
    const rules = source === 'recipe' ? row.override : (byComponent.get(row.componentId) ?? []);
    if (!Array.isArray(rules)) return { refusal: ruleFault(row.componentId) };
    const faulty = rules.find((rule) => startRuleFault(rule) !== null);
    if (faulty) return { refusal: ruleFault(faulty?.id ?? null) };
    sources.push({ ...row, source, rules });
  }
  return { sources };
}

/** One rule's contribution: the amount evaluated once, times units per unit, then capped. */
function contribution(rule, { componentId, units, source }, context) {
  const outcome = evaluateIterativeExpression(rule.amount, { profile: 'start', ...context });
  if (!outcome.ok) return expressionRefusal(rule.id, outcome.reason);
  if (outcome.value < 0)
    return expressionRefusal(rule.id, ITERATIVE_CONTRIBUTION_REFUSALS.negativeAmount);
  const raw = rule.per === 'once' ? outcome.value : outcome.value * units;
  if (!Number.isFinite(raw))
    return expressionRefusal(rule.id, ITERATIVE_CONTRIBUTION_REFUSALS.nonFinite);
  const magnitude = Number.isFinite(rule.cap) ? Math.min(raw, rule.cap) : raw;
  const delta = rule.op === 'subtract' ? 0 - magnitude : magnitude;
  const rolls = outcome.dice.map((term) => term.value);
  return { ok: true, row: { componentId, ruleId: rule.id, source, units, delta, rolls } };
}

/** Every contribution to `counterId`, in consumption order and then rule order. */
function counterContributions(counterId, sources, context) {
  const pairs = sources.flatMap((source) =>
    source.rules.filter((rule) => rule.counterId === counterId).map((rule) => [rule, source])
  );
  const rows = [];
  for (const [rule, source] of pairs) {
    const made = contribution(rule, source, context);
    if (!made.ok) return made;
    rows.push(made.row);
  }
  return { ok: true, rows };
}

/** `row` with its contributions added and the value held to bounds once more. */
function contributedRow(row, contributions, library) {
  const raw = contributions.reduce((total, entry) => total + entry.delta, row.value);
  const value = clampToBounds(raw, effectiveBounds(row.counterId, library));
  return { ...row, value, clamped: row.clamped || value !== raw, contributions };
}

/**
 * `{ ok: true, state }`: `built` with each consumed component's contributions applied, one Counter
 * Instance at a time in authored order, so each instance's dice follow every start formula's.
 * `consumed` is `[{ componentId, units, override }]`; a refusal leaves nothing applied.
 */
export function withContributions(built, { library, consumed, componentRules, rollData, rollDie }) {
  const { sources, refusal } = ruleSources(consumed, componentRules);
  if (refusal) return refusal;
  const roots = expressionRoots(library, {
    counters: new Map(),
    sessionCount: 0,
    checkValue: null,
  });
  const context = { roots, rollData, rollDie };
  const startedWith = [...built.startedWith];
  for (const { counterId } of arrayOrEmpty(library?.instances)) {
    const index = startedWith.findIndex((row) => row?.counterId === counterId);
    if (index === -1) continue;
    const made = counterContributions(counterId, sources, context);
    if (!made.ok) return made;
    if (made.rows.length > 0)
      startedWith[index] = contributedRow(startedWith[index], made.rows, library);
  }
  const values = new Map(startedWith.map((row) => [row.counterId, row.value]));
  const counters = built.counters.map((entry) =>
    values.has(entry.counterId) ? { ...entry, value: values.get(entry.counterId) } : entry
  );
  return { ok: true, state: { ...built, counters, startedWith } };
}
