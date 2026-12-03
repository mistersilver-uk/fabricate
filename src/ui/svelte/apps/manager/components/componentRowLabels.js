/**
 * The per-row labels a member component row names itself by: the edit and bulk-select controls'
 * accessible names, and its Starting counters chip, `''` when the projection carries no summary.
 * `format(key, fallback, replacements)` is the browser's localizer.
 */
export function componentRowLabels(item, format) {
  const count = Number(item?.startRulesSummary?.count) || 0;
  const startRulesLabel =
    count === 1
      ? format('FABRICATE.Admin.Manager.Component.StartRulesChipOne', '1 counter rule')
      : format('FABRICATE.Admin.Manager.Component.StartRulesChip', '{count} counter rules', {
          count,
        });
  return {
    editNamedLabel: format('FABRICATE.Admin.Manager.Component.EditNamed', 'Edit {name}', {
      name: item.name,
    }),
    selectLabel: format(
      'FABRICATE.Admin.Manager.BulkEdit.SelectRow',
      'Select {name} for bulk edit',
      {
        name: item.name,
      }
    ),
    startRulesLabel: count > 0 ? startRulesLabel : '',
  };
}
