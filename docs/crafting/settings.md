---
layout: default
title: Settings
parent: Crafting
nav_order: 5
has_children: true
---

# Crafting Settings

**Crafting > Settings** holds the system-level crafting rules, in one column.
In order, they are the **Recipe resolution mode** card, the **Recipe visibility** card, the **Salvage resolution mode** card, a **Crafting check** summary for an Iterative system, and the **Features** switches (the Features card is left out when the system has no feature switches).
These sections are reachable for every crafting system, whether or not any recipes exist yet.

For the recipe resolution modes themselves, see [Recipes]({% link crafting/recipes/index.md %}#resolution-modes).
For the salvage resolution mode, see [Salvage]({% link components/salvage.md %}#salvage-resolution-mode).
The rest of this page covers how to change the recipe resolution mode, the **Recipe visibility** card, the Crafting check and the Features.

---

## Recipe Resolution Mode

The **Recipe resolution mode** card offers six modes: **Simple**, **Routed by ingredients**, **Routed by check**, **Progressive**, **Alchemy** and **Iterative**.
A **Current** badge marks the saved mode.

Changing the mode is destructive, so it takes two steps.
Pressing a different mode does not change anything.
It marks that card **Selected** and shows a warning card directly below the resolution mode card.
The warning is built from a dry run, and it states what the switch keeps, marks, drops and deletes, with accurate counts and names.
It mentions deletion only when a recipe would be deleted.

Nothing is written until you press the warning's Save button, which reads **Switch to** followed by the mode.
The button turns red when the switch deletes recipes.
Press the warning's Keep button, which names the current mode, or press the saved mode's card again, to discard the selection.
If you leave the page while a mode is selected, Fabricate asks whether to **Save**, **Discard Changes** or **Keep Editing**.
Turning a feature on or off on this page keeps your selection, and the leave-page prompt does not appear.
Saving a switch into Iterative opens **Counters**, where the system's counters are set up.
Recipes are migrated to the new mode wherever they can be, and one is deleted only when its shape cannot fit.
See [Crafting Systems]({% link crafting-systems/index.md %}#change-the-recipe-resolution-mode) for the details of a migration.

While any crafting runs are in progress in the system, a switch into or out of Iterative mode is blocked.
Each card the block applies to says so, the warning repeats it, and the **Switch to** button is unavailable until the runs are finished or cancelled.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#choosing-the-mode) for what the warning keeps, flags and drops, and for the block.
Changing the salvage resolution mode keeps its own confirmation dialog.

---

## Recipe Visibility

Fabricate controls which recipes players can see and craft through a single **visibility mode** on each crafting system.
There are four modes: **Global**, **Restricted**, **Item**, and **Knowledge**.
You choose one mode for each crafting system.
Teaser mode is a separate discovery layer that can sit on top of any mode.

Picture a campaign where novice adventurers know only basic recipes, such as a healing salve and a simple torch, while a master artificer has unlocked legendary weapon blueprints through months of questing.
Fabricate's visibility system lets you control which recipes each player can see and when new ones become available.
You might make every recipe visible from the start for a casual game, grant recipes to hand-picked characters for tighter narrative control, or gate crafting behind owning an in-world "recipe scroll" that a player finds in a dragon's hoard.

Choose the visibility mode in the **Recipe visibility** card, below the resolution-mode card on this page.
The card offers four modes: **Global**, **Restricted**, **Item**, and **Knowledge**.
Exactly one mode is active for the whole system.
Selecting a mode applies at once, so there is no separate save step, and switching modes never deletes or rewrites your recipes.
Each card describes its mode, including what it asks of a character.
You can also set the visibility mode through the API.
Teaser mode is a separate discovery layer on top of these modes and is not one of the card's choices.
See [Teaser Mode]({% link crafting/teaser-mode.md %}) for how to turn it on.

If you are viewing **Access**, **Books & Scrolls**, or **Knowledge** and that section stops being available, Fabricate does not leave you stranded there.
This can happen when you change the visibility mode, or when you switch to a different crafting system.
Fabricate moves you to another section the new mode offers, trying **Access** first, then **Books & Scrolls**, then **Knowledge**.
When none of those apply, it moves you to **Recipes** instead.

### Global Mode

All recipes in the system are visible to all users.

- No per-recipe restrictions are applied.
- The recipe editor does not show visibility controls because they have no effect in this mode.
- A new system does not start here.
  It starts in Knowledge mode, so choose Global if you want every recipe visible.

Use global mode when recipe discovery is not part of your game design.
For example, a simple crafting system where players just need to know what they can make.

### Restricted Mode

The GM grants each recipe to specific characters and players.
Only the characters and players you grant a recipe to can see it.

- GMs always see all recipes.
- A recipe with no grants is hidden from every player.
  This is useful while you are drafting a recipe before deciding who should have it.
- A player sees a recipe when you grant it to them directly, or when you grant it to a character they control.

**On the Access tab.** Restricted mode adds an **Access** section to the **Crafting** menu.
Open **Access**, pick a recipe, then grant it to characters or players in the inspector on the right.
Each list has its own search box, and a chip on each recipe row summarises how many characters and players it is granted to, or shows **No access** when it is granted to no one.
Grants apply as soon as you make them, so there is no separate save step.

**Simple and explicit.** Good for smaller recipe sets where you want direct control over who can see what.

### Item Mode

Players craft a recipe only while holding a book or scroll linked to it.

- A character must have the linked recipe item in their pack to craft the recipe.
- Holding the item grants crafting access directly.
- There is no learning step in this mode.
- You can cap how many times an item grants access with a use cap, set per item in [Books & Scrolls]({% link crafting/books-scrolls.md %}).

Item mode suits reusable schematics, or one-time recipe scrolls that are spent as they are used.

### Knowledge Mode

Players learn a recipe from a book or scroll before they can craft it.

- A character learns the recipe from a linked recipe item, and the recipe stays known afterwards even without the item.
- Learning can happen from the player Inventory tab, or automatically when a recipe item is dropped on an actor.
- You can cap how many recipes a player may learn from a single book with a learn cap, set per item in [Books & Scrolls]({% link crafting/books-scrolls.md %}).
- This is the mode a new crafting system starts in.

Knowledge mode suits campaigns built around discovering and collecting recipes.
See [Learning Recipes]({% link crafting/books-scrolls.md %}#learning-recipes) for the full learn flow.

### Teaser Mode

Recipes are partially visible to players before they are discovered.
Players can see that a recipe exists, including its name, category, and an optional teaser description.
Other details, such as the ingredients, results, or description, stay hidden until the player builds up enough discovery progress.

- Each recipe decides which details to hide and how much discovery progress is needed to fully unlock it.
- Progress builds up through **fragments** (in-world items that grant progress automatically when a player acquires them), through **manual GM assignment**, or through both.
- When progress reaches the required amount the recipe becomes fully visible and craftable in the Crafting tab.
- A player-facing presentation of teaser progress is planned and not yet available.

See [Teaser Mode]({% link crafting/teaser-mode.md %}) for full configuration details.

## Item Mode Versus Knowledge Mode

Both Item mode and Knowledge mode gate crafting behind a recipe item, but they grant access in different ways.

| Mode | How a player gains access |
|:-----|:--------------------------|
| Item | Holding the linked book or scroll is enough, and the player crafts the recipe directly while they hold it |
| Knowledge | The player learns the recipe from the book or scroll, and it stays known afterwards even without the item |

Both modes use [recipe items]({% link crafting/books-scrolls.md %}#recipe-items) and both can carry per-item limits set in [Books & Scrolls]({% link crafting/books-scrolls.md %}).
Item mode uses a use cap, and Knowledge mode uses a learn cap.

## Broken Systems and Recipes Are Hidden

On top of the visibility modes above, Fabricate keeps players away from setups they could not use, while still showing everything to the GM.

- If a crafting system has a blocker that makes it unusable, players see none of its recipes regardless of visibility mode, and crafting in it is refused.
- If the system as a whole is fine, the rest of it stays visible.
  A recipe with a blocking problem cannot be enabled, and a component whose salvage setup is invalid is hidden from players.
- A GM always sees the whole system and every recipe, so the problem can be found and fixed.

These checks run live, so whatever was hidden reappears for players as soon as the GM resolves the underlying problem.
The GM finds and fixes these problems in the System Overview.
See [System Overview]({% link crafting-systems/system-overview.md %}).

## Crafting Guards

Before starting, resuming, or advancing a crafting run, Fabricate re-evaluates:

1. Is the system free of blockers, and is this recipe not individually hidden? (non-GM blocked, GM bypasses)
2. Is the recipe still visible to this user?
3. Is the recipe locked? (non-GM blocked)
4. Does the user still have knowledge access? (if applicable)

If any guard fails, the action is blocked with a notification explaining why.

## Salvage Resolution Mode

The **Salvage resolution mode** card always appears.
While Salvage is off for the system, its cards are disabled and the section tells you to turn Salvage on in Features to choose a mode.
See [Salvage]({% link components/salvage.md %}#salvage-resolution-mode) for what each mode does.

## Crafting Check

While the saved mode is Iterative, a read-only **Crafting check** section follows the salvage card.
It says that one check serves the whole system and that each action either rolls it or does not, and it shows the same facts the action editor's Check card shows, each with a one-line explanation under its value.
When the check has no usable roll, it reads **Not set up.**
Its **Open Checks** button takes you to **Checks**.
Selecting Iterative without saving does not draw it, because it reads the saved mode.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#the-crafting-check).

## Features

The page ends with a **Features** section of switch cards for **Multi-step recipes**, **Salvage** and **Property macros**.
It appears in every mode, and a card is shown only while the system carries that feature.
Each switch does the same thing as the matching switch on the System Overview, so both share one name, one confirmation and one refusal.
Features apply at once, and they keep a resolution mode you have selected but not saved.

{% include screenshot.html case="manager-crafting-settings-iterative-narrow-features" caption="Crafting Settings for an Iterative system, showing the Crafting check section and the Features." %}

Multi-step recipes counts the recipes that turning it off would affect.
Outside Iterative mode it reads that those recipes keep their steps but run as one combined step until the feature is turned back on.
In an Iterative system it reads that they keep their steps but cannot be started until then.
Turning it off asks first whenever recipes would be affected.

While the saved mode is Alchemy, Multi-step recipes reads off, with a note that begins **Locked off.** and explains that Alchemy recipes cannot have steps.
It cannot be turned on there, on this page or on the System Overview.
Selecting Alchemy without saving does not lock it, and the mode-change warning says that Multi-step recipes will be turned off when they are on.

Property macros reads "Let each recipe step run a script macro on every item it produces."
In a system whose saved mode is Iterative the switch is named **Result macros** and its sub-line reads "Adds a Result macros section to each recipe, where each item a step makes can run a script macro, using the step’s final counter values." instead, because there each macro receives the step’s final counter values.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#result-macros).

## Configuring via the API

You can set visibility programmatically.
For example, you can switch a system to Restricted mode, or to Knowledge mode where players learn recipes from books and scrolls.
See the [CraftingSystemManager API]({% link api/system-manager.md %}) and the [Recipe Visibility Service API]({% link api/visibility-service.md %}).

---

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
