/**
 * The crafting run time half of the companion contract on `game.fabricate`:
 * `advanceCraftingRunTime`. Method shorthand, for the reason `./gatheringFacade.js` states.
 */

import {
  RUN_TIME_ADVANCE_MESSAGE_KEYS,
  RUN_TIME_ADVANCE_OUTCOMES,
  runTimeAdvanceReplyResult,
  runTimeAdvanceRequestRefusal,
  runTimeAdvanceResult,
} from '../systems/companionRunTimeContract.js';

const GATE_KEYS = Object.freeze({
  gmOnlyKey: RUN_TIME_ADVANCE_MESSAGE_KEYS.gmOnly,
  noActorKey: RUN_TIME_ADVANCE_MESSAGE_KEYS.noActor,
});

const { advanced, advanceFailed } = RUN_TIME_ADVANCE_OUTCOMES;

export const craftingTimeFacade = {
  /**
   * GM-only; § The Crafting Run Time Advance. The write happens on the active GM's client, under
   * the Journal run authority's claim, and a time actually used then requests the due scan.
   */
  async advanceCraftingRunTime({
    actorId = null,
    runId = null,
    seconds = null,
    expectedRevision = null,
  } = {}) {
    const gate = this._requireGmActor(actorId, GATE_KEYS);
    if (gate.outcome || this.ready !== true) {
      return runTimeAdvanceResult(gate.outcome ?? 'notReady');
    }
    const refused = runTimeAdvanceRequestRefusal({ runId, seconds, expectedRevision });
    if (refused) return runTimeAdvanceResult(refused);
    const service = this.journalRunCommands;
    if (typeof service?.executeJournalRunCommand !== 'function') {
      return runTimeAdvanceResult(advanceFailed, { detail: 'authority-unavailable' });
    }
    let reply;
    try {
      reply = await service.executeJournalRunCommand(
        {
          actorUuid: gate.actor.uuid,
          runType: 'crafting',
          runId,
          expectedRevision,
          action: 'advanceTime',
          payload: { seconds },
        },
        { interactive: false }
      );
    } catch (error) {
      return runTimeAdvanceResult(advanceFailed, { detail: String(error?.message ?? error) });
    }
    const result = runTimeAdvanceReplyResult(reply);
    if (result.outcome === advanced) void this._requestDueCraftingScan();
    return result;
  },

  /** The due scan world time would run, at the current world time; each due execute goes through the authority. */
  async _requestDueCraftingScan() {
    try {
      const worldTime = Number(game.time?.worldTime || 0);
      return await this.craftingEngine?.processVersionedWorldTime?.({ worldTime });
    } catch (error) {
      console.error('Fabricate | Failed to run the due crafting scan', error);
      return null;
    }
  },
};
