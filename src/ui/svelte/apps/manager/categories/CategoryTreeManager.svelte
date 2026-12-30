<!--
  One category vocabulary's manager: its two-level `TreeTable` beside an inspector for the selected
  category or a new one. The table reports every switch and move, and this hands each to `actions`,
  speaking the result or refusal, named by the vocabulary, in its one polite status region.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `vocabularyKind` | `'recipe'` \| `'component'` | `'recipe'` | the root hook's value |
  | `view` | `categoryTreeView(…)` | — | the stored tree, read afresh on every render |
  | `counts` | `Map<key, number>` | empty | records filed directly under each category |
  | `icons` | `{[key]: icon}` | `{}` | the vocabulary's stored icons |
  | `actions` | the store's tree actions | — | each write answers `{ok, …}` or `{ok: false, code}` |
  | `words` | `categoryTreeWords(…)` | — | the vocabulary's own names for its section and controls |
  | `browserState` | bindable `{query, selectedKey, collapsed}` | `null` | the root binds it so the route trip keeps it |

  Invariants:
  - A selection the tree no longer holds falls back to the first row; a search that hides the
    selected row keeps it in the inspector.
  - After a delete the neighbour is selected and focused, unless another row was chosen meanwhile.
  - One rename or delete runs at a time. `TreeTable` speaks a finished drag or key move, so this
    speaks only its refusal.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import SearchField from '../../../components/SearchField.svelte';
  import TreeTable from '../../../components/TreeTable.svelte';
  import { ANNOUNCE_AFTER_FOCUS_MS } from '../../../util/announceAfterFocus.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { createCategoryTreeBrowserState } from '../../../../model/managerBrowserViewState.js';
  import { normalizeTag } from '../../../../../utils/scalars.js';
  import CategoryTreeInspector from './CategoryTreeInspector.svelte';
  import NewCategoryForm from './NewCategoryForm.svelte';
  import {
    categoryFacts,
    countLine,
    defaultNewParent,
    destinationChoices,
    labelOf,
    levelOthers,
    managerColumns,
    managerRows,
    neighbourOf,
    resultLine,
    switchedOnKeys,
  } from './categoryTreeManagerModel.js';

  let {
    vocabularyKind = 'recipe',
    view,
    counts = new Map(),
    icons = {},
    actions,
    words,
    browserState = $bindable(null),
  } = $props();

  let ownBrowserState = $state(createCategoryTreeBrowserState());
  const ui = $derived(browserState ?? ownBrowserState);

  const text = (key, data) => localizeOr(key, undefined, data);
  const uid = $props.id();
  let root = $state(null);
  let width = $state(0);
  let draft = $state(null);
  let focusKey = $state('');
  let armedKey = $state('');
  let cascading = $state(false);
  let newOpener = '';
  let impact = $state({ moving: 0, keepWorld: 0 });
  let spoken = $state('');
  let timer = null;

  const shared = $derived({ counts, icons, words, text });
  const rows = $derived(managerRows(view, shared));
  const selectedKey = $derived.by(() => {
    if (draft) return '';
    return view.byKey.has(ui.selectedKey) ? ui.selectedKey : (rows[0]?.id ?? '');
  });
  const facts = $derived(selectedKey ? categoryFacts(view, selectedKey, shared) : null);
  const expandedIds = $derived(
    view.roots.map((node) => node.key).filter((key) => !ui.collapsed.includes(key))
  );
  const nameOf = (key) => (view.byKey.has(key) ? labelOf(view.byKey.get(key), words) : key);

  $effect(() => () => clearTimeout(timer));

  /** Speak `line` after a beat, emptied first so a repeat of the same line is heard too. */
  function say(line) {
    clearTimeout(timer);
    spoken = '';
    timer = setTimeout(() => (spoken = line), ANNOUNCE_AFTER_FOCUS_MS);
  }

  async function speak(write, act, name, parent) {
    const result = await write;
    say(resultLine(result, act, name, shared, parent));
    return result;
  }

  async function focus(selector, match = () => true) {
    await tick();
    [...(root?.querySelectorAll(selector) ?? [])].find(match)?.focus();
  }
  const focusRow = (key) =>
    focus('[data-tree-table-row]', (row) => row.dataset.treeTableRow === key);

  const withKey = (list, from, to) =>
    list.flatMap((one) => (one !== from ? [one] : to ? [to] : []));

  const run = {
    refusalFor: (action, key, name) => actions.refusalFor(action, key, name),
    async rename(key, name, refocus) {
      const chosen = ui.selectedKey;
      cascading = true;
      const result = await speak(actions.rename(key, name), 'rename', name.trim());
      cascading = false;
      if (!result?.ok) return result;
      const to = result.key ?? normalizeTag(name);
      if (ui.selectedKey === chosen) {
        ui.selectedKey = to;
        if (refocus && to !== key && !draft) focusKey = to;
      }
      ui.collapsed = withKey(ui.collapsed, key, to);
      return result;
    },
    reparent(key, parentKey) {
      ui.collapsed = withKey(ui.collapsed, parentKey, '');
      const write = actions.place(key, parentKey, levelOthers(view, key, parentKey).length);
      return speak(write, parentKey ? 'nest' : 'lift', nameOf(key), nameOf(parentKey));
    },
    setEnabled: (key, on) => speak(actions.setEnabled(key, on), on ? 'on' : 'off', nameOf(key)),
    setIcon: (key, icon) => speak(actions.setIcon(key, icon), 'icon', nameOf(key)),
  };

  function select(key) {
    draft = null;
    armedKey = '';
    focusKey = '';
    ui.selectedKey = key;
  }

  async function move(key, parentKey, index) {
    ui.selectedKey = key;
    const before = levelOthers(view, key, parentKey)[index] ?? '';
    const result = await actions.place(key, parentKey, index, before);
    if (!result?.ok) say(resultLine(result, 'nest', nameOf(key), shared));
  }

  function startNew(parentKey, opener = '[data-category-tree-new]') {
    newOpener = opener;
    armedKey = '';
    ui.collapsed = withKey(ui.collapsed, parentKey, '');
    draft = { name: '', parentKey, icon: '' };
  }

  function cancelNew() {
    draft = null;
    focus(newOpener);
  }

  async function addNew() {
    const { name, parentKey, icon } = draft;
    const result = await speak(actions.add({ name, parentKey, icon }), 'add', name.trim());
    if (!result?.ok) return false;
    const key = result.key ?? normalizeTag(name);
    draft = null;
    ui.selectedKey = key;
    focusKey = key;
    return true;
  }

  function arm() {
    armedKey = selectedKey;
    impact = actions.impactOf(selectedKey) ?? { moving: 0, keepWorld: 0 };
  }

  async function remove(destination) {
    if (cascading) return;
    cascading = true;
    const key = armedKey;
    const chosen = ui.selectedKey;
    const next = neighbourOf(view, key);
    armedKey = '';
    const result = await speak(actions.remove(key, destination), 'remove', nameOf(key));
    cascading = false;
    if (!result?.ok || ui.selectedKey !== chosen) return;
    ui.selectedKey = next;
    ui.collapsed = withKey(ui.collapsed, key, '');
    focusRow(next || rows[0]?.id);
  }

  function clearSearch() {
    ui.query = '';
    focus('[data-category-tree-search] input');
  }
</script>

{#snippet treeSearch()}
  <span class="category-tree-search" data-category-tree-search>
    <SearchField
      density="toolbar"
      value={ui.query}
      ariaLabel={words.search}
      placeholder={words.search}
      onChange={(next) => (ui.query = String(next ?? ''))}
    />
  </span>
{/snippet}
{#snippet treeActions()}
  <Button
    role="primary"
    size="30"
    icon="fas fa-plus"
    disabled={draft !== null}
    data-category-tree-new
    onclick={() => startNew(defaultNewParent(view, selectedKey))}>{words.newLabel}</Button
  >
{/snippet}

<InspectorCard
  aria-labelledby={`${uid}-title`}
  titleId={`${uid}-title`}
  data-category-tree={vocabularyKind}
>
  {#snippet title()}{words.title}{/snippet}
  {#snippet note()}{words.subline}{/snippet}
  <div class="category-tree" bind:this={root} bind:clientWidth={width}>
    <div class="category-tree-layout">
      <div class="category-tree-table" data-category-tree-table>
        <TreeTable
          {rows}
          columns={managerColumns(words, width > 0 && width < 700)}
          ariaLabel={words.title}
          count={countLine(view, text)}
          {expandedIds}
          onToggle={(key, expanded) =>
            (ui.collapsed = expanded ? withKey(ui.collapsed, key, '') : [...ui.collapsed, key])}
          {selectedKey}
          onSelectRow={select}
          checkable
          checkedIds={switchedOnKeys(view)}
          onCheck={(key, on) => run.setEnabled(key, on)}
          checkLabel={text('FABRICATE.Admin.Manager.Category.Tree.SwitchedOn')}
          lockedLabel={text('FABRICATE.Admin.Manager.Category.Tree.BuiltIn')}
          parentTemplate={text('FABRICATE.Admin.Manager.Category.Tree.ChildOf')}
          reorderable
          reparent
          pinLocked
          onReorder={move}
          filtered={ui.query}
          empty={{
            icon: 'fas fa-magnifying-glass',
            title: text('FABRICATE.Admin.Manager.Category.Tree.NoMatch', {
              query: ui.query.trim(),
            }),
            action: { label: text('FABRICATE.Admin.Manager.Category.Tree.ClearSearch') },
          }}
          onEmptyAction={clearSearch}
          search={treeSearch}
          actions={treeActions}
        />
      </div>
      <aside
        class="category-tree-aside"
        aria-label={draft ? words.newLabel : words.aside}
        tabindex="-1"
        data-keyboard-focus="true"
      >
        {#if draft}
          <NewCategoryForm
            {view}
            {words}
            {draft}
            refusalFor={(name, parentKey) => actions.refusalFor('add', parentKey, name)}
            onDraft={(next) => (draft = next)}
            onCancel={cancelNew}
            onAdd={addNew}
          />
        {:else if facts}
          <CategoryTreeInspector
            {facts}
            {view}
            {words}
            {run}
            armed={armedKey === facts.key}
            {cascading}
            {impact}
            destinations={armedKey
              ? destinationChoices(view, actions.destinationsOf(armedKey), words)
              : []}
            focusName={focusKey !== '' && focusKey === facts.key}
            onFocused={() => (focusKey = '')}
            onNewChild={(key) => startNew(key, '[data-category-new-child]')}
            onArm={arm}
            onDisarm={() => (armedKey = '')}
            onDelete={remove}
          />
        {/if}
      </aside>
    </div>
    <p class="visually-hidden" role="status" data-category-tree-status>{spoken}</p>
  </div>
</InspectorCard>

<style>
  .category-tree {
    container: fabricate-category-tree / inline-size;
    min-width: 0;
  }

  .category-tree-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 310px;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  /* As tall as its rows up to 560px, where the rows scroll under the table's head. */
  .category-tree-table {
    display: flex;
    flex-direction: column;
    max-height: 560px;
    min-width: 0;
    min-height: 0;
  }

  .category-tree-search {
    display: grid;
    flex: 1 1 auto;
    min-width: 0;
  }

  /* As tall as its own fields, so none hides below a scroll, and at least to the tree's foot. */
  .category-tree-aside {
    display: grid;
    min-width: 0;
  }

  @container fabricate-category-tree (width < 700px) {
    .category-tree-layout {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
