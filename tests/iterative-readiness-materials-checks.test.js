/** Readiness: Action Materials, the check switch and Action Difficulty. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  READINESS_LIBRARY,
  READINESS_RECIPE,
  readinessSystem,
  clone,
  ON_STOKE,
  componentOption,
  currencyOption,
  material,
  relativeRouted,
  MULTIPLY,
} from './helpers/iterativeReadinessFixtures.js';

const { Recipe } = await import('../src/models/Recipe.js');
const { seedIterativeState } = await import('./view-lab/world/labIterative.js');
const { evaluateIterativeReadiness } =
  await import('../src/systems/iterative/iterativeReadiness.js');
const { iterativeStartBlockers } =
  await import('../src/systems/iterative/iterativeStartBlockers.js');

describe('Action Materials', () => {
  const COMPONENTS = [{ id: 'coal' }, { id: 'sand' }];
  const UNITS = [{ id: 'gp' }];

  /** The material issues on `stoke` with `materials`, against the given basis and currency. */
  function materialIssues(
    materials,
    { components = COMPONENTS, units = UNITS, currency = true } = {}
  ) {
    const library = clone(READINESS_LIBRARY);
    library.actions[0].materials = materials;
    const sys = {
      ...readinessSystem({ library }),
      ...(components && { components }),
      requirements: { currency: { enabled: currency } },
    };
    const references = units ? { currencyUnits: units } : {};
    return evaluateIterativeReadiness(
      sys,
      [new Recipe(clone(READINESS_RECIPE))],
      references
    ).filter(
      (issue) =>
        issue.code === 'iterativeUnknownMaterial' || issue.code === 'iterativeMaterialCurrencyOff'
    );
  }
  const severities = (issues) => issues.map((issue) => [issue.code, issue.severity]);

  it('raises nothing for materials the system and the world ladder hold', () => {
    const materials = [
      material(componentOption('coal'), currencyOption('gp')),
      material(componentOption('sand')),
    ];
    materials[1].id = 'flux';
    assert.deepEqual(materialIssues(materials), []);
  });

  it('raises a critical iterativeUnknownMaterial on the action for a deleted component', () => {
    const issues = materialIssues([
      material(componentOption('coal'), componentOption('gone', 'other')),
    ]);
    assert.deepEqual(severities(issues), [['iterativeUnknownMaterial', 'critical']]);
    assert.deepEqual(
      { kind: issues[0].kind, entityKind: issues[0].entityKind, entityId: issues[0].entityId },
      ON_STOKE
    );
    assert.equal(issues[0].blocks, undefined, 'never blocks the system');
  });

  it('raises iterativeUnknownMaterial for a currency unit the world ladder lacks', () => {
    const issues = materialIssues([material(currencyOption('zz'))]);
    assert.deepEqual(severities(issues), [['iterativeUnknownMaterial', 'critical']]);
  });

  it('judges no reference whose basis nothing vouches for', () => {
    const materials = [material(componentOption('ghost'), currencyOption('zz'))];
    assert.deepEqual(materialIssues(materials, { components: null, units: null }), []);
  });

  it('reads the world ladder from the currency store when no units are given', () => {
    const fabricate = globalThis.game.fabricate;
    globalThis.game.fabricate = {
      ...fabricate,
      getCurrencyConfigStore: () => ({ get: () => ({ units: [{ id: 'sp' }] }) }),
    };
    try {
      const issues = materialIssues([material(currencyOption('gp'))], { units: null });
      assert.deepEqual(severities(issues), [['iterativeUnknownMaterial', 'critical']]);
      assert.deepEqual(materialIssues([material(currencyOption('sp'))], { units: null }), []);
    } finally {
      globalThis.game.fabricate = fabricate;
    }
  });

  it('raises iterativeMaterialCurrencyOff, critical only when every option of a material is currency', () => {
    const mixed = [material(componentOption('coal'), currencyOption('gp'))];
    assert.deepEqual(severities(materialIssues(mixed, { currency: false })), [
      ['iterativeMaterialCurrencyOff', 'warning'],
    ]);
    const onlyCurrency = [mixed[0], { id: 'flux', options: [currencyOption('gp')] }];
    assert.deepEqual(severities(materialIssues(onlyCurrency, { currency: false })), [
      ['iterativeMaterialCurrencyOff', 'critical'],
    ]);
    assert.deepEqual(materialIssues(onlyCurrency, { currency: true }), []);
  });

  it('refuses a new start whenever a step allows the action, and not otherwise', () => {
    const library = clone(READINESS_LIBRARY);
    library.actions[0].materials = [material(componentOption('gone'))];
    library.actions.push({
      id: 'idle',
      label: 'Idle',
      materials: [material(currencyOption('gp'))],
    });
    const sys = { ...readinessSystem({ library }), components: COMPONENTS };
    const recipe = new Recipe(clone(READINESS_RECIPE));
    const issues = evaluateIterativeReadiness(sys, [recipe], { currencyUnits: UNITS });
    const blockers = iterativeStartBlockers(issues, recipe, sys);
    assert.deepEqual(
      blockers.map((issue) => `${issue.code}@${issue.entityId}`),
      ['iterativeUnknownMaterial@stoke'],
      'idle, which no step allows, blocks nothing however critical'
    );
    assert.ok(
      issues.some(
        (issue) => issue.code === 'iterativeMaterialCurrencyOff' && issue.entityId === 'idle'
      )
    );
  });

  it('leaves a material that does not parse to iterativeInvalidEntry alone', () => {
    const issues = materialIssues([
      { id: 'fuel', options: [{ id: 'bad', match: { type: 'component' } }] },
    ]);
    assert.deepEqual(issues, []);
  });

  it('leaves a material or option with a malformed id to iterativeInvalidEntry alone', () => {
    const issues = materialIssues([
      { id: 'Bad id', options: [componentOption('ghost')] },
      { id: 'fuel', options: [{ ...componentOption('ghost'), id: 'Bad id' }] },
    ]);
    assert.deepEqual(issues, []);
  });
});

describe('the check switch and Action Difficulty', () => {
  const tag = (issue) => `${issue.code}@${issue.entityKind}:${issue.entityId}`;
  const OFF = { enabled: false, landingOutcomeId: null };
  /** A routed check with a success tier to land on and no roll formula. */
  const UNROLLABLE = { type: 'fixed', fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true }] };
  const worldWith = ({ check, routed, editLibrary = () => {}, editRecipe = () => {} }) => {
    const library = { ...clone(READINESS_LIBRARY), ...(check && { check }) };
    editLibrary(library);
    const recipe = clone(READINESS_RECIPE);
    editRecipe(recipe);
    const sys = readinessSystem({ library });
    if (routed) sys.craftingCheck = { routed };
    const recipes = [new Recipe(recipe)];
    return { issues: evaluateIterativeReadiness(sys, recipes), recipe: recipes[0] };
  };
  const codesOf = (options) => worldWith(options).issues.map((issue) => issue.code);
  const override =
    (difficulty, actionId = 'stoke') =>
    (recipe) => {
      recipe.iterative.actionDifficulty = [{ actionId, difficulty }];
    };
  const pick = (difficulty) => (library) => {
    library.actions[0].difficulty = difficulty;
  };

  it('raises the action and the recipe code for one missing roll, and none while the live check is off', () => {
    const { issues } = worldWith({ routed: UNROLLABLE });
    assert.deepEqual(
      issues.map((issue) => [issue.code, issue.entityKind]),
      [
        ['iterativeActionCheckUnavailable', 'action'],
        ['iterativeCheckUnavailable', 'recipe'],
      ]
    );
    assert.deepEqual(codesOf({ routed: UNROLLABLE, check: OFF }), []);
  });

  describe('iterativeActionCheckUnavailable', () => {
    const rollingNothing = (library) => {
      library.actions[0].check = 'none';
    };
    const addIdle = (library) => {
      library.actions.push({ ...clone(library.actions[0]), id: 'idle', label: 'Idle' });
    };

    it('is a critical library issue on the action, named by its label, with no blocks', () => {
      const [issue] = worldWith({ routed: UNROLLABLE }).issues;
      assert.equal(issue.kind, 'system');
      assert.equal(issue.entityKind, 'action');
      assert.equal(issue.entityId, 'stoke');
      assert.equal(issue.entityName, 'Stoke');
      assert.equal(issue.severity, 'critical');
      assert.equal(issue.blocks, undefined);
      assert.equal('stepIndex' in issue, false, 'a library issue carries no address');
    });

    it('is raised for a rolling action whether or not a recipe allows it', () => {
      const { issues } = worldWith({ routed: UNROLLABLE, editLibrary: addIdle });
      assert.deepEqual(
        issues.filter((issue) => issue.entityKind === 'action').map((issue) => issue.entityId),
        ['stoke', 'idle'],
        'the recipe allows only stoke'
      );
    });

    it('is raised by no library without a rolling action, and by none while the live check is off', () => {
      const none = { routed: UNROLLABLE, editLibrary: rollingNothing };
      const checkCodes = (options) =>
        codesOf(options).filter((code) => /^iterative(Action)?CheckUnavailable$/.test(code));
      assert.deepEqual(checkCodes(none), []);
      assert.deepEqual(checkCodes({ routed: UNROLLABLE, check: OFF }), []);
    });

    it('is not raised once the routed check has a roll formula', () => {
      assert.deepEqual(codesOf({ routed: { ...UNROLLABLE, rollFormula: '1d20' } }), []);
    });

    it('pins the critical count of the noCheck lab world: one rolling action, and each recipe allowing it', () => {
      const content = { systems: [], recipes: [], items: [], actors: [] };
      seedIterativeState(content, 'noCheck');
      const [system] = content.systems;
      const rolling = system.iterative.actions.filter((held) => held.check === 'roll');
      const recipes = content.recipes.map((held) => new Recipe(clone(held)));
      const critical = evaluateIterativeReadiness(system, recipes).filter(
        (issue) => issue.severity === 'critical'
      );
      const byCode = (code) => critical.filter((issue) => issue.code === code).length;
      assert.deepEqual(
        rolling.map((held) => held.id),
        ['strike'],
        'strike rolls; stoke and quench do not'
      );
      assert.equal(byCode('iterativeActionCheckUnavailable'), rolling.length);
      assert.equal(byCode('iterativeCheckUnavailable'), 1, 'one lab recipe allows strike');
      assert.equal(critical.length, 2, 'the Validation count: 1 rolling action plus 1 recipe');
    });

    it('counts one critical per rolling action plus one per recipe allowing one', () => {
      const { issues } = worldWith({ routed: UNROLLABLE, editLibrary: addIdle });
      const critical = issues.filter((issue) => issue.severity === 'critical');
      assert.deepEqual(
        critical.map((issue) => `${issue.code}@${issue.entityId}`),
        [
          'iterativeActionCheckUnavailable@stoke',
          'iterativeActionCheckUnavailable@idle',
          'iterativeCheckUnavailable@r-blade',
        ]
      );
    });
  });

  it('raises iterativeCheckLandingUnknown while off with a rolling action and no landing', () => {
    assert.deepEqual(codesOf({ check: OFF }), [], 'the least demanding success tier lands');
    assert.deepEqual(codesOf({ check: { ...OFF, landingOutcomeId: 'hit' } }), []);
    const unknown = worldWith({ check: { ...OFF, landingOutcomeId: 'ghost' } }).issues;
    assert.deepEqual(unknown.map(tag), ['iterativeCheckLandingUnknown@system:null']);
    assert.equal(unknown[0].severity, 'critical');
    const noSuccess = { type: 'fixed', rollFormula: '1d20', fixedOutcomes: [{ id: 'miss' }] };
    assert.ok(codesOf({ check: OFF, routed: noSuccess }).includes('iterativeCheckLandingUnknown'));
  });

  it('raises no iterativeCheckLandingUnknown while on, or when no action rolls', () => {
    const ghost = { landingOutcomeId: 'ghost' };
    const on = codesOf({ check: { enabled: true, ...ghost } });
    assert.ok(!on.includes('iterativeCheckLandingUnknown'), on.join(', '));
    const noRoller = (library) => {
      library.actions[0].check = 'none';
    };
    const codes = codesOf({ check: { ...OFF, ...ghost }, editLibrary: noRoller });
    assert.ok(!codes.includes('iterativeCheckLandingUnknown'), codes.join(', '));
  });

  it('refuses every new start with iterativeCheckLandingUnknown', () => {
    const { issues, recipe } = worldWith({ check: { ...OFF, landingOutcomeId: 'ghost' } });
    assert.deepEqual(iterativeStartBlockers(issues, recipe).map(tag), [
      'iterativeCheckLandingUnknown@system:null',
    ]);
    const other = new Recipe({ ...clone(READINESS_RECIPE), id: 'r-other' });
    assert.equal(iterativeStartBlockers(issues, other).length, 1);
  });

  it('judges a difficulty tierId against the difficulty tiers, never the outcome tiers', () => {
    const routed = relativeRouted();
    assert.deepEqual(codesOf({ routed, editLibrary: pick({ tierId: 'hard' }) }), []);
    const issues = worldWith({ routed, editLibrary: pick({ tierId: 'hit' }) }).issues;
    assert.deepEqual(issues.map(tag), ['iterativeUnknownDifficultyTier@action:stoke']);
    assert.equal(issues[0].severity, 'critical');
  });

  it('raises a difficulty code only for an action that rolls, since No check leaves it inert', () => {
    const routed = relativeRouted();
    const ghost = (check) => (library) => {
      library.actions[0].check = check;
      library.actions[0].difficulty = { tierId: 'ghost' };
    };
    const difficulty = (check) =>
      codesOf({ routed, editLibrary: ghost(check) }).filter((code) => /Difficulty/.test(code));
    assert.deepEqual(difficulty('roll'), ['iterativeUnknownDifficultyTier']);
    assert.deepEqual(difficulty('none'), []);
  });

  it('addresses an override naming no tier to the recipe and its action', () => {
    const { issues, recipe } = worldWith({
      routed: relativeRouted(),
      editRecipe: override({ tierId: 'hit' }),
    });
    assert.deepEqual(issues.map(tag), ['iterativeUnknownDifficultyTier@recipe:r-blade']);
    assert.equal(issues[0].actionId, 'stoke');
    assert.equal(issues[0].actionName, 'Stoke');
    assert.equal(issues[0].blocks, 'enable');
    assert.deepEqual(iterativeStartBlockers(issues, recipe).map(tag), [
      'iterativeUnknownDifficultyTier@recipe:r-blade',
    ]);
  });

  it('raises iterativeDifficultyInvalidForKind for a custom multiplier at or below zero', () => {
    const multiply = relativeRouted(MULTIPLY);
    const issues = worldWith({ routed: multiply, editLibrary: pick({ adjustment: 0 }) }).issues;
    assert.deepEqual(issues.map(tag), ['iterativeDifficultyInvalidForKind@action:stoke']);
    assert.deepEqual(codesOf({ routed: multiply, editLibrary: pick({ adjustment: -1 }) }), [
      'iterativeDifficultyInvalidForKind',
    ]);
    assert.deepEqual(codesOf({ routed: multiply, editLibrary: pick({ adjustment: 1.5 }) }), []);
    const add = relativeRouted({ ...MULTIPLY, target: { source: 'attribute' } });
    const added = codesOf({ routed: add, editLibrary: pick({ adjustment: 0 }) });
    assert.deepEqual(added, [], 'an added 0 is valid');
    const overridden = worldWith({ routed: multiply, editRecipe: override({ adjustment: 0 }) });
    assert.deepEqual(overridden.issues.map(tag), [
      'iterativeDifficultyInvalidForKind@recipe:r-blade',
    ]);
  });

  it('judges no difficulty on a fixed routed check, which reads none', () => {
    const codes = codesOf({
      editLibrary: pick({ tierId: 'ghost' }),
      editRecipe: override({ tierId: 'ghost' }),
    });
    assert.deepEqual(codes, []);
  });

  it('raises iterativeUnknownAction for an override naming no library action', () => {
    const issues = worldWith({ editRecipe: override({}, 'quench') }).issues;
    assert.deepEqual(issues.map(tag), ['iterativeUnknownAction@recipe:r-blade']);
    assert.equal(issues[0].actionId, 'quench');
  });

  it('raises iterativeInvalidEntry for a malformed difficulty or override list', () => {
    const onAction = worldWith({ editLibrary: pick({ dc: '12' }) });
    assert.deepEqual(onAction.issues.map(tag), ['iterativeInvalidEntry@action:stoke']);
    const notAList = (recipe) => {
      recipe.iterative.actionDifficulty = { stoke: 'hard' };
    };
    for (const edit of [override('hard'), notAList]) {
      assert.deepEqual(worldWith({ editRecipe: edit }).issues.map(tag), [
        'iterativeInvalidEntry@recipe:r-blade',
      ]);
    }
  });
});
