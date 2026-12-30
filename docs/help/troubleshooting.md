---
layout: default
title: Troubleshooting
nav_order: 3
parent: Help
---

# Troubleshooting

Find the symptom you see, then follow its fix.
Where only a GM can act, the entry says so, and a player should pass the symptom to their GM.

Most "why can players not use this" questions are answered by the **Validation** tab of **System Overview**.
Open **System Overview** with the system selected, choose **Validation**, and use an issue's **Open** button to jump to the editor that owns it.
See [System Overview]({% link crafting-systems/system-overview.md %}).

---

## Recipes and crafting

### A Recipe Is Missing From a Player's Crafting Tab

**Symptom:** A recipe is in the GM's **Recipes** list, but a player does not see it on their **Crafting** tab.

**Cause and fix:** Work down this list as the GM.
A GM always sees every recipe, so a recipe the GM sees can still be hidden from players.

1. Ask the player to pick their character in the character bar.
   The tab says "Select a character to see what they can craft." until they do.
2. In the **Recipes** list, look at the recipe's row.
   A **Disabled** pill means players never see it, so turn the row's switch on.
   A **Can't enable** pill means a problem stops it being enabled, so open the recipe and read its **Validation** tab.
   The switch works once the problems are fixed.
3. Open **System Overview** and its **Validation** tab.
   A system blocker hides every recipe in the system from players, and clears the moment you fix its cause.
4. Check the system's visibility mode in **Crafting** > **Settings** > **Recipe visibility**.
   A new system starts in **Knowledge**, so a player sees a recipe only after they learn it or hold its book or scroll.
   Each mode hides a recipe for a different reason.
   - **Global** hides nothing.
   - **Restricted** shows a recipe only to the characters and players you granted it to in **Access**.
     A recipe with no grants is hidden from every player.
   - **Item** shows a recipe while the character holds a book or scroll linked to it.
   - **Knowledge** shows a recipe once the character has learned it or holds its book or scroll.
     Check what a character has learned in **Knowledge**.

See [Settings]({% link crafting/settings.md %}#recipe-visibility) for the four modes and [Recipes]({% link crafting/recipes/index.md %}) for enabling and disabling a recipe.

### A Player Sees a Recipe but Cannot Craft It

**Symptom:** The recipe is listed on the **Crafting** tab with a status other than **Ready to craft**.

**Cause and fix:** The status names the reason.

- **Locked.** A GM locked the recipe.
  A locked recipe stays visible, but only a GM can craft it.
  Use the lock button on the recipe's row in **Recipes** to unlock it.
- **Not yet known.** The system is in **Knowledge** and the character has not learned the recipe.
  The player learns it from the **Inventory** tab.
  See [Learning Recipes]({% link crafting/books-scrolls.md %}#learning-recipes).
- **Out of uses.** Every copy of the recipe's book or scroll the character holds has no uses left.
  Give the character a fresh copy, or in **Item** mode open the book in **Books & Scrolls**, go to its **Limits** tab and raise **Uses per copy**.
- **Undiscovered.** The recipe is in teaser mode and the character has not earned enough discovery progress.
  See [Teaser Mode]({% link crafting/teaser-mode.md %}).
- **Missing materials.** The character lacks an ingredient.
  If they do own it, see [A Player Owns the Item but Fabricate Does Not Recognise It](#a-player-owns-the-item-but-fabricate-does-not-recognise-it).
- **Check can't roll.** The recipe's check cannot be rolled for this character.
  The usual reason is that its target or dice pool reads a character value their sheet does not have.
  A blank or invalid target, pool or roll formula causes it too, and **System Overview** > **Validation** lists those.
  Fix the check on **Checks** > **Crafting**.
  See [Warnings you may see on Validation]({% link checks/crafting.md %}#warnings-you-may-see-on-validation).
- **Requirements unmet.** The character fails a prerequisite of an Iterative recipe.
  See [Iterative Mode]({% link crafting/recipes/iterative.md %}).

### Recipes Disappeared After Changing the Resolution Mode

**Symptom:** After you changed a crafting system's recipe resolution mode, some recipes are gone.

**Cause:** A mode change keeps every recipe it can and deletes one only when its shape cannot fit the new mode.
That happens in two cases.

- Switching into **Simple** or **Progressive** deletes a recipe that has steps, or more than one ingredient set or success result set.
  A failure result set does not count toward that limit.
- Switching into **Alchemy** deletes a multi-step recipe.

**Fix:** Deleted recipes cannot be recovered from inside Fabricate.
The warning shown before you choose **Switch to** names every recipe it will delete, so read it first and cancel if you are not ready.
To keep a copy, choose **Export system** from the system's actions menu before you switch.
To get the recipes back, choose **Import** in the system library, pick the file and select **Overwrite existing system and recipes**.
That returns the system to how it was when you exported it, including its old resolution mode, and undoes any edit you made to those recipes since.
Select **Import as new copy** instead to keep your current system and get the old one beside it as a separate system.
A recipe that only vanished from players is still in the **Recipes** list, which makes it a visibility problem, so see [A Recipe Is Missing From a Player's Crafting Tab](#a-recipe-is-missing-from-a-players-crafting-tab).

See [Change the recipe resolution mode]({% link crafting-systems/index.md %}#change-the-recipe-resolution-mode) and [Import & Export]({% link crafting-systems/import-export.md %}).

### The Crafting Check Never Rolls

**Symptom:** Recipes resolve at once with no skill check, although you expected one.

**Cause and fix:** Work down this list as the GM, on the **Crafting** page of **Checks**.

1. Check the system's recipe resolution mode in **Crafting** > **Settings**.
   **Routed by check** and **Progressive** always need a check, and a missing roll formula there is a blocker on **System Overview** > **Validation**.
   Set the formula under **The roll**.
2. In **Simple**, **Routed by ingredients** and **Alchemy**, the check is optional.
   If the page says **This activity needs no check**, choose **Turn this check on**, set a roll formula, and choose **Save checks**.
   An Alchemy system with its check set to **No check** works the same way.
3. In an optional mode with the check on but no roll formula, nothing is rolled.
   Add the formula under **The roll**.
4. In an Iterative system, each action chooses whether it rolls the check.
   Open the action and read its **Check** card.

See [Crafting Checks]({% link checks/crafting.md %}).

### A Recipe Has No Eligible Modifiers Control

**Symptom:** A recipe's **Overview** tab offers no **Eligible modifiers** control, so you cannot choose which check modifiers that recipe uses.

**Cause and fix:** The control appears only when all of these are true.

1. The **How they combine** card is set to **By recipe**.
   Under **Apply all**, **Highest** and **Player picks** the system decides, so there is nothing for a recipe to choose.
   Change the rule on the **How they combine** card of **Checks** > **Crafting** > **Modifiers**.
2. The system's modifier library has at least one modifier.
   The **Named modifiers** card on the same page lists them.
   Follow its **Edit in system settings** link to add one.
3. The system's crafting check can use a modifier.
   When it cannot, the recipe's **Overview** tab shows a banner in place of the control, naming whether the mode rolls no check or the check has no roll formula yet.
   Fix that on **Checks** > **Crafting**.

If the control is there but you cannot add another modifier, the recipe has reached the system's **Maximum picks**.
Raise or clear that limit on the **How they combine** card.
Lowering the rule or the limit never deletes a recipe's picks, because they stay stored and apply again when you restore it.

See [Check modifiers]({% link checks/index.md %}#check-modifiers).

### A Routed Recipe Produces Nothing on a Successful Check

**Symptom:** A recipe that routes by skill-check outcome rolls a success, but no result is produced.

**Cause:** The outcome tier that was rolled is not assigned to any result set, or its assignment points at a tier you since deleted.
Name matching has the same effect when the rolled tier's name matches no result set's name.

**Fix:**

1. Open the recipe and read its **Validation** tab.
   It warns when a result set is assigned to no outcome, and when an outcome produces no result set.
   The outcome warning covers a failure outcome while failed checks may produce a result.
   Name matching can still route a result, but it does not clear these warnings.
2. On the **Results** tab, read each result set's **Produced by** line.
   Assign every success tier you expect to use.
   A struck-through tier no longer exists, so replace it with a current one.
   A result set that no tier reaches is marked as unreachable.
3. Removing an outcome tier from the routed crafting check strips it from every result set that used it and posts a notice with how many were updated.
   Reopen each affected recipe and assign its result sets to a current tier.
4. If you rely on name matching, make sure each result set's name matches its tier's name once case and surrounding spaces are ignored.

See [Routed Modes]({% link crafting/recipes/routed.md %}) and [Crafting Checks]({% link checks/crafting.md %}).

### A Result Set Is Never Produced in Routed by Ingredients

**Symptom:** A recipe's **Validation** tab warns "No ingredient set reaches a result set, so it will never be produced."
**System Overview** lists the same recipe as "A result set is not reached by any ingredient set."

**Cause:** No ingredient set leads to that result set.
An ingredient set you have not assigned anywhere reaches the first result set by default.
Every other result set needs an ingredient set assigned to it.

**Fix:**

1. Open the recipe and go to its **Overview** tab.
   In the **Routing** card, pick the result set from the dropdown on an ingredient set's row.
   You can also choose **Assign** on the result set's card on the **Results** tab.
2. If you do not need the result set, remove it from the **Results** tab.
3. A reserved failure set carried over from another mode is never awarded on a failed check in this mode, so remove it if it is the set the warning jumps to.

See [The routing overview]({% link crafting/recipes/routed.md %}#the-routing-overview).

### A Failed Check Produces Nothing, or Suddenly Produces Something

**Symptom:** A recipe, a salvageable component or a gathering task has a failure result, but a failed check hands the crafter nothing.
Or a failed check has started producing something it never used to.

**Cause:** Whether a failed check produces anything is set per activity, in the **On failure** section of that activity's check, under **Produce a result on a failed check**.
The choices are **Never**, **Decided per recipe** and **Always**.
Worlds that used Fabricate before this setting existed were left on **Never**, so nothing changed for them.
Changing it later makes failed checks start producing results.

**Fix:** Work down this list as the GM.

1. Open **Checks** > **Crafting**, **Salvage** or **Gathering**, go to **On failure**, and read the card.
   Each activity has its own copy, so crafting on **Always** says nothing about salvage.
2. If the section says the setting does not apply in this mode, that is the answer.
   **Routed by ingredients** and **Progressive** have no failure outcome.
   A gathering task in a d100 roll system awards its **Failure** set on a failed attempt while **Award gathering results on failure?** is on, and nothing while it is off.
3. The setting only picks a failure result you authored.
   Open the recipe's **Results** tab, or the component's salvage panel, and make sure a failure result set exists.
   In a Simple system with its crafting check on, a recipe has none until you turn on **Award results on a failed check** on its **Results** tab.
4. In **Routed by check**, the failing outcome tier must be assigned to a result set like any other tier.
   Set the check to **Decided per recipe** or **Always** first, because failure tiers only appear in a result set's **Assign** list while failure results are allowed.
   Setting it back to **Never** keeps your assignments, and they apply again when failure results are allowed.

See [On failure]({% link checks/crafting.md %}#on-failure) and [Salvage]({% link components/salvage.md %}).

### Effect Transfer Is Not Applying

**Symptom:** A craft succeeds, but the result item does not receive active effects from essence source items.

**Cause:** Effect transfer needs three things, and it is skipped silently when any is missing.

1. **Essences** is on for the crafting system.
2. **Effect transfer** is on for the crafting system.
3. The recipe itself is set to transfer effects.

**Fix:**

1. As the GM, open **System Overview** > **Settings** and check that **Essences** and **Effect transfer** are both on under **Optional features**.
2. The recipe editor has no switch for the recipe's setting, so it is set through the [Crafting Engine API]({% link api/crafting-engine.md %}#effect-transfer-gating).
3. In **Essence Rules**, choose **Edit rules** on the essence and check that its **Active effect source** card names a component.
   A disabled essence passes nothing on.
4. Open the source item and check that it has active effects on its **Effects** tab.
5. Check that the recipe's ingredients carry a non-zero amount of that essence.
   With none contributed, there is nothing to transfer.

See [Effect Transfer]({% link essences/effect-transfer.md %}) and [Essences]({% link essences/index.md %}).

---

## Tools

### Tools Not Breaking or Tracking Usage

**Symptom:** A tool is used, but its usage count does not go up, or it never breaks when you expect it to.

**Cause and fix:** Work down this list as the GM, in the system's **Tool Rules**.

1. Check the **Tool breakage source**.
   Under **Check-driven**, the active check decides whether a **Breakable** tool breaks, and the tool's own breakage settings and use counter are not used.
   An **Immune** tool never breaks.
   Under **Tool-specific**, each tool's own mechanic decides.
2. Under **Tool-specific**, only **Limited uses** keeps a use count.
   **Breakage chance** and **Dice expression** test each attempt without counting.
3. A **Limited uses** tool with **Maximum uses** left blank counts uses but never breaks.
4. Check the tool's **On-break action**.
   **Mark as broken** keeps the item and flags it, so the tool refuses further use instead of vanishing.
   Choose **Destroy the item** or **Replace with component** if you want it gone.
   Fabricate has no repair action yet, so give the character a fresh copy of a broken tool.
5. A failed check does not break tools unless you turn on **Break tools on a failed check** for crafting or salvage, under that activity's check settings.
6. If a tool is accepted as present but still never breaks or counts, the owned copy may have been duplicated from another item or share its name.
   Fabricate accepts such a copy for presence but spares it from usage and breakage, so it never destroys the wrong item.
   Run **Repair Item Data** (see [Repairing Item Data](#repairing-item-data)), or delete the copy and give the character a fresh one from the source item.

See [Tools]({% link tools.md %}) and [What a failure costs]({% link checks/crafting.md %}#what-a-failure-costs).

---

## Salvage

### A Component Cannot Be Salvaged

**Symptom:** A player cannot salvage a component, or it is missing from their **Salvage** tab.
The **Inventory** tab gives the reason in the player's words.

**Cause and fix:** Match the reason, then fix it as the GM.

- **Not salvageable.** Salvage is off for the component or the system.
  Turn on **Salvage this component** in the component's salvage panel, which needs at least one result set first.
  Check that **Salvage** is on under **Optional features** in **System Overview** > **Settings**.
- **Your GM still has this item's salvage results to finish.**
  In **Simple** salvage mode a component needs exactly one result set.
  Remove the extras or add the missing one.
- **Your GM hasn't set this item's salvage roll yet.**
  **Routed** and **Progressive** salvage need a roll formula under **Checks** > **Salvage**.
- **Needs** followed by a tool name.
  The character lacks a tool the salvage requires.
- **None left to break down.** The character has none of the component.

A component whose salvage setup is invalid for the system's salvage mode is hidden from players, and **System Overview** > **Validation** lists it under **Component salvage** with an **Open component** button.
These are the rules each mode enforces.

- **Simple** needs exactly one result set.
- **Routed** needs at least one result set, a roll formula, outcome tiers, and every success tier mapped to an existing result set.
  A failure tier may stay **Unrouted**.
- **Progressive** needs exactly one result set with ordered results, a roll formula, and a difficulty of 1 or more on every result component.

See [Salvage]({% link components/salvage.md %}).

---

## Components and imports

### Dropping an Item Onto Component Rules Does Not Add a Component

**Symptom:** You drag something onto **Component Rules** and nothing is added, with or without a warning.

**Cause and fix:** Match the message.

- **"Only Item documents can be added as crafting components."** Fabricate accepts only Items.
  Actors, journal entries, scenes and other documents are refused, so drag an Item from the Items sidebar or a compendium.
- **"Folder ... contains no Item documents."** The folder holds only other kinds of document.
- **"Select a crafting system first before dropping items."** Select a crafting system, then drop again.
- **"Drop an Item document from sidebar or compendium."** Fabricate could not read what you dragged.
  Drag the Item again from the Items sidebar or an open compendium.
- **"Fabricate could not finish importing that drop, so some items may not have been added."** Drop the pack or folder again.
  Items already imported are updated rather than duplicated.

With no message at all, check that you dropped on the drop zone at the top or on the components list.
The toolbar above the list and the page controls below it do not take drops.
A compendium pack header only imports from an Items compendium.

See [Adding Components]({% link components/index.md %}#adding-components).

### A Category Is Not Offered on a Recipe or Component

**Symptom:** A category you added does not appear in a recipe or component editor, in bulk edit, or in the import folder mapping.

**Cause and fix:** Fabricate offers a category only when it and its parent are switched on.
Open **Tags & Categories**, select the category, and check its box.
A row that reads **Off with** a parent is held off by that parent, so switch the parent on.
A recipe or component that already has the category keeps it and shows it as **Switched off** or **Not offered while** the parent **is off**.

See [Switch a category off]({% link tags-categories.md %}#switch-a-category-off).

### Every Item I Import Updates the Same Component

**Symptom:** You import several different items, such as spell scrolls of the same level, and each one updates the component the first one created.
You end up with one component carrying the last item's name and image and matching all of them.

**Cause:** Those items were built from one compendium entry and then changed into something else.
An import used to treat them all as copies of that entry.
Fabricate now tells a copy from something built from it by name, so a differently named item gets its own component.
A component that already absorbed several items stays merged until you un-merge it.

**Fix for a merged component:** Work as the GM.

1. Check what uses the merged component, because removing it rewrites the recipes that name it.
2. Open the **Component catalogue** in the **World** section of the navigation rail and open the merged component's entry.
   On its **Systems using this component** card, choose **Remove from this system** for every crafting system that holds it.
3. Choose **Delete entry** on the same screen and confirm.
   Removing a component from a system does not delete its entry, and the entry can be deleted only once no system holds the component.
   If you leave it, one of the items you import adopts it and the rest are left without an entry.
4. Import the items again by dropping them or using the bulk import.
   Each one now registers its own component.
5. Add the new components to the recipes that used the merged one.

{: .note }
> **Repair Item Data does not un-merge a component.**
> A merged component keeps matching every item it absorbed until you delete it and import the items again.

**Things to know:**

- A renamed copy of a compendium entry is registered as its own component and does not claim the entry.
  An item a player drags straight from the compendium does not match it, so hand out copies of the item you registered.
- Items that share a compendium entry which can no longer be found, because its pack is missing or disabled or the entry was deleted, are registered separately.
  The split is permanent, so restoring the entry later does not rejoin them.
  To undo an unwanted split, delete the extra component and restore the entry.
  Then drop the item onto the **Source identity** card of the original component's entry in the **Component catalogue** to link it.

See [Adding Components]({% link components/index.md %}#adding-components).

### An Imported Component Has No Catalogue Entry

**Symptom:** A component you imported does not appear in the **Component catalogue**.
<!-- markdownlint-disable-next-line markdownlint-sentences-per-line -->
Its rules editor may say its name, image and description are the system's own, and you may have seen "The items were imported, but the world Component catalogue could not be updated. Import them again to add them to it."

**Cause:** An import registers a world component alongside the component it adds.
A component imported before that existed has none, and so does one whose import could not write the catalogue.

**Fix:** As the GM, import the items again, by dropping them, importing the folder or pack, or using **Import Items into Crafting System** on the compendium.
Each component without an entry gets one, and keeps all of its own values.
If it still has none, another crafting system probably imported the item first, and its world component cannot be adopted.
See [Importing again and its limit]({% link components/index.md %}#importing-again-and-its-limit) for the recovery order.

### Repairing Item Data

**Repair Item Data** lines up the items behind your components and recipe items, so copies in players' inventories match reliably.
Run it as a GM from Foundry's **Game Settings**, **Configure Settings**, **Fabricate** module settings.
Choose **Repair Item Data**, read the warning, and choose **Repair**.

It does two jobs.

- **Item identity.** It scans your world items, unlocked compendiums and actor inventories and tags each component, recipe item and tool source with a durable identity link, so copies resolve to the right one.
  It clears misleading source information that a duplicate inherited, and it re-points an owned copy that a duplicate mislabelled, but only when the copy's name clearly identifies a single book or scroll.
  Locked compendiums are skipped here, because Fabricate cannot write to them.
- **Descriptions.** It rewrites the stored description of every component and recipe item from its source item, which also reaches locked compendiums.
  Content links read as the linked item's name, and embedded items or journal pages are expanded to plain text.
  Any description you edited by hand is replaced by the source item's text.
  A description is skipped, and never emptied, when its source item cannot be read or has no description.

When it finishes, Fabricate reports how many items were tagged, cleaned, unlinked and re-pointed, and how many descriptions were refreshed, already current or skipped.

**Run it when:**

- A description shows raw link text where an item's name should be, or Fabricate warns at startup that some do.
- A player's duplicated book or scroll shows the wrong title, or learned the wrong recipes when it was dropped on them.
- A duplicated component or tool is confused with the item it was copied from.
- You duplicated items to author new content in a world that predates durable item identity.
- A game system or module shipped revised content and you want linked components to pick it up.
  Descriptions are stored text, so run it again after renaming a referenced item or re-enabling a module that provided one.

**What it cannot fix:** A copy whose name matches more than one book or scroll is left as it is and counted separately.
Delete that copy and give the character a fresh one from the correct source item.

See [Duplicating a Book or Scroll]({% link crafting/books-scrolls.md %}#duplicating-a-book-or-scroll) and [Adding Components]({% link components/index.md %}#adding-components).

### A Published Crafting System Is Missing, Out of Date or Has Broken Item Links

**Symptom:** You enabled a module that ships Fabricate crafting systems, and a system is missing, still shows the old recipes, or its components have lost their items.

**Cause and fix:** Work down this list as the GM.

1. The **Install published crafting systems** window appears only for the active GM, and only when something needs action.
   If you chose **Not now**, it stays away until the module's version changes.
2. A module you disabled keeps its installed systems, but their item links do not resolve until you enable it again and the world reloads.
3. A world never installs from a module it published, and a module made for another game system is unavailable.
4. A system marked **already in this world** or **another system has this name, not installed** is left alone, except that Repair lets you tick an already-present one.
5. A system that did not update needs its export version raised in the module you were sent.
   Ask the publisher.

**Repair / reinstall publications** fixes the rest.
Open Foundry's **Game Settings**, **Configure Settings**, **Fabricate**, and next to **Repair Publications** choose **Repair / reinstall publications**.
It restores each module's compendiums to exactly the documents the module ships, then lists every system for you to reinstall.
Choose **Install** to reinstall them, or cancel to change nothing.
Reinstalling replaces the components, essences and tools the module installed, including your edits to them.
Fabricate says so when no enabled module ships a publication, and when you are not the active GM.

See [Publish as a Module]({% link crafting-systems/publish-as-module.md %}#repair-a-publication).

### An Item Stopped Contributing an Essence After Updating

**Symptom:** After a Fabricate update, one particular item no longer counts toward an essence requirement, while other copies of the same component still do.
You may have seen a standing notice that Fabricate merged sets of duplicate essences.

**Cause:** Fabricate keeps one shared record per essence and merged duplicates on load, rewriting every reference.
Ordinary components were rewritten with everything else.
The exception is an **individual item that carries its own essence values**, set on that item rather than on the component.
Fabricate could only rewrite those on items characters were carrying, so a world item, a compendium item or an unlinked token's item may still name a merged-away essence.
That value counts for nothing, so the item contributes less than before, or nothing.
It never resolves to a wrong essence.

**Fix:**

1. Fabricate has no screen for these per-item values.
   Whatever set them, whether a GM, a macro or another module, has to set them again, using the essence that survived the merge.
2. If the item lives in a locked compendium, unlock the compendium first so the update can save.
3. If the notice said the repair was incomplete, reload the world once the cause is fixed, and Fabricate runs the repair again by itself.
4. Finish or cancel in-progress crafting runs that the notice says Fabricate could not update.

See [Essences]({% link essences/index.md %}#what-the-world-shares-and-what-each-system-decides) and [Fail-safe data migrations]({% link technical/protecting-your-worlds.md %}#fail-safe-data-migrations).

---

## Characters and inventory

### A Character Is Missing From the Character Bar or Rosters

**Symptom:** A player's character does not appear in the character bar, the gathering stamina roster, the **Access** or **Knowledge** rosters, the party member picker, or a party's travel-actor picker.
The player owns the actor, and it is a normal player character in your game system.

**Cause:** Fabricate counts only certain actor types as player characters.
By default that is "Character".
Some game systems use another type for some player characters, such as a robot sheet.

**Fix:** As the GM, open Foundry's **Game Settings**, choose **Configure Settings**, and open the **Fabricate** module settings.
Find **Player Character Actor Types**, choose **Choose Actor Types**, tick the missing type, and choose **Save**.
The change reaches every connected player at once.

This setting only changes which actors those lists offer.
It does not change who may craft or gather, which always depends on who owns the actor.
The lists share the one setting, so adding a type for a vehicle or caravan travel actor also makes that type eligible as a party member.
To avoid that, drag the actor onto the travel-actor panel instead, because a drop assigns any actor.

See [Actor Selection Bar]({% link player-app/gathering.md %}#actor-selection-bar).

### A Player Owns the Item but Fabricate Does Not Recognise It

**Symptom:** A recipe shows **Missing materials**, or its recipe item does not count, although the character owns the item.

**Cause:** Fabricate matches an owned item by the item it was copied from.
A copy that was duplicated from another item, or an old copy with no recorded origin, may not match.

**Fix:**

1. As the GM, open the recipe item's page in **Books & Scrolls**, or the component's entry, and note which item it links to.
2. Delete the owned copy and give the character a fresh one dragged directly from that item or its compendium.
3. If many copies are affected, run **Repair Item Data**.
   See [Repairing Item Data](#repairing-item-data).

See [How Matching Works]({% link crafting/books-scrolls.md %}#how-matching-works) and [Linking Recipes to a Book]({% link crafting/books-scrolls.md %}#linking-recipes-to-a-book).

### Crafting, Salvage, or Alchemy Deletes a Whole Stack Instead of Reducing It

**Symptom:** A craft, salvage or alchemy attempt consumes a whole stack at once.
Using one unit from a stack of twenty destroys all twenty.

**Cause:** Fabricate reads and writes a stack's size through one game-system-specific field, the **Item Stack Quantity Field** setting.
Fabricate ships a working default for most game systems.
If the field points at something other than the number of units, Fabricate treats every stack as one unit and deletes the item as soon as any amount is used.

**Fix:** As the GM, open Foundry's **Game Settings**, **Configure Settings**, and the **Fabricate** module settings.

1. Find **Item Stack Quantity Field**.
   Its hint names the field your game system is expected to use.
2. Make the value match, unless you know your system stores counts elsewhere.
   It must point at the number of units itself, not at a section or category the number lives in.
   That mistake is the most common cause of this symptom.
3. Fabricate may also post a standing warning saying how many of your world's items have a usable number at the configured field, and that crafting, salvage and alchemy will delete whole stacks until it is corrected.
   Follow it to the setting and correct it there.
   The check only looks at your world's **Items** directory, so a world that keeps its items in compendiums and on character sheets is never warned.
   No warning does not mean the field is right.

### Consuming an Item Is Refused, but the Item Disappears Anyway

**Symptom:** A salvage, craft or alchemy attempt that uses up a whole stack fails with a message like this, naming the item:

<!-- markdownlint-disable-next-line markdownlint-sentences-per-line -->
> Could not consume "Test Ammo": the write left the item unchanged (a module veto, permissions, or a stack-quantity path the item's schema discards). Nothing was changed.

A moment later the item disappears from the actor anyway, and nothing is granted for it.
Using up only part of a stack is not affected.

**Cause:** Another module vetoed the item's deletion, then deleted it itself a moment later.
Fabricate was told the deletion was refused, so it stopped without granting anything.
The Foundry Graph module is a known example when a GM performs the attempt.

**Fix:**

1. Disable the module that vetoes deletions, such as Foundry Graph, while you craft or salvage in Fabricate, or remove it from the world.
2. If an attempt already removed an item without granting its results, grant the results by hand.
   Nothing is left in progress, and the next attempt runs normally.
3. If the message appears with no such module, check the other two causes it names.
   See [Crafting, Salvage, or Alchemy Deletes a Whole Stack Instead of Reducing It](#crafting-salvage-or-alchemy-deletes-a-whole-stack-instead-of-reducing-it) for the stack-quantity path.
   The character's ownership permission on the item is the other.

---

## Gathering

### A Gathering Attempt Says the Task Needs GM Configuration

**Symptom:** Starting an Attempt shows "Can't attempt" followed by "This gathering task needs GM configuration before it can be used."
Nothing is spent, no run starts, and it is refused every time.

**Cause:** The task fails one of Fabricate's checks.
Typical causes are a **Routed by check** system with no gathering check roll formula, a **Routed by check** success outcome assigned to no result set, any **Routed by check** outcome assigned to several, a task in a d100 roll system with no drop rules, a **Progressive** award step whose component has no DC of 1 or more, a currency result that can't be paid, and a character modifier the task uses that is missing from the character modifier library.

**Fix:**

1. As the GM, repeat the Attempt and read the **To fix:** part of the notice.
   It names up to two problems, then "(+1 more)" or similar for the rest.
   A player's notice shows no detail, so players should ask their GM.
2. Open the task in the Gathering Task editor and use its **Validation** tab to find the blocking rows.
3. For a missing roll formula, add the gathering check under **Checks** > **Gathering**.
   A **d100 roll** system cannot author the roll there, so switch the system to **Routed by check** under **Gathering** > **Settings**, or give it the mode your tasks were made for.
4. Attempt again.

See [The Validation tab]({% link gathering/tasks.md %}#the-validation-tab) and [Gathering Checks]({% link checks/gathering.md %}).

### Environments Will Not Save After a Realm Was Deleted

**Symptom:** Saving a gathering environment fails with an error saying it references an unknown realm.

**Cause:** An older Fabricate left a deleted realm on every environment that listed it, and one unknown realm makes every environment save fail.

**Fix:** Update Fabricate to the latest version, then as the GM save any environment.
That save removes the missing realm from every environment that carries it.
An environment left with no realm is no longer restricted to a realm, and it is not disabled or deleted.
A party whose current-realm override named the deleted realm still shows **Unknown realm**, so clear that override on the party card.

See [Realms]({% link world/travel/realms.md %}).

---

## The Journal and the Fabricate window

### A Craft, Brew or Attempt Is Refused Until a GM Releases a Claim

**Symptom:** Starting a Craft, a Brew or a gathering Attempt shows this notice and nothing else happens:

<!-- markdownlint-disable-next-line markdownlint-sentences-per-line -->
> An interrupted Journal operation left the execution claim in place. A GM must release it before Fabricate can do this.

Nothing is spent, and every Craft, Brew and Attempt in the world is refused the same way.

**Cause:** An earlier Journal operation was interrupted, and its execution claim stayed in place.
Fabricate cannot tell whether that operation changed anything, so it keeps the claim until the active GM records what they found.

**Fix:** The active GM acts.

1. Start any Craft, Brew or Attempt from the **Crafting**, **Alchemy** or **Gathering** tab.
   A player asks their GM to do this.
2. While the claim is recent, the notice asks you to wait and no prompt opens.
   Once it is older than a minute, the next refused start opens **Release the retained execution claim**.
3. Check the affected actors' items and currency, then choose **I checked it — release** or **Abandon it — release**.
   Both release the claim and do nothing to the interrupted operation, and they differ only in what is recorded.
   **Not yet** closes the prompt and records nothing.
4. Start the Craft, Brew or Attempt again, because releasing does not repeat the refused one.
5. A GM who is not the active GM sees a notice that the active GM must process the change, so ask the active GM.

See [GM authority and recovery]({% link player-app/journal.md %}#gm-authority-and-recovery).

### The GM Did Not Answer in Time

<!-- markdownlint-disable-next-line markdownlint-sentences-per-line -->
**Symptom:** A Journal change shows "The GM did not answer in time. Refresh the Journal to see whether the change was applied before trying again."

**Cause:** A run change is carried out by the active GM.
The warning appears only when the GM has gone silent or a maximum wait has passed.

**Fix:** Refresh the Journal and check whether the change was applied before you try again.
If the GM finishes it afterwards, a notice tells you, and its roll is posted once.
If no GM is online, ask one to join.

See [Waiting for the GM]({% link player-app/journal.md %}#waiting-for-the-gm).

### Fabricate Asks You to Reload Your Browser

**Symptom:** A notification says Fabricate is installed at one version while your browser is running another.
Or choosing **Manage Crafting Systems** shows a notification that this browser is running an earlier version, and the window does not open.

**Cause:** Your browser kept an out-of-date copy of Fabricate from before the module was last updated on the server.

**Fix:**

1. Reload your browser.
2. If the notification comes back, reload again while bypassing the cache, with **Ctrl+Shift+R** on Windows and Linux or **Cmd+Shift+R** on macOS.
3. Choose **Manage Crafting Systems** again.

### A Tab Added by Another Module Will Not Display

**Symptom:** The Fabricate window shows a tab that another module added, and choosing it shows **This section could not be displayed**.

**Cause:** Another module can add tabs to the Fabricate window and draws everything inside them.
When that module fails, Fabricate shows the message in place of its content.
The message names the module's section.

**Fix:**

1. Close the Fabricate window, open it again, and choose the tab again.
   This is enough when the failure was a one-off.
2. If it keeps happening, report it to the author of the module that added the tab, quoting the section name in the message.
   Fabricate's own tabs keep working.

---

## Before you file an issue

If the entries above do not solve it, check these first.

1. The Fabricate module is enabled in the world, under **Setup** > **Add-on Modules**.
2. **System Overview** > **Validation** shows no blocking issues for the system.
3. The recipe's **Validation** tab shows no issues, and its components' catalogue entries show none on their **Validation** tab.
4. The right character is selected in the character bar, and every actor that should supply ingredients is selected as a source.
5. Reloading the browser and reopening the Fabricate window did not help.
