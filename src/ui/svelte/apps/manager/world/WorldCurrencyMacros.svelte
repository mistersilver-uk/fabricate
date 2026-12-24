<!-- Svelte 5 runes mode -->
<!--
  The macro branch of World > Currency: a standing warning, then the four macro drop zones. It
  follows each linked macro's document only while the macro strategy shows.
-->
<script>
  import { untrack } from 'svelte';
  import Callout from '../../../components/Callout.svelte';
  import Field from '../../../components/Field.svelte';
  import IconButton from '../../../components/IconButton.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { dragDrop } from '../../../actions/dragDrop.js';
  import { resolveDropData } from '../../../util/dropUtils.js';
  import { watchMacroDoc } from '../../../../model/macroReference.js';

  let {
    currencyMacros = { canAfford: '', increment: '', decrement: '', balance: '' },
    onSetCurrencyMacro = async () => {},
    onClearCurrencyMacro = async () => {},
  } = $props();

  const CURRENCY_MACRO_FIELDS = [
    {
      key: 'canAfford',
      labelKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroCanAfford',
      labelFallback: 'Can afford macro',
      hintKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroCanAffordHint',
      hintFallback:
        'Runs to gate the craft; return true (or { canAfford: true }) when the actor can pay. It must not change anything.',
    },
    {
      key: 'increment',
      labelKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroIncrement',
      labelFallback: 'Increment macro',
      hintKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroIncrementHint',
      hintFallback:
        'Runs whenever coin goes back to an actor: a cancelled craft, a companion credit, or a pooled take that could not be completed. Return true once the coins are added.',
    },
    {
      key: 'decrement',
      labelKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroDecrement',
      labelFallback: 'Decrement macro',
      hintKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroDecrementHint',
      hintFallback: 'Runs after a successful craft to spend the currency cost.',
    },
    // The fourth key, and the only one that asks rather than acts. It is what lets a
    // macro world answer a companion's pooled holdings question at all; without it Fabricate can
    // spend a macro world's coins but cannot see them, and every holdings read answers "cannot
    // see" rather than a number. Optional, on the increment precedent — a world that never
    // authors it loses the read and keeps every craft-time behaviour.
    {
      key: 'balance',
      labelKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroBalance',
      labelFallback: 'Balance macro',
      hintKey: 'FABRICATE.Admin.Manager.CurrencyUnits.MacroBalanceHint',
      hintFallback:
        'Optional. Returns how much the actor holds, as a number of the smallest coin on the ladder; anything else reads as "unknown". It must not change anything.',
    },
  ];

  // Each configured macro UUID follows its Macro as a { name, img, missing } display.
  // The effect keys on the four trimmed uuids, and seeds only a field whose uuid is unchanged.
  let currencyMacroDocs = $state({});
  const macroKey = $derived(
    CURRENCY_MACRO_FIELDS.map((field) => String(currencyMacros?.[field.key] || '').trim()).join(
      '\n'
    )
  );

  function followCurrencyMacro(key, uuid) {
    return watchMacroDoc(uuid, (answer) => {
      // No `fromUuid` reads "unresolved" here, though the helper answers `missing: false`.
      const missing = answer.missing || typeof globalThis.fromUuid !== 'function';
      const name = missing || answer.name === uuid ? '' : answer.name;
      const doc = { uuid, name, img: missing ? '' : answer.img, missing };
      currencyMacroDocs = { ...untrack(() => currencyMacroDocs), [key]: doc };
    });
  }

  $effect(() => {
    const uuids = macroKey.split('\n');
    const prior = untrack(() => currencyMacroDocs);
    const next = {};
    CURRENCY_MACRO_FIELDS.forEach((field, index) => {
      const uuid = uuids[index];
      if (!uuid) return;
      const empty = { uuid, name: '', img: '', missing: false };
      next[field.key] = prior[field.key]?.uuid === uuid ? prior[field.key] : empty;
    });
    currencyMacroDocs = next;
    const stops = Object.keys(next).map((key) => followCurrencyMacro(key, next[key].uuid));
    return () => stops.forEach((stop) => stop());
  });

  function currencyMacroDisplay(key) {
    return currencyMacroDocs[key] || null;
  }

  // Each empty macro drop zone needs a field-specific accessible name; otherwise the zones
  // (canAfford/increment/decrement/balance) expose an identical "Drag a macro here to link it."
  // label and are indistinguishable to assistive tech. Compose the visible field label with the
  // drop hint.
  function currencyMacroDropZoneLabel(field) {
    const fieldLabel = localizeOr(field.labelKey, field.labelFallback);
    const composed = localize('FABRICATE.Admin.Manager.CurrencyUnits.MacroDropZoneLabel', {
      field: fieldLabel,
    });
    if (composed && composed !== 'FABRICATE.Admin.Manager.CurrencyUnits.MacroDropZoneLabel') {
      return composed;
    }
    return `${fieldLabel}: ${localizeOr('FABRICATE.Admin.Manager.CurrencyUnits.MacroDropHint', 'Drag a macro here to link it.')}`;
  }

  async function handleCurrencyMacroDrop(key, data) {
    const { uuid, type } = resolveDropData(data);
    if (type !== 'Macro' || !uuid) return;
    await onSetCurrencyMacro(key, uuid);
  }
</script>

<Callout
  tone="warning"
  title={localizeOr(
    'FABRICATE.Admin.Manager.CurrencyUnits.MacroReplayWarningTitle',
    'The Increment macro may run twice'
  )}
  text={localizeOr(
    'FABRICATE.Admin.Manager.CurrencyUnits.MacroReplayWarning',
    "If the macro stops with an error while a companion module is paying a character, Fabricate can't tell whether the coins arrived. It may run the macro once more, and the character could get the same coins twice. To avoid that, make adding the coins the last thing the macro does."
  )}
  data-world-currency-macro-warning
/>
<div class="manager-currency-macro-zones manager-currency-macro-row" data-world-currency-macros>
  {#each CURRENCY_MACRO_FIELDS as field (field.key)}
    {@const macroDoc = currencyMacroDisplay(field.key)}
    <Field as="div" class="manager-currency-macro-field">
      <span>{localizeOr(field.labelKey, field.labelFallback)}</span>
      {#if macroDoc}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <div
          class="manager-environment-scene-linked"
          data-world-currency-macro={field.key}
          role="group"
          aria-label={localizeOr(field.labelKey, field.labelFallback)}
          title={localizeOr(
            'FABRICATE.Admin.Manager.CurrencyUnits.MacroReplaceHint',
            'Drop a macro to replace it, or right-click to unlink.'
          )}
          use:dragDrop={{
            onDrop: (data) => handleCurrencyMacroDrop(field.key, data),
            activeClass: 'is-drop-active',
          }}
          oncontextmenu={(event) => {
            event.preventDefault();
            onClearCurrencyMacro(field.key);
          }}
          onmousedown={(event) => {
            if (event.button === 2) {
              event.preventDefault();
              onClearCurrencyMacro(field.key);
            }
          }}
        >
          {#if macroDoc.missing}
            <span class="manager-environment-scene-thumb is-placeholder" aria-hidden="true"
              ><i class="fas fa-triangle-exclamation"></i></span
            >
            <span
              class="manager-environment-scene-name manager-muted"
              data-world-currency-macro-missing
              >{localizeOr(
                'FABRICATE.Admin.Manager.CurrencyUnits.MacroMissing',
                'Macro unresolved'
              )}</span
            >
          {:else}
            {#if macroDoc.img}
              <img class="manager-environment-scene-thumb" src={macroDoc.img} alt="" />
            {:else}
              <span class="manager-environment-scene-thumb is-placeholder" aria-hidden="true"
                ><i class="fas fa-scroll"></i></span
              >
            {/if}
            <span class="manager-environment-scene-name">{macroDoc.name || macroDoc.uuid}</span>
          {/if}
          <IconButton
            role="danger"
            ariaLabel={localizeOr(
              'FABRICATE.Admin.Manager.CurrencyUnits.MacroUnlink',
              'Unlink macro'
            )}
            onclick={(event) => {
              event.stopPropagation();
              onClearCurrencyMacro(field.key);
            }}
            icon="fas fa-link-slash"
          />
        </div>
      {:else}
        <div
          class="manager-component-source-drop-zone manager-currency-macro-drop-zone"
          data-world-currency-macro-dropzone={field.key}
          role="group"
          aria-label={currencyMacroDropZoneLabel(field)}
          use:dragDrop={{
            onDrop: (data) => handleCurrencyMacroDrop(field.key, data),
            activeClass: 'is-drop-active',
          }}
        >
          <i class="fas fa-scroll" aria-hidden="true"></i>
          <span
            >{localizeOr(
              'FABRICATE.Admin.Manager.CurrencyUnits.MacroDropHint',
              'Drag a macro here to link it.'
            )}</span
          >
        </div>
      {/if}
      <small>{localizeOr(field.hintKey, field.hintFallback)}</small>
    </Field>
  {/each}
</div>
