<!-- Svelte 5 runes mode -->
<!--
  UndoNoticeHost draws the window's one undo notice in a status region that exists before the first
  notice, so the announcement lands in a live region the reader already knows.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `notice` | store from `createUndoNotice` | required | The notice to draw and the seam for its actions. |
  | `root` | element | `null` | The view the notice speaks for: its keys and pointer say how the last change was made. |

  Invariants:
  - The notice never takes focus. When its Undo, its extra action or its Dismiss is used, focus
    goes to the notice's own `focusAfter(options)` target, so it never falls to the page. Used
    from the pointer, that scrolls nothing.
  - A change made from the keyboard keeps its notice until it is answered or the pointer is used,
    because the notice can be many stops away. Ctrl+Z or Cmd+Z in `root` undoes from anywhere but
    a text field, and Escape inside the notice dismisses it.
  - The region alone announces: the notice inside gives up its own live role, or it is read twice.
  - The notice is held while it has focus or the pointer is over it.
-->
<script>
  import { tick } from 'svelte';
  import Notice from '../../components/Notice.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let { notice, root = null } = $props();

  const current = $derived(notice.current);
  const extra = $derived(
    current?.extra && current.extra.available?.() !== false ? current.extra : null
  );
  let viaKeyboard = false;

  const isUndoKey = (event) =>
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === 'z' &&
    !event.target.closest?.('input, textarea, select, [contenteditable]');

  function onRootKeydown(event) {
    viaKeyboard = true;
    if (!notice.current || !isUndoKey(event)) return;
    // Foundry's own undo would take back a change on the canvas as well.
    event.preventDefault();
    event.stopPropagation();
    settle(() => notice.undo());
  }

  function onRootPointerdown() {
    viaKeyboard = false;
    notice.hold('keyboard', false);
  }

  $effect(() => {
    if (!root) return undefined;
    root.addEventListener('keydown', onRootKeydown, true);
    root.addEventListener('pointerdown', onRootPointerdown, true);
    return () => {
      root.removeEventListener('keydown', onRootKeydown, true);
      root.removeEventListener('pointerdown', onRootPointerdown, true);
    };
  });
  $effect(() => {
    if (current && viaKeyboard) notice.hold('keyboard', true);
  });

  function onNoticeKeydown(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    settle(() => notice.dismiss());
  }

  /** Runs `act`, then puts focus where the next key should start from. */
  function settle(act) {
    const focusAfter = current?.focusAfter;
    const keyboard = viaKeyboard;
    act();
    void tick().then(() => focusAfter?.({ preventScroll: !keyboard }));
  }

  const leaving = (event) => !event.currentTarget.contains(event.relatedTarget);
</script>

<div class="crafting-undo" role="status" data-crafting-undo-region>
  {#if current}
    {#key current.id}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="crafting-undo-body"
        onkeydown={onNoticeKeydown}
        onpointerenter={() => notice.hold('pointer', true)}
        onpointerleave={() => notice.hold('pointer', false)}
        onfocusin={() => notice.hold('focus', true)}
        onfocusout={(event) => leaving(event) && notice.hold('focus', false)}
      >
        <Notice
          tone="accent"
          icon="fas fa-cart-shopping"
          title={current.title}
          detail={current.detail}
          action={{
            label: localize('FABRICATE.App.Crafting.Undo.Undo'),
            description: localize('FABRICATE.App.Crafting.Undo.Shortcut'),
            onClick: () => settle(() => notice.undo()),
          }}
          secondAction={extra
            ? {
                label: extra.label,
                onClick: () =>
                  settle(() => {
                    extra.onClick();
                    notice.dismiss();
                  }),
              }
            : null}
          dismissable
          dismissLabel={localize('FABRICATE.App.Crafting.Undo.Dismiss')}
          onDismiss={() => settle(() => notice.dismiss())}
          role={null}
          aria-live={null}
          data-crafting-undo
        />
      </div>
    {/key}
  {/if}
</div>

<style>
  .crafting-undo {
    display: flex;
    justify-content: center;
  }

  .crafting-undo:has(.crafting-undo-body) {
    padding: var(--fab-space-4);
  }

  .crafting-undo-body {
    min-width: 0;
    max-width: 100%;
    overflow-wrap: anywhere;
  }
</style>
