---
layout: default
title: Iterative Mode
parent: Recipes
nav_order: 6
grand_parent: Crafting
---

# Iterative Mode

In Iterative mode a crafter works a piece over many sessions.
Each session the player takes an action, such as stoking a fire or hammering a blade.
Actions spend and change **counters** you define, and rules you set decide when the work is finished and what it produces.

{: .gm }
> Only a GM can switch a system into Iterative mode and author its counters, actions and recipes.

---

## How a Piece Is Worked

You define the parts, and each recipe puts them together.

- **Counters** are the numbers a piece carries, such as how finished it is or how much heat is left.
  Fabricate gives no counter a special meaning, so what a counter does is set by the actions and recipe steps that use it.
- **Actions** are the choices a player makes at the workbench.
  Each says what it costs, whether it rolls the system's one crafting check, and what it changes.
- A **recipe** says which counters it tracks, which actions each step allows, when each step succeeds or fails, and which result set each ending produces.

When a player starts the recipe, the work in progress is called a **workpiece**.
Each action the player takes is a session that pays its costs, rolls the check if it has one, and applies its effects.
After every session Fabricate checks the step's end rules, success first.
When the last step succeeds the run completes and the matching result set is produced.
When any step fails the whole run fails, the inputs already taken stay spent, and only a failure result set is produced.

---

## Choosing the Mode

1. Open **Crafting** > **Settings** and find the **Recipe resolution mode** card.
2. Choose **Iterative**, which is the last card.
   Nothing is saved yet.
3. Read the warning below the card.
   It says what the switch keeps, flags and drops.
4. Select **Switch to Iterative**.
   Fabricate opens **Counters**, the first thing a new Iterative system needs.

To back out, choose the saved mode's card again.

{% include screenshot.html case="manager-crafting-settings-iterative-switch-in-docs" caption="The warning for a switch into Iterative mode, with its Switch to Iterative button." %}

### Switching Into Iterative

Fabricate does not guess an iterative setup.
Switching into Iterative deletes no recipe.
Recipes keep their steps, ingredients, tools, time gates and result sets.
A recipe marked **Needs iterative setup** cannot be crafted until it has counters and each step has a success rule.
An Iterative step takes one ingredient set, so a step with more keeps only its first, and the warning names what is dropped.
A failure result set with no line is given a failure line, so it is produced when a step fails.
Any other result set is produced only once you give it a line.

### Switching Out of Iterative

Your counters, actions and every recipe's iterative setup are kept but unused, and they return if you switch back.
A recipe is deleted only when its shape cannot fit the new mode.

- Simple and Progressive hold one ingredient set and one result set and no steps.
  A recipe with steps, or with several ingredient sets or success result sets, is deleted.
- Alchemy has no steps, so a recipe with more than one step is deleted.
  Switching into Alchemy also turns Multi-step recipes off, and the switch stays off if you later leave Alchemy.

When a recipe would be deleted, the warning lists it by name and its Save button turns red.
Switching back does not restore a deleted recipe.
A recipe that survives is marked **Incomplete** until it has what the new mode needs.

{% include screenshot.html case="manager-crafting-settings-iterative-switch-out-deletes" caption="The warning for a switch out of Iterative mode that deletes a recipe, with a red Save button." %}

### When Workpieces Are in Progress

Fabricate does not switch a system into or out of Iterative mode while any of its crafting runs are in progress.
The warning's Save button is unavailable until you finish or cancel them.

---

## Set Up an Iterative System

Work in this order.

1. Define the numbers in [Counters](#counters).
2. Set up the one [crafting check](#the-crafting-check) that actions can roll.
3. Author the [Actions](#actions) players can take.
4. Optionally set up [Sessions](#sessions), statuses and [Circumstances](#circumstances).
5. Build each [recipe](#authoring-a-recipe) with its counters, steps, end rules and result lines.
6. [Check and preview](#checking-a-recipe) each recipe, then enable it.

Deleting a counter, action, status, circumstance or recipe value asks first and names every place that uses it.
Fabricate rewrites nothing, so each of those places needs another choice afterwards.
Workpieces already in progress keep what they started with.

---

## Counters

Open **Crafting** > **Counters** to define the numbers every workpiece in the system can track.
Recipes then choose which of them they use.

Select **Add counter** and give it a name, which cannot be empty or repeat another counter's name.
**Limits** decide how the minimum and maximum apply.
**No limit** has none, **Per recipe** uses them as defaults that each recipe can override, and **Global** uses one minimum and maximum for every recipe.
The description is for GMs only.
The screen saves as you go, and a minimum above a maximum is a blocking issue until you fix it.

---

## The Crafting Check

An Iterative system has one crafting check, and each action either rolls it or does not.
Set it up in **Checks** > **Crafting**.
See [Crafting Checks]({% link checks/crafting.md %}) for how checks work.
An action that rolls the check cannot be taken while the check has no roll formula.
Its editor says so and carries a blocking issue until you set the check up or choose **No check**.

**Crafting** > **Settings** summarises the check in its **Crafting check** section and has an **Open Checks** button.

{% include screenshot.html case="manager-crafting-settings-iterative-narrow-features" caption="Crafting Settings for an Iterative system, showing the Crafting check section and the Features." %}

{% include screenshot.html case="manager-iterative-checks-crafting" caption="The Crafting check settings for an Iterative system." %}

### Set an Action's Difficulty

In the action editor, the **Check** card of an action that rolls the check has a difficulty control, titled with the check's unit, such as **DC · this action**.
**Default** uses the recipe's **Check tier** when it has one and the check's base difficulty otherwise.
Or pick one of the difficulty tiers listed under **Action difficulty tiers** in **Checks** > **Crafting**, or **Custom** for a number used by this action only.
A check whose bands are fixed reads no difficulty, so the control is not shown.

A recipe can override the difficulty of any action it allows, for that recipe only.
Select **+ Override an action** on the **Action difficulty** card of the recipe's **Overview**.
A roll is measured against the first of these that applies, which are the recipe's override, the action's own pick, the recipe's Check tier and the check's default.

### Turn the Check Off

The switch on the Crafting rail turns the check off, and **Save checks** saves it.
While it is off, no action rolls and every session succeeds.
Under **When off, every session lands on**, pick the success tier, called the **Landing Outcome**, that every rolling action lands on.
With none chosen, the least demanding success tier is used.
If an action rolls the check, the check is off and no success tier resolves, the setup is blocked until you choose one.

A run that has started follows the check as it was when the run began, so switching the check afterwards does not change it.

---

## Actions

Open **Crafting** > **Actions** to author the choices players make.
Select **New action**, which needs counters because an action spends and changes them.
Every saved action is offered in every session of the system, subject to its prerequisites.

The action editor has a card for each part of an action.

- **Identity** holds the label, the description players read, an icon and categories, which let an [Adjustment](#prerequisites-and-adjustments) target a whole group.
- **How it is taken** says whether the action **Uses a session**.
  A free action uses none, counts nothing down, applies no every-session effects and leaves the circumstance as it is.
  Rules under **Counters** can read counters, the session number, the previous action, active statuses and, while circumstances are on, the current circumstance.
  Choose **All must hold** or **Any one**.
  With no rules the action is allowed in every session.
  The **Character** group holds its [prerequisites](#prerequisites-and-adjustments).
- **Costs** come out of counters every session, before the check and whatever it rolls.
  With **Needs enough** on, the action cannot be taken while that counter is too low.
  With it off, the action pays what is left.
  The same card holds the action's [Materials](#materials).
- **Check** is **Roll the crafting check** or **No check**.
  A failed check still uses the session, because its costs are paid and any effects that match a failure apply.
- **Effects** apply after the check, from top to bottom.
  Each changes a counter by incrementing, decrementing or setting it, or applies or removes a status.
  **Apply** takes an optional duration in sessions, and with none the status lasts until removed.
  **Applies when** limits an effect to chosen outcomes, a check total or rules over the workpiece.
  Leave it empty to apply every session.

An amount can be a number, a formula with dice, character data or the value of a counter.
A cost cannot roll dice.
The **Insert a value** menu on an amount lists what that field can read.

{% include screenshot.html case="manager-iterative-actions-narrow" caption="The Actions screen, with each action's costs and effects." %}

Select **Save action** to keep your changes.
An action with a blocking issue still saves, but players cannot take it until you fix it.
**Duplicate** copies a saved action.

### Prerequisites and Adjustments

An action can require [Character Prerequisites]({% link world/rules/character-prerequisites.md %}).
In **How it is taken**, under **Character**, select **Prerequisite** to choose from the world's prerequisites, or **Manage prerequisites** to open the library.
A character must meet every one to take the action.
Fabricate checks them against the character's current data when the player takes the action, before anything is rolled, spent or counted.
A character who does not meet one is refused, and nothing is spent.
A prerequisite the world no longer has counts as unmet.

An **Adjustment** changes what an action costs, or how much one of its effects adds to or takes from a counter, while its rules hold.
It can apply to every action, a category or one action, and to one counter or all of them.
Adds and takes apply first, then multipliers, and an adjusted amount never falls below zero.
An Adjustment never changes an effect that sets a counter, a status effect or an every-session effect.
You author Adjustments on the **Adjustments** card of **Sessions**, described under [Adjustments](#adjustments).

### Materials

An action can use up materials each time a player takes it.
A material is a component and a quantity, or an amount of currency.
It differs from the other two things a piece costs.
A counter cost comes out of the piece's counters, and a recipe's ingredients are taken once when a step starts.
Materials come out of the character's inventory on every session of the action.

To add one, open the action's **Costs** card and select **Add a material**.
It offers a component, and a currency while the system's currency is turned on.
A material is met by any one of its options.
To let the character use whichever of several they carry, add an alternative with **or…** on the option or **Alternative** on the group.

Which option is used is decided as follows.

- A player picks one on the action's card in the Journal.
- With no pick, the first option in your order that the character can cover is used.
- When no option can be covered, the action cannot be taken, nothing is spent and no session is counted.

A component that serves as one of the step's Tools is never used up as a material.
Materials are used up even when the check fails, and they are never refunded, not by a failed step and not by cancelling the workpiece.
See the [Journal]({% link player-app/journal.md %}#materials-on-an-action-card) for what players see.

A material that names a component or currency that no longer exists is a blocking issue under **Actions** in the system's validation report.
Players cannot start a recipe while one of its steps allows that action, though you can still enable the recipe.
Deleting a component never rewrites the actions that use it, so remove the option and choose another.

---

## Sessions

Each action a character completes uses one session, on any workpiece in the system.
A free action does not.
Open **Crafting** > **Sessions** to set where characters get sessions and what changes between them.
Each card saves as you make a change.

**Session supply** is one of these.

- **No limit** lets characters complete as many sessions as they like.
- **Game time** gives sessions only from the world clock.
  **1 session every** sets the interval in **Hours** or **Days**, and **Bank** sets the most unspent sessions a character can hold.
- **GM grants** gives sessions only when you grant them.
- **Both** gives sessions from game time and lets you grant more.

**New characters start with** sets the sessions a character begins with.

Under **GM grants** or **Both**, the **Character sessions** table lists each player character.
Change a count, or select **+1 to everyone**, then select **Save**.
The counts are saved on the characters, not in the system.
Under **No limit** and **Game time** the table is read-only.

See the [Journal]({% link player-app/journal.md %}#sessions-to-spend) for how players see their sessions.

{% include screenshot.html case="manager-iterative-sessions-time" caption="Sessions, with the Game time source." %}

### Every Session

**Every session** lists effects applied in order after each session that does not end the step.
Select **Add every-session effect** and give it an operation, a counter and an amount.
**Only when** adds rules, and with none the effect applies after every session.
The **Description** is shown to players, for example "The piece cools between sessions."
An every-session effect reads the state after the action has run.

### Statuses

**Statuses** lists the conditions an action can apply to a workpiece, such as Scorched.
Select **Add status** and give it a name, a description under **Shown to players** and **Max stacks**.
A name cannot be empty or repeat another status's name.
A status counts down by one after each session, except the session that applied it.
Rules can test the **Active status** in an action's availability, an effect's **Applies when**, a step's end rules and **Produced when** lines.

### Adjustments

The **Adjustments** card lists the system's Adjustments, which [Prerequisites and Adjustments](#prerequisites-and-adjustments) explains.
Select **Add adjustment**, then set **Change** (**Increase**, **Decrease** or **Multiply**), **What it changes** (the cost, the increase or the reduction), **Counter**, **Actions it applies to** and an **Adjustment amount**, which is a number or a formula.
A category matches regardless of letter case and surrounding space.
**While** holds optional rules, and with none the Adjustment always applies.
They read the workpiece as the session began.
Each row restates itself as a sentence, such as "Multiplies the cost of Heat for Fire actions by 0.5, while its rule holds."

{% include screenshot.html case="manager-iterative-modifiers" caption="The Adjustments card, with each adjustment's From, While and amount." %}

### Recipe Values

A recipe value is a number each recipe step sets for itself, such as a target quality.
Select **Add recipe value** and give it a name and a **Default**.
Amounts and start formulas read it with `@recipe.` followed by the value's id, which is shown on its row and never changes, so renaming a value breaks nothing.
Amounts that read a deleted recipe value block new workpieces until you change them.

---

## Circumstances

A **Circumstance** is the state one session is worked in, such as a steady fire or a flaring one.
Players see it before they choose an action.
A system with no circumstances, or with them switched off, adds no bonus and records none.

### Author Circumstances

On the **Circumstances** card of **Sessions**, turn the switch on and set these.

- **The first session is** picks the start circumstance.
- **Circumstance roll** is the dice formula that picks the next circumstance.
  The card shows each circumstance's odds on that roll.
- **Add circumstance** creates a circumstance with a **Circumstance** name, a colour, a description for players, a **Check bonus** and a range on the roll.
  A circumstance with no range is reached only as a follower.
  List order decides which range wins a shared total.
- **Next session** says what follows a circumstance.
  **Roll again** leaves the choice to the circumstance roll.
  **Always** takes the follower every time.
  **Only on a roll** takes it only when its own roll lands in its own range.

A name cannot be empty or repeat another circumstance's name.

### How the Next Circumstance Is Chosen

After a session that does not end the step, a follower the step allows is taken when it is set to always, or when its own roll lands in its range.
Otherwise the circumstance roll is drawn, and the first listed circumstance whose range holds the total is taken when the step allows it.
A total on a circumstance the step does not allow is rolled again, up to 20 rolls.
A total in no range, or 20 rolls with nothing allowed, keep the current circumstance.
A free action, a resting step and an attempt that ends its step keep the circumstance and roll nothing.

Step 1 starts in the start circumstance.
A later step keeps the circumstance the earlier step ended in when it allows it, and otherwise starts in the first circumstance it allows.

### What a Circumstance Changes

- **The check bonus.** A check the action rolls takes the current circumstance's bonus.
  The roll shows it as a **Circumstance** term, separate from the **Situational bonus** a player types.
- **Which circumstances a step allows.** Each recipe step allows every circumstance or only the ones you tick.
  Step 1 always allows the start circumstance.
- **Rules.** A rule can use the **Circumstance** source, which holds while the current circumstance is, or is not, one you pick.
  The editor offers it only while circumstances are on, in an action's availability and effect rules, every-session rules and Adjustment **While** rules.
  It is not offered in a step's **Ends when** rules or a **Produced when** line.
- **Amounts.** A cost, effect or roll formula can read `@circumstance.` followed by a circumstance's id, which is 1 while that circumstance is current and 0 otherwise.
  A counter's start formula cannot read it.

---

## Authoring a Recipe

In an Iterative system every recipe resolves as Iterative.
Open a recipe from **Recipes** and use its **Overview** first.
Select **Save recipe** when you are done, which returns you to the Recipes list.

### Counters, Steps and Actions

The **Counters** card holds the counters the recipe uses.
Select **+ Counter**, or **Add all {count} counters** to add every counter the recipe does not use yet.
Give each a **Start** value, a **Min**, a **Max** and a **Target**.
The max and the target are optional.
A start can be a number, or a formula whose dice roll once when the step starts.
**Player sees** shows or hides the counter for players.
A recipe needs at least one counter.

{% include screenshot.html case="manager-recipe-edit-iterative-docs" caption="The Overview of an Iterative recipe, with its Counters card." %}

A recipe is a single step or several steps, and **Overview** switches between them.
Each step starts when the one before succeeds, and counters carry on between steps.
Collapsing a multi-step recipe to one step keeps step 1 and removes the others with their result sets, so Fabricate asks first.
A recipe can have several steps only while **Multi-step recipes** is on in **Crafting** > **Settings** > **Features**.
Turning it off keeps every recipe's steps, but a recipe with steps cannot be started until you turn it back on.
Fabricate asks first with **Disable multi-step recipes?** and lists the affected recipes.

Each step, or the single piece of work, sets up these things.

- **Actions** lets players use **All actions**, including actions you add later, or **Only these**.
  A step that allows no actions cannot be worked.
- **Circumstances in this step** appears while circumstances are on.
  Untick a circumstance to narrow the step to those still ticked.
  Step 1's start circumstance is always ticked.
- **Counters in this step** can **Hide from players** or **Lock** each counter.
  A locked counter does not change in this step.
- **Ends when** holds **Success** and **Failure** rules over counters, the session number or the previous action.
  Success needs all of its rules to hold, and failure needs any one of them.
  They are checked after every session, and success is checked first.
  A step with no success rule can never finish.
- **Recipe values** has one number for each recipe value the system defines.
  Leave a number blank and the step uses the value's default.

{% include screenshot.html case="manager-recipe-edit-iterative-multistep" caption="A multi-step recipe, where each step hides or locks counters and sets when it ends." %}

The recipe's **Tools** and time requirement apply to each step as in other modes.
A step that needs a Tool cannot be worked while the character does not hold it, and the Tools are used when the step ends.
A step with a time requirement cannot be worked until that time has passed.

### Starting Counter Contributions

The materials a step consumes when it starts can raise or lower the starting value of the counters the recipe tracks.
A component carries the rules in the **Starting counters** card of its editor, described under [Starting counters]({% link components/index.md %}#starting-counters).
The card appears only in an Iterative system.
Each rule sets a counter, **Add** or **Subtract**, an amount, **Once** or **Per unit**, and an optional **Up to** cap.

A recipe can replace those rules for one ingredient option.
On the recipe's Ingredients tab, select **Override for this recipe** on a component option and edit the copy.
**Use the component's rules** returns the option to the component's rules.

Contributions come only from the components that step consumes when it starts.
Step 1 adds them to its start value, and a later step adds its own to the value carried over.
Afterwards the value is held to the counter's **Min** and **Max**.
A contribution cannot be negative, so use Subtract to lower a value.

### Requirements

The **Requirements** tab sets which [Character Prerequisites]({% link world/rules/character-prerequisites.md %}) a character must meet to start the recipe.
Tick the prerequisites you want.
Fabricate checks them against the character's current data when step 1 starts, and later steps do not check them again.
A character who does not meet one is refused, nothing is spent and no workpiece is created.
A requirement the world no longer has still blocks everyone until you remove it.
**Who can attempt it** lists each player character and whether they meet the requirements now.

### Produced When

On the **Results** tab each result set carries one or more **Produced when** lines.
A line names **Success or failure** and, optionally, **Conditions** over counters.
When a step ends, its result sets are checked from top to bottom and the first one with a matching line is produced.
If none match, nothing is produced.
A result set with no line is never produced, and a failure result set is produced only by its own line.

A step before the last needs no result set, because its work carries into the next step.
The last step should produce something on success, and the editor warns when it does not.

### Resting After the Goal

A step can make its result wait after the step succeeds.
Set **Rests after the goal is met** on the recipe's **Overview**, in years, months, days, hours and minutes.
Once the step succeeds, its result waits that long in game time, and sessions cannot speed it up.
The next step cannot start until the rest has passed, and a step that fails never rests.
A rest counts a day as 24 hours.
A player cannot cancel while the step rests, and cancelling a workpiece whose result is still held forfeits that result.

**Called** names the rest, such as "Tempering", and **What happens** is an optional description.
Players see both as you write them, and a rest with no name shows only "Resting".
See the [Journal]({% link player-app/journal.md %}#resting) for how players see it.

### Result Macros

While **Property macros** is on for the system, each result set on the **Results** tab ends with **Result macros**.
In an Iterative system the switch reads **Result macros**.
It has a drop zone for each component result in the set.
Drop a script macro on a zone to link it to that result, or drop another to replace it.
**Unlink macro from** the item removes it.
A chat macro is refused.
When the step ends, the macro runs on each item that result makes, with the step's final counter values, and it knows whether the step succeeded or failed.
A linked macro that no longer resolves shows **Missing macro**, and its item is made unchanged.
With the feature off, links are kept and no macro runs.
Script authors can find the macro context in [CraftingEngine]({% link api/crafting-engine.md %}#pipeline-steps).

{% include screenshot.html case="manager-recipe-edit-iterative-results-macros" caption="A result set with a linked Result macro." %}

---

## Checking a Recipe

A recipe in an Iterative system carries one of three statuses in the recipe editor's header and in the Recipes library.

- **Needs iterative setup** means the recipe has no counters, or a step has no success rule.
- **N blocking** means the recipe has issues that stop it being started.
- **Ready** means the iterative setup is finished and the recipe can be started.

The recipe's **Validation** tab lists every check and issue.
A recipe with blocking issues cannot be enabled.
An issue in the system's counters or actions stops players starting the recipe but does not stop you enabling it.
A result set that no line produces is a warning, which does not stop you enabling the recipe.

{% include screenshot.html case="manager-recipe-edit-iterative-validation" caption="The Validation tab, with the blocking issues of an unfinished recipe." %}

While recipes in the system still need iterative setup, the Recipes library shows a warning above its filters with the count.
A recipe imported into an Iterative system that still needs setup arrives disabled.
See [Import & Export]({% link crafting-systems/import-export.md %}).

When workpieces of a recipe are in progress, the editor says how many.
They keep the counters, rules and routes they started with, and your changes apply to workpieces started after you save.

### Try a Recipe in the Preview

The **Preview** tab, just before **Validation**, runs the recipe as a dry run for one character.
It uses the recipe as you have it now, with unsaved edits included.
Nothing is saved, posted to chat or changed, and nothing leaves any inventory.

1. Under **Simulate this recipe**, pick a **Character**.
   With **No actor** every character value reads as 0, so a start value or cost that reads one cannot be worked out.
2. Select **Start crafting**, or **Start step N** for a multi-step recipe.
   It is unavailable while the recipe has a blocking issue, and its note names the issue and the tab that fixes it.
   Starting also applies [starting counter contributions](#starting-counter-contributions), treating every ingredient as held and using each one's first component option.
3. Press an action's card to take one simulated session with the same rules as a real one.
   **Last session** says what it paid, changed and used up.
4. Keep going until a rule ends the step.
   The Preview says which rule ended it and what the step produces.
   **Restart** begins again.

Under **How the check is decided**, choose **Choose the outcome** to pick the outcome of each checked action yourself and test every branch without luck.
**Roll for** the character rolls with Foundry's dice instead.
If the character fails a requirement, **Treat as met** simulates the recipe for them anyway.
When circumstances are on, a **Circumstance** picker sets the circumstance the next session is worked in.
The Preview never runs a linked macro, and it names the macros that would run and the counter values they would receive.

---

## What Players See

In the **Crafting** tab an Iterative recipe shows a strip headed **What this recipe works toward**, which says what it **Succeeds when**, **Fails when** and **Produces**.
**Start crafting** creates the workpiece and takes the first step's inputs once.
A character who does not meet the recipe's requirements sees **Requirements unmet** and cannot start it.
After the start the button reads **Continue in Journal**.

The **Journal** opens the workpiece.
Under **Choose an action** each action is a card that shows whether it rolls the check, what it costs and why it cannot be taken yet.
Costs are paid even if the check fails.
Counters you hide are not shown, and the player picks which option of an action's material to use.
Each later step starts from a **Start step N** button, which takes that step's inputs.
See the [Journal]({% link player-app/journal.md %}#iterative-workpieces) for the rest of the workpiece.

When the system limits sessions, a player with none can take only a free action.
While a step rests after its goal, players can neither take actions nor cancel until the rest has passed.
A GM must be online for a player's action to apply.
A player can cancel a workpiece from the Journal after a confirmation, and there is no pause.
Whether cancelling returns the inputs taken depends on the system's cancellation setting, and it never returns materials an action already used up.

---

## Moving a World Back to an Older Version

{: .warning }
> An older version of Fabricate does not know Iterative mode, so an Iterative system's recipes would not behave as you set them up.
> Switch the system out of Iterative mode before you move a world back, and back up your world first.

---

## See Also

- [Recipes overview]({% link crafting/recipes/index.md %}) compares all resolution modes side by side.
- [Crafting Settings]({% link crafting/settings.md %}) covers the mode, visibility and feature controls.
- [Multi-Step Recipes]({% link crafting/recipes/multi-step.md %}) explains how steps work in the other modes.
- [Crafting Checks]({% link checks/crafting.md %}) configures the check that actions roll.
- [Journal]({% link player-app/journal.md %}) is where players work a workpiece and pick an action's materials.
