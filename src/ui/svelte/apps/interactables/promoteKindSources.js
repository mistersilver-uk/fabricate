/**
 * The promote card's option lists. Each Interactable Kind is a source type of its own, titled with
 * its label, whose entries are the source options grouped by each entry's `group`. A kind section
 * is the shape `interactableExtensions.listKindSections()` answers. `text(key, fallback)` is the
 * card's own translator.
 */

import { localizeOr } from '../../util/localizeOr.js';

const KIND_SOURCE_PREFIX = 'kind:';

/**
 * Past this many source types, or with a companion's label this long, the type is a select rather
 * than a segmented track. Fabricate's own two labels are sized for the track in every locale.
 */
const SEGMENTED_MAX_OPTIONS = 3;
const SEGMENTED_MAX_LABEL = 16;

/** The source types: the two library types, then one per kind section. */
export function sourceTypeOptions(kinds = [], text) {
  return [
    { value: 'tool', label: text('FABRICATE.Canvas.Manage.TypeTool', 'Tool') },
    {
      value: 'gatheringTask',
      label: text('FABRICATE.Canvas.Manage.TypeGatheringTask', 'Gathering task'),
    },
    ...kinds.map((kind) => ({ value: `${KIND_SOURCE_PREFIX}${kind.key}`, label: kind.label })),
  ];
}

/** Whether the source types fit a segmented track, or need a select. */
export function sourceTypeFitsTrack(options) {
  return (
    options.length <= SEGMENTED_MAX_OPTIONS &&
    options.every(
      (option) =>
        !option.value.startsWith(KIND_SOURCE_PREFIX) ||
        String(option.label).length <= SEGMENTED_MAX_LABEL
    )
  );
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

/** Whether a source type names a kind that is no longer registered. */
export function kindHasGone(sourceType, kinds) {
  return sourceType.startsWith(KIND_SOURCE_PREFIX) && !kindForSourceType(sourceType, kinds);
}

/**
 * The picked source once its list may have changed. A new system or type starts on its first
 * source. When the same list loses the pick, nothing is picked, so no other entry stands in for it.
 */
export function keptReference(sources, picked, sameList) {
  const ids = sources.map((source) => String(source.id));
  if (ids.includes(picked)) return picked;
  return sameList ? '' : (ids[0] ?? '');
}

/**
 * The source list. An empty one is a single row that says why, which reports that there is nothing
 * to offer rather than a way to choose nothing.
 */
export function sourceOptions(sources, pickedKind, text) {
  if (sources.length > 0) {
    return sources.map((source) => ({ value: source.id, label: source.name, group: source.group }));
  }
  const label = pickedKind
    ? localizeOr(
        'FABRICATE.Canvas.Manage.PromoteNoEntries',
        '{label} has no entries to place yet.',
        {
          label: pickedKind.label,
        }
      )
    : text('FABRICATE.Canvas.Manage.PromoteNoSources', 'No sources in this system.');
  return [{ value: '', label }];
}

/**
 * The region list. Its leading empty row is a real selectable row, not a placeholder: clearing the
 * region is how a GM abandons a half-built promotion.
 */
export function regionOptions(regions, text) {
  const already = text(
    'FABRICATE.Canvas.Manage.RegionAlreadyInteractable',
    'already an interactable'
  );
  return [
    {
      value: '',
      label: text('FABRICATE.Canvas.Manage.PromoteRegionPlaceholder', 'Choose a region…'),
    },
    ...regions.map((region) => ({
      value: region.id,
      label: (region.name || region.id) + (region.hasInteractable ? ` (${already})` : ''),
    })),
  ];
}

/** The marker mode and marker kind tracks. */
export function markerOptions(text) {
  return {
    visualMode: [
      {
        value: 'marker',
        label: text('FABRICATE.Canvas.Manage.PromoteMarkerVisible', 'Visible marker'),
      },
      {
        value: 'none',
        label: text('FABRICATE.Canvas.Manage.PromoteMarkerNone', 'Region only (no marker)'),
      },
    ],
    markerKind: [
      { value: 'Tile', label: text('FABRICATE.Canvas.Manage.MarkerTile', 'Tile') },
      { value: 'Drawing', label: text('FABRICATE.Canvas.Manage.MarkerDrawing', 'Drawing') },
    ],
  };
}

/** The promote request's source for a picked entry of `kind`. */
export function kindPromoteSource(kind, entryId) {
  return {
    interactableType: 'extension',
    extension: { providerId: kind.providerId, kind: kind.kind, entryId },
  };
}
