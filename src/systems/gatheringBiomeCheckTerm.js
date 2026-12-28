/**
 * The biome check term (docs/domain/terms.md): a gathering task's per-biome roll expression and DC
 * shift. The library task stores them as `biomeCheckTerms`; the runtime task for one place carries
 * as `biomeCheck` only the rows of the place's biomes, its system's Biome modifiers rule
 * (`biomeModifierAggregation`) and their DC shifts combined under it. `gatheringBiomeCheckRoll.js` rolls the expressions. This module
 * imports no check engine, so the store normalizer and the player's readers stay light.
 */
import { reduceRollExpression } from '../utils/rollExpressionAverage.js';
import { formulaReads } from '../utils/rollFormulaRollability.js';
import { normalizeTag, normalizeTagList } from '../utils/scalars.js';

import { aggregateBiomeModifierValues, normalizeGatheringRules } from './gatheringRules.js';

const DC_SHIFT_LIMIT = 30;

const ROLLED_BRANCHES = new Set(['simple', 'routed', 'progressive']);

/** A whole DC shift from −30 to 30, or null for none; zero is none. */
function dcShiftOf(raw) {
  if ([null, undefined, ''].includes(raw)) return null;
  const shift = Math.trunc(Number(raw));
  if (!Number.isFinite(shift) || shift === 0) return null;
  return Math.max(-DC_SHIFT_LIMIT, Math.min(DC_SHIFT_LIMIT, shift));
}

function storedRow(row, listed, seen) {
  const biomeId = normalizeTag(row?.biomeId);
  if (!listed.has(biomeId) || seen.has(biomeId)) return null;
  const formula = typeof row.formula === 'string' && row.formula.trim() ? row.formula.trim() : null;
  const dcShift = dcShiftOf(row.dcShift);
  if (formula === null && dcShift === null) return null;
  seen.add(biomeId);
  return { biomeId, formula, dcShift };
}

/**
 * `{ biomeCheckTerms }` for a task listing `biomes`, or nothing: one row per listed biome, first
 * wins, each with a trimmed `formula` and a `dcShift` from −30 to 30, either null; a row naming no
 * listed biome, or holding neither value, is dropped.
 */
export function biomeCheckTermsEntry(raw, biomes) {
  const listed = new Set(normalizeTagList(biomes).map(normalizeTag));
  const seen = new Set();
  const rows = (Array.isArray(raw) ? raw : []).map((row) => storedRow(row, listed, seen));
  const biomeCheckTerms = rows.filter(Boolean);
  return biomeCheckTerms.length > 0 ? { biomeCheckTerms } : {};
}

/**
 * The runtime task's `{ biomeCheck: { aggregation, terms, dcShift } }` in `environment`, under its
 * system's resolved `rules`: the stored rows of the biomes it carries and their DC shifts combined
 * under its Biome modifiers rule (`biomeModifierAggregation`); nothing when none match or no rules
 * are read, as for a run with no start snapshot whose task resolves switched off or awaiting the
 * upgrade (`snapshotlessRunTask`). `gatheringBaseDc` reads `dcShift`. A blind place's adds
 * `blind: true`, so a roll there names no biome.
 */
export function placedBiomeCheck(normalized, { environment = null, rules = null } = {}) {
  if (!rules) return {};
  const carried = new Set(normalizeTagList(environment?.biomes ?? environment?.biome));
  const terms = (normalized?.biomeCheckTerms ?? []).filter((row) => carried.has(row.biomeId));
  if (terms.length === 0) return {};
  const { biomeModifierAggregation: aggregation } = normalizeGatheringRules(rules);
  const copied = terms.map(({ biomeId, formula, dcShift }) => ({ biomeId, formula, dcShift }));
  const shifts = copied.map((term) => term.dcShift).filter(Number.isFinite);
  const dcShift = aggregateBiomeModifierValues(shifts, aggregation);
  const blind = environment?.selectionMode === 'blind' && { blind: true };
  return { biomeCheck: { aggregation, terms: copied, dcShift, ...blind } };
}

const placedTerms = (task) => (Array.isArray(task?.biomeCheck?.terms) ? task.biomeCheck.terms : []);

/** The placed expressions Foundry cannot read, as configuration errors of a rolling `branch`. */
export function biomeTermErrors(task, branch, Roll) {
  if (!ROLLED_BRANCHES.has(branch)) return [];
  return placedTerms(task)
    .filter((term) => typeof term?.formula === 'string' && !formulaReads(term.formula, Roll))
    .map((term) => `Gathering biome check term for "${term.biomeId}" cannot be rolled`);
}

/**
 * Whether a placed expression reads a value `actor` lacks, substituted as the check card reads
 * the check's formula; without a dice engine, or with a sheet that throws, nothing is refused.
 */
export function biomeTermUnreadFor(task, actor, Roll) {
  const formulas = placedTerms(task)
    .map((term) => term?.formula)
    .filter((formula) => typeof formula === 'string' && formula !== '');
  if (formulas.length === 0 || typeof Roll?.replaceFormulaData !== 'function') return false;
  try {
    const rollData = actor?.getRollData?.() ?? actor?.system ?? {};
    return formulas.some((formula) => {
      const filled = Roll.replaceFormulaData(formula, rollData, { missing: 'NaN', warn: false });
      if (/NaN|@/.test(filled)) return true;
      return typeof Roll.validate === 'function' && Roll.validate(filled) !== true;
    });
  } catch {
    return false;
  }
}

/** The private `{ aggregation, formulas }` a prepared check rolls at the authority, or null. */
export function biomeRollPlan(task) {
  const formulas = placedTerms(task)
    .map((term) => term?.formula)
    .filter((formula) => typeof formula === 'string' && formula !== '');
  if (formulas.length === 0) return null;
  return { aggregation: task.biomeCheck.aggregation, formulas };
}

/** Every die's least and greatest total, by its shape; a modified die may read 0. */
function dieBounds({ count, faces, modifiers }) {
  const dice = Number.isFinite(count) ? count : 1;
  const face = String(faces).toLowerCase();
  if (face === 'f') return [-dice, dice];
  if (face === 'c') return [0, dice];
  return [modifiers ? 0 : dice, dice * Number(face)];
}

const MAX_RANGE_DICE = 8;

/** `[least, greatest]` of a dice expression, each die at either end; null when it cannot say. */
function expressionRange(text) {
  let dice = 0;
  const count = () => {
    dice += 1;
    return 0;
  };
  if (!Number.isFinite(reduceRollExpression(text, { dieValue: count }).value)) return null;
  if (dice > MAX_RANGE_DICE) return null;
  const totals = [];
  for (let mask = 0; mask < 2 ** dice; mask += 1) {
    const dieValue = (die) => dieBounds(die)[Math.floor(mask / 2 ** die.ordinal) % 2];
    totals.push(reduceRollExpression(text, { dieValue }).value);
  }
  return totals.every(Number.isFinite) ? [Math.min(...totals), Math.max(...totals)] : null;
}

/** A row's expression as a character reads it: a reference with no reader stays unread. */
function rowText(formula, readExpression) {
  if (!formula) return '0';
  if (!/@/.test(formula) || typeof readExpression !== 'function') return formula;
  return readExpression(formula);
}

/** `helps`, `hinders` or `varies` for one placed row, or null when it moves nothing. */
function rowEffect(term, { readExpression, readsShift }) {
  const expression = rowText(term.formula, readExpression);
  const range = expression === null ? null : expressionRange(expression);
  if (!range) return 'varies';
  const shift = readsShift && Number.isFinite(term.dcShift) ? term.dcShift : 0;
  const [least, greatest] = [range[0] - shift, range[1] - shift];
  if (least === 0 && greatest === 0) return null;
  if (least >= 0) return 'helps';
  return greatest <= 0 ? 'hinders' : 'varies';
}

/**
 * What a player may read of the task's placed rows: each biome's id, its name and icon from `names`
 * and whether it `helps`, `hinders` or `varies`, never its expression. `readExpression` reads a
 * character's values into an expression, null when it cannot; without one such an expression
 * varies. `readsShift` says whether the task's check reads a DC shift, which helps when negative.
 */
export function biomeTermLines(
  task,
  { readExpression = null, readsShift = false, names = null } = {}
) {
  const terms = placedTerms(task);
  if (terms.length === 0) return [];
  const tags = typeof names === 'function' ? (names(terms.map((term) => term.biomeId)) ?? []) : [];
  const tagOf = new Map(tags.filter(Boolean).map((tag) => [tag.id, tag]));
  return terms
    .map((term) => ({ term, effect: rowEffect(term, { readExpression, readsShift }) }))
    .filter(({ effect }) => effect !== null)
    .map(({ term, effect }) => {
      const tag = tagOf.get(term.biomeId);
      const icon = typeof tag?.icon === 'string' && tag.icon.trim() ? { icon: tag.icon } : {};
      return { biomeId: term.biomeId, name: tag?.label || term.biomeId, ...icon, effect };
    });
}

/** Only the fields a check prompt may show, so nothing else a descriptor holds reaches a player. */
export function publicBiomeTerms(terms) {
  return (Array.isArray(terms) ? terms : []).map(({ biomeId, name, icon, effect }) => ({
    biomeId,
    name,
    ...(icon && { icon }),
    effect,
  }));
}
