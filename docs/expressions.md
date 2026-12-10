---
layout: default
title: Expressions
nav_order: 3
---

# Expressions

A formula is text you type into a Fabricate field to work out a number, such as a check's roll, a modifier, a stamina pool or a rolled result amount.
Most formulas use the same syntax as Foundry's `/r` chat command, so a formula can roll dice, do arithmetic and read values from the character who is acting.
Some fields accept less than that, and Iterative crafting has its own formula rules.

This page says which fields take a formula, what each one can read, and what happens when a formula cannot be worked out.

---

## Which fields take a formula

Fields fall into four groups.

- A **roll formula** accepts anything Foundry's dice engine accepts.
- A **character value** accepts arithmetic on character data, with no dice.
- An **Iterative formula** follows the rules in [Iterative formulas](#iterative-formulas).
- Every other field named here takes a plain number, a pick from a list, or the narrower input its row describes.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Where | Field | Takes |
|:------|:------|:------|
| [Checks]({% link checks/index.md %}) (Crafting, Salvage and Gathering) | **Formula**, in **The roll** section | Roll formula |
| [Checks]({% link checks/index.md %}) | **Character value**, when the difficulty is measured against a character value | Character value |
| [Checks]({% link checks/index.md %}) | **Base pool** and **Success on** on a **Count successes** check, when set to **Character value** | Character value |
| [Checks]({% link checks/index.md %}) | **Base DC**, and **Number** for a count check's base pool and success threshold | A whole number |
| [Checks]({% link checks/index.md %}) | **Bonus expression** under **Bonus die** advantage | Dice and numbers joined by + or −, with no character data |
| [World › Rules & Resources › Modifiers]({% link world/rules/modifiers.md %}) | **Expression** | Roll formula |
| [World › Rules & Resources › Modifiers]({% link world/rules/modifiers.md %}) | **Minimum** and **Maximum** | A whole number |
| [Tools]({% link tools.md %}) | **Bonus to the check** | A modifier picked from the library, which the Tool uses as written |
| [Tools]({% link tools.md %}) | **Formula** under the **Dice expression** breakage mechanic | Roll formula |
| [Tools]({% link tools.md %}) | **Break below** | A whole number |
| [Recipe]({% link crafting/recipes/index.md %}#result-amounts-fixed-or-rolled), [salvage]({% link components/salvage.md %}) and [gathering task]({% link gathering/tasks.md %}) results | An amount set to **Rolled** | Roll formula |
| [Recipe results]({% link crafting/recipes/index.md %}#rewards-the-player-chooses) | The count for **Up to N of** when set to **Rolled**, and the **Selection** roll of a **Rolled** choice | Roll formula |
| [Gathering › Settings]({% link gathering/settings.md %}) | **Maximum stamina**, **Starting stamina** and the stamina **Amount per interval** | Roll formula |
| [Gathering tasks]({% link gathering/tasks.md %}) | **Cost per attempt** | A whole number |
| [Gathering tasks]({% link gathering/tasks.md %}) | The node respawn **Amount per interval**, on the **Resource node** card once **Respawn** is **Over world time** and **Each interval** is **Roll an amount** | Dice and numbers, with no character data |
| [Gathering tasks]({% link gathering/tasks.md %}), [drop rows and events]({% link gathering/events.md %}) | **Character modifiers**, and **Per-actor cost modifiers** on a task's stamina cost | A modifier picked from the library, with an operator and optional bounds |
| [Gathering drop rows and events]({% link gathering/events.md %}) | **Expression**, once **Override?** is on for a character modifier | Roll formula |
| [Components › Complications]({% link components/complications.md %}) | **Condition dice expression** and **Effect dice expression** | Roll formula |
| [Iterative crafting]({% link crafting/recipes/iterative.md %}) | Action costs, effects, adjustments, session effects, circumstance rolls and counter starts | Iterative formula |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Ingredient quantities and currency costs are plain numbers.

---

## Write a roll formula

A roll formula can combine any of these.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| You write | Example | Result |
|:----------|:--------|:-------|
| A whole number | `40` | Always 40 |
| Character data | `@abilities.con.mod` | That character's Constitution modifier |
| Dice | `2d6` | A fresh roll each time the formula is worked out |
| Arithmetic | `10 + 4 * @abilities.con.mod` | Combines the above |
| A function | `floor(@abilities.con.mod / 2) + 5` | Rounds, clamps or compares the numbers inside it |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Fabricate hands your text to Foundry's dice engine together with the acting character's data and uses the total.
Anything that works after `/r` in chat works here, and anything that errors there errors here.

### Character data needs its own @

Every formula field is plain text and Fabricate stores exactly what you type.
A path to character data needs its leading `@`, and a number or a die must not have one.
No field adds the `@` for you.

| You want | You type |
|:---------|:---------|
| A character's Constitution modifier | `@abilities.con.mod` |
| A flat +2 | `2` |
| A d4 | `1d4` |
| All three added together | `@abilities.con.mod + 2 + 1d4` |

The **Formula** field of a check and the **Expression** field of a modifier show a row of buttons under the field.
Choose one to insert a suggested term for your game system, such as a Wisdom modifier or `1d4`, at the cursor.

A path that the character does not have counts as 0 in a roll formula, so a wrong path never shows an error.
It quietly makes the number smaller, so test a new path with `/r` before you rely on it, as described under [Any other game system](#any-other-game-system).

### Dice

Standard dice notation works, including the modifiers your game system's dice engine supports.

| What it does | Formula |
|:-------------|:--------|
| Roll two six-sided dice | `2d6` |
| Roll a d6 and add 1 | `1d6 + 1` |
| Roll two d20 and keep the highest | `2d20kh1` |
| Explode sixes | `4d6x6` |
| One d6 for each point of Constitution modifier | `(@abilities.con.mod)d6` |
| The same, but never fewer than one die | `(max(1, @abilities.con.mod))d6` |

### Functions

Use `floor`, `ceil`, `round`, `abs`, `min` and `max`, always in lowercase.
Functions nest, so a clamp around a scaled value is one formula.

| What it does | Formula |
|:-------------|:--------|
| Five plus half your Constitution modifier, rounded down | `floor(@abilities.con.mod / 2) + 5` |
| Never lower than 10 | `max(10, 4 * @abilities.con.mod)` |
| Never higher than 50 | `min(50, 4d6 + 10)` |
| Between 1 and 6, whatever the roll | `min(max(1d8, 1), 6)` |

### What the dice engine refuses

Three mistakes are common, and each one stops the whole formula working.

- A capitalised function name, such as `MAX` in place of `max`.
- More than 999 dice.
- A decimal without a leading zero, so write `0.5` and never `.5`.

A check modifier whose formula cannot be rolled contributes nothing until you fix it, and the **Validation** screen of Checks names it.
A gathering modifier on a drop row or event that does not resolve to a number stops the attempt, and the player is told that a character modifier did not resolve to a number.
On a stamina cost it adds nothing.
A Tool breakage formula that cannot be rolled makes every attempt that tests it fail.

---

## Character data by game system

Character paths belong to your game system.
Fabricate never invents or translates them, so a formula that is right in one world is wrong in another.
A world that changes game system needs its formulas rewritten.

Open **World › Rules & Resources › Modifiers** and choose **Seed presets** to add ability and skill modifiers already written for Dungeons & Dragons 5e or Pathfinder 2e.
Seeding adds only those modifiers.
Preset seeding is unavailable in other game systems.

### Dungeons & Dragons 5e

| Value | Path |
|:------|:-----|
| Ability modifier | `@abilities.str.mod`, and the same shape for `dex`, `con`, `int`, `wis`, `cha` |
| Skill total | `@skills.ath.total`, and the same shape for `acr`, `ste`, `prc`, `inv`, `nat`, `sur`, `his` |

### Pathfinder 2e

Pathfinder 2e reaches the same values through the actor, so its paths are longer.

| Value | Path |
|:------|:-----|
| Ability modifier | `@actor.system.abilities.str.mod`, and the same shape for `dex`, `con`, `int`, `wis`, `cha` |
| Skill modifier | `@actor.system.skills.athletics.totalModifier`, and the same shape for `acrobatics`, `stealth`, `nature`, `survival`, `occultism` |
| Perception | `@actor.system.perception.totalModifier` |

### Any other game system

Find the path once and reuse it in every field.

1. Select a character you own.
2. Type `/r 1 + @some.path.here` in chat.
3. If the result is more than `1`, the path works.
   If it is exactly `1`, the path is wrong and was read as 0.

---

## Character value fields

A **Character value** reads one number from the character and allows no dice.
It takes numbers, character data with its `@`, `+ - * / %`, brackets, and `floor`, `ceil` and `round`.
For example, `@skills.craft.value - 2` is a character value.

Unlike a roll formula, a character value never falls back to 0.
When the character lacks the value, the check cannot roll for that character.
Choose a character under **Preview as** to see what the field resolves to, or which value is missing.

---

## Iterative formulas

Iterative crafting amounts follow stricter rules than a roll formula, because they work with the counters of a piece of work in progress.
A formula there can use numbers, character data, `+ - * / %`, brackets, and the functions `floor`, `ceil`, `round`, `abs`, `min` and `max`.
Where a field allows dice, it accepts the forms `2d6`, `d20`, an explosion such as `4d6x6`, and keeping dice such as `2d20kh1`.
Other dice forms are refused, so do not assume `/r` syntax carries over.

Under each Iterative amount, a row of buttons named **Insert a value** adds a term at the cursor.
The row lists what that field can read, so you need not type counter references by hand.

| Term | Reads |
|:-----|:------|
| `@counter.heat` | The current value of a counter |
| `@min.heat`, `@max.heat`, `@target.heat` | A counter's minimum, maximum or target |
| `@sessionCount` | How many sessions the piece of work has had |
| `@check.value` | The total of the action's check, where the field allows it |
| `@circumstance.cold` | 1 while that circumstance is in force, otherwise 0 |
| `@status.burning` | The stacks of a status while it is active, otherwise 0 |
| `@recipe.quality` | A recipe value, from the step's setting or its default |

Each field reads only some of these.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Field | Dice | Cannot read |
|:------|:-----|:------------|
| An action's cost | No | The check total |
| An action adjustment's amount | No | Nothing |
| An action effect's amount | Yes | Nothing |
| A status's duration | Yes | Nothing |
| An every-session effect's amount | Yes | The check total |
| A **Circumstance roll** | Yes | The check total |
| A counter's **Start** formula, and a component's starting counter amount | Yes, rolled once when the step starts | Counters, the session count, statuses, circumstances and the check total |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Under the field, a plain number shows its value and anything else reads **Resolves each attempt**.
Fabricate marks a formula it cannot read, such as dice in a field that cannot roll them, or a term the field is not allowed to read.
An invalid amount stops players taking its action until you fix it, though the action still saves.

Iterative formulas never fall back to 0.
When a character lacks a value the formula reads, the attempt is refused and nothing is spent.

See [Iterative Mode]({% link crafting/recipes/iterative.md %}) for what counters, actions and sessions do.

---

## Modifiers and where they attach

A **modifier** is an entry in the world's shared library at **World › Rules & Resources › Modifiers**.
It carries a roll formula and optional **Minimum** and **Maximum** bounds.
Checks apply modifiers automatically, and Gathering drop rows, events and stamina costs attach them by reference.

A gathering reference has an operator and its own bounds.
On a drop row or event it can also have its own formula.

- On a drop row or event, the operator is **Positive** or **Negative**.
- On a task's **Per-actor cost modifiers**, the operator is `+` or `−`.
- On a drop row or event only, turn on **Override?** to replace the library formula for that one row with an **Expression** of your own.

To make a reference subtract, keep the library formula positive and choose the negative operator.
Do not negate inside the formula, because `-@abilities.str.mod` with a negative operator cancels out into an increase.

Bounds clamp what a modifier contributes after its dice roll, so `1d8` with a maximum of `+6` contributes 6 on a roll of 7.
Leave a bound empty for no limit.
A bound of `0` is a real limit of zero.
A minimum above the maximum makes a check modifier or a stamina cost modifier contribute nothing until you fix it, and it stops attempts on a gathering drop row or event.

A check modifier adds its result as a benefit, so a formula such as `1d4 - 2` is how you let one cost the roll.

---

## When a formula is worked out

This matters when a formula rolls dice, because the same `1d6` can be fixed in one field and fresh every time in another.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Field | When | Result |
|:------|:-----|:-------|
| Check **Formula** | Every attempt | Rolled again each attempt |
| Check modifiers | With the check's roll | Rolled once with the check and shown on the chat card |
| A **Rolled** result amount | Each time the result is awarded | Rounded down, with a total below zero counting as 0, and a zero awards nothing |
| Tool breakage **Formula** | Each time breakage is tested | Rolled again each test, and the Tool breaks when the result is below **Break below** |
| **Maximum stamina** and **Starting stamina** | Once per character, when the pool is first rolled or the GM chooses **Roll** or **Reset** | Fixed for that character until rolled again |
| Stamina **Amount per interval** | Once per regeneration pass | Rolled once and then multiplied by the whole intervals that have passed |
| Node respawn **Amount per interval** | Once for each interval that has passed, as far as the node has room | Rolled separately for each interval, rounded, never below 0, and a malformed formula gains nothing |
| Gathering modifiers on a drop row, event or stamina cost | Every attempt | Rolled each time |
| Iterative counter **Start** formula | Once, when the step starts | Fixed for that piece of work |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Stamina maximum, starting stamina and regeneration are rounded to whole numbers and never go below 0.
Starting stamina is capped at the maximum, and a blank **Starting stamina** starts characters full.
A blank **Maximum stamina** leaves stamina unenforced.

A task's stamina cost is its base plus each modifier, rounded and never below 0.
A task whose **Cost per attempt** is 0 stays free whatever its modifiers say.
A rolling cost modifier is also worked out again to show players the cost.
It can therefore show one number and charge another, so use a flat formula for a cost you want players to trust.

---

## Character prerequisite paths

A [character prerequisite]({% link world/rules/character-prerequisites.md %}) is not a formula.
It is three fields, a **Property path**, an **Operator** and a **Value**, and it does no arithmetic.
The path is the same character data as a formula path, and a leading `@` is optional.

| Prerequisite | Property path | Operator | Value |
|:-------------|:--------------|:---------|:------|
| Intelligence modifier of +2 or better (Dungeons & Dragons 5e) | `abilities.int.mod` | at least | `2` |
| Proficient in Arcana (Dungeons & Dragons 5e) | `skills.arc.value` | at least | `1` |
| Trained in Crafting (Pathfinder 2e) | `actor.skills.crafting.rank` | at least | `1` |
| Strength modifier of +2 or better (Pathfinder 2e) | `actor.system.abilities.str.mod` | at least | `2` |

Pathfinder 2e paths start with `actor.` and Dungeons & Dragons 5e paths do not, because each game system chooses what character data it offers.
Dungeons & Dragons 5e stores proficiency as a multiplier, where 0 is not proficient, 0.5 is half, 1 is proficient and 2 is expertise, so proficient or better is **at least** `1`.
Pathfinder 2e keeps a skill's proficiency rank at `actor.skills.crafting.rank` for Crafting, and Fabricate's own presets treat 1 as trained and 2 as expert.

The operators are equals, not equals, greater than, at least, less than, at most, is true, is false and exists.
The last three take no value, so the **Value** field is hidden when you choose one.

A mistyped or unknown path never shows an error.
It reads as 0 for a number comparison and as false for the others.
A typo usually means the prerequisite is never met, but **less than**, **at most**, **not equals** and **is false** can pass because 0 or false satisfies them.

---

## Document data paths

Two settings name a field on an actor or item rather than on character data.
They are plain dotted paths with no `@`, and they usually begin with `system.` because that is where a game system keeps its own data.

| Setting | Read from | Example |
|:--------|:----------|:--------|
| A [currency]({% link world/rules/currency.md %}) unit's **Actor data path** | The acting actor | `system.currency.gp` |
| **Item Stack Quantity Field**, in the Fabricate module settings | Each item | `system.quantity` |

A currency unit carries an **Actor data path** only under the **Actor data path** spend strategy.
Under the other strategies a unit names a denomination or nothing at all, so see [Currency]({% link world/rules/currency.md %}) for the three strategies.

{: .warning }
> The item stack quantity field is destructive when it is wrong.
> If it points somewhere your items do not keep a count, crafting, salvage and alchemy delete a whole stack instead of reducing it.
> Fabricate checks the field against your world's items and warns you when it does not resolve.
> See [Troubleshooting]({% link help/troubleshooting.md %}#crafting-salvage-or-alchemy-deletes-a-whole-stack-instead-of-reducing-it).

---

## Check a formula before you rely on it

The dice engine behind a roll formula is the one behind `/r`, so chat is a test bench for roll formulas.
Select a character you own, run the formula there, and paste it into the field once the number is right.
[Any other game system](#any-other-game-system) shows how to test a single path.
Iterative formulas are the exception, because their rules differ from `/r`.

Fabricate also tells you before you commit.

- Under a check's **Formula**, **avg** shows the average of the dice with every character value taken as zero, because no character is chosen on that screen.
- **What actually gets rolled** shows the formula with each applied modifier beside it and the rule that combines them.
- The **Validation** screen of Checks lists a formula the dice engine cannot roll, and an invalid modifier bound.

A check formula that still contains the old `@craftingmod` placeholder is covered in [Worlds that used the old modifier placeholder]({% link checks/index.md %}#worlds-that-used-the-old-modifier-placeholder), because check modifiers are now added to the roll automatically.

---

## When a formula does not do what you expect

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Symptom | Likely cause |
|:--------|:-------------|
| A check modifier contributes nothing, or a gathering attempt is stopped | The dice engine refused a formula. Look for a capitalised function name, a decimal without its leading zero, or more than 999 dice |
| A character term behaves as 0 | The path is wrong for this game system. See [Any other game system](#any-other-game-system) |
| A check cannot roll for one character | A **Character value** field reads a value that character lacks. See [Character value fields](#character-value-fields) |
| An Iterative attempt is refused | A formula reads character data the character lacks, or a term its field cannot read |
| A prerequisite is never met, or is met when it should not be | An unknown path reads as 0 or false, so a typo can fail an at least test and pass an at most test |
| Stamina starts at 0 | The formula came out negative, and stamina never goes below 0 |
| A modifier never goes above a small number | It has a **Maximum**, and a bound of 0 is a real limit |
| A rolled amount awards nothing | The roll came out at 0 or below. A rolled amount that can never total more than 0 is refused when you save |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

For anything else, see [Troubleshooting]({% link help/troubleshooting.md %}).
