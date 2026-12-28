---
layout: default
title: Progressive Mode
parent: Recipes
nav_order: 3
grand_parent: Crafting
---

# Progressive Mode

{: .gm }
> Recipes are authored by the GM in the Crafting Admin panel, and the crafting system must be in Progressive mode.

In Progressive mode a crafting roll produces a number, and the number is spent down an ordered list of results.
Each result has a difficulty.
A better roll pays for more of the list, so crafting grades from nothing to everything instead of passing or failing.

{% include screenshot.html case="player-crafting-progressive" caption="The result stages of a progressive recipe, in the order they are produced." %}

Progressive mode needs three things.

- A crafting check is required, and its roll is the number that gets spent.
  See [Crafting Checks]({% link checks/crafting.md %}).
- One ingredient set and one ordered list of results, because the editor offers no way to add more.
- A difficulty on every result's component, as [Setting Component Difficulty](#setting-component-difficulty) explains.

## Set up a progressive recipe

1. Open **Crafting** > **Recipes** and choose **New recipe**, as in [Create a Recipe]({% link crafting/recipes/index.md %}#create-a-recipe).
2. On the **Ingredients** tab, add the requirements of the recipe's single ingredient set.
3. On the **Results** tab, choose **Add result stage** and pick a component for each stage.
   Drag the stages into the order they are produced, with the easiest first.
4. Make sure every stage's component has a difficulty.
   A stage shows **DC** with its difficulty, or **No difficulty**, and its **Edit** button opens the component so you can set one.
5. Choose **Save recipe**, which returns you to the recipe list.
6. Reopen the recipe, fix anything its **Validation** tab lists as blocking, and turn **Enabled** on.

{% include screenshot.html case="manager-recipe-edit-results-progressive" %}

A stage is produced once or not at all, so it has no amount.
To award more of something, add its component as another stage.
Fabricate will not enable a recipe while one of its stages has a component with no valid difficulty, and **Validation** names the stage by its position.

## Setting Component Difficulty

A stage's difficulty belongs to its component, not to the recipe, so you set it on the component.
Any recipe or salvage that uses that component in a progressive result then uses the same number.

1. Open **Component Rules**, select the component, and choose **Edit system rules**.
   You can also choose **Edit** on a stage in the recipe editor.
2. In **This component’s Progressive DC**, enter a whole number from 1 to 35.
   Enter 0 to clear it.
3. Choose **Save rules**.

To give many components the same difficulty, tick them in **Component Rules** and set **Progressive DC** in the bulk panel.
A component with no difficulty is never produced as a progressive result.

The **This component’s Progressive DC** card appears only while the crafting system resolves crafting, salvage or gathering progressively.

## How the roll is spent

The roll is spent on the stages in order.
Each stage the roll can pay for is produced, its difficulty is taken off what is left, and the next stage is tried.
The first stage the roll cannot pay for ends the list, and no later stage is produced, even a cheap one.
In **Equal** and **Exceed** mode, a roll too low for the first stage produces nothing.

Choose the award mode for the whole system on **Checks** > **Crafting**, in the **Outcomes** section.

| Award mode | A stage is produced when | The stage the roll cannot pay for |
|:-----------|:-------------------------|:----------------------------------|
| **Equal** | What is left is at least its difficulty | Not produced |
| **Exceed** | What is left is more than its difficulty | Not produced |
| **Partial** | What is left is at least its difficulty | Still produced, if anything is left, and then the list ends |

**Exceed** is stricter than **Equal**, because a roll that exactly matches a difficulty does not pay for it.
**Partial** is kinder, because the first stage the roll falls short of is still produced.

For example, a roll of 15 against these stages, in **Equal** mode:

| Stage | Difficulty | Left before | Produced? | Left after |
|:------|:-----------|:------------|:----------|:-----------|
| Iron Filings | 3 | 15 | Yes | 12 |
| Steel Ingot | 5 | 12 | Yes | 7 |
| Fine Steel Ingot | 5 | 7 | Yes | 2 |
| Masterwork Ingot | 8 | 2 | No | 2 |

The crafter receives the Iron Filings, the Steel Ingot and the Fine Steel Ingot.
In **Partial** mode they would also receive the Masterwork Ingot, because 2 is left over.

## What players see

A player opening a progressive recipe sees its stages in the order they are produced, numbered, each with its component and **DC**.
Each stage also shows **Reached at**, the lowest roll that gets that far.
It accounts for the earlier stages and the award mode, so it is not simply a running total of difficulties.
A stage whose component has no valid difficulty shows no **Reached at**.

A stage shows a **This can go wrong** strip when its component carries a complication you chose to tell players about.
See [Complications]({% link components/complications.md %}).

## Player Result Re-ordering

By default players can put a recipe's stages in the order they prefer.
Because the roll is spent in order, this changes what they receive, and the **Reached at** values update to match.
A player drags a stage, or uses the keyboard or the move up and move down buttons.

A player's order is remembered for that recipe, for that player, in this world only.
It applies every time they craft the recipe until they change it.
Other players are unaffected.
**Use GM's order**, under the list, puts the stages back in your order.
The player then has no order of their own, so if you re-order the stages later, they follow you.

To fix the order yourself, turn off **Allow player result re-ordering** on the recipe's **Results** tab.
Players then see your order marked **Order set by your GM**.
An order a player chose earlier is ignored while the setting is off, and applies again if you turn it back on.

A stage you add later goes to the end of each player's own order, so it is produced only if roll is left over.

Components set up for progressive salvage have the same setting.
See [Salvaging From the Inventory Tab]({% link components/salvage.md %}#salvaging-from-the-inventory-tab).

---

## See Also

- [Multi-Step Recipes]({% link crafting/recipes/multi-step.md %}): combine multiple steps into a single recipe workflow.
- [Crafting Checks]({% link checks/crafting.md %}): configure the progressive check roll formula.
- [Recipes overview]({% link crafting/recipes/index.md %}): compare all resolution modes side by side.
- [Complications]({% link components/complications.md %}): author what goes wrong when a stage is produced.
