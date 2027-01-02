/**
 * A recipe detail's `itemDetails` (`ui-crafting-app` § Item details): what each openable row says
 * about its component, Tool or result, keyed by `itemDetailsKey`, as the reading viewer may see it.
 * A veiled result carries its stand-in and hint alone; nothing is enriched here.
 */
import { normalizeDisclosure } from '../../models/disclosure.js';
import { recipeToolIds } from '../../models/recipeToolDisclosures.js';
import { allToolIdsOf } from '../../models/toolAlternatives.js';
import { resolveToolDisplayImage, resolveToolDisplayName } from '../../models/toolDisplay.js';
import { isHiddenResult } from '../../systems/discoveredResults.js';
import { resolvedComponentsFor, resolvedToolsFor } from '../../systems/scopedEntityReads.js';
import { alternativeLeaves, resultLeaves } from '../../utils/choiceGroupShape.js';
import { plainTextDescription } from '../../utils/plainTextDescription.js';
import { arrayOrEmpty as list, stringOrEmpty, stringOrNull } from '../../utils/scalars.js';

import { itemDetailsKey, resultDetailsKey } from './itemDetailsKeys.js';
import { hiddenIdentity } from './resultIdentity.js';

const UNKNOWN_COMPONENT_KEY = 'FABRICATE.Labels.UnknownComponent';
const UNKNOWN_TOOL_KEY = 'FABRICATE.Labels.UnknownTool';
const NO_DESCRIPTION = Object.freeze({ mode: 'none', paragraphs: [] });

const paragraphsOf = (raw) =>
  stringOrEmpty(raw)
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

/** The description a line shows: none, its own text in paragraphs, or by default `fallback` as one. */
function descriptionOf(disclosure, fallback) {
  if (disclosure?.description === 'none') return NO_DESCRIPTION;
  if (disclosure?.description === 'own')
    return { mode: 'own', paragraphs: paragraphsOf(disclosure.text) };
  const plain = plainTextDescription(fallback);
  return { mode: 'component', paragraphs: plain ? [plain] : [] };
}

const sheetOf = (disclosure, ...sources) => {
  if (disclosure?.openSheet !== true) return {};
  const uuid = sources
    .map((source) => source?.registeredItemUuid || source?.originItemUuid)
    .find(Boolean);
  return uuid ? { sheetUuid: uuid } : {};
};

const tagsOf = (component) => list(component?.tags).map(stringOrEmpty).filter(Boolean);

function componentDetails(kind, component, disclosure, { owned, localize }) {
  return {
    kind,
    veiled: false,
    discovered: false,
    name: stringOrEmpty(component?.name) || localize(UNKNOWN_COMPONENT_KEY),
    img: stringOrNull(component?.img),
    tags: tagsOf(component),
    owned: component ? owned(component.id) : null,
    description: descriptionOf(disclosure, component?.description),
    hint: '',
    ...sheetOf(disclosure, component),
  };
}

function resultDetails(result, context) {
  const disclosure = normalizeDisclosure(result?.disclosure, { hideable: true });
  const resultId = stringOrEmpty(result?.id);
  if (context.veiled(result)) {
    const { name, hint } = hiddenIdentity(result, context.localize);
    const shown = { tags: [], owned: null, description: NO_DESCRIPTION, hint };
    return { kind: 'result', veiled: true, discovered: false, name, img: null, ...shown, resultId };
  }
  const component = context.componentById.get(result?.componentId) ?? null;
  return {
    ...componentDetails('result', component, disclosure, context),
    discovered: isHiddenResult(result) && context.discovered(result?.componentId),
    resultId,
    componentId: stringOrEmpty(result?.componentId),
  };
}

const breakageCanBreak = (breakage) =>
  (breakage?.mode === 'limitedUses' &&
    breakage.maxUses !== null &&
    breakage.maxUses !== undefined) ||
  (breakage?.mode === 'breakageChance' && Number(breakage.breakageChance) > 0) ||
  breakage?.mode === 'diceExpression';

function toolDetails(tool, disclosure, context) {
  const component = context.componentById.get(tool?.componentId) ?? null;
  return {
    ...componentDetails('tool', component, disclosure, context),
    name: resolveToolDisplayName(tool, component, '') || context.localize(UNKNOWN_TOOL_KEY),
    img: stringOrNull(resolveToolDisplayImage(tool, component)),
    description: descriptionOf(disclosure, component?.description || tool?.description),
    breakable: breakageCanBreak(tool?.breakage),
    ...sheetOf(disclosure, tool, component),
  };
}

/** Each component part an ingredient group offers, with the indexes its key reads. */
function ingredientParts(group) {
  return list(group?.options).flatMap((option, optionIndex) => {
    const parts = Array.isArray(option?.allOf) ? option.allOf : null;
    return (parts ?? [option]).map((part, index) => ({
      part,
      optionIndex,
      partIndex: parts ? index : null,
      componentId: part?.componentId ?? part?.match?.componentId,
    }));
  });
}

function addIngredients(details, step, stepId, context) {
  const groups = list(step?.ingredientSets).flatMap((set) =>
    list(set?.ingredientGroups).map((group) => ({ setId: stringOrEmpty(set?.id), group }))
  );
  for (const { setId, group } of groups) {
    for (const { part, optionIndex, partIndex, componentId } of ingredientParts(group)) {
      if (part?.match?.type !== 'component' || !componentId) continue;
      const kind = 'ingredient';
      const key = itemDetailsKey({ stepId, kind, setId, id: group.id, optionIndex, partIndex });
      const component = context.componentById.get(componentId) ?? null;
      details[key] = {
        ...componentDetails(kind, component, part.disclosure, context),
        componentId: stringOrEmpty(componentId),
      };
    }
  }
}

function addTools(details, toolIds, stepId, recipe, context) {
  for (const toolId of toolIds) {
    const tool = context.toolById.get(toolId);
    if (!tool) continue;
    const disclosure = normalizeDisclosure(recipe?.toolDisclosures?.[toolId]);
    details[itemDetailsKey({ stepId, kind: 'tool', id: toolId })] = toolDetails(
      tool,
      disclosure,
      context
    );
  }
}

/**
 * `recipe`'s item details over its execution `steps`, and `keyOf(result)`, the key a result row
 * opens by (`null` for a row with none), read through `resultDetailsKey` as the discovery notice is. `veiled(result)` and `discovered(componentId)` are the
 * viewer's reader bound to this recipe; `owned(componentId)` what the character holds, or `null`.
 */
export function buildItemDetails({ recipe, system, steps, veiled, discovered, owned, localize }) {
  const context = {
    veiled,
    discovered,
    owned,
    localize,
    componentById: new Map(resolvedComponentsFor(system).map((entry) => [entry.id, entry])),
    toolById: new Map(resolvedToolsFor(system).map((entry) => [entry.id, entry])),
  };
  const details = {};
  const several = list(steps).length > 1;
  for (const step of list(steps)) {
    const stepId = several ? stringOrNull(step?.id) : null;
    const leaves = list(step?.resultGroups)
      .flatMap((group) => list(group?.results))
      .flatMap(resultLeaves)
      .flatMap(alternativeLeaves);
    for (const result of leaves) {
      if ((result?.kind ?? 'component') !== 'component' || !result?.id) continue;
      const key = itemDetailsKey({ stepId, kind: 'result', id: result.id });
      details[key] = resultDetails(result, context);
    }
    addIngredients(details, step, stepId, context);
    const toolIds = several
      ? new Set([
          ...allToolIdsOf(recipe),
          ...allToolIdsOf(step),
          ...list(step?.ingredientSets).flatMap(allToolIdsOf),
        ])
      : recipeToolIds(recipe);
    addTools(details, toolIds, stepId, recipe, context);
  }
  return { itemDetails: details, keyOf: (result) => resultDetailsKey(details, result?.id) || null };
}
