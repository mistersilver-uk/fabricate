<!-- Svelte 5 runes mode -->
<!--
  ShoppingList is the default right-column body: an acquisition planner. It always
  shows three summary cards (planned recipes / missing components / unavailable
  tools), then either an empty state or three cards — the recipe queue (left-click a
  row to add one, right-click to remove one, × to drop it), the components still to
  acquire (missing ingredients + missing essences only), and the tools to acquire or
  repair. Fully-owned components never appear.
-->
<script>
  import IconButton from '../../components/IconButton.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Button from '../../components/Button.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../util/craftingArtResolution.js';
  import { normalizeEssenceIcon } from '../../util/essenceIcons.js';
  import { localize } from '../../util/foundryBridge.js';
  import StatBox from '../../components/StatBox.svelte';
  import Kicker from '../../components/Kicker.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import Chip from '../../components/Chip.svelte';
  import Well from '../../components/Well.svelte';

  let {
    aggregate = null,
    entries = [],
    onIncrement = null,
    onDecrement = null,
    onRemove = null,
    onClear = null,
  } = $props();

  const queued = $derived(Array.isArray(entries) ? entries : []);
  const isEmpty = $derived(queued.length === 0);

  const ingredients = $derived(Array.isArray(aggregate?.ingredients) ? aggregate.ingredients : []);
  const essences = $derived(Array.isArray(aggregate?.essences) ? aggregate.essences : []);
  const tools = $derived(Array.isArray(aggregate?.tools) ? aggregate.tools : []);

  function displayName(value, fallback) {
    return typeof value === 'string' && value.trim() ? value : (fallback ?? '');
  }

  // Missing ingredient components + missing essences, folded into one acquire list.
  // Only shortfalls appear (satisfied entries drop out entirely).
  //
  // Every row's `key` is the one the aggregator stamped. It is not re-derived here: a coarser
  // identity rule would collapse two entries the aggregator deliberately kept apart — a
  // currency cost and a same-description item — onto one key, and Svelte answers a repeated
  // `{#each}` key with `each_key_duplicate`, thrown in the production branch too. With no
  // `<svelte:boundary>` anywhere under `src/`, that takes down the whole crafting app, not
  // the row.
  const acquireComponents = $derived(
    [
      ...ingredients.filter((ing) => ing?.satisfied !== true).map(ingredientRow),
      ...essences.filter((ess) => ess?.satisfied !== true).map(essenceRow),
    ].map(keyed)
  );

  // The last-resort key for a hand-built aggregate that carries none. Positional, so it is
  // NOT a second identity rule: it only guarantees uniqueness across the folded list, and
  // the `row:` namespace cannot collide with any stamped key (`cid:`/`uuid:`/`cur:`/
  // `desc:`/`ess:`). A wrong key costs DOM identity across a reorder; a duplicate one costs
  // the app.
  function keyed(row, index) {
    return row.key ? row : { ...row, key: `row:${index}` };
  }

  function ingredientRow(ing) {
    return {
      key: ing.key ?? null,
      name: displayName(ing.name, ing.description),
      img: ing.img ?? null,
      isEssence: ing.isEssence === true,
      icon: ing.icon ?? null,
      // A currency cost. `have`/`need` are carried for shape parity with every other row
      // but must not be rendered for one: `have` is the evaluation's placeholder, so the
      // shared ratio chip would read "0 / 100 owned" in the danger tone for a player who
      // simply cannot pay — asserting a coin balance nobody measured.
      isCurrency: ing.isCurrency === true,
      have: ing.have ?? 0,
      need: ing.totalNeed ?? 0,
      chip: ingredientChip(ing),
      // Whether this row is a shortfall Fabricate can actually ASSERT — see the summary
      // count below.
      assertedShortfall: isAssertedShortfall(ing),
    };
  }

  function essenceRow(ess) {
    return {
      key: ess.key ?? null,
      name: displayName(ess.name, ess.type),
      icon: ess.icon ?? null,
      isEssence: true,
      isCurrency: false,
      have: ess.have ?? 0,
      need: ess.totalNeed ?? 0,
      chip: ratioChip(ess.have ?? 0, ess.totalNeed ?? 0),
      assertedShortfall: true,
    };
  }

  // The aggregator's stamped key here too, for the same reason: two nameless tools keyed
  // `tool:undefined` alike under the rule this list used to re-derive.
  const acquireTools = $derived(
    tools
      .filter((tool) => tool?.available !== true)
      .map((tool) => ({
        key: tool.key ?? null,
        name: tool.name ?? '',
        img: tool.img ?? null,
        needsRepair: tool.needsRepair === true,
      }))
      .map(keyed)
  );

  const plannedRecipes = $derived(queued.length);
  // Counts the rows Fabricate can assert a shortfall for, which is what the card's label
  // ("Missing components") and its red `is-alert` tone both claim. The two
  // currency rows that carry no verdict are excluded: a cost blocked by the world's
  // currency setup is not something the player can go and acquire — nothing they buy
  // clears it — and a multi-craft aggregate whose affordability was never checked is not
  // a shortfall anyone measured. Both still render below, tone-warning and tone-neutral
  // respectively, so the requirement is visible without being counted as the player's
  // debt. A genuinely unaffordable cost does count: that shortfall is real and measured.
  const missingComponentsCount = $derived(
    acquireComponents.filter((row) => row.assertedShortfall).length
  );
  const unavailableToolsCount = $derived(acquireTools.length);

  function ratioChip(have, need) {
    return {
      mode: 'ratio',
      tone: 'danger',
      label: localize('FABRICATE.App.Crafting.Shopping.Owned', { have, need }),
      title: null,
    };
  }

  // A currency row's NAME is already the whole cost ("100 gp"), so its chip never states a
  // balance or a price — only which of three things is true of it. Decided by
  // the aggregator's own fields, never re-derived here.
  //
  //  1. the world's currency setup cannot resolve the cost at all. That is not the
  //     player's fault and not an affordability shortfall, so it is a warning naming the
  //     reason on hover — telling a solvent player "Can't afford" would be false;
  //  2. the queue spends this cost more than once. Only a SINGLE craft's affordability was
  //     ever checked, so the row states how many times the cost recurs and withholds the
  //     verdict entirely rather than inventing a red or a green;
  //  3. a checked, genuine shortfall.
  function currencyChip(ing) {
    if (ing.issue) {
      return {
        mode: 'currency-unavailable',
        tone: 'warning',
        label: localize('FABRICATE.App.Crafting.Shopping.CurrencyUnavailable'),
        title: ing.issue,
      };
    }
    if (ing.affordabilityChecked === false) {
      const count = ing.costRepeats ?? 1;
      return {
        mode: 'currency-unchecked',
        tone: 'neutral',
        label: localize('FABRICATE.App.Crafting.Shopping.CurrencyRepeats', { count }),
        title: localize('FABRICATE.App.Crafting.Shopping.CurrencyRepeatsHint', { count }),
      };
    }
    return {
      mode: 'currency',
      tone: 'danger',
      label: localize('FABRICATE.App.Crafting.Shopping.CurrencyShort'),
      title: null,
    };
  }

  function ingredientChip(ing) {
    if (ing.isCurrency !== true) return ratioChip(ing.have ?? 0, ing.totalNeed ?? 0);
    return currencyChip(ing);
  }

  // A row Fabricate can state a shortfall for. The two verdict-less currency states are
  // not shortfalls: one is a GM setup problem, the other is a question nobody answered.
  function isAssertedShortfall(ing) {
    if (ing.isCurrency !== true) return true;
    return !ing.issue && ing.affordabilityChecked !== false;
  }

  function onEntryContext(recipeId, event) {
    event.preventDefault();
    onDecrement?.(recipeId);
  }
  // No `stopPropagation`: the × is a SIBLING of the row's activation button, not a
  // descendant of it, so a click here was never on its way to the increment handler.
  // (It was, back when the whole `<li>` carried `onclick`.)
  function onEntryRemove(recipeId) {
    onRemove?.(recipeId);
  }
</script>

<section class="crafting-shopping" data-crafting-shopping>
  <header class="crafting-shopping-head">
    <p class="crafting-shopping-title">{localize('FABRICATE.App.Crafting.Shopping.Title')}</p>
    {#if !isEmpty}
      <Button role="ghost" class="crafting-shopping-clear" onclick={() => onClear?.()}>
        {localize('FABRICATE.App.Crafting.Shopping.Clear')}
      </Button>
    {/if}
  </header>

  <div class="crafting-shopping-summary" data-shopping-summary>
    <StatBox
      value={plannedRecipes}
      label={localize('FABRICATE.App.Crafting.Shopping.PlannedRecipes')}
      icon="fas fa-scroll"
      data-summary="recipes"
    />
    <StatBox
      value={missingComponentsCount}
      label={localize('FABRICATE.App.Crafting.Shopping.MissingComponents')}
      icon="fas fa-cubes"
      tone={missingComponentsCount > 0 ? 'danger' : 'default'}
      data-summary="components"
    />
    <StatBox
      value={unavailableToolsCount}
      label={localize('FABRICATE.App.Crafting.Shopping.UnavailableTools')}
      icon="fas fa-screwdriver-wrench"
      tone={unavailableToolsCount > 0 ? 'danger' : 'default'}
      data-summary="tools"
    />
  </div>

  {#if isEmpty}
    <!--
      The pane's fill is the caller's, the panel is the primitive's. This is not a one-line
      note: it is a glyph over a centred sentence standing in for the whole planner column,
      which is the same rendered shape as the inventory inspector's no-selection pane and takes
      the same answer. `EmptyState` is padding-driven and declares no height; its `fill` prop
      stretches the panel itself and `contextClass`, "whose rules live in the global sheet",
      would put a player-view fill in `styles/fabricate.css`, and neither centres the panel in
      a growing slot. So `.crafting-shopping-empty` is a
      caller-owned wrapper declaring the fill and the centring and nothing else.

      The hook sits on the wrapper, so it renders `data-crafting-shopping-empty=""` rather than
      the `="true"` a bare hook on the `<EmptyState>` tag renders.
    -->
    <div class="crafting-shopping-empty" data-crafting-shopping-empty>
      <EmptyState
        icon="fas fa-cart-shopping"
        title={localize('FABRICATE.App.Crafting.Shopping.Empty')}
      />
    </div>
  {:else}
    <div class="crafting-shopping-scroll">
      <InspectorCard class="crafting-shopping-card">
        <Kicker as="p">
          {localize('FABRICATE.App.Crafting.Shopping.RecipesTitle')}
        </Kicker>
        <ul class="crafting-shopping-queue">
          {#each queued as entry (entry.recipeId)}
            <!--
              The row stays a real `listitem` nesting a real `<button>` for the increment action;
              it is not itself a button because it also holds the remove `<button>`, and Svelte's
              `createElement` DOM never gets the HTML parser's correction of that nesting.
              `oncontextmenu` stays on the `<li>` so right-clicking anywhere on the row, the ×
              included, decrements.
            -->
            <li oncontextmenu={(event) => onEntryContext(entry.recipeId, event)}>
              <Well flush>
                <div class="crafting-shopping-entry">
                  <button
                    type="button"
                    class="crafting-shopping-entry-main"
                    data-shopping-entry={entry.recipeId}
                    title={entry.name}
                    onclick={() => onIncrement?.(entry.recipeId)}
                  >
                    <Medallion {...resolveCraftingArt(entry.img)} alt="" size={26} />
                    <span class="crafting-shopping-entry-name">{entry.name}</span>
                    <span class="crafting-shopping-entry-qty">×{entry.quantity}</span>
                  </button>
                  <IconButton
                    role="ghost"
                    class="crafting-shopping-remove"
                    ariaLabel={localize('FABRICATE.App.Crafting.Shopping.Remove')}
                    onclick={() => onEntryRemove(entry.recipeId)}
                    icon="fas fa-xmark"
                  />
                </div>
              </Well>
            </li>
          {/each}
        </ul>
      </InspectorCard>

      {#if acquireComponents.length > 0}
        <InspectorCard class="crafting-shopping-card" data-shopping-acquire-components="">
          <Kicker as="p">
            {localize('FABRICATE.App.Crafting.Shopping.AcquireComponents')}
          </Kicker>
          <ul class="crafting-shopping-acquire">
            {#each acquireComponents as row (row.key)}
              <li class="crafting-shopping-acquire-row">
                <Well
                  ><div class="crafting-shopping-acquire-line">
                    {#if row.isEssence}
                      <Medallion icon={normalizeEssenceIcon(row.icon)} size={26} glyph={11} />
                    {:else}
                      <Medallion {...resolveCraftingArt(row.img)} alt="" size={26} />
                    {/if}
                    <span class="crafting-shopping-acquire-name" title={row.name}>{row.name}</span>
                    <Chip
                      density="list"
                      emphasis="solid"
                      tone={row.chip.tone}
                      data-shopping-chip={row.chip.mode}
                      title={row.chip.title}>{row.chip.label}</Chip
                    >
                  </div></Well
                >
              </li>
            {/each}
          </ul>
        </InspectorCard>
      {/if}

      {#if acquireTools.length > 0}
        <InspectorCard class="crafting-shopping-card" data-shopping-acquire-tools="">
          <Kicker as="p">
            {localize('FABRICATE.App.Crafting.Shopping.AcquireTools')}
          </Kicker>
          <ul class="crafting-shopping-acquire">
            {#each acquireTools as tool (tool.key)}
              <li class="crafting-shopping-acquire-row">
                <Well
                  ><div class="crafting-shopping-acquire-line">
                    <Medallion {...resolveCraftingArt(tool.img)} alt="" size={26} />
                    <span class="crafting-shopping-acquire-name" title={tool.name}>{tool.name}</span
                    >
                    <span
                      class={`crafting-shopping-chip ${tool.needsRepair ? 'tone-warning' : 'tone-danger'}`}
                      data-shopping-tool-mode={tool.needsRepair ? 'repair' : 'acquire'}
                    >
                      <i
                        class={`fas ${tool.needsRepair ? 'fa-wrench' : 'fa-cart-plus'}`}
                        aria-hidden="true"
                      ></i>
                      {tool.needsRepair
                        ? localize('FABRICATE.App.Crafting.Shopping.Repair')
                        : localize('FABRICATE.App.Crafting.Shopping.Acquire')}
                    </span>
                  </div></Well
                >
              </li>
            {/each}
          </ul>
        </InspectorCard>
      {/if}
    </div>
  {/if}
</section>

<style>
  .crafting-shopping {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
    padding: var(--fab-space-4);
    box-sizing: border-box;
  }

  .crafting-shopping-head {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--fab-space-2);
  }

  .crafting-shopping-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
  }

  /* The grid the three always-visible summary cards sit in. Each card is a `<StatBox>`
     and owns its own box, figure and label; this rule owns only the grid. */
  .crafting-shopping-summary {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--fab-space-2);
  }

  /* THE WRAPPER ONLY: the fill and the centring the planner column needs, and nothing about
     the glyph, the type or the ink — those belong to the panel nested inside it now. */
  .crafting-shopping-empty {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--fab-space-4);
  }

  /* The card stack scrolls; the header + summary stay pinned above it. */
  .crafting-shopping-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    padding-right: var(--fab-space-2xs);
  }

  .crafting-shopping-queue,
  .crafting-shopping-acquire {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-chip);
  }

  /* The row's own padding moved INSIDE the activation button, so the whole padded area
     stays clickable rather than shrinking the target by the 4px/6px band. The `×` is a
     SIBLING of that button, not a descendant, so the right edge is restored here —
     without it the `×` would sit flush against the row border. */
  .crafting-shopping-entry {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    padding: 0 var(--fab-space-chip) 0 0;
    border-radius: 9px;
  }

  .crafting-shopping-entry:hover {
    background: var(--fab-surface-raised);
  }

  /* Both elements are in this template, so the compiler can see this `:has()` and keeps
     it — unlike a `:has()` reaching across a component boundary, which it prunes. */
  .crafting-shopping-entry:has(.crafting-shopping-entry-main:focus-visible) {
    outline: 2px solid var(--fab-accent);
    outline-offset: -2px;
  }

  /*
    The row's activation target. Foundry's `@layer elements.forms` paints every `<button>`
    with its own background, border, fixed `--button-size` height and an explicit 14px
    Signika face, so all of that is reset here. A scoped block is the right home for it:
    `css: 'injected'` emits these rules UNLAYERED, and an unlayered rule beats a layered
    one whatever the specificity. (The comment above `.manager-access-row` in
    `styles/fabricate.css` says a scoped override is unreliable against Foundry's `button`
    rule. `button.manager-chip` in `ChipFrame.svelte` is the shipped counter-example;
    moving this to the global sheet would also drag the whole theme screenshot scope in.)

    Named reasons for the non-obvious declarations:
     - `background`/`border` — Foundry paints BOTH, so unreset this draws a boxed button
       inside the row's own border and surface.
     - `flex: 1 1 auto; min-width: 0` — as a flex child of the `<li>`. Without it the
       button shrink-wraps, the `×` unpins from the right edge, and the name's ellipsis
       truncation stops working.
     - `text-align: left` — buttons carry the UA's `text-align: center`, which
       `appearance: none` does not clear; it would inherit into the flex-grown name.
     - the four font longhands — Foundry's `@layer reset` sets `font: inherit` on buttons,
       but `elements.forms` overrides it with an explicit 14px Signika and the later layer
       wins regardless of specificity. `.crafting-shopping-entry-qty` declares no
       `font-size`, so unreset the quantity would jump to 14px while the 13px name held,
       shifting the row baseline.
     - `height: auto` + `min-height` — the row needs ~34px (a 26px thumb plus padding)
       against Foundry's ~32px `--button-size` floor, which would otherwise clip it.
  */
  .crafting-shopping-entry-main {
    appearance: none;
    box-sizing: border-box;
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: var(--fab-space-2);
    height: auto;
    min-height: 34px;
    margin: 0;
    padding: var(--fab-space-1) var(--fab-space-chip);
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    font-family: inherit;
    font-size: inherit;
    font-weight: 400;
    line-height: inherit;
    cursor: pointer;
  }

  /* The ROW draws the ring (the `:has()` rule above). Without this the button ALSO
     matches `.fabricate button:focus-visible` in `styles/fabricate.css` and the row
     gets two concentric accent rings, the outer one painting over its border. Scoped,
     this is (0,3,0) and beats that module rule at (0,2,1) — which is held at
     single-class specificity for exactly this purpose. The module rule's `:focus` half already
     covers the mouse case, so `:focus-visible` alone is enough. */
  .crafting-shopping-entry-main:focus-visible {
    outline: none;
  }

  .crafting-shopping-entry-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
  }

  .crafting-shopping-entry-qty {
    flex: 0 0 auto;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    color: var(--fab-text-muted);
  }

  .crafting-shopping-acquire-line {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-shopping-acquire-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
  }

  .crafting-shopping-chip {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
    padding: 1px var(--fab-space-2);
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .crafting-shopping-chip i {
    font-size: 10px;
  }

  .crafting-shopping-chip.tone-danger {
    color: var(--fab-danger-text);
    border: 1px solid var(--fab-danger-border);
    background: var(--fab-danger-soft);
  }

  .crafting-shopping-chip.tone-warning {
    color: var(--fab-warning-text);
    border: 1px solid var(--fab-warning-border);
    background: var(--fab-warning-soft);
  }
</style>
