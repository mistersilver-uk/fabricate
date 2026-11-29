/**
 * The cards' Action Materials (issue 3070, D-6): what each card draws of its materials, the
 * option each one uses and what the press sends, the card's `materials` and `setup` notes over the
 * lab's material states, and the used-up chips a session row names.
 */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import {
  materialChoices,
  materialViews,
} from '../../src/ui/presenters/iterative/iterativeMaterials.js';
import { materialJudge } from '../../src/ui/presenters/iterative/iterativeMaterialStock.js';
import {
  WORKPIECE_GM,
  installWorkpieceEnv,
  workpieceActor,
  workpieceLocalize as localize,
  workpieceModel,
} from '../helpers/iterativeJournalListing.js';

const BASIS = Object.freeze({ componentIds: null, unitIds: null, currencyEnabled: true });
const component = (id, componentId, quantity, name = componentId) => ({
  id,
  match: { type: 'component', componentId },
  quantity,
  needed: quantity,
  name,
  label: `${name} ×${quantity}`,
  art: '',
  icon: 'fas fa-cube',
});
const coins = (id, amount) => ({
  id,
  match: { type: 'currency', unit: 'gp', amount },
  quantity: 1,
  needed: 1,
  name: 'Gold',
  label: `${amount} Gold`,
  art: '',
  icon: 'fas fa-coins',
});

/** A judge over `held` by component id and a purse of `purse` gold read together. */
const judgeOf = (held, purse = 0) =>
  materialJudge(
    {
      held: (id) => held[id] ?? 0,
      affords: (spends) => spends.reduce((total, spend) => total + spend.amount, 0) <= purse,
    },
    BASIS
  );

const card = (...materials) => ({ actionId: 'stoke', name: 'Stoke the forge', materials });
const views = (materials, judge, extra = {}) =>
  materialViews({ card: card(...materials), judge, localize, ...extra });
const optionOf = (choice, id) => choice.options.find((option) => option.id === id);

const FUEL = {
  id: 'fuel',
  options: [component('coal', 'coal', 1), component('charcoal', 'charcoal', 2)],
};
const BED = { id: 'bed', options: [component('charcoal', 'charcoal', 1)] };

describe('a material with several options is a choice', () => {
  test('it starts at the first covered option, with what is held', () => {
    const [fuel] = views([FUEL], judgeOf({ coal: 2, charcoal: 3 }));
    assert.equal(fuel.selectedId, 'coal');
    assert.equal(fuel.ariaLabel, 'Which to use for Stoke the forge');
    assert.deepEqual(
      fuel.options.map((option) => [option.id, option.disabled, option.reason]),
      [
        ['coal', false, ''],
        ['charcoal', false, ''],
      ]
    );
    assert.equal(fuel.held('charcoal'), 3);
    assert.equal(fuel.candidateReading({ option: fuel.options[1], held: 3 }), '3 held');
  });

  test('an option short of its need is disabled and says why, and the next covered is chosen', () => {
    const [fuel] = views([FUEL], judgeOf({ coal: 0, charcoal: 4 }));
    assert.equal(fuel.selectedId, 'charcoal');
    const coal = optionOf(fuel, 'coal');
    assert.deepEqual([coal.disabled, coal.reason], [true, 'Not enough held']);
  });

  test('a pick stays while covered, and falls back when it is not', () => {
    const judge = judgeOf({ coal: 2, charcoal: 3 });
    assert.equal(views([FUEL], judge, { picks: { fuel: 'charcoal' } })[0].selectedId, 'charcoal');
    const short = judgeOf({ coal: 2, charcoal: 1 });
    assert.equal(views([FUEL], short, { picks: { fuel: 'charcoal' } })[0].selectedId, 'coal');
  });

  test('no covered option shows no choice', () => {
    const [fuel] = views([FUEL], judgeOf({}));
    assert.equal(fuel.selectedId, '');
    assert.ok(fuel.options.every((option) => option.disabled));
  });

  test('a busy or disabled card disables every option', () => {
    const [fuel] = views([FUEL], judgeOf({ coal: 2, charcoal: 3 }), { disabled: true });
    assert.ok(fuel.options.every((option) => option.disabled));
    assert.equal(optionOf(fuel, 'coal').reason, '', 'a covered option gives no reason');
  });

  test('several choices on one card are each numbered', () => {
    const other = { ...FUEL, id: 'flux' };
    const entries = views([FUEL, other], judgeOf({ coal: 4, charcoal: 4 }));
    assert.deepEqual(
      entries.map((entry) => entry.ariaLabel),
      ['Which to use for Stoke the forge (1 of 2)', 'Which to use for Stoke the forge (2 of 2)']
    );
  });
});

describe('two materials sharing one component claim it from each other', () => {
  const first = {
    id: 'first',
    options: [component('coal', 'coal', 1), component('char', 'charcoal', 1)],
  };
  const second = {
    id: 'second',
    options: [component('coal', 'coal', 1), component('char', 'charcoal', 1)],
  };

  test('the later material takes what the earlier one leaves', () => {
    const [a, b] = views([first, second], judgeOf({ coal: 1, charcoal: 1 }));
    assert.deepEqual([a.selectedId, b.selectedId], ['coal', 'char']);
    assert.deepEqual(
      [optionOf(a, 'char').disabled, optionOf(b, 'coal').disabled],
      [true, true],
      'each option the other card material claims is disabled'
    );
    assert.deepEqual([a.claimed('char'), b.claimed('coal')], [1, 1]);
    assert.deepEqual([a.claimed('coal'), b.claimed('char')], [0, 0]);
  });

  test('stock for one leaves the second short', () => {
    const one = { id: 'one', options: [component('coal', 'coal', 1)] };
    const two = { id: 'two', options: [component('coal', 'coal', 1)] };
    const [a, b] = views([one, two], judgeOf({ coal: 1 }));
    assert.deepEqual([a.short, b.short], [false, true]);
    assert.deepEqual(
      materialChoices([one, two], judgeOf({ coal: 1 })),
      [{ materialId: 'one', optionId: 'coal' }],
      'only the covered material has a choice to send'
    );
  });
});

describe('a currency option reads affordability only', () => {
  const mixed = { id: 'fee', options: [component('coal', 'coal', 1), coins('gold', 5)] };

  test('an affordable one is held once, enabled, with no reading', () => {
    const [fee] = views([mixed], judgeOf({ coal: 0 }, 5));
    const gold = optionOf(fee, 'gold');
    assert.deepEqual([gold.needed, fee.held('gold'), gold.disabled], [1, 1, false]);
    assert.equal(fee.candidateReading({ option: gold, held: fee.held('gold') }), '');
    assert.equal(fee.selectedId, 'gold');
  });

  test('an unaffordable one holds none, is disabled and reads "Not enough"', () => {
    const [fee] = views([mixed], judgeOf({ coal: 0 }, 4));
    const gold = optionOf(fee, 'gold');
    assert.deepEqual([fee.held('gold'), gold.disabled, gold.reason], [0, true, 'Not enough']);
    assert.equal(fee.candidateReading({ option: gold, held: 0 }), 'Not enough');
  });

  test('two currency materials affordable singly but not together', () => {
    const toll = { id: 'toll', options: [coins('dear', 6)] };
    const fare = { id: 'fare', options: [coins('dear', 6), coins('cheap', 2)] };
    const [tollView, fareView] = views([toll, fare], judgeOf({}, 8));
    assert.equal(tollView.short, false);
    assert.deepEqual(
      [optionOf(fareView, 'dear').disabled, optionOf(fareView, 'dear').reason],
      [true, 'Not enough']
    );
    assert.equal(optionOf(fareView, 'cheap').disabled, false);
    assert.equal(fareView.selectedId, 'cheap');
  });
});

describe('a material with one option is a chip', () => {
  test('a component reads its quantity and what is held, danger when short', () => {
    assert.deepEqual(views([BED], judgeOf({ charcoal: 3 })), [
      { id: 'bed', label: 'charcoal ×1 · 3 held', short: false, selectedId: 'charcoal' },
    ]);
    assert.equal(views([BED], judgeOf({ charcoal: 0 }))[0].short, true);
  });

  test('a currency chip reads its amount alone', () => {
    const [fee] = views([{ id: 'fee', options: [coins('gold', 5)] }], judgeOf({}, 5));
    assert.equal(fee.label, '5 Gold');
  });
});

describe('the cards over the lab material states', () => {
  before(installWorkpieceEnv);
  const stoke = (iterative, holdings, options = {}) =>
    workpieceModel('iterative-cards', {
      iterative,
      actor: workpieceActor(holdings),
      ...options,
    }).iterative.cards.find((entry) => entry.actionId === 'stoke');

  test('covered: enabled, its materials named, and the hazard still the note', () => {
    const card = stoke('materials', { 'iw-coal': 2, 'iw-charcoal': 3 });
    assert.equal(card.enabled, true);
    assert.equal(card.note, 'hazard');
    assert.deepEqual(
      card.materials[0].options.map((option) => option.label),
      ['Coal ×1', 'Charcoal ×2']
    );
    assert.equal(card.noCost, false);
  });

  test('short: the materials note names what is needed and what is carried', () => {
    const card = stoke('materialsShort', {});
    assert.deepEqual(
      [card.enabled, card.note, card.reason],
      [false, 'materials', 'material-short']
    );
    assert.equal(card.noteText, 'Needs Coal ×1 or Charcoal ×2; Akra carries 0 Coal and 0 Charcoal');
    assert.equal(card.noteTone, 'danger');
  });

  test('a component the system lacks is the setup note', () => {
    const card = stoke('materialsGone', { 'iw-coal': 2 });
    assert.deepEqual(
      [card.enabled, card.note, card.reason],
      [false, 'setup', 'material-unavailable']
    );
  });

  test('a redacted run names no material or component', () => {
    const model = workpieceModel('iterative-redacted', {
      iterative: 'materialsShort',
      actor: workpieceActor({}),
      hidden: ['iw-r-veiled'],
    });
    assert.equal(model.iterative.redacted, true);
    const card = model.iterative.cards.find((entry) => entry.actionId === 'stoke');
    assert.deepEqual(card.materials, []);
    assert.equal(card.note, 'materials');
    assert.equal(card.noteText, 'Akra doesn’t carry what this action uses up');
    assert.doesNotMatch(JSON.stringify(model.iterative.cards), /Coal|Charcoal|iw-coal/);
  });

  test('a GM reads the same materials', () => {
    const card = stoke('materials', { 'iw-coal': 2 }, { viewer: WORKPIECE_GM });
    assert.equal(card.materials.length, 1);
  });
});

describe('what a session used up', () => {
  before(installWorkpieceEnv);
  const COAL_USED = Object.freeze({
    materialId: 'fuel',
    optionId: 'coal',
    match: { type: 'component', componentId: 'iw-coal' },
    quantity: 1,
  });
  const GOLD_USED = Object.freeze({
    materialId: 'fee',
    optionId: 'gold',
    match: { type: 'currency', unit: 'gp' },
    quantity: 5,
  });
  const used = (rows) => (run) => {
    const step = run.steps[run.currentStepIndex ?? 0] ?? run.steps.at(-1);
    step.iterative.log.at(-1).used = structuredClone(rows);
  };

  test('a session row names each material through its match, with no material id', () => {
    const model = workpieceModel('iterative-cards', {
      iterative: 'materials',
      mutate: used([COAL_USED, GOLD_USED]),
    });
    const [row] = model.iterative.sessions;
    assert.deepEqual(row.used, [
      { materialId: 'fuel', label: 'Coal ×1' },
      { materialId: 'fee', label: '5 gp' },
    ]);
    assert.equal(model.iterative.usedMaterials, true);
  });

  test('a step that used nothing says so', () => {
    const model = workpieceModel('iterative-cards', { iterative: 'materials' });
    assert.deepEqual(model.iterative.sessions[0].used, []);
    assert.equal(model.iterative.usedMaterials, false);
  });

  test('folded attempts that used a material still count', () => {
    const model = workpieceModel('iterative-cards', {
      iterative: 'materials',
      mutate: (run) => {
        run.steps[0].iterative.compacted = {
          attempts: 0,
          sessions: 0,
          paid: [],
          changed: [],
          used: [{ ...COAL_USED, total: 2 }],
        };
      },
    });
    assert.equal(model.iterative.usedMaterials, true);
  });

  test('a redacted run names nothing it used up', () => {
    const model = workpieceModel('iterative-redacted', {
      iterative: 'materials',
      hidden: ['iw-r-veiled'],
      mutate: used([COAL_USED]),
    });
    assert.deepEqual(model.iterative.sessions[0].used, []);
  });

  test('a closed record names its used rows from the live catalogue', () => {
    const model = workpieceModel('iterative-record', {
      iterative: 'materials',
      mutate: used([COAL_USED]),
    });
    assert.deepEqual(model.iterative.sessions[0].used, [{ materialId: 'fuel', label: 'Coal ×1' }]);
  });
});
