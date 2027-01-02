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
The tab takes the mode's name and icon and shows a count: **Results** in a Simple or Routed by check system, **Drops** in a d100 roll system and **Award steps** in a Progressive one.
6. In a d100 roll system that can fail an attempt, open **Failure** to say what a failed attempt awards.
7. Open **Validation** to see anything that blocks saving, then select **Save task**.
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
A failed d100 attempt awards no drop rule.
What it awards instead is set on the task's **Failure** tab, described under [Set what a failed d100 attempt awards](#set-what-a-failed-d100-attempt-awards).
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
Open a rule with its chevron to edit its chance modifiers in the row, described under [Add chance modifiers to a rule](#add-chance-modifiers-to-a-rule).
An opened rule ends with **Duplicate rule**, which places a copy, modifiers included, after it.
A rolled amount is rolled once when the rule is awarded, against the gathering character, and a task whose expression that character cannot roll is refused before it starts.

### Write a rolled amount

A rule's amount is **Fixed** or **Rolled**.

1. Choose **Rolled** in the rule's row.
2. Type a dice expression in its field, such as `1d4 + 1` or `2d6 + @abilities.str.mod`.
   The `@` values read the gathering character's data.
3. Save the task.

The row says when an expression cannot be rolled, or can never total more than zero.
A rule set to **Rolled** with nothing typed says **A rolled amount needs a roll.**, and **Validation** lists it as blocking until you type a roll or choose **Fixed**.
A total of zero awards nothing for that attempt.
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

### Add chance modifiers to a rule

A modifier changes the rule's chance for the attempts it fits, without changing the chance you set.
Open the rule with its chevron to see **Chance modifiers**.

1. For a condition, use the **Time modifiers**, **Weather modifiers** or **Biome modifiers** card.
Pick the condition in the card's picker, select **Add modifier**, and type its value.
Under **Additive (percentage points)** the value is points added to the chance, and under **Multiplicative (scale by percentage)** it is a percentage that scales it.
The system's **Modifier mode** setting decides which, and no single modifier can choose differently.
2. For the character, search **Character modifiers** for a modifier from the world's library and add it.
Choose whether it is **Positive** or **Negative**, and optionally give it **Min** and **Max** bounds.
Switch **Override?** on to write an expression for this rule alone in place of the library's.
3. Save the task.

{% include screenshot.html case="manager-gathering-task-drop-modifiers-normal" caption="A drop rule opened to its chance modifiers." %}

{% include screenshot.html case="manager-gathering-task-drop-character-modifier-attached" caption="A character modifier attached to a rule, with its Positive or Negative choice, bounds and override." %}

While the world has no character modifiers, the search says to add one to the library first.
See [Modifiers]({% link world/rules/modifiers.md %}) for the library.
The row's count reads how many modifiers the rule carries.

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

## Set what a failed d100 attempt awards

A d100 attempt fails when the system's failure rule fails the face it rolled, when a check trigger fails it, or when an event fails it and **Event outcome** is **Gathering fails**.
A failed attempt reads no drop rule, and its events still roll.
The failure rule and the triggers are set on **Checks** > **Gathering**.
See [Gathering Checks]({% link checks/gathering.md %}).

The **Failure** tab sits after **Drops** while the system can fail an attempt one of those ways, and it carries a count of the Failure set's results and the events tied to failing.
A system that can never fail a d100 attempt draws no **Failure** tab.

1. Open the **Failure** tab.
Its callout says how an attempt fails here, with **Open the check** to change it.
2. Under **On a failed attempt**, choose **Result** to add what a failure awards.
A result is a component or, while the system takes part in currency, a coin, as under [Currency results](#currency-results).
3. Optionally, under **Events on failure**, choose **Add event** and pick an event the system has.
Each event can be tied once.
Choose **Always happens** to make a failure bring it every time, or **Chance** to shift its chance by a signed number, read under the system's **Modifier mode**.
The tie applies where the environment offers that event.
4. Save the task.

{% include screenshot.html case="manager-gathering-task-editor-d100-failure-tab-1280" caption="A d100 task's Failure tab, with its Failure set, and in the column what a failed roll does." %}

A failed attempt awards the **Failure** set in place of any drop, but only while **Award gathering results on failure?** is on under **Gathering** > **Settings** > **Rules**.
While it is off, the tab says a failed attempt awards nothing, and a **Failure** set the task already holds, such as one it kept from Simple, stays listed and awards nothing.
A task with no **Failure** set awards nothing on a failure.
Removing the set's last result removes the set.

**Events on failure** is offered only where the failure rule or a failing trigger can fail the attempt, because a failure an event causes changes no other event.
A system that fails only through events says so in its place, and the tab offers only to remove ties the task holds.

When the system can no longer fail a d100 attempt, a **Failure** set or tie the task holds is never read.
The **Drops** tab then warns, and one action removes the set and every tie.
While **Award gathering results on failure?** is on, every attempt still checks that set.
If a row in it can't be awarded, such as a coin that can't be paid or an amount that can't be rolled, **Failure results stop every attempt** says so and no attempt can start until you remove the failure results.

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
A **Rolled** amount with nothing typed blocks saving the task, and **Validation** lists it on its set.

### What players get

The character who gathered receives every result of the set the attempt awards, except a [choice](#results-the-player-chooses), which awards only the alternatives that are picked or rolled.
A rolled amount is rolled once, when the attempt is awarded.
Players see what a task can award on its card in the [Gathering window]({% link player-app/gathering.md %}), and the chat card and the Journal list what an attempt brought back.
A task with no set to award, or a failing Routed outcome with none assigned, awards nothing.
A Routed success outcome with none assigned is refused before anything is spent.
A Routed success outcome assigned to a set with no results awards nothing; **Validation** warns about it, naming the outcome and the set, and the task still saves.

### Currency results

A Simple task's sets, a Routed task's sets and a d100 task's **Failure** set can pay a currency as well as components.
Choose **Result**, then **Currency**, and pick a unit; the choice is offered while currency is turned on for the system and the world has a currency unit.
See [Currency]({% link world/rules/currency.md %}).
A d100 drop rule and a Progressive step award components only.
A fixed amount must be whole, and a rolled amount is rolled once, when the attempt is awarded.

The coin is credited to the character who gathered, never to a companion or party member who paid for the attempt.
The player's task card lists it with the components, such as **Gold** and **25 gp**, the chat card lists it under what was gathered, and the Journal's history lists it as a reward.
A hidden (blind) task never names the coin, to the player or in chat.

{% include screenshot.html case="manager-gathering-task-simple-currency-1280" caption="A Simple task's Success and Failure sets, each paying a coin beside a component." %}

If currency is turned off for the system, or its unit is removed from the world, a task that still pays it can't be attempted.
The row stays in its set, read-only while currency is off, and the **Validation** tab warns about it.
Switch **Currency** back on under **Optional features** in **System Overview**, add the coin back under **World** > **Currency**, or remove the row.

### Results the player chooses {#results-the-player-chooses}

A result can be a choice between several alternatives, so one attempt awards one of them, or up to a set number.
Crafting writes the same choice, so [Rewards the Player Chooses]({% link crafting/recipes/index.md %}#rewards-the-player-chooses) explains the group's settings, the **Selection** roll and the **Validation** checks, and this page only says where gathering differs.

**Where a choice can be.**
A choice can be in a Simple task's **Success** set, in its **Failure** set while the system's check is on, in any set of a Routed by check task, and in a d100 task's **Failure** set.
A d100 drop rule and a Progressive step cannot hold one, and offer no **or…**.
Each alternative is a component or, while the system takes part in currency, a coin.
An alternative cannot teach a recipe, and cannot be an **All of** reward.
A choice counts as one result in a set's count and badges.

**Make one.**

1. Open the tab that holds the set: **Results**, or **Failure** for a d100 task.
The tab's help line ends "Use a result’s “or…” to turn it into a choice, picked by the player or drawn by a roll."
2. Choose **or…** on a result row.
The row becomes a choice with a second, empty alternative, and **Alternative** adds more.
3. In the choice's header, set how many it awards with **Any one of** or **Up to N of**, and set **Who chooses** to **Player chooses** or **Rolled**.
4. Save the task.

An incomplete choice, one whose rolled ranges overlap, or one with an alternative that cannot be awarded, is listed on the **Validation** tab and blocks **Save task**.
On a d100 task, the column beside the results words a choice as "choice of 2 · player picks", "choice of 2 · rolled", "up to 2 of 3 · player picks" or "up to 2 of 3 · rolled".
Try a roll draws and picks nothing from a choice, so it only names it.
In the task library, a task whose set holds one shows a **Choice** chip in the inspector.
Duplicating, exporting and importing a task keeps its choices whole.

**When a roll decides.**
A rolled choice is drawn when the attempt is awarded, and what it draws is awarded with the rest of the set, so the player has nothing to pick.
A timed attempt draws when it matures, never when it starts.
The chat card and the Journal list what was drawn as ordinary results.

**When the player picks.**
A choice the player makes awards nothing at the attempt and waits on the run.
Until it is made, the run is owed a pick.
A timed attempt owes its pick from the moment it matures.
A choice in a **Failure** set, or in a set a failing Routed outcome awards, waits only when the attempt fails and the system lets a failed attempt award results.
An attempt that a broken tool fails, under **Tool breakage** set to **Attempt fails on break**, awards and owes nothing.

**What players see.**

- On the task, a choice reads as one entry, "You choose one of…" or "You choose up to 2 of…", with its alternatives' names beside it and no amounts.
A rolled choice reads "One of these, by roll" or "Up to 2 of these, by roll".
The **How players see it** panel in the task editor reads it the same way.
- In a hidden (blind) place, the task says nothing about a choice, or its alternatives, before the attempt, and a task with nothing else to show reads as any other does.
The player still picks, in the Journal, where the alternatives are named for the character's owner or a GM.
- In the Gathering window, a notice under the task's header reads "A reward awaits your choice" and "Pick it there to claim it." with **Open in Journal**, while a finished run of that task owes a pick.
It clears when every pick is made, and a hidden place's run, which names no task, shows none.
- In chat, the card lists last "A reward is waiting to be chosen in the Journal", and it stays once the pick is made, so the attempt never reads as having found nothing.
A card that hides its facts does not show the line.
- In the Journal, the run is listed under **Active**, whatever its status, with "Choose your reward" for the character's owner or a GM and "Reward pending" for anyone else.
It cannot be hidden until the pick is made.
The character's owner or a GM picks there, and the reward goes to the character who gathered, whoever picks.
See [Choose a reward]({% link player-app/journal.md %}#choose-a-reward) for the pick itself.
Once it is made, the run's record lists what the pick gave beside what the attempt awarded.
A hidden place's run record names no award, and that includes the pick.

**A coin as an alternative.**
A coin that is picked or drawn is credited as a currency result is, to the character who gathered, and never to a companion or party member who paid for the attempt.

**If the choice is never made.**
Deleting an environment or a crafting system removes the character's runs there, waiting or finished, and awards nothing for a pick they still owed.
When only the environment is deleted, a finished run that still owed a pick stays in the Journal, with its pick settled as forfeited.
Deleting a task removes no runs, so a pick it still owes can still be made.
An alternative that can no longer be awarded, such as a component or coin that no longer exists, cannot be picked, and the Journal lists it as disabled with the reason.
When nothing in a choice can be awarded, **Close without a reward** settles the choice with nothing awarded.

## Routed Result Selection

A task uses these rules when its system's gathering mode is **Routed by check**.

Tasks do not carry their own roll.
They are resolved by the system's gathering check, which sits on **Checks** > **Gathering**.
See [Gathering Checks]({% link checks/gathering.md %}).
The check rolls and produces an outcome, and the task awards the result set that outcome is assigned to.
Set names do not decide anything: renaming a set or an outcome keeps every assignment.
The **Results by outcome** list on the **Results** tab shows each of the check's outcomes, its band and the set it is assigned to.

{% include screenshot.html case="manager-gathering-task-routed-mapped-1280" caption="A Routed by check task's Results tab, with each outcome and the result set it awards." %}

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
- A set no outcome is assigned to says **No outcome awards it**, and a set that several outcomes share says how many, because editing its results changes what each of them awards.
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

## What a failed attempt awards

What a failure brings back depends on the mode.

- **Simple** awards the **Failure** set when the gathering check is on and results on failure are on, and nothing otherwise.
While the check is off, nothing can fail.
- **Routed by check** awards the result set a failing outcome is assigned to, while **Map failure tiers** is on, and nothing otherwise.
- **d100 roll** awards the **Failure** set while results on failure are on, and nothing otherwise.
- **Progressive** has no failure result.
An attempt awards the steps its roll reaches, and an attempt that an event fails awards nothing.

In every mode, an attempt that a broken tool failed awards nothing.

**Map failure tiers** and both **Award gathering results on failure?** switches are one setting, so see [Gathering Rules]({% link gathering/settings.md %}#rules-for-each-mode).
A player sees "Gathering failed and brought back only its failure results" when a failure awarded something, and "Gathering produced no results" when it did not.
The check's **On failure** card sets how much stamina and which node a failed attempt still spends.
See [What a failed attempt spends]({% link checks/gathering.md %}#what-a-failed-attempt-spends).

## Try a roll

The task editor can roll a draft for you before you save it.
A Routed task's **Results** tab, a d100 task's **Drops** tab and a Progressive task's **Award steps** tab keep a column on the right with **How players see it** and **Try a roll**.
A Simple task has no roll to try.

1. Under **Try a roll**, pick a character in **Preview as**, or leave **No actor**.
2. Select **Roll**.

{% include screenshot.html case="manager-gathering-task-routed-try-success-1280" caption="Try a roll on a Routed by check task, showing the outcome reached and the result set it awards." %}

The roll uses your unsaved edits and the system's own rules, with the modifiers of the character you picked.
Nothing is spent, awarded or saved, and the roll is dropped as soon as you change the draft, the mode, the check or the character.

It rolls in no place, so it never draws an event and never applies a place modifier, the weather or the time of day.
A d100 roll reads each drop rule's chance before place, weather and time of day, so a player's chance at the table can differ.

If a player's attempt would be refused before it costs anything, the roll says so in the engine's words and shows no total.
That covers an amount of 0, an amount the character can't roll, and currency the world can't pay.
The **Checks** > **Gathering** roll tester does not make that test.

- **In a Routed by check system**, the column also shows **What each outcome yields** under the player's card, before **Try a roll**.
It lists one entry for each outcome of the check, in the check's order, each with its band and the results a player gets from it, drawn as the player's own list draws them.
A failing outcome yields nothing while results on failure are off, and then reads **Awards nothing.**
An outcome that is refused reads **Needs setup.**
A warning under the list says why, naming the outcomes, once for each cause.
For a success outcome no set lists, it reads "An attempt that lands on {name} is refused until it has a result set of its own."
For an outcome that several sets list, it reads "An attempt that lands on {name} is refused because several result sets are assigned to it."
That sentence then says to keep one, or one for each.
With several outcomes, each sentence names them all.
A count check's **Botch** entry copies its lowest outcome, so it is never named: fix that outcome.
The roll shows the outcome it reached and the result sets awarded, marked **Granted** or **Failed**.
A success outcome assigned to no set, or any outcome assigned to several, reads **Refused** and awards **Nothing**, because a player's attempt is refused too.
A failing outcome assigned to no set reads **Failed** and awards **Nothing**.
- **In a d100 roll system**, one d100 face is read by every drop rule, and the roll's total is that face.
Under **Chances** each drop rule is one row, with its whole name, its chance at the end and a bar under it.
Before a roll the chance is the rule's own, before place, weather, time of day and character.
After a roll it is the picked character's, and the row adds **Granted**, **Not kept** or **Missed** and the least face that hits it, such as "hits on 21+".
**Not kept** is a rule that hit but that the **Rewards** rule did not keep.
A note counts those, and says when a trigger moved the roll, which changes where a rule hits but not the chance shown.
Where the failure rule caps a chance, a line says why, such as a natural 1 failing so no chance reads above 99%.
A failed roll reads no rule and says why: the natural 1, the face under the failure rule's bar, or a trigger.
It also says what the failure awards, with each amount, coin and rolled formula, or that it awards nothing.

{% include screenshot.html case="manager-gathering-task-d100-rail-rolled-1280" caption="A d100 task's Drops tab after a roll, with each drop rule's verdict and the face that hits it." %}

- **In a Progressive system**, the roll lists the award steps in the order the total is spent down them, each with its component, its DC and **Reached at ≥** the least total that reaches it.
After a roll each step reads **Granted**, **Partial**, **Skipped** or **Not reached**, and a line marks where the total ran out.
**Skipped** is a step the total covered but the award mode did not grant, as **Award the highest step only** leaves the cheaper steps.
Under each step, every complication its component can fire reads **Fires**, **Clear** or **Undecided**.
**Undecided** is a complication whose other conditions are met but which rolls its own dice to decide whether it fires, and those dice are rolled only when a real attempt commits.
While the gathering rules switch component complications off, none of them fires, and the roll says so.
The roll spends the steps in the order you authored them, because no player's order goes with a draft.
A step with no DC of 1 or more reads **No DC**, and the roll says to set one on that component first, because Save is blocked and a player's attempt is refused.
A task with no step says it can't be saved or attempted until you add one.

The **Failure** tab rolls nothing.
Its column starts with **A failed roll**: what fails the attempt, what a failure awards, or **Nothing** and why, and each tied event.
A forced event reads **Always** with its own chance beside it, a chance shift reads as its chance before and after, and an event that is switched off is listed as off.
A tie works only where a place offers its event, and the column says so.
The failed-attempt card follows, under **How players see it**, with the caption "What a failed attempt costs and gives under this system's failure rules."
It shows the task's picture and name, then chips for how long the task takes, or **Immediate**, the stamina a failed attempt finally spends of the task's own stamina cost, while stamina is on and the task costs any, and **Node spent** or **Node kept** while the task draws from a node pool.
Both chips are what the system's failure rules charge before any check trigger.
The stamina is the task's cost with no character's modifiers, because the preview has no character.
A node is spent only from a pool taken on start under rules that spend it, and a pool taken on success keeps its node on every failure.
Under **Fails on** it names the failure rule, **An event** where an event fails the attempt, and **A tool breaks** where the task needs a tool and the rules fail an attempt whose tool breaks, in the words a player would read.
Where only a check trigger fails the attempt, it draws no **Fails on** part.
It never names a check trigger, because no player screen does.
Next is **On a fail**, the same entry the player's list shows, with the Failure set's results or **Awards nothing.** while results on failure are off.
Under **Events** it names each event a forced tie makes certain, marked **Certain**, and only counts the chance ties that may still fire, plus each event a failing check trigger forces, as "An event may also fire." or "{count} events may also fire."
A closing note says what the system's rules charge of the stamina and the node.
It adds "Some failed rolls change these costs." where a failing check trigger changes stamina or the node, naming no trigger, and "It still uses up what it consumes." where the task uses up items.
The card is for you: no player screen changes.
It previews no character, so a character's stamina modifiers can change the real cost.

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

## Let biomes help or hinder the check

A task that rolls a check can let the biomes of the place it is attempted in change that check.
This applies to a Simple task whose check is on, to a Routed by check task and to a Progressive task.
A d100 roll task never reads it, because its biome modifiers are chance modifiers on each drop rule.
Under **d100 roll** the **Biomes** card says that per-biome chance modifiers live on each drop rule.

The **Biomes** card is then titled "Biomes and biome modifiers", and each biome you list has a **Roll** field.
Leave **Roll** blank for a biome that should only decide where the task is found.

- **Roll** is a number or a dice expression, such as `1d4` or `1d4 + @abilities.con.mod`.
It may read values from the character who gathers.
A positive **Roll** helps the check and a negative one hinders it.
In a place with that biome the **Roll** is rolled once, when the check rolls, and the total joins the check.
Under a roll-over check it is added to the roll, under a roll-under check it moves the target, and a count check reads it on its pool or threshold.
- **DC** shifts the task's DC in a place with that biome, from −30 to +30.
A positive shift makes the attempt harder and a negative one makes it easier.
Beside the stepper the row shows the DC it reaches, such as "→ DC 13".
Only a Routed by check task whose outcome tiers are offsets from the task's own DC, and whose check rolls a total that has to beat it, draws the stepper, because only that check reads a shift.
Its tier bands are measured from the shifted DC in each place.

Leaving a **Roll** blank or a **DC** at 0 stores nothing for that biome.
A biome with neither is dropped from the card's terms, and removing a biome removes its **Roll** and **DC** with it.
A **DC** the check does not read is kept, and once one is stored a muted line under the rows says why it is not used.
The line reads "DC shifts are kept but not used: only a Routed check with relative tiers reads them." in Simple and Progressive.
It reads "DC shifts are kept but not used with fixed roll bands." when the Routed check has fixed bands.
It reads "DC shifts are kept but not used, as this system's check reads no task's DC." when the system's check uses one DC for every attempt.
It reads "DC shifts are kept but not used: only a check that rolls a total over a DC reads them." for a check that rolls no total over a DC.
Under a Simple task whose check is switched off, a single line counts the biomes whose **Roll** or **DC** is kept but not used while the check is off.
The values come back into use when the check is switched on.

When a place has several of the task's biomes, their rolls combine under the system's **Biome modifiers** rule.
The card names the rule in a caption, and [Gathering settings]({% link gathering/settings.md %}#gathering-rules) explains each choice.
Every **Roll** is rolled first, and the totals combine afterwards.
The DC shifts combine under the same rule.
With **Strongest of each**, the largest bonus and the largest penalty both count, so +7, +3 and −10 become −3.
With **Cumulative**, they all add up.
With **Dominant biome**, the one with the largest effect wins, so +7, +3 and −10 become −10.
For a DC shift, remember that a positive value is a penalty.

A **Roll** that Foundry cannot read as a dice expression shows a warning on the **Validation** tab, and **View** focuses that **Roll**.
The warning does not stop **Save task**.
A player's attempt in a place with that biome is refused instead, before anything is spent.
An attempt is also refused before anything is spent when a **Roll** reads a value the attempting character does not have.
A **Roll** that rolls no finite total refuses the check when it rolls, and this includes a timed attempt that has already started.
Try a roll draws no place, so it never applies a biome's **Roll** or **DC**.

Players never see a **Roll** or its number.
See [Gathering]({% link player-app/gathering.md %}#biomes-that-help-or-hinder-the-check) for what they read.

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
It opens with a sentence that says how the system's award mode spends the check's value.
There the steps are numbered, and you can reorder them or add a step with **Add award step**.
Each pick adds a new step, so a component can appear more than once to award several of it.
Each step costs its component's DC, which is read only there, so select **Edit** on a step to change the DC on the component.
Each step also shows **Reached at ≥** the total the check must reach to award it, under the system's award mode and its comparison.
A step whose component has no DC of 1 or more reads **No DC**, and the task can't be saved until it has one.
A task with no step can't be saved either.
A step also lists the gathering complications its component can fire.
A task that still holds several result sets from another mode shows them as result sets: Progressive spends one, so no attempt can start until you remove the others.

**Allow player result re-ordering** is on by default.
While it is on, players may re-order the steps to change which awards they reach first.
Switch it off to keep the order fixed, and save the task.

A step whose component has no DC of 1 or more blocks saving, and it also stops every attempt at a task that holds one, so the player's list marks such a task blocked.
A task whose result sets from another mode number more than one is refused the same way until you remove the extras.

### What players see and get

A player who selects a Progressive task sees **Award steps**: each step with its component, its DC and **Reached at ≥** the least check total that reaches it.
A step with no DC reads **No DC**.
A step whose component can fire a complication shows under it what could go wrong, whether the step is granted or missed.
A hidden (blind) environment shows no steps, even for a task the player has discovered there.

Where **Allow player result re-ordering** is on, a player can drag a step, or use its arrows or the keyboard, to put it earlier or later.
**Reached at ≥** is worked out again for the new order.
The order is remembered for that player, not their character, and applies to that task in every environment.
**Attempt** then spends the roll down the steps in the order the list shows, so a player decides which awards the total reaches first.
A change that can't be saved is undone and announced, and the attempt does not start.
Where re-ordering is off, the steps show no grips or arrows and read "Order set by your GM."
Turning it off while a run is in progress leaves that run in the order it started with.

### Events in a Progressive system

A Progressive attempt rolls the environment's events when the system's **Roll events** switch is on, as every other mode does.
The system's **Events**, **Event outcome** and **Event visibility** rules apply.
An event that fails the attempt grants no step.
Under **Award the highest step only**, a step the total covered but did not grant fires none of its complications.
See [Gathering Rules]({% link gathering/settings.md %}#gathering-rules) for the switch.

See [Gathering Checks]({% link checks/gathering.md %}) and [Complications]({% link components/complications.md %}).

## Tasks switched off by the upgrade

When a world is upgraded to one mode for each system, a task that does not fit its system's mode is switched off.
It keeps everything authored on it, and nothing is deleted.
A **Failure** set it kept from another mode is read wherever the system's mode uses one: on **Results** in a Simple system, and on the **Failure** tab in a d100 roll system.
In a Routed by check system, or a Simple one with its check off, it is shown as a notice with **Remove Failure set**.
In a d100 roll system that can't fail an attempt, the **Drops** tab warns and offers **Remove failure results**.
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

## What an upgrade changes in tasks

A task keeps everything authored on it when a world upgrades, and a task that does not fit its system's mode is switched off as described above.
One change to results comes with the upgrade.

In a **Routed by check** system, a result set was once matched to a check outcome by its name.
Each outcome is now assigned to the sets that were named after it, so every task awards what it did before.
A set named after no outcome is assigned none and is never awarded, and an outcome with several sets named after it is assigned to all of them and is still refused.
Fabricate lists both after the upgrade, and the task's **Results** tab says which set or outcome needs an assignment.
The name no longer decides anything, so you can rename or blank it.

## The Validation tab

The **Validation** tab lists a row for each check the task passes or fails, so you can see why **Save task** is disabled.
A row that carries "Blocks save" stops the save, and the verdict reads "Cannot be saved".
A row that only warns lets the task save, and the verdict reads "Saves with warnings".
Each failing row has a **View** action that opens the tab and field that fixes it.
The results tab, under whichever name the mode gives it, also shows a notice with **Review in Validation** while rows are blocking.

These rows block saving.

- A task with no name.
- In a d100 roll system, a task with no drop rule, or a drop rule that is incomplete.
- In a Simple system, a task without exactly one **Success** set, a **Success** set that is empty or incomplete, or a task with more than one **Failure** set.
- In a d100 roll system, a task with more than one **Failure** set, or a **Failure** set result whose amount is not a positive number.
- In a Routed by check system, a task whose success outcome does not have exactly one matching result set.
- In a Routed by check system, a task whose failure outcome has more than one matching result set, when the gathering check lets failures produce results.
- A result whose amount is not a positive number, or a result with no component.
- A currency result whose fixed amount is not a whole number.

A result that would be refused when a player starts, such as an amount that can't be rolled, also stops the attempt.
Use **Try a roll** to see it in a Routed by check or d100 roll task.

These rows warn.

- A Routed by check task whose gathering check defines no outcomes, or one that has an outcome with no name.
- A d100 roll task whose system can never fail an attempt but which holds a **Failure** set or events on failure, which are never read.
- A d100 roll task with an event on failure the system no longer has.
- A d100 roll task that uses the same component on more than one drop rule, when the system's Rewards rule may award only one of them.
- A d100 roll task with a drop rule that is never granted at its set chance, because whenever it hits the Rewards rule keeps another rule, such as a rarer rule ranked below a commoner one, or the later of two rules with the same chance.
  The warning names the rule, or counts the rules when there are several, and **View** opens the first of them.
  It reads each rule at its set chance, with the task's own modifier and the system's failure rule, so a condition or character modifier can change it during a real attempt.
  Move the rule higher, or change its chance.
- A task with a currency result that can't be paid, because currency is off for the system or its unit is no longer in the world.
  The warning names the result set, and **View** opens the row.
  No attempt can start until you turn currency back on, add the unit back, or remove the row.
