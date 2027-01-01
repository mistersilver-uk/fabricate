<!-- Svelte 5 runes mode -->
<!--
  The recipe detail's Tools section: one row per required tool with its availability chip, and an
  "Any one of" group for a tool that several items can satisfy, each alternative with Have or
  Missing. Every row opens the tool's details when the recipe holds an entry for it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `tools` | craftability `toolStates` | `[]` | A state with more than one `alternatives` entry is an any-one-of group. |
  | `stepId` | string | `''` | The step the tools belong to, which prefixes their details keys. |
  | `nested` | boolean | `false` | True inside a step's card. |
-->
<script>
  import Chip from '../../../components/Chip.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Well from '../../../components/Well.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { localize } from '../../../util/foundryBridge.js';
  import { statusChipTone } from '../../../util/statusChipTone.js';
  import { TOOL_ANY_ONE_OF_KEY, toolAlternativeChip } from '../../../util/toolAlternativeChip.js';
  import {
    detailsOpener,
    getItemDetailsHost,
    toolDetailsKey,
    toolSource,
  } from '../itemDetailsContext.js';
  import IoSection from './IoSection.svelte';

  let { tools = [], stepId = '', nested = false } = $props();

  const host = getItemDetailsHost();

  // A Tool, or one alternative of an any-one-of Tool, read live so its availability is never stale.
  function liveTool(toolId) {
    for (const tool of tools) {
      if (tool.toolId === toolId) return tool;
      const match = (tool.alternatives ?? []).find((option) => option.toolId === toolId);
      if (match) return match;
    }
    return null;
  }

  function toolOpener(tool) {
    const available = tool.available === true;
    return detailsOpener(host, toolDetailsKey(tool, stepId), {
      name: tool.name,
      // The name's own lower-case wording, since the state sits mid-sentence after the name.
      state: localize(
        `FABRICATE.App.Crafting.ItemDetails.${available ? 'StateAvailable' : 'StateUnavailable'}`
      ),
      source: () => {
        const live = liveTool(tool.toolId);
        return live ? toolSource(live) : null;
      },
    });
  }

  const rowProps = (tool) => {
    const open = toolOpener(tool);
    return {
      name: tool.name,
      ...resolveCraftingArt(tool.img),
      markSize: 30,
      onOpen: open ? open.open : null,
      ariaLabel: open?.label ?? '',
      openProps: open ? { 'data-details-key': toolDetailsKey(tool, stepId) } : {},
      nameClass: 'crafting-io-name',
    };
  };
</script>

{#snippet availability(tool)}
  <Chip
    density="list"
    tone={statusChipTone(tool.available ? 'success' : 'danger')}
    icon={`fas ${tool.available ? 'fa-screwdriver-wrench' : 'fa-triangle-exclamation'}`}
    >{tool.available
      ? localize('FABRICATE.App.Crafting.Io.Available')
      : localize('FABRICATE.App.Crafting.Io.Unavailable')}</Chip
  >
{/snippet}

{#snippet heldChip(option)}
  {@const chip = toolAlternativeChip(option, localize)}
  <Chip density="list" tone={statusChipTone(chip.status)}>{chip.label}</Chip>
{/snippet}

{#if tools.length > 0}
  <IoSection label={localize('FABRICATE.App.Crafting.Io.Tools')} {nested} data-io-group="tools">
    <ul class="crafting-io-tool-list">
      {#each tools as tool, index (tool.toolId ?? tool.componentId ?? `${tool.name}-${index}`)}
        <li data-io-satisfied={tool.available ? 'true' : 'false'}>
          {#if tool.alternatives?.length > 1}
            <!-- An any-one-of requirement: each alternative, and which of them the crafter holds. -->
            <Well label={localize(TOOL_ANY_ONE_OF_KEY)} data-io-tool-group="">
              <ul class="crafting-io-tool-list">
                {#each tool.alternatives as option, optionIndex (`${option.name}-${optionIndex}`)}
                  <li data-io-tool-option="" data-io-held={option.available ? 'true' : 'false'}>
                    <ListRow {...rowProps(option)}>
                      {#snippet trailing()}{@render heldChip(option)}{/snippet}
                    </ListRow>
                  </li>
                {/each}
              </ul>
            </Well>
          {:else}
            <ListRow {...rowProps(tool)}>
              {#snippet trailing()}{@render availability(tool)}{/snippet}
            </ListRow>
          {/if}
        </li>
      {/each}
    </ul>
  </IoSection>
{/if}

<style>
  .crafting-io-tool-list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }
</style>
