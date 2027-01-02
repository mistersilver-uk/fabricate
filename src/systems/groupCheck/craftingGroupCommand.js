/**
 * The Journal command a public group check call sends (`docs/api/index.md`): `open` starts a recipe
 * as a group check, `openGroup`, `finish` and `cancel` act on the host run, and `contribute` and
 * `decline` are the rolling character's own, naming the host run.
 */

/** The command for `action` by `actor` on `host`'s run `hostRun`, whose id is `runId`. */
export function craftingGroupCommand(action, { actor, host, hostRun, runId, options = {} }) {
  const { recipeId, group, contributionKey } = options;
  const sources = hostRun?.componentSourceActorUuids ?? [actor.uuid];
  const opening = action === 'open';
  const onHost = !opening && action !== 'contribute' && action !== 'decline';
  return {
    action: opening ? 'start' : action,
    runType: 'crafting',
    actorUuid: actor.uuid,
    runId: opening ? '' : runId,
    expectedRevision: onHost ? (hostRun?.runRevision ?? 0) : 0,
    payload: opening
      ? { recipeId, group: group ?? {}, sourceActorUuids: sources }
      : { host: { actorUuid: host.uuid }, group, contributionKey, sourceActorUuids: sources },
  };
}
