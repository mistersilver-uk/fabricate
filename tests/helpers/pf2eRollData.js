/**
 * A pf2e-shaped actor for Character Prerequisite tests: its `getRollData()` returns `{ actor }`,
 * whose `system` is a prototype getter, so an `actor.`-rooted path resolves only against the live
 * object and never against a structured or JSON clone.
 */
export class Pf2eActor {
  constructor(rank) {
    this.rank = rank;
  }

  get system() {
    return { skills: { crafting: { rank: this.rank } } };
  }
}

/** Live pf2e roll data for a crafting `rank`. */
export const pf2eRollData = (rank) => ({ actor: new Pf2eActor(rank) });

/** A minimal pf2e character whose `getRollData()` is live. */
export const pf2eCharacter = (rank) => {
  const live = pf2eRollData(rank);
  return { id: 'pf', name: 'Pf', getRollData: () => live };
};

/** A prerequisite met at crafting rank 1 or more, through the pf2e `actor.` root. */
export const TRAINED = Object.freeze({
  id: 'trained',
  name: 'Trained crafter',
  path: 'actor.system.skills.crafting.rank',
  op: 'gte',
  value: 1,
});
