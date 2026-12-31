---
layout: default
title: Settings
parent: Crafting
nav_order: 5
has_children: true
---

# Crafting Settings

{: .gm }
> The Crafting Admin panel is GM-only.

Open **Crafting** > **Settings** to decide how recipes in the selected crafting system are resolved, who can see and craft them, and which optional features the system uses.
The page works for every system, including one with no recipes yet.
From top to bottom it holds the **Recipe resolution mode**, **Recipe visibility** and **Salvage resolution mode** cards, a read-only **Crafting check** summary for an Iterative system, and the **Features** switches.

## Change the recipe resolution mode {#recipe-resolution-mode}

The resolution mode decides how every recipe in the system turns ingredients into results.
Choose **Simple**, **Routed by ingredients**, **Routed by check**, **Progressive**, **Alchemy** or **Iterative**.
The mode applies to the whole system, and no recipe or step can override it.
See [Resolution Modes]({% link crafting/recipes/index.md %}#resolution-modes) for what each one does.

If the system has no recipes, choosing a mode switches at once, unless the switch turns Multi-step recipes off or crafting runs block it.
Otherwise the switch can delete recipes, so choosing a mode does not change anything yet.
Fabricate shows a warning that counts what the switch keeps, flags, drops and deletes.
Select **Switch to** followed by the mode to apply it, or **Keep** followed by the current mode to cancel.
The **Switch to** button turns red when the switch deletes recipes.
Selecting the saved mode's card again also cancels, and leaving the page with a switch selected asks whether to save or discard it.
Saving a switch into Iterative opens **Counters**, where you set up the system's counters.
See [Crafting Systems]({% link crafting-systems/index.md %}#change-the-recipe-resolution-mode) for which recipes are kept, adjusted or deleted.

Fabricate refuses a switch into or out of Iterative while crafting runs are in progress in the system.
The warning says so, and **Switch to** stays unavailable until those runs are finished or cancelled.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#choosing-the-mode) for what the warning keeps, flags and drops.

## Choose who can see and craft recipes {#recipe-visibility}

The **Recipe visibility** card sets one mode for the whole system.
A new system starts in **Knowledge**.
Selecting a mode applies at once, and it never deletes or rewrites a recipe.
GMs always see every recipe, whatever the mode.

| Mode | What a player needs to see and craft a recipe | What it adds to the Crafting menu |
|:-----|:----------------------------------------------|:----------------------------------|
| **Global** | Nothing, every recipe is open to everyone | Nothing |
| **Restricted** | A grant to the player, or to a character they control | **Access** |
| **Item** | A linked book or scroll in their pack | **Books & Scrolls**, with a use cap per item, and **Knowledge** |
| **Knowledge** | To have learned the recipe, or to carry a linked book or scroll | **Books & Scrolls**, with learn limits per item, and **Knowledge** |

In an Alchemy system the **Knowledge** section appears under every mode.
Pick the mode for the way your table finds recipes.
Use **Global** when recipe discovery is not part of your game.
Use **Restricted** to hand recipes to chosen characters, and **Item** and **Knowledge** to gate crafting behind in-world recipe items.

### Restricted

A recipe nobody has been granted is hidden from every player, which suits a recipe you are still drafting.
Grant recipes to characters and players in **Access**, and the grants apply as soon as you make them.
See [Access]({% link crafting/access.md %}).

### Item and Knowledge

Both modes use the recipe items you create in **Books & Scrolls**.
See [Books & Scrolls]({% link crafting/books-scrolls.md %}) for how to link recipes to an item and set its limits.

In **Item** mode the recipe works only while the character carries the book or scroll, and a copy that has used up its uses no longer counts.
Use it for reusable schematics, or for scrolls that run out.

In **Knowledge** mode a character can learn the recipe from the book, and then keeps it even after the item is gone.
Until it is learned, carrying the book is enough to see and craft it, unless the book has a spent use limit left over from Item mode.
Learning happens from the player's **Inventory** tab, or automatically when a book with no learn limit is dropped on the character, which uses the book up by default.
A book with a learn limit is not learned automatically on drop, so the player chooses which recipes to learn.
See [Learning Recipes]({% link crafting/books-scrolls.md %}#learning-recipes).
Use it for campaigns built around discovering and collecting recipes.

### Alchemy systems

In an Alchemy system visibility never stops anyone brewing.
Any character can brew any recipe by matching its ingredients, and the mode only decides which recipes appear in their **Known recipes** list.
The card says so, and it names **Restricted** as **Manual (GM-granted access)**.
Brewing a matched recipe reveals it under every mode while **Learn a recipe when its ingredients are matched** is on in [Crafting Checks]({% link checks/crafting.md %}).
Under **Global** that is the only way a player reveals a recipe for themselves, so leave it on.
See [Reveal recipes to players]({% link crafting/recipes/alchemy.md %}#reveal-recipes-to-players).

### Teaser mode

Teaser mode is not a choice on this card.
You can only turn it on through the API.
While it is on, players see recipes by discovery progress and the card's choice does not change what they see.
Teaser mode does not apply to an Alchemy system.
See [Teaser Mode]({% link crafting/teaser-mode.md %}).

### When a mode removes a menu section

If you are on **Access**, **Books & Scrolls** or **Knowledge** and the section stops being available, Fabricate moves you to another one.
This happens when you change the visibility mode or select a different crafting system.
It tries **Access**, then **Books & Scrolls**, then **Knowledge**, and falls back to **Recipes**.

### When a system is broken

Players never see a setup they cannot use, while the GM still sees everything.
If the system has a problem that makes it unusable, players see none of its recipes and crafting in it is refused, whatever the visibility mode.
If only one recipe is broken, only that recipe is hidden, and a component whose salvage setup is invalid is hidden too.
What was hidden returns for players as soon as you fix the problem, and you find these problems in the [System Overview]({% link crafting-systems/system-overview.md %}).

Fabricate checks access again each time a player starts, resumes or advances a crafting run, not only when the recipe list is drawn.
A player who loses the book or grant partway through is refused with a notification, for example "Missing recipe knowledge".

## Choose the salvage resolution mode

The **Salvage resolution mode** card decides how a salvage attempt is turned into returned components.
The card offers **Simple**, **Progressive** and **Routed by check**, with **Simple** selected by default.
Salvage has one ingredient, so it cannot route by ingredient set.
Components that do not fit the new mode have salvage disabled.
The card is unavailable while Salvage is off, so turn Salvage on in **Features** first.
Fabricate asks you to confirm the change when any component has salvage set up.
See [Salvage]({% link components/salvage.md %}#salvage-resolution-mode) for what each mode does.

## Read the crafting check in an Iterative system

While the saved mode is Iterative, a read-only **Crafting check** section follows the salvage card.
One check serves the whole system, and each action either rolls it or does not.
When the check has no usable roll, the section reads **Not set up.**
Select **Open Checks** to set it up in **Checks**.
Selecting Iterative without saving does not draw the section, because it follows the saved mode.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#the-crafting-check).

## Turn features on and off {#features}

The **Features** section has a switch for each of **Multi-step recipes**, **Salvage** and **Property macros** that the system carries.
Each switch is the same setting as the matching switch under **Optional features** on the System Overview, and it applies at once.
The other features, such as **Gathering**, **Essences**, **Effect transfer** and **Chat output**, are switched only there.
See [Crafting Systems]({% link crafting-systems/index.md %}#choose-optional-features).

{% include screenshot.html case="manager-crafting-settings-iterative-narrow-features" caption="Crafting Settings for an Iterative system, showing the Features." %}

**Multi-step recipes** lets a recipe split its work into steps.
Turning it off asks first when recipes would be affected, and it says how many.
Outside Iterative mode those recipes keep their steps but run as one combined step until you turn it back on.
In an Iterative system they keep their steps but cannot be started until then.

An Alchemy system cannot have steps, so **Multi-step recipes** reads off there with a note beginning **Locked off.** and cannot be turned on.
Selecting Alchemy without saving does not lock it, and the switch warning says it will be turned off.

**Property macros** lets each recipe step run a script macro on every item it produces.
In an Iterative system the switch is named **Result macros**, because there each macro receives the step's final counter values.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#result-macros).

## Configure from the API

You can set the visibility mode from macros, for example to move a system to **Restricted** or **Knowledge**.
See the [CraftingSystemManager API]({% link api/system-manager.md %}) and the [Recipe Visibility Service API]({% link api/visibility-service.md %}).

---

## See Also

- [Access]({% link crafting/access.md %}).
Grant individual recipes to characters and players in Restricted mode.
- [Books & Scrolls]({% link crafting/books-scrolls.md %}).
Author the recipe items that Item and Knowledge modes gate crafting behind.
- [Knowledge]({% link crafting/knowledge.md %}).
Audit and correct what each character actually carries and has learned.
- [Teaser Mode]({% link crafting/teaser-mode.md %}).
Reveal recipes gradually with fragment-based or threshold-based discovery.
- [Recipes]({% link crafting/recipes/index.md %}).
Create and edit recipes, including visibility configuration in the recipe editor.
- [Iterative Mode]({% link crafting/recipes/iterative.md %}).
Choose the mode, then author counters, actions and recipes.
- [Recipe Visibility Service API]({% link api/visibility-service.md %}).
Automate visibility and knowledge workflows programmatically.
