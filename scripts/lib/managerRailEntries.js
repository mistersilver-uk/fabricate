/** The manager rail's entries: each stable id, its visible label, and the lang key that label
 *  resolves from. */

/** The SYSTEM-scope rail entries a selected crafting system renders, in DOM order. */
export const MANAGER_SYSTEM_RAIL_ENTRIES = Object.freeze([
  Object.freeze({
    id: 'manager-nav-system-overview',
    label: 'System Overview',
    labelKey: 'FABRICATE.Admin.Manager.SystemEdit.Nav',
  }),
  Object.freeze({
    id: 'manager-nav-crafting',
    label: 'Crafting',
    labelKey: 'FABRICATE.Admin.Manager.Nav.Crafting',
  }),
  Object.freeze({
    id: 'manager-nav-component-rules',
    label: 'Component Rules',
    labelKey: 'FABRICATE.Admin.Manager.Nav.ComponentRules',
  }),
  Object.freeze({
    id: 'manager-nav-tags',
    label: 'Tags & Categories',
    labelKey: 'FABRICATE.Admin.Manager.Nav.TagsCategories',
  }),
  Object.freeze({
    id: 'manager-nav-essence-rules',
    label: 'Essence Rules',
    labelKey: 'FABRICATE.Admin.Manager.Nav.EssenceRules',
  }),
  Object.freeze({
    id: 'manager-nav-tool-rules',
    label: 'Tool Rules',
    labelKey: 'FABRICATE.Admin.Manager.Nav.ToolRules',
  }),
  Object.freeze({
    id: 'manager-nav-checks',
    label: 'Checks',
    labelKey: 'FABRICATE.Admin.Manager.Nav.Checks',
  }),
  Object.freeze({
    id: 'manager-nav-gathering',
    label: 'Gathering',
    labelKey: 'FABRICATE.Admin.Manager.Nav.Environments',
  }),
  Object.freeze({
    id: 'manager-nav-graph',
    label: 'Graph',
    labelKey: 'FABRICATE.Admin.Manager.Nav.Graph',
  }),
]);

/** The WORLD-scope rail leaves this epic adds, in the prototype's authored order. */
export const MANAGER_WORLD_SCOPED_RAIL_ENTRIES = Object.freeze([
  Object.freeze({
    id: 'manager-world-nav-component-catalogue',
    label: 'Component catalogue',
    labelKey: 'FABRICATE.Admin.Manager.Scoped.ComponentCatalogueTitle',
  }),
  Object.freeze({
    id: 'manager-world-nav-vocabulary',
    label: 'Tags & Categories',
    labelKey: 'FABRICATE.Admin.Manager.Scoped.VocabularyTitle',
  }),
  Object.freeze({
    id: 'manager-world-nav-essence-catalogue',
    label: 'Essence Catalogue',
    labelKey: 'FABRICATE.Admin.Manager.Scoped.EssenceCatalogueTitle',
  }),
  Object.freeze({
    id: 'manager-world-nav-tool-catalogue',
    label: 'Tools Catalogue',
    labelKey: 'FABRICATE.Admin.Manager.Scoped.ToolCatalogueTitle',
  }),
]);

/** The CSS selector for one rail entry, scoped to the manager window. */
export function railSelector(id) {
  return `.fabricate-manager #${id}`;
}
