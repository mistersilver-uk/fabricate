<!-- Svelte 5 runes mode -->
<!--
  "What players see" for one recipe line: the description a player reads once the line is
  something they can open (None, the component's own text, which is the default, or text written for this recipe) and
  whether they may open its Item sheet. It edits a copy, which `onDone` hands back whole and
  `onCancel` drops, so nothing reaches the recipe draft before Done.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `subject` | `{ name, sourceText, sheetUuid }` | required | the line's component or Tool: its name, the description Component mode shows and the Item its sheet opens |
  | `recipeName` | string | `''` | the subtitle's second half |
  | `disclosure` | disclosure \| `null` | `null` | the line's draft disclosure; its hidden fields pass through untouched |
  | `hidden` | boolean | `false` | the line is a result hidden until crafted, so its description is read once crafted |
  | `findObservers(uuid)` | async function | the manager service | the names of the players holding Observer access to that Item |

  Callbacks:
  - `onDone(disclosure)` — the next disclosure. `onCancel()` — close with nothing written.

  Invariants:
  - Yours with no text leaves Done `unavailable`, never `disabled`, described by "Write a description
    first.", which the footer status says too.
  - The Item sheet note is worded once the Item resolves, by `findObservers`, which skips GMs and
    banned users; it says when nobody qualifies.
-->
<script>
  import { untrack } from 'svelte';

  import { findObserverHolders } from '../../../../managerObserverServices.js';
  import Button from '../../../components/Button.svelte';
  import Field from '../../../components/Field.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Modal from '../../../components/Modal.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import ToggleCard from '../../../components/ToggleCard.svelte';
  import Well from '../../../components/Well.svelte';
  import { formatList } from '../../../util/foundryLocalize.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { descriptionMode, trimmedDisclosure } from './disclosureRows.js';

  let {
    subject,
    recipeName = '',
    disclosure = null,
    hidden = false,
    findObservers = findObserverHolders,
    onDone = () => {},
    onCancel = () => {},
  } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Recipe.Disclosure';
  const t = (suffix, fallback, data) => localizeOr(`${KEY}.${suffix}`, fallback, data);

  let mode = $state(untrack(() => descriptionMode(disclosure)));
  let ownText = $state(untrack(() => disclosure?.text ?? ''));
  let sheet = $state(untrack(() => disclosure?.openSheet === true));
  // `null` while the Item is being resolved, then the names of the players who may open it.
  let holders = $state(null);

  $effect(() => {
    const uuid = subject?.sheetUuid ?? '';
    let live = true;
    holders = null;
    Promise.resolve()
      .then(() => findObservers(uuid))
      .then((names) => live && (holders = Array.isArray(names) ? names : []))
      .catch(() => live && (holders = []));
    return () => {
      live = false;
    };
  });

  const name = $derived(subject?.name || localizeOr('FABRICATE.Labels.HiddenItem', 'Unknown item'));
  const source = $derived(String(subject?.sourceText ?? '').trim());
  const heading = $derived(
    hidden
      ? t('DescriptionOnceCrafted', 'Description once crafted')
      : t('Description', 'Description')
  );
  const observerState = $derived(
    holders === null ? 'checking' : holders.length === 0 ? 'none' : 'some'
  );
  const unwritten = $derived(mode === 'own' && ownText.trim() === '');
  const message = $derived(t('WriteFirst', 'Write a description first.'));
  const modes = $derived([
    { value: 'none', label: t('ModeNone', 'None') },
    { value: 'component', label: t('ModeComponent', 'Component') },
    { value: 'own', label: t('ModeOwn', 'Yours') },
  ]);

  const sheetSub = $derived.by(() => {
    if (holders === null) return t('SheetChecking', 'Checking who has Observer access…');
    if (holders.length === 0) {
      return t(
        'SheetNobody',
        'Nobody has Observer access to this item yet, so no player can open it.'
      );
    }
    const names = formatList(holders);
    const many = holders.length > 1;
    if (hidden) {
      return many
        ? t(
            'SheetManyHidden',
            '{names} have Observer access and can open it once it’s discovered.',
            { names }
          )
        : t('SheetOneHidden', '{names} has Observer access and can open it once it’s discovered.', {
            names,
          });
    }
    return many
      ? t('SheetMany', '{names} have Observer access and can open it.', { names })
      : t('SheetOne', '{names} has Observer access and can open it.', { names });
  });

  function done() {
    if (unwritten) return;
    const { description: _d, text: _t, openSheet: _o, ...kept } = disclosure ?? {};
    const next = {
      ...kept,
      description: mode,
      ...(mode === 'own' && { text: ownText }),
      ...(sheet && { openSheet: true }),
    };
    onDone(trimmedDisclosure(next));
  }
</script>

{#snippet statusLine()}
  {#if unwritten}<span data-recipe-disclosure-status>{message}</span>{/if}
{/snippet}

<Modal
  open
  trapFocus
  scrim="dim"
  closeOnOutsideClick={false}
  title={t('Title', 'What players see')}
  subtitle={recipeName ? t('Subtitle', '{name} · {recipe}', { name, recipe: recipeName }) : name}
  closeLabel={t('Close', 'Close')}
  footerStatus={statusLine}
  initialFocusSelector="[data-recipe-disclosure-modes] input:checked"
  dialogProps={{
    'data-recipe-disclosure-dialog': '',
    'data-observer-state': observerState,
    'data-description-heading': hidden ? 'once-crafted' : 'now',
  }}
  onClose={onCancel}
>
  {#snippet body()}
    <div class="manager-disclosure-body">
      <div class="manager-disclosure-head">
        <Kicker>{heading}</Kicker>
        <SegmentedControl
          density="inline"
          ariaLabel={t('Source', 'Description source')}
          options={modes}
          value={mode}
          onChange={(next) => (mode = next)}
          data-recipe-disclosure-modes=""
        />
      </div>
      {#if mode === 'own'}
        <Field as="div" face="sans">
          <textarea
            class="manager-disclosure-text"
            rows="4"
            aria-label={t('OwnLabel', 'Your description')}
            placeholder={t(
              'OwnPlaceholder',
              'Players read this in place of the component’s description'
            )}
            data-recipe-disclosure-text
            value={ownText}
            oninput={(event) => (ownText = event.currentTarget.value)}></textarea>
        </Field>
      {:else if mode === 'component'}
        <Well
          class="manager-disclosure-source"
          role="region"
          tabindex="0"
          aria-label={heading}
          data-recipe-disclosure-source
        >
          <p class="manager-disclosure-copy">
            {source || t('NoSourceText', 'This component has no description.')}
          </p>
        </Well>
      {:else}
        <Well class="manager-disclosure-source" data-recipe-disclosure-none>
          <p class="manager-disclosure-copy">
            {t('NoneNote', 'Players see the picture and name, with no description.')}
          </p>
        </Well>
      {/if}
      <ToggleCard
        variant="manager-recipe-status-card"
        icon=""
        title={t('SheetTitle', 'Let players open the item sheet')}
        sub={sheetSub}
        on={sheet}
        section="disclosure-sheet"
        onToggle={(next) => (sheet = next)}
      />
    </div>
  {/snippet}
  {#snippet footer()}
    <Button data-recipe-disclosure-cancel onclick={onCancel}>{t('Cancel', 'Cancel')}</Button>
    <Button
      role="primary"
      unavailable={unwritten}
      description={unwritten ? message : ''}
      data-recipe-disclosure-done
      onclick={done}>{t('Done', 'Done')}</Button
    >
  {/snippet}
</Modal>

<style>
  .manager-disclosure-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
  }

  .manager-disclosure-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .manager-disclosure-text {
    width: 100%;
    min-height: 92px;
    resize: vertical;
  }

  /* The source is a fixed 92px well that scrolls, so a long component text never grows the dialog. */
  .manager-disclosure-body :global(.manager-disclosure-source) {
    display: block;
    box-sizing: border-box;
    height: 92px;
    overflow-y: auto;
  }

  .manager-disclosure-body :global(.manager-disclosure-copy) {
    margin: 0;
    white-space: pre-wrap;
    color: var(--fab-text-muted);
    font-size: 12px;
    line-height: 1.5;
  }
</style>
