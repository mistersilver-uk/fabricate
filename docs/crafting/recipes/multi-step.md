---
layout: default
title: Multi-Step Recipes
parent: Recipes
nav_order: 4
grand_parent: Crafting
---

# Multi-Step Recipes

{: .gm }
> Requires the **Multi-step recipes** feature to be turned on for the crafting system.

A multi-step recipe is a chain of steps that a crafter completes in order.
Each step has its own ingredients, results, tools and, if you want, a time requirement.
Each step is resolved by the system's resolution mode and its crafting check, if it has one.
A failed check on a step fails the whole run, and the materials earlier steps consumed stay consumed.

## Turn on multi-step recipes

Turn on **Multi-step recipes** in the **Features** section of **Crafting** > **Settings**.
See [Crafting Settings]({% link crafting/settings.md %}#features).
It is off for a new system and cannot be turned on in Alchemy mode, because Alchemy recipes have no steps.
Iterative mode uses the same switch, and [Iterative recipes]({% link crafting/recipes/iterative.md %}) cover how its steps are worked.

## Set up a multi-step recipe

1. Open **Crafting** > **Recipes** and choose **New recipe**, as in [Create a Recipe]({% link crafting/recipes/index.md %}#create-a-recipe).
2. On the **Overview** tab, choose **Multi-step** under **Step mode**.
3. Choose **Add step** and give each step a name and a description.
   Drag the steps into the order they are crafted.
   When the system uses time requirements, set each step's duration here too, or leave it at zero for an instant step.
4. On the **Ingredients** tab, add the requirements of each step.
5. On the **Results** tab, add what each step produces.
6. On the **Tools** tab, add tools that every step needs under **Global tools**, and tools for one step under that step.
7. Choose **Save recipe**, which returns you to the recipe list.
8. Reopen the recipe, fix anything its **Validation** tab lists as blocking, and turn **Enabled** on.

{% include screenshot.html case="manager-recipe-edit-multistep" caption="The steps of a multi-step recipe on the Overview tab." %}

Each step follows the system's resolution mode.
In Simple mode, for example, every step has one ingredient set and one result set.

{: .warning }
> Deleting a step deletes its ingredients, results and tools with it.
> Switching the recipe back to **Single step** removes its extra steps and their names, descriptions and time requirements.
> Fabricate asks you to confirm each, and neither can be undone.

A recipe saves while a step is unfinished.
A step with no result set at all is unfinished, and **Validation** reports it.

### Example: Enchanted Armour

A three-step recipe for enchanted plate armour in Simple mode.

| Step | Ingredients | Tools and time | Result |
|:-----|:------------|:---------------|:-------|
| Forge the Plates | 5x Steel Ingot | Forge tool, 4 hours | 1x Unfinished Plate Set |
| Assemble the Armour | 1x Unfinished Plate Set, 2x Leather Strap | | 1x Plate Armour |
| Enchant | 1x Plate Armour, 1x Enchanting Gem | | 1x Enchanted Plate Armour |

### Steps that produce nothing

A step before the last does not have to produce anything.
Leave its result set empty and the step still costs its materials, its tools, its time and its check.
The run moves on to the next step with nothing awarded.
Use this for preparation work that has no item to show for it.
The Results tab and the recipe browser then note that the step only advances the craft.

The last step is different, because it is what the recipe makes.
Each of its result sets must produce something, except an **On a failed check** set, which may award nothing.
In Progressive mode every step must award results, because a stage is defined by what it awards.

## Time requirements

A step with a duration waits on world time.
The crafter begins the step, which locks that step's choices, consumes its materials and starts the clock.
When world time has passed the duration, the crafter completes the step.
A crafter can set a run to complete its steps as time passes, and by default completes them by hand.
A step with no duration is begun and finished in one action.

Time requirements are on by default, and you can turn them off for the system.
See [Time Requirements]({% link crafting-systems/index.md %}#time-requirements).

## What players see

Players start a multi-step recipe from the **Crafting** tab and continue it from the **Journal** tab.
A run is saved on the crafting character, so it survives between sessions.
See [Journal]({% link player-app/journal.md %}) for completing, pausing and cancelling a run.

In Simple mode, the **Crafting** tab lists the steps as numbered blocks.
Each block shows what the player has, what the step needs and what is missing, and a timed step shows its duration beside its name.
The recipe header shows the total duration, and a single **Produces** row beneath the steps shows the final product.
Steps that produce intermediate items do not list them, so a recipe whose early steps award nothing still shows what it makes.

{% include screenshot.html case="player-crafting-multistep" caption="A multi-step recipe, with each step's materials listed in order." %}

Only the step being crafted lets the player choose its materials.
While a run is in progress that step is locked, and every other step is a preview.
The **Craft** button reflects the first step, so missing materials for a later step never stop a player from starting.
They can gather them before that step comes up.

The other modes list the recipe differently.

- **Routed by ingredients** lists the first step's ingredient options with a **Produces** row for the last step's result.
  A hint reminds players that the option they choose only decides what that step consumes.
- **Routed by check** lists one outcome per check result, read from the last step, and has no single **Produces** row.
- **Progressive** lists the first step's ingredients and result stages without per-step blocks.

## Turn multi-step recipes off

Turning **Multi-step recipes** off deletes nothing.
Fabricate asks you to confirm first when recipes would be affected.
Each multi-step recipe keeps its steps but runs as one combined action, which crafts every step back to back with no stopping in between.
Any step durations are added together into a single wait.
In the editor the recipe shows as single-step, its steps are read-only, and you edit its final results.
In an Iterative system the recipes cannot be started until you turn the feature back on.
Turning it back on restores the full recipe and editor.
