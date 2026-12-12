// Mounted coverage for RunDetail's award face: an owed choice drawn as tiles, settled by confirm.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import { ALTERNATIVES, owedChoice, owedRun, text } from '../helpers/runDetailFixtures.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const KEY = 'FABRICATE.App.Journal.';
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-run-detail-award-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

/**
 * A journal whose settle answers as the reload would: `next` replaces the mounted run, and a
 * `refused` settle answers a refusal with the run unchanged.
 */
function settlingJournal(next, { refused = false } = {}) {
  const sent = [];
  return {
    sent,
    busyRunKey: '',
    async chooseAward(_run, request) {
      sent.push(request);
      if (refused) return { success: false, reason: 'operation-failed' };
      await harness.setProps({ run: next });
      return { success: true };
    },
  };
}

const tile = (target, id) => target.querySelector(`[data-award-alternative="${id}"] button`);
const confirmButton = (target) => target.querySelector('[data-award-confirm]');

async function settleTurns() {
  for (let turn = 0; turn < 6; turn += 1) await Promise.resolve();
  await new Promise((settle) => setTimeout(settle, 0));
}

describe('RunDetail award face', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('V&A 13: a disabled tile cannot be picked, and an unclaimable one states why', async () => {
    const alternatives = [
      { ...ALTERNATIVES[0], unclaimable: null },
      { ...ALTERNATIVES[1], unclaimable: 'unitMissing' },
    ];
    const choices = [owedChoice({ alternatives })];
    const target = await harness.mount({
      run: owedRun({ choices }),
      journal: settlingJournal(null),
    });
    const gold = tile(target, 'coin');
    assert.equal(gold.disabled, true);
    gold.click();
    await settleTurns();
    assert.equal(gold.getAttribute('aria-pressed'), 'false', 'a click adds no pick');
    assert.equal(confirmButton(target).disabled, true, 'nothing is picked yet');
    const reason = target.querySelector('[data-requirement-reason="coin"]');
    assert.equal(
      text(reason),
      localized(`${KEY}AwardChoice.Unclaimable.unitMissing`, { name: ALTERNATIVES[1].name })
    );
    assert.ok(gold.getAttribute('aria-describedby').includes(reason.id), 'the tile names why');
  });

  it('scenario "A player reaches the reward ceiling": unpicked tiles are disabled and a sentence says why', async () => {
    const target = await harness.mount({
      run: owedRun({ choices: [owedChoice({ count: 5 })] }),
      journal: settlingJournal(null),
    });
    tile(target, 'gem').click();
    await settleTurns();
    tile(target, 'coin').click();
    await settleTurns();
    assert.equal(tile(target, 'ore').disabled, true, 'a third pick is refused');
    const status = target.querySelector('[data-award-status]');
    assert.equal(status.getAttribute('role'), 'status');
    assert.equal(text(status), localized(`${KEY}AwardChoice.Ceiling`, { picked: 2, count: 2 }));
    for (const id of ['gem', 'coin', 'ore']) {
      assert.ok(tile(target, id).getAttribute('aria-describedby').includes(status.id), id);
    }
    tile(target, 'gem').click();
    await settleTurns();
    assert.equal(tile(target, 'ore').disabled, false, 'unpicking one reopens the rest');
  });

  it('words the kicker by strategy and the confirm by how many tiles are picked', async () => {
    const rolled = owedChoice({ countRoll: { formula: '1d4' }, count: 1, ceiling: 3 });
    const kickers = [
      [
        owedChoice({ count: 1, ceiling: 3 }),
        localized(`${KEY}AwardChoice.ChooseUpTo`, { count: 3 }),
      ],
      [owedChoice({ awardStrategy: 'anyOne' }), localized(`${KEY}AwardChoice.ChooseOne`)],
      [
        rolled,
        localized(`${KEY}AwardChoice.ChooseUpToRolled`, { count: 3, rolled: 1, formula: '1d4' }),
      ],
    ];
    for (const [choice, kicker] of kickers) {
      const view = await harness.mount({
        run: owedRun({ choices: [choice] }),
        journal: settlingJournal(null),
      });
      assert.ok(view.textContent.includes(kicker), kicker);
      harness.remount();
    }
    const roomy = owedRun({ choices: [owedChoice({ count: 1, ceiling: 3 })] });
    const target = await harness.mount({ run: roomy, journal: settlingJournal(null) });
    const label = () => text(confirmButton(target));
    assert.equal(label(), localized(`${KEY}AwardChoice.ClaimNone`));
    tile(target, 'coin').click();
    await settleTurns();
    assert.equal(label(), localized(`${KEY}AwardChoice.ClaimOne`, { name: ALTERNATIVES[1].name }));
    tile(target, 'gem').click();
    await settleTurns();
    assert.equal(label(), localized(`${KEY}AwardChoice.ClaimMany`, { count: 2 }));
  });

  it('V&A 13: under any one of another press moves the pick and no tile is disabled', async () => {
    const choices = [owedChoice({ awardStrategy: 'anyOne', ceiling: 1 })];
    const target = await harness.mount({
      run: owedRun({ choices }),
      journal: settlingJournal(null),
    });
    tile(target, 'gem').click();
    await settleTurns();
    tile(target, 'coin').click();
    await settleTurns();
    assert.equal(tile(target, 'gem').getAttribute('aria-pressed'), 'false', 'the pick moved');
    assert.equal(tile(target, 'coin').getAttribute('aria-pressed'), 'true');
    assert.ok(['gem', 'coin', 'ore'].every((id) => !tile(target, id).disabled));
  });

  it('V&A 13: confirm sends one settle and moves focus to the claimed heading, never the document', async () => {
    const journal = settlingJournal(owedRun({ choices: [] }));
    const target = await harness.mount({ run: owedRun(), journal });
    tile(target, 'coin').click();
    await settleTurns();
    const confirm = confirmButton(target);
    assert.ok(confirm.classList.contains('is-primary'), "confirm is the stage's primary");
    confirm.focus();
    confirm.click();
    await settleTurns();
    await settleTurns();
    assert.deepEqual(journal.sent, [{ choiceId: 'pick', picks: ['coin'] }]);
    const claimed = target.querySelector('[data-award-claimed]');
    assert.ok(Boolean(claimed), 'the claimed notice renders');
    assert.ok(document.activeElement === claimed, 'focus is on the claimed notice');
    const notice = claimed.querySelector('[data-award-outcome="claimed"]');
    assert.equal(notice.dataset.noticeTone, 'success', 'a state that just happened is a Notice');
    assert.ok(mentions(notice.textContent, `${KEY}AwardChoice.Claimed`));
    assert.ok(notice.textContent.includes(ALTERNATIVES[1].name), 'it names what was claimed');
    assert.ok(notice.textContent.includes(ALTERNATIVES[1].amountText), 'and how much');
  });

  it('a choice closed with nothing claimable reads as closed without a reward, never claimed', async () => {
    const alternatives = ALTERNATIVES.map((entry) => ({ ...entry, unclaimable: 'unitMissing' }));
    const journal = settlingJournal(owedRun({ choices: [] }));
    const target = await harness.mount({
      run: owedRun({ choices: [owedChoice({ alternatives })] }),
      journal,
    });
    assert.equal(text(confirmButton(target)), localized(`${KEY}AwardChoice.Forfeit`));
    confirmButton(target).click();
    await settleTurns();
    await settleTurns();
    assert.deepEqual(journal.sent, [{ choiceId: 'pick', picks: [] }]);
    const notice = target.querySelector(
      ':scope [data-award-claimed] [data-award-outcome="forfeited"]'
    );
    assert.ok(mentions(notice.textContent, `${KEY}AwardChoice.ClosedEmpty`));
    assert.ok(!mentions(notice.textContent, `${KEY}AwardChoice.Claimed`));
  });

  it('a held pick that becomes unclaimable stops counting, so the face never dead-ends', async () => {
    const target = await harness.mount({ run: owedRun(), journal: settlingJournal(null) });
    tile(target, 'gem').click();
    await settleTurns();
    tile(target, 'coin').click();
    await settleTurns();
    assert.equal(tile(target, 'ore').disabled, true, 'two picks hold the ceiling');
    const coinGone = ALTERNATIVES.map((entry) => ({
      ...entry,
      unclaimable: entry.id === 'coin' ? 'unitMissing' : null,
    }));
    await harness.setProps({ run: owedRun({ choices: [owedChoice({ alternatives: coinGone })] }) });
    await settleTurns();
    assert.equal(tile(target, 'coin').getAttribute('aria-pressed'), 'false', 'the pick is dropped');
    assert.equal(tile(target, 'ore').disabled, false, 'and no longer holds the ceiling');
    const noneLeft = ALTERNATIVES.map((entry) => ({ ...entry, unclaimable: 'unitMissing' }));
    await harness.setProps({ run: owedRun({ choices: [owedChoice({ alternatives: noneLeft })] }) });
    await settleTurns();
    assert.equal(confirmButton(target).disabled, false, 'closing without a reward stays open');
  });

  it("a refused confirm drops the choice's picks", async () => {
    const journal = settlingJournal(null, { refused: true });
    const target = await harness.mount({ run: owedRun(), journal });
    tile(target, 'gem').click();
    await settleTurns();
    confirmButton(target).click();
    await settleTurns();
    await settleTurns();
    assert.equal(journal.sent.length, 1);
    assert.equal(tile(target, 'gem').getAttribute('aria-pressed'), 'false');
    assert.equal(confirmButton(target).disabled, true, 'nothing is picked to send again');
  });

  it('a run awaiting recovery draws no tiles, whatever choices it still lists', async () => {
    const target = await harness.mount({
      run: { ...owedRun(), recoveryEvidence: { required: true, effects: [] } },
      journal: settlingJournal(null),
    });
    assert.ok(!target.querySelector('[data-award-face]'), 'no face over an uncertain settle');
  });

  it('after a settle with another choice owed, focus moves to that choice', async () => {
    const second = owedChoice({ choiceId: 'second', stepIndex: 1 });
    const journal = settlingJournal(owedRun({ choices: [second] }));
    const target = await harness.mount({
      run: owedRun({ choices: [owedChoice(), second] }),
      journal,
    });
    const [, nextConfirm] = target.querySelectorAll('[data-award-confirm]');
    assert.ok(!nextConfirm.classList.contains('is-primary'), 'one primary for the stage');
    tile(target, 'gem').click();
    await settleTurns();
    confirmButton(target).click();
    await settleTurns();
    await settleTurns();
    const focused = document.activeElement;
    assert.ok(Boolean(focused?.closest?.('[data-award-choice-id="second"]')), 'focus moved on');
  });

  it('a viewer who is neither owner nor GM reads the tiles and has no confirm', async () => {
    const target = await harness.mount({
      run: owedRun({ blocker: 'notOwner' }),
      journal: settlingJournal(null),
    });
    assert.ok(Boolean(target.querySelector(':scope [data-award-alternative="gem"] [role="img"]')));
    assert.ok(!tile(target, 'gem'), 'no pressable tile');
    assert.ok(!confirmButton(target), 'no confirm');
    assert.equal(
      text(target.querySelector('[data-award-blocker]')),
      localized(`${KEY}AwardChoice.ReadOnly`)
    );
  });

  it('with no GM connected the face states active-gm-missing and keeps the choice', async () => {
    const target = await harness.mount({
      run: owedRun({ blocker: 'active-gm-missing' }),
      journal: settlingJournal(null),
    });
    tile(target, 'gem').click();
    await settleTurns();
    assert.equal(confirmButton(target).disabled, true);
    const blocker = target.querySelector('[data-award-blocker="active-gm-missing"]');
    assert.equal(text(blocker), localized(`${KEY}Actions.AuthorityUnavailable`));
  });
});
