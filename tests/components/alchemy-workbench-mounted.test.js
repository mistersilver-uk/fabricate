import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { injectedCss } from '../helpers/chipPaint.js';
import {
  createMountedComponentHarness,
  PLAYER_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// Standalone fixture constants (NO model imports) so the mounted graph stays on
// the harness allowlist (importing a model would hang the suite as # cancelled).
const ESSENCES = [{ id: 'fire', name: 'Fire', icon: 'fas fa-fire', quantity: 2 }];
const RESULT = { componentId: 'out', name: 'Vigor Elixir', img: null, quantity: 1, essences: ESSENCES };
const BENCH = [{ componentId: 'emberroot', name: 'Emberroot', img: null, qty: 1 }];
const BENCH_WITH_ESSENCES = [
  { componentId: 'emberroot', name: 'Emberroot', img: null, qty: 2, essences: ESSENCES }
];

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-alchemy-workbench-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/actions/dragDrop.js'
  ],
  compiledModules: [
    // The shared notice the last-brew banner composes plus the tile and the label
    // the bench and the Produces heading draw, as one spread. A compiled component
    // missing from this list does not fail the suite, it HANGS it (# cancelled).
    ...PLAYER_APP_COMPILED_MODULES,
    'src/ui/svelte/apps/alchemy/EssenceChips.svelte',
    'src/ui/svelte/apps/alchemy/Workbench.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/alchemy/Workbench.svelte'
});

function brewButton(target) {
  return target.querySelector('[data-alchemy-brew]');
}
function statusPill(target) {
  return target.querySelector('[data-alchemy-status]');
}

describe('Workbench (mounted)', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  beforeEach(() => harness.remount());

  it('empty mode: status pill reflects empty and Brew is disabled', async () => {
    const target = await harness.mount({ mode: 'empty', benchEmpty: true });
    assert.match(statusPill(target).getAttribute('data-alchemy-status'), /empty/);
    assert.equal(brewButton(target).disabled, true, 'empty mode disables Brew');
  });

  it('toggles the bench drag-over accent on dragover and dragleave', async () => {
    const target = await harness.mount({ mode: 'empty', benchEmpty: true });
    const bench = target.querySelector('[data-alchemy-dropzone]');
    bench.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    await Promise.resolve();
    assert.ok(bench.classList.contains('is-dragover'), 'dragover lights the bench');
    bench.dispatchEvent(new Event('dragleave', { bubbles: true, cancelable: true }));
    await Promise.resolve();
    assert.ok(!bench.classList.contains('is-dragover'), 'dragleave clears it');
  });

  it('ready mode: status names the target and Brew is enabled', async () => {
    const target = await harness.mount({
      mode: 'ready',
      targetName: 'Elixir of Vigor',
      benchEmpty: false,
      benchChips: BENCH,
      result: RESULT,
      brewEnabled: true
    });
    assert.equal(statusPill(target).getAttribute('data-alchemy-status'), 'ready');
    assert.ok(statusPill(target).textContent.includes('Elixir of Vigor'), 'status names the ready recipe');
    assert.equal(brewButton(target).disabled, false, 'ready mode enables Brew');
    assert.equal(target.querySelector('[data-alchemy-status]').getAttribute('aria-live'), 'polite');
  });

  // The shared button family at its shipped geometry; no ready pulse.
  it('draws Brew as the bench’s one full-width primary and Clear as a ghost, with no pulse', async () => {
    const target = await harness.mount({
      mode: 'ready',
      targetName: 'X',
      benchEmpty: false,
      benchChips: BENCH,
      result: RESULT,
      brewEnabled: true,
    });
    const brew = brewButton(target);
    for (const name of ['fabricate-button', 'is-primary', 'is-full-width']) {
      assert.ok(brew.classList.contains(name), `Brew carries ${name}`);
    }
    assert.equal(target.querySelectorAll('.fabricate-button.is-primary').length, 1, 'one primary');
    const clear = target.querySelector('[data-alchemy-clear]');
    assert.ok(clear.classList.contains('fabricate-button') && clear.classList.contains('is-ghost'));
    assert.equal(clear.disabled, false);
    assert.ok(!/brewpulse|@keyframes/.test(injectedCss()), 'no ready pulse is declared');
  });

  it('assembling mode: Brew is disabled (mid-build)', async () => {
    const target = await harness.mount({
      mode: 'assembling',
      targetName: 'Elixir of Vigor',
      benchEmpty: false,
      benchChips: BENCH,
      brewEnabled: false
    });
    assert.equal(brewButton(target).disabled, true);
  });

  it('untried mode: Brew is enabled and no undiscovered recipe identity is rendered', async () => {
    const target = await harness.mount({
      mode: 'untried',
      benchEmpty: false,
      benchChips: BENCH,
      brewEnabled: true
    });
    assert.equal(brewButton(target).disabled, false, 'untried can experiment');
    // The untried Produces panel must NOT confirm a reaction or name any hidden
    // recipe/result — only its own props are ever rendered.
    const html = target.innerHTML;
    assert.ok(!html.includes('SECRET_UNDISCOVERED'), 'no undiscovered recipe name leaks');
    assert.ok(!html.includes('Vigor Elixir'), 'no result is shown for an untried bench');
    assert.ok(target.querySelector('[data-alchemy-unknown]'), 'the neutral unknown-outcome card is shown');
  });

  it('brew-in-flight disables Brew even when the mode would enable it', async () => {
    const target = await harness.mount({
      mode: 'ready',
      targetName: 'X',
      benchEmpty: false,
      benchChips: BENCH,
      result: RESULT,
      brewEnabled: true,
      brewInFlight: true
    });
    assert.equal(brewButton(target).disabled, true, 'in-flight guard blocks double-submit');
  });

  // D — chip interaction event hit-tests (add / remove-one / remove-all)

  function mountChip(calls) {
    return harness.mount({
      mode: 'untried',
      benchEmpty: false,
      benchChips: BENCH,
      onAdd: (id) => calls.push(['add', id]),
      onRemoveOne: (id) => calls.push(['removeOne', id]),
      onRemoveAll: (id) => calls.push(['removeAll', id])
    });
  }

  it('chip body left-click ADDS one', async () => {
    const calls = [];
    const target = await mountChip(calls);
    target.querySelector('[data-alchemy-chip="emberroot"]').click();
    assert.deepEqual(calls, [['add', 'emberroot']]);
  });

  it('chip body Enter ADDS one; Shift+Enter REMOVES one', async () => {
    const calls = [];
    const target = await mountChip(calls);
    const chip = target.querySelector('[data-alchemy-chip="emberroot"]');
    chip.dispatchEvent(new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    chip.dispatchEvent(
      new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true })
    );
    assert.deepEqual(calls, [['add', 'emberroot'], ['removeOne', 'emberroot']]);
  });

  it('chip right-click (contextmenu) REMOVES one', async () => {
    const calls = [];
    const target = await mountChip(calls);
    const chip = target.querySelector('[data-alchemy-chip="emberroot"]');
    chip.dispatchEvent(new globalThis.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    assert.deepEqual(calls, [['removeOne', 'emberroot']]);
  });

  it('the `−` control REMOVES one and does NOT also add (stopPropagation)', async () => {
    const calls = [];
    const target = await mountChip(calls);
    target.querySelector('[data-alchemy-chip-remove-one="emberroot"]').click();
    assert.deepEqual(calls, [['removeOne', 'emberroot']], 'no add fires from the − control');
  });

  it('the `×` control REMOVES all and does NOT also add (stopPropagation)', async () => {
    const calls = [];
    const target = await mountChip(calls);
    target.querySelector('[data-alchemy-chip-remove="emberroot"]').click();
    assert.deepEqual(calls, [['removeAll', 'emberroot']], 'the × removes all and never adds');
  });

  it('Enter on the focused `×` REMOVES all and does NOT bubble to the chip-body add', async () => {
    // Regression: without the target===currentTarget guard.
    const calls = [];
    const target = await mountChip(calls);
    const removeAll = target.querySelector('[data-alchemy-chip-remove="emberroot"]');
    // A real activation dispatches keydown (bubbling) AND the native click.
    removeAll.dispatchEvent(new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    removeAll.click();
    assert.deepEqual(calls, [['removeAll', 'emberroot']], 'Enter on × removes all and never adds');
  });

  it('Enter on the focused `−` REMOVES one and does NOT bubble to the chip-body add', async () => {
    const calls = [];
    const target = await mountChip(calls);
    const removeOne = target.querySelector('[data-alchemy-chip-remove-one="emberroot"]');
    removeOne.dispatchEvent(new globalThis.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    removeOne.click();
    assert.deepEqual(calls, [['removeOne', 'emberroot']], 'Enter on − removes one and never adds');
  });

  it('renders essence icons + counts on a bench chip carrying essences', async () => {
    const target = await harness.mount({
      mode: 'untried',
      benchEmpty: false,
      benchChips: BENCH_WITH_ESSENCES
    });
    const chip = target.querySelector('[data-alchemy-chip="emberroot"]');
    const essence = chip.querySelector('[data-alchemy-essence="fire"]');
    assert.ok(essence, 'the essence chip renders on the bench chip');
    assert.ok(essence.querySelector('i.fa-fire'), 'the essence icon renders');
    assert.ok(essence.textContent.includes('×2'), 'the per-unit essence count renders');
  });

  // The aggregate readout is the only progress signal an essence-authored recipe
  // gets (no `concrete` multiset -> resolution fails safe to `untried`).
  it('renders the aggregate essence readout under the bench signature', async () => {
    const target = await harness.mount({
      mode: 'untried',
      benchEmpty: false,
      benchChips: BENCH,
      signatureText: 'Emberroot ×2',
      benchEssences: [
        { id: 'toxic', name: 'Toxic', icon: 'fas fa-skull', quantity: 4 },
        { id: 'water', name: 'Water', icon: 'fas fa-droplet', quantity: 1 }
      ]
    });
    const readout = target.querySelector('[data-alchemy-bench-essences]');
    assert.ok(readout, 'the aggregate essence readout renders');
    const toxic = readout.querySelector('[data-alchemy-essence="toxic"]');
    assert.ok(toxic.querySelector('i.fa-skull'), 'the aggregate essence icon renders');
    assert.ok(toxic.textContent.includes('×4'), 'the summed essence total renders');
    assert.ok(
      readout.querySelector('[data-alchemy-essence="water"]').textContent.includes('×1'),
      'every aggregated essence renders'
    );
  });

  it('omits the aggregate essence readout when the bench carries no essences', async () => {
    const target = await harness.mount({
      mode: 'untried',
      benchEmpty: false,
      benchChips: BENCH,
      benchEssences: []
    });
    assert.ok(
      target.querySelector('[data-alchemy-bench-essences]') === null,
      'no readout for an essence-less bench'
    );
  });

  it('renders essence icons + counts on the Produces result card', async () => {
    const target = await harness.mount({
      mode: 'ready',
      targetName: 'Elixir',
      benchEmpty: false,
      benchChips: BENCH,
      result: RESULT,
      brewEnabled: true
    });
    const essence = target.querySelector('[data-alchemy-result] [data-alchemy-essence="fire"]');
    assert.ok(essence, 'the Produces result surfaces essence chips');
    assert.ok(essence.textContent.includes('×2'));
  });
  // The last-brew banner, all four tones. No published View Lab case reaches
  // `{#if lastBrew}` — `lastBrew` initialises null and is set only inside the brew flow, none
  // of the three alchemy cases clicks `[data-alchemy-brew]`, and the smoke's alchemy walk does
  // not brew — so the conversion of this banner onto the shared `Notice` is UNPHOTOGRAPHED and
  // these assertions are its stated substitute. They act on the tone, the glyph and both root
  // hooks, which is the whole of what the conversion moved.
  describe('the last-brew banner', () => {
    const BANNER_STATES = [
      { status: 'success', tone: 'success', glyph: 'fa-circle-check' },
      { status: 'tiered-tier', tone: 'success', glyph: 'fa-circle-check' },
      { status: 'produced-on-failure', tone: 'warning', glyph: 'fa-triangle-exclamation' },
      { status: 'check-failed', tone: 'warning', glyph: 'fa-triangle-exclamation' },
      { status: 'brewing', tone: 'info', glyph: 'fa-hourglass-half' },
      { status: 'started', tone: 'info', glyph: 'fa-book-open' },
      { status: 'interrupted', tone: 'warning', glyph: 'fa-triangle-exclamation' },
      { status: 'no-match-fizzle', tone: 'danger', glyph: 'fa-circle-xmark' }
    ];

    for (const { status, tone, glyph } of BANNER_STATES) {
      it(`paints ${status} as the ${tone} notice, with its own glyph`, async () => {
        const target = await harness.mount({
          mode: 'ready',
          targetName: 'Elixir',
          benchEmpty: false,
          benchChips: BENCH,
          brewEnabled: true,
          lastBrew: { status, discovered: null, message: 'Banner copy' }
        });
        const banner = target.querySelector('[data-alchemy-banner]');
        assert.ok(Boolean(banner), 'the banner renders whenever a brew has resolved');
        assert.equal(banner.getAttribute('data-notice-tone'), tone, `${status} takes ${tone}`);
        assert.ok(
          Boolean(banner.querySelector(`i.${glyph}`)),
          'the state keeps its own glyph — a per-tone default could not tell these apart'
        );
        assert.equal(
          banner.getAttribute('data-alchemy-banner-status'),
          status,
          'the status hook carries the state verbatim'
        );
        assert.equal(
          banner.getAttribute('data-alchemy-banner'),
          '',
          'and the bare hook stays bare rather than becoming data-alchemy-banner="true"'
        );
      });
    }

    // A run the call left live reads from its own copy, never the time-gated one.
    for (const [status, key] of [
      ['started', 'FABRICATE.App.Alchemy.Banner.Started'],
      ['interrupted', 'FABRICATE.App.Alchemy.Banner.Interrupted'],
      ['brewing', 'FABRICATE.App.Alchemy.Banner.Brewing'],
    ]) {
      it(`words the ${status} banner from its own copy`, async () => {
        const target = await harness.mount({
          mode: 'ready',
          targetName: 'Elixir',
          benchEmpty: false,
          benchChips: BENCH,
          brewEnabled: true,
          lastBrew: { status, discovered: null, message: '' },
        });
        assert.match(target.querySelector('[data-alchemy-banner]').textContent, new RegExp(key));
      });
    }

    it('never words a refusal without a message as a fizzle', async () => {
      const target = await harness.mount({
        mode: 'ready',
        targetName: 'Elixir',
        benchEmpty: false,
        benchChips: BENCH,
        brewEnabled: true,
        lastBrew: { status: 'refused', discovered: null, message: '' },
      });
      assert.doesNotMatch(
        target.querySelector('[data-alchemy-banner]').textContent,
        /Banner\.Fizzled/
      );
    });

    it('states the brew message, and keeps the notice out of the DOM before any brew', async () => {
      const withBrew = await harness.mount({
        mode: 'ready',
        targetName: 'Elixir',
        benchEmpty: false,
        benchChips: BENCH,
        brewEnabled: true,
        lastBrew: { status: 'success', discovered: null, message: 'Two doses brewed' }
      });
      assert.match(
        withBrew.querySelector('[data-alchemy-banner]').textContent,
        /Two doses brewed/,
        'the resolved brew copy is the notice title'
      );

      harness.remount();
      const withoutBrew = await harness.mount({
        mode: 'ready',
        targetName: 'Elixir',
        benchEmpty: false,
        benchChips: BENCH,
        brewEnabled: true
      });
      assert.ok(
        !withoutBrew.querySelector('[data-alchemy-banner]'),
        'nothing has happened yet, so there is nothing for a notice to report'
      );
    });
  });
});

/** The Workbench's adoption of the shared tile and label. */
describe('Workbench primitive adoption', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  beforeEach(() => harness.remount());

  const MISSING = [{ componentId: 'ash', name: 'Ashroot', need: 2 }];

  it('draws the bench chip and the result tile on the 38px art rung, glyph and ink carried', async () => {
    const target = await harness.mount({
      mode: 'ready',
      targetName: 'Elixir',
      benchEmpty: false,
      benchChips: BENCH,
      result: RESULT,
      brewEnabled: true
    });
    const tiles = {
      chip: target.querySelector('[data-alchemy-chip="emberroot"] .fab-medallion'),
      result: target.querySelector('[data-alchemy-result] .fab-medallion')
    };
    assert.deepEqual(
      {
        chip: /width:\s*(\d+)px/.exec(tiles.chip.getAttribute('style'))?.[1],
        result: /width:\s*(\d+)px/.exec(tiles.result.getAttribute('style'))?.[1]
      },
      { chip: '38', result: '38' },
      "the bench chip and the result tile sit on the art ladder's 38px rung"
    );
    for (const [name, tile] of Object.entries(tiles)) {
      assert.equal(tile.getAttribute('data-medallion-tint'), 'peach', `${name} keeps the peach ink`);
      assert.ok(Boolean(tile.querySelector('i.fa-flask')), `${name} keeps the flask face`);
    }
    assert.match(
      tiles.result.getAttribute('style'),
      /--fab-medallion-glyph:\s*15px/,
      "the result tile takes the 38px rung's 15px glyph rather than the tile's 0.9rem default"
    );
  });

  it('draws the Produces label as the shared kicker, with its 28px of separation on the wrapper', async () => {
    const target = await harness.mount({ mode: 'empty', benchEmpty: true });
    const slot = target.querySelector('.alchemy-produces-slot');
    assert.ok(Boolean(slot), 'the wrapper carrying the margin survives the conversion');
    const kicker = slot.querySelector('.fab-kicker');
    assert.ok(Boolean(kicker), 'the label itself is the shared kicker');
    assert.equal(kicker.tagName.toLowerCase(), 'p', 'the `div` host becomes the kicker`s `p` fallback');
    assert.ok(
      !target.querySelector('.alchemy-produces-label'),
      'the hand-rolled label class is gone rather than left beside the primitive'
    );
  });

  it('draws both bench signature labels as the shared kicker', async () => {
    const target = await harness.mount({
      mode: 'untried',
      benchEmpty: false,
      benchChips: BENCH,
      signatureText: 'Emberroot ×1',
      benchEssences: [{ id: 'toxic', name: 'Toxic', icon: 'fas fa-skull', quantity: 4 }]
    });
    const labels = [
      target.querySelector('.alchemy-signature .fab-kicker'),
      target.querySelector('[data-alchemy-bench-essences] .fab-kicker')
    ];
    assert.deepEqual(
      labels.map((label) => label?.tagName.toLowerCase()),
      ['span', 'span'],
      'both are `span` hosts, which the kicker renders natively rather than falling back'
    );
  });

  it('draws the live status strip as a callout, neutral at rest and toned by mode', async () => {
    const tones = [];
    for (const mode of ['empty', 'assembling', 'ready', 'untried', 'no-reaction']) {
      harness.remount();
      const target = await harness.mount({ mode, benchEmpty: mode === 'empty', benchChips: BENCH });
      const strip = target.querySelector('[data-alchemy-status]');
      assert.ok(strip.classList.contains('manager-callout'), `${mode}: the strip is the callout`);
      assert.equal(strip.getAttribute('aria-live'), 'polite', `${mode}: and still announces`);
      tones.push(strip.getAttribute('data-callout-tone'));
    }
    assert.deepEqual(tones, ['neutral', 'info', 'success', 'warning', 'danger']);
  });

  it('draws the still-needed list as an info well named by its kicker, chips beneath', async () => {
    const target = await harness.mount({
      mode: 'assembling',
      benchEmpty: false,
      benchChips: BENCH,
      missing: MISSING
    });
    const well = target.querySelector('[data-alchemy-missing]');
    assert.ok(well.classList.contains('fab-well') && well.classList.contains('is-tone-info'));
    assert.equal(well.getAttribute('role'), 'group', 'the label names the well as a group');
    assert.ok(Boolean(well.getAttribute('aria-label')), 'with an accessible name');
    assert.ok(Boolean(well.querySelector(':scope > .fab-well-label .fab-kicker')), 'kicker head');
    assert.equal(well.querySelectorAll('.alchemy-missing-chip').length, MISSING.length);
  });

  it('draws the result as a toned well and the unknown outcome as a warning callout', async () => {
    const ready = await harness.mount({
      mode: 'ready',
      benchEmpty: false,
      benchChips: BENCH,
      result: RESULT
    });
    const readyWell = ready.querySelector('[data-alchemy-result]');
    assert.ok(readyWell.classList.contains('fab-well') && readyWell.classList.contains('is-tone-success'));
    harness.remount();
    const assembling = await harness.mount({
      mode: 'assembling',
      benchEmpty: false,
      benchChips: BENCH,
      result: RESULT
    });
    assert.ok(assembling.querySelector('[data-alchemy-result]').classList.contains('is-tone-accent'));
    harness.remount();
    const untried = await harness.mount({ mode: 'untried', benchEmpty: false, benchChips: BENCH });
    const unknown = untried.querySelector('[data-alchemy-unknown]');
    assert.ok(unknown.classList.contains('manager-callout'));
    assert.equal(unknown.getAttribute('data-callout-tone'), 'warning');
  });

  it('draws the workbench as a card and the bench as the empty panel or a well', async () => {
    const empty = await harness.mount({ mode: 'empty', benchEmpty: true });
    assert.ok(Boolean(empty.querySelector('.fabricate-card.alchemy-workbench')), 'the card');
    const zone = empty.querySelector('[data-alchemy-dropzone]');
    assert.ok(Boolean(zone.querySelector(':scope > .manager-empty')), 'empty: the no-state panel');
    assert.ok(!zone.querySelector('.fab-well'), 'and no well');
    harness.remount();
    const filled = await harness.mount({ mode: 'untried', benchEmpty: false, benchChips: BENCH });
    const filledZone = filled.querySelector('[data-alchemy-dropzone]');
    assert.ok(Boolean(filledZone.querySelector(':scope > .fab-well')), 'filled: the well');
    assert.ok(!filledZone.querySelector('.manager-empty'), 'and no empty panel');
  });

  it('draws each bench chip as a ListRow card whose removes sit beside its button', async () => {
    const target = await harness.mount({ mode: 'untried', benchEmpty: false, benchChips: BENCH });
    const control = target.querySelector('[data-alchemy-chip="emberroot"]');
    assert.equal(control.tagName.toLowerCase(), 'button', 'the chip is a native button');
    assert.ok(!control.hasAttribute('role'), 'no role override');
    assert.ok(Boolean(control.getAttribute('aria-label')), 'it keeps its accessible name');
    const row = control.closest('.fabricate-list-row');
    assert.ok(row.classList.contains('is-card') && row.classList.contains('alchemy-chip'));
    for (const hook of ['data-alchemy-chip-remove-one', 'data-alchemy-chip-remove']) {
      const remove = row.querySelector(`[${hook}]`);
      assert.ok(Boolean(remove), `${hook} renders in the card`);
      assert.ok(!control.contains(remove), `${hook} is not nested in the chip's button`);
    }
  });
});
