<!-- ratchet-exempt(design-system): a composition of the Button member and the check-mode copy, reused by the gathering task editor's Results tab rather than offered as a vocabulary member -->
<!-- Svelte 5 runes mode -->
<!--
  WHAT THIS MODE DOES — the roll section's opening callout, and every gathering section's: a dice
  glyph, the mode's name, one paragraph on what it does with a roll, and a facts row. MODE-AWARE for every mode the product
  renders, from the pure `checkModeCallout.js`, which is proven exhaustive.

  Not the shared `Callout`, and what still separates the two is the FACT ROW; nor the shared
  `InfoStrip`, whose facts are mono figures under a kicker where these are words under a title,
  and a paragraph plus a fact list under one title is two shapes wearing one name.

  Props: activity / mode / alchemyCheckMode; outcomeCount, for the `{count} tiers` fact;
  `onOpenMode`, when set, draws a "Resolution mode" button that opens where the mode is chosen,
  named for that target.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { interpolate } from './checksCopy.js';
  import { describeCheckMode } from './checkModeCallout.js';

  let {
    activity = '',
    mode = '',
    alchemyCheckMode = '',
    outcomeCount = 0,
    checkOn = true,
    onOpenMode = null,
  } = $props();

  function text(entry) {
    const translated = localize(entry.key);
    return translated && translated !== entry.key ? translated : entry.fallback;
  }

  const described = $derived(
    describeCheckMode({ activity, mode, alchemyCheckMode, outcomeCount, checkOn })
  );
</script>

{#if described}
  <section class="manager-checks-mode-callout" data-checks-mode-callout={described.key}>
    <span class="manager-checks-mode-callout-icon">
      <i class={described.icon} aria-hidden="true"></i>
    </span>
    <div class="manager-checks-mode-callout-body">
      <h3 class="manager-checks-mode-callout-title" data-checks-mode-callout-title>
        {text(described.title)}
      </h3>
      <p class="manager-checks-mode-callout-lead">{text(described.body)}</p>
      <ul class="manager-checks-mode-callout-facts">
        {#each described.facts as entry (entry.id)}
          <li class="manager-checks-mode-callout-fact" data-checks-mode-fact={entry.id}>
            <i class={entry.icon} aria-hidden="true"></i>
            <span>{text(entry.label)}</span>
            <b>{interpolate(text(entry.value), entry.data)}</b>
          </li>
        {/each}
      </ul>
    </div>
    {#if onOpenMode}
      <Button
        class="manager-checks-mode-callout-action"
        ariaLabel={localizeOr('FABRICATE.Admin.Manager.Checks.Mode.OpenResolutionModeLabel')}
        data-checks-mode-open
        onclick={onOpenMode}
      >
        <span>{localizeOr('FABRICATE.Admin.Manager.Checks.Mode.OpenResolutionMode')}</span>
        <i class="fas fa-arrow-right" aria-hidden="true"></i>
      </Button>
    {/if}
  </section>
{/if}
