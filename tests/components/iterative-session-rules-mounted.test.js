/**
 * The Sessions screen's Every session card, mounted over the real route model and library section:
 * writes as they are made, the argument list `commit` forwards, the empty states and a library newer
 * than this build.
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import { localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption, selectOptionValues } from '../helpers/select-control.js';
import { LAB_CIRCUMSTANCE_STATES } from '../view-lab/world/labIterativeCircumstances.js';

import {
  BARE,
  COOL_NOTE,
  EFFECT,
  ITERATIVE,
  LIBRARY,
  effect,
  sessionRulesSuite,
} from './iterative-session-rules-harness.js';

const suite = sessionRulesSuite();
const { $, $$, press, change, lastLibrary, persisted, rowIds, settle } = suite;
let ctx = null;
let target = null;
async function open(options = {}) {
  ctx = await suite.open(options);
  target = suite.target();
  return ctx;
}

describe('the Sessions screen: Every session', () => {
  it('draws Session supply, then Every session, then Statuses', async () => {
    await open();
    const order = $$(
      '[data-iterative-supply-card], [data-iterative-every-session-card], [data-iterative-statuses-card]'
    ).map((card) => card.getAttributeNames().find((name) => name.endsWith('-card')));
    assert.deepEqual(order, [
      'data-iterative-supply-card',
      'data-iterative-every-session-card',
      'data-iterative-statuses-card',
    ]);
    assert.equal(ctx.route.navCounts.sessionsCount, 4, 'two effects and two statuses');
  });

  describe('Every session', () => {
    it('draws always-open ordinal rows with no disclosure and no summary', async () => {
      await open();
      assert.deepEqual(rowIds('data-iterative-every-session'), ['cool', 'draw']);
      assert.equal($$('[data-iterative-every-session] [data-sortable-disclosure]').length, 0);
      assert.equal(
        $$('[data-iterative-every-session] .fabricate-sortable-list-body[hidden]').length,
        0,
        'every body is open'
      );
      assert.equal($(`${EFFECT('draw')} [data-counter-rule="0"]`) !== null, true);
      assert.ok(!$('[data-iterative-every-session-empty]'));
    });

    it('adds an effect that decrements the first counter, and removes it with no confirm', async () => {
      await open();
      await press('[data-iterative-add-every-session]');
      assert.equal(lastLibrary().everySession.at(-1).id, 'everySession');
      assert.deepEqual(lastLibrary().everySession.at(-1).target, {
        kind: 'counter',
        counterId: 'heat',
      });
      assert.deepEqual(rowIds('data-iterative-every-session'), ['cool', 'draw', 'everySession']);
      await press('[data-iterative-every-session-remove="everySession"]');
      assert.deepEqual(rowIds('data-iterative-every-session'), ['cool', 'draw']);
      assert.deepEqual(ctx.calls.dialogs, [], 'an effect needs no confirm');
    });

    it('names a row by its description, else its change in words, never its id', async () => {
      await open();
      const label = (id) => $(`${EFFECT(id)} [data-sortable-remove]`).getAttribute('aria-label');
      const [heat] = LIBRARY.counters;
      const [cool] = LIBRARY.everySession;
      assert.ok(
        label(cool.id).includes(
          rendered(`${ITERATIVE}.EffectSummarySubtract`, {
            counter: heat.label,
            amount: cool.amount,
          })
        ),
        'the change in words'
      );
      assert.ok(!label(cool.id).includes(cool.id), 'the stored id is not shown');
      const system = ctx.live.get('system');
      ctx.live.set('system', {
        ...system,
        iterative: {
          ...system.iterative,
          everySession: system.iterative.everySession.map((entry) =>
            entry.id === 'cool' ? { ...entry, description: COOL_NOTE } : entry
          ),
        },
      });
      await settle();
      assert.ok(label('cool').includes(COOL_NOTE));
      assert.ok(!mentions(label('cool'), `${ITERATIVE}.EffectSummarySubtract`), 'in place of it');
    });

    it('announces a delete and hands focus to the next row, the previous, then the adder', async () => {
      await open();
      await press('[data-iterative-every-session-remove="cool"]');
      assert.deepEqual(rowIds('data-iterative-every-session'), ['draw']);
      const [heat] = LIBRARY.counters;
      const [cool] = LIBRARY.everySession;
      assert.equal(
        $('[data-iterative-every-session-status]').textContent.trim(),
        rendered(`${ITERATIVE}.EverySession.Deleted`, {
          name: rendered(`${ITERATIVE}.EffectSummarySubtract`, {
            counter: heat.label,
            amount: cool.amount,
          }),
        })
      );
      assert.equal($('[data-iterative-every-session-status]').getAttribute('aria-live'), 'polite');
      assert.ok(
        document.activeElement === $(`${EFFECT('draw')} [data-sortable-remove]`),
        'focus lands on the next row'
      );
      await press('[data-iterative-every-session-remove="draw"]');
      assert.ok(
        document.activeElement === $('[data-iterative-add-every-session]'),
        'focus lands on the adder'
      );
    });

    it('hands focus to the row before when the last effect is deleted', async () => {
      await open();
      await press('[data-iterative-every-session-remove="draw"]');
      assert.ok(document.activeElement === $(`${EFFECT('cool')} [data-sortable-remove]`));
    });

    it('edits the operation, the counter and the amount, each through one write', async () => {
      await open();
      const radio = $(`${EFFECT('cool')} [data-iterative-every-session-op="set"] input`);
      radio.checked = true;
      radio.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
      assert.equal(persisted().everySession[0].op, 'set');
      chooseSelectOption(
        target,
        `${EFFECT('cool')} [data-iterative-every-session-counter]`,
        'integrity'
      );
      await settle();
      assert.deepEqual(persisted().everySession[0].target, {
        kind: 'counter',
        counterId: 'integrity',
      });
      await change(`${EFFECT('cool')} [data-iterative-amount]`, '3');
      assert.equal(persisted().everySession[0].amount, '3');
      assert.equal(ctx.calls.updates.length, 3);
      assert.equal(
        $(`${EFFECT('cool')} [data-iterative-amount]`).value,
        '3',
        'the field reads what was typed'
      );
    });

    it('adds an Only when rule and switches All and Any', async () => {
      await open();
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      assert.deepEqual(persisted().everySession[0].when.rules, [
        { source: 'counter', counterId: 'heat', op: '>=', value: 0 },
      ]);
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      const any = $(`${EFFECT('cool')} [data-counter-rules-combine="any"] input`);
      any.checked = true;
      any.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
      assert.equal(persisted().everySession[0].when.combine, 'any');
      await press(`${EFFECT('cool')} [data-counter-rule="1"] [data-rule-row-remove]`);
      await press(`${EFFECT('cool')} [data-counter-rule="0"] [data-rule-row-remove]`);
      assert.deepEqual(
        lastLibrary().everySession[0].when,
        { combine: 'any' },
        'an emptied Only when sends no rules key'
      );
    });

    it('offers Active status in an Only when rule, writes it, and marks no known status', async () => {
      await open();
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      const source = `${EFFECT('cool')} [data-counter-rule="0"] [data-counter-rule-source]`;
      assert.ok(selectOptionValues(target, source).includes('status'), 'Active status is offered');
      chooseSelectOption(target, source, 'status');
      await settle();
      $(`${EFFECT('cool')} [data-counter-rule-statuses]`).click();
      await settle();
      document
        .querySelector('.fabricate-set-picker-popover [role="option"][title="Roaring"]')
        .click();
      await settle();
      document.querySelector('[data-set-picker-apply]').click();
      await settle();
      assert.deepEqual(persisted().everySession[0].when.rules, [
        { source: 'status', op: 'in', statusIds: ['roaring'] },
      ]);
      assert.ok(
        !$(`${EFFECT('draw')} [data-issue-code]`),
        'a rule naming a known status is unmarked'
      );
    });

    it('offers the Circumstance source only while on, and no token buttons under the amount', async () => {
      const source = `${EFFECT('cool')} [data-counter-rule="0"] [data-counter-rule-source]`;
      await open({ library: LAB_CIRCUMSTANCE_STATES.circumstancesOn(structuredClone(LIBRARY)) });
      assert.deepEqual(
        $$(`${EFFECT('cool')} .fab-expr-token, ${EFFECT('cool')} [role="group"] button`),
        [],
        'the amount offers no quick-add tokens'
      );
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      assert.ok(selectOptionValues(target, source).includes('circumstance'));
      chooseSelectOption(target, source, 'circumstance');
      await settle();
      assert.deepEqual(persisted().everySession[0].when.rules, [
        { source: 'circumstance', op: 'in', circumstanceIds: [] },
      ]);
      assert.ok($(`${EFFECT('cool')} [data-counter-rule-circumstances]`));
    });

    it('offers no Circumstance source while off', async () => {
      const source = `${EFFECT('cool')} [data-counter-rule="0"] [data-counter-rule-source]`;
      await open({ library: LAB_CIRCUMSTANCE_STATES.circumstancesOff(structuredClone(LIBRARY)) });
      await press(`${EFFECT('cool')} [data-counter-rules-add] [data-rule-row-preset]`);
      assert.ok(!selectOptionValues(target, source).includes('circumstance'));
    });

    it('puts the description in the header line beside the number, above the effect', async () => {
      await open();
      const row = $(EFFECT('cool'));
      const description = row.querySelector('[data-iterative-every-session-description]');
      const effect = row.querySelector('[data-iterative-every-session-body]');
      assert.ok(Boolean(description));
      assert.ok(!effect.contains(description), 'it is not in the body');
      assert.ok(
        description.compareDocumentPosition(effect) & Node.DOCUMENT_POSITION_FOLLOWING,
        'it comes first'
      );
      assert.equal(
        description.closest('label').querySelector('span').textContent.trim(),
        localized(`${ITERATIVE}.EverySession.Description`)
      );
    });

    it('writes the description', async () => {
      await open();
      await change(
        `[data-iterative-every-session-description="cool"]`,
        'The piece cools between sessions.'
      );
      assert.equal(persisted().everySession[0].description, 'The piece cools between sessions.');
    });

    it('keeps the typed amount while a save is in flight', async () => {
      let release;
      await open({ hold: new Promise((resolve) => (release = resolve)) });
      const field = `${EFFECT('cool')} [data-iterative-amount]`;
      await change(field, '3');
      assert.equal($(field).value, '3', 'the field reads what was typed before the save lands');
      const system = ctx.live.get('system');
      const everySession = system.iterative.everySession.map((entry) =>
        entry.id === 'cool' ? { ...entry, amount: '2' } : entry
      );
      ctx.live.set('system', { ...system, iterative: { ...system.iterative, everySession } });
      await settle();
      assert.equal($(field).value, '3', 'an older echo does not rewind the field');
      release();
      await settle();
      assert.equal($(field).value, '3');
    });

    it('gives the amount back to the library when the save fails', async () => {
      const quiet = mock.method(console, 'error', () => {});
      try {
        await open({ fail: true });
        const field = `${EFFECT('cool')} [data-iterative-amount]`;
        await change(field, '3');
        assert.equal($(field).value, '1', 'a refused write does not leave the typed text');
      } finally {
        quiet.mock.restore();
      }
    });

    it('reorders the effects', async () => {
      await open();
      await press(`${EFFECT('cool')} [data-sortable-move="down"]`);
      assert.deepEqual(
        persisted().everySession.map((entry) => entry.id),
        ['draw', 'cool']
      );
      assert.deepEqual(rowIds('data-iterative-every-session'), ['draw', 'cool']);
    });

    it('marks a malformed amount and a counter the library lacks', async () => {
      await open({
        library: {
          ...LIBRARY,
          everySession: [
            effect('cool', { amount: '1 +' }),
            effect('lost', { target: { kind: 'counter', counterId: 'ghost' } }),
          ],
        },
      });
      assert.ok(Boolean($(`${EFFECT('cool')} [aria-invalid="true"]`)));
      assert.ok(
        Boolean($(`${EFFECT('lost')} [data-issue-code="iterativeUnknownCounter"]`)),
        'the missing counter is named'
      );
    });

    it('marks an amount reading a circumstance the list lacks, under the amount', async () => {
      const library = LAB_CIRCUMSTANCE_STATES.circumstancesOn(structuredClone(LIBRARY));
      library.everySession = [effect('cool', { amount: '@circumstance.ghost' })];
      await open({ library });
      const mark = $(
        `${EFFECT('cool')} .manager-iterative-amount [data-issue-code="iterativeUnknownCircumstance"]`
      );
      assert.equal(mark.textContent.trim(), localized(`${ITERATIVE}.FaultUnknownCircumstance`));
      assert.equal(
        $(`${EFFECT('cool')} [data-iterative-amount]`).getAttribute('aria-invalid'),
        'true'
      );
    });

    it('says so when there is nothing, and offers no adder without a counter', async () => {
      await open({ library: { ...BARE, statuses: undefined, counters: [] } });
      assert.ok(Boolean($('[data-iterative-every-session-empty]')));
      assert.equal($('[data-iterative-add-every-session]').disabled, true);
    });

    it('says so with no effects and still offers the adder while a counter exists', async () => {
      await open({ library: BARE });
      assert.ok(Boolean($('[data-iterative-every-session-empty]')));
      assert.equal($('[data-iterative-add-every-session]').disabled, false);
    });
  });

  it('shows neither card for a library newer than this build, and writes nothing', async () => {
    await open({ library: { ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION + 1 } });
    assert.ok(!$('[data-iterative-every-session-card]'));
    assert.ok(!$('[data-iterative-statuses-card]'));
    assert.ok(Boolean($('[data-iterative-unsupported-notice]')));
    assert.equal(ctx.route.navCounts.sessionsCount, null, 'the rail draws no count for it');
    assert.deepEqual(ctx.calls.updates, []);
  });
});
