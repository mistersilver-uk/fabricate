# UI Gathering App

## Purpose

Define the player Gathering App, where a player starts and follows gathering runs.
Sibling UI surfaces and the cross-cutting UI rules are indexed by the Surface Map in `ui-integration/spec.md`.

## Gathering App (Player)

This is a dedicated app distinct from the Crafting App.

It is opened from the `Gathering` header action in the Items directory and must not be combined into the crafting browse-to-craft workflow.

### App Availability

- The gathering listing refreshes on a crafting-data change only when that change names one of the five invalidation domains it consumes, per `ui-crafting-app/spec.md` _Shared-store refresh routing_.
  Two of the five — `resolution-config` and `materials-and-yield` — are consumed for the system-validity gate rather than for anything the listing renders.
  The set is read from the derived transpose, never restated here.
- The app is available only when at least one crafting system has `features.gathering === true`.
- If no crafting system exposes gathering, the Items directory must not show the `Gathering` action.

### Actor Selection

- The unified window selects the gathering actor through a shared **Actor selection top bar** rendered above all tabs (see _Unified Window Actor Selection Top Bar_), rather than only a per-tab header control.
- The bar's selectable list is restricted to **player characters** — the actor type(s) a system designates as player characters, owned for non-GM users, all for GMs.
  The predicate is `isPlayerCharacterActor`, and the type set is GM-configurable: `'character'` always counts, and a GM may add further actor types the active game system declares through a settings-menu picker (`resolvePlayerCharacterTypes()`).
  This restriction is a selection-list concern only and does not change which actors are authorized to make a gathering attempt.
- The top header/bar shows the selected actor and, when enabled, gathering stamina current/max values plus regeneration or adjustment affordances where permitted.
- Persist the last selected actor in `fabricate.lastGatheringActor`.
  The shared store seeds from this setting, persists the selection on change, and re-persists a fallback selection when the stored id is empty or stale.
- Only actors the user owns are selectable for non-GM users.
- Gathering attempt authorization remains permission-based, not actor-type-based; an owned `npc`, `group`, or other non-player-character actor remains attempt-authorized even though it does not appear in the player-character selection list.
  Startup preference cleanup likewise stays ownership-based, so a persisted owned non-player-character id is not cleared at startup; the shared store converges it to a player character.
- The app should provide primary tabs or segmented navigation for `Environments` and `Gathering Log`.

### Unified Window Actor Selection Top Bar

The unified Fabricate window presents a shared, content-width **Actor selection top bar** above all primary tabs.

- The bar spans the content width and renders above ALL tabs (`Gathering`, `Crafting`, `Journal`, `Inventory`), not inside any single tab body.
  It lives in a vertical flex column wrapper (`.fabricate-app-main`) where the bar is `flex: 0 0 auto` and the content region is `flex: 1 1 auto; min-height: 0`, so a tab body using `height: 100%` keeps a bounded parent and does not collapse or double-scroll.
- The bar's left side is a character-portrait + dropdown-caret trigger that opens a searchable popover listing the user's selectable **player characters** (owned for non-GM, all for GM), narrowing the ownership-selectable set by the player-character concept.
  The popover provides a case-insensitive name search and a `role="listbox"` of portrait + name options; selecting an option updates the shared selection and persists it.
- The bar's right side carries tab-specific context.
  For the `Gathering` tab only, it shows the current weather, the current time-of-day, and the current realm (each icon + value).
  For other tabs the right-side context is empty.
  The condition icons MUST be the fixed icons used by the GM gathering-settings UI — `fas fa-cloud-sun` for weather, `fas fa-clock` for time of day, and `fas fa-map-location-dot` for realm — rather than per-value or text labels; the value text shows the current weather/time/realm. "Current realm" is sourced from the gathering listing's party/system **realm context** — resolved by the engine for the single active realm-enabled gathering system and the selected actor — not from any one selected environment.
  The realm chip is shown whenever that subsystem is enabled, independent of whether an environment is selected, so the all-environments-locked / no-current-realm state still surfaces the realm context.
  A selected environment refines the chip (an identical value in the single-system case).
  When the party has no resolved current realm, a "No current realm" placeholder is shown and no realm name is fabricated.
  When more than one realm-enabled gathering system is present in the listing, a single chip cannot honestly represent two systems' realm contexts (per-system overrides and reveal modes can differ), so the listing-level chip is omitted and the chip falls back to the selection-driven value; its absence in that ambiguous case is intended.
  The chip carries an accessible name ("Realm: <value>") and announces its appearance and value changes through a polite live region.
- On the `Gathering` tab the right side also shows crafting's Component Sources bar, after the conditions, only while the listing names a task whose attempt consumes items, one the player reads by name (`consumesItems`).
  A listing whose only such task is an opaque blind one does not show it, since the bar would tell the player that the hidden task consumes items, and the sources could not pay for that task: only the gatherer's own items pay for a blind task the player cannot read by name.
- The bar uses the player-app theming scope and base design tokens only; it must render correctly in both themes and must not depend on Manager-scoped tokens.
  Selecting an actor in the bar re-filters and persists the gathering listing; the bar renders independently of the tab bodies, so bar rendering MUST NOT depend on any tab body's implementation state.
- The popover keyboard/accessibility model follows the IconPicker interaction pattern: a `role="dialog"` popover with an `aria-label`; the trigger exposes `aria-haspopup` and `aria-expanded`; options are `role="option"` rows inside a `role="listbox"`; the popover supports Tab-through option buttons, Escape / outside-click dismissal, and focus-on-open of the search input.
  It does not provide listbox arrow-key roving focus or `aria-activedescendant`.
  The popover renders in-place below the trigger (left-aligned, dropping downward) as a descendant of the bar root, so an outside-click dismisses it.
- An actor whose portrait `img` is null/empty MUST render a neutral fallback icon (not an empty `<img>`); the portrait is decorative (`aria-hidden`) and the actor name is the accessible label / alt text.
  Long actor names MUST truncate with ellipsis (and expose the full name via `title`) in both the trigger and the option rows.
  The trigger and each option row lay portrait + name out flush-left (not centered) and size tall enough to contain the portrait without clipping, overriding the host application's default `button` styling.
- When there are zero selectable actors, the trigger is disabled with a placeholder portrait/label and the popover shows a neutral empty state.
- The right-side gathering context renders gracefully when `conditions.timeOfDay` is absent (the fixed clock icon + an "unknown time-of-day" label), when `conditions.weather` is absent (the fixed cloud-sun icon + an "unknown weather" label), and when the listing's realm context resolves no current realm (a neutral "No current realm" placeholder).
  When the window is resized narrow, the weather/time-of-day/realm cluster truncates or wraps, the actor trigger stays usable, and the bar produces no horizontal overflow.

### Shared Actor Selection State

Bidirectional shell↔tab actor/realm state flows through a single shared selection store provided on the app services, not through per-tab prop drilling.

- A single shared selection store is created once when services are built and exposed on the services bag so both the shell and the gathering tab read and write the same reactive state.
  The shell writes the selected actor id and the selectable-actor list; the gathering tab reads the selected actor id and writes the current realm; the bar reads realm and conditions for its right-side context.
- The store seeds the selected actor from the persisted last-gathering-actor selection.
  When that id is empty or **not present in the bar's player-character `selectableActors`** (stale, including a legacy owned non-player-character id), it falls back to the first selectable actor and re-persists that fallback so a fresh client converges on a valid, sticky player-character selection.
  When the selectable list is **empty**, the store sets no selection, persists nothing, and must not throw (it must not index the first element of an empty list).
- The gathering tab shares crafting's Component Sources selection (`craftingSources`) rather than keeping its own, so one character has the same companions on every tab: it points the selection's required, always-included actor at the gathering actor, lists and starts with the selected source ids, and reloads its listing when an item of the gatherer or of a source changes.
- The store factory must not access Foundry globals directly; all environment access goes through the injected services bag, preserving the presentational-component boundary.
- The re-persist fallback runs at most once per load: a re-entrant load after a deliberate selection must not clobber or re-seed the user's choice (guarded by an initialized flag).
- The shared store is the single source of truth for the selected gathering actor **after convergence**.
  Because the gathering listing resolves a remembered actor against its ownership list (not the player-character list), a legacy persisted owned non-player-character id may be honored by the listing on the first fetch; the store converges by falling back to the first player character and re-persisting, after which the store and the persisted setting agree.

### Environment List

- Show only environments whose owning crafting system has `features.gathering === true`.
- Disabled environments surface to all viewers (players and GMs alike) as non-interactive **locked teasers** (identity-only, unselectable), never as selectable environments; their tasks, weights, and composition internals are redacted.
- The Environments column provides a **player-side, client-persisted "hide unavailable" toggle** rendered as Fabricate's pill switch (a `<button>` with a track/knob and an On/Off state label, matching the GM apps' `fabricate-toggle`) on its own row beneath the search field, with a preceding descriptive label that is the switch's accessible name.
  When enabled it hides exactly the **locked** listings (engine `locked === true`): disabled environments and location-gated environments the party is not in (out-of-realm or scene-gated).
  It **does not** hide in-realm, selectable environments whose individual tasks are merely blocked (e.g. stamina- or tool-blocked) — those remain visible with their blocked reasons.
  The toggle defaults **off** (show all), changes only the viewing client's presentation (never saved data, the engine listing, or GM configuration), and persists **per client/device** via a client-scoped (`localStorage`) setting.
  It is independent of selection mode: a merely masked (blind) environment that is otherwise reachable stays visible, while a blind environment that is also locked is hidden with the rest.
  The visible label is the control's accessible name and surfaces the hidden count.
  When the toggle hides every remaining environment (but a search filter did not), the column shows a distinct "all unavailable environments hidden" empty state with an in-place control to show them again, kept distinct from the search "no matches" empty state.
- Support search plus biome, risk/status, and availability filters where data exists.
  Geography is not a player browse filter (the inert legacy `environment.region` free-text string is not echoed to the player listing).
- If an environment is scene-gated, show whether the selected actor currently meets the scene/token requirements.
- Display environment image, name, description, biome, danger/risk, current global weather/time evidence, selection-mode summary, visibility/condition summary, scene/access state, and availability summary where safe to reveal.
  The player-facing geography pip was removed; player geography surfaces, when built, read resolved current realms rather than the inert `environment.region`.
- Do not expose weather or time of day as player environment browse filters.
- Environment rows should be image-led and include environment name, biome, risk/status chip, and availability summary where safe to reveal.
- Selecting an environment populates a task list and environment detail/evidence panel.

### Player Current Realm

When location-aware gathering is enabled, the player Gathering app shows current location context for the selected actor.

- The header current-realm context derives from the listing-level party/system realm context — resolved per the single active realm-enabled gathering system for the selected actor — not from a selected environment.
  So the all-environments-locked / no-current-realm state still surfaces the realm context to the player, using the canonical "No current realm" label.
  When more than one realm-enabled gathering system is present, the listing-level header chip is omitted (selection-driven fallback); its absence in that ambiguous case is intended.
- Show the selected actor's party when the actor belongs to a Fabricate gathering party.
- Show the current realm name(s) when the selected actor is allowed to know them.
  Show "Undiscovered realm" style placeholders for secret current realms the selected actor has not discovered.
- Show the current-realm evidence source using the canonical labels `GM override`, `Travel actor`, and `No current realm`.
  A player's current realm may resolve through shipped live travel-actor sensing (`source: 'travelActor'`) as well as from a manual override.
- If the actor is not in a party, show a concise no-party location state that still does not block non-location-gated environments.
- Current-realm display must fit narrow Foundry ApplicationV2 layouts without overlapping actor/stamina controls, and current-realm chips must wrap within the app container without forcing horizontal scrolling.

### Player Environment Availability and Travel Guidance

The player Gathering app makes location-gated availability understandable.

- Available environments sort before locked (disabled or out-of-realm/scene-gated) environments.
  Locked environments remain visible by default (when safe, with clear blocked reasons); the player may opt to hide all currently-locked (out-of-reach) environments via the client-persisted "hide unavailable" Environments-column toggle described under Environment List.
  This toggle targets only `locked === true` listings and never hides in-realm, task-blocked environments.
- Known destination guidance may list realm names; secret or undiscovered destination guidance must use undiscovered placeholders and counts.
- Guidance must distinguish the location blocker from weather, time, tool, stamina, node, scene, permission, duplicate-run, and visibility blockers where practical.
- Environment cards/details must not leak hidden blind task names, hidden results, hidden events, provider diagnostics, GM-only notes, or secret undiscovered realm names.
  Secret undiscovered realm names and ids must not appear in visible text, `title`, `aria-label`, filter labels, or DOM `data-*` attributes.
- Non-GM destination filters may expose known destination names and aggregate buckets such as `Undiscovered realms`; they must not expose secret undiscovered realm names or ids.

### Player Realm Modifier Visibility

The player UI respects the realm modifier visibility setting.

- Modifier visibility defaults to visible.
  Visible modifiers show concise source evidence, such as the realm name and the affected value.
- GM-only modifiers must not reveal secret realm identity or hidden modifier values to non-GM users; hidden modifier effects avoid misleading player copy (generic "local conditions may affect this attempt" copy is acceptable when needed).

### Task Selection

If the environment is `targeted`:

- show one row/card per visible enabled task
- each task shows:
  - image
  - name
  - description
  - time requirement summary if present: the task inspector states the wait in the words the Journal states a run's required time in, beside the stamina and node lines, and states none for a task that takes no time
  - catalyst summary
  - stamina cost if stamina is enabled
  - node availability state if nodes are enabled
  - risk modifier where safe to reveal
  - availability state
  - start/select action
- potential result previews may be shown for targeted visible tasks and GM-visible tasks, but must not reveal hidden blind-task results to non-GM users
- the row's bottom strip holds what the attempt rolls: a d100 task's "Success chance" bar, or for a Simple task the "Gathering check" caption with "Pass / fail" where the percentage sits when the attempt rolls a check and "No roll" when it does not, with no bar, at the same height; a Simple task claims no chance anywhere; a Routed task's strip carries the same caption with what its outcomes are graded against, "DC N" for a relative check, "N successes" for a count check, "Roll bands" for fixed bands or a character-value target, whether or not this character's value can be read, and wherever a DC or count target cannot be read for this character, and a Progressive task's carries "Thresholds", neither with a bar or a chance
- the strip's words are part of the row's accessible name
- a selected Simple task's inspector reads, in order: the header, a blocked notice, the description, the node and duration lines, the "Gathering check" in the chance bar's slot, its biome lines, Requirements, then its outcomes inside "What you might find"; it draws no second card and claims no chance
- a selected Routed task's inspector reads in the same order, its outcomes being one tier per outcome of the system's active Routed list, and a selected Progressive task's reads the "Gathering check", its biome lines, Requirements, then its award steps; neither claims a chance
- a transparent task whose check reads a biome check term in this place draws a "Biomes" strip with one line per placed biome, "Forest · bonus", "Swamp · penalty", or "varies" where its sign cannot be told in advance (§ Biome Check Terms), each under the biome's own icon as the place's chips draw it; a line never shows the expression or a number, the check card's formula leaves the term out, and the Journal's roll prompt draws the same lines beside a formula without the term
- a transparent Routed row carries its check card's facts and one tier per outcome, each with its band, whether it fails, and what it yields, built by the one tier builder the Journal's preview reads through the engine's router: a tier the router refuses, shared by several sets or a success no set lists, is marked refused and yields nothing, and a failing tier yields nothing while the failure policy forbids results on failure; the inspector draws them in that order through the `OutcomeLadder` Simple draws, each tier with its band, a tier that yields nothing reading "Awards nothing." and a refused one "Needs setup.", and the task stays attemptable; its check card states a relative check's DC with no comparison, since the bands are measured from it, a count check's successes needed, a character value's target as Simple's card names it, and no DC for fixed bands
- a transparent Progressive row carries its check card's formula and skill and no target, the thresholds being its award steps'
- when the attempt rolls a check, the "Gathering check" is the crafting check card under that title, with no "Required" badge since every Simple check is required, and follows crafting's display rules: a fixed check names its DC and how the roll compares with it in the roll prompt's words, such as "DC 11 · beat", a check against a character value names its target, and a count check the successes needed, with the formula resolved for the selected character, or as authored where it cannot be
- a check whose target or formula cannot be worked out for the selected character disables Attempt behind the "Can't attempt — Check unavailable" notice, Requirements gives the cause as it does for every blocking reason, and the card draws no notice of its own; a blind place nobody has discovered states nothing of it before an attempt
- a transparent Routed or Progressive row whose check cannot be worked out for the selected character carries the same reason and disables Attempt behind the same notice, and its check card, as Simple's, draws no notice of its own
- that target is read through the one gathering check target, so under one DC for every attempt a task's own override is never shown
- when the attempt does not roll, the one sentence "This task needs no roll." takes that slot
- a rolling task's outcomes are an `OutcomeLadder` with "On a pass" over its Success set and "On a fail" over its Failure set, which shows only when the failure policy permits it and the task has one, and otherwise reads "Awards nothing."
- a task that does not roll draws one tier, "Every attempt", over its Success set, and an amount rolled from dice shows as its expression in either state
- a choice in a set is one row under crafting's shared captions, "You choose one of…", "You choose up to {count} of…", "One of these, by roll" or "Up to {count} of these, by roll", with its alternatives' names beside it and no amounts, which are shown at the pick; how it draws, a member's selection range and whether a member may repeat are never sent, and the GM's "How players see it", the Routed tiers rail and the failed-attempt card read the same row
- a blind place lists no choice on a task the character has found, nor names its members, before an attempt; there every tier or set with nothing to show draws its heading alone, never "Awards nothing.", so one that held only a choice reads as any other and no wording hints at a choice
- while any finished run of the task in this place owes the character a pick that this client has not settled, an info notice under the header reads "A reward awaits your choice" and "Pick it there to claim it.", its Open in Journal action opening the newest such run; the notice clears once every pick is made, and an opaque run, which names no task, draws none
- the notice shows to anyone viewing the character, a GM who does not own it included, as crafting's run summary does in `CraftingView.svelte`; who may settle the pick is the Journal's to say
- a blocked Simple or Routed task keeps its check, biome lines and outcomes beneath its reason, and a blocked Progressive task its check and biome lines; a discovered blind Simple or Routed task shows its check, biome lines and outcomes, and a discovered blind Progressive task its check and biome lines, as a targeted one does, though never its award steps, which one caption says the place keeps hidden; an opaque task shows none of them

If the environment is `blind`:

- show one generic gather action or equivalent environment-level action for unrevealed hidden tasks
- the generic gather action, "Attempt gathering", is the environment detail's identity-header primary; the task list draws no second one, and with a discovered task selected the task inspector carries that task's own Attempt, so each pane holds one primary
- do not expose alternate unrevealed per-task choices to the player
- if progressive reveal is enabled, revealed blind tasks may appear as named task rows for the relevant actor/user/party/global scope while unrevealed tasks remain hidden
- an unrevealed blind task shows no stamina cost, time requirement, node state or tool detail before the attempt, and the generic Attempt says nothing about stamina or time; a revealed task shows them as a targeted task does
- GM users may inspect full task, node, condition, risk, encounter, and diagnostic detail

A `show('gathering', { taskId })` with no `environmentId` selects that task once, under `ui-crafting-app/spec.md` §Opening On A Starting Selection:

- it opens the first non-locked environment whose visible tasks carry the task, preferring the one already selected
- an interactable scope (`environmentId` and `taskId` together) keeps its own meaning and takes precedence
- the environment list and the task list each clear their search, turn to the page holding the environment or task, and scroll its row into view at its nearest edge
- a task in no non-locked environment's visible tasks, such as an undiscovered blind task, leaves the default selection

### Drop Preview

A selected visible d100 task's inspector previews its drop rows under "What you might find".

- The rows are one `YieldScale` in authored row order under every `rewardSelectionMode`: `allDrops` keeps every dropped row, `highestRankedDrop` and `limitedDrops` take the first by authored rank, and `rarestDrop` and `limitedRarestDrops` take the lowest effective chance, authored rank breaking a tie, so a bonus that lifts several finds to certain makes them tie.
  Each row's modifier-adjusted chance is its figure and never re-sorts it.
- Beneath its name each row states the effective roll its find needs, the engine's own `threshold` (`101 − finalDropRate` for that same modifier-adjusted chance), as "Effective roll N or higher" in the words the Journal's d100 preview uses; the task's gathering modifier and any situational bonus move the roll, never this figure, so no chance is stated as certain.
- A drop row authored without a name takes its component's name.
- A drop row's amount shows after its chance: a fixed one as its count, and an amount rolled from dice as its expression, never a number no roll has made.
- The reward-selection hint and the event hint stay above the scale.
  Where the system's d100 failure rule can fail the attempt, a hint after the reward-selection hint and before the event hint says which bare d100 faces fail whatever the modifiers and that the chances below count it, with the bar the shared d100 rule applies, never the raw stored setting.
  For a natural 1 it reads "A natural 1 on the d100 fails the attempt, whatever your modifiers.", and for a bar of N "A d100 showing less than N fails the attempt, whatever your modifiers."; either then adds "The chances below count this."
  The event hint for `successWithEvent` then reads "Events can occur whether or not you succeed.", because the gather no longer always succeeds; the `failureWithEvent` hint does not change.
  The reward-selection hint for `highestRankedDrop` and `limitedDrops` says the list is in priority order and the first successful find, or first N, on it is awarded.
  The hint for `rarestDrop` and `limitedRarestDrops` says the rarest successful find, or the N rarest, is awarded, the first on the list winning a tie.
- Below the scale, an `OutcomeLadder` with one "On a fail" tier says what a failed attempt awards: the task's Failure set, which the row sends as `failureYields` only when the failure policy permits it and the task has one, each result with its amount, a dice amount as its expression.
  The tier is drawn when the set awards something, or when the failure rule or a `failureWithEvent` event can fail the attempt, and then reads "Awards nothing." with no set to award; otherwise no tier is drawn.
  A task with no drop rows draws that tier alone under "What you might find", on the same terms.
- The scale carries no control.
  One labelled `RowDisclosure` beneath it opens one region holding every drop's modifier breakdown, each headed by its drop's name, in scale order.
- Loading, a failed fetch and an empty drop table stay distinct: a loading line, an error notice, and no section.

### Award Steps

A selected clear Progressive task's inspector lists its award steps under "Award steps", after the "Gathering check" card and Requirements, and before what the task might yield.
Where a discovered Progressive task's place is blind, so its steps are not sent, one caption takes their place, "This place keeps its award steps hidden.", so the "Thresholds" on its row are explained; it is a caption, not a notice.

- The list is crafting's: `SortableList`, numbered and always open, each row a `ProgressiveStageRow` stacked with `inlineNumbers`, so a long component name wraps and is never cut, with the component's picture, its whole name, crafting's gauge and "DC N", and the plain text "Reached at ≥N", the least check total that reaches the step under the system's award mode.
- The hint under the heading says the check total is spent down the steps in order.
- A step whose component has no DC of at least 1 shows neither number and carries a "No DC" chip.
  The listing reads the same rule the start gate refuses by, so such a task is listed blocked, Attempt off, with a reason naming the step in the player's words; a GM's refused Attempt still names the step's rule.
  Nothing of this is projected in a blind place.
- Each step opens to crafting's "This can go wrong" band (`ProgressiveStageBand`, forecast tense), per `ui-crafting-app` § Progressive Stage List, listing what its component could fire.
  The forecast is the listing's (`attachStageComplications`): only `visible` complications the component authors for the gathering activity, only those gathering's own Progressive check could fire, and none where the place's rules switch component complications off (`progressiveComplications: false`).
  A `gmOnly` complication never reaches a client through the listing, for a player or a GM.
  A component staged on several steps is forecast on each, per `resolution-modes`, and the band rides on its step, so it moves with the step.
- The rows are in the viewer's own order, kept under `gathering:<systemId>:<taskId>` in the player's stored orders, and every "Reached at" is worked out again for that order after each move.
- Where the task allows re-ordering (`allowPlayerResultReorder`, absent reads true), each row has the list's grip and its two chevrons, a move is announced in the list's live region with focus kept on the control that moved it, and the write is debounced, still made if the inspector closes inside the debounce, and reverted and announced if it is refused, as crafting's.
- Where it forbids re-ordering, the rows draw no grip and no chevrons, in authored order whatever the player stored, under "Order set by your GM."
- Where the task allows re-ordering, a note under the list says the order is the player's to arrange and offers "Use GM's order", which restores the authored order as crafting's list does (`ui-crafting-app` § Progressive Stage List).
  The button sits below the note's sentence while the column is narrow, and beside it, as crafting's and salvage's do, once the column is wide enough that a full-width button would stretch across it.
  It reads as unavailable while the steps are in the GM's order and while an Attempt is starting, and is absent where the order is fixed and in a blind place, where no steps are listed.
- Attempt reads the place, the task, the actor, the sources and the order the list draws at the press, turns Attempt off, lands a pending order write, then sends that order with the start, never the stored setting and never an empty list.
  As salvage does, any refused order write starts nothing, its revert already announced, and so does a player who has moved to another place, task or actor by the time the write lands.
  A second press while the write is pending starts nothing more.
  A task that forbids re-ordering sends no order.
- A blind place lists no steps for any viewer, discovered tasks included, and an opaque row carries none.
- What an attempt reached is the Journal's to show, not this list's.

### Start Gathering Flow

Before creating a run, the UI must check:

- game is not paused
- the actor does not already have an active gathering run for the same `taskId`
- selected environment and task are enabled
- scene/token access rules pass when `sceneUuid` is configured
- task visibility gate passes for the selected actor
- required catalysts are available
- required stamina is available when stamina is enabled
- node availability passes when nodes are enabled
- attempt limits have remaining attempts or recharge state allows the attempt

When the game is paused, the app must keep environment browsing readable, show a paused-game blocker, disable start actions, and avoid implying that stamina, nodes, catalysts, rolls, chat, history, or item awards were consumed.

Start actions must surface blocking reasons for missing stamina, depleted nodes, scene/token access, duplicate active runs, hidden tasks, missing catalysts/tools, attempt limits, provider diagnostics, and paused game, except that a blind environment's generic Attempt says only that the place is unavailable, as the rule below on a blind environment's header Attempt says.
A blocked Attempt stays a disabled primary with its visible label, in the pane's identity header.
An Attempt in flight, the task inspector's and a blind environment's alike, is busy rather than disabled: the pressed button keeps focus, announces `aria-busy`, reads "Attempting…" and ignores a second press.
Its reason is a visible warning notice directly under the header, "Can't attempt — {reason}", which the Attempt references by `aria-describedby`.
A blind environment's header Attempt names in its notice the reasons the listing keeps for the environment, which are about the world, the environment, the system and the player's own selection and are listed in `gathering-and-harvesting/spec.md` §Player Environment Listing.
The notice's first line names each reason by its short label, "Can't attempt — {label}", and its second line states each reason's sentence; the Attempt carries no tooltip that repeats them, as it references the notice by `aria-describedby`.
Any other blocker may be derived from a task the player cannot see, so the listing sends it as the generic `BLIND_NO_CANDIDATE`, which the notice states as "Can't attempt — Nothing to gather" over "There is nothing you can gather here right now."
A task the gatherer's items, with those of any Component Sources the request names, cannot pay for (`CONSUMED_BLOCKED`) wears the "Missing materials" chip, and its notice reads "Can't attempt — Missing materials", as the full requirement is not what the player lacks.
A refused start's notification reads "Can't attempt — Missing materials: this attempt needs {items}", naming the short groups as the listing reads them, or ends at "Missing materials" when the reason names nothing.
The task inspector's requirements card says not enough of those same short groups is at hand, "Not enough at hand: {items}", or "Not enough at hand." when the reason names nothing or every group is short, since the spend line above it names them.
A task the player reads by name that consumes items says in that card what each attempt spends, "Each attempt spends {items}", its groups as the listing reads them, whether or not it is ready, as a Tool row says which Tool the attempt will use; an opaque blind row says nothing of it.
A cause the listing reads, an award step with no DC or a Progressive check the start gate refuses before any roll, a summed roll-under check or a pool the selected character's data makes invalid (`PROGRESSIVE_CHECK_REFUSED`, chip "Needs setup", notice "Can't attempt — Check needs setup"), is listed blocked, so Attempt is off before it is pressed: a player's requirements card states the cause in their own words, and a GM's states the rule the start gate refuses by.
A GM's refused Attempt whose reason is `TASK_MISCONFIGURED` also names what needs fixing in its notification: the start-path `data.errors` strings, or the resolution-path diagnostics when no errors are present.
The notification lists at most the first two distinct entries and states how many more there are.
The gathering view then keeps that refusal for the GM's task inspector, in its own window alone, for the actor, environment and task it was refused on.
Its "Can't attempt" notice names every distinct failing rule in a localized sentence of its own, in the notice's body text, and a task needing both at least one and exactly one result set is told only that it needs exactly one.
A rule the engine words that has no localized sentence is shown as the engine words it.
The view drops the refusal once the listing's actor, the selected environment or the selected task no longer match it, when the configuration changes, and when an Attempt starts; a refusal returning after its selection was left is not kept.
A player's notification, a player's task inspector, and any reason whose `data` is absent state only the generic reason.
The detail is presentation-only gating on the GM's own client, and the start-path rule strings stay in English.
A resolution-path diagnostic reads as its own localized message when it carries one, as a plain-language sentence when its code is a known one, and as the bare code otherwise.
A GM whose Attempt is refused with `recovery-required` is offered the retained-claim disposition prompt from the Gathering view after the refusal notice, as `data-models/spec.md` _Authority Ledger and Recovery Boundary_ requires.

If `task.timeRequirement` is absent:

- an attempt with a player check (an untimed d100 task, a Simple task whose attempt rolls a check, or a routed or progressive task) first opens the roll prompt, and the terminal result shows only once the player answers it
- a dismissed prompt shows no notice and no outcome, and still refreshes task and run state, because the attempt's run waits ready in the Journal
- show the attempt's outcome in the same interaction flow, as _The attempt's outcome_ below says
- refresh task and run state

#### Choosing modifiers

When the system's gathering check combines its modifiers under Player picks and at least two are eligible, the roll prompt of a formula-rolled attempt offers the choice as crafting's prompt does: the eligible modifiers as options, the best legal pick already selected, and at most the pick cap taken.
The choice takes the place of the modifier chips, and the prompt's formula names no modifier term.
A blind run's prompt offers no choice and shows no chips, and its roll takes the best legal pick.

If `task.timeRequirement` is present:

- create the run
- the outcome's head says when the run is ready, "Ready at" its world-time target as the Journal lists it ("In progress" where the world clock cannot say), with Open in Journal; the Journal is where the run continues
- once that time has come the head says "Ready to finish", as the Journal's run card does, until the run settles
- do not show terminal feedback until the timed-completion slice resolves the run; an outcome still drawn then turns to the run's verdict

#### The attempt's outcome

After an attempt, the task inspector shows its outcome under the task header until the player selects another task, attempts again or changes character.
A blind attempt, which names no task, is the place's: its outcome shows over whatever task that place selects, the first discovered task a reload selects included, until the character, the place or the attempt changes, or the player picks a task; it names the place, and marks none of that task's tiers or steps.
The outcome reads the run the reply names from the Journal's own listing, by its run id, and never from the reply.
It is busy at once, and a reply that names no run, a dismissed prompt and a refused start draw no outcome; a refusal keeps its notice, and a GM's misconfiguration refusal its reasons, as above.
It reads again on each write to the gatherer's runs until the run has arrived: a finished reply (an executed attempt's `terminal`, or the finished status a secret check's reply carries) waits for the run in history with its awards settled, a run the Journal lists while its awards are still being applied counting as not yet arrived; a finished run still owing a pick, which the Journal lists among its active runs, has arrived; and a timed start's running run counts as arrived, and is followed until it settles.
The wait is bounded: one that runs out says "Result not here yet" and "Open the Journal to see how it went.", beside Open in Journal, and still turns to the verdict if the run then arrives.
A Journal read that fails ends the wait the same way at once, and warns once.
A new attempt, another task or character, or the window's close stops it, and a read that lands after any of them draws nothing; a configuration change reloads the listing, drops a kept refusal and lets the wait go on.

- The outcome's head states the verdict, "Gathered", "Nothing was found this time." or "Attempt failed", and a failure never implies items were created; a run flagged for recovery never reads "Gathered".
- A failure lists only what its record awarded.
- A success still owed a pick reads "Gathered", with what was granted so far; the owed-choice notice comes below it (#3885).
- The outcome states why a failure failed, its cause alone, the roll (a d100 attempt's one roll), what was brought back, what the attempt spent and used up, and any event, and names a tool only when it broke ("Broken").
- The ladder marks "Your roll" only where the record says how the roll went: a Routed outcome on the tier it reached, an event failure included; a rolled Simple check on its pass or fail tier by the check's recorded result, so a passed check that an event or a tool then failed marks the pass tier; an unrolled Simple success on its one tier; and none with no such evidence.
  A Progressive outcome marks each step Reached, Partial, Skipped or Not reached.
- In an opaque place the outcome takes the inspector's place and shows only the place's name, the verdict ("Attempt succeeded", "Attempt failed", "Attempt closed" or "Needs the GM") and Open in Journal; a run whose facts the Journal withholds from the viewer, its record withheld or its attempt started blind, shows the same.
- Only the head and its message are a polite live region; focus stays on Attempt, and nothing scrolls.
The Gathering App has no active-runs section of its own: the unified player Journal (see `ui-journal-app/spec.md` _Journal App (Player)_) lists gathering, crafting, and salvage runs together, and the Gathering App remains the place to START a gather.

Each active gathering run the Journal lists shows:

- environment name
- task name for `targeted` environments, or a localized generic label for `blind` environments
- actor name
- status (`inProgress` or `waitingTime`)
- started time
- remaining or completion time when `timeGate` exists
- stamina/node evidence where safe
- cancel/details actions where supported

The app must not allow starting a second active run for the same actor and `taskId`.
Instead it should show the existing run and an actionable blocking reason.
For `blind` environments, duplicate-run blockers, notifications, and terminal feedback must also use localized generic labels instead of the real task name.

### Completion and Refresh

When a timed gathering run completes after world-time advancement:

- remove it from the Journal's active runs
- prepend it to gathering history
- surface the terminal result to the user when possible through notification, refreshed app state, or both

If the completion result is:

- `succeeded`: show created results
- `failed`: show failure feedback and any special-outcome text or macro result summary
- `cancelled`: show that the run became invalid due to missing references or destructive change

A run Fabricate closed for a missing reference reads that Fabricate closed it, never that the player cancelled it.

A completion's chat card states the net stamina the attempt cost, after any failure refund, including 0.
A completion that left a reward to pick lists it last among the awards, "A reward is waiting to be chosen in the Journal", as crafting's card does, and so never reads as having found nothing.
That line records the moment the card was posted and stays once the pick is made, as crafting's does.
A card that hides its facts, an opaque blind run's, one whose task stays hidden or one whose run started blind, draws no such line, and does not say the attempt found nothing while the pick is owed.
No player surface states what a failure would cost before an attempt, and none states that a node unit came back.

### History

The Gathering App should expose recent gathering history for the selected actor.

Each history row shows:

- environment
- task for `targeted` environments, or a localized generic label for `blind` environments
- terminal status
- completion time
- summary of results, failure outcome, encounter outcome, stamina spend/regeneration, and node depletion/restock evidence where visible

In `blind` environments, real task names remain GM-only in player-facing active runs, history rows, duplicate-run blockers, notifications, and terminal feedback.

### Gathering Stamina Presentation

When stamina economy is enabled:

- Stamina summary shows current and maximum stamina when known.
- Stamina summary should show regeneration hint or next regeneration time when known.
- Task start buttons communicate stamina cost before the attempt starts; a blind environment's generic Attempt is the exception.
- If a task is blocked by stamina, the UI shows the missing amount and any known recovery path.
- Manual GM stamina adjustment controls are visible only to users with permission.
- Stamina UI is hidden or demoted when the selected gathering system does not use stamina.
- If stamina is manual-only, the UI must not imply automatic regeneration or next regeneration time.
- If stamina regenerates over time, the UI should show the configured interval, next regeneration time, or regeneration rate when known.
- GM manual stamina adjustment UI provides set-current and add/subtract flows where permissions allow.

### Rich Gathering Disclosure

- Non-GM users must not see hidden task names, hidden result groups, provider diagnostics, encounter table internals, or GM-only notes.
- Blind environments use generic task labels and redaction-safe active/history text for non-GM users.
- Depleted-node and respawn hints may be generic for blind or hidden tasks.
  A blind environment shows node depletion only when the pool is the place's own active node.
- Risk and condition summaries may be shown at the environment level when they are not task-revealing.
- Encounter feedback is visible when an encounter hook produces player-facing output, but hidden diagnostics and GM-only encounter metadata remain redacted.
- Chat messages generated by gathering attempts should be reflected in the log or linked attempt detail where practical.
- Narrow layouts keep actor/stamina header, environment filters, selected environment, task list, and start action reachable without horizontal overflow.

### Rich Gathering Developer and Chat UI

- GM configuration should include an advanced Developer / Automation section for hook/API notes, stable ids, macro entry points, and provider diagnostics.
- Developer-facing UI distinguishes read-only hook evidence from mutable provider controls.
- Chat message settings should be grouped with automation or feedback settings and should expose event-level toggles.
- Chat preview should show player-safe output and GM-only diagnostic output separately when possible.
- Provider diagnostics from expressions, macros, hooks, APIs, and chat generation must be visible to GMs in validation/evidence panels.
