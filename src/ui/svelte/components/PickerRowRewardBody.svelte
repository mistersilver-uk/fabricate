<!-- Svelte 5 runes mode -->
<!--
  What a reward row says beneath itself: a named currency result's naming body, "Call it" and
  "Why they get it" over a closing line stating what the player sees, a hidden component result's
  body, "Call it" and "Describe it" over the line stating what the player sees until it is made, or
  a knowledge result's one help line. A part of `PickerRow`, drawn only on a result surface's rows.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `kind` | `'currency'` \| `'hidden'` \| `'knowledge'` | `'currency'` | Any other kind draws nothing. |
  | `label` / `reason` | strings | `''` | The currency result's stored `label` and `reason`, or the hidden result's stand-in name and hint, drawn as stored, untrimmed. |
  | `unitName` | string | `''` | The named unit, which the closing line falls back to; a hidden body falls back to "Unknown item" instead. |
  | `disabled` | boolean | `false` | Both fields off. |
  | `hintId` | element id | `''` | The knowledge help line's id, which the row's name field is described by. |
  | `offHint` | string | `''` | Drawn in place of the knowledge help line, saying why the row is read-only. |

  Callbacks:
  - `onChange(patch)` — `{ label }` or `{ reason }` as typed; a blank one removes its key upstream.
    A hidden body's patches are the same two keys, which its caller maps onto `hiddenName` and `hiddenHint`.

  Invariants:
  - Both fields are optional, so a currency row is complete without them, and both are described by
    the closing line. Pinned by `tests/components/picker-row-reward-mounted.test.js`.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import Field from './Field.svelte';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  let {
    kind = 'currency',
    label = '',
    reason = '',
    unitName = '',
    disabled = false,
    hintId = '',
    offHint = '',
    onChange = () => {},
  } = $props();

  const closingId = $props.id();

  // Each naming kind's words: the key stem, its English and the placeholder its first field shows.
  const WORDS = {
    currency: {
      reason: ['RewardReason', 'Why they get it'],
      sees: ['RewardPlayerSees', 'The player sees: {text}'],
      none: ['RewardNoDescription', 'No description — the player just sees {unit}.'],
    },
    hidden: {
      reason: ['Disclosure.HiddenHint', 'Describe it'],
      sees: ['Disclosure.HiddenPlayerSees', 'Until it’s crafted, the player sees: {text}'],
      none: [
        'Disclosure.HiddenNoDescription',
        'No description — until it’s crafted, the player just sees {unit}.',
      ],
    },
  };
  const hidden = $derived(kind === 'hidden');
  const words = $derived(WORDS[hidden ? 'hidden' : 'currency']);
  const word = (pair, data) =>
    localizeOr(`FABRICATE.Admin.Manager.Recipe.${pair[0]}`, pair[1], data);
  const stand = $derived(
    hidden ? localizeOr('FABRICATE.Labels.UnknownItem', 'Unknown item') : unitName
  );

  const named = $derived(String(label || '').trim());
  const why = $derived(String(reason || '').trim());
  const closing = $derived(
    named || why
      ? word(words.sees, { text: [named || stand, why].filter(Boolean).join(' · ') })
      : word(words.none, { unit: stand })
  );
</script>

{#if kind === 'currency' || kind === 'hidden'}
  <div
    class="manager-recipe-reward-body"
    data-recipe-reward-body
    data-recipe-hidden-body={hidden ? '' : undefined}
  >
    <div class="manager-recipe-reward-fields">
      <Field as="label" class="manager-recipe-reward-label">
        <span>{localizeOr('FABRICATE.Admin.Manager.Recipe.RewardLabel', 'Call it')}</span>
        <input
          type="text"
          data-recipe-reward-label
          value={label || ''}
          placeholder={stand}
          aria-describedby={closingId}
          {disabled}
          oninput={(event) => onChange({ label: event.currentTarget.value })}
        />
      </Field>
      <Field as="label" class="manager-recipe-reward-reason">
        <span>{word(words.reason)}</span>
        <input
          type="text"
          data-recipe-reward-reason
          value={reason || ''}
          placeholder={hidden
            ? localizeOr(
                'FABRICATE.Admin.Manager.Recipe.Disclosure.HiddenHintPlaceholder',
                'What players read until they craft it'
              )
            : undefined}
          aria-describedby={closingId}
          {disabled}
          oninput={(event) => onChange({ reason: event.currentTarget.value })}
        />
      </Field>
    </div>
    <p
      class="manager-muted manager-recipe-reward-closing"
      id={closingId}
      data-recipe-reward-closing
    >
      {closing}
    </p>
  </div>
{:else if kind === 'knowledge'}
  <p
    class="manager-muted manager-recipe-reward-hint"
    id={hintId || undefined}
    data-recipe-knowledge-hint={offHint ? 'learning-off' : ''}
  >
    {offHint ||
      localizeOr(
        'FABRICATE.Admin.Manager.Recipe.KnowledgeResultHint',
        'Crafting this teaches the recipe. Players see its name in the results only if they can already see that recipe; otherwise they see “Unknown recipe”.'
      )}
  </p>
{/if}
