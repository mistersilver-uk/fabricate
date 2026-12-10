---
layout: default
title: Effect Transfer
nav_order: 1
parent: Essences
---

# Effect Transfer

{: .gm }
> Effect transfer is set up by the GM.

Effect transfer lets a crafted item inherit active effects from its ingredients.
Each essence points at a source component, and the effects on that component's item are copied onto the crafted item.
Crafting with Fire-essence ingredients can then give the result a fire-resistance or burning effect.
For the set-up steps, see [Effect Transfer]({% link help/how-to/effect-transfer.md %}).

## What must be on

Effects transfer only when all three of these are on.

- **Essences** for the crafting system.
- **Effect transfer** for the crafting system.
- Effect transfer for the recipe.

Turn on the two system features under **Optional features** on **System Overview**.
The recipe's setting is off for every recipe by default, so a system with both features on still transfers nothing until you turn it on per recipe.
The recipe editor has no switch for it, so set it through the [Crafting Engine API]({% link api/crafting-engine.md %}#effect-transfer-gating).
Macros can also set the system's features through the [CraftingSystemManager API]({% link api/system-manager.md %}).

## What transfers

When a craft creates its result, Fabricate looks at the essences carried by the ingredients that were used.
For each one it takes every active effect on the essence's **Active effect source** and copies them all onto the crafted item.
The effects are not scaled by how much of the essence the ingredients carried.

A crafted item that receives effects never merges into an existing stack of the same item.
It arrives as its own item, even when the system and recipe have effect transfer on and no effect ends up copied.

## What stops effects from transferring

Nothing warns the player when an essence is skipped.
An essence passes nothing on when any of these is true:

- None of the ingredients used carries it.
- It is **Disabled** in the system.
  A disabled essence still counts as an ingredient, but its effects are never copied.
- It has no **Active effect source**.
- Its **Active effect source** no longer resolves, for example because the component was deleted.

The essence's **Validation** tab names a source that no longer resolves.
See [Set what an essence does on craft]({% link essences/index.md %}#set-what-an-essence-does-on-craft).

## Example

An Alchemy system has essences on.
Its Fire essence has the Flame Shard component as its **Active effect source**, and the Flame Shard's item carries a Fire Resistance effect.
A Potion of Fire Resistance recipe has effect transfer turned on and consumes a Dragon Scale that carries Fire.
The brewed potion arrives with Fire Resistance on it.

## See also

- [Effect Transfer how-to]({% link help/how-to/effect-transfer.md %}).
  Set it up step by step.
- [Essences]({% link essences/index.md %}#transfer-effects-to-crafted-items).
  Create essences and choose each one's **Active effect source**.
- [Crafting Systems]({% link crafting-systems/index.md %}).
  Turn on the **Essences** and **Effect transfer** features.
- [Crafting Engine API]({% link api/crafting-engine.md %}#effect-transfer-gating).
  Turn on effect transfer for individual recipes.
