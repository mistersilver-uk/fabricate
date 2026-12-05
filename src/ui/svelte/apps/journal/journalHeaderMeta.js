// The ordered quiet facts under a Journal detail's name. An iterative run folds its system and mode
// into one "{system} · {mode}" fact; every other run keeps the system, then the mode, as they were.
// Pure; `localize` is injected.

export function journalHeaderMeta(
  run,
  { modeLabel = '', terminal = false, finishedLabel = '', localize = (key) => key } = {}
) {
  const subtitle = run?.names?.subtitle ?? '';
  const iterative = run?.iterative ?? null;
  const lead = iterative ? [systemMode(subtitle, modeLabel, localize)] : [subtitle, modeLabel];
  const facts = [...lead, iterative?.meta?.step, iterative?.meta?.session];
  if (terminal) facts.push(finishedLabel);
  return facts.filter(Boolean);
}

function systemMode(system, mode, localize) {
  return system && mode
    ? localize('FABRICATE.App.Journal.Iterative.Meta.SystemMode', { system, mode })
    : system || mode;
}
