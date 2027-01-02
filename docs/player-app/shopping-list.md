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

1. In the recipe list, choose the cart button on a recipe, labelled **Add to shopping list**, or choose **Add to shopping list** in the recipe's details.
2. On the **Shopping list** page, set how many of each recipe to plan with the **−** and **+** buttons, or type a number up to 99.
3. Choose the **×** on a recipe to take it off, or **Clear list** to empty the list.
4. Choose a recipe's name to open its details beside the list.

Three boxes at the top count your **Recipes**, what is left **To find** and your **Tools missing**.
With nothing queued there are no boxes, and the page offers **Browse all recipes** instead.
Below them, the page sorts everything those recipes need.
Each queued recipe says what one craft of it needs, such as "Needs 1 Steel Ingot" or "Craftable", with a small symbol beside it.

- **Still to find** lists the components and essences you are short of.
  Each says how many more to get, and ends in a count such as "2 / 5": you have 2 and need 5.
- **Tools to get or repair** lists the tools you lack, marked **Missing**, and the broken ones, marked **Needs repair**.
- **In hand** lists the components and essences you already have enough of.

When two recipes need the same component or essence, the list adds their needs together.
A tool counts once however many recipes use it.
A tool that an active [tool station]({% link canvas-interactables.md %}#virtual-present-station-tools) supplies is left off, and it returns once that station is no longer active.

{% include screenshot.html case="player-crafting-essence-shopping" caption="A queued recipe and the two shortfalls it left behind, an ingot and an essence amount." %}

You can queue a recipe you can already make.
Everything it needs is then **In hand**, and the page says there is nothing left to find.
If a recipe on your list is deleted or hidden from you, its row says **Recipe no longer available**, and you can only remove it.

The list does not say what a craft will consume.
The details pane spells that out for the open recipe, whether or not it is queued.

{% include screenshot.html case="player-crafting-shopping-empty" alt="The Crafting tab's shopping list page with nothing queued: the page title above a panel that fills the page, saying the list is empty and offering a Browse all recipes button." caption="The shopping list before anything is queued: no counts, just an empty state that leads back to the recipe list." %}

The list is scratch planning, and it clears when you close the Fabricate window.

## Undo a change

Adding a recipe, removing one or clearing the list shows a short notice with an **Undo** button.
Undo puts the list back exactly as it was.
You can also press Ctrl+Z, or Cmd+Z on a Mac, while the notice is showing.
The notice goes after a few seconds, or as soon as you change the list or the character.
If you made the change from the keyboard, it stays until you answer it, change something else or use the mouse.

## Currency costs

A currency cost follows the same rule as any other material.
An affordable one never appears on the list, and only a cost you cannot pay, or one Fabricate cannot check, shows up.

- A cost you cannot afford shows a **Can't afford** chip and counts toward **To find**, the same as a missing item.
- A cost the world's currency setup cannot price shows a **Setup needed** chip in a warning colour.
  You cannot acquire your way out of it, so it does not count toward **To find**.
  Ask your GM to fix it, as [Checking your currency setup]({% link world/rules/currency.md %}#checking-your-currency-setup) describes.
- A cost queued for more than one craft shows a **×N** chip when you can afford a single craft, and it does not count toward **To find**.
  Fabricate only checks one craft, so it shows the multiplier instead of guessing whether you can afford N of them.
  A cost you cannot afford even once shows **Can't afford** however many crafts are queued.

## See Also

- [Recipes]({% link crafting/recipes/index.md %}) covers how recipes and their ingredients are built.
- [Settings]({% link crafting/settings.md %}#recipe-visibility) covers which recipes each player can see.
- [Tools]({% link tools.md %}) covers the reusable, breakable tools that a recipe can require.
