/**
 * The described step's results in authored order: each group a success line routes to, "Step N
 * starts" on a step with a later one, then what failure leaves. While the step is worked, the route
 * the rules select now is the reached one; once it has ended, none is.
 */
import { selectProducedGroup } from '../../../systems/iterative/routing.js';
import { stateFacts } from '../../../systems/iterative/stepTerms.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { ruleText } from './iterativeRuleText.js';

const K = Object.freeze({
  nextStep: 'FABRICATE.App.Journal.Iterative.Route.NextStep',
  nothing: 'FABRICATE.App.Journal.Iterative.Route.Nothing',
  onSuccessWhen: 'FABRICATE.App.Journal.Iterative.Route.OnSuccessWhen',
  onSuccess: 'FABRICATE.App.Journal.Iterative.Route.OnSuccess',
  onFailure: 'FABRICATE.App.Journal.Iterative.Route.OnFailure',
  now: 'FABRICATE.App.Journal.Iterative.Route.Now',
});

export const NEXT_STEP_ROUTE = 'iterative-next-step';
export const NOTHING_ROUTE = 'iterative-nothing';

const successLine = (group) =>
  arrayOrEmpty(group?.producedWhen).find((line) => line?.end === 'success');

/** A group's yields: its results, each named through the run's own result mapper. */
const yieldsOf = (group, mapResult) =>
  arrayOrEmpty(group?.results).map((result, index) => ({
    id: `${group.id}-${index}`,
    ...mapResult(result),
  }));

function successRoute(group, { labels, localize, mapResult }) {
  // A band states the line's first rule; an empty line, or one on a hidden counter, has none.
  const [first] = arrayOrEmpty(successLine(group)?.rules);
  const band = (first && ruleText(first, labels, localize)) || '';
  const rule = band ? first : null;
  return {
    id: group.id,
    name: group.name ?? '',
    band,
    fail: false,
    rule: rule ? { counterId: rule.counterId ?? null, op: rule.op, value: rule.value } : null,
    title: band ? localize(K.onSuccessWhen, { rule: band }) : localize(K.onSuccess),
    yields: yieldsOf(group, mapResult),
  };
}

function failureRoute(groups, facts, { localize, mapResult }) {
  const group = selectProducedGroup(groups, 'failure', facts);
  return {
    id: group?.id ?? NOTHING_ROUTE,
    name: group?.name ?? localize(K.nothing),
    band: '',
    fail: true,
    rule: null,
    title: localize(K.onFailure),
    yields: group ? yieldsOf(group, mapResult) : [],
  };
}

/** The route the rules would select if the step ended in success now. */
function reachedRoute(groups, facts, nextStep) {
  const group = selectProducedGroup(groups, 'success', facts);
  if (group) return group.id;
  return nextStep ? NEXT_STEP_ROUTE : null;
}

/**
 * `{ rows, reachedId }` for the described step's raw `groups`, or `null` where routes are not
 * shown. `nextIndex` is the later step's index, `null` on the final step, and `ended` leaves no
 * route reached; the reached route's title says what it would give now.
 */
export function routeViews({ groups, state, nextIndex, ended, labels, localize, mapResult }) {
  const facts = stateFacts(state);
  const routed = arrayOrEmpty(groups).filter(successLine);
  const rows = routed.map((group) => successRoute(group, { labels, localize, mapResult }));
  if (nextIndex !== null) {
    rows.push({
      id: NEXT_STEP_ROUTE,
      name: localize(K.nextStep, { index: nextIndex + 1 }),
      band: '',
      fail: false,
      rule: null,
      title: localize(K.onSuccess),
      yields: [],
    });
  }
  rows.push(failureRoute(groups, facts, { localize, mapResult }));
  const reachedId = ended ? null : reachedRoute(groups, facts, nextIndex !== null);
  for (const route of rows) {
    if (!route.fail && route.id === reachedId)
      route.title = localize(K.now, { title: route.title });
  }
  return { rows, reachedId };
}

/** `OutcomeLadder` rows over `routeViews`' rows; `yieldOf(item)` draws one yield. */
export function routeLadderRows(routes, yieldOf) {
  return (routes?.rows ?? []).map((route) => ({
    id: route.id,
    name: route.name,
    band: route.band,
    fail: route.fail,
    props: { title: route.title },
    yields: (route.yields ?? []).map(yieldOf),
  }));
}
