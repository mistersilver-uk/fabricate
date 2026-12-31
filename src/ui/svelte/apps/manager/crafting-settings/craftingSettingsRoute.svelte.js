/**
 * Crafting Settings' route state: the staged resolution mode, its warning and its Save, the run
 * counts that refuse a switch across `iterative`, the page's other writes and its route-exit guard.
 * `stage()` writes nothing; `save()` does, and `press()` saves at once a switch with nothing to
 * confirm. Every input is a thunk read at call time.
 */
import { fromStore } from 'svelte/store';

import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { resolutionModeLabel } from '../resolutionModeOptions.js';

import { modeChangeNeedsConfirmation, modeChangeWarning } from './modeChangeWarning.js';

/** The page's writes that need no staging, each straight through to the store. */
const storeWrites = (store) => ({
  toggleFeature: (key, next) => store()?.toggleFeature?.(key, next),
  setSalvageResolutionMode: (mode) => store()?.setSalvageResolutionMode?.(mode),
  setVisibilityMode: (mode) => store()?.setVisibilityMode?.(mode),
});

/** `methods` with a read-only accessor per thunk of `reads`, so the model hands out live values. */
const withReads = (methods, reads) =>
  Object.defineProperties(
    methods,
    Object.fromEntries(
      Object.entries(reads).map(([name, get]) => [name, { get, enumerable: true }])
    )
  );

/** A reader of the selected system's active crafting runs, `0` until the store has counted them. */
function runCountOf(store, systemId) {
  const memo = $derived.by(() => {
    const counts = store()?.iterative?.activeRunCounts;
    return counts ? fromStore(counts) : null;
  });
  return () => {
    const counts = memo?.current ?? {};
    return Object.hasOwn(counts, systemId()) ? counts[systemId()] : 0;
  };
}

/**
 * A press of a mode card. A switch with nothing to confirm is saved at once, answering what `save`
 * does and keeping no selection when refused; any other press stages, answering `null`. That is
 * settled at the press, so a staged switch never loses its warning.
 */
const pressOf =
  ({ store, runCount, saving, stage, save, discard }) =>
  async (mode, options) => {
    if (saving()) return null;
    const preview = store()?.previewResolutionModeChange?.(mode);
    const direct =
      Boolean(preview) && !modeChangeNeedsConfirmation({ ...preview, runCount: runCount() });
    stage(mode, direct);
    if (!direct) return null;
    const written = await save(options);
    if (!written) discard();
    return written;
  };

/** The route-exit guard of a staged mode, in the shape the shell's confirm-discard chain reads. */
const exitGuardOf = ({ store, currentView, text, isDirty, stagedMode, save, discard }) => ({
  active: () => currentView() === 'crafting-settings',
  isDirty,
  confirm: () =>
    store()?.confirmDiscardDirtyResolutionModeDraft?.(resolutionModeLabel(stagedMode(), text)),
  finish: async (action) => {
    if (action === 'save') return (await save()) !== false;
    return action === 'discard' && discard();
  },
});

/**
 * @param {object} seams
 * @param {() => object} seams.store The admin store, which does every write.
 * @param {() => object|null} seams.selectedSystem The projected system.
 * @param {() => string} seams.currentView The routed view token.
 * @param {() => object} seams.viewState The store's view state, whose `recipes` the page counts;
 *   read to re-derive the warning when the store republishes.
 * @param {(view: string) => void} seams.setView Guarded navigation.
 * @param {Function} seams.text `(key, fallback)` localizer.
 */
export function createCraftingSettingsRoute({
  store,
  selectedSystem,
  currentView,
  viewState,
  setView,
  text,
}) {
  // Kept, not cleared, while another system is viewed: every in-app swap passes the exit guard.
  let staged = $state(null);
  let saving = $state(false);

  const systemId = $derived(selectedSystem()?.id ?? '');
  const saved = $derived(selectedSystem()?.resolutionMode || 'simple');
  const isDirty = $derived(
    staged !== null && staged.systemId === systemId && staged.mode !== saved
  );
  const runCount = $derived.by(runCountOf(store, () => systemId));
  const warning = $derived.by(() => {
    viewState();
    if (!isDirty || staged.direct) return null;
    const preview = store()?.previewResolutionModeChange?.(staged.mode);
    return preview ? modeChangeWarning({ ...preview, runCount, text }) : null;
  });

  /** Pressing the saved mode clears the selection, and any other mode stages it. */
  function stage(mode, direct = false) {
    if (saving) return;
    staged = mode === saved ? null : { systemId, mode, direct };
  }

  /** Clears the selection, answering whether it did: a save in flight refuses. */
  function discard() {
    if (saving) return false;
    staged = null;
    return true;
  }

  /**
   * Writes the staged mode: `true` clears the selection and, when `openCounters` and the switch
   * went into `iterative`, opens Counters while its system is still selected; `false` keeps it,
   * unless the write landed before a later failure.
   */
  async function save({ openCounters = false } = {}) {
    if (saving) return false;
    if (!isDirty) return true;
    const { mode, systemId: target } = staged;
    saving = true;
    // A rejecting store reads as a refusal; `saving` clears either way.
    const written = await Promise.resolve()
      .then(() => store()?.setResolutionMode?.(mode))
      .then(
        (answer) => answer === true,
        () => false
      )
      .finally(() => {
        saving = false;
      });
    const onTarget = selectedSystem()?.id === target;
    if (written || (onTarget && selectedSystem()?.resolutionMode === mode)) staged = null;
    if (written && openCounters && onTarget && mode === 'iterative') setView('iterative-counters');
    return written;
  }

  const methods = {
    stage,
    press: pressOf({ store, runCount: () => runCount, saving: () => saving, stage, save, discard }),
    discard,
    save,
    exitGuard: exitGuardOf({
      store,
      currentView,
      text,
      isDirty: () => isDirty,
      stagedMode: () => staged?.mode,
      save,
      discard,
    }),
    openChecks: () => setView('checks'),
    ...storeWrites(store),
  };
  return withReads(methods, {
    saved: () => saved,
    staged: () => staged,
    isDirty: () => isDirty,
    mode: () => (isDirty ? staged.mode : saved),
    saving: () => saving,
    runCount: () => runCount,
    warning: () => warning,
    // The selected system's recipes, as the store publishes them.
    recipes: () => arrayOrEmpty(viewState()?.recipes),
    routedCheck: () => selectedSystem()?.craftingCheck?.routed ?? null,
  });
}
