/** What a check is, and how likely it is to work, for one person or a group. Reads the app's own check maths. */
import { buildPreviewCheckArgs, previewCharacter } from '../apps/manager/checks/checkPreview.js';
import { previewAbstention, previewEnumeration } from '../apps/manager/checks/checkPreviewModel.js';
import { buildCheckModifierContext, makeRollDataExpressionResolver, resolveActiveCraftingCheckFormula, resolveCheckModifierContribution } from '../../../systems/checkModifierResolver.js';
import { resolveSalvageCheck } from '../../../systems/salvageCheckUsability.js';

const MODES = { simple: 'simple', routed: 'routed', progressive: 'progressive', routedByCheck: 'routed', routedByIngredients: 'simple' };
function checkOf(system, kind) {
  if (!system) return null;
  if (kind === 'crafting') {
    const active = resolveActiveCraftingCheckFormula(system);
    const enabled = system.features?.craftingChecks === true || system.craftingCheck?.enabled === true || active.requiresCheck;
    return active.checkUsable && enabled ? { mode: active.slot, draft: system.craftingCheck[active.slot] } : null;
  }
  if (system.salvageCraftingCheck?.enabled === false) return null;
  const s = resolveSalvageCheck(system);
  return s.checkUsable ? { mode: MODES[s.mode] ?? 'simple', draft: s.config } : null;
}
export const modeOf = (system, kind) => checkOf(system, kind)?.mode ?? null;

/** The check's own modifiers, in the order the Modifiers tab lists them, and how it combines them. */
export function modifiersOf(system, kind) {
  const c = buildCheckModifierContext(system, kind, null), on = c.defaultModifierIds ?? [];
  return { policy: c.systemPolicy ?? 'addAll', most: c.maxModifierPicks ?? 1, highest: c.highestModifierCount ?? 1, on: (c.catalogue ?? []).filter((m) => on.includes(m.id)) };
}

/** Which record (DC tier, adjustment or successes) this recipe or component is graded on. */
export function recordOf(draft, kind, subject) {
  const tier = (draft?.tiers ?? []).find((t) => t.id === subject?.checkTierId);
  if (tier) return { id: tier.id, name: tier.name, dc: tier.dc, adjustment: tier.adjustment ?? null, successes: tier.successes ?? null };
  const own = kind === 'salvage' ? Number(subject?.salvage?.dcOverride) : NaN;
  return { id: 'default', name: 'Default', dc: Number.isFinite(own) && subject.salvage.dcOverride !== null ? own : Number(draft?.dc ?? 0), adjustment: null, successes: null };
}
/** A person who picks their own modifiers is assumed to pick their best ones. */
function bestPicks(system, kind) {
  const k = kind === 'crafting' ? 'craftingCheck' : 'salvageCraftingCheck', c = system[k] ?? {};
  return c.defaultModifierPolicy === 'playerPicks' ? { ...system, [k]: { ...c, defaultModifierPolicy: 'highest', highestModifierCount: c.maxModifierPicks ?? 1 } } : system;
}
function narrow(system, kind, mods) {
  if (!mods) return system;
  const k = kind === 'crafting' ? 'craftingCheck' : 'salvageCraftingCheck', c = system[k] ?? {};
  return { ...system, [k]: { ...c, defaultModifierIds: (c.defaultModifierIds ?? []).filter((id) => mods.includes(id)) } };
}
const signed = (v) => (v < 0 ? ` - ${-v}` : v > 0 ? ` + ${v}` : '');

export function planFor(system, kind, subject, actor, mods = null, { check = checkOf(system, kind), extra = 0 } = {}) {
  if (!check?.draft) return null;
  const { mode, draft } = check, record = recordOf(draft, kind, subject);
  const plan = buildPreviewCheckArgs({ activity: kind, mode, draft, system: narrow(bestPicks(system, kind), kind, mods), subject, actor, record, toolTerms: extra ? [{ value: extra, label: 'Help' }] : [] });
  const count = plan.evaluation.product === 'count', under = plan.evaluation.direction === 'under' && !count;
  const family = plan.kind === 'progressive' ? 'list' : count ? 'count' : under ? 'under' : 'over';
  const wins = plan.kind === 'routed' ? (draft.type === 'fixed' ? draft.fixedOutcomes : draft.relativeOutcomes)?.filter((o) => o.success) ?? [] : [];
  const offset = draft.type !== 'fixed' && wins.length ? Math.min(...wins.map((o) => Number(o.dc) || 0)) : 0;
  const base = plan.kind === 'routed' && draft.type === 'fixed' ? Math.min(...wins.map((o) => Number(o.min ?? o.from ?? o.dc ?? 0))) : count ? Number(plan.dc) : plan.target?.ok ? Number(plan.target.target) : null;
  let bonus = 0;
  if (actor && plan.args?.craftingModifier) bonus = Number(resolveCheckModifierContribution(plan.args.craftingModifier, makeRollDataExpressionResolver(actor)).scalar) || 0;
  const policy = plan.target?.policy;
  let formula = `${String(plan.formula).trim()}${under ? '' : signed(bonus)}`;
  if (count) {
    const onPool = plan.evaluation.pool.modifierDestination !== 'threshold', low = plan.evaluation.direction === 'under';
    const dice = policy ? policy.resolved.base + (onPool ? bonus : 0) + (onPool ? extra : 0) : null;
    const edge = policy ? policy.resolved.threshold + (onPool ? 0 : (low ? 1 : -1) * (bonus + extra)) : null;
    formula = dice === null ? 'A pool of dice' : `${dice}d${policy.die}, ${low ? `${edge} or less` : `${edge} or more`}`;
  } else if (extra && family !== 'under') formula = `${String(draft.rollFormula ?? '').trim()}${signed(bonus + extra)}`;
  return { plan, family, count, mode, formula, bonus, offset, target: base, tier: record, exceed: draft.thresholdMode === 'exceed' && !count, attribute: plan.evaluation.target?.source === 'attribute' && !count, actor };
}
/** The mark to reach, in the fewest words: DC 12, 9 or less, 2 successes. */
export function shortNeed(p, target = p?.target) {
  if (!p || p.family === 'list') return 'Spent down the list';
  if (p.family === 'count') { const t = target + p.offset; return `${t} ${t === 1 ? 'success' : 'successes'}`; }
  if (p.family === 'under') return target === null ? 'Under their own skill' : `${fmt(target + (p.actor && target === p.target ? p.bonus : 0) - p.offset)} or less`;
  return target === null ? 'DC set by skill' : `DC ${fmt(target + p.offset)}`;
}
const fmt = (v) => (Number.isInteger(v) ? String(v) : Number(v).toFixed(1));

// ---------------------------------------------------------------- odds
const add = (m, k, p) => m.set(k, (m.get(k) ?? 0) + p);
const join = (a, b, f = (x, y) => x + y) => { const m = new Map(); for (const [x, p] of a) for (const [y, q] of b) add(m, f(x, y), p * q); return m; };
const map = (a, f) => { const m = new Map(); for (const [x, p] of a) add(m, f(x), p); return m; };
const mass = (a, ok) => { let s = 0; for (const [x, p] of a) if (ok(x)) s += p; return s; };
/** One roll as `score -> chance`: the total, or how far under the target it landed. Null when it can't be listed. */
export function spread(p) {
  if (!p?.actor) return null;
  const e = previewEnumeration(p.plan, previewAbstention(p.plan, previewCharacter(p.actor)));
  if (!e.enumerable) return null;
  const m = new Map();
  if (e.product === 'count') { for (const o of e.odds.outcomes) add(m, o.zeroPool ? 0 : o.net, o.probability); return m; }
  const q = 1 / e.outcomes.length;
  for (const o of e.outcomes) add(m, p.family === 'under' ? p.target + (o.targetDelta ?? 0) - o.total : o.total, q);
  return m;
}
/** The worse of two rolls. A dice pool loses one die instead, which the caller asks for with `extra: -1`. */
const worse = (a) => join(a, a, Math.min);
const mark = (p) => (p.family === 'under' ? p.offset : p.target + p.offset) + (p.exceed ? 1 : 0);

/** Chance to pass alone, and with the group the settings describe. Null where the app can't list the rolls. */
export function chances(system, kind, subject, actor, cfg, check) {
  const p = planFor(system, kind, subject, actor, null, { check }), one = spread(p);
  if (!one || p.target === null) return null;
  const need = mark(p), alone = mass(one, (x) => x >= need);
  const group = groupSpread(system, kind, subject, actor, cfg, check, p, one);
  return group && { plan: p, alone, group: mass(group, (x) => x >= need) };
}
function groupSpread(system, kind, subject, actor, cfg, check, p, one) {
  const cap = cfg.capOn === 'cap' ? cfg.cap : Infinity;
  if (cfg.how === 'one') {
    if (cfg.help === 'mod' || p.family === 'list') return spread(planFor(system, kind, subject, actor, null, { check, extra: Math.min(cap, Math.max(0, Math.floor(p.bonus)) * cfg.max) }));
    const need = mark(p), each = map(one, (x) => (x < need ? 0 : cfg.adds === 'margin' ? x - need : cfg.amount));
    let help = new Map([[0, 1]]);
    for (let i = 0; i < cfg.max; i += 1) help = map(join(help, each), (x) => Math.min(x, cap));
    return join(one, help);
  }
  return stagesSpread(system, kind, subject, actor, cfg, check, p, false);
}
function stagesSpread(system, kind, subject, actor, cfg, check, p, solo) {
  let all = null;
  for (const s of cfg.stages) {
    const mods = cfg.stageMods === 'own' ? s.mods : null, pool = solo && p.count && p.plan.evaluation.pool.modifierDestination !== 'threshold';
    let d = spread(planFor(system, kind, subject, actor, mods, { check, extra: pool ? -1 : 0 }));
    if (!d) return null;
    if (solo && !pool) d = worse(d);
    all = all ? join(all, d) : d;
  }
  const avg = cfg.combine === 'avg' || p.family === 'under';
  return avg ? map(all, (x) => x / cfg.stages.length) : all;
}
/** How many results come off an ordered list, on average: one person, then the group. */
export function partsRecovered(system, kind, subject, actor, cfg, check, costs) {
  const p = planFor(system, kind, subject, actor, null, { check }), one = spread(p);
  if (!one) return null;
  const marks = costs.reduce((l, c) => [...l, (l.at(-1) ?? 0) + c], []);
  const mean = (d) => { let s = 0; for (const [x, q] of d) s += q * marks.filter((m) => x >= m).length; return s; };
  const alone = cfg.how === 'stages' ? stagesSpread(system, kind, subject, actor, cfg, check, p, cfg.solo === 'dis') : one;
  const group = groupSpread(system, kind, subject, actor, cfg, check, p, one);
  return alone && group && { plan: p, alone: mean(alone), group: mean(group), of: marks.length, top: marks.at(-1) ?? 0 };
}
