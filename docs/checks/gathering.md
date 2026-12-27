---
layout: default
title: Gathering
parent: Checks
nav_order: 3
---

# Gathering Checks

{: .note }
> **Checks › Gathering** appears only while the **Gathering** feature is switched on for the system.

A system has one gathering check, authored beside the crafting and salvage checks.
Individual gathering tasks do not carry their own check.

## What the check decides

In a system whose gathering mode is **Routed by check**, this check resolves every task.
The check rolls and produces an outcome, and the task awards the result set that outcome is assigned to.
See [Routed Result Selection]({% link gathering/tasks.md %}#routed-result-selection).

A **Routed by check** system with no gathering check roll formula reports a setup problem for the GM to fix and does not resolve.
The system's mode, set under **Gathering** > **Settings**, decides whether this check rolls at all.
See [How a task resolves]({% link gathering/tasks.md %}#how-a-task-resolves).

A **Progressive** system also rolls this check.
See [Progressive tasks]({% link gathering/tasks.md %}#progressive-tasks).

If Foundry cannot read the roll formula, for example because a bracket is missing, no attempt can start and nothing is spent.
Correct the formula to let players gather again.

## If the check is off

Every mode except **Simple** needs the gathering check.
While it is off, no gathering task in the system can be attempted, and the system's validation reports a blocking issue.
A **Simple** system rolls its own check only when the check is on and has a roll formula.
A pass awards the task's result set, and a failure awards its **Failure** set if the task has one and **On failure** allows it.
With the check on but no formula, an attempt awards with no roll, and the system's validation shows a warning.
A **d100 roll** system's check is locked on once it is saved on.
If it was saved off, the check's page offers to turn it on.
Turn it on here to let players gather again.
A system that became **Simple** in the upgrade has its check off on purpose.
Its page reads **The gathering check is off** and offers to turn it on.

## What you can author today

In a **d100 roll** system, each attempt rolls one d100, and every drop rule on the task is read against that one roll.
There is no formula and no DC, and each drop rule's chance is set on its task.
**Checks › Gathering** › **The roll** sets two things, and **Save checks** writes both:

- **Failure rule** says which faces fail the attempt outright, before any drop rule is read.
  **None** fails no face, **Natural 1** fails a rolled 1, and **Below a number** fails every face below the number you set, from 2 to 99.
  The rule reads the face the d100 shows, so no bonus or modifier rescues a failing face.
  A task with no drop rules rolls no d100, so no face can fail it.
  A failed attempt awards no drop rule, and its events still roll.
  **On failure** says whether it awards the task's **Failure** set, as **Award gathering results on failure?** under **Gathering** > **Settings** > **Rules** sets.
  A drop rule's listed chance counts the failing faces, so a 100% drop under **Natural 1** lists 99%.
  A system made in the manager starts with **Natural 1**; any other system starts with **None**.
- **Modifier mode** sets the units a drop rule's character modifier shifts its chance in.
  It is the same setting as **Modifier mode** under **Gathering** > **Settings** > **Rules**, and a change on either page shows on the other.

**Outcomes** lists each task's odds at the chances set on its drop rules, under the failure rule and the system's **Rewards** setting.
Conditions and character modifiers are not included.
A task from an older world or an import can carry its own flat bonus or penalty to the roll, and the odds include it.

- **No drop** is the chance an attempt awards no drop rule, a failed attempt included whatever its **Failure** set awards, and the task likeliest to award no drop comes first.
- **Drops** is how many drop rules one attempt awards on average, not how many items, and **Expected haul** draws it against the best task.
- **Rarest** names the task's least likely drop rule, the first one on a tie.
- **Its chance** is how often that rule drops, so a 100% drop rule under **Natural 1** reads 99%.

A task with no drop rules shows a dash in **Rarest** and **Its chance**.
**Chance spread** counts each rule at the chance set on it, before the failure rule.
A drop rule set to 0% is not counted.
With no gathering task yet, the table opens the gathering tasks instead.

Each of the other three sections says what it means for a d100 roll:

- **Triggers** on a d100 roll read the face it rolled, and you add and edit them on **Triggers** as in any mode; the failure rule is set on **The roll**.
  A trigger that fires can raise or lower every drop rule's chance by a number of points on that attempt, or fail the attempt.
  The points are added to the chance whatever **Modifier mode** says, and a rule at 0% is left as it is.
  It can also break Tools, force an event and change stamina or the node, as any gathering trigger can.
  Events and the failure rule read the face as rolled.
- **Modifiers** do not apply to a d100 roll, which has no formula.
  A drop rule's character modifier, set on its task, shifts that rule's chance, in the units **Modifier mode** sets on **The roll**.
  Check modifiers you selected are kept, and apply again in **Routed by check** or **Progressive**.
- **On failure**: a d100 attempt fails when its roll lands on a face the failure rule fails, when a trigger fails it, or when an event is set to fail it.

A run's history names the face that failed it and the rule or trigger it failed under, but not which trigger.
A timed run keeps the failure rule it started under.

To write your own check, choose **Simple**, **Routed by check** or **Progressive** under **Gathering** > **Settings**.

{% include screenshot.html case="manager-checks-gathering" caption="The roll in a d100 roll system, with its failure rule and Modifier mode." %}

## Author the check

In a **Simple** system the check is optional.
Turn it on with the switch at the top of the right rail, then set its formula on **The roll**.
The roll is measured against the check's DC, which a task's difficulty tier or its own **Task DC** replaces unless the system uses **One DC for every attempt**.
**Outcomes** shows the two results: a pass awards the task's **Success** set, and a failure awards its **Failure** set while results on failure are on.
Results on failure are set by **Award gathering results on failure?** under **Gathering** > **Settings** > **Rules**, which **On failure** names and opens with **Settings › Rules**.
Each task's **Results** tab then shows a **Success** set and, while results on failure are on, a **Failure** set.

Where a system's mode lets you edit the gathering check, the page has the same five sections as the Crafting page, which are **The roll**, **Outcomes**, **Triggers**, **Modifiers** and **On failure**.
They behave the same way.
See [The Checks screen]({% link checks/index.md %}#the-checks-screen) for the editor, and [Check modifiers]({% link checks/index.md %}#check-modifiers) for the named-modifier library that all three activities choose from.

A gathering check's triggers can also test two things a crafting or salvage trigger cannot.
The margin is how far the roll beat the DC, or the character's own value when the roll is measured against that, and it is negative when the roll fell short.
On a Routed check it is measured from the check's DC, not from the tier the roll landed on, so it can differ from the margin the Journal shows.
The applied modifier is how much the check's library modifiers helped the roll in total, so a penalty reads as a negative number.
It counts their rolled dice but not Tools, a situational bonus or advantage.
A Progressive check and Routed fixed bands have no margin, and a check that counts successes has neither number.
A condition on a number the check does not have never matches, even with **is not**.
**Triggers** offers both as **the margin** and **the applied modifier**, and turns off any the check cannot read, saying why.
Fabricate never sends either number to players as a trigger fact, though an open roll still shows its own modifiers and total.

Each trigger also has an **And in the world** step: it can force an event, refund or change the attempt's stamina, and use up a unit of the node.
An effect your system has switched off says so and does nothing.
Events come from **Gathering › Events**; until you add one there, the event list is turned off.
**Add a common trigger** offers a natural fail and success on the roll's die and three "bad roll" triggers, a bad roll being that die's worst tenth of faces.
The tools one appears only under **Check-driven** breakage.
**Roll a test gathering check** in the rail runs one real attempt for the character in **Preview as**, at the **Task** and **Environment** you pick there, with your unsaved changes, and changes nothing in the world.
It reads the chosen task's own DC, or for **Progressive** its own order of result difficulties, as a real attempt does.
It shows what the attempt awarded, what it cost in stamina and the node, each event it drew, and on d100 each drop rule's chance and whether it hit.
If the attempt cannot resolve, for example because a success outcome is assigned to no result set, the rail says why instead.
Each trigger that attempt fired is marked **Fired**; changing the check clears the marks until you roll again.
The test does not break tools, and a modifier's macro runs just as it does in a real attempt.

- Set **Which way is better** to **Lower is better**, or **What the roll is measured against** to **Character value**, to grade a roll under a target or against the gathering character's own value instead of a fixed DC.
A task can set its own on its **Task target** or **Task adjustment** card.
See [Roll-under and character-value checks]({% link checks/crafting.md %}#roll-under-and-character-value-checks).
- Set the check to **Count successes** to roll a dice pool and count the qualifying dice instead of adding them up.
A task can set its own on its **Task successes needed** card.
A counting check can also let a player buy additional dice.
See [Success-counting checks]({% link checks/crafting.md %}#success-counting-checks) and [Additional dice]({% link checks/crafting.md %}#additional-dice).

## What a failed attempt spends

**On failure** sets what a failed attempt still costs, in every mode.
**Save checks** writes both settings.

- **Stamina spent on a failed attempt** chooses **Full cost**, **Half, rounded up** or **Nothing spent** of the task's stamina cost.
  The attempt is charged its full cost when it starts, and a failed one is given back the part this setting returns.
- **A failed attempt still depletes the node**, while on, lets a failed attempt use up the unit a task takes at the start.
  While off, a failed attempt leaves the node as it was.
  A task that takes its unit only on success never spends one on a failure.

Both apply to every failed attempt, whether the roll, an event or a breaking tool failed it.
A cancelled run gets nothing back, and a run already in progress keeps the cost it started under.
A system made in the manager starts with **Full cost** and **A failed attempt still depletes the node** off.
A system imported, duplicated or made through the API stores neither, and reads **Full cost** with the node depleted.
While stamina or resource nodes are turned off for the system, **On failure** says so in place of the setting, and **Settings › Economy** opens where they are turned on.
The setting is kept, and the note names it when it is not a new system's.
Tool breakage is set on each tool, under **Tool Rules**.

## One DC for every attempt

A **Simple** or **Routed by check** system chooses where its difficulty comes from, at the top of the **Difficulty** card on **The roll**.
Gathering has no **How the number is set** choice, because no macro sets a gathering DC: the number is the one you type.

- **From the task’s difficulty** is the default.
  A task picks one of the check's **Task difficulty tiers** on its **Task DC** card under **From a difficulty tier**, or writes its own number in **Own DC** under **Override** (or in **DC** when the check has no tiers), which replaces the tier's, as a tier replaces the check's DC, target, adjustment or successes needed.
  A task's own number is read before its tier, and the check's own number is the **Default DC** for a task with neither.
- **One DC for every attempt** uses the check's own number, the **System DC**, for every task.
  The check ignores each task's own number, and keeps it stored on the task, so choosing **From the task’s difficulty** again brings it back.

In a **Routed by check** system a task's **Overview** tab still shows its own number and its tier, with a note that the check ignores them.

A **Routed by check** system whose check type is **Fixed** routes on its fixed roll bands, so it has no difficulty to set and no task's override decides the outcome.
A timed run keeps the choice it started under.

### Task difficulty tiers

While the system reads each task's own difficulty, **The roll** lists the **Task difficulty tiers** below the **Difficulty** card, for a **Simple** check and a **Relative** **Routed by check** check.
Each tier has a name and a DC, or the adjustment or successes needed that the check is graded by.
Under **One DC for every attempt** the list is hidden, and its tiers stay stored.
Retuning a tier retunes every task that picks it, and a timed run keeps the tier it started with.

## Progressive award mode

In a **Progressive** system the check's value is spent down a task's steps in order, and **Outcomes** decides which of the steps it covers are granted:

- **Award every step met** grants every step the value covers.
- **Award the highest step only** grants only the last step the value covers.
  The cheaper steps still spend the value, but they are not granted.
- **Allow a partial award** also grants the step the value runs out on, even the first, then awarding stops.

Under **Outcomes** a worked example spends one value down four steps by the card you choose, and marks each step **Granted**, **Skipped**, **Partial** or **Not reached**.
A **Skipped** step was covered by the value but not granted.
The ordered list itself lives on each task; **Outcomes** only decides how the value is spent down it.

**The roll** sets the comparison each step is measured by: **Meets or beats** covers a step whose cost the value equals or passes, and **Must beat** covers only a step whose cost the value passes.
A partial award covers a step the value reaches into, so the comparison is unavailable while **Allow a partial award** is chosen.
Choosing another card from **Allow a partial award** sets the comparison back to **Meets or beats**.

Under **Award the highest step only**, a step the value covered but did not grant fires neither its component's step-awarded nor its step-missed complications.
Under **Award the highest step only**, the step granted is the last one covered in the order spent, which is the player's order where the task lets players re-order its steps.
A timed run keeps the award mode it started with.
