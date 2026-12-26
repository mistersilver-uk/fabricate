<!-- Svelte 5 runes mode -->
<!--
  GatheringTaskRequirements renders a task's "Requirements" section — the
  required-tool rows (with present/damaged/missing state) plus any remaining
  blocking reasons as text lines. It is the right-column task inspector's
  requirements card, rendered by GatheringTaskDetail. A task read by name that consumes items says
  what each attempt spends, ready or not; a Missing materials reason adds what is short, or
  nothing named for an opaque blind task, whose row carries no spend either.

  Tool-blocked and the environment-level scene gate are excluded from the text
  lines: tools have their own panel, and the scene gate is shown once above the
  task list by GatheringDetail. When a task has neither required tools nor any
  remaining blocking detail, a muted "No special requirements" line is shown so
  the always-visible right-column section never renders empty.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import { localize } from '../../util/foundryBridge.js';

  let { task = null } = $props();

  /** The tool tile's stand-in when a tool record carries no artwork of its own. */
  const DEFAULT_TOOL_IMG = 'icons/svg/item-bag.svg';
  const TOOL_STATE_TONES = { present: 'positive', damaged: 'warning', missing: 'danger' };

  const blocked = $derived(task?.attemptable !== true);
  const blockedReasons = $derived(Array.isArray(task?.blockedReasons) ? task.blockedReasons : []);
  const tools = $derived(Array.isArray(task?.tools) ? task.tools : []);
  const consumes = $derived(typeof task?.consumes === 'string' ? task.consumes : '');

  // A condition reason names its values by the GM's labels, or by id when it carries none.
  const namesOf = (labels, ids) => (Array.isArray(labels) ? labels : Array.isArray(ids) ? ids : []);

  // Remaining blocking reasons (not tools, which have their own panel, nor the
  // environment-level scene gate) rendered as text lines.
  function blockedLines(reason) {
    const data = reason?.data ?? null;
    if (reason?.code === 'CONDITIONS_BLOCKED' && data) {
      const lines = [];
      const timeOfDay = namesOf(data.requiredTimeOfDayLabels, data.requiredTimeOfDay);
      const weather = namesOf(data.requiredWeatherLabels, data.requiredWeather);
      if (timeOfDay.length > 0)
        lines.push(
          localize('FABRICATE.App.Gathering.Detail.RequiresTimeOfDay', {
            values: timeOfDay.join(', '),
          })
        );
      if (weather.length > 0)
        lines.push(
          localize('FABRICATE.App.Gathering.Detail.RequiresWeather', { values: weather.join(', ') })
        );
      if (lines.length > 0) return lines;
    }
    // An opaque blind task's reason carries no data, so what is short stays unnamed; when every
    // group is short, the spend line above already names them.
    if (reason?.code === 'CONSUMED_BLOCKED') {
      const named = typeof data?.items === 'string' && !(data.allShort === true && consumes);
      const items = named ? data.items : '';
      return [
        items
          ? localize('FABRICATE.App.Gathering.Detail.ConsumedShort', { items })
          : localize('FABRICATE.App.Gathering.Detail.ConsumedShortUnnamed'),
      ];
    }
    return [reason?.message || localize('FABRICATE.App.Gathering.Detail.Blocked')];
  }

  const detailLines = $derived(
    blockedReasons
      .filter((reason) => reason?.code !== 'TOOL_BLOCKED' && reason?.code !== 'SCENE_TOKEN_BLOCKED')
      .flatMap(blockedLines)
  );

  const isEmpty = $derived(tools.length === 0 && detailLines.length === 0 && !consumes);

  const requirementsHeading = $derived(
    localize(
      blocked
        ? 'FABRICATE.App.Gathering.Detail.RequirementsHeading'
        : 'FABRICATE.App.Gathering.Detail.RequirementsHeadingReady'
    )
  );

  function toolStateLabel(state) {
    return localize(`FABRICATE.App.Gathering.Detail.ToolState.${state}`);
  }
  // A group's row says which member an attempt would use: the chosen name, or none held.
  function toolHint(tool) {
    if (tool.blocked === true)
      return localize('FABRICATE.App.Gathering.Detail.ToolHint.unavailable');
    if (tool.anyOf !== true)
      return localize(`FABRICATE.App.Gathering.Detail.ToolHint.${tool.state}`);
    if (tool.state === 'missing' || !tool.chosenName)
      return localize('FABRICATE.App.Gathering.Detail.AnyOfToolHint.missing');
    const key =
      tool.state === 'damaged'
        ? 'FABRICATE.App.Gathering.Detail.AnyOfToolHint.damaged'
        : 'FABRICATE.App.Gathering.Detail.AnyOfToolHint.present';
    return localize(key, { name: tool.chosenName });
  }
</script>

<InspectorCard class="gathering-task-details" data-gathering-details="">
  <Kicker as="p">{requirementsHeading}</Kicker>

  {#if isEmpty}
    <EmptyState
      note
      hint={localize('FABRICATE.App.Gathering.Detail.NoRequirements')}
      data-gathering-no-requirements
    />
  {:else}
    <div class="gathering-task-details-grid">
      {#if tools.length > 0}
        <section class="gathering-task-tools" data-gathering-tools>
          <h4 class="gathering-task-subheading">
            <i class="fas fa-screwdriver-wrench" aria-hidden="true"></i>
            {localize('FABRICATE.App.Gathering.Detail.RequiredToolsHeading')}
          </h4>
          <ul class="gathering-task-tool-list">
            {#each tools as tool, index (tool.id ?? index)}
              <li>
                <ListRow
                  name={tool.name}
                  art={tool.img || DEFAULT_TOOL_IMG}
                  markSize={38}
                  bodyBasis="fill"
                  data-gathering-tool=""
                  data-tool-state={tool.state}
                  data-tool-any-of={tool.anyOf === true ? '' : undefined}
                >
                  {#snippet meta()}{toolHint(tool)}{/snippet}
                  {#snippet trailing()}
                    <Chip tone={TOOL_STATE_TONES[tool.state]}>{toolStateLabel(tool.state)}</Chip>
                  {/snippet}
                </ListRow>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>

    {#if consumes}
      <p class="gathering-task-spend" data-gathering-consumes>
        <i class="fas fa-basket-shopping" aria-hidden="true"></i>
        {localize('FABRICATE.App.Gathering.Detail.ConsumedSpend', { items: consumes })}
      </p>
    {/if}

    {#if detailLines.length > 0}
      <ul class="gathering-task-blocked" data-gathering-blocked>
        {#each detailLines as line, index (index)}
          <li><i class="fas fa-triangle-exclamation" aria-hidden="true"></i>{line}</li>
        {/each}
      </ul>
    {/if}
  {/if}
</InspectorCard>

<style>
  .gathering-task-details-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: var(--fab-space-3);
  }

  .gathering-task-subheading {
    margin: 0 0 var(--fab-space-chip);
    display: flex;
    align-items: center;
    gap: var(--fab-space-chip);
    font-size: 12px;
    font-weight: 600;
    color: var(--fab-text);
  }

  .gathering-task-tool-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
  }

  .gathering-task-spend {
    margin: 0;
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-1);
    font-size: 11px;
    color: var(--fab-text-muted);
  }

  .gathering-task-spend i {
    font-size: 10px;
  }

  .gathering-task-blocked {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2xs);
    font-size: 11px;
    color: var(--fab-warning-text);
  }

  .gathering-task-blocked li {
    display: flex;
    align-items: baseline;
    gap: var(--fab-space-1);
  }

  .gathering-task-blocked i {
    font-size: 10px;
  }
</style>
