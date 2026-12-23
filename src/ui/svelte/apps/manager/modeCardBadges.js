/**
 * A system mode's option cards with their badges: "Current" on the saved mode, and "Selected" on a
 * staged mode other than the saved one. Every settings screen's mode cards share these two words.
 */
export function withModeBadges(options, { saved, staged = null }, text) {
  const current = {
    label: text('FABRICATE.Admin.Manager.ModeCards.CurrentBadge'),
    tone: 'positive',
  };
  const selected = {
    label: text('FABRICATE.Admin.Manager.ModeCards.SelectedBadge'),
    tone: 'accent',
  };
  return options.map((option) => {
    if (option.value === saved) return { ...option, badge: current };
    if (option.value === staged) return { ...option, badge: selected };
    return option;
  });
}
