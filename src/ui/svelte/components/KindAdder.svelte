<!-- Svelte 5 runes mode -->
<!--
  One dashed adder over the shared kind menu: a `Button role="dashed"` trigger over `ActionMenu`,
  headed by the caller and listing the offered kinds from the button's start edge, or appending
  directly when one kind is offered. A result set's `Result`, a choice group's `Alternative`, an
  ingredient set's `Ingredient` and a Crafting Action's `Material` are its four callers.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `kinds` | match types or result kinds | `[]` | The offered kinds, in the kind table's order. |
  | `label` / `ariaLabel` | localized strings | `''` | The visible word, and the accessible name, which contains it. |
  | `heading` | localized string | `''` | The menu's eyebrow. |
  | `hook` / `triggerHook` | hook tokens | `''` | The items' hook prefix (`<hook>-<tone>`, each item's `data-menu-item`, the bare tone when empty, as a published adder's are), and the trigger's own `data-recipe-add`. |
  | `menuClass` | class string | `''` | The portaled panel's classes. |
  | `size` | `''` \| `'28'` | `''` | `Button`'s control-height rung: a choice group's adder takes `'28'`. |
  | `onTint` | boolean | `false` | Unpublished. Only `true` marks a trigger drawn on a tinted fill, the choice group's box, whose resting label then takes the secondary ink, because the `dashed` role's muted ink falls under 4.5:1 there. |
  | `kindLabels` | `{ [kind]: string }` | `{}` | The caller's own word per kind, winning over the localized one where non-empty; a mount with no localizer, a published one, draws only these. |

  Callbacks:
  - `onAdd(kind)` — append an empty entry of `kind`; the caller moves focus to its name field.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import ActionMenu from './ActionMenu.svelte';
  import Button from './Button.svelte';
  import { kindMenuItems } from './pickerRowKinds.js';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  let {
    kinds = [],
    label = '',
    ariaLabel = '',
    heading = '',
    hook = '',
    triggerHook = '',
    menuClass = '',
    size = '',
    onTint = false,
    kindLabels = {},
    onAdd = () => {},
  } = $props();

  const items = $derived(kindMenuItems(kinds, localizeOr, hook, kindLabels));
  const triggerClass = $derived(onTint === true ? 'manager-recipe-kind-adder-on-tint' : '');

  function add(kind) {
    onAdd(kind);
  }
  function addOnly() {
    onAdd(kinds[0] ?? 'component');
  }
</script>

<span class="manager-recipe-kind-adder">
  {#if items.length > 1}
    <ActionMenu {items} {heading} align="start" {menuClass} onSelect={add}>
      {#snippet trigger({ open, onclick, onkeydown, capture })}
        <!-- The menu's trigger contract written one attribute at a time, since `Button` takes no
          spread; the menu learns its trigger through `capture`, handed `null` on unmount. -->
        <Button
          icon="fas fa-plus"
          role="dashed"
          {size}
          class={triggerClass}
          data-recipe-add={triggerHook}
          ariaLabel={ariaLabel || undefined}
          aria-haspopup="menu"
          aria-expanded={open}
          {onclick}
          {onkeydown}
          bind:element={() => null, capture}
        >
          <span>{label}</span>
        </Button>
      {/snippet}
    </ActionMenu>
  {:else}
    <Button
      icon="fas fa-plus"
      role="dashed"
      {size}
      class={triggerClass}
      data-recipe-add={triggerHook}
      ariaLabel={ariaLabel || undefined}
      onclick={addOnly}
    >
      <span>{label}</span>
    </Button>
  {/if}
</span>
