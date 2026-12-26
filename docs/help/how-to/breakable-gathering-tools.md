---
layout: default
title: Breakable Gathering Tools
parent: How-To Guides
nav_order: 3
grand_parent: Help
---

# Breakable Gathering Tools

## Problem

How do I require a Tool for gathering and decide what happens when it breaks?

## Short answer

Set the Tool up and add it to the crafting system, as described in [Tools]({% link tools.md %}).
Add it to the task's required Tools, then choose what a break does to the attempt with **Tool breakage** on the **Rules** tab of gathering **Settings**.

## Steps

1. Make the Item a Tool and add it to the crafting system.
See [Create a Tool]({% link tools.md %}#create-a-tool) and [Add a Tool to a crafting system]({% link tools.md %}#add-a-tool-to-a-crafting-system).
2. In **Tool Rules**, choose **Edit rules** on the Tool and open **Breakage**.
Set how it breaks and what happens when it breaks, as in [Tools]({% link tools.md %}#how-a-tool-wears-out), then choose **Save rules**.
3. Open the system's **Gathering** section, choose **Tasks**, and choose **Edit** on the task.
4. On the **Overview** tab, under **Required Tools**, select the Tool, and choose **Save task**.
5. Open the gathering **Settings** page and its **Rules** tab.
In the **Tool breakage** card, set it to **Attempt fails on break** or **Attempt succeeds despite break**.

Required Tools can be picked only from Tools that have been added to this crafting system.
A Tool you have not added does not appear in the list.

## What happens at the table

Before an attempt, Fabricate checks that every required Tool is enabled, owned by the character, not broken and usable.
A Tool that fails its prerequisites with **Tool is unusable** blocks the attempt as though it were missing.
Gathering never applies a Tool's check bonus.

When a Tool breaks, its on-break action always happens.
**Tool breakage** then decides whether the attempt fails and its rewards are withheld, or the attempt keeps its success.
It does not decide whether the Tool breaks.

## When the check decides

By default each Tool decides for itself when it breaks.
To let the gathering check decide, set the **Breakage mode** at the top of **Tool Rules** to **Check-driven**, then add a Tool-breaking trigger to the gathering check under **Checks**.
This works in a system whose attempts roll a check: **Simple** with its check on, **Routed by check**, **Progressive** and **d100 roll**.
A **d100 roll** system's Tool-breaking triggers read the face it rolled; its **Triggers** tab cannot add or list them, so any come from an import or the API.
Choose the mode under **Gathering** > **Settings**.
See [Gathering Checks]({% link checks/gathering.md %}), [Tool breakage triggers]({% link checks/crafting.md %}#tool-breakage-triggers) and [Tools]({% link tools.md %}#tool-breakage-source).
Mark a Tool **Immune** on its **Breakage** tab to keep it out of that breakage.

{% include screenshot.html case="manager-checks-crafting-trigger-break-tools" caption="The Crafting check's Triggers tab, whose break-tools card the Gathering check carries too." %}

{% include screenshot.html case="manager-tool-stress-immune" caption="A Tool marked Immune under a Check-driven breakage mode." %}

A **d100 roll** system, or a **Simple** system with its check off, rolls no check, so a Check-driven mode never breaks its Tools.
Keep **Tool-specific** for such a system.

If a Tool never wears out or breaks as you expect, see [Tools Not Breaking or Tracking Usage]({% link help/troubleshooting.md %}#tools-not-breaking-or-tracking-usage).

## Learn more

- [Tools]({% link tools.md %}).
  Learn the full Tool workflow.
- [Degrading Tools]({% link help/how-to/degrading-tools.md %}).
  Build a limited-use Tool.
- [Canvas Interactables]({% link canvas-interactables.md %}).
  Provide a Tool from a station without the character owning it.
