---
layout: default
title: Quickstart
nav_order: 1
parent: Help
---

# Quickstart

This page takes you from a fresh install to a recipe that a player crafts.
You will install Fabricate, create a crafting system, add two items as components, write a recipe that turns one into the other, and craft it.

{: .gm }
> You do the setup as the GM.
> Fabricate needs Foundry VTT version 13 or later.

Before you start, put two items in your world's Items directory, one to use up and one to make, such as Moonpetal Herb and Healing Potion.
You also need a player character that a player owns.

Prefer to watch?
The first of the [Fabricate video tutorials](https://www.youtube.com/playlist?list=PLSyeLwCsSEjo) makes a healing potion from start to finish, and the rest each cover one feature.
{: .note }

## Install Fabricate

1. In Foundry VTT, go to **Add-on Modules** and choose **Install Module**.
2. Search for "Fabricate", or paste its manifest URL, and choose **Install**.
3. Open your world, go to **Game Settings**, choose **Manage Modules**, tick **Fabricate** and save.

Open the **Items** sidebar.
You now see **Craft Item** and, because you are the GM, **Manage Crafting Systems**.

Testers and patrons install from their own manifest URL.
Fabricate never offers a move between channels as an update, so to change channel you uninstall Fabricate and reinstall it from the other channel's manifest URL.
{: .note }

## Create a crafting system

A crafting system holds a set of components, recipes and rules.
Each system is separate, so a world can have an alchemy system and a smithing system with different recipes.

1. In the **Items** sidebar, choose **Manage Crafting Systems**.
2. Choose **Create system**.

{% include screenshot.html case="manager-systems-empty" caption="The crafting system library with nothing in it, and the first run panel beside it." %}

Fabricate creates a system called "New Crafting System" and opens its System Overview.
Change the **Name** and **Description**, then choose **Save details**.

{% include screenshot.html case="manager-system-edit-normal" caption="A saved system, showing its name and description above the optional feature toggles." %}

The system starts enabled and in Simple mode, where each recipe has one ingredient set and one result set.
You can change the mode later on **Crafting** > **Settings**.
See [Resolution Modes]({% link crafting/recipes/index.md %}#resolution-modes).

## Add the items your recipe uses

Recipes name components, not individual items.
A component is an item you have added to the system.
A copy of that item on a character sheet counts as the component, even after it is renamed.

1. In the rail, choose **Component Rules**.
2. Drag your ingredient and your result from the Items sidebar onto the drop zone at the top.

Each item you drop appears in the list.

{% include screenshot.html case="manager-components-normal" caption="The Component Rules page, with the drop zone above the library it fills." %}

## Write a recipe

1. In the rail, expand **Crafting** and choose **Recipes**.
2. Choose **New recipe**.
   Fabricate creates a draft and opens its editor.
3. On the **Overview** tab, enter a **Recipe name**.
4. On the **Ingredients** tab, choose **Ingredient**, then **Component**, and pick your ingredient.
   Set how many the recipe needs.
5. On the **Results** tab, choose **Result**, then **Component**, and pick the component the recipe makes.
6. Choose **Save recipe**.
   Fabricate returns you to the recipe list.
7. Turn on the switch on your recipe's row.

{% include screenshot.html case="manager-recipes-normal" %}

A new recipe starts disabled, so players cannot craft it until you enable it.
If the recipe will not turn on, reopen it.
Its **Validation** tab lists what the recipe still needs.

## Let players see the recipe

A new system starts in **Knowledge** visibility.
In that mode a player sees a recipe only after learning it from a book or scroll, or while holding one.
For your first test, show every recipe to everyone.

1. In the rail, choose **Crafting** > **Settings**.
2. In the **Recipe visibility** card, choose **Global**.

The change applies at once.
You can pick a stricter mode later.
See [Recipe Visibility]({% link crafting/settings.md %}#recipe-visibility).

## Craft it as a player

1. Drag the ingredient from the Items sidebar onto your player character's sheet, once for each the recipe needs.
2. As that player, open the **Items** sidebar and choose **Craft Item**.
3. In the character bar, choose **Select a character** and pick the character.
4. Select the recipe.
   The recipe reads **Ready to craft** when the character has everything it needs.
5. Choose **Craft 1 item**.

The ingredients are used up, the crafted item appears on the character's sheet, and a result card posts to chat.
No dice roll is involved, because a new system has no crafting check.

You can test as the GM, but the GM sees recipes that players cannot, so only a player's view proves players can see it.

If the recipe does not appear, check that it is enabled and that the system's visibility is **Global**.
If the character is missing from the bar, see [A Character Is Missing From the Character Bar or Rosters]({% link help/troubleshooting.md %}#a-character-is-missing-from-the-character-bar-or-rosters).
For other causes, see [A Recipe Is Missing From a Player's Crafting Tab]({% link help/troubleshooting.md %}#a-recipe-is-missing-from-a-players-crafting-tab).
If the recipe reads **Missing materials**, the character does not carry every ingredient.

## Where to go next

- To let characters collect materials, turn on **Gathering** under **Optional features** on the System Overview, then follow [Gathering]({% link gathering/index.md %}).
  Players then get a **Gathering** button in the Items sidebar, described in [Gathering]({% link player-app/gathering.md %}).
- To give a recipe several ingredient sets, results chosen by a skill check, or steps, see [Recipes]({% link crafting/recipes/index.md %}).
- To change how recipes are revealed to players, see [Settings]({% link crafting/settings.md %}).
- To let ingredients count by quality instead of by name, see [Essences]({% link essences/index.md %}).
- To track crafts and gathers that take time, see the [Journal]({% link player-app/journal.md %}).
- To script Fabricate from macros and other modules, see the [API Reference]({% link api/index.md %}).

## Change the colour theme

Fabricate uses its own colour theme by default.
To change it, open Foundry's module settings for Fabricate and set **Fabricate Theme**.
The choice applies to everyone in the world, and open Fabricate windows update at once.

![Fabricate colour themes](../img/screenshots/fabricate-themes.webp)

**Foundry Native** is a fixed palette inspired by Foundry.
It does not follow your Foundry skin or a third-party theme.
{: .note }
