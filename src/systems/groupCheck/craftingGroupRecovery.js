/**
 * Closing a crafting group check whose host run's execution journal was interrupted
 * (`data-models/spec.md` § Group Check Recovery). Commands run one at a time under the claim, so
 * an unsettled journal read under it belongs to an operation that is no longer running: a GM's
 * cancel moves it whole to `recoveredExecutionJournal`, then settles the check from it.
 */
import { forcedDeletionEntry } from '../../config/flags.js';
import { incrementRunRevision } from '../runLifecycleState.js';

/** Whether the run's execution journal is mid-operation or needs recovery. */
export const journalUnsettled = (run) =>
  run?.executionJournal != null && run.executionJournal.status !== 'committed';

/** Whether the run waits for a GM to close it: its journal is unsettled, or was moved aside. */
export const recoveryPending = (run) =>
  journalUnsettled(run) || run?.recoveredExecutionJournal != null;

const RESULT_KINDS = new Set(['awardResults', 'awardRewards']);
const STOCK_KINDS = new Set(['consumeIngredients', 'spendCurrency']);
const effectsOf = (journal) => (Array.isArray(journal?.effects) ? journal.effects : []);
const phaseOf = (journal, kind) => effectsOf(journal).find((e) => e.kind === kind)?.phase ?? null;

/**
 * Moves the unsettled journal to `recoveredExecutionJournal` and deletes `executionJournal`, in
 * one write. A journal already moved is first deleted on its own, so no key of it survives the
 * merge a flag write makes.
 */
export async function moveUnsettledJournal(manager, actor, runId) {
  const parent = `flags.fabricate.fabricate.${manager._flagKey}.active.${runId}`;
  const write = async (change, keys) => {
    manager.invalidateCache?.(actor.id);
    const container = manager._getContainer(actor);
    const stored = container.active?.[runId];
    if (!stored) return null;
    container.active[runId] = change(stored);
    incrementRunRevision(container.active[runId]);
    const flagPatch = () => Object.fromEntries(keys.map((key) => forcedDeletionEntry(parent, key)));
    await manager._persist(actor, container, { flagPatch });
    manager.invalidateCache?.(actor.id);
    return manager.getActiveRun?.(actor, runId) ?? null;
  };
  const current = manager.getActiveRun?.(actor, runId);
  if (current?.recoveredExecutionJournal != null) {
    await write(
      ({ recoveredExecutionJournal: _dropped, ...rest }) => rest,
      ['recoveredExecutionJournal']
    );
  }
  return write(
    ({ executionJournal, ...rest }) => ({ ...rest, recoveredExecutionJournal: executionJournal }),
    ['executionJournal']
  );
}

/** Rows of a take's consume effects: the applied ones, and the confirmed part of an interrupted one. */
function takenRows(journal) {
  return effectsOf(journal)
    .filter((effect) => effect.kind === 'consumeIngredients')
    .flatMap((effect) => {
      const identity = (uuid) =>
        (Array.isArray(effect.planned) ? effect.planned : []).find((p) => p?.itemUuid === uuid)
          ?.ingredient ?? null;
      const componentId = (ingredient) =>
        ingredient?.match?.componentId ?? ingredient?.componentId ?? ingredient?.systemItemId;
      if (effect.phase === 'applied') {
        return (effect.receipt?.consumedItems ?? []).map((entry) => ({
          actorUuid: entry.actorUuid,
          itemUuid: entry.itemUuid,
          name: entry.data?.name ?? null,
          img: entry.data?.img ?? null,
          quantity: entry.quantity,
          componentId: componentId(entry.ingredient ?? identity(entry.itemUuid)) ?? null,
        }));
      }
      return (effect.receipt?.confirmed ?? []).map((entry) => ({
        ...entry,
        componentId: entry.componentId ?? componentId(identity(entry.itemUuid)) ?? null,
      }));
    });
}

/** The currency a take spent, as its applied spend receipt settled it. */
function takenSpends(journal) {
  const spend = effectsOf(journal).find((effect) => effect.kind === 'spendCurrency');
  return spend?.phase === 'applied' ? (spend.receipt?.settledSpends ?? []) : [];
}

/** The settlement of an interrupted take: what it took goes back when the check returns it. */
function takeSettlement(journal, { returning, prepared }) {
  const uncertain = effectsOf(journal).some(
    (effect) => STOCK_KINDS.has(effect.kind) && effect.phase === 'applying'
  );
  const stageStarted = phaseOf(journal, 'startCraftingStage') === 'applied' && prepared;
  const rows = stageStarted ? (prepared.consumedSummary ?? []) : takenRows(journal);
  const spends = stageStarted ? (prepared.currencySpends ?? []) : takenSpends(journal);
  return {
    status: 'cancelled',
    returning,
    rows: returning ? rows : [],
    spends: returning ? spends : [],
    uncertain: returning && uncertain && !stageStarted,
  };
}

/**
 * What a failed craft still owes under the failure-consumption setting: its own return of the
 * materials, whole while it has not begun, and uncertain once it has unless it all came back.
 */
function owedByFailure(journal) {
  const refund = effectsOf(journal).find((effect) => effect.kind === 'refundStageConsumption');
  if (refund?.phase === 'planned') {
    const { items = [], currencySpends = [] } = refund.planned ?? {};
    return { returning: true, rows: items, spends: currencySpends, uncertain: false };
  }
  const { restoreFailures, currencyRefunded } = refund?.receipt ?? {};
  const whole = refund?.phase === 'applied' && !restoreFailures && currencyRefunded !== false;
  return { returning: Boolean(refund), rows: [], spends: [], uncertain: Boolean(refund) && !whole };
}

/**
 * The settlement of an interrupted craft: finished when a result was made, with the status its
 * result gives, and cancelled otherwise. It is uncertain while any item or currency write was
 * applying, and returns only what a failed craft still owes.
 */
function craftSettlement(journal) {
  const effects = effectsOf(journal);
  const finalize = effects.find((effect) => effect.kind === 'finalizeCraftingStage');
  const made = effects.some((e) => RESULT_KINDS.has(e.kind) && e.phase === 'applied');
  const cutOff = effects.some((e) => e !== finalize && e.phase === 'applying');
  const owed = owedByFailure(journal);
  const settlement = { ...owed, uncertain: owed.uncertain || cutOff };
  if (!made) return { ...settlement, status: 'cancelled' };
  const status = finalize?.planned?.succeeded === true ? 'succeeded' : 'failed';
  return { ...settlement, status, closeReason: 'finished' };
}

/** The settlement an interrupted close left: its own intent, and its return unless that began. */
function closeSettlement(journal) {
  const intent = journal.intent ?? {};
  const ret = effectsOf(journal).find((effect) => effect.kind === 'returnGroupMaterials');
  const pending = !ret || ret.phase === 'planned';
  return {
    status: intent.status ?? 'cancelled',
    closeReason: intent.closeReason,
    returning: intent.returning === true,
    rows: pending ? (ret?.planned?.rows ?? []) : [],
    spends: pending ? (ret?.planned?.currencySpends ?? []) : [],
    uncertain: intent.uncertain === true || ret?.phase === 'applying',
    returned: ret?.phase === 'applied' ? (ret.receipt ?? null) : null,
  };
}

/**
 * How a GM's close settles the check from the run's recovered journal: `{ status, closeReason?,
 * returning, rows, spends, uncertain, returned? }`. `returning` is the check's own rule: nothing
 * comes back once a stage or final roll is recorded.
 */
export function recoveredSettlement(run, { returning, prepared }) {
  const journal = run.recoveredExecutionJournal;
  if (journal?.intent?.kind === 'groupCancel') return closeSettlement(journal);
  if (journal?.intent?.trigger === 'start') return takeSettlement(journal, { returning, prepared });
  return craftSettlement(journal);
}
