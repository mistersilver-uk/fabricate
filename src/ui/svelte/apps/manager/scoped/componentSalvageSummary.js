/**
 * The `Salvage in {system}` note: what this component's salvage rules ARE, without opening the
 * editor. THREE BRANCHES — a system with salvage off stores none, a component with salvage off
 * yields nothing, and only the third has a mode, a DC and a result count to state.
 */
export function componentSalvageSummary(
  { featureEnabled, componentEnabled, modeLabel, dc, resultCount, routed = false, setCount = 0 },
  phrase
) {
  if (!featureEnabled) {
    return phrase(
      'FABRICATE.Admin.Manager.Component.InspectorSalvageFeatureOff',
      'Salvage is switched off for this system, so these rules store none.'
    );
  }
  if (!componentEnabled) {
    return phrase(
      'FABRICATE.Admin.Manager.Component.InspectorSalvageOff',
      'Salvage is disabled for this component.'
    );
  }
  // Routed salvage has no ordered list: it holds result SETS, one per outcome, and a DC only where
  // the caller states one (a fixed-range check has none), so the caller passes `dc: null` for it.
  const count = Number(routed ? setCount : resultCount) || 0;
  const results = routed
    ? phrase(
        count === 1
          ? 'FABRICATE.Admin.Manager.Component.InspectorSalvageSetsOne'
          : 'FABRICATE.Admin.Manager.Component.InspectorSalvageSets',
        count === 1 ? '{count} result set' : '{count} result sets',
        { count }
      )
    : phrase(
        count === 1
          ? 'FABRICATE.Admin.Manager.Component.InspectorSalvageResultsOne'
          : 'FABRICATE.Admin.Manager.Component.InspectorSalvageResults',
        count === 1 ? '{count} ordered result' : '{count} ordered results',
        { count }
      );
  const numericDc = Number(dc);
  if (Number.isFinite(numericDc) && numericDc >= 1) {
    return phrase(
      'FABRICATE.Admin.Manager.Component.InspectorSalvageWithDc',
      '{mode} · these rules’ DC is {dc} · {results}.',
      { mode: modeLabel, dc: numericDc, results }
    );
  }
  return phrase('FABRICATE.Admin.Manager.Component.InspectorSalvageNoDc', '{mode} · {results}.', {
    mode: modeLabel,
    results,
  });
}
