/**
 * The cards' Action Materials: what each card draws of its materials, the
 * option each one uses and what the press sends, the card's `materials` and `setup` notes over the
 * lab's material states, and the used-up chips a session row names.
 */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import {
  materialChoices,
  materialNeeds,
  materialViews,
  namedMaterials,
} from '../../src/ui/presenters/iterative/iterativeMaterials.js';
import {
  cardMaterialJudge,
  materialJudge,
  materialNames,
  materialStock,
} from '../../src/ui/presenters/iterative/iterativeMaterialStock.js';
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
      fuel.options.map((option) => [option.id, option.label, option.disabled, option.reason]),
      [
        ['coal', 'coal', false, ''],
        ['charcoal', 'charcoal', false, ''],
      ],
      'a component reads its name'
    );
    assert.deepEqual(
      fuel.options.map((option) => option.badge),
      ['2/1', '3/2'],
      'and a chip of what is held over what is needed'
    );
  });

  test('an option short of its need is disabled and says why, and the next covered is chosen', () => {
    const [fuel] = views([FUEL], judgeOf({ coal: 0, charcoal: 4 }));
    assert.equal(fuel.selectedId, 'charcoal');
    const coal = optionOf(fuel, 'coal');
    assert.deepEqual([coal.disabled, coal.badge], [true, '0/1']);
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

  test('a saving card disables every option, and says nothing more of a covered one', () => {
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
    assert.deepEqual(
      [optionOf(a, 'char').badge, optionOf(b, 'coal').badge],
      ['1/1', '1/1'],
      'what is held is read whole, whatever the other material claims'
    );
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
    assert.deepEqual([gold.needed, gold.badge, gold.disabled], [1, '', false]);
    assert.equal(fee.selectedId, 'gold');
  });

  test('an unaffordable one holds none, is disabled and reads "Not enough"', () => {
    const [fee] = views([mixed], judgeOf({ coal: 0 }, 4));
    const gold = optionOf(fee, 'gold');
    assert.deepEqual([gold.badge, gold.disabled, gold.reason], ['', true, 'Not enough']);
    assert.equal(gold.label, '5 Gold', 'a currency option keeps its amount');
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
  test('a component reads its name and what is held over what is needed, danger when short', () => {
    assert.deepEqual(views([BED], judgeOf({ charcoal: 3 })), [
      { id: 'bed', label: 'charcoal 3/1', short: false, selectedId: 'charcoal' },
    ]);
    assert.equal(views([BED], judgeOf({ charcoal: 0 }))[0].short, true);
  });

  test('a component the system lacks reads its label alone, never short', () => {
    const judge = materialJudge(
      { held: () => 0, affords: () => true },
      { ...BASIS, componentIds: new Set(['coal']) }
    );
    assert.deepEqual(views([BED], judge), [
      { id: 'bed', label: 'charcoal ×1', short: false, selectedId: '' },
    ]);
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
    const [row] = model.iterative.attempts;
    assert.deepEqual(row.used, [
      { materialId: 'fuel', label: 'Coal ×1' },
      { materialId: 'fee', label: '5 gp' },
    ]);
    assert.equal(model.iterative.usedMaterials, true);
  });

  test('a step that used nothing says so', () => {
    const model = workpieceModel('iterative-cards', { iterative: 'materials' });
    assert.deepEqual(model.iterative.attempts[0].used, []);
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
    assert.deepEqual(model.iterative.attempts[0].used, []);
  });

  test('a step counts an attempt that used a material, the first or the last of its log', () => {
    for (const at of [0, -1]) {
      const model = workpieceModel('iterative-sessions', {
        iterative: 'materials',
        mutate: (run) => {
          const step = run.steps[run.currentStepIndex ?? 0] ?? run.steps.at(-1);
          step.iterative.log.at(at).used = structuredClone([COAL_USED]);
        },
      });
      assert.ok(model.iterative.attempts.length > 1, 'the step logged several attempts');
      assert.equal(model.iterative.usedMaterials, true, `log entry ${at}`);
    }
  });

  test('a closed record knows its step used a material', () => {
    const model = workpieceModel('iterative-record', {
      iterative: 'materials',
      mutate: used([COAL_USED]),
    });
    assert.equal(model.iterative.usedMaterials, true);
  });

  test('a closed record names its used rows from the live catalogue', () => {
    const model = workpieceModel('iterative-record', {
      iterative: 'materials',
      mutate: used([COAL_USED]),
    });
    assert.deepEqual(model.iterative.attempts[0].used, [{ materialId: 'fuel', label: 'Coal ×1' }]);
  });
});

describe('the stock and the judge a run’s materials are read against', () => {
  const spends = [{ amount: 1 }, { amount: 2 }];
  const purse = (alone, together) =>
    materialStock({ affords: () => alone, affordsTogether: () => together });

  test('the tallies are read once, and only when a component is asked for', () => {
    let reads = 0;
    const stock = materialStock({
      snapshot: () => {
        reads += 1;
        return { componentTallies: () => ({ quantityByComponentId: new Map([['coal', 3]]) }) };
      },
      system: {},
    });
    assert.equal(reads, 0, 'a run that asks nothing builds no snapshot');
    assert.deepEqual([stock.held('coal'), stock.held('coal'), stock.held('peat')], [3, 3, 0]);
    assert.equal(reads, 1);
  });

  test('currency is affordable when each spend is alone and all of them together', () => {
    assert.equal(purse(true, true).affords(spends), true);
    assert.equal(purse(false, true).affords(spends), false, 'one spend short alone');
    assert.equal(purse(true, false).affords(spends), false, 'short together');
    assert.equal(purse(true, true).affords([]), true, 'no spend is affordable');
    assert.equal(materialStock({ affords: () => true }).affords(spends), true, 'no joint probe');
  });

  test('an option the system cannot name, or whose currency is off, is covered by nothing', () => {
    const rich = { held: () => 9, affords: () => true };
    const silver = { ...coins('silver', 2), match: { type: 'currency', unit: 'sp', amount: 2 } };
    const judge = (basis) => materialJudge(rich, { ...BASIS, ...basis });
    const off = judge({ currencyEnabled: false });
    assert.equal(off.available(coins('gold', 5)), false);
    assert.equal(off.available(component('c', 'coal', 1)), true);
    assert.equal(off.cover(FUEL, coins('gold', 5), []).covers, false);
    const units = judge({ unitIds: new Set(['sp']) });
    assert.deepEqual([units.available(coins('gold', 5)), units.available(silver)], [false, true]);
    const catalogue = judge({ componentIds: new Set(['coal']) });
    assert.equal(catalogue.available(component('p', 'peat', 1)), false);
    assert.equal(catalogue.available(FUEL.options[0]), true);
    assert.deepEqual(judge({}).cover(FUEL, coins('gold', 5), []), { covers: true, held: 5 });
  });

  test('the card judge reads the system’s currency units, not the world’s', () => {
    const judge = cardMaterialJudge({
      stock: { held: () => 0, affords: () => true },
      system: { requirements: { currency: { enabled: true } } },
      currencyUnits: [{ id: 'sp' }],
    });
    const silver = { ...coins('silver', 2), match: { type: 'currency', unit: 'sp', amount: 2 } };
    assert.equal(judge.available(coins('gold', 5)), false, 'gp is not among its units');
    assert.equal(judge.available(silver), true);
  });

  test('a unit is named and iconed through the system’s ladder, else by its id', () => {
    const names = materialNames({
      mapResult: () => ({}),
      currencyUnits: () => [{ id: 'gp', label: 'Gold', icon: 'fa-solid fa-sack' }],
      localize,
    });
    assert.deepEqual(
      [names.unit('gp'), names.unitIcon('gp'), names.unit('xx')],
      ['Gold', 'fa-solid fa-sack', 'xx']
    );
    assert.equal(names.component('peat').name, 'Unknown Component');
  });

  test('each option is named for the viewer with its quantity, art and icon', () => {
    const names = materialNames({
      mapResult: () => ({ name: 'Coal', img: 'coal.webp' }),
      currencyUnits: () => [{ id: 'gp', label: 'Gold', icon: 'fa-solid fa-sack' }],
      localize,
    });
    const action = {
      materials: [
        {
          id: 'fee',
          options: [
            { id: 'gold', quantity: 3, match: { type: 'currency', unit: 'gp', amount: 5 } },
            { id: 'coal', quantity: 2, match: { type: 'component', componentId: 'coal' } },
          ],
        },
      ],
    };
    const [fee] = namedMaterials(action, names, localize);
    const read = ({ id, label, name, needed, icon, art }) => ({
      id,
      label,
      name,
      needed,
      icon,
      art,
    });
    assert.deepEqual(fee.options.map(read), [
      { id: 'gold', label: '5 Gold', name: 'Gold', needed: 1, icon: 'fa-solid fa-sack', art: '' },
      {
        id: 'coal',
        label: 'Coal ×2',
        name: 'Coal',
        needed: 2,
        icon: 'fas fa-cube',
        art: 'coal.webp',
      },
    ]);
  });
});

describe('what the cards draw beside the claims of other materials', () => {
  const lone = (id, componentId, quantity) => ({
    id,
    options: [component(`${id}-option`, componentId, quantity)],
  });

  test('a claim is the quantity an earlier material takes, not a count of picks', () => {
    const [heavy, light] = views(
      [lone('heavy', 'charcoal', 2), lone('light', 'charcoal', 1)],
      judgeOf({ charcoal: 2 })
    );
    assert.deepEqual([heavy.short, light.short], [false, true]);
  });

  test('a chip reads what is held, not what the other materials leave', () => {
    const [first, second] = views(
      [lone('one', 'coal', 1), lone('two', 'coal', 1)],
      judgeOf({ coal: 1 })
    );
    assert.deepEqual([first.label, second.label], ['coal 1/1', 'coal 1/1']);
    assert.deepEqual([first.short, second.short], [false, true]);
  });

  test('a short chip has no option selected', () => {
    assert.deepEqual(views([BED], judgeOf({ charcoal: 0 }))[0], {
      id: 'bed',
      label: 'charcoal 0/1',
      short: true,
      selectedId: '',
    });
  });

  test('a card with no judge draws no material', () => {
    assert.deepEqual(views([FUEL], null), []);
  });

  test('a need names each distinct holding once', () => {
    const material = {
      id: 'fee',
      options: [component('coal', 'coal', 1, 'Coal'), coins('a', 5), coins('b', 9)],
    };
    assert.equal(
      materialNeeds(material, {
        heldOf: () => 0,
        actor: 'Akra',
        key: 'FABRICATE.App.Journal.Iterative.Card.Materials',
        localize,
      }),
      'Needs Coal ×1, 5 Gold or 9 Gold; Akra carries 0 Coal and not enough Gold'
    );
  });
});

describe('the materials note beside the card’s other notes, over the lab states', () => {
  before(installWorkpieceEnv);
  const stoke = (edit = () => {}, holdings = {}) =>
    workpieceModel('iterative-cards', {
      iterative: 'materialsShort',
      actor: workpieceActor(holdings),
      mutate: (run) =>
        edit(run.termsSnapshot.iterative.actions.find((entry) => entry.id === 'stoke')),
    }).iterative.cards.find((entry) => entry.actionId === 'stoke');

  test('it reads what the crafter carries toward each option, and names the crafter', () => {
    const card = stoke(() => {}, { 'iw-charcoal': 1 });
    assert.equal(card.actorName, 'Akra');
    assert.equal(card.noteText, 'Needs Coal ×1 or Charcoal ×2; Akra carries 0 Coal and 1 Charcoal');
  });

  test('an unaffordable cost is the card’s note and reason, its materials still drawn', () => {
    const card = stoke((action) => {
      action.costs = [{ id: 'rest', counterId: 'heat', amount: '500', needsEnough: true }];
    });
    assert.deepEqual(
      [card.note, card.reason, card.enabled, card.materials.length],
      ['cost', 'cost-unaffordable', false, 1]
    );
  });

  test('an unmet requirement is the card’s note and reason, its materials still drawn', () => {
    const card = stoke((action) => {
      action.availability = {
        combine: 'all',
        rules: [{ source: 'counter', counterId: 'integrity', op: '>=', value: 99 }],
      };
    });
    assert.deepEqual(
      [card.note, card.reason, card.materials.length],
      ['needs', 'action-unavailable', 1]
    );
  });

  test('an action whose setup cannot be read draws no material', () => {
    const card = stoke((action) => {
      action.costs = [{ id: 'x', counterId: 'nope', amount: '1', needsEnough: true }];
    });
    assert.deepEqual([card.note, card.reason, card.materials], ['setup', 'unknown-counter', []]);
  });

  test('each option is named with its art, and a component the system lacks reads as unknown', () => {
    const cardOf = (iterative, holdings) =>
      workpieceModel('iterative-cards', {
        iterative,
        actor: workpieceActor(holdings),
      }).iterative.cards.find((entry) => entry.actionId === 'stoke');
    const [coal] = cardOf('materials', { 'iw-coal': 2 }).materials[0].options;
    assert.deepEqual([coal.name, coal.needed, coal.icon], ['Coal', 1, 'fas fa-cube']);
    assert.match(coal.art, /ore-chunk-black\.webp$/);
    assert.equal(cardOf('materialsGone', {}).materials[0].options[0].label, 'Unknown Component ×1');
  });
});
