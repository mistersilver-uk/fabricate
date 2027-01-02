/**
 * The `checksElsewhere` lab flag: while Checks › Gathering is open, another client saves the
 * gathering Simple check the moment the GM first types into its Difficulty field, and the manager
 * refreshes, as a settings change from elsewhere refreshes it (#3847). `dc` moves the stored DC to
 * 18; `dc-formula` also moves the stored formula to 1d12.
 */
import { get } from 'svelte/store';

const ELSEWHERE = Object.freeze({
  dc: { dc: 18 },
  'dc-formula': { dc: 18, rollFormula: '1d12' },
});

/** Watch `content` for the GM's first Difficulty input, then land `flag`'s change elsewhere. */
export function watchChecksElsewhere(content, store, flag) {
  const patch = ELSEWHERE[flag];
  if (!patch) return;
  let landed = false;
  content.addEventListener('input', (event) => {
    if (landed || !event.target?.closest?.('[data-check-dc]')) return;
    landed = true;
    // After the editor's own handler has staged the GM's value.
    setTimeout(async () => {
      const manager = globalThis.game.fabricate.getCraftingSystemManager();
      const id = get(store.selectedSystemId) || 'lab-herbalism';
      const check = manager.getSystem(id).gatheringCraftingCheck;
      await manager.updateSystem(id, {
        gatheringCraftingCheck: { ...check, simple: { ...check.simple, ...patch } },
      });
      await store.refresh();
    }, 0);
  });
}
