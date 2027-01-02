---
layout: default
title: Recipes
nav_order: 1
has_children: true
parent: Crafting
---

# Recipes

{: .gm }
> Recipes are authored by the GM in the Crafting Admin panel.

A recipe says what a crafter must supply and what a craft produces.
Every recipe belongs to one crafting system and resolves the way that system's [resolution mode](#resolution-modes) says.
Recipes can also be created through the API, which the [Recipe Manager API reference]({% link api/recipe-manager.md %}) covers.

---

## Create a Recipe

Add the crafting system's components first, because ingredients and results are chosen from them.

1. Select the crafting system, open **Crafting** > **Recipes**, and choose **New recipe**.
   The recipe editor opens on a new recipe that is disabled.
2. On the **Overview** tab, give the recipe a name, flavour text and an image.
   Choose a **Category** if the system defines recipe categories under [Tags & Categories]({% link tags-categories.md %}#recipe-categories).
   The list offers **General** and every category that is switched on, a child indented under its parent and shown as **Parent › Child** once chosen.
3. On the **Ingredients** tab, say what the crafter must supply.
   See [Ingredient Matching](#ingredient-matching).
4. On the **Results** tab, say what a craft produces.
   See [Result Amounts](#result-amounts-fixed-or-rolled) and [Result Kinds](#result-kinds-items-currency-and-recipe-knowledge).
5. If crafting needs a forge, a cauldron or another reusable item, add it on the **Tools** tab.
6. Choose **Save recipe**, which returns you to the recipe list.
   A recipe saves while it is still incomplete.
7. Reopen the recipe, open the **Validation** tab and fix anything it lists as blocking, saving again after each fix.
   An issue's **View** button takes you to the tab it concerns.
8. Turn **Enabled** on, either with the switch on the recipe's row in the list or on the **Overview** tab of the reopened recipe.

The **Enabled** switch stays off while **Validation** lists a blocking issue.
Turning it on checks the saved recipe, so save your edits first.
If Fabricate still refuses, its message names what to fix.
Warnings do not block enabling.

Depending on the system, the **Overview** tab also offers:

- A **Duration**, when the system uses time requirements.
  See [Time Requirements]({% link crafting-systems/index.md %}#time-requirements).
- A **Step mode** choice between **Single step** and **Multi-step**, when multi-step recipes are on.
  See [Multi-Step Recipes](#multi-step-recipes).
- A check tier or a minimum success tier.
  See [Crafting Checks]({% link checks/crafting.md %}).
- A pick of check modifiers, only when the system's combination rule is **By recipe**.
  See [Check modifiers]({% link checks/index.md %}#check-modifiers).
- A **Routing** card in the routed modes, showing which result set each ingredient set or outcome produces.
  See [Routed Modes]({% link crafting/recipes/routed.md %}).

{% include screenshot.html case="manager-recipe-edit-normal" caption="The Overview tab of the recipe editor." %}

{% include screenshot.html case="manager-recipe-edit-validation" caption="The Validation tab lists what blocks a recipe from being enabled." %}

## Choose Who Can Craft a Recipe

A player can craft a recipe only while it is enabled and the player can see it.
A disabled recipe is hidden from players, so you can build one in private or take one out of circulation without losing its setup.
Use the switch on a recipe's row in the recipe list, or **Enabled** on its **Overview** tab.
Tick several rows to enable or disable them together, and any that cannot be enabled yet stay off.

Who can see an enabled recipe is the system's visibility mode.
A new crafting system starts in **Knowledge** mode, where a player sees a recipe only after their character has learned it from a book or scroll.
A GM always sees every recipe.
To show every enabled recipe to everyone, or to grant recipes to named characters and players, change the mode on **Crafting** > **Settings**.
See [Recipe Visibility]({% link crafting/settings.md %}#recipe-visibility).
The **Access** tab appears in the editor in **Restricted** mode and the **Books & Scrolls** tab in **Item** and **Knowledge** modes.
Both only show who has the recipe, because you grant it from [Access]({% link crafting/access.md %}) and [Books & Scrolls]({% link crafting/books-scrolls.md %}).

{% include screenshot.html case="manager-recipe-edit-access-rail" caption="The Access page, where a GM grants recipes to specific characters or players." %}

To stop players crafting a recipe they can otherwise see, turn **Locked** on in the **Overview** tab.
Only a GM can craft a locked recipe.
Locked does not make a recipe visible, so a player still sees it only when the system's visibility mode allows.

**Duplicate recipe** copies a recipe into a new disabled recipe whose name ends in "(Copy)".
**Delete recipe** is permanent.
It removes the recipe from every book and scroll that teaches it, and every character who learned it forgets it.
A character does not get a spent learn slot back, and a recipe you create again is a new recipe.

## Resolution Modes

The crafting system's resolution mode decides how a recipe's ingredients lead to its results.
It is set for the whole system and no recipe can override it.
Each mode has its own page.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Mode                                                          | Ingredient sets | Result sets   | Check          | Use it when                                                  |
|:--------------------------------------------------------------|:----------------|:--------------|:---------------|:-------------------------------------------------------------|
| [Simple]({% link crafting/recipes/simple.md %})                        | 1    | 1, plus an optional failure set | Optional       | Basic A + B = C crafting                      |
| [Routed by ingredients]({% link crafting/recipes/routed.md %})         | 1+   | 1+            | Optional       | The ingredients used select the result                      |
| [Routed by check]({% link crafting/recipes/routed.md %})               | 1+   | 1+            | **Yes**        | A skill-check outcome selects the result                    |
| [Progressive]({% link crafting/recipes/progressive.md %})              | 1    | 1, in order   | **Yes**        | A check value "buys" results down an ordered list           |
| [Alchemy]({% link crafting/recipes/alchemy.md %})                      | 1    | 1+            | Set by the check mode | Players submit combinations to discover hidden recipes |
| [Iterative]({% link crafting/recipes/iterative.md %})                  | 1 per step | 1+      | Optional, per action | Crafters work a piece over many sessions, and counters decide when it is finished |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Change the mode on **Crafting** > **Settings**.
A warning there states what the switch keeps, marks, drops and deletes before you save it.
See [Crafting Settings]({% link crafting/settings.md %}#recipe-resolution-mode).
Iterative mode adds **Counters**, **Actions** and **Sessions** to the **Crafting** menu.

## Ingredient Matching

On the **Ingredients** tab, a recipe lists requirements.
A craft needs every requirement in the ingredient set to be met.
A requirement can accept alternatives, and then any one of them meets it.
In **Routed by ingredients** and **Routed by check** a recipe can hold several ingredient sets, and meeting any one set is enough.
In a multi-step recipe every step has its own ingredients.

For example, a sword recipe might need metal and a handle.
The metal requirement accepts either 3 Iron Ingots or 2 Steel Ingots, and the handle requirement accepts either 1 Oak Wood or 1 Leather Wrap.
A crafter with Steel Ingots and Leather Wrap can craft it.

{% include screenshot.html case="manager-recipe-edit-ingredients" %}

Add a requirement with the dashed **Ingredient** button, which opens **Add an ingredient**.
Choose what the requirement matches.

- **Component** matches one component of the crafting system.
- **Tag** matches any item whose component carries the tags you choose.
  The row's **Any of** and **All of** choice sets whether one tag or every tag must be carried.
  Type a tag the system does not have yet and choose **New tag “name”** to create it.
  The new tag joins the system's tags at once and is not undone by discarding your recipe edits.
  See [Tags & Categories]({% link tags-categories.md %}) for the system's tags.
- **Essence** matches an amount of an essence, met by any combination of items whose essence adds up to it.
  It is offered when the system uses essences.
  See [Essences]({% link essences/index.md %}#using-essences-in-recipes).
- **Currency** is a cost paid from the crafting character's coins.
  In a requirement that also accepts items, the coins are paid only when the crafter cannot supply an item option.
  A craft is refused, with nothing spent, when the crafter cannot afford it.
  Every coin cost in a craft is judged together against the crafter's purse before the craft is offered, so a 6 gp requirement and a 6 gp option the craft also uses need 12 gp, not 6.
  It is offered when currency is turned on for the system and the world has a currency unit.
  See [Currency]({% link world/rules/currency.md %}).

To accept an alternative, choose **or…** on a requirement, then pick a kind from **Accept instead**.
Once a requirement has alternatives, a dashed **Alternative** button adds more.
An essence can be one of the alternatives, such as 2 Iron Ingots or 3 units of Fire essence.

{% include screenshot.html case="manager-recipe-edit-choice-group-menu" caption="An any-one-of requirement with the Accept instead menu open." %}

{% include screenshot.html case="player-crafting-chooser-open" caption="The player's side of a requirement with alternatives." %}

An alternative can also be an **All of** option, which needs several parts together, such as 1 Iron Ingot and 1 Oak Wood.
A requirement whose options are items, currency or **All of** options appears in the crafting window as a **Choose one** band, not as a single slot.
Each option is a frame with one tile per part, and the band opens on the option Fabricate would use by default.
The other requirements sit above the band under **Every craft uses**.
Each frame's foot says whether it is **Chosen**, **Ready**, **Not used** or short, such as "Need 2 more Oak Wood", and a part another requirement already uses reads "1 used above".
A coin part names its coin, as in "Need 3 gp more" and "3 gp used above".
The chosen frame is filled and edged in the accent colour, and the keyboard focus ring is a separate outline, so a frame you have moved to but not chosen reads differently from the chosen one.
Choose a frame with a click, or move between frames with the arrow keys and choose with Space or Enter, and **Pick for me** leaves the band on your pick.
A short frame stays choosable, and once chosen it blocks the craft and names the first part that is short.
A coin part reads against the purse after the coin the craft already spends above it, so a frame that fits alone can show "used above" and read short when the coin is already claimed.
The same joint check shows in the journal's band, which reads the character's coins as the crafting window does.
When the coin falls short, the craft is refused with nothing spent, and the message names the short requirement, such as "Insufficient currency for Seal: requires 6 gp on top of the 6 gp the craft already spends."
A craft spends every part, so the consumption plan and the shopping list show the parts as separate rows.
The run journal shows the same band for a stage that has not begun, and it is locked when you cannot edit the stage.
A stage that has begun, and the run history, still show the option as one requirement with no quantity of its own.
A requirement that offers a tag or an essence option, or only one option, keeps its single slot and chooser.

### Build an All of option

You build an **All of** option on the **Ingredients** tab, under the resolution modes that accept one.
Those are simple, routed by ingredients and routed by check.
Other modes do not offer it, and **Validation** reports an **All of** option that a mode cannot use.
Rewards can be **All of** options too, as set out under [Rewards the Player Chooses](#rewards-the-player-chooses).

1. On a requirement row, open the **and** menu, which is headed **Needed with** and the row's name.
2. Pick the kind of the second part, and the row and a new empty part become one box with the **All of** label and the hint "needed together".
3. Choose what the new part is, then use the dashed **Requirement** button to add more parts.
   A part can be a component, a tag or currency, as for any requirement, but not an essence or a tool.
   An essence row shows no **and** menu.
4. Choose **Ungroup** to turn the box back into separate options, one per part.
5. Remove a part with its own remove button.
   Removing parts until one is left turns the box into a plain requirement.
6. Choose **Remove option** to delete the whole **All of** option from its requirement.

The editor announces the result of each change, such as "Option 2 is now 3 options."

The **Validation** tab checks every **All of** option under **Every “All of” option is complete and clear**.

- A part with nothing chosen blocks enabling, and so does an option with fewer than two parts.
- A part listed twice is a warning, so combine the two rows into one with the total amount.
- An option of more than four parts is a warning, because players see one tile per requirement.

Warnings do not block enabling.
When a step has more than one ingredient set, each issue names its set, such as "Set 2", so you can tell which set to open.

## Results

On the **Results** tab, each result set lists what a craft awards.
The system's resolution mode decides how many result sets a recipe has and which one a craft awards.
Choose **Result** at the bottom of a set to add a row, and remove a row to change what it awards.
A progressive stage can only be a component.
You can keep a result secret until a character has made it, as [What Players See]({% link crafting/recipes/what-players-see.md %}) describes.

{% include screenshot.html case="manager-recipe-edit-results" %}

### Result Amounts: Fixed or Rolled

Each result row has an amount that is either **Fixed** or **Rolled**.
A fixed amount is a number.
A rolled amount is a dice expression such as `1d4+1`, rolled again each time the result is awarded.
It can read the crafting character's own data, and a value the character does not have counts as 0.
See [Expressions]({% link expressions.md %}) for how to write one.

A rolled amount can come up as zero.
Nothing is created then, and the result states the roll and that nothing was produced.

Fabricate refuses to save an expression that cannot be rolled, or that can never total more than zero.
An expression that reads the character's data is accepted when it can be rolled at all, because no value can be known without a character.
The row says which problem it has, and you cannot save until you fix or clear it.
An amount set to **Rolled** with nothing typed says **A rolled amount needs a roll.**, and the recipe cannot be saved until you type a roll or choose **Fixed**.
The same holds for the count of **Up to N of** when it is set to **Rolled**.

A craft is also refused before it consumes anything when a rolled amount cannot be rolled for that character.
Examples are an expression that reads a text value from the character, or divides by a value that is zero for them.
The player sees the craft refused and keeps their ingredients.

A progressive recipe's stages have no amount, so a rolled amount there has no effect.

### Result Kinds: Items, Currency and Recipe Knowledge

A result does not have to be an item.
**Result** opens **Add a result** and offers each kind the set can hold.

- **Component** awards an item.
- **Currency** pays the crafting character an amount of one of the world's currency units.
  It is offered when currency is turned on for the system and the world has at least one unit.
- **Recipe knowledge** teaches the crafting character a recipe.
  It is offered in **Knowledge** mode.
  In an Alchemy system it is also offered in **Global** mode.
  In an Alchemy system it is offered in any mode while **Learn a recipe when its ingredients are matched** is on.

When only one kind is available, **Result** adds that row at once.
Then choose the item, currency unit or recipe in the new row's name field.

A fixed currency amount must be a whole number.
Two optional fields change what the player reads.
**Call it** replaces the unit's name, such as "Finder's fee" in place of "gp".
**Why they get it** adds a short reason after the name.
The row's closing line shows exactly what the player will see.

A recipe knowledge row can teach any recipe in the crafting system, including the one you are editing.
It has no amount, because a recipe is either known or not.
A player sees the taught recipe's name in the results only if they could already see that recipe, and otherwise sees **Unknown recipe**.
See [Knowledge]({% link crafting/knowledge.md %}) for what a character has learned.

Two states leave a row in the recipe but make it read-only.
A currency row reads **Currency off** when the system's currency is off, and a recipe knowledge row reads **Learning off** when the system no longer reveals learned recipes, as set out under Recipe knowledge above.
You can still remove the row, and it is editable again once the setting or mode allows it.
A recipe knowledge row whose recipe was deleted reads **Missing recipe**, and the recipe cannot be enabled until you remove the row.
A row for a deleted item or an unknown currency is flagged the same way and must be removed.

### Rewards the Player Chooses

A choice group offers one reward, or up to a set number, from several alternatives.
Either the player or a roll decides which are awarded.
When the player chooses, the craft waits at that result until the character's owner or a GM picks in the Journal.
A later stage cannot begin until the pick is made.
See [Choose a reward]({% link player-app/journal.md %}#choose-a-reward) for the pick itself.
A rolled group needs no pick.

{% include screenshot.html case="player-crafting-results-choice-group" caption="How a reward the player chooses looks in the Crafting tab before the craft." %}

To make a group, choose **or…** on a result row.
The row gains a second, empty alternative beside it.
Add more with the dashed **Alternative** button, which opens **Add an alternative** and offers the same kinds as a result, so an alternative can be an item, a currency amount or a recipe the character learns.
Remove alternatives until one is left and the group is a plain row again.

An alternative can also be an **All of** reward, which awards several results together, such as 1 Iron Ingot and 5 gold.
Every award strategy counts it as one alternative, and a player who picks it receives every row.
It is valid in simple, routed-by-ingredients and routed-by-check recipes, and other recipe kinds refuse it.

The group's header sets how it awards.

| Setting | Choices |
|:--------|:--------|
| **How many it awards** | **Any one of** awards one alternative. **Up to N of** awards up to N, where N is at least 2, as a fixed number or as a roll that can total more than 0. |
| **Who chooses** | **Player chooses** hands the pick to the player. **Rolled** lets a roll decide. |

A rolled group adds a **Selection** roll expression, rolled against the crafting character once for each award.
Every alternative then shows the lowest and highest roll that selects it.
Ranges are whole numbers that may not overlap, and they may leave gaps.
A roll in a gap selects the alternative whose range starts highest below it, and a roll below every range selects the lowest, so a roll always selects something.
An **Up to N of** group that is rolled also has a switch between **Unique**, where each alternative is awarded at most once, and **Repeats allowed**.

A progressive recipe's stages offer no choice groups.
The **Validation** tab reports a group that is incomplete, cannot be rolled, or has ranges that are missing, backwards, fractional or overlapping.

### Build an All of reward

You build an **All of** reward from a result row that is already one alternative of a group.
A rolled group's alternatives offer no **and** menu, so build the box while **Who chooses** is **Player chooses**, then switch the group to **Rolled**.

1. On an alternative of a group the player chooses, open the **and** menu, which is headed **Awarded with** and the row's name.
2. Pick the kind of the second result.
   The row and a new empty result become one box with the **All of** label and the hint "awarded together".
3. Choose what the new result is, then use the dashed **Result** button to add more.
4. Choose **Ungroup** to turn the box back into separate alternatives, one per result.
5. Remove a result with its own remove button.
   Removing results until one is left turns the box into a plain alternative.

The editor announces each change, such as "Option 2 is now all of 3 results."
In a rolled group the box carries one range on its header, and a roll that selects it awards every result in it.
Ungroup gives the separate alternatives no range.
In a rolled group, **Validation** then reports missing ranges until you set one on each.

A box with an empty result or fewer than two results shows a red edge and a line under its header, such as "Choose every result" or "Needs two or more results".
The **Validation** tab reports the same two problems as blocking issues, and the **View** button on the row takes you to the box.
Each issue names its result set and, when a set holds more than one choice of rewards, the choice, such as "option 2 in reward choice 1".
The same tab warns, without blocking, when a box lists one result twice, so combine the rows into one with the total amount.
A box that teaches the same recipe twice gets its own advice to remove one row.
It also warns about a box of more than four results, because players see one tile per reward.
These checks sit under **Every choice of rewards is complete and clear**.
A box emptied of its last result stays as an empty box until you add results or remove the alternative.

## Tools

Tools are reusable items a crafter must have, such as a forge, a cauldron or a wizard's staff.
Add them on the **Tools** tab for the whole recipe or, in a multi-step recipe, for a single step.
In **Routed by ingredients**, each named ingredient set can also require its own tools.
An ingredient set needs a name to carry tools, and the tab refuses to clear one.
Tools on an unnamed set do nothing until it is named.

The tab only chooses which tools are required.
Each tool's prerequisites, bonus, wear and breakage are set on the tool itself.
See [Tools]({% link tools.md %}).
You can also choose what players read about each tool, as [What Players See]({% link crafting/recipes/what-players-see.md %}) describes.

## Multi-Step Recipes

A multi-step recipe chains steps that are crafted in order, each with its own ingredients, results, tools and optional time requirement.
Turn on the system's **Multi-step recipes** feature in [Crafting Settings]({% link crafting/settings.md %}#features), then choose **Multi-step** under **Step mode** on the recipe's **Overview** tab.
Switching a recipe back to **Single step** removes its extra steps after you confirm.
See [Multi-Step Recipes]({% link crafting/recipes/multi-step.md %}) for how steps, time and runs work.

## Moving a World Back to an Older Version

{: .warning }
> Currency results, recipe knowledge results and choice groups need the Fabricate release that introduced them, or a later one.
> An older version expects every result to name a component, so a recipe carrying any of them fails its validation there and cannot be crafted until you remove that result.
> An older version that re-saves a waiting reward strips a choice group's **All of** alternative to its id, so settle waiting rewards before you move back.
> It also ignores a craft's record of a reward still waiting for the player's choice, so that reward can no longer be claimed.
> Back up your world before moving it to an older version, and settle any waiting rewards first.
> An older version also does not know [Iterative mode]({% link crafting/recipes/iterative.md %}#moving-a-world-back-to-an-older-version), so switch any Iterative system out of it first.
