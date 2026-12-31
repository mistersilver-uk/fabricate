---
layout: default
title: Crafting
parent: Checks
nav_order: 1
---


# Crafting Checks

{: .gm }
> Crafting checks are authored by the GM in the Crafting Admin panel.

The crafting check is the roll that decides what a recipe produces.
You set one per crafting system, on **Checks › Crafting**.
See [The Checks screen]({% link checks/index.md %}#the-checks-screen) for the editor, saving and the previews, and [Check modifiers]({% link checks/index.md %}#check-modifiers) for named bonuses.

To set one up, work down the sections of the page.

1. On **The roll**, enter the formula, choose [what the roll produces]({% link checks/index.md %}#choose-between-adding-dice-and-counting-successes) and [which way wins]({% link checks/index.md %}#choose-whether-higher-or-lower-wins), then set the difficulty.
2. On **Outcomes**, define the tiers the roll lands on, if your system routes by check.
3. On **Triggers**, add conditions that override or move the result.
4. On **On failure**, decide what a failed check produces and what it costs.

Formulas use Foundry roll syntax, and `@` paths read the crafting character.
See [Expressions]({% link expressions.md %}) for the syntax and the data paths each game system offers.

## Which systems need a check

The resolution mode decides whether the check is required and what shape it takes.

- **Routed by check** and **Progressive** require the check.
Routed by check authors named outcome tiers, and Progressive rolls a number that is spent down the recipe's results.
- **Simple** and **Routed by ingredients** author a pass or fail check, and the check is optional.
In Routed by ingredients the ingredients choose the result, and the check only decides whether the craft succeeds.
- **Alchemy** follows its own **Alchemy check** setting.
A **Simple check** is optional, and its on and off switch reads **Check is on** or **Check is off**.
A **Tiered check** authors outcome tiers and is required.
- **Iterative** rolls the check once per action, and the check is optional.
See [Iterative recipes]({% link crafting/recipes/iterative.md %}).

## Set the difficulty

A pass or fail check, and a routed check with relative tiers, is measured against a **Base DC**.
A recipe can use another number in two ways, either a named difficulty tier you author, or a macro that calculates it.

### Give recipes named difficulty tiers

Choose **Add difficulty tier** under **Recipe difficulty tiers**, then give each tier a **Name** and the DC it uses in place of the base DC.
A recipe picks one with **Check tier** on its **Overview** tab.

{% include screenshot.html case="manager-checks-crafting-recipe-tiers" caption="Two named recipe difficulty tiers on a crafting check, each with the DC a recipe picking it is measured against." %}

Under a **Character value** target a tier carries a **Difficulty adjustment** instead of a DC.
A tier left without one falls back to the base adjustment, and **Validation** flags it.
On a counting check a tier carries the successes it needs, as covered in [How many successes the check needs](#how-many-successes-the-check-needs).
A routed check with **Fixed** tiers has no DC, so it has no difficulty tiers.

On a simple pass or fail check, **Check tier** appears on a recipe only while the check's difficulty is set to **Static**.
Switching to **Dynamic** removes the control, but a tier a recipe already chose keeps setting the starting point for the macro.

### Calculate the difficulty with a macro

A Script Macro can calculate the difficulty for each attempt.
On **The roll**, find the **Difficulty** card and choose **Dynamic** under **How the number is set**.
Then drag the Script Macro into the **DC macro** area.
The area shows the macro's current name, so renaming the macro in Foundry needs no relinking.

The macro calculates only the DC, and it starts from the recipe's chosen tier, or the base DC when the recipe has none.
If no macro is linked, it fails, or it returns something that is not a number, that starting value stands.
See the [Dynamic DC Macro API example]({% link api/crafting-engine.md %}#dynamic-dc-macro) for the inputs the macro receives and a working script.

Under a **Character value** target the same control reads **How the adjustment is set**, the macro starts from the target already worked out from the character value, and it returns the number to reach or roll under.

## Route results with outcome tiers

A Routed by check system rolls the formula once and maps the total onto one of the outcome tiers you define.
The tier's name selects the result set, after any [tier step](#tier-stepping) a trigger applies.
See [Routed Modes]({% link crafting/recipes/routed.md %}) for how recipes bind result sets to tiers.
Each tier is marked as counting as a success or as a failure, and at least one must be a success.

### Naming the check

On an iterative system the **Name** card on **The roll** gives the check an optional name of up to 60 characters.
End it with a noun, such as "Smithing check", because actions, the Journal and the Recipe Preview read "Rolls the Smithing check".
With no name they read "Rolls the crafting check".

### Relative and fixed tiers

The **Check type** card at the top of **Outcomes** chooses how the tiers are anchored.
Switching keeps both tier lists, so you can try one and switch back.

- **Relative** tiers are offsets from the recipe's difficulty, such as DC -5 or DC +10.
A recipe's difficulty tier or a dynamic macro moves every threshold together, so a harder recipe makes every outcome harder to reach.
A roll below every tier still lands on the lowest one, so a high difficulty never leaves a craft with no outcome.
- **Fixed** tiers each own a span of roll totals, and the roll lands on the tier whose span contains it.
A fixed check has no DC, so difficulty tiers and the dynamic macro do not apply, and the **Difficulty** card, the player's check card and the roll prompt all drop the DC.
Fixed tiers are shared by every recipe, and a recipe can still carry its own difficulty with a minimum success tier.
See [Minimum success tier for fixed routed checks]({% link crafting/recipes/routed.md %}#minimum-success-tier-for-fixed-routed-checks).

Fixed tiers must not overlap and must leave no unclaimed value between the lowest and the highest.
A roll landing in a gap matches no tier and cannot be routed, so **Validation** reports both faults as blocking.

### Outcome bands

The **Outcome bands** strip draws the tiers as one bar.
It is draggable only for a **Higher is better** check against a **Fixed difficulty**, where you drag a boundary handle, or focus it and use the arrow keys.
Otherwise it is a read-only picture and you edit the tier rows.
The numbers in the rows are always the authority, and **Preview against** only chooses which difficulty a relative strip is read against.

### Tier stepping

A trigger can move the tier a roll landed on.
Set the trigger's **Tier step** next to the condition it watches.
It works on every Routed by check crafting, salvage and gathering check, with relative or fixed tiers.
A trigger does not have to break anything to step a tier.

**Tier step** offers four choices.

- **No step** leaves the tier alone, and is the default.
- **Step up** moves the tier up by the number of steps you set.
- **Step down** moves it down by that number.
- **Target tier** moves it to one tier you pick, whatever the roll landed on.

Say your check has the tiers Ruined, Poor, Fine and Masterwork, and you want a fumble to spoil the work.
Add a trigger that watches the d20 group for a 1, and set **Tier step** to **Step down** by 1.
A roll that would have landed on Poor lands on Ruined instead.
A second trigger watching for a 20 with **Step up** by 1 lifts a natural 20 on Fine to Masterwork.
A trigger set to **Outcome tier** can step too, with no dice involved.

Several triggers can match one roll, and their steps combine.
Up and down steps add together, so two steps up move the tier up two, and one up with one down cancels.
If more than one trigger sets a **Target tier**, the lowest of those tiers wins, so the order you added them in never matters.
A target applies first and the up and down steps then move on from there.
A step that would run off the end of the list stops at the highest or lowest tier.

A few rules keep results consistent.

- A trigger's condition reads the tier the dice landed on, never a tier a step produced, so steps never chain.
- A trigger that forces **Automatic success** or **Automatic failure** still decides the result, and a step then moves only among tiers with that same result.
Without a forced outcome the tier after stepping decides everything, including success, the result set and tool breakage, so a step down onto a failing tier fails the craft.
- A recipe's minimum success tier is judged after stepping.
- If the roll matched no tier at all, such as a total outside every fixed range, nothing steps.
- A **Target tier** naming a tier the check no longer has does nothing.
Switching between relative and fixed shows the other tier list, and its tiers are different tiers, which makes this easy to hit, so **Validation** warns you and the trigger shows the missing tier.

A relative routed check that rolls a d20 and was set up with Natural tier stepping carries two triggers you did not author: a 20 that steps up one tier and a 1 that steps down one.
You can edit, delete or extend them like any other trigger.

## On failure

A failed check raises two separate questions, and the **On failure** section answers both.
What does the failure produce, and what does it cost?
You can set any combination of the two.

### Produce a result on a failed check

The **Produce a result on a failed check** card decides whether a failed check can still hand the crafter something, such as a ruined ingot or scraps.

- **Never** means a failed check produces nothing.
- **Decided per recipe** lets each recipe choose, so most fail with nothing while a few yield a failure result.
A system you create starts here.
- **Always** gives every failed check its failure result.

The setting selects a failure result you have already authored and never invents one.
A recipe with no failure result produces nothing even under **Always**.

Where you author the failure result depends on the mode.

- In Simple mode with the check on, and in Alchemy's **Simple check**, turn on **Award results on a failed check** on the recipe's **Results** tab.
That adds an **On a failed check** result set, which can be left empty.
Under **Never** the toggle is unavailable on a recipe with no failure set, and the recipe editor links back to this check.
A failure set already there awards nothing while the setting is **Never**.
- In Routed by check, mark an outcome tier as a failure.
While failure results are permitted, those tiers appear in the **Assign** list on a result set's **Produced by** line, and you bind result sets to them as you would to a success tier.
Setting **Never** hides and stops them without deleting anything you authored.

Progressive and Routed by ingredients have no failure outcome, so the setting does nothing there and the section says so.
Salvage and gathering each keep their own copy on their own check, and gathering's applies only in a **Routed by check** system.
A salvage component has no **Award results on a failed check** toggle, as [Salvage Checks]({% link checks/salvage.md %}#choose-what-a-failed-salvage-costs) explains.

A system created before this setting existed has it set to **Never**.
Items may already carry a failure result set that was never awarded, and switching the setting on would start handing that loot out on every failed attempt.
Turn it on yourself, per activity and per system, when you want it.

### What a failure costs

Two toggles on **Checks › Crafting › On failure** set the cost for the whole system.

- **Consume ingredients on a failed check** is on by default.
Turn it off and a failed attempt costs the crafter nothing.
- **Break tools on a failed check** is off by default.
Turn it on to allow normal Tool breakage to be evaluated after a failure.

These apply to every failed crafting check in the system, in the Simple, Routed by ingredients, Routed by check and Progressive modes.
In Alchemy mode the section shows **Consume ingredients on a failed brew** and **Break tools on a failed brew** on the **Alchemy behaviour** card instead.
A matched brew follows **Break tools on a failed brew** whichever check it rolls.
**Consume ingredients on a failed brew** governs a fizzle and a matched brew that fails a Simple check.
A matched brew that fails a Tiered check follows **Consume ingredients on a failed check** instead, and Alchemy has no control for it.
A system switched to Alchemy keeps the value it had, so a system that had it off keeps the ingredients of a failed Tiered brew.
Set it before you switch the system to Alchemy, and a new Alchemy system has it on.
See [What a failed brew costs]({% link crafting/recipes/alchemy.md %}#consume-on-fail).
Salvage has its own pair on **Checks › Salvage**, **Consume the item on a failed check** (on by default) and **Break tools on a failed check** (off by default).
See [Salvage]({% link components/salvage.md %}).

When the cost is taken depends on how the craft started.
A stage you start and then resolve from the Journal spends its materials when the stage begins, and rolls the check when you resolve it.
If the check fails and **Consume ingredients on a failed check** is off, what the stage spent is returned.
A craft that resolves in one call, such as one started from a macro, rolls the check first and consumes afterwards, so a failure under that setting never takes anything.

### Learn a recipe when its ingredients are matched

In Alchemy mode the **Alchemy behaviour** card also holds **Learn a recipe when its ingredients are matched**, which is on by default.
A matched brew then reveals the recipe to that character whether the check passes or fails, and a fizzle never reveals anything.
The card is hidden while the check is off.
See [Reveal recipes to players]({% link crafting/recipes/alchemy.md %}#reveal-recipes-to-players).

## Tool breakage triggers

A check can decide whether the required Tools break, so the roll that picks the result also decides whether the Tools survive.
This needs the system's **Breakage mode** on its **Tool Rules** page set to **Check-driven**.
While it is **Tool-specific**, each Tool decides for itself and the break-Tools option is hidden on every trigger.
See [Tool breakage source]({% link tools.md %}#tool-breakage-source).

Each check's **Triggers** section holds one list of triggers, and a trigger can do three things.
It can force the outcome, step the outcome tier, or break Tools.
Forcing and stepping work whatever the breakage mode is.
Choose **Add trigger** to author the first condition.
Under **And the outcome**, a trigger can also force **Automatic success** or **Automatic failure**, whatever the roll total says.
Triggers that break Tools stack as an "or", so the Tools break when any one of them matches.
On a failed check this also needs **Break tools on a failed check** switched on under **On failure**, because a failed check evaluates no Tool breakage while it is off.

Set what a trigger watches with **When**.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| When | Matches on |
|:-----|:-----------|
| Roll total | The check's rolled total. |
| Dice group | One group of dice in the formula. Pick the group, then a measure such as the group total, any die, all dice, the lowest die or the highest die. |
| Awarded value | The value a progressive check awards. Progressive checks only. On a critical roll it can differ from the raw roll total. |
| Outcome tier | One or more of the named outcome tiers. Routed checks only. A successful tier can break Tools just as a failing one can. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Roll total, awarded value and dice group triggers then take a comparison, such as **is at most**, **is at least** or **is not**, and a value.
A counting check adds a **Net successes** condition, as covered under [Botch and other count triggers](#botch-and-other-count-triggers).

A trigger that breaks Tools breaks every required **Breakable** Tool, with no per-Tool targeting.
Set a Tool to **Immune** on its **Breakage** tab to exclude it.
Stepping reads the tier the dice landed on, but breakage reads the tier after stepping, so one trigger that both steps and breaks Tools on an outcome-tier condition may step without breaking.

Editing the formula can renumber its dice groups, so recheck your dice-group triggers after you change it.

## Roll-under and character-value checks

[Which way is better]({% link checks/index.md %}#choose-whether-higher-or-lower-wins) and **What the roll is measured against** are on **The roll** of every pass or fail or routed check.
This section covers what changes when you use **Lower is better** or a **Character value**.
Switching either setting keeps everything you authored, so trying one costs nothing.

### Measure the roll against a character value

Choose **Character value** under **What the roll is measured against** and write a character-data path such as `@skills.craft.value`, the same way a modifier's expression is written.
See [Defining modifiers]({% link checks/index.md %}#defining-modifiers).
With a character chosen in **Preview as**, a chip under the field reads `= 12` when the value reduces to a number, or `Unresolved` with a sentence saying why.

A **Difficulty adjustment** then changes that value, either **Add a number** or **Multiply, rounded down**.
A recipe difficulty tier, a salvage component's override, or a gathering task's difficulty tier or override supplies the number when one is authored, and otherwise the check's base adjustment does.

A routed check under **Multiply, rounded down** needs exactly one tier with no adjustment of its own.
That tier is the **Otherwise** tier, the catch-all a roll lands on when no multiplied tier's threshold is reached, and it always sorts to the worst end.
**Validation** flags a check with none or with several.

### How a bonus reaches a Lower is better check

On a **Lower is better** check the roll prompt shows a **Target** chip in place of a **DC** chip, reading "stay at or under" or, on a strict comparison, "stay under".
A situational bonus, Tool bonus, Circumstance bonus or eligible named modifier raises that target rather than joining the roll, and the prompt says so beneath the formula.

On **Triggers**, **Add a common trigger** offers the same natural 1 and natural 20 presets whichever way the check reads.
Under **Lower is better** the preset for the highest face names the lowest instead, and the reverse.
Triggers you already authored do not change when you switch direction.

### Offer a situational bonus in the prompt

Every roll-graded check's prompt offers a **Situational bonus** field by default.
The **Offer a situational bonus** switch on the Formula card turns the field off for this check alone.
Tool bonuses, eligible named modifiers and bonuses a macro or companion module supplies still apply.

### Salvage and gathering task overrides

A salvage component and a gathering task can each override the check's difficulty for themselves, with a **System default** choice to fall back.
Under **Fixed difficulty** the field is **Salvage DC override** on a component, or **Task DC** on a gathering task, where it is named **Own DC** on the **Override** side of its **Difficulty source** switch.
Under **Lower is better** a component's field is **Target override** and a task's card is **Task target**, and under **Character value** they are **Difficulty adjustment override** and **Task adjustment**.
A value you authored for the other source is kept for when you switch back.
See [Salvage]({% link components/salvage.md %}) and [Routed Result Selection]({% link gathering/tasks.md %}#routed-result-selection).

### What players see

The crafter's result box starts with a **Rolled** row, which shows the dice, anything added to them and the total.
It appears whether the check passed or failed, and the alchemy workbench shows the same rows under its message.
A roll-under check, or one measured against a character value, shows a **Target** row and, once the roll settles, a **Margin** row on the chat card and the crafter's result box.
A **Higher is better** check against a **Fixed difficulty** shows **Needed** and **Margin** instead.
The **Target** row names where the number came from, then any tier adjustment and any bonus that raised it, and a rolled bonus such as `1d4` gets its own **Pre-rolled** row.
The **Margin** reads "under the target" on a **Lower is better** check, so a positive margin always means the roll did better.

The chat card shows these rows, a counting check's dice and the roll total only for a public roll.
The result box also shows them for a private or self roll to whoever rolled, and withholds them only for a blind roll, or a roll on a recipe the player cannot see.

A pass or fail check's chat flavor names the settled target, for example "Crafting check (Target 14)", except on a **Higher is better** check against a **Fixed difficulty**.
A routed check names no target, because each tier has its own threshold.

## Advantage and disadvantage

A pass or fail, routed or progressive check that adds its dice can offer players Advantage and Disadvantage.
Set it on the Formula card, under **In the roll prompt**, with **Advantage and disadvantage**.

- **Off** gives a single **Roll** button.
- **Roll extra, keep one** rolls extra dice and keeps the best.
It is the default.
- **Bonus die** adds a separate dice expression.

Both modes carry an **Also offer disadvantage** switch, on by default, and turning it off leaves Advantage only.
A success-counting check has its own switch, covered in [Advantage and disadvantage on a counting check](#advantage-and-disadvantage-on-a-counting-check).

### Roll extra, keep one

This mode changes only the formula's first dice group, which must be a plain die such as `1d20`, `2d6` or `1d12` with no keep or explode suffix.
The **Dice rolled for** stepper sets how many dice Advantage rolls, from one to four more than the group's own count.
On a **Higher is better** check Advantage keeps the highest and Disadvantage the lowest.
On a **Lower is better** check the keep flips, because the low roll is the good one.

A formula beginning `1d12 + @mod` rolls `2d12kh1 + @mod` on Advantage.
When the first group is not a plain die, such as `(1d20 + 2) * 2`, the prompt has a single Roll button and **Validation** warns you.
Choose **Bonus die** or start the formula with a plain die.

### Bonus die

This mode adds a separate expression you write in **Bonus expression**, such as `1d6` or `1d8 + 1`.
Use it when the formula has several dice groups or your game system grants a fixed die.
On a **Higher is better** check, Advantage adds the expression to the total and Disadvantage subtracts it.
On a **Lower is better** check, Advantage raises the target and Disadvantage lowers it.
While the expression does not parse, the offer is withdrawn.

### Advantage and disadvantage on a counting check

A counting check has an **Offer advantage and disadvantage** switch, on by default, in place of the mode control.
A **Dice added or removed** stepper sets how many dice Advantage adds to the pool and Disadvantage removes, from one to five.
It always changes the pool, whatever **Modifiers and bonuses** sends other bonuses to.
A pool reduced to zero follows the check's **Zero pool** setting, covered in [Where a bonus lands, and a pool that runs dry](#where-a-bonus-lands-and-a-pool-that-runs-dry).

## Success-counting checks

Some games roll several dice and count how many individually clear a threshold, rather than adding them up.
Choose **Count successes** for **What the roll produces** on **The roll** to author one.
See [Choose between adding dice and counting successes]({% link checks/index.md %}#choose-between-adding-dice-and-counting-successes) for the switch itself.

### Build the pool

Choosing **Count successes** replaces the formula with pool controls.

- **Die** is the die every die in the pool shares, from d4 to d100.
- **Base pool** is how many dice are rolled.
- **Success on** is the threshold each die is tested against.

**Base pool** and **Success on** each take a **Number** or a **Character value**.
A character value can be arithmetic on more than one path, such as `@abilities.int.value + @skills.repair.value`.
Both show the same `= 12` or `Unresolved` chip for the **Preview as** character.

Beside **Success on**, a per-die test reads **At or above** or **Above** on a **Higher is better** check, and **At or under** or **Under** on a **Lower is better** one.
This is the only place that comparison is edited for a counting check, because there is no single total to compare.

### Explode and cancel

**Explode** and **Cancel** each offer **Off**, the pool's best or worst face by default, or **From a face** you name yourself.
A die showing the explode face is rolled again and both dice count.
**Keeps exploding** continues for as long as the new face qualifies, and **Once** stops after one extra die.
A die showing the cancel face removes a success, so a very unlucky roll can fall below zero.

### Where a bonus lands, and a pool that runs dry

**Modifiers and bonuses** decides what an eligible Tool bonus, check modifier or the prompt's **Situational bonus** does.
**Add dice to the pool** rolls more dice, and **Move the threshold** shifts what every die is tested against.
A rolled bonus such as `1d4` is rolled on its own first and posts to chat as its own roll, and its result adds the dice or moves the threshold.
It is never a free success.

**Zero pool** decides what happens when the settled pool is zero dice or fewer.
Switched on, the check fails automatically with no dice rolled.
Switched off, Fabricate still rolls at least one die.

Under the pool controls, **What actually gets rolled** shows the composed roll, such as "2d6, each ≥ 4", with each applied modifier on the term it moves.
The expected successes figure beside it is the average count for the **Preview as** character.

### How many successes the check needs

The **Difficulty** card reads **Successes needed**, from 0 to 20.
**How the successes needed are set** offers **Static** and **Dynamic**.
**Static** sets the number here and per tier, and is the intended route.
**Dynamic** hands the number to a Script Macro, which returns the successes needed instead of a DC.
Use it only when no recipe tier can express the rule.

Recipe tiers carry a **Successes** column in place of DC, and a tier with none falls back to the check's number.
On a routed check each outcome tier's threshold is **Extra successes** over what the check needs, and the **Outcome bands** strip is a read-only picture.

### Successes-needed overrides

A salvage component and a routed gathering task can each carry a **Successes needed override** that replaces the check's number for themselves.
A DC override already recorded is kept, but ignored while the check counts.
See [Salvage]({% link components/salvage.md %}) and [Routed Result Selection]({% link gathering/tasks.md %}#routed-result-selection).

### Botch and other count triggers

A counting check's triggers read net successes, which is successes minus cancellations, and [Tier stepping](#tier-stepping) and [Tool breakage triggers](#tool-breakage-triggers) work as described above.
**Add a common trigger** offers presets built for the pool's die.
The worst face forces an automatic failure, and on a routed check the best face steps up a tier and the worst steps down one.
With **Cancel** on, a **Botch** preset forces an automatic failure, or the lowest tier on a routed check, whenever net successes fall below zero.
You can also write a trigger against **Net successes** for any other comparison.

### Additional dice

Turn on **Allow players to roll additional dice**, under the pool controls, to let a player spend a resource to roll more dice than the **Base pool** gives them.
Bought dice always add to the pool, even when other bonuses move the threshold.
**Most additional dice per roll** caps how many one roll can buy, from one to twenty.
The roll prompt then offers a stepper for how many to buy, and disables a button that could never succeed even with every die the player can afford.

**Paid for by** chooses the resource.

- **Value on the crafting character** spends a number stored on the character, at the path you type under **Path on the crafting character**.
A player can only spend from a character they can edit, and a value an Active Effect is changing cannot be spent.
- **Read and spend macros** hand the question to two Script Macros you drop into **Read macro** and **Spend macro**.
This is also how you offer a resource no single player owns, such as a shared pool a party spends together.

Give the resource a **Resource name** so the prompt can say, for example, "Momentum 2 available · Spends 1 Momentum."

#### Writing the macros

Both macros must be Script Macros, and each receives everything it needs as its one argument, so read from that argument and not from the rolling character, the token or the speaker.
The read macro returns how many units can be spent and must change nothing, because it also runs when the Journal describes the check.
The spend macro deducts the cost and returns a truthy value once it has.
A falsy result or a throw aborts the roll, but whatever the macro already changed stands.
Fabricate never refunds additional dice, including when a stage or step resolved from the Journal fails after the check settles.
An immediate roll reads and spends on the roller's computer.
A check resolved later from the Journal is prepared and settled on the active Game Master's computer, so the macros read and spend there, on behalf of the player who started the attempt.
Spends from different computers are not atomic, so a heavily contested shared resource needs a spend macro that protects itself.

### Warnings you may see on Validation

These counting-check issues block enabling the system until you fix them.

- A face to explode or cancel from is not chosen, or every face explodes so the dice would explode forever.
- The base pool or the success threshold cannot be worked out, or the base pool is over the 999 dice Foundry can roll.
- A recipe tier sets no successes needed, or the successes needed are above the most dice that can be rolled.
- An additional-dice setup has no resource, a path that is not a plain stored value, or a macro that is not a Script Macro.

A check you imported, or typed a formula into before switching, can use a success-counting die suffix while it is still set to **Add the dice**.
Fabricate warns about it, because every bonus then lands on the formula's total and corrupts the count.
Where the formula is simple enough, the warning offers **Convert to count successes**, which rebuilds the check with the pool controls and turns each DC into successes needed.

### What the previews will tell you

On an ordinary check, **Chance per outcome** works out each outcome's percentage for the chosen character from the roll formula.

{% include screenshot.html case="manager-checks-crafting-odds-enumerable" caption="Chance per outcome, on an ordinary formula the panel can enumerate." %}

A counting check is charted by outcome too, with the expected number of successes.
When cancelling is on and every below-zero result fails, the panel shows a **Botch** row.
See [Try a check before players do]({% link checks/index.md %}#try-a-check-before-players-do) for what each preview shows.

## Rolling a check from the UI

When a player crafts, salvages or gathers from the Fabricate window, the check is rolled interactively.
A dialog shows the check, its difficulty and the formula about to be rolled.
It offers a **Situational bonus** field for a one-off modifier such as +2 or 1d4, and a **Roll mode** choice that starts on the chat's current mode.
Select **Roll** to evaluate the check and post the result to chat as a normal roll card.
An entry that is not a valid bonus is ignored and the check rolls with its base formula.

{% include screenshot.html case="player-crafting-roll-prompt" caption="The roll prompt for a crafting check that offers modifiers to pick." %}

If the optional [Dice So Nice](https://foundryvtt.com/packages/dice-so-nice) module is installed, it animates the dice.
The Crafting tab also reports the outcome in place, so the player sees what the attempt produced without leaving the window.

{% include screenshot.html case="player-crafting-roll-result" %}

Close the dialog, or press Escape, to abort the attempt.
Nothing further is rolled, consumed or recorded.
A stage you already began from the Journal stays begun, with its materials spent, until you resolve it.
The player who selects **Roll check** in the Journal gets the roll prompt.

A bulk salvage prompts once and applies that one answer to every roll in the batch.
See [Salvage]({% link components/salvage.md %}) for the batch behaviour.
Gathering's immediate d100 mode rolls without a prompt, and so does a batch with nothing to roll.
A macro or automation that calls Fabricate directly never prompts.

---

## See Also

- [Crafting Systems]({% link crafting-systems/index.md %}).
Configure resolution mode, feature toggles, and system-level settings.
- [Salvage]({% link components/salvage.md %}).
Configure salvage checks, which use a separate check to gate salvage outcomes.
- [Recipes]({% link crafting/recipes/index.md %}).
Understand the Routed by check and Progressive resolution modes that require a crafting check.
