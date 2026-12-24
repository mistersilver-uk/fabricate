/**
 * The seed of the progressive results row (GA35): a Progressive system of its own, written through
 * the shared gathering writes (`gatheringWrites.mjs`) over the items the mode-card seed made. It
 * stores its mode, so no upgrade touches it, and the row deletes it after its record.
 */

import { createGatheringSystem, storeGatheringSlices } from './gatheringWrites.mjs';

/**
 * GA35's system, seeded in the shape a 1.38.0 world stores: Progressive in its slice, its check on
 * with one custom gathering trigger, and one task whose single result set is three ordered steps,
 * each a component with its own DC, the middle one carrying a gathering complication that names
 * the trigger.
 */
export function progressiveSeedSpec() {
  const trigger = {
    id: 'parity-thorn-trigger-shallow',
    condition: { type: 'progressiveValue', operator: '<=', value: 5 },
    outcome: 'none',
    breakTools: false,
  };
  return {
    name: 'Thornfield Delving',
    trigger,
    check: {
      enabled: true,
      progressive: {
        rollFormula: '1d20 + @skills.nat.total',
        thresholds: { success: 10 },
        awardMode: 'equal',
        checkBreakage: { triggers: [trigger] },
      },
    },
    steps: [
      { item: 'herb', dc: 4 },
      {
        item: 'root',
        dc: 7,
        complication: {
          id: 'parity-thorn-cave-in',
          name: 'Barrow Cave-in',
          description: 'The barrow wall slumps onto the dig.',
          severity: 'minor',
          visibility: 'gmOnly',
          activities: { crafting: false, salvage: false, gathering: true },
          match: 'any',
          when: {
            stageAwarded: false,
            stagePartial: true,
            stageMissed: false,
            checkTrigger: trigger.id,
          },
          rollCondition: { enabled: false, expr: '1d20', cmp: 'eq', value: '1' },
          effectRoll: { enabled: false, expr: '1d4', label: '' },
        },
      },
      { item: 'moss', dc: 11 },
    ],
    task: {
      id: 'parity-thorn-dig',
      name: 'Dig the Thorn Barrow',
      groupId: 'parity-thorn-dig-steps',
      stepId: (item) => `parity-thorn-dig-step-${item}`,
    },
  };
}

/**
 * Create GA35's system from `spec` (`progressiveSeedSpec`) over the world items `items`, each step
 * a component with its DC and any complication, and store its Progressive slice; answers
 * `{ id, name, components }`, `components` each step item's component id.
 */
export async function seedProgressiveSystem(page, { spec, items }) {
  const system = await page.evaluate(createGatheringSystem, {
    name: spec.name,
    description: `${spec.name}, for the progressive results row.`,
    items: Object.fromEntries(spec.steps.map((step) => [step.item, items[step.item]])),
    patches: Object.fromEntries(
      spec.steps.map((step) => [
        step.item,
        { difficulty: step.dc, complications: step.complication ? [step.complication] : [] },
      ])
    ),
    update: { features: { gathering: true }, gatheringCraftingCheck: spec.check },
  });
  await page.evaluate(storeGatheringSlices, {
    slices: {
      [system.id]: {
        resolutionMode: 'progressive',
        tasks: [
          {
            id: spec.task.id,
            name: spec.task.name,
            description: `${spec.task.name}, for the progressive results row.`,
            img: 'icons/consumables/plants/dried-herb-bundle-brown.webp',
            enabled: true,
            dropRows: [],
            resultGroups: [
              {
                id: spec.task.groupId,
                name: '',
                results: spec.steps.map((step) => ({
                  id: spec.task.stepId(step.item),
                  componentId: system.components[step.item],
                  quantity: 1,
                })),
              },
            ],
          },
        ],
      },
    },
  });
  return system;
}

/** In-page: whether `taskId`'s first result set in `systemId` stores its result ids as `order`. */
export function storesStepOrder({ systemId, taskId, order }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry?.id === taskId);
  const stored = (task?.resultGroups?.[0]?.results ?? []).map((result) => result?.id);
  return JSON.stringify(stored) === JSON.stringify(order);
}

/** In-page: the stored result ids of `taskId`'s first result set in `systemId`, in order. */
export function storedStepOrder({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
  const task = (slice?.tasks ?? []).find((entry) => entry?.id === taskId);
  return (task?.resultGroups?.[0]?.results ?? []).map((result) => result?.id);
}

/** In-page: delete the crafting system `systemId` through the manager, which removes its slice. */
export async function deleteProgressiveSystem({ systemId }) {
  await game.fabricate.getCraftingSystemManager().deleteSystem(systemId);
  return systemId;
}
