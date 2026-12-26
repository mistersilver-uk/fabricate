import { dropFormulaErrors } from '../utils/dropRowAmount.js';

import { resolvedComponentsFor } from './scopedEntityReads.js';

function componentList(systemOrComponents = null) {
  if (Array.isArray(systemOrComponents)) return systemOrComponents;
  // Only the ID SET is consumed downstream, and the read union's row set is the in-system
  // array's row set, so this repoint cannot widen or narrow what the validator accepts.
  // ratchet-exempt(world-scope): guard
  if (Array.isArray(systemOrComponents?.components)) {
    return resolvedComponentsFor(systemOrComponents);
  }
  if (Array.isArray(systemOrComponents?.items)) return systemOrComponents.items;
  return [];
}

function componentIds(systemOrComponents = null) {
  return new Set(
    componentList(systemOrComponents)
      .map((component) => String(component?.id || '').trim())
      .filter(Boolean)
  );
}

function taskLabel(task = {}, index = 0) {
  return String(task?.name || task?.id || `Task ${index + 1}`).trim();
}

function rowLabel(row = {}, index = 0) {
  return String(row?.name || row?.id || `row ${index + 1}`).trim();
}

function isItemDocument(document) {
  if (!document) return false;
  const documentName = document.documentName || document.constructor?.documentName || '';
  if (documentName) return documentName === 'Item';
  return true;
}

async function defaultAsyncUuidResolver(uuid) {
  if (!uuid) return null;
  try {
    if (typeof globalThis.fromUuid === 'function') {
      const document = await globalThis.fromUuid(uuid);
      if (document) return document;
    }
    if (typeof globalThis.fromUuidSync === 'function') {
      return globalThis.fromUuidSync(uuid) || null;
    }
  } catch {
    return null;
  }
  return null;
}

function defaultSyncUuidResolver(uuid) {
  if (!uuid || typeof globalThis.fromUuidSync !== 'function') return;
  try {
    return globalThis.fromUuidSync(uuid) || null;
  } catch {
    return null;
  }
}

function normalizeTasks(tasks = []) {
  return Array.isArray(tasks) ? tasks : [];
}

function normalizeRows(task = {}) {
  return Array.isArray(task?.dropRows ?? task?.itemDrops) ? (task.dropRows ?? task.itemDrops) : [];
}

/** Stable `code`s on the issue records the gathering drop-reference validator produces. */
export const GATHERING_DROP_ISSUE_CODES = Object.freeze({
  TASK_NO_ENABLED_ROW: 'TASK_NO_ENABLED_ROW',
  QUANTITY_NOT_POSITIVE: 'QUANTITY_NOT_POSITIVE',
  QUANTITY_FORMULA: 'QUANTITY_FORMULA',
  DROP_RATE_OUT_OF_RANGE: 'DROP_RATE_OUT_OF_RANGE',
  UNKNOWN_COMPONENT: 'UNKNOWN_COMPONENT',
  TARGET_MISSING: 'TARGET_MISSING',
  ITEM_UUID_NOT_AN_ITEM: 'ITEM_UUID_NOT_AN_ITEM',
});

const CODES = GATHERING_DROP_ISSUE_CODES;

const ROW_RENDERERS = {
  [CODES.QUANTITY_NOT_POSITIVE]: () => 'quantity must be positive',
  [CODES.QUANTITY_FORMULA]: (issue) => issue.problem,
  [CODES.DROP_RATE_OUT_OF_RANGE]: () => 'dropRate must be an integer from 0 to 100',
  [CODES.UNKNOWN_COMPONENT]: (issue) => `references unknown componentId "${issue.componentId}"`,
  [CODES.TARGET_MISSING]: () => 'requires componentId or itemUuid',
  [CODES.ITEM_UUID_NOT_AN_ITEM]: (issue) =>
    `itemUuid "${issue.itemUuid}" does not resolve to an Item`,
};

/** Render one issue record to its human-readable message. */
export function renderGatheringDropIssue(issue) {
  const prefix = issue.systemId ? `System "${issue.systemId}" ` : '';
  const label = `${prefix}Task "${issue.task}"`;
  if (issue.code === CODES.TASK_NO_ENABLED_ROW) return `${label} requires at least one drop row`;
  return `${label} drop row "${issue.row}" ${ROW_RENDERERS[issue.code](issue)}`;
}

function baseDropIssues(row, where) {
  const issues = [];
  const quantity = Number(row?.quantity);
  const dropRate = Number(row?.dropRate);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    issues.push({ code: CODES.QUANTITY_NOT_POSITIVE, ...where });
  }
  if (!Number.isInteger(dropRate) || dropRate < 0 || dropRate > 100) {
    issues.push({ code: CODES.DROP_RATE_OUT_OF_RANGE, ...where });
  }
  for (const problem of dropFormulaErrors(row)) {
    issues.push({ code: CODES.QUANTITY_FORMULA, ...where, problem });
  }
  return issues;
}

/**
 * Inspect one row without resolving UUIDs. Returns the issues found plus the item UUID that still
 * needs resolving (empty when the row is settled).
 */
function inspectRow(row, where, context) {
  const issues = context.validateBasics ? baseDropIssues(row, where) : [];
  const componentId = String(row?.componentId || '').trim();
  const itemUuid = String(row?.itemUuid || '').trim();
  if (componentId) {
    if (context.hasComponentContext && !context.ids.has(componentId)) {
      issues.push({ code: CODES.UNKNOWN_COMPONENT, ...where, componentId });
    }
    return { issues, pendingUuid: '' };
  }
  if (!itemUuid) {
    issues.push({ code: CODES.TARGET_MISSING, ...where });
    return { issues, pendingUuid: '' };
  }
  return { issues, pendingUuid: itemUuid };
}

function makeContext({ system, systemId, validateBasics }) {
  return {
    ids: componentIds(system),
    hasComponentContext: system !== null && system !== undefined,
    systemId: systemId || '',
    validateBasics,
  };
}

function* taskRows(tasks, context, { requireAtLeastOneEnabled, validateDisabledRows }) {
  for (const [taskIndex, task] of normalizeTasks(tasks).entries()) {
    const rows = normalizeRows(task);
    const taskWhere = { systemId: context.systemId, task: taskLabel(task, taskIndex) };
    if (requireAtLeastOneEnabled && rows.every((row) => !(row?.enabled !== false))) {
      yield { issue: { code: CODES.TASK_NO_ENABLED_ROW, ...taskWhere } };
    }
    for (const [rowIndex, row] of rows.entries()) {
      if (!shouldValidateRow(row, validateDisabledRows)) continue;
      const where = { ...taskWhere, row: rowLabel(row, rowIndex) };
      const { issues, pendingUuid } = inspectRow(row, where, context);
      for (const issue of issues) yield { issue };
      if (pendingUuid) yield { where, pendingUuid };
    }
  }
}

function shouldValidateRow(row, validateDisabledRows) {
  return validateDisabledRows || row?.enabled !== false;
}

const notAnItem = (where, itemUuid) => ({
  code: CODES.ITEM_UUID_NOT_AN_ITEM,
  ...where,
  itemUuid,
});

/**
 * Validate gathering task drop row targets with an async UUID resolver, returning coded issues.
 *
 * @param {object} options
 * @param {object[]} options.tasks Gathering tasks.
 * @param {object|object[]} options.system Owning system or component list.
 * @param {string} [options.systemId] Owning system id for diagnostics.
 * @param {Function} [options.resolveUuid] Async UUID resolver.
 * @param {boolean} [options.requireAtLeastOneEnabled=true] Require each task to have an enabled row.
 * @param {boolean} [options.validateDisabledRows=true] Validate disabled row targets too.
 * @returns {Promise<object[]>} Records of `{ code, ...data }`.
 */
export async function gatheringDropReferenceIssues({
  tasks = [],
  system = null,
  systemId = '',
  resolveUuid = defaultAsyncUuidResolver,
  requireAtLeastOneEnabled = true,
  validateDisabledRows = true,
  validateBasics = true,
} = {}) {
  const context = makeContext({ system, systemId, validateBasics });
  const options = { requireAtLeastOneEnabled, validateDisabledRows };
  const issues = [];
  for (const step of taskRows(tasks, context, options)) {
    if (step.issue) {
      issues.push(step.issue);
    } else if (!isItemDocument(await resolveUuid(step.pendingUuid))) {
      issues.push(notAnItem(step.where, step.pendingUuid));
    }
  }
  return issues;
}

/**
 * Validate gathering task drop row targets when only synchronous UUID lookup is available.
 * If no sync resolver exists, item UUID rows are treated as unknown rather than invalid.
 *
 * @param {object} options
 * @returns {object[]} Records of `{ code, ...data }`.
 */
export function gatheringDropReferenceIssuesSync({
  tasks = [],
  system = null,
  systemId = '',
  resolveUuid = defaultSyncUuidResolver,
  requireAtLeastOneEnabled = true,
  validateDisabledRows = true,
  validateBasics = true,
} = {}) {
  const context = makeContext({ system, systemId, validateBasics });
  const options = { requireAtLeastOneEnabled, validateDisabledRows };
  const issues = [];
  for (const step of taskRows(tasks, context, options)) {
    if (step.issue) {
      issues.push(step.issue);
      continue;
    }
    const document = resolveUuid(step.pendingUuid);
    if (document !== undefined && !isItemDocument(document)) {
      issues.push(notAnItem(step.where, step.pendingUuid));
    }
  }
  return issues;
}

/** String-message form of {@link gatheringDropReferenceIssues}. */
export async function validateGatheringDropReferences(options = {}) {
  return (await gatheringDropReferenceIssues(options)).map(renderGatheringDropIssue);
}

/** String-message form of {@link gatheringDropReferenceIssuesSync}. */
export function validateGatheringDropReferencesSync(options = {}) {
  return gatheringDropReferenceIssuesSync(options).map(renderGatheringDropIssue);
}

/**
 * Validate every system's tasks in a gathering config and throw when any drop row is invalid.
 * The thrown error carries `code` and the coded `issues`; its message is the rendered issues.
 */
export async function assertGatheringConfigDropReferences({ gatheringConfig, components, code }) {
  const systems =
    gatheringConfig?.systems && typeof gatheringConfig.systems === 'object'
      ? gatheringConfig.systems
      : {};
  const issues = [];
  for (const [systemId, systemConfig] of Object.entries(systems)) {
    if (!Array.isArray(systemConfig?.tasks)) continue;
    const found = await gatheringDropReferenceIssues({
      tasks: systemConfig.tasks,
      system: { components },
      systemId,
    });
    issues.push(...found);
  }
  if (issues.length === 0) return;
  const message = `Invalid gatheringConfig: ${issues.map(renderGatheringDropIssue).join('; ')}`;
  throw Object.assign(new Error(message), { code, issues });
}
