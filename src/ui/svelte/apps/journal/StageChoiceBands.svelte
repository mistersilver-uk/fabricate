<!--
  An unstarted Journal stage's Choose one bands, one per band group in authored order; a pick
  writes that group's option override.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `bands` | `stageBands` output | `[]` | Each band's options carry the stage report per part. |
  | `locked` | boolean | `false` | Draws every band as an inert record. |
  | `busy` | boolean | `false` | A command is pending: the bands stay drawn as choices and ignore presses. |

  Callbacks:
  - `onChoose(groupId, optionIndex)` — a frame was pressed; the caller writes the override.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import { choiceBandFrames } from '../../../presenters/choiceBandFrames.js';
  import ChoiceBand from '../../components/ChoiceBand.svelte';
  import { tintOf } from './stageRequirements.js';

  let { bands = [], locked = false, busy = false, onChoose = null } = $props();

  const artOf = (part) => ({
    art: part?.img ?? '',
    icon: part?.icon ?? 'fas fa-circle',
    tint: tintOf(part?.colorToken),
  });
</script>

{#each bands as choice (choice.groupId)}
  {@const band = choiceBandFrames(choice, { artOf, locked })}
  <ChoiceBand
    frames={band.frames}
    chosenId={band.chosenId}
    {locked}
    {busy}
    label={band.title}
    hint={locked ? '' : localize('FABRICATE.App.Crafting.Band.Hint')}
    orLabel={localize('FABRICATE.App.Crafting.Band.Or')}
    onChange={(frameId) => onChoose?.(choice.groupId, Number(frameId))}
    data-journal-stage-band={choice.groupId}
  />
{/each}
