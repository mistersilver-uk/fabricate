<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's Outcomes for d100: each task's odds at its authored chances under the staged
  failure rule and the system's reward rule (`gatheringD100Odds.js`), then how the tasks' drop
  rules spread across chances.

  Props: `rule` (the staged `{ failureRule, failureBelow }`), `tasks` (the system's gathering
  tasks), `components` (its components, naming and picturing a drop rule by its component), `rules`
  (its gathering rules), `onOpenTasks`.

  Invariants:
  - The haul bar reads a task's average drops against the best task's; it is hidden from assistive
    technology because the Drops figure in the same row states that number.
-->
<script>
  import BandedBar from '../../../../components/BandedBar.svelte';
  import DataTable from '../../../../components/DataTable.svelte';
  import FillBar from '../../../../components/FillBar.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import { dropRateRampKey } from '../../../../util/dropRateTier.js';
  import { localizeOr } from '../../../../util/localizeOr.js';
  import { d100OddsByTask } from '../../../../../../systems/gatheringD100Odds.js';

  let { rule = null, tasks = [], components = [], rules = {}, onOpenTasks = () => {} } = $props();

  const PER_PAGE = 8;
  // The drop-rate ramp's bands, likeliest first, each `[least, most]` whole percent.
  const BANDS = [
    [100, 100],
    [70, 99],
    [35, 69],
    [15, 34],
    [5, 14],
    [1, 4],
  ];

  let page = $state(0);
  let announced = $state('');

  const percent = (fraction) => `${Math.round(fraction * 100)}%`;
  const ruleCount = (count) =>
    count === 1
      ? localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.RuleOne')
      : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.RuleMany', undefined, {
          count,
        });
  const componentOf = (row) => components.find((component) => component?.id === row?.componentId);
  const enabledRows = (task) => {
    const rows = task?.dropRows ?? task?.itemDrops;
    return (Array.isArray(rows) ? rows : []).filter((row) => row && row.enabled !== false);
  };

  const odds = $derived(
    d100OddsByTask(tasks, { system: { gatheringCraftingCheck: { d100: rule } }, rules })
  );
  const bestHaul = $derived(Math.max(0, ...odds.map((entry) => entry.drops)));
  const pages = $derived(Math.max(1, Math.ceil(odds.length / PER_PAGE)));
  const shownPage = $derived(Math.min(page, pages - 1));
  const tableRows = $derived(
    odds.slice(shownPage * PER_PAGE, (shownPage + 1) * PER_PAGE).map((entry) => {
      const rarest = entry.rarest?.row;
      return {
        id: entry.task.id,
        task: { label: entry.task.name || entry.task.id, art: entry.task.img || '' },
        haul: bestHaul > 0 ? (entry.drops / bestHaul) * 100 : 0,
        nothing: percent(entry.nothing),
        drops: entry.drops.toFixed(1),
        rarest: rarest
          ? {
              label: rarest.name || componentOf(rarest)?.name || rarest.componentId || rarest.id,
              art: rarest.img || componentOf(rarest)?.img || '',
            }
          : null,
        chance: entry.rarest ? percent(entry.rarest.chance) : '',
        data: { 'data-gathering-odds-task': entry.task.id },
      };
    })
  );
  const RANGE = 'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Range';
  const columns = [
    {
      key: 'task',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Task'),
      cell: 'identity',
      rowHeader: true,
    },
    {
      key: 'haul',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Haul'),
      hideBelow: 480,
    },
    {
      key: 'nothing',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Nothing'),
      cell: 'figure',
    },
    {
      key: 'drops',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Drops'),
      cell: 'figure',
    },
    {
      key: 'rarest',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Rarest'),
      cell: 'identity',
      hideBelow: 640,
    },
    {
      key: 'chance',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Chance'),
      cell: 'figure',
      hideBelow: 640,
    },
  ];

  function turnPage(next) {
    page = next;
    announced = localizeOr(RANGE, undefined, {
      first: next * PER_PAGE + 1,
      last: Math.min(odds.length, (next + 1) * PER_PAGE),
      total: odds.length,
    });
  }

  const authored = $derived(odds.flatMap((entry) => enabledRows(entry.task)));
  const spread = $derived(
    BANDS.map(([least, most]) => {
      const count = authored.filter((row) => {
        const rate = Math.floor(Number(row.dropRate));
        return rate >= least && rate <= most;
      }).length;
      const band =
        least === most
          ? `${least}%`
          : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Band', undefined, {
              least,
              most,
            });
      return {
        id: String(least),
        name: `${band} · ${count}`,
        percent: authored.length ? Math.round((count / authored.length) * 100) : 0,
        fill: dropRateRampKey(least),
      };
    })
  );
</script>

{#snippet cell(row, column)}
  {#if column.key === 'haul'}
    <FillBar value={row.haul} density="compact" aria-hidden="true" data-gathering-odds-haul="" />
  {/if}
{/snippet}

<div class="manager-checks-editor-stack" data-gathering-odds={odds.length}>
  <DataTable
    heading={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Heading')}
    count={odds.length}
    hint={localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Hint')}
    {columns}
    rows={tableRows}
    rowKey="id"
    {cell}
    page={shownPage}
    perPage={PER_PAGE}
    perPageOptions={[PER_PAGE]}
    onPageChange={turnPage}
    pagerDensity="compact"
    pagerShowPage
    paginationLabels={{ rangeTemplate: localizeOr(RANGE) }}
    empty={{
      icon: 'fas fa-seedling',
      title: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.EmptyTitle'),
      hint: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.EmptyHint'),
      action: {
        label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.OpenTasks'),
        icon: 'fas fa-arrow-right',
      },
    }}
    onEmptyAction={onOpenTasks}
  />
  <p class="visually-hidden" aria-live="polite" data-gathering-odds-range>{announced}</p>

  {#if authored.length > 0}
    <InspectorCard data-gathering-odds-spread={authored.length}>
      {#snippet title()}{localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.SpreadHeading'
        )}{/snippet}
      {#snippet note()}{localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.SpreadNote',
          undefined,
          { rules: ruleCount(authored.length) }
        )}{/snippet}
      <BandedBar rows={spread} />
    </InspectorCard>
  {/if}
</div>
