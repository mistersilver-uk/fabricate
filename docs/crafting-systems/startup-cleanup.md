---
layout: default
title: Startup Cleanup
parent: Crafting Systems
nav_order: 2
---

# Startup Cleanup

Each time Fabricate loads in a browser, it deletes saved records that point at crafting systems, recipes or components that no longer exist.
You do not start it, and it shows no message.
Read this page when something you expected to find is gone after you deleted content or restored a world.

## What it removes

On each load, Fabricate removes the following:

- Crafting runs in progress and crafting history that name a recipe or crafting system that no longer exists.
- Salvage runs in progress and salvage history that name a crafting system or component that no longer exists.
- A character's record of having learned a recipe that no longer exists.
- Old crafting runs that could never finish, left by an earlier version, for a single-step recipe with no time requirement.
- The last system chosen in the **Crafting Systems** window and on the Alchemy tab, when that system no longer exists.
- The last gathering character, when that character no longer exists or the user can no longer choose it.
- A player's saved order for progressive results, for each recipe or salvageable component that no longer exists.

Each browser cleans up only what it can edit.
A player's browser clears that player's preferences and the characters they own, and a GM's browser clears the rest.
When nothing is stale, nothing is written.

## When it matters

Deleting a crafting system, recipe or component leaves other people's saved records pointing at it, for example a player who had a session open in another tab.
The same happens when a browser remembers a system that a restored backup does not contain.
The cleanup on the next load removes those records, so they cannot cause unexpected behaviour in the crafting windows.

Removed history cannot be recovered from inside Fabricate.
Keep a world backup if you might want a deleted recipe's craft history or a character's learned recipes back.

## When it is skipped

Fabricate skips the cleanup for a load, and deletes nothing, when it cannot confirm that its list of systems, recipes and components is complete.
This can happen while an upgrade is still repairing component references.
The next load runs the cleanup as normal.
