/**
 * The live-recipe allow-list a run-record macro must pass (`src/systems/resultMacroTrust.js`;
 * `recipes-and-steps � A begun run keeps its accepted terms, req 6`).
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import {
  dropUnlinkedCheckMacros,
  isRunRecord,
  linkedResultMacros,
  markRunRecord,
  reportSkippedMacro,
  resultMacroLinked,
  resultMacroRuns,
  trustedSystemId,
} from '../src/systems/resultMacroTrust.js';
import { resolveRunRecipe } from '../src/systems/runTerms.js';

Object.assign(globalThis, {
  foundry: globalThis.foundry ?? { utils: { randomID: () => 'rid' } },
  game: globalThis.game ?? { user: { isGM: false } },
});

const component = (id, propertyMacroUuid = null) => ({
  id,
  componentId: id,
  quantity: 1,
  propertyMacroUuid,
});

/** A live recipe linking `Macro.top` on a result, `Macro.step` on a step and `Macro.member` on a
 * choice member. */
function liveRecipe(id = 'r-live', name = 'Live tonic') {
  return Recipe.fromJSON({
    id,
    name,
    craftingSystemId: 'sys',
    steps: [
      {
        id: 'brew',
        name: 'Brew',
        resultGroups: [
          {
            id: 'g',
            results: [
              component('tonic', 'Macro.step'),
              {
                id: 'pick',
                awardStrategy: 'upTo',
                awardCount: 1,
                alternatives: [component('gem', 'Macro.member'), component('dross')],
              },
            ],
          },
        ],
      },
    ],
  });
}

const recipesOf = (...recipes) => ({
  getRecipe: (id) => recipes.find((recipe) => recipe.id === id) ?? null,
});

function reporter() {
  const reports = [];
  const report = (details, uuid) => {
    reports.push({ ...details, uuid });
  };
  return { reports, report };
}

test('the allow-list holds every result macro a live recipe links, members included', () => {
  const plain = { id: 'r', resultGroups: [{ results: [component('a', 'Macro.top')] }] };
  assert.deepEqual([...linkedResultMacros(plain)], ['Macro.top']);
  assert.deepEqual(
    [...linkedResultMacros(liveRecipe())].sort((a, b) => a.localeCompare(b)),
    ['Macro.member', 'Macro.step']
  );
  assert.equal(linkedResultMacros(null).size, 0, 'a deleted recipe links nothing');
});

test('world data is unchanged: an unmarked recipe and row run whatever they name', () => {
  const { reports, report } = reporter();
  const live = { id: 'r-live', resultGroups: [] };
  assert.equal(resultMacroLinked('Macro.any', live, component('a'), null, report), true);
  assert.deepEqual(reports, []);
});

test('a run-record recipe runs only a uuid the live recipe links', () => {
  const { reports, report } = reporter();
  const terms = markRunRecord({ id: 'r-live', name: 'Snapshot name' });
  const recipes = recipesOf(liveRecipe());
  assert.equal(resultMacroLinked('Macro.step', terms, component('tonic'), recipes, report), true);
  assert.equal(resultMacroLinked('Macro.evil', terms, component('tonic'), recipes, report), false);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].live.name, 'Live tonic', 'the report names the live recipe');
  assert.equal(reports[0].subject, 'result "tonic"');
  assert.equal(reports[0].resultId, 'tonic');
  assert.equal(reports[0].uuid, 'Macro.evil');
});

test('a marked result row is bound even when its recipe is the live one', () => {
  const { report } = reporter();
  const live = liveRecipe();
  const row = markRunRecord({ ...component('gem'), resultRowId: 'g:pick:gem' });
  assert.equal(resultMacroLinked('Macro.member', live, row, recipesOf(live), report), true);
  assert.equal(resultMacroLinked('Macro.evil', live, row, recipesOf(live), report), false);
});

test('fail closed: a deleted recipe, a recipe linking nothing, or no recipe lookup runs nothing', () => {
  const { reports, report } = reporter();
  const terms = markRunRecord({ id: 'r-live', name: 'Snapshot name' });
  const empty = Recipe.fromJSON({ id: 'r-live', name: 'Bare', craftingSystemId: 'sys' });
  assert.equal(linkedResultMacros(empty).size, 0, 'an empty allow-list');
  assert.equal(resultMacroLinked('Macro.step', terms, null, recipesOf(), report), false);
  assert.equal(resultMacroLinked('Macro.step', terms, null, recipesOf(empty), report), false);
  assert.equal(resultMacroLinked('Macro.step', terms, null, null, report), false);
  assert.equal(resultMacroLinked('Macro.step', terms, null, {}, report), false);
  assert.equal(reports.length, 4);
  assert.equal(reports[0].live, null, 'a deleted recipe has no live data');
  assert.equal(reports[0].recipe.name, 'Snapshot name', 'the console may name it from the run');
});

test("a forged recipe id selects another live recipe, so it widens only to that recipe's links", () => {
  const { report } = reporter();
  const other = liveRecipe('r-other', 'Other tonic');
  other.getExecutionSteps()[0].resultGroups[0].results[0].propertyMacroUuid = 'Macro.other';
  const recipes = recipesOf(liveRecipe(), other);
  // The terms recipe's own `id` selects the live recipe; the snapshot is player-writable, so a
  // forged id can only reach a macro some live recipe links.
  const forgedId = markRunRecord({ id: 'r-other', name: 'Forged' });
  assert.equal(resultMacroLinked('Macro.other', forgedId, null, recipes, report), true);
  assert.equal(resultMacroLinked('Macro.step', forgedId, null, recipes, report), false);
  assert.equal(resultMacroLinked('Macro.evil', forgedId, null, recipes, report), false);
  const unknownId = markRunRecord({ id: 'r-missing', craftingSystemId: 'sys' });
  assert.equal(resultMacroLinked('Macro.step', unknownId, null, recipes, report), false);
});

test('the result macro gate: no uuid or the property macros feature off runs nothing', () => {
  const live = liveRecipe();
  const on = { features: { propertyMacros: true } };
  const recipes = recipesOf(live);
  assert.equal(resultMacroRuns('', { system: on, recipe: live, recipes }), false);
  assert.equal(resultMacroRuns('Macro.x', { system: { features: {} }, recipe: live }), false);
  assert.equal(resultMacroRuns('Macro.x', { system: null, recipe: live }), false);
  assert.equal(resultMacroRuns('Macro.x', { system: on, recipe: live, recipes }), true);
});

test('the run-record mark survives the spread a step view makes, and only terms carry it', () => {
  const live = liveRecipe();
  const recipes = recipesOf(live);
  const terms = resolveRunRecipe(
    { recipeId: live.id, termsSnapshot: { recipe: live.toJSON() } },
    recipes
  );
  assert.equal(isRunRecord(terms), true);
  assert.equal(isRunRecord({ ...terms, resultGroups: [] }), true, 'a step view keeps the mark');
  assert.equal(isRunRecord(resolveRunRecipe({ recipeId: live.id }, recipes)), false);
  assert.equal(isRunRecord(live), false);
});

test('an accepted check keeps the macros the live check links under the same key, once', () => {
  const { reports, report } = reporter();
  const live = {
    simple: { macroUuid: 'Macro.dc' },
    routed: { evaluation: { pool: { additionalDice: { readMacroUuid: 'Macro.read' } } } },
  };
  const accepted = {
    simple: { macroUuid: 'Macro.dc', rollFormula: '1d20' },
    routed: {
      macroUuid: 'Macro.evil',
      evaluation: {
        pool: {
          additionalDice: { readMacroUuid: 'Macro.read', spendMacroUuid: 'Macro.dc' },
        },
      },
    },
  };
  dropUnlinkedCheckMacros(accepted, live, { name: 'Dyed cloth' }, report);
  assert.equal(accepted.simple.macroUuid, 'Macro.dc', 'a macro the live check links stays');
  assert.equal(accepted.routed.evaluation.pool.additionalDice.readMacroUuid, 'Macro.read');
  assert.equal(accepted.routed.macroUuid, null);
  assert.equal(
    accepted.routed.evaluation.pool.additionalDice.spendMacroUuid,
    null,
    'the live DC macro does not link a forged spend role'
  );
  assert.equal(accepted.simple.rollFormula, '1d20', 'nothing else is touched');
  assert.deepEqual(
    reports.map((entry) => entry.subject),
    [
      'crafting check "routed.macroUuid"',
      'crafting check "routed.evaluation.pool.additionalDice.spendMacroUuid"',
    ]
  );
  dropUnlinkedCheckMacros(accepted, live, { name: 'Dyed cloth' }, report);
  assert.equal(reports.length, 2, 'a second read reports nothing new');
  const none = { simple: { macroUuid: 'Macro.dc' } };
  dropUnlinkedCheckMacros(none, null, null, report);
  assert.equal(none.simple.macroUuid, null, 'a live system with no check links nothing');
});

test('a forged read macro naming the live DC macro is dropped: the allow-list is role-keyed', () => {
  const { reports, report } = reporter();
  const live = { simple: { macroUuid: 'Macro.dc' } };
  const accepted = { simple: { macroUuid: 'Macro.dc', readMacroUuid: 'Macro.dc' } };
  dropUnlinkedCheckMacros(accepted, live, null, report);
  assert.deepEqual(accepted.simple, { macroUuid: 'Macro.dc', readMacroUuid: null });
  assert.equal(reports.length, 1);
});

test('a run record takes its system from the live recipe; a deleted recipe has none', () => {
  const live = liveRecipe();
  const recipes = recipesOf(live);
  const forged = markRunRecord({ id: 'r-live', craftingSystemId: 'forged-sys' });
  assert.equal(trustedSystemId(forged, null, recipes), 'sys');
  assert.equal(trustedSystemId(forged, null, recipesOf()), null, 'a deleted recipe has no system');
  assert.equal(trustedSystemId(forged, null, null), null);
  const row = markRunRecord(component('gem'));
  assert.equal(trustedSystemId({ id: 'r-live', craftingSystemId: 'x' }, row, recipes), 'sys');
  assert.equal(trustedSystemId(live, null, recipes), 'sys', 'world data keeps its own');
  assert.equal(trustedSystemId({ craftingSystemId: 'x' }, null, null), 'x');
});

test('a skipped macro logs what the record claims but notifies only live data, to a GM', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const notices = [];
  const saved = { game: globalThis.game, ui: globalThis.ui };
  const warnNotice = (message) => {
    notices.push(message);
  };
  const details = {
    live: { name: 'Live tonic' },
    recipe: { id: 'r-live', name: 'FORGED RECIPE' },
    subject: 'result "FORGED LABEL"',
    resultId: 'tonic',
  };
  Object.assign(globalThis, { ui: { notifications: { warn: warnNotice } } });
  try {
    Object.assign(globalThis, { game: { user: { isGM: false } } });
    reportSkippedMacro(details, 'Macro.evil');
    assert.equal(notices.length, 0, 'a player client is not notified');
    Object.assign(globalThis, { game: { user: { isGM: true } } });
    reportSkippedMacro(details, 'Macro.evil');
    assert.equal(notices.length, 1);
    assert.ok(
      ['Live tonic', '"tonic"'].every((name) => notices[0].includes(name)),
      'the toast names the live recipe and the result id'
    );
    assert.doesNotMatch(notices[0], /FORGED|Macro\.evil/, 'the toast names live data only');
    assert.equal(warn.mock.calls.length, 2);
    const logged = warn.mock.calls[0].arguments[0];
    assert.ok(
      [details.subject, 'Macro.evil'].every((claim) => logged.includes(claim)),
      'the console line names what the record claims'
    );
    reportSkippedMacro(
      { ...details, live: null, subject: 'crafting check "x"', resultId: null },
      'm'
    );
    assert.ok(notices.at(-1).includes('r-live'), 'with no live recipe, the toast names its id');
    assert.ok(!notices.at(-1).includes('tonic'), 'and names no result');
  } finally {
    Object.assign(globalThis, saved);
  }
});
