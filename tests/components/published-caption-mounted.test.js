/**
 * The published `Caption` on Fabricate's real Svelte runtime, through a fresh seam registered with
 * the adapter's own table: one `<p>` drawing its text as text, its `id` written only when it is a
 * non-blank string, its `danger` tone, its rest hooks, its refusals, and the same drawing under a
 * companion's shell.
 * Limit: happy-dom lays out nothing, so the face is `published-caption-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-caption-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let targets;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
});

after(() => harness.teardown());

beforeEach(() => {
  reports = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(reports, [], 'no render fault was reported');
});

const TEXT = 'A set is offered to players once its activity is published.';

function mountCaption(props, target = fabricateTarget(targets)) {
  const handle = ui().mount('Caption', { target, props });
  return { target, handle, caption: () => target.querySelector('p') };
}

describe('the published Caption', () => {
  it('draws one <p> holding its text, its id and a data hook, and leaves target empty on destroy', () => {
    const { target, handle, caption } = mountCaption({
      text: TEXT,
      id: 'acme-reward-caption',
      'data-acme': 'reward',
    });
    assert.equal(target.children.length, 1);
    assert.ok(target.firstElementChild === caption());
    assert.equal(caption().localName, 'p');
    assert.equal(caption().textContent, TEXT);
    assert.equal(caption().id, 'acme-reward-caption');
    assert.equal(caption().dataset.acme, 'reward');
    assert.ok(!caption().hasAttribute('role') && !caption().hasAttribute('tabindex'));
    handle.destroy();
    assert.equal(target.childNodes.length, 0);
  });

  it('draws markup as text, never parsed', () => {
    const { target, caption } = mountCaption({ text: '<b>Locked</b>' });
    assert.equal(caption().textContent, '<b>Locked</b>');
    assert.ok(!target.querySelector('b'));
  });

  for (const [id, what] of [
    [undefined, 'no id'],
    [' '.repeat(3), 'a blank id'],
    [7, 'a number'],
  ]) {
    it(`writes no id for ${what}`, () => {
      const props = { text: TEXT };
      if (id !== undefined) props.id = id;
      assert.ok(!mountCaption(props).caption().hasAttribute('id'));
    });
  }

  it('describes the control that points aria-describedby at it, and updates in place', async () => {
    const target = fabricateTarget(targets);
    const control = target.ownerDocument.createElement('button');
    control.setAttribute('aria-describedby', 'acme-reward-caption');
    target.before(control);
    const { handle, caption } = mountCaption({ text: TEXT, id: 'acme-reward-caption' }, target);
    const drawn = caption();
    assert.equal(
      target.ownerDocument.querySelector(`#${control.getAttribute('aria-describedby')}`),
      drawn
    );
    assert.equal(
      handle.update({ text: 'Hidden until published.', id: 'acme-reward-caption' }),
      true
    );
    await settle();
    assert.ok(caption() === drawn, 'the same element');
    assert.equal(drawn.textContent, 'Hidden until published.');
    control.remove();
  });

  it("writes is-danger for the tone 'danger' alone, and an update takes it off the same element", async () => {
    const { handle, caption } = mountCaption({ text: TEXT, tone: 'danger' });
    const drawn = caption();
    assert.ok(drawn.classList.contains('is-danger'));
    for (const tone of ['Danger', ' danger', true, undefined]) {
      const props = { text: TEXT };
      if (tone !== undefined) props.tone = tone;
      assert.equal(handle.update(props), true);
      await settle();
      assert.ok(caption() === drawn, 'the same element');
      assert.ok(!drawn.classList.contains('is-danger'), `no danger for ${JSON.stringify(tone)}`);
    }
  });

  it("writes is-warning for the tone 'warning' alone, and swaps it for danger", async () => {
    const { handle, caption } = mountCaption({ text: TEXT, tone: 'warning' });
    const toneOf = () => ['is-warning', 'is-danger'].filter((n) => caption().classList.contains(n));
    assert.deepEqual(toneOf(), ['is-warning']);
    for (const [tone, drawn] of [
      ['danger', ['is-danger']],
      ['Warning', []],
      ['warning', ['is-warning']],
    ]) {
      assert.equal(handle.update({ text: TEXT, tone }), true);
      await settle();
      assert.deepEqual(toneOf(), drawn, tone);
    }
  });

  it('draws the same <p> directly in a companion’s own target, with no standalone root', () => {
    const { target, caption } = mountCaption({ text: TEXT }, companionTarget(targets));
    assert.ok(target.firstElementChild === caption());
    assert.ok(!target.querySelector('.fabricate-standalone-root'));
  });

  for (const [claim, props, message] of [
    ['an absent text', {}, 'Caption requires a non-empty "text"'],
    ['an empty text', { text: '' }, 'Caption requires a non-empty "text"'],
    ['a text of white space alone', { text: ' \n ' }, 'Caption requires a non-blank string "text"'],
    ['a class', { text: TEXT, class: 'x' }, '"class" is not a data attribute'],
    [
      'a function for tone',
      { text: TEXT, tone: () => 'danger' },
      '"tone" must not hold a function',
    ],
  ]) {
    it(`refuses ${claim}, and renders nothing`, () => {
      const target = fabricateTarget(targets);
      assert.throws(() => ui().mount('Caption', { target, props }), {
        name: 'TypeError',
        message: REFUSAL + message,
      });
      assert.equal(target.childNodes.length, 0);
    });
  }
});
