---
layout: default
title: Environments
parent: Gathering
nav_order: 1
---

# Gathering Environments

An **environment** is a place characters can gather in.
You do not write its tasks and events there.
Instead it picks them out of the system's libraries, by matching biome and danger or by a list you choose.
Build the [tasks]({% link gathering/tasks.md %}) and [events]({% link gathering/events.md %}) first, then compose them into environments.

{: .gm }

> Only GMs can create and edit gathering environments.

## Create an environment

1. In the Crafting Admin panel, select the crafting system and choose **Gathering** > **Environments**.
2. Select **Create environment**.
The new environment is a draft, and it is off until you turn it on.
3. On **Overview**, name it, add its biomes, set its danger level and choose a task selection mode.
4. Open **Tasks** and **Events** to see what the environment composes, and adjust the lists.
5. Open **Validation** to see what is missing.
6. Turn the environment on, then select **Save**.
You stay in the editor after saving.

{% include screenshot.html case="manager-environments-browse-normal" caption="The Environments browser, which lists every environment in the selected system." %}

An environment saves even while incomplete, but it can only be turned on once it composes at least one task.
If you leave with unsaved changes, Fabricate asks whether to **Save**, **Discard Changes** or **Keep Editing**.
**Duplicate environment** copies an environment into a new draft.
**Delete environment** also removes the active and past gathering runs that reference it.
**Delete environment** becomes available once the environment has been saved.

## What you set on Overview

{% include screenshot.html case="manager-environment-edit-placeholder" caption="The environment editor's Overview tab, where these settings are made." %}

- **Name**, **Description** and image are what you and players read.
- The on and off switch decides whether players can gather here.
A disabled environment cannot be gathered in, and players still see it as a locked card with no tasks.
- **Biomes** decide which tasks and events match.
A task or event matches when it shares at least one biome with the environment, and one with no biomes matches any.
- **Danger level** is a ceiling for events.
Events up to and including this level can appear, and it runs from **Safe** up to **Extreme**.
An environment with a danger level is still mechanically safe if no matching event is enabled.
- **Player-facing behaviour** is **Targeted** or **Blind**.
Targeted shows players each visible task.
Blind shows one generic gather action that picks a hidden task for them.
See [Blind Mode]({% link gathering/settings.md %}#blind-mode).
- **Composition mode** is **Automatic** or **Manual**.
See [Composition](#composition).
- **Realms** appears only when **Travel & Realms** is on under **Optional features** for the system.
Players can gather here when their party is in one of the chosen realms.
See [Realms & travel]({% link world/travel/index.md %}) for the rest of the location rules.

### Link a scene

The **Linked scene** card at the foot of **Overview** ties the environment to a Foundry scene.
Drag a scene from the Scenes sidebar or a compendium onto the card to link it, and select **Unlink scene** to remove it.
The scene supplies the environment's image, and you cannot choose another until you unlink.

While a scene is linked, a character can only gather here when the player is viewing that scene and the character has a token on it.
GMs are held to the same rule.
If the linked scene is deleted, the card reads **Scene not found** and keeps the reference.
Players stay blocked until you link another scene or unlink the missing one.

## Current weather and time of day

Weather and time of day are not environment settings.
They are conditions the GM sets under **Gathering** > **Settings**, on the **Conditions** tab, in the **Weather conditions** and **Times of day** panels.

- Choose **Current weather** and **Current time of day** from the values the system defines.
Only a GM can change them, and changing one updates every system that offers the same value.
The gathering listings refresh for everyone.
- Add, rename and remove values in the same panels.
A system starts with default biomes, weather and times of day, so you only add your own.
You cannot remove the last value of a weather or time-of-day list while its matching is on, so turn matching off instead.
- Turn a panel's switch **Off** to make tasks and events ignore that condition altogether.
- Each time of day has a **Starts at** hour.
The **Times of day** bar draws the day, and you can drag a divider or use the stepper to move a start hour.
The day is as long as the world calendar says, or 24 hours when there is no calendar.
Start hours never change the current time of day, which you set by hand.

A task or event whose weather or time of day does not match the current condition is still part of the environment.
It shows a **Waiting** marker in the editor, players see the task but cannot attempt it, and a waiting event is skipped.
A blind environment never draws a waiting task while **Blind candidate gate** keeps only tasks the character can attempt.
It becomes available as soon as the current condition matches.

## Composition

**Composition mode** on **Overview** decides which library tasks and events the environment uses.
Neither mode can use a task or event that is switched off in its library.

- **Automatic** includes every matching task and event.
You can **Exclude** one, and you can **Force add** a non-matching one from the **Non-matching** section.
A record you both force add and exclude stays out.
Switching from manual to automatic never makes force added records available that you did not add in automatic mode.
- **Manual** includes only what you add.
It does not filter by biome or danger, so the **Tasks** and **Events** tabs show **Included in this environment** and **Available to add** only.
Use **Add** to include a record and **Remove** to take it back out, and there is no Force add or Exclude.

An automatic environment needs no placeholder task when matching library tasks already exist.

Switching modes keeps both lists.
A force added record becomes available again if you switch to manual and back, so check **Non-matching** and **Excluded** after switching.
A row marked "Enable in library first" is switched off in its library and cannot be added until you turn it on there.

{% include screenshot.html case="manager-environment-edit-automatic-force-add" caption="An automatic environment's Tasks tab, with the row menu open on Force add for a non-matching task." %}

### Adjust a record for one environment

Select the chevron on any row to open that row's settings for this environment only.
They never change the library task or event.

- **Available nodes** appears for a task with a resource node.
It sets how many nodes are left in this environment.
- **Apply drop-rate adjustments** switches the environment's adjustments on or off.
While it is off the saved values are kept but count as zero.
- **Drop-rate adjustment (-100% to +100%)** raises or lowers a drop's base chance here.
A task has one for each drop and an event has one for itself.
Use **Clear** to remove an adjustment.

In a **Blind** environment, each task row also has a **Weight**, and the row shows its selection share.
A task with weight 0 is never picked.

The panel beside the list is read-only, so make changes in the rows.

### Rank events

When the system's **Events** rule is **Highest ranked triggered event** or **Limit to first N by rank**, the included events become an ordered list.
Drag a row's handle or use its up and down buttons to reorder, and the order is the rank used when more than one event succeeds on the same attempt.
See [Gathering Rules]({% link gathering/settings.md %}#gathering-rules).

{% include screenshot.html case="manager-environment-edit-events" caption="An automatic environment Events tab, with everything matching and nothing excluded." %}

## Check an environment before you turn it on

The **Validation** tab lists what is missing.
You can save an environment that is off with any of these open, but this one stops it being turned on.

- The environment composes no task, or every task it composes is waiting on the current weather or time of day.

These only warn.

- No description, no biome or no linked scene.
- A task with no description for players.
- A danger level with no event available at it.
- A task or event that is included but does not match the environment, which still works.
- Tasks or events you excluded.

Each row about a task or event has a **View** action that opens it.
