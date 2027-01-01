---
layout: default
title: Knowledge
parent: Crafting
nav_order: 4
---

# Knowledge

{: .gm }
> **Knowledge** is GM-only.

Use **Knowledge** to check which recipe items each player character carries and which recipes they have learned, and to correct either when the story calls for it.
[Books & Scrolls]({% link crafting/books-scrolls.md %}) edits the recipe items themselves, while Knowledge works on one character's own copies and learned recipes.

## Open Knowledge

Expand **Crafting** in the Crafting Admin panel's left menu and open **Knowledge**.
Select a character in the roster, which lists player characters only and can be searched.
A character with nothing tracked shows a dimmed **Nothing tracked** row.
If the panel says it could not load character knowledge, open another section and come back.

**Knowledge** appears whenever **Books & Scrolls** does, and it also appears for a system whose recipe resolution mode is Alchemy.
An Alchemy system can show **Knowledge** with no recipe items at all, because it can reveal recipes through what a character has learned.
See [The Crafting Menu]({% link crafting/index.md %}) for the rest of the menu.

## How characters gain knowledge

In **Knowledge** mode a character learns a recipe from a book or scroll, either from the **Inventory** tab or when the item is added to them.
See [Learning Recipes]({% link crafting/books-scrolls.md %}#learning-recipes).
A learned recipe stays known when the book is gone.
In an Alchemy system, brewing a recipe also teaches it while **Learn a recipe when its ingredients are matched** is on, which it is by default.

You can also grant a recipe to a character with no book at all.
That is only available through the API, so see [GM knowledge grant facade]({% link api/visibility-service.md %}#gm-knowledge-grant-facade).
A granted recipe shows **Learned by grant** on the **Learned recipes** tab.

On the player's **Crafting** tab, a recipe a character learned within the last two weeks of world time shows a **New** chip on its row.

{% include screenshot.html case="manager-knowledge-owned-copies" caption="The copies a character is carrying, on the Recipe items tab." %}

## Spend a use or delete a copy

The **Recipe items** tab lists every copy of a recipe item the character carries, with its type, how many recipes it teaches and how many of its uses are spent.

- **Expend use** spends one use of the copy straight away, as if the character had spent it in play.
  There is no confirmation.
  Spending the last use applies the book's **When the last use is spent** setting, which can delete the copy.
  The button is disabled for a copy that is already spent and for a copy with unlimited uses.
- **Delete** removes the copy from the character's pack.
  Select it once to arm it and again to confirm.
  Deleting a stack removes every unit in it, and a dialog asks you to confirm that first.
  Deleting a copy never touches recipes the character has already learned from it.

A copy that has run out of uses shows **Spent**.
A copy that ran out while set to **Becomes inert** also shows **Inert**.
That marker stays if you later raise the copy's use limit, and Fabricate has no way to clear it.

### Erase Memory Before Delete

A book limited **Across all copies** shares one learning allowance between every copy in the world.
When you want to remove such a book from a character who learned from it, erase their memory of the recipe first and delete the copy second.
Deleting the copy first strands that shared slot permanently, because erasing afterwards can no longer find a copy to credit it back to.
The **Recipe items** tab warns you when this ordering matters for the selected character.

## Learned Recipes Tab

The **Learned recipes** tab lists every recipe the character has learned, whether or not they still own the book.
Each row says where it was learned, as **Learned from** a book, **Learned by crafting** or **Learned by grant**.

Select **Erase memory** on a row to make the character forget that recipe.
Select it once to arm it and again to confirm.
Erasing frees one learning slot on the source book, but only when the character still owns that copy and the book has **Limited learning** on.
A recipe learned by crafting or grant, one whose source copy is gone, and one whose book has no learning limit all free nothing.
Such a row says so at the end of its **Learned from** line, so you know before you act.
Erasing leaves the character's discovery progress on the recipe untouched, unlike the reset below.
It also leaves the [hidden results]({% link crafting/recipes/what-players-see.md %}#how-a-discovery-works) the character has discovered in that recipe, so they stay unveiled.

## Resetting a Character's Knowledge

The reset buttons at the top of the character's pane clear what they have learned, along with their discovery progress on those recipes.
They also clear the [hidden results]({% link crafting/recipes/what-players-see.md %}#how-a-discovery-works) the character has discovered in those recipes, so those results read as secret again.

- **Reset this system** clears the recipes learned in the selected crafting system.
- **Reset all systems** clears every learned recipe across every crafting system, including leftover entries for recipes that no longer exist.
  Only this button clears those leftovers, and the pane shows them as **Orphaned entries**.

Both ask you to confirm first.
A reset does not take the character's items away, and a character who still holds a book can craft its recipes without learning them again, so delete copies on the **Recipe items** tab if you want those gone.
Macros can run the same reset through the Fabricate API, described in the [Recipe Visibility Service API]({% link api/visibility-service.md %}).
