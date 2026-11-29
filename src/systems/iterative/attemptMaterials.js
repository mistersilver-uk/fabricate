/**
 * The Action Materials of one Iterative Attempt, pure (`recipes-and-steps` § Action Materials on
 * Iterative Attempts): which option each material uses, decided in authored order against what
 * the earlier picks leave, the refusal that spends nothing, and the attempt entry's `used` rows.
 */
import { IngredientSet } from '../../models/IngredientSet.js';
import { arrayOrEmpty } from '../../utils/scalars.js';

const failure = (reason, detail = {}) => ({ ok: false, reason, detail });

/** Every reason a material refuses an Iterative Attempt; nothing is spent for any. */
export const ITERATIVE_MATERIAL_REFUSALS = Object.freeze({
  short: failure('material-short').reason,
  choiceInvalid: failure('material-choice-invalid').reason,
  unavailable: failure('material-unavailable').reason,
});

const REASON = ITERATIVE_MATERIAL_REFUSALS;
const isCurrency = (option) => option?.match?.type === 'currency';

/** The action's parsed materials, in authored order. */
export const materialsOf = (action) => arrayOrEmpty(action?.materials);

/** The first option, in authored order and whatever its kind, that `covers` accepts, else `null`. */
export function defaultMaterialOption(material, covers) {
  return arrayOrEmpty(material?.options).find((option) => covers(option)) ?? null;
}

/** `material-short` naming `material`, with what the sources hold toward each of its options. */
export function materialShort(material, heldOf) {
  const held = material.options.map((option) => ({ optionId: option.id, held: heldOf(option) }));
  return failure(REASON.short, { materialId: material.id, held });
}

/** One material's pick under the precedence, or its refusal. */
function decideMaterial(material, optionId, { available, cover, picks }) {
  const named = { materialId: material.id, optionId };
  const chosen = optionId === undefined ? null : material.options.find((o) => o.id === optionId);
  if (optionId !== undefined && !chosen) return failure(REASON.choiceInvalid, named);
  const usable = material.options.filter((option) => available(option));
  if (chosen ? !available(chosen) : usable.length === 0) {
    return failure(REASON.unavailable, chosen ? named : { materialId: material.id });
  }
  const verdicts = new Map(usable.map((option) => [option, cover(material, option, picks)]));
  const covering = defaultMaterialOption(material, (option) => verdicts.get(option)?.covers);
  if (!covering) return materialShort(material, (option) => verdicts.get(option)?.held ?? 0);
  if (chosen && !verdicts.get(chosen).covers) return failure(REASON.choiceInvalid, named);
  return { ok: true, option: chosen ?? covering };
}

/**
 * The option each material uses: `{ ok: true, picks: [{ material, option, index }] }`, `index`
 * being the option's, or the first refusal in authored order. `judge.available(option)` says the
 * option names something that exists, and `judge.cover(material, option, picks)` answers
 * `{ covers, held }` once the earlier `picks` have taken theirs. A choice is never replaced.
 */
export function chooseMaterialOptions(action, choices, { available, cover }) {
  const materials = materialsOf(action);
  const chosen = new Map(arrayOrEmpty(choices).map((entry) => [entry.materialId, entry.optionId]));
  const known = new Set(materials.map((material) => material.id));
  const stray = [...chosen.keys()].find((id) => !known.has(id));
  if (stray !== undefined) {
    return failure(REASON.choiceInvalid, { materialId: stray, optionId: chosen.get(stray) });
  }
  const picks = [];
  for (const material of materials) {
    const decided = decideMaterial(material, chosen.get(material.id), { available, cover, picks });
    if (!decided.ok) return decided;
    picks.push({
      material,
      option: decided.option,
      index: material.options.indexOf(decided.option),
    });
  }
  return { ok: true, picks };
}

/** The attempt entry's `used`: one row per material, its quantity a currency option's amount. */
export function materialUse(picks) {
  return picks.map(({ material, option }) => ({
    materialId: material.id,
    optionId: option.id,
    match: isCurrency(option)
      ? { type: 'currency', unit: option.match.unit }
      : { type: 'component', componentId: option.match.componentId },
    quantity: isCurrency(option) ? option.match.amount : option.quantity,
  }));
}

/** A material set whose selection never plans an `excludedItems` Item, matched by uuid. */
class MaterialIngredientSet extends IngredientSet {
  constructor(data, excludedItems) {
    super(data);
    const uuids = arrayOrEmpty(excludedItems).map((item) => item?.uuid);
    this.excludedUuids = new Set(uuids.filter(Boolean));
  }

  resolveIngredientSelection(availableItems, matcher = null, options = {}) {
    const items = arrayOrEmpty(availableItems).filter(
      (item) => !this.excludedUuids.has(item?.uuid)
    );
    return super.resolveIngredientSelection(items, matcher, options);
  }
}

/** A transient set `materials:<actionId>` with one group per material, keyed by its id. */
export function materialIngredientSet(action, { excludedItems = [] } = {}) {
  const ingredientGroups = materialsOf(action).map((material) => ({
    id: material.id,
    options: material.options.map(({ quantity, match }) => ({ quantity, match })),
  }));
  return new MaterialIngredientSet(
    { id: `materials:${action.id}`, ingredientGroups },
    excludedItems
  );
}
