/**
 * The Downtime route's navigation guard: the `onBeforeNavigate` handler a mount registered, the
 * answer it is giving, and the breadcrumb presses it guards. The route-chrome channel decides which
 * mount is live and passes that test in as `isLive`.
 */

/** Logged when a guard throws or rejects. */
const GUARD_FAILURE = 'Fabricate | Downtime navigation guard failed:';
/** Logged when a crumb's action throws. */
const CRUMB_FAILURE = 'Fabricate | Downtime breadcrumb action failed:';

/** A guard's promised answer, read as `confirm` reads a synchronous one. */
function settleAnswer(result, reportGuardFailure) {
  return Promise.resolve(result).then(
    (value) => value !== false,
    (error) => {
      // A rejection allows the navigation, as a throw does.
      reportGuardFailure(error);
      return true;
    }
  );
}

/** Run one crumb's action, containing a throw. */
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
  // True while the handler is being called. `pending` is set only after it returns.
  let asking = false;
  // True while an allowed crumb's action runs. A tab move it makes is part of the same press.
  let runningCrumb = false;
  // The press waiting on the guard's answer. A second press while it waits joins it.
  let pendingPress = null;

  function reportGuardFailure(error) {
    reportError(GUARD_FAILURE, error);
  }

  // Answers `undefined` when there is nothing to ask, so a caller can go on without waiting.
  // Only an explicit `false` refuses. A throwing guard allows the navigation and is reported.
  // A navigation asked while an answer is pending shares that answer.
  function confirm(reason) {
    if (runningCrumb && reason === 'tab') return;
    if (!handler) return;
    if (pending) return pending;
    let result;
    asking = true;
    try {
      result = handler(Object.freeze({ reason }));
    } catch (error) {
      reportGuardFailure(error);
      return;
    } finally {
      asking = false;
    }
    if (!result || typeof result.then !== 'function') return result !== false;
    const settled = settleAnswer(result, reportGuardFailure);
    pending = settled;
    void settled.finally(() => {
      if (pending === settled) pending = null;
    });
    return settled;
  }

  // The crumb runs only if the guard allowed it, its mount is still live, and its mount's chrome
  // still holds it.
  function runCrumb(crumb, context, getChrome, allowed) {
    if (allowed === false || !isLive(context)) return false;
    if (!getChrome()?.breadcrumbs?.includes(crumb)) return false;
    runningCrumb = true;
    try {
      return invokeCrumb(crumb, reportError);
    } finally {
      runningCrumb = false;
    }
  }

  return Object.freeze({
    confirm,

    /** Replace the handler; returns an unsubscribe that removes only this one. */
    register(next) {
      handler = next;
      let subscribed = true;
      return () => {
        if (!subscribed) return;
        subscribed = false;
        if (handler === next) handler = null;
      };
    },

    /** Forget the handler and any pending answer, for the next mount. */
    reset() {
      handler = null;
      pending = null;
      pendingPress = null;
    },

    /** Whether the guard is being asked or its answer is pending. */
    get busy() {
      return asking || pending !== null;
    },

    /** Press one crumb of the live chrome, asking the guard with reason `'crumb'` first. */
    pressCrumb(crumb, context, getChrome) {
      if (pendingPress) return pendingPress;
      if (!context || typeof crumb?.onSelect !== 'function') return false;
      if (!getChrome()?.breadcrumbs?.includes(crumb)) return false;
      const answer = confirm('crumb');
      if (!answer || typeof answer.then !== 'function') {
        return runCrumb(crumb, context, getChrome, answer);
      }
      const press = answer.then((allowed) => {
        if (pendingPress === press) pendingPress = null;
        return runCrumb(crumb, context, getChrome, allowed);
      });
      pendingPress = press;
      return press;
    },
  });
}
