<!--
  A GM progressive stage, as the recipe and salvage editors wire `ProgressiveStageList`: one
  numbered stage naming its component, its DC and Edit link, and the component's
  `StageComplicationList` in the row's body. With `thresholds`, the gathering Award steps' wiring:
  each stage's text, by index, passed as `thresholdOf`.
-->
<script>
  import { format } from '../fixtureActs.js';

  let { component: Specimen, props = {}, editAriaKey, thresholds = null } = $props();

  const nameOf = (stage) =>
    (props.componentOptions ?? []).find((option) => option.id === stage.componentId)?.name;

  function ignore() {}
</script>

<Specimen
  {...props}
  itemLabel={nameOf}
  editAriaLabel={(stage) => format(editAriaKey, { name: nameOf(stage) })}
  onItemChange={ignore}
  onReorder={ignore}
  onRemove={ignore}
  onOpenComponent={ignore}
  thresholdOf={thresholds ? (_stage, index) => thresholds[index] : null}
/>
