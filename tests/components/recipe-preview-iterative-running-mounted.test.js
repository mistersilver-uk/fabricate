/** The mounted Preview's running face: its cards, the check off, a press and a pending roll. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { unmount } from 'svelte';

import { mentions, rendered } from '../helpers/localizedCopy.js';
import { swapI18n } from '../helpers/manager/managerLocalization.js';

import {
  $,
  BRENNA,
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

/** An action's label as the Ironworks library names it. */
const labelOf = (id) => ironworks().system.iterative.actions.find((entry) => entry.id === id).label;
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const JOURNAL = 'FABRICATE.App.Journal.Iterative';
const AGAINST_16 = rendered(`${PREVIEW}.AgainstDc`, {
  comparison: rendered('FABRICATE.Check.Evidence.MeetOrBeat'),
  target: 16,
});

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
    const heat = $('[data-iterative-preview-counter="heat"]').children[1].textContent.trim();
    assert.ok(
      cardOf('planish').textContent.includes(
        rendered(`${JOURNAL}.Card.Short`, { amount: 50, counter: 'Heat', value: heat })
      )
    );
    assert.ok(
      cardOf('normalise').textContent.includes(
        rendered(`${JOURNAL}.Card.Needs`, {
          needs: rendered(`${JOURNAL}.Rule.Counter`, { counter: 'Shape', op: '≥', value: 40 }),
        })
      )
    );
    assert.ok(
      cardOf('stoke').textContent.includes(
        rendered(`${JOURNAL}.Card.HazardAtLeast`, {
          counter: 'Heat',
          value: heat,
          threshold: 30,
          effects: rendered(`${JOURNAL}.Chip.Subtract`, { amount: 1, counter: 'Integrity' }),
        })
      )
    );
    const subline = cardOf('hammer').querySelector('.workpiece-action-note').textContent;
    assert.ok(mentions(subline, `${PREVIEW}.CardCosts`));
    assert.ok(subline.includes(rendered(`${PREVIEW}.CardRollsDc`, { dc: 12 })));
    assert.ok(!cardOf('hammer').querySelector('.manager-chip'), 'the sub-line replaces the chips');
    const hammer = openButton('hammer');
    assert.equal(
      hammer.getAttribute('aria-label'),
      rendered(`${PREVIEW}.Take`, { action: labelOf('hammer') })
    );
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
    assert.ok(mentions($('[data-iterative-preview-actions]').textContent, `${PREVIEW}.FxKey`));
    const modes = $(`[role="radiogroup"][aria-label="${rendered(`${PREVIEW}.ModeLabel`)}"]`);
    assert.deepEqual(
      [...modes.querySelectorAll('.manager-segment-label')].map((node) => node.textContent),
      [rendered(`${PREVIEW}.ModeRoll`, { name: BRENNA.name }), rendered(`${PREVIEW}.ModeChoose`)]
    );
    assert.equal(hook('mode'), 'roll');
    assert.ok(
      !$(`[role="radiogroup"][aria-label="${rendered(`${PREVIEW}.OutcomeLabel`)}"]`),
      'no step-wide Outcome control'
    );
    assertLabelsHeld();
  });

  it('reads idle before the first press, and draws no controls without a usable check', async () => {
    await running('iw-r-spear');
    assert.ok(Boolean(dom.target.querySelector(CASE('running'))));
    const idle = $('[data-iterative-preview-last="idle"]');
    assert.equal(idle.getAttribute('role'), null, 'the idle line is not a live region');
    assert.ok(mentions(idle.textContent, `${PREVIEW}.LastIdle`));
    unmount(dom.mounted);
    dom.target.remove();
    await running('iw-r-rivet', { world: ironworks('workpiece', 'previewNoCheck') });
    assert.ok(Boolean(dom.target.querySelector(CASE('no-check'))));
    assert.ok(!$('[data-iterative-preview-mode-option]'), 'no mode control');
    assert.ok(!mentions($('[data-iterative-preview-actions]').textContent, `${PREVIEW}.FxKey`));
  });

  it('reads "Roll the check" under No actor', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-spear', { controller });
    await chooseCharacter('no-actor');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(
      $('[data-iterative-preview-mode-option="roll"]').textContent.trim(),
      rendered(`${PREVIEW}.ModeRollNoActor`)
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
    assert.equal(sentence.textContent.trim(), rendered(`${PREVIEW}.CheckOff`));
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
    assert.ok(mentions(notice.textContent, `${PREVIEW}.CheckOffLabel`));
    assert.ok(mentions(notice.textContent, `${PREVIEW}.CheckOff`));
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
    const stoke = labelOf('stoke');
    assert.ok(
      notice.textContent.includes(rendered(`${PREVIEW}.ResultTitle`, { action: stoke, session: 1 }))
    );
    assert.ok(notice.textContent.includes(rendered(`${PREVIEW}.ResultNoCheck`, { action: stoke })));
    assert.ok(
      notice
        .querySelector('[data-iterative-ledger]')
        .textContent.includes(rendered(`${JOURNAL}.Chip.Add`, { amount: 25, counter: 'Heat' }))
    );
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
    assert.ok(
      notice.textContent.includes(rendered(`${PREVIEW}.ResultTitle`, { action: stoke, session: 2 }))
    );
  });

  it('takes a chosen outcome in Choose mode', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    assert.ok(Boolean(dom.target.querySelector(CASE('choose'))));
    const notice = $('[data-iterative-preview-last="result"]');
    assert.ok(
      notice.textContent.includes(rendered(`${PREVIEW}.ResultSuccess`, { outcome: 'Success' }))
    );
    assert.ok(
      notice.textContent.includes(rendered(`${PREVIEW}.OutcomeChosen`, { outcome: 'Success' }))
    );
    const outcome = notice.querySelector('[data-iterative-preview-last-outcome]');
    assert.equal(
      outcome.textContent.replaceAll(/\s+/g, ' ').trim(),
      `${rendered(`${PREVIEW}.OutcomeLabel`)} Success`
    );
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
    const controller = await pressRolled('iw-r-longsword', 'hammer');
    assert.ok(Boolean(dom.target.querySelector(CASE('rolled'))));
    const { target } = controller.dryRun.last.checkResult.raw.data;
    const rows = $('[data-iterative-preview-check="rolled"] [data-check-evidence-rows]');
    assert.ok(
      rows.textContent.includes(
        rendered('FABRICATE.Check.Evidence.NeededDc', {
          comparison: rendered('FABRICATE.Check.Evidence.MeetOrBeat'),
          target,
        })
      )
    );
  });

  it('states the difficulty a roll was measured against, resolved as the run resolves it', async () => {
    await pressRolled('iw-r-hinge', 'stoke', { world: ironworks('checkTiered', null) });
    assert.ok(Boolean(dom.target.querySelector(CASE('against'))));
    const against = $('[data-iterative-preview-against]');
    assert.ok(against.textContent.includes(AGAINST_16), 'stoke picks Delicate');
  });

  it('measures a press against its own action’s difficulty, not the recipe Check tier’s', async () => {
    const world = ironworks('checkTiered', null);
    const hinge = world.recipes.find((entry) => entry.id === 'iw-r-hinge');
    hinge.checkTierId = 'rough';
    await pressRolled('iw-r-hinge', 'stoke', { world });
    const against = $('[data-iterative-preview-against]');
    assert.ok(against.textContent.includes(AGAINST_16), 'stoke picks Delicate, not Rough');
    assert.ok(!against.textContent.includes('"target":"8"'));
  });

  it('states a refusal, changing nothing', async () => {
    const controller = await running('iw-r-dagger');
    // The reason carries the "ask your GM" sentence, which the Preview voices as the GM's own fix.
    const reason = 'FABRICATE.App.Journal.Reason.IterativeExpressionInvalid';
    const ask = rendered(`${JOURNAL}.Refusal.AskGm`);
    const { localize } = globalThis.game.i18n;
    const restore = swapI18n({
      localize: (key) => (key === reason ? `${localize(key)} ${ask}` : localize(key)),
    });
    try {
      await press('warp');
    } finally {
      restore();
    }
    assert.ok(Boolean(dom.target.querySelector(CASE('refusal'))));
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.ok(mentions(notice.textContent, `${PREVIEW}.RefusalTitle`));
    assert.ok(mentions(notice.textContent, reason));
    assert.ok(mentions(notice.textContent, `${JOURNAL}.Refusal.GmFix`));
    assert.ok(
      notice.textContent.indexOf(`⟦${reason}⟧`) <
        notice.textContent.indexOf(`⟦${JOURNAL}.Refusal.GmFix⟧`),
      'the reason leads and the fix follows it'
    );
    assert.ok(
      !mentions(notice.textContent, `${JOURNAL}.Refusal.AskGm`),
      'the ask is voiced as the fix'
    );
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
    assert.equal(
      button.getAttribute('aria-label'),
      rendered(`${PREVIEW}.TakeBusy`, { action: labelOf('hammer') })
    );
    assert.ok(mentions(cardOf('hammer').textContent, `${PREVIEW}.CardRolling`));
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
