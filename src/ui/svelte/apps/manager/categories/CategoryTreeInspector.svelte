<!--
  The selected category beside its tree: its name, parent, switch, icon, how many records are filed
  under it, New child and Delete. General's name and parent are read-only under an explainer that
  also describes its unavailable box; its icon stays editable.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `facts` | `categoryFacts(…)` | — | read afresh on every render |
  | `run` | the manager's speaking writes | — | each answers the store's result |
  | `armed` / `impact` / `destinations` | boolean / `{moving, keepWorld}` / options | — | the delete row's state, owned by the manager |
  | `cascading` | boolean | `false` | a rename or delete is being written: the name waits for it |
  | `focusName` | boolean | `false` | focus the name field once, then `onFocused()` |

  Callbacks:
  - `onNewChild(key)`, `onArm()`, `onDisarm()`, `onDelete(destination)`.

  Invariants:
  - The rename status region is always mounted; only its words come and go.
  - Escape in the name field restores the stored name, and passes through when nothing is edited.
-->
<script>
  import { untrack } from 'svelte';

  import ArmedDangerButton from '../../../components/ArmedDangerButton.svelte';
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Caption from '../../../components/Caption.svelte';
  import FactRow from '../../../components/FactRow.svelte';
  import Field from '../../../components/Field.svelte';
  import IconPicker from '../../../components/IconPicker.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Select from '../../../components/Select.svelte';
  import SelectionCheckbox from '../../../components/SelectionCheckbox.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import {
    deleteConsequence,
    nameRefusal,
    parentChoices,
    refusalText,
  } from './categoryTreeManagerModel.js';

  let {
    facts,
    view,
    words,
    run,
    armed = false,
    cascading = false,
    impact = { moving: 0, keepWorld: 0 },
    destinations = [],
    focusName = false,
    onFocused = () => {},
    onNewChild = () => {},
    onArm = () => {},
    onDisarm = () => {},
    onDelete = () => {},
  } = $props();

  const text = (key, data) => localizeOr(key, undefined, data);
  const uid = $props.id();
  let error = $state('');
  let editing = $state(false);
  let destination = $state('general');
  let lastKey = '';

  $effect.pre(() => {
    if (facts.key === lastKey) return;
    lastKey = facts.key;
    error = '';
    editing = false;
  });
  $effect.pre(() => {
    if (armed) untrack(() => (destination = 'general'));
  });

  function typed(event) {
    editing = true;
    const value = event.currentTarget.value;
    error = nameRefusal(run.refusalFor('rename', facts.key, value), value, text);
  }

  /** Send the typed name once; `refocus` returns focus to the field a new key rebuilds. */
  async function commit(input, refocus = false) {
    if (cascading) return;
    const { value } = input;
    const { key } = facts;
    const code = run.refusalFor('rename', key, value);
    if (code) {
      error = refusalText(code, value, text);
      return;
    }
    error = '';
    editing = false;
    if (value.trim() === facts.name) return;
    if ((await run.rename(key, value, refocus))?.ok || facts.key !== key) return;
    input.value = value;
    editing = true;
  }

  function nameKey(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit(event.currentTarget, true);
      return;
    }
    if (event.key !== 'Escape' || (!editing && !error)) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.value = facts.name;
    error = '';
    editing = false;
  }
</script>

{#snippet lockedInput(id, value)}
  <Field as="div" size="34" readOnly={true}>
    <div class="category-tree-locked">
      <input {id} readonly {value} aria-describedby={`${uid}-explain`} />
      <i class="fas fa-lock" aria-hidden="true"></i>
    </div>
  </Field>
{/snippet}

{#snippet deleteRow()}
  <span class="category-tree-delete" data-category-delete={facts.key}>
    <ArmedDangerButton
      token={`delete-category:${facts.key}`}
      {armed}
      idleLabel={text('FABRICATE.Admin.Manager.Category.Tree.Delete', { name: facts.name })}
      armedLabel={text('FABRICATE.Admin.Manager.Category.Tree.DeleteConfirm')}
      keepLabel={text('FABRICATE.Admin.Manager.Category.Tree.Keep')}
      consequence={deleteConsequence(facts, impact, words, text)}
      field={impact.moving ? destinationField : undefined}
      {onArm}
      {onDisarm}
      onConfirm={() => onDelete(destination)}
    />
  </span>
{/snippet}

<InspectorCard
  fill
  footer={facts.locked ? undefined : deleteRow}
  data-category-inspector={facts.key}
>
  {#snippet title()}{facts.name}{/snippet}
  {#snippet note()}{facts.path}{/snippet}
  <div class="category-tree-body">
    {#if facts.locked}
      <Callout
        id={`${uid}-explain`}
        icon="fas fa-lock"
        text={text('FABRICATE.Admin.Manager.Category.Tree.GeneralExplainer')}
        data-category-explainer
      />
    {/if}
    <div class="category-tree-field" data-category-name>
      <Kicker for={`${uid}-name`}>{text('FABRICATE.Admin.Manager.Category.Tree.Name')}</Kicker>
      {#if facts.locked}
        {@render lockedInput(`${uid}-name`, facts.name)}
      {:else}
        <Field as="div" size="34" invalid={Boolean(error)}>
          {#key facts.key}
            <input
              id={`${uid}-name`}
              value={facts.name}
              readonly={cascading}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={`${uid}-status`}
              {@attach (node) => {
                if (!untrack(() => focusName)) return;
                node.focus();
                onFocused();
              }}
              oninput={typed}
              onchange={(event) => commit(event.currentTarget)}
              onkeydown={nameKey}
            />
          {/key}
        </Field>
        <div id={`${uid}-status`} aria-live="polite" data-category-rename-status>
          {#if error}
            <Caption tone="danger" text={error} />
          {:else if editing}
            <Caption text={text('FABRICATE.Admin.Manager.Category.Tree.RenameHint')} />
          {/if}
        </div>
      {/if}
    </div>
    <div class="category-tree-field" data-category-parent>
      {#if facts.locked}
        <Kicker for={`${uid}-parent`}>{text('FABRICATE.Admin.Manager.Category.Tree.Parent')}</Kicker
        >
        {@render lockedInput(`${uid}-parent`, facts.parentName)}
      {:else}
        <Select
          size="toolbar"
          fill
          showSearch
          label={text('FABRICATE.Admin.Manager.Category.Tree.Parent')}
          hint={facts.parentHint}
          searchLabel={text('FABRICATE.Admin.Manager.Category.Tree.SearchParents')}
          options={parentChoices(view, facts.key, words, text)}
          value={facts.parentKey}
          onChange={(next) => next !== facts.parentKey && run.reparent(facts.key, next)}
        />
      {/if}
    </div>
    <div class="category-tree-field" data-category-switch={facts.key}>
      <SelectionCheckbox
        checked={facts.enabled}
        disabled={facts.locked}
        aria-describedby={facts.locked ? `${uid}-explain` : `${uid}-switch`}
        onChange={(next) => run.setEnabled(facts.key, next)}
      >
        {#snippet label()}{text('FABRICATE.Admin.Manager.Category.Tree.SwitchedOn')}{/snippet}
      </SelectionCheckbox>
      {#if !facts.locked}<Caption id={`${uid}-switch`} text={facts.switchCaption} />{/if}
    </div>
    <div class="category-tree-field" data-category-icon={facts.key}>
      <Kicker as="span">{text('FABRICATE.Admin.Manager.Category.Tree.Icon')}</Kicker>
      <IconPicker
        value={facts.icon}
        ariaLabel={text('FABRICATE.Admin.Manager.Category.Tree.IconOf', { name: facts.name })}
        onChange={(icon) => run.setIcon(facts.key, icon)}
      />
    </div>
    <div class="category-tree-field" data-category-used>
      <FactRow icon="fa-hashtag" label={words.column} value={String(facts.used)} />
      {#if facts.usedInside}<Caption text={facts.usedInside} />{/if}
    </div>
    {#if facts.newChild}
      <Button
        role="dashed"
        icon="fas fa-plus"
        fullWidth
        data-category-new-child
        onclick={() => onNewChild(facts.key)}>{facts.newChild}</Button
      >
    {/if}
  </div>
</InspectorCard>

{#snippet destinationField()}
  <Select
    size="inline"
    showSearch
    ariaLabel={text('FABRICATE.Admin.Manager.Category.Tree.Destination')}
    options={destinations}
    value={destination}
    triggerProps={{ 'data-category-destination': '' }}
    onChange={(next) => (destination = next)}
  />
{/snippet}

<style>
  .category-tree-body,
  .category-tree-field {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .category-tree-body {
    gap: var(--fab-space-4);
  }

  .category-tree-locked {
    position: relative;
    display: grid;
  }

  .category-tree-locked > i {
    position: absolute;
    inset-inline-end: var(--fab-space-3);
    top: 50%;
    transform: translateY(-50%);
    color: var(--fab-text-subtle);
    pointer-events: none;
  }

  .category-tree-delete {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
  }
</style>
