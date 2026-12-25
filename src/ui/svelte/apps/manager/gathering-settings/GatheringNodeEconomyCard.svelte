<!-- Svelte 5 runes mode -->
<!--
  The Economy tab's Resource nodes card: the switch in its head; while it is on, the defaults a new
  node pool is copied from (`NodePoolFields`), their summary, and the strip counting the tasks that
  have a pool, with Go to environments.

  One local draft holds the switch and the defaults. Every edit updates it at once and sends the
  whole draft as `patch: { nodes }`; the service queues the writes, so they land in order. A stepper
  writes on every press, the selects and the switch at once, and a formula only on Enter or leaving
  the field, and only one that can be rolled. A refused write, the newest one, puts the stored block
  back and says so in the Rules tab's words, also in a polite live region; an older answer never
  overwrites a newer edit. A good write shows nothing.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `services` / `systemId` | the manager's | `null` / `''` | `getGatheringEconomy`, `setGatheringEconomy` and `notify`. |
  | `tasks` / `environments` | the system's | `[]` | The strip's counts. |
  | `onOpenEnvironments` | function or `null` | `null` | Go to environments; without it no button is drawn. |
-->
<script>
  import Button from '../../../components/Button.svelte';
  import Callout from '../../../components/Callout.svelte';
  import Caption from '../../../components/Caption.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import { normalizeNodeDefaults } from '../../../../../systems/gatheringNodeConfig.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import NodePoolFields from '../gathering-task/NodePoolFields.svelte';
  import { nodeDefaultsSummary, nodePoolStrip } from './nodeEconomyCopy.js';

  let {
    services = null,
    systemId = '',
    tasks = [],
    environments = [],
    onOpenEnvironments = null,
  } = $props();

  const text = (key, fallback, data = null) => localizeOr(key, fallback, data);
  const uid = $props.id();
  const ids = { title: `${uid}-title`, help: `${uid}-help`, defaults: `${uid}-defaults` };

  /** The stored switch and defaults; absent defaults stay null, so the built-ins apply. */
  function storedDraft(id) {
    const nodes = id ? services?.getGatheringEconomy?.({ systemId: id })?.nodes : null;
    return { enabled: nodes?.enabled === true, defaults: nodes?.defaults ?? null };
  }

  let draft = $state(storedDraft(''));
  let announcement = $state('');
  let latest = 0;
  $effect(() => {
    draft = storedDraft(systemId);
    announcement = '';
  });

  const defaults = $derived(normalizeNodeDefaults(draft.defaults));
  const summary = $derived(nodeDefaultsSummary(defaults, text));
  const strip = $derived(nodePoolStrip({ tasks, environments }, text));

  function refused(write, id) {
    const message = localizeOr(
      'FABRICATE.Admin.Manager.GatheringSettings.Rules.SaveFailed',
      'The rule was not saved. Try again.'
    );
    services?.notify?.error?.(message);
    if (write !== latest || id !== systemId) return;
    draft = storedDraft(id);
    announcement = message;
  }

  function commit(next) {
    draft = next;
    announcement = '';
    const write = ++latest;
    const id = systemId;
    const nodes = $state.snapshot(next);
    // Sent now, so the queue receives the writes in the order the GM made them.
    let answer;
    try {
      answer = services?.setGatheringEconomy?.({ systemId: id, patch: { nodes } });
    } catch {
      refused(write, id);
      return;
    }
    Promise.resolve(answer)
      .then((stored) => stored || refused(write, id))
      .catch(() => refused(write, id));
  }

  const setEnabled = (enabled) => commit({ ...draft, enabled });
  // A field's patch merged into the shown defaults; `current` is never a default, so it is dropped.
  const editDefaults = (patch) =>
    commit({ ...draft, defaults: normalizeNodeDefaults({ ...defaults, ...patch }) });
</script>

<InspectorCard class="gathering-node-economy" data-economy-nodes-card="">
  {#snippet title()}
    <span class="gathering-node-economy-title" id={ids.title}
      ><i class="fas fa-mountain gathering-node-economy-icon" aria-hidden="true"></i>{text(
        'FABRICATE.Admin.Manager.Economy.NodesCard.Title',
        'Resource nodes'
      )}</span
    >
  {/snippet}
  {#snippet note()}
    <span id={ids.help}
      >{text(
        'FABRICATE.Admin.Manager.Economy.NodesCard.Help',
        'Limits how often a task can be gathered in each environment.'
      )}</span
    >
  {/snippet}
  {#snippet trailing()}
    <StatusToggle
      on={draft.enabled}
      semantics="switch"
      aria-labelledby={ids.title}
      aria-describedby={ids.help}
      data-economy-nodes-switch=""
      onclick={() => setEnabled(!draft.enabled)}
    />
  {/snippet}

  <div class="gathering-node-economy-body">
    {#if !draft.enabled}
      <Caption
        text={text(
          'FABRICATE.Admin.Manager.Economy.NodesCard.Off',
          'Tasks never run dry. Your defaults and pools are kept.'
        )}
        data-economy-nodes-off=""
      />
    {:else}
      <Caption
        text={text(
          'FABRICATE.Admin.Manager.Economy.NodesCard.On',
          'Only tasks with a node pool run out. This switch and the defaults apply to the whole system.'
        )}
        data-economy-nodes-on=""
      />
      <section
        class="gathering-node-economy-defaults"
        aria-labelledby={ids.defaults}
        data-economy-node-defaults=""
      >
        <Kicker as="span" id={ids.defaults}
          >{text(
            'FABRICATE.Admin.Manager.Economy.NodesCard.DefaultsTitle',
            'Defaults for a new pool'
          )}</Kicker
        >
        <Caption
          text={text(
            'FABRICATE.Admin.Manager.Economy.NodesCard.DefaultsHelp',
            'Copied when you add a node pool to a task. Changing them never changes a pool you already have.'
          )}
        />
        {#key systemId}
          <NodePoolFields
            {text}
            nodes={defaults}
            offerChance={false}
            commitDiceOnLeave
            onChange={editDefaults}
          />
        {/key}
        <p class="gathering-node-economy-summary" data-economy-node-summary="">
          {summary.join(' ')}
        </p>
      </section>
      <Callout
        icon="fas fa-layer-group"
        text={strip.map((line) => line.text).join(' ')}
        data-economy-node-strip={strip.map((line) => line.id).join(' ')}
      >
        {#snippet actions()}
          {#if onOpenEnvironments}
            <Button
              icon="fas fa-arrow-right"
              data-economy-node-environments=""
              onclick={onOpenEnvironments}
              >{text(
                'FABRICATE.Admin.Manager.Economy.NodesCard.GoToEnvironments',
                'Go to environments'
              )}</Button
            >
          {/if}
        {/snippet}
      </Callout>
    {/if}
    <div class="visually-hidden" role="status" aria-live="polite" data-economy-nodes-announcement>
      {announcement}
    </div>
  </div>
</InspectorCard>

<style>
  .gathering-node-economy-title {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .gathering-node-economy-icon {
    color: var(--fab-accent);
  }

  .gathering-node-economy-body,
  .gathering-node-economy-defaults {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .gathering-node-economy-summary {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.78rem;
    line-height: 1.45;
  }
</style>
