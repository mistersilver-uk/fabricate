<!-- Svelte 5 runes mode -->
<!--
  GatheringTaskRow draws one task of the center column as a selectable ListRow;
  selecting it drives the right-column inspector, which holds the detail and the Attempt. The 56px
  thumb leads, each blocking issue is a list-density `Chip`, the economy is meta, the description is the
  row's content and the aside is the bottom strip: d100's success ChanceBar, or a Simple task's check,
  "Pass / fail" or "No roll", which claims no chance. A blocked row stays enabled, because it opens
  the inspector that explains it, and its name says it is blocked.
-->
<script>
  import { DEFAULT_GATHERING_TASK_IMG } from '../../../../gatheringImageDefaults.js';
  import { localize } from '../../util/foundryBridge.js';
  import { descriptionOrDefault, toPercent } from '../../util/gatheringFormat.js';
  import { calloutFor } from './gatheringBlockedReasons.js';
  import { statusChipTone } from '../../util/statusChipTone.js';
  import ChanceBar from './ChanceBar.svelte';
  import Chip from '../../components/Chip.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import ListRow from '../../components/ListRow.svelte';

  let { task = null, selected = false, onSelect = null } = $props();

  const id = $derived(String(task?.id ?? ''));
  const name = $derived(String(task?.name ?? task?.label ?? ''));
  const description = $derived(String(task?.description ?? ''));
  // Always show a description line; fall back to a sensible placeholder when the
  // task carries none, so the underneath section stays present and aligned.
  const hasDescription = $derived(description !== '');
  const descriptionText = $derived(
    descriptionOrDefault(description, 'FABRICATE.App.Gathering.Detail.NoTaskDescription', localize)
  );
  const img = $derived(String(task?.img ?? ''));
  const attemptable = $derived(task?.attemptable === true);
  const blocked = $derived(!attemptable);
  const blockedReasons = $derived(Array.isArray(task?.blockedReasons) ? task.blockedReasons : []);
  // Until the world upgrade no other reason can be acted on, so Pending is the row's one chip.
  const chipReasons = $derived(
    blockedReasons.some((reason) => reason?.code === 'GATHERING_NOT_UPGRADED')
      ? blockedReasons.filter((reason) => reason?.code === 'GATHERING_NOT_UPGRADED')
      : blockedReasons
  );
  const successChance = $derived(task?.successChance ?? null);
  // Only a Simple task carries `check`; a d100 strip keeps its chance and the other modes draw none.
  const check = $derived(successChance == null && task?.check ? task.check : null);
  const checkValue = $derived(
    check
      ? localize(
          check.rolls === true
            ? 'FABRICATE.App.Gathering.Detail.CheckPassFail'
            : 'FABRICATE.App.Gathering.Detail.CheckNoRoll'
        )
      : ''
  );

  // Economy badges: a node "current/max" count and/or a stamina cost, present
  // only when the system runs that mode and (for blind tasks) the count is not
  // redacted — the runtime nulls those fields when they must stay hidden.
  const richNodes = $derived(task?.rich?.nodes ?? null);
  const nodeCount = $derived(
    richNodes && richNodes.current != null && richNodes.max != null
      ? `${richNodes.current}/${richNodes.max}`
      : null
  );
  const staminaCost = $derived(task?.rich?.stamina?.cost ?? null);

  // Each blocking issue becomes a callout badge. Icon/tone/label come from
  // calloutFor in the shared gatheringBlockedReasons vocabulary. The linked-scene
  // gate is an environment-level restriction, surfaced once above the task list
  // by GatheringDetail — never as a per-task callout here, so it is skipped.
  const callouts = $derived.by(() => {
    // Function-local de-duplication scratch, discarded when the $derived.by returns.
    // It is never held in state, so reactivity does not apply.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const seen = new Set();
    const out = [];
    for (const reason of chipReasons) {
      const code = reason?.code;
      if (!code || code === 'SCENE_TOKEN_BLOCKED' || seen.has(code)) continue;
      seen.add(code);
      const callout = calloutFor(code, localize);
      if (!out.some(({ label }) => label === callout.label)) out.push(callout);
    }
    return out;
  });

  // The control's name is the visible name, then every state the row only draws:
  // the callouts, the chance, and the lock, whose generic sentence closes it.
  const accessibleName = $derived(
    [
      name,
      ...callouts.map((callout) => callout.label),
      successChance != null &&
        localize('FABRICATE.App.Gathering.Detail.SuccessChance', { x: toPercent(successChance) }),
      check && localize('FABRICATE.App.Gathering.Detail.CheckSummary', { value: checkValue }),
      blocked && localize('FABRICATE.App.Gathering.Detail.Blocked'),
    ]
      .filter(Boolean)
      .join(', ')
  );

  function select() {
    onSelect?.(id);
  }
</script>

{#snippet thumb()}
  <span class="gathering-task-thumb-wrap">
    <img
      class="gathering-task-thumb"
      class:is-fallback={!img}
      src={img || DEFAULT_GATHERING_TASK_IMG}
      alt=""
    />
    {#if blocked}
      <span class="gathering-task-lock-overlay" aria-hidden="true">
        <i class="fas fa-lock"></i>
      </span>
    {/if}
  </span>
{/snippet}

<!-- A neutral callout takes the opaque ground, so it clears 4.5:1 on a selected or hovered row; each chip truncates, with its full label as the title. -->
{#snippet badges()}
  <span class="gathering-task-callouts" data-gathering-callouts>
    {#each callouts as callout (callout.code)}
      <Chip
        density="list"
        tone={statusChipTone(callout.tone)}
        emphasis={callout.tone === 'neutral' ? 'solid' : ''}
        icon={`fas ${callout.icon}`}
        title={callout.label}
        truncate>{callout.label}</Chip
      >
    {/each}
  </span>
{/snippet}

{#snippet economy()}
  <span class="gathering-task-economy" data-gathering-economy>
    {#if nodeCount != null}
      <Chip
        density="list"
        tone="neutral"
        mono
        icon="fas fa-mountain"
        data-gathering-node-count
        title={localize('FABRICATE.App.Gathering.Detail.NodesRemaining')}>{nodeCount}</Chip
      >
    {/if}
    {#if staminaCost != null}
      <Chip
        density="list"
        tone="neutral"
        mono
        icon="fas fa-bolt"
        data-gathering-stamina-cost
        title={localize('FABRICATE.App.Gathering.Detail.StaminaCost')}>{staminaCost}</Chip
      >
    {/if}
  </span>
{/snippet}

{#snippet copy()}
  <span
    class="gathering-task-description"
    class:is-fallback={!hasDescription}
    data-gathering-task-description>{descriptionText}</span
  >
{/snippet}

<!-- The caption sits left of the track; the meter's own name already says it. -->
{#snippet chance()}
  <div class="gathering-task-chance" data-gathering-success>
    <span class="gathering-task-chance-caption" aria-hidden="true"
      ><Kicker as="span">{localize('FABRICATE.App.Gathering.Detail.SuccessChanceLabel')}</Kicker
      ></span
    >
    <ChanceBar value={successChance} scale="success" showCaption={false} />
  </div>
{/snippet}

<!-- The check strip keeps the chance strip's caption and height, its value where the percentage sits. -->
{#snippet checkStrip()}
  <div
    class="gathering-task-chance gathering-task-check"
    data-gathering-check
    data-gathering-check-rolls={check?.rolls === true ? 'true' : 'false'}
  >
    <span class="gathering-task-chance-caption" aria-hidden="true"
      ><Kicker as="span">{localize('FABRICATE.App.Gathering.Detail.CheckLabel')}</Kicker></span
    >
    <span class="gathering-task-check-value" aria-hidden="true" data-gathering-check-value
      >{checkValue}</span
    >
  </div>
{/snippet}

<ListRow
  {name}
  density="default"
  class={['gathering-task-row', { 'is-blocked': blocked, 'is-selected': selected }]}
  role="listitem"
  data-task-id={id}
  data-attemptable={attemptable ? 'true' : 'false'}
  data-blocked={blocked ? 'true' : 'false'}
  data-selected={selected ? 'true' : 'false'}
  {selected}
  onOpen={select}
  openProps={{ class: 'gathering-task-summary', 'aria-label': accessibleName }}
  leading={thumb}
  badges={callouts.length > 0 ? badges : undefined}
  meta={nodeCount != null || staminaCost != null ? economy : undefined}
  children={copy}
  aside={successChance != null ? chance : check ? checkStrip : undefined}
/>

<style>
  .gathering-task-callouts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
  }

  .gathering-task-thumb-wrap {
    position: relative;
    flex: 0 0 auto;
    width: 56px;
    height: 56px;
  }

  .gathering-task-thumb {
    display: block;
    width: 56px;
    height: 56px;
    border-radius: 9px;
    object-fit: cover;
    background: var(--fab-surface-raised);
  }

  .gathering-task-thumb.is-fallback {
    object-fit: contain;
    padding: var(--fab-space-2);
    box-sizing: border-box;
  }

  :global(.gathering-task-row.is-blocked) .gathering-task-thumb {
    filter: saturate(0.65) brightness(0.85);
  }

  .gathering-task-lock-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 9px;
    background: var(--fab-overlay-dark-48);
    color: var(--fab-overlay-light-96);
  }

  .gathering-task-lock-overlay i {
    font-size: 18px;
  }

  /* Economy badges (node count / stamina cost) under the task name. */
  .gathering-task-economy {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }

  .gathering-task-chance {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    column-gap: var(--fab-space-2);
  }

  .gathering-task-check-value {
    justify-self: end;
    font-size: 12px;
    font-weight: 600;
    color: var(--fab-text);
  }

  /* Clamped to two lines. The 1.5 line-height keeps the second line's descenders inside the clamp
     box, and the row's own padding supplies the whitespace below: a padding-bottom
     here makes Chromium paint a sliver of the clamped-away third line. */
  .gathering-task-description {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 12px;
    line-height: 1.5;
    white-space: normal;
    color: var(--fab-text-muted);
  }

  /* Placeholder shown when a task has no authored description. */
  .gathering-task-description.is-fallback {
    font-style: italic;
    opacity: 0.85;
  }
</style>
