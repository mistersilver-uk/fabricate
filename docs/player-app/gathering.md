---
layout: default
title: Gathering
parent: Player App
nav_order: 3
---

# Gathering

Gathering is how a player goes out and finds materials.
You choose a character, pick an environment, attempt one of its tasks, and collect what you find.
Your GM sets up the environments and tasks, as [Gathering Tasks]({% link gathering/tasks.md %}) and [Gathering Environments]({% link gathering/environments.md %}) describe.

Open the **Gathering** tab of the Fabricate window, or use the **Gathering** button in the Items sidebar.
The button appears only while at least one crafting system has gathering turned on.

## Choose a character {#actor-selection-bar}

The bar above the window's tabs shows who is gathering.
Open it, type to search by name, and pick a character.
Fabricate remembers your choice for the next time you open the window.

The list holds player characters.
Players see the characters they own, and GMs see all of them.
If yours is missing, ask your GM to add its actor type in Fabricate's module settings.
If your remembered character is no longer in the list, Fabricate picks the first one instead.

On the **Gathering** tab the right side of the bar shows the conditions that decide what you can do.
It shows the selected environment's current weather and time of day, the party's current realm (or **No current realm**), and the character's stamina.
Each one appears only when the crafting system uses it.
A realm the party has not discovered reads **Undiscovered realm**.

### Whose items an attempt uses {#whose-items-an-attempt-uses}

Some tasks use up items on each attempt, such as bait.
While a task listed in the window uses up items, the bar also shows **Component sources**, the same ones the **Crafting** tab uses.
Your gathering character is always first and pays first.
Choose **+** to add other characters you own, and their items cover whatever your character lacks.
In a blind environment, a task you have not discovered is paid for only from your gathering character's own items, whichever characters you have chosen.
Changing them here changes them on the **Crafting**, **Alchemy** and **Inventory** tabs too.
Tools are different: your gathering character must carry its own, and its own tools are never used up.

{% include screenshot.html case="player-gathering-sources-spend-1280" caption="Component sources on the Gathering tab, and a task that says what each attempt spends." %}

## Pick an environment

The left column lists the environments you can gather in.
Search by name, and available environments come first.

A **locked** environment is one your party cannot reach right now.
It shows its picture, name, biomes and a lock, with no tasks.
It is locked because your GM disabled it or because it is outside the party's current realm.
Blind environments carry a **Blind** chip.
Where your GM lets you reveal tasks, a blind card also shows how many tasks you have discovered out of the full pool.

Turn on **Hide unavailable** to tidy the column when locked cards pile up.
The label shows how many environments it would hide, such as **Hide unavailable (3)**.
It hides only locked environments.
An environment you can open stays listed even when one of its tasks is blocked or its scene is not the one you are viewing, so you can read why.
The switch starts off, applies only to your device, and changes nothing for other players.
If it hides every environment, use **Show unavailable** to bring them back.

## Attempt a task

Select an environment to see its picture, danger level, biomes and description.
What you do next depends on how the GM set it up.
A GM must be online for you to gather.

- **Targeted environments** list their tasks.
  Select a task to open it on the right, then choose **Attempt**.
  Its panel shows what the task needs and costs, such as the required time of day or weather, tools you must carry, stamina, the nodes left, and how long the task takes.
  A task that uses up items says under **Requirements** what each attempt spends, such as **Each attempt spends 2 Moonleaf or 1 Emberbloom.**
  Where a task accepts any one of several tools, its row names the one the attempt will use.
- **Blind environments** hide their tasks.
  Choose **Attempt gathering** in the environment's header and Fabricate resolves one hidden task at random.
  Where your GM lets you reveal tasks, a **Discovered Tasks** list shows the ones you have found.
  Select one to attempt it directly.

{% include screenshot.html case="player-gathering-task-ready" caption="A targeted environment, with one of its task rows selected." %}

{% include screenshot.html case="player-gathering-blind" caption="A blind environment, offering one opaque action and a discovered count instead of task rows." %}

### When a task is blocked

A blocked task stays in the list, greyed, with its reasons beside it.
Its **Attempt** button is disabled, and a **Can't attempt** note under the header says why.
The usual reasons are the wrong time of day or weather, a missing or broken tool, missing materials, too little stamina, a depleted node, a run of this task already in progress, and a paused game.
A task whose items you and your component sources cannot cover reads **Can't attempt — Missing materials**, and its **Requirements** say what is not at hand.
If the items run out after you opened the list, the attempt is refused with a notice naming what it needs, and nothing is spent.
A blind environment names a reason that is about the world, the place or your own selection, such as a paused game, the wrong realm, a run already in progress, or no character you can gather with.
Any other cause may be a task you cannot see, so it reads only that there is nothing you can gather here right now.

An environment tied to a scene can still be selected, but its tasks are blocked until you are viewing that scene and your character has a token on it.
When you may view the scene, the panel shows a **View Scene** button.
Otherwise it asks you to wait until the GM activates the scene.

{% include screenshot.html case="player-gathering-tool-blocked" caption="A task the character cannot attempt because it requires a tool they do not carry." %}

{% include screenshot.html case="player-gathering-timed-active" caption="A timed task the character has already started, blocked until that run finishes." %}

If a refusal says the task needs GM configuration, tell your GM.
A GM who is refused also sees what to fix.

### Success chance and what you might find

A d100 task shows a **Success chance** bar.
It is the chance that at least one find drops, not the chance the whole attempt succeeds, because an event set to fail the attempt can still make it fail.
One roll decides every find, so it equals the chance of the likeliest find.
Other task types and blind attempts show no bar.

The task's **What you might find** section lists each find with its chance and the **Effective roll** it needs.
A find with a 30% chance needs an effective roll of 71 or higher.
**Chance breakdown** shows how the base chance combines with weather, time of day and biome.
**How finds are awarded** says whether you get the first successful find, the first few, or every one.

All the finds on a task are tested against the same d100 roll, so a low roll brings only the commonest finds and a high roll brings the rarer ones too.
Events roll separately, each with its own roll.
A d100 task can succeed with nothing found, so read the result and the run's status rather than counting items.
A d100 roll system's failure rule can fail an attempt outright, and a failed attempt awards none of its finds.
**What you might find** shows **On a fail** below the finds, with what a failed attempt awards instead: the task's failure results, or nothing.
When the system's failure rule can fail an attempt, **What you might find** says which faces fail and that events can occur whether or not you succeed.
The rule reads the bare d100 face, whatever your modifiers, and the chances listed already count it.
The run's history then names the face that failed it.

### The gathering check on a Simple task

A Simple task shows **Gathering check** instead of a bar: **Pass / fail** when the attempt rolls a check, or **No roll** when it needs none.
A Simple task claims no chance, because its check decides the attempt.

Select a Simple task to see its check in full.
When the attempt rolls, the **Gathering check** card names what you roll against: a DC and whether you must meet or beat it, a target read from your character, or the successes a pool needs.
It also shows the roll formula worked out for your character, with your modifiers.
When the formula or the target cannot be worked out for your character, **Attempt** is disabled under **Can't attempt — Check unavailable**, and **Requirements** gives the cause.
An attempt started another way, such as from a scene, is refused the same way and costs nothing.
When the attempt needs no roll, one line says so in its place.

Below, **What you might find** lists what each outcome gives.
A rolling task shows **On a pass** and **On a fail**, and **On a fail** reads **Awards nothing.** when a failed check gives nothing.
A task that needs no roll shows one list, **Every attempt**.
An amount rolled from dice shows its dice, such as ×1d2.
A blocked task still shows its check and its outcomes, so you can plan for it.
A blind task you have not discovered shows neither.

{% include screenshot.html case="player-gathering-simple-detail" caption="A Simple task's Gathering check and what passing and failing award." %}

### The gathering check on a Routed or Progressive task

A Routed or Progressive task claims no chance and draws no bar, because its check decides the attempt.
Its row shows **Gathering check** with what your roll is graded against.

- A Routed task reads **DC** and its number, such as **DC 15**, when its outcomes are measured from a DC.
It reads **1 success** or a number of **successes** when its check counts successes.
It reads **Roll bands** when the roll falls into fixed bands, is graded against a value read from your character, or its DC or successes can't be worked out for your character.
- A Progressive task reads **Thresholds**, because what you get depends on how far your total reaches down its award steps, not on one target.

Select the task to read its **Gathering check** card.
It shows the skill and your roll formula worked out for your character, with your modifiers.
A Routed card also names what it is graded against where it has one: the DC, the successes needed, or the value read from your character.
The DC has no "meet or beat" word, because each outcome's band is measured from it.
A task with fixed bands shows no DC.
A Progressive card shows the formula alone, because its steps carry the numbers.

When your formula or target can't be worked out, **Attempt** is disabled under **Can't attempt — Check unavailable**, as it is for a Simple task.
A Progressive task whose check can't be rolled as your GM set it up is disabled too, with the chip **Needs setup** and the notice **Can't attempt — Check needs setup**.
**Requirements** then says the task's gathering check can't be rolled as it is set up, so the task can't be attempted, and to ask your GM.
A blocked Routed task keeps its check and its outcomes, and a blocked Progressive task its check, so you can still plan.

**What you might find** on a Routed task lists one entry for each outcome of the check, in the check's order.
Each entry shows the outcome's name, the band your roll must fall in, such as **<10** or **≥10, <15**, and what that outcome gives.
An outcome that is a failure is marked as one.
It gives nothing while your GM has results on failure off, and then it reads **Awards nothing.**
A count check that can botch adds a **Botch** entry.
An outcome your GM has not finished setting up reads **Needs setup.**
The task stays attemptable, but an attempt that lands on that outcome is refused and gives nothing.
An immediate attempt costs you nothing.
A timed one rolls when it finishes, so the stamina and items it spent at the start are not given back.
If you are told a task needs GM configuration, tell your GM.

In a blind place, a task you have not discovered shows none of this.
A discovered task shows its check and, for a Routed task, its outcomes, the same as in any other place.
A discovered Progressive task shows its check but not its award steps, and one line, "This place keeps its award steps hidden.", explains why its row reads **Thresholds**.

### Award steps on a Progressive task

A Progressive task lists its **Award steps** under its requirements.
Your check total is spent down the steps in order, and each step shows its component, its **DC** and **Reached at ≥**, the least total that reaches it.
A step whose component can go wrong shows under it what could go wrong, whether the step is granted or missed.
A step with no DC reads **No DC**, and the task is blocked, with a reason that names the step, until your GM sets one.
A hidden (blind) place shows no steps, even for a task you have discovered there, and says so.

If your GM allows it, you choose the order.
Drag a step by its grip, or use its arrows or the keyboard, to move it earlier or later.
**Reached at ≥** changes with the order, and Fabricate remembers your order for that task in every place it appears, whichever character you gather with.
**Use GM's order**, under the list, puts the steps back in your GM's order, and you then follow any change your GM makes to it.
It is unavailable while the steps are already in your GM's order or an attempt is starting.
**Attempt** spends your roll down the list as it stands when you press it.
If your order can't be saved, Fabricate restores the last saved order and tells you, and the attempt does not start.
When your GM has fixed the order, the list shows no grips or arrows and reads "Order set by your GM."
What your roll reached is shown in the [Journal]({% link player-app/journal.md %}).

### Biomes that help or hinder the check {#biomes-that-help-or-hinder-the-check}

Your GM can let the biomes of a place change a task's gathering check.
When one does, the task shows a **Biomes** strip under its **Gathering check** and above **Requirements**.
The strip has one line for each biome of the place that moves the check, under that biome's own icon, such as "Forest · bonus".
A line reads one of three words.

- **bonus** means the biome helps your check.
- **penalty** means the biome hinders it.
- **varies** means the roll can come out either way, such as `1d4 - 2`, or it cannot be worked out yet because no character is chosen.

A line never shows a number or a dice expression, and the formula on the **Gathering check** card leaves the biome out.
The biome's roll is made when your check rolls.
When the check is a total rolled over a DC, a public roll shows the biome's total in the formula as `[Biome]`.
In a Routed task whose outcomes are measured from a DC, a biome can also move that DC.
The task's row and its **Gathering check** card then show the DC for this place, and the bands under **What you might find** are measured from it.
A biome that makes the attempt harder reads **penalty**, and one that makes it easier reads **bonus**.
Several biomes in one place combine under the system's **Biome modifiers** rule.
The Journal's roll prompt lists the same lines beside the formula, except for a task you have not discovered in a hidden place.
That task rolls to the GM alone, so you read neither its total nor its biomes.

A hidden (blind) place says nothing about its biomes until you have discovered a task there.
A discovered task then shows its lines, and a task you have not discovered shows none.
If a biome's roll cannot be worked out for your character, **Attempt** is disabled under **Can't attempt — Check unavailable**, as it is for any check that cannot be worked out.

## What happens after you attempt

How the attempt resolves depends on the task.

- **No waiting time.**
  The attempt resolves as soon as you choose **Attempt**, unless you dismiss its prompt or dialog.
  A task in a d100 roll system first asks for a situational bonus and a roll mode, with no target, because each find and event has its own chance.
  The bonus also applies to every event roll, so a positive bonus makes hazards likelier as well as finds.
  A task in a Routed by check or Progressive system opens the check dialog.
  A Routed or Progressive task whose check cannot be worked out for your character is disabled the same way, under **Can't attempt — Check unavailable**.
  A Simple task whose attempt rolls opens the check dialog too, and one that needs no roll opens nothing.
- **Waiting time.**
  The run starts and appears in the [Journal]({% link player-app/journal.md %}) with a countdown in world time.
  When the time has passed, use its ready action there, **Collect** or **Roll check**.
  A timed task that needs no check also offers **When ready**, where **Complete** collects it automatically.

If you dismiss a prompt or dialog, the run stays ready in the Journal with its start costs already spent, and **Roll a d100** or **Roll check** asks again.
Stamina, nodes and any items the task uses up are spent when the run starts.
Used-up items are never given back, even if the attempt fails or you cancel the run.
Cancelling keeps what has already been spent and delivered.
If the task needs a tool, the run shows **Needs tools** until you hold a working copy or an active [tool station]({% link canvas-interactables.md %}#virtual-present-station-tools) supplies one.
Pausing, resuming and cancelling are in the [Journal]({% link player-app/journal.md %}).

Starting and changing a run needs an active GM.
If a GM is missing or an earlier operation was interrupted, the Journal says so.
A GM whose attempt is refused for that reason is offered the **Release the retained execution claim** prompt, described in [GM authority and recovery]({% link player-app/journal.md %}#gm-authority-and-recovery).
Ask your GM to look at the run rather than repeating the attempt.

Finished runs report what was **Brought back** in the Journal, and a task's **Possible yields** are only a preview.
Each attempt also posts a result card to chat.
Rolls that are not secret post from your client, so a dice animation module can show them.
A blind attempt's roll and any secret check post privately to the GM.
See [Rolling a check from the UI]({% link checks/crafting.md %}#rolling-a-check-from-the-ui) for the check dialog.

## Events and hidden details

How much you learn about an environment's events is the GM's choice, under **Event visibility** in [Gathering Rules]({% link gathering/settings.md %}#gathering-rules).
You may see only the danger level, or the chance of an event, or an **Events** tab beside **Tasks** that lists what can happen there.
An event that happens is always named in the result and the chat card, whatever the setting.
In a blind environment the events stay hidden until you gather.

{% include screenshot.html case="player-gathering-events" caption="The Events tab of an environment, with one of its events selected." %}

In a blind environment, players never see hidden task names, results or tools, in the list or in history.
A GM sees the real task names.
