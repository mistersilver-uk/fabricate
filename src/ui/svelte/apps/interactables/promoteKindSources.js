/**
 * The promote picker's Interactable Kind sources: one source type per registered kind, titled
 * with its label, whose entries are the source options grouped by each entry's `group`. A kind
 * section is the shape `interactableExtensions.listKindSections()` answers.
 */

const KIND_SOURCE_PREFIX = 'kind:';

/** One source type per kind section, after the library types. */
export function kindSourceTypes(kinds = []) {
  return kinds.map((kind) => ({ value: `${KIND_SOURCE_PREFIX}${kind.key}`, label: kind.label }));
}

/** The kind section a source type names, or null for a library type. */
export function kindForSourceType(sourceType, kinds = []) {
  if (typeof sourceType !== 'string' || !sourceType.startsWith(KIND_SOURCE_PREFIX)) return null;
  const key = sourceType.slice(KIND_SOURCE_PREFIX.length);
  return kinds.find((kind) => kind.key === key) ?? null;
}

/** A kind's entries as picker sources: `{ id, name, group }`, with no group for a blank one. */
export function kindSources(kind) {
  return (kind?.groups ?? []).flatMap((group) =>
    group.entries.map((entry) => ({
      id: entry.entryId,
      name: entry.name,
      group: group.name || undefined,
    }))
  );
}

/** The promote request's source for a picked entry of `kind`. */
export function kindPromoteSource(kind, entryId) {
  return {
    interactableType: 'extension',
    extension: { providerId: kind.providerId, kind: kind.kind, entryId },
  };
}
