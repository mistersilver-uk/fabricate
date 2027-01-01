<!-- Svelte 5 runes mode -->
<!--
  UndoNoticeHost draws the window's one undo notice in a status region that exists before the first
  notice, so the announcement lands in a live region the reader already knows.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `notice` | store from `createUndoNotice` | required | The notice to draw and the seam for its actions. |

  Invariants:
  - The notice never takes focus. When its Undo, its extra action or its Dismiss is used from the
    keyboard, focus goes to the notice's own `focusAfter()` target, so it never falls to the page.
  - The region alone announces: the notice inside gives up its own live role, or it is read twice.
  - The notice is held while it has focus or the pointer is over it.
-->
<script>
  import { tick } from 'svelte';
  import Notice from '../../components/Notice.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let { notice } = $props();

  const current = $derived(notice.current);
  const extra = $derived(
    current?.extra && current.extra.available?.() !== false ? current.extra : null
  );
  let viaKeyboard = false;

  /** Runs `act`, then returns focus to the notice's target when the keyboard drove it. */
  function settle(act) {
    const focusAfter = current?.focusAfter;
    const keyboard = viaKeyboard;
    act();
    if (keyboard) void tick().then(() => focusAfter?.());
  }

  const leaving = (event) => !event.currentTarget.contains(event.relatedTarget);
</script>

<div class="crafting-undo" role="status" data-crafting-undo-region>
  {#if current}
    {#key current.id}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="crafting-undo-body"
        onkeydown={() => (viaKeyboard = true)}
        onpointerdown={() => (viaKeyboard = false)}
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
  }
</style>
