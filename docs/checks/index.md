---
layout: default
title: Checks
nav_order: 10
has_children: true
---

# Checks

{: .gm }
> Checks are authored by the GM in the Crafting Admin panel.

A check is the roll that decides whether an attempt works and what it produces.
Each crafting system has one check for crafting, one for salvage and one for gathering.
You set them under **Checks** in the Crafting Admin panel's left rail.

- [Crafting]({% link checks/crafting.md %}) decides what a recipe produces.
- [Salvage]({% link checks/salvage.md %}) decides what a component yields when a player breaks it down.
- [Gathering]({% link checks/gathering.md %}) decides what a gathering task yields in a **Simple** system with its check on, or a **Routed by check** or **Progressive** system.

This page covers what the three share, which is the editor, which way a roll is measured, and the named modifiers that add character bonuses to a roll.

---

## The Checks screen

Select **Checks** to expand it, then choose **Crafting**, **Salvage**, **Gathering** or **Validation**.
**Salvage** appears only while the Salvage feature is on for the system, and **Gathering** only while the Gathering feature is on.

Each activity page is one editor in five sections, which you move between along the strip across the top.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Section | What you set there |
|:--------|:-------------------|
| **The roll** | The formula that is rolled, and the difficulty it is measured against. |
| **Outcomes** | What each result produces. A routed check has outcome tiers, a simple check has pass and fail, and a progressive check has an award mode. |
| **Triggers** | Conditions that override what the roll would otherwise produce. |
| **Modifiers** | Which named modifiers this check adds to the roll, and how they combine. |
| **On failure** | What a failed check costs the character. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

A section that cannot apply in the system's current resolution mode says so instead of showing controls.
An optional check can be switched off with the on and off switch in the panel beside the page, and the page then offers **Turn this check on**.
A resolution mode that requires the check shows it locked on.
While a crafting check is off, every attempt that meets its requirements succeeds outright, with no roll.
The salvage switch does not decide whether a salvage rolls, as [Salvage Checks]({% link checks/salvage.md %}#set-up-the-check) explains.

### Save your changes and fix what Fabricate flags

A section with something to fix carries a dot on the strip, and the same issue is counted on that activity's entry in the rail.
Open the section to read each issue, then use its **Review** button to jump to the field at fault.

**Validation** lists every issue across the crafting, salvage and gathering checks, grouped by activity and rated **Pass**, **Warning** or **Blocks enable**.
Select an issue to open the page and section that raised it.
A blocking issue never stops you saving the check, only enabling the crafting system.

{% include screenshot.html case="manager-checks-validation" %}

The dots, counts and **Validation** read your unsaved edits, so you can see what an edit would fix before you commit to it.
Enabling a crafting system reads what is saved instead, so choose **Save checks** before you enable the system.
**Save checks** is in the page header and stays disabled until something is unsaved.
It saves every activity you edited, not only the one on screen.
Leaving Checks with unsaved edits asks whether to save them, discard them or stay.

### If a setting changes while you edit

**Save checks** writes only the settings you changed, so a change saved elsewhere in the meantime, by another Gamemaster or a macro, stays.
A setting you have not touched follows that change on its own.
If you and someone else both changed the same setting, Fabricate does not overwrite theirs.
The header chip reads **Changed elsewhere**, and a notice above the sections names the setting, its section, the saved value and yours.
**Save checks** still saves your other changes and keeps the saved value for that setting until you choose.
Choose **Use theirs** to take the saved value, or **Keep mine** to save yours the next time you save.
For a list, such as triggers or outcomes, **Keep mine** replaces the saved list with yours.
Leaving Checks while a setting is held asks first, and its **Save the rest** button saves everything except that setting.
Two saves of the same setting at the same moment are not caught, and the later one wins.

### Try a check before players do

The panel beside each activity page lets you test the check without posting to chat or costing anything.
Choose a character in **Preview as**, and choose in **Preview against** which difficulty to test against.
A progressive check has no difficulty, so it offers **Result difficulties** in place of **Preview against**, where you type the order its roll is spent down.
The panel is hidden while the check is off.
**Preview against** choices start with the check's own default difficulty and continue with each recipe difficulty tier you authored.
**Outcome preview** then rolls a test and shows the outcome and what it would produce, consume and break.
**Chance per outcome** shows the exact odds for that character, or says why a formula cannot be charted exactly.
See [What the previews will tell you]({% link checks/crafting.md %}#what-the-previews-will-tell-you) for what each preview shows.

## Choose between adding dice and counting successes

**What the roll produces** on **The roll** section chooses between **Add the dice** and **Count successes**.
**Add the dice** adds the dice into one total, which is the classic check.
**Count successes** rolls a pool of dice and counts how many individually clear a threshold.
Switching between them keeps everything you authored on both sides, so you can try one and switch back at no cost.
The setting does not appear where no check is rolled, which is gathering's immediate d100 mode and an Alchemy check switched off.
See [Success-counting checks]({% link checks/crafting.md %}#success-counting-checks) for how to author one, and [Additional dice]({% link checks/crafting.md %}#additional-dice) for letting a player spend a resource to roll more dice.

## Choose whether higher or lower wins

A pass-or-fail or routed check's **The roll** section carries **Which way is better**.
**Higher is better** is the classic roll over a difficulty, and **Lower is better** requires the roll to stay at or under it.
A progressive check spends its roll as a budget, so only **Higher is better** works there, and **Lower is better** raises a blocking issue on **Validation**.

**What the roll is measured against** sets where the difficulty comes from.
**Fixed difficulty** is the same number for every character.
**Character value** reads a value from the crafting, salvage or gathering character, and a **Difficulty adjustment** then adjusts that value instead of replacing it.

Switching either setting keeps everything you authored on every side, so you can try one and switch back at no cost.
See [Roll-under and character-value checks]({% link checks/crafting.md %}#roll-under-and-character-value-checks) for the full guide, including the salvage and gathering task overrides and what players see on their roll prompt and chat card.

## Check modifiers

A check modifier is a named bonus read from the character, such as a Medicine bonus or a Herbalism kit.
You define it once, choose which modifiers a check applies, and Fabricate adds them to the roll without anything written into the roll formula.
The chat card labels each one, so players see where the numbers came from.
A `1d20 + 2` roll with a `+3` modifier is rolled and reported as `1d20 + 2 + 3[Modifiers]`.
A modifier that rolls dice, such as `1d4`, gets its own labelled term beside it.
On a **Count successes** check, **Modifiers and bonuses** decides whether a modifier adds dice to the pool or moves the threshold.
See [Where a bonus lands, and a pool that runs dry]({% link checks/crafting.md %}#where-a-bonus-lands-and-a-pool-that-runs-dry).

Crafting, salvage and gathering all choose from the same library.
Each activity has its own combination rule, its own default set and its own pick limit.
Under **Lower is better**, the modifiers raise the target instead of joining the roll.
The **What actually gets rolled** line on **The roll** section shows the formula with each applied modifier beside it and names the rule that combines them.

### Defining modifiers

1. Open **World › Rules & Resources › Modifiers** and choose **Add modifier**.
2. Choose an **Icon** and enter a **Label** such as Medicine.
3. Enter an **Expression**, using the term buttons beneath the field to insert your world's suggested character-data paths, `2` or `1d4`.
4. Optionally set a **Minimum** and a **Maximum**.

A character-data path needs its leading `@`, for example `@abilities.med.mod`.
A number or a dice expression takes no `@`, so write `2` or `1d4` as they stand.
The two mix, as in `@abilities.med.mod + 1d4`.
See [Expressions]({% link expressions.md %}) for the syntax and the data paths each game system offers.

**Minimum** and **Maximum** clamp the result of that one modifier's roll.
A `1d8` capped at `+6` contributes 6 on a roll of 7 and 3 on a roll of 3, and the die still shows.
Leave a field empty for no limit on that side, and note that a bound of `0` is a real bound.
A minimum above the maximum makes that modifier contribute nothing until you fix the two values, and **Validation** reports it as a blocking issue.
A bound too large or too small to appear in a dice formula is blocked the same way.

Gathering drop rows and events use the same library, but they work out the expression and shift the drop's percentage chance by the result.
A check adds it to the roll.

No Checks page edits an entry.
Each shows the library read-only, with a link to the page above.

### Choose which modifiers a check applies

Open **Checks**, choose the activity and open its **Modifiers** section.
The **Named modifiers** card lists the library, and each entry has a switch that marks it eligible for this activity.
The **How they combine** card holds the rule, which decides how the eligible entries combine and who chooses them.

{% include screenshot.html case="manager-checks-crafting-modifiers" %}

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Combination rule | Who chooses | What is added |
|:-----------------|:------------|:--------------|
| **Apply all** | Nobody. The default set applies. | Every modifier in the default set, summed. Use it when the recipe rewards stacking every relevant bonus. |
| **Highest** | Nobody. The default set applies. | Only the best modifiers in the set, as many as **How many apply** allows, one by default. Use it when several skills can substitute for each other. |
| **By recipe**, **By component** or **By gathering task** | You do, on each record's own editor. | The modifiers that record picked, summed. Use it when different records draw on different skills. |
| **Player picks** | The player, when they roll. | The modifiers the player picked, summed. Use it when the player decides which skill they rely on. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The by-record rule is one rule with three labels, because the record doing the picking differs by activity.
It reads **By recipe** on Crafting, **By component** on Salvage and **By gathering task** on Gathering.

The combination rule is always the system's.
Neither a recipe nor a player can change it, and neither can pick modifiers under a rule that does not ask them to.

The switch on each entry changes its wording to match the rule, and a sentence above the entries states which reading is in force.
Under **Apply all** an entry reads **Applied** or **Not applied**.
Under **Highest** it reads **Considered** or **Not considered**.
Under the two choosing rules it reads **Selectable** or **Not selectable**.
Entries you mark are the activity's default set, which a record uses until it picks its own.

Under **Highest**, the **How many apply** stepper sets how many of the best modifiers reach the roll.
At 1 only the single best applies, and at or above the number of marked modifiers, every marked modifier applies.
The count is kept when you switch to another rule, and so is the **Maximum picks** cap of the choosing rules.

Under **Highest** and under **Player picks**, modifiers are ranked by their average, and under **Player picks** that ranking sets the prompt's pre-chosen selection.
When nothing prompts, the same ranking picks the winner.
A `1d4` is worth 2.5 and beats a flat `+2`, and the winner is added as dice.
The same winner is chosen every time, because no hidden roll decides it.
A modifier whose dice total is transformed rather than summed, such as one using a counting suffix like `cs` or `cf`, has no average.
It ranks after every modifier that has one, and it still rolls exactly as written whenever a place is left over.
**Validation** warns when a modifier with no average competes for a place.
That means under **Highest** with two or more eligible, or under **Player picks** with a **Maximum picks** below the number eligible.
The warning blocks nothing.

**Gathering check modifiers apply only to Check gathering.**
In a **Routed by check** system, tasks roll the gathering check, so the selected modifiers add to that roll.
In a **d100 roll** system, tasks roll the d100 against each drop's chance, and that roll takes no check modifiers.
A **Progressive** system also rolls the gathering check, so the same modifiers add to it.
A gathering check modifier is a different use of the library from a character modifier on a drop row or event, which shifts the drop's chance in d100 gathering.
Neither applies where the other does.

### Limit how many modifiers one pick can take

Under the two choosing rules, **Maximum picks** caps how many modifiers a record author or a player may take.
It appears only under those two rules, because the other two have nobody to cap.
Leave it empty for no limit.
Set it to **1** for the classic "choose one skill" behaviour.
Under both rules the picks are summed.

Lowering the cap never deletes a record's picks.
A record that already picked more than the new cap keeps all of them and rolls only the first few, up to the cap.
Raise the cap again and the rest count once more.

### Let each recipe, component or gathering task choose

Under the by-record rule, each recipe's **Overview** tab has an **Eligible modifiers** control with three choices.

- **Inherit system default** uses the entries the system marked selectable, and is what a recipe does until you change it.
- **Custom set** lets the recipe pick its own modifiers, up to **Maximum picks**, starting from the inherited set.
- **No modifiers** adds nothing to that recipe's check, which is a deliberate choice and different from inheriting an empty set.

Picks are summed when the check rolls, and the player is asked nothing.
On Salvage, the component's Salvage section has an equivalent choice, behind the **Pick check modifiers for this component** checkbox.
On Gathering, the gathering task's editor has one behind **Pick check modifiers for this task**.

If a recipe's **Eligible modifiers** control is missing, check the rule first, on **Checks › Crafting** in the **Modifiers** section.
The control appears only while the system's rule is **By recipe** and the library has at least one entry.
Under the other three rules the recipe has nothing to choose, so the tab shows nothing.
If the rule is already **By recipe**, the tab shows a banner in place of the control, naming which cause in [When check modifiers do nothing](#when-check-modifiers-do-nothing) applies.

A pick whose modifier is later deleted from the library is hidden and does nothing, and nothing brings it back.
Set **Eligible modifiers** to **Inherit system default** or **No modifiers** to clear it, which also resets the other picks.
On a component or gathering task, untick the checkbox and tick it again.
A pick the system has merely stopped marking selectable is hidden too, but it returns as soon as the system marks it again.
Switching the system away from the by-record rule deletes no picks, and they apply again when you switch back.

### Let players choose when they roll

Under **Player picks**, the roll prompt adds a **Check modifier** choice below the formula, listing each eligible modifier by icon and label.
With a **Maximum picks** of 1 it is a choose-one list, and above 1 it is a tick list that refuses ticks past the cap.
The best allowed selection is pre-chosen, so a player who just clicks **Roll** gets the same result an unprompted roll would give.
The chat card names the modifiers that were picked.
See [Rolling a check from the UI]({% link checks/crafting.md %}#rolling-a-check-from-the-ui) for the rest of the roll prompt.

The prompt appears only when all of the following hold.

- The player rolls from the Fabricate window, not from a macro.
- The check has a roll formula.
- The system's rule is **Player picks**.
- At least two modifiers are eligible.
- For gathering, the run is not blind.

Otherwise the check rolls without asking and applies the best selection the player could legally have made.
A bulk salvage is one of those cases, because its single prompt never asks for modifiers, so every roll in the batch applies that best selection.
A gathering roll offers the same choice in its own roll prompt, and a blind gathering run, which shows no modifiers at all, applies the best selection.

### When check modifiers do nothing

The library changes a roll only when the activity's active check rolls a formula a modifier can join.
When it cannot, the **Modifiers** section keeps its controls and adds a notice naming the cause.

- The current resolution mode rolls no check, so there is nothing to add to.
Change the resolution mode to one that rolls a check.
- The check would roll a formula, but none is authored yet.
Author one on **The roll** section.
- The check is gathering's d100 mode, which rolls a d100 against each drop's chance and has no room for a modifier.
Nothing on the check fixes this, so the notice states the reason.

### Worlds that used the old modifier placeholder

Older versions needed a placeholder, `@craftingmod`, in a roll formula before a modifier counted.
Fabricate removes it from stored formulas when a world first loads, and tells the GM which systems it changed.
Three things can surprise you.

- **A library you built but never used now applies.**
Modifiers you authored but never referenced now add to every crafting roll.
To keep the earlier total, switch every entry off on that system, or choose a combination rule whose set resolves to nothing.
- **A formula that subtracted the placeholder now adds the modifier.**
`1d20 - @craftingmod` with a `+3` modifier used to roll `1d20 - 3` and now rolls `1d20 + 3[Modifiers]`.
- **A placeholder Fabricate cannot safely remove is left alone.**
That covers one inside brackets, a function argument or a multiplication.
The notice names the system, the check is treated as having no roll formula, and **Validation** flags it until you rewrite the formula.

When an upgrade merges two modifiers that share an id but differ, it keeps one and names them in the notice.

Before you move a world back to an older Fabricate, export the system.
An older version does not know where the modifier library lives, so every check modifier stops contributing.
Every gathering drop row, event and stamina cost also loses the entry it referenced until you author them again.
