---
layout: default
title: What Players See
parent: Recipes
nav_order: 7
grand_parent: Crafting
---

# What Players See

{: .gm }
> Set this on the **Ingredients**, **Results** and **Tools** tabs of the recipe editor.

A player on the **Crafting** tab can press a component, a Tool or a result to open a window about it, as [Crafting Details]({% link player-app/crafting.md %}) describes.
Each line of your recipe decides what that window says.
You can also keep a result secret until a character has made it.

By default a line shows its picture, its name, what the player owns, its tags and the component's own description.
Players read that description whether or not they have Foundry access to the item, so choose **None** or **Yours** on a line whose description gives something away.
This applies to your existing recipes too, and nothing needs migrating.

## Choose what a line says

Each component line has a **What players see** icon button beside its name.
It opens a dialog with three choices for the description.

| Choice | The player reads |
|:-------|:-----------------|
| **None** | The picture and name, with no description. |
| **Component** (default) | The component's own description, as plain text. |
| **Yours** | Text you write for this recipe, in place of the component's. |

**Yours** needs some text.
**Done** does nothing while it is empty, and a note beside it says "Write a description first."
**Cancel** drops the dialog's changes, and **Done** stages them in the recipe draft, so they save with the recipe.

The same dialog has a switch to let players open the item sheet.
Its note names the players, by their character, who hold Observer access to the item, and says when nobody does.
On a hidden result, the note says they can open it once it is discovered.
A player who lacks Observer access never sees the button, whatever you choose here, and Fabricate never raises anyone's access.
Raise it in Foundry's own permissions for the item, or for its compendium.

The button lights up once you choose **None** or **Yours**, or let players open the item sheet, and its tooltip sums up the setting.

## Where you can set it

You can set it on component ingredients, including the parts of an **All of** option.
You can set it on component results, including the members of a choice and the parts of an **All of** reward, and on progressive stages.
You can set it on each Tool, and on each Tool in an any-one-of group.
A Tool has one setting for the whole recipe, however many steps name it.

Tag, currency and essence ingredients, and currency and recipe-knowledge results, have no setting.
Picking a different component for a line returns it to the default, because the setting was made for the old one.
If you had chosen **None**, choose it again.
Moving a line into a choice group or an **All of** keeps it.

{: .note }
> The controls appear only in Simple, both Routed modes and Progressive.
> Alchemy and Iterative recipes have their own player screens, so they show none.
> If you move a system into one of those modes, its secret results are no longer hidden.
> Your settings stay saved, and they take effect again if you move the system back.

## Hide a result until it is crafted

On a component result, the eye button hides it until a character has made it.
The recipe stays visible and craftable.
A body opens under the row with two optional fields.

- **Call it** is the stand-in name players read.
  When it is empty they read "Unknown item".
- **Describe it** is a hint the details window shows while the result is undiscovered.

A line underneath says exactly what the player sees until then.
Players see a question mark, the stand-in name and the quantity.
They see nothing of the real component, and the text you wrote for the details window stays hidden too.
Once a character has made the item, the real item and your description appear for that character.

If the result is one of several choices, players pick it by its stand-in name, without knowing what it is.
Tiers that award the same hidden item still read as awarding the same thing.

### How a discovery works

A discovery belongs to one character and one recipe.
A character who makes the item through another recipe still sees the stand-in here.
You always see the real item yourself.

Only an item made while the result is hidden counts.
If you hide a result later, characters who made it before it was hidden see the stand-in again.
You can show a hidden result again at any time, and its stand-in words are dropped.

The craft's chat card names the item it awarded, because the item exists.
Another player who reads that card still sees the stand-in in their own **Crafting** tab until their character makes it.

### Resetting and erasing

A knowledge reset in [Knowledge]({% link crafting/knowledge.md %}) clears a character's discoveries along with what they learned.
Their hidden results are secret again.
Erasing one recipe's memory leaves its discoveries as they were.
Deleting a recipe deletes its discoveries.

## What this does not protect

Hiding controls what Fabricate's own windows show.
It is not a lock against a determined player.
The recipe's data, including which components it awards, and each character's discoveries still reach every player's browser.
A player who reads them directly, or through a macro or a module, can see what the windows do not show.
Treat a hidden result as a story secret, and do not rely on it for anything that must stay private.
