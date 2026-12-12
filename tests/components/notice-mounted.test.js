/** The Notice's contract, pinned at the primitive rather than through a caller. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { createRawSnippet } from 'svelte';

import { assertClipped, recordEscapes, underSheet } from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const NOTICE_PATH = 'src/ui/svelte/components/Notice.svelte';
const noticeSource = readFileSync(resolve(repoRoot, NOTICE_PATH), 'utf8');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-notice-',
  compiledModules: [NOTICE_PATH],
  componentPath: NOTICE_PATH,
});

function flushRender() {
  return new Promise((done) => setTimeout(done, 0));
}

function noticeOf(target) {
  return target.querySelector('.fab-notice');
}

/** Authored classes, with Svelte's per-component scope hash removed. */
function authoredClasses(node) {
  return [...node.classList].filter((name) => !name.startsWith('svelte-'));
}

/** The source with every comment blanked. */
const declarationsOnly = noticeSource.replaceAll(/\/\*[\s\S]*?\*\//gu, '');

/** The declaration body of one rule in the component's scoped `<style>` block. */
function ruleBody(selector) {
  const start = declarationsOnly.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `the scoped style block declares \`${selector}\``);
  const open = declarationsOnly.indexOf('{', start);
  const close = declarationsOnly.indexOf('}', open);
  return declarationsOnly.slice(open + 1, close);
}

describe('Notice — the API the library states', () => {
  before(async () => {
    await harness.setup();
  });

  after(() => harness.teardown());

  it('announces a blocking notice as an alert, and every other one through a live region', async () => {
    const blocking = await harness.mount({ title: 'This recipe cannot be saved', blocking: true });
    assert.equal(noticeOf(blocking).getAttribute('role'), 'alert', 'blocking interrupts');
    assert.equal(
      noticeOf(blocking).getAttribute('aria-live'),
      null,
      'and does not also declare a politeness a live region would have to arbitrate'
    );
    harness.remount();

    const polite = await harness.mount({ title: '4 essences deleted' });
    assert.equal(
      noticeOf(polite).getAttribute('aria-live'),
      'polite',
      'a notice that appears without a focus change is still announced'
    );
    // `status`, not nothing: both shipped callers INSERT the notice together with its text,
    // and a bare `aria-live` on a node created in the same mutation as its content is not
    // announced — only its later updates are. A live-region ROLE is recognised on insertion,
    // and `status` is the polite one, so this keeps the announcement without claiming the
    // page the way `alert` does.
    assert.equal(
      noticeOf(polite).getAttribute('role'),
      'status',
      'through a live-region role that survives being created with its own content'
    );
    harness.remount();
  });

  it('resolves all five tones, and falls back to danger rather than rendering unstyled', async () => {
    for (const tone of ['danger', 'warning', 'info', 'success', 'accent']) {
      // A detail keeps the notice off its single-line modifier, so the tone class stands alone.
      const target = await harness.mount({
        tone,
        title: 'Something happened',
        detail: 'Then this',
      });
      assert.deepEqual(
        authoredClasses(noticeOf(target)),
        ['fab-notice', `is-${tone}`],
        `${tone} paints exactly one tone class`
      );
      assert.equal(noticeOf(target).getAttribute('data-notice-tone'), tone);
      harness.remount();
    }

    const unknown = await harness.mount({
      tone: 'chartreuse',
      title: 'Something happened',
      detail: 'Then this',
    });
    assert.deepEqual(
      authoredClasses(noticeOf(unknown)),
      ['fab-notice', 'is-danger'],
      'an unknown tone is the unmodified specimen, not an untinted box'
    );
    harness.remount();
  });

  it('renders the glyph, the title and the optional detail, in that order', async () => {
    const target = await harness.mount({
      tone: 'success',
      icon: 'fas fa-trash',
      title: '4 essences deleted',
      detail: '2 kept, still in use',
    });
    const notice = noticeOf(target);
    assert.ok(
      Boolean(notice.querySelector('i.fa-trash')),
      'a caller-supplied glyph wins over the per-tone default — two states can share one tone'
    );
    assert.equal(notice.querySelector('i').getAttribute('aria-hidden'), 'true');
    assert.equal(notice.querySelector('.fab-notice-title').textContent, '4 essences deleted');
    assert.equal(notice.querySelector('.fab-notice-detail').textContent, '2 kept, still in use');
    harness.remount();

    const titleOnly = await harness.mount({ tone: 'success', title: '4 essences deleted' });
    assert.ok(
      !noticeOf(titleOnly).querySelector('.fab-notice-detail'),
      'a notice with nothing to add renders no empty second line'
    );
    assert.ok(
      Boolean(noticeOf(titleOnly).querySelector('i.fa-circle-check')),
      'and falls back to the tone default when the caller supplies no glyph'
    );
    harness.remount();
  });

  it('centres a notice with no detail and no evidence on its controls, and only that one', async () => {
    const action = { label: 'Show problems', onClick: () => {} };
    const singleLine = (target) => noticeOf(target).classList.contains('is-single-line');
    assert.ok(singleLine(await harness.mount({ title: 'Blocked', action })));
    harness.remount();
    const dismissable = { dismissable: true, dismissLabel: 'Dismiss' };
    assert.ok(singleLine(await harness.mount({ title: 'Blocked', ...dismissable })));
    harness.remount();
    assert.ok(
      !singleLine(await harness.mount({ title: 'A title that may wrap' })),
      'a title-only notice with no control keeps the top alignment'
    );
    harness.remount();
    assert.ok(!singleLine(await harness.mount({ title: 'Blocked', detail: 'Fix it', action })));
    harness.remount();
    const evidence = createRawSnippet(() => ({ render: () => '<span>row</span>' }));
    assert.ok(!singleLine(await harness.mount({ title: 'Blocked', evidence, action })));
    harness.remount();
  });

  it('CLICKS the action and forwards the event to the caller handler', async () => {
    const received = [];
    const target = await harness.mount({
      title: 'This recipe cannot be saved',
      action: {
        label: 'Show both',
        onClick: (...args) => {
          received.push(args);
        },
      },
    });
    const button = target.querySelector('[data-notice-action]');
    assert.ok(Boolean(button), 'the action renders as one button');
    assert.equal(button.textContent.trim(), 'Show both', 'labelled by the caller, not by default');
    assert.equal(
      button.getAttribute('data-keyboard-focus'),
      'true',
      'so Foundry sees the focus and Space does not pause the game behind the window'
    );

    button.click();
    await flushRender();
    assert.equal(received.length, 1, 'the handler fired exactly once');
    assert.equal(received[0].length, 1, 'and was forwarded one argument');
    assert.equal(received[0][0]?.type, 'click', 'which is the click event');
    harness.remount();
  });

  it('calls onAction when the action has no onClick, and onClick alone when both are passed', async () => {
    const calls = [];
    const press = (name) => () => {
      calls.push(name);
    };
    const onAction = press('onAction');
    const label = 'Allow another attempt';
    const alone = await harness.mount({ title: 'Held', action: { label }, onAction });
    alone.querySelector('[data-notice-action]').click();
    await flushRender();
    assert.deepEqual(calls, ['onAction']);
    harness.remount();

    const onClick = press('onClick');
    const both = await harness.mount({ title: 'Held', action: { label, onClick }, onAction });
    both.querySelector('[data-notice-action]').click();
    await flushRender();
    assert.deepEqual(calls, ['onAction', 'onClick'], 'the nested handler wins');
    harness.remount();
  });

  it('calls onAction for an action whose onClick is no function, and throws nothing', async () => {
    const escaped = [];
    const stopRecording = recordEscapes((error) => {
      escaped.push(error);
    });
    for (const onClick of ['x', false, {}]) {
      const calls = [];
      const onAction = () => {
        calls.push('onAction');
      };
      const target = await harness.mount({
        title: 'Held',
        action: { label: 'Retry', onClick },
        onAction,
      });
      target.querySelector('[data-notice-action]').click();
      await flushRender();
      assert.deepEqual(calls, ['onAction'], `an onClick of ${JSON.stringify(onClick)}`);
      harness.remount();
    }
    stopRecording();
    assert.deepEqual(escaped, []);
  });

  for (const [what, props] of [
    ['an action with no label', { action: {}, onAction: () => {} }],
    ['an action whose label is empty', { action: { label: '' }, onAction: () => {} }],
    ['an action whose label is blank', { action: { label: ' ' }, onAction: () => {} }],
    ['an action whose label is an object', { action: { label: {} }, onAction: () => {} }],
    ['an action whose label is true', { action: { label: true }, onAction: () => {} }],
    ['a labelled action with neither handler', { action: { label: 'Review' } }],
    ['a labelled action whose onClick is a string', { action: { label: 'Review', onClick: 'x' } }],
    [
      'a labelled action with no function in onClick or onAction',
      { action: { label: 'Review', onClick: 'x' }, onAction: 'y' },
    ],
  ]) {
    it(`draws no button for ${what}`, async () => {
      const target = await harness.mount({ title: 'Held', ...props });
      assert.ok(Boolean(noticeOf(target)), 'the notice itself is drawn');
      assert.ok(!target.querySelector('button'), 'no nameless or inert control');
      harness.remount();
    });
  }

  /** A notice with an action, mounted under no Fabricate ancestor; answers its action button. */
  async function bareAction() {
    const target = await harness.mount({
      title: 'Held',
      action: { label: 'Allow another attempt' },
      onAction: () => {},
    });
    target.className = 'companion-sheet';
    const button = target.querySelector('[data-notice-action]');
    assert.ok(!button.closest('.fabricate, .fabricate-app, .fabricate-manager'), 'no app root');
    return button;
  }

  it('rings its focused action from its own stylesheet, over a host that rings button:focus', async () => {
    const core = 'button:focus { outline: 1px solid red; box-shadow: 0 0 5px red }';
    const theme = ':root[data-fabricate-theme] { --fab-accent: rgb(1, 2, 3); }';
    await underSheet(`${core} ${theme}`, async () => {
      const button = await bareAction();
      button.focus();
      assert.ok(document.activeElement === button, 'the action holds focus');
      const style = getComputedStyle(button);
      assert.equal(style.outlineStyle, 'solid');
      assert.equal(style.outlineWidth, '2px');
      assert.equal(style.outlineColor, 'rgb(1, 2, 3)', 'the accent, not the host ring');
      assert.equal(style.outlineOffset, '2px');
      assert.equal(style.boxShadow, 'none');
      harness.remount();
    });
  });

  it('keeps its own width, margin and shadow over a host that styles every button', async () => {
    const host = 'button { width: 100%; margin: 0 1px; box-shadow: 0 0 5px red }';
    await underSheet(host, async () => {
      const style = getComputedStyle(await bareAction());
      assert.equal(style.width, 'auto');
      assert.equal(style.marginRight, '0px');
      assert.equal(style.marginLeft, 'auto', 'the trailing-edge rule still out-ranks the reset');
      assert.equal(style.boxShadow, 'none');
      harness.remount();
    });
  });

  it('describes an action by its optional description, and only when one is given', async () => {
    const described = await harness.mount({
      title: 'This formula counts successes',
      action: { label: 'Convert', description: 'Copies the DCs.', onClick: () => {} },
    });
    const button = described.querySelector('[data-notice-action]');
    const id = button.getAttribute('aria-describedby');
    assert.ok(id, 'the button is described');
    assert.equal(described.querySelector(`#${id}`).textContent.trim(), 'Copies the DCs.');
    harness.remount();
    const plain = await harness.mount({
      title: 'x',
      action: { label: 'Review', onClick: () => {} },
    });
    assert.ok(!plain.querySelector('[data-notice-action]').hasAttribute('aria-describedby'));
    harness.remount();
  });

  it('clips that description from its own stylesheet, under no Fabricate ancestor', async () => {
    const target = await harness.mount({
      title: 'This formula counts successes',
      action: { label: 'Convert', description: 'Copies the DCs.', onClick: () => {} },
    });
    target.className = 'companion-sheet';
    const id = target.querySelector('[data-notice-action]').getAttribute('aria-describedby');
    const description = target.querySelector(`#${id}`);
    assert.ok(
      !description.closest('.fabricate, .fabricate-app, .fabricate-manager'),
      'no app root'
    );
    assert.ok(!description.classList.contains('visually-hidden'), 'not the module sheet utility');
    assertClipped(description, 'the action description');
    harness.remount();
  });

  it('CLICKS the dismiss control and the notice leaves the DOM, with no onDismiss to call', async () => {
    const target = await harness.mount({
      title: 'Unsaved changes',
      dismissable: true,
      dismissLabel: 'Dismiss this notice',
    });
    const dismiss = target.querySelector('[data-notice-dismiss]');
    assert.ok(Boolean(dismiss), 'the dismiss control renders when it is asked for');
    assert.equal(dismiss.getAttribute('aria-label'), 'Dismiss this notice');
    assert.equal(dismiss.getAttribute('data-keyboard-focus'), 'true');

    dismiss.click();
    await flushRender();
    assert.ok(!noticeOf(target), 'a dismissed notice is gone, not merely hidden');
    harness.remount();
  });

  it('emits neither control unless it is asked for, and never names one in English', async () => {
    const target = await harness.mount({ title: 'Unsaved changes' });
    assert.ok(!target.querySelector('[data-notice-action]'), 'no action, no button');
    assert.ok(!target.querySelector('[data-notice-dismiss]'), 'no dismissal, no button');
    harness.remount();

    const unlabelled = await harness.mount({ title: 'Unsaved changes', dismissable: true });
    assert.equal(
      unlabelled.querySelector('[data-notice-dismiss]').getAttribute('aria-label'),
      null,
      'the attribute is OMITTED because an empty aria-label suppresses the name rather than ' +
        'falling back to content — a glyph-only control still owes a `dismissLabel`'
    );
    harness.remount();
  });

  it('carries both root hooks verbatim, the bare one as an empty string', async () => {
    const target = await harness.mount({
      title: 'Brewed',
      'data-alchemy-banner': '',
      'data-alchemy-banner-status': 'brewing',
    });
    const notice = noticeOf(target);
    assert.equal(
      notice.getAttribute('data-alchemy-banner'),
      '',
      'a hook written bare on the element this replaces stays bare, not `="true"`'
    );
    assert.equal(notice.getAttribute('data-alchemy-banner-status'), 'brewing');
    harness.remount();

    const bare = await harness.mount({ title: 'Brewed' });
    assert.equal(
      noticeOf(bare)
        .getAttributeNames()
        .filter((name) => name.startsWith('data-alchemy')).length,
      0,
      'an unset hook is ABSENT rather than an empty attribute a selector would still match'
    );
    harness.remount();
  });

  it('sets the glyph and the title in ONE rule per tone, as the specimen does', () => {
    for (const [tone, ink] of [
      ['warning', '--fab-warning-text'],
      ['info', '--fab-info-text'],
      ['success', '--fab-success-text'],
      // The one deviation: the specimen declares no accent notice.
      ['accent', '--fab-accent-text'],
    ]) {
      const body = ruleBody(
        `.fab-notice.is-${tone} > i,\n  .fab-notice.is-${tone} .fab-notice-title`
      );
      assert.match(
        body,
        new RegExp(String.raw`color:\s*var\(${ink}\)`, 'u'),
        `${tone} inks its glyph and its title together, at ${ink}`
      );
    }

    assert.doesNotMatch(
      declarationsOnly,
      /color:\s*var\(--fab-accent\)/,
      'the accent band never inks itself with the accent — that is the sub-AA pair'
    );
  });

  it('declares flex-start rather than inheriting it, and keeps the detail secondary', () => {
    const root = ruleBody('.fab-notice');
    assert.match(
      root,
      /align-items:\s*flex-start/,
      'the specimen declares no alignment at all, so this one is stated rather than borrowed'
    );
    assert.match(root, /border-radius:\s*11px/, 'r11, on the published radius ladder');
    assert.match(root, /padding:\s*var\(--fab-space-3\)/);
    assert.match(root, /gap:\s*var\(--fab-space-3\)/);

    const detail = ruleBody('.fab-notice-detail');
    assert.match(
      detail,
      /color:\s*var\(--fab-text-secondary\)/,
      'the detail is secondary at every tone'
    );
    assert.match(
      detail,
      /font-variant-numeric:\s*tabular-nums/,
      'a live count sentence must not jitter as the run resolves'
    );
  });

  it('carries the evidence as a band across the padding box, not a third line of the body', () => {
    // The band is tabular — a caller renders a consumed/produced grid into it.
    const emittedAt = noticeSource.indexOf('class="fab-notice-evidence"');
    assert.ok(emittedAt > 0, 'the band is emitted');
    assert.ok(
      emittedAt > noticeSource.indexOf('data-notice-dismiss'),
      'after BOTH controls, which puts it outside the body column by construction'
    );
    assert.ok(
      emittedAt < noticeSource.indexOf('<style>'),
      'and that index is the markup, not a rule'
    );

    const root = ruleBody('.fab-notice');
    assert.match(root, /flex-wrap:\s*wrap/, 'which is what gives the band its own line');
    assert.match(
      root,
      /row-gap:\s*var\(--fab-space-2\)/,
      'at the space it shipped with — the change moves its left edge and nothing else'
    );

    const band = ruleBody('.fab-notice-evidence');
    assert.match(
      band,
      /flex:\s*1 1 100%/,
      'a full-basis item wraps whole rather than sharing a line'
    );
    assert.match(band, /min-width:\s*0/, 'so its own grid can still shrink inside a narrow notice');
    assert.doesNotMatch(
      band,
      /margin-top/,
      'the row gap owns that separation now, so the two cannot double up'
    );
  });
});
