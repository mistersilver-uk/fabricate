/** The mounted Preview's cards: tooltips, long names, materials, statuses and circumstances. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { unmount } from 'svelte';

import { localizedIn, rendered } from '../helpers/localizedCopy.js';

import {
  $,
  assertLabelsHeld,
  cardOf,
  CASE,
  click,
  countedController,
  dom,
  HAMMER_HIT,
  hook,
  installPreviewSuite,
  ironworks,
  openButton,
  openPreview,
  press,
  pressRolled,
  preview,
  running,
  segment,
  settle,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const JOURNAL = 'FABRICATE.App.Journal.Iterative';
const option = (component, quantity) =>
  rendered(`${JOURNAL}.Material.Option`, { component, quantity });
const either = (first, last) => rendered(`${JOURNAL}.List.Or`, { first, last });
const uses = (materials) => rendered(`${PREVIEW}.Uses`, { materials });

describe('a card’s effect tooltip and long names', () => {
  it('holds the card’s description while Foundry’s tooltip rewrites it', async () => {
    await running('iw-r-longsword');
    const hammer = openButton('hammer');
    const ids = hammer.getAttribute('aria-describedby');
    assert.ok(ids && ids !== 'tooltip');
    const tooltip = { element: null, activate() {}, deactivate() {} };
    globalThis.game.tooltip = tooltip;
    try {
      tooltip.element = hammer;
      hammer.setAttribute('aria-describedby', 'tooltip');
      await settle();
      assert.equal(hammer.getAttribute('aria-describedby'), `tooltip ${ids}`, 'kept while open');
      tooltip.element = null;
      hammer.removeAttribute('aria-describedby');
      await settle();
      assert.equal(hammer.getAttribute('aria-describedby'), ids, 'restored once it closes');
    } finally {
      delete globalThis.game.tooltip;
    }
  });

  it('opens the effect detail on keyboard focus, with the card’s tooltip class', async () => {
    await running('iw-r-longsword');
    const shown = [];
    globalThis.game.tooltip = {
      element: null,
      activate: (element, options) => {
        shown.push([element, options]);
      },
      deactivate() {},
    };
    try {
      const hammer = openButton('hammer');
      const matches = hammer.matches.bind(hammer);
      hammer.matches = (selector) => selector === ':focus-visible' || matches(selector);
      hammer.dispatchEvent(new FocusEvent('focus'));
      await settle();
      assert.equal(shown.length, 1, 'one tooltip opened');
      const [element, options] = shown[0];
      assert.ok(element === hammer);
      assert.deepEqual(options, {
        text: hammer.getAttribute('data-tooltip-text'),
        cssClass: 'workpiece-action-tooltip',
      });
    } finally {
      delete globalThis.game.tooltip;
    }
  });

  it('names the 60-character action in full on its card', async () => {
    const world = ironworks('workpiece', 'previewLongNames');
    await running('iw-r-longsword', { world });
    assert.ok(Boolean(dom.target.querySelector(CASE('long-names'))));
    const { label: name } = world.system.iterative.actions.find((entry) => entry.id === 'longName');
    assert.ok(name.length >= 60, 'the fixture action carries the long name');
    assert.equal(
      openButton('longName').getAttribute('aria-label'),
      rendered(`${PREVIEW}.Take`, { action: name })
    );
    assertLabelsHeld();
  });

  it('leaves focus outside the Preview when a step-ending reply lands', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    await running('iw-r-longsword', { rollCheck });
    await press(...HAMMER_HIT);
    await segment('data-iterative-preview-mode-option', 'roll');
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
    const stayed = document.activeElement === outside;
    outside.remove();
    assert.equal(hook('phase'), 'ended', 'the reply ended the step');
    assert.ok(stayed, 'Next does not take focus from a control the GM moved to');
  });
});

describe('Action Materials in the Preview', () => {
  const used = () => $('[data-iterative-preview-used]');
  const materialRunning = (world = ironworks('materials')) => running('iw-r-longsword', { world });

  it('says nothing is used up yet, after what the step would produce, on the ready face', async () => {
    await openPreview('iw-r-longsword', { world: ironworks('materials') });
    const strip = used();
    assert.equal(strip.getAttribute('aria-label'), rendered(`${PREVIEW}.UsedUp`));
    assert.equal(
      strip.querySelector('.fabricate-info-strip-label').textContent,
      rendered(`${PREVIEW}.UsedUp`)
    );
    assert.equal(
      strip.querySelector('.fabricate-info-strip-value').textContent,
      rendered(`${PREVIEW}.UsedNone`)
    );
    const ladder = $('[data-iterative-preview-step-card] [data-outcome-ladder]');
    const follows = ladder.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING;
    assert.ok(follows, 'Used up follows Produces');
  });

  it('states what each card uses, with no picker and no materials note', async () => {
    await materialRunning();
    assert.ok(Boolean(dom.target.querySelector(CASE('materials-cards'))));
    const usesOf = (id) => cardOf(id).querySelector('[data-iterative-preview-uses]')?.textContent;
    assert.equal(usesOf('stoke'), uses(either(option('Coal', 1), option('Charcoal', 2))));
    assert.equal(usesOf('normalise'), uses(option('Charcoal', 1)));
    assert.ok(!cardOf('hammer').querySelector('[data-iterative-preview-uses]'), 'hammer uses none');
    assert.ok(!preview().querySelector('[data-iterative-material-choice]'), 'no picker');
    assert.equal(cardOf('stoke').getAttribute('data-iterative-card-state'), 'ready');
    assert.notEqual(cardOf('stoke').getAttribute('data-iterative-card-note'), 'materials');
    assert.equal(used().getAttribute('data-iterative-preview-used'), 'none');
  });

  it('totals what two stokes used up, and the last session’s ledger names it, writing nothing', async () => {
    const controller = await materialRunning();
    await press('stoke');
    await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('used'))));
    assert.equal(
      used().querySelector('.fabricate-info-strip-value').textContent,
      option('Coal', 2)
    );
    const ledger = $('[data-iterative-preview-last="result"] [data-iterative-ledger-used]');
    assert.equal(ledger.textContent.trim(), option('Coal', 1));
    assert.equal(controller.dryRun.state.log.length, 2);
  });

  it('skips a currency option while currency is off, as the authority would', async () => {
    const world = ironworks('materials');
    world.system.requirements = { ...world.system.requirements, currency: { enabled: false } };
    const stoke = world.system.iterative.actions.find((entry) => entry.id === 'stoke');
    const coin = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };
    stoke.materials[0].options.unshift(coin);
    await materialRunning(world);
    assert.equal(
      cardOf('stoke').querySelector('[data-iterative-preview-uses]').textContent,
      uses(
        either(
          either(
            rendered(`${JOURNAL}.Material.Currency`, { amount: 5, unit: 'Gold' }),
            option('Coal', 1)
          ),
          option('Charcoal', 2)
        )
      )
    );
    await press('stoke');
    assert.equal(
      used().querySelector('.fabricate-info-strip-value').textContent,
      option('Coal', 1)
    );
  });

  it('presses with the staged units the Start gate judged, not the world store’s', async (t) => {
    const world = ironworks('materials');
    world.system.requirements = { ...world.system.requirements, currency: { enabled: true } };
    const stoke = world.system.iterative.actions.find((entry) => entry.id === 'stoke');
    const coin = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };
    stoke.materials[0].options.unshift(coin);
    const store = { get: () => ({ units: [{ id: 'sp', label: 'Silver' }] }) };
    // `game` carries no `fabricate` here, which `t.mock.property` refuses, so the prior value is restored.
    const { game } = globalThis;
    const had = Object.hasOwn(game, 'fabricate');
    const prior = game.fabricate;
    game.fabricate = { getCurrencyConfigStore: () => store };
    t.after(() => {
      if (had) game.fabricate = prior;
      else delete game.fabricate;
    });
    await materialRunning(world);
    assert.equal(hook('phase'), 'running', 'the gate judged the staged Gold');
    await press('stoke');
    assert.equal(
      used().querySelector('.fabricate-info-strip-value').textContent,
      rendered(`${JOURNAL}.Material.Currency`, { amount: 5, unit: 'Gold' })
    );
  });
});

describe('the cards a step-ending press removes', () => {
  it('blur the removed card without reading a derived of a destroyed effect', async () => {
    const warnings = [];
    const warn = console.warn;
    console.warn = (...args) => {
      warnings.push(args.map(String).join(' '));
    };
    try {
      await running('iw-r-longsword');
      await press(...HAMMER_HIT);
      const hammer = openButton('hammer');
      await press(...HAMMER_HIT);
      assert.ok(!hammer.isConnected, 'the step ended, so its cards are gone');
      // Chromium blurs a focused element as it is removed from the document.
      hammer.dispatchEvent(new Event('blur'));
    } finally {
      console.warn = warn;
    }
    assert.deepEqual(
      warnings.filter((entry) => entry.includes('derived_inert')),
      []
    );
  });
});

describe('the active statuses and every session then', () => {
  const statusWorld = () => ironworks('workpiece', 'previewStatuses');
  const row = () => $('[data-iterative-preview-step-card] [data-iterative-statuses]');
  const chipIds = () =>
    [...row().querySelectorAll('[data-iterative-status-chip]')].map((chip) =>
      chip.getAttribute('data-iterative-status-chip')
    );

  it('draws no statuses row when the library has none', async () => {
    await running('iw-r-longsword');
    assert.ok(Boolean($('[data-iterative-preview-step-card] table')), 'the counters are drawn');
    assert.ok(!row(), 'with no statuses row');
  });

  it('draws the row directly under the Counters table, "None active" before the first press', async () => {
    await openPreview('iw-r-longsword', { world: statusWorld() });
    const table = $('[data-iterative-preview-step-card] table');
    assert.ok(Boolean(row()), 'the row is drawn on the ready face');
    assert.ok(!table.contains(row()), 'outside the table');
    assert.ok(row().previousElementSibling.contains(table), 'directly under it');
    assert.equal(row().getAttribute('data-iterative-statuses-empty'), '');
    assert.ok(row().textContent.includes(rendered(`${JOURNAL}.Statuses.None`)));
  });

  it('reads each status a press applies, and THEN in the ledger and the sessions', async () => {
    await running('iw-r-longsword', { world: statusWorld() });
    await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('every-session'))));
    assert.deepEqual(chipIds(), ['roaring']);
    assert.ok(
      row().textContent.includes(rendered(`${JOURNAL}.Statuses.Left`, { n: 2, status: 'Roaring' }))
    );
    const heat3 = rendered(`${JOURNAL}.Chip.Subtract`, { amount: 3, counter: 'Heat' });
    const after = $('[data-iterative-preview-last="result"] [data-iterative-ledger-then]');
    assert.ok(Boolean(after), 'the latest press reads THEN');
    assert.ok(after.textContent.includes(heat3));
    const marked = [...preview().querySelectorAll('[data-iterative-session-then]')];
    assert.equal(marked.length, 1);
    assert.ok(marked[0].textContent.includes(heat3));
    await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('statuses'))));
  });
});

describe('the circumstance picker, its bonus and the log', () => {
  const circumstanceWorld = () => ironworks('workpiece', 'previewCircumstances');
  const trigger = () =>
    $('[data-iterative-preview-step-card] [data-iterative-preview-circumstance]');
  const ledger = () => $('[data-iterative-preview-last="result"] [data-iterative-ledger]');

  /** Opens the head's picker and picks `id`. */
  async function pick(id) {
    await click(trigger(), 'the circumstance trigger');
    await click(document.querySelector(`[data-popover-option="${id}"]`), `the ${id} option`);
  }

  /** A Longsword run in circumstances whose hammer rolls 14 and whose `plans` records each roll. */
  async function circumstanceRun() {
    const plans = [];
    const rollCheck = async (plan) => {
      plans.push(plan);
      return {
        check: { success: true, outcomeId: 'success', value: 14, circumstanceBonus: 0 },
        checkResult: { mode: 'rolled', raw: null },
      };
    };
    const controller = await running('iw-r-longsword', { world: circumstanceWorld(), rollCheck });
    return { controller, plans };
  }

  it('draws the picker in the head only while running with circumstances on', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { world: circumstanceWorld(), controller });
    assert.ok(!trigger(), 'no picker on the ready face');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean(dom.target.querySelector(CASE('circumstance'))));
    assert.ok(Boolean(trigger().closest('.fab-card-trailing')), 'in the step card’s head');
    assert.ok(
      trigger()
        .closest('.fab-card-trailing')
        .textContent.includes(rendered(`${PREVIEW}.Circumstance`)),
      'the picker is labelled'
    );
    assert.ok(trigger().textContent.includes('Normal'), 'the start circumstance is in force');
    unmount(dom.mounted);
    dom.target.remove();
    await running('iw-r-longsword');
    assert.ok(!trigger(), 'a library without circumstances draws none');
  });

  it('offers each circumstance with its description, and sets the next session to the pick', async () => {
    const { controller } = await circumstanceRun();
    await click(trigger(), 'the circumstance trigger');
    const option = document.querySelector('[data-popover-option="poor"]');
    assert.match(option.textContent, /The coal is wet\./, 'the description is the hint');
    await click(option, 'the poor option');
    assert.equal(controller.dryRun.state.circumstanceId, 'poor');
    assert.match(trigger().textContent, /Poor/);
    await press('stoke');
    assert.equal(controller.dryRun.state.log.at(-1).circumstance.id, 'poor', 'worked in the pick');
  });

  it('logs a session by its circumstance, and never marks it as another window’s', async () => {
    await circumstanceRun();
    await pick('poor');
    await press('stoke');
    const logged = $('[data-iterative-sessions] [data-iterative-session-circumstance]');
    assert.equal(
      logged.textContent,
      rendered(`${JOURNAL}.Attempts.Circumstance`, {
        action: 'Stoke the forge',
        circumstance: 'Poor',
      }),
      'the plain form, not the foreign one'
    );
  });

  it('states Good’s bonus in the ledger of a check rolled in a Good session', async () => {
    const { plans } = await circumstanceRun();
    await pick('good');
    await press('hammer');
    assert.ok(Boolean(dom.target.querySelector(CASE('circumstance-bonus'))));
    assert.match(plans[0].formula, /\+ 2\[Circumstance\]$/, 'the roll carries the bonus');
    assert.ok(
      ledger().textContent.includes(
        rendered(`${JOURNAL}.Ledger.CheckBonus`, {
          bonus: 2,
          circumstance: 'Good',
          outcome: 'Success',
          raw: 12,
          value: 14,
        })
      )
    );
  });

  it('re-derives the plan after a later pick, so the roll states Poor’s bonus, not Good’s', async () => {
    const { plans } = await circumstanceRun();
    await pick('good');
    await pick('poor');
    await press('hammer');
    assert.match(plans[0].formula, /- 2\[Circumstance\]$/);
    assert.ok(
      ledger().textContent.includes(
        rendered(`${JOURNAL}.Ledger.CheckPenalty`, {
          bonus: 2,
          circumstance: 'Poor',
          outcome: 'Success',
          raw: 16,
          value: 14,
        })
      )
    );
    assert.ok(!ledger().textContent.includes('Good'));
  });

  it('states no bonus for a chosen tier, which stands at its band value', async () => {
    const { controller } = await circumstanceRun();
    await pick('good');
    await press('hammer', 'success');
    assert.ok(!ledger().querySelector('[data-iterative-ledger-bonus]'), 'no bonus chip');
    assert.equal(controller.dryRun.state.log.at(-1).circumstance.checkBonus, 0);
  });

  it('rolls the bonus through the real runner', async () => {
    await pressRolled('iw-r-longsword', 'hammer', {
      world: circumstanceWorld(),
      before: () => pick('good'),
    });
    const bonus = ledger().querySelector('[data-iterative-ledger-bonus]');
    assert.ok(Boolean(bonus), 'the ledger states the bonus');
    const stated = localizedIn(ledger().textContent).find(
      (entry) => entry.key === `${JOURNAL}.Ledger.CheckBonus`
    );
    assert.equal(stated.data.bonus, '2');
    assert.equal(stated.data.circumstance, 'Good');
  });

  it('disables the picker while a roll is pending, and the controller refuses a pick', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const controller = await running('iw-r-longsword', { world: circumstanceWorld(), rollCheck });
    await click(openButton('hammer'), 'the hammer card');
    assert.equal(trigger().disabled, true);
    controller.chooseCircumstance('poor');
    assert.equal(controller.dryRun.state.circumstanceId, 'normal');
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
    assert.equal(trigger().disabled, false);
  });

  it('names each session’s circumstance in the log', async () => {
    await running('iw-r-longsword', { world: circumstanceWorld() });
    await press('stoke');
    await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('circumstance-log'))));
    const named = [...preview().querySelectorAll('[data-iterative-session-circumstance]')];
    assert.equal(named.length, 2);
    assert.deepEqual(
      named.map((span) => span.getAttribute('data-iterative-session-circumstance')),
      ['normal', 'normal']
    );
  });
});
