/**
 * The row drives' shared failure codes, state waits and fact checks, and the once-only setup a
 * row's world is made by, for every module that drives matrix rows.
 */

/** Stable conditions a row's drive throws, so a caller can tell them apart without the wording. */
export const PARITY_ROW_CODES = Object.freeze({
  STATE_MISSING: 'PARITY_ROW_STATE_MISSING',
  PICK_NOT_LANDED: 'PARITY_ROW_PICK_NOT_LANDED',
  VALIDATION_BLOCKED: 'PARITY_ROW_VALIDATION_BLOCKED',
  RESULT_NOT_FAILURE: 'PARITY_ROW_RESULT_NOT_FAILURE',
  DELETE_USES_UNUSED: 'PARITY_ROW_DELETE_USES_UNUSED',
  DELETE_USES_EMPTY: 'PARITY_ROW_DELETE_USES_EMPTY',
  DELETE_USES_MISMATCH: 'PARITY_ROW_DELETE_USES_MISMATCH',
  ASSERTION_FALSE: 'PARITY_ROW_ASSERTION_FALSE',
});

/** Wait for the selector that makes a row the state it is named for, or throw. */
export async function expectState(page, selector, what) {
  await page
    .locator(selector)
    .first()
    .waitFor({ state: 'attached', timeout: 10_000 })
    .catch(() => {
      throw Object.assign(new Error(`the row never showed ${what} (${selector})`), {
        code: PARITY_ROW_CODES.STATE_MISSING,
        selector,
      });
    });
}

/** Throw unless every `checks` entry is true; answers the note recording what was asserted. */
export function expectFacts(facts, checks, what) {
  const failed = Object.entries(checks)
    .filter(([, holds]) => holds !== true)
    .map(([name]) => name);
  if (failed.length > 0) {
    throw Object.assign(
      new Error(`${what}: ${failed.join(', ')} did not hold (${JSON.stringify(facts)})`),
      { code: PARITY_ROW_CODES.ASSERTION_FALSE, failed, facts }
    );
  }
  return `Asserted, ${what}: ${Object.keys(checks).join('; ')}.`;
}

/** In-page: the selectors of `selectors` that match anything. */
function matching(selectors) {
  return selectors.filter((selector) => document.querySelector(selector) !== null);
}

/**
 * Assert that nothing matches any of `absent`, once `settled` shows the screen has drawn what it is
 * named for: an absence read before the screen settles would pass on a screen still loading.
 */
export async function expectSettledAbsence(page, { settled, absent, what }) {
  await expectState(page, settled, what);
  const found = await page.evaluate(matching, absent);
  return expectFacts(
    { found },
    Object.fromEntries(
      absent.map((selector) => [`nothing matches ${selector}`, !found.includes(selector)])
    ),
    what
  );
}

/** How long a world several rows share may take to make before it is failed for good. */
export const WORLD_BUDGET_MS = 300_000;

/**
 * `error`, marked as a failure that left nothing behind: the world it failed may be made again.
 * Only a maker that fails before its first write marks one so.
 */
export function leftNothing(error) {
  return Object.assign(error instanceof Error ? error : new Error(String(error)), {
    leftNothing: true,
  });
}

/**
 * The world `make` builds, made once per capture and kept as `c[key]`, within `c.worldBudgetMs`
 * (`WORLD_BUDGET_MS` by default). A world that took longer, never settled, or failed after it
 * began writing is failed for good: every later call rejects at once, naming the first cause, and
 * it is never made again over what the failed attempt left. A timed-out make carries its work as
 * `straggler`, so the walk waits for it before the next row. Only a failure marked `leftNothing`
 * is forgotten, so the next row that needs the world makes it again.
 */
export function once(c, key, make) {
  const failed = c.failedWorlds?.[key];
  if (failed) {
    return Promise.reject(
      Object.assign(new Error(`${key} failed earlier and is not made again: ${failed}`), {
        failedWorld: key,
        firstCause: failed,
      })
    );
  }
  if (!c[key]) {
    const ms = c.worldBudgetMs ?? WORLD_BUDGET_MS;
    const work = Promise.resolve().then(make);
    let timer;
    const expiry = new Promise((_resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            Object.assign(new Error(`${key} took over ${ms}ms to make`), {
              timedOutWorld: key,
              straggler: work.catch(() => {}),
            })
          ),
        ms
      );
    });
    const made = Promise.race([work, expiry]).finally(() => clearTimeout(timer));
    c[key] = made;
    made.catch((error) => {
      if (c[key] !== made) return;
      delete c[key];
      if (!error?.leftNothing) (c.failedWorlds ??= {})[key] = error?.message ?? String(error);
    });
  }
  return c[key];
}
