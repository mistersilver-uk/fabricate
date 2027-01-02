/**
 * The roll-options bag every salvage runner passes: the engine's prompt options, plus a
 * pre-resolved `rollDecision` and a group roll's `group` only when truthy, so a single-item bag is
 * unchanged. A targeted runner passes its `check`, so a character-value target names its basis.
 */
import { actorRollData, attributeTargetBasis } from './checkTarget.js';

/**
 * `requestRollOptions(input)` is the engine's prompt-options builder and
 * `buildModifierChoice(formula, context, actor, interactive, evaluation)` its `playerPicks`
 * choice, so salvage offers the modifier choice crafting does.
 */
export function salvageRollOptions({
  interactive = false,
  actor,
  component,
  check = null,
  dc,
  evaluation,
  rollDecision = null,
  group = null,
  formula = '',
  craftingModifier = null,
  requestRollOptions,
  buildModifierChoice,
}) {
  const rollOptions = requestRollOptions({
    interactive,
    actor,
    name: component?.name,
    activity: 'Salvage',
    img: component?.img,
    dc,
    targetBasis:
      check &&
      attributeTargetBasis(check, {
        override: component?.salvage?.adjustmentOverride,
        label: '',
        readRollData: () => actorRollData(actor),
      }),
    evaluation,
    modifierChoice: buildModifierChoice(formula, craftingModifier, actor, interactive, evaluation),
  });
  if (rollDecision) rollOptions.rollDecision = rollDecision;
  if (group) rollOptions.group = group;
  return rollOptions;
}
