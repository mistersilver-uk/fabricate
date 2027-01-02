---
layout: default
title: Salvage
nav_order: 2
parent: Components
---

# Salvage

{: .gm }
> Only a GM sets up salvage.
> Players break components down from the **Inventory** tab.

Salvage lets a player break a component they hold down into other components.
You decide how a salvage is resolved for the whole system, what each component yields, and how hard each one is to break down.

To set salvage up, choose a resolution mode, set up the salvage check if the mode needs one, then give each component its results and turn salvage on for it.

## Turn salvage on or off for a system

Salvage is on by default.
Open **System Overview** and use the **Salvage** switch under **Optional features**, or use the **Salvage** switch under **Crafting** > **Settings** > **Features**.
Both are the same setting.

Turning it off hides the **Checks › Salvage** page, the **Salvage** section of the component editor and the player **Salvage** tab, and keeps everything you authored.
It also cancels every salvage run still in progress in that system and deletes the salvage history of every character, finished runs included.
Fabricate does not ask you to confirm, and turning Salvage back on does not bring the history back.

## Salvage resolution mode

Open **Crafting** > **Settings** and choose a mode on the **Salvage resolution mode** card.
The card is unavailable while Salvage is off.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Mode | What a salvage does |
|:-----|:--------------------|
| **Simple** | Awards one result set. It can roll a pass or fail check, or award the set with no roll. This is the default. |
| **Progressive** | Awards an ordered list of results. The roll is spent down the list, and the player recovers each result the roll still reaches. |
| **Routed by check** | Awards the result set that the roll's outcome is routed to, so a critical success can recover more than a plain pass. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Changing the mode deletes no recipe and no run.
If any component has salvage set up, Fabricate asks you to confirm.
It then switches salvage off on every component whose setup does not fit the new mode, until you set it up again.
Switching into Simple also cuts any component with several result sets back to its first.
Fabricate warns you and names each component it changed.
Going to **Routed by check** switches off a component that has a success outcome with no result set routed to it.
Going to **Progressive** switches off a component that does not have exactly one results list, one whose results lack a difficulty, and every component while the salvage check has no roll set up.

You can also set the mode through the API.
See the [CraftingSystemManager API]({% link api/system-manager.md %}).

## Set up the salvage check

**Routed by check** and **Progressive** need a salvage check that rolls, which means a roll formula or a **Count successes** dice pool.
Simple mode does not.
A Simple salvage with neither awards its result set with no roll, and the player sees each result marked **Guaranteed**.

Set the check on **Checks › Salvage**.
It is separate from the recipe crafting check, so a system can have both.
See [Salvage Checks]({% link checks/salvage.md %}).

When Routed or Progressive has no roll set up, the player's **Salvage** tab says **Salvage isn't ready**, asks them to speak to you, and disables the button.
Nothing is consumed.
A Simple component that still holds more than one result set shows the GM the same notice, with a line asking you to fix it in the component editor.

## Component salvage

Select a crafting system, choose **Component Rules**, select a component, and choose **Edit system rules**.
Scroll to **Salvage**.
A pill on its heading names the system's mode.
You cannot change the mode here.

To make the component salvageable:

1. Under **Result sets**, choose **Add result set**.
   Give the set a name if you like.
   In Progressive mode there are no result sets, so choose **Add result** under **Results** and skip to step 3.
2. In the set, choose **Add result** and pick the component the player recovers.
   Repeat for each result.
3. Turn on **Salvage this component**.
4. Choose **Save rules**, which returns you to the component list.

{% include screenshot.html case="manager-component-edit-salvage" caption="The salvage section of the component editor." %}

The **Salvage this component** switch is unavailable until the component has a result set.
Removing the last result set with **Remove result set** turns salvage off again, so a salvageable component never yields nothing.
A component with salvage off keeps its result sets, so turn the switch on for each component you want players to break down.

A result can only be awarded if its component has rules in this system.
The editor's **Validation** tab flags a result that does not, along with salvage that is on but awards nothing.

### Amounts

A result recovers a fixed number or a rolled one.
Choose **Fixed** for the same number every time, or **Rolled** and type a dice expression such as `1d4+1`.
Adding a component a set already yields raises that row's amount by one, unless the row is rolled, in which case it adds a new row.

Fabricate marks an expression that cannot be rolled or can never come out above zero, and a **Rolled** amount with nothing typed.
While salvage is on for the component, you cannot save it until you fix the row; with salvage off it saves, and the empty roll is kept as the fixed amount.

### What each mode asks for

- **Simple** uses one result set.
  **Add result set** disappears once the component has one.
- **Routed by check** takes as many result sets as you like.
  An **Outcome routing** list shows each outcome of the salvage check, and you choose the result set it recovers.
  **Unrouted** recovers nothing, which the **Validation** tab flags as blocking for a success outcome.
- **Progressive** has one ordered **Results** list in place of result sets, and a result has no amount because each one recovers one of that component.
  Each result's difficulty and complications are set on the component it recovers, so choose **Edit** on a result to open that component.
  See [Complications]({% link components/complications.md %}) and [Setting Component Difficulty]({% link crafting/recipes/progressive.md %}#setting-component-difficulty).

A progressive component also has **Allow player result re-ordering**, on by default.
Turn it off to make players salvage in your order.
See [Player result re-ordering](#player-result-re-ordering).

## Override the difficulty for one component

A component can set its own difficulty for the salvage check, so one item is easier to break down than another.
The override appears under the result list only while salvage is on for the component, the check on **Checks › Salvage** is turned on, and the mode is Simple or Routed by check.
A Progressive component has no override, because each of its results carries its own difficulty.

Which override you see follows how the salvage check measures the roll.

- **Salvage DC override** for a roll that must meet a DC.
- **Target override** for a roll that must stay under a target.
- **Difficulty adjustment override** for a check graded against a character value.
- **Successes needed override** for a check that counts successes.

Each offers **System default**, which stores nothing on the component, and **Custom…** for a number of your own.
If the salvage check already holds named difficulty tiers, each one is offered too.
A value that matches no tier stays exactly as you typed it.
**Manage presets** opens the Checks screen, but **Checks › Salvage** has no control for authoring difficulty tiers, so a tier list only appears when it came in with an import or the API.
See [Salvage and gathering task overrides]({% link checks/crafting.md %}#salvage-and-gathering-task-overrides) and [Successes-needed overrides]({% link checks/crafting.md %}#successes-needed-overrides) for what each one changes and what is kept when you switch the check's type.

When the salvage check's modifier rule is **By component**, the component can also choose which check modifiers it rolls.
See [Check modifiers]({% link checks/index.md %}#check-modifiers).

## What only the API can set

The manager has no control for a salvage that needs a Tool, takes time, costs currency, or uses more than one of the item.
Set these through the API.
See [Component salvage]({% link api/system-manager.md %}#salvage).
Players see them once set, as a required tools list and a waiting message.

## Salvaging from the Inventory tab

A player selects a component they hold in the **Inventory** tab, opens its **Salvage** tab beside **Info**, and presses the button in the item header.
An item that cannot be salvaged has no **Salvage** tab.
A **Salvageable** marker on a card shows what can be broken down before the player opens it.

1. Read the tab.
   It lists what the player stands to recover, and what it shows depends on the mode.
2. Press **Salvage**, or **Salvage roll** when the salvage has a roll.
3. In the roll prompt, add a bonus and choose a roll mode, and an advantage choice when the check allows one.
4. Read the summary.
   It shows what was recovered, the roll total when there was one, and a ribbon that the materials were added to the pack.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Setup | What the tab lists |
|:------|:-------------------|
| Simple, no roll | **You will recover**, with every result marked **Guaranteed**. |
| Simple, with a roll | **On a success**, the materials, and what the roll must beat. It warns that a failed roll can cost the component. |
| Routed by check | Every outcome and the materials each one recovers. |
| Progressive | The **Ordered results**, each with its **DC** and the **Reach ≥** value a roll needs to claim it, plus a strip for any complications you made visible to the player. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

{% include screenshot.html case="player-salvage" %}

A salvage rolls once and breaks the item down immediately.
There is no reroll.
Closing the roll prompt cancels the attempt and consumes nothing.
**Salvage again** returns the tab to its starting state, and **None remaining** replaces it when that was the last copy.

With **Chat output** on for the system, a salvage also posts a result card to chat that names the item broken down, the materials recovered and any tools that broke.
A salvage with a time requirement starts a run and the materials arrive as world time advances.

If Fabricate can prove it could not take the item from the character, it refuses the salvage with a message naming the reason.
Another module can veto the change, the character can lack permission, or the item can have left the character.
The item stays in the pack, nothing is awarded, and the player can try again.
When Fabricate cannot tell whether the change happened, the run stays in the Journal until the active GM records the outcome.
See [Stuck or uncertain runs]({% link player-app/journal.md %}#stuck-or-uncertain-runs).

### Required tools

When a component needs a Tool, the **Salvage** tab lists it under **Required tools** with an **Available** or **Unavailable** marker before any roll.
Availability is judged for the salvaging character only.
A Tool another party member carries, or one the character holds that is broken, reads **Unavailable**.
While any required Tool is unavailable, the button is disabled and a note says a Tool is missing.

{% include screenshot.html case="player-salvage-tools" %}

A broken Tool cannot be used, but it can still be salvaged.
Its **Info** tab says it is broken and its card shows **Broken**, and Fabricate offers no repair.
See [Tools]({% link tools.md %}#on-break-actions) for when a Tool breaks.

### Items that belong to several systems

An item that more than one crafting system uses is one card in the **Inventory** tab, with its quantity counted once.
Its inspector opens with a **System** drop-down above the tabs.
Choose the system and the whole inspector, including the **Salvage** tab, follows that system's rules for the item.
The salvage acts only in the selected system, and the **Salvage** tab names the system it acts in.

### Salvaging several items at once

Shift-click cards, or press Shift+Enter on a focused card, to select several.
Shift-click a selected card to deselect it, or press Escape to clear the selection.
You can select up to 25 items, and Fabricate refuses a 26th until you remove one.

{% include screenshot.html case="player-inventory-bulk-mixed" caption="Four items selected at once, drawn from more than one crafting system." %}

The inspector shows two lists.
**Will be broken down** holds what can be salvaged, with a **Best case** preview of the whole batch and a **What could go wrong** card for any queued component whose progressive results carry a complication.
**Skipped** holds the rest, each with its reason, and a salvage never removes a skipped item from the pack.
Remove any item from either list, or choose **Clear** to start over.

| Reason shown | Why, and what fixes it |
|:-------------|:-----------------------|
| Essences can't be broken down | An essence is never salvageable. |
| Books and scrolls can't be broken down | A book or scroll is never salvageable. |
| Not salvageable | Salvage is not turned on for this component or system. |
| Your GM still has this item's salvage results to finish | A Simple component still holds more than one result set, which you fix in the component editor. |
| Your GM hasn't set this item's salvage roll yet | The mode is Routed by check or Progressive and the salvage check has no roll formula. |
| Needs the named Tool | A required Tool is unavailable to this character. |
| None left to break down | The character holds none of it. |

Choosing **Salvage** opens one roll prompt for the whole batch, and its bonus, roll mode and advantage choice apply to every roll in it.
Each item still rolls its own check under its own system's rules.
The prompt is skipped when nothing in the batch has a roll.
Dismissing it cancels the whole batch, and nothing is consumed or broken.

When the batch finishes, a report lists what happened to each item, what was added to the pack and what was not recovered.
It also posts a single chat card for the whole batch, naming each item whose system has **Chat output** on.
An item listed as **Failed — some recovered** failed its check, but still gave back its failure result.
An item the report lists as **Not consumed** stays in the pack and can be salvaged again.
Each salvaged item adds an entry to the character's salvage history in the [Journal]({% link player-app/journal.md %}).

**Destroy** removes the whole stacks of the selected items without a roll, and recovers nothing.
It works on items that are skipped for salvage and posts no chat card.
Fabricate asks for confirmation first, naming how many components and items it will remove.
Destroying cannot be undone.

## Player result re-ordering

When a progressive component allows it, the player can reorder the results on the **Salvage** tab.
They drag a result by its grip, or use its arrow keys.
The reach values update to match, and the order is remembered for that player and component.
**Use GM's order** returns the list to your order.
It reads as unavailable while the list is already in your order or a salvage is starting.

When re-ordering is off, the tab shows your order marked **Order set by your GM**.
Once a salvage has rolled, the list locks.
See [Progressive Mode]({% link crafting/recipes/progressive.md %}#player-result-re-ordering) for how recipes behave the same way.

---

## See Also

- [Crafting Systems]({% link crafting-systems/index.md %}) for the salvage feature switch and the other system settings.
- [Salvage Checks]({% link checks/salvage.md %}) for the check that decides what a salvage recovers.
- [Tools]({% link tools.md %}) for what a Tool does when it is required and when it breaks.
- [Complications]({% link components/complications.md %}) for what can go wrong when a progressive result is recovered.
