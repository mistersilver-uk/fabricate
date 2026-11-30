/**
 * An action's Action Materials as a card draws them (issue 3070, D-6): each option named for the
 * viewer, the option each material uses, decided in authored order as the authority decides it
 * under a judge (`iterativeMaterialStock.js`), and the chip or choice a card draws. A card's
 * reading is an upper bound, as the Cheap Availability Projection is; the authority decides.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { listText } from './iterativeRuleText.js';

const K = Object.freeze({
  option: 'FABRICATE.App.Journal.Iterative.Material.Option',
  currency: 'FABRICATE.App.Journal.Iterative.Material.Currency',
  chip: 'FABRICATE.App.Journal.Iterative.Material.Chip',
  held: 'FABRICATE.App.Journal.Iterative.Material.Held',
  holding: 'FABRICATE.App.Journal.Iterative.Material.Holding',
  holdingCurrency: 'FABRICATE.App.Journal.Iterative.Material.HoldingCurrency',
  notEnoughHeld: 'FABRICATE.App.Journal.Iterative.Material.NotEnoughHeld',
  notEnough: 'FABRICATE.App.Journal.Iterative.Material.NotEnough',
  which: 'FABRICATE.App.Journal.Iterative.Material.Which',
  whichOf: 'FABRICATE.App.Journal.Iterative.Material.WhichOf',
});

const isCurrency = (option) => option?.match?.type === 'currency';

/** "{component} ×{quantity}" or "{amount} {unit}": an option, or a `used` row, as a chip reads. */
export function materialLabel({ match, quantity }, names, localize) {
  if (match?.type === 'currency') {
    return localize(K.currency, { amount: match.amount ?? quantity, unit: names.unit(match.unit) });
  }
  return localize(K.option, { component: names.component(match?.componentId).name, quantity });
}

function namedOption(option, names, localize) {
  const currency = isCurrency(option);
  const component = currency ? null : names.component(option.match.componentId);
  return {
    id: option.id,
    match: option.match,
    quantity: option.quantity,
    needed: currency ? 1 : option.quantity,
    name: currency ? names.unit(option.match.unit) : component.name,
    label: materialLabel(option, names, localize),
    art: component?.img ?? '',
    icon: currency ? names.unitIcon(option.match.unit) : 'fas fa-cube',
  };
}

/** The action's materials with every option named for the viewer, in authored order. */
export function namedMaterials(action, names, localize) {
  return arrayOrEmpty(action?.materials).map((material) => ({
    id: material.id,
    options: material.options.map((option) => namedOption(option, names, localize)),
  }));
}

/**
 * Each material's option, in authored order against the earlier ones: the player's pick while
 * it is covered, else the first covered option, else `null`. `picks` maps material id to option id.
 */
export function selectedOptions(materials, judge, picks = {}) {
  const chosen = [];
  return materials.map((material) => {
    const covers = (option) => judge.cover(material, option, chosen).covers;
    const picked = material.options.find((option) => option.id === picks[material.id]);
    const option = picked && covers(picked) ? picked : (material.options.find(covers) ?? null);
    if (option) chosen.push({ material, option });
    return option;
  });
}

/** `[{ materialId, optionId }]` for every material the card shows a choice for. */
export function materialChoices(materials, judge, picks = {}) {
  return selectedOptions(materials, judge, picks).flatMap((option, index) =>
    option ? [{ materialId: materials[index].id, optionId: option.id }] : []
  );
}

/**
 * "Needs {alternatives}; {actor} carries {holdings}" through `key`, `heldOf(optionId)` the count
 * toward each component option, or `null` when one is unknown. A currency option never reads an
 * amount, only "not enough {unit}".
 */
export function materialNeeds(material, { heldOf, actor, key, localize }) {
  const holdings = [];
  for (const option of material.options) {
    if (isCurrency(option)) {
      holdings.push(localize(K.holdingCurrency, { unit: option.name }));
      continue;
    }
    const count = heldOf(option.id);
    if (!Number.isFinite(count)) return null;
    holdings.push(localize(K.holding, { count, component: option.name }));
  }
  return localize(key, {
    alternatives: listText(
      material.options.map((option) => option.label),
      'any',
      localize
    ),
    actor,
    holdings: listText([...new Set(holdings)], 'all', localize),
  });
}

/**
 * A one-option material as its chip reads: "{component} ×{quantity} · {n} held", or the amount.
 * An option the system lacks reads its label alone, never short, since none can be fetched.
 */
function chipOf(material, option, { judge, others, localize }) {
  if (!judge.available(option)) {
    return { id: material.id, label: option.label, short: false, selectedId: '' };
  }
  const covered = judge.cover(material, option, others).covers;
  const label = isCurrency(option)
    ? option.label
    : localize(K.chip, {
        option: option.label,
        count: judge.cover(material, option, []).held,
      });
  return { id: material.id, label, short: !covered, selectedId: covered ? option.id : '' };
}

function choiceOf(material, selected, { judge, others, disabled, localize, ariaLabel }) {
  const reading = new Map(
    material.options.map((option) => {
      const covers = judge.cover(material, option, others).covers;
      const held = isCurrency(option) ? Number(covers) : judge.cover(material, option, []).held;
      const claimed = isCurrency(option)
        ? 0
        : Math.max(0, held - judge.cover(material, option, others).held);
      return [option.id, { covers, held, claimed }];
    })
  );
  return {
    id: material.id,
    ariaLabel,
    selectedId: selected?.id ?? '',
    options: material.options.map((option) => {
      const { covers } = reading.get(option.id);
      const reason = covers ? '' : localize(isCurrency(option) ? K.notEnough : K.notEnoughHeld);
      return { ...option, disabled: disabled || !covers, reason };
    }),
    held: (optionId) => reading.get(optionId)?.held ?? 0,
    claimed: (optionId) => reading.get(optionId)?.claimed ?? 0,
    candidateReading: ({ option, held }) => {
      if (!isCurrency(option)) return localize(K.held, { count: held });
      return held > 0 ? '' : localize(K.notEnough);
    },
  };
}

/**
 * What a card draws of each material, in authored order: a chip `{ id, label, short }` for one
 * option, else a choice for `ChoiceOptionList`, each with the `selectedId` the press sends.
 * `disabled` holds every option while the card is busy or cannot be taken.
 */
export function materialViews({ card, judge, picks = {}, disabled = false, localize }) {
  const materials = arrayOrEmpty(card?.materials);
  if (materials.length === 0 || !judge) return [];
  const selected = selectedOptions(materials, judge, picks);
  const choices = materials.filter((material) => material.options.length > 1);
  return materials.map((material, index) => {
    const others = selected.flatMap((option, at) =>
      option && at !== index ? [{ material: materials[at], option }] : []
    );
    const context = { judge, others, disabled, localize };
    if (material.options.length === 1) return chipOf(material, material.options[0], context);
    const position = choices.indexOf(material) + 1;
    const ariaLabel =
      choices.length > 1
        ? localize(K.whichOf, { action: card.name, index: position, count: choices.length })
        : localize(K.which, { action: card.name });
    return choiceOf(material, selected[index], { ...context, ariaLabel });
  });
}
