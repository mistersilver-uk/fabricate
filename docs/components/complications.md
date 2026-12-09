---
layout: default
title: Complications
nav_order: 1
parent: Components
---

# Complications

A complication is a consequence you attach to a component, for the moment a progressive result produces that component as one of its stages.
When the check falls short at that stage, comes up partly covered, or lands a roll you set, Fabricate can narrate the consequence, roll a dice expression, and run a macro.
Only a GM authors complications.

{: .note }
> A complication's dice condition and effect roll are roll expressions.
> See [Expressions]({% link expressions.md %}) for the syntax.

## Where complications fire

A complication fires from a progressive result in these places:

- A progressive crafting recipe, for each stage that produces the component.
- A progressive salvage, for each stage that produces the component.
- A gathering task that still uses the legacy Progressive mode.
  See [Legacy Progressive Tasks]({% link gathering/tasks.md %}#legacy-progressive-tasks).

A complication never fires when its component is itself salvaged or spent as an ingredient, only when it is produced as a stage.
It also never fires from a recipe or task that does not resolve progressively.
If the same component is produced by two stages of one result, each stage is checked on its own.
A complication that matches both fires twice, each time with its own roll.

{: .note }
> Complications are separate from Gathering Events.
> An event is authored on the gathering side and can trigger during any gather attempt.
> A complication is authored on a component and only fires from a progressive result.

## Add a complication

1. Open the Crafting System Manager and select a crafting system.
2. Choose **Component Rules**, select a component, and choose **Edit system rules**.
3. Scroll to **Complications** and choose **Add complication**.
4. Fill in the complication, as described below.
5. Choose **Save rules**, which returns you to the component list.
   Reopen the component to check what you saved.

The **Complications** section only appears once at least one activity in the system resolves progressively, because a complication has nothing to fire from otherwise.
A new complication starts as **Minor**, kept from the players, and watching for **The award is missed**.
It applies to each activity that already resolves progressively.

- **Name** is a short label for what goes wrong.
- **Severity** is **Minor**, **Major** or **Severe**.
  It is a narrative weight that players and you see.
  It never changes whether or how the complication fires.
- **Tell the player** decides whether players are shown the complication.
  Leave it off for a consequence only you and your macro should know about.
  Read [What staying hidden does and does not cover](#what-staying-hidden-does-and-does-not-cover) before relying on it.
- **What happens** is a read-aloud line or a private note.
  Players see it only when you told them.
- **Applies to** picks **Gathering**, **Salvage** and **Crafting**.
  You can pick an activity the system does not resolve progressively yet, so you can prepare ahead of a mode change.
  It is stored and does nothing until that activity does resolve progressively.

{% include screenshot.html case="manager-component-complications-expanded" caption="An expanded complication, with its conditions above and its effects below." %}

Each complication's row summarises its conditions and effects in one sentence, so you can read what it does without opening it.
**Remove complication** takes it out of the component, and the removal is kept when you save.

### Choose when it fires

The **When** card lists the conditions a complication can watch.
Tick any of these:

- **The award is missed** fires on the stage where the check value runs out and on every stage after it.
- **The award is only partly covered** fires when the check covers part of the stage's difficulty but not all of it.
  This only matches in a system whose award mode is **Partial**.
- **The award is granted** fires when the stage is awarded in full, for a consequence that comes with the prize.
- **A named progressive check trigger fires** fires when one of the progressive check's triggers matches the roll.
  Pick the trigger in **Check trigger**, where each one reads as its own condition and the activity it belongs to.
  It fires whatever that trigger's own tool-breakage or outcome effects do.
  If the system's progressive checks have no triggers yet, this condition is greyed with a line saying to add one.
  See [Tool breakage triggers]({% link checks/crafting.md %}#tool-breakage-triggers) for how to author a trigger.
- **A dice expression resolves true** rolls an expression against the acting character, then compares the total with a number.
  Choose a comparison and a value in **Compare against**.
  The expression can use the character's roll data, such as an ability modifier.
  A condition that cannot be rolled or compared counts as false.
  Nothing is posted to chat for this roll.

Set **How the conditions combine** to **Any**, so one ticked condition is enough, or **All**, so every ticked condition must be true.
With **Any**, the dice expression is only rolled when none of the other ticked conditions matched.
A complication with nothing ticked never fires.

### Choose what it does

The **Then** card holds two effects.
Both are optional, and a complication with neither is a complete, narration-only entry.

- **Roll a dice expression** rolls when the complication fires and posts the roll to chat.
  Give it a label such as "Shrapnel damage" so the roll says what it is for.
- **Run a macro** runs a script macro.
  Drag one onto the drop zone or choose **Browse macros**.
  The zone shows the macro's current name, so renaming the macro in Foundry shows there.
  If the macro can no longer be found, the zone says so, and **Relink** opens the same list as **Browse macros**.
  Fabricate only runs **Script** macros, and it tells you at once when you drop one of another type.

A linked macro runs on the active GM's client with GM authority, never on the acting player's client.
It receives the component, the acting character, and details of the complication that fired.

{: .warning }
> Write the macro so it tolerates running more than once for the same event.
> If one GM account is open in two browser tabs, Fabricate may run it once per tab.
> If no GM is signed in when the complication fires, the macro does not run, and it does not run later when a GM signs in.

## What happens when one fires

### What the players see

A complication you told the player about shows up in three places.

- **Before a roll.**
  In a progressive crafting or salvage stage list, a stage whose component could cause a complication shows a **This can go wrong** strip with its name, severity and description.
  When a stage could cause several, the strip shows the first and a **+N more** note.
  A complication that none of its conditions can ever trigger is left out, so the strip never overstates the risk.
- **In bulk salvage.**
  Before the player commits a batch, a **What could go wrong** card lists each queued component with a forecast.
  It names how many complications could fire and lists the affected results by their position in the order they will be spent, with each one's difficulty.
  Each card also says whose order that is, the player's own saved order, your order that they can still rearrange, or an order you fixed.
- **After a roll.**
  In a finished progressive salvage, the strip reads **This happened** or **This didn't happen**.
  Progressive crafting's strip keeps showing the forecast.
  When the system has **Chat output** on, the summary card in chat also gains a **Complications** section naming each complication that fired, the component it fired for, and its description.
  When two fired rows would read the same, each gets a **Result N** note so players can tell them apart.

A complication you did not tell the player about appears in none of these.
If it has an effect roll, the roll is posted as a private GM roll, so players see only a notice that you rolled privately and not the result.
A complication you did tell the player about with an effect roll posts that roll publicly, from the acting player's own client.
This roll does not need a GM signed in.

### What you see

When a complication fires that you kept from the players, or one that links a macro, Fabricate whispers a **Complications (GM only)** card to the GMs.
It shows the acting character and the player who reported it, then one entry per complication with:

- Its name, severity and component, and a **Shown to the player** note when you told them.
- Its description.
- **Why it fired**, which words a stage outcome as what the player's game reported, because Fabricate cannot confirm it.
- **What happens**, which is the effect roll's total.
- **Needs your attention**, when the linked macro did not resolve to a script macro or threw an error, with the macro's address so you can find it.

This card follows the system's **Chat output** feature, set under [Choose optional features]({% link crafting-systems/index.md %}#choose-optional-features).
With **Chat output** off, you only get the card when a linked macro was skipped or failed.
The macro and the effect roll run either way.

The card, the macro and the private roll all need a GM signed in at the moment the complication fires.
If none is, they are skipped and never delivered later.
Nothing the players see is affected.

### What staying hidden does and does not cover

**Tell the player** controls what Fabricate shows: no strip, no forecast, no chat row, and no entry on any player's screen.
It is not a secret.
Crafting system data is shared with every player's game client, and Foundry broadcasts a whispered chat message to every connected client too, so a determined player can read a hidden complication's name and description.
Treat the toggle as a storytelling choice about what Fabricate volunteers, not as protection for something a player must never learn.

## See a component's complications elsewhere

Fabricate lists a component's complications, read-only, wherever that component appears as a stage of a progressive result.
This saves you from remembering which component carries what.

- A progressive salvage stage in the component editor's **Salvage** panel.
- A progressive stage on a recipe's **Results** tab.

Each stage lists only the complications enabled for that activity, whatever **Tell the player** says, and marks the ones players are told about with a **Player** tag.
To change one, choose the stage's **Edit** control, which opens the component the complication belongs to.

{% include screenshot.html case="manager-recipe-edit-results-progressive" alt="The Results tab of the recipe editor for a progressive recipe, showing three ordered stages with the difficulty attached to each, and the read-only complications carried by two of them." caption="A recipe's progressive stages in the recipe editor, two of them carrying their component's complications read-only." %}

---

## See Also

- [Components]({% link components/index.md %}#setting-what-a-component-does-in-a-system).
  Open a component to author its complications.
- [Salvage]({% link components/salvage.md %}).
  Progressive salvage is one of the activities complications fire from.
- [Progressive Mode]({% link crafting/recipes/progressive.md %}).
  Progressive crafting is the other.
- [Crafting Checks]({% link checks/crafting.md %}#tool-breakage-triggers).
  Author the check triggers a complication can watch for.
