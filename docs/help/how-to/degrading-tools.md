---
layout: default
title: Degrading Tools
parent: How-To Guides
nav_order: 2
grand_parent: Help
---

# Degrading Tools

## Problem

How do I make a Tool or workstation wear out and eventually break after repeated crafting use?

## Short answer

Make the Item a Tool in the Tools Catalogue, add it to the crafting system, and give it **Limited uses** and an on-break action in **Tool Rules**.
Then require it on a recipe.

## Steps

1. Open the Crafting System Manager and choose **Tools Catalogue** in the World section of the navigation rail.
2. Drag the Item from the Items directory or a compendium onto **Drag an Item here to make it a Tool**.
3. Select the crafting system, choose **Tool Rules**, set the filter to **All world tools**, and choose **Add to system** on the Tool.
4. Choose **Edit rules** and open **Breakage**.
5. Check that the **Breakage mode** at the top of **Tool Rules** is **Tool-specific**, or **World default** while the world default is **Tool-specific**.
6. On the **How this Tool breaks** card, turn on its override switch if the card is marked **Inheriting**, choose **Limited uses**, and set **Uses per copy**.
7. On the **When it breaks** card, turn on its override switch if it is marked **Inheriting**, and choose **Destroy the item**, **Mark as broken** or **Replace with component**.
8. For **Replace with component**, drop a Component on **Replacement component**, or click to search for one.
9. Open **Validation**, clear any issue, and choose **Save rules**.
10. Open the recipe from **Recipes**, go to its **Tools** tab, and choose **Add global tool** to require the Tool for the whole recipe.

Choose **Unlimited uses** instead of **Limited uses** for a Tool that is tracked but never breaks.
See [Tools]({% link tools.md %}#how-a-tool-wears-out) for the other breakage mechanics.

## How usage is counted

Each copy of the Item counts its own uses.
A Tool with **Uses per copy** set to 5 breaks on its fifth use, and a fresh copy starts again at zero.
A successful craft, salvage or gather counts as a use.
A failed crafting or salvage check counts only when **Break tools on a failed check** is on for that check.
See [Tools]({% link tools.md %}#how-a-tool-wears-out) for where to set it.

## Damaged and repairable Tools

**Replace with component** suits a damaged variant that should become a crafting ingredient.
Choose a Component other than the Tool's own, then make a repair recipe that consumes it.
A recipe can award only a Component, so the recipe gives back the working Tool only if the Tool's Item is also a Component in this system.

{% include screenshot.html case="manager-tool-stress-replacement" caption="A Tool set to break on a dice expression and leave a component behind when it does." %}

**Mark as broken** keeps the Item but it stops counting as the Tool, and it can hold **Repair requirements**.
Repair is planned and is not yet available, so those requirements are saved but not used.
See [On-break actions]({% link tools.md %}#on-break-actions).

{% include screenshot.html case="manager-tool-stress-repair" caption="A Tool set to mark itself broken when it breaks, over the ingredient groups its repair would take." %}

If a replacement cannot be created, Fabricate keeps the original Tool.

## Learn more

- [Tools]({% link tools.md %}).
  Learn about creating Tools, adding them to systems, prerequisites, bonuses and breakage.
- [Breakable Gathering Tools]({% link help/how-to/breakable-gathering-tools.md %}).
  Use the same Tool in a gathering task.
