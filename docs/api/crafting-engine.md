---
layout: default
title: CraftingEngine
parent: API Reference
nav_order: 2
---

# CraftingEngine

Executes the crafting pipeline.
It validates ingredients, runs checks, consumes items, and creates results.

**Access:** `game.fabricate.getCraftingEngine()`

---

## Methods

### craft(craftingActor, componentSourceActors, recipe, ingredientSetId, options)

The main crafting method.
Runs the full pipeline for a single step.

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `craftingActor` | `Actor` | The actor receiving crafted items |
| `componentSourceActors` | `Actor[]` | Actors supplying ingredients |
| `recipe` | `Recipe` | The recipe to craft |
| `ingredientSetId` | `string \| null` | Which ingredient set to use. `null` auto-selects the first satisfiable set |
| `options` | `object` | Optional: `{ runId, resultGroupId }` |

**Returns:** `Promise<{ success: boolean, results: Item[], message: string }>`

### Pipeline Steps

When `craft()` is called, the engine:

1. **Validates ingredients.**
   Checks all groups in the selected ingredient set are satisfiable.
2. **Validates tools.**
   Checks all required tools (resolved from `toolIds`) are present in the source actors' inventories and pass their requirement.
3. **Validates essences.**
   If essences are enabled, checks essence requirements.
4. **Runs crafting check.**
   When the resolution mode has a usable check (an authored roll formula), rolls it and interprets the result per the resolution mode.
   See [Crafting Checks]({% link checks/crafting.md %}).
5. **Applies failure consumption policy.**
   If the check fails, consumes ingredients and/or applies tool breakage according to `craftingCheck.consumption` settings.
   By default, ingredients are consumed (`consumeIngredientsOnFail: true`) and tools are not broken (`breakToolsOnFail: false`, renamed from the legacy `consumeCatalystsOnFail`).
   See [Failure consumption policy]({% link checks/crafting.md %}#what-a-failure-costs).
6. **Resolves result groups.**
   Determines which result group(s) to create based on mode and check result.
7. **Consumes ingredients.**
   Removes consumed items from source actors.
8. **Applies tool breakage.**
   Runs each tool's breakage mechanic (`limitedUses` / `breakageChance` / `diceExpression`) and its on-break action, recording `usedTools` evidence.
9. **Creates results.**
   Creates new items on the crafting actor.
10. **Applies property macros.**
    When `system.features.propertyMacros` is `true`, first runs each contributing, **enabled** essence's own `propertyMacroUuid` macro (in `essenceDefinitions` order), then the result's own `propertyMacroUuid` macro, applying each returned property change to the created item as it is returned.
    Requires `system.features.essences` for the per-essence half.
    A macro whose return cannot be applied, or an essence macro whose own body throws, is skipped in isolation, leaving every other essence macro and the result's own macro unaffected.
    Each macro runs only when it resolves to a script Macro; a non-script or unresolvable one is logged to the console and skipped, with no notification, and the item is still created without its changes.
    Only a macro whose own body throws raises a "Property macro failed" error notification.
    Import reports and remaps a result's `propertyMacroUuid` like any external macro reference, so an imported result does not run whatever that uuid names in the importing world.
    On an iterative step's award every macro's context also carries `iterative`: `{ counters, terminal, check }`, the step's final counter values keyed by counter id, how the step ended (`terminal.kind` is `success` or `failure`) and the terminal attempt's logged check, or `null` when its action rolled none.
    Each macro gets its own copy, so changing it changes neither the run nor the next macro.
    These facts come from the crafting actor's flags, which the actor's owner can edit, so treat them as player input.
    Fabricate keeps at most 64 counters, each with a plain word id (letters, digits, `_` or `-`) and a finite number value, and reads an oversized `check` as `null`.
    Look a counter up by an id your macro knows, such as `iterative.counters.heat`, and never put a counter id inside a path your macro returns: `foundry.utils.setProperty` does not block keys such as `toString`, so a crafted id could write onto a shared built-in.
    Its `checkResult` is the evaluated roll plus `resolutionMeta` for a checked end; after a Post-goal Rest, or for an unchecked end, it carries no roll, only `{ resolutionMeta }`; and a reward choice picked later reads `null`.
    Read `iterative.check` and `iterative.terminal.kind` rather than `checkResult`, whose `resolutionMeta.disposition` reads `success` for a failure group too.
    An iterative award runs on the active GM's client, so `game.user` is that GM, a body throw notifies the GM, and `context.craftingActor` is the crafter.
    A run that has begun keeps its accepted recipe on the crafting actor, which the actor's owner can edit, and its awards run on the active GM's client.
    So a result macro read from those terms, or from a pending reward choice, runs only when the live recipe still links that same macro on one of its results.
    Essence macros on those awards come from the live recipe's crafting system, never the system the stored terms name, and none run once the recipe is deleted.
    Any other macro is skipped, never run, and Fabricate logs a console warning and shows the GM a notification, once per operation, naming the live recipe and the result's id.
    The recipe's live system, not the one the saved terms name, decides whether result macros are enabled.
    A GM who relinks or removes a result's macro while a run of the recipe is in progress therefore makes that run skip the old macro.
    See [Essences]({% link essences/index.md %}#rewrite-crafted-items-with-a-macro).
11. **Transfers effects.**
    If `system.features.essences`, `system.features.effectTransfer`, and `recipe.transferEffects` are all `true`, collects active effects from the `sourceItemUuid` of each contributing, **enabled** essence definition and copies them to the result item.
    A disabled essence's active effects are never collected.
    See [Effect Transfer]({% link essences/effect-transfer.md %}).

{: .note }
> Step 5 only executes when the crafting check returns a failure result or check-result validation fails.
> Pre-check failures (missing ingredients, missing or unsatisfied tools, invalid recipe, missing actor) return immediately without consuming anything.

---

## Crafting Check Execution

Step 4 of the pipeline rolls the check for the active resolution mode.
A check is only "usable" when its resolution-mode sub-object carries an authored roll formula.

| Resolution mode | Sub-object | Usable when |
|:----------------|:-----------|:------------|
| `simple` | `system.craftingCheck.simple` | `simple.rollFormula` is set |
| `routedByCheck` | `system.craftingCheck.routed` | `routed.rollFormula` is set |
| `routedByIngredients` | `system.craftingCheck.simple` | `simple.rollFormula` is set (the check is optional and does not select the result) |
| `progressive` | `system.craftingCheck.progressive` | `progressive.rollFormula` is set |
| `alchemy`, `checkMode: 'none'` | — | never (a matched brew always succeeds) |
| `alchemy`, `checkMode: 'simple'` | `system.craftingCheck.simple` | mandatory (`simple.rollFormula` must be set) |
| `alchemy`, `checkMode: 'tiered'` | `system.craftingCheck.routed` | mandatory (`routed.rollFormula` must be set) |

In simple mode the check is optional.
It runs only when `simple.rollFormula` is set and the system enables crafting checks (`craftingCheck.enabled` is `true` or the system's `craftingChecks` feature is on).

In alchemy mode the check is driven by the system-level `alchemy.checkMode`, not the `craftingChecks` toggle.
`none` runs no check, and a matched brew always succeeds.
`simple` runs the mandatory pass/fail check from `craftingCheck.simple`.
`tiered` runs the mandatory routed check from `craftingCheck.routed`, exactly like `routedByCheck`.
Both `simple` and `tiered` are mandatory, so a missing roll formula is a misconfiguration that fails the attempt loudly before anything is consumed.

Routed-by-check and progressive modes both require a usable check.
When the resolution mode requires a check but no roll formula is configured, the engine fails loudly with `success: false` and a message of the form `<mode> mode requires a configured crafting check roll formula`, so the misconfiguration is visible.
When an optional check has no roll formula to run, the engine treats it as a no-op success.

### Dynamic DC Macro

The simple pass/fail check can compute its DC from a macro instead of a static value.
Before the macro runs, Fabricate resolves an anchor DC: the recipe's selected difficulty tier's DC when `recipe.checkTierId` names a tier that still exists, and the check's configured static `dc` otherwise.
When `simple.dcMode` is `"dynamic"`, the engine runs the macro at `system.craftingCheck.simple.macroUuid`, passes it that anchor DC, and uses the macro's returned number as the DC.
If the macro is absent or throws, the engine falls back to the anchor DC.
A run that has begun keeps the crafting check it accepted, and runs its dynamic-DC macro only when the live system's crafting check still links that same macro; otherwise the macro is skipped with the same warning, once per operation, and the anchor DC stands.
The check is the one of the live recipe's system, and a forged read macro cannot name the live DC macro.

The routed check's `system.craftingCheck.routed` slot carries the same DC source chooser and DC macro, with the macro at `system.craftingCheck.routed.macroUuid`.
It resolves through the same anchor-then-macro path the simple slot uses, so the anchor-DC prose above applies to it unchanged.
A routed relative check's tier thresholds (`dc + outcome.dc`) shift with the resolved DC exactly as the simple check's DC does.
A routed fixed check has no DC and does not offer the DC source chooser.
This dynamic-DC macro is the only macro the crafting check still uses, and it only computes the DC.
It never resolves the check outcome itself.

Create a Script Macro and use its command as the following example.

```javascript
console.log('Fabricate Dynamic DC inputs', {
  recipe: scope.recipe,
  craftingSystem: scope.craftingSystem,
  craftingActor: scope.craftingActor,
  candidateIngredientSet: scope.candidateIngredientSet,
  anchorDc: scope.anchorDc,
});

return scope.candidateIngredientSet ? 17 : 15;
```

Use `scope` as the recommended payload identifier.
`scope.recipe` is serialized recipe data.
`scope.craftingSystem` is the normalized crafting system object.
`scope.craftingActor` is the crafting `Actor`.
`scope.candidateIngredientSet` is the selected ingredient set, or `null` when no set is selected.
`scope.anchorDc` is the anchor DC described above, resolved before the macro runs.

Fabricate also provides `context` and `args` as aliases of the identical object.
The aliases have object identity, so `scope === context && context === args` is `true`.
This is not full native `Macro#execute` behavior.
Native Foundry macro execution uses a rest copy for its `scope` and adds its own `speaker`, `actor`, `token`, and `character` locals.
Fabricate provides none of those native locals.

Fabricate evaluates `Number(result)` on the return value.
When that number is finite, Fabricate truncates it to an integer and uses it as the DC.
An absent Macro, a thrown error, or a non-finite result all leave the anchor DC in force.

Foundry runtime globals `game`, `foundry`, `ui`, and `fromUuid` remain directly available to the Macro.
Fabricate directly evaluates the Script Macro command instead of calling native `Macro#execute`.
This avoids the current player's Macro document permission gate for a GM-configured Macro during a player-initiated craft.
The bypass adds no server or document authority.
The script still runs as the current player.

### Effect Transfer Gating

Effect transfer in step 12 is controlled by an essence-based pipeline and requires **all three** of the following flags to be set:

- `system.features.essences === true`.
  The essences system must be enabled.
  Effect transfer is built on top of essence definitions and requires this feature to resolve source items.
- `system.features.effectTransfer === true`.
  The GM turns **Effect transfer** on under **Optional features** on the system's **System Overview** settings.
- `recipe.transferEffects === true`.
  The recipe author opts this specific recipe in.

If any of these flags is `false`, `_transferEffects` is not called and no effects are copied.

**How effects are collected.** When all three flags are met, the engine determines which essence IDs were contributed by the resolved ingredients, then for each contributing essence looks up its `EssenceDefinition` in `system.essenceDefinitions`.
If the definition has a `sourceItemUuid`, that item is fetched via `fromUuid()` and its active effects are collected.
All collected effects are applied to the created result item in a single `createEmbeddedDocuments('ActiveEffect', ...)` call.
Essence definitions with no `sourceItemUuid`, or whose UUID no longer resolves, are silently skipped.

{: .note }
> The old ingredient-level `extractEffects` / `effectFilter` approach has been removed.
> Setting `extractEffects: true` on an ingredient has no effect.
> Configure effect transfer through essence definitions and their `sourceItemUuid` field instead.

```javascript
// This recipe will transfer effects when the system has
// features.essences: true AND features.effectTransfer: true.
const recipe = {
  transferEffects: true,
  // ...other recipe fields
};

// This recipe will NOT transfer effects regardless of system settings.
const nonTransferRecipe = {
  transferEffects: false,
  // ...other recipe fields
};
```

**Essence definitions drive which effects are transferred.** If the resolved ingredients contribute a "fire" essence, and the system has a Fire essence definition with a `sourceItemUuid` pointing to a "Flame Shard" item, all active effects on that Flame Shard are copied to the result.
See [Essences]({% link essences/index.md %}) for how to configure essence definitions with source items.

### Example

```javascript
const engine = game.fabricate.getCraftingEngine();
const rm = game.fabricate.getRecipeManager();

const recipe = rm.getRecipe('my-recipe-id');
const actor = game.user.character;

const result = await engine.craft(
  actor,           // crafting actor
  [actor],         // ingredient sources
  recipe,          // recipe
  null,            // auto-select ingredient set
  {}               // no special options
);

if (result.success) {
  console.log(`Crafted: ${result.results.map(i => i.name).join(', ')}`);
} else {
  console.log(`Failed: ${result.message}`);
}
```

### Using the Quick Helper

For simpler cases, use the top-level `craft()` method.

```javascript
const result = await game.fabricate.craft(actor, 'recipe-id', {
  componentSourceActors: [actor, partyChest]
});
```

Or from a macro:

```javascript
await fabricate.craft(game.user.character, 'recipe-id');
```
