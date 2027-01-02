/**
 * A recipe's expected outputs as display rows, one per routed result of every kind:
 * a component by its library entry, a currency reward by its label else its unit, and a knowledge
 * reward by the recipe it teaches when the viewer may see that recipe. Shared by the crafting
 * detail's output list and its outcome tiers.
 */
import { currencyUnitDisplayName, findCurrencyUnit } from '../../systems/currencyProfile.js';
import { resolvedComponentsFor } from '../../systems/scopedEntityReads.js';
import { isAllOfAlternative, isChoiceGroup } from '../../utils/choiceGroupShape.js';
import {
  arrayOrEmpty as list,
  untrimmedStringOrEmpty as stringOrEmpty,
  untrimmedStringOrNull as stringOrNull,
} from '../../utils/scalars.js';

import { ALL_OF_GLYPH, allOfName, creditWithAmount } from './allOfLabel.js';
import { failClosedVeil, veiledOutputRow } from './resultIdentity.js';
import { RESULT_KIND_GLYPHS } from './resultKindGlyphs.js';

const UNKNOWN_COMPONENT_KEY = 'FABRICATE.Labels.UnknownComponent';
const ALL_OF_REWARDS_KEY = 'FABRICATE.Labels.AllOfRewards';

const kindOf = (result) => result?.kind ?? 'component';

/** The authored amount: the expression when rolled, the number otherwise. */
const authoredAmount = (result) => result?.quantityFormula || Number(result?.quantity || 1);

const sortedJoin = (pairs) => pairs.sort((a, b) => a.localeCompare(b)).join(',');

/** A choice group's settings: its chooser, strategy, count, selection roll and replacement. */
function groupSettings(group) {
  const count = group.awardCountFormula || group.awardCount || 1;
  const settings = [group.chooser ?? 'playerChooses', group.awardStrategy ?? 'anyOne', count];
  if (group.selectionFormula) settings.push(group.selectionFormula);
  if (group.withReplacement === true) settings.push('withReplacement');
  return settings.join(':');
}

/** A rolled group member's selection range, `''` for any other result. */
const rangeSuffix = (result) => {
  const range = result?.selectionRange;
  return range ? `@${range.from}-${range.to}` : '';
};

/** One result's signature pair; a choice group signs its settings and its alternatives, and an
 *  All-of Alternative its rows and its range. */
function signaturePair(result) {
  if (isChoiceGroup(result)) {
    return `group:${groupSettings(result)}(${sortedJoin(result.alternatives.map(signaturePair))})`;
  }
  if (isAllOfAlternative(result)) {
    return `allOf(${sortedJoin(result.allOf.map(signaturePair))})${rangeSuffix(result)}`;
  }
  const kind = kindOf(result);
  const quantity = Number(result?.quantity || 1);
  if (kind === 'component') {
    return `${stringOrEmpty(result?.componentId)}:${quantity}${rangeSuffix(result)}`;
  }
  const subject = kind === 'currency' ? result?.unit : result?.recipeId;
  return `${kind}:${stringOrEmpty(subject)}:${quantity}${rangeSuffix(result)}`;
}

/**
 * Canonical, order-independent signature of a set of resolved result groups, built from what each
 * result awards (`componentId`, `unit` or `recipeId` by kind) and its count, never from resolved
 * names, so unknown or renamed records still group correctly. Empty/failure resolves to `''`.
 */
export function resultSignature(groups) {
  return sortedJoin(list(groups).flatMap((group) => list(group?.results).map(signaturePair)));
}

/**
 * A knowledge reward's taught recipe name as this viewer may read it, or `null`, which renders
 * `FABRICATE.App.Crafting.Io.UnknownRecipe`: the GM reads every name, a player only an enabled
 * recipe `evaluateRecipeAccess` finds visible and not a teaser (`recipe-visibility`).
 */
export function taughtNameReader(
  { recipeManager, recipeVisibility },
  { isGM, viewer, craftingActor, knowledgeSources }
) {
  return (recipeId) => {
    const taught = recipeManager?.getRecipe?.(recipeId) ?? null;
    if (!taught || isGM) return taught?.name ?? null;
    if (taught.enabled === false) return null;
    const access = recipeVisibility?.evaluateRecipeAccess?.({
      recipe: taught,
      viewer,
      craftingActor,
      componentSourceActors: knowledgeSources,
    });
    return access?.visible === true && access.reason !== 'teaser' ? taught.name : null;
  };
}

function rewardRow(result, { units, taughtName, localize }) {
  const kind = kindOf(result);
  if (kind === 'currency') {
    const unitName =
      currencyUnitDisplayName(findCurrencyUnit(units, result.unit)) || stringOrEmpty(result.unit);
    return {
      kind,
      // Unlabelled, a credit reads as its unit, as the editor's closing line and the chat card do.
      name:
        stringOrEmpty(result.label) ||
        unitName ||
        localize('FABRICATE.App.Crafting.Io.CurrencyReward'),
      img: null,
      glyph: RESULT_KIND_GLYPHS.currency,
      qty: Number(result.quantity || 1),
      amountText: `${authoredAmount(result)} ${unitName}`.trim(),
      reason: stringOrNull(result.reason),
    };
  }
  return {
    kind,
    name:
      stringOrEmpty(taughtName?.(result?.recipeId)) ||
      localize('FABRICATE.App.Crafting.Io.UnknownRecipe'),
    img: null,
    glyph: RESULT_KIND_GLYPHS.knowledge,
    qty: 1,
    amountText: localize('FABRICATE.App.Crafting.Io.RecipeKnowledge'),
    reason: null,
  };
}

/** `row` with the `detailsKey` that opens `result`'s item details, where the caller keys one. */
function withDetailsKey(row, result, context) {
  const detailsKey = context.detailsKey?.(result) ?? null;
  return detailsKey ? { ...row, detailsKey } : row;
}

/**
 * Flatten resolved result groups into `{ name, img, qty }` rows; a non-component row adds `kind`,
 * `glyph`, `amountText` and `reason`. `currencyUnits()` answers the world's normalized units, read
 * only when a currency row needs them, and `taughtName(recipeId)` a taught recipe's name only where
 * the viewer may read it. A component `veiled(result)` answers true for (every hidden one when the
 * caller passes none) is its stand-in alone; `detailsKey(result)` adds the key its details open by.
 */
export function resultOutputRows(groups, context) {
  const { system, currencyUnits, taughtName, localize, veiled = failClosedVeil } = context;
  const byId = new Map(resolvedComponentsFor(system).map((component) => [component.id, component]));
  return list(groups).flatMap((group) =>
    list(group?.results).map((result) => {
      if (isChoiceGroup(result)) return groupRow(result, context);
      if (isAllOfAlternative(result)) return allOfRow(result, context);
      if (kindOf(result) !== 'component') {
        return rewardRow(result, { units: currencyUnits?.() ?? [], taughtName, localize });
      }
      if (veiled(result)) return withDetailsKey(veiledOutputRow(result, localize), result, context);
      const component = result?.componentId ? byId.get(result.componentId) : null;
      const row = {
        name: stringOrEmpty(component?.name) || localize(UNKNOWN_COMPONENT_KEY),
        img: stringOrNull(component?.img),
        qty: Number(result?.quantity || 1),
      };
      return withDetailsKey(row, result, context);
    })
  );
}

/** One part of an All-of named with its amount: a component its count, a credit its amount, a
 *  recipe nothing. */
const partWithAmount = (part) => {
  if (part.kind === 'knowledge') return part.name;
  if (part.kind === 'currency') return creditWithAmount(part.name, part.amountText);
  return `${part.name} ×${part.qty}`.trim();
};

/** An All-of Alternative's row: its rows' names and amounts joined, the fixed glyph, how many
 *  rewards it awards as its amount, and its rows as `parts`. */
function allOfRow(result, context) {
  const parts = resultOutputRows([{ results: result.allOf }], context);
  return {
    kind: 'allOf',
    name: allOfName(parts.map(partWithAmount)),
    img: null,
    glyph: ALL_OF_GLYPH,
    qty: 1,
    amountText: context.localize(ALL_OF_REWARDS_KEY, { count: parts.length }),
    parts,
  };
}

/** The caption a choice group's preview reads by its chooser and strategy, as whole literal keys. */
const GROUP_CAPTIONS = Object.freeze({
  'playerChooses:anyOne': 'FABRICATE.App.Crafting.Io.GroupPlayerAnyOne',
  'playerChooses:upTo': 'FABRICATE.App.Crafting.Io.GroupPlayerUpTo',
  'rolled:anyOne': 'FABRICATE.App.Crafting.Io.GroupRolledAnyOne',
  'rolled:upTo': 'FABRICATE.App.Crafting.Io.GroupRolledUpTo',
});

/** A choice group's glyph wherever a player reads one. */
export const GROUP_GLYPH = 'fa-solid fa-layer-group';

/** The caption a player reads a choice group by: who chooses and how many, never how it rolls. */
export function groupCaption(result, localize) {
  const chooser = result.chooser === 'rolled' ? 'rolled' : 'playerChooses';
  const strategy = result.awardStrategy === 'upTo' ? 'upTo' : 'anyOne';
  const count = result.awardCountFormula || result.awardCount;
  return localize(GROUP_CAPTIONS[`${chooser}:${strategy}`], { count });
}

/**
 * A choice group's preview row: the caption naming who chooses and how many, its
 * alternatives as `members`, and their names as its amount, for a host that draws one pill.
 */
function groupRow(result, context) {
  const members = resultOutputRows([{ results: result.alternatives }], context);
  return {
    kind: 'group',
    chooser: result.chooser === 'rolled' ? 'rolled' : 'playerChooses',
    strategy: result.awardStrategy === 'upTo' ? 'upTo' : 'anyOne',
    count: result.awardCountFormula || result.awardCount || 1,
    name: groupCaption(result, context.localize),
    img: null,
    glyph: GROUP_GLYPH,
    qty: 1,
    amountText: members.map((member) => member.name).join(' · '),
    members,
  };
}
