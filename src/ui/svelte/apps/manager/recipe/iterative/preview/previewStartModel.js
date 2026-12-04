/**
 * The Preview's start model (`ui-entity-editors` § Iterative Recipe Preview): the Start control
 * with the refusal or blocked note it reads from the dry run's gate, the requirements row, the
 * check controls, the action cards and the circumstance picker.
 */
import { iterativeCheckOff } from '../../../../../../../systems/iterative/checkLanding.js';
import { localizeWith } from '../../../../../../../utils/localizeWithFallback.js';
import { iterativeRefusalCopy } from '../../../../../../presenters/iterative/iterativeRefusalCopy.js';
import { iterativeIssueSentence } from '../../../iterative/iterativeFaultCopy.js';
import { iterativeIssueTarget } from '../iterativeRecipeReadiness.js';

import { dryRunCircumstances, dryRunStartBlocker, dryRunStartRefusal } from './iterativeDryRun.js';
import { previewCards, rollingPlans } from './previewCardModel.js';
import { previewCheckControls } from './previewRunModel.js';
import { previewPrerequisites } from './previewSetupModel.js';

const K = Object.freeze({
  startCrafting: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartCrafting',
  startStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartStep',
  startReady: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartReady',
  blockedRecipe: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRecipe',
  blockedStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedStep',
  startRefused: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefused',
  startRefusedRecipe: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedRecipe',
  startAmount: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedAmount',
  startAmountNoActor: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedAmountNoActor',
  unmet: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRequirements',
  unmetNoActor: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRequirementsNoActor',
  unmetHint: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartBlockedRequirementsHint',
  noActionsStep: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoActionsStep',
  noActionsRecipe: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.NoActionsRecipe',
  generic: 'FABRICATE.App.Journal.Reason.OperationFailed',
  circumstance: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Circumstance',
});

/** The recipe editor tab labels a blocked Start names. */
export const TAB_KEYS = Object.freeze({
  overview: 'FABRICATE.Admin.Manager.Recipe.Tabs.Overview',
  results: 'FABRICATE.Admin.Manager.Recipe.Tabs.Results',
  requirements: 'FABRICATE.Admin.Manager.Recipe.Tabs.Requirements',
});

/** The note a blocked Start reads: the issue, and the tab whose controls fix it. */
function blockedNote(blocker, localize) {
  const say = (key, fallback) => localizeWith(localize, key, undefined, fallback);
  const issue = iterativeIssueSentence(blocker, say) || blocker.message || blocker.code;
  const tab = localize(TAB_KEYS[iterativeIssueTarget(blocker)]);
  return blocker.stepIndex == null
    ? localize(K.blockedRecipe, { issue, tab })
    : localize(K.blockedStep, { index: blocker.stepIndex + 1, issue, tab });
}

/** The Start refusals the Preview words itself, by reason; any other reads by its code. */
const START_REASONS = Object.freeze({
  'roll-unavailable': 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedDice',
  'iterative-not-ready': 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.StartRefusedNotReady',
});

/** "{name} doesn’t meet this recipe’s requirements.", or its No actor form. */
const unmetSentence = ({ dryRun, actorName, localize }) =>
  dryRun.actor && actorName ? localize(K.unmet, { name: actorName }) : localize(K.unmetNoActor);

/** The sentence a refused Start reads: its counter for an unreadable start value, else its reason. */
function startRefusalSentence(refusal, ctx) {
  const { dryRun, counterLabels, localize } = ctx;
  if (refusal.reason === 'recipe-prerequisite-unmet') return unmetSentence(ctx);
  const counter = counterLabels[refusal.detail?.entryId];
  if (refusal.reason === 'expression-invalid' && counter) {
    return localize(dryRun.actor ? K.startAmount : K.startAmountNoActor, { counter });
  }
  if (START_REASONS[refusal.reason]) return localize(START_REASONS[refusal.reason]);
  return iterativeRefusalCopy(
    { success: false, reason: refusal.reason },
    { localize, generic: localize(K.generic), audience: 'gm' }
  );
}

/** A refused Start's notice, as long as the ready face holds the refusal. */
function startRefusal(ctx) {
  const { dryRun, multi, localize } = ctx;
  const refusal = dryRun.phase === 'ready' ? dryRun.last?.refusal : null;
  if (!refusal) return null;
  const title = localize(multi ? K.startRefused : K.startRefusedRecipe);
  return { title, text: startRefusalSentence(refusal, ctx) };
}

/**
 * The blocked note, readiness first, then step 1's unmet requirements; `null` when Start is ready.
 * Readiness judges prerequisite ids against the live union, which the projection cannot show.
 */
function startBlock(ctx) {
  const { dryRun, localize } = ctx;
  const refusal = dryRunStartRefusal(dryRun);
  if (!refusal) return null;
  if (refusal.reason === 'iterative-not-ready') {
    const blocker = dryRunStartBlocker(dryRun);
    return blockedNote(blocker, localize);
  }
  return `${unmetSentence(ctx)} ${localize(K.unmetHint)}`;
}

function startOf(ctx) {
  const { multi, stepIndex, localize } = ctx;
  const blocked = startBlock(ctx);
  return {
    label: multi ? localize(K.startStep, { index: stepIndex + 1 }) : localize(K.startCrafting),
    disabled: blocked !== null,
    noteState: blocked ? 'blocked' : 'ready',
    note: blocked ?? localize(K.startReady),
    refusal: startRefusal(ctx),
  };
}

/**
 * The running step's circumstance picker: the one in force and each the step allows, its
 * description the hint; `null` off the running face, while off, or with none allowed.
 */
function circumstancePicker({ dryRun, localize }) {
  const options = dryRunCircumstances(dryRun).map((entry) => ({
    value: entry.id,
    label: entry.label,
    hint: entry.description ?? '',
  }));
  if (options.length === 0) return null;
  return { label: localize(K.circumstance), value: dryRun.state.circumstanceId, options };
}

/**
 * The start slice of the Preview model: `start`, `prerequisites`, `checks`, `cards`, `noActions`,
 * `fxKey` and `circumstance`. `plan` is the dry run's `previewCheckPlan`, `planFor(action)` the one
 * for an action's own difficulty (default: `plan`) and `actorName` the character's.
 */
export function previewStartModel({
  dryRun,
  stepTerms,
  multi,
  labels,
  counterLabels,
  names,
  plan,
  planFor = () => plan,
  actorName = '',
  localize,
}) {
  const running = dryRun.phase === 'running';
  const actions = previewCards({
    stepTerms,
    state: running ? dryRun.state : null,
    actor: dryRun.actor,
    actorName,
    labels,
    counterLabels,
    planFor,
    names,
    terms: dryRun.terms,
    localize,
  });
  const ctx = { dryRun, multi, stepIndex: dryRun.stepIndex, counterLabels, actorName, localize };
  const noActionsKey = multi ? K.noActionsStep : K.noActionsRecipe;
  return {
    start: startOf(ctx),
    prerequisites: previewPrerequisites({ dryRun, localize }),
    checks: previewCheckControls({
      plan,
      others: rollingPlans({ stepTerms, planFor }),
      actor: dryRun.actor,
      actorName,
      localize,
      off: iterativeCheckOff(dryRun.terms.iterative?.check),
    }),
    cards: actions.cards,
    noActions: actions.allowed === 0 ? localize(noActionsKey) : '',
    fxKey: actions.fxKey,
    circumstance: circumstancePicker({ dryRun, localize }),
  };
}
