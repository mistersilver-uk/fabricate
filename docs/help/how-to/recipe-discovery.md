---
layout: default
title: Recipe Discovery
parent: How-To Guides
nav_order: 1
grand_parent: Help
---

# Recipe Discovery

{: .gm }
> Setting this up is GM-only.

## Problem

How do I make players discover recipes during play instead of seeing every recipe from the start?

## Short answer

Put the crafting system in **Knowledge** visibility, then write each recipe into a book or scroll in **Books & Scrolls** and hand it to a character.
A character who learns a recipe from it keeps that recipe, even after the book is gone.

## Steps

1. Open **Crafting** > **Settings** and choose **Knowledge** on the **Recipe visibility** card.
   New systems start in **Knowledge**, so you may not need to change anything.
   The choice applies at once and never deletes or rewrites a recipe.
2. Open **Books & Scrolls** in the **Crafting** menu and drag an item from the Items sidebar or a compendium onto the drop area.
   Any item can be a book or scroll, such as a ring or a plain note.
3. On the **Contents** tab, choose **Edit recipes**, tick the recipes this item teaches, and choose **Apply**.
4. On the **Limits** tab, decide how the item is learned from.
   - **A one-time scroll.**
     Leave **Limited learning** off.
     When someone drops the scroll on a character, Fabricate learns each enabled recipe in it that the character does not know yet and qualifies for, and the scroll is used up.
     A scroll that teaches nothing new is kept.
   - **A book the player keeps.**
     Turn on **Limited learning**, set **Recipes allowed** to the number of recipes the book teaches, and choose what **Limit applies** to.
     Choose **Per copy** for a book a player reads alone.
     **Across all copies** shares one allowance between every copy in the world, and only a GM can use it up, so a player who chooses **Learn** is told to ask the GM.
     Dropping the book on a character learns nothing, so the player opens the **Inventory** tab, selects the book, and chooses **Learn** on each recipe.
5. Choose **Save recipe item**.
   Saving returns you to the list, so reopen the item if you want to check it again.
6. Give the item to a character, for example by dragging it onto their sheet.

The player sees a kept book under the **Books & Scrolls** filter on the **Inventory** tab.
Fabricate also shows a notification naming the recipes learned when the scroll is dropped on the character.

## How the book works at the table

- **Carrying a book is enough to craft its recipes.**
  In **Knowledge** visibility, a character who holds a copy that is not spent can see and craft its recipes without learning them.
  Learning is what keeps a recipe after the copy is gone.
- **A recipe's own tab only reads back.**
  A recipe's **Books & Scrolls** tab lists which books teach it.
  You change that list in the book's own editor, not in the recipe.
- **Alchemy systems work differently.**
  Holding a copy reveals nothing, only learning does.
  Brewing a matched recipe also reveals it, because **Learn a recipe when its ingredients are matched** is on by default.

{% include screenshot.html case="manager-recipe-edit-books-scrolls" caption="A recipe no book teaches yet, pointing at the book's own editor as the place to change that." %}

## Check what a character learned

Open **Knowledge** in the **Crafting** menu and select the character.
The **Learned recipes** tab names how each recipe was learned, and **Erase memory** makes the character forget one when the story calls for it.

{% include screenshot.html case="manager-knowledge-learned-lost-copy" caption="One character's learned recipes, each naming where it came from." %}

## Use Item visibility instead

Choose **Item** on the **Recipe visibility** card when a recipe should work only while the character carries the book.
Nothing is learned in **Item** visibility, and a copy can have a use limit on its **Limits** tab.

## Learn more

- [Settings]({% link crafting/settings.md %}#recipe-visibility).
  Compare **Global**, **Restricted**, **Item** and **Knowledge**.
- [Books & Scrolls]({% link crafting/books-scrolls.md %}).
  Every limit, and what players see.
- [Knowledge]({% link crafting/knowledge.md %}).
  Audit, spend or remove what a character carries and has learned.
- [Alchemy Mode]({% link crafting/recipes/alchemy.md %}#reveal-recipes-to-players).
  Reveal recipes in an Alchemy system.
