<!-- Svelte 5 runes mode -->
<!--
  One All-of Alternative inside a choice group: a `<Well>` stacking the caller's rows under
  an `All of` pill, its hint, Ungroup and the option's remove, with a dashed adder at its foot. The
  caller draws each row, so each side's row props stay with it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `parts` | entries | `[]` | The option's two or more rows, in order. |
  | `position` | number | `1` | The option's place in its group, from 1, which names the box and its controls. |
  | `hint` / `adderLabel` / `adderHeading` | localized strings | `''` | The note beside the pill, and the adder's word and menu heading. |
  | `label` / `adderName` | localized strings | `''` | The box's and the adder's accessible names; empty reads the ingredient side's. |
  | `kinds` | kinds | `[]` | What the adder offers; empty draws no adder. |
  | `validationTarget` | string | `undefined` | The address the Validation tab focuses. |

  Snippets:
  - `row(entry, index)` — one part's row, drawn inside its `[data-recipe-all-of-part]` slot.
  - `headerTrailing` — the caller's own controls in the header, before Ungroup.

  Callbacks:
  - `onAppend(kind)` — append an empty part of `kind`; focus moves to its name field once it is drawn.
  - `onUngroup()` — split the option into its parts. `onRemove()` — remove the whole option.
-->
<script>
  import { getContext } from 'svelte';

  import { ALL_OF_GLYPH } from '../../presenters/allOfJoin.js';
  import { allOfIncomplete } from '../../../utils/allOfParts.js';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import { createPendingFocus } from '../util/pendingFocus.js';
  import Button from './Button.svelte';
  import Chip from './Chip.svelte';
  import IconButton from './IconButton.svelte';
  import KindAdder from './KindAdder.svelte';
  import Well from './Well.svelte';

  let {
    parts = [],
    position = 1,
    hint = '',
    kinds = [],
    adderLabel = '',
    adderHeading = '',
    label = '',
    adderName = '',
    validationTarget = undefined,
    row,
    headerTrailing = null,
    onAppend = () => {},
    onUngroup = () => {},
    onRemove = () => {},
  } = $props();

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  // A part with nothing chosen, or fewer than two parts, edges the box in the danger tint, by the
  // one empty-part rule readiness reads.
  const invalid = $derived(allOfIncomplete(parts));

  const NAME_FIELD = '[data-recipe-option-search], [data-recipe-add-tag]';
  const n = $derived(position);

  let root = $state(null);
  const pendingFocus = createPendingFocus();

  function append(kind) {
    pendingFocus.arm(parts.length);
    onAppend(kind);
  }

  // Runs once per parts list the caller hands back; a refused append disarms it.
  $effect(() => {
    const count = parts.length;
    pendingFocus.settle(
      (at) => count > at,
      (at) =>
        root?.querySelectorAll('[data-recipe-all-of-part]')[at]?.querySelector(NAME_FIELD)?.focus()
    );
  });
</script>

<Well
  class={invalid ? 'choice-group-all-of is-invalid' : 'choice-group-all-of'}
  role="group"
  aria-label={label ||
    localizeOr(
      'FABRICATE.Admin.Manager.Recipe.AllOf.GroupLabel',
      'Option {n}: all of {count} requirements',
      { n, count: parts.length }
    )}
  data-recipe-option=""
  data-recipe-all-of=""
  data-validation-target={validationTarget}
  tabindex="-1"
  data-keyboard-focus="true"
>
  <div bind:this={root} class="choice-group-all-of-body">
    <div class="choice-group-all-of-head">
      <Chip icon={ALL_OF_GLYPH} data-recipe-all-of-pill
        >{localizeOr('FABRICATE.Admin.Manager.Recipe.AllOf.Pill', 'All of')}</Chip
      >
      <span class="choice-group-all-of-hint manager-muted">{hint}</span>
      <span class="choice-group-all-of-actions">
        {@render headerTrailing?.()}
        <Button
          role="ghost"
          size="28"
          ariaLabel={localizeOr(
            'FABRICATE.Admin.Manager.Recipe.AllOf.UngroupNamed',
            'Ungroup option {n}',
            { n }
          )}
          data-recipe-all-of-ungroup
          onclick={() => onUngroup()}
          >{localizeOr('FABRICATE.Admin.Manager.Recipe.AllOf.Ungroup', 'Ungroup')}</Button
        >
        <IconButton
          role="ghost"
          size="24"
          icon="fas fa-xmark"
          ariaLabel={localizeOr(
            'FABRICATE.Admin.Manager.Recipe.AllOf.RemoveOption',
            'Remove option {n}',
            { n }
          )}
          data-recipe-remove="all-of"
          onclick={() => onRemove()}
        />
      </span>
    </div>
    {#each parts as part, index (index)}
      <div class="choice-group-all-of-part" data-recipe-all-of-part={index}>
        {@render row(part, index)}
      </div>
    {/each}
    {#if kinds.length > 0}
      <div class="manager-recipe-requirement-adds">
        <KindAdder
          {kinds}
          label={adderLabel}
          ariaLabel={adderName ||
            localizeOr(
              'FABRICATE.Admin.Manager.Recipe.AllOf.AdderNamed',
              'Add a requirement to option {n}',
              { n }
            )}
          heading={adderHeading}
          hook="all-of"
          triggerHook="all-of-part"
          menuClass="manager-recipe-or-menu"
          size="28"
          onAdd={append}
        />
      </div>
    {/if}
  </div>
</Well>

<style>
  .choice-group-all-of-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  /* A part with nothing chosen blocks enabling, so the option's edge says so; the doubled class
     outranks the well's own edge without naming its root. */
  :global(.choice-group-all-of.choice-group-all-of.is-invalid) {
    border-color: var(--fab-danger-border);
  }

  .choice-group-all-of-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-height: 28px;
  }

  .choice-group-all-of-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
    margin-inline-start: auto;
  }
</style>
