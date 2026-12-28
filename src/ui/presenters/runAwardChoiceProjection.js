/**
 * The Journal's reading of a crafting or gathering run's award choices: the picks it still owes,
 * each alternative as this viewer may name it and whether it can be claimed now, and whether this
 * viewer may send `chooseAward`.
 */
import {
  awardChoiceRecords,
  choiceCeiling,
  groupEvidenceFields,
  groupStrategy,
  isUnsettledChoice,
  owesClaimablePick,
} from '../../systems/choiceGroupAward.js';
import { historyEvidenceFields } from '../../systems/runHistoryEvidence.js';
import { STAGE_BLOCKERS } from '../../systems/stageReadiness.js';
import { isAllOfAlternative } from '../../utils/choiceGroupShape.js';
import { arrayOrEmpty as list } from '../../utils/scalars.js';

import { ALL_OF_GLYPH, allOfName } from './allOfLabel.js';
import { failClosedVeil } from './resultIdentity.js';
import { resultOutputRows } from './resultOutputRows.js';

const IN_FLIGHT = Object.freeze(['planned', 'recoveryRequired']);

/** The run's award-choice journal while its settle is unfinished, else `null`. */
export function inFlightAwardJournal(run) {
  const journal = run?.awardChoiceJournal;
  return IN_FLIGHT.includes(journal?.status) ? journal : null;
}

/** Every choice the run still owes, with the stage that owes it, in stage order; a gathering run's
 *  own record is its one stage. */
export function owedAwardChoices(run) {
  return awardChoiceRecords(run).flatMap((step, stepIndex) =>
    list(step?.pendingAwardChoices)
      .filter(isUnsettledChoice)
      .map((choice) => ({ stepIndex, choice }))
  );
}

/**
 * The current stage's readiness, held by `awardChoicePending` while an earlier stage owes a pick
 * with a claimable alternative, the predicate the engine's stage start refuses on. `claimability`
 * answers the settle's own `unclaimable(member)` and is asked only of a run that owes a pick.
 */
export function awardHeldAvailability(availability, run, claimability) {
  const held = owesClaimablePick(run, claimability);
  return held ? { ...availability, blocker: STAGE_BLOCKERS.award } : availability;
}

/**
 * Why this viewer may not settle now, or `null`: a non-owner reads the tiles and sends nothing, a
 * viewer not entitled to the run's evidence is shown none, and one settle runs at a time.
 */
function settleBlocker({ run, owner, entitled, authority }) {
  if (!owner) return 'notOwner';
  if (!entitled) return 'notEntitled';
  if (authority?.available === false) return authority.reason || 'authorityUnavailable';
  const journals = [run?.executionJournal, run?.awardChoiceJournal];
  if (journals.some((journal) => journal?.status === 'recoveryRequired')) return 'recoveryRequired';
  if (journals.some((journal) => journal?.status === 'planned')) return 'executionInProgress';
  return null;
}

/** An alternative's name for this viewer: a taught recipe it may not read is one not learned. */
function alternativeName(member, row, { describe, unclaimable }) {
  const unseenRecipe =
    member.kind === 'knowledge' &&
    unclaimable !== 'recipeMissing' &&
    !describe.taughtName?.(member.recipeId);
  if (!unseenRecipe) return row?.name ?? '';
  return describe.localize('FABRICATE.App.Journal.AwardChoice.UnlearnedRecipe');
}

/** One alternative, or one row of an All-of, for the award face: named for this viewer, with its
 *  own amount and the reason it cannot be claimed now. */
function alternativeEntry(member, row, { describe, unclaimable }) {
  const reason = unclaimable(member);
  return {
    id: member.id,
    kind: member.kind ?? 'component',
    name: alternativeName(member, row, { describe, unclaimable: reason }),
    img: row?.img ?? null,
    glyph: row?.glyph ?? null,
    quantity: Number(member.quantity) || 1,
    quantityFormula: member.quantityFormula ?? null,
    amountText: row?.amountText ?? null,
    unclaimable: reason,
  };
}

/**
 * An All-of Alternative for the award face: its rows each an entry of their own, its name their
 * joined names, and its reason and `blockingName` the first blocked row's, else the settle's own
 * answer for the whole.
 */
function allOfAlternative(member, row, context) {
  const rows = member.allOf.map((part, index) =>
    alternativeEntry(part, row?.parts?.[index], context)
  );
  const blocking = rows.find((entry) => entry.unclaimable);
  return {
    id: member.id,
    kind: 'allOf',
    name: allOfName(rows.map((entry) => entry.name)),
    img: null,
    glyph: ALL_OF_GLYPH,
    rows,
    unclaimable: blocking ? blocking.unclaimable : context.unclaimable(member),
    blockingName: blocking?.name ?? null,
  };
}

/** One owed choice for the award face: its alternatives named for this viewer, with the reason
 *  any of them cannot be claimed now. */
function choiceModel({ stepIndex, choice }, { describe, unclaimable }) {
  const members = list(choice.alternatives);
  const rows = resultOutputRows([{ results: members }], describe);
  const alternatives = members.map((member, index) =>
    (isAllOfAlternative(member) ? allOfAlternative : alternativeEntry)(member, rows[index], {
      describe,
      unclaimable,
    })
  );
  return {
    choiceId: choice.choiceId,
    stepIndex,
    awardStrategy: groupStrategy(choice),
    count: choice.count,
    countRoll: choice.countRoll ?? null,
    ceiling: choiceCeiling(choice),
    alternatives,
  };
}

/**
 * A crafting run's award fields for this viewer: whether it still owes a pick, the choices the
 * face draws (none for a viewer not entitled to the run's evidence), and the `chooseAward` and
 * `dismiss` actions with the reason a settle is withheld. `describe` is `resultOutputRows`'
 * options, and `claimability()`, asked only of a run that owes a pick, the settle's own rule.
 */
export function awardChoiceFields({
  run,
  actions,
  owner,
  entitled,
  authority,
  describe,
  claimability,
}) {
  const owed = owedAwardChoices(run);
  if (owed.length === 0) return { awardChoicePending: false };
  const blocker = settleBlocker({ run, owner, entitled, authority });
  const unclaimable = entitled ? claimability() : null;
  return {
    awardChoicePending: true,
    awardChoices: entitled
      ? owed.map((entry) => choiceModel(entry, { describe, unclaimable }))
      : [],
    awardChoiceBlocker: blocker,
    actions: {
      ...actions,
      chooseAward: blocker === null,
      dismiss: actions?.dismiss === true && run?.awardChoiceJournal?.status === 'recoveryRequired',
    },
  };
}

/** A pending member as the viewer may read it: a veiled one keeps its id, kind and amount. */
function readableMember(member, veiled) {
  if (isAllOfAlternative(member)) {
    return { ...member, allOf: member.allOf.map((row) => readableMember(row, veiled)) };
  }
  if (!veiled(member)) return member;
  const { id, kind, quantity, quantityFormula } = member;
  return { id, kind, quantity, quantityFormula, veiled: true };
}

/** A crafting step's reward and group evidence as persisted: credits, grants, group awards and
 *  pending choices, each absent on a step that recorded none, a pending member `veiled` answers
 *  true for read through `readableMember`. */
export function stepAwardEvidence(step, veiled = failClosedVeil) {
  const evidence = { ...historyEvidenceFields(step), ...groupEvidenceFields(step) };
  if (!evidence.pendingAwardChoices) return evidence;
  const pendingAwardChoices = evidence.pendingAwardChoices.map((choice) => ({
    ...choice,
    alternatives: choice.alternatives.map((member) => readableMember(member, veiled)),
  }));
  return { ...evidence, pendingAwardChoices };
}
