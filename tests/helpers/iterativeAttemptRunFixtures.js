/**
 * Hand-built run projections for the Journal's Iterative Attempt store suites: a run as the Journal
 * lists it with only the fields the store reads, its cards, session rows and the listing around them.
 */
export const COUNTER_LABELS = { heat: 'Heat', fuel: 'Fuel' };

export const ACTOR = 'Actor.actor-1';
export const keyOf = (id) => JSON.stringify([ACTOR, 'crafting', id]);

export const card = (actionId, extra = {}) => ({
  actionId,
  name: actionId[0].toUpperCase() + actionId.slice(1),
  enabled: true,
  free: false,
  availability: '',
  costEntries: {},
  effectIds: [],
  ...extra,
});

export const check = (outcome, value, success) => ({
  text: `${outcome} · ${value}`,
  tone: success ? 'positive' : 'warning',
  private: false,
  outcome,
  value,
  success,
});
export const STOKE = card('stoke').name;
export const HAMMER = card('hammer').name;
export const plainTitle = { session: 1, action: STOKE };
export const IDLE = card('idle').name;
export const NO_CHECK = {
  text: 'No check',
  tone: null,
  private: false,
  outcome: null,
  value: null,
  success: null,
};

export const row = (attempt, requestId, extra = {}) => ({
  attempt,
  sessionNumber: attempt,
  requestId,
  actionId: 'stoke',
  action: STOKE,
  check: NO_CHECK,
  paid: [],
  changed: [],
  ...extra,
});

/** A run as the Journal lists it: only the fields the store reads. `rows` are newest first. */
export function iterativeRun({
  id = 'run-1',
  revision = 4,
  rows = [],
  cards,
  status = 'inProgress',
  ...extra
} = {}) {
  const attempts = rows.length;
  return {
    id,
    key: keyOf(id),
    actorUuid: ACTOR,
    runType: 'crafting',
    lifecycleContract: 'current',
    status,
    runRevision: revision,
    derivedStatus: 'ready',
    names: { title: id, subtitle: '' },
    steps: [{}, {}],
    actions: { takeAction: true, beginStep: false },
    iterative: {
      redacted: false,
      focusStepIndex: 0,
      boundary: null,
      nextSession: attempts + 1,
      compactedCount: 0,
      startedWith: [{ counterId: 'heat', label: 'Heat', value: 0, text: 'Heat 0' }],
      counters: [
        { counterId: 'heat', label: 'Heat', value: 3, min: 0, max: null },
        { counterId: 'fuel', label: 'Fuel', value: 4, min: 0, max: 10 },
      ],
      counterLabels: COUNTER_LABELS,
      cards: cards ?? [card('stoke'), card('hammer')],
      attempts: rows,
      routes: { rows: [{ id: 'fine', name: 'Fine', yields: [] }] },
      progress: {
        stages: [
          { name: 'Forge 1', failure: [] },
          { name: 'Forge 2', failure: [], carriedIds: ['heat', 'fuel'] },
        ],
      },
      goal: null,
    },
    ...extra,
  };
}

export const listingOf = (runs, history = []) => ({
  selectedActorId: 'actor-1',
  selectedActorUuid: ACTOR,
  counts: { active: runs.length, history: history.length },
  activeRuns: runs,
  history,
});
