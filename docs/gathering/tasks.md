---
layout: default
title: Tasks
parent: Gathering
nav_order: 2
---

# Gathering Tasks

A gathering task is one thing a character can gather, such as mining iron ore.
It says what an attempt can award and what the character needs to try it.
The crafting system's gathering mode decides how every task resolves.
Tasks live in the crafting system's library, and [environments]({% link gathering/environments.md %}) pick them up from there.
Players attempt them from the [Gathering window]({% link player-app/gathering.md %}).

{: .gm }

> Only GMs can create and edit gathering tasks.

## Create a task

1. In the Crafting Admin panel, select the crafting system and choose **Gathering** > **Tasks** in the left rail.
2. Select **Create gathering task**.
The task is added to the library at once, named **New Gathering Task**, and selected in the list.
3. Select **Edit** on its row to open the editor.
4. On **Overview**, name the task, then set where and when it can be attempted, what it needs and what it uses up.
5. On **Results**, say what the task awards.
What you author here depends on the system's gathering mode.
6. Open **Validation** to see anything that blocks saving, then select **Save task**.
You stay in the editor after saving.

Under the editor's title, the header reads the task's duration, its stamina cost while stamina is on, and how many drop rules, result sets or steps it has.

{% include screenshot.html case="manager-gathering-task-editor-normal" caption="The Gathering Task editor, opened from the task browser, on its Overview tab." %}

While you work on **Overview**, the column beside it shows **How players see it**: the task's card as the player's gathering list draws it, at the chances you authored, before conditions and character modifiers.
It follows your unsaved edits.
If the task has a resource node pool, **Preview available nodes** sets how many are left, and at 0 the card shows what players see once the pool runs out.
**Owned tools** has a switch per required tool; switch one off to see the card a character without it sees.
Neither is saved, and both start over when you open another task.
A required tool that is switched off in the tool library, or deleted from it, has no switch, because no character can use it, so the card shows the task blocked.
The card is also blocked while the system's gathering check is off and its mode needs a roll, as the player's list is.
Under the card, a note explains how the system's gathering mode reads an attempt, and **Available in** lists the environments that include the task.

A new task is on and matches every biome, so automatic environments include it as soon as it exists.
Turn it off on **Overview** while you build it if players could reach it in the meantime.
A disabled task is never available to players, and it drops out of every environment that used it.

**Delete gathering task** in the editor's header asks first, names the environments that use the task, and cannot be undone.

The **Default environment (canvas drop)** field on **Overview** only matters when you place gathering nodes on the canvas.
See [Canvas Interactables]({% link canvas-interactables.md %}).

## The task library

**Gathering** > **Tasks** lists the system's tasks.
Search them by name, or filter them by status, by biome, or by whether their time of day and weather match the current conditions.
Each row shows the task's image and name, how long it takes, and a count for the system's mode: its drop rules, result sets or award steps.
It also shows how many environments the task is active in, and its stamina cost while stamina is on.
A row's switch turns the task on or off, and **Edit** opens the editor.

{% include screenshot.html case="manager-gathering-tasks-browse-normal" caption="The task library, with the selected task's facts, drop rules and environments in the inspector." %}

Select a row to see the task in the inspector beside the list.
The inspector shows the task's biome, time-of-day and weather tags, its description, and four facts: the mode's count, the active environments, the duration, and the stamina cost while stamina is on or the number of biomes while it is off.
Under them it lists what the task awards in the system's mode.
A d100 roll task lists its drop rules with their chances, a Simple or Routed by check task its result sets and their results, and a Progressive task its award steps in order.
A Routed by check result set with no check outcome assigned to it is marked **Unassigned**.
Last, it lists each environment that includes or excludes the task, marked **Included**, **Forced** or **Excluded**.
An environment whose included task cannot be attempted under the current time of day or weather is also marked **Waiting**, and it is not counted as active.
**Edit task**, **Duplicate** and **Delete gathering task** sit at the foot of the inspector.
A duplicate is named after the task, with "(Copy)" added, and keeps whether it is on.

## How a task resolves

A crafting system has one gathering mode, and every task in it resolves that way.
A task cannot pick its own.
GMs choose the mode under **Gathering** > **Settings**, on the **Resolution mode** card.
See [Gathering Resolution]({% link gathering/settings.md %}#gathering-resolution).

- **Simple** awards the task's one success result set with no roll, unless the system's [gathering check]({% link checks/gathering.md %}) is on and has a roll formula.
- **d100 roll** rolls once against the task's drop rules.
- **Routed by check** rolls the system's gathering check, and awards the result set the outcome is assigned to.
- **Progressive** rolls the gathering check and spends its value down the task's steps in order.

Simple and Routed by check tasks author **result sets** on the **Results** tab, with the number of sets beside it.
A Simple task's **Failure** set counts there only while a failed check awards it.
While a Simple system's check is on, the tab shows a **Success** set, and below it a **Failure** set while results on failure are on, or while the task holds one.
A failed check awards the **Failure** set while results on failure are on; while they are off it awards nothing, and the tab says so.
While the check is off, the tab lists the success set, and a **Failure** set the task holds is shown as a notice with **Remove Failure set**, because nothing can fail.
Removing a **Failure** set's last result removes the set.
A d100 roll task authors **drop rules** there instead, and the tab is named **Drops**, with the number of drop rules beside it.
A failed d100 attempt awards no drop rule; while results on failure are on, it awards the task's **Failure** set, such as one it kept from Simple, and its **Validation** tab says so.
A d100 task's **Drops** tab shows that **Failure** set below its drop rules while results on failure are on, or while the task holds one.
The tab, whichever its name, opens with a callout naming the system's mode, and its **Resolution mode** button opens **Gathering** > **Settings** where the mode is chosen.
A world that has not been upgraded to gathering modes shows no such callout.
A Progressive task authors ordered steps, described under [Progressive tasks](#progressive-tasks).
Switching the mode deletes nothing.
A task keeps what it has for the other modes, and it comes back if you switch back.

## Set what a d100 task drops

In a **d100 roll** system, the **Drops** tab lists a task's drop rules.
Above them, the tab says how they are read under the system's **Rewards** rule, and names the **Rewards**, **Modifier mode** and **Biome modifiers** settings as they stand.
The **Modifier mode** line also says where modifiers come from: the biome, weather and time of day, and the character.
Each rule is a row with its component, its drop chance from 0 to 100, the rarity that chance falls in, and its amount.
Click a rule's component search to list every component, or type to find one by its name or by one of its tags.
Clear a rule's component with the cross beside its name.
Add a rule with **Add drop rule** at the foot of the list.
Drop an Item from Foundry on the drop space under **Add drop rule** to import it as a component and add a rule for it.
Remove a rule with its bin.
A row that names a Foundry item from before components shows **Legacy item**, and Validation warns about it until you pick a component.
A row marked **Never granted** has the warning described under [The Validation tab](#the-validation-tab).
A row also counts the modifiers it has.
Open a rule with its chevron to edit its chance modifiers in the row.
A rolled amount is rolled once when the rule is awarded, against the gathering character, and a task whose expression that character cannot roll is refused before it starts.

### Write a rolled amount

A rule's amount is **Fixed** or **Rolled**.

1. Choose **Rolled** in the rule's row.
2. Type a dice expression in its field, such as `1d4 + 1` or `2d6 + @abilities.str.mod`.
   The `@` values read the gathering character's data.
3. Save the task.

The row says when an expression cannot be rolled, or can never total more than zero.
Choosing **Fixed** removes the expression, and the rule awards its set number again.
See [Expressions]({% link expressions.md %}) for what an expression can use.
Assigning the first component to a drop rule on a task that still has its default name renames the task "Gather" followed by the component name, so check the name before you save.

A d100 roll task needs at least one drop rule to save.
Fabricate also refuses a rule that points at a component or item that no longer exists.

The system's **Rewards** rule decides how many of the successful rules are awarded.
The order of the rules is their rank, and the rank matters when **Rewards** is **Highest ranked successful drop** or **Limit to first N by rank**.
Under the rarest modes, order breaks ties between rules with the same chance.
The rules are numbered, with a grip and move up and move down controls, under every **Rewards** rule except **All successful drops**, where order changes nothing.
The list has no pages.
See [Gathering Rules]({% link gathering/settings.md %}#gathering-rules).

### How a drop chance is worked out

Fabricate starts from the rule's drop chance and adds the environment's drop-rate adjustment for that rule, if any.
It then applies the rule's own modifiers, which are the **Time modifiers**, **Weather modifiers** and **Biome modifiers** that match right now, and any **Character modifiers** that fit the attempting character.
The result is kept between 0 and 100.
Whether modifiers add percentage points or scale the chance depends on the system's **Modifier mode** setting.
See [Modifiers]({% link world/rules/modifiers.md %}) for the character modifier library.

Every drop rule on a task is tested against the same d100 roll, so the rules do not succeed independently.
A low roll awards only the commonest rules, and a high roll awards the rarer ones too.
Events roll separately, each with its own roll.
See [Events]({% link gathering/events.md %}).

Modifiers never make an unavailable task available.
They only change a rule's chance once the task is already attemptable.
The player sees each rule's current chance, and what makes it up, in the [Gathering window]({% link player-app/gathering.md %}#success-chance-and-what-you-might-find).

## Set a task's result sets

In a **Simple** system, a task has a **Success** set, which is already there on **Results**, and it needs at least one result.
While the gathering check is on, the task can also have one **Failure** set below it, awarded on a failed check while results on failure are on.
The set is added with its first result and removed with its last.
Choose **Result** and pick a component to add a result.
While the system takes part in currency, **Result** also offers **Currency**, described below.
In a **Routed by check** system, each success outcome of the gathering check must be assigned to one result set.
Choose **Add result set**, choose **Assign** on it and pick the outcomes it awards, then choose **Result** in it for each result.
A set's name is optional; an unnamed set is shown as **Result set 1**, **Result set 2** and so on.
Each result has a component and an amount, and the amount can be **Fixed** or **Rolled**.
See [Result Amounts]({% link crafting/recipes/index.md %}#result-amounts-fixed-or-rolled) for how a rolled amount is written and checked.

### Currency results

A Simple task's sets, a Routed task's sets and a d100 task's **Failure** set can pay a currency as well as components.
Choose **Result**, then **Currency**, and pick a unit; the choice is offered while currency is turned on for the system and the world has a currency unit.
See [Currency]({% link world/rules/currency.md %}).
A d100 drop rule and a Progressive step award components only.
A fixed amount must be whole, and a rolled amount is rolled once, when the attempt is awarded.

The coin is credited to the character who gathered, never to a companion or party member who paid for the attempt.
The player's task card lists it with the components, such as **Gold** and **25 gp**, the chat card lists it under what was gathered, and the Journal's history lists it as a reward.
A hidden (blind) task never names the coin, to the player or in chat.

If currency is turned off for the system, or its unit is removed from the world, a task that still pays it can't be attempted.
The row stays in its set, read-only while currency is off, and the **Validation** tab warns about it.
Switch **Currency** back on under **Optional features** in **System Overview**, add the coin back under **World** > **Currency**, or remove the row.

## Routed Result Selection

A task uses these rules when its system's gathering mode is **Routed by check**.

Tasks do not carry their own roll.
They are resolved by the system's gathering check, which sits on **Checks** > **Gathering**.
See [Gathering Checks]({% link checks/gathering.md %}).
The check rolls and produces an outcome, and the task awards the result set that outcome is assigned to.
Set names do not decide anything: renaming a set or an outcome keeps every assignment.
The **Results by outcome** list on the **Results** tab shows each of the check's outcomes, its band and the set it is assigned to.

- Choose **Assign** on a result set to assign outcomes to it.
An outcome belongs to one set, so assigning it to a set moves it from the set it was on.
- Each success outcome must be assigned to one result set, or the task cannot be saved.
- A failure outcome may be assigned to one set.
It is awarded only when the gathering check's **Produce a result on a failed check** setting allows failures to produce results.
While it does not, **Assign** does not offer failure outcomes, and the list shows that each one awards nothing.
A failure outcome assigned to no set awards nothing.
- An outcome assigned to several result sets, as an upgrade can leave one, cannot be saved either.
Both sets show it struck through, and assigning it on one of them removes it from the others.
- An outcome with no name is not offered by **Assign**: name it on the gathering check first.
- A Failure set kept from another mode is not shown as a set, because Routed does not use it.
A notice says how many results it holds, and it stays saved until you choose **Remove Failure set**.
- If a success outcome is still assigned to no set, or to several, when the task is attempted, the player is told the task needs GM configuration and nothing is awarded.

If the system's gathering check defines no outcomes, the task saves with a warning and there is nothing to assign.

In a **d100 roll** system there is no formula to author: **Checks** > **Gathering** > **The roll** sets the failure rule and **Modifier mode**.
In a **Routed by check** system you author the check there.

A task can replace the check's own difficulty for that task alone.
The **Overview** tab shows one card for this, with a field you leave empty to use the check's own setting, and the card's title depends on how the check is graded.

- **Task DC** when the roll is measured against a fixed difficulty.
- **Task target** when the roll must stay under a target.
- **Task adjustment** when the roll is measured against a character value.
- **Task successes needed** when the check counts successes.

While the check has **Task difficulty tiers**, the card opens with a **Difficulty source** switch: **From a difficulty tier** or **Override**.
**From a difficulty tier** shows the **Difficulty tier** choice, and a task that picks a tier tracks it, so retuning the tier on **Checks** > **Gathering** retunes the task.
**Override** shows the task's own number, named **Own DC** (or **Own target**, **Own adjustment** or **Own successes needed**), which starts from the tier's number and is read instead of the tier.
Switching back to **From a difficulty tier** clears that number and keeps the chosen tier, and switching to **Override** again before you leave **Overview** brings the number back.
In a **Routed by check** system whose check uses relative outcome tiers, the card says every tier is an offset from the task's DC.
If the tier is deleted, the choice shows **Deleted tier** with a warning that the task rolls against the system's number, and the **Validation** tab names it until you choose another tier.
See [Task difficulty tiers]({% link checks/gathering.md %}#task-difficulty-tiers).

When the check uses **One DC for every attempt**, or routes on fixed roll bands, the card is hidden unless the task already stores its own number or a tier.
Then it says, above the switch, that the check ignores the task's own difficulty.
Once shown, the card stays until you leave **Overview**, so clearing the last stored value does not remove it while you work in it.
The task's own number and its tier stay stored on the task, and you can still edit them; the check reads them again once each task's own difficulty is chosen.
See [One DC for every attempt]({% link checks/gathering.md %}#one-dc-for-every-attempt).

See [Salvage and gathering task overrides]({% link checks/crafting.md %}#salvage-and-gathering-task-overrides) and [Successes-needed overrides]({% link checks/crafting.md %}#successes-needed-overrides) for the full guide.

If the system's gathering check lets each gathering task choose its own check modifiers, a **Check modifiers** card also appears on **Overview**, unless the system rolls d100 or is **Simple** with its check off.
See [Let each recipe, component or gathering task choose]({% link checks/index.md %}#let-each-recipe-component-or-gathering-task-choose).

## Set when a task can be attempted

Two cards on **Overview** set this.
An empty list means any.

- **Biomes** decides which environments pick the task up.
A task matches an environment when they share at least one biome.
**Add biome** in the card's head adds one, and each biome's **×** removes it.
A biome the system no longer has is shown by its id and marked **Unknown**, so you can still remove it.
- **When it can be attempted** holds **Time of day** and **Weather**, which gate the task while players play.
If the system has switched weather or time of day off, the card says that list is not checked.
A task whose time of day or weather does not match the current gathering conditions stays in its environment, and players see why it cannot be attempted yet.
In the environment editor the task shows a **Waiting** marker.
An attempt checks the current conditions again when it starts, so it is refused without spending anything if they changed after the player opened the list.
An attempt that has already started finishes, even if the weather or time of day changes before it does.
While a condition's switch is **Off** for the system, that list gates nothing.

Setting the current weather and time of day is covered in [Environments]({% link gathering/environments.md %}#current-weather-and-time-of-day).

If a change you save would remove the task from environments that use it today, Fabricate warns first and names those environments.
Choose **Save Anyway** to go ahead or **Keep Editing** to go back.

## Set stamina and nodes

The **Stamina cost** card appears only when stamina is switched on for the system, and the **Resource node** card only becomes editable when resource nodes are switched on.
While they are off, the card says so, and a pool the task already has is kept.
See [Gathering Limitations]({% link gathering/settings.md %}#gathering-limitations) for the switches.

- **Stamina cost** on **Overview** holds a whole number, the **Cost per attempt**, spent once when the attempt starts.
**Add modifier** under **Per-actor cost modifiers** raises or lowers that cost for a particular actor, using a modifier from the library, an **Increase** or **Decrease** switch and optional minimum and maximum bounds.
Each modifier raises or lowers the cost by the character's value, kept between its minimum and maximum, and the total never goes below 0.
While the world has no character modifiers, **Add modifier** is unavailable and the card says to add them under **World > Rules & Resources > Modifiers**.
A character with no stamina pool pays nothing.
- **Resource node** on **Overview** gives the task a finite pool in each environment that uses it.
A task with no pool never runs dry.
**Add node pool** gives it one, copied from the **Defaults for a new pool** on the **Resource nodes** card of the system's **Economy** tab.
Without stored defaults, a new pool has 1 node, used up on start and restocked by hand.
See [Set up resource nodes]({% link gathering/settings.md %}#set-up-resource-nodes).
Changing the defaults later changes no task that already has a pool.
Under **Pool**, set the **Node count**, then choose when a node is used up under **Deplete** (**On start** or **On success only**).
Leaving the **Node count** empty removes the pool.
Under **Respawn**, choose **Over world time**, **Manual restock** or **Never**.
Over world time, choose how often under **Every**, then what **Each interval** does.
An interval of 0 is marked on the field, because nodes never come back at 0.
**Add nodes** adds the **Nodes added**, **Refill to full** fills the pool, **Dice expression** adds what plain dice such as 1d3 roll, and **Chance to add one** adds one with the **Chance** you set.
Dice that cannot be rolled are marked on the field, and the task can still be saved.
A node pool never refills past its **Node count**.
An optional **Depleted marker** image swaps in on a placed canvas marker while the pool is empty.

How much of the stamina cost a failed attempt still spends, and whether it still uses up a node taken **On start**, is set for the whole system on the gathering check's **On failure**.
See [What a failed attempt spends]({% link checks/gathering.md %}#what-a-failed-attempt-spends).

Each environment tracks its own remaining nodes for the task.
See [Environments]({% link gathering/environments.md %}#composition).

## Tools

A task can require tools.
On **Overview**, the **Required tools** card lists them, and **Add required tool** offers the system's tools.
A tool on its own row is required.
Select **or…** on a row to turn it into an any-one-of group, then add the other tools that would do instead.
The group's box says the character needs any one of its tools.
A task can mix single tools and groups, and the character must meet every one of them.
Removing all but one tool from a group leaves that tool required on its own.
If the same tool is asked for twice, as a single and in a group or in two groups, the card and the **Validation** tab warn that an attempt using it for both wears it once.
In **How players see it**, a tool in a group names the others that would do instead.

Tools are made in the world **Tools Catalogue** and added to each crafting system on its **Tool Rules** page.
A tool that is disabled, or removed from the system, blocks the task, and the card marks a removed tool as **Deleted tool** until you take it off.
See [Tools]({% link tools.md %}) for how to create, enable and configure them.

At the table, the character must hold a working copy of every required tool, and of at least one tool in each group, unless a canvas tool station supplies it.
A copy of the tool's source item counts, and a broken copy does not.
The player app shows a tool the character lacks as **Missing** and one they cannot use as **Broken**.
For a group, it names the tool the attempt will use, or says the character has none of them.
Only the gathering character's own tools count; another character's copy does not.
See [Gathering]({% link player-app/gathering.md %}).

Whether a tool breaks depends on the **Tool breakage source** setting.
The world sets a default on the **Tools Catalogue**, and each system can override it on its **Tool Rules** page.
See [Tool breakage source]({% link tools.md %}#tool-breakage-source).

- With **Tool-specific**, each tool's own breakage rule decides.
- With **Check-driven**, the gathering check decides for every required tool that is not **Immune**.
This applies in **Routed by check**, **Progressive** and **d100 roll** systems, and in a **Simple** system whose check rolls.
A **Simple** system that rolls no check never force-breaks its tools under this source.

The gathering rule **Tool breakage** then decides what a broken tool does to the attempt.
By default the attempt fails and nothing is awarded.
You can instead let the attempt keep its success.
Either way, the tool's own on-break action still happens.
See [Gathering Rules]({% link gathering/settings.md %}#gathering-rules).

For a worked example, see [Breakable Gathering Tools]({% link help/how-to/breakable-gathering-tools.md %}).

## Items used up on an attempt

A task can use up items each time it is attempted, such as bait on a line or oil for a lamp.
Set them in the **Consumed on the attempt** card on **Overview**.
The card is optional; while it is empty the task uses up nothing, and an attempt costs only stamina and tool wear.

**Add consumed requirement** adds a row, which names one of these:

- a component, and how many;
- a tag, and how many items carrying it, where a row with several tags reads either any of them or all of them on one item;
- an essence and the total of it, drawn from as many items as it takes, while the system has essences.

Select **or…** on a row to make it a choice, then add the alternatives; any one of them is spent.
Every row or group must be covered for the task to be attempted.
Where a group has a choice, the first alternative listed is used, unless a later one is needed so every group can be covered.

{% include screenshot.html case="manager-gathering-task-editor-consumed-rows-1280" caption="The Consumed on the attempt card, with an essence total, two tag rows, an any-one-of group and a component the system no longer has." %}

The items are taken when the attempt starts, once, for an immediate or a timed task alike.
They are never given back, whether the attempt fails or its run is cancelled, and editing the task afterwards does not change what a run used up.
A start that cannot cover every row is refused, and nothing is taken.

Items that match one of the task's required tools are never used up, including every tool in an any-one-of group.
So a fishing rod that is also tagged as a lure stays with the character.

The gathering character pays first.
A player can add other characters they own as **Component sources**, the same ones the Crafting tab uses, and those pay for whatever the gatherer lacks.
Another character's copy of a tool can be used up, because only the gatherer's own tools are spared.
See [Gathering]({% link player-app/gathering.md %}#whose-items-an-attempt-uses).

The **Validation** tab warns about a row that names nothing or counts less than one, which a save would drop.
It also warns about a component or essence the system no longer has.
Such a row stays on the task and can never be covered, so players cannot attempt the task until you fix it.
A component's **Required by** list includes every task that uses it up.

## Time Requirements

Gathering tasks are immediate by default.
The **Duration** card on **Overview** sets how long a task takes, in minutes, hours, days, months and years, in every mode.
Leave every unit at 0 for an immediate task, or press **Clear duration**.
A task with a duration runs as a timed attempt.
The **Time requirements** switch in **Optional features** applies to recipes only, so a gathering task's duration still applies with it off.

A task that came in with an imported crafting system can carry a duration the editor does not write, such as weeks or a fractional count.
The card then warns what was stored and what players wait, and the **Validation** tab warns under **Overview**.
The stored value stays as it is until you change a unit, which rewrites it as whole minutes, hours, days, months and years.
A duration with a negative or non-numeric unit reads **Invalid duration** on the card, the task header, the task list and the inspector, because players cannot start the task.
The **Validation** tab then shows one blocking row under **Overview**, and **Save** stays off until you change a unit or clear the duration.

The attempt starts a run that finishes after that much world time, and the player collects it from the [Journal]({% link player-app/journal.md %}).
A timed attempt opens no roll prompt when it starts, and any roll or check comes when the player collects the run.
Time requirements are separate from the stamina and node limits.
A player sees how long a timed task takes in its panel before attempting it, unless the task is undiscovered in a blind environment.
In a blind environment, the generic gather action can draw a timed task, and a character holds at most one active blind run in each blind environment.

## Failure feedback

The task editor has no field for failure feedback.
A task that came in with an imported crafting system can carry a failure outcome.
It replaces the default failure message with custom text, or runs a macro, when an attempt fails.
Saving the task in the editor keeps it.

## Progressive tasks

In a **Progressive** system, an attempt rolls the system's gathering check, and the task contributes only its steps.
The check's value is spent down the steps in order, and the award mode on the check decides where awarding stops and which of the steps it covers are granted.
See [Progressive award mode]({% link checks/gathering.md %}#progressive-award-mode).
A Progressive task's tab is named **Award steps**, with the number of steps beside it.
There the steps are numbered, and you can reorder them or add a step with **Result**.
Each step costs its component's DC, which is read only there, so select **Edit** on a step to change the DC on the component.
A step also lists the gathering complications its component can fire.
See [Gathering Checks]({% link checks/gathering.md %}) and [Complications]({% link components/complications.md %}).

## Tasks switched off by the upgrade

When a world is upgraded to one mode for each system, a task that does not fit its system's mode is switched off.
It keeps everything authored on it, and nothing is deleted.
[Gathering Settings]({% link gathering/settings.md %}#what-happens-to-an-existing-world) says which tasks convert and which are switched off.

To switch one back on:

1. Open the system's gathering tasks.
A notice counts the switched-off tasks, and **Show it** or **Show them** filters the list to them.
2. Open a task.
Its **Overview** tab opens with a warning that says why it was switched off and what to add.
3. Add what the system's mode needs on **Results**, then save.
4. Switch the task on in **Task Identity**, or with the switch on its row in the list.

The switch stays unavailable until the task's saved results fit the system's mode.
A switched-off task never reaches players, and a run already in progress on it still finishes.

## The Validation tab

The **Validation** tab lists a row for each check the task passes or fails, so you can see why **Save task** is disabled.
A row that carries "Blocks save" stops the save, and the verdict reads "Cannot be saved".
A row that only warns lets the task save, and the verdict reads "Saves with warnings".
Each failing row has a **View** action that opens the tab and field that fixes it.
The **Results** tab also shows a notice with **Review in Validation** while rows are blocking.

These rows block saving.

- A task with no name.
- In a d100 roll system, a task with no drop rule, or a drop rule that is incomplete.
- In a Simple system, a task without exactly one **Success** set, a **Success** set that is empty or incomplete, or a task with more than one **Failure** set.
- In a Routed by check system, a task whose success outcome does not have exactly one matching result set.
- In a Routed by check system, a task whose failure outcome has more than one matching result set, when the gathering check lets failures produce results.
- A currency result whose fixed amount is not a whole number.

These rows warn.

- A Routed by check task whose gathering check defines no outcomes.
- A d100 roll task that uses the same component on more than one drop rule, when the system's Rewards rule may award only one of them.
- A d100 roll task with a drop rule that is never granted at its set chance, because whenever it hits the Rewards rule keeps another rule, such as a rarer rule ranked below a commoner one, or the later of two rules with the same chance.
  The warning names the rule, or counts the rules when there are several, and **View** opens the first of them.
  It reads each rule at its set chance, with the task's own modifier and the system's failure rule, so a condition or character modifier can change it during a real attempt.
  Move the rule higher, or change its chance.
- A task with a currency result that can't be paid, because currency is off for the system or its unit is no longer in the world.
  The warning names the result set, and **View** opens the row.
  No attempt can start until you turn currency back on, add the unit back, or remove the row.
