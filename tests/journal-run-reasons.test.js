/**
 * The authority reports a refusal as `{ success: false, reason }` with NO `message`, and every
 * player surface used to read `message` alone — so a `ledger-missing` craft toasted the literal
 * text `undefined` and a refused brew/attempt was silent.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { GROUP_COMMAND_REFUSALS } from '../src/systems/groupCheck/groupCommandGuard.js';
import { GROUP_RULE_REFUSALS } from '../src/systems/groupCheck/openCheckRules.js';
import * as ITERATIVE_REFUSALS from '../src/systems/iterative/iterativeRefusals.js';
import { STAGE_BLOCKERS } from '../src/systems/stageReadiness.js';
import {
  JOURNAL_RUN_REASON_KEYS,
  REDACTED_REASON_KEYS,
  isResolvedFailureOutcome,
  journalRedactedRefusal,
  journalRefusalMessage,
  journalRunReasonMessage,
  resolvedFailureMessage,
} from '../src/ui/presenters/journalRunReasons.js';
import { runStateNotice } from '../src/ui/svelte/apps/journal/runStateNotice.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// DISCOVERED, not listed. This guard was first written against two named files, and the
// ledger-arbitration module that landed later carried four more reason literals that it therefore
// could not see — `ledger-create-denied` and `ledger-create-failed` would have reached a player as
// the generic fallback with nothing red.
const AUTHORITY_SOURCE_DIR = 'src/systems';
const AUTHORITY_SOURCE_PATTERN = /^journalRun[A-Za-z]*\.js$/;

// The EDGES that also mint a refusal a player reads. Named explicitly, because no glob over the
// authority modules reaches them.
const EDGE_SOURCES = [
  'src/bootstrap/journalOperations.js',
  'src/systems/alchemyStartSelection.js',
  'src/systems/groupCheck/groupSettings.js',
  'src/systems/journalPreparedCheck.js',
  'src/systems/journalExecutionReconstructor.js',
  'src/ui/SvelteFabricateApp.svelte.js',
  'src/systems/iterative/IterativeAttemptExecutor.js',
  'src/systems/iterative/iterativeRefusals.js',
  'src/systems/iterative/iterativeAttemptCheck.js',
  'src/systems/iterative/attemptPrerequisites.js',
  'src/systems/iterative/iterativeJournalOperation.js',
  'src/systems/iterative/iterativeCraftGate.js',
  'src/systems/iterative/iterativeStepStart.js',
  'src/systems/iterative/attemptMaterials.js',
  'src/systems/iterative/sessionSupply.js',
  'src/systems/iterative/iterativeRestSettlement.js',
  'src/systems/sessionAdjustAuthority.js',
  'src/systems/groupCheck/groupCommandGuard.js',
  'src/systems/groupCheck/craftingGroupOperations.js',
  'src/systems/groupCheck/groupAuthorizer.js',
  'src/systems/groupCheck/craftingGroupOpen.js',
  'src/systems/groupCheck/craftingGroupFinish.js',
  'src/systems/groupCheck/craftingGroupClose.js',
  'src/systems/groupCheck/craftingGroupMaterials.js',
];

// The group check's rules answer bare codes, and its commands mint theirs from one frozen group.
const GROUP_CODES = [...GROUP_RULE_REFUSALS, ...Object.values(GROUP_COMMAND_REFUSALS)];

function authoritySources() {
  const names = readdirSync(join(ROOT, AUTHORITY_SOURCE_DIR))
    .filter((name) => AUTHORITY_SOURCE_PATTERN.test(name))
    .sort();
  assert.ok(
    names.length >= 3,
    `expected at least the three journalRun* authority modules, found ${names.length}: ` +
      'a glob that stops matching makes every assertion below vacuous'
  );
  return [...names.map((name) => `${AUTHORITY_SOURCE_DIR}/${name}`), ...EDGE_SOURCES];
}

// A line that mentions `reason`, `unavailable(`, `failure(` or `groupRefusal(` carries a code;
// on such a line a HYPHENATED lower-case literal is one. Requiring the hyphen is what
// keeps `'object'`, `'function'` and `'start'` — all of which sit on such lines — out,
// and every code the authority returns is kebab-case with at least one hyphen.
const REASON_LINE = /\breason\b|unavailable\(|failure\(|groupRefusal\(/;
const REASON_LITERAL = /'([a-z][a-z0-9]*(?:-[a-z0-9]+)+)'/g;
// The builders and the describe envelope carry a code without the word `reason` on the line.
const BUILDER_LINE = /\brefusalReply\(|\brefuse\(|\bblocked:/;
// The evaluator keeps its own reasons, and the refusals home holds the codes.
const HOME_EXEMPT = new Set(['expression.js', 'iterativeRefusals.js']);

// The iterative codes are frozen groups of values, not `reason` lines, so every group is unioned in,
// bar the expression vocabulary the Manager UI reads through `expressionReason`.
const EXPRESSION_VOCABULARIES = ['ITERATIVE_CONTRIBUTION_REFUSALS'];
const iterativeGroups = Object.entries(ITERATIVE_REFUSALS).filter(
  ([, value]) => value !== null && typeof value === 'object' && Object.isFrozen(value)
);

// The lines of an iterative module that spell a refusal code; `TRANSIENT_REST_REFUSALS` keeps the
// authority's own codes.
function strayCodeLines(name, text) {
  const stray = [];
  let authority = false;
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (name === 'iterativeRestScan.js') {
      if (line.includes('TRANSIENT_REST_REFUSALS = ')) authority = true;
      else if (authority && line.includes(')')) authority = false;
    }
    if (authority || !(REASON_LINE.test(line) || BUILDER_LINE.test(line))) continue;
    const camel = /'(recoveryRequired|executionInProgress)'/.test(line);
    if (camel || [...line.matchAll(REASON_LITERAL)].length > 0) stray.push(`${name}:${index + 1}`);
  }
  return stray;
}

function authorityReasons() {
  const found = new Set([
    ...iterativeGroups
      .filter(([name]) => !EXPRESSION_VOCABULARIES.includes(name))
      .flatMap(([, group]) => Object.values(group)),
    ...GROUP_CODES,
  ]);
  for (const source of authoritySources()) {
    for (const line of readFileSync(join(ROOT, source), 'utf8').split(/\r?\n/)) {
      if (!REASON_LINE.test(line)) continue;
      for (const match of line.matchAll(REASON_LITERAL)) found.add(match[1]);
    }
  }
  return found;
}

function langLeaf(key) {
  const lang = JSON.parse(readFileSync(join(ROOT, 'lang/en.json'), 'utf8'));
  return key.split('.').reduce((node, segment) => node?.[segment], lang);
}

/** Each present key as its keyed token, so a message is compared by the key it was worded from. */
const KEYED_I18N = createKeyedI18n();
const localizeFromLang = (key) => KEYED_I18N.localize(key);
const ACTIONS = 'FABRICATE.App.Journal.Actions';

describe('journal run reason vocabulary', () => {
  it('re-derives a non-trivial reason set from the authority sources', () => {
    const reasons = authorityReasons();
    // Guard the guard: a regex that silently stopped matching would make every
    // assertion below vacuously true.
    assert.ok(
      reasons.size >= 30,
      `expected the authority sources to yield a full reason vocabulary, got ${reasons.size}`
    );
    assert.ok(reasons.has('ledger-missing'), 'the reported defect\u2019s own reason is derived');
    assert.ok(reasons.has('command-timeout'));
    assert.ok(reasons.has('source-owner-required'));
    assert.ok(reasons.has('authority-unavailable'), 'the edge refusal is derived too');
  });

  it('unions every frozen group the iterative refusals export, bar the named expression vocabulary', () => {
    const names = iterativeGroups.map(([name]) => name);
    assert.ok(names.length >= 8, `expected the refusal groups, got ${names.join(', ')}`);
    const reasons = authorityReasons();
    for (const [name, group] of iterativeGroups) {
      const unioned = Object.values(group).every((code) => reasons.has(code));
      assert.equal(unioned, !EXPRESSION_VOCABULARIES.includes(name), name);
    }
    assert.ok(reasons.has('gm-required') && reasons.has('recoveryRequired'));
  });

  it('flags a code spelled at a builder call or a describe envelope', () => {
    const flagged = (line) => strayCodeLines('probe.js', line).length;
    assert.equal(flagged("return refusalReply('x-y');"), 1);
    assert.equal(flagged("return refuse('recoveryRequired');"), 1);
    assert.equal(flagged("return { required: false, blocked: 'stale-run' };"), 1);
    assert.equal(flagged('return refusalReply(RUN.staleRun);'), 0);
  });

  it('keeps every iterative refusal code in iterativeRefusals.js', () => {
    const dir = join(ROOT, 'src/systems/iterative');
    const names = readdirSync(dir).filter((name) => name.endsWith('.js'));
    assert.ok(names.includes('iterativeRefusals.js') && names.length > 20);
    const stray = names
      .filter((name) => !HOME_EXEMPT.has(name))
      // ratchet-exempt(source-pin): the drift guard for where refusal codes may be written
      .flatMap((name) => strayCodeLines(name, readFileSync(join(dir, name), 'utf8')));
    assert.deepEqual(stray, [], 'mint refusal codes in iterativeRefusals.js, not at the site');
  });

  it('maps every reason the authority can return', () => {
    const unmapped = [...authorityReasons()].filter((reason) => !JOURNAL_RUN_REASON_KEYS[reason]);
    assert.deepEqual(
      unmapped,
      [],
      'these reasons would reach a player as the generic fallback; add them to JOURNAL_RUN_REASON_KEYS'
    );
  });

  // THE OTHER DIRECTION, and it is not symmetry for its own sake.
  it('maps no reason the authority can no longer return', () => {
    const derived = authorityReasons();
    const stale = Object.keys(JOURNAL_RUN_REASON_KEYS).filter(
      (reason) => reason.includes('-') && !derived.has(reason)
    );
    assert.deepEqual(
      stale,
      [],
      'these entries word a refusal nothing produces; delete them with the code that raised them'
    );
  });

  it('resolves every mapped key to a real lang/en.json string', () => {
    const broken = Object.entries(JOURNAL_RUN_REASON_KEYS)
      .filter(([, key]) => typeof langLeaf(key) !== 'string')
      .map(([reason, key]) => `${reason} -> ${key}`);
    assert.deepEqual(broken, [], 'a key with no string leaf renders as its own dotted path');
  });

  it('localizes a known reason and returns empty for anything it cannot word', () => {
    assert.equal(
      journalRunReasonMessage('ledger-missing', localizeFromLang),
      localized(`${ACTIONS}.LedgerMissing`)
    );
    for (const value of [undefined, null, '', '   ', 42, {}, 'not-a-real-reason']) {
      assert.equal(journalRunReasonMessage(value, localizeFromLang), '', `empty for ${String(value)}`);
    }
    assert.equal(journalRunReasonMessage('ledger-missing', null), '', 'no localize means no guess');
  });

  // A refused start creates no run and a claim can belong to none, so the claim's refusal must
  // never speak of a run, while the run-level blocker keeps its own wording.
  it('words the retained claim apart from the run-level recovery blocker', () => {
    const claimText = journalRunReasonMessage('recovery-required', localizeFromLang);
    const runText = journalRunReasonMessage('recoveryRequired', localizeFromLang);
    assert.equal(claimText, localized(`${ACTIONS}.ClaimRetained`));
    assert.equal(runText, localized(`${ACTIONS}.RecoveryRequired`));
    assert.notEqual(claimText, runText, 'a refused start has no run to name');
  });

  it('carries the retained-claim prompt vocabulary as strings', () => {
    const words = Object.values(langLeaf('FABRICATE.App.Journal.Recovery')).filter(
      (value) => typeof value === 'string'
    );
    assert.ok(words.length >= 10, 'positive control: the prompt vocabulary was read');
  });

  // The two causes must not be conflated, so each maps to its own distinct
  // sentence — an unmade choice is not worded as "complete the current stage requirements".
  it('words an unmade choice apart from a known material shortfall', () => {
    const choiceText = journalRunReasonMessage('choiceRequired', localizeFromLang);
    const materialsText = journalRunReasonMessage('selectionRequired', localizeFromLang);
    assert.equal(choiceText, localized(`${ACTIONS}.ChoiceRequired`));
    assert.equal(materialsText, localized(`${ACTIONS}.SelectionRequired`));
    assert.notEqual(choiceText, materialsText);
  });

  // `choiceRequired` fires for an unmade route, an unmade option pick and an unmade
  // essence allocation, so its sentence must not name a route — a player on a single-route
  // stage would be told to choose a route that has one value while the real gap is an allocation.
  it('gives the route decision its own code and stops the other choices naming a route', () => {
    const routeText = journalRunReasonMessage('routeRequired', localizeFromLang);
    const choiceText = journalRunReasonMessage('choiceRequired', localizeFromLang);
    assert.equal(routeText, localized(`${ACTIONS}.RouteRequired`), 'the route decision names route');
    assert.equal(
      choiceText,
      localized(`${ACTIONS}.ChoiceRequired`),
      'an option pick and an essence allocation are not route decisions'
    );
    assert.notEqual(choiceText, routeText, 'two causes, two sentences');
  });

  // `SelectionRequired` is reached only for a physical shortfall, so its sentence must not be
  // "Complete the current stage requirements first." — an instruction to go and
  // choose, which is the one thing that cannot help someone who is short of Iron.
  it('tells a player short of materials to acquire them, not to make a choice', () => {
    const materialsText = journalRunReasonMessage('selectionRequired', localizeFromLang);
    assert.equal(materialsText, localized(`${ACTIONS}.SelectionRequired`));
    assert.notEqual(
      materialsText,
      journalRunReasonMessage('choiceRequired', localizeFromLang),
      'a shortfall is not worded as an instruction to choose'
    );
  });

  // The badge and the filter tab are one vocabulary, and they must not diverge.
  it('keeps the merged badge and the merged filter tab keyed, with the retired words gone', () => {
    assert.equal(typeof langLeaf('FABRICATE.App.Journal.Filters.Status.InProgress'), 'string');
    assert.equal(typeof langLeaf('FABRICATE.App.Journal.Status.inProgress'), 'string');
    assert.equal(
      langLeaf('FABRICATE.App.Journal.Status.inProgress'),
      langLeaf('FABRICATE.App.Journal.Filters.Status.InProgress'),
      'the badge and the tab are one vocabulary'
    );
    assert.equal(langLeaf('FABRICATE.App.Journal.Status.waiting'), undefined, 'the retired badge word is removed');
    assert.equal(langLeaf('FABRICATE.App.Journal.Filters.Status.Waiting'), undefined, 'and so is the retired tab word');
  });

  it('words every Iterative Attempt refusal from its own key, without a placeholder', () => {
    const keys = Object.entries(JOURNAL_RUN_REASON_KEYS).filter(([, key]) =>
      key.startsWith('FABRICATE.App.Journal.Reason.Iterative')
    );
    assert.equal(
      keys.length,
      20,
      'positive control: every Iterative Attempt, material and supply sentence was read'
    );
    for (const [reason, key] of keys) {
      const text = langLeaf(key);
      assert.doesNotMatch(text, /\{/, reason);
      assert.equal(
        journalRunReasonMessage(reason, localizeFromLang),
        localized(key),
        `${reason} is worded from its own key`
      );
    }
    const refusals = [
      ...Object.values(ITERATIVE_REFUSALS.ITERATIVE_ATTEMPT_REFUSALS),
      ...Object.values(ITERATIVE_REFUSALS.ITERATIVE_SUPPLY_REFUSALS),
    ];
    for (const reason of refusals) {
      assert.ok(JOURNAL_RUN_REASON_KEYS[reason], `${reason} is mapped`);
    }
  });

  it('never lets a raw slug reach a player', () => {
    const word = journalRunReasonMessage('ledger-missing', localizeFromLang);
    assert.equal(word.includes('ledger-missing'), false);
    assert.notEqual(word, 'ledger-missing');
    for (const slug of Object.keys(JOURNAL_RUN_REASON_KEYS)) {
      assert.notEqual(word, slug, `the word is not the slug ${slug}`);
    }
    assert.equal(journalRefusalMessage({ success: false, reason: 'nope' }, localizeFromLang, 'Generic.'), 'Generic.');
  });
});

describe('journalRefusalMessage chain', () => {
  it('prefers the trimmed message, then the reason, then the generic', () => {
    const localize = localizeFromLang;
    assert.equal(
      journalRefusalMessage({ message: '  Missing materials  ', reason: 'ledger-missing' }, localize, 'Generic.'),
      'Missing materials'
    );
    assert.equal(
      journalRefusalMessage({ success: false, reason: 'ledger-missing' }, localize, 'Generic.'),
      localized(`${ACTIONS}.LedgerMissing`)
    );
    assert.equal(journalRefusalMessage({ success: false }, localize, 'Generic.'), 'Generic.');
    assert.equal(
      journalRefusalMessage({ message: '   ', reason: 'ledger-missing' }, localize, 'Generic.'),
      localized(`${ACTIONS}.LedgerMissing`),
      'a whitespace-only message does not win the chain'
    );
  });

  it('always answers a string, whatever it is handed', () => {
    for (const result of [null, undefined, {}, { message: 42 }, { message: {} }, { reason: 7 }]) {
      const answer = journalRefusalMessage(result, localizeFromLang, undefined);
      assert.equal(typeof answer, 'string', `a string for ${JSON.stringify(result)}`);
      assert.notEqual(answer, 'undefined');
    }
    assert.equal(typeof journalRefusalMessage({ reason: 'ledger-missing' }, null, null), 'string');
  });
});

// A viewer the recipe is hidden from is told why a stage waits, never what it holds.
describe('redacted reason wording', () => {
  const redacted = { redacted: true };
  const notice = (run) => runStateNotice(run, localizeFromLang);
  const hiddenRun = (disabledReason, extra = {}) => ({
    redacted: true, actions: { disabledReason, execute: false, beginStep: false }, ...extra,
  });

  it('words each overlaid code for a redacted viewer and leaves the shared text alone', () => {
    assert.deepEqual(Object.keys(REDACTED_REASON_KEYS), ['routeRequired', 'choiceRequired',
      'awardChoicePending', 'toolRequired', 'selectionRequired', 'essenceRequired']);
    for (const [code, key] of Object.entries(REDACTED_REASON_KEYS)) {
      assert.equal(typeof langLeaf(key), 'string', `${key} is a shipped string`);
      assert.equal(journalRunReasonMessage(code, localizeFromLang, redacted), localized(key), code);
      const shared = localized(JOURNAL_RUN_REASON_KEYS[code]);
      assert.equal(journalRunReasonMessage(code, localizeFromLang), shared, `${code} unchanged`);
      assert.notEqual(shared, localized(key), `${code} is reworded`);
    }
    for (const code of ['currencyRequired', 'routeUnavailable', 'sourcesUnavailable', 'stageNotStarted'])
      assert.equal(journalRunReasonMessage(code, localizeFromLang, redacted),
        localized(JOURNAL_RUN_REASON_KEYS[code]), `${code} asks for no pick, so it stays shared`);
  });

  it('carries no placeholder through which a route, material or tool could be named', () => {
    const keys = [...Object.values(REDACTED_REASON_KEYS),
      'FABRICATE.App.Journal.Actions.RedactedBeginStepPrompt',
      'FABRICATE.App.Journal.Notice.RedactedChoiceTitle',
      'FABRICATE.App.Journal.Notice.RedactedChoiceDetail'];
    for (const key of keys) assert.doesNotMatch(langLeaf(key), /[{}]/, key);
  });

  it('reports a redacted refusal by its code and never by the engine sentence', () => {
    const tool = { success: false, message: 'Missing required tool (Qzx-Tool)', blocker: 'toolRequired' };
    assert.equal(journalRedactedRefusal(tool, localizeFromLang, 'Generic.'),
      localized(REDACTED_REASON_KEYS.toolRequired));
    assert.equal(journalRedactedRefusal({ message: 'Qzx', reason: 'ledger-missing' }, localizeFromLang, 'Generic.'),
      localized(JOURNAL_RUN_REASON_KEYS['ledger-missing']));
    assert.equal(journalRedactedRefusal({ message: 'Missing Qzx Ore' }, localizeFromLang, ' Generic. '), 'Generic.');
    assert.equal(journalRedactedRefusal(null, localizeFromLang, undefined), '');
  });

  it('raises the withheld-pick notice for a redacted route or option pick', () => {
    for (const code of [STAGE_BLOCKERS.route, STAGE_BLOCKERS.choice]) {
      const withheld = notice(hiddenRun(code));
      assert.equal(withheld.tone, 'info', code);
      assert.equal(withheld.blocking, false);
      assert.equal(withheld.title, localized('FABRICATE.App.Journal.Notice.RedactedChoiceTitle'));
      assert.equal(withheld.detail, localized('FABRICATE.App.Journal.Notice.RedactedChoiceDetail'));
      assert.deepEqual(withheld.hooks, { 'data-journal-awaiting-choice': 'true',
        'data-journal-choice-withheld': 'true' });
      const paused = notice(hiddenRun(code, { pauseState: { pausedAt: 1 } }));
      assert.equal(paused.hooks['data-journal-paused'], 'true', 'the paused hook rides along');
    }
    assert.equal(notice(hiddenRun('stageNotStarted')), null, 'an unbegun stage is ordinary play');
    assert.equal(notice({ ...hiddenRun('routeRequired'), redacted: false }), null,
      'a visible run is asked through its own awaitingChoice notice');
    assert.equal(notice({ ...hiddenRun('routeRequired'), redacted: false, awaitingChoice: true }).title,
      localized('FABRICATE.App.Journal.Notice.ChoiceTitle'));
  });

  it('titles a redacted shortfall banner in redacted words', () => {
    for (const code of ['selectionRequired', 'essenceRequired', 'toolRequired']) {
      const banner = notice(hiddenRun(code));
      assert.equal(banner.hooks['data-journal-action-blocker'], code);
      assert.equal(banner.title, localized(REDACTED_REASON_KEYS[code]), code);
      assert.equal(notice({ ...hiddenRun(code), redacted: false }).title,
        localized(JOURNAL_RUN_REASON_KEYS[code]), `${code} visible title unchanged`);
    }
  });
});

// A failed check is an outcome, and reporting it as a refusal would tell the player
// "Something went wrong while crafting."
describe('isResolvedFailureOutcome', () => {
  it('answers true only for a disposition a stage that RAN can mint', () => {
    assert.equal(isResolvedFailureOutcome({ success: false, disposition: 'failed' }), true);
    assert.equal(
      isResolvedFailureOutcome({ success: false, disposition: 'produced-on-failure' }),
      true
    );
    // Every refusal shape a player surface can receive. None reached a check.
    for (const refusal of [
      null,
      undefined,
      {},
      { success: false },
      { success: false, reason: 'ledger-missing' },
      { success: false, reason: 'claim-held', status: 'failed' },
      { success: false, message: 'There is no in-progress craft to execute.' },
      { success: false, disposition: 'error' },
      { success: false, disposition: 'no-match' },
      { success: true, disposition: 'started' },
      { success: true, disposition: 'time-armed' },
    ]) {
      assert.equal(
        isResolvedFailureOutcome(refusal),
        false,
        `a refusal is not an outcome: ${JSON.stringify(refusal)}`
      );
    }
  });

  it('does not key on `status`, which a refusal about a failed run can also carry', () => {
    assert.equal(
      isResolvedFailureOutcome({ success: false, reason: 'stale-run', status: 'failed' }),
      false,
      'the run document being in a failed state says nothing about THIS attempt'
    );
  });
});

describe('resolvedFailureMessage', () => {
  it('states the failed check and claims nothing about consumption', () => {
    const text = resolvedFailureMessage(localizeFromLang);
    assert.equal(text, localized('FABRICATE.App.Crafting.Notify.CheckFailed'));
    assert.notEqual(
      text,
      localized('FABRICATE.App.Crafting.Notify.CraftFailed'),
      'the generic thrown-error text is a different sentence and stays that way'
    );
  });

  it('always answers a string', () => {
    for (const localize of [null, undefined, 'nope', () => 42, () => undefined, () => '  ']) {
      const answer = resolvedFailureMessage(localize);
      assert.equal(typeof answer, 'string', `a string for ${String(localize)}`);
      assert.notEqual(answer, 'undefined');
    }
  });
});
