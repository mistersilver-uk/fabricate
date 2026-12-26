<!-- Svelte 5 runes mode -->
<!--
  The gathering task editor's Overview rail: the draft as the player's gathering list draws it, at
  authored chances, with a preview-only node count and owned-tool switches that are never written,
  the mode's note, and the environments the draft is available in.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `studio` | the task studio | required | Reads `editing`, `mode`, `system`, `rules`, `nodeEconomy`, `staminaOn`, `tools`, `components` and the environment inputs. |
  | `environmentImage` / `environmentName` | functions | required | The route model's environment readers. |

  The player's row sits inside an inert wrapper, so only the node stepper and the tool switches
  take focus.
-->
<script>
  import Callout from '../../../components/Callout.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';
  import Stepper from '../../../components/Stepper.svelte';
  import { stepperLabels } from '../../../components/stepperLabels.js';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import GatheringTaskRow from '../../gathering/GatheringTaskRow.svelte';
  import InspectorPanel from '../InspectorPanel.svelte';
  import GatheringTaskEnvironmentList from '../environment/GatheringTaskEnvironmentList.svelte';
  import { inspectorEnvironments } from '../environment/gatheringTaskInspectorModel.js';
  import {
    playerPreviewTask,
    previewModeNote,
    previewNodePool,
    previewTools,
  } from './gatheringTaskPlayerPreviewModel.js';

  let { studio, environmentImage, environmentName } = $props();

  const task = $derived(studio.editing);
  const pool = $derived(previewNodePool(task, studio.nodeEconomy));
  const tools = $derived(previewTools(task, studio.tools, studio.components));
  // Preview-only state: a node count and the tools switched off, keyed to the task they were set on.
  let nodesSet = $state(null);
  let toolsOff = $state({ taskId: null, ids: [] });
  const nodes = $derived(
    pool ? Math.min(pool.max, nodesSet?.taskId === task?.id ? nodesSet.value : pool.max) : 0
  );
  const offIds = $derived(toolsOff.taskId === task?.id ? toolsOff.ids : []);
  const row = $derived(
    playerPreviewTask({
      task,
      mode: studio.mode,
      system: studio.system,
      staminaOn: studio.staminaOn,
      pool,
      nodes,
      toolsMissing: tools.some((tool) => offIds.includes(tool.id)),
      components: studio.components,
      localize,
    })
  );
  const note = $derived(
    previewModeNote({
      mode: studio.mode,
      task,
      row,
      system: studio.system,
      rules: studio.rules,
      components: studio.components,
      text: localizeOr,
    })
  );
  const nodeLabels = $derived(
    stepperLabels(
      localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.Preview.NodesLabel',
        'Preview available nodes'
      )
    )
  );
  const environments = $derived(task ? inspectorEnvironments(task, studio) : { entries: [] });

  function setNodes(value) {
    nodesSet = { taskId: task?.id, value: Math.max(0, Math.min(pool.max, Number(value) || 0)) };
  }
  function toggleTool(id) {
    const ids = offIds.includes(id) ? offIds.filter((each) => each !== id) : [...offIds, id];
    toolsOff = { taskId: task?.id, ids };
  }
</script>

<InspectorPanel data-gathering-task-player-preview="">
  <div class="manager-gathering-task-preview">
    <section class="fab-stack" data-gap="2" data-gathering-task-preview-card>
      <div class="fab-stack" data-gap="1">
        <Kicker as="h3"
          >{localizeOr(
            'FABRICATE.Admin.Manager.Environment.Tasks.Preview.Heading',
            'How players see it'
          )}</Kicker
        >
        <p class="manager-gathering-task-preview-caption">
          {localizeOr(
            'FABRICATE.Admin.Manager.Environment.Tasks.Preview.Caption',
            "The task card in the player app's gathering list, at authored chances."
          )}
        </p>
      </div>
      {#if row}
        <div role="list" inert data-gathering-task-preview-row>
          <GatheringTaskRow task={row} />
        </div>
      {/if}
      {#if pool}
        <ListRow
          name={localizeOr(
            'FABRICATE.Admin.Manager.Environment.Tasks.Preview.NodesAvailable',
            '{current} of {max} available',
            {
              current: nodes,
              max: pool.max,
            }
          )}
          icon="fas fa-mountain"
          data-gathering-task-preview-nodes=""
        >
          {#snippet trailing()}
            <Stepper
              value={nodes}
              min={0}
              max={pool.max}
              size={26}
              ariaLabel={nodeLabels.ariaLabel}
              decrementLabel={nodeLabels.decrementLabel}
              incrementLabel={nodeLabels.incrementLabel}
              onChange={setNodes}
            />
          {/snippet}
        </ListRow>
      {/if}
    </section>

    {#if tools.length > 0}
      <section class="fab-stack" data-gap="1" data-gathering-task-preview-tools>
        <Kicker as="h3"
          >{localizeOr(
            'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OwnedTools',
            'Owned tools'
          )}</Kicker
        >
        {#each tools as tool (tool.id)}
          <ListRow
            name={tool.name}
            art={tool.img}
            icon="fas fa-screwdriver-wrench"
            data-gathering-task-preview-tool={tool.id}
          >
            {#snippet trailing()}
              <StatusToggle
                semantics="switch"
                on={!offIds.includes(tool.id)}
                ariaLabel={localizeOr(
                  'FABRICATE.Admin.Manager.Environment.Tasks.Preview.OwnsTool',
                  'The character has {name}',
                  {
                    name: tool.name,
                  }
                )}
                onclick={() => toggleTool(tool.id)}
              />
            {/snippet}
          </ListRow>
        {/each}
      </section>
    {/if}

    {#if note}
      <Callout tone="info" text={note} data-gathering-task-preview-note={studio.mode} />
    {/if}

    {#if task}
      <GatheringTaskEnvironmentList
        heading={localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Preview.AvailableIn',
          'Available in'
        )}
        entries={environments.entries}
        emptyHint={localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Browse.NoEnvironments',
          'No environment includes this task.'
        )}
        {environmentImage}
        {environmentName}
      />
    {/if}
  </div>
</InspectorPanel>

<style>
  .manager-gathering-task-preview {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-4);
  }

  .manager-gathering-task-preview-caption {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.72rem;
    line-height: 1.5;
  }
</style>
