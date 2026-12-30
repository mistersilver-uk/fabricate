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
Each category vocabulary is a tree manager with a searchable list of categories on the left and a panel for the selected category on the right.
Component tags are a plain list.
To add a tag, type a name in the add field and choose **Add tag**.
The field tells you as you type whether the name is ready to add, already taken, or reserved.

{% include screenshot.html case="manager-tags-categories-normal" caption="The three vocabularies on one screen." %}

The tag list has its own search box and sort control, which orders by **Name** or **References**.
Each tag row shows its reference count, or **Unused** when nothing references it.
Two tags that differ only in upper and lower case appear as one row.
Hover the row to see every spelling it stands for.

## Recipe categories

A recipe category groups recipes.
Each recipe has exactly one, chosen in the recipe editor.
Categories nest one level deep: a category can sit under a parent, and a child cannot have children of its own.
A system you have not arranged reads as a flat list in alphabetical order.

The reserved **General** category is every recipe's default and is always the first row at the top level.
It cannot be renamed, moved, switched off, deleted or given children, but you can change its icon.

Players see the result in the recipe browser on the **Crafting** tab.
A recipe in a custom category shows the category as a small label, and a recipe in **General** shows none.
The label names the recipe's own category, never its parent.
A **Category** filter lets a player narrow the list to one category.
It offers each category that appears among the recipes that player can see, and the parent of each, with **General** last.
A child is indented under its parent in the list and reads **Parent › Child** once chosen.
Choosing a parent shows the recipes in it and in its children.
**All categories** shows everything again.
When the player can see recipes from several crafting systems, a category sits under a parent only where every system that uses it agrees on that parent, and is at the top level otherwise.

### Arrange the tree

Each row shows a switch box, a drag grip, the icon, the name and the number of records filed directly under it.
Select a row to open its panel, which shows its name, parent, switch, icon and the number of records filed under its children.

- **Add.** Choose **New recipe category**, or **New child of** in the panel of a top-level category.
The form starts under the selected category, or under a selected child's parent, and at the top level when **General** is selected.
Change **Parent** in the form to put it elsewhere.
Type a name, choose an icon if you like, and choose **Add category**.
The new category is selected so you can rename, move or delete it later.
- **Nest or move.** Drag a row onto its new parent, or open the **Parent** menu in the panel and choose a top-level category.
**No parent** puts it back at the top level.
Drag a row up or down to change its order within its level.
A category that has children stays at the top level, and the panel says so.
- **Rename.** Edit the **Name** field and press Enter or leave the field to save, or press Esc to undo.
A name that is empty, already taken (ignoring case) or **General** is refused and the field says why.
Renaming rewrites every recipe or component that used the old name, and carries the category's icon, order, children and switch with it.
If any recipe cannot be saved, nothing is renamed.
A component that inherits its category from the world keeps the world's name, which this system's list may no longer hold.
A change of case alone is accepted.
- **Icon.** Choose an icon in the panel's **Icon** field.
Children have their own icons and do not take their parent's.
- **Search.** Searching lists the matching categories flat, each naming its parent, and hides the drag grips until you clear it.

### Switch a category off

Clear a category's switch box to stop it being offered.
It stays in the tree and its icon and order are kept.
Records that already use it keep it, and nothing is rewritten.
New choices no longer include it: the recipe and component editors, bulk edit and the import folder mapping offer only categories that are switched on.
A record that has a switched-off category keeps showing it in its editor, marked **Switched off**.

Switching a parent off stops its children being offered as well, and each child reads **Off with** its parent.
A record in such a child keeps it, marked **Not offered while** its parent **is off**.
Switch the parent on again to offer the children again.
The heading above the tree counts how many categories can be chosen.

### Where the tree shows

The recipe library and the component browser read the tree for you.

- A category picker lists **General** and then every category that can be chosen, in tree order, with a child indented under its parent.
When closed it shows a child as **Parent › Child**, and it stores the category's own name.
- The GM **Category** filters follow the same order, and choosing a parent also shows what is filed under its children.
- With **Group by category** on, groups follow the tree order, each parent followed by its children, and a child's group header reads **Parent › Child**.
Components keep **General** last, and recipes keep **General** in its alphabetical place among categories you have not arranged.
- Bulk edit and **Categorize imported folders** offer only categories that can be chosen, and **Match folder names to existing categories and tags** fills in only those.

## Component categories

A component category groups components in the component browser.
It is a separate vocabulary from recipe categories, so a component category such as **Reagent** is never offered on a recipe, and a recipe category is never offered on a component.
Each component belongs to one category, and a component you have not categorised is in **General**.
It has its own tree, and you add, nest, rename, switch off, give an icon to and delete its categories exactly as for recipe categories, using **New component category**.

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

Deleting an entry never leaves a recipe, component or ingredient in this crafting system pointing at something that no longer exists.

To delete a category, select it and choose **Delete** and its name in its panel, then confirm with **Delete**, or choose **Keep** to back out.
When records use the category, the confirmation says how many will move, and a menu beside it chooses where.
**General** is the default, and the list offers only categories that can be chosen once the delete is done.
When the category has children, the confirmation names them and says they move to the top level.
They keep their own records, and they stay switched off if the deleted parent was off.
A category nothing is filed under says **Nothing is filed here.** and deletes after the confirm.

A component can inherit its category from the world catalogue.
Deleting a category in a crafting system does not change the world, so those components keep the world category.
The confirmation says how many, and that this system will no longer list the category.

To delete a tag, select the row's remove button and Fabricate asks you to confirm on the row, saying how many records change.
An unused tag deletes at once.
Choose **Delete anyway** to go ahead, or **Cancel**.
Deleting a tag removes it from every component that carries it and from every recipe ingredient that matches it.

When an entry stands for several spellings that differ only in case, deleting it removes them all.

## World Tags & Categories

**World** > **Tags & Categories** holds the same three vocabularies once for the whole world, not once per crafting system.
Its three vocabularies are plain lists, each with an add field, search and sort like the component tag list above, and its **References** counts cover every crafting system.
It has no icons and no tree, so world categories are not nested or switched off.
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
A crafting system's own categories, category trees and tags stay as they are.
