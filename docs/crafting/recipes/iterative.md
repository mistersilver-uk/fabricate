---
layout: default
title: Iterative Mode
parent: Recipes
nav_order: 6
grand_parent: Crafting
---

# Iterative Mode

In Iterative mode a crafter works a piece over many sessions.
Each session the player chooses an action, such as stoking a fire or hammering a blade.
Each action spends and changes **counters** you define, and rules you set decide when the work is finished and what it produces.

{: .gm }
> Only a GM can switch a system into Iterative mode and author its counters, actions and recipes.

---

## Rules

- Every step of a recipe has exactly one set of ingredients.
- The numbers a piece carries are counters, such as how finished it is or how much heat is left.
  Fabricate gives no counter a special meaning.
  What a counter does is set by the actions and recipe steps that use it.
- Players choose from actions, and each action says what it costs, whether it rolls the system's crafting check, and what it changes.
- An action can also use up **materials**, which are components or currency taken from the character's inventory every time the action is taken.
- Each step ends by its own success and failure rules, which are checked after every session.
- The result sets a step produces are chosen by the **Produced when** lines you give them.
- One crafting check serves the whole system, and each action either rolls it or does not.

While a player is working a recipe, the work in progress is called a **workpiece**.

---

## Choosing the Mode

Open **Crafting** > **Settings** and look at the **Recipe resolution mode** card.
It offers six modes, with **Iterative** last, and a **Current** badge marks the saved one.

Pressing another mode does not change anything yet.
It marks that card **Selected** and shows a warning card directly below the resolution mode card that says what the switch keeps, marks, drops and deletes.
Nothing is written until you press the warning's Save button, which reads **Switch to Iterative** when you are moving into Iterative mode.
Press the warning's Keep button, which names the current mode, or press the saved mode's card again, to discard the selection.

If you leave the page while a mode is selected, Fabricate asks whether to **Save**, **Discard Changes** or **Keep Editing**.
Turning a feature on or off on the same page keeps your selection and does not ask whether to save it.

When the switch into Iterative mode succeeds, Fabricate opens **Counters**, because counters are the first thing a new Iterative system needs.

### Switching Into Iterative

The warning is headed **Switch {system} to Iterative?** and says that Fabricate does not guess an iterative setup.
Recipes keep everything Iterative mode can use and are flagged until you finish them.
Its rows report:

- How many recipes are kept, with their steps, ingredients, tools, time gates and result sets.
- How many recipes are marked **Needs iterative setup**, or that every recipe is.
  A recipe cannot be crafted until it has counters and each of its steps has a success rule.
- Each recipe that keeps only its first ingredient set, with the sets it drops.
  Iterative mode takes one ingredient set per step.
- **Result sets stay.** Any failure result set with no line is given a failure line, so it is produced when a step fails.
  Other result sets are produced only once they have a line.
- How many outcome-tier assignments are kept but unused.
  The links from check tiers to result sets stay in the recipe.
- How many crafting runs are in progress, when there are any.
- What to do next, which is to add counters, then actions, then set up each recipe step.

Switching into Iterative mode deletes no recipe.

{% include screenshot.html case="manager-crafting-settings-iterative-switch-in-docs" caption="The warning for a switch into Iterative mode, with its Switch to Iterative button." %}

### Switching Out of Iterative

The warning is headed **Switch {system} to {mode}?** and says that switching back restores the iterative setup.
When recipes will be deleted, it says instead that switching back restores the iterative setup, except for the recipes deleted below.
Its rows report:

- How many recipes are migrated, and any that cannot be and will be deleted, by name.
  When a recipe will be deleted, this row comes first.
- The counters and actions that are kept but unused, and that return if you switch back to Iterative.
- That each step's counters, end rules and routes are kept but unused, while its ingredients, tools, time gates and result sets carry over to the new mode.
  When a recipe will be deleted, the row adds that the deleted recipes' steps are not kept.
- How many recipes are marked **Incomplete** for the new mode until they have what that mode needs.
- How many workpieces are in progress, or that there are none.

A recipe is deleted only when its shape cannot fit the new mode.
Simple and Progressive keep one ingredient set and one result set with no steps, so a recipe with steps, or with several ingredient sets or success result sets, is deleted when you switch to either.
Alchemy has no steps, so a recipe with more than one step is deleted when you switch to it.
When a recipe would be deleted, the Save button turns red and the warning lists each recipe by name.
A deleted recipe is not restored by switching back to Iterative.

{% include screenshot.html case="manager-crafting-settings-iterative-switch-out-deletes" caption="The warning for a switch out of Iterative mode that deletes a recipe, with a red Save button." %}

Switching into Alchemy also turns Multi-step recipes off when they are on, and the warning says so.
The switch stays off if you later leave Alchemy.

### When Workpieces Are in Progress

Fabricate does not move a system into or out of Iterative mode while any of its crafting runs are in progress.
While there are any, each card the block applies to says so.
Into Iterative mode it reads **Blocked until the crafting run in progress is finished or cancelled.** for one run, or **Blocked until the 3 crafting runs in progress are finished or cancelled.** for three.
Out of Iterative mode it reads the same with **workpiece** or **workpieces** in place of crafting runs.
The warning repeats the sentence in a red notice, and its Save button is unavailable.
You can still select a mode, so the warning stays readable, but you cannot save it.

Switching between two modes that are not Iterative is never blocked.

---

## Counters

Open **Crafting** > **Counters** to define the numbers every workpiece in the system can track.
Recipes then choose which of them they use.

- **Add counter** creates a counter.
  Give it a name, which must not be empty and must not repeat another counter's name in the system.
- **Description** is for GMs only.
- **Limits** decide how the minimum and maximum are read.
  **No limit** reads no bounds.
  **Per recipe** uses the minimum and maximum as defaults each recipe can override.
  **Global** uses one minimum and maximum for every recipe.
  The minimum and maximum are kept if you switch the limit, so switching back restores them.
- A counter shows where it is used, as actions, steps and other uses (Action Adjustments, Every-session Effects and Start Rules), or **Not used yet**.

The screen saves as you go, so there is no Save button.
A minimum above a maximum is shown as an error and is a blocking issue until you fix it.
You can search the list.

If several counters share a name, for example from older data, the last of them in list order is open when you arrive, so you can rename it.
Once you open or close any row, the screen keeps your choice.

Deleting a counter asks first and names every action, recipe step and other use (Action Adjustment, Every-session Effect or Start Rule) that uses it.
Each of those will need another counter, because Fabricate does not rewrite them.
Workpieces already in progress are not affected.

---

## Actions

Open **Crafting** > **Actions** to author the choices players make at the workbench.
Every action is offered in every session of the system, subject to its prerequisites.
The screen lists actions as a list or a grid, with a search box and filters for **Rolls check**, **No check**, **Has issues** and category.
The category filter groups categories ignoring case and surrounding space, so `Smithing` and ` smithing ` share one entry.
An action with no non-blank category is under **No category**.
The action keeps the spelling you typed.
Each row shows its costs, its materials and its number of effects, and a count of blocking issues when it has any.

**New action** needs counters, because an action spends and changes them.
When the system has none, the empty state says to add counters first.

The action editor has one card for each part of an action.

- **Identity** holds the action's label, the description players read, its icon and its categories.
  When the action is already in every category the system has, a note under **Add** reads "{label} is already in every category."
  **Add** stays available, because its panel is where you remove one.
- **How it is taken** says whether taking the action **Uses a session**, and when it can be taken.
  A free action does not use a session.
  The card notes that nothing counts down, every-session effects don’t apply and the circumstance stays.
  The **Counters** rules come first, then the **Character** prerequisites described under [Prerequisites and Adjustments](#prerequisites-and-adjustments).
  You can add rules over counters, the session number, the previous action, or, while circumstances are on, the current circumstance, and choose whether **All must hold** or **Any one** is enough.
  With no rules, the action is allowed in every session.
- **Costs** are paid every session and before the check, whatever it rolls.
  Each cost takes an amount from a counter.
  With **Needs enough** on, the action cannot be taken while that counter is too low.
  With it off, the action pays what is left.
  The same card holds the action's **Materials**, described under [Materials](#materials).
- **Check** is either **Roll the crafting check** or **No check**.
  A failed check still uses up the session, because its costs are paid and any effects that match a failure apply.
- **Effects** are applied after the check, from top to bottom.
  Each one changes a counter or a status.
  The target list under **Counter or status to change** shows the counters first, then the statuses.
  A counter effect increments, decrements or sets the counter by an amount.
  A status effect is **Apply** or **Remove**.
  **Apply** takes an optional duration, labelled with how many sessions the status lasts.
  Leave the duration empty and the status lasts until removed.
  **Remove** takes no amount.
  An effect on a status that is no longer set up in Sessions is marked with a note that the status isn’t set up in Sessions and asks you to choose another.
  **Applies when** limits it to chosen outcomes, to a check that succeeded or failed, to a check total, or to rules over the workpiece.
  Leave it empty to apply every session.
  A collapsed effect names its conditions in its summary, for example "Increment Heat by 2 · when Failure or Success and Succeeded and Heat ≥ 3".
  Conditions join with "and" when the effect combines **All** and with "or" when it combines **Any**, outcomes inside one condition join with "or", and an effect with no condition reads "every session".

An amount can be a number, a formula with dice, character data, or the value of a counter.
A cost cannot roll dice.
Effects, **Every session** amounts and the other amounts offer an **Insert a value** menu that lists the counters, the session count and, in an effect, the check total.
A cost amount has no menu; the callout above its counters links to [Formulas and Counter Properties](#formulas-and-counter-properties).
While circumstances are on, it also lists an `@circumstance.<id>` token for each circumstance, in cost, effect and **Every session** amounts.
An amount that reads a circumstance deleted from Sessions is marked.
An amount that reads one while circumstances are off shows a warning, because it reads no circumstance until they are turned on.
See [Circumstances](#circumstances) for what the token reads.

### Formulas and Counter Properties

An amount is a formula.
It can be a number, dice such as `1d6`, character data such as `@abilities.dex.mod`, or a value read from the workpiece.

| Token | Reads |
| --- | --- |
| `@counter.<id>` | The counter's current value on the workpiece. |
| `@min.<id>` | The counter's lowest allowed value in this recipe step. |
| `@max.<id>` | The counter's highest allowed value in this recipe step. |
| `@target.<id>` | The value the counter is working toward in this recipe step. |
| `@sessionCount` | How many sessions the step has had. |
| `@check.value` | The total of the action's check, in an effect. |
| `@recipe.<id>` | A [recipe value](#recipe-values). |
| `@status.<id>` | The workpiece's current stacks of the status. |
| `@circumstance.<id>` | 1 while that circumstance is the current one, otherwise 0. |

`<id>` is the id of the counter, status, recipe value or circumstance, and the **Insert a value** menu writes it for you.
Not every amount reads every token.
A cost cannot roll dice or read the check.
A start formula reads `@min`, `@max`, `@target` and `@recipe`, and no other workpiece value.
An amount that reads a token it may not read is marked, and so is one that names a counter that does not exist.

{% include screenshot.html case="manager-iterative-actions-narrow" caption="The Actions screen, with each action's costs and effects." %}

Press **Save action** to keep your changes.
An **Unsaved** chip shows while you have changes, and leaving the editor asks first.
**Duplicate** copies a saved action.
Deleting an action asks first and names each recipe step and rule that uses it.
Workpieces already in progress keep the version of the action they started with.
An action with a blocking issue still saves, but players cannot take it until you fix it.

### Prerequisites and Adjustments

An action can name [Character Prerequisites]({% link world/rules/character-prerequisites.md %}).
A character must meet every one of them to take the action.
Fabricate checks them against the character's current data when the player takes the action, and before anything is rolled, spent or counted.
A character who does not meet one is refused and told they do not meet the action’s requirements.
The notice says nothing was spent and the session was not counted.
The same check runs before Fabricate looks at the character's remaining sessions.
A prerequisite that the system no longer defines counts as unmet.

An Adjustment changes the amount an action costs, or the amount an effect adds to a counter or takes from it.
It can apply to every action or only to chosen ones, and to one counter or to all of them.
It can have **While** rules over counters, the session number, the previous action and the active statuses, and those rules read the workpiece as the session began.
Adjustments are applied in the order they were authored, with the ones that add or take away first and then the ones that multiply.
An amount that an Adjustment has changed never falls below zero.
An Adjustment never changes an effect that sets a counter, a status effect or an every-session effect.
An Adjustment whose amount reads the check total is skipped when the action rolls no check or the check is off.
Each session records which Adjustments changed which cost or effect.

An Adjustment or a prerequisite list that cannot be read, including a rule that does not make sense, refuses the action, and the notice says the action’s setup can’t be read and asks the player to ask the GM to review it.
Nothing is spent and the session is not counted.

On an action card, a cost shows what it will cost after Adjustments.
A hazard, an effect that applies whatever the check gives, also shows its changed amount, unless the amount rolls dice.
A hazard that rolls dice shows the amount as you wrote it, because the dice are not rolled until the session.
The Preview shows the same cards and the same refusals, judged against the character you picked.
A card whose prerequisites are unmet says so and keeps its costs.
A card whose cost the workpiece cannot pay reads "Needs {amount} {counter}; the piece has {value}", as the Journal does, and names a counter the players do not see.

You author Adjustments inside a status on the **Statuses** card of the Sessions screen, described under [Adjustments](#adjustments).
You choose an action's prerequisites in the action editor, under **How it is taken**.
The **Character** group there shows each one as a chip with a cross to remove it, and **+ Prerequisite** opens a searchable picker over the world's Character Prerequisites that are not yet chosen, where each option shows its rule and picking one adds it.
**Manage prerequisites** opens the world's prerequisite library.
With none chosen, the editor reads "Anyone at the workbench can take this action."
A chosen prerequisite that the world no longer has shows a notice with **Remove**.

A recipe can name Character Prerequisites of its own.
A character must meet every one of them to start the recipe.
Fabricate checks them against the character's current data when the first step starts, before anything is rolled, spent or created.
A character who does not meet one is refused and told they do not meet the recipe's requirements.
The notice says nothing was spent, and no workpiece is created.
Later steps do not check them again.
A prerequisite that the system no longer defines counts as unmet.
You author them on the recipe editor's **Requirements** tab, described under [Requirements](#requirements).

---

## Materials

An action can use up materials each time a player takes it.
A material is a component and a quantity, or an amount of currency.
Materials are separate from the other two things a piece costs.
A counter cost comes out of the piece's counters.
A recipe's ingredients are taken once, when a step starts.
Materials come out of the character's inventory on every session of the action.

### Authoring Materials

Open an action in **Crafting** > **Actions** and look at the **Costs** card.
Under the counter costs, **Materials** explains that they are used up from the character’s inventory.
It adds that a character who does not carry enough cannot take the action.
An action with none reads **No materials.**

- Press the dashed **Material** button, labelled **Add a material**, to add one.
  It offers a component, and a currency while the system's currency is turned on.
- Each material is satisfied by **any one of** its options.
  A single option is the whole material.
  To let the character use whichever of several they carry, add an alternative with **or…** on the option or with **Alternative** on the group.
  The group reads "the character uses whichever one they carry".
- A component option takes a component and a whole quantity.
  A currency option takes an amount in one of the world's currency units.
- Removing the last option of a material removes the material.
- An action holds up to 32 materials, and the add button goes away at that limit.

The Actions list shows each material on the action's row, with its options joined by "or", such as "Coal ×1 or Charcoal ×2".
An action with no costs and no materials reads **None**.

A material that cannot work is marked on the action with a line such as "Material 1: choose a component." or "Material 1: currency is turned off for this system."
An option that names a component no longer in the system shows its id beside a disabled **Missing component** tag.
An option that names a currency the world no longer has shows **Unknown currency** instead.
Remove the option and choose another.

- A material that names a missing component or currency is a blocking issue.
  Players cannot start a recipe while one of its steps allows that action, and a player who is already working a piece cannot take the action.
  It does not stop you enabling the recipe.
- A currency option while the system's currency is turned off is marked too.
  It blocks only when every option of its material is currency, because the character could still use another option.
  Otherwise it is a warning, and the currency option never counts as available.
- Both appear under **Actions** in the system's validation report, opened from **Validation** in the Crafting menu.

Deleting a component never changes the actions that use it as a material.
Each option that names it becomes a blocking issue instead.
The delete confirmation and the bulk edit note both count the crafting actions affected, and the confirmation names them.
Workpieces already in progress keep the materials they started with.

### How a Material Is Chosen

A material with one option uses that option.
A material with several options uses the one the player picks on the action's card in the Journal.
With no pick, it uses the first option, in the order you listed them, that the character can cover.
Component options count what the run's component sources hold, which is normally the crafting character's inventory.
Currency options count what the character can pay.

Fabricate decides a card's materials in the order you listed them, and each counts what the earlier ones take.
Two materials that name the same component, or that are paid from the same purse, share what is held.
A component that serves as one of the step's Tools is never used up as a material.

If no option of a material can be covered, the action cannot be taken.
Nothing is spent and the session is not counted.
The same holds when a player's pick is no longer held while another option would cover.
See [Journal]({% link player-app/journal.md %}#materials-on-an-action-card) for what players see.

### Used Up and Never Returned

An action's materials are used up in the same operation that records the session.
They are used up whatever the check gives, and even when the check fails.
A session that is refused uses up nothing.
If Fabricate cannot confirm a spend, the run asks the GM to recover it, as it does for any uncertain change.
See [Journal]({% link player-app/journal.md %}#gm-authority-and-recovery).

Materials are never refunded.
Cancelling a workpiece does not return them, whatever the system's cancellation setting says.
Neither does a failed step, and a step's history and its card on the **Crafting** tab list only the inputs it took when it started.
With refunds on, the cancel confirmation of a step that used a material adds "Materials already used up stay spent."

---

## Sessions

Each action a character completes uses one session, on any workpiece in the system.
A free action does not.
Open **Crafting** > **Sessions** to set where characters get sessions, what changes between sessions, the circumstance each session is worked in and the statuses and adjustments that actions share.
The **Session supply**, **Circumstances**, **Every session**, **Statuses** and **Recipe values** cards save each change as you make it, so the screen has no header buttons.

- **Session supply** is **No limit**, **Game time**, **GM grants** or **Both**.
  With **No limit**, characters can complete as many sessions as they like.
  With **Game time**, sessions come only from the world clock.
  With **GM grants**, characters only get sessions when you grant them.
  With **Both**, characters gain them from game time and you can grant more.
- **New characters start with** sets how many sessions a character begins with.
  It is off under **No limit**.
- **1 session every** sets the game time between sessions, in **Hours** or **Days**, and **Bank** sets the most unspent sessions a character can bank, or **No limit**.
  Both are off unless the source uses game time.
  Winding the clock back never takes sessions away.
- A summary line under the card restates the choice in words.

{% include screenshot.html case="manager-iterative-sessions-time" caption="Sessions, with the Game time source." %}

A system whose session settings cannot be read shows only a notice that says so.
The settings are kept as they were saved, so no character can spend a session.
**Reset to defaults** is the way out.

### Character sessions

The **Character sessions** table lists each player character with the sessions it can spend at the current world time.
Search by character or player, and page the table at 6, 12 or 24 rows.
The caption reads "{shown} of {total} characters" (or "{shown} of 1 character" for one): the rows your search matches across every page, out of every player character.
A world with no player characters shows "No player characters in this world." in place of a search.

- Each row has a stepper for one more or one fewer session, and an **Undo** that returns the row to its saved count.
- **+1 to these** (**+1 to everyone** when no search narrows the rows) adds one session to every row shown, so a search narrows who gets it.
- A changed row is marked, and its text says it changed.
- The table has its own **Discard** and **Save**, because the counts live on the characters and not in the system.
  **Save** writes only the changes, as additions, so a session spent or gained meanwhile is never overwritten.
  It reads "Saving…" while it is out.
- A save that got no answer is tried once more.
  When some rows fail, those stay unsaved under a warning that names the characters.
  **Retry** sends only the failed rows, and the rows are held until it settles.
- Rows are editable only under **GM grants** or **Both**.
  Under **No limit** they stay readable, searchable and paged, but the steppers, **+1 to these**, **Undo** and **Save** are off.
  Under **Game time** the screen notes that sessions come only from game time.
- Counts follow the world clock, so a row updates as time passes.

Switching to a source without grants discards unsaved rows.
Leaving the screen with unsaved rows, including a switch to another system, asks whether to save or discard them first.
See [Journal]({% link player-app/journal.md %}#sessions-to-spend) for how players see the pool.

### Circumstances Card

The **Circumstances** card sits after **Session supply** and before **Every session**.
It authors the system's circumstances, which [Circumstances](#circumstances) explains.

- The switch turns circumstances on or off.
  While it is off the card says every session plays the same way, and the rail does not count them.
- **The first session is** picks the start circumstance.
- **Circumstance roll** holds the dice formula that picks the next circumstance.
  Under it, the card reads the roll as **Rolls N to M**, or as **Dice and character data** when the formula reads workpiece state.
  Each circumstance's range shows its odds on that roll, exact as **N%** or sampled as **≈N%**.
  A circumstance with no range reads **Follow-up only**, and one on a roll that reads workpiece state reads **Varies**.
- **Add circumstance** creates a row.
  Every row is open, and each control sits under its own label: **Circumstance** (the name), **Colour** from the tint picker, **Circumstance roll** (the two ends of its roll range, with its odds) and **Check bonus**.
  Under them are an optional description shown to players and **Next session**.
  Rows can be moved up or down, and list order decides which range wins a shared total.
- **Next session** says what follows that circumstance.
  **Roll again** leaves the choice to the circumstance roll, and the row reads "on the circumstance roll."
  **Always** takes the follower every time.
  **Only on a roll** adds a roll of its own with its own range, so the follower is taken only when that roll lands in it.
  A name must not be empty and must not repeat another circumstance's name.
- A row with a fault, such as an empty name or a range that overlaps another, marks it on the row, because no row is ever hidden.

Removing a circumstance asks first.
The confirmation lists every place that names it, including the start, other circumstances' followers, the circumstance roll and any `@circumstance` expression.
Each of those will need another circumstance, because Fabricate does not rewrite them, and workpieces in progress keep the circumstances they started with.

### Every Session

**Every session** lists effects that apply in order after each session that does not end the step.
The list is always open, and each effect shows its own **Only when** rules.

- **Add every-session effect** creates an effect.
  Give it an operation, a counter and an amount.
- **Only when** holds optional rules.
  Leave it empty to apply the effect after every session.
  Choose whether **All must hold** or **Any one** is enough.
- **Description** is shown to players, for example "The piece cools between sessions."
  It sits at the top of the effect, on the same line as its number.
- Remove an effect with its remove button.
  It is removed at once, with no confirmation.

An every-session effect reads the state after the action has run.

### Statuses

**Statuses** lists the statuses that actions can apply to a workpiece.
A status counts down by one after each session, except the session that applied it.

- **Add status** creates a status.
  Every row is open.
  The **Name** is at the top of the row, then **Description** (what players see) and **Max stacks** share one line, the stepper as tall as the description.
  The name must not be empty and must not repeat another status's name in the system.
- Each status reads **Applied by N actions**, **Applied by 1 action** or **Not applied by any action yet**.
- Under that, a status lists its **Adjustments**: the adjustments that apply while it is active, each in line with the **Effect** and **While** controls the **Adjustments** card offers, but with no name of its own, because players see only the status's name and description.
  A bin beside the **Effect** controls removes an adjustment.
  **Add adjustment** inside a status adds one that applies while that status is active, so its **While** rules never list the status and offer no **Active status** source; the other rules must all hold.

Deleting a status asks first and names every place that uses it.
Each of those will need another status, because Fabricate does not rewrite them.
Workpieces already in progress keep the statuses they started with.

### Status Rules

A rule list offers **Active status** as a source, next to counters, the session number and the previous action.
Choose the statuses and whether the active status **includes** or **doesn’t include** them.
Both an action's availability rules and an effect's **Applies when** rules can use it.

### Adjustments

Every adjustment belongs to a status: it changes what actions cost, or how much they move a counter, while that status is active.
You author them under **Adjustments** inside the status on the **Statuses** card, which [Prerequisites and Adjustments](#prerequisites-and-adjustments) explains in general.
There is no separate card, and no adjustment that applies to every action regardless of status.
Every change saves as you make it.
With none, the status says every cost and effect is exactly what its action says.

- **Add adjustment** inside a status appends an adjustment that adds 0 to every cost, so it changes nothing until you edit it, and applies while that status is active.
- Each adjustment has no name of its own, because players see only the status's name and description.
  Its **Effect** line has these choices, with a bin at the end to remove it at once, with no confirmation.
  **Change** is **Increase**, **Decrease** or **Multiply**.
  **What it changes** is the cost, the increase or the reduction.
  **Counter** is one counter or all counters.
  **Actions it applies to** is all actions, one action or an action category, picked from a searchable list grouped as All actions, then categories, then actions.
  **Adjustment amount** is a number or a formula.
  A category matches regardless of letter case and surrounding space, so `Fire` matches `fire` and ` Fire ` but not `Fireball`.
- **While** holds optional extra rules, all of which must hold as well as the status being active.
  The status itself is never listed as a rule, and **Active status** is not offered there.
  With no extra rule the adjustment applies whenever the status is, and that is not a fault.
- Each adjustment restates itself as a sentence, for example "Multiplies the cost of Heat for Fire actions by 0.5."
  One that cannot be read states no sentence and is marked on its row.
  One that matches no action is marked too.
- A status notes that increases and decreases apply before multipliers, whatever the order.

{% include screenshot.html case="manager-iterative-modifiers" caption="A status with its adjustments, each with its Effect, While rules and summary." %}

### Recipe Values

A recipe value is a number that each recipe sets for itself, such as a target quality.
The **Recipe values** card is the last card on the Sessions screen.
Amounts read a value through its token, `@recipe.` followed by the value's id, and the token is shown on the value's row.
The id is made when you add the value and never changes, so renaming a value breaks nothing that reads it.

- **Add recipe value** appends "New value" with a default of 0.
- Each row has a name and a **Default** number.
  An empty or repeated name, or a default that is not a number, is shown on the row and not saved.
- A value's default is what a recipe uses until it sets its own.
  Each step of a recipe can set its own, as [Recipe Values in a Step](#recipe-values-in-a-step) describes.
- Remove a value with its remove button.

Removing a recipe value asks first.
The confirmation lists every amount that reads it and every start formula that reads it, and it names the steps that set it.
Amounts that read it will block new workpieces until you change them.
Workpieces in progress keep the values they started with.

A field offers only the tokens it may read.
A start formula offers `@recipe` and not counters or the session count.

### Validation and the Rail

The **Sessions** item in the Crafting menu counts every-session effects, statuses and Adjustments, plus circumstances while the Circumstances switch is on.
Recipe values are not counted.
A status, adjustment or recipe value issue is listed under **Statuses, adjustments and values** in the system's validation report.
An every-session issue is listed under **Sessions**.
Both link to the Sessions screen with **Open sessions**.

An Iterative system's Crafting menu ends with a **Validation** entry that opens that report, titled **Validation**, with each issue linking to its record.
The report opens with a verdict card and groups its issues, with blocking issues above warnings; see [System Overview]({% link crafting-systems/system-overview.md %}).
Its badge counts blocking issues only, and is absent when there are none.
The **Overview** button in the rail still counts critical and warning issues.

---

## The Crafting Check

An Iterative system has one crafting check for the whole system.
Set it up in **Checks** > **Crafting**, which shows the routed check editor described in [Check and difficulty](#check-and-difficulty).
See [Crafting Checks]({% link checks/crafting.md %}) for how checks work.

{% include screenshot.html case="manager-iterative-checks-crafting" caption="The Crafting check settings for an Iterative system." %}

An action that rolls the check cannot be taken while the check has no roll formula.
The action editor then says that the system has no crafting check set up and points you to Checks, or to choosing **No check**.
That action carries a blocking issue, so its editor header reads "1 blocking", and it counts in the **Actions** screen's issue chip and in the **Crafting** > **Validation** badge.

**Crafting** > **Settings** shows the check's facts in a read-only **Crafting check** section, with an **Open Checks** button.
It edits nothing, and it appears only while the saved mode is Iterative.
When the check has no usable roll, it reads **Not set up.**
The same facts appear in the **Check** card of the action editor.
A check with a name (see [Naming the check]({% link checks/crafting.md %}#naming-the-check)) labels the facts in the action editor with that name, and with none they are labelled **Crafting check**.
The action editor's note names the check too, and its facts sit above the difficulty, the bands and the outcome ladder.
Each fact has a one-line explanation under its value.
The facts are:

- **Roll**, the roll formula.
- **What the roll produces**, either **Add the dice** or **Count successes**.
- **Which way is better**, whether a higher or a lower result is better.
- **Measured against**, shown for a relative check only.
  It reads **Fixed difficulty**, **Character value** or **Successes needed**.
- **Outcomes**, either the number of outcome tiers (for example **3 outcome tiers**), **Pass or fail** for two tiers, or **1 outcome**, with the outcome names listed.

### Check and difficulty

**Checks** > **Crafting** opens with an **Iterative** callout.
It reads **Check** · Optional, **Outcomes** · the number of tiers, and **Difficulty** · Per action.
It says that actions that roll the check roll it once per session, and that the outcome decides which of their effects apply.

The **Action difficulty tiers** card lists the tiers an action can pick as its difficulty.
Each tier carries a **Used by** line naming the actions, recipe overrides and recipe Check tiers that use it.
A tier nothing uses reads **Not used yet**.

The editor has four sections: The roll, Outcomes, Triggers and Modifiers.
It has no On failure section, because those policies do nothing for an iterative check.

#### Turning the check off

The switch on the Crafting rail turns the check on or off.
It is staged, and it is saved with **Save checks**.

Under it, **When off, every session lands on** picks the success tier, called the **Landing Outcome**, that every rolling action lands on while the check is off.
The picker is disabled while the check is on.
When no Landing Outcome is chosen, the least demanding success tier is used.

While the check is off, a pane replaces the editor.
It says every session succeeds, and it keeps the difficulty tiers and outcome tiers for when you turn the check back on.
A landed action is not rolled, so it records a success with no value.

If an action rolls the check, the check is off and no success tier resolves, the setup is blocked.
Choose a success tier under **When off, every session lands on** to clear it.

#### Setting an action's difficulty

In the Action editor, the **Check** section of an action that rolls the check shows a difficulty control.
Its title names the check's unit, such as **DC · this action**, **Target · this action**, **Successes needed · this action** or **Difficulty adjustment · this action**.
It appears only while the check is on and reads a difficulty.
The title, the hint under it, the pick, and any fault or kept-value note sit together in one well.

The hint says what the number is for the check's unit.

- A DC check reads:
  **The total to meet or beat.**
  **Pick one of the check's difficulty tiers, or set your own DC.**
- A roll-under check reads:
  **The total to stay at or under.**
  **Pick one of the check's difficulty tiers, or set your own target.**
- A successes check reads **Net successes this action needs to succeed.**
- An adjustment check reads one of two lines.
  Add reads **Added to the character's value before rolling under it.**
  **Negative is harder.**
  Multiply by reads **Multiplies the character's value before rolling under it.**
  **Below 1 is harder.**

Screen readers announce the hint with the pick.

The pick has three kinds of choice.

- **Default** uses the recipe's Check tier when the recipe has one, and the check's base difficulty otherwise.
  Its second line reads **A recipe's Check tier, else the base**.
- A **difficulty tier** uses that tier's value, shown beside its name.
- **Custom** uses a number you set for this action only.
  The number is a field that is enabled only on Custom.
  On any other pick it shows the value that pick resolves to, so choosing Custom starts from the number you were just looking at.

Under the well, the bands and the outcome ladder show what the check gives at that difficulty.
Under an adjustment check, an example says what target a character value of 10 gives at the chosen adjustment.

A pick writes either a tier or a custom value, never both.
Every write keeps the values the check does not read, so a Dormant Override is never cleared.
When the action holds a custom value for another kind of check, a note names that value and says the check does not read it.
The value is named and not edited.
An action whose tier no longer exists keeps a warning, and a multiplier at or below zero is refused.

While the check is off, the section says every session of every action succeeds and links to **Checks**, and it shows no difficulty.
A fixed check reads no difficulty, so it shows no control.
An action with **No check** shows none either, and it keeps any difficulty it already holds, which does nothing until the action rolls again.

#### Setting a difficulty for one recipe

The recipe **Overview** has an **Action difficulty** card after its steps.
It lists the actions this recipe overrides, one row each, with a control to pick a tier or a custom value for that recipe only.
With no overrides the card reads "Every action uses its own difficulty in this recipe."
Under each action's name a line says what the action would use without the override, such as the action's own tier or the recipe's Check tier.
The card is hidden while the check is off, when the check is fixed, and when the system has no usable check.

**+ Override an action** adds a row for a rolling action that the recipe's steps allow and that has no override yet.
It is always shown.
When nothing can be added it is read-only and a visible reason sits beside it.
The reason reads "Every action uses its own difficulty in this recipe." when every such action already has an override, and "No other action the steps allow rolls the check." when none rolls.
The new row starts at the difficulty the action would use without the override.
**Default** on an override row is the check's base difficulty, because the override replaces the action's own pick and the recipe's Check tier.
The **×** button on a row stops overriding that action.

An override whose action no longer rolls, or is no longer allowed by the recipe's steps, stays on the card with a warning that it does nothing.
The recipe's **Check tier** is the base for every action that has no difficulty of its own.
Its picker carries the hint **Actions without their own difficulty roll against this tier.**

#### Which difficulty a roll uses

A roll is measured against the first of these that applies:

1. The recipe's override for that action.
2. The action's own difficulty tier or custom value.
3. The recipe's Check tier.
4. The check's default.

A custom value is read from the one field the check's evaluation reads, and a value held for another field is a Dormant Override that does nothing until the check reads that field again.
A fixed check reads no difficulty.
The difficulty is captured when the attempt is described, so a take never works it out again.
A run that has started follows the check in its accepted terms, so switching the check afterwards does not change it.

---

## Circumstances

A **Circumstance** is the state one Crafting Session is worked in, such as a steady fire or a flaring one.
A system lists its circumstances, and while circumstances are on a workpiece is in one of them unless its step allows none.
A system with no circumstances, or with them switched off, picks no circumstance and adds no bonus, and its attempts record no circumstance.
Each circumstance has a label and these optional parts.

- A **range** is the inclusive span of Circumstance Roll totals that picks it.
  Either end can be left open, and a circumstance with no range is reached only as a follower.
- A **check bonus** is a whole number added to the crafting check while the workpiece is in that circumstance.
- A **follower** is the circumstance that comes next.
  It is taken **always**, or, when it is rolled, only when its own roll lands in its own range.

The system names a **start circumstance**, which step 1 starts in.
A later step keeps the circumstance the earlier step ended in when it allows it, and otherwise starts in the first circumstance it allows, in list order.
Starting a step rolls no dice.

### How the Next Circumstance Is Chosen

After a Crafting Session that does not end the step, Fabricate picks the circumstance for the next session.

1. If the current circumstance has a follower the step allows, it is taken when it is set to always, or when its own roll lands in its range.
2. Otherwise Fabricate draws the **Circumstance Roll**, which is a dice formula the system sets.
   The first circumstance in the list whose range holds the total is taken when the step allows it.
3. A total that lands on a circumstance the step does not allow is rolled again, up to 20 rolls in all.
   A total that lands in no range, or 20 rolls that find nothing allowed, keep the current circumstance.

A free action, a step that is resting, and an attempt that ends its step keep the circumstance and roll nothing.
The Circumstance Roll and a rolled follower's roll can read counters and the session number, and the `@circumstance.<id>` value described below.

### What a Circumstance Changes

- **The check bonus.** A check the action rolls takes the current circumstance's bonus.
  The roll prompt and the check's readout show it as **Circumstance +N**, never under the circumstance's own label.
  It is separate from the **Situational bonus** a player types, and turning off **Offer a situational bonus** never removes it.
  A circumstance with a bonus of 0 adds nothing.
- **Allowed circumstances.** Each recipe step can allow every circumstance or only the ones you list.
  The start circumstance is always allowed on step 1, so a step cannot strand its own start.
- **The circumstance rule source.** A rule over counters can use the **Circumstance** source.
  It holds while the current circumstance is, or is not, one of the circumstances you pick.
  It works in an action's availability, an action's effect rules and **Every session** rules.
  The editor offers it only while circumstances are on, and never in a step's **Ends when** rules or a **Produced when** line.
  A rule that reads it while circumstances are off shows a warning, and a rule that names a circumstance deleted from Sessions is marked.
- **`@circumstance.<id>`.** An amount, cost, effect or roll formula can read `@circumstance.<id>`, which is 1 while that circumstance is the current one and 0 otherwise.
  A counter's start formula cannot read it.

Each logged attempt records the circumstance it was worked in, the bonus its check applied, every follower roll and Circumstance Roll total in the order drawn, and the circumstance in force afterwards.
A workpiece keeps the circumstances it started with, so a later edit to the system changes no workpiece in progress.

---

## Authoring a Recipe

In an Iterative system every recipe resolves as Iterative.
The Recipes page lede says so, and the recipe editor offers the iterative parts below.

**Overview** holds the recipe's **Counters** card.
Add the counters the recipe uses, and give each a **Start** value, a **Min**, a **Max** and a **Target**.
The max and the target are optional.
A start can be a number, or a formula whose dice roll once, when the step starts.
**Player sees** hides a counter from players.
A recipe needs at least one counter, and **Add all {count} counters** adds every counter in the system that the recipe does not use yet.

### Starting Counter Contributions

The materials a step uses up can raise or lower the starting value of the counters the recipe tracks.
Each component can carry rules for this, and a recipe can replace them for one ingredient option.
A recipe's own rules for an option replace the component's rules, even when the recipe's list is empty.
A step's contributions come only from the components that step start consumes.
Step 1 adds them to its start value, and a later step adds its own to the value carried over from the step before.
Earlier steps' contributions persist only through those carried counter values, and they are never applied again.

A rule adds or subtracts an amount, which can be a number or a formula with dice.
A rule counts once per unit used, or only once.
A per-unit amount is worked out once and multiplied by the units used.
A rule can also cap how much it contributes, and the cap applies after the multiplication.
An ingredient option that used no units contributes nothing, whatever its rules say.
A rule for a counter the recipe does not track does nothing.
A locked counter still receives contributions, because a lock only stops actions.
After the contributions the value is held to the counter's **Min** and **Max** again.

An amount that comes to a negative number flips the rule: adding it lowers the counter and subtracting it raises the counter.
Tick **Floor at 0** on a rule to count a negative amount as 0, so a subtract of -2 subtracts nothing instead of adding 2.
Use it for amounts that read a character's ability modifier.
A step refuses to start, and spends nothing, when a contribution cannot be worked out or comes to an infinite amount.
A step also refuses when a rule is not readable.
A step whose materials are missing is refused before any die is rolled.
Starting a step that was already started rolls nothing again.

### Authoring Contribution Rules

A component's rules live in the **Starting counters** card of its editor, described under [Starting counters]({% link components/index.md %}#starting-counters).
The card appears only in an Iterative system, and it saves each change at once.
Each rule sets a counter, **Add** or **Subtract**, an amount, **Once** or **Per unit**, and an optional **Up to** cap for a per-unit rule.

A recipe can override those rules for one ingredient option.
On the recipe's Ingredients tab, each component option in an Iterative system shows the component's rules and an **Override for this recipe** button.
Choosing it starts from a copy of the component's rules, which you then edit.
**Use the component's rules** returns the option to the component's rules.
An override with no rules means this recipe ignores the component's rules for that option.
Tag options never carry an override.
Swapping an option to another component clears its override.

A start formula can read a [recipe value](#recipe-values) with its `@recipe` token.
The Preview applies them when a step starts, as [Starting a Step](#starting-a-step) describes.

{% include screenshot.html case="manager-recipe-edit-iterative-docs" caption="The Overview of an Iterative recipe, with its Counters card." %}

A recipe is either a single step or several steps, and **Overview** switches between them.
Steps are worked in order.
Each starts when the one before succeeds, and counters carry on between steps.
Collapsing a multi-step recipe to one step keeps step 1 and removes the others with their result sets, so Fabricate asks first.

Each step, or the single piece of work, sets up these things.

- **Actions** lets players use **All actions**, including actions you add later, or **Only these**.
  A step that allows no actions cannot be worked.
- **Circumstances in this step** appears while circumstances are on, and a single-step recipe shows it as **Circumstances**.
  It lists each circumstance as a checkbox with a chip in its colour, and unticking one narrows the step to the circumstances still ticked.
  Step 1's start circumstance is always ticked and locked, labelled **first session**.
  Unticking the last circumstance on step 2 or later is marked, because no circumstance can be rolled for that step.
  A circumstance deleted from Sessions stays as a row you can untick.
  While circumstances are off, an authored list stays editable under a hint that it does nothing until they are turned on.
  See [Circumstances](#circumstances) for how the allowed list shapes the roll, and the [Circumstances card](#circumstances-card) for authoring the circumstances themselves.
- **Counters in this step** can **Hide from players** or **Lock** each counter.
  A locked counter does not change in this step.
- **Ends when** holds **Success** and **Failure** rules over counters, the session number or the previous action.
  Success needs all of its rules to hold, and failure needs any one of them.
  They are checked after every session, and success is checked first.
  A step with no success rule can never finish.

{% include screenshot.html case="manager-recipe-edit-iterative-multistep" caption="A multi-step recipe, where each step hides or locks counters and sets when it ends." %}

The recipe's **Tools** and its time requirement apply to each step as in other modes.
A step that needs a Tool cannot be worked while the character does not hold it, and the Tools are used when the step ends.
A step with a time requirement cannot be worked until that time has passed.

### Recipe Values in a Step

Each step card has a **Recipe values** block with one number for every recipe value the system defines.
Leave a number blank and the step uses the value's default, which the field shows as "Default {n}".
Each value also shows its `@recipe.` token.
A value that is set on a step but has since been deleted from the Sessions screen is listed with a notice and a **Remove** button.

### Requirements

The **Requirements** tab appears on Iterative recipes only, after **Tools**.
It sets which [Character Prerequisites]({% link world/rules/character-prerequisites.md %}) a character must meet to start the recipe.
Tick the prerequisites you want.
The summary line reads "No requirements, so anyone can attempt it.", "A character must meet this prerequisite.", or "A character must meet all {count} to attempt it."
On a multi-step recipe the requirements are checked when step 1 starts.
A requirement the world no longer has shows a notice, and it still blocks everyone until you remove it.
If the saved list cannot be read, the tab shows a fault and **Clear requirements**, and no one can start the recipe until you clear it and choose again.

**Who can attempt it** lists every player character in the world as one list, with who plays it under the name.
A character no player controls, and that is not shared with all players, has no line under the name.
Each row says "Can attempt it" or "Doesn’t meet {names}".
It judges each character on their current data, the same way starting the recipe does.
With no player characters it reads "No player characters in this world."

The Validation tab flags a recipe that names a prerequisite the world no longer has, and its **Go to requirements** link opens the tab.

### Produced When

On the **Results** tab each result set carries one or more **Produced when** lines.
A line names **Success or failure** and, optionally, **Conditions** over counters.
When a step ends, its result sets are checked from top to bottom and the first one with a matching line is produced.
If none match, nothing is produced.
A result set that has no line is never produced.
A recipe's failure result set is produced only by its own **Produced when** line.

A step before the last needs no result set, because its work carries into the next step.
The last step should produce something on success, and the editor warns when it does not.
It also warns when the failure result set is set to be produced on success.

When the last step succeeds the workpiece is finished and the run completes.
When any step fails the whole run fails, the inputs already taken stay spent, and only a result set with a failure line is produced.

### Resting After the Goal

A step can make its result wait after the step succeeds.
On the **Overview** tab of the recipe editor, **Rests after the goal is met** sits in the **Working the recipe** card of a single-step recipe and on each step's card of a recipe with steps.
It has duration steppers for years, months, days, hours and minutes.
The steppers read "No rest" at zero, and a rest set to zero is not kept.
Once the step succeeds, its result waits that long in game time.
Sessions cannot speed it up, and the step's Tools are used at the goal as usual.
The world clock settles the rest, and the GM's client hands the result over once it is due.
A rest counts a day as 24 hours.
The result is not given and the step does not finish until the rest has passed, so the next step cannot start sooner.
A step that fails never rests.
A workpiece keeps the rest it started with, even if you edit the recipe later.
Cancelling a resting workpiece forfeits the held result, and the cancel follows the system's refund setting for the step's inputs.

**Called** and **What happens** are disabled while the rest is zero.
**Called** is the rest's name, such as "Tempering", and players see it exactly as you write it.
**What happens** is an optional description shown to players.
A rest with no name warns that players see only "Resting".
See [Journal]({% link player-app/journal.md %}#resting) for how players see it.

### Result Macros

While **Property macros** is on for the system (the switch reads **Result macros** in an Iterative system), each result set on the **Results** tab ends with **Result macros**.
It has one drop zone for each component result in the set, including each item of a choice group.
Results that share a name are numbered, so you can tell their zones apart.
Drop a script macro on a zone to link it to that result, or drop another to replace it.
A linked zone has **Unlink macro from** the item beside it.
A currency or recipe-knowledge result has no zone, and a set with no component result says so.
A chat macro, or one that cannot be found, is refused, and the reason is announced.
A zone shows the macro's current name, so renaming the macro updates it, and the link is kept.
A linked macro that no longer resolves shows its zone as **Missing macro**, with the hint to drop a script macro there to relink it, or unlink it.
That item is made unchanged.
Changing a result to a currency or a recipe removes its macro.

When the step ends, the macro runs on each item that result makes, with the step's final counter values.
It also knows whether the step succeeded or failed.
After a rest, it still reads the check, because the hand-over carries no roll.
While **Property macros** (**Result macros** in an Iterative system) is off, the block is hidden, links are kept and no macro runs.
Script authors can find the whole macro context in [CraftingEngine]({% link api/crafting-engine.md %}#pipeline-steps).

{% include screenshot.html case="manager-recipe-edit-iterative-results-macros" caption="A result set with a linked Result macro." %}

---

## Checking a Recipe

A recipe in an Iterative system carries one of three statuses in the recipe editor's header and in the Recipes library.

- **Needs iterative setup** means the recipe has no counters, or a step has no success rule.
- **N blocking** means the recipe has issues that stop it being started.
- **Ready** means the iterative setup is finished and the recipe can be started.
  It is not shown while another gap, such as a missing ingredient set, still stops the recipe being enabled.

The recipe's **Validation** tab lists every check and issue.
A recipe with blocking issues cannot be enabled, and the message says how many issues to fix.
An issue in the system's counters or actions stops players starting the recipe, but does not stop you enabling it.
Under **Requirements** it says who may start the recipe: "Requires" and its prerequisites, or "Any character can attempt it".
Under **Results** each result set says which routes produce it, such as "Longsword: produced by step 2 route 3", where route 3 is the step's third Produced when line, counted down through its result sets.
A set that no line produces is a warning, "is never produced", which does not stop you enabling the recipe.
The system's own iterative issues are also grouped under **Counters**, **Actions**, **Sessions** and **Statuses, adjustments and values** in the system's validation report, and none of them hides the system from players.

{% include screenshot.html case="manager-recipe-edit-iterative-validation" caption="The Validation tab, with the blocking issues of an unfinished recipe." %}

While recipes in the system still need iterative setup, the Recipes library shows a warning above its filters.
It reads **{n} recipes need iterative setup.** and explains that recipes which came across in a mode switch kept their ingredients, tools, time and result sets.
Counters, end rules and routes are not guessed, so a recipe cannot be crafted until you set it up.
The count covers every recipe in the system, not only the ones a search leaves showing, and the notice goes away when no recipe needs setup.

When workpieces of a recipe are in progress, the editor says how many, and that they keep the counters, rules and routes they started with.
Your changes apply to workpieces started after you save.

{: .note }
> A recipe imported into an Iterative system that still needs setup arrives disabled, whether the import creates it or overwrites an existing one.
> See [Import & Export]({% link crafting-systems/import-export.md %}).

---

## Previewing a Recipe

An Iterative system's recipe editor has a **Preview** tab, just before **Validation**.
It runs the recipe as a dry run for one character, so you can try it before you enable it.
It uses the recipe as you have it now, with unsaved edits included.
Nothing is saved, posted to chat or changed, and nothing leaves any inventory.

The **Simulate this recipe** card sets the dry run up.

- **Character** is one of the world's player characters, or **No actor**.
  With **No actor** the check reads every character value as 0.
  A start value, cost or effect that reads a character value cannot be worked out, and the Preview says so.
- **Check** says what the crafting check rolls, or that no crafting check is set up.
  While the check is off, it reads "The crafting check is off, so every session succeeds."
- **Requirements** lists each requirement of the recipe and whether the character meets it right now.
  It reads "None, so anyone can attempt it." when the recipe has none.
  See [Requirements in the Preview](#requirements-in-the-preview).
- **Restart** begins the dry run again.

The dry run also starts again when you change the character, the recipe or anything in it that a workpiece would start with, such as a name or the crafting check.
When the recipe changed, the card says "The recipe changed, so the simulation started over."
Switching to another tab and back keeps the dry run.

### Starting a Step

Before a step starts, the Preview shows its goal, what it would produce now, and what it has used up.
The goal reads as a row of chips under **Succeeds when** and **Fails when**.
Each chip names a counter, its value now and the rule, such as "needs ≥ 20" or "ends at ≥ 0".
Success chips are joined by "and" and failure chips by "or".
A chip is toned only while its rule holds.
While a step runs, the outcome ladder marks **Now** on the success tier and the failure tier reached.
A counters table lists each counter's start value, bounds, target and whether players see it.
When the library defines [statuses](#statuses), the Preview shows the same active statuses row players see in the Journal.
Before the step starts, its rules already see the statuses it carries and the circumstance it would start in.
Starting a step also applies the starting counter contributions of what that step consumes, as described under [Starting Counter Contributions](#starting-counter-contributions).
The Preview treats every ingredient as held and takes each one's first component option.
A tag option contributes nothing.
Before the first action, **Last session** says what the start did, such as "Started with Heat 4 (Iron bar +4)."
**Start crafting**, or **Start step N** for a multi-step recipe, begins the step.
It works out the start values as a workpiece would, so a formula's dice roll once, and a later step begins with the counters the earlier step ended with.

The button is unavailable while the recipe has a blocking issue.
Its note names the issue and the tab that fixes it, such as "This recipe has a blocking issue: … Fix it on the Overview tab first."
It uses the same rules as a real start, so a blocking issue in the system's counters or actions stops it too.
It also judges the Action Materials on the same basis as the press, using the components and currency units the Preview has staged.
Warnings do not stop it, and the **Validation** tab lists them.
A requirement the character fails never stops it.
While step 1 is ready, a warning above the button names the requirements the character lacks and says they would be needed to craft the recipe for real.
A start that cannot be worked out reads "Couldn’t start crafting", or "Couldn’t start the step", with the reason, and changes nothing.

### Requirements in the Preview

The **Requirements** field of the **Simulate this recipe** card judges each requirement for the picked character on their current data.
Each requirement is a chip, three to a row: a green chip with a check when it is met, and a red chip with a warning sign when it is not, with a reading for screen readers.
A requirement the world no longer has reads "Unknown requirement" followed by its id, and it counts as unmet.
A recipe that names such a requirement is blocked from starting, which the Preview reports as a blocking issue rather than an unmet requirement.
The Preview's note then says to fix it on the Requirements tab first.
A requirement list that cannot be read shows a fault line and never reads as having none.

An unmet requirement never blocks the simulation, so you can preview a recipe for a character who could not craft it yet.

### Taking Actions

Once a step runs, each action it allows is a card.
A card shows what the action costs, whether it rolls the check, and what it changes for each outcome of the check.
The line under the action's name states the costs and the difficulty together, such as "Costs Heat 5, Integrity 3 · Rolls DC 10", or "No cost · No check" for an action with neither.
A check that rolls under a value reads "Rolls under 8", and a check that counts successes, or has no target to state, reads "Rolls the" and the check's name.
A hazard that holds now leads the line, which then reads as a warning.
When exactly one counter's amount differs between outcomes, the effect line keys it and adds what every outcome shares, such as "Shape +5 / +10 / +15, Integrity −8".
A card that cannot be taken says why.
A status effect on a card is named by the status's label, for example "Apply Scorched for 3 sessions" or "Remove Scorched".
A status rule on a card reads in words as part of its **Needs** note, such as "Needs Roaring active" or "Needs neither Roaring nor Sealed active".
A status rule on its own, such as in a goal, reads "Roaring is active" or "Neither Roaring nor Sealed is active".
Pressing a card takes one simulated session, with the same rules as a real one.
A refused press says "Couldn’t take that action", changes nothing and is not listed.

When an action rolls the check, **How the check is decided** offers two ways.

- **Roll for** the character, or **Roll the check** with **No actor**, rolls the check with Foundry's dice and posts nothing to chat.
- **Choose the outcome** asks for the outcome each time you press a checked action.
  The card opens a small dialog listing that action's own outcome tiers, each saying what it changes.
  Pick one to take the action at it, or press Cancel or Escape to take nothing.
  The choice holds for that press only, so the next press asks again.
  An action with a single possible tier takes it without asking.
  While at least one action has two or more tiers, a note beside the mode control reads "Press a checked action to choose its outcome."
  Every tier an action can take at its own difficulty is listed, whether or not another action can take it.

The line under **Actions** that reads "Amounts that depend on the roll read Miss / Hit" appears only when every checked action has the same tiers in the same order.
Without it, each card names its tiers in its own line, for example "Great: Heat +2 · Pass: Heat +1".

Each action rolls at its own difficulty.
That is the action's own pick, its custom number, or the recipe's override for it, the same as in a real session.
Two actions in one recipe can therefore show different results for the same outcome.

After a rolled session, **Last session** says what the roll was measured against.
It reads "Against DC 14, meet or beat" or "Needed 2 successes".
For a check that rolls under a character value, it shows the sum, such as "Rolled under @dex 12 + 2 = 14".

While the check is off, **How the check is decided** is not offered.
Every rolling action lands on the **Landing Outcome** without a roll.
**Last session** shows "Check off" in place of a roll, and each card shows the outcome it lands on.

While a step runs with circumstances on, its card has a **Circumstance** picker.
It lists the circumstances the step allows, each with its description, and starts on the one the step is in.
Pick one to set the circumstance the next session is worked in, as a GM would try each in turn.
The picker is unavailable while a roll is pending, and it is not offered while circumstances are off.
A rolled check takes the picked circumstance's bonus, and **Last session** states it as the journal does, such as "12 + 2 Good = 14".
With **Choose the outcome**, no roll is made, so no bonus is stated.
After each Crafting Session that does not end the step, the Preview advances the circumstance with the same logic as play, so a seeded run gives the same sequence; a free action keeps it.
See [Circumstances](#circumstances) for how the next circumstance is chosen and what the bonus changes.

The dice in a start value or an effect come from the Preview's own generator, so a dry run never changes Foundry's dice.

[Adjustments](#prerequisites-and-adjustments) apply to simulated sessions as they do in play.

**Last session** shows the latest session's number, which a free action does not have, its action and its check, and what it paid, changed and used up.
It ends with an **Outcome** row that says whether the session succeeded or failed, and an action that rolls no check has none.
**Actions taken** lists the step's actions, newest first and five to a page.
Each action in the list shows the circumstance it was worked in.

### Materials in the Preview

Each action card with materials has a chip reading "Uses" and the materials, separated by commas, with each material's alternatives joined by "or", such as "Uses Coal ×1 or Charcoal ×2".
The Preview asks for no pick and treats every material as held.
It counts each material's first option that the system can supply, so a currency option is skipped while currency is off, as a real session would skip it.

The **Used up** strip shows what the dry run has used up in the current step.
It totals each component or currency separately, in the order they were first used.
Before anything is used it reads **Nothing yet** and says that nothing leaves anyone’s inventory.
The next step starts again from nothing.

### Ending a Step

When a rule ends the step, the Preview says it succeeded or failed, which rule ended it and what ended it, and what the step produces.
The rule it names is the one the crafting session judged when the attempt was made, so a status that runs out at the end of that same session still counts as active.
For a single-step recipe the headings read **Crafting succeeded** and **Crafting failed**.
After a success on a step that is not the last, **Start step N** begins the next step.
After a failure, the Preview says which step failed and tells you to **Restart** to try again.
**Produced so far**, or **Produced** for a single step, lists what each ended step produces.
A choice between rewards, a rolled amount, a currency amount and a taught recipe read as you wrote them.
The dry run does not resolve any of them.
After a success on a step that rests, the Preview adds a line such as "Then it rests 1 day (Tempering) before the result is ready."
The dry run never waits for the rest.
When the system's **Property macros** feature (**Result macros** in an Iterative system) is on and the ended step has a component result or a choice-group item that links a script macro, the Preview adds one line under the produced items for each distinct macro.
The line names the macro by its current name, the items it runs on and the final value of every counter, hidden ones included, so you can see what the macro would be handed.
A macro that several items share gets one line, not one per item.
The line also says that what the macro changes depends on the macro, because the dry run never runs it.
If a linked macro no longer resolves, the line turns into a warning that the macro won't run on those items and tells you to relink it under **Result macros**.
With the feature off, or when no result links a macro, the Preview shows no line.
See [Result Macros](#result-macros) for how to link a macro.

---

## Multi-Step Recipes in Iterative Mode

A recipe can have several steps only while **Multi-step recipes** is on in the system's features.
It is switched on and off in **Crafting** > **Settings** > **Features**, and on the System Overview.

Turning it off in an Iterative system keeps every recipe's steps, but a recipe with steps cannot be started until you turn it back on.
Fabricate asks first with **Disable multi-step recipes?**, lists the affected recipes by name and step count, and notes that workpieces already in progress keep working.
Choose **Disable multi-step** to continue or **Keep on** to leave it.

---

## What Players See

In the **Crafting** tab an Iterative recipe shows its requirements and a strip headed **What this recipe works toward**, which says what it **Succeeds when**, **Fails when** and **Produces**.
**Start crafting** creates the workpiece, takes the first step's inputs once and opens the **Journal** on the new run.
While the character does not meet one of the recipe's [requirements](#requirements), the recipe's status reads **Requirements unmet**.
A warning above the goal strip says "{actor} doesn’t meet this recipe’s requirements: {names}."
**Start crafting** is not offered, and the recipe row and header give the same reason.
Missing materials come first, so a recipe that lacks materials reads **Missing materials** until they are held.
The notice goes away once a workpiece of the recipe exists, because the requirements are checked only when step 1 starts.
After that the button reads **Continue in Journal** whenever you come back to the recipe, and the recipe shows **In progress** with the step.

The **Journal** opens the workpiece.

- A progress bar and, for a multi-step recipe, a step navigator.
  You can look back at a finished step or ahead at a later one without changing the step being worked.
- The workpiece's counters, with the target each is working toward.
  Counters you hide are not shown, and a note says how many are hidden.
- **Results**, which lists what the step would give if it ended now.
- **Choose an action**, with a card for each action.
  A card names the action, shows whether it rolls the check and what it costs, and says why it cannot be taken yet when that is the case.
  Costs are paid even if the check fails.
  An action with materials also shows what it uses up and what the character holds, and a player can pick which option to use.
- Active [statuses](#statuses), when the system defines any.
- The session's [circumstance](#circumstances) in a banner that says what comes next, and its check bonus in each attempt's ledger.
- **Actions taken**, a table of each action taken, what it paid and changed, and the check it rolled.

When the system limits sessions, a chip in the Journal shows how many a player has left, and a player with none cannot take any action except a free one.
A card reads "No sessions left to spend", and it is available again when a session arrives.
During a rest after a step's goal, the card reads "{rest} until {when}", and the verdict says sessions can't speed the rest up.
Cancel returns once the rest has passed.
See [Journal]({% link player-app/journal.md %}#sessions-to-spend) for what each looks like.

Choosing an action saves it before anything changes, and the GM's client applies it.
The result appears above the workpiece, naming the session, the action and the check outcome.
When the action used up materials, the result also lists them in a **Used up** row.
Each later step starts from a **Start step N** button, where N is the step number, which takes that step's inputs.
While a step waits to start, the Journal lists what it takes above the progress, next to the button: each requirement with what the character holds, and any that the character cannot meet marked as short.
The tools the step needs are listed too, each marked as available, needing repair or unavailable.
Where a requirement can be met by more than one item, or the step has more than one route, you choose here which stock it takes, and **Start step N** uses your choice.

A player can cancel a workpiece from the Journal after a confirmation, and there is no pause.
Whether cancelling returns the inputs taken depends on the system's cancellation setting.
It never returns materials an action already used up.
See [Journal]({% link player-app/journal.md %}) for the rest of the Journal.

---

## Features and the Alchemy Lock

**Crafting** > **Settings** ends with a **Features** section, in every mode, with the same switches the System Overview offers for Multi-step recipes, Salvage and Property macros.
Each is shown while the system carries that feature.
While the saved mode is Alchemy, Multi-step recipes reads off, with a note that begins **Locked off.**, because Alchemy has no steps.
Selecting Alchemy without saving does not lock it.
See [Crafting Settings]({% link crafting/settings.md %}#features).

{% include screenshot.html case="manager-crafting-settings-iterative-narrow-features" caption="Crafting Settings for an Iterative system, showing the Crafting check section and the Features." %}

---

## Moving a World Back to an Older Version

{: .warning }
> An older version of Fabricate does not know Iterative mode.
> It reads an Iterative system as a Simple one, so its recipes would no longer behave as you set them up.
> Switch the system out of Iterative mode before you move a world back, and back up your world first.

---

## See Also

- [Recipes overview]({% link crafting/recipes/index.md %}): compare all resolution modes side by side.
- [Crafting Settings]({% link crafting/settings.md %}): the mode, visibility and feature controls.
- [Multi-Step Recipes]({% link crafting/recipes/multi-step.md %}): how steps work in the other modes.
- [Crafting Checks]({% link checks/crafting.md %}): configure the check that actions roll.
- [Journal]({% link player-app/journal.md %}): where players work a workpiece and pick an action's materials.
