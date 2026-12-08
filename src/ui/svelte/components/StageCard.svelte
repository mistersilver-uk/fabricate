<!-- Stage-relative inputs and outputs retain their actual, current or preview meaning. -->
<script>
  import Chip from './Chip.svelte';
  import Kicker from './Kicker.svelte';
  import ListRow from './ListRow.svelte';

  let {
    stage = {},
    index = 0,
    current = false,
    state = 'future',
    tag = null,
    facts = [],
    body = null,
    output = null,
    showHeading = true,
    showNumber = true,
    presentation = 'active',
    io = [],
    note = '',
  } = $props();

  const completed = $derived(
    ['succeeded', 'done'].includes(stage?.status) ||
      (stage?.status == null && (state === 'past' || state === 'done'))
  );
  const paused = $derived(state === 'paused');
</script>

{#snippet row(item)}
  {#if item.chip}
    <ListRow
      name={item.name ?? item.label ?? ''}
      art={item.img ?? item.art ?? ''}
      icon={item.icon ?? 'fas fa-box'}
      tint={item.tint ?? ''}
      quantity={item.quantityText ?? null}
      truncateName
    >
      {#snippet trailing()}
        <Chip density="list" tone={item.chip.tone} icon={item.chip.icon ?? ''}
          >{item.chip.label}</Chip
        >
      {/snippet}
    </ListRow>
  {:else}
    <ListRow
      name={item.name ?? item.label ?? ''}
      art={item.img ?? item.art ?? ''}
      icon={item.icon ?? 'fas fa-box'}
      tint={item.tint ?? ''}
      quantity={item.quantityText ?? null}
      truncateName
    />
  {/if}
{/snippet}

<article
  class="fab-stage-card"
  class:is-current={current}
  class:is-inactive={!current && presentation !== 'history'}
  class:is-history={presentation === 'history'}
  class:is-failed={state === 'failed'}
  data-stage-card={index}
  data-stage-state={state}
>
  {#if showHeading}<header class="fab-stage-card-heading">
      {#if showNumber}<span
          class="fab-stage-card-number"
          class:is-complete={completed}
          class:is-paused={paused}
        >
          {#if presentation === 'history' && state === 'failed'}<i
              class="fas fa-xmark"
              aria-hidden="true"
            ></i>
          {:else if presentation === 'history'}{index + 1}
          {:else if completed}<i class="fas fa-check" aria-hidden="true"></i>
          {:else if paused}<i class="fas fa-pause" aria-hidden="true"></i>
          {:else}{index + 1}{/if}
        </span>{/if}
      <span class="fab-stage-card-identity">
        <span class="fab-stage-card-name">{stage.name}</span>
        {#if stage.summary}<span class="fab-stage-card-summary">{stage.summary}</span>{/if}
      </span>
      {#if tag?.label}
        <Chip density="list" tone={tag.tone || (paused ? 'warning' : 'positive')}>{tag.label}</Chip>
      {/if}
    </header>{/if}

  {#if output}<div class="fab-stage-card-output">{@render output()}</div>{/if}
  {#if io.length > 0}
    <div class="fab-stage-card-io">
      {#each io as group (group.label)}
        <div class="fab-stage-card-io-group" data-stage-io={group.kind}>
          <Kicker>{group.label}</Kicker>
          {#if group.content}
            <div class="fab-stage-card-items">{@render group.content()}</div>
          {:else if (group.items ?? []).length > 0}
            <div
              class="fab-stage-card-items is-grid"
              class:is-stateful={group.items.some((item) => item.chip || item.alternatives)}
            >
              {#each group.items as item, index (item.id ?? index)}
                {#if item.alternatives?.length > 1}
                  <!-- An any-one-of group: its eyebrow over one row per alternative, each stating
                       whether it is held. -->
                  <div class="fab-stage-card-alternatives" data-stage-io-group={item.id}>
                    <Kicker>{item.groupCaption}</Kicker>
                    {#each item.alternatives as option, optionIndex (`${option.name}-${optionIndex}`)}
                      {@render row(option)}
                    {/each}
                  </div>
                {:else}
                  {@render row(item)}
                {/if}
              {/each}
            </div>
          {:else}<span class="fab-stage-card-summary">{group.emptyText}</span>{/if}
        </div>
      {/each}
    </div>
  {/if}
  {#if current && body}
    <div class="fab-stage-card-body">{@render body(stage)}</div>
  {:else if !current && facts.length > 0}
    <div class="fab-stage-card-facts">
      {#each facts as fact (fact.id || fact.label)}
        <div class="fab-stage-card-fact" data-stage-fact={fact.id}>
          {#if fact.icon}<i class={fact.icon} aria-hidden="true"></i>{/if}
          <span>{fact.label}</span>
          <span class="fab-stage-card-fact-value">{fact.value}</span>
        </div>
      {/each}
    </div>
  {/if}
  {#if note}<p class="fab-stage-card-note">{note}</p>{/if}
</article>

<style>
  /* One content inset and one region rhythm, owned by the card. The card owns the vertical
     inset and the gap between regions, so no region sits flush against the card's interior top
     or disagrees with its neighbours on left edge and width; a region owns only its horizontal
     inset, so a full-bleed separator still reaches both card edges. */
  .fab-stage-card {
    display: grid;
    overflow: hidden;
    align-content: start;
    gap: var(--fab-space-3);
    padding: var(--fab-space-3) 0;
    border: 1px solid var(--fab-border);
    border-radius: 9px;
    background: var(--fab-bg-2);
  }

  .fab-stage-card.is-inactive {
    border: 1px dashed var(--fab-border);
    background: transparent;
  }
  .fab-stage-card.is-failed {
    border-color: var(--fab-danger-border);
  }
  /* Each io group takes the full width and lays its items out as the four-column
     truncated-name image card the history sections use, so materials, results and tools
     read the same wherever they appear. Two groups side by side would give each
     four cards ~85px, which is not a card. */
  .fab-stage-card-io {
    display: grid;
    gap: var(--fab-space-3);
    padding: 0 var(--fab-space-3);
  }
  .fab-stage-card-io-group {
    display: grid;
    align-content: start;
    gap: var(--fab-space-1);
  }
  .fab-stage-card-output {
    padding: 0 var(--fab-space-3);
  }
  .fab-stage-card-items {
    display: grid;
    width: 100%;
    gap: var(--fab-space-1);
  }

  .fab-stage-card-items.is-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  /* A row that states whether it is held needs the room for its chip beside its name. */
  .fab-stage-card-items.is-grid.is-stateful {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .fab-stage-card-alternatives {
    display: grid;
    grid-column: 1 / -1;
    gap: var(--fab-space-1);
    min-width: 0;
  }
  .fab-stage-card-note {
    margin: 0;
    padding: 0 var(--fab-space-3);
    color: var(--fab-text-muted);
    font-size: 10.5px;
  }

  .fab-stage-card-heading {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    padding: 0 var(--fab-space-3);
  }

  .fab-stage-card-number {
    display: grid;
    width: 24px;
    height: 24px;
    flex: 0 0 24px;
    place-items: center;
    border-radius: 999px;
    background: var(--fab-accent);
    color: var(--fab-on-accent);
    font-family: var(--fab-font-mono);
    font-size: 11px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .fab-stage-card.is-inactive .fab-stage-card-number {
    background: var(--fab-surface-active);
    color: var(--fab-text-secondary);
  }

  .fab-stage-card-number.is-complete {
    background: var(--fab-success);
    color: var(--fab-on-accent);
  }
  .fab-stage-card.is-inactive .fab-stage-card-number.is-complete {
    background: var(--fab-success);
    color: var(--fab-on-accent);
  }

  .fab-stage-card-number.is-paused {
    background: var(--fab-warning-soft);
    color: var(--fab-warning-text);
  }

  .fab-stage-card-identity {
    display: grid;
    min-width: 0;
    flex: 1 1 auto;
    gap: 1px;
  }

  .fab-stage-card-name {
    color: var(--fab-text);
    font-size: 12px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .fab-stage-card-summary {
    color: var(--fab-text-muted);
    font-size: 10.5px;
    overflow-wrap: anywhere;
  }

  .fab-stage-card.is-inactive .fab-stage-card-name {
    color: var(--fab-text-muted);
  }

  .fab-stage-card-body,
  .fab-stage-card-facts {
    display: grid;
    gap: var(--fab-space-3);
    padding: 0 var(--fab-space-3);
  }

  /* The body and the facts occupy the SAME slot - a current stage renders the body, a browsed
     one renders the facts - so they take the same full-bleed separator. Without it the fact
     rows would sit one io-group gap below the last io group and read as another io group rather
     than as their own region. The separator belongs to a region that follows something,
     which `:not(:first-child)` states directly. */
  .fab-stage-card-body:not(:first-child),
  .fab-stage-card-facts:not(:first-child) {
    padding-top: var(--fab-space-3);
    border-top: 1px solid var(--fab-border);
  }

  .fab-stage-card-facts:not(:first-child) .fab-stage-card-fact:first-child {
    padding-top: 0;
    border-top: 0;
  }

  .fab-stage-card-fact {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-2);
    padding-top: var(--fab-space-1);
    border-top: 1px solid var(--fab-border);
    color: var(--fab-text-muted);
    font-size: 10.5px;
  }

  .fab-stage-card-fact-value {
    min-width: 0;
    flex: 1 1 auto;
    color: var(--fab-text-muted);
    font-family: var(--fab-font-mono);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    text-align: right;
    overflow-wrap: anywhere;
  }
</style>
