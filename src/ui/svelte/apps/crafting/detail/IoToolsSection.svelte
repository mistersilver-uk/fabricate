<!-- Svelte 5 runes mode -->
<!--
  The recipe detail's Tools section: one row per required tool with its availability chip, marked
  with a check or a cross, and an
  "Any one of" group for a tool that several items can satisfy, each alternative with Have or
  Missing. An alternative needing several tools together is an "All of these together" well of
  one row per tool, each with its own Have or Missing, under the option's overall one. Every row
  opens the tool's details when the recipe holds an entry for it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `tools` | craftability `toolStates` | `[]` | A state with more than one `alternatives` entry is an any-one-of group; an alternative carrying `members` is several tools needed together. |
  | `stepId` | string | `''` | The step the tools belong to, which prefixes their details keys. |
  | `nested` | boolean | `false` | True inside a step's card. |
-->
<script>
  import Chip from '../../../components/Chip.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Well from '../../../components/Well.svelte';
  import { ALL_OF_GLYPH, joinAllOfNames } from '../../../../presenters/allOfJoin.js';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { localize } from '../../../util/foundryBridge.js';
  import { statusChipTone } from '../../../util/statusChipTone.js';
  import {
    TOOL_ALL_OF_KEY,
    TOOL_ANY_ONE_OF_KEY,
    toolAlternativeChip,
  } from '../../../util/toolAlternativeChip.js';
  import {
    detailsOpener,
    getItemDetailsHost,
    toolDetailsKey,
    toolSource,
  } from '../itemDetailsContext.js';
  import IoSection from './IoSection.svelte';

  let { tools = [], stepId = '', nested = false } = $props();

  // One requirement that is a group of several options is the whole section's question, so the
  // heading asks it and the options sit directly in the card.
  const soleGroup = $derived(tools.length === 1 && tools[0]?.alternatives?.length > 1);
  const sectionLabel = $derived(
    localize(
      soleGroup ? 'FABRICATE.App.Crafting.Io.ToolsAnyOfOne' : 'FABRICATE.App.Crafting.Io.Tools'
    )
  );
  const setName = (option) =>
    localize('FABRICATE.App.Crafting.Io.AllOfTogetherNamed', {
      names: joinAllOfNames(
        option.members.map((member) => member.name),
        (key, _fallback, data) => localize(key, data)
      ),
    });

  const host = getItemDetailsHost();

  // A Tool, or one alternative of an any-one-of Tool, read live so its availability is never stale.
  function liveTool(toolId) {
    for (const tool of tools) {
      if (tool.toolId === toolId) return tool;
      for (const option of tool.alternatives ?? []) {
        if (option.toolId === toolId) return option;
        const member = (option.members ?? []).find((part) => part.toolId === toolId);
        if (member) return member;
      }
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
</script>

{#snippet availability(tool)}
  <Chip
    density="list"
    tone={statusChipTone(tool.available ? 'success' : 'danger')}
    icon={`fas ${tool.available ? 'fa-check' : 'fa-xmark'}`}
    >{tool.available
      ? localize('FABRICATE.App.Crafting.Io.Available')
      : localize('FABRICATE.App.Crafting.Io.Unavailable')}</Chip
  >
{/snippet}

{#snippet heldChip(option)}
  {@const chip = toolAlternativeChip(option, localize)}
  <Chip
    density="list"
    tone={statusChipTone(chip.status)}
    icon={`fas ${option.available ? 'fa-check' : 'fa-xmark'}`}>{chip.label}</Chip
  >
{/snippet}

{#snippet pair(option)}
  <Well
    role="group"
    aria-label={setName(option)}
    data-io-tool-pair=""
    data-io-held={option.available ? 'true' : 'false'}
  >
    <div class="crafting-io-pair-head">
      <i class={ALL_OF_GLYPH} aria-hidden="true"></i>
      <span>{localize(TOOL_ALL_OF_KEY)}</span>
      <span class="crafting-io-pair-state">{@render heldChip(option)}</span>
    </div>
    <ul class="crafting-io-tool-list">
      {#each option.members as member, memberIndex (`${member.name}-${memberIndex}`)}
        <li data-io-tool-member="" data-io-held={member.available ? 'true' : 'false'}>
          {@render row(member, heldChip)}
        </li>
      {/each}
    </ul>
  </Well>
{/snippet}

{#snippet options(tool)}
  {#each tool.alternatives as option, optionIndex (`${option.name}-${optionIndex}`)}
    <li data-io-tool-option="" data-io-held={option.available ? 'true' : 'false'}>
      {#if option.members?.length > 1}
        {@render pair(option)}
      {:else}
        {@render row(option, heldChip)}
      {/if}
    </li>
  {/each}
{/snippet}

{#snippet row(tool, chip)}
  {@const open = toolOpener(tool)}
  {@const mark = resolveCraftingArt(tool.img)}
  <ListRow
    name={tool.name}
    art={mark.art}
    icon={mark.icon}
    markSize={30}
    onOpen={open?.open ?? null}
    ariaLabel={open?.label ?? ''}
    openProps={{ 'data-details-key': open ? toolDetailsKey(tool, stepId) : undefined }}
    nameClass="crafting-io-name"
  >
    {#snippet trailing()}{@render chip(tool)}{/snippet}
  </ListRow>
{/snippet}

{#if tools.length > 0}
  <IoSection label={sectionLabel} {nested} group="tools">
    {#if soleGroup}
      <div data-io-satisfied={tools[0].available ? 'true' : 'false'}>
        <ul class="crafting-io-tool-list" data-io-tool-group="">
          {@render options(tools[0])}
        </ul>
      </div>
    {:else}
      <ul class="crafting-io-tool-list">
        {#each tools as tool, index (tool.toolId ?? tool.componentId ?? `${tool.name}-${index}`)}
          <li data-io-satisfied={tool.available ? 'true' : 'false'}>
            {#if tool.alternatives?.length > 1}
              <!-- An any-one-of requirement: each alternative, and which of them the crafter holds. -->
              <Well label={localize(TOOL_ANY_ONE_OF_KEY)} data-io-tool-group="">
                <ul class="crafting-io-tool-list">
                  {@render options(tool)}
                </ul>
              </Well>
            {:else}
              {@render row(tool, availability)}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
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

  .crafting-io-pair-head {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    margin-bottom: var(--fab-space-2);
    font-size: 11px;
    color: var(--fab-text-secondary);
  }

  .crafting-io-pair-head > i {
    font-size: 10px;
  }

  .crafting-io-pair-state {
    margin-inline-start: auto;
  }
</style>
