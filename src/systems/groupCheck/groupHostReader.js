/**
 * The host reads of a group command on the active GM: the starter's world actor and run, the
 * participation rules applied to them, and the world time the command read before its roll.
 */
import { groupCommandRefusal } from './groupAuthorizer.js';

/** The most request times kept; a request refused before its commit leaves its time behind. */
const KEPT_TIMES = 64;

/**
 * The reader over `deps` (see `withCraftingGroupOperations`). `hostOf(request)` answers `{ starter,
 * run, runActive }`, with no starter unless the host is a world Actor or a synthetic token actor.
 */
export function groupHostReader(deps) {
  const times = new Map();

  function isWorldCharacter(document) {
    if (document?.isToken === true) return true;
    if (document?.documentName !== 'Actor' || document.pack) return false;
    return deps.listActors().includes(document);
  }

  async function hostOf(request) {
    const resolved = await Promise.resolve()
      .then(() => deps.resolveUuid(request.payload?.host?.actorUuid))
      .catch(() => null);
    if (!isWorldCharacter(resolved)) return { starter: null, run: null, runActive: false };
    const manager = deps.runManager();
    manager?.invalidateCache?.(resolved.id);
    const run = manager?.getRun?.(resolved, request.runId) ?? null;
    const runActive = Boolean(run && manager?.getActiveRun?.(resolved, request.runId));
    return { starter: resolved, run, runActive };
  }

  /** The world time read for `requestId` before its roll, read now and kept for its commit. */
  function readNow(requestId) {
    const now = deps.worldTime();
    times.set(requestId, now);
    while (times.size > KEPT_TIMES) times.delete(times.keys().next().value);
    return now;
  }

  /** The time `readNow` kept for `requestId`, which is then forgotten; null when none was kept. */
  function takeNow(requestId) {
    const now = times.has(requestId) ? times.get(requestId) : null;
    times.delete(requestId);
    return now;
  }

  function refusalOf(action, { actor, payload }, host, now) {
    return groupCommandRefusal({
      action,
      payload,
      actor,
      ...host,
      actors: deps.listActors(),
      parties: deps.listParties(),
      now,
    });
  }

  /** The host facts a command addressed to the host actor itself reads. */
  const ownHost = ({ actor, run }) => ({
    starter: actor,
    run,
    runActive: Boolean(deps.runManager()?.getActiveRun?.(actor, run?.id)),
  });

  return { hostOf, refusalOf, ownHost, readNow, takeNow, isWorldCharacter };
}
