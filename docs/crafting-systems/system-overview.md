---
layout: default
title: System Overview
parent: Crafting Systems
nav_order: 1
---

# System Overview

{: .gm }
> The System Overview is GM-only, like the rest of the crafting manager.

Use the **Validation** tab of **System Overview** to find out whether players can use a crafting system and to fix what stops them.
The **Settings** tab beside it holds the system's name and features, which are covered in [Crafting Systems]({% link crafting-systems/index.md %}).

Open **System Overview** from the navigation rail with a system selected, then choose **Validation**.
The rail entry and the tab show how many warnings and blocking issues are open, and show nothing when there are none.
An Iterative system's Crafting menu also has a **Validation** entry that opens the same report.

## Read the verdict

The report opens with one of three verdicts.

- **Ready to use** means nothing stops players.
- **Ready, with warnings** means players can use the system, but something probably is not what you intended.
- **Isn't ready** means at least one blocking issue.
  The system still saves.

Three tiles beside the verdict count the checks that passed, the warnings and the blocking issues.
Notes are listed but never counted.

## What players can and cannot see

Fabricate keeps players away from broken setups and still lets you see everything, so you can fix it.
A GM is never hidden from a system or a recipe.

- **A system blocker hides the whole system.**
  Players see none of its recipes or gathering, and any attempt to craft or gather in it is refused.
- **A recipe or gathering environment with a blocking problem cannot be enabled.**
  One that is already enabled shows the problem here until you fix it.
- **A component whose salvage setup is invalid for the current salvage mode is hidden from players.**
  It disappears from their **Salvage** tab.
- **A warning never hides anything.**

A blocking issue that does not hide the whole system leaves the rest of it visible.
Routed salvage with no roll formula or no outcome tiers is one once any component can be salvaged.
It is listed under **System blockers**, and players keep everything else.
Salvage will not resolve until you set it up in **Checks** > **Salvage**.
Before any component can be salvaged, the same gap is only a warning.
The verdict then asks you to fix it so players can use what it affects.

Nothing is stored.
The moment you fix the cause, the blocker clears, and the recipes and gathering reappear for players.
You never re-enable anything by hand.

## Fix a system blocker

A blocker that hides the system appears as a banner above the verdict, and as a **This system has a blocker** warning on the **Settings** tab.
The warning's **Open system overview** button takes you here.
Blockers have no **Open** button of their own, because you resolve them in the setting they name.

These are the blockers, and where to fix each:

- A system in **Routed by check** mode has no routed crafting check roll formula, so no recipe can resolve.
  Set one up in **Checks** > **Crafting**.
- A **Progressive** system has no progressive crafting check, or has components but none with a difficulty of 1 or more.
  Set up the check in **Checks**, and give a component a difficulty.
- An **Alchemy** system is set to a Simple or Tiered check but has no roll formula.
  Set one up in **Checks**, or turn the Alchemy check off.
- Two **Alchemy** recipes share an ingredient signature, so a brew could match either.
  Give one recipe a different or additional required ingredient.

See [Crafting Checks]({% link checks/crafting.md %}) and [Alchemy Mode]({% link crafting/recipes/alchemy.md %}).

## Work through the groups

Issues are grouped by what they affect, always in the same order, with blocking issues above warnings.
A group with no issues shows as passing, so you can see what was checked.
Every system has **System blockers** and **Recipes**.
The rest appear when they apply.

- **Counters**, **Actions**, **Sessions** and **Statuses, adjustments and values** appear in an Iterative system.
- **Gathering environments**, **Gathering tasks** and **Gathering events** appear while Gathering is on.
- **Component salvage** appears while Salvage is on.
- **Other** collects any issue that fits no group above.

An issue on something you can edit has an **Open** button, such as **Open recipe**, **Open environment** or **Open component**.
It takes you to that editor, so you can fix the problem without hunting for it.
