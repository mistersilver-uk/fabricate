/**
 * The upgrade rows: the gathering mode election (migration 1.38.0) as a GM meets it. Each world is
 * stored as 1.37.0 left it (`upgradeSeed.mjs`) and the GM client is reloaded, so the module runs
 * the migration on boot; nothing calls it directly. The rows walk last, as each reload migrates
 * every system that stores no mode.
 *
 * Before the first reload the world reads as one whose migration has not run, so a system with no
 * stored mode has none. The rows that show one (`awaitingRows.mjs`, and the player's listing,
 * GA36) are recorded there, set up in-session, the only time a 1.38.0 client can show one; then
 * the d100 world is upgraded (GA22) and its player can gather (GA37), then the mixed one
 * (GA23-GA31), then a 1.37.0 bundle is imported (GA32) and a system created (GA33, GA34). Each
 * world is made once, by the first row's setup; a row that writes removes what it wrote.
 */

import {
  M,
  TASK_EDITOR,
  gatheringChecks,
  gatheringSection,
  restoring,
  seeded,
  shown,
  taskEditor,
} from './gatheringNav.mjs';
import { storeCheckEnabled } from './gatheringSeed.mjs';
import { startTimedRun, patchGatheringSlice } from './gatheringWrites.mjs';
import {
  MANAGER,
  PLAYER_APP,
  PLAYER_SIZE,
  SYSTEMS_LIBRARY,
  closeApplication,
  openManager,
  openPlayerApp,
  returnToLibrary,
  selectWorkpiece,
} from './nav.mjs';
import { expectFacts, expectSettledAbsence, expectState, once } from './rowState.mjs';
import {
  COUNT_MARK,
  awaitRunSettled,
  changedTasks,
  countIn,
  gatheringNoticeToasts,
  heldCount,
  itemName,
  journalProduced,
  listingFacts,
  missingAuthored,
  noticeCopy,
  noticeDetails,
  ownRewardSelections,
  noticeFrame,
  runState,
  sameWorld,
  spentState,
  storedModeProblems,
  toastFacts,
} from './upgradeProbes.mjs';
import {
  OLD_VERSION,
  RELEASED_SNAPSHOT_KEYS,
  UPGRADED_VERSION,
  attemptStart,
  clearRun,
  convertedRowId,
  deleteSystemsExcept,
  fabricateWorldSettings,
  legacyBundle,
  releasedRunSnapshot,
  seedUpgradeWorld,
  storeMigrationVersion,
  storeRunSnapshot,
  storedRunSnapshot,
  upgradeSeedSpec,
  worldSnapshot,
} from './upgradeSeed.mjs';

export const SPEC = upgradeSeedSpec();
const SECTION = `${M} [data-gathering-mode-section]`;
const CURRENT = (mode) =>
  `${SECTION} [data-gathering-mode-option="${mode}"].is-active [data-radio-card-badge]`;
const BROWSER = `${M} [data-gathering-tasks-browser]`;
const ROW_IN = (taskId) => `[data-gathering-task-id="${taskId}"]`;
const CHIP_IN = '[data-gathering-task-switched-off]';
const RAIL_IN = '[data-checks-rail="gathering"]';
const REPORT = `${M} [data-import-report]`;
const NOTIFICATIONS = '#notifications';
const TIMED_SECONDS = 2 * 60 * 60;
const MIXED = SPEC.mixed;

const LEGACY_NOTE =
  'Recorded with the world stored at 1.37.0 before the reload that upgrades it: the only view a ' +
  '1.38.0 client gives a system with no stored mode, as in a world whose migration was deferred.';

const PRIMARY = `${PLAYER_APP} [data-journal-detail] [data-run-action="primary"]`;
const ROLL_SUBMIT = '[data-roll-prompt] button[type="submit"]';

/** Every task's stored switch-off marker in `snapshot`, as `{ taskId, mode, reason }`. */
const markersIn = (snapshot) =>
  Object.values(snapshot?.gatheringConfig?.systems ?? {}).flatMap((slice) =>
    (slice?.tasks ?? [])
      .filter((task) => task?.modeSwitchOff)
      .map((task) => ({ taskId: task.id, ...task.modeSwitchOff }))
  );

/** The markers one reload added: the notice names no task that was switched off before it. */
export const markersAdded = (before, after) => {
  const known = new Set(markersIn(before).map((marker) => marker.taskId));
  return markersIn(after).filter((marker) => !known.has(marker.taskId));
};

/**
 * The notice checks a reload without one must pass. The toast is known by its copy key, read from
 * the live language file, so a copy that failed to load fails the row rather than passing it.
 */
const noNotice = ({ copy, toasts, details }) => ({
  'the notice copy is localized, so its absence is measurable': [
    copy?.lead,
    copy?.switchedOff?.one,
    copy?.switchedOff?.many,
    copy?.converted?.one,
    copy?.converted?.many,
  ].every((text) => typeof text === 'string'),
  'no gathering mode notice shows, as a toast or console detail':
    details.length === 0 && gatheringNoticeToasts(toasts, copy).length === 0,
});

/** In-page body: close the manager, so the next row opens a fresh one that reads the world again. */
const closeManager = (c) => c.gm.evaluate(closeApplication, { id: MANAGER.slice(1) });

/**
 * The d100 world, stored as 1.37.0 left it: its system seeded, `migrationVersion` set back, and the
 * world read before the reload. Every earlier gathering seed has run, so the snapshot holds it.
 */
function legacyWindow(c) {
  return once(c, 'upgradeD100', async () => {
    await seeded(c);
    const systems = await seedUpgradeWorld(c.gm, {
      spec: SPEC,
      systems: SPEC.d100,
      environments: SPEC.d100Environments,
    });
    await c.gm.evaluate(storeMigrationVersion, { version: OLD_VERSION });
    const snapshot = await c.gm.evaluate(worldSnapshot);
    await closeManager(c);
    return { systems, snapshot };
  });
}

/** Reload the GM client on the world `before`; answers the world after it, the toasts it shows and
 * the notice detail. */
async function reloaded(c, before) {
  const mark = c.gmConsole().length;
  await c.reloadGm();
  const after = await c.gm.evaluate(worldSnapshot);
  return {
    after,
    toasts: await c.gm.evaluate(toastFacts),
    details: noticeDetails(c.gmConsole().slice(mark)),
    copy: await c.gm.evaluate(noticeCopy, {
      mark: COUNT_MARK,
      markers: markersAdded(before, after),
    }),
  };
}

/** The system mode `taskId` of `entry` (a spec system) was authored for: `straight` is Simple's. */
const authoredMode = (entry, taskId) => {
  const mode = entry.tasks.find((task) => task.id === taskId)?.resolutionMode ?? 'd100';
  return mode === 'straight' ? 'simple' : mode;
};

/**
 * Start `taskId` of the mixed system `key` as a run a released Fabricate left waiting. No start is
 * accepted below the upgrade, so it starts in a 1.38.0 world under its task's own mode, and for a
 * rolled mode with the check on, both put back as 1.37.0 stored them even when the start fails;
 * then its start snapshot is stored as v1.16.0 stored one, or removed for a run that kept none
 * (`snapshot: false`).
 */
async function releasedRun(c, systems, key, { taskId, completionMode, snapshot = true }) {
  const systemId = systems[key].id;
  const mode = authoredMode(MIXED[key], taskId);
  const actorId = c.ids.actorId;
  // A rolled mode starts only with the system's check on: a system stored with it off has it on
  // for the start alone, as the slice has its mode, and both go back even when the start fails.
  const checkFor = mode !== 'simple' && !MIXED[key].check;
  await c.gm.evaluate(patchGatheringSlice, { systemId, set: { resolutionMode: mode } });
  let runId;
  try {
    if (checkFor) await c.gm.evaluate(storeCheckEnabled, { systemId, enabled: true });
    runId = await c.gm.evaluate(startTimedRun, {
      actorId,
      environmentId: SPEC.environments[key].id,
      taskId,
      completionMode,
    });
  } finally {
    if (checkFor) await c.gm.evaluate(storeCheckEnabled, { systemId, enabled: false });
    await c.gm.evaluate(patchGatheringSlice, { systemId, unset: ['resolutionMode'] });
  }
  const started = await c.gm.evaluate(storedRunSnapshot, { actorId, runId });
  const stored = await c.gm.evaluate(storeRunSnapshot, {
    actorId,
    runId,
    snapshot: snapshot && started ? releasedRunSnapshot(started, mode) : null,
  });
  return { runId, mode, stored };
}

/**
 * The mixed world stored as a released Fabricate left it, its three timed runs waiting (the manual
 * one with a v1.16.0 start snapshot; the world-time one, and one on a task the upgrade switches
 * off, with none), then reloaded: answers the systems, the runs and their stored snapshots, the
 * world before and after, and the toasts and detail the reload showed.
 */
export function mixedUpgrade(c) {
  return once(c, 'upgradeMixed', async () => {
    await legacyWindow(c);
    const systems = await seedUpgradeWorld(c.gm, {
      spec: SPEC,
      systems: MIXED,
      environments: SPEC.environments,
    });
    await c.gm.evaluate(storeMigrationVersion, { version: UPGRADED_VERSION });
    const manual = await releasedRun(c, systems, 'brindle', {
      taskId: MIXED.brindle.timedTaskId,
      completionMode: 'manual',
    });
    const automatic = await releasedRun(c, systems, 'millbrook', {
      taskId: MIXED.millbrook.automaticTaskId,
      completionMode: 'worldTime',
      snapshot: false,
    });
    const switchedOff = await releasedRun(c, systems, 'millbrook', {
      taskId: MIXED.millbrook.switchedOffTaskId,
      completionMode: 'worldTime',
      snapshot: false,
    });
    await c.gm.evaluate(storeMigrationVersion, { version: OLD_VERSION });
    const before = await c.gm.evaluate(worldSnapshot);
    await closeManager(c);
    return {
      systems,
      runId: manual.runId,
      automaticRunId: automatic.runId,
      switchedOffRunId: switchedOff.runId,
      released: { manual, automatic, switchedOff },
      before,
      ...(await reloaded(c, before)),
    };
  });
}

/** The d100 world reloaded once out of the legacy window: answers its systems, the world before
 * and the reload. Its toasts are hidden again for the rows that record after it. */
function d100Upgrade(c) {
  return once(c, 'upgradeD100Reload', async () => {
    const { systems, snapshot } = await legacyWindow(c);
    const reload = await reloaded(c, snapshot);
    await c.hideNotifications();
    return { systems, snapshot, reload };
  });
}

/** The upgraded mixed world, its toasts hidden again for the rows that record the manager. */
async function upgraded(c) {
  const upgrade = await mixedUpgrade(c);
  if (!c.toastsHidden) {
    await c.hideNotifications();
    c.toastsHidden = true;
  }
  return upgrade;
}

/** A row recorded in the legacy window, its note saying so; its own world and the window are its
 * setup. */
const inLegacyWindow = (row) => ({
  ...row,
  async setup(c) {
    await row.setup?.(c);
    await legacyWindow(c);
  },
  async drive(c) {
    await legacyWindow(c);
    const recorded = await row.drive(c);
    return { ...recorded, note: [LEGACY_NOTE, recorded.note].filter(Boolean).join(' ') };
  },
});

/** GA22: the d100 world upgraded: no notice, and no task changed. */
const d100Row = {
  id: 'GA22',
  app: 'gm',
  setup: d100Upgrade,
  async drive(c) {
    const { systems, snapshot, reload } = await d100Upgrade(c);
    const { after, toasts, details } = reload;
    const stored = storedModeProblems(after);
    const changed = changedTasks(snapshot, after);
    const note = expectFacts(
      { before: snapshot.version, after: after.version, stored, changed, toasts, details },
      {
        'the world was stored at 1.37.0 before the reload': snapshot.version === OLD_VERSION,
        'the stored version is the latest': after.version === UPGRADED_VERSION,
        'every system stores a valid mode and check switch': stored.length === 0,
        'every task is stored as before, bar its own mode and reward selection, and every one that was on is on':
          changed.length === 0,
        'no task keeps its own reward selection': ownRewardSelections(after).length === 0,
        ...noNotice(reload),
      },
      'the d100 world after its upgrade'
    );
    await gatheringSection(c, systems.copperleaf, 'tasks');
    // Read once every task row and its switch is drawn, so a notice still to come is not missed.
    const listed = await expectSettledAbsence(c.gm, {
      settled: COPPER_TASKS.map(
        (taskId) => `${BROWSER} ${ROW_IN(taskId)} [data-gathering-task-switch]`
      ).join(', '),
      absent: [`${BROWSER} [data-gathering-tasks-switched-off-notice]`, `${BROWSER} ${CHIP_IN}`],
      what: 'the d100 library with every task on',
    });
    for (const taskId of COPPER_TASKS) {
      await expectState(c.gm, `${BROWSER} ${ROW_IN(taskId)}`, `the d100 task ${taskId} listed`);
    }
    return shown(c, `${note} ${listed}`);
  },
};

/** The d100 world's environment and tasks, where its player meets the world before and after. */
const COPPER = SPEC.d100.copperleaf;
const COPPER_ENV = SPEC.d100Environments.copperleaf;
const COPPER_TASKS = COPPER.tasks.map((task) => task.id);
// A row chip says a word or two; the inspector gives the reason in full.
const PENDING_KEY = 'FABRICATE.App.Gathering.Detail.Chip.Pending';
const PENDING_REASON_KEY = 'FABRICATE.App.Gathering.Detail.Callout.NotUpgraded';

/** The player's gathering listing, loaded, its selected task's Attempt drawn blocked. */
const LISTING_BLOCKED = `${PLAYER_APP} [data-gathering-state="populated"] [data-gathering-task-detail] [data-gathering-attempt][data-gathering-attempt-blocked="true"]`;

/**
 * The player's gathering listing of Copperleaf Hollow, its first task selected; answers the
 * listing's facts, which the row asserts. The app is reopened, so it lists the world now.
 */
async function copperListing(c) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, c.ids.actorId, 'gathering');
  await expectState(
    c.player,
    `${PLAYER_APP} [data-gathering-state]:not([data-gathering-state="loading"])`,
    'the gathering listing'
  );
  const card = `${PLAYER_APP} .gathering-env-card[data-environment-id="${COPPER_ENV.id}"]`;
  await expectState(c.player, card, `the ${COPPER_ENV.name} card`);
  await c.player.locator(card).first().click();
  const first = `${PLAYER_APP} .gathering-task-row[data-task-id="${COPPER_TASKS[0]}"]`;
  await expectState(c.player, first, `the ${COPPER_ENV.name} tasks`);
  await c.player.locator(`${first} .gathering-task-summary`).first().click();
  await expectState(
    c.player,
    `${PLAYER_APP} [data-gathering-task-detail] [data-gathering-attempt]`,
    "the selected task's Attempt"
  );
  return c.player.evaluate(listingFacts, {
    root: PLAYER_APP,
    chipKey: PENDING_KEY,
    reasonKey: PENDING_REASON_KEY,
  });
}

/** The listing checks both player rows share: the label read live, and every task listed. */
const listingChecks = (listing) => ({
  'the pending chip and reason are localized, so their presence or absence is measurable':
    Boolean(listing.label && listing.label !== PENDING_KEY) &&
    Boolean(listing.reason && listing.reason !== PENDING_REASON_KEY),
  'the listing holds every task of the system':
    listing.rows.length === COPPER_TASKS.length &&
    COPPER_TASKS.every((taskId) => listing.rows.some((row) => row.taskId === taskId)),
});

const pending = (listing, row) => row.chips.includes(listing.label);

/**
 * GA36: the player's listing of a world awaiting its upgrade, set up in-session with no reload:
 * every task blocked, each naming the pending upgrade, and a start refused that spends nothing.
 */
const pendingListingRow = {
  id: 'GA36',
  app: 'player',
  async drive(c) {
    await legacyWindow(c);
    const listing = await copperListing(c);
    const where = { actorId: c.ids.actorId, environmentId: COPPER_ENV.id };
    const before = await c.gm.evaluate(spentState, where);
    const start = await c.player.evaluate(attemptStart, { ...where, taskId: COPPER_TASKS[0] });
    // The start answers once it is refused; the spend is read again once the listing still shows
    // the Attempt blocked, the state the row records.
    await expectState(c.player, LISTING_BLOCKED, 'the blocked Attempt after the refusal');
    const after = await c.gm.evaluate(spentState, where);
    const note = expectFacts(
      { listing, start },
      {
        ...listingChecks(listing),
        'every task is blocked, its chip naming the pending upgrade':
          listing.rows.length > 0 &&
          listing.rows.every((row) => row.blocked && pending(listing, row)),
        "the selected task's Attempt is blocked, the inspector naming the pending upgrade":
          listing.attempt?.blocked === true && listing.attempt.reason.includes(listing.reason),
        'the start is refused as awaiting the upgrade':
          !start.accepted && !start.runId && start.codes.includes('GATHERING_NOT_UPGRADED'),
        'the refused start spent nothing': typeof before === 'string' && before === after,
      },
      'the listing of a world awaiting its upgrade'
    );
    return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
  },
};

/** GA37: the same listing once the reload has upgraded the world: d100 elected, every task ready. */
const electedListingRow = {
  id: 'GA37',
  app: 'player',
  setup: d100Upgrade,
  async drive(c) {
    const { systems, reload } = await d100Upgrade(c);
    const id = systems.copperleaf.id;
    const slice = reload.after.gatheringConfig?.systems?.[id];
    const system = (reload.after.systems ?? []).find((entry) => entry.id === id);
    const listing = await copperListing(c);
    const note = expectFacts(
      { mode: slice?.resolutionMode, check: system?.gatheringCraftingCheck?.enabled, listing },
      {
        'the reload stored the elected mode, d100, with its check on':
          reload.after.version === UPGRADED_VERSION &&
          slice?.resolutionMode === 'd100' &&
          system?.gatheringCraftingCheck?.enabled === true,
        ...listingChecks(listing),
        'no task is blocked or names the pending upgrade': listing.rows.every(
          (row) => !row.blocked && !pending(listing, row)
        ),
        "the selected task's Attempt is ready": listing.attempt?.blocked === false,
      },
      'the listing of the upgraded world'
    );
    return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
  },
};

/** The tasks the mixed upgrade converts or switches off, and the systems it elects a mode for. */
const NOTICE_TASKS = [
  [MIXED.ashgrove, MIXED.ashgrove.convertedTaskId],
  [MIXED.ashgrove, MIXED.ashgrove.switchedOffTaskId],
  [MIXED.brindle, MIXED.brindle.timedTaskId],
  [MIXED.millbrook, MIXED.millbrook.switchedOffTaskId],
].map(([entry, taskId]) => entry.tasks.find((task) => task.id === taskId).name);
const NOTICE_SYSTEMS = Object.values(MIXED).map((entry) => entry.name);

/**
 * GA23: the GM notice the mixed upgrade shows: the warning toast, photographed in Foundry's own
 * notification area while it is on screen (a permanent warning, which Foundry does not fade), and
 * the console detail, both kept in the note. Wording is never asserted: the toast is known by its
 * copy key and counts, the detail by the task and system names and each switched-off reason.
 */
const noticeRow = {
  id: 'GA23',
  app: 'gm',
  setup: mixedUpgrade,
  async drive(c) {
    const { systems, before, after, toasts, details, copy } = await mixedUpgrade(c);
    const slices = after.gatheringConfig?.systems ?? {};
    const taskOf = (key, taskId) => slices[systems[key].id]?.tasks?.find((t) => t.id === taskId);
    const converted = taskOf('ashgrove', MIXED.ashgrove.convertedTaskId);
    const rowId = convertedRowId(MIXED.ashgrove.convertedTaskId, MIXED.ashgrove.convertedResultId);
    const marker = (key, taskId) => taskOf(key, taskId)?.modeSwitchOff ?? null;
    const shownToasts = gatheringNoticeToasts(toasts, copy);
    const detail = details.join('\n');
    const stored = storedModeProblems(after);
    const missing = missingAuthored(before, after);
    const counts = (toast) => ({
      switchedOff: countIn(toast.text, copy?.switchedOff),
      converted: countIn(toast.text, copy?.converted),
    });
    const markers = [
      marker('ashgrove', MIXED.ashgrove.switchedOffTaskId),
      marker('brindle', MIXED.brindle.timedTaskId),
      marker('millbrook', MIXED.millbrook.switchedOffTaskId),
    ];
    const note = expectFacts(
      { version: after.version, stored, missing, toasts: shownToasts, detail, copy },
      {
        'the stored version is the latest': after.version === UPGRADED_VERSION,
        'every system stores a valid mode and check switch': stored.length === 0,
        'no task, result set or drop row is missing': missing.length === 0,
        'each system stores the mode most of its tasks used': Object.entries(MIXED).every(
          ([key, entry]) => slices[systems[key].id]?.resolutionMode === entry.elects
        ),
        'the no-roll task is on, with its result as a 100% drop row':
          converted?.enabled !== false &&
          converted?.dropRows?.some((row) => row.id === rowId && row.dropRate === 100),
        'the tasks of another mode are switched off and marked':
          markers[0]?.mode === 'routed' &&
          markers[1]?.mode === 'd100' &&
          markers[2]?.mode === 'd100',
        'a warning toast leads the notice and counts the 3 tasks switched off': shownToasts.some(
          (toast) =>
            toast.severity === 'warning' &&
            typeof copy?.lead === 'string' &&
            toast.text.includes(copy.lead) &&
            counts(toast).switchedOff === 3
        ),
        // A conversion needs no action: the toast names it only when nothing was switched off.
        'no toast mentions the conversion': shownToasts.every(
          (toast) => counts(toast).converted === null
        ),
        'the console detail names every task it moved or switched off': NOTICE_TASKS.every((name) =>
          detail.includes(name)
        ),
        'the console detail names every system it elected a mode for': NOTICE_SYSTEMS.every(
          (name) => detail.includes(name)
        ),
        'the console detail gives each switched-off task its reason':
          copy?.reasons?.length === markers.length &&
          copy.reasons.every((reason) => typeof reason === 'string' && detail.includes(reason)),
      },
      'the mixed world after its upgrade'
    );
    const full = `Toasts: ${JSON.stringify(shownToasts)}. Console detail: ${JSON.stringify(details)}.`;
    // Read again last, as the record follows at once: the warning is still drawn, in the frame.
    const frame = await c.gm.evaluate(noticeFrame);
    const drawn = frame.warnings.filter(
      (warning) => countIn(warning.text, copy?.switchedOff) === 3
    );
    expectFacts(
      frame,
      {
        "Foundry's notification area has a size": frame.frame?.width > 0 && frame.frame?.height > 0,
        'the warning toast is drawn, opaque, inside it': drawn.some(
          (warning) => warning.shown && warning.inside && warning.opacity > 0.5
        ),
      },
      'the upgrade notice on screen'
    );
    return {
      page: c.gm,
      root: NOTIFICATIONS,
      // Foundry's notification area is no application: recorded where it stands, never resized.
      size: null,
      note: `${note} ${full}`,
      after: async () => {
        await c.hideNotifications();
        c.toastsHidden = true;
      },
    };
  },
};

/** In-page: the system the manager's scope select names, as drawn. */
export function scopedSystem() {
  return (
    document
      .querySelector('[data-manager-scope-select]')
      ?.textContent.trim()
      .replaceAll(/\s+/g, ' ') ?? ''
  );
}

/**
 * A manager row of the upgraded mixed world, in the system `key`: `open` reaches it, `expect`
 * makes it the state, and the scope select must name that system, so a state another system
 * draws the same way never passes the row.
 */
const upgradedRow = (id, { key, open, expect, what }) => ({
  id,
  app: 'gm',
  setup: mixedUpgrade,
  async drive(c) {
    const { systems } = await upgraded(c);
    await open(c, systems[key]);
    await expectState(c.gm, expect, what);
    const scope = await c.gm.evaluate(scopedSystem);
    const note = expectFacts(
      { scope },
      { [`the manager is scoped to ${systems[key].name}`]: scope === systems[key].name },
      what
    );
    return shown(c, note);
  },
});

const ashTask = (taskId) => (c, system) => taskEditor(c, system, taskId);

const libraryRow = upgradedRow('GA24', {
  key: 'ashgrove',
  open: (c, system) => gatheringSection(c, system, 'tasks'),
  expect:
    `${BROWSER}:has([data-gathering-tasks-switched-off-notice])` +
    `:has(${ROW_IN(MIXED.ashgrove.switchedOffTaskId)} ${CHIP_IN}) ` +
    `${ROW_IN(MIXED.ashgrove.convertedTaskId)}:not(:has(${CHIP_IN}))`,
  what: 'the library with one task switched off and the converted one on',
});

const resultsRow = upgradedRow('GA25', {
  key: 'ashgrove',
  async open(c, system) {
    await ashTask(MIXED.ashgrove.convertedTaskId)(c, system);
    await c.gm.locator(`${TASK_EDITOR} #gathering-task-tab-results`).first().click();
  },
  expect: `${M} [data-gathering-task-panel="results"] [data-gathering-task-drop-id="${convertedRowId(
    MIXED.ashgrove.convertedTaskId,
    MIXED.ashgrove.convertedResultId
  )}"]`,
  what: "the converted task's 100% drop row",
});

const switchedOffRow = upgradedRow('GA26', {
  key: 'ashgrove',
  open: ashTask(MIXED.ashgrove.switchedOffTaskId),
  expect: `${M} [data-gathering-task-panel="overview"] [data-gathering-task-switched-off-callout="otherMode"]`,
  what: 'the switched-off callout',
});

const settingsRow = upgradedRow('GA27', {
  key: 'brindle',
  open: (c, system) => gatheringSection(c, system, 'settings'),
  expect: CURRENT('routed'),
  what: 'Routed badged Current',
});

const checksRow = upgradedRow('GA28', {
  key: 'brindle',
  open: (c, system) => gatheringChecks(c, system),
  expect: `${M}:not(:has([data-checks-off])) ${RAIL_IN} [data-checks-active-toggle].is-on`,
  what: 'the Routed check, on',
});

/** GA29: a Simple run started after the upgrade, named "No roll" in the player's Journal. */
const journalRow = {
  id: 'GA29',
  app: 'player',
  setup: mixedUpgrade,
  async drive(c) {
    await upgraded(c);
    const actorId = c.ids.actorId;
    const runId = await c.gm.evaluate(startTimedRun, {
      actorId,
      environmentId: SPEC.environments.millbrook.id,
      taskId: MIXED.millbrook.simpleTaskId,
    });
    // The run is removed after its record, leaving no history, so no later row lists it.
    const after = () => c.gm.evaluate(clearRun, { actorId, runId });
    return restoring(c, after, () => simpleRun(c, runId));
  },
};

/** GA29's Journal, `runId` selected: its header names the Simple mode. */
async function simpleRun(c, runId) {
  await openPlayerApp(c.player, c.ids.actorId, 'journal');
  await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
  // Paged, not shown on one page: the upgrade rows add runs to the ones the Journal rows fit.
  await selectWorkpiece(c.player, runId);
  const header = `${PLAYER_APP} .player-detail-header-meta`;
  await expectState(c.player, header, 'the run header');
  const facts = await c.player.evaluate(
    (selector) => ({
      label: game.i18n.localize('FABRICATE.App.Journal.Mode.simple'),
      header: document.querySelector(selector)?.textContent.trim().replaceAll(/\s+/g, ' '),
    }),
    header
  );
  const note = expectFacts(
    facts,
    {
      // The label is the Simple mode's own copy key, read live: wording may change, the key not.
      "the run header carries the Simple mode's label": Boolean(
        facts.label &&
        facts.label !== 'FABRICATE.App.Journal.Mode.simple' &&
        facts.header?.includes(facts.label)
      ),
    },
    'the Simple run'
  );
  return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
}

/** GA30: a second reload migrates nothing, writes nothing and shows no notice. */
const secondReloadRow = {
  id: 'GA30',
  app: 'gm',
  setup: mixedUpgrade,
  async drive(c) {
    const { systems } = await upgraded(c);
    const before = await c.gm.evaluate(worldSnapshot);
    const settingsBefore = await c.gm.evaluate(fabricateWorldSettings);
    const reload = await reloaded(c, before);
    const { after, toasts, details } = reload;
    const settingsAfter = await c.gm.evaluate(fabricateWorldSettings);
    await c.hideNotifications();
    const written = settingWrites(settingsBefore, settingsAfter);
    const note = expectFacts(
      { before: before.version, after: after.version, toasts, details, written },
      {
        'the stored version is still the latest': after.version === UPGRADED_VERSION,
        'the stored world is unchanged': sameWorld(before, after).length === 0,
        'the world settings were read': settingsBefore.length > 0,
        'no Fabricate world setting was written, nor one added or removed': written.length === 0,
        ...noNotice(reload),
      },
      'the second reload'
    );
    await gatheringSection(c, systems.ashgrove, 'settings');
    await expectState(c.gm, CURRENT('d100'), 'd100 badged Current');
    return shown(c, note);
  },
};

/**
 * The Fabricate world settings written between two readings (`fabricateWorldSettings`): each one
 * added, removed, changed or stored again, by key.
 */
export function settingWrites(before, after) {
  const was = new Map(before.map((setting) => [setting.key, setting]));
  const now = new Map(after.map((setting) => [setting.key, setting]));
  return [...new Set([...was.keys(), ...now.keys()])]
    .filter((key) => {
      const [a, b] = [was.get(key), now.get(key)];
      return !a || !b || a.value !== b.value || a.written !== b.written;
    })
    .toSorted((a, b) => a.localeCompare(b));
}

/** In-page: whether `selector`'s first match is drawn and can be pressed. */
function pressable(selector) {
  const button = document.querySelector(selector);
  return Boolean(button && button.offsetParent !== null && !button.disabled);
}

/**
 * In-page (player): `runId` of `actorId` has left waiting, or the finish raised a roll prompt
 * (`submit`): answers which, so the caller answers the prompt and waits again.
 */
function finishedOrPrompted({ actorId, runId, submit }) {
  const run = game.fabricate.getGatheringRunManager().getRun(game.actors.get(actorId), runId);
  if (run && run.status !== 'waitingTime') return 'finished';
  const roll = document.querySelector(submit);
  return roll && roll.offsetParent !== null ? 'prompted' : false;
}

/** In-page: whether the Journal's history under `root` lists `name` produced, one of it. */
function producedOne({ root, name }) {
  const detail = document.querySelector(`${root} [data-journal-history-detail]`);
  return [
    ...(detail?.querySelectorAll(
      ':scope [data-history-items$="produced"] [data-list-row], :scope [data-yield-entry]'
    ) ?? []),
  ].some((row) => {
    const text = row.textContent.trim().replaceAll(/\s+/g, ' ');
    // `×1`, never the missed `×0`.
    return text.includes(name) && /×\s*1(?!\d)/.test(text);
  });
}

/**
 * Press the Journal's own finish button for `runId`, as its player does, answering any roll prompt
 * it raises; answers what the press met. A missing or refused button throws: a run the upgrade
 * switched off would then be stranded, a product defect to report, never to work around.
 */
export async function finishInJournal(c, runId) {
  await openPlayerApp(c.player, c.ids.actorId, 'journal');
  await expectState(c.player, `${PLAYER_APP} [data-journal-state]`, 'the Journal');
  await selectWorkpiece(c.player, runId);
  const button = c.player.locator(PRIMARY).first();
  const visible = await button
    .waitFor({ state: 'visible', timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  if (!visible) {
    throw new Error(
      `PRODUCT DEFECT? the Journal shows no finish button for the matured run ${runId}, which the upgrade switched off`
    );
  }
  const enabled = await c.player
    .waitForFunction(pressable, PRIMARY, { timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  if (!enabled) {
    const reason = await button.getAttribute('title').catch(() => null);
    throw new Error(
      `PRODUCT DEFECT? the Journal's finish button refuses the matured run ${runId}: ${JSON.stringify(reason)}`
    );
  }
  await button.click();
  const where = { actorId: c.ids.actorId, runId, submit: ROLL_SUBMIT };
  const met = () =>
    c.player
      .waitForFunction(finishedOrPrompted, where, { timeout: 30_000 })
      .then((handle) => handle.jsonValue())
      .catch(() => false);
  // The finish lands, or raises a roll prompt that is answered and then lands; the run's state
  // is read from the GM either way, so a finish that never lands fails the row there.
  const prompted = (await met()) === 'prompted';
  if (prompted) {
    await c.player.locator(ROLL_SUBMIT).first().click();
    await met();
  }
  const state = await c.gm.evaluate(runState, { actorId: c.ids.actorId, runId });
  return { prompted, state };
}

/**
 * GA31: three timed runs started before the upgrade. The two set to finish by world time do so on
 * the clock alone: one on a task the upgrade kept, one with no start snapshot on a task it
 * switched off, which resolves from the library in its marker's mode and awards its drop. The
 * manual one, on a switched-off task, waits for its player and finishes from the Journal's own
 * button with its award.
 */
const timedRunRow = {
  id: 'GA31',
  app: 'player',
  setup: mixedUpgrade,
  async drive(c) {
    const { runId, automaticRunId, switchedOffRunId, released, systems, after } = await upgraded(c);
    const actorId = c.ids.actorId;
    const shape = releasedShape(released);
    const { name } = SPEC.ownItems.eel;
    const autoName = await c.gm.evaluate(itemName, SPEC.items[MIXED.millbrook.automaticItem]);
    const offName = await c.gm.evaluate(itemName, SPEC.items[MIXED.millbrook.switchedOffItem]);
    const offMarker = after?.gatheringConfig?.systems?.[systems.millbrook?.id]?.tasks?.find(
      (task) => task.id === MIXED.millbrook.switchedOffTaskId
    )?.modeSwitchOff;
    const held = await c.gm.evaluate(heldCount, { actorId, name });
    const autoHeld = await c.gm.evaluate(heldCount, { actorId, name: autoName });
    const offHeld = await c.gm.evaluate(heldCount, { actorId, name: offName });
    await c.gm.evaluate((seconds) => game.time.advance(seconds), TIMED_SECONDS);
    const automatic = await c.gm.evaluate(awaitRunSettled, { actorId, runId: automaticRunId });
    const autoNow = await c.gm.evaluate(heldCount, { actorId, name: autoName });
    const offRun = await c.gm.evaluate(awaitRunSettled, { actorId, runId: switchedOffRunId });
    const offNow = await c.gm.evaluate(heldCount, { actorId, name: offName });
    const waiting = await c.gm.evaluate(runState, { actorId, runId });
    const pressed = await finishInJournal(c, runId);
    const run = await c.gm.evaluate(awaitRunSettled, { actorId, runId, turns: 40 });
    const now = await c.gm.evaluate(heldCount, { actorId, name });
    const note = expectFacts(
      {
        shape,
        automatic,
        autoHeld,
        autoNow,
        offMarker,
        offRun,
        offHeld,
        offNow,
        waiting,
        pressed,
        run,
        held,
        now,
      },
      {
        'the manual run was stored with a v1.16.0 start snapshot': shape.manual,
        'the world-time run was stored with no start snapshot': shape.automatic,
        'the world-time run finished on the clock alone': automatic?.status === 'succeeded',
        'its journal receipt awards its result':
          automatic?.awarded?.includes(`${autoName} x1`) === true,
        'the actor holds one more of it': autoNow === autoHeld + 1,
        'the switched-off run was stored with no start snapshot': shape.switchedOff,
        'the upgrade switched its task off, marked d100': offMarker?.mode === 'd100',
        // Resolved from the library in its marker's mode: a d100 drop, which Simple never awards.
        'the switched-off run finished on the clock alone': offRun?.status === 'succeeded',
        'its journal receipt awards its d100 drop':
          offRun?.awarded?.includes(`${offName} x1`) === true,
        'the actor holds one more of that drop': offNow === offHeld + 1,
        'the manual run waited for its player': waiting?.status === 'waitingTime',
        'the run succeeded': run?.status === 'succeeded',
        'its journal receipt awards its drop': run?.awarded?.includes(`${name} x1`) === true,
        'the actor holds one more': now === held + 1,
      },
      'the runs started before the upgrade'
    );
    // The Journal keeps the finished run selected and lists it in its history, naming the drop.
    await expectState(
      c.player,
      `${PLAYER_APP} [data-history-run-id="${runId}"]`,
      'the finished run in the Journal history'
    );
    const named = await c.player
      .waitForFunction(producedOne, { root: PLAYER_APP, name }, { timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    const produced = await c.player.evaluate(journalProduced, PLAYER_APP);
    const shownNote = expectFacts(
      { produced },
      {
        "the Journal's history shows the player the drop, one of it": named,
      },
      'the finished run in the Journal'
    );
    const how = pressed.prompted ? ' The press raised a roll prompt, answered.' : '';
    return {
      page: c.player,
      root: PLAYER_APP,
      size: PLAYER_SIZE,
      note: `${note} ${shownNote}${how}`,
    };
  },
};

/**
 * Whether the runs a released Fabricate left (`mixedUpgrade`'s `released`) were stored as it
 * stored them: the manual one's start snapshot in v1.16.0's shape, the world-time ones with none.
 */
export function releasedShape({ manual, automatic, switchedOff }) {
  const keys = Object.keys(manual?.stored ?? {});
  const task = manual?.stored?.task ?? {};
  return {
    manual:
      keys.length === RELEASED_SNAPSHOT_KEYS.length &&
      RELEASED_SNAPSHOT_KEYS.every((key) => keys.includes(key)) &&
      !('checkEnabled' in task) &&
      task.resolutionMode === manual.mode,
    automatic: automatic?.stored === null,
    switchedOff: switchedOff?.stored === null,
  };
}

/** The manager's systems library, from wherever the manager stands. */
async function systemsLibrary(c) {
  await c.awaitGm();
  await openManager(c.gm);
  await returnToLibrary(c.gm);
  await expectState(c.gm, SYSTEMS_LIBRARY, 'the systems library');
}

const systemIds = (c) =>
  c.gm.evaluate(() =>
    game.fabricate
      .getCraftingSystemManager()
      .getSystems()
      .map((system) => system.id)
  );

/** GA32: a 1.37.0 bundle imported into the upgraded world, its report naming both groups. */
const importRow = {
  id: 'GA32',
  app: 'gm',
  setup: mixedUpgrade,
  async drive(c) {
    const { systems, before } = await upgraded(c);
    const bundle = legacyBundle(before, systems.ashgrove.id);
    await systemsLibrary(c);
    const keep = await systemIds(c);
    const after = async () => {
      await c.gm
        .locator(`${REPORT} [data-import-report-close]`)
        .first()
        .click({ timeout: 2000 })
        .catch(() => {});
      await c.gm.evaluate(deleteSystemsExcept, { keep });
      await returnToLibrary(c.gm);
    };
    return restoring(c, after, async () => {
      await c.gm.locator(SYSTEMS_LIBRARY).first().click();
      const dialog = c.gm.locator('.application.dialog:has(input[name="importFile"])').first();
      await dialog.waitFor({ state: 'visible', timeout: 10_000 });
      await dialog.locator('input[name="importFile"]').setInputFiles({
        name: 'ashgrove-gathering-1.37.0.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(bundle), 'utf8'),
      });
      await dialog.locator('input[name="conflictMode"][value="copy"]').check({ force: true });
      await dialog.locator('button[data-action="ok"]').first().click();
      await c.gm.locator(REPORT).first().waitFor({ state: 'visible', timeout: 60_000 });
      await expectState(
        c.gm,
        `${REPORT}:has([data-import-report-changed] [data-import-report-group="gatheringTaskConverted"]) [data-import-report-references] [data-import-report-group="gatheringTaskSwitchedOff"]`,
        'the report, each gathering group in its own table'
      );
      const facts = await c.gm.evaluate(reportRows, { report: REPORT, mark: COUNT_MARK });
      const taskName = (taskId) => MIXED.ashgrove.tasks.find((task) => task.id === taskId).name;
      const owners = (table, kind) =>
        facts[table].filter((row) => row.kind === kind).map((row) => row.owner);
      const converted = taskName(MIXED.ashgrove.convertedTaskId);
      const switchedOff = taskName(MIXED.ashgrove.switchedOffTaskId);
      const gathering = [...facts.attention, ...facts.changed].filter((row) =>
        row.kind.startsWith('gatheringTask')
      );
      const note = expectFacts(
        facts,
        {
          'the attention table names the routed task, switched off': owners(
            'attention',
            'gatheringTaskSwitchedOff'
          ).includes(switchedOff),
          'the changed table names the no-roll task, converted': owners(
            'changed',
            'gatheringTaskConverted'
          ).includes(converted),
          // Its component links may still need attention; its conversion does not.
          'the converted task is not in the attention table': facts.attention.every(
            (row) =>
              row.kind !== 'gatheringTaskConverted' &&
              !(row.kind.startsWith('gatheringTask') && row.owner === converted)
          ),
          'the changed table holds only the conversion': facts.changed.length === 1,
          'each gathering row gives its reason': gathering.every((row) => row.reference.length > 0),
          'the attention count is the attention table, without the conversion':
            facts.attentionCount !== null &&
            facts.attentionCount === facts.headlineCount &&
            facts.attentionCount === facts.attention.length,
        },
        'the import report'
      );
      return shown(c, note);
    });
  },
};

/**
 * In-page: the import report's two tables, each row `{ kind, owner, reference }`: `attention`, the
 * references that need it, and `changed`, what the import changed that needs none; the count the
 * attention table's caption gives, and the one its headline gives (read by the live language
 * file's key, its count formatted as `mark`), each null when absent. The report holds a handful of
 * rows, so every row is on the tables' first page.
 */
function reportRows({ report, mark }) {
  const root = document.querySelector(report);
  const rows = (table) =>
    [...(root?.querySelectorAll(`:scope ${table} [data-import-report-group]`) ?? [])].map(
      (row) => ({
        kind: row.dataset.importReportGroup,
        owner: row.querySelector('.manager-reference-owner')?.textContent.trim() ?? '',
        reference: row.querySelector('[data-reference-ref]')?.textContent.trim() ?? '',
      })
    );
  const number = (text) => (/^\d+$/.test(text ?? '') ? Number(text) : null);
  const key = 'FABRICATE.Admin.ImportReport.HeadlineNeedsAttention';
  const template = game.i18n.format(key, { count: mark });
  const headline = root?.querySelector('.manager-modal-subtitle')?.textContent.trim() ?? '';
  let headlineCount = null;
  if (template !== key && template.includes(mark)) {
    const [before, after] = template.split(mark);
    if (headline.startsWith(before) && headline.endsWith(after)) {
      headlineCount = number(headline.slice(before.length, headline.length - after.length));
    }
  }
  return {
    attention: rows('[data-import-report-references]'),
    changed: rows('[data-import-report-changed]'),
    attentionCount: number(
      root
        ?.querySelector(':scope [data-import-report-references] .fabricate-data-table-count')
        ?.textContent.trim()
    ),
    headlineCount,
    headline,
  };
}

/**
 * Create a system through the manager's Create button and switch its Gathering on, as a GM does
 * in the upgraded world; answers `{ id, name, after }`, where `after` deletes it and returns the
 * manager to the library.
 */
async function createSystem(c) {
  await systemsLibrary(c);
  const keep = await systemIds(c);
  const after = async () => {
    await c.gm.evaluate(deleteSystemsExcept, { keep });
    await returnToLibrary(c.gm);
  };
  try {
    await c.gm
      .locator(
        `${M} .manager-header-actions:has([data-manager-import-system]) button:has(.fa-plus)`
      )
      .first()
      .click();
    await expectState(c.gm, `${M}[data-manager-view="system-edit"]`, 'the new system');
    const made = await c.gm.evaluate(
      (ids) =>
        game.fabricate
          .getCraftingSystemManager()
          .getSystems()
          .find((system) => !ids.includes(system.id)) ?? null,
      keep
    );
    if (!made) throw new Error('the Create button made no system');
    await c.gm.locator(`${M} [data-feature-key="gathering"] .fabricate-toggle`).first().click();
    await expectState(c.gm, `${M} #manager-nav-gathering`, 'the Gathering rail');
    return { id: made.id, name: made.name, after };
  } catch (error) {
    await after();
    throw error;
  }
}

/** GA33: a system created after the upgrade stores d100, badged Current; it is deleted after. */
const newSystemRow = {
  id: 'GA33',
  app: 'gm',
  setup: mixedUpgrade,
  async drive(c) {
    await upgraded(c);
    const system = await createSystem(c);
    return restoring(c, system.after, async () => {
      await gatheringSection(c, system, 'settings');
      await expectState(c.gm, CURRENT('d100'), 'd100 badged Current');
      const stored = await c.gm.evaluate(worldSnapshot);
      const record = stored.systems.find((entry) => entry.id === system.id);
      const facts = {
        mode: stored.gatheringConfig?.systems?.[system.id]?.resolutionMode,
        check: record?.gatheringCraftingCheck?.enabled,
      };
      const note = expectFacts(
        facts,
        {
          'it stores d100': facts.mode === 'd100',
          'it stores its check on': facts.check === true,
        },
        'the new system'
      );
      return shown(c, note);
    });
  },
};

/** GA34: a new system's gathering check, on; the system is deleted after. */
const newSystemChecksRow = {
  id: 'GA34',
  app: 'gm',
  setup: mixedUpgrade,
  async drive(c) {
    await upgraded(c);
    const system = await createSystem(c);
    return restoring(c, system.after, async () => {
      await gatheringChecks(c, system);
      // A saved d100 check is locked on, as GA21 shows: no switch to turn it off.
      await expectState(
        c.gm,
        `${M}:not(:has([data-checks-off])):has(${RAIL_IN} [data-checks-active-locked="on"]) [data-gathering-percentile]`,
        'the d100 check, locked on'
      );
      return shown(c, null);
    });
  },
};

/** The upgrade rows, the `legacy` rows first, recorded in the legacy window. */
export const upgradeRows = (legacy) =>
  Object.freeze([
    ...[...legacy, pendingListingRow].map(inLegacyWindow),
    d100Row,
    electedListingRow,
    noticeRow,
    libraryRow,
    resultsRow,
    switchedOffRow,
    settingsRow,
    checksRow,
    journalRow,
    secondReloadRow,
    timedRunRow,
    importRow,
    newSystemRow,
    newSystemChecksRow,
  ]);
