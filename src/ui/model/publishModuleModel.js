/**
 * The Publish modal's view model: the module-field prefill from the Publication Record, the
 * initial selection, the per-row and summary projections of a plan, and Download's first reason.
 * Every string comes through the caller's `t(key, data)`.
 */
import { validateModuleFields } from '../../publishing/moduleManifest.js';
import { slugifySystemId } from '../../publishing/stableIds.js';
import { bumpExportVersionPatch, isExportVersion } from '../../utils/exportVersion.js';

export const PUBLISH_KEY = 'FABRICATE.Admin.Manager.PublishModule';

const CLASS_CHIPS = Object.freeze([
  { cls: 'packaged', tone: 'neutral' },
  { cls: 'external', tone: 'info' },
  { cls: 'sourceWorldOnly', tone: 'warning' },
  { cls: 'unresolved', tone: 'danger' },
]);

/** The two-column module detail fields in form order, with their label key suffix and type face. */
export const DETAIL_FIELDS = Object.freeze([
  { field: 'id', label: 'Id', face: 'mono' },
  { field: 'title', label: 'Title', face: 'sans' },
  { field: 'version', label: 'Version', face: 'mono' },
  { field: 'authors', label: 'Authors', face: 'sans' },
]);

/** The page sizes both of the modal's tables offer; the first is the size each opens at. */
export const PAGE_SIZES = Object.freeze([8, 16, 32]);

const REASON_TONES = Object.freeze({ new: 'info', changed: 'accent', unchanged: 'subtle' });
const LAST_KEYS = Object.freeze({ changed: 'From', unchanged: 'As' });

/** The systems table's five columns, labelled through `t`. */
export function systemColumns(t) {
  const label = (column) => t(`${PUBLISH_KEY}.Systems.Column.${column}`);
  return [
    { key: 'system', label: label('System'), rowHeader: true },
    { key: 'version', label: label('ExportVersion'), width: '200px' },
    { key: 'recipes', label: label('Recipes'), align: 'end', mono: true },
    { key: 'components', label: label('Components'), align: 'end', mono: true },
    { key: 'packItems', label: label('PackItems'), align: 'end', mono: true },
  ];
}

/** The `One`/`Other` key of a counted sentence. */
export function countKey(base, count) {
  return `${base}${count === 1 ? 'One' : 'Other'}`;
}

function publishedTime(entry) {
  const value = entry?.publishedAt;
  const time = typeof value === 'number' ? value : Date.parse(String(value ?? ''));
  return Number.isFinite(time) ? time : -Infinity;
}

/** The Publication Record entry with the greatest `publishedAt`, or null. */
export function latestPublication(records) {
  let latest = null;
  for (const entry of Object.values(records ?? {})) {
    if (!latest || publishedTime(entry) > publishedTime(latest)) latest = entry;
  }
  return latest;
}

/** The module fields an entry prefills; the version is a patch bump of the recorded one. */
export function moduleFieldsFromEntry(entry) {
  const module = entry?.module ?? {};
  return {
    id: String(module.id ?? ''),
    title: String(module.title ?? ''),
    description: String(module.description ?? ''),
    authors: (Array.isArray(module.authors) ? module.authors : []).join(', '),
    url: String(module.url ?? ''),
    version: isExportVersion(module.version) ? bumpExportVersionPatch(module.version) : '1.0.0',
  };
}

/** The fields on open: the latest entry's, else an id and title derived from the world title. */
export function initialModuleFields(records, worldTitle) {
  const latest = latestPublication(records);
  if (latest) return moduleFieldsFromEntry(latest);
  const title = String(worldTitle ?? '').trim();
  return {
    id: slugifySystemId(title),
    title,
    description: '',
    authors: '',
    url: '',
    version: '1.0.0',
  };
}

/** The fields after the id is edited: another entry's id re-prefills from it, else typing stands. */
export function fieldsForModuleId(records, fields, id) {
  const entry = Object.hasOwn(records ?? {}, id) ? records[id] : null;
  return entry ? { ...moduleFieldsFromEntry(entry), id } : { ...fields, id };
}

/** The systems selected on open: the latest entry's that still exist, else every system. */
export function initialSelection(systems, records) {
  const ids = systems.map(({ id }) => id);
  const kept = (latestPublication(records)?.systemIds ?? []).filter((id) => ids.includes(id));
  return kept.length > 0 ? kept : ids;
}

/** The url a publish sends: the typed one while the project URL is ticked, else none. */
export function publishedUrl(fields, urlEnabled) {
  return urlEnabled ? fields.url : '';
}

/**
 * The module field errors, keyed by field, each `{ code }`. A ticked project URL left blank is
 * `urlRequired`, which only the modal raises; an unticked one is never checked.
 */
export function moduleFieldErrors(
  fields,
  { gameSystemId, installedPackageIds, records, urlEnabled = fields.url !== '' }
) {
  const url = publishedUrl(fields, urlEnabled);
  const errors = validateModuleFields(
    { ...fields, url },
    { gameSystemId, installedPackageIds, publishedModuleIds: Object.keys(records ?? {}) }
  );
  if (urlEnabled && url.trim() === '') errors.push({ field: 'url', code: 'urlRequired' });
  return Object.fromEntries(errors.map(({ field, code }) => [field, { code }]));
}

/** What a plan says about each planned system, merged over what earlier plans said. */
export function mergePlannedRows(cache, summary) {
  const next = { ...cache };
  for (const system of summary?.systems ?? []) {
    next[system.systemId] = {
      suggestion: { version: system.suggestedExportVersion, reason: system.suggestionReason },
      lastPublished: system.recorded?.exportVersion ?? '',
      counts: system.counts,
      problemCount: system.blockers.length,
    };
  }
  return next;
}

/** One table row per system; a row never planned shows no suggestion, an unselected one no counts. */
export function systemRows(systems, { selected, versions, planned }) {
  return systems.map(({ id, name }) => {
    const known = planned[id] ?? null;
    const isSelected = selected.includes(id);
    const problemCount = isSelected ? (known?.problemCount ?? 0) : 0;
    return {
      id,
      name: String(name ?? '').trim() || id,
      selected: isSelected,
      version: versions[id] ?? '',
      versionValid: isExportVersion(versions[id]),
      suggestion: known?.suggestion ?? null,
      lastPublished: known?.lastPublished ?? '',
      counts: isSelected ? (known?.counts ?? null) : null,
      problemCount,
    };
  });
}

/**
 * What a row's version hints show: `restore`, the suggestion a selected row's typed version differs
 * from (else `''`); the reason chip `{ reason, tone }` when there is no restore; and the last
 * version line `{ key, version }`, `Last` beside a restore, `From` or `As` beside a reason.
 */
export function versionHints(row) {
  const suggestion = row.suggestion;
  const last = (suffix) =>
    row.lastPublished ? { key: `Systems.${suffix}`, version: row.lastPublished } : null;
  if (!suggestion) return { restore: '', reason: null, last: null };
  if (row.selected && row.version !== suggestion.version) {
    return { restore: suggestion.version, reason: null, last: last('Last') };
  }
  const tone = row.selected ? (REASON_TONES[suggestion.reason] ?? 'subtle') : 'subtle';
  const lastKey = LAST_KEYS[suggestion.reason];
  return {
    restore: '',
    reason: { reason: suggestion.reason, tone },
    last: lastKey ? last(lastKey) : null,
  };
}

/** The page of a `perPage`-row table that holds the row with `id`; the first when none does. */
export function pageOf(ids, id, perPage) {
  const index = ids.indexOf(id);
  return index === -1 ? 0 : Math.floor(index / Math.max(1, perPage));
}

/** The first reason Download is unavailable, as `{ key, data }`, or null when it may run. */
export function downloadBlock({
  planning,
  planFailed,
  selectedCount,
  problemCount,
  fieldErrorCount,
}) {
  if (planning) return { key: `${PUBLISH_KEY}.DownloadReason.Checking` };
  if (planFailed) return { key: `${PUBLISH_KEY}.DownloadReason.PlanFailed` };
  if (selectedCount === 0) return { key: `${PUBLISH_KEY}.DownloadReason.SelectSystem` };
  if (problemCount > 0) {
    const key = countKey(`${PUBLISH_KEY}.DownloadReason.Problems`, problemCount);
    return { key, data: { count: problemCount } };
  }
  if (fieldErrorCount > 0) return { key: `${PUBLISH_KEY}.DownloadReason.FixFields` };
  return null;
}

/** The References caption: the problems and the warnings counted, a part with none left out. */
export function referencesCount({ problems, warnings }, t) {
  const part = (base, count) => t(countKey(`${PUBLISH_KEY}.References.${base}`, count), { count });
  if (problems > 0 && warnings > 0) {
    return t(`${PUBLISH_KEY}.References.Count`, {
      problems: part('Problems', problems),
      warnings: part('Warnings', warnings),
    });
  }
  return problems > 0 ? part('Problems', problems) : part('Warnings', warnings);
}

/** The warnings a plan reports across its systems, before any row merges them. */
export function warningCount(summary) {
  return (summary?.systems ?? []).reduce((total, system) => total + system.warnings.length, 0);
}

/**
 * The summary's live headline, as `{ key, data }`; a ready plan with warnings adds `warnings`, a
 * second `{ key, data }` sentence that counts them.
 */
export function summaryHeadline({
  planning,
  planFailed,
  failedAttempts = 1,
  selectedCount,
  problemCount,
  warningCount: warnings = 0,
}) {
  const key = (suffix) => `${PUBLISH_KEY}.Summary.${suffix}`;
  if (planning) return { key: key('Checking') };
  // A repeated failure names its attempt, so the live region's text changes and is read again.
  if (planFailed && failedAttempts > 1) {
    return { key: key('PlanFailedAgain'), data: { count: failedAttempts } };
  }
  if (planFailed) return { key: key('PlanFailed') };
  if (selectedCount === 0) return { key: key('NoneSelected') };
  if (problemCount > 0) {
    return { key: countKey(key('Blocked'), problemCount), data: { count: problemCount } };
  }
  const ready = { key: countKey(key('Ready'), selectedCount), data: { count: selectedCount } };
  if (warnings === 0) return ready;
  return {
    ...ready,
    warnings: { key: countKey(key('ReadyWarnings'), warnings), data: { count: warnings } },
  };
}

/**
 * The footer's status line: `{ kind, tone, key?, data? }`. `kind` is `building` or `saves` (both
 * name `filename`), `reason` (Download's first reason as `key`/`data`), or `''` while the blocked
 * Notice stands. Its tone is `danger` while the plan has failed.
 */
export function footerStatus({ building, block, blocked, planFailed }) {
  const tone = planFailed ? 'danger' : '';
  if (building) return { kind: 'building', tone };
  if (blocked) return { kind: '', tone };
  if (block) return { kind: 'reason', tone, key: block.key, data: block.data };
  return { kind: 'saves', tone };
}

/** `template` split around its `{slot}`: `[before, after]`, or `[template, '']` without the slot. */
export function splitAtSlot(template, slot) {
  const at = String(template).indexOf(`{${slot}}`);
  if (at === -1) return [String(template), ''];
  return [template.slice(0, at), template.slice(at + slot.length + 2)];
}

/** The nonzero reference-class chips across the planned systems, in class order. */
export function classChips(summary, t) {
  const totals = {};
  for (const system of summary?.systems ?? []) {
    for (const [cls, count] of Object.entries(system.classes ?? {})) {
      totals[cls] = (totals[cls] ?? 0) + count;
    }
  }
  return CLASS_CHIPS.filter(({ cls }) => (totals[cls] ?? 0) > 0).map(({ cls, tone }) => ({
    cls,
    tone,
    count: totals[cls],
    label: t(countKey(`${PUBLISH_KEY}.Summary.Class.${cls}`, totals[cls]), { count: totals[cls] }),
  }));
}

function ownerOf(finding, systemName, t) {
  if (finding.code === 'exportVersionNotRaised') {
    return t(`${PUBLISH_KEY}.Owner.NotRaised`, { version: finding.recordedVersion });
  }
  if (finding.source === 'document') return finding.documentName || finding.documentId || '';
  if (finding.source === 'payload')
    return t(`${PUBLISH_KEY}.Owner.Payload`, { path: finding.path });
  return systemName;
}

function referenceOf(finding) {
  return String(
    finding.uuid ?? finding.value ?? finding.path ?? finding.systemIds?.join(', ') ?? ''
  );
}

const byCode = (a, b) => (a.code < b.code ? -1 : Number(a.code > b.code));

/** One system's findings of one severity, merged on code and reference with their owners kept. */
function mergedFindings(findings, { severity, systemId, context, systemName, t }) {
  const merged = new Map();
  for (const finding of findings) {
    const reference = referenceOf(finding);
    const key = `${severity}|${systemId}|${finding.code}|${reference}`;
    const owner = ownerOf(finding, systemName, t);
    const row = merged.get(key);
    if (row) {
      if (owner && !row.owners.includes(owner)) row.owners.push(owner);
      continue;
    }
    merged.set(key, {
      key,
      severity,
      kind: finding.code,
      kindLabel: t(`${PUBLISH_KEY}.Code.${finding.code}`),
      kindTone: severity === 'blocker' ? 'danger' : 'warning',
      owners: owner ? [owner] : [],
      context,
      reference,
      data: { 'data-publish-finding-system': systemId },
    });
  }
  return [...merged.values()];
}

/**
 * The References table's rows: every blocker, the whole publication's first and then each system's
 * in system order, then every warning in system order, grouped by kind within a system. Findings
 * of one system that share a code and a reference are one row, its owners joined by `join`; a row
 * whose owner is its context, a system-level finding, draws no context line.
 */
export function findingTableRows(summary, t, join = (owners) => owners.join(', ')) {
  const systems = summary?.systems ?? [];
  const whole = t(`${PUBLISH_KEY}.Summary.WholePublication`);
  const parts = [
    { severity: 'blocker', findings: summary?.blockers ?? [], systemId: '', context: whole },
    ...systems.map((system) => ({
      severity: 'blocker',
      findings: system.blockers,
      systemId: system.systemId,
      context: system.name,
    })),
    ...systems.map((system) => ({
      severity: 'warning',
      findings: [...system.warnings].sort(byCode),
      systemId: system.systemId,
      context: system.name,
    })),
  ];
  return parts.flatMap(({ severity, findings, systemId, context }) =>
    mergedFindings(findings, { severity, systemId, context, systemName: context, t }).map(
      ({ owners, ...row }) => {
        const owner = join(owners);
        return { ...row, owner, context: owner === row.context ? '' : row.context };
      }
    )
  );
}
