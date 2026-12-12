---
layout: default
title: Crafting
nav_order: 5
has_children: true
---

# Crafting

{: .gm }
> The Crafting Admin panel is GM-only.

Select a crafting system in the Crafting Admin panel and expand **Crafting** in the left menu to set up its recipes and decide who can use them.

{% include screenshot.html case="manager-crafting-settings" caption="The Crafting settings page, opened from the Crafting menu." %}

**Settings** and **Recipes** are always there.
The system's [visibility mode]({% link crafting/settings.md %}#recipe-visibility) decides which of the other sections appear, and **Knowledge** also appears in an Alchemy system.

| To do this | Open | It appears |
|:-----------|:-----|:-----------|
| Choose how recipes resolve, who can see them, and which features the system uses | [Settings]({% link crafting/settings.md %}) | Always |
| Create and edit recipes | [Recipes]({% link crafting/recipes/index.md %}) | Always |
| Define the numbers a workpiece carries, the choices players make each session, and where sessions come from | **Counters**, **Actions** and **Sessions**, described in [Iterative Mode]({% link crafting/recipes/iterative.md %}) | Only in an Iterative system |
| Grant recipes to chosen characters and players | [Access]({% link crafting/access.md %}) | Only in **Restricted** mode |
| Make the books and scrolls that teach recipes | [Books & Scrolls]({% link crafting/books-scrolls.md %}) | Only in **Item** and **Knowledge** modes |
| Check and correct what each character carries and has learned | [Knowledge]({% link crafting/knowledge.md %}) | With **Books & Scrolls**, and in any Alchemy system |

An Iterative system also has a **Validation** entry at the end of the menu.
See [System Overview]({% link crafting-systems/system-overview.md %}).

If a mode change or a system switch removes the section you are on, Fabricate moves you to another one.
See [When a mode removes a menu section]({% link crafting/settings.md %}#when-a-mode-removes-a-menu-section).
