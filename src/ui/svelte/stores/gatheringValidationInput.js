/**
 * What system validation reads for a system's Gathering Resolution Mode findings: its raw
 * gathering slice, that slice's tasks and the world seam the resolver reads.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { gatheringWorldSeam } from './gatheringWorldSeam.js';

/** `{ slice, tasks, world }` for `systemId`, read from the `gatheringConfig` setting now. */
export function gatheringValidationInput(services, systemId) {
  const slice = services.getSetting?.('gatheringConfig')?.systems?.[systemId] ?? null;
  const world = gatheringWorldSeam(services);
  return { slice, tasks: arrayOrEmpty(slice?.tasks), world };
}
