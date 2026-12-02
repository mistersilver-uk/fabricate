/**
 * The forge world of `iterativeCommandWorld` with Property macros on and `CAPTURE` linked on every
 * live result and choice member, so S-1's live-recipe bound passes it. Each call of a captured
 * macro records its uuid, its context and a copy of `context.iterative` as it arrived.
 */
import { iterativeCommandWorld } from './iterativeCommandWorld.js';

export const CAPTURE = 'Macro.capture';
export const FORGED = 'Macro.forged-capture';

/** Resolves `CAPTURE` and `FORGED` ahead of the world's own `fromUuid`; answers the calls list. */
export function installCaptureMacros(body = '') {
  const seen = [];
  const script = (uuid) => ({
    type: 'script',
    command: `globalThis.__macroSeen.push({ uuid: ${JSON.stringify(uuid)}, context, iterative: structuredClone(context.iterative) }); ${body} return null;`,
  });
  const macros = { [CAPTURE]: script(CAPTURE), [FORGED]: script(FORGED) };
  const previous = globalThis.fromUuid;
  Object.assign(globalThis, {
    __macroSeen: seen,
    fromUuid: async (uuid) => macros[uuid] ?? (await previous?.(uuid)) ?? null,
  });
  return seen;
}

const pickGroup = () => ({
  id: 'pick',
  awardStrategy: 'upTo',
  awardCount: 1,
  alternatives: [
    { id: 'gem', componentId: 'blade', quantity: 1, propertyMacroUuid: CAPTURE },
    { id: 'dross', componentId: 'slag', quantity: 1 },
  ],
});

/** A one-step forge unless `steps` says otherwise; `choice` adds a pick to every Plain group. */
export function macroWorld({ choice = false, body = '', ...options } = {}) {
  const world = iterativeCommandWorld({ steps: 1, ...options });
  world.system.features.propertyMacros = true;
  for (const step of world.recipe.getExecutionSteps()) {
    for (const group of step.resultGroups) {
      for (const result of group.results) result.propertyMacroUuid = CAPTURE;
      if (choice && group.id.endsWith('-plain')) {
        group.results.push(new group.results[0].constructor(pickGroup()));
      }
    }
  }
  world.seen = installCaptureMacros(body);
  return world;
}

/** `chooseAward` of `picks` from the `pick` choice, as the elected GM receives it. */
export const chooseAward = (world, picks) =>
  world.service.executeJournalRunCommand(
    {
      actorUuid: world.actor.uuid,
      runType: 'crafting',
      runId: world.runId,
      expectedRevision: world.revision() || world.historyRun().runRevision,
      action: 'chooseAward',
      requestId: `choose-${picks.join('-')}`,
      payload: { choiceId: 'pick', picks },
    },
    { interactive: false }
  );
