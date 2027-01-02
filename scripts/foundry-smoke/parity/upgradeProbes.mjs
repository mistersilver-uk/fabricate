/**
 * What the upgrade rows assert, over two {@link worldSnapshot}s taken around a reload: pure, so the
 * Node side judges what the page stored. Each answers a list of problems, empty when it holds.
 */

const MODES = new Set(['simple', 'd100', 'routed', 'progressive']);
const NOTICE_LABEL = '1.38.0 gathering system modes';
/** The console line `logMigrationNoticeDetail` writes before each notice's detail. */
const NOTICE_DETAIL_PREFIX = 'Fabricate | migration notice detail:';

const list = (value) => (Array.isArray(value) ? value : []);
const slicesOf = (snapshot) => snapshot?.gatheringConfig?.systems ?? {};
const rowIds = (task) =>
  [...list(task?.dropRows), ...list(task?.itemDrops)].map((row) => row?.id).filter(Boolean);

/** Every crafting system stores a valid gathering mode and a boolean check switch, off for Simple. */
export function storedModeProblems(snapshot) {
  const slices = slicesOf(snapshot);
  const problems = [];
  for (const system of list(snapshot?.systems)) {
    const mode = slices[system?.id]?.resolutionMode;
    const enabled = system?.gatheringCraftingCheck?.enabled;
    if (!MODES.has(mode)) problems.push(`${system?.name}: stores the mode ${JSON.stringify(mode)}`);
    if (typeof enabled !== 'boolean') {
      problems.push(`${system?.name}: stores the check switch ${JSON.stringify(enabled)}`);
    } else if (mode === 'simple' && enabled) {
      problems.push(`${system?.name}: Simple with its check on`);
    }
  }
  return problems;
}

/** Each result set and drop row of `task` no longer in `kept`, its later self. */
function missingParts(task, kept) {
  const groups = new Set(list(kept.resultGroups).map((group) => group?.id));
  const rows = new Set(rowIds(kept));
  return [
    ...list(task.resultGroups)
      .filter((group) => !groups.has(group?.id))
      .map((group) => `result set ${group?.id} of ${task.id} is gone`),
    ...rowIds(task)
      .filter((row) => !rows.has(row))
      .map((row) => `drop row ${row} of ${task.id} is gone`),
  ];
}

/** Each authored task, result set and drop row of `before` still in `after`, by id. */
export function missingAuthored(before, after) {
  const now = slicesOf(after);
  const problems = [];
  for (const [systemId, slice] of Object.entries(slicesOf(before))) {
    const tasks = new Map(list(now[systemId]?.tasks).map((task) => [task?.id, task]));
    for (const task of list(slice?.tasks)) {
      const kept = tasks.get(task?.id);
      if (!kept) {
        problems.push(`task ${task?.id} of ${systemId} is gone`);
        continue;
      }
      problems.push(...missingParts(task, kept));
    }
  }
  return problems;
}

/** The tasks still storing their own reward selection, which 1.41.0 drops. */
export const ownRewardSelections = (world) =>
  Object.values(slicesOf(world))
    .flatMap((slice) => list(slice?.tasks))
    .filter((task) => task?.itemSelectionMode !== undefined)
    .map((task) => task.id);

/** Each task of `before` stored the same in `after` apart from its own mode, which 1.38.0 drops,
 * its sets' tier ids, which 1.39.0 writes, and its own reward selection, which 1.41.0 drops; and
 * on as before when it was on. */
export function changedTasks(before, after) {
  const now = slicesOf(after);
  const unlisted = (group) => {
    const { checkOutcomeIds: _ids, ...rest } = group ?? {};
    return rest;
  };
  const strip = ({ resolutionMode: _own, itemSelectionMode: _selection, resultGroups, ...rest }) =>
    JSON.stringify({
      ...rest,
      ...(resultGroups && { resultGroups: list(resultGroups).map(unlisted) }),
    });
  const problems = [];
  for (const [systemId, slice] of Object.entries(slicesOf(before))) {
    const tasks = new Map(list(now[systemId]?.tasks).map((task) => [task?.id, task]));
    for (const task of list(slice?.tasks)) {
      const kept = tasks.get(task?.id);
      if (!kept) problems.push(`task ${task?.id} of ${systemId} is gone`);
      else if (strip(kept) !== strip(task)) problems.push(`task ${task.id} of ${systemId} changed`);
      else if (task.enabled !== false && kept.enabled === false) {
        problems.push(`task ${task.id} of ${systemId} was switched off`);
      }
    }
  }
  return problems;
}

/** The stored world itself, every byte: a reload that migrates nothing writes nothing. */
export const sameWorld = (before, after) =>
  JSON.stringify(before) === JSON.stringify(after) ? [] : ['the stored world changed'];

/** The 1.38.0 notice's console detail lines among `lines`. */
export const noticeDetails = (lines) =>
  list(lines).filter(
    (line) => line.startsWith(NOTICE_DETAIL_PREFIX) && line.includes(NOTICE_LABEL)
  );

/** In-page: every toast Foundry shows, as `{ text, severity }`. */
export function toastFacts() {
  return [...document.querySelectorAll('#notifications .notification')].map((node) => ({
    text: node.textContent.trim().replaceAll(/\s+/g, ' '),
    severity: ['error', 'warning', 'info', 'success'].find((name) => node.classList.contains(name)),
  }));
}

/** In-page: how many of `actorId`'s items are named `name`, quantities summed. */
export function heldCount({ actorId, name }) {
  return game.actors
    .get(actorId)
    .items.filter((item) => item.name === name)
    .reduce((sum, item) => sum + (Number(item.system?.quantity) || 1), 0);
}

/**
 * In-page: wait, counting turns, until `runId` of `actorId` leaves `waitingTime`; answers
 * `{ status, awarded, planned }`, or null when no run is found. A versioned run's history is saved
 * before its effects, so its `createdResults` is a plan (`planned`); what it awarded is the applied
 * receipt of its execution journal's `results` effect, read as the Journal's history reads it
 * (`gatheringActualAwards`), each `name x quantity`, or null while no applied receipt is stored.
 */
export async function awaitRunSettled({ actorId, runId, turns = 120 }) {
  const read = () =>
    game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId) ?? null;
  const receipt = (run) => {
    const effects = (run?.executionJournal?.effects ?? []).filter(
      (effect) => effect?.effectId === 'results' && effect?.kind === 'createGatheredResults'
    );
    if (effects.length !== 1 || effects[0].phase !== 'applied') return null;
    return Array.isArray(effects[0].receipt) ? effects[0].receipt : null;
  };
  let run = read();
  for (
    let turn = 0;
    turn < turns && (run?.status === 'waitingTime' || (run && receipt(run) === null));
    turn += 1
  ) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    run = read();
  }
  if (!run) return null;
  const listed = (entries) => entries.map((entry) => `${entry?.name} x${entry?.quantity}`);
  const awarded = receipt(run);
  return {
    status: run.status,
    awarded: awarded ? listed(awarded) : null,
    planned: listed(run.createdResults ?? []),
  };
}

/**
 * In-page: what the Journal's history detail lists as produced, one text per row: each item row of
 * its produced sections, and each entry of a d100 run's yield scale (name, evidence and quantity).
 */
export function journalProduced(root) {
  const detail = document.querySelector(`${root} [data-journal-history-detail]`);
  if (!detail) return [];
  return [
    ...detail.querySelectorAll(
      ':scope [data-history-items$="produced"] [data-list-row], :scope [data-yield-entry]'
    ),
  ].map((row) => row.textContent.trim().replaceAll(/\s+/g, ' '));
}

/** The stand-in `noticeCopy` formats each toast count as, so a toast is known by its copy key. */
export const COUNT_MARK = '\u{2063}count\u{2063}';

/**
 * In-page: the notice's toast clauses from the live language file: the lead, and the switched-off
 * and converted counts as `{ one, many }`, `many` with its count formatted as `mark`; and the
 * reason each of `markers` (`{ mode, reason }`, as a switched-off task stores them) gives, worded
 * by the task editor's own callout keys. A key with no copy answers `null`, so the rows never
 * match an unformatted key.
 */
export function noticeCopy({ mark, markers = [] }) {
  const prefix = 'FABRICATE.Migration.GatheringSystemModes';
  const known = (key, text) => (text && text !== key ? text : null);
  const format = (key, data = {}) => known(key, game.i18n.format(key, data));
  const counted = (name) => ({
    one: format(`${prefix}.${name}One`),
    many: format(`${prefix}.${name}Many`, { count: mark }),
  });
  const modeKeys = {
    simple: 'FABRICATE.Admin.Manager.GatheringMode.Simple.Label',
    d100: 'FABRICATE.Admin.Manager.GatheringMode.D100.Label',
    routed: 'FABRICATE.Admin.Manager.GatheringMode.Routed.Label',
    progressive: 'FABRICATE.Admin.Manager.GatheringMode.Progressive.Label',
    straight: 'FABRICATE.Admin.Manager.Environment.Tasks.Resolution.Straight',
  };
  const mode = (value) => (modeKeys[value] ? format(modeKeys[value]) : null);
  return {
    lead: format(`${prefix}.Lead`),
    switchedOff: counted('SwitchedOff'),
    converted: counted('Converted'),
    reasons: markers.map((marker) =>
      format(`FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason.${marker?.reason}`, {
        old: mode(marker?.mode),
      })
    ),
  };
}

const escapeRegExp = (text) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/** The count `text` gives where `template` holds `mark`, or null when `text` does not say it. */
function countFrom(text, template, mark = COUNT_MARK) {
  if (typeof template !== 'string' || !template.includes(mark)) return null;
  const pattern = new RegExp(escapeRegExp(template).replace(escapeRegExp(mark), String.raw`(\d+)`));
  const match = pattern.exec(String(text ?? ''));
  return match ? Number(match[1]) : null;
}

/**
 * The count `text` states by one of `clause`'s keys (`{ one, many }` from {@link noticeCopy}): 1 for
 * the One clause, the formatted count for the Many one, null when it states neither.
 */
export function countIn(text, clause, mark = COUNT_MARK) {
  const many = countFrom(text, clause?.many, mark);
  if (many !== null) return many;
  return typeof clause?.one === 'string' && String(text ?? '').includes(clause.one) ? 1 : null;
}

/** The toasts among `toasts` that carry any of the notice's toast clauses. */
export const gatheringNoticeToasts = (toasts, copy) =>
  list(toasts).filter(
    (toast) =>
      (typeof copy?.lead === 'string' && String(toast?.text ?? '').includes(copy.lead)) ||
      countIn(toast?.text, copy?.switchedOff) !== null ||
      countIn(toast?.text, copy?.converted) !== null
  );

/**
 * In-page: whether a warning toast is drawn inside `#notifications` right now: the frame's rect,
 * and each warning's text, rect, opacity and whether it lies inside the frame.
 */
export function noticeFrame() {
  const frame = document.querySelector('#notifications');
  const box = (node) => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  };
  if (!frame) return { frame: null, warnings: [] };
  const outer = box(frame);
  const warnings = [...frame.querySelectorAll('.notification.warning')].map((node) => {
    const rect = box(node);
    const style = getComputedStyle(node);
    return {
      text: node.textContent.trim().replaceAll(/\s+/g, ' '),
      rect,
      opacity: Number(style.opacity),
      shown: style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0,
      inside:
        rect.left >= outer.left - 1 &&
        rect.top >= outer.top - 1 &&
        rect.left + rect.width <= outer.left + outer.width + 1 &&
        rect.top + rect.height <= outer.top + outer.height + 1,
    };
  });
  return { frame: outer, warnings };
}

/** In-page: the name of the world item `id`, or null. */
export function itemName(id) {
  return game.items.get(id)?.name ?? null;
}

/** In-page: `runId` of `actorId` as the GM reads it now: `{ status, completionMode }`, or null. */
export function runState({ actorId, runId }) {
  const run = game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId);
  return run ? { status: run.status, completionMode: run.completionMode ?? null } : null;
}

/**
 * In-page: everything a gathering start could spend or leave, for `actorId` in `environmentId`:
 * the actor as stored (its items, stamina and flags, without edit stamps), its active and past
 * runs, the environment as stored (its node counts) and the chat log's length.
 */
export function spentState({ actorId, environmentId }) {
  const actor = game.actors.get(actorId);
  const stored = actor?.toObject() ?? null;
  if (stored) {
    delete stored._stats;
    for (const item of stored.items ?? []) delete item._stats;
  }
  const runs = game.fabricate.getGatheringRunManager();
  const environment = game.fabricate.getGatheringEnvironmentStore().get(environmentId);
  return JSON.stringify({
    actor: stored,
    active: actor ? runs.getActiveRuns(actor).map((run) => run.id) : null,
    history: actor ? runs.getRunHistory(actor).length : null,
    environment: environment ?? null,
    messages: game.messages.size,
  });
}

/**
 * In-page: the player's gathering listing under `root`: each task row's id, blocked flag and
 * callout chip labels, the selected task's attempt state, and the labels `chipKey` (a row chip's
 * word or two) and `reasonKey` (the inspector's reason) localize to.
 */
export function listingFacts({ root, chipKey, reasonKey }) {
  const app = document.querySelector(root);
  const text = (element) => (element?.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
  const attempt = app?.querySelector(
    ':scope [data-gathering-task-detail] [data-gathering-attempt]'
  );
  return {
    label: game.i18n.localize(chipKey),
    reason: game.i18n.localize(reasonKey),
    rows: [...(app?.querySelectorAll(':scope .gathering-task-row') ?? [])].map((row) => ({
      taskId: row.dataset.taskId,
      blocked: row.dataset.blocked === 'true',
      chips: [...row.querySelectorAll(':scope [data-gathering-callouts] > *')].map(text),
    })),
    attempt: attempt
      ? {
          blocked: attempt.dataset.gatheringAttemptBlocked === 'true',
          reason: attempt.getAttribute('title') ?? '',
        }
      : null,
  };
}
