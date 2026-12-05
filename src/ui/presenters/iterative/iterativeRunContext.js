/**
 * The read an iterative run's presentation starts from: which counters each step hides from this
 * viewer, and the run's context (its focus step and state, the viewer, vocabulary and names).
 */
import { iterativeStepsOf } from '../../../models/iterativeStepConfig.js';
import { iterativeCheckOff } from '../../../systems/iterative/checkLanding.js';
import { isTerminalRunStatus } from '../../../systems/runLifecycleState.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { hiddenCounterIds } from './iterativeCounters.js';
import { labelReader } from './iterativeLabels.js';
import { materialNames } from './iterativeMaterialStock.js';
import { readIterativeRun } from './iterativeRunRead.js';
import { consumedNames } from './iterativeStartParts.js';

const K = Object.freeze({
  noCheck: 'FABRICATE.App.Journal.Iterative.Card.NoCheck',
});

const NONE = new Set();
/** The hidden set of a record whose recipe no longer resolves: every counter. */
const EVERY = Object.freeze({ has: () => true });

/** The hidden ids each step's surfaces drop for this viewer, and the ones a GM sees marked. */
export function hidingOf({ gm, live, terms, recipe, views }) {
  const instances = live
    ? arrayOrEmpty(terms.recipe?.iterative?.counters)
    : arrayOrEmpty(recipe?.iterative?.counters);
  // A closed record whose recipe no longer resolves cannot say which counters were hidden.
  const unresolved = !live && !gm && !recipe;
  const of = (index, asGm) =>
    hiddenCounterIds({ instances, step: views[index]?.iterative, gm: asGm });
  return {
    unresolved,
    hiddenOf: (index) => (unresolved ? EVERY : of(index, gm)),
    markedOf: (index) => (gm ? of(index, false) : NONE),
  };
}

/** The routed check's name, or `''` while the check is off or it has none. */
function routedCheckName(system, off) {
  const name = off ? '' : system?.craftingCheck?.routed?.name;
  return typeof name === 'string' ? name.trim() : '';
}

export function contextOf(args) {
  const { run, model, actor, viewer, system, recipe, localize, checkLabel } = args;
  const live = !isTerminalRunStatus(model?.status);
  const read = readIterativeRun(run, { terminal: !live });
  if (!read) return null;
  const terms = run.termsSnapshot ?? {};
  const gm = viewer?.isGM === true;
  const checkOff = iterativeCheckOff(terms.iterative?.check);
  const recipeLike = live ? (terms.recipe ?? null) : recipe;
  const views = iterativeStepsOf(recipeLike);
  const hiding = hidingOf({ gm, live, terms, recipe, views });
  const vocabulary = live
    ? {
        counters: terms.iterative?.counters,
        actions: terms.iterative?.actions,
        statuses: terms.iterative?.statuses,
        circumstances: terms.iterative?.circumstances,
        everySession: terms.iterative?.everySession,
        actionAdjustments: terms.iterative?.actionAdjustments,
      }
    : (read.state?.labels ?? {});
  const mapResult =
    typeof args.mapResult === 'function' ? args.mapResult : (result) => ({ ...result });
  return {
    ...read,
    ...hiding,
    run,
    model,
    actor,
    system,
    terms,
    live,
    gm,
    redacted: model?.redacted === true,
    recipeLike,
    views,
    stepCount: arrayOrEmpty(run.steps).length,
    labelsOf: (index) => labelReader(vocabulary, hiding.hiddenOf(index)),
    namesOf: (index) => consumedNames(arrayOrEmpty(run.steps)[index]),
    localize,
    worldTime: Number(args.worldTime ?? 0),
    checkLabel: checkOff ? localize(K.noCheck) : checkLabel,
    checkName: routedCheckName(system, checkOff),
    mapResult,
    materialStock: args.materialStock ?? null,
    names: materialNames({ mapResult, currencyUnits: args.currencyUnits, localize }),
  };
}
