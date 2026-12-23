/**
 * The smoke's fixture Interactable Kind, registered under the providerId `fabricate` because a
 * kind's provider must be an active module and Fabricate is the one module the smoke world always
 * has. It lists one entry whose marker is GM-only and one whose marker players see, names each
 * prompt `Read <name>`, and records every prompt asked and every press on the client it runs on.
 */

export const FIXTURE_KIND = Object.freeze({
  providerId: 'fabricate',
  kind: 'smoke-fixture',
  label: 'Smoke Fixture Boards',
});

export const FIXTURE_ENTRIES = Object.freeze({
  visible: Object.freeze({ entryId: 'smoke-visible', name: 'Smoke Notice Board' }),
  hidden: Object.freeze({ entryId: 'smoke-hidden', name: 'Smoke Secret Board' }),
});

/** The prompt label the fixture answers for an entry's name. */
export const fixturePromptLabel = (name) => `Read ${name}`;

/**
 * Register the fixture kind on the client this runs on, once, and answer whether it is
 * registered. It reads nothing from its module, because Playwright sends only its source to the
 * page, so the values above are restated here and a test holds the two copies equal.
 * The record sits on `globalThis.__fabricateFixtureKind`: `prompts` and `interactions`.
 */
export function registerFixtureInteractableKind() {
  const api = globalThis.game?.fabricate?.api?.interactableExtensions;
  if (typeof api?.registerInteractableKind !== 'function') return false;
  const existing = globalThis.__fabricateFixtureKind;
  if (existing?.unregister) return true;
  const entries = [
    { entryId: 'smoke-visible', name: 'Smoke Notice Board', markerHidden: false },
    { entryId: 'smoke-hidden', name: 'Smoke Secret Board', markerHidden: true },
  ];
  const record = { prompts: [], interactions: [], unregister: null };
  Object.assign(globalThis, { __fabricateFixtureKind: record });
  record.unregister = api.registerInteractableKind({
    apiVersion: 1,
    providerId: 'fabricate',
    kind: 'smoke-fixture',
    label: 'Smoke Fixture Boards',
    listEntries: () =>
      entries.map((entry) => ({
        ...entry,
        group: 'Smoke Town',
        icon: 'fas fa-clipboard-list',
        regionName: entry.name,
        markerTexture: 'icons/svg/book.svg',
      })),
    describePrompt: ({ kind, entryId, actorId, isGM }) => {
      record.prompts.push({ kind, entryId, actorId, isGM });
      const entry = entries.find((candidate) => candidate.entryId === entryId);
      return entry ? { label: `Read ${entry.name}` } : null;
    },
    onInteract: ({ kind, entryId, actorId, isGM, onClose }) => {
      record.interactions.push({ kind, entryId, actorId, isGM, onClose: typeof onClose });
    },
  });
  return true;
}

/** Unregister the fixture kind on the client this runs on. Self-contained, as the register is. */
export function unregisterFixtureInteractableKind() {
  const record = globalThis.__fabricateFixtureKind;
  record?.unregister?.();
  delete globalThis.__fabricateFixtureKind;
  return true;
}
