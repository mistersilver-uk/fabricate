---
layout: default
title: Tools
nav_order: 9
---

# Tools

A Tool is an item that an actor must have to craft, salvage or gather, such as a smith's hammer or a herbalist's sickle.
Using it does not consume it.
It can add a bonus to the check, wear out after a number of uses, or break and leave something behind.

To use a Tool, create it from an Item, add it to a crafting system, set how it breaks, and require it where it is needed.
Only a GM can set Tools up, in the Crafting System Manager.

## What the world shares and what each system decides

Each Tool has one record in the world, in the **Tools Catalogue**.
It holds the linked Item and a set of defaults for how the Tool breaks, what happens when it breaks, who may use it and what bonus it gives.
Each crafting system takes its own copy of the Item's name, art and description when it adds the Tool, and that copy is what recipes, gathering tasks and Tool Rules show there.
Renaming the Item later does not change it.
The Tool's catalogue page shows the Item's current details.
To change the name Fabricate shows, set a **Display label** on the Tool's catalogue page, which a crafting system copies when it adds the Tool.
To rename the Tool in a system that already has it, use the **Display label** card on the **Breakage** tab in **Tool Rules**.
A crafting system that adds the Tool follows those defaults until it overrides one.
Each system also decides for itself whether the Tool is enabled and what name it shows.

Turning a Tool off in the catalogue with its **Tool enabled** switch turns it off in every crafting system.
Turning it off in one system leaves the others alone.
Either way, an activity that requires the Tool is blocked.

## Create a Tool

Open the Crafting System Manager and choose **Tools Catalogue** in the World section of the navigation rail.
Drag an Item from the Items directory or a compendium onto **Drag an Item here to make it a Tool**.
Fabricate opens the new Tool.
Its **Breakage** and **Requirements** tabs set the defaults that every crafting system inherits.
A new Tool starts with **Unlimited uses**, which never breaks, and it is not in any crafting system yet.

If the Item already has a Tool, Fabricate opens that Tool instead of making a second one.
To point a Tool at a different Item, drop the new Item on the Tool's linked Item card.
A Tool with no linked Item cannot be matched to anything in an inventory and fails validation.

Choose **Save tool** to keep changes to the Tool's defaults.
A **Display label** overrides the Item's name in Fabricate without renaming the Item, and a blank label uses the Item's name.

## Add a Tool to a crafting system

Select the crafting system and choose **Tool Rules**.
Set the filter to **All world tools**, then choose **Add to system** on the Tool.
The Tool joins the system enabled and following every world default.

{% include screenshot.html case="manager-tool-parity-01-library-1280x720" caption="Tool Rules lists the Tools a system uses, how each one breaks and how many recipes need it." %}

A row says **Inherits world defaults** or **Overrides** followed by the sections it changes.
Turn a Tool off in this system with its row's switch.

Choose **Edit rules** to change how the Tool behaves in this system.
The editor has **Breakage**, **Requirements** and **Validation** tabs.
Each section on them follows the world Tool and is marked **Inheriting**.
Turn on the switch beside its **World default** line and the mark changes to **Overridden**, and then the section is this system's own and no other system changes.
The **Breakage** tab also holds **Enabled in** this system and an optional name for the Tool in this system.
Choose **Save rules** when you are done.
The **World Tool** button opens the Tool's catalogue page, which is the only place to change its Item.

The **Validation** tab lists what stops the Tool being saved, such as a missing replacement component or an incomplete repair group.
Each issue's **View** button takes you to the part of the editor it concerns.

To stop using a Tool in one crafting system, choose **Remove from system** at the foot of the **Breakage** tab, then **Confirm?**.
That removes this system's rules for the Tool and its overrides.
The world Tool and every other system are untouched.
Recipes and gathering tasks in this system that named the Tool are not changed.
See [Delete a Tool](#delete-a-tool) for what they do without it.

## Tool breakage source

Each crafting system decides what makes a required Tool break.
Set it with the **Breakage mode** control at the top of **Tool Rules**.
Other pages call this setting the Tool breakage source.
The control offers **World default**, **Tool-specific** and **Check-driven**.
**World default** follows the **World breakage default**, which you set with the control at the top of the Tools Catalogue and which is **Tool-specific** until you change it.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Source        | What decides whether a Tool breaks                                                                                  |
| :------------ | :------------------------------------------------------------------------------------------------------------------ |
| Tool-specific | Each Tool's own breakage mechanic, set below. Every use is counted or rolled for.                                    |
| Check-driven  | The active check. Its triggers can break every required Tool that is not **Immune**. Each Tool's own mechanic is ignored. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Under **Check-driven**, the **Breakage** tab asks **Can this Tool break?** and you choose **Breakable** or **Immune** for each Tool.
An **Immune** Tool is never broken by a check and never runs an on-break action.
A Tool keeps its own mechanic and its use count while the source is **Check-driven**, but neither is used, and both apply again when you switch back.
See [Tool breakage triggers]({% link checks/crafting.md %}#tool-breakage-triggers) for setting up the check.

## How a Tool wears out

Under **Tool-specific**, open the **Breakage** tab and choose one mechanic under **How this Tool breaks**.
If the section is marked **Inheriting**, turn on its override switch first.

{% include screenshot.html case="manager-tool-parity-03-breakage-1280x720" caption="The Breakage tab, with the system's own breakage choice open and the player preview on the right." %}

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Mechanic        | What happens                                                                                                                                                       |
| :-------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unlimited uses  | The Tool is never used up, so it never breaks.                                                                                                                      |
| Limited uses    | Each copy of the Item counts its own uses. A Tool set to **Uses per copy** of 5 breaks on its fifth use. A fresh copy starts again at zero.                         |
| Breakage chance | A percentage from 0 to 100 is rolled on every use. At 0 it never breaks and at 100 it always does.                                                                  |
| Dice expression | Fabricate rolls the **Formula** for the acting actor on every use and the Tool breaks when the result is below **Break below**. See [Expressions]({% link expressions.md %}). |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

A successful crafting or salvage check and a gathering attempt count as a use.
A failed crafting or salvage check counts only when **Break tools on a failed check** is on for that check, under **Checks** then **Crafting** or **Salvage**.
It is off by default.
In an Alchemy system the matching setting is **Break tools on a failed brew**.
A Tool supplied by a [Tool station]({% link canvas-interactables.md %}#virtual-present-station-tools) is borrowed, so it never wears out or breaks.

Gathering has one more setting, **Tool breakage** on the **Rules** tab of gathering **Settings**.
It decides whether a broken Tool makes the attempt fail (**Attempt fails on break**) or lets it keep its success (**Attempt succeeds despite break**).
See [Gathering tasks]({% link gathering/tasks.md %}#tools).

## On-break actions

Every Tool has an **On-break action**, which runs the moment the Tool breaks.
Set it in the **When it breaks** section of the **Breakage** tab.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Action                 | What players see                                                                                                                                                                  |
| :--------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Destroy the item       | The copy is removed from the inventory it was used from.                                                                                                                          |
| Mark as broken         | The copy stays, is marked broken and gets " (broken)" added to its name. It no longer counts as the Tool for crafting, salvage or gathering. Fabricate has no repair action yet, so it stays broken.      |
| Replace with component | The copy is removed and one copy of the chosen Component's Item is added in its place. If that Item cannot be created, the original Tool is kept and nothing is lost.            |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

**Replace with component** needs a managed Component, so the replacement can take part in recipes and matching.
Choose one other than the Tool's own Component.
A Tool that already carries a direct Item replacement keeps replacing with that Item, but the editor offers only Components.

The **How players see it** panel in the editor previews a working copy, and a broken one with **Show as broken**.
Choose **Preview as** to see whether a particular character may use the Tool.

### Repair requirements

When the action is **Mark as broken**, you can list **Repair requirements**.
They are built like recipe ingredients.
Every required group must be satisfied, and any one option inside a group satisfies that group.
Add a requirement with the **Ingredient** adder, which offers Components, tags, essences and currency, and use **or…** to accept an alternative.
Every group must be complete and every quantity positive before the Tool can be saved.

A world Tool's repair requirements are a starting copy.
A system receives that copy when it adds the Tool, and then edits it on its own, so a later change to the world Tool reaches only systems that add it afterwards.

{: .warning }

> Repair is planned and is not yet available.
> Fabricate saves and validates the requirements, but a broken Tool cannot be repaired from them.
> To give a player a working Tool again, give them a fresh copy of the Item.
> Fabricate never clears the broken mark on the old copy, and the fresh copy works beside it.

## Prerequisites and check bonuses

Open the **Requirements** tab to decide who may use a Tool and what it adds to a check.

{% include screenshot.html case="manager-tool-parity-04-requirements-1280x720" caption="Character prerequisites and the check bonus, each with its own switch." %}

Switch on **Require prerequisites** and pick from the [character prerequisites]({% link world/rules/character-prerequisites.md %}) defined for the world.
Every one you pick is required.
Then choose what happens when the character fails them.

- **Tool is unusable** blocks crafting, salvage and gathering as though the Tool were missing.
- **Bonus is withheld** keeps the Tool usable but removes its bonus.

Switch on **Add a check bonus** and pick a modifier from **World modifiers**.
The Tool adds that modifier's expression to the check, evaluated for the actor who supplies the Tool.
Define modifiers under [Modifiers]({% link world/rules/modifiers.md %}).
Crafting and salvage checks add the bonus of every distinct Tool.
Gathering checks never apply a Tool's bonus, although **Tool is unusable** still blocks a gather.
For a Tool borrowed from a station, the prerequisites and bonus are read for the actor making the attempt.

## Require a Tool

A saved, enabled Tool can be required wherever it is needed.

- On a recipe, open the **Tools** tab to require it for the whole recipe or for one step.
In **Routed by ingredients**, a named ingredient set can require its own Tools.
See [Recipes]({% link crafting/recipes/index.md %}#tools).
- On a gathering task, add it in the **Required tools** card on **Overview**, alone or in an any-one-of group.
See [Gathering tasks]({% link gathering/tasks.md %}#tools).
- For salvage, the manager has no control yet, so a component's Tool requirement is set only through the [System Manager API]({% link api/system-manager.md %}).
Players see it on the component's salvage tab, as described in [Salvage]({% link components/salvage.md %}).

The acting character must own a matching Tool that is not broken, unless a Tool station supplies it.
A missing, disabled, broken or unusable Tool blocks the attempt.
The player app shows the Tool as unavailable, and a gathering task says whether it is **Missing** or **Broken**.

Copies made from the Tool's Item count as the Tool.
A copy Fabricate cannot positively tie to the Tool still satisfies the requirement, but it is never worn down or broken.
If a Tool never wears out or breaks as you expect, run **Repair Item Data** or give the player a fresh copy of the Item.
See [Tools Not Breaking or Tracking Usage]({% link help/troubleshooting.md %}#tools-not-breaking-or-tracking-usage).

## What players see

A player sees the Tools an activity needs and whether they have them.
A crafting chat card lists **Tools Used**, and a salvage card names any Tool that broke.

## Delete a Tool

Open the Tool in the Tools Catalogue, choose **Delete**, then **Delete for good?**.
That removes the Tool from the world catalogue and from every crafting system that has it.
Recipes, steps, ingredient sets and salvage setups that named the Tool keep the reference, but Fabricate can no longer find the Tool, so they stop requiring it.
A gathering task keeps the reference and shows **Deleted tool**, and it cannot be attempted until you remove the reference with its remove button.
Remove the Tool from those recipes first if you still want them to work as before.
To stop using a Tool in one system only, use **Remove from system** instead.

## A Tool that cannot be linked to the catalogue

A Tool saved from outside the manager, such as an import or a module, is added to the catalogue automatically.
Fabricate cannot link it when a world Tool with the same id or the same Item already describes something else.
It also cannot link a Tool that leaves breakage or the on-break action unset while the world Tool sets a default for it.

Such a Tool keeps working in its own crafting system only, and the save still succeeds.
Fabricate warns you once per session for each affected system, naming up to five Tools and counting the rest.
Check them in the Tools Catalogue.

## Worlds that held Tools only inside a crafting system

When a world that stored Tools inside its crafting systems loads, Fabricate registers each one in the Tools Catalogue and posts a GM notice.
The notice says what it added, what it linked to an existing Tool, what it could not link or found ambiguous, and which links point to a Tool or system that no longer exists.
Nothing is deleted or merged.

---

## See Also

- [Degrading Tools]({% link help/how-to/degrading-tools.md %}).
  Build a Tool that wears out through repeated crafting.
- [Breakable Gathering Tools]({% link help/how-to/breakable-gathering-tools.md %}).
  Apply the same Tool setup to gathering.
- [Canvas Interactables]({% link canvas-interactables.md %}).
  Supply a Tool from a Scene Region station.
