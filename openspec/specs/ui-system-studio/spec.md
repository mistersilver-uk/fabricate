# UI System Studio

## Purpose

Define the GM Manager's system-scope studio screens, where a GM authors a crafting system's settings, checks, items, essences, tools, recipes, books, access, knowledge, environments and gathering events, and reviews its overview and validation.
Sibling UI surfaces and the cross-cutting UI rules are indexed by the Surface Map in `ui-integration/spec.md`.

## Systems Tab

Display list + detail editor for crafting systems.

### Base Fields

- Name
- Description
- Picture
- Recipe resolution mode (`simple`, `routedByIngredients`, `routedByCheck`, `progressive`, `alchemy`, `iterative`)
- Salvage resolution mode

Recipe resolution mode and salvage resolution mode remain system fields, but their editor cards moved to the Crafting group's Settings page (`crafting-settings`).
The Settings, Access and Books & Scrolls pages draw none of the systems browser's header actions (Import, Export, Create); those belong to the systems browser alone.
They are no longer edited on the System Overview page.
Changing recipe resolution mode is destructive: Crafting Settings stages it and writes it only on Save, per `destructive-changes-and-migrations/spec.md`.

### Recipe Resolution Mode Card

Crafting Settings' "Recipe resolution mode" card offers the six modes as a `RadioCardGroup`, in the order simple, routed by ingredients, routed by check, progressive, alchemy, iterative.
The saved mode carries a Current badge.
Pressing another mode stages it with a Selected badge and shows, as its own card directly after the Recipe resolution mode card, a warning built from the migration dry run that states what the switch keeps, marks, drops and deletes; nothing is written until Save.
Keep, or pressing the saved mode, discards the selection.
Leaving the route with one asks to save, discard or stay, and a toggle on the page keeps it.
While the system has crafting runs in progress, each card the run refusal applies to states "Blocked until the N workpieces in progress are finished or cancelled." ("crafting runs" into `iterative`), the warning repeats it, and Save is disabled.
A Save into `iterative` opens Counters.
In an `iterative` system the page lede reads "How crafting resolves in {system}, who can see recipes, how salvage works, and which features it uses."

### Crafting Settings Cards

Each Crafting Settings section — Recipe resolution mode, Recipe visibility, Salvage resolution mode, the Crafting check in a saved `iterative` system, and Features — is one shared card (`InspectorCard`): its title is the card's level-3 heading, its glyph the leading slot, its intro the card's note, and its trailing action (Open Checks) the card's trailing slot.
The cards stand in one column in that order on the main pane, with the warning card, while a mode is staged, between the first two, separated by the column's gap rather than dividers.
The resolution-mode switch warning is its own card directly after the Recipe resolution mode card, never inside it, because a card never contains a card.
The Check card's strip frame belongs to the routed-check strip, not to the card.

#### Scenario: A staged mode change draws its warning as a sibling card

- **WHEN** Crafting Settings draws a staged mode change
- **THEN** the warning card is the resolution card's next sibling and no card contains a card

### Crafting Settings Check Summary

In an `iterative` system, Crafting Settings renders a read-only Crafting check card after the Salvage resolution mode card.
It carries an Open Checks button that routes to Checks, the intro "One check for the whole system.
Each action either rolls it or doesn’t.", and the routed check's facts in the strip the Crafting Action editor's Check card draws; with no usable roll it reads "Not set up."
The strip draws no note, and its group stays named by the "Crafting check" section heading.
It edits nothing, and a staged mode does not draw it, because it reads the saved mode.

### Crafting Settings Features

Crafting Settings ends with a Features card holding three toggle cards, Multi-step recipes, Salvage and Property macros, each shown while the system carries the feature key; a system carrying none draws no Features card.
Each writes its field through the admin store's `toggleFeature`, the action System Overview's Optional features tiles call, so both controls of one field share one confirmation and one refusal path, and one label except that, in a system whose saved mode is `iterative`, the Crafting Settings switch is named "Result macros" while System Overview keeps "Property macros".
The page has no Effect on this system panel.
While Multi-step is off, its sub-line counts the recipes the disable affects: those with two or more steps, which run as one combined step, or in an `iterative` system every recipe with explicit steps, a one-step recipe included, which can't be started.
In an iterative system the Property macros toggle's sub-line names the Result macros section it reveals, where each item a step makes can run a script macro, and ends ', using the step’s final counter values'.

### Salvage Resolution Mode Card

The Salvage resolution mode card renders after the Recipe Visibility card (which itself sits below the recipe resolution-mode card) on the Crafting group's Settings page, in every state.
While `features.salvage` is not `true`, its option group is disabled and the card states "Salvage is off for this system.
Turn it on in Features to choose a mode."
The card's caution (that components incompatible with a new mode lose salvage) is drawn only while salvage is on, since no mode can be chosen while it is off.
The card offers `simple` (the default), `progressive`, and `routed` (display name "Routed by check").
Salvage has exactly one ingredient, so ingredient-set routing is meaningless and `alchemy` does not apply: neither is offered.
`simple` returns one result group with an optional pass/fail salvage check.

The card SHALL render with the system's persisted `salvageResolutionMode` selected, defaulting to `simple` when the value is `simple` or absent.
Persistence happens only on an explicit GM selection through `setSalvageResolutionMode`.

Changing salvage resolution mode is non-destructive for recipes and runs (it deletes none), but switching into `simple` mode drops surplus result groups on incompatible components via the normalizer's success-first retain-one clamp (see `data-models/spec.md` Component Requirement 5) and reversibly disables salvage on components that still cannot satisfy the new mode.
A switch into `simple` that drops a component's surplus success groups SHALL emit a `ui.notifications.warn` naming the affected component(s).
The confirmation/warn copy is salvage-accurate — it discloses the group deletion and is not the recipe-deletion warning.
The change SHALL be written at once, with no confirmation, when no component of the system has salvage enabled or holds a salvage result group, since there is nothing to disable or drop.

In `simple` salvage mode the component salvage editor is capped at one success result group: the Add result set affordance is removed and a required visible hint ("Simple mode uses a single result set") is shown, matching the recipe editor's `data-recipe-result-simple` single-group treatment.
The cap counts success groups (`role !== 'failure'`) and does not filter, blank, or destroy a legacy reserved failure group's stored data.
Routed keeps its multi-group list and Add result set; progressive is unchanged.

### Feature Toggles

- Gathering: persists `features.gathering` and makes the selected system's gated `Environments` tab reachable when enabled.
- Salvage (`features.salvage`): GM toggle, default on — an absent key defaults true, a present key must be exactly true; gates the salvage subsystem: the `checks-salvage` route, whether the resolution-mode card can be operated, the component editor, validation, runtime and the player salvage panel.
- Chat output (`features.chatOutput`): GM toggle, default on; hint "Posts a summary chat card after crafting and gathering attempts." — gates the crafting, salvage, and gathering result chat cards.

### Feature Controls

- The Tags & Categories screen renders the three independent vocabularies — recipe categories, component categories, and component tags — simultaneously, never as tabs.
  A tree manager for recipe categories, then one for component categories, sits above the tag panel, which the shared vocabulary shell draws full width.
  Each tree manager is one card holding a searchable tree of the vocabulary's categories beside an inspector for the selected category.
  `General` is the first row, locked: it cannot be renamed, moved, deleted, switched off or given children, and its inspector explains why.
  A row's box switches the category on or off; a category whose parent is off reads "Off with X" in its row and "Not offered while X is off" in the inspector, and is never called hidden.
  A row's count is the records filed directly under it by their resolved category, and the inspector also states the records filed under its children.
  A search lists matching categories flat, each naming its parent, with no drag grip, and a search with no match offers to clear it.
  Rows reorder and nest one level deep by drag or keyboard; the inspector's parent picker offers `No parent` and every other top-level category, and a category with children can only stay top level.
  Renaming checks the name as the GM types, commits on Enter or blur once, keeps a refused name in the field with its reason, and restores the name on Escape.
  Each category's icon is editable from the inspector.
  `New` and `New child of X` open a form in the inspector; an added category is selected with its name field focused.
  Deleting is a two-step danger row; when records would move it asks for an assignable destination, `General` by default, and names the children that move to the top level.
  A finished write is announced in the manager's status line, and every refusal has its own localized reason.
  A rename or delete carries into both libraries' category filter and collapsed groups, staged bulk drafts and the tree's own selection.
  The tag panel keeps its whole existing contract: its search and shown-count chip, its live-validated add form with the lowercase preview, `#`-prefixed rows, `N references` / `Unused` badges, the inline delete-confirm strip and the sort key and direction riding its lifted browser state.
  A panel's `kind` — `componentTags` on both routes, and `recipeCategories` or `componentCategories` on the world route — is the SCREEN's vocabulary id for one panel.
  It is neither the system's persisted field name (`categories`, `componentCategories`, `itemTags`) nor a row's own `kind` (`category`, `component-category`, `tag`), which is the same screen-name-versus-domain-noun ruling `ui-world-scope/spec.md` `## GM World Scoped Entity Routes` requirement 5 makes.
- Category order is the system's tree order, each top-level category followed by its children, components pinning `general` last and recipes keeping it in its alphabetical place among unplaced categories.
  Each browser shares one comparator between its groups and its category sort, and a child's group header reads `Parent › Child`.
- A category filter on a parent includes its children, in rows and in its count.
- Recipe bulk edit and import mapping offer, and match by name, only assignable categories.
- The screen states no total across the three vocabularies: its inspector rail is retired, and the left rail's own `Tags & Categories` badge sums each tree manager's category count, `General` included, and the tag count, as `ui-world-scope/spec.md` `## GM World Vocabulary Route` requirement 5 says it does.
  A tag's reference count includes the recipe tag-placeholder ingredients that name it, not only the components carrying it.
  **Known defect, recorded rather than implied correct:** every reference count on this screen is taken over the recipe and component cohorts as the two library searches currently filter them, not over the system's roster.
  A recipe or component that an active library search excludes therefore contributes nothing, so a vocabulary entry can read `Unused` while the system still references it — and an `Unused` tag row deletes in **one click**, because the confirm strip's copy reassigns references and is skipped for a zero-reference row.
  The intended contract is that `Unused` means unused _in this system_; the existing cohort is kept deliberately rather than changing a rendered number under a performance heading.
  Leaving the recipe or component library clears that library's search term (see **GM Recipe Library**), so a search can no longer be carried into this screen and left applied there.
  The clear republishes both cohorts this screen counts before the destination route renders, so the wrong counts are not shown even for one frame.
  The cohort choice itself is unchanged and remains an open defect: a consumer reading this projection from outside the manager's route scope would still be counting the filtered cohort.
  **Known defect, recorded rather than implied correct:** two entries of one system vocabulary that differ only in case collapse to a single row, because the row builders de-duplicate on the normalized key the row id is derived from.
  That row carries a `title` naming every spelling it stands for, and the disclosure is pointer-only: it reaches neither the keyboard nor a screen reader, which is why it is a last resort rather than the repair.
  Deleting the row removes every spelling that collapses to its key and reassigns their records by the same cascade, so no orphaned spelling returns as an `Unused` row on the next render.
  The storage rule itself stays case-preserving, and reconciling it is a separate change.
- Item tag list editor
- Essences toggle (`features.essences`)
- Property macros toggle (`features.propertyMacros`), also on Crafting Settings › Features
- Effect transfer toggle (`features.effectTransfer`)
- Time requirements toggle (`requirements.time.enabled`): GM toggle, default on — an absent key defaults true, a present key must be exactly `false` to disable.
  It renders as a tile in the System Settings Optional features section (beside the currency toggle) and gates the recipe Duration surfaces (the single-step Duration card and the per-step duration editor) and the application of recipe/step durations at craft time.
- Currency requirements toggle (`requirements.currency.enabled`) — the system's ONLY currency control; the unit profile is world scope and is authored under World > Currency
- Multi-step recipes toggle (`features.multiStepRecipes`), also on Crafting Settings › Features.
  In `alchemy` it reads Locked off on both surfaces and cannot be turned on: the switch stays focusable, announces itself unavailable and refuses the press, and its description states why.
- Gathering toggle (`features.gathering`)
- Salvage toggle (`features.salvage`, default on), also on Crafting Settings › Features
- Chat output toggle (`features.chatOutput`, default on)

### GM Checks Studio

`Checks` is an EXPANDABLE left-rail group whose children are Crafting / Salvage / Gathering / Validation; salvage and gathering appear only under their feature flags.
Each activity child carries an issue-count badge derived from `evaluateCheckReadiness`; the parent badge sums the three ACTIVITY children only, and Validation's badge is that same total restated and is never added to it.
The rail's badge column carries THREE distinguishable things and they must not be confusable: a record-count numeral (`Gathering 69`), an issue badge in a distinct pill treatment with an accessible name naming the unit ("1 issue"), and a per-activity DIRTY marker distinguished from the issue badge by shape and accessible name, not by colour alone.
The shipped Essences rail item and the `.manager-rail-toggle` collapse control both survive; a collapsed rail renders the group's parent icon with its issue badge and expands on activation.
`checks` is retained as a redirect to the first available child so existing deep links and every View Lab `expectView` assertion have a defined answer.
`CHECKS_VIEWS` values ARE the `data-manager-view` strings the root renders, not nav-item ids.

Each activity route renders FIVE sections — The roll / Outcomes / Triggers / Modifiers / On failure — each with a count badge and a warning dot fed from the same readiness evaluation that feeds the rail badge and the Validation route, so the three can never disagree.
The warning dot carries a text accessible name, and a section carrying both a count and an issue renders both; a count of zero renders unbadged, because five sections each wearing a `0` is chrome rather than information.
The dot is EXPLAINED IN THE PANEL: the open section opens, first in the pane and above its heading, with the shared amber `Notice` for each of its own issues, carrying the issue's short title over the same sentence the Validation route renders as that row's detail, both from one exported copy map.
Every readiness issue has a title, and the title map is proven exhaustive against `CHECK_READINESS_ISSUE_IDS` in both directions.
A gathering check whose formula Foundry cannot read raises the critical readiness issue `formulaUnreadable` on The roll, because no attempt can start; Crafting and Salvage do not raise it.
A section's notices sort blocking issues first, then warnings, as the Validation route orders its rows; with every notice amber, the order is the pane's only priority cue.
A notice's Review action focuses the control the issue names, and otherwise focuses the section, as a Validation row's View does.
No readiness issue renders as a `Callout`; the mode description on The roll stays a `Callout`, because it documents the mode rather than reporting this check's state.
That mode callout (`CheckModeCallout`) sits in the section's heading block, after the pane heading and below the section's notices.
On Checks › Gathering it sits on every one of the five sections, because the gathering mode decides what each section means; on crafting and salvage it sits on The roll alone.
Its "Resolution mode" button is named "Open Gathering settings, Resolution mode", which states where it goes.
In an `iterative` system Checks › Crafting renders the routed check over `craftingCheck.routed` with the routed check editor, chosen by the one `usesRoutedCheck` helper that `routedByCheck` shares; "Iterative Checks › Crafting" states what differs.
The check is required whenever a Crafting Action rolls it, and a missing roll is reported on the action as `iterativeActionCheckUnavailable` and on a recipe that allows it as `iterativeCheckUnavailable`.
On an `iterative` system's Checks › Crafting, the Crafting check editor offers a Name field that writes `routed.name`, the Check Name, on The roll above Formula, because only iterative action copy reads it; other crafting modes draw no Name field and keep a stored name; the input is named "Check name", its hint says it is optional, up to 60 characters, and should end with a noun, and the salvage and gathering editors draw no Name field.
A dot whose only explanation is on another route is a signal with no legend, and two surfaces describing one issue from two copies of the sentence is how they come to describe it differently.
When ranking leaves an entry out — `highest` over two or more eligible entries, or `playerPicks` whose pick cap is below the number of eligible entries — Modifiers readiness emits one non-blocking `warning`-severity issue, `modifierAverageUnavailable`, naming every eligible transformed-quantity entry with sound bounds and a resolving expression, whose average cannot be compared; the entry remains selectable and rollable, and the warning never becomes `modifierExpressionInvalid`.
The section strip is a real ARIA tablist driven by Arrow, Home and End, and only the SELECTED tab carries `aria-controls`, because only the selected section's panel is in the document.
It renders through the ONE editor tab strip primitive, which draws both of its marks and offers that selected-tab-only mode; this route owns the section-to-tab mapping, its `checks-section-*` and `data-checks-*` hooks and the issue count's localized unit, and nothing about how a mark looks.
Outcomes renders in EVERY mode and hosts that mode's own outcome model: the two-outcome pass/fail statement on `simple`, the `awardMode` selector on `progressive`, the band strip plus the tier rows on `routed`.
Its count badge is emitted only where there is a tier list to count, so `simple` and `progressive` render it unbadged.
Modifiers renders in every mode too, INCLUDING those that roll nothing: gathering `d100` draws its callout, and alchemy `none` draws the modifier card, which reports that a selection reaches no roll.
Gathering `simple` draws the modifier card while its check is on; with the check off its route shows only The roll, so no Modifiers section is drawn to report it.
Any section that cannot apply renders the shared `EmptyState` naming the mode rather than blanking the route.

Checks › Gathering keeps all five sections in every gathering mode while its check is on, and every section has a body:

| Section | Simple (check on) | d100 | Routed | Progressive |
| --- | --- | --- | --- | --- |
| The roll | formula, comparison, difficulty | failure rule, Modifier mode | formula, difficulty, comparison | formula, comparison |
| Outcomes | the two-outcome statement | odds by task | check type, outcome tiers | award mode, worked example |
| Triggers | gathering trigger list | gathering trigger list | gathering trigger list | gathering trigger list |
| Modifiers | modifier card | callout | modifier card | modifier card |
| On failure | results-on-failure strip | callout, results-on-failure strip | failure policy card | failure policy card, inert note |

While a mode's check is off, its route keeps The roll alone, whose body is the off pane under the mode callout.

Progressive has no difficulty card and no difficulty tiers, because a Progressive attempt has no DC.
Simple's and Routed's Difficulty card opens with a `RadioCardGroup` over `dcScope`: From the task’s difficulty, the default, and One DC for every attempt, which says task difficulty is ignored.
Gathering's card draws no "How the number is set" group in either scope, because the gathering engine reads no `dcMode` or `macroUuid`; a stored value of either stays untouched, and Crafting and Salvage keep the group.
Its fixed number is labelled `Default DC` under the task's difficulty and `System DC` under one DC for every attempt; Crafting and Salvage keep `Base DC`.
Under the task's difficulty, Simple and a relative Routed check draw the shared tier list below the card, titled `Task difficulty tiers`, whose lead says a task picks one of these or writes its own DC, adjustment or successes needed instead.
Under one DC for every attempt the list is not drawn and its tiers stay stored.
A Routed check of fixed type draws no Difficulty card, and a `Callout` under its roll says the fixed bands on Outcomes own the numbers and no task's own difficulty decides the outcome.
Progressive's Outcomes draws an Award mode `InspectorCard` whose `RadioCardGroup` holds three stacked cards, in this order: Award every step met, Award the highest step only, and Allow a partial award.
One `Caption` under the cards says how the chosen card covers a step: by the comparison The roll sets for the first two, and when the value reaches into it for Partial.
Below the cards a worked example spends one value down four steps by the chosen card, each step a `ListRow` with the lowest value that reaches it and a state `Chip`: Granted, Skipped, Partial or Not reached.
A Skipped step was covered by the value but not granted.
The card's last line says the ordered list itself lives on each task, and that this card only decides how the rolled value is spent down it.
Progressive's The roll draws a Comparison `InspectorCard` after the formula, a `SegmentedControl` of Meets or beats (`equal`) and Must beat (`exceed`).
Under a partial award both choices are unavailable, and a `Caption` beneath them, tied to the group with `aria-describedby`, says why and where to change the award.
Both stage under the route's Save with the rest of the Progressive check.
Under highest step only, the rail's outcome preview and its chance per outcome count the one step granted, not every step the value covers.
d100's The roll leads with the shared `Callout` saying there is no formula and no DC, then two `InspectorCard`s:

- Failure rule: a `RadioCardGroup` of None, Natural 1 and Below a number, in that order, in its stacked layout.
  Below a number alone draws a `Stepper` from 2 to 99, which holds a typed value outside that range at its nearest end.
  The card's caption says how many of the 100 faces fail the attempt outright, in none, singular and plural forms.
- Modifier mode: the same `rules.dropModifierMode` the Rules tab sets, as a `RadioCardGroup` whose cards each say what a +10 modifier does under them.
  Its note says that Gathering settings › Rules sets the same Modifier mode.

Both stage under the route's Save: the rule saves with the gathering check, and Modifier mode saves through the system's gathering rules.
A clean Modifier mode follows a change saved on the Rules tab; a staged one is kept until it is saved or discarded.
d100's Outcomes draws each enabled task's odds as a `DataTable` whose columns are Task, Expected haul, No drop, Drops, Rarest and Its chance.
The odds are read at the chances authored on each task's drop rules, under the staged failure rule and the system's reward rule (the Rewards setting), by settling each of the 100 faces of the attempt's one d100 as an attempt does, the task's own flat `gatheringModifier` included and the failure rule read on the raw face; the table's hint says that conditions and character modifiers are not included, that Drops is the average for one attempt, and that No drop counts a failed attempt whatever its Failure set awards.
No drop is the share of faces on which no drop rule is awarded, a failed attempt's included whatever its Failure set awards, Drops the drop rules an attempt awards on average, Rarest the task's least likely drop rule, the first authored on a tie, and Its chance the share of faces on which that rule drops, so a 100% rule under Natural 1 reads 99%.
With no `gatheringModifier` on the task that share is the rule's listed chance; a task's own `gatheringModifier` is counted in all four figures as an attempt counts it, moving the roll and never the listed chance, and the page does not mention it because the manager has no control for it.
A task with no enabled drop rule draws a dash in Rarest and Its chance, with the hidden text "No drop rules" once in the row.
Expected haul is a bar of the task's Drops against the best task's, hidden from assistive technology, beside hidden text stating both figures; it is not DataTable's progress cell, which would print its own label and percentage.
Drops and Expected haul count drop rules, never items, so a rule with a dice amount counts once, as a fixed one does, and no expected value of a roll is computed.
Rows sort by Nothing, highest first, then by the smallest haul; every figure is text in a real table row.
Eight rows show per page, the pager states its range, and after a turn of page a polite live region states the range shown, cleared once one page holds the list; a list that shrinks shows its last page.
Below 640px of table Rarest and Its chance are hidden, and below 480px Expected haul.
With no enabled task the table draws its empty state, whose button opens the gathering tasks.
Below the table a chance spread `InspectorCard` draws a `BandedBar` of the tasks' enabled drop rules in the drop-rate ramp's six bands above 0%, each rule read at the chance set on it, before the failure rule; each band names its range and its count of rules, and its share of them as its percentage.
A drop rule set to 0% is not counted.

d100's Modifiers and On failure are each the shared `Callout`, with one `Button` that opens The roll:

- Modifiers: A d100 attempt rolls no formula, so check modifiers do not apply to it.
  A drop rule's character modifier, set on its task, shifts that rule's chance, in the units Modifier mode sets.
  With any check modifiers selected it adds that those {count} are kept and apply again in Routed by check or Progressive, in singular and plural forms, with no warning tone and no Clear action; the button opens The roll, where Modifier mode is set.
- On failure: a d100 attempt fails when its roll lands on a face that the failure rule or a trigger fails, or when an event is set to fail it, and its events still roll; the button opens The roll.
  Below it, the strip Simple draws states the results-on-failure switch as stored, a failed attempt awarding the task's Failure set or producing nothing, with the button that opens Gathering settings › Rules.

A d100 section draws no modifier catalogue, because check modifiers do not reach its roll, and no failure policy card: as in Simple, its failure result is the one results-on-failure switch on Gathering settings › Rules; its section leads, which describe a formula, are not drawn.
A check-modifier selection kept under gathering `d100` is harmless, so it raises no inert notice, readiness issue, nav badge, or section count or dot; saving from a d100 system keeps the stored selection, and Routed by check or Progressive shows it again.
The gathering modifier card names its subject in one line, against a drop rule's character modifiers, and names the modes "Routed by check" and "Progressive".

A check that is switched off — the route has a LIVE Active toggle and it is not on — collapses the strip to a single section and renders the shared `EmptyState` with a "Turn this check on" action; its right rail keeps the documentation/quickstart pair, the activation card and an `OFF` digest.
Every activity's off state renders through one off pane (`ChecksOffPane`), which takes the title, the hint and an optional blocking `Notice` drawn above the empty state, never inside it.
"Switched off" is not `optional && !enabled`: `optional` does not mean the same thing per activity (on gathering it is `mode === 'd100'`, the one mode with no toggle at all), so the predicate is stated per activity and gathering `d100` is INERT rather than off.
Alchemy `checkMode: "none"` is the opposite case and is OFF, not inert: it is what the Active switch writes when the GM turns an alchemy check off, so it takes this same collapsed panel and its "Turn this check on" action.

The right rail is an INDEPENDENTLY SCROLLABLE container in the SIDE-COLUMN STATE ONLY, never a pinned column that clips.
On an activity route it carries, in order: the documentation/quickstart pair, the activation control, a "Preview as" panel, an outcome-preview simulator, a per-outcome odds histogram, and a "This check" digest whose status chip reads `OK` / `OFF` / a count pill.
The activation control is the design system's declared exception to the read-only rail, and the preview controls write nothing an engine reads.
Where the resolution mode denies the GM the choice, the activation control renders a LOCKED READING of the switch — the same track and knob, a padlock and the hint — not the hint alone: removing the control removed the state with it, and "this mode requires the check" does not say which way the switch is set.
The locked reading is ON for every mode that hides the switch and rolls its check.
A gathering `simple` system's check is optional: its switch is live and stages the check's `enabled` flag, and the studio reads Simple's own slot, `gatheringCraftingCheck.simple`, for its readiness, badges and section marks, never another slot's draft.
A gathering `d100` system the resolver answers with the `system` source is locked on only while its stored check is on; with the check stored off it offers the live switch, and every rail card says what the off pane's blocker says.
The gathering switch's sentence follows the mode:

| Mode | On | Off |
| --- | --- | --- |
| Simple | "Every attempt rolls this check." | "Attempts award the Success set with no roll." |
| Routed, Progressive | "Every attempt rolls this check." | "No task can be attempted until this check is on." |
| d100 | "Every attempt rolls a d100." | "No task can be attempted until this check is on." |

The off sentence is for a system that stores its gathering mode; with no stored mode an off switch keeps the optional hint.
A gathering rail's Preview as picks a Task and, where more than one enabled place of the system holds it, an Environment, in place of the record.
Where no picker names the place, a muted line does: "In {environment}" for the one place that holds the task, or that no environment uses the task, so no biome, weather or time modifier applies.
The rail grades Simple and Routed at the chosen task's own difficulty (its override, else its tier's, else the check's DC), so the target, margin, odds and band strip match the attempt, and Progressive's odds spend the chosen task's own order: its first success set's results at each component's difficulty, or a sentence naming that order while a result has none.
Its outcome preview rolls one sandbox attempt through the gathering engine's own attempt (`runGatheringSandbox`), with the page's staged check and drop modifier mode, the chosen task and place, the edited mode and the actor, and writes nothing to the world: no setting, flag, node pool, run, chat card or hook.
The sandbox does not simulate tool breakage, and a modifier's macro runs as it does in an attempt.
Given a `draft`, the sandbox rolls that unsaved task in place of the stored one, with no place, so the task editor can try a task before it is saved.
A held attempt is dropped once the actor, the task, the place, the staged check, the drop modifier mode or the mode moves, and one whose inputs moved while it rolled is never held.
A roll that cannot run or is refused (no task, no engine, a refusal, a thrown error) is held as a card that says why in one short sentence, the engine's own diagnostic where it gives one, and never as the waiting state; a cancelled roll leaves the rail as it was.
The card states the first trigger the attempt fired and how many more fired, a d100 attempt's drop rules each with its final chance and a Hit or Miss badge, and "What happens" rows for the result, the stamina and the node (each only where the system has it) and the event, which names each event the attempt drew or says that none can happen with no environment.
The engine's attempt is the card's only award, and the card offers no additional dice, because the sandbox attempt rolls none.
A failed attempt's result row names the Failure set only when the engine's own award gate, under the staged check's failure result policy, would award it, and says nothing is awarded otherwise.
A gathering `d100` rail keeps Preview as, the outcome preview and the digest but draws no odds chart, because a d100 attempt has no formula; its digest names the fixed d100 and never a formula kept from another mode, and no d100 rail or preview says that an attempt resolves without a roll.
Its odds by task are on Outcomes, not in the rail.
A gathering `simple` rail with its check on keeps the Preview as, outcome preview, odds and digest of the other rolled modes; with the check off it folds as every off check's rail does, and its digest says that no roll is made while the check is off.
A gathering `simple` check that is on edits its formula, comparison, Outcomes and Triggers in the shared Simple editor, with no DC source; its Outcomes say a pass awards the task's Success set and a failure its Failure set, or nothing while the failure result policy is `never`.
With the check off, the page is the off pane, stating that no roll is made and that an attempt meeting its requirements awards the task's Success set, and offering to turn the check on; every gathering off pane keeps the mode callout above it, whose Simple facts read the check off.

**Every Active switch STAGES.** Flipping one marks its activity dirty, enables the shared `Save checks`, is guarded by the route-exit prompt, and is restored by Discard; nothing is written on the click itself.
This holds for all four activities, so one affordance does not mean two different things depending on the route in view.
Crafting (non-alchemy), salvage and gathering stage their check's `enabled` flag; an ALCHEMY crafting check stages `alchemy.checkMode` instead (`simple` on, `none` off), because that is the value its engine path dispatches on and `craftingCheck.enabled` is ignored for alchemy.
Each activity's save writes its Active flag before its slot draft and ANDs both answers, and each slot write is guarded on that slot's own dirty flag so a switch-only save does not rewrite an untouched formula block.
The reading is derived from the MODE rather than from the persisted `enabled` flag, since a mandatory check runs whatever that flag says; it reads on for every locked mode except alchemy `none`, which rolls nothing.
The Preview-as panel carries an ACTOR selector and a RECORD selector, and both are real controls with a simulator behind them.
"Preview as" offers UNFILTERED `game.actors` — the Studio is GM-only and a GM's `Document#isOwner` is true for every actor, so the player-side "assigned character OR owner" union would hide actors a GM can legitimately preview against — plus an explicit "No actor" option, under which every `@` key resolves to `0` and the panel renders the unresolved warning rather than a total, for a summed roll-over against a fixed DC; every other evaluation follows "Roll-under and character-value preview and readiness".
The RECORD is the same selection the Outcomes section's band strip is drawn against: a check's own default DC first, then every authored Recipe Check Tier.
In PROGRESSIVE mode the record selector is replaced by the progressive preview sandbox's ordered-difficulty field, because a record's whole contribution is a DC and a progressive check has none.
A visible "Preview against" caption sits above the RECORD selector, wherever that selector renders, and names it as the trigger's accessible name; it is absent where the progressive sandbox replaces the selector and while the check is off.
The OFF digest row (`[data-checks-digest-row="off"]`) states its sentence in full at the rail's width, wrapping across lines and never truncating, while every other digest row stays single-line with an ellipsis.
The iterative Checks route has View Lab cases at the 1120px restack and below, for both the tiered and the off states.

#### Outcome-preview simulator

The simulator DRIVES THE SAME RUNNERS the engines drive and reimplements no resolution: tier matching, forced outcomes and tier stepping have exactly one implementation, which is `src/systems/checkRoll.js`.
A preview that disagreed with the engine about which tier a roll lands on would be worse than no preview at all.
It rolls with a NULL interactive-roll bag, so it posts no chat message, shows no prompt and mutates nothing: all three runners spread `rollOptions` and `{...null}` is `{}`, the chat post is gated on `options?.interactive`, and `allowInteractive: false` bypasses Foundry's manual-fulfilment resolver.

**It NEVER executes a DC macro.**
For `dcMode: 'dynamic'` it resolves the STATIC fallback DC and renders a stated "resolved by macro at craft time, not previewed" note.
The engine reaches a dynamic DC by calling `MacroExecutor.run`, which compiles `macro.command` into an `AsyncFunction` and executes it with the current user's authority, guarded only by `typeof command === 'string'` — which is NOT a script-type check, because Foundry declares `type` with `initial: CONST.MACRO_TYPES.CHAT` and `command` as `required: true, blank: true` on both types, and the shipped `ItemDropZone documentType="Macro"` accepts any Macro.
A DC macro that creates a `ChatMessage`, updates an Actor or writes a flag must not be able to do so from a preview button.

The readout renders only values present on the returned result and the check's own configuration, in the approved prototype's layout, announced politely.
It has five parts:

- a medallion
- a terse breakdown line
- the total and its target line
- a result card toned by the graded result, with a serif outcome title, a detail line and, where one applies, a note
- a "What happens" list of icon fact rows

The medallion carries:

- the first rolled face captioned with its die, for a summed roll-over against a fixed DC
- the total captioned `total`, for a roll-under or character-value check
- the signed net captioned `net`, for a count check

The breakdown is terse:

- a summed roll-over against a fixed DC reads `d20 9 +3 · Sera Vane` and always states its signed remainder
- a roll-under joins its faces with ` + ` and appends `· raw`
- the previewed actor's name ends the line

Every negative number uses the true minus sign.

A summed roll-over against a fixed DC:

- reads `vs DC {dc}`, `vs DC {dc} · {margin}`, `in the {min}–{max} band` or `value spent`
- states a note only when a trigger stepped, forced or decided the result, read from `data.tierStepApplied` and `data.forcedOutcome`
- lists the result, the failure-result policy, ingredient consumption and tool breakage from the activity's own policies

Every other evaluation:

- states the benefit-positive margin note whenever the line shows a margin, unless a trigger-forced outcome takes the note slot
- lists one row, "Result set produced" or "Failure policy applies", plus a tool-breakage row when the result breaks tools

A progressive check spends its rolled value down the sandbox order through `resolveProgressiveAward` and reads "{awarded} of {of} awarded".

It surfaces `resolved === false` — the signal `resolveCheckFormulaDisplay` already produces by re-resolving with `missing: 'NaN'` — as a stated "does not reduce to a number for this actor" warning, because `Roll.parse`'s own `missing: "0"` silently turns an unresolved `@` key into a plausible WRONG total, and "renders only values present on the result" does not catch that, since the wrong number IS on the result.
It treats `Actor#getRollData()`'s live `system` object as read-only and clones before any local augmentation.
A rolled readout describes ONE (formula, actor, record, evaluation, target) tuple and is dropped when any of them changes, because a total no current configuration produces must not stay on screen.

With additional dice enabled on a counting check, an `Additional dice` stepper above the roll button, its caption visible, adds dice to the simulated roll only.
It is bounded by `min(max, available)` from the Preview-as actor's stored value for a path source, by `max` for a macro source, because the preview never runs the read macro, and by 0 otherwise, a path an active effect overrides included, and it is clamped to the bounds whenever they change, so a count above a lowered bound is never rolled.
Its note reads `Up to {limit} for {actor} ({resource} {available}, at most {max} per roll).` (without a resource name `Up to {limit} for {actor} ({available} available, at most {max} per roll).`), `The preview never runs the read macro, so up to {max} can be added here.`, `{actor} has no stored number at {path}, so no dice can be added.`, `An active effect changes {actor}'s {path}, so no dice can be added.`, `Choose a character to see how many they can add.` or `This check has no source to pay for additional dice.`
It never spends, updates a document or runs a macro: the count reaches the runner as the internal `simulatedAdditionalDice` option, which places the same contribution a real roll places, and no public allowlist forwards it.
At 0 the stepper adds nothing: the simulated roll and its readout are those of the same check with additional dice off.
Simulated bought dice render as bought tiles.

#### Per-outcome odds histogram

The histogram ENUMERATES the faces of the formula's single die group and buckets each one through the SAME classifier `runFormulaRouted` uses, extracted as `classifyCheckTotal` so resolution and preview cannot drift; a pass/fail check buckets through the same forced-outcome resolution plus the comparison, and a progressive check through the same `resolveProgressiveAward` loop the engines award through.
There is no sampling and no `Math.random`.
The per-face dice bag is produced by the EXISTING `rolledDiceGroups` code path, not hand-shaped, because `resolveForcedOutcome` and `applyTierStepTriggers` both read `data.diceGroups` and a bag missing `results` makes every natural-20 trigger invisible to the histogram while still matching a hand-computed distribution for a trigger-free check.

**Its predicate is a POSITIVE WHITELIST over `Roll.parse`, not a string scan:** exactly one die term with `modifiers.length === 0`, `number === 1`, an integer `faces >= 1` and a NUMERIC denomination, with every remaining term deterministic and no `StringTerm` present.
A string scan admits formulas face enumeration cannot describe — `2d6` is one die group with a triangular distribution, `1d6x` has unbounded support, `1d20r1` reweights, `1d20min2` clamps, `cs`/`cf`/`ms` change what `total` means, `1d(1d4)` leaves `number`/`faces` undefined, and `1df`/`1dc` are non-numeric denominations.

**Three properties of `Roll.parse` are load-bearing and are stated rather than assumed.**
(1) **It throws.** The compiled peggy grammar raises a `SyntaxError` and `Roll.parse` does not `try`, so every intermediate keystroke of a mid-edit formula (`1d20 +`, `1d20 + (`, `max(1d20,`) throws out of any predicate built on it; the call is WRAPPED and a thrown parse is a not-enumerable OUTCOME, never an escaped exception.
(2) **`missing: "0"` blinds it.** `Roll.parse` runs `replaceFormulaData(formula, data, { missing: "0" })` first, so an unresolved `@` key becomes the literal `0` and parses cleanly — the unresolved-roll-data refusal is therefore read from `resolveCheckFormulaDisplay`'s `resolved === false`, not from the parse.
(3) **Determinism must recurse, and a `StringTerm` lies.** `RollParser.flattenTree` only recurses into `node.class === "Node"`, so a parenthetical, function or pool term is pushed whole and `Roll.parse('1d20 + (2d6)')` yields exactly one top-level die term with hidden randomness inside; a top-level class scan would call it enumerable and draw a histogram that lies.
Determinism is therefore judged by Foundry's own recursive `term.isDeterministic` — but `StringTerm#isDeterministic` returns `true` for an unresolvable string that then throws at evaluate, so a `StringTerm` is refused explicitly, and it is told apart from a `ParentheticalTerm` (which also carries a string `term`) by the fields only a parenthetical has.

**Every refusal carries a discriminated reason code** — `parse-threw`, `no-dice`, `multiple-die-groups`, `die-modifiers`, `non-unit-count`, `non-integer-faces`, `non-numeric-denomination`, `non-deterministic-remainder`, `string-term`, `unresolved-roll-data` — so a refuse-everything predicate is distinguishable from a correct one and the panel can say WHY rather than only that it abstained; the roll-under reasons are listed under "Roll-under and character-value preview and readiness".
`non-numeric-denomination` is stated separately from `non-integer-faces` because a `FateDie` reports `faces: 3` and a `Coin` reports `faces: 2`: both are integers, and calling either "not an integer" would be a false statement in the panel.
A formula whose only die sits inside a parenthetical, function or pool term refuses as `non-deterministic-remainder` rather than `no-dice`, which is reserved for a formula that really is all arithmetic.
Anything outside the shape renders a stated note rather than an approximation: a histogram that lies is worse than one that abstains.
For a summed roll-over against a fixed DC the caption is COMPUTED from the enumerated space, never hard-coded — a `1d12` check reads "all 12 faces"; a roll-under or character-value check names its formula instead, as "Roll-under and character-value preview and readiness" states.

**The histogram and the simulator MUST describe ONE formula, and it is the formula the RUNNER rolls.**
The formula field's `avg` annotation is not a third reader of that formula: it reads the authored free-text formula alone, with no modifier contribution appended (below).
The preview arg-builder hands the runner an AUTHORED formula plus a check-modifier context, and the runner appends the resolved scalar itself — so a derivation that describes the roll without that context describes a formula nothing rolls.
The append therefore has ONE implementation and ONE composition (`resolveRolledFormula`: the retired-placeholder shim, then the modifier append), which the runner, the display resolver and the enumerator all ASK FOR rather than rebuild.
A second composition is free to drift, and drift here is a histogram spanning `1..20` beside a readout rolling `5..24`, for the same check, at the same moment.
It is applied exactly ONCE: the appended formula is then resolved for display with the context omitted, exactly as the runner does, so the scalar cannot land twice.

The TOOL bonus is appended ABOVE the runner — by the engine on a real craft and by the preview arg-builder on a preview — and the runner appends none of its own, so the preview matches the engine's shape and the enumerator layers only the modifier on top.
Under roll-under the preview arg-builder appends no Tool term; it hands the terms to the runner as contributions placed on the target.
The SITUATIONAL bonus is unreachable from a preview at all: it lives behind `interactive === true`, and a null roll-options bag spreads to `{}`.
Because a system with an empty catalogue resolves a ZERO scalar and makes the append a no-op, this rule MUST be exercised with a non-empty catalogue and a non-zero resolved scalar or it is graded vacuously.
Progressive checks bucket by AWARD COUNT and OMIT a count no face can reach, while an award of nothing is listed wherever it is reachable.

The odds and the Formula card's expected-successes reading ignore the simulator's additional dice and describe the base pool.

##### The progressive preview sandbox

A progressive check awards by spending its rolled value down an ORDERED list of result difficulties, so its histogram cannot be drawn without one — and that order is SANDBOX STATE ON THE CHECK, at `progressive.preview.difficulties`, typed by the GM for one experiment.
It is NOT derived from a recipe's `resultGroups[].results[].componentId` → `system.components[].difficulty` chain, and it is not a player's stored order or a GM's configured values.
The Studio's subject is the CHECK: the simulator previews what a check DOES, not what some recipe will do with it, which is also why a Preview-as record supplies a DC rather than an outcome and why the record selector is replaced by this field in progressive mode — a record has nothing to offer a check with no DC.
It does not have to be plausible; it has to show the correct behaviour, which it does because the enumerator spends it through the same `resolveProgressiveAward` loop crafting, salvage and gathering all award through.

Five properties are load-bearing.
It is PERSISTED on the check block, so a GM's experiment survives a reload, which means every allowlist rebuild the block passes through MUST emit it or the next save drops it silently.
NO ENGINE PATH READS IT: deleting the key changes no runtime behaviour, because it is scratch and not configuration.
READINESS NEVER VALIDATES IT: it raises no readiness issue, badges no section dot and blocks no enable, and a nonsensical or negative order is the GM's business rather than a validation target.
EXPORT STRIPS IT, for the reason `import-export` states.
And it is ABSENCE-PRESERVING and ORDER-PRESERVING: an absent list means no experiment has been run and is not the same as an authored empty one, the order IS the datum and nothing sorts it, and an entry that does not reduce to a finite number is not STORED — a persisted `NaN` round-trips through JSON as `null` and reads back as a perfectly finite `0`, which would silently make the experiment mean something else after a reload.
The field itself keeps the GM's raw text while they type rather than echoing the stored numbers back, so a separator or a half-typed word is never rewritten under the cursor.

An empty sandbox renders its own stated sentence NAMING THE FIELD that fills it, and that sentence is not one of the enumerability refusal codes: those all say the formula cannot be charted, and this one says the opposite — the formula is fine and the experiment has not been typed yet.
Bars render through `BandedBar`, flat: several outcomes as its histogram, and a one-outcome chart as its single-row meter drawn in the same band row, so it reads like the charts beside it.

The View Lab's `Roll` double carries a `parse` static whose term shape is derived from RECORDED real-Foundry output, because the lab's `Roll` otherwise exposes only `replaceFormulaData` and `validate` and every render of the histogram panel would throw — and one bad case fails the capture job whole, publishing nothing.
A capture job that fails whole now surfaces as a FAILED evidence gate rather than as silent stale evidence: the gate reds instead of passing on the previous head's frames, so the bad case is visible as the failure it is.
The panel additionally guards a missing or throwing `Roll.parse` as a not-enumerable result rather than a throw.

An `avg N` annotation beneath the formula field and its token row renders the deterministic magnitude average (`reduceRollExpression`) of the free-text formula with character paths taken as zero, its value set in the mono face and the annotation referenced by the formula input's `aria-describedby`.
When a die or pool carries `cs`, `cf`, `even`, `odd`, `df`, `sf` or `ms`, the annotation renders visible `avg —`, stamps `data-check-formula-average-withheld="die-modifiers"`, and exposes, in visually hidden text that needs no hover, a localized explanation that the average is withheld because the die modifier transforms the total.
Malformed or irreducible input omits the annotation.
A counting check's Formula card carries no `avg`: its reading is `expected successes {n}`, the same expected net the odds panel renders on `data-checks-odds-expected`, from the one preview computation, to two decimals, and hidden whenever the count odds abstain rather than shown as zero.
A summing check's `avg` and `avg —` are unchanged.
The formula field is the shared expression field in a field shell, with no glyph and no reading inside its box.
Its token row sits directly beneath it, ahead of the annotation and the composed-roll inset, offers the active world's suggested terms, never a roll-data path that world's presets do not define, and inserts a pressed term at the caret, or at the end when the whole formula is selected or the caret or an edge of the selection stands inside a term.
Magnitude expressions remain deliberately LOOSER than the histogram's predicate — the annotation answers for multi-group and magnitude-modified formulas the histogram abstains from — because it is an annotation on a field the GM is typing in rather than a claim about a distribution.
Its responsive behaviour reuses the SHIPPED `fabricate-manager` container ladder and introduces no new breakpoint: `styles/fabricate.css` already declares that container with blocks at 1320 / 1120 / 960 / 900 / 831 / 680, and `.fabricate-manager .manager-inspector` already carries `overflow-y: auto; max-height: 100%`.
At the existing 1320 breakpoint and below, the odds histogram and the simulator readout become collapsed disclosures, headers and counts retained.
At the existing 1120 breakpoint and below, the shipped rule already restacks `.manager-body` to one column with `grid-auto-rows: max-content` and hands scrolling to the body; the rail's own `overflow-y` / `max-height` is LEFT ALONE there, because that block unsets neither and a `max-content` track cannot be squeezed.
The constraint is instead that `grid-auto-rows: max-content` MUST NOT be defeated and no `.manager-body` child may carry a definite height — that is the measured regression recorded above that block (rail 225px, main 200px, inspector 179px, `.manager-table-scroll` squeezed to 24px), caused by zero-min-content children under implicit `auto` rows.
At the 1024x640 declared floor the layout is therefore STACKED, not a side rail, and every panel is reachable by scrolling `.manager-body`.
That requires the studio's own workspace to restack there too, and a container query adds NO specificity — so an override inside one that ties with a base rule declared later in the sheet loses on source order and is dead.
The workspace's column track is therefore set through a custom property the base rule reads and never declares, which cannot tie whichever order the two are read in; a source-text assertion cannot tell a dead rule from a live one, so this is pinned by measuring the rendered grid at the floor.

The Validation route renders the documentation pair and the "All checks" summary ONLY — no activation toggle, no Preview-as, no simulator, no histogram, no This-check digest — and renders no section strip.
The "All checks" summary's second line names the authored mode and what the check rolls — for a counting check its pool, comparison, threshold and face clauses as the Formula card's inset reads them, never its retained formula.
Validation renders through the shared `EditorValidationSurface`, selecting an issue deep-links to the owning activity AND section, and the issue-id to section map is proven exhaustive against the frozen `CHECK_READINESS_ISSUE_IDS` registry `evaluateCheckReadiness` pushes from — never a hand-copied list.
A deep link is an EVENT with its own identity, not a standing instruction: the route carries a request nonce the section strip latches on, so the same section requested twice is two requests and the second still lands.
Latching on the section VALUE strands the repeat — leave the requested section, ask for it again, and the request equals the latch and is swallowed — and not latching at all drags the strip back to the standing request the instant the GM clicks anything else.

The draft model lives ABOVE the route: one dirty set across the four activities, one plural `Save checks` that persists every dirty activity, one system-wide `Unsaved` chip plus the per-activity rail markers, drafts preserved across Checks child routes, and a discard confirmation on leaving a dirty Checks route for a non-Checks route.
That confirmation is `confirmDiscardDirtyChecksDraft`, built on the shared `_confirmDiscardDirtyDraft(contentKey, contentFallback, replacements)` helper seven of the nine existing draft prompts use, which returns `'save' | 'discard' | 'cancel'` by construction; it takes the three-way "save and continue / discard / cancel" shape the system-details variant uses, and it NAMES which activities are dirty.
The rail badges, the section dots and the Validation counters read the LIVE draft and are a draft PREVIEW; the ENABLE gate reads COMMITTED state, and the Validation hero renders the unsaved condition explicitly rather than claiming "Ready to enable" for state that is not persisted.

The readiness mode an activity is evaluated under is derived from the SLOT `checkModifierResolver` resolves — the sub-config the engine actually rolls — and never from a second mapping over the authored resolution mode.
The evaluator branches on `'routed'`, which no subsystem's authored mode ever is, so passing the raw mode through skipped every outcome-tier rule for the one mode that has them; and a second mapping beside the resolver's disagreed with it for alchemy at `checkMode: 'tiered'`, so the rail badge evaluated the unused SIMPLE draft under ROUTED rules.
The slot also chooses which draft is edited, marked dirty and saved, so the check being evaluated and the rules it is evaluated under are one decision.
A slot of `null` — a mode that rolls NO check, which is alchemy `none` and gathering `d100` — is its own readiness mode, evaluating only whether an authored check-modifier selection reaches a roll; it must never report a missing roll formula, because the route renders no formula field with which to clear it.
The evaluator REFUSES a mode outside its own vocabulary rather than defaulting to `simple`, since a default is what made the mismatch silent.

A Validation group with no ticks and no issues states "No issues detected." rather than rendering a heading over nothing; the group is never dropped, because absence reads as "this subsystem was not evaluated".
Each Validation group lists every issue before the passes — blocking, then warning, then pass — through the shared surface's `issuesFirst` order, whose default lifts only blocking rows and leaves every other editor's authored order alone.
With warnings and no blocking issue on a saved draft, the hero reads "Enabled with warnings" over "Saves and enables — review the warnings when you can.", the shared `FABRICATE.Admin.Manager.Validation.*` verdict the recipe and environment editors also render, and a transient warning never moves it.
A blocking issue reads "Blocked from enabling", and an unsaved draft with none reads "No blocking issues, but not saved yet" rather than calling warnings clean.

A `Save checks` that does not land BLOCKS the route exit it was raised for, matching the shipped essence and system-details guards: every dirty activity is still attempted, the answer is the conjunction, and a failed activity keeps its draft dirty.

A Checks draft saves only what the GM edited.
Each slot holds a draft beside the baseline it was read from, and one pure helper, `stagedChanges({ baseline, draft, stored })` in `src/utils/stagedChanges.js`, compares the three by top-level key after the slot's own read and clone.
A list or an object is one key, so lists are never merged item by item.
A key the GM edited is a change when storage still holds its baseline, is clean when storage already holds the same value, and is a conflict when storage moved it to a third value.
The save builds the merged whole from the value stored at write time, keeps every key the GM did not edit as storage holds it, writes a key the GM removed as removed, and validates the merged whole before anything is written: a refused merge writes nothing and keeps the draft.
After a save the baseline is read back from storage, not taken from what was sent, so a normalizing write reads clean.
A Routed save drops task tier ids against the stored check as read after the write.

A clean draft follows a change stored elsewhere without a word.
An edited draft compares as soon as the change arrives and again at the save: keys the GM did not edit follow, and a conflict is held back.
A held setting is never written over: the save writes everything else and leaves the held setting unsaved.
While a setting is held, the header chip reads `Changed elsewhere` in place of `Unsaved`, the activity's rail marker is named `Changed elsewhere`, and a warning Notice sits at the top of the main column above the section tabs on every Checks route.
The Notice names the check, the setting and its section, shows the saved value and the GM's own where the setting has a readable value, and after a partial save begins with "Your other changes were saved."
Several held settings share one Notice with a row each and one choice.
`Use theirs` puts the stored value in the draft and the baseline; `Keep mine` moves only the baseline, so the next save writes the GM's value and, for a list, replaces the saved list.
Neither choice writes by itself, and focus moves to the selected section tab afterwards.
The Notice is a polite status and never takes focus.
While a setting is held, the route-exit prompt names it, its save reads `Save the rest`, and `Keep editing` is the default, so Enter loses nothing.
Two clients saving the same setting in the same instant is not detected, because a Foundry setting cannot be compared and written in one step: the later write wins.

A check is usable iff its mode carries an authored `rollFormula` or its evaluation is `count`; the legacy check-source/macro layer (`macroUuid` / `successMacroUuid` / `failureMacroUuid` / `checkSource` / `builtIn`) was removed by migration 1.8.0 and is not authored.

- Enable checks (the on/off toggle for the optional simple-mode check)
- Roll formula, DC, and tier controls per mode (`simple` / `routed` / `progressive`)
- The simple-mode dynamic-DC macro (`craftingCheck.simple.macroUuid`) — the one surviving check-adjacent macro (it only computes the DC)
  Its drop zone shows the linked macro's current name, so renaming the Macro updates it while the link stays by uuid, and a deleted Macro reads missing.
- Failure consumption policy — two live-persisting toggles on the **On failure** section of the non-alchemy `checks-crafting` route, editing `craftingCheck.consumption.consumeIngredientsOnFail` (default `true`; whether a recipe's ingredients are consumed on a failed crafting check) and `craftingCheck.consumption.breakToolsOnFail` (default `false`; whether required tools break on a failed check — the 1.7.0 rename of `consumeCatalystsOnFail`).
  The engine applies this policy on every failed crafting check; it is NOT shown in alchemy mode, where consumption is governed by the distinct `alchemy.consumeOnFail` flag.
  A versioned stage spends its materials when it STARTS, so `consumeIngredientsOnFail: false` is honoured there by returning what the stage spent — its ingredients and its settled currency — when the check fails.
  Whether materials are spent at stage start and whether a failed check keeps them are separate rules, and the second one is this control's.
  Salvage failure consumption is a separate, independently-defaulted policy read from `salvageCraftingCheck.consumption` (`consumeComponentOnFail`, default `true`; `breakToolsOnFail`, default `false`) that this crafting control does not change.
- Optional routed outcomes reference list (for GM guidance only; not a routing map)
- Progressive settings (`awardMode`, and Gathering's `awardStages`) (progressive only)

For a `routedByCheck` system whose routed check `type` is `fixed`, the tier `CraftingCheckEditor` hides the DC field and the meet/exceed comparison, because fixed tiers match by explicit value range rather than against a DC.
The DC-hiding note applies to `routedByCheck + fixed` in the `CraftingCheckEditor` only; the DC and comparison stay shown for relative-type `routedByCheck` and for the salvage/gathering check editors.
`routedByIngredients` no longer renders the tier `CraftingCheckEditor` at all — it authors its optional pass/fail check via the shared `SimpleCraftingCheckEditor` (bound to `craftingCheck.simple`), which shows the DC, the meet/exceed comparison, the static/dynamic DC source, and the recipe DC tiers.

Mode semantics are defined in `resolution-modes/spec.md`.
There is no check-wide tier-stepping toggle: stepping is authored per trigger in the `CheckTriggers` editor below, and the retired routed `natStepping` card has been removed from the crafting and salvage editors.

#### Roll-under and character-value preview and readiness

Every check the Studio previews other than a summed roll-over against a fixed DC resolves its target as the runtime does: a character value is read from the Preview-as actor with Foundry path semantics, the record's adjustment applies (a recipe tier with none inherits the base), and no macro runs.
A dynamic target therefore previews against the adjusted character value, and the simulator states that its macro is never run (`Simulator.DynamicTarget`).
The odds and the track window use the check's own modifier placement from the shared `deriveCheckRoll` derivation: roll-over appends the modifiers to the roll, and roll-under places their `targetDelta` on the target.
Each separately rolled modifier is enumerated JOINTLY with the main dice under the same positive whitelist and the shared 50,000-outcome cap; one the whitelist rejects abstains as `modifier-preroll-not-enumerable`, a joint space above the cap as `too-many-outcomes`, and no average is ever substituted.
The odds heading of a roll-under or character-value check reads "exact · {formula}" with the authored formula, and a joint space also names each separately rolled bonus it crosses in ("exact · 1d20 with 1d4").
Routed rows list the unrouted bucket first and then the tiers worst to best by the routing's own ranking; summed roll-over against a fixed DC keeps the order totals reach them in.
Each bar takes its row's hue on the five-stop ramp (danger, warning, success, info, accent) by position, worst first, bounded by its outcome: a botch row and the unrouted bucket are always danger, a lone row is success when it succeeds and danger when it fails, and a failing row never takes a hue above warning.
A succeeding row never takes a hue below success, except on a progressive award-count chart, whose ramp reads progress through the stages and so stays by position.

The preview ABSTAINS — no odds, no target, no margin, no bar and Roll disabled — with one reason shared by the odds panel and the simulator.
With no actor chosen, a check whose target or formula reads the character abstains first as `needs-preview-actor`, with the no-actor note `PreviewAs.NoActorCharacter` and the simulator hint `Simulator.NeedsCharacter`.
An actorless literal target and formula stay previewable, and summed roll-over against a fixed DC keeps its own no-actor note.
Otherwise the reasons are `progressive-under-unsupported`, `attribute-path-unresolved` (naming the actor and path), `attribute-value-not-numeric` and `target-invalid`.
The simulator reads the executed `data.target` and `data.margin` ("target {target} · margin {margin}"), and shows neither for a result with no target (an Otherwise tier or a fixed range); summed roll-over against a fixed DC keeps its total-minus-DC reading.
It notes "Margin is shown so that higher is always better: how far under the target the total landed." (or "…over the target…" when higher is better).
A rolled result is dropped when any input it describes changes, and a deferred result publishes only if the inputs it was rolled for still hold.

Readiness validates only what the active mode reads: a progressive or fixed-range target source is inert.
It raises, as critical issues, `attributeTargetMissing` and `attributeTargetInvalid` (dice or non-arithmetic once every path is neutralized), `attributeTierWithoutAdjustment` (crafting recipe tiers), `adjustmentInvalidForKind` (a multiplier at or below zero), `otherwiseTierMissing` and `multipleOtherwiseTiers` (relative tiers under a multiplied character value) and `progressiveUnderUnsupported` (summed checks only).
The target, adjustment and progressive-direction issues belong to The roll, the Otherwise issues to Outcomes.
With a Preview-as actor chosen it raises two TRANSIENT warnings naming that actor, `attributePathUnresolvedForPreview` and `attributeValueNotNumeric`; they are explained by the section notice and listed on the Validation route, and they never feed a rail or nav badge, a section dot, the Validation tally or the enable gate.
Their notices' Review focuses the character-value field for the target issues and the transient warnings.

#### Roll-under and character-value authoring

The Formula card's "Which way is better" axis (`Higher is better` / `Lower is better`) writes only `evaluation.direction`.
No direction, target-source or adjustment-kind switch rewrites anything: `dc`, tier `dc`, `adjustment`, `successes`, `target`, inactive outcome rows and dormant overrides all survive, and `dc`, `adjustment` and `successes` stay distinct fields.
A multiplier kept after switching back to `Add a number` reads as an added adjustment (`+0.5`), which is valid and rounds down at runtime, so no readiness issue is raised for it.
Under a roll-under check the Formula card notes `The total must stay {cmp} the target. Modifiers raise the target; the dice stay as rolled.`, where `{cmp}` is `at or under` (meet) or `under` (exceed) everywhere in the Studio, and no label names a game system, a die size or a fixed direction phrase.
Its inset reads the formula, the comparison, the target chip (`Target {dc}` for a fixed target, the authored expression for a character value) and the modifier chips, never joining the chips with `+`, and `avg —` stays visible for a transformed formula under every direction, source and kind.
Its rule sentence reads `The dice are compared raw. Every modifier that applies raises the target instead of being added to the roll.`, naming the previewed tier's adjustment first when one applies.

Every summed check that grades against a target offers the target source as a `RadioCardGroup`, `What the roll is measured against`: `Fixed difficulty` (`The same number for every character, set here and per recipe tier.`, which reads `per action tier` on the iterative screen) or `Character value` (`Read from the crafting character. Difficulty adjusts it rather than replacing it.`).
The Difficulty card's lead names the direction: fixed roll-under "The number the roll must stay {cmp}, and where that number comes from.", character value "The character value the roll must reach, and how difficulty adjusts it." or "…must stay {cmp}, and how difficulty adjusts it."
A character value is a `RollDataExpressionInput` that shows and writes the stored text unchanged, whose help shows `@skills.craft.value - 2`, never Foundry's V14-only `@{path}` form.
With a Preview-as actor chosen it passes the field a resolver over that actor's roll data, and the field draws the reading: `= {value}` where the expression reduces to a number, and `Unresolved` where it does not.
The field draws only that reading; the line beneath it is the Studio's own and states what the reading cannot.
With no Preview-as actor and an expression that is otherwise readable, the line reads "Choose a character in Preview as to see what this resolves to." and no reading is drawn.
For a path the actor lacks it reads `{actor} has no value at {path}. The check cannot resolve for them.`, and for a formula that rolls dice or cannot be read it is the runtime's own refusal sentence.
A resolved value draws no line, so the actor is named by the Preview-as picker and not beside the value.
The reading describes the field, and is spoken once typing settles, never because the Preview-as actor changed.
A stored document path, as the additional-dice path source is, is not an expression: it is read from the actor's stored data and not its roll data, and with an actor chosen the field's reading for a path that is set is the stored number where one is stored and no active effect overrides it, and `Unresolved` otherwise.
The Difficulty card's static value is labelled `Base DC` (gathering's by its difficulty source, as above), `Target` or `Base adjustment` by source and direction, its adjustment source group reads "How the adjustment is set" with a static base adjustment or a macro that returns the target to reach or to roll under, and its `Difficulty adjustment` is `Add a number` or `Multiply, rounded down`.
The Comparison reads `At or under` / `Strictly under` under a roll-under check.
Numeric and fractional values edit through the formatted `Stepper` (`ui-visual-style/spec.md` § Numeric entry), so a multiplier reads `×½` and stays directly typeable, including an off-list `×0.7`.

The formula card also renders one `In the roll prompt` group ("What the player can change before the dice are rolled.") with an `Offer a situational bonus` toggle writing `offerSituationalBonus`: on, it describes the bonus as adding to the total, raising the target or moving the threshold for the evaluation; off, "The prompt shows no bonus field."
Below that offer, the same group authors the check's advantage rule (shape in `data-models/spec.md` § Check advantage record), sharing `CheckPromptOptions.svelte` across the simple, routed and progressive editors and never `CraftingCheckEditor.svelte` alone.
A summing check's block is a `SegmentedControl` reading `advantage.mode` — `Off`, `Roll extra, keep one` or `Bonus die` — under the eyebrow `Advantage and disadvantage`, each choice explained by a note beneath it.
Off reads `The prompt has a single Roll button.`
Keep reads `Advantage rolls {total}{dN} and keeps the {n }{highest|lowest}. Applies to the first dice group, {n}{dN}.` from the authored formula's first dice group, `lowest` replacing `highest` under a roll-under check; a keep check whose first dice group `findKeepGroup` refuses instead reads `The formula's first dice group is not a plain die, so the prompt has a single Roll button. Choose Bonus die, or start the formula with a plain die.` and hides the stepper below without discarding `extraDice`.
Bonus reads `Advantage {adds to the total|raises the target} by {expr}. Use this when the formula has several dice groups or the system grants a fixed bonus.`
Under keep, a formatted `Stepper` labelled `Dice rolled for {dN}` shows `{n + extraDice}{dN}` and parses a typed `4d6` or a bare `4` back into `extraDice`, clamped to 1–4, keeping the accessible name equal to the visible label.
Under bonus, a mono `Field` labelled `Bonus expression` (placeholder `1d6`) writes `bonusExpression`, its help reading `Any dice expression: 1d6, 2d4, 1d8 + 1.` when it matches the grammar, `Enter a dice expression, such as 1d6, 2d4 or 1d8 + 1.` in the danger tone when empty, or `Not a dice expression. Use dice and numbers joined by + or −, such as 1d8 + 1.` in the danger tone when it does not match.
Every mode but off also shows an `Also offer disadvantage` `StatusToggle` writing `offerDisadvantage`, hinting what Disadvantage does in the current mode — `Disadvantage rolls the same dice and keeps the {n }{lowest|highest}.` under keep, `Disadvantage {subtracts from the total|lowers the target} by {expr}.` under bonus — or, off, `The prompt offers advantage only.`
A counting check's block instead shows an `Offer advantage and disadvantage` `StatusToggle` writing `countEnabled`, hinting `Advantage adds {n} {die|dice} to the pool; disadvantage removes {n}.` when on or the single-Roll note when off, beside a numeric `Stepper` (1–5) labelled `Dice added or removed` writing `countDice`.
Every control in the block writes the whole normalized `advantage` record back through one change handler, one key changed at a time, so a mode switch never destroys the other mode's operand.
Recipe tiers name their unit `DC`, `Target` or `Adjustment`; under a character value they lead "A recipe picks one of these; it adjusts the character value before the roll.", and a tier with no adjustment reads `—` beside `Set an adjustment` while keeping the base adjustment at runtime.
Relative outcome rows edit a fixed or added check's `dc` as `Benefit ±`, and a multiplied character value's `adjustment` as `Adjustment`, where exactly one row with no multiplier is `Otherwise`; a new row never duplicates Otherwise or reads `dc` as a multiplier.
Every band strip but a roll-high fixed-DC one is a read-only picture built by `checkBandModel.js` (`ui-visual-style/spec.md` § Threshold band strip), scaled `Target {T} ({source}). Success sits at the low end: a total {cmp} {T} succeeds.` under a roll-under check; the tier Steppers stay authoritative.
A progressive summed check shows its budget, the direction axis and the prompt group but no Difficulty card, keeping its inactive target data, and a progressive roll-under check raises the blocking readiness above.

Readiness adds three advantage issues to The roll, sharing that section's badge, warning dot and Validation row with every other roll issue.
`advantageKeepNoDie` (warning; sum, `keep`, the authored formula carries at least one dice group but `findKeepGroup` refuses it) names `checks-advantage-mode` and reads `Advantage keeps extra dice from the formula's first dice group, but that group is not a plain die, so players get a single Roll button. Choose Bonus die or turn advantage off.`
`advantageKeepAfterReference` (warning; sum, `keep`, `findKeepGroup` succeeds with a character-value reference before the kept group) names the same control and reads `A character value comes before the formula's first dice group. If that value rolls dice, advantage still applies only to {n}{dN}.`
`advantageBonusInvalid` (critical; sum, `bonus`, `bonusExpression` fails the grammar, including empty) names `checks-advantage-bonus` and reads `The advantage bonus is not a dice expression. Use dice and numbers joined by + or −, such as 1d8 + 1.`
A dice-free authored formula raises none of the three and silently offers the single Roll, none of the three fires under `off` or counting, and the keep note never replaces the formula card's `avg —` reading.

#### Success-counting preview and readiness

While a check's evaluation is `count`, its retained `rollFormula` is inert on every Studio surface: readiness raises no `noRollFormula`, `modifiersInertNoFormula` or retired-placeholder issue and reports no `hasRollFormula` tick, the simulator reads its pool rather than the formula, and the digest's roll row reads `Roll · {base}d{die} · each {comparison} {threshold}` with the authored expressions (`Digest.CountFormula`), a base that is not a whole number bracketed as `(@skills.smith.rank + 2)d10`.
Preview records are labelled with their required count, `{name} · {count} successes` or `{name} · 1 success`, read from the recipe tier's `successes` or else the pool's `required`; a progressive record carries no suffix.
The pool resolves through `countEvaluation.js` exactly as the runtime resolves it, before any roll, and no macro runs: a dynamic required count previews against the successes needed set on the check, and the simulator says so (`Simulator.DynamicRequired`).

The odds panel charts OUTCOMES, never a net-count histogram, from `countOdds.js` over the runner's own modifier placement, with every separately rolled benefit mixed in exactly.
Each outcome is graded by the runtime's count graders, so pass/fail, routed tiers and progressive award counts are the ones a real roll would produce, and rows run worst to best.
An any-die or all-dice trigger on the pool is enumerated jointly with the net; any other per-die trigger abstains as `count-face-trigger-not-enumerable`, explosions that leave material mass unexpanded abstain as `count-residual-too-large`, and a pool above the 999 dice Foundry rolls at once abstains as `pool-too-large` (`This pool is more dice than Foundry can roll at once, so there is nothing to chart.`).
With cancelling on, the mass below zero net is split out of the bucket it grades into as a first `Botch` row (danger tone), only when every such outcome grades as a non-success; for a progressive check it comes out of the rows that award nothing.
The heading adjunct reads `exact · expected {expected}`, or `nearly exact · expected {expected}` when recursion left a residual, with the expected net to two decimals mirrored on `data-checks-odds-expected`; an abstaining panel shows neither.
The panel root carries `data-checks-odds-product="count"`.

The preview abstains with no actor when the pool reads the character (`needs-preview-actor`), and names the actor for a path they lack (`count-path-unresolved`: `{actor} is missing a value this check reads ({path}), so it cannot resolve for them.`) or a value that is not a number (`count-value-not-numeric`); an actorless literal pool stays previewable, a pool fault of the check's own abstains as `target-invalid`, and Roll is disabled while abstaining.
The simulator renders its faces through the shared `DiceTiles` primitive (see `design-system`), one tile per active face in roll order with each explosion's die straight after the die that produced it, every mark `qualified`, `cancelled` or `exploded` combined on one tile by a glyph, a `data-checks-simulator-face-marks` value and its accessible name, so colour is never the only signal; the tile takes the success tone for a qualifying or exploding face and the danger tone for a cancelling one.
The tiles and legend sit directly under the medallion row.
The breakdown reads `{qualified} qualified − {cancelled} cancelled = {net} net` and then the actor.
The target line reads `needs {required} · margin {margin}`: `{required}` is the check's own required count, on a routed check too, and the margin is the net minus it, always signed (`+0`).
A net below zero marks the readout `data-checks-simulator-botch`.
Only when the graded result is not a success does the readout read `needs {required} · a net below zero is a botch`, title the card `Botch` and read `Net below zero`; a trigger-rescued botch keeps the normal margin line and its success title and sub-line, with `data-checks-simulator-botch` still set.
A zero pool rolls nothing: it shows `0` captioned `net` and `pool reduced to 0`, and notes "The pool was reduced to zero, so the check fails automatically."
A progressive count check shows its raw net and awards `max(0, net)`.
Negative counts use the true minus sign.

Readiness raises, in The roll: `countPoolInvalid` and `countThresholdInvalid` (critical: blank, dice or not arithmetic once every path is neutralized), `countFaceBeyondDie` (warning: an enabled explode or cancel face beyond the die, naming what follows), `countExplodeUnbounded` (critical: a recursive explosion on every face), `countTierWithoutSuccesses` (critical: a crafting recipe tier with no successes needed, raised only while at least one tier exists), and, for a literal base, `countPoolTooLarge` (critical: above the 999 dice Foundry rolls at once, raising no ceiling row), `countRequiredExceedsMaxPool` (critical) and `countRequiredExceedsBasePool` (warning) against the authored ceiling, which is the literal base plus `pool.additionalDice.max` while additional dice are enabled and the base alone otherwise, a disabled record's retained `max` ignored; the base settles through the runtime's own pool resolver, so it floors float noise, rolls at least one die when a zero pool does not fail, and never reads below zero dice.
A base reading the character raises no ceiling issue and ticks `countPoolCharacterDependent` on Validation only, never as a Difficulty card callout (the reference draws none); fixed ranges and progressive checks grade no required count.
`Successes needed above the most dice that can be rolled`, `Successes needed above the base pool` and `A character path does not resolve` are among the count issues' titles.
Each of these rows names the control that clears it, as "Success-counting authoring" lists, so a notice's Review and a Validation row's View focus that control.
With a Preview-as actor chosen it raises the TRANSIENT `countPathUnresolvedForPreview` and `countValueNotNumericForPreview`, which follow the same rule as the roll-under transient warnings: a section notice and a Validation row, and never a badge, dot, tally or enable gate.
While additional dice are enabled on a count check, readiness adds three critical rows to The roll, and none fires while they are off or on a summing check.
`countAdditionalDiceSourceMissing` fires for a path source with a blank path or a macro source with a blank read or spend UUID, naming the first blank of the path, the read macro and the spend macro, and reads `Additional dice are allowed but have no source` over `Set the value on the crafting character or the macro pair that pays for them, or turn additional dice off.`
`countAdditionalDicePathInvalid` fires for a non-blank path that is not dot-separated key segments — an `@`, a space, an operator other than a hyphen inside a key, a bracket or an all-digit segment (a list index) — and reads `The value that pays for additional dice must be a path on the character, such as system.resources.momentum.value, not an expression or a list entry.`
A key may hold letters, digits, `_`, `$` and `-`, so a module flag scope such as `flags.my-module.momentum` is a stored path.
`countAdditionalDiceMacroInvalid` fires once per linked macro that `fromUuidSync` (non-strict) resolves to nothing, to a loaded Document whose `documentName` is not `Macro`, or to a loaded Macro whose `type` is not `script`, and reads `The {read|spend} macro is missing or is not a script macro, so players cannot buy additional dice. Link a script macro.`; a compendium index entry, which carries no `documentName` and no `type`, and a lookup that throws are unresolved and raise nothing, leaving the type to the drop and the roll.
Their Validation ticks are `countAdditionalDiceSourceSet`, `countAdditionalDicePathStored` and `countAdditionalDiceMacrosScript`.
With a Preview-as actor chosen and a valid path, the TRANSIENT `countAdditionalDicePathUnresolvedForPreview` warns `{actor} has no stored number at {path}, so no dice can be added for them.`, or `An active effect changes {actor}'s {path}, so no dice can be added for them.`, under the transient rule above: a section notice and a Validation row, never a badge, dot, tally or enable gate.

#### Success-counting authoring

The Formula card's first axis row pairs "What the roll produces" (`Add the dice` / `Count successes`) with "Which way is better" on every slot that rolls, and is absent for gathering `d100` and alchemy `none`.
The product control writes only `evaluation.product`: a switch rewrites nothing, so `rollFormula`, `dc`, tier `dc`, adjustments, `target`, `pool`, `thresholdMode`, tier `successes`, overrides and triggers all survive both ways, and a never-counted record shows the normalizer's defaults.
Each field has one editor: under count, `thresholdMode` is edited only by the per-die test under `Success on`, and the Difficulty card's Comparison does not render.
A progressive counting check offers the same per-die test and writes the progressive slot's own `thresholdMode`; a summed progressive check shows no comparison control.

In count mode the Formula card replaces the free-text formula, its `avg` and its token row with the structured pool: `Die`, `Base pool`, `Success on` with its per-die test, `Explode`, `Cancel`, `Modifiers and bonuses` (move the threshold or add dice) and `Zero pool`.
The base pool and the threshold each offer `Number` or `Character value`; the choice is view state derived from the stored string, switching writes nothing, and the Stepper writes a string.
Stepper bounds constrain editing only, so an imported or converted value outside them shows as stored and is never clamped on load, convert or save.
`Off` / `Best face` (or `Worst face`) / `From a face` are three peer choices; choosing `From a face` seeds the current best or worst face, so the Studio never writes a null face, and turning a feature off keeps its face and repeat.
The face Stepper and `Keeps exploding` / `Once` render only while their feature is on.

The inset under the pool states the composed roll as authored — the pool, the per-die test and its threshold, the modifier chips on the term they move and the explode and cancel faces — and, against the Preview-as actor, the settled pool floored after every benefit and the settled threshold.
It never shows a Foundry formula, a `cs`/`df` token or the retained `rollFormula`, and it constructs and evaluates no Roll; with no actor and a character-dependent input it asks for one, and a missing path is named rather than read as zero.
Every surface that describes a count policy formats it from the one Foundry-free `describeCountPolicy`.

A counting Formula card shows the `Allow players to roll additional dice` group after the composed-roll inset and before `In the roll prompt`, on every count slot that rolls in all three activities.
Both groups draw one titled option-group frame, the shared `<Well>` (`design-system/spec.md`), and this one carries its `StatusToggle` (`aria-pressed`, `aria-controls` naming the nested region) at the head's end.
It is off by default, and while off no nested field renders, validates or is read.
While on, it shows:

- "Paid for by", a `SegmentedControl` of `Value on the crafting character` / `Read and spend macros`;
- for the path source, "Path on the crafting character", a plain stored-path input with the placeholder `system.resources.momentum.value` and a reading and a line read from the Preview-as actor's stored data, never prepared data: resolved, the field's reading `= {value}` and no line, no actor `Choose a character in Preview as to see what this resolves to.`, blank (danger) `No source set. Players cannot be offered additional dice until one is.`, no number at the path (warning) `{actor} has no stored number at {path}, so they could not buy additional dice.`, and overridden by an active effect (warning) `An active effect changes {actor}'s {path}, so spending it would not lower it. Use a stored value.`, the last two standing under the field's `Unresolved` reading;
- for the macro source, two `ItemDropZone` macro wells, `Read macro` (`Returns what the character can spend`) and `Spend macro` (`Deducts what was spent`), side by side until either would fall under 220px, where a dropped macro that is not a script macro is refused with a notice;
- "Resource name", a plain text field hinting `What players see this resource called. Leave it blank to show the amount alone.`, for both sources;
- "Most additional dice per roll", a `Stepper` from 1 to 20, default 1.

"Paid for by" and "Most additional dice per roll" are visible captions naming their control, not only accessible names.
Switching the source or turning the toggle off rewrites no field, so the path, both macro UUIDs, the resource name and the maximum survive both ways.
Each macro well shows its linked macro's current name, so renaming the Macro updates it while the link stays by uuid, and a deleted Macro reads missing.
The inset and the expected-successes reading ignore bought dice.

The Difficulty card of a counting check edits `pool.required` as `Successes needed` (0–20) with its static or dynamic source, and states the `countRequiredExceedsMaxPool` and `countRequiredExceedsBasePool` sentences as callouts, never a predicate of its own; a progressive counting check has no Difficulty card.
Recipe tiers edit `tiers[].successes` in a `Successes` column; a tier with none reads `—` beside `Set successes needed`, and a tier added while counting starts at the check's successes needed.
Relative outcome rows edit the shared delta as `Extra successes`, and a count band strip is a read-only picture in net successes (see `ui-visual-style`).

Every count readiness id has a clearing control: `countPoolInvalid` and `countPoolTooLarge` the base pool, `countThresholdInvalid` the threshold, `countFaceBeyondDie` the explode or cancel face it names, `countExplodeUnbounded` the explode choice, the two ceiling rows the successes needed, and `countTierWithoutSuccesses` the first tier without successes.
The additional-dice rows name `checks-additional-dice-path`, `checks-additional-dice-read-macro` or `checks-additional-dice-spend-macro`, whichever the row reports.
Two issues are added.
`countFaceMissing` (critical, The roll) blocks an enabled explode or cancel `from` face with no value, which only imported or API data can hold; it is raised once per missing face, under one `countFacesSet` tick, each with its own notice.
`countTriggerGroupUnreachable` (a warning, Triggers, outside the enable gate) names each kept trigger whose dice condition reads a group or face the pool never rolls, quoted and titled against the formula it was written for — its die, a repeated die by its ordinal, and a group that formula lacks as `dice group {n}` — in a singular sentence for one trigger; the trigger is kept and works again after switching back to adding the dice.

##### Free-text counting formula conversion

A summing check whose formula carries a success-counting die modifier (`cs`, `cf`, `even` or `odd`, with character paths neutralised) raises the `freeTextCountingFormula` warning in The roll; it never feeds the enable gate, is absent while the check counts, and `avg —` stays beside it.
The row offers `Convert to count successes` only when all of these hold:

- the check is summed, higher is better, against a fixed target rather than a character value;
- the formula maps exactly: one die term, one directional `cs`, an optional same-side explosion, and an optional worst-side `df` whose faces are disjoint from the qualifying ones;
- every copied required count fits 0–20.

A dynamic-DC check converts only when it grades `meet`: its macro is kept and its return is then read as the successes needed, and the row says so.
Otherwise the row stays a warning offering View only.
The Validation row carries the action in place of View and the roll-section notice carries the same action; both call one handler.
Convert STAGES into the draft — it marks the activity dirty, `Save checks` applies it and Discard restores the summing check — and writes nothing on the click.
It sets `product: 'count'`, the pool, the direction and the per-die strictness, and copies the static and tier DCs into the required counts, plus one where the check graded `exceed`; a tier with authored successes keeps them.
Convert retains `rollFormula` and every DC, never maps `cf` to cancel, and edits no component or task.
It focuses the product axis's `Count successes` choice and announces the change politely.

#### Check Trigger Controls

All three check editors (simple, routed, and progressive) ALWAYS render a single unified `CheckTriggers` editor — one trigger list per check, replacing the former separate per-die crit table and tool-breakage trigger card.
Each trigger pairs an expressive dice-matching condition with three effects: an outcome segmented control, a routed tier-step row, and (under `checkDriven` authority) a break-tools pill.

- The outcome control forces the check to Automatic success / Automatic failure / No effect (relabelled Award all / Award none / No effect on a progressive editor, reusing the existing award keys), and is disabled + pinned to No effect for an `outcomeTier` condition.
  It is a three-segment button group, not a `<select>` — it is rendered through the shared `SegmentedControl` primitive with a per-option `variant` tinting the active segment success/neutral/danger.
  The `outcomeTier` pin is carried on the segment's radio INPUT (`disabled`), not merely as a dimmed class, so the pinned segments are genuinely non-interactive.
  Outcome forcing applies under BOTH authorities.
- The per-trigger break-tools pill (and the routed per-tier `outcome.breakTools` column) renders ONLY under `checkDriven` authority (`showBreakTools={checkDriven}`); under `toolSpecific` it is hidden and a check never breaks tools.
  Its card says a failed check also needs the system's failure policy to break tools; gathering's says the tools break whether the check passed or failed, because gathering has no such policy.
- There is no free-text trigger label, no per-block enable toggle, and no natural-1 auto-seed; an empty trigger list is inert and the GM adds triggers explicitly.
  Condition types are `rollTotal`, `progressiveValue` (progressive editors only), `diceGroup` aggregate, and `outcomeTier` (routed editors only); dice groups are labelled from the formula, with duplicate `NdS` groups disambiguated (`#1` / `#2`).
  Every numeric condition offers "is not", and a stored gathering `margin` or `appliedModifier` condition is summarised in words.
- This authority gate applies per subsystem: crafting honours the system authority; salvage is gated on `features.salvage` identically to gathering — its checks tab hides when the feature is off and `salvageBreakageAuthority` falls back to `toolSpecific` (consistent with the gate acknowledged under **GM Checks Studio** and **Tools Tab**); gathering exposes the per-trigger break-tools control only when `features.gathering === true`, otherwise it stays `toolSpecific`.
- **The tier-step effect gets its OWN row inside the trigger card**, below the outcome/break row rather than as a third field in it: at the pinned 1280x820 manager geometry the outcome control and the break pill already spend most of the trigger card's width, and a four-segment control plus an operand does not fit what is left.
  The row renders on **routed** check editors only (there are no tiers to step on a simple or progressive check) and is explicitly **not** gated on tool-breakage authority the way the break pill is — stepping is not a breakage concept.
  This is a control that routed **gathering** checks and **fixed**-type routed checks have never had: the retired toggle was relative crafting/salvage only, so those screens gain an effect they previously could not author at all.
- The row carries a four-segment `SegmentedControl` (No step / Step up / Step down / Target tier) and a **stable operand slot** at one pinned width whose contents swap by mode — a shared stepper clamped at a minimum of 1 for `up`/`down`, the shared `Select` at its `inline` rung for `target`, and an inert disabled placeholder for `none` — so changing mode never moves the control out from under the GM's pointer in a wrapping row.
  The stepper and the `Select` trigger both FILL the pinned slot rather than sizing to their own content, and that direction is the requirement: the 160px pin and the no-movement guarantee are unchanged, so each primitive is made to fill the existing slot rather than the slot being re-measured to the primitive.
  The guarantee that holds across a mode swap is POSITION and WIDTH, not height: each mode renders its box at the same 160px width in the same place, so nothing under the GM's pointer moves horizontally and no row rewraps, but the three rendered boxes are NOT the same height — the stepper fills at its 38px default and the inert placeholder's disabled input takes the manager field's 38px, while the `target` select's `inline` rung is 30px — and the row's `align-items: flex-end` keeps their bottom edges level rather than their tops.
  It is deliberately not a claim about the operand's whole appearance — the stepper keeps its own 7px radius (the library specimen's) and soft surface fill, the `Select` trigger takes the `inline` rung's 7px radius on `--fab-bg-2`, and the inert placeholder keeps the manager's field background, because a layout-context rule may take a SIZE from its slot but must not restyle the primitive's border, radius or fill (see **Feature Controls**).
  An operand sized to its own content would break the size half outright: it stands as a narrower island beside the modes that fill the slot, and a trigger that hugs its VALUE re-measures every time the GM chooses a longer tier name, which is the movement the pin exists to prevent.
  Every rendered `SegmentedControl` takes a radio `name` unique per CONTROL, not per trigger: a trigger card renders two of them, and a shared group name would make choosing a tier-step mode uncheck the outcome radio.
- **The `target` select never displays a tier it has not persisted.**
  `tierId` defaults to `null`, and a control whose value matches no option must not read as a tier the check has not persisted, so the `Select` takes a `placeholder` ("Choose a tier…") that renders as its trigger's value while `tierId` is `null` — placeholder text on the trigger, with no row for it in the list to choose — and renders a dangling id as an appended disabled "Missing tier" option with the primitive's `invalid` treatment on the trigger, its danger border and soft fill.
  A dangling target is reachable by ordinary authoring, not only by import: the relative↔fixed type switch swaps the whole tier list and dangles every authored `tierId` at once.
- For a counting check the `rollTotal` subject reads `Net successes` in the editor and the trigger summary, and the presets act on the pool's single die group, never the retained formula.
  Simple: `Every die shows its worst face ({worst}) → automatic failure`.
  Routed: `Any die shows its best face ({best}) → step up a tier` and `Every die shows its worst face ({worst}) → step down a tier`.
  When cancelling is enabled: `Botch (net below zero) → automatic failure` (simple, `rollTotal < 0`) or `Botch (net below zero) → lowest tier` (routed, offered only while a tier exists).
  Best and worst follow `presetPolarity`, and authored triggers are never rewritten.
- A summed check's natural-face presets read `Natural {face} on {die} → {effect}` and take their faces from `presetPolarity(evaluation)` (`checkTriggerPresets.js`), which names the best face `low` under a roll-under direction and `high` otherwise: the best-face preset (id `high`) names 1 under a roll-under check and the die's maximum otherwise, and the worst-face preset (id `low`) the opposite.
  Only a newly authored preset reads the evaluation; changing the direction never rewrites an existing trigger.
- When the check has no named outcome tiers, the `target` branch shows its own muted guidance cue rather than hiding the control — a GM authoring top-down configures triggers before tiers, and hiding it would make an authored target invisible.
  It carries a hook and a lang key distinct from the `outcomeTier` condition's no-tiers cue, because a trigger that is both `outcomeTier`-conditioned and `target`-stepping on a tier-less check would otherwise render two identically-hooked nodes in one card.
- Two readiness rules back the control, both `warning` severity and both reported only once at least one trigger sets `target`: `danglingTierStepTarget` (the target names no tier on the active list, including "no tier chosen at all") and `multipleTierStepTargets` (two or more triggers set a target; if more than one matches, the lowest-ranked wins).
  The second is guidance rather than breakage — it is a static authoring count that cannot know which conditions will match or whether a roll will be forced.
  Both are satisfied by a single paired check entry (`tierStepTargetsResolve`), because to a GM they assert one thing: the targets on this check name exactly one existing tier.
- A gathering check warns `unreachableForcedEvent`, on the Triggers section and the Validation route with its check entry `forcedEventsReachable`, when a trigger's `forceEventId` names an event that is missing, disabled, or composed into no enabled environment that also has a task running in that check's mode.
  The trigger is kept and the check stays enabled; it simply never forces that event.
  The library, environments and tasks it is graded against are read live, so composing the event beside such a task clears the warning before any save.

#### Gathering Triggers

Checks › Gathering › Triggers is `GatheringCheckTriggers` in every mode: the shared `CheckTriggers` list with gathering's condition kinds, presets and world effects; the crafting editors draw nothing on it.
Its condition kinds are the mode's shared ones plus "the margin" (not on Progressive) and "the applied modifier", each with its help line; d100 offers "the d100 result" alone, a whole face from 1 to 100.
"The margin" is disabled with its reason on Routed fixed bands, which read no DC, and both are disabled under count evaluation, which has no single total; a stored one still shows.
d100's outcome step offers No change, Shift drop chances (a signed points `Stepper`, from −100 to 100) and Force failure.
Every trigger has an "And in the world" step: a searchable event `Select` whose first option is "No forced event", a stamina `SegmentedControl` (No change, Refund all, Modify cost with a signed `Stepper`) and a use-up-a-node `ToggleCard`.
With no event in the library the event `Select` is disabled and a muted line says where events are added; a stored event the library no longer holds shows as "Missing event".
Adding a trigger, by the button or a preset, opens it and moves focus to its head.
The controls sit in a wrapping row, so each keeps its caption at 640px; with stamina or nodes off for the system, the effect says it does nothing and stays stored.
The presets read the first die group's die and direction: Natural {face} fails, Natural {face} forces a success (on Progressive, awards every result, or covers every step where the award card grants only the last step covered), and A bad roll uses up a node, forces the library's first enabled event (when it has one) or breaks the tools (under check-driven breakage only), a bad roll being that die's worst `max(1, ceil(sides / 10))` faces.
d100 offers Natural 1 fails (only while its failure rule is None), Natural 100 refunds the stamina and the bad-roll presets on faces 1 to 10.
Each collapsed row names every effect in its sentence, and its chip is one or two words; a trigger with only world effects never reads as changing nothing.
A trigger the held sandbox attempt fired carries a Fired state chip after its outcome chip, in every mode, d100 included; the engine fires it, so a Routed margin is measured from the check's DC, and an edit to the check drops the held attempt and its chips.

### Iterative Checks › Crafting

An `iterative` system's Checks › Crafting is the routed check's screen with these differences:

- The roll section's callout reads Check · Optional, Outcomes · {n} tiers and Difficulty · Per action, and says that actions that roll the check roll it once per session and that the outcome decides which of their effects apply.
- The record noun is "action", so the difficulty copy reads per action.
- The tiers card is "Action difficulty tiers": an action picks one, and its value replaces the base; a recipe can override the pick for any of its actions.
  Each tier says which library actions, how many recipes override it and how many recipe Check tiers use it, or "Not used yet" only when nothing names it.
- The sections are The roll, Outcomes, Triggers and Modifiers; On failure is not drawn, because its policies are inert for an iterative check.
- The rail's switch is the library's `iterative.check.enabled`, never `craftingCheck.enabled`, and it is staged and saved with Save checks like every Active switch.
  Beneath it, "When off, every session lands on" picks a success outcome tier as the Landing Outcome, staged the same way, and is disabled while the check is on.
- While off, the shared off pane states that every session succeeds and that difficulty and outcome tiers are kept.
  When an action rolls and no Landing Outcome resolves, a blocking notice above the pane names `iterativeCheckLandingUnknown`, and the landing field shows the same error.

### Requirements Controls

- Time toggle in the Optional features section, bound to `requirements.time.enabled` (default on).
  It renders always (like the currency toggle).
  When time requirements are enabled the recipe Duration card (single-step) and the per-step duration editor are authorable and their durations apply at craft time; when disabled, both editors are hidden and a step's `timeRequirement` no longer arms a timed run (the craft resolves immediately).
  Existing authored durations are preserved while the toggle is off (they render as read-only chips where a step summary is shown) and re-apply when it is turned back on.
- Currency toggle in the Optional features section, bound to `requirements.currency.enabled`, rendered as a `manager-feature-tile` with `data-feature-key="currency"` and the stable hook `data-system-currency-toggle`.
  It renders always (independent of which optional feature flags exist on the system), so the section is never empty.
- **The toggle is the ONLY currency control on System Settings.**
  The units card and every strategy, provider, macro, unit and sub-unit control moved to the World > Currency route, because the coin ladder is world scope (`data-models/spec.md` -> CurrencyConfig): a world runs exactly one Foundry game system, so two crafting systems cannot meaningfully disagree about how to read the same actor's purse.
  The System Settings tab therefore renders no currency configuration at all, whether the toggle is on or off, and the `data-system-currency-*` hooks that backed those controls were renamed `data-world-currency-*` and now live on the World route.
  `data-system-currency-toggle` is the one hook that stayed.
- What the toggle governs is unchanged: it gates the recipe currency-cost authoring affordances, the player display of a currency option, and engine consideration of currency for THAT system.
  It does not gate the World > Currency route, and it authors nothing about the ladder.

If `features.gathering === false`:

- the `Environments` tab is hidden
- the player-facing `Gathering` directory button is hidden when no other system enables gathering
- gathering environments for that system are not shown in runtime player flows

### Recipe Visibility Controls

The selected system's recipe visibility is authored on the Crafting group's **Settings** page (`crafting-settings`), in a **Recipe Visibility** card rendered below the resolution-mode card.
It is no longer on the System Overview page, and it authors the flat `visibilityMode` enum rather than the legacy `listMode` + `knowledge.mode` pair.

- A single radio-card selector (the shared `RadioCardGroup` primitive, rendered directly) offers exactly four mutually-exclusive options: `global`, `restricted`, `item`, and `knowledge`.
  The control reaches that primitive with no `ResolutionModeCard` wrapper; its four options and its `.fabricate-option-cards` face are unchanged.
  Each option carries a label and description; exactly one mode is active for the whole system.
- **Alchemy relabel (reveal-not-gate).** When `resolutionMode === "alchemy"` the card keys a `$derived` option set that renders the `restricted` option as "Manual (GM-granted access)" and rewords the item/knowledge/global descriptions from _gating_ to _reveal_ language (per `recipe-visibility`), because brewing is never gated by visibility.
  A non-alchemy system renders "Restricted" with gating language.
  The STORED enum value is unchanged in both (`restricted` stays `restricted` — no new enum value and no migration), so the Access tab (shown for `visibilityMode === "restricted"`) stays reachable to author the per-recipe grant.
- Selecting an option live-applies it through `setVisibilityMode(mode)`, which persists `visibilityMode` and refreshes; the change is non-destructive (migrates no recipes) and there is no separate save action.
- Per-recipe-item use and learn caps are NOT authored here — each recipe item's caps live on its own Books & Scrolls item page (see Books & Scrolls Surface).
- Legacy note: the standalone `SystemRecipeVisibilityCard` that authored `listMode` / `knowledge.mode` / `dragDropEnabled` through `saveVisibilityConfig` is retired from the rendered UI; those legacy fields are now derived and read-only fallbacks (the runtime still honours `knowledge.learn.dragDropEnabled` where present).

### Recipe Item Definition Controls

The GM admin must expose a recipe-item management surface for the selected crafting system.

Capabilities:

- Add recipe item definitions from world or compendium Items by drag/drop only
- Remove recipe item definitions
- Show source-linked name and image preview
- Warn when a recipe item definition's source item no longer resolves

Tool creation, Tool source replacement, and Recipe Item source replacement use the same drag-only Item drop-zone primitive.
It resolves the UUID from Foundry V13 Document drag data through awaited `fromUuid` before mutating state, accepts only a resolved `Item` document, and rejects missing, malformed, Folder, Actor, and compendium-index-only results without changing the current source or draft.
The drop zone has no click-to-browse action, picker, shortcut list, select control, button role, or keyboard-operability claim.
Existing Component identity replacement surfaces are not Item-source drop zones and retain their Component-specific interaction contract.

Recipe item definitions are distinct from components:

- adding a recipe item definition must not add or require a component entry
- selecting a recipe item for knowledge gating must not require importing that item into the component library

When `visibilityMode === "global"` (or a legacy `listMode === "global"`), no per-recipe player allow-list controls are shown.
Visibility and learning semantics are defined in `recipe-visibility/spec.md`.

## System Overview

The manager exposes a GM-only **System Overview** page as the first navigation-rail item,
immediately before `Components`.
It is an always-available implemented route for any selected system —
not an experimental-gated feature and not a disabled placeholder.
The whole crafting-manager admin is GM-scoped, so the page and its banner are GM-only by construction.

The System Overview page is a full-width tabbed shell mirroring the environment editor's full-width tab pattern.
A full-width tab bar (`role="tablist"`, with `role="tab"` buttons and badge support) sits above a bounded, scrollable workspace.
The page has two tabs: **Settings** (the system settings form, the default-selected tab) and **Validation** (the kind-grouped validation issue list).
The shared right inspector is skipped for this full-width page, exactly as it is for the environment editor.
Selecting a different system, or opening the page from the rail, resets the active tab to Settings.

The renamed rail item uses the validation clipboard icon (`fas fa-clipboard-check`).
There is no separate standalone Overview rail item; the validation list lives on the Validation tab.
The rail item SHALL surface a count badge with the number of open critical-plus-warning issues when greater than zero.
In an iterative system the same report is also offered as the Crafting Validation entry; that entry's badge counts blocking issues only, whereas the Systems item counts critical plus warning.

### Settings Tab

The default-selected Settings tab renders the system settings form (identity, optional features, and character modifiers) unchanged.
The currency configuration is no longer part of it: only the Currency participation toggle remains, in the Optional features section, and the ladder is authored under World > Currency.
It writes through the existing admin-store persistence and confirmation flows.
Recipe resolution mode, salvage resolution mode, and the Recipe Visibility card moved to the Crafting group's Settings page (`crafting-settings`); the System Overview Settings tab no longer renders them.

The identity card's **Save details** control SHALL be preceded (in DOM order) by an `Unsaved` chip (`.manager-chip.is-warning.is-action`, `FABRICATE.Admin.Manager.SystemEdit.Dirty`) shown whenever the Name or Description input differs from the persisted `selectedSystem.name` / `selectedSystem.description`, and cleared when the values match — naturally, after Save persists and the projection re-publishes.
The identity card SHALL carry an `ArtPicker` for the system's picture (`CraftingSystem.img`), opened through Foundry's file picker, with a Clear action under filled art that returns the system to its glyph.
The picture is part of the identity draft: it lights the `Unsaved` chip, is written by Save details and the route-exit Save, and is reverted by Discard.
The systems browser row SHALL draw the picture in its identity tile and fall back to the layer glyph when the system has none or the image fails to load.

#### Scenario: A picked picture is saved or discarded with the identity draft

- **WHEN** a GM picks a picture in the settings identity card
- **THEN** the `Unsaved` chip appears, Save details writes the picked path, and Discard on navigate restores the saved picture or the empty slot

#### Scenario: Clearing returns the system to its glyph

- **WHEN** a GM clears a saved picture and saves
- **THEN** the system stores no `img` and its browser row draws the glyph

The Name / Description inputs SHALL seed from the persisted system on system-identity change only, so a two-phase or otherwise unrelated `viewState` re-publish of the same system does not overwrite un-saved edits.
As a consequence, a concurrent external edit to the same open system is not merged into the open form and is overwritten on Save (last-writer-wins), matching the manager's staged-draft model for recipes, components, and essences.
The identity sub-form (Name + Description only) SHALL participate in the Manager confirm-discard route-exit chain as a `system-details` kind, evaluated after the tools tail of the cascade: navigating away from, or switching systems on, a dirty details form prompts the standard three-way Save / Discard / Keep-editing dialog — Save persists the pending name and description before navigating, Discard reverts the inputs and proceeds, Keep-editing stays.
A navigation that re-enters the System Overview page on the same system (the validation-blocker link, or re-selecting the already-selected system) SHALL NOT prompt, because the form stays mounted and its pending edit survives.
The optional-features toggles (the Currency participation toggle included) and the character-modifier / prerequisite cards on the same tab live-apply through the store and stage no draft, so they do not participate in this guard.

The Settings tab additionally renders a **Character prerequisites** card (`CharacterPrerequisitesCard`) — the WORLD library of reusable pass/fail conditions the GM attaches to a book/scroll to gate who may learn its recipes and to a Tool to gate who may wield it (behaviour in `recipe-visibility` and `data-models` -> Tool).
It edits a world record on a page framed as settings for the SELECTED crafting system, which is the one place in the Manager where those two scopes meet.
That is a deliberate interim state, and it is made honest in place rather than left implicit: the card header SHALL carry a neutral scope chip reading "every system" — the World rail's own wording, so the two surfaces say one thing — the hint SHALL state that the library is shared by every crafting system, and delete SHALL confirm, naming the cross-system reach, because an unconfirmed one-click delete whose blast radius is every system is not a recoverable mistake.
The **Modifiers** card on the same tab SHALL carry the identical treatment, for the identical reason.
Both chips go away when the follow-up change relocates the two editors to their own World route.
It is an accordion list (one entry expanded at a time): each collapsed row shows the entry name and a live `@path op value` preview, and the expanded body edits the name, then the property `path` (rendered with a leading `@` affordance), an operator dropdown (the nine `CharacterPrerequisite.op` tokens), and a `value` field that is hidden for the valueless operators (`is true` / `is false` / `exists`).
Add, delete, and an opt-in **Seed presets** action (enabled only for `dnd5e` / `pf2e` worlds, disabled with an explanatory tooltip otherwise) mirror the gathering character-modifier card's affordances.
Each control live-applies through the admin store (`addCharacterPrerequisite` / `updateCharacterPrerequisite` / `deleteCharacterPrerequisite` / `seedCharacterPrerequisitePresetsForSystem`), staging no dirty draft.
None of those actions takes a crafting-system id and none may early-return on an unselected system: the library they write is world scope, so a system-scoped guard would silently drop the edit.

### Settings-List Ergonomics

Three Manager library lists — **Character modifiers** and **Character prerequisites** on System Settings, and **Currency units** on the World > Currency route — share a set of ergonomic affordances.
The Currency-units list moved out of System Settings with the rest of the currency editor, and the shared contract follows it: the ergonomics are a property of the list, not of the page it sits on.
All three edit WORLD records (the other two's data is world scope, though not yet their editors), so the shared contract additionally covers SCOPE DISCLOSURE: a list editing a world record from a system-framed page SHALL say so on its header and in its delete confirmation, and one editing it from a World route needs neither, because the route already said it.

The Character-modifiers list SHALL render as a compact summary-row accordion mirroring the Character-prerequisites card: each collapsed row is one line — a chevron, the modifier's icon, its label, and its expression shown inline with the leading `@` sigil stripped for a cleaner read — with the row actions (copy, delete) to the right; activating the summary expands the row to the editor (Icon, Label, Expression).
The Character-modifier editor SHALL edit its `icon` with the shared pop-over `IconPicker` (the same control the Currency-unit and Character-prerequisite editors use), not a raw icon-class text input; a modifier with no explicit icon falls back to `fa-solid fa-user`.
The editor's Expression field keeps the raw stored value (including any leading `@`); only the collapsed summary strips the sigil for display.

Each of the two SYSTEM SETTINGS list cards SHALL render a whole-section collapse toggle in its header: a `<button aria-expanded aria-controls>` with a chevron affordance that hides or reveals the section body (the list and its controls) while leaving the card header visible.
The collapse state is session-local (in-memory) — preserved across store refreshes and never persisted — and is one collapse Set for the page, reset when a different system is selected.
The World Currency card SHALL NOT render one.
A collapse toggle earns its place by yielding space to the siblings below it; as a whole route the currency card has no siblings, so the same control would only hide the page and leave a bare header row.
It is distinct from the Character-prerequisites card's per-item accordion (which opens one entry at a time); a section may be collapsed independently of which entry, if any, is open.

Each Character-modifier row SHALL offer a row-level **Copy to prerequisites** action, and — only when `features.gathering` is enabled — each Character-prerequisite row SHALL offer a **Copy to modifiers** action.
A copy adds a fresh entry into the destination store via that store's normalizing add op (never a shared mutation, and never carrying the source `id`), mapping `label`↔`name` and `icon`↔`icon` cleanly and transforming the roll `expression`↔`path` by stripping or re-adding a single leading `@` (faithful for a bare `@path`; a compound roll formula yields a path the GM must correct).
The pass/fail `op`/`value` and the roll math have no counterpart on the other side and are dropped; the copy defaults a new prerequisite to the `gte` operator with a null value.
On copy the destination card SHALL open the new entry in edit mode and a polite `aria-live` region SHALL announce that the name and icon were copied and the condition still needs setting, so the dropped logic is a visible gap rather than a silent loss.

Each row of all three lists SHALL offer keyboard-accessible **Move up** / **Move down** chevron `<button>`s, disabled at the ends, that reorder the list by one position through a single index-based store op (`reorderGatheringCharacterModifier` / `reorderCharacterPrerequisite` / `reorderCurrencyUnit`), with the new position announced through a polite `aria-live` region.
No new persisted field backs the order: array order IS the persisted order, so each op rewrites the list array in place and saves through that list's existing whole-payload path (the gathering config for modifiers, `updateSystem` for prerequisites, and the world `currencyConfig` setting through `CurrencyConfigStore` for currency units), and the order-preserving normalizers round-trip it.
`reorderCurrencyUnit(fromIndex, toIndex)` takes NO `systemId`: there is exactly one world ladder to reorder, so the parameter the per-system era carried has been removed rather than defaulted.
The provider-managed (read-only) currency-unit list carries no reorder controls, because the selected provider owns its denomination order.

### Validation Tab

The Validation tab renders the derived system-validation report
(`evaluateSystemValidation`, defined in `data-models`) for the selected system.
The report is a computed view assembled by the admin store from the system's recipes, environments, and components;
nothing is persisted on the `CraftingSystem`.
The Validation tab and the Crafting Validation route render the report through `EditorValidationSurface`,
a verdict in the system's name, then the passing, warning and blocking counts, then the groups described below.
The tab also carries danger and warning badges in the tab bar reflecting the open critical and warning counts.

Issues are grouped by their `kind` —
`system` (system blockers), `recipe`, `environment`, `task`, `event`, and `salvage` —
except that a `system` issue whose `entityKind` is `counter` or `action` is grouped as `Counters` or `Actions`,
`iterativeSessionSupplyInvalid` as `Sessions` with no link,
a status or Action Adjustment issue as `Statuses and adjustments`, and an every-session or circumstance issue as `Sessions`.
Only status, every-session and Action Adjustment rows link to the Sessions screen.
The order is system blockers, Counters, Actions, Sessions, `Statuses and adjustments`, then the rest, so the system blockers surface first.
A group with no issue renders as a passing group, so a GM sees what was checked:
an iterative system answers for system blockers, Counters, Actions, Sessions, `Statuses and adjustments` and Recipes, and any other system for system blockers and Recipes.
Either adds the gathering environment, task and event groups when its `gathering` feature is on and the salvage group when its `salvage` feature is on.
An issue whose kind is none of the above is drawn under an `Other` group, only when it has issues.
Each issue renders one row carrying the offending entity's name, the issue message and a status pill
(blocking for `critical`, warning otherwise), with blocking rows sorting above warnings inside a group.
The tiles count `critical` rows as blocking, `warning` rows as warnings and passing groups as passing; an `info` row is drawn as a warning but not counted, matching the tab and nav badges.
The verdict names the system and reads, in order:
blocking (`{system} isn’t ready: {n} blocking issue(s)`), whose subtitle says players cannot use the system only when the report's `blocksSystem` is true and otherwise "Fix the blocking issues so players can use what they affect.";
warnings (`{system} is ready, with {n} warning(s)`); else `{system} is ready to use`, "Nothing is blocking players from this system.".

Every non-`system` row deep-links to the editor that owns the entity,
reusing the manager's existing selection helpers
(recipe issues open the recipe editor, environment/task/event issues open the environment editor,
and salvage issues open the component editor).
A Counters row links to "Open counter", the Counters screen with that counter expanded, and an Actions row links to "Open action", that Crafting Action's editor.
The `system` kind is the overview itself and carries no deep-link button, so a `system` issue with no counter or action entity, including a library newer than this build, stays under the system blockers with no link.
No iterative issue sets `blocksSystem`.
Each iterative readiness code renders its own localized sentence from one exported code-to-key map shared with the recipe issues of the same codes, and falls back to the issue's own `message`.
When there are no issues, every checked group is passing and the verdict reads that the system is ready to use.

When the report's `blocksSystem` is true,
the Validation tab renders a full-width `role="note"` callout above the surface explaining that players cannot see or use any of the system's recipes until the blocker is resolved.

### System-Blocker Banner

When the selected system's report has `blocksSystem === true`,
the System Overview page's Settings tab SHALL render a non-blocking warning `Notice` in the notice stacking region above the identity card.
The notice is GM-only, explains that the system is blocked from player visibility, and its action links to the Validation tab.
Activating that action switches the page to the Validation tab in place.
It is not shown when `blocksSystem` is false.

## Item Sheets

Fabricate no longer adds an item-sheet header learn control.
The former control (`ItemSheetRecipeLearnControl.js`) was removed; manual recipe learning is wired exclusively through the player **Inventory** surface — the book detail's learn affordances call `game.fabricate.learnRecipeFromInventory`, gated by `InventoryListingBuilder` (see §Books & Scrolls learning and `recipe-visibility/spec.md`).
The learning flow itself (confirmation prompt, `consumeOnLearn` / `destroyWhenSpent` item removal, per-actor `learnedRecipes` write) is unchanged; only its invocation surface moved.

## Items Tab

Capabilities:

- Add managed items from world or compendium.
- Bulk-add managed items by dropping a Folder or a whole compendium onto the import zone.
  Folder
  drops are accepted from both the world Items directory and a compendium directory, and expand to
  every contained Item including nested subfolders; a compendium folder's items are resolved from
  the pack index entries.
- On the Component Rules route, the list region beneath the toolbar, including its empty state, accepts every drop the import zone accepts and hands it to the same import flow.
  The toolbar and pager do not accept a drop, and the list region shows the drop-active state while a drag is over it.
- On the Component Rules route, the inspector's `Salvage in {system}` note states the component's salvage rules.
  In a `routed` system it counts the component's result sets ("3 result sets") and states a DC only where the routed check has one: a relative check states its anchor DC, shifted by the component's own override, and a fixed-range check states none.
  In the other modes it counts the ordered results of the component's first result group, and states the component's difficulty.
- Folder-aware categorization on bulk import: a folder drop, an in-pack-folder drop, or a
  whole-compendium drop that contains at least one item-bearing folder opens a mapping step before
  the import commits.
  The step lists each detected folder (the dropped folder plus every nested subfolder) with its item
  count, and lets the GM assign a category and/or tags per folder, inline-create a category (reusing
  the shared vocabulary model), or skip a folder.
  Tags are assigned from the existing vocabulary only; a new tag is created in the Tags & Categories
  screen, not inline at import.
  Category assignment is single-valued and OVERWRITES the imported default; tag assignment is additive
  (union).
  A "match-by-name" toggle, ON by default, pre-fills each folder's row when the folder name matches an
  existing category (case-insensitive) and/or tag (lowercased), applying each axis independently.
  The primary action imports the non-skipped folders' items and applies each folder's mapping to that
  freshly imported component set; the item count updates live as folders are skipped, and a skipped
  folder's items are not imported.
  A single-item drop is unchanged, a folderless drop falls back to the one-shot import, and a
  compendium-directory folder that groups packs (not items) is skipped with a notice.
- Remove managed items.
- Edit managed item tags (if enabled).
- Edit managed item essences (if enabled).
- Edit managed item difficulty: the component editor's body exposes an editable
  progressive-difficulty stepper, titled "This component's Progressive DC".
  It is shown when the system is progressive on any axis that reads component difficulty — crafting resolution mode, salvage resolution mode, or the system's Gathering Resolution Mode.
  The read-only badge on the components-browser row and the browser's bulk-edit progressive-DC section obey the same condition, so all three appear together.
  It accepts an integer from 0 to 35; zero clears the value.
  The stepper is staged into the component editor's draft and persisted with the rest of the edit on Save (not written on change), contributing to the editor's dirty state and unsaved-changes guard.
- Replace associated source item by drag/drop.

Component import warnings:

- When a single component import or replace-source operation falls back because the dropped Item's recorded canonical source UUID no longer resolves, the GM manager UI warns that the original source link is broken and that Fabricate used the live dropped Item UUID instead, naming the affected item and UUIDs.
- When a folder or compendium pack import falls back for one or more Items, the GM manager UI emits one summary warning with the number of affected Items, rather than one warning per Item.
- When an import's World Component registration could not be written, the single-item drop, the pack drop, the folder drop, the mapping commit and the Compendium Directory action each emit one warning per import run, saying that the items were imported, that the world Component catalogue could not be updated, and that importing them again adds them to it (`data-models/spec.md` `## Component` requirement 12c).
- When a pack drop, a folder drop or a folder-mapping commit fails with an error, the GM manager UI emits one warning that the import could not finish, in addition to any catalogue-registration warning, and logs the error to the console, so such a drop never fails without a notice.

## Essences Tab

Only shown when essences are enabled.

**IDENTITY IS NOT AUTHORED AT SYSTEM SCOPE.**
An essence's name, glyph, colour and description belong to its WORLD record, which every crafting system holding the essence resolves the same one of, so the system-scope Essence Rules editor renders no control that writes them — see `ui-world-scope/spec.md` `## GM World Essence Screens` requirement 10.
The identity capabilities below are the WORLD essence entry editor's, and the system-scope route reaches them only through that editor.
No system-scope create exists: the world Essence Catalogue's `+ New essence` is the only create, and every system-scope write of an essence row registers its world identity at the save chokepoint (`data-models/spec.md` -> Scoped Entity Definitions requirement 17).
The one surface at system scope that still authors identity is the three-tab editor rendered where the world corpus cannot answer for the essence, whose in-system record is then the only record readable and which therefore has no shared definition to contradict.

Capabilities:

- Browse essence definitions, add a world essence to this system and delete one from it, with no system-scope create or duplicate (`ui-world-scope/spec.md` `## GM World Essence Screens` requirement 13); edit an essence's PER-SYSTEM rules in the system-scope editor and its SHARED identity in the world essence entry editor.
- Set a FontAwesome icon for an essence (or fall-back to the default, `fas fa-mortar-pestle`)
- Set an optional colour for an essence, chosen from the shared token palette with custom hex entry disabled.
  The palette is the whole vocabulary because a free hex cannot be guaranteed legible across all seven themes; leaving the colour unset is a first-class state that renders the essence in the theme accent.
  The editor renders that palette INLINE and offers an explicit No-colour cell, so unset is reachable from the palette itself rather than only through a separate Clear control.
  Colour names are localized under the shared `FABRICATE.Admin.Manager.Colour.Token.*` namespace, because the same palette also serves the environments biome picker and the character-modifier picker.
- Set optional source component identity by picker/drag-drop only when effect transfer is enabled.
  The source component may in turn expose a source item UUID.
- Set an optional essence property macro by dropping a Macro, only when `features.propertyMacros === true`.
  The drop is refused when the macro's own type is not `script`, and the refusal is reported on the editing surface.
- In Manager, the Essences left-nav item is a real route, not a disabled placeholder, whenever the selected system has `features.essences === true`.
- Manager shows component usage evidence for essence definitions and shows source-link state only when `features.effectTransfer === true`.
- Manager states component usage and recipe usage as two SEPARATE counts, because they answer different questions: components CARRY an essence and recipes REQUIRE it, and deleting the essence strips it from every carrier and rewrites every referencing recipe.
- Manager does not allow inline editing on the browse essences page, with one exception.
  The row's enable/disable toggle is a distinct localized named hit target, mirroring the Tools Tab's row switch; activating it neither selects the row nor opens the editor.
  Every other row edit still opens the dedicated edit essence view.
- An essence's colour is carried by its tinted medallion and by every chip that spells the essence's own name, and is NOT restated as a colour-token display name anywhere it stands beside such a tile.
  A maintained display name per theme colour is upkeep with no reader on a row, a grid card, an inspector hero, or a live-preview identity block.
  The editor's palette caption is the one exception and keeps its name: there the name labels the swatch the GM is choosing, and the No-colour cell has no tile to speak for it.
- The essence library offers a list and a grid presentation of the same rows.
  The grid card carries the same state vocabulary as the list row — the Disabled marker, the capability markers and the usage counts — because a presentation toggle must not silently remove state.
  Its usage counts AGREE WITH THEIR NUMBER: each has a singular sibling key, so a card carrying one component reads `1 component` rather than `1 components`, and the same pair serves the inspector's usage row.
  In the grid card the capability markers sit in a header row beside the medallion rather than beside the usage counts, so the icon and what it can do read together; in the list row they stay in the trailing cluster and are NOT moved.
  Row actions are list-only; grid selection routes through the inspector.
- The grid card lays out as a FIXED vertical stack — a header pairing the medallion with the capability markers, then the name, then the description, then the usage counts — and every growable part states its own ceiling so the same element lands at the same vertical offset in every card and every card in a row is the same height.
  The name truncates to one line with an ellipsis and keeps its full text as a title; the description keeps a fixed line clamp AND reserves that height even when it is shorter, so the usage counts beneath it are always at the same offset; and neither the name row nor the capability run wraps.
  That equality is also structural rather than incidental: the grid stretches its cards, and the card carries NO margin, because Foundry core gives every `<li>` a bottom margin and exempts the last child, and a stretched grid sizes an item's margin box to its row — so the last card in the list would otherwise silently take its siblings' margin as extra height.
  Equal height within a row does not cover a name that wraps, because every card in that row grows with it, which is why the name and description are bounded above.
- An essence's linked active-effect source and linked property macro are presented exactly as the Tool Studio presents a linked Item: ONE card, carrying the linked document's image, its name, an instructional sub-line, and its actions as a grouped icon pair.
  The property macro card shows the linked macro's current name, so renaming the Macro updates it while the link stays by uuid, and a deleted Macro reads missing.
  The card is itself the drop target, so no second drop prompt renders beneath it — a card and a zone side by side state the same affordance twice.
  A sub-line states what the GM can do with the card; it never restates the card's own title or the raw uuid, which is what a copy-uuid action is for.
  The essence source's UNLINKED state keeps the drop-or-pick control, because an essence source is an in-system managed component and the pick half is the only route to that list.
  The presentation toggle renders through `ViewToggle`, the shared segmented control's icon-only form over the closed list and grid pair, because a list glyph and a grid glyph ARE the two layouts.
- A browser row that leads with the 40px medallion states selection as the accent ring alone and drops the inset left bar, which would otherwise bite into the medallion; the essence row is one of them, and on its grid card a left bar is not even the correct axis.
- A browser that supports bulk selection states the ticked-row treatment through the one shared rule every such browser joins, so the state looks identical in every studio.
  A studio that writes the ticked class without joining that rule renders a ticked row indistinguishable from an unticked one, which is a defect rather than an omission.
- The essence library's search, filters, sort, presentation and page position survive a round trip through the essence editor.
- The essence library initially inspects the first adopted member in the rendered sorted, filtered and paginated list when its selected id is empty or no longer names a current member.
  A valid adopted-member selection survives sorting, filtering, paging and an editor round trip even while its row is temporarily absent from the rendered page.
  Empty results select nothing, and rows shown only through `All world essences` are never automatically selected.
- Manager essence icon editing uses a pop-over icon picker instead of requiring raw icon class entry.
  The editor's icon control is one column: the preview tile fills that column's width and the picker and its reset sit inside the same edge, so no control overhangs the tile it belongs to.
  The tile's glyph is sized for the tile rather than inheriting the shared row-medallion glyph size, which reads as a speck at editor scale.
- The System Essence Rules toolbar carries ONE filter — the membership pair — beside the search field, and no status segment and no source-state select.
  Both were removed because the row already states its own enabled state as a pill and its own source breakage in the summary line, the search box reads the source name, and the sort key groups by enabled-ness; a second and a third way to narrow a six-row list is chrome the reference does not draw.
  The presentation toggle is NOT a filter and stays, because it is the only route to the grid above.
- Manager hides source columns, source inspector sections, source warnings, and source edit controls unless `features.effectTransfer === true`.
  The essence editor's behaviour tab — `Essence rules` in the system-scope editor, `On craft` in the three-tab editor rendered where the world corpus cannot answer — gates its Active effect source section on `features.effectTransfer` and its macro section on `features.propertyMacros`.
  With BOTH off the tab renders an explanatory empty state naming the two settings, never an empty tab.
- A disabled essence's On-craft sections and behaviour list render the SUPPRESSION rather than omitting the behaviour.
  Each configured section keeps its linked card and states that nothing it carries reaches a crafted result, because suppression is a state on the section rather than a removal.
- Manager allows essence deletion regardless of component usage: deletion is WARNED, not BLOCKED, because the cascade strips the essence from every carrying component and rewrites every referencing recipe.
  No delete is refused, and no set member is skipped, on account of the components carrying the essence, and the browser row shows the component count plainly with no delete-blocked marker.
  Both delete forms state their impact before the GM commits.
  The single delete's confirmation states how many components the essence is removed from and how many recipes are rewritten, worded in the FUTURE because the essence still exists as the GM reads it.
  Each consequence figure is gated on its own count, so the commonest single delete of all — carried by no component and required by no recipe — states neither nought.
- A set delete states its impact before it is armed, and recomputes it when the selection changes.
  The statement reports how many essence definitions will be deleted, how many components carry one or more of the SELECTED essences, and how many recipes will be rewritten.
  The component number is counted over the whole selection as a DISTINCT-carrier union: a component carrying two selected essences counts once, because the cascade strips it in one pass, so the copy says "one or more of the selected essences" rather than a per-essence sum.
  The two carrier numbers are counts of DISTINCT carriers, so neither exceeds what the cascade will touch.
  A carrier number of zero is omitted rather than stated as zero; the essence count always renders, because the impact statement is what the armed confirmation is paired with and a card stating nothing has lost that pairing.
- The set delete uses the two-step armed confirmation rather than a modal dialog.
  This is a deliberate exception to the reserved-for-bulk-actions dialog rule, and it is paired with the impact statement above.
- Manager source-state language is `linked`, `missing`, `stale`, and `none`; stale source evidence must remain readable until the GM clears or repairs it.
- A disabled essence is withheld from every ADD-NEW offer list and from nothing else.
  Wherever it is already referenced — a component quantity, a recipe ingredient option — it stays rendered, marked, and clearable, because the surface that authored a value must remain the surface that can remove it.
  Residual, recorded: the component bulk-edit panel's essences axis is a whole-map replacement, so applying that axis over a selection still rewrites every carrier's map from the staged grid.

## Tools Tab

The selected-system `Tools` rail item is a top-level entry rendered between `Essences` and `Gathering` (see Manager Shell).
It manages the system's single canonical Tool library (`system.tools`).

The Tools surface is a Tool Studio with a top-level library route and a focused `tool-edit` route.
There is no Tool Kind field, filter, selector, pill, icon taxonomy, or persisted Kind value on either route.

The library uses the Manager three-column shell at `210px | 1fr | 340px`.
It owns the sole system-breakage-authority card above search, with self-describing `toolSpecific` and `checkDriven` options; changing authority persists live and never erases the inactive per-Tool settings.
The center library accepts no Item drop.
Creating a Tool from an Item is a WORLD-scope act and its drop zone lives on the World Tools Catalogue, because a Tool's identity is one world record that every crafting system adopts rather than a per-system copy.
That zone rejects non-Items and snapshots the source Item's name, image and description.
A drop whose source Item is already named by a world Tool - through any of that record's source references - resolves to that record and opens it rather than creating a second one, and states which record it landed on and whether that record is disabled at world scope.
A drop no world Tool names creates one with a durable id of its own that references the source Item by uuid, so one game-world Item is one world record.
Each Tool row shows its linked image, display name, enabled state, breakage summary, and validation state.
The right inspector presents the selected Tool's identity and description followed by four headed card sections for breakage mode, on-break action, character prerequisites, and check bonus.
The Tool editor's own rail states five regions in a fixed order: how the Tool behaves, its effective rules, how players see one copy of it, a per-actor preview, and what requires it in this system.
The player region shows the Tool's art, its remaining-uses pill and a preview-only `Show as broken` switch whose sentence states what the authored on-break action does to a character's copy; nothing about that switch is stored.
The per-actor preview evaluates the Tool's selected character prerequisites against a chosen actor's prepared roll data through the same AND-semantics helper the crafting engine gates on, and states the gate mode's consequence — unusable, or usable with the check bonus withheld.
The required-for region lists this system's recipes and gathering tasks that reference the Tool, each with its kind, and states its empty case rather than rendering an empty region.
The row and inspector derive `Ready` or `Needs attention` from the canonical `Tool.validate()` result rather than from enabled state or a UI-only approximation; the inspector also exposes the validation issue count.
Both surfaces pair localized text and an icon with their status colour, so the state is neither colour-only nor an internal validation token.
When Tools exist and the current selection is absent or stale, the library selects the first MEMBER row of the rendered page exactly once, reading the membership filter, search term, sort key, sort direction and page slice the GM is actually looking at rather than the unsorted authored array.
It skips unadopted world rows, so a deliberate selection of one is never snapped away from the `Add {tool} to {system}` action that is its only purpose.
The unadopted selection belongs to the crafting system it was made in: on any other system it is not selected, and no `Add {tool} to {system}` action is offered for it there.
A valid current selection is preserved and an empty library emits no selection.
The result list scrolls independently above a full-width pagination footer that remains outside the scrolling region, and that footer's bar renders only for a multi-page result set, so a single page draws no pagination band.

**The membership segment selects the list's COHORT, and the zero state is a fact about that cohort rather than about the system's own Tool array.**
`In this system` lists the Tools this crafting system has adopted.
`All world tools` widens the same list with every world Tool this system holds no rules record for, each drawn as a non-member row whose only action is `Add to system`.
`Overriding` narrows it to the members whose world join reports an overridden section.
The `No Tools yet` panel and its two routes render only when the SELECTED cohort is empty, never when the system's own array is.
A system that has adopted nothing while the world holds Tools is exactly the state that panel's own primary route — `Show the {count} world Tools you can add` — exists to leave, so gating the panel on the system's array makes both that button and the segment beside it change a filter whose result the panel then hides.
That widened cohort is the only route on this screen to a Tool the GM has not adopted, and therefore the only thing the inspector's `Add {tool} to {system}` action can act on: with it unreachable, a GM cannot adopt a world Tool into a system from this screen at all.
A cohort that is non-empty before the search term and empty after it is the FILTERED state, not the zero state.
The foot pager's presence follows the selected cohort, on the same cohort the list draws.

Each row exposes selection through a keyboard-focusable identity target with explicit selected semantics and Enter/Space activation.
Selection, Edit, and enabled toggle are distinct localized named hit targets.
Activating Edit or the toggle does not select or open through the row handler.
The enabled toggle persists live through the same immediate path as Recipe enabling, updating both the focused draft and its baseline without marking an otherwise-clean editor dirty; a newly-created, not-yet-persisted Tool cannot be enabled through this path.

The editor uses `210px | 1fr | 320px` and exposes exactly three tabs: Breakage, Requirements, and Validation.
It authors a crafting system's RULES for a Tool and never that Tool's identity, so it has no Overview tab: the linked Item, the shared display name, the art and the description are the world Tool's, and its header states that in one sentence — `Rules in {system} · identity comes from the world Tool`.
The header owns Back to Tool Rules, a World Tool route to the world record, Save rules, and the dirty-state affordance; there is no footer save bar and no bare `Delete`.
Both navigations render as the same secondary treatment, because they are the same kind of verb — leaving this screen for another — and `Save rules` is the only primary in the cluster.
The World Tool route renders only when the world catalogue actually holds a record for the Tool, because a pre-migration in-system Tool has no world half to open.
The body includes a live behavior preview, while the inspector summarizes identity, effective rules, the player-facing copy, a per-actor preview, and what requires the Tool in this system.
The behaviour preview states where a Tool's check bonus lands for each evaluation, as a benefit: `Adds the dice` · `{expression} to the total`, `Lower is better` · `{expression} to the target`, and `Counts successes` · `moves the threshold {expression}, or adds {expression} dice, as the check routes it`.

Breakage opens with the two per-system facts that are not rules — `Enabled in {system}` and the per-system display-label OVERRIDE — and closes with `Stop using this Tool here`.
The label field states that it overrides the world Tool name in this crafting system only and that blank falls back to it.
The removal callout names the consequence in full — the rules in this system go, the world Tool and every other system are untouched — and its control is the shared armed destructive button rather than a second confirmation dialog.
Removal is TWO writes and both are required: the in-system record is deleted, because while `data-models/spec.md` `## CraftingSystem` requirement 36 holds it is the row the read union answers with, and the world membership record and its overrides go with it.

**The editor DISPLAYS from the read union and SAVES only the sections the membership record marks OVERRIDING.**
Its draft is seeded from `data-models/spec.md` `## Scoped Entity Definitions` requirement 15's read union rather than from the raw in-system array, so every card and every effective-rules row states the value a craft will actually take.
Reading the raw array gave this one screen a second answer to a question the union already answers: `breakage` only appeared to inherit because adoption copied the world value onto the record, and `prerequisites` and `bonus` — which have no such copy — stated the in-system empty over an authored world value, so the rail read `No check bonus` while every craft added the world bonus.
The save is therefore SECTION-AWARE: a section the membership record marks INHERITING is restored from the live in-system record and never persisted from the draft, and every other key — identity, the display-label override, `enabled`, `checkBreakable`, `requirement`, `repairRequirements` — is written from the draft unchanged.
Persisting the draft whole would write the world's answer for an inheriting section onto the in-system record, silently converting that section into an override that stops tracking its world default; the pill, the record's validity and every automated check would all still read correct, so this rule is a correctness rule rather than a presentational one.

Each of the four world-default sections — `breakage`, `onBreak`, `prerequisites` and `bonus` — is drawn as a bordered card whose head states the section, whether this system INHERITS the world Tool's answer or OVERRIDES it, what the world's answer is, and the shared scoped inherit switch that moves between the two.
While a section inherits, the card renders the resolved world value read-only rather than disabled controls, and the switch writes NOTHING to the in-system record in that direction: the union already answers an inheriting section from the world default, so the pill is true without a second write, and making one would mint an override-shaped value under a switch that says there is none.
Flipping a section to OVERRIDING seeds the in-system record from the value that was on screen — the resolved one — so the GM's first keystroke edits the inherited value rather than an older local one the record happened to retain.
A section whose resolved value is absent seeds nothing.
That head's pill states `Inheriting` in the informational colour family and `Overridden` in the warning family, and the Tool Rules list inspector states the same two words the same way, so one model is not read through two vocabularies one click apart.
A Tool the world catalogue has no record of renders no switch, no pill and no removal callout: there is no parent to inherit from and no membership to remove, and its save writes every section from the draft.
Disabled preview rules are titled `No prerequisites to use` and `No check bonus`.
Breakage authors the retained `limitedUses`, `breakageChance`, or `diceExpression` tool-specific configuration, the separate check-driven Breakable/Immune state (`checkBreakable`), and the `destroy`, `flagBroken`, or `replaceWith` action.
The tool-specific mode set the editor PRESENTS is four choices, not three: `Unlimited uses` leads them as a first-class option rather than as an unset state.
`limitedUses` with a null `maxUses` IS the unlimited answer — the rail, the player preview and the library row all already print `Unlimited uses` for it — so a set that omitted it left the state authorable only by absence, and a stepper that defaulted the null to `1` silently converted it.
Picking `Limited uses` therefore seeds `maxUses` at 1 rather than at null, or the choice would return the GM to the option they just left; picking `Unlimited uses` writes the null back; and the stepper renders the stored value with no fallback, because the only case a fallback could fire for is the one the fourth choice now owns.
Each of the four retains its own configuration while another is selected, and `Unlimited uses` configures nothing, so the editor draws neither a configuration block nor the rule that would separate one.
Percentage authoring uses the shared synchronized number-and-range slider primitive also used by Gathering drop chances; Tool breakage supplies its own accessible labels and continuously interpolates across a green, yellow, amber, then red risk scale as the chance increases.
Changing authority or check-driven immunity does not clear the inactive tool-specific configuration or on-break values.
When `checkBreakable` is false under check-driven authority, on-break controls are actually disabled and removed from interaction while their retained values and the explanation remain readable; opacity or `pointer-events` alone is insufficient.

`flagBroken` authors zero or more Recipe-compatible repair `IngredientGroup`s with the shared AND-groups/OR-options interaction model and Component, Tag, Essence, and Currency match types.
`replaceWith` authors exactly one managed Component target through a full-width shared searchable popover card.
The Tool Studio does not create or edit direct Item targets; legacy direct Item discriminators remain readable and executable at runtime until the GM deliberately replaces them with a managed Component target.
Requirements selects ids from the WORLD character-prerequisite library, the `bonus | usability` gate mode, and the enabled check bonus without embedding prerequisite definitions in the Tool.
Its empty state SHALL say the library is empty for the WORLD rather than for this system, and a Tool save SHALL preserve the selected ids: `upsertTool` derives the same Valid Id Basis `_normalizeSystem` does, so a save on a world whose library cannot be vouched for prunes nothing rather than silently clearing the gate.
The check bonus is PICKED from the world modifier library and never typed: the section offers a single-select list of `characterLibraries.modifiers[]` and writes the chosen entry's expression to `bonus.expression`, which stays a string.
Selection is resolved BY EXPRESSION rather than by entry id, because a stored expression does not record which entry produced it, so where two entries carry the same expression the first is the selected one.
An expression the library does not contain keeps its own row at the head of the list, selected and labelled as set by hand, so a value authored under the retired free-text field is neither highlighted as nothing nor dropped on the next save.
An empty library states the same absence sentence the prerequisite list states, naming where modifiers are authored, and renders no list frame around nothing.
Both scopes — the world Tool entry and the system Tool rules editor — render that one section from one component.
At SYSTEM scope the Requirements card opens with an informational strip naming the crafting system whose rules these are and saying that each section follows the world Tool until this screen overrides it, which is the one element distinguishing the two scopes' otherwise identical card.
The world Tool entry has no such scope to name and draws no strip; the sentence is resolved by the caller rather than composed inside the shared section.
Validation uses the Recipe editor's grouped summary-and-checklist surface, lists every failing model check under stable Breakage and Requirements headings, exposes the first failure for focus, and reports an all-clear state that is not color-only.
It carries NO identity check: a missing game-world Item is the world Tool's defect and no control on this screen can clear it, so it is stated as a routed notice naming the world Tool and it never counts toward the blocking total or the tab badge.
The domain still refuses the save, and the notice says so rather than implying the record can be saved as it stands.

Leaving a dirty `tool-edit` route through Back, rail or breadcrumb navigation, a system-scope change, another Tool selection, or application close invokes the standard DialogV2 Save / Discard / Keep editing guard.
Save proceeds only after successful validation and persistence.
Invalid or failed Save keeps the same Tool mounted, opens Validation, and focuses or exposes the first failing check.
The Validation tab projects domain failures onto stable localized categories and never renders raw field paths, exception messages, adapter details, or other internal error text.
Save, delete, and enabled-toggle failures likewise emit only their localized operation-specific message; raw caught errors may remain internal state for control flow but never become notification copy.
Discard restores the baseline before navigation, while Keep editing preserves the draft and focus.
Re-entering the same Tool does not prompt.
Stopping use of the Tool in this system is armed at its own control rather than confirmed by a separate DialogV2; successful removal returns to the library without a second dirty prompt.
`Delete`, which destroys the Tool itself, belongs to the world Tool entry.

Every uppercase eyebrow on these two routes takes its type from the manager's one shared kicker class, except a `Field` caption, which takes it from the primitive's own kicker rule; and no component on them restates that type in its own scoped block.
The same holds for a card's surface fill, which comes from the route's surface ladder in the global sheet.
Both are correctness rules rather than tidiness: the global sheet is imported at `layer(modules)` while a component's scoped block is injected unlayered, so a local declaration silently discards the shared rule for that property at any specificity, and the shared value can then be corrected without the screen moving.
The two breakage configuration labels — `Uses per copy` and `Break chance per use` — are NOT eyebrows and carry no kicker: each names the control on its own row and is drawn as a sentence-case title in the body ink.

Tabs expose `tablist`, `tab`, and `tabpanel` relationships with selected/error state that is not color-only.
Item creation/drop targets and every icon-only unlink, remove, and menu control have button semantics and localized accessible names.
The Tool editor's sole identity/action header spans the complete Tool shell above the rail, editor, and preview.
Tool routes suppress the generic system status ribbon and generic edit heading so they do not precede the Tool content.
At product-root widths of `832px` and wider, the library preserves `210px | minmax(0, 1fr) | 340px` and the editor preserves `210px | minmax(0, 1fr) | 320px`; center workspace and inspector own vertical scrolling with `min-width: 0` and `min-height: 0`.
Only below `832px` do rail, main, and inspector stack in reading order with max-content rows, the body becoming the single vertical scroller while the bounded rail remains independently scrollable and main/inspector overflow becomes visible.
At `680px` and below, header actions and tab/action clusters wrap without overlap, and Back, World Tool, Save, validation state, replacement controls, and repair-row actions remain visible and reachable.

## Recipes Tab

The recipe **library** for the selected crafting system: a filter bar, collapsible category groups, rich card rows, and a persistent inspector in the shared manager inspector column.

The library renders **one** page header, and the shell owns it (breadcrumb, screen title, subtitle, Create).
The library does not render a page header of its own.

Rows are **cards, not table columns**.
A card row has no columns, so the list is a real list (`ul` / `li`, `role="list"`), not a table/row/cell structure with column headers.
Each row shows the recipe's image medallion (the recipe's own image, resolved through `resolveRecipeImage`, falling back to `DEFAULT_RECIPE_IMAGE` — never a containing book's artwork), its name, its authoring-state pills, a one-line description, an I/O readout, a check pill, a lock toggle, a keyboard-reachable on/off toggle, an `Edit` pencil, and a bulk-selection control.

The row's on/off toggle carries **no On/Off text**.
The track colour is the state, its `aria-label` names the state for assistive tech, and the `Disabled` pill states it in words — a third copy on every row only crowds the description out.
The label is retained on every other `fabricate-toggle` in the manager, where the switch has no pill beside it.

The row's `Edit` pencil is a **borderless ghost icon** that takes a background on hover.
Delete and Duplicate are preserved capabilities, but they are inspector-only rather than row actions: three bordered buttons beside a bordered lock, a switch and a pill make the row read as a toolbar rather than as a recipe.

Row authoring-state pills — at most one authoring state applies to a row:

- `Disabled` — the GM has switched the recipe off.
- `Locked` — the recipe stays visible to players, but only a GM can craft it.
- `Can't enable` — the activation check would refuse to enable this recipe **and** it is currently off.
  The activation check is the full completeness contract plus the alchemy signature scan, so an incomplete shell, a structurally broken recipe, a dangling essence or tag reference, an unmet resolution-mode requirement and an alchemy signature conflict all qualify.
  The pill, the bulk panel's pre-flight count and the write read that ONE predicate, so no two surfaces can disagree about whether a given recipe is currently enableable.
- `Incomplete` — the same activation blocker on a recipe that is already ON: unfinished or conflicting work a GM should still resolve, but nothing is being refused, because the activation check runs only on a transition into the enabled state.
  `Can't enable` and `Incomplete` read ONE predicate and differ only in whether the recipe is currently off.

The **I/O readout** always shows the ingredient count (`N in`).
It shows an output item count (`N out`) **only** in the `simple` and `progressive` resolution modes.
In `routedByIngredients`, `routedByCheck` and `alchemy` the results are tier- or set-keyed, so a single "outputs" number does not exist; those modes show the **result-group count** with a routing glyph instead, labelled as groups.
The readout is a phrase, not a numeric, and stays in the UI face — the mono face marks a number, it does not decorate a readout.

The **check pill** resolves the recipe's `checkTierId` against the system check's tiers and shows that tier's DC, falling back to the check's static default DC.
It shows a dynamic-DC pill when the check resolves its DC through a macro and a progressive pill for a progressive system.
Only a summed roll-high check against a fixed DC shows a DC: a fixed roll-under target reads `Target {n}`, a character-value target reads `Character value` in either direction, and a macro-resolved target of either reads `Dynamic target`.
The sort key those pills share with the check DC reads `Check target` whenever any row names a target or character value (with no rows, whenever the system's summed check is not roll-high against a fixed DC), and a character-value row, which has no single number, sorts with the dynamic rows; the editor subline names the same fact.
A counting check's pill reads `{n} successes` (`1 success`) in the mono face — the recipe tier's successes needed, falling back to the pool's own like the engine — and `Dynamic successes` when a macro sets the count; the sort key it shares with the check DC reads `Successes needed` and sorts by that count.
Every pill that carries or stands for a check's difficulty (DC, Target, Character value, successes and their dynamic forms) takes the info tone.
A check is **usable** only when an authored `rollFormula` exists, which is not the same as "checks enabled", and the check-less states are distinct from each other and from the iterative one, and must not be conflated:

- **`By ingredients`** (neutral) — a `routedByIngredients` system with no usable check.
  Results route off the ingredient set that was used, so the recipe resolves with no roll; this is a working configuration.
- **`By roll`** (neutral) — a routed check with fixed outcomes.
  The roll alone picks the outcome, so the check has no DC; the inspector fact and the editor subline read the same, and the row sorts with the dynamic rows.
- **`No check`** (warning) — every other non-iterative mode with no usable check.
  The system cannot roll for this recipe, and a GM must be able to **scan** a library for that, which is why it is a warning that names the condition rather than an em dash.
- **`Per action`** (neutral) — an `iterative` system, whatever its routed check holds, because each Crafting Action rolls the system's crafting check or doesn't and a recipe carries none.

The **filter bar** has three rows.
Row one carries every filter — a name/description search, a status filter (all / on / off), a lock filter (all / unlocked / locked) and a category filter (bare, named by its `aria-label`).
Row two carries the two view controls, separated by a rule: the group-by-category switch and the sort key (name, needs attention, check DC, ingredients, results) plus its direction.
Each view control is titled by an uppercase micro-label that **precedes** it and does not wrap.
Row three carries the active-filter chips and the count.

Every non-default filter surfaces a clearable active-filter chip.
The **count** is quiet right-aligned metadata — not a chip — and reports the page **window** (`1–5 of 12`), because a bare shown/total never tells the GM which page they are on.

Category group headers are `aria-expanded` / `aria-controls` buttons and default to **expanded**, the status and lock filters default to **all**, and the pager's default page size exceeds a typical system's recipe count.
These defaults are load-bearing: a default that hid rows would leave the GM staring at an empty library.
A group header is a tight left cluster — chevron, folder, name, count — not a full-width bar with the count flung to the far edge, which reads as a table header.

The library's view-state — current page, category / status / lock filters, sort key and direction, group-by-category toggle, page size, and per-category collapse state — is **preserved across an editor round-trip**: opening a recipe editor and returning to the library restores the exact page, filters, sort, grouping, and collapsed groups the GM left, rather than resetting them to defaults.
The name/description search term is preserved across that round-trip **and across that round-trip only**.
Navigating out of the library's scope — to any route other than the library and its own detail editor — clears the term, so a filter can never stay applied on a screen that renders no search box for it.
The scope is derived from the same browser↔detail-editor map the manager already uses for a crafting-system scope change, so it cannot drift from it.
This applies identically to the Component Studio's library; the Access surface is its own scope and clears on entry, and it renders its own search box so the cleared term is visible there.
Knowledge, Essences, Tools, Environments, Gathering and Systems keep their own in-screen search, which no other surface reads, so it is unaffected; so is the crafting graph's search, which is scoped to a tab rather than a route.
Returning to the library from outside its scope therefore restores page, filters, sort, grouping and collapse but not the search term, because the search term is the only one of them that was cleared on the way out.
It is cleared because its effect is not confined to the library — an active term also changes counts on screens that render no search box for it, and those controls do not.
A genuine **crafting-system switch** (selecting a different system) resets the vocabulary-scoped filters (category) and the page and collapse position, because a category names a vocabulary the next system does not share, while keeping sort, group-by-category, page size, and the status / lock filters as cross-system preferences; the search term is cleared on a system switch.
When the restored page no longer exists because rows were added or removed while editing, the page index is **clamped** to the last valid page; a restored filter that now matches nothing shows the filtered-empty state with its Clear-filters control rather than being silently dropped.

When "Group by category" is **on**, both GM libraries order the list **category-major before pagination**, so each category occupies a contiguous run of rows across page boundaries — a category larger than the page fills consecutive pages before the next begins, rather than showing an interleaved alphabetical slice on every page.
Category order is the browser's existing group order — components pin the reserved catch-all (`general`) **last**, recipes order it **plain-alphabetically** — with each browser sharing **one** comparator between its group order and its category-major sort, so "page order == rendered group order" is structural.
That category order is **independent of the active sort direction**; only rows **within** a category honour the active sort key and direction.
The non-grouped view is unchanged.

Both GM libraries group the **page**, not the filtered list, so a group header reports **two** numbers whenever they differ: what the group renders, and the category's total across the **filtered** rows (`25 of 282 recipes`).
This holds when a category spans a page boundary — its header reads `N of M` on each page it appears on, `N` being the rows it renders on that page.
Either number alone is a false statement — a count of the page says a 282-strong category holds 25, and a count of the filtered list puts `12 recipes` above the three rows page 2 renders.
A group shown **whole** reports one number (`25 recipes`), never `25 of 25`.
The total counts the filtered rows, so an active search / status / lock / category / essence filter is always respected; a total over the raw roster would be a third wrong number.
Both singulars are localized — `1 recipe` and `1 of 282 recipes`, never `1 recipes`.
The Component Studio's library follows the identical rule.

The category **filter's** own option counts are the one number on this screen deliberately taken over the **unfiltered roster** rather than the filtered rows, and that is a different question rather than a fourth wrong answer.
The filter offers what the GM could switch to, so an option whose count fell to zero as they typed in the search box would withdraw the escape route from an empty result.
Sharing one derivation between it and the group totals is a correctness regression, not a cleanup — the two cohorts must stay distinct even when they are served from one fetch.

Because both libraries page, **expensive per-entity work is scoped to what is on screen**: the rendered page plus the selected entity.
A recipe's execution structure, requirements preview, completeness verdict and authoring body, and a component's linked source document — its resolved description fallback and its `Missing` badge — are prepared for the page's rows and the selected row, never for every definition the filter matched.
What is prepared for the **whole filtered cohort** is everything a GM can act on without the row being on screen: the filter fields, the category totals above, every sort key, and the bulk selection.
The two lists must not be confused in either direction, and each direction fails differently.
A sort key demoted to the page tier renders **name order under the label of the key the GM chose**, silently and with no empty state to notice — so `enableBlocked`, the check DC, the ingredient and result counts and a component's salvage result-group count are all cohort-scoped facts.
A count taken over the page instead of the cohort states that a 282-strong category holds 25, which the `N of M` rule above exists to prevent.
Bulk actions operate on selected ids and cohorts, so `select all N results` selects the whole filtered cohort and an Apply reaches rows the GM has never scrolled to.
Enabling a recipe still refuses exactly the recipes the row pills mark, because the refusal predicate is cohort-scoped like the pills that read it.

Scoping is a matter of WHEN the work happens and never of what the surface reports: a paged library's counts, order, chips, selection and every rendered value are identical to those an unpaged one would show.
The selected entity's inspector stays fully detailed and current, and a GM who never leaves page 1 pays for page 1.
Where the page-scoped work is asynchronous — a component's linked source document is a real document fetch — the row and the inspector first render the stored reading and then **correct in place** as each resolution lands: a component's description settles to its source document's prose, and its source pill settles from the accent origin label it derives from the uuid's shape alone (`Compendium` or `Items Directory`) to the amber `Missing` for a document that has been deleted.
The correction must actually reach every surface reading that entity, and rows keep their identity across it, so nothing remounts and scroll position, focus, the bulk selection and an open inspector or editor all survive.

The **blocked-enable flash**: enabling a recipe is gated — an incomplete recipe, or one whose signature conflicts, is refused.
The refusal renders as an in-window, dismissible `role="alert"` flash inside the library, and the store **suppresses** its Foundry notification whenever the library claims that message, so the same error is never reported twice (once in-window and once in a toast behind a maximised manager window).
Dismissing it moves focus to the library's search field before the flash leaves the page, because a focus that falls to the document body lets Foundry's Escape close every open window, the Manager included.
The flash **floats** over the list rather than sitting in flow above it: an in-flow banner shoves every row down the page as it appears, moving the row the GM just clicked out from under the cursor.

The **lock toggle** gives `recipe.locked` a real write path from the row.
Unlike enable, locking is **never gated**, in either direction: a GM locks a recipe precisely while it is unfinished, so refusing the write on incompleteness would make the control useless exactly when it is wanted.

The **inspector** is one column on the panel background, not a stack of bordered cards.
Section headings are uppercase micro-labels sitting directly on the panel — `Selected recipe`, `Requires`, `Produces` — not `<h3>` titles inside nested `fabricate-card` boxes, and there is no invented "Recipe details" heading over the stat grid.
Only the things that are objects keep a box: the 2×2 stat grid (Ingredients / Results / Steps / Crafting check) and the Requires / Produces flow rows.

The inspector's Requires list SHALL name a currency requirement as its amount followed by its denomination's display name, which is the unit's abbreviation, else its label, else its id, through `formatCurrencyRequirement`.
A currency requirement SHALL show the unit's raw id only when the unit is no longer in the world's currency configuration or names itself nowhere, because a stale id reads better than a blank cost.
The Requires row SHALL NOT repeat the amount in its quantity column.

The hero chip row carries exactly two chips on one line: the category and a status pill (a dot plus `On`/`Off`, naming the state exactly as the row's switch does).
There is no chip for the _absence_ of a state — the retired `Unlocked` chip named a non-state and forced the row to wrap; `Locked`, `Incomplete` and `Can't enable` are shown only when true.
The flavour text is shown whole, in the one surface with room for it.

The **Produces** list shows every produced group, **toned by role**.
The result-group pill carries the GM-authored group name (Fabricate's outcome tiers are authored, so the name is the recipe's — never a crit/success/fail vocabulary the model does not have); its tone is the role the group plays, success-soft or danger-soft.
The reserved `role: 'failure'` group — the failure output for plain `simple` resolution mode and alchemy-Simple checkMode alike — is **rendered** (danger-bordered), not filtered out, so a simple or alchemy recipe's failure output is visible.
**The routed clause is CONDITIONAL, not absolute.**
In a routed mode the list renders a failure-toned row for a result group assigned to a failure-marked outcome tier **when the system's `craftingCheck.failureResultPolicy` permits results on failure**, and renders none when it does not — matching what the engine will actually do.
The successful-craft-makes-nothing warning still keys on the SUCCESS rows only: a recipe whose only group is a failure output still makes nothing when the craft succeeds, and says so.
When the empty group belongs to a non-terminal step of a multi-step recipe, both this inspector pager and the recipe editor's result-group card render a neutral note that the step only advances the craft, without danger styling; the terminal-step and single-step cases keep the danger panel.
The neutral tone additionally requires the step to DECLARE a result group: a step carrying none at all is an incomplete shell (`stepMissingResultGroup`), so the inspector keeps the danger note there rather than reporting an authored intent the recipe does not have, except a step before the last of a recipe in an `iterative` system, which `resultGroupRequired` lets have none and which reads the neutral note.

## The On-failure section

Each activity route's fifth section renders the `failureResultPolicy` `RadioCardGroup`, whose `perRecord` card copy is **per activity** — "Decided per recipe" / "Decided per salvageable item" / "Decided per gathering task", from the same record-noun vocabulary the Difficulty card reads.
Crafting adds `consumeIngredientsOnFail` and `breakToolsOnFail`; the alchemy branch renders the policy beside its own behaviour flags, because alchemy `simple` is one of the two crafting modes where the reserved failure group is a live award.
Alchemy's own behaviour flags include a fourth `ToggleCard`, "Break tools on a failed brew", wired to the SAME `craftingCheck.consumption.breakToolsOnFail` field the crafting branch's card writes — not a separate alchemy-owned flag — because a failed simple or tiered alchemy check breaks tools under exactly the same policy a failed crafting check does.
Salvage renders `consumeComponentOnFail` and `breakToolsOnFail`, persisted since 1.7.0 and reachable from no editor before this; **gathering renders NEITHER**, because it has no consumption block.
Gathering's section stacks, in every mode, the failure result, a stamina card, a node card, a tool note and a read-only cross-reference to the previewed task's `task.failureOutcome`.
Its failure result is the policy `RadioCardGroup` in `Routed by check`, a strip stating the results-on-failure switch with a button that opens Gathering settings › Rules in `Simple`, the same strip after its callout in `d100 roll`, and a note that `Progressive` has no failure result to choose.
The stamina card is a `SegmentedControl` of the check's `failureStamina` (full cost, half rounded up, nothing spent), named by its title and described by the sentence for the chosen value below it.
The node card is drawn as the Economy tab's Resource nodes card is, an `InspectorCard` with a glyph-led title and a `StatusToggle` of `failureDepletesNode` trailing, which announces `aria-pressed` and is described by the state sentence; both cards stage under **Save checks**.
While stamina or resource nodes are switched off for the system, a strip saying so replaces that card, keeps the stored value, names it while it differs from a new system's, and opens Gathering settings › Economy.
The tab adds no chips.
A system made in the manager stores `failureStamina` `full` and `failureDepletesNode` `false`; a stored check with either field absent reads `full` and `true`.
Gathering's `perRecord` card has its own sentence, that each task chooses for itself and one with no failure result produces nothing.
Where the policy is inert — `routedByIngredients` and crafting or salvage `progressive` — the section renders a **stated inert note naming the reason** rather than a control that does nothing, and the control itself stays selectable, because the policy is persisted per ACTIVITY rather than per mode and switching modes must not reset it.
The prototype's sentence "Applies to every resolution mode" is therefore **recorded as NON-ADOPTED** and is not rendered: the requirement above makes the policy inert in some modes.

## Routed result-group authoring is policy-conditional

The recipe result-authoring control's outcome-tier options are drawn from the system's routed tier list **filtered to `success === true` when the failure-result policy forbids failure results, and unfiltered when it permits them** — a swap between two functions the codebase already has, not a new derivation.
`recipeReadiness`'s routed-check validation reads the SAME set, so the picker and the readiness warnings can never disagree about which tiers are assignable.
The companion "are any tiers defined at all" signal keeps its meaning and gains a third empty hint for "tiers exist, some are failure tiers, but the policy does not permit failure results", which names allowing failure results as a remedy alongside marking a tier as a Success.
The per-component salvage `outcomeRouting` select is policy-conditional on the same terms — it was unfiltered and therefore offered dead options.
**`minSuccessOutcomeId` is unaffected**: it names a minimum SUCCESS tier and its picker keeps reading the success-filtered set under every policy value.
**An authored `ResultGroup.checkOutcomeIds` entry naming a failure-marked tier is NEVER stripped on a policy change or a tier `success` flip** — the strip keys on tier-id existence, so the assignment persists on disk, stops being offered and stops routing, and routes again when the policy permits.
The successful-craft-makes-nothing warning still keys on the success rows: a recipe whose only group is the failure group still makes nothing when the craft succeeds, and says so.

The inspector's primary action is **`Edit recipe`** — the accent-filled, full-width, loudest control on the panel, and the point of the inspector.
`Duplicate recipe` is its secondary above it; `Delete recipe` is demoted to a ghost danger link below it, so the panel's loudest action is never destroying the recipe.
The inspector column stays at the shell's shared 300px; it is not widened per view.

Actions:

- Create
- Edit
- Duplicate
- Delete

In Manager, the recipes browser header offers a single primary `New recipe` action (no crafting-system import/export on the recipes header); creating a recipe follows a create-then-edit model — `store.createRecipe` persists a new identity-only _incomplete shell_ in the selected system via `RecipeManager.createRecipe({ craftingSystemId }, { allowIncomplete: true })` (it saves because persistence gates on structural validity only, not completeness) and the manager immediately opens the recipe-edit view on it.
The new shell carries the default recipe name and image until edited, and the browse row surfaces a derived authoring-state pill — `Incomplete` while the shell is on, `Can't enable` while it is off — until the activation check would accept it (see the row authoring-state pills above; missing ingredient sets and result groups are the commonest, not the only, reason it would not).
The recipe browse row `Edit` action opens that same dedicated recipe-edit view rather than editing inline, and that Edit action is available regardless of the recipe's `locked` state.
The recipe-edit view is the **five-tab editor** specified in `ui-entity-editors/spec.md` `## Recipe Editor` — Overview, Ingredients, Results, Tools and Validation — over a controlled local draft in the central `manager-main`, and the editor has no right rail.
Ingredients, essences, tools, steps and results are all authored there; none of them is deferred, and there is no _Catalyst_ concept in the editor (Tools replaced it).
Identity edits track a dirty state surfaced by a header dirty chip, persist via `store.updateRecipe` → `RecipeManager.updateRecipe(recipeId, updates, { allowIncomplete: true })` (so an identity-only save is not blocked by the shell's still-empty ingredients/results), and a dirty draft prompts a discard confirmation on route exit.
The recipe-edit header follows the standard editor convention shared with the gathering-task, gathering-event, and environment editors: an `Unsaved` chip (when dirty), `Back to recipes`, `Delete recipe` (danger, enabled whenever a recipe is selected), and `Save`.
Which of these tabs the editor offers is decided by the system's canonical `visibilityMode` through `craftingEffect` (see `ui-entity-editors/spec.md` `### No right rail`): the Access tab's roster in `restricted`, the Books & Scrolls tab in `item` / `knowledge`, and neither in `global`.
It is **not** gated on the superseded `knowledge.mode`.
The layout collapses to a single column at the Manager container's narrow breakpoint (`@container fabricate-manager (max-width: 960px)`), mirroring the environment editor.
The recipe editor carries **no** per-recipe visibility editor: the legacy `recipe.visibility { restricted, allowedUserIds }` card is retired (see `ui-entity-editors/spec.md` `### Visibility Form`), and the canonical `recipe.access` grant is authored on the Access screen.
The `recipe == null` form of this view shows a `Select a recipe` empty state.

Recipe browse row quick-actions render in a single non-wrapping action group, consistent with the environment and gathering-task browse rows.
That group is the `Edit` pencil alone: `Duplicate` and `Delete` are inspector-only, because three ghost icons on every row read as a toolbar and truncated the description.

**Recipe Studio — bulk selection.**

The GM recipe browser supports multi-select bulk editing.
Each row carries a selection control at its TRAILING edge, as the LAST cell of the row's action cluster after the `Edit` pencil, rendered through the shared selection-control primitive.
It is appended to that cluster rather than prepended: the cluster's column track list gains the selection track at its END, and the column header's explicit `grid-column` placements survive an append while a prepend would shift every one of them by a track.
A selection toolbar sits directly above the list carrying a tri-state control over the CURRENTLY RENDERED rows, a selected-count readout, a `Select all {N} results` action over ALL filtered rows, and a Clear action, rendered through the shared bulk-selection toolbar primitive.
The rendered-rows control and the results action are distinct operations and are never conflated; a collapsed category's rows are not rendered and are never selected by the former.
The selection is scoped to the selected crafting system, survives an editor round-trip exactly as the browser's other view state does, is cleared by a crafting-system switch, and never retains an id that no longer resolves to a recipe.

**Recipe Studio — bulk edit.**

While the selection is non-empty, the recipe browser's inspector rail renders the bulk edit panel IN PLACE OF the single-recipe inspector.
The panel stages changes without writing: category (single-valued, overwriting, with an explicit leave-unchanged option), status (leave unchanged / enable / disable), lock (leave unchanged / lock / unlock), check tier, and recipe-book membership.
The recipe-book axis is a search-and-pick control over the system's AUTHORED recipe items — never a vocabulary derived from the items the selected recipes already belong to, which would make an item holding no recipes unreachable as an add target.
Picking one shows how many of the selected recipes it holds and offers add and remove, each labelled with the number of recipes it would actually affect and each unavailable when that number is zero.
The held count is resolved on the same basis every other membership reader uses (see `## Books & Scrolls Surface`), so a system on the legacy basis reports its real membership rather than reporting none and making removal unavailable.
Staging accumulates across recipe items rather than being limited to the one on screen: each staged item appears in a list stating its operation, the number of recipes it affects, and its own control to leave that item unchanged.
A staged item whose book or scroll has since been deleted from the system keeps its row, names it as no longer in this system, reads `no change`, and keeps its own control to leave it unchanged.
This axis deliberately differs from the Component Studio's tag axis, which is a run of tri-state controls; the divergence is in the staged axis only, and both panels render the same shared bulk-edit chrome.
The check tier axis carries THREE distinct instructions and never collapses two of them: leave the recipe's tier alone, clear it to the system's default DC, and set a named tier.
Under a fixed roll-under target each tier reads `{name} (Target {dc})`, the default `Default target`, and the hint, default hint and dynamic and no-tier statements name a target; under a character value each tier reads its adjustment, `{name} (−2)` or `{name} (×½)`, the default `Default · base adjustment`, and those statements name the base adjustment, never a DC.
Under a counting check each tier reads `{name} · {n} successes` (`{name} · — successes` when it sets none), the default reads `Default · {required} successes`, and the axis hint and the dynamic and no-tier statements name successes needed rather than a DC.
Where the system's crafting check carries no recipe-level tier — a progressive system, a dynamically resolved DC, a fixed-type routed check whose per-recipe difficulty is its minimum success tier instead, a resolution mode that rolls no crafting check at all, or a check with no tiers authored — the panel states which of those it is in place of the control rather than hiding it.
A well-formed system whose mode rolls no check is told exactly that, and is never told its resolution mode is unrecognised.
That is not the same fact as the system having no usable check at all, which the row's own check pill already reports, and the two are never conflated.
When Enable is staged, the panel states before applying how many selected recipes cannot currently be enabled and will stay off, read from the SAME activation predicate as the row's `Can't enable` pill, so the pilled rows and the counted rows are one set by construction.
The write applies that same predicate but evaluates it per recipe in batch order, and alchemy signature uniqueness is order-dependent: two selected recipes that collide only with each other both read as enableable, and the write enables the first and refuses the second.
The pre-flight count is therefore a LOWER BOUND on what a batch may refuse and is worded as one; the post-apply report is the authority.
One action applies every staged axis to every selected recipe; it names the number of recipes it will affect and is inert until at least one axis is staged, including a removal-only book draft.
Applying persists through a single set-apply write — at most one `recipes` world write and at most one `craftingSystems` world write, and none for an axis that changed nothing — applies every ungated axis to a recipe whose enable is refused, reports the number of recipes changed, the number of enables refused, and the recipe-item memberships added and removed, then clears the selection and the staged changes, returning the rail to the single-recipe inspector.
The membership figures count MEMBERSHIP EDGES — one per recipe added to or removed from an item — not the number of items whose membership changed, and they exclude the basis-carry-across the first membership write performs.
Every part of that report composes; none replaces another, so a batch that moved membership still reports any enables the activation gate refused.
The set delete specified below is the panel's other exit and ends the same way, so the panel has exactly two terminal actions and both return the rail to the single-recipe inspector.

**Recipe Studio — set delete.**

The recipe browser's bulk edit panel offers a set DELETE, rendered below the panel shell rather than inside it, so a destructive action never reads as a second way of applying the staged edit.
The set delete exists because the panel swap above otherwise removes the only delete affordance at exactly the moment the GM has selected the rows they want removed; Edit and Duplicate stay inspector-only, because neither is destructive and neither has an impact worth stating.

The delete states its impact BEFORE it is armed and recomputes it when the selection changes: how many recipes will be deleted, how many recipe items will no longer contain them, and how many characters will lose the learned knowledge.
The recipe figure is the number of selected ids that RESOLVE to a recipe, not the size of the selection, because a stale id must not inflate the stated count above what the write performs.
The recipe-item figure counts DISTINCT RECIPE ITEMS — two selected recipes in one recipe item is one recipe item — expressly unlike the bulk-edit membership figures above, which count MEMBERSHIP EDGES.
It is basis-aware and may therefore exceed the number of definitions the write actually rewrites: on a system resolving membership through the legacy per-recipe scalar the item genuinely stops containing the recipe, and nothing is rewritten because nothing dangles.
The character figure is a DISTINCT union of the actors the deleting client may write, resolved through the same scope the deletion cascade uses, so the two sides count the same set by construction.
Its FRESHNESS is bounded rather than instantaneous: the count is read from a cached learned-knowledge index, rebuilt whenever the studio's data is re-read and whenever an actor write has marked it stale, not re-derived on every render.
A character who learns one of the selected recipes at the instant the card is on screen and untouched is therefore not necessarily counted until the card next recomputes, and the number the write performs is recomputed at write time regardless.
The cascade may also clear learned entries the figure did not count, because the clean-up it runs removes every entry naming a recipe that no longer exists — so a world carrying pre-existing orphans has them swept too, and the figure is the number this delete makes forgotten rather than the total number of entries the pass touches.
A consequence figure of zero is omitted rather than stated as zero; the recipe count always renders, because the impact statement is what the armed confirmation is paired with and a card stating nothing has lost that pairing.
Each consequence figure is gated on ITS OWN count, on the card and in the single-recipe confirmation alike, so the commonest single delete of all — in one recipe item, learned by nobody — states neither nought.
Both consequence statements are worded in the FUTURE and carry no pronoun standing for the recipes, because the recipe count, the recipe-item count and the character count vary independently and a statement agreeing with a count it does not branch on reads wrong on ordinary selections.
One countable noun names the recipe-item figure across the card, the confirmation, the completion message and the control's accessible name; `recipe item` remains the canonical noun of this specification, and the surface may use the `Books & Scrolls` display name provided it uses it everywhere in the interaction.
The card additionally carries a standing, always-rendered sentence that deleting is permanent and a recreated recipe is a new recipe, and qualifies the character figure with the fact that a character does not get their learn slot back — a property rather than a count, which no numbered row can carry and which a GM reading "will forget" would otherwise reasonably read as re-teachable.

Deletion is WARNED, not BLOCKED: no recipe is refused and no set member is skipped on account of the recipe items containing it or the characters who have learned it.
The set delete uses the two-step armed confirmation rather than a modal dialog, paired with the impact statement above; the armed token is dropped whenever the selection changes at all, because an arm is a statement about a specific set, while a staged bulk edit survives a selection change that leaves the selection non-empty.
While the set delete is running, every axis and Apply are inert, as they are for an in-flight apply, so a staged edit cannot race the delete.
The set write persists through AT MOST one recipes write and AT MOST one crafting-system write regardless of set size, in that order, followed by one actor-flag clean-up for the whole set rather than one per recipe.
The crafting-system write and the crafting-systems change signal are both skipped when the prune rewrote no definition, which on a legacy-basis system is every time; the recipes change signal is emitted for the delete itself.
The actor-flag clean-up is one clean-up, not one write pass: it clears the run store and the learned-recipe store, each over the actors the deleting client may write.
On success it clears the selection and returns the rail to the single-recipe inspector; because that exit unmounts the panel, the completion message is the surviving feedback and reports every non-zero outcome — recipes deleted, recipe items that no longer contain them, and characters who forgot them.
The keyboard is returned to the studio's toolbar and that same sentence is then announced through the manager's live region, per Emptying a bulk selection above.
The recipe-item figure it reports is the one the impact statement promised, not the number of definitions the write rewrote, so a legacy-basis delete does not report having done less than it stated.
A write that deleted nothing reports no success, leaves the selection intact and returns the control to its idle face rather than leaving it in progress, and tells the GM that nothing was deleted — whether the write failed or simply reached nothing, which a concurrent client deleting the same recipes between the statement and the click produces without any failure at all.
Starting the write is announced through the card's own live region as the control's in-progress label, because the control keeps focus and its accessible name changes under it.
Focus stays on the control for the duration of the write, because its in-progress face is `aria-disabled` rather than natively disabled, and is returned to the control when anything else left it on the document body; that outcome is then announced through the card's own live region, in that order; disarming without confirming is announced through the same region, since it changes the control's accessible name while it holds focus.
The single-recipe delete states the same arithmetic in its confirmation, from the same computation, so the two forms cannot report different numbers for the same recipe.

## Books & Scrolls Surface

`Books & Scrolls` is the `Crafting` group's recipe-item management surface, available whenever a crafting system is selected (the `Crafting` group is unconditional).
It is a display name only: the surface manages every recipe item in the selected system regardless of the item's Foundry item type (book, scroll, ring, wand, gem, note), and `recipe item` remains the canonical noun.

The surface lists every recipe item in the selected system (from `selectedSystem.recipeItemDefinitions`), and for each item shows its identity (image and name), the recipes it contains (its canonical `recipeIds[]` membership) as a count plus the linked recipe names, and that item's OWN use/learn caps (read from `item.caps`) as read-only chips: a use-cap chip (craft charges) and a learn-cap chip.

Each item's member recipes, its derived `Book` / `Scroll` / `Incomplete` type, and its "learned by" count are resolved against the selected system's **whole recipe roster**, never against the recipe library's search-filtered rows.
These are membership facts about the item, so an active search in another library must not be able to empty a book, retype it as `Incomplete`, or drop its learned-by count to zero.
The GM recipe browser's own row list and its shown/total counts remain filtered, per **GM Recipe Library**; the two cohorts are distinct.
The rule this states generally: a search-filtered collection may be used as a **cohort** — to list, or to count — but never as a **resolution table** for stored ids, because a filtered lookup does not return a different number, it returns a false statement.

Which basis resolves membership is recorded on the system, not inferred per read.
A system carries a monotonic `membershipResolvesByRecipeIds` marker: it is set by the first write to any definition's `recipeIds` and is never cleared, and on load it is set for any system that does not already carry it and has at least one definition with a non-empty `recipeIds`, so an existing marker is preserved rather than recomputed.
The write that first sets it seeds every definition in the system from the legacy scalars in the same write, so switching basis carries existing membership across rather than discarding it.
While the marker is unset, membership resolves through the recipe's legacy reverse ref — `recipe.recipeItemId` against a definition id, or, only when that scalar is ABSENT, `recipe.linkedRecipeItemUuid` against a definition `originItemUuid`; once set, only `recipeIds` resolves it, so an empty `recipeIds` array means "this book has no members" rather than "this system has not migrated".
Every GM surface resolves membership through the same implementation as the player-facing runtime and the delete impact statement, so the recipe browser's book column, the Books & Scrolls contents, and "n books & scrolls will lose them" cannot name different books for one recipe.
Re-deriving the basis per read — "any definition has a non-empty `recipeIds`" — is forbidden: it flips in both directions, so the first membership write to a legacy system would orphan every scalar-only member, and emptying the last array would revert the whole system and resurrect phantom memberships on player-facing reads.

Membership is authored on the item's **Contents** tab (writing the definition's `recipeIds`) or, for a multi-row selection, on the recipe browser's bulk edit panel — never on the recipe editor.
The caps are per recipe item, not a shared system-wide rule, so two recipe items in one system may show different chips (a one-recipe scroll beside a three-recipe tome).
When the selected system has no recipe items, the surface shows an empty state.

Selecting a row opens the `ItemPageInspector` aside; its quick-limit toggle is the sole remaining live-apply caller of `store.updateRecipeItemCaps` (the patch merges and normalizes onto the recipe item definition), and that toggle stages no dirty draft.
Editing a recipe item opens the full-window `recipe-item-edit` route — a tabbed editor (`RecipeItemEditorTabs`: Overview / Contents / Limits / Validation) over a root-held staged draft plus its last-persisted baseline.
That draft **is** part of the Manager confirm-discard route-exit chain (the `recipe-item-edit` row of `ROUTE_EXIT_GUARDS`), so navigating away with unsaved edits prompts to discard.
The one exception is recorded under Manager Shell's Crafting route-exit guard rule: the read-time reconciliation there invokes no guard, so a cross-client `visibilityMode` edit that removes `Books & Scrolls` while this draft is open can redirect away from it with no prompt.
The learn cap authors `caps.learn.limitRecipes` / `maxRecipes` / `destroyWhenSpent` and `caps.learn.consumeOnLearn`; `consumeOnLearn` is hidden while the learn cap is enabled (the learn cap's `destroyWhenSpent` supersedes it).
The surface reads configuration only (recipe-item definitions plus the recipes referencing each item) and never reads per-item-instance runtime flags, so the admin store stays Foundry-free.

The item's Limits authoring surface (`RecipeItemLimitsTab`), in knowledge mode inside the `limitLearning` detail block, renders a **Limit applies** control and **Recipes allowed** stepper on one line, then a two-column line of searchable typeahead pickers: **Required Knowledge** (left, authoring `caps.learn.prerequisiteIds` — recipes the reader must already know) and **Learning prerequisites** (right, authoring `caps.learn.characterPrerequisiteIds`).
Each column is an uppercase label, a hint, a search input (typeahead) that filters the candidate options by name, and a wrap row of removable pills below it for the selected entries; the Learning prerequisites pill carries the option's `@path op value` preview as its title.
Both pickers sit **inside** the `limitLearning` block, so they hide when Limited learning is off — matching the runtime rule that neither gate is enforced when the toggle is off.
When there are no options (no candidate recipes / no `characterPrerequisites` library yet), the column shows an inline muted empty note in place of the search input (Learning prerequisites steers the GM to add them in System Settings first) rather than a detached paragraph.

The recipe-item editor's right rail's **"How players see it"** section renders the ACTUAL player book detail component (`InventoryDetail`) fed a synthetic row built by the pure, import-free `buildRecipeItemPreviewRow` helper — rather than a bespoke re-implementation — so the preview can never drift from what players see (mirroring the shared-`recipeItemAccessBadge` no-drift precedent).
The synthetic row mirrors the exact shape `InventoryListingBuilder._buildRecipeItemRows` emits (mode → `learnable`/`craftable`, applicability-suppressed caps, `requirements` kept only when learnable + Limited learning, `blocked`/`reason` folded onto each recipe), so the embedded detail renders the real access badge, description, "Needs: &lt;name&gt;" requirement chips (with met/unmet state), and per-recipe Learn/Craft affordances.
Because the GM preview has no actor, the **"Effective rules"** list's "Needs: &lt;name&gt;" rows (one per requirement, only when Limited learning is on; the character-prerequisite row's sub is the `@path op value` preview) each carry a GM-only **"Satisfied?"** toggle (`fabricate-toggle`, defaulting to satisfied so the preview opens unlocked).
Flipping a requirement's toggle drives that requirement's synthetic `met` state, which flows to the embedded `InventoryDetail` live — its requirement chip flips met/unmet and its Learn buttons enable/disable — letting the GM preview exactly what a player in any qualification state would see.
The toggle is an authoring experiment control only; it is never persisted.
In the player app, the **book detail** renders the "Needs: &lt;name&gt;" chip row full-width below the header from the row's `requirements` array (surfaced by `InventoryListingBuilder`), reflecting the acting actor's met/unmet state per requirement (success ramp + check glyph when met, danger ramp + lock glyph when unmet); a blocked recipe's Learn button is disabled (the enumeration is not repeated per recipe).

`InventoryDetail` is a thin **router** over three states (empty | book | component) and remains the entry point the preview renders; the book branch routes to `InventoryBookDetail`.
The no-drift guarantee is unchanged by that split — the preview still renders the real player component rather than a re-implementation.
The component branch owns the salvage surface, and the preview never **renders** it, because a book is never salvageable.
(Note this is a rendering property, not a module-graph one: the router imports both branches statically.)

## Access Surface

`Access` is the `Crafting` group's per-recipe grant surface for the `restricted` visibility mode (`AccessTabView` / `GrantAccessInspector`).
It is a Crafting nav sub-item that appears **only** while `visibilityMode === "restricted"` (`craftingEffect.showAccess`); the other modes do not list it.
It authors the canonical `Recipe.access = { characterIds, playerIds }` grant, replacing the legacy `visibility.allowedUserIds` player list.

The list (`AccessTabView`) shows the selected system's recipes with a search box, a Category filter, and an Access filter (`all` / granted / no-access); each row shows the recipe's **own** icon — resolved through the shared `resolveRecipeImage` helper, per `data-models/spec.md` `## Recipe` requirement 16, never a containing book's artwork — plus its name, category, and a grant chip (`N char · N player`, or a danger `No access` chip when no character or player is granted).
Selecting a row opens the `GrantAccessInspector` for that recipe, whose header thumbnail resolves the same way.

The inspector authors the grant through **two independent rosters** — Characters and Players — each with its own search box and pager:

- The **Characters** roster is the player-character actor roster (`adminStore.getPcRoster` → `services.getPlayerCharacterActors`); toggling a character grants or revokes its actor id in `access.characterIds`.
  A granted character makes the recipe visible to any viewer who **controls** that actor (assigned character or Foundry `OWNER` permission — see `recipe-visibility/spec.md`), not to a fixed user.
- The **Players** roster reuses the world-users projection; toggling a player grants or revokes its user id in `access.playerIds`, making the recipe visible to that user directly.
- Each toggle persists the **full** `{ characterIds, playerIds }` snapshot via `adminStore.saveRecipeAccess` (live-apply, no dirty draft), so searching or paging never loses a grant.

Grant state is read from `recipe.access`, and the surface stages no dirty draft, so it is not part of the Manager confirm-discard route-exit chain.

## Knowledge Surface

`Knowledge` is the `Crafting` group's per-character **runtime** knowledge audit: which owned copies of the selected system's recipe items each character carries, and which recipes each character has learned.
It is the play-state counterpart to the Books & Scrolls Surface (which authors recipe items) and the Access Surface (which grants visibility), and it operates on per-character **owned copies**, never on definitions.
It audits **world actors only**; the knowledge state of an unlinked-token synthetic actor is out of scope.
"Surface" rather than "Tab" is deliberate: `Tab` in this spec names top-level manager tabs, which Knowledge is not.

**Membership gate.** The rail entry is shown when `craftingEffect(visibilityMode).showBooksScrolls` is true **OR** the selected system's `resolutionMode === "alchemy"`, and is absent otherwise.
That gate is deliberately wider than Books & Scrolls': `learnRecipeOnCraft` writes `learnedRecipes` under **every** visibility mode, and under `global` + alchemy those entries are the sole reveal source, so a `showBooksScrolls`-only gate would leave the GM no lever at all in that documented discovery-only configuration.
Two consequences follow and are stated rather than discovered: under `global` + alchemy the Recipe items tab is legitimately empty and the Learned recipes tab carries everything; under `restricted` + alchemy the rail shows Access **and** Knowledge but **not** Books & Scrolls.
The entry carries **no count badge** — the count would require the tab-gated projection, which is a no-op precisely while the rail is rendered, and the sibling Access entry is count-less for the same reason.

**Layout and roster.** Three panes: rail, searchable character roster, detail pane.
At Manager container widths of 832px and wider the three panes sit side by side and each fills the content area's full height, the rail's panel included, with the roster list and the detail pane's tab panel owning vertical scrolling; the shared 1120px restack does not apply to this surface.
Below 832px the panes stack in reading order as max-content rows, the body becomes the single vertical scroller, and the rail is a bounded, independently scrollable strip above the roster.
The roster is **player characters only** — the same player-character predicate the Access Surface roster applies — with no show-NPCs toggle; an NPC's knowledge state stays reachable through the GM Knowledge Reset API.
The two rosters share the predicate, not the accessor: Access projects each actor into a display record, while this surface enumerates the LIVE actor documents, because the projection reads each actor's owned items and flags.
Each roster row carries the actor's portrait, name and an "N item(s) · M learned" meta line, with a dimmed "Nothing tracked" row for a character carrying neither.

**Default tab.** The surface opens on Recipe items, except when the selected system has **zero recipe item definitions**, in which case it opens on Learned recipes.
The rule keys on the definition count, never on the selected character's row counts, so the tab does not shift as the GM moves down the roster; and it is resolved **once on surface entry**, never as a live derivation over that count — a GM authoring the system's first recipe item elsewhere would otherwise flip the count and yank the open tab.
Each crafting-system switch while the surface stays open re-resolves the default tab against the newly selected system's own definition count, and the open surface lands on that tab, because the prior resolution named a tab for a system the surface no longer shows.
A re-publish for the same system — a hook-driven refresh or a row action — never re-applies the default, so a tab the GM picked stays open until the system changes.

**Projected owned-copy row fields.** Identity (image, name, quantity), the Book / Scroll / Incomplete type derived from the recipe count, the contained-recipe count, `timesUsed` and `maxUses`, the derived remaining charges, `spent`, `inert`, `canExpend`, the resolved `learnScope`, and `matchTier` — the GM diagnostic tier from recipe-item matching.
`matchTier` is a **provenance** label, not an ambiguity report: its `duplicate` value names the weakest link (the copy reached its definition only through `_stats.duplicateSource`, the tier the bulk auto-learn gate refuses) and is reachable from a single definition, so the surface MUST NOT present it as a duplicate, conflicting, or ambiguous match.

**Rendering rules.**

- The uses chip has exactly three states: unlimited (info tone, "Unlimited"), remaining, and spent.
`remaining === null` means UNLIMITED and MUST render as "Unlimited", never "0 left".
`timesUsed` is shown before `maxUses` so a post-hoc cap change stays legible.
- `inert` renders as a **second, independent** chip whenever the flag is set, and is never folded into the uses chip.
That yields five renderable combinations, including **inert-but-not-spent** — the visible form of the "nothing ever clears `inert`" gap.
- Expend is **disabled** for a spent copy and for an uncapped copy (which would write nothing), and is **not** gated on `inert`: an inert-but-not-spent copy still has charges the runtime will spend, so disabling it there would apply a gate the engine does not.
**Known gap, recorded not fixed** (the sibling of "nothing ever clears `inert`"): "uncapped" is read from `limitUses` alone here, while the Unlimited chip is read from the derived remaining charges, and cap resolution passes `maxUses` through unnormalized.
A copy with `limitUses: true` and a `maxUses` that is not a finite number greater than zero therefore renders the **Unlimited** chip — correctly, by the fail-open convention — while Expend stays **enabled** and the engine core still increments a `timesUsed` that can never reach exhaustion.
That state is unreachable through the Books & Scrolls authoring UI and arises only from imported or hand-edited data, which is why it is recorded rather than gated: adding a `maxUses` test to the affordance alone would diverge the surface from `_applyRecipeItemUse`, and the real fix is to decide whether cap resolution normalizes `maxUses` or the engine treats that shape as uncapped on both axes.
A follow-up owns that decision.
- Delete deletes the **whole document** even for a stacked copy, behind a `services.confirmDialog` naming the quantity when `quantity > 1`.
- A spent row is muted by **colour on its name only**, never by a group `opacity`.
The chips are the row's only status signal, and compositing them through a group dim drops them below the 4.5:1 floor their 10px text needs; the disabled action button already carries its own reduced opacity, so the mute MUST NOT reach the action cluster either.
- `matchTier` earns a chip only for the actionable `duplicate` tier, which additionally carries a title naming the consequence (bulk auto-learn refuses that link).
The other tiers are diagnostic rather than actionable and are carried in the row's title, so the narrowest pane is not given a bare fourth chip on every row.
- Expend does **not** move focus: the row survives, so its own button keeps focus and a keyboard GM can walk a multi-use copy without re-tabbing.
Only the destructive actions, whose row unmounts, move focus to the owning tab panel.
- A learned row states its source on ONE line, resolved by a ladder over the entry: a still-owned source copy's name, else the member recipe-item DEFINITION name, else the trailing segment of the dangling uuid, and — for an entry with **no** `sourceItemUuid` — a GM grant or "Learned by crafting".
The grant rungs are consulted **only** inside the no-uuid branch: an entry that carries a uuid has real book provenance, and that provenance wins over any grant field beside it.
Inside that branch the discriminant is `granted === true`, **not** the presence of a label, so a grant with no usable label is still rendered as a grant.
The two grant states carry **distinct** kind values — a labelled `granted` and a label-less one — rather than one kind with an empty name, because the kind is the row's addressable test and capture hook, and collapsing them would leave the label-less state, which is the common one, unaddressable.
Each of the resulting kinds MUST have its own render arm: with the grant kinds falling through to the book rung's "Learned from {source}", a labelled grant would name a book that does not exist and a label-less one would render a dangling "Learned from " — the first a worse falsehood than the "Learned by crafting" it replaced.
- The row's leading meta icon is derived from that same kind.
A grant MUST NOT be decorated with the book glyph the book rungs carry: the line's whole content is that no book was involved, and the glyph would otherwise leave one muted word as the only difference between a grant and a craft.
The grant glyph MUST NOT be an award, medal or trophy, which would re-narrow a general GM grant to one caller's reward use case.
- **`granted` and `grantedBy` are UNTRUSTED at display.** The flag they live on is public, so a module that never passed Fabricate's write-side validation can set them to anything.
The surface MUST test `granted === true` strictly rather than for truth, MUST test `typeof grantedBy === 'string'` strictly rather than coercing (`String({})` renders "[object Object]", and an array survives the entry-boundary reader's nested-record test), and MUST clamp the label to the contract's maximum label length with a visible ellipsis, measured and cut in **code points** — a UTF-16 cut can split a surrogate pair and render the remnant as tofu.
The bound is **inclusive** of the ellipsis, so the rendered label never exceeds the length the write path refuses past; a contract-legal label renders verbatim.
This is a clamp, not a re-clamp: the write path _refuses_ an over-length label rather than truncating one, so nothing has clamped this value before.
Both tests and the clamp belong in the **projection's ladder**, not in the component, so no unclamped foreign text is ever published onto a row.
- The label MUST be rendered through text interpolation only — never `{@html}`, never into an `href`, and never into a `title` — and it MUST NOT be substituted into its translated sentence through any mechanism that interprets `$` patterns in the replacement.
Both `String.prototype.replace` and Foundry's `Localization#format` do: a label of `` $` ``, `$&`, `$'` or `$1` then rewrites the GM's audit line instead of appearing in it, while passing every type test, every length clamp and the framework's own escaping.
That is not a scripting hole — it is foreign text deciding what an audit line says, which is precisely what these rules exist to prevent.
Splitting the translated sentence on its placeholder and rendering the label as its own text node between the fragments satisfies this; so does a replacer function with the replacement's `$` escaped.
The requirement is on the property, not the mechanism.
- These display rules are scoped to **the entries the surface's own enumeration reaches**.
**Recorded gap, not fixed here:** that enumeration reads the learned-recipe flag map's top level rather than the shared entry-boundary reader, so a recipe id containing a `.` surfaces its first segment, resolves to no recipe, and is counted into `orphanCount` — presenting a real, non-orphaned entry as a phantom orphan and pointing the GM at the all-systems reset grain, which this section names as the orphan roll-up's only lever.
The gap is **pre-existing and independent of granting**: the same flag is written by the book-learn path and read by the same raw enumeration, so a dotted id already surfaces this way for a book-learned entry, and a dotted id cannot be newly minted because recipe-id intake refuses one.
Routing the enumeration through the shared reader changes the orphan and other-system roll-ups for every world already carrying such an id, so it is owned by a follow-up rather than made contingent on any one writer.
- A learned row whose erase will free no budget states WHY as a single icon-led clause appended to its source line, rather than a banner promise the erase cannot keep.
It MUST NOT be a second sub-label: the previous pairing stated one fact twice, because a source line reading "(copy no longer owned)" was itself the cause of a separate "Frees no slot".
The clause is cause-SPECIFIC and MUST NOT collapse to one string, because the condition is the full four-condition rule in Knowledge Reset / Erase: a still-owned source copy whose definition carries no learn cap frees nothing, so a clause claiming there is no owned copy would be false for that row.

**Confirmation affordance.** The two high-frequency row actions (Delete a copy, Erase a memory) use an inline two-step arm rather than a modal: the first click arms the control, the second executes.
It is a real focusable `button`, its icon swaps as well as its label so the state survives greyscale, its `aria-label` carries the full consequence sentence, and `data-armed` is the test hook.
The armed token is keyed on the **target document id**, never a row index, because the projection re-publishes asynchronously from actor and item hooks.
Exactly one armed token exists at a time, and it is dropped on: character selection change, tab switch, roster search-query change, any executed action (including Expend, which clears the token but deliberately leaves focus alone), `Escape`, `blur`, arming a different row, and any projection publish that no longer contains the armed id.
There is no auto-disarm timer.
`services.confirmDialog` is retained for the heavyweight cases: a stacked delete and both reset grains.
For the stacked delete the dialog is **additional to** the arm, never a substitute for it: the Delete control is the same armed button on every row regardless of quantity, and the dialog is raised by the store action the armed second click invokes, so the sequence is arm, confirm, dialog.
Branching the control itself on quantity is forbidden — it would make an armed row's affordance depend on a projected field that a re-publish can change underneath the GM.
Any consumer describing this to a GM MUST describe three steps, not a dialog replacing the arm.

**Per-character reset.** The detail header offers **both** grains — "this system" and "all systems" — routed through the GM Knowledge Reset API with and without a `systemId`, each behind a `confirmDialog`.
Both are required: reset-one-system deliberately leaves orphan learned keys in place, so only the all-systems grain can clear them and give the surfaced orphan roll-up a reachable lever.
The dialog body is where the erase-versus-reset discovery-progress asymmetry is disclosed.

**Disclosure placement — one idea per strip, never a banner stack.**
The Recipe items tab carries one persistent info banner naming what its two row actions do — expending a use spends one charge as if the character read the item, and deleting removes the copy from their pack entirely.
It is not a restatement of the page subtitle two rows above it.
The party-pool ordering hazard renders as a **conditional** warning band, raised only when the selected character owns a `learnScope: "total"` copy that is the source of a still-learned entry; a permanent band for a conditional hazard is noise.
The Learned recipes tab's band states the general rule without promising slot recovery, and the per-row no-refund clause carries the per-row truth.

**Refresh and reference contract.** The projection MUST NOT join the shared admin-store `refresh()`, which ~40 mutation paths invoke and which has no cheap invalidation signature for a whole-world actors-by-items scan.
It is computed by a separate refresh gated on a `knowledgeActive` flag, so it is a total no-op while the surface is closed, and while the surface is open the externally-driven actor/item hooks coalesce into one refresh through the existing microtask scheduler.
Each store action awaits its seam call and then re-runs the knowledge refresh, never the shared `refresh()`.
The result is published as a top-level `viewState.knowledge` and is **always a new object**; it MUST NOT hang off `selectedSystem`, which would force a `selectedSystem` reference rebuild on every knowledge publish and let a late second-phase publish clobber freshly projected rows.
A crafting-system switch never leaves the previous system's rows published.
While the surface is open, the switch drops the cached snapshot and publishes the cleared projection before the shared `refresh()` runs, then reads the snapshot once for the newly selected system after it.
A read superseded by a later read, a later switch, or the GM leaving or re-entering the surface is discarded: it neither publishes nor writes the cached snapshot.
While the surface is closed, the switch reads nothing and publishes nothing.
A knowledge reset confirmed after a switch still resets the system that was selected when the GM asked for it.
While the surface is open and holds no snapshot for the selected system, it publishes a loading projection: `viewState.knowledge.loading` is true from the moment the surface is entered, or a switch clears the cached snapshot, until the next read of the selected system settles.
Only the latest read settles the loading and error state, whether it resolves or rejects, so a superseded read changes neither.
A read that rejects while the surface holds no snapshot publishes an error projection: `viewState.knowledge.error` is true until a later read of the selected system resolves, and entering the surface or a switch replaces it with the loading projection at once.
The rejection still propagates to the caller.
`loading` and `error` are never both true.
A hook-driven or post-action re-read of a surface that already holds a snapshot publishes neither state, so a populated surface does not blank while it refreshes, and a failed re-read keeps the last published rows.

**Loading and error states.** While the projection is loading, the surface root carries `aria-busy="true"`.
The roster pane draws its list's loading form through `ListState` — a visible line stating that player characters are loading over static skeleton rows, under `aria-busy` — in place of its empty and no-match panels, and the detail pane renders a no-state panel stating that character knowledge is loading, in place of its select-a-character prompt.
While the projection is in error, the detail pane renders a danger-toned notice with `role="status"` and a polite live region, stating that character knowledge could not be loaded, with a line telling the GM how to try again, and the roster pane renders its search field and nothing beneath it.
In neither state does a pane say "No player characters", report that no character matches the search, or ask the GM to select a character, because each of those claims describes a finished read.
Each pane nests the shared primitive inside its own tinted wrapper rather than adopting the player views' view-state composition, per the design system's rule for a pane inside a tinted container.

## Recipe Dependency Graph

The graph route itself is still planned — the rail item remains a disabled `Soon` placeholder behind `fabricate.experimentalFeatures`, per the Manager Shell navigation contract above.
What is specified here is the DATA contract the store already publishes and any implementation of that route MUST honour, because the bound below is a product decision about what a GM is shown, not an implementation detail of whichever view eventually renders it.

**The graph is bounded by default.** The default bound is **500 nodes and 2,000 edges**.
The recipe dependency relation is producer x consumer through shared components, so one component produced by P recipes and consumed by C recipes contributes P x C edges; an unscoped graph over a system with thousands of recipes is therefore quadratic in recipes and cannot be laid out or drawn on the main thread.
The bound is enforced during construction, not by discarding a completed graph: node selection precedes edge derivation and edge derivation stops at the budget, so the bound bounds work rather than only output.

**Supported query scopes.**

- `all` — the whole system, complete when the system fits inside the bound.
- `recipe` — a selected recipe plus a hop radius over the dependency relation (default 2 hops).
- `component` — a selected component's producers and consumers, interleaved so that a neighbourhood truncated at the node bound still shows dependencies rather than one side of them.
- `cohort` — an explicit recipe id set, which is how a search or category filter is applied, resolved BEFORE the bound is spent so the bound never discards the recipes the GM searched for.

**An unscoped system over the bound returns no graph and says so.**
It MUST NOT return an arbitrary 500-recipe slice.
There is no comprehensible 500-recipe subset of an unscoped 10,000-recipe corpus, and a rendered slice would be read as the system.
The query instead reports that a scope is required, together with the true recipe count, so the GM can scope the question or ask for the full graph explicitly.

**Disclosure is mandatory and is carried in the data.**
Every graph result carries a bound descriptor stating the scope, the budgets in force, the system's total recipe count, the candidate node count where it is exactly knowable, whether the result is complete, and which budget stopped it.
A view rendering a result whose bound is not complete MUST state plainly that it is showing a bounded neighbourhood rather than the whole system.
Filtering or laying out a graph carries the descriptor through unchanged: neither operation can make an incomplete graph complete.

**The full graph stays available on explicit request only.**
An explicit unbounded request lifts both budgets; it is never the default, and it does not make the result complete by assertion — the descriptor still reports what was produced.

**Indexes are retained, not rebuilt per interaction.**
The producer/consumer relation is indexed once per recipe revision, keyed on the revision token `RecipeManager` mints for the selected system, and re-queried for every filter or search interaction.
A definition change advances the token and rebuilds; nothing else does.
The index stores the relation THROUGH components and expands neighbours on demand rather than materialising recipe-to-recipe adjacency, because that materialisation is the same producer x consumer product the bound exists to prevent.

## Environments Tab

Only shown when `features.gathering === true` for the selected crafting system.

Current GM editor behavior:

- The tab is hidden when the selected system does not enable gathering.
- The admin shell falls back to a visible tab when system or feature changes make `Environments` unavailable.
- The tab loads the selected system's environment list from the gathering environment store.
- Environment list and draft records are cloned before exposure to the Svelte view.
- The selected draft can edit environment name, description, enabled state, `selectionMode`, and optional `sceneUuid`.
- The selected draft can edit a player-facing environment image independent of any linked scene.
- The selected draft can edit gathering composition tags: multiple `biomes` and multiple `dangerTags`.
  Geography is no longer a composition tag and the legacy single-`region` selector has been removed; geography is authored as realm membership (see the realm multi-select below).
- When `gatheringRealmSettings.enabled` is `true`, the environment editor surfaces a multi-select **realm** chip control (`includedRealmIds`) mirroring the biome selector, sourced from the system's `GatheringRealm` records.
  When the toggle is off the realm control is hidden entirely.
  When the toggle is on but the world has no realms yet, the control shows a muted empty line pointing the GM to create realms under World > Realms & travel first, and says they are shared by every crafting system.
- The selected draft can edit risk display/evidence and risk-to-danger matching evidence where supported.
- The selected system's Gathering Settings tab configures d100 reward selection, event selection, limits, and event outcome through `gatheringConfig.systems[systemId].rules`.
- Gathering Settings is a tab view, `gathering-settings/GatheringSettingsView.svelte`, drawn with the shared `EditorTabs` primitive beside the inspector rail: `Readiness`, `Rules`, `Economy` and `Conditions`, in that order, opening on `Readiness`.
  No tab is drawn for a section that does not exist yet.
  The view owns the mode route, so a staged mode survives a switch to another tab and back; only the confirmation's Save writes it, and Keep, a tab switch, a system switch or leaving the screen writes nothing.
  A system switch shows `Readiness` again and discards the staged mode.
  While a staged mode waits and another tab is open, the `Readiness` tab carries `EditorTabs`' named dot mark, which says a mode change is waiting on it.
  `Readiness` holds the mode cards, then the Readiness findings: the system's gathering findings from the same system validation report and filter as the snapshot headline, critical first, then warnings, then info.
  Its head counts them with one `Chip` per severity, toned by its severity above zero and neutral at zero, keeping its glyph and label.
  Each finding is a `Callout` toned by its severity: a finding about a record is titled with the record's name over its Validation sentence, and one about no record, the gathering check or the Tasks library, is titled with the sentence; a line names only the kind of place it lives in, and a finding whose link the table does not know names none.
  Every finding offers an Open button that follows the System Overview › Validation deep link for its issue: an environment, or a task or event inside one, opens that environment's editor; a gathering task's own finding opens the task editor; the gathering check opens the Gathering check; the Tasks library finding opens the Tasks library.
  Only a finding whose link has no record to open offers no button.
  The button's visible text is short, and its accessible name contains it and adds the record's name where it opens one.
  With no gathering findings it draws a success callout saying nothing needs a look.
  `Rules`, `gathering-settings/GatheringRulesTab.svelte`, holds the system's Gathering Rules, below a note that they apply in every environment.
  Under an `Applies in every mode` heading, a grid of rule cards draws Events, Event outcome, Event visibility, Biome modifiers, Blind candidate gate, Blind reveal, Reveal scope, Tool breakage outcome and Modifier mode, in that order.
  Each card, `gathering-settings/GatheringRuleCard.svelte`, is an `InspectorCard` with the rule's glyph and title, a help line, a full-width `Select`, and a `Caption` saying what the chosen value does.
  Rewards and Events offer All, Highest ranked, Rarest, Limit, and Limit to the rarest; the two limited values reveal the limit `Stepper` inside the card, and Event outcome offers no per-event value.
  Below them, `gathering-settings/GatheringModeRules.svelte` draws the saved mode's own rules under a `{mode} rules` heading: `d100 roll` draws Rewards and then Award gathering results on failure, `Routed by check` draws Map failure tiers, `Progressive` draws Roll events and Component complications, and `Simple` draws Award gathering results on failure; a system that stores no mode draws Rewards first in the shared grid and no mode section, and no other mode draws Rewards.
  Each switch is a card in the rule cards' frame, `gathering-settings/GatheringModeToggleCard.svelte`: the glyph and title with a `StatusToggle` announced as a switch after them, the help line, and a `Caption` saying what the switch does now.
  Map failure tiers and both results-on-failure switches are the gathering check's `failureResultPolicy`, the setting Checks › Gathering's failure result card also writes, through the same store method; each screen shows the other's write, and a write while a Checks draft is staged leaves the draft as it was.
  The switch is on unless the policy is `never`, and a junk value reads as the `perRecord` it normalizes to; turning it off writes `never`, and turning it on writes `perRecord` only from `never`, so an `always` set on Checks is kept.
  The policy applies in `Routed by check`, in `Simple` when its check rolls, and in `d100 roll`; while the gathering check is off, Simple's switch is unavailable, keeping its tab stop, and its caption says a Simple attempt can't fail while its check is off and where to turn it on, whatever the policy.
  d100's switch reads no check, because its failure rule, triggers and events fail an attempt with the check on or off.
  The help of both names Checks › Gathering's failure result as the same setting.
  Component complications reads the rules' `progressiveComplications`, off only for a literal `false`, and writes that field; while it is off, Component Studio's complications section marks gathering `off` in its header pill and its Applies-to chip, with a sentence under the section's lead saying the complications are switched off in the gathering rules, rather than counting it as active.
  Roll events reads the rules' `progressiveEvents`, off only for a literal `false`; turning it off writes `false` and turning it on removes the key.
  The tab follows the saved mode, never one staged on `Readiness`.
  In a `Progressive` system whose events are off, the Events rule is a read-only `Select`, its limit stepper is off, and its caption says that it is not used and where to turn events on.
  Event outcome and Event visibility stay editable there, and their captions add what each still decides: Event outcome applies to an event a check trigger forces, and Event visibility decides whether players see which one it was; with events on all three are edited as in every other mode.
  A card's title names its `Select`, and clicking the title focuses it without opening it.
  Each change writes its one field for the selected system, and opening the tab writes nothing.
  A write that fails or that the store refuses, a switch's included, keeps the stored value shown and tells the GM, with an error notice, that the rule was not saved.
  `Economy` holds no mode section: a neutral callout says stamina and resource nodes are independent, above a Stamina card and a Resource nodes card, each an `InspectorCard` with its own `StatusToggle` switch in the head.
  The Stamina card writes only `patch: { stamina }`; switched off it says attempts cost no stamina and keeps the settings and pools.
  The Resource nodes card writes only `patch: { nodes }`, sending the whole switch and defaults draft on every change; switched off it says tasks never run dry and keeps the defaults and pools.
  Switched on, it shows the defaults for a new pool through the task card's shared pool fields, two summary sentences of what a new pool does, and a strip that counts the tasks with a pool and those empty in at least one environment, with Go to environments.
  A stepper, a select or the switch writes at once; a dice expression writes on Enter or on leaving the field, and only one that can be rolled; Chance is offered only while the stored defaults use it.
  A write that fails or is refused puts the stored block back and tells the GM that the rule was not saved, in an error notice and a polite live region; an older answer never overwrites a newer edit.
  `Conditions` is temporary: a neutral callout says times of day, weather and biomes are set per crafting system, above the condition and biome panels.
- On a gathering screen the manager's title bar summarises the selected system as its enabled task count and its environment count, as `8 tasks · 5 environments served`, under the nav's Gathering sprout, and names no mode, so a world waiting for its gathering upgrade is never claimed to have one; on every other screen it keeps the resolution mode, recipe count and system name under the information glyph.
- The Gathering Settings tab's inspector rail holds the system snapshot, `gathering-settings/GatheringSystemSnapshot.svelte`: a headline, four counts, the current world state and an attention list, read from the system validation report, the gathering slice, the system's environments, its resolved mode and the world.
  The headline is `Blocked` when the system has any gathering `critical` issue, and its body counts those issues and points to them: below on the Readiness tab, and to the Readiness tab on the others.
  Else it is `Needs attention` when nothing can be attempted, and its body names the one cause: no gathering task yet, no task or environment switched on, every task switched off by a mode change, no task switched on, no environment switched on, or no active environment offering an available task.
  Else it is `Ready to run`, noting how many gathering warning and info findings are worth a look, below on the Readiness tab and on the Readiness tab elsewhere.
  A `Blocked` or `Needs attention` headline offers Show findings, which opens Readiness and moves focus to its first finding, scrolled into view; `Ready to run` offers none.
  In a world that has not finished its gathering mode upgrade the headline is `Waiting for upgrade`, its body says to reload Foundry, and the Mode count shows a dash.
  A gathering issue is one about an environment, a gathering task or event, or a gathering entity; another activity's findings never change the headline.
  The counts are the system's environments, its enabled tasks, its events and its mode; tasks a mode change switched off are counted in the attention list instead.
  The world state is a column of `FactRow`s in a `FactList`: the current weather and time of day, the world clock, and, only while the system takes part in realms and travel, the party realm.
  The attention list is a neutral `Callout` with no leading glyph, each row led by its own glyph: whether stamina and resource nodes are on, with the characters that have pools and the tasks that have node pools, how many pools that never regenerate are exhausted, what players see of events under the event visibility rule, left out in a `Progressive` system whose events are off, and how many tasks a mode change switched off.
  The rail subscribes once, on mount, to world time and to stamina pool writes, re-reads the world clock and the stamina pools on each, and lets go on unmount.
  At the manager's stacking width, the width at which the inspector rail stacks beneath the main column, the rail's headline is hidden and the same headline leads every Gathering settings tab instead, so one copy is exposed at a time and `Blocked` is never out of sight.
  A system with gathering on that stores its mode and has no enabled gathering task raises a `warning` system validation issue, which links to the Tasks library.
  A `Progressive` system whose rules store `progressiveEvents: false` raises an `info` system validation issue, which Readiness lists as an Optional finding placed in `Gathering settings · Rules`.
  Its Open opens the Rules tab and moves focus to the Roll events switch, writing nothing; System Overview's Validation row opens the same tab.
  When an active environment is the cause, its own `critical` issue makes the headline `Blocked` instead, so the headline and the Validation count need not name the same finding.
- The selected system's Gathering Settings `Conditions` tab configures per-system `Times of day` and `Weather conditions` matching settings with enable toggles, current value selectors, add controls, label/icon-editable value pills, and selected-system cleanup on deletion; each time-of-day pill and the time-of-day add form also carry a start-hour `Stepper`.
- The Times of day panel draws the time-of-day bar: the shared range bar over one calendar day, starting at the first-listed period's start hour, with each period's name and hours inside the track and the periods in day order; the value pills keep their authored order.
  The Times of day panel spans the settings grid's full width, so the time-of-day bar has room for its periods; the Weather panel follows on its own row.
  Dragging or keying a divider sets the start hour of the period that begins there, and a drag released at that period's stored start hour writes nothing; the first-listed period's start, at the bar's two ends, is set by its stepper only.
  When the world calendar reports the time, a fixed line marks the world clock.
  A draggable dot is the current time of day: it rests at its period's centre, moves between periods, edits the same value as the current-time selector, and may sit in a different period from the clock.
  Each "+" on the rail beneath a period wide enough for two steps, unless its button would overlap its neighbour's at the panel's width (ui-visual-style § Threshold band strip), fills the add form's start hour with that period's midpoint, rounded down to a whole hour, and moves focus to its name field; nothing is created until the form is submitted.
  When the start hours do not tile the day (gathering-and-harvesting § Global Gathering Conditions requirement 26), the bar is replaced by a note naming the values to fix, and the start-hour steppers remain the only editor.
  The Times of day panel SHALL hold one persistent, visually hidden, polite live region from mount, beside the bar.
  That region SHALL carry the fallback note's text while the bar has fallen back and SHALL be empty otherwise.
  The note itself SHALL NOT carry a status role, because a live region created in the same mutation as its content is not reliably announced.
  The weather panel draws no bar.
- A plain add's start hour is seeded with the midpoint of the longest period (ties go to the first in day order, rounded down), so the day keeps tiling, and it resets to that default after each submit.
  With no tiling, it is left empty.
- The Environments editor shows current global weather and time of day as context, not as environment browse filters.
- Settings is the only primary GM UI surface for current global weather and current global time of day.
  Environment authoring may expose inherited condition evidence and future provider override evidence, but must not be the primary condition mutation surface.
- The Environments editor exposes Gathering Task and event library rows for the selected crafting system, including per-environment automatic/manual composition controls.
- In automatic composition, task and event tabs show Included, Excluded, and Non-matching record sections; excluding a record writes the matching `disabled*Ids` list and Restore clears it.
  Non-matching rows offer **Force add**, which writes the matching `forced*Ids` list and composes the record against the filter; it is the `warning`-role control above, and automatic composition is the only mode that offers it.
- In manual composition, task and event tabs show only Included in this environment and Available to add.
  Removing an included manual task or event clears `enabled*Ids`, ignores stale `disabled*Ids` and `forced*Ids`, and returns the record to Available to add according to its candidate, non-matching, or library-disabled state.
- Manual Available to add rows present Add for matching AND for enabled non-matching records — manual composition has no match filter, so it has no force add — and a disabled library note for library-disabled records.
- When the Manager Gathering `Environments` browser has no environments, its empty state keeps `Environments` selected, keeps `Create environment` available, and guides GMs to prepare Gathering Tasks plus encounter/event options before composing environments.
- The environment editor's record and summary panes are read-only: they show the selected record's hero, node count and matching evidence, and the environment's summary, linked scene and counts, and host no editing input or drop target.
- Gathering Task and event row overrides stay inside expandable rows so the default environment workspace remains scannable.
  Every composition row opens them in place through its own disclosure, whatever its section — Included, Available to add, Excluded or Non-matching — so an override on an excluded record stays editable and clearable; opening a row also selects it, and selecting another row closes the open one.
  The overrides are the task's node count (a `Stepper` from 0 to its capacity, read-only for a non-regenerating pool), the drop-rate adjustment switch, and the drop-rate adjustments.
  Collapsed rows show default-vs-override chips, enabled state, matching evidence, dirty/validation markers, and an explicit expand/collapse control.
- Expanded override panels contain per-environment override fields only; Gathering Task fields remain edited in their library surface.
- Expanded override rows are keyboard reachable, preserve focus on save/error where practical, and stack without horizontal clipping in narrow Manager widths.
- The scene link is authored on the Overview tab's Linked scene card: a Scene drop links or replaces it, a visible Unlink clears it, and a link whose scene no longer resolves reads as missing.
- Each Gathering Tasks library row SHALL be the shared `ListRow` at the default density with a 38px mark, and a disabled task's row SHALL be muted.
  Its badges SHALL be the switched-off chip, when the task is marked, and a duration chip.
  Its duration chip SHALL read "Timed · " followed by the task's compact duration, or "Immediate" when the engine reads no duration.
  Its meta SHALL be the mode count ("drop rules" in d100 and before the gathering-mode upgrade, "result sets" in Simple and Routed, "award steps" in Progressive, a Failure set counted only for a Simple task whose system's check and results on failure are on), the count of active environments, and, while stamina is on, the stamina cost.
  An active environment is an enabled environment of the system, or one with no system, that composes the task and whose conditions do not leave it waiting.
  Its trailing controls SHALL be the task's switch, which keeps the switched-off guard (unavailable, described by its reason, inert when pressed), then Edit; the row has no menu and draws no tags.
- Selecting a Gathering Tasks library row SHALL fill the inspector with that task, and with no row selected the inspector SHALL draw its empty state.
  The inspector SHALL show the task's art, name, its enabled state or, when the task is marked, the switched-off chip in place of it, and its biome, time-of-day and weather tags, an id outside the system's vocabulary drawn as stored.
  Its facts SHALL be the mode's count (drop rules, result sets or award steps, as for the row), the count of active environments, the duration, and the stamina cost while stamina is on, else the biome count; a world not yet upgraded keeps drop rules, and a label takes its singular at a count of one.
  Its list SHALL follow the mode: in d100 the drop rules, each with its authored chance before condition modifiers and events; in Simple the result sets with their result counts, the Failure set last and only where the mode count includes it; in Routed the same, each set no check outcome is assigned to by the router marked Unassigned, and a set with no name shown as Result set N; and in Progressive the award steps in authored order, each with the difficulty its component carries.
  The Failure set is left out of the list and the count, as the row leaves it out, and an empty list says so in one line for its mode.
  Its environments SHALL be every enabled environment of the system, or with no system, that includes or excludes the task, each with its composition state in one word (Included, Forced or Excluded) and a waiting mark while the conditions leave it waiting, and with none it says so in one line.
  Its foot SHALL offer Edit, Duplicate and Delete, which are the library's only Duplicate and Delete; Delete asks for confirmation first.
  After Duplicate focus SHALL move to the copy's row, and after a confirmed Delete to the next row, else to the library's Create; a declined Delete returns focus to Delete.
- Gathering Task authoring is a tabbed editor of three tabs — Overview, Results, and Validation, which renders the shared surface over the task's readiness rows at full width; the blocking rows are the errors that disable Save.
  Its header keeps the title `Edit gathering task`, and its subtitle reads the task's duration, its stamina cost while stamina is on, and the mode's count as the library row words it, joined by ` · `.
  Results opens, after its notice stack and before its first card, with the shared check-mode callout for the system's gathering mode, whose Resolution mode action opens Gathering settings on its Readiness tab; a world below the gathering-mode upgrade draws none.
  The Duration card, after the Stamina card in every mode and not gated by the system's Time requirements switch, draws the five-unit `DurationField`, a head chip reading the compact duration or `Immediate`, and a Clear duration action that writes null.
  An edit writes positive whole counts of the five units, or null, and an edit that means the value the card opened with writes that value back unchanged.
  A stored value the engine reads otherwise (weeks, another key, a fractional count or an unusable field) draws a warning `Callout` naming the stored fields and what players wait, or that they cannot start the task, and is not rewritten until the GM edits a unit; the Validation tab warns under Overview and its View focuses the first unit.
  An unusable field reads `Invalid duration` on the head chip, the editor header, the task browser row and the inspector, and the Validation tab shows it as one blocking row under Overview, not as a result issue, while Save stays blocked.
  Clear duration moves focus to the first unit, and the warning describes the units' group.
  Overview keeps the inspector column, which shows `How players see it`: the draft drawn by the player app's own gathering task row at authored chances, inside an inert wrapper, as a targeted place's player with every required tool and the full node pool would see it.
  A `Preview available nodes` Stepper, while resource nodes are on and the task has a pool, and an `Owned tools` switch per Tool the task names, once each in the editor's order (the groups' members, then the single Tools), all on at first, change only the preview and are never written, and both start over when another task opens; a tool that is switched off again starts on once the draft requires it again.
  A Tool in an any-one-of group says `Or {names}` beside its name, naming the group's other usable members; a Tool the task also requires alone, or a group with fewer than two usable members, says none.
  The row is blocked through the listing's own blocked-reason codes: the start gate's mode refusal while the system's check is off and the mode needs a roll, then `TOOL_BLOCKED` for a single required tool switched off here or that the library has switched off or no longer has, or for a group every member of which is, then the pool's code at a count of 0; a Tool the library no longer has draws no switch and reads `Missing tool`, as the editor's row does.
  Under them an info `Callout` explains the mode: d100 names the share of attempts that find nothing and the rarest rule's chance, or its one rule's chance when it has one, Simple what a passed and failed check award or that no roll is needed, Routed how its tiers read the roll, and Progressive how the total is spent; `Available in` lists the environments that include the draft, as the task inspector does.
  The row is hidden from assistive technology and a visually hidden sentence, which is not a live region, says it in the row's own accessible name, so the node Stepper and the tool switches are the column's only controls; Validation releases the column, and Results and Failure do in every mode that draws no rail body there.
  A Routed task's Results tab keeps the column: `How players see it` draws the player's row, its caption saying the section also holds what each outcome yields, and under the row, in the same section and before the roll, "What each outcome yields": the tiers of the draft's own projected row, drawn by the mapper the player's inspector draws them with, so they equal what a player sees, each with its band, and the mode's note says, where the check reads a biome DC shift, that each place's biomes move the DC the tiers are offsets from; an outcome the engine refuses reads "Needs setup." as the player's does, and one warning caption per cause, a success outcome no result set lists or an outcome several result sets list, names its outcomes in a localized list and says an attempt that lands there is refused, never naming a count check's Botch row; then `Try a roll`, which rolls the unsaved draft through the gathering sandbox for the character chosen in `Preview as`, and writes nothing to the world.
  The draft rolls in no place, so no event and no place modifier, under the system's own stored rules, and its caption says so.
  Before it rolls, the draft meets the static half of a player's start: a draft a player's start would refuse, such as a quantity of 0, an amount the character can't roll, or currency the world can't credit, draws no total and says, in danger ink, that a player's attempt is refused before it costs anything, in the engine's own words; any other refusal with no total says why nothing was rolled.
  The Checks sandbox rolls a task as stored and does not meet that gate.
  The shared roll draws the mode's formula, Roll, the total with one chip, and a line saying the dice, what the character's modifiers added and, where something was, the total, then the DC and the band the total met; a mode adds its own body under it, and the editor tabs that keep the column are listed per mode, so another mode adds only its own case.
  A polite live region, always present, says each roll in one sentence, focus stays on Roll, and the result is scrolled into view in the docked column.
  Routed's body names the outcome the roll reached and the result sets the engine awarded, each in quotes; the chip reads `Granted` only when the engine's own answer says the attempt succeeded and awards, and otherwise `Failed`, awarding only what the system's failure policy awards.
  An outcome no result set is assigned to, or one that several share, reads `Refused` and awards `Nothing`, in danger ink, with a sentence saying a player's attempt is refused before it costs anything, so it never reads as if it awards.
  `Failed` and `Refused` take the danger tone the Checks sandbox gives a failed and a refused roll.
  A held roll is dropped as soon as the draft, the mode, the check or the chosen character changes, a roll that answers after any of them moved is never shown, and a cancelled roll leaves the held roll as it was.
  The Stamina card's per-actor modifier rows each choose `Increase` (`+`) or `Decrease` (`-`) with a `SegmentedControl`, Increase first, beside the modifier `Select` and the `Minimum` and `Maximum` bounds, every control of the row at the 34px rung.
  A row's `Select`, switch and Remove are each named for the modifier the row picks.
  A new row takes an id no other row holds.
  Below the rows a caption says that with no modifiers every character pays the cost, or that each modifier raises or lowers it by the character's value, kept between its bounds, and the total never goes below 0.
  While the world's character modifier library is empty, Add modifier is unavailable and described by a caption naming where character modifiers are made.
  Add modifier focuses the new row's `Select`, and a row's Remove focuses the next row's Remove, else Add modifier.
  Overview's cards are, in order: identity, Biomes, When it can be attempted, Resource node, the difficulty card, Check modifiers, Stamina, Required tools, and Consumed on the attempt.
  The Required tools card draws the crafting recipe editor's Tools section over the task's `toolIds` and `toolAlternatives`: a single Tool is a bare picker row, `or…` on a row forms an any-one-of group whose box says the character needs any one of its Tools, and Add required tool offers the system's library.
  Each edit writes both fields as one patch, and removing a requirement focuses the requirement in its place, else the one before it, else the adder; an edit that leaves a group one Tool focuses the single it becomes.
  A Tool the library no longer has wears the picker row's missing face.
  The Validation tab warns once per reference to a Tool the library no longer has, which the GM is told to remove or replace, and once per reference to a switched-off Tool, which players can't use until it is switched on; each View focuses the requirement holding it.
  A Tool asked for twice, as a single and in a group or in two groups, draws a warning callout on the card and a Validation warning, saying that when an attempt uses it for both it is worn once, whose View focuses its first requirement.
  With an empty library the card draws an empty state, and, while the task still names Tools, a warning callout whose Clear required tools writes both lists empty; that reference's Validation View focuses Clear.
  With no tool warning, a task naming any Tool shows a passing Required tools row.
  Consumed on the attempt wears an Optional chip and draws the Tool repair set's ingredient rows over the task's `consumedRequirements`: its adder offers Component, Tag and, while the system has essences, Essence, never currency or an All-of, and `or…` on a row forms an any-one-of group whose box says any one of them is spent.
  With no requirement it says nothing is consumed and the attempt costs stamina and tool wear only; a system with no components, essences or tags draws an empty state instead while the task stores none.
  A component the system no longer has wears the picker row's missing face, and an essence it no longer has draws that row's search again.
  The Validation tab warns once per group holding a row a save would drop, one naming nothing or counting below one, and once per reference to a component or essence the system no longer has; each View focuses the group.
  With no consumed warning, a task a save leaves consuming anything shows a passing consumed row.
  The difficulty card shows for a Routed task and for a Simple task while Simple's check is on; Check modifiers shows under the `bySubject` policy for those and for a Progressive task, never for d100; Stamina shows while stamina is on.
  The Biomes card lists each stored biome id as a dense row with its own Remove, under an Add biome picker in the card's head that offers the biomes not yet picked; an id outside the system's vocabulary is drawn by its id with an Unknown chip, and a d100 task's hint adds that per-biome chance modifiers live on each drop rule.
  Where the task's mode rolls a check (Simple with its check on, Routed and Progressive), the card is titled Biomes and biome modifiers and each row is a well holding the biome, a Roll expression field and its Remove: in a place with that biome the Roll is rolled once and counts toward the gathering check, a positive Roll helping and a negative one hindering, and the field's title is its value.
  A Routed task whose system's check uses relative tiers over a DC read from the task also gives each row a signed DC stepper from −30 to +30 with the DC it reaches, a positive shift making the attempt harder, and no other mode draws one.
  Where the stepper draws, and under a 1120px manager in every mode, the Roll and DC take their own line under the biome's name, so a long Roll reads whole, and nothing is cut off at 640px.
  With two or more biomes listed a caption names the system's Biome modifiers rule the terms combine under.
  A Roll or DC shift the mode does not read stays stored and a muted line says it is kept but not used.
  Simple with its check off counts, in one line, the biomes that keep a Roll or a DC shift.
  Simple, Progressive, a fixed-band Routed check, a one-DC Routed check, and a Routed check that rolls no total over a DC keep the shifts, each line saying why.
  A blank Roll or a zero shift writes none, a row left with neither is dropped, and removing a biome removes its row with it, without a further warning.
  A Roll Foundry cannot read draws a Validation warning whose View focuses that Roll, and never blocks Save, since the attempt refuses it; with every Roll readable a passing row says so.
  With no biome stored it says, in one line, that automatic environments include the task whatever their biomes.
  Adding a biome returns focus to the picker, and removing one moves focus to the next row's Remove, else to the picker.
  When it can be attempted holds the task's weather and time-of-day lists, says the current weather and time of day must each be one of them and an empty list allows any, and, for a kind the system has switched off, says that its list is not checked.
  The Results tab takes its mode's name, its mode's icon as the mode card draws it, and the strip's count: a d100 task's is labelled Drops and counts its drop rules, a Routed task's is labelled Results and counts its result sets, a Progressive task's is labelled Award steps and counts the steps the engine reads, and a Simple task's is labelled Results and counts its sets, its Failure set only while a failed check awards it.
  Its id, panel and routes stay `results`, and Validation groups its rows under that same label and icon.
  Before its drop rules it says how they are read: one short intro for the system's Rewards rule, on how order decides which hits are kept, and a well naming the Rewards, Modifier mode and Biome modifiers settings each with the line its value reads on the Rules tab, the Modifier mode line also naming where modifiers come from: biome, weather, time of day and character.
  Its drop rules are one ordered list with no pages, each rule a component picker row with its chance, the band word that chance falls in, and a Fixed or Rolled amount, with a Never granted chip on a rule the warning below names, a Legacy item face on a rule that names a pre-component Foundry item, and a count of its modifiers.
  The list is numbered and reorderable under every Rewards rule but All successful drops, and holds every rule on one unpaged list.
  Add drop rule is the list's footer, which also takes a dropped Item as an imported rule; Add drop rule focuses the new rule's component search with its list shut until the GM clicks, presses the down arrow or types, and a removed rule hands focus to the next rule's remove, else to Add drop rule.
  Opening a rule selects it and closes the rule that was open, focus inside a row selects nothing, and a rule the selection leaves stays closed until it is opened again.
  An opened rule ends with Duplicate rule, which places a copy with its modifiers after it, selects the copy and hands focus to the copy's disclosure.
  A d100 task draws a Failure tab after Drops while its system can fail an attempt: a failure rule, a check trigger that fails it, or the event outcome rule that an event fails it; its count is the Failure set's results and the events tied to failing.
  The Failure tab opens with a danger callout stating how an attempt fails, with the button that opens Checks › Gathering, then draws Simple's reserved Failure slot while the results-on-failure switch is on or while the task holds a Failure set, with Simple's policy note, and otherwise says why a failure awards nothing; removing its last row removes the set.
  Its callout's title names the failure rule, or says only a trigger or an event fails the attempt when the system has none.
  Its Events on failure list ties one of the system's events to failing at most once each, where the run's environment offers that event, and each tie leads with the event's art, names its event select by the event, and says the event Always happens, with a line saying it fires on every failure, or shifts its chance by a signed value read under the system's Modifier mode, drawn with a + above zero and a zero tick and spoken with its sign and unit; Add event focuses the new tie's event, and a removed tie hands focus to the next tie's remove, else to Add event.
  Add event, while it cannot add, says under it why: every event is tied, or the system has no events, with a button that opens Gathering › Events.
  The list is offered only where a failure rule or a failing trigger can fail the attempt, because a failure an event causes reads no tie: a system that fails only through events says so in the card's place and offers only the removal of ties the task holds.
  A Failure tab its system no longer draws opens Drops instead.
  Its Validation tab takes the full width and draws no rail.
  Its Drops tab keeps the column: `How players see it`, then `Try a roll`, whose formula is `1d100` and whose total is the attempt's one face, read by every drop rule.
  The roll lists the drop rules one row each, with the rule's whole name, which wraps and is never cut, its chance at the row's end and a meter under it; before a roll the chance is the rule's own with the task's modifier, read as an attempt reads it, and after one it is the picked character's, before place, weather and time of day, and never carries a trigger's shift, which belongs to the roll.
  Where the failure rule caps a chance, a caption says why, such as a natural 1 failing, so no chance reads above 99%.
  After a roll each rule's own row adds `Granted`, `Not kept` or `Missed` with its glyph and the least face that hits it on this roll, a trigger's shift included, so the hits and the hits the Rewards rule kept are told apart in one list; a note counts the hits it did not keep and states a trigger's shift for each rule above 0%.
  A failed roll reads no verdict and says why: the natural 1, the face under the bar, the trigger by its condition, or an event; and what the failure awards, each result with its amount, a coin by its unit and a rolled amount by its formula.
  A roll that draws no face, because no drop rule is on, draws the empty list again and says so in the live region.
  Its Failure tab keeps the column and rolls nothing, and its reading leads, with the failed-attempt card under `How players see it` after it at every width: what fails the attempt, every route that applies; what a failure awards, or Nothing and why; and each event tied to failing, a forced one as always happening at its own chance, a chance one with its chance before and after the tie under the system's Modifier mode, and one whose event is switched off listed as off; a caption says a tie works only where a place offers its event, and where only an event fails the attempt, it says that reads no tie.
  The failed-attempt card replaces the player's task card there and is for the GM alone; no player screen changes.
  Its caption reads "What a failed attempt costs and gives under this system's failure rules.", and it is drawn in the `<Card>` primitive's danger tone.
  It draws the task's picture and name, then chips of a word or two: the task's duration or Immediate, the stamina a failed attempt finally spends of the task's own stamina cost while stamina is on and the task costs any, and Node spent or Node kept while the task draws from a node pool, each as the system's failure-cost policy charges it before any check trigger.
  The rail previews no character, so the stamina is the task's cost with no character's modifiers, and its sentence says so by naming the task's stamina cost.
  A node is spent only from a pool taken on start under a policy that spends it; a pool taken on success keeps its node on every failure.
  Under `Fails on` it lists the failure rule, the event outcome rule, and A tool breaks where the task requires a tool and the rules fail an attempt whose tool breaks, in the player's words, and never a check trigger, which no player surface names; where only a check trigger fails the attempt it draws no `Fails on` part, the reading above stating every route.
  It then draws the one "On a fail" tier the player's inspector draws, from the same projected row, so its yields are the player's, and reads "Awards nothing." while results on failure are off.
  Under Events it names each event a forced tie makes certain on failure, as an event that happens is named to players, and only counts the chance ties that can still fire and each event a failing check trigger forces ("An event may also fire."), never naming one; with no live tie and no such trigger it draws no Events part.
  A closing note says, in sentences, what the policy charges of the stamina and the node; "Some failed rolls change these costs." where a failing check trigger carries a stamina or node effect, naming no trigger; and "It still uses up what it consumes." where the task consumes items.
  Validation groups its rows in tab order: the name and the difficulty tier under Overview, the name read from the validation's own name errors and focusing the name input, the drop-rule and result-set errors under Results, and a d100 task's Failure-set errors under Failure, each landing on its panel.
  A Progressive task blocks Save with no award step, with a step that names no component, and with a step whose component has no DC the award can spend, naming that component.
  It also blocks Save while it holds more than one result set, which the editor can remove, saying the runtime refuses the task until one result set is left.
  Its warnings are a routed task under a check with no outcome tiers, a routed task under a check with an outcome that has no name, a d100 task with one component on more than one drop row under a reward rule that may award only one, and a d100 task with an enabled drop rule that some face of the one d100 hits but the reward rule never keeps, read at authored chances with the task's flat modifier in each rule's effective chance and no face the system's failure rule fails, which names the rule (or counts the rules), says that it is based on the set chances, so conditions and character modifiers can change it, says to move the rule higher or change its chance, and whose View focuses the first such rule's row.
  A d100 task holding a Failure set, as one a Simple task kept, draws, while its system can fail an attempt, a passing row under Failure that says a failed attempt awards its Failure set, or that the set awards nothing while the results-on-failure switch is off; its View lands on that set.
  A d100 task whose system cannot fail an attempt, but which holds a Failure set or events tied to failing, warns under Results that neither is read until the gathering check can fail it, and its Drops tab holds both in one warning notice, in place of that warning, counting its results and its events on failure apart, with one action that removes the Failure set and every tie.
  A d100 task warns under Failure while it holds ties a system that fails only through events never reads, its View landing on their removal, and for each tie naming an event the system no longer has, its View landing on that tie's event select.
  A d100 task blocks Save while it holds more than one Failure set, or a Failure set result whose amount is not a positive number.
  The Validation tab carries a `danger` mark counting the blocking rows and a `warning` mark counting the warnings, so an issue is visible from every tab.
  On Results, the blocking notice counts the Results rows that block Save and offers an action to Validation, and each warning notice is the Validation tab's own warning row, in the same words.
  The editor's tab bar is fixed, as the recipe and environment editors' are: the tab bar and the page notice position sit above the tab panel, and the tab panel is the scroller.
  At the manager's stacking width, a d100 task's Drops and Failure tabs stack their rail beneath the editor without moving the nav, so a tab switch never moves the tab bar.
  Where the system stores Progressive, a Progressive task's Award steps tab authors its one result set as the ordered stage list, each step showing its component's DC and an Edit to that component.
  It opens with the heading `Award steps` and an intro: the same award-card sentence `Try a roll` states, from the same reader and keys, then that DCs are set on the component and a component can appear more than once to award several of it.
  Between the intro and the list sits the recipe's `ToggleCard` "Allow player result re-ordering", whose sub-line says players may drag the steps while it is on and that the order is fixed while it is off; on clears `allowPlayerResultReorder` from the draft and off writes `false`, each through the task draft and Save, so an absent key and a stored `true` both read as on and switching off then on again leaves the draft as saved.
  Each step shows the plain text `Reached at ≥N` beneath its DC, the least total that reaches it under the system's award card, read by the same reader as `Try a roll` so the two never differ; a step whose component has no DC of 1 or more reads `No DC` and shows beneath it, in the danger ink, that it needs a DC before the task can be saved, its controls still on one line.
  The threshold is `ProgressiveStageList`'s opt-in `thresholdOf`, which the recipe and salvage lists do not pass, so they draw nothing new.
  A task with no step draws one empty state that says a task with none cannot be saved, above the `Add award step` adder; each pick appends a new step of one, so a component picked twice is two steps.
  A Progressive task still holding several success sets from another mode keeps the heading and the re-ordering switch, and draws its sets as result sets beneath them; its intro says, as Simple's does, that Progressive spends one result set, so no attempt can start until the others are removed, which the start gate and Save already refuse.
  Over a Progressive task the Save-blocking notice counts award step issues, not result issues.
  A step's remove control is a trash glyph, so it never reads as the clear on the step's component chip.
  A reorder saves as the task's result order, and each step shows its component's gathering complications.
  Its Award steps tab keeps the column: `How players see it`, then `Try a roll`, which rolls the unsaved draft in no place, as Routed and d100 do.
  The roll lists the award steps as a numbered list in the order the total is spent down them, each row led by its rank as the editor numbers it and its component's picture, the shared fallback where the component has none, then the component's whole name, which wraps and is never cut, its DC and the plain text `Reached at ≥N`, the least total that reaches the step under the system's award card; a step whose component has no DC of 1 or more reads `No DC`, as the player's list reads it, and a danger caption leads with setting that component's DC, then says Save is blocked and a player's attempt is refused; a task with no step says it can't be saved or attempted until one is added.
  Pressing Roll on such a draft shows the shared start refusal, which names the step, and rolls nothing.
  Each step lists its component's gathering complications under it, each with the trigger sentence the component's editor reads.
  After a roll the same rows add their state from the engine's own award report, never from the total in the page: `Granted`, `Partial`, `Skipped` (covered, but the award card grants only the last step covered) or `Not reached`, each with its own glyph between the rank and the picture; a granted or partial row takes the cleared look of the yield scale, a row not reached its missed look, and a skipped row neither, and one cut with the total sits where the total ran out, between the list's rows and never one of them.
  The rail rolls the draft, which no player's start sends an order for, so its roll spends and draws the authored order.
  Each complication adds `Fires`, `Clear` or `Undecided`, each with its own glyph, as the shared complication planner plans the attempt; `Undecided` is one its own dice decide when a real attempt commits, which the roll never rolls, and a note says so.
  While the gathering rules switch component complications off, no complication reads a state, and one note says they are off.
  An attempt an event failed grants nothing: no row reads `Granted`, the covered rows read `Reached`, no complication fires, and the note says the event failed it.
  The maths line names no DC, and a note counts the steps granted and partial apart; before a roll the note states how the total is spent, read from the award card.
  The live region says the count, where the total stopped and how many complications fire and are undecided.
  A held roll is dropped when a step component's DC or complications change, as when the draft does.
  Where the system stores Routed, a Routed task's Results tab is titled `Results by outcome`, with a hint that each check outcome is assigned to the result set it awards.
  Above the sets, a read-only list draws one row per outcome of the check's active list, with its band and the set it is assigned to stated as text, read through the engine's router (`routedGroupsFor`); a failing outcome assigned to no set, or any failing outcome while results on failure are off, reads `awards nothing`.
  An outcome assigned to no set, or to several, is drawn as refused and names the sets; an outcome with no name reads `Unnamed outcome` and says to name it on the gathering check.
  Each set's Assign lists the check's named outcomes, failing ones only while results on failure are on, and assigning one moves it off every other set that lists it in one write; an outcome several sets list is struck on each of them, with a hint naming the other sets.
  A set's name is optional, and an unnamed set is shown as `Result set N`, its position among the task's sets; a Failure set kept from another mode is never drawn as a set: a warning notice, `Failure set not used`, says that Routed awards the set each outcome is assigned to and how many results the kept set holds, with an action that removes it, and Save keeps it until it is removed.
  Validation blocks Save while a success outcome is assigned to no set, or any outcome to several, naming the outcomes, and warns while an outcome has no name.
  Until the world is upgraded, a task of a system with no mode has a Results tab that draws no result editor.
  It draws a neutral callout (`FABRICATE.Admin.Manager.GatheringMode.NotUpgraded`) saying the world has not finished upgrading to the new gathering modes, that reloading Foundry finishes it, and to check the console (F12) if the message stays.
  Gathering settings' Readiness tab draws the same callout where its mode cards would be.
  An open availability menu closes with its tab.
- Gathering Task authoring includes identity, image, description, enabled state, task-level time/weather availability gates, d100 drop rules numbered and reordered wherever the Rewards rule reads their order, unresolved drop-zone rows, and final chance preview.
  Each d100 drop rule carries its chance and a Fixed or Rolled amount on its row, and opens in place to its chance modifiers.
  A rule's component search finds a component by its name or by one of its tags, listing name matches first, and a component found by a tag alone shows that tag after its name.
  An empty rule's component search lists every component in catalogue order once it is focused or clicked, so a GM can pick one without typing; typing filters the list, Escape closes it until the next click, down arrow or edit, and Enter with no component highlighted picks nothing.
  The Drops tab draws no component browser: a rule names its component through its own search, and an Item dropped on Add drop rule imports a rule.
  D100 row selection is controlled by selected-system Gathering Rules, not Gathering Task authoring.
- Gathering Task authoring may also include node count, depletion timing, respawn policy, stamina cost, attempt limits, risk overrides, encounter hooks, natural expression providers, and macro providers where the selected economy/features use them.
- A Routed task's difficulty card, and a Simple task's while Simple's check is on, is titled in the word of the one value the check reads, `Task DC`, `Task target`, `Task adjustment` or `Task successes needed`, whatever the task stores.
  Its one Stepper has the `System default` placeholder and no presets, and is labelled `DC`, `Target`, `Adjustment` or `Successes needed`, or `Own DC`, `Own target`, `Own adjustment` or `Own successes needed` while the check offers tiers.
  Its hint says a value written here replaces the system's for this task, or, while the check offers tiers, that it replaces the tier's and a tier replaces the system's (`A DC written here replaces the tier’s, and a tier replaces the system’s.`).
  Under a fixed target it edits `task.dcOverride`, and a roll-under check's hint adds that the total must stay `{cmp}` it; under a character value it edits `task.adjustmentOverride`, formatted for the adjustment kind and never truncating a multiplier; under a counting check it edits `task.successesOverride` (0–20).
  Clearing it restores the default by nulling only the active field, and a dormant DC or adjustment the task keeps survives, is never rewritten and is named in its own notice (`This task keeps its own DC of {dc}.`).
  When the check uses one DC for every attempt, or routes on fixed bands, the card is drawn only while the task stores its own value or a tier, and once drawn it stays until the GM leaves Overview, so clearing the last value keeps the card and the focus; a `Callout` above the switch says the check ignores this task's own difficulty and that it stays stored, and the card's hint reads `Used when the system reads each task’s own difficulty.`; the Stepper stays editable, is described by the callout, and Player sees reads the system's own value.
- While a check is there, it does not route on fixed bands, and it stores tiers or the task names one, the difficulty card opens with a `Difficulty source` `SegmentedControl`: `From a difficulty tier` and `Override`.
  The switch and the `Select` or Stepper share one wrapping row, with the caption beneath it.
  It reads `Override` while the task stores its own value in the evaluation's field, else `From a difficulty tier`; mounting the card, or choosing the side already chosen, writes nothing, and neither side writes `checkTierId`.
  `From a difficulty tier` draws the `Difficulty tier` `Select`, each tier labelled `name · DC n`, its default row clearing `checkTierId`, with a caption saying the task tracks the named tier.
  Choosing it from `Override` nulls the field and keeps the number until the GM leaves Overview, and `Override` draws the Stepper seeded with that number, else the tier's own value, else the system's, with a caption saying the value is fixed to this task and ignores the named tiers.
  A Routed task whose check grades on relative outcome tiers reads, as the card's hint, that every tier is an offset from the task's DC.
  A tier since deleted stays selected as `Deleted tier`, marked invalid and described by a warning `Callout` that says what the task rolls against instead (`This tier was deleted, so this task rolls against the system DC. Choose another tier.`).
  The task's Validation tab raises the matching warning under Overview, whose View opens Overview and focuses the select on the tier side, or the source switch on the Override side.
  Under one DC for every attempt the select stays editable, is described by the card's ignored notice, and raises no warning; under fixed bands, or with no check, it is not drawn.
- Reusable event authoring includes name, image, description, enabled state, danger/match tags, d100 drop rate, and modifier provider evidence.
- The selected-system inspector exposes the WORLD character modifier library for gathering, with add/edit/delete controls, opt-in preset seeding when supported by the active Foundry system, and stale-reference evidence for rows that still point at deleted modifiers.
  The inspector projection is an explicit allowlist, so neither library may be projected off the crafting system any more: a field omitted there is invisible to the UI, and one projected from the system would show a stale copy the corpus no longer carries.
- D100 drop row and event editors expose character modifier references with modifier selection, `+`/`-` operator, optional min/max bounds, per-row override fields, and clear GM-facing evidence without leaking expression or macro internals to non-GM blind history.
- The settings/tag area can edit gathering vocabularies for biomes and danger.
  The legacy `regions` vocabulary dimension has been removed (geography is not a composition tag); geography is authored as `GatheringRealm` records under World > Realms & travel > Realms.
  Weather and time-of-day vocabulary editing lives in the Gathering Settings `Conditions` tab's condition panels.
- The editor keeps core environment identity separate from task/node authoring.
- The editor allows environments to exist without a linked scene.
  Scene link controls are optional access/evidence controls, not the identity of the environment.
- The editor should group rich gathering authoring into Overview, Location, Conditions, Tasks / Nodes, Results, Risk / Encounters, Economy, Visibility, and Advanced sections or equivalent groupings.
- Conditions authoring shows which task availability, yield, risk, stamina, or difficulty modifiers are active.
- Tasks / Nodes authoring exposes task identity, enabled state, current node count, max node count, depletion timing, respawn policy, next respawn evidence, and manual restock controls when node economy is enabled.
- A gathering task with no node pool is unlimited, and its Resource node card says so and offers Add node pool, which copies the system's Node Pool Defaults into the task by value; a later change to the defaults changes no task.
  The card draws its pool fields only for a task with a pool, a stored `max` of 0 included, and a node count left empty removes the pool; no other field creates one.
  While resource nodes are off the card draws no fields and says so, and that a stored pool is kept.
  A respawn dice expression that cannot be rolled, or that reads character data, marks its field invalid and replaces its help with the error, and the task still saves.
  An interval of 0 marks its field the same way, since nodes never come back at 0.
- Manual restock controls are GM-only and show whether they affect current count, max count, or both.
- Economy authoring shows each limit's own switch, stamina and resource nodes, and exposes a limit's controls only while it is on.
- Economy authoring SHALL expose no resolution control.
  A crafting system's gathering mode is chosen on the Gathering settings mode cards (`gathering-and-harvesting/spec.md` § Gathering Resolution Mode), and no task offers a mode of its own: its Overview tab draws no mode control, so no task can appear to override the system.
  The economy block's retired `economy.resolutionMode` is a key that no UI edits, the Economy view never sends and the service drops.
  The Checks › Gathering editor and the component editor's progressive-DC gate read the system's mode.
- Stamina authoring exposes system-level stamina configuration, including max/current provider strategy, regeneration mode, regeneration rule, manual adjustment permissions, and task stamina costs.
- GM controls allow authorized GMs to manually set an actor's current gathering stamina and, when Fabricate owns the maximum, maximum gathering stamina.
- Risk / Encounters authoring exposes environment risk, task risk overrides, encounter table links, trigger hooks, and player-facing risk copy.
- Encounter controls are optional and must not require every gathering task to have an encounter table.
- Attempt limit authoring exposes limit scope, max attempts, time window, recharge policy, probabilistic recharge settings, manual recharge controls, and current counter/recharge evidence.
- Blind environment authoring allows multiple tasks, hide-by-default behavior, blind task-selection strategy, progressive reveal toggle, reveal scope, reveal triggers, manual reveal, and reset/revoke reveal controls.
- Developer/API configuration should expose hook enablement notes, chat message settings, provider diagnostics, and integration-safe identifiers for environments, tasks, nodes, stamina, attempt limits, encounters, and reveal states.
- Chat message controls should allow GMs to choose which gathering lifecycle events produce chat messages and whether GM diagnostics are whispered/restricted.
- The editor evidence column should preview the player-facing environment card, task availability, modified yields/costs, risk, encounter hooks, stamina cost, and validation.
- The selected draft can add, select, duplicate, delete, and reorder tasks.
- The selected task can edit `name`, `description`, `img` and `enabled`; its mode is its system's.
- The selected task can add, rename, delete, and reorder result groups.
- The selected task can add, edit, delete, and reorder component-based results within a result group.
- Editable result fields are `componentId` and `quantity`.
- The selected task can add, edit, and delete catalysts.
- Editable catalyst fields are `componentId`, `degradesOnUse`, `destroyWhenExhausted`, and nullable `maxUses`.
- Catalyst `maxUses` is validation- and runtime-relevant only when `degradesOnUse === true`; when degradation is disabled, `maxUses` is ignored.
- The selected task can enable, edit, and clear a visibility gate.
- Visibility-gate authoring is formula-only: it uses a `formula` and a `threshold` field, with no provider select and no macro UUID field.
- Incomplete visibility input is local UI state only and must not be sent to the environment store until both fields are present.
  Clearing visibility calls the store only when a committed visibility gate exists.
- The selected routed task can edit `resultSelection.provider` as `macroOutcome` or `rollTableOutcome`.
- Routed `macroOutcome` authoring uses available script macro options for `macroUuid`.
- Routed `rollTableOutcome` authoring uses a UUID text input for `rollTableUuid`.
- Checks › Gathering's Progressive Outcomes edits the award rule as one of three cards that write `progressive.awardMode` and `progressive.awardStages`: Award every step met (`equal` or `exceed`, `all`), Award the highest step only (`equal` or `exceed`, `highest`), and Allow a partial award (`partial`, `all`).
- Progressive check authoring is formula-only: it uses a `formula` and an optional `threshold` field, with no provider select and no macro UUID field.
- Progressive difficulty is displayed from the selected managed component difficulty; result-level inline difficulty is not persisted.
- Managed item options are prepared by the admin store/root and passed into the environments tab; the tab does not perform Foundry lookups.
- Task, result-group, result, catalyst, visibility, result-selection, progressive, check, time-requirement, and failure-outcome mutations preserve other nested task configuration.
- Dirty state is tracked for the selected draft, and save/cancel affordances are visible.
- Creating a new environment persists a disabled draft shell with one disabled placeholder task for validation compatibility.
  New draft placeholder result groups receive immediate IDs so they can be edited before save/reload.
  This shell is not a configured player-visible gathering path until configured and enabled by the GM.
- Duplicate, delete, and reorder actions use gathering environment store methods.
- Delete requires confirmation and cleans referenced active and historical gathering runs through the store.
- Store-owned task/result/catalyst/visibility/result-selection/progressive/check/time-requirement/failure-outcome callbacks are delegated through the admin store and remain inside the environment draft save/cancel flow.
- The selected-task time-requirement editor supports clearing `timeRequirement` for immediate resolution and editing minutes, hours, days, months, and years for timed tasks.
- The selected-task failure-outcome editor supports clearing to default failure feedback plus text and macro custom outcomes, with failure-outcome `mode` switching (`text`/`macro`) clearing stale fields from the prior selection.
- Save-blocking validation exposes a localized summary, inline field-addressable errors, `aria-invalid`, `aria-describedby`, keyboard focus to the first invalid field after failed save, and persistent stale-reference warnings.
- Validation identifies invalid node counts, invalid respawn policies, invalid stamina formulas/providers, invalid condition modifiers, invalid encounter table links, invalid attempt-limit settings, and risk values outside supported vocabulary.
- Narrow-window layout behavior is implemented with app/container-width rules so list/editor panes and advanced controls remain reachable in resized Foundry windows.

Validation rules from `gathering-and-harvesting/spec.md` must be enforced before save.

The environments editor must block save when:

- `selectionMode === "blind"` and multiple tasks can be selected without valid blind-selection/redaction configuration
- `selectionMode === "targeted"` and the environment has zero tasks
- a task is missing required routed or progressive fields
- a task's result groups violate reserved failure keyword rules

## Gathering Event Library

When `features.gathering === true`, Manager must expose reusable event library authoring as a dedicated route or as a nested reusable library surface inside gathering tasks or gathering settings.

Event library authoring must support:

- create, edit, duplicate, delete, enable/disable, search/filter, and usage evidence
- deletion confirmation when events are used by environments or tasks
- rows showing name, image, description summary, enabled state, danger tags, biome/weather/time matching tags, drop rate, and modifier provider evidence (geography is no longer a matching tag — the region picker, filter, and per-row region chips were removed from the task and event editors and browsers)
- validation for drop rate, tag vocabulary values, provider configuration, and unsafe deletion
- composition surfaces that attach or toggle matched reusable events without editing reusable event definitions inline

Player-facing event copy is framed as a neutral encounter (a travelling merchant as readily as an eruption) rather than danger-first, while the danger axis itself is retained:

- Timing and locality copy reads as a neutral encounter (for example "When & where it happens" rather than danger/hazard framing).
- An environment's player-facing event presence reads neutrally (for example "This area has events in store." and "The events here are hidden until you gather.").
- Event-outcome copy uses event terminology (for example "If an event occurs, your gather still succeeds." / "…the gather fails.") rather than risk/hazard terminology.
- Copy that legitimately describes the danger axis (for example "Danger tags let environments opt in…") is retained.
  The d100 result-group validation copy still reserves the failure aliases (including the former miss/`hazard` terms) as forbidden result-group names — this is the failure-keyword concept, not the Gathering Event concept.

## Counters Screen

The Counters screen lists the system's Counters as an ordered, expandable list whose order is the persisted order.
Each row shows its name, its limit, and its usage: "1 action" or "{n} actions" and "1 step" or "{n} steps" for the Crafting Actions and recipe steps that use it, then "1 other use" or "{n} other uses" for the Action Adjustments, Every-session Effects and Start Rules that name it, or "Not used yet" when nothing does, so a row never reads as unused while its delete confirmation lists a use.
An expanded row edits the name, a GM-only description, and the Limits choice of No limit, Per recipe or Global.
Global edits fixed bounds, Per recipe edits default bounds a recipe may override, and No limit hides the bounds without discarding them.

- Edits apply as they are made, and the screen has no Save.
- An empty name, or one that matches another Counter's name ignoring case and surrounding space, is shown as an error and is not written.
- A row whose persisted name duplicates another Counter's shows a "Duplicate name" chip, and the last such row, in the persisted order, stands open on arrival, because one row is open at a time; a row the GM opens afterwards takes its place.
- A minimum above a maximum is written, shown as an error on the row, and reported as a blocking readiness issue.
- A new Counter's id is derived once, when it is created, from the label it has then: camelCase, falling back to `counter` (or `action`, `cost`, `effect` for those lists) when the label has no ASCII letter or digit, prefixed with that word when it begins with a digit, and given a numeric suffix until unique in its list.
  It is never changed, so renaming a Counter rewrites no expression.
- Reordering is keyboard-accessible, with the new position announced, through the shared list contract, and it is unavailable while a search is active.
- The screen offers search with a shown-of-total count, an empty state with "New counter", and a separate state for a search that matches nothing.
- Deleting a Counter confirms through the Manager confirmation dialog, announces "{name} deleted." through the screen's own live region, which outlives the list when the last Counter goes, and moves focus to the next row, the previous one, or the adder.
- The screen shows only a blocking notice and lists nothing, and the rail shows no Counters or Actions count, when the system's iterative settings were made by a newer version of Fabricate.

## Actions Screen

The Actions screen lists the system's Crafting Actions as rows or as cards, with search, the filter toggles "Rolls check", "No check" and "Has issues", and a category filter.
Each entry shows its icon, label, description, Counter costs, materials, whether it rolls the crafting check, its effect count, and a blocking count when it has blocking issues.
The blocking count counts only critical readiness issues, while "Has issues" matches an entry with any readiness issue, a warning included.
Opening an entry opens the Crafting Action editor.

- The toggles combine, so "Rolls check" with "No check" matches nothing and the screen offers Clear filters.
- The category filter offers each category once, ignoring case and surrounding space, under the spelling met first in the library's order.
Choosing it lists, and its count hint counts, every Crafting Action filed under any spelling of it.
A Crafting Action with no non-blank category is listed under "No category".
- The list is paged, with a page size of 10, 25 or 50, and a "New action" button follows the list or the grid.
- Search, filters, page, page size and arrangement outlive a trip to the editor and are never persisted.
- "New action" is disabled, with its reason stated, while the system has no Counters, and the empty state says Counters come before any Crafting Action and offers no button.
- With Counters and no Crafting Actions, the empty state says what an action holds and "New action" is enabled.
- The screen shows only a blocking notice and lists nothing when the system's iterative settings were made by a newer version of Fabricate.

## Sessions Screen

The Sessions screen holds a Session supply card, then a Circumstances card, an Every session card and, last, a Statuses card, for the selected iterative system; it offers no starter set.
Its lede reads "What changes between sessions in {system}: where sessions come from, the circumstance each is worked in, effects after every session, and statuses and adjustments that actions share.", circumstances ranked second among its clauses.

- The card sets the starting count, the source (No limit, Game time, GM grants, Both), the game-time interval and the bank limit, each written as it changes, so the screen has no header buttons and no screen-level Save.
- The starting count is off under No limit, and the game-time controls are off unless the source uses game time.
- Its Character sessions table lists each player character's sessions to spend at the current world time, searchable by character or player and paged at 6, 12 or 24, with a per-row stepper and undo, and "+1" for the rows shown.
  Its caption states once "{shown} of {total} characters", or "{shown} of 1 character" for a roster of one, where {shown} counts the rows the search matches across every page and {total} counts the roster; an empty roster reads "0 of 0 characters" and offers no search.
- Its own Discard and Save write only the changes, as additions, to each character through `adjustCraftingSessions`, under a hint that says the counts live on the characters; Save reads "Saving…" while it is out.
  A Save that got no answer is retried under its own `requestId`, so it applies once; once an answer lists rows, only the failed rows are retried, under a fresh one, and a failed row stays unsaved under an assertive danger notice above the table that names the failed characters and the reason.
- A changed row is marked in the table's info tone and a failed row in its danger tone, and the row's own text and control names state the change too.
- While a Save is out or its Retry is pending, the rows and "+1" are held, so the Retry re-sends exactly what may already have applied; Discard drops the rows and the pending Retry together, and the leave prompt's Save is that Retry.
- A Save, its Retry and the lock belong to the system they were made in, and an answer arriving after a discard or a source switch settles nothing.
- A count re-reads at each world-time tick and on any write to a character's Session Supply, and an unsaved change is held as an addition, so accrual or a spend never changes a grant.
- Its rows are editable only under GM grants or Both; under No limit its rows stay readable, searchable and paged, while its steppers, adders, undo and Save are off; and switching to a source without grants discards unsaved rows.
- Leaving with unsaved rows, a switch to another system included, asks before discarding them.
- A row re-reads when its character's name, art or player changes, and the roster is walked only while this screen shows it.
- A policy kept as authored shows only a blocking notice naming it, whose Reset to defaults writes the default policy, its one way out; a library made by a newer version of Fabricate shows only that blocking notice and writes nothing.

- The Every session card lists the effects applied in order after each session, as always-open numbered rows that can be reordered and removed with no confirm.
  Each row's header line, beside its number and controls, holds the "Description" players see; its body holds a counter change (operation, counter, amount) and Only when rules (empty applies after every session) with All or Any; an empty list says nothing happens between sessions.
- The Statuses card lists the statuses as always-open numbered rows that can be reordered, in the order the player's chips and the Preview use.
  The Status "Name" is the row's header line, beside its number and controls; the body holds the Description and the Max stacks on one line, then "Applied by {n} actions", "Applied by 1 action" or "Not applied by any action yet", then the status's Adjustments.
  A status's Adjustments are the Action Adjustments whose While rules say that status is active, drawn in line, in library order, each as its Effect and While controls and summary, with no name field, in its own box with a bin button on the Effect line that removes it with no confirm, and under the first such status in the list so none is drawn twice; the While rule that names the status alone is kept but neither listed nor offered, no Active status source is offered there, and the remaining rules all must hold; "Add adjustment" inside a status appends an adjustment whose While rule says the status is active and focuses its first control, and a status with none says so.
  The Max stacks stepper is as tall as the Description input beside it.
  A duplicate or empty name is shown as an error on its row and not written.
  Deleting a status asks first, naming every use.
- The Circumstances card's switch writes at once; off, the card says every session plays the same way, and turning it on with no circumstances seeds Normal (1–75) and Good (76–100, +2, then Normal always), starting Normal.
  On, it sets the first session's circumstance and the circumstance roll, read as "Rolls {lo} to {hi}" for an exact roll or a constant, else "Dice and character data".
- Its circumstances are always-open numbered rows that can be reordered.
  Each line holds, each under its own label, the Circumstance name, the Colour, the range on the Circumstance roll with its odds ("N%" exact, "≈N%" from 4000 seeded draws, "Follow-up only" with no range, "Varies" for a roll that reads workpiece state) and the Check bonus.
  Under the line are the description players see and Next session: what follows it, Roll again (read "on the circumstance roll.") or another circumstance, always or only on its own roll and range, which keeps that roll and range when switched back.
  A blank range end is no end, never 0, and a rename keeps the circumstance's id.
- "Add circumstance" appends a lavender, unranged "New circumstance", the start when none is chosen; an empty list while on and a missing first session are marked, and deleting a circumstance asks first, naming the start, the circumstances it follows, the step lists, the rules that name it and `@circumstance` expressions.
- The Sessions rail item counts the circumstances while they are on, and never raises the Crafting group badge.
- A range that overlaps another or is inverted marks both its ends.
- A circumstance block kept as authored shows a blocking notice in place of the card's controls and writes nothing.
- A Status's Adjustments are its Action Adjustments, drawn inside its row under "Adjustments"; the Sessions screen has no Adjustments card, and no Action Adjustment that applies regardless of status.
  An Action Adjustment with no While rule naming a Status is drawn nowhere.
  Each is open, has no name field, and holds an effect sentence: Increase, Decrease or Multiply, the cost, increase or reduction, of all counters or one counter, from the actions it applies to, by an amount, with a bin at its end that removes it with no confirm.
  "From" is a searchable picker grouped as All actions first, then categories, then actions.
  An Action Adjustment's stored "From" category that names a listed action category, ignoring letter case and surrounding space, is shown as that category: the picker lists it once, under Categories, and the trigger reads its name.
  The Action Adjustment's summary sentence names that category the same way the trigger does.
  A stored category that matches none is still listed, as stored.
  Nothing is written until the user picks.
  "All counters" is written as no counter, never a stand-in id.
  The row restates itself as one sentence, counting only the rules it shows, and holds extra While rules that must all hold; with none it says it applies whenever the status is active, which is not a fault.
  The controls and the sentence both say "all counters" and "all actions".
  An Action Adjustment that cannot be read, or that matches no action, is marked on its row as Validation reports it, and one that cannot be read states no sentence.
  A Status with Adjustments notes that increases and decreases apply before multipliers, whatever the order.
- An amount offers as tokens only the roots its field may read, so a starting value never offers `@counter` or `@sessionCount`.
- Every card writes as it is made, and none of the Circumstances, Every session or Statuses cards draws for a library made by a newer version of Fabricate.

## Action Editor

The Crafting Action editor edits a staged copy of one Crafting Action, saved by "Save action".
Leaving it with unsaved edits runs the Manager confirm-discard route-exit guard.
Its header shows `Ready` or the Crafting Action's blocking count, from the same readiness evaluation the Validation tab reports, computed against the unsaved edit.
That status is drawn as the recipe editor draws its own, beside the title at the header rung, from the one status table both editors and the Recipes library row read.
The count and the blocking notice count only critical issues, so a Crafting Action with only warnings reads `Ready` and each warning is drawn only as its field mark.

- A Crafting Action with blocking issues still saves, and the editor states that players cannot take it until those issues are fixed, marking each affected field.
- Identity edits the icon, the label, a player-facing description, and categories, chosen from the categories the system's Crafting Actions already use through a staged set picker, or created in place.
  Each chosen category is a removable token whose cross removes it at once.
  While every category the system's Crafting Actions use is already on the action, a note under the category Add reads "{label} is already in every category.", where `{label}` is the action's draft label.
  The category Add stays enabled, because its panel is also where a category is removed.
  With no category in the system the note is hidden.
- Creating a category refuses an exact case-insensitive duplicate and suggests a near match.
- "How it is taken" edits whether the Crafting Action is taken as a Crafting Session (the default) or as a free action, and its availability rules, combined as All or Any.
  A free action says that nothing counts down, that every-session effects do not apply and that the circumstance stays.
  An availability rule may test whether a Workpiece Status is active, as "includes" or "doesn’t include" one or more statuses, offered only while the system has statuses.
  In every iterative rule list, a status or circumstance rule's chosen members are removable tokens whose cross removes one at once.
- "How it is taken" also edits the Character Prerequisites a character must meet, picked from the world library through a staged set picker whose options show each entry's test.
  Each chosen prerequisite is a removable token whose cross removes it at once.
  The picker's Add never disables, because its panel is also where a chosen prerequisite is removed.
  The prerequisite picker's Add reads "Prerequisite".
- The counter rules in "How it is taken" are each a bordered box like a cost row, up to three to a line and never narrower than a rule's whole chain, so none wraps; a narrow card has one to a line.
- An effect's workpiece rules are drawn the same way, and its amount has no token buttons under it.
  An effect's operation control, counter select and amount are all 34px, and each outcome tick is a 22px box with its outcome, a band-coloured dot and its name as plain text, level with it on one line.
  Availability rules come before Character Prerequisites.
  With none chosen, known or gone, it says anyone at the workbench can take the action, and with none in the world it offers "Manage prerequisites", which opens World › Character prerequisites.
  An id the world library no longer holds is never a picker token: it is a danger notice saying it is no longer a character prerequisite, with Remove, a picker change keeps it, and it counts in the blocking notice.
  Removing one moves focus to the next such notice, else to the picker's Add.
  The picker, the blocking notice and the Actions library's chips judge an id against the Character Prerequisite union the start refusal reads, the world library with the system's legacy copy.
- Availability, effect and every-session rules may read this session's circumstance, as "is" or "is not" one or more circumstances, offered only while circumstances are on and listed.
  A rule that already reads it keeps its source while they are off, marked with a warning that it reads no circumstance until they are turned on, and a rule naming a circumstance the Sessions screen lacks is marked as blocking.
  While circumstances are on, effect and every-session amounts offer each circumstance as an `@circumstance.<id>` token, and a cost's amount offers none.
- Costs edit an amount expression, the Counter it is paid from, and "Needs enough", and an amount may not roll dice or read the check.
  Each cost is its own bordered row with its toggle and the picker rows' subtle remove cross at the end, and its amount offers no token buttons.
  An info callout above "From counters" names what a formula can read and carries a button that opens the documentation of formulas and counter properties.
  "From counters" and "Materials" each lead with a glyph, and a rule separates them.
- "How it is taken" draws "Uses a session" over its note beside the switch, and each counter rule as a counter, a comparison and a value with the subtle remove cross, with All or Any above two or more.
- Costs also edit Materials, each used up once per Iterative Attempt from the crafting character's component sources and satisfied by any one of its options, a component and quantity or a currency amount.
  A reference to a missing component or currency unit is a blocking issue marked on its material; a currency option while the system's currency is off is marked, blocking only when every option of its material is currency.
- Check chooses between rolling the system's routed crafting check and no check.
  Choosing no check clears every effect's outcome tiers, check success and check-value comparison in the unsaved edit, which discarding it restores.
- While the Crafting Action rolls, Check shows the routed check read-only with a link to Checks, and warns when that check has no usable roll.
  Where the routed check has a name, its Check card reads "Rolls the {name}", and with none it reads as it did.
  The routed check's strip states the roll, What the roll produces, Which way is better, and Outcomes.
  A relative check's strip also states Measured against, and a `fixed`-type check's strip does not.
  Each value has one line under it saying what it means.
  The strip comes after the callout and before the difficulty, the bands and the outcome ladder.
  Its label is the routed check's Check Name, and "Crafting check" when it has none.
  The Outcomes fact reads "{n} outcome tiers", "1 outcome" for one and "Pass or fail" for two, and every check lists its outcomes in order.
- While the Crafting Action rolls a usable relative check that is on, Check offers its difficulty: the action picks Default, a difficulty tier or Custom, and sees the bands and the outcome ladder at that difficulty.
  The difficulty's caption, the hint under it naming what the number is, its picker, and any fault or kept-value note stand in a well.
  The bands and the outcome ladder follow the well.
  Only Custom enables the number, which writes the field this check reads, and a pick writes a tier or a custom value, never both, and every write keeps the values this check ignores.
  A `fixed`-type check draws no control, and a custom value kept for another evaluation is named in that value's own format, not edited.
- While the system's check is off, Check reads that every session of every action succeeds, with a link to Checks, and draws no difficulty.
- Effects apply top to bottom in a reorderable list.
- Each effect edits its name, its description, when it applies, and the Counter it increments, decrements or sets by an amount expression.
- An effect may instead apply a Workpiece Status for a Status Duration, an expression in Sessions, or until removed when the duration is empty, or remove it.
  Removing clears and hides the duration.
  An effect naming a status the Sessions screen lacks marks its target.
  The mark says the status is not set up in Sessions and asks for another.
- When it applies covers the outcome tiers, check success or failure, a check-value comparison and workpiece rules, all combined by the effect's All or Any.
- A collapsed effect reads its change, then "every session" with no condition, else "when" and its conditions named.
  The conditions are joined by "and" for All and by "or" for Any.
  Its outcomes are named and joined by "or", then the check's success fact reads "Succeeded" or its failure fact "Failed", then the check-value comparison, and each workpiece rule as its sentence.
  A caller that names no outcomes, the Recipe Preview, keeps the counted form "when {n} conditions hold".
- An effect that reads a check fact on a Crafting Action with no check is shown as a warning.
- "Duplicate" copies the Crafting Action under a new id, and "Delete" removes it after confirmation.
- While active workpieces of the system can use the saved Crafting Action, the editor states how many there are, and that they keep the version they started with.
- The editor shows only a blocking notice and no card when the system's iterative settings were made by a newer version of Fabricate.
