---
layout: default
title: Modifiers
parent: Rules & Resources
grand_parent: World
nav_order: 3
---

# Modifiers

A modifier is a reusable value worked out from the acting character, such as an ability modifier or a flat bonus.
Write it once under **World > Rules & Resources > Modifiers**, then select it wherever a roll or a chance should depend on the character.

Every activity draws from this one list:

- A crafting, salvage or gathering check adds the modifiers it selects to its roll.
- A gathering drop row or event shifts its drop chance by the modifiers it selects.
- A gathering task's stamina cost can be adjusted per character by the modifiers it selects.

Each place that selects modifiers decides which ones apply and how they combine.
See [Crafting checks]({% link checks/crafting.md %}) for how checks combine them.

## Add a modifier

1. Select **Add modifier**.
2. Give it a **Label**.
3. Enter an **Expression**.
4. Optionally set a **Minimum** or **Maximum**.

An expression is a character-data path such as `@abilities.med.mod`, a number such as `2`, or a dice expression such as `1d4`.
A character-data path needs its leading `@`, and a number or dice expression does not.
The bounds limit what the modifier contributes to a check, and an empty bound means no limit, which is different from zero.
A dice expression is rolled first and then limited, so `1d8` with a maximum of 6 contributes 6 on a roll of 7.
If the minimum is above the maximum, the modifier contributes nothing until you fix the two values.

**Seed presets** adds a standard set of modifiers, and it is available only in Dungeons & Dragons 5e and Pathfinder 2e worlds.
See [Expressions]({% link expressions.md %}) for the full syntax.

{% include screenshot.html case="world-modifiers" caption="The modifier library, shared by crafting, salvage and gathering alike." %}

Deleting a modifier removes it from every crafting system, after you confirm.
Each check that selected it drops it the next time that system is saved.

## Moving between worlds

Exporting a crafting system carries this library with it.
On import, entries merge by id, and an entry already in the destination world wins.
