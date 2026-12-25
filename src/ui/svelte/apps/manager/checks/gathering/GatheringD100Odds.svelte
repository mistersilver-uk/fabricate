<!-- Svelte 5 runes mode -->
<!--
  Checks › Gathering's Outcomes for d100: each task's odds at its authored chances under the staged
  failure rule and the system's Rewards setting (`gatheringD100Odds.js`), then how the tasks' drop
  rules spread across the drop-rate ramp's bands.

  Props: `rule` (the staged `{ failureRule, failureBelow }`), `tasks` (the system's gathering
  tasks), `components` (its components, naming and picturing a drop rule by its component), `rules`
  (its gathering rules), `onOpenTasks`.

  Invariants:
  - The haul bar reads a task's average drops against the best task's. It is drawn here, not as
    DataTable's progress cell, because that cell prints its own label and percentage, which would
    misstate a bar read against another task; the bar is hidden from assistive technology and its
    cell states the reading in hidden text.
  - A task with no enabled drop rule draws a dash in Rarest and Its chance, named once per row.
  - A drop rule set to 0% sits in no band and is not counted in the spread.
-->
<script>
  import BandedBar from '../../../../components/BandedBar.svelte';
  import DataTable from '../../../../components/DataTable.svelte';
  import FillBar from '../../../../components/FillBar.svelte';
  import InspectorCard from '../../../../components/InspectorCard.svelte';
  import Medallion from '../../../../components/Medallion.svelte';
  import { dropRateRampKey } from '../../../../util/dropRateTier.js';
  import { localizeOr } from '../../../../util/localizeOr.js';
  import { d100OddsByTask } from '../../../../../../systems/gatheringD100Odds.js';
  import { clampDropRate } from '../../../../../../systems/gatheringRichStateInternals.js';

  let { rule = null, tasks = [], components = [], rules = {}, onOpenTasks = () => {} } = $props();

  const PER_PAGE = 8;
  // The drop-rate ramp's bands above 0%, likeliest first, each with the least and most it holds.
  const BANDS = Array.from({ length: 100 }, (_, at) => 100 - at).reduce((bands, rate) => {
    const key = dropRateRampKey(rate);
    const band = bands.at(-1);
    if (band?.key === key) band.least = rate;
    else bands.push({ key, least: rate, most: rate });
    return bands;
  }, []);

  let page = $state(0);
  let turned = $state(false);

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
        haulText: localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.HaulText',
          undefined,
          {
            drops: entry.drops.toFixed(1),
            best: bestHaul.toFixed(1),
          }
        ),
        nothing: percent(entry.nothing),
        drops: entry.drops.toFixed(1),
        rarest: rarest
          ? rarest.name || componentOf(rarest)?.name || rarest.componentId || rarest.id
          : '',
        rarestArt: rarest?.img || componentOf(rarest)?.img || '',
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
      muted: true,
      hideBelow: 640,
    },
    {
      key: 'chance',
      label: localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Chance'),
      align: 'end',
      mono: true,
      hideBelow: 640,
    },
  ];

  function turnPage(next) {
    page = next;
    turned = true;
  }
  // Said only after a turn, and always of the page and list now shown, so it is never stale.
  const announced = $derived(
    turned && pages > 1
      ? localizeOr(RANGE, undefined, {
          first: shownPage * PER_PAGE + 1,
          last: Math.min(odds.length, (shownPage + 1) * PER_PAGE),
          total: odds.length,
        })
      : ''
  );

  // Each enabled drop rule's band, read through the ramp at the chance the engine reads.
  const banded = $derived(
    odds
      .flatMap((entry) => enabledRows(entry.task))
      .map((row) => dropRateRampKey(clampDropRate(row.dropRate)))
      .filter((key) => BANDS.some((band) => band.key === key))
  );
  const spread = $derived(
    BANDS.map(({ key, least, most }) => {
      const count = banded.filter((entry) => entry === key).length;
      const band =
        least === most
          ? `${least}%`
          : localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.Band', undefined, {
              least,
              most,
            });
      return {
        id: key,
        name: localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.BandLabel',
          undefined,
          { band, count }
        ),
        percent: banded.length > 0 ? Math.round((count / banded.length) * 100) : 0,
        fill: key,
      };
    })
  );
</script>

{#snippet dash()}<span aria-hidden="true">—</span>{/snippet}

{#snippet cell(row, column)}
  {#if column.key === 'haul'}
    <FillBar value={row.haul} density="compact" aria-hidden="true" data-gathering-odds-haul="" />
    <span class="visually-hidden">{row.haulText}</span>
  {:else if column.key === 'rarest' && !row.rarest}
    {@render dash()}<span class="visually-hidden" data-gathering-odds-no-rules
      >{localizeOr('FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.NoRules')}</span
    >
  {:else if column.key === 'rarest'}
    <span class="gathering-odds-rarest" data-gathering-odds-rarest>
      <Medallion art={row.rarestArt} alt="" icon="fas fa-cube" size={28} />{row.rarest}
    </span>
  {:else if column.key === 'chance' && !row.chance}
    {@render dash()}
  {:else}
    {row[column.key]}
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

  {#if banded.length > 0}
    <InspectorCard data-gathering-odds-spread={banded.length}>
      {#snippet title()}{localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.SpreadHeading'
        )}{/snippet}
      {#snippet note()}{localizeOr(
          'FABRICATE.Admin.Manager.Checks.Gathering.D100.Odds.SpreadNote',
          undefined,
          { rules: ruleCount(banded.length) }
        )}{/snippet}
      <BandedBar rows={spread} />
    </InspectorCard>
  {/if}
</div>

<style>
  .gathering-odds-rarest {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
    vertical-align: middle;
  }
</style>
