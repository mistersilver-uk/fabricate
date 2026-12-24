/**
 * What Component Studio's complications section reads for an activity whose complications never
 * fire, by why: `off` resolves progressively with its gathering rules' switch off, `none` does not
 * resolve progressively. Each is the header pill, its title, and the Applies-to chip's note, as
 * `[key, fallback]` with FULL key literals, so `tests/ui-lang-keys-resolve.test.js` sees each.
 */
export const SILENT_ACTIVITY_COPY = Object.freeze({
  off: {
    pill: ['FABRICATE.Admin.Manager.Component.Complications.ActivityOff', '{activity} · off'],
    title: [
      'FABRICATE.Admin.Manager.Component.Complications.ActivitySwitchedOff',
      '{activity} complications are switched off in this system’s gathering rules, so a complication enabled for it is stored but never fires.',
    ],
    note: ['FABRICATE.Admin.Manager.Component.Complications.SwitchedOff', '· off'],
  },
  none: {
    pill: ['FABRICATE.Admin.Manager.Component.Complications.ActivityNone', '{activity} · n/a'],
    title: [
      'FABRICATE.Admin.Manager.Component.Complications.ActivityNotProgressive',
      '{activity} does not use progressive resolution in this system, so a complication enabled for it is stored but never fires.',
    ],
    note: ['FABRICATE.Admin.Manager.Component.Complications.NotProgressive', '· not progressive'],
  },
});
