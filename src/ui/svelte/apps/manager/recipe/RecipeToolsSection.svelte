<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of ChoiceGroup, PickerRow and KindAdder that the recipe and gathering task editors share -->
<!--
  The required-tools section of one recipe scope (the recipe, one step, an ingredient set, or the
  multi-step global card). Each requirement is a `ChoiceGroup` of `tool` options, the Ingredients
  tab's picker rows: a bare row names one Tool, and its `or…` turns it into an `Any one of` box
  whose alternatives the crafter may satisfy with any one Tool, and whose `and…` turns an
  alternative into an `All of` box of Tools needed together. Tool behavior belongs to Tool Studio,
  so a row carries identity only.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `toolIds` / `toolAlternatives` | `string[]` / `[{ id, toolIds, allOf? }]` | `[]` | the scope's single Tools and its any-one-of groups, each alternative a Tool or an `allOf` entry of Tools needed together |
  | `toolsLibrary` | the system's Tools | `[]` | what a row may name |
  | `heading` | localized string | `''` | a Kicker above the rows (the step-scoped instances) |
  | `idPrefix` | string | `''` | namespaces the `data-recipe-section` marker |
  | `scopeKey` | string | `''` | names the recipe the scope belongs to; with `idPrefix` it names the scope, and a change drops the rows still being named |
  | `emptyLabel` / `addLabel` | localized strings | `''` | the context's empty copy and adder label |
  | `anyOneOfHint` | localized string | `''` | the group header's words; empty reads the crafter's |
  | `disclosure` | `{ map, components, recipeName, onChange(toolId, disclosure) }` \| `null` | `null` | the recipe's `toolDisclosures` and what its rows' "What players see" controls need; `null` draws none |
  | `onChange(patch)` | function | no-op | the scope's next `{ toolIds, toolAlternatives }` |

  A row still choosing its Tool is not data: `toolRequirementRows.js` holds it in `pending`.
-->
<script>
  import { tick } from 'svelte';

  import { ingredientOffer } from '../../../../presenters/ingredientOffer.js';
  import ChoiceGroup from '../../../components/ChoiceGroup.svelte';
  import ChoiceGroupAllOf from '../../../components/ChoiceGroupAllOf.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import KindAdder from '../../../components/KindAdder.svelte';
  import { randomId } from '../../../../../utils/randomId.js';
  import DisclosureControls from './DisclosureControls.svelte';
  import { toolSubject } from './toolDisclosureSubject.js';
  import { localize } from '../../../util/foundryBridge.js';

  import {
    editToolRequirement,
    firstNamedTool,
    groupHoldsTool,
    isPairOption,
    removeToolRequirement,
    toolRequirementGroups,
    usedToolIds,
    withNewToolRow,
  } from './toolRequirementRows.js';

  let {
    toolIds = [],
    toolAlternatives = [],
    toolsLibrary = [],
    emptyLabel = '',
    addLabel = '',
    anyOneOfHint = '',
    heading = '',
    disclosure = null,
    onChange = () => {},
    idPrefix = '',
    scopeKey = '',
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const addToolLabel = $derived(
    addLabel || text('FABRICATE.Admin.Manager.Recipe.AddTool', 'Add tool')
  );
  const emptyToolLabel = $derived(
    emptyLabel || text('FABRICATE.Admin.Manager.Recipe.ToolsEmptyPanel', 'No tools required.')
  );

  // Display precedence, per `data-models` `## Tool` requirement 13 and mirroring
  // `toolStudio.js`'s `toolDisplayName`/`toolDisplayImage`: authored label, then the
  // registration display SNAPSHOT (`name`/`img`), then the linked managed component,
  // then the fallback. The snapshot rung is load-bearing — a first-class item-sourced
  // tool carries `componentId: null`, so a component-only resolver renders
  // "Unnamed tool" and the item-bag sentinel for a fully-populated tool.
  // `componentName`/`componentImg` arrive pre-flattened from `recipeToolsLibrary`, so
  // this re-derives the canonical ordering rather than importing the helper; the shared
  // precedence table in `tests/helpers/toolDisplayPrecedenceCases.js` pins them equal.
  function toolDisplayLabel(tool) {
    return (
      String(tool?.label || '').trim() ||
      tool?.name ||
      tool?.componentName ||
      text('FABRICATE.Admin.Manager.Recipe.UnnamedTool', 'Unnamed tool')
    );
  }

  const scope = $derived({ toolIds, toolAlternatives });
  let pending = $state({});
  // The rows being named hold Tool ids, so they belong to one scope and never follow a component
  // reused for another.
  let heldScope = `${scopeKey}|${idPrefix}`;
  $effect.pre(() => {
    const next = `${scopeKey}|${idPrefix}`;
    if (next === heldScope) return;
    heldScope = next;
    pending = {};
  });
  let announced = $state('');
  // Cleared first, so the same message twice is a change the region says again.
  async function announce(message) {
    announced = '';
    await tick();
    announced = message;
  }
  let root = $state(null);

  // A Tool another row of the scope holds is not offered again; the row holding it still names it.
  const toolOptions = $derived.by(() => {
    const used = usedToolIds(scope, pending);
    return (toolsLibrary || []).map((tool) => ({
      id: tool.id,
      name: toolDisplayLabel(tool),
      img: tool.img || tool.componentImg || 'icons/svg/item-bag.svg',
      offered: !used.has(tool.id),
    }));
  });
  const offer = $derived(
    ingredientOffer({ toolOptions, kindsAllowed: ['tool'], currencyEnabled: false })
  );
  const groups = $derived(toolRequirementGroups(scope, pending));

  // An edit that re-files a requirement (a group down to one Tool, a single grown into a group)
  // remounts its card elsewhere, so focus follows it to the card now holding its first Tool.
  async function edit(id, next) {
    const hadSet = groups.find((group) => group.id === id)?.options.some(isPairOption);
    const result = editToolRequirement(scope, pending, id, next, randomId);
    if (Array.isArray(next) && next.length > 0) {
      void announce(
        text(
          'FABRICATE.Admin.Manager.Recipe.AllOf.ToolSplit',
          'The {count} tools are now needed on their own.'
        ).replace('{count}', String(next.length))
      );
    }
    pending = result.pending;
    onChange(result.patch);
    const kept = firstNamedTool(next);
    const after = toolRequirementGroups(result.patch, result.pending);
    if (!kept || after.some((group) => group.id === id)) return;
    const holder = after.find((group) => groupHoldsTool(group, kept));
    // A set dissolved into its last Tool leaves the card, so its announcement is said here.
    if (hadSet && !Array.isArray(next) && !next.options?.some(isPairOption)) {
      const tool = (toolsLibrary || []).find((entry) => entry.id === kept);
      void announce(
        text(
          'FABRICATE.Admin.Manager.Recipe.AllOf.ToolDissolvedLone',
          'This now needs only {name}.'
        ).replace('{name}', tool ? toolDisplayLabel(tool) : kept)
      );
    }
    await tick();
    root?.querySelector(`[data-recipe-group-id="${holder?.id}"]`)?.focus();
  }

  // Removing a requirement removes its card, so focus moves to the one taking its place, else the
  // one before, else the adder.
  async function removeRequirement(id) {
    const at = groups.findIndex((group) => group.id === id);
    const result = removeToolRequirement(scope, pending, id);
    pending = result.pending;
    onChange(result.patch);
    await tick();
    const cards = root?.querySelectorAll('[data-recipe-group-id]') ?? [];
    const next = cards[Math.min(at, cards.length - 1)] ?? root?.querySelector('[data-recipe-add]');
    next?.focus();
  }

  let rows = 0;
  async function addRow() {
    rows += 1;
    pending = withNewToolRow(pending, `${Date.now()}-${rows}`);
    await tick();
    const searches = root?.querySelectorAll('[data-recipe-option-search]');
    searches?.[searches.length - 1]?.focus();
  }
</script>

{#snippet disclosureOf(entry)}
  {@const subject = toolSubject(entry, toolsLibrary, disclosure.components, toolDisplayLabel)}
  <DisclosureControls
    {subject}
    disclosure={subject ? (disclosure.map?.[subject.id] ?? null) : null}
    recipeName={disclosure.recipeName}
    onChange={(next) => disclosure.onChange(subject.id, next)}
  />
{/snippet}

<div class="manager-recipe-tools-section" data-recipe-section={`${idPrefix}tools`} bind:this={root}>
  <span class="visually-hidden" role="status" data-recipe-tools-announce>{announced}</span>
  {#if heading}
    <Kicker data-recipe-tools-heading="">{heading}</Kicker>
    <p class="manager-muted manager-recipe-tools-hint" data-recipe-tools-hint>
      {text(
        'FABRICATE.Admin.Manager.Recipe.ToolsOrHint',
        'Use “or…” when any one of several tools will do, and “and…” when tools are needed together.'
      )}
    </p>
  {/if}
  {#if groups.length === 0}
    <EmptyState
      compact
      icon="fas fa-screwdriver-wrench"
      title={emptyToolLabel}
      data-recipe-tools-empty
    />
  {/if}
  {#each groups as group (group.id)}
    <ChoiceGroup
      {group}
      {offer}
      anyOneOfHint={anyOneOfHint ||
        text(
          'FABRICATE.Admin.Manager.Recipe.AnyOneOfToolsHint',
          'crafter needs any one of these tools'
        )}
      orHint={text(
        'FABRICATE.Admin.Manager.Recipe.OrToolHint',
        'Accept another tool in place of this one.'
      )}
      allowAllOf
      {announce}
      allOfBox={ChoiceGroupAllOf}
      subjectControls={disclosure ? disclosureOf : null}
      onChange={(next) => edit(group.id, next)}
      onRemove={() => removeRequirement(group.id)}
    />
  {/each}
  <span class="manager-recipe-requirement-adds">
    <KindAdder
      kinds={['tool']}
      label={addToolLabel}
      ariaLabel={addToolLabel}
      heading={addToolLabel}
      hook="tool"
      triggerHook="tool"
      onAdd={addRow}
    />
  </span>
</div>
