/**
 * The Journal command a public group check call sends (`docs/api/index.md`): `open` starts a recipe
 * for the starter as a group check, `openGroup`, `finish` and `cancel` are addressed to the host
 * character's run, and `contribute` and `decline` are the rolling character's own, naming the host.
 */

const ROLLING_ACTIONS = new Set(['contribute', 'decline']);

/**
 * The command for `action` by `actor` on `host`'s run `hostRun`, whose id is `runId`. `sources`
 * are an open's component source actors; every other command reads the host run's.
 */
export function craftingGroupCommand(
  action,
  { actor, host, hostRun, runId, sources, options = {} }
) {
  const { recipeId, group, contributionKey, presentTools } = options;
  const opening = action === 'open';
  const rolling = ROLLING_ACTIONS.has(action);
  const station = presentTools ? { presentTools } : {};
  if (opening) {
    return {
      action: 'start',
      runType: 'crafting',
      actorUuid: actor.uuid,
      runId: '',
      expectedRevision: 0,
      payload: {
        recipeId,
        group: group ?? {},
        sourceActorUuids: (sources?.length > 0 ? sources : [actor]).map((source) => source.uuid),
        ...station,
      },
    };
  }
  const sourceActorUuids = hostRun?.componentSourceActorUuids ?? [host.uuid];
  return {
    action,
    runType: 'crafting',
    actorUuid: rolling ? actor.uuid : host.uuid,
    runId,
    expectedRevision: rolling ? 0 : (hostRun?.runRevision ?? 0),
    payload: rolling
      ? { host: { actorUuid: host.uuid }, contributionKey, sourceActorUuids, ...station }
      : { group, sourceActorUuids, ...station },
  };
}
