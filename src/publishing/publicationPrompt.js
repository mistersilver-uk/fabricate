/**
 * The install prompt's `DialogV2` content: every system of every offered module with its status,
 * every interpolated string escaped. Repair renders each `alreadyPresent` system as an unchecked
 * opt-in checkbox; its controls carry `data-fabricate-publication-*` attributes.
 */
import { escapeHtml } from '../utils/html.js';

import { INSTALLATION_STATUS } from './installationStatus.js';

const STATUS_LABEL_KEYS = Object.freeze({
  [INSTALLATION_STATUS.INSTALL]: 'FABRICATE.Publications.Status.Install',
  [INSTALLATION_STATUS.UPDATE]: 'FABRICATE.Publications.Status.Update',
  [INSTALLATION_STATUS.CURRENT]: 'FABRICATE.Publications.Status.Current',
  [INSTALLATION_STATUS.MISSING]: 'FABRICATE.Publications.Status.Missing',
  [INSTALLATION_STATUS.ALREADY_PRESENT]: 'FABRICATE.Publications.Status.AlreadyPresent',
  [INSTALLATION_STATUS.NAME_COLLISION]: 'FABRICATE.Publications.Status.NameCollision',
});

const OPT_IN_SELECTOR = 'input[data-fabricate-publication-opt-in]:checked';

/** The localization key naming `status` in the prompt. */
export function statusLabelKey(status) {
  return STATUS_LABEL_KEYS[status] ?? STATUS_LABEL_KEYS[INSTALLATION_STATUS.CURRENT];
}

function systemAttributes(moduleId, system) {
  return (
    `data-fabricate-publication-module="${escapeHtml(moduleId)}" ` +
    `data-fabricate-publication-system="${escapeHtml(system.systemId)}"`
  );
}

function systemRow(moduleId, system, { localize, repair }) {
  const attributes = systemAttributes(moduleId, system);
  const label =
    `${escapeHtml(system.name || system.systemId)} <code>${escapeHtml(system.systemId)}</code> ` +
    `(${escapeHtml(localize(statusLabelKey(system.status)))})`;
  if (repair && system.status === INSTALLATION_STATUS.ALREADY_PRESENT) {
    return (
      `<li data-fabricate-publication-status="${system.status}"><label>` +
      `<input type="checkbox" data-fabricate-publication-opt-in ${attributes}> ${label}` +
      '</label></li>'
    );
  }
  return `<li data-fabricate-publication-status="${system.status}" ${attributes}>${label}</li>`;
}

function moduleSection(module, options) {
  const rows = module.systems.map((system) => systemRow(module.moduleId, system, options));
  return (
    `<section data-fabricate-publication-module="${escapeHtml(module.moduleId)}">` +
    `<h3>${escapeHtml(module.title || module.moduleId)} ` +
    `<code>${escapeHtml(module.moduleId)}</code></h3>` +
    `<ul>${rows.join('')}</ul></section>`
  );
}

/**
 * The prompt markup for `modules` (`{ moduleId, title, systems: { systemId, name, status }[] }[]`),
 * worded through `localize(key)`; `repair` adds the overwrite warning and the opt-in rows.
 */
export function buildPublicationPromptContent({ modules, localize, repair = false }) {
  const introKey = repair
    ? 'FABRICATE.Publications.Prompt.RepairIntro'
    : 'FABRICATE.Publications.Prompt.Intro';
  const hasOptIn = modules.some((module) =>
    module.systems.some((system) => system.status === INSTALLATION_STATUS.ALREADY_PRESENT)
  );
  const warning =
    repair && hasOptIn
      ? `<p>${escapeHtml(localize('FABRICATE.Publications.Prompt.OverwriteWarning'))}</p>`
      : '';
  const sections = modules.map((module) => moduleSection(module, { localize, repair }));
  return (
    '<div data-fabricate-publication-prompt>' +
    `<p>${escapeHtml(localize(introKey))}</p>${warning}${sections.join('')}</div>`
  );
}

/** The opt-in rows ticked in the dialog's `form`, as `{ moduleId, systemId }[]`. */
export function readPromptOptIns(form) {
  if (typeof form?.querySelectorAll !== 'function') return [];
  return [...form.querySelectorAll(OPT_IN_SELECTOR)].map((input) => ({
    moduleId: input.dataset.fabricatePublicationModule,
    systemId: input.dataset.fabricatePublicationSystem,
  }));
}
