/**
 * The Downtime route's navigation guard: the one `onBeforeNavigate` handler a mount registered, the
 * answer it is giving, and the crumb press it guards. LIVENESS is not decided here: the route-chrome
 * channel that owns this guard decides which mount is live and passes that test in as `isLive`.
 */

/**
 * The message Core logs when a guard fails. ONE constant: a synchronous throw and a rejected promise
 * are the same defect in two shapes, and a companion should not need to know which to find the line.
 */
const GUARD_FAILURE = 'Fabricate | Downtime navigation guard failed:';
const CRUMB_FAILURE = 'Fabricate | Downtime breadcrumb action failed:';

/** A guard's promised answer, read as `confirm` reads a synchronous one. */
function settleAnswer(result, reportGuardFailure) {
  return Promise.resolve(result).then(
    (value) => value !== false,
    (error) => {
      // A rejection is the same defect as a throw and gets the same ruling.
      reportGuardFailure(error);
      return true;
    }
  );
}

/** Run one crumb's action. Core invokes it, so Core contains it, as it does a header action. */
function invokeCrumb(crumb, reportError) {
  try {
    crumb.onSelect();
    return true;
  } catch (error) {
    reportError(CRUMB_FAILURE, error);
    return false;
  }
}

/**
 * Create one mount-scoped navigation guard.
 *
 * @param {object} options
 * @param {(context: object) => boolean} options.isLive Whether `context` is still the live mount.
 * @param {(...args: unknown[]) => void} options.reportError Sink for a throwing handler or crumb.
 * @returns {object} The guard.
 */
export function createNavigationGuard({ isLive, reportError }) {
  let handler = null;
  let pending = null;
  // Whether the guard is being asked RIGHT NOW: `pending` is still `null` through that window,
  // being assigned only after the handler returns.
  let asking = false;
  // True while an allowed crumb's own action runs, so a navigation it makes is not asked again.
  let runningCrumb = false;

  function reportGuardFailure(error) {
    reportError(GUARD_FAILURE, error);
  }

  function confirm(reason) {
    if (runningCrumb) return;
    // `undefined`, deliberately NOT `true`, when there is nothing to ask: it is what lets a caller
    // run its pre-channel path with no extra `await` or microtask.
    if (!handler) return;
    // RE-ENTRANCY. A second navigation can arrive while the guard's dialog is open. Calling the
    // handler again would stack a second dialog; refusing outright would be a dead click. So the
    // pending answer is SHARED — one GM decision resolves both — as `confirmDiscardDirtyToolsDraft`
    // already does for Core's own concurrent prompt.
    if (pending) return pending;
    let result;
    // `finally`, not a pair of assignments: a THROWING guard must release this too, or one defect
    // would leave `navigateToTab` refusing for the rest of the mount.
    asking = true;
    try {
      result = handler(Object.freeze({ reason }));
    } catch (error) {
      // A THROWN GUARD ALLOWS THE NAVIGATION, contained and reported. Reading a throw as a veto
      // would let one defect trap the GM in a Manager they cannot close; allowing degrades to the
      // behaviour that shipped before this seam existed.
      reportGuardFailure(error);
      return;
    } finally {
      asking = false;
    }
    // Only an explicit `false` vetoes — the same `=== false` reading every Core guard uses — so an
    // observing handler cannot trap the GM by forgetting to return.
    if (!result || typeof result.then !== 'function') return result !== false;
    const settled = settleAnswer(result, reportGuardFailure);
    pending = settled;
    settled.finally(() => {
      if (pending === settled) pending = null;
    });
    return settled;
  }

  function runCrumb(crumb, context, allowed) {
    if (allowed === false || !isLive(context)) return false;
    runningCrumb = true;
    try {
      return invokeCrumb(crumb, reportError);
    } finally {
      runningCrumb = false;
    }
  }

  return Object.freeze({
    confirm,

    /** Replace the handler; returns an unsubscribe that evicts only this one. */
    register(next) {
      handler = next;
      let subscribed = true;
      return () => {
        if (!subscribed) return;
        subscribed = false;
        if (handler === next) handler = null;
      };
    },

    // A navigation awaiting the old dialog keeps its promise; the VARIABLE must not survive, or
    // the next mount's first navigation would be answered by a prompt about a screen that is gone.
    reset() {
      handler = null;
      pending = null;
    },

    get busy() {
      return asking || pending !== null;
    },

    // Asked as `'crumb'` first, because a crumb leaves the screen on show. The mount must still be
    // live, and the crumb still in its chrome, when the answer arrives.
    pressCrumb(crumb, context, chrome) {
      if (!context || typeof crumb?.onSelect !== 'function') return false;
      if (!chrome?.breadcrumbs?.includes(crumb)) return false;
      const answer = confirm('crumb');
      if (answer && typeof answer.then === 'function') {
        return answer.then((allowed) => runCrumb(crumb, context, allowed));
      }
      return runCrumb(crumb, context, answer);
    },
  });
}
