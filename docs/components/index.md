---
layout: default
title: Components
nav_order: 6
has_children: true
---

# Components

{: .gm }
> Only a GM can add components and change what they do.

A component stands for a kind of item that recipes use, such as Dragon Scale.
Recipes name the component, not an item, so you can swap which item backs a component, or reorganise your compendiums, without breaking a recipe.
To use a component, add it to a crafting system, give it a category, tags or essence values, and name it in a recipe.

## What the world shares and what each system decides

Every component has one record in the world, in the **Component catalogue**.
It holds the component's name, image and description, which always come from its linked item, plus an optional world category, world tags and world essence values.
When the linked item's name, image or description changes in Foundry, the component refreshes to match while a GM is connected.

Each crafting system that holds the component keeps its own rules for it, on its **Component Rules** screen.
Those rules cover its category, tags, essences, salvage setup, difficulty and complications.
A system follows the world category and world essence values until you override them there.
World tags are recorded on the entry, but no crafting system applies them yet, so they change nothing about how a component matches.

## Adding components

Open the Crafting System Manager, select a crafting system, and choose **Component Rules** in its rail.
Drag an item from the Items sidebar or a compendium onto the drop zone at the top of the page, or anywhere on the list below it.
The item appears in the list as a component.
To import a whole pack and sort its folders into categories and tags as you go, drop the pack header onto the drop zone.
The Compendium Directory menu imports every item uncategorised.

Dragging in an item that is already a component of this system reuses that component and refreshes its stored name, image and link, so you never get a duplicate.
Dropping an Actor, a Journal Entry, or anything that is not an Item shows a warning and imports nothing.

### Drop a whole pack or folder

Drag a **compendium pack header** from the Compendium Directory, or a world **Item folder**, onto the drop zone to import every Item inside it.
A notification reports how many items were added, updated and skipped.
Items that were already components and are up to date are skipped.
A folder with no Items says so and imports nothing.

When the folder has subfolders, or the pack is organised in folders, **Categorize imported folders** opens first.
Give each folder a category and tags, or **Skip** it, then choose the import button.
**Match folder names to existing categories and tags** fills the choices from your Tags & Categories vocabulary.
It fills in only a category that can be chosen, so a switched-off category, or a child of one, is left for you to pick.
The category you pick is this system's own value for those components, and it is kept even when the world already has a different category for one of them.

### Import from the Compendium Directory

Right-click an Item compendium in Foundry's Compendium Directory, choose **Import Items into Crafting System**, pick the crafting system, and choose **Import**.
Only a GM sees this option, and only on compendiums that hold Items.
The picker always opens, even when only one crafting system exists, and Fabricate tells you to create a system first when none exists.
This route sets no categories or tags.

### Duplicated and renamed items

Duplicating an item gives you a separate item, and registering the copy gives you a separate component.
You can right-click an item in the Items sidebar, choose **Duplicate**, change the copy's name, art and setup, and import it without disturbing the original.
This holds even when the original came from a compendium.

An item built from a compendium entry and then renamed, such as a spell scroll made from a template scroll, is also its own component.
Fabricate treats a copy that keeps the entry's name as the same thing, and a renamed copy as different.
Hand players the item you registered, because an item dragged straight from the compendium does not match a renamed copy.
Items players already hold keep matching their component.

If a component already absorbed several items, it stays merged.
Delete it and import the items again, as described in [Every item I import updates the same component]({% link help/troubleshooting.md %}#every-item-i-import-updates-the-same-component).
See [Repairing Item Data]({% link help/troubleshooting.md %}#repairing-item-data) for copies players already hold.

If an item's recorded compendium source no longer exists, Fabricate links to the item you dropped instead, remembers the broken link, and warns you once.
Items that share a compendium entry which cannot be found are registered as separate components, and restoring the entry later does not rejoin them.
To undo the split, delete the extra component, restore the entry, and import the item again.
Or, once the extra is deleted, relink the original component by dropping the item onto the **Source identity** card of its catalogue entry.

### Imports also register world components

Every import also registers the component in the world Component catalogue, and the system you imported into holds it.
That covers a single drop, a pack or folder drop, and the Compendium Directory action.

- An item that is not linked to a world component gets a new one, with no world category and no world essence values, so the system uses its own until you set a world value.
- An item already linked to a world component, because you dropped it on the catalogue or another system imported it, is adopted by this system instead of duplicated.
- An item that belongs to an actor is imported but never becomes a world component.

If the world catalogue cannot be updated, the import still succeeds and one warning tells you to import the items again.

### Importing again and its limit

Importing again an item whose component has no world component gives it one, and changes nothing else.
That is how you repair components imported before world components existed, and it is the fix when [an imported component has no catalogue entry]({% link help/troubleshooting.md %}#an-imported-component-has-no-catalogue-entry).

There is one limit.
When another system imported the item first, the world component already exists under a different id, and this system's component is left without one.
An import never renumbers a component that recipes already reference.
To recover, work in this order.

1. Check what uses the other system's component for that item, because removing it rewrites the recipes that name it.
2. Remove that component from every crafting system that holds it, using the **Systems using this component** card on its catalogue entry.
3. Delete the world component's entry in the catalogue, which is only possible once no system holds it.
4. Import the item again.

When several systems hold the same item, import it again first in the systems that already hold it, so a new system does not create a world component the older ones cannot adopt.

## Adding a component that already exists in the world

Choose **Add from catalogue** in the header of **Component Rules** to give this system a component another system or the catalogue already has.
Search, tick as many components as you want, and choose **Create rules**.
The new rules follow the world category and world essence values until you override them, and nothing else is copied: no tags, no salvage setup and no difficulty.
A component that cannot be added, for example because this system already holds another component for the same item, stays ticked with a count of what failed, and the rest are added.

You can also switch the list from **In this system** to **All world components**.
Components this system has not adopted appear marked **Not in this system**, each with an **Add to this system** button.

## Setting what a component does in a system

Select a component in **Component Rules** and choose **Edit system rules**, or choose **Edit rules** on its row.
Change what you need and choose **Save rules**, which returns you to the component list.
Category, tags, essences, salvage and difficulty save together, and the **Starting counters** card saves at once.
Name, image and description are never typed here, because they come from the linked item.
The **Edit shared identity** link opens the component's catalogue entry, which also says how many other systems share it.

{% include screenshot.html case="manager-components-essence-chips" caption="A system's Component Rules, with each component's essences as chips." %}

{% include screenshot.html case="manager-component-edit-normal" caption="A component's rules in one crafting system." %}

### Category

Pick a **Category** to group the component in this system's list.
The list offers **General** and every category that is switched on, with a child indented under its parent, and a closed picker shows a child as **Parent › Child**.
The component keeps the child's own name.
A component whose category is switched off, or is not in this system's list, keeps showing it, marked **Switched off**, **Not offered while** its parent **is off**, or **Not in this system's list**.
When the catalogue entry has a world category, the first option is **Inherit from world**.
Choose it to follow the world value, or choose any other category to override it for this system alone.
When this system has switched the world category off, the offer says so.
Add the categories themselves in [Tags & Categories]({% link tags-categories.md %}).

### Tags

The **Tags** card lists this system's tags as pills.
Click a pill to apply or clear that tag on the component.
A tag must exist in the system's vocabulary before you can apply it, so add new ones in [Tags & Categories]({% link tags-categories.md %}).
Tags under **From the world** are shown for reference and are not applied, as described above.

### Essence contribution

Set how much of each of this system's essences the component carries.
When the world has set essence values for the component, **Essence values** reads **Inherited** and the steppers show them locked.
When the world has set none, there is no switch and the system supplies its own.
Turn on **Override the world default for this system** to give this system its own, which starts from the values you were looking at.
See [Essences]({% link essences/index.md %}#give-components-essence-values) for how essences count towards recipes.

### Salvage

Turn on salvage for the component and say what it yields when broken down.
See [Salvage]({% link components/salvage.md %}#component-salvage).

### Progressive difficulty

When the system resolves crafting, salvage or gathering progressively, **This component's Progressive DC** sets the difficulty it carries as a progressive result.
See [Setting Component Difficulty]({% link crafting/recipes/progressive.md %}#setting-component-difficulty).

### Starting counters

In an Iterative system, the **Starting counters** card holds the rules that raise or lower a recipe step's counters when the step uses this component.
Each rule sets a counter, **Add** or **Subtract**, an amount, **Once** or **Per unit**, and an optional **Up to** cap.
Changes on this card save at once, without **Save rules**.
A system with no counters offers **Open counters** instead.
See [Starting Counter Contributions]({% link crafting/recipes/iterative.md %}#starting-counter-contributions) for how the rules apply and how a recipe overrides them.

### Complications

Once an activity in the system resolves progressively, a **Complications** section lets you author what goes wrong when the component is produced by a progressive result.
See [Complications]({% link components/complications.md %}).

### Remove a component from a system

Open **More component actions** on the selected component.
**Delete component** is always there, and **Copy source UUID** and **Unlink component** appear only while the component is linked to an item.
**Delete component** removes the component from this system and rewrites every recipe in it that names the component.
Before you confirm, Fabricate counts the recipes it will rewrite and the enabled ones it will disable.
It also lists any crafting actions that use the component as a material, which will need another component, and workpieces in progress keep the materials they started with.
Deleting is permanent, and re-creating the component makes a new one.
A salvage result that names the deleted component is left in place, so check your other components' salvage results afterwards.
The catalogue entry stays, so the component can be added again.

## Finding and editing many components

**Component Rules** lists the system's components, grouped by category with **General** last, each parent followed by its children.
A child's group heading reads **Parent › Child**.
Search by name or tag, filter by **Category** or essence, and sort by name, category, essences, tags or salvage.
Choosing a parent in the **Category** filter also shows the components in its children.
Turn off **Group by category** for one flat list.

Tick rows, or use **Select all**, and the inspector becomes a bulk panel.
It can set one category on every selected component, from the categories that can be chosen, add or remove tags, and set essence values, and when the system resolves progressively it can also set one difficulty.
It cannot change salvage.
Nothing is written until you choose the button at the foot, which names what it will do.

Applying essence values writes the whole set shown to every selected component, so a row left at 0 removes that essence from them.
A component that was following the world values switches to its own values as part of the same change, and a **Will overwrite** warning counts how many selected components have values that will change.

The remove button at the foot of the panel removes the selected components from this system only.
It rewrites the recipes that name them and disables the enabled recipes it leaves without a usable ingredient set or result, and it shows both counts before you confirm.

## The world Component catalogue

Choose **Component catalogue** in the World section of the Crafting System Manager's rail.
No crafting system needs to be selected.
Use it to author the shared record once and see which systems use each component.

Search the list, filter it by source, essence, category or **Membership**, and sort it by name, system count or source type.
**Broken link** shows components whose linked world item no longer exists.
Each row shows how many recipes name the component and how many of your systems hold it, as a fraction such as **2/6 systems**.
Select a row to inspect it, and choose **Open catalogue entry** to edit it.

### Create a component without adding it to a system

Drag an item from the Items sidebar or a compendium onto the drop zone at the top of the list.
Fabricate creates a world component and opens its entry, or opens the existing entry when the item is already linked to one.
An item that belongs to an actor, such as one on a character sheet, cannot be dropped here, so drop it from the Items directory or a compendium instead.
This does not add the component to any crafting system, which you do from the entry or from **Add from catalogue**.

### Edit a catalogue entry

A component linked to an item shows its name and description read-only, because they refresh from the item.
Only a component with no linked item takes a typed **Name** and **Description**.
Edit what you can change, then choose **Save entry**.
Changing the source and adding or removing systems do not wait for it.
If part of the save fails, Fabricate says which part, and whatever was already written stays written.

- **Source identity.** Dropping an item onto the card, or choosing **Unlink**, takes effect at once in every crafting system, without **Save entry**.
Either one clears the aliases, so add them again afterwards.
Add an alias when the same component has been represented by more than one item, so copies players already hold keep matching it.
- **World classification.** Choose a **Category** from the world's vocabulary and click tag pills to apply them.
The note beneath says how many systems follow the world category and how many override it.
The reserved **General** category cannot be a world category.
World tags have no effect on matching yet.
**Edit world vocabulary** opens [Tags & Categories]({% link tags-categories.md %}), because a new category or tag has to exist there first.
- **Essence contribution.** Step up the world value for each essence.
Every system that follows the world values changes with it, and a system that overrides keeps its own.
- **Systems using this component.** Add the component to a system with **Add to system**, or open that system's rules with **View system rules**.
The exit icon removes it from a system, which rewrites the recipes in that system that name it.

The **Validation** tab flags a missing source item or an empty name as blocking.
A missing world category or tag only warns.

A rail on the right shows what a player sees: the component as an inventory tile, its tags and essences, the recipes that use it under **Used by**, and what makes it under **Produced by**.

### Edit many catalogue entries

Tick several rows to open the bulk panel.
You can add the selected components to systems or remove them from systems, set one world category, add or remove world tags, and set world essence values.
Systems that override a value keep their own.
The button at the foot names what it will write, and a change that is refused is reported without stopping the rest.

### Delete a component from the world

Choose **Delete entry** at the foot of an entry, or the delete button at the foot of the bulk panel.
Fabricate refuses an entry while any crafting system holds the component, and the entry says which, so remove it from those systems first.
The bulk panel deletes the components no system holds and skips the rest, naming them.
After an upgrade or an import this refusal is the usual state, because the system that imported the component holds it.
Deleting removes the world record and its world defaults, and recipes that reference the component stop resolving.
Deleting a crafting system also releases every component it held.

---

## See Also

- [Complications]({% link components/complications.md %}).
Author the consequences a component can fire when a progressive result produces it.
- [Salvage]({% link components/salvage.md %}).
Set what a component yields when it is broken down.
- [Essences]({% link essences/index.md %}).
Create essences and give components amounts of them.
- [Tags & Categories]({% link tags-categories.md %}).
Author the categories and tags components use.
- [CraftingSystemManager API]({% link api/system-manager.md %}).
Import and manage components from code.
