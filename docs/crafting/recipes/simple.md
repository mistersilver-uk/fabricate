---
layout: default
title: Simple Mode
parent: Recipes
nav_order: 1
grand_parent: Crafting
---

# Simple Mode

{: .gm }
> Recipes are authored by the GM in the Crafting Admin panel, and the crafting system must be in Simple mode.

In Simple mode a recipe turns one set of ingredients into one set of results.
The crafter either has the ingredients and crafts, or does not.
You can add a pass or fail check, and a second set of results for a failed check.

{% include screenshot.html case="player-crafting-simple" caption="A simple recipe ready to craft in the Crafting tab." %}

---

## Set up a simple recipe

For example, a Healing Potion needs 2x Moonpetal Herb and 1x Empty Vial and produces 1x Healing Potion.

1. Open **Crafting** > **Recipes** and choose **New recipe**, as in [Create a Recipe]({% link crafting/recipes/index.md %}#create-a-recipe).
2. On the **Ingredients** tab, add the requirements to the recipe's single ingredient set.
   For the potion, that is the herb and the vial.
   Simple mode offers no way to add a second set.
3. On the **Results** tab, add what the craft produces.
   For the potion, that is the Healing Potion.
4. Choose **Save recipe**, which returns you to the recipe list.
5. Reopen the recipe, fix anything its **Validation** tab lists as blocking, and turn **Enabled** on.

A crafter who holds every requirement can craft the recipe.
The ingredients are consumed and the results are created.
See [Recipes]({% link crafting/recipes/index.md %}) for the rest of the editor and for [how requirements are matched]({% link crafting/recipes/index.md %}#ingredient-matching).
The public API can create and configure recipes too, as the [Recipe Manager API]({% link api/recipe-manager.md %}) describes.

## Add a pass or fail check

A simple recipe needs no check.
To add one, open **Checks** > **Crafting**, choose **Turn this check on**, then enter its formula and difficulty.
A craft then needs a passing roll.
See [Crafting Checks]({% link checks/crafting.md %}) for the setup.

On a pass, the ingredients are consumed and the results are created.
A failed check has two separate outcomes that you set separately, so a failure can cost something, produce something, both, or neither.

- **What a failure costs** is set on the check's **On failure** section.
  See [What a failure costs]({% link checks/crafting.md %}#what-a-failure-costs).
- **What a failure produces** is nothing, unless the recipe has a failure result set.

## Award results on a failed check

Use this for a ruined ingot, a torn hide or other scraps.
It needs the crafting check turned on, and its **Produce a result on a failed check** setting must be **Decided per recipe** or **Always**.
See [Produce a result on a failed check]({% link checks/crafting.md %}#produce-a-result-on-a-failed-check).

1. Open the recipe and choose its **Results** tab.
2. Turn on **Award results on a failed check**.
   An **On a failed check** result set appears beside the success set.
3. Add the results a failed check hands back, then choose **Save recipe**.

Leave the failure set empty and a failed check produces nothing.
Turn the switch off again and Fabricate removes the failure set and its results.

If the setting is **Never**, the switch is unavailable on a recipe with no failure set, and a note says so.
Choose **Open the crafting check** in the note to change the setting.
A failure set the recipe already has awards nothing while the setting is **Never**.

A step of a multi-step recipe does not offer the switch.

---

## See Also

- [Routed Modes]({% link crafting/recipes/routed.md %}): produce different results from one recipe, chosen by ingredients or a skill check.
- [Crafting Checks]({% link checks/crafting.md %}): how crafting checks are configured.
