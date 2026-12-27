---
layout: default
title: Events
parent: Gathering
nav_order: 3
---

# Gathering Events

An **event** is a complication that can trigger when a character gathers, such as a rockfall or an ambush.
You write events once in a library, and each environment picks the ones it uses by matching biome and danger, the same way it picks [tasks]({% link gathering/tasks.md %}).
See [Composition]({% link gathering/environments.md %}#composition).

{: .gm }

> Only GMs can create and edit events.

## Create an event

1. In the Crafting Admin panel, select the crafting system and choose **Gathering** > **Events**.
2. Select **Create gathering event**.
3. Open the new event to edit it, then name it and set when it can happen.
4. Select **Save event**.
You stay in the editor after saving.

A new event is saved straight away and is on.
It starts with the **Hazardous** danger and a drop rate of 25.
It matches any automatic environment at **Hazardous** danger or higher.
Turn it off or edit it before players gather in one.

{% include screenshot.html case="manager-gathering-event-editor-normal" caption="The Gathering Event editor, opened from the event browser." %}

## Decide when an event can happen

Use the **Event Matching** and **Danger** cards to set what the event needs.
Leave a field empty and the event matches anything for that field.

- **Danger** holds the event's danger levels, as tags.
An environment has one danger level, and it uses events up to and including that level.
An event with no danger tags suits any level.
- **Biome** limits the event to environments that share at least one of its biomes.
- **Weather** and **Time of day** are checked while players play, not when the environment is built.
An event whose weather or time of day does not match right now stays in the environment and is skipped until it matches.

The **Drop rate** card sets the chance, from 1 to 100, that the event triggers on an attempt before modifiers.
The modifier cards in the inspector beside the editor adjust that chance by weather, time of day, biome and the attempting character.
See [Modifiers]({% link world/rules/modifiers.md %}).

An event that is turned off never triggers for players.
Fabricate warns you before a save that would remove an event from environments that use it today, and names them.
Choose **Save Anyway** to go ahead or **Keep Editing** to go back.

## How events trigger

Each event that matches the environment and passes its weather and time of day rolls on its own, with its own drop rate.
Events never share a roll with each other or with the task's drop rules.
If no event is on and matched, the environment is mechanically safe even when it has a danger level.

The system's rules decide what a triggered event does.
It can leave the attempt successful, or it can make the attempt fail so that nothing is awarded.
They also decide how many triggered events count, and how much of an event a player sees.
In a d100 roll system a task can also tie an event to its failures, so a failed attempt makes the event certain or shifts its chance.
See [Set what a failed d100 attempt awards]({% link gathering/tasks.md %}#set-what-a-failed-d100-attempt-awards).
See [Gathering Rules]({% link gathering/settings.md %}#gathering-rules).

## Open a scene when an event triggers

Drag a scene from the Scenes sidebar onto the **Linked scene** card of an event to link it.
Select **Unlink scene** to remove it.

When the event triggers, the GM sees an **An event occurred** prompt that lists the active players.
Select **Move players** to open the scene for yourself and pull the players you left ticked to it.
If the scene cannot be found, the GM is warned instead.

## Delete an event

**Delete event** cannot be undone.
Fabricate asks you to confirm and names the environments that use the event.
