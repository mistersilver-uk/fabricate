/**
 * The Choose one band's stock report: which groups draw as a band, and for each band option's
 * parts the stock held, the stock needed and what every claim above the band already takes.
 * Claims above a band are every group outside a band, then the bands authored before it, then the
 * option's own other parts, exact ones before tags. Pure: callers inject stacks and currency reads.
 */
import { isAllOfOption, optionParts } from '../utils/ingredientOptionLeaves.js';

const BAND_MATCH_TYPES = new Set(['component', 'currency']);

const toCount = (value) => Math.max(0, Number(value) || 0);
const isCurrencyPart = (part) => part?.match?.type === 'currency';
const isTagPart = (part) => part?.match?.type === 'tags';
const isPlannablePart = (part) =>
  !isAllOfOption(part) && part?.match?.type !== 'essence' && !isCurrencyPart(part);

/** Whether a group draws as a band: two or more options, each a component, currency or All-of. */
export function routesToBand(group) {
  const options = Array.isArray(group?.options) ? group.options : [];
  return (
    options.length > 1 &&
    options.every((option) => isAllOfOption(option) || BAND_MATCH_TYPES.has(option?.match?.type))
  );
}

/** The indices of a set's groups that draw as bands. */
export function bandGroupIndices(groups) {
  return new Set(groups.flatMap((group, index) => (routesToBand(group) ? [index] : [])));
}

/** A part the resolver reads met: its claims above trimmed so its spare covers its need. */
export function metPart(part) {
  const claimedAbove = Math.min(part.claimedAbove, Math.max(0, part.have - part.need));
  return { ...part, claimedAbove, satisfied: true };
}

/** Each authored row, option or All-of part, to the index of the group that authors it. */
function ownerIndex(groups) {
  const owners = new Map();
  for (const [index, group] of groups.entries()) {
    for (const option of group?.options ?? []) {
      owners.set(option, index);
      for (const part of optionParts(option)) owners.set(part, index);
    }
  }
  return owners;
}

/** An unowned claim, such as an essence carrier, sits above every band. */
function isAbove(owner, index, bands) {
  if (owner === undefined) return true;
  return owner !== index && (!bands.has(owner) || owner < index);
}

function partNeed(part) {
  return isCurrencyPart(part) ? toCount(part.match.amount) : toCount(part?.quantity ?? 1);
}

/** One item part against `taken`, the units claimed per stack key, which it then claims too. */
function itemPartReport(part, need, stacks, taken) {
  let have = 0;
  let spare = 0;
  for (const stack of stacks) {
    have += stack.held;
    spare += Math.max(0, stack.held - (taken.get(stack.key) ?? 0));
  }
  let owed = need;
  for (const stack of stacks) {
    const used = taken.get(stack.key) ?? 0;
    const take = Math.min(owed, Math.max(0, stack.held - used));
    taken.set(stack.key, used + take);
    owed -= take;
  }
  return { have, need, claimedAbove: have - spare };
}

/**
 * The report builder for one selection. `plan` and `spends` are its item plan and currency spends;
 * `stacksOf(part)` lists `{ key, held }` for the stacks a part matches; `currencyOf(part, spends)`
 * answers a currency part's `{ have, claimedAbove }` in its unit given the spends above it.
 */
export function createBandReporter({ groups, plan = [], spends = [], stacksOf, currencyOf }) {
  const owners = ownerIndex(groups);
  const bands = bandGroupIndices(groups);

  function takenAbove(index) {
    const taken = new Map();
    for (const entry of plan) {
      if (!isAbove(owners.get(entry?.ingredient), index, bands)) continue;
      const key = entry.item?.uuid || entry.item?.id;
      taken.set(key, (taken.get(key) ?? 0) + toCount(entry.quantity));
    }
    return taken;
  }

  /** Per option of the band at `index`, per part, `{ have, need, claimedAbove }`. */
  function reportBand(index) {
    const above = takenAbove(index);
    const spendsAbove = spends.filter((spend) =>
      isAbove(owners.get(spend?.ingredient), index, bands)
    );
    return (groups[index]?.options ?? []).map((option) => {
      const taken = new Map(above);
      const prior = [...spendsAbove];
      const report = (part) => {
        const need = partNeed(part);
        if (isCurrencyPart(part)) {
          const stock = { ...currencyOf(part, prior), need };
          prior.push({ unit: part.match.unit, amount: need, ingredient: part });
          return stock;
        }
        if (!isPlannablePart(part)) return { have: 0, need, claimedAbove: 0 };
        return itemPartReport(part, need, stacksOf(part), taken);
      };
      // Exact parts claim before tag parts, which can take any matching stack, as the solver does.
      const parts = optionParts(option);
      const reports = new Map(parts.filter((part) => !isTagPart(part)).map((p) => [p, report(p)]));
      return parts.map((part) => reports.get(part) ?? report(part));
    });
  }

  return { bands, reportBand };
}
