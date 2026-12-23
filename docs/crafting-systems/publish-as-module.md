---
layout: default
title: Publish as a Module
nav_order: 4
parent: Crafting Systems
---

# Publish as a Module

Publish one or more crafting systems as a Foundry module, so other GMs can install them in their own worlds.
Fabricate builds the module in your browser as a ZIP file.
It needs no server tools and no command line.

{: .gm }
> Only GMs can publish a module or install one.

A published module installs only in worlds of the same game system as the world you publish from.
The **Game system** line at the top of the publish window names it.

To back up a system, or to copy one into a world you run yourself, use [Import & Export]({% link crafting-systems/import-export.md %}) instead.

## Publish systems as a module

1. In the **Crafting Systems** window, choose **Export**, then **Publish as module**.
   The menu item is unavailable until the world has a crafting system.
2. Under **Crafting systems**, tick the systems to include.
   Each system ships in its own compendium, and an item that more than one selected system uses goes into a shared **Shared items** compendium.
3. Check each system's **Export version** (see [Export versions](#export-versions)).
4. Fill in **Module details** (see [Module details](#module-details)).
5. Read the summary (see [Warnings and problems](#warnings-and-problems)).
6. Choose **Download**.

The window opens with the systems from your most recent publication ticked, or every system when you have not published before.
A long list of systems is split into pages, and ticks stay set when you change page.
**Download** is unavailable, and says why, while Fabricate is still checking references, while no system is ticked, while a problem is listed and while a field is marked invalid.

Beside **Download**, the window names the file it will save, or the reason it cannot.

When the build finishes, your browser downloads a file named `<module id>-<module version>.zip`.
The window closes and a message names the file.
If the build fails, a message says so, your edits stay in the window and nothing is recorded, so you can try again.

### Export versions

An export version is a number in the form MAJOR.MINOR.PATCH, such as 1.2.0, that you give each system you publish.
It is the system's own version, separate from the module version.
Worlds use it to decide whether a system needs updating, so raise it whenever you want installed worlds to receive a change.

The version field of each ticked row starts at a suggested version.
Under it, the row shows the reason for the suggestion and the version the system was last published at.

| Reason | Suggested version |
|:-------|:------------------|
| **New system** | The version already on the system, or 1.0.0. |
| **Content changed** | One patch above the greater of the system's version and the one last published. |
| **Unchanged** | The system's current version. |

Leave a row alone to take the suggestion, or type your own.
If you type a different version, the row offers a button that puts the suggestion back.
You can edit the version only on ticked rows.
A system needs a valid export version before the module can be built.

### Module details

The fields are filled in for you.

| Field | What it holds |
|:------|:--------------|
| **Module id** | The module's permanent name in Foundry, in letters, numbers, hyphens and underscores. |
| **Title** | What players see in the module list. |
| **Module version** | In the form MAJOR.MINOR.PATCH; Foundry shows it, and it brings the install prompt back (see [Not now](#what-not-now-does)). |
| **Authors** | Names separated by commas. |
| **Project URL** | Optional: an http or https address where people can find or download the module, such as a GitHub or GitLab project, entered after you tick **Add a project URL**. |
| **Description** | Free text. |

When you have published before, the fields start as your most recent publication's, with the module version one patch higher.
Otherwise the id and title come from the world's title and the version is 1.0.0.
Typing the id of an earlier publication fills the other fields from that one.

Keep the same module id for every version of a module.
A different id is a different module.
It cannot be `fabricate`, `world`, `core`, the game system's id, or the id of any module installed in this world.
The one exception is an earlier publication of your own.

### Warnings and problems

The summary counts what the module will carry.

- **Packaged items** are Items from your world or its compendiums, which the module ships in its own compendiums.
- **External references** point at Items in a module or game system that players are expected to have.
  The module lists those modules as required.
- **World-only references** point at things the module cannot ship, such as macros, scenes and actors.
  Fabricate keeps the reference and warns you, but it will not resolve in another world.
- **Unresolved references** point at nothing, and each one is a problem.

A problem blocks **Download**.
The window then shows **Download is blocked** with a count, and **Show problems** takes you to the **References** table.
That table lists problems first, then warnings, one row per reference, with a button that copies the reference.
The usual problems are an item that was deleted, an item in a module that is not installed or not enabled, and an export version typed in the wrong form.
Fix the reference in the system, or enable the module, and the summary updates.
If it reports that references could not be checked, choose **Check again**.

A warning never blocks.
**Version not raised** tells you the content changed but the export version did not rise, so worlds that installed that version will not update.
The other warnings name links Fabricate had to drop or could not follow, and images not shared with the module.
An **Image not shared with the module** warning means the module does not carry that file.
Recipients need the file at the same path.
Foundry core icons, the game system's images, the images of a module you require and web addresses starting `http://` or `https://` are always available, so they draw no warning.
Staying online at a web address is up to whoever hosts it.
Only Item documents are packaged, so nothing else a system points at travels with it.

Item art, descriptions and game-system text may belong to others.
The window reminds you to publish only content you have the right to distribute, and Fabricate does not check that for you.

### What Fabricate records

After the download succeeds, Fabricate records the publication in this world: the module details, the systems, each system's export version and the items it packaged.
It saves each changed export version on its system too.
The next time you open the window, this record fills in the fields and the suggestions.
It also keeps links working in installed worlds when you later move an item from one compendium to another, for example when a second system starts to share it.

Republishing the same systems under the same module id gives every item the same identity, even after you swap the item behind a component.
That is why installed worlds can keep their links.

If the record could not be saved, a message says **Downloaded, but the publication was not recorded**.
The file is saved, so publish again before your next version, to keep this one's history.
If only some export versions could not be saved, set those versions again before you next publish.

## Share the module

The ZIP is an ordinary Foundry module folder, named after the module id.
Fabricate does not host the module, and the module has no install link, so share the file itself.

To install it, a GM unzips it into the `modules` folder of their Foundry data folder (a hosting service's file manager does the same job), so that a folder named after the module id sits there.
They restart Foundry so it reads the module, then enable the module in their world.
To update, they unzip the new version over the old one, or replace the folder, and restart Foundry.

## Install a published module

You are the GM of a world of the game system the module was published for, and Fabricate is enabled.

1. Enable the module in **Manage Modules**, and accept any module Foundry says it also needs.
2. Reload the world.
3. When the **Install published crafting systems** window opens, read the list.
   Each system shows its name and a status.
   The browser console lists each system's id, for GMs who script against the Fabricate API.
4. Choose **Install**.

Fabricate then imports each system marked for it, and a message counts what was installed, what failed and what was blocked.
The installed systems appear in the **Crafting Systems** window, and their items link to the module's compendiums.
The module's compendiums sit in the **Fabricate Crafting Components** folder of the **Compendium Packs** sidebar, which holds the compendiums of every published module.

Only the active GM's client installs, so a world with no GM logged in installs nothing until one joins.
The window opens only when something needs action.
A reload with every system up to date opens nothing and changes nothing.

| Status | What it means |
|:-------|:--------------|
| **new** | The world does not have the system. **Install** adds it. |
| **update** | The module carries a higher export version than this world installed, or the last install of it failed. **Install** replaces the system. |
| **up to date** | This world already has the version the module carries, so nothing happens. |
| **deleted here, reinstall** | You installed it before and later deleted it. **Install** adds it again. |
| **already in this world** | A system with that id exists that did not come from this module, so nothing happens. |
| **another system has this name, not installed** | A system with the same name but another id exists, and Fabricate never overwrites it. |

A system counts as installed only when its import finishes without a recipe error and with every item link into the module resolved.
Otherwise the message counts it as failed, and the next load offers it again.

You can edit an installed system like any other.
The next update of a system replaces the components, essences and tools the module installed for it, including your edits to them.

### What "Not now" does

**Not now**, or closing the window, installs nothing and records that you declined the module's current version.
The window stays away on every reload until the module's version changes, and then it appears again if anything needs action.
Until then, install through [Repair](#repair-a-publication).

## Update an installed module

1. In the publish window, raise the export version of each system you changed.
   Fabricate suggests the new number when it sees the content change.
2. Raise the module version, which Fabricate pre-fills one patch higher, and choose **Download**.
3. Send the new ZIP, and have each GM replace the module and restart Foundry (see [Share the module](#share-the-module)).
4. On the next load, the GM's window lists each system whose export version rose as **update** and the rest as **up to date**.
   Only the systems that rose are imported.

{: .warning }
> An update overwrites the system in the installed world.
> It replaces every component, essence and tool the module installed, including any change the GM made to them, and it replaces the system's settings and recipes with the published ones.
> Export the system first if the GM might want those changes back.

Some things do not reach an installed world:

- A system whose export version you did not raise.
  The module's compendiums still update with the module, so a change to an Item itself reaches the world, but the system's own data waits for the raised version.
- A component, essence or tool the world already had before the module installed it.
  It keeps the world's values and only gains the module's source links.
- Currency, realms, character prerequisites and modifiers.
  Existing entries win, as they do on [import]({% link crafting-systems/import-export.md %}#what-happens-to-world-level-data).
- Anything you deleted from the system.
  Components, essences and tools you stop shipping stay in the installed world.
  Recipes you stop shipping are removed, by the rules in [Reinstalling an updated export]({% link crafting-systems/import-export.md %}#reinstalling-an-updated-export).
- Documents other than Items, such as macros and scenes, which are never packaged.

The export version shown on an installed system is only informational.
Fabricate decides whether to update from what it recorded when it installed the system.

## Limits

- **A disabled module.** An installed system keeps links to the module's compendiums.
  While the module is disabled those links do not resolve, so components lose their items until you enable the module again and the world reloads.
  Fabricate does not remove installed systems when you disable or uninstall a module.
- **Another game system.** Foundry lists the module as unavailable in a world of a different game system, so Fabricate says nothing about it.
- **The publishing world.** A world that published a module never installs from it.
  Enabling it there does nothing, so test an install in a different world.

## Repair a publication

Use Repair when a module's compendium was damaged, you unzipped a new version over an old one, you chose **Not now** and want the systems after all, or an installed system is missing or wrong.
In any world except the one that published the module, Fabricate also restores the module's compendiums to exactly what it ships on every load, so a damaged compendium usually fixes itself.

1. In Foundry's **Game Settings**, choose **Configure Settings** and open the **Fabricate** module settings.
2. Next to **Repair Publications**, choose **Repair / reinstall publications**.
3. Read the **Install published crafting systems** window, which lists every system of each enabled module.
4. Choose **Install**.

Repair restores each module's compendiums, then offers every system you installed from it as **update**, and one you deleted as **new**.
It ignores **Not now**, and cancelling records nothing.
A system marked **already in this world** has an unticked box.
Tick it to replace that system with the published one, which leaves the components, essences and tools the module did not install with the world's values.
Systems blocked by a name collision are listed and never imported.

Repair overwrites like an update does, including the GM's changes to the module's components, essences and tools.
Only the active GM can run it.
It says so when no enabled module ships a publication, and it names a module published from this world as having nothing to repair.
