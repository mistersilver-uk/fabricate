---
layout: default
title: System Overview
parent: Crafting Systems
nav_order: 1
---

# System Overview

{: .gm }
> The System Overview is GM-only.
> The whole crafting manager is GM-scoped.

The **Overview** is a single place to see every validation issue across a crafting system and jump straight to whatever owns each one.
Open it from the **Overview** button in the manager rail when a system is selected.
The button shows a count badge of the open critical and warning issues, so you can tell at a glance whether a system needs attention.
The same report appears on the **Validation** tab of the system's page, and on **Validation** in the **Crafting** menu of an Iterative system.

## The Verdict

The report opens with a verdict card that states the system's readiness:

- **Ready to use** means nothing blocks players from the system.
- **Ready, with warnings** means players can use the system, but something probably isn't intended.
- **Isn't ready** means the system has blocking issues.
  A system with blocking issues still saves.
  The card adds that players can't use the system only when something blocks the whole system.
  Otherwise it says to fix the blocking issues so players can use what they affect.

Beside the verdict, three tiles count the checks that passed, the warnings, and the blocking issues.
Notes are listed but never counted.

## Groups

Issues are grouped by what they affect, and the groups always appear in the same order.
A group with no issues is shown as passing, so you can see what was checked.
Within a group, blocking issues sit above warnings.

An Iterative system shows these groups:

- **System blockers** are problems that make the whole system unusable.
  They have no deep-link of their own because the Overview is where you resolve them.
- **Counters**, **Actions**, **Sessions** and **Statuses, adjustments and values** list the problems in the system's iterative setup.
- **Recipes** lists per-recipe problems, such as a recipe with no name, a result set that is not assigned to any check outcome, or a result set that no ingredient set reaches.

The other group sets show these groups when the feature behind them is on:

- **Gathering environments**, **Gathering tasks**, and **Gathering events** list problems with your gathering setup.
  They appear only while gathering is on.
- **Component salvage** lists components whose salvage setup is invalid for the current salvage mode.
  It appears only while salvage is on.
- **Other** collects any issue that does not fit a group above.

Each issue that affects an editable thing has an **Open** button (such as **Open recipe**, **Open environment**, or **Open component**) that takes you straight to that editor, with the right tab selected, so you can fix the problem without hunting for it.

When a system has no issues, the verdict says it is ready to use and every group shows as passing.

## System Blockers

A **system blocker** is a problem serious enough to make the entire system unusable until you fix it.
Examples include:

- The system is in Routed by check mode but has no routed crafting check, so no recipe can resolve.
- Progressive mode with no progressive crafting check, or no component with a difficulty of 1 or more.
- Two recipes share an ingredient signature in Alchemy mode, so attempts are ambiguous.

When a system has a blocker, the report keeps a banner above the verdict card.
The **System settings** page shows a matching banner with an **Open system overview** link, so you are warned wherever you are working.

While a blocker is present, players cannot see or use any of the system's recipes.
See [How Players See a Broken System](#how-players-see-a-broken-system).

Blockers are worked out live and are never stored.
The moment you fix the underlying gap, the blocker clears and the system becomes usable again on its own.
You never have to re-enable recipes by hand.

## How Players See a Broken System

Fabricate keeps players from running into broken setups, while still letting GMs see everything so they can fix them.

- **A system blocker hides the whole system.**
  While a system has a blocker, players see none of its recipes or gathering, and any attempt to craft in it is refused.
  GMs still see the system and all of its recipes.
- **A per-entity problem hides only that entity.**
  When a single recipe or component is broken but the system as a whole is fine, only that one recipe or component is hidden from players.
  The rest of the system stays visible and usable.
- **GMs always see everything.**
  A GM is never hidden from a broken system or a broken recipe, so you can always reach what needs fixing.

Because these checks run live, hidden recipes reappear for players the moment you resolve the problem.
Nothing is permanently disabled behind the scenes.
