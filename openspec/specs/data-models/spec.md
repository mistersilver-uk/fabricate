# Data Models

## Purpose

Define Fabricate data models, persistence contracts, and macro contracts.
All stored entities are JSON-serializable and safe to persist via `game.settings` and flags.
All settings keys in this specification use the literal `fabricate.*` namespace.

Behavioural semantics are defined in:

- `resolution-modes/spec.md`
- `recipes-and-steps/spec.md`
- `recipe-visibility/spec.md`
- `destructive-changes-and-migrations/spec.md`
- `gathering-and-harvesting/spec.md`

## CraftingSystem

```js
CraftingSystem = {
  id: string,
  name: string,
  description?: string,

  // The system's picture path, trimmed, absent unless a GM set one — requirement 39.
  img?: string,

  // The Export Version: strict MAJOR.MINOR.PATCH, no default, absent unless valid — requirement 38.
  exportVersion?: string,

  // System-level invariant for all recipes in this crafting system.
  // Mode semantics and validation are defined in resolution-modes/spec.md.
  resolutionMode: "simple" | "routedByIngredients" | "routedByCheck" | "progressive" | "alchemy" | "iterative",

  // Tool-breakage authority for the whole system.
  // "toolSpecific" (default): each Tool's own breakage.mode decides whether it
  // breaks; a check NEVER breaks tools under this authority (force-break gated off,
  // though a trigger's forced outcome still applies).
  // "checkDriven": the active check's checkBreakage triggers decide whether ALL
  // required tools break; each Tool's own mode is ignored and each Tool's
  // separate checkBreakable flag decides whether it participates.
  // Normalized on read (no versioned migration) and ABSENCE-PRESERVING since 1.30.0: an
  // unauthored or unrecognized authority persists NO key at all rather than a minted
  // "toolSpecific", so the world value stays reachable. The read shape is unchanged - the
  // resolver answers "toolSpecific" when neither scope authored a token.
  toolBreakage: {
    authority: "toolSpecific" | "checkDriven", // whole block ABSENT when unauthored
  },

  features: {
    recipeCategories: true, // compatibility alias; always enabled
    itemTags: true, // compatibility alias; always enabled
    essences: boolean,
    propertyMacros: boolean,
    craftingChecks: boolean, // default false
    outcomeRouting: boolean, // default false
    effectTransfer: boolean,
    multiStepRecipes: boolean,
    gathering: boolean, // default false
    salvage: boolean, // default true (absent key defaults on for backward compatibility; an explicit false is honoured)
    chatOutput: boolean, // default true; gates the crafting, salvage, and gathering result chat cards
    refundOnPlayerCancel: boolean, // default true (absent key defaults on; an explicit false is honoured); when a player cancels an in-progress craft, ON restores the consumed ingredients + refunds the spent currency, OFF forfeits them
  },

  // SHADOWED by a world scope setting and still authoritative — requirement 36.
  categories: string[], // custom recipe categories only; reserved "general" is implicit
  // SHADOWED by a world scope setting and still authoritative — requirement 36.
  componentCategories?: string[], // default []; custom COMPONENT categories only; reserved "general" is implicit; independent of `categories`
  // SHADOWED by a world scope setting and still authoritative — requirement 36.
  categoryIcons?: Record<string, string>, // default {}; optional per-recipe-category Font Awesome icon, keyed by lowercased category name (may include "general")
  // SHADOWED by a world scope setting and still authoritative — requirement 36.
  componentCategoryIcons?: Record<string, string>, // default {}; the same, for component categories
  categoryTree?: { parents: Record<string, string>, disabled: string[], order: Record<string, number> }, // default empty; the recipe category tree, keyed by folded name (requirement 6e)
  componentCategoryTree?: { parents: Record<string, string>, disabled: string[], order: Record<string, number> }, // default empty; the same, for component categories
  // SHADOWED by a world scope setting and still authoritative — requirement 36.
  itemTags: string[],

  // Emitted unconditionally by normalization (empty array when features.essences is off).
  // SHADOWED by a world scope setting; authoritative for every key EXCEPT an INHERITED
  // section — requirement 36.
  essenceDefinitions: EssenceDefinition[],

  // SHADOWED by a world scope setting; authoritative for every key EXCEPT an INHERITED
  // section — requirement 36.
  components: Component[],
  recipeItemDefinitions: RecipeItemDefinition[],
  membershipResolvesByRecipeIds?: boolean, // default absent (falsy = legacy basis). Monotonic per-system marker recording that recipe↔book membership resolves through RecipeItemDefinition.recipeIds rather than the legacy recipe.recipeItemId scalar. Set by the first write to any definition's recipeIds, backfilled on load as a monotone OR over the persisted value, and NEVER cleared — see recipe-visibility/spec.md and ui-system-studio/spec.md.

  // NO `characterPrerequisites` KEY, and no `modifiers` key. Both libraries
  // moved to the `characterLibraries` WORLD setting, so `_normalizeSystem` emits neither
  // and its allowlist rebuild sheds any surviving legacy copy on the next save. See
  // ## CharacterLibraries, ## CharacterPrerequisite and ## ModifierLibrary below; unlike
  // currency and travel, NO participation flag stays behind on the crafting system.

  // Present only when features.salvage is true.
  salvageResolutionMode: "simple" | "routed" | "progressive",

  salvageCraftingCheck: {
    enabled: boolean,                  // on/off toggle for optional simple salvage checks
    consumption: {
      consumeComponentOnFail: boolean,  // default true
      breakToolsOnFail: boolean,        // default false; governs Tool usage/breakage on a failed salvage (see note below)
    },
    outcomes?: string[],               // routed mode
    // Salvage reuses the crafting check sub-object shapes (so the GM Checks-tab
    // editors are shared); the active one is selected by salvageResolutionMode. The
    // simple/routed default DC is the sub-object's `dc`; a per-component override
    // lives on Component.salvage.dcOverride. Salvage has no recipes, so salvage DC
    // RESOLUTION reads no `tiers`, `dcMode` or `macroUuid` on either slot (the routed
    // slot gained its own `dcMode`/`macroUuid`): `resolveSalvageDc` is
    // arithmetic over the per-component override and the slot's own `dc`. That is a
    // statement about DC resolution ALONE and not a licence to drop the fields:
    // `simple.tiers` is the preset source for the per-component salvage DC control, in
    // EVERY resolution mode including routed — see the Dynamic DC Macro Contract. No salvage editor
    // renders a tier table (the Checks tab mounts the simple editor with its DC-source
    // half hidden and the routed editor with tiers hidden), so neither slot's `tiers`
    // is authored there.
    simple: SimpleCheck,               // { rollFormula, evaluation, advantage, dc, thresholdMode, dcMode, tiers, macroUuid, checkBreakage }
    routed: RoutedCheck,               // { type, rollFormula, evaluation, advantage, dc, thresholdMode, dcMode, macroUuid, tiers, relativeOutcomes, fixedOutcomes, checkBreakage }
    progressive: {
      awardMode: "partial" | "equal" | "exceed",
      thresholdMode: "meet" | "exceed", // default "meet"; read only as a count evaluation's per-die test
      rollFormula: string,             // default ""; total drives progressive awarding
      evaluation: CheckEvaluation,
      advantage: CheckAdvantage,
      checkBreakage: CheckBreakage,    // unified per-check trigger list (force award-all/none and/or break tools)
    },

    // The SELECTION TRIPLE over the WORLD modifier library, the SAME
    // three keys `craftingCheck` carries below and emitted by the SAME shared derivation
    // (`CraftingSystemManager._normalizeCheckModifierSelection`). It is spelled out on
    // every activity rather than left implicit: the library is shared, the SELECTION is
    // not, and a reader who found it on one block and not on another would reasonably
    // conclude this activity inherits crafting's rule. See `craftingCheck` for the full
    // semantics of each key.
    defaultModifierPolicy?: "addAll" | "highest" | "bySubject" | "playerPicks",  // default "addAll"
    defaultModifierIds?: string[],  // default []
    maxModifierPicks?: number,      // positive integer; default: key absent = unlimited
    group?: GroupSettings,          // absent = not a group check; see ## Group Check Settings
  },

  // Present only when features.gathering is true. System-level gathering check
  // (gathering resolution modes simple/d100/progressive/routed). d100 stores its
  // failure rule and its trigger list; simple, progressive and routed are the authored checks.
  // A per-task DC override lives on the gathering task (task.dcOverride).
  // A system created in the manager starts with d100.failureRule "natural1".
  gatheringCraftingCheck: {
    enabled: boolean,                  // default false
    d100: {
      failureRule: "none" | "natural1" | "threshold", // default "none"; unknown reads "none"
      failureBelow: number,            // integer 2–99, default 5; read only under "threshold"
      checkBreakage?: { triggers: D100Trigger[] }, // written only when a trigger is kept
    },
    // D100Trigger: a CheckBreakageTrigger whose condition is { type: "d100Face", operator: Op,
    //   value: integer 1–100 }, the d100 face as rolled; outcome is "none" or "failure"
    //   (a stored "success" reads "none"); dropChanceShift?: integer −100–100, not 0, kept
    //   only beside outcome "none", the points it raises or lowers every drop chance above 0%.
    simple: SimpleCheck & {
      dcScope: "task" | "system",     // gathering only; absent or unknown reads "task"
    },                                 // default rollFormula ""; Simple rolls only once it is active
    progressive: {
      awardMode: "partial" | "equal" | "exceed",
      awardStages: "all" | "highest",   // gathering only; absent reads "all"; "partial" reads "all"
      thresholdMode: "meet" | "exceed", // default "meet"; read only as a count evaluation's per-die test
      rollFormula: string,
      evaluation: CheckEvaluation,
      advantage: CheckAdvantage,
      checkBreakage: CheckBreakage,
    },
    // "system" is one DC for every attempt: the check ignores every task's dcOverride,
    // adjustmentOverride and successesOverride and keeps them stored. Crafting and salvage never carry it.
    // `tiers` are the task difficulty tiers a task picks by `checkTierId`; under "system" none is read.
    routed: RoutedCheck & { dcScope: "task" | "system" }, // gathering only; absent or unknown reads "task"

    // The SELECTION TRIPLE over the WORLD modifier library, the SAME
    // three keys `craftingCheck` carries below and emitted by the SAME shared derivation
    // (`CraftingSystemManager._normalizeCheckModifierSelection`). It is spelled out on
    // every activity rather than left implicit: the library is shared, the SELECTION is
    // not, and a reader who found it on one block and not on another would reasonably
    // conclude this activity inherits crafting's rule. See `craftingCheck` for the full
    // semantics of each key.
    defaultModifierPolicy?: "addAll" | "highest" | "bySubject" | "playerPicks",  // default "addAll"
    defaultModifierIds?: string[],  // default []
    maxModifierPicks?: number,      // positive integer; default: key absent = unlimited
  },

  craftingCheck: {
    // `enabled` is ONLY the on/off toggle for optional checks (simple/alchemy
    // crafting). A check is "usable" iff its resolution mode has an authored roll
    // formula (simple.rollFormula / routed.rollFormula / progressive.rollFormula);
    // `enabled` is not a proxy for "the check works". The deprecated check sources
    // (root macroUuid, successMacroUuid, failureMacroUuid, checkSource, builtIn
    // adapter) were removed in 1.8.0. (simple.macroUuid is a different feature — the
    // dynamic-DC macro — and is retained.)
    enabled: boolean,

    // Legacy discriminator with a SINGLE valid value, `passFail`. The former
    // `tiered` / `namedOutcomes` values referenced the removed tiered concept and were
    // dead — normalization collapses any legacy value to `passFail`. No runtime reads
    // this field; crafting resolution is driven by the recipe/step resolution mode.
    mode: "passFail",              // default "passFail"

    consumption: {
      consumeIngredientsOnFail: boolean, // default true
      breakToolsOnFail: boolean,         // default false; governs Tool usage/breakage on a failed craft (see note below)
    },

    // Legacy free outcome-name list; normalized to trimmed, lowercased, unique
    // strings, defaulting to ["fail", "pass"] when absent. No runtime reads it
    // (the removed macro/provider check source was its only consumer); routed
    // outcome tiers live on routed.relativeOutcomes / routed.fixedOutcomes.
    outcomes?: string[],           // default ["fail", "pass"]

    // Per-resolution-mode check sub-objects authored in the GM Checks studio; the
    // active one is selected by resolutionMode. (Shapes: SimpleCheck / RoutedCheck /
    // CheckBreakage defined below.)
    // Slot ownership: `simple` is the SHARED optional pass/fail crafting-check slot
    // — it backs the `simple`, `alchemy`, AND `routedByIngredients` modes' check (it
    // is NOT a 1:1 slot<->mode identity; do not read it as "the simple-mode check").
    // `routed` backs ONLY `routedByCheck`'s tier-routing check. `progressive` backs
    // `progressive`. (The 1.10.0 migration moved routedByIngredients' pass/fail config
    // from `routed` to `simple`; see the migration requirement below.)
    simple: SimpleCheck,
    routed: RoutedCheck,               // plus the optional crafting-only Check Name `name`
    progressive: {
      awardMode: "partial" | "equal" | "exceed",
      thresholdMode: "meet" | "exceed", // default "meet"; read only as a count evaluation's per-die test
      rollFormula: string,         // default ""; total drives progressive awarding
      evaluation: CheckEvaluation,
      advantage: CheckAdvantage,
      checkBreakage: CheckBreakage,
    },

    // THE SELECTION TRIPLE, and only it. The LIBRARY moved UP to
    // `CraftingSystem.modifiers` in `1.22.0` — because salvage and gathering select over the
    // same entries, so it can belong to no one activity — and then OUT of the crafting system
    // altogether in `1.28.0`, to the `characterLibraries` world setting (## ModifierLibrary).
    // Each relocation DELETES the key it moved from, this level's `checkModifiers` included.
    // The SELECTION stayed here through both moves: the library is shared, the selection is
    // not. The identical triple appears on
    // `salvageCraftingCheck` and `gatheringCraftingCheck`, emitted by ONE shared
    // derivation so the three whitelist rebuilds cannot drift.
    //
    // The COMBINATION RULE, owned by the SYSTEM alone. It states BOTH how
    // the eligible values reduce to one number AND who selects them:
    //   addAll      — sum this activity's own default set. Nobody selects.
    //   highest     — the `highestModifierCount` largest of this activity's own default set
    //                 (one when absent). Nobody selects.
    //   bySubject   — the record being resolved selects, at authoring time: the recipe on
    //                 crafting, the component on salvage, the gathering task on gathering.
    //                 Rendered "By recipe" / "By component" / "By gathering task".
    //   playerPicks — the PLAYER selects, at roll time.
    // `bySubject` is a first-class rule, NOT a delegation of authority: a subject chooses
    // WHICH modifiers apply, never HOW they combine. Both selecting rules SUM what was
    // picked and are bounded by `maxModifierPicks` below. An unrecognized value falls
    // back to "addAll"; a subject never overrides this field. The `byRecipe` value is a
    // legacy READ alias for `bySubject` and is never re-emitted. `playerPicks` resolves
    // deterministically to the best legal selection whenever the roll-time prompt is not
    // offered (resolution-modes/spec.md), and is available on all three activities.
    defaultModifierPolicy?: "addAll" | "highest" | "bySubject" | "playerPicks",  // default "addAll"
    defaultModifierIds?: string[],  // default []; catalogue entries applied by default
    // The cap on how many modifiers a SELECTING rule (`bySubject`, `playerPicks`) may
    // pick; meaningless under `addAll`/`highest`, and stored regardless of the current
    // rule so flipping between the two selecting rules does not destroy it.
    // PRESERVES ABSENCE — only a positive integer is attached, so `null`, `0`, `2.5` and
    // junk all normalize to the SAME shape, key absent. Absence means UNLIMITED
    // (`Infinity`), resolved at `resolveMaxModifierPicks` (`checkModifierResolver.js`)
    // and never defaulted at this shape: a check never asked the question must not
    // silently acquire a bound that truncates subject picks already on disk. See
    // resolution-modes/spec.md §Check Source and the `1.20.0` migration below.
    maxModifierPicks?: number,  // positive integer; default: key absent = unlimited
    // How many best-ranked entries `highest` keeps. Stored only as a whole number of at least
    // 2, so a check at the single-winner default keeps its shape; absent or invalid reads as 1
    // at `resolveHighestModifierCount`. Never read by a selecting rule, and stored regardless
    // of the current rule so switching rule keeps it.
    highestModifierCount?: number,  // integer >= 2; default: key absent = 1
    group?: GroupSettings,          // absent = not a group check; see ## Group Check Settings
  },

  // Shared check sub-object shapes, reused by craftingCheck / salvageCraftingCheck /
  // gatheringCraftingCheck so the GM Checks-tab editors are common across activities.
  //   SimpleCheck = {
  //     rollFormula: string,                       // default ""
  //     evaluation: CheckEvaluation,
  //     advantage: CheckAdvantage,
  //     dc: number,                                // default 15; the default DC
  //     thresholdMode: "meet" | "exceed",          // default "meet"
  //     dcMode: "static" | "dynamic",              // default "static" (crafting only)
  //     tiers: { id, name, dc, adjustment, successes }[], // named difficulty tiers (a recipe picks one in crafting, a gathering task in a Simple or Routed gathering check)
  //     macroUuid: string | null,                  // dynamic-DC macro (crafting only)
  //     checkBreakage: CheckBreakage,              // unified per-check trigger list
  //   }
  //   RoutedCheck = {
  //     type: "relative" | "fixed",                // default "relative"
  //     evaluation: CheckEvaluation,
  //     advantage: CheckAdvantage,
  //     rollFormula: string, dc: number, thresholdMode: "meet" | "exceed",
  //     dcMode: "static" | "dynamic",              // default "static" (crafting only)
  //     macroUuid: string | null,                  // dynamic-DC macro (crafting only)
  //     tiers: { id, name, dc, adjustment, successes }[], // named difficulty tiers (a recipe picks one in crafting, a gathering task in a Simple or Routed gathering check)
  //     relativeOutcomes: { id, name, success, breakTools, dc, adjustment }[],
  //     fixedOutcomes: { id, name, success, breakTools, start, end }[],
  //     checkBreakage: CheckBreakage,              // unified per-check trigger list
  //   }
  //   // (The progressive check sub-object likewise carries a checkBreakage block.)
  //
  //   // Normalized by `normalizeCheckEvaluation`; see § Check evaluation record.
  //   CheckEvaluation = {
  //     product: "sum" | "count", direction: "over" | "under",
  //     target: { source: "fixed" | "attribute", expression: string,
  //               adjustmentKind: "add" | "multiply", baseAdjustment: number | null },
  //     pool: {
  //       die: number, base: string, threshold: string, required: number,
  //       modifierDestination: "pool" | "threshold", zeroPoolFails: boolean,
  //       explode: { enabled: boolean, faces: { kind: "best" | "from", value: number | null }, once: boolean },
  //       cancel: { enabled: boolean, faces: { kind: "worst" | "from", value: number | null } },
  //       additionalDice: { enabled: boolean, source: "path" | "macro", path: string,
  //                         readMacroUuid: string, spendMacroUuid: string, max: number,
  //                         label: string },
  //     },
  //   }
  //
  //   // Normalized by `normalizeCheckAdvantage`; see § Check advantage record.
  //   CheckAdvantage = {
  //     mode: "off" | "keep" | "bonus", extraDice: number, bonusExpression: string,
  //     offerDisadvantage: boolean, countEnabled: boolean, countDice: number,
  //   }
  //
  //   // Unified per-check trigger list. Each trigger pairs an
  //   // expressive dice-matching condition with three effects: force an outcome,
  //   // step the routed outcome tier, and/or break tools. It is the single mechanism
  //   // that subsumes the former per-die `DiceCrit` table, the separate tool-breakage
  //   // trigger list, and the retired routed `natStepping` boolean.
  //   CheckBreakage = {
  //     triggers: CheckBreakageTrigger[],          // empty list = inert; ORed for breakage
  //   }
  //   CheckBreakageTrigger = {
  //     id: string,
  //     condition: CheckBreakageCondition,
  //     outcome: "success" | "failure" | "none",   // default "none"; forces pass/fail
  //                                                // (award-all/award-none on progressive).
  //                                                // Pinned to "none" for an outcomeTier
  //                                                // condition (the routed tier is resolved
  //                                                // AFTER the forced outcome — circular).
  //     tierStep: TierStep,                        // ALWAYS present, defaulting
  //                                                // to the inert record. Routed-only in
  //                                                // effect (simple/progressive have no
  //                                                // tiers) but persisted uniformly, and
  //                                                // NOT pinned for an outcomeTier
  //                                                // condition — a step reads the rolled
  //                                                // tier, so it is not circular.
  //     breakTools: boolean,                       // default false; breaks every required
  //                                                // tool. Authored + applied ONLY under
  //                                                // checkDriven authority.
  //     stamina?: { mode: "refundAll" }            // gathering only, each kept only when
  //             | { mode: "change", amount: number }, // set: all of the start charge back,
  //                                                // or a non-zero whole change, positive
  //                                                // spending more. Inert without stamina.
  //     depletesNode?: true,                       // gathering only: the attempt uses one
  //                                                // node unit, never a second.
  //     forceEventId?: string,                     // gathering only, trimmed, kept only when
  //                                                // non-blank: the library event it forces.
  //   }
  //   // The third trigger effect: move the ROLLED outcome tier to the
  //   // FINAL tier. Flat rather than a discriminated union, so switching mode in the
  //   // editor never destroys the other mode's operand — the retention precedent
  //   // `_normalizeRoutedOutcome` sets by keeping both `dc` and `start`/`end` across a
  //   // `type` switch.
  //   TierStep = {
  //     mode: "none" | "target" | "up" | "down",   // default "none" (inert); an unknown
  //                                                // value collapses to "none"
  //     steps: number,                             // default 1; clamped to an integer >= 1.
  //                                                // A MAGNITUDE, never a comparand —
  //                                                // `condition.value` owns that word.
  //     tierId: string | null,                     // default null; `target` operand.
  //                                                // Preserved VERBATIM but UNVALIDATED at
  //                                                // normalize time (the normalizer cannot
  //                                                // see the outcome lists) and no-ops at
  //                                                // runtime, the graceful treatment
  //                                                // `minOutcomeId` already documents.
  //   }
  //     // Legacy migration (on read, no versioned migration): an old `DiceCrit`
  //     // { die, raw, success, breakTools } becomes a `diceGroup`/"total"/"==" trigger
  //     // (groupId = first matching evaluated-term index for that plain die) with
  //     // outcome = success ? "success" : "failure" and breakTools carried through;
  //     // crits on modified pools (keep/drop/explode/reroll) are crit-ineligible and
  //     // dropped. A routed outcome's `breakTools` remains the only `data.breakTools`
  //     // source (the routed per-tier legacy bridge), honoured by the shared evaluator
  //     // as an implicit always-on trigger under checkDriven only.
  //     // Also on read: a routed check's legacy `natStepping: true` becomes
  //     // the trigger PAIR that reproduced it — `natstep-up` (allDice == 20, tierStep
  //     // up 1) and `natstep-down` (allDice == 1, tierStep down 1) — both conditioned on
  //     // the FIRST d20 group in the formula. Emitted only when the boolean is true, the
  //     // check is not `fixed` (a fixed check's flag was already inert, so this is a
  //     // conversion-TIME snapshot; the converted triggers are type-agnostic thereafter
  //     // and a later relative→fixed switch carries the step across by design), and the
  //     // formula carries a d20 group. A duplicate-d20 formula (`1d20 + 1d20`) targets
  //     // the first group only — the caveat the crit conversion already carries — and
  //     // the crit conversion's plain-die filter is deliberately NOT applied, because
  //     // `2d20kh1` was the design target of the old kept-face rule. The ids are STABLE
  //     // LITERALS rather than randomID(), since this conversion has no source id and a
  //     // trigger id reaches chat and captured result data. `outcome` and `breakTools`
  //     // are written EXPLICITLY so the legacy break-only test cannot mistake a
  //     // synthesised trigger for a pre-recombine one and break tools on a natural 20.
  //     // The `allDice` aggregate fails open (no match) when no per-die faces exist, so
  //     // a headless or stubbed roll cannot fire these triggers; against the old
  //     // one-kept-face rule this WIDENS the match on an un-kept multi-die d20 pool (a
  //     // plain `2d20` now fires when every active die shows 20), which the condition
  //     // DSL cannot express otherwise. Ordering is [...crits, ...natStep, ...authored],
  //     // the key is stripped from the output, and the conversion is idempotent.
  //     // Gathering converts identically — no gathering check has ever persisted the
  //     // field, but a hand-edited or imported stray key converts on the same pass that
  //     // strips it, which is intended now that stepping is not activity-scoped.
  //   CheckBreakageCondition =
  //     | { type: "rollTotal",        operator: Op, value: number }   // raw roll total (data.total)
  //     | { type: "progressiveValue", operator: Op, value: number }   // awarding value (absent on non-progressive -> never matches)
  //     | { type: "margin",           operator: Op, value: number }   // gathering only: benefit-signed margin from the DC anchor
  //     | { type: "appliedModifier",  operator: Op, value: number }   // gathering only: the library modifiers' benefit
  //     | { type: "d100Face",         operator: Op, value: number }   // d100 only: the face as rolled, 1–100
  //     | { type: "outcomeTier",      tierIds?: string[], outcomeKeys?: string[] }                // resolved tier id / outcome key in the set
  //     | { type: "diceGroup",        groupId: number,                                            // index into the evaluated roll.dice term order
  //         aggregate: "total" | "anyDie" | "allDice" | "lowestDie" | "highestDie",
  //         operator: Op, value: number }
  //   Op = "==" | "!=" | "<=" | ">=" | "<" | ">"   // "!=" is "is not", for every activity
  //     // Crafting and salvage drop `margin` and `appliedModifier`. A gathering slot keeps
  //     // only its own kinds: Simple rollTotal, diceGroup, margin, appliedModifier; Routed
  //     // those plus outcomeTier; Progressive rollTotal, diceGroup, progressiveValue,
  //     // appliedModifier; d100 only d100Face. A value is a finite number and may be negative.
  //     // `groupId` is the evaluated-term index (NOT re-parsed from the formula), so
  //     // duplicate `NdS` groups (1d20 + 1d20) are disambiguated 0/1. Per-die aggregates
  //     // read the active-only raw faces; with no per-die data they fail open (no break).

  // Canonical, flat recipe-visibility strategy. One enum that
  // supersedes the compound recipeVisibility.listMode + knowledge.mode pair and is
  // the single knob gating the whole Crafting authoring surface and the player book
  // affordances. Seeded from the legacy recipeVisibility block by the 1.12.0
  // migration; when absent the runtime derives the same fallback. Switching it is
  // non-destructive (migrates no recipes).
  //   global     — every recipe visible to all players
  //   restricted — per-recipe/character grants (the legacy "player" list mode)
  //   item       — craft only while holding the linked book; use cap applies, no Learn
  //   knowledge  — learn the recipe from the book; learn cap applies
  visibilityMode: "global" | "restricted" | "item" | "knowledge", // default "knowledge"

  // LEGACY recipe-visibility strategy, superseded by visibilityMode above. It is no
  // longer UI-authored (the crafting Settings page writes visibilityMode); it is
  // retained on read as the derivation source when visibilityMode is absent, and its
  // residual knowledge.learn.dragDropEnabled is still normalized.
  recipeVisibility: {
    listMode: "global" | "player" | "knowledge",  // default "global"

    // Recipe visibility STRATEGY only. Required only when listMode === "knowledge";
    // ignored in "global" and "player" modes. The recipe-item use/learn caps are no
    // longer here — each recipe item owns them (RecipeItemDefinition.caps); see below.
    knowledge?: {
      mode: "item" | "learned" | "itemOrLearned",

      learn?: {
        dragDropEnabled: boolean, // default true; controls actor-drop auto-learn behaviour
      },
    },
  },

  // Present only when resolutionMode === "alchemy".
  alchemy?: {
    checkMode: "none" | "simple" | "tiered", // default "none"
    learnOnCraft: boolean, // default false
    consumeOnFail: boolean, // default true
    showAttemptHistoryToPlayers: boolean, // default true
  },

  requirements: {
    time: {
      enabled: boolean, // default true
    },

    // PARTICIPATION ONLY. The coin ladder, the spend strategy, the selected provider and
    // the GM macro set are WORLD scope (see CurrencyConfig below): a world runs exactly
    // ONE Foundry game system, so there is exactly one way actors store coins and two
    // crafting systems cannot meaningfully disagree about how to read the same actor's
    // purse. This block says only whether THIS system charges the world's currency.
    currency: {
      enabled: boolean, // default false
    },
  },

  // Present only when features.gathering is true. Per-system gathering geography.
  // NOTE: a Gathering Realm is the Fabricate geography concept; it is distinct from a
  // Foundry Scene Region (RegionDocument / Region Behaviour), which a realm maps to
  // many-to-one through sceneMappings[].sceneRegionUuid.
  gatheringRealmSettings?: GatheringRealmSettings, // { enabled } only; default false. The realm library, reveal mode and modifier visibility are world scope — see TravelConfig

  // The iterative library (requirement 37). Absent unless authored, and kept, inert, under
  // every other mode.
  iterative?: {
    version: 4,
    counters: [{ id, label, description?, limit: "none" | "perRecipe" | "global", min?, max? }],
    actions: [{
      id, label, description?, icon?, categories: string[], usesSession: boolean,
      availability: { combine: "all" | "any", rules: CounterRule[] },
      costs: [{ id, counterId, amount: string, needsEnough: boolean }],
      check: "roll" | "none",
      effects: [{ id, name?, description?, when: EffectWhen,
                  target: { kind: "counter", counterId }, op: "add" | "subtract" | "set", amount: string }
              | { id, name?, description?, when: EffectWhen, // a status effect; amount is the Status Duration
                  target: { kind: "status", statusId }, op: "apply" | "remove", amount: string }],
      materials?: [{ id, options: [{ id, quantity,
                     match: { type: "component", componentId } | { type: "currency", unit, amount } }] }],
      prerequisiteIds?: string[], // world Character Prerequisite ids
    }],
    // The Session Supply policy, emitted only when authored; absent reads as mode "none".
    sessionSupply?: { mode: "none" | "time" | "gm" | "both", start: number, every: number,
                      unit: "hours" | "days", bankLimited: boolean, bankLimit: number },
    // Action Adjustments (GM label "Adjustments"), emitted only when non-empty.
    actionAdjustments?: [{ id, name, op: "add" | "subtract" | "multiply",
      target: "cost" | "increase" | "reduction", counterId: string | null, // null: every counter
      from: { kind: "all" } | { kind: "category", category } | { kind: "action", actionId },
      amount: string, when: { combine: "all" | "any", rules: CounterRule[] } }],
    // Each component's Starting Counter Rules, emitted only when non-empty.
    componentRules?: [{ componentId, rules: StartRule[] }],
    // Workpiece Statuses (GM label "Statuses"), emitted only when non-empty.
    statuses?: [{ id, label, description?, maxStacks: number }],
    // Every-session Effects, emitted only when non-empty.
    everySession?: [{ id, description?, when: { combine: "all" | "any", rules?: CounterRule[] },
                      target: { kind: "counter", counterId }, op: "add" | "subtract" | "set", amount: string }],
    // The Circumstances, emitted only when authored; absent reads as off.
    circumstances?: { enabled: boolean, startId: string | null, roll: string,
      list: [{ id, label, description?, tint: string | null,
               range: null | { min: number | null, max: number | null }, // null: only followed
               next: null | { circumstanceId, always: boolean, roll: string,
                              range: { min: number | null, max: number | null } },
               checkBonus: number }] },
  },
}

StartRule = { id, counterId, op: "add" | "subtract", amount: string, per: "unit" | "once", cap?: number }

CounterRule =
  | { source: "counter", counterId, op: ">=" | "<=" | ">" | "<" | "=", value: number }
  | { source: "sessionCount", op, value: number }
  | { source: "previousAction", actionIds: string[] }
  | { source: "status", op: "in" | "notIn", statusIds: string[] }
  | { source: "circumstance", op: "in" | "notIn", circumstanceIds: string[] }

EffectWhen = { combine: "all" | "any", checkOutcomeIds?: string[], success?: boolean,
               value?: { op, value: number }, rules?: CounterRule[] }
```

### Check evaluation record

Each of the eight normalized check subobjects — crafting and salvage `simple`, `routed` and `progressive`, and gathering `routed` and `progressive` — MUST carry `evaluation` with `product: "sum" | "count"` and `direction: "over" | "under"`, defaulting to `sum/over`.
Every `progressive` subobject also carries `thresholdMode: "meet" | "exceed"`, defaulting to `meet` and read only as a `count` evaluation's per-die test; the Checks Studio draft and schema-6 export/import preserve it.
Its `target` contains `source: "fixed" | "attribute"`, `expression`, `adjustmentKind: "add" | "multiply"` and nullable `baseAdjustment`.
Its `pool` contains integer `die` (at least 2), string `base` and `threshold` expressions, integer `required` (0–20), `modifierDestination: "pool" | "threshold"`, `zeroPoolFails`, `explode` and `cancel` face configurations, and `additionalDice` enabled/source/path/read-macro/spend-macro/max/label fields.
The normalized defaults are an empty fixed target expression, additive adjustment, d10, base `"2"`, threshold `"8"`, required 1, pool destination, zero-pool failure on, and explode, cancel and additional dice off with additional maximum 1 and an empty resource name.
The additional-dice `label` is a string, trimmed, default `''`, and retained whatever `enabled` or `source` is; it is the resource's name on player surfaces.
Normalization MUST retain inactive mode fields and finite/null sibling adjustments; unknown enum tokens take their defaults, an invalid die reads d10, a finite numeric expression is kept as its string, integer counts clamp to 0–20 and additional maximum clamps to 1–20, and a non-integer count takes its default (1 for `required`, null for a sibling).
An explode or cancel face `value` is a positive integer or null and is not clamped to `die`, so changing the die loses no authored face; a face the die cannot roll is left for readiness to flag rather than repaired by normalization.
Checks studio drafts carry the normalized record and the tier and outcome siblings, so a studio save preserves them, and schema-6 export/import MUST preserve the normalized record without a migration.
Each of the eight subobjects also carries `offerSituationalBonus`, `true` unless explicitly `false`, which survives drafts, draft clones, the mode-change copy across the `routedByIngredients` boundary, save, schema-6 export/import and the prepared `checkConfig`.
It decides only whether the roll prompt shows the situational-bonus field; `allowsSituationalModifier` stays the authority gate, so a programmatic, companion or prepared bonus still applies when it is `false`.
Recipe difficulty tiers retain finite nullable `adjustment` and integer nullable `successes` beside their existing DC fields; relative outcome rows retain their finite nullable `adjustment` sibling.
The crafting check's `routed` object MAY carry `name`, a trimmed non-blank string of at most 60 characters, omitted when not authored; it never routes, and it is kept whatever the system's resolution mode.
Format characters (`\p{Cf}`) are removed and each whitespace run becomes one space; a longer name is cut to 60 code points after trimming, never refused, and one with no visible character or not a string emits no key; the salvage and gathering `routed` objects never carry it.
The Checks studio's crafting draft copies a non-blank `name` and drops a blank one, and schema-6 export/import preserves it without a migration; an older version drops it on its next save.
Component salvage and gathering task overrides retain `adjustmentOverride` and `successesOverride` beside `dcOverride`, including through their save projections.
Under an attribute target source the runtime reads these sibling adjustments: the selected recipe tier's `adjustment`, the component's `salvage.adjustmentOverride` or the task's `adjustmentOverride` applies when non-null, and a null one inherits `target.baseAdjustment` (see `resolution-modes/spec.md` § Check Target Resolution).
An added adjustment is any finite number and a multiplier is a finite number above zero; a relative outcome tier's `adjustment` is its multiplier under an attribute/multiply check, where a null one marks the Otherwise tier and a non-finite imported multiplier normalizes to null and so becomes Otherwise.
A `product: "count"` check ignores the target and adjustment fields entirely and reads its required count from the selected recipe tier's non-null `successes`, the component's non-null `salvage.successesOverride` or the task's non-null `successesOverride`; each falls back to `pool.required` when null, and 0 is a valid required count.
It also never reads `dc` or any adjustment field, fixed or attribute.

### Check advantage record

Each of the eight normalized check subobjects MUST carry `advantage` as a sibling of `evaluation`, never inside it.
It holds `mode: "off" | "keep" | "bonus"` (default `keep`; an unknown token reads `keep`), integer `extraDice` 1–4 (default 1), string `bonusExpression` (default `"1d6"` when absent or not a string; any string, including `""`, is kept verbatim), `offerDisadvantage` (true unless explicitly false), `countEnabled` (true unless explicitly false) and integer `countDice` 1–5 (default 1).
Integers clamp into range, and a non-integer takes its default.
All six keys are retained whatever the evaluation; summing reads only the first four and counting only the last two.
The defaults reproduce the rolled formula of a check whose authored first dice group is a plain `1d20`, so no migration runs.
Checks Studio drafts carry the normalized record, a pass/fail slot move carries it with the evaluation, schema-6 export and import preserve it without a migration, and the private versioned descriptor's `checkConfig` snapshots it.

### Requirements

1. Every crafting system has a reserved effective recipe category named `general` (`General` in UI copy).
   It is always switched on and assignable, and cannot be removed.
2. `CraftingSystem.categories` stores only additional user-defined recipe categories.
   The reserved `general` category must not be persisted in that array.
3. `Recipe.category` defaults to `general`.
4. The recipe category feature is always on; a single category may be switched off (requirement 6e).
   Legacy persisted `features.recipeCategories`, `features.categories`, and `enableCategories` values are compatibility inputs only; normalization must emit enabled category aliases.
5. Item tags are always enabled.
   Legacy persisted `features.itemTags` and `enableTags` values are compatibility inputs only; normalization must emit enabled item-tag aliases.
6. `categories`, `componentCategories`, and `itemTags` should be normalized to unique, trimmed strings.
   6a.
   Every crafting system has a reserved effective component category named `general` (`General` in UI copy).
   It is always switched on and assignable, cannot be removed, and must not be persisted in `CraftingSystem.componentCategories`.
   6b.
   `CraftingSystem.componentCategories` stores only additional user-defined component categories.
   It is a sibling of, and independent from, `CraftingSystem.categories` (recipe categories): the two vocabularies must not be merged, aliased, or cross-populated.
   A component category is never offered as a recipe category and vice versa.
   6c.
   `CraftingSystem.categories` and `CraftingSystem.componentCategories` may each carry an optional per-category icon in a parallel name-keyed map (`categoryIcons` / `componentCategoryIcons`), keyed by the lowercased category name so the string vocabulary arrays stay backwards-compatible.
   The reserved `general` bucket may carry a default icon under the `general` key but is still never persisted in the string arrays.
   Each icon map is normalized to the categories that currently exist (plus `general`), so an icon for a category that no longer exists is dropped; the settings write replaces the whole map.
   6d.
   Deleting a category reassigns every in-system record carrying any spelling of it to a destination the GM chooses, `general` by default, which must be assignable once the deletion is done; its icon and tree entries are dropped, its children move to the top level, and a parent that was switched off leaves each of them switched off.
   Renaming a category rewrites every in-system record carrying any of its spellings, and moves its icon, `disabled` and `order` entries, its own `parents` entry and every `parents` entry naming it to the new key.
   Neither writes a world component default or a membership record: a component inheriting an authored world category keeps resolving that value, which may name no category in the system's list.
   Deleting a referenced item tag strips it from the `tags` of every component carrying it.
   6e.
   Each category vocabulary carries an optional tree, `categoryTree` for `categories` and `componentCategoryTree` for `componentCategories`, shaped `{ parents: {[childKey]: parentKey}, disabled: [key], order: {[key]: number} }`, keyed by the folded name (trimmed, lower case) so every spelling of a name shares one node, defaulting to empty and replaced whole on write.
   Normalization reads each tree against its own vocabulary basis and never the other's.
   An entry `child → parent` is dropped when the parent is `general`, equals the child, is not a non-empty string, or itself has an entry in the stored `parents`; every entry is judged against the stored input, so a cycle flattens every member and the tree never holds a third level.
   `general` entries and `order` entries that are not finite numbers are dropped, and keys naming no category are pruned only against a known-complete basis.
   Keyed records are read only through own properties, so `constructor` and `__proto__` are ordinary names, and normalization is idempotent and independent of key order.
   A category is assignable when it and its parent are switched on.
   `general` is always top level and assignable, and cannot be renamed, moved, deleted, switched off or given children.
   A level lists `general` first, then placed categories by `order`, then unplaced ones alphabetically.
   Switching a category off rewrites no record: it keeps its category and label, and the category stops being offered for assignment.
7. `resolutionMode` must be one of `"simple"`, `"routedByIngredients"`, `"routedByCheck"`, `"progressive"`, `"alchemy"`, or `"iterative"`.
   `"iterative"` is accepted on read and write, and every mode write path accepts it (`resolution-modes` § Iterative Mode Availability).
8. If `resolutionMode === "alchemy"`:
   - `features.multiStepRecipes` must be `false`.
   - `alchemy` config must be present; missing values use defaults (`checkMode: "none"`, `learnOnCraft: false`, `consumeOnFail: true`, `showAttemptHistoryToPlayers: true`).
   - `alchemy.checkMode` selects the check slot: `none` → no check; `simple` → the mandatory `craftingCheck.simple` pass/fail check; `tiered` → the mandatory `craftingCheck.routed` check.
     An invalid value normalizes to `none`.
9. If `features.gathering` is false, gathering environments and gathering tasks for that system are inert and hidden from normal UI flows.
   9a.
   A crafting system's gathering mode is its slice's `gatheringConfig.systems[systemId].resolutionMode`, the Gathering Resolution Mode (`gathering-and-harvesting/spec.md` § Gathering Resolution Mode): every task of a system the resolver answers with the `system` source resolves in it.
   The per-task `resolutionMode` and the economy block's `economy.resolutionMode` are retired keys: the `1.38.0` election reads the task key and deletes both, a write keeps the task key only on a slice that stores no valid system mode, as the election's input, and drops the economy key.
   Neither is part of the player gathering listing payload.
   Gathering task library normalization and composition preserve canonical `resultGroups` across save, reload, export and import; a `simple` system and `routed` read authored result groups, `d100` reads drop rows, and `progressive` keeps its separate budget contract.
   A result set with `role: 'failure'` is a Failure set: a Simple task keeps at most one beside its one success set, and every other mode keeps it and reads only the success sets.
   An absent `gatheringCraftingCheck.simple` normalizes to a check with no formula, so a system saved before it existed resolves with no roll and needs no migration.
10. `recipeItemDefinitions` are distinct from `components`; a recipe item definition must not be treated as a crafting ingredient/result component unless it is also intentionally imported as a component.
11. `RecipeItemDefinition.id` values must be unique within a crafting system.
12. `RecipeItemDefinition.originItemUuid` values should be unique within a crafting system so one system recipe item can be reused across multiple recipes.
13. **`consumption.breakToolsOnFail` governs Tool usage/breakage on a failed craft, salvage or alchemy check.** It is present on both `craftingCheck.consumption` and `salvageCraftingCheck.consumption`, and applies to alchemy simple/tiered modes when a check fails.
    It defaults to `false` (tools are not broken on failure unless enabled).
    It was renamed from the legacy catalyst-era key `consumeCatalystsOnFail` (retained by name only to defer a persisted-key migration) by the 1.7.0 migration, which rewrites persisted worlds to the new key.
    Normalization reads `breakToolsOnFail` then falls back to the legacy `consumeCatalystsOnFail`, so a pre-migration import/export still loads correctly.
    `breakToolsOnFail` is inert in `iterative` mode, where Tools are used at every iterative step end, success or failure.
    Before 1.35.0 a failed alchemy check ignored this field and always broke tools; the 1.35.0 migration stamps `true` onto every existing alchemy system with no explicit value so that behaviour does not change (`destructive-changes-and-migrations/spec.md` § Alchemy Break-Tools-on-Fail Default), and `ui-system-studio/spec.md` § The On-failure section documents the Checks Studio switch that now reads and writes it for alchemy.
14. When `features.gathering` is true, a crafting system may carry `gatheringRealmSettings`, which holds the participation flag `enabled` (default `false`) and nothing else.
    A system does NOT own a realm library: realms, the reveal mode and the modifier visibility are world scope (see _TravelConfig_).
    `enabled` decides consumption only — whether the party's current location gates this system's environments, what its UI shows, and whether its environments offer the realm controls — so the world's realms stay authorable and resolvable whether or not any system has opted in.
    The normalizer is an allowlist rebuild that does not emit `gatheringRealms`, `gatheringRegions` or `gatheringRegionSettings`, so the first system save after the `1.27.0` migration is what removes a stale per-system copy.
    That omission is destructive by design and is why the migration must run before any system save.
    A **Gathering Realm** is the Fabricate gathering-geography concept (renamed from **Gathering Region** to remove the collision with Foundry's own first-class **Region** — `RegionDocument` / Region Behaviour).
    Realm is geography only and is NOT a composition axis — composition matches by biome + danger only, and the legacy region vocabulary has been removed.
    The legacy `GatheringEnvironment.region` string is **inert**: it is preserved on read for back-compat but is not a composition input and is not editor-surfaced; realm membership is expressed through `includedRealmIds` (multiple `GatheringRealm` ids).
    A startup migration derives `GatheringRealm` records from the legacy per-system region vocabulary and maps `environment.region` → `includedRealmIds` (orphan free-text region strings are left inert).
    Realm records are scoped to the owning system, must not be shared by reference across systems, and ride along with crafting-system import/export (a pre-unification export is upgraded idempotently on the next migration run after import).
    A Realm maps to Foundry Scene Regions many-to-one through `sceneMappings[].sceneRegionUuid`; those Foundry-bridge fields keep their `sceneRegionUuid`/`sceneUuid` names.
    Record shapes and behavior are defined in `gathering-and-harvesting` (_Location-Aware Gathering_).
    Fabricate-managed **Gathering Parties** are NOT part of the crafting system — they are world-level records (world setting `fabricate.gatheringParties`; see the Gathering Party requirements in `gathering-and-harvesting`) and are excluded from system import/export.
    Beyond the `system` object and its realms, per-system gathering environments (the `gatheringEnvironments` world setting) and the per-system `gatheringConfig` slice (rules, conditions, vocabularies, economy, reusable tasks, reusable events, character modifiers) ride along with crafting-system import/export; the runtime-versus-authoring boundary, migration, reference reporting, and copy-mode rebinding rules are defined in `import-export` (Specification 010).
    The `gatheringParties` exclusion above still holds.
15. `CurrencyConfig.units[]` — the WORLD currency configuration (see the CurrencyConfig section) — defines Fabricate's built-in currency unit profile for currency requirements (salvage currency requirements today; recipe steps no longer carry a currency requirement).
    A crafting system owns no `units[]` of its own; it contributes only `requirements.currency.enabled`, and the runtime composes the two at one chokepoint (`getCurrencyRequirementConfig`), taking `enabled` from the system and everything else from the world config.
16. Currency unit profiles must be acyclic.
    Each connected conversion branch must resolve to exactly one terminal base unit.
17. Legacy `provider === "system"` configs with `systemAdapter === "dnd5e" | "pf2e"` normalize to the matching seeded currency unit profile when no explicit units exist.
    The resolution belongs to `normalizeWorldCurrencyConfig` rather than to the crafting-system normalizer, because a legacy block can now only reach normalization through the world config — carried up by the `1.26.0` migration or by the export upcast.
18. Built-in currency provider selection (legacy `provider`/`systemAdapter`) and the legacy single currency macro UUID field are legacy inputs only; the normalized world currency config does not emit them. (The `providerId` and `macros` fields below are distinct first-class fields, not the legacy inputs.)
19. `CurrencyConfig.spendStrategy` selects how currency is read and spent, once per world.
    It is one of **three peer top-level strategies** — `"actorProperty"` (default), `"actorInventory"`, or `"macro"`; any other value normalizes to `"actorProperty"`.
    A legacy nested config (`"actorInventory"` with the retired `inventoryMode === "macro"`) maps forward to the peer `"macro"` strategy on normalization; `inventoryMode` is never re-emitted.
    The GM selects the strategy directly in both dnd5e and pf2e worlds (it is no longer derived solely from preset seeding).
    Each strategy is realized by a symmetric coin spender behind a common `{ check(actor, requirement, ctx), spend(actor, requirement, ctx) }` interface (the `actorProperty`/`actorInventory` spenders also retain `readCoins` as the affordability primitive their `check` wraps); a consumer resolves the spender by `spendStrategy` and drives both the up-front affordability check and the deduction uniformly. (These spenders are reusable infrastructure; the step-level integration that previously drove them has been removed, and component-level currency spending is a deferred follow-up.) - `"actorProperty"` (the generic `ActorPropertyCoinSpender`) reads each unit's balance from its `actorPath` and spends through a single batched `actor.update(...)`, making its own change across configured sub-units.
    This is the dnd5e and general behavior. - `"actorInventory"` uses a preconfigured provider.
    The generic `ActorInventoryCoinSpender` delegates the system-specific coin I/O to a per-system coin adapter resolved by `game.system.id`.
    Providers are registered in a pure, Foundry-free registry (`getCurrencyProvidersForFoundrySystem`, `getDefaultProviderId`, `resolveProvider`); the only registered provider is the pf2e inventory adapter (an internal `systemId → adapter` map, not a third-party plugin registry), which reads coins from the pf2e inventory aggregate (`actor.inventory.coins`) and spends through `actor.inventory.removeCoins(...)`, letting pf2e make its own change and report insufficient funds; Fabricate does not run its own change-making on this path. `providerId` is stored and selectable but the runtime still resolves the adapter by `game.system.id` (one provider per system today).
    Systems with no registered provider (e.g. dnd5e) surface an empty-provider callout steering the GM to the `"macro"` strategy.
    When no adapter is registered for the active system, the spend fails loudly with a clear message rather than silently succeeding. - `"macro"` drives currency through GM-supplied macros.
    Because the macro receives the actor and does whatever it needs, macro spending is **not inventory-specific** and is a peer top-level strategy rather than a sub-mode of `"actorInventory"`. `MacroCoinSpender` runs the `canAfford` macro for the affordability check and the `decrement` macro for the deduction, passing each a context `{ actor, cost: [{ abbreviation, amount }], units: [{ id, abbreviation, label }], requirement, recipe, craftingSystem, caller }`.
    `caller` is `"craft"`, `"award"` or `"consume"` and says WHO is asking: `"craft"` on every recipe-keyed check, spend and refund; `"award"` on the world-scoped affordability check AND on the world-scoped currency credit (see the _CurrencyConfig_ section); and `"consume"` on the pooled holdings pair (see `companion-api`).
    On every non-`"craft"` occasion `recipe` and `craftingSystem` are `null`.
    The token is positive on EVERY arm rather than inferred from those nulls, because a macro can test a token, while a null recipe is indistinguishable from an occasion the macro has never heard of.
    ONE token covers the pooled READ and the pooled DEBIT rather than two, because they are the halves of a single companion act and a macro branching on `caller` wants one branch for both; what separates them is the macro KEY, so a macro can still tell "you are being asked" from "you are being told" without a fourth token.
    It is named `"consume"` and not `"cost"` because `"craft"` and `"award"` name the ACT rather than the thing being paid.
    The discriminator is therefore the PAIR `(macro key, caller)` rather than either half alone, and the occasions it separates are: `canAfford` with `"craft"`, the craft-time affordability gate; `canAfford` with `"award"`, the published affordability check; `decrement` with `"craft"`, the craft-time spend; `decrement` with `"consume"`, the pooled holdings debit; `balance` with `"consume"`, the pooled holdings read; `increment` with `"craft"`, the player-cancel refund; `increment` with `"consume"`, the pooled debit's own intra-call give-back; and `increment` with `"award"`, the published currency credit.
    **That last cell is the one pair that is not unique**, and it is declared rather than left to be discovered: a pooled consume that has to unwind a currency cost it already settled gives it back THROUGH the published credit, so a GM's `increment` macro sees `"award"` for that unwind exactly as it does for a credit a companion asked for outright.
    A macro that needs to tell them apart cannot do it from the context, and does not need to: both are Fabricate returning coin it is entitled to return, and the `increment` macro's job is the same in each.
    Because `recipe` and `craftingSystem` are `null` on every `"award"` and `"consume"` occasion, a macro that dereferences `context.recipe` without first testing `caller` throws on every one of them.
    A macro return of `true`, or an object with a truthy `success`/`canAfford`, passes; `false`/`null`/a thrown error (or a falsy `success`/`canAfford`) fails and surfaces the macro's `message` to the player.
    Under `caller: "craft"` a failure aborts the craft before ingredient consumption.
    Under `caller: "award"` a macro that THREW answers a refusal DISTINGUISHABLE from a genuine shortfall: `MacroCoinSpender` marks its catch branch `thrown: true`, and the affordability check reports that the question could not be answered rather than that the actor cannot pay.
    A spender carries TWO markers rather than one, and `caller: "award"` now covers two occasions rather than one, so the write-truth rule below is about both: `thrown: true` says the mechanism delivered no answer, and `wroteNothing: true` says Fabricate can PROVE nothing was written.
    Both markers are additive, and the craft paths — which read only `valid` and `message` — are unaffected by either.
    A spender's `refund` reports what it OBSERVED.
    An `actor.update` that Foundry DISCARDED — because the configured `actorPath` is not in the actor's data model — is reported as _nothing was written_, never as success; an `actorPath` holding a value that is not a number is reported the same way, and is detected before any write is attempted; an inventory adapter that threw part-way is reported as _unknown_, not as a decline; and a macro that could not be found or run is reported as _nothing was written_, distinctly from a macro that ran and threw.
    The `wroteNothing` marker is what carries that last distinction, and a reader of both members tests it FIRST.
    Three of the four unrunnable spellings additionally carry `thrown: true` — the two that throw today, plus a non-`script` macro, whose command is chat text compiled as JavaScript and so throws for any body that is not also valid JS — solely so that the shipped affordability answer for each of them does not move; the blank-command spelling carries `wroteNothing` alone, for the same reason in the other direction.
    **This MOVES a shipped answer, and that is declared rather than discovered:** a player cancelling a craft in an `actorProperty` world whose `actorPath` is mis-typed now receives a PARTIAL refund rather than a reported full one, with a console error, because a discarded write was never a refund.
    The `increment` macro performs THREE occasions, not one.
    The first is the player-cancel refund: when a player cancels an in-progress craft and the system's `features.refundOnPlayerCancel` policy is on, `MacroCoinSpender` runs the `increment` macro to return the spent currency (the inverse of `decrement`).
    The second is the world-scoped currency credit published to a companion module, which reaches this same macro with `caller: "award"`.
    The third is a pooled holdings consume giving coin back — either the currency leg's own intra-call restore, at `caller: "consume"`, or the member's outer unwind, which routes through the published credit and therefore arrives at `caller: "award"`.
    It remains optional — a macro-mode system with no `increment` macro simply cannot refund a cancel, and the reversal reports that failure rather than aborting.
    The published credit answers such a world with _the world cannot express this credit_, never with _the spender declined_, because `increment` is optional and a missing one is therefore a documented-normal world state rather than a broken one.
    **A pooled holdings consume goes further and refuses to take currency from that world at all**, up front and before the pool is read, answering `creditNotConfigured` having written nothing: taking coin a world has published no way to return is the one failure a member that deletes may not risk, and the refusal reads world configuration alone so it never needs a reading to decide.
    That argument is `increment`'s and `balance`'s alone among the four keys: profile validation REQUIRES `canAfford` and `decrement`, so a `macro` world missing either fails validation and answers `ladderInvalid` before a spender exists at all.
    The `balance` key ASKS rather than acts, and is therefore interpreted differently from every other key: a returned NUMBER is the answer — `0` meaning provably none — and anything else means _cannot see_, where the shared spend interpretation would read a bare `250` as a refusal.
    It is optional on `increment`'s precedent, and a world that never authors it loses the pooled read and keeps every craft-time behaviour unchanged.
    Adding the key needed no migration: normalization iterates the declared key list and runs on every read, so `macros.balance: ""` backfills in every existing world for free.
    Under the credit a THROWN `increment` macro answers that whether anything was credited is UNKNOWN, never a decline; an `increment` uuid that names nothing RUNNABLE answers _the world cannot credit_, exactly as a missing one does.
    "Nothing runnable" is defined POSITIVELY and gated before anything is run, rather than discovered from a syntax error, because `Macro#command` is a string field on EVERY macro type: a uuid that resolves to nothing, a document with no string command, a macro whose type is not `script`, and a blank command are all the same fact.
    The macro strategy is GM-only config with no separate feature flag (matching the property macros). - The pf2e currency preset seeds units with `denomination` set, selects the `"actorInventory"` spend strategy, and sets the active Foundry system's default `providerId` on the world config; the legacy pf2e system-adapter config normalizes to the same strategy (and the legacy dnd5e adapter normalizes to `"actorProperty"`).
20. `CurrencyConfig.providerId` is a trimmed string (default `""`) and `CurrencyConfig.macros` is an object of trimmed `canAfford`/`increment`/`decrement`/`balance` UUID strings (each default `""`).
    Both are always persisted and normalized, but `providerId` is only meaningful under `"actorInventory"` and `macros` only under `"macro"`; each remains inert (but preserved) under the other strategies so flipping the strategy never loses a configured provider or macro set.
    Absent fields back-compat default to `""`/empty macros with no migration.
    The retired `inventoryMode` field is never emitted.
21. **Tool-breakage authority** (`toolBreakage.authority`) is a per-system OVERRIDE of a world value, normalized on read (no versioned migration).
    **Normalization is ABSENCE-PRESERVING as of `1.30.0`**: an unknown or missing authority emits NO `toolBreakage` key at all, where it previously minted `"toolSpecific"`.
    A system with no persisted `toolBreakage` still READS AS `"toolSpecific"` whenever no world value is authored — the guarantee is unchanged — but it is now answered by the RESOLVER (requirement 21a), which is where the world value can be consulted, rather than by minting a token the corpus cannot tell apart from a GM's deliberate choice.
    A RECOGNIZED authored token is never stripped: every value already on disk was minted by the pre-flip normalizer, so `## Scoped Entity Definitions` `### Tool scope` requirement 5 makes every EXISTING value AUTHORED.
    The governing rule is that authority decides WHETHER a Tool breaks, `checkBreakage` triggers decide WHEN under `checkDriven`, and the Tool's `onBreak` decides what happens.
    `checkBreakable: false` opts a Tool out of check-driven breakage without replacing or erasing its retained tool-specific mode.
    21a.
    **LIVE as of `1.30.0`**, made live by the world-scope migration: the switch has a WORLD half carrying the SAME two tokens, and the per-system value is an OVERRIDE of it rather than the only place it is authored.
    Resolution is `system.toolBreakage.authority ?? worldToolBreakage.authority`, and it is ABSENT-PRESERVING on the system side: a system that authored nothing INHERITS the world value rather than re-defaulting to `toolSpecific`, and an unrecognized system token is treated as absent for the same reason.
    Only when neither scope authors a recognized token does the answer fall to `toolSpecific`, so a world that has authored no world value reads exactly as this requirement already shipped.
    This is a MODIFICATION of this requirement and not a new field: recording the world break mode as new is how a FOURTH breakage control gets built beside `toolBreakage.authority`, `checkBreakable` and the gathering realm's `toolBreakagePolicy`, with no precedence rule between them.
    The governing rule above is unchanged and gains exactly one clause: SCOPE decides where authority is authored; AUTHORITY still decides WHETHER.
    The per-tool control stays `checkBreakable`; the prototype's `tool` / `check` / `immune` spellings are not introduced.
    The world half is PERSISTED on `fabricate.toolScope` and became REACHABLE at `1.30.0`, when this requirement's own normalizer became absence-preserving.
    A reader that re-defaults to `"toolSpecific"` locally re-creates the unreachability at its own call site, so the FOUR non-Svelte effective-authority readers — the shared breakage evaluator, both crafting-engine breakage decisions and the inventory listing builder's exhaustion projection — are routed through the resolver, via the one shared seam `effectiveToolBreakageAuthority` (`src/systems/toolBreakageAuthority.js`).
    The UI readers are routed at ONE point rather than five: the manager's selected-system projection publishes the RESOLVED authority, and every manager surface that draws or gates on it reads that published value.
    It publishes the AUTHORING SCOPE beside it — one value per branch of the resolver — because a screen that offers "inherit" as a third choice cannot recover that from the resolved token.
    Routing them at the projection rather than at each reader is what keeps the count from growing with the screens, and it is why a screen that re-defaults locally is a defect rather than a duplicate.
22. Authority is strictly either-or: a check can break tools ONLY under `"checkDriven"`.
    Under `"toolSpecific"` authority, each Tool's own `breakage.mode` decides whether it breaks, and a check NEVER breaks tools — the shared `evaluateCheckBreakage` decision (including the routed per-tier `data.breakTools` legacy bridge) is not consulted.
    A trigger's forced `outcome` (success/failure/award) still applies under both authorities; only its `breakTools` effect is gated to `checkDriven`.
23. Under `"checkDriven"` authority, the active check's `checkBreakage` triggers decide whether **all required tools** break for the attempt; each Tool's own `breakage.mode` is **not** evaluated, its tool-specific usage state (including retained `limitedUses.timesUsed` counters) is not mutated, and Tools with `checkBreakable: false` are filtered out of the force-break set as immune evidence.
    The decision is made by a single shared evaluator (`evaluateCheckBreakage`) that crafting, salvage, and gathering all route through, so the decision cannot drift between surfaces.
    The evaluator additionally reads the routed per-tier `data.breakTools` as an implicit always-on trigger (the only remaining legacy bridge), so a routed tier's `breakTools` needs no separate persistence, and only an engine-evaluated roll-formula check result can force-break (`engineEvaluated === true`); any other result never force-breaks.
    A configured trigger force-breaks only when it both opts in (`breakTools === true`) AND its condition matches.
24. `checkBreakage` triggers always target **all required tools** for the attempt (never a single check-selected tool in v1).
    The `rollTotal` condition targets the raw roll total (`data.total`); `progressiveValue` targets the awarding `value` and is meaningful only on progressive checks (absent → never matches); these are distinct sources because a forced-outcome trigger can overwrite `value` while `data.total` keeps the raw roll.
    The `diceGroup` `groupId` is the index into the evaluated `roll.dice` term order (not re-parsed from the formula string), so duplicate `NdS` groups are disambiguated deterministically; per-die aggregates read active-only raw faces and fail open (no break) when no per-die data is available.
    The `outcomeTier` condition matches when the resolved tier/outcome is in `tierIds[]` or `outcomeKeys[]`; both are honoured by the engine and the normalizer, but the editor UI authors only `tierIds[]` in v1 (`outcomeKeys[]` is an engine-level capability with no editor surface) — **acknowledged limit**.
    An `outcomeTier` condition is evaluated at **three** seams by the one shared evaluator, each seeing progressively more of the result: it is IGNORED at the forcing seam (the routed tier is resolved after forcing, so matching on it would be circular, which is why the normalizer pins such a trigger's `outcome` to `"none"`), it IS evaluated in the tier-step pass against the **rolled** tier, and it IS evaluated for breakage at the engine seam against the **final** tier.
    So an `outcomeTier` trigger can drive a step even though it can never force an outcome, and `tierStep` is deliberately NOT pinned the way `outcome` is.
    **Acknowledged limit:** the two later seams read different tiers — stepping reads the rolled tier and breakage reads the final one — so a single trigger carrying an `outcomeTier` condition, a `tierStep` and `breakTools: true` may step without breaking, because the step moved the tier out from under its own breakage condition.
    There is no second breakage pass; the asymmetry is pinned by a characterization test rather than "fixed".
25. **`consumeCatalystsOnFail` interaction on the failure path**: breakage on a FAILED attempt runs only when `consumption.consumeCatalystsOnFail === true` — identical to how the legacy `breakTools` force-break is gated today.
    A matched `checkDriven` trigger on a failed attempt therefore breaks tools only when `consumeCatalystsOnFail === true`.
    On the SUCCESS path breakage always applies (no such gate exists there).

26. **Crafting-check slot ownership.** `craftingCheck.simple` is the shared optional pass/fail crafting-check slot: it backs the `simple`, `alchemy`, AND `routedByIngredients` modes' check (it is not a 1:1 slot↔mode identity — do not read it as "the simple-mode check").
    `craftingCheck.routed` backs ONLY `routedByCheck`'s tier-routing check.
    `craftingCheck.progressive` backs `progressive`.
    The runtime reads the slot matching the mode (`CraftingEngine._runCraftingCheck` / `_resolveCraftingCheckBreakage`, `RunJournalBuilder._checkConfigForMode`, `CraftingListingBuilder._buildCheck`), and the GM Checks editor binds `routedByIngredients` to the `SimpleCraftingCheckEditor` (`craftingCheck.simple`), reserving the tier `CraftingCheckEditor` for `routedByCheck`.
27. **Crafting-check slot migration.** The 1.10.0 startup migration (`migrateMoveRoutedByIngredientsCheck`) moves a `routedByIngredients` system's pass/fail fields (`rollFormula`, `dc`, `thresholdMode`, `tiers`, `checkBreakage`) from `craftingCheck.routed` to `craftingCheck.simple` when the simple slot is unauthored (tier ids preserved so recipe `checkTierId` references survive; the routed slot's formula is cleared), operating on the raw persisted shape; it is guarded (never clobbers an authored simple slot) and idempotent.
    The symmetric `CraftingSystemManager.updateSystem` slot movement runs when a system's mode crosses the `routedByIngredients` boundary (into RI: `routed → simple`; out of RI into `routedByCheck`: `simple → routed`), guarded to fill only an unauthored destination each direction.
    Caveat: a `dcMode: 'dynamic'` simple check moved into `routedByCheck` loses its dynamic DC (the routed slot has no `dcMode`), and the resulting static `routed.dc` should be re-authored by the GM.
28. **`CraftingSystem.id` is a durable-flag-key segment.** A system's `id` must match `/^[A-Za-z0-9_-]+$/` (letters, digits, `_`, or `-`; no dots or spaces), because it is used as a per-Item durable-flag map key segment in `flags.fabricate.roles[systemId].componentId`.
    A dot would be nested by `expandObject` on write and silently missed by the `roles[systemId]` reader, degrading matching to the raw-reference path.
    `CraftingSystemManager` therefore rejects an unsafe id LOUDLY at the creation/import entry point and NEVER rewrites an id (recipes, tools, and gathering config reference the system by id); `foundry.utils.randomID()` always satisfies the pattern.
    A pre-existing world already carrying an unsafe (e.g. dotted) id is not thrown at match time: its components resolve only by raw source references, the per-system `roles` identity tier is inert for it, and it warns once — such a system should be recreated or re-imported with a valid id.

29. **`craftingCheck.mode` has a single valid value, `passFail`.** It is a legacy discriminator that predates the resolution-mode model.
    Normalization emits `mode: "passFail"` unconditionally, defaulting to `passFail` and collapsing any other value — including the removed `tiered` and `namedOutcomes` tokens — to `passFail`.
    No runtime consumes `craftingCheck.mode`: crafting resolution is driven entirely by the recipe/step `resolutionMode` and the matching `craftingCheck.simple` / `routed` / `progressive` sub-object (see requirement 26 and `resolution-modes`), not by this field.
    The former `tiered` / `namedOutcomes` branch — which defaulted `outcomes` to `["low", "high"]` — was dead code and has been removed.
    This is distinct from `CraftingSystem.alchemy.checkMode` (`none` | `simple` | `tiered`, requirement 8), whose `tiered` value IS a live check-slot selector and is unaffected.
    `craftingCheck.outcomes` is a legacy free-text outcome-name list normalized to trimmed, lowercased, unique strings and defaulting to `["fail", "pass"]` when absent; it too has no runtime consumer (routed outcome tiers live on `routed.relativeOutcomes` / `routed.fixedOutcomes`).
    **`craftingCheck.checkModifiers` no longer exists at this level either**: the library is the world `characterLibraries.modifiers`, and `_normalizeCraftingCheck` — an allowlist rebuild — does not emit the old key at all, which is why the before-any-load ordering of the `1.22.0`, `1.23.0` and `1.28.0` migrations is load-bearing rather than incidental.

30. **Built-in check contract — the authored roll formula IS the built-in check.** Fabricate's supported "built-in" check lets a GM author a plain dice expression (`craftingCheck.simple` / `routed` / `progressive.rollFormula`) that the engine rolls and evaluates natively, with no macro and no game-system adapter — the low-complexity path for GMs who do not need dnd5e/pf2e-specific stat integration (the "built-in check source" desired in the domain audit).
    A check is **usable** IFF its resolution mode carries an authored `rollFormula` that SURVIVES the retired-placeholder shim (see the _Crafting Check Macro Contract_ section); `enabled` is only the optional-check on/off toggle and is never a proxy for "the check works".
    The post-shim reading is the whole rule and not a refinement of it: a stored `@craftingmod` IS authored and is NOT usable, because `stripRetiredModifierPlaceholder` reduces it to `''`, and so is any formula whose placement of that placeholder the shim refuses (`1d20 * @craftingmod`, `max(@craftingmod, 2)`, `(2 + @craftingmod + 4) * 3`).
    `resolveActiveCraftingCheckFormula` and `resolveSalvageCheck` apply the shim BEFORE their emptiness test, `checksReadiness` derives `hasRollFormula` from the same post-shim value, and `CraftingEngine._runCraftingCheck` gates every runner on `checkUsable` rather than on a raw `rollFormula` — so readiness, the inert-cause projection, the recipe editor and the engine cannot disagree about whether a check works.
    Check-modifier CONTRIBUTION is independent of the formula's text: the resolved contribution is APPENDED as flavoured `[Modifiers]` terms — one `+ N` term carrying the flat sum, plus one `+ (…)` dice term per rolling entry — so a usable formula always carries it and no placeholder is authored, spent or forgotten.
    The historical `checkSource` discriminator (with its `"builtIn"` value) and the `builtIn: { ability, skill, dc, advantage }` game-system adapter sub-object are **NOT** part of the model: that adapter, together with the macro-as-check-source fields (`macroUuid`, `successMacroUuid`, `failureMacroUuid`), was removed in the 1.8.0 migration (`migrateRemoveLegacyCheckSources`).
    Normalization never emits `checkSource` or `builtIn`, and any persisted values are stripped on migration.
    The distinct `craftingCheck.simple.macroUuid` (the optional dynamic-DC macro) is a separate, retained feature and is not a check source.

31. **Tier stepping is the third trigger effect.**
    A trigger's `tierStep` moves the routed check's **rolled** tier to its **final** tier, on every routed check (crafting, salvage AND gathering) in both the `relative` and `fixed` tier types; it is inert on `simple` and `progressive` checks, which have no tiers, and it is not gated on the tool-breakage authority.
    The effect is applied after any forced reroute and before the fixed-only `minOutcomeId` gate, so the gate judges the final tier.
    Composition over the matching triggers: relative steps sum as signed integers (`Σ up.steps − Σ down.steps`); a `target` is eligible only when its `tierId` names a tier in the array in play and the eligible target naming the LOWEST-ranked tier wins; the winning target sets the base index and the net offset applies from there; and the result clamps to the extremes of the array in play rather than no-opping.
    **Stepping is disposition-preserving:** under a forced outcome the array in play is the ranked SUBSET of tiers sharing the forced disposition, so `data.success` and the final tier's own `success` can never disagree; with no forced outcome it is the whole ranked list and both `success` and `breakTools` follow the final tier.
    A `null` matched tier steps nothing, `target` included.
    Tier order is derived in exactly ONE place (`rankedRoutedOutcomes` in `src/systems/checkRoll.js`), consumed by the forced reroute, the `minOutcomeId` gate and the step pass alike: ascending by `dc` (relative) or `start` (fixed), non-finite ranks dropped, and the FIRST authored tier kept among equal ranks; callers locate a tier in it by ID, never by object identity.
    The `minOutcomeId` gate uses that ranking only to LOCATE the required tier and still compares threshold VALUES, because `_normalizeRoutedOutcome` stores duplicate and overlapping ranges without complaint (`rangeOverlap` is a `critical` READINESS issue, never an ENFORCEMENT — readiness reports it, the normalizer still persists it and the roll path still runs), so two fixed tiers sharing a `start` compare equal and the craft passes.
    Full semantics — including the acknowledged rolled-tier/final-tier asymmetry and the relationship to `clampToNearest` — are in `resolution-modes` § Routed Tier Stepping.

32. **The persisted `tierStep` effect and the runtime `data.tierStepApplied` evidence are different shapes and deliberately different names**, exactly as `natStepping` and `data.natStep` were.
    The persisted effect is the authored REQUEST, `{ mode: "none"|"target"|"up"|"down", steps: number, tierId: string|null }`, one per trigger.
    The runtime evidence is the resolved NET result, `{ mode: "target"|"up"|"down", steps: number, fromOutcomeId: string|null, toOutcomeId: string|null, stepClamped: boolean, triggerIds: string[] }`, at most one per check result.
    Its `mode` is `"target"` whenever a target trigger won, whatever the index delta ("you were placed on Masterwork" has no direction).
    Its `steps` is the **realized** magnitude (`|toIndex − fromIndex|`), not the requested one: an `up 3` that moved one tier reports `1` with `stepClamped: true`, keeping the field consistent with `fromOutcomeId`/`toOutcomeId`, which already describe the realized move — and the chat card renders that count straight to the player.
    `triggerIds` credits the winning target plus every matched relative trigger; a losing or ineligible target contributed nothing to the move and is not credited.
    Evidence is present ONLY on a real tier change, so a fully clamped move and a cancelling `up 1` + `down 1` emit nothing and a relative mode can never report `steps: 0`.
    Gathering emits it from the shared runner but threads it to no chat surface.
    Separately, `data.blockedOutcomeId` (additive alongside `data.minTierFailed`, on a minimum-success-tier failure only) is the tier the recipe minimum BLOCKED — post-step and pre-gate.
    It is named for what the gate did to it rather than "rolled", because this requirement defines **rolled tier** as a term of art for the PRE-step tier; the former `data.rolledOutcomeId` name would overload that word in the same change that defines it.

33. **World modifier library.** The ONE named modifier library is a WORLD record and is defined in full under ## ModifierLibrary; `CraftingSystem` carries no `modifiers` key at all, and this requirement states only what the crafting system's own checks do with it.
    It is referenced by all three activity checks AND by every gathering drop row, event and stamina cost, and it is authored on exactly ONE surface (System settings › Modifiers, relocating to a World route in the follow-up change).
    It replaces `craftingCheck.checkModifiers` (moved up and deleted by `1.22.0`), `CraftingSystem.checkModifiers` and `gatheringConfig.systems[systemId].characterModifiers` (merged and deleted by `1.23.0`), and `CraftingSystem.modifiers` itself (lifted to world scope and deleted by `1.28.0`).
    An entry with an empty expression is kept, not dropped, because the authoring surface can create one.
    Each of `craftingCheck`, `salvageCraftingCheck` and `gatheringCraftingCheck` carries its own `{ defaultModifierPolicy, defaultModifierIds, maxModifierPicks? }` selection over it, normalized by ONE shared derivation (`CraftingSystemManager._normalizeCheckModifierSelection`) so the three cannot drift.
    **A default id naming nothing in the library is dropped ONLY when the Valid Id Basis for the modifier library is known-complete**, preserving order and de-duplication; when it is not, every id passes through untouched.
    That condition is not a caveat but the requirement's operative half since the library left the crafting system: the basis is now derived from a world setting a client may not have migrated, and a pass that read it as an empty library would prune every authored default on the next save (see ### Valid Id Basis and ## CharacterLibraries).
    `min` / `max` clamp that entry's CONTRIBUTION, so a bound means the same thing under every combination rule: the resolved value for a flat expression, and the ROLLED result for a rolling one, the latter expressed in the formula as `min(max((1d8), -1), 6)`.
    Both are absence-preserving in the same way `maxModifierPicks` is: only a FINITE number is attached, and `null` / `''` / `[]` are guarded explicitly before coercion because `Number()` reads all three as `0` and `0` is a real bound.
    An authored `min > max` is preserved verbatim rather than reordered, raises the BLOCKING `modifierBoundsInverted` readiness issue, and makes that entry contribute exactly 0 until it is repaired.
    A bound that is finite but NOT expressible as a dice-grammar `Constant` — `1e21`, `1e-7` — is the SECOND blocking bounds fault, `modifierBoundsUnsafe` (also `critical`), and contains that entry to 0 in the same way; it is a separate issue id rather than a second cause on the first, because the repairs differ and `1e21` is not an inversion.
    The expressibility test is the same `isDecimalSafeTermValue` the term emit asks, so the clamp and the emit cannot disagree about which numbers a formula can carry.

34. **Subject-level modifier picks.** Under the `bySubject` combination rule the pick lives on the record being resolved: `Recipe.craftingModifier.modifierIds`, `Component.salvage.checkModifierIds`, `GatheringTask.checkModifierIds`.
    All three name entries in the WORLD modifier library, so the pick outlives any one crafting system's authoring and a system copied between worlds keeps resolving whatever ids the destination library carries.
    None of the three is pruned against the library at all: `normalizeCheckModifierIds` filters SHAPE and not catalogue membership, so a subject pick is never a Valid Id Basis consumer and the move changed nothing about it.
    All three preserve an AUTHORED EMPTY array as a real pick of zero, distinct from absent, keyed on `Array.isArray` at entry so a malformed member cannot flip an authored empty set back to inherit.
    All three are truncated to `maxModifierPicks` at the resolver rather than only at the picker, so lowering the cap never leaves a record rolling more modifiers than the system permits and never destroys its stored picks.
    **The id COERCION is one rule for all three subjects** (`normalizeCheckModifierIds`, `src/utils/checkModifierPicks.js`): ids are TRIMMED, non-string members are dropped rather than coerced, duplicates are dropped and authored order is preserved.
    Trimming is part of the shape rather than a nicety, and its absence was a live divergence: a per-subject filter that rejected a whitespace-only id but kept `' med '` untrimmed made one authored id resolve against the catalogue on salvage and gathering and be dropped as unknown on crafting.
    **`GatheringTask` is rebuilt by THREE whitelist normalizers, not two, and all three must emit `checkModifierIds`.**
    Two are the mirrored LIBRARY rebuilds — `normalizeLibraryTask` (`GatheringRichStateService.js`) and `_normalizeGatheringTask` (`adminStore.js`) — and either one omitting the key loses the field on save, silently and in one direction only.
    The third is the ENGINE-FACING rebuild `_libraryTaskToRuntimeTask` (`GatheringRichStateService.js`), which projects a library task into the runtime task `GatheringEngine` resolves against, and its failure mode is DIFFERENT and strictly harder to see: the pick persists correctly, both library normalizers are correct, and the pick is simply never read at roll time, so `bySubject` silently resolves the activity's default set for every task.
    A world satisfying the two-rebuild reading exactly can therefore still have `bySubject` wholly broken on gathering.

35. **Failure-result policy.** `failureResultPolicy` (`'never' | 'perRecord' | 'always'`) is present on ALL THREE activity checks — `craftingCheck`, `salvageCraftingCheck` and `gatheringCraftingCheck` — and answers exactly one question: may a FAILED check produce a result at all.
    It is the ORTHOGONAL axis to failure CONSUMPTION (`recipes-and-steps` §Failure Consumption Policy), which answers what a failed attempt costs; gathering carries that cost as what a failed attempt spends, below.
    It **SELECTS an authored failure output and never fabricates one**, so `always` on a record authoring none produces nothing — which is why `perRecord` and `always` share ONE runtime predicate and differ as declarations of intent rather than as a second branch.
    All three normalizers emit it through ONE shared derivation, `normalizeFailureResultPolicy` in `src/utils/failureResultPolicy.js`; because each is a whitelist rebuild, omitting it from any one drops it from that activity on the next save.
    `CraftingSystemManager._normalizeFailureResultPolicy` is a thin delegate to that same derivation, retained for the `DOMAIN.md` **Failure Result Policy** code anchor and called from nowhere under `src/`.
    A newly-created system defaults to `perRecord`, and an absent or unrecognized value normalizes to `perRecord` on read (the `toolBreakage.authority` precedent, requirement 21).
    An UPGRADED world never reaches that default: the `1.25.0` migration seeds `never` onto every check block already on disk (`destructive-changes-and-migrations`), so no existing world changes behaviour.
    `gatheringCraftingCheck` also carries what a failed attempt SPENDS: `failureStamina` (`'full' | 'half' | 'none'`) and `failureDepletesNode` (boolean), each kept only when valid and otherwise absent, which reads as `full` and `true` (`gathering-and-harvesting` §Gathering Economy and Stamina, requirement 15).
    Each gathering stamina pool and node pool may carry the Pool Write Key fields `poolWriteSeq`, `poolWriteKey` and `poolWriteChange`, and gathering stamina evidence adds `charged`, `refundedAmount` and, after an extra charge, `extraCharged` (`gathering-and-harvesting` §Gathering Terminal Settlement and Pool Write Keys).

36. **EIGHT in-system keys are SHADOWED by a world scope setting and remain LIVE AND AUTHORITATIVE FOR EVERY KEY THEY DECIDE** (the blanket form is RETIRED).
    They are `components`, `essenceDefinitions`, `tools`, `componentCategories`, `itemTags`, `categories`, `componentCategoryIcons` and `categoryIcons`.
    Each is marked `SHADOWED` in the shape above; `tools` is declared under `## Tool` requirement 2 rather than in that shape and carries the same note.
    Since `1.30.0` the three ENTITY keys are shadowed by a corpus that is actually WRITTEN, and THREE OF THE FIVE vocabulary keys are too — **the correction is per key, not blanket**.
    `fabricate.worldVocabulary` exists and carries three lists, so `componentCategories`, `itemTags` and `categories` now have a destination; `componentCategoryIcons` and `categoryIcons` still have NONE, and for those two the original reason survives unchanged.
    All eight stay LIVE AND AUTHORITATIVE either way: nothing reads the world half of the three lists until the consumer sweep, so what has changed for them is the REASON they are unshadowed — a destination now exists and no consumer resolves it — and not the fact.
    This requirement's retirement remains bound to that sweep.

    **WHAT THIS REQUIREMENT'S OWN RETIREMENT RETIRES IS THE LIFTED IDENTITY FIELDS, NOT THE ARRAYS — and for two of the three it is never the array.**
    The shed binds to THIS requirement retiring, not to the read repointing that has already happened: readers now enter through the read union, and the arrays are unchanged.
    An earlier form of this requirement attributed the shed of all eight keys to the migration; that was aspirational on both counts, and it is corrected here and in the `## Scoped Entity Definitions` banner together, because both carried the identical attribution.
    `components` PERMANENTLY retains `essences`, `difficulty`, `complications`, `salvage` and `id`; `tools` permanently retains `componentId`, `label`, `requirement`, `prerequisites`, `bonus`, `checkBreakable` and `id`.
    `id` is in both lists because it is the JOIN KEY the read union merges on, and a retained-field list omitting it describes an unjoinable record.
    The ground is the SETTLED DECISION of `## Scoped Entity Definitions`'s own Purpose — essences, salvage and difficulty are exactly what two systems SHOULD disagree about — its requirement 1, and the EXHAUSTIVE section enumerations of `### Component scope` requirement 1 ("the component sections are `category` and `essences`", the second added by its own requirement 2a at `1.32.0`) and `### Tool scope` requirement 1, whose OPENING sentence ("There are FIVE tool world-default sections, FOUR of them inherited", amended at `1.31.0` by its own requirement 1a) is what makes the SECTION enumeration exhaustive - its closing "and nothing else" closes the INHERIT-MAP enumeration, which is a different list, which together with the per-SECTION unit of override make those fields unable to move to a membership record WITHOUT AN EXPLICIT, REVIEWED AMENDMENT to that requirement text.
    That is the genuine distinction from `COMPONENT_SECTIONS`, which is a mutable constant a later PR can edit; it is not the membership allowlist either, since the entity roster preserves every authored field verbatim.

    **`essenceDefinitions` IS retirable in full, and the SECTION COUNT is not why.**
    `### Essence scope` requirement 1 is the two-section counterpart, and read as the component and tool enumerations are read it would argue the opposite.
    What makes essences different is that the destinations EXHAUST the shipped record: `## EssenceDefinition` carries only identity, `enabled`, and the two fields `### Essence scope` requirement 1 maps onto `effectSource` and `macro` by name.
    Nothing is left without a home, while `## Component` and `## Tool` each retain fields with no destination at all — and THAT RESIDUE is the asymmetry.

    **WHAT THE IN-SYSTEM ARRAYS NO LONGER DECIDE, AND WHY THE BLANKET FORM WAS RETIRED**.
    This requirement used to say the in-system record decides EVERY key it carries, without exception.
    That made every world-scope screen a false statement: the system rules editor renders `Inheriting` beside a `World default: …` line and the rules list renders an `Inherits world defaults` pill, and under the blanket form a GM who edited a world default changed nothing in a system marked inheriting.
    The claim was true at the instant the switch was flipped and false the moment the world default moved.
    **An inheriting system FOLLOWS its world default**, so the blanket form is retired and replaced by a rule the switch decides:

    - a section a membership record marks **OVERRIDING** is answered by the SYSTEM'S OWN value, which is the in-system record for as long as the lifted fields have not been shed;
    - a section it marks **INHERITING** — including one its `inherit` map omits, which `isSectionInherited` reads as inheriting — is answered by the **WORLD DEFAULT**, applied onto the shipped field names that section is spelled over;
    - every other key the in-system record carries, including all four lifted IDENTITY fields, is still answered by that record and nothing else.

    **NO EXISTING WORLD MOVES**, and the reason is mechanical rather than a promise.
    `buildMembershipRecord` writes every section `false` for every `(entity, system)` pair the `1.30.0` migration creates, so every section is OVERRIDING on a migrated world; a world that predates the membership record has no world half at all and its rows are answered BY REFERENCE.
    The only rows whose resolution changes are the ones a GM has explicitly switched, which is the opt-in the screens describe.

    **THE MEMBERSHIP RECORD'S STORED SECTION BLOCK DOES NOT WIN AN OVERRIDING SECTION**, and that asymmetry is deliberate.
    It is the RETAINED dormant override `setSectionInheritance` keeps; no shipped editor writes it, and the migration froze it at `1.30.0`, so letting it beat the in-system record would revert every post-migration edit on the very next read — the same failure the identity clause below exists to prevent, transposed onto behaviour.
    It becomes the answer only when the lifted fields are shed and a writer for it ships.

    **`enabled`, component `tags` and tool `repairRequirements` ARE NOT SECTIONS** and are not switched by this rule; they are answered by the in-system record unchanged.
    Naming them matters because all three are emitted by a resolver — `enabled` and `tags` unconditionally — so a reading of this requirement that simply dropped the in-system re-application would hand every one of them a frozen migration-time copy.

    While this requirement holds the in-system arrays stay **LIVE AND AUTHORITATIVE** for everything above that they still decide, and the world copy is the **World Identity Snapshot**: equal to them at migration time by construction, and written by no identity writer thereafter.
    That snapshot is now READ — every non-UI reader enters through `## Scoped Entity Definitions` requirement 15's read union — but it never WINS an ORDER or a ROW the in-system record decides, it never wins an IDENTITY field, and the union re-derives identity from the in-system record on every read.
    Reading it is not authority, and neither is a shed: nothing is removed from any of the eight keys while this requirement holds.
    The world corpus is nevertheless part of each key's VALID ID BASIS — see `## Scoped Entity Definitions` requirement 16 — so a reference is pruned only when BOTH halves can vouch for the id set, and a world setting that has never been written vouches for nothing.

37. `CraftingSystem.iterative`, when present, is `{ version, counters, actions, sessionSupply?, actionAdjustments?, componentRules?, check?, statuses?, everySession?, circumstances? }`, rebuilt with a fixed key set at every level, and any key the normalizer does not know is dropped.
    - A counter is `{ id, label, description?, limit, min?, max? }`.
    - An action is `{ id, label, description?, icon?, categories, usesSession, availability, costs, check, effects, materials?, prerequisiteIds?, difficulty? }`.
    - `prerequisiteIds` names world Character Prerequisites, never Required Knowledge recipe ids: trimmed, non-empty, de-duplicated strings, emitted only when non-empty.
      A present `prerequisiteIds` that is not an array is kept as authored and raises `iterativeInvalidEntry`.
    - A cost is `{ id, counterId, amount, needsEnough }`.
    - An effect is `{ id, name?, description?, when, target, op, amount }`.
      Its `target` is `{ kind: 'counter', counterId }` with `op` `add`, `subtract` or `set`, or `{ kind: 'status', statusId }` with `op` `apply` or `remove`; a status effect's `amount` is its Status Duration in Crafting Sessions, blank for until removed, and always blank on `remove`.
    - A material is `{ id, options }`, used up once per Iterative Attempt by any one of its options, and `materials` is emitted only when non-empty.
      An action holds at most 32 materials, and more raises `iterativeInvalidEntry`.
    - A material option is `{ id, quantity, match: { type: 'component', componentId } }`, whose `quantity` is a positive integer defaulting to `1`, or `{ id, quantity: 1, match: { type: 'currency', unit, amount } }`, whose `amount` is a positive finite number and whose `quantity` is written as `1`.
    - `label` is a trimmed string (default `''`).
    - `description`, `icon` and `name` are trimmed strings emitted only when non-empty, and `categories` holds unique trimmed strings.
    - `amount` is a trimmed string, and a finite number becomes its string.
    - An absent, `null` or non-object `iterative` normalizes to absent, so a system that never authored it persists no `iterative` key.
    - `version` is written as the build's `ITERATIVE_LIBRARY_VERSION` (`4`), and an absent `version` reads as `1`; a version-1 block needs no migration, because no version-1 build wrote `materials`, so it reads as a version-2 block whose actions have none.
      A version-2 block needs none either: it reads as version 3 with no `sessionSupply`, which means no limit.
      A version-3 block reads as version 4 with no `prerequisiteIds`, `actionAdjustments` or `componentRules`, each of which means unused.
      A version-3 block likewise reads as version 4 with no `check` and no `difficulty`, which means the check is on and every action rolls at its default difficulty.
      A version-3 block likewise reads as version 4 with no `statuses` and no `everySession`, which means none.
      A version-3 block also reads as version 4 with no `circumstances`, which means they are off.
    - A block whose `version` is above the build's is kept verbatim and reported `iterativeVersionUnsupported`.
    - Every counter, action, cost, effect, material and material-option id matches `^[a-z][A-Za-z0-9]*$`, is unique within its list (a material-option id within its material), and is never minted or rewritten by a normalizer.
    - `usesSession` defaults to `true`, `check` (`'roll' | 'none'`) to `'none'`, `availability` to `{ combine: 'all', rules: [] }`, and a cost's `needsEnough` to `true`.
    - `limit` (`'none' | 'perRecipe' | 'global'`) defaults to `'none'`.
    - A counter's `min` and `max` are absent unless authored, and are kept under every limit.
      They are read only under `perRecipe`, as defaults a Counter Instance overrides, and under `global`, as fixed bounds.
    - A counter or action with a missing, malformed or repeated id is dropped (the first wins), because every reference to it then reports as unknown.
    - A cost, effect, material, material option or `CounterRule` that does not parse is kept as authored, with only its record's known keys, and is never dropped.
      Not parsing means a missing, malformed or repeated id, a missing or malformed reference id, an unknown `source`, `op` or `target.kind`, an empty or malformed `previousAction.actionIds` or `circumstance.circumstanceIds`, a non-finite `value`, or an `amount` that is neither a string nor a finite number.
      For a material, not parsing also means an `options` that is empty or not an array, or a place past the 32nd; for a material option, a `match.type` other than `component` or `currency`, a missing `componentId` or `unit`, a component `quantity` that is not a positive integer, or an `amount` that is not a positive finite number.
      A material keeps its parsing options normalized beside one kept as authored.
    - A `CounterRule` that does not parse raises `iterativeInvalidRule`, and any other entry that does not parse raises `iterativeInvalidEntry`.
      Both are blocking.
    - An absent or `null` enum value takes its default.
      A present value outside the enum (`check`, `limit`, `combine`) is kept as authored and raises `iterativeInvalidEntry`, never falling back to the default.
    - A `CounterRule` is `{ source: 'counter', counterId, op, value }`, `{ source: 'sessionCount', op, value }`, `{ source: 'previousAction', actionIds }` or `{ source: 'circumstance', op, circumstanceIds }`, where a comparison `op` is one of `>=`, `<=`, `>`, `<`, `=` and `value` is finite.
      It may also be `{ source: 'status', op: 'in' | 'notIn', statusIds }`, which holds with `in` when any named status is active, and with `notIn` when none is; `statusIds` is a non-empty, de-duplicated id list, an absent `op` reads `in`, and the normalizer always emits it.
      A status rule with an empty or malformed `statusIds`, or an `op` outside `in` and `notIn`, does not parse.
      A circumstance rule's `op` is `in` or `notIn`, an absent one reads `in`, and any other `op` makes it not parse.
    - `EffectWhen` is `{ combine, checkOutcomeIds?, success?, value?: { op, value }, rules? }`, with `combine` (`'all' | 'any'`) defaulting to `'all'`.
      `checkOutcomeIds` and `rules` are emitted only when non-empty, `success` only as a boolean, and `value` only as `{ op, value }`.
      A present `success` that is not a boolean, a present `checkOutcomeIds` or `rules` that is not an array, or a `checkOutcomeIds` entry that is not a non-empty string makes the `when` not parse, so its effect is kept as authored and never narrowed.
    - A present `availability` that is not an object, or a present `availability.rules`, `costs`, `effects` or `materials` that is not an array, is kept as authored and raises `iterativeInvalidEntry`, so a malformed restriction never widens to none.
    - Inside an iterative record every non-optional key is emitted at its default, as a deliberate exception to Recipe requirement 18, because the record is absent unless authored and its readers are new.
      Optional keys are omitted when absent.
    - No normalizer prunes a cross-record reference, so a dangling id survives and is a readiness issue.
    - `sessionSupply` is `{ mode, start, every, unit, bankLimited, bankLimit }`, emitted only when authored; an absent one reads as `mode: 'none'`, and an absent field takes its default.
      The defaults are `mode: 'none'`, `start: 3`, `every: 8`, `unit: 'hours'`, `bankLimited: true` and `bankLimit: 5`.
      A non-object `sessionSupply`, or one with a present field outside its range (`mode` not `none`, `time`, `gm` or `both`; `start` not a non-negative integer; `every` or `bankLimit` not a positive integer; `unit` not `hours` or `days`; `bankLimited` not a boolean), is kept whole as authored and raises `iterativeSessionSupplyInvalid`.
    - `check` is `{ enabled, landingOutcomeId }`, the iterative crafting check's switch, emitted only when authored.
      An absent, `null` or non-object `check` reads `{ enabled: true, landingOutcomeId: null }`; `enabled` is off only when it is exactly `false`, and `landingOutcomeId` is a trimmed non-empty string or `null`.
      A malformed `check` is coerced rather than kept, because it can only make the check roll.
    - An action's `difficulty`, its Action Difficulty, is `{ tierId?, dc?, adjustment?, successes? }`, emitted only when non-empty.
      `tierId` names one of `craftingCheck.routed.tiers`; `dc` is a safe integer, `adjustment` a finite number and `successes` an integer from 0 to 20.
      A non-object `difficulty`, or one with a present field of another type or out of range, is kept as authored with its known keys and raises `iterativeInvalidEntry`, because coercing it would move the difficulty silently.
      A well-typed custom `adjustment` that the check's `adjustmentKind` rejects (a multiplier at or below zero) is kept as authored and raises `iterativeDifficultyInvalidForKind`, judged against the live kind.
    - Iterative data is kept, inert, in a system of any other mode.
    - An Action Adjustment is `{ id, name, op, target, counterId, from, amount, when }`: `name` is a trimmed string, `counterId` `null` (every counter) or a counter id, `from` defaults to `{ kind: 'all' }`, and `when` to `{ combine: 'all', rules: [] }`.
      A category `from` is stored trimmed, with its letter case as authored.
      Action `categories` are stored trimmed and de-duplicated, as before, and never case-folded.
      Matching it against an action's `categories` ignores case and surrounding space (`resolution-modes` § Action Adjustments).
      An adjustment with a missing, malformed or repeated id is dropped (the first wins).
      An adjustment or start rule that does not parse is kept with only its known keys and blocks: an unknown `op`, `target` or `from.kind`, a malformed `counterId`, `category` or `actionId`, an `amount` that is neither a string nor a finite number, or a `when` whose `combine` is unknown or whose present `rules` is not an array.
    - A `componentRules` entry is `{ componentId, rules }`, one per component (the first holding a rule wins), an entry with no rule is dropped, and one whose `rules` is present and not a list is kept as authored and blocks.
      A Starting Counter Rule is `{ id, counterId, op: 'add' | 'subtract', amount, per, cap?, floorAtZero? }`, unique by id within its list.
      `cap`, `per` and `floorAtZero` are coerced, because they can only narrow a contribution: `per` defaults to `'unit'`, `cap` is dropped unless `per` is `unit` and it is a positive number, and `floorAtZero` is written only when it is `true`, holding the evaluated amount at 0 rather than letting a negative one flip the op's sign.
    - A Workpiece Status is `{ id, label, description?, maxStacks }`, and `statuses` is emitted only when non-empty; an absent, `null` or empty list emits no key, and a present non-array is kept as authored and raises `iterativeInvalidEntry`.
      A status with a missing, malformed or repeated id is dropped (the first wins), `label` is trimmed, and an absent `maxStacks` reads `1`.
      A present `maxStacks` that is not a positive integer keeps the whole status as authored, with its known keys, and raises `iterativeInvalidEntry`, because coercing it would change what `@status` reads.
    - An Every-session Effect is `{ id, description?, when: { combine, rules? }, target: { kind: 'counter', counterId }, op: 'add' | 'subtract' | 'set', amount }`, and `everySession` is emitted only when non-empty; a present non-array is kept as authored and raises `iterativeInvalidEntry`.
      Its `when` keeps only `combine` and `rules`, so any check key is dropped, and an entry that does not parse is kept with only its known keys and raises `iterativeInvalidEntry`.
    - `circumstances` is `{ enabled, startId, roll, list }`, emitted only when authored; absent reads as off, the same as `enabled: false`.
      A non-object block, a non-boolean `enabled` or a non-array `list` is kept whole as authored, and so is an entry whose `range`, `next` or `checkBonus` does not parse; each raises `iterativeCircumstancesInvalid`, because coercing it could hand a session a bonus nobody authored.
      `enabled` defaults to `false`, `startId` is an id or `null`, and `roll` is a trimmed expression with an absent or empty one read as `'1d100'` and a present non-expression written `null`.
      An entry is `{ id, label, description?, tint, range, next, checkBonus }`, and one with a missing, malformed or repeated id is dropped (the first wins).
      `range` is `null` or `{ min, max }` with open `null` ends, both ends `null` normalizing to `null`, which means the circumstance is only ever followed; an end that is not a finite number does not parse.
      `next` is `null` or `{ circumstanceId, always, roll, range }`, every key written, with `always` defaulting to `true`, `roll` to `'1d100'` and `range` to `{ min: 1, max: 100 }`, so turning Always back off restores the authored roll; a malformed `circumstanceId`, a non-boolean `always` or an unreadable `range` does not parse.
      `tint` is coerced, because it can only lose a colour: a bare palette key with any `--fab-tag-` prefix stripped, else `null`.
      `checkBonus` is a safe integer defaulting to `0`; any other value, a numeric string included, does not parse.
      Ids are never rewritten, so a rename edits no reference.

38. `CraftingSystem.exportVersion`, the Export Version, is optional and MUST match `^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$`; it has no default.
    - An absent or invalid value MUST persist no key, and an update carrying an invalid value MUST remove the key; `1.0`, `v1.0.0`, `1.0.0-beta`, `01.0.0`, a value with surrounding whitespace and a number are all invalid.
    - An update that does not carry the key keeps the stored value.
    - "Greater" compares MAJOR, then MINOR, then PATCH, numerically, so `1.10.0` is greater than `1.9.0`.
    - It is authored when publishing and versions the system's published content; it is distinct from the export envelope's `schemaVersion` and `fabricateVersion`.
    - On an installed system it is informational, because the Installation Record (§ Publication Records) gates updates.

39. `CraftingSystem.img` is an optional picture path, trimmed, and has no default.
    - An absent, blank, whitespace-only or non-string value MUST persist no key, so a system saved before the field loads and saves unchanged and needs no migration.
    - An update carrying a blank value MUST remove the key, and an update that does not carry the key keeps the stored value.
    - It is classified as a `labelling` field for invalidation.

    #### Scenario: A system picture is trimmed and a blank one is omitted

    - **WHEN** a system is normalized with `img` `"  icons/svg/book.svg  "`, and another with `img` `"   "`
    - **THEN** the first stores `icons/svg/book.svg` and the second stores no `img` key

**Disambiguation:** `checkBreakage` (per-check, decides WHEN tools break under `checkDriven`) is distinct from the gathering realm rule `toolBreakagePolicy` (`failureOnBreak | successDespiteBreak`, defined in `gathering-and-harvesting`, which governs what a broken tool does to the gather outcome).
The two are unrelated and independently applied.

### System Validation Report

The **system-validation report** is a derived, computed view over a crafting
system and its entities — recipes, gathering environments (with their tasks and
events), components (salvage), and the system's own fields.
It is NOT persisted: there is no new field on `CraftingSystem`.
It is recomputed on demand from the live system, recipes, environments, and
components, so it always reflects the current configuration and auto-clears when a
gap is fixed.

The report has the shape:

```text
SystemValidationReport = {
  issues: SystemValidationIssue[],
  counts: { critical, warning, info, blockers },  // integer counts
  blocksSystem: boolean,                           // true iff any issue blocks: 'system'
}

SystemValidationIssue = {
  kind: 'recipe' | 'environment' | 'task' | 'event' | 'salvage' | 'system',
  entityId: string | null,        // the offending entity, or null for system-wide
  entityName: string,             // display label for the entity
  severity: 'critical' | 'warning' | 'info',
  blocks: 'enable' | 'visibility' | 'system' | undefined,
  code: string,                   // stable machine code; the UI maps it to copy
  message: string,                // default human-readable message
  nav: { view: string, tab?: string },  // deep-link target for the GM overview
}
```

Requirements:

1. The report composes the existing per-entity readiness evaluators (recipe,
   environment, salvage, ingredient-signature) and re-tags each composed issue
   with its `kind`, `entityId`, and `nav`.
2. The report adds NEW system-level checks keyed on the system's own fields.
   Most are `blocks: 'system'` (a progressive system with no progressive check or
   no component with a difficulty of 1 or more; multi-step recipes left on in
   alchemy mode; an alchemy ingredient-signature collision).
   The routed crafting-check formula check is keyed ONLY off the system MODE plus
   `craftingCheck.routed.rollFormula`: a `routedByCheck` system with no formula
   emits a `routedCheckNoFormula` issue that is `severity: 'critical', blocks:
'system'` **unconditionally** — every recipe in the mode routes by the check, so
   the gap is a whole-system blocker independent of any recipe, computed with NO
   recipe scan.
   A `routedByIngredients` system never emits `routedCheckNoFormula` (its check is
   optional).
   These blockers are distinct from the per-recipe routed-authoring warnings, which
   stay `severity: 'warning'` with no `blocks`.
   Routed SALVAGE adds the parallel `salvageRoutedNoFormula` and
   `salvageRoutedNoTiers` checks, keyed off `salvageCraftingCheck.routed.rollFormula`
   and its active-type outcome tiers.
   Because salvage is a per-component opt-in rather than a whole-system selection,
   these carry no `blocks` field: each is `severity: 'warning'` while no component
   declares salvage result groups and escalates to `severity: 'critical'` (still no
   `blocks`) once one does, so a misconfigured optional feature never hides the system.
3. `blocks` carries the visibility contract consumed by `recipe-visibility`:
   `'system'` hides the whole system for non-GM users; `'visibility'` hides one
   entity; `'enable'` marks an entity that cannot be enabled until its gap is
   fixed.
4. The report computation is pure — no Foundry runtime globals, store reads, or
   I/O — so it is unit-testable and reusable from both the synchronous visibility
   hot-path and the GM overview view.
5. An `iterative` system adds the iterative readiness codes (`resolution-modes` § Iterative Validation), as `kind: 'recipe'` or `kind: 'system'`, none carrying `blocks: 'system'` or `blocks: 'visibility'`.
   Each iterative issue also carries `entityKind: 'recipe' | 'counter' | 'action' | 'system'`, naming the record its `entityId` identifies, because counter ids and action ids are unique only within their own list.
   A recipe-scoped iterative issue also carries `stepId` and `stepIndex` (`resolution-modes` § Iterative Validation), and no other issue carries either key.

## CurrencyConfig

### Purpose

Define the WORLD currency configuration: the one coin ladder a world has, how coins are read and spent, the selected provider, and the GM macro set.

Currency is world scope rather than per crafting system because a world runs exactly ONE Foundry game system, so there is exactly one way actors store coins.
Two crafting systems cannot meaningfully disagree about how to read the same actor's purse, yet the per-system model invited a GM to configure the ladder repeatedly and let two systems disagree.
What a crafting system still owns is a single boolean — `requirements.currency.enabled`, whether it PARTICIPATES — which is deliberately NOT duplicated here, because a world-level flag and a system-level flag could then disagree.

It is persisted as the `fabricate.currencyConfig` world setting (`scope: "world"`, `config: false`, `type: Object`, default `{}`); `CurrencyConfigStore` is the persistence shell and `normalizeWorldCurrencyConfig` is the normalizer.

```ts
type CurrencyConfig = {
  spendStrategy: "actorProperty" | "actorInventory" | "macro"; // default "actorProperty"
  providerId: string; // default ""; meaningful only under actorInventory, always persisted
  macros: { canAfford: string; increment: string; decrement: string; balance: string }; // default all ""; meaningful only under macro
  units: CurrencyUnit[]; // default []
};
```

### Requirements

1. The config carries **no** `enabled` key.
   Participation is a per-crafting-system decision (`requirements.currency.enabled`), and keeping the flag out of this shape is what stops the two scopes from ever contradicting each other.
2. `spendStrategy`, `providerId`, `macros`, and the `units[]` profile rules are unchanged in substance by the move to world scope — only their owner changed.
   `CraftingSystem` requirements 15-20 define them and the `CurrencyUnit` section defines a unit; this section does not restate them.
3. Normalization is total and non-throwing.
   `normalizeWorldCurrencyConfig` always emits all four keys, drops an unusable unit entry (a non-object, or one resolving to an empty id) rather than repairing it while normalizing every usable entry to the canonical `CurrencyUnit` shape, maps a legacy `provider === "system"` + `systemAdapter` block forward to the matching seeded profile and spend strategy (requirement 17), and never re-emits the legacy `provider`, `systemAdapter`, or `inventoryMode` inputs.
   It is `normalizeCurrencyConfig` minus `enabled`, so the world shape and the legacy per-system shape cannot drift apart.
4. **Persistence is NOT gated on profile validity, and that is deliberate.**
   A GM authors a ladder incrementally, so the profile is transiently invalid the moment they add the first of two units or clear an `actorPath` to retype it; refusing those writes would make the editor unusable.
   The store normalizes on read AND on write and always saves, exactly as the per-system editor did before the move.
5. `validate()` (`validateCurrencyProfile`) is offered so a surface can SHOW the GM what is still wrong; it never gates a write.
   The World then `Rules & Resources` route is that surface and MUST render the result once a ladder exists (see `ui-world-scope/spec.md` _GM World Rules & Resources Route_ for the empty-ladder suppression), so a ladder that cannot be spent against is visible where it is authored rather than only at craft time.
   Validity is also resolved where it matters — at craft time, in `resolveCurrencyContext`, which surfaces a clear error and refuses to spend rather than spending against a broken ladder.
   That refusal MUST carry its reason to the caller.
   A probe or gate that reduces a resolved refusal to a bare `false` reports a shortfall the player does not have, and is a defect.
   The reason covers both an invalid profile and a resolvable profile with no usable coin spender, and names which of the two it is.
   It does NOT cover a per-actor failure such as a present-but-wrong actor data path, which profile validation cannot detect.
6. The one structural refusal the store makes is a sub-unit edit that would self-reference or create a cycle, because that corrupts the graph every reader walks rather than merely leaving the ladder incomplete.
   Deleting a unit additionally strips every `contains[]` entry pointing at it, so a deletion never leaves a dangling edge for a reader to defend against.
7. **Unit `id`s are stable and are never rewritten**, because recipe currency options (`Ingredient.match.unit`) and salvage currency requirements (`CurrencyRequirement.unit`) store unit ids rather than labels, so a dropped or re-keyed unit orphans every reference to it.
   Every reconciliation of two ladders is therefore keyed by `id` and is reference-preserving: the `1.26.0` migration UNIONS units by id across every crafting system (the first system wins an id collision), and import merges an incoming ladder by id with the DESTINATION definition winning (see `import-export`).
8. Exactly one runtime chokepoint composes the two scopes.
   `getCurrencyRequirementConfig` takes `enabled` from the crafting system and `units` / `spendStrategy` / `providerId` / `macros` from this config, reaching each through a seam (`getCraftingSystemManager`, `getCurrencyConfig`) with a `game.fabricate` global fallback.
   No RECIPE-KEYED affordance, spend, or refund path reads the configuration any other way, which is why relocating it changed no engine logic.
   The paths that are not recipe-keyed are the two published world-scoped members of requirements 10 to 14, the affordability check and the currency credit — and one of those two WRITES.
   Both read the world half alone through the same `getCurrencyConfig` seam and compose nothing.
   A recipe's currency result is a recipe-keyed credit.
   It composes the system's `requirements.currency.enabled` through `getCurrencyRequirementConfig` and then reuses the credit effect writer.
9. The config is world data and is therefore NOT part of the `CraftingSystem` record, but unlike `gatheringParties` it DOES ride along with crafting-system import/export, as its own envelope slice.
   The difference is that an exported recipe's currency cost names a unit id that is unusable unless the unit arrives with it, whereas no exported record references a party.
10. The published affordability check (`game.fabricate.checkAffordability`) and the published currency credit (`game.fabricate.creditCurrency`), both members of the companion contract — see `companion-api` — answer against the WORLD configuration ALONE and consult no crafting system's `requirements.currency.enabled` toggle.
    They are structurally unable to: neither resolves a crafting system and neither holds a system-manager seam.
    That is the correct scope because the questions they answer have no recipe — a downtime activity settled by a companion belongs to no crafting system, so there is no toggle whose answer could apply to it.
11. A caller supplies one `{ unitId, amount }` to either member and performs no aggregation of its own.
    The CHECK is LADDER-AWARE in a sense the credit is not: it compares the actor's total base value across the whole connected branch, so 10 sp affords a 1 gp cost on a ten-silver-per-gold ladder.
    The CREDIT writes ONE denomination — the requested unit's own `actorPath`, set to its current value plus the amount — and makes no change across the branch, so the branch-summing rule above is the check's alone.
12. Both resolve the unit and validate the amount BEFORE invoking any spender, and through ONE shared resolution, so the check and the credit cannot disagree about what a unit is.
    An unresolvable `unitId`, a non-positive or non-finite `amount`, an empty ladder and an invalid profile each answer `success: false` with a distinct outcome, and NEVER `affordable: true`.
    The ordering is load-bearing rather than defensive: the only unknown-unit guard on the craft path lives inside the aggregation step a single-unit question skips, and skipping it prices the cost at a base value of zero, which every purse satisfies — so an unknown unit id, and an amount of zero, would each read as AFFORDABLE.
    A refusal answers `affordable: null` rather than `false`, so "this actor is short" and "this question could not be answered" cannot collapse into the same confident no.
    The credit additionally requires a positive SAFE-INTEGER amount, refusing anything else rather than truncating it, because a truncated amount is a different amount and because `current + amount` stops being exact beyond that range; the check is deliberately NOT narrowed to match, since narrowing what a published member accepts is a `schemaVersion` bump.
13. The CHECK performs no write, and it is GM-gated at the facade, so it introduces no player-reachable trigger for GM-authored macro code with caller-chosen arguments.
    That first conjunct is what licensed a world-scoped surface reaching GM-authored macro code with caller-chosen arguments at all, and it is NOT true of the credit.
14. The CREDIT performs exactly one actor write per call, and it reaches a GM macro — `increment` — that has never before been reachable from a companion.
    Its safety therefore rests on TWO gates rather than one: the GM gate at the facade, and the call-site and election gate that requires a caller declaring a `broadcast` call site to be this client's elected executor.
    A companion effect credit keeps that one write: an `actorProperty` credit carries the effect marker in the same update (see § Companion Effect Marker), an `actorInventory` or `macro` credit carries none, and the operation record's intent and receipt are written to the ledger page rather than the actor.
15. A THIRD pair of world-scoped paths reads and spends against a SET of actors: the pooled balance read and the pooled debit behind the companion contract's pooled holdings members.
    They answer against the WORLD configuration alone on requirement 10's reasoning, and neither consults a crafting system's `requirements.currency.enabled` toggle.
    The pooled read is the only currency path that fires a GM's `balance` macro, and it fires it once per actor, SERIALLY: firing N of a world's own automation concurrently is a behaviour a GM cannot reason about, and the set is a party, so N is small.
16. **A pooled balance COMPOSES BY ADDITION, and that is a property of the readers rather than an assumption.**
    Every coin spender's balance read answers the actor's whole ladder branch expressed in ONE terminal base unit — 1 gp and 10 sp are the same 100 copper to all of them — so N actors' answers are N numbers in one denomination and their sum is the pool.
    No pooled path re-derives a conversion rate.
    **A pool containing ONE unreadable actor is UNREADABLE, not partial.**
    The pooled `available` is `null` the moment any actor answers _cannot see_, because a sum over a subset is a number about a different group than the caller asked about — and it is always too SMALL, so a gate built on it would refuse parties that can pay while looking authoritative.
    Per-actor readings are still reported individually so a caller can say which actor and why.
    An EMPTY actor set reads `0` rather than `null`: nothing was unreadable, and the pool provably holds nothing; refusing an empty set belongs to the calling member, not to this path.
17. **Every per-actor spend in a pooled debit is denominated in the TERMINAL BASE UNIT, and that is a correctness requirement rather than a style.**
    The recipe-shaped aggregation expresses a requirement back in a representative unit by rounding UP, which exists so a SINGLE payer is never under-charged; applied per actor across N payers the same rounding over-charges the POOL by up to `baseValue - 1` for every payer, so on a `gp → sp → cp` ladder four characters splitting one cost could be charged nearly 4 gp more than it.
    In the base unit that ceiling is the identity, so the pool pays exactly what was asked, and the spend path breaks higher denominations to satisfy a base-unit requirement, so paying in copper costs an actor holding only gold nothing extra.
    A pooled debit's amount must be a positive SAFE-INTEGER count whose product with the unit's base value is also a safe integer, on the CREDIT's rule rather than the check's: admitting a fraction would let the debit take an amount the published credit cannot express, so a companion could remove money it could not put back through the API.
    A pooled debit is all-or-nothing — the pool is tested against the total before anything is written — and a failure part-way gives back every payment that settled, in the SAME base-unit amount it was taken, which restores an actor's TOTAL exactly even though their coin MIX may differ.
    A give-back that itself FAILED is recorded and does NOT become a zero-mutation claim, and that exclusion is the whole reason the debit refuses up front in a world that cannot give coin back.
    The pooled READ, unlike the debit, converts its answer BACK into the caller's own unit and FLOORS it, because a pool holding three and a half gold pieces cannot pay four, and because deriving a sufficiency from two different denominations would err PERMISSIVE.

## TravelConfig

### Purpose

Define the WORLD travel configuration: the one realm library a world has, how realms are revealed to players, and whether realm modifiers are disclosed.

Travel is world scope rather than per crafting system because realms are geography.
Northreach Vale is the same valley whether a character is there to gather herbs or to quarry stone, yet the per-system model made a GM running two systems author it twice, link the same Foundry Scene Region to both copies, and reveal it to a character twice — and let the two copies then disagree.
The engine conceded as much: its listing realm context gave up entirely and reported no realm whenever more than one realm-enabled system existed, because it could not say which system's answer was the real one.
What a crafting system still owns is a single boolean — `gatheringRealmSettings.enabled`, whether it PARTICIPATES — which is deliberately NOT duplicated here, because a world-level flag and a system-level flag could then disagree.

It is persisted as the `fabricate.travelConfig` world setting (`scope: "world"`, `config: false`, `type: Object`, default `{}`); `GatheringRealmStore` is the persistence shell and `normalizeTravelConfig` is the normalizer.

```ts
type TravelConfig = {
  revealMode: "manual" | "onPartyTokenEntry" | "alwaysVisible"; // default "manual"
  modifierVisibility: "visible" | "gmOnly";                     // default "visible"
  realms: GatheringRealm[];                                     // default []
};
```

### Requirements

1. The config carries **no** `enabled` key.
   Participation is a per-crafting-system decision (`gatheringRealmSettings.enabled`), and keeping the flag out of this shape is what stops the two scopes from ever contradicting each other.
   A reader that takes participation from here is reading the wrong object.
2. `revealMode`, `modifierVisibility` and the `GatheringRealm` record are unchanged in substance by the move to world scope — only their owner changed, and `craftingSystemId` is dropped because a world realm has no owner.
   `gathering-and-harvesting` defines their semantics; this section does not restate them.
3. Normalization is total and non-throwing, always emitting all three keys.
4. **Realm `id`s are stable and are never rewritten**, because environments (`includedRealmIds` / `excludedRealmIds`), party overrides (`currentRealmOverride.realmIds`) and the actor discovery flag all store realm ids, so a dropped or re-keyed realm orphans every reference to it.
   Every reconciliation of two libraries is therefore keyed by `id` and is reference-preserving: the `1.27.0` migration UNIONS realms by id across every crafting system (the first system wins an id collision, and the discarded copy is REPORTED rather than re-keyed), and import merges an incoming library by id with the DESTINATION definition winning (see `import-export`).
   Realm ids are `randomID()`, so reporting EVERY collision is informative here; the `1.28.0` character-library migration refines that to CONTENT-DIFFERING collisions only, because its preset ids are stable semantic slugs that collide by design (## CharacterLibraries requirement 8).
   A GM-driven realm delete now cascades into environment realm membership (see `destructive-changes-and-migrations`); a merge or migration has no such cascade, which is why neither may ever drop or re-key an id.
5. The store publishes its cache BEFORE awaiting the write.
   Callers read-modify-write, so a second edit starting while the first write is in flight would otherwise read the pre-first-edit config and clobber it.
   The per-system store this replaced was safe by construction because the system manager writes its map before its own await, so publishing late here would be a regression rather than a new limitation.
   The cost is a cache briefly ahead of the setting if the write rejects, which the next load recovers; a lost update is not recoverable at all.
6. Pointing a Foundry Scene Region at a realm is a SINGLE write (`setSceneRegionLink`), because a region maps to at most one realm and so the move must both detach and attach.
   A read-modify-write loop over the realm list would lose every iteration but the last.
7. The config is world data and is therefore NOT part of the `CraftingSystem` record, but unlike `gatheringParties` it DOES ride along with crafting-system import/export, as its own envelope slice.
   The difference is that an exported environment's realm gating names a realm id that is unusable unless the realm arrives with it, whereas no exported record references a party.

## CharacterLibraries

### Purpose

Define the WORLD character libraries: the character-prerequisite library and the modifier library, which were lifted off every crafting system.

Both are world scope because both resolve against the acting CHARACTER rather than against any one crafting system.
"Smith's Tools proficiency at least 1" is a fact about a character and `@abilities.med.mod` is a number read off a character sheet; neither becomes a different rule because the GM switched from the blacksmithing system to the alchemy system, yet the per-system model made a world running three systems maintain three copies of each and let the copies drift apart.

**Unlike `CurrencyConfig` and `TravelConfig`, NOTHING stays on the crafting system.**
There is no `enabled` key here and no participation flag there, because an unreferenced entry already costs nothing, so there is no meaningful "off" state to model.
A reader looking for a per-system half of this concept is looking for something that does not exist.

It is persisted as the `fabricate.characterLibraries` world setting (`scope: "world"`, `config: false`, `type: Object`, default `{}`); `CharacterLibrariesStore` is the persistence shell, `normalizeCharacterPrerequisiteList` and `normalizeModifierLibrary` are the two normalizers, and `src/systems/characterLibraries.js` is the shared read-side resolver.

```ts
type CharacterLibraries = {
  characterPrerequisites: CharacterPrerequisite[]; // default []
  modifiers: ModifierLibraryEntry[]; // default []
};
```

### Requirements

1. **This is ONE setting key carrying TWO independent libraries, and that is a persistence decision rather than a modelling one.**
   The two share no key, no reference, no invariant and no reader: nothing in the corpus reads both.
   The key is shared only so that a fourth near-identical persistence shell is not written beside `CurrencyConfigStore` and `GatheringRealmStore`.
   Splitting it into two keys later would therefore be a pure persistence change with no domain consequence, and every rule below that says "per library" is what keeps that true.
2. **Every operation over this setting is PER LIBRARY, never over the object as a whole.**
   Normalization, the world migration's union, the export slice and the import merge each treat `characterPrerequisites` and `modifiers` separately.
   A single object-level destination-wins merge on import would let a destination world that has prerequisites but no modifiers win the whole slice and silently discard every incoming modifier, which is the concrete harm requirement 1's independence exists to prevent.
3. **The shared key WIDENS the lost-update window across both libraries, and the cost is accepted knowingly.**
   A write to either library rewrites the whole setting, so two GMs editing DIFFERENT libraries can clobber each other where two keys would not.
   The store therefore publishes its cache BEFORE awaiting the write, exactly as `CurrencyConfigStore` does and for the same read-modify-write reason, and with more at stake: a stale read taken during a modifier keystroke writes back a stale `characterPrerequisites` beside it, losing an edit in a list the GM was not even touching.
4. **The store exposes RAW KEY PRESENCE as `isSeeded()`, captured from the raw read before normalizing, and that predicate is what makes a destructive prune decidable.**
   `game.settings.get` on a world setting that has never been written returns the registered default, so an unmigrated world reads `{}`, normalizes to two empty arrays and reports itself loaded — byte-identical, at this store's API, to a GM who deliberately emptied both libraries.
   `{}` means never written, so the Valid Id Basis is UNKNOWN and nothing may be pruned; `{ characterPrerequisites: [], modifiers: [] }` means the GM emptied it, so the basis is real, empty and prunable.
   A write seeds the setting from that point on, so a GM's deliberate deletion starts pruning immediately rather than waiting for a reload.
5. `load()` is GUARDED and never throws, unlike `CurrencyConfigStore.load()`.
   A throw would propagate through `CraftingSystemManager._normalizeSystem` into `hydrate` and out of `initialize()`, which is the failure mode where the manager never initializes at all.
   An unreadable setting degrades to an UNKNOWN basis; it never takes the module down.
6. **Persistence is NOT gated on validity**, exactly as `CurrencyConfig` requirement 4 states and for the same reason: a GM authors a library incrementally, so an entry is transiently incomplete between being added and being filled in, and refusing those writes would make the editor unusable.
7. **Entry `id`s are stable and are never rewritten**, because books and scrolls (`caps.learn.characterPrerequisiteIds`), tool requirement gates (`Tool.prerequisites.ids`), the three activity checks' `defaultModifierIds`, every subject pick, and every gathering drop row, event and stamina cost all store ids.
   Every reconciliation of two libraries is therefore keyed by `id` and reference-preserving, per library: the `1.28.0` migration UNIONS entries by id across every crafting system (the first system wins an id collision, and the discarded copy is REPORTED rather than re-keyed), and import merges an incoming library by id with the DESTINATION definition winning (see `import-export`).
8. **Collision reporting is narrowed to CONTENT-DIFFERING collisions, which is a refinement on the `1.27.0` rule rather than a copy of it.**
   Realm ids are `randomID()`, so a travel collision is already rare enough that reporting all of them is informative; preset ids on BOTH of these libraries are stable semantic slugs (`smithsTools`, `proficientArcana`, `expertCrafter`; `strength`, `perception`, `survival`) and presets are editable once seeded, so a GM who seeded presets into two systems collides on every seeded entry.
   Sameness is judged on the NORMALIZED entry, so a difference in key order or in an absent-versus-undefined bound is not mistaken for a disagreement, and the one collision that changed a rule is not buried under dozens that changed nothing.
9. **The runtime READ is the UNION of the world library and the crafting system's own surviving legacy copy, world first on an id collision** (`resolveModifierLibrary` / `resolveCharacterPrerequisiteLibrary`).
   Before the `1.28.0` migration lifts them, the legacy in-system entries ARE the live corpus, and migrations run on the ACTIVE GM only, so every player and every assistant GM spends at least one session reading a world setting that has not been written yet; without the union their tools, books and checks would resolve nothing at all in that window.
   This is deliberately NOT the silent read-alias the `1.22.0` and `1.23.0` relocations refused: an alias hides a relocation by making the old location keep working forever, whereas this is bounded by the migration, which strips the legacy copy the first time an active GM loads the world.
10. The libraries are world data and are therefore NOT part of the `CraftingSystem` record, but they DO ride along with crafting-system import/export as their own envelope slice, on the terms `CurrencyConfig` requirement 9 and `TravelConfig` requirement 7 state.
    An exported book's learning gate, an exported tool's requirement gate and an exported check's `defaultModifierIds` all name entries by `id` and are unusable in the destination world unless those entries arrive with them.
11. **Both libraries are read DURING crafting-system normalization, which currency and travel are not, and that difference is load-bearing at three sites.**
    `CraftingSystemManager` derives its Valid Id Basis from this store on every `_normalizeSystem` and on every `upsertTool`, so the store must be constructed and loaded BEFORE the manager at startup, a copy-mode import must merge this slice BEFORE the system is created, and that merge must go through (or invalidate) the store rather than writing the setting behind its cache.
    Copying the currency and travel placements — both constructed or persisted late, because nothing reads them during normalization — would prune every incoming reference against a basis that cannot yet see it.

## ModifierLibrary

### Purpose

Define the ONE named modifier library: the ordered list of reusable actor-driven expressions that every activity's check selects over and that every gathering drop row, event and stamina cost references.

It lives in the `characterLibraries` world setting as `modifiers[]` (see ## CharacterLibraries).
It has moved THREE times, and each move deleted the key it left: out of `craftingCheck.checkModifiers` in `1.22.0`, because salvage and gathering select over the same entries so it can belong to no one activity; into a merge with the gathering character-modifier library (`gatheringConfig.systems[systemId].characterModifiers`) in `1.23.0`, because a named actor-driven expression is ONE concept and authoring it twice let a GM define "Medicine" as two unrelated records that could disagree; and out of `CraftingSystem.modifiers` to world scope in `1.28.0`, because an expression evaluated against a character is not a fact about a crafting system.

### Properties

```js
ModifierLibraryEntry = {
  id: string,               // stable reference; trimmed, unique within the library
  label: string,            // GM label; '' when unauthored
  expression: string,       // roll-data fragment evaluated against the acting character
  isRollExpression: boolean,// DERIVED from the expression, never read from input
  icon?: string,            // attached only when authored
  min?: number,             // attached only when authored; absence means unbounded
  max?: number,             // attached only when authored; absence means unbounded
}
```

### Requirements

1. **ABSENT IS NOT AN EMPTY LIBRARY**, and this inverts the rule that stood while the library lived on the crafting system.
   The earlier per-system shape read an absent `modifiers` key as an empty library, so every activity's contribution was nothing and no term was appended; that reading is exactly the Valid Id Basis anti-pattern, and once the library moved to a world setting whose unwritten form reads back as the registered default it would have made every unmigrated client prune every authored default id.
   An unwritten setting is therefore UNKNOWN rather than empty (## CharacterLibraries requirement 4): reading still resolves the union with any surviving legacy in-system copy, and pruning is skipped entirely.
   A library the GM has WRITTEN and emptied is a real empty library, and it does contribute nothing.
2. `normalizeModifierLibrary` is total and non-throwing: ids are trimmed and de-duplicated, an entry with no assignable id or a non-object entry is dropped rather than repaired, a bad expression coerces to `''`, and `isRollExpression` is DERIVED on every normalize so a persisted or imported flag can never contradict the expression beside it.
   It lives in `src/systems/modifierLibrary.js` rather than on `CraftingSystemManager` because it has THREE callers that must agree byte for byte — the world store, the `1.28.0` migration and the export-payload upcast — and a second implementation of a normalizer is how a persisted shape and its migration drift apart.
3. **THE SHAPE IS A SUPERSET**, and each field is honoured by whichever consumer needs it: `min` / `max` clamp the resolved value of a CHECK modifier, while a gathering drop-row reference carries its OWN `min` / `max` that clamp its contribution independently.
4. `icon`, `min` and `max` are ABSENCE-PRESERVING: each is attached only when authored, so `null`, `undefined`, `''` and junk all normalize to the same shape with the key absent, and absence means unbounded.
   `0` is a real bound and survives, which is why the guard is `Number.isFinite` on an explicitly-guarded value rather than truthiness.
   The bounds are asked of the shared resolver rather than re-derived, so the persisted shape and the clamp the engine applies cannot disagree about what an unbounded form is.
5. An authored `min > max` is PRESERVED VERBATIM rather than repaired: it is the blocking `modifierBoundsInverted` readiness issue that the GM must fix, and silently swapping the pair would roll a number nobody authored.
   A finite bound no dice-grammar `Constant` can express (`1e21`, `1e-7`) is the second blocking bounds fault, `modifierBoundsUnsafe`, and contains the entry to 0 in the same way.
6. **AN ENTRY WITH NO EXPRESSION IS KEPT.** The library has an "Add modifier" button, and an entry that vanished on save the moment it was created would make that button appear broken.
   It is still a runtime misconfiguration wherever it is referenced.
7. **A ROLL-SHAPED expression is legal for BOTH consumers**: a gathering drop row evaluates the expression and applies the result as a percentage-point delta, while the active sum/over check appends the DICE to its roll formula so the authored variance survives to the roll and shows on the card.
   Other evaluations place the same selected, actor-resolved and bounded expression as a separate pre-roll whose actual total benefits the target, threshold, or pool; this changes no persisted modifier shape.
   `isRollExpression` is therefore a DISPLAY classification and never a gate; the blocking `modifierRollExpression` readiness issue is RETIRED.

## CurrencyUnit

### Purpose

Define one actor-backed currency denomination and its optional sub-unit breakdown.

```ts
type CurrencyUnit = {
  id: string; // stable internal reference used by CurrencyRequirement.unit and Ingredient.match.unit
  label: string;
  abbreviation: string;
  icon: string;
  actorPath: string; // Foundry actor data path containing the numeric balance (actorProperty strategy)
  denomination?: string; // pf2e coin denomination (pp|gp|sp|cp); used by the actorInventory strategy
  contains: Array<{
    unitId: string; // another CurrencyUnit.id
    amount: number; // positive integer count contained in one parent unit
  }>;
};
```

### Requirements

1. `id` is stable after creation and is the value stored by salvage currency requirements and recipe currency options.
   A unit lives in the world `CurrencyConfig.units[]`, not on a crafting system.
2. `label`, `abbreviation`, `icon`, `actorPath`, `denomination`, and `contains[]` are GM-editable.
   `abbreviation` is **optional** and defaults to the empty string when unauthored.
   It is **never** defaulted to, or persisted as, the unit `id`.
3. A unit must not contain itself directly or indirectly, and a single unit's decomposition must reach each descendant by exactly one path.
   A sub-unit `S` is eligible for parent `P` only when the set of units reachable from `P` (inclusive, through `contains[]`) and the set reachable from `S` are disjoint; this subsumes self-containment, an already-direct child, a cycle back to `P`, and the descendant/diamond cases where `P` would gain two conversion paths to the same node.
   A profile where any unit reaches the same descendant by more than one distinct path is a validation error (conflicting conversion paths).
   A unit legitimately shared as a child of two different parents (e.g. `gp -> sp` and `ep -> sp`) is allowed, because each parent's reachable set is computed over its own subtree.
4. `contains[].amount` must be a positive integer; a non-integer or non-positive amount is a profile validation error.
5. A sub-unit reference must point at another configured currency unit.
6. `actorPath` vs `denomination` vs `abbreviation` validation is conditional on the owning `CurrencyConfig.spendStrategy`:
   - Under `"actorProperty"`, every unit must define an `actorPath`; `denomination` is ignored.
   - Under `"actorInventory"`, every unit must map to a pf2e denomination — `denomination` (defaulting to the unit `id`) must be one of `pp`, `gp`, `sp`, or `cp`; `actorPath` is not required.
   - Under `"macro"`, every unit must define a non-empty `abbreviation` (macros match a unit by abbreviation); `denomination`/`actorPath` are not required.
     Additionally, the config-level `canAfford` and `decrement` macros must be set; the `increment` and `balance` macros are both OPTIONAL, and a world missing either is a documented-normal state rather than a broken one.
     What each absence costs is stated positively, because "optional" alone tells a GM nothing: with no `increment` macro the world cannot refund a cancelled craft, the published currency credit answers _the world cannot express this credit_, and the pooled holdings consume refuses a currency cost up front rather than taking coin it could not give back; with no `balance` macro the world can still spend coin but cannot report it, so every pooled currency reading answers _cannot see_ and nothing else in the request is affected.
     The `"macro"` requirement is unchanged by the abbreviation default: an empty `abbreviation` (the new default for an unauthored unit) still produces the missing-abbreviation validation error under `"macro"`.
7. When a stored `abbreviation` strictly equals the unit `id` **and** the id has the generated-id shape (`/^[A-Za-z0-9]{10,}$/`, matching `foundry.utils.randomID()`, the `randomId()` fallback's 16 base-36 characters, and the 10 hex characters an earlier fallback persisted), normalization treats the abbreviation as unauthored and resets it to the empty string (legacy self-heal).
   Short or non-alphanumeric semantic ids are **deliberately left un-healed** even when `abbreviation === id`: they fail the generated-id shape guard, so a hand-authored abbreviation that intentionally equals a semantic id (e.g. the seeded preset coin keys `cp`/`sp`/`ep`/`gp`/`pp`, the only such ids in practice) is preserved.
   The self-heal only ever fires on the accidental, machine-generated bake.

### Recipe Visibility Requirements

0. `visibilityMode` is the **canonical** recipe-visibility strategy and must be one of `"global"`, `"restricted"`, `"item"`, or `"knowledge"`; unknown, missing, or invalid values normalize to `"knowledge"`.
   It supersedes the legacy `recipeVisibility.listMode` + `knowledge.mode` pair (which requirements 1–8 below describe) and gates the whole Crafting authoring surface (nav group, Settings effect panel, Books & Scrolls, limited-use, learning limits) plus the player book affordances.
   The `1.12.0` migration seeds it from the legacy block (`global`→`global`, `player`→`restricted`, `knowledge`+`item`→`item`, `knowledge`+`learned`/`itemOrLearned`→`knowledge`, `teaser`→`global` with `teaserConfig` preserved, absent/invalid→`knowledge`).
   A stored value is normalized on read to one of the four (unknown/absent→`knowledge`); the visibility runtime instead derives from the legacy pair only for a raw/un-normalized system that carries no `visibilityMode` (`player`→`restricted`, `knowledge`+`item`→`item`, `knowledge`+learning→`knowledge`, else `global`).
   Switching `visibilityMode` migrates no recipes and needs no confirmation.
   The legacy `recipeVisibility` block is retained on read as the derivation source and for its residual `knowledge.learn.dragDropEnabled`.
1. `listMode` (legacy) must be one of `"global"`, `"player"`, or `"knowledge"`.
   Invalid or missing values default to `"global"`.
2. The `knowledge` sub-object is only meaningful when `listMode === "knowledge"`.
3. When `listMode === "global"`, all enabled recipes are visible to all users without restriction or knowledge filtering.
4. `knowledge.learn.dragDropEnabled` controls automatic learning from actor item drops when knowledge learning is enabled; default is `true`.
5. If `knowledge.learn.dragDropEnabled` is `false`, automatic actor-drop learning is disabled and manual learn UI affordances must be used.
6. The per-recipe-item use and learn caps are NOT on `recipeVisibility.knowledge`.
   They live on each recipe item definition (`RecipeItemDefinition.caps`, see that model), so two recipe items in one system may carry different caps.
   `caps.learn.limitRecipes` enables that item's learn cap; `caps.learn.maxRecipes` is normalized to a finite integer `> 0` and is retained only when `limitRecipes === true`, mirroring how `caps.item.maxUses` is retained only when `caps.item.limitUses === true`.
   A `limitRecipes === true` item with a missing or invalid `maxRecipes` is normalized so that `learnsAllowed` (and its legacy `maxRecipes` mirror) seeds to `1` — the value the UI stepper displays — because a limit of "0/undefined" is meaningless and would wrongly read as uncapped downstream, hiding the learn-all CTA.
   The observable behaviour for stored, normalized systems is a 1-learn budget; the surviving runtime uncapped fallback (`RecipeVisibilityService._getLearnCapForRecipe`) is a defensive dead path reachable only from raw, un-normalized test fixtures.
7. `caps.learn.destroyWhenSpent` removes the recipe item once its learn budget is spent; default is `false`.
   It is deliberately distinct from the item craft-charge flag `caps.item.destroyWhenExhausted` and must not be normalized to a shared name.
8. The `1.11.0` migration seeds every existing recipe item's `caps` from the system's old `knowledge.item` / `knowledge.learn` values and strips those fields from `recipeVisibility.knowledge`, so existing worlds keep their behaviour while new recipe items default uncapped.

## EssenceDefinition

### Purpose

Define one essence type used by components and recipe requirements.

**What this record still OWNS after `1.30.0`, and what a World Identity Snapshot is.**
The `1.30.0` world-scope migration lifted this record's IDENTITY — `id`, `name`, `icon`, `colorToken`, `description` — to a WORLD ESSENCE, and its `effectSource`, `macro` and `enabled` onto a per-system membership record.
Those fields nevertheless **REMAIN THE SOURCE OF TRUTH** here.
The readers now enter through the read union, which answers from this record for every field it carries EXCEPT a section this system INHERITS; this record REMAINS the source of truth for the rest while `## CraftingSystem` requirement 36 holds.
Every shipped writer writes this copy, and no identity writer writes the world one.
The world copy is the **World Identity Snapshot**: taken from this record at migration time, equal to it by construction at that moment, and written by no identity writer thereafter.
It is READ now, and it supplies only the keys this record does not carry; where the two disagree the answer is re-derived FROM this record at read time, and the divergence is reported to the GM.
This record OWNS nothing the three destinations do not cover, which is what makes `essenceDefinitions` the one of the three in-system arrays that requirement 36's own retirement can retire IN FULL — see `## CraftingSystem` requirement 36, and note that the two-section count is NOT the reason.

### Properties

```js
EssenceDefinition = {
  id: string,
  name: string,
  icon: string,
  colorToken?: string | null, // a `--fab-tag-*` tag token, or null for the accent default
  description?: string,
  enabled: boolean, // default true; gates essence-carried BEHAVIOUR, never essence arithmetic
  propertyMacroUuid?: string | null, // a script Macro run against every result this essence contributes to
  sourceComponentId?: string | null,
  sourceItemUuid?: string | null, // compatibility alias; may contain a legacy component id
  associatedSystemItemId?: string | null, // compatibility alias for sourceComponentId
}
```

### Requirements

1. `sourceComponentId` is the canonical in-system managed component reference for an essence source.
2. `associatedSystemItemId` is a compatibility alias for `sourceComponentId`.
3. Legacy `sourceItemUuid` values that match a managed component id are treated as source component ids during normalization and display.
4. If an essence source component cannot be resolved, stored source evidence is retained so GM UI can show a stale-but-readable source state.
5. `colorToken` is the GM-authored per-essence colour: a nullable key from the shared `--fab-tag-*` token palette (`sage`, `mist`, `lavender`, `rose`, `peach`, `butter`, `aqua`, `mauve`, `verdant`, `azure`), stored as the bare token.
   It has **no** `customColor` sibling — the palette is the whole vocabulary, because a free hex cannot be guaranteed legible against all seven themes.
   Normalization emits it in **both** branches of essence-definition normalization (the object branch and the legacy id-string branch), so a definition never reaches a surface with the field absent.
   A `null` token, or one naming no declared `--fab-tag-*` token, renders as the theme accent; a declared token outside the offered ten is retained and renders in its own tint though no colour editor offers it, so no migration is required.
6. `enabled` defaults to **true** and is emitted in **both** branches of essence-definition normalization, as `colorToken` is.
   The object branch reads `entry.enabled !== false`; the legacy id-string branch emits `true`.
   No migration is required and adding one would be wrong: essence-definition normalization is a whitelist rebuild that has never emitted the key, so no stored definition carries one and an absent key already reads as enabled.
   The same holds across export, import, copy-import and the export-payload migration, none of which can write a spurious `false`.
7. `enabled` gates essence-carried **behaviour**, never essence **arithmetic**.
   A disabled essence still matches, accumulates and is consumed exactly as before, because a mid-session toggle must not change what an already-held item is worth.
   It carries nothing onto a crafted result: neither its property macro nor its active-effect transfer runs.
   A disabled essence is soft-disabled and fully reversible — nothing is deleted, and every stored reference is preserved and still rendered.
8. A disabled essence MUST NOT be removed from the valid-essence-id set threaded into component normalization, and MUST NOT be filtered out of the component-essence or recipe-essence option sets.
   Three separate whitelist rebuilds are driven by those sets — component essence-quantity normalization, the component editor's update projection, and the component bulk edit's staged essence map — and each would silently destroy authored quantities for a disabled essence.
   Only the ADD-NEW offer list withholds a disabled essence; a disabled essence that already carries a positive quantity, or is already referenced, is rendered with a disabled marker and stays editable and clearable.
9. `propertyMacroUuid` is the GM-authored per-essence property macro.
   It shares its name and its meaning with `Result.propertyMacroUuid` — a macro that rewrites crafted item data before creation — and runs under the same `features.propertyMacros` gate, additionally gated on `features.essences`.
   Normalization applies a document-UUID **shape** check and stores `null` for anything else; it deliberately does not require a `Macro.` prefix, because legacy four-segment compendium uuids still resolve and a stricter test would reject a usable macro.
   The editor's drop handler and the essence editor's validation surface refuse a macro whose own type is not `script` at authoring time.
   That check is repeated at craft time as a backstop, because `command` is a required string on a `chat` macro too and `type` defaults to `chat`, so an imported system or a hand-edited world setting can carry a `propertyMacroUuid` that never passed through the drop handler at all.
   At craft time an unresolvable uuid, or one that resolves to a Macro whose own type is not `script`, is logged and skipped silently.
10. Both new fields survive export, import and copy-import unchanged, and the import reference resolver collects `propertyMacroUuid` as a macro reference owned by the essence.
11. This section describes the LIVE per-system shape and remains authoritative, for every key it still decides, while `## CraftingSystem` requirement 36 holds.
    The readers now enter through the read union, which answers from this record for every field it carries EXCEPT a section this system INHERITS; this record REMAINS the source of truth for the rest while `## CraftingSystem` requirement 36 holds.
    A reader's row is that shape PLUS the resolver's `member` and `inherited` keys, which no stored record carries.
    `## Scoped Entity Definitions` is PARTLY LIVE per requirement — see its banner — and this section's own shape is SHADOWED by a world scope setting the `1.30.0` migration WRITES (identity, one fully-overriding membership record per system, and a world default per section elected from the oldest contributing system) (`## CraftingSystem` requirement 36).
    Where the two disagree, this section is what the code does.

## RecipeItemDefinition

### Purpose

Define one curated knowledge item available for recipe visibility and learning flows.

### Properties

```js
RecipeItemDefinition = {
  id: string,
  name: string,
  img: string,
  description?: string,

  // Union of source references, mirroring Component. Match on the union;
  // recipe items spawn no output, so there is no "spawn from" field. Existing
  // definitions carry only originItemUuid and are never recomputed.
  registeredItemUuid: string | null, // the registered live document uuid
  originItemUuid: string,            // the canonical compendium/source uuid (identity-of-record: the durable flag)
  aliasItemUuids: string[],          // default []; broken-canonical-source fallbacks

  // Canonical recipe↔book membership. Many-to-many: a recipe may
  // belong to several books, and a book may contain several recipes. This inverts the
  // former scalar recipe.recipeItemId reverse ref (removed by the 1.13.0 migration).
  // Authored on the Books & Scrolls item Contents tab.
  recipeIds: string[],               // default []

  // Per-recipe-item use/learn caps. Each recipe item owns its own caps
  // rather than sharing one system-wide config, so a one-recipe scroll and a
  // three-recipe tome in the same system can differ. Absent caps normalize to
  // uncapped (the default for a new recipe item). The recipe-book redesign renamed several
  // cap fields; the NEW names are canonical for new writes, and each legacy name is
  // kept persisted and in sync so an un-migrated raw cap still loads.
  caps: {
    item: {
      limitUses: boolean,            // default false; enables the craft-charge cap
      maxUses?: number,              // times the item grants crafting access
      whenSpent?: "destroyed" | "inert", // canonical; what happens when uses run out —
                                     // "destroyed" removes the item, "inert" keeps it but
                                     // stops granting craftability. Derives from / mirrors
                                     // the legacy destroyWhenExhausted boolean.
      destroyWhenExhausted?: boolean, // legacy mirror of whenSpent === "destroyed"
    },
    learn: {
      consumeOnLearn: boolean,       // default true; consume on drag-drop auto-learn
      limitLearning: boolean,        // canonical; enables the learn cap (legacy: limitRecipes)
      learnsAllowed?: number,        // canonical; finite integer > 0 (legacy: maxRecipes)
      learnScope?: "perInstance" | "total", // canonical; "perInstance" (default) counts per
                                     // physical item document, "total" draws all actors from
                                     // one shared world pool keyed system::defId
                                     // (legacy mirror: learningMode "party" ⇔ "total")
      prerequisiteIds: string[],     // default []; recipeIds a reader must ALL already have learned
                                     // first (AND — "Required Knowledge"; prior-knowledge gate). Folds
                                     // a legacy single `prerequisite` string on normalize.
                                     // Only enforced when limitLearning is true.
      characterPrerequisiteIds: string[], // default []; ids into the WORLD characterLibraries.characterPrerequisites
                                     // that a reader must ALL pass (AND) to learn this book's recipes,
                                     // evaluated against actor roll data. A per-book
                                     // actor-stat gate, distinct from `prerequisiteIds` (prior knowledge).
                                     // Only enforced when limitLearning is true.
      destroyWhenSpent?: boolean,    // default false; destroy the item once its learn budget is spent
      // Legacy mirrors kept in sync with the canonical fields above:
      limitRecipes?: boolean,        // legacy mirror of limitLearning
      maxRecipes?: number,           // legacy mirror of learnsAllowed
      learningMode?: "once" | "ntimes" | "party", // legacy mirror derived from learnScope/learnsAllowed
    },
  },
}
```

### Requirements

1. `originItemUuid` points to the canonical world or compendium item template used for recipe-item matching.
2. New recipe item definitions are created from dropped or selected Foundry items; manual UUID entry is not part of the canonical UI flow.
3. If the source template later becomes unresolved, the stored `originItemUuid` is retained and the definition becomes stale-but-readable.
   A recipe item records the same union of source references a component does — `registeredItemUuid` (the registered live document), `originItemUuid` (the canonical compendium/source uuid), and `aliasItemUuids` — so a compendium-imported book resolves owned copies dragged from either the compendium item or the imported world item.
   The durable `flags.fabricate.roles[systemId].recipeItemDefinitionId` on the source Item is the identity-of-record; `originItemUuid` is a best-effort source pointer, is never recomputed for an existing definition, and `registeredItemUuid` defaults to it when absent.
   See **Recipe Item Identity → Registration Source Identity** for the clone-gate and stamping rules.
4. `recipeIds[]` is the **canonical** recipe↔book membership: it is many-to-many, so a book may contain several recipes and a recipe may belong to several books.
   This is the canonical way to model shared formulas, books, schematics, or recipe scrolls.
   The scalar reverse ref `recipe.recipeItemId` (and the legacy `recipe.linkedRecipeItemUuid` book alias) is removed by the `1.13.0` migration, which inverts it onto `recipeIds`; membership is authored book-side on the Contents tab, and the runtime falls back to the legacy reverse ref only while the system's monotonic `membershipResolvesByRecipeIds` marker is unset.
5. `caps` holds this recipe item's own use and learn caps.
   The use cap (`caps.item.limitUses` / `maxUses` / `whenSpent`) governs how many times holding the item grants crafting access; the learn cap (`caps.learn.limitLearning` / `learnsAllowed` / `learnScope` / `destroyWhenSpent`) governs how many of the item's linked recipes may be learned from it.
   The recipe-book redesign renamed the cap fields; the new names are canonical and each legacy name (`destroyWhenExhausted`, `limitRecipes`, `maxRecipes`, `learningMode`) is persisted and kept in sync so an un-migrated raw cap still loads.
   `caps.learn.destroyWhenSpent` is deliberately distinct from `caps.item.whenSpent === "destroyed"` (`destroyWhenExhausted`) and must not be normalized to a shared name.
6. `caps.learn.learnScope` selects the learn-cap counter scope: `"perInstance"` (default) counts against each physical item document (`recipeItemLearning.learnedCount`), while `"total"` draws every actor's learns from one GM-authoritative shared world pool keyed `system::defId`.
   6a. `caps.learn.prerequisiteIds` and `caps.learn.characterPrerequisiteIds` are each a deduped, trimmed, non-empty string list (default `[]`), normalized with the same shape in `CraftingSystemManager._normalizeRecipeItemCaps`.
   `prerequisiteIds` (**Required Knowledge**) is a list of recipeIds the reader must ALL already have learned; it folds a legacy single `caps.learn.prerequisite` string on normalize (back-compat, no stored data to migrate) and the singular is no longer emitted.
   `characterPrerequisiteIds` references into the world `characterLibraries.characterPrerequisites[].id`: a per-book **character-prerequisite learning gate** where a reader must pass **ALL** referenced prerequisites (AND semantics) against the acting actor's roll data.
   The two gates are distinct — `prerequisiteIds` gates on prior recipe knowledge, `characterPrerequisiteIds` gates on actor stats/flags — but both are only enforced when `caps.learn.limitLearning` is `true` (Limited learning off ⇒ learn freely, neither gate applies).
   An id that no longer resolves is skipped at runtime (fail-open for character prerequisites), so deleting a prerequisite removes its gate rather than bricking the book.
7. The `1.11.0` migration seeds `caps` on every existing recipe item from the system's former `recipeVisibility.knowledge.item` / `.learn` values, then strips those fields from the system config.
   Recipe items created after the migration default to uncapped.

## CharacterPrerequisite

### Purpose

Define one WORLD-scoped, reusable pass/fail condition evaluated against the acting actor's prepared roll data.
The library lives in the `characterLibraries` world setting as `characterPrerequisites[]` (see ## CharacterLibraries); a crafting system carries no copy of it and no participation flag over it.
The GM authors it on the System Settings page THIS change, which is the one surface in the Manager where a world record is edited on a page framed as settings for the selected crafting system; the interim honesty package (a scope chip on the card header, hints reading "shared by every crafting system", and a delete confirmation naming the cross-system reach) is what makes that state honest, and the follow-up change relocates the editor to its own World route.
A book/scroll references a subset by id from `RecipeItemDefinition.caps.learn.characterPrerequisiteIds` to gate who may learn its recipes (behaviour in `recipe-visibility`); a Tool references a subset from `Tool.prerequisites.ids` to gate who may wield it (behaviour under ## Tool); an iterative Crafting Action references a subset from `prerequisiteIds` to gate taking it (behaviour in `resolution-modes` § Character Prerequisites on Actions), and an iterative recipe a subset from `Recipe.iterative.prerequisiteIds` to gate starting it (behaviour in `recipes-and-steps` § Recipe Requirements).

### Properties

```js
CharacterPrerequisite = {
  id: string,     // stable reference stored by caps.learn.characterPrerequisiteIds
  name: string,   // GM label; defaults to "Prerequisite"
  icon: string,   // Font Awesome glyph; defaults to "fa-solid fa-user-shield"
  path: string,   // dotted key into actor.getRollData(), stored WITHOUT a leading @
                  // (dnd5e: "skills.arc.value"; pf2e: "actor.skills.crafting.rank")
  op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "isTrue" | "isFalse" | "exists", // default "gte"
  value: * | null, // comparand; forced to null for the valueless operators (isTrue/isFalse/exists)
}
```

### Requirements

1. `characterPrerequisites` normalizes wholesale from the incoming array (`normalizeCharacterPrerequisiteList`); settings replace rather than deep-merge, so a removed entry does not resurrect.
   An entry with no assignable `id` is dropped.
   The ONE array being normalized is the world library's, and the same normalizer is shared by the world store, the `1.28.0` migration and the export-payload upcast so the three cannot drift.
2. `op` is one of the nine word tokens above; an unknown or missing token normalizes to `"gte"`.
   The three **valueless** operators — `isTrue`, `isFalse`, `exists` — force `value` to `null` and hide the editor's value field; the six numeric operators keep a comparand (an empty-string value normalizes to `null`).
3. `path` is stored WITHOUT a leading `@` (the `@` is a display/authoring affordance only); a leading `@` on input is stripped on normalization.
   It is resolved at runtime as a dotted traversal of `actor.getRollData()`.
   WHAT THAT OBJECT CARRIES IS THE GAME SYSTEM'S CHOICE, and the two systems Fabricate ships presets for do not agree: `dnd5e` spreads `system` onto its roll data, so a bare `skills.arc.value` resolves, while `pf2e` returns `{ actor }` alone, so every `pf2e` path MUST be rooted at `actor.`.
   Foundry itself flattens nothing; an earlier revision of this requirement said it did, and three shipped `pf2e` presets written against that claim could never be satisfied.
   A path that names PREPARED state rather than stored data (`actor.skills.<slug>.rank`) resolves only against a live document, so callers MUST pass `actor.getRollData()` and MUST NOT pass a cloned or serialized projection.
4. Evaluation is pure and Foundry-free (`evaluatePrerequisite` / `evaluatePrerequisites`).
   An unknown or missing `path` degrades to `0` (numeric operators) or `false` (boolean/existence operators) and logs a single `console.warn`; it never throws.
   The iterative action gate passes a silent `warn`, so drawing a Journal or Preview card logs nothing.
   `evaluatePrerequisites` applies **AND** semantics and returns `{ passed, failures }`, where each failure carries a `prerequisitePreview` string (`@path op value`, or `@path op` for valueless) for player messaging.
5. **AN UNRESOLVABLE ID HAS TWO OPPOSITE POLARITIES, one per gate, and neither is a bug.**
   The LEARNING gate fails OPEN: a `caps.learn.characterPrerequisiteIds` entry that resolves to no definition is SKIPPED, so a book with one broken reference still gates on the rest and stays learnable.
   The TOOL gate fails CLOSED: `toolCheckBonus` passes only when `resolved.length > 0 && unresolvedIds.length === 0`, so a single unresolvable id makes the tool fail its gate — and under `gateMode: "usability"` that makes the tool unusable, which blocks every craft, salvage and gathering attempt that requires it.
   Both iterative gates also fail CLOSED: a prerequisite id an action names that its run's terms snapshot does not resolve refuses the attempt `prerequisite-unmet`, and one a recipe names that the live library does not resolve refuses the new workpiece `recipe-prerequisite-unmet`, each as a failing one does.
   The asymmetry is deliberate in each direction — knowledge that cannot be checked is granted, a tool whose gate cannot be checked is withheld — but it is what makes an id-losing prune far more destructive on the tool side than on the learning side, and it is the reason ## Tool requirement 6's prune is now conditional on a known-complete Valid Id Basis.
6. `op` is a deliberate **word-token** vocabulary that parallels the symbolic `CheckBreakageCondition` operators (`==` / `<=` / `>=` / `<` / `>`, defined under **CraftingSystem**).
   The two are the same comparison intent on different surfaces (a stat gate versus a dice-matching trigger) and are intentionally not unified.
   The word-token table has a THIRD consumer: a component complication's `rollCondition` gate.
   All three read ONE table through the exported `compareNumbersByOperatorId(actual, op, expected)`, so a retuned operator cannot mean two things on two surfaces.
   A complication's gate offers the **six numeric operators only** (`eq`, `neq`, `gt`, `gte`, `lt`, `lte` — the entries whose `valueless` is `false`), filtered by the shared valueless predicate rather than hand-listed: a dice total is always a number with no boolean or existence reading, and an `exists` offered against a roll total would be a complication that always fires.
   `compareNumbersByOperatorId` returns `false` for the three valueless ids and for any unknown id, so the gate fails closed on a comparator it does not know.
   The symbolic `CheckBreakageCondition` set stays separate for the reason above and for one more: `evaluateCheckBreakageCondition` is a pure synchronous predicate the authoring-side odds preview consumes, and a complication's condition rolls a live formula, so admitting one as a condition type would make an odds histogram roll dice while charting it.
   The symbolic set also has no not-equals, so `neq` would have no spelling there.

## Component

### Purpose

Represent one curated item entry available to recipes and salvage operations.

**What this record still OWNS after `1.30.0`, and what a World Identity Snapshot is.**
The `1.30.0` world-scope migration lifted this record's IDENTITY — `name`, `img`, `description` and the source link — to a WORLD COMPONENT, and its `category` and `tags` onto a per-system membership record.
Those fields nevertheless **REMAIN THE SOURCE OF TRUTH** here.
The readers now enter through the read union, which answers from this record for every field it carries EXCEPT a section this system INHERITS; this record REMAINS the source of truth for the rest while `## CraftingSystem` requirement 36 holds.
This record PERMANENTLY retains `id`, `difficulty`, `complications` and the whole `salvage` block: they have no destination in the scope model at all, and moving them would need an explicit amendment to `## Scoped Entity Definitions` `### Component scope` requirement 1.
`essences` is the one field that gained a destination WITHOUT leaving: since `1.32.0` the WORLD default carries an `essences` section a system inherits unless it overrides, and this record's own map REMAINS the value an overriding system resolves — the read union answers an INHERITING system the world map and an OVERRIDING one this record, exactly as it does `category` (`### Component scope` requirement 2a).

**"World Identity Snapshot" is NOT the `snapshot` this section already uses, and the two are easy to conflate over the very same three fields.**
Requirement 9c below calls `name` and `img` "the one-hop snapshots", and requirement 9b REFRESHES the description copy from the linked source Item on two triggers — the exact opposite of "refreshed by nothing", so a reader conflating them would conclude the world copy self-heals, which is the belief this clause exists to prevent.
SCOPE and SUBJECT-COPIED-FROM separate them: requirement 9's snapshot is PER-SYSTEM and is copied FROM THE LINKED SOURCE ITEM; the World Identity Snapshot is WORLD-SCOPE, is copied FROM THIS IN-SYSTEM RECORD by the `1.30.0` migration and by the component import that registers it (requirement 12b), feeds no display precedence, and is REFRESHED by nothing thereafter: the world entry editors write it, and nothing copies it again from this record or from the linked source Item.

### Properties

```js
  Component = {
    id: string,
    name: string,
    img: string,
    description?: string,
    originItemUuid: string | null,
    category: string, // default "general"; single-valued grouping axis drawn from CraftingSystem.componentCategories
    tags: string[],
  essences: { [essenceId: string]: number }, // this system's OWN map; a system whose membership record inherits the
                                            // `essences` section resolves the WORLD default's map instead (### Component scope 2a)
  difficulty?: number, // only used in progressive mode

  // GM-authored progressive complications. TOP-LEVEL, beside `difficulty`,
  // because the concern spans all three activities; see requirement 19. The key is ABSENT
  // on a component that authored none, and an authored empty list normalizes to absent.
  complications?: Array<{
    id: string,
    name: string,
    description: string,
    severity: "minor" | "major" | "severe",   // default "minor"; narrative gravity
    visibility: "gmOnly" | "visible",         // DEFAULT "gmOnly"
    activities: { crafting: boolean, salvage: boolean, gathering: boolean },
    match: "any" | "all",                     // default "any"
    when: {
      stageAwarded: boolean,
      stagePartial: boolean,
      stageMissed: boolean,
      checkTrigger: string | null,            // a CheckBreakageTrigger id, never a boolean
    },
    rollCondition: { enabled: boolean, expr: string, cmp: string, value: string },
    effectRoll: { enabled: boolean, expr: string, label: string },
    macroUuid?: string,                       // absent when unauthored
  }>,

  salvage?: {
    enabled: boolean,              // default false
    // GM-authored Result Order Permission for progressive salvage. An absent
    // key reads true, and the default is stated on BOTH _normalizeSalvage return paths.
    allowPlayerResultReorder: boolean, // default true
    ingredientQuantity: number,    // default 1
    toolIds: string[],             // references to per-system library Tools
    resultGroups: ResultGroup[],
    dcOverride: number | null,     // default null; per-component salvage check DC override (replaces salvageCraftingCheck.simple/routed.dc at salvage time)
    adjustmentOverride: number | null, // default null; per-component adjustment for an attribute target, else the evaluation's baseAdjustment
    successesOverride: number | null,  // default null; retained per-component required count, clamped 0–20
    outcomeRouting?: { [outcome: string]: string },  // routed only
    timeRequirement?: TimeRequirement,
    currencyRequirement?: CurrencyRequirement,
  },
}
```

### Requirements

1. `difficulty` is only used in progressive mode.
2. If set, `difficulty` must be an integer >= 1.
3. Each essence key must exist among the ids in `CraftingSystem.essenceDefinitions` when essences are enabled.
4. `salvage` is only valid when `CraftingSystem.features.salvage` is true.
5. When `salvage.enabled` is true, `salvage.resultGroups` must contain at least one result group, with a mode-conditioned upper bound.
   In `simple` salvage mode a component's salvage has exactly one success result group (`role !== 'failure'`) plus at most one reserved `role: 'failure'` group, the failure group tolerated only when `salvageCraftingCheck.simple.rollFormula` is authored; no additional groups are permitted.
   `salvage.enabled` is clamped to `false` in `simple` mode when there is no success group (a failure-only config cannot be enabled).
   Routed mode keeps "one or more"; progressive keeps "exactly one".
   This bound is enforced at the `_normalizeSalvage` normalizer — the single chokepoint every writer passes (GM save, import, copy-mode, migration) — not by any UI control, via a success-first retain-one clamp whose post-clamp `resultGroups[0]` is the first success group (the group the engine awards ON SUCCESS via `slice(0, 1)`, with no role filter).
   **The reserved-failure tolerance is a LIVE CAPABILITY, governed by `salvageCraftingCheck.failureResultPolicy`.**
   Its previous reading — a data-model / validation allowance only, with salvage Simple never awarding or routing to a failure group — is RETRACTED.
   When the policy permits results on failure, the salvage failure branch resolves the reserved group and awards it.
   **Both clamps are unchanged, and the ordering guarantee becomes MORE load-bearing, not less:** the SUCCESS branch still selects `resultGroups[0]` by INDEX, so the FAILURE branch selects the reserved group **by ROLE and never by index**, returning nothing when none is authored — an index-based failure selection would award the full success salvage output on a failed check.
   The `enabled` clamp — a Simple config with no success group cannot be enabled — is unchanged.
6. Runtime essence matching, craftability checks, discovered-recipe craftability, crafting-check contexts, and effect-transfer contexts must count `Component.essences` for actor items that match the component by source reference or name.
   Explicit `fabricate.essences` item flags remain a compatibility override for that item.
   `fabricate.essences` there is the `getFlag` KEY; the STORED path is the doubly-nested `flags.fabricate.fabricate.essences`.
   The `1.34.0` essence merge REMAPS THAT MAP'S KEYS on OWNED ACTOR ITEMS under a whole-corpus unambiguity tie-break, leaves an AMBIGUOUS key alone, and never reaches a world Item or a compendium Item at all (`destructive-changes-and-migrations/spec.md` § Equivalent World Essence Merge requirement 9).
   Leaving a key alone is safe only because of that section's requirement 17 TOMBSTONE, which never reissues a retired id — so a left-alone key can only ever contribute NOTHING, never the WRONG essence.
   The source-reference half of that match is governed by the shared **Component Item Matching** resolver defined below (its identity tier, then the raw-reference fall-through).
   The separate name fallback some callers apply after the resolver returns null is not part of this matcher and is unchanged here.
   That fallback is case-insensitive in `RecipeManager.ingredientMatchesItem`, `RecipeManager.toolMatchesItem`, and `essenceResolver.findMatchingComponent`, and case-sensitive in `CraftingEngine.findComponentItems` (the private `_findComponentItems` spelling survives only as a thin delegate for existing callers).
7. `salvage.outcomeRouting` is only meaningful when `salvageResolutionMode` is `"routed"`.
   In routed salvage mode it keys on the salvage check's outcome-tier NAMES (`salvageCraftingCheck.routed.{relativeOutcomes,fixedOutcomes}` for the active `type`) — the same source the per-component routing editor offers and the runtime routes by — NOT the legacy flat `salvageCraftingCheck.outcomes` list.
   Every SUCCESS tier must route to an existing result group; failure tiers may stay unrouted (the runtime yields nothing for an unrouted outcome), and a route pointing at a deleted group is invalid.
   When the salvage check defines no outcome tiers, routing is impossible and the component must NOT be faulted — the gap surfaces once as the system-level `salvageRoutedNoTiers` issue instead of a per-component error.
8. `salvage.ingredientQuantity` must be a positive integer.
9. A managed component refreshes its stored `name`, `img`, and display-safe plain-text `description` from an updated Item only when the component claims that Item's OWN uuid, as its `registeredItemUuid`, its `originItemUuid` or one of its `aliasItemUuids`.
   The updated Item's `_stats.compendiumSource` and `_stats.duplicateSource` are never refresh keys.
   A sidebar duplicate, a derivative, an unregistered world copy and an actor-owned copy are siblings of the linked source Item, not the linked source.
   9a.
   A component's or recipe-item definition's stored `description` is the RESOLVED plain text of its source document's description.
   A content-link directive resolves to the referenced document's name whether or not the author supplied a label.
   A reference that cannot be resolved contributes its authored label when one is present, and is otherwise omitted rather than rendered as a placeholder word.
   Enrichment output has visibility-gated and secret markup removed before storage, by attribute — GM-only, owner-only, hidden, and unrevealed secret regions are stripped from the resolved markup regardless of which user performed the enrichment — so no such content reaches a stored description or any reader of one.
   Resolution never inlines an embedded document, and never evaluates a dice expression into a fixed number: an inline roll contributes its label when authored and otherwise its bare dice formula.
   9b.
   The stored description is refreshed by exactly two triggers: a linked source item changing, and the GM item-data repair.
   It is not refreshed on render.
   9c.
   Unlike the one-hop `name` and `img` snapshots of requirement 9, a resolved description is N-hop — it embeds the names of other documents.
   Renaming a referenced document, or removing the module that provided it, does not refresh the components quoting it; the GM item-data repair is the reconciliation path.
   A game-system or module content update is likewise a reason to run it.
   9d.
   A name resolved under GM authority may be visible to a player who could not have resolved it themselves; this is an accepted consequence of write-time resolution.
10. When importing or replacing a component source from a Foundry Item, Fabricate must verify a recorded canonical source UUID from `_stats.compendiumSource` or `flags.core.sourceId` before storing it as the component's primary source reference.
11. If the recorded canonical source UUID no longer resolves but the live dropped Item UUID does resolve, Fabricate must store the live dropped Item UUID as the component's primary `registeredItemUuid` and `originItemUuid`, and preserve the broken canonical source UUID in `aliasItemUuids` unless another component of its system claims it (an import withholds it, replace-source refuses) or a World Component other than the one the import adopts claims it (an import withholds it).
    The broken canonical source UUID is never a find-existing or adoption reference.
    A first import that withholds it still reports the fallback it took.
    The exception is importing again an Item whose own uuid a component already claims without that compendium source: the import adds no alias and reports no fallback (see **Recipe Item Identity → Registration Source Identity**); replace-source is not excepted.
12. The broken-source fallback applies to single item import, folder import, compendium pack import, and replace-source.
    12a.
    Every bulk component-import path — compendium pack import, folder import, and the folder-mapping commit — must persist its whole run with a SINGLE `craftingSystems` world-setting write, and the number of writes must not grow with the number of imported items or with the number of mapped folders.
    Each write replaces the entire setting and is replicated to every connected client, so a per-item write makes a bulk import quadratic in corpus size.
    The bound covers the per-folder category/tag set-apply as well as the item import: a mapping commit that imports across several folders still writes once in total, not once per folder.
    Batching must not change any per-item outcome: the same added / updated / skipped classification, the same counts, the same aggregated broken-source fallbacks, the same durable role-flag stamp on each source document, and the same overwrite-on-redrop application of a folder's mapping to already-present components.
    A run that changes nothing in the corpus — every item already present and no mapping to apply — must write nothing to `craftingSystems`; whether it writes `fabricate.componentScope` is requirement 12c's.
    An item that fails part-way through a run must still surface its error to the caller, and the items imported before it must be carried by the run's single write rather than lost.
    A single-item import is its own batch of one and must persist immediately.
    The bound is on the number of PERSISTENCE OPERATIONS a run issues, not on the identity of the key it writes, so a backend that addresses records individually inherits it unchanged.
    It is satisfied today by the single `craftingSystems` write named above.
    The bound gains a DIFFERENTIAL-COST half, which an operation count does not imply: a run that NAMES the systems it touched must not diff another system's records.
    A bare whole-corpus flush is explicitly NOT a violation of that half.
    A run that names nothing is telling the repository it does not know what moved, which is exactly what a deferred-persistence batch flushes with, and narrowing it would drop the in-place mutations such a batch relies on being flushed.
    What the whole-corpus flush costs is a COMPARISON rather than a write: it diffs every system's extracted records against the index, emitting no extra write and no extra replication.
    12b.
    A component import registers a World Component as `### Component scope` requirement 6 states.
    12c.
    A bulk import persists its registrations with a single `fabricate.componentScope` write, issued after its `craftingSystems` write and only when that write resolved or was not needed, and a run that registers nothing writes nothing to that setting.
    A single-item import is its own batch of one here too: it writes its registration after its own `craftingSystems` write.
    A caller that defers its `craftingSystems` write registers only through a registrations array it hands to `flushWorldComponentRegistrations` after that write; without one, the import registers and adopts nothing.
    The registrations belong to the run that recorded them, and a registration is written only for a record the persisted `craftingSystems` setting holds, so a record a rejected or still-pending write left only in memory is registered by the import that next finds it persisted.
    The residual is two overlapping runs over one system: when one run saves before the other flushes, the other registers the first run's freshly adopted record as one the system already held, so its membership keeps the record's own values instead of inheriting the world's.
    A non-GM flush registers and writes nothing, and is answered rather than refused.
    Each registration is decided again when the write is issued, against the scope as it then stands and the system's current records, so a record deleted in the meantime registers nothing and a scope edit made in the meantime survives.
    A rejected `fabricate.componentScope` write is reported on the run's result as `worldRegistrationError`, the import handlers warn the GM once, and it never replaces an error the import is already raising.
    It leaves an in-system record with no World Component, which the next import of that Item registers.
13. `Component.category` defaults to `general`.
    Every component normalizes to at least the reserved `general` bucket; there is no "uncategorized" state.
    A custom token is free text surfaced verbatim; only `general` is localized.
14. `Component.salvage.enabled` is GM-authorable and defaults to `false`.
    It gates salvage at runtime.
    A component whose salvage config is invalidated by a system resolution-mode change is auto-disabled and must be re-enablable from the GM component editor.
    No migration seeds this field; an existing component with authored salvage results but no explicit `enabled` value reads as disabled.
15. Requirement 5 is enforced by normalization, in both directions.
    Component normalization must clamp `salvage.enabled` to `false` whenever the normalized `salvage.resultGroups` is empty, and — in `simple` mode — whenever no success group survives the clamp.
    In `simple` mode the clamp additionally drops surplus groups: it keeps the first success group at `resultGroups[0]`, keeps at most one reserved `role: 'failure'` group (only when `salvageCraftingCheck.simple.rollFormula` is authored), and re-orders a failure-first input so the success group lands at index 0.
    The clamp applies to every writer that passes through normalization — GM edits, import, copy-mode, migration, and the set-apply bulk write — and only ever turns `enabled` off, never on.
    Enforcement must not rest on a UI control's disabled state: a GM surface that merely refuses to _enable_ a zero-group component does not prevent a component from _becoming_ zero-group while enabled.
16. The set-apply component write carries every bulk axis in one persist: category overwrite, additive tag union, tag removal applied after the union, whole-map essence replacement, and progressive DC.
    An axis is written only when the caller supplies it; supplying an empty essence map or a zero difficulty is an instruction to CLEAR that value, not an absent instruction, and a removal-only call is a real edit rather than a no-op.
    Every written component is re-normalized under the owning system's essence and salvage context, exactly as a single-component write is, so an essence outside the system's definitions cannot be introduced and the salvage invariants of this data model continue to hold.
    The bulk axes never carry salvage: salvage is only ever touched by that shared normalization, never edited by this write.
17. **Bulk destroy** deletes every contributing document of the named component **on the target actor** — whole stacks — and never reads `salvage.ingredientQuantity`.
    It is not gated on `salvage.enabled` or on `CraftingSystem.features.salvage`: destroying is not a salvage outcome, and a row blocked for salvage is often exactly the row a player wants gone.
    Whole stacks are the unit because that is what destroying a thing means and the gesture carries no quantity control; salvage's one-unit-at-a-time rule comes from the GM-authored `ingredientQuantity`, for which destroy has no analogue.
    Document resolution uses the **same Component Item Matching resolver salvage uses** (see the `### Component Item Matching` section below), including the case-sensitive name fallback requirement 6 records — a destroy that matched more broadly than salvage would delete documents the player was shown as belonging to a different component.
    The reported unit count derives from the documents the delete **actually removed**, never from the ids requested, because a `preDeleteItem` veto drops individual ids silently while the rest of the batch deletes; a vetoed document is reported to the player rather than counted as destroyed.
    Stack quantities are read through the configured stack-quantity accessor and captured **before** deleting, since a deleted document's name, image and stack size are unreadable afterwards.
18. **Bulk salvage** consumes `salvage.ingredientQuantity` per selected row exactly as a single salvage does.
    There is no per-row quantity in the bulk gesture: each queued row is one `salvage()` call at the component's authored `ingredientQuantity`.
19. **`complications` is TOP-LEVEL on the component and is not part of `salvage`.**
    Two independent reasons hold it there, and the first is the deciding one.
    A complication is scoped to a component's participation in ANY progressive activity — as a recipe result, as a salvage yield, or as a gathering drop — so a cross-activity concern parked inside `salvage`, the salvage-ACTIVITY sub-record, is an aggregate-boundary violation; the sibling that already spans all three activities is `difficulty`, the progressive DC a complication keys on, and it is correctly top-level.
    The second reason is SPEC VALIDITY rather than data loss: requirement 4 makes `salvage` valid only when `CraftingSystem.features.salvage` is true, and a complication authored on a crafting OUTPUT component has to fire on a system with salvage switched off — precisely where a `salvage`-nested record would be spec-invalid.
    A complication fires when the component is PRODUCED as a progressive stage, and never when the component is itself salvaged or spent; complications on the salvaged or crafted SOURCE component are a separate concern tracked separately.
20. `complications` normalizes at the single component chokepoint and is **absence-preserving**.
    The attach emits the key ONLY for a non-empty normalized list, so a component that authored none carries no key at all and its persisted bytes are unchanged.
    There is **no authored-empty state**: unlike `salvage.checkModifierIds`, an empty complication list carries no meaning distinct from absence, so an authored `[]` normalizes to ABSENT.
    No reader may distinguish an absent `complications` from an empty one, and that obligation is audited per reader rather than assumed (the omitted-when-default rule in § Canonical-Write and Legacy-Read Compatibility Policy: legitimate only where NO reader distinguishes the two, which is a property of the readers and is audited per field).
    A member that is not a plain object is dropped; an entry with no authored `id` is minted one rather than discarded.
21. Normalization CLAMPS the three closed vocabularies and PRESERVES every operand.
    `severity`, `visibility` and `match` clamp to their declared token sets, because each drives a rendering treatment rather than a validated operand and no complication validator exists to report an unknown token, so an unclamped value would render as garbage indefinitely.
    The operands — both dice expressions, the comparand, the effect label, the macro uuid and the trigger id — are preserved verbatim, never repaired and never dropped, on the same reasoning the gathering failure-outcome normalizer records: silently deleting a malformed operand makes the validator unreachable and turns an authoring mistake into silent data loss.
    `rollCondition.value` stays a STRING because it may itself carry roll data.
    The single alias is the comparator `ne`, which normalizes to the operator table's `neq`; that is an alias rather than a repair, and every other comparator survives verbatim for the gate to reject.
22. `visibility` defaults to `gmOnly`.
    Every other default on this record preserves pre-existing behaviour; there is no pre-existing behaviour here, so the default is the SAFE one, and an audience Fabricate cannot read must never resolve to "show the player".
23. **`visibility: 'gmOnly'` is a DISCLOSURE guarantee across every Fabricate surface, and is NOT a confidentiality guarantee.**
    A `gmOnly` complication must appear in no chat message, no view-model, no engine return read by a player and no actor-flag run record — including when a GM is the acting user.
    It is nevertheless readable by a determined player, because `craftingSystems` is a world setting and world settings replicate UNFILTERED to every joining client.
    This is the first Fabricate field whose VALUE is intended to be secret, and the limit is stated here and in the field documentation rather than in editor chrome; a GM authoring one must understand that the guarantee is about what Fabricate shows, not about what the client holds.
    **The GM-only chat card does not narrow that limit, and must not be described as though it did.**
    Foundry does not scope whispers server-side: a whispered `ChatMessage` is broadcast in full to every connected client, and `visible` / `isContentVisible` are purely presentational, so a player can read a GM whisper's `content` out of `game.messages` in the console.
    That is core behaviour, identical for core's own Private GM Roll, and it is not a Fabricate defect — but it means the GM card is the same class of home for authored `description` and `severity` that the world setting already is, and neither surface may be offered as confidentiality.
    Relatedly, a whispered message carrying `rolls` is visible to EVERY client, because `visible` short-circuits on `isRoll` before it tests the whisper list; a `gmOnly` complication's card therefore carries no roll, and a `gmOnly` complication's effect ROLL discloses its own existence by design (`AGENTS.md` § FoundryVTT Notes).
24. **`when.checkTrigger` is a trigger id, never a boolean, and a trigger id is owned by exactly ONE activity's progressive check block.**
    `craftingCheck.progressive`, `salvageCraftingCheck.progressive` and `gatheringCraftingCheck.progressive` each own their own `checkBreakage.triggers` id space.
    A complication enabled for several activities therefore matches its trigger clause only in the activity that owns the named trigger, and the clause is INERT in the others.
    An id that resolves to no trigger is likewise inert — fail-open, contributing nothing to `match` — and never a validation error.
    The clause is an id rather than a flag because a `CheckBreakageTrigger` declares each of its three existing effects explicitly and defaulted-off: an "any trigger fires any complication" boolean would hand every already-authored trigger a fourth effect with no GM action at all.
    A complication naming a trigger fires when that trigger's CONDITION matches the roll, regardless of that trigger's own `breakTools`, `outcome` or `tierStep` values, because a trigger's match is a fact about the roll and its three effects are independent of it.
25. **`complications` requires no migration and is not `downgradeLosesData`.**
    Component normalization is an allowlist rebuild, so a component's persisted shape after a save is exactly what that rebuild emits and the key is absent for a component that authored none.
    This is the **omitted-when-default** doctrine of § Canonical-Write and Legacy-Read Compatibility Policy, whose in-file precedent is `salvage.checkModifierIds` and NOT `salvage.allowPlayerResultReorder` — the latter is stamped on both normalizer return paths and is therefore absent-reads-as-default but not byte-preserving.
    No earlier build ever wrote this key, so the write-side alias-retirement rule does not apply; what carries over is the AUDIT obligation at requirement 20.
26. This section describes the LIVE per-system shape and remains authoritative, for every key it still decides, while `## CraftingSystem` requirement 36 holds.
    The readers now enter through the read union, which answers from this record for every field it carries EXCEPT a section this system INHERITS; this record REMAINS the source of truth for the rest while `## CraftingSystem` requirement 36 holds.
    A reader's row is that shape PLUS the resolver's `member` and `inherited` keys, which no stored record carries.
    `## Scoped Entity Definitions` is PARTLY LIVE per requirement — see its banner — and this section's own shape is SHADOWED by a world scope setting the `1.30.0` migration WRITES (identity, one fully-overriding membership record per system, and a world default per section elected from the oldest contributing system) (`## CraftingSystem` requirement 36).
    Where the two disagree, this section is what the code does.

## Recipe

### Purpose

Represent a complete recipe with inputs, outputs, and visibility settings.

### Properties

```js
Recipe = {
  id: string,
  name: string,
  description: string,
  img: string, // default DEFAULT_RECIPE_IMAGE ('icons/sundries/documents/blueprint-recipe-alchemical.webp'); see requirement 16
  craftingSystemId: string,
  enabled: boolean,
  // GM-authored Result Order Permission: may a player reorder this recipe's progressive
  // result stages? An absent key reads true, so no migration seeds it.
  allowPlayerResultReorder: boolean, // default true
  category: string,

  // Multi-step mode
  steps?: Step[],

  // Single-step mode
  ingredientSets?: IngredientSet[],
  resultGroups?: ResultGroup[],

  transferEffects: boolean,
  toolIds: string[], // references library Tools that apply to all ingredient sets across all steps in this recipe
  toolAlternatives?: ToolAlternatives[], // any-one-of Tool groups beside `toolIds`; see IngredientSet requirement 4
  toolDisclosures?: { [toolId: string]: Disclosure }, // what players see per Tool; see requirement 20

  // RETIRED result-group selection. `resultSelection.provider` is no longer a live
  // routing basis for any mode: alchemy now routes on the system-level
  // `CraftingSystem.alchemy.checkMode`, and the routed crafting modes
  // derive their basis from the system mode. The 1.14.0 migration strips this from
  // every alchemy recipe; it survives only as an un-migrated read fallback.
  resultSelection?: {
    provider: "ingredientSet" | "check",
  },

  // Optional minimum success tier for a fixed-type routed check: the id of a fixed
  // success outcome tier. When set, a craft whose FINAL (post-step) tier ranks below
  // it (fixed tiers rank by `start`) fails outright. Null/unset = no override (outcome
  // = that same final tier). Meaningful only for routedByCheck with a fixed-type
  // check; ignored otherwise. Semantics in resolution-modes/spec.md.
  minSuccessOutcomeId?: string | null,

  // The recipe author's PICK of crafting-check modifiers. Absent
  // (null) = picked nothing; inherit the system's `defaultModifierIds`. Present = names
  // the eligible id subset reduced to the contribution appended to the check roll (unknown ids
  // dropped at resolution against the live catalogue, and the survivors truncated to
  // `craftingCheck.maxModifierPicks`, and each clamped to its own entry's `min`/`max`).
  // It is honoured ONLY under the system's `bySubject` combination rule — rendered "By
  // recipe" on this activity; under `addAll`, `highest` and `playerPicks` a stored pick
  // sits here and is not consulted at all.
  // ITS SIBLINGS ARE `Component.salvage.checkModifierIds` AND `GatheringTask.checkModifierIds`:
  // the same authoredness rule, on the other two activities' subjects.
  // IT CARRIES NO RULE. A recipe chooses WHICH modifiers apply, never HOW they combine,
  // so the combination rule is the system's alone. Older data may carry a `policy` key
  // from the era when a recipe could override it; `Recipe._normalizeCraftingModifier`
  // DROPS it on the way in, so it cannot round-trip back out through `toJSON`, and
  // `resolveModifierPolicy` never reads it wherever it survives unnormalized on disk.
  // `modifierIds` is keyed on `Array.isArray` AT THE POINT OF ENTRY, not on the
  // filtered array's length: an authored `[]` is preserved as an authored EMPTY set
  // (0 eligible modifiers, so nothing is appended), distinct from an absent `modifierIds`,
  // which inherits. The normalizer drops a malformed value, and an object carrying no
  // authored `modifierIds` array, to null (nothing picked). Semantics in
  // resolution-modes/spec.md §Check Source.
  craftingModifier?: { modifierIds?: string[] } | null,

  // Per-recipe access grants for the `restricted` visibility mode.
  // Which specific player-characters and players may see/read this recipe. Each is a
  // deduped list of non-empty id strings. Read-forward: when both lists are empty, the
  // player grants are seeded once from the legacy visibility.allowedUserIds.
  access: {
    characterIds: string[], // Actor ids of granted player-characters (visible to a viewer who controls the actor)
    playerIds: string[],    // User ids of granted players (visible to that user directly)
  },

  // LEGACY player-list visibility. Superseded by `access` above (read-forward source
  // for its player grants). Retained on read as the un-migrated restricted-mode fallback.
  visibility?: {
    restricted: boolean,
    allowedUserIds?: string[],  // Required when restricted is true. Empty array = hidden from all non-GM users.
  },

  // LEGACY scalar recipe→book reverse ref. Membership was inverted to the many-to-many
  // RecipeItemDefinition.recipeIds[]; the 1.13.0 migration removes
  // this field. It survives only as an un-migrated read fallback. (recipe.linkedRecipeItemUuid
  // — not shown here — is a separate legacy alias the same migration strips only when it
  // resolved a book, preserving a standalone alchemy formula-item link.)
  recipeItemId?: string,

  locked: boolean,

  metadata: {
    created: number,
    modified: number,
    author: string,
    version: string,
  },

  // Durable settings-payload provenance stamped by import (NOT a Foundry flag).
  // Identifies the source pack (the payload's system.id when present, else the created
  // system id) so a later reinstall can prune recipes the pack dropped without touching
  // GM-authored recipes. Normalized to object-or-null by the Recipe constructor (a
  // malformed value normalizes to null), null for hand-authored recipes, re-stamped on
  // every import, and retained across GM edits. OMITTED from toJSON() when null
  // (requirement 18) — the never-prune guard is the RECONSTRUCTED null, which absence
  // rebuilds, not the presence of the key on the wire.
  importSource: { systemId: string, importedAt: number } | null,

  // Iterative configuration (requirement 19). Absent unless authored.
  iterative?: {
    counters: [{ counterId, start: number, startFormula?: string, min?, max?, target?, visible: boolean }],
    step?: StepIterative, // a recipe with no explicit steps only
    prerequisiteIds?: string[], // world Character Prerequisite ids gating the start of step 1
  },
}

StepIterative = {
  actions: { mode: "all" | "only", actionIds: string[] },
  hiddenCounterIds: string[],
  lockedCounterIds: string[],
  success: CounterRule[], // AND
  failure: CounterRule[], // OR
  // The Post-goal Rest, emitted only when its units sum above zero.
  rest?: { time: { years, months, days, hours, minutes }, label: string, description: string },
  // The circumstances this step allows, emitted only when authored; absent reads as mode "all".
  circumstances?: { mode: "all" | "only", circumstanceIds: string[] },
}
```

### Requirements

1. A _craftable_ Recipe must include at least one ingredient set and at least one result group, either at recipe level (single-step mode) or within steps (multistep mode).
   In multistep mode only the TERMINAL step's non-`failure` result groups must be non-empty; an earlier step's result groups may be empty.
   This is a _completeness_ requirement: it gates crafting and craftable-visibility, not persistence.
   `Recipe.validate()` enforces completeness and is the craftability contract; the crafting engine gates on it, so an incomplete recipe is never craftable.
   `Recipe.validateStructure()` omits completeness (it waives the missing-ingredient-set / missing-result-group / missing-result errors) and is the persistence contract.
2. An authoring _incomplete shell_ — a recipe with valid identity (a name; default name "Unnamed Recipe" and default image apply when omitted) that is structurally consistent but missing its ingredient sets and/or result groups — MAY be persisted via the GM authoring path (create-then-edit and identity-only saves).
   Persistence gates only on structural validity (`validateStructure()`), never on completeness; structural-integrity errors (duplicate result-group/result IDs, invalid results, invalid step time/currency values, variable result-mapping and outcome-routing integrity) still block persistence.
   A result id MUST be unique within one recipe (single-step) or within one step (multi-step), across all of that scope's result groups.
   Uniqueness is not required across steps, and a choice group's ids, its alternatives' and its All-of Alternatives' rows together, need be distinct only among themselves.
   The recipe Validation tab surfaces this as the always-present check `noDuplicateResults`, under the same code the save path raises (`resultDuplicate`).
   Reserved/duplicate `ResultGroup.name` is a reference-integrity rule enforced at the service level for the routed modes and alchemy `tiered` check mode (see the next paragraph), NOT a structural/persistence blocker: `validateStructure()` waives the name checks, so an authoring incomplete shell — or a recipe carrying a stray leftover `resultSelection` — is never blocked on a name error.
   The retirement of the per-recipe `resultSelection.provider` means `Recipe._validateRoutedResultSelection` no longer governs alchemy name-uniqueness.
   `routedByCheck` `ResultGroup.name` integrity is enforced at the service level (`ResolutionModeService._validateRoutedGroupNames`, a per-mode reference-integrity check that always applies), independent of this persistence gate.
   Incompleteness is _derived_ from the recipe's structure (no stored flag): an implicit recipe is incomplete when it has no ingredient sets or no result groups; an explicit multi-step recipe is incomplete when any step is missing an ingredient set or result group.
   An EMPTY result group is not a missing one: a non-terminal step carrying an empty result group is complete, not a shell.
3. Resolution-mode constraints are defined in `resolution-modes/spec.md`.
4. `resultSelection.provider` is RETIRED for alchemy: alchemy routes on the SYSTEM-level `CraftingSystem.alchemy.checkMode` (`none` | `simple` | `tiered`), not a per-recipe provider.
   The 1.14.0 migration strips `resultSelection` from every alchemy recipe.
   No live mode reads `resultSelection`: `routedByIngredients` routes by `IngredientSet.resultGroupId` and `routedByCheck` routes by `ResultGroup.name`/`checkOutcomeIds` against the system routed check, and alchemy routes per its `checkMode`.
5. Result-group selection with a reserved `role: 'failure'` group applies to plain `simple` resolution mode (success group on a passed check, reserved failure group on a fail when authored) as well as alchemy.
   Alchemy result-group selection is per `CraftingSystem.alchemy.checkMode`:
   - `none`: one ingredient set + one result group; a matched brew always produces that group (no check).
   - `simple`: the success result group on a passed `craftingCheck.simple`, and the reserved `role: 'failure'` result group on a fail (produced only when non-empty).
   - `tiered`: identical to `routedByCheck` — each success outcome tier routes to its assigned `ResultGroup` via `checkOutcomeIds`; a failed routed check fizzles.
6. `ResultGroup.name` values must be unique per recipe under trim-normalized, case-insensitive comparison.
7. `ResultGroup.name` values may not be reserved routing keywords under trim-normalized, case-insensitive comparison:
   - failure keywords: `fail`, `failed`, `failure`, `f`, `miss`, `missed`, `m`, `nothing`, `none`, `whiff`, `whiffed`, `hazard`, `danger`, `complication`, `trap`, `oops`
8. If `transferEffects` is true and essences are enabled, transfer behaviour follows `recipes-and-steps/spec.md`.
9. `access` is the canonical per-recipe grant for `restricted` visibility mode: `access.characterIds` grants named player-characters and `access.playerIds` grants named players.
   Each normalizes to a deduped list of non-empty id strings (non-string entries are dropped).
   When both lists are empty, the player grants are read-forward once from the legacy `visibility.allowedUserIds`, so a pre-`access` recipe keeps showing to the same players after the runtime switches to reading `access`.
   An `access` grant with both lists empty means no non-GM user may see the recipe (the GM always can).
   9a.
   The legacy `visibility` block is retained on read as the `access` read-forward source and the un-migrated fallback: if `visibility.restricted` is true, `visibility.allowedUserIds` must be present as an array; an empty array is valid and means no non-GM user may see the recipe.
10. If `visibilityMode` is `item` or `knowledge`, the recipe should be a member of at least one recipe item definition (`RecipeItemDefinition.recipeIds`, the canonical membership) for player craftability.
    The legacy scalar `recipeItemId` requirements below still hold for un-migrated systems that resolve membership through the reverse-ref fallback.
11. If a legacy `recipeItemId` is configured and the referenced `RecipeItemDefinition` does not exist, validation must warn.
12. If a legacy `recipeItemId` is configured and the referenced `RecipeItemDefinition.originItemUuid` is stale or no longer resolves, validation must warn.
13. `minSuccessOutcomeId` is an optional reference to a fixed-type routed check's success outcome tier id (semantics in `resolution-modes/spec.md`); it defaults to `null`.
    It is meaningful only when `CraftingSystem.resolutionMode === "routedByCheck"` and the routed check `type` is `fixed`, and is ignored for relative-type checks and non-routed modes.
    An absent or `undefined` value round-trips to `null` through `Recipe.fromJSON` with no migration.
    13a. `craftingModifier` is the recipe author's optional PICK of crafting-check modifiers: `{ modifierIds? } | null`, defaulting to `null` (picked nothing; inherit the system's `defaultModifierIds`).
    It authors ONE axis — WHICH modifiers apply — and never the combination rule; the rule is the system's `craftingCheck.defaultModifierPolicy` alone, and the pick is honoured only under that field's `bySubject` value (rendered "By recipe" on this activity).
    **The same `Array.isArray`-at-entry authoredness rule now governs `Component.salvage.checkModifierIds` and `GatheringTask.checkModifierIds`**, which are the salvage and gathering subjects of the same rule; all three share one attach so the four normalizers that emit them cannot drift.
    The normalizer keeps a de-duplicated non-empty string `modifierIds` list; a malformed value, or an object carrying no AUTHORED `modifierIds` array, round-trips to `null`.
    A legacy `policy` key — persisted when a recipe could still override the rule — is DROPPED by the normalizer, so it never round-trips out through `toJSON()`, and an object carrying only a `policy` normalizes to `null` because it holds no pick.
    That drop is a normalizer-level erasure, not a migration: the `1.20.0` migration deliberately leaves the raw key on disk (see `destructive-changes-and-migrations/spec.md`), and it is inert either way because `resolveModifierPolicy` reads only the system field.
    `modifierIds` authoredness is keyed on `Array.isArray(input.modifierIds)` AT THE POINT OF ENTRY, before de-duplication/filtering — so an authored `[]`, or an authored array whose only entries are malformed (e.g. `[123, '']`), still round-trips as `{ modifierIds: [] }` (an authored EMPTY set: 0 eligible modifiers, so nothing is appended to the roll), never collapsing to `null` (inherit).
    Keying on the filtered length instead would flip malformed import data from _inherit_ to _no modifiers_, which is the unsafe direction.
    Whether the pick is actually honoured — rather than merely stored — is decided at the resolver, not by this normalizer: under any rule other than `bySubject` it is ignored outright, and under `bySubject` it is truncated to `craftingCheck.maxModifierPicks`.
    See resolution-modes/spec.md §Check Source.
    An unrecognized `defaultModifierPolicy` falls back to `addAll` at the activity-check level (`CraftingSystemManager._normalizeCheckModifierSelection`), which is the only level a rule exists at.
    Neither selecting rule needs new per-recipe fields: `playerPicks` changes only when the eligible set is chosen, and `bySubject` reuses this same `modifierIds` list.
    Library membership of the ids is NOT enforced here — the resolver drops unknown ids against the live WORLD modifier library.
14. `importSource` is durable settings-payload provenance stamped by the compendium importer (NOT a Foundry flag): `{ systemId, importedAt } | null`, identifying the source pack.
    The `Recipe` constructor normalizes it to object-or-`null` — a non-object, or an object missing a non-empty string `systemId`, normalizes to `null` — and `toJSON()` emits it.
    A recipe created through the GM authoring path is never stamped, so it round-trips as `null`; this structural absence is the never-prune guard (import never auto-removes an unprovenanced recipe).
    It survives export/import (the importer re-stamps it) and is retained across GM edits (an edit that omits `importSource` inherits the stored value through the `{ ...recipe.toJSON(), ...updates }` merge in `updateRecipe`).
15. Legacy `toolBonusModes` input is ignored immediately and omitted from canonical Recipe writes.
    Recipe and Step data persist Tool references only; prerequisite, bonus, breakage, and on-break behavior belong to the referenced Tool or its Crafting System.
16. A Recipe's displayed image is its own `img` and nothing else.
    A recipe item definition's artwork — a book or scroll — is never substituted at any surface, regardless of membership.
    Book membership is many-to-many (`RecipeItemDefinition.recipeIds[]`), so "the containing book" is not well defined and a borrowed icon would track definition resolution order rather than anything the GM authored.
    An unset image — empty, whitespace, or Foundry's generic `icons/svg/item-bag.svg` sentinel — resolves to `DEFAULT_RECIPE_IMAGE` (mirrored in the UI as `DEFAULT_CRAFTING_IMAGE`, pinned equal by `tests/crafting-image-defaults.test.js`), never to a book-shaped fallback.
    Every image-resolving caller must pass through one of two deliberately mirrored chokepoints — `resolveRecipeImage` (`src/ui/svelte/util/craftingImageDefaults.js`) for the GM manager and `InventoryListingBuilder._resolveRecipeImg` for the player surfaces — rather than re-deriving the rule at the call site.
    The legacy scalars `recipe.recipeItemId` and `recipe.linkedRecipeItemUuid` are never inputs to image resolution; their remaining non-image consumers are unaffected.
    Shipped code meets that chokepoint rule at every user-visible surface: the borrow was retired from the four resolvers that then lived under `src/systems` — `InventoryListingBuilder`'s used-by index (which no longer has a second resolver at all), the inline block in `CraftingListingBuilder`, `CraftingEngine._resolveRecipePromptImg`, and `RunJournalBuilder._resolveCraftingRunImg` — and the injected `getRecipeItemImg` port that existed solely to feed one of them was removed.
    `RecipeManager.resolveRecipeIcon` and `resolveRecipeIconAsync` still re-derive it under `src/systems`, ordering it the other way — an authored non-default `img` wins outright and the borrow outranks only the default — but both are caller-less, so no surface resolves through them.
    The one place inside `src/ui` that re-derives the rule instead of routing through one of the two chokepoints is `createRecipeGraphIndex` (`src/ui/svelte/util/recipeGraphBuilder.js`), which takes `recipe.img || DEFAULT_RECIPE_IMAGE` at the call site: it borrows nothing, but it does not treat the `icons/svg/item-bag.svg` sentinel (or a whitespace-only `img`) as "no image".
    That expression lives in the retained index every graph query reads, not in `buildRecipeGraph`; the resolution itself is unchanged.
    It carries no user impact today, because the Graph surface is an unimplemented placeholder gated behind `fabricate.experimentalFeatures`.
17. A UI draft seeded from the recipe-browser projection carries DERIVED, non-model fields — `recipeItemId`, `recipeItemIds`, `recipeItemName` and `recipeItemSourceUuid` — for display only.
    A save must OMIT them from the update payload rather than writing them, and must never write them as `null`: `RecipeManager.updateRecipe` merges over the persisted record, so omission preserves the persisted value while an explicit `null` would destroy the scalar maintained for the standalone alchemy formula-item cohort.
    The strip belongs to the store that derives them, so the projection's producer owns its own write boundary and the draft keeps carrying them for the editor's Books & Scrolls display.
    Only `recipeItemId` reaches disk today, because `Recipe.fromJSON` reconstructs from named fields and drops the other three; that is a property of the model's current field list rather than a guarantee, so the whole derived set is stripped and named in one place.
    `recipe.recipeItemId` is authored ONLY by migration and by `CraftingSystemManager._migrateLegacyRecipeItems`, never by the editor.
    A recipe that is a book member through `RecipeItemDefinition.recipeIds[]` and carries no `linkedRecipeItemUuid` has its leaked scalar cleared by that same un-gated pass, which is idempotent because a cleared recipe is not a re-stamp candidate.
    The repair is deliberately unreachable while the system's `membershipResolvesByRecipeIds` marker is unset, because no recipe is then a member by `recipeIds` and the scalar is still the membership source for `getRecipeItemDefinitionsContaining` and `_getRecipeObjectsReferencingRecipeItemDefinition`.
    That forward read, the reverse read, and the book-side `adminStore` derivation `_enrichRecipeItemLibrary` are each gated on that marker rather than on any per-read inference over the arrays, so a leaked scalar never resurrects phantom book membership — its only live consequence was the image borrow in requirement 16.
    The forward read has ONE implementation for every reader that asks it — the recipe browser's row projection included, which formerly carried a copy of the rule with no `linkedRecipeItemUuid` leg and could therefore name different books from the delete impact statement on an un-migrated world.
18. `Recipe.toJSON()` OMITS a field whose value is the one the constructor rebuilds from absence, and omits the flat top-level `results` alias unconditionally.
    A recipe is rewritten whole on every mutation, replicated to every client, and stringified twice more by `RecipeManager.reload()`'s change comparison, so an always-emitted default is paid once per recipe on every one of those.
    Absence and the written default already mean the same thing on read, which is what makes the omission a pure write-side reduction: it needs no migration, loses nothing on downgrade, and does not change what any stored recipe means.
    On a 10,000-recipe corpus the alias accounts for ~10% of the serialized bytes and the defaults for ~26%, together ~36% (23.75 MB to 15.23 MB).
    Three fields are deliberately NOT omitted, and the reasons are the rule rather than exceptions to it.
    `complex` is DERIVED from the authored shape when absent (`_deriveComplex`), not defaulted, so omitting a stored `false` can reconstruct as `true`.
    `metadata` is rebuilt from `Date.now()` and the current user's name when absent, which is not the value that was omitted.
    `enabled: true` is omittable by the model and NOT by its readers: `SignatureValidator.validateSystem` scopes the alchemy signature-collision scan with a truthy `recipe?.enabled` over payloads handed to it straight from `toJSON()` by `CraftingSystemManager._assertNoAlchemySignatureCollisions` and `collectAlchemySignatureBlockers`, so omitting the default would empty that scan and silently retire the save-block.
    `allowPlayerResultReorder: true` IS omitted, and the difference is instructive: absence has been a live on-disk state for it because no migration seeds it, so every reader already asks `!== false`.
    Whether a default may be omitted is therefore a property of the field's READERS, audited per field, and the omission set is a hand-maintained mirror of the constructor guarded mechanically by `tests/recipe-serialization-payload.test.js`.
    The rule reaches the NESTED rows as well as the top-level ones.
    A result group emits `checkOutcomeIds` only when it names at least one routed outcome tier, at recipe level and step level alike, through the one serializer both emitters share; `_normalizeResultGroups` rebuilds `[]` from absence and the only two arbiters that read it — `ResolutionModeService`'s routed-group filters — treat an omitted key and `[]` identically.
    The nested ingredient rows are recorded under § IngredientSet, § IngredientGroup and § Ingredient, whose omissions are far larger than the recipe's own: on the corpus this rule was measured against, everything removable is 36.89% of a simple serialized corpus and 58.79% of a rich one, and the whole `ingredientSets` subtree is 54.66% / 93.68% of it.

19. `Recipe.iterative`, when present, is `{ counters: CounterInstance[], step?: StepIterative, prerequisiteIds?, actionDifficulty?: Array<{ actionId, difficulty }> }`.
    - `prerequisiteIds` names world Character Prerequisites, never Required Knowledge recipe ids (`caps.learn.prerequisiteIds`), following CraftingSystem requirement 37's rules for an action's, and is emitted only when non-empty, so a recipe without it is byte-identical.
    - A Counter Instance is `{ counterId, start, startFormula?, min?, max?, target?, visible }`, unique by `counterId`, with `start` defaulting to `0` and `visible` to `true`.
    - A Counter Instance with a missing, malformed or repeated `counterId` is dropped (the first wins).
    - When present, `startFormula` replaces `start`, which is kept so switching back to a fixed start restores it.
      An empty `startFormula` normalizes to absent, and a present one that is neither a string nor a finite number, a persisted `null` included, normalizes to `null`, which is a blocking readiness issue.
    - A Counter Instance's `min` and `max` override the counter's only under `perRecipe`, and are kept but unread under `none` and `global`.
    - A present non-finite `start`, `min`, `max` or `target` normalizes to `null` and is a blocking readiness issue, and an absent optional number stays absent.
      A blank string is not a number.
    - `Recipe.iterative.step` configures a recipe with no explicit steps and is dropped on one with explicit steps.
    - A write that gives a recipe its first explicit step moves `Recipe.iterative.step` to that step's `Step.iterative` in the same write.
      A write that leaves it with no explicit step moves the first prior step's `Step.iterative` to `Recipe.iterative.step`, or removes `step` when that step had none, because the normalizer drops it.
    - `getExecutionSteps()` gives the implicit step that configuration, and plain-JSON readers use `iterativeStepsOf`.
    - `actionDifficulty` holds the recipe's Action Difficulty overrides, one per action in authored order, each `difficulty` judged as CraftingSystem requirement 37 judges an action's; an entry with a missing or malformed `actionId`, or a repeated one, is dropped (the first wins).
      An entry's empty `difficulty` is kept, because it forces the check's default for that action; an absent one reads as empty.
      A present non-array `actionDifficulty` is kept as authored and raises `iterativeInvalidEntry`, and an empty list emits no key.
      An override naming no library action raises `iterativeUnknownAction`, and one whose `tierId` names no difficulty tier raises `iterativeUnknownDifficultyTier`.
    - `iterativeStepsOf` answers one `{ stepIndex, iterative, resultGroups }` per execution step, the implicit step included, where `resultGroups` holds each group's `id`, `role` and `producedWhen`, and an implicit step's groups are the recipe-level groups.
    - `toJSON()` emits `iterative` and each step's `iterative` as deep clones, so `termsSnapshot.recipe` carries them.
    - An out-of-enum `actions.mode`, and a `producedWhen` line that does not parse, are kept as authored and raise `iterativeInvalidEntry`.
      A `producedWhen` line does not parse when it is not an object, its `end` is not `success` or `failure`, a present `rules` is not an array, or `rules` holds more than one rule or a rule that reads the session count, the previous action, a status or a circumstance: a line is an end and at most one counter comparison, and only counters decide which result set is produced.
      A step's `success` or `failure` list that holds a rule reading the session count or the previous action is kept as authored and raises `iterativeInvalidEntry`.
    - The record follows CraftingSystem requirement 37's rules for unknown keys, defaults, ids and `CounterRule`.

20. `toolDisclosures`, when present, is `{ [toolId]: Disclosure }` over the Tools the recipe names, none hideable (see `## Disclosure`).
    A key naming no Tool the recipe lists is dropped, and the field is omitted when empty, so a recipe written before it reads and serializes unchanged.
    It is rewritten with the Tool ids when a Tool is remapped.

### Validation Guidance

Shape validation (invalid):

- `visibility.restricted` is `true` but `allowedUserIds` is missing, `null`, or not an array.

Valid-but-hidden configuration:

- `visibility.restricted` is `true` and `allowedUserIds` is `[]`.
  The recipe is hidden from all non-GM users.
  GM can still view and manage the recipe.

## Recipe Item Identity

### Purpose

Define matching between a recipe's system-managed recipe item definition and owned inventory items.

### Canonical Link

- `RecipeItemDefinition.recipeIds[]` stores the canonical recipe↔book membership: each definition lists the recipe ids it contains, so a recipe may belong to several books.
- The legacy scalar `Recipe.recipeItemId` (removed by the `1.13.0` migration) stored a single reference to a `CraftingSystem.recipeItemDefinitions[].id` entry; it survives only as an un-migrated read fallback.
- `RecipeItemDefinition.originItemUuid` stores the canonical template reference to the recipe item.
- The template may point to a world item or a compendium item.

### Match Rule

A candidate owned item is matched through the shared, system-scoped four-tier matcher defined in the recipe-visibility spec (**Recipe Item Matching**): the durable identity tier first (tier 1) — the per-system `flags.fabricate.roles[systemId].recipeItemDefinitionId` leaf, then the legacy scalar `flags.fabricate.recipeItemDefinitionId` — then membership in the definition's union of source references (`registeredItemUuid` + `originItemUuid` + `aliasItemUuids`) by the candidate's own uuid (tier 2), compendium source (tier 3), or transitive `_stats.duplicateSource` (tier 4).
The durable identity tier is list-aware (a claim naming nothing in the candidate set falls through); among the source-reference tiers the first that yields a match wins, with no fall-through.
Foundry v12+ uses `_stats.compendiumSource`; Foundry v11 and earlier used `flags.core.sourceId`.
Runtime implementations call the shared source UUID resolver and the shared matcher; they must not re-implement it.

### Component Item Matching

A candidate owned item is resolved to the single component it IS through one shared, list-aware, system-scoped resolver, `resolveComponentForItem(item, components, systemId)`, evaluated against one crafting system's component set.
The resolver is expressed as tiers with fall-through, parallel to the recipe-item matcher `matchRecipeItemDefinition`.
Identity tier: when the item's `roles[systemId].componentId`, or failing that its legacy scalar `componentId`, names a component in the set, that component is the identity and it matches exclusively; every other component in the set fails closed.
Fall-through: when no claimed id names a component in the set, the resolver falls through to the union of raw source references (`uuid`, `_stats.compendiumSource` / `flags.core.sourceId`, and the transitive `_stats.duplicateSource`), exactly as before.
The raw-reference fall-through is load-bearing for multi-system worlds, stale flags, and worlds from before the stamp.
The invariant is that within a single system's component set at most one component bears a given id; component ids are NOT globally unique, because independently-authored systems can coincidentally share an id and every world that copy-imported BEFORE copy-import regenerated component ids retains its origin's ids (copy-import itself no longer preserves origin ids — see the residual note below).
The resolver is the single component matcher used across crafting ingredient and collection matching, recipe tool matching, essence resolution, the inventory used-by listing, owned-item repair, gathering award-stacking, alchemy signature matching, and canvas Item→Tool drop resolution.
This closes the transitive-`_stats.duplicateSource` false positive on the source-reference path while preserving a system's recognition of its own component in multi-system worlds.
Residual, CLOSED: copy-mode import now regenerates every component id and atomically remaps every within-payload component reference (recipe ingredient and result refs including the `systemItemId` alias, the recursive `alternatives[]` refs, and the flat `ingredients`/`results` aliases; the retained `tool.componentId` alias in both the system and gathering-library tool slices; component-discriminated `onBreak.replacementTarget`; `essence.sourceComponentId`; salvage result refs; gathering drop-row `componentId`; and legacy `catalysts[]`), so two systems copy-imported from the same origin no longer share a component id.
Giving Tools their own identity removed the blocker — a Tool no longer borrows `componentId` for cross-system matching — and regeneration is on in `prepareForImport('copy')`.
The per-system `roles` map and the resolver's `systemId` scoping remain load-bearing, because component ids stay per-system-unique only: independently-authored systems, and worlds that copy-imported BEFORE that change, can still share ids.

### Registration Source Identity

At registration (both recipe items and components), a definition's `originItemUuid` is a best-effort source POINTER; the durable flag is the identity-OF-RECORD.
Every kind's durable identity-of-record is a per-system leaf under `flags.fabricate.roles[systemId]`: a component's is `componentId`, a first-class tool's is `toolId`, and a recipe item's is `recipeItemDefinitionId`.
`flags.fabricate.roles` is the unified, final per-system role map and the single home for all three durable identities; the map holds `componentId`, `toolId` (stamped by `addToolFromUuid` and the `autoStampToolSources` one-shot restamp), and `recipeItemDefinitionId` (stamped by `addRecipeItemFromUuid` and the repurposed `autoStampRecipeItemSources` restamp), each an additive sibling key.
A legacy scalar `flags.fabricate.componentId` (components) or `flags.fabricate.recipeItemDefinitionId` (recipe items) is still honored at match time as a claimed id — a transitional read-only fallback tier — until the one-shot restamp backfills the map; tools never had a legacy scalar.
Registration stamps only the owning system's `roles[system.id]` leaf for the kind, and clears only that per-system leaf on re-point or repair, never the whole `roles` flag nor the whole `roles[systemId]` object (which would destroy the sibling leaves).
A CRAFTED OUTPUT item carries the durable component identity of its result component: crafting stamps `flags.fabricate.roles[craftingSystemId].componentId` on the output item at creation, so a freshly crafted product resolves to its OWN component through the identity tier and never through the transitive `_stats.duplicateSource` it inherits from a source item duplicated off a sibling component (a result with no managed component, or a system id that is not a durable-flag-key segment, is left unstamped and degrades to raw-reference resolution).
A GATHERED AWARD item carries the durable component identity of its awarded component: the gathering award creation path stamps `flags.fabricate.roles[systemId].componentId` (the awarding system's id) on the created item at creation, so a gathered part resolves to its OWN component through the identity tier; an award with no managed component (a bare `itemUuid` source), or a system id that is not a durable-flag-key segment, is left unstamped and degrades to raw-reference resolution.
A TOOL-REPLACEMENT grant item created from a Component-discriminated `onBreak.replacementTarget` carries that replacement Component's durable identity: the creation path stamps `flags.fabricate.roles[systemId].componentId`, and additionally stamps `flags.fabricate.roles[systemId].toolId` when exactly one first-class Tool links that Component, so a replacement that is itself a working Tool stays durably matchable and breakable.
A direct-Item replacement preserves the resolved Item source identity and never receives fabricated Component identity.
These creation-time stamps write the same `roles[systemId]` leaves the one-shot component restamp and the **Repair item data** action write, with the same values, so they are idempotent-compatible; they add no migration and fix only items created after the one-shot back-fill has run.

- A source's identity references are its own uuid plus its `_stats.compendiumSource`, **only when the source is neither a clone nor a derivative of that compendium source**.
  A CLONE (a world source Item carrying `_stats.duplicateSource` at registration — a sidebar-Duplicate) keys purely on its own uuid: its inherited `compendiumSource` is excluded from both the canonical uuid and the find-existing references.
  So a registered duplicate becomes a NEW definition or component instead of overwriting the original.
  A DERIVATIVE is a non-clone source whose compendium source resolves to a document none of whose names it shares, compared trimmed, whitespace-collapsed and case-insensitive.
  The source is compared by its stored name alone; the compendium document by its stored name and, when a translation module records one on it, its original name.
  The source's own recorded original name is not read, because an Item built from a translated entry inherits that entry's record.
  When the compendium source does not resolve, or a name is empty, the source is not a derivative.
  A derivative keys purely on its own uuid, as a clone does: its compendium source is excluded from the canonical uuid, from the find-existing references and from the aliases the registration adds.
  The test errs toward a separate definition: a renamed copy of a compendium entry is a derivative, so it does not claim the entry, and an owned Item dropped straight from the pack does not resolve to it by source reference.
- Find-existing prefers the definition that claims the source's own uuid over one that claims only its compendium source.
  A pack Item's own uuid is read in both spellings, with and without the document-type segment.
  Re-registering a source whose own uuid a definition already claims neither adds nor releases a compendium-source claim on that definition: an existing claim is kept, in `aliasItemUuids` where the source is now a derivative, and an absent one is not added whatever the name now says.
  For every kind, find-existing does not match through a compendium source that does not resolve: the registration records it only as an alias, and the source matches only a definition claiming its own uuid.
  So Items sharing such an entry register separately, and importing one again finds its definition by its own uuid.
  A component records that alias only when no other component of its system, and no World Component other than the one it adopts, claims it, compared without a pack uuid's document-type segment.
  A source does not resolve when its pack is missing (its module or system disabled or uninstalled, or held back by a core compatibility gate), its entry was deleted, or the server lookup failed; the split it makes is permanent, the first import still reports its fallback, and the recovery is to delete the split definition, restore the entry and import again.
- For a recipe item and a tool, find-existing honours a source's durable `roles[systemId]` leaf, except that for a clone, or, when the named definition does not carry its stored name, for a derivative or a source whose compendium source does not resolve, a leaf naming a definition that does not claim the source's own uuid is an inherited marker: it is ignored, and for a world source the registration overwrites it.
  A component's find-existing reads no durable leaf: it keys on the source references alone, and registration overwrites whatever leaf a world source carries.
  A pack source is never stamped at registration, so it keeps the inherited leaf until Repair Item Data reaches it in an unlocked pack.
- Neither the derivative gate nor the unresolvable-source rule un-merges.
  A component that absorbed derivatives, or Items sharing an unresolvable entry, keeps their uuids in `aliasItemUuids`, and the recovery is to delete it and import the Items again.
- The clone gate is a registration, source-replacement and source-repair rule; the derivative gate is a registration and source-replacement rule; the unresolvable-source rule is a registration rule; none reaches the runtime matcher.
  Source repair applies the clone gate and own-uuid precedence only, so an unregistered derivative whose compendium source a definition still claims is stamped with that definition's id.
  An actor-owned drag copy may carry `_stats.duplicateSource`, depending on the core build, and its `compendiumSource` is legitimate provenance there either way (tier 3).
  An owned copy with no leaf, whose only source reference is an unresolvable compendium source, resolves to the first definition claiming it.
- Registration stamps the durable flag (overwriting any marker inherited from a duplicated original), strips a clone's stale `_stats.duplicateSource`, and clears a clone's stale `_stats.compendiumSource`.
  A derivative's `_stats.compendiumSource` is left on the Item.
- Existing stored `originItemUuid` values are never recomputed.
  A recipe item records the same union of source references a component does (`registeredItemUuid` = the registered live document, `originItemUuid` = the canonical compendium/source uuid, `aliasItemUuids` = broken-source fallbacks), so a compendium-imported book resolves owned copies dragged from EITHER the compendium item or the imported world item, while the registered copy keeps the entry's name.

Flow-1 double-import (the same pack item imported into the world twice and both registered) still dedups to ONE definition: both copies carry the compendium entry's name, so the second registration is neither a clone nor a derivative, its `compendiumSource` still matches, and find-existing dedups.
It is distinguished from a clone by the absence of `_stats.duplicateSource` and from a derivative by that name.
It holds only while the entry resolves; a copy imported while it does not registers separately, stays split once it resolves, and rejoins only by deleting its definition and importing it again.

### Repair and Auto-Stamp

- A primary-GM-gated (`game.users.activeGM?.id === game.user?.id`), idempotent, one-shot `ready`-body pass — keyed by the `RECIPE_ITEM_FLAG_STAMP_VERSION` world setting (target `2`) — backfills the per-system `roles[system.id].recipeItemDefinitionId` leaf on every registered definition's writable source Item, per owning system (a source registered in two systems lands both leaves), for world items and unlocked-pack items (locked packs skipped), and strips a clone's stale `_stats`.
  The target was bumped `1 → 2`: a world already stamped at v1, which wrote the retired scalar, re-runs once to backfill the map; the legacy scalar is left in place as the transitional fallback tier.
  A separate one-shot, primary-GM-gated, `ready`-body restamp — keyed by the `COMPONENT_FLAG_STAMP_VERSION` world setting — backfills `roles[system.id].componentId` for every registered component's writable source Item; it mirrors the recipe-item auto-stamp and is likewise NOT a `MigrationRunner` entry.
  This removes the confirmed regression whereby a real registered book and an unregistered duplicate of it are byte-for-byte identical on the matcher's inputs (tier-4 only).
  It is NOT a `MigrationRunner` entry: that runner reads and writes only settings-data payloads and has no Item handle, so it cannot write Item flags.
- A GM **Repair item data** maintenance action reconciles both kinds across world items, writable packs, and actor-owned items.
  A world/pack SOURCE item resolves first to the definition claiming its own uuid, and only otherwise through its clone-gated compendium source (a clone is matched by its own uuid only, never its inherited `compendiumSource`, fixing the self-corruption whereby a clone would be stamped with the original's id).
  Actor-owned copies use the ordinary runtime matchers — the four-tier recipe-item matcher, or the list-aware, system-scoped component resolver (no clone-gate).
  Components, tools, AND recipe items are reconciled PER SYSTEM: the repair resolves each item against one system's definition set with that system's id, and writes or clears ONLY that system's `roles[systemId]` leaf for the kind (`componentId` / `toolId` / `recipeItemDefinitionId`), so a non-owning system's null-owner pass finds its own leaf unset and no-ops — it can never clear another system's identity regardless of `getSystems()` order.
  For recipe items, an unflagged owned copy matched only via tier 4 may be re-pointed by an exact (case/whitespace-normalized) name match, unique WITHIN the system being reconciled, to a different definition — the duplicated-scroll-mislabelled-as-book case — recorded in a reversible audit log; a name matching two or more definitions within that system is skipped as ambiguous.
  Because recipe-item repair is now per-system, name uniqueness is scoped to the system, so a source registered in two systems is reconciled independently in each.
  A flagged owned copy is authoritative and left untouched, and repair never triggers a learn.
- A cross-system shared source (two systems each owning a definition with the same `originItemUuid`) keeps a durable per-system claim in EACH system: registration, repair, and the restamp each write only that system's `roles[systemId].recipeItemDefinitionId` leaf, so both systems' owned copies resolve to the correct definition and neither clobbers the other.
  This is the same per-system model as components and tools; the earlier recipe-item "last writer wins" single-scalar limitation is retired.
  The legacy scalar `flags.fabricate.recipeItemDefinitionId` remains a transitional read-only fallback tier for pre-upgrade owned copies until they are re-dragged or repaired.

### Match Context Contract

Defines the information necessary to make a determination about whether an owned inventory item matches, and therefore represents, a recipe in an actor's inventory.
This structure need not explicitly appear in implementation.

```js
RecipeItemMatchContext = {
  recipeItemId: string,
  recipeItemSourceUuid: string,
  candidateItemUuid: string,
  candidateSourceId: string | null,
  isMatch: boolean,
};
```

### Definition Index Invalidation

Identity resolution reads retained `Map` indexes derived from one crafting system's definition arrays, so those indexes carry a staleness rule every in-place mutator must honour.
An index derived from array `A` stays valid while `A` is the same object, has the same `length`, and carries the same revision.
Any in-place mutation of `A` — replacing or reordering an element, or rewriting an INDEXED FIELD of an element (`id`, `name`, `registeredItemUuid`, `originItemUuid`, `aliasItemUuids`, `recipeIds`) — MUST advance that array's revision.
The element-field half is the load-bearing one: rewriting a field of an element in place changes neither the array's identity nor its length, so nothing but the revision can detect it.
A path that rebuilds a definition array produces a new object and therefore a fresh index for free; a reload may reuse a retained array only because reuse requires whole-record equality, which makes every indexed field byte-equivalent.
An index is keyed on the candidate ARRAY itself and never on a crafting system id, because definition ids are unique within one system only.
Index lookups reproduce `Array.prototype.find`'s array-order precedence exactly, including the minimum-position rule that resolves a source reference to the earliest candidate matching ANY of the item's references.

## Step

### Purpose

Represent one step in a multistep recipe.

### Properties

```js
Step = {
  id: string,
  name: string,
  description?: string,

  ingredientSets: IngredientSet[],
  resultGroups: ResultGroup[],
  toolIds: string[], // references library Tools that apply to all ingredient sets in this step
  toolAlternatives?: ToolAlternatives[], // any-one-of Tool groups beside `toolIds`

  timeRequirement?: {
    minutes?: number,
    hours?: number,
    days?: number,
    months?: number,
    years?: number,
  },

  iterative?: StepIterative, // Recipe § Properties; absent unless authored
}
```

### Requirements

1. `timeRequirement` is a duration declaration, not an absolute timestamp.
2. If present, at least one of `minutes`, `hours`, `days`, `months`, `years` must be a positive number.
3. Runtime execution normalises duration fields to a world-time target timestamp for gate evaluation.
4. `Step.iterative`, when present, is `{ actions: { mode: 'all' | 'only', actionIds }, hiddenCounterIds, lockedCounterIds, success, failure, rest? }` with every key emitted at its default except `rest`, emitted only when its units sum above zero.
   `rest?: { time: { years, months, days, hours, minutes }, label, description }` is the step's Post-goal Rest; units are non-negative integers, and `label` and `description` trimmed strings.
   A `rest` is coerced rather than kept as authored, because a malformed one can only lose a wait: a unit whose `Number()` is not a positive finite number reads `0`, a fractional one is truncated, and a non-object `rest`, or one whose units sum to zero, emits no key.
   `{ mode: 'only', actionIds: [] }` allows no action.
   A present `actions` that is not an object, and a present `actionIds`, `hiddenCounterIds` or `lockedCounterIds` that is not an array of ids, is kept as authored, never narrowed to a looser list, and blocks its recipe with `iterativeInvalidEntry`.
   `circumstances?: { mode: 'all' | 'only', circumstanceIds }` is emitted only when authored, so an untouched step stays byte-identical, and an absent one reads `{ mode: 'all' }`; `only` with `[]` allows none, except that step 1 always allows the start circumstance.
   Its `mode` and `circumstanceIds` are read as `actions`' are, and a present non-object one is kept as authored and blocks with `iterativeInvalidEntry`.

## IngredientSet

### Purpose

Represent one ingredient bundle with optional per-set Tool prerequisites.

### Properties

```js
IngredientSet = {
  id: string,
  name: string,
  ingredientGroups: IngredientGroup[],
  // LEGACY read-only compatibility field (superseded by essence ingredient options).
  // The 1.17.0 migration rewrites each positive entry into a single-option essence
  // group; constructors keep reading it for one release, nothing new writes it.
  essences: { [essenceId: string]: number },
  toolIds: string[], // active only for a named set in routedByIngredients
  toolAlternatives?: ToolAlternatives[], // any-one-of Tool groups beside `toolIds`, active under the same condition

  // routedByIngredients: routes the satisfied ingredient set to this result group
  resultGroupId?: string,
}
```

### Requirements

1. `ingredientGroups` must contain at least one `IngredientGroup` (essence options included), unless the legacy `essences` map contains one or more positive requirements (back-compat read for one release).
2. Ingredient-set evaluation is always OR-across-sets at recipe/step level.
3. AND-across-ingredient-sets is not supported.
4. `toolIds` normalizes to `[]` when absent; each id coerces to a trimmed string and empties are dropped.
   Ingredient-set Tool ids are active only when the owning Crafting System uses `routedByIngredients` and the set's trim-normalized name is non-empty.
   Outside that boundary the ids remain serialized for lossless round-tripping but are ignored by craftability, execution, inventory `requiredFor` projections, Recipe complexity, and admin Tool counts.
   For an active set, the applicable Tool set is the distinct union of recipe-level, active-step, and ingredient-set-level `toolIds`, resolved against the per-system Tools library; ids that miss the library are logged and dropped.
   `ToolAlternatives` is `{ id: string, toolIds: string[], allOf?: { id: string, toolIds: string[] }[] }`: an any-one-of requirement, satisfied when the actor holds ANY one of its alternatives, beside the single `toolIds`, each of which is required.
   Each of the group's own `toolIds` is one alternative, and each `allOf` entry is an **All-of Tool Alternative**, satisfied only when the actor holds EVERY one of its Tools, as in "a Forge, or a Field Anvil and a Hand Bellows together".
   `toolAlternatives` normalizes to `[]` when absent, each group's `toolIds` as `toolIds` does, a group left with no Tool id and no `allOf` entry dropped, and a missing or repeated group `id` replaced by the first free `tool-group-<n>`; it is omitted from `toJSON()` while empty, and `toolIds` is unchanged by it, so a recipe authored before groups read the same.
   `allOf` normalizes within its group: each entry's `toolIds` as `toolIds` does; an entry left with one Tool is that Tool, appended to the group's `toolIds` unless already there; an entry with none is dropped; an entry naming the same Tools as an earlier one, in any order, is dropped; a missing or repeated entry `id` becomes the first free `tool-all-of-<n>`, unique within its group only.
   `allOf` is omitted while empty, so a group without one stays byte-identical and no migration is needed; a group may hold `allOf` with an empty `toolIds`, which is then written as `[]`.
   An entry naming a Tool that is also one of the group's own alternatives is kept as authored, though that Tool alone already serves.
   The alternatives' order is the group's own `toolIds` first, then its `allOf` entries, each in stored order.
   A group's Tools resolve against the library like single ones; an All-of Tool Alternative with any Tool the library lacks is dropped whole, never narrowed to the Tools left, and it is named for its Tools joined by the locale's "and" list inside the group's "or" list.
   A group with one resolved alternative is that alternative (an All-of Tool Alternative's Tools each then required), and with none is dropped.
   The applicable requirements are the union of the same three scopes' `toolAlternatives`, each group appended after the single Tools.
   Presence, usage and breakage use the first alternative the actor holds, in that order, so a crafter holding two uses and breaks the first; a chosen All-of Tool Alternative uses, wears and breaks every one of its Tools, and no Tool of an alternative not chosen; when none is held the group's name lists every alternative, `A or B and C`.
   A Tool required alone and again in the chosen alternative, plain or All-of, is used, broken and counted toward the check bonus once, the first; the check card states the bonus the same way.
   Two Tools may share one source Item, so an All-of Tool Alternative does not need a distinct Item per Tool, and each Tool's use applies while the Item survives; once one Tool's breakage destroys or replaces it, every later Tool matched to it in the same craft or gather takes no use or breakage and is recorded as `spared`.
   A resumed stage re-pairs its planned Tool items by the alternative, in order, under which the most of them pair; a Tool of it left without an item is read as station-supplied, so an alternative the stations supplied whole reads as the first listed.
   An All-of Tool Alternative's state is available only when each of its Tools is, and needs repair only when every Tool it lacks does, since repair alone does not give back a Tool that is missing.
   Every reader of a scope's Tools reads its groups and their `allOf` entries too: Recipe complexity, inventory `requiredFor`, admin Tool usage counts, the Tool disclosures and the world-scope reference rewrite.
   An editor that does not draw `allOf` carries it through a save of its group untouched: the group stays a group, with its entries, however many of its own Tools remain.
5. `IngredientSet.toJSON()` OMITS a field whose value is the one the constructor rebuilds from absence, and omits the flat `ingredients` alias unconditionally.
   This is the same rule as Recipe requirement 18, applied to the set: absence and the written default already mean the same thing on read, so the omission needs no migration, loses nothing on downgrade, and does not change what any stored set means.
   The omitted set is `name`, `essences`, `toolIds`, `resultMapping` and `resultGroupId`; `id` and `ingredientGroups` are never omitted, being the set's identity and its authored shape.
   `name` is the one candidate with a SEMANTIC reader and is therefore the one that proves the rule: `toolCheckBonus` treats a non-empty set name as "this set's Tool prerequisites are active" under `routedByIngredients`, exactly the `enabled`-shaped hazard requirement 18 exists for, and it survives omission only because the written default `''` is already the falsy side of that predicate — had the default been a non-empty sentinel, omitting it would have silently deactivated every set's Tools.
   `SignatureValidator` reads `set.name || null` and falls back to the set position for absence and `''` alike.
   Absence of `essences` is already a live on-disk state, because the 1.17.0 migration deletes the key outright once it has folded each positive entry into an essence option.
   The omission set is a hand-maintained mirror of the constructor, guarded mechanically by `tests/ingredient-serialization-payload.test.js`.
6. Every writer that rewrites a serialized ingredient set — the component-delete cascade, the essence-delete cascade, and the tag-vocabulary cascade — MUST resolve the flat `ingredients` alias rather than carry it through a `{ ...set }` spread or recompute it.
   The rule is: DROP the alias when the source set carries `ingredientGroups`, and KEEP the filtered legacy array when it does not.
   Both halves are load-bearing.
   Re-emitting it puts a write-retired alias back one cascade at a time, producing a corpus that is not lossy but is mixed — most sets alias-free, cascade-touched sets carrying a stale one — which is the alias-resurrection hazard in latent form.
   Dropping it unconditionally destroys a flat-authored set's ONLY ingredient data and removes the `set.ingredients?.length` leg of the retention filter that keeps such a set alive at all.

## IngredientGroup

### Purpose

Represent one required ingredient slot where at least one option must be satisfied.

### Properties

```js
IngredientGroup = {
  id: string,
  name?: string,
  options: (Ingredient | { allOf: Ingredient[] })[], // OR options; one option satisfies the group
}
```

### Requirements

1. `options` must contain at least one option.
2. A group is satisfied when any one option is satisfied.
   An All-of Alternative is satisfied when every part is, against one shared ledger.
3. All groups in an `IngredientSet` must be satisfied.
4. OR-group semantics are always enabled and are not controlled by a feature toggle.
5. `IngredientGroup.toJSON()` emits exactly `{id, name, options}`, and omits none of its own keys; the payload reduction at group level comes entirely from its OPTIONS, which are filtered by the Ingredient omission table.
   An All-of Alternative option serializes as `{ allOf: [part.toJSON()…] }`.
   `checkOutcomeIds` is NOT an ingredient-group field and never has been — it lives on `ResultGroup`, and its omission is recorded under Recipe requirement 18.
   The group's own `name` is a further omission candidate (`data.name || ''`, read only through `typeof === 'string' && trim()` guards) but is deliberately out of scope for this omission table, whose omissions are exactly the fields its per-field reader audit covered.
6. An All-of Alternative holds two or more component, tag or currency Ingredients and carries no `id`.
   It is stored as its part when it has one.
   It never nests: a part carries no `allOf`, no `alternatives` and no `startingCounterRules`.

## Ingredient

### Purpose

Represent one consumable ingredient requirement.

### Properties

```js
Ingredient = {
  quantity: number,
  extractEffects: boolean,
  // A component option's override of its component's Starting Counter Rules; absent unless authored.
  startingCounterRules?: StartRule[],
  // What players see of a component option; see requirement 11.
  disclosure?: Disclosure,

  match: {
    type: "component" | "tags" | "currency" | "essence",

    // type = "component"
    componentId?: string,

    // type = "tags"
    tags?: string[],
    tagMatch?: "any" | "all", // default "any"

    // type = "currency"
    unit?: string,    // a configured CurrencyConfig.units[].id (world scope)
    amount?: number,  // positive cost in that unit

    // type = "essence"
    essenceId?: string, // a configured CraftingSystem.essences key
    amount?: number,    // positive essence quantity (shared field name with currency)
  },
}
```

`match.type` is one of `"component" | "tags" | "currency" | "essence"`.

### Requirements

1. `quantity` must be positive.
   A requirement amount is always FIXED: there is no `quantityFormula` on this model, because a rolled requirement has no coherent moment to resolve.
   The `design-system` capability states the rule under "One requirement row serves both sides of a recipe".
2. `match.type` is required.
3. If `match.type === "component"`, `match.componentId` is required.
4. If `match.type === "tags"`, `match.tags` must contain one or more tag IDs.
5. Tag IDs in `match.tags` must exist in `CraftingSystem.itemTags`.
6. Tag placeholder ingredients are valid in all resolution modes, including `simple`.
7. A `match.type === "currency"` option is a currency ALTERNATIVE for its ingredient group: `unit` is a configured world `CurrencyConfig.units[].id` and `amount` is a positive cost.
   A currency option matches no inventory item and contributes no alchemy signature.
8. A `match.type === "essence"` option is an essence ALTERNATIVE for its ingredient group: `essenceId` is a configured `CraftingSystem.essences` key and `amount` is a positive essence quantity.
   It is satisfied by consuming items whose accumulated `essenceId` essence meets `amount`, and it expands to every component carrying that essence.
   An essence option matches no single inventory item (satisfaction is amount-accumulative across items and routes through the consumption planner).
   An essence option is resolved inside its ingredient set's single essence block rather than in its own author position (see §Essence-Alternative Consumption), so its funding is pooled with every other essence option in the set.
   The player selects the held **items** that fund the block through the `essenceAllocation` channel, rather than picking one option per essence requirement as they would for a component/tag group.
9. `Ingredient.toJSON()` OMITS a field whose value is the one the constructor rebuilds from absence, and omits the `systemItemId` duplicate unconditionally.
   Option-level keys are the dominant term in a serialized recipe corpus because they are paid once per option, per group, per set, per recipe: an authored component option of 68 bytes was written as 213 — a 3.1x expansion made entirely of these defaults and one exact duplicate — and ablating them is 19.66% of a simple corpus and 47.55% of a rich one.
   The omitted set is `componentId`, `itemUuid`, `tag`, `alternatives`, `extractEffects` and `effectFilter`; `match` and `quantity` are never omitted.
   `quantity` is omittable by the model (`data.quantity || 1`) and is deliberately excluded, because serialized options are read arithmetically by the shopping-list and consumption projections and that is a separate reader audit.
   Absence is not a new on-disk state for any omitted key: the 1.17.0 essence migration and `IngredientSet._legacyIngredientsToGroups` have both been writing options as a bare `{quantity, match}` with all seven fields missing, so every reader has always had to cope.
   `extractEffects` and `effectFilter` have NO readers at all — the ingredient-level effect-extraction path was removed — and are worth 7.00% of a simple corpus between them.
   `componentId` is a canonical field omitted when `null`, which does not weaken the canonical-write policy: the top-level field is DERIVED by the constructor from `match` (`match.type === 'component' ? match.componentId : null`), the canonical component reference is `match.componentId` and is always emitted, and `null` means "this option is not a component match" — which absence says identically to every reader, each of which coerces through `componentId || systemItemId`.
   The omission set is a hand-maintained mirror of the constructor, guarded mechanically by `tests/ingredient-serialization-payload.test.js`.
10. A component option may hold `startingCounterRules`, which replaces its component's Starting Counter Rules (CraftingSystem requirement 37) for this recipe; any other option, and any entry of `alternatives[]`, holds none, so the key is dropped there.
    A present list, even an empty one, is an override, and an empty one means no change; a present non-array is kept as authored and blocks.
    It needs no copy-mode remap, because the option's own `match.componentId` names the component.

11. A component option, and a part of an All-of option, may hold `disclosure`, a Disclosure that is never hideable (see `## Disclosure`).
    Any other option holds none, `Ingredient.toJSON()` omits it when it is the default, and it needs no copy-mode remap, because the option's own `match.componentId` names the component.
    Picking a different component, or retyping the option, drops it.

### Currency-Alternative Spend (Craft-Time)

When the crafting system has `requirements.currency.enabled === true`, a currency option can satisfy its ingredient group by spending the crafting actor's currency at craft time:

1. Selection is **items-first, currency-fallback** per group.
   Every non-currency option is tried first; the first item-satisfiable option wins even if a currency option is authored earlier (items strictly beat currency).
   Only if no item option satisfies does the resolver choose the first currency option, in author order among the group's currency options, that the actor can afford together with the currency spends the rest of the selection commits.
   Where several assignments fit, the first found under `recipes-and-steps` §Deterministic pick wins.
2. Affordability is evaluated against the crafting actor through the world's currency profile and spend strategy (`actorProperty` / `actorInventory` / `macro`), which the system's toggle only admits or refuses.
   Every currency spend of one ingredient set's selection is judged together, aggregated per terminal base unit exactly as the engine's all-affordable gate aggregates them: fixed currency requirements, chosen currency options, and the currency parts of a chosen All-of Alternative.
   A selection whose currency spends each fit the purse alone but not together is not satisfiable.
   When no assignment fits, the resolver charges every group with exactly one option first and then every other currency spend, each in author order, and reports short the first spend the remaining purse cannot cover, with `have: 0`.
   A `macro` strategy is judged optimistically, because only its asynchronous check can answer.
   The craftability display and the engine execution resolve currency against the **same** actor and the same aggregate, so what a player sees agrees with what the craft spends.
   With no crafting actor the currency option is treated as unaffordable (shown missing); it never throws.
3. The engine computes the chosen item plan and currency spends **once** for a craft, and refuses any selection that is not satisfied, so a short currency spend is never left unpaid.
   Because the resolver already judges the spends together (clause 2), a shortfall known when the craft is offered refuses earlier as missing materials, naming the short currency part and the currency the craft already spends beside it.
   The engine then runs an all-affordable gate over the chosen spends, aggregated per terminal base unit, **before** any item or currency mutation.
   The gate stays authoritative for a `macro` strategy and for a balance that changes between display and craft: on a shortfall there the craft aborts with an `Insufficient currency` message and zero mutation, and never falls back to an unselected item plan.
4. On the CRAFT path, currency is deducted after item consumption on success (and on a failure path only when the failure policy consumes ingredients).
   The scope matters because the companion contract's pooled holdings consume settles in the same order for a different reason, and the two agree rather than merely coinciding: an earlier draft of that member had them opposed.
   Here the order follows from the craft's own sequencing; there it follows from which leg has a reliable inverse — a deleted component is restorable exactly, while a currency give-back may be absent or lossy — so the recoverable leg is taken first in both.
   Deduction makes change across the configured denomination ladder; a deduction failure is logged, not refunded — the settled deductions are NOT rolled back, and the craft still proceeds.
   That last clause is the craft path's alone: the pooled consume gives back everything it took in the same call, which is the difference between a craft that has already produced its result and a companion request that has produced nothing yet.
   Deduction is aggregated per terminal base unit and stops at the first group that fails, so no further currency is taken for a craft already in an anomalous state; the deduction reports which groups settled.
   A time-gated step that consumes at START records on its run ONLY the spends that actually settled, never the intended plan.
   A group that did not settle is not recorded, so no later reversal can return currency the actor never paid.
5. When `requirements.currency.enabled === false`, a currency option can never satisfy its group (it is shown missing), regardless of the actor's balance.
6. A currency requirement or cost is displayed by resolving the unit `id` to a human label through the chain `abbreviation` (when authored), then `label`, then `id`, so the raw id shows only for a unit absent from the world currency configuration or one that names itself nowhere.
   A `requirement.unit` id no longer present in the resolved world currency config is the degenerate orphaned reference, which `formatCurrencyRequirement` renders verbatim as a last-resort fallback (a stale id being preferable to a blank cost).
   This applies to the player crafting-app currency option cost row and to the Requires row of the manager's recipe inspector, which both format the row through `formatCurrencyRequirement`.
   The inspector row SHALL name an unresolvable unit by its stored id and SHALL NOT render a blank cost.

### Essence-Alternative Consumption (Craft-Time)

An essence option satisfies its ingredient group by consuming essence-carrying items until its `amount` is met — jointly with the set's other essence options rather than by an independent per-group draw (clause 5), and unit-granular like a component/tag alternative:

1. The per-item essence contribution is read through an injected bound `resolveItemEssences(item) => essenceMap` collaborator, keeping the pure model Foundry-free.
   The default resolver is **flag-only** (`fabricate.essences` item flag), so the no-probe `canBeCraftedWith`/display path stays byte-for-byte the legacy behaviour; callers (`RecipeManager`, `CraftingEngine`, the per-slot selector) bind a **component-aware** resolver that also credits component-defined essences — an intentional capability increase over the old flag-only per-set gate.
2. Consumption reads the shared `remaining` map and commits through `ingredientLedger.commitItemPlan` (keyed by `uuid || id`), so an item already claimed by a component/tag group in the same set is not recounted toward the essence group (anti-double-consume).
3. Consumption is **unit-granular**: an indivisible item may over-consume past `amount` (e.g. one item worth 3 essence to meet `amount: 2`), acceptable and symmetric with tag/component options.
4. Accounting is per-unit occurrence in alchemy (the submitted multiset) and summed over the configured stack-quantity path in standard craft, mirroring the existing documented divergence between the two matchers.
   The two paths **agree** that essence requirements share units with each other: alchemy pools the whole submission across every essence requirement, and standard craft resolves an ingredient set's essence options as one joint block (clause 5).
   They still **differ** on whether a unit already claimed by a component/tag requirement contributes its essences: alchemy signature matching credits it, standard craft does not, because clause 2's `remaining`/`ingredientLedger.commitItemPlan` ledger has already spent that unit.
   A version-1 brew credits essences at start as standard craft does: its plan resolves through that ledger over the submitted units, each Item offering its submission occurrences, with the authority's allocation over the submitted carriers, each entry clamped per clause 6 to the units the component/tag groups left, so a claimed carrier funds no essence requirement.
5. Every `match.type === "essence"` option in one ingredient set forms a single **essence block**, resolved as one backtrackable node placed last — after every component/tag group has claimed from `remaining`.
   Within the block a consumed unit credits every essence it carries to every essence requirement in the block, so one dual-essence carrier can fund two essence requirements at once.
   The block's scope is exactly one ingredient set: it does not span ingredient sets, it does not span steps, and it does not reach across the component/tag boundary.
   The governing principle, stated so the boundary is not arbitrary: an occurrence-based requirement (component or tag) claims a unit exclusively, while amount-based essence requirements share the units claimed for the block.
   Joint resolution is a strict relaxation of per-group draw-down — the union of the per-group draws satisfies every group a fortiori — so no authored recipe becomes uncraftable.
   Being a backtrackable node rather than a post-pass is load-bearing for that claim: a block that cannot fund must be able to force an earlier component/tag group to re-branch.
6. The player MAY steer which held items fund the block through `resolveIngredientSelection`'s `essenceAllocation` override channel, a `{ itemKey: units }` map.
   `itemKey` is an index into the already-resolved ledger and never a uuid the model resolves, so no allocation entry can trigger a document lookup; a key naming nothing in the ledger contributes zero units and is dropped.
   Each entry is clamped against the units `remaining` still holds after the component/tag groups have claimed, and the allocation survives the resolver's re-branching.
   The allocation is honoured whether or not it satisfies the block: a short allocation is reported short and is **never** topped up from unallocated carriers.
   A craft submitted with a player allocation that does not fund the block is therefore **refused with the missing-materials message** rather than consuming its partial plan (`CraftingEngine._selectionShortfallMessage`), mirroring the `optionOverrides` rule in `recipes-and-steps` that an insufficient override blocks the craft rather than being silently redirected; the default path, which gates on the allocator's own suggestion, is unchanged.
   The resolved allocation is returned on `selection.essenceAllocation`, so a surface displaying it is displaying exactly what the craft consumes.
7. The block contributes **at most one consumption-plan entry per item key**, whose `quantity` is the number of units the block draws from that item, committed once through `ingredientLedger.commitItemPlan` after every component/tag group has claimed.
   A component/tag group MAY still contribute its own entry for the same item key: those draws are disjoint and compose correctly under the engine's live read of the configured stack-quantity path.
   Two entries for the same _shared_ unit do not compose, and on Foundry V13/V14 the second delete throws mid-consumption rather than silently overspending, so the block never emits a second entry for an item key it already claims.
8. Every essence requirement's reported quantity comes from a **per essence id** partition of what the block delivers: for each essence id, the requirements naming that id settle in author order, each taking `min(need, remaining delivered of that id)`.
   A requirement is missing exactly when its take is less than its `need`, and its reported quantity is that take — an essence amount in the same unit as `need`, never the ledger total of matching items held.
   The partition is total (every essence requirement is either satisfied or in `missingGroups`), it runs whether or not the block is short, and it is independent across essence ids: a short Radiant requirement never marks a fully delivered Shadow requirement missing.
   Because every take is capped at `need`, a satisfied essence requirement always reports delivered exactly equal to `need`; the unit-granular overshoot of clause 3 is visible in the per-carrier allocation, never in a requirement's ratio.
9. Each essence-block plan entry carries `essenceGroupIds: string[]` naming every essence requirement it funds, alongside `ingredient` (the first funded option, retained for back-compat).
   A reader resolving an essence requirement's consumed item MUST prefer `essenceGroupIds`, because one block entry names one `ingredient` and its sibling essence requirements would otherwise resolve to no consumed item.
   Consumption-plan entries are not persisted, so no migration follows.
10. `resolveIngredientSelection` reports `essenceCeiling`, a frozen `{ essenceId: amount }` map of the essence the held stacks carry against the untouched ledger before any group claims, on both exits (the assignment found by the search and the greedy fallback); it is `{}` when the set carries no essence option.
   It is the bound the resolver prunes an essence option against, reported for display only: it never caps or steers resolution.

## Alchemy Signature Uniqueness (Validation Contract)

### Purpose

Define the save/import invariant that guarantees deterministic ingredient-signature resolution in alchemy mode.

### Contract

1. Applies only when `CraftingSystem.resolutionMode === "alchemy"`.
2. Scope is the **enabled** recipes in the crafting system.
   `SignatureValidator.validateSystem` scans only enabled recipes — the exact complement of the runtime matcher's `if (!recipe.enabled) continue;` skip — so the scanned set equals the matchable set.
   The invariant is _"the set of **enabled** recipes is collision-free"_: the `blocks:'system'` gate, the save-block, and the disable-reconciliation all funnel through one scan scope, and disabling all participants of a conflict genuinely clears it (re-enabling a disabled collider is re-caught at that mutation).
   That scan may be served from a report compiled once per revision rather than re-run per question, provided the report is invalidated by every change that can alter a signature — the recipes of the system, the system's own component/tag/essence definitions, and any in-place rewrite of a stored recipe — and provided a candidate evaluated incrementally against it yields the conflicts, in the order, a full `validateSystem` scan of the same substituted corpus would have reported.
   `validateSystem` remains the unpruned oracle the cached path is answerable to.
3. Signature overlap is based on satisfiable ingredient assignments, not just textual equality.
4. Matching expansion must include:
   - direct component matches (`match.type === "component"`)
   - tag matches (`match.type === "tags"`) expanded against current system components/tags
   - essence matches (`match.type === "essence"`) expanded to components carrying the essence, counted by AMOUNT (not occurrence) with `computeGroupOptions` capacity `min(amount, ids.size)`.
5. Ingredient groups may resolve to the same component ID when inventory quantity is sufficient to satisfy the aggregate quantity across those groups.
6. Any overlapping satisfiable signatures between ingredient sets in the same system are invalid.
7. Save is blocked for any collision among enabled recipes in the system, including when editing an unrelated recipe.
8. The scan MUST evaluate the candidate recipe as though its activation had already landed — the enabled cohort it is scanned against is the stored one with the candidate SUBSTITUTED for its stored copy, or APPENDED when no stored recipe carries its id.
   Both arrangements are required, because a candidate reaches the gate at two different moments: an enable transition (`updateRecipe`, `canActivateRecipe`) validates a candidate whose stored copy is still disabled or still carries the pre-edit ingredient sets, while a create or import (`createRecipe`, `importRecipes`) validates a candidate that is not stored at all and is persisted only after the gate passes.
   A conflict is reported as a pair of recipe ids and then filtered to the ones naming the candidate, so a candidate missing from the scanned cohort can never be named and the gate answers "no collision" for every candidate whatever its signature.
   Which recipes a new recipe may collide with is therefore identical on all four paths, and a first-time collision is refused at the moment it is introduced rather than only at the next reconciliation.
   An appended candidate takes the cohort position persisting it would give it — after every stored recipe — so the conflicts it reports carry the order and the pair orientation an audit of the post-create cohort would have produced.
9. A recipe refused by the gate is never persisted enabled, and each entry path refuses it in its own idiom:
   - a strict `createRecipe` REJECTS, so the caller fixes the collision before the recipe exists;
   - a drafting `createRecipe` (`allowIncomplete`) is BORN DISABLED, the same outcome any other activation failure already produces for a draft;
   - `importRecipes` SKIPS AND REPORTS the recipe rather than throwing, so one ambiguous recipe never aborts the recipes around it.
10. Import behavior is partial:
    - non-conflicting recipes are imported,
    - conflicting recipes are rejected,
    - one aggregated conflict report is returned at completion.
    A recipe rejected SOLELY for a signature collision is reported under its own reason, distinct from the malformed-recipe reason, because it is authored correctly and is refused only for the company it keeps; a recipe that is both malformed and colliding is reported as malformed, the fault to fix first.

## Scoped Entity Definitions

> **PARTLY LIVE — PER REQUIREMENT, not per section.**
> A section-level "partly live" marker tells a reader nothing they can act on, so the split is stated exactly.
>
> **LIVE**: the three persisted shapes and their settings keys (requirement 13), the store contract (requirement 14) and the Valid Id Basis requirement (requirement 16).
> The requirement 1-12 NORMALIZERS are live with them, because every `load()` runs the world-defaults and membership normalizers over the raw payload.
> The BASIS union of requirement 15 is live in the strongest sense — six passes derive it: the crafting-system normalizer, and five mutation-time paths that BYPASS that normalizer and would otherwise rebuild a basis of their own.
>
> **LIVE, AND NOW WITH PRODUCTION CONSUMERS**: the READ union of requirement 15, and with it the requirement 1-12 RESOLUTION contract — section inheritance, the per-entity resolvers and the world/system precedence rules — which nothing but that union reaches.
> Every non-UI reader of a system's `components` / `essenceDefinitions` / `tools` enters through it, by way of one shared read seam and the crafting-system manager's read accessors.
> **THREE CLOCKS RUN SEPARATELY HERE, and conflating any two turns a reader repoint into a migration.**
> READ ENTRY has run.
> AUTHORITY has moved ONE STEP and no further: requirement 15's clause 1a makes the union answer an INHERITED SECTION from the world default, while `## CraftingSystem` requirement 36 keeps the in-system arrays the source of truth for every other key, every ROW and the row ORDER, re-derived at read time, with the world layer supplying only the keys they do not carry.
> The SHED has NOT: nothing is removed from any of the eight shadowed keys, and `destructive-changes-and-migrations` still measures zero references disappearing.
> `src/ui/**` apart from `src/ui/presenters/` was deliberately outside the repoint, on the precedent this banner sets for the effective tool-breakage authority: with the ORDER and ROW SET rules adopted, an unwritten world corpus reads exactly as the previous release did.
> TWO UI READERS HAVE SINCE JOINED IT, and both are the Tool Rules surface: the manager's selected-system `tools` projection, which the rules LIST reads, and the rules EDITOR's own draft seed.
> The list joined because it is the surface a GM administers Tools from and reading the raw array there gave that one screen a SECOND answer to a question the read union already answers — one that could not see the world master switch of `### Tool scope` requirement 3a at all.
> The editor joined for the same reason one route deeper: it stated the in-system value for a section the list beside it labelled `Inherits world defaults`, and `prerequisites` and `bonus` — which no adoption seed ever copied — disagreed with the world outright.
> Each is threaded the corpus EXPLICITLY rather than probing a global, and `null` — no world half — makes the seam hand back the in-system array itself, so an unmigrated world still reads exactly as the previous release did.
> **THE EDITOR'S READ CARRIES A WRITE OBLIGATION AND THE LIST'S DOES NOT**, because the editor is the only one of the two that saves: its save is section-aware, so a value it displays because the section INHERITS is never persisted back onto the in-system record (`ui-system-studio/spec.md` -> Tools Tab).
> Without that, a display repoint would convert every inheriting section into an override on the next save — an AUTHORITY move made by accident, which is exactly the conflation of clocks this banner warns about.
> The rest of the UI is unchanged and stays outside.
>
> **DELIVERED AT `1.30.0`**: the migration itself, the world entity corpus, the membership model, and the WORLD tool-breakage authority (`### Tool scope` requirement 5), which the crafting-system normalizer's absence-preserving flip makes reachable.
> The migration ELECTS each world default from the OLDEST contributing system, the same donor that wins identity, across six sections at `1.30.0` and a seventh — the component `essences` map — since `1.32.0`; component `tags` and the world tool-breakage authority are excluded for two different reasons, and FIVE constraints can decline an individual section.
> The first of the five is the every-live-member precondition on `category`, `breakage` and `onBreak` — the three sections a membership record cannot express an empty override for — and `### Component scope` and `### Tool scope` each state it for their own.
> Every membership record is nevertheless created fully OVERRIDING — except the `essences` switch, which is decided by EQUALITY with the elected map and so changes nothing either — so NO section resolves to a value the system did not already have at migration time and resolved behaviour is unchanged; a world default matters only for a system added later, or an override a GM clears later.
>
> **ALSO DELIVERED AT `1.30.0`**: IMPORT/EXPORT of all three scopes, as three envelope slices at schema `6`, membership-filtered to the exported system.
> The in-system arrays remain what an import BUILDS A SYSTEM FROM, for every field — the three slices populate the destination's world corpus and no import path reads them to build the system — and an import NEVER SEEDS a scope the destination has not already seeded, so an unmigrated destination behaves exactly as the previous schema does.
> That rule binds the crafting-system envelope import; a component import, which brings Items into one system, is governed by `### Component scope` requirement 6.
>
> **STILL NOT LIVE**: the normalizer does NOT shed `components` / `essenceDefinitions` / `tools`, and it does not touch the five vocabulary keys at all.
> **What `## CraftingSystem` REQUIREMENT 36's OWN RETIREMENT retires is the lifted identity FIELDS, plus the whole of `essenceDefinitions`; `components` and `tools` are NEVER shed** — they permanently retain fields the scope model has no destination for, and that requirement states which and why.
> The shed is bound to that requirement rather than to the read repointing, which has already happened and removed nothing.
> The three vocabulary LISTS have a destination — `fabricate.worldVocabulary`, modelled by `## World Vocabulary` — and nothing reads it until the consumer sweep; the two vocabulary ICON MAPS still have no destination at all.
> `## Component`, `## EssenceDefinition` and `## Tool` therefore still describe the LIVE per-system shape and, where those sections and this one disagree, they are what the code does — with the single addition that a reader's row also carries the resolver's `member` and `inherited` keys.
>
> **REACHABILITY, DERIVED RATHER THAN ASSERTED.** The set of scoped-entity types with no reachable world-scope screen is EMPTY: components, essences and tools each render a real world catalogue and a real world entry. `world-vocabulary` is accounted for separately rather than counted in that set, because it is not a scoped-entity corpus at all (see `ui-world-scope/spec.md` `## GM World Vocabulary Route`); it delegated to `ScopedPlaceholderPage` until it gained a real body, so no world route delegates now.
> `src/ui/svelte/stores/worldScopeActions.js` implements the whole per-entity-type action family — create, update and delete a world entity, write a world-default section, add to and remove from a system, flip a section's inherit switch, write a membership override, copy a membership, and (component only) the additive tag and per-tag mute writes — and `adminStore` exposes it as `store.worldScope`.
> **NOT EVERY LEG HAS A CALLER, and the two that do not are named rather than left to be re-derived.** `updateMembershipSection` has none — a system's own section values are written on its in-system record through the rules editor's draft, and the membership record carries the inherit SWITCH alone.
> `setMutedTags` has none either: the prototype-parity rebuild removed every muting control, so the leg is published, tested and unauthored (`ui-world-scope/spec.md` `## GM World Component Screens` requirement 5).
> A published leg with no caller is a REACHABLE WRITE PATH with no writer, which is a different state from an unreachable corpus and must not be counted as one.
>
> **THE PUBLISH READS THE WHOLE RECIPE LIBRARY EXACTLY ONCE, AND THAT IS A PINNED BUDGET RATHER THAN AN OBSERVATION**.
> One world-scope snapshot answers a recipe question for three entity types, and each consumer that reaches for the library itself takes a WHOLE-LIBRARY COPY: two consumers were doing so for one publish — the snapshot's own `recipes` key and the essence usage leg — so the library was copied twice per republish and every world-scope write republishes.
> The read is therefore taken once, bound to a name, and PASSED to the legs that need it, and a `node --test` budget counts both the copy and the per-system cohort reads.
> The two quantities are counted SEPARATELY because they are not the same cost: a per-system cohort read is answered from the recipe manager's own index, while the unfiltered read is not, so a pin that counted only cohorts left the more expensive quantity unguarded — which is how the second copy arrived with no test moving.
> The pin is a LITERAL over the three legs and their three arguments, because an argument silently dropped from any of them restores exactly that cost with no rendered symptom at all.
>
> **THE STALENESS OF THIS PARAGRAPH IS MECHANICAL RATHER THAN A MERGE CONVENTION.**
> A `node --test` assertion DERIVES the unreachable set from which world scoped-entity pages under `scoped/` still import the shared placeholder body, and asserts this paragraph names exactly those types.
> It reds in a lane that replaces a body without amending this text, and it reds the other way in a lane that amends this text while still delegating.
> The paragraph was stale for TOOLS for a whole release before that assertion existed, because prose is not a gate.
>
> **A REACHABLE WRITER DOES NOT MAKE THE CORPUS CONSUMED, AND THE TWO MUST NOT BE READ AS ONE FACT.**
> A component's world `category` IS consumed: requirement 15 clause 1a makes the read union answer an inheriting section from the world default, so every system whose switch is on resolves from the value the world catalogue authors.
> A component's world IDENTITY and its world `tags` are NOT: the union re-derives identity from the in-system record unconditionally, and `tags` is not a section, carries no inherited-section writer, and is emitted by the in-system normalizer unconditionally — so the resolver's additive merge is discarded by the union's trailing in-system re-spread.
> Both are authored, read back by their own screens, and consumed by nothing until the merge is routed through the union.
> The screens that author them say so, and the disclosure names per-system tag MUTING explicitly, because a mute is a membership write the identity-and-tags sentence does not cover.

### Purpose

Components, essences and tools are world scope in their **identity** and per-system in their **behaviour**, and that split is why this section's shape differs from the three world-scope lifts above it.
`## CurrencyConfig`, `## TravelConfig` and `## CharacterLibraries` each moved their SUBSTANCE wholly, because two crafting systems cannot meaningfully disagree about a coin ladder, a valley or a character stat, so at most a participation boolean stayed behind.
Here the opposite is true: Ash Salt is one item in the world, but what it is worth in essences, what it salvages into and how hard it is to work are things a blacksmithing system and an alchemy system SHOULD disagree about.

The per-`(entity, system)` membership record carries that disagreement, and it is a **generalization** of the participation flag rather than a fourth pattern: `requirements.currency.enabled` and `gatheringRealmSettings.enabled` are the degenerate case — one record per system instead of one per `(entity, system)`, with no overridable section.
The prohibition those sections state still binds: no field is authored at BOTH scopes with independent values, which is what the inherit map exists to prevent.

This is ONE cross-cutting section rather than three near-identical ones, on the `## Recipe Item Identity` precedent: the identity-and-resolution contract is stated once, and the three thin subsections below carry only what differs per entity.

### Properties

```js
// Layer 1 - identity. One per entity, world scoped, never editable from a crafting system.
// THE THREE RECORDS DIFFER IN THREE WAYS, and a screen that assumed one shape for all three
// would draw the wrong thumbnail and the wrong badge on two of them.
WorldComponent | WorldTool = {
  id: string,
  // name, description, `img`, and the three source item link fields
  // (`originItemUuid`, `registeredItemUuid`, `aliasItemUuids`). NO colour.
}
WorldEssence = {
  id: string,
  // name, description, `icon` and `colorToken`. NO source item link at all.
}

// Layer 2 - the world defaults. The behaviour every system inherits until it overrides a section.
WorldDefaults = {
  id: string,                      // the world entity id
  [section]: unknown,              // per entity; ABSENCE-PRESERVING, never a minted default.
                                   // A component's are `category` and `essences` (a map essenceId -> quantity;
                                   // `{}` is an authored "none", a non-object is absence).
  enabled?: boolean,               // TOOLS ONLY - the world MASTER SWITCH; absent means enabled
  // Per entity, BESIDE the sections and carrying no inherit switch: `tags` on a component,
  // `repairRequirements` on a tool. Both are ABSENT when unauthored.
}

// Layer 3 - the system membership record. Its ABSENCE means the entity does not exist there.
SystemMembershipRecord = {
  entityId: string,
  systemId: string,
  inherit: { [section: string]: boolean },  // an omitted section reads as INHERITED
  [section]: unknown,                       // the local override, RETAINED while dormant
  enabled?: boolean,                        // essences and tools ONLY; default true. This is the
                                            // SYSTEM half of a tool's resolved enablement; see
                                            // requirement 7.
  // Per entity, BESIDE the sections and carrying no inherit switch: `tags` and `mutedTags` on
  // a component, `repairRequirements` on a tool. All are ABSENT when unauthored.
}
```

### Requirements

1. There are THREE layers, in strict precedence: the World Component / World Essence / World Tool (identity), the world defaults (inherited behaviour), and the system membership record (per-`(entity, system)` behaviour and the fact of membership).
   A world entity is never editable from a crafting system, and a membership record never carries identity.
2. **Resolution is per SECTION, never per FIELD.**
   A section is the unit of the inherit decision AND the unit of the answer: an overriding section's stored value is the whole answer for that section, and no field inside it falls back to the world.
   That is safe rather than lossy because turning a switch OFF SEEDS the local block from the current world value (requirement 5), so an override is complete the moment it exists.
   An overriding switch over an ABSENT section is not an override and resolves to the world value, because absence is not a partial block and falling back to the whole world section is therefore still per-section: that record is reachable (`setSectionInheritance` produces it whenever the world default is itself unauthored, and normalization emits it for import, copy-mode and the `1.30.0` migration), and resolving it to nothing would stop a tool breaking or stop an essence's property macro running.
   `inherited` still reports the switch AS AUTHORED in that state rather than repairing it to `true`, because a switch that is off while the world value shows is the seed state the editor renders.
3. **An absent membership record means the entity does not exist in that system**: recipes there cannot reference it and players never see it.
   **This is a REFUSAL, never a PRUNE.**
   An unresolved reference is refused at use and left on disk; nothing derives a deletion from the absence of a membership record unless the membership corpus is a KNOWN-COMPLETE Valid Id Basis, which an unwritten or unreadable world setting is not.
4. **Sections are populated even for a non-member**, falling to the world-defaults branch, and that is intentional rather than incidental: the world-scope preview resolves with no system at all and needs exactly those values.
   `member` is therefore the gate a caller must check — a populated section says nothing about whether the entity exists in the system.
5. **Re-inheriting RETAINS the dormant local override.**
   Turning a section's inherit switch OFF seeds the override from the current world value so no field is blank on first override; turning it back ON flips the switch ONLY.
   The local block stays on disk, dormant and ignored by resolution, and re-overriding RESTORES it rather than re-seeding from the world.
   Nothing is lost, so no confirmation is required and the inherit row's copy stays "fall back".
6. Resolution answers `inherited` PER SECTION: `true` when there is no membership record, and otherwise the record's switch for that section.
   A record whose `inherit` map OMITS a section reads as inheriting it, because that is the state a record created by "add to system" is in.
7. **A world-level `enabled` flag exists for a `worldEnableable` scope, and it is a MASTER SWITCH rather than a fourth layer.**
   The TOOL is the only scope that declares one today; the component has no enabled flag at all and the essence's world defaults carry none.

   **The resolved value is the AND of the two flags — `resolved = world.enabled && system.enabled` — and WORLD OFF WINS.**
   A world-disabled tool is off in every crafting system that has it, whatever each system says.
   The per-system flag keeps its own meaning exactly and simply cannot re-enable a world-disabled record, so re-enabling at world scope restores whatever each system had already chosen rather than turning anything on.

   **The two scopes' `enabled` are DIFFERENT CONCEPTS and prose must not name them alike.**
   A world record's flag is the WORLD MASTER SWITCH — whether the Tool exists as a usable thing in this world at all — and a rules record's flag is the SYSTEM ENABLEMENT — whether this crafting system currently uses the Tool it has adopted.
   The resolution answers all three under three distinct names: `worldEnabled`, `systemEnabled` and the AND as `enabled`.
   An authoring surface reads the layer it writes; a consumer reads `enabled`.
   Nothing above the resolver re-derives the AND, because a screen that computed it locally is how one scope's answer and another's diverge.

   **It is not a fourth layer, and this is the distinction.**
   The switch carries no per-section inherit decision, is not seeded onto a membership record, and takes no override: it is one boolean at world scope that vetoes a boolean at system scope.
   The three layers, their per-section resolution and requirement 2's per-SECTION unit are all unchanged.

   **ABSENCE READS AS ENABLED, and that is a compatibility requirement rather than a convenience.**
   The flag is ABSENCE-PRESERVING on disk — an unauthored or non-boolean value persists NO key rather than a minted `true` — so every world default written before the switch existed comes back without it, and only an explicit `false` disables.
   A world SETTING preserves key absence (unlike `setFlag`, whose merge resurrects a removed key), so the absence survives the round trip rather than only the first read.
   This is DELIBERATELY ASYMMETRIC with the membership record's `enabled`, which is minted `true` on every normalize: a membership record exists only because a GM added the entity to a system, so minting states a fact that write already established, whereas minting at world scope would rewrite every persisted world default in the corpus to say something nobody authored.

   For an enableable entity, resolution still answers `enabled: false` for an absent membership record because it is NOT A MEMBER, never because it inherited an off.

   7a.
   **The READ UNION re-applies the world veto over its merged rows, and it is a VETO ONLY.**
   Requirement 15's union re-spreads the in-system record last while `## CraftingSystem` requirement 36 holds, and a normalized in-system tool carries `enabled` unconditionally — so the resolver's AND is overwritten on every read-union row unless the veto is re-applied after the merge.
   That precedence is correct for a value the system AUTHORED and wrong for a world-scope veto, because "world off wins" means the world's off cannot be outvoted by anything.
   The re-application never turns a row ON, so a corpus with no world-disabled record answers the identical rows — and the identical ARRAY — that it answered before the switch existed.
   7b.
   **A world screen must state the membership count before a GM flips the switch off.**
   A world-scope write persists on change and has no confirmation step, and switching a Tool off silently stops every recipe in every member system that requires it.
   The count is the number of crafting systems holding a membership record for that entity, stated beside the control rather than after the write.
8. **`enabled` is opt-in PER ENTITY and the opt-out is STRUCTURAL rather than conventional.**
   The generic resolver does not compute the key for every entity and let one path override it: an entity that carries no enabled flag gets an answer on which `"enabled" in result` is FALSE — the key is ABSENT, not `false`.
   A resolver that answered `false` would satisfy every statement about the record and still hand a screen the exact value it would read to draw a toggle the domain does not have.
9. **Every world-defaults editor states the INHERIT COUNT before the change lands**, because editing one world value changes behaviour in every inheriting system at once.
   The count is the number of membership records for that entity whose section is inherited; a system with NO membership record is not counted, because the entity does not exist there and the edit changes nothing for it.
10. **Normalization is total, non-throwing and idempotent**, on the `normalizeModifierLibrary` contract (`## ModifierLibrary` requirement 2).
    A non-array corpus answers an empty list; a non-object or id-less entry is DROPPED rather than repaired; ids are trimmed and de-duplicated first-wins, on the `(entityId, systemId)` PAIR for a membership record; an unknown section key is dropped; an unknown key or a non-boolean value in the `inherit` map is dropped; and every absence-preserving field is left ABSENT rather than becoming `null`.
    Idempotence is required rather than incidental: the store, the migration and the export upcast each normalize possibly-already-normalized data.
11. **A section VALUE is opaque to the shared primitive**, which never looks inside one, never walks one and never clones one.
    That is what makes requirement 10 total on adversarial input: a self-referential section value cannot starve a normalizer that does not descend into it, and an unbounded synchronous walk would surface as a `# cancelled` test run rather than as a failure on the bad case.
    It follows that **a normalized record ALIASES its input's section values** — normalization copies a section by reference, so a caller that keeps hold of what it handed in shares that object with the normalized corpus.
    A store must therefore treat a corpus it normalizes as given away rather than as still its own to mutate; the only deep copy in this contract is the tool `repairRequirements` seed, which is a copy precisely because it is the one value that must NOT stay shared.
    A per-entity module that needs a SHAPE rule over its own section (the component category's trim-or-absent rule, for instance) states it at the normalizer rather than in a resolver branch, so that the inheriting and overriding branches carry the same guarantee.
    The scope descriptor's optional `coerceSection` hook is where that rule is declared; it runs on BOTH records, and answering `undefined` from it means the section is ABSENT rather than an override of nothing.
12. **The World Vocabulary is a separate concern and is NOT a fourth layer.**
    The component category fallback and the additive tag merge both resolve against a world list of component categories and component tags merged with each system's own `CraftingSystem.componentCategories` / `itemTags`; that vocabulary, its layering and its deletion semantics are modelled by `## World Vocabulary`.
    ITS ICON MAPS ARE NOT PART OF IT: the World Vocabulary carries no icon map at all, so `componentCategoryIcons` and `categoryIcons` remain per-system with no world half, and where a world category's icon lives is the consumer sweep's decision (`## World Vocabulary` requirement 6).
    The resolvers here take the world category and the world tag set as EXPLICIT ARGUMENTS and read no vocabulary from a store or a crafting system, which is what stops this contract quietly acquiring a fourth layer.
    The reserved `general` component category is not part of that vocabulary and stays implicit.

13. **The three layers are PERSISTED as three separate world settings**, each `scope: "world"`, `config: false`, `type: Object`, default `{}`:

    | Setting key | Holds |
    | --- | --- |
    | `fabricate.componentScope` | `{ entities[], defaults{}, membership{} }` |
    | `fabricate.essenceScope` | the same shape |
    | `fabricate.toolScope` | the same shape, plus the WORLD tool-breakage authority alone |

    `entities` is the world entity roster (layer 1), `defaults` a map of entity id to world defaults (layer 2), and `membership` a map of `"<entityId>|<systemId>"` to membership record (layer 3).

    **THE PERSISTED SHAPE AND THE IN-MEMORY SHAPE DIFFER, AND BOTH ARE NORMATIVE.**
    `defaults` and `membership` PERSIST AS MAPS, because that is how they are addressed, and NORMALIZE TO ARRAYS in the published corpus, because that is what every requirement 1-12 normalizer and resolver takes.
    A consumer therefore reads `corpus.defaults` and `corpus.membership` as ARRAYS and MUST NOT key into them; the map is a storage projection alone.
    A persisted map key is DISCARDED on read — normalization keeps the records and not the keys — and RE-DERIVED FROM ITS RECORD on write, never carried over, so a hand-edited or imported payload whose key and record disagree cannot survive a round trip in that state or produce a lookup that finds the wrong record.
    Both sub-keys additionally accept an ARRAY on read, because an import or a hand edit may legitimately deliver either and the requirement 1-12 normalizers have always taken one.

    **THERE IS A THIRD PROJECTION — THE EXPORT ONE — AND IT CARRIES THE ARRAY FORM**.
    Each of the three settings additionally has an export projection, membership-filtered to one crafting system, which `import-export/spec.md` -> Export completeness owns.
    It carries `defaults` and `membership` as ARRAYS, for three reasons: every other envelope slice is a list, every requirement 1-12 normalizer takes one, and the persisted map key EMBEDS THE SOURCE SYSTEM ID, which neither import mode's destination shares — so every carried key would be stale on arrival.
    Dropping the key costs nothing on its own, precisely because it is re-derived from the record on write.

    The reciprocal obligation binds the other direction and MUST be stated, because the failure is silent rather than loud: **a consumer that hands an envelope's `defaults` or `membership` to a transform expecting the PERSISTED shape MUST RE-KEY IT FIRST.**
    The map form is what that shape means, and an array is NOT tolerated there — it is IGNORED, not rejected — so an unconverted array reaches such a transform as an absent layer.

    **The `entities` roster enforces an IDENTITY FLOOR, and `1.30.0` states the SCHEMA the floor tolerates.**
    The floor is unchanged and stays where it is: a non-object or id-less entry is DROPPED rather than repaired, ids are trimmed and de-duplicated first-wins, and EVERY OTHER AUTHORED FIELD IS PRESERVED VERBATIM — so a hand-edited or imported roster is still tolerated rather than rejected.
    What the migration adds is the schema it WRITES, which a reader may now rely on for any entity the migration created:

    - a WORLD COMPONENT and a WORLD TOOL carry `id`, `name`, `img`, `description` and the source link (`originItemUuid`, `registeredItemUuid`, `aliasItemUuids`);

    **THE SOURCE LINK IS UNIONED ACROSS THE GROUP; the display fields are not.**
    `name`, `img` and `description` are taken from the OLDEST contributing definition as a unit.
    The three source-link fields are the exception: the donor's `originItemUuid` and `registeredItemUuid` are kept as the primaries and EVERY member's references are collected into `aliasItemUuids`.
    Donor-wins is wrong for them because union-find guarantees only that a group is CONNECTED, not that every member shares a reference with the donor: in a chain A-B-C where C shares a uuid with B and nothing with A, taking A's links as a unit DELETES the uuids only C claimed, and an owned Item sourced from one of them stops resolving at the source-reference tier.
    Unioning is safe in the direction the deletion is not — a source reference is a CLAIM, every member has already made its own, and the resolvers intersect reference SETS rather than compare them, so a longer list resolves strictly more.

    **The migration WRITES THE UNION BACK onto every in-system record**, which is what keeps the two copies equal, and it has a consequence worth stating rather than discovering: after `1.30.0` a component or tool in a NON-DONOR system claims every other member system's source uuids, so `## Component`'s and `## Tool`'s own presence matching widens accordingly — AND SO DOES THE IMPORT-TIME WORLD-ENTITY MATCH, which binds an incoming entity to a destination one on an INTERSECTION of those unioned sets (`import-export/spec.md` -> Copy-mode identifier rebinding).
    A widened destination entity can therefore be intersected by two incoming records that share NOTHING with each other, which is why that binding is required to be INJECTIVE and cannot be treated as a partition of the incoming records.
    `## EssenceDefinition` is unaffected — a world essence carries no source link at all.
    - a WORLD ESSENCE carries `id`, `name`, `icon`, `colorToken` and `description`, and no source link, because an essence has no source item.

    ABSENCE IS PART OF THAT SCHEMA: a field the elected identity does not carry is not minted, and the migration DELETES it from the in-system record too, so the two copies agree on absence as well as on value.
    NO BEHAVIOUR FIELD IS EVER ON AN ENTITY: behaviour lives on the membership record and, when a GM authors one, on the world defaults.

    `fabricate.worldVocabulary` is not among the three keys, and since it is registered that is a SETTLED BOUNDARY rather than a not-yet.
    This table enumerates the three SCOPED-ENTITY layers and the World Vocabulary is not one of them (requirement 12, and `## World Vocabulary`); it is a fourth world setting of the same registration shape, modelled in its own section.
14. **The three keys are SEPARATE ON PURPOSE, and the reason is seededness independence rather than write amplification.**
    `isSeeded()` is the predicate that makes a destructive prune decidable (requirement 16), and on a SHARED key it cannot be honest per entity type: a store writes the whole object, so one entity type's first write persists the others as empty and converts an UNKNOWN basis into a real, empty, PRUNABLE one in a single keystroke.
    `## CharacterLibraries` requirement 1 shares one key for two libraries only so that a fourth near-identical persistence shell is not written, and a parameterized store factory removes that reason; it survives that hazard only because its legacy in-system half still vouches for the ids, which three entity types whose references reach recipe ingredients, results, salvage, gathering drop rows, tool links and essence source components would not.

    Three keys REDUCE but do not REMOVE the clobber window: separate keys are separate `Setting` documents and cannot lose each other's update, but the INTRA-key window is unchanged — a whole scope value is read-modify-written per edit, and Foundry offers no per-key merge and no compare-and-set — so it is mitigated only by publishing the cache BEFORE awaiting the write, within one client.
    The accepted cost, as `## CharacterLibraries` requirement 3 states its own: three keys are three non-atomic writes, so a partially-migrated corpus becomes observable where one key made it impossible.
    That is accepted because each entity type's union read and Valid Id Basis are independently valid in every interleaving.

    Each store READS RAW, records key presence, THEN normalizes; answers `isSeeded(subKey)` over the NAMED RAW sub-keys `entities` / `defaults` / `membership`, because Foundry synthesizes a document for an unwritten key and offers no value-level presence answer; publishes its cache BEFORE awaiting the write; never THROWS from a load, degrading an unreadable or malformed setting to an unknown basis rather than taking the module down; and never gates persistence on validity, because a GM authors incrementally.
    Each publishes exactly ONE normalized corpus and replaces it WHOLESALE, never mutating it in place.

    **WHOLESALE REPLACEMENT IS A CONTRACT, NOT AN IMPLEMENTATION DETAIL, AND THE MEMO IS WHY.**
    The resolved-union memo keys on the corpus OBJECT — not on `entities`, not on any other one of its arrays, and never on a system id, which would alias a deleted-and-recreated system, alias across manager instances, and alias two copy-imported systems that deliberately share ids.
    Keying on one array would leave the memo warm whenever an edit replaced a DIFFERENT array, so the corpus object is the only invalidation signal there is and an in-place edit to it would serve a stale union forever.
    That is what lets world scope mint NO revision counter of its own: a replicated write publishes a new corpus object and invalidates by identity.
    The memo's second key is the system's own in-system array, guarded by the `(revision, length)` pair the definition-index invalidation rule already defines, so the existing in-place-mutation obligations cover the system half unchanged.
    BOTH KEYS ARE REQUIRED: a world-only key serves a stale union after an in-place edit to the system's array, and a system-only key serves a stale union after a replicated world write.
15. **THERE ARE TWO UNIONS AND THEY ARE NOT THE SAME UNION.**

    The **READ** union answers what a system's entity list IS: the world entities whose membership record for that system is PRESENT, resolved through requirements 1-8, unioned with that system's surviving in-system array, WORLD WINNING on an id collision **FIELD BY FIELD**.
    It is MEMBERSHIP-FILTERED and returns RESOLVED values, never raw world entities.

    **FIELD BY FIELD, NOT RECORD BY RECORD, and the distinction is what makes the union correct for a migrated world.**
    The collision branch merges the surviving in-system record UNDER the world entity and the resolved sections: the in-system record supplies every field no world layer owns — `essences`, `salvage`, `difficulty` and `complications` on a component; `componentId`, `label`, `requirement`, `prerequisites`, `bonus` and `checkBreakable` on a tool — and the world layer still wins every field it authors.
    Replacing the record instead would drop those fields from EVERY component the union returns, because after `1.30.0` the in-system record and the world entity share an id BY CONSTRUCTION.
    Two consequences of the merge are INTENDED as the TARGET contract and are stated so neither is later read as a defect: an AUTHORED EMPTY-STRING world `description` or `img` overwrites a populated in-system one, because the roster preserves an authored value verbatim and an authored empty string is a value; and the resolved `enabled` overwrites an in-system one on an essence or a tool, because the membership record is the intended source of it.
    **BOTH CLAUSES REMAIN SUSPENDED**, and both re-arm when the lifted identity fields are shed.
    The retirement of `## CraftingSystem` requirement 36's blanket form did NOT re-arm either, and the sub-heading below says which of the four clauses it did retire and which three it kept.
    The kept ones include that ABSENCE IS PART OF THE ANSWER: a lifted identity field the in-system record does not carry is DELETED from the merged row rather than supplied by the world layer.
    An unfiltered union would give every system every world entity and delete the membership model; a raw-entity union would hand back world defaults in place of a system's own overrides, bypassing the inherit map.

    The **BASIS** union answers which ids a reference may name without being pruned, and is deliberately NOT membership-filtered, because requirement 3 makes an absent membership record a REFUSAL and never a PRUNE: a reference to a world entity a system is not a member of must survive normalization and be refused at use.
    Filtering the basis by membership would convert that refusal into a silent, persisted deletion on the first normalize.

    A world entity with no membership record for system S is therefore ABSENT from S's read union and PRESENT in S's basis, and one function serving both cannot satisfy that pair.

    The READ union is BOUNDED by the migration and is not a permanent read-alias: migrations run on the ACTIVE GM alone, so every player and assistant GM spends at least one session reading settings that have not been written, and before the migration the in-system arrays ARE the corpus.

    **WHILE THE LIFTED FIELDS HAVE NOT BEEN SHED.**
    `## CraftingSystem` requirement 36 keeps each system's in-system `components` / `essenceDefinitions` / `tools` array LIVE AND AUTHORITATIVE for everything it still decides, and this requirement declares its world-wins precedence binding NOW.
    Both are true: the world-wins precedence above is the TARGET contract, and it is SUSPENDED rather than consumed for the duration.
    The two copies are known-EQUAL only at migration time, by construction — the migration writes the merged identity back onto every in-system record — and they diverge on the first post-migration identity edit on EITHER SIDE.
    **A WORLD-SCOPE IDENTITY WRITER HAS SHIPPED**, so divergence is now reachable in both directions: an in-system edit the world snapshot has not seen, or a world catalogue edit no crafting system reads.
    Clause 1a still resolves it in favour of the in-system record, so the writer's effect is confined to the catalogue's own screens and no craft changes.
    Without the clauses below, repointing a reader at this union would make the STALE snapshot beat the FRESH record and silently revert every identity edit made since `1.30.0`.
    **CLAUSE 1 WAS RETIRED AT ISSUE 1372 AND IS REPLACED BY CLAUSE 1a; CLAUSES 2, 3 AND 4 ARE KEPT** and retire with the shed, not with the read repointing that made them necessary.

    1. ~~**KEYS.** The read union answers every key the in-system record CARRIES from the in-system record.~~ **RETIRED.**
       Read as written it made the membership record's `inherit` map decide nothing at read time, which made every `Inheriting` pill and every `World default: …` line on the world-scope screens a false statement — see `## CraftingSystem` requirement 36.
       The half of it that was load-bearing survives as clause 1a, and the half that was wrong is stated so a reader meeting the old form elsewhere can see what replaced it.
    1a. **KEYS, BY SECTION.** The read union answers a section the membership record marks OVERRIDING from the in-system record, and a section it marks INHERITING from the WORLD DEFAULT, applied onto the shipped field names that section is spelled over.
       Every other key the in-system record carries — its identity, and every key that is not a section — is answered from that record, and the world layer supplies only the keys it does not carry.
       ABSENCE IS A VALUE: every lifted identity field the in-system record does not carry is DELETED from the merged row, so `'description' in row` is `false` for a record whose description the GM has cleared.
       Re-applying only the identity fields is NOT sufficient and is the specific error to avoid: the identity projection re-applies none of the behaviour keys, and `tags` on a component and `enabled` on an essence or a tool are emitted by the resolver UNCONDITIONALLY — so without the whole-record re-application a GM-disabled tool reads back usable whether or not any scope authored anything.
       The identity projection supplies the DELETE key-set only.
       **A SECTION NAME AND ITS SHIPPED FIELD NAME ARE NOT ALWAYS THE SAME, AND THE PROJECTION IS PART OF THE CLAUSE.**
       Component `category` and tool `breakage` / `onBreak` are spelled identically at both scopes.
       An essence's two sections are not: `effectSource` is a block over `sourceComponentId`, `sourceItemUuid` and `associatedSystemItemId`, and `macro` is `propertyMacroUuid`.
       Without the projection an inherited essence section would sit on the merged row under a key no consumer reads, and this clause would be true of the union's SHAPE and false of every craft.
       **AN INHERITED SECTION IS ANSWERED WHOLE**, never per field, on requirement 2's own rule: an authored world `effectSource: {}` CLEARS all three source fields, and a world block authoring one of the three nulls the other two, because a system's own `sourceItemUuid` surviving beside a world `sourceComponentId` names two different Items.
       An UNAUTHORED world section applies nothing and the in-system value stands, which is exactly what the screen's `The world default is unset` note says; `null` is AUTHORED and does apply, because `null` is the shipped spelling of "no macro".
    2. **ORDER.** The union's row ORDER is the in-system array's order.
       The world roster is ordered by the migration's grouping — oldest contributing system first — while three resolution tiers are FIRST-WINS over array order: the first record per id, the first per name and lower-cased name, and the EARLIEST position per source reference.
       A roster-ordered union silently re-ranks all three.
       This clause is NOT dated to requirement 36 and did not move when the blanket form was retired: an inherit switch decides which LAYER answers a section, never which rows exist or in what order.
    3. **ROW SET.** The union's ROW SET is the in-system array's row set, and a duplicate id is PRESERVED rather than collapsed, so first-wins resolution keeps answering the record it answered before.
       The world layer contributes rows only after the shed; the retirement of the blanket form did not change this, for the same reason clause 2 gives.
       A world entity whose membership record outlives the deletion of its in-system record must NOT be resurrected by a read: the same delete disables the referencing recipes, so a resurrected row would appear beside its own disabled recipes.
       A keep-mode import can create the same membered-but-recordless pair with no deletion involved, and this rule covers it identically.
    4. **READ-TIME RE-DERIVATION.** World identity is re-derived from the in-system copy AT READ TIME, INSIDE the union, on every read.
       A one-shot boot-time pass does not hold: the component metadata refresh bound to the item-update hook rewrites `name`, `img` and `description` in place on the in-system record at any point in a session, so a pass that ran at boot leaves the world copy stale again minutes later — and dual-writing the world copy is unavailable, because the identity-writer set cannot be enumerated.
       Read-time re-derivation is free (the in-system record is already in hand at the merge), total (it is correct on a player client, with no write and no replication), and needs no GM gate.

    **THE DIVERGENCE IS ALSO REPORTED, AND THAT IS A DISCLOSURE OBLIGATION RATHER THAN A CORRECTNESS ONE.**
    Clauses 1 to 3 resolve every divergence in the safe direction whether or not it is reported; the report tells the GM where their own two copies of one identity no longer agree.
    It was written while every identity writer wrote the in-system copy, so it described one direction; since the world catalogue's entry editor shipped it covers BOTH, and the detector's behaviour is unchanged because it reports a divergence and never a direction.
    It runs once per session on the ACTIVE GM alone — not on every assistant — after the three scope stores load and before any manager is constructed, and it NAMES the diverged `(entity, field)` pairs rather than counting them.
    It is INFORMATIONAL: nothing is wrong, and nothing is changed by it.
    **Its scope is narrow, and the notice says so.**
    The detector covers the LIFTED IDENTITY fields alone and is blind to `tags`, `category`, `breakage`, `onBreak`, `repairRequirements` and `enabled`; widening it would change what the migration's own write-back deletes, in the same release as the migration.
16. **The VALID ID BASIS is `null` — prune nothing — only when NEITHER half can vouch for an id**, per entity type.
    The world half counts when `isSeeded("entities")`: the sub-key the id set is actually drawn from, never the aggregate no-argument form, which ORs across sub-keys and would report seeded on the strength of a sibling.
    The legacy half counts when the system's in-system array is NON-EMPTY, because an empty array is a legacy KEY rather than a legacy corpus — it vouches for nothing while licensing a full prune.
    The basis is the UNION of the two id sets, and `null` only when the store is unseeded AND the in-system array is empty.
    Deriving it from `isSeeded()` alone returns `null` on every unmigrated client for every system and silently disables every reference prune in the corpus; deriving it from the in-system array alone is the failure this contract exists to prevent.

    **THE FIRST GM-AUTHORED WORLD ENTITY FLIPS `isSeeded()`, AND THAT IS A BASIS INPUT.**
    The first writer that is not the migration means `isSeeded("entities")` can now become true on a world that has never been migrated: `worldScope.<type>.createEntity` persists the setting, and the write replicates to every client.
    Component import is the second such writer: the first registration it writes seeds `fabricate.componentScope` on a world the migration never wrote, and it flips `isSeeded("entities")` on the same terms.
    A publication install is the third: a publication-scoped import into a world whose `migrationVersion` is at or past `1.30.0` seeds any of the three scopes its incoming slice carries records for (`import-export/spec.md` -> World-scope entity merge on import), and it flips `isSeeded("entities")` on the same terms.
    The basis stays KNOWN-COMPLETE across that transition, and it is worth stating why rather than leaving a destructive-prune gate to be re-derived.
    The basis is the UNION of the world set with the system's SURVIVING legacy array, so the moment the world half starts vouching the legacy half has not stopped: a world that authors one component still carries every in-system component it had, and both id sets are in the basis.
    The predicate is PER SUB-KEY, so a component write cannot vouch for essences or tools — each entity type has its own setting and its own `isSeeded("entities")`.
    What a GM cannot do is empty the basis by authoring into it.

    **NO CONSUMER MAY DEFAULT THE BASIS TO AN EMPTY SET.**
    That is the same defect as an omitted argument, and it re-arms exactly the failure the basis exists to prevent.
    The rule binds every destructive pass, including the ones that BYPASS the crafting-system normalizer — a mutation-time path that rebuilds an in-system-only basis of its own is the shape this has already been got wrong in once.
    The same rule governs each CATEGORY VOCABULARY: an icon map or category tree is pruned against its own vocabulary only when that vocabulary is a known-complete basis, because a normalizer that is a whitelist rebuild makes an ungated prune permanent on the next save.
    Each icon map and tree is gated by ITS OWN vocabulary — `componentCategoryIcons` and `componentCategoryTree` against `componentCategories`, `categoryIcons` and `categoryTree` against `categories` — and never by the other's, on `## CraftingSystem` requirement 6b's prohibition against merging or aliasing the two.

    **A BASIS MUST BE DERIVED FROM THE SAME RECORD THE PRUNE WILL RUN OVER**, and this clause is stated because the failure it names is invisible to a coverage census.
    A census counts CALL SITES, so a defect that keeps the derivation call and degrades only its ARGUMENT — deriving the basis from a stale copy of the record, from a sibling entity type's array, or from a legacy alias the pass does not prune — passes every site-counting check while handing a real prune a basis that does not describe its own subject.
    Today that is latent rather than live for the three entity id sets, because with a seeded store the answer is non-`null` whatever the legacy argument was and the sole consumer is a `null` test; it becomes REAL the moment a consumer reads the id set itself rather than only its known/unknown state.
    The change that first does so OWNS the behavioural coverage for it: a test that pins the prune's OUTCOME under a degraded argument, not a test that the derivation was called.

    **AN UNKNOWN WORLD HALF MUST ANSWER THE SURVIVING IN-SYSTEM ARRAY VERBATIM**, and VERBATIM is stronger than EQUAL.
    A read whose world half is absent, unloaded, unreadable or EMPTY, or whose system record carries no id, MUST answer that array ITSELF — the same object — and MUST NOT rebuild, filter, de-duplicate, trim-collapse or REALLOCATE it.
    Rebuilding is not equivalent, and the difference is measurable rather than stylistic: a union computed against a null corpus drops id-less entries, de-duplicates first-wins and collapses a whitespace-padded id against its trimmed twin, so a six-row in-system array comes back as two.
    Object IDENTITY is load-bearing beyond content, because the definition index and the recipe manager's signature guard are both keyed on the array itself: a copy is a permanent cache miss, and a rebuild counts a memo build on the overwhelming majority of worlds, which have written no world corpus at all.
    This is the basis rule applied to the READ: `null` means UNKNOWN, and UNKNOWN prunes nothing.

17. **Every distinct Essence and Tool id a crafting system holds has exactly one world entity and one `(entityId, systemId)` membership**, except an id registration reports `conflicting` — which the `1.36.0` migration names `ambiguous` for a Tool whose sources match two or more world entities — and that id stays UNREGISTERED, is reported, and is the only unregistered state allowed.
    The world entity owns identity; the membership owns enablement and overrides.
    Per row the planner (`src/systems/manager/worldScopeIdentityRegistration.js`) decides `registered` (entity and membership both present), `create` (a new entity under the row's own id), `adopt` (a membership joining the existing same-id entity) or `conflicting` with a `reason` of `sourceCollision`, `idCollision`, `retiredId` or `emptyOverride`; a membership that already exists without its entity yields the entity alone and keeps that membership verbatim.
    `CraftingSystemManager.save` plans registration for every system the repository write serialises — the whole corpus for the settings backend, including on `delete` — and writes `fabricate.essenceScope`, then `fabricate.toolScope`, then the systems, each only after the previous succeeded, so the GM UI, the manager and public APIs, `createSystem`/`updateSystem`, Item, pack and folder imports, plugin calls and CraftingSystem JSON import all obey it.
    Each scope store is read, planned and saved with no `await` between.
    It writes nothing when the plan is empty, when the store seam is absent, or when the persisted `migrationVersion` is below `1.36.0`, where the `1.36.0` migration owns reconciliation and the conflict warning stays silent.
    An unseeded scope is seeded by its first registration write, which only widens the Valid Id Basis of requirement 16.
    A rejected scope write reloads that store, removes what that call already registered in an earlier scope write, and throws a recoverable `WorldScopeRegistrationError` (`code: "worldWrite"`, the original error as `cause`) before any system write; a failed system write removes only what that call registered and rethrows.
    Removal re-reads each store at that moment and never restores a pre-call snapshot, withdraws a created entity only when no membership still names it, and throws `AggregateError` when it itself fails.
    `save` resolves to a registration receipt whose `compensate()` withdraws the same registrations later, which `toolSources.upsertTool`'s source-flag rollback calls so a Tool transaction it unwinds leaves no world entity or membership behind.
    `createSystem` and `updateSystem` restore the in-memory record they replaced when their first save throws, announcing the restore when that save had written a scope, and keep the persisted record after it resolved.
    A `conflicting` row never blocks the save: once the system write has succeeded the GM is warned, one toast per system, once per client session per `(systemId, entityType, rowId)`, naming at most five rows, with the full list and each row's reason in the console.
    The in-system arrays remain the read projection and are not pruned.

    17a.
    **Membership shape** (precedent `### Component scope` requirement 6a).
    A created entity carries the row's identity, a Tool's completed from its component as `### Tool scope` requirement 7 states.
    A created entity's membership inherits every section and carries the row's own `enabled`, plus for a Tool a copy of the row's `repairRequirements`.
    An adopted entity's membership is the `1.30.0` fully overriding shape, flipped back to inherit for each section whose world default is absent or whose world default, written through the read union's inherited-section writer, leaves the row's shipped fields unchanged; `effectSource` compares as its whole three-field block, `macro` against `propertyMacroUuid`, and `prerequisites` and `bonus` after their override normalization.
    This departs from the `1.30.0` shape and `### Essence scope` requirement 5 on purpose: those bind the migration, not registration.
    `createSystem(data, options)` and `updateSystem(id, updates, options)` accept `{ scopeMembershipSeeds }`, keyed by entity id for the system that call writes; a seed replaces only the membership shape of a `create` or `adopt` decision, with its `systemId` rewritten, and never registers a row decided `conflicting` by id, source or retired id.
    A seed stands in for the adopted-shape derivation, so a seeded Tool row is not refused for an `emptyOverride`: the incoming membership is what the payload authored.

### Component scope

**What the `1.30.0` migration writes here, and what it deliberately leaves UNAUTHORED.**
Each membership record carries its own system's `category` VERBATIM — that is an override, and `general` is a legitimate stored token there — and its own `tags`, with no `mutedTags`.

**The WORLD default `category` IS written, elected from the OLDEST contributing system**, and requirement 2's `general` prohibition binds that election directly: a world `category` is never the reserved bucket, because an absence-preserving world category that minted it would reset every inheriting system on the first resolve.
It is also declined outright whenever any member system left the section unauthored, because a membership record cannot express an empty `category` override — `coerceComponentSection` coerces `''` to absence, and an absent section under an `inherit: false` switch falls back to the world value by requirement 2 of `## Scoped Entity Definitions`.
`### Tool scope` declines `breakage` and `onBreak` on the same rule, for a related but not identical reason: those two are inexpressible as an empty override because they collide by NAME with the surviving in-system record, where `category`'s coercion forecloses it first.

**The WORLD `tags` are left UNAUTHORED, and for a DIFFERENT reason** that must not be conflated with the one above: requirement 3's tag merge is ADDITIVE with no inherit switch, so a world tag list is granted to EVERY member system at once whoever the donor is.
That hazard is independent of which system authored the list, which is why no donor rule can rescue it; requirement 3 therefore binds the world catalogue EDITOR rather than the migration.

**The WORLD `essences` map IS written too, since `1.32.0`**, elected from the OLDEST system still holding rules for the component as that system's own normalized map; an EMPTY donor map elects nothing, on the same absence-preserving rule.
Unlike `category`, whose membership switches the migration writes uniformly OFF, each membership record's `essences` switch is decided by EQUALITY: a system whose own map equals the elected one is marked inheriting, one that differs is marked overriding and carries its own map, and one with no in-system row left inherits — so resolution at migration time is unchanged by construction rather than by fixture.
The `1.30.0` pass applies the same rule to the records it writes, so a fresh world and a long-migrated one converge; `destructive-changes-and-migrations/spec.md` -> Component Essence Sections states the pass.

1. The component sections are `category` and `essences`, with **two independent inherit switches** — `category` since `1.30.0`, `essences` since `1.32.0`.
   The second section was added because the world catalogue's essence values were being written into per-system rules that no world screen reads, so a GM's world edit persisted nowhere visible; the world record now carries the values, and every system that has rules for the component follows them unless it overrides.
   A membership record's `inherit` map therefore carries those two and nothing else.
2. **`category` departs from the plain pattern on its INHERITING branch**: the world category wins IF AUTHORED, and otherwise the local value falls through.
   "Authored" is ABSENCE, not truthiness, and specifically not the `general` default `## Component` requirement 13 gives `Component.category`.
   The world default category is ABSENCE-PRESERVING and normalization MUST NOT emit `general` for an unauthored one: `general` is the reserved implicit component category that is always enabled, cannot be removed, and must never be persisted in `CraftingSystem.componentCategories` (`## CraftingSystem` requirement 6a).
   The failure this rule prevents is a RESET to `general` in every inheriting system on the first resolve, not a blank — a blank is unreachable, because an absent world category falls through to the local value.
   A world category the GM later deletes reaches the resolver as absence and takes that same path.
   The WORLD-scope deletion case is governed by `## World Vocabulary` requirement 7, which CLEARS the world default's `category` rather than reassigning it to `general` — forbidden here — so the resolver reaches absence and the local value falls through, exactly as this requirement already describes; `## CraftingSystem` requirement 6d governs the system-scope case.
   **The `general` prohibition binds an IMPORT-TIME write of a carried world default as well as the migration's election**, because the migration is no longer the only writer: an import carries world defaults elected in another world, and every constraint on them is RE-DECIDED against the DESTINATION's merged corpus rather than the corpus the value was elected in (`import-export/spec.md` -> World-default constraint re-check on import).
   An authored category is a token matched against `CraftingSystem.componentCategories`, so BOTH normalizers trim it and coerce a whitespace-only or non-string one to ABSENCE (requirement 11's shape-rule clause).
   That belongs at the normalizer and not on the inheriting branch: the overriding branch answers the stored value verbatim, so a rule stated only on the fallback path would let one system's `"  ingot  "` resolve to an unmatchable token while another's resolved trimmed.
   **The prohibition binds a THIRD writer: the world catalogue's own category PICKER**, which is a GM-facing control and therefore the enforcement point — the store writes a section value opaquely and the normalizer coerces SHAPE rather than reserved-token membership, so no layer below the picker can refuse the bucket.
   The picker refuses by the SHIPPED CASE-INSENSITIVE PREDICATE and never by string equality: `General` and ` GENERAL ` are the same category downstream, so a `!== 'general'` implementation lets both through, the resolver treats either as authored, and every inheriting system resets on the next read.
   **That failure is REACHABLE AT READ TIME rather than latent.** Under the retired blanket form of `## Scoped Entity Definitions` requirement 15 clause 1 an inheriting section resolved from the in-system record anyway, so a world `general` was inert; clause 1a makes it apply.

   2a.
   **`essences` IS A PLAIN-PATTERN SECTION**: a map `essenceId -> quantity` over the WORLD essence catalogue's ids, with no helper of its own on either branch.
   Its SHAPE rule is stated once at the normalizer, on requirement 11's shape-rule clause, and binds both records: ids are trimmed, only POSITIVE finite quantities are kept, and a non-object normalizes to ABSENCE.
   **AN EMPTY MAP IS A VALUE, NOT ABSENCE.** `{}` is an authored "this component carries no essences", which an inheriting system takes whole rather than keeping its own — the reading `### Essence scope` gives `effectSource: {}` — and only a non-object is the world saying nothing, under which an inheriting system keeps its own map.
   The section is spelled over the shipped in-system `Component.essences` map, so the read union's writer for it is an assignment of a COPY of the world map onto the merged row, and an OVERRIDING system resolves its own in-system row — the membership record's stored block is the dormant copy `## Scoped Entity Definitions` requirement 15 describes, exactly as it is for `category`.
   A world map is NOT narrowed to the ids a given system holds: which of the world catalogue's essences a system holds is that system's own concern at read time, and its readers already ignore an id it does not hold.
   **THE WRITERS ARE THE GENERIC SECTION VERBS AND NO NEW ONE**: the world Component entry's essence editor and the world catalogue's bulk `Essence values` group write the world map through `updateWorldDefaultSection`, replacing it whole, and the system rules editor's inherit choice flips the switch through `setSectionInherited`, seeding the record's dormant block from the world map when it goes off.
   The per-system rules write the world panel used before this section existed (`bulkEditRules`) is kept for system-scope surfaces and is SUPERSEDED as the world panel's route.
   **A SYSTEM-SCOPE ESSENCE WRITE IS AN OVERRIDE**, and this replaces the earlier reading under which such a write was simply shadowed until a GM found the switch.
   Every system-scope writer of the map — the Component Studio's bulk `Essence values` axis, `bulkEditRules`, and the single-component update — flips the pair's `inherit.essences` to `false` FIRST and writes the values second, on the same flag-before-values order the rules editor's own inherit choice uses, so what the GM staged is what the system resolves.
   The flag write is per PAIR rather than per batch, so a refused one costs that pair its ESSENCE axis alone and leaves every other staged axis, and the rest of the cohort, to land; a refused world-setting write REJECTS rather than answering `false`, so the stop catches as well as testing the answer.
   The count of refused pairs is reported to the caller alongside the updated count, because they answer different questions and neither is derivable from the other.
   **A FLAG WRITE THAT LANDS AHEAD OF A VALUE WRITE THAT THEN FAILS IS ROLLED BACK TO THE RECORD'S PRE-STATE, NOT MERELY TO THE FIELD IT MOVED**.
   The flip is a durable, replicated world-setting write made BEFORE the values, so leaving it standing over a failed write would opt those pairs out of every later world edit while the GM is told the write failed.
   Moving the switch OFF has a SECOND effect — it seeds the membership record's own block from the world map when the record carried none — and moving it back ON does not undo that half, so a switch-only compensation leaves a retained dormant override the pre-state did not have.
   The restored switch reads as inheriting again through an explicit `true` where the pre-state commonly had the key absent; every reader tests `!== false`, so the two are one state.
   Nothing resolves that block, so the state reads as repaired; but a later genuine flip-off RESTORES a retained block rather than re-seeding, so the system would silently start from the map as it stood at the failed save rather than as the world has it now.
   The compensation therefore also removes a block the flip itself seeded, and the writer records, per flipped pair, whether it seeded — a fact the corpus can no longer answer once the block exists.
   **AND THE COMPENSATED REGION IS THE WRITE, NEVER THE REPUBLISH THAT FOLLOWS IT.**
   A rollback is correct only while "the values did not land" is true, so a projection rebuild after a successful write must not reach it: doing so re-shadows a map the GM authored and is durably on disk, and reports the write as failed.
   A cohort written in more than one pass orders them so that no pass a rollback would undo is persisted before a pass that may throw.
   A pair with no membership record is written unchanged, because nothing shadows a component the world corpus does not hold for that system.
   **AND THE FLIP FIRES ONLY WHERE THE WRITE WOULD IN FACT BE SHADOWED**: a pair that inherits a world section the world record never AUTHORED already resolves its own row, so nothing shadows the write and no switch moves.
   Flipping there would opt the pair out of a world default it has not yet received, and the rules editor withholds the inherit offer in exactly that state, so the GM could neither see nor reverse it.
   The test is the READ UNION'S OWN, in full: a row whose id is absent from the world entity ROSTER is passed through untouched by the union whatever its membership record and world default say, so nothing masks a write there either and no switch moves for it.
   **A SAVE THAT MERELY RESTATES THE EDITOR'S OWN SEED WRITES NO MAP AT ALL**, and that exemption is what protects authored data: a component editor sends the section on every save whether or not the GM touched the card, so turning an untouched save into an override would flip a switch nobody touched and overwrite the system's dormant own map — which is exactly what an inheriting system falls back to if the world section is later cleared.
   **THE COMPARISON IS AGAINST THE BASELINE THE EDITOR WAS SEEDED FROM, STATED BY THE CALLER, AND NOT AGAINST AN ASSUMPTION**.
   Comparing against what the system resolves is sound only for an editor seeded from the read union; a caller seeded from anything else states its own baseline, and a caller that states none is taken to have been seeded from the read union.
   **NO SHIPPED WRITER RELIES ON THAT FALLBACK ANY LONGER**: both component editors state their own baseline, and the fallback is kept for a caller that has none rather than as a standing claim about any of them.
   It was the in-page rules editor the fallback was written for, and the claim was true of it only while the item card's essence run WAS the read union's answer — a premise a change to the PROJECTION falsified without touching the rule, which is the shape an assumption at a distance always fails in.
   **THE BASELINE IS A FACT ABOUT THE RENDER, SO IT IS CAPTURED WHERE THE ROWS WERE DRAWN AND TRAVELS WITH THEM**.
   Re-deriving it when the save runs reads the record as it is THEN, and an editor window registers no hooks: a replicated world-scope write landing while it is open moves the baseline out from under the rows the GM is looking at, so an untouched save differs from it and is read as an authored override.
   A draft that carries its own baseline is believed over anything the caller re-derives, and the same holds for the carried entries below.
   Both shipped editors state their baseline this way — the standalone editor from the rows its root drew, the in-page rules editor from the rows it rendered — so no shipped writer relies on the re-derived fallback; the in-page editor reads its rendered rows at save time rather than snapshotting them when the draft is seeded, so a world-scope QUANTITY change landing while it is open can still move that baseline under standing rows — a narrow, two-GM window recorded on the follow-up issue rather than closed here.
   **AND AN EDITOR'S ROUND TRIP MUST NOT NARROW THE MAP.**
   Since a world map is not narrowed to the ids a given system holds, an editor whose rows come from that system's essence roster carries every id outside it FORWARD in the write instead of dropping it; such an id is carried rather than offered, because the system has no name, icon or control for it.
   **WHICH BINDS THE PROJECTION THE EDITOR IS SEEDED FROM, NOT ONLY THE EDITOR**.
   The GM component card carries TWO essence runs and they answer different questions: the whole resolved map, which is what an editor opened on that card is seeded from, and the DRAWN run — the same map through the shared chip model, in the order of the roster the site states (the system's own definitions on a system-scope surface), with nothing for an id the system's roster cannot name.
   Narrowing the seed makes the carried set EMPTY by construction, because the carried ids are exactly those the rendered rows do not cover; the editor then has no row, no carry and no way back into the write for them, and the next save drops them durably.
   The row, the inspector and the browser's essence filter read the drawn run — `ui-world-scope`'s one-function rule for chips and filter — and nothing that SEEDS an editor may.
   What an in-system row may finally HOLD is still `## CraftingSystem`'s own roster rule, enforced at the in-system normalizer.
   The projection publishes, per entry, the world map as `defaults.essences` and `inheritCounts.essences`, and per system row `inherited.essences` and `resolvedEssences` — the map that system resolves, a read fact named so that no world editor writes it back.
   **EVERY GM READ OF A COMPONENT'S ESSENCES DRAWS THE RESOLVED MAP, NOT THE PERSISTED ROW**.
   The authoring accessor answers the persisted in-system record by design — a merged row would be offered for editing that no writer can save back — so each reader overlays the read union's answer onto the essence map alone, exactly as the world essence COLOUR is overlaid onto the essence definitions.
   That binds the system rules list and its inspector, the essence library's per-essence component usage count and roster, the world Essence Catalogue's own reference figure, and the essence delete confirmation's impact statement — a destructive path, where reading the persisted row let a GM delete an essence components still resolve.
   **AND THE ESSENCE DELETE'S CASCADE IS AN OVERRIDE, ON THE SAME RULE AS EVERY OTHER SYSTEM-SCOPE ESSENCE WRITE**.
   A delete is a write, and its component half strips the essence from the system's own rows — which an inheriting pair does not resolve, so the strip changed nothing the GM was told it would and the row went on drawing a chip for an id no editor could clear.
   Each pair the delete AFFECTS — one whose RESOLVED map carries a deleted id — that inherits an authored world map is therefore flipped to override before the strip, and its row is first seeded from the map that pair resolved, so the essences the delete does not name survive it.
   The WORLD map is untouched: the delete is scoped to one system, and every other system keeps the essence exactly as the GM left it.
   A pair whose flag write is REFUSED still inherits and keeps the essence; that is reported rather than allowed to block the delete, because refusing the whole delete over one setting write would leave a definition the GM asked to remove in place.
   It binds ONE accessor rather than a read per consumer: two surfaces over one conceptual value reading different fields is the defect this states away, and it has already been found twice.
   Without it the list contradicts its own editor and every engine reader the moment a world map is edited, which after the `1.32.0` election is every component in a one-system world.
3. **`tags` is ADDITIVE and is not a section**: the effective set is the world tags MINUS the record's muted list, PLUS the record's own tags.
   There is no inherit switch on this path at all, because muting is per tag and one per-section switch cannot express it.
   The record's muted list is `mutedTags`; both it and `tags` normalize to trimmed, de-duplicated, order-preserving labels, and an authored EMPTY list normalizes to ABSENT on the `complications` doctrine (`## Component` requirement 20), because it carries no meaning distinct from absence.
   **Per-tag muting is written through `setMutedTags`, which the COMPONENT family alone publishes.** Its absence on the essence and tool families is `taggable: false` on their write descriptors — a per-type capability flag — and is NOT requirement 4's structural `enabled` reasoning; conflating the two would suggest a later lane could add muting to a tool by relaxing a structural rule, when what it would actually need is a tag model those types do not have.
   **NO SCREEN CALLS IT.** The leg refuses silently for a non-member — it returns `false` with no membership record — and after the prototype-parity rebuild nothing in `src/` invokes it at all, so a stored `mutedTags` list can be READ BACK and DISPLAYED but reaches the corpus only through the `1.30.0` migration, an import, or a hand edit.
   The screens' side of that is `ui-world-scope/spec.md` `## GM World Component Screens` requirement 5.
   **A world tag list is stated WITH ITS MEMBER COUNT before the write lands**, which is what binds the world catalogue EDITOR rather than the migration: the merge is granted to every member system at once, so the reach is the fact a GM is deciding on.
   **THE ADDITIVE MERGE STAYS RESOLVER-ONLY.**
   `## Scoped Entity Definitions` requirement 15 clause 1a switches SECTIONS, and `tags` is not one — it carries no inherited-section writer and the in-system normalizer emits it unconditionally — so the union's trailing in-system re-spread discards the resolver's answer.
   Routing it through the union is deferred, and the reason is not effort: the resolver's system half is the MEMBERSHIP record's migration-time `tags` copy while the in-system record's own `tags` is edited live, so routing it today would revert every member system's live tag list to its migration-time state on the first read.
   It becomes routable once the live in-system `tags` is the system half.
4. **A component membership record carries NO `enabled` flag**, and the component path exposes no enable/disable API.
   Component membership is binary — present or absent.
   Essence enabling toggles effect transfer and macros and tool enabling evokes a drained leyline or a seasonal workshop; component enabling serves no purpose and is deliberately not implemented, and an `enabled` key in adversarial or hand-edited input is DROPPED by the component normalizer rather than carried.
5. **REMOVING A COMPONENT FROM A SYSTEM IS TWO DELETIONS, AND THE IN-SYSTEM ONE IS A REFERENCE-REPAIRING CASCADE**.
   The membership record's deletion is the fact of leaving; the in-system record's deletion is what the system is actually left with, and the two are composed under the family's one `removeFromSystem` key because deleting the membership record alone leaves an in-system record requirement 15's read union pushes through unchanged.
   The in-system half runs the SANCTIONED DELETE the system's own component list runs — remove the components, repair every reference to them, persist once — so it rewrites every recipe in that system naming the id, disables the ones left without a usable ingredient set or result, clears essence source links pointing at it, cleans up its salvage runs and reconciles alchemy signatures, and it leaves each Crafting Action material option naming the id unrewritten, as a blocking `iterativeUnknownMaterial` (`destructive-changes-and-migrations` § Delete Component and Action Materials).
   **"REMOVE FROM THIS SYSTEM" AND "DELETE THIS SYSTEM'S COMPONENT" THEREFORE LEAVE THE SAME SYSTEM BEHIND**, and the WORLD entity is the whole of the difference: it survives one and not the other.
   **THIS IS NOT IN TENSION WITH REQUIREMENT 3 OF `## Scoped Entity Definitions`, AND THE DISTINCTION IS WORTH STATING BECAUSE THE TWO READ ALIKE.**
   That requirement's "absence is a REFUSAL at use, never a prune" governs NORMALIZATION — a reference surviving a load must not be silently deleted by it, which is why a **Valid Id Basis** is not membership-filtered.
   This requirement governs a GM'S DELIBERATE, ARMED WRITE, where a rewrite is the point rather than a side effect; nothing here licenses a normalizer to prune.
   **A SYSTEM MANAGER THAT CANNOT RUN THE CASCADE REFUSES THE WHOLE REMOVAL RATHER THAN HALF OF IT**, on the tool family's precedent for the mirror verb: the capability is checked BEFORE either half is touched, and neither half is written when it is absent.
   The asymmetry is sharper here than on the add path — deleting the membership record and then failing the in-system one leaves the component RESOLVING in a system the GM has removed it from, with the world layer no longer consulted, which is the exact state the composition exists to prevent.
   **THE ORDER IS THE COMPENSATION, AND THERE IS NO ROLLBACK**.
   The two partial states are not symmetric: the in-system row gone with the membership record left is INERT — the read union iterates the in-system array and draws nothing, the component is absent from the system, which is what the GM asked for, and an add over an inert membership reuses the record — while the membership record gone with the row left is the ghost above.
   So the in-system delete runs FIRST and the membership write SECOND: a throw from the first half has written no membership at all, a throw from the second can only leave the inert half, and neither window reaches the ghost.
   The world catalogue counts no inert membership as a member (`ui-world-scope/spec.md` `## GM World Component Screens` requirement 12), and the `1.37.0` migration seeded the row of every such record a world held when it upgraded, a torn removal's included, which a GM repeats by removing the component again (`destructive-changes-and-migrations/spec.md` § Component Row Reconciliation).
   **THE SANCTIONED DELETE REMOVES THE MEMBERSHIP TOO.** `deleteComponentSet` deletes this system's membership record for each removed id after the crafting-system write lands, only for records whose row the persisted `craftingSystems` setting no longer holds; an unreadable setting prunes nothing.
   A failed membership write is logged, never thrown, reloads the scope store, and leaves only the inert membership.
   On the composed `removeFromSystem` path the family's own membership delete is then a no-op on success and the repair on a failed prune.
   A rollback was not written because it could not have been written correctly, for two measured reasons: the family publishes no verb that writes a removed membership record BACK with its per-section overrides intact — `removeFromSystem` deletes the record and its overrides, and `addToSystem` mints a fresh `inherit: {}` one, so restoring through it would answer a failed removal by discarding every override the GM authored — and the two failure windows cannot be told apart from the store, because the sanctioned delete mutates the live system object BEFORE it persists, so the row reads gone after a throw on either side of the persist.
   **THE VERB ANSWERS "DID ANYTHING CHANGE", NOT "DID IT SUCCEED".** A failure is caught, reported through a notification and answered rather than thrown, so a bulk apply continues through its remaining pairs; the answer is `true` whenever the in-system row is gone, because the projection is republished on that answer and a failure that left the row gone must still move the screen, and `false` when nothing was written at all, which spends no re-projection.
   The notification says the removal did not COMPLETE rather than that it failed, because a throw from the second half leaves the row really gone and a throw from the first leaves memory and the setting disagreeing, so "was not removed" would be a fresh false statement in two of the three outcomes — and the lang key carries the same wording for the same reason.
   Still open, and still the tool family's follow-up: the tool family's `removeFromSystem` is the generic verb and has neither the cascade nor the ordering, and no verb here can report a compensation that itself fails.
   **AND THE ADD PATH ROLLS BACK THE RECORD IT WROTE.** A seed refused for a duplicate source reference removes the membership record THIS CALL wrote and reports `false`; a record authored earlier is left alone, so an unrelated collision cannot delete a GM's own membership.
   The refusal is reported rather than thrown, so a bulk apply continues through its remaining pairs.
6. Every component-import path — single item, compendium pack, folder, the folder-mapping commit, the Compendium Directory action and `addItemFromUuid` — registers the component as a World Component the target system holds: a world entity carrying the component's identity and source link, and a membership record for `(component, system)`.
   The in-system record's id is the world entity's id.
   An Item embedded in an actor registers nothing, and an unresolvable uuid that addresses an embedded document registers nothing either.
   Two records share a source when their source references intersect, and a pack Item's uuid is compared without its document-type segment, so the type-less spelling earlier bulk imports stored matches the document's own.
   An id match alone binds nothing: a component whose id a world entity carries without sharing its source is left unregistered, because ids are not globally unique.
   6a.
   The membership record inherits every section, with two exceptions that apply only against a world default the World Component already carries: a record created for a component the system already held never changes what that component resolves, and a category the same run's folder mapping staged is kept rather than replaced by the world's.
   For a component the system already held, each section the world default authors with a value different from the in-system record's is written as an override carrying the record's own value: `category` verbatim, and `essences` wherever the two normalized maps differ.
   For a record the run added, a category other than the reserved `general` that differs from an authored world category is written as an override, and every other section inherits, as it does for a component added from the catalogue.
   A World Component the import itself creates carries no world default, so its record inherits every section and resolves the in-system record's own values until a world default is authored.
   6b.
   An imported Item that shares a source reference, other than a compendium source that does not resolve, with an existing World Component makes the target system adopt that World Component: the new in-system record takes the entity's id and no second entity is created.
   The new record keeps the identity the import read from its Item and the entity keeps its stored one, so the two can differ from the start; `## Scoped Entity Definitions` requirement 15 answers the in-system record's and names the pair in its drift report.
   The match is made before the new record's id is minted and takes the first sharing entity in roster order.
   It reads the World Component's stored source link, which is not refreshed when a system re-points its own record.
   Where the target system already holds a record under that id, nothing is written at world scope.
   6c.
   A component the import finds already present with no World Component gains one, created from the in-system record.
   6d.
   The exception to 6c is a component whose source reference a World Component under a different id already shares: it is left unregistered, because binding it would re-key a component that recipes, salvage results, gathering drop rows, tool links and owned-item identity flags may name, and an import re-keys nothing.
   Its recovery is to delete the other World Component where no system holds it, then import again.
   An import does not leave a new record unregistered through such a source when the World Component claiming it is already flushed, because it withholds that alias there.

### Essence scope

1. The essence sections are `effectSource` and `macro`, with **two independent inherit switches**.
   They are two sections rather than one because a system may reasonably take the world's active-effect source and author its own property macro, or the reverse.
   Neither name is new behaviour: `effectSource` is the essence's source reference — the shipped `sourceComponentId` and its `associatedSystemItemId` / `sourceItemUuid` aliases (`## EssenceDefinition` requirements 1-4), whose resolved item is the template whose active effects transfer — and `macro` is the shipped `propertyMacroUuid` (`## EssenceDefinition` requirement 9).
   The section names are the TARGET names; mapping the shipped keys onto them is the migration's work.
2. `enabled` KEEPS its shipped meaning verbatim: it gates essence-carried **behaviour** and never essence **arithmetic** (`## EssenceDefinition` requirements 7-8).
   A disabled essence still matches, accumulates and is consumed exactly as before, because a mid-session toggle must not change what an already-held item is worth; what it withholds is what the essence carries ONTO a result, so neither its property macro nor its active-effect transfer runs.
3. `enabled` defaults to TRUE on a record that authored none, matching `## EssenceDefinition` requirement 6.
4. **Disabled is not absent.**
   A disabled essence is a MEMBER that is off and keeps its overrides; removing it from the system deletes the membership record and its overrides with it.
5. **`effectSource` IS A LIVE PARENT, and `### Tool scope` requirement 2's seeding is not the precedent for it.**
   This is settled here rather than deferred, because leaving it open would let the migration decide it by accident, and the two are close enough to be confused: both target names cover a shipped field that today names an IN-SYSTEM reference.
   They differ on three counts, and each on its own is decisive.

   **The unit of the answer.**
   `repairRequirements` is an authored STRUCTURE a system is expected to edit after adoption, and there is no state in which a system says "I have edited the world's copy" — so it is copied once and diverges.
   `effectSource` is a single reference under its own inherit switch: a system that wants its own source turns the switch off and authors one, which is the whole of requirement 1's `### Section Inheritance` contract and needs no seed.

   **The failure mode of a dangling reference.**
   An unresolvable essence source is ALREADY a first-class, non-destructive state — `## EssenceDefinition` requirement 4 retains the stored source evidence so the GM sees a stale-but-readable source — so a world value that resolves to nothing in one member system degrades exactly as an in-system one already does.
   A dangling repair ingredient group has no such rule and would silently change what a repair costs.

   **Addressability, which is where the constraint bites.**
   `repairRequirements` cannot be a live parent because an ingredient group names a QUANTITY OF EACH REFERENT IN A PARTICULAR SYSTEM, and a world value that resolved live would change what a repair costs in a system that never authored it.
   The referents themselves ARE world-addressable, and this is a correction of an earlier reading that said otherwise: THIS SECTION makes components a world entity, so a repair group naming world component ids is exactly as addressable as `effectSource`'s `sourceComponentId`.
   What world scope cannot promise is MEMBERSHIP — that every system inheriting the Tool has also adopted each named Component — which is the same constraint `destructive-changes-and-migrations/spec.md` already applies when it lifts a seed only where every referenced component is a world component every member system holds.
   `effectSource` escapes the live-parent objection for a different reason: it is a SINGLE reference rather than a costed set, so a system that resolves it to nothing degrades into the already-specified dangling-source state instead of quietly repricing a repair.

   **The binding constraint on EVERY WRITER, not only the migration:**
   a WORLD essence default's `effectSource` may name only a WORLD-ADDRESSABLE referent — a world component id or a document UUID — and MUST NOT carry a system-local component id.
   The `1.30.0` migration WRITES a world `effectSource` default, elected from the OLDEST contributing system, and this constraint is what decides whether it may: the donor's value is lifted only when EVERY reference it carries is world-addressable — a document UUID, or a component id in the world roster — and is DECLINED outright otherwise.
   Independently of that, `effectSource` is written onto EVERY membership record as an override with the switch OFF, world-addressable or not, and that write is UNCONDITIONAL: an absent section under an `inherit: false` switch falls back to the world value by requirement 2 of `## Scoped Entity Definitions`, so an absence-preserving write would silently hand a system that authored nothing the donor's source.
   An empty `{}` is a real overriding value every reader treats as "no source", which is what makes the unconditional write expressible here and not for `category` or for `### Tool scope`'s `breakage` and `onBreak`.
   `effectSource` and `macro` are NEW section names that collide with nothing on the in-system record, so writing them can never overwrite a live in-system block through requirement 15's read union — which is the property the other three lack, and why those take an every-member precondition on their world default instead of an unconditional membership write.
   So a non-world-addressable referent still reaches the system side exactly as this requirement mandates; what changes is that a world-addressable one ALSO seeds the world default.
   Essences group by trimmed `id` AT `1.30.0` and that pass re-keys none of them, so no essence reference is rewritten there and ITS re-key map carries no essence leg.
   **`1.34.0` DOES RE-KEY AN ESSENCE ID.**
   § Equivalent World Essence Merge merges world essences whose canonicalised `(name, macro, effectSource)` triples are equal, carries its OWN map in `fabricate.worldEssenceMergeMap` rather than a leg on the `1.30.0` one, and rewrites EVERY reference the re-key invalidates.
   So A WORLD ESSENCE ID IS OPAQUE AND MAY BE RETIRED — and once retired is never reissued, on that section's requirement 17 tombstone — and NO READER MAY TREAT IT AS A STABLE SLUG or derive anything from its spelling.
   A membership record that `1.34.0` RE-POINTS carries its previously-INHERITED sections as explicit OVERRIDES, because the re-key moves its world parent and an inherited section would otherwise resolve through a different one.
   The SECOND writer is `worldScope.essence.updateWorldDefaultSection`, and it writes OPAQUELY by design: requirement 11's section values are opaque to the store, and the normalizer coerces a section's SHAPE rather than its ADDRESSABILITY, so neither can enforce this.
   **The enforcement point is therefore the PICKER.**
   A world-defaults editor offers only world-addressable referents — it lists world components and document UUIDs, and it does not offer a system's own component list — because the layer below it accepts whatever it is handed.
   An essence whose shipped `sourceComponentId` names a component that did not itself become a world component therefore migrates its source onto the SYSTEM side, as an override with the switch off, and never onto the world default.
   Nothing further is needed for the membership case: a member system that is not a member of the referenced world component resolves the source, fails to resolve the component, and lands in `## EssenceDefinition` requirement 4's retained-evidence state — the REFUSAL requirement 15's basis union exists to preserve, never a prune.

   **The constraint binds an IMPORT-TIME write of a carried world default too, and is RE-DECIDED at the destination**.
   The migration is no longer the only writer of a world `effectSource`: an import carries one elected in ANOTHER world, whose component roster the destination does not share, so world-addressability is re-evaluated against the DESTINATION's MERGED roster rather than the corpus the value was elected in, and a section that fails is DECLINED and reported (`import-export/spec.md` -> World-default constraint re-check on import).
6. **Registration** (`## Scoped Entity Definitions` requirement 17): an essence row adopts the same-id world essence, and otherwise creates one under its own id.
   A row whose id is retired in `fabricate.worldEssenceMergeMap` is never created and is reported `conflicting`.
   Registration never matches an essence by name and never re-keys one.

### Tool scope

**What the `1.30.0` migration writes here, and the precondition on the two inherited sections.**
Each membership record carries its own system's `breakage`, `onBreak` and seeded `repairRequirements` verbatim, and all three ALSO take a WORLD default, elected from the OLDEST contributing system wherever the migration registry's constraints permit.
Since `1.31.0` it carries its own `prerequisites` and `bonus` too, unconditionally and with no world default elected for either — see requirement 1a.
**`breakage` and `onBreak` are DECLINED outright whenever any member system of the group left the section unauthored**, on the same rule `### Component scope` states for `category`, and the rule is stated here too rather than left to be inferred from there.
A membership record cannot express an EMPTY `breakage` or `onBreak` override, so a member that authored neither carries an ABSENT section, and an absent section under an `inherit: false` switch resolves to the WORLD value by requirement 2 of `## Scoped Entity Definitions` — which would hand that member the donor's breakage mode or on-break action.

**Why an empty override is inexpressible for these two, which is the fact the decline rests on.**
`breakage` and `onBreak` are spelled IDENTICALLY at world scope and on the shipped in-system `Tool` record.
An override of `{}` would therefore ERASE a live in-system block rather than mean "no breakage".
**THAT HAZARD IS LIVE AS OF ISSUE 1372 FOR AN INHERITING MEMBER, AND STILL DORMANT FOR AN OVERRIDING ONE.**
Requirement 15's clause 1a answers an INHERITING section from the world default and applies it onto the shipped field name, so a world `breakage: {}` DOES reach a live in-system block for a system whose switch is on — which is precisely what makes the every-live-member decline load-bearing rather than precautionary, and why it is kept rather than relaxed.
An OVERRIDING section is still answered by the in-system record, and that block is still where a GM's post-migration edits land.
The decline is what guarantees the transition is safe: the migration writes NO world default for a section any member left unauthored, so there is nothing for a later inherit switch to fall back INTO.
`### Essence scope`'s `effectSource` and `macro` escape all of this because they are NEW section names that collide with nothing on the in-system record, which is why requirement 5 there can mandate an UNCONDITIONAL write instead; `repairRequirements` escapes it because requirement 2 below answers it from the membership record alone.

1. There are FIVE tool world-default sections, FOUR of them inherited.
   `breakage`, `onBreak`, `prerequisites` and `bonus` are ordinary sections with their own inherit switches, and they are the shipped `Tool.breakage`, `Tool.onBreak`, `Tool.prerequisites` and `Tool.bonus` unchanged; `repairRequirements` is the fifth and is SEEDED rather than inherited.
   A tool membership record's `inherit` map therefore carries those four and nothing else, and a `repairRequirements` key in it is DROPPED by normalization because it is not a section the resolver reads through.

   1a.
   **`prerequisites` AND `bonus` JOINED AT `1.31.0`, AND THIS IS THE EXPLICIT AMENDMENT `## CraftingSystem` REQUIREMENT 36 DEMANDS**.
   The design treats a Tool's character gate and its check bonus as WORLD defaults a crafting system inherits and may override, not as per-system-only fields; the shipped model held them per system only, which is what left the world Tool entry with three tabs where the design has four and two rows missing from two separate card stacks.
   This requirement therefore adopts the design: both fields are world defaults a crafting system inherits and may override.

   **AN EMPTY OVERRIDE IS EXPRESSIBLE FOR BOTH, which is what separates them from `breakage` and `onBreak`.**
   `{enabled: false, ids: [], gateMode: "usability"}` and `{enabled: false, expression: ""}` are real values every reader treats as "no prerequisites" and "no bonus", exactly as `### Essence scope`'s `effectSource: {}` means "no source".
   A membership record can therefore SAY that its system requires nothing, so the every-live-member precondition the two older sections need does not apply to these two and the migration writes both UNCONDITIONALLY.

   **NO WORLD DEFAULT IS ELECTED FOR EITHER, on the unknowable-PROVENANCE rule requirement 5 already states for the world tool-breakage authority.**
   `Tool#toJSON` emits both keys on EVERY save, so a persisted `{enabled: false}` is the normalizer's mint and a GM's deliberate "nothing required" written identically, and the corpus cannot distinguish them.
   Electing one would state a choice nobody made, on every tool at once.
   The remedy is the one the migration registry already names for a declined section: author the world default directly, on the world Tool entry's Requirements tab.

   **AN ABSENT WORLD DEFAULT RESOLVES TO THE SHIPPED BEHAVIOUR, BY CONSTRUCTION.**
   The `1.31.0` migration records every existing `(tool, system)` pair's own in-system value as its override with the switch OFF, so the resolver answers that system's own data whether or not a world default is ever authored.
   A world that has not yet reached `1.30.0` gets the same corpus from that pass directly — `buildMembershipRecord` writes both sections and the overriding inherit map names both — and `1.31.0` then finds nothing to do, so the two upgrade orders converge.
   Like `breakage` and `onBreak`, the world layer for these two is SUSPENDED on requirement 15's read union while `## CraftingSystem` requirement 36 holds, because `Tool#toJSON` emits both keys and the in-system record decides every key it carries.
2. **`repairRequirements` is a SEED, not a live parent.**
   It is the shipped `Tool.repairRequirements` — the `flagBroken` repair recipe's ingredient groups — held at world scope as a starting point only.
   It is copied out of the world defaults ONCE, when a tool is added to a system, and then diverges freely; nothing re-reads it from the world afterwards, and a later world edit never reaches a system that has already been seeded.
   Resolution answers it from the MEMBERSHIP RECORD ALONE and never reads it back out of the world defaults, because a seeded value the system has since edited is the only truth about that system's repair recipe.
   Modelling it as an INHERITED section with a permanently-false switch would be a lie the UI would then have to hide, and it would be untrue on its own terms: a repair recipe prices a set of referents FOR ONE SYSTEM, and a live world value would change what a repair costs in a system that never authored it.
   That is a statement about COST and MEMBERSHIP, not about naming: a repair group may name world component ids, world essence ids and world tags, all of which world scope addresses (see `### Essence scope` requirement 5's addressability paragraph, which records the correction).
   The seed is a DEEP copy, so neither scope can reach into the other through a shared reference — the one exception to requirement 11's aliasing rule.
   A value structured cloning refuses degrades to a shallow copy rather than being dropped, because a seed that silently lost a repair recipe would be worse than one that shares a reference nothing structurally mutates.
   Seeding is NOT the default treatment for a section whose shipped field names an in-system reference: `### Essence scope` requirement 5 settles `effectSource` as a LIVE PARENT on the opposite side of the same question, and records what distinguishes the two.
   **The world default is AUTHORED through its own tool-family write action, never through the section writer.**
   `updateWorldDefaultSection` refuses every name outside the scope's declared sections and `repairRequirements` is deliberately not one of them, so routing the write through it returns `false` and stores nothing.
   The seed's WRITE path and its READ path are therefore deliberately asymmetric: the world holds it and a tool-family-only action writes it, while the membership record alone answers it.
   **THE WORLD TOOL ENTRY IS A CALLER OF IT, alongside import, migration and adoption**.
   The Breakage tab renders the SAME repair editor the system Tool rules editor mounts, over the WORLD component, essence and tag rosters, and routes its change to this action rather than to the section writer.
   It is offered only in the `flagBroken` on-break mode, which is the only mode a repair route means anything in, and it states its own reach: the seed is copied when a system ADOPTS the Tool, so an edit reaches the next system to adopt it and none that already has it.
   Currency is deliberately withheld there — units are world-wide but whether a cost is honoured is each system's `requirements.currency.enabled`, which a world default cannot state — so the editor is mounted with currency disabled and renders an imported cost read-only rather than offering a new one.
   An earlier round removed a `REPAIR MATERIALS` card from this screen and recorded the rule that a screen may not offer a write over data it has declared itself unable to show; that rule STANDS, and this surface satisfies it by SHOWING the groups rather than by stating a bare count and offering to clear them.

   **WHILE `## CraftingSystem` REQUIREMENT 36 HOLDS THE SEED IS TAKEN ONTO BOTH RECORDS, AND ONLY THE IN-SYSTEM COPY IS READ**.
   `Tool.repairRequirements` is a shipped in-system field, so a normalized in-system record always carries it — and requirement 15's KEYS clause answers every key the in-system record carries FROM that record.
   Measured: a membership record seeded with one repair group resolves to `[]` for a system whose in-system record carries the normalizer's empty array, so the membership seed alone is unreadable for the duration.
   The copy the GM then edits is the in-system one, through the Tool editor, which is where requirement 2's "diverges freely" actually happens.
   The membership copy is unchanged and remains the resolution source this requirement names; it becomes the READ one again when requirement 36 retires and the world layer re-takes precedence over the keys the in-system record carries.
3. `enabled` KEEPS its shipped meaning verbatim, and it is a HARD block rather than the essence's soft disable: a reference to a tool that does not resolve, or that resolves to a disabled tool, blocks the attempt with `TOOL_BLOCKED` (`## Tool` requirement 3).
   The two entities' meanings of one field name are deliberately different, and neither is derived from the other.

   3a.
   **The TOOL is the one scope that declares a WORLD MASTER SWITCH**, under requirement 7 of `## Scoped Entity Definitions`: its world defaults may carry `enabled`, and resolution answers `world.enabled && system.enabled`.
   What blocks is the RESOLVED value, so a world-disabled tool blocks with `TOOL_BLOCKED` in every member system exactly as an unadopted or system-disabled one does — the block reason does not distinguish them, because a player cannot act on the difference.
   The essence declares no such switch: its `enabled` is a soft disable of essence-carried BEHAVIOUR, and a world-wide veto over behaviour a GM cannot see in that scope's own screens would be a persisted field with no authoring surface.
   The component declares none because it has no enabled flag at any scope at all.
4. **The break mode is NOT a new field.**
   The world/system pair is `toolBreakage.authority` (`## CraftingSystem` requirement 21) carrying the same two tokens `toolSpecific` / `checkDriven`; the per-tool control under `checkDriven` stays `checkBreakable`.
   The prototype's `tool` / `check` / `immune` spellings are not introduced, and `immune` is a retired name.
   The governing rule is unchanged and gains exactly one clause: **SCOPE decides where authority is authored; AUTHORITY still decides WHETHER.**
5. **The WORLD tool-breakage authority is persisted by `fabricate.toolScope` ALONE and carries no per-system half.**
   The per-system override stays where `## CraftingSystem` requirement 21 puts it — on the crafting system — because a second per-system home would author one field at two scopes, which the Purpose above prohibits.
   It is ABSENCE-PRESERVING at world scope: an unauthored or unrecognized authority persists NO key rather than a minted `toolSpecific`, since a minted default is indistinguishable from a GM's deliberate choice.

   **AND THE WRITE HALF IS ABSENCE-PRESERVING TOO, which is what keeps inheritance from being a one-way door.**
   The world authority is authored through a tool-family-only world-scope action that writes the key for a recognized token and REMOVES it for anything else, so "no world authority" stays expressible on disk rather than only on first read.
   An action that minted `toolSpecific` on a clear would leave a GM who authored a world value with no way back to the unauthored state, and every absence-preserving system would go on inheriting a choice nobody made.
   It is STRUCTURALLY ABSENT on the component and essence write families rather than present and refusing, on the same rule this section's `setEnabled` states: a caller must not be able to conclude a write landed.

   **It became LIVE at `1.30.0`.**
   The crafting-system normalizer substituted `toolSpecific` for anything missing or unrecognised on EVERY normalize until that release, so every persisted system carried a concrete value and `system.toolBreakage.authority ?? world` could never fall through; the flip that makes it absence-preserving is what made this half reachable.
   The migration WRITES NO WORLD AUTHORITY and TOUCHES NO SYSTEM'S VALUE: it treats every system's existing `toolBreakage.authority` as AUTHORED rather than defaulted, because the corpus cannot distinguish the two and treating a defaulted `toolSpecific` as absent would silently hand every existing system whatever authority the world later acquires.
   The world authority therefore stays absent until a GM authors it, which means it is reachable only for a system whose override is cleared, or one created afterwards.
   **The FOUR non-Svelte effective-authority readers are routed through the resolver** — the shared breakage evaluator, both crafting-engine breakage decisions and the inventory listing builder's exhaustion projection — because a reader that re-defaults locally re-creates the unreachability at its own call site and makes the flip inert exactly there.
   They reach it through ONE shared seam, `effectiveToolBreakageAuthority` (`src/systems/toolBreakageAuthority.js`), which resolves the world value from the published tool scope store and delegates to this requirement's resolver; a second hand-rolled `?? "toolSpecific"` at any call site would re-create the defect the flip removes.
   The UI readers are NOT a pending obligation on the world tool-breakage editor: the manager's selected-system projection resolves the authority once and publishes it, so every manager surface that draws or gates on the authority reads that resolved value and none re-defaults locally.
   This is the same routing `## CraftingSystem` requirement 21a records; it is restated here only because this requirement previously assigned it forward, and the two must not disagree about the same readers.

   **THE WORLD AUTHORITY DOES NOT TRAVEL WITH AN IMPORT, IN EITHER DIRECTION**.
   An incoming one is DROPPED by the payload upcast and reported, rather than seeded into an unconfigured destination on the currency and travel precedent: because the migration writes none at all, that precedent would fire on essentially every import and hand a destination world an authority no GM there authored.
   The DESTINATION's own authority survives an import VERBATIM, which the merge secures by building from the store's persisted projection rather than from the three sub-keys — normalization rebuilds a scope's unrecognised keys from its raw argument, so the narrower base would erase it.
   The two halves are stated as a PAIR because forbidding the write says nothing about forbidding the erasure.

   The two inherited sections' every-member precondition, and the addressability rule the third rests on, likewise bind an IMPORT-TIME write of a carried world default and are RE-DECIDED against the destination's merged corpus (`import-export/spec.md` -> World-default constraint re-check on import).
6. **ADOPTING a world Tool into a crafting system is TWO writes while `## CraftingSystem` requirement 36 holds, and the IN-SYSTEM one is what makes the Tool exist there**.
   Requirement 15 clause 3 makes the read union's ROW SET the in-system array's row set — "the world layer contributes rows only after requirement 36 retires" — so a membership record written on its own names a Tool that NO reader can see: it is absent from the system's tool list, no recipe there can reference it, and the screen that offered to add it goes on offering.
   Adoption therefore writes the membership record AND creates the in-system `Tool` record, from the world entity's identity.
   The order is membership first, because that write owns the already-a-member rule; if the `Tool` record is then refused the membership record is REMOVED again, because a membership record with no in-system record is exactly the unreadable state above, while an in-system record with no membership record is an ordinary pre-migration Tool.
   An in-system record that already exists is NEVER rewritten: requirement 36 keeps it authoritative, and a migrated world's in-system record and world entity share an id by construction.

   **NO INHERITED SECTION IS COPIED ONTO THE RECORD IT CREATES.**
   The record adoption writes is IDENTITY plus the SEEDED `repairRequirements` of requirement 2, and nothing else.
   `breakage` and `onBreak` were copied while requirement 15's retired clause 1 answered every key the in-system record carried: a normalizer emits both UNCONDITIONALLY, so an identity-only record won that contest with a value nobody authored — measured, a Tool whose world default was 25 uses adopted as `Unlimited uses` on a row stating "Inherits world defaults" beside it.
   Clause 1a answers an INHERITING section from the world default instead, so the union makes that row's claim true and the copy no longer does; retaining it would leave an override-shaped value on a record whose every switch says `Inheriting`, invisible while they hold and wrong the first time one is flipped.
   WIDENING the copy to all four sections is the reading to avoid: a freshly adopted Tool inherits every section, so the only moment any of these values is read back is after a switch is turned OFF, and the UI seeds THAT from the resolved value at that moment (`ui-system-studio/spec.md` -> Tools Tab), which is current where an adoption-time copy is a snapshot.
   `repairRequirements` remains copied because it is NOT a section: the resolver never reads it back out of the world defaults, so no union can supply it and an adopted Tool without the copy would simply have no repair recipe.
   `enabled` is deliberately NOT copied either: requirement 3a's master switch is a VETO applied over the merged rows, and freezing one moment's answer into the crafting system would make a later world ENABLE read back as disabled forever.
7. **Registration** (`## Scoped Entity Definitions` requirement 17).
   A Tool row's source keys are its own source references, else those of the component its `componentId` names in the same system, compared without a pack Item's document-type segment and without embedded Item uuids; a Tool whose only references are embedded counts as source-less.
   The embedded test fails closed: a reference `foundry.utils.parseUuid` cannot read, or any reference when no parser is available, counts as embedded.
   Registration, the `1.36.0` migration, copy-mode import and `toolSources.upsertTool` read that one accessor (`toolRowReferences`), and a world Tool matches by its own references minus embedded Item uuids, so no two of them decide one row differently.
   A Tool row adopts the same-id world Tool when the two share a source or both are source-less.
   That departs from `destructive-changes-and-migrations/spec.md` -> World-Scope Entity Migration requirement 2 on purpose: Tool ids are minted with `randomID()`, so two source-less Tools share an id only by copying, and creating one is impossible while the id is taken.
   `toolSources.upsertTool` gives a new Tool the id of the single world Tool sharing its source, aliases included, before minting one, unless the system already holds a row under that id.
   Any other same-id world Tool — disjoint sources, or exactly one of the two source-less — leaves the row unregistered and reported `conflicting` (`idCollision`), and with no same-id world Tool, a different-id world Tool sharing a source does the same (`sourceCollision`, naming every match).
   A source-less Tool with no same-id world Tool gets its own world identity.
   A world Tool created for a row whose sources come only from its component carries those references, and the component's `name` and `img` where the row has none.
   A row leaving `breakage` or `onBreak` unauthored where the world default authors it stays unregistered, because no membership can express that empty override.

## World Vocabulary

### Purpose

Model the vocabularies a world authors ONCE and every crafting system draws from — component
categories, component tags and recipe categories — so that the same category is not authored
per system and left to drift.

TOP-LEVEL, and deliberately not a sub-section of `## Scoped Entity Definitions`.
Requirement 12 there states the World Vocabulary is a separate concern and NOT a fourth layer, and
`ui-world-scope/spec.md` records that folding the two together loses the boundary this file draws:
a scoped entity is a RECORD with an identity, world defaults and per-system membership, and a
vocabulary is a set of VALUES those records take.

### Requirements

1. **The World Vocabulary holds three independent vocabularies** — component categories, component
   tags and recipe categories — never merged with one another, aliased or cross-populated.
2. **It is persisted as ONE world setting**, `fabricate.worldVocabulary` (`scope: "world"`,
   `config: false`, `type: Object`, default `{}`).
   It is deliberately not a fourth member of `## Scoped Entity Definitions` requirement 13's
   three-key table: those are the scoped-entity layers and this is not one.
   One key for three vocabularies is the OPPOSITE of that requirement's three-key decision, and it
   is safe here only because requirement 5 below keeps seededness honest per kind on a shared key
   and requirement 6 keeps every destructive prune off this setting.
3. **An entry is `{id, name}`**, with `id` derived from the trimmed lowercased name and used as the
   de-duplication key and as the join key against the reference counter.
   Nothing renames an entry, which is why the id is derived rather than minted.
   De-duplication is on `id`, FIRST-WINS.
   **This DIVERGES from the system-scope rule and the divergence is temporary and owned**:
   `normalizeCustomComponentCategories` preserves authored casing so `Reagent` and `reagent` remain
   distinct system categories, while `## CraftingSystem` requirement 6c already keys their shared
   icon map by the lowercased name — the inconsistency behind the duplicate-spelling crash.
   The duplicate-spelling crash is fixed at the DISPLAY layer — all three system row builders de-duplicate on
   the normalized (trimmed, lower-cased) key, first spelling wins in stored order, matching this
   rule, and the one row carries a pointer-only `title` naming every spelling it stands for — and
   the STORAGE rule is unchanged: `normalizeCustomCategoryNames`, shared by both category
   vocabularies, still de-duplicates on the case-preserving value, so `Reagent` and `reagent` remain
   two distinct system categories.
   Deleting that row removes every spelling that collapses to its key and reassigns their records by
   the same cascade, so the case-preserving storage rule cannot strand one behind the other.
   Component tags have no such divergence; `normalizeTag` already lower-cases.
   The world rule is the one the icon maps and the reference counter already assume; reconciling
   the storage half, and deciding how a world `reagent` and a system `Reagent` resolve in the merged
   per-kind list `## Scoped Entity Definitions` requirement 12 mandates, belongs to a separate change.
4. **Each vocabulary's reserved general bucket is not a world entry.**
   It is implicit per system, never persisted, and refused on add at both scopes
   (`## CraftingSystem` requirements 1-2 for recipes, 6a for components).
   Component tags have no reserved bucket and refuse nothing.
5. **The setting preserves KEY ABSENCE per kind**, and `isSeeded(kind)` answers from raw key
   presence — `false`, never a throw, for an unrecognised kind — so "never authored" and "authored
   and emptied" stay distinguishable.
   This DEPARTS from `## CharacterLibraries` and from the scoped-entity store shell, both of which
   mark every sub-key seeded on any write: the persisted payload OMITS a kind that has never been
   written, and a write seeds only the kinds it carries.
   The refusal of an unrecognised kind must not be a throw, because the shared corpus reader that
   the scoped-entity legs use probes this store with THEIR sub-key names inside a guard that
   converts any throw into an unavailable projection — a legitimate published shape, with no error
   and no failing test, that would silently blank the screen and its badge.
6. **The in-system vocabularies stay live and authoritative.**
   `## CraftingSystem` requirement 36 is unchanged; the system normalizer emits
   `componentCategories`, `categories` and `itemTags` exactly as before; the world half of the
   category-icon prune basis is deliberately NOT wired; and **the world vocabulary carries no icon
   map** — `componentCategoryIcons` and `categoryIcons` still have no world destination, and where
   a world category's icon lives is the consumer sweep's decision.
   Wiring the world half into that basis is what the refusal prevents: a union basis is KNOWN
   wherever either half is known, so it would arm the sharpest of the prune sites in a state that
   prunes nothing today.
   The world vocabulary carries no category tree: both trees are in-system keys with no world destination, and a world category takes its parent and switch from a system's tree by folded name wherever that system reads it.
7. **Deleting a world entry clears it from the world component DEFAULTS that carry it, the defaults
   write is FIRST and AWAITED, and the vocabulary write is issued ONLY after the first has resolved
   successfully.**
   A failed first write abandons the cascade and changes nothing.
   The two writes are separate settings and therefore non-atomic; ordering and gating the defaults
   first means a torn write leaves an unused vocabulary entry — re-deletable, and the first leg is
   idempotent so a retry converges — rather than a world default naming an entry no vocabulary
   offers, a state only re-authoring fixes.
   The gate is also the only thing that guarantees a remote client sees the two replication
   broadcasts in the authored order.
   A world default's `category` is CLEARED, never reassigned to `general` (forbidden by
   `### Component scope` requirement 2), so the resolver reaches absence and the local value falls
   through; `## CraftingSystem` requirement 6d remains the system-scope counterpart.
   Nothing else cascades: a system's own `componentCategories`, `categories` and `itemTags` arrays,
   its components and its recipes are untouched, and a membership record's `mutedTags` entry naming
   a deleted tag is left in place and is inert — the tag resolver filters only the WORLD tags by
   the muted set, so an orphaned mute cannot suppress a system's own same-named tag, and it
   re-applies if the tag is re-added.
   A recipe category's deletion rewrites nothing at all, because the world corpus holds no recipe
   record.

## Tool

### Purpose

Represent one reusable, potentially-breakable prerequisite entry in a crafting system's
per-system Tools library.
A Tool is the single shared **required-but-not-always-consumed**
primitive spanning **both** crafting (recipe / step / ingredient-set / salvage `toolIds`)
**and** gathering (`task.toolIds`).
It replaces the retired Catalyst concept.
Tools may
break across attempts and may require an actor-side expression to be truthy before they can
be used.
Inline per-recipe / per-task tool authoring is not the canonical model — references
are always by id into the per-system library.

**What this record still OWNS after `1.30.0`, and what a World Identity Snapshot is.**
The `1.30.0` world-scope migration lifted this record's IDENTITY — `name`, `img`, `description` and the source link — to a WORLD TOOL, and its `breakage`, `onBreak`, `repairRequirements` and `enabled` onto a per-system membership record.
Those fields nevertheless **REMAIN THE SOURCE OF TRUTH** here.
The readers now enter through the read union, which answers from this record for every field it carries EXCEPT a section this system INHERITS; this record REMAINS the source of truth for the rest while `## CraftingSystem` requirement 36 holds.
This record PERMANENTLY retains `id`, `componentId` (which names a component in THAT system's candidate set), the user-authored `label`, `requirement`, `prerequisites`, `bonus` and `checkBreakable`.

**"World Identity Snapshot" is NOT the per-tool DISPLAY SNAPSHOT this section already describes**, and capture time does NOT separate them — the Properties block below labels the shipped copy the "Registration/**migration-time** DISPLAY SNAPSHOT", so a discriminator built on the capture moment is denied by its own citation.
SCOPE and SUBJECT-COPIED-FROM are what separate them.
The display snapshot of requirements 1, 12 and 13 is PER-SYSTEM and is copied from the tool's OWN SOURCE — the registered Item at registration or relinking, or the linked managed component on every normalize — and it feeds requirement 13's display precedence.
The World Identity Snapshot is WORLD-SCOPE, is copied FROM THIS IN-SYSTEM RECORD by the `1.30.0` migration, feeds no display precedence, and is written by nothing thereafter.

### Properties

```js
Tool = {
  id: string,
  enabled: boolean,
  componentId: string | null,      // OPTIONAL managed-component link; null for an item-sourced tool
  // Own source references (renamed from the legacy `sourceUuid`/`sourceItemUuid` spelling), identical field shape to a component.
  registeredItemUuid: string | null, // the registered live source document uuid
  originItemUuid: string | null,     // the canonical/compendium source uuid
  aliasItemUuids: string[],          // additional source references for matching
  // Registration/migration-time DISPLAY SNAPSHOT (name + img + description, never `label`).
  name: string | null,
  img: string | null,
  description: string,
  label: string,                   // pre-existing, user-authored display override (distinct from the snapshot)
  requirement: null | {
    formula: string,
  },
  prerequisites: {
    enabled: boolean,
    ids: string[],                 // ids into the WORLD characterLibraries.characterPrerequisites
    gateMode: "bonus" | "usability",
  },
  bonus: {
    enabled: boolean,
    expression: string,
  },
  breakage: {
    mode: "limitedUses" | "breakageChance" | "diceExpression",
    maxUses?: number | null,         // limitedUses; null means unlimited
    breakageChance?: number,         // breakageChance; integer 0..100
    formula?: string,                // diceExpression
    threshold?: number,              // diceExpression; broken when result < threshold
  },
  checkBreakable: boolean,         // default true; check-driven immunity only
  onBreak: {
    mode: "destroy" | "flagBroken" | "replaceWith",
    replacementTarget?:
      | { type: "component", componentId: string }
      | { type: "item", itemUuid: string },
  },
  repairRequirements: IngredientGroup[], // flagBroken repair recipe; zero groups is valid
}
```

### Requirements

1. A Tool must carry EITHER a `componentId` (a managed-component link) OR its own source references (`registeredItemUuid` / `originItemUuid`); a Tool with NEITHER is invalid.
   A first-class tool registered from an Item uuid carries its own source references plus a `name` + `img` display snapshot and `componentId: null`; a whetstone that is also a component, or a tool migrated from a legacy componentId-tool, keeps `componentId` populated (for `onBreak.replaceWith` resolution and the UI's linked-component display) but `componentId` is no longer the matching basis.
   A component-linked tool that carries no own source references derives them and its `name` + `img` snapshot from its linked component on every `_normalizeSystem` load (`deriveToolSourceFromComponents`), not only at migration time — so a tool authored by dropping a managed component, a copy-imported tool, and a post-migration authored tool all match owned items by source reference, continuous with the `1.15.0` migration and idempotent (an item-sourced or already-derived tool is left untouched, and the derivation never overwrites the tool's own snapshot or `label`).
   The `name` + `img` + `description` display snapshot is captured at registration or relinking time and is NOT auto-refreshed when the GM changes the source Item — parity with recipe-item definitions, not the component `updateItem` refresh path — because durable identity, not the snapshot, is the matching basis.
   The pre-existing user-authored `label` is a DISTINCT field and is NEVER written by snapshot capture, migration, or any refresh.
2. Tools are **SYSTEM-OWNED**: the single canonical library lives on the crafting-system object as `system.tools` (persisted in the `craftingSystems` setting, populated by `CraftingSystemManager._normalizeSystem`).
   `system.tools` is SHADOWED by the `fabricate.toolScope` world setting and remains LIVE AND AUTHORITATIVE, for every key it still decides, while `## CraftingSystem` requirement 36 holds.
   The readers now enter through the read union, which answers from this record for every field it carries EXCEPT a section this system INHERITS; this record REMAINS the source of truth for the rest while `## CraftingSystem` requirement 36 holds.
   Every consumer reads this one source — the recipe/step/ingredient-set/salvage tool gate (`RecipeManager`, `CraftingEngine`), the canvas interactable browser and item-drop resolution, and gathering.
   Gathering composition (`GatheringRichStateService.composeEnvironment`) sources `task.toolIds` lookups from `system.tools` (exposed on the composed environment as the non-enumerable `__libraryTools` map); it does **not** read a gathering-scoped tools copy.
   The 0.6.0 Catalyst→Tool migration writes migrated crafting Tools onto `system.tools`; the 0.7.0 migration reconciles any UI-authored `gatheringConfig.systems[id].tools` onto `system.tools` (dedupe by id, the system tool wins) and clears the gathering-config copy, so `system.tools` is the sole library going forward.
3. A referenced Tool is always required: it must be present and pass any enabled shared-prerequisite usability gate before crafting, salvage, or gathering may proceed.
   Its optional legacy gathering `requirement` formula is additionally enforced only for gathering attempts.
   A reference whose id no longer resolves in its library, or that resolves to a disabled tool, blocks the attempt with `TOOL_BLOCKED`.
4. `requirement` is optional and formula-only.
   When present, it requires a non-empty `formula` — a Foundry roll expression evaluated against the actor's roll data.
   The actor satisfies the requirement when the result is truthy (a non-zero number or a `true` boolean).
   There is no provider discriminator and no macro support on this surface.
5. Exactly one of the three tool-specific `breakage.mode` values is configured per Tool, and that configuration is retained but entirely inactive while `checkDriven` authority is active (including no mutation of retained tool-specific usage counters):
   - `limitedUses`: `maxUses` is null or a positive integer.
     Tool usage is tracked on the owned item via `flags.fabricate.toolUsage = { timesUsed }`.
     The tool breaks once `timesUsed >= maxUses` (after the per-attempt increment).
   - `breakageChance`: `breakageChance` is an integer in `0..100`.
     The tool breaks when `Math.random() * 100 < breakageChance` (so `0` never breaks and `100` always breaks).
   - `diceExpression`: `formula` is a non-empty Foundry roll formula evaluated against the actor's roll data; `threshold` is a finite number.
     The tool breaks when the numeric result is `< threshold`.
     Legacy `breakage.mode: "immune"` reads forward in both `Tool` construction and `_normalizeSystem` as `{ mode: "limitedUses", maxUses: null }` plus `checkBreakable: false`, and the next canonical write never emits `immune`.
6. `prerequisites` always persists `{ enabled, ids, gateMode }`, and `bonus` always persists `{ enabled, expression }` even while either setting is inactive.
   **The prune of unknown Tool prerequisite ids is CONDITIONAL on a known-complete Valid Id Basis, and is NOT performed "in every state"** — that unqualified rule stood only while the library lived on the crafting system beside the Tools, and moving the library to a world setting a given client may not have migrated.
   The normalizer resolves the basis for the prerequisite library BEFORE Tools (`CraftingSystemManager._characterLibraryBasis`, the union of the world library and any surviving legacy in-system copy) and passes it in; when that basis is UNKNOWN the pass still runs and still rebuilds the record, but every id passes through untouched.
   When the basis IS known-complete the prune is unchanged: an unknown id is dropped, valid ids are retained while the gate is disabled, and an enabled gate is changed to disabled when pruning leaves no ids.
   The same basis MUST reach `upsertTool`, which does not go through `_normalizeSystem` and would otherwise derive an empty one of its own and clear a healthy world's gate on every Tool save.
   An UNKNOWN basis is carried as a sentinel value that is not a `Set`, and every prune site tests for that rather than for emptiness, because an empty `Set` is a real, prunable basis and is exactly what the omitted-argument form of this failure looks like.
7. Exactly one `onBreak.mode` is configured per Tool.
   `replaceWith` carries exactly one discriminator in `replacementTarget`: a managed Component id or a direct Item UUID; malformed, empty, or dual targets are invalid, and a Component target must differ from the Tool's own `componentId` when present.
   New Manager authoring is Component-only: the Tool Studio never creates or edits the direct Item discriminator.
   Direct Item targets remain normalized and executable solely for backward compatibility with already-persisted Tools, and an unrelated Tool edit or immediate enabled toggle must preserve them byte-for-byte.
   `flagBroken` permits zero or more repair `IngredientGroup`s; every present group must be complete canonical `IngredientGroup`/`Ingredient` JSON whose options use valid Component, Tag, Essence, or Currency match shapes and numeric positive option quantities.
   A repair `IngredientGroup` option MUST be an `Ingredient`, and an All-of Alternative is refused.
   Every breakage consumer resolves and creates exactly one quantity-one replacement before deleting the original.
   Direct UUID resolution awaits `fromUuid` and accepts only a returned Document with `documentName === "Item"`; null, index entries, and non-Item Documents fail.
   Resolution failure, missing creation API, a throw, and null/empty creation preserve the original and are not reported as `replaced`.
   Component targets receive managed Component identity, while direct Item targets preserve source Item identity without fabricated Component identity.
8. `flags.fabricate.toolBroken === true` on an owned item disqualifies it from satisfying a tool's presence gate until the flag is cleared.
9. A **virtual-present** Tool injected by a canvas Tool station (system-scoped via `presentTools = { systemId, componentIds, toolIds }`) satisfies a Tool prerequisite without the actor owning the item and is excluded from usage and breakage.
   The match fires only when the evaluated recipe/task's own crafting system equals the active tool's `systemId`, because both id kinds are per-system.
   Virtual presence is keyed by the station's **library `toolId`** as well as any linked `componentId`, so an item-sourced Tool participates on the same terms as a component-linked one.
   Keying on `componentId` alone is invalid: a station built from an item-sourced Tool then resolves to no payload at all, and the activation is refused — silently, in the shipped 1.8.0 behaviour — even though the station places and renders correctly.
   A station whose Tool cannot be resolved denies activation with a routed, player-facing reason; it never answers a click with no response.
10. An owned item is selected for tool **usage OR breakage** — both, not breakage alone — only when it matches the tool by **durable-identity matching** against the tool's OWN identity.
    Durable-identity matching means: (a) the durable per-system tool-identity flag `flags.fabricate.roles[systemId].toolId`, OR (b) the item's own `uuid` or compendium source (`_stats.compendiumSource` / `flags.core.sourceId`) intersecting the tool's source references.
    A Tool linked to a library Component (`componentId`) is also matched by (c) the item's durable identity AS that Component: its stamped `flags.fabricate.roles[systemId].componentId`, or its own `uuid` or compendium source intersecting that Component's source references.
    An item whose durable identity names a different Component or a different Tool is never matched by (c), whatever it is called.
    Tools have no legacy scalar identity tier.
    An item is NEVER selected for usage or destruction by a transitive `_stats.duplicateSource` reference or by name alone, either of which still satisfies the non-destructive **presence** gate (the wide shared tool matcher).
    An item that satisfies presence only via a transitive duplicate-source reference or by name is spared from usage/breakage and recorded as a skipped tool.
    When an actor owns both a durable-identity match and a presence-only match for the same tool, the durable-identity item is the one used or broken.
    Because destroying the wrong item is irreversible, this is the shipped behaviour ("is"): a world-template copy lacking both a compendium source and a durable flag is spared until repaired, rather than risking an irreversible wrong-item destroy.
    A locked-compendium copy carries its own compendium source, matches durable identity (b), and still breaks.
11. A Tool's durable identity is `flags.fabricate.roles[systemId].toolId`, stamped on its source Item by the atomic Tool upsert used by `addToolFromUuid` and by the one-shot `ready`-body restamp (`autoStampToolSources`, keyed by `TOOL_FLAG_STAMP_VERSION`), an additive SIBLING of `roles[systemId].componentId`.
    A whetstone that is both a component and a tool carries both leaves in one `roles[systemId]` object, and neither registration clobbers the other: deregistering or re-pointing a tool clears ONLY the `roles[systemId].toolId` leaf.
    A bulk-imported tool (via `createSystem`) matches by raw source references until a manual "Repair item data" stamps its owned copies, identical to imported components.
    The upsert rejects non-Item Documents, stages the description/name/image/source snapshots, clears only a changed old Tool role leaf, stamps the new leaf, and persists one normalized Tool atomically.
12. Tool **presence** matching resolves the owned item against the system Tools library by the tool's own source references (durable `roles[systemId].toolId` first, then source-ref intersection including the transitive `_stats.duplicateSource`, then, for a Tool linked to a library Component, the item's own Component identity (its stamped `roles[systemId].componentId`, then its source references, as an ingredient resolves), then the tool's snapshot-name fallback), not through a managed component.
    The case-insensitive name fallback compares names folded for case, typographic apostrophes and quotes, dash forms, and repeated or non-breaking spaces, so an item named `Smith's hammer` matches a Tool named `Smith’s hammer`.
    The name fallback never applies to an item that is stamped as a different live Tool of the system, or whose stamped `componentId` names a library Component other than the one the Tool is linked to: what the item is stamped as outranks what it is called, unless the item is also a registered source of the Tool being matched (two Tools may share one source Item).
    A stamp that resolves to no live Tool or Component, or that was made for another crafting system, is no claim and leaves the name fallback open.
    Tool **usage/breakage** selection matches by durable identity against the Tool's own identity per requirement 10.
    EVERY surface that answers "is this owned item a Tool, and which Tool is it" resolves through that shared matcher — the crafting and gathering tool gates, the canvas item-drop resolver, and the player Inventory listing (`InventoryListingBuilder`).
    Consulting `componentId` alone is invalid, for the same reason requirement 13 gives for display: a first-class item-sourced Tool carries `componentId: null`, so a component-only resolver finds nothing for a Tool whose identity is fully populated.
    That asymmetry — stated for display but left unstated for identity — is why the player Inventory kept a component-only projection through both the Tool identity change and the later tool-projection change, listing no row at all for an owned item-sourced Tool.
    A surface that resolves PRESENCE must use the wide matcher rather than the narrow durable-identity gate, so an item that satisfies the crafting tool gate is never absent from the surfaces that report what the player is carrying.
13. A Tool's displayed name and image resolve by ONE precedence at every surface: the user-authored `label` (trimmed) when non-empty, then the registration display snapshot (`name` / `img`), then the linked managed component's `name` / `img` when `componentId` resolves, then a localized fallback name and the generic `icons/svg/item-bag.svg` sentinel.
    The snapshot outranks the linked component deliberately, because a Tool that is also a managed component keeps `componentId` populated (requirement 1) and its own snapshot is the more specific identity.
    Consulting `componentId` alone is invalid: a first-class item-sourced Tool carries `componentId: null`, so a component-only resolver renders the fallback name and the item-bag sentinel for a Tool whose identity is fully populated.
    A surface that renders the Tool's description resolves it the same way — the snapshot `description` first, then the linked component's — because the same omission blanks a populated description.
    `label` is never substituted into the snapshot and the snapshot is never written back to `label`; they are distinct fields per requirement 1.
    The canvas-interactable Tool source name (the Manage Interactables panel row and the interactable config panel's linked-tool name) resolves through this same precedence via `resolveInteractableSourceLabel` (`src/ui/interactableSourceLibrary.js`), which returns null when no rung yields a name so each caller applies its own last resort (see `ui-world-scope` Canvas Interactables — Manage Interactables Panel).
    The reference implementation is `resolveToolDisplayName` / `resolveToolDisplayImage` / `resolveToolDescription` (`src/models/toolDisplay.js`), which `toolStudio.js` re-exports unchanged; a surface that receives the component lookup pre-flattened may re-derive the same ordering, but must not reorder or drop a rung.
    The precedence lives beside the `Tool` model rather than under the manager UI because the bound surfaces include engines, chat cards and the Run Journal projection, which cannot import from `src/ui/**` without inverting the layering — being unable to reach the reference implementation is what caused five further surfaces to re-derive it wrongly.
    Non-UI surfaces are bound by the same ordering: a chat card, a chat evidence projection, and the Run Journal step detail each render the Tool's own identity, never the linked component's alone and never the matched item's name ahead of an authored `label`.
    Breakage evidence records carry `toolId` alongside `componentId` precisely so a chat card can reach the Tool; without it the salvage card had no route back and emitted blank entries.
14. This section describes the LIVE per-system shape and remains authoritative, for every key it still decides, while `## CraftingSystem` requirement 36 holds.
    The readers now enter through the read union, which answers from this record for every field it carries EXCEPT a section this system INHERITS; this record REMAINS the source of truth for the rest while `## CraftingSystem` requirement 36 holds.
    A reader's row is that shape PLUS the resolver's `member` and `inherited` keys, which no stored record carries.
    `## Scoped Entity Definitions` is PARTLY LIVE per requirement — see its banner — and this section's own shape is SHADOWED by a world scope setting the `1.30.0` migration WRITES (identity, one fully-overriding membership record per system, and a world default per section elected from the oldest contributing system) (`## CraftingSystem` requirement 36).
    Where the two disagree, this section is what the code does.

### Validation Matrix

| Field                                    | Valid values                                              | Invalid values                  |
| ---------------------------------------- | --------------------------------------------------------- | ------------------------------- |
| `componentId`                            | optional when source references are present               | absent AND no source references |
| `requirement.formula`                    | non-empty string                                          | empty                           |
| `breakage.limitedUses.maxUses`           | null or positive integer                                  | `0`, negative, fractional       |
| `breakage.breakageChance.breakageChance` | integer `0..100`                                          | non-integer, out of range       |
| `breakage.diceExpression.formula`        | non-empty string                                          | empty                           |
| `breakage.diceExpression.threshold`      | finite number                                             | non-finite                      |
| `prerequisites.ids`                      | world-library ids; at least one when enabled              | enabled-empty; unknown only against a known-complete basis |
| `bonus.expression`                       | non-empty when enabled                                    | enabled-empty                   |
| `checkBreakable`                         | boolean                                                   | non-boolean canonical input     |
| `onBreak.replaceWith.replacementTarget`  | exactly one valid Component id or Item UUID discriminator | absent, malformed, or dual      |
| `repairRequirements`                     | empty or complete canonical `IngredientGroup`s            | incomplete present group        |

## Gathering Drop Reference

### Purpose

Represent one reward row target on a d100 gathering task.
The row shape remains a component reference or a direct Foundry Item UUID so existing task data can keep using either reward source.

### Properties

```js
GatheringDropReference = {
  componentId?: string,
  itemUuid?: string,
  quantity: number,
  dropRate: number,
}
```

### Requirements

1. `quantity` must be positive.
2. `dropRate` must be an integer from `0` to `100`.
3. A persisted, imported, or seeded row must have at least one resolvable reward target path:
   - `componentId` resolves to a component in the owning crafting system.
   - `itemUuid` resolves through Foundry UUID lookup to an Item document.
4. Rows with neither target, stale component ids, or unresolved item UUIDs are invalid at import/save/seed boundaries.

## ResultGroup

### Purpose

Group the results one outcome awards.
A group normally holds one or more results; the reserved `role: "failure"` group and a result group on a non-terminal step of a multi-step recipe may hold none.

### Properties

```js
ResultGroup = {
  id: string,
  name: string,
  // Reserved role discriminator. `'failure'` marks the reserved failure
  // result group; absent/other = a success group. Only plain `simple` recipes and
  // alchemy `simple` checkMode select it, by role, on a failed check the failure-result
  // policy permits; an empty one awards nothing. Its presence is the recipe's opt-in:
  // the editor adds it empty and removes it through "Award results on a failed check",
  // and never synthesizes it. No other mode or checkMode selects it by role, and a
  // mode change into `progressive` drops it. Preserved verbatim by normalization so a
  // settings-only mode flip round-trips it. In iterative mode the reserved failure group
  // is selected only by its `producedWhen`, never by its role.
  role?: "failure",
  // Ids of the routed-check outcome tiers that produce this group (routedByCheck +
  // alchemy tiered). Empty for non-tiered groups, and OMITTED from the serialized
  // payload when empty (see Recipe requirement 18).
  checkOutcomeIds?: string[],
  // Iterative routing: the lines are OR'd, each line's rules are AND'd, and an empty
  // `rules` always matches. Recipe and step groups only.
  producedWhen?: [{ end: "success" | "failure", rules: [] | [CounterRule /* source: "counter" */] }],
  results: Result[],
}
```

`producedWhen` is normalized on recipe and step result groups only, never on salvage or gathering groups, and is emitted only when it holds a line (Recipe requirement 18).

`ResultGroup.name` reserved/duplicate integrity now applies at the service layer for the routed modes AND alchemy `tiered` only (`ResolutionModeService._validateRoutedGroupNames`); with `resultSelection.provider` retired, the model no longer validates alchemy names via `Recipe._validateRoutedResultSelection`, and `Recipe._deriveComplex` never governs alchemy authoring (the editor forces a single ingredient set).

## Result

### Purpose

Represent one produced item.

### Properties

```js
Result = {
  id: string,

  // WHAT IS AWARDED. Absent reads as "component", which is what every result
  // persisted before this change is, so the discriminator costs no migration.
  kind?: "component" | "currency" | "knowledge",

  componentId: string,        // kind = "component"
  unit?: string,              // kind = "currency" — a configured world CurrencyConfig.units[].id
  recipeId?: string,          // kind = "knowledge" — the recipe the craft teaches

  // A CURRENCY reward's own name, and the reason the player is given it. Both
  // optional; a reward is complete without either.
  label?: string,
  reason?: string,

  // HOW MANY. `quantity` is the fixed amount. A non-empty `quantityFormula`
  // means the amount is ROLLED and is that expression; `quantity` is then the
  // authored fallback rather than the number awarded.
  quantity: number,
  quantityFormula?: string,

  propertyMacroUuid: string | null,

  // PRESENT = this result IS a choice group and these are its alternatives.
  // The carrier's own `kind` and value fields are not read while it is set.
  alternatives?: Result[],

  // PRESENT = this alternative IS an All-of Alternative `{ id, allOf, selectionRange? }`, and
  // these are the plain results it awards together. Valid only on a choice group's alternative.
  allOf?: Result[],

  // GROUP SETTINGS, read only where `alternatives` is present.
  chooser?: "playerChooses" | "rolled",
  awardStrategy?: "anyOne" | "upTo",
  awardCount?: number,
  awardCountFormula?: string,
  withReplacement?: boolean,   // `upTo` under a rolled chooser only
  selectionFormula?: string,

  // AN ALTERNATIVE'S OWN selecting range, read only on a member of a rolled group; an All-of
  // Alternative carries it, never its rows.
  selectionRange?: { from: number, to: number },

  // WHAT PLAYERS SEE, on a component leaf only; see requirement 18.
  disclosure?: Disclosure,
};
```

### Requirements

1. `componentId` is required where `kind` is `"component"` or absent.
2. `quantity` is the AUTHORED amount and must be positive.
   The RESOLVED amount of a rolled result is a separate value, and only it may be zero.
   A zero resolved amount is an EMPTY AWARD: the result creates no item, and the award states the roll that produced nothing rather than omitting the result.
   Zero is the floor, so a negative total clamps to it.
3. `propertyMacroUuid` is only meaningful on a `component` result.
   It runs only while `features.propertyMacros` is true.
   While the feature is off the stored uuid is kept, inert and not validated.
   The iterative Results editor authors it on component results only, and a result retyped away from component drops it.
   A recipe, step or salvage Result's `propertyMacroUuid` is stored trimmed, and a blank one is stored as `null`; a padded stored value is normalized on read; a truthy non-string value keeps failing validation, and any other non-string value is stored as `null`.
4. `kind` is a closed set, and an absent `kind` IS `"component"`.
   Every result persisted before this change carries no `kind` and reads unchanged, so the discriminator is additive and needs no migration.
   An unrecognized `kind` is a misconfiguration rather than a new state, and is reported where an unknown resolution mode is.
5. Where `kind` is `"currency"`, `unit` is required and is a configured world unit id; where it is `"knowledge"`, `recipeId` is required and names a recipe of the same crafting system, and `quantityFormula` is not valid.
   A `"knowledge"` result grants through the knowledge grant `game.fabricate.grantRecipeKnowledge` is built on, never by writing an item, and an already-known recipe writes nothing.
6. `label` and `reason` are valid only where `kind` is `"currency"`, and each is optional.
   An amount of a currency states a quantity and no meaning, which is what they exist to supply; a component, an essence and a piece of recipe knowledge each name a record whose own name is the label.
7. A non-empty `quantityFormula` means the amount is ROLLED, and `quantity` is not the number awarded.
   The expression is the shared roll expression: dice plus optional actor data paths, resolved against the crafting character.
   It is validated the way a crafting check's formula is: `Roll.validate` is parse-only and passes an expression that cannot evaluate, so a formula is usable only where it evaluates to a finite total.
   An empty or absent `quantityFormula` leaves the amount fixed at `quantity`, which is the state every result persisted before this change is in.
   `resolveRolledAmount` is the one seam that turns a result plus the crafting character into the integer awarded, and a formula resolves ONCE per result per award; `awardCountFormula` and `selectionFormula` resolve through that same seam.
   The rollability floor is a maximised evaluation of the formula AS AUTHORED rather than a parse, core substituting every roll-data path it cannot resolve with zero: a path-free formula whose maximised total is not finite, or is zero or less, can never award anything and is an authoring error.
   The not-finite rung applies to every formula, because one that cannot be rolled at all can never award anything either.
   Only the zero-or-less rung is path-free: a path-bearing formula is accepted wherever it maximises to a finite total, because no actor-free reading can decide what its paths contribute.
The authoring surface for all of it — the chooser as a segmented control in the group header, the award strategy, the range cell per alternative and the currency reward's naming body — is specified by the `design-system` capability, under the requirements "A result-side choice group states who chooses and how many it awards" and "One requirement row serves both sides of a recipe".
This section states only what is persisted.

8. `alternatives` PRESENT makes this result a choice group, and every alternative, including the one the group was converted from, is an entry in that array.
   The carrier's own `kind`, `componentId`, `unit`, `recipeId`, `quantity` and `quantityFormula` are not read while `alternatives` is set, so a group is never also a result in its own right.
   `alternatives` holds two or more entries; a group reduced to one is a plain result again.
   An alternative MAY be an All-of Alternative `{ id, allOf: Result[] }` of two or more plain results, awarded together as one alternative.
   Alternatives do not nest otherwise: an alternative MUST NOT carry `alternatives` of its own, and an All-of Alternative's rows carry neither `allOf`, `alternatives` nor `selectionRange`.
   A one-row All-of Alternative is stored as that row, which keeps its own id and takes the All-of Alternative's range.
   An `allOf` outside a choice group's alternatives is refused (`RESULT_ALL_OF_AT_ROOT`), and an All-of Alternative is valid only in a result set of a recipe whose `resolutionMode` is `simple`, `routedByIngredients` or `routedByCheck` (`RECIPE_RESULT_ALL_OF_MODE`); a component salvage result never holds one.
   A component delete drops a deleted row from its All-of Alternative, one row left is that row with the range, and none left removes it; a group left with one member that is an All-of Alternative is its rows again, without a range, so a cascade never writes an `allOf` at the root.
9. `chooser` defaults to `"playerChooses"` and is read only on a group.
   `"rolled"` requires a non-empty `selectionFormula`, and `"playerChooses"` ignores `selectionFormula` and every alternative's `selectionRange`.
   `selectionFormula` is not written under `"playerChooses"`.
10. `awardStrategy` defaults to `"anyOne"` and is read only on a group.
    `"upTo"` requires exactly one of `awardCount` or a non-empty `awardCountFormula`; `"anyOne"` reads neither, and neither is written there.
    `awardCount` must be positive.
    `awardCountFormula` is the same roll expression a `quantityFormula` is, validated the same way.
11. `withReplacement` is read only where `awardStrategy` is `"upTo"` AND `chooser` is `"rolled"`, and defaults to `false`.
    It is meaningless in every other cell — there is nothing to repeat under `"anyOne"`, and a person picking from a list they can see does not repeat — where it MUST NOT be written.
    `true` makes `awardCount` EXACT and permits the same alternative more than once; `false` awards distinct alternatives, and a count above the number of alternatives exhausts the bundle rather than erroring.
12. No `awardStrategy` constrains `chooser`: every combination of the two is authorable.
    A repeated draw is not a third strategy — it is `"upTo"` under `"rolled"` with `withReplacement` true — so there is no combination left to forbid.
13. `selectionRange` is read only on an alternative of a group whose `chooser` is `"rolled"`, and is not written on an alternative of any other group; `from` and `to` are inclusive whole numbers.
    The ranges of a group's alternatives are read as an ORDERED LADDER rather than as independent windows: a roll below the lowest selects the lowest alternative and a roll above the highest selects the highest, so no authored group can produce nothing.
    A roll selects the alternative with the highest `from` at or below it, and a roll below every `from` selects the lowest.
    Ranges MUST NOT overlap and `from` MUST NOT exceed `to`.
    Under a rolled chooser the range sits on the alternative, so on an All-of Alternative it sits on the All-of Alternative.
    Without repeats, each later roll is read against the alternatives not yet awarded.
    Where a roll awards more than one alternative, the `selectionFormula` is rolled once per award rather than once for the group.
14. A choice group is NOT valid inside a `progressive` result group.
    Progressive awards every ordered entry whose difficulty the roll affords and normalizes a result's quantity to 1, so neither a chooser nor an award strategy has anything to mean there.
    A payload carrying one is a misconfiguration; the authoring surface does not offer it.
    A non-component `kind` is not valid inside a `progressive` result group either.
15. A `ResultGroup` whose `role` is `"failure"` MAY hold choice groups on the same terms as any other result group.
    The reserved role is a statement about ROUTING rather than about the shape of what the group holds.
16. `Result.toJSON()` omits every key above whose value is the one the constructor rebuilds from absence, under the omission policy the `Ingredient` section states.
    `id`, `componentId` where the kind is a component, and `quantity` are never omitted.
    Absence is the pre-change on-disk state for all of them, so no reader gains a case it did not already have.
17. The addition is LOSSLESS FORWARD and LOSSY BACKWARD: a payload written by an older build carries none of these keys and reads identically, while a downgrade either drops a group's settings or, where the older build requires a `componentId`, fails the recipe's validation until the result is removed, and the release's upgrade note says so, because an older build cannot.

18. `disclosure`, present only on a component leaf, is a Disclosure (see `## Disclosure`) read with the hidden fields allowed.
    A choice-group carrier and an All-of carrier carry none, and `Result.toJSON()` omits it when it is the default.
    A result retyped away from a component, or re-pointed at another component, drops it.

## Disclosure

### Purpose

Represent what a player may read about one recipe line: the description shown, whether the Item sheet may open and, on a result, whether it stays hidden until the character has made it.

### Properties

```js
Disclosure = {
  description?: "none" | "own",       // absent = the component's own description
  text?: string,                      // "own" only
  openSheet?: true,
  hidden?: true,                      // a component Result only
  hiddenName?: string,                // hidden only
  hiddenHint?: string,                // hidden only
}
```

A component `Result`, a component `Ingredient` option and an All-of part carry it as `disclosure`.
A Tool's rides on the recipe as `Recipe.toolDisclosures: { [toolId]: Disclosure }`.

### Requirements

1. The default is the component's own description, no sheet and not hidden, so a line nobody has set shows its component's description and no migration runs.
   A hidden result stays veiled whatever its description choice.
   `normalizeDisclosure(raw, { hideable })` in `src/models/disclosure.js` answers the canonical object or `null` for the default.
   Every raw disclosure passes through it, one read back from a run record included.
2. The normalizer trims every string, and it treats `component`, and `own` with blank `text`, as the default, so neither is stored.
   It drops `text` unless `description` is `own`, and keeps `openSheet` and `hidden` only as `true`.
   It drops `hidden`, `hiddenName` and `hiddenHint` unless the caller says the carrier is hideable and `hidden` is `true`.
   It drops every unknown key.
3. Only a component leaf carries a disclosure.
   A currency or knowledge result, a choice-group carrier and an All-of carrier hold none, and their component members hold their own.
   An ingredient option holds one only where its `match.type` is `component`.
   An ingredient or a Tool disclosure is never hideable, so `hidden` is read on a component `Result` alone.
4. An absent `description` shows the component's own stored description, `"none"` shows none, and `"own"` shows `text` written for this recipe.
   The component's description shows whatever Foundry access the player holds on the Item; only the Item sheet asks for Observer.
   A Tool shows its component's description, else its own `description`.
   Nothing is enriched, so the description a player reads is plain text.
5. `toJSON` omits a disclosure that is the default.
   `Recipe.toolDisclosures` keeps only the Tools the recipe names, in `toolIds`, `toolAlternatives[].toolIds` or `toolAlternatives[].allOf[].toolIds` at the recipe, step or ingredient-set level, and is absent when none is left.
   One Tool has one disclosure per recipe, however many steps name it.
6. `readsDisclosure(resolutionMode)` is the one mode rule.
   `simple`, `routedByIngredients`, `routedByCheck` and `progressive` read disclosures, because the Crafting tab's standard body draws their recipes.
   `alchemy` and `iterative` do not: a disclosure stored on such a recipe is kept as written, offers no control, shows no details and hides nothing.
   The mode decides what is read and what is offered, and never what is stored or recorded.
7. Picking a different component on a row, or retyping it, drops the row's disclosure, as it drops `startingCounterRules`.
   Moving a row into a choice group or an All-of keeps it.
8. `rewriteRecipeReferences` remaps the `toolDisclosures` keys through the Tool-id remap.
   Where two keys land on one id the first is kept, and the collision is reported.
9. The field is additive and every key is absent on a recipe written before it, so an older build reads such a recipe unchanged.
   A downgrade drops the disclosures, which an older build does not know.

#### Scenario: A blank own description is the default

- **WHEN** a disclosure is read with `description` `own` and a blank `text`
- **THEN** it normalizes to the default, and to `null` where nothing else is set

#### Scenario: An explicit none is kept

- **WHEN** a GM sets a line's description to None and saves the recipe
- **THEN** the line stores `description: "none"`, and the player reads no description

#### Scenario: Hidden fields on a carrier that cannot hide

- **WHEN** an ingredient's or a Tool's disclosure carries `hidden`, `hiddenName` and `hiddenHint`
- **THEN** the normalizer drops all three

#### Scenario: A Tool named in two steps

- **WHEN** two steps of one recipe name the same Tool
- **THEN** the recipe holds one `toolDisclosures` entry for it

## Group Check Settings

### Purpose

Store how the GM set a crafting or salvage check to be made as a group, and derive the settings it is used with.
A check without `group` is not a group check, so every existing world is unchanged.

### Properties

```js
GroupSettings = {
  level: "off" | "optional" | "required",
  who: "party" | "anyCharacter",            // default "party"
  rollShape: "oneRoll" | "stages",          // default "oneRoll"
  help: {
    min: number,                            // integer 0–10, kept at most max; default 0
    max: number,                            // integer 1–10; default 3
    method: "roll" | "modifier",            // default "roll"
    adds: "fixed" | "margin",               // default "fixed"
    amount: number,                         // integer 1–20; default 2
    cap: number | null,                     // integer 1–40, or null for no cap; default 5
  },
  stages: { id: string, name: string, modifierIds: string[] | null }[], // at most 6; default []
  stageModifiers: "shared" | "perStage",    // default "shared"
  combine: "sum" | "average",               // default "average"
  sameCharacter: "allowed" | "disadvantage" | "refused", // default "allowed"
  openUntil: "finished" | "duration",       // default "finished"
  duration: { minutes, hours, days, months, years }, // integers 0–9999; default 8 hours
  setAside: boolean,                        // default true
  subjectsOff: string[],                    // recipe ids (crafting) or component ids (salvage); default []
}
```

`craftingCheck.group?` and `salvageCraftingCheck.group?` carry it.
`gatheringCraftingCheck` never does.

### Requirements

1. The normalizer rebuilds `group` from an allowlist and drops every unknown key.
   It drops `group` only when `level` is not exactly `off`, `optional` or `required`, and then the key stays absent.
2. It stores what the GM set.
   The only field it rewrites because of another is `help.min`, which it lowers to `help.max`.
3. A number or numeric string is truncated to a whole number, and a value then out of range, or of the wrong type, takes its default.
   An enum value outside its list takes its default, and `setAside` is false only when stored `false`.
4. An absent or malformed `duration` reads 8 hours.
   In a supplied `duration`, a missing unit, or one outside 0 to 9999, reads 0, so the total is always a safe integer of seconds.
   Units other than the five `timeRequirement` accepts are dropped, and `duration` is kept whatever `openUntil` says.
5. A stage's `id` must be a string, trimmed, non-empty and unique in the list; any other id drops its entry.
   A `name` that is not a string reads empty, and a string name is trimmed and then cut to at most 80 characters.
   `modifierIds` is null (every check modifier) unless an array is stored; an array keeps its strings de-duplicated, pruned to the catalogue only when the valid-id basis is known, as `defaultModifierIds` is.
   At most 6 stages are kept, in order.
6. `subjectsOff` keeps the trimmed, non-empty, de-duplicated strings of a stored array.
7. The effective settings are derived each time they are needed and are never stored on the check; an Open Group Check keeps a snapshot of them (§ Open Group Check Record):
   - `help.method` reads `modifier` on a progressive check.
     Only help on a one-roll progressive check is limited to modifiers: each helper adds their modifier and rolls nothing.
     Named stages work on a progressive check: each stage is rolled as on any staged check, and the stage totals combine under `combine`.
   - `combine` reads `average` on a summed check that rolls under its target.
   - `stageModifiers` reads `shared` under the `bySubject` modifier policy, and under `shared` every stage's `modifierIds` reads null.
   - `rollShape` reads `oneRoll` when fewer than two stages are stored.
   - `help.min` reads at least 1 under `required`.
   - `durationSeconds` is the total of `duration` in seconds, as `timeRequirement` converts it.
   - `openUntil` reads `finished` when `durationSeconds` is zero.
8. No group setting selects modifiers per component.
9. A subject is eligible only when the check its activity rolls is usable, meaning it has an authored roll formula or a count evaluation.
   - A crafting recipe must have no more than one step; a recipe authored at recipe level has none.
     The system's resolution mode must be `simple`, `routedByIngredients`, `routedByCheck` or `progressive`.
     Under `simple` the crafting check must also be switched on, as `craftingCheck.enabled` or `features.craftingChecks`.
     The other three modes have no switch, as the engine rolls their check whenever it is usable.
   - A salvage component must have salvage enabled, in `features.salvage` and on the component, and the salvage mode must be `simple`, `routed` or `progressive`.
     Salvage has no check switch.
10. A timed step or a timed salvage is eligible.
11. A subject is a group subject when `level` is not `off`, the subject is eligible, and its id is not in `subjectsOff`.
    An ineligible subject is never a group subject: it is made as today whatever `level` says.
    `alchemy`, `iterative`, multi-step and gathering subjects are ineligible.
    System Validation checks each `required` check that has subjects outside `subjectsOff`, and reports only non-blocking warnings; the subjects checked are every recipe, and, when `features.salvage` is on, each component with salvage enabled.
    When the system's mode or check stops every subject of an activity (`ineligible-mode` or `no-check`), it reports one `groupCheckUnavailable` for that activity.
    Otherwise it reports one `groupCheckIneligibleSubject` for each subject that is ineligible for a reason of its own, such as a recipe with more than one step.
12. Deleting a recipe or component removes its id from the matching `subjectsOff` in the same delete operation.
    A component delete does it in the system write it already makes.
    A recipe delete saves the system when the list changed.

#### Scenario: An absent group key stays absent

- **WHEN** a crafting check without `group` is normalized
- **THEN** the result has no `group` key

#### Scenario: An unknown level drops the settings

- **WHEN** a check stores `group` with `level` `on`
- **THEN** the normalized check has no `group` key

#### Scenario: A minimum above the maximum is lowered

- **WHEN** a check stores `help.min` 5 and `help.max` 3
- **THEN** it stores `help.min` 3

#### Scenario: A multi-step recipe stays ungrouped

- **WHEN** a recipe with two steps is in a system whose check has `level` `required`
- **THEN** the recipe is not a group subject and is made as today

#### Scenario: A routed-by-check system with its switches off

- **WHEN** a `routedByCheck` system has a usable routed check, with `craftingCheck.enabled` and `features.craftingChecks` both off
- **THEN** its single-step recipes are eligible

## Required Group Checks

### Purpose

Refuse to craft or salvage a group subject with a single character when its effective `level` is `required`.

### Requirements

1. A plain craft or salvage of a required group subject (a recipe or component whose check has group settings that apply to it) MUST be refused before anything is spent, rolled or written.
   The refusal carries `success: false`, the reason `group-check-required` and a message.
   The engine's answer and `salvageComponent` also carry `refused: true`.
   A group refusal ends no run, even one that its `runId` names.
2. The refusal is answered when a new versioned crafting run would start, when an unversioned craft would create its run, and when a salvage would begin.
   `craftRecipe`, `craft`, `salvageComponent`, macros and slash commands reach these gates, so they answer it too.
3. Only a trusted group context passes the gates.
   It is registered privately by the group operations, so no payload, options key, copy or look-alike object can forge one.
   A context passes only the gate of its own `kind`, so a salvage context does not pass a craft, nor the reverse.
4. Bulk salvage skips a required row in its pre-flight with `skipReason: 'groupRequired'`, and the other rows go ahead.
5. A run begun before its check became required keeps the terms it accepted and can finish.
   An execute of a run is refused only when the terms the run accepted require a group, and a run that accepted no terms is never refused.
   `salvageComponent` and the engine do not refuse a salvage that resumes its own active run, timed or not.
   Bulk salvage does not take that exemption: its pre-flight skips a required row whether or not a run is under way.
   Only a run of the same recipe, or of the same system and component, counts as under way.
6. An optional group subject, and a subject that is not a group subject, is made as today.

#### Scenario: A required recipe is refused

- **WHEN** a player crafts a single-step recipe whose check has `level` `required`
- **THEN** the craft answers `group-check-required`, and no run, material, roll or history entry changes

#### Scenario: Bulk salvage skips only the required row

- **WHEN** a bulk salvage names a required component and an ordinary one
- **THEN** the required row is skipped as `groupRequired` and the ordinary one is salvaged

#### Scenario: A timed salvage begun before the change finishes

- **WHEN** a timed salvage starts while its check is optional, and the check is then made required
- **THEN** the salvage finishes when its time is up

## Open Group Check Record

### Purpose

An Open Group Check is a group check in progress: it is `groupCheck` on the run of its starter, the character who began the craft or salvage.
It records who was asked and every roll made toward it, so each later roll and the finish are judged from the record and the characters eligible at that moment.

### Properties

```js
OpenGroupCheck = {
  version: 1,
  id: string,                                // non-empty
  kind: "crafting" | "salvage",
  status: "open" | "finished" | "cancelled" | "expired",
  settings: GroupSettings,                   // the effective settings when it opened, with durationSeconds
  openedAt: number,                          // world seconds
  openedByUserId: string,                    // non-empty
  expiresAt: number | null,                  // world seconds
  asked: string[],                           // world actor uuids, never the starter
  declined: string[],                        // world actor uuids
  assignments: { [stageId]: string },        // a world actor uuid or "any"
  starterOnly: boolean,
  materialsTaken: boolean,
  contributions: Contribution[],
  closedAt: number | null,                   // world seconds
  closeReason: "finished" | "cancelled" | "expired" | null,
}

Contribution = {
  key: string,                               // "final", "stage:<stageId>" or "help:<actorUuid>"
  role: "help" | "final" | "stage",
  stageId: string | null,                    // a stage of `settings`, for a stage roll only
  actorUuid: string,                         // the character who rolled
  userId: string,
  total: number,                             // finite; the net on a count check
  private: boolean,
  disadvantage: boolean,
  recordedAt: number,                        // world seconds
  passed?: boolean,
  adds?: number,                             // finite, at least 0
  target?: number,                           // finite
  zeroPool?: boolean,
  diceGroups?: DiceGroup[],                  // plain objects
}
```

### Requirements

1. The normalizer rebuilds the record from an allowlist, drops every unknown key, and never throws.
2. A record it cannot rebuild reads as damaged, with the reason and the stored value kept untouched, and the id and kind when they can be read.
   It is damaged when it is not an object, when `version` is not 1, when a field above is missing or of the wrong type, when its settings do not normalize or read `off`, or when `contributions` is not a list.
   `asked` and `declined` must be lists of non-empty strings, and `assignments` an object whose every entry for a stage of the check is a non-empty string; anything else damages the record.
   An absent `expiresAt`, `closedAt` or `closeReason` reads null.
   A check stored `open` with a `closedAt` or `closeReason` is damaged, and so is a closed check whose `closeReason` is not its `status`.
3. A damaged check takes no roll, no decline and no combine, and it holds its subject (requirement 11).
4. `settings` holds the effective settings when the check opened, with `durationSeconds`; reading the record normalizes them again but never derives them again from the check, so a later edit to the check does not change it.
5. `asked` and `declined` are de-duplicated.
   Two entries are dropped quietly rather than damaging the record, because party changes and edits can cause them: the starter in `asked`, and, on a one-roll check, a `declined` character who is not in `asked`.
6. A staged check assigns every stage: a stored character, else `any`.
   An assignment naming an unknown stage is dropped, and a one-roll check keeps no assignments.
7. A contribution's `role` must fit the roll shape: `help` and `final` on a one-roll check, `stage` on a staged one.
   A stage contribution names a stage of the check's settings, and a `help` or `final` contribution that names a stage damages the record.
   Its `key` must be the one its role, stage and character give.
   Any contribution that breaks these rules, or whose required or present optional field is invalid, damages the record.
8. Two contributions with one key keep the first.
9. A private contribution never keeps `passed`, `adds` or `diceGroups`, and only a `final` contribution keeps `diceGroups`.
   It keeps `target` and `zeroPool`, which says only that its total is 0.
10. The status is derived when read:
    - a damaged record reads `damaged`;
    - a check whose stored `status` is `cancelled` or `expired` reads that status;
    - any other check on a run that is no longer active reads `finished`;
    - otherwise it reads its stored status.
11. A starter holds at most one check per kind, crafting system and subject: one that reads `open`, or a damaged one on a run that is still active, until a GM closes it.
    A run that carries no `groupCheck` holds nothing, and neither does a damaged check on a run that is no longer active.
    A damaged check whose kind cannot be read holds the subject for both kinds.

#### Scenario: A damaged record keeps its source

- **WHEN** a run's `groupCheck` has `version` 2
- **THEN** it reads as damaged, its stored value is unchanged, and it takes no rolls

#### Scenario: A check on a finished run

- **WHEN** a check stored `open` is on a run that is no longer active
- **THEN** it reads `finished`

## Group Check Participation

### Requirements

1. The eligible characters are derived on every call, from the actor collection, the Gathering Parties and the settings, and are never stored:
   - under `party`, they are the other members of every enabled Gathering Party holding the starter, and a member naming no existing actor is left out; a disabled party gives none;
   - under `anyCharacter`, they are every other world actor with a non-GM owner.

   A synthetic token actor is never eligible.
2. One-person counting is by character.
3. At open:
   - a one-roll check asks between max(1, `help.min`) and `help.max` eligible characters, and may not be opened `starterOnly`;
   - on a staged check, an assignment names the starter, an eligible character or `any`, and an assignment naming one character for every stage is refused;
   - every staged check that is not `starterOnly` needs at least one eligible character besides the starter, at every level;
   - a required staged check may not be opened `starterOnly`;
   - under `sameCharacter: refused`, assignments naming one character twice are refused, and so is `starterOnly`, and the check needs at least as many characters, the starter included, as it has stages.
4. Every roll is refused once the check is damaged, closed, on a run that is no longer active, complete, or at or past `expiresAt` in world time.
   A check with an `expiresAt` reads as expired when world time is not known.
   A roll whose key is already filled answers `already-contributed` when the same character filled it, and `slot-taken` otherwise.
5. Only an asked character who has not declined, and is still eligible, may help, once, while fewer than `help.max` have helped.
   The starter never helps, and a staged check has no helpers.
6. A helper counts toward `help.min` whether or not their help passed.
   The starter's final roll is refused until `help.min` characters have helped, and recording it completes the check, closing it to everyone else.
7. A stage is rolled by its assigned character, or by the starter or any eligible character when it is assigned to `any`.
   An assignment naming a character who is no longer eligible reads `any`.
   A `starterOnly` check is rolled only by the starter.
8. Under `sameCharacter: refused`, a character rolls at most one stage.
   On a required check, the last stage is refused to a character who rolled every other stage.
9. A check is complete once its final roll, or every stage, is recorded.
10. Any eligible character who has not taken part may decline, once; on a one-roll check only an asked character may.
    On a staged check a decline is recorded only, and does not stop that character rolling a stage assigned to `any`.
    A decline is never refused for leaving too few people to finish.
    When too few can still take part, because people declined or the party shrank, the check waits, and the starter cancels it and asks someone else.
11. Each refusal answers a stable code.
12. A GM, assistants included, may answer for any eligible character, and the record stores the GM's user id.
13. The rules are enforced on the active GM, under the command's claim, against the host run and the actors and Gathering Parties as read at that moment: once before any roll is evaluated and again at the commit (§ Group Check Commands).

#### Scenario: A failed help still counts

- **WHEN** `help.min` is 2 and two helpers have helped, both failing
- **THEN** the starter may make the final roll

## Group Check Commands

In this section the host run is the run of the starter that carries `groupCheck`, and the host actor is the starter's actor, named by `payload.host.actorUuid`.

### Requirements

1. `openGroup`, `contribute`, `decline` and `finish` are Journal run actions of a crafting run, and `contribute` is a checked action.
   A `start` carrying `payload.group` opens a check, and `cancel` closes one (§ Group Check Open, Finish and Cancel).
2. `contribute` and `decline` are addressed to the rolling character's own world actor.
   They send `expectedRevision: 0` and carry `payload.host.actorUuid` and the host `runId`, and a `contribute` also carries a `contributionKey`.
   A `help` key always names the sender's addressed actor, whatever character the request names.
3. Ownership is checked for the addressed actor against the attested sender, so a player who owns the character but not the host may contribute, and a contribute or decline addressed to a character the sender does not own is refused, whether or not that character is the starter.
   A sender the active GM cannot resolve is refused, and with no active GM the command answers `active-gm-missing` and nothing is written.
4. A `contribute` or `decline` is guarded as an exception to the run-revision binding in § Authority Ledger and Recovery Boundary:
   - it is not bound to the host revision;
   - under the claim, before any roll is evaluated, the GM reads the world time once, re-reads the host run and applies every rule in § Group Check Participation at that time, refusing with `check-closed` unless the check is open on an active run, and with `check-expired` once world time reaches `expiresAt`, or, for a `decline`, when `expiresAt` is set and world time cannot be read;
   - a `contribute` is refused with `world-time-unknown`, before any roll, when world time cannot be read, whatever the check's state;
   - the rules are applied again, at the same world time, to the host run as re-read at the commit, and the write is bound to the revision that read found, so a check that expires while a roll resolves still takes that roll.

   A `finish` is likewise not bound to the host revision, and is refused with `check-damaged` or `check-closed` unless the check reads open on an active run, and with `check-incomplete` while the check still waits for rolls.
   A `cancel` of a run holding a check is likewise not bound to the host revision.
5. The host actor must be a world Actor: an Actor in the world's actor collection and not from a compendium.
   Any other host, an Item carrying a run included, answers `host-not-found` and nothing further of it is read.
6. The prepare token of a `contribute` binds the host run id, the check id and the `contributionKey`.
   It also binds whether the record forces disadvantage on a stage roll, and on a final roll the help by modifier it takes, so a preparation the record has since moved is refused and prepared again before any roll.
   Closing the roll prompt sends a `releaseCheck` carrying the same host and key, which releases that token under the same binding and answers `{ success: true, cancelled: true }`; it releases only a token prepared for the same character and sender.
7. A roller who may not see the subject is prompted with the generic prompt of any redacted check: it names no subject, image, formula, target or modifier, and offers the same roll decisions.
8. A key already filled by the same character answers `already-contributed`; it evaluates nothing, writes nothing and spends no dice.
   A decline by a character who already took part also answers `already-contributed`.
   Either names the total at the key, or for a decline the total of the character's first contribution, only when that contribution is public: a private total is never repeated.
   A key filled by another character answers `slot-taken`.
9. A contribution is recorded from the active GM's own evaluation alone: its total, verdict, help, role, key, dice and disadvantage are never read from the request.
   Its `userId` is the attested sender's and its `recordedAt` the world time read under the claim before the roll.
   A refused `contribute` answers no roll handoff and no check, so its evaluated roll is never posted.
10. A contribution is public only when its check was not secret to the roller and its roll mode is `publicroll`; every other contribution is private, a roller who may not see the subject included.
    A private contribution stores only its total, and on a roll-under check its own target.
    A public contribution also stores whether it passed, a help roll what it adds, and a final roll its dice.
    A roll-high contribution never stores a target, because that target is the subject's DC.
    This is a disclosure limit, not confidentiality: the record is in the run's actor flags and reaches every client, but no Fabricate screen shows a private roll's total.
11. Additional dice bought for a group roll are spent when the roll is settled, before the commit re-applies the rules.
    A roll the commit then refuses keeps those dice spent, and its reply reports them as any refused checked action's does; a refusal before the roll, a replay or an expiry included, buys none.
12. A `help` contribution under help by modifier rolls nothing, asks nothing and needs no preparation.
    The active GM reads the helper's library-modifier contribution to the subject's check from the helper's own actor, and records it as `total`, and on a public contribution as `adds` with `passed` true.
13. While a check is open, every other action on the host run is refused with `group-check-open`, a world-time execute included, except `chooseAward` and `releaseCheck`, which spend nothing, and `cancel`.
    `listDueVersionedRuns` skips a run holding an open check.
14. A starter, or a character who rolls or declines, whose actor is a synthetic token actor is refused with `token-actor-refused`, and a host actor that no longer resolves answers `host-not-found`.
15. While the host run's execution journal is not settled, every group command on it is refused with `check-recovering`, a cancel included, except a GM's cancel once that journal needs recovery.
16. Every refusal has a localized reason.

#### Scenario: A repeated contribution names its own total

- **WHEN** a character who rolled stages A and B sends stage B again
- **THEN** it answers `already-contributed`, naming stage B's total when stage B was public, and nothing is rolled or written

#### Scenario: A roll lands during another character's preparation

- **WHEN** a character prepares a stage roll and, before it settles, another character records a roll to that stage
- **THEN** the settle is refused with `slot-taken` before any roll is evaluated

## Group Salvage Run

### Purpose

A Group Salvage Run is the salvage run that holds an Open Group Check for salvage.
It lives in the starter's salvage container beside the ordinary salvage runs.

### Requirements

1. It is created and written only by the active GM, in the actor's salvage container.
   A write from any other client is refused with `ACTIVE_GM_REQUIRED` and writes nothing.
2. It carries the run lifecycle fields (§ Versioned Run Lifecycle), at `runRevision` 0 and `completionMode: manual` when it opens, and every later write advances `runRevision`.
   A salvage run carrying both `lifecycleVersion` and `groupCheck` is a Group Salvage Run, whatever either holds.
   An ordinary salvage run is never created with both.
3. It records the starter's actor and user, so a GM who opens it for a player records the player.
   It opens only with a `groupCheck` of kind `salvage` that reads `open`.
4. It keeps `termsSnapshot`, the salvage terms accepted at open: the component, and the system's salvage mode and salvage check as they stood then.
   A later edit to the component or the system changes no run already open, and a write never changes the terms.
   The terms are dropped when the run is archived, as a crafting run's are.
5. It records its execution journal and uncertain receipts as a version-1 crafting run does, and the same guards refuse a stale, paused, recovering or journal-held write, except that a paused run may end.
6. `SalvageRunManager` provides `reconstructVersionedExecutions`, by the rule every run manager shares, which succeeds and changes nothing for salvage runs without lifecycle fields.
7. An ordinary salvage, a timed-salvage resume, the startup cleanup pass and the discard of a phantom run never reuse, complete, discard or prune a Group Salvage Run, active or archived.
   The salvage manager's lookups of one active run, by run id or by component, read as if it were absent, and history normalization keeps it unchanged.
   The history limit counts an archived Group Salvage Run as it counts any salvage run, so an old one is dropped, as an old crafting run is.
   Its lists of active and archived runs include it, so the Journal lists it, with no ordinary execute, pause, resume or cancel.
8. A GM delete of its crafting system or component treats it, active or archived, as it treats any salvage run.
   When the delete archives an active one, the archived copy is `cancelled` and one revision on.

#### Scenario: A plain salvage beside an open group check

- **WHEN** a character holding a Group Salvage Run for a component salvages that component with none in stock
- **THEN** the salvage is refused as short of stock and the Group Salvage Run is unchanged

## Group Check Open, Finish and Cancel

In this section the check is a crafting group check, and the opener is the user who opened it.

### Requirements

1. A `start` carrying `payload.group` opens a check on the new run of the addressed actor, who is its starter.
   `payload.group` holds `asked`, `assignments` and `starterOnly`, and the rules of § Group Check Participation are applied before the run is created.
   The record's `id` is the start's request id, `openedAt` the world time, `openedByUserId` the sender's id, and the reply names the id as `detail.checkId`.
   The run's `completionMode` is `manual`.
2. An open is refused, and nothing is written, when:
   - the starter is a synthetic token actor (`token-actor-refused`), or not a world Actor (`host-not-found`);
   - the subject is not a group subject, or is a multi-step recipe, an iterative recipe or an alchemy recipe (`group-check-ineligible`);
   - the check closes after a duration (`group-duration-unavailable`);
   - the world time cannot be read (`world-time-unknown`);
   - the asked characters, assignments or `starterOnly` break a rule of § Group Check Participation, which answers that rule's own reason;
   - the starter already holds a check for the subject (`already-open`, naming that check's id as `detail.checkId`).
3. A start without `payload.group` of a required subject answers `group-check-required`.
   An execute of a run that holds no check answers it only when the terms the run accepted require a group, and a run that accepted no terms is never refused.
4. On a timed subject the group start begins the stage as any start does, taking its inputs, and holds no check.
   `openGroup`, sent by the starter's owner once the stage's time is up and its roll can be made, opens the check on that run and answers its id as `detail.checkId`.
   An `openGroup` before then answers `group-stage-not-ready`.
5. The completing roll crafts in the same claimed command, under a second execution grant for the host run.
   That grant binds the starter, the host run, the command's request id and the run revision read after the roll was recorded.
   The craft grades the combined result (`resolution-modes` § Combined Group Result) as the engine grades any craft, sent as the opener, whoever sent the command.
   A `contribute` or `finish` carrying a Tool station's `presentTools` crafts with that station present, as an open carrying one takes its materials with it.
   A staged check consumes its inputs on a failed craft, whatever the failure-consumption setting says.
6. The craft archives the run in one write, with the check `finished` and its `closedAt`.
   A completing roll answers `detail.finished`, and `detail.finishReason` when the craft did not land.
7. When the craft is refused or fails to land, the check stays open and complete, and a `finish` by the starter's owner or a GM crafts it later, once.
   A `finish` whose craft does not land answers `craft-refused`, or the engine's own reason, and `stage-not-executable` when the stage cannot be run.
8. A `cancel` of a run holding a check is sent by the starter's owner or a GM, and archives the run `cancelled` with the check `cancelled`.
   It answers `check-closed` when the run, read again under the claim, is no longer active or no longer holds a check.
   A non-GM's cancel of a damaged check answers `check-damaged`.
   A cancel of a check stored closed on a run that is still active resumes the close: it returns what the close had not returned, and archives the run.
   The reply's `refunded` is true only when every material and all the currency taken came back, and `partialRefund` is true when the check returns materials and some did not come back or may not have.

#### Scenario: A second open names the first check

- **WHEN** a starter opens a check for a recipe while a check for it is open
- **THEN** the open answers `already-open` with the first check's id, and no run is written

#### Scenario: A refused craft is finished later

- **WHEN** the completing roll is recorded but its craft does not land
- **THEN** the check stays open, and a later `finish` crafts once and closes it

## Group Check Materials

### Requirements

1. Only the active GM takes and returns materials, inside the claimed command.
2. With `setAside` on, the open takes the inputs of the chosen ingredient set, and `materialsTaken` is true.
3. With `setAside` off, the first stage roll takes them, or on a one-roll check the final roll, through the stage's start commit and before the roll is recorded.
   Before such a roll the GM checks the stock, and a short stock answers `materials-unavailable` before any roll is prepared.
   So a final roll whose craft is refused has spent its materials, and the check cannot be cancelled for a refund and rolled again.
4. On a timed subject the stage's start takes the inputs, and they count as set aside.
5. The materials include the stage's currency, which is taken and returned with them.
6. The finish spends exactly the stock taken and never takes again.
7. A cancel returns everything taken when no stage or final roll is recorded, and when the check is damaged.
8. Any other cancel forfeits the materials, whatever `features.refundOnPlayerCancel` says.
9. A failed one-roll craft follows the failure-consumption setting.
10. A return adds to the stack the take came from, or re-creates the item, with its component identity, when the stack is gone.
    Each write reads the stack's stored quantity, must be acknowledged, and keeps a receipt in the run's execution journal.
    A return to a source actor that no longer exists, or whose uuid names something other than an Actor, is logged and credited to no other actor.
    Writes across several stacks are made in order and compensated in reverse on failure.
    A write that fails is told apart from a missing source: a return that fails and is compensated answers `materials-return-failed` and changes nothing.
    A write or compensation that may have changed stock requires recovery, and so does a failed craft's own return of them.

#### Scenario: A cancel before any roll returns the inputs

- **WHEN** a check set aside two ore and its starter cancels it before any roll
- **THEN** the two ore are added back to the stack they came from

## Group Check Recovery

### Requirements

1. The take, the craft and a cancel's return are recorded in the host run's execution journal.
2. Commands run one at a time under the claim, so a journal that is neither committed nor abandoned, `planned` included, belongs to a command that stopped.
   While the host run is active and holds such a journal, or holds `recoveredExecutionJournal`, every command but a GM's cancel answers `check-recovering`.
3. A GM's cancel closes such a check in two steps.
   The first write moves the journal whole to `recoveredExecutionJournal` and deletes `executionJournal`, so no key of it survives the write.
   The second is the ordinary close, in its own journal, so a close that is retried never returns anything twice.
   A close that is itself interrupted replaces the recovered journal with its own, which holds what it planned to return.
4. What the close returns is read from the recovered journal, and under the rules of § Group Check Materials:
   - after an interrupted take, when no stage or final roll is recorded, the stage's start record when the stage started, otherwise the rows the take applied and the confirmed part of one it was applying, each with its component identity, and the currency the take spent;
   - after an interrupted close, the materials and the currency that close planned to return, each unless its own return had begun;
   - after an interrupted craft, only what a failed craft still owed under the failure-consumption setting, when its own return had not begun.
5. A reload during the craft settles the check by what the craft did:
   - when a result was made, the check reads `finished` and the run is archived with the status the craft's result gives;
   - when no result effect was applied, the check is closed `cancelled`.

   When any write of the craft but the run's own was still applying, nobody knows whether it landed, so the reply also says the close is uncertain.
6. A close answers `detail.finished` when it settled the check as finished, `partialRefund` when it returns materials and some did not come back, and `detail.uncertain` when a write may or may not have landed.
7. A reload after the completing roll is recorded and before the craft leaves the check open and complete, and a `finish` crafts once.
8. A reload after the craft finds the run archived, so the check reads `finished` and a `finish` answers `check-closed`.

#### Scenario: A GM closes a check whose take was interrupted

- **WHEN** the GM reloads between a take's two effects and a GM then cancels the check
- **THEN** the journal moves to `recoveredExecutionJournal`, what the take applied is returned once, and the run is archived `cancelled`

#### Scenario: A finish after a reload crafts once

- **WHEN** the GM reloads after a completing roll is recorded and before its craft
- **THEN** a later `finish` crafts once, and a second `finish` answers `check-closed`

## Versioned Run Lifecycle

Applicable crafting runs, including alchemy, and gathering runs share these optional persisted fields.
Salvage retains its existing contract, except a Group Salvage Run, which carries these fields and is written only by the active GM's command authority.

```js
RunLifecycle = {
  lifecycleVersion: 1,
  runRevision: number, // non-negative integer; starts at zero
  completionMode: "manual" | "worldTime", // new runs default to manual
  pauseState?: { pausedAt: number, remainingSeconds: number },
  pausedDurationSeconds: number, // starts at zero
  executionJournal?: {
    operationId: string,
    requestId: string,
    baseRunRevision: number,
    status: "planned" | "committed" | "recoveryRequired",
    intent: object | null,
    effects: Array<{
      effectId: string,
      kind: string,
      planned: object | null,
      phase: "planned" | "applying" | "applied",
      receipt?: object | null,
    }>,
    outcome?: object | null,
  },
  awardChoiceJournal?: object, // the `executionJournal` shape, holding the latest award-choice settle
  recoveredExecutionJournal?: object, // the `executionJournal` shape: an interrupted journal a GM's group check close moved aside; history normalisation keeps it whole, and trimming drops only whole runs
}
```

### Requirements

1. Only an absent `lifecycleVersion` selects legacy behavior, preserving existing consumption, refunds and automatic progression without migration or restamping.
A legacy crafting run's cancellation keeps its legacy refund semantics but is executed by the active-GM command authority; its command carries an expected revision of 0, and the run never gains `lifecycleVersion` or `runRevision`.
A present unsupported version remains readable and preserved, but mutation entrypoints refuse it before effects.
2. New applicable runs explicitly request version 1; ordinary legacy manager callers remain unstamped.
Accepted versioned mutations advance `runRevision`, and a stale expected revision is refused.
Revision validation is not a cross-client lock; authoritative command arbitration owns that boundary.
3. Pause records the current world time and remaining gate seconds, including zero.
Paused runs retain their selections and completion preference and never mature through world-time processing.
Resume reanchors readiness at the new world time plus the frozen remainder and accumulates paused duration.
4. Manual and automatic execution refuse paused runs; cancellation remains available while paused.
Recovery-required and unsupported-version runs refuse ordinary execution, cancellation and replay, except a GM's cancel of a group check (§ Group Check Recovery).
5. The shared execution-journal transition implementation persists the complete plan before effects, one effect as `applying` before invoking its seam, and its actual receipt as `applied` no later than the write that marks the next effect `applying` or commits the journal.
Consecutive transitions with no world write and no fallible step between them are persisted as one write: the plan with the first effect's `applying` marker, one effect's receipt with the next effect's `applying` marker, and the last receipt with the commit.
A no-op effect, whose seam is proven from state resolved before that write to write nothing, may instead be recorded `applying` then `applied` inside the next write with exactly the receipt its seam would return, and its seam is then not invoked.
Applied effects form a prefix; at most one effect is applying, and later effects remain planned.
6. Resuming execution after reload with an applying effect, failure after its invocation begins, or inability to persist its receipt requires recovery and never replays the uncertain effect.
A gathering pool effect is the exception: recovery re-reads its pool and settles it once under its Pool Write Key (`gathering-and-harvesting` §Gathering Terminal Settlement and Pool Write Keys, requirement 12), and every other effect stays recovery-required.
A normal observing-client refresh during live execution does not itself trigger recovery.
Committed requests return their recorded outcome.
A resumed versioned crafting stage rebuilds its Tool pairs from the plan in Tool order: each planned Tool item pairs with the first unpaired Tool it matches, and a Tool left without one was planned as the virtual station Tool (§ Session-Scoped Active Canvas Tool).
Until the Tool effect is applied, a missing or unmatched planned item refuses the resume with `STAGE_RECONSTRUCTION_FAILED`, rather than lending its usage or breakage to another Tool; once applied, the replay from the receipt does not refuse.
7. Gathering persists its terminal record with the planned execution journal before effects and updates receipts in that same history record by run ID.
That planned journal may already carry its first effect's `applying` marker.
It does not delay terminal history until effects finish.
8. Intent, effect plans, receipts and outcomes retain existing secret and blind-run redaction.
Authority request deduplication and safe prepare-token metadata live in the GM-owned authority ledger; the run record retains effect evidence.
9. Stage browsing is transient UI state and never changes the persisted executable stage index.
10. A terminal run accepts one kind of mutation, settling a pending award choice, once per choice.
Each settle advances `runRevision` and journals into `awardChoiceJournal`, which holds the latest settle and never replaces `executionJournal`.
Each settle's receipts are appended to the step that held its choice, or to the gathering run itself, so a later settle replacing the journal loses none of them.
A clean-up that forfeits an owed choice (Crafting Runs Flag requirement 5) also advances `runRevision`, without a journal entry.
An active run's settle journals there too, so the stage's committed journal, its `award-results` receipt and its committed replay are untouched.
The settle runs under a grant issued for `chooseAward`, a grant issued for another operation is refused, and a new request for a settled choice awards nothing.
Its effects are `award-choice` (kind `awardChoice`, planned `{ choiceId, picks }`, every pick's amount resolved before the first write), `settle-choice` (kind `settleAwardChoice`) and `post-chat` (kind `postCraftChat`).
A fresh settle is refused before its plan exists when a pick is unclaimable or fails the craft-time pre-flight, and every pick's amount and reward plan is resolved then, so `award-choice` only writes.
A resumed settle runs the plan it persisted and is not judged again.
The two journals exclude each other: neither a settle nor a stage plans while the other's plan is unfinished, each refusing `EXECUTION_IN_PROGRESS`, and the world-time sweep skips a run whose settle is planned.
Reload reconstruction reads `awardChoiceJournal` as it reads `executionJournal`, so an award choice interrupted mid-effect is recovery-required.
11. A GM MAY give a waiting versioned crafting run time without moving the world clock, through the authority's `advanceTime` command, whose attested sender MUST be a GM.
It applies only to a current, unpaused run whose current, non-iterative stage waits on a time gate, and is refused `RUN_PAUSED`, `ITERATIVE_STEP`, `RUN_NOT_WAITING` or `STALE_RUN_REVISION` otherwise.
It moves the gate's `availableAt` and `initiatedAt` earlier by the seconds used, at most the remaining wait rounded up to a whole second, so `availableAt` never passes the present and `requiredSeconds` is unchanged, and it advances `runRevision`.
The seconds used are whole, and a remainder under a second is given with them, so the gate is never left a fraction of a second short of due.
A gate already due is left unwritten, its revision included, and every second is reported unused; seconds never carry to a later stage.
The advance runs no stage: the matured stage is taken by world-time processing or a manual finish as any other.

### Authority Ledger and Recovery Boundary

Every version-1 start or mutation, and every cancellation of a legacy crafting run, MUST pass through the active-GM command authority, including an immediately executable public craft.
The authority refuses every other command on a run whose lifecycle contract is not current — legacy or unsupported — with the reason `unsupported-version`.
The authority MUST re-resolve the actor, sender ownership, source actors, run revision and executable stage under its execution claim before applying the operation.
The actor UUID identifies the command target; ownership MUST be checked against the attested sender rather than the executing GM's ambient `isOwner`.
A cancel restores consumed inputs only onto the crafting actor or the run's recorded component sources, which the sender's ownership was checked against; any other target refuses the cancel before reversal.
A local queue or revision comparison alone MUST NOT be treated as a cross-browser lock.

The authority requires exactly one GM-owned JournalEntry ledger.
Its flags replicate to player clients even when document ownership defaults to none, so they MUST contain no private prepared inputs or recipient-specific prompt or roll handoff data.
The active GM MUST provision it automatically when the world holds none, during boot recovery and at the start of the command path, and MUST then run boot reconstruction against it.
A non-GM realm MUST NOT provision a ledger and keeps its active-GM refusal.
Provisioning MUST use a server-assigned top-level `_id`, never a fixed one: only the embedded duplicate-`_id` check is enforced, so a fixed top-level `_id` silently overwrites the existing ledger and its durable request state.
A refused create — `JOURNAL_CREATE` is a revocable user permission — MUST surface its own availability reason rather than an unlabelled failure.

Duplicate ledgers MUST be resolved without a human wherever that is provably safe.
The active GM MUST rank candidates with a deterministic total order every session computes from the same stored values — a ledger holding durable evidence before a pristine one, then the server-assigned `_stats.createdTime`, then the lowest `_id` — where a pristine ledger is one with no recorded requests, no active prepare tokens and no claim page.
`_stats.createdTime` is a server wall clock and MUST NOT be read as "first created"; it is a shared value the order converges on.
Only a pristine non-winner may be deleted, and two or more ledgers holding durable evidence MUST remain `ledger-ambiguous` for a person to resolve.
Because the client world collection is broadcast-fed, arbitration MUST resolve candidates through an authoritative server read, issued GM-side only because that read is not permission-filtered, ranking its detached documents and acting by ID against the live collection.
A read that did not ANSWER — it rejected, or the client could not issue it — MUST yield an unsettled result and MUST NOT be collapsed to "the server reports none", because that answer is what authorises a create and two sessions reading through the same failure would each provision their own ledger.
Exhausting the retry passes without settling MUST also report unsettled rather than ambiguous, which asserts a second ledger nothing has observed.
A ledger deleted by a racing session mid-operation MUST be treated as replaced rather than failed: claim creation, receipt writes and prepare-token persistence MUST retry against the surviving ledger after relisting.
Because the claim page lives inside the ledger it was created on, a retry that lands on a replacement has lost the lock, so the command MUST re-acquire its claim there.
A command MUST NOT run on holding no claim on the ledger it is writing to: a re-acquisition that fails before the handler MUST refuse, and one that fails after it MUST settle as recovery-required.
A holder whose claim page is no longer its own, as its local copy shows or, before a write that would leave its request `recoveryRequired`, as the server shows, SHALL write no Run Authority state and delete nothing, and SHALL publish the availability the ledger then shows; a state write SHALL carry `reconciliations` only when that write changed them.
A claim page its local copy never showed SHALL be asked of the server, and an unanswered read SHALL leave the holder writing; a holder whose claim page is gone before its handler runs SHALL refuse as `claim-held`, as a lost re-acquisition does.
Explicit setup remains available as an idempotent ensure that returns the existing ledger rather than refusing it.

The ledger holds safe durable request outcomes and one-use prepare-token bindings, status, expiry and issuing GM and instance identities; an embedded JournalEntryPage with a fixed ID and `keepId` arbitrates the global execution claim.
The complete prepared evaluation and recipient-specific preparation reply MUST remain in the issuing authority instance and MUST be removed on consume, release or expiry.
A missing private snapshot after reload or GM handoff MUST refuse the token before evaluation or effects; the caller may prepare again.
A token past its expiry MUST be marked released in the ledger the next time the authority issues or consumes a token, so an expired token never stays active.
An interactive caller whose token is refused after its roll prompt MUST prepare again by re-sending its original command, at most three times per command, and MUST settle the answer already given under the fresh token when the fresh prompt descriptor is equivalent.
Two descriptors are equivalent when every field but the additional-dice offer is equal, the offer is present in both or neither and keeps its maximum, resource name, availability reason and reach, and its fresh limit still admits the dice the answer bought.
A fresh descriptor that is not equivalent MUST reopen the prompt with a notice that the roll's details changed, and dismissing that prompt MUST release the fresh token.
The refusal reaches the player only when the retry limit is exhausted, and a preparation that itself fails MUST answer its own reason.
Another tab of the same elected GM MUST stay silent before claim and reply for a token or preparation replay issued by its peer, while committed execution MAY replay its safe durable outcome without another effect or roll handoff.
Under the active-GM claim, bootstrap MUST scrub legacy persisted private bindings and recipient-specific response fields and invalidate their prepared tokens.
`keepId` is load-bearing: without it the server discards the fixed ID silently, and the cross-browser lock stops existing rather than failing.
A claim MUST NOT expire on age alone, because an interrupted operation may already have produced irreversible effects.
Its standing is judged from the REQUEST it guards, read from the ledger's own durable request state, within a bounded live window longer than the most a caller waits before treating a reply as unknown.
Inside that window the claim is live and `claim-held` is the correct, honest refusal, until a recovery pass releases a companion operation's claim whose request settled `recoveryRequired`.
Past it the active GM MUST release a claim whose request is `settled`, `abandoned` or `reconciled`, or whose request was never recorded at all, because the operation it guarded provably finished or never began and the claim only leaked; that release is automatic, requires no console call, and MUST happen during boot recovery so a world already holding a leaked claim heals itself.
Every other case MUST retain the claim and MUST keep requiring `reconcileJournalRunAuthority` — an uncertain effect, an unreadable acquisition stamp, an unknown status, and in particular a still-`processing` request whose holding session can no longer be running it, whose effect may be half applied — except a companion operation's claim whose request settled `recoveryRequired`, which a recovery pass releases.
Only the elected GM releases; another realm judges the same claim for its own availability and writes nothing.
An automatic release MUST be confined to the provably-leaked case, and to a companion operation's claim whose request settled `recoveryRequired`, since its handler returned and its record keeps the uncertainty, because releasing a claim that should have been kept is a data-integrity failure and is worse than the block it removes.
A companion operation's claim is one whose request records an `operationId` other than its request id; a coincidental match fails safe, because the claim is then left for a GM.
An entry recorded by companion-api § Companion Operation Recovery carries `origin: 'companionRecovery'`; a GM's entry carries none, and reconciliation refuses that origin as `claim-mismatch` for any other claim, writing nothing.
With that origin, reconciliation also refuses as `claim-held`, writing nothing, a live claim whose request another browser of the same GM issued, read from the request's `issuerInstanceId` and `issuerGMId`, and its delete needs the server's answer to the claim read.

The ledger MUST stay bounded.
A `settled` request record MUST be removed once it is older than the retention window, or once it is beyond the newest retained settled records and older than the late-reply window, and so MUST a companion operation's `reconciled` request, aged from its `reconciledAt`, and a `consumed` or `released` prepare token once its expiry is older than the retention window.
A record or token with no finite settlement or expiry stamp is never removed.
A `processing`, `recoveryRequired`, `reconciled`, `abandoned` or unknown-status request and an `active` token MUST NOT be removed, except a companion operation's `reconciled` request, as above, and pruning never removes the record its own write settles, so a ledger in use never becomes pristine.
The reconciliation log keeps only its newest entries, while each request a reconciliation disposed of keeps its `reconciled` or `abandoned` record, except a companion operation's, which retention removes.
Removal rides on a command's settled-state write, never on a recovery-required one, and MUST NOT add a server round trip.

Releasing a claim MUST confirm it server-side before dispatching the delete, through the same authoritative read the ledger arbitration uses, scoped to the one ledger.
The server confirmation MAY be dispatched together with the command's settled-state write, but the delete MUST NOT be dispatched before both have answered, and a confirmation read from a ledger the settled write did not land on MUST be taken again.
The embedded page collection is broadcast-fed and can still show a claim the server has already removed, and a delete naming an absent ID raises a user-visible Foundry notification that no caller can suppress, because the socket layer reports the error before it rejects the promise.
A claim the server no longer holds MUST be reported as released rather than refused, which is what reconciliation already reports for that same state, while a claim that survived its delete MUST still report failure and a page another claim ID holds MUST NOT be deleted by any caller.
The acquire keeps the duplicate embedded-`_id` rejection, which alone resolves the simultaneous-acquire race atomically, because ordinary contention never reaches it: a live claim is refused as `claim-held` before any create is dispatched.
This arbitration and the execution journal are not a transaction across Foundry document writes, macros and publications, and MUST NOT be described as atomic execution or automatic rollback.

Boot reconstruction MAY scan orphaned execution journals only under an exclusively acquired claim when no prior claim exists.
An ordinary observing-client refresh MUST NOT reconstruct a potentially live execution.
For a retained claim, `reconcileJournalRunAuthority({ claimId, disposition })` requires the active GM, the exact claim ID and a disposition of `reconciled` or `abandoned`.
It MUST reconstruct that claim's matching execution evidence and durably record the disposition before releasing the claim.
For a companion request id the reconstruction finds nothing, and the operation record is settled after the release, under a fresh claim; skipping orphan reconstruction is then safe, since one claim exists at a time and that claim guarded no run journal.
Reconciliation releases the authority claim only; the prior request remains non-replayable and any uncertain run effect remains recovery-required.
A gathering pool effect is the exception: reconciling the claim also runs that recovery, which settles each pool effect once under its Pool Write Key and never replays the request (`gathering-and-harvesting` §Gathering Terminal Settlement and Pool Write Keys, requirement 12).
For a companion operation's claim, a recovery pass then continues the operation under a new request; that is not a replay of the prior request, and a due macro replay follows companion-api § Companion Macro Replay.
A retained claim can block other versioned runs, and its availability reason MUST remain visible.
The GM affordance that clears a retained claim MUST be offered wherever a GM views a live run while a claim is RETAINED, whichever run that is and whatever reason that run itself reports — the run holding the uncertain effect included, whose own evidence names its block.
A retained claim need not belong to any run: boot reconstruction acquires it under a request that guards no run, and a start the claim refuses creates none.
The affordance that clears it is therefore not confined to a live run's view.
When a GM's Craft, Brew or Gathering Attempt is refused with `recovery-required` while the authority's cached availability carries a retained claim, that surface MUST offer the same disposition prompt.
The prompt MUST default to cancelling, a chosen `reconciled` or `abandoned` MUST be recorded through `reconcileJournalRunAuthority({ claimId, disposition })`, and cancelling MUST record nothing.
The surface MUST stay busy while the prompt is open, so a second start cannot open a second prompt.
Releasing the claim MUST NOT replay the refused start.
A player, a GM when no claim is retained, and a refusal for any other reason see only the refusal notice.
A LIVE claim offers no such affordance, because a command is still running and waiting is the only answer, and a viewer who is not a GM is never offered one.
A GM who is not the active GM may be offered it, and `reconcileJournalRunAuthority` refuses that release.
Native Reconciliation is distinct from Claim Reconciliation: it applies only to a legacy run, which holds no claim at rest; a legacy cancel that fails by throwing retains the authority's claim like any other command, and Claim Reconciliation clears that claim.
Unlike claim reconciliation, it ends that run's recovery-required state while its settlement stays `uncertain`.
Native Reconciliation leaves the retained-claim affordance unchanged.

A published availability answer is a cached derivation, not a fact a surface may hold indefinitely.
A refusal is true while it holds and MAY be published freely, but when it LIFTS the authority MUST announce the lift, because that is the moment every reading taken of it became false.
A surface that captured a refusal MUST re-derive on that announcement, so a refusal naming a claim can never outlive the claim it names.
This MUST NOT be implemented by polling or by re-deriving on every read.

A refusal raised by an in-memory lifecycle guard before any document write MUST be reported as a refusal and MUST release its claim, even when the operation had already redeemed a mutating execution grant: redemption records intent, not an applied effect.
An operation that fails by throwing remains uncertain, MUST retain its claim, and MUST stay recovery-required until reconciliation (for a companion operation's claim, a recovery pass's release counts as reconciliation).
The recovery rule MUST NOT be widened beyond the provable pre-write case, because releasing a genuinely half-applied effect is worse than the block it removes.
A companion operation's claim is the one exception: its record, not the claim, keeps the effect observation-only.

Command replies MUST use transport-level recipient routing as well as attested-GM and recipient/session/request/run/revision correlation.

A caller's wait for a reply is a liveness wait, not a bound on the command.
The GM handling a command MUST send the sender a progress acknowledgement (`fabricate.journalRun.progress`) once it holds the command's execution claim, and MUST repeat it at a fixed interval and as its ledger and run writes resolve until it replies or ends silent, under the same recipient routing and correlation as a reply, carrying no command data.
An acknowledgement is never a reply and settles nothing, and a handler that ends silent sends none after.
The caller MUST treat the reply as unknown after a silence longer than the command timeout or after the maximum wait, whichever comes first, and the maximum wait is shorter than the claim's live window.
A correlated reply that arrives after the caller gave up, within a bounded late-reply window, MUST be reported to the player once: the success sentence when it succeeded, else the shared refusal sentence.
A late reply that requires a check, cancels or releases a check is not reported, nor one whose request the caller has re-sent.
A late success that carries an evaluated-roll handoff posts it once, as an on-time reply would.

The authority ledger MUST NOT be copied into actor flags or reply payloads.
Initial prompt redaction MUST use the initiating viewer's current entitlement before returning protected identity, image, formula, DC or modifier information.
Post-commit evaluated-roll handoff MUST independently recheck entitlement against the current actor, viewer and run; that later check cannot protect an already-disclosed initial prompt.
Secret checks MUST use generic local prompts, GM private posting and sanitized transition replies without serialized roll data, except that a contribution records its total, and on a roll-under check its own target, under § Group Check Commands.
Non-secret entitled handoffs carry already-evaluated roll data for initiating-client posting, never client-supplied authoritative totals or awards.

## CraftingRun

### Purpose

Represent one actor-scoped crafting execution instance, including resumable in-progress state and final outcome metadata for history.

### Properties

```js
CraftingRun = {
  id: string,
  actorUuid: string,
  userId: string, // initiating user
  // The progressive stage order a versioned run resolves in: result ids of its recipe, each once.
  // Absent or null is the authored order, for a run with accepted terms. It replicates with the run flag (`resolution-modes`).
  resultOrder?: string[] | null,

  craftingSystemId: string,
  recipeId: string,

  status: "inProgress" | "waitingTime" | "succeeded" | "failed" | "cancelled",

  startedAt: number,
  updatedAt: number,
  finishedAt?: number,

  currentStepIndex: number | null,
  steps: CraftingRunStepState[],

  componentSourceActorUuids: string[],

  // The recipe, crafting-check and iterative terms the run accepted at start; see requirement 5.
  termsSnapshot?: {
    recipe: object,
    craftingCheck: object | null,
    iterative?: { version: number, counters: object[], actions: object[], check?: object,
                  statuses?: object[], everySession?: object[] },
  },

  // Native Reconciliation's record; see requirement 6.
  gmReconciliation?: { disposition, userId, userName, note?, stepIndex: number },
}
```

### Requirements

1. `id` must be unique within `Actor.flags.fabricate.craftingRuns.active` and within the actor's history entries.
2. `currentStepIndex` must be `null` for terminal statuses (`succeeded`, `failed`, `cancelled`).
3. `status` must be `waitingTime` when progression is blocked only by elapsed time.
4. `finishedAt` is required for terminal statuses and must be absent for non-terminal statuses.
5. `termsSnapshot`, when present, captures the recipe and crafting-check terms the run accepted at start: `recipe` is the run's recipe as serialized by `Recipe.toJSON()`, and `craftingCheck` is the owning system's `craftingCheck` config as it stood at that moment, or `null` when the system authors none.
   It is written once, at run creation, and is never updated by a later edit to the live recipe or system.
   Its `recipe.craftingSystemId` records the system the run began under and selects nothing while the live recipe exists: resolution takes the live recipe's system, and uses the recorded one only for a deleted recipe (`recipes-and-steps/spec.md` § A begun run keeps its accepted terms requirement 7).
   It is absent for a recipe that could not serialize itself and for any run begun before this field existed, and resolution for such a run falls back to the live recipe (`recipes-and-steps/spec.md` § A begun run keeps its accepted terms).
   Each result in `recipe` keeps its `disclosure`, so what a run records and owes reads `hidden` as the run began.
   It is removed from the run record when the run completes, before the record is archived to history, so a history entry never carries it.
   `termsSnapshot` also carries `iterative`, written only for an iterative system as `{ version, counters, actions, actionAdjustments?, componentRules?, prerequisites?, check?, circumstances? }`, the library subset the recipe's steps can reach plus the counters its circumstance rolls read while circumstances are on, with the library's `check` when it authors one and its `circumstances`, on or off, whenever it holds them, so a begun workpiece keeps its table, ranges and bonuses.
   `actionAdjustments` holds those whose `from` can match a reachable action (by the `resolution-modes` § Action Adjustments match), plus every one kept as authored; `componentRules` holds the entries whose component a component option of the recipe names, alternatives included; and `prerequisites` holds the resolved definitions, from the Character Prerequisite read union, of every id a reachable action names, so a later world edit or delete changes no begun workpiece.
   An id the union does not resolve is not snapshotted, and each of the three keys is written only when non-empty.
   A begun workpiece therefore keeps the check switch, the Landing Outcome and each action's `difficulty` it started with, and a recipe's `actionDifficulty` rides `termsSnapshot.recipe`.
   It carries the library's `statuses` and `everySession` whole when the library holds them, because `@status` and rules can name any status.
   It never carries `sessionSupply`, a character resource read live from the system, while a step's `rest` rides `termsSnapshot.recipe`, so a begun workpiece keeps the rest it started with.
   Its `actions` are the union of the actions each step allows, where a step allowing `all` reaches every action, and its `counters` are those a Counter Instance or a reachable action names, in library order.
   It is absent for every other system, and it is removed at archive with the rest of the snapshot.
6. `gmReconciliation` is written only by Native Reconciliation of an uncertain legacy stage, only on a `cancelled` history entry.
   Its `disposition` is `reconciled` or `abandoned`, `userName` is `null` when unknown, and `note` is trimmed, at most 500 characters and omitted when blank.
   `stepIndex` names the stage whose uncertain settlement was closed, because archiving nulls `currentStepIndex`.
   A record without a valid `stepIndex` reads as absent.

## CraftingRunStepState

### Purpose

Represent current and historical execution state for one recipe step within a crafting run.

### Properties

```js
CraftingRunStepState = {
  stepId: string,
  stepName: string,
  index: number,

  status: "pending" | "inProgress" | "waitingTime" | "succeeded" | "failed",

  startedAt?: number,
  updatedAt: number,
  completedAt?: number,

  // Time gate tracking (for step.timeRequirement)
  timeGate?: {
    requiredSeconds: number,
    availableAt: number, // timestamp when step can complete
    initiatedAt: number, // timestamp when step began
  },

  selectedIngredientSetId?: string,

  // Versioned current-stage intent; validated again against live requirements before spending.
  selectionPlan?: {
    selectedIngredientSetId: string | null,
    ingredientOptionOverrides: Record<string, { optionIndex: number, heldItemId?: string }>,
    ingredientEssenceAllocation?: {
      stepId: string,
      ingredientSetId: string,
      allocation: Record<string, number>, // physical item key -> units
    },
  },
  selectedRequirementSnapshot?: object, // full selected authored set, including route/currency/tag/essence

  // A started step of an iterative run; see Iterative Step State below.
  iterative?: IterativeStepState,

  // Optional permitted historical meaning and purpose; never a live narrative lookup.
  resolutionSnapshot?: { kind: "check" | "ingredients" | "none", mode: string, product?: "sum" | "count", direction?: "over" | "under" },
  presentationSnapshot?: { name: string, description: string },
  currencySpends?: Array<{ unit: string, amount: number }>, // applied settledSpends only
  essenceSpend?: {
    labels: Record<string, string>, // essenceId -> captured label
    carriers: Array<{
      actorUuid: string | null, itemUuid: string, quantity: number,
      name: string | null, img: string | null,
      contributions: Array<{ essenceId: string, amount: number }>,
    }>,
  },

  // START-phase consumption snapshot for a time-gated step, written when the stage STARTS
  // and read at resolution (source items are already deleted) and by the cancel reversal.
  // Its presence is what makes a versioned stage STARTED, and therefore locked.
  // Absent for instant / non-timed steps and on pre-snapshot historical records.
  preparedConsumption?: {
    selectedIngredientSetId: string | null,
    currencySpends: Array<{ unit: string, amount: number }>, // SETTLED spends only
    resolvedEssences: object,
    essenceEnabled: Record<string, boolean>, // COMPLETE map over every resolvedEssences key
    consumedSummary: Array<{
      itemUuid: string | null, actorUuid: string | null, quantity: number,
      name: string | null, img: string | null, componentId: string | null,
    }>,
    // Versioned only: the rehydratable consumed-item snapshots the resolution rebuilds
    // its essence transfer, awards and history from, and the captured carrier spending.
    consumedSnapshots?: Array<object>,
    essenceSpend?: { labels: object, carriers: Array<object> },
  },

  // Legacy authored ingredient requirements snapshot, captured at run creation (`_buildStepStates`).
  // Component-backed ingredients of the step's primary (first) ingredient set only; tag /
  // essence requirements carry no component id and are omitted. Persisting the stable ids
  // keeps a history entry's requirements intact after the recipe is later edited or deleted.
  // Absent on pre-snapshot historical records. Name/img resolve at projection time from the
  // still-live crafting system's components.
  requirements?: Array<{
    componentId: string,
    quantity: number,
  }>,

  lastCheckResult?: {
    success: boolean,
    reason: string,   // user-friendly text returned by the macro explaining the result
    outcome?: string, // routedByCheck mode / alchemy tiered check mode
    value?: number,   // progressive mode
    data?: object,
  },

  consumedIngredients?: Array<{
    actorUuid: string,
    itemUuid: string,
    quantity: number,
    name?: string | null, // captured at consume time; absent on pre-capture historical records
    img?: string | null,  // captured at consume time; absent on pre-capture historical records
    componentId?: string | null, // captured on the timed-step FINISH path (and legacy refs); a projection name/img fallback
  }>,
  // Flattened tool-breakage evidence written by `_applyToolBreakage`. Each entry
  // is one tool's usage/breakage record; `componentId` and `broken` are load-bearing
  // consumer-side (the salvage chat card filters `broken === true` and resolves
  // `componentId`, and the Run Journal reads them).
  usedTools?: Array<{
    actorUuid: string | null,
    itemUuid: string | null,
    quantity: number,
    componentId: string | null,
    toolId?: string | null, // recorded library reference, not physical Item identity
    broken: boolean,
    // checkDriven-only evidence:
    authority?: string,
    reason?: string,
    triggerId?: string,
    checkId?: string,
    // skip/marker fields:
    virtual?: boolean,     // no owned item resolved
    spared?: boolean,      // matched but not broken
    skippedImmune?: boolean,
  }>,
  // A resting iterative step's Tools as its goal used them, written by `hold-rest` beside
  // `usedTools`, for the rest's settlement to award and post with: each one Item snapshot
  // `{ actorUuid, itemUuid, data }` and its Tool's JSON.
  toolPairs?: Array<{ item: object, tool: object | null }>,
  // An Iterative step's Tools as its craft card names them, one per Tool it used with an Item,
  // written when the step completes; absent on a step that predates it, which reads as none.
  toolsUsed?: Array<{ componentId: string | null, itemUuid: string | null, name: string, img: string }>,
  createdResults?: Array<{
    actorUuid: string,
    itemUuid: string,
    quantity: number,
    name?: string | null, // captured at award time; absent on pre-capture historical records
    img?: string | null,  // captured at award time; absent on pre-capture historical records
  }>,

  // What a `currency` and a `knowledge` result awarded; absent on a step written before
  // it and on a step whose routed set held neither. `amount: 0` is an empty award with no write.
  // `unitName` and `recipeName` are captured at award time, as `createdResults` names are.
  currencyCredits?: Array<{
    resultId: string, alternativeId?: string, unit: string, amount: number,
    rolled?: { formula: string, total: number }, label?: string, reason?: string, unitName?: string,
  }>,
  knowledgeGrants?: Array<{
    resultId: string, alternativeId?: string, recipeId: string,
    outcome: "granted" | "alreadyKnown", recipeName?: string,
  }>,

  // What a result-side choice group awarded, and the pick a group whose chooser is the player
  // still owes; absent on a step written before it and on one whose set held no group.
  // `choiceId` is the carrier's `Result.id`, `count` the resolved N rather than the authored count.
  groupAwards?: Array<{
    choiceId: string, chooser: "playerChooses" | "rolled", awardStrategy: "anyOne" | "upTo",
    count: number, countRoll?: { formula: string, total: number },
    selections: Array<{ alternativeId: string, roll?: { formula: string, total: number } }>,
  }>,
  pendingAwardChoices?: Array<{
    choiceId: string, resultGroupId: string | null, resultRowId?: string,
    awardStrategy: "anyOne" | "upTo", count: number, countRoll?: { formula: string, total: number },
    alternatives: Array<object>, // the alternatives as snapshotted at award time, without ranges, each keeping its disclosure;
                                 // an All-of Alternative as `{ id, allOf }`, its rows snapshotted
    picks?: string[], settledAt?: number, outcome?: "awarded" | "forfeited",
  }>,

  failureReason?: string,
}
```

### Requirements

1. `index` must be contiguous and zero-based within a `CraftingRun.steps` array.
2. `timeGate` is only valid when the corresponding recipe step has `timeRequirement`.
3. `timeGate.availableAt` must be `> initiatedAt` when both are present.
4. `completedAt` is required when `status` is `succeeded`, or `failed`.
5. `lastCheckResult.outcome` is only valid in `routedByCheck` mode (and in alchemy when `checkMode` is `tiered`); `lastCheckResult.value` is only valid in progressive mode.
   An executed formula result's `data` preserves raw `total` and existing `dc` and adds `product`, `direction`, `comparison`, `target`, `margin`, `successes` and `cancelled`.
   A summed result's `direction` is the executed `over` or `under`; `successes` and `data.cancelled` are null for it, and `data.cancelled` counts cancelled successes rather than the top-level prompt-abort sentinel.
   `data.dc` names only a fixed target; an attribute result carries `dc: null` and its number in `data.target`.
   A simple result targets its effective target, which under sum/under includes the settled `targetDelta`; a relative routed result targets the effective threshold of the roll-matched tier, including the tier a below-every-threshold total is clamped to, before forcing or stepping, or null when no tier is matched or clamped to; fixed routed, Otherwise and progressive results have null target and margin, and progressive comparison is null.
   A non-null margin is benefit-positive — raw total minus target over, target minus raw total under — even when forcing changes the disposition.
   A check result of any kind — pass/fail, progressive or routed; sum or count — records `data.forcedOutcome: 'success' | 'failure'` when a trigger decided the outcome or, on a routed check, rerouted it to the best succeeding or worst failing tier; it is absent otherwise.
   Error, prompt cancellation, missing engine and empty formula exits preserve their prior result shape and omit these new execution fields.
   A target refusal returns `success: false` with `misconfigured: true` and `data.targetRefusal` naming its reason, and carries no executed fields.
   An executed result's `data.preRolls`, when present, is an ordered array of `{ source, label, expression, total, destination }` for separately evaluated modifiers; the main `total` and `diceGroups` still describe only the authored check roll and its appended terms.
   Error, prompt cancellation and unrolled exits do not fabricate pre-roll evidence, and a secret prepared check omits it.
   A summed result with a target, other than a roll-high one against a fixed DC, also records `data.targetSource` (`fixed` or `attribute`) and `data.targetTerms`, an ordered array of `{ kind: 'anchor' | 'adjustment' | 'multiplier' | 'benefit', value, source?, label? }`.
   The first term is the anchor — the fixed anchor, or the character value after any macro — followed by the difficulty step and then each settled roll-under benefit with its router `source` (`tool`, `circumstance`, `biome`, `library`, `situational`, `advantage` or `group`); an `adjustment` or `multiplier` term carries `label` when a tier supplied it (the recipe's selected check tier, or the relative tier the roll matched), and anchor and benefit terms carry none.
   Folding the terms in order — an adjustment added and a multiplier applied, each rounded down, then each benefit — and then every `preRolls` entry whose `destination` is `target` reproduces `data.target` exactly.
   A character-value result also records `data.targetExpression`, the typed formula trimmed, and `data.targetActor`, the rolling character's name, each only when present.
   None of these is recorded for a result with no target (a fixed range, an Otherwise tier or progressive), a refusal, a legacy record or a secret prepared check.
   A `product: "count"` result's `data.dc` is always null, `data.target` is the effective per-die threshold (never null, even for a fixed-range or progressive result), `data.comparison` is the per-die comparison, `data.successes` and numeric `data.cancelled` count qualifying and cancelling dice, `total` is the raw net (qualified minus cancelled), and `margin` is `total` minus the required count of the tier the roll matched — simple: the required count; relative: required plus `outcome.dc`; null for a fixed-range, progressive or zero-pool result, all before forcing or stepping.
   A zero-pool count result carries `zeroPool: true` with a null `total`, `successes`, `cancelled` and `margin`, no main Roll, and the same populated `target` and `comparison` a rolled result on the same check would carry.
   A count refusal carries `misconfigured: true`, `data.targetRefusal` naming the reason and `data.refusedInput` naming the input (`'base' | 'threshold' | 'die' | 'explode' | 'cancel' | 'pool'`), and no executed evidence, exactly as a sum target refusal does.
   An executed count result's `data.boughtDice`, when present, is `{ count, source }`: the integer dice bought for that roll, at least 1, and `'path' | 'macro'` (`resolution-modes/spec.md` § Additional Dice).
   It is omitted when no die was bought and never written as 0 or null.
   It never carries the resource path, a macro UUID, the resource name or an amount.
   An `explode-unbounded` refusal raised after a spend also carries it, because the spend stands.
   A main Roll that throws after a spend refuses with `data.targetRefusal: 'roll-failed'`, the error in its message and `data.boughtDice`, never a failed check.
6. `failureReason` is required when `status` is `failed`.
   An iterative step's terminal failure sets `failureReason: 'iterativeFailure'`, a stable code, unlike the free text other modes write, and every display localizes it and never prints it raw.
   An iterative step carries no `lastCheckResult`.
7. `preparedConsumption.currencySpends` records what was actually deducted, never what was intended.
   It is the sole input to the cancel reversal's refund, so a spend that did not settle must not appear in it; an empty array is the correct record for a step whose currency deduction settled nothing.
8. `preparedConsumption.essenceEnabled` records each contributing essence's `enabled` state as it stood at START, and the FINISH phase evaluates the essence behaviour gate from it rather than from the live definitions.
   Evaluating at FINISH would let a mid-run GM toggle change the outcome of a craft whose inputs are already consumed.
   It is a **complete** map over every key in `resolvedEssences`, not only the disabled ones, because run persistence is a flag merge that cannot delete a key inside a surviving run and an omitted key would resurrect with its old value.
   An ABSENT map — a run armed before the field existed — reads as all-enabled.
   A collapsed multi-step chain has no such snapshot at all, because it consumes nothing when its single gate is armed and executes every step live at maturity; it therefore evaluates enabled-ness at maturity, consistent with its already-live essence resolution.
9. `currencyCredits` and `knowledgeGrants` are each absent on a step written before these fields existed, and an older build ignores them.
   They are written by the versioned `award-rewards` effect, which follows `award-results` and is planned only when the routed set holds a currency, knowledge or choice-group result, and by the unversioned award paths right after their items.
   A credit is written through the world strategy's own writer.
   Under `actorProperty` the credit and the marker `{ runId, effectId: 'award-rewards', resultId, index }` ride one `actor.update`; an `actorInventory` credit is proven by the balance delta and a `macro` credit by nothing, and neither writes a marker.
   `runId` is the run's id on every path that holds a run, and `index` is the credit's position in the step's reward plan.
   A craft refuses a reward its world cannot honour before anything is consumed, at the run's start and again when a later stage starts: an unconfigured unit, currency off, a credit the writer would refuse without writing (a synthetic-token crafter, `creditNotConfigured`, `currencySourceMissing`, `balanceUnreadable`), a taught recipe outside the system, and `knowledgeNotObservable`.
   An interrupted reward step is recovery-required and never replayed; on the unversioned paths the credits and grants it confirmed stay in `currencyCredits` and `knowledgeGrants`, never as `createdResults` rows.
10. `groupAwards` and `pendingAwardChoices` are each absent on a step written before these fields existed, and an older build ignores them, so an unsettled choice is stranded there.
   A gathering run holds the same two fields at its top level, with no steps; an older build drops them, and its history limit can then drop the run, so an unsettled gathering choice is lost there rather than stranded.
   `award-results` writes them into its receipt, and the step persists them when it finalizes; `award-rewards` is planned whenever the routed set holds a choice group, because a group's draw is rolled after the plan is persisted.
   A rolled group's draws award through each alternative's own kind, so a drawn credit or grant names the carrier as `resultId` and the alternative as `alternativeId`.
   A drawn or picked All-of Alternative awards every row once per draw, each through its own kind and with its own rolled amount; `selections[].alternativeId` names the All-of Alternative, and a credit or grant names the row as `alternativeId`.
   A pending All-of Alternative is claimable only when every row is; an older build reads its snapshot, which holds no `kind` of its own, as unclaimable.
   An N of 0 records an empty `groupAwards` entry and leaves no pending choice.
   A pending choice records the carrier's linked `resultRowId`, so an Item its settle awards carries the same `resultRowId` a stage draw does.
   A member's snapshot keeps its `disclosure`, normalized as a hideable one, so a pick owed under a hidden term stays hidden and is recorded when it is settled, whatever the live recipe says by then.
   A pending choice is settled exactly once, writing `picks`, `settledAt` and `outcome` onto its entry and appending the award's receipts and a `groupAwards` entry to the same step.
   For a settled choice whose chooser is the player, that entry's `selections` lists the picks in pick order, none carrying a `roll`, and its `count` is the resolved N; a forfeited choice's entry lists none.
   A settled entry stays in `pendingAwardChoices` as the record of its choice.
   A choice with no claimable alternative settles `forfeited`; claimability is judged at settle time, and an alternative whose component or Item is gone, whose credit the world writer would refuse, or whose taught recipe is gone, outside the system, unobservable or already known is not claimable.
   While an unsettled choice has a claimable alternative, a later stage's start and execute refuse with the blocker `awardChoicePending`, and the world-time sweep skips the run by that same predicate.
   A run holding an unsettled choice survives the history limit, and a prune that would drop it forfeits the choice instead (Crafting Runs Flag, requirement 5).
   A versioned step carries no `historySettlement`, so nothing reads an owed step's awards as complete before the settle.

#### Iterative Step State

```js
IterativeStepState = {
  version: number,
  counters: Array<{ counterId: string, value: number }>,
  // Active Workpiece Statuses in first-application order; remaining is null until removed.
  statuses: Array<{ statusId: string, remaining: number | null, stacks: number }>,
  attemptCount: number,
  sessionCount: number,
  startedWith: Array<{ counterId, value, formulaValue: number | null, rolls: number[], clamped: boolean,
                       contributions?: StartContribution[] }>,
  log: AttemptEntry[],
  compacted: null | { attempts: number, sessions: number, paid: CounterTotal[], changed: CounterTotal[],
                      used: MaterialTotal[], everySession: CounterTotal[] },
  labels: null | { counters: Array<{ id, label }>, actions: Array<{ id, label }>,
                   circumstances: Array<{ id, label }> },
  toolBreakOwed: null | { attempt: number },
  terminal: null | { kind: "success" | "failure", attempt: number, resultGroupId: string | null },
  rest: null | { readyAt: number }, // world seconds; the Post-goal Rest's end
  circumstanceId: string | null, // the circumstance the next Crafting Session is worked in
}

AttemptEntry = {
  attempt: number,
  sessionNumber: number | null,
  actionId: string,
  requestId: string, // the Attempt id, `attemptId` on the command and the public API
  check: null | { success: boolean, outcomeId: string | null, value: number | null, landed?: true },
  rolls: Array<{ effectId: string, total: number }>,
  paid: Array<{ counterId: string, delta: number }>,
  changed: Array<{ counterId: string, delta: number }>,
  adjustments?: Array<{ kind: 'cost' | 'effect', entryId: string, adjustmentIds: string[] }>,
  used: Array<{ materialId: string, optionId: string, match: UsedMatch, quantity: number }>,
  everySession: Array<{ everySessionId: string, counterId: string, delta: number, rolled: number | null }>,
  statusChanges: Array<{ statusId: string, change: "applied" | "removed" | "ended",
                         remaining: number | null, stacks: number }>,
  circumstance: null | { id: string, checkBonus: number,
                         rolls: Array<{ kind: 'follow' | 'roll', total: number }>, nextId: string | null },
}

CounterTotal = { counterId: string, total: number }
StartContribution = { componentId: string, ruleId: string, source: 'component' | 'recipe', units: number,
                      delta: number, rolls: number[] }
UsedMatch = { type: 'component', componentId: string } | { type: 'currency', unit: string }
MaterialTotal = { materialId: string, optionId: string, match: UsedMatch, total: number }
```

1. `CraftingRunStepState.iterative` is present only on a started step of an iterative run, and it is rebuilt with exactly this key set on every write.
   A started iterative step also carries `preparedConsumption`, timed or not.
2. `counters` holds one row per Counter Instance, in instance order.
   A later step starts with the previous step's final values verbatim, and `attemptCount` and `sessionCount` start at 0 on every step.
   `statuses` likewise carry verbatim from the previous step's final state, and a first step starts with `statuses: []`.
3. `startedWith` holds one row per Counter Instance.
   Start formulas resolve once, when the first step starts, and a fixed or carried start records `formulaValue: null` and `rolls: []`.
   `startedWith[i].contributions`, written only when non-empty, lists each Starting Counter Rule's `{ componentId, ruleId, source, units, delta, rolls }`; an absent list reads as `[]`.
   A step's contributions come only from the components that step's start consumes, applied after the start formula or the carried value, so `value` is the held total and `clamped` is `true` when either hold moved it.
   Contributions from earlier steps persist only through the carried counter values and are never re-applied.
   `delta` is the rule's own signed amount before that hold, and `rolls` its dice, rolled once.
4. An `AttemptEntry` holds ids and numbers only.
   `attempt` restarts at 1 on each step, `rolls` holds one total per dice-bearing effect, a Status Duration's included, and `requestId` is the Attempt id, unique within the run.
   `used` lists the material option each material of the action used, with its `match` and its quantity, which for a currency option is its amount, and is `[]` for an action with no materials.
   `check.value` is `null` and `check.landed` is `true` when the check in the run's accepted terms was off and the attempt landed; `landed` is absent on a rolled entry.
   `everySession` holds one row per Every-session Effect that ran, a delta of 0 included, with its dice total or `null`, and an Every-session Effect's delta is recorded only there, never in `changed`.
   `statusChanges` holds one row per status change in change order, a re-apply at the stack cap included: an `applied` row carries the `remaining` and `stacks` after it, and a `removed` or `ended` row those the status held before it.
   The state's `statuses` and each entry's `everySession` and `statusChanges` are always written.
   `adjustments` is written only when an Action Adjustment applied: one row per adjusted cost or effect, `kind` telling a cost id from an effect id, each naming the applied adjustment ids; an entry without it, an older one included, applied none.
   `circumstance` is always written, `null` while circumstances are off or none is in force: `checkBonus` is the bonus the check applied, `rolls` every circumstance-roll total in draw order, and `nextId` is `null` only when no advance ran.
5. `toolBreakOwed` is set by the first checked Iterative Attempt whose `checkBreakage` trigger fires, and it never moves afterwards; a landed attempt is not checked.
6. `terminal` is set once, by the terminal Iterative Attempt.
   A success on a step whose configuration has a `rest` also sets `rest.readyAt`, the attempt's world time plus the rest's duration; `rest` is never moved afterwards, and the step completes only when `settleRest` settles it.
7. While the run is active, `log` holds at most its newest 25 entries, oldest first.
   Each older entry folds into `compacted`: `attempts` counts the folded entries, `sessions` counts those whose `sessionNumber` is not `null`, `paid` and `changed` sum each counter's deltas in first-touch order, and `used` sums each option's quantity the same way, by material and option id, so `log` and `compacted` together equal the unbounded totals.
   `everySession` folds per counter into `compacted.everySession`; `statusChanges` and `adjustments` rows are not folded, because the state's `statuses` holds the current set and the paid and changed totals already carry each adjustment.
8. When the run is archived, each step state's `log` is trimmed to its newest 10 entries the same way, and `labels` is written once from the terms snapshot.
9. `compacted`, `labels`, `toolBreakOwed`, `terminal`, `terminal.resultGroupId`, `rest` and `circumstanceId` are written as explicit `null` when empty, so every stored state has the closed key set.
   A present `rest` is rebuilt as `{ readyAt }` alone, a non-finite `readyAt` reads `0`, and one that is not an object reads `null`.
   Foundry's flag merge replaces the `steps` array whole, so a step-state key is never resurrected.
10. Each Iterative Attempt's flag write resends the run's whole `steps` array, including finished steps' logs, so one write can carry up to about 8 KiB per started step.
    With every-session effects, each Crafting Session's entry also carries one row per every-session effect that ran, so a step's 25 logged entries can add 25 × N rows for N every-session effects to each write.
    Each entry also carries one `statusChanges` row per status change, and a Status Duration that drew dice adds one `rolls` total; the step state's `statuses` holds at most one row per library status.
11. A step state whose `version` is above the build's is preserved verbatim, is never trimmed, is readable, and refuses every Iterative Attempt.
    A version-1 step state reads as version 2 with `used: []` on every entry and on a non-null `compacted`, and every supported read-then-write stores the build's `ITERATIVE_STEP_STATE_VERSION` (`4`).
    A version-2 step state reads as version 3 with `rest: null`, and a version-3 one as version 4 with no `contributions`, unchanged by the difficulty model.
    A version-3 step state likewise reads as version 4 with `statuses: []`, its entries with `everySession: []` and `statusChanges: []`, and a non-null `compacted` with `everySession: []`.
    A version-3 or version-4 state with no circumstance reads `circumstanceId: null` and `circumstance: null` on every entry, `compacted` gains no key, and folding drops an entry's `circumstance` as it drops its `rolls` and `check`; a run begun before circumstances keeps `null` for good, because its terms carry none.
    An older `labels` has no `circumstances`, which reads `[]`.
12. Hidden counters are stored unfiltered, and presentation decides what a non-GM viewer sees.

#### Optional historical evidence

Versioned stage arming captures `presentationSnapshot` from the authoritative execution step when the initiating viewer may see the recipe.
For an implicit single stage whose wrapper has no description, the permitted recipe description supplies that captured purpose.
Its first permitted name and description remain unchanged through execution and completion; later narrative edits do not rewrite history or require whole-Journal invalidation.
`resolutionSnapshot` captures effective resolution meaning, with the executed meaning retained at completion and across an applied-prefix reload.
An iterative step records `{ kind, mode: 'iterative' }` derived from its Iterative Attempts, not from the active-check derivation: `none` at start and `check` from its first checked Iterative Attempt, kept through finalization without `product` or `direction`.
Only an executed, permitted versioned `kind: "check"` stage may additionally retain a validated `product` and `direction` (`over` or `under`); both history allowlists require an executed versioned boundary and snapshot values that agree with the check result's, beside a finite raw total in that result, and drop both when they disagree.
No-check, ingredient-routed, fizzle, legacy and gathering d100 snapshots gain no evaluation metadata.
The canonical active-check resolver determines `kind: "check"`; an unchecked ingredient-routed stage records `"ingredients"`, and another confirmed unchecked stage records `"none"`.
Actual rolls remain in `lastCheckResult` and selected route identity and authored thresholds remain in `selectedRequirementSnapshot`.
Neither snapshot duplicates check formula, DC or modifier configuration.

The consumption receipt captures each actor-qualified carrier's source contributions before source deletion can prevent later reads.
`essenceSpend` retains one row per physical `(actorUuid, itemUuid)` carrier, its actual consumed quantity and every recorded essence contribution; spent totals are derived from those contributions rather than stored again.
Applied-prefix reconstruction hydrates this evidence, and both successful and failed stage finalization retain it through the manager's persistence allowlist.
`currencySpends` copies applied `settledSpends` only; prepared intent is not itemized spend evidence.
Legacy timed `preparedConsumption.currencySpends` remains a valid settled receipt.
Missing optional evidence stays absent in persistence and projects as `null` (Not recorded), while an explicitly recorded empty array or empty carrier list establishes zero.
Legacy records gain no retrospective mode, presentation or contribution data from the current catalogue.

New evidence is allowlisted before actor-flag or receipt persistence and independently gated by viewer entitlement before projection.
New historical enrichments require an affirmative current-viewer access evaluation or an explicit GM viewer; absent, throwing or indeterminate evaluators MUST withhold them, and actor ownership is not disclosure authority.
Versioned consumption MUST confirm each delete or update from the consumed Item's persisted post-write state before recording positive receipts or allowing awards.
A Definite Effect Refusal, a consumption that dispatched nothing or whose write provably left the Item unchanged with no earlier write in the batch, records nothing uncertain; any other unconfirmed write, and any failure after a confirmed prefix, leaves the batch uncertain and recovery-required without replay or automatic rollback.
Arming uses the attested initiating viewer and later GM execution resolves the run's recorded initiator, never ambient GM access as permission to expose protected identity.
Opaque records omit these new snapshots and contribution evidence; arbitrary document flags, private formula/DC, modifier configuration and GM-only component configuration do not enter the allowlist.

## Actor Flags

### Crafting Runs Flag

```js
Actor.flags.fabricate.craftingRuns = {
  active: {
    [runId: string]: CraftingRun,
  },
  history: CraftingRun[],
}
```

Requirements:

1. `active` contains only non-terminal runs (`inProgress` or `waitingTime`).
2. `history` contains only terminal runs (`succeeded`, `failed`, `cancelled`).
3. When a run reaches a terminal status, it must be removed from `active` and prepended to `history`.
4. History should be newest-first and capped by a configured or default limit.
   A terminal run holding an unsettled award choice is never evicted by the cap, whatever its age, and the cap counts only the other runs.
5. Deleting a recipe or crafting system should clean-up its associated crafting runs, both historical and in-progress.
   Where that clean-up would drop a run still owing an award choice, it settles the choice `forfeited` instead and keeps the run until the next clean-up, which drops it as any other.
   The forfeit is recorded against the run's recorded recipe id and system.
6. Run-flag writes must be document-coherent.
   A terminal run, once persisted to `history`, must not be dropped by a subsequent persist whose in-memory view predates it.
   A write must reconcile against the currently-persisted document — union `history` by run `id` (newest-first, capped) and apply `active` add/remove against the fresh document — rather than overwriting from a stale in-memory cache.
   The same cap applies to that union and keeps such a run.
   This holds across concurrent writers, sessions/clients, and the primary-GM world-time resume path.
   The identical guarantee applies to the salvage runs flag (`flags.fabricate.salvageRuns`), which shares this persistence mechanism.
   A write MUST NOT replace a stored version-1 run, active or in history, with a copy carrying a lower `runRevision`, and a write that moves a version-1 run from `active` to `history` MUST carry a `runRevision` greater than the stored active copy's.
   A write MUST NOT change or drop a version-1 run whose stored `runRevision` differs from the revision the writer last read, even when the written copy's revision equals the stored one; a run with no stored copy is not compared this way.
   Such a write is refused with `STALE_RUN_REVISION` before the flag write is dispatched, leaving the flag unchanged; it is a pre-write refusal only when no earlier effect of its operation was written (§ Authority Ledger and Recovery Boundary).
   Only `runRevision` is compared, and only when both copies are version 1; legacy and unsupported runs, and therefore every salvage run except a Group Salvage Run, are never compared.
   The stored copy is the actor's flag as the writing client last received it, read with no intervening `await` before the write.
   Foundry has no conditional update, so the check closes races between writers on one client and only narrows races with another client's write; the active-GM command authority, not this check, serialises cross-client writers.
   A persist may carry an extra flag patch, computed from the actor's flags in the same synchronous span as the container read and after its reconciliation.
   Both are written in one `actor.update`, and a patch that refuses writes nothing.

### Session Supply Flag

```js
// Stored at flags.fabricate.fabricate.sessionSupply; specs abbreviate flags.fabricate.sessionSupply.
Actor.flags.fabricate.sessionSupply = {
  [systemId: string]: { available: number, accruedThrough: number | null },
}
```

Requirements:

1. `sessionSupply` holds each character's Session Supply per crafting system: the Crafting Sessions it may still spend under the system's live `iterative.sessionSupply` policy (CraftingSystem requirement 37).
2. An absent system key reads `available` as the policy's `start` and `accruedThrough` as `null`; a present entry reads a non-negative integer `available` (else `0`), and an `accruedThrough` that is nullish or non-finite reads `null`.
   Garbage never reads as free sessions: a flag that is not a map, or an entry that is not an object, reads `available: 0`.
   A policy kept as authored, or a library above the build's version, is unreadable and holds nothing to spend.
3. Under `time` or `both`, a character gains one session per interval of world time since its anchor, up to `bankLimit` while `bankLimited`.
   The interval converts `every` and `unit` as a timed step converts its time.
   Accrual is computed when read and written only by a spend or an adjustment.
   `accruedThrough` never moves backwards: a world clock at or behind it freezes accrual, and a full bank accrues nothing.
   The part of an interval not yet elapsed is kept, unless the bank fills, when the anchor moves to the current world time.
   A `null` anchor accrues from the earliest start of the actor's active iterative runs in the system, and the first spend or grant persists it; with no such run, it starts at the current world time with no backlog.
   Under `gm`, a spend or grant writes the later of the stored anchor and the current world time, the later finite one or `null` when neither is finite.
4. The policy is read live: a changed interval or unit re-reads the elapsed time under the new period, lowering `bankLimit` or turning the bank limit on above it never reduces `available`, and a changed `start` moves only characters with no entry.
5. A spend is written in the same `actor.update` as its Iterative Attempt's run write.
   Outside an execution journal it refuses with nothing written when it would take `available` below zero, when the policy is unreadable or when the `systemId` is not one flag-key segment; inside one, the spend the inspection under the claim authorized floors at zero.
6. An adjustment adds a signed delta to the accrued count, floored at zero and never capped, written through the active-GM authority with one `actor.update` per actor.
7. Deleting the system removes its key, in the same write as the actor's run clean-up or alone; the corpus-derived run prune also removes keys naming a system outside the Valid Id Basis.
   A key that is not one flag-key segment is never written or deleted.

### Gathering Runs Flag

```js
Actor.flags.fabricate.gatheringRuns = {
  active: {
    [runId: string]: object,
  },
  history: object[],
}
```

Requirements:

1. `active` contains only non-terminal gathering runs (`inProgress` or `waitingTime`).
2. `history` contains only terminal gathering runs (`succeeded`, `failed`, `cancelled`).
3. When a gathering run reaches a terminal status, it must be removed from `active` and prepended to `history`.
4. Within one actor's `gatheringRuns.active`, at most one active run may exist for a given `taskId`.
5. Detailed `GatheringRun` shape and lifecycle semantics are defined in `gathering-and-harvesting/spec.md`.
6. Run-flag writes must be document-coherent.
   A terminal run, once persisted to `history`, must not be dropped by a subsequent persist whose in-memory view predates it.
   A write must reconcile against the currently-persisted document — union `history` by run `id` (newest-first, capped) and apply `active` add/remove against the fresh document — rather than overwriting from a stale in-memory cache.
   This holds across concurrent writers, sessions/clients, and the primary-GM world-time resume path.
   The stale-revision refusal of Crafting Runs Flag requirement 6 applies identically to version-1 gathering runs.

### Learned Recipes Flag

```js
Actor.flags.fabricate.learnedRecipes = {
  [recipeId: string]: {
    learnedAt: number,
    learnedAtWorld?: number, // world time in seconds when learned; absent on an older entry or without a clock
    sourceItemUuid: string,
    granted?: true,      // present only on a granted entry; never written `false`
    grantedBy?: string,  // optional caller-supplied label, trimmed, at most 64 characters
  },
}
```

Requirements:

1. `recipeId` must reference a valid recipe.
2. `learnedAt` must be a valid timestamp.
3. `sourceItemUuid` should reference the matched owned recipe item used to learn.
   It is an actor-owned item uuid, so it dangles permanently once that copy is deleted, and it is written as `null` by BOTH of the paths that learn without a book: the craft-time auto-learn (alchemy `learnOnCraft`) and the knowledge grant of requirement 4.
   Two such writers rather than one is exactly what makes a null uuid insufficient on its own as a display discriminant, and is why a granted entry carries a flag of its own.
4. `granted` and `grantedBy` are written by the knowledge grant and by a `knowledge` result's award (see `companion-api` and `recipe-visibility`).
   The award's `grantedBy` is the awarding recipe's name, trimmed, cut between code points to at most 64 UTF-16 units, the length the grant accepts, and then trimmed at its end, because it names a record rather than a module and a cut name still names it.
   `granted` is written as `true` and is NEVER written `false`: an entry that was not granted OMITS the field, so its presence is the whole fact and no reader has to tell `false` from absent.
   `grantedBy` is the caller-supplied label for what did the granting — trimmed, at most 64 characters, and absent when the caller supplied none.
   The grant REFUSES a non-string, an over-long, or an object- or array-valued label rather than coercing or truncating it, and writes nothing in that case, because a truncated module id names a DIFFERENT module.
   Neither field is ever written by either book-learn path.
   The field is named `grantedBy` rather than joining the `source*` family because every `source*` field on this entry already means THE BOOK.
   Adding the two fields does not widen what counts as an entry: the entry boundary is still a numeric `learnedAt`, so a node carrying only `granted` yields no entry at all.
   Both fields are UNTRUSTED at display — the flag is public and any module may write it — so a surface tests `granted === true` and `typeof grantedBy === 'string'` strictly rather than for truth (see `ui-system-studio` _Knowledge Surface_).
5. Every path that writes an entry also writes `learnedAtWorld`, the world clock's `game.time.worldTime` in seconds, beside `learnedAt`.
   World time zero is a valid value, and the field is left off when the clock is not a finite number.
   An entry written before the field existed never gains it, and is never reported as newly learned.
   The field is not an entry marker: the entry boundary is still a numeric `learnedAt`.
   A reader tests it as a finite number, because the flag is public and any module may write it.
6. Stored and read via `getFabricateFlag` / `setFabricateFlag`; the effective persisted path is the doubly nested `flags.fabricate.fabricate.learnedRecipes` (the flag helpers prefix `fabricate.`), so it is never read via a raw single-nested `actor.flags.fabricate.learnedRecipes` path.
   A reader using the raw path finds nothing in a real world and silently reports zero.

### Alchemy Dead-Ends Flag

A sibling actor flag to `learnedRecipes`, holding the per-character workbench tried-dead-end memory.

```js
Actor.flags.fabricate.alchemyDeadEnds = {
  [craftingSystemId: string]: string[],   // canonical `componentId:qty|...` signature keys
}
```

Requirements:

1. Each array is append-only and deduped — the canonical key of a submitted multiset is added once per (actor x system).
2. A key is written only when the matched system's `alchemy.showAttemptHistoryToPlayers === true`, on a fizzled (no-match) brew.
3. The signature key is the sorted `componentId:qty|...` join of the submitted plain-component multiset (the single shared canonical-key helper).
4. Stored and read via `getFabricateFlag` / `setFabricateFlag`; the effective persisted path is doubly nested under `flags.fabricate.fabricate.alchemyDeadEnds` (the flag helpers prefix `fabricate.`), so it is never read via a raw `actor.flags.fabricate.alchemyDeadEnds` path.
5. It affects only the client workbench status model (flipping `untried` -> `no-reaction`) and grants no recipe visibility (a fizzle matches no enabled recipe).

### Discovered Gathering Realms Flag

```js
Actor.flags.fabricate.discoveredGatheringRealms = {        // was discoveredGatheringRegions
  [realmId: string]: {                                     // was [systemId][realmId]
    discoveredAt: number,
    source: "manual" | "partyToken" | "import" | "api",
    partyId?: string,
    sceneUuid?: string,        // Foundry bridge — NOT renamed
    sceneRegionUuid?: string,  // Foundry bridge — NOT renamed
  },
}
```

Requirements:

1. The flag is actor-scoped and world-local so realm knowledge follows the character across party changes.
2. Discovery is WORLD-WIDE and is keyed by `realmId` alone.
   Realms are geography, so knowing one is knowledge of the world: a character who has found Northreach Vale has found it, whichever crafting system they were serving at the time.
   `realmId` must refer to a `GatheringRealm` in the world library, and discovery writes validate that before persisting.
3. `discoveredAt` must be a timestamp and `source` must be one of the listed values.
4. Reads never throw on a stale `partyId`; missing or stale realm ids must not disclose secret realm names to non-GM users.
5. Because this is an actor flag (not a world setting), it is **not** rewritten by the migration runner, which reaches two corpora and four world settings and has no actor access at all.
   Reads accept the legacy `discoveredGatheringRegions` flag as a fallback (read only while `discoveredGatheringRealms` is absent), flatten a legacy `[systemId][realmId]` map on read, and every write to a world actor — a reveal as well as a hide — force-replaces the whole flat map and force-deletes a present `discoveredGatheringRegions` key in the same update, upgrading each actor lazily; a merge write would keep every legacy per-system bucket, because core deep-merges object flags.
   A write through an unlinked token's synthetic actor lands in its ActorDelta, so this requirement does not promise that it removes a key the base actor holds.
   That is the same mechanism the earlier `discoveredGatheringRegions` rename used, for the same reason.
   Two details make the lazy upgrade safe.
   The DISCRIMINATOR is `discoveredAt`: every entry has one and no `systemId` bucket ever does, so an object carrying a numeric `discoveredAt` is a realm entry and any other object is a legacy bucket.
   And a HALF-UPGRADED map persisted by an earlier build's merge write stays readable, so the flattener handles a mixed map rather than assuming one shape.
6. On a collision between two legacy buckets the EARLIEST `discoveredAt` wins.
   Discovery records the first time a character saw a place; a later duplicate recorded under another crafting system is not a re-discovery.
7. Discovery semantics are defined in `gathering-and-harvesting` (_Actor Realm Discovery_).

### Discovered Results Flag

```js
Actor.flags.fabricate.discoveredResults = {
  [recipeId: string]: {
    [componentId: string]: { discoveredAt: number },
  },
}
```

Requirements:

1. The flag records which hidden results (see `## Disclosure`) a character has made, per recipe and per component.
   The secret is that this recipe makes this component, not what the component is, because a character may own one from elsewhere.
   Making a component through one recipe therefore unveils it in that recipe alone.
   A result id would be the wrong key: converting a row to a choice group mints a new id for the same reward, and re-pointing a row keeps the id for a different one.
2. `recordDiscoveredResults(actor, recipe, awarded)` in `src/systems/discoveredResults.js` is the one writer.
   Its input is what was awarded: each result with its component and a positive amount.
   It keeps the hidden results not yet recorded, writes only their new `<recipeId>.<componentId>` leaves in one `actor.update`, and answers `[{ resultId, componentId, hiddenName }]` for what it wrote.
   The flag's object field deep-merges, so concurrent awards never drop each other's entries.
3. It is called once from `CraftingEngine._createResultItems` and once from `AwardChoiceSettler._awardPicks`, each in a `finally`.
   A partly failed award therefore records what it created, and the results of a failure award count.
   It is never called from `_createSingleResult`, which salvage shares, so a craft that awards nothing, a zero amount and salvage record nothing.
4. It runs wherever the award runs: on the active GM for a versioned run and a settled pick, and on the owning client for a legacy run.
   A failed write is logged and answers `[]`, and never fails the craft.
5. Recording happens in every resolution mode, though only the modes that read disclosures veil.
   Only an award made while the result is hidden is recorded, and the hidden term is read from the terms the run started under, so hiding a result later hides it again from a character who made it before.
6. A result whose recipe id or component id is not a writable flag-key segment is never recorded.
   It stays veiled and is logged once.
7. The flag is stored and read through `getFabricateFlag`, at the doubly nested path `flags.fabricate.fabricate.discoveredResults`.
   It replicates to every client with the rest of the actor (see `recipe-visibility` § Results hidden until crafted).
8. Recipe deletion and the startup prune delete `discoveredResults.<recipeId>` through `forcedDeletionEntry`, as part of the learned-recipes clean-up.
   They never read the entry through the `discoveryProgress` reader, whose marker field `discoveredAt` it shares.
   A knowledge reset that clears discovery clears the scoped recipes' entries, and a per-recipe erase leaves them (see `recipe-visibility` § Knowledge Reset / Erase).
9. The flag is actor state, so it is never exported and no migration rewrites it (see `import-export` § Authoring-versus-runtime boundary).

#### Scenario: A craft makes a hidden result

- **WHEN** a character's craft awards a positive amount of a hidden result not yet recorded
- **THEN** one update writes `discoveredResults.<recipeId>.<componentId>` and the reply carries `{ resultId, componentId, hiddenName }`

#### Scenario: Nothing is awarded

- **WHEN** a craft awards nothing, awards a zero amount, or is a salvage
- **THEN** no discovery is recorded

#### Scenario: The write fails

- **WHEN** the actor update is refused
- **THEN** the failure is logged and the craft still succeeds

### Recipe Lists Flag

```js
// Stored at flags.fabricate.fabricate.recipeLists; specs abbreviate flags.fabricate.recipeLists.
Actor.flags.fabricate.recipeLists = {
  favourites: string[],
  collections: object[],
  favouritesSeeded: boolean,
}
```

Requirements:

1. `recipeLists` holds a character's favourite recipe ids and collections in the order set, read and written only through `src/systems/playerRecipeLists.js` and the `craftingFacade`.
   Favourites read as unique non-empty strings in stored order, a collection is kept whole when it has a string `id`, and `favouritesSeeded` is true only when stored as `true`.
   An absent or malformed flag reads as empty lists.
2. Writes go to the world actor (`game.actors.get(id)`) and need the GM role or ownership of the actor.
   A token or pack actor is never written, and a user who may not edit is refused with nothing written.
3. A write re-reads the flag just before it, applies the change to the raw stored list, and writes only the array it changes as one dotted path, so a flag update replaces that array and leaves the other keys alone.
   A recipe hidden for a while stays in the raw list, and display drops ids that do not resolve.
4. Each client queues its own writes and applies each toggle to its own list first.
   Two owners writing at the same moment are last-write-wins per array.
5. Until `favouritesSeeded` is true, a non-GM owner reads the actor's favourites followed by any others in their client setting `favouriteRecipes`.
   That owner's first change writes the combined raw list with the change applied and sets `favouritesSeeded`.
6. A GM or a non-owner never reads or writes their own client list through this flag, and a GM's write leaves `favouritesSeeded` alone.
   Reading never writes, and the client setting is never deleted.
   A GM's removal of an id before the owner's first change leaves it offered through the owner's client list.
   Once any owner has seeded, no other owner's client list is offered.
   Client ids that do not resolve are carried into the raw list and hidden only on display.
   A change that leaves the list as it is writes nothing, unless it is a non-GM owner's first change, which still sets `favouritesSeeded`.
7. Every client refreshes through the selected-actor subscription on `updateActor`, which matches this path and its `-=` and `==` operator forms, and skips token and pack actors.
   It also matches `ownership`, so the star follows a change of who owns the character.
8. The flag is actor state, so it is never exported and no migration rewrites it.
9. A collection is `{ id, name, note, icon, colour, recipeIds }`, and collections keep their array order.
   `recipeIds` is ordered and unique and may mix crafting systems.
   Display drops an entry without a string `id`, reads a repeated `id` as its first entry, trims the name to at most 40 characters and the note to at most 90, falls back to a bookmark icon when the icon names no glyph, and reads `colour` as a bare tag token of the manager palette, falling back to a valid one.
10. Collection writes are create, update of name, note, icon and colour, delete, ordering the recipes, adding and removing several recipe ids at once, reordering the collections, and restoring a deleted collection at its old position with its own id.
    Ordering puts the named recipes first, adds any that are missing and keeps the rest after them, so ordering only the recipes on show never loses a hidden one.
    Each writes only `collections` and never `favourites` or `favouritesSeeded`.
    A user who may not edit is refused with `null` and nothing is written.
    Any other refusal is a result with a reason code, never text: `emptyName`, `duplicateName` or `notFound`.
    A write that leaves the array as it is, or names an unknown collection, writes nothing.
11. Favourites can also be replaced with a whole ordered list, which is how a reorder and an Undo are saved.
    The list is the raw one the client holds, so a hidden recipe stays in it, and the write needs the same permission, sets `favouritesSeeded` for a non-GM owner only, and touches no other key.
12. A collection's name must not be empty and must not match another collection's name once trimmed and compared without case.
    Create with no colour takes the next palette token by the number of collections.
    A restore does nothing when its id is present again, and keeps the restored name even when another collection has taken it since, so an Undo never fails.
    Entries a write cannot use, unknown fields and unresolved recipe ids stay in the stored array untouched.

#### Scenario: An owner changes a favourite for the first time

- **WHEN** a non-GM owner with a client favourites list toggles a recipe on a character that is not yet seeded
- **THEN** the actor's favourites become the actor's list, then the client list, with the change applied, and `favouritesSeeded` is true

#### Scenario: A GM changes a favourite

- **WHEN** a GM toggles a recipe on a character
- **THEN** only the actor's favourites array is written and `favouritesSeeded` and the GM's client list are untouched

#### Scenario: A collection name is empty or already taken

- **WHEN** a collection is created or renamed with an empty name, or with a name another collection already has once trimmed and compared without case
- **THEN** nothing is written and the result carries the reason `emptyName` or `duplicateName`, which differs from the `null` of a user who may not edit

#### Scenario: A deleted collection is restored after its name was taken

- **WHEN** a collection is deleted, another is created with its name, and the first is restored at its old position
- **THEN** it returns at that position with its own id and its name as it was, and restoring it again writes nothing

#### Scenario: A collection is changed while the stored array holds entries this module cannot use

- **WHEN** a collection is updated, and the stored array also holds an entry without an `id`, unknown fields or unresolved recipe ids
- **THEN** those stay in the written array as stored and `favourites` is not written

#### Scenario: A player who does not own the character presses the star

- **WHEN** the current user is neither a GM nor an owner of the character
- **THEN** the star is marked unavailable with a reason and nothing is written

## Run Journal Projection

### Purpose

Define the unified, UI-safe projection the player-facing Journal screen reads (see `ui-journal-app/spec.md` _Journal App (Player)_).
It is a **derived, computed view**, not a persisted entity: there is no new actor flag or `CraftingSystem` field, mirroring the System Validation Report's derived-view contract.
`RunJournalBuilder` recomputes it on demand from the selected actor's three native run sources — `craftingRuns` (see _CraftingRun_ / _CraftingRunStepState_), `salvageRuns`, and `gatheringRuns` — projecting each native run into a single superset `RunModel`.
Crafting runs populate the step fields; gathering and salvage carry no steps.
Like the gathering listing it never returns raw Foundry documents: every model is built from cloned primitives, so the Journal monitors existing runs without creating them.
The action projection supports versioned crafting and gathering commands while preserving legacy crafting advance, legacy gathering automatic completion and salvage behavior.

### JournalListing

```js
JournalListing = {
  selectedActorId: string | null,
  selectedActorUuid: string | null,
  actor: object | null,                 // UI-safe actor option (image, name, id)
  worldTime: number,                    // current world time used for readiness derivation
  activeRuns: RunModel[],               // projected non-terminal runs
  history: RunModel[],                  // projected terminal runs
  counts: { active: number, history: number },
  sessionSupplies: SessionSupply[],     // the actor's supply per enabled iterative-mode system; [] with no actor
}
```

`listJournalForActor` adds `sessionSupplies` to the builder's listing: each is `{ systemId, systemName, policy, entry, derived }`, the live policy, the stored entry and the derived anchor of the _Session Supply Flag_, read at the Journal's world time so a tick needs no actor write.

### RunModel

```js
RunModel = {
  id: string,
  key: string,                          // JSON-encoded actor UUID / native run type / run ID
  actorUuid: string | null,
  runType: "crafting" | "salvage" | "gathering",
  activityKind: "crafting" | "alchemy" | "salvage" | "gathering",
  lifecycleContract: "legacy" | "current" | "unsupported",
  lifecycleVersion: number | string | boolean | null,
  runRevision: number,
  completionMode: "manual" | "worldTime",
  pauseState: { pausedAt: number, remainingSeconds: number } | null,
  pausedDurationSeconds: number,
  actions: { execute, pause, resume, setCompletionMode, beginStep, atStageStart, setSelection, cancel, dismiss, chooseAward, reconcileUncertain, disabledReason },
  awaitingChoice: boolean,               // the stage cannot proceed until this viewer chooses
  awardChoicePending: boolean,           // the run still owes an unsettled award choice; false when it owes none.
  awardChoices: AwardChoiceModel[],      // each owed choice for an entitled viewer; [] for one not entitled; absent when none is owed
  awardChoiceBlocker: string | null,     // why this viewer may not settle now: notOwner, notEntitled, an authority reason, recoveryRequired, executionInProgress
  recoveryEvidence: { status, required?, appliedEffectCount, effectCount, effects, uncertainEffectIndex } | null, // status adds "gmClosed" for a Native Reconciliation
  gmReconciliation: { disposition, userName, note } | null, // a run closed by Native Reconciliation, for a history-entitled viewer
  status: string,                        // the native persisted status, passed through verbatim
  derivedStatus: "paused" | "waiting" | "ready" | "inProgress" | "succeeded" | "failed" | "cancelled",
  craftingSystemId: string | null,
  craftingSystemName: string,
  names: { title: string, subtitle: string },
  redacted: boolean,
  img: string,
  stepIndex: number | null,
  stepCount: number,
  multiStep: boolean,                    // active crafting: enabled recipe structure; terminal crafting: more than one recorded attempt
  isFinalStep: boolean,                  // crafting only: the run is on its last step (single-step, or the last step of a multi-step recipe)
  stepLabel: string,                     // "" for single-step, gathering/salvage, and redacted crafting runs
  steps: StepModel[],                    // [] for gathering/salvage and for redacted crafting runs
  currentStep: StepModel | null,
  timeGate: object | null,               // per-runType source (see Requirements)
  startedAt: number | null,
  updatedAt: number | null,
  finishedAt: number | null,
  structureLabel: string,                // localized single-step vs multi-step label (crafting only)
  resolutionModeLabel: string,           // crafting: active mode or recorded terminal mode; unknown terminal mode is empty
  recipeId: string | null,               // null for non-crafting and redacted runs
  taskId: string | null,                 // gathering/salvage task reference
  flavor: string,
  failureReason: string | null,
  createdResults: Array<{ actorUuid, componentId, itemUuid, quantity, name, img }>,
  createdResultsRecorded?: boolean,      // gathering/salvage receipt presence; crafting keeps this per stage
  createdResultCount: number,
  craftingYield: object | null,          // current-stage authored preview, never an actual award
  gatheringYield: object | null,         // permitted mode-specific preview and recorded roll evidence
  manualAdvance: boolean,                // true for every crafting run (it enables the Journal's legacy primary advance action, which calls `advanceCraftingRun`); redaction does not suppress it
  canCancel: boolean,                    // crafting compatibility alias of actions.cancel, including lifecycle refusals
  refundOnCancel: boolean,               // legacy refund policy; versioned cancel retains completed spending
}
```

A **legacy player self-cancel** removes an in-progress crafting run (archived to history as `cancelled`), produces nothing, and discards any rolled check outcome so the recipe becomes craftable again.
The requesting edge is owner-scoped, so it blocks a non-owner exactly as the advance edge does, and the active GM executes the cancel under the command authority's claim (§ Authority Ledger and Recovery Boundary), so a legacy cancel requires an active GM.
When the system's `features.refundOnPlayerCancel` policy is on (default), the reversal restores each consumed ingredient onto its recorded source actor and refunds the spent currency (the shared "un-consume" primitive, reused by the GM cancel/reverse); when off, the inputs are forfeit; a run holding a group check follows § Group Check Materials whatever this policy says.
The reversal is best-effort and reports the actual outcome — a partial or failed restore does not falsely report the inputs as returned — and the run is archived even then; a later cancel of that run, read fresh under the claim, restores nothing.
The currency refund is attempted for EVERY recorded group even when one fails, and its result distinguishes a full refund, a partial refund, and a total failure, because "one terminal base unit returned, another failed" and "nothing returned" require different operator responses.
Versioned cancellation instead preserves completed-stage spending, awards and check evidence, forfeits elapsed time, and leaves unconsumed materials alone through the authoritative command boundary.

### AwardChoiceModel

```js
AwardChoiceModel = {                     // one award choice a run still owes
  choiceId: string,
  stepIndex: number,
  awardStrategy: "anyOne" | "upTo",
  count: number,                         // the resolved N
  countRoll: { formula, total } | null,
  ceiling: number,                       // 1 under anyOne, else min(N, alternative count)
  alternatives: Array<{ id, kind, name, img, glyph, quantity, quantityFormula, amountText,
    unclaimable: string | null }>,       // why it cannot be claimed now, judged by the settle's own rule: one of alreadyKnown, recipeMissing, knowledgeNotObservable, componentMissing, currencyDisabled, unitMissing, other
}
```

### StepModel

```js
StepModel = {
  stepId: string | null,
  stepName: string,
  index: number,
  status: "pending" | "inProgress" | "waitingTime" | "succeeded" | "failed",
  timeGate: object | null,
  detail: {
    requiredSeconds: number | null,
    tools: Array<{ id: string | null, name: string, img: string | null }>, // every REQUIRED tool; a step has no "primary" one
    checkLabel: string | null,           // rollFormula + resolved DC; no skill name (none is stored)
    checkKind?: "check" | "none" | "unknown", // active disclosed configuration; omitted from terminal detail
    failureText: string | null,
  },
  lastCheckResult: {
    success: boolean,
    outcome: string | null,
    value: number | null,
    reason: string | null,
    formula: string | null,          // resolved (else authored) roll formula from lastCheckResult.data
    total: number | null,            // rolled total (data.total, else the bare value)
    dc: number | null,               // resolved DC when the check has a static one
  } | null,
  // The step's authored required ingredients (persisted snapshot) and the items it
  // actually consumed, each a UI-safe result row. `[]` when absent or for a redacted run.
  requirements: Array<{ actorUuid, componentId, itemUuid, quantity, name, img }>,
  consumedIngredients: Array<{ actorUuid, componentId, itemUuid, quantity, name, img }>,
  attempted: boolean, // completed/failed state or actual effects/checks, not startedAt alone
  completedAt: number | null,
  createdResults: Array<{ actorUuid, componentId, itemUuid, quantity, name, img }>,
  createdResultsRecorded: boolean,
  usedTools: Array<{ actorUuid, componentId, itemUuid, toolId, quantity, name, img, broken?, virtual?, spared?, skippedImmune? }>,
  resolutionSnapshot: object | null, // allowlisted CraftingRunStepState shape above
  presentationSnapshot: object | null,
  essenceSpend: object | null,
  currencySpends: Array<{ unit: string, amount: number }> | null,
  selectionPlan: object | null,
  selectedRequirementSnapshot: object | null,
  requirementSnapshot: object | object[], // full selected-set snapshot, else legacy requirements
  selectionAvailability: object | null,  // current-stage live solver projection only
  craftingYield: object | null,          // current-stage authored output only
  yieldPreview: object | null,           // entitled future-stage authored output, never historical awards
  currencyCredits?: object[],            // entitled; the four award keys of CraftingRunStepState, each absent when unrecorded
  knowledgeGrants?: object[],
  groupAwards?: object[],
  pendingAwardChoices?: object[],
  inputPreview: {                        // entitled future-stage authored inputs, never selection intent
    source: "preview",
    stageIndex: number,
    routes: Array<{
      id: string | null, name: string,
      groups: Array<{
        id: string | null, name: string,
        options: Array<{ id, kind, name, img, icon, colorToken, need }>,
      }>,
    }>,
  } | null,
}
```

### Requirements

1. **`derivedStatus` is computed, never the persisted status.**
   A terminal `status` (`succeeded`, `failed`, `cancelled`) passes through to `derivedStatus` unchanged.
   For a non-terminal run, a persisted pause takes precedence and projects `paused`; remaining time and progress use its frozen remainder even after the former gate deadline.
   Otherwise readiness is derived from the active readiness gate's `availableAt`: `ready` when `availableAt <= worldTime`, otherwise `waiting`.
   Progress on an unpaused gate is `requiredSeconds - (availableAt - worldTime)` over `requiredSeconds`, never elapsed wall time from `initiatedAt`.
   Resuming re-anchors `availableAt` alone and leaves `requiredSeconds` and `initiatedAt` as authored, so only the deadline form carries the paused span; measuring from `initiatedAt` banks every paused second as work and reports a full bar beside a remaining-time label still counting down.
   A non-terminal run with no armed gate is `inProgress`.
   Apart from terminal and pause precedence, the persisted `status` (e.g. a `waitingTime` that `processWorldTime` flips asynchronously) does not override the active gate's readiness.
   The `processWorldTime` write side (the salvage/crafting timed resume and its `_persist`/`setFlag` broadcast write) is **primary-GM-gated** (`game.users.activeGM?.id === game.user?.id`) so it fires exactly once even though `updateWorldTime` is a synced hook on every client — mirroring the gathering matured-run publication gate; a resume deferred while no GM is connected is caught up by the primary GM's startup `processWorldTime` pass.

2. **Selection intent and live feasibility stay distinct from history.**
   Current-stage availability MUST name the selected ingredient set and available routes, preserve stale set/option/item references as blocked, and never silently substitute a surviving route or option.
   Explicit route changes replace scoped option overrides and essence allocation.
   Each candidate MUST carry its own required amount and canonical solver feasibility against the whole stage's shared physical stock, including other fixed, choice and essence claims.
   A stale selection MUST remain explicitly repairable even when only one option survives.
   Waiting on a CHOICE and waiting on STOCK are separate states and MUST NOT be collapsed: a plan that does not resolve while nothing it names is short is waiting on a pick, and a finite `have < need` is waiting on an acquisition.
   An essence requirement the carrier ledger can cover is an allocation the player may still redistribute and therefore a choice; one it cannot cover is a shortfall.
   `awaitingChoice` reports the first of those, and only for a viewer who may act on it: an unpaused, unstarted current stage of their own live current-contract crafting run.
   A started stage holds the choice it locked and a paused run holds the choices it already made, so neither is waiting on one.
   **No control may be offered in a state where the command behind it refuses.**
   The projection and the stage commands MUST answer readiness from ONE shared predicate rather than classify it independently, so an enabled control and the command's disposition cannot disagree.
   That predicate names an unmade choice, a physical material shortfall, an essence gap the carrier ledger cannot cover, a price the actor cannot pay, and a required tool that is neither held by the stage's actors nor supplied by the viewer's Active Canvas Tool (§ Session-Scoped Active Canvas Tool), and both `actions.beginStep` and `actions.execute` MUST stay refused while any of them holds.
   Affordability MUST be asked of the whole selection AGGREGATED onto the common base unit, as the engine's own gate asks it, not option by option: two currency ingredients each affordable alone but not together are not affordable.
   The tool probe MUST exclude the items the selection will spend, as the engine's tool validation does, because one physical Item cannot be both a consumed ingredient and a held tool.
   One cause is knowable only asynchronously and so remains the engine's alone: a `macro` spend strategy, whose affordability only the macro can answer.
   The projection stays OPTIMISTIC on it rather than inventing a refusal it cannot substantiate.
   A stage's inputs are spent and its choice is locked when it starts, so a started stage is re-judged only on what is still re-validated live: its tools, which are never consumed and which a sale during the wait can remove.
   The player's own pick MUST be judged on the PERSISTED plan, not on the resolver's verdict: the resolver invents a greedy option and a suggested essence allocation when neither is persisted and then reports success, so a stage whose multi-option group or essence allocation is unrecorded is waiting on a choice however well its inputs resolve.
   Which control renders — the begin decision in place of the resolve action, or the resolve action itself — is decided by `actions.atStageStart` alone, never by `actions.beginStep` being truthy nor by matching `actions.disabledReason`: a refused cause at a stage's start boundary MUST keep the (disabled) begin control on screen rather than silently fall back to an enabled resolve action the command would refuse.
   An untimed stage has no separate start boundary to withhold the begin control instead, so `actions.execute` MUST itself stay refused for the same causes.
   `actions.disabledReason` reports the cause in its own words — `routeRequired`, `choiceRequired`, `selectionRequired`, `essenceRequired`, `currencyRequired`, `toolRequired`, `sourcesUnavailable` or `awardChoicePending` — and they MUST NOT be conflated, because an essence gap, a price and a missing tool are different problems with different fixes and none of them is "choose a route".
   `awardChoicePending` is the cause while an earlier stage owes an award choice with a claimable alternative, the same predicate the engine's stage start refuses on; it is distinct from `choiceRequired`, because what is owed is a reward to pick rather than a stage input.
   `sourcesUnavailable` is the run whose recorded component source actors no longer resolve: the engine refuses it outright, so the projection MUST report that rather than judging the stage against the crafting actor's inventory alone and naming whatever shortfall THAT inventory shows.
   The two PICK causes are themselves distinct: `routeRequired` is the one decision a stage with more than one authored ingredient set opens, and `choiceRequired` names the option picks and essence allocation made WITHIN the route already taken, so a player on a single-route stage is never told to choose a route that has one value while the real gap is an allocation.
   Both report `awaitingChoice`, because either way what the run is waiting on is the player's own decision, and both read as guidance rather than as a refusal.
   A live stage's tool rows MUST state whether each tool is available — held, or supplied by the viewer's Active Canvas Tool — because a tool the stage lacks is a cause it is refused for.
   A started stage whose locked route no longer resolves has no pick left to make and MUST NOT be reported as waiting on a choice it has no control to make; it reports the recipe edit (`routeUnavailable`) and keeps cancellation as its way out.
   Alchemy check labels and completion-mode eligibility MUST use the canonical active-check resolver: none has no check, simple reads the simple slot, and tiered reads the routed slot.

3. **Versioned actions are explicit capabilities.**
   Unsupported versions MUST remain readable without inheriting legacy mutation fallbacks.
   Authority, owner, pause, execution/recovery and check eligibility MUST govern the exposed capabilities; raw manual-advance flags cannot override a refusal.
   User-specific terminal dismissals filter the composite key before counts without deleting native history.
   `actions.chooseAward` is offered on a crafting run that still owes an award choice, to a GM or to the actor's owner when entitled to the run's evidence, while the authority is available and neither of the run's journals is recovery-required or planned, so one settle runs at a time.
   A settle interrupted between its journal writes is resolved when the GM reconciles it or boot recovery runs: its plan is discarded when nothing applied, so the choice can be sent again under any request, and it becomes recovery-required otherwise.
   A terminal run that still owes a choice is listed and counted under `activeRuns` and is not dismissible, unless its settle is recovery-required, which the run's `recoveryEvidence` then reports.
   `actions.reconcileUncertain` is offered only to the active GM, on a live legacy crafting or salvage run whose native settlement holds `uncertain` on any stage; the projection's predicate fails closed.
   A history entry closed by Native Reconciliation reports `recoveryEvidence.status` `gmClosed` with `required: false`, keeping its uncertain receipts from the closed stage, and a malformed record reads as absent.

4. **Stage browsing is not execution.**
   Browsing MUST NOT mutate the persisted step index or selections.
   Inactive stages retain selected-set requirements or legacy array requirements alongside actual consumption, rolls and failures.
   An unexecuted stage in a cancelled or failed run MUST NOT be presented as completed merely because it is before the browse anchor.
   Terminal historical evidence retains every attempted stage's consumed inputs, created results, used tools and completion timestamp separately.
   A future stage's entitled authored input preview MUST retain all requirement kinds, every option and all routes separately from selectedRequirementSnapshot; projecting it MUST NOT select, consume or persist future intent.
   Confirmed empty arrays and recorded zero quantities MUST remain distinct from absent evidence or unknown quantities.
   `attempted` requires an explicit succeeded/failed state, actual check or actual effect evidence; a manager-initialized next step's `startedAt` does not establish an attempt.
   Terminal `multiStep` counts recorded attempts rather than consulting later recipe structure or system feature edits.
   Terminal mode labels use captured resolution only, and terminal check/time detail does not consult live check configuration.
   Captured material names take precedence over synchronous item-UUID resolution, then real component-ID resolution for a permitted reference.
   Result rows retain `actorUuid`; absent names and quantities remain `null`, never the string `"null"`, a fabricated unit quantity or a zero roll.
   A legacy timed consumed summary remains historical input evidence before and after finalization.
   Historical tool enrichment MUST require affirmative current-viewer entitlement, with explicit GM access permitted.
   The projection MUST preserve recorded actor and Item UUIDs, tool id, nullable quantity and the presence of recorded boolean state fields; absence MUST remain unknown rather than an inferred intact state.
   Captured name and image MUST win over fallback metadata.
   After the existing recorded-Item and actual component-reference lookups, the tool lookup MAY fill only missing name or image from the recorded tool id; unavailable or deleted tool definitions MUST retain unknown/default presentation.
   Current tool metadata MUST NOT invent physical identity, quantities or historical state.
   Presentation MAY group occurrences only by a recorded actor-qualified Item address whose optional actor qualifier agrees, retaining all stage-associated quantities and affirmative states in first-occurrence order without summing repeated uses.
   Virtual tools and missing or contradictory identities MUST remain separate occurrences.

5. **Recovery evidence is allowlisted, not a raw execution journal.**
   The projection MUST retain ordered effect phases, known receipt presence, safe actual item/currency receipt rows for entitled viewers, and the index of the applying effect as an uncertain boundary.
   Planned effects MUST be distinguished from confirmed and uncertain effects; unconfirmed receipt payloads MUST NOT be displayed as awards.
   Raw intent, plans, document snapshots, arbitrary receipt properties, chat, formula and protected identity data MUST NOT pass through this projection.
   Redacted crafting and opaque blind gathering retain generic recovery progress without receipt identities; recovery does not grant additional disclosure or replay permission.

### Startup Maintenance Passes

The housekeeping passes `Fabricate#initialize` runs remove invalid references and legacy instantaneous phantom runs through their respective cleanup methods.
`CraftingRunManager.pruneInstantaneousActiveRuns` MUST inspect legacy records only: valid version-1 instant runs can await manual execution, and unsupported present versions are preserved rather than treated as legacy phantoms.
Removing an authored time requirement likewise MUST NOT cause this legacy pruning pass to delete a versioned run.
They are governed by two rules that are deliberately DIFFERENT from the `processWorldTime` gate above.

**Write scoping.** Each pass walks only the actors the CURRENT client may update (`selectWritableActors`, keyed on `Actor#isOwner`), not all of `game.actors`.
No socket-to-GM relay carries a housekeeping write, so a pass that writes to an actor a player does not own is refused by Foundry, and `setFabricateFlag` REJECTS on a refused update by contract rather than reporting a phantom success.
That statement is scoped to these passes and is not a claim that Fabricate has no relay at all: the Journal run command channel (a request with a reply) and the complication delivery relay (a notify) both exist, and a client uses each to ask the elected GM to take an action of its own.
Neither is available to a housekeeping write, and neither may be recruited into one, because these passes are ownership-scoped idempotent key deletions on documents the acting client already owns — routing them through a GM would trade a refused write for a message with no acknowledgement, no retry and no ordering.
`isOwner` is unconditionally true for a GM, so a GM client still sweeps the whole world while a player sweeps only their own characters.
An ownership scope is chosen over a primary-GM gate because these passes are idempotent key deletions rather than state advances — several clients each doing their own share is harmless, and unlike a primary-GM gate it does not make cleanup hostage to a GM ever connecting.
The predicate FAILS CLOSED: an actor that does not answer `isOwner === true` is skipped, because a skipped cleanup is strictly less harmful than the rejected startup a permissive default would restore.
This is a WRITE-permission question and is NOT the `isGatheringActorSelectableByUser` predicate, which asks which actor a user may ACT AS.

**Failure isolation.** The passes run through `runStartupMaintenance`, which runs each one in order, reports a failure, and continues to the next.
None of them is a precondition for Fabricate working, and `initialize()` must reach `ready` regardless: every facade method throws through `_requireReady()`, so an escaping rejection took the whole module down for that client — and skipped the remaining `ready`-body steps (world-time processing and the flag auto-stamps) with it.
`runStartupMaintenance` therefore never rejects.
The two rules compose as defence in depth: scoping should make a refusal unreachable, and isolation bounds the damage if one occurs anyway.

The GM-only cascade walkers (`removeRunsForSystem`, `removeRunsForComponent`, and the `CraftingSystemManager._cleanupSalvage*` pair) are out of this scope: they are reachable only behind `_assertGM`, and a GM owns every actor.
2. **Per-runType `timeGate` source.**
   For a crafting run, `timeGate` and the readiness derivation come from the ACTIVE step's gate (the step at `currentStepIndex`).
   For gathering and salvage runs, they come from the RUN-level `timeGate`.
   Gathering re-maps its native `*WorldTime` fields (`startedAtWorldTime` / `updatedAtWorldTime` / `completedAtWorldTime`) onto the common `startedAt` / `updatedAt` / `finishedAt`; salvage already uses the crafting `startedAt` / `updatedAt` / `finishedAt` names.
3. **Viewer redaction (`redacted`).**
   For a non-GM viewer, a crafting or alchemy run whose recipe the viewer cannot see — a recipe that no longer resolves, or an undiscovered alchemy / knowledge-gated crafting recipe — is redacted: `redacted: true`, `names.title` becomes the generic localized label (`FABRICATE.App.Journal.Redacted.Title`), `recipeId` is `null`, `steps` / `createdResults` / `failureReason` / `stepLabel` are blanked, and `img` falls back to the default run image.
   Redaction is NOT an authorization gate: an owner retains actions permitted by the lifecycle, while authority, pause, unsupported-version and execution/recovery refusals still apply.
   Redaction leaves `actions.atStageStart`, `actions.beginStep` and `actions.execute` to the lifecycle and the shared readiness predicate.
   A redacted run's current stage is judged against its availability as a visible run's is, and only the resulting `actions.disabledReason` code crosses.
   `actions.setSelection`, `awaitingChoice` and the award pick stay withheld from a redacted viewer, because a pick reads the routes and options that are the recipe's identity.
   That is a consequence of disclosure, not an authorization gate.
   This differs from Summary Redaction (`recipe-visibility/spec.md`), which computes no availability for a teaser.
   A run is the viewer's own started work, one record rather than a corpus, and an honest begin control cannot exist without a readiness answer.
   The GM bypass precedes the missing-recipe guard: a GM viewer is never redacted, even for a run whose recipe no longer resolves, so the GM still sees the run's persisted step snapshots (requirements, roll, consumed items) rather than a redacted empty card.
   Globally-visible recipes are likewise never redacted; with no recipe-visibility service available no redaction occurs.
   This mirrors the gathering blind-run redaction (the gathering listing builder), so the Journal never leaks a hidden crafting/alchemy recipe identity to a non-GM viewer.
   Gathering and salvage runs are not redacted by this projection (`redacted: false`); gathering's own blind-task redaction is applied upstream by its listing builder.
4. **Step projection is crafting-only.**
   `steps`, `currentStep`, `structureLabel`, `multiStep`, `isFinalStep`, each step's `detail.checkLabel`, and each step's `requirements` / `consumedIngredients` are populated for crafting runs only; gathering and salvage project `steps: []`, `currentStep: null`, empty structure labels, and `multiStep: false` / `isFinalStep: false`.
   Gathering's permitted mode-specific yield projection supplies its mode label (Direct, d100 roll, Routed by check or Progressive, and No roll for a Simple run) independently of crafting step fields.
   A step's `requirements` come from its persisted snapshot and `consumedIngredients` from the persisted consumed refs.
   Historical consumption enrichment MUST clone rows and preserve captured nonempty name/image, physical identity, quantity, order and stage association.
   Missing metadata MUST use consistent same-stage prepared summaries by exact actor-qualified Item UUID, then permitted exact live Item metadata, then consistent earlier entitled historical Item metadata, then scoped-component metadata only where a genuine component reference exists.
   Conflicting nonempty candidates at a fallback level MUST leave that field unknown rather than proceed to weaker evidence.
   A contradictory actor qualifier, bare id, UUID tail, name, image, requirement or array position MUST NOT establish physical identity.
   Historical metadata sources MUST be currently entitled, earlier terminal legacy reported receipts or applied versioned receipts; planned versioned effects MUST NOT qualify.
   Equal world-time timestamps MAY use the native newest-first terminal ledger's earlier suffix to establish chronology, but MUST NOT use display sorting or an unrelated collection's order.
   Historical metadata fallback MUST NOT copy quantities or operational state, write actor flags, or claim new consume-time capture.
   Recorded gathering yield MUST expose `rollModel: shared | perRow | unknown`, `roll: number | null`, per-row `rawRoll`, `effectiveRoll`, `threshold`, `cleared` and `qty`, and `unattributedAwardIndexes` into its actual receipt list.
   Quantity attribution MUST prefer explicit row linkage, then exact scoped component identity, then proven full source identity through retained registered, origin or alias Item UUIDs.
   Only equivalent simple Item compendium addresses with and without the explicit `Item` segment MAY normalize together within history matching; pack, document type and embedded ancestry MUST remain distinct.
   Conflicting explicit linkage MUST NOT fall back to a weaker match, and an award MUST contribute to exactly one selected row or remain unattributed.
   Multiple uniquely linked receipts MAY sum for one row; missing or invalid receipt quantities MUST remain unknown, and authored quantities or proportional division MUST NOT replace them.
   A redacted crafting run also projects `steps: []` (its requirements / consumed items never leak).
   Active `multiStep` follows the enabled multi-step feature and `recipe.steps.length > 1`; terminal `multiStep` follows recorded attempts as specified above.
   `isFinalStep` is `stepCount <= 1 || currentStepIndex >= stepCount - 1` for an active run; terminal records drive no execution action.
   `stepLabel` is a localized "Step X of Y" string only for a non-redacted multi-step crafting run; it is `""` for a single-step recipe (the structure label already conveys the single-step shape) and for a redacted run (so a hidden multi-step recipe never leaks its step count or active step name).
5. **`manualAdvance` is a legacy compatibility signal, not a versioned capability.**
   It is `true` for crafting runs — including redacted ones — and `false` for gathering, salvage and recipe-less alchemy fizzle history entries.
   Versioned gathering can nevertheless expose manual collection through `actions.execute`; every versioned mutation obeys the authoritative capability/refusal contract rather than this flag.
   Legacy authorization belongs to the advance seam (`resolveAdvanceSources`); versioned authorization belongs to the active-GM command boundary.
6. **`resolutionModeLabel` uses the player-facing label map.**
   It resolves through the localized mode-label map defined in `resolution-modes/spec.md` (_Player-Facing Mode Labels_) and never emits the raw `resolutionMode` token.
7. **`counts.active` feeds the nav badge.**
   It is the count of active (non-terminal) runs the Journal navigation surfaces as its active-run count badge.

## Item Flags

### Recipe Item Usage Flag

Tracks how many time an owned item granting knowledge of a recipe has been used to craft.

```js
Item.flags.fabricate.recipeItemUsage = {
  timesUsed: number,
  inert?: boolean,
};
```

Requirements:

1. `timesUsed` must be a non-negative integer.
2. Usage is tracked per owned item instance.
3. Maximum uses is configured per recipe item in `RecipeItemDefinition.caps.item.maxUses` (enabled by `caps.item.limitUses`), resolved from the recipe's linked definition.
4. When `timesUsed >= maxUses`, the item is exhausted.
5. On exhaustion the resolved `caps.item.whenSpent` decides disposal: `"destroyed"` deletes the item, `"inert"` (the default) keeps it and sets `inert: true` alongside the `timesUsed` write.
   The legacy `caps.item.destroyWhenExhausted === true` is the derivation for `whenSpent: "destroyed"`; absent or false derives `"inert"`.
6. `inert` is a **record** of the exhaustion event, **not a craftability gate**.
   Item-based access is filtered on `timesUsed >= maxUses` alone and never reads `inert`, so after a GM raises `maxUses` a copy may be `inert: true` and still grant craftability.
7. No Fabricate writer ever clears the flag — a merge write cannot remove a key, so it is sticky until something explicitly deletes it.
   A GM clears it via the Foundry item flag editor or a future repair flow, mirroring the Tool Broken Flag's escape hatch but **not** its gate semantics: `toolBroken` _is_ a gate, `inert` is not.

### Recipe Item Learning Flag

Tracks how many recipes have been learned from an owned recipe item under the learn cap.
It mirrors the Recipe Item Usage Flag: a distinct counter for the learn-cap mechanic, held on the same physical item document.

```js
Item.flags.fabricate.recipeItemLearning = {
  learnedCount: number,
};
```

Requirements:

1. `learnedCount` must be a non-negative integer.
2. This document-instance counter backs the `caps.learn.learnScope === "perInstance"` (default) scope; the count is tracked per owned item **document** instance, so a stacked `qty > 1` document shares one count.
3. It accumulates across every actor that holds the document and is **not** reset on transfer or ownership change.
4. The learn cap is configured per recipe item in `RecipeItemDefinition.caps.learn.learnsAllowed` (enabled by `caps.learn.limitLearning`; legacy mirrors `maxRecipes`/`limitRecipes`), resolved from the recipe's member book definition.
5. When `learnedCount >= learnsAllowed`, the learn budget is spent and no further recipe may be learned from the item.
6. If `caps.learn.destroyWhenSpent` is true, the recipe item is destroyed when its budget is spent.
7. This counter is independent of `recipeItemUsage.timesUsed` (craft-charges); the two are never conflated.
8. When `caps.learn.learnScope === "total"`, the learn budget is NOT this per-document counter but a single GM-authoritative shared world pool keyed `system::defId` (the recipe-item party learn pool); every actor's learns draw from that one budget.
9. **Deleting the holding document releases no consumed learn budget and leaves `Actor.flags.fabricate.learnedRecipes` untouched.**
   The counter dies with the document, so a `perInstance` budget is effectively discarded rather than refunded; a `total` pool key is not decremented at all, because the refund path resolves the pool key through a **still-held** source copy.
   Erasing a learned entry before deleting its source copy reclaims the slot; deleting first never can.

### Tool Item Usage Flag

Tracks how many times an owned tool item has been used.
Written only by the `limitedUses` breakage mode.

```js
Item.flags.fabricate.toolUsage = {
  timesUsed: number,
};
```

Requirements:

1. `timesUsed` must be a non-negative integer.
2. Usage is tracked per owned item instance.
3. The `breakageChance` and `diceExpression` breakage modes do not write this flag.
4. **Legacy catalyst-usage fallback.** When `flags.fabricate.toolUsage` is absent, the runtime MUST fall back to reading the legacy `flags.fabricate.catalystItemUsage = { timesUsed }` flag so in-flight per-item usage counters survive the 0.6.0 Catalyst→Tool migration without an item-flag rewrite.
   This fallback is meaningful **only** for migrated `limitedUses` tools (mapped from `degradesOnUse: true`); presence-only tools (`breakageChance: 0`, mapped from `degradesOnUse: false`) never read or write usage.
   The first post-migration `applyUsage` on a `limitedUses` tool writes `toolUsage` (authoritative thereafter); the legacy `catalystItemUsage` flag is never back-filled or cleared — once `toolUsage` exists it wins and the fallback path is not re-entered.
   The legacy `catalystUses` bare-number flag is read and coerced to the `{ timesUsed }` shape under the same fallback.

### Tool Broken Flag

Set by the `flagBroken` on-break action to mark an item as unusable as a tool until a GM clears the flag.

```js
Item.flags.fabricate.toolBroken = true;
```

Requirements:

1. When set to `true`, the item does not satisfy a crafting or gathering tool presence gate.
2. The flag is not cleared by Fabricate; the GM clears it via the Foundry item flag editor (or future repair flow).
3. The `flagBroken` action also appends a localized leading-space `(broken)` suffix (the literal `" (broken)"`) to the owned item's display name.
   The suffix is applied idempotently — never double-appended, and never appended to an item that was already `toolBroken`-flagged before the action fired.
   The suffix is display-only and is not auto-cleared by Fabricate; the flag (not the name) remains the authoritative presence-gate disqualifier (data-models req 7, gathering req 2).
   A managed component matched purely by name (no `registeredItemUuid`/alias ids) stops matching its component once renamed, so a GM clearing the flag must also restore the original name to regain `damaged`-tier recognition.

## Canvas Interactables

### Purpose

Bring crafting/gathering onto the Foundry VTT canvas as **Interactables** — drag-and-drop placements for Tool stations and Gathering-Task resource nodes.
A Fabricate Canvas Interactable is **region-first**: it is a **Scene Region** carrying a custom **`fabricate.interactable` Region Behaviour** (a `RegionBehaviorType`) that OWNS the authoritative state.
A **linked visual** (Tile by default; optionally a Drawing or an existing GM-placed Token) is **presentation-only**. **No synthetic actor or proxy token is ever created.** A GM drags a Tool / Gathering-Task entry from the GM-only scene-control Interactable browser (or drags a tool-linked Item) onto the canvas; a Region + behaviour + linked Tile is spawned (or a **region-only** interactable with no visible marker).
Spawning is **GM-only**.
Activation is **token presence**: a controlled token entering the region offers the controlling player a non-blocking interact prompt (see `gathering-and-harvesting` and `ui-world-scope` for the activation pipeline).

### Interactable Region Behaviour (`fabricate.interactable`)

The behaviour is registered via the module manifest (`documentTypes.RegionBehavior.interactable` + `"socket": true`) + `CONFIG.RegionBehavior.dataModels`.
The behaviour subscribes to its region events through a schema `events` field (`_createEventsField`).
All authoritative per-interactable state lives in the behaviour `system`:

```js
behavior.system = {
  interactableType: 'tool' | 'gatheringTask' | 'extension', // initial "tool" (unconfigured sentinel)
  extension: { providerId: string | null, kind: string | null, entryId: string | null }, // extension rows only
  sourceUuid: string, // the Fabricate Tool / Gathering Task source identity; initial "Fabricate.unconfigured.tool" (non-resolvable sentinel)
  systemId: string, // initial "unconfigured" (sentinel)
  toolId: string | null, // tool interactables
  taskId: string | null, // gatheringTask interactables
  environmentId: string | null, // resolved at drop (gatheringTask only)
  taskNodeLink: 'linked' | 'unlinked', // gatheringTask resource-node link (default "linked")
  node: object | null, // independent node pool when taskNodeLink === "unlinked"; else null
  name: string,
  presentation: { promptText: string | null, hidden: boolean },
  linkedVisual: {
    uuid: string | null,
    documentName: 'Tile' | 'Drawing' | 'Token' | null,
    mode: 'marker' | 'none', // "none" = region-only (no visible marker)
    missingPolicy: 'ignore' | 'warn' | 'recreate',
  },
  // `taskNodeLink` selects whether a gatheringTask shares the task's node or owns
  // its own — much like an FVTT token↔actor link:
  //   "linked" (default) — env nodeRuntime[taskId] owns counts/depletion/respawn (depletion
  //                        and respawn follow the gathering task); `node` is null.
  //   "unlinked"         — the behaviour owns its OWN independent pool, stored verbatim in `node`
  //                        (normalized node shape; independent lifecycle).
  // A `tool` is always linked with a null node.
  state: {
    enabled: boolean,
    consumed: boolean,
    locked: boolean,
    uses: { max: number | null, used: number },
    cooldown: { seconds: number | null, lastUsedWorldTime: number | null },
  },
  activation: { trigger: 'regionEnter', audience: 'players' | 'all' },
};
```

Built/read via `src/canvas/regions/interactableRegionFlags.js`; the class + CONFIG registration live in `src/canvas/regions/FabricateInteractableRegionBehavior.js`.

Requirements:

1. `interactableType`, `sourceUuid`, and `systemId` are **required** (`blank:false`) but now carry **`initial`s** — `interactableType: "tool"`, `sourceUuid: "Fabricate.unconfigured.tool"`, `systemId: "unconfigured"` (the unconfigured sentinels) — so the DataModel always instantiates **valid** even when the native "+ Add Behavior" path supplies an empty `system` (no `DataModelValidationError`).
   A behaviour still carrying the sentinels (or missing the type-appropriate `toolId`/`taskId`) is **UNCONFIGURED** (`isUnconfiguredInteractable`, the single authority) and is **inert until configured** (concealed from players, never grants activation; see requirement 5). `toolId`/`taskId` and `environmentId` are scoped by `interactableType`.
   A **Tool** interactable opens the unified window on the **Crafting** tab and injects the activated tool as a session-scoped `activeCanvasTool` (virtual-present) on activation.
   The Crafting tab is a shipped player surface (recipe browsing, detail, shopping list, craft execution, run summary), and the injected tool participates in tool-availability checks (`presentTools` derived from `_activeCanvasTool` in `src/ui/SvelteFabricateApp.svelte.js`).
   A **gathering-task** interactable opens the gathering app scoped to that environment + task, **auto-selecting both**.
   Its resource-node link is gated by `taskNodeLink`: by default (`linked`) it reads/decrements the **environment's `nodeRuntime[taskId]`** exactly like opening gathering directly (depletion and respawn follow the gathering task; the `node` field is null); when `taskNodeLink === "unlinked"` it reads/decrements its OWN independent pool stored in `node` (independent lifecycle — capacity, current, depletion timing, respawn policy).
   The read normalizes through `normalizeIndependentNode`; a link that claims `unlinked` but whose `node` does not normalize **downgrades** to `linked`.
   An independent pool takes neither the `refill` rule nor a `gainAmount`: `refill` reads as one node per interval and `gainAmount` is dropped.
   Only a `gatheringTask` may carry an independent node.
2. Spawning is **GM-only**.
3. Deleting the linked visual does NOT destroy the interactable; recovery is governed by `linkedVisual.missingPolicy`. **Region-only** (`mode: "none"`) is supported — the interactable works with no visible marker.
4. **Visibility is split from eligibility (Lock vs Disable).** A **DISABLED** (`state.enabled === false`) OR explicitly **HIDDEN** (`presentation.hidden === true`) interactable is **concealed from players**: the on-enter prompt does NOT fire (pure rule `shouldPromptOnEnter`) and the linked Tile marker is hidden from players (`tile.hidden = true`, GM-only; pure rule `resolveMarkerHidden`).
   A **LOCKED** (`state.locked === true`) interactable is **visible**: the marker stays shown and the prompt fires, but pressing Interact is **denied** with `FABRICATE.Canvas.Interactable.Denied.Locked` ("This is locked."). `evaluateActivationEligibility` still gates the actual activation (precedence DISABLED → LOCKED → CONSUMED → USES_EXHAUSTED → COOLDOWN, denied at Interact time with the specific reason).
   These pure rules live in `src/canvas/regions/interactableRegionActivation.js`.
5. **Creation MAY be sourceless; the result is born UNCONFIGURED + inert.** A `fabricate.interactable` behaviour MAY be created **without a resolvable source** — e.g. via Foundry's native Region → Behaviors "+ Add Behavior → Fabricate Interactable".
   The three identity fields carry **`initial`s** (`interactableType: "tool"`, and the `sourceUuid` / `systemId` **unconfigured sentinels** `"Fabricate.unconfigured.tool"` / `"unconfigured"`), so the DataModel always instantiates **valid** (no `DataModelValidationError`, no cascading sheet crash).
   The native add is therefore **allowed through**: the `preCreateRegionBehavior` edge defensively stamps the sentinel onto any empty identity field and shows the GM an **info** notice pointing at the Interactable config panel.
   Such a behaviour is **UNCONFIGURED** (`isUnconfiguredInteractable`: sentinel/empty `sourceUuid` or `systemId`, or a missing type-appropriate id) and is **concealed/inert** — the on-enter prompt does NOT fire (`shouldPromptOnEnter` ⇒ `isConcealed`), its marker is hidden from players (`resolveMarkerHidden`), and activation is **denied, never thrown** (`validateActivationRequest` returns `UNCONFIGURED` → `FABRICATE.Canvas.Interactable.Denied.Unconfigured`).
   A GM configures its identity (type → crafting system → tool/task → environment) from the rich config panel via the pure `planConfigureSource`, which writes the canonical `sourceUuid` (`buildInteractableSourceUuid`) through the existing GM-routed `updateBehavior` seam and never persists a partial identity; once configured it activates exactly like a drag/drop-placed interactable.
   A freshly-created interactable behaviour **never inherits another interactable's linked visual**: an inherited `linkedVisual.uuid` (Foundry region-duplication) is neutralised at creation so two interactables never share one marker.
   The pure decisions live in `src/canvas/regions/interactableCreationGuard.js` / `interactableRegionFlags.js` / `interactableConfigActions.js`; the `preCreateRegionBehavior` Foundry edge in `src/bootstrap/interactableBehaviorHooks.js` is a thin, no-throw adapter that allows creation, stamps the sentinel, and notifies the GM.
   Fabricate's own drag/drop placement paths are unchanged — they pre-build a complete `system` and never go through the unconfigured path.
6. **Token-presence re-validation is canvas-independent.** `validateActivationRequest`'s containment re-check — confirming the activating token is still inside the interactable's region before granting — MUST be resolvable without the validating GM's rendered canvas, since the active GM may not be viewing the requester's scene.
   It consults Foundry's authoritative token→region membership (`TokenDocument#regions`) first, then Foundry's own containment test, and only then a geometric test derived from the token document rather than its placeable.
   An absent membership record is never by itself a negative, because an unpopulated record cannot be distinguished from a genuine absence.
   Activation is denied `TOKEN_NOT_INSIDE` (`FABRICATE.Canvas.Interactable.Denied.NotInside`) only when the first source to return a determinate answer reports the token outside, and is admitted when no source returns one.
   The seam is `regionContainsTokenDocument` in `src/canvas/regionHitTest.js`; `InteractableManager#_tokenInsideRegion` is a thin loop over it that keeps the pre-existing "any token of the requesting actor is inside" admission.
7. **The controlled-token re-trigger honours elevation.** The `controlToken` / "interact here" re-prompt that re-offers the interact prompt for a token already inside an eligible region MUST test the token's own elevation against the region's elevation band rather than assuming elevation `0`, so an elevation-banded region can re-prompt a token standing in it.
8. **A companion's Extension Interactable is stored on the same behaviour.** `interactableType: "extension"` marks a row a companion module owns, identified by `extension: { providerId, kind, entryId }`.
   Its `sourceUuid` and `systemId` hold the fixed sentinels `"Fabricate.extension"` and `"extension"`, which carry no id, and `parseInteractableSourceUuid` reads no library source from them.
   It holds no `toolId`, `taskId`, `environmentId` or node pool, and the reader takes its ids from `extension` alone.
   A row with any of the three ids blank is UNCONFIGURED.
   The library types stay `INTERACTABLE_TYPES` (`tool`, `gatheringTask`), and only the schema's choices, `BEHAVIOR_TYPE_CHOICES`, add `extension`.
   Fabricate places one only for a registered Interactable Kind (requirement 9), and it prompts only through its kind (requirement 10).
   The activation socket drops its request, and the active GM's re-check denies it as `TYPE_MISMATCH` before any other check.
   The library marker sync leaves its marker to its kind (requirement 11), and `planConfigureSource` never re-sources it as a tool or task.
   The behaviour sheet is a `RegionBehaviorConfig` subclass that never shows the `extension` fields.
   A tool or task row's type select offers only the library types, and an extension row's sheet shows none of its identity fields.
   A no-throw `preUpdateRegionBehavior` guard (`mayApplyInteractableBehaviorUpdate`) cancels any update that moves `interactableType` to or from `extension`, or that changes a `system.extension` value.
   The guard keeps rows consistent and is not a security boundary: it does not read deletion or replacement operator keys, and Foundry does not run it for behaviours written through their parent region or scene.
   An update that resends a current value passes, so a full sheet submit of an unchanged row is allowed.
9. **A companion places its entries through an Interactable Kind.** The registry `interactableExtensions` (`src/canvas/interactableExtensions.js`) is built on `createExtensionRegistry`, keyed `providerId:kind`, and published as `game.fabricate.api.interactableExtensions` (`ui-extension-points/spec.md` § Canvas Interactable Extension).
   `registerInteractableKind` refuses an unknown key, an `apiVersion` other than `1`, an inactive `providerId`, a `kind` outside `/^[a-z0-9-]{1,32}$/`, a blank `label`, and a missing or async `listEntries`, `describePrompt` or `onInteract`.
   It refuses a duplicate key and answers an idempotent unregister, and it emits no hooks.
   An entry needs a non-blank `entryId` without surrounding spaces, a non-blank `name`, `regionName` and `markerTexture`, and a boolean `markerHidden`, and a malformed or repeated entry is dropped.
   A throw anywhere in reading `listEntries`, iterating its answer or reading an entry's fields reads as no entries, and is logged once per provider and callback per page session.
   Place interactables draws one section per kind after the crafting system's sources, titled with the kind's `label` and grouped by each entry's `group`, with the same row, drag and two place actions as a Tool row.
   With no kind registered it draws nothing more.
   The drop is accepted only while the kind is registered and lists the entry, and otherwise Foundry handles it.
   A player's drop of an entry is refused with the GM-only warning before the kind is asked for its entries.
   The spawn names the region `regionName`, uses `markerTexture` for the Tile, and writes `hidden` when `markerHidden` is true, with no environment step.
   On success the GM is told "Placed {name} on {scene}.", with "Only GMs can see its marker." when the marker is hidden.
   `listInteractables` answers a GM every placed row of a kind with its marker and `removal` and `madeMarker`, and a player gets an empty list.
   Both come from `planExtensionRemoval`, the one plan `removeInteractable` executes.
   It removes the whole region only when Fabricate made it and this row is its only behaviour.
   Otherwise it removes this behaviour alone, and in both cases the row's own made marker goes after it.
   The region then keeps its ownership flag while only Fabricate's rows share it, and loses it when a behaviour that is not Fabricate's does, so no later delete takes a region the GM uses.
   A marker whose reverse flag names another behaviour, as a copied region's does, is not the row's, so the row lists `marker: 'none'`.
   `removeInteractable` answers `removed`, `notFound`, `refused` or `failed`.
   Manage's Delete and the config panel's Delete run the same `planExtensionRemoval` for any region that holds an Extension Interactable, through `planRowRemoval` (`src/canvas/interactableExtensionRows.js`).
   A planner that throws removes only this behaviour and no marker, and each Delete plans again after the GM confirms.
   A kind's entries are read once per listing, and a `listEntries` that throws or answers anything but an array reads as unreadable rather than as a missing entry.
   Manage lists the row with its kind's `label` as its type, or the provider's module title (its id when it is not installed) when the kind is not registered, and its entry's `name` as its source.
   A kind that is not registered, an unreadable kind and a missing entry each show a short warning chip from `FABRICATE.Canvas.Manage.Kind` (`NotActiveChip`, `UnreadableChip`, `EntryMissingChip`).
   The chip carries its full sentence (`NotActive`, `Unreadable`, `EntryMissing`) as its `title` and as visually hidden text.
   Every row action is named after its row: "Open configuration for {name}", "Jump to the region of {name}" and "Delete {name}".
   Promote region to interactable offers each kind as a source type named by its `label`, with its entries grouped by `group`, and asks for no crafting system or name.
   Past three source types, or with a kind label over 16 characters, the source type is a select rather than a segmented track.
   A kind that lists nothing reads `FABRICATE.Canvas.Manage.PromoteNoEntries`, and a scene with no region reads `FABRICATE.Canvas.Manage.PromoteNoRegions`.
   `decidePromoteExtension` builds the row and `attachPromotedBehavior` adds only the behaviour, so the region keeps its name and is never stamped `interactableRegion`.
   The config panel shows the kind's `label`, or the module title, on its type chip and its linked fact, and no Test as player, Prompt text, Relink selected or Who can activate.
   A working row shows the hint `FABRICATE.Canvas.Interactable.Config.Kind.Hint` in place of the source picker.
   A kind that is not registered shows the `Kind.NotActiveTitle` notice with no hint, its fact value reads `Kind.NotAvailable`, and Status reads the Manage chip.
   An unreadable kind or a missing entry shows its Manage sentence as the notice, and its chip as the fact value and Status.
   That Status comes before Disabled, Locked and every other gate.
   A Tile or Drawing marker Fabricate makes for the row is hidden unless the kind lists the entry with `markerHidden: false`, and a Tile takes the entry's `markerTexture`.
   The config panel's Disabled and Hidden toggles reconcile the marker through `rowMarkerHidden`, so they never reveal a marker the kind hides, and a kind that is off, unreadable or no longer lists the entry keeps it hidden.
10. **An Extension Interactable prompts through its kind and opens on the pressing client.** `raisePrompt` (`src/canvas/regionEnterPrompt.js`) is the one place that decides, for the enter seam, the control re-trigger, the keybinding and the re-prompt after close.
   The library gates run first: the mover or a non-GM owner, and a row that is not Disabled, Hidden or unconfigured, so a concealed row asks its kind nothing.
   A row off the scene the client views raises nothing, because its press would open nothing.
   Then the kind's `describePrompt({ kind, entryId, actorId, isGM })` names the action.
   A kind that is not registered, a throw, a promise, or an answer with no label after trimming raises nothing, and the walk over a token's behaviours goes on to the next one.
   The prompt shows the label once, as its action button beside Dismiss, and as the toast's `aria-label`, with no name line and no prompt text.
   Tool and gathering prompts are unchanged.
   Pressing runs `interactWithExtension` (`src/canvas/extensionInteract.js`) on the pressing client, against the behaviour as it is then, and never the activation socket or the GM's grant.
   A row that is now off the viewed scene, Disabled, Hidden, or withheld by its kind opens nothing and says nothing.
   A client with Foundry's canvas turned off views no scene, so no row is off its viewed scene: it is prompted, its press opens the entry, and closing re-prompts it, as with a canvas.
   Otherwise `evaluateActivationEligibility` denies Locked and the other gates with their usual warning, then actor control and containment do, as for a library row.
   Then the kind's `onInteract` gets the same context and an `onClose` that re-prompts once.
   A second press of the same prompt opens nothing.
   A `describePrompt` or `onInteract` that throws or answers a promise is reported once per provider and callback per page session, the promise's rejection is handled, and the next entry works.
   The registry's internal `refreshInteractables({ providerId })` re-reads the showing prompt of that provider, closing it when its row no longer prompts and showing the kind's new label when it changed.
   The manager re-reads it the same way when a kind registers or unregisters, on `canvasReady`, and when a behaviour changes, and leaves a prompt another prompt replaced alone.
   It binds no delete hook, and a press on a row that has gone opens nothing and closes the prompt.
   An entry its kind withholds from a player leaves no trace on that client: no prompt, flash, socket message, chat or console line.
   **Who can activate** changes nothing here, as for a library row, and the config panel does not draw it for this row.
11. **An Extension Interactable's marker follows its kind on the active GM's client.** `createExtensionMarkerSync` (`src/canvas/extensionMarkerSync.js`) reconciles the `hidden` of each row's Tile or Drawing marker when its kind calls `refreshInteractables({ providerId })`, and for every provider when a kind registers or unregisters and on `canvasReady`.
   It walks every placed scene, not only the viewed one, and only the active GM writes, so a second GM connected writes nothing.
   A listed entry's marker takes `rowMarkerHidden`, and the marker of an entry that is gone is hidden and never shown.
   A kind that is not registered or whose entries cannot be read writes nothing.
   It never writes a Token, a marker whose flags name another behaviour, or one whose `hidden` already matches.
   Each scene and document type takes at most one `updateEmbeddedDocuments` per pass, planned as it is written so a marker deleted meanwhile is not in it.
   A pass waits for the one before it to land, and passes queued meanwhile merge into one, so a hidden marker is never written visible in between.

### Region-level ownership & provenance-aware deletion

A `fabricate.interactable` region reaches Fabricate through two different lifecycles that MUST be distinguished at delete time.
A **CREATED** region is spawned by a drag/drop or click-to-place placement and exists ONLY to be the interactable, so Fabricate owns the whole Region.
A **PROMOTED** region is a region the user already drew for another purpose (lighting/darkness, conditions, a third-party module) that a GM points Fabricate at via the Manage panel's "Promote region to interactable"; Fabricate owns only the one behaviour it attached, and the Region plus every other (foreign) behaviour on it are the user's data.

```js
region.flags.fabricate = {
  interactableRegion: true, // stamped ONLY on a region Fabricate CREATED
};
```

Requirements:

1. **Ownership is stamped at create.** When Fabricate CREATES a region (`_spawnInteractableRegion`) it stamps `flags.fabricate.interactableRegion = true` (`buildInteractableRegionFlags`).
   Promotion attaches a behaviour to the user's existing region and MUST NOT stamp this flag.
2. **Deletion removes only what Fabricate added.** Deleting an interactable (from the config panel or the Manage panel) routes through the pure decision `decideInteractableDeletion` (region flag + behaviour list + target behaviour → a plan) and the thin edge `executeInteractableDeletion` (`src/canvas/regions/interactableDeletion.js`).
   A region that is **Fabricate-created AND carries no foreign behaviours** is deleted wholesale (`region.delete()`).
   Otherwise — a **promoted** foreign region, OR a region also carrying non-Fabricate behaviours — only Fabricate's `fabricate.interactable` behaviour(s) are removed (`region.deleteEmbeddedDocuments('RegionBehavior', …)`), leaving the Region and every foreign behaviour intact; a now-stale ownership stamp on a kept region is cleared (`unsetFlag`).
   The confirm copy states which will happen (whole region vs only the Fabricate interactable).
3. **Safe legacy default.** A region created before this flag existed carries no ownership stamp, so its provenance is unknown; unknown provenance is treated as **promoted (do-not-destroy)** — the conservative choice that can never destroy user data.
   The cost is that a legacy Fabricate-created region may be left behind as an empty Region after its interactable is removed; that is a harmless leftover the GM can delete by hand, never data loss.
4. **The made marker goes after the plan.** Both delete paths read the linked marker before anything is deleted (`findMadeMarker`) and apply the plan through `executeInteractableRemoval`.
   It deletes the marker only when the plan's delete succeeded, and only a Tile or Drawing that carries `madeMarker: true` whose link round-tripped before the delete and whose own flags name that behaviour (`isRemovableMadeMarker`).
   A pasted region or a duplicated scene keeps its link to the original's marker, so nothing done to the copy (delete, remove marker, relink, disable, hide or the marker sync) deletes or writes that marker, and the config panel does not offer to delete it.
   A marker that cannot be deleted after its interactable was SHALL be named to the GM in a warning.
   A delete that leaves the interactable in place SHALL warn the GM too, and the config panel then stays open.
   A Token is never deleted, a marker the GM relinked or one made before the stamp stays on the scene, and a failed marker delete answers `markerRemoved: false`.
   The confirm copy says when the marker goes too, and the config panel then offers no separate "+ visual" choice.
   A Region deleted through Foundry's own controls removes nothing else, because Fabricate registers no delete hook, and nothing claims an undo recreates the marker.

### Uninstall-safe world cleanup

`fabricate.interactable` is a **module-defined RegionBehavior sub-type** (declared in `module.json`'s `documentTypes.RegionBehavior.interactable`, auto-namespaced, registered at runtime on `CONFIG.RegionBehavior`).
When Fabricate is **disabled or uninstalled** Foundry can no longer construct the sub-type, so every such behaviour becomes an unregistered-sub-type document that logs `"fabricate.interactable" is not a valid type` on every load of its scene, with no core UI to remove it.
On Foundry **< 14.360** the invalid behaviour cascade-invalidates its parent Region and the whole Scene; on **≥ 14.360** it is quarantined (raw source preserved) and only logged.
This is documented core behaviour for module sub-types — Foundry does NOT remove them on disable — not a Fabricate registration bug.

Requirements:

1. **GM-invocable cleanup.** Fabricate MUST expose a GM-invocable, uninstall-safe cleanup — `game.fabricate.cleanupInteractables()` — that a GM runs BEFORE disabling/uninstalling.
   It is a plain API method (no rendered UI control), runnable from a macro/console, GM-gated, no-throw, and confirmed via `DialogV2` with a summary (behaviours + markers + scenes).
   The summary's `kinds` counts the Extension Interactables it removes per kind, under the kind's label or, for a kind that is not registered, its module's title, and the prompt lists each as `FABRICATE.Canvas.Cleanup.Kind` ("{count} {label}") with the label escaped.
2. **Removes only what Fabricate owns.** The cleanup removes EXACTLY: every `fabricate.interactable` behaviour (`isInteractableRegionBehavior`, via `region.deleteEmbeddedDocuments('RegionBehavior', …)`), Fabricate's own **Tile/Drawing** markers (`isInteractableVisual` reverse flag, via `scene.deleteEmbeddedDocuments`), and clears the region-ownership stamp (`flags.fabricate.interactableRegion`).
   The pure decision `decideWorldInteractableCleanup` (scenes → id-keyed removal set + summary) and the thin edge `executeWorldInteractableCleanup` live in `src/canvas/regions/interactableCleanup.js`.
3. **Never deletes user data — with one documented asymmetry.** The cleanup NEVER deletes a parent Region (even a Fabricate-created one — an empty leftover region is a harmless artefact, unlike single-interactable deletion which may delete a created region wholesale), NEVER removes a foreign behaviour, and NEVER deletes a **Token** marker.
   A Token marker is an existing GM-owned token the GM relinked, so cleanup only CLEARS its reverse flag (`buildClearLinkedVisualFlags`) and leaves the token intact.
   The **asymmetry**: Tile/Drawing markers carrying the reverse flag ARE deleted — and because `relinkVisual` stamps the reverse flag onto ANY selected Tile/Drawing/Token, a Tile/Drawing the GM DREW THEMSELVES and then relinked as a marker is deleted too (only Tokens are exempted from deletion).
   This matches the explicit "delete tiles/drawings" scope; the GM must **unlink** such a hand-drawn marker (config panel "Remove") before cleanup/uninstall to keep it, and the docs state this caveat.
   Selection is fail-closed: a document without a well-formed reverse flag (`readLinkedVisualRef` → non-empty `linkedRegionUuid` + `linkedBehaviorId`) is never selected.
   A Tile or Drawing with the reverse flag is removed whether or not it carries `madeMarker`, so a marker made before that stamp existed still goes.
   Legacy/unflagged provenance is handled conservatively (behaviour removed, region kept), and an empty world is a no-op.

### Copied scenes and regions

Foundry's sidebar Duplicate saves a Scene clone whose embedded documents keep their ids (`keepEmbeddedIds` defaults to `true`, checked in 13.351 and 14.365).
A Region created with embedded behaviours, as a paste does, fires `createRegion` and no `preCreateRegionBehavior`, so its behaviours skip the creation guard's link neutralizer.
Either way a copy arrives with `linkedVisual.uuid` and its marker's reverse flag naming the original.

Requirements:

1. **The active GM repairs a copy.** `registerCopyRepairHooks` (`src/canvas/regions/interactableCopyRepair.js`) binds `createScene` and `createRegion`, and only the active GM writes.
   It binds no delete hook.
2. **A link follows the marker the copy brought, or is cleared.** `planCopyRepair` takes each interactable behaviour with a link.
   A link to the same-id Tile, Drawing or Token in the copy's scene, whose reverse flag names a same-id region and behaviour elsewhere, is re-pointed to that marker, and the marker's `linkedRegionUuid` to the copy's region.
   Any other link is cleared to region-only, so a region pasted beside its original never names the original's marker.
   A link that is already the behaviour's own, as an undo restores it, is left as it is.
   So is a link into the copy's own scene that names a missing marker, or one with no reverse flag, as a macro that creates a linked region leaves it, because it names no other row's marker.
   A Region that an undo recreates (`options.isUndo`) is not repaired, because its deleted marker returns by a separate undo and the link must still name it.
   A link whose same-id marker already names the behaviour, as a half-done repair leaves it, is re-pointed to that marker and the marker is not written.
3. **A duplicated scene keeps no marker naming another scene.** A marker in it whose reverse flag names a region outside the scene, and that no behaviour of the copy claims, loses its reverse flag.
4. **Behaviours first, in batches.** `applyCopyRepair` writes each region's behaviours in one update before any marker, then one update per marker type, and a refused write never stops the rest.
5. **A copy never reaches the original's marker.** Until the repair lands, the existing guards hold: `markerNamesBehavior` keeps a delete, the marker sync and the kind's marker reconcile off a marker whose reverse flag names another behaviour.
   So the kind's marker pass, the one `canvasReady` runs when the copy is first viewed included, writes nothing for a copy until both its link and its marker's reverse flag name it.
   The repair writes links and reverse flags only, and the reconcile writes only `hidden`, so neither undoes the other.

### Linked Visual reverse flags (holds no state; reflects env depletion + concealment)

The linked visual (Tile / Drawing / Token) carries only a reverse pointer back at its owning Region + Behaviour; it holds NO authoritative interactable state of its own (no node pool, no eligibility):

```js
visual.flags.fabricate = {
  isInteractableVisual: true,
  linkedRegionUuid: string,
  linkedBehaviorId: string,
  // Stamped only on a Tile or Drawing Fabricate created, so Fabricate's delete may take it.
  // A relink writes null.
  madeMarker?: true | null,
  // Stashed on the FIRST env-node depletion image swap so the available state can
  // be restored to the GM's actual marker texture on recharge (Tile markers only).
  markerAvailableImg?: string
}
```

Built/read via `buildLinkedVisualFlags` / `readLinkedVisualRef` in `src/canvas/regions/interactableRegionFlags.js`; created/relinked/recreated via `src/canvas/linkedVisuals/linkedInteractableVisual.js`.
Marker reflection (image swap + concealment) is reconciled by `src/canvas/regions/interactableMarkerDepletion.js`.

Requirements:

1. The default marker is a **Tile**; a **Drawing** (labelled zone) and an **existing GM-placed Token** are also supported.
   The reverse flag makes a Tile/Token HUD "Configure Fabricate Interactable" entry resolve.
2. The linked visual **never OWNS interactable state** — the authoritative node state lives on the behaviour (`system.node`) or the environment, never on the marker.
   It nevertheless **reflects two GM-controlled facts** about its owning behaviour (SHIPPED):
   - **Node depletion image swap (Tile markers only).** When the active node for a gathering task is depleted (`current <= 0`) AND the task/node configures a `depletedBehavior.swapImage`, the linked Tile marker swaps its texture to that image; when the node recharges (respawns above `0`) it flips back to the available image.
     The available image is stashed at `flags.fabricate.markerAvailableImg` on the first swap and restored on recharge.
     The depleted state is read from the **SHARED** `environment.nodeRuntime[taskId]` for a task-linked interactable, or from the behaviour's OWN `system.node.current` (+ `system.node.depletedBehavior.swapImage`) for an unlinked one.
     The decision (`resolveMarkerImage`) is pure; the sync (`syncInteractableMarkers`) is **active-GM-gated, no-throw, and idempotent**, reacting to the `gatheringEnvironments` setting change (gather decrement + world-time respawn) and `canvasReady`.
     Every other client sees the change through normal Foundry document sync.
   - **Concealment (all interactables).** When the interactable is DISABLED (`state.enabled === false`) OR explicitly HIDDEN (`presentation.hidden === true`), the linked Tile or Drawing marker is hidden from players (`hidden = true`, GM-only), reconciled in the same active-GM pass (`resolveMarkerHidden`).
     A LOCKED interactable's marker stays visible, and a Token marker is never written.
     The pass writes nothing for an Extension Interactable row, since no kind is registered yet.
3. A missing linked visual resolves cleanly to null — the interactable still functions (the central advantage of the region-first model).
   Recovery follows `linkedVisual.missingPolicy`, and `recreate` auto-recreates a **Tile only**: a missing Drawing or Token degrades to `warn`, because re-minting either would guess at authored geometry, a label, and colours the behaviour does not record.
   The decision is pure (`planMissingPolicy` in `src/canvas/linkedVisuals/linkedInteractableVisual.js`); only the recreate is an edge.
4. **The reverse flag alone never authorizes a write to the visual.** It is mintable over the socket, so a socket-routed UPDATE of a linked visual is permitted only when the patch is EXACTLY the provenance stamp — the `flags.fabricate` reverse block and nothing else, allowlisted leaf path by leaf path — or the link ROUND-TRIPS: the visual carries a well-formed reverse flag, the behaviour it names is a `fabricate.interactable`, and that behaviour's forward `system.linkedVisual.uuid` names this exact document.
   A socket-routed DELETE requires the round-trip and never accepts the stamp, which closes the mint-then-delete escalation.
   Both guards flatten nested and dot-notation keys alike before matching, so a flattened key cannot masquerade as a path it does not write, and both fail closed on a single foreign leaf.
   The round-trip is defence in depth rather than closure: the forward link is itself writable over the socket, so it raises the cheapest escalation from one message to a forged pair.
5. **A non-GM socket sender may write no interactable behaviour.** A behaviour update from a non-GM sender is refused, and the active GM warns about it at most once a minute per sender; a GM sender's update still applies.
   Every gathering start runs on the active GM, so no player path needs one, and `system.linkedVisual` (forward-link forge), `system.state`, `system.node`, `presentation` and every enable, lock or marker field are GM-only.
   The refusal lives in `src/canvas/interactableSocket.js`; requirement 4's visual guards are pure and live in `src/canvas/regions/interactableRegionFlags.js`.
6. **A made marker is hidden from its first frame.** Every path that creates a marker (placement, promotion, recreate and the region-only upgrades) writes `hidden: resolveMarkerHidden(system)` in the create payload and stamps `madeMarker: true` (`buildMadeMarkerFlags`).
   The region-only upgrades reveal the interactable in the same write that links the marker, so their marker starts visible unless the interactable is disabled or unconfigured.
   `relinkVisual` writes `madeMarker: null` on the selected document, and the provenance-stamp allowlist accepts that leaf only as `null`.

### Gathering-Task Node State — linked to the task by default, optionally unlinked/independent

A gathering-task interactable is either **linked** to the gathering task or **unlinked** (independent), selected by the `taskNodeLink` discriminator on the behaviour `system` — much like an FVTT token↔actor link.
By default (`linked`) it is a **pure `(environment, task)` shortcut**: node counts, depletion, and respawn follow the gathering task, owned entirely by the environment's `nodeRuntime[taskId]` (see `gathering-and-harvesting` → Gathering Resource Nodes) and `system.node` is null.
When `taskNodeLink === "unlinked"` the behaviour owns its OWN independent node pool stored verbatim in `system.node` — an independent lifecycle (capacity, current count, depletion timing, respawn policy, including the non-regenerating mode).
The active node's depleted state is reflected onto the linked Tile marker as an image swap (requirement 4 below).

Requirements:

1. **The task-node link is `linked` by default and may be `unlinked`.** A task-linked interactable (`taskNodeLink: "linked"`, `node: null`) opens the gathering app scoped to its `environmentId` + `taskId` (auto-selecting both) and reads/decrements the SAME `environment.nodeRuntime[taskId]` as opening gathering directly — depletion and respawn follow the task, and it does not alter environment node availability beyond a normal gathering attempt.
   An unlinked node (`taskNodeLink: "unlinked"`) reads/decrements its OWN `system.node` pool: depleting it never touches the environment node, and vice-versa.
   The link is resolved by `GatheringRichStateService._resolveNodeSource`, which returns the environment branch whenever there is no interactable ref, the behaviour is task-linked, or the behaviour/node cannot be resolved.
   The gathering listing a scoped session shows reads and gates on the same pool the attempt will decrement: the app threads its interactable ref into the listing as well as the attempt, and `GatheringNodeService.interactableRefFor` keeps that ref only on the behaviour's own row (matching `environmentId` and `taskId`, or `environmentId` alone in a blind environment), so every other row keeps the environment pool.
   Only a `gatheringTask` may carry an independent node; a link claiming `unlinked` whose `node` does not normalize **downgrades** to `linked`.
   The link is switchable post-placement and non-destructive — re-linking clears `system.node`, and re-seeding an independent pool reuses any node still carried on the behaviour.
2. Tool requirements resolve from `task.toolIds` against the system-owned Tools library (`system.tools`) at attempt time (so library edits to a Tool propagate to placed interactables).
3. **Independent-node lifecycle + world-time respawn.** An unlinked node persists its `current`/respawn timers on `system.node` through the active-GM behaviour-update edge (players cannot write a behaviour they do not own).
   On each world-time advance the primary GM scans scene region behaviours for unlinked-node gathering tasks and advances each `overTime` pool through the same calendar-aware respawn arithmetic the environment pass uses (`nonRegenerating`/`manual` never gain), writing the changed `system.node` back.
   The timed/waiting-run maturity decrement lands on the SAME pool the attempt gated against: the **environment** node for a task-linked interactable, or the independent pool re-resolved from the run's persisted `interactableRef` (with an environment-branch fallback if the behaviour is gone).
4. **Node-driven marker image swap (SHIPPED).** The `depletedBehavior.swapImage` (task-level when linked, or `system.node.depletedBehavior.swapImage` when unlinked) drives the linked **Tile** marker: when the active node is depleted (`current <= 0`) the Tile marker swaps to `swapImage`; on recharge it flips back (available image stashed/restored via `flags.fabricate.markerAvailableImg`).
   This is reconciled by an idempotent, active-GM, no-throw sync (`syncInteractableMarkers` in `interactableMarkerDepletion.js`) reacting to the `gatheringEnvironments` setting change and `canvasReady`.
   There is no migration — a behaviour with no `taskNodeLink` reads as linked with a null node, identical to a task-linked interactable.

### Session-Scoped Active Canvas Tool (`activeCanvasTool`)

Activating a Tool interactable injects a **virtual-present** tool into the crafting/gathering availability checks instead of minting a synthetic `Item`.

Requirements:

1. The virtual-present payload is system-scoped: `presentTools = { systemId, componentIds, toolIds }`, keyed by the station's library `toolId` and any linked `componentId` (`## Tool` requirement 9).
   A virtual-present match fires only when the evaluated task/recipe's own crafting system id equals the active tool's `systemId`, so a station tool from system A cannot satisfy a system-B prerequisite sharing the same `componentId` or `toolId` string.
2. A virtual-present tool is treated as satisfied **without the actor owning the item** and is **excluded from breakage and usage** (it is the station's tool, not the actor's).
3. `activeCanvasTool` is session-scoped on the `SvelteFabricateApp` instance: every `show(tab, { activeCanvasTool })` replaces it, a plain `show(tab)` clears it, and `close()` clears it.
   It is system-scoped per the rule above, and with no active tool the payload is null (inert).
   Station presence belongs to the player's app session, not to a run: the payload is never written to a crafting or gathering run record, a stage's `selectionPlan`, or the run authority's ledger (request records, replies or prepare-token bindings).
   What a command did with it is ordinary execution evidence: under check-driven Tool breakage a stage that used the station's Tool records it in `usedTools` with `virtual: true`, and a prepared check retains the Tool-bonus contributions it was described with.
   A gathering `execute` records it the same way in its execution journal's Tool effect, whose plan and applied receipt are made under that command's station alike; an owned working copy of the Tool is matched before the station.
4. UI placement: when an active tool is set it is surfaced as a status chip in the tab header bar's right-side context cluster (alongside gathering's weather/time/region), implemented in `ActorSelectTopBar`.
   The chip names the station's Tool by the Tool display-name precedence of `## Tool` requirement 13 — its **Display label** (`label`, resolved for the station's crafting system), then its name snapshot, then its linked managed component's name — and falls back to the generic localized label only when none of those resolves.
   The Crafting and planned Alchemy tabs should place the chip in their own header right bar once those headers exist.
5. The player app carries the station per call.
   The player app supplies `presentTools` to recipe detail hydration (`hydrateCraftingRecipe`), selected-set evaluation (`evaluateSelectedSet`), craft submission (`craftRecipe`), the step advance (`advanceCraftingRun`), the Journal listing (`listJournalForActor`), and every `runType: 'crafting'` Journal run command as that command's `payload.presentTools`.
   On the active GM, a version-1 crafting `start`, `beginStep`, `describeCheck` and `execute` evaluate Tool presence with that command's own payload and nothing else; no command inherits a station from an earlier command of the same run.
   A started stage re-validates its Tools when it resolves, so a stage begun at a station resolves only while a station supplying that Tool is active again; a check described with the station is redeemed by an `execute` that must carry it too.
   The Journal projection and the stage commands answer Tool readiness from the one shared predicate (`RunJournal` requirement 2) under the same viewer's station, so a control the projection enables with the station is one the command accepts with it.
   Replacing or clearing the active station refreshes the open recipe's hydrated detail and the Journal's stage readiness without a loading indicator, keeping the open recipe selected.
   Gathering carries the station the same way: its versioned start takes `payload.presentTools`, and every `runType: 'gathering'` Journal run command, including the `execute` a ready `startGatheringAttempt` sends in the same call, carries it as that command's `payload.presentTools`.
   On the active GM a version-1 gathering `execute` re-validates its Tools with that command's own payload and nothing else, so a gathering begun at a station resolves only while a station supplying that Tool is active again.
   The Journal projects a live gathering run's Tool readiness through the same presence match (`matchGatheringTools`) under the viewer's station: a live, visible (non-blind, non-withheld) run whose Tool is neither held nor supplied reports `toolRequired` and an unavailable resolve action, agreeing with the command on that presence match.
   Tool prerequisite and requirement gates are asynchronous and stay with the command, and a run with a stale or disabled Tool reference reports none, because the command clears it as invalid.
   Alchemy submission (`submitAlchemyAttempt`) carries it as the brew's start `payload.presentTools` and, when the matched stage executes in the same call, as that `execute` command's `payload.presentTools`, never inside a `selectionPlan`; the active GM runs the matched start on the same per-command presence view as a crafting start.
   The shopping-list aggregate evaluates its Tools through the player app's per-call station view of the recipe manager and is re-evaluated on every listing load, so a Tool the active station supplies is not listed to acquire, and is listed again once the station is cleared.
6. `presentTools` is a client-asserted claim, as on gathering's versioned start.
   The active-GM authority does not re-verify that the sender's token occupies an activated station, and the re-resolution it performs under its execution claim (§ Authority Ledger and Recovery Boundary) does not include it.
   The claim can satisfy only Tool presence within its own crafting system; it never causes usage, breakage, consumption or an award.
7. The station does not reach salvage, companion pooled holdings (`presentTools: null`), or the world-time automatic advance, which has no player command to carry one and so blocks or refuses a Tool-bearing stage without spending.

### Item → Tool Drop Resolution

When a GM drops a real Foundry Item onto the canvas, the dropped Item is resolved to a Tool through the list-aware, system-scoped component resolver (**Component Item Matching**) above, against the system's component set: the item is resolved once to the single component it IS, and the drop spawns the Tool whose `componentId` equals that resolved id.
An Item whose durable identity names a different component is NOT resolved to a Tool via an inherited, transitive `_stats.duplicateSource`.

### Drop-Time Environment Resolution Precedence

When a Gathering-Task Interactable is dropped, its `environmentId` is resolved by this precedence chain (pure decision in `src/canvas/environmentResolution.js`):

1. **Tagged Scene Region** — the drop point falls inside a Foundry Scene Region flagged `flags.fabricate.environmentId`.
   One unambiguous existing hit auto-resolves (a `ui.notifications.info` names the resolved environment); multiple hits are ambiguous and fall through to the dialog.
2. **Task `defaultEnvironmentId`** — the task's new optional placement-hint field (a single existing id; a stale id falls through).
3. **GM dialog** — neither auto-source resolved (or the region was ambiguous).
   Cancel **aborts the spawn** (no region is created).

Holding **Alt** during the drop always **forces the GM dialog**, bypassing tiers 1 and 2.

Note the two distinct uses of an environment id at different lifecycle stages: a **Scene Region `flags.fabricate.environmentId`** is a _drop-time placement_ hint used only to resolve which environment a dropped interactable belongs to, whereas `environment.sceneUuid` is the _runtime gathering gate_ that ties a composed environment to a scene during attempt validation.
They are unrelated mechanisms.

## Macro Contracts

### Dynamic DC Macro Contract

The dynamic DC macro is a **crafting-check** mechanism, and within crafting it reaches exactly the two DC-bearing check slots.
Those are `craftingCheck.simple` — the shared pass/fail slot backing the `simple` and `routedByIngredients` modes and the alchemy `simple` check mode — and `craftingCheck.routed`, backing `routedByCheck` and the alchemy `tiered` check mode.
Both resolve their target through `resolveCraftingCheckTarget` (`src/systems/craftingCheckRefusal.js`), which calls `craftingCheckAnchorDc` for the fixed anchor, and then through `CraftingEngine._resolveSimpleCheckDc`, the sole dynamic-DC caller of the shared macro executor.
No other check reaches either symbol; the player listing's `craftingCheckRefuses` reads the same pre-roll resolution to decide `checkUnrollable` and never runs the macro.
The crafting `progressive` check has no DC at all — salvage resolves its DC through `resolveSalvageDc` in `src/systems/salvageCheckTarget.js`, a per-record `dcOverride` when finite, else the slot's static `dc`, else a literal `15`, and gathering through `gatheringBaseDc`, a task's finite `dcOverride`, else the DC of the tier its `checkTierId` names in the check's `tiers`, else the slot's static `dc`, else `15`; neither consults a macro, and under a gathering check's `dcScope` of `system` gathering reads the slot's `dc` alone.
Their targets resolve through `resolveSalvageTarget` (`src/systems/salvageCheckTarget.js`) and `gatheringCheckTarget`, which delegate a fixed target to those DC resolvers and run no macro.
Salvage and gathering nonetheless persist `dcMode`, `macroUuid`, and `tiers`, because they reuse the `SimpleCheck` and `RoutedCheck` shapes so the Checks-tab editors can be shared.
No DC-resolution path outside the crafting check reads any of the three.
They are not inert for that reason.
Outside the shared Checks-tab editors, which round-trip whatever their slot holds, salvage's `simple.tiers` has one reader: the per-component salvage DC control (`src/ui/svelte/apps/manager/component/salvageDcPresets.js`) builds its preset options from `salvageCraftingCheck.simple.tiers` in EVERY salvage resolution mode, routed included — there is no `.routed.tiers` sibling for presets.
Under a fixed target a preset is a named tier's `dc`; under a character-value target it is a named tier's `adjustment` that is valid for the active adjustment kind (any finite number added, a multiplier above zero); under a count check it is a named tier's non-null `successes`.
Because salvage never runs a DC macro, the control's system-default option names the slot's static DC whatever `simple.dcMode` says, so `simple.dcMode` is round-tripped by the shared editors only.
Dropping salvage's `simple.tiers` would therefore silently empty that preset list, so arithmetic DC resolution does not license removing it.
Gathering task overrides have no preset source at all: gathering authors no recipe tiers, so a task's check override is a single number field.
`macroUuid` is the one of the three with no reader at all on salvage or gathering, and gathering has no manager-side reader of any of them.

Before the configured macro runs, `resolveCraftingCheckTarget` computes an **anchor** for the crafting check slot being resolved, and validates it: a target refusal aborts before the macro runs.
Under a fixed target source the anchor is the anchor DC `craftingCheckAnchorDc` computes; under an attribute source it is the adjusted character value (see `resolution-modes/spec.md` § Check Target Resolution).
The anchor DC is the recipe's selected difficulty tier — `Recipe.checkTierId` matched against that slot's `tiers[].id` — when it names a tier that still exists, and the slot's static `dc` otherwise.
`CraftingSystemManager._normalizeSimpleCraftingCheck` and `_normalizeRoutedCraftingCheck` normalize that `dc` to a finite integer, defaulting to 15, on every save, so a normalized crafting check slot's static `dc` is never absent or non-finite.
`craftingCheckAnchorDc`'s own fallback to a literal `15` therefore guards only a check config that reached it without that normalization, and is not reachable through normal play.

When a crafting slot's `dcMode` is anything other than `dynamic`, or no `macroUuid` is configured, the anchor IS that check's resolved target and no macro runs.
When `dcMode` is `dynamic` and a `macroUuid` is configured, `_resolveSimpleCheckDc` runs that macro and hands it one payload object containing:

- `recipe`
- `craftingSystem`
- `craftingActor`
- `candidateIngredientSet`
- `anchorDc` — the anchor resolved above, before the macro runs: the anchor DC under a fixed target, or the adjusted character value under an attribute target
- `evaluation` — a structured clone of the slot's normalized check evaluation

Fabricate exposes that exact object with identity as `scope`, `context`, and `args`.
The `scope` identifier provides Foundry-facing familiarity while `context` and `args` remain backward-compatible aliases.
This is not full native `Macro#execute` behavior: Foundry's native `scope` is a rest copy, and Fabricate does not add Foundry's native `speaker`, `actor`, `token`, or `character` locals.

Fabricate applies `Number(result)` to the macro's return value.
When the coerced value is finite, Fabricate truncates it to an integer and uses it as that crafting check's target, replacing the anchor before any relative multiplication and before a sum/under `targetDelta` applies.
An absent configured macro, a `dcMode` other than `dynamic`, a thrown error, or a result whose numeric coercion is non-finite all leave the anchor in force, so a recipe's difficulty tier and a dynamic DC macro compose rather than acting as alternatives: the tier sets the number the macro is asked to adjust.

The shared executor deliberately evaluates the selected script Macro command instead of calling `Macro#execute`.
This keeps player-initiated workflows from being blocked by Foundry's current-user Macro permission gate.
The direct evaluation bypasses only the client-side Macro document check and grants no additional server or document authority; the script still runs as the current player.
Foundry runtime globals `game`, `foundry`, `ui`, and `fromUuid` remain directly available and are not injected as payload parameters.
Errors thrown by a configured macro propagate unchanged to the owning Fabricate workflow, which decides whether to abort or apply a documented fallback such as the anchor fallback above, as does the executor's own `Macro not found or invalid` error when the configured uuid resolves to no document or to one carrying no string `command`.

### Additional Dice Macro Contract

A count check whose `pool.additionalDice` is enabled with `source: 'macro'` names a read macro and a spend macro (`resolution-modes/spec.md` § Additional Dice).
Both must be `script` macros, checked at the call site before either runs: a read macro of any other type makes additional dice unavailable (`resourceMacroFailed`), and a spend macro of any other type refuses the spend (`spendRefused`) without running.
Both run through the shared executor on the client that executes the roll: the acting player's for an immediate roll, bulk salvage included, the claim-holding GM authority for a prepared check and every group roll, and the executing GM for a Standalone Check Roll.
Each receives one payload object, exposed with identity as `scope`, `context` and `args`.
Macros must read the payload.
The executor binds only `scope`, `context` and `args`, unlike core `Macro#execute`, so a bare `actor`, `token`, `speaker` or `character` is not defined on any path and the macro throws.
`game.user` is the executing client's user: the GM on a prepared check or a Standalone Check Roll.
The read payload is `{ actor, user, craftingSystem, activity, recipe, component, task, evaluation, rolls }`:

- `actor` is the acting actor;
- `user` is the acting user: the rolling client's user on an immediate roll, the attested sender on a prepared check, and the calling GM on a Standalone Check Roll;
- `activity` is `'crafting' | 'salvage' | 'gathering'`, and `null` on a Standalone Check Roll;
- `craftingSystem` is the attempt's crafting system, and `recipe`, `component` and `task` its subject, each `null` when the attempt has none to name;
- on a prepared check and on a Standalone Check Roll, `craftingSystem`, `recipe`, `component` and `task` are `null`, and on the one read a bulk choice is offered from, so is any of them its covered rows do not share;
- `evaluation` is a structured clone of the normalized evaluation;
- `rolls` is 1, or the number of rolls one bulk choice covers.

The read macro returns the amount available.
A finite number of 0 or more is floored; anything else, a numeric string included, or a throw, makes additional dice unavailable (`resourceMacroFailed`) for that attempt, which still rolls without them.
The spend first runs the read macro again: a failed re-read refuses `resourceMacroFailed`, and an amount now below this roll's dice refuses `resourceChanged`.
The spend payload is the read payload plus `dice`, the dice bought for this roll, and `delta`, which is `−dice` in resource units at one unit per die; a macro applying another exchange rate converts it.
The spend macro returns a truthy value once it has deducted.
A falsy result or a throw aborts that roll before its main dice (`spendRefused`).
Whatever the macro already changed stands, and Fabricate never refunds or retries.
On a prepared check it must settle within the caller's maximum wait for a reply (_Authority Ledger and Recovery Boundary_); the executor itself enforces no timeout.

### Crafting Check Macro Contract (Removed in 1.8.0)

The crafting-check macro / built-in game-system adapter path has been removed.
The GM-authored roll formula is now Fabricate's built-in check: a plain dice expression the engine rolls and evaluates natively, giving GMs a low-complexity check without writing a macro or relying on a dnd5e/pf2e stat adapter (see requirement 30 in _Data Models_).
A crafting check is now usable IFF its resolution mode has an authored roll formula (`craftingCheck.simple|routed|progressive.rollFormula`); the engine rolls that formula and evaluates the outcome itself.
There is no macro-return contract — when a required check (progressive, or `routedByCheck` mode) has no authored roll formula the attempt fails loudly with zero mutation (the required-check guard), and an optional check (simple, alchemy, or `routedByIngredients`) with no formula is a no-op.
The `routedByIngredients` optional pass/fail check reads `craftingCheck.simple.rollFormula` (the same shared slot as `simple`/`alchemy`), not `craftingCheck.routed`.

`routedByCheck` mode keys on the engine-evaluated outcome tier NAME produced by rolling `craftingCheck.routed.rollFormula`.
The same outcome-name normalization the provider routing applies (engine-evaluated, not a macro return):

1. `outcome` is interpreted using trim-normalized, case-insensitive comparison.
2. Preferred reserved keyword:
   - `fail` (failed craft outcome)
3. Accepted failure aliases (same normalization rules):
   - fail-family: `fail`, `failed`, `failure`, `f`
   - miss-family compatibility aliases: `miss`, `missed`, `m`, `nothing`, `none`, `whiff`, `whiffed`
   - hazard-family compatibility aliases: `hazard`, `danger`, `complication`, `trap`, `oops`
4. If the normalized `outcome` matches a reserved failure keyword, it does not route to a result group and is treated as failure.
5. Otherwise, `outcome` must equal a `ResultGroup.name` for the active recipe under the same normalization rules (explicit `checkOutcomeIds` tier assignment wins first; see `resolution-modes/spec.md`).
6. If a non-reserved `outcome` does not match any `ResultGroup.name`, classify as crafting-system misconfiguration error.

### Property Macro Contract

Input context must include:

- `recipe`
- `craftingSystem`
- `craftingActor`
- `ingredientPool`
- `resolvedIngredients`
- `resolvedTools`
- `resolvedEssences`
- `essenceSources`
- `checkResult`
- `result`
- `step`
- `iterative` — present only when an iterative step's result group is awarded: `{ counters: { [counterId]: number }, terminal: { kind, attempt, resultGroupId }, check }`.
  It holds the step's final counter values and how the step ended.
  `check` is the terminal attempt's logged check, cloned whole.
  It is `null` only when that attempt's action rolled no check (`check: 'none'`), and `value` is `null` on a landed check.
  Each macro call, result or essence, receives its own copy, so a macro cannot change the run or another macro's view.
  The facts are read from actor flags the owning player can write, so they are bounded before any macro sees them: `counters` keeps at most the first 64 entries whose id matches `[\w-]+` (never `__proto__`, `constructor` or `prototype`) and whose value is a finite number; `terminal.kind` is a string (`''` when it is not one), `terminal.attempt` a finite number or a numeric string read as its number (`0` otherwise), and `terminal.resultGroupId` a string or `null`; and a `check` longer than 16,384 characters once serialised reads `null`.
  Facts that still cannot be copied skip that one macro with a console warning, and the award goes on.
  They remain player input: a macro looks a counter up by an id it knows and never builds a returned path from a counter id, because `foundry.utils.setProperty` skips only `__proto__`, `constructor` and `prototype`, so a path through a key such as `toString` writes onto a shared built-in.
  In iterative mode `checkResult` takes three shapes: unrested, checked terminal: the evaluated roll plus `resolutionMeta`; after a Post-goal Rest or an unchecked terminal: `{ resolutionMeta }` with no roll keys; a choice settled later: `null`.
  A macro tests `iterative.check`, not `checkResult.success`, because a missing roll reads `undefined`, which looks like failure.
  `checkResult.resolutionMeta.disposition` reads `success` whenever a group is selected, so a macro reads `iterative.terminal.kind` for how the step ended.

An essence property macro (`EssenceDefinition.propertyMacroUuid`, see `recipes-and-steps/spec.md` _Essence Property Macros_) receives two further context members the result's own property macro does not:

- `essence` — the resolved `EssenceDefinition` whose macro is running.
- `essenceQuantity` — that essence's resolved quantity for this craft or salvage result, taken from `resolvedEssences[essence.id]`.

Without these two members a macro shared across essences could not tell which essence invoked it, making the archetypal "+1 damage per unit of Fire" macro impossible to author.

Return shape:

```js
{ [propertyPath: string]: any }
```

Each returned path is applied with `foundry.utils.setProperty`, immediately after that macro returns.
Returns are never spread-merged into one map first, because the returns are string paths and a subtree return is not order-equivalent to a leaf return under a merge.
Two macros writing the same path is supported, resolves last-writer-wins, and is not an error.
A path that cannot be written (for example because an intermediate segment is `null` or a primitive) is logged and skipped.
For the essence property macro loop specifically, that failure is isolated to the essence whose macro produced the unwritable path: every other essence's macro, and the result's own macro, still runs and still applies.

A result's own property macro runs only when its uuid resolves to a `script` Macro with a string command.
Otherwise it is logged and skipped silently, as an essence property macro is, and only a macro body throw raises a notification.
An iterative award is a GM-authority execution, so its result and essence property macros run on the active GM's client.
Their bound is the live-recipe rule below (_A macro read from a run record runs only when live world data links it_).

#### The complication macro runs on a GM client whatever the activity

A component complication's `macroUuid` (behaviour in `recipes-and-steps/spec.md` _Complication Macros_) shares this contract's execution SHAPE and departs from it in three stated ways.

- Its input context is its own: `{ kind: 'componentComplication', craftingSystemId, activity, resolutionId, resultId, bucket, effectRollTotal, component, complication, actor, token, speaker, requestingUser }`.
  It carries no `recipe`, no `ingredientPool` and no `resolvedEssences`, because a complication is a consequence of a progressive STAGE rather than of an item build, and it returns no property map: nothing is applied from its return.
- Its scope is Fabricate's `('context','args','scope')` binding under `"use strict"`, not Foundry's own `#executeScript` bindings, so every other name a macro author reaches for resolves as a GLOBAL on the executing client.
  `canUserExecute` is not consulted and `MACRO_SCRIPT` remains deliberately unconsulted.
- **It executes on a GM client rather than on the current user's**, so that a complication's authority does not depend on whether the activity was time-gated.
  The consequence is that `game.user.character` is the GM's (normally none), `canvas` is whatever scene the GM is viewing and may not be ready, the token selection is the GM's, and `game.user.isGM` is TRUE — so a macro branching on it flips.
  `speaker`, `actor` and `token` are therefore supplied explicitly on the scope, resolved GM-side from the addressing; a complication macro that needs the acting player's own client, such as any UI prompt, cannot work.
  The bypass of `canUserExecute` is justified for this surface by the addressing-only payload, the server-attested sender and the GM-side actor re-authorization stated in `recipes-and-steps/spec.md` _Complication Macros_, and NOT by the "no added authority" argument the acting-client macro surfaces rest on, which is false of a GM client.
  A run-record award's result and essence property macros also run on a GM client, and the live-recipe rule below bounds both: it decides which result macro runs and which system's essence macros run.

#### A macro read from a run record runs only when live world data links it

A result's own property macro gated on `features.propertyMacros` runs with whatever `propertyMacroUuid` the awarded result carries, as a `script` Macro only: an unresolvable or non-script uuid is logged and skipped, and a body that throws logs an error and raises a `Property macro failed` notification; either way the item is still created without the macro's changes.
When the result was read from a run record — a begun run's `termsSnapshot` or a pending award choice's member snapshot — the uuid MUST also be linked by the live recipe, as `recipes-and-steps/spec.md` § A begun run keeps its accepted terms requirement 6 states; otherwise it is skipped before resolution.
Essence property macros read their uuids from the live crafting system; for an award read from a run record, that system is the live recipe's (`craftingSystemId` of the recipe looked up by the record's own `id`), never the run record's own `craftingSystemId`, and a deleted recipe runs no essence macro.
Salvage results read their uuids from live world data and are not affected.

### Success Macro Contract (Removed in 1.8.0)

The step-level success macro has been removed.
Crafting outcomes are resolved entirely by the engine (check formula, resolution mode, and consumption policy); there is no GM-authored success-side macro hook.

### Failure Macro Contract (Removed in 1.8.0)

The step-level failure macro has been removed.
A step failure is handled entirely by the engine's failure-consumption policy; there is no GM-authored failure-side macro hook.

## Foundry Multi-Write Invariants

When one Fabricate operation uses multiple separate sequential Foundry settings, flag, or document API calls to establish one invariant, it MUST treat the calls as a compensating transaction, except for the versioned execution-journal operations specified below.
Equality of the primary setting, flag, or document value MUST NOT short-circuit the operation when an ancillary invariant may still require repair.

Before the first write, the operation MUST snapshot the complete pre-state needed to restore every affected key or document, including whether each key existed separately from its stored value.
It MUST perform forward writes in a declared order.
If a forward write fails, it MUST compensate every completed write in reverse order and restore both prior values and prior key presence.
If compensation also fails, the operation MUST report the original failure and every compensation failure rather than presenting a successful rollback.

Tests MUST cover a same-primary-value call that repairs an unsatisfied ancillary invariant, each forward-write failure boundary, reverse compensation after every partially completed prefix, restoration of absent versus present-with-undefined or equivalent values, and compensation failure reporting.

This requirement applies only when the application composes separate sequential API calls into one invariant.
A single Foundry atomic or batched document operation does not require application-level compensation merely because its one API call writes several documents or fields.

Versioned execution-journal operations deliberately use durable intent, ordered effect phases and actual receipts instead of compensating rollback.
An ambiguous effect requires manual recovery and must never be replayed automatically.
The journal records the known applied prefix and uncertain boundary; the preceding compensation requirements continue to apply outside this versioned exception.

**Reverse-compensating a delete cannot restore document identity.**
Value and key presence are restorable; a document's `_id` and its `_stats` are not.
`_stats.systemId` and `_stats.systemVersion` are captured at creation, so a compensated delete-then-recreate produces a document that is not the document it replaced even when the restored value is byte-identical.

## Destructive Pass Safety

Crafting definitions are persisted in `world` settings, one whole-array key per entity class.
This section governs the destructive passes that prune durable state against those records; it constrains no record's contents.

**Corpus order is not semantic.**
No consumer may depend on the order records are returned in.

### Valid Id Basis

A **Valid Id Basis** is the set of live-corpus id sets a destructive pass derives its "still valid" answer from — the valid recipe, system, component and salvage-component id sets a cleanup pass builds before pruning anything that names an id outside them.

**A destructive pass runs only when its Valid Id Basis is known-complete.**
A pass whose basis is incomplete does not see a live record, concludes the thing naming it is stale, and deletes durable state that was never stale.

**The requirement is scoped to the KIND of prune, not to the moment it runs.**
A **corpus-derived** prune asks "is this id still in the live corpus?" and removes everything that is not.
It infers a deletion from an ABSENCE, so it is governed by this requirement wherever it runs — at startup, and equally in the flag cleanup a GM triggers by deleting a recipe, deleting a set of recipes, deleting a crafting system, re-importing a compendium pack, or changing a system's resolution mode.
Those mutation-time paths recompute the same id sets from the same live managers and call the same destructive collaborators, so the loss is identical and the trigger is more ordinary than a boot.
A **subject-targeted** prune asks instead "does this name one of the ids the caller just removed?".
Those ids are positively known, and no missing corpus can make a just-deleted id valid again, so a subject-targeted prune needs no Valid Id Basis and MUST NOT be gated on one.

**A gated mutation-time pass that prunes ACTOR-SCOPED durable state MUST name a subject-targeted fallback whenever the mutation removed something**, and the fallback runs in the refused sweep's place.
Without it the gate trades a data-loss defect for a flag leak: the actor flags the mutation itself orphaned are the reason the cleanup path exists, nothing else re-derives them, and nothing would detect their absence.
What a refusal gives up is therefore only the hunt for orphans of UNKNOWN origin, which the startup pass reconciles on the next known-complete boot.
A mutation that removed nothing — an import, or the public orphaned-flag entry point called with no id set — has no fallback and needs none: an omitted sweep there removes nothing and leaks nothing.

**The discovered-results prune is not a pass of its own.**
It rides the learned-recipes clean-up, so it is declared on the `recipes` entity kind that pass declares, and it is omitted with that pass when the basis is not known-complete.
Its subject-targeted fallback is the learned-recipes fallback, which deletes `discoveredResults.<recipeId>` for exactly the recipe ids a mutation removed.
The entries are actor-scoped durable state, so the requirement above to name a fallback applies to them.

**A pass that prunes only world- or user-scoped PREFERENCES is exempt from the fallback requirement, and the exemption is stated because the obvious justification for it is false.**
"Nothing there names a subject" is not true of the preference sweep: a crafting-system deletion holds the removed system id and the removed recipe ids, and `lastManagedCraftingSystem`, `lastAlchemySystem` and the `recipe:` / `salvage:` keys of the progressive-order map are all targetable from them.
The exemption is that the cost of leaving a stale preference is bounded and self-healing where the cost of leaving a stale actor flag is not.
A preference names something that no longer exists; the next read corrects it, and the startup `stale preferences` pass reconciles it on the next known-complete boot.
Against that, a targeted preference prune would add a fresh write — to a `user`-scoped replicated document, no less — on a path whose defining condition is that this client cannot describe the world it is writing to.
A pass claiming this exemption MUST say which of the two reasons it is claiming, so that a future pass cannot inherit it by resembling this one.

**Every id set a corpus-derived pass is given MUST be derived from the corpus, never defaulted away.**
A pass handed an empty set for one entity class prunes every key scoped to that class on every run, which is this requirement's own failure mode reached with no conversion involved at all.
A pass that rewrites ONE store keyed by several entity classes is declared on the UNION of those classes and MUST NOT be decomposed, because it replaces the whole store and an incomplete basis for any one class would wipe the keys of the others.

**What makes a basis known-complete.**
Each entity class's corpus arrives as a single whole-array read, which either yields the corpus or fails: there is no partial state a reader could hold and mistake for the whole.
A basis is therefore known-complete when every id set the pass will prune against was derived from a completed corpus read of the classes the pass declares, and it is NOT known-complete for a class whose id set was defaulted, omitted or supplied by a caller that did not read that class.
The requirement is stated over the DERIVATION rather than over any storage fact, because the storage fact it once turned on is gone and a requirement that names one would be vacuous.

**A pass whose declared entity kind is not established MUST be omitted, and establishment MUST be positive.**
A basis stated as a negation fails open: "this kind is not incomplete" is true of an absent entry, a renamed key and a threading typo alike.
The builder therefore requires each declared kind to be positively true, and a pass that declares no kind at all is omitted rather than run.

**Migration currency MUST NOT be an input, and neither MUST the identity of the client running the pass.**
A whole-array corpus cannot be partial whatever the migration version says, so gating a pass on it buys no hazard reduction — and it costs a permanent silent omission, because `migrationVersion` is world-scoped and the migration pass is primary-GM-only.
Gating on it would omit every destructive pass on EVERY client for the whole window between a GM upgrade and its migration pass, and permanently on any world whose GM has not booted since.
"This client did not run the migration pass" MUST NOT be an input for the same reason, stated separately because it is the shape the mistake usually takes.
It is true on every non-primary client on every boot, including a fully converted and fully migrated healthy world, so it would omit the destructive passes on every player client permanently.
The primary GM cannot cover for that, because some pruned state is `user`-scoped and only that user's own client can prune it.
A non-primary client on a fully converted, fully migrated world therefore DOES run the destructive passes.

**The gate is applied by OMITTING the pass from the pass list, never by throwing from inside it.**
A guard that throws from inside a pass arrives after the destructive work has already landed, and both doors then swallow it: the startup maintenance runner catches every throw into a failure label, and the mutation-time system-scoped cleanup catches each block's throw into a console line so that a teardown is never left half-done.
The pass list MUST therefore be constructed by a pure, exported builder that the composition site calls, so the omission is directly assertable.
A pass that declares no basis MUST be omitted, so that a destructive pass cannot ship ungated by omitting its declaration.
**Both doors MUST share that one builder.**
Two independently written gates on the same collaborators drift, and the half that drifts is the half nobody is looking at; the mutation-time composition site therefore supplies its own pass-to-entity-kind declarations to the same builder rather than restating the partition.

**THERE ARE TWO ENFORCEMENT SHAPES, and the second is not a footnote on the first.**
The rule above — omit the pass — is the shape available when the pass exists only to prune, so that not running it is a complete and honest outcome; that is true of every startup and mutation-time cleanup pass, and it stays the DEFAULT shape because an omitted pass is directly assertable from a pure builder.
It is unavailable when the prune is one step inside a pass that MUST still run for another reason.
`CraftingSystemManager._normalizeSystem` is the case that established the second shape: it is a whitelist rebuild that produces the persisted crafting-system record, so omitting it does not decline to prune — it declines to emit the record at all, and the caller writes nothing or writes a shape the corpus cannot carry.
The same is true of `upsertTool`, whose job is to save a Tool.

**In that shape the UNKNOWN basis MUST be carried to the prune site as a SENTINEL, and ONLY the prune is skipped.**
The pass runs, every non-destructive derivation it performs still happens, and the reference lists it would have filtered pass through unchanged.
Three rules make that safe, and all three are consequences of the first shape rather than new licence:

- **The sentinel MUST be distinguishable from an EMPTY basis by its TYPE, never by its size.**
  An empty basis is a real, prunable answer — the GM deleted every entry — and it is also precisely what an omitted argument produces, so a site testing `size === 0` cannot tell "prune everything" from "prune nothing" and would silently pick one of them.
  The reference implementation passes `null` and every prune site tests `instanceof Set`, so a caller that supplies nothing gets the safe direction.
- **Every prune site that can receive the sentinel MUST test for it**, including sites reached only through an argument default.
  An argument default of an EMPTY set is this requirement's own failure mode reached by an omitted argument, so those defaults become the sentinel too.
- **The basis MUST be threaded as an argument rather than read from a collaborator inside the pass**, so the pass stays a function of its arguments and a caller that cannot vouch for the ids can say so.
  A pass that digs the basis out of ambient state cannot be handed an UNKNOWN one, and cannot be tested for what it does with one.

**The sentinel shape does NOT relax what makes a basis known-complete**, and it is not a licence to skip pruning where the first shape applies.
It is the same gate with a different lever, chosen because the pass cannot be omitted, and it reports nothing because the pass itself still ran; what the first shape reports as an omission, this shape leaves visible as unpruned references that the next known-complete normalize resolves.

**An omission MUST be reported.**
Neither door's caller reads what its runner returns — the startup runner returns only FAILED labels and its caller discards them, and the mutation-time callers discard the outcome entirely — so a gate that omitted every pass is otherwise indistinguishable from a run that found nothing to prune.
The report names the omitted passes and the entity kinds that decided them.
It MUST NOT fail the operation it reports on: an omitted pass is what this gate exists to survive, so it must not stop a boot and must not fail a GM's delete.

**One destructive door remains OUTSIDE this requirement, and it is not safe.**
The one-shot version-keyed flag auto-stamps are corpus-derived and set their done-marker unconditionally, EXCEPT where the pass consumes a migration's output — the component and tool flag stamps withhold their advance until `migrationVersion` reaches `1.30.0`, because the deferred branch of a migration pass returns normally and an unconditional advance would gate the repair off forever, so an id set that was defaulted rather than derived — or one built from a corpus read that failed — burns the one shot and leaves the world permanently under-stamped, repairable only through the manual item-data repair action.
It is recorded here so that this gate is not read as making it safe.
The mutation-time door recorded here previously — the flag cleanup reachable from recipe deletion, bulk recipe deletion, the public orphaned-flag entry point, compendium re-import, and system-scoped state cleanup — is now inside the requirement, per the prune-kind scoping above.

**Distinguished from _membership basis_.**
The UI surface specs use _basis_ only as a qualified noun — **membership basis** (`ui-system-studio/spec.md` _Books & Scrolls Surface_), **routing basis** (`ui-entity-editors/spec.md` _Step Editor_), **disabled-action basis** (`ui-crafting-app/spec.md` _Player Salvage Surface_) — and in each of those it names the RULE by which something is resolved.
_Valid Id Basis_ names the DATA a decision rests on, which is a different sense of the same noun, so the qualifier is mandatory here too and the bare noun is never used for this concept.

## Runtime Read Indexes and Revision Tokens

Runtime read indexes and revision tokens are **derived, in-memory, per-client state**.
They change no persisted shape, are never serialized, never cross the wire, and are rebuildable in full from the authoritative persisted definitions.
A client that discarded every one of them would answer every question identically, only slower.

### Runtime Read Indexes

The runtime managers MAY retain `Map`-backed read indexes over a crafting system's definition arrays — components, first-class tools, essence definitions and recipe-item definitions — so that identity resolution, name-fallback matching and reverse book-membership lookups are constant-time rather than a linear scan per owned item.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Requirement | Rule |
| --- | --- |
| **System-scoped** | An index is derived from ONE system's candidate array and MUST NOT be keyed globally. Component, tool and recipe-item ids are unique only within a system — a copy-imported system deliberately preserves its origin's ids — so a globally-keyed index would resolve an item to a definition in a system it does not belong to. |
| **Precedence-preserving** | An indexed lookup MUST return exactly the definition the equivalent `Array.find()` returned. Id, exact-name and folded-name facets are therefore first-insert-wins in array order, source-reference lookups take the EARLIEST matching candidate in array order (not the first matching reference), and membership buckets keep array order. |
| **Case semantics are held apart** | The exact-name and case-folded name facets are separate. The read/craft sites match case-INSENSITIVELY and the salvage/destroy site matches case-SENSITIVELY, deliberately; one folded facet cannot serve both, and collapsing them would let bulk destroy delete items belonging to a differently-cased component. |
| **Telemetry-preserving** | A name-only match MUST still emit the deprecation telemetry defined for the name fallback — once per `(system, definition, item name)`, for the matched definition only. An index that resolves faster but stops emitting it removes the signal that tells a GM their items are unstamped. |
| **Explicitly invalidated** | An index derived from array `A` is valid while `A` is the same object, has the same length, and carries the same index revision. Any in-place mutation of `A` — replacing or reordering an element, or rewriting an INDEXED FIELD of an element (`id`, `name`, `registeredItemUuid`, `originItemUuid`, `aliasItemUuids`, `recipeIds`) — MUST advance that array's index revision. Rebuilding the array is itself sufficient. |
| **Reuse is licensed by record equality alone** | A reload MAY keep a retained record — and with it every definition array that record owns — in place of the freshly parsed one, so that a client whose corpus did not change keeps its indexes. It MAY do so ONLY for a record its corpus delta reports STRUCTURALLY EQUAL in full. A record reported changed MUST take the freshly parsed arrays, and no weaker licence (an unchanged id set, an unchanged length, an unchanged count of systems) MAY stand in for record equality: those admit a same-object, same-length array whose elements were replaced, which is precisely what the index revision clause exists to catch and what array identity and length cannot see. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

An index is a cache, so a stale index is a correctness defect that presents as a data defect.
Tests MUST cover invalidation directly: a definition added, renamed, deleted and reordered through the manager's own API must each be visible to the very next resolution, including the constant-length element replacement that neither array identity nor length can detect.

### Revision Tokens

A **revision token** is an opaque non-negative integer, monotonically increasing within one scope of one manager, starting at `0`.
Its value carries no meaning; the only supported operation is `===` against a token the same consumer read earlier from the same scope.
It is per-client and per-process: it is never persisted, never replicated, and carries no meaning on another client.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Requirement | Rule |
| --- | --- |
| **Managers mint, consumers read** | Only the recipe and crafting-system managers advance a token. A consumer holds a token and compares it; it never advances one. |
| **Three granularities, all published** | Every mutation advances the ENTITY scope (`recipes`, `systems`), the affected crafting system's scope, and the `facts:<invalidation domain>:<systemId>` scope of every fact class it moved. A consumer that can attribute its cache to one system watches the narrow scope and is untouched by an edit elsewhere; a consumer that cannot watches the entity scope; a consumer that depends on SOME of a system's fact classes and not others watches the fact scope. The noun is **entity scope**, never "domain scope": _domain_ names an invalidation domain below, and one constant carrying both senses is an ambiguity a consumer resolves silently and wrongly. |
| **A move advances both systems** | A recipe moved between crafting systems advances the scopes of the system it left AND the system it joined, because a consumer watching the former must also stop trusting its cache. |
| **Comparable without serializing the corpus** | Change detection MUST NOT serialize the whole collection. A reload that finds no change MUST advance no token, and MUST answer that question by short-circuiting record-wise comparison rather than by hashing or stringifying the corpus. |
| **Remote edits arrive as local reloads** | A remote edit reaches a client as a replicated setting change; the client's `reload()` detects it and advances the LOCAL token, which is what a local consumer needs. |
| **A reload advances only what moved** | A reload MUST advance only the scopes of the records its corpus delta reports changed, pairing records by ID rather than by position — index pairing reports every record after an insertion as changed, which is the over-broad invalidation this contract exists to remove, on the one path that runs on every connected client. A change the delta cannot attribute to individual records — a reordering, which is a change because order is significant — MUST advance every system rather than none. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Invalidation Domains

An **invalidation domain** is a CLASS OF FACT a crafting-data change can belong to.
It exists for exactly one purpose: to decide which derived read models a change obliges a client to rebuild.

It is not the DDD bounded context `DOMAIN.md` calls the domain, and it is not the entity scope of a revision token.
It is also deliberately not called `presentation`: that noun already names a LAYER across this repository, and the fact class covering names, images and categories is `labelling`.

There are seven, and the set is closed.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Domain | Facts it covers |
| --- | --- |
| `labelling` | Names, images, categories, tags and sort keys |
| `narrative` | All authored prose CARRIED ON THE CRAFTING-DATA CHANNEL — recipe, step, system, component, tool and recipe-item descriptions. The qualifier is load-bearing and the unqualified reading is a trap. Gathering realm and task prose are outside it: a realm description is classified under domains the gathering store DOES consume, task prose travels on the gathering-environments channel instead, and that store consumes no `narrative` — so filing either here would leave it unable to reach the only surface that renders it. Teaser prose is outside it too: the whole teaser object is gate configuration and is classified `access-and-knowledge`, prose included, so that one fact has one answer |
| `materials-and-yield` | Ingredient sets and groups, set essences, results, steps |
| `resolution-config` | Tools, currency alternatives, checks, resolution modes, tool breakage, modifiers and requirements |
| `component-definitions` | Component, tool and essence definitions |
| `access-and-knowledge` | Teasers in whole (their prose included), recipe-item definitions, and the authored configuration gating learning and discovery — visibility mode, recipe visibility, character prerequisites, per-recipe grants and locks. A viewer's own learned and discovered state is NOT here: it lives in actor flags rather than in a definition record, and the field classification covers top-level keys of a persisted record only |
| `held-inventory` | Actor-held items |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Requirement | Rule |
| --- | --- |
| **One authored mapping** | Which read-model stores CONSUME each domain is authored once, and the store-to-domain transpose is derived from it. Authoring both admits a drift no gate can see, and a test comparing two derivations of one table asserts nothing. |
| **A consumer set is an UPPER BOUND** | Naming a store as a domain's consumer says that store MAY need rebuilding when that class of fact moves. It is NOT a claim that every field of every projection that store publishes reads that fact. Store-granular routing cannot express anything finer, and stating it as a dependency would contradict _Summary Projections_ below, which is normative that cheap availability consults no tool, check, knowledge or currency. |
| **Attribution accompanies every mutation** | Every site that mutates stored definitions MUST name the domains it moved. Saying nothing is legal and means EVERY domain, so a site that forgets is over-broad rather than stale — and because that failure is silent, the sites MUST be counted by a test rather than trusted. |
| **Replicated changes are attributed from the delta** | A client that did not write derives its domains from the corpus delta's changed FIELD names through a field-to-domain classification. The classification is complete in both directions: every field a persisted record can carry is classified, and no classified field is one no projection produces. |
| **The batch attribution is per record** | A change naming several records MUST attribute domains per record. A flat union applies every listed domain to every listed record, which is the over-broad invalidation this contract exists to remove, at batch scale. |
| **Unattributable means EVERYTHING** | A change no domain can be attributed to — a corpus reordering, an unrecognised payload, a field the classification does not name — MUST invalidate every consumer. Over-broad invalidation is a performance defect; a stale read model is a correctness one. |
| **Coalesced per batch** | A batch or import MUST produce ONE invalidation boundary carrying every record's attribution, not one per record and not one per storage leg. |
| **A consumer set is CLOSED OVER DERIVED GATES** | A store that consumes a derived gate consumes every domain feeding that gate's INPUTS, not merely the domains of the gate's output. A consumer column derived from direct fact reads cannot see a gate, because the store reads the gate's boolean and never reads the facts behind it — and the resulting under-consumption produces a well-formed, correctly attributed change that no fail-safe can catch. Every store's set MUST therefore be closed over the system-validity gate, the recipe-access evaluation, the cheap-availability projection and the browse-status derivation. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Closing the five stores over those four gates moves exactly one of them.
`crafting`, `inventory` and `alchemy` consume all seven domains already, so no closure can widen them.
`journal` already consumes every domain feeding all four gates — the recipe-access evaluation it reads for redaction is `access-and-knowledge` plus `held-inventory` for the owned-copy branch, both of which it consumes.
`gathering` gains `resolution-config` and `materials-and-yield` from the system-validity gate, taking it from three domains to five.

`journal`'s exclusion from `narrative` survives the closure: its recipe-access evaluation consumes access facts, while its permitted stage-purpose prose comes from the run's captured `presentationSnapshot`, not the live authored description.
The snapshot changes through run persistence, whose refresh path is independent of authored narrative invalidation.

The single routing decision this taxonomy exists to make observable is that the run journal does NOT consume `narrative`: later authored description changes do not change captured purpose.
A description-only edit therefore MUST NOT rebuild it, and that assertion MUST be made from a WARMED counter — a "did not rebuild" assertion against a cold fixture compares zero with zero and observes nothing.

## Summary Projections

A **summary** is the cheap, serializable row shape a browse surface pages, filters, sorts and counts BEFORE hydrating any expensive detail.
Like the read indexes above it is derived, in-memory, per-client state: it changes no persisted shape, is never serialized to a setting or a flag, and is rebuildable in full from the authoritative definitions plus one inventory snapshot.

There is exactly ONE summary shape per entity, and every browse surface — the player crafting listing and the GM manager browsers alike — MUST consume it rather than define its own.
The two audiences MAY differ in which FIELDS they carry, and MUST NOT differ in how a shared field is DERIVED.
A surface that needs a field this contract does not define amends the contract; it does not define a second shape.

The projection is a per-entity function over VALUES, and it performs no cohort selection of its own.
Choosing WHICH entities to project — and, for a player audience, projecting only recipes the visibility evaluation made visible — belongs to the calling surface, which also supplies each recipe's own access result.
A summary built with no access result is unredacted and reads as available, which is correct for a visible recipe and a disclosure for one that is not; see `recipe-visibility/spec.md` § Summary Projection Disclosure.

### RecipeSummary

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Field | Audience | Source |
| --- | --- | --- |
| `id` | shared | `Recipe.id` |
| `name` | shared | `Recipe.name` |
| `img` | shared | `Recipe.img`, resolved through the shared recipe-image default (Foundry's generic item bag is the "no image" sentinel). NEVER the containing book's artwork — see `## Recipe` requirement 16. `ComponentSummary.img` is deliberately NOT defaulted this way: the sentinel is a recipe-icon rule, and a component has no equivalent |
| `systemId` | shared | `Recipe.craftingSystemId` — the RECIPE's own field, never the id of whatever system object the projection was handed |
| `systemName` | shared | The owning `CraftingSystem.name`, off the system the caller supplies. The caller resolves that system through the per-system runtime read index; the projection never looks one up |
| `category` | shared | `Recipe.category`, normalized to the reserved `general` bucket when absent |
| `categoryLabel` | shared | The display form of `category`, through the ONE shared recipe-category label helper: a GM-authored category is surfaced verbatim and only the reserved `general` bucket is localized. This is the single exception to "a summary carries tokens, the surface localizes", and it is admitted because it breaks neither thing that rule protects. The localization seam is OPTIONAL — omitted, the helper answers its own default — so no caller is forced to acquire i18n. And no sort keys on it: every non-`general` label IS its token, and the one surface that orders category labels pins `general` outside the comparator, so the ordering is language-independent. It is served here rather than re-derived per surface because `category` and `categoryLabel` are one field with two facets, and deriving the second facet in each consumer is exactly the divergence this contract exists to prevent |
| `categoryParent` | shared | The stored name of `category`'s parent in the system's recipe category tree, or `''` for a top-level or unlisted category |
| `categoryRank` | shared | `category`'s depth-first position in the system's recipe category tree, an unlisted category alphabetically among the unplaced top-level ones and `general` last |
| `tags` | shared | `Recipe.tags`, trimmed and deduped in authored order |
| `description` | shared | `Recipe.description`, trimmed, for a recipe card's effect line. A teaser whose `hiddenFields` name `description` reads `''`, the same fields the detail hides |
| `durationMinutes` | shared | The recipe's time to make in minutes, from the same recipe-level duration the detail model's `duration` reads, converted as the time gate converts it. `0` is instant, including a system with time requirements switched off. `null` where no recipe-level duration is safe (an iterative recipe, or an explicit sequence other than a simple-mode one of two or more steps), and always `null` on a redacted summary, whose detail never states its time |
| `browseStatus` | shared | The single browse-status precedence rule below |
| `availability` | shared | The single cheap-availability rule below, or `null` |
| `redaction` | shared | `{ redacted, hiddenFields }` derived from the visibility access result |
| `requirementGap` | shared | What the row is still missing, `{ kind: none\|component\|components\|essence\|mixed\|tool\|tools, count, componentId, name, quantity, toolId, almost, together? }`, or `null` on a redacted summary, never derived for one, including a partial teaser that hides only the description. It holds tokens and data, never localized text: the surface words each `kind`. It is read from the one materials answer the browse status reads, so the two cannot disagree. `almost` is true only for a `missingMaterials` row whose closest set lacks exactly one component group, in any quantity, with no unmet prerequisite; an essence, a Tool or a tag-only gap never counts; `together` is present only on a Tool gap naming no Tool, when one of the alternatives needs several Tools at once |
| `learnedAtWorld` | shared | The acting character's learned entry's world time in seconds, alike for a player, a GM and a character who still carries the book. A recipe with no learned entry, an entry without world time and a redacted summary read `null` |
| `audience` | shared | The contract the row was built under, `gm` or `player` |
| `inProgress` | shared | Whether the acting character's first active run of the recipe holds an iterative workpiece, as the caller read it from that character's runs once per pass and only for an iterative recipe. A redacted teaser and a surface with no character read `false` |
| `locked` | GM only | `Recipe.locked`. Authoring state; it says nothing a player can act on and MUST NOT cross to a player client |
| `enabled` | GM only | `Recipe.enabled`, absent reading as ON per the model default. Authoring state for the same reason `locked` is, and it would be a constant `true` on a player summary in any case, since the visibility service never surfaces a disabled recipe to one |
| `favourite` | player only | Whether the character being viewed has favourited the recipe (_Recipe Lists Flag_). It is per-VIEWER, and the GM manager has no viewer to read it for, so a `false` there would assert something untrue rather than something absent |
| `usesComponentIds` | listing, unredacted only | The ids of the components the recipe spends, across every step, ingredient set, alternative and All-of row, each once and only those the recipe's own system defines. A tag or essence requirement adds the components that meet it, as the Player component index states, a currency requirement names none, and a Tool is not a component the recipe spends. The listing adds it after projection, so a redacted summary has no such key at all, not an empty list |
| `componentUses` | listing, unredacted only | How the recipe asks for each component in `usesComponentIds`, by id: `{ quantity, alternativeTo, routeId }`. The first row naming the component, in walk order, decides it, a tag row included. `quantity` is that row's amount, and `null` for a component met by an essence, which has no amount of its own. `alternativeTo` is `null` when the row is in its group's first option, and otherwise the components that first option names. `routeId` is the first result of the group a set leads to, where the system routes by ingredients (`routedByIngredients`), the recipe has more than one set and the viewer may see that result, and `null` otherwise. On a first choice, `with` is the rest of its option and `or` each other option, as `{ id, quantity }[]`, and an option with a row that names no listed component or no fixed amount is `null`. Every id it names is one the summary's `usesComponentIds` or `makesComponentIds` already names. Absent on a redacted summary, as `usesComponentIds` is |
| `componentMakes` | listing, unredacted only | How the recipe gives each component in `makesComponentIds`, by id: `{ quantity, always }`. `quantity` is the first visible result's fixed amount, and `null` where a `quantityFormula` rolls it, whatever fallback `quantity` it keeps. `always` is true only where a result giving it comes from every craft: a mode that picks no outcome (`simple` or `routedByIngredients`) with no active crafting check, a roll formula or a count alike; a result group the engine awards every time, which is the first group that is not the failure group in `simple` and, routed by ingredients, the one set's route, its mapping or else the first group, and none where sets route apart; a result that is not a choice; and an amount no formula rolls. A hidden result is never read, so it neither adds an entry nor changes one. Absent on a redacted summary |
| `makesComponentIds` | listing, unredacted only | The ids of the components the recipe can award, across every step, result group, check outcome, choice alternative and All-of row, each once. A result hidden from the viewer until the character makes it is left out, read through the same veil as the detail model. Absent on a redacted summary, as `usesComponentIds` is |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Player component index

The player crafting listing carries `components`, one entry per component that at least one recipe shown in full uses or makes, by name.
An entry is `{ id, name, img, held, category, categoryLabel, categoryParent, categoryRank }`.
A component reached only through redacted recipes, or only as a result hidden from the viewer, has no entry, and the index carries nothing a summary's `usesComponentIds` and `makesComponentIds` do not already name.
A component is one entry however many systems define it, because systems share it through the world record; the entry's name, picture and category come from the first system that reads it, ordered by system id, so the order of the recipes never changes an entry.
`held` is the quantity the crafting character and the chosen component sources hold, read from the pass snapshot's tally of that same system and so counted once, never once per system.
It is `0` with no character.
`category` is the component's resolved category, with a system's override applied, and `categoryParent` is the parent of that category in the system's component category tree.
A category nests under a parent only where every system that files an indexed component under it agrees, and is top level otherwise, as the recipe category filter does.
`categoryRank` is the category's depth-first position in that system's tree.
Recipe counts are not carried: the By component screen counts recipes under its own filters, so an unfiltered count would be wrong as soon as one is set.
A tag requirement is met by each component carrying its tags, any or all of them as the requirement asks, and an essence requirement by each component carrying that essence while the system uses essences.
A recipe with such a requirement lists in `usesComponentIds` only those of these components that the crafting character or the chosen component sources hold, or that a recipe shown in full names outright.
No other component carrying the tag or essence is listed, so the index never tells a player of a component they have not met.

The GM browsers' SORT keys are NOT served by this contract yet, and the gap is recorded rather than left to be discovered.
The recipe browser sorts on activation-blocked state, check DC, ingredient count and result count; the component browser sorts on salvage result-group count.
Sorting runs over the whole filtered cohort before pagination, so those values cannot be deferred to a page-row tier — a browser built on summaries alone would render name order under a "DC" label, silently.
They are omitted rather than guessed because two of them are owned elsewhere (the cached alchemy signature report, and the check-resolution path) and none can be validated without its consuming surface.
Adding a caller-supplied field for each is the intended amendment and belongs in the change that can prove the shape.

### ComponentSummary

A component carries no teaser gate, no knowledge gate and no per-viewer state, so its summary has NO audience split.
That is a finding rather than an omission: a later surface needing an audience-specific component field amends this contract explicitly rather than assuming an axis that does not exist today.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Field | Source |
| --- | --- |
| `id` | `Component.id` |
| `name` | `Component.name` |
| `img` | `Component.img` |
| `systemId` | Supplied by the caller, NOT read off the component. Component ids are unique only within a system, so a summary that could not name its system would be ambiguous the moment two systems were browsed together |
| `category` | `Component.category`, normalized to the reserved `general` bucket when absent |
| `tags` | `Component.tags`, trimmed and deduped in authored order |
| `essences` | `Component.essences`, projected to an id-ordered list of `{ id, quantity, name }` with the display name resolved through the per-system essence-definition index. Non-positive quantities are dropped |
| `salvageEnabled` | `Component.salvage.enabled` |
| `held` | `{ quantity, stacks }` for this component from the inventory snapshot's per-system tallies, or `null`. As with the cheap-availability rule, `null` is "not asked" and is deliberately distinct from a held quantity of zero |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### The cheap-availability rule

One rule answers "does this actor plausibly have the materials for this recipe?", and both surfaces consume it rather than each deriving one.
It reads the inventory snapshot's per-system component quantities, per-tag quantities and essence totals, and nothing else.
An item's essences are counted by the engine's own rule: its own essences flag when that carries any, else its component's, so a flag-only carrier counts and a flagged item never counts its component's essences as well.
Every requirement the totals can bound is held to them: a component option by its quantity, a tag option by its tag total, a set's essence cost and an ingredient group's essence option by the essence total against the amount, so a group whose only option is an essence its carriers cannot cover is a definitive negative.

This is the same rule the inventory snapshot introduced as the **indexed availability projection**.
"Cheap availability" and "indexed availability projection" name one rule with one implementation; a second name for it is not a second rule, and no surface may hold a second implementation.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Requirement | Rule |
| --- | --- |
| **It is an UPPER BOUND** | A positive answer means nothing in the tallies rules the recipe out; a group of several options, a tag option or an essence option may still draw on stock another group holds, so exact evaluation may refuse. A negative answer is definitive, because a requirement the totals cannot cover cannot be covered by any assignment of them either. |
| **Demand is totalled before it meets stock** | Within one set, the quantity asked of each component by its single-option groups is added up, and the component is short when the total exceeds what is held, so stock shared by two groups is never counted twice. A group of several options, a tag option or an essence option is short only when no option is plausible. |
| **It reports the closest set's shortage** | `shortage` lists what the closest set lacks, as `{ kind: component\|essence\|tag, componentId, essenceId, quantity, description }`. The closest set has the fewest short groups, then the fewest units. When any set has all its Tools the shortage comes from those sets alone; otherwise the row's gap is a Tool gap, read from the Tools each set lacks. |
| **The imprecision is carried, not laundered** | The result carries an explicit optimism marker so a consumer cannot read it as exact by accident, and a surface presents a positive answer as "looks makeable", never as "you can make this". Exactness stays at craft time. |
| **Tools, checks, knowledge and currency are not consulted** | Each can only ever make a recipe LESS craftable, so ignoring them keeps the result an upper bound. A surface needing them asks the paths that own them. |
| **"Not asked" is distinct from "unavailable"** | A surface with no actor in view — the GM browser projects definitions rather than one actor's view of them — receives `null`, and MUST NOT be rendered as a material shortfall. An unresolvable recipe answers `null` for the same reason: an index miss must not present as a recipe with no requirements, which the empty-requirements case would otherwise report as plausible. |
| **Cost is per SNAPSHOT, not per row** | Per-system tallies are resolved once per snapshot, so projecting a page of summaries walks the held inventory once and performs one component-identity resolution per held document, not one per row. |
| **A multi-step recipe is read from its FIRST execution step** | An explicit multi-step recipe carries its requirements on `steps[]` and leaves its top-level ingredient sets empty, so a rule reading only the top level would treat every stepped recipe as having no requirements and answer "plausible" against an empty inventory. That is not the documented optimism — optimism is being wrong about contention, not blind to a whole recipe class. The FIRST step is used, not the actor's active step, because that is what the detail surface's requirement rail shows; a summary pointed at a mid-run step would disagree with the inspector opened from it. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Browse-status precedence

A row's browse status is derived by ONE rule, highest precedence first: teaser, then locked, then knowledge-gated, then recipe-item exhausted, then a check that refuses the acting character before any roll (`checkUnrollable`), then a material or Tool shortfall, otherwise available.
Exhaustion is READ from the knowledge access evaluation that already established it and MUST NOT be recomputed — see `recipe-visibility/spec.md` § One Candidate Collection Per Evaluation.
The material term reads the cheap-availability rule's tristate: only a definitive negative yields a material shortfall, and "not asked" does not.
The cheap rule consults no Tool, so the summary phase asks the Tool owner (`RecipeManager`'s Tool matcher, over the same Active Canvas Tool the detail phase uses) which ingredient sets of the recipe's first execution step have every required Tool available.
The material term is then the cheap rule over those sets alone, because exact craftability needs one set to hold both its Tools and its materials; no such set is a shortfall exactly as a material one is, so a recipe missing a required Tool MUST NOT list as available.
The summary's own `availability` field stays the Tool-free cheap rule.
That Tool answer is resolved once per system and Tool per pass, not once per row, and it stays an upper bound: a Tool held only as one of the set's ingredients still counts.
A redacted teaser is never asked, since its status is `discovery` regardless.

The browse status is a SHARED field, so the rule that derives it is one rule for both audiences.
Its exhaustion INPUT is nevertheless empty for a GM, because a GM bypasses the knowledge gate that produces exhaustion at all; a GM-audience row is therefore never exhausted.
That is a property of the knowledge gate rather than an audience-dependent derivation, and it is the distinction to hold: the rule may not branch on audience, and an input the gate never produces for that audience is not a branch.

### What a summary MUST NOT contain, and MUST NOT call

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Prohibition | Rule |
| --- | --- |
| **No exact craftability** | Building any number of summaries MUST invoke exact craftability evaluation and ingredient selection ZERO times. This is a counter-asserted invariant, not a guideline: it is the property the paging surfaces depend on, and the one most likely to erode silently behind a helpfully-named private method. |
| **No redacted content** | A summary crossing to a player client carries no field the recipe's teaser hides, and no signal DERIVED from one. |
| **No localized text, with ONE enumerated exception** | Summaries carry tokens; the consuming surface localizes. A localized summary would key a row's sort on the active language. The single exception is `RecipeSummary.categoryLabel`, admitted on the terms its field row above records: the localization seam is OPTIONAL, so no caller is forced to acquire i18n, and nothing sorts on it. The exception is enumerated rather than general — a surface needing a second localized field amends this row and states why the same two tests pass, and MUST NOT read `categoryLabel` as a precedent that summaries may localize. |
| **No documents** | Only ids, plain strings, numbers, booleans and arrays of those, so a summary is serializable and cheap to hold by the page. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The prohibition on exact evaluation is also enforced structurally: the projection accepts VALUES — a definition, a system, a snapshot, an access result — and never a manager or a listing builder, so there is no collaborator present to call either function on.
Tests MUST cover the counted invariant over a run of N summaries, and MUST prove the counter non-vacuous rather than reporting a green baseline forever.

## Companion Operation Record

One versioned Companion Operation Record is the durable authority for an accepted companion operation.
It contains the operation id, immutable canonical plan, operation state, revision, decision and effect slots, evidence, final outcome, command audit, audit timestamps and archive visibility.
No separate deduplication flag exists that could disagree with this record.
Unknown versions, unknown structural fields, malformed JSON or slots that do not correspond one-for-one and in plan order fail closed.

An accepted record is the exact revision-zero initial snapshot: accepted and updated timestamps are equal, every decision and effect is pending, all value, evidence, waiver and outcome fields are null, its audit is empty, and both archive fields are null.
Every later state has a positive safe-integer revision, and one successful serialized mutation advances it once.
Duplicate observation, idempotent archive repetition and failed persistence do not advance revision, nor does a duplicate, stale or refused command.
Finite timestamps are injected audit-only wall-clock values and never arbitrate acceptance, freshness, execution election or cross-client ordering; they need not increase across clients.

A pending decision has null value and evidence, while a resolved decision has non-null saved value and evidence; false, zero and the empty string are valid saved JSON values.
A pending effect has null evidence and waiver.
Applied, known-failure and review-required effects require non-null durable evidence, and an applying effect has no waiver.
An applying effect carries either v1 effect evidence or null; one with null evidence is in flight and observation-only, because nothing proves which of its writes happened.
Every non-null effect evidence satisfies § Companion Effect Evidence.
A waiver is present if and only if the effect is waived and records a nonblank user, finite timestamp and nonblank reason.
An unresolved decision dependency permits its effect only to remain pending or be waived.

Nonterminal blocker precedence is review-required, known failure, awaiting a decision, then pending.
`reviewRequired` requires a review-required effect; `failed` requires a known-failure effect and no review-required effect; `awaitingDecision` requires an unresolved decision needed by an unsettled effect and no review-required, known-failure or applying effect; `pending` is the remaining nonterminal state.
Every nonterminal outcome is null.
`completed` requires every effect applied, every decision needed by an applied effect resolved, no waiver and a non-null outcome.
`completedWithOmissions` requires every effect applied or waived, at least one audited waiver, every decision needed by an applied effect resolved and a non-null outcome.

The record carries `audit`, an append-only list of entries `{ commandId, requestId, command, userId, at, revision, effectIds, subwriteId, attested, reason, discarded }`, one for each command it admitted.
Every key is present, and an empty value is `null`.
`command` is `retry`, `attest` or `waive`, `commandId` is an unmodified Foundry id unique within the audit, and `requestId` is at most `COMPANION_REQUEST_ID_MAX` (64) characters.
`revision` is the revision the command wrote, so entries rise in revision order and none exceeds the record's.
`effectIds` names one plan effect, or one or more for a waive; `subwriteId` and `attested` (`applied` or `notApplied`) are set only for an attest, and `discarded` only for a retry.
`reason` is set only for an `attest applied` that stored an inspection receipt.
A `null` audit `reason` means the reason is stored in the waiver, the attestation or a `discarded` item the command names, not that none was given.
`discarded` lists `{ effectId, subwriteId, reason, attestation }` for each known failure a retry cleared, with `subwriteId` null for an effect-level failure.
`reason` there is the cleared failure's code, or `null` when it has none; a GM's own words are in `attestation.reason`.
`attestation` is non-null only for an `attestedNotApplied` failure.
The audit holds at most `COMPANION_COMMAND_AUDIT_MAX` (32) `retry` and `attest` entries, and its waive entries name every waived effect, each exactly once, and no other.
A record without `audit` is invalid: every build that submits companion operations writes `audit`.
The command transitions are rules of the record (§ Companion Effect Evidence); companion-api § Companion Operation Commands sends them.

Only terminal records may be archived.
Archive metadata is either two nulls or a finite `hiddenAt` paired with a nonblank `hiddenBy`.
The first successful archive writes that pair and advances revision; later archive requests return the stored record unchanged.
There is no erase or unarchive transition, and archival cannot rewrite identity, plan, decisions, effect evidence or outcome.

The record is stored on one embedded `JournalEntryPage` whose id is the operation id, beneath the resolved GM-owned authority ledger.
Acceptance first reads that exact parent and page authoritatively; a valid existing record answers duplicate or conflict without issuing a normal-retry create.
Only a proven absent page in a present readable ledger permits `createEmbeddedDocuments('JournalEntryPage', ..., { keepId: true })`, preserving embedded-id uniqueness as the race boundary.
A missing parent, unreadable response, malformed flag, rejected write without conclusive readback, empty or cancelled write result, wrong returned id or unverified acknowledgement fails closed.
After an ambiguous create, archive or effect-transition write, only authoritative readback proving the stored state may report success.

Every input and output boundary returns a detached snapshot, including the accepted plan captured before the first awaited write.
Changing caller input while persistence is pending or changing a returned record cannot alter stored state or later plan comparison.
The adapter claims neither a V13 compare-and-swap nor a transaction across documents; public methods are companion-api § Companion Operation Members.

### Companion Effect Evidence

An effect's evidence, when non-null, is exactly `{ evidenceVersion: 1, replayClass, failure, subwrites }`, and each subwrite is exactly `{ subwriteId, target, phase, intent, receipt, failure, replays }`.
Every key is always present: an empty value is `null`, never an absent key.
A subwrite id is a nonblank string unique within its effect, its `target` is always a JSON object, and a non-null `intent`, `receipt` or `failure` is a JSON object.
Unknown versions, missing or extra keys and any pairing below that does not hold fail closed as an invalid record.
No object key at any depth under a subwrite's `target`, `intent`, `receipt` or `failure`, or under the effect-level `failure`, may be empty or contain a `.`, and none of those values may nest more than `COMPANION_PAYLOAD_DEPTH_MAX` (16) levels of arrays and objects: Foundry drops an empty key, expands a dotted key and cannot expand a deeper update on every document write, so such a record could never read back equal to the one sent, and it fails closed as an invalid record.
No key under evidence or the audit, at any depth through objects and arrays, may start with `-=` or `==`, which Foundry reads as an operator, so a copied failure can never carry one.
Audit entries hold normalized JSON and unique `commandId`s.
A document path therefore travels as a value, never as a key: an `actorProperty` currency credit's intent is `{ unitId, amount, baseValue, creditedBase, strategy, postValues, macroUuid }`, where `postValues` is the list `[{ path, value }]` of the balances its one update intends, and every other credit's intent carries `postValues: null`.
A credit intent's `macroUuid` is the trimmed `increment` macro uuid under the `macro` strategy, and `null` otherwise; a `macro` credit's intent holds no balance-derived value.

`replayClass` names how a subwrite's effect can be proven, from a closed set:

- `structuredMarker`: the write carries the effect marker, so the target document itself proves it;
- `structuredObserved`: the write cannot carry the marker, and only what was observed during the write proves it: a measured delta or, for a pooled consume, the write's own answers;
- `idempotentKey`: the target's own key (a learned-recipe entry, or for a `consumerEffect` the handler's marker-keyed probe) proves it, and Fabricate writes no marker;
- `opaqueMacro`: nothing proves it, so an interrupted run needs review, except a `currencyCredit` subwrite whose macro threw, or a `consumerEffect` subwrite registered `onceOnThrow` whose handler threw, which is replayed once (companion-api § Companion Macro Replay).

A `consumerEffect` under `opaqueMacro` keeps its handler probe, so recovery can still settle it `applied`; the class decides only replay.
A `consumerEffect` has one subwrite `apply`, target and intent `{ module, handler, version }`, and stores its receipt as `{ handlerReceipt }`.
Its uncertain reasons are `handlerThrew`, `handlerIndeterminate`, `receiptInvalid` and, for a throw after the claim was lost, `recoveryUnproven`.

Two `failure` fields mean different things.
The effect-level `failure` is set only by an `effectFailure` change, which refuses a pending effect as a whole before any subwrite exists: it forces `replayClass: null` and `subwrites: []`, and it is the only evidence with no subwrites.
A subwrite's `failure` carries the detail of that subwrite's `knownFailure` or `uncertain` phase.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Subwrite phase | `intent` | `receipt` | `failure` |
| --- | --- | --- | --- |
| `pending` | null | null | null |
| `applying` | set | null | null |
| `applied` | set; null only for a `recipeKnowledgeGrant` receipt `{ result: 'alreadyKnown' }` | set | null |
| `knownFailure` | optional | null | set |
| `uncertain` | set | null | set |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The effect phase is derived from its evidence and a stored phase that disagrees is invalid; a waived effect's evidence is checked for shape only.
Highest precedence first: an effect-level failure gives `knownFailure`; any `uncertain` subwrite gives `reviewRequired`; any `pending` or `applying` subwrite gives `applying`; any `knownFailure` subwrite gives `knownFailure`; otherwise every subwrite is applied and the effect is `applied`.
A subwrite failing while siblings are still pending therefore leaves the record `pending`, and an uncertain subwrite rolls up to a review-required effect and record.
At most one subwrite in the whole record is `applying`, not counting the single `apply` subwrite of a waived `consumerEffect`.
A mutation is in flight when a subwrite is `applying` or an `applying` effect has null evidence; otherwise pending subwrites may be resumed, and an uncertain subwrite only by `replay`.
A recovery pass settles an applying subwrite `uncertain` with `{ reason: 'recoveryUnproven', detail: null }`, whatever the kind, except a `consumerEffect` whose handler is not registered in that browser, which stays `applying`.
`listCompanionOperationPages` reads one ledger document's pages, writes nothing and is advisory.

A subwrite's `replays` is `[]` unless it has been replayed, and otherwise lists `{ failure, at }` for the replayed attempt: the `failure` it was uncertain with and the transition's `updatedAt`.
Validation receives each effect's plan kind.
A non-empty `replays` requires kind `currencyCredit` or `consumerEffect`, replay class `opaqueMacro`, phase `applying`, `applied` or `uncertain`, a non-null intent, at most one entry, and that entry's failure reason `macroThrew` (`currencyCredit`) or `handlerThrew` (`consumerEffect`); any other fails closed as an invalid record.
A stored subwrite without `replays` therefore reads as invalid, so its record is kept as stored and never run.

One effect change is one transition, applied to one subwrite named by effect and subwrite id, and it advances the revision by one and sets `updatedAt`:

- `applying { intent }` from a pending subwrite, only while nothing is in flight;
- `applied { receipt }` from an applying subwrite, or directly from a pending subwrite of a `recipeKnowledgeGrant` effect whose receipt is `{ result: 'alreadyKnown' }`, with intent left null;
- `knownFailure { failure }` from a pending or applying subwrite;
- `uncertain { failure }` from an applying subwrite;
- `effectFailure { failure }` from a pending effect, naming no subwrite;
- `replay { intent }` from an uncertain subwrite, as below.

`replay` is the one effect change a `reviewRequired` effect accepts.
The effect is a `currencyCredit` or a `consumerEffect` under `opaqueMacro` with no `knownFailure` subwrite, the subwrite is its only uncertain one, with failure reason `macroThrew` (`currencyCredit`) or `handlerThrew` (`consumerEffect`) and empty `replays`, nothing is in flight, and the intent equals the stored one as canonical JSON.
The subwrite becomes `applying` with `failure: null`, and `{ failure, at }` is appended to its `replays`.
A replayed `applying` subwrite may settle `applied` or `uncertain`, and `knownFailure` is refused, because the replayed macro may already have paid.

The first change a pending effect takes carries a `skeleton` of its `replayClass` and every subwrite's id and target, which it fills in as pending subwrites; an effect that already has evidence refuses one.
A settled subwrite (`applied`, `knownFailure` or `uncertain`) never changes here except an uncertain one by `replay`, and by a GM command: `retry`, `attest` and `waive` as below.
A change on a terminal record, on an effect whose phase is neither pending nor applying, a change other than `replay` on a review-required effect, `knownFailure` on a replayed subwrite, or a change on an effect with an unresolved decision is refused as `INVALID_COMPANION_EFFECT_TRANSITION`, and an expected revision that is not the stored one as `COMPANION_OPERATION_STALE_REVISION`.
A record whose every effect is `applied` completes with the outcome `{ schemaVersion: 1, effects: [{ effectId, kind, subwrites: [{ subwriteId, receipt }] }] }`, derived from the evidence rather than supplied, and one whose every effect is applied or waived, at least one waived, completes `completedWithOmissions`.
A completed-with-omissions outcome lists every effect.
A waived effect's entry also carries `waiver` and `uncertain: [{ subwriteId, failure }]`, and its `subwrites` lists only the applied ones.
A waived entry's `uncertain` list names an `applying` subwrite with `failure: null`.

A GM command is one transition that advances the revision once, sets `updatedAt` and appends one audit entry; it never changes the plan or an applied subwrite:

- `retry` from a known-failure effect returns it to pending with null evidence when none of its subwrites is applied, and otherwise returns its known-failure subwrites to pending with intent and failure null;
- `attest applied` from an uncertain subwrite of a review-required effect settles it `applied`, with an inspection receipt or `{ attestation: { userId, at, reason }, prior }`;
- `attest notApplied` from the same settles it `knownFailure` `{ reason: 'attestedNotApplied', detail: { attestation, prior } }`;
- `waive` from an effect that is not applied, waived or in flight, except as companion-api § Companion Operation Commands states for an unregistered `consumerEffect`, sets the phase `waived` and the waiver, and keeps the evidence as stored.

`prior` is the uncertain subwrite's stored failure.
A receipt carrying `attestation` is attested by a GM and has no kind fields, so readers check for it first.
Such a receipt, and an `attestedNotApplied` failure's `detail`, is exactly `{ attestation, prior }`: the attestation is `{ userId, at, reason }` with a nonblank user and reason and a finite timestamp, and `prior` is an object; any other shape fails closed as an invalid record.
A `completed` record may hold attested subwrites, so `completed` does not mean Fabricate proved every write.

A transition write reads the page authoritatively, answers `stale` with the stored record when the revision moved, and otherwise replaces the record flag wholesale by forced replacement, so a key the next record omits cannot survive a merge.
The write is verified against the returned page; an ambiguous result rereads and answers `updated` only when the stored record equals the intended one, `stale` when the revision moved, and `unavailable` otherwise.
This is read-then-write, not compare-and-set: the held run claim is what serializes writers.
A command write rechecks its duplicate, revision and refusal rules against the same read.
From that read, and before any write, it answers `duplicate` or `stale` with the stored record, `unavailable` with reason `request-already-applied`, or `refused` with the refusal code and the stored record.
A command the rules cannot read answers `invalidInput`, with nothing written.
A record error once those rules pass answers `invalidTransition` with the stored record, and nothing is written or advanced.

#### Pooled consume evidence

A `pooledHoldingsConsume` effect has one subwrite, `take`, whose target is `{ actorUuids }`: its payers' canonical UUIDs in payment order.
Its replay class is `opaqueMacro` when a currency cost is charged under the `macro` strategy, or under a strategy that cannot be read when the effect is planned, and `structuredObserved` otherwise.
Every object below carries all its keys, with `null` where a key does not apply, and no display string is persisted.

- The intent is `{ actorUuids, rows: [{ index, type, systemId, componentId, tag, unitId, requested, planned }] }`.
  A component or tag row's `planned` is `[{ actorUuid, documentUuid, available, quantity, deletes }]`, and a currency row's is `{ requiredBase, baseUnitId, strategy }`.
- The receipt is `{ actorUuids, rows: [{ index, type, systemId, componentId, tag, unitId, requested, consumed, takes }] }`, and each take is `{ actorUuid, documentUuid, quantity, remaining, unitId, share }`, with `share` the list `[{ unitId, amount }]`.
- A take's `remaining` is the quantity its document held in the `_source` returned by the batch that reduced it, and `null` for a delete or a currency line.
  The planned lines on one document at one `available` belong to one batch, so two costs drawing on one stack, or one stack split over rows, carry the same `remaining`.
  A document a later tag cost reduces again carries each batch's own value.
- A subwrite failure is `{ reason, detail: { message, rolledBack, rows, unconfirmed } }`, except a take a recovery pass settled `recoveryUnproven`, whose `detail` is `null`.
  `rows` lists `{ index, outcome, takes }` for each row that still has takes, or whose outcome names its own cause, and each take is a receipt take without `remaining`.
  Every outcome but `consumed`, `consumeFailed` and `notAttempted` names its row's own cause.
  A failed component bucket lists its full allocation, so it may name documents that were in fact restored.
  `unconfirmed` lists `{ actorUuid, documentUuid, unitId, quantity }` for each write whose effect is unknown.
  `message` is a thrown error's message, or `null`.
  `rolledBack` holds when the answer read whole, the take did not throw, and nothing is outstanding: every row's `takes` and `unconfirmed` are empty.
  Every settlement made before the intent was saved has `rolledBack: true`, since nothing is written before it.

In its own run, a take settles by the first of these that matches:

1. Answered before its intent was saved: `knownFailure` with a null intent, its reason the call outcome, `consumeFailed` for a runner that threw, `takeTooLarge` for the line cap, or `claimCheckUnavailable` when the write context has no claim check.
2. Its intent hook did not answer `true`: nothing settles, and a hook that threw is reported as such.
3. `uncertain`, by precedence: `compensationIncomplete` when a refused take still has takes, `claimLostDuringTake` when a claim check did not answer `true`, `takeThrew` when the take threw after its intent was saved, `writeUnconfirmed` when a write is unconfirmed, and `ledgerMismatch` when a row is missing, misplaced or of another type, or any saved quantity differs from its planned remainder, even on a take that was refused and given back.
4. `knownFailure`: `holdingsChanged` for a drift, or the call outcome for any other refusal.
5. `applied`, with the receipt.

A hooked take holds at most `POOLED_CONSUME_LINES_MAX` (256) planned document lines.
Each line is about 500 bytes of JSON across the intent, the receipt and the completed outcome, so a record stays under about 128 KB, and one take makes at most 256 + 32 claim checks.
The probe answers `uncertain` for every take: nothing on a document proves a pooled consume applied.

### Companion Effect Marker

A write made for a `structuredMarker` subwrite carries the marker `{ operationId, effectId, subwriteId }` at `flags.fabricate.companionEffect` of the document it writes, in the same create or update that carries the value.
In create data it is a plain nested object; in an update it is written by forced replacement of that one key.
It is never written through `setFabricateFlag`, which nests beneath `flags.fabricate.fabricate`, and a receipt or probe reads the same path.
The marker is one Fabricate-owned slot per document: it is overwritten by a later operation, never accumulated and never cleared, and a write outside the effect path omits the key rather than writing `null`.
It is operation evidence, not an idempotency key: a marker proves a write only together with the intended value at its path, and a missing or overwritten marker makes the subwrite uncertain, never unapplied.

The stored-intent inspection judges one subwrite from its stored target, intent and marker on this browser's copy of the target; it never plans the effect afresh and writes nothing.
It resolves the target actor through the world-actor seam by the id inside its stored uuid, and keeps it only when its uuid equals the stored one; a stored uuid not of the form `Actor.<id>` is not looked up.
It answers `{ status, receipt }`:

- `landed` with the kind's receipt, when the marker and the intended value are on the target;
- `marked`, when only this subwrite's marker is there: the marker rides in the same write as the value, so it proves the write happened, though it settles nothing by itself;
- `unproven`, when neither is there, which is not proof the write did not happen, since a later write to the same document replaces the marker;
- `unavailable`, when the check throws or the target does not resolve;
- `none`, for a kind with no check: a `macro` or `actorInventory` credit, by the intent's own strategy, and a pooled take.

A component award reads a document carrying the marker with the quantity of the payload entry its subwrite id names, an `actorProperty` credit reads its intent's `postValues`, and a knowledge grant reads the learned entry, which carries no marker.
For a stacked item the intended value is the stored count, which must be present; a created item whose source carries no count field holds one unit, so it proves a quantity of 1 exactly as the award admitted it.

## Publication Records

### Purpose

Two world settings record a module publication: the Publication Record in the authoring world, and the Installation Record in each world that installs it.
Both are `scope: 'world'` and `config: false`, are keyed by module id, and are read and written only through `src/publishing/publicationRecords.js`, which normalizes on read and on write.

### Properties

```js
// fabricate.publications
PublicationRecords = {
  [moduleId]: {
    module: { id, title, description, authors: string[], version, url },
    systemIds: string[],
    packs: { [pack]: { label, systemIds: string[] } },
    emittedItemUuids: { [typedKey]: string[] }, // typedKey is `kind:id`
    systems: { [systemId]: { exportVersion, contentHash } },
    publishedAt,
  },
};

// fabricate.installedPublications
InstallationRecords = {
  [moduleId]: {
    moduleVersion,
    declined?,
    entities: { components: string[], essences: string[], tools: string[] },
    systems: { [systemId]: { status: 'pending' | 'installed' | 'failed', exportVersion, installedAt } },
  },
};
```

### Requirements

1. Both normalizers MUST be total and MUST never throw.
   A stored value that is not a plain object reads as no records, and a read whose setting seam throws answers no records.
2. A module id, system id or pack key MUST match `^[A-Za-z0-9_-]+$` and MUST NOT be `__proto__` or `constructor`; any other key is dropped with its entry, and an entry that is not a plain object is dropped.
3. Publication Record fallbacks, per field:
   - `module.id` is always the record's key; `title` and `url` are trimmed strings, else `''`; `description` is a string kept verbatim, else `''`; `authors` keeps the trimmed, non-blank, de-duplicated strings, else `[]`; `version` is a strict `MAJOR.MINOR.PATCH` (CraftingSystem requirement 38), else `''`.
   - `systemIds` keeps the trimmed, non-blank, de-duplicated strings in order, else `[]`.
   - A `packs` entry that is not an object is dropped; its `label` is a trimmed string, else `''`, and its `systemIds` follow the `systemIds` rule.
   - An `emittedItemUuids` key MUST match `kind:id` with `kind` one of `component`, `tool`, `essence`, `recipeItem` or `item`; its list keeps the trimmed, non-blank strings in order without repeats, and a key whose list ends empty is dropped.
   - A `systems` entry is dropped unless its `exportVersion` is a valid Export Version and its `contentHash` is 64 lowercase hex characters.
   - `publishedAt` is a non-blank string or a finite number, else `null`.
4. Installation Record fallbacks, per field:
   - `moduleVersion` is a strict `MAJOR.MINOR.PATCH`, else `''`; it is informational.
   - `declined` is kept only when it is a strict `MAJOR.MINOR.PATCH`, else the key is absent.
   - Each of `entities.components`, `entities.essences` and `entities.tools` keeps the trimmed, non-blank, de-duplicated strings, else `[]`.
   - A `systems` entry that is not an object is dropped.
     A `status` outside the three values, or an `exportVersion` that is not a valid Export Version, reads as `status: 'failed'`, so the system is offered again as an update; an invalid `exportVersion` reads as `''`.
     `installedAt` is a non-blank string or a finite number, else `null`.
5. `entities` lists the world-entity ids the module inserted, per entity type.
   They are passed to a publication-scoped import as `installedEntityIds`, which is matched against the ids of both the `entities` and the `defaults` layers of that type's scope (`import-export/spec.md` § World-scope entity merge on import).
6. A Publication Record entry MUST be written only after the ZIP bytes are handed to the download seam.
7. Both settings are world scope, so only a GM may write them (`player-world-write-guardrail`).

## Behavioural Ownership

- Resolution mode semantics and mode validation: `resolution-modes/spec.md`
- Recipe and step execution semantics: `recipes-and-steps/spec.md`
- Recipe visibility and learning semantics: `recipe-visibility/spec.md`
- Destructive changes and clean-up semantics: `destructive-changes-and-migrations/spec.md`

## Canonical-Write and Legacy-Read Compatibility Policy

### Policy Statement

- Canonical field names are the authoritative contract for all new model and migration design.
- Read paths (constructors, normalization) MAY accept legacy aliases for backward compatibility during migration windows.
- Legacy aliases in write output (`toJSON`) are transitional and scheduled for removal once migration coverage is confirmed.
- Runtime writers MAY temporarily dual-emit documented transitional aliases during compatibility windows.
- No new legacy aliases may be introduced unless explicitly added to this policy section with a removal plan.
- **Retiring an alias from the WRITE path is a separate decision from retiring it from the READ path**, and the two are recorded in different tables below.
  An alias may stop being emitted the moment no production path reads it off a serialized payload; it may stop being ACCEPTED only when no data in the wild can still carry it, which for anything a world, an exported system file or third-party content may hold is never.
  A write-retired alias therefore keeps a permanent inbound shim and belongs in § Write-Retired Aliases (Read Permanently), not in § Retired Aliases (Fully Removed) — the latter's "strip on import/export" rule would delete exactly the data the shim exists to recover.
- A serialized payload MAY omit a field whose absence its own constructor rebuilds to the identical value, and absence then carries the same meaning the written default carried.
  This is a write-side reduction, not a schema change: no migration is required and no downgrade loses data, because every reader that already handled the default keeps reading the same value.
  It is legitimate only where NO reader distinguishes the two, which is a property of the readers and must be audited per field rather than assumed from the constructor (see Recipe requirement 18).

### Canonical Fields

The following canonical field names must be used in all new writes:

| Model                     | Canonical Field                   | Description                                                                                                                                                                                                                        |
| ------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tool                      | `componentId`                     | Managed item reference                                                                                                                                                                                                             |
| Ingredient                | `match.type = "component"`        | Match type for component-based ingredients                                                                                                                                                                                         |
| Ingredient                | `match.componentId`               | Component reference inside match object                                                                                                                                                                                            |
| Result                    | `componentId`                     | Produced item component reference                                                                                                                                                                                                  |
| CraftingSystem            | `components`                      | Array of managed item entries                                                                                                                                                                                                      |
| CraftingSystem            | `recipeItemDefinitions`           | Array of managed recipe-item entries                                                                                                                                                                                               |
| CraftingSystem            | `membershipResolvesByRecipeIds`   | Monotonic marker: recipe↔book membership resolves by `recipeIds`, never by the legacy scalar                                                                                                                          |
| CraftingSystem            | `essenceDefinitions`              | Array of essence definitions, emitted unconditionally by normalization (empty when `features.essences` is off); supersedes the derived `essences` id-string alias                                                                  |
| CraftingSystem            | `visibilityMode`                  | Canonical flat recipe-visibility strategy (`global`/`restricted`/`item`/`knowledge`); supersedes legacy `recipeVisibility.listMode` + `knowledge.mode`                                                                             |
| IngredientSet             | `ingredientGroups`                | Array of ingredient group objects                                                                                                                                                                                                  |
| Recipe                    | `resultGroups`                    | Array of result group objects                                                                                                                                                                                                      |
| Recipe                    | `access`                          | Per-recipe restricted-mode grants (`{ characterIds, playerIds }`); read-forward from legacy `visibility.allowedUserIds`                                                                                                            |
| ~~Recipe~~ `recipeItemId` | _(legacy)_                        | Removed by the 1.13.0 migration; membership inverted to `RecipeItemDefinition.recipeIds`                                                                                                                                           |
| EssenceDefinition         | `sourceComponentId`               | Managed component source reference                                                                                                                                                                                                 |
| EssenceDefinition         | `sourceItemUuid`                  | Resolved or legacy template item evidence for effect transfer                                                                                                                                                                      |
| EssenceDefinition         | `colorToken`                      | Nullable `--fab-tag-*` tag token for the essence's authored colour; no `customColor` sibling                                                                                                                                     |
| Component                 | `originItemUuid`                  | Template item reference (registered-entry source ref; renamed from `sourceItemUuid`)                                                                                                                                  |
| RecipeItemDefinition      | `originItemUuid`                  | Template item reference (registered-entry source ref; renamed from `sourceItemUuid`)                                                                                                                                  |
| RecipeItemDefinition      | `recipeIds`                       | Canonical recipe↔book membership (many-to-many); inverts the removed `Recipe.recipeItemId`                                                                                                                                         |
| RecipeItemDefinition      | `caps`                            | Per-recipe-item use/learn caps (`caps.item`, `caps.learn`); canonical cap fields `whenSpent`, `limitLearning`, `learnsAllowed`, `learnScope` (legacy mirrors `destroyWhenExhausted`, `limitRecipes`, `maxRecipes`, `learningMode`) |
| CraftingSystem            | `itemTags`                        | Array of tag strings                                                                                                                                                                                                               |
| Item flag                 | `toolUsage.timesUsed`             | Tool usage tracking (legacy `catalystItemUsage.timesUsed` read as fallback)                                                                                                                                                        |
| Item flag                 | `recipeItemUsage.timesUsed`       | Recipe-item craft-charge tracking (`RecipeItemDefinition.caps.item` cap)                                                                                                                                                           |
| Item flag                 | `recipeItemLearning.learnedCount` | Recipe-item learn-cap tracking (`RecipeItemDefinition.caps.learn` cap), per document instance                                                                                                                                      |

### Legacy Read Aliases

The following legacy aliases are accepted by constructors and normalization functions and are normalized to their canonical counterparts on read:

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Legacy Alias                                                       | Canonical Form                                             | Context                               | Normalization                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `systemItemId`                                                     | `componentId`                                              | Tool, Ingredient, Result              | Constructor reads `systemItemId` as fallback; normalized to `componentId`                                                                                                                                                                               |
| `match.type = "systemItem"`                                        | `match.type = "component"`                                 | Ingredient.match                      | Constructor and migration rewrite type to `"component"`                                                                                                                                                                                                 |
| `match.systemItemId`                                               | `match.componentId`                                        | Ingredient.match                      | Constructor reads as fallback for `componentId`                                                                                                                                                                                                         |
| `managedItems`                                                     | `components`                                               | CraftingSystem                        | Normalization and migration rename to `components`                                                                                                                                                                                                      |
| `ingredients` (flat array)                                         | `ingredientGroups`                                         | IngredientSet                         | Constructor wraps each ingredient into a single-option group                                                                                                                                                                                            |
| `results` (flat array)                                             | `resultGroups`                                             | Recipe                                | Constructor wraps into a single result group                                                                                                                                                                                                            |
| `associatedSystemItemId`                                           | `sourceComponentId`                                        | EssenceDefinition                     | Normalization reads as fallback for the managed source component reference                                                                                                                                                                              |
| `associatedSystemItemId`                                           | `originItemUuid`                                           | Component                             | Constructor reads as fallback for `originItemUuid`                                                                                                                                                                                                      |
| `tags`                                                             | `itemTags`                                                 | CraftingSystem                        | Normalization reads `tags` as fallback for `itemTags`                                                                                                                                                                                                   |
| `catalystItemUsage` / `catalystUses` (bare number)                 | `toolUsage.timesUsed`                                      | Item flag                             | Runtime reads `toolUsage` first; when absent, falls back to `catalystItemUsage` (and the bare-number `catalystUses`, coerced to `{ timesUsed }`) so migrated `limitedUses` tools preserve in-flight usage. Legacy flag is never back-filled or cleared. |
| `sourceUuid` / `sourceItemUuid` / `fallbackItemIds` (pre-`1.16.0`) | `registeredItemUuid` / `originItemUuid` / `aliasItemUuids` | Component, RecipeItemDefinition, Tool | Rename: normalization reads the old names new-name-first, old-name-tolerant, and emits the new names                                                                                                                                          |
| `linkedRecipeItemUuid`                                             | `recipeItemId`                                             | Recipe                                | Migration/import paths synthesize or resolve a `RecipeItemDefinition` by `originItemUuid` within the recipe's crafting system                                                                                                                           |
| `IngredientSet.essences` (map)                                     | essence ingredient options (`match.type === "essence"`)    | IngredientSet                         | The 1.17.0 migration rewrites each positive `essences[essenceId]` entry into a single-option essence group; constructors keep reading the map for one release                                                                                           |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Transitional Write Aliases (Scheduled for Removal)

The following aliases are currently emitted in `toJSON()` / normalization output alongside their canonical counterparts.
These are transitional and will be removed in a future version once all dependent UI code paths have been updated:

- `systemItemId` (emitted alongside `componentId` in Tool and Result; `Ingredient.toJSON` no longer emits it — see § Write-Retired Aliases)
- `essences` (emitted by `IngredientSet.toJSON` only when the legacy map carries at least one entry, which post-migration is never; superseded by essence ingredient options — one-release window)
- `essences` (CraftingSystem: derived id-string array equal to `essenceDefinitions.map(def => def.id)`, emitted alongside canonical `essenceDefinitions`; stripped on export by `stripTransitionalAliases` and re-derived after component deletion — not a Record, never feature-gated)
- `associatedSystemItemId` (emitted alongside `sourceComponentId` in EssenceDefinition and alongside `originItemUuid` in Component)
- `tags` (emitted alongside `itemTags` in CraftingSystem normalization)
- UI convenience aliases (`enableTags`, `enableEssences`, `enableCategories`, `enableMultiStepRecipes`, `advancedOptionsEnabled`)

These transitional aliases exist solely for UI code paths that have not yet been updated.
They do not represent the canonical data contract and must not be relied upon by new code.

### Write-Retired Aliases (Read Permanently)

The following aliases are **no longer emitted** by `toJSON()` / normalization output and **must never be re-introduced on the write path**, while their read fallbacks are PERMANENT and must not be removed by a later alias cleanup.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Alias                        | Read Fallback                            | Why the read stays                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `results` (flat array, Recipe) | `Recipe._normalizeResultGroups`, which wraps each flat result into a single-result group when `resultGroups` is absent or empty | It duplicated `resultGroups[].results` wholesale and was ~10% of a representative recipe payload, paid on every write and every socket replication. Worlds, exported system files and third-party content authored before the retirement carry it as their only result data and cannot all be reached by a migration, so accepting it is not a window that closes. Import reference remapping and `migrateComponentId` keep traversing it for the same reason. |
| `ingredients` (flat array, IngredientSet) | `IngredientSet._legacyIngredientsToGroups`, which wraps each flat ingredient into a single-option group when `ingredientGroups` is absent or empty; plus the FOUR projections that perform the same `{options: [ingredient]}` synthesis on raw json — `RecipeManager._displayGroups` and `RecipeManager._validateTagPlaceholders`, `adminRecipeRowProjection._ingredientCountForSet`, and `inventorySnapshot.groupsOf` | It was a DERIVED first-option-per-group projection of `ingredientGroups` — never authored, and strictly lossy, since a two-option group surfaced only its first option — and it was 19.89% of a simple serialized corpus and 21.13% of a rich one. The read fallback is permanent because it is reachable only for a pre-groups payload where the flat array is the set's ONLY ingredient data: a world, an exported system file or third-party content authored before ingredient groups existed. Stripping it on import would therefore delete a recipe's entire input requirement, which is why it must never be listed under § Retired Aliases (Fully Removed). The in-memory `IngredientSet#ingredients` property is unchanged and is what every runtime reader of the alias sees. |
| `systemItemId` (Ingredient) | Every fallback in `models/match/matchTypes.js` — `normalizeMatch`'s bare-field read, `getComponentId`, and the ingredient-reference id extraction — each of which reads `componentId` first and falls back to `systemItemId`. That file is the largest cluster but NOT the whole set: seven more ingredient-scoped `componentId \|\| systemItemId` reads live outside it, in `Recipe.isSimpleRecipe`, `CraftingEngine`'s prepared-step consumed summary, `InventoryListingBuilder._optionConsumedComponentIds`, `importReferenceResolver`'s `remapIngredientRef` and `reportIngredientRef`, `recipeGraphBuilder.extractComponentIds` (which reads it on grouped options AND on the flat alias), and `recipeComponentReferences`'s `isDeletedLegacy`. Re-derive the list mechanically before any cleanup — grep `systemItemId` under `src/` and keep the reads whose subject is an ingredient option or a flat `set.ingredients` row, discarding the Result, Tool and gathering-drop reads of the same-named alias | On an `Ingredient` it was a byte-for-byte duplicate of `componentId` on the SAME object, so it never distinguished anything on the wire. The read fallback is permanent for the same reason as `results`: a payload written before `componentId` existed carries the alias as its only component reference, and the 1.13.0 `migrateComponentId` pass cannot reach content outside the world. `Tool.toJSON` and `Result.toJSON` still emit it and stay in § Transitional Write Aliases; only `Ingredient` retires. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Retired Aliases (Fully Removed)

The following aliases **must not be emitted by new code** and must be stripped on import/export for backward compatibility with data written by older versions:

| Retired Alias | Notes                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| `enableTiers` | Tiered crafting mode was removed; this field was hardcoded to `false` and never functionally active. |
| `tiers`       | Tiered crafting mode was removed; this field was hardcoded to `[]` and never functionally active.    |

### Testing Requirements

Tests must include:

- Backward-compatible read tests: constructing models from legacy-only data (e.g., `systemItemId` without `componentId`) must produce correct canonical state.
- Canonical-write assertions: `toJSON()` output must include all canonical fields with correct values, except where a model documents an omitted-when-default set (Recipe requirement 18), which is instead asserted as "omitted for a defaulted model, emitted for a non-default value, and reconstructed identically from absence".
- Migration idempotency: running the `migrateComponentId` migration on already-migrated data must produce identical output.
- Round-trip integrity: `Model.fromJSON(model.toJSON())` must preserve all canonical fields.
