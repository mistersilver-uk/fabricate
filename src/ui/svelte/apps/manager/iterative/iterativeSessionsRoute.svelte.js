/**
 * The Sessions screen's route state: the live supply policy, the character table's search and page,
 * the store's roster, draft and Save state, and the route-exit guard of unsaved rows. Every input
 * is a thunk read at call time, and the model owns no effect.
 */
import { fromStore } from 'svelte/store';

import { GRANTED_SESSION_MODES } from '../../../../../systems/normalize/iterativeSessionSupply.js';
import { SESSION_SAVE_IDLE, sessionSaveLocked } from '../../../stores/adminSessionSupplySection.js';

import { sessionsPolicy, sessionRows } from './iterativeSessionsModel.js';

const EMPTY_ROSTER = Object.freeze({ systemId: '', now: 0, rows: [] });

/**
 * The guard of unsaved rows, in the shape the shell's confirm-discard chain reads. Its Save is the
 * table's: the pending Retry while one holds the rows, and nothing while the mode grants none.
 */
const sessionsExitGuard = ({ section, currentView, dirty, granted }) => ({
  active: () => currentView() === 'iterative-sessions',
  isDirty: dirty,
  confirm: () => section()?.confirmDiscardDirtySessionDraft(),
  finish: async (action) => {
    if (action === 'cancel' || action === false) return false;
    if (action === 'save') {
      if (!granted()) return false;
      const held = section();
      const saved = held.sessionDraftLocked() ? held.retrySessionSave() : held.saveSessionDraft();
      return (await saved) === true;
    }
    section().discardSessionDraft();
    return true;
  },
});

/** A store member of the section as a rune-readable value, or `fallback` while it is absent. */
function storeRead(section, name, fallback) {
  const read = $derived.by(() => {
    const store = section()?.[name];
    return store ? fromStore(store) : null;
  });
  return () => read?.current ?? fallback;
}

/**
 * @param {object} seams
 * @param {() => object|undefined} seams.section The store's `iterative` member.
 * @param {() => object|null} seams.library The selected system's iterative library.
 * @param {() => string} seams.systemId The selected system's id.
 * @param {() => string} seams.currentView The routed view token.
 * @returns {{ reads: object, handlers: object, exitGuard: object }}
 */
export function createIterativeSessionsRoute({ section, library, systemId, currentView }) {
  const browse = $state({ searchTerm: '', page: 0, perPage: 6 });
  const roster = storeRead(section, 'sessionRoster', EMPTY_ROSTER);
  const draft = storeRead(section, 'sessionDraft', { systemId: '', deltas: {} });
  const save = storeRead(section, 'sessionSave', SESSION_SAVE_IDLE);

  const policy = $derived(sessionsPolicy(library()));
  const deltas = $derived(draft().systemId === systemId() ? draft().deltas : {});
  const rows = $derived(
    roster().systemId === systemId() ? sessionRows(roster(), policy.policy, deltas) : []
  );
  const dirty = () => Object.keys(deltas).length > 0;
  const granted = () => GRANTED_SESSION_MODES.includes(policy.fields?.mode);

  const handlers = {
    updateSessionSupply: (patch) => section()?.updateSessionSupply(patch) ?? false,
    refreshSessionRoster: () => section()?.refreshSessionRoster(),
    watchSessionRoster: (on) => section()?.watchSessionRoster(on),
    resetSessionSupply: () => section()?.resetSessionSupply() ?? false,
    /** Holds `count` for the character as a change from the count it has now. */
    setSessionCount: (row, count) => section()?.setSessionDelta(row.actorId, count - row.effective),
    undoSession: (actorId) => section()?.setSessionDelta(actorId, 0),
    addSessionToEach: (actorIds) => section()?.addSessionToEach(actorIds),
    discardSessions: () => section()?.discardSessionDraft(),
    saveSessions: () => section()?.saveSessionDraft(),
    retrySessions: () => section()?.retrySessionSave(),
    searchSessions: (term) => {
      browse.searchTerm = term;
      browse.page = 0;
    },
    pageSessions: (page) => {
      browse.page = page;
    },
    perPageSessions: (perPage) => {
      browse.perPage = perPage;
      browse.page = 0;
    },
  };

  return {
    handlers,
    exitGuard: sessionsExitGuard({ section, currentView, dirty, granted }),
    reads: {
      sessionsPolicy: () => policy,
      sessionRows: () => rows,
      sessionsDirtyCount: () => Object.keys(deltas).length,
      // Another system's Save, and its pending Retry, read as at rest here.
      sessionsSave: () => (save().systemId === systemId() ? save() : SESSION_SAVE_IDLE),
      sessionsLocked: () => sessionSaveLocked(save(), systemId()),
      sessionsBrowse: () => browse,
    },
  };
}
