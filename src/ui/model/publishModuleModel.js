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

/** The module detail fields in form order, with their label key suffix and type face. */
export const DETAIL_FIELDS = Object.freeze([
  { field: 'id', label: 'Id', face: 'mono' },
  { field: 'title', label: 'Title', face: 'sans' },
  { field: 'version', label: 'Version', face: 'mono' },
  { field: 'authors', label: 'Authors', face: 'sans' },
  { field: 'url', label: 'Url', face: 'sans' },
]);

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

/** The module field errors, keyed by field, each `{ code }`. */
export function moduleFieldErrors(fields, { gameSystemId, installedPackageIds, records }) {
  const errors = validateModuleFields(fields, {
    gameSystemId,
    installedPackageIds,
    publishedModuleIds: Object.keys(records ?? {}),
  });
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

/** One table row per system; a row never planned shows no suggestion or counts. */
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
      counts: known?.counts ?? null,
      problemCount,
    };
  });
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

/** The summary's live headline, as `{ key, data }`. */
export function summaryHeadline({
  planning,
  planFailed,
  failedAttempts = 1,
  selectedCount,
  problemCount,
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
  return { key: countKey(key('Ready'), selectedCount), data: { count: selectedCount } };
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

function findingRow(finding, index, { severity, systemName, t }) {
  return {
    key: `${severity}-${finding.code}-${index}`,
    severity,
    kind: finding.code,
    kindLabel: t(`${PUBLISH_KEY}.Code.${finding.code}`),
    kindTone: severity === 'blocker' ? 'danger' : 'warning',
    owner: ownerOf(finding, systemName, t),
    reference: referenceOf(finding),
  };
}

/** Blockers first, then warnings grouped by kind. */
function findingRows(blockers, warnings, systemName, t) {
  const grouped = [...warnings].sort((a, b) => (a.code < b.code ? -1 : Number(a.code > b.code)));
  return [
    ...blockers.map((finding, index) =>
      findingRow(finding, index, { severity: 'blocker', systemName, t })
    ),
    ...grouped.map((finding, index) =>
      findingRow(finding, index, { severity: 'warning', systemName, t })
    ),
  ];
}

/** One well per system with findings, blocked ones first, after the whole publication's well. */
export function findingWells(summary, t) {
  const wells = [];
  const global = summary?.blockers ?? [];
  if (global.length > 0) {
    const label = t(`${PUBLISH_KEY}.Summary.WholePublication`);
    wells.push({ id: '', label, rows: findingRows(global, [], label, t) });
  }
  const blocked = (system) => (system.blockers?.length > 0 ? 0 : 1);
  const systems = [...(summary?.systems ?? [])].sort((a, b) => blocked(a) - blocked(b));
  for (const system of systems) {
    const rows = findingRows(system.blockers, system.warnings, system.name, t);
    if (rows.length > 0) wells.push({ id: system.systemId, label: system.name, rows });
  }
  return wells;
}
