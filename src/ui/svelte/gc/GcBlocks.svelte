<script>
  import Avatar from '../components/Avatar.svelte';
  import BandedBar from '../components/BandedBar.svelte';
  import Button from '../components/Button.svelte';
  import Callout from '../components/Callout.svelte';
  import Chip from '../components/Chip.svelte';
  import DurationField from '../components/DurationField.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import FactRow from '../components/FactRow.svelte';
  import FactList from '../components/FactList.svelte';
  import InfoStrip from '../components/InfoStrip.svelte';
  import InspectorCard from '../components/InspectorCard.svelte';
  import Kicker from '../components/Kicker.svelte';
  import KickerHeading from '../components/KickerHeading.svelte';
  import DataTable from '../components/DataTable.svelte';
  import ModifierPillSelect from '../components/ModifierPillSelect.svelte';
  import ListRow from '../components/ListRow.svelte';
  import Medallion from '../components/Medallion.svelte';
  import Meter from '../components/Meter.svelte';
  import Notice from '../components/Notice.svelte';
  import OutcomeLadder from '../components/OutcomeLadder.svelte';
  import RadioCardGroup from '../components/RadioCardGroup.svelte';
  import SearchField from '../components/SearchField.svelte';
  import SegmentedControl from '../components/SegmentedControl.svelte';
  import Select from '../components/Select.svelte';
  import SelectionCheckbox from '../components/SelectionCheckbox.svelte';
  import SortableList from '../components/SortableList.svelte';
  import StatusToggle from '../components/StatusToggle.svelte';
  import Stepper from '../components/Stepper.svelte';
  import Self from './GcBlocks.svelte';
  let { blocks = [] } = $props();
  const uid = $props.id();
  let find = $state('');
  const shown = (rows) => rows.filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase()));
</script>

{#snippet person(r)}
  {#if r.checkbox !== undefined}<SelectionCheckbox checked={r.checkbox} disabled={r.disabled} ariaLabel={r.name} wrapper="contents" onChange={r.onCheck} />{/if}
  {#if r.avatar !== undefined}<Avatar name={r.avatar || r.name} size={r.size ?? 24} />
  {:else if r.num}<span class="gc-num">{r.num}</span>
  {:else if r.art}<Medallion art={r.art} size={r.size ?? 22} alt="" />
  {:else if r.icon}<Medallion icon={r.icon} size={r.size ?? 22} alt="" />{/if}
{/snippet}

{#snippet settings(rows)}
  <div class="gc-rows">
    {#each rows as r}
      <div class="gc-row">
        <div>
          <p class="gc-row-title">{r.title}</p>
          {#if r.hint}<p class="gc-row-hint">{r.hint}</p>{/if}
        </div>
        <div class="gc-row-controls">
          {#each r.controls as c, i}
            {#if c.seg}<span style:width={c.width ?? '330px'} style:max-width="100%"><SegmentedControl fill density="field" options={c.seg} value={c.value} groupName={`${uid}-${r.title}-${i}`} ariaLabel={r.title} onChange={c.on} /></span>
            {:else if c.step !== undefined}<span class="gc-step"><Stepper fill value={c.step} min={c.min ?? 0} max={c.max ?? 99} ariaLabel={r.title} format={c.signed ? 'signed' : ''} onChange={c.on} incrementLabel="Add" decrementLabel="Take away" /></span>{#if c.side}<span class="gc-side">{c.side}</span>{/if}
            {:else if c.text}<span class="gc-side">{c.text}</span>
            {:else if c.chip}<Chip tone={c.tone ?? 'neutral'} icon={c.icon ?? ''}>{c.chip}</Chip>
            {:else if c.button}<Button size="28" icon={c.icon ?? ''}>{c.button}</Button>
            {:else if c.duration}<DurationField layout="popover" value={c.duration} ariaLabel={r.title} onChange={c.on} />
            {:else if c.select}<span style:width={c.width ?? '180px'}><Select fill size="inline" value={c.select} options={[{ value: c.select, label: c.select }]} ariaLabel={r.title} /></span>
            {:else if c.input}<input class="manager-checks-tier-name gc-name" aria-label={r.title} value={c.input} />
            {:else if c.pills}<span class="gc-pills"><ModifierPillSelect options={c.options} selectedIds={c.pills} triggerLabel="Add modifier" /></span>
            {:else if c.toggle !== undefined}<span class="gc-toggle"><span>{c.label}</span><StatusToggle on={c.toggle} ariaLabel={c.label} semantics="switch" onclick={() => c.on(!c.toggle)} /></span>
            {/if}
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet stageBody(i)}
  <div class="gc-stage-body"><Kicker as="span">Modifiers for this stage</Kicker><ModifierPillSelect options={i.options} selectedIds={i.pills} triggerLabel="Add modifier" onToggle={i.onPill} />{#if i.effect}<p class="gc-text">{i.effect}</p>{/if}</div>
{/snippet}

{#each blocks as b}
  {#if b.t === 'notice'}
    {#snippet notice()}<Notice tone={b.tone ?? 'info'} title={b.title} detail={b.detail ?? ''} icon={b.icon ?? ''} action={b.action ? { label: b.action, icon: b.actionIcon, onClick: b.onClick } : null} />{/snippet}
    {#if b.pad}<div class="gc-notice">{@render notice()}</div>{:else}{@render notice()}{/if}
  {:else if b.t === 'callout'}
    <Callout tone={b.tone ?? 'neutral'} icon={b.icon ?? 'fas fa-circle-info'} title={b.title ?? ''} text={b.text ?? ''} items={b.items ?? []} />
  {:else if b.t === 'strip'}
    <InfoStrip label={b.label} badge={b.badge ?? null} facts={b.facts} note={b.note ?? ''} />
  {:else if b.t === 'text'}
    <p class="gc-text">{b.text}</p>
  {:else if b.t === 'kicker'}
    <KickerHeading label={b.label} hint={b.hint ?? ''} />
  {:else if b.t === 'card'}
    <InspectorCard tone={b.tone ?? ''}>
      <div class="gc-stack">
        {#if b.label}<div class="gc-head"><KickerHeading label={b.label} hint={b.hint ?? ''} />{#if b.chip}<Chip density="list" tone={b.chip.tone ?? 'neutral'} icon={b.chip.icon ?? ''}>{b.chip.label}</Chip>{/if}</div>{/if}
        <Self blocks={b.blocks} />
      </div>
    </InspectorCard>
  {:else if b.t === 'rows'}
    <div class="gc-list">
      {#each b.items as r}
        {#snippet lead()}{@render person(r)}{/snippet}
        {#snippet badges()}{#each r.badges ?? [] as c}<Chip density="list" tone={c.tone ?? 'neutral'} icon={c.icon ?? ''}>{c.label}</Chip>{/each}{/snippet}
        {#snippet meta()}<span class="gc-meta">{r.meta}</span>{/snippet}
        {#snippet trailing()}<span class="gc-trail">{#if r.value}<span class="gc-value">{r.value}</span>{/if}{#if r.chip}<Chip density="list" tone={r.chip.tone ?? 'neutral'} icon={r.chip.icon ?? ''}>{r.chip.label}</Chip>{/if}{#if r.select}<span style:width="190px"><Select fill size="inline" value={r.select} options={r.selectOptions} ariaLabel={r.name} onChange={r.onSelect} /></span>{/if}{#if r.button}<Button size="28" role={r.button.role ?? 'neutral'} icon={r.button.icon ?? ''} disabled={r.button.disabled} onclick={r.button.onClick}>{r.button.label}</Button>{/if}</span>{/snippet}
        <ListRow
          name={r.name}
          muted={r.muted === true}
          art={r.open ? r.art : ''}
          markSize={30}
          selected={r.open ? r.selected === true : undefined}
          onOpen={r.open ? r.onOpen : null}
          openProps={r.open ? { class: 'journal-run-card' } : null}
          truncateName={b.truncate ?? false}
          bodyBasis={r.open ? 'auto' : 'fill'}
          inset={r.open ? 'form' : 'row'}
          leading={(!r.open || (r.icon && !r.art)) && (r.avatar !== undefined || r.num || r.art || r.icon || r.checkbox !== undefined) ? lead : null}
          badges={r.badges ? badges : null}
          meta={r.meta ? meta : null}
          trailing={r.value || r.chip || r.button || r.select ? trailing : null}
        />
      {/each}
    </div>
  {:else if b.t === 'meter'}
    <div class="gc-meter" class:has-marks={b.marks}>
      <div class="gc-meter-head"><span>{b.label}</span><span class="gc-value">{b.reading}</span></div>
      <Meter label={b.label} value={b.value} max={b.max} segments={b.segments ?? [{ tone: 'accent' }]} marks={b.marks ?? []} valueText={b.reading} />
    </div>
  {:else if b.t === 'outcomes'}
    <OutcomeLadder label={b.label ?? 'Outcomes'} hint={b.hint ?? ''} tiers={b.tiers} reachedId={b.reached ?? null} reachedLabel={b.reached ? (b.reachedLabel ?? 'You reached this') : ''} successLabel="Success" failureLabel="Failure" />
  {:else if b.t === 'facts'}
    <FactList>{#each b.items as f}<FactRow icon={f.icon} label={f.label} value={f.value} inline />{/each}</FactList>
  {:else if b.t === 'options'}
    <RadioCardGroup legend={b.legend} options={b.options} value={b.value} columns={b.columns ?? 2} groupName={`${uid}-${b.legend}`} disabledOptions={b.disabledOptions ?? []} onChange={b.onChange} />
  {:else if b.t === 'seg'}
    <SegmentedControl fill density="field" options={b.options} value={b.value} ariaLabel={b.label} groupName={`${uid}-${b.label}`} optionDataAttr="data-seg-option" />
  {:else if b.t === 'duration'}
    <div class="gc-field"><Kicker as="span">{b.label}</Kicker><DurationField layout="popover" value={b.value} ariaLabel={b.label} /></div>
    {#if b.help}<p class="gc-text">{b.help}</p>{/if}
  {:else if b.t === 'buttons'}
    <div class="gc-buttons" class:end={b.end}>{#each b.items as x}<Button size={x.size ?? '28'} role={x.role ?? 'neutral'} icon={x.icon ?? ''} disabled={x.disabled} onclick={x.onClick}>{x.label}</Button>{/each}</div>
  {:else if b.t === 'empty'}
    <EmptyState icon={b.icon} title={b.title ?? ''} hint={b.hint ?? ''} compact={b.compact ?? false} />
  {:else if b.t === 'bars'}
    <BandedBar rows={b.rows} direction={b.risk ? 'descending' : 'ascending'} density="compact" />
  {:else if b.t === 'gmcard'}
    <InspectorCard flush class="manager-checks-card">
      <div class="manager-checks-card-head">
        <div>
          <h3 class="manager-checks-card-title">{b.title}</h3>
          {#if b.lead}<p class="manager-checks-card-description">{b.lead}</p>{/if}
        </div>
      </div>
      <div class="manager-checks-card-body is-stack">
        <Self blocks={b.blocks} />
      </div>
    </InspectorCard>
  {:else if b.t === 'records'}
    <div class="gc-records-bar"><span><SearchField placeholder={b.placeholder} ariaLabel={b.placeholder} value={find} onChange={(v) => (find = v)} /></span><Button size="28" onclick={() => b.onAll(true, shown(b.rows).map((r) => r.id))}>{find.trim() ? 'Turn these on' : 'Turn all on'}</Button><Button size="28" onclick={() => b.onAll(false, shown(b.rows).map((r) => r.id))}>{find.trim() ? 'Turn these off' : 'Turn all off'}</Button></div>
    {#if shown(b.rows).length === 0}<EmptyState compact icon="fas fa-magnifying-glass" hint={b.rows.length ? 'Nothing matches that search.' : b.nothing} />{:else}
    <DataTable heading={b.heading} headingHidden columns={b.columns} rows={shown(b.rows)} rowKey="id">
      {#snippet cell(row, column)}
        {#if column.key === 'name'}<span class="gc-mod"><Medallion art={row.art} size={26} alt="" /><strong>{row.name}</strong></span>
        {:else if column.key === 'on'}<StatusToggle on={row.on} ariaLabel={`Group check for ${row.name}`} semantics="switch" onclick={() => b.onFlip(row.id, !row.on)} />
        {:else}<span class="gc-cell" class:is-off={!row.on}>{row[column.key]}</span>{/if}
      {/snippet}
    </DataTable>{/if}
  {:else if b.t === 'settings'}
    <div class:gc-gap={b.gap}>{@render settings(b.rows)}</div>
  {:else if b.t === 'sortable'}
    <SortableList items={b.items} itemLabel={(i) => i.name} ariaLabel={b.label} itemKey={(i) => i.id} numbered onReorder={b.onMove} onRemove={b.onRemove} removable={b.removable ?? true} rowClass={() => 'manager-checks-tier-row'} alwaysOpen={Boolean(b.pills)} body={b.pills ? stageBody : undefined}>
      {#snippet row(i)}
        <input class="manager-checks-tier-name" aria-label="Stage name" value={i.name} oninput={(e) => i.onName(e.currentTarget.value)} />
        {#each i.controls as c}
          {#if c.select}<span style:width={c.width ?? '150px'} style:flex="0 0 auto"><Select fill size="inline" value={c.select} options={[{ value: c.select, label: c.select }]} ariaLabel={c.label} /></span>{/if}
          {#if c.step !== undefined}<span class="manager-checks-tier-unit" aria-hidden="true">{c.unit}</span><div class="manager-checks-tier-stepper is-recipe"><Stepper fill value={c.step} ariaLabel={c.unit} incrementLabel="Add" decrementLabel="Take away" /></div>{/if}
        {/each}
      {/snippet}
      {#snippet footer()}<li class="manager-checks-tier-add"><Button role="dashed" disabled={b.full} onclick={b.onAdd}><i class="fas fa-plus" aria-hidden="true"></i><span>{b.add}</span></Button></li>{/snippet}
    </SortableList>
  {/if}
{/each}

<style>
  .gc-notice, .gc-notice + :global(*), .gc-rows + :global(.fabricate-sortable-list) { margin-top: var(--fab-space-3); }
  :global(.fabricate-sortable-list) + .gc-rows { margin-top: var(--fab-space-3); }
  .gc-gap { margin-top: var(--fab-space-4); }
  .gc-name { width: 260px; }
  .gc-pills { flex: 1 1 100%; min-width: 0; }
  .gc-stage-body { display: grid; gap: var(--fab-space-2); padding: var(--fab-space-1) var(--fab-space-1) var(--fab-space-2); }
  .gc-mod { display: inline-flex; align-items: center; gap: var(--fab-space-2); font-size: 12px; }
  .gc-records-bar { display: flex; align-items: center; gap: var(--fab-space-2); margin-bottom: var(--fab-space-3); }
  .gc-records-bar > span { flex: 1 1 auto; min-width: 0; }
  .gc-cell { font-size: 12px; color: var(--fab-text-secondary); }
  .gc-cell.is-off { color: var(--fab-text-subtle); }
  .gc-stack { display: flex; flex-direction: column; gap: var(--fab-space-3); }
  .gc-head { display: flex; align-items: center; justify-content: space-between; gap: var(--fab-space-2); }
  .gc-list { display: flex; flex-direction: column; gap: var(--fab-space-2); }
  .gc-text { margin: 0; font-size: 11.5px; line-height: 1.5; color: var(--fab-text-muted); }
  .gc-meta { display: block; min-width: 0; font-size: 10.5px; line-height: normal; color: var(--fab-text-muted); }
  .gc-trail { display: inline-flex; align-items: center; gap: var(--fab-space-2); }
  .gc-value { font-family: var(--fab-font-mono); font-size: 12px; font-weight: 500; color: var(--fab-text); white-space: nowrap; }
  .gc-num { display: grid; place-items: center; width: 22px; height: 22px; border: 1px solid var(--fab-border); border-radius: 6px; font-family: var(--fab-font-mono); font-size: 11px; color: var(--fab-text-muted); }
  .gc-meter { display: grid; gap: var(--fab-space-2); }
  .gc-meter.has-marks { padding-bottom: var(--fab-space-3); }
  .gc-meter-head { display: flex; justify-content: space-between; gap: var(--fab-space-2); font-size: 12px; font-weight: 600; color: var(--fab-text); }
  .gc-field { display: flex; flex-direction: column; align-items: flex-start; gap: var(--fab-space-2); }
  .gc-buttons { display: flex; flex-wrap: wrap; gap: var(--fab-space-2); }
  .gc-buttons.end { justify-content: flex-end; }
  /* The Check Studio's own settings-row geometry (CheckCountPoolFields). */
  .gc-row { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: var(--fab-space-3); align-items: start; padding: var(--fab-space-3) 0; border-top: 1px solid var(--fab-border); }
  .gc-row:first-child { padding-top: 0; border-top: 0; }
  .gc-row:last-child { padding-bottom: 0; }
  .gc-row-title { margin: 0; padding-top: var(--fab-space-2); color: var(--fab-text); font-size: 11.5px; font-weight: 600; }
  .gc-row-hint { margin: var(--fab-space-2xs) 0 0; color: var(--fab-text-subtle); font-size: 10px; line-height: 1.45; }
  .gc-row-controls { display: flex; flex-wrap: wrap; align-items: center; gap: var(--fab-space-2); min-width: 0; }
  .gc-step { --fab-stepper-fill-height: 30px; width: 96px; }
  .gc-side { color: var(--fab-text-muted); font-size: 10.5px; font-weight: 500; }
  .gc-toggle { display: flex; flex: 1 1 auto; align-items: center; justify-content: space-between; gap: var(--fab-space-2); min-height: 34px; color: var(--fab-text-secondary); font-size: 11.5px; font-weight: 500; }
</style>
