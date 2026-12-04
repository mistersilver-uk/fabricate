<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the InspectorCard member's head over a note and the page's own controls, shared by Crafting Settings' five sections rather than offered as a vocabulary member -->
<!--
  One Crafting Settings section, drawn as the shared `InspectorCard`: the glyph is its leading slot,
  the heading its title, the intro its note and the actions its trailing slot; the optional note and
  the section's controls sit in one layout-only body.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `icon` | Font Awesome classes | `''` | the heading's glyph; `''` draws no leading slot |
  | `title` / `intro` / `note` | pre-localized strings | `''` | the heading, the card's note, and a second muted sentence in the body; a blank intro or note draws nothing |
  | `headingId` | string | `''` | the id of a span inside the heading, for a control the heading names |
  | `noteHook` | attribute name | `''` | a data attribute written on the body note |
  | `actions` / `children` | snippets | — | trailing in the head, and the section's controls after the note |

  Rest spread: `{...rest}` lands on the card's `<section>`; a caller's `class` appends to
  `crafting-settings-section` through it.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';

  let {
    icon = '',
    title: heading = '',
    intro = '',
    note = '',
    headingId = '',
    noteHook = '',
    actions = undefined,
    children = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  const noteAttrs = $derived(noteHook ? { [noteHook]: '' } : {});
  const classes = $derived(['crafting-settings-section', extraClass].filter(Boolean).join(' '));
</script>

{#snippet headingText()}
  {#if headingId}<span id={headingId}>{heading}</span>{:else}{heading}{/if}
{/snippet}
{#snippet glyph()}<i class="crafting-settings-section-glyph {icon}" aria-hidden="true"
  ></i>{/snippet}
{#snippet introText()}{intro}{/snippet}

<!-- ratchet-exempt(design-system): the spread carries only the caller's `data-crafting-*-section` hook -->
<InspectorCard
  class={classes}
  title={headingText}
  leading={icon.trim() ? glyph : undefined}
  note={intro.trim() ? introText : undefined}
  trailing={actions}
  {...rest}
>
  <div class="crafting-settings-section-body">
    {#if note}<p class="crafting-settings-section-note" {...noteAttrs}>{note}</p>{/if}
    {@render children?.()}
  </div>
</InspectorCard>

<style>
  .crafting-settings-section-glyph {
    color: var(--fab-text-secondary);
    font-size: 0.75rem;
  }

  .crafting-settings-section-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-settings-section-note {
    margin: 0;
    font-size: 0.6875rem;
    line-height: 1.5;
    color: var(--fab-text-muted);
  }

  .crafting-settings-section-body :global(.manager-resolution-mode-legend) {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
</style>
