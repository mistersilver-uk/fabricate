/**
 * Salvage execution for the inspected participation: the busy key, the outcome the
 * panel ribbons, and the row held under that ribbon. This is `ui-crafting-app` §Salvage Execution's
 * panel state and NOT a Salvage Run — the run record and its captured result order are the engine's
 * aggregate, which this sub-store owns no part of.
 *
 * The browse store composes it and reads `heldItem` back through a lazy getter for its own
 * `selectedItem` derive, so the seam is bidirectional by design; every collaborator arrives as an
 * injected thunk, so there is no import back to the store and no helper declared twice.
 */

import { intercept } from '../gc/group.svelte.js';
import { notifyAdditionalDice } from '../../presenters/additionalDicePrompt.js';
import { rollWithheld } from '../../presenters/checkEvidenceRows.js';

// The shared "nothing fired" list. Frozen and hoisted so every un-fired
// state — pre-roll, time-gated, runless, and a resolution that fired nothing — reaches
// `markFiredStageComplications` as the SAME empty array, which returns the stage list by
// identity for it. A fresh `[]` per read would be a new dependency value on every derive
// and would defeat that identity contract.
const NO_FIRED_COMPLICATIONS = Object.freeze([]);

/**
 * Reconcile the held salvage snapshot against the reloaded listing. When
 * the card survives (stock remains anywhere on it) the fresh live row is authoritative;
 * when the card is gone the acting participation is depleted, so the snapshot carries a
 * zero card total AND a zero owned quantity on the acting participation only.
 */
function reconcileHeldRow(row, liveRow, systemId, componentId) {
  if (liveRow) return liveRow;
  const systems = Array.isArray(row?.systems)
    ? row.systems.map((entry) =>
        entry?.systemId === systemId && entry?.componentId === componentId
          ? { ...entry, ownedQuantity: 0 }
          : entry
      )
    : row?.systems;
  return { ...row, totalQuantity: 0, systems };
}

/**
 * The tier the run record names, and the total it rolled, shown only where the roller is shown the
 * roll: the record is stored unredacted, so a secret or blind check's reply states neither (the
 * rule the evidence rows already follow).
 */
const shownOutcomeId = (result) =>
  rollWithheld(result?.check) ? null : (result?.salvageRun?.checkResult?.data?.outcomeId ?? null);
const shownRollValue = (result) => {
  const value = result?.salvageRun?.checkResult?.value;
  return rollWithheld(result?.check) || !Number.isFinite(value) ? null : value;
};

/**
 * Project one successful salvage onto the ribbon's read-only summary. Pure, so the projection the
 * panel reads is testable without a run.
 */
function successSnapshot(result, systemId, componentId) {
  return {
    systemId,
    componentId,
    state: 'success',
    message: result?.message ?? '',
    // The created result documents, projected for the read-only summary. Never a
    // formula: that is system-authored and the prompt already showed it.
    awarded: (Array.isArray(result.results) ? result.results : []).map((entry) => ({
      name: String(entry?.name ?? ''),
      img: typeof entry?.img === 'string' ? entry.img : null,
    })),
    // What the run RECORDED, so the body can reconcile itself with the roll rather
    // than keep asserting a pre-roll state under a success ribbon.
    //
    // `createdResults` is the engine's own record of what it awarded, keyed by
    // componentId — the only honest source for a per-stage "Recovered" chip
    // (the created Items are matched by name otherwise, which is fragile).
    // `data.outcomeId` is the routed tier the roll actually matched.
    //
    // Both are null/empty when the salvage ran WITHOUT a run manager (the runless
    // invariant), in which case the bodies fall back to a neutral resolved state
    // rather than inventing one.
    awardedComponentIds: (Array.isArray(result?.salvageRun?.createdResults)
      ? result.salvageRun.createdResults
      : []
    )
      .map((entry) => entry?.componentId)
      .filter(Boolean),
    outcomeId: shownOutcomeId(result),
    // The executed check's display projection, for the summary's evidence rows.
    check: result?.check ?? null,
    // What the resolution fired, per stage occurrence, published verbatim from the run record.
    //
    // The record is `publicComplications`' output already narrowed at the WRITE, in
    // `CraftingEngine.salvage`, to the four durable keys — `resultId`, `componentId`,
    // `complicationId`, `buckets`. It is not re-filtered and not re-shaped here: the
    // container is an actor flag replicated to the owning player, so redaction had to
    // happen before it was persisted, and `markFiredStageComplications` — the only
    // consumer — re-resolves the prose from the forecast already on the stage row
    // rather than from a second copy of it.
    //
    // `resultId` is the reason a per-component record would not do: a component may
    // legitimately be staged several times, and the badge lands on the occurrence
    // that fired and on none of the others.
    //
    // ALWAYS AN ARRAY, NEVER NULL. The runless path (no salvage run manager) leaves
    // `salvageRun` null, and a salvage that fired nothing player-visible writes no
    // such key at all — both read as `[]`, which is exactly what "no strip claims
    // fired" means. Collapsing the three cases to one empty list is what saves the
    // panel from needing a second "was there a run?" flag to interpret a null.
    firedComplications: Array.isArray(result?.salvageRun?.firedComplications)
      ? result.salvageRun.firedComplications
      : [],
    // The rolled total, so the summary can print "with a roll of N". Read from the
    // engine's top-level `value` (present even runless), NOT from `salvageRun`. A
    // no-check "Guaranteed" salvage rolled nothing and returns null — kept null so
    // the summary omits the roll phrase entirely rather than printing "of 0".
    rollValue: rollWithheld(result?.check) || !Number.isFinite(result?.value) ? null : result.value,
  };
}

/**
 * Project one failed salvage check onto the ribbon's read-only summary, mirroring the
 * crafting result box: the failure state, the engine's message, the executed check's evidence
 * rows — `CheckEvidenceRows` itself withholds those rows for a blind or secret roll — and any
 * reserved failure award (`publishSalvageFailure`'s `results`, the `perRecord` policy),
 * so the box never contradicts the chat card it stands beside.
 */
function failureSnapshot(result, systemId, componentId) {
  return {
    systemId,
    componentId,
    state: 'failure',
    message: result?.message ?? '',
    check: result.check,
    awarded: (Array.isArray(result?.results) ? result.results : []).map((entry) => ({
      name: String(entry?.name ?? ''),
      img: typeof entry?.img === 'string' ? entry.img : null,
    })),
    // The tier the failed roll reached and what it rolled, from the run record the failed reply
    // carries (a success reads its total from a top-level `value` the failed reply lacks).
    outcomeId: shownOutcomeId(result),
    rollValue: shownRollValue(result),
  };
}

/** The salvaging actor's name, which an additional-dice notice names. */
function salvagingActorName(row, participation) {
  const sources = Array.isArray(row?.sources) ? row.sources : [];
  const actorId = participation?.salvage?.targetActorId;
  return sources.find((source) => source?.actorId === actorId)?.actorName;
}

/** A thrown salvage, logged with its cause; the message is what the toast reports. */
function loggedSalvageFailure(error) {
  console.error('Fabricate | Salvage failed:', error);
  return error?.message ?? String(error);
}

/**
 * @param {object} deps
 * @param {() => ?object} deps.selectedItem the inspected card, the held row included.
 * @param {() => ?object} deps.selectedParticipation the acting participation of that card.
 * @param {() => Array<object>} deps.rows the live listing rows, re-read after the reload.
 * @param {(key: ?string) => void} deps.holdSelection pins the browse store's selection to a key.
 * @param {() => Promise<{ok: boolean}>} deps.flushOrder settles the pending order write first.
 * @param {() => string} deps.orderAnnouncement the revert text a rejected flush announced.
 * @param {(quiet?: boolean) => Promise<unknown>} deps.reload the listing reload.
 * @param {object} deps.services the injected Foundry-facing seam bag.
 */
export function createSalvageExecution({
  selectedItem,
  selectedParticipation,
  rows,
  holdSelection,
  flushOrder,
  orderAnnouncement,
  reload,
  services,
} = {}) {
  // The component id currently being salvaged, so the footer can show a busy state
  // and refuse a double-submit.
  let salvagingKey = $state(null);
  // The last salvage outcome, held against the component it belongs to. Cleared by
  // "Salvage again" or by selecting another item.
  let salvageResult = $state(null);
  // Hold the salvaged row selected while its ribbon is up. Salvaging the
  // last copy drops the row from the listing, and the browse store's `selectedItem` would
  // fall through to `visibleItems[0]` — rendering the success ribbon against the wrong
  // component. This is the common case (the smoke fixture seeds a single copy), not an edge.
  let heldItem = $state(null);

  /**
   * The fired record the INSPECTED participation's stage list may be marked with, or the
   * shared empty list.
   *
   * Scoped to the acting `(systemId, componentId)` the ribbon belongs to, because
   * `salvageResult` outlives a selection change: `heldItem` deliberately pins the salvaged
   * row through the post-salvage reload, and an unscoped read would badge a DIFFERENT
   * component's stages the moment the held row was released while the result stood.
   *
   * `waiting` and the cleared state carry no record at all, which is the same `[]` the
   * runless invariant produces — and that identity is deliberate. "No record" is the ONLY
   * un-fired state the strip needs: pre-roll, time-gated, runless and fired-nothing are
   * indistinguishable by design, so nothing here needs a second flag to say which it is.
   */
  const firedComplications = $derived.by(() => {
    const result = salvageResult;
    if (result?.state !== 'success') return NO_FIRED_COMPLICATIONS;
    const participation = selectedParticipation?.();
    if (result.systemId !== participation?.systemId) return NO_FIRED_COMPLICATIONS;
    if (result.componentId !== participation?.componentId) return NO_FIRED_COMPLICATIONS;
    return result.firedComplications ?? NO_FIRED_COMPLICATIONS;
  });

  /**
   * Resolve the acting participation `(systemId, componentId)` names within the selected
   * card. For a single-system / legacy card (no `systems[]`) the top-level
   * identity IS the participation. Returns null when the ids name nothing on the card.
   */
  function resolveActingParticipation(systemId, componentId) {
    const item = selectedItem?.();
    if (!item) return null;
    const systems = Array.isArray(item.systems) ? item.systems : [];
    if (systems.length === 0) {
      if (item.systemId === systemId && item.componentId === componentId) {
        return {
          systemId,
          componentId,
          salvage: item.salvage ?? null,
          ownedQuantity: Number(item.totalQuantity ?? 0),
        };
      }
      return null;
    }
    return (
      systems.find((entry) => entry?.systemId === systemId && entry?.componentId === componentId) ??
      null
    );
  }

  /**
   * Drop the ribbon and release the held row. One operation under two names: `resetSalvage` is
   * the player-facing dismiss ("Salvage again"), `clearRibbon` the seam the browse store calls
   * whenever the selection, the participation or bulk mode moves off the salvaged row.
   */
  function clearRibbon() {
    salvageResult = null;
    heldItem = null;
  }

  /**
   * Salvage the selected owned component — the first player-facing caller
   * of `CraftingEngine.salvage`.
   *
   * Routes through `services.salvageComponent({ actorId, ... })`. An ACTOR ID, never a
   * uuid: `_resolveCraftingActor` behind that facade is the only ownership gate the
   * salvage path has, and a uuid would bypass it and reach the engine (which mutates
   * Items directly and THROWS on a bad uuid rather than returning a message).
   *
   * `salvage()` has four outcomes, not two — `waiting: true` (alongside
   * `success: true` and null results) marks a time-gated run that has started and
   * awarded nothing:
   *
   *   cancelled            → silently back to pre-roll. NO notify: the player chose to
   *                          dismiss the prompt; an error toast would be a lie.
   *   waiting              → waiting state carrying the engine's message. No ribbon,
   *                          no "Salvage again" (that would re-enter the time gate).
   *   success + results    → success ribbon, quiet reload, selection HELD.
   *   !success             → surface the message (this is also the misconfigured shape).
   *
   * NO ORDER IS THREADED INTO THE OPTIONS BAG. The engine captures the player's order
   * onto the run record at start, reading the standing preference exactly once, there.
   * Threading one here would reintroduce the executing-user read that capture exists to
   * prevent. Writing the standing preference is the UI's whole job — which is why this
   * FLUSHES the pending debounced write first: without that, a player who reorders and
   * immediately presses Salvage starts a run inside the debounce window and the engine
   * captures the STALE order.
   *
   * A rejected flush aborts the salvage. The store has already reverted
   * the row and announced the revert, so proceeding would consume the component against
   * an order the player can see was undone. Nothing is consumed; they retry deliberately.
   *
   * Routes through the selected participation, never the primary: the acting
   * `(systemId, componentId, targetActorId)` and the depleted basis are the acting
   * participation's own — a system-B salvage on a divergent-roles card must consume B's
   * documents and reflect B's remaining stock, not the card union.
   *
   * @param {string} systemId The acting participation's system id.
   * @param {string} componentId The acting participation's component id.
   * @returns {Promise<{success: boolean, cancelled?: boolean, message?: string}>}
   */
  async function salvage(systemId, componentId, alone = false) {
    if (!systemId || !componentId || salvagingKey) return { success: false };
    const participation = resolveActingParticipation(systemId, componentId);
    if (!participation) return { success: false };
    const row = selectedItem?.();

    salvagingKey = componentId;
    try {
      const flush = await flushOrder?.();
      if (flush?.ok === false) {
        // The flush already reverted and announced it, so consume nothing.
        return { success: false, message: orderAnnouncement?.() ?? '' };
      }
      const ownerId = participation.salvage?.targetActorId ?? null;
      if (alone !== true && intercept('salvage', { systemId, subjectId: componentId, ownerId, args: {}, alone: () => salvage(systemId, componentId, true) })) return { success: false, cancelled: true };
      const result = await services?.salvageComponent?.({
        // The first owned actor holding the acting participation's documents.
        actorId: participation.salvage?.targetActorId ?? null,
        systemId,
        componentId,
        interactive: true,
      });
      notifyAdditionalDice(result, services, salvagingActorName(row, participation));
      return await recordOutcome(result, row, systemId, componentId);
    } catch (error) {
      const message = loggedSalvageFailure(error);
      salvageResult = null;
      services?.notify?.(message);
      return { success: false, message };
    } finally {
      salvagingKey = null;
    }
  }

  /** Dispatch the facade's four outcomes onto the panel's state, and return the result verbatim. */
  async function recordOutcome(result, row, systemId, componentId) {
    if (result?.cancelled === true) {
      salvageResult = null;
      return result;
    }
    // Read the engine's explicit `waiting: true` flag rather than
    // inferring the time-gated state from `results == null` — one derivation of
    // one fact, matching `classifySalvageOutcome` (`BulkSalvageService.js`).
    if (result?.waiting === true) {
      salvageResult = { systemId, componentId, state: 'waiting', message: result?.message ?? '' };
      await reload?.(true);
      return result;
    }
    if (result?.success === true) {
      await holdSalvagedRow(row, successSnapshot(result, systemId, componentId));
      return result;
    }
    // A rolled failure carries the executed `check` projection
    // (`publishSalvageFailure`); a refusal before any roll — missing
    // materials, missing tools, misconfigured, a definite consumption refusal — never
    // sets that key, and stays toast-only exactly as before.
    if (result?.message) services?.notify?.(result.message);
    if (result?.check) {
      // A rolled failure can still consume the component and award a failure result.
      await holdSalvagedRow(row, failureSnapshot(result, systemId, componentId));
    } else {
      salvageResult = null;
    }
    return result ?? { success: false };
  }

  /** A rolled outcome: hold the salvaged row under its result across the reload, then reconcile. */
  async function holdSalvagedRow(row, snapshot) {
    // Held before the reload, not only after: the flush at that await would otherwise resolve the
    // selection to the listing's first row and bounce the inspector off the Salvage tab. The held
    // row's stale count is corrected below.
    heldItem = row;
    holdSelection?.(row?.key ?? null);
    salvageResult = snapshot;
    await reload?.(true);
    // Reconcile the held snapshot with post-salvage reality.
    // The live listing now reflects the consumed stock: when the last copy was
    // broken down the CARD is GONE (remaining 0); otherwise the fresh live row still
    // exists (found by its stable card KEY, not the acting componentId — the acting
    // participation's component id is not the card's top-level id on a multi-system
    // card) and `selectedItem` prefers it. Carry the TRUE remaining onto the held row
    // so a depleted participation reads "None remaining" and withholds "Salvage
    // again" — scoped to the acting participation, never the card union.
    //
    // The card key could in principle shift if depleting one participation changed the
    // salvageable-biased primary — but that cannot surface a stale row today: the
    // primary bias keys on salvageability (which salvaging never changes), and
    // `ingredientQuantity` is effectively always 1 (per DOMAIN.md, no UI authors it), so
    // a partial multi-participation depletion that leaves the card present under a
    // different primary key is unreachable. A bounded edge, not an oversight.
    const liveRow = (rows?.() ?? []).find((entry) => entry?.key === row?.key) ?? null;
    heldItem = reconcileHeldRow(row, liveRow, snapshot.systemId, snapshot.componentId);
  }

  return {
    get salvagingKey() {
      return salvagingKey;
    },
    get salvageResult() {
      return salvageResult;
    },
    get heldItem() {
      return heldItem;
    },
    get firedComplications() {
      return firedComplications;
    },
    salvage,
    resetSalvage: clearRibbon,
    clearRibbon,
  };
}
