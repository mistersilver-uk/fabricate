/** The mounted Preview's ended face, mode and busy card, Produced, and a refused Start. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { unmount } from 'svelte';

import {
  $,
  announceAfterFocus,
  announcement,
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
  preview,
  running,
  segment,
  settle,
  wait,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

const HAMMER_MISS = ['hammer', 'failure'];

describe('the ended face', () => {
  it('ends a step in success, offers Next and focuses it', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(dom.target.querySelector(CASE('step-done'))));
    const end = $('[data-iterative-preview-end="success"]');
    assert.equal(end.getAttribute('tabindex'), '-1');
    assert.match(end.textContent, /Step 1 succeeded/);
    assert.match(end.textContent, /Success rule met: Shape ≥ 20\. The session that ended it/);
    assert.match(preview().textContent, /Nothing is produced\. Step 2 is next\./);
    assert.ok(!$('[data-iterative-preview-rest]'), 'a step with no rest states none');
    const next = $('[data-iterative-preview-next]');
    assert.equal(next.textContent.trim(), 'Start step 2');
    assert.ok(document.activeElement === next, 'focus on Next');
    assert.equal(
      dom.target.querySelectorAll('.fabricate-button.is-primary').length,
      1,
      'one primary'
    );
    assertLabelsHeld();
    await click(next, 'Next');
    assert.ok(Boolean(dom.target.querySelector(CASE('next-ready'))));
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
    assert.equal(
      $('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(),
      '20'
    );
  });

  it('states the rest that would follow a success, its name as authored, and never waits', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewRest') });
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(dom.target.querySelector(CASE('rest-end'))));
    const notice = $('[data-iterative-preview-end="success"] [data-iterative-preview-rest]');
    assert.ok(notice.classList.contains('is-success'), 'the success End carries the rest');
    assert.match(
      notice.textContent,
      /Success rule met: Shape ≥ 20\. The session that ended it: .+\. Then it rests 1 day \(Tempering\) before the result is ready\./
    );
    const next = $('[data-iterative-preview-next]');
    assert.ok(document.activeElement === next, 'Next is offered at once: the dry run never waits');
    await click(next, 'Next');
    assert.equal(hook('step'), '1');
  });

  it('finishes the recipe, listing what it produced, and focuses the end', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.ok(Boolean(dom.target.querySelector(CASE('finished'))));
    const end = $('[data-iterative-preview-end="success"]');
    assert.ok(document.activeElement === end, 'no Next, so focus on the end');
    assert.match(preview().textContent, /Produces Fine edge:/);
    const items = $('[data-iterative-preview-end-items]').querySelectorAll(
      ':scope [data-list-row]'
    );
    assert.deepEqual(
      [...items].map((row) => row.querySelector('.fabricate-list-row-name').textContent.trim()),
      ['1× Longsword', 'The crafter chooses one of…', 'gp']
    );
    assert.match(preview().textContent, /The recipe is complete\./);
    const produced = $('[data-iterative-preview-produced]');
    assert.match(produced.textContent, /Produced so far/);
    const rows = [...produced.querySelectorAll('[data-list-row]')].map((row) =>
      row.textContent.replaceAll(/\s+/g, ' ').trim()
    );
    assert.equal(rows.length, 3);
    assert.match(rows[0], /^1× Longsword Step 2$/);
    assert.match(rows[1], /The crafter chooses one of… .*1× Blade blank · 2× Iron bar · Step 2/);
    assert.match(rows[2], /15/);
    assert.ok(!$('[data-iterative-preview-next]'));
  });

  it('draws a result-macro line after the end items, runs no macro, and none while the feature is off', async () => {
    const executed = [];
    const previous = globalThis.fromUuid;
    Reflect.set(globalThis, 'fromUuid', async () => ({
      name: 'Quality from counters',
      execute: (...args) => {
        executed.push(args);
      },
    }));
    try {
      for (const [state, expected] of [
        ['previewMacro', 1],
        ['previewMacroOff', 0],
      ]) {
        await running('iw-r-longsword', { world: ironworks('workpiece', state) });
        await press(...HAMMER_HIT);
        await press(...HAMMER_HIT);
        await click($('[data-iterative-preview-next]'), 'Next');
        await click($('[data-iterative-preview-start]'), 'Start');
        await press(...HAMMER_HIT);
        await press(...HAMMER_HIT);
        await wait(0);
        const lines = preview().querySelectorAll(
          ':scope [data-iterative-preview-end-items] ~ [data-iterative-preview-macro-line]'
        );
        assert.equal(lines.length, expected, state);
        if (expected) {
          assert.match(
            lines[0].textContent.trim(),
            /^Quality from counters runs on Longsword and Blade blank with Shape 40, .*Qzx-Hidden-Fit 7731\./
          );
          assert.equal(lines[0].textContent.includes('Macro.lab'), false, 'no raw uuid');
        }
        unmount(dom.mounted);
        dom.mounted = null;
        dom.target.remove();
      }
      assert.deepEqual(executed, [], 'the dry run executed no macro');
    } finally {
      Reflect.set(globalThis, 'fromUuid', previous);
    }
  });

  it('fails a step, stating the rule and the finish line', async () => {
    await running('iw-r-dagger');
    for (let index = 0; index < 3; index += 1) await press(...HAMMER_MISS);
    assert.ok(Boolean(dom.target.querySelector(CASE('failed'))));
    const end = $('[data-iterative-preview-end="failure"]');
    assert.match(end.textContent, /Crafting failed/);
    assert.match(end.textContent, /Failure rule met: Integrity ≤ 0/);
    assert.match(preview().textContent, /Crafting failed\. Restart to try again\./);
    assert.match($('[data-iterative-preview-produced]').textContent, /1× Slag/);
    assert.match($('[data-iterative-preview-end-items]').textContent, /1× Slag/);
    assert.ok(document.activeElement === end, 'focus on the end');
  });
});

describe('the mode and the busy card', () => {
  it('keeps the mode at Roll without a usable check, whatever the controller holds', async () => {
    const { controller } = countedController();
    controller.chooseMode('choose');
    await openPreview('iw-r-rivet', {
      controller,
      world: ironworks('workpiece', 'previewNoCheck'),
    });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('mode'), 'roll');
  });

  it('starts each dry run on Roll, so Restart drops Choose', async () => {
    const { controller } = countedController();
    controller.chooseMode('choose');
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('mode'), 'roll', 'a new dry run');
    await segment('data-iterative-preview-mode-option', 'choose');
    assert.equal(hook('mode'), 'choose');
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('mode'), 'roll', 'Restart resets it');
  });

  it('refuses a second press of the busy card, and keeps the first', async () => {
    let calls = 0;
    let release;
    const rollCheck = () => {
      calls += 1;
      return new Promise((resolve) => {
        release = resolve;
      });
    };
    const controller = await running('iw-r-longsword', { rollCheck });
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    button.click();
    await settle();
    assert.equal(calls, 1, 'one roll in flight');
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
    assert.equal(controller.dryRun.requestCount, 1, 'one press taken');
    assert.match($('[data-iterative-preview-last="result"]').textContent, /Session 1 ·/);
  });

  it('reads any unknown mode as Roll', async () => {
    const { controller } = countedController();
    controller.chooseMode('choose');
    assert.equal(controller.mode, 'choose');
    controller.chooseMode('bogus');
    assert.equal(controller.mode, 'roll');
  });
});

describe('Produced, Actions taken and the end on every face', () => {
  const rowsOf = () => $('[data-iterative-sessions]').getAttribute('data-iterative-rows');
  const heading = () => $('[data-iterative-sessions]').textContent;

  it('keeps Produced and Actions taken on the running face and the ended one', async () => {
    await running('iw-r-longsword');
    assert.match(
      $('[data-iterative-preview-produced]').textContent,
      /Produced so far\s*Nothing yet\./
    );
    assert.match(heading(), /Actions taken[\s\S]*No actions taken yet\./);
    assert.doesNotMatch(heading(), /Choose an action/, 'the Preview’s own empty line');
    await press('stoke');
    assert.equal(rowsOf(), '1');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.equal(hook('phase'), 'ended');
    assert.equal(rowsOf(), '3', 'the ended step keeps its attempts');
    assert.match(heading(), /Actions taken/);
    assert.match($('[data-iterative-preview-produced]').textContent, /Produced so far/);
  });

  it('states the earlier attempts a long step has folded away', async () => {
    const controller = await running('iw-r-longsword');
    await press('stoke');
    const { dryRun } = controller;
    controller.dryRun = { ...dryRun, state: { ...dryRun.state, compacted: { attempts: 7 } } };
    await settle();
    assert.match($('[data-iterative-sessions]').textContent, /Attempts.EarlierMany/);
  });

  it('lists the finished recipe’s currency with its amount, in the end card as in Produced', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    const rows = [...$('[data-iterative-preview-end-items]').querySelectorAll('[data-list-row]')];
    assert.match(rows.at(-1).textContent, /15/, 'the purse’s amount');
    assert.match(rows.at(-1).textContent, /gp/);
  });

  it('draws a card’s effect line, and a Result’s tone and icon from its check', async () => {
    await running('iw-r-longsword');
    assert.equal(
      cardOf('stoke').querySelector('.workpiece-action-effect').textContent.trim(),
      'Heat +25, Integrity −1'
    );
    const read = () => {
      const notice = $('[data-iterative-preview-last="result"]');
      return [
        notice.getAttribute('data-notice-tone'),
        [...notice.querySelector(':scope > i').classList],
      ];
    };
    await press('stoke');
    let [tone, icon] = read();
    assert.equal(tone, 'info');
    assert.ok(icon.includes('fa-hand-back-fist'), 'a no-check press');
    await press(...HAMMER_HIT);
    [tone, icon] = read();
    assert.equal(tone, 'success');
    assert.ok(icon.includes('fa-dice-d20'), 'a checked press');
    await press(...HAMMER_MISS);
    [tone, icon] = read();
    assert.equal(tone, 'warning');
    assert.ok(icon.includes('fa-dice-d20'));
  });

  it('draws the end Notice’s tone and icon from how the step ended', async () => {
    const read = (kind) => {
      const notice = $(`[data-iterative-preview-end="${kind}"] .fab-notice`);
      return [
        notice.getAttribute('data-notice-tone'),
        [...notice.querySelector(':scope > i').classList],
      ];
    };
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    const [wonTone, wonIcon] = read('success');
    assert.equal(wonTone, 'success');
    assert.ok(wonIcon.includes('fa-flag-checkered'));
    unmount(dom.mounted);
    dom.target.remove();
    await running('iw-r-dagger');
    for (let index = 0; index < 3; index += 1) await press(...HAMMER_MISS);
    const [lostTone, lostIcon] = read('failure');
    assert.equal(lostTone, 'danger');
    assert.ok(lostIcon.includes('fa-heart-crack'));
  });

  it('draws each end row and each Produced row with its art or glyph, members and amount', async () => {
    await running('iw-r-longsword');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    const medallion = (row) => {
      const node = row.querySelector('[data-medallion]');
      return [node.getAttribute('data-medallion'), node.querySelector('img, i')];
    };
    for (const list of [
      '[data-iterative-preview-end-items]',
      '[data-iterative-preview-produced]',
    ]) {
      const rows = [...$(list).querySelectorAll('[data-list-row]')];
      assert.equal(rows.length, 3, list);
      const [component, choice, purse] = rows.map(medallion);
      assert.equal(component[0], 'image', list);
      assert.match(component[1].getAttribute('src'), /sword/, list);
      assert.equal(choice[0], 'glyph', list);
      assert.ok(choice[1].classList.contains('fa-layer-group'), list);
      assert.match(rows[1].textContent, /1× Blade blank · 2× Iron bar/, list);
      assert.ok(purse[1].classList.contains('fa-coins'), list);
      assert.match(
        rows[2].querySelector('.fabricate-list-row-quantity').textContent,
        /15 gp/,
        list
      );
    }
  });

  it('leaves focus on the character picker after a character change', async (t) => {
    await openPreview('iw-r-longsword');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await chooseCharacter('no-actor');
    await announceAfterFocus(t, announcement);
    assert.ok(document.activeElement === $('[data-iterative-preview-character]'));
  });

  it('declares both focus targets for keyboard focus, and the ended one focusable', async () => {
    await running('iw-r-dagger');
    for (let index = 0; index < 3; index += 1) await press(...HAMMER_MISS);
    const end = $('[data-iterative-preview-end="failure"]');
    assert.equal(end.getAttribute('tabindex'), '-1');
    assert.equal(end.getAttribute('data-keyboard-focus'), 'true');
  });

  it('pages from the first page again after Restart, as a new run’s sessions do', async () => {
    await running('iw-r-longsword');
    for (let index = 0; index < 6; index += 1) await press('stoke');
    await click($('[data-pagination-next]'), 'the pager’s next page');
    assert.equal($('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length, 1);
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await click($('[data-iterative-preview-start]'), 'Start');
    for (let index = 0; index < 6; index += 1) await press('stoke');
    assert.equal(
      $('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length,
      5,
      'the first page of the new run'
    );
  });
});

describe('a refused Start, the busy card and the pager’s reset', () => {
  it('moves focus to Start after a refused start, whatever held it', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    document.activeElement?.blur?.();
    assert.ok(document.activeElement === document.body, 'focus is nowhere');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean($('[data-iterative-preview-last="refusal"]')), 'the start was refused');
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
  });

  it('marks only the pressed card busy, whichever card it is', async () => {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    await running('iw-r-longsword', { rollCheck });
    await press('stoke');
    await press('stoke');
    const planish = openButton('planish');
    planish.focus();
    planish.click();
    await settle();
    const state = (id) => cardOf(id).getAttribute('data-iterative-card-state');
    assert.deepEqual(
      [state('planish'), state('hammer'), state('stoke')],
      ['busy', 'disabled', 'disabled']
    );
    release({ check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null });
    await settle();
  });

  it('clears the announcement as a reset starts, so the next one is read again', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    controller.announce('Simulation restarted.');
    assert.equal(controller.announcement, 'Simulation restarted.');
    controller.restart();
    assert.equal(controller.announcement, '', 'cleared before the next announcement');
    controller.announce(null);
    assert.equal(controller.announcement, '');
  });

  it('pages from the first page again on the next step', async () => {
    await running('iw-r-longsword');
    for (let index = 0; index < 4; index += 1) await press('stoke');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    assert.equal(hook('phase'), 'ended');
    assert.equal($('[data-iterative-sessions]').getAttribute('data-iterative-rows'), '6');
    await click($('[data-pagination-next]'), 'the pager’s next page');
    assert.equal($('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length, 1);
    await click($('[data-iterative-preview-next]'), 'Next');
    await click($('[data-iterative-preview-start]'), 'Start');
    for (let index = 0; index < 6; index += 1) await press('grind');
    assert.equal($('[data-iterative-sessions]').getAttribute('data-iterative-rows'), '6');
    assert.equal(
      $('[data-iterative-sessions]').querySelectorAll(':scope tbody tr').length,
      5,
      'the first page of the new step'
    );
  });
});
