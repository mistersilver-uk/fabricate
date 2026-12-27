/**
 * The `gatheringSystemMode` seeds for a Progressive task's award-step ladder in its rail: Scrape
 * Ridge Moss spends its total down five steps, Bitterbark (DC 3), Frostcap Mushroom (4),
 * Emberbloom (5) twice and Frostcap again, under each of the three award cards, so the lab's
 * roll of 20 runs out before the last step. The second step awards two, so its name reads its
 * amount. Each component carries one gathering complication:
 * one on a granted step, one on a missed step, and one its own dice decide, so a rolled ladder
 * shows Fires, Clear and Undecided.
 */
import { LAB_SYSTEM_IDS } from './labContent.js';

const RIDGEMOSS = 'hb-task-ridgemoss';
const STEPS = Object.freeze([
  'hb-bitterbark',
  'hb-frostcap',
  'hb-emberbloom',
  'hb-emberbloom',
  'hb-frostcap',
]);

const ladder = (award) => ({ mode: 'progressive', check: true, ladder: true, award });

/** Each flag value as the Progressive seed it reads. */
export const LADDER_SEEDS = Object.freeze({
  'progressive-ladder': ladder({ awardMode: 'equal' }),
  'progressive-ladder-highest': ladder({ awardMode: 'exceed', awardStages: 'highest' }),
  'progressive-ladder-partial': ladder({ awardMode: 'partial' }),
});

/** A gathering-only complication, read-only on the ladder. */
const complication = (id, name, when, rollCondition = { enabled: false }) => ({
  id,
  name,
  description: '',
  severity: 'minor',
  visibility: 'gmOnly',
  activities: { crafting: false, salvage: false, gathering: true },
  match: 'any',
  when: {
    stageAwarded: false,
    stagePartial: false,
    stageMissed: false,
    checkTrigger: null,
    ...when,
  },
  rollCondition: { expr: '1d20', cmp: 'lt', value: '10', ...rollCondition },
  effectRoll: { enabled: false, expr: '', label: '' },
});

const COMPLICATIONS = Object.freeze({
  'hb-bitterbark': [
    complication('lab-comp-spoiled', 'Spoiled in the taking', { stageAwarded: true }),
  ],
  'hb-frostcap': [complication('lab-comp-shards', 'The cap shatters', { stageMissed: true })],
  'hb-emberbloom': [complication('lab-comp-wrong-root', 'Wrong root', {}, { enabled: true })],
});

/** Scrape Ridge Moss's five award steps, and a gathering complication on each step's component. */
export function seedLadderSteps(content, slice) {
  const results = STEPS.map((componentId, index) => ({
    id: `lab-ladder-step-${index + 1}`,
    componentId,
    quantity: index === 1 ? 2 : 1,
  }));
  const steps = { id: `${RIDGEMOSS}-success`, name: 'Success', results };
  slice.tasks = slice.tasks.map((task) =>
    task.id === RIDGEMOSS ? { ...task, resultGroups: [steps] } : task
  );
  const system = content.systems.find((entry) => entry.id === LAB_SYSTEM_IDS.HERBALISM);
  system.components = system.components.map((entry) =>
    COMPLICATIONS[entry.id]
      ? { ...entry, complications: [...(entry.complications ?? []), ...COMPLICATIONS[entry.id]] }
      : entry
  );
}
