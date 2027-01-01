---
layout: default
title: Import & Export
nav_order: 3
parent: Crafting Systems
---

# Import & Export

Export a crafting system to a file to back it up or to move it to another world, then import that file where you want it.
An export carries everything you authored for the system, so the copy needs no rebuilding.
To hand systems to other GMs as an installable Foundry module, see [Publish as a Module]({% link crafting-systems/publish-as-module.md %}).

{: .gm }
> Only GMs can export or import a crafting system.

## Export a system

1. Open the **Crafting Systems** window.
2. Open the actions menu on the system's row and choose **Export system**.
   Selecting the system and choosing **Export**, then **Export JSON**, in the window header does the same.

Your browser downloads a file named `fabricate-<system name>-<date>.json`, and a message names the system and its recipe count.
There is nothing to choose, and the export does not change the system.
The file keeps the system's picture, and so do importing as a new copy and publishing as a module.

## Import a system

1. In the **Crafting Systems** window, choose **Import**.
2. In **Import Crafting System**, choose the file.
3. Under **Conflict handling**, choose what to do when the world already has the system (see [Choose an import mode](#choose-an-import-mode)).
4. Choose **Import**.

A progress bar follows a long import.
When it finishes, a message counts the imported, skipped and failed recipes.
The message does not say which recipes failed.
Then the **Import report** opens (see [How unresolved references are handled](#how-unresolved-references-are-handled)).
If the file cannot be read or has no system name, Fabricate refuses it with an error message and changes nothing.
An export from an older version of Fabricate still imports.
An export from a newer version is refused when it holds Iterative settings this version cannot read, and the message says the settings were made by a newer version of Fabricate.

## Choose an import mode

Fabricate treats a system as already existing when one in the world has the same identifier or the same name.
The mode decides what happens then.

| Mode | When the system already exists |
|:-----|:-------------------------------|
| **Skip if system already exists** | Nothing is imported or changed, and a message says the system was skipped, with no report. |
| **Overwrite existing system and recipes** | The existing system takes the file's version, and keeps its own picture when the file has none. |
| **Import as new copy** | The file is imported as a separate system. |

When the world does not have the system yet, every mode creates it.

### Overwrite

Overwrite replaces the system's settings and every recipe the file holds, and it replaces only that system's gathering environments.
It discards any edit you made to those records since the export, and it cannot be undone, so export the current system first if you might want it back.
Overwrite does not roll back [world-level data](#what-happens-to-world-level-data), which is merged and never replaced.

Overwrite is refused, and changes no system or recipe, when it would move a system into or out of Iterative mode while a character has a crafting run in progress in that system.
Finish or cancel the run, then import again.

Overwrite also removes recipes that an earlier export brought in and the newer one no longer holds.
See [Reinstalling an updated export](#reinstalling-an-updated-export).

### Import as new copy

Fabricate adds **(Copy)** to the system's name and gives the system, its recipes and its gathering environments new identifiers.
Recipe books in the copy list the copy's recipes.
Realms, coins, prerequisites, modifiers, essences and Tools are world-level, so the copy shares them with the original and does not duplicate them.
A component or Tool whose source item matches one already in your world catalogue reuses that catalogue entry instead of adding a second.

A second **Import as new copy** of the same file is skipped, because the first copy already has the name with (Copy) added.
A message says the system already exists.
Rename or delete the first copy before you import another.

### Recipes in an Iterative system

A recipe whose Iterative setup is unfinished cannot be enabled.
When you import one into an Iterative system, Fabricate stores it disabled, whatever its enabled switch said in the file.
That holds when the import creates the recipe and when it overwrites one.
Finish the recipe's setup, then enable it.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#checking-a-recipe).
A recipe refused for any other reason is not imported and counts as failed.

## What an export carries

An export carries the system as you authored it:

- The system's settings, components, essences, Tools, recipe books, recipes, gathering environments and gathering setup, with everything you authored on them.
- The world-level data the system relies on: the currency, the realm library, the character prerequisites and modifiers, and the catalogue entries for the components, essences and Tools the system holds.

An export leaves behind what happens in play and in the world around the system:

- The current weather and time of day, and the resource-node stock and respawn timers of each environment.
- Gathering parties, characters' stamina, blind-task discoveries and gathering history.
- Runs in progress, characters' Iterative sessions, and any actor, token or scene state.
- The order each player chose for progressive result stages.
  **Allow player result re-ordering** is an authored setting, so it is exported.
- The world's tool breakage rule, which the destination keeps as it is.

## What happens to world-level data

Currency, realms, character prerequisites, modifiers and catalogue entries belong to the world, not to one system.
An import merges them and never overwrites what the destination already has, in every mode.
An entry that is already there keeps the destination's version, and an import never reorders or removes the destination's entries, so importing the same file twice is safe.

| Carried data | Into a world that already has some | Into a world with none |
|:-------------|:------------------------------------|:-----------------------|
| Currency (see [Currency]({% link world/rules/currency.md %})) | Adds coins it does not have, and keeps your spend strategy, provider and macros. | Adopts the coins, spend strategy, provider and macros. |
| Realms (see [Realms & travel]({% link world/travel/index.md %})) | Adds realms it does not have, and your realms keep their scene links, reveal mode and modifier visibility. | Adopts the realms, reveal mode and modifier visibility. |
| Character prerequisites and modifiers (see [Character Prerequisites]({% link world/rules/character-prerequisites.md %}) and [Modifiers]({% link world/rules/modifiers.md %})) | Adds entries it does not have. | Adopts them all. |

Prerequisites and modifiers merge separately, so a world with prerequisites but no modifiers still receives every imported modifier.
Catalogue entries for components, essences and Tools merge the same way, and an entry with the same identifier keeps the destination's version.

### Essences and Tools

An import adds each essence and Tool to the world catalogue, as saving a system does.
An incoming essence uses the catalogue entry with the same identifier, or becomes a new entry.
An incoming Tool uses the world Tool with the same identifier when both come from the same source item or neither has one.
Otherwise it becomes a new entry, unless another world Tool already claims its identifier or source item.
A row that cannot be linked, because the same identifier or source already describes something else, is imported and works in that system only.
Fabricate warns you, naming up to five such rows per system, and does not repeat the warning in the same session.
See [Essences]({% link essences/index.md %}) and [Tools]({% link tools.md %}).

## How unresolved references are handled

Some references in an export point at documents that may not exist in the destination world, such as a component's source item, a scene, a macro or an item that a gathering drop grants.
Import never creates those documents.
It keeps each reference exactly as authored and reports the ones it could not resolve.

The **Import report** opens after the import, with a headline that says how many references need attention.
Each group in the report holds rows that name the owner, for example **Component: Iron Ore**, and the reference as it was exported.
A line at the bottom says how many references Fabricate resolved automatically, either because the document exists in your world or because it found the same item by name in the same compendium.
When nothing needs attention, the report says so.
The report opens only if the Crafting Systems window is still open when the import finishes.

To fix a reported reference, open the owner the row names and point it at a document that exists in this world.
For a component source item, use **Drop an item to replace the source** on the component's catalogue entry.

| Group in the report | What it means |
|:--------------------|:--------------|
| **Component source items** | The component's item is not in this world. |
| **Scene gates** and **Scene regions** | An environment or a realm names a scene or a scene region this world lacks. |
| **Macros** | A recipe, task, event, essence or other item names a macro this world lacks. |
| **Drop-row items** | A gathering drop grants an item this world lacks. |
| **Component links**, **Task links**, **Event links**, **Recipe item links**, **Taught recipe links** and **Currency reward units** | A link inside the file points at something the file does not hold, and Fabricate keeps the link as it was. |
| **World entity identity collisions** | An incoming component, essence or Tool has the same identifier as a different item already in your catalogue, so the imported system uses your existing entry. |
| **Missing world entities** | The file names a catalogue component, essence or Tool that it does not carry and your world does not have. |
| **Declined world defaults** | A catalogue default would not be valid in your world and was left out, and each imported system keeps its own values. |
| **Dropped world tool breakage authority** | The file held a world tool breakage rule, and Fabricate kept yours. |
| **Refused equivalent essence merge** | The file holds essences that look like duplicates of each other, and Fabricate left them as they were. |
| **Gathering tasks switched off** | An older file's gathering task does not fit its system's one gathering mode, so it came in switched off with everything kept, and you open it to see why and switch it back on. |

A file from before each system had one gathering mode is converted as it comes in, the way an upgraded world is.
A task that now rolls a d100 for the same items is listed under **Changed on import** as **Gathering tasks now using the d100 roll**, and does not count as needing attention.
See [What happens to an existing world]({% link gathering/settings.md %}#what-happens-to-an-existing-world).

In an Iterative recipe, each [Result Macro]({% link crafting/recipes/iterative.md %}#result-macros) link is a row under **Macros**.

## Reinstalling an updated export

Overwriting an existing system with a newer export of the same system removes the recipes that the earlier export brought in and the newer one no longer includes.
Removing a recipe also removes characters' crafting history and learned-recipe records for it.
Fabricate removes only recipes it imported from that system's earlier export.
It keeps recipes you authored yourself and recipes it has no record of importing from that system's export, so a recipe you create survives every reinstall.
It also keeps a recipe that a character's run in progress still uses, so deleting a recipe from under a craft never loses the player's work.
Once no run uses the recipe, a later reinstall removes it.

If you edited a recipe that an earlier export brought in, it still counts as that export's recipe and is removed when a newer export drops it.
To keep a customisation through an update, author a fresh recipe of your own instead of editing the imported recipe.

The import report does not list the recipes a reinstall removed.

## If an import fails with an identifier error

A system identifier may contain only letters, digits, hyphens and underscores.
Fabricate generates valid identifiers, so a file you exported imports cleanly.
If you hand-edited a file and gave a system an identifier with a dot or a space, **Skip if system already exists** and **Overwrite existing system and recipes** fail with an error that names it.
Fix the identifier in the file, or choose **Import as new copy**, which assigns a fresh one.
