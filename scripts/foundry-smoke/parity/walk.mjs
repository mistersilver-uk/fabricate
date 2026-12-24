/**
 * One row of the parity walk. A row that starts from the seed is reseeded first, and a row whose
 * world is made once for several rows (`row.setup`) has it made before its drive, under a budget
 * of its own, so a slow shared world does not spend the row's. A recorded row's `after` runs even
 * when its record threw or timed out, and a drive that timed out but lands later (`settle`) has its
 * `after` run once, before the row fails, so no row's writes reach a later one. Each collaborator
 * is the capture's own, already bounded by its budget.
 */
export async function walkRow(row, { entries, reseed, setup, drive, settle, record, restore }) {
  if (row.startsFromSeed) await reseed();
  if (row.setup) await setup();
  let shown;
  try {
    shown = await drive();
  } catch (error) {
    throw await restoreLateDrive(error, { settle, restore });
  }
  if (shown.unreachable) {
    entries.push({ id: row.id, status: 'unreachable', reason: shown.unreachable });
    return;
  }
  let failure = null;
  try {
    await record(shown);
  } catch (error) {
    failure = error;
  }
  if (shown.after) failure = await restoreAfterRecord(restore, shown.after, failure);
  if (failure) throw failure;
}

/** Run `after`; answers the record's failure, joined by the restore's when both failed. */
async function restoreAfterRecord(restore, after, failure) {
  try {
    await restore(after);
    return failure;
  } catch (error) {
    if (!failure) return error;
    return new Error(`${failure.message}; its restore then failed: ${error.message}`);
  }
}

/**
 * A drive that timed out (`error.straggler`) may land later with an `after` to run: wait for it
 * through `settle` (answers `{ settled, value }`, bounded by the capture) and run that `after`
 * once. Answers the error to fail the row with, joined by the restore's when that failed too.
 */
async function restoreLateDrive(error, { settle, restore }) {
  if (!error?.straggler || !settle) return error;
  const late = await settle(error);
  if (!late?.settled || typeof late.value?.after !== 'function') return error;
  try {
    await restore(late.value.after);
    return Object.assign(error, { lateRestored: true });
  } catch (restoreError) {
    return Object.assign(
      new Error(`${error.message}; its late restore then failed: ${restoreError.message}`),
      { straggler: error.straggler, causes: [error, restoreError] }
    );
  }
}
