<!--
  A fieldset of option cards, the library's `<OptionCards>`: radios for one choice among a few
  options, or under `multiple` checkboxes for several up to a cap. Each card holds an optional
  chip, a title and badge, a description line, an example line and an optional `optionBody`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | string, or under `multiple` a string array | `''` | The chosen option's `value`, or each chosen one's. Not bindable: the caller owns it and moves it in `onChange`. A non-array under `multiple` chooses none. |
  | `multiple` | boolean | `false` | Only `true` draws `SelectionCheckbox` boxes in place of radios; `activation` does nothing under it. |
  | `max` | positive integer | none | Under `multiple`, the cap: once `value` names this many options, or more as given, every unchosen card is disabled and a chosen one stays enabled. Each entry is counted once and only where it names an option. Any other value sets no cap. |
  | `capReason` | string | `''` | Final display text joining the group description while the cap disables a card that has no reason of its own; a card's own `disabledOptions` reason is drawn on it instead. A card the cap disables is described by the note too. |
  | `countTemplate` | string | `''` | Under `multiple` with a cap, a visible note in the group description over `{picked}` and `{max}`, announced politely and whole when it changes; with no cap it draws nothing. An empty note stays in the accessibility tree, hidden from view. |
  | `groupName` | string | `''` | The radios' shared `name`, unique per rendered group; empty falls back to a name unique to the mount. |
  | `legend` | string | `''` | The fieldset's name, final display text, visually hidden unless `legendVisible` is `true`; required by contract. |
  | `hint` | string | `''` | Final display text drawn as a warning note under the legend, and the first of the group's descriptions; none when empty. |
  | `options` | `{ value, label, description?, example?, badge?, icon? }[]` | `[]` | One card per entry, keyed by a unique `value`; `label`, `description`, `example` and `badge.label` are final display text (`localizeOptions` resolves a keyed list). A label is required by contract, the rest are optional, and an option carries no disabled flag or reason: `disabledOptions` owns those. `example` is a third text line under the description. `badge` is `{ label, tone? }`, a chip beside the title whose `tone` is one of `BADGE_TONES` (any other draws `secondary`), and an empty or non-string `label` draws none. |
  | `disabled` | boolean | `false` | Disables the whole group, which dims every card and fires no `onChange`. |
  | `disabledOptions` | `{ value, reason }[]` | `[]` | Each entry disables the option it names and draws its already-localized `reason` beneath the description; `reason` is required by contract and an empty one draws nothing. An entry naming no option is ignored. One entry per value: the first non-empty reason wins, and a later empty one does not erase an earlier one. |
  | `validationTarget` | string | `''` | Written as `data-validation-target` on the card input a Validation row focuses: the roving tab stop, which is the chosen enabled card, else the first enabled one (under `multiple`, the first enabled); none when every card is off or the string is blank. It is a prop of its own, never the rest spread, which lands on the unfocusable fieldset. |
  | `layout` | `'row'` \| `'stacked'` | `'row'` | Chip beside the text, or chip over it. The caller states it (`stacked` on three or more tracks); it is never derived from `columns`, and a reflowed card keeps it. |
  | `density` | `'card'` \| `'compact'` | `'card'` | `'compact'` draws a shorter option row with less padding, for a group of single-word options; an icon, description, example, badge or reason is still drawn and makes its row taller. Any other value draws the card. |
  | `columns` | positive integer | `2` | Tracks per row; any other value draws `2`, so no string reaches the `style` attribute. The group reflows to one track when its `fabricate-option-host` (a card or panel that names itself, else the manager) is 620px wide or narrower. |
  | `activation` | `'automatic'` \| `'manual'` | `'automatic'` | `'automatic'` leaves every key to the platform, whose arrow keys check the radio they reach. `'manual'` holds the arrow keys, Home and End from the platform and moves focus among the enabled radios alone (left and right swapped under `direction: rtl`), and Enter clicks the focused radio once per press, never on a held key's repeat, so only Space, Enter or a press chooses. Any other value draws `'automatic'`. |

  Snippets:
  - `optionBody(option)` — read-only content beneath the card's head: at the text column in a row
    card that has a chip, at the card padding otherwise. The radio stays the card's only control.

  Callbacks:
  - `onChange(value)` — the chosen input's value string, or under `multiple` the new array, `value`
    with the pressed option appended or removed; required by contract, and never fired for a
    disabled option or group. When it returns, or throws, every input of this group is checked as
    `value` then says, so a change the caller declines leaves the previous choice checked.

  Rest spread:
  - `{...rest}` lands on the `<Field>` fieldset root, written after `class`, and carries the
    group's hooks, `data-radio-card-group` among them; `class` is appended to the root's own. A
    caller's `aria-describedby` is joined after the group's own note, never in place of it.

  Invariants:
  - Each radio is named by its option's title and described by its badge, description, example,
    reason and option body, whichever render, so the badge is announced once and never joins the
    name (`field-mounted.test.js`).
  - The face is the primitive's alone; the one caller rule naming its family is a margin, pinned
    by `searchable-popover-area-scope.test.js` and `option-cards-specimen-geometry.test.js`.
  - The chip is `Medallion` inside a wrapper that owns the disabled dim, because `Medallion`
    takes no rest props and no sheet rule names `.fab-medallion`. At rest it is `ink="neutral"`,
    and a chosen card's is `tone="accent"`.
  - A disabled option, or a disabled group, dims each part to .45 and never the card; the reason
    is never dimmed.
  - It declares no font floor: its root is also `Field`'s fieldset, whose (0,1,1) floor reaches
    every radio (`searchable-popover-area-scope.test.js`).
  - A capped checkbox is disabled, so it leaves the tab order and its reason is the group
    description's (`option-cards-multiple-mounted.test.js`).
-->
<script>
  import { fill } from '../../../utils/fillPlaceholders.js';
  import Chip from './Chip.svelte';
  import Field from './Field.svelte';
  import Medallion from './Medallion.svelte';
  import SelectionCheckbox from './SelectionCheckbox.svelte';
  import { roamRadios } from '../util/manualRadioRoam.js';

  // The Chip tones that clear 4.5:1 on the card's rest and chosen grounds in every palette.
  const BADGE_TONES = new Set(['positive', 'warning', 'info', 'danger', 'accent', 'secondary']);

  let {
    cardId = undefined,
    legend = '',
    legendVisible = false,
    hint = '',
    options = [],
    value = '',
    groupName = '',
    columns = 2,
    layout = 'row',
    density = 'card',
    disabled = false,
    disabledOptions = [],
    activation = 'automatic',
    multiple = false,
    max = undefined,
    capReason = '',
    countTemplate = '',
    optionDataAttr = '',
    optionBody = null,
    validationTarget = '',
    onChange = () => {},
    class: extraClass = '',
    // A caller's own description ids, joined after the group's note rather than replacing it.
    'aria-describedby': describedByCaller = undefined,
    ...rest
  } = $props();

  const uid = $props.id();
  const name = $derived(groupName || `fabricate-option-cards-${uid}`);
  const trackCount = $derived(Number.isInteger(columns) && columns > 0 ? columns : 2);
  const extraClasses = $derived(extraClass ? ` ${extraClass}` : '');
  const reasons = $derived(
    new Map([
      ...disabledOptions.filter((entry) => !entry.reason).map((entry) => [entry.value, '']),
      ...disabledOptions
        .filter((entry) => entry.reason)
        .toReversed()
        .map((entry) => [entry.value, entry.reason]),
    ])
  );

  const many = $derived(multiple === true);
  // `value` as given, which a press appends to or removes from, so an entry naming no option stays.
  const given = $derived(many && Array.isArray(value) ? value : []);
  // What the cap and `{picked}` count: each entry that names an option, once.
  const picks = $derived(
    [...new Set(given)].filter((pick) => options.some((option) => option.value === pick))
  );
  const cap = $derived(Number.isInteger(max) && max > 0 ? max : null);
  const capped = $derived(cap !== null && picks.length >= cap);
  const countNote = $derived(
    countTemplate && cap !== null ? fill(countTemplate, { picked: picks.length, max: cap }) : ''
  );
  const notes = $derived(many && Boolean(countTemplate || capReason));

  const isChosen = (option) => (many ? given.includes(option.value) : option.value === value);
  const isOff = (option) => disabled || reasons.has(option.value) || (capped && !isChosen(option));
  // Whether the cap is what disables a card: an unchosen one with no reason of its own.
  const capBites = $derived(
    capped && !disabled && options.some((option) => !isChosen(option) && !reasons.has(option.value))
  );
  const groupNote = $derived([countNote, capBites ? capReason : ''].filter(Boolean).join(' '));
  // The hint, then the note, join the group's description, and a caller's own ids are kept beside them.
  const groupDescribedBy = $derived(
    [hint ? `${uid}-hint` : '', notes ? `${uid}-count` : '', describedByCaller]
      .filter(Boolean)
      .join(' ') || undefined
  );
  const badgeOf = (option) =>
    typeof option.badge?.label === 'string' && option.badge.label.trim()
      ? {
          label: option.badge.label,
          tone: BADGE_TONES.has(option.badge.tone) ? option.badge.tone : 'secondary',
        }
      : null;
  // The card's input a Validation row focuses: the roving tab stop, which is the chosen enabled
  // card, else the first enabled one; a multiple group has no single stop, so the first enabled.
  const targetIndex = $derived.by(() => {
    const live = (option) => !isOff(option);
    const chosenAt = many ? -1 : options.findIndex((option) => isChosen(option) && live(option));
    return chosenAt >= 0 ? chosenAt : options.findIndex(live);
  });
  const describedBy = (index, parts) =>
    parts
      .filter(([, renders]) => renders)
      .map(([part]) => `${uid}-${index}-${part}`)
      .join(' ') || undefined;

  /** A manual group's keys roam its enabled radios; an automatic group keeps the native keys. */
  function roam(event) {
    if (activation !== 'manual') return;
    const radios = event.currentTarget.closest('fieldset').querySelectorAll('input[type="radio"]');
    roamRadios(
      event,
      [...radios].filter((node) => !node.matches(':disabled'))
    );
  }

  /** A checkbox's press: `value` with the option appended or removed, for the caller to accept. */
  function toggle(option, checked) {
    if (isOff(option)) return;
    const without = given.filter((pick) => pick !== option.value);
    onChange(checked ? [...without, option.value] : without);
  }

  function choose(option, event) {
    const radios = event.currentTarget.closest('fieldset').querySelectorAll('input[type="radio"]');
    try {
      if (!isOff(option)) onChange(event.currentTarget.value);
    } finally {
      for (const radio of radios) radio.checked = radio.value === value;
    }
  }
</script>

<Field
  as="fieldset"
  id={cardId}
  class={`fabricate-option-cards is-wide manager-resolution-mode-card manager-radio-card-group${legendVisible === true ? ' is-legend-visible' : ''}${layout === 'stacked' ? ' is-stacked' : ''}${density === 'compact' ? ' is-compact' : ''}${extraClasses}`}
  {disabled}
  aria-describedby={groupDescribedBy}
  {...rest}
>
  <legend class="manager-resolution-mode-legend">{legend}</legend>
  {#if hint}
    <p class="manager-resolution-mode-note" id={`${uid}-hint`} role="note">
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
      <span>{hint}</span>
    </p>
  {/if}
  {#if notes}
    <p
      class="manager-resolution-mode-count"
      id={`${uid}-count`}
      aria-live="polite"
      aria-atomic="true"
      data-radio-card-count
    >
      {groupNote}
    </p>
  {/if}
  <div
    class="manager-resolution-mode-options"
    style={`--manager-radio-card-columns: ${trackCount}`}
  >
    {#each options as option, index (option.value)}
      {@const chosen = isChosen(option)}
      {@const hasDesc = Boolean(option.description)}
      {@const hasExample = Boolean(option.example)}
      {@const badge = badgeOf(option)}
      {@const reason = reasons.get(option.value) || ''}
      {@const description = describedBy(index, [
        ['badge', Boolean(badge)],
        ['desc', hasDesc],
        ['example', hasExample],
        ['reason', Boolean(reason)],
        ['body', Boolean(optionBody)],
      ])}
      <label
        class="manager-resolution-option"
        class:is-active={chosen}
        class:is-disabled={isOff(option)}
        data-radio-card-option={option.value}
        {...{ [optionDataAttr]: optionDataAttr ? option.value : undefined }}
      >
        <span class="manager-resolution-option-head">
          {#if option.icon}
            <span class="manager-resolution-option-icon" data-tool-choice-icon aria-hidden="true"
              ><Medallion
                icon={option.icon}
                size={30}
                glyph={12}
                variant="glyph-chip"
                tone={chosen ? 'accent' : ''}
                ink={chosen ? '' : 'neutral'}
              /></span
            >
          {/if}
          <span class="manager-resolution-option-text">
            {#snippet title()}
              <span
                class="manager-resolution-option-name"
                id={`${uid}-${index}-title`}
                data-tool-choice-title>{option.label}</span
              >
            {/snippet}
            {#if badge}
              <span class="manager-resolution-option-line">
                {@render title()}
                <Chip
                  tone={badge.tone}
                  density="inspector"
                  class="manager-resolution-option-badge"
                  id={`${uid}-${index}-badge`}
                  data-radio-card-badge>{badge.label}</Chip
                >
              </span>
            {:else}
              {@render title()}
            {/if}
            {#if hasDesc}
              <span
                class="manager-resolution-option-desc"
                id={`${uid}-${index}-desc`}
                data-tool-choice-description>{option.description}</span
              >
            {/if}
            {#if hasExample}
              <span
                class="manager-resolution-option-example"
                id={`${uid}-${index}-example`}
                data-radio-card-example>{option.example}</span
              >
            {/if}
            {#if reason}
              <span
                class="manager-resolution-option-reason"
                id={`${uid}-${index}-reason`}
                data-radio-card-reason>{reason}</span
              >
            {/if}
          </span>
          {#if many}
            <span class="manager-resolution-option-check"
              ><SelectionCheckbox
                wrapper="contents"
                density="compact"
                checked={chosen}
                disabled={isOff(option)}
                {name}
                value={option.value}
                data-validation-target={validationTarget && index === targetIndex
                  ? validationTarget
                  : undefined}
                aria-labelledby={`${uid}-${index}-title`}
                aria-describedby={capped && !chosen && notes
                  ? [description, `${uid}-count`].filter(Boolean).join(' ')
                  : description}
                onChange={(checked) => toggle(option, checked)}
              /></span
            >
          {:else}
            <input
              type="radio"
              {name}
              value={option.value}
              data-validation-target={validationTarget && index === targetIndex
                ? validationTarget
                : undefined}
              checked={chosen}
              disabled={isOff(option)}
              aria-labelledby={`${uid}-${index}-title`}
              aria-describedby={description}
              onchange={(event) => choose(option, event)}
              onkeydown={roam}
            />
          {/if}
        </span>
        {#if optionBody}
          <div class="manager-resolution-option-body" id={`${uid}-${index}-body`}>
            {@render optionBody(option)}
          </div>
        {/if}
      </label>
    {/each}
  </div>
</Field>
