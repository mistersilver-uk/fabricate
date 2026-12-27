<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the existing `Kicker` and player `GatheringTaskRow`, shared by the task editor's Overview and Results rails; it adds no vocabulary of its own -->
<!--
  "How players see it": the draft as the player's gathering list draws it, an inert picture of
  the player's row said once in its own words. The Overview rail adds its node stepper beneath it
  as `children`; the Results rail draws it above its try-out roll, Routed with what each outcome
  yields beneath it as `children` and its own `caption`.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `row` | `playerPreviewTask`'s row \| null | required | The row the player's list would draw; none draws the heading alone. |
  | `caption` | string | the list card's own | The section's caption, said for what it holds. |
  | `children` | snippet | none | Drawn under the row. |
-->
<script>
  import Kicker from '../../../components/Kicker.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeOr } from '../../../util/localizeOr.js';
  import GatheringTaskRow from '../../gathering/GatheringTaskRow.svelte';
  import { taskRowAccessibleName } from '../../gathering/gatheringTaskRowReading.js';

  let { row, caption = '', children = undefined } = $props();
</script>

<section class="fab-stack" data-gap="2" data-gathering-task-preview-card>
  <div class="fab-stack" data-gap="1">
    <Kicker as="h3"
      >{localizeOr(
        'FABRICATE.Admin.Manager.Environment.Tasks.Preview.Heading',
        'How players see it'
      )}</Kicker
    >
    <p class="manager-gathering-task-preview-caption">
      {caption ||
        localizeOr(
          'FABRICATE.Admin.Manager.Environment.Tasks.Preview.Caption',
          "The task card in the player app's gathering list, at authored chances."
        )}
    </p>
  </div>
  {#if row}
    <!-- The row is a picture of the player's, so it is hidden from assistive technology and
         said once in the row's own words; never live, or every keystroke in Name would speak. -->
    <p class="visually-hidden" data-gathering-task-preview-spoken>
      {taskRowAccessibleName(row, localize)}
    </p>
    <div aria-hidden="true" inert data-gathering-task-preview-row>
      <GatheringTaskRow task={row} />
    </div>
  {/if}
  {@render children?.()}
</section>

<style>
  .manager-gathering-task-preview-caption {
    margin: 0;
    color: var(--fab-text-muted);
    font-size: 0.72rem;
    line-height: 1.5;
  }
</style>
