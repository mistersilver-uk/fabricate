---
layout: default
title: Character Prerequisites
parent: Rules & Resources
grand_parent: World
nav_order: 2
---

# Character Prerequisites

A character prerequisite is a reusable pass or fail test on the acting character, such as "Smith's Tools proficiency is at least 1".
Write it once under **World > Rules & Resources > Character prerequisites**, then require it wherever you want to limit who may act.

Prerequisites gate four things:

- Who may learn a recipe from a book or scroll, while the book's **Limited learning** is on.
  See [Books & Scrolls]({% link crafting/books-scrolls.md %}).
- Whether a character can use a tool that requires it.
  See [Tools]({% link tools.md %}).
- Who may take an Iterative action.
- Who may start an Iterative recipe.
  See [Iterative recipes]({% link crafting/recipes/iterative.md %}) for both.

Every prerequisite a book, tool, action or recipe requires must pass.

## Add a prerequisite

1. Select **Add prerequisite** and give it a **Name**.
2. Enter the **Property path** of the value on the character that you want to test.
3. Choose an **Operator**, such as **at least** or **is true**.
4. Enter a **Value**.
   The operators **is true**, **is false** and **exists** need no value.

**Seed presets** adds a standard set of prerequisites, and it is available only in Dungeons & Dragons 5e and Pathfinder 2e worlds.

A property path names one value on the character and does no arithmetic, so it is not a roll expression.
A path that does not exist on the character reads as 0 or false, so check the path if a prerequisite never passes.
See [Expressions]({% link expressions.md %}) for the paths each game system uses.

{% include screenshot.html case="world-prerequisites" caption="The prerequisite library, each entry naming the character property it tests." %}

Deleting a prerequisite removes it from every crafting system, after you confirm.
A book, scroll or tool that required it stops gating on it.
An Iterative action or recipe that requires it blocks new workpieces until you remove the requirement there.

## Moving between worlds

Exporting a crafting system carries this library with it.
On import, entries merge by id, and an entry already in the destination world wins.
