/**
 * The trusted group context: the one value that lets a group operation pass the required-group
 * gates. Only objects minted here are trusted, so no payload, options key or caller-built copy
 * can forge one; only `src/systems/groupCheck/**` may import this module.
 */

const trusted = new WeakSet();

/** A frozen context naming the check and host run it was minted for, registered as trusted. */
export function createTrustedGroupContext({ checkId, hostRunId, kind }) {
  const context = Object.freeze({
    checkId: String(checkId ?? ''),
    hostRunId: String(hostRunId ?? ''),
    kind: String(kind ?? ''),
  });
  trusted.add(context);
  return context;
}

export function isTrustedGroupContext(value) {
  return value !== null && typeof value === 'object' && trusted.has(value);
}
