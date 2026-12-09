---
layout: default
title: Salvage
parent: Checks
nav_order: 2
---

# Salvage Checks

{: .gm }
> **Checks › Salvage** appears only while the **Salvage** feature is on for the system.

The salvage check is the roll that decides what a component yields when a player breaks it down.
It is separate from the recipe crafting check, so a system can have both.
Everything a player sees when they salvage comes from the salvage check.

## When you need one

**Routed by check** and **Progressive** salvage need a salvage check with a roll formula.
Simple salvage does not.
Without a roll formula, a Simple salvage awards its result set with no roll.
See [Salvage resolution mode]({% link components/salvage.md %}#salvage-resolution-mode) for what each mode awards.

## Set up the check

The page has the same five sections as the Crafting page, and they work the same way.
See [The Checks screen]({% link checks/index.md %}#the-checks-screen) for the editor, and [Check modifiers]({% link checks/index.md %}#check-modifiers) for the named modifiers all three checks draw on.

What **Outcomes** holds depends on the salvage resolution mode.

- **Simple** has a pass and a fail.
- **Routed by check** has outcome tiers, and each component routes its result sets onto them.
- **Progressive** has an award mode, and each result's difficulty is set on the component it recovers.

A salvaged component has one ingredient, so there is no routing by ingredient set.

To grade the roll under a target, or against the salvager's own character value, set **Which way is better** to **Lower is better**, or set **What the roll is measured against** to **Character value**.
See [Roll-under and character-value checks]({% link checks/crafting.md %}#roll-under-and-character-value-checks).

To roll a dice pool and count qualifying dice, set the check to **Count successes**.
See [Success-counting checks]({% link checks/crafting.md %}#success-counting-checks).
A counting salvage check can also let a player buy additional dice, for a single roll and a batch alike.
See [Additional dice]({% link checks/crafting.md %}#additional-dice).

{% include screenshot.html case="manager-checks-salvage-modifiers" caption="The salvage check's Modifiers tab." %}

## Choose what a failed salvage costs

The **On failure** section sets what a failed salvage costs the player, and it is separate from the crafting policy.

- **Consume the item on a failed check** is on by default.
  The item is used up even when the check fails.
- **Break tools on a failed check** is off by default.
  Turn it on to allow normal Tool breakage after a failed check.

The section also has the policy that decides whether a failed check can produce a result at all.
See [Produce a result on a failed check]({% link checks/crafting.md %}#produce-a-result-on-a-failed-check).

{% include screenshot.html case="manager-checks-salvage-on-failure" caption="The salvage check's On failure tab." %}

## Set a difficulty for one component

A component can override the difficulty this check uses for it alone, as a **Salvage DC override**, **Target override**, **Difficulty adjustment override** or **Successes needed override**.
Which one it shows follows how this check measures the roll.
See [Override the difficulty for one component]({% link components/salvage.md %}#override-the-difficulty-for-one-component).

To see what players do with the result, see [Salvaging from the Inventory tab]({% link components/salvage.md %}#salvaging-from-the-inventory-tab).
To set what an individual component yields, see [Component salvage]({% link components/salvage.md %}#component-salvage).
