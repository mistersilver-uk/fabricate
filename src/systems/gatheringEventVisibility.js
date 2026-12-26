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

const FORCED_MARKS = ['forced', 'forcedBy', 'roll'];
const TIE_MARKS = ['failureChance', 'finalDropRate', 'threshold', 'effectiveRoll'];

/** Whether an event carries a mark a player is never shown: forced, or moved by a failure tie. */
const marked = (event) => event?.forced === true || event?.failureChance !== undefined;

/**
 * A check result as a player's response carries it: a forced event keeps its place but loses
 * `forced`, `forcedBy` and `roll`, and an event a failure tie moved loses `failureChance` and the
 * roll and chance that would show it was moved. The run's record keeps them all.
 */
export function withoutForcedMarks(checkResult) {
  const events = checkResult?.events;
  if (!Array.isArray(events) || !events.some(marked)) return checkResult;
  const unmarked = events.map((event) => {
    if (!marked(event)) return event;
    const hidden =
      event.failureChance === undefined ? FORCED_MARKS : [...FORCED_MARKS, ...TIE_MARKS];
    return Object.fromEntries(Object.entries(event).filter(([key]) => !hidden.includes(key)));
  });
  return { ...checkResult, events: unmarked };
}

/** {@link withoutForcedMarks} for a viewer who is not a GM; a GM's view keeps the marks. */
export function withVisibleForcedMarks(checkResult, viewer) {
  return viewer?.isGM === true ? checkResult : withoutForcedMarks(checkResult);
}
