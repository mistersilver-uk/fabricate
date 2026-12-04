/**
 * The crafting recipe body's Workpiece kicker: "In progress: Step 2, Draw out the edge" on a
 * multi-step recipe, else the step's own name; an unnamed single step is "In progress" alone,
 * since there is no other step to number it against. Pure: `localize` is injected.
 */
const K = Object.freeze({
  inProgress: 'FABRICATE.App.Crafting.Iterative.InProgress',
  inProgressBare: 'FABRICATE.App.Crafting.Iterative.InProgressBare',
  stepNamed: 'FABRICATE.App.Crafting.Iterative.StepNamed',
  stepNumbered: 'FABRICATE.App.Crafting.Iterative.StepNumbered',
});

/** The kicker of `workpiece`, or `''` when there is none. */
export function workpieceKicker(workpiece, localize) {
  if (!workpiece) return '';
  const index = workpiece.stepIndex + 1;
  const multiStep = workpiece.stepCount > 1;
  if (!workpiece.stepName && !multiStep) return localize(K.inProgressBare);
  let step = workpiece.stepName;
  if (!step) step = localize(K.stepNumbered, { index });
  else if (multiStep) step = localize(K.stepNamed, { index, name: workpiece.stepName });
  return localize(K.inProgress, { step });
}
