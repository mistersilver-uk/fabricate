---
layout: default
title: Gathering
parent: Checks
nav_order: 3
---

# Gathering Checks

{: .note }
> **Checks › Gathering** appears only while the **Gathering** feature is switched on for the system.

A system has one gathering check, authored beside the crafting and salvage checks.
Individual gathering tasks do not carry their own check.

## What the check decides

A task set to **Check** on its **Gathering resolution** card is resolved by this check.
The check rolls and produces a named outcome, and the task awards the result set with the same name.
See [Routed Result Selection]({% link gathering/tasks.md %}#routed-result-selection).

A **Check** task in a system with no gathering check reports a setup problem for the GM to fix and does not resolve.
See [Choose how a task resolves]({% link gathering/tasks.md %}#choose-how-a-task-resolves) for the other ways a task can resolve.

A legacy **Progressive** task also rolls this check.
See [Legacy Progressive Tasks]({% link gathering/tasks.md %}#legacy-progressive-tasks).

## What you can author today

On a system left at its default, **Checks › Gathering** shows a read-only **Fixed d100 roll**.
You cannot author the roll there, and no screen switches the page to an editable check.
A **Check** task on such a system has no gathering check to resolve with, so it cannot resolve until the system has one.
Use **Direct** or **d100** for tasks you need to work now.
The **Modifiers** and **On failure** sections still appear on this page.

{% include screenshot.html case="manager-checks-gathering" %}

## Author the check

Where a system already has an editable gathering check, the page has the same five sections as the Crafting page, which are **The roll**, **Outcomes**, **Triggers**, **Modifiers** and **On failure**.
They behave the same way.
See [The Checks screen]({% link checks/index.md %}#the-checks-screen) for the editor, and [Check modifiers]({% link checks/index.md %}#check-modifiers) for the named-modifier library that all three activities choose from.

- Set **Which way is better** to **Lower is better**, or **What the roll is measured against** to **Character value**, to grade a roll under a target or against the gathering character's own value instead of a fixed DC.
A **Check** task can override the **Target** or **Adjustment** for itself.
See [Roll-under and character-value checks]({% link checks/crafting.md %}#roll-under-and-character-value-checks).
- Set the check to **Count successes** to roll a dice pool and count the qualifying dice instead of adding them up.
A **Check** task can override the **Successes needed** for itself.
A counting check can also let a player buy additional dice.
See [Success-counting checks]({% link checks/crafting.md %}#success-counting-checks) and [Additional dice]({% link checks/crafting.md %}#additional-dice).
