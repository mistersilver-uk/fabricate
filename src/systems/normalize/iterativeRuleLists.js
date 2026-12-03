/** The Counter Rules an action, a step or an attempt reads, each source list read once. */
import { arrayOrEmpty } from '../../utils/scalars.js';

const availabilityRules = (action) => arrayOrEmpty(action?.availability?.rules);
const effectRules = (action) =>
  arrayOrEmpty(action?.effects).flatMap((entry) => arrayOrEmpty(entry?.when?.rules));
const outcomeRules = (view, key) => arrayOrEmpty(view?.iterative?.[key]);
const routingRules = (view) =>
  arrayOrEmpty(view?.resultGroups).flatMap((group) =>
    arrayOrEmpty(group?.producedWhen).flatMap((line) => arrayOrEmpty(line?.rules))
  );

/** An action's availability rules, then its effect `when` rules. */
export const actionCounterRules = (action) => [
  ...availabilityRules(action),
  ...effectRules(action),
];

/** The rules preflight judges, first hit first: availability, success, failure, effect `when`, routing lines. */
export const attemptCounterRules = (action, view) => [
  ...availabilityRules(action),
  ...outcomeRules(view, 'success'),
  ...outcomeRules(view, 'failure'),
  ...effectRules(action),
  ...routingRules(view),
];

/** An `IterativeStepView`'s success, failure, then routing-line rules. */
export const stepCounterRules = (view) => attemptCounterRules(null, view);
