---
layout: default
title: Shopping List
nav_order: 1
parent: Player App
---

# Shopping List

The shopping list is a planning tool in the **Crafting** tab.
Queue the recipes you want and it adds up everything you still need to find.
Use it to decide what to gather or buy before you start crafting.

It is its own page.
Choose **Shopping list** in the left column of the **Crafting** tab to open it, and **All recipes** to return to the recipe list.
The column shows how many recipes are queued beside **Shopping list**.
The list stays as you left it while you switch pages and after you craft.

## Plan a set of crafts

1. In the recipe list, choose the cart button on a recipe, labelled **Add to shopping list**.
2. In the shopping list's **Recipes** card, left-click a queued recipe to add another craft of it, or right-click to remove one.
3. Choose the **×** on a queued recipe to drop it, or **Clear** to empty the list.
4. Choose the arrow on a queued recipe to open its details beside the list.

Three cards at the top count your **Planned recipes**, **Missing components** and **Unavailable tools**.
Below them, **Acquire these components** lists the components and essences you are short of.
Each ends in a chip such as "2 / 5 owned", which compares what you carry with what the queue needs.
**Acquire or repair these tools** lists the tools you lack or that are broken, marked **Acquire** or **Repair**.
A component you already own in full is left off, so only shortfalls remain.
A tool that an active [tool station]({% link canvas-interactables.md %}#virtual-present-station-tools) supplies is left off too, and it returns once that station is no longer active.

{% include screenshot.html case="player-crafting-essence-shopping" caption="A queued recipe and the two shortfalls it left behind, an ingot and an essence amount." %}

You can queue a recipe you can already make.
It counts as planned, and the shortfall sections stay empty because there is nothing left to find.

The list does not say what a craft will consume.
The details pane spells that out for the open recipe, whether or not it is queued.

{% include screenshot.html case="fabricate-app-shell" alt="The Fabricate player window on the Crafting tab, with the shopping list on the right reading zero planned recipes, zero missing components and zero unavailable tools above an empty state inviting the player to add recipes to plan the materials they will need, while the centre column lists what the selected craft will use and how many of each the character owns." caption="The shopping list before anything is queued: all three counts read zero and it rests on its empty state, while the details pane still accounts for what the selected craft will use." %}

The list is scratch planning, and it clears when you close the Fabricate window.

## Currency costs

A currency cost follows the same rule as any other material.
An affordable one never appears on the list, and only a cost you cannot pay, or one Fabricate cannot check, shows up.

- A cost you cannot afford shows a **Can't afford** chip and counts toward **Missing components**, the same as a missing item.
- A cost the world's currency setup cannot price shows a **Setup needed** chip in a warning colour.
  You cannot acquire your way out of it, so it does not count toward **Missing components**.
  Ask your GM to fix it, as [Checking your currency setup]({% link world/rules/currency.md %}#checking-your-currency-setup) describes.
- A cost queued for more than one craft shows a **×N** chip when you can afford a single craft, and it does not count toward **Missing components**.
  Fabricate only checks one craft, so it shows the multiplier instead of guessing whether you can afford N of them.
  A cost you cannot afford even once shows **Can't afford** however many crafts are queued.

## See Also

- [Recipes]({% link crafting/recipes/index.md %}) covers how recipes and their ingredients are built.
- [Settings]({% link crafting/settings.md %}#recipe-visibility) covers which recipes each player can see.
- [Tools]({% link tools.md %}) covers the reusable, breakable tools that a recipe can require.
