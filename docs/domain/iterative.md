# Fabricate - Iterative Mode Terms

## Ubiquitous Language

The iterative-mode glossary entries of `DOMAIN.md`.
The notes in `terms.md` that each entry below links to are part of this document.

### Iterative Mode Terms

#### Iterative

The resolution mode in which a player applies Crafting Actions that move a step's Counters until a success or failure rule holds.
A GM selects it on Crafting Settings, its recipe editor states each recipe as Needs iterative setup, N blocking or Ready, and its run starts through the versioned run start and moves one Iterative Attempt at a time.

[Notes](terms.md#iterative)

#### Counter

A system-defined numeric track in `CraftingSystem.iterative.counters[]` that Crafting Actions change and iterative rules read.
The manager mints its id once, at creation.
It is distinct from a Tool's usage counter (`flags.fabricate.toolUsage`), which counts uses toward breakage.

[Notes](terms.md#counter)

#### Counter Instance

A recipe's configuration of one Counter in `Recipe.iterative.counters[]`, keyed by `counterId`, giving its start, optional bounds and target, and whether the player sees it.
Removing one also drops its id from every step's hide and lock lists.

[Notes](terms.md#counter-instance)

#### Crafting Action

A system-owned reusable choice in `CraftingSystem.iterative.actions[]` a player applies to an iterative step, with its availability rules, counter costs, materials, optional check and counter effects.
Its availability (the `availability` Counter Rules) is distinct from the **Cheap Availability Projection** of crafting browse.
Its categories group, and an Action Adjustment's category `from` matches them, ignoring case and surrounding space, while stored spellings are kept and Recipe and Component categories stay case-preserving.

[Notes](terms.md#crafting-action)

#### Landing Outcome

The success Outcome Tier a rolling Crafting Action lands on while the iterative check is off, `iterative.check.landingOutcomeId`, else the least demanding success outcome.

[Notes](terms.md#landing-outcome)

#### Action Difficulty

What a rolling Crafting Action's check is measured against: the recipe's override, the action's tier or custom value, the recipe's Check tier, else the check's default.

[Notes](terms.md#action-difficulty)

#### Action Material

One entry of a Crafting Action's `materials`: Items or currency each Iterative Attempt of the action uses up through any one of its options.
It is an attempt cost, never refunded, unlike an ingredient, which a step consumes once at its start.

[Notes](terms.md#action-material)

#### Action Adjustment

A system-defined rule in `CraftingSystem.iterative.actionAdjustments[]` that adds to, takes from or multiplies the cost, increase or reduction of the Crafting Actions it matches, while its While rules hold at the start of the Iterative Attempt.
GM copy calls it an "Adjustment".
Distinct from a **Check Modifier**, a **Difficulty Adjustment** and a Session Supply adjustment.

[Notes](terms.md#action-adjustment)

#### Iterative Step State

The working state of one started iterative step, `run.steps[i].iterative`: its counter values, attempt and session counts, start values, bounded attempt log, step end and the Circumstance its next Crafting Session is worked in.

[Notes](terms.md#iterative-step-state)

#### Iterative Attempt

One Crafting Action applied to one Iterative Step State through the `takeAction` command, counted by `attemptCount` and recorded as an Attempt Entry.
It is always written in full, because a bare "attempt" already names gathering and alchemy attempts.

[Notes](terms.md#iterative-attempt)

#### Step Terms

The per-step view of a recipe's terms, `buildStepTerms`, that an Iterative Attempt and its readiness read.
It names `CraftingSystem.iterative` and the recipe's Counter Instances for one step, from live or terms-snapshot data alike.

[Notes](terms.md#step-terms)

#### Attempt Entry

The ids-and-numbers record of one Iterative Attempt in its step's log: attempt and session numbers, action, Attempt id, check summary, effect dice totals, counter deltas, the material options it used up and its Circumstance record.

[Notes](terms.md#attempt-entry)

#### Attempt Log

The step's persisted, bounded `log` of Attempt Entries plus its `compacted` fold of the older ones.
Its player view is the attempt table, headed "Actions taken".

[Notes](terms.md#attempt-log)

#### Crafting Session

An Iterative Attempt whose Crafting Action has `usesSession` set, the default, numbered by `sessionCount`.
It is distinct from a client session, and an Iterative Attempt that is not a Crafting Session is a free action.

[Notes](terms.md#crafting-session)

#### Circumstance

The state one Crafting Session is worked in, chosen between sessions by the system's circumstance roll or a follower; it can add a check bonus and gate actions.

[Notes](terms.md#circumstance)

#### Every-session Effect

A system-defined counter change applied after each Crafting Session that does not end the step.

[Notes](terms.md#every-session-effect)

#### Session Supply

The Crafting Sessions a character may still spend in one crafting system, stored on the actor and replenished by game time, by GM adjustments to a character's supply, or both, as the system's live policy sets.

[Notes](terms.md#session-supply)

#### Post-goal Rest

A step's game-time wait between meeting its success goal and the award of its result group; its Tools are used at the goal, and sessions cannot shorten it.

[Notes](terms.md#post-goal-rest)

#### Workpiece

The UI word for an active iterative Crafting Run, with no record or persisted name of its own.
It is distinct from the alchemy **Workbench**.

[Notes](terms.md#workpiece)

#### Workpiece Status

A system-defined condition a workpiece holds for some Crafting Sessions or until removed; action effects apply and remove it.

[Notes](terms.md#workpiece-status)

#### Start Rule

A component's rule in `CraftingSystem.iterative.componentRules`, or a recipe ingredient option's override in `startingCounterRules`, that adds or subtracts an amount on one Counter when a step start consumes the component, once or per unit with an optional cap.
A step's contributions come only from the components that step's start consumes.
Earlier steps' contributions persist only through the carried counter values and are never re-applied.

[Notes](terms.md#start-rule)

#### Counter Rule

A rule that tests a Counter's value, the session count or the previous Crafting Action, or, as a list rule, the Workpiece Statuses or the Circumstance.
A rule that does not parse holds nothing and blocks.

[Notes](terms.md#counter-rule)

#### Produced When

The `ResultGroup.producedWhen` routing lines that select which result groups an iterative step produces when it ends in success or failure.
Its lines are OR'd, each line's Counter Rules are AND'd, and a line with no rules always matches.
A line's rules may read any of the five Counter Rule sources: a Counter, the session count, the previous Crafting Action, the Workpiece Statuses or the Circumstance.

[Notes](terms.md#produced-when)

#### Route (Iterative)

The n-th well-formed Produced-when line of a step, counted top to bottom across its result sets; the recipe Validation tab names each set's sources as "step n route m", or "route m" without explicit steps.
It is not an Ingredient route.

[Notes](terms.md#route-iterative)

#### Result Macro

A component Result's `propertyMacroUuid`, a script Macro that rewrites the item the result makes, run only while `features.propertyMacros` is on.
In an iterative award it and each essence property macro receive the **Iterative Macro Facts**.
The Result macros zone is a **Macro Zone**, and the Preview line shows the linked Macro's current name too.

[Notes](terms.md#result-macro)

#### Iterative Macro Facts

`context.iterative`, a per-call copy of an awarded iterative step's final counter values, how it ended (`terminal`) and its terminal attempt's logged check.

[Notes](terms.md#iterative-macro-facts)

#### Live-Recipe Macro Bound

A macro uuid read from a run record runs only when live world data links it: a Result Macro when the live recipe links that uuid, a check macro when the live system's check does.

[Notes](terms.md#live-recipe-macro-bound)
