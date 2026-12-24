/**
 * Phase E's Simple gathering check, rolled by real Foundry dice: a one-task Simple system of its
 * own, its check rewritten per case and gathered through the public attempt on the GM client. A DC
 * every face meets and one no face meets decide the pass and the failure by construction; the
 * record must hold the real roll and the award must follow it. A formula Foundry cannot parse is
 * refused before any run, and a check switched off awards with no roll. Asserted in every profile;
 * nothing is captured. The system, its environment and every awarded item are removed afterwards.
 */

import { runStep } from './phase-e-system-check.mjs';

const SIMPLE = Object.freeze({
  system: 'Smoke Simple Gathering',
  environmentId: 'smoke-simple-gathering-env',
  taskId: 'smoke-simple-gathering-task',
  successItem: 'Smoke Simple Bloom',
  failureItem: 'Smoke Simple Ash',
});

/** The cases, each a check written before one gather and what that gather must leave. */
export const SIMPLE_GATHERING_CASES = Object.freeze([
  {
    step: 'simple-gathering-pass',
    check: { enabled: true, simple: { rollFormula: '1d20', dc: 1 } },
    expect: { started: true, status: 'succeeded', kind: 'check', awarded: 'successItem' },
  },
  {
    step: 'simple-gathering-fail',
    check: { enabled: true, simple: { rollFormula: '1d20', dc: 21 } },
    expect: { started: true, status: 'failed', kind: 'check', awarded: 'failureItem' },
  },
  {
    step: 'simple-gathering-unreadable',
    check: { enabled: true, simple: { rollFormula: '1d20 + bogus(', dc: 1 } },
    expect: { started: false, code: 'TASK_MISCONFIGURED' },
  },
  {
    step: 'simple-gathering-off',
    check: { enabled: false, simple: { rollFormula: '1d20', dc: 21 } },
    expect: { started: true, status: 'succeeded', kind: 'none', awarded: 'successItem' },
  },
]);

/** In-page: the Simple system, its two items as components, its slice and its environment. */
async function seedSimpleGathering(spec) {
  const csm = game.fabricate.getCraftingSystemManager();
  const types = [...(game.documentTypes?.Item ?? [])];
  const type = types.includes('loot') ? 'loot' : types.find((entry) => entry !== 'base');
  const items = await Item.createDocuments([
    { name: spec.successItem, type, img: 'icons/consumables/plants/leaf-herb-green.webp' },
    { name: spec.failureItem, type, img: 'icons/commodities/materials/powder-grey.webp' },
  ]);
  const seeded = { systemId: null, itemIds: items.map((item) => item.id) };
  try {
    const system = await csm.createSystem({
      name: spec.system,
      description: 'A Simple gathering check rolled by real dice.',
    });
    seeded.systemId = system.id;
    // Foundry does not promise a multi-document create's reply in request order, so by name.
    const componentOf = async (name) => {
      const item = items.find((entry) => entry.name === name);
      return (await csm.addItemFromUuid(system.id, item.uuid)).item.id;
    };
    const success = await componentOf(spec.successItem);
    const failure = await componentOf(spec.failureItem);
    await csm.updateSystem(system.id, {
      features: { gathering: true },
      gatheringCraftingCheck: { failureResultPolicy: 'always' },
    });
    const config = foundry.utils.deepClone(game.settings.get('fabricate', 'gatheringConfig') || {});
    const set = ({ id, name, componentId, role }) => ({
      id,
      name,
      ...(role && { role }),
      results: [{ id: `${id}-result`, componentId, quantity: 1 }],
    });
    config.systems = {
      ...config.systems,
      [system.id]: {
        resolutionMode: 'simple',
        tasks: [
          {
            id: spec.taskId,
            name: 'Tend the Smoke Bloom',
            description: 'A Simple task with a Success and a Failure set.',
            img: 'icons/consumables/plants/leaf-herb-green.webp',
            enabled: true,
            dropRows: [],
            resultGroups: [
              set({ id: 'smoke-simple-success', name: 'Success', componentId: success }),
              set({
                id: 'smoke-simple-failure',
                name: 'Failure',
                componentId: failure,
                role: 'failure',
              }),
            ],
          },
        ],
      },
    };
    await game.settings.set('fabricate', 'gatheringConfig', config);
    await game.fabricate.getGatheringEnvironmentStore().create({
      id: spec.environmentId,
      craftingSystemId: system.id,
      name: 'Smoke Simple Meadow',
      description: 'The Simple gathering check scenario.',
      img: 'icons/magic/nature/tree-spirit-green.webp',
      enabled: true,
      selectionMode: 'targeted',
      compositionMode: 'manual',
      enabledTaskIds: [spec.taskId],
    });
    return seeded;
  } catch (error) {
    if (seeded.systemId) await csm.deleteSystem(seeded.systemId).catch(() => {});
    await Item.deleteDocuments(seeded.itemIds).catch(() => {});
    throw error;
  }
}

/**
 * In-page: write `check` over the system's gathering check, gather once for `crafterId`, and
 * answer the start, the newest history record and the names awarded.
 */
async function gatherWith({ spec, systemId, crafterId, check }) {
  const csm = game.fabricate.getCraftingSystemManager();
  const prior = csm.getSystem(systemId).gatheringCraftingCheck;
  await csm.updateSystem(systemId, {
    gatheringCraftingCheck: { ...prior, ...check, simple: { ...prior.simple, ...check.simple } },
  });
  const actor = game.actors.get(crafterId);
  const runs = game.fabricate.getGatheringRunManager();
  // An award may stack onto a copy already held, so each name's quantity is compared.
  const held = () => {
    const counts = {};
    for (const item of actor.items) {
      counts[item.name] = (counts[item.name] ?? 0) + (Number(item.system?.quantity) || 1);
    }
    return counts;
  };
  const before = held();
  const seen = new Set(runs.getRunHistory(actor).map((record) => record.id));
  await game.fabricate.setSelectedGatheringActorId(crafterId);
  const started = await game.fabricate.startGatheringAttempt({
    rememberedActorId: crafterId,
    environmentId: spec.environmentId,
    taskId: spec.taskId,
  });
  const record = runs.getRunHistory(actor).find((entry) => !seen.has(entry.id)) ?? null;
  const data = record?.checkResult?.data ?? null;
  return {
    started: started?.accepted === true,
    codes: (started?.blockedReasons ?? []).map((reason) => reason?.code ?? reason),
    status: record?.status ?? null,
    kind: record?.resolutionSnapshot?.kind ?? null,
    mode: record?.resolutionSnapshot?.mode ?? null,
    // The versioned execute records the prepared formula under `rollFormula`.
    formula: data?.rollFormula ?? data?.formula ?? null,
    total: record?.checkResult?.value ?? data?.total ?? null,
    dc: data?.dc ?? null,
    awarded: Object.entries(held())
      .filter(([name, count]) => count > (before[name] ?? 0))
      .map(([name]) => name),
    faces: (data?.diceGroups ?? []).flatMap((group) => group?.results ?? []),
  };
}

/** The failures of one gather against its case, empty when it held. */
export function simpleGatheringFailures(testCase, outcome, names) {
  const { expect } = testCase;
  const failures = [];
  const differs = (field, want) => {
    if (outcome[field] !== want) failures.push(`${field} ${outcome[field]}, not ${want}`);
  };
  differs('started', expect.started);
  if (!expect.started) {
    if (!outcome.codes.includes(expect.code)) failures.push(`refused with ${outcome.codes}`);
    if (outcome.status !== null) failures.push(`a refused start recorded a ${outcome.status} run`);
    if (outcome.awarded.length > 0) failures.push(`a refused start awarded ${outcome.awarded}`);
    return failures;
  }
  differs('status', expect.status);
  differs('kind', expect.kind);
  if (expect.kind === 'check') {
    differs('mode', 'simple');
    differs('formula', testCase.check.simple.rollFormula);
    differs('dc', testCase.check.simple.dc);
    const rolled = Number.isInteger(outcome.total) && outcome.total >= 1 && outcome.total <= 20;
    if (!rolled) failures.push(`the recorded total ${outcome.total} is no face of a d20`);
    if (JSON.stringify(outcome.faces) !== JSON.stringify([outcome.total])) {
      failures.push(`the recorded die ${JSON.stringify(outcome.faces)} is not the total`);
    }
  }
  const want = [names[expect.awarded]];
  if (JSON.stringify(outcome.awarded) !== JSON.stringify(want)) {
    failures.push(`awarded ${JSON.stringify(outcome.awarded)}, not ${JSON.stringify(want)}`);
  }
  return failures;
}

/** In-page: remove the system, its environment, its world items and every copy awarded. */
async function removeSimpleGathering({ spec, seeded, crafterId }) {
  const settle = (work) =>
    Promise.resolve()
      .then(work)
      .catch(() => {});
  await settle(() => game.fabricate.getGatheringEnvironmentStore().delete(spec.environmentId));
  if (seeded.systemId) {
    await settle(() => game.fabricate.getCraftingSystemManager().deleteSystem(seeded.systemId));
  }
  const actor = game.actors.get(crafterId);
  const names = new Set([spec.successItem, spec.failureItem]);
  const copies = (actor?.items ?? []).filter((item) => names.has(item.name)).map((item) => item.id);
  if (copies.length > 0) await settle(() => actor.deleteEmbeddedDocuments('Item', copies));
  const present = seeded.itemIds.filter((id) => game.items.has(id));
  if (present.length > 0) await settle(() => Item.deleteDocuments(present));
}

export async function runSimpleGathering(ctx) {
  const { page } = ctx;
  const crafterId = ctx.shared.cleanup?.crafterId;
  process.stdout.write('  Proving the Simple gathering check with real dice...\n');
  let seeded = null;
  await runStep(ctx, 'simple-gathering-seed', async () => {
    if (!crafterId) throw new Error('no crafter to gather with');
    seeded = await page.evaluate(seedSimpleGathering, SIMPLE);
    return { systemId: seeded.systemId };
  });
  if (!seeded) return;
  try {
    for (const testCase of SIMPLE_GATHERING_CASES) {
      await runStep(ctx, testCase.step, async () => {
        const outcome = await page.evaluate(gatherWith, {
          spec: SIMPLE,
          systemId: seeded.systemId,
          crafterId,
          check: testCase.check,
        });
        const failures = simpleGatheringFailures(testCase, outcome, SIMPLE);
        if (failures.length > 0) throw new Error(failures.join('; '));
        return { total: outcome.total, status: outcome.status };
      });
    }
  } finally {
    await page.evaluate(removeSimpleGathering, { spec: SIMPLE, seeded, crafterId });
  }
}
