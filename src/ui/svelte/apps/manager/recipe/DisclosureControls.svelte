<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of IconButton and the line's dialog, drawn only in the recipe editor's three tabs -->
<!--
  One recipe line's "what players see" controls, drawn in `PickerRow`'s `subjectControls` slot: the
  "What players see" button, which opens `DisclosureDialog.svelte` and reads lit while the line
  departs from the default, and, on a result, the eye that hides it until it is crafted. Both write the line's
  disclosure through `onChange`, which stages it in the recipe draft.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `subject` | `{ name, sourceText, sheetUuid }` \| `null` | `null` | the line's component or Tool; `null`, a row that names none, draws nothing |
  | `disclosure` | disclosure \| `null` | `null` | the line's draft disclosure |
  | `hideable` | boolean | `false` | a component result, which may be hidden until crafted |
  | `recipeName` | string | `''` | the dialog's subtitle |
  | `findObservers` | async function | the manager service | `DisclosureDialog`'s Observer lookup |

  Callbacks:
  - `onChange(disclosure)` — the line's next disclosure, `null` for the default.
-->
<script>
  import IconButton from '../../../components/IconButton.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import DisclosureDialog from './DisclosureDialog.svelte';
  import { descriptionMode, isSet, toggledHidden } from './disclosureRows.js';

  let {
    subject = null,
    disclosure = null,
    hideable = false,
    recipeName = '',
    findObservers = undefined,
    onChange = () => {},
  } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Recipe.Disclosure';
  const t = (suffix, fallback, data) => localizeOr(`${KEY}.${suffix}`, fallback, data);

  let open = $state(false);

  const name = $derived(
    subject?.name ||
      localizeOr(
        subject?.kind === 'tool'
          ? 'FABRICATE.Labels.UnknownTool'
          : 'FABRICATE.Labels.UnknownComponent',
        subject?.kind === 'tool' ? 'Unknown Tool' : 'Unknown Component'
      )
  );
  const hidden = $derived(hideable && disclosure?.hidden === true);
  const sheet = $derived(disclosure?.openSheet === true);

  // What the setting says, as the button's tooltip and description: the source, then the sheet where it opens.
  const WORDS = {
    own: ['TipOwn', 'Players read your description.'],
    component: ['TipComponent', 'Players read the component’s description.'],
    none: ['TipNone', 'Players see the picture and name, with no description.'],
  };
  const OPENS = {
    own: ['TipOwnSheet', 'Players read your description and can open the item sheet.'],
    component: [
      'TipComponentSheet',
      'Players read the component’s description and can open the item sheet.',
    ],
    none: [
      'TipNoneSheet',
      'Players see the picture and name, with no description, and can open the item sheet.',
    ],
  };
  const tip = $derived.by(() => {
    const source = descriptionMode(disclosure);
    const [suffix, fallback] = (sheet ? OPENS : WORDS)[source] ?? WORDS.none;
    return t(suffix, fallback);
  });
</script>

{#if subject}
  <span class="manager-recipe-subject-controls" data-recipe-subject-controls>
    {#if hideable}
      <IconButton
        size="26"
        icon={hidden ? 'fas fa-eye-slash' : 'fas fa-eye'}
        pressed={hidden}
        ariaLabel={t('HiddenLabel', '{name} hidden until crafted', { name })}
        tooltip={hidden
          ? t('HiddenTipOn', 'Hidden until crafted. Click to show it.')
          : t('HiddenTipOff', 'Players can see this. Click to hide it until crafted.')}
        data-recipe-disclosure-hide=""
        onclick={() => onChange(toggledHidden(disclosure))}
      />
    {/if}
    <IconButton
      size="26"
      icon="fas fa-align-left"
      class={isSet(disclosure) ? 'is-pressed' : ''}
      ariaLabel={t('SeeLabel', 'What players see for {name}', { name })}
      tooltip={tip}
      description={tip}
      data-recipe-disclosure-open=""
      onclick={() => (open = true)}
    />
  </span>
  {#if open}
    <DisclosureDialog
      {subject}
      {recipeName}
      {disclosure}
      {hidden}
      {...findObservers ? { findObservers } : {}}
      onDone={(next) => {
        open = false;
        onChange(next);
      }}
      onCancel={() => (open = false)}
    />
  {/if}
{/if}
