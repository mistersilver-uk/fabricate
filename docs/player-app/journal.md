---
layout: default
title: Journal
nav_order: 2
parent: Player App
---

# Journal

The **Journal** is where a character's crafting, alchemy, gathering and salvage runs are continued, finished and reviewed.
It is a tab in the unified Fabricate window.
Choose a character you own in the actor-selection bar at the top, and the Journal lists that character's runs.

The Journal never starts a run.
Start one in the Crafting, Alchemy or Gathering tab, then return here to continue it.
New crafting and gathering runs wait for a person to finish them, unless you switch a run to [finish itself](#let-a-run-finish-itself).

{% include screenshot.html case="fabricate-journal" caption="The Journal brings ongoing runs and finished history together." %}

---

## Find a run

**Active** lists the character's unfinished runs, and **Finished** lists completed, failed and cancelled ones.
Select a row to open its detail.
**Search runs** and the **Run types** filter narrow both lists, and the filter offers **Crafting**, **Gathering**, **Salvage** and **Alchemy**.
Active also has a status filter, with **All**, **Ready**, **In progress** and **Paused**.
Sort Active by **Soonest Ready**, which lists the runs you can act on first, or by **Newest**.
Your selected run stays open when a filter or page hides its row.

A count on the **Journal** icon in the window's left rail shows how many active runs the character has, even while the tab is closed.
It updates by itself when another player or the GM starts, advances or finishes one of that character's runs.

### Read a run's status

- **Ready** means the wait is over.
  The action can still be unavailable, because of missing materials, a choice you owe or no GM online.
- **In progress** means the run is underway and not paused.
  It covers a run counting game time down and a multi-stage run sitting between stages.
  A workpiece with no session left to spend also reads **In progress**, and returns to **Ready** when a session arrives.
- **Paused** means the run's remaining wait is frozen until you resume it.

A countdown shows when a run is waiting on the game clock.
Every countdown and timestamp uses world time, so a countdown only moves when your GM advances the game clock.
Pausing one run does not pause the world clock.
A multi-stage run also shows a progress bar between its stages.

A second badge says what the run needs from you.

- **Needs your go-ahead** means nothing is missing and the run is waiting for you to begin its next stage.
- **Needs your choice** means a route, an option or an essence allocation has not been made.
- **Needs materials**, **Needs essences**, **Needs payment** and **Needs tools** mean the stage is short of something you have to acquire.
  **Needs tools** clears while a [tool station]({% link canvas-interactables.md %}#virtual-present-station-tools) you activated supplies the tool.
  A gathering run shows it when its task needs a tool you have no working copy of.

A bolt labelled **Finishes this stage as time passes** means the current crafting stage will complete on its own once its wait is over.
It shows only when the run is set to [finish itself](#let-a-run-finish-itself), is not paused, and has nothing that would stop it, such as missing materials, tools or a player check.
Only crafting runs show this bolt.
A gathering run set to **Complete** also finishes on its own, but its row never shows the bolt.
A later stage can still stop and wait for you.

---

## Continue a crafting run

Open the run in **Active**.
You act on a run if you own the crafting character and every character supplying its materials, or the GM acts for you.
A run change is carried out by the active GM, so a GM must be online.
When one is not, the Journal says so beside the disabled action.

1. Make the stage's choices.
   Where the recipe offers an **Ingredient route**, select the route you want.
   Changing the route replaces the previous route's ingredient choices and essence allocation.
   Fill an essence allocation as [Essences]({% link essences/index.md %}#using-essences-in-recipes) describes.
   Open an ingredient choice to compare each candidate's held, needed and spare amounts.
   A choice that is no longer valid needs an explicit replacement, even when one option remains.
2. Choose **Begin step**.
   This locks your choices, consumes the materials listed and starts the stage's clock, in one action that cannot be undone.
   It only succeeds once you hold everything the stage needs, so nothing is taken while a choice, material, essence, cost or tool is missing.
   A stage with no time requirement begins and resolves together, so completing it does both with no separate **Begin step**.
   The first stage of a recipe was already begun when you started the craft in its own tab.
3. When the wait is over, resolve the stage with **Complete stage**, **Complete**, **Brew** or **Collect**, as the run offers.
   When the stage has a check, the action reads **Roll check** instead.
   The roll prompt opens for you, and any additional-dice macros run on the active GM's computer.
   See [Crafting Checks]({% link checks/crafting.md %}#rolling-a-check-from-the-ui) for the prompt and [where those macros run]({% link checks/crafting.md %}#writing-the-macros).
   A check cannot be rolled until every other requirement is met, including the elapsed time, and a required player check always stays manual.

When a stage is already ready and everything is supplied, the starting action can execute it at once, so a fully supplied manual run needs no extra Journal visit.
Once a stage has begun, its materials section reads **Consumed** and records what was actually taken.

Gathering works the same way with its own action.
An untimed d100 gather asks for its roll as soon as it starts, and **Roll a d100** appears only if you dismiss that prompt.
A timed d100 gather needs no roll, so its action is **Collect** once the time has passed.
A Simple gather whose check is on asks for its roll the way a routed gather does, and its history reads **Standard (DC)** or **Standard check**.
A Simple gather with its check off rolls nothing, and its history reads **No roll**.
Gathering keeps its start-time costs, such as stamina and node use, so waiting to collect does not postpone them.

{% include screenshot.html case="fabricate-journal-craft-detail" %}

### Look at other stages

In a multi-stage craft, use the stage navigator to inspect earlier and later stages, then **Return to current stage** to carry on.
Viewing another stage never advances the run, and it never selects an option or reserves materials.
A later stage's choices open when it becomes current.

### Pause, resume or cancel

Use **Pause** on a waiting run to freeze its remaining world time, and **Resume** to start the remaining wait again from the current world time.
Your choices are kept while paused.
A paused run cannot complete, automatically or by hand, but you can still cancel it.

**Cancel craft** opens a confirmation in the action bar.
Read the consequence, then choose **Yes, cancel** or **Keep crafting**.
Whether cancelling returns what the run already consumed depends on the crafting system's cancellation setting, and the confirmation states which.
Cancelling always forfeits the time the run had counted and keeps awards already delivered.
A stage you have not begun has nothing consumed to return.

### Let a run finish itself

While a run counts down and has no player check, **When ready** offers **Ask me** and **Complete**.
**Ask me** is the default and leaves the ready run waiting for your action.
**Complete** lets the run finish when world time advances.
A timed d100 gather needs no check and offers the choice, while a timed routed, progressive or rolling Simple gather asks for one and does not.

A run finishing itself never begins a stage, so it spends nothing, when the stage needs materials, an ingredient choice, currency, an essence allocation, a tool or a player check.
Choosing materials in advance does not allow automatic spending.
The setting is kept while the run is blocked, and the run finishes on its own once nothing more is needed.

---

## Choose a reward

A recipe's result can be a group of alternatives you choose from.
The recipe preview shows it as "You choose one of…" or "You choose up to N of…".
A group the dice decide shows as "One of these, by roll", and you have nothing to pick.

When a run reaches a result you choose, its row in **Active** and its detail show **Choose your reward**, and it waits.
Nothing from that result is yours until you pick.
Tick the alternatives you want in the run's detail, then use the claim button, such as **Claim 2 rewards**.
A line above the tiles states the ceiling, such as "Choose up to 2 rewards".
You may tick fewer, and unticking one frees a slot for another.

{% include screenshot.html case="player-journal-award-choice" caption="A run waiting on a reward the player has not yet chosen." %}

An **All of** alternative is one tile that lists its rewards by name and shows a count such as "2 rewards".
Ticking it claims every reward in it, and it counts as one pick against the ceiling.
It is claimable only when every reward in it is, and an unclaimable one names the reward that blocks it.

An alternative you cannot claim is a disabled tile with the reason beside it, such as "You already know Bend Horseshoe."
When nothing in the group can be claimed, the only action left is **Close without a reward**, which awards nothing and moves the run to Finished.
A later stage cannot begin until the choice is settled.

The character's owner or the GM can make the pick, and a viewer who cannot sees **Reward pending** instead.
A player who is not entitled to see the run's details is told "Your GM can choose this reward for you."

---

## Read a finished run

A finished row shows **Made**, **Failed** or **Cancelled**, or **Outcome unknown** when the outcome was not recorded.
The detail of a run marked **Made** reads **Succeeded**.
Sort Finished by **Newest** or **Oldest**.
Its detail is a read-only account that keeps what the run required, what was actually spent, its recorded checks and what was actually received apart.
After a run, history reports awards as **Crafted**, **Brought back** or **Recovered**, according to the activity.
A stage that never ran is not marked completed just because the run ended.

Before a run resolves, **Possible yields** lists what it could produce, and none of it is yours yet.
A result whose amount is rolled shows its dice, such as "2d6", in that preview.
Once awarded it states the roll beside the quantity, such as "Rolled 1d6 = 4".
A result can also pay currency or teach a recipe.
A recipe you are not entitled to see is named **Unknown recipe**.
The GM sets these on the recipe's Results tab, as [Result Kinds]({% link crafting/recipes/index.md %}#result-kinds-items-currency-and-recipe-knowledge) describes.

Where the record lacks a fact, the Journal says which kind of gap it is.

- **Not recorded** means nothing was captured for that fact, and it never means the fact did not happen.
  A missing check is not proof that no check was needed.
- A run you are not entitled to see is a hidden entry, not an empty one.
- **Not applicable** means the run never attempted that fact, such as materials for a failure that consumes nothing.

A recorded zero is a decided nothing, and a missing amount is never shown as zero.
When a stage started and Fabricate could not confirm it, the run shows its confirmed part and reports the rest as still settling, as [GM authority and recovery](#gm-authority-and-recovery) describes.

A failed alchemy brew appears here too.
An attempt that matched no recipe is a generic **Failed alchemy attempt** that never names a recipe, so it cannot reveal one you have not discovered.
The alchemy system's **Show attempt history to players** option decides whether players see these attempts, and the GM always does.

### Hide a finished run

Use a finished row's **Hide … from this Journal** control to remove it from your view.
This deletes nothing and does not hide the run from other users.
The choice is remembered for your user in this world across browsers and devices, and it does not carry into other worlds.
Active runs cannot be hidden.

---

## Iterative workpieces

A crafting run in an Iterative system is a workpiece, and the Journal labels it **Iterative**.
Start it from the **Crafting** tab with **Start crafting**, which takes the first step's inputs once, then work it here.
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#what-players-see) for what each part means and how a GM sets it up.

The current step shows its counters, its **Results** and **Choose an action**, with a card for each action.
A card says whether the action rolls the check, what it costs and why it cannot be taken yet.
Costs are paid even when the check fails.
Choosing a card takes one session and saves it before anything changes.
A notice above the workpiece then reports the session, the action and the check outcome, with a **Used up** row naming any materials the action used, such as "Coal ×1".
The **Actions taken** table lists every action so far.
A GM can hide counters from players, and a note then says how many are hidden.

{% include screenshot.html case="player-journal-iterative-cards-docs" caption="A workpiece in the Journal, with a card for each action." %}

{% include screenshot.html case="player-journal-iterative-result" caption="The result of an attempt, after a failed check." %}

When the system turns the crafting check off, no action rolls.
Each card says **No check**, and every action in **Actions taken** counts as the success the GM chose.
The run keeps the check settings it started with, so a later change to the system's check does not alter it.

A multi-step recipe has a step navigator, with **Previous step** and **Next step** to look at other steps and **Return to current step N** to come back.
When a step ends in success with a later step to go, **Start step N** takes that step's inputs.
While the step waits to start, the Journal lists what it takes beside the button.
Each requirement shows what the character holds, with any shortfall marked, and the tools the step needs are listed too.
Where a requirement can be met by more than one item, you choose here which stock it takes, and **Start step N** uses your choice.
A requirement with item, currency or **All of** options shows as a **Choose one** band, and an unstarted stage lets you choose a frame in it.
A coin part counts as met when you can afford it, and a choice whose option was removed stays chosen, reads "No longer available" and needs replacing.
When the system has **Chat output** on, every step that ends posts a card to chat.
The card of a step that does not end the workpiece lists the inputs that step took and the tools it used.
The card that ends the workpiece lists every input the workpiece took across all its steps, added up by item, and every tool any step used, once.
Materials that actions used up are not on a card.
An iterative run has no pause and no completion button, because a step ends by the rules the GM set.
You can still cancel it, and the confirmation says whether the inputs taken so far are returned.

{% include screenshot.html case="player-journal-iterative-routes" caption="A workpiece whose result set is routed by its Produced When lines." %}

{% include screenshot.html case="player-journal-iterative-finished" caption="A finished workpiece, with its verdict and yield." %}

The cards and notices also carry the rules your GM added.

- An **Active statuses** row lists the statuses in force, such as "Scorched ×2" or "Roaring · 2 sessions left", and reads "None active" when there are none.
  Hover one to read its description, and see [Statuses]({% link crafting/recipes/iterative.md %}#statuses).
- A banner headed "This session" names the session's circumstance and what comes next, and the attempt's ledger states its check bonus.
  See [Circumstances]({% link crafting/recipes/iterative.md %}#circumstances).
- A card for an action your character does not meet the requirements of reads "Needs Steady hand", and it cannot be taken.
  When it is refused, nothing is spent and the session is not counted.
  See [Prerequisites and Adjustments]({% link crafting/recipes/iterative.md %}#prerequisites-and-adjustments).
- A step's **Started with** sentence says where each starting value came from, such as "Started with Heat 4 (Iron bar +4)".
  An Adjustment that changed what an action cost is named in the ledger, such as "−1 (Bellows)".

### Crafting Sessions

When an enabled Iterative system limits sessions, the Journal's top bar shows a Crafting Sessions chip to the left of the world clock.
It shows whether or not the character has begun a workpiece in that system.
A system with no session limit shows no chip, and a world with no such system shows only the world clock.
The chip reads "{n} Crafting Sessions", or "1 Crafting Session" for one.
When the system banks sessions from game time up to a limit, it reads "{n}/{limit} Crafting Sessions" instead.
The system's name leads the chip only when two or more systems show.

While game time adds sessions, the chip ends "Next in {time}", the time until the next one, rounded to the nearest whole unit.
The time is in days above 23 hours, then hours, minutes and seconds.
A full bank, and a system where only the GM grants sessions, show no "Next in".
The chip updates as the GM advances the world clock.

{% include screenshot.html case="player-journal-iterative-supply" caption="Three of five banked Crafting Sessions and the next one in, beside the world clock." %}

With no sessions left, the chip turns to the warning colour, the workpiece's row carries a **No sessions** badge, and every card reads "No sessions left to spend" and cannot be taken.
A free action does not use a session, so it can still be taken.
A card is available again as soon as a session arrives, with no reload.
When the system's session settings cannot be read, the chip and the cards read "Sessions can't be counted", and ask your GM to review the Sessions settings.

### Resting

A step can make the piece rest after it reaches its goal.
While it rests, a verdict says what the step reached, when the piece is ready and what it will give, and that sessions can't speed the rest up.
Each action card reads "{rest} until {when}" and **Start step** is hidden.
The workpiece's badge shows the rest's name as the GM wrote it, or **Resting** when it has none.
Once the rest has passed, the verdict reads "{rest} is over" until the GM's client hands the result over.
Cancel is hidden until then, so a handover waiting on the GM never holds you.
A rest counts a day as 24 hours.

### Materials on an Action Card

An action can use up materials, which are components or currency taken from the character's inventory each time you take it.
The card lists each one.
A material with one option is a chip, such as "Coal ×1 · 3 held", marked in red when the character cannot cover it.
A material with several options is a choice named "Which to use for" and the action, and it starts on the first option the character can cover.
An option the character cannot cover is unavailable, and its tooltip reads **Not enough held**, or **Not enough** for currency.
Options count what the card's other materials take, so two materials cannot both claim the last of one component.
Your pick is not saved, and it resets when the workpiece moves to another step or you select another workpiece.

When no option can be covered, the card is unavailable and names what it needs, such as "Coal ×1 or Charcoal ×2", with what the character carries.
A card whose material names something the system no longer has reads "Ask your GM to review this action".
If a pick is no longer held when you press, nothing is spent, the session is not counted and the Journal says "The material you picked isn't held any more."

Materials are used up every time you take the action, whatever the check gives.
They are never returned, even when you cancel the workpiece, and with refunds on the cancel confirmation adds "Materials already used up stay spent."
See [Iterative Mode]({% link crafting/recipes/iterative.md %}#materials) for how a GM sets materials up.

---

## GM authority and recovery

Every change to a run is carried out by the active GM, who needs no setup.
Fabricate creates and maintains its own run record, the Fabricate Run Authority journal entry, so leave that entry alone.
When no GM is online, an earlier operation was interrupted, or another operation holds the run, the Journal and the Crafting tab state the reason in place of the action.
If a GM is told that several run records were found, only a person can decide which one to keep.

If an operation stops after an effect may have happened, a run can show **This run needs GM attention**.
Its evidence separates confirmed effects with recorded receipts, an uncertain effect that must not be repeated, and effects not started.
A planned quantity is not proof of spending or an award.
That run cannot be repeated, cancelled or resumed.

A gathering attempt's stamina and resource nodes are the exception.
When the active GM releases the claim the interruption left behind, or loads the world with no claim held, Fabricate checks each pool and, where it can prove a stamina charge, refund or node change had not landed, applies it once.
Where it cannot prove that, and for awarded items, tool wear, macros and chat, which are never repeated, the attempt still needs GM attention.

An interrupted operation can also leave an execution claim that blocks other runs.
The active GM inspects the recorded receipts, then releases the claim by hand.
Apart from those gathering pools, nothing here happens automatically, and releasing a claim never retries the uncertain effect, makes the old request replayable or rolls anything back.
The run itself stays marked as needing recovery.

When a claim is no longer live, the GM is offered **Release claim…** on any run the claim blocks, not only the run that hit it.
The prompt explains what releasing does and does not do.
Check the affected characters' items and currency first, then choose **I checked it — release** or **Abandon it — release** to record which you did.
The prompt defaults to **Not yet**, so pressing Enter releases nothing.
While another operation is genuinely in progress, the Journal asks you to wait in place of offering the control.

A retained claim can also refuse a Craft, a Brew or a gathering Attempt, which starts no run.
When a GM starts one from the Crafting, Alchemy or Gathering tab and is refused, the same prompt opens there, titled **Release the retained execution claim**.
It opens only for a GM, and only once the claim has been held for longer than 60 seconds.
Until then the refusal asks you to wait.
Only the active GM's choice is accepted, so any other GM is told the active GM must release the claim.
Players are told a GM must release it.
Releasing the claim does not repeat the Craft, Brew or Attempt.

### Stuck or uncertain runs

A salvage run, or an older crafting run, can stop after Fabricate confirmed some of its effects but could not tell whether the rest happened.
It shows **This run needs GM attention** with its receipts, and the next timed salvage can wait behind a stuck salvage run.
The active GM sees **Record outcome…** beneath the receipts.

Check the character's items and currency against the receipts, then choose **I checked it — close** or **Abandon it — close**.
Either moves the run to history, and neither repeats, undoes or refunds anything.
They differ only in what the record says.
The prompt defaults to **Not yet**, which closes nothing.

The closed entry keeps its receipts, still marked uncertain, and shows **Closed by** with the GM and the choice they made.
The prompt has no field for a note, but a macro can record one through the [Run Manager API]({% link api/run-manager.md %}).
A note shows beside **GM note** on the closed entry.
It is stored on the character and readable by every user permitted on it, so it is not private to the GM.

### Hidden recipes and private checks

A hidden crafting recipe or blind gathering task keeps its protected details out of your Journal view.
You still have the actions the run permits, under the same timing and GM rules as any run.
The GM sees permitted secret previews.
Owning the character does not by itself reveal protected materials, tools or results of a hidden run.
For a secret check you get a generic roll prompt, and the GM evaluates the roll and posts it privately.

### Waiting for the GM

A large change can take many seconds on a hosted game.
While the GM's client is still working, the Journal keeps waiting, for at most 45 seconds.
It warns that the GM did not answer in time, and that you should refresh the Journal to see whether the change was applied, only when the GM has gone silent or that limit passes.
If the GM finishes after the warning, a notice says the GM has now finished the change you were waiting for.
A change the GM refuses shows the same refusal sentence as an on-time refusal, and a roll it produced is posted to chat once.

---

## Salvage and older runs

Salvage runs resolve automatically when world time advances, and they have no pause or manual collection.
Timed gathering runs started under an earlier Fabricate version do the same.
A crafting run started under an earlier Fabricate version still advances by hand, with the normal advance button once its wait is over.
Cancelling one needs the active GM, who carries it out.
Your system's refund setting still decides whether its consumed materials come back, and cancelling twice never returns them twice.
When the cancel is refused, for example because no GM is online, the Journal shows one warning and leaves the run active, so cancel again once a GM is available.

A run from an unsupported Fabricate version stays available as a read-only record.

---

## See Also

- [Quickstart]({% link help/quickstart.md %}) walks through creating a crafting system and a first recipe, then crafting it as a player.
- [Crafting Checks]({% link checks/crafting.md %}) explains the checks a crafting step rolls.
- [Iterative Mode]({% link crafting/recipes/iterative.md %}) explains the workpieces, counters and actions a GM sets up.
- [Salvage]({% link components/salvage.md %}) covers how components break down into salvage results.
- [Gathering Environments]({% link gathering/index.md %}) covers gathering, where gathering runs begin.
