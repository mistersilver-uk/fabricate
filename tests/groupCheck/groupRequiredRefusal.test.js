/**
 * A required group check refuses a plain craft or salvage at every public entry point, through the
 * real boot, facade, Journal authority and engine: nothing is spent, rolled, run or recorded.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeGroupSettings } from '../../src/systems/groupCheck/groupSettings.js';
import { withFabricateLifecycleReplay } from '../helpers/extension-composition-harness.js';

const REQUIRED = 'group-check-required';
/** The answer fields a failure message shows; a result Item is circular. */
const ANSWER_KEYS = ['success', 'refused', 'reason', 'code', 'message'];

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
    const salvageRuns = f.getSalvageRunManager();
    const activeSalvageRun = (component, who = actor) =>
      salvageRuns.findActiveRunForComponent(who, system.id, component.id);

    /** Put back every shared setting a subtest changes, so the subtests run in any order. */
    async function reset() {
      setLevel(null);
      system.requirements.time.enabled = false;
      for (const component of [ingotComponent, oreComponent]) {
        component.salvage.enabled = true;
        delete component.salvage.timeRequirement;
        const run = activeSalvageRun(component);
        if (run) await salvageRuns.discardRun(actor, run.id);
      }
      ore.system.quantity = 20;
      ingot.system.quantity = 20;
    }
    t.afterEach(reset);

    const context = (kind) => ({ checkId: 'c', hostRunId: 'h', kind });
    /** A plain, a frozen and a cloned look-alike of a trusted context of `kind`. */
    const forgeries = (kind) => [
      context(kind),
      Object.freeze(context(kind)),
      structuredClone(createTrustedGroupContext(context(kind))),
    ];

    let serial = 0;
    function ingotRecipe(extra = {}) {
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
        ...extra,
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

    /** Not refused as a group subject: the answer is the engine's own, whatever it is. */
    function assertNotGroupRefused(label, answer) {
      assert.notEqual(answer?.reason, REQUIRED, `${label}: ${JSON.stringify(answer, ANSWER_KEYS)}`);
    }

    /** A Journal reply carries the reason and message; only the engine's answer carries `refused`. */
    async function assertRefused(label, call, { journal = false } = {}) {
      const before = snapshot();
      const recorded = structuredClone(requests());
      const answer = await call();
      const seen = `${label}: ${JSON.stringify(answer, ANSWER_KEYS)}`;
      assert.equal(answer?.success, false, seen);
      if (!journal) assert.equal(answer?.refused, true, seen);
      assert.equal(answer?.reason, REQUIRED, seen);
      assert.ok(answer?.message, `${label}: the refusal carries a message`);
      assert.equal(snapshot(), before, `${label}: nothing is spent, rolled, run or recorded`);
      assertOnlyRefusalsRecorded(label, recorded);
      return answer;
    }

    const craftOptions = (recipe) => ({
      actorId: actor.id,
      recipeId: recipe.id,
      componentSourceActorIds: [actor.id],
    });
    const engineCraft = (recipe, options = {}) =>
      f.craftingEngine.craft(actor, [actor], recipe, null, options);
    const salvage = (component, options = {}, who = actor) =>
      f.craftingEngine.salvage(who.uuid, system.id, component.id, options);
    const salvageTarget = (component) => ({
      actorId: actor.id,
      systemId: system.id,
      componentId: component.id,
    });

    await t.test(
      'craftRecipe, craft and the macro craft are refused before the run starts',
      async () => {
        setLevel('required');
        const recipe = ingotRecipe();
        await assertRefused('craftRecipe', () => f.craftRecipe(craftOptions(recipe)), {
          journal: true,
        });
        await assertRefused('craft', () => f.craft(actor, recipe.id), { journal: true });
        await assertRefused('macro craft', () => globalThis.fabricate.craft(actor, recipe.id), {
          journal: true,
        });
        setLevel('optional');
        const rolled = rolls;
        const crafted = await f.craftRecipe(craftOptions(recipe));
        assert.equal(
          crafted.success,
          true,
          `an optional check is made as today: ${crafted.message}`
        );
        assert.ok(rolls > rolled, 'the roll counter sees the check an ordinary craft rolls');
      }
    );

    await t.test('only a trusted crafting context passes the plain craft gate', async () => {
      setLevel('required');
      const recipe = ingotRecipe();
      await assertRefused('engine craft', () => engineCraft(recipe));
      for (const forged of [
        ...forgeries('crafting'),
        createTrustedGroupContext(context('salvage')),
      ]) {
        await assertRefused('forged option', () => engineCraft(recipe, { trustedGroup: forged }));
      }
      const trusted = createTrustedGroupContext(context('crafting'));
      const admitted = await engineCraft(recipe, { trustedGroup: trusted });
      assert.equal(admitted.success, true, `a trusted context crafts: ${admitted.message}`);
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
            trustedGroup: context('crafting'),
          },
        });
      await assertRefused('start payload', start, { journal: true });
    });

    await t.test('only a trusted crafting context passes the versioned start gate', async () => {
      setLevel('required');
      const recipe = ingotRecipe();
      const engine = Object.create(f.craftingEngine);
      engine.versionedRunAuthority = {
        consumeExecutionGrant: async (_grant, { requestId }) => ({ operationId: requestId }),
      };
      const start = (trustedGroup) =>
        engine.startVersionedRun({
          viewer: globalThis.game.user,
          actor,
          sourceActors: [actor],
          recipeId: recipe.id,
          selectionPlan: { selectedIngredientSetId: recipe.ingredientSets[0].id },
          executionGrant: 'grant',
          requestId: `start-${++serial}`,
          trustedGroup,
        });
      await assertRefused('versioned start', () => start(undefined));
      for (const forged of [
        ...forgeries('crafting'),
        createTrustedGroupContext(context('salvage')),
      ]) {
        await assertRefused('forged start argument', () => start(forged));
      }
      const started = await start(createTrustedGroupContext(context('crafting')));
      assert.equal(started.success, true, `a trusted context starts: ${started.message}`);
    });

    await t.test('an unversioned run keeps its terms, and only its own recipe passes', async () => {
      const recipe = ingotRecipe();
      const other = ingotRecipe();
      const run = await f.craftingRunManager.createRun(actor, recipe, [actor], null);
      const otherRun = await f.craftingRunManager.createRun(actor, other, [actor], null);
      setLevel('required');
      await assertRefused('a run of another recipe', () =>
        engineCraft(ingotRecipe(), { runId: otherRun.id })
      );
      await assertRefused('an unknown run id', () => engineCraft(recipe, { runId: 'no-such-run' }));
      await assertRefused('a new run', () => engineCraft(ingotRecipe()));
      const resumed = await engineCraft(recipe, { runId: run.id });
      assert.equal(resumed.success, true, `the begun run keeps its terms: ${resumed.message}`);
    });

    await t.test(
      'a versioned craft under way finishes after its check becomes required',
      async () => {
        system.requirements.time.enabled = true;
        const recipe = ingotRecipe({ timeRequirement: { minutes: 0, hours: 1, days: 0 } });
        const started = await f.craftRecipe(craftOptions(recipe));
        assert.equal(started.success, true, `the craft starts: ${started.message}`);
        const run = f.craftingRunManager.findActiveRunForRecipe(actor, recipe.id);
        assert.equal(run?.status, 'waitingTime', 'the craft waits on its time requirement');
        setLevel('required');
        const clock = globalThis.game.time;
        const now = clock.worldTime;
        clock.worldTime = now + 2 * 3600;
        try {
          const finished = await f.executeJournalRunCommand({
            actorUuid: actor.uuid,
            runType: 'crafting',
            runId: run.id,
            expectedRevision: f.craftingRunManager.getActiveRun(actor, run.id).runRevision,
            action: 'execute',
            payload: { trigger: 'manual', sourceActorUuids: [actor.uuid] },
          });
          assert.equal(finished.success, true, `the begun craft finishes: ${finished.message}`);
        } finally {
          clock.worldTime = now;
        }
      }
    );

    await t.test('a subject that is not a group subject is crafted as today', async () => {
      setLevel('required');
      const switchedOff = ingotRecipe();
      system.craftingCheck.group.subjectsOff = [switchedOff.id];
      const crafted = await f.craftRecipe(craftOptions(switchedOff));
      assert.equal(crafted.success, true, `a switched-off recipe crafts: ${crafted.message}`);
      const first = ingotRecipe();
      const multiStep = ingotRecipe({
        steps: [0, 1].map((index) => ({
          id: `${first.id}-step-${index}`,
          name: `Stage ${index + 1}`,
          ingredientSets: first.ingredientSets.map((set) => set.toJSON?.() ?? set),
          resultGroups: first.resultGroups.map((group) => group.toJSON?.() ?? group),
        })),
      });
      assertNotGroupRefused('multi-step', await f.craftRecipe(craftOptions(multiStep)));
    });

    await t.test('only a trusted salvage context passes the salvage gate', async () => {
      setLevel('required');
      await assertRefused('salvageComponent', () =>
        f.salvageComponent(salvageTarget(ingotComponent))
      );
      for (const forged of [
        ...forgeries('salvage'),
        createTrustedGroupContext(context('crafting')),
      ]) {
        await assertRefused('forged salvage option', () =>
          salvage(ingotComponent, { trustedGroup: forged })
        );
      }
      await assertRefused('unknown run id', () =>
        salvage(ingotComponent, { runId: 'no-such-run' })
      );
      const trusted = createTrustedGroupContext(context('salvage'));
      const admitted = await salvage(ingotComponent, { trustedGroup: trusted });
      assert.equal(admitted.success, true, `a trusted context salvages: ${admitted.message}`);
      setLevel('optional');
      const rolled = rolls;
      const salvaged = await f.salvageComponent(salvageTarget(ingotComponent));
      assert.equal(
        salvaged.success,
        true,
        `an optional check is made as today: ${salvaged.message}`
      );
      assert.ok(rolls > rolled, 'the roll counter sees the check an ordinary salvage rolls');
    });

    await t.test('a component that is not a group subject is salvaged as today', async () => {
      setLevel('required');
      system.salvageCraftingCheck.group.subjectsOff = [oreComponent.id];
      const salvaged = await f.salvageComponent(salvageTarget(oreComponent));
      assert.equal(
        salvaged.success,
        true,
        `a switched-off component salvages: ${salvaged.message}`
      );
      ingotComponent.salvage.enabled = false;
      assertNotGroupRefused(
        'salvage disabled',
        await f.salvageComponent(salvageTarget(ingotComponent))
      );
    });

    await t.test(
      'a salvage under way resumes, and no other run lets a salvage through',
      async () => {
        ingotComponent.salvage.timeRequirement = { minutes: 0, hours: 1, days: 0 };
        const started = await f.salvageComponent(salvageTarget(ingotComponent));
        assert.equal(started.waiting, true, `the salvage waits: ${started.message}`);
        const runId = started.salvageRun.id;
        setLevel('required');
        assertNotGroupRefused('found run', await f.salvageComponent(salvageTarget(ingotComponent)));
        assertNotGroupRefused('named run', await salvage(ingotComponent, { runId }));
        await assertRefused('another component with this run', () =>
          salvage(oreComponent, { runId })
        );
        await assertRefused('another actor with this run', () =>
          salvage(oreComponent, { runId }, world.actorList[1])
        );
        assert.ok(salvageRuns.getActiveRun(actor, runId), 'a group refusal ends no run');
      }
    );

    await t.test('a timed salvage begun before the check became required finishes', async () => {
      ingotComponent.salvage.timeRequirement = { minutes: 0, hours: 1, days: 0 };
      const started = await f.salvageComponent(salvageTarget(ingotComponent));
      assert.equal(started.waiting, true, `the salvage waits: ${started.message}`);
      setLevel('required');
      const runId = started.salvageRun.id;
      const ores = ore.system.quantity;
      await f.craftingEngine.processPendingSalvageRuns(
        Number(globalThis.game.time.worldTime) + 2 * 3600
      );
      assert.ok(!salvageRuns.getActiveRun(actor, runId), 'the begun salvage is no longer waiting');
      assert.equal(ore.system.quantity, ores + 1, 'the begun salvage awards its result');
    });

    const bulk = (componentIds, extra = {}) =>
      f.salvageComponents({
        actorId: actor.id,
        interactive: false,
        targets: componentIds.map((componentId) => ({ systemId: system.id, componentId })),
        ...extra,
      });
    const rowsOf = (outcome) =>
      outcome.items.map((row) => [row.componentId, row.outcome, row.skipReason]);

    await t.test('bulk salvage skips only the required row', async () => {
      setLevel('required');
      system.salvageCraftingCheck.group.subjectsOff = [oreComponent.id];
      const before = ingot.system.quantity;
      const outcome = await bulk([ingotComponent.id, oreComponent.id]);
      assert.deepEqual(rowsOf(outcome), [
        [ingotComponent.id, 'skipped', 'groupRequired'],
        [oreComponent.id, 'succeeded', null],
      ]);
      assert.equal(ingot.system.quantity, before, 'the required row spent nothing');
    });

    await t.test('a bulk of required rows spends, rolls and records nothing', async () => {
      setLevel('required');
      const before = snapshot();
      const ids = [ingotComponent.id, ingotComponent.id, oreComponent.id];
      const outcome = await bulk(ids);
      assert.deepEqual(rowsOf(outcome), [
        [ingotComponent.id, 'skipped', 'groupRequired'],
        [ingotComponent.id, 'skipped', 'duplicate'],
        [oreComponent.id, 'skipped', 'groupRequired'],
      ]);
      assert.equal(outcome.counts.skipped, 3);
      assert.equal(outcome.posted, false, 'no card is posted');
      assert.equal(snapshot(), before, 'nothing is spent, rolled, run or recorded');
    });

    await t.test('a row made required after the pre-flight is refused by the engine', async () => {
      setLevel('required');
      system.salvageCraftingCheck.group.subjectsOff = [oreComponent.id, ingotComponent.id];
      const before = ingot.system.quantity;
      const onProgress = () => {
        system.salvageCraftingCheck.group.subjectsOff = [oreComponent.id];
      };
      const outcome = await bulk([oreComponent.id, ingotComponent.id], { onProgress });
      const [, refused] = outcome.items;
      assert.deepEqual(rowsOf(outcome), [
        [oreComponent.id, 'succeeded', null],
        [ingotComponent.id, 'refused', null],
      ]);
      assert.ok(refused.message, 'the refused row carries its message');
      assert.equal(ingot.system.quantity, before, 'the refused row spent nothing');
    });
  });
});

// A required check opened as a group, through the group craft world's real engine and commands.
const STAGES = (count) => Array.from({ length: count }, (_, index) => ({ id: `s${index}` }));

test('a required group check keeps its opening rules and its last-stage rule', async (t) => {
  const { groupCraftWorld, USERS } = await import('./groupCraftWorld.js');
  const required = (group, options = {}) =>
    groupCraftWorld({ ...options, group: { level: 'required', rollShape: 'stages', ...group } });

  await t.test('opens as a group, which the solo gate refuses', async () => {
    const world = required({ stages: STAGES(2) });
    assert.equal((await world.start(null)).reason, REQUIRED);
    const opened = await world.start({});
    assert.equal(opened.success, true, opened.reason);
  });

  await t.test('refuses a starterOnly open, recording nothing', async () => {
    const world = required({ stages: STAGES(2) });
    assert.equal((await world.start({ starterOnly: true })).reason, 'starter-only-required');
    assert.deepEqual(world.manager.getActiveRuns(world.starter), []);
  });

  await t.test('refuses the last stage to the character who rolled every other', async () => {
    const world = required({ stages: STAGES(2) });
    await world.start({});
    await world.contribute(world.ana, 'stage:s0', USERS.p2);
    const last = await world.contribute(world.ana, 'stage:s1', USERS.p2);
    assert.equal(last.reason, 'last-stage-same-character');
    assert.equal(world.record().contributions.length, 1);
  });

  await t.test('refuses too few characters under sameCharacter refused', async () => {
    const world = required({ stages: STAGES(3), sameCharacter: 'refused' });
    world.party.memberActorUuids = [world.starter.uuid, world.ana.uuid];
    assert.equal((await world.start({})).reason, 'too-few-characters');
    assert.deepEqual(world.manager.getActiveRuns(world.starter), []);
  });

  await t.test('refuses a solo execute of a run begun as a group', async () => {
    const world = required({ stages: STAGES(2) }, { time: { minutes: 0, hours: 1, days: 0 } });
    const started = await world.start({});
    assert.equal(started.success, true, started.reason);
    world.clock.worldTime += 3600;
    const solo = await world.onHost(USERS.p1, 'execute', {
      trigger: 'manual',
      sourceActorUuids: [world.starter.uuid],
    });
    assert.equal(solo.reason, REQUIRED);
    assert.equal(world.blades(), 0);
  });

  await t.test('never refuses an execute of a run that accepted no terms', async () => {
    const world = groupCraftWorld({
      group: { help: { min: 0 } },
      skills: { starter: 10 },
      time: { minutes: 0, hours: 1, days: 0 },
    });
    assert.equal((await world.start(null)).success, true);
    // A run stored before runs kept their accepted terms.
    delete world.starter._flags.fabricate['fabricate.craftingRuns'].active[world.runId]
      .termsSnapshot;
    assert.equal(Object.hasOwn(world.hostRun(), 'termsSnapshot'), false);
    world.system.craftingCheck.group = normalizeGroupSettings({ level: 'required' });
    world.clock.worldTime += 3600;
    const crafted = await world.onHost(USERS.p1, 'execute', {
      trigger: 'manual',
      sourceActorUuids: [world.starter.uuid],
    });
    assert.equal(crafted.success, true, crafted.reason);
    assert.equal(world.blades(), 1);
  });
});
