<!-- Svelte 5 runes mode -->
<script>
  import Chip from '../../components/Chip.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import Pagination from '../../components/Pagination.svelte';
  import Button from '../../components/Button.svelte';
  import Notice from '../../components/Notice.svelte';
  import SearchField from '../../components/SearchField.svelte';
  import FilterBar from '../../components/FilterBar.svelte';
  import Select from '../../components/Select.svelte';
  import {
    DEFAULT_BROWSER_PAGE_SIZE,
    createGatheringTasksBrowserState,
  } from '../../../model/managerBrowserViewState.js';
  import { createBrowserListState, createBrowserPageWindow } from './browserListState.svelte.js';
  import GatheringTaskBrowserRow from './GatheringTaskBrowserRow.svelte';
  import { tagEntry } from './gatheringTasksBrowserModel.js';
  import * as switchOffCopy from './gathering-task/gatheringSwitchOffCopy.js';

  let {
    tasks = [],
    selectedTaskId = '',
    selectedSystemId = '',
    gatheringConfig = null,
    managedItemOptions = [],
    panelId = 'manager-gathering-panel-tasks',
    labelledBy = 'manager-gathering-nav-tasks',
    // The task library's source and actions, from `createTaskStudio`.
    taskStudio,
    // A switched-off task's readiness, or null (as for every task without a stored system mode).
    switchOffOf = () => null,
    // The root owns search, filters, page and the system-switch sentinel, because opening a record
    // unmounts this view and local state would reset on the way back.
    browserState = $bindable(null),
  } = $props();

  let ownBrowserState = $state(createGatheringTasksBrowserState());
  const ui = $derived(browserState ?? ownBrowserState);

  const searchTerm = $derived(String(ui.searchTerm || ''));
  // "Switched off" falls back to all once no task is left to show under it.
  const statusFilter = $derived(
    ui.statusFilter === 'switchedOff' && !notice ? 'all' : ui.statusFilter || 'all'
  );
  const biomeFilter = $derived(ui.biomeFilter || 'all');
  const availabilityFilter = $derived(ui.availabilityFilter || 'all');
  const pageIndex = $derived(ui.pageIndex || 0);
  const pageSize = $derived(ui.pageSize || DEFAULT_BROWSER_PAGE_SIZE);

  const taskList = $derived(Array.isArray(tasks) ? tasks : []);
  const switchedOffCount = $derived(taskList.filter((task) => switchOffOf(task)).length);
  const notice = $derived(switchOffCopy.switchedOffNotice(switchedOffCount));
  const switchedOffLabel = switchOffCopy.switchedOffChipLabel();
  const systemConfig = $derived(gatheringConfig?.systems?.[selectedSystemId] || {});
  const weatherCondition = $derived(systemConfig.conditions?.weather || {});
  const timeCondition = $derived(systemConfig.conditions?.timeOfDay || {});
  const normalizedSearchTerm = $derived(searchTerm.trim().toLowerCase());
  const biomeOptions = $derived(
    uniqueSorted([
      ...taskList.flatMap((task) => (Array.isArray(task.biomes) ? task.biomes : [])),
      ...vocabularyIds(systemConfig.vocabularies?.biomes?.values),
    ])
  );
  const statusSelectOptions = $derived([
    {
      value: 'all',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.StatusAll', 'All gathering tasks'),
    },
    { value: 'active', label: text('FABRICATE.Admin.Manager.StatusActive', 'Active') },
    { value: 'disabled', label: text('FABRICATE.Admin.Manager.StatusDisabled', 'Disabled') },
    ...(switchedOffCount > 0 ? [{ value: 'switchedOff', label: switchedOffLabel }] : []),
  ]);
  const biomeSelectOptions = $derived([
    { value: 'all', label: text('FABRICATE.Admin.Manager.Environment.BiomeAll', 'All biomes') },
    ...biomeOptions.map((biome) => ({
      value: biome,
      label: tagEntry(systemConfig, 'biome', biome).label || biome,
    })),
  ]);
  const availabilitySelectOptions = $derived([
    {
      value: 'all',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.AvailabilityAll', 'All availability'),
    },
    {
      value: 'any',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.AvailabilityAny', 'Any time/weather'),
    },
    {
      value: 'current',
      label: text(
        'FABRICATE.Admin.Manager.Environment.Tasks.AvailabilityCurrent',
        'Matches current'
      ),
    },
    {
      value: 'mismatch',
      label: text('FABRICATE.Admin.Manager.Environment.Tasks.AvailabilityMismatch', 'Not current'),
    },
  ]);
  const instanceId = $props.id();
  const filteredTasks = $derived(
    taskList.filter((task) => {
      const haystack =
        `${task.name || ''} ${task.description || ''} ${dropReferenceText(task)}`.toLowerCase();
      const matchesSearch = !normalizedSearchTerm || haystack.includes(normalizedSearchTerm);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && task.enabled !== false) ||
        (statusFilter === 'disabled' && task.enabled === false) ||
        (statusFilter === 'switchedOff' && Boolean(switchOffOf(task)));
      const taskBiomes = Array.isArray(task.biomes) ? task.biomes : [];
      const matchesBiome = biomeFilter === 'all' || taskBiomes.includes(biomeFilter);
      const availability = availabilityState(task);
      const matchesAvailability =
        availabilityFilter === 'all' ||
        availabilityFilter === availability ||
        (availabilityFilter === 'limited' && availability !== 'any');
      return matchesSearch && matchesStatus && matchesBiome && matchesAvailability;
    })
  );
  const filtersActive = $derived(
    normalizedSearchTerm.length > 0 ||
      statusFilter !== 'all' ||
      biomeFilter !== 'all' ||
      availabilityFilter !== 'all'
  );
  const page = createBrowserPageWindow({ state: () => ui, rows: () => filteredTasks });
  const paginatedTasks = $derived(page.pageRows);
  const list = createBrowserListState({
    state: () => ui,
    resetAxes: {
      searchTerm: '',
      statusFilter: 'all',
      biomeFilter: 'all',
      availabilityFilter: 'all',
      pageIndex: 0,
    },
  });
  $effect(() => {
    list.syncSystem(selectedSystemId);
  });
  $effect(() => {
    page.clampPage();
  });

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  function uniqueSorted(values) {
    return Array.from(
      new Set(values.map((value) => String(value || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }

  function vocabularyIds(values = []) {
    return (Array.isArray(values) ? values : []).map((value) =>
      typeof value === 'object' ? value.id : value
    );
  }

  function dropRows(task) {
    return Array.isArray(task?.dropRows) ? task.dropRows : [];
  }

  function itemLabel(id) {
    const item = (managedItemOptions || []).find(
      (option) => String(option.id || '') === String(id || '')
    );
    return item?.name || id || '';
  }

  function dropReferenceText(task) {
    return dropRows(task)
      .map((row) => row.name || itemLabel(row.componentId) || row.itemUuid)
      .filter(Boolean)
      .join(' ');
  }

  function availabilityState(task) {
    const hasWeather = Array.isArray(task?.weather) && task.weather.length > 0;
    const hasTime = Array.isArray(task?.timeOfDay) && task.timeOfDay.length > 0;
    if (!hasWeather && !hasTime) return 'any';
    const weatherMatches =
      weatherCondition?.enabled === false ||
      !hasWeather ||
      task.weather.includes(weatherCondition?.current);
    const timeMatches =
      timeCondition?.enabled === false ||
      !hasTime ||
      task.timeOfDay.includes(timeCondition?.current);
    return weatherMatches && timeMatches ? 'current' : 'mismatch';
  }

  function clearFilters() {
    ui.searchTerm = '';
    ui.statusFilter = 'all';
    ui.biomeFilter = 'all';
    ui.availabilityFilter = 'all';
  }
</script>

<div
  class="manager-gathering-panel manager-gathering-panel-tasks"
  class:has-switched-off-notice={notice}
  id={panelId}
  role="tabpanel"
  aria-labelledby={labelledBy}
  data-gathering-tasks-browser
>
  {#if notice}
    <div class="manager-gathering-tasks-notice">
      <Notice
        tone="warning"
        icon="fas fa-flag"
        title={notice.title}
        detail={notice.detail}
        action={{ label: notice.actionLabel, onClick: () => (ui.statusFilter = 'switchedOff') }}
        data-gathering-tasks-switched-off-notice=""
      />
    </div>
  {/if}
  <FilterBar
    class="manager-task-toolbar"
    ariaLabel={text('FABRICATE.Admin.Manager.Environment.Tasks.Filters', 'Gathering task filters')}
  >
    <SearchField
      value={searchTerm}
      onChange={(next) => (ui.searchTerm = next)}
      placeholder={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.SearchPlaceholder',
        'Search gathering tasks...'
      )}
      ariaLabel={text(
        'FABRICATE.Admin.Manager.Environment.Tasks.SearchLabel',
        'Search gathering tasks'
      )}
    />
    <!-- Spans, not labels: a label forwards a caption click and re-opens its trigger's panel. -->
    <span class="manager-filter">
      <span id={`${instanceId}-status-filter`}
        >{text('FABRICATE.Admin.Manager.StatusFilter', 'Status')}</span
      >
      <Select
        size="form"
        value={statusFilter}
        options={statusSelectOptions}
        showTick={false}
        ariaLabelledBy={`${instanceId}-status-filter`}
        onChange={(next) => (ui.statusFilter = next)}
      />
    </span>
    <span class="manager-filter">
      <span id={`${instanceId}-biome-filter`}
        >{text('FABRICATE.Admin.Manager.Environment.Biome', 'Biome')}</span
      >
      <Select
        size="form"
        value={biomeFilter}
        options={biomeSelectOptions}
        ariaLabelledBy={`${instanceId}-biome-filter`}
        onChange={(next) => (ui.biomeFilter = next)}
      />
    </span>
    <span class="manager-filter">
      <span id={`${instanceId}-availability-filter`}
        >{text('FABRICATE.Admin.Manager.Environment.Tasks.Availability', 'Availability')}</span
      >
      <Select
        size="form"
        value={availabilityFilter}
        options={availabilitySelectOptions}
        ariaLabelledBy={`${instanceId}-availability-filter`}
        onChange={(next) => (ui.availabilityFilter = next)}
      />
    </span>
    <Chip
      >{text('FABRICATE.Admin.Manager.SearchCount', '{shown} of {total}')
        .replace('{shown}', filteredTasks.length)
        .replace('{total}', taskList.length)}</Chip
    >
    {#if filtersActive}
      <Button
        class="manager-clear-filters"
        data-clear-filters="gathering-tasks"
        onclick={clearFilters}
      >
        <i class="fas fa-times" aria-hidden="true"></i>
        <span>{text('FABRICATE.Admin.Manager.ClearFilters', 'Clear filters')}</span>
      </Button>
    {/if}
  </FilterBar>

  <section
    class="manager-table-scroll"
    aria-label={text('FABRICATE.Admin.Manager.Environment.Tasks.Table', 'Gathering tasks table')}
  >
    {#if taskList.length === 0}
      <EmptyState
        icon="fas fa-list-check"
        title={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.EmptyTitle',
          'No gathering tasks yet'
        )}
        hint={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.EmptyHint',
          'Create gathering tasks before attaching them to environments.'
        )}
      >
        <Button role="primary" onclick={() => taskStudio.create(selectedSystemId)}>
          <i class="fas fa-plus" aria-hidden="true"></i>
          <span
            >{text(
              'FABRICATE.Admin.Manager.Environment.Tasks.Create',
              'Create gathering task'
            )}</span
          >
        </Button>
      </EmptyState>
    {:else if filteredTasks.length === 0}
      <EmptyState
        icon="fas fa-search"
        title={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.EmptySearchTitle',
          'No gathering tasks match these filters'
        )}
        hint={text(
          'FABRICATE.Admin.Manager.Environment.Tasks.EmptySearchHint',
          'Clear search and filters to show all gathering tasks in this system.'
        )}
      >
        <Button onclick={clearFilters}
          >{text('FABRICATE.Admin.Manager.ClearFilters', 'Clear filters')}</Button
        >
      </EmptyState>
    {:else}
      <div
        class="manager-gathering-tasks-table"
        role="list"
        aria-label={text('FABRICATE.Admin.Manager.Environment.Tasks.TableShort', 'Gathering tasks')}
      >
        {#each paginatedTasks as task (task.id)}
          <GatheringTaskBrowserRow
            {task}
            studio={taskStudio}
            selected={selectedTaskId === task.id}
            switchOff={switchOffOf(task)}
            {systemConfig}
          />
        {/each}
      </div>
    {/if}
  </section>

  <Pagination
    totalCount={filteredTasks.length}
    {pageSize}
    {pageIndex}
    onPageChange={(next) => (ui.pageIndex = next)}
    onPageSizeChange={(next) => {
      ui.pageSize = next;
      ui.pageIndex = 0;
    }}
  />
</div>
