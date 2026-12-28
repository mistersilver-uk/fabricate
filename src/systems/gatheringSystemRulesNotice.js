/** The GM notice for the `1.41.0` gathering rules pass: one toast when a place or task stored a
 * rule of its own that differs from the rules it now follows, and the console detail naming each
 * system it settled with those rules, then each such place and task with its old and new value.
 * Silent otherwise. Rule and value names are the Rules tab's own keys, so both read alike. Pure. */
import { finishMigrationNotice, localizeNoticeClause } from '../migration/migrationNoticeDetail.js';
import { arrayOrEmpty } from '../utils/scalars.js';

const PREFIX = 'FABRICATE.Migration.GatheringSystemRules';
const RULES = 'FABRICATE.Admin.Manager.Environment.Rules';

/** The notice keys' English copy, verbatim from `lang/en.json`. */
const COPY = Object.freeze({
  Lead: 'Gathering rules now belong to each crafting system, and places and tasks no longer keep their own event and reward rules. Some places or tasks now follow their system’s rules instead of their own; check Gathering settings › Rules.',
  SystemDetail: '{system} now stores its gathering rules: {rules}.',
  PlaceDetail: 'The place {place} ({system}) now follows its system’s rules: {changes}.',
  TaskDetail: 'The task {task} ({system}) now follows its system’s rules: {changes}.',
  Change: '{rule} was {from}, now {to}',
  IgnoredPlaceDetail:
    'The place {place} ({system}) stored its own {values}, which its system’s rules already overrode, so nothing changes.',
  IgnoredTaskDetail:
    'The task {task} ({system}) stored its own {values}, which its system’s rules already overrode, so nothing changes.',
  Value: '{rule}: {value}',
});

/** Each reported rule's name and each value's, as the Rules tab words them: `[key, fallback]`. */
const RULE_NAMES = Object.freeze({
  rewardSelectionMode: [`${RULES}.Rewards`, 'Rewards'],
  eventSelectionMode: [`${RULES}.Events`, 'Events'],
  eventPolicy: [`${RULES}.EventOutcome`, 'Event outcome'],
});
const VALUE_NAMES = Object.freeze({
  rewardSelectionMode: {
    allDrops: [`${RULES}.AllDrops`, 'All successful drops'],
    highestRankedDrop: [`${RULES}.HighestRankedDrop`, 'Highest ranked successful drop'],
    rarestDrop: [`${RULES}.RarestDrop`, 'Rarest successful drop'],
    limitedDrops: [`${RULES}.LimitedDrops`, 'Limit to first N by rank'],
    limitedRarestDrops: [`${RULES}.LimitedRarestDrops`, 'Limit to N rarest'],
  },
  eventSelectionMode: {
    allDrops: [`${RULES}.EventAllDrops`, 'All triggered events'],
    highestRankedDrop: [`${RULES}.EventHighestRankedDrop`, 'Highest ranked triggered event'],
    rarestDrop: [`${RULES}.EventRarestDrop`, 'Rarest triggered event'],
    limitedDrops: [`${RULES}.EventLimitedDrops`, 'Limit to first N by rank'],
    limitedRarestDrops: [`${RULES}.EventLimitedRarestDrops`, 'Limit to N rarest'],
  },
  eventPolicy: {
    successWithEvent: [`${RULES}.GatheringSucceeds`, 'Gathering succeeds'],
    failureWithEvent: [`${RULES}.GatheringFails`, 'Gathering fails'],
  },
});

const named = (localize, [key, fallback]) => localizeNoticeClause(localize, key, {}, fallback);

/** A rule's name, as the Rules tab words it; the raw field for an unknown one. */
export function gatheringRuleName(localize, rule) {
  return RULE_NAMES[rule] ? named(localize, RULE_NAMES[rule]) : String(rule ?? '');
}

/** A rule value's name, as the Rules tab words it; the raw value for an unknown one. */
export function gatheringRuleValueName(localize, rule, value) {
  const entry = VALUE_NAMES[rule]?.[value];
  return entry ? named(localize, entry) : String(value ?? '');
}

/** One change, `{ rule, from, to }`, in words. */
export function gatheringRuleChange(localize, change) {
  return clause(localize, 'Change', {
    rule: gatheringRuleName(localize, change?.rule),
    from: gatheringRuleValueName(localize, change?.rule, change?.from),
    to: gatheringRuleValueName(localize, change?.rule, change?.to),
  });
}

function clause(localize, name, data) {
  return localizeNoticeClause(localize, `${PREFIX}.${name}`, data, COPY[name]);
}

/** A settled system's rules in words, in the Rules tab's order. */
function rulesInWords(localize, rules) {
  return ['eventSelectionMode', 'eventPolicy', 'rewardSelectionMode']
    .map(
      (rule) =>
        `${gatheringRuleName(localize, rule)}: ${gatheringRuleValueName(localize, rule, rules?.[rule])}`
    )
    .join(', ');
}

/** An ignored own value, `{ rule, value }`, in words. */
function ruleValue(localize, entry) {
  return clause(localize, 'Value', {
    rule: gatheringRuleName(localize, entry?.rule),
    value: gatheringRuleValueName(localize, entry?.rule, entry?.value),
  });
}

/** The console lines naming own values a system's stored rules already overrode. */
function ignoredDetail(report, localize) {
  const values = (list) => list.map((entry) => ruleValue(localize, entry)).join('; ');
  return [
    ...arrayOrEmpty(report?.ignoredPlaces).map((entry) =>
      clause(localize, 'IgnoredPlaceDetail', {
        place: entry?.environmentName,
        system: entry?.systemName,
        values: values(arrayOrEmpty(entry?.values)),
      })
    ),
    ...arrayOrEmpty(report?.ignoredTasks).map((entry) =>
      clause(localize, 'IgnoredTaskDetail', {
        task: entry?.taskName,
        system: entry?.systemName,
        values: values([entry]),
      })
    ),
  ];
}

/**
 * `{ message, detail, severity }`. `message` is empty when no place or task behaves differently;
 * `detail` then holds only the own values a system's stored rules already overrode, if any, for
 * the console alone.
 */
export function buildGatheringSystemRulesNotice(report, localize) {
  const places = arrayOrEmpty(report?.places);
  const tasks = arrayOrEmpty(report?.tasks);
  const ignored = ignoredDetail(report, localize);
  if (places.length === 0 && tasks.length === 0)
    return { message: '', detail: ignored.join('\n'), severity: 'warn' };
  const changes = (list) => list.map((change) => gatheringRuleChange(localize, change)).join('; ');
  const detail = [
    ...arrayOrEmpty(report?.systems).map((entry) =>
      clause(localize, 'SystemDetail', {
        system: entry?.systemName,
        rules: rulesInWords(localize, entry?.rules),
      })
    ),
    ...places.map((entry) =>
      clause(localize, 'PlaceDetail', {
        place: entry?.environmentName,
        system: entry?.systemName,
        changes: changes(arrayOrEmpty(entry?.changes)),
      })
    ),
    ...tasks.map((entry) =>
      clause(localize, 'TaskDetail', {
        task: entry?.taskName,
        system: entry?.systemName,
        changes: changes([entry]),
      })
    ),
    ...ignored,
  ];
  const lead = clause(localize, 'Lead', {});
  return { ...finishMigrationNotice([lead], detail, localize), severity: 'warn' };
}

/** The notice copy, exposed read-only for the fallback-agreement test. */
export function gatheringSystemRulesNoticeCopy() {
  return Object.fromEntries(
    Object.entries(COPY).map(([name, copy]) => [`${PREFIX}.${name}`, copy])
  );
}
