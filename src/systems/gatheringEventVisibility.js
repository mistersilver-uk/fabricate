export const GATHERING_EVENT_VISIBILITIES = new Set(['dangerLevelOnly', 'encounterChance', 'full']);

/** The viewer's tier. A missing or unknown rule reads `encounterChance`, so it names no event. */
export function resolveEventVisibility(environment, viewer) {
  if (viewer?.isGM === true) return 'full';
  const visibility = environment?.rules?.eventVisibility;
  return GATHERING_EVENT_VISIBILITIES.has(visibility) ? visibility : 'encounterChance';
}

function namesEvents(environment, viewer) {
  return resolveEventVisibility(environment, viewer) === 'full';
}

export function visibleEvents(environment, viewer) {
  if (!namesEvents(environment, viewer)) return [];
  const events = Array.isArray(environment?.events) ? environment.events : [];
  return events.map(({ id, name, dropRate }) => ({ id, name, dropRate }));
}

/** Run evidence without the event details the tier withholds from the viewer. */
export function withVisibleEvents(evidence, environment, viewer) {
  if (namesEvents(environment, viewer)) return evidence;
  const visible = withVisibleEventModifiers(evidence, environment, viewer);
  return Array.isArray(visible.events) ? { ...visible, events: [] } : visible;
}

/** Drops per-event modifiers, which identify every candidate; `events` in a check result fired. */
export function withVisibleEventModifiers(record, environment, viewer) {
  const snapshot = record.characterModifierSnapshot;
  if (!Array.isArray(snapshot?.events) || namesEvents(environment, viewer)) return record;
  return { ...record, characterModifierSnapshot: { ...snapshot, events: [] } };
}
