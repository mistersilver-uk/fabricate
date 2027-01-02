<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Button, Popover, SelectionCheckbox, Medallion, Field and Caption for the crafting tab's one save verb; its callers are that tab's own pages -->
<!--
  SaveToCollection is a button that opens "Save to a collection" for some recipes: a heading (the
  recipe's name, or how many), a tick box per collection, whole, part or empty by how many of the
  recipes it holds, with how many recipes it lists, and a field that makes a new collection holding
  them. A tick saves every recipe to that collection, or takes them all out when it holds them all.

  Props:
  | prop | contract |
  | --- | --- |
  | `saver` | `{ list, summaries, tick(id, ids), create(name, ids) }`: the character's collections, the listing that names and counts their recipes, and the two writes, each answering its outcome |
  | `ids` | the recipes to save, only ones the player can name |
  | `label`, `icon`, `role`, `tooltip` | the button's words, glyph, role and hint |
  | `unavailable`, `description` | the button cannot be pressed, and why |
  | `placement` | the side and edge the panel hangs from, `Popover`'s |

  Callbacks: `onCreated()` — a new collection was made; the panel has closed and focus is back on
  the button, unless the caller moves it. The rest spread lands on the button.
-->
<script>
  import { tick } from 'svelte';
  import Button from '../../components/Button.svelte';
  import Caption from '../../components/Caption.svelte';
  import Checkbox from '../../components/SelectionCheckbox.svelte';
  import Field from '../../components/Field.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import Popover from '../../components/Popover.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { saveTargets } from '../../../model/recipeCollectionView.js';

  let {
    saver,
    ids = [],
    label = '',
    icon = 'fas fa-bookmark',
    role = 'neutral',
    tooltip = '',
    unavailable = false,
    description = '',
    placement = 'bottom-start',
    onCreated = null,
    ...rest
  } = $props();

  const t = (key, data) => localize(`FABRICATE.App.Crafting.Collections.${key}`, data);
  const NAME_MAX = 40;
  const REASONS = {
    emptyName: 'NameEmpty',
    duplicateName: 'NameTaken',
  };
  const uid = $props.id();
  const anchorId = `${uid}-save`;
  let open = $state(false);
  let name = $state('');
  let error = $state('');
  let busy = $state(false);
  let button = $state(null);
  let field = $state(null);

  const rows = $derived(saveTargets(saver?.list, saver?.summaries, ids));
  const heading = $derived(
    ids.length === 1
      ? (saver?.summaries?.find((summary) => summary.id === ids[0])?.name ?? '')
      : t('SaveCount', { count: ids.length })
  );

  $effect.pre(() => {
    if (open) return;
    name = '';
    error = '';
  });

  async function create(event) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      field?.focus();
      return;
    }
    busy = true;
    const outcome = await saver.create(name.trim(), ids);
    busy = false;
    if (!outcome?.ok) {
      error = t(REASONS[outcome?.reason] ?? 'NotSaved');
      field?.focus();
      return;
    }
    open = false;
    await tick();
    button?.focus();
    onCreated?.();
  }
</script>

<!-- ratchet-exempt(design-system): the spread carries only the caller's `data-*` hook, as every caller here passes -->
<Button
  {...rest}
  bind:element={button}
  id={anchorId}
  size="28"
  {role}
  {icon}
  {tooltip}
  {unavailable}
  {description}
  aria-haspopup="dialog"
  aria-expanded={open}
  onclick={() => (open = !open)}
>
  {label}
</Button>

<Popover
  open={open && !unavailable}
  {anchorId}
  {placement}
  ariaLabel={t('SaveTitle')}
  onClose={() => (open = false)}
>
  {#snippet body()}
    <div class="crafting-save" data-crafting-save>
      <h3 class="crafting-save-title">{heading}</h3>
      {#if rows.length > 0}
        <div class="crafting-save-list">
          {#each rows as row (row.id)}
            <!-- The row is the label, so the box, the mark and the name share one centre line. -->
            <label class="crafting-save-row">
              <Checkbox
                wrapper="contents"
                checked={row.state === 'all'}
                indeterminate={row.state === 'some'}
                data-crafting-save-collection={row.id}
                onChange={() => saver.tick(row.id, ids)}
              />
              <Medallion icon={row.icon} tint={row.colour} size={26} />
              <span class="crafting-save-name">{row.name}</span>
              <span class="crafting-save-count">{row.count}</span>
            </label>
          {/each}
        </div>
      {/if}
      <form class="crafting-save-new" onsubmit={create}>
        <Field as="div" size="34" invalid={Boolean(error)} class="crafting-save-field">
          <input
            bind:this={field}
            value={name}
            maxlength={NAME_MAX}
            autocomplete="off"
            placeholder={t('QuickPlaceholder')}
            aria-label={t('QuickName')}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? `${uid}-error` : undefined}
            data-crafting-save-name
            oninput={(event) => {
              name = event.currentTarget.value;
              error = '';
            }}
          />
        </Field>
        <Button type="submit" icon="fas fa-plus" data-crafting-save-create="">
          {t('Create')}
        </Button>
      </form>
      <div aria-live="polite" data-crafting-save-error>
        {#if error}<Caption id={`${uid}-error`} tone="danger" text={error} />{/if}
      </div>
    </div>
  {/snippet}
</Popover>

<style>
  .crafting-save {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    width: 280px;
    max-width: 100%;
  }

  .crafting-save-title {
    margin: 0;
    border: 0;
    overflow-wrap: anywhere;
    font-size: 13px;
    font-weight: 600;
  }

  .crafting-save-list {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
  }

  .crafting-save-row {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
    min-height: 38px;
    cursor: pointer;
  }

  .crafting-save-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-weight: 600;
  }

  .crafting-save-count {
    font-family: var(--fab-font-mono);
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .crafting-save-new {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-save-new > :global(.crafting-save-field) {
    flex: 1 1 auto;
    min-width: 0;
  }
</style>
