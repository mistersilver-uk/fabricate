---
layout: default
title: Tags & Categories
nav_order: 7
---

# Tags & Categories

{: .gm }
> Only a GM can manage Tags & Categories.

Tags and categories are the labels you choose from when you set up recipes and components.
Select a crafting system in the Crafting Admin panel and choose **Tags & Categories** to define its three vocabularies, **Recipe categories**, **Component categories** and **Component tags**.
Each one is a list on this screen.
To add an entry, type a name in a list's add field and choose **Add category**, **Add component category** or **Add tag**.
The field tells you as you type whether the name is ready to add, already taken, or reserved.

{% include screenshot.html case="manager-tags-categories-normal" caption="The three vocabularies on one screen." %}

Each list has its own search box and sort control, which orders by **Name** or **References**.
Each row shows its reference count, or **Unused** when nothing references it.
Two entries that differ only in upper and lower case appear as one row.
Hover the row to see every spelling it stands for.

## Recipe categories

A recipe category groups recipes.
Each recipe has exactly one, chosen in the recipe editor.
Categories are flat, so there are no parent or child categories.

The reserved **General** category is every recipe's default and cannot be added, renamed or removed.
A category can carry an icon, which you pick in the **Icon** field when you add it, or change later from the icon button on its row.

Players see the result in the recipe browser on the **Crafting** tab.
A recipe in a custom category shows the category as a small label, and a recipe in **General** shows none.
A **Category** filter lets a player narrow the list to one category.
It offers only categories that appear among the recipes that player can see, with **General** last.
**All categories** shows everything again.

## Component categories

A component category groups components in the component browser.
It is a separate vocabulary from recipe categories, so a component category such as **Reagent** is never offered on a recipe, and a recipe category is never offered on a component.
Each component belongs to one category, and a component you have not categorised is in **General**.
Add a category, give it an icon, and understand **General** exactly as for recipe categories.

Choose the category for a component in its editor, as [Components]({% link components/index.md %}) describes.

## Component tags

A component can carry as many tags as you like, and a recipe can ask for any component that carries a tag.
A tag, unlike a category, is not a group the component sits in.
It is a label that ingredient matching reads.
Tags do not appear on rows in the component browser, but its search box matches them and it can sort by how many tags a component has.
See [Recipes]({% link crafting/recipes/index.md %}#ingredient-matching) for matching by tag.

Tags are stored in lowercase, and the add field previews the exact text it will save.
No tag name is reserved, so a tag called **general** is an ordinary tag.

{% include screenshot.html case="manager-tags-categories-tags-tab" caption="The component tags panel." %}

Apply a tag to components in the component editor, or to several at once with bulk edit, as [Components]({% link components/index.md %}) describes.
A tag has to exist here first.
The one shortcut is a recipe ingredient that matches by tag, where typing a new tag and choosing **New tag** adds it to this list.

The **References** count for a tag on this screen adds up the components that carry it and the recipe ingredients that match it.
The count beside a tag in a recipe's or Tool's tag picker is narrower.
It counts only the components that carry exactly that spelling.

## Delete a category or tag

Deleting an entry never leaves a recipe, component or ingredient pointing at something that no longer exists.
An entry with no references deletes at once.
For an entry that is in use, select the row's remove button and Fabricate asks you to confirm on the row, saying how many records change.
Choose **Delete anyway** to go ahead, or **Cancel**.

- Deleting a recipe or component category moves every recipe or component that used it to **General**.
- Deleting a tag removes it from every component that carries it and from every recipe ingredient that matches it.
- When an entry stands for several spellings that differ only in case, deleting it removes them all.

## World Tags & Categories

**World** > **Tags & Categories** holds the same three vocabularies once for the whole world, not once per crafting system.
It looks the same, with the same add fields, search and sort, but its **References** counts cover every crafting system.
It has no icons.
The add field refuses a name already in that list, ignoring case and spaces, and the two category lists also refuse **General**.

{: .gm }
> Only some of what you add here is offered anywhere yet.
> World component categories and world component tags are offered when you edit an entry in the world's Component catalogue, and when you bulk edit entries there.
> Crafting systems do not read the world vocabulary yet, so their own category and tag pickers still offer only that system's entries.
> World recipe categories are recorded but not offered anywhere yet.

An entry deletes at once only when it is marked **Unused**, meaning nothing references it and removing it changes nothing else.
Every other entry asks you to confirm, even when its reference count is zero.
The confirmation says what changes, such as how many world components lose the tag or category, and for a category how many crafting systems inherit it from those components.
A recipe category's confirmation says that no recipe is rewritten.
A crafting system's own categories and tags stay as they are.
