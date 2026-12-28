/**
 * The gathering award seam: result rows to award sources, then stacked or created Items. The
 * load-bearing part is the stack guard, which never folds an award into an item
 * resolving to a different component through a transitive `_stats.duplicateSource`.
 */

import { stampItemDataRoleIdentity } from './config/flags.js';
import { isChoiceGroup } from './models/Result.js';
import { drawGatheringChoices } from './systems/gatheringChoiceGroupAward.js';
import {
  creditGatheringCurrency,
  gatheringCurrencyContext,
  gatheringCurrencyRefusals,
  gatheringCurrencyUnits,
  isCurrencyResult,
  planGatheringCurrency,
  withCurrencyPlan,
} from './systems/gatheringCurrencyAward.js';
// On the configured stack-quantity path, deliberately NOT consolidated onto
// `createOrStackComponentItem`: the absent-field default and stack-match resolution both differ.
import { hasStackQuantity, setStackQuantity } from './systems/itemStackQuantity.js';
import { resolveRolledAmount } from './systems/rolledAmountResolver.js';
import {
  createItemReceiptCollector,
  receiptQuantity,
  unconfirmedHistoryError,
  writeItemAwards,
} from './systems/runHistoryEvidence.js';
import { resolvedComponentsFor } from './systems/scopedEntityReads.js';
import { resultLeaves } from './utils/choiceGroupShape.js';
import { randomId } from './utils/randomId.js';
import { diceEngine } from './utils/rollFormulaRollability.js';
import { stringOrNull } from './utils/scalars.js';
import { findStackableMatch } from './utils/sourceUuid.js';

export function flattenGatheringResults(resultGroups = []) {
  return resultGroups.flatMap((group) => (Array.isArray(group?.results) ? group.results : []));
}

export function resolveGatheringSystemComponents(system, craftingSystemManager) {
  const own = resolvedComponentsFor(system);
  if (own.length > 0) return own;
  return resolvedComponentsFor(craftingSystemManager?.getSystem?.(system?.id));
}

/**
 * `componentId` is non-null only when the award resolved through a managed component, which the
 * identity stamp keys off. An unresolvable `itemUuid` falls back to the component.
 */
export function resolveGatheringResultAward(result, system, craftingSystemManager) {
  if (result?.itemUuid) {
    const resolved = resolveUuidSync(result.itemUuid);
    if (resolved) return { source: resolved, componentId: null };
  }
  const componentId = result?.componentId || result?.systemItemId;
  const component =
    resolvedComponentsFor(system).find((entry) => entry.id === componentId) ??
    resolvedComponentsFor(craftingSystemManager?.getSystem?.(system?.id)).find(
      (entry) => entry.id === componentId
    ) ??
    null;
  if (!component) return { source: null, componentId: null };
  if (component.registeredItemUuid) {
    return {
      source: resolveUuidSync(component.registeredItemUuid) ?? component,
      componentId: component.id,
    };
  }
  return { source: component, componentId: component.id };
}

export function resolveGatheringResultSource(result, system, craftingSystemManager) {
  return resolveGatheringResultAward(result, system, craftingSystemManager).source;
}

export function describeUnresolvedResult(result) {
  return (
    stringOrNull(result?.itemUuid) ||
    stringOrNull(result?.componentId) ||
    stringOrNull(result?.systemItemId) ||
    stringOrNull(result?.id) ||
    'an unnamed result row'
  );
}

/** Every Item row resolved up front, so an unresolvable one is caught BEFORE anything is created;
 *  a currency row is the credit's, never an Item. */
function resolveAllResults(resultGroups, system, craftingSystemManager) {
  const awards = [];
  const unresolved = [];
  for (const result of flattenGatheringResults(resultGroups).flatMap(resultLeaves)) {
    if (isCurrencyResult(result)) continue;
    const award = resolveGatheringResultAward(result, system, craftingSystemManager);
    if (!award.source) {
      unresolved.push(describeUnresolvedResult(result));
      continue;
    }
    awards.push({ result, ...award });
  }
  return { awards, unresolved };
}

export function resolveUuidSync(uuid) {
  if (!uuid || typeof globalThis.fromUuidSync !== 'function') return null;
  try {
    return globalThis.fromUuidSync(uuid) ?? null;
  } catch {
    return null;
  }
}

export function normalizeFoundryCollection(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection.values === 'function') return [...collection.values()];
  if (typeof collection[Symbol.iterator] === 'function') return [...collection];
  return [];
}

/** Carries `componentId`, since a planned award has no `uuid` yet. */
export function gatheringRunItemRef(actor, item, quantity = null, componentId = null) {
  const ref = {
    actorUuid: actor?.uuid ?? null,
    itemUuid: item?.uuid ?? item?.registeredItemUuid ?? null,
    quantity: receiptQuantity(quantity),
  };
  // ONLY the resolved award may supply this. A created Foundry Item's `id` is a
  // document id, not a component id, so falling back to it would stamp a bogus identity.
  const id = stringOrNull(componentId);
  if (id) ref.componentId = id;
  const name = stringOrNull(item?.name);
  const img = stringOrNull(item?.img);
  if (name) ref.name = name;
  if (img) ref.img = img;
  return ref;
}

/**
 * What `plan()` rolled, so plan and award are one roll. Keyed on the row id, since
 * `create()` may get an equal clone of the task.
 */
function plannedAmounts() {
  const byId = new Map();
  const byRow = new WeakMap();
  const keyOf = (result) => stringOrNull(result?.resultRowId) ?? stringOrNull(result?.id);
  return {
    park(result, plan) {
      const key = keyOf(result);
      if (key) byId.set(key, plan);
      else byRow.set(result, plan);
    },
    read(result) {
      const key = keyOf(result);
      return key ? byId.get(key) : byRow.get(result);
    },
  };
}

/** The creation payload for one award: the source's data at the award's stack quantity, stamped
 *  with the component identity the resolver supplied, never `source.id`. */
function awardItemData({ source, componentId }, system) {
  const itemData = source.toObject?.() ?? {
    name: source.name ?? 'Gathered Item',
    img: source.img ?? 'icons/svg/item-bag.svg',
    type: source.type ?? 'loot',
    system: source.system
      ? (globalThis.foundry?.utils?.deepClone?.(source.system) ?? { ...source.system })
      : {},
  };
  itemData.system ??= {};
  if (source.uuid)
    globalThis.foundry?.utils?.setProperty?.(itemData, 'flags.core.sourceId', source.uuid);
  if (componentId) stampItemDataRoleIdentity(itemData, system?.id, 'componentId', componentId);
  return itemData;
}

/** A new item stacks at the awards' total only when its data carries a stack quantity. */
function stampQuantity(target) {
  if (!target.existing && target.stacks) setStackQuantity(target.itemData, target.quantity);
}

/**
 * Group the resolved awards by the document each lands on. An award folds onto an earlier target
 * only where `findStackableMatch` would have matched it, which never folds into an item resolving
 * to a different component nor gear without a stack quantity; a new item is matched
 * through the data its earlier award will create.
 */
function awardTargets({ actor, system, resolved, components }) {
  const targets = [];
  const owned = normalizeFoundryCollection(actor.items);
  for (const award of resolved) {
    if (award.quantity === null) throw unconfirmedHistoryError('Invalid gathering award quantity');
    if (award.quantity === 0) continue;
    const identity = {
      actorUuid: actor.uuid,
      componentId: award.componentId,
      resultRowId: award.result.resultRowId ?? null,
      sourceItemUuid: award.source.uuid ?? null,
      ...(award.rolled && { rolled: award.rolled }),
    };
    const itemData = awardItemData(award, system);
    const existing = findStackableMatch(owned, award.source, components, system?.id);
    const pending = existing
      ? null
      : findStackableMatch(
          targets.filter((target) => !target.existing).map((target) => target.itemData),
          award.source,
          components,
          system?.id
        );
    const target = targets.find((entry) =>
      existing ? entry.existing === existing : pending && entry.itemData === pending
    );
    if (target) {
      target.quantity += award.quantity;
      target.awards.push({ quantity: award.quantity, identity });
      stampQuantity(target);
    } else {
      itemData._id = randomId();
      const stacks = hasStackQuantity(itemData) || Boolean(award.result.quantity);
      const added = { existing, itemData, stacks, quantity: award.quantity, awards: [] };
      added.awards.push({ quantity: award.quantity, identity });
      stampQuantity(added);
      targets.push(added);
    }
  }
  return targets;
}

/** The plan's refusal before anything is drawn: an Item row (a choice group's members included)
 *  that resolves to nothing, else a currency the world cannot credit; `null` when neither. */
function planDiagnostics(unresolved, currencyRefusals) {
  if (unresolved.length > 0) {
    return unresolved.map((reference) => ({
      code: 'RESULT_SOURCE_UNRESOLVED',
      messageKey: 'FABRICATE.Gathering.Diagnostics.ResultSourceUnresolved',
      message: `Gathering result could not be resolved to an item: ${reference}`,
    }));
  }
  const refused = currencyRefusals();
  if (refused.length === 0) return null;
  return refused.map((message) => ({ code: 'CURRENCY_REWARD_REFUSED', message }));
}

/** `currencySeams` carries the world's currency ladder and writers; the world's own by default. */
export function createGatheringResultCreator(craftingSystemManager, { currencySeams } = {}) {
  const planned = plannedAmounts();
  // The drawn sets `plan()` answered, by the outcome's own `resultGroups`, which `create()` is
  // handed again: a choice group is drawn once per attempt.
  const drawnSets = new WeakMap();
  const resolveAmount = (result, actor) =>
    resolveRolledAmount(result, actor, { Roll: diceEngine() });
  const planCurrency = (resultGroups, { actor, system }) =>
    planGatheringCurrency(resultGroups, { actor, system, Roll: diceEngine(), currencySeams });
  return {
    currencyRefusals: ({ actor, system, resultGroups }) =>
      gatheringCurrencyRefusals({ actor, system, resultGroups, currencySeams }),

    /** The reward helpers' recipe and seams `system`'s credits are written through. */
    currencyContext: (system) => gatheringCurrencyContext(system, currencySeams),

    /** The world's currency units, by which a player's card names `system`'s credits. */
    currencyUnits: (system) => gatheringCurrencyUnits(system, currencySeams),

    /** Credit a stored currency plan, the entries `plan()` resolved, under the run's marker. */
    credit: ({ actor, system, plan = [], runId = null } = {}) =>
      creditGatheringCurrency(plan, { actor, system, runId, currencySeams }),

    // Diagnostics, never a shortened list: the engine blocks the start before any commit.
    async plan({ actor, system, resultGroups = [] } = {}) {
      const checked = resolveAllResults(resultGroups, system, craftingSystemManager);
      const diagnostics = planDiagnostics(checked.unresolved, () =>
        gatheringCurrencyRefusals({ actor, system, resultGroups, currencySeams })
      );
      if (diagnostics) return { diagnostics };
      const draw = await drawGatheringChoices(resultGroups, { actor, Roll: diceEngine() });
      drawnSets.set(resultGroups, draw.resultGroups);
      const { awards } = resolveAllResults(draw.resultGroups, system, craftingSystemManager);
      const currencyPlan = await planCurrency(draw.resultGroups, { actor, system });
      const refs = withCurrencyPlan([], currencyPlan);
      for (const award of awards) {
        const { amount, rolled } = await resolveAmount(award.result, actor);
        planned.park(award.result, { amount, rolled });
        refs.push({
          ...gatheringRunItemRef(actor, award.source, amount ?? 1, award.componentId),
          resultRowId: award.result.resultRowId ?? null,
          sourceItemUuid: award.source.uuid ?? null,
          ...(rolled && { rolled }),
        });
      }
      const { groupAwards, pendingAwardChoices } = draw;
      Object.defineProperty(refs, 'awardChoices', { value: { groupAwards, pendingAwardChoices } });
      return refs;
    },

    /** The Items `plan()` drew and rolled for the same `resultGroups`; a choice group never
     *  planned is refused rather than drawn here. */
    async create({ actor, system, resultGroups = [] } = {}) {
      const sets = drawnSets.get(resultGroups) ?? resultGroups;
      if (flattenGatheringResults(sets).some(isChoiceGroup)) {
        throw Object.assign(
          new Error('Fabricate | A gathering choice is drawn only when planned'),
          {
            code: 'RESULT_CHOICE_UNPLANNED',
          }
        );
      }
      const { awards, unresolved } = resolveAllResults(sets, system, craftingSystemManager);
      // `plan` should have blocked this; throw rather than half-grant.
      if (unresolved.length > 0) {
        const error = new Error(
          `Fabricate | Refusing to award a gathering result with unresolved sources: ${unresolved.join(', ')}`
        );
        error.code = 'RESULT_SOURCE_UNRESOLVED';
        throw error;
      }

      const receipts = createItemReceiptCollector();
      try {
        // Every amount and target is settled before the first write: one create call for the new
        // items, one update call for the existing stacks.
        const resolved = [];
        for (const award of awards) {
          const { amount, rolled } =
            planned.read(award.result) ?? (await resolveAmount(award.result, actor));
          resolved.push({ ...award, quantity: receiptQuantity(amount ?? 1), rolled });
        }
        const targets = awardTargets({
          actor,
          system,
          resolved,
          components: resolveGatheringSystemComponents(system, craftingSystemManager),
        });
        await writeItemAwards({ actor, targets, absentDefault: 0, receiptCollector: receipts });
      } catch (error) {
        throw receipts.failure(error);
      }
      return receipts.snapshot();
    },
  };
}
