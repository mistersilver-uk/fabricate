<!--
  The gathering task's Resource node card. With resource nodes on, a task with a pool draws its
  fields (`NodePoolFields`) and the depleted-marker art, and a task without one offers Add node
  pool, which copies the system's node pool defaults into the draft. With them off it says so in
  one line, and that a stored pool is kept. Writes `nodes` whole through `onUpdateTask(patch)`, and
  `nodes: null` when the count is cleared.
-->
<script>
  import ArtPicker from '../../../components/ArtPicker.svelte';
  import Button from '../../../components/Button.svelte';
  import Caption from '../../../components/Caption.svelte';
  import { tick } from 'svelte';
  import {
    newPoolFromDefaults,
    normalizeNodeConfig,
  } from '../../../../../systems/gatheringNodeConfig.js';
  import GatheringTaskCard from './GatheringTaskCard.svelte';
  import NodePoolFields from './NodePoolFields.svelte';

  let {
    text,
    task,
    // The system's resource nodes switch and stored node pool defaults.
    nodeEconomy = null,
    onPickImagePath = null,
    onUpdateTask = () => {},
  } = $props();

  const nodesEnabled = $derived(nodeEconomy?.enabled === true);
  const nodes = $derived(task?.nodes ?? null);
  // A stored `max: 0` is still a pool: it blocks the task, and the GM can set or clear it.
  const hasPool = $derived(normalizeNodeConfig(nodes) !== null);

  function updateNodes(patch) {
    onUpdateTask({ nodes: { ...nodes, enabled: true, ...patch } });
  }
  const uid = $props.id();
  const countId = `${uid}-count`;
  const addId = `${uid}-add`;
  // Adding or removing the pool swaps the fields for the button: focus follows to what replaced
  // the focused control once it is drawn.
  let focusNext = $state(null);
  $effect(() => {
    const target =
      focusNext === 'count' && hasPool ? countId : focusNext === 'add' && !hasPool ? addId : null;
    if (!target) return;
    focusNext = null;
    tick().then(() => globalThis.document?.getElementById(target)?.focus());
  });

  /** @param {Element|null} [focusTo] Where focus is going: a control outside the card keeps it. */
  function clearPool(focusTo = null) {
    if (!focusTo || focusTo.closest('.manager-task-nodes-card')) focusNext = 'add';
    onUpdateTask({ nodes: null });
  }
  // Copied by value, so editing the draft never changes the defaults. Marker art stored without a
  // count is carried into the new pool.
  function addPool() {
    const pool = newPoolFromDefaults(nodeEconomy?.defaults ?? null);
    if (nodes?.depletedBehavior) pool.depletedBehavior = structuredClone(nodes.depletedBehavior);
    focusNext = 'count';
    onUpdateTask({ nodes: pool });
  }
  const NOTES = $derived({
    overTime: text(
      'FABRICATE.Admin.Manager.Economy.NodePool.NoteOverTime',
      'Nodes come back on their own as world time advances.'
    ),
    manual: text(
      'FABRICATE.Admin.Manager.Economy.NodePool.NoteManual',
      'Nodes only come back when you restock them by hand.'
    ),
    nonRegenerating: text(
      'FABRICATE.Admin.Manager.Economy.NodePool.NoteNever',
      "Once the nodes are gone, players can't gather this task here again."
    ),
  });

  // A placed interactable's linked Tile marker shows `swapImage` while this task's node is
  // depleted, and flips back on respawn. A Tile has no nameplate, so no postfix mode is offered.
  const depletedBehavior = $derived(nodes?.depletedBehavior || {});
  const depletedSwapImage = $derived(
    typeof depletedBehavior.swapImage === 'string' ? depletedBehavior.swapImage : ''
  );

  function updateDepletedBehavior(patch) {
    const next = { ...depletedBehavior, ...patch };
    const cleaned = {};
    if (typeof next.swapImage === 'string' && next.swapImage.trim()) {
      cleaned.swapImage = next.swapImage.trim();
    }
    updateNodes({ depletedBehavior: Object.keys(cleaned).length > 0 ? cleaned : null });
  }
  async function chooseDepletedImage() {
    if (typeof onPickImagePath !== 'function') return;
    const value = await onPickImagePath(
      depletedSwapImage || nodes?.depletedBehavior?.swapImage || ''
    );
    if (value) updateDepletedBehavior({ swapImage: value });
  }
  function clearDepletedImage() {
    updateDepletedBehavior({ swapImage: '' });
  }
  function onDepletedImageContextMenu(event) {
    // Right-click clears the art; the visible "Remove image" button covers keyboard users.
    event.preventDefault();
    event.stopPropagation();
    if (depletedSwapImage) clearDepletedImage();
  }
</script>

{#if nodesEnabled && hasPool}
  <GatheringTaskCard
    class="manager-task-nodes-card"
    title={text('FABRICATE.Admin.Manager.Economy.TaskNodesTitle', 'Resource node')}
    hint={text(
      'FABRICATE.Admin.Manager.Economy.TaskNodesHint',
      'Finite nodes for this task, depleted as it is gathered and optionally respawning over world time.'
    )}
    data-gathering-task-nodes
  >
    <NodePoolFields
      {text}
      {nodes}
      notes={NOTES}
      {countId}
      onChange={updateNodes}
      onClearCount={clearPool}
    >
      {#snippet poolExtra()}
        <div class="manager-task-depleted-behavior" data-gathering-task-depleted-behavior>
          <div class="manager-task-depleted-row">
            <div class="manager-task-drop-header-copy manager-task-depleted-copy">
              <h4>
                {text('FABRICATE.Admin.Manager.Economy.DepletedBehaviorTitle', 'Depleted marker')}
              </h4>
              <p class="manager-muted">
                {text(
                  'FABRICATE.Admin.Manager.Economy.DepletedBehaviorHint',
                  "How a placed interactable's linked marker looks once this node runs out. Restored automatically when it respawns."
                )}
              </p>
            </div>

            <ArtPicker
              class="manager-task-art"
              data-gathering-task-depleted-image-column=""
              art={depletedSwapImage}
              ariaLabel={text(
                'FABRICATE.Admin.Manager.Economy.DepletedSwapImagePick',
                'Choose depleted marker image'
              )}
              onPick={chooseDepletedImage}
              disabled={typeof onPickImagePath !== 'function'}
              onClear={clearDepletedImage}
              clearLabel={text(
                'FABRICATE.Admin.Manager.Economy.DepletedSwapImageClear',
                'Remove image'
              )}
              pickProps={{
                'data-gathering-task-depleted-image': '',
                oncontextmenu: onDepletedImageContextMenu,
              }}
              clearProps={{ 'data-gathering-task-depleted-image-clear': '' }}
            />
          </div>
        </div>
      {/snippet}
    </NodePoolFields>
  </GatheringTaskCard>
{:else}
  <GatheringTaskCard
    class="manager-task-nodes-card manager-task-nodes-hint-card"
    title={text('FABRICATE.Admin.Manager.Economy.TaskNodesTitle', 'Resource node')}
    data-gathering-task-nodes-hint={nodesEnabled ? 'no-pool' : hasPool ? 'off-kept' : 'off'}
  >
    <div class="manager-task-nodes-hint-row">
      <Caption
        icon="fas fa-circle-info"
        text={nodesEnabled
          ? text('FABRICATE.Admin.Manager.Economy.NodePool.TaskNoPool', 'This task never runs dry.')
          : hasPool
            ? text(
                'FABRICATE.Admin.Manager.Economy.NodePool.TaskNodesOffKept',
                "Resource nodes are off for this system, and this task's pool is kept. Turn them on in the system's Economy settings."
              )
            : text(
                'FABRICATE.Admin.Manager.Economy.NodePool.TaskNodesOff',
                "Resource nodes are off for this system. Turn them on in the system's Economy settings."
              )}
      />
      {#if nodesEnabled}
        <Button id={addId} icon="fas fa-plus" data-gathering-task-node-add onclick={addPool}
          >{text('FABRICATE.Admin.Manager.Economy.NodePool.AddPool', 'Add node pool')}</Button
        >
      {/if}
    </div>
  </GatheringTaskCard>
{/if}

<style>
  .manager-task-nodes-hint-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-3);
  }

  /* Depleted-behavior authoring: a sub-block of the node card. */
  .manager-task-depleted-behavior {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    padding-top: var(--fab-space-3);
    border-top: 1px solid var(--fab-border);
  }

  .manager-task-depleted-behavior h4 {
    margin: 0;
    font-size: var(--font-size-13, 0.8125rem);
  }

  /* Title and hint sit on the SAME row as the swap-image thumbnail. */
  .manager-task-depleted-row {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-3);
  }

  .manager-task-depleted-copy {
    flex: 1 1 auto;
    min-width: 0;
  }
</style>
