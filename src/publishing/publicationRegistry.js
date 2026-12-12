/**
 * The page-session registry behind `game.fabricate.api.publications`, specified in
 * `system-publication/spec.md`. `register` never throws; `close()` fixes the entries a run reads,
 * so a later registration takes effect on the next load. `settled` never rejects.
 */

import { compareCodePoints } from '../utils/canonicalJson.js';

const PACKAGE_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;

const ACCEPTED = Object.freeze({ ok: true });

const refused = (outcome) => Object.freeze({ ok: false, outcome });

/** The summary of a run that read nothing: also what a client that skips the run settles to. */
export function emptyRunSummary() {
  return { modules: {}, packWrites: 0, recordWrites: 0 };
}

/**
 * Whether `value` is a path relative to the module folder: no scheme, no root, no `..` segment,
 * and no `%`, so no percent-encoded `..` reaches the URL parser.
 */
export function isRelativePublicationPath(value) {
  if (typeof value !== 'string' || value.trim() === '' || value.includes('%')) return false;
  if (SCHEME_PATTERN.test(value) || value.startsWith('/') || value.startsWith('\\')) return false;
  return !value.split(/[\\/]/).includes('..');
}

/** A registry whose `isModuleActive(moduleId)` seam answers whether that module is enabled. */
export function createPublicationRegistry({ isModuleActive }) {
  const entries = new Map();
  let closed = null;
  let resolveSettled = () => {};
  const settled = new Promise((resolve) => {
    resolveSettled = resolve;
  });

  const moduleActive = (moduleId) => {
    try {
      return isModuleActive(moduleId) === true;
    } catch {
      return false;
    }
  };

  function register(request) {
    const moduleId = request?.moduleId;
    const publication = request?.publication;
    if (typeof moduleId !== 'string' || !PACKAGE_ID_PATTERN.test(moduleId)) {
      return refused('invalidRequest');
    }
    if (!isRelativePublicationPath(publication)) return refused('invalidRequest');
    if (entries.has(moduleId)) {
      return entries.get(moduleId) === publication ? ACCEPTED : refused('duplicate');
    }
    if (!moduleActive(moduleId)) return refused('moduleInactive');
    entries.set(moduleId, publication);
    return ACCEPTED;
  }

  return {
    register(request) {
      try {
        return register(request);
      } catch {
        return refused('invalidRequest');
      }
    },
    /** The entries every run of this load reads, sorted by module id; fixed by the first call. */
    close() {
      closed ??= Object.freeze(
        [...entries.keys()]
          .sort(compareCodePoints)
          .map((moduleId) => Object.freeze({ moduleId, publication: entries.get(moduleId) }))
      );
      return closed;
    },
    settled,
    /** Resolve `settled`; only the first call has an effect. */
    settle(summary) {
      resolveSettled(summary);
    },
  };
}
