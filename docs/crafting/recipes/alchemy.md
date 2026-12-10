---
layout: default
title: Alchemy Mode
parent: Recipes
nav_order: 5
grand_parent: Crafting
---

# Alchemy Mode

Alchemy mode makes recipes secrets that players discover by experiment.
A player places components on a workbench and brews them.
If the combination matches an enabled recipe, that recipe brews.
If it matches nothing, the mixture fizzles.

Use it for a witch's grimoire or an alchemist's bench, where players should experiment instead of following a known formula.
The GM sets the system up below, and players brew from the **Alchemy** tab of the Fabricate window.

---

## Set up an alchemy system

1. On **Crafting** > **Settings**, choose **Alchemy** as the system's recipe resolution mode, then confirm with **Switch to Alchemy**.
   {% include screenshot.html case="manager-alchemy-settings" %}
2. Add the components players will brew with to the system.
3. In **Recipes**, create the recipes.
   Each has one ingredient set, which is the hidden combination, and its result sets.
   An alchemy recipe has no steps.
   See [Ingredient Matching]({% link crafting/recipes/index.md %}#ingredient-matching) for how to add each kind of ingredient.
4. Enable each recipe, because a disabled recipe is never matched.
   A system appears on the **Alchemy** tab only while its **Status** switch is on and it has at least one enabled recipe.
5. Choose how a matched brew is resolved, under [Choose how a brew is resolved](#choose-how-a-brew-is-resolved).
6. Choose how recipes are revealed, under [Reveal recipes to players](#reveal-recipes-to-players).

{: .warning }
> Switching an existing system into Alchemy deletes its multi-step recipes and keeps only the first ingredient set of any recipe that has several.
> See [Change the recipe resolution mode]({% link crafting-systems/index.md %}#change-the-recipe-resolution-mode).

Two recipes whose ingredients no combination can tell apart cannot both be enabled, because a brew could match either.
Fabricate refuses to enable the second and names the shared components.
If deleting a component or essence makes enabled recipes collide, Fabricate disables them and lists their names.
Give one recipe a different or additional required ingredient.
If such a pair does exist, it appears as a system blocker, as [System Overview]({% link crafting-systems/system-overview.md %}#fix-a-system-blocker) describes.

---

## How a combination matches

A recipe matches when the bench satisfies every ingredient group in its ingredient set.

- A group is satisfied when the bench meets the required quantity of any one of its options, so the options are alternatives.
- Each unit placed on the bench counts, so a stack of three counts as three.
- A component matches whether the item is the original, a copy of it, or a duplicate made from it.
- Essence requirements add up the essences carried by everything on the bench.
  See [Essences]({% link essences/index.md %}).
- Extra components do not prevent a match, and they are consumed with the brew.

When the bench satisfies two recipes and one asks for everything the other does plus more, the more demanding recipe brews.
When it satisfies two recipes and neither asks for more than the other, Fabricate fizzles the brew instead of guessing.

---

## Choose how a brew is resolved

The alchemy check decides what a matched brew produces.
It is one setting for the whole system.
A new alchemy system has the check off.
On **Checks** > **Crafting**, choose **Turn this check on**, then choose **Simple check** or **Tiered check** under **Alchemy check** on **The roll** section, and choose **Save checks**.

- **Check off.** A matched brew always succeeds and produces the recipe's one result set, with no roll.
- **Simple check.** A matched brew rolls a pass or fail check.
  A pass produces the recipe's **On success** set.
  A fail produces its **On a failed check** set, if the recipe has one and the system allows it.
- **Tiered check.** A matched brew rolls a check with named outcome tiers, and each success tier produces the result set you assign to it, as in [Routed by check]({% link crafting/recipes/routed.md %}).

Use the check's on and off switch, which reads **Check is on** or **Check is off**, to turn a Simple check off.
A Tiered check is required and cannot be turned off, so choose **Simple check** first if you want no check.

Simple and Tiered both need a roll formula.
Without one, Fabricate flags a system blocker and no brew can resolve.
See [Crafting Checks]({% link checks/crafting.md %}) for how to author the check.
A combination that matches nothing fizzles without a roll, whatever the check is.

### Results for a failed check

With a Simple check, a recipe has no failure set until you opt in.
Turn on **Award results on a failed check**, below the result sets in the recipe editor, to add an empty **On a failed check** set.
Turn it off to remove the set and its results.
Both sets are reserved, so you cannot rename them or assign anything to them.
Leave the failure set empty if you want a failed brew to produce nothing.
It still counts as a failed brew and not a fizzle, so it can reveal the recipe and uses up ingredients as [What a failed brew costs](#consume-on-fail) describes.

{% include screenshot.html case="manager-recipe-edit-results-alchemy" caption="The result sets of an alchemy recipe." %}

Whether failure results are allowed at all is the system's **Produce a result on a failed check** setting.
When it is **Never**, the toggle is disabled for a recipe with no failure set, and **Open the crafting check** takes you to that setting.
See [Produce a result on a failed check]({% link checks/crafting.md %}#produce-a-result-on-a-failed-check).

With a Tiered check, a failed roll produces a result set only when you assigned one to a failure tier and that setting permits it.
Otherwise a failed Tiered brew produces nothing.

---

## What a failed brew costs {#consume-on-fail}

Set these on the **Alchemy behaviour** card of the **On failure** section of **Checks** > **Crafting**.
The section is hidden while the check is off, so turn the check on first.
The settings keep their values if you switch the check off again.

- **Consume ingredients on a failed brew** is on by default.
  It governs a combination that fizzles and a matched brew that fails a Simple check.
  Turn it off to leave the ingredients with the player.
  With a Tiered check it governs only fizzles.
  A matched brew that fails a Tiered check follows **Consume ingredients on a failed check** under **Checks** > **Crafting** > **On failure**, which is on unless you turned it off before you switched the system to Alchemy.
  Alchemy has no control for that setting, so set it before you switch.
- **Break tools on a failed brew** is off by default.
  Turn it on to let the tools a matched brew uses break when it fails its check, following the tools' own breakage rules.
  See [What a failure costs]({% link checks/crafting.md %}#what-a-failure-costs).

---

## Reveal recipes to players

Players never see the name, ingredients or result of a recipe until it is revealed to their character, and the workbench shows only how many are still hidden.
Revealing a recipe never changes what a player can brew.
A player can always brew any combination, and a match always brews its recipe.

**Learn a recipe when its ingredients are matched** is on by default.
A matched brew then reveals the recipe to that character, whether the check passed or failed.
A fizzle never reveals anything.
Turn it off and brewing reveals nothing.
It sits on the same **Alchemy behaviour** card, which is hidden while the check is off.

Other ways to reveal a recipe depend on the **Recipe visibility** card on **Crafting** > **Settings**, and they work whether or not brewing reveals recipes.

- **Global.** Only brewing reveals a recipe, so keep the setting above on.
  Fabricate warns you when it is off, because players then see nothing unless you grant a recipe.
- **Item.** A recipe is revealed while the character, or a character they draw components from, holds its linked book or scroll.
- **Knowledge.** A recipe is revealed once the character learns it from a book or scroll on the **Inventory** tab, and it stays revealed.
- **Manual (GM-granted access).** You reveal recipes to chosen characters or players on the **Access** section.

See [Recipe Discovery]({% link help/how-to/recipe-discovery.md %}) for books and scrolls.
A GM always sees every recipe.

**Show attempt history to players** is on by default.
Fabricate remembers each combination a character brewed that fizzled, so the workbench can tell that player it is a dead end.
It also lets players see their fizzles in the Journal as a generic **Failed alchemy attempt** that never names a recipe.
Turn it off and a fizzled combination keeps reading as untried, and only you see the fizzles.

---

## What players see

### Open the workbench

A player opens the **Alchemy** tab and picks a character they own.
When more than one alchemy system is available to the player, the tab first asks them to **Choose a discipline**, with a card for each showing how many of its recipes they know.
They choose a card and select **Enter**.
**Switch discipline** returns to the cards and clears the bench.
The workbench remembers the last discipline used on that device.

{% include screenshot.html case="player-alchemy-chooser" caption="The discipline chooser, shown when more than one alchemy system is set up." %}

The workbench has three columns.
**Known recipes** lists what has been revealed to the character, **Workbench** is the bench, and **Your components** lists the alchemy components the character carries, with a search box.
A bar above the columns adds other characters the player owns as extra component sources, so they can brew with items spread across several characters.

{% include screenshot.html case="player-alchemy-workbench" %}

### Build a combination

Tap a component, or drag it onto the bench, to place one.
Tap a bench component to add another of the same.
Remove one copy by right-clicking it or holding Shift while activating it, and remove every copy with its remove-all control.
**Clear** empties the bench.
Each component shows how many are available, which is how many the character carries minus how many are on the bench.
When the system uses essences, each component shows its essences.

Selecting a known recipe loads its ingredients onto the bench when it asks for fixed components.
A recipe with alternative or optional ingredients stays for the player to assemble by hand.

{% include screenshot.html case="player-alchemy-known-recipe" caption="A known recipe loaded onto the bench, ready to brew." %}

A status line says what Fabricate can tell about the bench.
It names the recipe and reads **Ready to brew** when the bench matches a recipe the player knows.
Otherwise it reads **Untried** for any combination the character has not seen fizzle, and an undiscovered recipe reads the same.
The workbench never hints that a mix is a dead end or that a hidden recipe is close.
It reads **No reaction** only after that character has brewed that exact combination and seen it fizzle, and only while **Show attempt history to players** is on.
**Brew** stays unavailable while the bench is empty, and while the bench is still short of a selected known recipe.

### Brew

**Brew** submits the bench as an attempt for the selected character.
The button reads **Experiment** for an untried combination.

- A match brews the recipe.
  Everything on the bench is consumed when the brew starts, including extras.
  With a Simple or Tiered check, the player is prompted to roll before results are produced.
- A brew the bench cannot fund is refused with nothing consumed.
- A recipe with a time requirement starts now and finishes later from the Journal.
- A combination that matches nothing fizzles with no roll.
  It consumes the components only while **Consume ingredients on a failed brew** is on.

A banner reports the outcome, whether a recipe was discovered, a brew produced a result, the check failed, the brew is set to work or waiting in the Journal, or the mixture fizzled.
A brew that started but did not finish has already used the ingredients, so the player finishes or cancels it from the Journal.
A GM can release an interrupted brew as [GM authority and recovery]({% link player-app/journal.md %}#gm-authority-and-recovery) describes.
See [Journal]({% link player-app/journal.md %}) for where a character's runs and attempts are listed.

---

## See Also

- [Simple Mode]({% link crafting/recipes/simple.md %}).
  Standard A + B = C crafting without hidden combinations.
- [Settings]({% link crafting/settings.md %}).
  How each visibility mode reveals recipes.
- [Crafting Systems]({% link crafting-systems/index.md %}).
  System-level settings and feature toggles.
- [System Manager API reference]({% link api/system-manager.md %}).
  Set the alchemy options from a macro.
