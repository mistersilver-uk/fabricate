<!-- Svelte 5 runes mode -->
<!--
  The tag arm of a `PickerRow`: the held tags as removable chips, each read after a `#`, the `+ Tag`
  catalogue and its new-tag footer, then the Any of | All of control. A part of `PickerRow`, which
  draws it for a `tags` row; the public prop table is the row's.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `tags` / `tagMatch` / `entries` | the row's tags, `'any'` \| `'all'`, `catalogue.tags` | `[]` / `'any'` / `[]` | What the row holds and the vocabulary it lists. |
  | `labels` / `tagWord` | the row's `labels` / string | `{}` / `''` | The caller's copy, and the trigger's word. |
  | `createTemplate` / `onCreate` | string / callback \| `null` | `''` / `null` | The footer's text and the row's create seam; `null` draws no footer. |
  | `disabled` | boolean | `false` | Every control off. |

  Callbacks:
  - `onChange(patch)` — `{ tags }` or `{ tagMatch }`.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { labelOr, localizeOrWith } from '../util/localizeOrWith.js';
  import Chip from './Chip.svelte';
  import { normalizeTag } from '../../../utils/scalars.js';
  import SearchablePopover from './SearchablePopover.svelte';
  import SegmentedControl from './SegmentedControl.svelte';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  const uid = $props.id();
  const ADDER_HOOK = { 'data-recipe-add-tag': '' };

  let {
    tags = [],
    tagMatch = 'any',
    entries = [],
    labels = {},
    tagWord = '',
    createTemplate = '',
    onCreate = null,
    disabled = false,
    onChange = () => {},
  } = $props();

  const copy = (member, key, fallback, data = null) =>
    labelOr(labels, localizeOr, member, key, fallback, data);

  const hashed = (tag) => `#${tag}`;
  const countWord = (count) =>
    count === 1
      ? copy(
          'tagComponentsOne',
          'FABRICATE.Admin.Manager.Recipe.TagComponentCountOne',
          '1 component'
        )
      : copy(
          'tagComponents',
          'FABRICATE.Admin.Manager.Recipe.TagComponentCount',
          '{count} components',
          { count }
        );
  const countChip = (count) => ({ tone: count === 0 ? 'warning' : 'secondary', mono: true });

  // Every vocabulary tag in vocabulary order, a held one checked; a zero count marks a likely typo.
  const tagPickerOptions = $derived(
    entries.map(({ id, label, icon, count }) => ({
      id,
      label: hashed(label),
      icon,
      ...(Number.isFinite(count)
        ? { trailing: countWord(count), trailingChip: countChip(count) }
        : {}),
      trailingIcon: tags.includes(id) ? 'fas fa-check' : undefined,
    }))
  );

  function addTag(tag) {
    const next = String(tag || '').trim();
    if (!next || tags.includes(next)) return;
    onChange({ tags: [...tags, next] });
  }

  function removeTag(tag) {
    onChange({ tags: tags.filter((t) => t !== tag) });
  }

  function toggleTag(tag) {
    if (tags.includes(tag)) removeTag(tag);
    else addTag(tag);
  }

  // The footer's name for `query`, less one leading `#`; '' while it names a tag already listed.
  const listedTags = $derived(
    new Set([...entries.map((entry) => entry.id), ...tags].map(normalizeTag))
  );
  const newTagName = (query) => {
    const name = normalizeTag(String(query ?? '').replace(/^\s*#/, ''));
    return onCreate && name && !listedTags.has(name) ? name : '';
  };

  // A press while the write is pending, or again for the name already added before `tags` moves,
  // does nothing, so a double activation writes once; a refused write takes the tag back off.
  let creating = false;
  let created = { tag: '', over: null };
  async function createTag(tag) {
    if (creating || (created.tag === tag && created.over === tags)) return;
    created = { tag, over: tags };
    addTag(tag);
    creating = true;
    try {
      await onCreate('tags', tag);
    } catch {
      removeTag(tag);
    } finally {
      creating = false;
    }
  }

  const searchWord = $derived(
    copy('tagSearch', 'FABRICATE.Admin.Manager.Recipe.TagSearchPlaceholder', 'Search tags...')
  );
  const addWord = $derived(copy('addTag', 'FABRICATE.Admin.Manager.Recipe.AddTag', 'Add tag'));
  const removeWord = $derived(
    copy('removeTag', 'FABRICATE.Admin.Manager.Recipe.RemoveTag', 'Remove tag')
  );
  const tagFooter = $derived(
    onCreate
      ? {
          template:
            createTemplate ||
            localizeOr('FABRICATE.Admin.Manager.Recipe.TagCreate', 'New tag “{name}”'),
          offer: newTagName,
          onActivate: ({ query }) => createTag(newTagName(query)),
          keepOpen: true,
          hook: { 'data-recipe-tag-create': '' },
          disabled,
        }
      : null
  );
  const tagMatchOptions = $derived(
    [
      {
        value: 'any',
        label: copy('tagMatchAny', 'FABRICATE.Admin.Manager.Recipe.TagMatchAny', 'Any of'),
      },
      {
        value: 'all',
        label: copy('tagMatchAll', 'FABRICATE.Admin.Manager.Recipe.TagMatchAll', 'All of'),
      },
    ].map((option) => (disabled ? { ...option, disabled: true } : option))
  );
</script>

<!-- ONE LINE: the chosen tags, each read after a `#`, `+ Tag`, and the Any of / All of control
     that sets how they match. No empty state: an unfilled row draws `+ Tag` alone. -->
<span class="manager-recipe-option-tags" data-recipe-option-tags>
  {#each tags as tag (tag)}
    <Chip
      tone="tag"
      emphasis="lit"
      density="tag-run"
      class="manager-recipe-tag-chip"
      data-recipe-tag={tag}
    >
      <span>{hashed(tag)}</span>
      <button
        type="button"
        class="manager-recipe-tag-remove"
        data-recipe-remove="tag"
        data-keyboard-focus="true"
        aria-label={removeWord}
        title={removeWord}
        {disabled}
        onclick={() => removeTag(tag)}><i class="fas fa-times" aria-hidden="true"></i></button
      >
    </Chip>
  {/each}
  <SearchablePopover
    options={tagPickerOptions}
    multiple
    value={tags}
    pickerClass="manager-recipe-tag-picker"
    minWidth={300}
    triggerClass="manager-recipe-tag-trigger"
    triggerIcon="fa-solid fa-plus"
    triggerLabel={tagWord}
    triggerProps={ADDER_HOOK}
    ariaLabel={addWord}
    triggerTitle={addWord}
    panelLabel={copy('tagPanel', 'FABRICATE.Admin.Manager.Recipe.TagPanel', 'Tags')}
    showFilteredCount={entries.length > 0}
    filteredCountTemplate={copy(
      'tagCount',
      'FABRICATE.Admin.Manager.Recipe.TagPanelCount',
      '{matched} of {total}'
    )}
    searchPlaceholder={searchWord}
    searchLabel={searchWord}
    emptyHint={copy('noTags', 'FABRICATE.Admin.Manager.Recipe.NoTagsDefined', 'No tags defined')}
    noMatchesHint={labels?.noMatches || undefined}
    showChevron={false}
    footerAction={tagFooter}
    {disabled}
    onSelect={toggleTag}
  />
</span>
<!-- `tone="tag"` and NO `density`: the tone carries this control's scale as well as its
     colour. It is the only thing a tag row carries that the other three kinds do not, so its
     size decides whether an empty tag row stands level with its siblings. -->
<SegmentedControl
  options={tagMatchOptions}
  value={tagMatch}
  tone="tag"
  groupName={`tag-match-${uid}`}
  ariaLabel={copy('tagMatch', 'FABRICATE.Admin.Manager.Recipe.TagMatch', 'Tag match')}
  optionDataAttr="data-recipe-tag-match"
  onChange={(mode) => onChange({ tagMatch: mode === 'all' ? 'all' : 'any' })}
/>
