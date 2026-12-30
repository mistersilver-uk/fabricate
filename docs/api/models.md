---
layout: default
title: Data Models
parent: API Reference
nav_order: 7
---

# Data Models

These model classes are exported via `game.fabricate.api`:

```javascript
const { Recipe, Ingredient, IngredientGroup, IngredientSet, Result } = game.fabricate.api;
```

`IngredientSet` and `Result` are documented below as recipe data shapes.
They are normalised through recipe and manager APIs, but they are not exported as public constructors.

---

## Recipe

```javascript
new Recipe({
  id, // string -- auto-generated if omitted
  name, // string
  description, // string
  category, // string -- a category's own name, never a parent path
  craftingSystemId, // string -- links to a crafting system
  enabled, // boolean (default true)
  locked, // boolean (default false)
  allowPlayerResultReorder, // boolean (default true) -- progressive mode only
  linkedRecipeItemUuid, // string | null
  craftingModifier: {
    // object | null (default null) -- the recipe author's check-modifier pick
    modifierIds, // string[]
  },
  visibility: {
    restricted, // boolean (default false)
    allowedUserIds, // string[]
  },
  ingredientSets, // Ingredient-set data[] (single-step)
  steps, // object[] (multi-step)
  resultGroups, // object[]
  toolIds, // string[] (library Tool ids required for crafting)
  transferEffects, // boolean (default false)
  resultSelection: {
    // object (legacy, retired — round-trip only)
    provider, // "ingredientSet" | "check"
  },
  metadata, // object (created, modified, author, version)
});
```

{: .note }

> `allowPlayerResultReorder` is the GM-authored permission for player re-ordering of this recipe's progressive result stages (issue 651).
> It defaults to `true`, and an absent key reads as `true`, which is why the 1.17.0 migration does not seed it.
> Only an explicit `false` pins the authored stage order.
> It is read in progressive mode only, and it replaces the retired system-level `craftingCheck.progressive.allowPlayerReorder`.
> The salvage equivalent is `component.salvage.allowPlayerResultReorder`.

{: .note }

> `craftingModifier` is the recipe author's pick of the system's check modifiers (issue 770, reshaped by issue 1055).
> It authors one axis — **which** modifiers apply — and never how they combine: the combination rule is the system's `craftingCheck.defaultModifierPolicy` alone.
> See [CraftingSystemManager]({% link api/system-manager.md %}#createsystemdata).
> `null` (the default) picks nothing and inherits the system's `defaultModifierIds`.
> `modifierIds` is authored or absent, not merely non-empty or empty.
> An authored empty array (`[]`) is a real pick meaning "no eligible modifiers" (nothing is added to the check roll), distinct from an absent `modifierIds`, which inherits.
> A pick is honoured **only** under the system's `"bySubject"` rule — rendered "By recipe" on this activity — and is then truncated to `craftingCheck.maxModifierPicks` and clamped to each entry's own `min`/`max`; under `"addAll"`, `"highest"`, and `"playerPicks"` it stays on disk unread.
> Its siblings on the other two activities are `Component.salvage.checkModifierIds` and `GatheringTask.checkModifierIds`, which obey the identical authoredness rule.
> The pre-1095 spelling `"byRecipe"` is still accepted on read and is never written back.
> Neither switching the rule away nor lowering the cap deletes anything, and restoring either applies the picks again with nothing to re-author.
> A legacy `policy` key from before issue 1055 is dropped by the normaliser, never round-trips through `toJSON()`, and is never consulted wherever it survives unnormalised.

{: .note }

> The per-recipe `resultSelection.provider` is retired (issue 554).
> No live resolution mode reads it: alchemy routing moved to the system-level alchemy check mode (`system.alchemy.checkMode`), and the two routed crafting modes (`routedByIngredients` and `routedByCheck`) derive their routing basis from the system mode.
> The field is still normalised so a legacy recipe round-trips until migration strips it, but authoring no longer sets it.
> `routedByIngredients` routes by each `IngredientSet.resultGroupId`, and `routedByCheck` routes by the system's routed crafting-check outcome.
> The legacy `outcomeRouting` field and the legacy `mapped`/`tiered` and single `routed` modes are normalised on load.
> `mapped` becomes `routedByIngredients` and `tiered` becomes `routedByCheck`.

**Key methods:**

| Method                                           | Returns           | Description                                         |
| :----------------------------------------------- | :---------------- | :-------------------------------------------------- |
| `validate()`                                     | `{valid, errors}` | Validates recipe structure                          |
| `getResultDescription()`                         | `string`          | Human-readable result summary                       |
| `isSimpleRecipe()`                               | `boolean`         | True if no tags/essences/tools/steps                |
| `getExecutionSteps()`                            | `object[]`        | Steps array (converts implicit step if single-step) |
| `toJSON()`                                       | `object`          | Serialise to JSON                                   |
| `Recipe.fromJSON(data)`                          | `Recipe`          | Deserialise from JSON                               |
| `Recipe.createSimple(name, ingredients, result)` | `Recipe`          | Helper for simple recipes                           |

---

## IngredientSet Data Shape

```javascript
{
  (id, // string
    name, // string
    ingredientGroups, // IngredientGroup[] -- all must be satisfied (AND)
    essences, // { [essenceId]: quantity }
    toolIds, // string[] (library Tool ids required for this set)
    resultGroupId); // string | null (routedByIngredients routing target)
}
```

**Key methods:**

| Method                                               | Returns           | Description                                                          |
| :--------------------------------------------------- | :---------------- | :------------------------------------------------------------------- |
| `Recipe.validate()`                                  | `{valid, errors}` | Validates nested ingredient-set data as part of the recipe           |
| `RecipeManager.evaluateCraftability(recipe, actors)` | `object`          | Evaluates whether an actor inventory can satisfy ingredient-set data |

---

## IngredientGroup

```javascript
IngredientGroup.fromJSON({
  id, // string
  name, // string
  options, // (Ingredient | { allOf: Ingredient[] })[] -- any one satisfies the group (OR)
});
```

An option can be an All-of Alternative, `{ allOf: Ingredient[] }`, which is satisfied only when every part is.
The parts are spent together from one shared inventory, so two parts cannot claim the same stack.
An All-of Alternative has no `id` and is addressed by its position in `options`.
It holds two or more component, tag or currency ingredients, and a part never nests another `allOf`.
A one-part All-of is stored as that part, so it round-trips as a plain `Ingredient`.
It is valid only in a recipe ingredient set in `simple`, `routedByIngredients` or `routedByCheck` mode, and repair groups refuse it.

---

## Ingredient

```javascript
new Ingredient({
  quantity, // number (default 1)
  match: {
    type, // "component" | "tags" | "currency" | "essence"
    componentId, // string (for component type)
    tags, // string[] (for tags type)
    tagMatch, // "any" | "all" (for tags type)
    unit, // string (currency unit id, for currency type)
    essenceId, // string (for essence type)
    amount, // number (currency cost or essence amount, for currency/essence types)
  },
  extractEffects, // boolean (default false)
  effectFilter, // string | null (regex for filtering effects)
});
```

{: .note }

> The `match.type` value `"component"` replaces the previous `"systemItem"`.
> The `match.componentId` field replaces the previous `match.systemItemId`.
> Use the new names for all new data.

**Key methods:**

| Method             | Returns           | Description                                       |
| :----------------- | :---------------- | :------------------------------------------------ |
| `matches(item)`    | `boolean`         | Check if a Foundry item satisfies this ingredient |
| `getDescription()` | `string`          | Human-readable description                        |
| `validate()`       | `{valid, errors}` | Validates structure                               |

---

## Tool

{: .note }

> The standalone `Catalyst` model was removed in `0.6.0`.
> Tools are not constructed via `game.fabricate.api`.
> They are authored in the per-system Tools library through the Crafting System Manager and referenced by id (`toolIds`).
> See [Tools]({% link tools.md %}) for the full concept.

A Tool entry stored under `system.tools` (the `craftingSystems` setting) has this shape:

```javascript
{
  (id, // string (library id, referenced by toolIds)
    componentId, // string | null (optional managed-component link; null for an item-sourced tool)
    name, // string | null (display snapshot captured at registration/migration)
    img, // string | null (display snapshot image)
    registeredItemUuid, // string | null (the tool's own registered source item uuid)
    originItemUuid, // string | null (the tool's own canonical/compendium source uuid)
    aliasItemUuids, // string[] (additional source references for matching)
    label, // string (optional user-authored display label, distinct from the snapshot)
    requirement, // null | { formula } (a Foundry roll expression; required when set)
    prerequisites, // { enabled, ids, gateMode: 'bonus' | 'usability' }
    bonus, // { enabled, expression }
    breakage, // { mode: 'limitedUses', maxUses } |
    // { mode: 'breakageChance', breakageChance } |
    // { mode: 'diceExpression', formula, threshold }
    checkBreakable, // boolean (default true; participates in check-driven breakage)
    onBreak, // { mode: 'destroy' } | { mode: 'flagBroken' } |
    // { mode: 'replaceWith', replacementTarget }
    repairRequirements); // IngredientGroup[] (for flagBroken; may be empty)
}
```

A Tool is first-class as of issue 561: it carries its own source references (`registeredItemUuid` / `originItemUuid` / `aliasItemUuids`, renamed in issue 560) and a `name` / `img` display snapshot, so it can be registered directly from an Item without importing that Item as a component.
`componentId` is optional.
It is `null` for an item-sourced tool and populated only for a tool that is also a managed component (a whetstone) or one migrated from a legacy component-linked tool.
A valid Tool carries either a `componentId` or its own source references.

`prerequisites` references the crafting system's shared character prerequisites.
Its gate mode either controls whether the character can use the Tool or suppresses its enabled bonus.
`bonus` is an optional check expression.
`checkBreakable: false` excludes the Tool from check-driven breakage only.
It does not replace the retained tool-specific breakage mechanic.
For `replaceWith`, `replacementTarget` is exactly one managed Component or direct Item UUID.
The Tools Catalogue authors managed Component targets only.
Direct Item targets remain readable and executable for backward compatibility with existing data.
`repairRequirements` holds the optional ingredient groups used to repair a Tool marked as broken.

Per-item usage for `limitedUses` tools is tracked under `Item.flags.fabricate.toolUsage = { timesUsed }`.
The counter changes only while the system uses Tool-specific breakage.
Under check-driven authority the retained Tool-specific configuration and its counters are inactive and unchanged.
The `flagBroken` on-break action sets `Item.flags.fabricate.toolBroken = true`.
A tool's durable identity is stamped on its source Item as `Item.flags.fabricate.roles[systemId].toolId`, a sibling of the component role flag, so the same Item can be both a component and a tool.

---

## Result Data Shape

```javascript
{
  (id, // string
    kind, // "component" | "currency" | "knowledge" (default "component")
    componentId, // string (managed component reference)
    itemUuid, // string (direct Foundry item reference)
    quantity, // number (default 1) -- the AUTHORED, fixed amount
    quantityFormula, // string | null -- a non-empty value means the amount is ROLLED instead
    unit, // string | null -- a currency result's unit id
    recipeId, // string | null -- a knowledge result's taught recipe id
    label, // string | null -- a currency result's optional note
    reason, // string | null -- a currency result's optional reason
    propertyMacroUuid); // string | null -- stored trimmed, a blank value is null
}
```

{: .note }

> `kind` says what the result awards (issue 1773).
> A `component` result awards an item, as every result did before this field existed, and an absent `kind` means `component`.
> A `currency` result names a `unit` and credits an amount of it, fixed by `quantity` or rolled by `quantityFormula`, to the crafting character.
> A `knowledge` result names a `recipeId` and teaches that recipe's knowledge to the crafting character, so it takes no amount.
> Only a `currency` result carries `label` or `reason`, and only a `component` result runs a `propertyMacroUuid`.
> `Result.validate()` reports a result whose fields do not fit its kind.
> A GM authors these kinds on a recipe's Results tab with the **Result** adder; see [Result Kinds]({% link crafting/recipes/index.md %}#result-kinds-items-currency-and-recipe-knowledge).
> A recipe's progressive stages and the gathering task editor can only author components.
> Gathering and salvage results stay components: gathering refuses another kind, and salvage drops it.

{: .note }

> The field was previously named `systemItemId`.
> Use `componentId` for all new data.

{: .note }

> A result can be a choice group, `{ alternatives: Result[], chooser, awardStrategy, ... }`, and an alternative can be an All-of Alternative, `{ id, allOf: Result[], selectionRange? }`, which awards every row together.
> Unlike an ingredient All-of, a result All-of Alternative has an `id`, and under a rolled chooser its `selectionRange` sits on the alternative rather than on its rows.
> Its rows are plain results that never carry `selectionRange`, `alternatives` or `allOf`.
> Row ids are distinct across the whole group, members and All-of rows together, or validation reports `RESULT_GROUP_DUPLICATE_IDS`.
> A one-row All-of is stored as that row, which keeps its own id and takes the range.
> An All-of with fewer than two rows is reported as `RESULT_ALL_OF_TOO_FEW`, and one outside a choice group as `RESULT_ALL_OF_AT_ROOT`.
> An alternative that holds `alternatives` is still refused as `RESULT_ALTERNATIVE_NESTED`.
> It is valid only in a result set of a recipe in `simple`, `routedByIngredients` or `routedByCheck` mode, and alchemy, iterative, salvage and progressive results refuse it.
> Every award strategy counts an All-of Alternative as one alternative, and a draw awards every row once.
> `groupAwards[].selections[].alternativeId` names the All-of Alternative's id, and a pending award choice snapshots its rows.
> A pending All-of can be claimed only when every row can, and the player's tile names the row that blocks it.
> An older build that re-persists a pending award snapshot strips an All-of Alternative to its id, so settle waiting rewards before moving a world back.

Result data is validated as part of recipe validation and consumed by the crafting engine when a result group is awarded.

{: .note }

> A non-empty `quantityFormula` makes the amount ROLLED, and `quantity` stays the authored amount it falls back to, rather than the number awarded.
> Setting a formula never overwrites `quantity`, so clearing the formula returns the result to the number the GM typed, with nothing to re-enter.
> The formula is a roll expression, resolved once per result per award against the crafting character, and it can reference the character's own roll data.
> `Result.validate({ Roll })` accepts `Roll` as an injected dependency and rejects a formula with no character reference whose maximum possible roll can never exceed zero.
> With no `Roll` supplied, validation reports nothing about `quantityFormula`.
> `Recipe.validate({ Roll, progressive })` and `Recipe.validateStructure({ Roll, progressive })` pass `Roll` down to every result.
> With `progressive: true` they skip formula checks, because a progressive award drops every formula.
> An empty, whitespace-only, or absent `quantityFormula` leaves the amount fixed at `quantity`, which is the state of every result created before this field existed.

**Related methods:**

| Method                          | Returns           | Description                                        |
| :------------------------------ | :---------------- | :------------------------------------------------- |
| `Recipe.validate()`             | `{valid, errors}` | Validates nested result data as part of the recipe |
| `Recipe.getResultDescription()` | `string`          | Human-readable result summary                      |
