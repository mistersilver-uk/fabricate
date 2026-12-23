/** The Tool Studio enabled-toggle wait must say what it saw when it times out. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  overrideInheritedToolSection,
  releaseToolLibraryPagerHold,
} from '../scripts/foundry-smoke/pageOps/toolStudio.mjs';
import { TOOL_STUDIO_REFUSAL_CODES } from '../scripts/foundry-smoke/pageOps/toolStudioCodes.mjs';
import { waitForToolEnabledState } from '../scripts/foundry-smoke/scenarios/d0-tools-pointer-targets.mjs';

/** A page whose in-page reader returns the observation and whose cleanup is recorded. */
function fakePage({ observation, waitError }) {
  const reads = [];
  const cleanups = [];
  return {
    reads,
    cleanups,
    async waitForFunction() {
      if (waitError) throw waitError;
    },
    async evaluate(fn) {
      if (String(fn).includes('delete globalThis.__fabricateToolEnabledObservation')) {
        cleanups.push(fn);
        return undefined;
      }
      reads.push(fn);
      return observation;
    },
  };
}

test('a timed-out enabled wait carries the observation and its cause', async () => {
  const cause = new Error('page.waitForFunction: Timeout 10000ms exceeded.');
  const observation = { persisted: true, ariaPressed: 'false', rowCount: 1, mutationCalls: 1 };
  const page = fakePage({ observation, waitError: cause });
  await assert.rejects(
    () => waitForToolEnabledState(page, 'system-1', 'tool-1', true),
    (error) => {
      assert.equal(error.code, TOOL_STUDIO_REFUSAL_CODES.ENABLED_STATE_UNSETTLED);
      assert.equal(error.cause, cause);
      return true;
    }
  );
  assert.equal(page.reads.length, 1);
  assert.equal(page.cleanups.length, 1, 'the page global is deleted on failure');
});

test('a settled enabled wait resolves and still cleans up its observation', async () => {
  const page = fakePage({ observation: null });
  await waitForToolEnabledState(page, 'system-1', 'tool-1', false);
  assert.equal(page.reads.length, 0);
  assert.equal(page.cleanups.length, 1);
});

test('the pager hold is released, and its collapse awaited, before the toggle is pressed', async () => {
  const calls = [];
  const page = {
    async evaluate(fn) {
      calls.push(['evaluate', String(fn)]);
    },
    async waitForFunction(fn, arg, options) {
      calls.push(['waitForFunction', String(fn), arg, options]);
    },
  };
  await releaseToolLibraryPagerHold(page);
  assert.deepEqual(
    calls.map(([name]) => name),
    ['evaluate', 'waitForFunction']
  );
  assert.match(calls[0][1], /slot\.contains\(active\)/);
  assert.match(calls[0][1], /active\.blur\(\)/);
  assert.match(calls[1][1], /\.fabricate-pagination[\s\S]*length === 0/);
  assert.equal(calls[1][3].timeout, 5000);
});

test('the walk releases the pager hold before the first enabled-toggle press', () => {
  const walk = readFileSync('scripts/foundry-smoke/scenarios/d0-tools-pointer-targets.mjs', 'utf8');
  const release = walk.indexOf('await releaseToolLibraryPagerHold(page);');
  const replaced = walk.indexOf('replaceToolStudioTools(page, systemId, parityTools);');
  const firstPress = walk.indexOf('enabledToggle.click()');
  assert.ok(replaced !== -1 && release > replaced, 'the release follows the parity replace');
  assert.ok(firstPress > release, 'the release precedes the first enabled-toggle press');
});

/** An editor whose locators record what is asked of them, with one card in a given state. */
function fakeEditor({ count = 1, state }) {
  const log = [];
  return {
    log,
    locator: (selector) => ({
      count: async () => count,
      async getAttribute(name) {
        log.push(['getAttribute', selector, name]);
        return state;
      },
      async click() {
        log.push(['click', selector]);
      },
      async waitFor(options) {
        log.push(['waitFor', selector, options.state]);
      },
    }),
  };
}

test('an inheriting Tool section is overridden by its switch and awaited', async () => {
  const editor = fakeEditor({ state: 'inheriting' });
  await overrideInheritedToolSection(editor, 'onBreak');
  assert.deepEqual(
    editor.log.map(([action, selector]) => [action, selector]),
    [
      ['getAttribute', '[data-tool-rule-card="onBreak"][data-tool-rule-state]'],
      ['click', '[data-scoped-inherit-toggle="onBreak"]'],
      ['waitFor', '[data-tool-rule-card="onBreak"][data-tool-rule-state="overridden"]'],
    ]
  );
});

test('an overridden or local Tool section is left alone', async () => {
  for (const state of ['overridden', 'local']) {
    const editor = fakeEditor({ state });
    await overrideInheritedToolSection(editor, 'breakage');
    assert.equal(editor.log.filter(([action]) => action === 'click').length, 0, state);
  }
});

test('a Tool section that does not state exactly one inheritance state is an error', async () => {
  await assert.rejects(
    () => overrideInheritedToolSection(fakeEditor({ count: 0, state: null }), 'bonus'),
    { code: TOOL_STUDIO_REFUSAL_CODES.SECTION_STATE_AMBIGUOUS }
  );
});

test('the walk overrides the inherited sections it edits and settles the authority projection', () => {
  const walk = readFileSync('scripts/foundry-smoke/scenarios/d0-tools-pointer-targets.mjs', 'utf8');
  assert.match(
    walk,
    /overrideInheritedToolSection\(editor, 'breakage'\);\s*await overrideInheritedToolSection\(editor, 'onBreak'\);[\s\S]*?input\[name="tool-on-break"\]\[value="flagBroken"\]/
  );
  assert.match(
    walk,
    /overrideInheritedToolSection\(editor, 'prerequisites'\);\s*await overrideInheritedToolSection\(editor, 'bonus'\);\s*if \(\(await editor\.locator\('\[data-tool-prerequisite-row\]'\)/
  );
  assert.match(
    walk,
    /'tool-specific authority restore',[\s\S]*?waitForToolBreakageAuthority\(page, systemId, 'toolSpecific'\)/
  );
});
