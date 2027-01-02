/**
 * A required group check refuses a plain craft or salvage at every public entry point, through the
 * real boot, facade, Journal authority and engine: nothing is spent, rolled, run or recorded.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';

const REQUIRED = 'group-check-required';

test('a required group check refuses every plain craft and salvage', async (t) => {
  await withFabricateLifecycleReplay(async ({ world, loadModule }) => {
    const { Recipe } = await loadModule('/src/models/Recipe.js');
    const { normalizeGroupSettings } = await loadModule('/src/systems/groupCheck/groupSettings.js');
    const { createTrustedGroupContext } = await loadModule(
      '/src/systems/groupCheck/trustedGroupContext.js'
    );
    const f = world.fabricate;
    const actor = world.actorList[0];
    const system = f.craftingSystemManager.getSystem('lab-smithing');
    system.features.chatOutput = false;
    system.requirements.time.enabled = false;
    await f.setCraftingComponentSourceIds([actor.id]);
    const ore = actor.items.find((item) => item.name === 'Iron Ore');
    const ingot = actor.items.find((item) => item.name === 'Iron Ingot');
    ore.system.quantity = 20;
    ingot.system.quantity = 20;

    let rolls = 0;
    const evaluate = globalThis.Roll.prototype.evaluate;
    globalThis.Roll.prototype.evaluate = function counted(...args) {
      rolls += 1;
      return evaluate.apply(this, args);
    };
    t.after(() => {
      globalThis.Roll.prototype.evaluate = evaluate;
    });

    // Every salvage and craft check passes, so a refusal can only be the gate's.
    system.craftingCheck.enabled = true;
    system.craftingCheck.simple = { ...system.craftingCheck.simple, rollFormula: '100' };
    system.features.salvage = true;
    system.salvageResolutionMode = 'simple';
    system.salvageCraftingCheck = { simple: { rollFormula: '100', dc: 1 } };
    const setLevel = (level) => {
      const group = level ? normalizeGroupSettings({ level }) : undefined;
      system.craftingCheck.group = group;
      system.salvageCraftingCheck.group = group;
      if (!group) {
        delete system.craftingCheck.group;
        delete system.salvageCraftingCheck.group;
      }
    };
    const salvageable = (component, quantity = 1) =>
      Object.assign(component, {
        salvage: {
          enabled: true,
          ingredientQuantity: quantity,
          resultGroups: [
            {
              id: `${component.id}-back`,
              name: 'Back to ore',
              results: [{ id: `${component.id}-ore`, componentId: 'sm-iron-ore', quantity: 1 }],
            },
          ],
        },
      });
    const ingotComponent = salvageable(system.components.find((c) => c.id === 'sm-iron-ingot'));
    const oreComponent = salvageable(system.components.find((c) => c.id === 'sm-iron-ore'));

    let serial = 0;
    function ingotRecipe() {
      const id = `group-required-${++serial}`;
      const recipe = new Recipe({
        id,
        name: 'Group ingot',
        craftingSystemId: system.id,
        enabled: true,
        ingredientSets: [
          {
            id: `${id}-set`,
            ingredientGroups: [
              {
                id: `${id}-ore`,
                options: [
                  { match: { type: 'component', componentId: 'sm-iron-ore' }, quantity: 1 },
                ],
              },
            ],
          },
        ],
        resultGroups: [
          {
            id: `${id}-result`,
            name: 'Ingot',
            results: [{ id: `${id}-ingot`, componentId: 'sm-iron-ingot', quantity: 1 }],
          },
        ],
      });
      f.recipeManager.recipes.set(recipe.id, recipe);
      return recipe;
    }

    const ledger = globalThis.game.journal.contents.find(
      (entry) => entry.flags?.fabricate?.journalRunAuthorityLedger
    );
    assert.ok(ledger, 'the Journal run authority ledger is present');
    const requests = () => ledger.flags.fabricate.journalRunAuthorityState?.requests ?? {};
    const snapshot = () =>
      JSON.stringify({
        items: actor.items.map((item) => [item.id, item.name, item.system?.quantity]),
        flags: actor.flags,
        claims: [...ledger.pages.values()].map((page) => page.flags),
        prepareTokens: ledger.flags.fabricate.journalRunAuthorityState?.prepareTokens ?? {},
        rolls,
      });

    /** The authority only records a Journal command's refusal, settled and holding no claim. */
    function assertOnlyRefusalsRecorded(label, before) {
      const added = Object.keys(requests()).filter((id) => !Object.hasOwn(before, id));
      for (const id of added) {
        const { status, claimId, response } = requests()[id];
        assert.deepEqual([status, claimId, response?.reason], ['settled', null, REQUIRED], label);
      }
      for (const [id, entry] of Object.entries(before)) {
        assert.deepEqual(requests()[id], entry, `${label}: an earlier request is untouched`);
      }
    }

    /** A Journal reply carries the reason and message; only the engine's answer carries `refused`. */
    async function assertRefused(label, call, { journal = false } = {}) {
      const before = snapshot();
      const recorded = structuredClone(requests());
      const answer = await call();
      const seen = `${label}: ${JSON.stringify(answer)}`;
      assert.equal(answer?.success, false, seen);
      if (!journal) assert.equal(answer?.refused, true, seen);
      assert.equal(answer?.reason, REQUIRED, seen);
      assert.equal(snapshot(), before, `${label}: nothing is spent, rolled, run or recorded`);
      assertOnlyRefusalsRecorded(label, recorded);
      return answer;
    }

    await t.test(
      'craftRecipe and game.fabricate.craft are refused before the run starts',
      async () => {
        setLevel('required');
        const recipe = ingotRecipe();
        const options = {
          actorId: actor.id,
          recipeId: recipe.id,
          componentSourceActorIds: [actor.id],
        };
        await assertRefused('craftRecipe', () => f.craftRecipe(options), { journal: true });
        await assertRefused('craft', () => f.craft(actor, recipe.id), { journal: true });
        await assertRefused('macro craft', () => globalThis.fabricate.craft(actor, recipe.id), {
          journal: true,
        });
        setLevel('optional');
        const rolled = rolls;
        const crafted = await f.craftRecipe(options);
        assert.equal(
          crafted.success,
          true,
          `an optional check is made as today: ${crafted.message}`
        );
        assert.ok(rolls > rolled, 'the roll counter sees the check an ordinary craft rolls');
      }
    );

    await t.test('a plain engine craft is refused before its run is created', async () => {
      setLevel('required');
      const recipe = ingotRecipe();
      const craft = (options) => f.craftingEngine.craft(actor, [actor], recipe, null, options);
      await assertRefused('engine craft', () => craft({}));
      for (const forged of [
        { checkId: 'c', hostRunId: 'h', kind: 'crafting' },
        Object.freeze({ checkId: 'c', hostRunId: 'h', kind: 'crafting' }),
        structuredClone(
          createTrustedGroupContext({ checkId: 'c', hostRunId: 'h', kind: 'crafting' })
        ),
      ]) {
        await assertRefused('forged option', () => craft({ trustedGroup: forged }));
      }
      const trusted = createTrustedGroupContext({ checkId: 'c', hostRunId: 'h', kind: 'crafting' });
      const admitted = await craft({ trustedGroup: trusted });
      assert.notEqual(admitted.reason, REQUIRED, 'a trusted group context passes the gate');
    });

    await t.test('a forged start payload does not pass the Journal gate', async () => {
      setLevel('required');
      const recipe = ingotRecipe();
      const start = () =>
        f.executeJournalRunCommand({
          actorUuid: actor.uuid,
          runType: 'crafting',
          runId: '',
          expectedRevision: 0,
          action: 'start',
          payload: {
            recipeId: recipe.id,
            sourceActorUuids: [actor.uuid],
            trustedGroup: { checkId: 'c', hostRunId: 'h', kind: 'crafting' },
          },
        });
      await assertRefused('start payload', start, { journal: true });
    });

    await t.test(
      'an unversioned run begun before the check became required can finish',
      async () => {
        setLevel(null);
        const recipe = ingotRecipe();
        const run = await f.craftingRunManager.createRun(actor, recipe, [actor], null);
        setLevel('required');
        const craft = (options) => f.craftingEngine.craft(actor, [actor], recipe, null, options);
        const resumed = await craft({ runId: run.id });
        assert.equal(resumed.success, true, `the begun run keeps its terms: ${resumed.message}`);
        await assertRefused('a new run', () => craft({}));
      }
    );

    await t.test('salvageComponent is refused before anything is spent or rolled', async () => {
      setLevel('required');
      const target = { actorId: actor.id, systemId: system.id, componentId: ingotComponent.id };
      await assertRefused('salvageComponent', () => f.salvageComponent(target));
      const salvage = (options) =>
        f.craftingEngine.salvage(actor.uuid, system.id, ingotComponent.id, options);
      await assertRefused('forged salvage option', () =>
        salvage({ trustedGroup: { checkId: 'c', hostRunId: 'h', kind: 'salvage' } })
      );
      await assertRefused('unknown run id', () => salvage({ runId: 'no-such-run' }));
      setLevel('optional');
      const rolled = rolls;
      const salvaged = await f.salvageComponent(target);
      assert.equal(
        salvaged.success,
        true,
        `an optional check is made as today: ${salvaged.message}`
      );
      assert.ok(rolls > rolled, 'the roll counter sees the check an ordinary salvage rolls');
    });

    await t.test('bulk salvage skips only the required row', async () => {
      setLevel('required');
      const other = oreComponent;
      system.salvageCraftingCheck.group.subjectsOff = [other.id];
      const before = ingot.system.quantity;
      const outcome = await f.salvageComponents({
        actorId: actor.id,
        interactive: false,
        targets: [
          { systemId: system.id, componentId: ingotComponent.id },
          { systemId: system.id, componentId: other.id },
        ],
      });
      const rows = outcome.items.map((row) => [row.componentId, row.outcome, row.skipReason]);
      assert.deepEqual(rows, [
        [ingotComponent.id, 'skipped', 'groupRequired'],
        [other.id, 'succeeded', null],
      ]);
      assert.equal(ingot.system.quantity, before, 'the required row spent nothing');
    });

    await t.test('a timed salvage begun before the check became required finishes', async () => {
      setLevel(null);
      ingotComponent.salvage.timeRequirement = { minutes: 0, hours: 1, days: 0 };
      try {
        const target = { actorId: actor.id, systemId: system.id, componentId: ingotComponent.id };
        const started = await f.salvageComponent(target);
        assert.equal(started.waiting, true, `the salvage waits: ${started.message}`);
        setLevel('required');
        const runId = started.salvageRun.id;
        const ores = ore.system.quantity;
        const later = Number(globalThis.game.time.worldTime) + 2 * 3600;
        await f.craftingEngine.processPendingSalvageRuns(later);
        const runs = f.salvageRunManager ?? f.craftingEngine._getSalvageRunManager();
        assert.ok(!runs.getActiveRun(actor, runId), 'the begun salvage is no longer waiting');
        assert.equal(ore.system.quantity, ores + 1, 'the begun salvage awards its result');
      } finally {
        delete ingotComponent.salvage.timeRequirement;
      }
    });
  });
});
