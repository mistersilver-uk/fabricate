<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard and KickerHeading for the recipe detail's own sections, boxless inside a step card -->
<!--
  One section of the recipe detail's material region: a card with its heading inside, and the
  heading's hint beside it. Inside a step's card it draws the same heading and content without
  a box, because a card never contains a card.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `label` | localized string | `''` | The heading; it also names the card. |
  | `hint` | localized string | `''` | The line beside the heading. |
  | `nested` | boolean | `false` | True inside a step's card. |
  | `group` / `section` | string | `undefined` | The root's `data-io-group` and `data-recipe-section` hooks. |

  Snippets:
  - `children` — the section's content, beneath the heading.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import KickerHeading from '../../../components/KickerHeading.svelte';

  let {
    label = '',
    hint = '',
    nested = false,
    group = undefined,
    section = undefined,
    children = undefined,
  } = $props();
</script>

{#if nested}
  <section
    class="crafting-io-section"
    aria-label={label}
    data-io-group={group}
    data-recipe-section={section}
  >
    <KickerHeading {label} {hint} />
    {@render children?.()}
  </section>
{:else}
  <InspectorCard ariaLabel={label} data-io-group={group} data-recipe-section={section}>
    <div class="crafting-io-section">
      <KickerHeading {label} {hint} />
      {@render children?.()}
    </div>
  </InspectorCard>
{/if}

<style>
  .crafting-io-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }
</style>
