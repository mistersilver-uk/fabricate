/**
 * The deferred-entry notices — the whole of what `src/main.js` cannot be made to prove
 * about them. `src/main.js` statically imports CSS, so no test can import it; every existing guard
 * over it reads its SOURCE TEXT.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFERRED_CHUNK_LOAD_CONSOLE_MESSAGE,
  buildDeferredChunkFailureNotice,
  buildDeferredPartFailureNotice,
  buildStaleEntryNotice,
  createDeferredChunkFailureReporter,
  openDeferredApp,
  openDeferredAppRethrowing,
} from '../src/utils/deferredEntryNotice.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

/** A localizer that resolves nothing, so every builder falls back to its literal sentence. */
const noLocalizer = () => undefined;

/** A localizer over the keyed stand-in, so a notice reads back as its key and data. */
const keyedLocalizer = (key, data) => createKeyedI18n().format(key, data);

const STALE_KEY = 'FABRICATE.Admin.Manager.LoadFailedStaleEntry';
const GENERIC_KEY = 'FABRICATE.Admin.Manager.LoadFailed';
const PART_KEY = 'FABRICATE.Update.DeferredPartStale';
const STALE_ENTRY_KEY = 'FABRICATE.Update.StaleEntryScript';
const STALE_VERSIONS = Object.freeze({ buildVersion: '1.9.3', installedVersion: '1.9.4' });

/** A reporter over recording stubs. */
function reporterHarness({ hasNotice, handle, canNotify, whenReady } = {}) {
  const logged = [];
  const notified = [];
  let nextId = 0;
  const report = createDeferredChunkFailureReporter({
    log: (...args) => {
      logged.push(args);
    },
    notify: (message, options) => {
      notified.push({ message, options });
      nextId += 1;
      // The handle is produced by an injected FUNCTION rather than passed as a value, so a
      // harness can ask for an `undefined` handle — the shape the View Lab's shim really
      // returns — which a plain option value cannot express: a destructuring default fires on
      // `undefined` and would silently hand back core's shape instead.
      return typeof handle === 'function' ? handle(nextId) : { id: nextId };
    },
    localize: keyedLocalizer,
    hasNotice,
    canNotify,
    whenReady,
  });
  return { report, logged, notified };
}

const CHUNK_FAILURE = new TypeError(
  'Failed to fetch dynamically imported module: https://host/modules/fabricate/chunks/SvelteCraftingSystemManagerApp.svelte-B57jCpyM.js'
);

test('every engine’s dynamic-import failure text produces the reload notice', () => {
  // The three real texts, one per engine.
  const engineTexts = [
    'Failed to fetch dynamically imported module: https://host/modules/fabricate/chunks/a.js',
    'error loading dynamically imported module: https://host/modules/fabricate/chunks/a.js',
    'Importing a module script failed.',
  ];
  for (const text of engineTexts) {
    const message = buildDeferredChunkFailureNotice(new TypeError(text), keyedLocalizer);
    assert.equal(message, localized(STALE_KEY), `${text} should be reported as reload-recoverable`);
  }
});

test('a rejection with no recognised text produces the generic notice, which claims no cause', () => {
  const generic = buildDeferredChunkFailureNotice(
    new Error('Cannot read properties of null'),
    keyedLocalizer
  );
  // THE COPY MUST NOT INVENT A CAUSE: this branch takes the generic key, never the stale-entry one
  // that tells the user to reload.
  assert.equal(generic, localized(GENERIC_KEY));
  assert.notEqual(generic, localized(STALE_KEY));
});

test('a non-Error rejection cannot re-break the fix, and takes the generic branch', () => {
  // Reading `.message` off `null`/`undefined` THROWS, and a throw inside the `catch` handler that
  // reports the failure would reproduce the original dead-button defect on the recovery path.
  const generic = buildDeferredChunkFailureNotice(new Error('unrelated'), keyedLocalizer);
  const shapes = [
    null,
    undefined,
    'Failed to fetch dynamically imported module: chunks/a.js',
    { name: 'TypeError' },
    { message: 42 },
    0,
  ];
  for (const shape of shapes) {
    assert.equal(
      buildDeferredChunkFailureNotice(shape, keyedLocalizer),
      generic,
      `${JSON.stringify(shape)} must return the generic notice without throwing`
    );
  }
});

test('a localized key wins, and a missing, key-echoing or throwing localizer falls back', () => {
  assert.equal(
    buildDeferredChunkFailureNotice(CHUNK_FAILURE, () => 'Localizzato'),
    'Localizzato'
  );

  // The four literal fallbacks, pinned by structure: each is its own sentence.
  const fallbacks = {
    managerStale: buildDeferredChunkFailureNotice(CHUNK_FAILURE, noLocalizer),
    managerGeneric: buildDeferredChunkFailureNotice(new Error('unrelated'), noLocalizer),
    part: buildDeferredPartFailureNotice(CHUNK_FAILURE, noLocalizer),
    staleEntry: buildStaleEntryNotice(STALE_VERSIONS, noLocalizer),
  };
  assert.equal(new Set(Object.values(fallbacks)).size, 4, 'the four fallbacks are pairwise distinct');
  assert.notEqual(fallbacks.managerStale, STALE_KEY, 'a fallback is a literal sentence, never a key');
  assert.ok(fallbacks.staleEntry.includes('1.9.3'), 'the stale-entry fallback carries the build');
  assert.ok(fallbacks.staleEntry.includes('1.9.4'), 'and the installed version');

  // `Localization#localize` returns the KEY when the key is missing, which would otherwise
  // render a dotted path to the user; and a localizer that throws must not escape a `catch`.
  const echo = () => STALE_KEY;
  const throwing = () => {
    throw new Error('i18n unavailable');
  };
  assert.equal(buildDeferredChunkFailureNotice(CHUNK_FAILURE, echo), fallbacks.managerStale);
  assert.equal(buildDeferredChunkFailureNotice(CHUNK_FAILURE, throwing), fallbacks.managerStale);
  assert.equal(
    buildDeferredPartFailureNotice(CHUNK_FAILURE, () => PART_KEY),
    fallbacks.part
  );
  assert.equal(buildDeferredPartFailureNotice(CHUNK_FAILURE, throwing), fallbacks.part);
  assert.equal(
    buildStaleEntryNotice(STALE_VERSIONS, () => STALE_ENTRY_KEY),
    fallbacks.staleEntry
  );
  assert.equal(buildStaleEntryNotice(STALE_VERSIONS, throwing), fallbacks.staleEntry);
});

test('the stale-build notice fires for a real difference only', () => {
  const differing = buildStaleEntryNotice(
    { buildVersion: '1.9.3', installedVersion: '1.9.4' },
    keyedLocalizer
  );
  assert.equal(
    differing,
    localized(STALE_ENTRY_KEY, { buildVersion: '1.9.3', installedVersion: '1.9.4' })
  );

  assert.equal(
    buildStaleEntryNotice({ buildVersion: '1.9.4', installedVersion: '1.9.4' }, noLocalizer),
    '',
    'matching versions report nothing'
  );
  // An ABSENT side is the normal case wherever the build-time define is absent (the View Lab is
  // served from a config that declares no `define`; `node --test` has no build at all), so it
  // must no-op rather than warn on every capture frame and every dev session.
  const absent = [
    undefined,
    {},
    { buildVersion: '1.9.3' },
    { installedVersion: '1.9.4' },
    { buildVersion: '', installedVersion: '1.9.4' },
    { buildVersion: '\t', installedVersion: '1.9.4' },
    { buildVersion: 193, installedVersion: '1.9.4' },
  ];
  for (const versions of absent) {
    assert.equal(
      buildStaleEntryNotice(versions, noLocalizer),
      '',
      `${JSON.stringify(versions)} must report nothing`
    );
  }
});

test('the stale-build notice passes both versions to the localizer as format data', () => {
  const calls = [];
  const message = buildStaleEntryNotice(
    { buildVersion: '1.9.3', installedVersion: '1.9.4' },
    (key, data) => {
      calls.push({ key, data });
      return 'localized';
    }
  );
  assert.equal(message, 'localized');
  assert.deepEqual(calls, [
    {
      key: STALE_ENTRY_KEY,
      data: { buildVersion: '1.9.3', installedVersion: '1.9.4' },
    },
  ]);
});

test('a reported failure writes exactly one console line and one un-mirrored notice', () => {
  const { report, logged, notified } = reporterHarness({ hasNotice: () => false });
  report(CHUNK_FAILURE);

  assert.equal(logged.length, 1, 'exactly one console write per failure');
  assert.equal(logged[0][0], CHUNK_FAILURE, 'the console carries the underlying error');
  // THE SEAM TAKES THE ERROR ALONE, and that shape is load-bearing rather than tidy: it leaves the
  // console line's own text referenced by the console CALL and by nothing else, which is what lets
  // `tests/release-build.test.js` find that call in the built bundle and pin its LEVEL.
  assert.equal(logged[0].length, 1, 'the console seam receives the error and nothing else');
  assert.ok(
    DEFERRED_CHUNK_LOAD_CONSOLE_MESSAGE.length > 0,
    'and the exported literal is non-empty, or the bundle assertion over it is vacuous'
  );

  assert.equal(notified.length, 1);
  assert.deepEqual(
    notified[0].options,
    { console: false },
    'core mirrors a notification to the console from its own queue drain, so the notice must opt out'
  );
  assert.equal(notified[0].message, localized(STALE_KEY));
});

test('a second failure while the notice is still live logs but does not re-notify', () => {
  let live = true;
  const { report, logged, notified } = reporterHarness({ hasNotice: () => live });

  report(CHUNK_FAILURE);
  report(CHUNK_FAILURE);
  assert.equal(logged.length, 2, 'the console carries each failure');
  assert.equal(notified.length, 1, 'the user is not notified again over a visible notice');

  // Once it has drained — a non-permanent notice lasts five seconds — a further failure must notify
  // again.
  live = false;
  report(CHUNK_FAILURE);
  assert.equal(logged.length, 3);
  assert.equal(notified.length, 2, 'a failure after the notice is gone raises a fresh one');
});

test('a hasNotice-less, id-less or throwing probe never throws and always notifies', () => {
  const withoutProbe = reporterHarness();
  withoutProbe.report(CHUNK_FAILURE);
  withoutProbe.report(CHUNK_FAILURE);
  assert.equal(withoutProbe.notified.length, 2, 'no probe means no suppression');

  // The View Lab's shim returns `undefined` from `warn`/`error`, and `Notifications#has` THROWS on
  // that — and on any handle without `id > 0` — so the probe must never be reached with one.
  const idless = reporterHarness({ hasNotice: () => true, handle: () => undefined });
  const nullHandle = reporterHarness({ hasNotice: () => true, handle: () => null });
  const zeroId = reporterHarness({ hasNotice: () => true, handle: () => ({ id: 0 }) });
  for (const harness of [idless, nullHandle, zeroId]) {
    harness.report(CHUNK_FAILURE);
    harness.report(CHUNK_FAILURE);
    assert.equal(harness.notified.length, 2, 'an unusable handle must not suppress the notice');
  }

  const throwing = reporterHarness({
    hasNotice: () => {
      throw new Error('Notifications#has refused the handle');
    },
  });
  throwing.report(CHUNK_FAILURE);
  throwing.report(CHUNK_FAILURE);
  assert.equal(throwing.notified.length, 2, 'a throwing probe degrades to notifying');
});

const PART = Object.freeze({ buildNotice: buildDeferredPartFailureNotice, once: true });

test('the deferred-part notice names no window, and a localized key wins', () => {
  const neutral = buildDeferredPartFailureNotice(CHUNK_FAILURE, keyedLocalizer);
  assert.equal(neutral, localized(PART_KEY));
  assert.notEqual(neutral, localized(STALE_KEY));
  const keys = [];
  const viaStub = buildDeferredPartFailureNotice(CHUNK_FAILURE, (key) => {
    keys.push(key);
    return 'Localizzato';
  });
  assert.equal(viaStub, 'Localizzato');
  assert.deepEqual(keys, [PART_KEY]);
});

test('each call raises its own builder’s notice, one notice at a time across both', () => {
  let live = false;
  const { report, notified } = reporterHarness({ hasNotice: () => live });
  report(CHUNK_FAILURE, PART);
  assert.equal(notified[0].message, localized(PART_KEY));
  live = true;
  report(CHUNK_FAILURE);
  assert.equal(notified.length, 1, 'no manager notice over a live deferred-part notice');
  live = false;
  report(CHUNK_FAILURE);
  assert.equal(notified[1].message, localized(STALE_KEY));
  assert.deepEqual(
    notified.map(({ options }) => options),
    [{ console: false }, { console: false }]
  );
});

test('a once builder raises one notice per reporter, while the default keeps re-notifying', () => {
  const { report, logged, notified } = reporterHarness({ hasNotice: () => false });
  report(CHUNK_FAILURE, PART);
  report(CHUNK_FAILURE, PART);
  assert.equal(logged.length, 2, 'the console carries each failure');
  assert.equal(notified.length, 1, 'the deferred-part notice is raised once');
  report(CHUNK_FAILURE);
  report(CHUNK_FAILURE);
  assert.equal(notified.length, 3);
});

test('a once builder suppressed by a live notice is not spent', () => {
  let live = true;
  const { report, notified } = reporterHarness({ hasNotice: () => live });
  report(CHUNK_FAILURE);
  report(CHUNK_FAILURE, PART);
  live = false;
  report(CHUNK_FAILURE, PART);
  assert.equal(notified.length, 2);
  assert.equal(notified[1].message, localized(PART_KEY));
});

test('a failure before notices can be raised waits for one ready flush, which raises the latest', () => {
  let ready = false;
  const flushes = [];
  const { report, logged, notified } = reporterHarness({
    hasNotice: () => false,
    canNotify: () => ready,
    whenReady: (flush) => {
      flushes.push(flush);
    },
  });
  report(CHUNK_FAILURE);
  report(CHUNK_FAILURE, PART);
  assert.equal(logged.length, 2, 'the console line is written at once');
  assert.equal(notified.length, 0);
  assert.equal(flushes.length, 1, 'one flush is scheduled');
  ready = true;
  flushes[0]();
  assert.equal(notified.length, 1);
  assert.equal(notified[0].message, localized(PART_KEY));
  flushes[0]();
  assert.equal(notified.length, 1, 'a flush raises a waiting notice once');
});

test('a report once notices can be raised supersedes the waiting one', () => {
  let ready = false;
  const flushes = [];
  const { report, notified } = reporterHarness({
    hasNotice: () => false,
    canNotify: () => ready,
    whenReady: (flush) => {
      flushes.push(flush);
    },
  });
  report(CHUNK_FAILURE, PART);
  ready = true;
  report(CHUNK_FAILURE);
  flushes[0]();
  assert.equal(notified.length, 1);
  assert.equal(notified[0].message, localized(STALE_KEY));
});

test('openDeferredApp reports and resolves; openDeferredAppRethrowing reports and rejects', async () => {
  const shown = { app: 'crafting system manager' };
  const failing = () => Promise.reject(CHUNK_FAILURE);

  const swallowing = reporterHarness({ hasNotice: () => false });
  assert.equal(
    await openDeferredApp(() => Promise.resolve(shown), swallowing.report),
    shown,
    'a successful open returns the app’s own result'
  );
  assert.equal(swallowing.notified.length, 0, 'and reports nothing');
  // Nothing awaits the header button's handler, so a rethrow here would be an unhandled
  // rejection.
  assert.equal(await openDeferredApp(failing, swallowing.report), undefined);
  assert.equal(swallowing.notified.length, 1);

  const rethrowing = reporterHarness({ hasNotice: () => false });
  assert.equal(
    await openDeferredAppRethrowing(() => Promise.resolve(shown), rethrowing.report),
    shown
  );
  // The public API must keep returning a promise that rejects with the ORIGINAL error, so a
  // macro author's `await` still sees the failure rather than a resolved `undefined`.
  await assert.rejects(
    () => openDeferredAppRethrowing(failing, rethrowing.report),
    (error) => error === CHUNK_FAILURE
  );
  assert.equal(rethrowing.notified.length, 1, 'and it reports before rethrowing');
  assert.equal(rethrowing.logged.length, 1);
});
