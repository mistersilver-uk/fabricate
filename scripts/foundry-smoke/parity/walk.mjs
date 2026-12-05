/**
 * One row of the parity walk (issue 3212). A row that starts from the seed is reseeded first, and
 * a recorded row's `after` runs even when its record threw or timed out, so no row's writes reach
 * a later one. Each collaborator is the capture's own, already bounded by the row budget.
 */
export async function walkRow(row, { entries, reseed, drive, record, restore }) {
  if (row.startsFromSeed) await reseed();
  const shown = await drive();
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
