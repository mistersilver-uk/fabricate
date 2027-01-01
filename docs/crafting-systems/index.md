---
layout: default
title: Crafting Systems
nav_order: 4
has_children: true
---

# Crafting Systems

A **crafting system** is one self-contained ruleset with its own components, recipes, essences, checks and gathering.
A world can hold several, such as "Alchemy", "Blacksmithing" and "Enchanting", each with different recipes and rules.

{: .gm }
> Only GMs can create and manage crafting systems.

This page covers creating a system, choosing its optional features, changing its recipe resolution mode, and the chat cards a system posts.
Four more pages sit beneath it:

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Page | Read it when |
|:-----|:-------------|
| [System Overview]({% link crafting-systems/system-overview.md %}) | Players cannot see or use part of a system, or you want to know whether it is ready. |
| [Startup Cleanup]({% link crafting-systems/startup-cleanup.md %}) | You want to know what Fabricate tidies away on load, and why. |
| [Import & Export]({% link crafting-systems/import-export.md %}) | You want to back up a system or move it to another world. |
| [Publish as a Module]({% link crafting-systems/publish-as-module.md %}) | You want other GMs to install your systems as a Foundry module, or you are installing one. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

---

## Create a system

1. Choose **Manage Crafting Systems** in the header of the Items Directory.
2. In the **Crafting Systems** window, choose **Create**.
   Fabricate adds a system named "New Crafting System" and selects it in the library.
3. Open it with its edit button.
   The **Settings** tab of **System Overview** opens.
4. Enter a **Name** and a **Description**, then choose **Save details**.

A system can also have a picture.
In **Identity**, beside the **Name** and **Description**, click the picture slot to choose an image.
Choose **Clear image** to remove it.
The picture saves with **Save details**.
It shows in the crafting systems list and in the panel beside it.
Without a picture, or if the picture fails to load, Fabricate shows the standard system icon.
Players do not see the picture yet.

{% include screenshot.html case="manager-default-selection" caption="The system library, with the selected system summarised on the right." %}

A new system starts in Simple mode.
Salvage, Chat output, Time requirements and Refund on player cancel are on, and every other feature is off.
Recipe visibility starts on **Knowledge**, so players cannot see a recipe until they have learned it, for example from a book or scroll.
Choose **Global** in **Crafting** > **Settings** if you want every recipe visible from the start.
See [Recipe Visibility]({% link crafting/settings.md %}#recipe-visibility).

Leaving the system with an unsaved name or description asks whether to save or discard it.
Saving replaces anything someone else changed in those two fields while you were typing.

From here, add components and recipes.
See [Components]({% link components/index.md %}) and [Recipes]({% link crafting/recipes/index.md %}).

### Delete a system

Open the actions menu on the system's row in the library and choose **Delete system**.
Deleting removes the system's recipes, its gathering environments, tools and tasks, and every in-progress and past crafting, salvage and gathering run.
Choose **Export system** from the same menu first if you might want it back.
See [Import & Export]({% link crafting-systems/import-export.md %}).

### Turn a system on or off

The **Status** switch on a system's library row does not take the whole system out of play.
While it is off, players cannot gather in that system and the system no longer appears on the player Alchemy tab.
Recipes, crafting and salvage carry on as before.

---

## Choose optional features

Open **System Overview** from the navigation rail and find **Optional features** on its **Settings** tab.
Each switch applies at once and affects every later attempt in that system.

{% include screenshot.html case="manager-system-edit-normal" caption="The Settings tab, with a system's name and description above its optional features." %}

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Feature | Default | What turning it on gives you |
|:--------|:--------|:-----------------------------|
| Gathering | Off | The **Gathering** group for authoring environments, tasks and events. Players also get a **Gathering** button in the Items Directory while any system has Gathering on. See [Gathering]({% link gathering/index.md %}). |
| Salvage | On | Component salvage, its check, and the player **Salvage** tab in the Inventory inspector. Turning it off keeps the salvage you authored, but cancels salvage runs in progress and deletes every character's salvage history for the system. See [Salvage]({% link components/salvage.md %}). |
| Essences | Off | Essences as ingredient properties. See [Essences]({% link essences/index.md %}). |
| Multi-step recipes | Off | Recipes made of sequential steps. Turning it off asks first when recipes would be affected. Those recipes keep their steps and run as one combined step until you turn it back on, or in an Iterative system cannot be started until then. It is locked off in Alchemy mode. |
| Property macros | Off | A script macro can rewrite the items a recipe makes. With Essences on, each essence can run its own macro too. |
| Effect transfer | Off | Crafted results can inherit active effects from essence source items, which also needs Essences on. See [Effect Transfer]({% link essences/effect-transfer.md %}). |
| Chat output | On | A chat card after every craft, salvage and gathering attempt. See [Chat cards](#chat-cards). |
| Time requirements | On | Recipes and steps can take time. See [Time Requirements](#time-requirements). |
| Refund on player cancel | On | A player who cancels a craft in progress gets their ingredients and spent currency back. Turn it off to forfeit them. It needs Time requirements on, because only a timed craft can be cancelled. |
| Currency | Off | Recipe ingredients can cost coins, and gathering results can pay them. See [Currency Requirements](#currency-requirements). |
| Travel & Realms | Off | Gates the system's gathering environments on where the party is. It appears only while Gathering is on. See [Realms & travel]({% link world/travel/index.md %}). |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Multi-step recipes, Salvage and Property macros also appear under **Crafting** > **Settings** > **Features**, and each pair of switches is one setting.

---

## Change the recipe resolution mode

Choose the mode on **Crafting** > **Settings**.
Selecting a mode shows a warning that states what the switch keeps, flags, drops and deletes, and nothing changes until you choose **Switch to** followed by the mode.
A system with no recipes switches at once, unless the switch turns Multi-step recipes off or crafting runs block it.
See [Resolution Modes]({% link crafting/recipes/index.md %}#resolution-modes) for what each mode does and [Crafting Settings]({% link crafting/settings.md %}#recipe-resolution-mode) for the card.

Fabricate migrates your recipes to fit the new mode and deletes one only when its shape cannot fit.
That happens in two cases.

- Switching into Simple or Progressive deletes a recipe that has steps, or more than one ingredient set or result set.
  A failure result set does not count toward that limit.
- Switching into Alchemy deletes a multi-step recipe.

Every other recipe is kept and adjusted.
Switching into Progressive also removes a kept recipe's failure result set.
Switching into Alchemy keeps only the first ingredient set of a recipe that has several, and turns Multi-step recipes off.
Switching into Iterative deletes nothing.
A recipe marked **Needs iterative setup** cannot be crafted until it has counters and each step has a success rule.
Switching out of Iterative keeps its counters, actions and rules but stops using them, so switching back restores them.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#choosing-the-mode).

A switch into or out of Iterative mode is refused while the system has crafting runs in progress.
Save stays unavailable until those runs are finished or cancelled.

A mode that needs a crafting check never deletes recipes for lacking one.
Routed by check and Progressive instead make the whole system unusable for players until the check is set up.
See [Crafting Checks]({% link checks/crafting.md %}) and [System Overview]({% link crafting-systems/system-overview.md %}).

Salvage has its own resolution mode, which never deletes recipes or runs.
Switching it to Simple trims a component with several salvage result sets back to its first.
See [Salvage]({% link components/salvage.md %}#salvage-resolution-mode).

---

## Chat cards

While **Chat output** is on, Fabricate posts a card to chat after each craft, salvage and gathering attempt, spoken as the acting character.
A craft or salvage card lists the items made, the ingredients used up and the tools involved, and a failure card adds the reason.
A gathering card lists what was gathered, any events that fired and what the attempt cost.

When a check ran, the card shows its rolled total on its own row.
A craft or salvage that needs no roll has no such row.
An item whose amount was rolled shows its own roll beside it, such as "Rolled 1d6 = 4".
A gathering card does not show a rolled amount, and the [Journal]({% link player-app/journal.md %}) records it.
A roll that comes up zero or lower still gets a row, which says nothing was produced.
Dice So Nice animates these rolls along with the check.

An attempt that is refused before it starts posts no card.
That covers a missing character, missing ingredients, missing tools and an invalid recipe.

Whether a player is prompted to roll the check themselves is covered in [Rolling a check from the UI]({% link checks/crafting.md %}#rolling-a-check-from-the-ui).

---

## Time and currency

Both are optional per system.

### Time Requirements

A recipe, or each step of a multi-step recipe, can require time, set in minutes, hours, days, months or years on its **Duration** card.
A timed step stays unfinished until world time passes its duration.
Fabricate rechecks when world time changes and when the module starts.

Time requirements are on by default.
Turn them off with the **Time requirements** switch in **Optional features**.
Duration editors then disappear from recipes, and steps no longer wait.
The durations you already set are kept and apply again when you turn the switch back on.

### Currency Requirements

With **Currency** on, a recipe ingredient can offer a coin cost as an alternative to items.
By default Fabricate uses the items when the crafter has them, and takes the coins only when no item option can be met.
Before the craft is offered, Fabricate adds up every coin cost the craft will use and judges the total against the crafter's purse.
A fixed 6 gp cost beside a chosen 6 gp option therefore needs 12 gp, and the craft is not offered at 10 gp.
If the total is short, the craft stops before anything is consumed and the message names the requirement that is short.
A craft also stops when the world's currency setup cannot price the cost at all.
See [Checking your currency setup]({% link world/rules/currency.md %}#checking-your-currency-setup).

The **Currency** switch only decides whether the system takes part.
The coins, the spend strategy and the currency macros are set once for the whole world.
See [World Currency]({% link world/rules/currency.md %}).

The recipe editor offers a coin cost only while Currency is on and the world has at least one coin defined.
Turning Currency off keeps the costs you authored.
Each one becomes read-only, is marked **Currency off**, and does nothing until you turn Currency back on.
A gathering task that pays a coin can't be attempted while Currency is off, as [Gathering Tasks]({% link gathering/tasks.md %}#currency-results) describes.
