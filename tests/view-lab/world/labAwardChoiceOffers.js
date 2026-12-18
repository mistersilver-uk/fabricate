/**
 * What each owed award-choice lab state offers the player, and the run that owes it: the open
 * pick of up to two, the forfeit with nothing claimable, and an All-of kit claimable or blocked by
 * its retired ingot.
 */

const INGOT = Object.freeze({ id: 'ingot', componentId: 'sm-iron-ingot', quantity: 2 });
const BOUNTY = Object.freeze({
  id: 'bounty',
  kind: 'currency',
  unit: 'gp',
  quantity: 12,
  label: 'Guild bounty',
});
const LORE = Object.freeze({
  id: 'lore',
  kind: 'knowledge',
  recipeId: 'sm-r-longsword',
  quantity: 1,
});
const KNOWN = Object.freeze({
  id: 'known',
  kind: 'knowledge',
  recipeId: 'sm-r-horseshoe',
  quantity: 1,
});
const RETIRED = Object.freeze({ id: 'retired', componentId: 'sm-retired-ingot', quantity: 2 });

/** The smith's kit, an ingot and the guild bounty awarded together, each row under its own id. */
const KIT = Object.freeze({
  id: 'kit',
  allOf: [
    { ...INGOT, id: 'kit-ingot' },
    { ...BOUNTY, id: 'kit-bounty' },
  ],
});

export const AWARD_CHOICE_OFFERS = Object.freeze({
  open: { runId: 'lab-v1-award-choice', alternatives: [INGOT, BOUNTY, LORE, KNOWN] },
  forfeit: {
    runId: 'lab-v1-award-choice-forfeit',
    alternatives: [
      RETIRED,
      { id: 'marks', kind: 'currency', unit: 'mark', quantity: 3, label: 'Guild marks' },
      KNOWN,
    ],
  },
  allOf: { runId: 'lab-v1-award-choice-all-of', alternatives: [KIT, LORE, INGOT] },
  allOfBlocked: {
    runId: 'lab-v1-award-choice-all-of-blocked',
    alternatives: [
      {
        id: 'worn-kit',
        allOf: [
          { ...INGOT, id: 'worn-ingot' },
          { ...RETIRED, id: 'worn-retired' },
        ],
      },
      KIT,
      LORE,
    ],
  },
});
