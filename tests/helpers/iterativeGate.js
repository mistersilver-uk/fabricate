/**
 * Arms a time gate on the current step of a started iterative run and leaves it `waitingTime`, as a
 * run begun while an iterative step still had a leading time requirement carries it. A new start
 * arms none, so a test of the gate's own refusals and resumption seats one through this.
 */
export async function armGate(world, seconds = 3600) {
  const run = world.manager.getActiveRun(world.actor, world.runId);
  const step = run.steps[run.currentStepIndex];
  const now = globalThis.game.time.worldTime;
  step.timeGate = { requiredSeconds: seconds, initiatedAt: now, availableAt: now + seconds };
  run.status = 'waitingTime';
  step.status = 'waitingTime';
  await world.manager.updateRun(world.actor, run, { expectedRevision: run.runRevision });
}
