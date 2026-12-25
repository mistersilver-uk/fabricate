# Companion API

## Purpose

Define the requirements for Fabricate's **outbound behavioural** contract: the capabilities Fabricate publishes so a companion module can settle work against an actor, or against a set of actors — grant the knowledge an activity teaches, ask what a cost comes to, read what the actor already holds, read what a whole party holds between them, roll a check for an actor, settle one roll decision for many, place components on the actor's sheet, credit currency to it, or take a set of costs from the party's combined holdings.
Three kinds of capability are now published, not one.
A member that **asks** a question, a member that **places value**, and — since the pooled holdings consume — a member that **removes** it.
Every rule below that separates a question from an act binds harder on the second kind than on anything published before it, and hardest of all on the third: an award a GM did not want is value to find and reverse, while a take a GM did not want is a player's inventory gone.

This specification governs a companion **consuming Fabricate's behaviour**.
Outbound **UI contribution**, by which a companion contributes navigation and content into Fabricate's own windows, and the **published UI components** by which a companion renders Fabricate's own primitives into an element it owns, both live in `ui-extension-points/spec.md`.
**Inbound** integrations, by which Fabricate consumes another module's data or services, live in `integrations/spec.md`.

## Scope

This spec governs:

- What the published contract is, where it is read from, and when it is readable.
- What each promise tier does and does not guarantee.
- The authorization, readiness and answer rules every behavioural member obeys.
- How the contract may change without breaking a companion that depends on it.

Behaviour stays with its domain.
The knowledge grant's own gates are specified in `recipe-visibility/spec.md`, the learned-entry shape and the currency rules in `data-models/spec.md`, and the rendering of a granted row in `ui-system-studio/spec.md`.
The award members split the same way.
The currency credit's ladder rules, its spender write-truth rules and its consequences for a GM's `increment` macro are specified in `data-models/spec.md`; the reciprocal statement that the knowledge grant's idempotency has no counterpart on these two members is in `recipe-visibility/spec.md`; and the **gathering** award's own stacking rules, which are not these, stay in `gathering-and-harvesting/spec.md`.
The pooled members split the same way: the pooled base-value read, the base-unit denomination of a pooled debit and the `balance` macro key are specified in `data-models/spec.md`, and what this spec governs is the contract those rules are published through.

## The Published Contract

Fabricate publishes exactly one named, versioned contract for outbound behavioural consumption: `game.fabricate.api.companion`, a frozen `{ schemaVersion, members, outcomes, callSites, features }` descriptor.
The earlier publication rename preserved schema version 1, the original four fields and their order, every member row and order, and readiness semantics.
The additive `features` field, optional `evaluation` request, execution fields and refusal outcomes described below extend that version without changing the meaning of an existing request or answer field.
`game.fabricate.api.COMPANION` remains an enumerable deprecated accessor to that identical descriptor until an explicitly released breaking major version.
Reading the alias emits at most one warning per client page session, including across the `init`/`ready` rebind, and names both the lowercase replacement and the migration documentation.
Reading the lowercase publication emits no alias warning, and warning machinery never changes or throws instead of the descriptor result.

`schemaVersion` is readable from **Fabricate's own `init` hook onward**, and for the whole of `setup` and `ready`, before any collaborator exists.
It is **not** guaranteed readable from another package's `init`.
Foundry dispatches `init` listeners in module-script execution order, which is ordered by the `library` manifest flag and then by world module-collection order, and `relationships.requires` does not influence that order.
Fabricate declares no `library` flag, by decision: raising one WOULD close the hole against an ordinary companion, since Foundry's package sort is stable and every `library`-flagged package's scripts run before any non-`library` package's — but the flag is a claim about what the package *is*, "no user-facing functionality," which Fabricate is not, so setting it would misdescribe the package and would additionally reorder Fabricate ahead of the game system; that trade is declined regardless, and the residual gap against another `library: true` package would remain in any case.

A companion MUST therefore read the version in `setup` or `ready`.
A companion that reads it at `init` MUST treat an absent `game.fabricate` as *Fabricate has not loaded yet* and retry — never as *this Fabricate has no contract*, and never as a trigger for a degraded path.

## Promise Tiers

Every member is declared at exactly one promise tier, `stable` or `handle`.
**Nothing outside the declared set is contract, however reachable it is.**

A `stable` member guarantees its name, the arguments it accepts, and its result shape.
It **never throws**: it refuses in the same result shape it succeeds in, carrying a stable `outcome` token alongside a `message` that is **always a localization key**.
Free text is never carried in `message`; where a lower layer produces free text, it rides in `messageData`.

A `handle` member guarantees the accessor's name, and that it answers the object Fabricate itself uses or `null` before readiness.
It guarantees **nothing about that object's method surface** beyond a declared carve-out.

`getCraftingEngine().findComponentItems` declares its carve-outs in full: it takes **documents, not ids**; its third argument is a crafting-system **object**, not an id; and it **throws on a null actor and on a null component**, with only the system argument tolerant.
The carve-out is stated in full because a companion that guards only against a null actor still crashes.

The **awarding** half of that pair is now published in its own right.
`awardComponents` is a `stable` member that consumes the carve-out internally, so a companion placing a component on a sheet has a supported route that never requires it to call the carve-out at all, and never has to defend against either of its throw conditions.
The carve-out remains published because a companion still reads what an actor already holds through it, and because the award deliberately publishes no item handle of its own.

## The Ungated Handle Accessors

A `handle` accessor whose consumer resolves it LAZILY and guards the result with optional chaining MUST NOT be `_requireReady()`-gated, and MUST answer its constructor-`null` field instead, because optional chaining absorbs an ABSENT accessor but NOT a THROW.
The accessors bound by this rule are `getCraftingEngine`, `getCurrencyConfigStore`, `getCharacterLibrariesStore`, `getComponentScopeStore`, `getEssenceScopeStore`, `getToolScopeStore`, `getVocabularyScopeStore`, `getActorInventoryCoinSpender` and `getActorPropertyCoinSpender`.
A readiness throw from any of them would crash the path its consumer expected to degrade: the craftability read that should have yielded an empty coin ladder, `CraftingSystemManager._normalizeSystem` — where a throw leaves the manager uninitialized — or a world screen that should have reported an unavailable corpus.
`getGatheringRealmStore` is the deliberate counter-example and stays gated, no consumer resolving it during initialization.

## Behavioural Member Rules

Every `stable` member **that reads or acts on one specific actor** takes an **`actorId`**, never an actor uuid, and resolves it through `Fabricate#_resolveCraftingActor`.
A member that answers a question about the caller's own request rather than about an actor takes none: an ownership gate on an argument the member never reads is ceremony a later reader deletes, and a caller passing one would infer a gate that does not exist.
The narrowing is bounded by the positive rule — any member that **does** touch one actor is still bound by the sentence above, and by the named resolver rather than by a bare collection read.

**A member that answers about a SET of actors takes an `actorUuids` list, and a member that writes DESTRUCTIVELY takes UUIDs rather than ids.**
The two pooled holdings members are both, and the departure is stated here rather than left as an inconsistency.
`game.actors.get()` cannot distinguish an unlinked token actor from its world prototype, because the synthetic actor's `id` **is** the base actor's id, so a token-scoped id silently resolves to the prototype.
Every member published before this pair **gives**, and for a give that ambiguity costs a player value landing where they will not see it.
This pair **deletes**, and deleting from a prototype corrupts every other token derived from it while the token that should have paid keeps its items.
An address a member may not be wrong about is therefore an unambiguous one, and `fromUuid("Scene.<id>.Token.<id>.Actor.<baseActorId>")` is Foundry's own handle for exactly that.
The rule is a widening rather than a contradiction: an `actorId` remains correct for a member that acts on one actor, and the uuid form is required only where the set or the destruction makes it so.

**The set-valued preamble is an EXTENSION of the once-only authorization rule, and it SHARES that rule's GM text rather than routing through it.**
`_requireGmActors` cannot call `_requireGmActor` for its actor half: the singular preamble resolves its target by id, through `_resolveCraftingActor`, and an id is exactly what the uuid form exists to avoid, because a synthetic token actor's id IS its base actor's.
So the GM check is DUPLICATED rather than shared through the singular preamble: `_requireGmActors` opens with its own literal `if (game.user?.isGM !== true)`, in the same words as the singular preamble's, and only what follows it is delegated — the bound, the address-based lookup, and the split between "not one of these resolved" and "the list itself was wrong" — to `gatePooledActorUuids`, the ONE place that resolution logic exists.
There are therefore now TWO GM-gate texts and TWO actor resolvers rather than one of each: the singular preamble's id-keyed `_resolveCraftingActor`, and the plural preamble's address-keyed `globalThis.fromUuidSync` plus a `documentName === 'Actor'` test.
Both duplications are deliberate, and both are pinned as literal source strings by tests, on the production text and on its harness mirror, so neither can drift from the other without the suite failing red.
Both members **fail closed** on a set that does not fully resolve, and the answer echoes the resolved set back so a caller can see the exact set an answer was computed over.
Silently dropping an unresolvable UUID — as `_resolveCraftingSources` does for its own, different purpose — would compute a pool over fewer actors than the caller believes, and a consume would then draw from a different set than the read reported.
`noActor` is answered when **not one** supplied UUID addresses an actor, which is the same word every other actor-targeted member answers.
`invalidActorUuids` covers the request itself: absent, empty, over the bound, carrying a non-string entry, or a list where **some** resolved and some did not.
It also covers a list that resolves to the **same document twice**, and that arm is not a guard against a careless caller.
Two well-formed, unrelated-looking addresses can name one document: a LINKED token's actor IS its base actor, so `Actor.x` and `Scene.s.Token.t.Actor.x` resolve to the identical object, and a companion assembling a party from controlled tokens beside a named party actor produces the pair without doing anything wrong.
A pool that counted such a document twice would report a party as holding twice what it holds, and a take against it would plan the same stack twice and report units that never left a sheet.
Distinctness is therefore decided by **document identity**, never by `id`: an UNLINKED token's synthetic actor is a different document that carries the same id as its base actor, and those two are genuinely different pools.

**An address inside a compendium is refused rather than resolved**, so a `Compendium.<pack>.Actor.<id>` address answers `noActor` or `invalidActorUuids` exactly as an unresolvable one does.
A compendium actor is a template rather than a character at the table, and the refusal is deliberate on the member that DELETES: whether such an address resolves at all otherwise depends on whether anything has loaded that pack yet, and a write gate whose answer depends on load state is worse than one that refuses outright.
A pack's `locked` flag is not the protection here — it is enforced on the collection's own management methods and not at the database layer.

Every `stable` member is **GM-gated on `isGM`**, refusing `gmOnly` otherwise, except the declared exceptions below, and every `stable` member refuses `notReady` before the module is ready rather than throwing, except `registerConsumerEffectHandler`.
That member is neither gated nor readiness-checked: every browser that may run a plan needs its handlers from `setup` on, and a registration discloses nothing and writes no document (§ Companion Consumer Effects).
The ungated exceptions answer a question that discloses no actor's data and changes nothing, so a GM gate would refuse a player for no protection:

- `validateChoiceGroup`, which answers about the caller's own request and reads no actor.
- `describeSystemCheck`, which answers about a crafting system's own check, and reads an actor only when the caller is a GM or that actor's owner.
- `formatCurrencyAmounts`, which answers about the caller's own amounts against the world coin ladder and reads no actor.

`rollSystemCheck` is an owner-gated exception: a GM may call it, and a non-GM must hold `OWNER` of the actor its `actorId` resolves to, answering `gmOnly` when the actor is not theirs or does not resolve.

`readPooledHoldings` is the other owner-gated exception: a GM may call it, and a non-GM must hold `OWNER` of every actor its `actorUuids` resolve to.
A non-GM whose set resolves no actor, holds an address that does not resolve or whose resolution throws, or holds an actor that is not theirs answers `gmOnly`, so the answer probes no actor's existence.
An actor in a compendium is not one the set can hold, so a non-GM naming one answers `gmOnly` even where they own it.
A list that is malformed, over the bound or repeats one of the caller's own actors still answers `invalidActorUuids`, and one that repeats an actor not theirs answers `gmOnly`.
The gate is policy, not secrecy: every client already holds every actor.
`readPartyHoldings` is the party exception: a GM may call it, and a non-GM must hold `OWNER` of at least one member of the enabled party its `partyId` names.
An unknown party, a disabled party and a party in which the caller owns no member all answer `partyNotFound`, so the answer probes no party's existence.
`consumePooledHoldings` stays GM-only.

A member reachable from a handler that fires on **every connected client** additionally requires the caller to declare its **call site**, and for a broadcast call site refuses `notElected` unless this client is the elected executor (`game.users.activeGM?.id === game.user?.id`).
**The election admits assistant GMs and prefers a full GM only when one is connected**: `Users#activeGM` is `getDesignatedUser(u => u.active && u.isGM)`, `getDesignatedUser` returns the highest-role qualifying user with a deterministic id tie-break, and `User#isGM` is `hasRole(ASSISTANT)` — so a sole connected assistant **is** elected, and an assistant-only table is not silently dead.

The gate order is **GM → actor → readiness**, and the order is normative.
The readiness check throws, and a member that may not throw therefore tests readiness **after** the never-throwing refusals rather than before them.
A readiness-first preamble would make a pre-`ready` non-GM call throw where the shipped reset returns `gmOnly`.
A member's own **request validation, and its call-site and election gates, run AFTER the readiness refusal**, inside the member rather than in the shared preamble, exactly as `invalidGrantedBy` and `invalidAmount` do.
Two costs are recorded with the rule rather than left for a companion author to discover: a GM holding a stale `actorId` answers `noActor` before any call-site check, and a pre-`ready` call answers `notReady` before `invalidCallSite`.

The one authorization rule — caller is a GM, and the `actorId` resolves to an actor the caller may act as — exists **once**, as a shared preamble, for every GM-gated **actor-targeted** member, and each such member supplies its **own** refusal strings to it.
A member that targets no actor, and is not a declared exception, is GM-gated by its own inline check and answers its own `gmOnly` string; the rule as stated here is a conjunction, and a member satisfying only its first conjunct is not a second copy of it.
The one owner predicate, `_requireOwnerActor`, extends that rule for a member that admits an actor's owner: a GM passes through the shared preamble, and a non-GM must hold `OWNER` of the actor `_resolveCraftingActor` resolves, tested as `actor.testUserPermission(game.user, 'OWNER')`.
It exists once, and its tests pin it by handing it an actor the caller does not own.
`_requireOwnerActors` is its set-valued form for `readPooledHoldings`: a GM passes through `_requireGmActors`, and a non-GM's addresses resolve through `gatePooledActorUuids` with the same `OWNER` test applied to each, so the owner test exists once for both.
A failed grant must not report itself in the words of a failed reset.

## The Outcome Vocabulary

`companion.outcomes` is **open by declaration and closed by enumeration**.
It is complete for the current `schemaVersion`.
A member may emit a **new** outcome without a version bump; renaming or removing one is a bump.

Callers MUST branch on `success` first and treat an unrecognised `outcome` as a generic refusal.
An exhaustive `switch` over the vocabulary is a caller bug, not a contract breach.
This is stated because freezing the vocabulary shut would make every new refusal path a major version, which is the wrong trade for a surface whose purpose is to make refusals legible.

## The Caller's Single-Executor Obligation

A companion invoking any member from a handler that fires on **every connected client** — a synced hook such as `updateWorldTime`, or a socket broadcast — MUST elect a single executor (`game.users.activeGM?.id === game.user?.id`) before acting on the answer.
For a member that **only reads**, reading is harmless; acting on the read from N clients is not, and a grant under N clients is N writes.
Fabricate cannot enforce this from inside a read, which is why the contract states it.

A member that itself produces an externally observable effect — opening a dialog on the executing client, or posting a roll to chat — is **not** a read, so that justification does not cover it.
**Fabricate discharges this obligation for such a member only for a call site truthfully declared `broadcast`**, by refusing `notElected` on an unelected client.
**A companion that declares `gmAction` from a synced hook bypasses the gate entirely and reinstates the caller's obligation in full**, because the declaration is the only signal Fabricate has and nothing in the environment can check it.
The deeper harm is not the duplicated dialog or the duplicated chat message: N clients roll N **different totals** and hand them to N companion instances, which then apply N sets of consequences Fabricate can neither see nor reconcile.

A member that **writes value** — placing items on a sheet, or crediting coin — is neither of the two cases above, and for it the deeper harm inverts.
N clients do not produce N different answers to reconcile; they produce **N copies of the same value** on a player's sheet, with no `alreadyKnown` no-op and no natural key to absorb the repeat.
The obligation therefore binds hardest exactly where the "a read is harmless" justification is weakest, which is why both award members require a `callSite` and why neither is idempotent.
The `gmAction`-from-a-synced-hook bypass is correspondingly more consequential for a member that moves inventory than for one that posts chat: a duplicated message is noise a GM deletes, while a duplicated award is items and coin a GM must find and reverse by hand.

**A member that REMOVES value is the sharpest case of all, and the obligation is restated for it rather than inherited by implication.**
N unelected clients running the pooled holdings consume delete N times the components and take N times the coin, across every actor in the supplied set at once.
There is no absorbing repeat and no natural key: a second take is indistinguishable from a first, so nothing in the answer or the world tells a GM which one was intended.
Reversing a duplicated award means finding value that arrived; reversing a duplicated take means reconstructing inventory that left, from a ledger of whichever call happened to be looked at.
That is why the member requires a `callSite` and refuses `notElected`, and why the declaration being **truthful** is a contract obligation on the caller rather than a hint.
A Standalone Check Roll that buys additional dice **removes value** from the actor in the same way: it is not idempotent, and this value-removing case applies to it in full.

The operation members discharge it themselves: N GM clients submitting one operation id, or sending one `commandId`, produce one write.

## The Standalone Check Roll

Fabricate publishes its check-roll **mechanics** to a companion that owns no crafting system, as a **Standalone Check Roll**.

"Standalone" is a claim about the **crafting-system** axis: the roll stands outside any `CraftingSystem`.
It is **NOT** a claim about the **game-system** axis, where Fabricate is agnostic on every path including this one — a Standalone Check Roll is exactly as game-system agnostic as every other Fabricate check.
Stating this positively is required rather than optional: a companion author who reads only the negative expects their modifier catalogue to apply and files its absence as a defect.

A Standalone Check Roll is therefore **not "a Fabricate check"**.
A Fabricate check is always taken on a subject inside a crafting system, and carries that system's modifier catalogue, combination rule, tool bonuses, authored triggers, tier stepping and failure-result policy.
A Standalone Check Roll is `@`-placeholder resolution against the actor's roll data, the retired-placeholder shim, the default advantage rule applied to the formula's authored first dice group — keep, one extra die, disadvantage offered, kept by direction — the free-text situational bonus with its `Roll.validate` net, the roll mode and the chat post, and the pass/fail or raw-total answer — **without the system-derived terms**, because there is no crafting system and no subject to derive them from.
A count row's forwarded Advantage answers ±1 die on the pool, the same default the record's `countDice` default states.

Two members publish it.

`rollActorCheck` rolls one formula for one actor and answers `{ success, passed, total, diceGroups, resolvedFormula, outcome, message }`, with executed evaluation fields on rolled outcomes.
Its request key set is **closed**: exactly `{ actorId, callSite, formula, dc, compare, label, interactive, rollDecision, evaluation, additionalDice }`, and nothing else is read.
No caller-supplied bag is spread into the options builder, the runner, or the nested roll options: a spread would let a companion inject its own prompt and bypass the dialog, or a speaker impersonating another actor in chat, while satisfying every behavioural assertion.
`img`, `subjects` and `speaker` are deliberately absent from the first version — `speaker` is derived from the resolved actor and is never caller-supplied — because a member MAY gain an optional argument without a version bump but may not lose one.
There is no bare top-level `rollMode` key: the roll uses the client's own default unless the caller supplies a `rollDecision`, in which case `rollDecision.rollMode` overrides the default exactly as `rollDecision.bonus` and `rollDecision.advantage` do.
The accepted values are Foundry's legacy roll-mode vocabulary, `publicroll | gmroll | blindroll | selfroll`, and `resolveBulkCheckDecision`'s own picker never produces anything outside that list, so a caller that only ever forwards a decision it received from that member cannot construct an invalid one; a caller that builds a `rollDecision` by hand can, and an unrecognised value there fails safe on every supported Foundry release rather than aborting the roll.

`resolveBulkCheckDecision` answers **one** roll decision — situational bonus, roll mode, Advantage disposition — for N rolls the caller will make, and **rolls nothing**.
Its request key set is exactly `{ callSite, formulas }`.
It answers `{ success, decision, allowAdvantage, covered, outcome, message }`, where `covered` is the array of **indices into the caller's own `formulas` array** that the decision covers — indices rather than formulas, because two subjects may share a formula and the caller must map the answer back onto its own subjects.
Answering before anything starts is what makes zero mutation on a dismissal structural rather than compensating.

**Derived answer fields are computed from the outcome and from the member's own internal record, never from a caller-supplied bag.**
`passed` is `true` for `checkPassed`, `false` for `checkFailed`, and `null` for everything else including the ungraded `rolled`, which is not graded and so has no pass.
`total` is **always the raw roll total** and is `null` for every refusal, `engineUnavailable` and `noFormula` included; a legitimate rolled `0` answers `0` and never `null`.
An executed answer additionally carries `product`, `direction`, `comparison`, `target`, `margin`, `successes`, `cancelled` and `boughtDice`, projected from the shared runner's `data` without changing the raw total or outcome; `boughtDice` is the dice bought for the roll, `0` when none.
For sum checks, `successes` and `cancelled` are `null`; for an ungraded sum, `comparison`, `target`, and `margin` are `null`.
The public `cancelled` field counts cancelled successes in future count checks and is distinct from the runner's top-level `cancelled: true` dismissal sentinel, which answers a refusal and has no execution fields.
Every refusal omits the eight executed fields rather than supplying synthetic values.
The member never forces an outcome — it passes an empty trigger list explicitly — so the runner's forced-award divergence between the awarding value and the raw total is unreachable, and a later change that admits triggers cannot silently redefine a published field.
`diceGroups` and `covered` are **lists**, so their absence is `[]`; a `null` would force every caller to guard a length read.
The scalars are `null` for the opposite reason: their absence is meaningful, and `0` or `false` would be a confident wrong answer.

**An optional evaluation is validated before either pre-dispatch gate.**
After authorization, readiness, call-site, election and forwarded roll-decision gates, the member validates an optional `evaluation` before formula, dice-engine, prompt or runner work.
Absent or `undefined` evaluation receives complete shared defaults; a supplied evaluation, `null` included, must be a plain data record whose every level contains only the normalizer's declared keys, as data properties rather than accessors.
An `evaluation` inherited from the request's prototype chain below `Object.prototype` refuses `evaluationInvalid` without invoking an accessor, while a key present only on `Object.prototype` is ignored as absent.
A nested key whose own value is `undefined` is treated as omitted, so its default applies exactly as it does for a top-level `evaluation: undefined`.
Validation checks even inactive fields without coercing types, clamping numbers or replacing invalid enum values, then applies the shared normalizer only to valid partial records.
Expressions accept strings or finite numbers; the pool die is an integer at least 2, required is an integer from 0 through 20, additional-dice max is an integer from 1 through 20 and its `label` a string, and face values are `null` or integers from 1 through the effective die.
The standalone `compare` key remains the sole inclusive versus strict comparison choice: `exceed` is strict and every other legacy value meets the target.
For schemaVersion 1, `features.checkEvaluation` is a recursively frozen `{ version, modes, additionalDice }`, where each `modes` row is `{ product, direction, targetSources, interactive }`; a normalized evaluation is supported when a row matches its `product` and `direction`, lists its `target.source` in `targetSources`, and allows `interactive` when the request is interactive.
`version` versions that shape; activating a mode appends a row without changing it.
At version 1 the descriptor publishes five rows: `{ version: 1, modes: [{ product: 'sum', direction: 'over', targetSources: ['fixed'], interactive: true }, { product: 'sum', direction: 'over', targetSources: ['attribute'], interactive: true }, { product: 'sum', direction: 'under', targetSources: ['fixed', 'attribute'], interactive: true }, { product: 'count', direction: 'over', targetSources: ['fixed', 'attribute'], interactive: true }, { product: 'count', direction: 'under', targetSources: ['fixed', 'attribute'], interactive: true }], additionalDice: true }`, where `additionalDice: true` publishes that a count request may buy additional dice.
Malformed evaluation refuses `evaluationInvalid`; a valid combination absent from the capability rows refuses `evaluationUnsupported`, both before any rolling or prompting.
Sum-under and attribute-target requests are active on the rows above interactively too, through the shared roll prompt and a forwarded decision, and so are count requests.
An interactive count request opens the shared roll prompt in the `Modal` component, on the standalone overlay when no Fabricate window started it, showing the settled pool line and the successes needed; it posts the count Roll and grades against `pool.required`.
Every interactive request's prompt is subtitled with the resolved actor's name alone, because a request carries no recipe or tier for the `{actor} · {subject}` form a crafting prompt shows.
A forwarded count decision opens no prompt, and its bonus adds dice or moves the threshold as the pool's `modifierDestination` says, graded the same way.
An interactive or forwarded count request that carries Advantage or Disadvantage moves `poolDelta` by the check's `countDice`, the same rule a crafting or salvage count check honours, rather than refusing, and a non-interactive count request naming neither and buying no additional dice rolls its authored pool alone.
`additionalDice`, when present, is a non-negative integer honoured on a non-interactive request with a count evaluation whose additional dice are enabled; a non-zero value on any other evaluation refuses `notOffered`.
It buys that many dice under `resolution-modes/spec.md` § Additional Dice and spends them on the executing GM client, with the calling GM as the user, before the main roll.
Buying requires `callSite: 'gmAction'`: a non-zero value on a `broadcast` request refuses `additionalDiceRefused` with reason `broadcastCallSite` before any read, and a `broadcast` interactive request shows the prompt's additional-dice control as unavailable for that reason.
A non-zero value on an interactive request refuses `invalidRollDecision`; an interactive request buys through the prompt or a forwarded `rollDecision.additionalDice`, which is validated the same way and is the only additional-dice key the forwarded decision carries.
Macro payloads carry `null` for the crafting system, activity and subject.
A post-spend roll refusal answers `evaluationInvalid` with `messageData.boughtDice`, because the spend stands.
An interactive request for any non-interactive row, a forwarded decision included, refuses `evaluationUnsupported` before any prompt or roll.
A count request ignores `formula` (`noFormula` applies to sum only, through the shared active-check predicate) and grades exclusively against `pool.required`, ignoring any `dc` or target.
An unresolved or non-numeric pool `base` or `threshold` refuses `poolUnresolved` before any roll, and every other pool refusal — an invalid `die`, `explode`, `cancel`, or the settled pool itself — refuses `evaluationInvalid` before any Roll is constructed.
A rolled answer uses the `PassedCount`/`FailedCount` message keys with `{ label, total, required }`, and a zero pool answers `checkFailed` with `FailedZeroPool` and `{ label }` alone, with no Roll constructed.
On an attribute row the member ignores `dc`, always grades, and resolves the target against the resolved actor's `getRollData()` with the Foundry path mode and the evaluation's `baseAdjustment` (`resolution-modes/spec.md` § Check Target Resolution).
An unresolved or non-numeric target refuses `targetUnresolved`, and a multiplier at or below zero refuses `evaluationInvalid`, both after the formula and dice-engine gates and before any roll.
A `sum/under` fixed request without a finite `dc` also refuses `evaluationInvalid` rather than rolling ungraded.
On the advertised `sum/over/fixed` row the validated evaluation selects the mode and nothing more: the member still rolls `formula`, grades it against `dc` as the fixed target when `dc` is finite and otherwise answers ungraded, and compares through `compare`, so the executed `target` is that `dc`.
There `target.expression`, `target.adjustmentKind` and `target.baseAdjustment` are validated and then ignored: an evaluation whose `target.expression` differs from `dc` rolls against `dc`, and one sent without a finite `dc` rolls ungraded.
On an attribute row those same fields drive target resolution instead, and a `sum/under` fixed row grades `formula` under `dc`.
Every `pool` field stays validated and ignored on every sum row, inactive count-pool data included.

**Two pre-dispatch gates are required, not one.**
First a **post-shim usability test**, defined identically to `resolveActiveCraftingCheckFormula`'s — the retirement shim, then a trim, then an emptiness test — refusing `noFormula`.
Then a **dice-engine test**, refusing `engineUnavailable`.
Both are required because the shared evaluator reports "no engine" from **two** sites: a missing dice engine, and a formula the retirement shim empties with the dice engine fully present.
Without the first gate, a formula such as `@craftingmod` reaches the pass/fail runner and returns through its non-blocking free pass as a **pass with the DC ignored**.
That free pass remains reachable from a direct runner caller and is a known gap; this contract closes it at the published member by refusing in front of it.
`noFormula` is tested first because "you gave me nothing to roll" is the better answer than "this client cannot roll" when both are true; the order is safe in either direction, because with no dice engine the shim fails **open** and keeps the residue rather than emptying it.

**The runner's answer is discriminated by a four-step ladder, and the ladder is normative.**
First an additional-dice refusal (`additionalDiceRefused`), tested ahead of the dismissal because a refused choice or spend shares the dismissal's `cancelled: true` shape.
Then `cancelled === true`, the one fact true on both arms and at every `interactive` setting.
Then **strictly `value === null`**, never a falsy test, because a legitimate rolled `0` is falsy and a falsy test reports it as a failed roll.
Otherwise grade on the runner's own `outcome`.
The naive discriminator — a false `success` with a null value — is true of a throw, a dismissal and a cancel alike; derived, it reports a broken formula as "the GM declined", and the companion silently does nothing forever with nothing in the console.

`allowAdvantage` is computed over the **usable subset** of the supplied formulas, with the same first-group proof the crafting and salvage producers use, and is all-or-nothing across it: offering Advantage only some rolls could honour would be a lie about the rest of the batch, and denying it because of a formula that can never roll would be a lie about the ones that can.
It stays a boolean, as every other published shape does, and the schema version and authorization order are unchanged.
A batch with **no** usable formula answers `nothingToDecide` with `success: true`, a null decision and an empty `covered`, and opens no dialog — "there is nothing to prompt about" is a correct answer, not a failure.
The bulk prompt's item count is the caller's **whole batch**, not the usable subset, matching the shipped bulk-salvage prompt.

The display label is defaulted to a **localized activity noun**, because the shared flavor template appends the literal word "check" with no guard and an omitted label would post "undefined check" to a GM's chat log.
**The default is an activity noun and MUST NOT itself end in the word "check"**, or the flavor renders a doubled "check check"; a translation of it is bound by the same rule.

**The published member INHERITS every safety behaviour of the shared roll path and exposes no request key that turns any of them off**: the retired-placeholder shim, the `Roll.validate` situational-bonus net, the suppression of Foundry's own roll resolver, chat failures logged and swallowed rather than thrown, and the client's own default roll mode read through the shared reader rather than taken as an argument.
An opt-out for any of these would let a companion reach a throwing dice-engine call through a member that may not throw.
The suppression of Foundry's roll resolver is **inherited, not restored**: a GM configured for manual or physical-dice fulfilment still does not type their die result here.
What this capability restores is a **different** dialog — Fabricate's own roll prompt, which reports its own dismissal so the caller can abort with zero mutation, where Foundry's dice resolver fulfils a closed dialog with a random face indistinguishable from a typed one.

## The Call-Site Rule

A second shared rule exists **once**, beside the authorization preamble and deliberately separate from it, because it answers a different question: the preamble asks WHO is calling, this asks WHERE FROM.
It is sited **after** readiness, because it is request validation.
It binds every member that declares a call site — `rollActorCheck`, `resolveBulkCheckDecision`, `awardComponents`, `creditCurrency`, `consumePooledHoldings` and `rollSystemCheck` — and it exists as **one** implementation, sited in the Foundry-free contract module beside the published `callSites` vocabulary rather than inside any one member's module.
A member carrying its own copy would be free to drift on exactly the question a write may not be wrong about.

`callSite` is **required and has no default**.
Nothing in the request or the environment distinguishes a GM's deliberate click from a synced tick that fires on every connected client, so a default would be a coin flip rather than a bad inference.
`gmAction` declares a single-client, user-initiated GM action and is gated on `isGM` alone: there is no duplicate-execution risk, and requiring election would lock out the assistant GMs the surface already admits.
`broadcast` declares a handler that fires on every connected client and is additionally gated on the elected executor.
`invalidCallSite` covers **both** a missing and an unrecognised declaration, because "not declared" is wrong for the second.
`ownerAction` declares a local user gesture on the caller's own client, never a replicated-hook handler, and only `rollSystemCheck` accepts it.
Every other call-site member answers `invalidCallSite` for it, through the shared gate, which admits `ownerAction` only for a member that opts in.
On `rollSystemCheck` a non-GM declaring `gmAction` or `broadcast` answers `gmOnly`:

| Caller | `gmAction` | `broadcast` | `ownerAction` |
|:-------|:-----------|:------------|:--------------|
| GM | allowed | allowed on the elected executor | allowed |
| Non-GM owner | `gmOnly` | `gmOnly` | allowed |

The accepted values are **published on the descriptor** as `companion.callSites`, on the same rule that publishes `companion.outcomes`: a caller reads a symbol rather than writing a bare string.
The rule binds harder here than there, because `callSite` is the contract's one required, no-default, refused-on-mismatch input, so `invalidCallSite` is the entirety of a typo's feedback and a documented worked example that instructs an author to hand-write the literal is the surface that produces the typo.

The refusal **is** the enforcement.
The shipped internal `caller` discriminator is required of an internal call site, so a forgetful one is caught by Fabricate's own tests; `callSite` is required of an **external** caller on a member that may never throw, which is why an unrecognised value is a first-class outcome rather than a thrown error.

## The Outcome Vocabulary Added By The Standalone Check Roll

The Standalone Check Roll adds exactly these outcomes: `checkPassed`, `checkFailed`, `rolled`, `rollFailed`, `cancelled`, `engineUnavailable`, `noFormula`, `invalidCallSite`, `notElected`, `invalidRollDecision`, `evaluationInvalid`, `evaluationUnsupported`, `poolUnresolved`, `targetUnresolved`, `additionalDiceRefused`, `decided`, and `nothingToDecide`.
`additionalDiceRefused` is a `success: false` refusal answered before any main roll with no executed fields; its `messageData` is `{ label, reason, actor, resource, n, limit, available }`, `reason` one of `ADDITIONAL_DICE_REFUSALS`, and its message is that reason's own sentence for the authored resource name and source.
`targetUnresolved` answers an attribute target Fabricate could not read as a number from the actor, with the message "{label} check could not read a number for its target from this character."
`poolUnresolved` answers a count's `pool.base` or `pool.threshold` Fabricate could not read as a number from the actor, with the message "{label} check could not read a number for its dice pool from this character."
A graded sum answer against a resolved target — `sum/over/attribute`, or `sum/under` with either source — keeps the `checkPassed`/`checkFailed` outcome but reports through the auxiliary `FABRICATE.Check.Roll.PassedTarget`/`FailedTarget` message keys with `{ label, total, target }`, where `target` is the runner's executed `data.target` and never the request `dc`; only `sum/over/fixed` keeps `Passed`/`Failed` with `{ dc }`.
Those two keys sit on `CHECK_ROLL_MESSAGE_KEYS` as auxiliary message keys selected by the graded result, and are not outcomes.
Of these, `checkPassed`, `checkFailed`, `rolled`, `decided` and `nothingToDecide` answer `success: true`: a check that **rolled** answered the question whichever way it landed, and the caller reads `outcome` to learn what happened rather than the boolean.

`checkPassed` and `checkFailed` carry their prefix deliberately.
A bare `failed` answering `success: true` is a trap, because `success: false` already means "failed" generically across the whole contract; the prefix says **the check** failed, not **the call**.

`invalidRollDecision` exists because a pre-resolved roll decision supplied alongside a non-interactive roll is **silently discarded** by the shared evaluator, which consults one only on its interactive path.
The caller's bonus, Advantage and roll mode would otherwise all vanish with no error while the base formula rolled, so the decision is **refused** rather than dropped.
A non-zero top-level `additionalDice` on an interactive request is refused the same way, because there the prompt or the forwarded decision chooses and the top-level count would be discarded.

## The Award Members

Fabricate publishes two `stable` members that place value on an actor.
`awardComponents({ actorId, callSite, systemId, awards })` places one or more components on an actor's sheet and answers `{ success, awarded, placements, outcome, message }`.
`creditCurrency({ actorId, callSite, unitId, amount })` credits one denomination of the world coin ladder to an actor and answers `{ success, credited, outcome, message }`.

Both request key sets are **closed**, including the nested `awards[i]` set, which is exactly `componentId` and `quantity`.
No caller-supplied bag is spread into any collaborator, seam or item payload: a spread would put caller-controlled arbitrary keys onto a created Foundry document, which is itself a leading cause of a create the client silently drops.
`awards` holds at most 64 entries, because every entry is a document write and an unbounded list is an unbounded write batch driven by an external caller; the bound starts small because widening what a member accepts is free under the compatibility promise while narrowing it is a version bump.
`systemId` is declared once per call rather than per entry, and every entry resolves within it, so a mixed-system award is two calls.
That is a rule about the **award's** request shape and not about every member: the pooled holdings members resolve a system **per cost entry**, because a downtime stage's requirements are mixed-system by construction and splitting one stage into one call per crafting system would make the caller compose the all-or-nothing guarantee itself.
Per-entry resolution has to REPORT an unresolved ambiguity rather than settle it, because the candidate systems resolve DIFFERENT DOCUMENT SETS: the owned-item matcher is system-scoped through the durable identity roles map, so which member system answers decides which of an actor's documents the consume will find and debit.
A name — or, since the `1.30.0` migration re-keyed each real entity to ONE world id, an ID — matching in two systems answers `ambiguous` on the read, and a system a cost names that does not exist is a **row-level** `systemNotFound` on the consume where the award answers it at call level.
The earlier justification, that "a component id is not unique across crafting systems", is RETRACTED: that migration made the id unique per real entity and shared across the systems that carry it, which makes the obligation MORE reachable rather than less.

**Both award members target WORLD actors, and cannot address an unlinked token actor.**
Every actor-targeted member resolves `actorId` against the world actor collection through the shared resolver named above, never against a token, a token id or a uuid.
An unlinked token's synthetic actor carries its **base actor's id**, so no `actorId` can name one — and not because Fabricate declines to look: every unlinked token created from one base actor shares that id, so an `actorId` could not tell two synthetic actors apart even in principle, and widening the resolver could not fix it.
A caller that passes such an id therefore addresses the **world prototype** and receives `success: true`.
For these two members alone among the actor-targeted set the consequence is that the value lands where the player will never see it, which is why the resolver's limit is restated with them.
The published remedies are: **link the token, or do not use these members for it.**
Foundry does publish a handle for a synthetic actor — `fromUuid("Scene.<id>.Token.<id>.Actor.<baseActorId>")` — so this is Fabricate's deliberate `actorId`-not-uuid convention rather than a Foundry gap, and it is the shape any future widening would take.

**A write seam is judged by its RETURN VALUE.**
Neither member reports an amount it did not observe.
A Foundry document create can resolve with fewer documents than requested, or with none, carrying no error and raising no notification; an update whose path is not in the target's data model is discarded just as quietly; and a currency spender may report success for a write it never observed.
Both members therefore derive every reported amount from what the write itself returned, and — on a spend strategy whose own answer carries no information — from a balance read taken before and after.
**A reported `placed` or `credited` is an observation, never a restatement of the request.**

**Neither award member is idempotent, and the caller owns not double-awarding.**
An award has no natural key: awarding 3 hides twice is legitimately 6 hides, and crediting 50 gp twice is legitimately 100 gp.
`grantRecipeKnowledge` is idempotent only because the learned map is its own key, and no equivalent state exists here.
Fabricate will not add an idempotency key: a per-actor ledger of caller-supplied award ids is a new persisted shape with unbounded growth and no restore semantics, and a partial guarantee is more dangerous than a published non-guarantee because it invites a caller to stop defending itself.
The companion effect marker is operation evidence, not an award idempotency key: it is one Fabricate-owned slot per document, keyed by operation, effect and subwrite id rather than a caller-supplied award id.
It is overwritten, never accumulated, and `awardComponents` and `creditCurrency` never read it.
Neither member gains an idempotency guarantee.
Knowledge grants carry no marker; their learned map remains their own key.
The recommended caller discipline is a **claim recorded in front of the irreversible act**, not a guard inside it, and Fabricate cannot supply that claim because it does not own the activity the award settles.

The election gate is a mitigation rather than a lock, and its strength is stated exactly.
It removes the **steady-state** multi-client duplication class, but the activity flag it reads is client-local and maintained by a broadcast, so immediately after a higher-role GM joins there is a window in which two clients both consider themselves elected.
Two concurrent awards of the same component to the same actor may also produce two documents rather than one stack, because the matcher reads the actor's items at call time and there is no lease.
Where two concurrent awards do land on one stack the loss is arithmetic rather than structural: each reads the stored count and writes that count plus its own quantity, so one update overwrites the other while **both** answers report their full `placed`.

**Retry is safe for an enumerated ZERO-MUTATION SET, and for nothing else.**
`success` is not the axis, and neither is a zero amount, so each member publishes by name the set of outcomes Fabricate declares to have mutated nothing.
`awardComponents` declares `gmOnly`, `noActor`, `notReady`, `invalidCallSite`, `notElected`, `invalidAwards`, `systemNotFound` and **`awardFailed`**.
`creditCurrency` declares `gmOnly`, `noActor`, `notReady`, `invalidCallSite`, `notElected`, `invalidAmount`, `ladderEmpty`, `ladderInvalid`, `unitNotFound` and **`creditNotConfigured`**.
Every other outcome — including `partiallyAwarded`, `creditFailed` and `creditUnavailable` — may have moved value, and retrying one double-awards.

The asymmetry between the two failure tokens is why the sets are published separately from the scalars.
`awardFailed` is inside its set because that member runs no third-party code: every one of its failures is a refusal taken before any write, a create that returned no document, a stack write whose own return said Foundry accepted no change, or a server-side rejection — each an **observed non-write**.
`creditFailed` is outside its set because under two of the three spend strategies the mechanism is code Fabricate does not own, so a mechanism that wrote and then reported failure is a possibility Fabricate cannot rule out.

**Both award members require a `callSite`, where `grantRecipeKnowledge` does not.**
An award is a write with no absorbing repeat, so the election gate is the one structural mitigation Fabricate provides against a synced handler awarding N times.
`grantRecipeKnowledge` needs none, because N grants of one recipe are one write and N−1 `alreadyKnown` no-ops.
The asymmetry is stated positively so a companion author who notices only that one write member takes a `callSite` and another does not cannot infer that the field is optional decoration.

**`awardComponents`' answer expresses partial success structurally.**
`placements` is a list of `{ index, componentId, requested, placed, stacked, outcome, message }` in the caller's own order with `placements[i].index === i`, and `componentId` and `requested` echo the caller's entry verbatim, so the map-back does not depend on the caller having kept its own array.
It holds **exactly one entry per requested award whenever anything was attempted**, including for `awardFailed`, and is `[]` for every pre-attempt refusal.
That pair is the distinction between *everything was attempted and nothing landed* and *nothing was attempted*, and neither half carries it alone.
`stacked` is `true` when the member added to an existing item, `false` for a successful create, and `null` for an entry that placed nothing; it is published because it is the fact the resolver was published to enable, and a caller writing an append-only log needs "added 3 to an existing stack" to read differently from "created a new item".

`awarded` is the **sum of `placements[].placed`**, computed by the member from its own record and never supplied by a caller, because a caller-supplied total could disagree with the placements it accompanies and a reader would have no way to know which was right.
It is `null` for every pre-attempt refusal and `0` for `awardFailed`.
**Read that beside `creditCurrency`'s `credited`, which is `0` for the same refusal class, and the two are not inconsistent:** `awarded` is a sum over `placements[]`, so an empty attempt record makes the sum vacuous rather than zero, while `credited` has no companion structure to be vacuous over and falls to the provability rule alone.

Every entry carries its own `message`, a localization key from this member's own table, because the whole purpose of `placements` is that a caller records each entry and without a key it would have to compose free text from `outcome`.
Every **entry-level** key interpolates nothing: the entry already carries `componentId` and `requested`, so a placeholder would only put literal braces in front of a GM.
The answer is **deep-frozen** — the result, the array, and every entry.

**The award loop accumulates and does not abort.**
A failing entry does not stop the entries after it.
The currency deduction bounds loss by stopping and the currency refund bounds stranding by continuing; an award is a give, so stopping compounds nothing and withholds value the GM authorised.
Accumulating is also what makes one placement per requested entry an invariant rather than a range.

**`awardComponents` validates every quantity as a whole number.**
A `quantity` must be a positive safe integer, or a numeric string naming one.
`0`, a negative, a fraction, a non-finite value, a boolean, an array, a missing value and anything above the safe-integer range each refuse that entry with `invalidQuantity` and place nothing.
This is required rather than defensive: the underlying stacking seam coerces a non-finite or non-positive quantity to **one** on its stack path while writing a fraction verbatim on its create path, so an unvalidated request awards a quantity nobody asked for.

**`awardComponents` refuses a multi-unit award the world cannot express, and never invents a count.**
Fabricate writes the requested quantity into the item payload and then **reads back what it wrote**.
When the stored value is not the requested one — because the item schema carries no field at the configured stack-quantity path, or because the configured path resolves an object rather than a count — a request for more than one unit refuses that entry with `multiUnitUnsupported` and places nothing, rather than creating a single item and reporting N.
A request for exactly one unit succeeds, and a second single-unit request for the same component creates a second document rather than inventing a count on the first.

Two causes reach this outcome and their remedies differ, so the published guidance names both.
A game system whose item schema genuinely carries no quantity field is a real capability limit.
A **wrong GM-configured stack-quantity path** is a misconfiguration Fabricate already diagnoses through its own stack-quantity advisory, and a companion whose world hits that cause must **not** respond by looping single awards: that produces N loose documents that will never stack, which is the duplicate-versus-stack failure these members exist to prevent.

**`awardComponents` resolves its stack targets through the published resolver and nowhere else.**
It resolves matches through `getCraftingEngine().findComponentItems` — the member published for exactly this — so what an award stacks onto and what salvage consumes can never disagree.
The stack write itself is this member's own; the shared create-or-stack seam is consumed as the **create** primitive alone.

That resolver applies the list-aware different-component veto on its durable-identity branch, and falls back to a **case-sensitive exact-name** match with no veto **whenever no owned item resolved to the component by durable identity**.
The fallback is therefore not a legacy edge: a fully stamped component whose actor happens to hold an *unstamped* item of the same name reaches it, which in an unmigrated world is the ordinary case rather than the exception.
The companion award inherits both branches rather than growing a second matcher, and it differs on that second branch from the **gathering** award, whose rules are specified under "Award Item Stacking" in `gathering-and-harvesting/spec.md` and whose own fallback is shared raw source references rather than a name match at all.

**Both pooled holdings members inherit that same resolver, and therefore that same name fallback and its telemetry.**
They MUST: a pooled read predicts what a pooled consume will take, and a consume matches what salvage and bulk destroy match, so a read on one matcher and a write on another is precisely the gate that lies.
A pooled consume can therefore emit name-only-match telemetry, and so can a pooled read — the report is deduped per session on `(systemId, definition, item name)`, so a companion polling every stage cannot inflate it.
**What the read MUST NOT do is resolve the caller's own cost NAME through the reporting tier.**
A cost's `name` is resolved to a crafting-system **definition** through the definition index's silent primitive, never through `componentNameMatch`'s warn-once reporter.
The distinction is between an owned item resolving to a definition — the deprecated fallback the telemetry measures — and an authored requirement's spelling resolving to a definition, which is this member's own lookup and no part of what that telemetry counts.
Reporting the second would corrupt the very measurement that justifies removing the first, with a signal whose magnitude is a companion's naming convention and its polling interval.

The member calls the resolver **only after** its own component resolution has succeeded, which is what makes the carve-out's two throw conditions unreachable from a member that may not throw.
**Within one call, two entries naming the same component stack onto one item wherever the world can express a stack count**: the member carries forward what it has already placed rather than depending on the actor's item collection having caught up.
Where the world cannot express a count the second entry creates a second document instead, so nothing is invented and nothing is refused.

**`creditCurrency` has no partial success and answers a three-valued `credited`.**
It publishes no per-part shape, because the spender interface answers one boolean.
It makes no atomicity claim about Foundry: one strategy performs a single batched actor update, one delegates to a game system adapter's own item mutation, and one runs GM-authored macro code.

Four outcomes carry three values of `credited`, and nobody should mint a fourth.
It is **the amount** for `credited`; **`0` for `creditNotConfigured` and for every refusal taken before any mechanism ran**; and **`null` for both `creditFailed` and `creditUnavailable`**.
So `0` means *provably zero* and `null` means *Fabricate cannot say*, exactly as `affordable: null` already separates "this actor is short" from "this question could not be answered", with `outcome` carrying the rest.
Reporting `0` for `creditFailed` would state a third party's word as Fabricate's own proof.

`creditNotConfigured` names a world whose currency configuration cannot express the credit and where **nothing was written**, and it is the GM's to fix.
Its producers are: no spender for the configured spend strategy, a spender with no refund method, no `increment` macro configured — which is a documented-normal state, because `increment` is one of two optional keys among the (now four) macro keys, `balance` being the other, while `canAfford` and `decrement` are required by validation — an `increment` uuid naming nothing runnable, a configured actor path Foundry discarded, a configured actor path holding a value that is not a number, and a pre-write balance read that failed or threw before any mechanism was invoked.
Collapsing it into `creditFailed` would report a misconfiguration as a domain answer; collapsing it into `creditUnavailable` would tell a log that something may have landed when nothing possibly could.

**`creditCurrency` resolves its denomination through the same resolution as `checkAffordability`.**
One shared resolution answers both members, so the check and the credit cannot disagree about what a unit is.
The four ladder refusals `invalidAmount`, `ladderEmpty`, `ladderInvalid` and `unitNotFound` are reused **by token**, each member answering with its own message key, because a fifth spelling of "no such unit" would be new vocabulary for an identical fact while a failed credit must not report itself in the words of a failed check.
`creditCurrency` **requires a positive safe-integer amount rather than truncating one**, because a truncated amount is a different amount and because the credit's own arithmetic stops being exact beyond the safe-integer range; a numeric string naming such an amount is accepted.
`checkAffordability` continues to accept a fraction and is deliberately **not** harmonised with it, because narrowing what a published member accepts is a `schemaVersion` bump.

**Neither award member takes a provenance label in v1, and neither publishes an item handle.**
Nothing persists a provenance label, and a field a caller fills that nothing reads is worse than its absence.
A companion re-derives an item handle through the published `findComponentItems`, and a handle published before its form is settled cannot be withdrawn.
Either member may gain either later without a version bump, on the compatibility promise's asymmetry.

## The Outcome Vocabulary Added By The Award Members

The award members add exactly these outcomes: `awarded`, `partiallyAwarded`, `awardFailed`, `componentNotFound`, `invalidQuantity`, `multiUnitUnsupported`, `invalidAwards`, `credited`, `creditFailed`, `creditUnavailable`, and `creditNotConfigured`.
Of these, `awarded`, `partiallyAwarded` and `credited` answer `success: true`.
An award is an **act** rather than a question, so an award that landed nothing answers `success: false`, where `notAffordable` — a question answered *no* — answers `success: true`.

`componentNotFound`, `invalidQuantity` and `multiUnitUnsupported` are **entry-level only** and can never be a call-level `outcome`; `awarded` and `awardFailed` are answered at both levels.
The split is declared as data a test can read rather than as prose a reviewer remembers, because the contract's own rule that every declared outcome must be answerable by some member forces the three entry-only tokens into a member's key table, where a reader would otherwise take them for call-level answers.
A second word for the concept `awarded` already names was rejected at the entry level, because a caller would then have to branch on both.

They also reuse the already-declared `systemNotFound`, `unitNotFound`, `invalidAmount`, `ladderEmpty`, `ladderInvalid`, `invalidCallSite` and `notElected`, and the shared `gmOnly`, `noActor` and `notReady`.

## The Pooled Holdings Members

Fabricate publishes two `stable` members that answer about a **set** of actors' combined holdings.
`readPooledHoldings({ actorUuids, costs })` answers `{ success, actorUuids, readings, outcome, message }` and **writes nothing**.
`consumePooledHoldings({ actorUuids, callSite, costs })` takes those costs and answers `{ success, actorUuids, consumed, ledger, outcome, message }`.

**POOLED HOLDINGS** is the bound term for one answer over a combined supply, and it is deliberately not **BULK**, which names many subjects settled serially.
Bulk salvage salvages N components one after another and reports N results; a pooled read produces ONE number about a party.

### The Read Is Not A Reservation

The read is exact **at read time** and holds nothing.
Nothing prevents an item being sold, dropped, traded or consumed between a read and a consume, and no lease, claim or reservation is taken by either member.
A caller that must not overdraw MUST call the consume and read **its** refusal, rather than treating a `sufficient` it read a moment ago as a promise about a later write.
This is required to be stated rather than left to be inferred, because the pair is designed to be called one after the other and the intervening gap is exactly where a caller assumes a guarantee that was never offered.

Fabricate will not add a reservation to close it.
A lease over another module's actors is a persisted shape with an expiry policy, a release path and a failure mode in which a crashed companion leaves a party's inventory locked — and a partial guarantee here is more dangerous than a published non-guarantee, on the same reasoning that refused an award idempotency key.

### `null` Means Cannot See, `0` Means Provably None

The shipped `creditCurrency` rule binds here unchanged, and neither member may collapse the two.
A component nobody in the set is carrying answers `available: 0`, which is a confident answer: the matcher ran on every actor and nothing resolved.
A currency cost answers `available: null` where the world cannot be read at all — an empty coin ladder, an invalid profile, a `macro` world with no `balance` macro, or a set containing one actor whose purse could not be read.
A pool containing one unreadable actor is UNREADABLE rather than partial, because a sum over a subset is a number about a different group than the caller asked about and is always too SMALL, so a gate built on it would refuse parties that can pay while looking authoritative.

`sufficient` is DERIVED from `available` against `requested` and is `null` wherever `available` is, so *the pool is short* and *the pool could not be read* never collapse into the same confident `false`.
A TOOL is the single exception: it answers a `state` from the shipped Required Tool Display State vocabulary and no `available`, and its `sufficient` is `state === 'present'` and nothing else.
That vocabulary is display-only in its own home and never relaxes the start-attempt tool gate, so a `sufficient` derived from the state token alone would admit a `damaged` tool the shipped gate refuses.

`balanceNotConfigured` is a **reading-level** outcome and never a call-level one, and that placement IS its behaviour: one axis Fabricate cannot answer MUST NOT cost the caller the axes it can.

Under the `macro` strategy a non-GM's currency reading is `available: null` with `balanceNotConfigured`, and no `balance` macro runs, because a player's client may not run the GM's macro.

### Names Or Ids In On The Read, Ids Only In On The Consume

The read accepts a human-written `name` on the component, currency and tool axes and answers the canonical `systemId`, `componentId` and `unitId` that name resolved to.
A tag cost names its tag and its system in `tag` and `systemId`, and the read accepts a name or an id in each, answering the canonical `tag` and `systemId`.
**It MUST also accept, in that same `name` field, the ids it hands back**, on every named axis and in one tier order: an exact id wins outright, and only a value matching no id falls through to the folded name tier.
The read publishes ids, so a read that refused to accept one would be answering a different question on the way back in — a companion that caches a reading and later refreshes it would have to return to the authored name it had already replaced.
The consume accepts those resolved ids and MUST NOT resolve a name at all, so a consume naming a system by its name answers `systemNotFound` and a tag by its name answers `tagNotFound`.
The reason is the promise tier: Fabricate's owned-item name matcher is case-SENSITIVE and deprecated, and no `stable` promise authorising a **delete** may be built on top of a tier that is scheduled for removal.

**A name Fabricate PRINTED is a name Fabricate ACCEPTS.**
That is a correctness property rather than a convenience, and it is what the currency axis had been failing: a unit resolved by exact `id` only, so a caller authoring requirements the way a person writes them could name a component and a tool but never a coin.
A coin therefore resolves in two tiers, and the order is load-bearing.
An exact `id` match wins outright, so a caller already holding Fabricate's internal ids is byte-identically unaffected and an unrelated label edit cannot redirect a working caller — the same durable-identity-beats-display-name precedence the component matcher already applies.
Otherwise every name folds into ONE case-insensitive tier in which abbreviation and label rank LEVEL, because the display-name derivation renders whichever of the two is present and a caller holding a printed string cannot know which field it came from; ranking them would settle a genuine collision by a coin flip that looks authoritative.

**Ambiguity is REPORTED and never resolved silently, on every axis.**
A cost name matching a component in more than one crafting system, or a coin name answering to more than one unit, sets `ambiguous: true` on that reading and resolves to the first in order.
`ambiguous` is a strict boolean rather than a nullable one: `false` is a true statement about every reading that resolved, and about every refusal too.
It is required because the caller is liable to CONSUME by the id the read handed back, so a quietly chosen system is a quietly chosen set of documents and a quietly chosen coin is a quietly chosen debit.
An ID-KEYED reading may now be ambiguous where it previously could not be: before the `1.30.0` migration one real entity authored in two crafting systems carried two DIFFERENT ids, so the id tier could only ever answer in one of them; the migration re-keys both in-system records to one world id, so the same read now answers in every member system.

### The Consume Takes Components First And Coin Last

The order is normative, and it follows from which leg has a reliable inverse rather than from a preference.

A deleted component HAS an exact inverse: the document is snapshotted with `toObject()` before the delete and re-created with `{ keepId: true, keepEmbeddedIds: true }`, so the `_id` — and therefore the UUID — is retained, embedded documents keep their own ids, and flags, system data and active effects return verbatim.
A partial take needs no snapshot at all, because the inverse of a decrement is restoring the count, and the restore writes the value the plan recorded BEFORE the take rather than an increment a concurrent change could compound.
The component-award primitive is deliberately NOT reached for, because it rebuilds from the component template and is therefore lossy.

Currency is the leg whose inverse may be ABSENT or LOSSY: under `macro` the `increment` macro is explicitly optional, under the pf2e inventory provider a give-back creates treasure Items, and under `actorProperty` it lands in the unit's own denomination rather than the base unit that was debited.
Component costs are planned first, tag costs draw only from the stock the component costs leave, and coin is taken last.
The read computes each tag reading over the stock the request's component costs leave, so the read predicts the consume.
A later tag cost in one consume draws only from what the earlier ones left, so no stack pays twice.
A short plan takes nothing: a component or tag cost the pool cannot meet leaves its stock to the costs after it, so only that cost's own row answers `insufficient`.
A read does not take one tag reading's stock from another, so overlapping tag costs are judged by the consume alone.
The tag draw order is actor order, then item order: arbitrary but deterministic.

So the recoverable leg is taken first, the unrecoverable leg last, and **a currency cost is REFUSED UP FRONT** — `creditNotConfigured`, before the pool is read and before any component is written — in a world that has published no way to give coin back at all.
That refusal reads world configuration alone, so taking it before the pool is read is required and not merely tidy: an intended zero-effect refusal must not first fire a GM's `balance` macro once per actor.

**Three residues of the restore are ACCEPTED and are declared rather than hidden.**
A restore fires `createItem` per document, because `noHook` gates only the pre-hook, so Fabricate's own fragment-discovery and recipe-learning hooks can fire on an undo.
The restored document is also a NEW JS object, so a third-party module holding an `Item` reference across the take holds a stale one even though the UUID resolves.
`_stats.modifiedTime` and `lastModifiedBy` are refreshed, and `createdTime` is NOT preserved: Foundry's server-side stats tagging (`ServerDocumentMixin#_tagStats`, reached from `_initializeSource` on a creation) sets `createdTime` to that write's own timestamp whenever the write is a creation, and a `keepId` restore IS a creation, so the original document's age does not survive it (verified on 14.365; 13.350 carries the identical doc-string on `DocumentStatsField.managedFields` but its server source was not read, so this is strong inference rather than proof on that version).
And on an UNLINKED TOKEN ACTOR, the restore promotes an inherited item to a delta-managed one: before the take, an unmodified item on the token is INHERITED from the base actor, the delete writes a tombstone, and the `keepId` re-create lands as a managed record on the token's own delta.
The uuid, `_id`, effect ids, flags and system data are all identical, so nothing a companion can observe changes, but the item no longer tracks later edits to the base actor — and only core's own `EmbeddedCollectionDelta#restoreDocuments` re-links it, which is not a route a module can reasonably use here.

### All-Or-Nothing, And The Zero-Mutation Set

A shortfall anywhere refuses everywhere.
One cost the pool cannot cover refuses the WHOLE call as `insufficient` before anything is written, with every ledger row reporting `attempted: false`, because a partly-paid downtime cost is worse than an unpaid one.

The consume's zero-mutation set is `gmOnly`, `noActor`, `notReady`, `invalidCallSite`, `notElected`, `invalidActorUuids`, `invalidCosts` and `creditNotConfigured`.
`insufficient` is excluded too: the pre-check's shortfall writes nothing, but a pool that moves between the pre-check and the currency settle answers `insufficient` after the earlier costs were written, with those earlier rows reading `attempted: true` and the shortfall row `attempted: false`.
**`consumeFailed` is deliberately EXCLUDED**, and a give-back that itself failed is the reason.
Some `consumeFailed` answers wrote nothing — a cost naming a system or component that does not resolve is refused in the pre-check — and some wrote and could not fully un-write, and the outcome token alone cannot carry that distinction.

The **ledger** carries it, and the discrimination is four-way rather than two-way:
`consumed === null` with an empty `ledger` means the request was refused before any cost was priced;
`consumed === 0` with every row `attempted: false` means the pool was priced and the call refused, and nothing was written;
`consumed === 0` with some row `attempted: true` means writes were issued and every one was given back;
and `consumed > 0` beside `consumeFailed` or `insufficient` means the give-back did NOT fully complete, that much is still gone, and each row's `takes` name from whom.
`attempted` is DERIVED from the row's own outcome and `consumed` is SUMMED from the rows, which are themselves summed from their takes, so no two published figures can disagree.
A row whose whole component bucket failed before the give-back reports its FULL planned allocation rather than the part that was written, which over-states on the safe side: a caller deciding whether to make a player whole again is better served by a number that cannot be too small.

The published refusal message for `consumeFailed` MUST NOT assert that everything taken was put back.
It states that a give-back was attempted and directs the reader to the ledger, because the fourth case above is exactly the case in which the reassuring wording would be false.

### An Unreadable Pool Refuses The Consume Outright

`balanceNotConfigured`, `ladderEmpty` and `ladderInvalid` are declared by the READ and have **no token in the consume's key table**, and the asymmetry is deliberate.
A read can report one unreadable cost and answer every other; a take that cannot see what a party is carrying MUST NOT take from them at all.
So a consume in that world refuses at CALL level as `consumeFailed` with every row reporting `notAttempted` and nothing written, and a caller that needs the cause calls the read, which names it on the currency reading itself.
Minting a row token for it would publish a word the contract does not declare, and borrowing `unitNotFound` for a broken ladder would send a GM looking for a unit that is spelled perfectly well.

### Denominations Are Not Reconciled Between `requested` And `consumed`

A currency row's `requested` echoes the CALLER'S OWN unit, because every per-entry answer promises a faithful echo a caller can map back onto the request it wrote.
Its `takes` — and therefore its `consumed` — are in the ladder's TERMINAL BASE UNIT, because that is the only denomination in which a debit split across several payers is exact.
So on a `gp → sp → cp` ladder a 2 gp cost answers `requested: 2` beside `consumed: 200`, and the two are NOT reconciled.

Both alternatives were considered and both are refused.
Expressing a payer's share back in the caller's unit makes it fractional, and a three-way split of one unit does not sum back to one in floating point, so the ledger would stop adding up.
Collapsing the lines into a single whole-cost take discards the per-actor attribution the ledger exists to provide.
A coin count is exact; a converted one is not.

The READ does not carry this seam: its `available` is converted back into the caller's own unit and FLOORED, because a pool holding three and a half gold pieces cannot pay four, and because deriving `sufficient` from two different denominations would err PERMISSIVE — the one direction a gate may never err in.

### The Consume Is Not Idempotent

Exactly the award members' position, for exactly their reason.
There is no natural key for Fabricate to absorb a repeat with: taking three hides twice is legitimately six hides gone, and nothing readable distinguishes a duplicated call from a second, intended one.
No idempotency key will be added, on the reasoning already recorded for the awards.
The `callSite` election removes the steady-state multi-client duplication class and is **not a lease**; not double-consuming is the caller's own obligation, discharged by recording a claim in front of the irreversible act rather than by a guard inside it.

### Bounds

`actorUuids` holds at most **32** actors and `costs` at most **32** entries.
Both are bounded LOWER than the award's 64 because the work these members do is the PRODUCT of the two rather than either one: every cost is scanned across every actor, and the consume then issues one batched write per actor that paid.
Each refusal string interpolates its own bound as `max` rather than restating the number.
Widening a published bound is free under the compatibility promise and narrowing one is a `schemaVersion` bump, so the bounds start where the cheap direction stays available.

### Which Axes Each Member Serves

The declared cost axes are `component`, `currency`, `tool` and `tag`.
The read serves all four; the consume serves `component`, `tag` and `currency`, and a `tool` cost on the consume answers `costTypeUnsupported` because tool WEAR is out of scope rather than because `tool` is not an axis.
`essence` is an axis this domain names that NO pooled member serves, and it answers `costTypeUnsupported` on both.
A tag cost is `{ type: 'tag', tag, systemId, quantity }`, and the read's tag key set is closed to exactly those four keys.
Every reading and every ledger row echoes a `tag`, which is `null` on every other axis.
A system's tag ids are its `itemTags`, or its legacy `tags` alias where it has no `itemTags`.
A stack carries a tag when its own `flags.fabricate.tags` holds that id, or when the stack is one of that system's components whose `tags` hold it.
A stack is one of a component's when `findComponentItems` answers it: by identity, else by an exact, case-sensitive name, and never by a case-insensitive name, because a tag cost deletes.
A tag that names no tag id of the system, a system whose tags are switched off (`enableTags` or `features.enableTags` is `false`), or a system that does not resolve on the read, answers `tagNotFound`.
A string naming no axis at all answers `invalidCostType`, and the two refusals MUST stay distinct: the difference is *not yet* against *you mistyped*, and collapsing them sends an author hunting for a spelling mistake that is not there.

## The Outcome Vocabulary Added By The Pooled Members

The pooled members add exactly these outcomes: `read`, `readFailed`, `consumed`, `consumeFailed`, `insufficient`, `notAttempted`, `balanceNotConfigured`, `toolNotFound`, `tagNotFound`, `invalidCostType`, `costTypeUnsupported`, `invalidCosts`, and `invalidActorUuids`.
Of these, only `read` and `consumed` answer `success: true`.

`insufficient` is deliberately NOT one of them, and that is the line separating it from `notAffordable`, which is.
A QUESTION answered no is a success; a REFUSED ACT is not.
`consumeFailed` is absent for the reason `awardFailed` is: an act that did not happen at all answers `false`.

`read`, `readFailed`, `consumed`, `consumeFailed` and `insufficient` are answered at BOTH the call level and the entry level.
`balanceNotConfigured`, `toolNotFound`, `tagNotFound`, `invalidCostType`, `costTypeUnsupported` and `invalidQuantity` are **reading-level only** on the read.
`notAttempted`, `componentNotFound`, `unitNotFound`, `systemNotFound`, `tagNotFound`, `invalidCostType`, `costTypeUnsupported` and `invalidQuantity` are **row-level only** on the consume.
Each split is declared as DATA a test can read rather than as prose a reviewer remembers, on the precedent the award members set, and each member's declared CALL-level set is its key table MINUS that list rather than a second enumeration two places can disagree about.
A call can never answer `notAttempted`: "nothing was attempted" is the consequence of a reason rather than a reason.

Two tokens were considered and are deliberately NOT minted.
`costNotFound` would be a third spelling of the shipped `componentNotFound` and `unitNotFound`, so a cost naming nothing answers one of those, or `toolNotFound` for a tool, or `tagNotFound` for a tag.
`partiallyConsumed` would name a state this design cannot reach, because the take is all-or-nothing by construction; declaring it would additionally force a key-table entry for a refusal no member can emit, which the contract's dead-vocabulary sweep forbids.

The names were chosen against near-misses, and the near-miss is recorded with each.
`invalidActorUuids` is not `invalidPool`, because POOL already names a resource reservoir in this domain.
`balanceNotConfigured` is not `poolingUnsupported`, because nothing about pooling is unsupported — a `macro` world with no `balance` macro cannot answer for ONE actor either.
`consumePooledHoldings` is not `consumePooledCosts`, because the costs are not pooled; the supply is.

They also reuse the already-declared `componentNotFound`, `unitNotFound`, `systemNotFound`, `invalidQuantity`, `creditNotConfigured`, `invalidCallSite` and `notElected`, and the shared `gmOnly`, `noActor` and `notReady`.
Each member answers with its OWN message key table, because a failed take must not report itself in the words of a failed read — and that rule bites hardest between exactly this pair, which is designed to be called one after the other.

## Companion Operation Submission Foundation

Fabricate internally accepts one complete operation submission shaped as `{ operationId, plan }`, where `operationId` is the unmodified 16-character alphanumeric Foundry id persisted once for the consumer's logical occurrence.
The version-1 plan contains one consumer-owned source identity, ordered decision declarations and ordered effect declarations whose dependencies name declared decisions.
Source, decision, effect and kind identifiers are nonblank; decision ids and effect ids are unique in their respective lists.

Plan payloads contain strict JSON values only, no empty key and no key holding `.` or starting `-=` or `==`, and nest at most `COMPANION_PAYLOAD_DEPTH_MAX` (16) levels of arrays and objects, because a Foundry update cannot expand deeper.
A submission holding such a key at any depth of any payload is refused `unstorable-key`, one nested deeper is refused `payload-too-deep`, and a consumer effect whose `data` passes its cap is refused `data-too-large` (§ Companion Consumer Effects), before the claim is taken, so nothing is written.
Reading a stored record does not apply this check.
Validation rejects unsupported values, accessors, sparse arrays, cycles, class instances, unknown structural fields and unsafe object keys without invoking caller code or mutating caller data.
Canonicalization sorts object keys recursively while preserving values and array order, so key insertion order does not change identity while reordered decisions or effects do.

The first valid plan durably accepted for an operation id is authoritative.
An equal resubmission observes the existing record unchanged, while a different plan for that id conflicts without overwriting it or minting a replacement id.
The operation id is reused across users, clients, delivery attempts, reloads and restarts; transport request identity is separate.

`submitCompanionOperation` publishes this submission (§ Companion Operation Members).
Core ships an internal effect executor, and a GM's operation request on the module socket is the one submission that reaches it, and a recovery pass also runs it for a stored record, and a GM's command continues a stored record.

## Companion Operation Authority

Any authenticated GM can submit an operation, and every local or relayed submission enters the same durable claim the Journal run authority takes on its private ledger.
Foundry's elected GM User decides routing; one exclusive claim page on that ledger then selects the single browser session that accepts, because one elected User can have several browsers open.
The elected GM's browser enters the claim directly, without waiting for its own broadcast; a non-elected GM relays to the elected GM User and does not accept locally; a non-GM caller, or a relayed request whose server-attested sender is not a GM, is refused before acceptance whatever identity its payload names.

The logical operation id stays distinct from the transport request id and the requesting browser session id, so a retry may change both while naming the same accepted record.
Each is a nonblank string of at most `COMPANION_REQUEST_ID_MAX` (64) characters; any other answers `invalidInput`.
A legacy Journal run request that names no operation id records its request id as its operation id, and keeps its signature, results, replay, prepare tokens and reconciliation.
The claim page's fixed id `FabRunAuthority1` is itself a well-formed operation id and is refused as one before acceptance; every other id is used exactly as submitted.

A handler under the claim receives a held-claim context binding the exact live ledger the claim was taken on, an authoritative reader of that ledger's server copy, and an exact claim verifier.
The operation store is bound to that live ledger and that reader alone, never to a cached collection.
The verifier answers held only when the server copy shows the same claim page with the same claim id and request id and this browser's User is still the elected GM; a missing, unreadable, replaced or mismatched claim, or a lost election, fails closed.
A second verifier, the claim page check, answers the same without the election; it serves only to record what a mutation already sent did.
The claim id names the attempt; no timestamp establishes ownership, and no compare-and-set or fencing primitive is claimed.

Acceptance itself is first-wins by the operation id, so it can finish while a claim is lost.
After the awaited acceptance Core verifies the exact claim, rereads the stored record from the server copy and verifies the claim again before it invokes the injected executor, passing that stored record and the held-claim context rather than anything derived from the request.
Only an accepted or pending stored record with no mutation in flight, or a review-required one for which `hasReplayableCompanionMacro` holds, may continue; a conflict, invalid input, invalid stored evidence, unavailable storage, a terminal record, and a failed, other review-required or awaiting-decision record are observation-only, as is any record with a subwrite `applying` or an `applying` effect with null evidence, until a recovery pass settles that subwrite.
Otherwise an `applying` effect whose subwrites are all settled or pending may continue, and a run resumes its pending subwrites, and a due macro replay.
An equal eligible resubmission may invoke the executor again serially; this is not an exactly-once callback promise for the world's lifetime.
A claim check cannot preempt a mutation already in flight, so an executor checks before each next step, and an executor that throws leaves its claim retained for reconciliation rather than released on a timeout.
An executor that has durably recorded an applying, uncertain or failed subwrite returns normally and its claim is released, unless it reports recovery required; the stored evidence, not the claim, keeps the record observation-only.
An executor that throws, having recorded nothing about a mutation it may have begun, leaves its claim retained, and so does a run that reports recovery required.
An executor whose claim is lost starts no new mutation and stores no new intent.
A claim found lost after its intent was stored and before its write writes nothing, leaves the subwrite `applying` and reports recovery required.
It SHALL record the settlement of a mutation it has already sent only while the server copy still shows its exact claim page, claim id and request id, whether or not it is still the elected GM, and only through the store's revision check.
A settlement it does not record leaves the subwrite `applying` and reports recovery required, so that run is kept for reconciliation as a throw is.
A run whose claim is lost between mutations, with every mutation it sent recorded and no intent left `applying`, reports no recovery and releases its claim.
The one exception is a pooled consume interrupted between its batches, which gives back what that call took and persists its evidence under the same claim page check.
The store's revision check only narrows the race with a new holder and does not close it: safety rests on the `applying` record, which no new holder runs, yet a claim a GM releases while a write is in flight can let that write's settlement replace a record the new holder has already advanced.
An intent hook that threw reports recovery required, since whether `applying` was stored is unknown.
An intent the store answered `unavailable` also reports recovery required, unless a reread shows the subwrite unchanged from before the attempt: still pending, or still uncertain with the same `replays`.
A settlement that the store did not answer `updated` after `applying` was stored leaves the subwrite `applying` and reports recovery required.
A refusal settled before the intent was stored may run again, so an unrecorded one does not.
Such a refusal is recorded with no claim check, since nothing was sent and the claim page keeps every other writer out.
A retained claim keeps the companion pipeline recovery-pending until a recovery pass or a GM releases it.

Evidence is never discarded to settle duplicate ledgers: any embedded page, including a valid or malformed operation record or a page nothing recognises, makes a ledger non-pristine, an inspection that did not answer authorizes no deletion, and two evidence-bearing ledgers remain ambiguous for explicit reconciliation.

Requests and replies use their own socket kinds on the module channel.
A request targets the elected GM User; a reply targets only the attested sender and settles only the pending request whose recipient, operation id, request id and session id all match, sent by the elected GM.
A second browser of the elected User that loses the claim sends no contention reply, so it cannot settle the request before the winner answers.
A browser of the elected User stays silent when its answer is `request-not-replayable`, `request-already-applied`, or `recovery-required` for a retained claim guarding the incoming request.
The socket acknowledgement confirms relay only.
A relay that times out reports the same operation id as pending and indeterminate, never as a rejection, a replacement identity or a reason to retire a claim.

Startup and handoff recovery is § Companion Operation Recovery.
Nothing in Core itself submits an operation; effects run only for a GM's submission or command through § Companion Operation Members, relayed on the module socket when that GM is not elected, and for a recovery pass.
A run that reports recovery required keeps the claim it shares with the Journal run authority, so crafting, salvage and gathering run commands wait until a recovery pass or a GM releases it.

## Companion Reward Effects

The internal executor runs one stored record's effects in plan order under the held run claim, and bootstrap wires it into the companion operation authority.
Its world seams are the public credit, award and grant members' own, read when each run starts.
An effect that resolves its crafting system, component, recipe, knowledge visibility or currency configuration through a manager that is absent then fails whole before any write.
An absent crafting engine finds no held stack, so an award creates a new item rather than failing.
It stops at the first effect whose declared decision is still pending, leaving that effect and every later one untouched.
It validates an effect only when the walk reaches it: an unknown kind, an invalid payload, an empty recipient list, a recipient with an empty award or recipe list, or an actor that does not resolve to a world actor fails that effect whole before any write, and the walk stops.
A `consumerEffect` whose handler is not registered is not an unknown kind: it waits (§ Companion Consumer Effects).
A knowledge grant also refuses, in the legacy grant's order, a recipe that does not resolve (`recipeNotFound`), a recipe whose crafting system does not resolve (`systemNotFound`), and a system whose learned knowledge is not observable (`knowledgeNotObservable`).
A world seam that throws while an effect is planned never throws out of the executor: a pending effect fails whole as `planThrew`, and a resumed effect stops with nothing written, leaving its pending subwrites pending.
A resumed effect is planned afresh and compared with its evidence; when the replay class, the subwrite ids or any subwrite target (the resolved actor, and the recipe of a knowledge grant) differ, its pending subwrites become known failures `planChanged` and nothing is written for them, while an effect due a replay that no longer plans, or has drifted, writes nothing.
Targets compare whole as canonical JSON: object key order is ignored and array order is kept.
A pooled consume's one take is never resumed, because its evidence is first stored with the take `applying`.

Three reward kinds exist, § Companion Pooled Consume Effect adds the cost kind, and § Companion Consumer Effects the consumer kind.
Each reward kind names its subwrites by plan position:

- `componentAward` `{ systemId, recipients: [{ actorId, awards: [{ componentId, quantity }] }] }`, one subwrite `r<i>.a<j>` per award, replay class `structuredMarker`;
- `currencyCredit` `{ unitId, recipients: [{ actorId, amount }] }`, one subwrite `r<i>` per recipient, whose replay class follows the world spend strategy: `structuredMarker` for `actorProperty`, `structuredObserved` for `actorInventory` and `opaqueMacro` for `macro`;
- `recipeKnowledgeGrant` `{ grantedBy, recipients: [{ actorId, recipeIds }] }`, one subwrite `r<i>.k<j>` per recipe, replay class `idempotentKey`.

A reward subwrite target records the resolved world actor's uuid, and a pooled consume's target is `{ actorUuids }`.
For each subwrite the executor verifies the claim, persists `applying` with its intent and requires the store to answer `updated`, verifies the claim again, writes once, and persists `applied`, `knownFailure` or `uncertain` under the claim page check.
An already-known recipe goes from pending to `applied` with no write, under the claim.
Within one effect it continues past a known failure, as the legacy award does; it stops on an uncertain subwrite (resuming past one only by § Companion Macro Replay), on any store answer other than `updated`, on a lost claim, and at an effect that did not end applied.
When every effect is applied or waived it completes the record, `completedWithOmissions` when one was waived; a waived effect never runs.
A resumed run skips settled subwrites, runs pending ones and a due replay, and stacks a later award onto the item an applied receipt names.

A component or `actorProperty` subwrite is applied only when the returned document's `_source` carries the marker and the intended post-value; a create answering no document or an update answering nothing is a known failure, and a throw or a mismatch is uncertain.
A created item whose source item carries no stack-quantity field holds one unit, so it proves a quantity of 1; a stacked item must carry its count.
An `actorProperty` credit whose value path is missing from the actor's `_source` is a known failure before any write.
An `actorInventory` credit is applied only when the balance measured around the write moved by exactly the credited base amount; a spender that provably wrote nothing is a known failure, and any other delta, zero included, is uncertain.
A `macro` credit whose Increment macro cannot run is a known failure before its intent; otherwise it runs under intent then receipt, a throw after invocation is uncertain `macroThrew`, and any other answer but a clean success is uncertain `macroIndeterminate`.
A knowledge grant is applied only when the learned entry is in the returned `_source`, and a learned-map read that throws before the write is a known failure.
Each kind also exposes a probe for later recovery, answering `applied` or `uncertain` and never unapplied; a recovery pass calls it for a subwrite left `applying`, and an `actorInventory` or `macro` probe is always `uncertain`.

These proofs have stated limits:

- the store's revision check is read-then-write rather than compare-and-set, and the held claim is what serializes Fabricate's writers;
- an actor-property credit and a stack award are read-modify-write, so a concurrent non-Fabricate writer between the read and the write can lose an update;
- a post-value check assumes Fabricate is the sole writer between its pre-read and its write, and a concurrent writer makes the subwrite uncertain or, coincidentally, falsely applied;
- an actor-property credit adds to the prepared balance, which an Active Effect can inflate;
- an `actorInventory` delta that coincidentally equals the credited amount reads as applied;
- a knowledge probe reads the learned entry with `granted: true` and the intended `grantedBy`, which is not unique to one operation, so a later matching grant also reads as applied;
- only world actors are supported, and an unlinked token's synthetic actor is refused.

## Companion Macro Replay

A `currencyCredit` subwrite under the `macro` strategy that settled uncertain `macroThrew`, or a `consumerEffect` subwrite registered `onceOnThrow` that settled uncertain `handlerThrew` (both `opaqueMacro`), SHALL be run once more automatically when a later run of the same record reaches it, and never more than once.
Its evidence and the `replay` transition are data-models § Companion Effect Evidence, and the store guards are stated there.

- A subwrite settled `macroIndeterminate` SHALL NOT replay: its macro finished, and it has probably paid.
- A credit effect that also holds a `knownFailure` subwrite SHALL NOT replay, and SHALL wait for GM review.
- A pooled take, an effect of any structured replay class, a subwrite left `applying`, a replayed subwrite and a known failure SHALL NOT replay, and SHALL wait for GM review.
- The trigger SHALL be an equal resubmission of the operation, including one sent after a relay timeout or queued behind the attempt that threw, or a recovery pass.
- `hasReplayableCompanionMacro(record)` SHALL hold only when nothing is in flight, no effect is a known failure, and every review-required effect is due a replay.
- The effect SHALL be planned afresh, and one that no longer plans or has drifted SHALL stop the run with nothing written.
- The fresh intent SHALL equal the stored one, and a mismatch SHALL stop the run as `replayIntentChanged` with nothing written and no recovery.
- An Increment macro that cannot run SHALL be refused before `replay` is stored, as `replayRefused` with nothing written.
- The claim SHALL be checked before and after `replay` is stored.
- A known failure answered after `replay` was stored SHALL settle `uncertain` carrying that failure, and the run SHALL stop without running a sibling.
- After a replay, the effect's pending subwrites SHALL run in plan order.

The replay does not detect an edited command under the same uuid, a replaced compendium entry, live labels or a different elected GM, and its configuration read is only as current as the last setting broadcast.
No surface SHALL claim to call a macro that changes coins exactly once.
A waived credit SHALL NOT replay; an attested one has no uncertain subwrite left to replay.

## Companion Pooled Consume Effect

The internal kind `pooledHoldingsConsume` settles every cost its payload lists as one effect with one subwrite, `take`, through the pooled consume's all-or-nothing settlement and give-back.
A consumer that must charge an occurrence once puts all of that occurrence's costs in one such effect, and a plan with nothing to consume submits none.
Its payload is `{ payerActorIds, costs }`, with payers named by world-actor id in payment order and costs of the component, tag and currency shapes; the intent, receipt and failure shapes are in the data-models capability.
Payers resolve as world actors by id, never as a token's synthetic actor, and the evidence records their canonical UUIDs.

The executor persists the intent before any write, and the receipt before any later effect, so a take is never recorded `applied` in part.
A take settles as a known failure only when it answered before its intent was saved, or when nothing is outstanding and nothing is unconfirmed.
Every other result is review-required and is never retried automatically.
A GM may attest or waive it (§ Companion Operation Commands).

- A rejected batch is unconfirmed, because Foundry can save a batch and then report an error.
- A currency spend is unconfirmed when it threw, when under `macro` it was anything but a clean success, and when under any other strategy it answered invalid without `wroteNothing`.
- The receipt takes saved quantities from the `_source` each write returned, and a difference from the plan is `ledgerMismatch`.

The executor passes the write a claim check that answers `true` only while the run claim is proven held, and adds no check of its own inside the write or its give-back.
The take checks the claim before each actor's batched reduce, each batched delete and each currency cost, and only where the batch will write.
It does not check between the payers of one currency cost, or during a give-back.
A check that answers `false` or throws stops further takes and gives back what was taken, running the give-back to the end.
The result settles `claimLostDuringTake`, unless `compensationIncomplete` applies, and the run records that settlement only under the claim page check and reports recovery required whether or not it was recorded.

Just before each actor's batch, each planned document is re-read, and a gone or changed document stops the take with `holdingsChanged`.
A take over `POOLED_CONSUME_LINES_MAX` (256) planned document lines is refused as `takeTooLarge` before any write.

These guarantees have stated limits:

- the drift check reads this client's copy, so a change after the check and before the write is not detected;
- reductions and give-backs write absolute quantities, so a give-back can overwrite a player's edit made in between;
- a check cannot preempt a batch already in flight, and one currency cost can debit several payers with no check between them;
- Foundry's socket dispatch has no timeout, so a write that never settles holds the claim and leaves the take `applying`.

## Companion Consumer Effects

A consumer-owned effect SHALL be of kind `consumerEffect`, run through a handler its module registers in this page's handler registry, and `features.operations.effectKinds` lists it.
Its payload is `{ module, handler, version, data }`:

- `module` and `handler` are nonblank strings of at most 64 characters;
- `version` is a positive safe integer;
- `data` is at most `COMPANION_CONSUMER_DATA_MAX` (16,384) characters of canonical JSON.
  A larger payload answers `invalidOperation` `data-too-large` at submission, and fails `invalidPayload` at the walk.

The operation SHALL complete only after the effect is acknowledged.
The handler is looked up by the exact `{ module, handler, version }` triple, with no fallback to another version.
The first registration of a triple wins, and a record stores the triple and the data, never a callback.

Missing handler:

- An effect whose triple is not registered on this browser SHALL stop the walk with nothing written, and no later effect SHALL run.
  The record stays `accepted` or `pending`, never fails as `unknownKind` and never completes.
- A recovery pass SHALL skip it as § Companion Operation Recovery states.
- A subwrite of such an effect left `applying` SHALL stay `applying` until the handler is registered or a GM waives the effect.

Evidence:

- The effect has one subwrite, `apply`, with target and intent `{ module, handler, version }`.
- The replay class is `opaqueMacro` for a handler registered with `replay: 'onceOnThrow'`, and `idempotentKey` otherwise.
  It is stored before the first `apply` and read from the evidence afterwards, so a later registration cannot change it.

Registration:

- `registerConsumerEffectHandler({ module, handler, version, validate, apply, probe, replay })` is a `stable` facade member, appended after `waiveCompanionOperation`, and supported from `setup` on, never from `init`, where `game.fabricate` may not exist yet.
- It SHALL read each key once and never throw; `replay` is optional and only `'onceOnThrow'`.
- It SHALL answer `{ success, outcome, message, messageData }`, in this order:
  - `invalidHandler`, with `messageData: { key }` naming the first extra, missing or malformed key, or `null` for an input that is not a plain object;
  - `moduleInactive` unless `game.modules.get(module).active` is `true`;
  - `alreadyRegistered` when the triple is registered, keeping the first;
  - `registered`, the only success.
- It has its own message-key table, and its outcomes join the contract's.

Wake: a registration that adds a handler after this browser issued its recovery ready check SHALL start one recovery check (§ Companion Operation Recovery).
One before it needs none, because the ready check reads the registry.
Checks coalesce, so any number of registrations in one tick start at most two passes, and a registration during a pass is seen by its rerun.

Change hook: on a GM client only, a create or update of a Run Authority ledger page other than the claim page that carries a `companionOperationRecord` flag SHALL call `fabricate.companion.operationChanged` with `{ operationId }`, the page id.
It is `game.fabricate.api.HOOKS.companion.OPERATION_CHANGED`, a cue to read the operation again, fired for this browser's own writes and for those it receives.
It fires for a record page created or updated on its own, never for a delete; Core never creates a record page together with its ledger journal.

The handler:

- **`validate(data)`** must answer `true`.
  Any other answer fails the effect `invalidPayload`, and a throw is `planThrew`.
- **`apply({ data, marker, claimHeld })`** is awaited after the intent is stored, and never when the intent was not stored.
  - `{ status: 'applied', receipt }` settles applied, with `{ handlerReceipt: receipt }` stored.
  - `{ status: 'knownFailure', reason, detail }`, with a nonblank `reason` that is not one Core writes (such as `attestedNotApplied`, `recoveryUnproven`, `handlerThrew` or `macroThrew`) and the failure within the receipt rules, settles a known failure.
  - A throw is uncertain `handlerThrew`, its detail the thrown message as text of at most `COMPANION_CONSUMER_RECEIPT_MAX` characters.
    A throw after `claimHeld()` answers `false` is uncertain `recoveryUnproven` instead, which never replays.
  - A receipt that fails the receipt rules is uncertain `receiptInvalid`.
  - Any other answer, or one whose fields throw when read, is uncertain `handlerIndeterminate`.
  - A claim lost by the time `apply` answers persists the answer only under the claim page check, and reports recovery required whether or not it was recorded.
- **`probe({ data, marker })`** is awaited, without `validate`: it proves what landed, whatever the data is now.
  With no handler registered here the probe answers `awaitingHandler`, and a recovery pass writes nothing.
  A `{ status: 'applied', receipt }` within the receipt rules proves the subwrite applied; anything else is unproven at recovery (`recoveryUnproven`) and at inspection (`unproven`); a throw is `recoveryUnproven` at recovery and `unavailable` at inspection, as is a missing handler at inspection.
- Each call gets its own detached copy of `data` and of the marker.
- The text of a value thrown by a handler or a currency macro, wherever Core stores or answers it, SHALL be read behind a guard, taken only when it is text, and capped at `COMPANION_CONSUMER_RECEIPT_MAX` characters, so a value that cannot be read, or one that is not text, never fails the walk or the store.

Receipt rules: a receipt is a plain object with no `attestation` key, and at most `COMPANION_CONSUMER_RECEIPT_MAX` (4,096) characters of canonical JSON.
What would be stored, `{ handlerReceipt: receipt }`, SHALL pass the store's own JSON rules, its keys and its depth, so no answer the store refuses can leave the subwrite `applying`.
The same check SHALL apply to `apply`, to the recovery probe and to the `attest` inspection; a `knownFailure`'s `{ reason, detail }` takes the same rules.

Handler duties:

- A handler SHALL NOT write value Fabricate owns: placed components, currency, learned recipes, `flags.fabricate` or the Run Authority ledger.
  It places such value only through Core kinds in the same plan.
- It MAY write other world data, including Active Effects and actor data outside Fabricate's flags.
- It SHALL key every write on its marker, so a repeat writes nothing new.
- It SHALL use world- or user-scope settings only, never client scope.
- It SHALL check its write permission first (`SETTINGS_MODIFY` or the document's permission) and answer `knownFailure` when that check fails.
- When `claimHeld()` answers `false`, it SHALL write nothing further.
  It answers `knownFailure` only if nothing was written, and throws otherwise; such a throw is not replayed.
- It SHALL NOT submit an operation, send a command or call a legacy writer.

These guarantees have stated limits:

- A handler's receipt and its `knownFailure` are trusted.
- Registration is per browser.
- A handler that submits an operation or sends a command and waits for it stalls for the queue's wait, then gets `operationUnavailable`.
  Its own effect still settles once.
- A handler that never settles holds the shared claim, blocking every Journal run and operation in the world.
  So does a `probe` that never settles, in a recovery pass or the `attest` inspection.
  The remedy is to reload the elected GM's page, wait out the claim's live window, then release the retained claim from the Journal (**Release claim…**, `docs/player-app/journal.md`); the next recovery pass probes the subwrite and never applies it again, and a probe that still never settles holds the claim again.

## Companion Operation Recovery

A recovery pass SHALL run only in a browser of the elected GM User, read from Foundry's `activeGM`, one pass at a time per browser.
The claim serializes those browsers.
The check SHALL run at the end of the ready sequence, when the browser gains the election (judged by a last-observed latch the ready check seeds), on every Run Authority ledger change, on an update of an operation page's `companionOperationRecord` flag, and when a consumer effect handler is registered after the ready check was issued.
A synchronous read of that browser's copy of the Run Authority ledger SHALL decide whether there is work: a releasable companion operation's claim, or an actionable operation not attempted at its revision.
Without work, the check SHALL do no I/O.
No pass SHALL run on a timer, except the one wake-up for a live claim below.
A trigger during a pass, or during the browser's own companion submission, SHALL mark one rerun after that turn.
Each operation revision and each claim id SHALL be attempted at most once without progress per election held by the browser.
A run whose claim was retained SHALL be attempted at most once more per browser, after its release.
A pass SHALL release only a claim whose request settled `recoveryRequired` and names a companion operation, through the reconciliation step `reconcileJournalRunAuthority` uses, with `reconciled` and origin `companionRecovery`, before it runs any operation.
The browser that issued that request (`issuerInstanceId`), or a browser of another GM than `issuerGMId`, SHALL release it at once; another browser of that GM, a second tab or the same GM after a reload, SHALL release it only once the claim's live window has passed.
The reconciliation step itself SHALL refuse an earlier release as `claim-held`, writing nothing; the pass then ends unmemoized and arms one wake-up for that claim, a check once a whole live window has passed, cleared when the claim is gone or the election is lost.
A pass's release SHALL NOT delete the claim page unless the server answered the claim read; a GM's release keeps its behaviour.
In one browser, at most one release of a claim on a ledger SHALL be in flight, up to `JOURNAL_RUN_RELEASE_WAIT_MS` (5 s): a later release of it SHALL wait for the earlier one until it settles or that time passes, because a socket call never times out, then read the server claim again before it deletes, so it never deletes a newer claim on the older one's behalf.
Any other release refused before it writes SHALL end the pass unmemoized, so the next check retries it; with no trigger, it waits for the next start or a GM.
A release refused as `claim-release-failed` (its log entry written), `claim-mismatch` or `invalid-disposition` SHALL NOT be retried for that claim id.
A `reconstruction-failed` refusal is retried; when its state write did land, the retry is refused as `claim-mismatch`, so no second entry is written.
A `processing` request, a Journal run claim and a boot-recovery claim SHALL be left for a GM; after a GM releases one, a pass SHALL continue its operation.
Any other retained claim refuses the pass's runs, and the pass then writes nothing.
A pass SHALL take at most `COMPANION_RECOVERY_PASS_MAX` (16) actionable operations, `accepted` ones first and oldest `updatedAt` first within each group, each reread under its own claim, and SHALL stop at the first refused run or unanswered read with nothing written.

Terminal, `failed`, `awaitingDecision` and non-replayable review-required records SHALL be left unchanged.
Invalid stored evidence SHALL be reported, never run, written or claimed.
An `applying` effect with null evidence SHALL be left unchanged.
A subwrite left `applying` SHALL settle `applied` with the probe's receipt only when the awaited probe proves it, and `uncertain` `{ reason: 'recoveryUnproven', detail: null }` otherwise, under a claim checked before the persist, except a `consumerEffect` subwrite whose handler is not registered in this browser, which stays `applying`.
A pass SHALL skip, with no claim and no warning, a record whose first effect not applied or waived is a `pending` or `applying` consumer effect, or one due its replay, with no handler registered in this browser, and SHALL list it under `awaitingHandler`.
Neither it nor a run that stopped awaiting a handler is remembered, so a later pass runs it once the handler is registered.
No subwrite whose intent was stored SHALL be treated as unapplied by Fabricate; only a GM's `attest notApplied` records one.
A `recoveryUnproven` subwrite SHALL NOT replay.
A settle the store did not record SHALL stop that operation with no claim retained.
It is attempted again on a reload, when the browser regains the election, or when its revision moves.
After settling, a record the authority admits SHALL continue as an equal resubmission does, including a due macro replay.
An unexpected throw outside the executor SHALL release the claim, since the record holds the uncertainty.
A pass SHALL report the claim it released or the release refused, what it settled, the replays it ran, each attempt that left the revision unchanged with its reason, invalid stored evidence, the records awaiting a handler and a remainder over the bound.

These guarantees have stated limits:

- Foundry has no compare-and-set on updates and the server enforces no election, so a browser that dropped its connection can still land a buffered write seconds later;
- a claim a GM releases by hand while its browser may still write gives up the guarantee: a late settlement can overwrite a later revision, and a later run could repeat a subwrite;
- a crashed browser that is still connected can stay elected for about 10 minutes (`pingTimeout`);
- probes read this browser's copy, so they err towards unproven;
- an unknown kind still fails `unknownKind`, and an unregistered consumer effect waits;
- more than 16 stuck records can still delay another interrupted record until a later check;
- two tabs of one GM can collide on the claim only at its hand-over while both hold work, never while it is held: one waits, nothing runs twice, and the losing tab shows one Foundry error notice, measured at about one per operation started while a second tab of the elected GM is open;
- two browsers allowed to release one claim at once, both tabs of a new GM right after a hand-over or two browsers of one GM once the live window has passed, can still race: a whole-state write from a stale copy can drop a log entry, restore pruned requests or make a consumed prepare token active again, a delete by the fixed page id can remove a claim the other has just taken, and Foundry can show a "does not exist" notice;
- while a submission in this browser hangs, its checks wait too;
- a check reads the election when it runs, after the hook that woke it, so a loss and regain between two checks is not seen and remembered work waits for a reload;
- a due macro replay runs by itself at the next start or after any trigger, so a GM who already paid the character by hand should expect the second payment;
- a claim whose stamp cannot be read counts as past its live window, so any browser of the elected GM may release it;
- a crash in the middle of a run leaves its request `processing`, and its claim waits for a GM.

## Companion Operation Commands

Any server-attested GM SHALL be able to send `retry`, `attest` or `waive`.
The command SHALL run only on a browser of the elected GM User, under the claim a submission takes, and another GM SHALL relay it on the module socket.
A non-GM SHALL be refused `gm-required` before any read.
The audited user SHALL be the attested sender, never a payload field.
The commands are published as `retryCompanionOperation`, `attestCompanionOperation` and `waiveCompanionOperation`.

A command SHALL be exactly one of:

- `{ operationId, commandId, expectedRevision, command: 'retry', effectId }`;
- `{ operationId, commandId, expectedRevision, command: 'attest', effectId, subwriteId, attested: 'applied'|'notApplied', reason }`;
- `{ operationId, commandId, expectedRevision, command: 'waive', effectIds, reason }`.

Command input rules:

- `operationId` and `commandId` SHALL be unmodified 16-character Foundry ids, and `effectIds` SHALL be non-empty and unique.
- `reason` SHALL be a nonblank string of at most `COMPANION_COMMAND_REASON_MAX` (1,000) characters.
- The envelope's `requestId` and `sessionId` SHALL be nonblank strings of at most `COMPANION_REQUEST_ID_MAX` (64) characters.
- A missing, extra or invalid key SHALL answer `invalidInput`, the key set being the command input's once the envelope keys `kind`, `requestId` and `sessionId` are removed.
- No command SHALL accept a plan, a payload or a target.
- A socket payload SHALL be a command exactly when it has `command` and no `plan`; a payload with both SHALL answer `invalidInput`.

Each command SHALL answer one of:

- `{ status: 'updated'|'duplicate', operationId, command, record, continued, reason?, recoveryRequired? }`;
- `{ status: 'stale', operationId, record }`;
- `{ status: 'refused', operationId, reason, record? }`;
- `{ status: 'notFound'|'invalidStored'|'invalidInput', operationId }`;
- `{ status: 'unavailable', operationId, reason }`, and `claim-held` for a command that meets a held claim, to which a relayed command's browser stays silent;
- a relay timeout answers `{ status: 'pending', operationId, indeterminate: true, reason: 'timeout' }`.

Under the claim, on a server reread, a command SHALL be checked in this order.
Only an `updated` command SHALL write.

1. **Matching audit entry:**
   - the same `commandId` and request id answers `unavailable` `request-already-applied`, and the browser sends no reply;
   - the same `commandId` with a new request id answers `duplicate` when its command, effect ids, subwrite id and `attested` match;
   - otherwise it is refused `command-id-conflict`;
   - `reason` is not compared, so a resend with a different reason is still a `duplicate`.
2. **Revision:** a revision that moved answers `stale`.
3. **Refusals, in order:**
   - `terminal`;
   - `awaiting-decision`, for `retry` and `attest` on an `awaitingDecision` record;
   - `in-flight`, for `retry` and `attest` when a mutation is in flight;
   - `audit-full`, for `retry` and `attest` once 32 such entries exist;
   - `unknown-effect` and `unknown-subwrite`;
   - then each command's own codes below.
4. **Inspection,** for `attest` only.
5. **The write:**
   - the claim SHALL be checked again first, and a lost claim answers `unavailable` `claim-lost` with nothing written;
   - the store SHALL repeat steps 1 to 3 against its own read, with the inspection's answer;
   - a record that cannot take the change is refused `invalid-transition`;
   - a write the store cannot confirm SHALL keep the claim for recovery, answering `unavailable` `write-unconfirmed` with `recoveryRequired: true`, unless the store's reread shows it landed, which answers as the stored command, or shows the record unchanged at the expected revision, which answers `unavailable` and releases the claim.

`retry`:

- SHALL rerun the whole of one effect whose phase is `knownFailure`, and SHALL otherwise be refused `not-known-failure`.
- An effect that failed whole SHALL always be eligible.
- A known-failure take SHALL be eligible only when its failure reads `detail.rolledBack: true` or its reason is `attestedNotApplied`, and SHALL otherwise be refused `take-not-rolled-back`.

`attest`:

- SHALL name an `uncertain` subwrite of a `reviewRequired` effect, and SHALL otherwise be refused `not-uncertain`.
- It SHALL write nothing to the world.
- `applied` SHALL store the receipt of the stored-intent inspection when that answers `landed`, and the attestation otherwise.
- `notApplied` SHALL be refused:
  - `replayed-subwrite` for a replayed subwrite;
  - `take-not-rolled-back` for a take whose failure does not read `detail.rolledBack: true`;
  - `proven-applied` when the inspection finds this subwrite's marker on its target, or its value landed;
  - `probe-unavailable` when the inspection threw or could not resolve the target, for a kind that has one.
- A kind with no inspection SHALL be attestable as `notApplied`.

`waive`:

- SHALL waive the named effects in one revision, with the reason.
- It SHALL keep their evidence and their applied subwrites.
- It SHALL refuse `not-waivable` for an effect that is applied, waived or in flight (`hasInFlightCompanionEffect`), except an effect whose only `applying` subwrite belongs to a `consumerEffect` whose triple is not registered on the elected browser, which it SHALL accept and list under the waiver's `uncertain`.
- A waived consumer effect's single `apply` subwrite left `applying` SHALL NOT count as in flight, so the record can reach `completedWithOmissions`; any other `applying` subwrite still counts.
- It SHALL be allowed for a pending effect gated by a decision, and for a resumable `applying` effect.
- The audit cap SHALL never refuse a waive.

A waived effect SHALL never run, replay, retry or be attested.
Each command that writes SHALL append one audit entry and advance the revision once.
After `updated` or `duplicate`, the record SHALL continue in the same claim as an equal resubmission does.
The continuation runs every later pending effect and any due macro replay, not only the effect the command named.
A continuation that throws or reports recovery required SHALL keep the claim, as a submission's does.
The stored-intent inspection SHALL judge only the stored target, intent and marker, and SHALL never plan the effect afresh.

These guarantees have stated limits:

- **Trust.** An attestation is trusted, and the inspection reads this browser's copy, so a stale copy can let a false `notApplied` through.
- **Retry.** A retry recomputes its intent from the current world and settings under the unchanged payload, so a repair that changes the strategy of a partly applied credit fails `planChanged`; it relies on each kind's `knownFailure` meaning nothing was written, and trusts the spender's own `wroteNothing` report.
- **Inspection.** `unproven` is not proof the write did not happen: the marker is a single slot that a later write to the same actor or item replaces, so `notApplied` followed by a retry can still double an award or credit, and a GM who sees a later change on the target should attest `applied` or waive.
- **Replayed macro credit.** An attested replayed macro credit paid at least once, and any second payment is recorded only in the GM's reason.
- **Visibility.** The audit and every reason are broadcast to every connected client, players included, so a reason must not hold secrets.
- **Rolled-back takes.** A take not recorded as rolled back cannot be attested `notApplied`; the GM can finish it by hand and attest `applied`, or waive it.
- **Stacking.** An attested component receipt names no item, so a later award of that component in the same record creates a new item rather than stacking.
- **Re-submitting.** A waived occurrence may be submitted again under a new operation id with the same `source`, and Core does not link the two.
- **Resends.** A resend matches the audit entry only with the same effect ids in the same order, and a sender whose reply was lost, for example because the election moved between request and reply, SHALL resend with the same `commandId`.
- **Unconfirmed writes.** A reread that shows the record unchanged is trusted, as for an intent: a command write that lands after it, once the claim is released, replaces whatever was written since, which can pay a credit or a macro twice.
- **In flight.** A subwrite left `applying` by a lost claim refuses every command until recovery settles it, and a browser that already tried that revision tries again only after a reload or a new election.
- **Storage.** Storage is read-then-write, not compare-and-set: the claim serializes every command, submission and recovery run on one ledger, but cannot stop a write that lands after it is released.
- **Size.** The audit holds at most 32 `retry` and `attest` entries plus one waive per effect, each reason at most 1,000 characters: about 50 KB plus about 1.3 KB per effect; a copied `prior` or `uncertain` failure adds the size of the stored failure, which for a take lists up to `POOLED_CONSUME_LINES_MAX` (256) lines.

## Companion Operation Members

The facade SHALL publish these `stable` members, appended in this order after `advanceCraftingRunTime`:

- `submitCompanionOperation({ operationId, plan })`;
- `readCompanionOperation({ operationId })`;
- `retryCompanionOperation({ operationId, commandId, expectedRevision, effectId })`;
- `attestCompanionOperation({ operationId, commandId, expectedRevision, effectId, subwriteId, attested, reason })`;
- `waiveCompanionOperation({ operationId, commandId, expectedRevision, effectIds, reason })`.

Every member is GM-only, and the gate is policy, not secrecy: plans, data and receipts reach every client's copy of the ledger, players included, so they SHALL hold no hidden information.
Each member SHALL answer `gmOnly` to a non-GM before any read, then `notReady`, and only then check its input.
After those gates it SHALL take one detached copy of the input, reading each getter once, and check and send only that copy; an input that cannot be copied SHALL answer `invalidOperation` `invalid-input`.
A command method SHALL set `command` itself.
Any other key, `command` and `callSite` included, SHALL answer `invalidOperation` `unknown-key` with `messageData: { key }`.
A member SHALL answer `invalidOperation`, before any read, relay or write:

- `invalid-input` when a command's fields break § Companion Operation Commands' input rules, or a submission's `operationId` or plan breaks § Companion Operation Submission Foundation, by the same rules the authority applies again;
- `decisions-unsupported` when the plan declares a decision, which the authority also refuses for a relayed submission;
- `unstorable-key` when any payload key, at any depth, is empty, holds `.` or starts `-=` or `==`;
- `payload-too-deep` when a payload nests more than `COMPANION_PAYLOAD_DEPTH_MAX` (16) levels;
- `data-too-large` when the plan asks for more than `COMPANION_PLAN_WRITES_MAX` (256) writes, its canonical JSON is longer than `COMPANION_PLAN_CHARACTERS_MAX` (131,072) characters, or a consumer effect's `data` is longer than `COMPANION_CONSUMER_DATA_MAX`, with `messageData: { limit, max }` naming the cap, `planWrites`, `planCharacters` or `consumerData`.

A plan's writes are counted from its payloads: one per award entry of each `componentAward` recipient, one per `currencyCredit` recipient, one per recipe id of each `recipeKnowledgeGrant` recipient, one per cost of a `pooledHoldingsConsume`, and one for any other effect, each effect counting at least one.
A take is one write of the record whatever its costs, so counting its costs only makes the count stricter, and § Companion Pooled Consume Effect caps its document lines separately.
The authority applies the same caps before the claim, and the record before its first write; a stored record is never refused for them.
Each write rewrites the whole record twice under the shared claim, so a run's cost grows with the square of its writes: on the test world, 64 writes took about 0.5 s, 128 about 1.6 to 2.0 s and 256 about 5.9 to 7.5 s.
Every transition also rewrites the plan, so the character cap bounds the size of each of those writes.
A published limit SHALL NOT be lowered within one plan schema version, so a resend of a plan once accepted is never refused for its size.

Every answer SHALL be `{ success, outcome, message, messageData, operationId, reason, operation }`, with every key present, and no member SHALL throw.
The operation members share one message-key table, keyed by outcome, because they answer about one shared record; this is a declared exception to the rule that each member answers in its own words.
Internal answers SHALL map as follows:

- `accepted` to `operationAccepted`, and an acceptance `duplicate` to `operationDuplicate`;
- `conflict` to `operationConflict`, carrying the stored view;
- `updated` to `commandRecorded`, and a command `duplicate` to `commandDuplicate`;
- `stale` to `staleRevision`, carrying the stored view;
- `refused` to `commandRefused`, `gm-required` to `gmOnly`, and `reserved-operation-id` to `invalidOperation`;
- `found` to `read`, and `notFound` to `operationNotFound`;
- `invalidStored` to `operationInvalidStored`, with `operation: null`;
- `invalidInput` to `invalidOperation`;
- `unavailable` to `operationUnavailable`;
- a relay timeout to `outcomeUnknown` `timeout`.

The successful outcomes are `operationAccepted`, `operationDuplicate`, `read`, `commandRecorded` and `commandDuplicate`.

`reason` SHALL be a stable kebab-case code or `null`, open by declaration and closed by enumeration:

- `invalidOperation`: `unknown-key`, `decisions-unsupported`, `unstorable-key`, `payload-too-deep`, `data-too-large`, `reserved-operation-id`, `invalid-input`;
- `operationUnavailable`: `service-unavailable`, `ledger-unavailable`, `active-gm-missing`, `active-gm-required`, `claim-held`, `claim-lost`, `recovery-pending`, `recovery-required`, `store-unavailable`, `record-unavailable`, `random-id-unavailable`, `authority-unavailable`;
- `commandRefused`: the refusal codes of § Companion Operation Commands, and `invalid-transition`;
- `outcomeUnknown`: `timeout`.

Every internal code the member path can answer SHALL map to one of its outcome's own list, and an unlisted one SHALL answer `invalid-input` for `invalidOperation` and `authority-unavailable` otherwise.
`operation.recovery.refusedRelease.reason` SHALL be one of `active-gm-required`, `ledger-unavailable`, `claim-held`, `recovery-pending` and `authority-unavailable`.
On a successful outcome, a non-null reason means the run did not finish: `recovery-required`, `claim-lost` or `record-unavailable`.
The returned `operation` may then be behind the stored record, so the caller SHALL read the operation again.
Free text rides in `messageData.detail`.

Every outcome is definitive or unknown:

- The successful outcomes SHALL be definitive: the stored record holds the request.
- `gmOnly`, `notReady`, `invalidOperation`, `operationConflict`, `staleRevision` and `commandRefused` SHALL be definitive: nothing was written for that request.
- `operationInvalidStored` SHALL be definitive: the id is spent and nothing more is applied under it.
  The caller SHALL never mint a second id for the same reward, and a GM looks into the record.
- `outcomeUnknown`, `operationUnavailable` and `operationNotFound` from any member SHALL be unknown: `operationNotFound` says nothing about a submission still in flight.
  The caller SHALL resend under the same `operationId` or `commandId`, and SHALL never mint a new one.
- The caller SHALL wait between resends: while recovery is pending, the same answer comes back until a recovery pass has run.

`readCompanionOperation` SHALL read only this browser's copy of the ledger.
It SHALL take no claim, make no server call, write nothing and start no recovery pass.
It can lag a write by one broadcast, so after an accepted submit or a `staleRevision` the caller SHALL use the returned `operation`.

`operation` SHALL be a detached view with exactly these keys:

- `operationId`, `revision`, `state`, `acceptedAt`, `updatedAt`, `source` and `archived`;
- `decisions: [{ decisionId, state }]`;
- `effects: [{ effectId, kind, phase, failure, waiver, awaitingHandler, subwrites }]`;
- `effects[].subwrites: [{ subwriteId, phase, target, receipt, failure, attestation, replays }]`;
- `audit: [{ commandId, command, userId, at, revision, effectIds, subwriteId, attested, reason, discarded }]`;
- `unproven` and `replayed`, each as `[{ effectId, subwriteId }]`;
- `recovery: { retained, refusedRelease }`.

Rules of the view:

- It carries no stored outcome, no request id and no intent.
- A GM attestation SHALL appear only as `attestation: { userId, at, reason, prior }`: an attestation-only receipt reads `receipt: null`, and an `attestedNotApplied` failure reads `{ reason, detail: null }`.
- `retained` SHALL be true only when this browser's copy shows a claim retained with `recoveryRequired` whose request names this operation; a run still marked `processing`, crashed or not, reads `false`.
- `refusedRelease` SHALL be `{ reason }` only while that same retained claim is the one this browser's last refused release named, and `null` otherwise.
- `discarded` is `null`, or for a retry the list of failures it set aside, each `{ effectId, subwriteId, reason, attestation }`, where `attestation` is `{ userId, at, reason }` or `null`.
- `failure` is `{ reason, detail }` or `null`; `waiver` is the stored waiver or `null`; `replays` is `[{ at, failure }]`; `target` is the stored target.
- `awaitingHandler` SHALL be true only for a `pending` or `applying` `consumerEffect` whose triple is not registered in this browser.
- A consumer subwrite's `receipt` SHALL be the handler's own receipt, unwrapped from the stored `{ handlerReceipt }`.
- `state` and both phase vocabularies are those of data-models, and `features.operations` lists them; `decisions[].state` is the stored decision state.
- `unproven` lists the subwrites whose failure reason is `recoveryUnproven`, and `replayed` those whose `replays` is not empty.
- Timestamps are wall-clock values for audit only, and a reader SHALL NOT order by them.
- Receipt and failure shapes are frozen at evidence version 1; a later evidence version maps onto them or adds fields.

`features.operations` SHALL be `{ planSchemaVersions: [1], effectKinds, commands: ['retry', 'attest', 'waive'], attestations: ['applied', 'notApplied'], states, phases: { effect, subwrite }, decisions: false, limits: { planWrites, planCharacters, consumerData } }`, with `effectKinds`, `states` and `phases` open by declaration, and `limits` the three caps above.

Its tables and answers live in `src/systems/companionOperationContract.js`, and the facade members in `src/bootstrap/companionOperationFacade.js`.

## Legacy Operation Members

`awardComponents`, `creditCurrency` and `consumePooledHoldings` SHALL be deprecated in favour of a one-effect operation of kind `componentAward`, `currencyCredit` and `pooledHoldingsConsume`.
They SHALL keep their arguments, `callSite` rules, readiness, answers and behaviour.
They SHALL be removed only with a `schemaVersion` bump in a major release, after at least one minor release.

Each SHALL warn at most once per page session, through the shared deprecation notice, naming its replacement and the migration documentation.
A warning SHALL fire only for a call that passed its GM, actor and readiness gates and names only world actors outside compendia, because an operation names its actors by world-actor id and cannot replace a call on a token's actor.
The warning SHALL never change an answer or throw.

No effect kind SHALL call a facade member.
A member with no usable replacement SHALL NOT warn: `grantRecipeKnowledge` is idempotent already, the reads write nothing, and the roll members have no operation form yet.

## The Outcome Vocabulary Added By The Operation Members

The operation members add `operationAccepted`, `operationDuplicate`, `operationConflict`, `operationNotFound`, `operationInvalidStored`, `commandRecorded`, `commandDuplicate`, `commandRefused`, `invalidOperation`, `operationUnavailable` and `outcomeUnknown`, and reuse `read`, `staleRevision`, `gmOnly` and `notReady`.
The registration member adds `registered`, `invalidHandler`, `moduleInactive` and `alreadyRegistered`.

## The Choice Group Validator

`validateChoiceGroup({ group, side })` is a `stable` member that validates a **result-side** Choice Group in the published mapped `group` shape (`ui-extension-points/spec.md` § ChoiceGroup): its member count, its chooser, its award strategy and count, its selection formula and ranges, and its rolled amounts.
It writes nothing, reads no actor and is not GM-gated, and it answers `notReady` before readiness.
`side` is `'result'` when absent, and only `undefined` counts as absent.

It answers `{ success, problems, outcome, message }`, where `validated` answers `success: true` and `problems` lists every problem found as `{ code, memberIndex }`.
An empty `problems` means the save finds nothing wrong in the fields this member reads: it refuses at least what the save refuses, and every code blocks a save.
`memberIndex` is the member's 0-based index in `members`, and `null` for a group-level code.
The codes are taken from the predicates `Result.validate` and the recipe editor's `groupProblems` refuse a save on:

- Group-level, in the order the save reads them: `tooFew` for fewer than two members; `unknownChooser` and `unknownAwardStrategy` (`knownSetting`); for an `upTo` group, `countMissing`, `countAmbiguous` and `countNotWhole` (`countProblem`), else `countFormulaUnrollable` and `countFormulaNeverPositive` for its `awardCountFormula`; for a `rolled` group, `selectionMissing` where it has no `selectionFormula`, else `selectionUnrollable` and `selectionNeverPositive`, then `unranged` (`ladderProblems`).
- Member-level, in member order: `fraction`, `inverted` and `overlap` for a `rolled` group (`rangeProblems`), then `amountUnrollable` and `amountNeverPositive` for the member's `quantityFormula`.

Every formula is normalized (`normalizeQuantityFormula`) and held to the `quantityFormulaErrors` floor, and with no `Roll` no rollability code is reported, as `Result.validate` reports none; `selectionMissing` needs no `Roll` and is still reported.
The member reports ladder problems in more detail than the save: where a member is unranged the save reports `unranged` alone, and the member also reports each other member's `fraction`, `inverted` or `overlap`.
A rolled group's range check grows with the square of the member count, and no cap is set on it.

Three groups of the save's checks are left out, each for a stated reason:

- Duplicate member ids: a mapped member is told apart by its place in `members`, and its `id` names the subject it awards rather than the member.
- A member's `kind` and its kind-specific fields (a quantity on a kind that takes none, a component's item, a currency's unit, a knowledge result's recipe): the kinds a member may hold include the companion's own, which this member cannot know.
- Nested alternatives: the mapped `members` shape holds `PickerRow` values, which carry none.

The problem codes are open by declaration and closed by enumeration, as outcomes are: a new code may appear without a `schemaVersion` bump, renaming or removing one is a bump, and a caller treats an unknown code as blocking.

A `side` of `'ingredient'`, a declared side this member does not serve, is refused as `sideUnsupported`, as `costTypeUnsupported` refuses a declared but unserved cost axis.
A request that is not a plain object, a `side` other than `'result'` or `'ingredient'`, `null` included, a `group` that is not a plain object, and a `members` that is not a dense array of plain objects are refused as `invalidGroup`.
A plain object is one whose prototype is `Object.prototype` or `null`.
Both refusals answer `success: false` and an empty `problems`, rather than throwing, as `invalidAwards` and `invalidCosts` refuse a malformed request; a read that throws is refused as `invalidGroup` too, as a last resort.
Its key table lives in `src/systems/companionChoiceGroupContract.js`, beside `companionContract.js`, which declares only its row and its tokens.

## The Outcome Vocabulary Added By The Choice Group Validator

The Choice Group Validator adds exactly these outcomes: `validated`, `invalidGroup` and `sideUnsupported`.
Of these, only `validated` answers `success: true`.
It also reuses the shared `notReady`, and never answers `gmOnly` or `noActor`.

## The System Check Members

A **System Check Reference** `{ systemId, checkKind }` names a crafting system's own check slot for one activity, where `checkKind` is `'crafting'`, `'salvage'` or `'gathering'`.
It names the slot the system's resolution mode rolls, with no recipe, component or task override, and a gathering slot follows the system's Gathering Resolution Mode (`gathering-and-harvesting/spec.md` § Gathering Resolution Mode).
A gathering system in `simple` names its `gatheringCraftingCheck.simple` slot, which grades pass/fail as a crafting `simple` slot does.
Two `stable` members read it, `describeSystemCheck` and `rollSystemCheck`.

`describeSystemCheck({ systemId, checkKind, actorId })` writes nothing and is not GM-gated, and it answers `notReady` before readiness.
It answers `{ success, enabled, name, product, resolutionMode, formula, target, pool, modifierPolicy, maxModifierPicks, highestModifierCount, defaultModifierIds, modifiers, withheldModifierIds, outcomeTiers, outcome, message }` with the outcome `read`.
`enabled` is `true` when the slot rolls a pass/fail grade or a routed tier, has a usable check and, on an iterative system, has its check switched on.
`resolutionMode` names the slot the mode rolls, `'simple'`, `'routed'` or `'progressive'`, and is `null` where the mode rolls none.
`name` is the check's own name or `null`, `formula` is its roll formula or `null`, and `maxModifierPicks` is `null` when the picks are unlimited.
`highestModifierCount` is how many modifiers `highest` applies, 1 when the check stores none and null when the read is refused, so under `highest` `defaultModifierIds` lists up to that many ids.
`target` is the slot's own target, `{ source, value, direction, compare, adjustmentKind, expression, actorValue }`, resolved by the rule `rollSystemCheck` uses.
`source` names the override that replaces it: `'dc'` for a fixed target, whose `value` is the DC, `'adjustment'` for a character value, whose `value` is its default adjustment or `null`, and `'successes'` for a count, whose `value` is the successes it needs.
`direction` is `'over'` or `'under'` under a sum and `null` under a count.
`compare` is `'meet'` or `'exceed'` under a sum and `null` under a count, and `adjustmentKind` is `'add'` or `'multiply'` under a character value and `null` under any other source.
Over the target, `'meet'` passes at or over it and `'exceed'` only over it, and under the target, `'meet'` passes at or under it and `'exceed'` only under it.
`expression` is a character value's expression as stored, and `null` under any other source.
A non-GM answer carries `expression` only under a roll-under check, whose roll prompt already names it to the roller, and answers `null` elsewhere, as a modifier's `expression` is withheld.
`actorValue` is a character value's target for the actor `actorId` names, by the rule that ranks `defaultModifierIds`, and `null` without such an actor, when the value does not resolve, or under any other source.
`target` is `null` where the slot has no single target: a fixed routed slot graded by its value ranges, a progressive slot, and a mode that rolls none.
A slot whose DC a macro sets answers its stored DC, because that is what `rollSystemCheck` grades against.
A non-GM answer carries the same `target` apart from `expression`, because a check's target is not kept from players: the roll prompt and the chat card show it to the roller, and the crafting system reaches every client.
`pool` is a count slot's dice pool, `{ die, base, threshold, required, direction, compare, modifierDestination, zeroPoolFails, explode, cancel, additionalDice }`, read from the evaluation the roll reads, and `null` for a summed slot or a slot that rolls none.
`base` and `threshold` are as stored, a number or a roll-data expression, and `required` is the successes the roll needs, as `target.value` answers it.
`direction` and `compare` grade each die against `threshold` by the same rule as a summed target grades a total.
`explode` is `{ kind, value, once }` and `cancel` is `{ kind, value }`, where `kind` is `'best'`, `'worst'` or `'from'` and `value` is the face a `'from'` rule acts from, and each is `null` when it is off.
`additionalDice` is `{ source, path, max, label }` when the check offers extra dice, and `null` otherwise, and it leaves out the macros that read and spend them.
A non-GM answer carries `base` and `threshold` only where they are plain numbers, and answers `null` for an expression and for `additionalDice.path`, because the roll prompt shows a player only what they resolve to.
`modifiers` lists the eligible library entries as `{ id, label, bounds }`, where `bounds` is `{ min, max }`, and a GM's answer adds each entry's `expression`.
A non-GM answer does not return `expression`, which is a courtesy rather than a boundary, because the world's modifier library reaches every client.
`withheldModifierIds` lists, for a GM, the ids in the world's modifier library this slot does not offer now, in library order, so a companion can tell an entry that is no longer offered from one that was deleted.
A non-GM answer carries `null`, never an empty list, because a player is not shown the entries a check leaves out.
`defaultModifierIds` are the ids `modifierIds: null` applies, ranked against the actor `actorId` names when the caller is a GM or that actor's owner.
An `actorId` the caller may not read ranks as no actor and is never refused, so the answer discloses nothing about it.
An unknown `checkKind` answers `invalidCheckKind` and an unknown system answers `systemNotFound`, each with every described field, `target`, `pool` and `withheldModifierIds` included, `null` and both lists empty.
A description that throws answers `systemNotFound` too.
`outcomeTiers` lists a routed slot's tiers as `{ id, name }`, worst first, by the ranking `rollSystemCheck` grades with, so every `outcomeId` a roll may answer is one of its ids.
It is `null` for a slot that is not routed and `[]` on a refusal, and its absence means a Fabricate release older than the field.

`rollSystemCheck({ actorId, callSite, systemId, checkKind, modifierIds, overrides, label, interactive, rollDecision })` makes a **System Check Roll**.
Unlike a Standalone Check Roll, it applies the system's modifier library, advantage rule, situational-bonus offer and authored triggers to the referenced slot.
It runs through `runFormulaPassFail` or `runFormulaRouted`, then `evaluateCheckRoll`, then `postCheckRoll` with `chatModeOption`.
A slot's dynamic DC macro is not run, because that macro takes a recipe and an ingredient set the reference does not carry.
It answers `{ success, passed, total, outcomeId, margin, evaluation, outcome, message }`.

`modifierIds` that is `null` or omitted applies the policy's default set.
An explicit array is intersected with the ids `resolveEligibleModifierIds` answers for the slot, in the eligible order, and the system's combination rule then selects from that list, so `appliedModifierIds` is what it selects.
A blocked library entry adds nothing, so neither `appliedModifierIds` nor `defaultModifierIds` lists it.
A `modifierIds` that is neither refuses `evaluationInvalid`.

`overrides` is `{ dc, adjustment, successes, compare }`, and each key is optional.
Each override applies only under its own target source: `dc` under a fixed target, `adjustment` under a character value, `successes` under a count, and `compare` under a sum.
An override supplied under another source is a **Dormant Override**, and it is ignored without being validated.
A fixed routed slot grades by its value ranges alone, so its `dc` and `compare` overrides are dormant.
An active `dc` is a safe integer, an active `adjustment` is a value its adjustment kind accepts, an active `successes` is an integer from 0 through 20, and an active `compare` is `'meet'` or `'exceed'`.
A malformed active override, or an `overrides` that is not a plain object, refuses `evaluationInvalid`.

A simple slot answers `checkPassed` or `checkFailed`, with `passed` and `margin`.
A routed slot answers `rolled`, with `outcomeId` and the `margin` against that tier, and `passed` is `null` because the caller grades the tier.
A total below every tier answers the lowest tier, with a negative `margin`.
A progressive slot, alchemy `none`, a slot with no usable check, an iterative check switched off and a switched-off gathering check refuse `checkModeUnsupported` before any roll.
A gathering `simple` slot is rollable only while its check is switched on and active, so one with no formula is refused the same way and describes `enabled: false`.
The four compare modes are the slot's direction with its comparison: `gte` is over and `meet`, `gt` is over and `exceed`, `lte` is under and `meet`, and `lt` is under and `exceed`.
`margin` follows the Executed Check Evidence rule: it is positive when the result benefits the roller under each compare mode, and it is `null` where that rule records no single target.
Under a sum, `gte` and `gt` make it the total less the target, and `lte` and `lt` make it the target less the total.
Under a count, `margin` is the net successes less the required count, and `target` is the per-die threshold.
`evaluation` is `{ formula, target, appliedModifierIds, outcomeId, margin }` for the caller to persist, where `formula` is the executed resolved formula.
Every refusal answers `passed`, `total`, `outcomeId`, `margin` and `evaluation` as `null`.

A GM may call it, and a non-GM must hold `OWNER` of the resolved actor, tested as `actor.testUserPermission(game.user, 'OWNER')`.
A non-GM whose actor does not resolve, or is not theirs, answers `gmOnly`, so the answer probes no actor's existence.
A GM whose actor does not resolve answers `noActor`.
`ownerAction` declares a local user gesture on the caller's own client, never a replicated-hook handler.

| Caller | `gmAction` | `broadcast` | `ownerAction` |
|:-------|:-----------|:------------|:--------------|
| GM | allowed | allowed on the elected executor | allowed |
| Non-GM owner | `gmOnly` | `gmOnly` | allowed |

On `ownerAction` the owner's client evaluates the roll, unlike Fabricate's versioned player checks, which the GM evaluates.
Fabricate provides no GM-side verification of it.
On `ownerAction` the owner's client chooses the overrides, modifiers and roll decision as well as evaluating the roll, so `passed`, `outcomeId`, `margin` and `evaluation` are all player-reported.

The roll posts to chat only when `interactive` is `true`, and with no forwarded roll mode the client's own mode applies.
A blind or self roll hides the chat card, but the answer still returns the outcome to the caller.
An interactive roll opens Fabricate's roll prompt, and a dismissed prompt answers `cancelled`, as does a forwarded `rollDecision` with `confirmed: false`.
A `rollDecision` on a non-interactive request refuses `invalidRollDecision`, as does one whose `rollMode` is not `'publicroll'`, `'gmroll'`, `'blindroll'` or `'selfroll'`.
A client with no dice engine refuses `engineUnavailable`, a target or a dice pool the actor cannot answer refuses `targetUnresolved` or `poolUnresolved`, and a roll that throws answers `rollFailed` with `messageData.detail`.

Their key tables and answers live in `src/systems/companionSystemCheckContract.js`, beside `companionContract.js`, which declares only their rows, their tokens and the `ownerAction` call site.

## The Outcome Vocabulary Added By The System Check Members

The System Check members add exactly these outcomes: `checkModeUnsupported` and `invalidCheckKind`.
Neither answers `success: true`.
`describeSystemCheck` also reuses `read`, which answers `success: true`, and `systemNotFound` and `notReady`.
`rollSystemCheck` also reuses `checkPassed`, `checkFailed` and `rolled`, which answer `success: true`, and the refusals `cancelled`, `rollFailed`, `systemNotFound`, `engineUnavailable`, `invalidRollDecision`, `evaluationInvalid`, `targetUnresolved`, `poolUnresolved`, `invalidCallSite`, `notElected`, `gmOnly`, `noActor` and `notReady`.

## The Party Holdings Read

`readPartyHoldings({ partyId, costs })` SHALL answer a GM, or a non-GM owning at least one member of an enabled gathering party, with `{ success, partyId, readings, outcome, message }` over that party's members, and SHALL write nothing.
Its `costs` and each reading are exactly `readPooledHoldings`', and each reading keeps that member's reading-level key.
The members SHALL be resolved from the party store by `partyId`, never from the caller, so a caller cannot add a character who is not a member.
A member that does not resolve, or that sits in a compendium, SHALL be skipped without being named, and a member listed twice SHALL count once.
Members are distinct as the pooled reader's documents are, by identity, so an unlinked token's synthetic actor and its base actor SHALL count as two members with their own holdings.

The answer SHALL be the party's combined total only.
It SHALL carry no per-actor figure, no actor id, no actor UUID and no actor name, on any client, so a player learns what the party could pay and never who carries what.
Party members see what the party holds between them, and no setting withholds the total from a member.
The rule is a promise about the shape of the answer rather than secrecy, because every client already holds every actor.

An unknown party, a disabled party and a party in which a non-GM owns no member SHALL all answer `partyNotFound`, on the precedent of `getGatheringPartyCurrentRealms`.
A GM's party with no member that resolves answers `noActor`, and a party of more than `POOLED_ACTORS_MAX` resolved members answers `invalidActorUuids` with that bound as `max`.

Under the `macro` strategy a non-GM's client SHALL NOT run the `balance` macro.
It SHALL instead send only its currency costs, and the party id, to the elected GM over the companion-operation module socket, with no user id in the message.
The GM's client SHALL take the sender from the server-attested socket sender, resolve the party again from `partyId`, check that the sender owns a member, run the pooled read for those costs, and return each reading's `outcome` and `available` alone.
It SHALL answer one request at a time per sender and at most `PARTY_CURRENCY_RATE_LIMIT` (20) a minute, refusing the rest, and SHALL drop a malformed request, a request from a sender the server does not attest, and one with more than `PARTY_RELAYED_COSTS_MAX` (8) costs, without spending budget.
A relayed cost is malformed unless it is exactly `{ type: 'currency', name, quantity }` with `name` a non-blank string of at most 128 characters and `quantity` a safe positive integer, the range the pooled reader accepts; the requester sends each quantity as the pooled reader normalised it.
The GM's own read SHALL be raced against `PARTY_CURRENCY_ANSWER_DEADLINE_MS` (eight seconds, inside the requester's wait): past it, or when the read throws, the GM answers `readFailed` and frees the sender's slot, and a late result SHALL NOT be sent.
A read still unsettled past its deadline counts against its sender until it settles, and a sender holding `PARTY_CURRENCY_HUNG_MAX` (2) such reads SHALL be refused, so asking again after each deadline cannot stack hung macros on the GM's client.
The requester SHALL send its relayed reads one at a time in the order asked, holding at most `PARTY_CURRENCY_QUEUE_MAX` (4) including the one in flight, so an honest client's concurrent reads are never refused as rate-limited; a read past that bound keeps its currency unseen, and each read's wait starts when it is sent.
The requester SHALL accept a reply only from the elected GM, addressed to itself, for the exact request it sent.
With no other GM connected, with no answer within `PARTY_CURRENCY_TIMEOUT_MS` (ten seconds), or with a refusal, each currency reading SHALL stay `balanceNotConfigured` with `available: null`, and every other reading is unaffected.

- Scenario: a player owning one of three members of an enabled party reads one component cost, and the answer's reading holds the three members' combined count, with no actor named anywhere in the answer.
- Scenario: a player owning no member of the party, and a player naming a party id that does not exist, both answer `partyNotFound`.
- Scenario: in a `macro` world a player's currency reading is the elected GM's total, and a request whose sender owns no member is refused by the GM even when the message names another user.
- Scenario: a GM's `balance` macro that never settles is answered `readFailed` at the deadline, and the same sender's next request is answered.
- Scenario: a player's client asks three reads at once, and each is sent after the one before it is answered, and all three are answered.

Its tables and answers live in `src/systems/companionPartyContract.js`, beside `companionContract.js`, which declares its row and the `partyNotFound` token.

## The Currency Amount Formatter

`formatCurrencyAmounts({ amounts })` SHALL write `[{ unitId, amount }]` as one string, each part as Fabricate writes a cost and its coin by `currencyUnitDisplayName`, and SHALL join the parts, the largest coin first by the ladder's worths, with the locale's list formatter.
Coins of separate ladders SHALL keep each ladder together, in stored order, and a coin whose worth cannot be told SHALL come last.
It answers `{ success, text, parts, outcome, message }`, where each part is `{ unitId, amount, label, text }`, writes nothing and reads no actor.
`amounts` SHALL hold between one and `FORMAT_AMOUNTS_MAX` (32) entries, each exactly `{ unitId, amount }` with a whole `amount` of zero or more and no unit named twice, or it answers `invalidAmount` with that bound as `max`.
A unit the world ladder does not hold answers `unitNotFound` with `messageData.unit`, and a refusal answers `text: null` and no `parts`.

- Scenario: `[{ unitId: 'sp', amount: 5 }, { unitId: 'gp', amount: 3 }]` answers the `gp` part before the `sp` part, on a ladder stored `gp`, `sp`, `cp` and on one stored `cp`, `sp`, `gp`.

## The Outcome Vocabulary Added By The Party Members

The party members add exactly one outcome, `partyNotFound`, which does not answer `success: true`.
`readPartyHoldings` also reuses `read`, `readFailed`, `invalidCosts`, `invalidActorUuids`, `noActor` and `notReady`, and `formatCurrencyAmounts` reuses `read`, `invalidAmount`, `unitNotFound` and `notReady`.
Only `read` answers `success: true`.
Neither member answers `gmOnly`.

## The Crafting Run Time Advance

`advanceCraftingRunTime({ actorId, runId, seconds, expectedRevision })` SHALL give one versioned crafting run time without moving the world clock, and SHALL answer `{ success, runId, runRevision, usedSeconds, unusedSeconds, outcome, message }`.
It is GM-gated through the shared actor preamble, so a non-GM answers `gmOnly`, an `actorId` that resolves no actor answers `noActor`, and a call before ready answers `notReady`, in that order.
`seconds` SHALL be a positive safe integer, or the call answers `invalidSeconds`; a blank `runId` answers `runNotFound`, and an `expectedRevision` that is not a non-negative integer answers `staleRevision`, each before anything is sent.

The write SHALL run on the active GM's client, through the Journal run command authority under its execution claim, as the `advanceTime` command, so a call from any other GM's client is relayed there and answered back.
The authority SHALL refuse the command unless its attested sender is a GM, whatever the command's own fields say, so a player who sends it straight to the authority is refused `gm-required` and nothing is written.
The run SHALL be a current, unpaused crafting run whose current stage waits on time, and its `runRevision` SHALL equal `expectedRevision`.
Each call carries a fresh request id, so a second call is never taken for a duplicate of the first, and each call that uses time advances `runRevision`, so replaying a call with the revision it already used answers `staleRevision` and is not applied twice.
Two GMs advancing one run at once are kept apart by the revision alone, and the second answers `staleRevision`.

The advance SHALL move the current stage's `availableAt` and `initiatedAt` earlier by the seconds it uses, which are the requested seconds or the stage's remaining wait rounded up to a whole second, whichever is smaller, so `availableAt` never passes the present world time and the stage's required seconds never change.
`usedSeconds` and `unusedSeconds` are always whole, and a remaining wait under a second after the advance is given with it, so the stage is due rather than left a fraction of a second short.
Seconds beyond the remaining wait SHALL NOT carry into a later stage, and are answered in `unusedSeconds`.
A stage already due SHALL answer `alreadyDue` with every second unused, and SHALL write nothing, its revision included.
The advance SHALL run no stage.
Once it has used time it SHALL ask the world-time due scan to run, unawaited, so a `worldTime` run's matured stage is executed by the same scan and authority that world time passing uses, and a `manual` run's stage becomes ready for its player to finish.

A paused run SHALL answer `runPaused`, its frozen remainder unchanged.
A current iterative stage answers `iterativeStep`, a run not waiting on time answers `runNotWaiting`, a legacy or unsupported run answers `legacyRun`, a run that is not active answers `runNotFound`, and any other refusal, such as no active GM, answers `advanceFailed` with the reason in `messageData.detail`.

- Scenario: a run with two days left given three days answers `usedSeconds` of two days, `unusedSeconds` of one day and the next revision, and the world-time due scan then takes its stage.
- Scenario: a gate from `0.5` to `100.5` at world time `10` given `500` seconds answers `usedSeconds` of `91` and `unusedSeconds` of `409`, and the stage is due at `10`.
- Scenario: the same call repeated with its original `expectedRevision` answers `staleRevision`, and the stage's wait shrinks once.
- Scenario: a player's call answers `gmOnly`, and a player's `advanceTime` command sent to the authority is refused `gm-required`.

Its tables and answers live in `src/systems/companionRunTimeContract.js`, and the facade member in `src/bootstrap/craftingTimeFacade.js`.

## The Outcome Vocabulary Added By The Run Time Advance

The advance adds `advanced`, `alreadyDue`, `runNotFound`, `runNotWaiting`, `runPaused`, `iterativeStep`, `legacyRun`, `staleRevision`, `invalidSeconds` and `advanceFailed`, and reuses `gmOnly`, `noActor` and `notReady`.
Only `advanced` and `alreadyDue` answer `success: true`.

## The Revision-Pinned Crafting Run Advance

`advanceCraftingRun({ actorId, runId, expectedRevision, interactive, presentTools })` SHALL, when `expectedRevision` is supplied, send the current stage's `execute` command with that revision unread, so the active GM's Journal run authority refuses it `stale-run` under its claim when the run's `runRevision` differs and nothing is written.
A call without `expectedRevision` SHALL behave and answer exactly as before.
It is not a companion contract member, because its `message` stays the run authority's or the Journal's text.

The answer SHALL keep the reply, its `success` and `message` included, and add `outcome`, `runRevision`, `currentStepIndex` and `finished`, read from the run on the calling client after the call; `runRevision` is the higher of the reply's and the read's, and `currentStepIndex` is `null` once `finished`.
Only `advanced`, a resolved stage, and `stageBegun`, a stage begun and not resolved, answer `success: true`; `checkFailed` is a resolved stage whose check failed, and `outcomeUnknown` answers a `command-timeout`, after which the stage may have been resolved.
`expectedRevision` SHALL be a non-negative safe integer, or the call answers `staleRevision` before anything is sent.

Before anything is sent, and in this order, the call SHALL answer `notReady`, `noActor`, `staleRevision` for a malformed revision, `ownerRequired` when the caller does not own the actor and every component source, `runNotFound` (with `finished: true` for an ended run), `legacyRun` for a run with no current lifecycle version, `staleRevision` when the run as this client reads it holds another revision, `runPaused`, `iterativeStep` for an iterative stage or system, `awaitingChoice` with `detail: 'awardChoicePending'` while an earlier stage owes a claimable pick, `awaitingPlayer` with `detail: 'stageNotStarted'` for a stage, with or without a wait, that its player has not begun and that uses something, and `notDue` while its time gate has not passed.
The reply SHALL map `stale-run` to `staleRevision`, `run-not-found` to `runNotFound`, `unsupported-version` to `legacyRun`, `owner-required` and `source-owner-required` to `ownerRequired`, `roll-cancelled` to `cancelled`, a stage blocker to `awaitingChoice` for a pick and `awaitingPlayer` otherwise, with the blocker in `detail`, and any other refusal to `advanceFailed` with its reason in `detail`.
A stage whose own start has not been made and uses nothing, having at most one ingredient set and no ingredient group, essence or Tool, SHALL be begun through the `beginStep` command at the same revision, answering `stageBegun` with the run on the same step.
With `interactive` `false`, its default, the command SHALL be sent non-interactively so no dialog opens, and the call SHALL post the reply's roll handoff itself.

A due stage of a `worldTime` run MAY be taken by the due scan `advanceCraftingRunTime` requests; the revision alone keeps the two apart, so whichever is second answers or finds nothing due, and the stage is resolved once.

- Scenario: a pinned call sent again with the revision it resolved a stage at answers `staleRevision` with the next step and writes nothing.
- Scenario: a reply lost after the stage was resolved answers `outcomeUnknown` with the step it moved to, and a retry with the same revision answers `staleRevision`.
- Scenario: a pinned call on an unbegun timed stage with no materials answers `stageBegun`, and one with an ingredient, timed or not, answers `awaitingPlayer` and sends nothing.
- Scenario: a pinned call sent after the scan took the stage answers `staleRevision` with the step the scan left the run on.

Its outcomes and answer live in `src/systems/craftingRunAdvanceContract.js`, and the call in `src/bootstrap/craftingRunAdvance.js`.

## The Publication Registration Surface

`game.fabricate.api.publications`, holding `register` and `settled`, MUST NOT be a member of the `companion` descriptor and MUST NOT change its `schemaVersion`.
The hook name MUST be exposed as `game.fabricate.api.HOOKS.publication.REGISTER_PUBLICATIONS`.
The contract is specified in `system-publication/spec.md`.

## The Canvas Interactable Extension Seam

`game.fabricate.api.interactableExtensions`, holding `registerInteractableKind`, `refreshInteractables`, `listInteractables` and `removeInteractable`, MUST NOT be a member of the `companion` descriptor and MUST NOT change its `schemaVersion`.
It is versioned by its own descriptor's `apiVersion: 1`, and the promise below applies to it as to a member: its four methods keep their names, arguments and answer shapes while that version is unchanged.
The contract is specified in `ui-extension-points/spec.md` § Canvas Interactable Extension.

## The Gathering Economy Read

`game.fabricate.getGatheringEconomy({ systemId })` and the `fabricate.gathering.economyUpdated` hook carry the per-system limitation block, `{ stamina, nodes }`, and no `resolutionMode`.
The published block never listed the field, and a gathering mode now belongs to the system, so the field is omitted rather than answered from the resolver.
A caller that needs the mode reads the system's Gathering Resolution Mode; an `economy.resolutionMode` passed to `setGatheringEconomy` is ignored, and every economy write drops a stored one.
The block's `nodes` may carry `defaults`, the system's Node Pool Defaults `{ max, depletionTiming, respawn }`, absent when none are stored.
The defaults are a GM's system rules, and the read answers them to any client, as it does the stamina rules.
`setGatheringEconomy({ systemId, patch })` changes only the keys it names in `stamina` or `nodes`, merged into the block as stored when the write runs.
A named key is replaced whole, so naming `stamina.regen` or `nodes.defaults` replaces every field in it.
A patch that changes nothing writes nothing and fires no hook, and a `patch` that is not an object answers `null` and writes nothing.
Every economy write, a whole `economy` block included, keeps stored `defaults` unless it names them, and an explicit `defaults: null` clears them.
The hook and the return value carry the merged block as written.

## The Compatibility Promise

While `game.fabricate.api.companion.schemaVersion` is unchanged, every member of the declared set keeps its name, keeps accepting the arguments documented for it, and keeps answering in the documented shape.
A member may gain an optional argument or an additional result field; it may not lose one, change the meaning of one, or begin throwing where it returned a result.
A new member may be added without a version change, because adding one cannot break a companion that does not call it.
**Rows in the published member set are appended and never interleaved**, so a member's declared position is stable.
That is a requirement rather than an observation: sites inside and outside this specification name a member by its position, and an interleaved row falsifies every one of them at once and silently.
Removing a member, renaming one, or narrowing what one accepts is a `schemaVersion` bump, announced in the release notes, with the previous member retained as a deprecated delegate for at least one minor release.
**Nothing outside the declared set is contract, however reachable it is.**
