/** The mounted Preview's running face: its cards, the check off, a press and a pending roll. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { unmount } from 'svelte';

import {
  $,
  assertLabelsHeld,
  cardOf,
  CASE,
  chooseCharacter,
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
  tierButtons,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

describe('the running face', () => {
  it('draws each card with its sub-line, effects and state, and the check controls', async () => {
    await running('iw-r-longsword');
    assert.ok(Boolean(dom.target.querySelector(CASE('cards'))));
    const state = (id) => cardOf(id).getAttribute('data-iterative-card-state');
    assert.deepEqual(['hammer', 'planish', 'stoke', 'normalise', 'grind'].map(state), [
      'ready',
      'disabled',
      'ready',
      'disabled',
      'ready',
    ]);
    assert.match(cardOf('planish').textContent, /Needs 50 Heat; the piece has \d+/);
    assert.match(cardOf('normalise').textContent, /Needs Shape ≥ 40/);
    assert.match(cardOf('stoke').textContent, /Heat \d+ is at or above 30: also Integrity −1/);
    assert.equal(
      cardOf('hammer').querySelector('.workpiece-action-note').textContent,
      'Costs Integrity 2, Heat 10 · Rolls DC 12'
    );
    assert.ok(!cardOf('hammer').querySelector('.manager-chip'), 'the sub-line replaces the chips');
    const hammer = openButton('hammer');
    assert.equal(hammer.getAttribute('aria-label'), 'Take Hammer');
    const detail = hammer.getAttribute('data-tooltip-text');
    assert.equal(detail.split('\n').length, 3, 'one line per tier');
    assert.equal(hammer.getAttribute('data-tooltip-class'), 'workpiece-action-tooltip');
    const hidden = cardOf('hammer').querySelector('.workpiece-action-detail');
    assert.equal(hidden.textContent, detail.replaceAll('\n', '; '), 'one tier a clause');
    assert.ok(hidden.classList.contains('visually-hidden'));
    const note = cardOf('hammer').querySelector('.workpiece-action-note');
    const describing = hammer
      .getAttribute('aria-describedby')
      .split(' ')
      .some((idRef) => document.querySelector(`[id="${idRef}"]`)?.contains(note));
    assert.ok(describing, 'the button is described by the sub-line, so costs and DC are announced');
    const described = hammer.getAttribute('aria-describedby').split(' ');
    assert.ok(
      described.some((idRef) => document.querySelector(`[id="${idRef}"]`)?.contains(hidden))
    );
    assert.match($('[data-iterative-preview-actions]').textContent, /Amounts that depend on/);
    const modes = $('[role="radiogroup"][aria-label="How the check is decided"]');
    assert.deepEqual(
      [...modes.querySelectorAll('.manager-segment-label')].map((node) => node.textContent),
      ['Roll for Brenna', 'Choose the outcome']
    );
    assert.equal(hook('mode'), 'roll');
    assert.ok(!$('[role="radiogroup"][aria-label="Outcome"]'), 'no step-wide Outcome control');
    assertLabelsHeld();
  });

  it('reads idle before the first press, and draws no controls without a usable check', async () => {
    await running('iw-r-spear');
    assert.ok(Boolean(dom.target.querySelector(CASE('running'))));
    const idle = $('[data-iterative-preview-last="idle"]');
    assert.equal(idle.getAttribute('role'), null, 'the idle line is not a live region');
    assert.match(idle.textContent, /Take an action to see its result here\./);
    unmount(dom.mounted);
    dom.target.remove();
    await running('iw-r-rivet', { world: ironworks('workpiece', 'previewNoCheck') });
    assert.ok(Boolean(dom.target.querySelector(CASE('no-check'))));
    assert.ok(!$('[data-iterative-preview-mode-option]'), 'no mode control');
    assert.doesNotMatch($('[data-iterative-preview-actions]').textContent, /Amounts/);
  });

  it('reads "Roll the check" under No actor', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-spear', { controller });
    await chooseCharacter('no-actor');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(
      $('[data-iterative-preview-mode-option="roll"]').textContent.trim(),
      'Roll the check'
    );
  });

  it('offers five tiers in the chooser, which fits without a scroll body', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewManyTiers') });
    await segment('data-iterative-preview-mode-option', 'choose');
    await click(openButton('hammer'), 'the hammer card');
    assert.ok(Boolean(document.querySelector(CASE('many-tiers'))));
    assert.deepEqual(
      tierButtons().map((button) => button.getAttribute('data-iterative-preview-outcome')),
      ['masterwork', 'greatSuccess', 'success', 'failure', 'botch']
    );
  });
});

describe('the check off', () => {
  const off = () => ironworks('checkOff', null);

  it('says every session succeeds, and offers no Choose mode', async () => {
    await running('iw-r-blade', { world: off() });
    assert.ok(Boolean(dom.target.querySelector(CASE('check-off'))));
    const sentence = $('[data-iterative-preview-check-sentence]');
    assert.equal(
      sentence.textContent.trim(),
      'The crafting check is off, so every session succeeds.'
    );
    assert.equal(sentence.getAttribute('data-iterative-preview-check'), 'off');
    assert.ok(!$('[data-iterative-preview-mode-option]'), 'no Roll or Choose segments');
    assert.equal(hook('mode'), 'roll');
  });

  it('lands a press with no roll, stating "Check off" and no value', async () => {
    const controller = await running('iw-r-hinge', { world: off() });
    await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('check-off-last'))));
    const notice = $('[data-iterative-preview-last][data-check-landed]');
    assert.equal(notice.getAttribute('data-iterative-preview-check'), 'landed');
    assert.match(notice.textContent, /Check off/);
    assert.match(notice.textContent, /The crafting check is off, so every session succeeds\./);
    assert.ok(!notice.querySelector('[data-check-evidence-rows]'), 'no roll is shown');
    assert.deepEqual(
      [controller.dryRun.last.entry.check.landed, controller.dryRun.last.entry.check.value],
      [true, null]
    );
  });
});

describe('a press', () => {
  it('states a no-check result and its ledger, keeping focus on the card', async () => {
    const controller = await running('iw-r-longsword');
    await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('result'))));
    const notice = $('[data-iterative-preview-last="result"]');
    assert.equal(notice.getAttribute('role'), 'status');
    assert.match(notice.textContent, /Session 1 · Stoke the forge/);
    assert.match(notice.textContent, /Stoke the forge rolls no check, so its effects apply/);
    assert.match(notice.querySelector('[data-iterative-ledger]').textContent, /Heat \+25/);
    assert.ok(
      !notice.querySelector('[data-iterative-preview-last-outcome]'),
      'no check, no outcome'
    );
    assert.equal(controller.dryRun.requestCount, 1);
    assert.ok(document.activeElement === openButton('stoke'), 'focus stays on the card');
    await press('stoke');
    assert.ok(
      $('[data-iterative-preview-last="result"]') === notice,
      'one notice serves every press'
    );
    assert.match(notice.textContent, /Session 2 · Stoke the forge/);
  });

  it('takes a chosen outcome in Choose mode', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    assert.ok(Boolean(dom.target.querySelector(CASE('choose'))));
    const notice = $('[data-iterative-preview-last="result"]');
    assert.match(notice.textContent, /Success, counts as success\./);
    assert.match(notice.textContent, /Outcome chosen: Success/);
    const outcome = notice.querySelector('[data-iterative-preview-last-outcome]');
    assert.equal(outcome.textContent.replaceAll(/\s+/g, ' ').trim(), 'Outcome Success');
    assert.ok(outcome.querySelector('.manager-chip.is-positive'), 'a success is toned positive');
    const ledger = notice.querySelector('[data-iterative-ledger]');
    assert.ok(
      ledger.compareDocumentPosition(outcome) & 4,
      'the outcome follows the ledger, circumstance first'
    );
    assert.equal(
      $('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(),
      '10'
    );
  });

  it('rolls the check through the runner, stating its evidence', async () => {
    await pressRolled('iw-r-longsword', 'hammer');
    assert.ok(Boolean(dom.target.querySelector(CASE('rolled'))));
    const rows = $('[data-iterative-preview-check="rolled"] [data-check-evidence-rows]');
    assert.match(rows.textContent, /DC \d+/);
  });

  it('states the difficulty a roll was measured against, resolved as the run resolves it', async () => {
    await pressRolled('iw-r-hinge', 'stoke', { world: ironworks('checkTiered', null) });
    assert.ok(Boolean(dom.target.querySelector(CASE('against'))));
    const against = $('[data-iterative-preview-against]');
    assert.match(against.textContent, /Against DC 16, meet or beat/, 'stoke picks Delicate');
  });

  it('measures a press against its own action’s difficulty, not the recipe Check tier’s', async () => {
    const world = ironworks('checkTiered', null);
    const hinge = world.recipes.find((entry) => entry.id === 'iw-r-hinge');
    hinge.checkTierId = 'rough';
    await pressRolled('iw-r-hinge', 'stoke', { world });
    const against = $('[data-iterative-preview-against]');
    assert.match(
      against.textContent,
      /Against DC 16, meet or beat/,
      'stoke picks Delicate, not Rough'
    );
    assert.doesNotMatch(against.textContent, /DC 8/);
  });

  it('states a refusal, changing nothing', async () => {
    const controller = await running('iw-r-dagger');
    await press('warp');
    assert.ok(Boolean(dom.target.querySelector(CASE('refusal'))));
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.match(notice.textContent, /Couldn’t take that action/);
    assert.match(notice.textContent, /Fix it in the recipe or the system\./);
    assert.equal(controller.dryRun.requestCount, 0);
    assert.equal(hook('phase'), 'running');
  });

  it('pages six sessions, newest first', async () => {
    await running('iw-r-longsword');
    for (let index = 0; index < 6; index += 1) await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('sessions'))));
    const table = $('[data-iterative-sessions]');
    assert.equal(table.querySelectorAll(':scope tbody tr').length, 5, 'five a page');
    assert.match(table.querySelector(':scope tbody tr').textContent, /^\s*6/);
    assert.ok(Boolean(table.querySelector('[data-pagination-next]')), 'the pager shows past 5');
  });
});

describe('a pending roll', () => {
  /** A Spear run whose hammer Roll waits on the returned `release`. */
  async function pendingHammer() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const controller = await running('iw-r-longsword', { rollCheck });
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    return { controller, button, release: (value) => release(value) };
  }
  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('marks the pressed card busy, keeps its focus, and disables every other control', async () => {
    const { controller, button, release } = await pendingHammer();
    assert.ok(Boolean(dom.target.querySelector(CASE('busy'))));
    assert.equal(button.getAttribute('aria-busy'), 'true');
    assert.equal(button.disabled, false, 'busy, never disabled');
    assert.equal(button.getAttribute('aria-label'), 'Take Hammer, working…');
    assert.match(cardOf('hammer').textContent, /Rolling the check…/);
    assert.ok(document.activeElement === button, 'the pressed card keeps focus');
    assert.equal(openButton('stoke').disabled, true);
    assert.equal($('[data-iterative-preview-restart]').disabled, true);
    assert.equal($('[data-iterative-preview-character]').disabled, true);
    const radios = [...preview().querySelectorAll(':scope [role="radiogroup"] input')];
    assert.ok(
      radios.every((input) => input.disabled),
      'both controls wait'
    );
    release(HIT);
    await settle();
    assert.equal(controller.pending, null);
    assert.equal(openButton('stoke').disabled, false, 'every control re-enables');
    assert.equal(hook('mode'), 'roll');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')));
  });

  it('drops a reply that lands after the editor closes, taking nothing', async () => {
    const { controller, release } = await pendingHammer();
    unmount(dom.mounted);
    dom.mounted = null;
    release(HIT);
    await settle();
    assert.equal(controller.dryRun.requestCount, 0, 'the closed editor’s run took no press');
    assert.equal(controller.pending, null);
  });

  it('shows a reply that lands while another tab is open on return', async () => {
    const { release } = await pendingHammer();
    await click($('#recipe-tab-overview'), 'Overview');
    release(HIT);
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')));
    assert.ok(!$('[data-iterative-card-state="busy"]'), 'not busy');
  });

  it('drops a reply when Restart came first, moving nothing', async () => {
    const { controller, release } = await pendingHammer();
    controller.restart();
    await settle();
    const focused = document.activeElement;
    release(HIT);
    await settle();
    assert.equal(hook('phase'), 'ready');
    assert.ok(!$('[data-iterative-preview-last="result"]'), 'the dropped reply drew nothing');
    assert.equal(controller.dryRun.requestCount, 0);
    assert.ok(document.activeElement === focused, 'a dropped reply moves no focus');
  });
});
