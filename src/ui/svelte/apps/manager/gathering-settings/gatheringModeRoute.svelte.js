/**
 * Gathering settings' resolution mode state: whether the selected system stores a mode, the saved
 * and staged modes, the staged change's confirmation input, and its Save. Pressing a card writes
 * nothing; only `save()` does, and a system switch discards the staged mode. A system that stores
 * no mode has `saved: null`.
 */
import { fromStore } from 'svelte/store';

import {
  GATHERING_MODE_CHANGED_HOOK,
  savableGatheringMode,
} from '../../../../../systems/gatheringModeChoice.js';

/**
 * @param {object} seams
 * @param {() => object} seams.store The admin store, which previews and writes the change.
 * @param {() => string} seams.systemId The selected system's id.
 */
export function createGatheringModeRoute({ store, systemId }) {
  // Kept per system, so another system's staged mode is never shown or saved here.
  let staged = $state(null);
  let saving = $state(false);
  // A system switch discards the staged mode, so switching back never offers it again.
  $effect(() => {
    if (staged && staged.systemId !== systemId()) staged = null;
  });

  const view = $derived.by(() => {
    const viewState = store()?.viewState;
    return viewState ? fromStore(viewState) : null;
  });
  const state = $derived(view?.current ?? {});
  // The predicate the store's save is refused by, so the cards show exactly when a save can land.
  const saved = $derived(
    savableGatheringMode(
      state.gatheringConfig?.systems?.[systemId()] ?? null,
      store()?.gatheringWorld?.() ?? null
    )
  );
  // Another client's mode change re-reads the config, so these cards never offer a stale mode.
  $effect(() => {
    const hooks = globalThis.Hooks;
    const id = hooks?.on?.(GATHERING_MODE_CHANGED_HOOK, () => store()?.refreshGatheringConfig?.());
    return () => hooks?.off?.(GATHERING_MODE_CHANGED_HOOK, id);
  });
  const stagedMode = $derived(
    staged?.systemId === systemId() && staged.mode !== saved ? staged.mode : null
  );
  // Read again whenever the store republishes, so the counts follow the world.
  const change = $derived.by(() => {
    if (!stagedMode || !state) return {};
    const request = { systemId: systemId(), mode: stagedMode };
    return store()?.previewGatheringModeChange?.(request) ?? {};
  });

  /** Answers whether the write landed; a refusal keeps the staged mode so the panel stays open. */
  async function save() {
    if (saving || !stagedMode) return !stagedMode;
    const request = { systemId: systemId(), mode: stagedMode };
    saving = true;
    const written = await Promise.resolve()
      .then(() => store()?.setGatheringSystemMode?.(request))
      .then(
        (answer) => answer === true,
        () => false
      )
      .finally(() => {
        saving = false;
      });
    if (written) staged = null;
    return written;
  }

  return {
    get systemName() {
      return state.selectedSystem?.name ?? '';
    },
    get saved() {
      return saved;
    },
    get staged() {
      return stagedMode;
    },
    get change() {
      return change;
    },
    get saving() {
      return saving;
    },
    stage(mode) {
      if (!saving) staged = mode === saved ? null : { systemId: systemId(), mode };
    },
    keep() {
      if (!saving) staged = null;
    },
    save,
  };
}
