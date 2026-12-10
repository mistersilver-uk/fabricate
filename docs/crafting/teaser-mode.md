---
layout: default
title: Teaser Mode
nav_order: 1
parent: Settings
grand_parent: Crafting
---

# Teaser Mode

Teaser mode lets players see that a recipe exists before they have discovered how to make it.
A recipe a character has not discovered shows to players with its name, picture and category and an **Undiscovered** status.
Its ingredients, results and other details stay hidden until the character earns enough discovery progress.
GMs always see every recipe in full.

## Turn it on

Teaser mode is unfinished, and no screen sets it up.
The **Recipe visibility** card in [Settings]({% link crafting/settings.md %}#recipe-visibility) does not offer it, and the recipe editor has no teaser options.
It can be turned on only through the API, as [Teaser mode]({% link api/system-manager.md %}#teaser-mode) in the API reference describes.

While teaser mode is on, it replaces the visibility card's choice, and saving the card does not turn it off.
A system that was put into teaser mode in an earlier version stays in it, and its card may show **Global**.
Teaser mode does not apply to an Alchemy system.

## What players see

An undiscovered recipe appears in the player's **Crafting** tab marked **Undiscovered**.
Its detail reads "Discover this recipe to reveal its details", and it cannot be crafted.
Once the character has discovered it, the recipe shows in full and can be crafted.

Players do not yet see how close they are to discovering a recipe.
A progress bar and a teaser description for each recipe are planned and not yet available.

## How a character discovers a recipe

Each character has its own discovery progress for each recipe, from 0 to 100.
A recipe is discovered when that progress reaches the recipe's threshold, which is 100 unless the recipe sets another.
A recipe can also opt out of teaser mode, and then it shows normally.

Progress comes from two sources:

- **GM-set progress:** the GM sets a character's progress for a recipe with a macro that calls the recipe visibility service.
  See [Teaser mode]({% link api/visibility-service.md %}#teaser-mode) in the Recipe Visibility Service API for the call.
- **Fragments:** a fragment is an item linked to the system, along with the recipes it advances and how much progress it adds.
  When a character receives the item, or a copy of it, Fabricate adds that progress for each of those recipes at once.
  The player does nothing, and receiving the item is enough.
  Fabricate watches for fragments only when the system's teaser settings are switched on and its discovery method is fragments or both.
