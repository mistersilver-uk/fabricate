<!--
  The inspector's new-category form: a name checked as it is typed, a parent and an icon, then
  Cancel and Add category. Enter adds and Escape cancels; Add waits for a name no category holds.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `view` / `words` | `categoryTreeView` / `categoryTreeWords` | — | the tree the name and parent are checked against |
  | `draft` | `{name, parentKey, icon}` | — | the manager's own; every edit comes back through `onDraft` |
  | `refusalFor` | `(name, parentKey) => code` | — | the store's `refusalFor('add', …)` |

  Callbacks:
  - `onDraft(next)` — a field changed; `onCancel()` — Cancel or Escape.
  - `onAdd()` — Add or Enter with a free name; answers whether it was added, and a refusal keeps
    the form with its name focused.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import Caption from '../../../components/Caption.svelte';
  import Field from '../../../components/Field.svelte';
  import IconPicker from '../../../components/IconPicker.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Select from '../../../components/Select.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { DEFAULT_CATEGORY_ICON } from '../../../../../utils/categoryIcons.js';
  import { nameRefusal, parentChoices, refusalText } from './categoryTreeManagerModel.js';

  let { view, words, draft, refusalFor, onDraft, onCancel, onAdd } = $props();

  const text = (key, data) => localizeOr(key, undefined, data);
  const uid = $props.id();
  let input = $state(null);
  let busy = $state(false);
  let tried = $state(false);

  const code = $derived.by(() => {
    void view;
    return refusalFor(draft.name, draft.parentKey);
  });
  const error = $derived((tried && code ? refusalText : nameRefusal)(code, draft.name, text));
  const ready = $derived(!code && !busy);

  async function add() {
    tried = true;
    if (!ready) return;
    busy = true;
    const added = await onAdd();
    busy = false;
    if (added) return;
    await tick();
    input?.focus();
  }

  function keydown(event) {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') add();
    else onCancel();
  }
</script>

<InspectorCard fill data-category-inspector="new">
  {#snippet title()}{words.newLabel}{/snippet}
  {#snippet note()}{text('FABRICATE.Admin.Manager.Category.Tree.NewNote')}{/snippet}
  {#snippet footer()}
    <Button data-category-new-cancel onclick={onCancel}
      >{text('FABRICATE.Admin.Manager.Cancel')}</Button
    >
    <Button role="primary" icon="fas fa-plus" disabled={!ready} data-category-new-add onclick={add}
      >{text('FABRICATE.Admin.Manager.Category.Tree.Add')}</Button
    >
  {/snippet}
  <div class="category-tree-fields">
    <Field as="div" size="34" invalid={Boolean(error)}>
      <Kicker as="span" for={`${uid}-name`}
        >{text('FABRICATE.Admin.Manager.Category.Tree.Name')}</Kicker
      >
      <input
        id={`${uid}-name`}
        value={draft.name}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${uid}-error` : undefined}
        data-category-new-name
        bind:this={input}
        {@attach (node) => node.focus()}
        oninput={(event) => onDraft({ ...draft, name: event.currentTarget.value })}
        onkeydown={keydown}
      />
    </Field>
    <div aria-live="polite" data-category-new-error>
      {#if error}<Caption id={`${uid}-error`} tone="danger" text={error} />{/if}
    </div>
    <Select
      size="toolbar"
      fill
      showSearch
      label={text('FABRICATE.Admin.Manager.Category.Tree.Parent')}
      searchLabel={text('FABRICATE.Admin.Manager.Category.Tree.SearchParents')}
      options={parentChoices(view, '', words, text)}
      value={draft.parentKey}
      triggerProps={{ 'data-category-new-parent': '' }}
      onChange={(parentKey) => onDraft({ ...draft, parentKey })}
    />
    <div class="category-tree-icon">
      <Kicker as="span">{text('FABRICATE.Admin.Manager.Category.Tree.Icon')}</Kicker>
      <IconPicker
        value={draft.icon || DEFAULT_CATEGORY_ICON}
        ariaLabel={text('FABRICATE.Admin.Manager.Category.Tree.Icon')}
        onChange={(icon) => onDraft({ ...draft, icon })}
      />
    </div>
  </div>
</InspectorCard>

<style>
  .category-tree-fields,
  .category-tree-icon {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .category-tree-fields {
    gap: var(--fab-space-3);
  }
</style>
