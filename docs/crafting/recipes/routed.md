---
layout: default
title: Routed Modes
parent: Recipes
nav_order: 2
grand_parent: Crafting
---

# Routed Modes

A routed recipe has one or more result sets, and exactly one of them is produced per craft.
The system's **Recipe resolution mode** decides what picks it, and every recipe in the system follows that mode.

- **Routed by ingredients** picks the result set from the ingredient set the player uses.
  The crafting check is optional.
- **Routed by check** picks the result set from the outcome tier the crafting check lands on.
  The crafting check is required.

Choose **Routed by ingredients** when the materials a player brings should decide the output, as when a ruby makes a Ring of Fire Resistance and a sapphire makes a Ring of Frost Resistance from the same gold band.
Choose **Routed by check** when the quality of the result should depend on a roll, as when a forging recipe gives a Masterwork Longsword on a great roll, a plain Longsword on an average one and a Bent Blade on a poor one.
To change the mode later, see [Changing the resolution mode]({% link crafting-systems/index.md %}#change-the-recipe-resolution-mode).

You build both kinds in the recipe editor, which [Recipes]({% link crafting/recipes/index.md %}) describes.
The public API can create routed recipes too, as the [Recipe Manager API reference]({% link api/recipe-manager.md %}) describes.

---

## Route results by ingredients

Each ingredient set leads to one result set, so changing the materials changes what is produced.

{% include screenshot.html case="coverage-mode-routed-ingredients-results" caption="One result set tied to each ingredient set." %}

To tie ingredient sets to a result set, open the recipe's **Results** tab and choose **Assign** on the **Produced by** line of the result set.
Pick the ingredient sets that should lead to it.
An ingredient set that already leads to another result set shows where it goes today, for example "now → Plain blade".
Choosing it moves it to this result set, because a set leads to one result set at a time.
Choosing a set you have already assigned takes it off.

An ingredient set you have not assigned anywhere reaches the recipe's first result set, and the line marks it **default**.
A recipe with a single result set needs no assignment, because that set is produced whenever the recipe is crafted.
When several ingredient sets lead to one result set, editing its results changes what each of those sets awards.

A result set that no ingredient set leads to is never produced, and its **Produced by** line shows an unreachable warning.
The recipe's **Validation** tab and the system's **System Overview** warn about it too.
Assign an ingredient set to it, or remove it.
See [System Overview]({% link crafting-systems/system-overview.md %}).

### The optional check

The crafting check is the same pass or fail check that Simple mode uses, set up on **Checks › Crafting**.
With no roll formula, the craft proceeds with no check.
With one, the check rolls when a player crafts, and it never changes which result set is produced.
A failed roll fails the craft and produces nothing, and the system's failure policy decides what the attempt costs.
A recipe can also pick a named difficulty tier to shift the check's DC.
See [Crafting Checks]({% link checks/crafting.md %}#what-a-failure-costs) for the cost of a failure and [Give recipes named difficulty tiers]({% link checks/crafting.md %}#give-recipes-named-difficulty-tiers) for the tiers.

### What players see

A player chooses an ingredient set before crafting, and the **What you get** card follows the set they choose.

{% include screenshot.html case="player-crafting-ingredient-routed" %}

In a multi-step recipe, the choice decides what that step consumes, and **What you get** still shows the final product made on the last step.
See [Multi-Step Recipes]({% link crafting/recipes/multi-step.md %}) for how that row works across steps.

---

## Route results by check

The crafting check rolls when the player crafts, and the tier the roll lands on picks the result set.
You author the outcome tiers on **Checks › Crafting**, as either relative or fixed tiers.
See [Crafting Checks]({% link checks/crafting.md %}#route-results-with-outcome-tiers) for how a roll maps to a tier.

A system in this mode with no crafting check roll formula is a system blocker.
Players cannot craft any of its recipes until you set one up.
See [System Overview]({% link crafting-systems/system-overview.md %}).

{% include screenshot.html case="coverage-mode-routed-check-checks" caption="The outcome tiers a routed check sorts results into." %}

### Assign result sets to outcome tiers

Assign a result set to a tier the same way as in the ingredient mode.
On the result set's **Produced by** line, choose **Assign** and pick the tiers that should lead to it.
A tier leads to one result set at a time, and a tier that already leads elsewhere shows "now → Plain blade" until you move it.
Choosing a tier you have already assigned takes it off.

The list always offers the success tiers.
It offers a tier you have marked as a failure only while failed checks may produce a result, which the next section describes.

Until some result set lists a tier, each success tier still reaches a result set by default.
A tier reaches one by default when it is the recipe's only result set, or when the tier's name matches a result set's name.
The line marks such a tier **default**, and the list warns that assigning a tier stops the other tiers reaching a result set by default.

Once any result set in the recipe lists a tier, list every success tier you want to produce.
A craft that rolls an unlisted success tier stops with a setup problem and spends nothing, so the player never loses ingredients to a gap in your routing.
In a multi-step recipe, each step is routed on its own.

### Failure tiers

You mark a tier as a failure on the check itself.
Whether a failed check can still produce a result is the check's **Produce a result on a failed check** setting.
See [On failure]({% link checks/crafting.md %}#on-failure) for the three settings, **Never**, **Decided per recipe** and **Always**.

In this mode a failure tier produces a result only when you assign a result set to it, and a name match never does it.
**Decided per recipe** and **Always** therefore behave the same here, because each recipe decides by assigning a result set or leaving the tier empty.
The **Award results on a failed check** toggle on the Results tab is not part of this mode.
A failure tier with no result set produces nothing.
While failed checks may produce a result, the **Validation** tab warns about such a tier in a recipe that routes by tier, and you can ignore the warning when producing nothing is what you want.
The system's failure policy still decides what the failed attempt consumes, as [What a failure costs]({% link checks/crafting.md %}#what-a-failure-costs) describes.

Under **Never**, a failure tier is not offered for assignment, and an assignment you made earlier stays saved but stops routing.
The line shows such an assignment struck through, with a note that it does not route and a button to remove it.
It routes again when you permit failure results.

### Name matching

When no result set in the recipe lists a tier, the tier's name is matched to a result set's name.
Case and surrounding spaces are ignored.
A recipe whose result sets share a name once case is ignored cannot be enabled, so give each result set a unique name.

A result set cannot use a reserved name, and a recipe with one cannot be enabled.
A tier with a reserved name produces nothing when matched by name.
The reserved names are these.

- fail, failed, failure, f
- hazard, danger, complication, trap, oops
- miss, missed, m, nothing, none, whiff, whiffed

If the tier's name is neither reserved nor a result set name, the craft stops with a setup problem and spends nothing.

### A single result set needs no routing

A recipe with exactly one result set that lists no tier produces it on any success tier, and produces nothing on a tier with a reserved name.
That recipe never reports a setup problem, and the editor raises no routing warnings for it.
Once its result set lists a tier, the exemption ends, and a craft that rolls any other success tier reports a setup problem.
In a multi-step recipe, a step with one unlisted result set is exempt, and a step with several result sets or a listed tier needs each success tier routed.

### Minimum success tier for fixed routed checks

Fixed outcome tiers are shared by every recipe in the system.
A recipe can carry its own difficulty on top of them by requiring a minimum success tier.

Set it with **Minimum success tier** on the recipe's **Overview** tab.
It appears only when the system's routed check uses fixed tiers, lists the check's success tiers from lowest to highest, and defaults to **No override (use final tier)**.
With a minimum picked, a roll that lands below it fails the craft outright.
The craft takes its normal failure path, so the system's failure policy decides what is consumed, and no result is produced.
A roll on the chosen tier or higher produces its result as usual.

This lets an easy recipe leave the override off while a demanding one requires a higher tier.
The setting does nothing on relative checks or in Routed by ingredients mode, so the control is hidden there.
A check trigger that forces a failure skips the minimum and lands on the lowest-ranked failure tier.
So when a recipe sets a minimum, only that lowest-ranked failure tier's result set can be awarded, and only on such a forced failure.

### What players see

The player's recipe lists every outcome the roll can land in, success and failure tiers labelled as such, with what each one awards.
A tier that awards nothing reads **No award**, and tiers that award the same results appear together as one row.
After a roll, the tier it reached is marked **Your roll**, whether that tier is a success or a failure.
A failed roll that reached no tier, such as a plain failed check, marks none.
A secret roll or a blind GM roll marks none either, because the player is not shown the result.

{% include screenshot.html case="player-crafting-routed-by-check" caption="A recipe routed by check as a player sees it, listing the outcomes the roll can land in." %}

---

## The routing overview

The **Overview** tab of the recipe editor ends with a **Routing** card in both routed modes.
It shows the whole recipe on one screen, with every source beside the result set it produces.
The source is an ingredient set in Routed by ingredients and an outcome tier in Routed by check, with its roll range when the check's tiers are fixed.

Choose another result set from a row's dropdown to re-point it.
That makes the same assignment as **Assign** on the result set's card, and it saves with the rest of the recipe.
A row with no result set reads **Not routed**.
Two markers can sit at the end of a row.

- **default** means the row reaches its result set because nothing is assigned.
  Choosing that same result set from the dropdown assigns it explicitly.
- **shared · N** means N sources produce that result set, so editing its results changes what each of them awards.

A multi-step recipe has one list per step, and a recipe without steps has one list.
A step with no result sets of its own shows the recipe's result sets read-only, and the recipe cannot be enabled until the step has its own.

Under Routed by check, some rows have no dropdown.

- A failure tier the check's failure setting does not permit reads **routing not permitted by this system**.
- A success tier below the recipe's minimum success tier reads **below this recipe's minimum success tier**.
- A **Gap** row names roll values that no tier claims, which a fixed check can leave.
  A roll in a gap matches no tier, so use **Edit outcome tiers** beside it to close the gap on the check.

A failure tier that the setting permits shows **Awards nothing** until you choose a result set for it.
Where the recipe sets a minimum success tier, each such failure tier is marked **only on a forced failure**.

---

## Check your routing before players craft

The recipe's **Validation** tab warns about routing gaps, and none of the warnings stops the recipe from saving.

In Routed by ingredients, the warning is about a result set that no ingredient set leads to, which is never produced.
Assign an ingredient set to it, or remove it.
A result set reached by default raises nothing.

In Routed by check, the warnings apply to a recipe with more than one result set, or with a result set that lists a tier.

- A result set that lists no outcome tier the check currently offers will never be produced, so a roll that succeeds can silently make nothing.
  Under **Never**, a result set listed only on a failure tier counts as listing none.
  Assign it to a tier.
- An outcome tier that no result set lists produces nothing.
  Add a result set for it, or remove the tier from the check.

Both warnings look only for tiers you have assigned, so a recipe with several result sets that routes purely by name raises them even though it works.
To clear them, assign every success tier to its result set.
Choosing the result set a row already reaches by default from its dropdown on the **Routing** card does this for that row in one step.
The tier warning also covers a failure tier while failed checks may produce a result.
A recipe with a single result set that lists no tier raises neither warning.
The same warnings appear on the **Validation** tab of **System Overview**.

Removing a tier from the crafting check also removes it from every result set that listed it.
Fabricate posts a notice saying how many result sets changed.
Open the affected recipes and assign those result sets to a current tier.

---

## When you switch between routed modes

Switching between the two routed modes never deletes a recipe.
Routing data that no longer fits the new mode is kept and flagged in **System Overview** for you to re-author, and it is never silently mis-routed.

When you switch from Routed by ingredients to Routed by check, Fabricate copies the check's roll formula and its difficulty settings into the routed check on **Checks › Crafting**.
Switching the other way copies them back to the pass or fail check.
Fabricate copies only into a check that has no roll formula yet.
Outcome tiers are not copied, so author them on **Checks › Crafting** after switching into Routed by check.

---

## See Also

- [Simple Mode]({% link crafting/recipes/simple.md %}) covers one set of ingredients and one result, with an optional pass or fail check.
- [Progressive Mode]({% link crafting/recipes/progressive.md %}) covers a skill-check value that buys results in difficulty order.
- [Crafting Checks]({% link checks/crafting.md %}) covers how crafting checks are configured.
