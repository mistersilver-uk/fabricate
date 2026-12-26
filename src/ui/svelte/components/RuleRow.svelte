<!--
  One condition → effect rule, or one condition its caller combines (All/Any), edited in place: a
  head states it, a field chain edits it, a `RuleSentence` restates it; unauthored: presets.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `schema` | `{ head, steps, sentence?, missingClauseKey?, boxed?, labels }` | `{}` | `head(value)` returns `{ glyph, tone?, title, chip?, connective? }`, already localized; `connective` is read by the one-line form only, which draws a title such as "When" muted and smaller than a heading. `steps` is the field chain in order, each `{ key, legend?, render }` with `render` a snippet taking `(value, change)`; the caller derives it, so each step narrows the next. `sentence(value)` returns a `RuleSentence` sentence. `boxed` (one-line form only) draws the row as a `Well` with the field chain left-aligned and a 24px ghost-danger × at the right end in place of the trash, and draws no glyph when `head` gives none; its `title`, if any, is a joining word ("and", "or") that leads the row. `labels` is `{ remove?, expand?, collapse? }`, localized; each unset name reads its own key under `Common.RuleRow`. |
  | `value` | rule object or `null` | `null` | Bindable. `null` is a rule not yet authored, drawn as its presets alone. |
  | `presets` | `{ id, label, icon?, value }[]` | `[]` | Starting points for an unauthored rule; a function `value` is called on choice, so every chosen rule is fresh. |
  | `status` | `{ label, tone? }` or `null` | `null` | A state the rule is in now, such as Fired: a second pill after the outcome chip, already localized, with an accent edge on the row. Collapsible form only. |
  | `collapsible` | boolean or `{ open, onToggle(next) }` | `false` | A head that discloses the field chain, which scrolls itself into the nearest view on opening; the object form lets a list keep one rule open. Without it the head, the chain and the remove sit on one line. |

  Callbacks:
  - `onChange(next)` — required; every edit as the whole next rule, `null` when the rule is
    removed, or, from an unauthored row, the chosen preset's rule for the caller to add. The row
    draws an edit before its caller answers, so a caller that does not bind `value` and declines
    an edit must pass a new object. Remove hands focus to the next row, else the previous one;
    with neither, the caller places it.

  Rest spread:
  - `{...rest}` lands on the root, written after `class={…}`; it carries the caller's row hook.

  Invariants:
  - Each part carries its own `data-rule-row-*` hook, so a caller addresses a part under its row
    hook — pinned by `tests/components/rule-row-mounted.test.js`.
-->
<script>
  import Button from './Button.svelte';
  import IconButton from './IconButton.svelte';
  import RuleSentence from './RuleSentence.svelte';
  import Well from './Well.svelte';
  import { localizeOr } from '../util/localizeOr.js';

  let {
    schema = {},
    value = $bindable(null),
    onChange,
    presets = [],
    collapsible = false,
    status = null,
    class: extraClass = '',
    ...rest
  } = $props();

  const uid = $props.id();
  const bodyId = `${uid}-body`;
  let ownOpen = $state(false);
  let node = $state(null);

  const controlled = $derived(Boolean(collapsible) && typeof collapsible === 'object');
  const open = $derived(controlled ? collapsible.open === true : Boolean(collapsible) && ownOpen);
  const head = $derived(value == null ? {} : (schema.head?.(value) ?? {}));
  const sentence = $derived(value == null ? null : (schema.sentence?.(value) ?? null));
  const labels = $derived(schema.labels ?? {});
  const removeLabel = $derived(
    labels.remove || localizeOr('FABRICATE.Common.RuleRow.Remove', 'Remove rule')
  );
  const expandLabel = $derived(
    labels.expand || localizeOr('FABRICATE.Common.RuleRow.Expand', 'Show rule')
  );
  const collapseLabel = $derived(
    labels.collapse || localizeOr('FABRICATE.Common.RuleRow.Collapse', 'Hide rule')
  );
  const boxed = $derived(schema.boxed === true);
  const classes = $derived([
    'fabricate-rule-row',
    open && 'is-expanded',
    collapsible && status?.label && 'has-status',
    extraClass,
  ]);

  $effect(() => {
    if (open && node) node.scrollIntoView?.({ block: 'nearest' });
  });

  function change(next) {
    if (next !== null) value = next;
    onChange(next);
  }

  /** The row beside this one, `step` naming the direction. */
  function siblingRow(step) {
    let row = node?.[step];
    while (row && !row.classList.contains('fabricate-rule-row')) row = row[step];
    return row;
  }

  function remove() {
    const neighbour = siblingRow('nextElementSibling') ?? siblingRow('previousElementSibling');
    change(null);
    neighbour?.querySelector('[data-rule-row-disclosure], input, [data-rule-row-remove]')?.focus();
  }

  function toggle() {
    if (controlled) collapsible.onToggle?.(!open);
    else ownOpen = !ownOpen;
  }

  // The unauthored row stays unauthored: its chosen rule is the caller's to add.
  function choose(preset) {
    const rule = typeof preset.value === 'function' ? preset.value() : preset.value;
    if (rule) onChange(rule);
  }
</script>

{#snippet removeButton()}
  <IconButton
    role={boxed ? 'ghost-danger' : 'danger'}
    size={boxed ? '24' : ''}
    class="fabricate-rule-row-remove"
    data-rule-row-remove=""
    ariaLabel={removeLabel}
    icon={boxed ? 'fas fa-xmark' : 'fas fa-trash'}
    onclick={remove}
  />
{/snippet}

{#snippet line()}
  {#if head.glyph || !boxed}
    <span class="fabricate-rule-row-icon"><i class={head.glyph} aria-hidden="true"></i></span>
  {/if}
  {#if head.title}
    <span
      class={['fabricate-rule-row-label', head.connective && 'is-connective']}
      data-rule-row-title="">{head.title}</span
    >
  {/if}
  {#each schema.steps ?? [] as step (step.key)}
    {@render step.render(value, change)}
  {/each}
  {@render removeButton()}
{/snippet}

{#if value == null}
  <div class={classes} {...rest}>
    {#each presets as preset (preset.id)}
      <Button role="dashed" data-rule-row-preset={preset.id} onclick={() => choose(preset)}>
        {#if preset.icon}<i class={preset.icon} aria-hidden="true"></i>{/if}
        <span>{preset.label}</span>
      </Button>
    {/each}
  </div>
{:else if collapsible}
  <div class={classes} {...rest} bind:this={node}>
    <div class="fabricate-rule-row-head">
      <!-- The whole head is the disclosure; the remove is its sibling, a button inside a button being invalid. -->
      <button
        type="button"
        data-keyboard-focus="true"
        class="fabricate-rule-row-disclosure"
        data-rule-row-disclosure=""
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
        onclick={toggle}
      >
        <span class={`fabricate-rule-row-glyph is-${head.tone ?? 'neutral'}`} aria-hidden="true">
          <i class={head.glyph}></i>
        </span>
        <span class="fabricate-rule-row-headline">
          <span class="fabricate-rule-row-title" data-rule-row-title="">{head.title}</span>
          <RuleSentence
            class="fabricate-rule-row-lead"
            {sentence}
            missingClauseKey={schema.missingClauseKey}
          />
        </span>
        {#if head.chip}
          <span class={`fabricate-rule-row-chip is-${head.tone ?? 'neutral'}`} data-rule-row-chip=""
            >{head.chip}</span
          >
        {/if}
        {#if status?.label}
          <span
            class={`fabricate-rule-row-chip fabricate-rule-row-status is-${status.tone ?? 'accent'}`}
            data-rule-row-status="">{status.label}</span
          >
        {/if}
        <i
          class={`fas ${open ? 'fa-chevron-up' : 'fa-chevron-down'} fabricate-rule-row-chevron`}
          aria-hidden="true"
        ></i>
        <span class="visually-hidden">{open ? collapseLabel : expandLabel}</span>
      </button>
      {@render removeButton()}
    </div>
    {#if open}
      <div class="fabricate-rule-row-body" id={bodyId} data-rule-row-body="">
        {#each schema.steps ?? [] as step (step.key)}
          {#if step.legend}<p class="fabricate-rule-row-legend">{step.legend}</p>{/if}
          {@render step.render(value, change)}
        {/each}
        <p class="fabricate-rule-row-quote" data-rule-row-quote="">
          <i class="fas fa-quote-left" aria-hidden="true"></i>
          <RuleSentence {sentence} missingClauseKey={schema.missingClauseKey} />
        </p>
      </div>
    {/if}
  </div>
{:else}
  <div class={classes} {...rest} bind:this={node}>
    {#if boxed}
      <Well class="fabricate-rule-row-line is-boxed">{@render line()}</Well>
    {:else}
      <div class="fabricate-rule-row-line">{@render line()}</div>
    {/if}
  </div>
{/if}
