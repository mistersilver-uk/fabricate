---
layout: default
title: Gathering
nav_order: 11
has_children: true
---

# Gathering

Gathering lets characters collect components from places you define, such as a forest or a mine.
You set up the places, what can be gathered there and what can go wrong.
Players then gather from the Gathering window, described in [Gathering]({% link player-app/gathering.md %}).

{: .gm }

> Only GMs can set up gathering.

## Turn gathering on

Gathering is off until you turn it on for a crafting system.

1. In the Crafting Admin panel, select the crafting system and open **System Overview**.
2. On the **Settings** tab, switch on **Gathering** under **Optional features**.

The switch applies at once.
A **Gathering** group appears in the rail for that system, and every player gets a **Gathering** button in the Items Directory header.
Turning gathering off on every system removes the button.

{% include screenshot.html case="manager-system-edit-normal" caption="The optional features on a system, with Gathering turned on." %}

## Set gathering up

Build the pieces in this order, because each page uses the one before it.

1. [Settings]({% link gathering/settings.md %}) holds the system's gathering mode and the rules every environment in the system shares, including stamina, resource nodes and how events and rewards are chosen.
2. [Tasks]({% link gathering/tasks.md %}) are the reusable things a character can attempt, with what each one drops and what it needs.
3. [Events]({% link gathering/events.md %}) are the reusable complications that can trigger during an attempt.
4. [Environments]({% link gathering/environments.md %}) are the places themselves, and each one picks its tasks and events out of those libraries.

## Where the gathering check lives

Each crafting system has one gathering mode, chosen under **Gathering** > **Settings**: **Simple**, **d100 roll**, **Routed by check** or **Progressive**.
In **Routed by check** the system's gathering check resolves every task, and you author it beside the crafting and salvage checks.
See [Checks › Gathering]({% link checks/gathering.md %}).

Drop rules and events can also adjust their chances with modifiers from the world's modifier library.
See [Modifiers]({% link world/rules/modifiers.md %}).
