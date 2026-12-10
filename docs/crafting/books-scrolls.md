---
layout: default
title: Books & Scrolls
parent: Crafting
nav_order: 3
---

# Books & Scrolls

{: .gm }
> **Books & Scrolls** is GM-only.
> It appears in the **Crafting** menu only while the system's visibility mode is **Item** or **Knowledge**.
> See [Settings]({% link crafting/settings.md %}#recipe-visibility) for the difference between the two.

Use **Books & Scrolls** to turn items into recipe items, so that owning them gives players access to recipes.
You choose which recipes each item holds and how often it can be used or learned from.
The name is only a label, because any Foundry item type can be a recipe item, including a ring, a wand or a plain note.

## Recipe Items

A **recipe item** is a Foundry item that you register in a crafting system and link to recipes.
Its name, image and description come from the Foundry item.

How players use a recipe item depends on the system's visibility mode.

- In **Item** mode, a character who holds the item can craft its recipes.
  You can limit how many times each copy can be used.
- In **Knowledge** mode, a character who holds a copy can craft its recipes straight away, and learning a recipe keeps it known after the item is gone.
  In an Alchemy system, holding a copy reveals nothing and only learning does.
  You can limit how many recipes each copy teaches.

One recipe can be in several recipe items, and one recipe item can hold many recipes.

## Create a recipe item

1. In the Crafting Admin panel, expand **Crafting** in the left menu and open **Books & Scrolls**.
2. Drag an item from the Items sidebar or a compendium onto the drop area above the list.
   Fabricate registers the item and opens its editor.
   If the item is already registered, its existing recipe item opens instead of a second one.
3. Add its recipes on the **Contents** tab, as described in the next section.
4. Set its limits on the **Limits** tab, as described under [Limit a book or scroll](#limit-a-book-or-scroll).
5. Select **Save recipe item**.
   You return to the list.

The editor holds your changes until you save.
An **Unsaved** marker shows while changes are pending, and leaving the editor asks whether to save or discard them.
The side panel of the editor previews **How players see it** and updates as you change settings.
A recipe item with no recipes is marked **Incomplete** in the list until you add one.
The **Validation** tab names anything a recipe item still needs, such as a linked item or at least one recipe.

{% include screenshot.html case="manager-books-scrolls-normal" caption="Every recipe item in a system, with how many recipes each one teaches." %}

The list shows each recipe item's recipe count and its limit.
Search and filter it to find an item.
Select a row to see its recipes and limit in the **Item page** panel, then select **Edit recipe item** or the pencil on the row to open the editor.
The switch on each row, in the **Item page** panel and on the **Overview** tab only marks a recipe item as on or off in this list.
It does not stop players from using the item, so delete a recipe item you want out of play.

A row marked **Item missing** has lost its Foundry item.
Open it, drop a replacement item onto the **Overview** tab, then select **Save recipe item**.

To remove a recipe item, open it and select **Delete recipe item**.
This removes the registration only.
The Foundry item and the recipes stay, and characters keep any recipes they already learned, but in Item mode they can no longer craft those recipes by holding the item.

## Linking Recipes to a Book

You add recipes to a book from the book's own editor, not from the recipe editor.
A recipe's own **Books & Scrolls** tab only shows which books teach it.

1. Open the recipe item and go to the **Contents** tab.
2. Select **Edit recipes** and search for a recipe by name.
3. Tick a recipe to add it, or untick one to remove it.
4. Select **Apply**.
5. Select **Save recipe item**.

Pressing Escape or clicking outside the panel discards the choices you have not applied.

## Limit a book or scroll

The limits belong to each recipe item, so a one-recipe scroll can sit beside a three-recipe tome in the same system.
Open the recipe item and go to its **Limits** tab.
The tab shows the card for the system's visibility mode.

### Limit uses in Item mode

The **Uses** card controls how long a copy keeps granting access.

1. Turn on **Limited use**.
   While it is off, a copy can be used any number of times.
2. Set **Uses per copy**.
3. Choose what happens **When the last use is spent**.
   **Destroyed** deletes the copy, and this is the default.
   **Becomes inert** keeps the copy but it no longer grants access.

Each copy counts its own uses, and a successful craft of one of the book's recipes spends one.
When a character holds several matching copies, the most-used copy is spent first, so copies run out one at a time.

Use limits you set in Item mode are kept if you switch the system to Knowledge mode, and they still count down as characters craft.
Only Item mode lets you change them.

### Limit learning in Knowledge mode

The **Learning** card controls how many recipes a copy can teach.
While **Limited learning** is off, a character can learn every recipe in the book.

1. Turn on **Limited learning**.
2. Set **Recipes allowed** to the number of recipes a copy may teach.
3. Under **Limit applies**, choose **Per copy** or **Across all copies**.
   **Per copy** gives every physical copy its own allowance, and the allowance stays with that copy.
   **Across all copies** shares one allowance between every copy of the book in the world, whoever reads it, and it is not reset when a copy changes hands.
   Only a GM can use up that shared allowance, so a player who selects **Learn** is told to ask the GM.
4. Optionally add **Required Knowledge**, the recipes a character must already have learned, all of them, before learning from this book.
5. Optionally add **Learning prerequisites**, the character conditions a character must meet.
   You define these once for every crafting system under **World**, **Rules & Resources**, **Character prerequisites**.
   See [Character Prerequisites]({% link world/rules/character-prerequisites.md %}).

Both requirements apply only while **Limited learning** is on.
Turning it off stops Fabricate checking them but keeps what you entered.
These limits and requirements apply to learning only.
A character who holds the item can still craft its recipes without learning them.

The inspector's **Limited use** or **Limited learning** switch changes the same setting without opening the editor.
Switching it resets the number to 1 and, for learning, the scope to **Per copy**, so set larger numbers on the **Limits** tab.
It saves at once, without **Save recipe item**.

## What players see

Players open the **Inventory** tab of the Fabricate window and use the **Books & Scrolls** filter to find the recipe items they own.
Selecting one shows its recipes and a badge for its limit, such as **Learn freely**, **Learn up to 2 per copy**, **Reread anytime** or **3 uses**.

- In **Item** mode, each recipe has a **Craft** button that opens the recipe.
- In **Knowledge** mode, each recipe has a **Learn** button, and a learned recipe shows **Learned** instead.
  When a character can learn the whole book in one go, a **Read & learn all** button appears at the top.
  A recipe the character does not yet qualify for has **Learn** disabled, and the book's **Needs:** chips show which requirements are met.

## Learning Recipes

Learning exists only in **Knowledge** mode.
A character can learn a recipe in two ways.

**From the Inventory tab.**
The player selects the book and selects **Learn** on a recipe, or **Read & learn all** for the whole book.
Learning this way never removes the book.
A book with **Limited learning** on can only be learned from here, until its allowance is spent.
After that, **Learn** is disabled for the remaining recipes.

**By adding the book to a character.**
When a recipe item is added to a character, for example by dragging it onto the character sheet, Fabricate straight away learns every enabled recipe it holds that the character does not know yet, and normally deletes the item once it has taught at least one recipe.
This happens only for a book with **Limited learning** off, and it is what makes a one-time recipe scroll.
A book with **Limited learning** on is not learned this way.
To keep a book that players read at their own pace, turn on **Limited learning** and set **Recipes allowed** to the number of recipes in the book.

Learning on arrival works for the person adding the item when they can edit that character.
Fabricate shows a notification listing the recipes learned, or saying that nothing new was learned when the character already knew them all.
Nothing is shown when the item matches no recipe, or when the system is not in **Knowledge** mode.
In a world with several crafting systems, only recipes from systems in **Knowledge** mode are learned.

A GM can check, spend or remove what a character carries and has learned in [Knowledge]({% link crafting/knowledge.md %}).

## How Matching Works

An item a character owns counts as a recipe item when it is the registered item itself or a copy of it.
When a player drags an item out of a compendium onto a sheet, Foundry makes a copy and remembers where it came from, and Fabricate recognises both.
A copy that Fabricate links to a registered item only because it was duplicated from it is not learned automatically on arrival, although the player can still learn from it on the **Inventory** tab.

> **Tip:** If a player owns a recipe scroll copied from a compendium but the recipe still shows as unknown, the copy may have lost track of the item it came from.
> Re-importing the recipe item from the compendium restores the link.
> A GM can also fix copies already handed out in bulk with [Repair Item Data]({% link help/troubleshooting.md %}#repairing-item-data).

## Duplicating a Book or Scroll

Duplicating an item is a supported way to author a new book or scroll.
Each recipe item has its own identity, so a player's copies always resolve to the right one, and a duplicate never overwrites the original.

1. Right-click the item in the Items sidebar, choose **Duplicate**, and change the copy's name and art.
2. Drop the copy onto the **Books & Scrolls** drop area to register it as its own recipe item.
3. Give it its own recipes and limits, and save it.

This lets you keep a large master tome that teaches many recipes freely, and duplicate it into a short scroll that teaches only a few with a strict limit.
A player holding the scroll gets only the scroll's recipes, and a player holding the tome gets only the tome's.

Copies handed to players before they were registered as their own recipe item may still be labelled as the item they were copied from.
[Repair Item Data]({% link help/troubleshooting.md %}#repairing-item-data) can re-point them in bulk.
