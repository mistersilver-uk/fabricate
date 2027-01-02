# UI Journal App

## Purpose

Define the player Journal, the unified Fabricate window's home for monitoring crafting, gathering and salvage runs.
Sibling UI surfaces and the cross-cutting UI rules are indexed by the Surface Map in `ui-integration/spec.md`.

## Journal App (Player)

The **Journal** is the unified player-facing home for monitoring runs.
It is a tab in the unified Fabricate window (`Crafting`, `Alchemy`, `Gathering`, `Journal`, `Inventory`), rendered beneath the shared Actor selection top bar, and reads the selected player-character's existing crafting, gathering, and salvage runs through one UI-safe projection (the `RunModel` / `StepModel` shapes defined in `data-models/spec.md` _Run Journal Projection_).

Scope:

- The Journal does NOT consume the `narrative` invalidation domain: stage purpose comes from permitted presentation captured when armed, never a live description lookup.
  An edit that changes only prose therefore MUST NOT rebuild it — see `ui-crafting-app/spec.md` _Shared-store refresh routing_ and `data-models/spec.md` § Invalidation Domains.
- The Journal monitors active and historical runs, advances crafting runs, and collects eligible versioned gathering runs.
- It never CREATES runs; run creation stays in the Crafting, Alchemy, and Gathering flows.
- It is the unified player home for the per-activity run views described in `ui-crafting-app/spec.md` and `ui-gathering-app/spec.md` — the Crafting tab _Run Summary_, the Alchemy tab _Active Runs and History_, and the Gathering App _Active Runs_ / _History_.
  Those per-activity sections remain authoritative for their own tab, and the Journal cross-references rather than replaces them.

### Navigation and Active-Run Count Badge

- The `Journal` nav tab uses the `fa-book-open` icon and the `FABRICATE.App.Nav.Journal` label.
- The nav entry carries a live **active-run count badge** showing the number of active (non-terminal) runs for the selected actor (`JournalListing.counts.active`).
- The badge is hidden when the count is zero.
- The badge stays fresh even while the Journal tab is closed: the shell re-fetches the listing on world-time advance and scene change, so another open tab still shows an accurate count.
- The badge count and the Journal listing MUST reflect the currently-persisted runs for the selected actor regardless of which client created or advanced them.
  A run started or advanced by another user — including via the primary-GM world-time timed resume — MUST become visible to a GM viewing that actor after the actor document syncs, without a full app reload.
  Per-client run-manager caches MUST NOT serve stale runs: they are invalidated when the selected actor's run-container flags change on any client, so this cross-client freshness holds and the "badge stays fresh on world-time advance" guarantee above continues to hold across clients.

### Run Monitoring

- The view resolves the selected actor through the shared Actor selection top bar and shows a no-actor empty state when none is selected.
- Active runs and history are shown across all four run types (crafting, alchemy, gathering, salvage) in one unified surface.
Active rows retain title, run type, status pill, crafting progress and a time-remaining/countdown where a `timeGate` exists.
The crafting progress reading MUST NOT be conditioned on that gate: a run whose current stage has not begun holds no gate, and its rail reads completed stages over total with the current stage at zero, because between the stages of a multi-step run the rail is the only thing on the row that says how far through the run is.
A countdown MUST NOT be shown for a stage with no deadline, because the matured-wait wording would then describe a clock that has not started.
A run with fewer than two stages renders no rail: gathering and salvage project no steps at all, and a lone track on a single-stage craft asserts a 0% where progress has no meaning.
The rail's accessible value MUST state what its tracks DRAW — completed stages over total where it is the stage rail, the clock fraction where a gate runs — never a clock fraction of zero beside filled tracks.
A terminal run whose step index was cleared on archive opens on, and its progress rail marks as current, the last step whose status is succeeded, failed or done, or its last step when none executed.
The rail keeps completed steps filled, shows the ended step's own progress (empty when it failed) and leaves later steps empty.
The marked step of an archived failed run has the state failed.
The step line names the step the run ended on, and is omitted when only one step was attempted.
An iterative workpiece's rail reads its per-step progress, the focus step filled toward the goal it works toward whether or not a gate runs; its step line counts completed sessions, and it reads `Ready` while an action can be taken.
- Active status pills reflect the projection's `derivedStatus`, with pause taking precedence over time-gate readiness (see `data-models/spec.md`).
The player-facing badge vocabulary is `Ready`, `In progress` and `Paused`: `waiting` and `inProgress` present as ONE badge, `In progress`, with one word, one tone and one glyph, because an unpaused active craft is in progress whether it is counting world time down or sitting between stages.
`derivedStatus` keeps both values, because the projection still distinguishes where the clock is; what merges is what the player is shown.
The distinction a player can act on is carried BESIDE the badge by the attention vocabulary and BENEATH it by the progress rail, never by the badge itself.
Finished rows MUST show the outcome as a visible word on a `Chip` at the right of the row, in place of an aggregate result quantity or a below-title status chip: a succeeded run's one word for its kind, and "Failed", "Cancelled", "Outcome unknown", the recovery title or "In progress" for the others.
A succeeded run's chip reads "Made" for crafting, "Gathered" for gathering and "Recovered" for salvage.
An iterative record's row adds its session count after its finish time.
Succeeded, failed and cancelled remain distinct; absent or unrecognized terminal status shows localized Outcome unknown, and settlement or recovery evidence takes precedence over a terminal success face.
- The layout has a browse zone and a selected-detail zone.
Active and Finished lists scroll independently, with their sort controls and pagers outside the scrolling bodies; the detail scrolls independently.
At content widths at or below 960px, stack Active, Finished and detail while preserving access to every control.
The stacked layout MUST remain usable at the real 1024px minimum application-window width; the container breakpoint describes inner content rather than the outer window.
- One shared search covers all four kinds, and the kind filter is the design system's multi-select picker directly beneath it at the search field's width, not a row of toggles.
Its trigger leads with a layers glyph, summarises the shown kinds in label order — "All run types" when every kind is shown and "No run types" when none is — and is named by the filter's label plus that summary.
Its panel lists Crafting, Gathering, Salvage and Alchemy in that order, each option drawing a check box, the kind's glyph, its name and the count of that kind's runs across both lists before any filter, and it renders no query field, because four options need no search.
Each choice applies as it is made, the panel stays open across choices, and its footer action "Show all run types" switches every hidden kind back on and closes the panel, returning focus to the trigger.
The lists show the union of the kinds switched on; every kind starts on, the choice is not persisted, and any combination is valid, so a filter switched down to no kind shows the filtered empty state rather than an error.
Active status filters are mutually exclusive All, Ready, In progress and Paused, and MUST use the same words as the badges, so that no tab names a badge the player is never shown and no badge names a tab that does not exist.
The In progress tab selects BOTH merged statuses and counts them together; every active run MUST be reachable from exactly one tab, which a tab vocabulary omitting `inProgress` did not satisfy.
Status counts use the union of the active kinds before search, active-status filtering, paging or selection.
Toggling a kind returns both lists to their first page.
- Each list defaults to four rows per page and retains existing page-size and sorting choices.
Both pagers MUST use the shared compact single-row presentation with independently named region and navigation landmarks, accessible page-size choice and at least 24px interactive targets.
Each pager MUST be its list section's footer: its rule meets the browse column's edges, its content keeps the section's inline inset, and the next section's top rule, or the window's bottom edge for Finished, sits directly beneath it with no gap, at 1240×880 and the stacked 1024×880.
At the populated wide layout, all four default Active and all four default Finished entries MUST fit visibly in their panes without undersizing shared primitives, with no session-supply notice raised.
While the banked-limit session-supply notice is raised above the Active list, three whole Active rows MUST fit at 1240×880 and the fourth scrolls; no pane allocation grows for the notice.
Finished rows MUST be 44px border-box with a 24px-square dismiss control.
Both pane allocations and footer bounds MUST remain stable across full, short-last, empty and restored pages at 1240×880 and the supported 1024×880 stacked layout.
EmptyState MUST fill each allocated list body.
Side by side, the browse column MUST open `--fab-space-3` below its top edge; stacked, its controls MUST keep the same `--fab-space-3` margin.
Filtering and removal clamp its page independently.
Selection is keyed by actor UUID, run type and run ID and remains selected when its row leaves the visible page or filter; fallback occurs only after actual removal or dismissal.
- Selected detail MUST use the active-current, active-browsed, ordinary-history or recovery composition below rather than a universal section order.
Readable permitted identity, known mode and terminal status/closed timestamp remain in the header; internal identifiers MUST NOT become an expanded Run record section.
A dot separates each two of those header facts, so a mode such as "No roll" never reads as part of the system's name.
Compact This run retains Started, Closed when known, and known nonzero pause duration.
One untitled neutral bottom callout provides guidance appropriate to that composition.
Finished is the Journal's sole history browser, including full pagination; there is no duplicate Recent Results column or separate View full history control.
- Current-stage choices and shared essence allocation remain editable only when the run permits them.
Browsing past or future stages never changes the executable stage and exposes no editable controls.
Historical authored requirements, actual spending, actual rolls and actual awards remain distinct evidence.
Journal result items MUST use the dense ListRow image/name/quantity form for current previews, browsed past and future stages, historical receipts, outcome tiers and rarity scales.
Only entitled projected names and images are displayed; unknown quantities remain Not recorded, and preview headings never imply inventory awards.
A choice group in a preview has no quantity of its own: an outcome tier or the gathering scale draws it as one row under the layer glyph with crafting's caption and its members' names, and a stage's direct output lists the caption over one row per member, named without amounts, as it lists a choice among its inputs, or that member alone when the group holds only one.
- Dismissal hides only a terminal record for the current user, persisted by actor UUID, run type and run ID.
It does not delete actor history, and another user retains independent visibility.
The same user's clients refresh on the first setting creation as well as later setting updates.
- Loading, error/retry, no-actor, empty and filtered-empty states remain explicit; an empty filter result does not erase selected detail.
Filtered-empty copy MUST say No matching active runs or No matching finished runs rather than claiming the actor has never had runs.
- All countdowns and timestamps are world-time based.
- **Single-step recipes suppress redundant step chrome.**
  A run whose projection reports `multiStep: false` (see `data-models/spec.md`) omits redundant stage navigation and Step X of Y labels.
  The current-stage requirements compose the shared slot and essence controls, with an accessible crafting-progress label where a progress bar is rendered.
  Single-step and multi-step active crafting guidance use their corresponding check or no-check explanation; terminal and recovery guidance take precedence over either active explanation.

#### Scenario: The browse controls open below the grid's top edge

- **WHEN** the Journal renders at a wide width and at a stacked width (at or below 960px)
- **THEN** the browse controls sit `--fab-space-3` below the top of the Journal grid

#### Active current and browsed stages

The current-stage order MUST be identity/actions and applicable notices, progress/navigation, stage purpose/name, Produces above Consumes, current TIME/CHECK summaries, This run, and guidance.
An ingredient-route comparison MUST use visible RadioCardGroup choices showing each route's output through dense ListRow and its shortage or unresolved-selection consequence, including alternatives not selected.
A route label MUST be human-readable: an unnamed authored set takes its ordinal position, never its raw id.
A choice group of two or more component, currency or All-of options draws as a Choose one band (`design-system` §Choose one band).
The unstarted, editable stage draws a Choose one band that writes the option override; a stage that is not editable draws it locked, a started stage shows its receipt in its place, and browsed stages draw it inert.
A band's currency part reads the actor's balance in its unit against the currency claimed above it, as the crafting window does, so both surfaces show the same count.
When no balance is readable, it counts the part as its whole need, and reads it used above when the purse cannot pay it beside the currency above it.
An override naming a removed option keeps the fallback frame chosen and short until it is replaced.
A supplied material MUST NOT be painted short solely because another requirement blocks the whole plan; execution and candidate feasibility still respect the canonical shared-stock ledger.
Known physical shortage MUST disable execution — including the begin control at an unstarted stage's own start boundary — while keeping permitted selection repair available.
Automatic blockers MUST spend nothing and retain the completion preference.
An unavailable authority reason MUST remain visibly adjacent to disabled controls, and the stage and guidance MUST NOT invite execution while that reason applies.
No check, Nothing to roll and It simply completes require affirmative disclosed no-check configuration; protected or indeterminate configuration MUST say unavailable without removing owner actions.
A check-driven primary action MUST say Roll check.
A stage that has not started MUST offer its own begin control instead of the resolve action, stating that beginning locks the choices, consumes the listed materials and starts the clock, and MUST NOT offer the roll at all.
Its TIME card MUST say that its clock has NOT STARTED rather than fall through to the None used when a wait has MATURED, because those are opposite facts and the control beside them offers to start the clock.
The begin control MUST stay visible and reasoned even while its route remains unchosen; it MUST render DISABLED with a distinct choice-vs-materials reason rather than vanish and hand back an enabled resolve action the command would refuse, and the same disabled-while-unchosen rule applies to the resolve action itself on an untimed stage, which has no separate start boundary to withhold the begin control instead.
A started stage's materials surface MUST read as already consumed and MUST NOT be editable.
It MUST render that stage's recorded start-time consumption receipt — the items actually consumed with their recorded quantities, and the recorded per-carrier essence contributions — on one footing, whether a fixed component, a tag match or an essence carrier supplied them.
It MUST NOT render the live held-against-needed requirement probe there, because the stage has already emptied the inventory that probe reads.
The receipt MUST NOT be synthesised from the authored requirement snapshot, and a quantity the record does not carry MUST read as not recorded rather than borrow the requirement's own number.
A route nobody has chosen yet MUST be asked for rather than reported as a selected material that is no longer available; the repair sentence belongs to a route that vanished.

Past/future browsing MUST retain progress/navigation but omit separate TIME/CHECK summaries and current countdowns.
The browsed stage MUST pair its own inert Consumed/Produced or Will consume/Will produce evidence, including route or outcome-ladder output within that pairing, followed by This run and looking-back/ahead guidance.
Future input previews MUST enumerate every entitled authored requirement kind, option and route without selecting, consuming or persisting intent.
A future input preview MUST present an All-of option as one row named by its parts joined through the shared label, with the layer glyph and no quantity of its own.
Future output copy MUST identify a future-stage preview rather than the current stage.
Past stages use recorded checks and routes; future choices open only when the stage becomes current.

An active iterative run uses the Workpiece composition instead (_Iterative workpieces_), with no TIME/CHECK pair, countdown or yield preview, and a step boundary's verdict beside its begin control states what starting the next step takes.

#### Waiting on the player rather than on the clock

An unstarted stage has no countdown, so its run status alone reads the same whether it needs a choice, needs stock or needs nothing.
A run whose current stage cannot proceed until the viewer chooses (`awaitingChoice`, see `data-models/spec.md`) MUST therefore be distinguishable at a glance on the Active list row, on the opened run's header, and in the run's single state notice.
So MUST a stage that is waiting only for the player to BEGIN it: it owes nothing and is refused by nothing, so under the merged badge it otherwise reads exactly like a run counting world time down, while the act it needs is an irreversible click.
That signal is reported from the projection's own begin predicate (`actions.atStageStart` with `actions.beginStep`), so it can never invite a click the command refuses, and it is ranked UNDER the blocked states, because a stage that cannot be begun must not advertise that it can be.
At an iterative step boundary that member reads "Step done" beside "In progress" instead, because the step has ended and the workpiece has not; it still reads so where the next step cannot be begun for a reason no acquisition member names.
That signal is carried BESIDE the run's status rather than in place of it, because what the clock is doing and what the player owes are two different facts.
Waiting on a choice MUST read as guidance and MUST NOT raise a refusal: an unbegun stage is ordinary play, exactly as `stageNotStarted` is.
Waiting on MATERIALS MUST read differently from waiting on a choice on every one of those surfaces, because one is fixed by choosing and the other by acquiring.

#### Finishing a stage as time passes

A crafting run that will finish its current stage as time passes MUST carry a bolt on its Active list row, before its status chip.
It will finish its current stage as time passes only when the world-time scan takes it once its gate passes, and that stage carries no automatic blocker.
The scan takes a run on the current lifecycle contract whose completion preference is `worldTime`, that is not paused, that is waiting on its stage's time gate, whose execution and award-choice journals, if any, are committed, and that owes no award pick with a claimable alternative.
The automatic blocker is any input in the selected ingredient set (an ingredient group, a set-level essence requirement, or a Tool on a named set in a routed-by-ingredients system), a stage or recipe Tool, or a player check in the recipe's system.
The projection MUST answer both from the predicates the engine itself uses, the scan's due rule (`worldTimeDueStep`) without its clock and the automatic-execute refusal (`automaticStageBlocker`), so the bolt never promises what the engine would refuse.
The bolt speaks for the current stage only, because a later stage can still carry a blocker of its own.
Gathering runs are out of scope for the bolt in this slice and never carry it, although versioned gathering may also complete automatically.
The bolt is a glyph alone, so it MUST carry `role="img"` and one localized name, "Finishes this stage as time passes", as both its accessible name and its tooltip, and the row's own accessible name MUST include it.

#### Iterative workpieces

An iterative run (`resolution-modes/spec.md` _Iterative Mode_) is worked one Iterative Attempt at a time, so it MUST NOT offer execution, pause, resume or the completion preference.
It offers `takeAction` while the run is mutable, current and unpaused and its focus step has begun, has matured and is readable with no step end.
Every unbegun iterative step is at its own start, its begin control is offered where no stage blocker refuses it, and neither the start nor an attempt reads the viewer's entitlement.
A begun step reports no stage blocker, because its stage has already spent what it needed; the authority still refuses an attempt a lost Tool or a changed workpiece would break.
Each Crafting Action the focus step allows is a card judged by preflight against the drawn state, and the authority, not the card, decides the attempt.
The run reads "Ready" only while an attempt can be taken and a card is enabled, and its list step line counts the focus step's completed sessions.
The header names the run's system and resolution mode as one fact, "{system} · Iterative", before its focus step and session, and a redacted run, which names no system, shows neither.

##### Hidden counters

A viewer who is not a GM MUST see no hidden counter of the step a surface describes: a counter instance marked not visible and the step's own hidden counters are dropped from every card, chip, ledger, table row, rule, route, caption, notice and verdict, with their ids, labels and values.
An availability rule on a hidden counter reads "Its requirements aren’t met yet", a short cost on one reads "The workpiece can’t cover this yet" and never "No cost", and a hazard naming one is not listed.
The pane states how many counters are hidden.
A GM sees every counter, the hidden ones marked "Hidden from players", and no hidden count.
The run's persisted data is never filtered, and no copy promises secrecy.
A closed record takes its hidden counters from the live recipe, and one whose recipe no longer resolves shows a viewer who is not a GM no counters.

##### Iterative redaction

A redacted iterative run hides its recipe and step names, routes, goal and yields, and keeps its cards, counters, attempts and begin control under the snapshot's library labels.
Its steps and verdicts read "Step N", and every check it records reads "Rolled privately by the GM".

##### Taking an Iterative Attempt

Pressing an enabled card sends one `takeAction` command at the revision the card was drawn from, with a fresh attempt id from the host's id service (`foundry.utils.randomID`, never `crypto.randomUUID`, which needs a secure context).
A press holds the Journal's one busy key until the command's reply and the reload it causes have settled, so no other command runs while it saves.
An absent or unusable id service sends nothing and says so.
A press is never retried by a Retry control: a refusal and a stale reply state what happened in the pane's own notice, and only starting a step keeps the shipped command error.
A cancelled roll prompt changes nothing and says nothing.

A command that times out, or throws, has an unknown outcome and MUST NOT be stated as refused or as spending nothing.
The pane says the outcome is not yet known and keeps the press, and pressing the same card again at the same revision resends the same attempt id, which the authority answers from the run's log without paying twice.
A later load whose log holds the attempt shows its result, and a later load at a newer revision without it states that the workpiece changed elsewhere; a load that no longer lists the run drops the press.
Another card, or a changed revision, is a new press with a new id.

A stale refusal reloads the workpiece, names each action another window took after the state the press was drawn from, and marks those entries "(other window)" in Actions taken.
Actions taken marks an entry "(other window)" when its attempt number is past the one this window first saw for the step, not the one a press was drawn from, and its id is not one this window minted.
A committed press is worded from the reloaded session row, never from the reply, so a hidden counter never reaches the pane.
When the reloaded revision is still below the reply's, the cards stay disabled until one further reload, and are released even if the revision stays low or the run is no longer listed.
A press that ends a step keeps its verdict for the rest of the window, worded from the counters the viewer may see.

A refused press reads the reply's own message, else a sentence naming the counter, cost or availability rule it concerns when the viewer may see it, else the mapped sentence for its reason; each states that nothing was spent and the session was not counted, unless additional dice were bought.
A `prerequisite-unmet` refusal names the character and the Character Prerequisites the pressed card names ("{actor} doesn’t meet {names}.", or "Needs {names}." with no actor named), else reads its mapped sentence; it never names a raw prerequisite id.
A `recipe-prerequisite-unmet` start refusal reads its mapped sentence, which counts no session.
A check that cannot roll states that nothing happened and who to ask; an effect whose dice cannot roll states which.

While the check in the run's accepted terms is off, no card shows a Check tag, a landed session reads "No check" in its notice and in Actions taken, and the step's Check fact reads "No check".
An iterative step's future-step Check fact names the routed check by its Check Name, "Smithing check", falling back to the check's formula when it has none, and never a recipe-wide DC, because each action resolves its own difficulty.
Every one of these readings follows the run's accepted terms, never the live switch.

##### The Workpiece view

An active iterative run's detail MUST show, in order: its header, which adds the focus step ("Step N of M") and its next session ("Session N next") or its session count; one notice, or "Each session’s result shows here." while none applies; per-step progress, with the goal the focus step works toward while it is worked; the step browser, when there is more than one step; the viewed step's card; Actions taken; This run; and guidance.
The live step's card shows the counters the viewer may see, each against its scale with its route thresholds marked and one caption; the step's results in authored order, with the one the rules select now marked "Now" and none once the step ends; and one card per allowed Crafting Action.
The workpiece caption states what the step started with, how many counters are hidden, and whether the values are saved or saving.
A counter the step start's consumption moved reads "{counter} {value} ({parts})" in "Started with", each part "{component} {±delta}" named from the components the step consumed, and is its own node; a contribution to a counter hidden from the viewer is never shown.
The step-started notice keeps its detail and states "Step {index} starts with {counters}." with the same parts as its evidence, and the recipe Preview's "Started with" line draws the same sentence, joiner, signs and unknown-component name.
A past or future step's card is frozen: what it consumed and produced, or will consume and produce, the tools it used or needs, its time, check and rules, and how it ended or what it starts with.
A single step draws no browser and no number, and a redacted run draws no results, step name, sub-line or browser, names no material, and a card whose materials it cannot cover reads "{actor} doesn’t carry what this action uses up"; its progress still reads the goal's counter and threshold, which its counter card already shows.

A card commits on press, so no card is a primary and the pane offers neither a primary nor a pause while a step is worked; at a step's successful end with a later step, "Start step N" is its only primary.
While that step waits to start, the Workpiece view draws the inputs it takes above the progress, under the notice and beside "Start step N": the ordinary stage's requirement rail, headed with the step's number and name and "What starting this step takes".
It shows each requirement with what the character holds, marks one the character cannot meet as short, offers each ingredient route with its shortfall, and lets the player pick which stock a requirement with several options takes, through the same selection command an ordinary stage uses; "Start step N" begins with the choice shown.
The step's required tools sit above the rail, each with a chip stating whether the character holds it ("Available", "Needs repair" or "Unavailable"), and an any-one-of tool lists each alternative as "Have" or "Missing"; the ordinary stage card's required tools carry the same chips.
It is drawn only while the step awaits its start and takes something, whether materials or tools, and never for a redacted run.
A step that cannot start because a starting amount its components add fails to evaluate (for example a formula that cannot be worked out) is refused with a message about the step's starting amount, never about an action.
The run's control line is the library's `RunActionBar`: cancel opens it and "Start step N", its one irreversible decision, takes its far end.
A card names its action, whether it rolls the check, what it does and each cost and hazard it applies whatever its check gives and each material it uses up, else "No cost" with no material unless its setup needs the GM, and states the first of these that applies, in the authority's preflight order: it is saving; the step has ended or is resting; its time has not passed ("Waiting until" the world time); its setup needs the GM; the Character Prerequisites the character fails ("Needs {names}", muted, from the run's terms, or "Its requirements aren’t met yet" when one is not in them), and such a card cannot be taken; its unmet availability rules; a cost the workpiece cannot pay; a material the run's sources cannot cover ("Needs {alternatives}; {actor} carries {holdings}"); a hazard that already holds; whether it rolls the check.
A rolling card reads "Rolls the {name}" with the live system's Check Name, and "Rolls the crafting check" while the check has none.
A material with one option is a chip naming it with what the run's sources hold over what is needed, such as "Charcoal 3/1", the same reading a choice's options carry, or the amount of currency.
A material with several options is a drop-down select, the app's one select, named for its action and filling the card's width, whose list offers each option as its name and a chip reading what is held over what is needed, such as "3/2".
Its list always opens so the options can be browsed, even when only one option, or none, can be picked, listing each option the sources cannot cover as refused with its reason.
An option the sources cannot cover, counting what the action's other materials' choices take, cannot be chosen.
The choice starts at the first option the sources cover, keeps the player's pick while it stays covered, is not persisted, and refuses every option while any attempt saves, though not while its card cannot be taken, so a held option stays selectable on a card the step has ended.
Pressing the card sends the choice shown.
A cost whose formula cannot be read is a setup fault found while pricing, so it is named only once its Character Prerequisites and availability rules are met.
While an Iterative Attempt saves, the pressed card is busy, every other card and the cancel control are disabled, and the pane states which session is saving; once it settles, focus returns to the pressed card while it is enabled, else to the begin control, else to the first enabled card, and a step's start settles the same way.
A committed attempt's notice carries what it checked, paid and changed, and what it used up when it used any, each as a chip, and a step's verdict carries what it gives.
A paid or changed chip an Action Adjustment moved names its Action Adjustments, "{delta} ({adjustments})", from the run's terms; one on a counter hidden from the viewer is never drawn, and the recipe Preview's ledger reads the same.
Actions taken lists the focus step's Iterative Attempts newest first, five a page with the pager shown past five, marks another window's entries "(other window)", returns to the first page on a new session or a change of run or step, and states how many earlier attempts are not listed.
While a step is worked, rests, or has ended and the run is still active, in a system with statuses, the Workpiece shows each active status, with its stacks and the sessions it has left, or "None active".
Its statuses follow the counters and precede the actions, in library order, each with its description as its tooltip and in its accessible name; a system without statuses draws no statuses row, and neither does a closed record.
A session's result names the every-session changes per counter on a THEN line, says which statuses it applied, removed or ended, and the Actions taken table appends "· then …" to Changed; none is drawn when no visible counter changed.
A THEN line sums each counter's every-session changes into one chip, leaves out a counter hidden from the viewer, and draws "· then" after "Nothing" when nothing else changed.
While circumstances are on, the Workpiece view states this session's circumstance in a well named 'This session', with no tone: its name on a chip in its colour, drawn as authored.
The well then gives its description and what follows: "Then {circumstance}", "Then {circumstance} on {roll} {range}", or "Next is rolled" when none follows or the step does not allow the one that would.
It follows the statuses and precedes the actions; an ended step's well is titled 'The step has ended' with 'No more sessions are worked on this step.', and a resting step's '{rest} until {when}' with 'No sessions are worked while it rests.', then "{rest} is over" once the rest has passed, the rest name shown as authored.
Those titles are the well's title line, not a kicker or a chip, so the well draws no kicker and no chip in those states and the banner is still named 'This session'.
A run whose circumstances are off, or list none, draws no circumstance and the step card it drew before.
The check ledger states the circumstance bonus, the Actions taken table names each session's circumstance, and a session's notice names the next one.
The ledger reads "{outcome} · {raw} + {bonus} {circumstance} = {value}" under a summed check graded over its target, "{outcome} · {raw} − {bonus} {circumstance} = {value}" for a penalty, and "{outcome} · {value} · {circumstance} {±bonus}" under any other evaluation; a check rolled privately, a landed check or a bonus of 0 states none, and the Actions taken table's Check column keeps "{outcome} · {value}".
The Actions taken table reads "{action} · {circumstance}", and a closed record names it from the labels it archived.
An entry another window took reads "{action} · {circumstance} (other window)", and "{action} (other window)" when it has no circumstance.
After a Crafting Session that does not end the step, its notice ends "The next session is {circumstance}.", including when the circumstance stays; a free action and a step's last session name none.
An action needing a circumstance reads 'Needs a session that is {circumstances}', or 'Needs a session that isn’t {circumstances}', and a refusal of it says the same.
Cancelling states, by the refund setting and the step count, whether the current step's inputs are returned, and with refunds on that its progress is lost.
With refunds on, the cancel prompt of a step that used any material adds that materials already used up stay spent.

##### Session Supply and Post-goal Rest

The Journal tab's top bar shows, left of the world clock, one Crafting Sessions chip per enabled iterative-mode crafting system for the selected character, whether or not the character holds an active run of it, recomputed as world time passes with no actor write.
A system whose sessions are not limited has no supply to state, so it draws no chip and is not counted when naming systems; with no such system, or no selected character, only the world clock shows.
The chip is the WorldClockChip composition with the hourglass glyph, in the info tone, or the warning tone at zero sessions or under an unreadable policy.
It reads "{n} Crafting Sessions", "1 Crafting Session" for one, "{n}/{bankLimit} Crafting Sessions" when the policy accrues from game time up to a bank, and "Sessions can’t be counted" under an unreadable policy, and names the system only when two or more show.
Under game-time accrual short of a full bank it ends "Next in {span}": the time to the next session, in days past 23 hours of the day, else hours from an hour, minutes from a minute, or seconds, rounded to the nearest whole unit and at least one, a count that rounds to a whole larger unit reading in it.
Each chip's count is a polite status, and its "Next in" reading is not announced as world time passes.
The top bar's chips wrap rather than crowd the actor area in a narrow window.
A run whose supply is empty reads "No sessions"; a resting run reads its rest's name and when it is ready.
A card that would spend a session reads "No sessions left to spend" and cannot be taken while none are left, or "Sessions can’t be counted" while the policy is unreadable; a free action can.
A run whose only enabled cards would spend a session reads "In progress", not "Ready", while no sessions are left or the policy is unreadable, and returns to "Ready" as world time refills it; a takeable free action keeps it "Ready".
The actions caption counts the sessions left, and at none states in a non-blocking warning that none are left; a resting or ended step, which has no next session to spend, keeps the shipped caption.
A resting step's verdict says what it reached, what the rest is, when it is ready and what it will give; its cards read "{rest} until {when}", and it offers no cancel until the rest has passed.
A rest that has passed but is not yet settled reads "{rest} is over" and offers cancel again, so a player is never held by a settle that waits on the GM’s client.
A rest's name is shown exactly as authored.
Where no calendar can name the ready moment, the verdict gives only the time left, rounded as the chip's "Next in", and a run's row keeps its session count.

##### Iterative notice precedence

The run detail shows at most one state notice, ranked: recovery, unsupported version, any other blocker (active GM required included), the Iterative Attempt notice, then the shipped reward, choice and paused notices.
The Iterative Attempt notice is the first that applies of: saving, outcome unknown, stale, refused (a check that cannot roll and a missing id service included), a step boundary's or a resting step's verdict, a step started, the last result, and resume.
Resume says the workpiece was read fresh when the window opened, and is shown only until the next press or selection.
It is polite and never blocking, and it keeps one instance from saving through to the result.

#### Ordinary closed history

Ordinary history MUST NOT show active progress, StageNav, editable materials, primary/pause/cancel/preference controls, countdowns, the TIME/CHECK pair, expanded Run record, or a titled What to expect card, except an award pending composition's confirm.
Typed recorded evidence, never localized mode text or subsequently edited configuration, selects the history branch.
Checked successful single-stage history MUST show Final check once, recorded materials/choices, actual Crafted, This run and closed guidance.
A recorded All-of choice MUST read as one requirement named by its parts joined through the shared label, with no quantity of its own and no held-item pick.
Confirmed no-check history uses Resolution instead; missing check evidence is Not recorded, never proof of No check.
A failed checked single-stage verdict owns its actual roll without a duplicate summary; failed no-check history may retain Resolution after its verdict.
Salvage results use Recovered and gathering results use Brought back instead of Crafted.
Materials used, Crafted and Tools used MUST use the same dense ListRow anatomy in four equal grid columns at both supported widths, with long names ellipsized and their complete text accessible.
Tools used MUST appear once for the attempted stages, including matching transient history, and MUST group only recorded actor-qualified physical Item identity.
Each occurrence MUST retain its stage association, recorded quantity and affirmative broken, virtual, spared and immune evidence; repeated use MUST NOT be summed or described as consumed tools, and absent breakage evidence MUST NOT be called intact.
Virtual and ambiguous identities MUST remain separate occurrence cards, and omitted tool evidence MUST NOT assert that no tools were used.
A run closed by GM disposition uses its own closed guidance: a GM closed it without repeating, undoing or refunding anything, and anything marked uncertain stays uncertain.
It shows its receipts, uncertain ones as uncertain, who closed it as checked or abandoned, and any note, and never lists them under Crafted, Recovered or Brought back.

An iterative record keeps that composition and adds, after its receipts and before This run, its final counters as the viewer may see them (_Hidden counters_), the Actions taken table of the step it closed on, and inert per-step bars, a failed step's drawn full in danger and read as failed.
It shows no StageNav, action card or route strip, and draws no Actions taken table for a record with no attempts.
The verdict the Iterative Attempt that ended the run froze, with its rule text and what its set gives, shows on the entry that attempt left selected, and its yields own that entry's produced rows, so Crafted is not drawn a second time beneath it while Materials used stays; a later open has no frozen yields, reads the shipped success or failure text and keeps Crafted, because the archive is never rebuilt into rules.

Multiple attempted stages MUST appear together under How each stage went with per-stage checks and paired actual consumed/produced evidence, without duplicate run-level Crafted or Final check.
An attempt requires completed/failed status or actual check/effect evidence; a preinitialized next stage or started timestamp alone does not establish execution.
Cancellation MUST NOT use a failed verdict or mark unexecuted stages successful.
Before any attempt, cancellation shows timing and cancellation guidance only; after one completed stage it shows compact prior effects, and after multiple stages it shows their ordered recaps.
Earlier awards/spending and known legacy refunds remain visible without implying a rollback of versioned effects.

Direct gathering history, and Simple history that rolled nothing, MUST show Resolution/No roll and actual Brought back once.
A gathering run's mode label names its mode as the gathering mode cards do (d100 roll, Routed by check, Progressive), the retired `straight` as Direct, and a Simple run that rolled nothing as No roll.
A Simple run that rolled its check reads as a check, under crafting's `simple` label, Standard (DC) or Standard check, read from the run's start-snapshot check or its recorded grading rather than the live check, with its recorded check shown as a routed run's is.
A live Simple run that will roll previews its success set with no chance line or chance chip, as a Routed tier's rows do, because the check can still lose it.
D100 history MUST preserve its recorded rolls, effective high-roll thresholds and cleared/missed outcomes in one historical scale, without duplicate Final check or Received lists.
An explicit shared root roll MUST retain one cut; legacy row-only rolls MUST render per row without a global cut, and equal row values MUST NOT establish sharing.
Each field and row MUST retain its known evidence independently: raw roll, effective roll when different, threshold, outcome and attributable actual quantity, including zero.
Unknown outcomes MUST remain neutral rather than missed; missing quantities MUST NOT hide known quantities on neighboring rows.
Actual receipts not uniquely attributed to a selected row MUST appear once below the scale, excluding receipts already represented by row quantities.
Unknown per-row award attribution MUST NOT erase known check evidence: retain those outcomes with Not recorded amounts and show the unattributed actual award once with an explanation.
A failed d100 run awards no drop row, so the awards it records are its task's Failure set: they are listed once under "From the Failure set", never as unattributed awards.
A d100 run failed by its failure rule MUST say so in its failure detail: a natural 1 as "The d100 showed a natural 1, which fails the attempt.", and a threshold as "The d100 showed {face}, below {below}, which fails the attempt.", each from the recorded `failedBy`.
A run withheld from the viewer, an opaque blind run included, shows neither sentence, because its record keeps no `failedBy`.
A finished gathering record lists, in this order, what it brought back, its award steps where a Routed record's outcome card sits, what it spent, the items its start used up, the tools it used or broke, and the events that fired.
What it spent reads as net stamina and nodes, such as "2 stamina · 1 node", and names a node only when one stayed spent, so a node given back is left out.
A record written before runs kept the node their start took names no node.
A run Fabricate closed, for a missing reference or because it could not finish, reads what its start spent from its closing plan and what it used up from its economy evidence, under "Used up" rather than as spent when cancelled.
Its closing note says Fabricate closed it because its task, place, crafting system or character left it unable to finish, and that nothing was returned; it names no change, as an attempt can land on an outcome that was never set up.
A failed gathering record names its cause in one sentence: the check, the Routed outcome it landed on, a Progressive total that reached no award step, a broken tool, an event, or a trigger.
A failed gathering record whose cause is recorded closes with "Failed runs are kept so you can see what was attempted and when.", since its banner already says why.
No record names a trigger's condition or name, and a player's events carry no forced mark.
A Progressive record marks each award step Reached, Partial, Skipped or Not reached, in the order the run spent them, from the run's own award report and never from the live task.
A step the total covered but the award rule did not grant reads Skipped.
A record whose report predates its steps lists the step ids the report names, the player's order first and then the awarded, halted, met and skipped steps, named from its start snapshot where one is kept.
A failed check has no award report, so its record lists no steps, and its cause sentence says why.
Each step's name is read live by its component, as a crafting record's is, and a deleted component reads the Journal's unknown-material name rather than a blank.
When an event or a broken tool voided a Progressive award, the record keeps its Award steps heading and reads "No step was awarded." under it, and its banner says why.
A Routed record states the target its roll needed and its margin.
A broken tool's card wraps its name, so its name and "Broken" both read whole; every other item card keeps its one cut line.
A redacted, identity-hidden or blind-started record shows none of these facts to a player.
A GM sees them wherever the GM already sees the run's task.
An active d100 gathering preview MUST state each row's effective-roll threshold as the gathering engine states it, through the engine's own threshold function or the engine breakdown's `threshold`, and MUST NOT do arithmetic of its own on the row's chance.
Routed gathering success shows Final check, Brought back and How the check landed; routed failure shows its verdict and actual outcome log without repeating the log's roll in the verdict.
The full OutcomeLadder remains an active preview; its native selection bands and highest-matching/lowest-relative-fallback rule MUST be stated truthfully rather than adopting prototype low-roll semantics.
A roll-under ladder MUST rank its tiers through the check's own direction and state its bands with `≤` and `>` (or `<` and `≥` when strict), and its hint MUST state the roll-under selection rule: the tier with the lowest threshold the roll stays at or under (or under), else the tier with the highest threshold.
A character-value ladder MUST state each tier's adjustment labelled with its name — `Failed · −15`, or `Ruined · Otherwise` for a multiplied tier with none — and the rule that each tier adjusts the character's value before the roll, never a number derived from `dcOverride ?? dc ?? 15`; a fixed-range ladder keeps the roll-high rule.
Outside a roll-high check against a fixed DC a crafting step's check label never says DC: a fixed target reads `{formula} · Target {n} · {comparison}` (`1d20 · Target 12 · stay at or under`), and a character value or a fixed-range routed check names only its formula.
A step's recorded roll line then reads `{formula} = {total} · target {target} · margin {margin}` from the executed target and benefit-positive margin, and a record without either reads its formula and total alone, never `vs DC n`.
A counting check's ladder MUST be stated in net successes and ranked by net whatever the per-die direction, never by the summed comparison.
While cancelling is enabled a `Botch` row carrying the least demanding tier's outcome covers only the nets no tier meets: `<0`, or below that tier's threshold when it needs zero or fewer successes, whose own band then starts at its threshold, so no band repeats.
The row sits beside that tier wherever the ladder authors it, after it on a ladder whose first tier needs more successes than its last and before it otherwise.
With cancelling off the least demanding tier's band starts at 0, unless every net of 0 or more meets a higher tier, when it states its own threshold.
A band or fixed range whose ends include a negative number separates them with a spaced en dash (`−2 – −1`, `−2 – 1`), and keeps the tight dash otherwise.
A counting step's check label reads `{n} successes needed · d{die}s` (`1 success needed`), or `Successes counted on d{die}s` where no required count applies, never the retained formula or a DC.
Its recorded roll line reads `{net} successes, {required} needed` (`1 success, {required} needed`), a net below zero reads `Botch: {net} net successes` with no required count, `{net} net successes` when no required count applies, and a pool that rolled nothing reads the zero-pool sentence — never `vs DC n`.
A pass/fail record's `required` is its recorded total less its margin; a routed record's margin is taken from its matched tier, so its `required` is the check's own successes needed, as the step label states it, and never the total less that margin.
A routed record states that count only while it agrees with the current check, its total less its margin being that count plus its matched tier's current offset; a record that no longer agrees, a fixed range, or one whose tier is gone reads its net alone, so history is never restated by a later-edited configuration.
A secret check's rows stay withheld.

A matching just-resolved notice may temporarily own a single-record summary and receipts; reselecting clears it and restores ordinary history.
Its evidence band MUST be withheld entirely when it owns no rows — a multi-stage run's rows belong to its stage cards — rather than rendered empty, because an empty band still occupies its own line and unbalances the notice it sits in.
Stage recaps and d100 scales remain visible, and an unrelated notice MUST NOT suppress the selected account.
Successful positive awards use: "A closed run.
Its results are already in your inventory; the entry stays here as a record."
That closed copy is not used while a choice is pending; the guidance reads "A reward is waiting for your choice."
Failed final checks use: "This run failed its final check.
Failed runs are kept so you can see what was attempted and when."
Confirmed failed-no-output uses: "This run could not meet what it needed, so nothing was produced.
Failed runs are kept so you can see what was attempted and when."
Confirmed empty and zero-only successful receipts MUST state no items were awarded, while unknown quantities remain missing evidence; a zero row stays visible and never proves a positive award.
Cancellation guidance names recorded position or cancellation before resolution, forfeited time, no resume, retained prior spending and dismissal.
Truthful variants cover actual failure awards, legacy refunds, redaction and missing evidence.

#### Recovery precedence

Recovery takes precedence over ordinary closed success or failure, and retains confirmed, uncertain and unstarted distinctions without claiming every planned result reached inventory.
Versioned gathering awards MUST come from an applied createGatheredResults receipt rather than the terminal record's pre-effect plan.
An uncertain effect MUST NOT replay or trigger automatic rollback; guidance directs manual reconciliation under the authority contract.
For a live legacy run with native uncertainty, the active GM is offered Record outcome… beneath the recovery receipts.
It records `reconciled` or `abandoned` after a DialogV2 choice defaulting to cancel, and closes the run by Native Reconciliation.
Players and other GMs see no control, and the Notice's action slot keeps the retained-claim release.
The note Native Reconciliation accepts through the API is stored on the actor and readable by every user permitted on it; it is not a GM-private field.

#### A pending award choice is settled in the Journal

A run holding an unsettled award choice (`data-models/spec.md` _CraftingRunStepState_, or a finished gathering run's own record) uses an award pending composition, ranked below Recovery precedence and above ordinary history: the requirement chooser's award face, one owed choice per slot, above the run's history.
Until the choice is settled the run is counted by the badge and listed under Active with the `reward` attention, "Choose your reward", whatever its status.
The face's confirm is the one primary allowed on that run, and the run is not dismissible.
A later stage cannot begin until the choice is settled, and the pick is one `chooseAward` command, settled once.
The owner of the crafting actor or a GM may settle it, and anyone else sees read-only tiles with no confirm.
A gathering run that owes a choice shows the same face, its own record being its one stage, and is settled through gathering's own settle.
An opaque blind run's owed choice sits on the owner's own run with its options named there, while the rest of that run stays as hidden as before.
Once settled, a gathering run's record lists what the pick created and credited beside what the attempt awarded, except an opaque run, whose record states no award.
An All-of Alternative is one tile under the All-of glyph, named by its rows' joined names, its pip the number of rewards it awards.
Its title and accessible name join each row's name with its amount, and once claimed the notice lists each row with its amount.
An unclaimable All-of Alternative's tile is disabled, and its reading names the row that blocks it.
A tile for a veiled result is offered by its own stand-in, so the player may choose blind, as the GM authored it, and once claimed the notice names the item the pick awarded.
A viewer not entitled to the run's evidence sees no tiles, and the notice tells them the GM can choose the reward; the notice and attention ask only a viewer who can pick to choose.
One settle runs at a time: while one is in flight another is refused and changes nothing.
A settle interrupted before it applied anything is discarded when the GM reconciles it or Fabricate reloads, so the choice can be made again; one interrupted after it applied anything reads as recovery, which the run may then be dismissed from.

##### Scenario: No GM is connected

- **WHEN** a player opens a run owing a choice while no GM is connected
- **THEN** the face states `active-gm-missing` through the reason map
- **AND** the choice stays pending

### Run-Type-Aware Actions Panel

Versioned crafting and gathering actions use the shared RunActionBar and the projection's authoritative action availability.
It exposes pause/resume, manual execution, cancellation and an eligible completion preference with visible disabled reasons and busy state.
Arming cancellation replaces the sibling actions with confirm/keep controls in the bar.
In the opened run's header the bar's plain control line sits on the card's right content edge after the identity block.
The completion switch is visible on an actively counting-down stage without a player check even when unresolved materials block automatic execution.
A gathering run has a player check exactly when the engine prompts for one on resolve: a routed or progressive task, a Simple task whose start stamped its check on, or a d100 run started without a time gate; a timed d100 run needs none and offers the switch, and a task the viewer cannot see counts as prompting.
Its displayed choices are Ask me (`manual`) and Complete (`worldTime`); the run-level preference survives automatic blockers and never grants permission to spend editable materials automatically.
The clock remains read-only; pausing a run never changes world time.
A live, visible (non-blind, non-withheld) gathering run whose task needs a Tool that is neither held by the actor nor supplied by the viewer's Active Canvas Tool projects `actions.execute` false with `actions.disabledReason` `toolRequired`, and its row and detail show **Needs tools**, because the gathering `execute` command refuses on the same presence match (`matchGatheringTools`) under the command's own station.
Tool prerequisite and requirement gates stay with the command, and a blind, withheld or finished gathering row reports no Tool need.

### Authority Reasons and Recovery

The authority ledger is provisioned automatically (`data-models/spec.md` _Authority Ledger and Recovery Boundary_), so no surface exposes a manual setup action and no player is ever asked to arrange one.
Every authority refusal MUST instead be reported as a readable localized reason drawn from one shared vocabulary, so a refusal never surfaces as `undefined`, as a raw reason code, or as silence.
A refusal reports the result's own message when it has one, then its localized reason, then the caller's generic failure text.
An unmapped reason MUST fall through to that generic rather than render its own slug.
A refusal naming the world's execution claim, `recovery-required`, MUST speak of a Journal operation and never of a run, because a refused start creates no run and a claim can belong to none.
It reads "An interrupted Journal operation left the execution claim in place.
A GM must release it before Fabricate can do this."
The run-level `recoveryRequired` blocker, which is about that run's own uncertain effect, keeps its run wording.
The retained-claim prompt is worded for the claim and not for a run.
Every surface that can mint a refusal reason keeps that vocabulary as its single home, including the module edges that report an absent command service, so the drift guard that re-derives the vocabulary can see every code a player may read.
Native Reconciliation's `run-not-uncertain`, a run with no uncertain effect to close, joins that vocabulary.
An AVAILABILITY answer MUST fail CLOSED on a code it cannot word: `available: false` means the operation will be refused whatever the code says, so an unmappable reason renders the generic sentence and never restores an available presentation.
Every reason a `takeAction` can return is mapped to a localized sentence.
Every reason an Iterative Attempt or an iterative start adds states that nothing was spent, except `check-mismatch`, which states that the workpiece is unchanged.
`version-unsupported` shares the existing unsupported-lifecycle sentence, and `roll-unavailable` keeps its shared sentence.
`prerequisite-unmet` is mapped with no placeholder and names no prerequisite: its sentence says the character doesn’t meet the action’s prerequisites, that nothing was spent and that the session wasn’t counted.
The Session Supply refusals `session-supply-empty` and `session-supply-unavailable` are mapped as Iterative Attempt refusals, and the GM adjustment refusals `session-grants-off`, `session-grant-invalid` and `gm-required` are mapped with GM-facing sentences.
The Post-goal Rest settlement refusals `rest-not-due` and `rest-not-pending` are mapped, and the recovery panel names a `hold-rest` effect (`holdIterativeRest`) rather than `other`.
A Session Supply write refreshes the Journal as a run-flag write does, even when it writes no run.
A refused `takeAction` reply carries no `check` and no `rollHandoff`, so the player posts no roll for it, and it carries the resolver's `detail` verbatim, ids and numbers only.
A secret check's GM-only roll, posted when the authority evaluates it, stands as the record of a roll that changed nothing.
A replayed Iterative Attempt answers `iterative.replayed: true` with its recorded entry and changes nothing.

#### A failed check is an outcome, not a refusal

A `success: false` result is one of two different things, and no player surface may conflate them.
A REFUSAL is the authority declining to act: no check ran, nothing was spent, and it takes the refusal chain above.
A resolved FAILURE is the stage having run to a failed check, which is the system working as designed.
The two are told apart by the `disposition` the stage's own outcome mints — `failed` or `produced-on-failure` — because only a stage that ran can carry one; a run's `status` MUST NOT be used, since a refusal about an already-failed run carries the same word.

A resolved failure MUST be reported in its own words, which state that the check failed and assert NOTHING about what the attempt consumed.
The generic craft-failure text promises that nothing was consumed, and that promise is false whenever the recipe's `consumeIngredientsOnFail` or `breakToolsOnFail` policy spent something; the chat card is the surface that itemises it.
It MUST NOT be recorded as a command error on the Journal run, whose own history already records the outcome.
A committed Iterative Attempt answers `success: true` whether its check failed or its step ended, and its outcome is `iterative.attempt` and `iterative.stepEnd`, with `iterative.attempt.check` hidden as `null` on a secret check, in its reply and in a replay to a sender who cannot see the recipe.
For `takeAction`, `success: false` is a refusal, except an answer carrying `recoveryRequired: true`, whose confirmed consumption or spend stands; neither carries a `disposition` or posts a roll.
The Alchemy workbench banner MUST give it a distinct non-success state rather than the no-reaction fizzle, because the bench did react.

The player Crafting tab MUST refresh its listing after a resolved failure and record the outcome for the run summary, exactly as it does after a success.
A failed check can move the actor's inventory and the recipe's craftability, so returning early left both stale on screen and dropped the only record the run summary renders.

Any surface that offers to start or change a versioned run MUST NOT present it as available while the authority is unavailable.
In particular the player Crafting detail header MUST NOT read Ready to craft when the authority refuses; it shows the authority's reason in the recipe's own blocking callout and withholds the status chip.
The recipe's OWN blocking reason leads that callout and the authority's follows it, because the recipe's is the cause the player can act on while a transient authority state usually is not.
The authority's line MUST also state its consequence for the primary craft action, which stays enabled on an otherwise craftable recipe: availability is a cache, and a stale refusal that disabled the only call to action would leave the player no way to clear it.

Recovery details MUST distinguish confirmed receipts, an uncertain applying effect and unstarted effects without treating planned amounts as received awards.
They MUST explain that a retained claim can block other runs until the active GM manually records a disposition through `reconcileJournalRunAuthority({ claimId, disposition })` or, for a companion operation's claim, until companion-api § Companion Operation Recovery releases it.
Automatic provisioning MUST NOT clear a retained claim; reconciliation remains manual, except that a recovery pass releases a companion operation's claim (companion-api § Companion Operation Recovery), and follows the separate non-replayable recovery contract in `data-models/spec.md`.

### Legacy Run Actions

Legacy actions retain the projection's `manualAdvance` contract:

- **Crafting (`manualAdvance: true`)** shows a primary advance button.
  It uses the shared check-aware primary copy: Roll check for a disclosed check, Brew for alchemy, otherwise Complete stage or Complete on the final stage.
  The left run card's matured countdown reads Ready to finish on the final stage rather than Ready to continue.
  It is DISABLED until the active step's time gate has matured — readiness is derived from `timeGate.availableAt <= worldTime` (race-free), NOT from the run's persisted status — and while an advance is in flight.
  Triggering invokes the crafting advance contract in `recipes-and-steps/spec.md` (_Run Progression — Player-Initiated Advance_); the final-step variant is copy-only and re-enters the same advance flow.
- **Legacy gathering / salvage (`manualAdvance: false`)** show an explanatory "resolves automatically when world time advances" line plus the time-remaining box, and offer no trigger button, because those matured runs auto-resolve on world time.
- **Legacy crafting cancel** is executed by the active-GM command authority.
  Its control stays offered as before.
  A refusal (no active GM, a held claim, a timeout, a stale or already-gone run) MUST be reported as one warning notification drawn from the shared refusal chain (_Authority Reasons and Recovery_): the engine's refusal sentence, else the localized reason, never silently and never as a raw code.
  It is not recorded as a persistent command error and offers no Retry; the player cancels again to retry.
  While the request is in flight the run's controls show the busy state.
  Confirming a cancel disarms the confirmation immediately whatever the outcome, and the Journal re-reads after a settled reply.
  A timeout leaves the outcome unknown, and a correlated reply arriving later inside the late-reply window is reported once more, as the late-success notification or the shared refusal sentence.
  A success keeps the existing Cancelled, Cancelled and refunded, or Cancelled, partial refund notification.

### World-Time Disclosure

The player Journal header MUST paint one shared surface behind the actor area and world clock, without a second translucent fill under the actor area.
The clock MUST retain the WorldClockChip info treatment and canonical geometry.
Every gathering identity without an entitled task image MUST use `icons/containers/bags/pouch-leather-brown-green.webp`; disclosed task imagery and explicit GM secret previews MUST retain their entitled image when present.

The Journal shows a read-only WorldClockChip labelled "World clock", whose value reads "Day {day} · {time}", the campaign day from the active calendar's components (its 1-based day, counted across years when the calendar gives its year and days per year) and the time as that calendar's 24-hour HH:MM, and shows no chip when no calendar can name the day.
The shared clock identifies the time domain; all detail countdowns and compact This run timestamps MUST use that same world-time domain.

### Crafting / Alchemy Viewer Redaction

Runs of recipes the viewer cannot see are redacted, mirroring the gathering blind-run redaction (`ui-gathering-app/spec.md` _Rich Gathering Disclosure_):

- A crafting or alchemy run whose recipe is undiscovered or knowledge-gated for the viewer, or whose recipe no longer resolves, is shown with a generic localized title (`FABRICATE.App.Journal.Redacted.Title`), a default image, and no recipe id, steps, results, or failure detail.
- GM viewers and globally-visible recipes are never redacted.
- The redaction is enforced in the projection (`data-models/spec.md` _Run Journal Projection_), so no hidden crafting/alchemy recipe identity reaches a non-GM viewer through the Journal.
- **Redaction hides IDENTITY ONLY and is never an authorization gate**.
A redacted crafting run retains its manual-advance compatibility signal and the owner actions its lifecycle permits, subject to the same authority, pause, execution/recovery and unsupported-version refusals as a visible run.
Legacy crafting requires manual advancement: its world-time processing only flips a matured `waitingTime` step to `inProgress`.
Versioned checks and automatic blockers also require owner actions, so redaction must not suppress those affordances.
Alchemy makes that the DEFAULT case: brewing is never gated by visibility, and discovery lands at FINISH, so an undiscovered timed brew could never reach the FINISH that would have revealed it.
- A redacted versioned crafting run at an unstarted stage's start boundary shows its begin control, because beginning a stage is an owner action its lifecycle permits.
The control is enabled exactly when the engine would commit the stage, judged on the shared readiness predicate a visible run uses.
The viewer receives only the resulting `actions.disabledReason` code, never the route, requirement, choice, tool or essence detail it was judged from.
Making a pick reads the stage's routes and options, which are identity, so a redacted viewer is offered no pick.
A stage that owes one (`routeRequired`, `choiceRequired` or `awardChoicePending`) shows begin disabled with that code.
It is resolved by the GM, by the viewer once the recipe is visible to them again, or by cancelling.
A stage that owes a route or option pick also says so in an info notice.
A redacted run's begin prompt and reasons are worded for a viewer who sees no route, material or tool.
A refused command on a redacted run is reported by its localized reason, never by the engine's sentence, which can name a hidden tool or ingredient.
A redacted run shows no resolution-mode label, and an unstarted stage's required time reads as hidden rather than none.
- **A veiled result reads its stand-in, by the run's crafting actor.**
  A result hidden until crafted (`recipe-visibility/spec.md` § Results hidden until crafted) that the run's crafting actor has not made through the run's recipe reads as its stand-in name and the question glyph, with no image, in the run's future yields, routes, tiers and progressive preview.
  The Journal reads the crafting actor's discoveries for every viewer, not the viewer's own, and a GM viewer reads the real result.
  What a run owns, its future yields and an owed pick, reads `hidden` from the terms the run started under, so a pick owed under a hidden term stays masked after the GM shows the live result.
  One yield presentation, `describeYield`, reads every authored result, so a veiled one carries its stand-in alone.
- Because a redacted model carries no `recipeId`, `Fabricate#advanceCraftingRun` resolves the recipe from the PERSISTED RUN rather than from its caller.
The client-supplied `recipeId` is ignored; trusting it also allowed advancing one run while naming another run's recipe.
- The initial versioned secret-check prompt MUST remain generic, omitting protected subject names, artwork, formula, DC and modifier details before any reply leaves the GM.
An entitled visible versioned check prompt MUST receive a Crafting activity label, actor and recipe or step subject, the tool-appended formula, a finite simple-check target with its meet-or-exceed comparison, and the display entries resolved from the same prepared modifier snapshot that evaluation uses.
Its offered player choices MUST remain deferred rather than appear as already-applied modifiers; routed and progressive checks MUST expose no single public target or comparison.
An entitled prepared check that counts successes MUST open the same count prompt as the crafting path: the settled pool and threshold, the actual explode and cancel faces and the successes needed, forwarded as numbers and enums only, never the retained formula, an expression or a path.
The prompt projection MUST omit private configuration, outcome tiers, source actors, speaker and execution results.
The complete prepared evaluation MUST stay in the issuing GM authority instance rather than replicated JournalEntry flags.
If that instance loses its snapshot or another GM takes over, the pending token MUST fail without evaluation or effects and the viewer may prepare a fresh check.
Taking longer than the token's lifetime over the roll prompt MUST NOT cost the viewer their roll: the client prepares again and settles the answer already given when nothing the prompt showed has changed, and otherwise reopens the prompt on the fresh check with a notice (`data-models/spec.md`, the authority ledger's prepare tokens).
The reopened prompt MUST state that the roll's details changed in a warning notice above the check, and a warning notification repeats the sentence as a secondary cue.
Changing the modifier library or actor roll data after preparation MUST NOT change the prepared modifier contribution or its displayed value.
Secret evaluation uses GM private posting and a sanitized response without player roll-data handoff.
A non-secret evaluated-roll handoff MUST separately recheck the initiating viewer's entitlement after commit; this cannot substitute for initial-prompt redaction.
A public crafting check's evaluated roll that the stage's result card carried MUST NOT be handed back, so the viewer posts no second message for it (`ui-crafting-app/spec.md`, Result Chat Cards).
