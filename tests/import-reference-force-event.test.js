/**
 * An import reports a gathering trigger's `forceEventId` that names no event in the payload's
 * library, on every slot, and keeps the id as authored: copy mode keeps event ids.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  REFERENCE_KINDS,
  resolveImportReferences,
} from '../src/systems/importReferenceResolver.js';

const ALWAYS = { type: 'rollTotal', operator: '>=', value: 1 };
const forcing = (id, forceEventId) => ({ id, condition: ALWAYS, forceEventId });

function payload({ library = true } = {}) {
  const slot = (id, eventId) => ({ checkBreakage: { triggers: [forcing(id, eventId)] } });
  return {
    system: {
      id: 'sys',
      gatheringCraftingCheck: {
        simple: slot('simple-gone', 'event-gone'),
        routed: slot('routed-kept', 'event-quake'),
        progressive: slot('progressive-gone', 'event-lost'),
      },
    },
    ...(library && {
      gatheringConfig: { system: { events: [{ id: 'event-quake', name: 'Quake' }] } },
    }),
  };
}

const triggerLinks = (references) =>
  references
    .filter((entry) => entry.ownerType === 'trigger')
    .map(({ kind, ownerId, referenceValue, disposition }) => [
      kind,
      ownerId,
      referenceValue,
      disposition,
    ]);

test('a trigger forcing an event the library lacks is reported, on every slot', async () => {
  const { resolved, unresolvedReferences } = await resolveImportReferences(payload());
  assert.deepEqual(triggerLinks(unresolvedReferences), [
    [REFERENCE_KINDS.EVENT_LINK, 'simple-gone', 'event-gone', 'reported'],
    [REFERENCE_KINDS.EVENT_LINK, 'progressive-gone', 'event-lost', 'reported'],
  ]);
  const kept = resolved.system.gatheringCraftingCheck.simple.checkBreakage.triggers[0];
  assert.equal(kept.forceEventId, 'event-gone', 'the id is kept as authored');
});

test('a payload with no gathering library reports no trigger link', async () => {
  const { unresolvedReferences } = await resolveImportReferences(payload({ library: false }));
  assert.deepEqual(triggerLinks(unresolvedReferences), []);
});
