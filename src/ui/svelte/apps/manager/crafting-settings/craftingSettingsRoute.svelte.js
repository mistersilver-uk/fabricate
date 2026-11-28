/**
 * Crafting Settings' route state: the staged resolution mode, its warning and its Save, the run
 * counts that refuse a switch across `iterative`, the page's other writes and its route-exit guard.
 * Pressing a mode writes nothing; only `save()` does. Every input is a thunk read at call time.
 */
import { fromStore } from 'svelte/store';

import { recipeModeLabel } from '../resolutionModeOptions.js';

import { modeChangeWarning } from './modeChangeWarning.js';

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

/** The route-exit guard of a staged mode, in the shape the shell's confirm-discard chain reads. */
const exitGuardOf = ({ store, currentView, text, isDirty, stagedMode, save, discard }) => ({
  active: () => currentView() === 'crafting-settings',
  isDirty,
  confirm: () =>
    store()?.confirmDiscardDirtyResolutionModeDraft?.(recipeModeLabel(stagedMode(), text)),
  finish: async (action) => {
    if (action === 'save') return (await save()) !== false;
    if (action !== 'discard') return false;
    discard();
    return true;
  },
});

/**
 * @param {object} seams
 * @param {() => object} seams.store The admin store, which does every write.
 * @param {() => object|null} seams.selectedSystem The projected system.
 * @param {() => string} seams.currentView The routed view token.
 * @param {() => unknown} seams.viewState Read to re-derive the warning when the store republishes.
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
  let staged = $state(null);
  let saving = $state(false);

  const systemId = $derived(selectedSystem()?.id ?? '');
  const saved = $derived(selectedSystem()?.resolutionMode || 'simple');
  const isDirty = $derived(
    staged !== null && staged.systemId === systemId && staged.mode !== saved
  );
  const countsMemo = $derived.by(() => {
    const memo = store()?.iterative?.activeRunCounts;
    return memo ? fromStore(memo) : null;
  });
  const runCount = $derived.by(() => {
    const counts = countsMemo?.current ?? {};
    return Object.hasOwn(counts, systemId) ? counts[systemId] : 0;
  });
  const warning = $derived.by(() => {
    viewState();
    if (!isDirty) return null;
    const preview = store()?.previewResolutionModeChange?.(staged.mode);
    return preview ? modeChangeWarning({ ...preview, runCount, text }) : null;
  });

  /** Pressing the saved mode clears the selection, and any other mode stages it. */
  function stage(mode) {
    if (saving) return;
    staged = mode === saved ? null : { systemId, mode };
  }

  function discard() {
    if (!saving) staged = null;
  }

  /**
   * Writes the staged mode: `true` clears the selection and, when `openCounters` and the switch
   * went into `iterative`, opens Counters; `false` keeps it, unless the write landed before a
   * later failure.
   */
  async function save({ openCounters = false } = {}) {
    if (saving) return false;
    if (!isDirty) return true;
    const { mode } = staged;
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
    if (written || selectedSystem()?.resolutionMode === mode) staged = null;
    if (written && openCounters && mode === 'iterative') setView('iterative-counters');
    return written;
  }

  const methods = {
    stage,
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
  });
}
