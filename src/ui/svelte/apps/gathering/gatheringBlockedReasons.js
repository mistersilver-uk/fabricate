// Shared player-facing localization for gathering blocked-reason codes.
//
// Extracted (with no behavior change) from the inline map + loop in
// GatheringTaskDetail so the same vocabulary drives BOTH the task inspector's
// "Can't attempt — …" callout AND the warning notification surfaced when a
// player's gathering attempt is rejected (so a blocked attempt is never a silent
// no-op). `localize` is injected so this module stays pure and unit-testable
// without the Foundry bridge.

/**
 * Map a gathering blocked-reason `code` to its short player-facing label key.
 * Codes absent from this map fall back to the reason's own `message`, then to a
 * generic "currently unavailable" label.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const BLOCK_LABEL_KEYS = Object.freeze({
  TOOL_BLOCKED: 'FABRICATE.App.Gathering.Detail.Callout.MissingTools',
  CONDITIONS_BLOCKED: 'FABRICATE.App.Gathering.Detail.Callout.Conditions',
  GAME_PAUSED: 'FABRICATE.App.Gathering.Detail.Callout.Paused',
  DUPLICATE_ACTIVE_RUN: 'FABRICATE.App.Gathering.Detail.Callout.DuplicateRun',
  SCENE_TOKEN_BLOCKED: 'FABRICATE.App.Gathering.Detail.Callout.VisitScene',
  NODE_DEPLETED: 'FABRICATE.App.Gathering.Detail.Callout.NodeDepleted',
  NODE_EXHAUSTED: 'FABRICATE.App.Gathering.Detail.Callout.NodeExhausted',
  STAMINA_BLOCKED: 'FABRICATE.App.Gathering.Detail.Callout.StaminaBlocked',
  LOCATION_BLOCKED: 'FABRICATE.App.Gathering.Detail.Callout.Location',
  NO_CURRENT_REALM: 'FABRICATE.App.Gathering.Detail.Callout.NoRealm',
  GATHERING_NOT_UPGRADED: 'FABRICATE.App.Gathering.Detail.Callout.NotUpgraded',
  BLIND_NO_CANDIDATE: 'FABRICATE.App.Gathering.Detail.Callout.NothingToGather',
  CHECK_UNAVAILABLE: 'FABRICATE.App.Gathering.Detail.Callout.CheckUnavailable',
  STEP_NO_DIFFICULTY: 'FABRICATE.App.Gathering.Detail.Callout.StepNoDifficulty',
  PROGRESSIVE_CHECK_REFUSED: 'FABRICATE.App.Gathering.Detail.Callout.ProgressiveCheckRefused',
  CONSUMED_BLOCKED: 'FABRICATE.App.Gathering.Detail.Callout.MissingMaterials',
});

/**
 * A refused start's label for a reason whose data names what the attempt needs. The callout keeps
 * the plain label, its requirements card naming what is short beneath it.
 */
const NAMED_LABEL_KEYS = Object.freeze({
  CONSUMED_BLOCKED: 'FABRICATE.App.Gathering.Detail.Callout.MissingMaterialsNeeded',
});

const GENERIC_BLOCKED_KEY = 'FABRICATE.App.Gathering.Detail.Blocked';
const CANNOT_ATTEMPT_KEY = 'FABRICATE.App.Gathering.Detail.CannotAttempt';
const CANNOT_ATTEMPT_DETAIL_KEY = 'FABRICATE.App.Gathering.Detail.CannotAttemptDetail';
const CANNOT_ATTEMPT_MORE_KEY = 'FABRICATE.App.Gathering.Detail.CannotAttemptMore';
const MISCONFIGURED_CODE = 'TASK_MISCONFIGURED';

/** Resolution-path diagnostic codes the engine emits, each with its plain-language label key. */
const DIAGNOSTIC_LABEL_KEYS = Object.freeze({
  MISSING_CHARACTER_MODIFIER:
    'FABRICATE.App.Gathering.Detail.Diagnostic.MISSING_CHARACTER_MODIFIER',
  INVALID_CHARACTER_MODIFIER_BOUNDS:
    'FABRICATE.App.Gathering.Detail.Diagnostic.INVALID_CHARACTER_MODIFIER_BOUNDS',
  CHARACTER_MODIFIER_NON_FINITE:
    'FABRICATE.App.Gathering.Detail.Diagnostic.CHARACTER_MODIFIER_NON_FINITE',
  MISSING_ROUTED_CHECK: 'FABRICATE.App.Gathering.Detail.Diagnostic.MISSING_ROUTED_CHECK',
  MISSING_GATHERING_CHECK: 'FABRICATE.App.Gathering.Detail.Diagnostic.MISSING_GATHERING_CHECK',
  INVALID_PROGRESSIVE_DIFFICULTY:
    'FABRICATE.App.Gathering.Detail.Diagnostic.INVALID_PROGRESSIVE_DIFFICULTY',
  MALFORMED_CHECK_RESULT: 'FABRICATE.App.Gathering.Detail.Diagnostic.MALFORMED_CHECK_RESULT',
  CHECK_MODE_MISMATCH: 'FABRICATE.App.Gathering.Detail.Diagnostic.CHECK_MODE_MISMATCH',
});
const DETAIL_SHOWN = 2;
const DETAIL_MAX_LENGTH = 90;

/**
 * A task row's chip per blocked-reason code. The chip categorises the row in a word or two; the
 * inspector explains it, through BLOCK_LABEL_KEYS and the reason's own `message`.
 *
 * @type {Readonly<Record<string, {icon: string, tone: string, key: string}>>}
 */
const CALLOUT_PRESENTATION = Object.freeze({
  TOOL_BLOCKED: {
    icon: 'fa-screwdriver-wrench',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.MissingTools',
  },
  CONDITIONS_BLOCKED: {
    icon: 'fa-cloud-sun',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.Conditions',
  },
  GAME_PAUSED: {
    icon: 'fa-pause',
    tone: 'neutral',
    key: 'FABRICATE.App.Gathering.Detail.Chip.Paused',
  },
  DUPLICATE_ACTIVE_RUN: {
    icon: 'fa-hourglass-half',
    tone: 'neutral',
    key: 'FABRICATE.App.Gathering.Detail.Chip.InProgress',
  },
  NODE_DEPLETED: {
    icon: 'fa-mountain',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.Depleted',
  },
  NODE_EXHAUSTED: {
    icon: 'fa-mountain',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.Exhausted',
  },
  STAMINA_BLOCKED: {
    icon: 'fa-bolt',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.LowStamina',
  },
  LOCATION_BLOCKED: {
    icon: 'fa-location-dot',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.WrongRealm',
  },
  NO_CURRENT_REALM: {
    icon: 'fa-location-dot',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.NoRealm',
  },
  TASK_DISABLED: {
    icon: 'fa-ban',
    tone: 'neutral',
    key: 'FABRICATE.App.Gathering.Detail.Chip.Disabled',
  },
  TASK_MISCONFIGURED: {
    icon: 'fa-triangle-exclamation',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.NeedsSetup',
  },
  MISSING_REFERENCE: {
    icon: 'fa-triangle-exclamation',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.NeedsSetup',
  },
  GATHERING_NOT_UPGRADED: {
    icon: 'fa-hourglass-half',
    tone: 'neutral',
    key: 'FABRICATE.App.Gathering.Detail.Chip.Pending',
  },
  CHECK_UNAVAILABLE: {
    icon: 'fa-dice-d20',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.CheckUnavailable',
  },
  STEP_NO_DIFFICULTY: {
    icon: 'fa-triangle-exclamation',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.NeedsSetup',
  },
  PROGRESSIVE_CHECK_REFUSED: {
    icon: 'fa-triangle-exclamation',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.NeedsSetup',
  },
  CONSUMED_BLOCKED: {
    icon: 'fa-box-open',
    tone: 'warning',
    key: 'FABRICATE.App.Gathering.Detail.Chip.MissingMaterials',
  },
});

/** Any other code: never the reason's `message`, which is a sentence the inspector shows. */
const GENERIC_CALLOUT = Object.freeze({
  icon: 'fa-triangle-exclamation',
  tone: 'warning',
  key: 'FABRICATE.App.Gathering.Detail.Chip.Unavailable',
});

/**
 * Build the icon/tone/label descriptor for a single blocked-reason chip.
 *
 * @param {string} code The blocked-reason code.
 * @param {(key: string, data?: object) => string} localize
 * @returns {{code: string, icon: string, tone: string, label: string}}
 */
export function calloutFor(code, localize) {
  const { icon, tone, key } = Object.hasOwn(CALLOUT_PRESENTATION, code)
    ? CALLOUT_PRESENTATION[code]
    : GENERIC_CALLOUT;
  return { code, icon, tone, label: localize(key) };
}

/**
 * The sentence each distinct reason states, its own message, else its message key localized with
 * its data: the second line under a notice that names the reasons by their short labels.
 *
 * @param {Array<{code?: string, messageKey?: string, message?: string, data?: object}>} reasons
 * @param {(key: string, data?: object) => string} localize
 * @returns {string} The sentences, space-separated, or an empty string.
 */
export function blockedReasonSentences(reasons, localize) {
  const seen = new Set();
  const sentences = [];
  for (const reason of Array.isArray(reasons) ? reasons : []) {
    if (!reason?.code || seen.has(reason.code)) continue;
    seen.add(reason.code);
    const sentence =
      reason.message ||
      (reason.messageKey ? localize(reason.messageKey, reason.data ?? undefined) : '');
    if (typeof sentence === 'string' && sentence !== '') sentences.push(sentence);
  }
  return sentences.join(' ');
}

/**
 * Resolve the deduplicated, localized label list for a set of blocked reasons.
 * Each distinct `code` contributes one label; unknown codes fall back to the
 * reason's `message`, then the generic blocked label.
 *
 * @param {Array<{code?: string, message?: string}>} reasons
 * @param {(key: string, data?: object) => string} localize
 * @param {{named?: boolean}} [options] `named` uses a refused start's label that names items.
 * @returns {string[]} Deduplicated localized labels (possibly empty).
 */
export function localizeBlockedReasons(reasons, localize, { named = false } = {}) {
  const list = Array.isArray(reasons) ? reasons : [];
  const seen = new Set();
  const labels = [];
  for (const reason of list) {
    const code = reason?.code;
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const items = reason?.data?.items;
    if (named && NAMED_LABEL_KEYS[code] && typeof items === 'string' && items !== '') {
      labels.push(localize(NAMED_LABEL_KEYS[code], { items }));
      continue;
    }
    const key = BLOCK_LABEL_KEYS[code];
    labels.push(key ? localize(key) : reason?.message || localize(GENERIC_BLOCKED_KEY));
  }
  return labels;
}

const nonEmptyStrings = (list) => list.filter((entry) => typeof entry === 'string' && entry !== '');
const unlessGeneric = (code, localize, raw) => {
  if (typeof code !== 'string' || code === '' || code === MISCONFIGURED_CODE) return [];
  const label = !raw && Object.hasOwn(DIAGNOSTIC_LABEL_KEYS, code);
  return [label ? localize(DIAGNOSTIC_LABEL_KEYS[code]) : code];
};

// The misconfiguration entries one reason carries: the start-path `errors` strings, else the
// resolution-path `diagnostics` (localized message key, else the code's label, else the bare
// code); a lone `data.code` backs both. `raw` keeps the codes unlabelled, for the console.
function entriesOf(data, localize, raw = false) {
  if (!data || typeof data !== 'object') return [];
  const fromDiagnostics = () =>
    (Array.isArray(data.diagnostics) ? data.diagnostics : []).flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return [];
      if (typeof entry.messageKey === 'string' && entry.messageKey !== '')
        return [localize(entry.messageKey)];
      return unlessGeneric(entry.code, localize, raw);
    });
  const entries = nonEmptyStrings(Array.isArray(data.errors) ? data.errors : fromDiagnostics());
  return entries.length > 0 ? entries : unlessGeneric(data.code, localize, raw);
}

const misconfiguredReasons = (reasons) =>
  (Array.isArray(reasons) ? reasons : []).filter((reason) => reason?.code === MISCONFIGURED_CODE);

// A group name inside a rule string is GM-authored, so angle brackets never reach the screen.
const plainRule = (text) => text.replaceAll(/[<>]/g, '');
const capped = (text) =>
  text.length > DETAIL_MAX_LENGTH ? `${text.slice(0, DETAIL_MAX_LENGTH - 1)}…` : text;

// The failing rules as the engine words them: distinct, angle-bracket free and uncapped.
function engineRules(reasons, localize) {
  const entries = misconfiguredReasons(reasons).flatMap((reason) =>
    entriesOf(reason.data, localize)
  );
  return [...new Set(entries.map(plainRule).filter((entry) => entry !== ''))];
}

// The engine's start-path rules carry no code, so each is read off its wording into a rule of its
// own, in order, the first match winning; one matching none is shown as the engine words it.
const RESULT_SET_COUNT = 'FABRICATE.App.Gathering.Detail.Rule.ResultSetCount';
const RESULT_SET_NONE = 'FABRICATE.App.Gathering.Detail.Rule.ResultSetNone';
export const ENGINE_RULES = Object.freeze([
  [
    /requires a straight, d100, progressive, or routed resolution mode$/,
    'FABRICATE.App.Gathering.Detail.Rule.Mode',
  ],
  [/requires exactly one result\sgroup$/, RESULT_SET_COUNT],
  [/requires at least one result\sgroup$/, RESULT_SET_NONE],
  [
    /^Gathering result\sgroups require names$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultSetNames',
  ],
  [
    /^Gathering result\sgroup "(.*)" collides with reserved failure keyword$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultSetReserved',
  ],
  [
    /^Gathering result\sgroup "(.*)" duplicates "(.*)"$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultSetDuplicate',
  ],
  [/requires at least one result$/, 'FABRICATE.App.Gathering.Detail.Rule.ResultNone'],
  [
    /^Gathering results require finite positive numeric quantities$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultQuantity',
  ],
  [
    /^Gathering result cannot be a choice group$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultChoice',
  ],
  [
    /^A gathering choice cannot hold an all-of alternative$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultChoiceAllOf',
  ],
  [/^Gathering choice: /, 'FABRICATE.App.Gathering.Detail.Rule.ResultChoiceInvalid'],
  [
    /^A reward choice needs a versioned gathering run$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultChoiceUnversioned',
  ],
  [/^Gathering result must award a component$/, 'FABRICATE.App.Gathering.Detail.Rule.ResultKind'],
  [
    /^Gathering result quantity formula cannot be rolled$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultAmount',
  ],
  [
    /^Gathering result quantity formula can never award a positive amount$/,
    'FABRICATE.App.Gathering.Detail.Rule.ResultAmountNeverPositive',
  ],
  [
    /drop row quantity formula cannot be rolled$/,
    'FABRICATE.App.Gathering.Detail.Rule.DropRowAmount',
  ],
  [
    /drop row quantity formula can never award a positive amount$/,
    'FABRICATE.App.Gathering.Detail.Rule.DropRowAmountNeverPositive',
  ],
  [
    /cannot be rolled for this character$/,
    'FABRICATE.App.Gathering.Detail.Rule.AmountForCharacter',
  ],
  [/requires at least one item drop row$/, 'FABRICATE.App.Gathering.Detail.Rule.DropRowNone'],
  [/drop rows require dropRate from 0 to 100$/, 'FABRICATE.App.Gathering.Detail.Rule.DropRowRate'],
  [
    /drop rows require componentId or itemUuid$/,
    'FABRICATE.App.Gathering.Detail.Rule.DropRowComponent',
  ],
  [/drop rows require positive quantity$/, 'FABRICATE.App.Gathering.Detail.Rule.DropRowQuantity'],
  [
    /requires a system-level gathering check roll formula$/,
    'FABRICATE.App.Gathering.Detail.Rule.CheckFormula',
  ],
  [
    /^Gathering time requirement fields must be non-negative numbers/,
    'FABRICATE.App.Gathering.Detail.Rule.TimeRequirement',
  ],
  [
    /failureOutcome\.mode must be text or macro$/,
    'FABRICATE.App.Gathering.Detail.Rule.FailureMode',
  ],
  [/failureOutcome text mode requires text$/, 'FABRICATE.App.Gathering.Detail.Rule.FailureText'],
  [
    /failureOutcome macro mode requires macroUuid$/,
    'FABRICATE.App.Gathering.Detail.Rule.FailureMacro',
  ],
  [
    /^Award step "(.*)" has no difficulty of at least 1 to spend\.$/,
    'FABRICATE.App.Gathering.Detail.Rule.StepDifficulty',
  ],
]);

function ruleOf(text) {
  for (const [pattern, rule] of ENGINE_RULES) {
    const match = pattern.exec(text);
    if (!match) continue;
    const [, name, other] = match;
    return { rule, data: name === undefined ? undefined : { name, ...(other && { other }) } };
  }
  return { rule: null, data: undefined };
}

/**
 * Every failing rule the `TASK_MISCONFIGURED` reasons carry, as one localized sentence each, for
 * the GM's own view of the task inspector: distinct, and a task needing "at least one" and
 * "exactly one" result set is told the second alone. Other reason codes never contribute.
 *
 * @param {Array<{code?: string, data?: object|null}>} reasons
 * @param {(key: string, data?: object) => string} localize
 * @returns {string[]}
 */
export function misconfigurationRules(reasons, localize) {
  const rules = engineRules(reasons, localize).map((text) => ({ text, ...ruleOf(text) }));
  const counted = rules.some(({ rule }) => rule === RESULT_SET_COUNT);
  const sentences = rules
    .filter(({ rule }) => !(counted && rule === RESULT_SET_NONE))
    .map(({ text, rule, data }) => (rule ? localize(rule, data) : text));
  return [...new Set(sentences)];
}

/**
 * The misconfiguration details of the `TASK_MISCONFIGURED` reasons, as a notification shows
 * them: the engine's own words, each capped at 90 characters.
 *
 * @param {Array<{code?: string, data?: object|null}>} reasons
 * @param {(key: string, data?: object) => string} localize
 * @returns {string[]}
 */
export function misconfigurationDetail(reasons, localize) {
  return [...new Set(engineRules(reasons, localize).map(capped))];
}

/**
 * Report a refused attempt: its reason as a notification, a GM's with the misconfiguration detail
 * and every failing rule written to the console too. Returns the reasons a GM's task inspector
 * keeps, those of a misconfigured task, or null.
 *
 * @param {Array<{code?: string, data?: object|null}>} reasons
 * @param {(key: string, data?: object) => string} localize
 * @param {(message: string) => void} notify
 * @param {boolean} gm Whether the viewer is a GM.
 * @returns {Array<object>|null}
 */
export function reportRefusal(reasons, localize, notify, gm) {
  if (gm) logMisconfiguration(reasons);
  notify(describeBlockedReasons(reasons, localize, { includeDetail: gm, named: true }));
  return gm && misconfiguredReasons(reasons).length > 0 ? reasons : null;
}

/**
 * Write each `TASK_MISCONFIGURED` reason's full, uncapped entry list to the console, so a
 * GM can read every failing rule that the notification truncates.
 *
 * @param {Array<{code?: string, data?: object|null}>} reasons
 */
export function logMisconfiguration(reasons) {
  for (const reason of misconfiguredReasons(reasons)) {
    const errors = [...new Set(entriesOf(reason.data, (key) => key, true))];
    console.warn('Fabricate | Gathering task needs configuration:', {
      taskId: reason.data?.taskId,
      errors,
    });
  }
}

/**
 * Build a single ready-to-show "Can't attempt — …" sentence for a set of blocked
 * reasons, or the generic "currently unavailable" label when none resolve. Used
 * by the task inspector callout and the blocked-attempt notification alike.
 * With `includeDetail`, a `TASK_MISCONFIGURED` reason's first two details follow
 * the label, with a count of the rest.
 *
 * @param {Array<{code?: string, message?: string, data?: object|null}>} reasons
 * @param {(key: string, data?: object) => string} localize
 * @param {{includeDetail?: boolean, named?: boolean}} [options] `named` as for the labels.
 * @returns {string} Localized blocked-reason sentence.
 */
export function describeBlockedReasons(
  reasons,
  localize,
  { includeDetail = false, named = false } = {}
) {
  const labels = localizeBlockedReasons(reasons, localize, { named });
  if (labels.length === 0) return localize(GENERIC_BLOCKED_KEY);
  const reason = labels.join(', ');
  const items = includeDetail ? misconfigurationDetail(reasons, localize) : [];
  if (items.length === 0) return localize(CANNOT_ATTEMPT_KEY, { reason });
  let details = items.slice(0, DETAIL_SHOWN).join('; ');
  if (items.length > DETAIL_SHOWN) {
    details = localize(CANNOT_ATTEMPT_MORE_KEY, { details, count: items.length - DETAIL_SHOWN });
  }
  return localize(CANNOT_ATTEMPT_DETAIL_KEY, { reason, details });
}
