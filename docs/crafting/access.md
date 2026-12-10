---
layout: default
title: Access
parent: Crafting
nav_order: 2
---

# Access

{: .gm }
> **Access** is GM-only.

Use **Access** to choose which characters and players can see each recipe in a **Restricted** system.
The **Access** section appears in the **Crafting** menu only while the system's visibility mode is **Restricted**.
See [Settings]({% link crafting/settings.md %}#recipe-visibility) to change the mode.

## Grant a recipe

1. Open **Crafting** > **Access** and select a recipe.
   Each recipe row shows how many characters and players it is granted to, or **No access** when it is granted to no one.
2. In the inspector on the right, switch on each character or player who should see the recipe.
   Search a list by name to find someone quickly.
3. Switch someone off to take the recipe away from them.

Each change applies as soon as you make it, so there is no save step.
Use the **Access** filter above the list to show only **Granted** recipes or recipes with **No access**.

{% include screenshot.html case="manager-recipe-edit-access-inspector" caption="A recipe's grants, character by character, with the players listed below them." %}

## Who sees a granted recipe

A player sees a recipe when you grant it to them directly, or to a character they control.
A player controls a character when it is their assigned character or they own it.
GMs always see every recipe and are not on the list.

A recipe nobody has been granted is hidden from every player.
This suits a recipe you are still drafting.
Outside an Alchemy system, a recipe you grant stays uncraftable for players while it is locked, as [Recipes]({% link crafting/recipes/index.md %}) describes.

In an Alchemy system a grant only decides which recipes appear in a character's **Known recipes** list, because brewing is never gated.
See [Alchemy systems]({% link crafting/settings.md %}#alchemy-systems).
