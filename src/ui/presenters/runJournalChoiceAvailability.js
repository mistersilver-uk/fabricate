/**
 * One group's Journal choices, each option and held candidate probed against the stage's
 * satisfiable remainder — the other groups the held stock funds together — so a requirement short
 * elsewhere never locks a candidate. A candidate's `claimed` is what the rest of the
 * stage takes of that stack: exclusive component and tag claims plus the essence allocation's units.
 */
import { createBandReporter, metPart, routesToBand } from '../../systems/choiceBandReport.js';
import {
  idOf,
  iterableToArray,
  laxNumberOrNull,
  stringOrEmpty,
  stringOrNull,
} from '../../systems/gatheringEngineInternals.js';
import { currencyStock } from '../../systems/recipeBandDisplay.js';
import {
  STAGE_BLOCKERS,
  missingGroupBlocker,
  unfundedEssenceGroupIds,
} from '../../systems/stageReadiness.js';

import { selectedIngredientIndex } from './runJournalIngredientOptions.js';

export function missingGroupId(group) {
  return stringOrNull(group?.group?.id ?? group?.groupId ?? group?.id);
}

function withGroups(ingredientSet, groups) {
  return groups.length === iterableToArray(ingredientSet.ingredientGroups).length
    ? ingredientSet
    : Object.create(ingredientSet, { ingredientGroups: { value: groups } });
}

/** The other groups that resolve together once every group they report missing is set aside. */
function satisfiableRemainder(ingredientSet, group, resolve) {
  let groups = iterableToArray(ingredientSet.ingredientGroups).filter((entry) => entry !== group);
  for (;;) {
    const resolved = resolve(withGroups(ingredientSet, groups));
    const missing = new Set(iterableToArray(resolved?.missingGroups).map(missingGroupId));
    const kept = groups.filter((entry) => !missing.has(stringOrNull(entry?.id)));
    if (resolved?.success === true || kept.length === groups.length) {
      return { groups, plan: iterableToArray(resolved?.plan) };
    }
    groups = kept;
  }
}

function unitsOf(plan, itemId) {
  return plan
    .filter(
      (entry) => (stringOrNull(entry.item?.uuid) || stringOrNull(idOf(entry.item))) === itemId
    )
    .reduce((sum, entry) => sum + Math.max(0, Number(entry.quantity) || 0), 0);
}

/**
 * Per option, per part, `{ have, need, claimedAbove }` against the stage's selection, read off the
 * presentations' held candidates; an option the probe funds reads every part met. A currency part
 * reads the balance in its unit against the currency above it, as the crafting window does; with
 * no readable balance, its own affordability `affords(row)` and `currency.affordsTogether`.
 */
function bandReport(group, ingredientSet, selection, options, { affords, currency }) {
  const groups = iterableToArray(ingredientSet.ingredientGroups);
  const presentationOf = new Map();
  for (const [index, option] of iterableToArray(group?.options).entries()) {
    const presentation = options[index];
    const allOf = presentation.kind === 'allOf';
    const rows = allOf ? option.allOf : [option];
    for (const [at, row] of rows.entries()) {
      presentationOf.set(row, allOf ? presentation.parts[at] : presentation);
    }
  }
  const report = createBandReporter({
    groups,
    plan: iterableToArray(selection?.plan),
    spends: iterableToArray(selection?.currencySpends),
    stacksOf: (row) =>
      iterableToArray(presentationOf.get(row)?.candidates).map((item) => ({
        key: item.itemId,
        held: item.held,
      })),
    currencyOf: (row, prior) =>
      currencyStock(row, prior, { ...currency, affordCurrency: () => affords(row) }),
  }).reportBand(groups.indexOf(group));
  return report.map((parts, index) => (options[index].available ? parts.map(metPart) : parts));
}

const UNSTOCKED_KINDS = new Set(['essence', 'currency', 'allOf']);

/** An essence, currency or All-of option holds no stack: it reads as its need while it can be
 * funded. */
function heldOf(presentation) {
  if (!UNSTOCKED_KINDS.has(presentation.kind)) {
    return presentation.candidates.reduce((sum, item) => sum + item.held, 0);
  }
  return presentation.available ? presentation.need : 0;
}

/**
 * `resolve(set, overrides)` is the edit-feasibility probe and `present(option, index, available)`
 * the option's presentation. `currency` is `{ currencyBalance, affordsTogether }`, both optional.
 */
export function choiceAvailability({
  group,
  ingredientSet,
  optionOverrides,
  selection,
  resolve,
  present,
  currency = {},
}) {
  const groupId = stringOrNull(group?.id);
  const remainder = satisfiableRemainder(ingredientSet, group, (set) =>
    resolve(set, optionOverrides)
  );
  const stage = withGroups(
    ingredientSet,
    iterableToArray(ingredientSet.ingredientGroups).filter(
      (entry) => entry === group || remainder.groups.includes(entry)
    )
  );
  const probe = (override) => resolve(stage, { ...optionOverrides, [groupId]: override });
  // A lone currency part resolves alone, so only its own affordability decides it.
  const affords = (row) =>
    resolve(Object.create(ingredientSet, { ingredientGroups: { value: [{ options: [row] }] } }), {})
      ?.success === true;
  const options = iterableToArray(group?.options).map((option, index) => {
    const presentation = present(option, index, probe({ optionIndex: index })?.success === true);
    presentation.candidates = presentation.candidates.map((item) => {
      const resolved = probe({ optionIndex: index, heldItemId: item.itemId });
      const available = resolved?.success === true;
      // Feasible: only what the solver routed elsewhere. Refused: what the remainder takes.
      const claims = available
        ? iterableToArray(resolved.plan).filter((entry) => entry.ingredient !== option)
        : remainder.plan;
      return { ...item, claimed: unitsOf(claims, item.itemId), available };
    });
    presentation.held = heldOf(presentation);
    return presentation;
  });
  return {
    groupId,
    selectedOptionIndex: selectedIngredientIndex(group, optionOverrides, selection),
    options,
    ...(routesToBand(group) && {
      band: true,
      report: bandReport(group, ingredientSet, selection, options, { affords, currency }),
    }),
  };
}

/** The consumed items a started stage has not fully removed, for the tool exclusion. */
export function startedStageItems(runStep, items) {
  const uuids = new Set(
    iterableToArray(runStep?.preparedConsumption?.consumedSummary)
      .map((entry) => stringOrNull(entry?.itemUuid))
      .filter(Boolean)
  );
  return new Set(items.filter((item) => uuids.has(stringOrNull(item?.uuid))));
}

/**
 * A stage whose route resolves to no authored set: unstarted, it waits on a route pick; started,
 * it reports the recipe edit.
 */
export function unchosenRouteAvailability(setId, routes, started = false) {
  return {
    success: false,
    blocker: started ? 'routeUnavailable' : STAGE_BLOCKERS.route,
    knownMaterialShortfall: false,
    awaitingChoice: !started,
    selectedIngredientSetId: setId,
    routes,
    staleRoute: true,
    missingGroups: [],
    choices: [],
    requirements: [],
    essencePool: null,
  };
}

/**
 * What the player must acquire to take a route, essence and currency gaps included, to rank the
 * alternatives.
 */
export function acquisitionShortfallCount(selection) {
  const unfunded = unfundedEssenceGroupIds(selection?.essencePool);
  return iterableToArray(selection?.missingGroups).filter(
    (group) => missingGroupBlocker(group, unfunded) !== STAGE_BLOCKERS.choice
  ).length;
}

export function safeMissingGroup(group) {
  const id = missingGroupId(group);
  return {
    id,
    name: stringOrEmpty(group?.group?.name ?? group?.name),
    ingredientId: stringOrNull(group?.ingredient?.id),
    need: laxNumberOrNull(group?.need),
    have: laxNumberOrNull(group?.have),
  };
}
