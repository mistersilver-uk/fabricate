<!--
  A View Lab specimen, not a Fabricate surface. It raises the real Interact prompt twice through
  `InteractionPromptApp.show`: once for a companion's entry, whose label is the action, and once for
  a Tool station, as it always was. Each toast is moved into a stage of its own, whose transform
  makes the toast's fixed position resolve against the stage, so both are photographed together.
  `tests/view-lab/mount.js` mounts it for `?specimen=interaction-prompt` only.
-->
<script>
  import { InteractionPromptApp } from '../../../src/ui/InteractionPromptApp.svelte.js';

  const PROMPTS = Object.freeze([
    { behaviorRef: 'lab.kind.prompt', name: '', label: 'Read Guildhall board' },
    { behaviorRef: 'lab.tool.prompt', name: 'Forge Anvil', promptText: 'Use the forge' },
  ]);

  let stages = $state([]);

  $effect(() => {
    if (stages.length !== PROMPTS.length || stages.some((stage) => !stage)) return undefined;
    const toasts = PROMPTS.map((prompt, index) => {
      const toast = InteractionPromptApp.show(prompt);
      // The singleton removes its live toast on the next show, so this one is handed over first.
      InteractionPromptApp._instance = null;
      if (toast) stages[index].appendChild(toast);
      return toast;
    });
    return () => {
      for (const toast of toasts) toast?.remove();
    };
  });
</script>

<div class="lab-prompt-stages" data-lab-interaction-prompt>
  {#each PROMPTS as prompt, index (prompt.behaviorRef)}
    <div class="lab-prompt-stage" bind:this={stages[index]}></div>
  {/each}
</div>

<style>
  .lab-prompt-stages {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px;
  }

  /* A transform makes the stage the containing block of the toast's fixed position. */
  .lab-prompt-stage {
    position: relative;
    height: 200px;
    transform: translateZ(0);
    border: 1px dashed var(--fab-border, #444);
  }
</style>
