---
layout: default
title: Effect Transfer
parent: How-To Guides
nav_order: 4
grand_parent: Help
---

# Effect Transfer

{: .gm }
> Setting this up is GM-only.

## Problem

How do I make a crafted item inherit active effects from the ingredients that went into it?

## Short answer

Link each essence to a component whose active effects it carries, give your ingredients amounts of that essence, and turn effect transfer on for the system and for each recipe.
The recipe switch is not in the recipe editor, so it is set through the API.

## Steps

1. Open **System Overview** from the navigation rail, and on its **Settings** tab turn on **Essences** and **Effect transfer** under **Optional features**.
2. Create the essences, for example Fire and Frost, and add them to the system.
   See [Create an essence]({% link essences/index.md %}#create-an-essence) and [Add an essence to a crafting system]({% link essences/index.md %}#add-an-essence-to-a-crafting-system).
3. In **Essence Rules**, choose **Edit rules** on an essence.
   On the **Active effect source** card, turn on **Override the world default for this system**, drop the component whose active effects represent that essence, and choose **Save rules**.
   You can set a world default on the essence's Essence Catalogue entry instead.
4. Give the ingredients their essence amounts, for example a Dragon Scale with 3 Fire.
   See [Give components essence values]({% link essences/index.md %}#give-components-essence-values).
5. Turn on effect transfer for each recipe that should pass effects on.
   The recipe editor has no switch for this, so set it through the [Crafting Engine API]({% link api/crafting-engine.md %}#effect-transfer-gating).
   To change a recipe that already exists, update it through the [RecipeManager API]({% link api/recipe-manager.md %}).
6. Craft the recipe with those ingredients, then open the crafted item and check its effects.

Only the essences carried by the ingredients the craft actually uses pass their effects on.
If nothing arrives, see [What stops effects from transferring]({% link essences/effect-transfer.md %}#what-stops-effects-from-transferring).

## Learn more

- [Effect Transfer]({% link essences/effect-transfer.md %}).
  What transfers, and every condition that stops it.
- [Essences]({% link essences/index.md %}).
  Create essences, add them to systems and give components amounts.
