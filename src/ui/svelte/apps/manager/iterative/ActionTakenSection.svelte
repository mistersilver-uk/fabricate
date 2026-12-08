<!-- Svelte 5 runes mode -->
<!--
  The Crafting Action editor's "How it is taken" card: whether the action uses a session, the
  counter rules that must hold before it can be taken, combined as All or Any, and then the
  Character Prerequisites a character must meet.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `draft` | the staged action | — | read for `usesSession` and `availability` |
  | `counters` / `actions` / `statuses` | `{ id, label }[]` | `[]` | the rule sources, from the library |
  | `circumstances` / `circumstancesOn` | `{ id, label }[]` / boolean | `null` / `false` | every circumstance the library lists, and whether they are on, as `CounterRuleList` reads them |
  | `prerequisites` | Character Prerequisite entries | `[]` | the live library the picker offers |
  | `faults` | `{ code, reason?, field }[]` | `[]` | the action-level marks; this card draws its `availability` ones |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `edit(change)` | function | no-op | runs `change(draft)`, the only way this card writes |
  | `onOpenPrerequisites()` | function | no-op | opens World › Character prerequisites |

  Invariants:
  - "Uses a session" is a staged `aria-pressed` toggle, because the editor applies on Save, named by
    its `aria-label`, with the name and the session note stacked beside it and the note its
    description.
  - Each chosen prerequisite is an info chip with a glyph and a cross, and the "+ Prerequisite"
    picker lists the ones not yet chosen, with a search and each one's rule, adding the one picked
    at once; it is disabled once every prerequisite is chosen. Each other id is a danger notice with
    Remove, and a change keeps those ids.
-->
<script>
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import Button from '../../../components/Button.svelte';
  import Chip from '../../../components/Chip.svelte';
  import SearchablePopover from '../../../components/SearchablePopover.svelte';
  import { interpolate } from '../checks/checksCopy.js';
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import { arrayOrEmpty } from '../../../../../utils/scalars.js';

  import CounterRuleList from './CounterRuleList.svelte';
  import FaultLine from './FaultLine.svelte';
  import MissingPrerequisiteNotices from './MissingPrerequisiteNotices.svelte';
  import {
    prerequisiteIdsPatch,
    prerequisiteOptions,
    splitPrerequisiteIds,
  } from './prerequisitePicks.js';

  let {
    draft,
    counters = [],
    actions = [],
    statuses = [],
    circumstances = null,
    circumstancesOn = false,
    prerequisites = [],
    faults = [],
    text = (_key, fallback) => fallback,
    edit = () => {},
    onOpenPrerequisites = () => {},
  } = $props();

  const uid = $props.id();
  const noteId = `${uid}-session-note`;
  const usesSession = $derived(draft.usesSession !== false);
  const marks = $derived(faults.filter((fault) => fault.field === 'availability'));
  const sessionNote = $derived(
    usesSession
      ? text('FABRICATE.Admin.Manager.Iterative.UsesSessionOn', 'Taking it uses a session.')
      : text(
          'FABRICATE.Admin.Manager.Iterative.UsesSessionOff',
          'Free action: nothing counts down, every-session effects don’t apply and the circumstance stays.'
        )
  );

  const options = $derived(prerequisiteOptions(prerequisites));
  let prerequisitesCard = $state(null);
  // Where focus lands once the last gone notice is removed: the picker's Add, else Manage.
  const focusPrerequisiteControl = () =>
    prerequisitesCard
      ?.querySelector('[data-iterative-prerequisites-add], [data-iterative-prerequisites-manage]')
      ?.focus();
  const chosen = $derived(splitPrerequisiteIds(draft.prerequisiteIds, prerequisites));
  const chosenOptions = $derived(
    chosen.known.map((id) => options.find((option) => option.id === id))
  );
  const unchosen = $derived(options.filter((option) => !chosen.known.includes(option.id)));

  const removed = (id) => arrayOrEmpty(draft.prerequisiteIds).filter((held) => held !== id);

  function setPrerequisites(ids) {
    edit((action) => {
      delete action.prerequisiteIds;
      Object.assign(action, prerequisiteIdsPatch(ids));
    });
  }

  function setRules({ rules, combine }) {
    edit((action) => {
      action.availability = { combine, rules };
    });
  }
</script>

<InspectorCard data-iterative-section="taken">
  {#snippet title()}{text(
      'FABRICATE.Admin.Manager.Iterative.SectionTaken',
      'How it is taken'
    )}{/snippet}
  {#snippet note()}{text(
      'FABRICATE.Admin.Manager.Iterative.SectionTakenNote',
      'Checked before every session. Leave the restrictions empty to allow it in every session.'
    )}{/snippet}
  <div class="manager-iterative-card-body">
    <div class="manager-iterative-toggle-line">
      <StatusToggle
        on={usesSession}
        ariaLabel={text('FABRICATE.Admin.Manager.Iterative.UsesSession', 'Uses a session')}
        aria-describedby={noteId}
        data-iterative-uses-session
        onclick={() =>
          edit((action) => {
            action.usesSession = !usesSession;
          })}
      />
      <div class="manager-iterative-toggle-text">
        <span class="manager-iterative-toggle-name"
          >{text('FABRICATE.Admin.Manager.Iterative.UsesSession', 'Uses a session')}</span
        >
        <span
          class="manager-iterative-toggle-note"
          id={noteId}
          data-iterative-session-note={usesSession ? 'on' : 'off'}>{sessionNote}</span
        >
      </div>
    </div>
    <Kicker>{text('FABRICATE.Admin.Manager.Iterative.CounterRulesHeading', 'Counters')}</Kicker>
    <CounterRuleList
      rules={arrayOrEmpty(draft.availability?.rules)}
      combine={draft.availability?.combine ?? 'all'}
      counterSources={counters}
      {actions}
      {statuses}
      {circumstances}
      {circumstancesOn}
      boxed
      columns
      {text}
      ariaLabel={text('FABRICATE.Admin.Manager.Iterative.CounterRulesHeading', 'Counters')}
      emptyText={text(
        'FABRICATE.Admin.Manager.Iterative.CounterRulesEmpty',
        'No counter rules, so any counter values are fine.'
      )}
      data-iterative-availability
      onChange={setRules}
    />
    <FaultLine faults={marks} {text} />
    <div
      class="manager-iterative-prerequisites"
      data-iterative-action-prerequisites
      bind:this={prerequisitesCard}
    >
      {#if options.length === 0}
        <Kicker
          >{text('FABRICATE.Admin.Manager.Iterative.PrerequisitesHeading', 'Character')}</Kicker
        >
        <p class="manager-iterative-note" data-iterative-prerequisites-none>
          {text(
            'FABRICATE.Admin.Manager.Tools.Editor.NoPrerequisites',
            'No character prerequisites are defined in this world yet. They are defined under World, Rules and resources.'
          )}
        </p>
        <Button
          class="manager-iterative-start"
          data-iterative-prerequisites-manage
          onclick={() => onOpenPrerequisites()}
        >
          <i class="fas fa-user-shield" aria-hidden="true"></i>
          <span
            >{text(
              'FABRICATE.Admin.Manager.Iterative.ManagePrerequisites',
              'Manage prerequisites'
            )}</span
          >
        </Button>
      {:else}
        <Kicker
          >{text('FABRICATE.Admin.Manager.Iterative.PrerequisitesHeading', 'Character')}</Kicker
        >
        <div class="manager-iterative-prerequisite-run">
          {#each chosenOptions as option (option.id)}
            <Chip
              density="action"
              tone="info"
              icon="fas fa-user-check"
              removable
              removeLabel={interpolate(
                text(
                  'FABRICATE.Admin.Manager.Iterative.RemovePrerequisite',
                  'Remove prerequisite {name}'
                ),
                { name: option.label }
              )}
              onRemove={() => setPrerequisites(removed(option.id))}
              data-iterative-prerequisite={option.id}>{option.label}</Chip
            >
          {/each}
          {#if chosen.known.length === 0 && chosen.missing.length === 0}
            <span class="manager-iterative-note" data-iterative-prerequisites-empty>
              {text(
                'FABRICATE.Admin.Manager.Iterative.PrerequisitesEmpty',
                'Anyone at the workbench can take this action.'
              )}
            </span>
          {/if}
          <SearchablePopover
            options={unchosen}
            value=""
            disabled={unchosen.length === 0}
            triggerButton={{ role: 'neutral' }}
            triggerLabel={text(
              'FABRICATE.Admin.Manager.Iterative.PrerequisitesAdd',
              '+ Prerequisite'
            )}
            triggerProps={{ 'data-iterative-prerequisites-add': '' }}
            ariaLabel={text(
              'FABRICATE.Admin.Manager.Iterative.PrerequisitesAddLabel',
              'Add a character prerequisite'
            )}
            panelLabel={text('FABRICATE.Admin.Manager.Iterative.PrerequisitesHeading', 'Character')}
            searchLabel={text(
              'FABRICATE.Admin.Manager.Iterative.PrerequisitesSearch',
              'Search character prerequisites'
            )}
            searchPlaceholder={text(
              'FABRICATE.Admin.Manager.Iterative.PrerequisitesSearch',
              'Search character prerequisites'
            )}
            showFilteredCount
            compactOptionRows
            onSelect={(id) => setPrerequisites([...chosen.known, id, ...chosen.missing])}
          />
        </div>
      {/if}
      <MissingPrerequisiteNotices
        ids={chosen.missing}
        {text}
        focusFallback={focusPrerequisiteControl}
        onRemove={(id) =>
          setPrerequisites(arrayOrEmpty(draft.prerequisiteIds).filter((held) => held !== id))}
      />
    </div>
  </div>
</InspectorCard>

<style>
  .manager-iterative-prerequisite-run {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-prerequisites {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-toggle-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-3);
  }

  /* The name over its note, as the switch's own reading. */
  .manager-iterative-toggle-text {
    display: grid;
    flex: 1 1 14rem;
    min-width: 0;
  }

  .manager-iterative-toggle-name {
    color: var(--fab-text);
    font-size: 12px;
    font-weight: 600;
  }

  .manager-iterative-toggle-note {
    color: var(--fab-text-muted);
    font-size: 10.5px;
    line-height: 1.5;
    text-wrap: pretty;
  }
</style>
