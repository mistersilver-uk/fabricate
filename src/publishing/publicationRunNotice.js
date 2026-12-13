/**
 * The one localized notification a publication run ends with: a line per module that was refused,
 * imported or blocked by a name collision, a line per authoring-world module in a Repair run, and
 * a warning level whenever anything failed. A run with nothing to report notifies nothing.
 */

const REFUSAL_KEYS = Object.freeze({
  unreadable: 'FABRICATE.Publications.Outcome.Unreadable',
  unsupportedFormat: 'FABRICATE.Publications.Outcome.UnsupportedFormat',
  invalidManifest: 'FABRICATE.Publications.Outcome.InvalidManifest',
  wrongGameSystem: 'FABRICATE.Publications.Outcome.WrongGameSystem',
  invalidModuleVersion: 'FABRICATE.Publications.Outcome.InvalidModuleVersion',
  failed: 'FABRICATE.Publications.Outcome.Failed',
  aborted: 'FABRICATE.Publications.Outcome.Aborted',
});

function countResults(systems) {
  const counts = { installed: 0, failed: 0, collisions: 0 };
  for (const system of Object.values(systems)) {
    if (system.result === 'installed') counts.installed += 1;
    if (system.result === 'failed') counts.failed += 1;
    if (system.status === 'nameCollision') counts.collisions += 1;
  }
  return counts;
}

/** The line reporting `moduleId`'s `entry`, and whether it is a failure; `null` for no line. */
function moduleLine({ localize, modules }, moduleId, entry, repair) {
  const module = modules.title(moduleId) || moduleId;
  if (repair && entry.outcome === 'authoringWorld') {
    return {
      failure: false,
      message: localize('FABRICATE.Publications.Summary.AuthoringWorld', { module }),
    };
  }
  const refusalKey = REFUSAL_KEYS[entry.outcome];
  if (refusalKey) {
    const reason = localize(refusalKey);
    return {
      failure: true,
      message: localize('FABRICATE.Publications.Summary.Refused', { module, reason }),
    };
  }
  const counts = countResults(entry.systems);
  if (counts.installed + counts.failed + counts.collisions === 0) return null;
  const message = localize('FABRICATE.Publications.Summary.Module', { module, ...counts });
  return { failure: counts.failed + counts.collisions > 0, message };
}

/**
 * Notify the run's `summary` through `seams.notify(level, message)`; `writeFailed` adds a warning
 * and `repair` reports the modules published from this world.
 */
export function notifyRunSummary(seams, summary, { writeFailed = false, repair = false } = {}) {
  const lines = Object.entries(summary.modules)
    .map(([moduleId, entry]) => moduleLine(seams, moduleId, entry, repair))
    .filter(Boolean);
  if (writeFailed) {
    lines.push({
      failure: true,
      message: seams.localize('FABRICATE.Publications.Summary.WriteFailed'),
    });
  }
  if (lines.length === 0) return;
  const level = lines.some((line) => line.failure) ? 'warn' : 'info';
  seams.notify(level, lines.map((line) => line.message).join(' '));
}
