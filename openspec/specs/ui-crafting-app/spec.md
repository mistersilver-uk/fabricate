# UI Crafting App

## Purpose

Define the player Crafting App: the unified Fabricate window's crafting, alchemy, salvage and inventory surfaces.
Sibling UI surfaces and the cross-cutting UI rules are indexed by the Surface Map in `ui-integration/spec.md`.

## Crafting App (Player)

### Shared-store refresh routing

The unified window holds five shared read-model stores — `crafting`, `inventory`, `alchemy`, `journal` and `gathering` — and a crafting-data change refreshes them SELECTIVELY.

- Each store subscribes to the set of **invalidation domains** (`data-models/spec.md` § Invalidation Domains) it consumes, and refreshes only when a change names one of them.
  A subscription set is DERIVED from the one authored domain-to-consumer mapping; a surface MUST NOT restate it inline, because a second copy is exactly the drift the derivation exists to remove.
- The five stores' consumers are: `crafting`, `inventory` and `alchemy` consume all seven domains; `journal` consumes six and NOT `narrative`; `gathering` consumes five, excluding only `narrative` and `held-inventory`.
- `gathering`'s set is closed over the SYSTEM-VALIDITY GATE, and that is why it consumes two domains whose facts it renders nowhere.
  The gathering listing drops every environment of a system the validity gate reports blocked, for non-GM viewers only, and those blockers are produced from check configuration (`resolution-config`) and alchemy signature collisions (`materials-and-yield`).
  Omitting them leaves a GM authoring the missing formula while every player's tab keeps hiding the system — with a well-formed, correctly attributed change, so no fail-safe can catch it.
  `held-inventory` stays out because the gathering view owns an item subscription scoped to the selected actor, which is narrower.
- A change that names no domain refreshes every store.
- A change to the selected crafting actor's run flags quietly reloads the `crafting` store, because an iterative recipe's workpiece is read from those runs; another actor's runs, and any change outside the run flags, reload nothing.
- Only a browse store's newest load commits: a load a later one overtook while its fetch was in flight commits neither its listing nor its error.
- A change to an actor's held items belongs to the `held-inventory` domain and refreshes exactly that domain's consumers, filtered to actors this window reads from.
- The shell reloads the inventory listing through the store's bulk-run guard and MUST NOT call the store's direct load seam, on any of these paths.
- The selectable component-source ACTOR list is refreshed alongside the `crafting` store.
  It holds actors rather than a definition-derived read model, so it has no fact class of its own and is not a taxonomy store.

Which store a given change reaches is a claim about rendered behaviour, so it MUST be proved by MOUNTING the shell and driving one single-domain change per domain, with the expectation computed from the shipped domain-to-consumer mapping rather than restated as a second table.
A source-text guard cannot see it: the subscription sites sit within a few hundred characters of one another, so a windowed text match is satisfied by any of them.

### Back

The player window's top bar (`ActorSelectTopBar`) offers Back beside the actor picker on every tab the bar shows on, returning to the previous tab, or to the previous Crafting screen (Workshop, All recipes, Favourites, a collection, Shopping list, Newly learned, Recently crafted, By component or Search results), with its scroll positions and undoing nothing.
A collection's page is offered only while the collection exists, and is named for it.
Selecting a recipe is not a screen, so Back never steps through selections.
A screen returned to draws as many library rows as it had drawn, so its scroll position can be restored.
The shell's Back requirement in `design-system/spec.md` holds its rules.

### Actor and Sources

- A persistent app header appears above the tab content and replaces separate
  `Craft With` and `Using Components From` form controls.
- The left side of the header shows the currently selected crafting actor's
  image/avatar and name.
  The default and last-selection resolution order is the
  same as the crafting store selection behavior.
- Clicking the selected crafting actor image or name opens a searchable,
  scrollable dropdown of available crafting actors.
  Each row shows actor image
  and name.
- The right side of the header shows `Component Sources` and a row of selected
  component source actor images/avatars.
- Component source names are hidden by default and revealed on hover over each
  selected source avatar.
- Right-clicking a selected component source avatar removes that source.
- The selected crafting actor is always included as a component source and
  cannot be removed from component sources.
- Changing the selected crafting actor moves this required component source
  from the previous crafting actor to the newly selected crafting actor.
- An edit control beside the source avatars opens a searchable, scrollable
  dropdown of owned actors for selecting or deselecting component sources.
  Each
  row shows actor image and name.
- Persist last selections in client settings
- Actor/source selection is shared across both tabs (rendered above tab content)
- The Component Sources header is **owner-scoped** for a non-GM viewer: a non-GM
  can only craft from and into actors they own, because `CraftingEngine.craft`
  mutates Items directly with no GM relay.
- A GM sees all actors; a non-GM sees only owned actors in both the crafting-actor
  picker and the component-source picker.
- The selected crafting actor is force-included as a non-removable component
  source only when the viewer owns it; a non-owned acting actor forces nothing.
- Accessibility: each source avatar is a focusable button with an always-present
  `aria-label` (the actor name, with an "always included" suffix on the required
  actor); the name reveals on hover and focus; removal is available by a
  keyboard-reachable, visible control as well as right-click; the add/remove
  picker is an in-place popover.
- Persist the selected crafting actor in the `LAST_CRAFTING_ACTOR` client setting
  and the component-source ids in `fabricate.lastComponentSources`.

### Browse And Detail Phases

The player crafting read is TWO phases, because browsing and inspecting have different costs
and the browse half is the one that scales with the corpus.

- **The listing seam returns cheap summary rows.**
  `listCraftingForActor({ rememberedActorId, componentSourceActorIds, presentTools })` answers
  `{ summaries, total, counts, components, recentlyCraftedIds }`, where each summary is the
  canonical recipe summary (`data-models/spec.md` § Summary Projections) for the viewer's
  audience.
  Search, the library filters and the A–Z sort
  all run against those rows, so the list is chosen before any expensive work.
- **Building the rows performs no exact craftability evaluation, at any corpus size.**
  A row's material verdict is the indexed availability projection over one per-pass inventory
  snapshot, and it is an UPPER BOUND: a positive answer means "looks makeable", never "you
  can make this".
  A row whose required Tools are not available is never available, so Craftable now
  never keeps it (`data-models/spec.md` § Browse-status precedence).
  This MUST be asserted by an operation count rather than by review, and the count MUST be
  shown to be non-vacuous.
- **The detail seam hydrates ONE recipe.**
  `hydrateCraftingRecipe({ recipeId, actorId, componentSourceActorIds, presentTools })` returns the exact
  rich model — per-set craftability, ingredient choices, the essence pool, checks, outcome
  tiers, duration, steps and progressive stages — or `null` when no such recipe exists or the
  viewer may not see it (`recipe-visibility/spec.md` § Per-Recipe Detail Hydration).
  `presentTools` is the Active Canvas Tool's virtual-present payload or null (`data-models/spec.md` § Session-Scoped Active Canvas Tool); a hydrated model is discarded when it changes.
- **Only the selection is hydrated.**
  The player app hydrates the selected recipe, and nothing when the player has selected none.
  The exact-evaluation count is therefore bounded by one recipe and MUST be
  independent of corpus size.
- **A hydrated recipe carries its recent crafts, and the listing carries none.**
  `recentCrafts` is the last three crafts of that recipe by the selected crafting character, newest started first, read from the Journal's active and finished run models so the Journal's own redaction and entitlement rules decide what the viewer sees.
  The read asks the Journal's builder for that recipe's runs only, with the viewer's dismissals kept, so a craft dismissed in the Journal is still listed and selecting a recipe never builds the whole Journal.
  A craft under way, a finished craft and a finished craft still owing a reward pick share one list, ordered by start time, with a run that recorded no start ordered by its finish time.
  Each entry names its run, its outcome (succeeded, failed, cancelled, unknown or under way), what it made with amounts, and its world times.
  An entry under way carries what it waits on, as the Journal's active list words it, or its time gate.
  A run whose results the Journal withholds from the viewer (the viewer is not entitled to its evidence) carries no results and no tier, and reads by its status alone.
  An entry carries the name of the tier its check reached only for an entitled viewer, from the outcome id recorded on the run's last finished step, resolved against the recipe's current tiers and absent when the tier is gone.
  Salvage and gathering runs, and redacted runs, are not listed.
  A redacted teaser carries no `recentCrafts`, and no history is read for it.
  A read that fails warns once and leaves `recentCrafts` absent, so no card claims the recipe was never crafted.
  The summary rows never read history.
- **The details pane ends with a Recent crafts card.**
  It lists the entries as a divided `LogList`.
  A craft under way reads an hourglass in the info tone, "Under way", and what it waits on or "Ready in {time}"; a finished craft owing a pick reads a gift in the info tone, what it made and "Reward to choose"; the tier reached follows what was made.
  A finished craft's time is worded as the Journal words it (today, yesterday, N days ago), and a row with no recorded finish time or no world clock shows no time.
  A failed or cancelled row draws its glyph once, with the word beside it, and a status the card has no word for reads as unknown, never as a success.
  The card says the recipe has not been crafted when it has no entries, and draws no card for a teaser or an unreadable history.
  "Full history in the Journal" shows whenever there are entries.
  It shows every run kind and every active status in the Journal, sets the Journal's search to the recipe's name through `setSearch`, switches to the Journal tab and puts focus in the Journal's search field.
  Back returns to the same recipe, with focus on its details' close button, so Enter held on Back never starts a craft.
- **A hydrated model does not outlive its read pass.**
  It carries exact craftability derived from live actor inventory, so it MUST be discarded
  whenever the listing is refetched — which the app does on mount, on an actor change, after
  a craft, on a scene change, on a world-time tick and on a relevant inventory mutation.
- **Changing search or a filter never re-hydrates an explicit selection.**
  Those are pure reads over the summary rows, and hydration is memoised per recipe for the
  life of the read pass, so a filter cannot re-hydrate a recipe already hydrated in it.
  A recipe a filter hides stays selected, and nothing hydrates in its place.
- **The row and the inspector may disagree about materials, and only in one direction.**
  The row's optimistic verdict can read "available" where exact evaluation refuses, because
  a group of several options, a tag option or an essence option may draw on stock another
  group holds; demand for one component is totalled across the set first, so shared stock
  is never counted twice.
  It can never read unavailable for a recipe exact evaluation would allow.
  Exact validation immediately before consumption remains authoritative and is unchanged.

### Craft Execution

- The Crafting tab crafts through the existing `game.fabricate.craft` engine path
  (via the `craftRecipe` facade seam); the engine returns `{ success, cancelled?, results, message }`
  and does NOT throw, so a failed craft surfaces its message rather than an error.
  A dismissed interactive prompt returns `{ success: false, cancelled: true, results: null }`
  with zero mutation, and any phantom run created by that call is discarded — the same
  interactive/cancelled contract as salvage (see the path-agnostic §Interactive Roll Prompt).
- A misconfigured required check returns `{ success: false, results: null, message, misconfigured: true }`,
  the discriminator salvage carries, and a check target refusal adds `data.targetRefusal`
  naming its reason (`resolution-modes/spec.md` § Check Target Resolution); a timed FINISH
  returns the same shape and leaves the run resumable.
  The public craft runs the versioned lifecycle, whose descriptor refuses a target by throwing `CHECK_TARGET_INVALID` (`resolution-modes/spec.md` § Check Target Resolution); the run authority answers that refusal as `{ success: false, reason: 'roll-unavailable', message }` with the localized refusal sentence, exactly as it answers a check that cannot roll at evaluation.
  The Crafting tab clears the recipe's last result for a `roll-unavailable` refusal as it does for a `misconfigured` one, so no stale result box stands beside the refusal.
  Either way a target refusal answers before the roll prompt opens and posts no chat card and no roll message, and the Crafting tab notifies the refusal sentence.
- A non-GM crafts directly against owned actors; there is no GM relay for player
  crafting.
- An outcome that left a reward for the player to pick (`awardChoicePending` on the result)
  names it in the run summary until it is settled from this client, and offers to
  open that run in the Journal, where the pick is made; the crafting tab never hosts the pick.
- Time-based countdowns are driven by world time only: a new `subscribeWorldTime`
  bridge refreshes calendar-aware durations and re-fetches the listing quietly when
  the GM advances the clock.
- A GM whose Craft or Brew is refused with `recovery-required` is offered the retained-claim disposition prompt from the Crafting or Alchemy tab after the refusal notice, as `data-models/spec.md` _Authority Ledger and Recovery Boundary_ requires.

### Salvage Execution

The engine seam behind the player salvage surface (§Player Salvage Surface).
Stated as its own section, a sibling of §Craft Execution, because the outcome semantics are the engine's, not the presentation's.

- Salvage runs through the `salvageComponent` facade seam, which takes an **`actorId`** and never an actor uuid.
  The engine's `salvage` performs **no ownership check of its own** — it resolves the uuid and mutates that actor's Items directly — so the facade's actor resolution is the only ownership gate on this path.
  A uuid accepted from a UI would bypass it, and a stale or foreign one reaches the server and **throws** rather than returning a message.
- The seam **returns** rather than throwing for every ordinary failure (actor / system / component not found, feature disabled, salvage disabled, validation failure, a definite consumption refusal, which surfaces as a toast only, with no ribbon or panel state), so a failed salvage surfaces its message.
- A salvage that throws is logged to the console with its cause before the surface toasts its message — in single salvage, and in the bulk run's whole-run catch (per-row throws are already logged by the service).
- **`cancelled` is distinct from `success: false`.**
  A dismissed roll prompt returns `{ success: false, cancelled: true, results: null }` with **guaranteed zero mutation** — no component consumed, no tool breakage — and discards a run created by that call.
  It is a user's choice, not a failure, and MUST NOT be reported as an error.
- There is a **third** outcome: a component with a time requirement returns `success` with **null results** and an explicit **`waiting: true`** flag.
  The run has STARTED and awarded nothing.
  Treating `success` as "done" would show a success state for a run that gave the player nothing, and the flag exists so no caller has to re-derive that from `results == null` — which is also what a no-result success looks like.
  The flag is additive and `success` is unchanged, and it is present only when a salvage run manager is available to arm the time gate: a runless salvage carrying a `timeRequirement` never returns `waiting`.
- A misconfigured required check (routed or progressive with no authored roll formula) returns `{ success: false, misconfigured: true }` with zero mutation and a GM-config message.
  A check target refusal returns the same shape with `data.targetRefusal` naming its reason.
  Like a dismissed roll prompt, it **discards a run created by that call**, so a misconfigured abort never leaves a persisted `inProgress` salvage run; a reused pre-existing run is left untouched.
  The **salvage-configuration validation abort carries the same `misconfigured: true` discriminator**, and it is the branch that actually fires in a wired world: validation runs before the check does, so a GM-side config error (an unsupported salvage mode, a routed success tier routing nowhere, a `simple` mode with two success groups) never reaches the check's own misconfigured return.
  Without the flag there, a caller reads a broken config as a rolled failure and tells the player "nothing recovered" about a config only their GM can fix.
- The UI passes `interactive: true`; the default `false` keeps macros and automation silent (see the path-agnostic §Interactive Roll Prompt for the shared contract).

### Bulk Salvage Execution

One player gesture, N salvage attempts, one aggregated card.
The engine seam behind the Inventory tab's bulk panel, stated beside §Salvage Execution for the same reason that section is stated at all: the outcome semantics are the engine's, not the presentation's.

- Bulk salvage runs through the `salvageComponents` facade seam, which takes an **`actorId` per target** and never an actor uuid at any nesting level.
  The facade derives the uuid the service receives.
  `BulkSalvageService` performs no ownership check and `CraftingEngine.salvage` performs none either, so the facade's per-target actor resolution is the **only** ownership gate on this path.
  There is deliberately **no persisted-selection fallback**: a bulk run may span actors, so falling back to the last-selected actor would silently retarget a row whose own actor did not resolve, salvaging the wrong character's items with no error anywhere.
  A row naming no resolvable actor is refused as `notPermitted`, never redirected, and one refused row costs the player none of the others.
- Execution is **strictly sequential**, never concurrent.
  Tool breakage at item _k_ must be visible at item _k+1_; stack depletion is shared between rows resolving to the same owned documents; and each salvage run record is a read-modify-write actor `setFlag` with no compare-and-set anywhere in the run store.
  Safety against double-consumption comes from that sequencing plus each `salvage()` call's own availability check, which re-derives the owned documents at call time — **not** from the caller handing over a disjoint document set.
  A duplicate target is therefore reported rather than silently executed twice.
- The outcome vocabulary is `succeeded | failed | waiting | misconfigured | refused | skipped | notPermitted | cancelled | error`, where `notPermitted` is the facade's own outcome and the rest are the service's.
  A `refused` row is a definite consumption refusal that changed nothing, never a rolled failure.
  The bulk report and the aggregate chat card label it `Not consumed`, and the report counts it as neither recovered nor empty-handed.
  A `failed` row that still awarded a failure result is labelled apart from one that recovered nothing, on the report and the chat card alike, and the report counts it as recovered.
  A row that rolled nothing carries no roll value, so neither surface shows it a roll of 0.
  One item's failure never aborts the run: a thrown call becomes an `error` row and the run continues.
- Targets are classified **before** the engine is called, with a first-match `skipReason` of `bulkLimit`, `unknownSystem`, `featureDisabled`, `unknownComponent`, `salvageDisabled`, `duplicate`, `groupRequired`.
  That pre-flight is advisory only and the engine stays authoritative, so a target that passes it can still fail for a reason only the engine can see (not enough units, an unavailable tool, a time gate).
- The roll prompt is opened **once** for the whole run, and only when at least one runnable target has a usable check.
  A dismissed prompt returns `{ cancelled: true, items: [] }` **before the first `salvage()` call**, so zero mutation on cancel is structural rather than a rollback.
- A selection is bounded at **25 targets**, enforced at **selection** time so bulk salvage and bulk destroy inherit one bound.
  A cap applied to the salvage service alone would let a 40-row selection salvage 25 and destroy all 40, which puts the unbounded behaviour on the destructive path.
  The service keeps its own `bulkLimit` refusal as a defensive backstop that the selection bound makes unreachable through the UI.
- A run may push older entries out of the 50-entry salvage history; the history is a convenience log, not an audit record.
- **Component complications are collected onto the aggregate card and relayed in BATCH, never per row.**
  Each row is its own resolution and fires its own complications, but the run posts one aggregate card and **zero** per-row complication messages, while still running every row's macro.
  The batch is keyed on the addressed `(craftingSystemId, actorUuid)` pair, which is the relay's unit because both are GM-side authorization inputs (`recipes-and-steps/spec.md` § Complication Macros).
  An ordinary run addresses one pair and relays **one** message; a run that spans actors or systems relays one per distinct pair, bounded above by the 25-target selection cap stated above.
  A per-row relay is what is forbidden: it would silently lose the tail of a long run to the GM-side rate limit, on a path the player never sees.
  Batching also fixes the relay ordering and reduces the de-duplication to one key per pair rather than one per row.
  The collection rides the BULK CARD model rather than a run record, because a bulk salvage is not one run: each row has its own.
- The aggregate card's complication block is a **flat fired-complications section on the posted chat card**, rendered by the one renderer all four card builders share and carrying every row's FIRED complications in run order, each attributed by component name because a bulk card lists many components.
  It is **not** a forecast and has no hidden state: the card is written after the run has committed, from the already-redacted player-visible set (`publicComplications`), so a `gmOnly` complication cannot reach it even when a GM is the acting user.
  The entries are deliberately **not** de-duplicated across rows: each row is its own resolution, and collapsing two rows that fired the same complication would under-report what happened.
  The pre-run **forecast** group card is a different surface on a different screen — see § Player Salvage Surface, _Bulk complication forecast_ — and the two must not be conflated: the forecast is drawn before the commit and hidden by it, while this section is written after the run has committed, so a chat card could not be "hidden after the run commits" in any case.
- A bulk row acts on the **selected** participation when its card is the inspected one, and on the primary otherwise — the same acting-participation rule §Player Salvage Surface states for a single salvage.
- The listing is **not** reloaded from document hooks while a run is in flight.
  Each item's own item CRUD would otherwise reload the listing under the open panel roughly once per item, since the change subscription's trailing debounce coalesces nothing across items that each take a roll, a message create and up to three flag writes.
  Suppression is a **drop**, not a defer, and is implemented by reading the flag at fire time inside the handler — never by unsubscribing and re-subscribing, since the subscription is registered once for the app's lifetime.
  That makes the terminal reload load-bearing, so clearing the flag, running **one** terminal full reload and removing the progress notification are a **single exit-path obligation** discharged on every path including a throw; a flag left set would make the inventory permanently deaf for that session with no error.

_Stated residual:_ three config-shaped engine branches — `CraftingSystem.features.salvage` off, `Component.salvage.enabled` off, and an unknown system — return a bare `success: false` and therefore classify as `failed` rather than `skipped`.
The service's pre-flight classifies exactly these three as `skipped` before the engine is reached, and the blocked-reason vocabulary puts `salvageDisabled` ahead of the misconfigured reasons, so in the designed flow those branches are unreachable and the player correctly reads "Skipped".
They are reachable only when a GM toggles the feature between the listing snapshot and the call, which yields the wrong word for a correct non-outcome, with zero mutation, self-correcting on the reload the run already performs.
Stretching `misconfigured` to cover them would put "tell your GM" on a deliberate GM decision.

### Bulk Destroy

Permanently deleting the selected components, as a peer of bulk salvage rather than an outcome of it.

- Bulk destroy runs through the `destroyComponents` facade seam under the same gate as §Bulk Salvage Execution — an `actorId` per target, never a uuid, no persisted-selection fallback, and an unresolvable actor refused as `notPermitted` rather than retargeted.
- It deletes **whole stacks** on the **target actor** only.
  That is what destroying a thing means; the gesture carries no quantity control; and salvage's one-unit-at-a-time rule comes from the GM-authored `salvage.ingredientQuantity`, for which destroy has no analogue and which destroy never reads.
  A listing row's sources may span actors while the document matcher takes one actor, so the count the panel shows and the count the confirmation names are the **target actor's** units (see `data-models` requirement 17).
- It is **not** gated on `CraftingSystem.features.salvage` or a component's `salvage.enabled`, and it posts **no chat card**.
  A player can already delete their own owned Items from the Foundry sheet, so this adds ergonomics rather than capability, and a blocked-for-salvage row is often exactly the row a player wants gone; a result card reports what an activity produced, and this produces nothing.
- It reports the units **actually deleted**, derived from the documents the delete returned rather than from the ids requested.
  A `preDeleteItem` hook returning false drops individual ids silently while the rest of the batch deletes, so a vetoed row is **reported to the player rather than counted as destroyed**.
  A stale id — one whose document went away between the panel snapshot and the confirm — is a distinct story from a veto and is reported as such: it was never submitted, so no hook refused it.
- The confirmation names **both** the row count and the unit count, so the whole-stack rule is legible before the fact.
  The target set is resolved **once, before the dialog opens**, and the facade executes against that snapshot without re-prompting; the listing reloads on world-time, scene and source changes, any of which can fire while the modal stands.
- An active run referencing destroyed documents is **not** cleaned up — run maintenance prunes deleted _content_, not deleted _documents_ — so such a run fails when it resumes.

### Interactive Roll Prompt (path-agnostic)

A check-bearing execution accepts a per-call `interactive` flag (default `false`, keeping macros/API silent).
Every check-bearing execution that accepts `interactive`, the Journal run command included, also accepts `additionalDice` (default 0), honoured only when non-interactive, where an interactive call's prompt chooses instead.
An invalid, unoffered or unaffordable value, or a non-zero value while additional dice are unavailable, refuses with a reason and is never clamped.
When `true`, the shared system-agnostic dialog (`src/ui/svelte/apps/crafting/rollPrompt.js`, `promptCheckRoll`/`buildInteractiveRollOptions`) prompts the player to roll; a dismissed prompt yields `{ success: false, cancelled: true, results: null }` with guaranteed zero mutation, distinct from `success: false`.
The flag is a per-call decision, consumed uniformly by the crafting store, salvage (inventory) store, alchemy store, gathering view, and the Journal's run action (`advanceCraftingRun` for a legacy run, the versioned `execute` command otherwise); `CraftingEngine.craft` discards any phantom run created by a cancelled interactive call.

- **One modal, one header.**
The prompt renders in Fabricate's shared modal chrome, the `Modal` component, never in a Foundry dialog, so it has one header: the activity check as its title and the actor and subject beneath it.
It mounts over the Fabricate window the player started the roll from, unless that window is minimized, whatever the input device: the control that starts a roll records its own window for as long as the roll it started runs.
Only when no control recorded one does it fall back to the window holding focus or, when focus is nowhere, the window under the pointer.
Any other call, such as a companion or macro, mounts it on a themed standalone layer on the page that stays frontmost and that closing removes.
When the window hosting it closes, the prompt answers with the not-confirmed shape and unmounts.
It is 500px wide within the viewport, and when crowded only its body scrolls while the footer stays visible.
A stray outside click never dismisses it; Escape and the close control dismiss it with the not-confirmed shape, focus enters it on open and stays inside it, it keeps every key from Foundry's window-level keybindings while open, and focus returns to the opener on every exit, or to the window hosting it while the opener is still disabled.
- **Order and controls.**
The body reads: a generic dice glyph beside the formula and, when the check has one target, its DC chip (`DC N · meet or beat` inclusive, `DC N · beat` strict); the applied modifier chips or the bounded player choice; the situational bonus; roll mode; then the footer.
A roll-over check against a character value names its number a target, never a DC: `Target N · meet or beat` or `Target N · beat`.
The roll mode is the shared `Select`, whose options are Fabricate's own labels over the legacy `publicroll`/`gmroll`/`blindroll`/`selfroll` tokens, defaulting to the client's supported setting and otherwise to a public roll.
A check whose advantage offer is empty shows one Roll (`data-action="roll"`).
Otherwise the footer shows Disadvantage (when offered), Roll and Advantage in that order, each outer action carrying the sub-label its rule states.
Advantage eligibility follows the check's advantage rule and is no longer tied to a plain `1d20`.
Roll is the form's only submit button, so Enter from any field rolls normally and never with Advantage or Disadvantage.
Displayed comparison and applied modifiers come from the actual normalized runner and the selected formula contributions, and existing result keys are unchanged.
The posted roll's chat flavor, on the direct and versioned paths alike, carries the `(DC n)` suffix only for a summed roll-over check against a fixed DC; any other evaluation posts no DC in its flavor.
A summed pass/fail roll under a target or against a character value carries `(Target n)` instead, naming the final target — the anchor plus every settled benefit, the number the prompt chip and the result's Target row show — placed before any appended modifier label.
A routed roll of any other summed evaluation names no target in its flavor, relative or fixed-range, because each tier grades against its own threshold, and a secret Journal roll names none.
A counting check's flavor carries the `({n} successes needed)` suffix (`(1 success needed)`) in the same place, never `(DC n)`, and a secret handoff carries neither.
- **The count prompt.**
A `product: 'count'` check shows no formula and no DC chip; its body instead reads a pool line (`{pool}d{die} · each {comparison} {threshold}`, the chat card's own wording so the two cannot disagree), a rule line and a successes chip ("N successes needed").
The pool line shows the SETTLED pool, floored after every benefit, and the settled threshold, and updates as the player's picks and flat bonus change without constructing or evaluating a Roll; a pending rolled bonus reads as `{pool}d{die} + {formula} dice · each {comparison} {threshold}` when bonuses add dice, or `{pool}d{die} · each {comparison} {threshold} + {formula}` when they move the threshold, and the line is announced politely.
The rule line states the effective per-die threshold, whether it came from a character value (`(character value {v})`) and how far modifiers moved it, signed by the benefit so a +1 bonus reads `moved +1` in either direction, then the actual explode and cancel faces (`explodes on 9 or above once`, `2 or under cancels a success`) — the authored face, never the default one.
A settled pool at or below zero that fails shows a warning `Notice`, "This roll fails automatically: the pool is reduced to zero.", and Roll stays enabled unless additional dice are enabled and even the most dice the player can buy cannot lift it, when each roll action whose pool stays at zero is disabled with a note (judged per action by `resolution-modes/spec.md` § Additional Dice).
No such warning shows while a pending rolled bonus could still add dice.
A Tool bonus is rolled when the check is prepared, so the prompt's pool already carries its total; a rolled Tool contribution handed to the check runner unsettled is pending instead, with or without additional dice, so it shows no zero-pool warning, the pool line names it, and reachability never disables an action that could succeed with it.
No retained formula, DC, expression or path is shown on a count prompt, single or bulk, and the prompt gains no focusable control of its own other than the additional-dice stepper.
The same count region serves the single, bulk salvage and Journal prompts, which forward the settled threshold source and anchor and the explode and cancel faces as numbers and enums only; the unentitled public prompt allowlist is unchanged.
Its modifier-destination copy and situational-bonus help ("Each adds dice"/"Each moves the threshold") replace the summed wording, matching `pool.modifierDestination`.
A hidden or redacted pool, meaning its `pool`, `die` and `threshold` are all unresolved, shows neither the pool line nor the rule line, but keeps its successes chip and modifier-destination wording, and never falls back to the retained roll formula or a summed DC.
A fixed-range routed count check reads no `pool.required` either, so its prompt shows no successes chip, matching a fixed-range routed sum check's own missing DC chip.
- **Additional dice.**
  With additional dice enabled on a counting check (`resolution-modes/spec.md` § Additional Dice), the prompt offers an `Additional dice` control between the situational bonus and roll mode, drawn in the shared `<Well>`: its title, a resource line and a spend line, the shared `Stepper` from 0 to the limit at the row's end, and one `Notice` beneath.
  The stepper defaults to 0, so opening the prompt and pressing Enter spends nothing; the shortfall is stated and never pre-selected.
  The lines read `{resource} {available} available · Spends {n} {resource}`, or without a resource name `{available} available · Spends {n}`, inked `--fab-text-muted`.
  Its states, the first that holds winning, are:

  - **unavailable**: the stepper disabled at 0, `{resource} unavailable · Spends 0` (`Unavailable · Spends 0`), and an info message naming the reason, never `{n} available`; an unreadable value reads `{actor} has no {resource} value · Spends 0` (`{actor} has no value to spend · Spends 0`) instead;
  - **unreachable**: a danger message, `Cannot reach {needed} successes.` followed by `{pool} dice need at least {shortfall} more, and at most {max} can ever be added.` or `…, and you can afford {limit}.`, or `Cannot reach {needed} successes with these dice.` when no die can qualify, with each footer action disabled by resolution-modes § Additional Dice and a note naming what is disabled.
    When Advantage can still reach, the message opens `Without Advantage, these dice cannot reach {needed} successes.` (`…reach 1 success.`) in place of `Cannot reach {needed} successes.`
    When modifiers take the pool below zero and it fails at zero (`zeroPoolFails` on), its reason reads `Modifiers reduce the pool below zero, so at least {shortfall} dice are needed, and at most {max} can ever be added.` (`…, and you can afford {limit}.`);
  - **shortfall**: a warning, `At least {shortfall} additional dice needed to be able to succeed.` (`…to succeed without exploding dice.` when the pool explodes), or a success message, `At least {shortfall} additional dice are needed. You have enough.`, once enough are chosen;
  - **unaffordable**: the stepper disabled and an info message, `Not enough {resource} to buy a die.` (`Not enough to buy a die.`).

  A rescued unreachable attempt keeps its danger message, which adds `A trigger on this check can still succeed it.`, and every action enabled.
  The block note sits under the footer's action row as a status region in danger ink.
  With every action disabled it reads `Rolling is disabled: this attempt cannot reach the successes it needs.`, or `Rolling is disabled: the pool is reduced to zero, and the dice you can add cannot lift it.` when each fails for a zero pool; with Roll and Disadvantage disabled it reads `Only Advantage can reach the successes needed.`, and with Disadvantage alone `Disadvantage cannot reach the successes needed.`
  A disabled footer action stays in place with `aria-disabled` and an `aria-describedby` naming the note, never the native `disabled`, and initial focus never lands on it: the modal focuses the first of the bonus field, an enabled stepper, an unblocked Roll and an unblocked Advantage, else its close control.
  Neither Enter nor a click rolls a disabled action, and the prompt stays answerable once a bonus change unblocks it.
  The pool line and zero-pool notice include the chosen dice.
  It names no path or macro.
  A secret or unentitled prompt shows only the resource and spend lines with the unavailable or unaffordable message and disables nothing; a progressive or prepared routed prompt also states no needed count or shortfall, though an unliftable zero pool still disables its actions.
  The answer carries `additionalDice`, re-bounded on return: a non-integer, negative or above-limit value refuses with its reason and is never clamped, and a headless answer buys 0.
  A refused choice or spend raises one warning notice naming its reason from the surface that started the attempt, and a roll that could not complete after its spend raises `{n} {resource} spent; the roll could not be completed.` (`{n} spent; …`).
  The crafting, alchemy and gathering surfaces run the Journal run command, so they also receive its reply shape: a reply carrying a top-level `additionalDiceRefusal` raises only its per-reason sentence, never the generic refusal message beside it, and a non-success reply carrying a top-level `boughtDice` above 0 raises the spent notice before the reply's own refusal message.
  Salvage, single and bulk, rolls immediately and receives the immediate shape.
- **The roll-under target chip.**
A summed roll-under check's target chip names the target after the player's applied flat modifiers, any Tool bonus and a typed flat situational bonus, all of which raise it: `Target {T} · stay at or under` (inclusive) or `Target {T} · stay under` (strict).
A contribution still to roll — a rolled modifier or a typed dice bonus — is named beside the settled number as `Target {T} + {formula} · stay at or under`, never averaged in, and text the dice engine rejects (`Roll.validate`) is never named as pending.
Choosing picks and typing update the chip without constructing or evaluating a Roll.
Beside the chip, wrapping beneath it, a character-value target's explanation line always names its basis — the acting character, the exact expression the GM authored and the value it resolved, `Sera Vane @skills.smith.level 12` — then the Difficulty Adjustment by its tier name (`Hard Work −2`, else `difficulty −2`) and each benefit that raised it (`tools +1`, `modifiers +1`, `situational +2`), joined by middots with the true minus sign and `×½`.
A fixed target's line stays empty unless a Tool bonus, a flat modifier or a typed flat bonus raised it, in which case it reads `Base {base}` followed by whichever raised it.
The chip and its line sit in one persistent `aria-live="polite"` region, so each change is announced from the same node; a roll-over prompt renders neither the region nor the line.
A roll-under prompt's formula note reads `The dice are compared as rolled.`, its modifier choice states `Each raises the target.`, and its bonus help reads `A bonus raises the target. A rolled bonus such as 1d4 is rolled first, and its result is applied.`; the roll-over help keeps `A rolled bonus such as 1d4 is rolled with the check.`
The displayed formula never carries a roll-under benefit.
- **The situational-bonus offer.**
A check whose `offerSituationalBonus` is `false` shows no situational-bonus input, caption or help, so the modal's initial focus falls through to Roll; Enter still rolls and Escape still dismisses.
The offer is display only: `allowsSituationalModifier` stays the authority gate, and a bonus supplied programmatically, by a companion, in a forwarded decision or on a prepared Journal check still applies.
A bulk prompt hides the field only when every subject with a usable check has its offer off, and a typed bulk bonus is applied only to the subjects whose own check offers it.
A companion's Standalone Check Roll always offers the field.

- **The companion path opens the SAME dialog, on the EXECUTING GM's client.**
A Standalone Check Roll published to a companion (`companion-api/spec.md`) opens this dialog and no other — never the subject player's client, and never a relayed one.
Its chat flavor and its dialog titles are built from the caller's own `label`, defaulted to a **localized activity noun** so that no flavor can render `undefined` and none can render a doubled "check check".
Its bulk prompt's item count is the caller's **whole batch**, not the usable subset, so a batch in which some formulas cannot roll still reads as the number of things the player queued.
A dismissal is reported to the caller as `cancelled` with **zero mutation**, which is the property that capability exists to preserve.
A companion's interactive count request opens the count prompt above on the standalone overlay (`.fabricate-standalone-overlay`) when no Fabricate window started it, and grades against `pool.required`.
- **Crafting-only "Check modifier" group.**
When — and only when — the caller supplies `rollOptions.modifierChoice`, the dialog renders one extra control between the formula block and the situational-bonus input: a fieldset legended "Check modifier" holding one input per eligible modifier, each showing that modifier's icon, its label, and a signed value chip (`+3` / `0` / `-2`).
The **input type follows the descriptor's `maxPicks`**, which is clamped into `[1, options.length]`: at 1 it is the pick-one **radio** group it has always been, and above 1 it is a **checkbox** group whose legend states the bound in words ("Pick up to 3").
The two are not interchangeable — a radio group that permitted several picks and a checkbox group that permitted one would each lie about the control — so the type is chosen from the bound rather than fixed.
The best legal selection is pre-checked, and the confirmed choice returns the checked ids as `chosenModifierIds` (falling back to the descriptor's `defaultSelectedIds` when no selection is submitted, as on the headless path with no page to render into; a legacy single `chosenModifierId` is still honoured).
Above 1, the dialog disables the unchecked inputs once `maxPicks` are ticked and releases them again when one is cleared.
That is a UI affordance only: `evaluateCheckRoll` re-imposes the same cap on the returned selection, since a UI control's constraint is never the invariant.
A descriptor carrying no usable `maxPicks` renders — and is reduced as — a single pick, so a descriptor built before the field existed cannot silently widen.
This group is only the presentation of the crafting-check `playerPicks` combination rule: which modifiers are eligible, when the group is offered at all, the pre-selection and its tie-break, and how the picks SUM into the appended modifier term are normative in `resolution-modes/spec.md` §Check Source, not here.
**CRAFTING and SALVAGE supply a `modifierChoice`** under `playerPicks`, and their dialogs render the modifier fieldset on the same terms; salvage passes one exactly as crafting does.
**GATHERING supplies one for a formula-rolled run that is not blind**, built by `prepareGatheringModifiers`; a blind run supplies none and rolls the best legal selection (`resolution-modes/spec.md` §Check Source is normative).
A roll under any other combination rule passes none — including `bySubject`, whose selection was already made at authoring time — so no `modifierChoice`, no fieldset.
On a direct runner the formula line ends in a trailing `+ (modifier)[Modifiers]` slot while the choice is unanswered.
A versioned Journal prompt shows its prepared formula without the slot or any flavour label, with the choice offered beneath it.
On both paths the formula line omits the terms of the modifiers the prompt itemises as chips: the producer passes a display formula, the base with any Tool terms and the deferred slot, beside the rolled formula, which is unchanged.
After confirmation, the selected legal modifiers and any valid situational bonus enter the shared placement plan; under the active sum/over evaluation they keep their existing appended formula order.
Under any other evaluation, rolling contributions evaluate once outside the main check and share its chat visibility, while cancellation still creates no new modifier roll, check roll or message.
- **Pre-resolved roll decisions.**
A caller MAY supply a `rollDecision` (`{ bonus, rollMode, advantage, additionalDice }` — the prompt's own return shape minus `confirmed`).
The executing client re-validates `additionalDice` against the limit a fresh read of the resource allows and never clamps it.
The evaluator then treats it as an already-answered choice and **never opens the modal**, running the identical downstream code: the check-modifier append, the check's advantage rule (the keep transform, a bonus-die contribution or a pool change), the situational-bonus append, the formula-validity net and the effective roll mode; a decision naming a choice the rule does not offer rolls normally.
With no decision supplied every existing path builds a byte-identical options bag, so single-item salvage, crafting, alchemy and gathering are unchanged.
A decision carries **no `confirmed` key** and MUST NOT be read as a cancellation; only an explicit `confirmed === false` is one.
A decision supplied without a prompt function must still apply, or the base formula rolls and the player's answer is silently discarded.
Only the salvage runners attach a decision today — one gate (`CraftingEngine._salvageRollOptions`, which delegates to `salvageRollOptions` and also carries a group roll's `group`) serving all three salvage check paths, so a fourth salvage runner cannot ship without it — because putting the attachment in the shared prompt module would advertise pre-resolved-roll support the crafting and gathering paths do not wire.
- **The bulk prompt.**
A bulk run answers **one** prompt whose answer applies to every roll in the batch, and the dialog's own note says so.
It shows **no formula and no DC** — a batch has no single subject — and instead lists each subject as a row with its display-only need, the situational-bonus input and the roll-mode picker.
A need is the subject's finite DC, "No check" for a subject with no usable check (never an invented fallback DC), or "No single target" for a routed fixed or progressive check; it never drives evaluation.
A summed roll-under subject against a fixed target reads `Target N`, and a summed subject reading a character value reads "No single target" in either direction, because its target differs per character.
When every subject rolls under, the bonus help is the roll-under help above.
The note that one choice applies to every roll renders on every bulk prompt, including a count-only companion call with no subject rows, which keeps its controls and its normal result.
The heading names the activity and, for a batch of one actor, that actor with the item count; a caller that names neither reads "Bulk check" over the item count.
Advantage is offered only when **every** usable-check subject's advantage offer includes it, and Disadvantage only when every one includes Disadvantage, computed from the crafting system's authored checks rather than from the listing projection, which carries no formula at all.
A sub-label shows only when it is identical for every subject; otherwise the buttons render with no sub-label.
Each roll applies the one answer by its own check's rule — Advantage on a `2d6` subject and a `1d20` subject in the same batch keeps each subject's own dice.
It is all-or-nothing across those subjects: offering a choice only some rolls could honour would be a lie about the rest of the batch.
The prompt is not shown at all when no selected item has a usable check, and dismissal returns the same not-confirmed shape the single-item prompt returns.
One additional-dice choice applies to every eligible roll, offered only when those rolls share one actor and one resource.
Otherwise the control renders its title in the shared `<Well>` with no stepper and an info `Notice`, `Rolls in this batch use different resources, so no dice can be added.`
Its limit counts the eligible rolls only, its maximum is the lowest any of them allows, and the total spend is shown before confirming: `Spends {n × rolls} {resource} across {rolls} rolls ({n} each)`, or `Not enough {resource} to buy a die for every roll.`
Each footer action is disabled only when every covered roll would be disabled under it on that roll's own prompt (`resolution-modes/spec.md` § Additional Dice); when every action is, the note reads `Rolling is disabled: none of these rolls can reach the successes they need.` (`…this attempt cannot reach…` for one roll), and otherwise the single prompt's per-action notes apply.
A row gains the suffix `· cannot reach` in danger ink after its need only when no offered action can reach it and it states a needed count.
A refused choice cancels the whole batch with zero mutation, and a resource that runs out mid-batch stops it with `{resource} ran out after {done} of {rolls} rolls. The rolls already made stand.`

### Result Chat Cards

- Crafting and salvage share one card format (built by `buildResultCard`): the subject, recovered/produced results, consumed/forfeited items, broken tools, and failure reason.
- The card appends the **rolled check total** as its own row, mirroring the salvage summary's "with a roll of N" rule: rendered only for a finite value and omitted for a no-check guaranteed craft/salvage (`rollValue` null).
  The total is the RAW roll (`checkResult.data.total`), not the progressive awarding value, so a forced crit shows the natural roll rather than the `MAX_SAFE_INTEGER`/`0` award sentinel.
  A public crafting card replaces that row with its dice line (below), and a public salvage card keeps it.
- **A card whose check is not public states no roll total.**
  A check rolled as a gmroll, blindroll or selfroll, a secret prepared check, and a check whose executed visibility is unknown are not public, and their crafting, salvage and bulk salvage cards carry no `Roll n` row, no dice line, no evidence rows, no count summary or tiles and no Botch pill, in their content or their flags.
  Every client receives a message's content and flags whatever its whisper or blind setting, so the card is not whispered to compensate, and a carried award roll would make a whispered card visible to every client anyway.
  The outcome stays: a crafting card keeps its Success or Failure pill, and every card keeps what was produced, consumed and broken.
  The check's own Roll is posted by its own message under its roll mode, and Foundry decides who sees it.
- **A public check's Roll rides its result card.**
  For a public, non-secret check the crafting card of a Journal run and the single salvage card carry the check's evaluated Roll, followed by its pre-rolls and then any rolled result amounts, in the message's `rolls`, so one message both states the outcome and sounds and animates the dice, and no separate roll message is posted.
  The carried Rolls are the ones the check evaluated, rebuilt from their serialized data where the card is posted by the GM authority, and are never rerolled.
  A card carrying a check Roll names the public mode in its create options: `ChatMessage.create` applies a visibility mode only when one is passed, so the option states the card's visibility rather than leaving it to that default.
  Where the GM authority posts the card, a card carrying a check Roll is authored as the user who asked for the check, taken from the sender the transport attested and never from the request's payload, so the dice are drawn as that user's; a card carrying no check Roll keeps the posting client's own author.
  The carried Rolls are ordered so that one bearing dice leads whenever any does, and otherwise keep the order above, because a dice-animation module reads the first Roll to decide whether the message has dice at all.
  An initiator the operation refuses the roll handoff to gets no Roll on the card either, so a roll they may not see is posted nowhere.
  A public roll whose card is not posted — the system's chat output is off, or the card could not be created — still posts its own roll message, so the dice are never lost.
  A bulk salvage run keeps one roll message per item beside its aggregate card, a craft resumed on a run that predates the Journal lifecycle keeps its separate roll message, and a gathering roll keeps its own message because the gathering card states no roll.
- **A crafting card whose check rolled states its outcome.**
  Below the header it carries a `Success` or `Failure` pill (`fabricate-craft-chat__result`), its tone mixed into the chat ink so it reads inside Foundry's own message; salvage and bulk salvage cards carry no pill.
- **A summed check states its executed evidence.**
  For a public, non-secret summed check (`publicroll` on V13, `public` on V14) the crafting card's dice line replaces the roll row: the executed formula with each top-level dice term's kept faces, and a bracketed term that is the lone content of its brackets annotated the same way after the closing bracket (the advantage or disadvantage bonus die, `(1d6)` reads `(1d6) (2)`; a compound bracket group — a second operand, a function argument, or flavour carried inside the same brackets — stays unannotated), then the total, `1d20 (14) + 3 + 7 modifiers = 24`, and under a roll-under check `3d6 (2 + 4 + 3) = 9, compared as rolled`.
  A flavoured modifier term is named in words (`7 modifiers`) and a typed character path by its path (`3 @abilities.int.mod`); the dice line names only what the executed formula records, so prototype term labels that are not stored (`prof`) are not shown.
  The crafting and salvage cards and each bulk salvage subject then state evidence rows.
  A roll-high check against a fixed DC states `Needed` (`DC {T}, meet or beat`, or `DC {T}, beat` when strict) and `Margin` (`{±n}`).
  Every other summed check states `Target`, `Pre-rolled` and `Margin`:
  - `Target` reads `{T} · {character} {expression} {value}, {tier} {adjustment}, tools {±t}, modifiers {±m}, situational {±s}, group {±g}`, such as `14 · Sera Vane @skills.smith.level 12, Hard Work −2, modifiers +1, situational +3`, naming only the parts the record holds; a record without the typed formula reads `character value {v}`, one without the tier's name `difficulty {adjustment}`, a fixed anchor `fixed`, and a record without terms the bare number;
  - `Pre-rolled` reads `{label} {formula} rolled {n}, raising the target` for each pre-roll that landed on the target (`lowering the target` for a disadvantaged bonus die, labelled `Disadvantage`, whose unsigned roll the target loses), joined by semicolons, with the one pair of brackets the resolver wraps a rolled modifier in dropped and an unlabelled one named `Tool`, `Modifier` or `Situational`;
  - `Margin` reads `{±n} under the target` under a roll-under check and `{±n}` otherwise.

  A fixed range, an Otherwise tier and a progressive result have no target, so they state neither a target nor a margin, and a legacy record omits every row its evidence lacks.
  Every row is read from the executed check result alone, never from later actor or configuration state, and every `{token}` fills in one pass, so a label containing `{total}` is stated literally.
  Each row is escaped literal text in which no `[[`, `@path`, `@Name[…]` or `&Name[…]` shape survives for either Foundry enrichment pass or a game system's enricher, because a word joiner follows each; an `@path` may break only after its inner dots.
  A system enricher with no sigil (such as StarWarsFFG's `:ability:` or `[AB]`) is not neutralized, and because Foundry re-walks text nodes after each pass it can also match text an earlier pass inserted; this is an accepted known limit.
  A gmroll, blindroll or selfroll card, or a secret one, states no `Roll n` row, no dice line and no rows, because every client receives a message's content and flags whatever its whisper; the card is never whispered to compensate, no check Roll or pre-roll Roll joins its `rolls`, and it gains no evidence flags.
- **A ROLLED result amount states its roll beside the produced line** on the crafting and salvage card, in the same `{formula} = {total}` shape and the same treatment the card's rolled-check-total row uses, so the run that says what was produced also says what produced it.
  An EMPTY AWARD — a total of zero or less, which creates no item — is stated as its own row naming what produced nothing, never omitted, because a player who watched the dice fall is owed the outcome.
  The card reads the roll the award recorded and never re-rolls it.
  The recorded formula has its `@` references read for the crafting character at roll time and its dice as written (`1d4 + @abilities.str.mod` reads `1d4 + 3`), so the card states the roll as it was made after the character changes; a formula that does not then read as a valid formula is recorded as written, and an amount recorded earlier reads as it was recorded.
  The evaluated rolls are carried in the message's `rolls`, which is what sounds the dice and animates Dice So Nice; the custom card content survives that, and neither card is ever whispered, so carrying them hides it from nobody.
  The gathering card states no roll — it has its own builder and its own row shape — and the run journal is where a gathered amount's roll is read.
- **A card lists the currency credits and knowledge grants its craft awarded**, as rows of the results section after the created Items, each drawing its kind's glyph in place of an image.
  A credit reads its label, when authored, beside its amount and unit, states a rolled amount's roll in the same `{formula} = {total}` treatment, and carries its reason; an empty credit is stated rather than omitted.
  A grant names the recipe it taught and says whether it was learned or already known.
  A rolled credit's evaluated roll rides the message's `rolls` after the rolled Item amounts.
- **A card states a reward still to pick**: a result group whose chooser is the player awards nothing at the stage, so its card adds one row, "A reward is waiting to be chosen in the Journal", and the group's count roll rides the message's `rolls` after the credit rolls.
  The selection roll appears only on the card of a group whose chooser is a roll.
  The settle posts its own card, listing what was claimed, when `features.chatOutput` is on.
- **A counting check states its executed dice.**
  For a public, non-secret counting check (`publicroll` on V13, `public` on V14) the crafting, salvage and bulk salvage cards show the die tiles and the count rows, and the summary line `{pool}d{die}, each {sym} {threshold}` replaces the numeric roll row.
  Each active die is one tile in roll order with its marks combined (qualified, cancelled and exploded, each by its Font Awesome glyph), and each explosion roll is its own tile straight after the die that produced it.
  The rows are `Success on` (only when the threshold read the character or modifiers moved it), `Count`, `Needed` (`{required} · margin {±m}`, or `{required} · a net below zero is a botch`) and `Pre-rolled`; a pool reduced to zero states `Pool` and `Result` instead, shows no tile and prints no roll total, and names dice that Disadvantage removed as a `disadvantage` penalty.
  A failed count that netted below zero reads `Botch` in place of the Failure pill.
  That evidence is handed to the card builder at post time from the engine's own execution and is never persisted into check data, run history, a roll handoff or message flags; a secret check keeps it inside the authority.
  A gmroll, blindroll or selfroll count card, or a secret one, shows no net, no count rows and no tiles, and the card is never whispered to compensate.
  A public count card carries its count Roll and pre-rolls on the rule every public check follows, a card that is not public carries neither, and the gathering card stays roll-free.
  A count check that bought dice reads its summary `{pool}d{die} ({unbought} + {bought} bought), each {sym} {threshold}`, adds an `Additional dice` row, `{count} bought · spent {count} {resource}` (`{count} bought · spent {count}` without a resource name), and dashes the tiles of the original dice they added, marked `bought`, under the same public, non-secret gate.
  The crafting result box and the salvage roll summary state the same row and tiles, and a refused spend posts no card.
  `data.boughtDice` (`data-models/spec.md` § CraftingRunStepState) is the one part of this evidence the check data keeps, and it names no resource.
- **A complication line names a stage by its stand-in while its hidden result was not awarded.**
  Every client reads the card, so a stage of a recipe whose hidden result was not awarded names the stand-in (the GM's name for it, or "Unknown item") in place of the component.
  The complication's own name and description still show, because its own visibility setting decides them.
  An awarded item is named everywhere it is reported, chat included, because it exists; another player who reads that card still sees the stand-in in their own Crafting tab until their character makes it.
- The card is posted only on resolved success or rolled failure — never on cancelled, misconfigured, or time-gated outcomes.
- Posting is gated by `features.chatOutput` (default on); `ChatMessage.create` failures are non-fatal (logged only), so a chat error never aborts the craft/salvage.
- Gathering posts its own result card under the same `features.chatOutput` toggle.
- **A bulk salvage run posts ONE aggregate card**, and the per-item cards are suppressed.
  Suppression is a `salvage()` option gating **both** poster call sites — the rolled-failure path and the success path — because a missed thread would post the aggregate card plus one stray per-item card for every failed row.
  The card carries N subjects, each with its own roll value, tier step, outcome and message, plus recovered / consumed / broken-tool lists aggregated by name, and it reuses the shared card markup atoms rather than a second copy of them.
  A subject whose check is not public states no roll value, on the same rule as the single card.
  A subject appears iff **its own** system's `features.chatOutput` is true, and nothing is posted at all when no subject qualifies — not an empty card.
  Per-roll dice posts are deliberately **not** suppressed, since they are the Dice So Nice trigger, so N items produce N dice messages plus one aggregate card.
  A subject's roll total, tier step and broken-tool evidence reach the card only through the salvage **run record**, so a runless call correctly contributes no tool section and no tier step; the raw roll total is preferred over the top-level value for the same reason the single card prefers it, and because the top-level value is threaded only on the success return.
- **Message visibility is applied to the message data BEFORE creation.**
  A message's legacy roll-mode CREATE OPTION is honoured only for a message carrying rolls, and the aggregate card carries none — so passing the option to `create` maps nothing and posts a blind run's whole result table publicly.
  **One capability probe selects the applier AND the token vocabulary together**, because the two Foundry generations have disjoint vocabularies and crossing them fails in both directions: a legacy token handed to the newer applier throws, and a newer token handed to the older applier silently posts public.
  The translation reuses core's own legacy map so the card cannot drift from the dice messages beside it, and a token with **no** entry in that map is passed through **unchanged** rather than defaulted — defaulting to public would silently downgrade a client default outside the legacy vocabulary, which is the exact leak this edge exists to close.
  The **speaker is set before** visibility is applied, because the in-character branch reads it unguarded.
  It is the single target's actor for a one-actor run and an explicit alias naming the acting user for a multi-actor run, never inferred — an inferred speaker falls through to the controlled tokens on the canvas, so a GM with an unrelated NPC selected would have the card attributed to that NPC.
  A blind run's card is whispered **and** blind, so its own author sees hidden content; that is correct, the in-panel report is their feedback channel, and the blind flag must not be dropped to "fix" it.
  The card is created with **`author`**, not the legacy `user` key the single-salvage poster still passes.

#### Scenario: A public roll-under craft states its evidence

- **WHEN** a player crafts against `@skills.smith.level` 12 with the Hard Work tier's −2, a library +1 and a typed situational `1d4` that rolls 3, and rolls `3d6` publicly for 9
- **THEN** the card carries the Success pill and the dice line `3d6 (2 + 4 + 3) = 9, compared as rolled` in place of the roll row
- **AND** its rows read `Target` `14 · Sera Vane @skills.smith.level 12, Hard Work −2, modifiers +1, situational +3`, `Pre-rolled` `Situational 1d4 rolled 3, raising the target` and `Margin` `+5 under the target`

#### Scenario: A private or secret roll-under card states nothing more

- **WHEN** the same craft is rolled as a private GM, blind or self roll, or its check is secret
- **THEN** the card keeps its pill, and states no `Roll 9` row, no dice line and no evidence rows
- **AND** it is not whispered, and carries no check Roll, no pre-roll Roll and no evidence flags
- **AND** the check's Roll is posted as its own message under its roll mode

#### Scenario: A public craft posts one message

- **WHEN** a player crafts through the Journal and rolls the check publicly
- **THEN** chat shows one result card, which states the outcome and carries the check's Roll and its pre-rolls in its `rolls`
- **AND** no separate roll message is posted for that check

#### Scenario: A public roll with no card still posts

- **WHEN** a player rolls a crafting or salvage check publicly in a system whose chat output is off
- **THEN** the check's Roll is posted as its own message, as it was before the card carried it

#### Scenario: A private or secret check's total reaches no client

- **WHEN** a craft, a salvage, a bulk salvage or a gathering attempt rolls its check as a private GM, blind or self roll, or its check is secret
- **THEN** no result card the run posts carries the roll total or any check evidence in its content or flags
- **AND** the same run rolled publicly states the total on its crafting, salvage and bulk salvage card, while the gathering card states no roll in either case
- **AND** the check's own Roll message is posted under its roll mode and is outside this rule

#### Scenario: A routed roll-under craft lands on Otherwise

- **WHEN** a relative routed check multiplying a character value rolls above every tier's threshold and lands on its Otherwise tier
- **THEN** the card carries the Failure pill and the dice line, and states no `Target` and no `Margin` row

#### Scenario: A check that cannot read its target refuses

- **WHEN** a player crafts a recipe whose check reads a character value the crafting character does not have
- **THEN** the craft refuses with "Crafting check cannot roll: the character value its target reads was not found." before any prompt opens
- **AND** no chat card and no roll message is posted, and the recipe's check card shows the unresolved sentence

#### The GM-only complication card

Posted to the elected GM alone when a resolution's fired complications reach them over the
complication relay (`recipes-and-steps/spec.md` § Complication Macros).
It is built by `buildGmComplicationCardContent`, not by the shared complications renderer the
four player-facing cards draw: that renderer's row is three player-safe strings on one line,
and this one additionally says why the complication fired, marks the acting client's
unverifiable claim as a claim while doing so, reports the GM-side effect roll, and reports a
macro that was skipped or threw — none of which may ever reach a player surface.

- **A row is a VERTICAL STACK of labelled sections, never a run of columns.**
  In source order: a head line carrying the complication's name with its severity eyebrow at
  the right; a muted context line naming the component that carried it and, for a `visible`
  complication, that the player saw it too; the GM's authored description; then **Why it
  fired**; then **What happens**; then **Needs your attention**.
  A section with nothing to say is OMITTED rather than drawn empty — an empty "What happens"
  heading reads as a consequence that failed to render, and a complication that only narrates
  legitimately has none.
  The stack is what the row is FOR: its content is several independent statements about one
  complication, and the previous single-line treatment hung them off the `<li>` as flex
  siblings, which rendered a five-letter severity down three lines inside a 140px grid track.
- **Every rule the GM row adds is reached through the card's `--gm` block modifier**, which no
  player-facing card emits, so the player complication row and its two shipped rules cannot
  move.
  The structural half is asserted in `tests/component-complications-fire.test.js` and the
  RENDERED half — that the runs stack, that each heading sits above its own facts, and that
  the severity stays on one line flush right at chat width — in the engine-backed gate in
  `tests/crafting-chat-card.test.js`, against a negative control with the modifier stripped.
- **"Why it fired" is re-derived on the GM client, never relayed.**
  The clause set, the `match` mode and the roll-condition toggle come from the GM's own copy of
  the `craftingSystems` world setting, exactly like every other disclosure decision this card
  takes; the acting client contributes only the claimed bucket, which is asked no more than
  which of the GM's own stage clauses it satisfies.
  Relaying the acting client's `matchedConditions` is refused: it would be a fourth
  client-supplied claim on a payload specified as addressing-only, which
  `resolution-modes/spec.md` § Progressive Awarding turns down by name.
- **The reason is SOUND, not complete, and never guessed.**
  Every reason named genuinely contributed to that firing.
  A clause that may also have contributed but cannot be confirmed from the GM side is omitted
  rather than asserted, and a firing whose deciding clause cannot be named at all says so in
  one sentence rather than offering the most likely candidate.
  Three cases reach that admission and all are real: a `checkTrigger` this side cannot
  evaluate, a `rollCondition` whose dice this side never saw, and a claimed bucket no enabled
  stage clause reads.
- **A claimed outcome is worded as a REPORT; an authored condition is stated flat.**
  The stage bucket is the acting client's unverifiable claim, so each of its four sentences
  attributes it — "their game reports the roll falling short here" — rather than asserting it.
  The attribution lives in the sentence's own grammar rather than behind a separate label,
  because a "Reported by the acting client" prefix is a phrase a GM has to translate and
  discharges the same obligation less readably.
  A condition the GM authored is re-read from their own record and is therefore stated flat.
- **The consequence roll leads with its TOTAL, under the name the GM gave it.**
  `Acid damage: 10 (2d6)`, from `effectRoll.label` with the field's own name as the fallback.
  It is a consequence with no target and nothing to miss, so a `formula = total` form read as
  though it were the check the complication fired on.
  A `gmOnly` complication's roll happens on the GM client and states the formula it rolled; a
  `visible` one's happened on the acting client and reaches this card as a claimed number, so
  it states its provenance where the formula would otherwise sit.
- **The card carries NO stage position and no "needed N, rolled M" line**, though both would
  read well.
  `resolution-modes/spec.md` § Progressive Awarding rules the position off this surface: its
  referent is the acting client's ordered list, which this card does not draw and the GM has no
  view of.
  The threshold and the check total fail the same test and one more — neither is re-derivable
  GM-side, because a progressive threshold is a function of the ordered list, that order is the
  PLAYER's per-user preference and is never exported, and a threshold computed from the GM's
  authored order would be wrong exactly when the player reordered.
  Carrying them would make them the fourth and fifth client-supplied claims on an
  addressing-only payload.
  "Why it fired" therefore states the outcome in words rather than in numbers.

### Deferred (this iteration)

- No learn affordance renders on the Crafting tab; recipe learning is wired only through the Inventory surface (see `ui-system-studio/spec.md` §Books & Scrolls Surface and the Inventory learn path, `game.fabricate.learnRecipeFromInventory`).
- The Alchemy tab and the Journal cross-link remain out of scope for the player
  Crafting tab.

### Top-Level Tabs

The player app is a single shared window with a full-height left navigation rail.
The rail's geometry — a 72px column of labelled 44px icon wells, with the Journal's active-run count as a pip on its well's outer corner — is `design-system/spec.md`'s, under _Naming, announcement and hit targets are component obligations_.

- The player app carries five **Core** tabs, in this order: Crafting (always present), Alchemy (conditional — shown when at least one crafting system uses the alchemy resolution mode, `resolutionMode === "alchemy"`), Gathering, Journal, Inventory.
- Alchemy is the only conditional Core entry.
- Any tabs contributed by registered **player navigation providers** are appended after the Core tabs, grouped by surface in registration order and within a surface in the provider's own array order (see `ui-extension-points/spec.md` §Player Navigation Extension).
- A provider tab is rendered through the same rail control as a Core tab and is addressed by a namespaced route key, so a provider tab id can never collide with a Core tab id and Core never enumerates the ids it accepts.

- The one-tab rule governs the **Crafting / Alchemy pair only**, not the rail as a whole: if only one of those two tab types exists, show that one without a tab bar for the pair.
- If both exist, show the tab bar and default to last-used or Crafting.

### Opening On A Starting Selection

- `getFabricateAppClass().show('crafting', { recipeId })` opens the player window on Crafting with that recipe selected, and `show('gathering', { taskId })` with no `environmentId` opens it on Gathering with that task selected (`ui-gathering-app/spec.md` §Task Selection).
- It holds whether the window is closed, open on another tab, or open on a companion's tab.
- The recipe or task is resolved against the player's own listing, so one that listing does not carry — hidden, undiscovered or deleted — opens the tab exactly as a plain `show(tab)` does, reveals nothing about it, and shows no message.
  A recipe request always opens on the recipe list, never the shopping list, whether or not the recipe is listed.
- A listed recipe is selected, and the recipe list draws enough rows to hold its row, wherever it is in the list, and scrolls the row into view at its nearest edge.
  When the search or filters hide the row, they are cleared first, so the selected recipe always has a marked row on screen.
  They are session state the window does not save, so clearing them changes nothing the player stored.
  A recipe already selected is not re-selected, so its ingredient choices survive.
- It is a starting selection, decided once against a settled listing.
  The player may choose otherwise at once, and a later `show` without the id, leaving the tab, or closing the window drops it, so it is never restored.
  Each `show` that names an id is a new request and applies again.
- An id is read only on its own tab: `recipeId` on Crafting, `taskId` on Gathering.

### Crafting Tab

#### Player Crafting Projection

- The Crafting tab reads a redaction-safe `RecipeListingModel` listing built by
  the `CraftingListingBuilder` (the crafting analogue of the gathering listing
  builder).
- The builder is a one-directional, read-only collaborator over the existing
  crafting backend (`RecipeManager`, `RecipeVisibilityService`,
  `ResolutionModeService`, `CraftingSystemManager`); it never mutates state and
  never imports Foundry globals.
- GM and player viewers resolve through the one code path, so a GM bypass is
  honoured everywhere the visibility service honours it.
- Only recipes the visibility service marks `access.visible === true` are
  projected; everything else is filtered out upstream.
- The listing also carries `systems`: `{ id, name, description, img }` for each crafting system of a listed recipe, in the order its first recipe appears, and for no other system.
  The picture is the system's `img` or `null`, and nothing else of a system crosses to the client.
- The listing also carries `components`, the player component index of `data-models/spec.md` § Player component index, and each summary shown in full carries `usesComponentIds` and `makesComponentIds`; a redacted summary carries neither.
- Each `RecipeListingModel` carries `modeToken` plus a localized `modeLabel`
  (resolved through the resolution-mode label keys — the raw `simple` token is
  never surfaced to the UI), `browseStatus`, per-set `ingredientSets[].craftability`,
  an optional `check` descriptor, `outcomeTiers`, a presentation-only `duration`,
  and `result`.
  `result` reflects the recipe's PRODUCT STEP (see the Multi-Step Recipe Presentation
  section below), and a `simple` multi-step model additionally carries a `steps[]`
  per-step requirement projection (empty for single-step recipes and outside `simple`
  mode).
  Each model also carries `stepCount`, the number of steps `Recipe.getExecutionSteps()`
  resolves, which is the field a detail body branches on to tell a multi-step recipe from
  a single-step one outside `simple` mode, where `steps[]` is empty either way.
  `stepCount` counts AUTHORED structure and is independent of `features.multiStepRecipes`,
  so a collapsed feature-off chain still reports its real count — unlike the Journal run
  model's `multiStep`, which follows the enabled feature (`data-models` CraftingRun
  requirements).
  A Discovery-Mode teaser reports `stepCount: 0`, redacted exactly as `steps: []` is, so a
  redacted recipe never leaks how many steps it runs.
  `duration` is separate from the terminal `result` projection and never changes
  persisted recipe or run data.
- The `check` descriptor's `dc` is resolved per-recipe, not per-system: the
  recipe's selected difficulty tier (`recipe.checkTierId` → the matching
  `craftingCheck.*` slot's `tiers[].dc`) wins, falling back to the slot's static
  `dc`; both the tier DC and a finite static DC are truncated to an integer.
  For the tier and integer-static cases this matches
  `CraftingEngine._resolveSimpleCheckDc` (the rolled DC) and the GM manager's
  `_buildRecipeCheckSummary`, so the player card, the roll prompt, and the GM
  recipe row report one number.
- A slot with a `rollFormula` but no finite static `dc` reports `dc: null` (no DC
  chip) rather than the `15` the engine and GM row fall back to.
  This is a deliberate display-only divergence: the listing must not surface a DC
  chip where none is authored.
- A routed **fixed** check (routedByCheck fixed / alchemy tiered fixed) has no
  meaningful DC and reports `dc: null` (it matches by value range; per-recipe
  difficulty there is `minSuccessOutcomeId`, not a DC tier).
- A **dynamic** (macro-resolved) DC reports `dc: null` at browse time: it is
  resolved at craft time and the read-only listing builder never executes the
  macro.
  The DC chip is suppressed rather than showing a static number the macro would
  override.
- Each `RecipeListingModel` also carries `category` (the normalized category token;
  `general` for the reserved/default bucket) and a `categoryLabel` display string.
- The label rule is exact: the reserved `general` token is localized to
  `FABRICATE.Common.General` and is never shown as a bare token, while a custom
  category token is surfaced verbatim as its own label (GM free-text; no prettify
  or title-casing).
- Each also carries `categoryParent`, the stored name of the category's parent in its system's recipe category tree or `''`, and `categoryRank`, the category's depth-first position in that tree (`data-models/spec.md` § RecipeSummary).
- `category`, `categoryLabel`, `categoryParent` and `categoryRank` ride on the shared `base` projection, so they are
  present on Discovery-Mode teaser models too (category is GM-authored grouping
  metadata, not a redacted spoiler field).
- The listing reads each system's category tree once per listing pass, never once per recipe.
- The listing exposes `counts.available` / `counts.total` for header summaries.

##### Multi-Step Recipe Presentation

- The player recipe listing projects a recipe's ingredient sets, per-set craftability, and Craft-button craftability from the recipe's **first execution step** (`Recipe.getExecutionSteps()[0]`), not the raw top-level `ingredientSets`.
  Because an explicit multi-step recipe holds its sets on `steps[]` and leaves the top-level arrays empty, a stepped recipe therefore surfaces its first step's required materials and evaluates craftability against them (over the **union** of recipe-level and step-level tool ids), rather than degrading to an empty `missingMaterials` banner.
  A single-step recipe is unaffected: its implicit step shares the top-level arrays.
- When a recipe resolves to more than one execution step in `simple` mode, the `RecipeListingModel` carries a `steps[]` array.
  Each entry surfaces the step's label (author name or 1-based position, never its id), its required materials with per-step craftability (Have / Need / Missing), and the components that step produces.
  Each entry also carries its effective authored `duration` when the step is timed.
  The `simple`-mode detail body renders these as an ordered list of per-step requirement blocks — a static preview of the whole recipe, not a live run-progress tracker.
  Each block renders inputs only; intermediate step yields are not shown.
  A single-step recipe, and any recipe outside `simple` mode, carries `steps: []` and renders no per-step block list; what its PRODUCES row resolves against is governed by the product-step rule below rather than by this projection.
  A Discovery-Mode teaser surfaces no step data (`steps: []`), redacted exactly as `result` and `outcomeTiers` are.
- Only the **active** execution step's requirement block is interactive; every other step stays a read-only preview, consistent with the static-preview contract above.
  The active step is derived the way the engine derives it — the recipe's active run's `currentStepIndex` (`0` when there is no active run) indexed into `Recipe.getExecutionSteps()` — and is baked onto the projected model as `activeStepId` / `activeStepIndex`, so the rendered rail and the executing engine resolve the same step from the same reads.
  Without this, a player whose run is parked at a later step edits a step-0 rail that drives a later step's craft: group ids are randomly generated and so survive a step mismatch by luck, but item references are not step-scoped and would actively steer the wrong step's consumption.
  A projection that renders no step list at all (a single-step recipe, or any non-`simple` mode) is covered by the same rule, because its displayed step is read-only whenever it is not the active step.
- The step block that renders the recomputed craftability the detail is handed is the **displayed** step (`displayedStepId`, the step the model's top-level `ingredientSets` were projected from), never the active step: the two differ while a run is parked past the first step, and every block other than the displayed one renders its own step's baked craftability, so each block always states its own requirements, consumption plan and tools.
- A step's requirement block is also read-only while its **time gate is armed** — an in-progress timed step whose availability time has not been reached.
  That step's consumption is already committed, so offering a selection would misrepresent what the craft will spend.
- A read-only requirement block SHALL say why it is read-only.
  The block of the step the engine would execute next SHALL read "A run is in progress, so this step's requirements can't be changed." while a run is parked on it or its time gate is armed.
  The block of every other step SHALL read "This isn't the step being crafted, so its requirements can't be changed yet."
- The projection is presentation-only and is never the enforcement point: the engine remains authoritative and drops any player allocation whose step does not match the step it actually resolved, because the displayed index can move between render and click (a time gate maturing on a world-time tick, or another owner advancing the run).
- A fully revealed timed implicit recipe projects its positive authored
  `timeRequirement` as `RecipeListingModel.duration`.
  For a fully revealed `simple` recipe with more than one execution step, each
  `steps[]` entry projects that step's positive authored requirement as `duration`,
  and `RecipeListingModel.duration` is the field-wise sum of the five authored
  fields (`minutes`, `hours`, `days`, `months`, and `years`).
  The projection preserves authored units and does not perform calendar-dependent
  conversion.
  Missing, non-positive, and instant durations project as `null`.
- When `requirements.time.enabled === false`, recipe and step durations project as
  `null`, because crafting resolves immediately even when preserved authoring still
  contains time requirements.
  A Discovery-Mode teaser always exposes `duration: null` and `steps: []`, so timing
  cannot leak through either the aggregate or a step.
- Every PRODUCT read on the listing resolves against ONE step, the **product step**: the recipe's **terminal** execution step once it resolves more than one, and its only step otherwise.
  A multi-step recipe's PRODUCES is therefore its final product rather than an earlier step's intermediate output, and a legally empty non-terminal result group never drives a product surface.
  The rule is single-sourced (`CraftingListingBuilder._productStep`) and is shared by the top-level expected output (`result`) and the `routedByCheck` outcome-tier table, which must not disagree about what the recipe makes.
  Single-step recipes are unaffected (their only step is both first and terminal).
  `routedByCheck` continues to emit an empty top-level `result`, because its output is per outcome tier rather than one row.
  Outside `simple` mode a recipe with more than one execution step resolves `result` against the product step's own FIRST authored ingredient set rather than `defaultSet`, because `IngredientSet.resultGroupId` is step-scoped and the first step's default set cannot route against the terminal step's groups.
  A single-step recipe outside `simple` keeps resolving `defaultSet`, which is the one case where the player's chosen route rather than the step decides the row.
  That first authored set is a REPRESENTATIVE headline only: a product step routing several sets to different groups shows the first set's group in the one PRODUCES row, while the per-set product grid beneath it stays exact.
  The `routedByIngredients` detail body follows the same rule: on a recipe with more than one execution step it renders the projected product-step `result` instead of the selected set's products, and swaps its routing hint for one saying the chosen option decides what THIS STEP consumes while PRODUCES is the recipe's final product.
- Every PRODUCT row of a `knowledge` result — the expected output, the per-set products, the step products and the outcome tiers — names its taught recipe only when the viewer is a GM, or `evaluateRecipeAccess` finds that recipe visible to the viewer and not a teaser, and it is not disabled.
  Otherwise the row reads `FABRICATE.App.Crafting.Io.UnknownRecipe`, because `recipe-visibility` § Information Disclosure lets no non-revealed name reach a client field.
  The rule is single-sourced (`taughtNameReader`), and a product read handed no reader redacts.
  The post-craft chat card still names the recipe it taught, because by then the crafter has learned it.
- The crafting-check descriptor is not surfaced (the projection yields `null`) when the mode's check is optional, has no authored roll formula, and checks are not enabled (`craftingCheck.enabled !== true` and `features.craftingChecks !== true`).
  A mandatory-by-mode check, an authored formula, or an enabled-but-unformulated check still surface (the last keeps the "no roll formula configured" GM misconfiguration note).

##### Progressive Stage List

This section governs **every ordered-stage surface**, not crafting alone: the progressive recipe body and the progressive **salvage** body in the Inventory tab's salvage panel (§Player Salvage Surface) render the same shared ordered list (`SortableList`) with the same row content (`ProgressiveStageRow`) under the same invariants.
Where a requirement says "recipe", read it as "the progressive subject" — a recipe or a salvageable component.
The salvage deltas are stated at the end of this section; everything else applies identically to both.
The gathering task inspector's award steps reuse the same list, row and forecast band; their deltas are stated in `ui-gathering-app` § Award Steps.

- A progressive recipe's detail body renders an **ordered stage list**, replacing the generic input/output table: a progressive output is not a flat set, because one roll is spent down the list and the order decides what the player receives.
- The stage list is built from the **authored** result group and deliberately bypasses the award loop.
  Browsing has no roll, so routing it through the award loop yields a zero budget, awards nothing, and renders an empty output list.
- Each row carries: its **ordinal** (the list's numbered badge: the row's position, not the stage's identity), the component **name** and **image**, a **read-only difficulty**, and the **cumulative threshold** at which the stage is reached.
- The cumulative threshold is the player's decision input: per-stage difficulty alone forces the player to do the arithmetic and redo it after every move.
- The threshold is **derived from the award mode**, not a running sum of difficulties.
  A running sum is correct only for `equal`; `exceed` gates on a strict comparison and sits one above each cumulative sum, and `partial` awards a tail result whenever any budget remains, making its final stage reachable _below_ its cumulative sum.
- A stage the award loop skips (an invalid or absent difficulty) is reached at **no** budget, so its threshold is **omitted** rather than shown as zero or as a running total.
  Such a stage must not advance the cumulative total for later stages.
- The displayed threshold and the awarded result MUST agree with the award loop for every award mode and every budget.
- Stages are shown in the **player's** order (see `resolution-modes` §Player Reorder), reconciled against the authored list.
- The crafting tab's stage list is not locked while a craft waits: a second craft of the same recipe can start beside it, and the list is that craft's order.
  The tab forecasts the next start or the player's own Continue, which sends the order as it stands; the Journal forecasts the order the run holds.
- When the permission is true the rows are reorderable by the **grip** (pointer drag, and up/down arrow keys while focused) and by the per-row **rocker**, disabled at the ends, whose accessible names name the stage, with the new position announced through the list's `aria-live="polite"` region.
  Drag is mouse-only; the rocker is the touch path and meets the 24 by 24 hit-area floor (`design-system` §pointer targets).
- The announcement names the stage that MOVED, read before the move is applied, and is the shared reorder sentence ("Moved {name} to position {position} of {total}.") — a single localized string carrying name, position and total, never assembled from fragments.
- Reorder writes are **debounced** and committed on settle, not per intermediate move, because each write is a replicated document write.
- The key a debounced reorder write commits the **Player Result Order** under is captured when the reorder is **scheduled**, never re-derived when the write flushes.
  A subject change between the gesture and the commit would otherwise write the reordered stages under a key naming a **different** recipe or participation, silently — the player reorders one subject's stages and another subject's preference moves.
- A pending debounced reorder write is never lost to the debounce itself.
  A reorder of a **different** subject inside the window commits the pending write before arming its own debounce, rather than replacing it.
  A listing reload inside the window (re-seeding the stored orders from settings) keeps the pending order rendered and still **pending**, so the eventual commit writes the player's order under its captured key — never skipped, never the re-read value, and never an empty order the re-read map merely lacked.
  Otherwise a move already announced through the live region would be silently dropped or overwritten by the value it replaced.
  The write stays pending rather than committing when the reload seeds it, so the flush-before-salvage rule below still sees it and a rejection can still abort the run.
- If a write **fails**, the rows revert to the last persisted order and the revert is announced through the **same** `aria-live` region.
  A notification alone is insufficient: the writes are optimistic, so the row has already moved and already announced, and a keyboard user reordering by chevron may never see a toast — leaving the player believing an order that was never stored.
- Where reordering is permitted, every player list (crafting's recipe body, salvage's progressive body and gathering's award steps) offers **"Use GM's order"** below it, as the ghost action of a neutral callout that names the affordance (`ProgressiveOrderNote`).
  An order the player can rearrange is one they can get lost in, and the authored order is the only one they cannot reconstruct from what is on screen.
  The control reads as **unavailable** (`Button`'s `unavailable`: focusable, never `disabled`, its reason in its description) while the list already shows the GM's order, and while a craft, salvage or Attempt is starting; it is drawn, not hidden, in the GM's order, so the note's shape does not change under a drag.
  It is absent where the order is fixed, which the fixed note says instead, and where the list draws no stages.
  It acts only when the rendered order differs from the authored one, since a stored order can name the authored sequence exactly; while the two match it reads "Already in your GM's order." and a press does nothing.
- Pressing it persists **no preference** (an empty order), never the currently-authored ids, so a later GM re-order is followed, whereas pinning today's ids would silently outlive the GM changing them.
  The write is committed at once rather than debounced, focus stays on the control, and the reset is announced ("Order reset to your GM's.") through the list's own live region; a refused write reverts and is announced as a move's is.
- A crafting run takes the order the client sends with its next start or continue (`resolution-modes` §Which user's order is read), so a reset during a multi-step craft orders the stages of the recipe steps still to resolve; a salvage or gathering run keeps the order it started with.
- When the permission is `false` the rows keep their ordinal and difficulty but **drop the grip and the rocker** (the grip is the affordance signal), attach **no** drag handlers, and show one muted caller-rendered line explaining why.
  Nothing is announced in this state: the list's live region stays mounted and emits nothing of its own.
  Identical rows minus working affordances are not acceptable: a player must not be able to grab a row and have nothing happen.
- A Discovery-Mode teaser MUST NOT surface any stage data (see §Browse Status): the stage list is redacted exactly as `result` and `outcomeTiers` are.

**Optional per-caller extensions.**
The extension set is exactly four, all opt-in: a per-stage **state chip** (`ProgressiveStageRow`'s `stateChip` snippet), a **fixed-state note** (caller-rendered after the list), a **stacked layout** (`ProgressiveStageRow`'s `layout`, default `inline`), and a per-stage **complication strip** (`ProgressiveStageBand`).
The strip's opt-in is that the caller mounts `ProgressiveStageBand` as the list's `body`, passing a `tense` token (`forecast` or `resolved`); the caller mounts the one shared component and never supplies its own markup.
A token is sufficient because nothing about the strip varies per caller except the tense, and the tense is the one thing the row data cannot say for itself: an un-fired complication looks identical before a roll and after one that spared it.
(The per-stage **quantity** opt-in was deleted, not defaulted off: no stage renders a quantity on either surface, consistent with the "result entries carry no quantity" rule.)
A stage that carries no visible complications renders no body, and its row is the plain row.
The fixed-state note is caller-owned because `canReorder: false` has two causes the list cannot distinguish: the GM pinned the order, or a resolved roll has spent it.
Each caller renders the note matching its own cause, and the GM reason takes precedence where both apply.
The set is enumerated deliberately: a future extension is added to this list, so "not listed" means "not supported", not "not yet noticed".

The **stacked row layout** exists because the default inline row lays every part on one line and lets only the name flex, so the name absorbs every other part's width.
In a narrow column (the player inspector's 300px) that measures a **zero-width name** and overflows the trailing controls out of the panel — the row does not degrade gracefully, it fails.
Stacked, the grip leads the row, the rocker trails it, and the stage's identity is a flexible **column** (the name in one wrapping text flow, then the numbers, then the state chip).
Every progressive surface, stacked rows included, shows **both** the component's progressive DC ("DC N") and the cumulative threshold ("Reach ≥N"), matching `resolution-modes` §Progressive Mode Semantics.
The "DC N" value is `component.difficulty`, which the GM authors via the stepper titled "This component's Progressive DC"; the **check-level** DC remains nonexistent (the projection resolves it to null, and a component's `dcOverride` does not shift these thresholds).

**The per-stage complication strip.**

`ProgressiveStageBand.svelte` takes it as `tense`, the token named above, and BOTH shipped bodies mount it: the crafting body passes `forecast` always, and the salvage body passes `resolved` once its run has resolved and `forecast` before that.
Crafting can pass nothing else, because the fired record lives on the salvage run record and the immediate crafting path writes none.
It is stated here, in the same section that owns the extension contract, because the projection the strip reads (`forecastComplications`) is shared with the GM authoring surface that fills it, and a strip specified anywhere else would be specified away from the enumeration rule it has to obey.

The strip renders a component's complications inside its own stage row, and it is a DEFAULT-OFF extension of this shared section rather than a second body: a stage with no visible complications renders no body, and both bodies pass it so neither gets a private copy of the treatment.

**The data is published on the stage row, and the strip MUST NOT re-derive any of it.**
Both progressive read-models attach the player projection to the stage rows they already publish — `InventoryListingBuilder._buildSalvage` for salvage and `CraftingListingBuilder._buildProgressiveStages` for crafting — through the one shared `attachStageComplications` helper, so the audience filter, the activity gate and the could-never-fire exclusion are all decided builder-side against the same records the engine fires from.
A component that authors no player-visible complication for that activity leaves the stage row carrying no such key at all, and the row is byte-identical to the one published before this feature existed, and such a stage's row renders no body.
The projection is attached TO the row rather than published beside it because the player's reorder is applied downstream of the builder, and a parallel list keyed by result id would desynchronise at exactly that point.
Marking the fired tense onto an already-attached list is the paired `markFiredStageComplications`, which only ever MARKS what the forecast already published and can therefore never surface a record the forecast withheld.

- The strip has **two tenses**, and one filter cannot serve both.
  Before any roll it is a **forecast** — the `visibility: 'visible'` complications this component COULD fire in this activity, read from the player forecast projection, with no roll and no run.
  After a resolution it additionally marks which of them **fired**.
- The forecast EXCLUDES a complication that provably cannot fire — one with no enabled clause, and one whose only enabled clause names a check trigger the projected activity's check block does not own — so a count of what could go wrong is not a lie.
- The fired state is read from the resolution's recorded fired list and is **never re-derived from a stage's missed state**: `match` and the condition roll mean a short stage need not have fired anything, so deriving "fired" from "missed" asserts something untrue about the roll.
- Under the runless invariant — no run record — **no strip claims fired**, matching the surrounding rule that a body with no run must not invent one and claim every stage fell short.
- The fired badge lands on the OCCURRENCE the fired record names, and on none of that component's other occurrences, because the record is keyed per stage result id while a row's state chip reconciles per component id.
- Neither projection may carry `when`, `rollCondition`, `effectRoll` or `macroUuid`: a player must not be shown the trigger, and the macro is not theirs to know about.
- A stage with several applicable complications renders the FIRST in fire order plus a "+N more" affordance.
  The inspector column is 300px wide — the documented reason the stacked layout exists — and an unbounded list turns one row into several prose paragraphs.
- A stage that is both awarded AND fired renders its success state chip **and** the fired band together, the band reading as a consequence of the award rather than a contradiction of it.
- The strip is a full-bleed band in the row's body, beneath its line.
  A stage whose strip has no content draws no body box (`has-band` gates it), so a row without complications is the plain row.
  The gate is the strip's CONTENT for that stage, not the caller's mounting of it: both bodies mount it, so a presence gate would re-skin every progressive stage row in every world.
- The strip's placement and form are deliberately ASYMMETRIC between the player and GM surfaces and MUST NOT be "unified": on the player side it is a tensed band in the stage row's body that summarises the first entry plus "+N more", while on the GM side both studios list every entry read-only as a nested `SortableList` in the stage row's body (`ui-entity-editors/spec.md` §Component Studio requirement 16; `design-system/spec.md` "An ordered row opens in place to its editing body").
- **The tense is carried by the row's BADGE and the band's TONE, and never by the severity tile.**
  Severity is one vocabulary across every complication call site, and a tile recoloured by tense would make one control say two things — a `severe` complication that has not fired and a `minor` one that has would be indistinguishable at a glance, which is the opposite of what a severity ramp is for.
  The band's own fill and top rule change with the tense; the tile does not.
- **The badge's copy is tensed, and a resolved stage does not still forecast.**
  Before a resolution the badge reads in the future tense ("this can go wrong"); after one, a complication that did NOT fire reads a past-tense negative.
  A row that still says "this can go wrong" beneath a spent roll asserts something that is no longer true, and the player has no way to tell it from a row that is genuinely still pending.
  The design prototype does say it — its `fired` flag is derived from a stage being short, so a recovered stage keeps its forecast copy — and this rule deliberately overrides it.
- **The player row renders the authored DESCRIPTION, and it WRAPS.**
  The GM read-only complication lists clip their generated trigger sentence to one line so the row height cannot move under a long authored condition, and that is right for a GM reading a list of things they wrote.
  It is wrong here: the description is the whole of what this surface discloses, and an ellipsis at roughly sixty characters in a 300px column removes the disclosure the strip exists to make.
  It wraps, clamped to a bounded number of lines so the row height stays predictable, with the full string still reachable.
- **The band lies outside the drag source and carries no destructive or navigational control.**
  Only the grip starts a drag, so a mousedown-drag inside the prose selects text.
  It carries no per-complication link: a complication belongs to the component the row already names, and a player has nowhere to be sent.
- **The progressive CRAFTING surface is forecast-only.** The fired record is defined on the salvage run record, and crafting has no run record on the immediate path; inventing a second carrier for it is out of scope here.

**Progressive salvage deltas.**

- The award mode is **salvage's own** (`system.salvageCraftingCheck.progressive.awardMode`), authored independently of the recipe's.
  Deriving salvage thresholds from the crafting award mode violates the agreement requirement above invisibly, because both blocks normally exist and are normally authored.
- The permission is `Component.salvage.allowPlayerResultReorder` (default true; only an explicit `false` pins the authored order), not the recipe's.
- The player's order is stored under the `salvage:<systemId>:<componentId>` key (see `resolution-modes` §Which user's order is read).
- A pending debounced write MUST be **flushed before a salvage run starts**, and a **rejected** write MUST abort the run: an unflushed write is captured stale onto the run record, and a rejected one leaves the player looking at an order that was reverted.
- The flush a salvage run awaits belongs to the whole salvage panel, not just the subject starting it.
  It also awaits a commit already issued for a **different** subject — one committed early by a subject switch (§Progressive Stage List) or one the debounce timer itself already fired — so a rejection there still fails the flush and aborts this run.
  Reordering a different component moments before starting this salvage can therefore abort a run whose own order write never failed.
- Salvage renders **no exclude affordance**: reorder is the whole of the feature.
  That holds for the complication surfaces too: no player progressive surface offers a per-stage exclude toggle, an excluded-results list or a hidden-result note.
  Exclusion would contradict the reconciliation guarantee that a result is never dropped, so the vocabulary is not built rather than built and disabled.
- The panel MUST state the mode and the flow **rule** as two separate statements: naming the mode ("progressive, ordered") does not tell a player that the roll **stops** at the first result it cannot reach, and stopping is the entire reason the order is worth arranging.
  Neither is a duplicate of the other, and collapsing them loses the mechanic rather than a repetition.
- Where reordering is permitted, the surface offers "Use GM's order" under the list, as every player stage list does (§Progressive Stage List).

##### Browse Status

- Each projected recipe carries exactly one `browseStatus` from the vocabulary:
  `available`, `locked`, `unknown`, `exhausted`, `missingMaterials`, `discovery`, `checkUnrollable`.
- `checkUnrollable` states, before the player presses Craft, that the check the recipe's mode rolls would refuse this character before any roll — a target or pool path the character lacks, or another pre-roll target refusal — decided as the versioned descriptor decides it; it reads "Check can't roll" with its own blocking sentence.
- `discovery` is the Discovery-Mode redacted state for an undiscovered recipe; its row reads "Check with your GM".
- Each non-redacted summary carries a `requirementGap` of tokens and data (`data-models/spec.md` § RecipeSummary), and a redacted one carries `null`.
- A row reads its status in words: "Craftable" for `available`; for `missingMaterials`, what the closest set lacks — "Needs {n} {name}", "Needs {n} components", "Needs 1 more component" (an unnamed group; a choice group uses its description), "Needs more {essence}", "Missing materials" (components and essences both short), "Needs {tool}", "Needs {n} tools", or "Missing a tool" (any one of several would do); the details notice says "You need the tools of one of these options" when one of the several needs Tools together.
- `locked`, `unknown`, `exhausted`, `requirementsUnmet` and `checkUnrollable` keep their own wording.
- A row carries a "New" chip beside its status while its summary's `learnedAtWorld` is within the last 14 days of world time, counted in the world calendar's own day length.
  A recipe learned with no recorded world time, a redacted recipe and a recipe the character never learned are never new, and a world clock turned back before the learn time still counts as new.
  The row's accessible name also says it is new and what that means.
  The chip follows the clock as the GM advances time, and it never pushes the row's status or category out of the row.
- A recipe is almost craftable when its browse status is `missingMaterials` and, among the sets whose Tools are all available, the closest lacks exactly one component group, in any quantity, with no unmet prerequisite.
  Essences, Tools and tag-only gaps never count.
  It is a cheap upper bound: currency, checks and contention settle in the details pane.
- `incomplete` is intentionally NOT a player badge: a recipe is either visible
  (and projected) or filtered out, so a player never sees an "incomplete"
  authoring state.
- Status precedence (highest first): Discovery-Mode teaser → `discovery`, locked →
  `locked`, unlearned knowledge → `unknown`, recipe-item uses exhausted →
  `exhausted`, a check that refuses this character → `checkUnrollable`, materials missing →
  `missingMaterials`, otherwise `available`.

##### Discovery-Mode Redaction

- When `listMode === 'teaser'` and an undiscovered recipe is shown to a non-GM
  viewer (`access.reason === 'teaser'`), the builder redacts every field named in
  `teaserState.hiddenFields` (default `['ingredients', 'results', 'description']`).
- A redacted recipe surfaces only a generic name/image and the `discovery` status;
  no ingredient, result, or check detail is computed or leaked.
- The details draw the header and the sections the teaser model carries, which are those `hiddenFields` does not name.
  A teaser's visible ingredients are not drawn, because it carries no reading for them.
  A section whose model the teaser leaves `null` draws nothing, and a list that is empty says so.
- Hidden ingredients draw one "Not yet discovered" tile with a question glyph in the Requirements card, and an info callout explains it.
  The tile states no count, name or kind of the hidden requirements, and the details offer no gap notice, set selector or Add to shopping list for it.
- A GM bypasses redaction and sees the full recipe.
- The "exhausted" status uses the read-only
  `RecipeVisibilityService.isKnowledgeItemExhausted` probe, which agrees with what
  the engine would refuse to consume (item-limited knowledge owned but every
  matching item at its `maxUses` cap); owning no matching item is `unknown`, not
  `exhausted`.

##### Per-Set Craftability

- Each ingredient set carries its own `craftability`, evaluated against just that
  set rather than the recipe-wide satisfiable set.
- A set's craftability folds in its essence requirements, its **per-set** Tool
  requirements (Tools are per-set, not recipe-global), and the actor-bound
  currency probe, reusing the recipe manager's `evaluateCraftability` per-set pass.
- A set's craftability also carries an `essencePool` describing the shared essence
  funding for that set: `requirements` (per essence group — `groupId`, `essenceId`,
  name, icon, `colorToken`, `need`, `delivered`, `owned`, `satisfied`), `carriers`
  (per held item — `itemKey`, `componentId`, name, image, `ownedUnits`,
  `allocatedUnits`, `perUnit`), the resolved `allocation`, its `totals`, and the
  `suggested` allocation.
- `carriers[].ownedUnits` is the units remaining AFTER the set's non-essence
  consumption plan has claimed, derived from the resolver's own ledger.
  No UI or helper re-reads the item's stack count at the configured
  stack-quantity path to compute it: that field is game-system-specific and can
  be absent or `NaN`, and a raw stack count would offer the player units the
  craft cannot spend.
- `requirements[].delivered` and `requirements[].owned` are named apart
  deliberately.
  `delivered` is the essence amount the resolved allocation supplies to that
  requirement — the tile's numerator — while `owned` is the essence amount held
  across every matching carrier.
  In this projection and the rail it feeds, neither is reported as the
  component/tag `have`, which is not net of plan and would read off a different
  denominator in a rail whose invariant is that the tiles show what the craft
  consumes.
  The session shopping aggregation is the one deliberate exception, for a reason
  that does not apply here (see §Shopping List Panel).
  An essence requirement's own ingredient state carries `delivered` for the same
  reason and by the same rule.
  The key is renamed rather than aliased: leaving it named `have` while changing
  what it means would re-create the ambiguity inside a single array, where a
  component/tag entry's `have` and an essence entry's would answer different
  questions under one name.
- `essencePool` is `null` when the crafting system has essences disabled, matching
  the existing per-set essence-state projection.
- A currency requirement's projected state SHALL carry its cost and an affordability verdict.
- No surface SHALL report a have/need ratio for a currency requirement.
  The occurrence quantity is not the price, and a coin balance is not an item count; reporting "have 0, need 1" for a hundred-gold cost states neither the price nor the shortfall.
  The state may still carry the sibling `have`/`need` keys for shape consistency with the option-choice projection, but nothing renders them.
- When currency is enabled for the system but cannot be resolved, the projected state SHALL carry the reason.
  A currency option refused for a configuration reason MUST NOT present as an affordability shortfall.

##### Check Descriptor

- The `check` descriptor is optional for `simple` and `routedByIngredients` modes
  and mandatory for `routedByCheck` and `progressive` modes.
- It is `null` when the system configures no check block for the recipe's mode.
- `usable` is derived from an authored, non-empty `rollFormula` — NOT the legacy
  `enabled` flag.
- A counting check's descriptor carries `successesNeeded`, the recipe tier's successes when it
  sets them and the check's own otherwise, and the recipe check card reads it as
  `{n} successes needed` (`1 success needed`) beside the pool line, never as a DC.
- A summed pass/fail check graded under a target or against a character value names its target on the recipe check card for the selected character as `Target {T} · stay at or under` (or `· stay under`, and `· meet or beat` or `· beat` for a character value read roll-high), with a source line stating the same basis as the roll prompt: `Sera Vane @skills.smith.level 12 · Hard Work −2 · modifiers +1`, or `Base 12 · modifiers +2` for a raised fixed target.
  It includes the applied flat library modifiers and names a rolled one as pending, as the prompt chip does, but cannot know the Tool bonus the prompt adds.
  The displayed formula never gains a roll-under benefit, and no value is invented: a target the character cannot resolve shows the unresolved sentence (`FABRICATE.Check.Roll.TargetUnresolved`) in place of a target.
  A routed, progressive or fixed-range check names no target on the card.

##### Outcome Tiers

- `outcomeTiers` is populated ONLY for `routedByCheck` mode and is `null` for
  every other mode.
- Each tier carries its `awardedResults`, resolved through the resolution-mode
  service so the single-result-group exemption and the
  `checkOutcomeIds → name-match → unrouted` precedence are honoured identically to
  a real attempt.
- The tier table resolves against the recipe's **product step**, the same step the
  headline PRODUCES row reads, so a `routedByCheck` recipe with more than one execution
  step lists what its terminal step awards rather than what its first step awards.
- A failure tier (`success === false`) lists the result set assigned to it when the crafting
  check's `failureResultPolicy` permits results on failure, as the attempt would award it,
  and otherwise awards nothing (empty `awardedResults`).
- A collapsed tier carries `ids`, every merged tier's id in first-appearance order, beside
  `id`, the first of them.
- The detail draws the tiers through the shared `OutcomeLadder` in an Outcomes card headed "Outcomes" with the hint "Your roll decides which one you get.", after the crafting check card and before Requirements.
  Each tier has a coloured header over its results as full rows, a row apart, drawn as What you get draws them.
  A pick among a tier's results shares one well with its All-of pair, and a pick that is a tier's only result is a small heading over its rows with no well.
  A progressive recipe's stage list sits in the same Outcomes card, and an iterative recipe's goal is a titled card of facts.
- After a roll, the one row whose `ids` contain the craft result's recorded outcome
  id (`checkResult.data.outcomeId`) carries "Your roll", whether that tier succeeds or fails; a roll that reached no tier, such as a plain failed check, marks no row.
- A versioned stage records that id on its craft result, in the run record's
  `lastCheckResult.data` shape, for a failed stage as for a successful one.
  The journal-run reply hands it on only beside a shown roll's evidence, so a secret or blind
  roll, or an initiator the evidence entitlement refuses, receives no tier.
- **A veiled result projects its stand-in only.**
  A result is veiled when its disclosure is hidden, the reading character has not made it through this recipe, the viewer is not a GM and the system's mode reads disclosures (`recipe-visibility/spec.md` § Results hidden until crafted).
  A veiled row carries the stand-in name, no image, a question glyph and its quantity, and never the component's id, name, image, tags, essences, tint, complications, description or uuid in any field of the client model.
  A veiled progressive stage keeps its difficulty and threshold, which play needs.
  The masking sits in the one output-row projection (outputs, routes, steps, tiers, choice and All-of members, owed picks) and in the progressive stage builder, and every caller passes the viewer's reader or is masked.
  Tiers still collapse by what they award, so a player can tell that two veiled tiers give the same thing.
  A redacted recipe that shows results masks them as a full one does.

#### Recipe List

- A search box above the list narrows it.
  A row's star favourites the recipe for the character chosen in the top bar, and the favourites shown change with that character.
  A user who may not edit that character's favourites sees the star unavailable with a reason, and another client's change reaches an open window without a reload.
  The left column's "Filter recipes" narrows it further; see Library Filters.
- The library is one plain scrolling list with no pager, headed "All recipes", in two columns when the page is wide enough and in one when it is not.
  The columns follow the width of the page, so an open details pane that narrows it returns the list to one column.
  It is one `role="list"` in reading order, left to right and then down.
- A count line under the search reads "N recipes", or "N of M recipes" when a filter or the search narrows the list, in the singular for one.
- The list is drawn in batches so a system with thousands of recipes stays responsive.
  The first batch is at least 50 rows, and more are drawn as the list scrolls near its end.
  Counts, search, keyboard movement and a starting selection work on the whole list, drawn or not, and the list exposes `ensureRendered(index)` to draw a row before it is revealed or focused.
  Changing the search or a filter starts the list over at its first batch and its top; reloading the same listing does not.
- `/` focuses the search while focus is inside the window and not in a text control or under a modal.
  Down from the search enters the list, Up and Down step one row in reading order, and Up from the first row returns to the search.
  Tab still reaches each row's cart and star.
- Each row shows the recipe's art and name, its status, where it is filed and its cart and star buttons.
  A recipe filed under a child category reads `Parent › Child` beside its crafting system's glyph.
  A `general` recipe, or one with no category, shows its crafting system's name there instead, so a row is never unfiled.
  The crafting system's name is the glyph's title, and the row's button names the recipe, its status, where it is filed and its crafting system for assistive technology.
- A category tree sits below Time to make, under a **Categories** heading with the caption "Craftable / all", or **Untick all** while anything is ticked.
  Untick all moves focus to the heading, since the button leaves with the ticks.
- The tree draws one section per crafting system, headed by the system's glyph and name, each in its system's tree order with "General" last.
  The glyph is the system's picture, as the column's library rows draw it, or their layers glyph, and is hidden from assistive technology.
  Each section is a plain tree table, with no frame or drawn header, whose names clipped by the column show whole in their tooltips.
  A world with no tree authored therefore lists each system's categories A→Z.
- A category draws only while a recipe the player sees is filed under it or under a child of it.
  A parent no visible recipe is filed under takes its position from its children, and a parent that files recipes of its own gains a "Directly in" row for them.
- Each row shows "craftable / all" over the recipes that pass every other filter, or only the count while a readiness tick is on, and a row counting none is dimmed unless it is ticked.
  The count column is named "Craftable / all", or "Recipes", and each count reads in words, such as "11 craftable of 13" or "13 recipes".
- A teaser counts under a category only where its row already names that category, and never as craftable.
- The ticks are keyed per system, so the same name in two systems is two rows, and several can be ticked across several systems at once: a recipe is listed while it is filed under any of them.
- Ticking a parent ticks every row under it, a parent with some rows ticked reads as part-ticked, and ticking its last unticked row ticks the parent whole.
  A parent ticked whole also covers a subcategory the listing draws later.
- Pressing a row, or Enter or Space on it, ticks it as its box does, and the row lights on hover; parents fold from their chevron or with Left and Right, and each system's tree is one Tab stop moved through with Up and Down.
  `/` from a row still moves focus to the search.
- With more than four systems each section folds under its system's head, closed until it holds a tick.
- The ticks and folds are client-local browse state kept by the crafting store, so they survive a recipe's details and Back, and building the tree once per listing keeps a search or a fold from rebuilding it.
- A tick the listing no longer draws reads as none, and applies again if the listing draws it before the next tick or untick, which keeps only the ticks the tree draws.
- Choosing a crafting system keeps only that system's ticks, and removing the system clears them.
- Category headings in the list are the Category grouping of Sort and Group below.

#### Library Filters

- "Filter recipes" in the left column holds, in order, the crafting system, **Show**, **Time to make**, **Uses component** and the categories, with **Clear all** beside its heading while the search or any filter narrows the list.
  Clear all clears the search and every filter, and moves focus to the Show trigger.
- The crafting system is a select whose rows each show how many recipes choosing it would list.
- Show takes several ticks: **Craftable now** (browse status available), **Almost craftable** (the summary's requirement gap is `almost`) and **Favourites** (the character in the top bar).
  Craftable now and Almost craftable together show either, and Favourites narrows whatever they show.
  Nothing ticked reads "Every recipe", and "Show every recipe" at the foot of its list unticks them all.
- Time to make takes several ticks over bands of the summary's `durationMinutes`: Instantaneous, 1 to 30 min, 30 min to 1 h, 1 h to 2 h, 2 h to 4 h, 4 h to 8 h, 8 h to 1 day, 1 day to 3 days, 3 days to 1 week and More than 1 week.
  Ticked bands show any of them, and neighbouring ticked bands read as one span, such as "1 h or less".
  "Any time" unticks them all.
  A recipe with no known time, and a redacted one, falls in no band, so it is listed only while no band is ticked.
- **Uses component** lists each component or category the player chose as a row with its picture, its name and a remove button named "Remove {name}".
  **Choose components**, then **Add another** once one is chosen, opens a picker over every component the listing names.
  The picker is By component's search, with how many components it shows of all of them, and its tree of category, subcategory and component, without You own, Any or All, Close all or recipe counts.
  Only the tree scrolls, at most 240px tall, with the search above it and **Done** below it always in view.
  The picker opens below its button where there is room, and otherwise above it without covering the window's title bar.
  Escape closes it from any row, including a category row, and **Done** hands focus back to **Choose components**.
  Once two are chosen it asks **Any of these** or **All of these**, and a recipe is listed by the rule By component applies to the same terms.
  A chosen row is 34px high, with a remove button of 24px.
  A recipe uses a component when it names it or when the component meets one of its tag or essence requirements, and a recipe that makes it is listed too.
  An undiscovered recipe matches no chosen component.
  The chosen components are the library's own and are separate from By component's ticks.
  They start over for another character, although the other filters are kept.
- Each chosen component is a removable tag reading "Component: {name}", or "Components: {name}" for a category, and one narrowing in the no-match state.
  Removing a component from its row moves focus to the next row's remove button, else to **Choose components**.
  Closing the picker returns focus to its button.
  Clear all clears the chosen components with the other filters.
- Typing two letters or more in the library's search offers up to three components whose name holds the text under "Or filter by", each with how many recipes pressing it would list.
  That count is taken under the system, category, Show and Time filters and the chosen components in their Any or All mode, but not the search text.
  A component that would list no recipe is never offered, nor is one already chosen.
  Each chip is named with its component and its recipe count in words, such as "10 recipes", and its full name is its tooltip.
  A name too long for the row ends in an ellipsis.
  The offers are announced once, as one polite message, after typing pauses.
  Pressing one chooses it, empties the search and returns focus to the search.
- Every option shows how many recipes choosing it would list with every other filter kept: a system or a band replaces its own group's choice, Craftable now or Almost craftable replaces the other, and Favourites joins whatever is ticked.
- The groups combine with each other and with the search: a recipe is listed only when it passes every one.
- Each active value is a removable tag between the search and the result count: one per Show tick, one for the system, one per ticked category, a parent ticked whole being one, and one per run of neighbouring time bands.
  A category tag names its system while the tree draws more than one system and none is chosen.
  A scope page draws the same tags except Show, because its ready tabs are controls of their own.
  Clear all sits beside the tags while more than one tag is drawn, or the search is not empty, or a ready tab or Show tick is on.
  Removing a tag moves focus to the next tag's remove control, else the previous, else the result count.
  A tag for a system or category the listing no longer offers is not drawn.
  Removing the system tag clears the category ticks too.
- While a time filter is on, each row states its time to make, and a redacted row never does.
- When nothing matches, the list says no recipes match all of it, with a row for each narrowing that would bring recipes back and how many it would list, at most four, and Clear everything.
  The search, the readiness ticks taken together, Favourites, the system, the ticked categories together and all the time bands together are each one narrowing, and one that would still list nothing is left out.
  Pressing a row leaves focus on the result count.
  With no row to offer it says nothing matches and points to Clear everything.
  The counts come from the same filter that builds the list, so a redacted recipe is counted only as the list already shows it.
  Clear everything clears the search and every filter and moves focus to the search.
- Below a content width of 960px the library's drawer button reads "Filters", or "Filters" with how many tags are drawn, in place of "Browse".
- A redacted recipe is never Craftable now or Almost craftable and falls in no band, so no filter or count discloses its time or what it lacks.
- The filters are session state per window and are not saved, and a change to any of them starts the list over.
  Changing the selected character keeps them, and Favourites then reads the new character's favourites.
- The list's count line is a polite live region, so a filter change is announced as the new count.
- Row status badges from `recipe-visibility/spec.md` evaluation, drawn from the `browseStatus`
  vocabulary:
  - Craftable
  - Locked
  - Unknown or missing knowledge
  - Exhausted recipe item uses
  - What is missing, named from the recipe's `requirementGap`
  - Check with your GM (Discovery-Mode teaser-redacted recipe)
- Each row states its status in words under its name, before where the recipe is filed, so a row says what it lacks without a tooltip.
  The status and where the recipe is filed share one line, and where it is filed is cut short before the status is.
- Every row keeps the neutral tone: a recipe that cannot be crafted takes no danger ground, border, faded picture, scrim or pip.
  The status is a glyph with plain toned text, never colour alone, in the kind of the recipe's shortfall:
  - craftable reads in the success tone with a check;
  - a missing Tool reads in the danger tone with a wrench;
  - exactly one component group short, with every Tool held, reads in the warning tone with a puzzle piece;
  - any other shortfall reads in the muted tone with a cube;
  - in progress reads in the information tone, whatever else the recipe's status is;
  - otherwise, a check that refuses this character keeps the danger tone;
  - a redacted teaser reads "Check with your GM" in the information tone and shows the favourite star and, where the player orders the list, the move buttons, with no shopping-list button, New mark or missing item.
- Rows are dense, about 48px tall, with a 30px picture, so more recipes are in view at once.
  The New chip sits beside the recipe's name, and the row's button names it after the status.
- A row's cart button is pressed, and reads "Remove from shopping list", while the recipe is on the list, and pressing it takes the recipe off through the shopping page's removal, with the same Undo that restores its quantity.
- The search box reads "Search these recipes".

#### Sort and Group

- A **Sort and group** button beside the library's search opens a panel holding two radio groups, **Sort by** and **Group by**, which stays open while options are tried and closes on Escape, its own button or a press outside it.
- Sort by offers A to Z, Craftable first, Favourites first and Shortest first, and each reads A to Z within its key.
  Craftable first ranks Craftable, then one component group short, then a missing Tool, then Check with your GM, then several components short.
  Favourites first reads the character in the top bar, and Shortest first puts a recipe with no known time last and states each row's time.
- Group by offers Automatic, Category, Crafting system, How close you are and No groups, with Crafting system offered only while the recipes span more than one system.
  Automatic draws no groups while no component filter is set up.
  Category heads each top category of each crafting system, in system order and then tree order with General last, and names the system on the heading while the recipes shown come from more than one system.
  Under a category heading a row names only its child category, or nothing, and under a category or system heading it draws no system glyph.
  Under a system heading a row names its category, and a General or uncategorised row names nothing.
  Category with nothing filed but General, and Crafting system while the recipes shown come from one system, draw no groups.
  How close you are heads Craftable now, Almost craftable, Missing a tool, Check with your GM and Several components short, in that order, each drawn only when it holds a recipe.
- Groups keep the sort inside them.
- Each heading is a `Disclosure` whose button folds its group, with the group's size and, while no readiness filter is ticked, how many of its recipes are craftable.
  A screen reader hears that count as how many of the group's recipes are craftable, rather than the visible shorthand.
  Each group's recipes are one list named by its heading, in two columns where the page is wide enough and in reading order.
- The list draws in batches over one sequence of headings and recipes, in which a folded group holds only its heading.
  Up and Down step through that sequence, so a heading is a stop and a folded group's recipes are not.
  Opening a recipe by a link opens its folded group.
- The sort, the grouping and the folds are session state per window, kept across Back and tab changes, and Clear all and Clear everything leave them.
  A new sort or grouping starts the list over, a new grouping opens every group, and a fold keeps the list where it is without sorting or grouping it again.
- A redacted recipe ranks and groups as Check with your GM, has no known time and is never counted as craftable, so neither its place, its group nor a count discloses what it hides.

#### Recipe Scope Pages

- A scope page is one page over one set of recipes, drawn by the shared `RecipeScopePage`: a title, a search named for the scope, the tabs **All**, **Craftable** and **Almost**, a **Filters** button, a **Sort and group** button, a count line and one scrolling list of the library's rows.
  The page ground is the same as the library's, its list is one column, and `/` and Escape act on its search as on the library's.
- **Filters** opens a panel holding the crafting system, the library's category tree for the systems the scope holds, a tick for a system it no longer holds reading as none, and Time to make, each option counting over the scope's own recipes what choosing it would list, and a count line with **Done**, which closes it.
  The button reads "Filters · N" while N of those groups narrow the list.
  A stored system or category the scope no longer offers reads as none.
  The panel has no Show, because the tabs are the scope's readiness filter.
- **Sort and group** opens the library's panel, whose Sort by starts with the scope's own order, My order or Most recent, and whose Group by is the library's.
  The scope's own order is the default; the others are the library's sorts.
  The page draws its groups through the library's list, with the same headings, folds and keys.
- Changing the search, a tab, a filter, the sort or the grouping starts the list over at its first batch and its top, and the view is session state per window that is not saved.
  A link that opens a scope page draws it ungrouped, and Clear all and Clear everything keep its sort, grouping and folds.
- A row that leaves the scope while its recipe is still listed, such as a favourite the player unstars on the page or from the details, stays where it stands, reading "No longer in this list" and offering its star again.
  It goes when the view or the character changes, or when another row is moved.
- An empty scope draws the no-state panel with a way out instead of the list; a scope that the search or a filter empties draws the same no-match state as the library, and tags its filters.
- The scope page holds no recipe that the listing does not, so an id it cannot resolve is not drawn or counted.

#### Favourites Page

- The left column lists **Favourites**, with the number of favourites the character can see, above the shopping list.
  It opens a scope page headed "Favourites" over the top-bar character's favourites, in the order the player set.
- Each row shows up and down buttons while the sort is My order, the list draws no groups and no search, tab or filter narrows it.
  A button moves the recipe one place among the recipes shown, and the whole order is saved through the character's recipe lists, one write at a time in the order made.
  A favourite hidden for a while keeps its own place in the stored list.
  The first row cannot move up and the last cannot move down.
  Focus stays on the button pressed, or moves to the row's other button when that one can go no further, and a polite live region states the recipe's new position.
  A row no longer in the list has no such buttons; the other rows keep theirs.
  A favourite starred again goes last, and only Undo returns it to its old place.
  A user who may not edit the character's favourites sees no buttons and the star unavailable.
- With no favourites the page says "No favourites yet" and "Use the star on any recipe to keep it here", with **Browse all recipes** opening the library.
- Starring or unstarring a recipe, from the library, this page or the details, is announced by the undo notice with "Added to favourites" or "Removed from favourites" and the recipe's name, and its Undo puts the whole list back, order included.
  The notice is cleared when the favourites next change by any other route, and it is not drawn for a user who may not edit.
- The recipe details carry a Favourite button, drawn by the details header, that does the same.

##### Scenario: A player reorders their favourites

- **WHEN** the player presses Move down on the first of three favourites
- **THEN** it shows second at once, and the character's favourites are saved in that order

##### Scenario: A player unstars a favourite on the page

- **WHEN** the player presses the star on a favourite and then Undo
- **THEN** the row stays, reading "No longer in this list", and after Undo the list returns with the recipe in its old place

#### Collections

- The left column lists **My collections** under the pages, with a New collection button, and one row per collection with its icon in its colour and how many of its recipes the listing holds.
  With none it invites the player to group recipes however suits them, from any crafting system.
- **New collection** and the page's **Edit collection** pencil open one dialog: a preview of the tile, the name ("Your collection" while empty) and the note ("This is how it will look in your workshop." while empty), then **Name**, **Icon**, **Colour** and **Note, if you want one**.
  Icon is the shared picker's square grid of glyphs, searchable, with the chosen glyph first.
  Colour is the palette's swatches behind a full-width button like Icon's, which shows the chosen swatch and names the colour.
  A new collection starts on a bookmark and the next colour in the palette.
- **Create** or **Save** refuses an empty name with "Give the collection a name." and a name another collection has, once trimmed and compared without case, with "You already have a collection with that name.".
  The message is stated under Name, announced, and focus returns to Name.
  Any other write that is not saved keeps the dialog open and says so in its footer.
  What the player has typed survives a later read of the collection, and Save in Edit writes only the fields the player changed.
  Created, the collection's page opens with focus on **Add recipes**.
- Edit also offers **Delete**, which deletes at once and opens the workshop, with the undo notice "Deleted {name}" and "Its recipes are still in your library.".
  Focus then goes where it goes on any page opened from a control that is gone.
  A delete, a create or an Undo that settles after the player has changed character opens, leaves and offers nothing.
  Its Undo puts the collection back in its place with its own id and opens its page again.
- A collection's page is a scope page headed by its tile, its name, its note and "X of Y craftable.", with **Add recipes**, **Shop for N recipes** and the edit pencil.
  Its rows keep the order the player set, with up and down buttons as on Favourites and a button that takes the recipe out of the collection.
  Each remove button is named for its row's recipe and the collection, a teaser by the name the listing gives it.
  A removed row stays as "No longer in this list", so focus moves to the next row's remove button, else the previous row's, else Add recipes.
  With no recipes it says "This collection is empty" with **Add recipes**.
- **Add recipes** opens a panel headed "Add to {name}": a search, "Find a recipe", a tick box for each of the first seven recipes that match, "No recipe you know has that name." when none do, how many recipes the collection holds, and **Done**.
  A tick adds the recipe and an untick takes it out, at once.
- **Shop for N recipes** adds every recipe of the collection that is not craftable and not already on the shopping list, announced by the undo notice with one Undo, and is drawn only while there is such a recipe.
- A recipe the listing does not hold is never named or counted.
  A redacted teaser in a collection is drawn as the Favourites page draws it and counted as a row, but it is never counted as craftable, never shopped for and never offered by Add recipes.
- Every change is saved through the character's recipe lists, one write at a time in the order made.
  Adding, removing and moving show at once, and one that is refused or fails is put back to what is stored and announced as not saved.
- A user who may not edit the character sees the collections and their pages but no New collection button, pencil, Add recipes, move or remove buttons.
- A collection's page whose collection is deleted, here or elsewhere, gives way to the workshop.
- At a content width of 960px or less, My collections is in the drawer with the rest of the column, and the dialog stays within the window.

##### Scenario: A player creates a collection with a taken name

- **WHEN** the player presses Create with a name another collection has, in other case
- **THEN** nothing is saved, the dialog says "You already have a collection with that name." under Name, and focus is on Name

##### Scenario: A player deletes a collection and takes it back

- **WHEN** the player deletes a collection from its Edit dialog and then presses Undo
- **THEN** the workshop opens with the notice, and after Undo the collection is back in its place and its page is open

#### Workshop

- The Crafting tab opens on the **workshop**, headed "{Name}'s workshop" with the first word of the top-bar character's name, or "Your workshop" with none.
  A search field, "Find any recipe", sits beside the heading.
- The workshop is one column of shelves, each a titled row that scrolls sideways (the shared `Shelf`).
  A shelf is drawn only when it holds items, draws at most 12, and says how many it has in **View all (N)**.
  In order, they are **Newly learned**, **Working towards** (the shopping list), **Crafting systems**, **Favourites** (in the order the player set), **Craftable now**, **Almost craftable** ("One component away") and **Recently crafted**.
  A shelf of collections is drawn by the slice that owns that list.
- A recipe card shows the recipe's art on the left with its name and a two-line effect beside it, and under a divider its status as an outlined chip and its time with a clock.
  A shelf card carries no New mark.
  The effect and the time of a redacted recipe are withheld, and a redacted recipe is never new and never counted as craftable.
  Opening a card selects the recipe and opens the details pane.
- A crafting system card shows the system's picture (a glyph when it has none) on the left with its name and description beside it, "No description" in muted words when it has none, and how many of its recipes are craftable out of all it lists.
  Only a system with a listed recipe is drawn, so no system is named that no recipe has shown.
  Opening it opens the library filtered to that system with no other filter.
  The same picture stands as the system's glyph in a recipe row's filing line and in its Recipe library row.
- **Craftable now** and **Almost craftable** list the craftable and the almost craftable recipes, the character's favourites first and then A to Z.
- **View all** opens the matching page: Newly learned, Recently crafted and Favourites their scope pages, Working towards the shopping list, Craftable now and Almost craftable the library with that Show tick, and Crafting systems the library with no filter.
- Committing text in "Find any recipe" opens **Search results**, a scope page over every recipe the library lists, A to Z, with the text in its search field and focus in that field.
- `/` focuses "Find any recipe" as it does every page's search field, and a page opened by View all or a system card takes focus in its search field, or on the shopping list's first entry.
  A keystroke inside an input method's composition commits nothing; the text is read when the composition ends.
- **Newly learned**, the shelf and the page, lists the most recently learned first, and the page offers "Most recent" as its first sort; its rows carry no New mark, as every one is new.
- **Recently crafted**, the shelf, the page and the column row under Newly learned (a clock with a turning arrow, with its count), lists the recipes this character has crafted, each once, the latest craft first, and the page offers "Most recent" as its first sort.
  The listing carries `recentlyCraftedIds`, derived once per listing from one read of the Journal's runs for the character, dismissed runs included, with the Journal's own redaction and entitlement, and naming only recipes its rows show in full.
  A recipe is listed only when the listing shows it in full and a crafting run of it, under way or finished however it ended, is visible to the viewer; a recipe the listing no longer holds, a redacted teaser, a salvage, gathering, alchemy or discovery run, a redacted run and a finished run whose recovery is only planned name nothing.
  The shelf is hidden when empty; an empty page says nothing has been crafted and offers Browse all recipes.
  The page follows each listing refresh, so a craft that finishes appears without a reload.
- A scope page lists in two columns where the page is wide enough (720px), as the library does, unless the player can reorder it: Favourites in My order keeps one column so its up and down buttons read in sequence.
- Each scope page (Favourites, Newly learned, Recently crafted, By component and Search results) keeps its own view.
  A link that opens one starts its view over, Back to one restores it as it was left whichever scope page was open between, and a change of character starts every view over.
- The workshop's scroll area runs to the top bar and the bottom edge, so a card slides under them and is not cut off short of them.
- At a content width of 960px or less the column is a drawer opened from **Browse**, as for every page; the workshop draws Browse in its header row, right of the search field, and the other pages on a row of their own.

##### Scenario: A system card opens its recipes

- **WHEN** the player presses a crafting system's card on the workshop
- **THEN** the library opens showing only that system's recipes

##### Scenario: A shelf with nothing on it is not drawn

- **WHEN** the character has no favourites
- **THEN** the workshop draws no Favourites shelf

#### By Component

- **By component**, the column row after Recently crafted (a stack of cubes), lists the recipes that use or make the components the player ticks, and its row reads how many terms are ticked.
- On By component the column is a region named for the components, holding the Workshop row and the picker in place of the pages.
  The picker is headed "Components" with **Untick all** while anything is ticked, then "Find a component or category", then **You own N** and **All N**.
  Once two terms are ticked it asks **Any of these** or **All of these**, and otherwise it draws a line of guidance.
  Beneath are **Close all** (or **Open all**) and one compact, checkable tree of category, subcategory and component, with one Tab stop and the arrow keys.
  A component row draws its picture, how many recipes under the page's search and filters use or make it, and how many the character holds ("None" when none), each read in words.
  A category row reads how many of its components it ticks.
- A ticked category is one term, met by any of its members.
  Ticked while You own is chosen, it holds only the owned members.
  Unticking one component inside it leaves the category ticked without that component, and the category reads as part-ticked (mixed).
  A category is read as ticked only when one category term covers all its components.
- In Any of these a recipe is listed when it uses or makes a ticked term.
  In All of these it is listed only when it uses every term, and making a component does not count.
- A recipe uses a component when it names it, and also when the component meets one of its tag or essence requirements, such as "any runic item".
  A row says how a recipe asks for each ticked component it uses, from the listing's `componentUses`.
  With one component ticked it reads "Uses 2", then "with" the rest of its option and ", or" its one alternative or ", or 3 alternatives", or "Uses 2 for" what a route makes, or "Instead of" the first choice.
  The alternatives counted are every other option, those it cannot spell out included, since the recipe's details list each one.
  With more it leads with the amount and name, such as "2 Beeswax", and "for" the first choice where it is an alternative.
  A tag row gives its amount, and a component met by an essence is named without one.
  A made component reads "Makes" with its amount when every craft gives it, and "Can make" when a check, a route, a choice, a rolled amount or an outcome decides it, such as "Makes 2" with one component ticked and "Can make 2 Spring Water" with more.
  An amount that is not a fixed number is left off, and a phrase that would name a hidden result or an unlisted component is left out.
- You own shows the held components and those ticked, unless the search has text, which is matched against a component's name and its category's path.
  While nothing matches, or nothing is owned, the picker says so in place of the tree.
- The page is headed "Every component" with nothing ticked, the term's name with one, and "Chosen components" with more.
  It has the search, the All, Craftable and Almost tabs, Filters and Sort of the other scope pages, and each term as a removable tag beside the filters' tags.
  Its Automatic grouping heads recipes by what they have of the terms, such as "Uses it", "Can use it instead" (or "Can use one of these instead" for a ticked category), "Makes it" and "Uses 2 of 3", and each row says how it uses and makes them.
  A row kept on the page after it stops matching, as when a refresh changes what a tag requirement is met by, is drawn last under "No longer matches" until the view or the ticks change.
- With nothing ticked the page lists every recipe the library lists, undiscovered ones included.
  An undiscovered recipe matches no term and is never counted under a component, so nothing hints at what it uses.
- The ticks last as the library's category ticks do and start over for another character.
  A change of component sources, or a ticked component running out, keeps every tick, and You own keeps drawing a ticked component it no longer holds.
  A component moved to another category stays ticked under its new category.
  A tick naming a component or category the listing no longer names is left out of the page and the picker, and it comes back if the listing names it again.
  Untick all hands focus to the picker's heading, and Close all and a removed tag keep focus on the page.
  Opening the page hands focus to the picker's heading too, since the row that opened it leaves the column, where the other scope pages keep focus on their open row.
  One status line is always drawn in the picker and says when the search finds nothing or the character owns no component, so each is announced.
  A tree name cut short by the column carries its full name as its tooltip.
- At a content width of 960px or less the picker is in the drawer, opened from a **Components** button.
- The terms, their matching and the tree's shape are one model (`componentTerms`), built once per listing, so the library's filters can name a component the same way.

##### Scenario: A ticked category less one component

- **WHEN** the player ticks Creature parts and then unticks Beeswax inside it
- **THEN** Creature parts reads as part-ticked and the page lists the recipes that use any other Creature part

##### Scenario: An undiscovered recipe is not hinted at

- **WHEN** an undiscovered recipe uses Beeswax and the player ticks Beeswax
- **THEN** the page does not list that recipe and Beeswax's recipe count does not include it

#### Recipe Detail

- The detail leads with its identity header: the recipe's 38px tile, its name in the serif face as the pane's one level-2 heading, and Craft as the pane's one primary.
  Its chips say where the recipe is filed ("Smithing · Weapons › Hafted", with no category for `general`), its time, "Learned {N} days ago" while the recipe is still New by the world clock, and its status.
  The status reads in the library row's words, tone and glyph for the same status and `requirementGap`, so the pane and the row never disagree, and keeps its bordered chip.
  The tile carries no status mark while that chip states the status; only where the chip is withheld, for an authority refusal or a live reading the listing has not confirmed, does an uncraftable recipe keep its pip on the dimmed tile.
  A long path or status ends in an ellipsis with the whole text as its title, and the chips wrap beneath the name without moving Craft or the close button.
- Beneath the header come the recipe's description, in the body ink, then an action row with Favourite and Add to shopping list.
  Favourite is a pressed toggle for the character chosen in the top bar, unavailable with its reason for a viewer who may not change that character's favourites, as the row's star is.
  Add to shopping list adds through the same path as the row's button, so it raises the same undo notice.
  Each action keeps focus on its own button.
- While a recipe is short of materials, a notice names what is missing in the library row's kind, tone and glyph.
  - One component short is a warning with a puzzle piece: "You need 1 more Steel Ingot", then the held and needed counts with "You have everything else" when the live reading agrees that it is the only shortfall.
  - Several short is the information tone, as `Notice` has no muted one, with a cube: "You are short of 2 components", then the amounts, "2 Iron Ingot, 1 Coal.".
  - A missing Tool is danger with a wrench, then what else is short, or that every component is there and the GM can say where to find or borrow the tool.
  The figures come from the live reading's per-requirement held and needed counts, and a choice group is named by its group, never by one of its options; a figure the reading cannot give, such as a currency or an essence, leaves that line out, and so does a requirement with no name of its own, such as an unnamed choice group.
  A tag requirement reads as "1 runic item", and an All-of lists its parts that are still short.
  A shortfall the listing did not bake, found only by the live reading, keeps the generic missing-materials reason.
  The notice then carries Add to shopping list and the action row drops it, so the action is never offered twice.
  A shortfall of a Tool alone offers no Add, because a Tool is found or borrowed; one also short of components does.
- Both Add to shopping list buttons carry the cart-plus glyph; while the recipe is on the list they read "On your list" with a check, and pressing one opens the shopping list as a screen change, so Back returns, on the same button.
  Craft stays in its place, drawn unavailable, while the live craftability says the craft cannot run or an iterative recipe's Character Prerequisites are unmet, so the header does not change size between a recipe that can be crafted and one that cannot.
  The unavailable Craft is `Button`'s `unavailable` form, never `disabled`: it stays focusable, writes `aria-disabled`, reads `data-crafting-craft-disabled="true"`, and a press by pointer, Enter or Space starts no craft and opens no roll prompt.
  It states why with the reason the header already gives, a chosen short band frame's own reason or else the status wording, as its accessible description and as its tooltip.
  This holds for every recipe type, and for a player choice not yet made.
  A redaction teaser draws the same unavailable Craft button in the same place, whatever it hides: its label and icon are those every recipe's Craft carries, and its described reason only the teaser's status wording, so it names and counts nothing hidden and a press does nothing.
  A recipe that nothing has evaluated and the listing calls available draws none.
  A recipe that holds a workpiece shows Continue in Journal in its place.
  A craft in flight keeps the button, busy: it keeps focus, announces `aria-busy`, reads "Crafting…" and ignores a second press, and is never `disabled`.
  While it is in flight the header states no authority refusal, because the claim that would refuse a start is that craft's own.
- The detail body is keyed on the recipe's `modeToken` (simple,
  routedByIngredients, routedByCheck, progressive, iterative), so each resolution mode renders
  its own body (ingredient sets, routed-by-check outcome-tier table, progressive
  body, iterative recipe body, etc.).
- In the simple and ingredient-routed bodies, every section of the detail is a card with its heading inside it, in this order: What you get, Requirements, This craft will use, Tools.
  A section with nothing to show draws no card.
  Inside a step's card the same sections draw their heading and rows without a box, because a card never contains a card; only the essence table of an older recipe keeps its frame there.
  A recipe of several steps draws What you get last, beneath the steps, because it is the final step's product.
  The bodies routed by check, progressive and iterative draw the same cards for the sections they share.
  - What you get lists each result as a full row of art, name and amount, and a result with details opens them.
    A choice group is a labelled well over its alternatives, one row each, and an All-of alternative is one nested "All of these together" well of its parts, and no deeper.
    A choice the player makes that is the only result asks its question in the heading, "What you get (choose one of)" or "What you get (choose up to N of)", and draws its alternatives with no inner well.
  - Requirements carries its hint ("Choose what this craft will use for each requirement.") beside its heading, and "Pick for me" in the same row.
    The tiles, the alternatives chooser and the essence pool all open inside this one card, beneath the tiles.
  - This craft will use lists a row per planned item with its art, name, "You own N." and the quantity, and a row whose quantity exceeds what is held says how many more are needed.
  - Tools lists a row per required tool with its availability chip, and an "Any one of" group marks each alternative Have or Missing; every such chip carries a check or a cross.
  - An alternative needing several Tools together is a nested well named by its Tools, headed by one row of the layer-group glyph, "All of these together" and the option's own Have or Missing chip at the end, over one row per Tool, each with its own Have or Missing, and the option is Have only when every Tool is.
  - When the section holds one requirement and it is a group of several options, the heading reads "Tools (any one of)" and the options sit directly in the card with no inner well.
    A tool with details opens them.
  - A recipe routed by ingredients draws its set selector above these sections, in a card headed "Ingredient options" with the routing hint beside the heading.
- The iterative recipe body has two faces.
  - Before a workpiece exists, the body shows:
    - the requirements and the ingredient set;
    - a goal strip of Succeeds when, Fails when and Produces, each stated only when the recipe has it;
    - the header primary "Start crafting", which stays "Start crafting" after an earlier roll; a successful start opens the Journal on the run it created, for the crafting actor, with no further press, and a refused or failed start stays on the recipe;
    - when the crafting actor fails a recipe Character Prerequisite, a warning above the goal strip, "{actor} doesn’t meet this recipe’s requirements: {names}.", and no "Start crafting", because craftability never consults the iterative start refusal.
      It is judged as the start refusal judges it: on the actor's live roll data, never a clone, against the system's read union (the world library and the system's surviving legacy list), and only while no workpiece of the recipe exists.
      Its browser row and header then read "Requirements unmet" where they would read "Ready to craft", and the header draws no blocking callout, so the reason is stated once and never as missing materials; missing materials still outrank it, as the start refuses them first.
  - While the actor has an active workpiece of the recipe:
    - the header primary is "Continue in Journal", which opens that workpiece in the Journal and starts nothing; when the Journal lists another actor, it switches to the crafting actor first;
    - the body is one strip headed "In progress: {step}", or "In progress" alone for an unnamed single step, stating the counters the viewer may see and "Session {session} next", and the pane shows no material shortfall, status, scrim, blocker or requirement table;
    - it continues the actor's first active workpiece of the recipe, so a second start is not offered;
    - a counter the viewer may not see states nothing, and an unreadable run states no counters or session but is still continued, never restarted;
    - the recipe's browser row states "In progress" in the information tone, with no danger ground, pip or scrim, and its accessible name includes it.
  - An iterative recipe shows no run summary or roll result in either face; its outcome is the Journal's.
  - A redacted teaser draws its header and the sections its model carries, in both faces, and its stages are never reordered.
- A redacted teaser offers Favourite and an unavailable Craft, and no Add to shopping list or shortfall, and its status reads "Check with your GM".
- The name, chips and Craft stay in view while the recipe's details scroll; the description, the action row and the blocking callout scroll with them.
- Before crafting begins, the detail header visibly shows a fully revealed timed
  implicit recipe as a clock chip holding the time alone, which assistive technology hears as "Duration".
  A fully revealed `simple` multi-step recipe instead shows the aggregate once, heard as "Total duration", while every timed ordered step shows its
  compact duration in a non-shrinking clock chip at the end of the label row.
  A fully revealed recipe the listing knows takes no time shows "Instantaneous", as the library's time filter reads it.
  Instant steps, a recipe whose time the listing cannot read, time-feature-disabled systems, and Discovery-Mode teasers show no duration value.
- When a recipe or stage has more than one ingredient set, the player chooses among them as an ingredient-route comparison.
  - The comparison is a RadioCardGroup in which each set is a route, labelled by its name, or by its ordinal when unnamed.
  - Each route states its status: its craftability, meaning craftable, a shortage of N entries, or a blocking tool.
  - Each route shows its products as dense ListRows, including routes not chosen.
  - The detail reflects the chosen set.
- Show the `check` descriptor (DC / skill / roll formula) when present, marking it
  optional or mandatory per mode and unusable when no roll formula is authored.
- Show the outcome-tier table for `routedByCheck` recipes, with each tier's
  awarded results (success tiers only).
- Show blocking reasons when not craftable (derived from `browseStatus`).
  A chosen short frame of a Choose one band adds one blocking reason naming its first short part with that part's have and need, and Craft keeps its shipped enabled policy.
- Essence requirements use the GM-authored `EssenceDefinition.icon` after canonical icon normalization for legacy set-level requirements, first-class essence ingredient tiles, and essence choices within mixed alternatives.
  Missing or unusable icons use `DEFAULT_ESSENCE_ICON`.
  An essence requirement's label is one localized template, "3x Fire essence", and MUST NOT repeat the essence noun: a name that already holds the localized noun as a whole word, case ignored, reads as itself, so "Tide Essence" reads "3x Tide Essence", while "Quintessence", which holds it only inside a word, reads "3x Quintessence essence".
  An essence's authored `EssenceDefinition.colorToken` additionally tints its glyph and its pool bar through the shared `--fab-tag-*` palette, and a `null` or unrecognized token falls back to the theme accent — which is what every essence renders as today, so an unauthored system is unchanged.
  The tint is scoped to the glyph and the bar; label text keeps the standard body/muted text colours, so an authored colour can never reduce label contrast.
  Non-essence images and the existing accessible labels and selection semantics remain unchanged.
- A component or tag requirement tile treats Foundry's generic `icons/svg/item-bag.svg` sentinel as "no image" and renders the tile's fallback glyph, never the bag itself.
  The sentinel reaches a tile two ways — a tag requirement with nothing matching in inventory has no item to read an image from, and a matched item may carry the bag literal as its own `img` — and both resolve to the glyph.
  It never falls back to `DEFAULT_RECIPE_IMAGE`: the blueprint is the _recipe's_ fallback (see `data-models` §Recipe requirement 16) and is not a material's fallback.
  The recipe-image chokepoints and the tool-state image path keep their existing fallbacks unchanged.
- (No learn action on the Crafting tab: recipe learning is wired through the Inventory surface only — see `ui-system-studio/spec.md` §Books & Scrolls Surface.)

##### Requirement Rail

- A set's fixed, choice and essence requirements render in ONE rail of uniform slot tiles, replacing the separate image grid, the stacked alternatives picker, and the essence list.
  Three disconnected surfaces cannot tell a player which requirement still needs attention, which is the whole job of this area.
- Every slot carries one of three states — **met**, **partial**, **short** — because a two-state surface renders an untouched choice and a genuinely unaffordable one identically, and marks a half-filled essence as an error.
  A fixed requirement is met at or above its need and short below it; an unchosen choice slot of a group that keeps its slot is **partial** (a to-do, never an error); a chosen choice slot is met or short on its own numbers; an essence requirement is short at zero delivered, partial while partly delivered, and met when fully delivered.
  A fixed CURRENCY requirement is the one exception to the ratio rule: it is binary by construction, so its state comes from the resolver's verdict for its group.
  Fixed currency requirements are charged before any chosen currency spend, so a joint shortfall reads on the chosen option, not on the fixed slot.
- A currency requirement tile renders its cost in place of a have/need pip.
- A choice group of two or more component, currency or All-of options renders as a Choose one band beneath an "Every craft uses" row of the other slots, never as a slot (`design-system` §Choose one band).
  A band is never unchosen: it opens on the solver's default frame.
  An All-of option is one frame with one tile per part, each tile reading the stock spare after every claim above the band over the part's need.
  Each frame's foot states in words whether it is chosen, ready, not used, needs more of a part or uses stock claimed above.
  A short frame stays choosable; once chosen it blocks the craft, and the refusal names its first short part with that part's own have and need.
  A frame whose currency the purse cannot pay beside the currency claimed above it is short, and the craft refuses naming that currency part and the currency already claimed.
  A read-only rail draws the band locked.
  A one-option All-of group renders its parts as fixed slots.
- A currency configuration reason renders once per rail, not per tile: the reason belongs to the world's configuration rather than to any one requirement, so repeating it per tile would assert it as a property of each.
- At most ONE chooser is open at a time; the open slot is the rail's single point of interaction.
- A choice slot whose chosen option is an essence keeps its own chooser: its panel shows the alternatives with the shared essence pool beneath them, so the player can switch to any other alternative at any time.
  A choice slot's caption states its alternative count whichever kind of option is chosen.
  This and the chooser bullets below apply only to groups that keep their slot.
- An essence alternative reports the essence the held stacks carry against its authored amount, and reads satisfied exactly when the resolver would consider that alternative fundable.
  Fundable is not funded: the slot's own ratio still reports what the pool allocation delivers.
- A tag option matching several held stacks opens its held-stack picker in the slot's panel: the shared `ChoiceOptionList` radiogroup, one candidate per stack, each reading held against the slot's need.
  A stack held short of the need has its chip and name dimmed, with its reading at full opacity, and is still offered and described by that reading; the picker reads held stock only, so no stack is disabled; contention surfaces in the slot's verdict.
- Focus auto-advances to the first unsatisfied slot until the player opens a slot themselves, after which the player's choice sticks.
  The remembered slot is re-validated on every read against the live slot list, falling back to the first unsatisfied slot and then to the first slot, so changing set, step or recipe can never leave a stale or absent chooser open.
  For a group that keeps its slot, clicking the open slot's tile again closes the chooser instead of reopening it, and the closed choice is remembered the same scoped way: it stays closed until the player opens a slot again (including re-clicking the same tile), while changing set, step or recipe re-derives the default open slot as before.
- Auto-advance never steals focus, and it announces through its **own** live region rather than the progressive stage list's reorder region, because a progressive recipe renders both surfaces at once.
- The rail is a **disclosure**, not a tablist: fixed slots are not selectable, so tab semantics would promise a selection the surface does not offer.
  A choice or essence slot is a `<button>` carrying `aria-expanded` and `aria-controls` over the whole tile column, and the panel it opens is labelled back at its tile.
  That panel is itself an exposed named `role="region"`, because `aria-labelledby` on a roleless element exposes nothing to assistive technology.
  A fixed slot is `role="img"` with a label, because an `aria-label` on a non-focusable span exposes nothing.
- Open state is drawn as an accent-soft fill plus a caption line, never as an accent ring: the app already paints an accent ring for `:focus-visible`, so a ring would make "focused" and "open" indistinguishable to a keyboard user.
  Open state and satisfaction are independent, so the open treatment sits on top of the status border rather than replacing it.
- "Pick for me" fills the set's unmade choices and tag slots and suggests an essence allocation.
  It leaves every Choose one band on its current pick.
  It ranks a group's alternatives by whether they are satisfied, then by coverage (what is held over what is needed), then by authored order, so an essence amount is never compared against an item count.
  An All-of option's coverage is its parts met over its parts total.
  When it switches a group onto an essence alternative, it suggests the allocation for the new selection rather than keeping the previous one.
  It lives in the rail header, scoped to the rail: the rail renders inside step and routed bodies while Craft is the recipe's identity-header primary outside the scrolling body.
  On an infeasible inventory it returns the best partial suggestion and an honest shortfall rather than throwing or looping.
- Every rail control is keyboard-operable and named for assistive technology, and bar transitions honour `prefers-reduced-motion`.

##### Essence Pool and Consumption Plan

- A set's essence requirements are funded from one shared, player-editable **essence pool**, scoped to a single ingredient set on a single step, because that is the granularity at which the engine consumes.
- Each carrier row offers a keyboard-operable stepper allocating units of one held item to the pool, and the allocation the player sees is exactly what the craft consumes.
- A carrier's allocatable maximum is its `ownedUnits` — the units left AFTER the set's non-essence plan has claimed — never the raw stack quantity, so the stepper cannot allocate the player into an infeasible state.
  The pool composes the shared `EssencePool` with `capAtHeld`, so that cap holds after every requirement is met: the player may over-fund deliberately, up to the units owned.
- A requirement's ratio reports what the allocation contributes over its `need`, as essence amounts, never the whole matching inventory; the bar stops at the need while the ratio states an over-funded pool as it is, `4 / 2`, as the library specimen does.
  The surplus is stated in words beneath the source list, one sentence per essence ("{essence}: {amount} more than required", the journal stage's own wording), and the consumption-plan panel states the same line.
- The **consumption-plan panel** states what the craft will spend before it is spent: one row per planned item with the quantity that item contributes, plus a pending line naming the requirements still to choose.
  That "still to choose" list is joined with the platform list formatter rather than an authored separator key, so the join is correct in every locale.
- A chosen All-of option enters the consumption plan as one row per part, each with that part's own quantity, holding and verdict, because the craft spends every part.
- Legacy set-level essence requirements (`IngredientSet.essences`) are threshold-only and never consumed, so they cannot enter the pool.
  They keep their existing requirement-row presentation.
- **Item details belong to the detail phase.**
  `hydrateCraftingRecipe` adds `itemDetails: { [key]: ItemDetails }` to the model, and a row that opens carries a `detailsKey` into it; a row without one does not open.
  The all-recipes summary carries neither, and neither does a redacted recipe or one in `alchemy` or `iterative` mode.
  See § Item details.

#### Item details

A row of the Crafting tab that names a component, a Tool or a result opens a modal that says what the item is and what part it plays in this craft.
The GM decides per line what the modal says (`ui-entity-editors/spec.md` § What players see), and the default is the component's own description and no Item sheet.

- **Which rows open.**

  | Row | Opens |
  | --- | --- |
  | Consumption plan: component and All-of part rows | yes |
  | Consumption plan: tag, currency and essence-carrier rows, the rail tiles and the shopping list | no |
  | Tools table: a Tool, each any-one-of alternative and each Tool of an All-of alternative | yes |
  | Outputs: component rows, choice members and All-of parts, in every step card | yes |
  | Outcome-tier yields and progressive stages naming a component | yes |
  | Ingredient-route comparison products and the Journal's owed picks | no, masked only, because each already sits in a control |
  | Currency and recipe-knowledge results | no |

- **The model.**
  Each entry is `{ kind, veiled, discovered, name, img, tags, owned, description: { mode, paragraphs }, hint, sheetUuid? }`, and a Tool entry also carries `breakable`, a result entry its `resultId`, and an unveiled result entry and every ingredient entry its `componentId`.
  The key is `result:<resultId>`, `ingredient:<setId>:<groupId>:<optionIndex>[:<partIndex>]` or `tool:<toolId>`, prefixed `step:<stepId>:` where the recipe has several steps; the ingredient key names its set because group ids are unique only within one.
  Two steps may share a result id: `resultDetailsKey` answers one key for it, the entry whose component the caller names, else the last step's, and both the output rows and the discovery notice read it.
  The `component` text is the stored component description scrubbed to one plain-text paragraph, a Tool reads its component's else its own description, and the `own` text is split into paragraphs at blank lines.
  Nothing is enriched on the player's client.
- **The modal.**
  It is a dialog named "{kind}: {name}" with a subtitle naming the character and the recipe.
  Its head is the player detail header at heading level 4: the item's art and name, what the character owns (or "None owned"), a chip for its kind, a chip for each tag and a "Discovered" chip on a hidden result the character has made.
  It sets `trapFocus`, and Escape closes it before anything beneath it.
- **Find recipes with.**
  The modal's footer offers **Find recipes with {name}** on an ingredient or an unveiled result whose component the listing names, and never on a Tool or a veiled entry.
  Pressing it closes the modal and opens By component with only that component ticked, and with You own off unless the character holds it.
  Where one pane shows at a time the details close with it, and focus lands on By component's heading.
  A name too long for the button ends in an ellipsis on one line, with the full text as its tooltip.
- **The description.**
  It is a region named "Description", shown only when there is something to say, and a Tab stop only when it holds text to read.
  Mode `none` draws nothing.
  Mode `component` over a component with no text says "This item has no description.", which is no Tab stop, and mode `own` shows the GM's paragraphs.
- **The context section** is computed from the pressed row and the live craftability, so changing a choice cannot leave it stale.
  An ingredient says "This craft will use" and then "{need} of your {owned}" with "{n} left after" or "None left after", or, when short, "You have {have} of {need}" or "You have none" with "{n} more needed".
  A Tool says "This craft needs" and then "You have this" with "Not used up", or with "Can break" where its breakage can end its use, or "You don't have this" with "Needed to craft".
  A result says "You get this from" and then "{tier} outcome", "A successful check" or, for a recipe with no check, "Crafting this recipe", with "If you choose it" on a choice member and its amount; a progressive stage states its amount too.
- **An undiscovered result** shows its stand-in name, the question glyph, an "Undiscovered" chip and the GM's hint, or "You'll find out what this is once you've made it." where there is none.
  It carries no owned count, tags, description, context of the real item or Item sheet, and the GM's text is not sent to the client.
- **The Item sheet button.**
  `sheetUuid` is the component's or Tool's registered Item, else its origin, and is sent only when the GM allowed it and the entry is not veiled.
  The player's client resolves it with `fromUuid` inside `try`/`catch` whenever the open entry's `sheetUuid` changes, and a rejection or `null` is absence; a lookup that settles after the modal moved to another entry is dropped.
  "Open item sheet", a ghost button, renders only while the open entry still carries that `sheetUuid` and is not veiled, the Item resolves, the user holds Observer permission on it (for a compendium Item, its pack's permission for that user) and the Item has a sheet; the permission is read before the sheet, and the GM's dialog names players by the same rule.
  Pressing it closes the modal, returns focus to the row and calls `sheet.render(true)`, which both application generations accept.
  Foundry still enforces its own permission, and Fabricate never raises anyone's.
- **Keyboard and names.**
  An openable row is named by its visible name, its state and "View details", the state in its own lower-case wording where it falls mid-sentence.
  Rows are keyed by `detailsKey`, so focus returns to the same row after a craft re-renders it; two yields of one tier that share a key are keyed apart by position.
  Escape, and opening the sheet, return focus to the row that opened the modal, after a reload that keeps the key too.
  The modal closes when the selected recipe changes or vanishes, or the key does, and does not reopen when the recipe returns.

##### Scenario: A player opens a shortfall

- **WHEN** a player presses an ingredient row whose component they hold one of and the plan needs two
- **THEN** the modal reads "You have 1 of 2" with "1 more needed"

##### Scenario: The sheet is not offered

- **WHEN** the GM did not allow the sheet, the player lacks Observer access, the Item is gone or the result is undiscovered
- **THEN** the modal draws no "Open item sheet" button

##### Scenario: A recipe with no check

- **WHEN** a player opens a result of a recipe that rolls no check
- **THEN** the context row reads "Crafting this recipe"

#### Awards in the run summary

- The result box lists every award the last craft made: one chip per created Item with the quantity that craft awarded (never the Item's stack total, which also holds earlier crafts' items), then one per currency credit and one per recipe grant.
- A credit reads its label, else its unit, with its amount and unit; a credit of zero draws no chip.
- A grant reads its recipe's name with "Recipe learned" or "Already known".
- Credits and grants come from the craft reply's `currencyCredits` and `knowledgeGrants`, which both result whitelists carry and a secret check's reply omits.
- Each Item's quantity comes from the reply's `createdResultAwards` (`[{ itemUuid, quantity }]`, summed per Item from the award receipts), which both whitelists carry and a secret check's reply omits; a reply without it falls back to the Item's stack quantity.
- The result box is drawn once, in the Run Summary; the recipe detail body does not repeat it.

##### Scenario: A craft pays coins beside its item

- **WHEN** a craft awards an item and 5 gp labelled "Patron's tip"
- **THEN** the result box shows the item and "Patron's tip 5 gp"

#### Discovery in the run summary

- The Run Summary shows one notice for each hidden result the last craft made for the character: "You discovered {name}", then "You knew it as “{stand-in}”." or "It was the unknown item.", and a "View details" action described "View details for {name}" that opens the item's details.
- The notice reads only the craft reply's `discoveries`, which both result whitelists carry.
  A secret check's reply omits them, so a secret craft shows no notice.
  A discovery that lands otherwise, in a timed run, a pick settled in the Journal or a reply that timed out, shows no notice either.
  The Journal names the item and the row is unveiled.
- A notice draws once the reloaded listing has unveiled its entry, and not before.
- The player stores reload when the selected actor's `discoveredResults` flag changes, through the run-flag subscription, so another client's discovery unveils the row without a craft on this one.

##### Scenario: A craft discovers a result

- **WHEN** a craft's reply carries a discovery and the listing has reloaded
- **THEN** the Run Summary shows "You discovered {name}" with a "View details" action that opens that item's details

#### Shopping List Panel

- Session-scoped aggregation of materials needed for queued recipes, drawn as the shopping page (§Crafting Layout).
- A chosen All-of option is shopped as its parts, each merged with the other rows that name the same material.
- Shown as the shopping page of the Crafting tab.
- Essence shortages from first-class ingredient states and legacy set-level essence states retain the first nonblank GM-authored icon across aggregation.
  Later blank values do not erase it.
  Render-time canonical normalization uses `DEFAULT_ESSENCE_ICON` when the retained value is missing or unusable, without changing need/have totals.
- Every requirement for one essence SHALL fold into one row, whatever amounts the recipes ask for and whichever way they ask, because all of them spend the same held amount.
  Within one ingredient set the amounts add up, and across alternative sets the largest is taken.
  The row is named by the essence alone, never with a recipe's amount.
- A recipe's planned quantity is at most 99, however it is raised.
- A queued recipe that no longer exists, or that the player can no longer see, says so and can only be removed.
- The aggregation shops an essence requirement against the amount **held**, not the amount the plan delivers: `RecipeManager.evaluateShoppingRequirement` deliberately restates an essence state's `owned` as the `have` it aggregates on.
  This is the one place `owned` is reported as `have` (see §Per-Set Craftability), because `delivered` is capped at `need` and a shortage shopped against it would always read satisfied.
- The aggregation SHALL evaluate against the selected crafting actor, not against the component-source actors alone.
  The currency affordance probe is actor-bound, so an aggregation that supplies no crafting actor reports every currency requirement as missing regardless of the actor's balance.
- A currency requirement's affordability verdict is scoped to a **single craft of a single recipe**, because that is the only question the affordance probe answers.
  The aggregation SHALL NOT report an affirmative verdict for an aggregate that exceeds one craft's cost; such a row stays visible, states how many times the cost recurs, and presents no affordability verdict.
  A negative verdict is exempt and SHALL stand for any aggregate, because an actor who cannot pay for one craft cannot pay for more.
- A currency row that presents no affordability verdict — whether because the world's configuration refused it or because the aggregate was never established — SHALL NOT count toward the missing-components total.
  That total names components the player can go and acquire, and neither row is one.
- The shopping page heads with **Clear list**, drawn with an x glyph, which appears only while recipes are queued, and the heading keeps the library heading's height either way.
  The title is a heading in the serif title style of the library's title.
  Three neutral stat boxes follow, with no glyph and no danger tone: **Recipes**, **To find** and **Tools missing**.
- Each queued recipe is a dense row with its status line, a button that opens its details, a quantity stepper that holds at one, and a remove control.
  The status line is worded as the library row words it, with its glyph and toned text, and states one craft of the recipe: above a quantity of one it says so.
  A recipe the player cannot see states no status.
  The row's controls are named for its recipe.
- Beside the recipes, **Still to find** lists every component whose total need over the queue exceeds what is held, with the held and needed counts and the number still to get.
  **In hand** lists every component whose held count meets its total need.
  A component partly covered stays under Still to find.
  The same component, essence or tool named by several queued recipes is one row, and a recipe queued more than once multiplies its need.
- A tool the crafter lacks, or holds broken, is listed with **Missing** or **Needs repair**, and a tool an active station supplies is not listed.
  Essences show the same held and needed counts, and a currency cost states its verdict without a balance.
- A have and need count is announced as words, and its bare figures are hidden from assistive technology.
- The page lays its lists in two columns when its own width is 720px or more, and in one below that, so the details pane opening beside it narrows the page and the layout follows.
- Removing a recipe moves focus to the next row's open button, or the one before when it was last, and to **Browse all recipes** when none is left.
  Clear list also moves focus to Browse all recipes.
- With nothing queued the page shows no stat boxes, and an empty state fills the page with an ordinary **Browse all recipes** button that opens the recipe library.

#### Undo Notice

- A change to the shopping list is reported by one in-window notice in a row of its own under the main page, so it covers no row, page control or Craft button at any width.
  It announces itself once as it appears, a replacement included, and it never takes focus.
- Adding a recipe says "Added {name}" with what is still to find.
  The detail is read from the whole list's totals, because recipes on it can need the same item: it names up to three things still to find, gives their number beyond that, and says the player has everything when nothing is left.
  An add that leaves the list as it was, at the quantity cap, says nothing.
  Its actions are View list, absent on the shopping page itself, and Undo.
- Removing a recipe says "Removed from shopping list" with the recipe's name, and clearing says "Shopping list cleared".
  Each offers Undo.
- Undo restores the exact list, order and quantities, and touches nothing else.
  The notice is cleared when the list next changes by any other route, a quantity change included, so an Undo never drops a later change.
  Changing the character, or leaving the tab, clears it.
- Starring or unstarring a recipe says "Added to favourites" or "Removed from favourites" with the recipe's name, under the same rules, and its Undo restores the whole favourites list, order included; see Favourites Page.
- The next notice replaces the last.
  A notice goes after 9 seconds, except that it stays while it holds focus or the pointer is over it, and goes once neither is so.
  A change made from the keyboard keeps its notice until it is answered, replaced or the pointer is used, because the notice can be many stops away.
  It can be dismissed, by its close control or by Escape inside it.
- Ctrl+Z, or Cmd+Z, undoes while the notice stands, from anywhere in the tab but a text field, and does not reach Foundry's own undo.
- After Undo, View list or Dismiss, focus goes to the restored recipe's row on the open page, else the list's first row, Browse on an empty list, or the search field, so it never falls to the page.
  While the details replace the page, focus goes to the details' own primary or close control, and View list closes the details to show the list.
  Used from the pointer, that scrolls nothing.
- Feedback that offers no action keeps Foundry's notifications.

##### Scenario: A player removes a recipe and changes their mind

- **WHEN** the player removes a recipe from the middle of the list and presses Undo
- **THEN** the list returns with that recipe in its old place and every quantity as it was

##### Scenario: The list changes before Undo

- **WHEN** the player removes a recipe and then changes another recipe's quantity
- **THEN** the notice is gone, so no Undo can drop the quantity change

#### Crafting Layout

- The Crafting tab has three regions: a left column, a main page and a details pane.
  The main page and the details pane stand on the page ground, and the left column is a rail one step lighter.
  The column holds the pages and, while the recipe library is open, the recipe filters.
  The main page is the workshop, the recipe library, a scope page or the shopping list.
  There is no right-hand column.
- The column's pages are **Workshop** (a house), **Favourites**, **Shopping list**, **Newly learned** (a scroll), **Recently crafted** (a clock with a turning arrow) and **By component** (a stack of cubes), in that order, drawn as the shared navigation's labelled rows with the current page marked.
  The Favourites, shopping, Newly learned and Recently crafted rows show how many recipes they hold.
  Search results has no row of its own and keeps Workshop marked.
- Under the pages, a **Recipe library** section is headed "Craftable / all" and holds **All recipes**, then, when the listing has more than one crafting system, one row per system with its picture (a glyph when it has none).
  Each row shows how many of its recipes are craftable out of all it lists.
  The counts are the library's own, so a recipe the library does not list is not counted, and a redacted recipe counts in the whole but never as craftable.
  All recipes opens the library with no system chosen, a system row opens it filtered to that system with no other filter, and the current row is marked.
- On the library the column is a region named for the recipe filters and holds only the Workshop row, a rule and "Filter recipes" (see Library Filters), with no row marked.
  The pages, the Recipe library section and the system rows are drawn on every other page, and the drawer shows the same as the column.
  Choosing another system is the "Crafting system" filter, whose options keep the counts of the recipes each would list.
  The filters are not drawn on any other page.
- The open page is per window and is not saved.
  The workshop is the page when the tab opens.
  Adding a recipe to the shopping list from a row does not change the page.
  Changing the selected character keeps the open page.
- The shopping page holds the shopping list at the page's width, and opening a queued recipe from it opens the details pane beside it.
- No recipe is selected when the tab opens, and the page takes the width the pane would hold.
  A starting selection still opens its recipe, and one that arrives while the shopping list is the page turns to the library first so the recipe's row is revealed.
- A recipe's details open in a pane beside the page, a labelled region named for the recipe, with a close button in its top-right corner level with the header.
  The pane shows while a recipe is selected, and while a Run Summary is showing with nothing selected, so a spent one-use recipe still reports its result.
- At a content width of 960px or less one pane shows at a time, and the breakpoint is a container query on the layout's content box.
  An open recipe's details replace the page, and closing them returns the page with its scroll position and focus kept.
  In this mode the pane's corner close button gives way to a labelled "Close recipe" button at the pane's top left, so exactly one close control shows at any width.
  The left column becomes a drawer opened by a **Browse** button at the top of the page.
- While the drawer is open the rest of the crafting area is inert, a scrim button named "Close menu" closes it, and focus moves into it and returns to Browse when it closes.
  Choosing a page closes the drawer, and changing a filter keeps it open.
  Closing it while details replace the page moves focus to the pane's close control, because Browse is out of reach then.
  Growing the window past the breakpoint closes it.
- Closing the pane clears the selection and returns focus to the control that opened it, else to the recipe's row, to its open button on the shopping page, or to the search field when neither is shown.
  A queued recipe's open button names the recipe and is a separate control from the one that removes it.
- Escape steps back one layer at a time: a modal, a popover, the drawer, search text the player is editing, an open requirement, then the pane.
  An Escape that closes the drawer, a requirement or the pane is stopped, so Foundry's own Escape does not close the window, and a requirement closed this way does not open again at once.
  Closing while a craft is running keeps that craft's summary, which shows when the craft ends.
- A selection the listing no longer holds, with no Run Summary pinned for it, is cleared; a recipe a filter merely hides stays selected.

##### Scenario: The window is narrow and a recipe is open

- **WHEN** the content width is 960px or less and a recipe is open
- **THEN** the details show and the page is hidden and inert
- **AND** closing the details shows the page at the scroll position it had and returns focus to the recipe's row

##### Scenario: The drawer is open

- **WHEN** the player presses Browse at a content width of 960px or less
- **THEN** the left column shows over the page with a "Close menu" scrim beside it, the page and the pane are inert and focus is inside the column
- **AND** pressing Escape closes the drawer first, returns focus to Browse and leaves the details pane open

##### Scenario: A page is chosen from the drawer

- **WHEN** the player chooses the shopping list in the open drawer
- **THEN** the drawer closes and the shopping list is the page

#### Run Summary

- A Run Summary shows only for the character who was selected when the craft started, and comes back for that character, undismissed, after another was chosen.
  Entering the tab as another character shows none of it.
- The **Run Summary** is a card at the top of the pane, above the recipe's details, with the **Discovery** notices inside it.
  It shows for the selection or the recipe just crafted when that recipe has a craft outcome recorded in session state and not yet dismissed.
- The Run Summary stays up for the recipe just crafted after the craft removes it from the listing (a spent one-use scroll): it keeps that recipe's name and art and its result, and the empty state does not replace it.
  It offers no craft action.
- The Run Summary is **self-contained**: it surfaces the latest outcome, plus a keyboard- and pointer-accessible dismiss
  button that hides the summary.
  Dismissing it while a recipe is selected moves focus to the header's Craft button, or to the close button while that button is absent, disabled or unavailable.
  It names the recipe only when the header below does not name the same one, and takes at most about 45% of the pane.
- The recipe's identity header holds the pane's one Craft button, which carries the `data-crafting-craft` hook and reads "Craft another" once a result is recorded.
  While the recipe cannot be crafted it stays, drawn unavailable.
  A craft in flight leaves it busy: it keeps focus, announces `aria-busy`, reads "Crafting…" and ignores a second press, and is never `disabled`.
- While the run has steps left, the summary offers "Continue in Journal", which opens the unfinished run there.
- The Run Summary's result box keeps its `Craft complete` or failure head and states what was rolled, then the executed check's evidence rows.
  A `Rolled` row leads them for a summed check, on a success and on a failure, with a target or without one: the chat card's dice line, `1d20 (14) + 3 = 17`, or the total alone for a record without its formula.
  The head carries a bare total only where no such row is drawn, and a failure whose roll is stated repeats no message and never sends the player to the chat card.
  The rows after it are the same `Needed`, `Target`, `Pre-rolled` and `Margin` rows the chat card states (§Result Chat Cards), drawn through `CheckEvidenceRows.svelte`, rendered as keyed fact rows.
  A successful step with more of the run to come is headed `Step complete`, and one only begun, because it waits on the clock or on a choice, `Crafting started`.
  It withholds them only for a blind or secret roll, so a private or self roll still shows its roller the evidence.
  A counting check's sentence rows — `Count` (`{q} qualified − {c} cancelled = {n} net`) and a zero pool's `Pool` and `Result` — set in the body face as prose and wrap by word, while its figure rows keep the keyed row's mono; the salvage summary renders the same rows.
  Its tiles and their legend sit on the same neutral ground as its rows rather than on the box's tint, and the legend keys each mark by the very glyph the tile draws, beside the word that names it.
  A box whose check states evidence also states the outcome: "The check passed." on success, and "The check failed, and nothing was made." on a failure that awarded nothing; a failure that still awarded items states no sentence.
  The salvage summary never states that sentence.
- The unified player-facing Journal screen (see `ui-journal-app/spec.md` _Journal App (Player)_) is the cross-activity
  home for monitoring and advancing these runs; a direct cross-link from the Run
  Summary into the Journal is a deferred follow-up.

### Alchemy Tab

The player Alchemy tab is an IMPLEMENTED route (it replaced the earlier `{:else}` "Coming soon" placeholder in `FabricateAppRoot.svelte`).
Its content mounts inside `.fabricate-app-content` — the shell's nav rail is NOT part of this grid — so the content is a **three-column** layout `known . workbench . inventory` mirroring the Crafting/Gathering views' column structure.
The sides are compressible (`minmax(230px,280px)` each) with a floored, growable centre (`minmax(340px,1fr)`) so the 340px workbench floor coexists with the 1024px minimum window; its named container stacks at the shared `@container fabricate-alchemy (max-width: 960px)` breakpoint with the **workbench leading** the stacked order.
It uses `--fab-*` design tokens only (no hex — see the theme-colour contract).

The additional component-sources bar (`ComponentSourcesBar`) renders in the shared top bar on the alchemy tab (`ActorSelectTopBar` `showSourcesBar` includes `activeTab === "alchemy"`), so a player can pull components from other actors; the discipline block (system name + Switch) sits ABOVE the "Known recipes" heading, stacked (name on its own line, Switch below).

The a11y contract: the status pill is `aria-live="polite"`; the bench chip body is a focusable `role="button"` (Enter/Space add one; Shift+Enter removes one), the chip `−` (remove-one) and `×` (remove-all) are real focusable `<button>`s that `stopPropagation` so they never also add, and the palette `+` add is a real focusable `<button>` (drag is mouse-only, so the keyboard add is the required parity affordance); unavailable inventory rows carry the `disabled` attribute; the drop zone has an accessible name/role plus a non-color dragover cue (a thicker dashed border); chooser cards and "Switch discipline" are real buttons; on Switch, focus moves to the chooser heading.
Brew is the Workbench's one primary, a full-width green button, and it carries no ready pulse: its enabled state is what says the bench is ready.

#### Alchemy System Selector

- Shown only when multiple alchemy-mode systems exist; a chooser card per system carries `N known . M total` and an Enter action, and a "Switch discipline" button (shown only with more than one system) returns to the chooser and resets the per-selection workbench state.
- `N known` counts REVEALED recipes (per `recipe-visibility`), threading `componentSourceActors` into the summary so it matches the panel for item/Manual modes, not learned-only.
- Auto-enters if exactly one alchemy system is available.
- Persisted in the `fabricate.lastAlchemySystem` client setting.

#### Component Palette

- Grid of all components in selected alchemy system owned by component source actor(s).
- A name-search input filters the list, with a distinct filtered-empty "no matches" state separate from the onboarding "no components owned" state.
- Shows: image, name, available quantity (inventory minus workbench count), and — when the system has essences enabled and the component carries essences — the component's essence icons + per-unit counts.
- A visible per-row `fa-grip-*` drag handle (`aria-hidden`, inside the row button) signals draggability; drag stays mouse-only while the row's `+` add stays keyboard-reachable.
- Zero-quantity components remain visible but visually distinguished.
- Left-click: add one to workbench.
- Drag-drop from external sources remains supported.

#### The Workbench

- Session-scoped working set displayed as compact grid with quantity badges (e.g., "Iron Ore x3"); a placed component's essence icons + counts show on its chip.
- Each unique component appears once; adding increments the badge count.
- Chip interactions: the chip body adds one (left-click / Enter / Space); a right-click, Shift+Enter, or the focus/hover `−` control removes one; the `×` control removes all (delete the key).
  The `−` and `×` `stopPropagation` so they never also add.
- Supports: add from palette, add/remove/remove-all on a chip, clear all, submit.
- Submit triggers signature matching per existing Signature Resolution rules in `resolution-modes/spec.md`.
- The Produces preview surfaces the result component's essence icons + counts when essences are enabled.
- Drives the **five-mode status model** (`empty` / `assembling` / `ready` / `untried` / `no-reaction`, per `resolution-modes`) governing the status pill, Produces panel, and Brew button; client mode is advisory and fails safe to `untried` for any non-concrete signature (the engine is authoritative on brew).
- A brew-in-flight busy/disabled guard on Brew prevents double-submit (mirrors CraftingView's `busy` guard).

#### Discovered Recipes Panel

- Always visible on the left, with an onboarding zero-revealed empty state when nothing has been revealed and a distinct filtered "no matches" state when a search hides every revealed recipe.
- Shows recipes the viewer has **REVEALED** (per `recipe-visibility` — learned-by-brew ∪ the mode's reveal source), not learned-only (GM sees all, consistent with GM-sees-all).
- Searchable by recipe name.
- Selecting a revealed recipe **auto-loads** its signature onto the bench (a selection side effect, not a per-recipe button), scoped to recipes reducible to a concrete plain-component multiset.
- The "Craftable only" filter is DEFERRED this iteration.
- The non-revealed-recipe **count** (`valid − revealed`, never names/results/signatures) is shown in a footer.
- Visibility and learning semantics defined in `recipe-visibility/spec.md`.

#### Active Runs and History (cross-reference reconciliation)

- The alchemy tab does NOT host runs or history.
  Run monitoring remains a Journal concern (see `ui-journal-app/spec.md` _Journal App (Player)_); the tab's internal fizzle dead-end memory is not run history.
- The unified Journal screen surfaces alchemy runs alongside crafting, gathering, and salvage runs; an alchemy run is redacted there for a viewer who has not discovered its recipe.
- Forward-compat: the active station-tool chip stays in `ActorSelectTopBar` this iteration (the alchemy tab has no header/context bar yet); it migrates to an alchemy header bar if/when one is added.

#### Excluded from Alchemy Tab

- Shopping list
- Recipe browse list
- Favourites

### Alchemy Attempt Feedback

- Must not leak hidden recipe metadata on invalid combinations or failed attempts.
- An untried bench and a remembered-fizzle bench are distinguished ONLY by the per-character dead-end memory: an untried set reads `untried` (no confirmation that a reaction exists), and only a remembered fizzle reads `no-reaction`.
  A fizzle brew runs no check and shows no roll animation.
- No-signature attempts are shown as failed attempts with specific feedback and ingredient consumption per `alchemy.consumeOnFail`.
- If a matched attempt cannot route to a valid result group, show a misconfiguration error state (GM fix required) rather than a normal player-failure outcome.

### Learn Flow

- Confirmation dialogue when learn consumes item.
- Success/failure notifications with actionable reasons.
- Refresh list/detail state after completion.
- The learning flow is invoked from the Inventory surface (the book detail's learn affordances → `game.fabricate.learnRecipeFromInventory`); the item-sheet header carries no learn control.

### Inventory Tab

The player's owned crafting materials: what they carry, where it came from, and what it is for.
It shares the selected character and the component-source actors with the Crafting tab, so both agree on what the player owns.

- **Layout.**
  Two responsive columns — filters + item grid on the left, an item inspector on the right — reflowing to **stacked** below the container breakpoint.
  When stacked, the browse and detail panes split the window's content height, weighted toward the browse pane, and each scrolls on its own, so the grid's pagination bar stays the browse pane's footer and the bulk footer stays pinned at the detail pane's foot.
  Where the window is too short for both panes' floors, the content scrolls as a whole and each footer remains at its own pane's foot.
  The window is resizable, so a fixed column count is not the contract: the grid is responsive and its column count is an expression of the available width.
- **Filter chips.**
  A chip row in this fixed order: **All · Components · Essences · Tools · Books & Scrolls**.
  Each chip carries an icon and a live count computed over the search-filtered set, so a chip's badge reflects what selecting it would show.
  **Components** lists component cards only: a card present **solely** because it is a registered Tool appears under **Tools** and NOT under **Components**, while a component that is also a tool appears under **both**.
- **Sort.**
  Name / Quantity / **Type**.
- **Card contract.**
  Each item card is a **square thumbnail** carrying every at-a-glance signal, with the item name beneath.
  Every overlay sits **inside** the thumbnail's bounds and above it — not hanging off the card frame:
  - a **quantity pip**;
  - **corner badges**: a **recycle** badge when the item is salvageable, and a **wrench** badge when it is a registered tool.
    These two flags are **orthogonal** — a component can be both, and a broken salvageable tool is a common case — so they MUST NOT share one slot.
  - **essence pips**: one chip per essence the component carries, rendering the essence's **own authored icon**.
    Essences are GM-authored per system with their own icon; a fixed icon set, or a hue keyed on an essence's name, silently mis-renders any essence the GM named differently.
    The chip exists so the glyph reads against arbitrary artwork.
- **Row kinds, and what "owned" means.**
  The listing projects component rows, essence rows, Books & Scrolls rows, **and tool rows**.
  A **tool row** is emitted for an owned document that resolves to a first-class library Tool of a system and to **no component of that same system**.
  Tool identity resolves through the shared WIDE tool presence matcher defined in `data-models/spec.md` `## Tool` requirement 12 — durable `roles[systemId].toolId`, then the Tool's own source references, then its snapshot-name fallback — and **never** through `tool.componentId`.
  It MUST be the wide presence matcher rather than the narrow durable-identity gate, so the inventory and the crafting tool gate can never disagree about what the player is carrying.
  A component-only projection lists nothing at all for an owned item-sourced Tool, which carries `componentId: null` by construction; that was the shipped 1.8.0 behaviour, and it made every Tool authored in the Tool Studio invisible to its owner.
  A system with Tools and **zero** Components still lists its owned tools.
  A tool row's name, image and description resolve by the single precedence in `data-models/spec.md` `## Tool` requirement 13, with the generic `icons/svg/item-bag.svg` sentinel projected as **no image** so an unarted tool inherits the same default artwork an unarted component shows.
  A tool is never consumed, produced, salvaged or essence-bearing **in its tool role**, so a tool-only row carries no salvage surface, no essences, no used-by and no produced-by.
- **One card per unified physical stack.**
  The listing renders **one card per unified physical stack**, not one per crafting system.
  A physical document that backs a component in **N crafting systems** appears **once**, with its quantity counted **once** — a per-system card duplicated the same stack and let the player read N× the true count, and salvaging one card silently consumed the sibling's documents.
  The projection **aggregates then collapses**: each system contributes today's within-system aggregate of a component across every owned document and source actor (a **participation**), then participations whose **contributing-document identity sets intersect** collapse into one card, and `totalQuantity` / `sources` are computed over the **union** of the card's contributing documents **deduped by identity** (a document participating in two systems counts its stack quantity once) and summed per source actor.
  Document identity for this dedup and join is **`item.uuid` alone** — never a compendium/duplicate-source union: `_stats.compendiumSource` and the transitive `_stats.duplicateSource` are shared across **distinct** documents (Foundry may stamp a fresh `duplicateSource` on a drag-to-actor, depending on the core build), so keying on them would merge two genuinely-owned stacks and undercount real holdings (`getItemIdentityReferences` is the codebase's precedent for excluding `duplicateSource` from identity; see `data-models/spec.md` for the `roles`-map component identity these participations resolve through).
  This **adds** cross-system unification and does **not** disturb today's same-component aggregation: distinct documents (across stacks or source actors) that resolve to the **same** component still aggregate into one summed card, and distinct documents that resolve to **different** components — even when they share a compendium/duplicate-source template — stay **distinct** cards.
  The card's at-a-glance signals (salvageable, tool, essence pips) are the **union** across participations, essence pips **deduped by essence id**.
  `broken` is a **singular** physical property of the document(s), never per system.
  Essence rows (synthetic per-system aggregates keyed `essence:<systemId>:<essenceId>`) and Books & Scrolls rows are legitimately distinct per system and are **NOT** collapsed by this behaviour.
  A Tool contributes a **participation** on the same terms as a component, so a document that is **both** a managed component and a registered Tool (a whetstone) yields exactly **one** card — its component card, badged as a tool — and exactly **one** `systems[]` entry for that system, never two.
  Within one system a tool match on a document already backed by a component participation **folds into** that participation rather than emitting its own; across systems the ordinary contributing-document intersection applies.
  This is the common case rather than an edge one, because `_normalizeSystem` derives source references onto component-linked tools on every load, so both kinds resolve here.
  The primary participation is biased **component before tool**, so a mixed card keeps its component identity, key, salvage surface, essences and produced-by.
  A tool-only card is keyed `tool:<systemId>:<toolId>`; keying it by `componentId` would collide across every item-sourced tool in one system at `null`.
- **Broken treatment.**
  `broken` is a **read-only** verdict, and no engine path un-breaks a tool.
  It has **two** sources, and reading only the second reports almost every broken tool a player can actually see as intact:

  - the persisted **`flags.fabricate.toolBroken`** past fact — the authoritative presence-gate disqualifier, written by the `flagBroken` on-break action for **every** breakage mode and requiring no roll to know.
    This is the source that matters most: `flagBroken` is the only on-break mode that leaves a broken item in the player's inventory at all (`destroy` and `replaceWith` remove it), and a chance- or formula-broken tool carries this flag with **no usage counter** whatsoever.
  - a **projection** of usage exhaustion, which only `limitedUses` supports (the other modes decide at attempt time by a roll).
    Exhaustion is evaluated against **the Tool the owned document resolves to**, never a Tool found by `componentId`, which is unreachable for an item-sourced Tool and merely lucky for a component-linked one (two Tools may name one component).
    It MUST NOT be applied under the `checkDriven` tool-breakage authority: usage still accrues there, but the active check decides breakage and per-tool modes are ignored, so projecting exhaustion would report a perfectly usable tool broken permanently.

A broken item dims its artwork, takes a danger wash and a danger card border, and its **"Broken" pip REPLACES the quantity pip** — they are one slot, not two.
There is **no repair affordance** anywhere; the treatment states why the tool is unusable and offers no action.
Brokenness is about **usability, not salvageability**, and MUST NOT gate the salvage surface.

- **Inspector system selector.**
  When a card participates in **more than one** crafting system, the inspector presents a **system selector** as the **first** element of the detail header, above the `Info | Salvage` control, scoping the **whole body** (name, image, description, tags, tier, essences, used-by, required-for, produced-by, and the salvage surface) to the **selected participation** — the reported case is an essence in one system and an elemental tag in the other.
  The selector is a native **`<select>` drop-down** — a labeled VALUE choice ("pick which system's data this body shows"), **not** content-tab navigation and **not** a segmented toggle.
  A drop-down is what scales: a physical item can be registered in more than two or three systems, and a segmented control would grow too wide and wrap; a native select is a11y-clean by construction (a labeled listbox), so it needs no bespoke radiogroup/roving-tabindex ARIA.
  The label is associated with the control (`<label for>`), each option reads as the system **name** first with a plain-text affordance suffix (`<name> — Salvageable, Tool`) — deliberately **not** `<option label>`, whose present value REPLACES the visible option text — and the initially-selected option is the salvageable-biased primary.
  Display name and image are the **primary** (default-selected) participation's component name/image, biased to a **salvageable** participation first so clicking the union recycle badge never opens a primary with no Salvage tab.
  With exactly one participation the selector is **absent** and the surface is byte-identical to a single-system card — no selector node, no chrome, no layout shift.
- **Inspector Info order.**
  Broken banner → description → essences → **Sources** (hidden for books) → **Contributing** (essence rows only, gated `isEssence`) → Used by → **Required for** (tool rows only, gated `isTool`, spanning recipe / gathering kinds) → Produced by (gated `!isEssence`).
  Sources and Contributing are physical facts of the stack and stay card-scoped; every other Info leaf scopes to the selected participation.
  For a **tool-only** card the type chip reads **Tool**, and **Used by** and **Produced by** are OMITTED rather than rendered empty: a tool is neither consumed nor produced in that role, and "Not used by any known recipe" beneath a hammer several recipes require reads as a defect rather than as an empty state.
  A **Required for** entry is indexed against BOTH the Tool's own id and, when present, its linked component id, so the disclosure survives `componentId: null` on an item-sourced Tool.
  Sources, Contributing, Used by, Required for and Produced by each render through the design-system `XrefList`: dense 22px rows of one line, the role or kind as the row's trailing detail, and Sources and Contributing their `×N` quantity.
  An entry's kind is one of the closed set recipe, salvage and gathering; a recipe entry opens that recipe, and a salvage or gathering entry is not a control.
- **A veiled result's recipe is not a "Produced by" entry.**
  The Inventory tab's reverse index omits a recipe for a component whose only result there is veiled for the selected character, so the entry cannot name the secret.
  It reads the live recipe and the selected character's discoveries.
- **Used-by reverse index composition.**
  The inspector's **Used by** list MUST include every component reachable through an ingredient's matcher, not only components a recipe names directly.
  Each ingredient option's `match` is expanded through the match-handler registry (`getMatchHandler(match).expandToComponentIds` against that option's own system components), so a direct component reference expands to its own id and a tag matcher expands to every component carrying the tags.
  Entries are deduplicated per component and per source, so a component consumed both directly and via a tag lists the recipe once.
  Essence-type options continue to feed the separate essence contributor channel and add no component used-by entries.

#### Player Salvage Surface

The player's route to salvage.

- Salvage lives **inline in the inspector**; it is never a modal.
- **The acting participation is the selected one, never the primary default.**
  On a card that participates in more than one system the salvage action resolves the acting `(systemId, componentId, targetActorId)` from the **selected** participation (the system selector's current choice) across the view handler, the store, the success-ribbon gate, and the panel — none falls back to the primary.
  Each participation salvages against **its own** contributing documents, so the depleted / "None remaining" / disabled-action basis is the selected participation's **own** owned quantity, not the card's cross-system union (a system-B salvage on a divergent-roles card cannot consume documents system B does not back).
  The panel **names the acting system** when the card spans more than one.
  The progressive stage-order preference is keyed per **`(systemId, componentId)`** (`salvage:<systemId>:<componentId>`): component ids are not globally unique (copy-import preserves them), so a component-id-only key collided across systems the moment the collapse surfaced two participations of one card, and the store's write key must match the engine's capture key exactly or the captured order silently reads empty.
  That matching obligation is salvage's alone, because a crafting order is keyed by the recipe id alone and the client sends it with its next start or continue (`resolution-modes` §Which user's order is read); **when** the key is captured is governed for both surfaces by §Progressive Stage List.
- An **`Info | Salvage`** control appears when the item is salvageable — **including when it is broken**, since brokenness does not gate salvageability.
  When the item is not salvageable, **no tab bar renders at all**: a hidden tab reads as "this isn't salvageable", which is wrong and unfixable by the player.
- The body dispatches on the pair **`(mode, checkUsable)`** against **`system.salvageCraftingCheck`** — salvage's own check block, NOT `system.craftingCheck`, which is the recipe block.
  Both normally exist and are normally authored, so reading the wrong one renders plausibly while showing the player a formula and a DC the engine will never use.
- A check is **usable** iff its mode's roll formula is authored and **non-blank**; that is the only gate the engine applies, and the panel and the engine now derive it from one shared resolver rather than each testing the formula their own way (see `resolution-modes/spec.md` §Check Source).
  "No check" and "pass/fail" are therefore **one `simple` mode at two usability states**, not two modes.
- A routed or progressive salvage with **no authored formula** renders a GM-config state, not its authored tiers or stages: the engine aborts such an attempt with zero mutation, so showing the contract would put it under an action that always fails.
- **Simple multi-group misconfigured state.** A stored-but-not-yet-re-normalized `simple`-mode component with more than one success result group is misconfigured (the engine only ever awards the first group).
  The builder projects it with `misconfigured: true` and a `misconfiguredReason` discriminator (`'simpleMultiGroup' | 'routedNoFormula' | 'progressiveNoFormula'`); the misconfigured body dispatches on that discriminator — not a binary mode dispatch — so the Simple case renders Simple-specific copy ("more than one salvage result set; Simple mode uses a single set — fix it in the component editor"), and the mode banner is suppressed when misconfigured so a green recycle banner never sits above a "this is broken" body.
  The GM-facing inventory renders this cue; the non-GM visibility gate retains the hard-hide for a still-invalid stored config (justified: the config self-heals on the next system normalize, and the GM gets the cue in two surfaces — the manager overview critical and this body).
  Both surfaces show the working salvage panel once the config re-normalizes to a single success group.
- **`dcOverride` shifts the simple DC and routed RELATIVE thresholds only.**
  A relative outcome carries a DC **delta**, so its effective threshold is `baseDc + delta` and an override moves it.
  A **fixed** outcome carries an absolute, non-overlapping `[start, end]` segment of the roll range, matches on `start <= total <= end`, and never reads a DC at all — so a **routed + fixed** salvage renders its authored ranges **verbatim** and shows **no DC**.
  "Verbatim" names the numbers, not the glyphs: the panel renders the range through the same `netRange` formatter the Journal's counting band uses, so a fixed tier whose end is negative separates its bounds with a spaced en dash and the true minus sign (`−2 – −1`), never a raw template interpolation (`-2–-1`), and a single-value segment states its one number (`5`, never `5–5`).
- The action is the item header's one primary while the Salvage tab is open and no result ribbon stands; a note at the foot of the tab states what pressing it costs.
- The action is **one-shot for every mode**: it rolls AND commits in a single gesture.
  The roll prompt IS the roll step; there is no separate confirm, no reroll, and no pre-roll dice box.
  The label names the gesture — with no usable check it is a plain salvage, with one it is a roll.
- The roll summary is **read-only** and renders only **after** resolution.
  It never renders a hardcoded formula: the formula is system-authored, and the prompt has already displayed the resolved one.
- A **cancelled** prompt returns to the pre-roll state with zero mutation and **no notification**.
- A **time-gated** salvage (`success` with null results) shows a **waiting** state carrying the engine's message, **not** a success state.
- **A rolled failure shows its evidence, like a failed craft.**
  A single (non-bulk) salvage whose check actually ran and failed renders a danger-ramp result box carrying the check's Target and Margin evidence rows, withheld for a blind or secret roll by the same shared rule the success summary and the crafting result box obey, plus any items a `perRecord` failure-award policy still produced.
  The engine's own undifferentiated fallback message is replaced by "Nothing is recovered; the failure policy applies." when the failure awarded nothing, and shown not at all when it awarded something — the awarded list speaks for itself, mirroring the crafting result box's own failure-sentence rule; a system-authored custom check message is shown verbatim in either case.
  The inventory reloads after it as after a success, because a failure can consume the component and award a result, and the result box stays pinned to the salvaged row when its last copy was consumed.
  A **pre-roll refusal** (not enough of the component, a missing required tool, a misconfigured salvage) never reached a check and stays **toast-only**, with no result box at all.
- The success ribbon stays **pinned to the salvaged row** until dismissed or another item is selected — **including when its last copy was consumed and the row leaves the listing**.
  Otherwise the selection falls through to another item and the ribbon renders against the wrong component; with single-copy components this is the common case.
- **Result-driven tab routing.** A newly-arrived salvage result actively opens or reopens the Salvage tab in one ordered effect keyed on a NEW result reference — so it survives roll-dialog remounts, a manual Info click is not yanked back, a changed item key resets to Info, and the result branch wins when both fire.
- **Required-tool disclosure before the attempt.** When the component's `salvage.toolIds` resolve to any library Tools, the panel renders a **Required tools** section (after the banner, before the roll summary) listing each tool's display name and image with an **available / unavailable** `Chip` treatment on the chip's DEFAULT density (`tone="positive"` / `tone="danger"`, an icon plus a localized label — two signals, never colour alone) mirroring the crafting recipe detail's tools group.
  The tool availability is computed builder-side against the **target salvage actor** (`salvage.targetActorId`, the first owned source) — the same single actor the engine validates and the store salvages — **not** the party aggregate the crafting recipe surface uses, so a tool held only by a non-target party member reads unavailable exactly as the engine will enforce it.
  Disclosure is independent of resolution mode **and** of the misconfigured state: a prerequisite is worth disclosing in every state.
  A present-but-broken tool reads unavailable; the panel renders availability only, with no distinct repair cue.
- **Tool-blocked action.** The pre-roll action is **disabled when any required tool is unavailable**, so the one-shot roll is never spent on an attempt the engine will reject for a missing tool.
  In that state the note explaining why the action is off sits directly beneath the tab strip, nearest the header action, which references it by `aria-describedby`, and it replaces the one-shot cost note the footer otherwise carries.
  The engine's `_validateTools` remains the server-side authority — this disable is a UX affordance mirroring crafting's `canCraft`.
- **Depleted-stack honesty.** After the last copy is consumed the store reconciles the held row to `totalQuantity` 0, the header reads "None remaining", the ribbon's "Salvage again" is replaced by a nothing-left note, and the pre-roll action disables on depletion or an unavailable required tool (`disabled = busy || misconfigured || waiting || depleted || !toolsAvailable`).
  The "Salvage again" inline reset is the dismissal gesture the "until dismissed" rule alludes to.
- **Rolled-total summary.** The read-only post-roll summary appends the rolled total in mono ("with a roll of N"), omitted when `rollValue` is null for a no-check salvage.
- **A salvage under a target or against a character value.** Only a summed roll-over check against a fixed DC shows a DC (`salvageDisplayDc`).
  A simple or relative-routed salvage whose check rolls under a target or reads a character value states `Target {T} · stay at or under` (or `· stay under`, `· meet or beat`, `· beat`) for the salvaging character, with the check card's source fact, the component's `adjustmentOverride` standing as its tier and the library modifiers and held Tool bonus the prompt adds included; a target that cannot resolve shows the unresolved sentence instead.
  The simple banner then reads `Roll to break this down. The total must {stay at or under|stay under|meet or beat|beat} the target to recover the materials below.`
  A fixed-range or progressive salvage states no target.
  Its post-roll summary states the chat card's `Target`, `Pre-rolled` and `Margin` rows (or `Needed` and `Margin` for a fixed DC read roll-high), withheld only for a blind or secret roll, and keeps the space before `with a roll of`.
- **A counting salvage.** Its simple body reads `Salvage check · {n} successes needed · d{die}s, success on {sym} {threshold}` for the salvaging character in place of a DC, and its banner says the count must reach the successes needed.
  Its relative-routed body states each tier's band in net successes from those successes needed, through the Journal's own band presenter and the bare mono band of the shared `OutcomeLadder` the body composes, in `--fab-text-secondary` and `--fab-danger-text` for a failing tier, with the Journal's `Botch` row while cancelling is on (see `ui-journal-app` _Journal App_), in place of a `Reached at` threshold; a band whose ends include a negative net separates them with a spaced en dash (`−2 – −1`).
  A successful roll whose net falls below the Botch row's floor marks that row "Your roll" in place of the least demanding tier it routed to; a failed salvage marks the tier it reached the same way, and the Botch row when its net falls below that floor.
  Every routed tier's figure, a fixed range, a count band or a `Reached at` threshold, renders as that ladder's bare band, and each recovered result as its yield chip.
  Its post-roll summary states the die tiles and count rows the crafting result box states, withheld only for a blind or secret roll (the result box rule, which also shows a private or self roll to its roller), and a pool reduced to zero shows no tile and no roll total.
- **A failed salvage states its roll.** A failed salvage's reply carries the rolled value in its run record (`salvageRun.checkResult.value`), and the failure box states it on its own line, "You rolled {N}" (with the net successes unit for a counting check), beside the evidence rows; a pool reduced to zero or a no-check salvage states none.
- **Post-roll reconciliation.** The routed body marks the matched tier, success or failure, with the ladder's "Your roll" pill (`reachedId`) from `salvageRun.checkResult.data.outcomeId`, and the store threads `awardedComponentIds` from `salvageRun.createdResults` for per-stage recovered state; both are null/empty on a runless (no-check) salvage.
- **Complication disclosure.**
  The panel's progressive body renders the per-stage complication strip defined in §Progressive Stage List, in its forecast tense before a roll and with the fired marks after one.
  The projection it reads is attached per stage to `salvage.stages[]` and filtered against salvage's OWN progressive check block, so the ids the forecast filters on are the ids the firing will match against.
  The fired marks arrive on the store's own `salvageResult`, scoped to the acting `(systemId, componentId)`: that result outlives a selection change, and an unscoped read would badge a DIFFERENT component's stages the moment the salvaged row was released while the result stood.
  The projection is published only for a progressive salvage, because every other mode resolves without an ordered stage list and so can fire nothing.
  The audience rules in the rest of this bullet are normative for every projection a player surface may read and for the strip that renders it.
  A `gmOnly` complication appears in NO player surface, in no engine return this panel reads and in no salvage run record, **including when a GM is the acting user** — the projection is keyed on the AUDIENCE, never on the acting user's role (`data-models/spec.md` § Component requirement 23).
  A complication whose condition roll did not pass, on a stage that fell short, renders as NOT fired; a runless progressive salvage renders every strip in the not-fired treatment.
  Each occurrence is marked on its own: a component staged twice whose complication fired on both entries renders BOTH strips fired, and one that fired on neither renders neither, because the resolution produces one fired record per firing and the marks follow the records one for one.
  A component whose only complication is `gmOnly` therefore renders in both GM read-only complication lists and in neither player surface.
- **Bulk selection unit.**
  The bulk gesture's unit is the **acting participation**, one unit per row, with no per-row quantity control; a run may span crafting systems and source actors (see §Bulk Salvage Execution).
  Brokenness does **not** block a row from a bulk queue — brokenness is about usability, not salvageability (see §Inventory Tab), and the prototype's "repair before salvaging" would block something Fabricate permits while naming a remedy Fabricate has no action for.
  A broken but salvageable row therefore stays in the **queue**, carrying its own danger treatment beside its **certainty** chip (Guaranteed / Possible).
  Certainty, not resolution mode: `simple` / `routed` / `progressive` is authoring vocabulary a player surface never uses, and the queue row already derives certainty from the row's own yield preview.
  The blocked-reason set and its first-match precedence are `essence`, `recipeItem`, `salvageDisabled`, the three `misconfiguredReason` values (`simpleMultiGroup` / `routedNoFormula` / `progressiveNoFormula`), `toolsUnavailable`, `depleted`.
  These are the already-normative ids rather than a second vocabulary, and a `toolsUnavailable` row names the missing tools.
- **Bulk complication forecast.**
  The bulk panel renders a pre-run **"What could go wrong"** block above the queue, titled by a count of what could fire and drawn from the player **forecast** projection.
  It is drawn in the panel's PRE-COMMIT state only: the forecast is what a player weighs before spending the one gesture that rolls the whole batch, so it is read before the commit control rather than found under it.
  The block reads that projection **off the queued entry the inventory store publishes** — the same `attachStageComplications` output the single-item panel's stage rows carry, flattened per entry into ordered rows — and re-derives no part of it.
  The rule that decides what a player may be shown has one owner, and a panel computing any of it a second time is how a `gmOnly` consequence eventually reaches a player; reading the same projection as the stage bands is also what keeps the two screens from disagreeing.
  `BulkSalvageService.forecast(targets)` is a second, service-side projection of the same rule, published for a caller with no store to read; it is **not** what this block reads.
  Being a second projection of the SAME rule is binding: it is one entry per stage occurrence too, with no dedupe of its own, and its `count` counts the same things this block's count counts.
  Only RUNNABLE rows carry a forecast — a blocked row never enters the run, so it can promise neither a yield nor a complication — which is what makes the block inherit the selection cap and every blocked reason by construction rather than through a second filter.
  A stage no budget can reach contributes nothing, on the yield preview's own rule: a null threshold marks a stage the award loop skips at every budget, and a forecast that listed it would promise a consequence the run cannot deliver.
  Within a group there is one row per STAGE OCCURRENCE that carries the complication, not one per distinct complication: a component staged twice is two rows at two positions, because a complication is both evaluated AND fired per result entry.
  Each of those two rows is a consequence the run can actually deliver, independently of the other, so the rows are the forecast's real unit rather than a repetition of one warning.
  The headline count is a count of the rows the block actually DRAWS, deliberately rather than a de-duplicated tally.
  That count therefore equals the number of firings this queued entry could produce — it is the same unit the firing rule uses (`resolution-modes/spec.md` § Once per result entry, never once per component), not an approximation of it — and a number in a section eyebrow that disagreed with the rows beneath it would be worse than no number at all.
  It is a **group card** rather than a flat bulk row because each complication's text is multi-line prose and a bulk row's note does not wrap.
  It is **hidden once the run commits**, because the fired record is then reported on the aggregate chat card instead (§ Bulk Salvage Execution) and a stale forecast beside a committed outcome reads as a second, contradicting report.
  The forecast excludes a complication that provably cannot fire, on the same rule § Progressive Stage List states, so the count is not a lie; and it never shows a `gmOnly` complication, on the same audience rule every other player surface obeys.
  There is **one group card per QUEUED ENTRY** — the component being salvaged — and not one per complication-bearing result component: the queue is what the player selected and what the run acts on, so a block grouped any other way could not be read against the queue directly above it.
  The rows inside a group are that entry's stages' player-visible complications, in the **player's stored order**, and each row's position badge is its position in that ORDER rather than its index among the rows — a stage that authors no complication leaves a gap, which is what makes the number readable against the ordered list on the single-item panel.
  Each row states its position, the result it hangs off and that result's DC in **one localized string** in the row's own metadata slot, never as a separate ordinal tile beside the severity tile: an ordinal tile plus a severity tile plus a wrapping name is three leading boxes in the 300px column the stacked stage layout exists to protect.
  **Every** group card states whose order its positions are numbered against, in **three** states, and it is a per-card statement rather than a heading over the block: a bulk selection can hold one row whose order the GM pinned beside another the player has rearranged, and one heading cannot be true for both.
  The states are the **player's own** (the rendered order came from their stored preference and differs from the authored one), **arrangeable** (the GM's authored order, which this player may replace), and the **GM's** (the authored order, pinned by `allowPlayerResultReorder: false`).
  The player's state MUST say the order is **remembered** — it persists and is re-read on every later salvage of that component, and that persistence is the whole reason arranging it is worth a gesture.
  The arrangeable state MUST name the GM as the order's author AND name the affordance that replaces it: naming only the GM would assert a fixity this player does not have, and naming only the player would be a false claim about their own arrangement.
  The GM's state states authorship and nothing more — it is neither an error nor a refusal being announced.
  All three MUST come from the projection rather than be inferred in the panel from the reorder permission and the player-order flag together, which would be the block re-deriving the projection it exists to render.
  A row with no ordered stage list at all (a `simple` or `routed` row) has **no** provenance — no order exists for anyone to own — and publishes no forecast either, so no card renders that case.
  The block renders the **same shared complication row** as the per-stage strip, in the same player variant: they are one meaning on two screens, and the shared scaffold exists so the second one costs props rather than a component.
  It renders **no excluded-results note**, on the § Progressive Salvage Deltas rule that no player progressive surface builds any part of the exclusion vocabulary.
- **Bulk yield preview.**
  The preview is a **best case of one unit per row**, computed from each entry's **own** salvage projection and never from the inspected card's stage order, which is scoped to one participation.
  A no-check `simple` row's results are **guaranteed**; a checked `simple` row's same results are **possible**.
  A `routed` row's quantity is the maximum over **success** outcomes only.
  A routed **failure** outcome awards nothing at all: `salvage()` returns at its rolled-failure branch — consuming per the failure policy and posting the failure card — _before_ result groups are resolved, and result-group resolution is that branch's only call site.
  The per-outcome result list the panel reads is a **display projection, not an award**, so a `success: false` tier contributes 0 and so does a success tier with no `outcomeRouting` entry.
  The guaranteed floor is therefore **0** whenever any authored tier is a failure tier — routed salvage clamps a below-lowest total to the lowest tier, making a failing lowest tier reachable — and **0 in general for `routed + fixed`**, where a total outside every authored range matches nothing.
  "Always something, more on a success" is authored as **two success tiers**, which this rule handles.
  A `progressive` row contributes one per stage, always **possible** and never guaranteed, omitting entirely any stage whose threshold is unreachable at every budget; a component all of whose stages are unreachable is still salvageable and simply contributes no preview rows.
  Aggregate quantities and guaranteed floors are summed **independently per component name**, because two rows can yield the same component at different certainties and the "up to" affix is only correct under independent sums.

### Run Guardrails

Before start/resume and before each step action, UI must invoke guard checks defined in `recipe-visibility/spec.md`.
