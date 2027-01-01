---
layout: default
title: Player App
nav_order: 14
has_children: true
---

# Player App

Players do everything in one Fabricate window, so this section is for you rather than the GM's Crafting System Manager.
Open the window with **Craft Item** in the Items sidebar, which lands on the **Crafting** tab.
When a crafting system has gathering turned on, the **Gathering** button beside it lands on the **Gathering** tab.

The tabs run down the window's left rail.
Choose your character in the bar above them, and the tabs show that character's recipes, items and runs.

Beside the character picker, **Back** returns you to the tab you came from, named for it, such as **Back to Inventory**.
It stays disabled until you change tab, and shows only an arrow when the window is narrow.
**Alt+Left** and your mouse's back button do the same inside the window unless a dialog is open in it, and Alt+Left is left alone while you type.
Back returns you to the same scroll position and undoes nothing you did.
Closing the window clears the history.
The **Gathering** tab does not remember your environment search or selection when you leave it.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Tab | What players do there | Reference |
|:----|:----------------------|:----------|
| **Crafting** | Browse recipes, choose where the materials come from, and craft. | [Recipes]({% link crafting/recipes/index.md %}), [Checks]({% link checks/index.md %}) |
| **Alchemy** | Place items on the bench and brew a recipe they match. | [Alchemy Mode]({% link crafting/recipes/alchemy.md %}) |
| **Gathering** | Choose an environment and a task, then collect what you find. | [Gathering]({% link player-app/gathering.md %}) |
| **Inventory** | Inspect what you carry, learn recipes from books and scrolls, and salvage components. | [Salvage]({% link components/salvage.md %}), [Knowledge]({% link crafting/knowledge.md %}) |
| **Journal** | Continue and pause crafting, alchemy and gathering runs, and browse finished history. | [Journal]({% link player-app/journal.md %}) |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The **Alchemy** tab appears only while an enabled alchemy crafting system has at least one recipe.
The **Journal** icon shows how many active runs the selected character has.
Other modules can add tabs of their own.

## Whose items you craft with

The **Crafting**, **Alchemy** and **Inventory** tabs show **Component sources** in the bar.
These are the characters whose items count toward a craft.
The selected character is always included, and you can add other characters you own.
The **Gathering** tab shows the same sources while a task there uses up items, and they pay for what the gathering character lacks.
See [Gathering]({% link player-app/gathering.md %}#whose-items-an-attempt-uses).

## Read about what you craft

Press a component, a Tool or an item you will get on the **Crafting** tab to open a window about it.
See [Crafting Details]({% link player-app/crafting.md %}).

## Plan a craft

Queue recipes in the **Shopping List**, in the right-hand column of the **Crafting** tab, to see everything you still need to gather or buy.
See [Shopping List]({% link player-app/shopping-list.md %}).

## See what you carry

The **Inventory** tab lists the crafting items and essences held by the selected character and the other **Component sources**.
Filter it by **Components**, **Essences**, **Tools** or **Books & Scrolls**, and sort it by name, quantity or type.

{% include screenshot.html case="player-inventory" caption="The Inventory tab." %}

## Results in chat

A finished craft or gather posts a result card to the chat log.
It names what was made or found, and a craft card also names what was consumed.

{% include screenshot.html case="player-crafting-chat-card-rewards" caption="The card a successful craft posts, beside the Crafting tab." %}

{% include screenshot.html case="player-gathering-chat-card-event" caption="The cards a gather posts, with the event that occurred." %}

## Which recipes you see

The crafting system's visibility mode decides which recipes appear in the **Crafting** tab.
See [Settings]({% link crafting/settings.md %}#recipe-visibility) for the modes, and [Access]({% link crafting/access.md %}) for per-recipe grants.

## Runs wait for you

A craft, brew or gathering attempt that has to wait, or that needs a check from you, continues in the [Journal]({% link player-app/journal.md %}).
The Journal also explains automatic completion, cancellation, and what to do when a GM has to release an interrupted run, as [GM authority and recovery]({% link player-app/journal.md %}#gm-authority-and-recovery) describes.
