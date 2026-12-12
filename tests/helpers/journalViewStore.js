/** The Journal store double and the services around it that the mounted Journal view suites share. */

export function makeJournal(overrides = {}) {
  const calls = Object.fromEntries(
    [
      'load',
      'select',
      'search',
      'kind',
      'status',
      'activeSort',
      'historySort',
      'activePage',
      'activeSize',
      'historyPage',
      'historySize',
      'execute',
      'pause',
      'resume',
      'completion',
      'selection',
      'cancel',
      'dismiss',
      'viewStage',
    ].map((key) => [key, []])
  );
  /** A store method that records its argument, or its arguments as a list. */
  const record = (name, list = false) =>
    list
      ? (...args) => {
          calls[name].push(args);
        }
      : (value) => {
          calls[name].push(value);
        };
  const store = {
    loading: false,
    error: false,
    listing: { selectedActorId: 'Actor.actor-1' },
    worldTime: 0,
    activePageItems: [],
    activeRuns: [],
    activeCount: 0,
    activeCounts: { all: 0, ready: 0, inProgress: 0, paused: 0 },
    activePage: 0,
    activePageSize: 4,
    pageSizes: [4, 6, 12, 25],
    historyPageItems: [],
    historyCount: 0,
    historyPage: 0,
    historyPageSize: 4,
    historyPageSizes: [4, 6, 12, 25],
    selectedRun: null,
    selectedRunKey: '',
    selectedRunId: '',
    viewedStageIndex: 0,
    search: '',
    kindFilter: ['crafting', 'gathering', 'salvage', 'alchemy'],
    activeStatusFilter: 'all',
    activeSort: 'soonestReady',
    historySort: 'newest',
    loadedOnce: true,
    busyRunKey: '',
    load: (...args) => {
      calls.load.push(args);
    },
    tickWorldTime() {},
    select: record('select'),
    setSearch: record('search'),
    toggleKind: record('kind'),
    setActiveStatusFilter: record('status'),
    setActiveSort: record('activeSort'),
    setHistorySort: record('historySort'),
    setActivePage: record('activePage'),
    setActivePageSize: record('activeSize'),
    setHistoryPage: record('historyPage'),
    setHistoryPageSize: record('historySize'),
    execute: record('execute'),
    pause: record('pause'),
    resume: record('resume'),
    setCompletionMode: record('completion', true),
    setSelection: record('selection', true),
    cancel: record('cancel'),
    dismiss: record('dismiss'),
    viewStage: record('viewStage', true),
    ...overrides,
  };
  return { store, calls };
}

export function makeServices(journal) {
  return {
    journal,
    actorBar: { selectedActorId: 'Actor.actor-1' },
    getWorldTimeComponents: () => ({ day: 13, hour: 8, minute: 0, secondsPerDay: 86_400 }),
  };
}
