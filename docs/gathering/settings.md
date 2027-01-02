---
layout: default
title: Settings
parent: Gathering
nav_order: 4
---

# Gathering Settings

Gathering **Settings** holds the rules that apply to every environment, task and event in one crafting system.
Open it from the Crafting Admin panel by selecting the system and choosing **Gathering** > **Settings**.
Only a GM can change these settings.
Each change applies at once, except edits in the **Actor stamina pools** table, which need **Save**.

Settings has four tabs, **Readiness**, **Rules**, **Economy** and **Conditions**, and it opens on **Readiness**.

- **Readiness** holds the **Resolution mode** cards, then the findings that say what stops or weakens gathering.
- **Rules** holds the gathering rules, which decide how attempts turn out.
- **Economy** holds the **Stamina** card with the actor stamina pools, and the **Resource nodes** card with the defaults for a new node pool.
- **Conditions** holds the system's times of day, weather and biomes.

The system snapshot on the right shows whether players can attempt anything.
When it reports a problem, select **Show findings** to jump to **Readiness** and its first finding.
On a narrow window the same summary leads each tab, with its own **Show findings** button.

{% include screenshot.html case="manager-gathering-settings-normal" caption="The gathering Settings page, opened on the Readiness tab, with the Resolution mode cards and the system snapshot beside them." %}

## Gathering Resolution

Each crafting system has one gathering mode, and every task in it resolves that way.
Choose it on the **Resolution mode** card at the top of the **Readiness** tab in **Gathering** > **Settings**.
Select a card, read the confirmation under it, and select its **Switch to** button to save, for example **Switch to d100 roll**.
Nothing changes until you do.
The confirmation counts the tasks that are ready, the tasks that need results, and the runs in progress, which finish in the mode they started in.
Switching deletes nothing: a task keeps its results for the other modes, and they return if you switch back.

| Mode | What it does |
|:-----|:-------------|
| **Simple** | One result set, awarded with no roll unless the system's gathering check is on and has a roll formula. |
| **d100 roll** | Each attempt rolls a d100 against the task's drop rules. |
| **Routed by check** | The gathering check's outcome picks which result set a task awards. |
| **Progressive** | The gathering check's value is spent down the task's ordered steps, each costing its component's DC. |

To roll a formula you author yourself, choose **Simple**, **Routed by check** or **Progressive**, then write the check under **Checks** > **Gathering**.
See [How a task resolves]({% link gathering/tasks.md %}#how-a-task-resolves) for what each mode asks of a task.

{: .warning }
> Every mode except **Simple** needs the gathering check.
> While it is off, nobody can gather in that system.
> The system's validation shows this as a blocking issue.
> Turn the check on under **Checks** > **Gathering**.

### What happens to an existing world

Before this change each task chose its own mode.
The old Direct mode is retired, and a system that mostly used it becomes **Simple**.
The first time a GM loads an upgraded world, Fabricate gives each system one mode.

- The mode most of the system's tasks used wins, counting tasks that are switched off.
A tie goes to **d100 roll**, then **Routed by check**, then **Progressive**, then Direct.
A system that mostly used Direct becomes **Simple**, with its gathering check off.
A system with no tasks becomes **d100 roll**.
- In a **d100 roll** system, a Direct task that awards the same items converts to d100.
Each of its results becomes a drop rule with a 100% chance.
Players now roll a d100 for it, and a bonus typed into that roll can lower the chance of a drop or raise the chance of events.
- Every other task that does not fit is switched off, and keeps everything authored on it.
Its **Overview** tab says why.
To switch one back on, see [Tasks switched off by the upgrade]({% link gathering/tasks.md %}#tasks-switched-off-by-the-upgrade).

A Progressive system that existed before Progressive gathering rolled events keeps **Roll events** off, so its tasks behave as before.
The GM is told once which systems kept it off and where to turn it on, and **Readiness** keeps an optional finding for each until you do.
An export from an older version imports the same way.
If you go back to an older version and make any gathering change there, including the weather, upgrading again leaves **Roll events** on in those systems, so check **Rules** afterwards.

The GM sees one message that counts the tasks switched off, or the tasks converted when none were switched off, and the browser console lists each system's mode and each task.
A world where no active task changed shows nothing.
If you go back to an older version and upgrade again, a system made in between is given a mode the same way at the next start.

## Readiness findings

Under the mode cards, the **Readiness** tab lists what needs a look in this system, grouped by severity as **Critical**, **Warning** and **Optional**.
A **Critical** finding stops players attempting.
Each finding names where the problem is, such as an environment, a task, an event or the gathering check, and has an **Open** button that takes you there, for example **Open task** or **Open check**.
When there is nothing to fix, the tab says so.
A mode change you have staged but not yet saved stays staged if you visit another tab.
The **Readiness** tab shows a mark while it waits.

{% include screenshot.html case="manager-gathering-settings-readiness-blocked" caption="A blocked system, with its critical finding first and a button to open each record." %}

## Gathering Limitations

Two limits can slow gathering down, and you turn each one on or off on its own with the switch on its card on the **Economy** tab.
The two are independent: use either, both or neither.

- **Stamina** gives each character a pool that every attempt spends from, and the pool refills over time.
- **Resource nodes** give each task a finite number of uses in each environment, and attempts use them up, either when they start or when they succeed, as each task chooses.

With neither on, characters can gather freely.
Tools, conditions and any time requirements still apply.
With both on, one attempt uses up a node, either when it starts or when it succeeds as the task chooses, and spends the character's stamina.
That stops a large party from stripping a place in one visit, because the nodes run out however much stamina the party has between them.

GMs are held to the same limits as players.

{% include screenshot.html case="manager-gathering-settings-economy" caption="The Economy tab, with both limits turned off." %}

### Set up stamina

1. On the **Economy** tab, turn on the switch on the **Stamina** card.
Turning it off keeps your settings and the characters' pools.
2. Under **Stamina regeneration**, enter **Maximum stamina** as a number or a formula, such as `4 * @abilities.con.mod`.
Leave it blank and no one has a stamina pool, so stamina never blocks an attempt.
See [Expressions]({% link expressions.md %}).
3. Optionally enter **Starting stamina**, which is the value a pool begins at.
Blank means full.
4. Choose how stamina comes back under **Regeneration**.
**Manual only** leaves refilling to you.
**Over world time** adds the **Amount per interval** to each character every **Per** interval of world time.
The interval is a **Minute**, **Hour**, **Day** or **Week**, and the amount is a number or a formula.
5. Give each task a cost on its **Overview** tab.
See [Set stamina and nodes]({% link gathering/tasks.md %}#set-stamina-and-nodes).

A task with no stamina cost never needs stamina.
An attempt spends its cost once, when it starts, so a timed attempt is not charged again when it finishes.
A character who does not have enough stamina cannot start the attempt.

Under **Actor stamina pools** you can see and adjust each player character's pool.
A pool is rolled from your Maximum and Starting stamina the first time a player opens gathering for that character in a system with stamina on, or when you select the **Roll** icon on their row.
A character whose Maximum stamina was blank at that point has no pool until the next time they open gathering.
Edit **Current** or **Max (override)** for a character and select **Save** to keep the change.
Changing **Maximum stamina** later does not change pools that are already rolled.
To roll a character again, select the **Reset** icon on their row.
Reset also refills **Current** to **Starting stamina** and removes any **Max (override)** you set.

### Set up resource nodes

1. On the **Economy** tab, turn on the switch on the **Resource nodes** card.
2. Optionally set the **Defaults for a new pool**: the **Node count**, **Deplete** (when a node is used up) and **Respawn** (how nodes come back).
The summary under them says what a new pool does.
Under the defaults, the card counts the tasks that have a node pool and how many of them are empty in at least one environment, and **Go to environments** opens the environments.
3. Open each task that should run out and add its node pool on its **Resource node** card.
See [Set stamina and nodes]({% link gathering/tasks.md %}#set-stamina-and-nodes).

The defaults are copied once, when you add a pool to a task.
Changing them never changes a pool a task already has.
The switch and the defaults apply to the whole system.
Each change is saved at once, except a dice expression, which is saved when you press Enter or leave the field, and only if the dice can be rolled.
If a change cannot be saved, the card goes back to the stored value and says so.

Only a task with a node count is limited.
Once its nodes are used up, the task is blocked in that environment until they come back.
How they come back is set on the task's **Respawn** field, and you can also restock them by hand for one environment from its **Available nodes** field.
See [Adjust a record for one environment]({% link gathering/environments.md %}#adjust-a-record-for-one-environment).

Turning resource nodes off keeps the defaults and every pool.
While they are off, pools do not come back over world time.
When you turn them on again, the next time world time passes each pool that comes back over world time gets what it would have regained while they were off, up to its **Node count**.

## Gathering Conditions

The **Conditions** tab holds the system's **Times of day**, **Weather conditions** and **Biomes**, which are set for the whole crafting system.
Setting the current weather and time of day is covered in [Current weather and time of day]({% link gathering/environments.md %}#current-weather-and-time-of-day).

{% include screenshot.html case="manager-gathering-settings-conditions" caption="The Conditions tab, with the times of day on their day bar." %}

## Gathering Rules

The **Rules** tab decides how attempts turn out for every environment in the system.
Each rule is a card with a short line under its choice that says what the choice does.
The rules under **Applies in every mode** keep their values when the resolution mode changes.
Below them, a section named for the saved mode holds that mode's own rules, and a mode change replaces it.
**Events**, **Event outcome** and **Event visibility** apply in every mode.
A **Progressive** system has its own **Roll events** switch under **Progressive rules**.
While it is off, its attempts roll no events, so the **Events** rule shows its value but cannot be changed.
A check trigger can still force an event, so **Event outcome** and **Event visibility** still apply to that event and can be changed.
A trigger that forces an event still fires it.
**Readiness** lists an optional finding while the switch is off, and its **Open events switch** button takes you to it.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Rule | What it decides | Default |
| :--- | :--- | :--- |
| **Events** | Which triggered events fire: **All triggered events**, **Highest ranked triggered event**, **Rarest triggered event**, **Limit to first N by rank** or **Limit to N rarest**. | **All triggered events** |
| **Event limit** | How many events fire under either limit. It appears in the **Events** card only then. | 1 |
| **Event outcome** | Whether an attempt still succeeds when an event triggers (**Gathering succeeds**), or fails the attempt (**Gathering fails**). | **Gathering succeeds** |
| **Event visibility** | How much players see of an environment's events: **Danger level only**, **Encounter chance** or **Full details**. GMs always see full details, and an event that happens is always named in the result. | **Encounter chance** |
| **Biome modifiers** | How several matching biome modifiers combine, for drop chances under d100 roll, for the biome **Roll** of a task whose check rolls, and for the **DC** shift of a Routed task whose check reads one. Each biome's **Roll** is rolled once and the totals then combine. **Strongest of each** applies the largest boost and the largest penalty. **Cumulative** adds them all. **Dominant biome** applies only the one with the largest effect. | **Strongest of each** |
| **Blind candidate gate** | Which tasks a blind gather can pick from, either **Only attemptable tasks** or **Any matching task**. | **Only attemptable tasks** |
| **Blind reveal** | When a blind task is revealed to players: **Never reveal**, **Reveal on success** or **Reveal on any attempt**. | **Never reveal** |
| **Reveal scope** | Who learns a revealed task: **Actor**, **User**, **Party** or **Everyone**. | **Actor** |
| **Tool breakage** | Whether an attempt whose required tool breaks fails (**Attempt fails on break**) or keeps its success (**Attempt succeeds despite break**). | **Attempt fails on break** |
| **Modifier mode** | Whether every drop and event modifier adds percentage points (**Additive (percentage points)**) or scales the chance (**Multiplicative (scale by percentage)**). It cannot be overridden per modifier. | **Additive (percentage points)** |
| **Rewards** | Which successful drop rules are granted: **All successful drops**, **Highest ranked successful drop**, **Rarest successful drop**, **Limit to first N by rank** or **Limit to N rarest**. | **Highest ranked successful drop** |
| **Reward limit** | How many drops are granted under either limit. It appears in the **Rewards** card only then. | 1 |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Rules for each mode

The mode section follows the saved mode, so a mode change waiting on the **Readiness** tab does not change it until you save it.

- **d100 roll rules** holds **Rewards** and its **Reward limit**, because only d100 tasks have drop rules, and then **Award gathering results on failure?**.
  On, a failed attempt awards the task's **Failure** set.
  Off, a failed attempt produces nothing.
  It does not depend on the gathering check, because the failure rule, triggers and events fail a d100 attempt with the check on or off.
- **Routed by check rules** holds **Map failure tiers**.
  When it is on, outcome tiers marked as failure appear in each task's mapping, and a failed check awards the result set mapped to its tier.
  When it is off, failure tiers are left out of the mapping, and a failed check produces nothing.
- **Progressive rules** holds **Roll events** and **Component complications**.
  **Roll events** decides whether a Progressive attempt rolls the environment's events, as every other mode does.
  Off, no event is rolled, and a check trigger that forces an event still fires it.
  **Component complications** is on by default.
  When it is off, a step still awards its component, but none of that component's complications fire.
  Component Studio then marks gathering as off on a component's complications.
- **Simple rules** holds **Award gathering results on failure?**.
  On, a failed check awards the task's **Failure** set.
  Off, a failed check produces nothing.
  While the gathering check is off, a Simple attempt cannot fail, so this switch is unavailable until you turn the check on in **Checks › Gathering**.

**Map failure tiers** and both **Award gathering results on failure?** switches are the gathering check's failure result, the same setting as **Produce a result on a failed check** on **Checks › Gathering**.
Changing either switch changes that setting, and changing it on **Checks** changes the switch.
It applies in **Routed by check**, in **Simple** while its check is on, and in **d100 roll**.
Turning the switch off sets **Never**.
Turning it on sets **Decided per task**, unless **Checks** already sets **Always**, which is kept.

A system whose gathering upgrade has not finished stores no mode, so its **Rules** tab shows **Rewards** first among the shared rules and no mode section.

The rank of a drop is the order of the drop rules on its task, and the rank of an event is its order on the environment's **Events** tab.
The rarest choices take the lowest chance after modifiers first, and use the rank only to break a tie, so the rank controls are hidden under them.
See [Set what a d100 task drops]({% link gathering/tasks.md %}#set-what-a-d100-task-drops) and [Rank events]({% link gathering/environments.md %}#rank-events).

All of a task's drop rules share one d100 roll, while each event rolls on its own.
A d100 attempt where no drop rule rolls still succeeds, with nothing found.
It fails when the gathering check's failure rule fails the face it rolled or a trigger fails it, when an event triggers and **Event outcome** is **Gathering fails**, or when a required tool breaks and **Tool breakage** is **Attempt fails on break**.
A failed attempt awards the task's **Failure** set while **Award gathering results on failure?** is on, and nothing otherwise.
An attempt that a broken tool failed awards nothing either way.
See [Set what a failed d100 attempt awards]({% link gathering/tasks.md %}#set-what-a-failed-d100-attempt-awards).

### Environments and tasks that had their own rules

The **Rules** tab is the only place these rules are set.
Environments made by older versions could keep their own **Events** and **Event outcome**, and d100 tasks their own **Rewards** choice, **All successful drops** or **Highest ranked successful drop**.
Those applied only until a system's rules were first saved, and changing the weather or making any gathering edit saved them, so they could stop applying without warning.

The first time a GM loads an upgraded world, each system that never saved its rules takes them from its environments and d100 tasks.
If that cannot finish, Fabricate tries again at the next load, and anything you save in between keeps those values for it.
If you change a system's rules in between, your rules stand instead.
Each rule takes the value most of them used, and a tie takes the default.
Environments and tasks then lose their own values.
An environment or task that used a different value now follows its system's rules, and the GM sees one message, with each of them listed in the browser console.
A system whose rules were already saved behaves as before, because its rules already applied, so it shows no message.
A world where nothing changed shows nothing.

An export from an older version imports the same way, and the import report lists each environment and task that changed under **Changed on import**.
A gathering already under way when you upgrade finishes under the rules it started with.
If you go back to an older version and import an export there, upgrading again does not take its environments' and tasks' own rules into account, so check **Rules** afterwards.

## Blind Mode

A blind environment hides its tasks from players and shows them one generic gather action instead.
Each attempt picks one task for the character in two steps.

1. Fabricate builds a pool from the environment's visible, enabled tasks.
**Blind candidate gate** decides which of them stay in it.
By default only tasks the character can attempt right now stay, so the gather never lands on one that would fail at once for a missing tool, empty nodes, the wrong weather or time of day, or another unmet requirement.
Choose **Any matching task** to keep every task.
If the pool is empty, the player is told there is nothing to gather here and learns nothing about the tasks.
2. Fabricate draws one task from the pool at random, weighted by each task's **Weight** on the environment's **Tasks** tab.
The weight is 1 unless you change it, and a task with weight 0 is never drawn.
See [Adjust a record for one environment]({% link gathering/environments.md %}#adjust-a-record-for-one-environment).

After the attempt, **Blind reveal** decides whether the task is revealed, and **Reveal scope** decides who then sees it by name.
Both are set per system, and an environment cannot override them.
GMs always see the real task.
