<!-- Svelte 5 runes mode -->
<!--
  CollectionDialog is the New collection and Edit collection dialog: a live preview of the tile,
  name and note, then Name, Icon (the shared picker's square grid), Colour (the palette's
  swatches, opened from a full-width button that names the colour) and Note. Cancel and Create or Save close it; Edit also offers Delete. A refused name is
  stated under Name and focus returns there; any other unsaved write is stated in the footer.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `open` | boolean | `false` | draws the dialog, which takes focus and hands it back on close |
  | `collection` | display collection or `null` | `null` | the one edited; `null` is a new one |
  | `colour` | tint key | `'sage'` | a new collection's first colour |

  Callbacks:
  - `onSave(fields)` — a new collection's `{ name, note, icon, colour }`, or in Edit only the fields
    the player changed from the collection as the dialog opened on it, so a save never overwrites
    another client's change to a field left alone; answers the write's outcome, and an `ok` one
    closes the dialog. An Edit with nothing changed closes without a write.
  - `onDelete()` — Edit's Delete; answers the outcome, and an `ok` one closes the dialog.
  - `onClose()` — Cancel, the close button, Escape or a press outside.
-->
<script>
  import { tick, untrack } from 'svelte';
  import Button from '../../components/Button.svelte';
  import Caption from '../../components/Caption.svelte';
  import Field from '../../components/Field.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import Modal from '../../components/Modal.svelte';
  import SearchablePopover from '../../components/SearchablePopover.svelte';
  import Well from '../../components/Well.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import {
    filterEssenceIconOptions,
    getEssenceIconOption,
    getEssenceIconOptions,
  } from '../../util/essenceIcons.js';
  import {
    managerColorTokenLabel,
    measureTintPanel,
    offeredTintKeys,
    tintSwatchStyle,
  } from '../../util/managerColorTokens.js';

  let { open = false, collection = null, colour = 'sage', onSave, onDelete, onClose } = $props();

  const NAME_MAX = 40;
  const NOTE_MAX = 90;
  const NAME_ERRORS = {
    emptyName: 'FABRICATE.App.Crafting.Collections.NameEmpty',
    duplicateName: 'FABRICATE.App.Crafting.Collections.NameTaken',
  };
  const t = (key, data) => localize(`FABRICATE.App.Crafting.Collections.${key}`, data);

  const uid = $props.id();
  const iconOptions = getEssenceIconOptions().map((option) => ({
    ...option,
    id: option.iconClass,
    icon: option.iconClass,
  }));
  // With no query the chosen glyph leads the grid, so it is in view as the panel opens.
  const iconsFor = (options, query) =>
    query.trim()
      ? filterEssenceIconOptions(options, query)
      : [
          ...options.filter((option) => option.id === draft.icon),
          ...options.filter((option) => option.id !== draft.icon),
        ];
  const colourOptions = offeredTintKeys().map((token) => ({
    id: token,
    label: managerColorTokenLabel(token, localize),
    data: { 'data-manager-color-token': token },
  }));
  let draft = $state({ name: '', note: '', icon: 'fas fa-bookmark', colour: 'sage' });
  let error = $state('');
  let failed = $state(false);
  let busy = $state(false);
  let nameInput = $state(null);

  // What the draft started from, so Edit saves only the fields the player changed.
  let seed = {};
  const editedId = $derived(collection?.id ?? null);

  // Each opening, or a change of the collection edited, starts from it as stored or from a blank
  // one. A later read of the same collection never reseeds, so it cannot wipe what was typed.
  $effect.pre(() => {
    if (!open) return;
    void editedId;
    untrack(() => {
      seed = {
        name: collection?.name ?? '',
        note: collection?.note ?? '',
        icon: collection?.icon ?? 'fas fa-bookmark',
        colour: collection?.colour ?? colour,
      };
      draft = { ...seed };
      error = '';
      failed = false;
    });
  });

  /** The dialog's write: the whole draft for a new collection, only the changed fields in Edit. */
  const changes = () =>
    editing
      ? Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== seed[key]))
      : { ...draft };

  const editing = $derived(Boolean(collection));
  const iconLabel = $derived(getEssenceIconOption(draft.icon).label);
  const colourLabel = $derived(managerColorTokenLabel(draft.colour, localize));

  async function finish(outcome) {
    busy = false;
    if (outcome?.ok) return onClose?.();
    if (NAME_ERRORS[outcome?.reason]) {
      error = localize(NAME_ERRORS[outcome.reason]);
      await tick();
      nameInput?.focus();
    } else failed = true;
  }

  async function submit(event) {
    event?.preventDefault?.();
    if (busy) return;
    failed = false;
    if (!draft.name.trim()) return finish({ ok: false, reason: 'emptyName' });
    const patch = changes();
    if (editing && Object.keys(patch).length === 0) return onClose?.();
    busy = true;
    await finish(await onSave?.(patch));
  }

  async function remove() {
    if (busy) return;
    busy = true;
    await finish(await onDelete?.());
  }
</script>

<Modal
  {open}
  title={t(editing ? 'EditTitle' : 'NewTitle')}
  closeLabel={t('Close')}
  size="sm"
  scrim="dim"
  trapFocus
  initialFocus="name"
  onSubmit={submit}
  {onClose}
  footerStatusTone="danger"
  dialogProps={{ 'data-crafting-collection-dialog': editing ? 'edit' : 'new' }}
  {body}
  {footer}
  footerStatus={failed ? status : undefined}
/>

{#snippet body()}
  <div class="crafting-collection-form">
    <Well data-crafting-collection-preview>
      <span class="crafting-collection-preview">
        <Medallion icon={draft.icon} tint={draft.colour} size={38} />
        <span class="crafting-collection-preview-text">
          <!-- Either line can clip, so each carries its full text as a tooltip. -->
          <span class="crafting-collection-preview-name" title={draft.name.trim() || undefined}
            >{draft.name.trim() || t('Placeholder')}</span
          >
          <span
            class="crafting-collection-preview-note"
            data-crafting-collection-preview-note
            title={draft.note.trim() || undefined}>{draft.note.trim() || t('PreviewHint')}</span
          >
        </span>
      </span>
    </Well>
    <div>
      <Field as="label" size="34" invalid={Boolean(error)} data-initial-focus="name">
        <span>{t('Name')}</span>
        <input
          bind:this={nameInput}
          value={draft.name}
          maxlength={NAME_MAX}
          autocomplete="off"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${uid}-error` : undefined}
          data-crafting-collection-name
          oninput={(event) => {
            draft.name = event.currentTarget.value;
            error = '';
          }}
        />
      </Field>
      <div aria-live="polite" data-crafting-collection-error>
        {#if error}<Caption id={`${uid}-error`} tone="danger" text={error} />{/if}
      </div>
    </div>
    <div class="crafting-collection-pair">
      <div class="crafting-collection-choice">
        <Kicker as="span">{t('Icon')}</Kicker>
        <SearchablePopover
          as="grid"
          columns={6}
          squareTiles
          keyHints
          showFilteredCount
          options={iconOptions}
          value={draft.icon}
          filterOptions={iconsFor}
          triggerButton={{ role: 'neutral', fullWidth: true }}
          triggerClass="crafting-collection-trigger"
          triggerIcon={draft.icon}
          triggerLabel={iconLabel}
          ariaLabel={`${t('Icon')}, ${iconLabel}`}
          panelLabel={t('IconPanel')}
          searchLabel={t('SearchIcons')}
          searchPlaceholder={t('SearchIcons')}
          minWidth={300}
          maxWidth={300}
          triggerProps={{ 'data-crafting-collection-icon': '' }}
          onSelect={(icon) => (draft.icon = icon)}
        />
      </div>
      <div
        class="crafting-collection-choice"
        style:--crafting-collection-tint={`var(--fab-tag-${draft.colour})`}
      >
        <Kicker as="span">{t('Colour')}</Kicker>
        <SearchablePopover
          as="grid"
          columns={4}
          squareTiles
          keyHints
          showFilteredCount
          options={colourOptions}
          value={draft.colour}
          triggerButton={{ role: 'neutral', fullWidth: true }}
          triggerClass="crafting-collection-trigger crafting-collection-colour-trigger"
          triggerIcon="fas fa-square"
          triggerLabel={colourLabel}
          ariaLabel={`${t('Colour')}, ${colourLabel}`}
          panelLabel={t('Colour')}
          searchLabel={localize('FABRICATE.Common.TintPicker.Search')}
          searchPlaceholder={localize('FABRICATE.Common.TintPicker.Search')}
          filteredCountTemplate={localize('FABRICATE.Common.TintPicker.Count')}
          noMatchesHint={localize('FABRICATE.Common.TintPicker.NoMatches')}
          popoverClass="fabricate-color-picker-popover manager-color-picker-popover"
          measureListMetrics={measureTintPanel}
          triggerProps={{ 'data-crafting-collection-colour': '' }}
          onSelect={(token) => (draft.colour = token)}
        >
          {#snippet option(preset)}
            <span
              class="manager-color-swatch"
              aria-hidden="true"
              style={tintSwatchStyle(preset.id, '')}
            ></span>
          {/snippet}
        </SearchablePopover>
      </div>
    </div>
    <Field as="label" size="34">
      <span>{t('Note')}</span>
      <input
        value={draft.note}
        maxlength={NOTE_MAX}
        autocomplete="off"
        data-crafting-collection-note
        oninput={(event) => (draft.note = event.currentTarget.value)}
      />
    </Field>
  </div>
{/snippet}

{#snippet status()}
  <span role="alert" data-crafting-collection-failed>{t('NotSaved')}</span>
{/snippet}

{#snippet footer()}
  {#if editing}
    <Button
      role="danger"
      icon="fas fa-trash"
      type="button"
      disabled={busy}
      data-crafting-collection-delete=""
      onclick={remove}
    >
      {t('Delete')}
    </Button>
    <span class="crafting-collection-gap"></span>
  {/if}
  <Button type="button" data-crafting-collection-cancel="" onclick={() => onClose?.()}>
    {t('Cancel')}
  </Button>
  <Button role="primary" type="submit" {busy} data-crafting-collection-save="">
    {t(editing ? 'Save' : 'Create')}
  </Button>
{/snippet}

<style>
  .crafting-collection-form {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
  }

  .crafting-collection-preview {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-collection-preview-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .crafting-collection-preview-name,
  .crafting-collection-preview-note {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .crafting-collection-preview-name {
    font-size: 15px;
    font-weight: 600;
  }

  .crafting-collection-preview-note {
    font-size: 12px;
    color: var(--fab-text-muted);
  }

  .crafting-collection-pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--fab-space-3);
  }

  .crafting-collection-choice {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
    min-width: 0;
  }

  /* Each trigger reads as a field: its glyph or swatch and name lead, and the chevron ends the
     row. The repeated class outranks the button's own centring, as other full-width triggers do. */
  .crafting-collection-choice
    :global(.fabricate-button.fabricate-button.fabricate-button.crafting-collection-trigger) {
    justify-content: flex-start;
  }

  .crafting-collection-choice :global(.crafting-collection-trigger > .fa-chevron-down),
  .crafting-collection-choice :global(.crafting-collection-trigger > .fa-chevron-up) {
    margin-inline-start: auto;
  }

  .crafting-collection-choice :global(.crafting-collection-colour-trigger > .fa-square) {
    color: var(--crafting-collection-tint);
  }

  .crafting-collection-gap {
    flex: 1 1 auto;
  }
</style>
