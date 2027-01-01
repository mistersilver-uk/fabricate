<!-- Svelte 5 runes mode -->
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

  Snippets:
  - `children` — the section's content, beneath the heading.

  Rest spread:
  - `{...rest}` lands on the card, or on the plain region when nested.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import KickerHeading from '../../../components/KickerHeading.svelte';

  let { label = '', hint = '', nested = false, children = undefined, ...rest } = $props();
</script>

{#if nested}
  <section class="crafting-io-section" aria-label={label} {...rest}>
    <KickerHeading {label} {hint} />
    {@render children?.()}
  </section>
{:else}
  <InspectorCard ariaLabel={label} {...rest}>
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
