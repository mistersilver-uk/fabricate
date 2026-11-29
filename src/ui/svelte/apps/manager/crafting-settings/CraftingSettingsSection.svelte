<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of a heading, its intro and note over the page's own controls, shared by Crafting Settings' five sections rather than offered as a vocabulary member -->
<!--
  One Crafting Settings section: an optional glyph, the heading and its trailing actions, then the
  intro, an optional note and the section's controls, with a divider beneath every section but the
  last.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `icon` | Font Awesome classes | `''` | the heading's glyph; `''` draws no glyph slot |
  | `title` / `intro` / `note` | pre-localized strings | `''` | the heading, the sentence under it, and a second muted sentence; a blank intro or note draws nothing |
  | `headingId` | string | `''` | the heading's id, for a control the heading names |
  | `noteHook` | attribute name | `''` | a data attribute written on the note |
  | `compact` | boolean | `false` | the smaller heading |
  | `actions` / `children` | snippets | — | trailing in the head, and the section's controls after the note |

  Rest spread: `{...rest}` lands on the `<section>`.
-->
<script>
  let {
    icon = '',
    title = '',
    intro = '',
    note = '',
    headingId = '',
    noteHook = '',
    compact = false,
    actions = undefined,
    children = undefined,
    ...rest
  } = $props();

  const noteAttrs = $derived(noteHook ? { [noteHook]: '' } : {});
</script>

<section class="crafting-settings-section" class:is-compact={compact} {...rest}>
  <div class="crafting-settings-section-head">
    {#if icon}<i class={icon} aria-hidden="true"></i>{/if}
    <h3 class="crafting-settings-section-title" id={headingId || undefined}>{title}</h3>
    {@render actions?.()}
  </div>
  {#if intro}<p class="crafting-settings-section-intro">{intro}</p>{/if}
  {#if note}<p class="crafting-settings-section-intro" {...noteAttrs}>{note}</p>{/if}
  {@render children?.()}
</section>

<style>
  .crafting-settings-section {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-settings-section:not(:last-child) {
    padding-bottom: var(--fab-space-5);
    border-bottom: 1px solid var(--fab-border);
  }

  .crafting-settings-section-head {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .crafting-settings-section-head > i {
    color: var(--fab-accent);
    font-size: 0.85rem;
  }

  .crafting-settings-section-title {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 1rem;
    font-weight: 600;
    color: var(--fab-text);
  }

  .crafting-settings-section.is-compact .crafting-settings-section-title {
    font-size: 0.9rem;
  }

  .crafting-settings-section-intro {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.55;
    color: var(--fab-text-muted);
  }

  /* The shared RadioCardGroup always renders a <legend> for its accessible
     name; here the visible heading is the section <h3> above it, so the legend is
     collapsed to a screen-reader-only label to avoid a doubled title. */
  .crafting-settings-section :global(.manager-resolution-mode-legend) {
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
