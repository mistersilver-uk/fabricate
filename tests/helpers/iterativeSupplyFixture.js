/** The Session Supply a real Journal listing gives a lab ironworks run, for tests that hand-build runs. */
import { makeGetFlag, seedFabricateFlag } from '../view-lab/world/labFlags.js';
import { seedIterativeWorkpieces } from '../view-lab/world/labIterativeRuns.js';
import { seedSupplyEntries } from '../view-lab/world/labIterativeSupply.js';

import {
  WORKPIECE_ACTOR,
  WORKPIECE_PLAYER,
  workpieceActor,
  workpieceContent,
  workpieceListing,
} from './iterativeJournalListing.js';

/** `supply` of the lab `iterative` state, with `entry` banked when given; the env must be installed. */
export function workpieceSupply(iterative, entry = null) {
  const actor = workpieceActor();
  seedSupplyEntries([actor], iterative);
  if (entry) {
    seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { 'lab-ironworks': entry });
  }
  actor.getFlag = makeGetFlag(actor);
  const { content } = workpieceContent(iterative);
  const containers = seedIterativeWorkpieces(
    {
      actorUuid: WORKPIECE_ACTOR.uuid,
      userId: WORKPIECE_PLAYER.id,
      systems: content.systems,
      recipes: content.recipes,
    },
    'iterative-cards'
  );
  const active = Object.values(containers.craftingRuns.active);
  return workpieceListing({ active, iterative, actor }).activeRuns[0].iterative.supply;
}
