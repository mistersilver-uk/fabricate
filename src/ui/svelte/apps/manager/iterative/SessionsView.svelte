<!-- Svelte 5 runes mode -->
<!--
  The Sessions screen: the Session supply card holding the starting count, the source switch, the
  Game time well and the Character sessions table, then the Circumstances, Every session, Statuses,
  Adjustments and Recipe values cards. Every
  control writes as it changes through the library section, so the screen draws no header buttons;
  the table keeps its own Discard and Save. Mounted into the iterative route's `<main>`, which gives
  it one scrolling row.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `route` | the `iterativeRouteModel` instance | — | the policy, the table's rows and every handler |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Invariants:
  - A library newer than this build shows only `UnsupportedLibraryNotice`, and a policy kept as
    authored a blocking Notice naming its readiness code in place of the supply card: neither
    writes. The cards after the supply card do not depend on the policy.
  - The roster re-reads at every world-time tick, when the system changes, when a character's
    name, art or player changes, and with the run memo (a grant or a spend) while this screen is
    shown, so accrual moves a count with no write; the GM's unsaved change is a delta, so it never
    moves with it.
  - A policy kept as authored offers one way out, Reset to defaults, which writes the defaults.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Notice from '../../../components/Notice.svelte';
  import SegmentedControl from '../../../components/SegmentedControl.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import Well from '../../../components/Well.svelte';
  import { subscribePlayerRosterChange, subscribeWorldTime } from '../../../util/foundryBridge.js';
  import { ITERATIVE_READINESS_MESSAGES } from '../../../../../systems/iterative/iterativeReadiness.js';
  import {
    GRANTED_SESSION_MODES,
    TIMED_SESSION_MODES,
  } from '../../../../../systems/normalize/iterativeSessionSupply.js';

  import CircumstancesCard from './CircumstancesCard.svelte';
  import EverySessionSection from './EverySessionSection.svelte';
  import SessionSupplyTable from './SessionSupplyTable.svelte';
  import UnsupportedLibraryNotice from './UnsupportedLibraryNotice.svelte';
  import WorkpieceStatusesSection from './WorkpieceStatusesSection.svelte';
  import { adjustmentsByStatus } from './workpieceStatusModel.js';
  import { iterativeIssueSentence } from './iterativeFaultCopy.js';
  import ActionAdjustmentsSection from './sessions/ActionAdjustmentsSection.svelte';
  import RecipeValuesSection from './sessions/RecipeValuesSection.svelte';
  import { sessionsModeNote, sessionsModeSummary } from './iterativeSessionsModel.js';

  let { route, text = (_key, fallback) => fallback } = $props();

  const policy = $derived(route.sessionsPolicy);
  const fields = $derived(policy.fields);
  const limited = $derived(fields !== null && fields.mode !== 'none');
  const timed = $derived(fields !== null && TIMED_SESSION_MODES.includes(fields.mode));
  const granted = $derived(fields !== null && GRANTED_SESSION_MODES.includes(fields.mode));
  const write = (patch) => route.updateSessionSupply(patch);
  // An adjustment whose rules say a status is active is drawn in that status; the rest keep a card
  // that is drawn only once one exists, so none is left without a place to edit it. It then stays
  // while this screen does, so deleting the last one keeps its announcement and its Add.
  const adjustments = $derived(adjustmentsByStatus(route.statuses, route.actionAdjustments));
  let keepAdjustmentsCard = $state(false);
  $effect(() => {
    if (adjustments.rest.length > 0) keepAdjustmentsCard = true;
  });
  // The card lists only the adjustments outside a status, so its positions are mapped back to the library's.
  const reorderOtherAdjustments = (from, to) => {
    const all = route.actionAdjustments ?? [];
    const at = (position) => all.indexOf(adjustments.rest[position]);
    return route.reorderActionAdjustments(at(from), at(to));
  };
  const INVALID = {
    code: 'iterativeSessionSupplyInvalid',
    message: ITERATIVE_READINESS_MESSAGES.iterativeSessionSupplyInvalid,
  };

  $effect(() => {
    if (!route.systemId) return;
    route.watchSessionRoster(true);
    const reread = () => route.refreshSessionRoster();
    const stops = [subscribeWorldTime(reread), subscribePlayerRosterChange(reread)];
    return () => {
      route.watchSessionRoster(false);
      for (const stop of stops) stop();
    };
  });

  const MODE_OPTIONS = $derived([
    {
      value: 'none',
      label: text('FABRICATE.Admin.Manager.Iterative.Sessions.ModeNone', 'No limit'),
    },
    {
      value: 'time',
      label: text('FABRICATE.Admin.Manager.Iterative.Sessions.ModeTime', 'Game time'),
    },
    { value: 'gm', label: text('FABRICATE.Admin.Manager.Iterative.Sessions.ModeGm', 'GM grants') },
    { value: 'both', label: text('FABRICATE.Admin.Manager.Iterative.Sessions.ModeBoth', 'Both') },
  ]);
  const UNIT_OPTIONS = $derived(
    [
      { value: 'hours', label: text('FABRICATE.Admin.Manager.Iterative.Sessions.Hours', 'Hours') },
      { value: 'days', label: text('FABRICATE.Admin.Manager.Iterative.Sessions.Days', 'Days') },
    ].map((option) => ({ ...option, disabled: !timed }))
  );
  const BANK_OPTIONS = $derived(
    [
      {
        value: 'none',
        label: text('FABRICATE.Admin.Manager.Iterative.Sessions.BankNone', 'No limit'),
      },
      {
        value: 'limited',
        label: text('FABRICATE.Admin.Manager.Iterative.Sessions.BankUpTo', 'Up to'),
      },
    ].map((option) => ({ ...option, disabled: !timed }))
  );
</script>

{#snippet startCount()}
  <span class="manager-iterative-sessions-inline" data-iterative-supply-start>
    <span
      >{text(
        'FABRICATE.Admin.Manager.Iterative.Sessions.StartLead',
        'New characters start with'
      )}</span
    >
    <Stepper
      value={fields.start}
      min={0}
      size="26"
      disabled={!limited}
      ariaLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Sessions.StartLabel',
        'Sessions a new character starts with'
      )}
      decrementLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Sessions.StartDown',
        'Start with one fewer session'
      )}
      incrementLabel={text(
        'FABRICATE.Admin.Manager.Iterative.Sessions.StartUp',
        'Start with one more session'
      )}
      onChange={(start) => write({ start })}
    />
    <span>{text('FABRICATE.Admin.Manager.Iterative.Sessions.StartTail', 'sessions')}</span>
  </span>
{/snippet}

<div class="manager-iterative-screen" data-iterative-sessions>
  {#if route.unsupported}
    <UnsupportedLibraryNotice {text} />
  {:else if !policy.readable}
    <Notice
      blocking
      tone="danger"
      icon="fas fa-circle-xmark"
      title={iterativeIssueSentence(INVALID, text)}
      detail={text(
        'FABRICATE.Admin.Manager.Iterative.Sessions.InvalidDetail',
        'They are kept as they were saved, so no character can spend a session. Reset them to the defaults to change them here.'
      )}
      action={{
        label: text(
          'FABRICATE.Admin.Manager.Iterative.Sessions.ResetDefaults',
          'Reset to defaults'
        ),
        onClick: () => route.resetSessionSupply(),
      }}
      data-iterative-blocking-notice
      data-issue-code="iterativeSessionSupplyInvalid"
    />
  {:else}
    <InspectorCard class="manager-iterative-sessions-card" data-iterative-supply-card="">
      {#snippet title()}{text(
          'FABRICATE.Admin.Manager.Iterative.Sessions.CardTitle',
          'Session supply'
        )}{/snippet}
      {#snippet note()}{text(
          'FABRICATE.Admin.Manager.Iterative.Sessions.CardNote',
          'Where characters get the sessions they spend on actions. Each action a character completes uses one, on any workpiece in this system.'
        )}{/snippet}
      {#snippet trailing()}{@render startCount()}{/snippet}
      <div class="manager-iterative-sessions-body">
        <div class="manager-iterative-sessions-inline">
          <SegmentedControl
            options={MODE_OPTIONS}
            value={fields.mode}
            ariaLabel={text(
              'FABRICATE.Admin.Manager.Iterative.Sessions.ModeLabel',
              'Session supply'
            )}
            optionDataAttr="data-iterative-supply-mode"
            onChange={(mode) => write({ mode })}
          />
          <span class="manager-iterative-sessions-summary" data-iterative-supply-summary>
            {sessionsModeSummary(fields, text)}
          </span>
        </div>
        <Well
          label={text('FABRICATE.Admin.Manager.Iterative.Sessions.GameTime', 'Game time')}
          data-iterative-supply-time
        >
          <div class="manager-iterative-sessions-inline">
            <span class="manager-iterative-sessions-inline">
              <span
                >{text(
                  'FABRICATE.Admin.Manager.Iterative.Sessions.EveryLead',
                  '1 session every'
                )}</span
              >
              <Stepper
                value={fields.every}
                min={1}
                size="26"
                disabled={!timed}
                ariaLabel={text(
                  'FABRICATE.Admin.Manager.Iterative.Sessions.EveryLabel',
                  'Game time between sessions'
                )}
                decrementLabel={text(
                  'FABRICATE.Admin.Manager.Iterative.Sessions.EveryDown',
                  'Shorten the time between sessions'
                )}
                incrementLabel={text(
                  'FABRICATE.Admin.Manager.Iterative.Sessions.EveryUp',
                  'Lengthen the time between sessions'
                )}
                inputProps={{ 'data-iterative-supply-every': '' }}
                onChange={(every) => write({ every })}
              />
              <SegmentedControl
                density="inline"
                options={UNIT_OPTIONS}
                value={fields.unit}
                ariaLabel={text(
                  'FABRICATE.Admin.Manager.Iterative.Sessions.UnitLabel',
                  'Interval unit'
                )}
                optionDataAttr="data-iterative-supply-unit"
                onChange={(unit) => write({ unit })}
              />
              <span
                >{text(
                  'FABRICATE.Admin.Manager.Iterative.Sessions.EveryTail',
                  'of game time'
                )}</span
              >
            </span>
            <span class="manager-iterative-sessions-divider" aria-hidden="true"></span>
            <span class="manager-iterative-sessions-inline">
              <span>{text('FABRICATE.Admin.Manager.Iterative.Sessions.Bank', 'Bank')}</span>
              <SegmentedControl
                density="inline"
                options={BANK_OPTIONS}
                value={fields.bankLimited ? 'limited' : 'none'}
                ariaLabel={text(
                  'FABRICATE.Admin.Manager.Iterative.Sessions.BankLabel',
                  'Bank limit'
                )}
                optionDataAttr="data-iterative-supply-bank"
                onChange={(bank) => write({ bankLimited: bank === 'limited' })}
              />
              <span class="manager-iterative-sessions-inline" data-iterative-supply-bank-limit>
                <Stepper
                  value={fields.bankLimit}
                  min={1}
                  size="26"
                  disabled={!timed || !fields.bankLimited}
                  ariaLabel={text(
                    'FABRICATE.Admin.Manager.Iterative.Sessions.BankLimitLabel',
                    'Most unspent sessions a character can bank'
                  )}
                  decrementLabel={text(
                    'FABRICATE.Admin.Manager.Iterative.Sessions.BankLimitDown',
                    'Lower the bank limit'
                  )}
                  incrementLabel={text(
                    'FABRICATE.Admin.Manager.Iterative.Sessions.BankLimitUp',
                    'Raise the bank limit'
                  )}
                  onChange={(bankLimit) => write({ bankLimit })}
                />
                <span>{text('FABRICATE.Admin.Manager.Iterative.Sessions.BankTail', 'unspent')}</span
                >
              </span>
            </span>
          </div>
          <p class="manager-iterative-sessions-note">
            {text(
              'FABRICATE.Admin.Manager.Iterative.Sessions.TimeNote',
              'Follows the world clock. Winding the clock back never takes sessions away.'
            )}
          </p>
        </Well>
        <SessionSupplyTable
          {route}
          {text}
          {limited}
          editable={granted && !route.sessionsLocked}
          note={sessionsModeNote(fields.mode, text)}
        />
      </div>
    </InspectorCard>
  {/if}
  {#if !route.unsupported}
    <CircumstancesCard
      block={route.circumstances}
      library={route.library}
      counters={route.counters}
      {text}
      onEnable={route.setCircumstancesEnabled}
      onUpdateBlock={route.updateCircumstances}
      onAdd={route.addCircumstance}
      onUpdate={route.updateCircumstance}
      onReorder={route.reorderCircumstances}
      onDelete={route.deleteCircumstance}
    />
    <EverySessionSection
      entries={route.everySession}
      counters={route.counters}
      actions={route.actions}
      statuses={route.statuses}
      circumstances={route.circumstances}
      {text}
      onAdd={route.addEverySession}
      onUpdate={route.updateEverySession}
      onReorder={route.reorderEverySession}
      onDelete={route.deleteEverySession}
    />
    <WorkpieceStatusesSection
      statuses={route.statuses}
      library={route.library}
      recipes={route.recipes}
      systemName={route.systemName}
      adjustments={adjustments.byStatus}
      counters={route.counters}
      actions={route.actions}
      recipeValues={route.recipeValues}
      circumstances={route.circumstances}
      system={route.system}
      {text}
      onAdd={route.addStatus}
      onUpdate={route.updateStatus}
      onReorder={route.reorderStatuses}
      onDelete={route.deleteStatus}
      onAddAdjustment={route.addActionAdjustment}
      onUpdateAdjustment={route.updateActionAdjustment}
      onDeleteAdjustment={route.deleteActionAdjustment}
    />
    {#if keepAdjustmentsCard || adjustments.rest.length > 0}
      <ActionAdjustmentsSection
        entries={adjustments.rest}
        counters={route.counters}
        actions={route.actions}
        statuses={route.statuses}
        recipeValues={route.recipeValues}
        circumstances={route.circumstances}
        system={route.system}
        {text}
        onAdd={route.addActionAdjustment}
        onUpdate={route.updateActionAdjustment}
        onReorder={reorderOtherAdjustments}
        onDelete={route.deleteActionAdjustment}
      />
    {/if}
    <RecipeValuesSection
      values={route.recipeValues}
      system={route.system}
      {text}
      onAdd={route.addRecipeValue}
      onUpdate={route.updateRecipeValue}
      onReorder={route.reorderRecipeValues}
      onDelete={(value) => route.deleteRecipeValue(value, route.componentOptions)}
    />
  {/if}
</div>

<style>
  .manager-iterative-sessions-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  /* A hairline between the interval and the bank, so they read as two parts of one control. */
  .manager-iterative-sessions-divider {
    flex: none;
    align-self: center;
    width: 1px;
    height: 24px;
    background: var(--fab-border-strong);
  }

  .manager-iterative-sessions-inline {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2) var(--fab-space-3);
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
  }

  .manager-iterative-sessions-summary {
    flex: 1 1 220px;
    min-width: 0;
    color: var(--fab-text-secondary);
    font-size: 0.72rem;
    line-height: 1.5;
  }

  .manager-iterative-sessions-note {
    margin: var(--fab-space-2) 0 0;
    color: var(--fab-text-subtle);
    font-size: 0.68rem;
    line-height: 1.45;
  }
</style>
