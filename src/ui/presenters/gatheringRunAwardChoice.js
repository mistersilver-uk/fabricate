/**
 * A gathering run's award choice in the Journal, read as crafting's: the same face, actions and
 * settle rules, its own record the one stage that owes the pick. The character's owner or the GM
 * reads the options by name, an opaque blind run's included, since the pick is theirs to make.
 */
import { stringOrNull } from '../../utils/scalars.js';

import { awardChoiceFields } from './runAwardChoiceProjection.js';

/**
 * `model` with `run`'s award fields when it is a gathering run that drew a pick, else as it is;
 * `historyEntitled` is whether the viewer reads the run's evidence. `builder` is the Journal
 * builder, whose localizer, systems, currency units and settle claimability it reads.
 */
export function withRunAwardChoices(builder, scope, model) {
  const { run, runType, actor, authority, historyEntitled } = scope;
  const drewPick = Array.isArray(run?.pendingAwardChoices) && run.pendingAwardChoices.length > 0;
  if (runType !== 'gathering' || !drewPick) return model;
  const systemId = stringOrNull(run.craftingSystemId);
  const manager = builder._recipeManager;
  const currencyUnits = () =>
    manager?._resolveNormalizedCurrencyUnits?.({ craftingSystemId: systemId }) ?? [];
  const fields = awardChoiceFields({
    run,
    actions: model.actions,
    owner: actor?.isOwner === true,
    entitled: historyEntitled,
    authority,
    describe: { system: builder._getSystem(systemId), currencyUnits, localize: builder.localize },
    claimability: () => builder._awardChoiceClaimability({ run, actor, runType }),
  });
  return { ...model, ...fields };
}
