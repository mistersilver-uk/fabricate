/**
 * The stand-in Downtime companion's trail drill-downs: two controls that each state a whole
 * `breadcrumbs` trail, so a frame can show a companion's crumbs drawn by the Manager's own header.
 * The first states a realistic trail, and the second five long names that squeeze the row.
 */

/** Five crumbs whose names are too long for one row at any manager width. */
const LONG_TRAIL_LABELS = Object.freeze([
  'Boards, rumours and everyone the party owes a favour',
  'The Lantern Board at the Crossroads Inn of Old Harrow',
  'Contracts posted since the winter festival began',
  'The Beast of Blackwood and the missing shepherds',
  'Hunting the Beast of Blackwood through the northern marshes',
]);

/**
 * @param {object} options
 * @param {(tag: string, cssText: string, textContent?: string) => HTMLElement} options.element
 * @param {object|null} options.context The live mount's context.
 * @param {string} options.cssText The stand-in's own button style.
 * @returns {HTMLButtonElement[]}
 */
export function labCompanionTrailControls({ element, context, cssText }) {
  const control = (text, hook, chrome) => {
    const button = element('button', cssText, text);
    button.type = 'button';
    button.setAttribute(hook, '');
    button.addEventListener('click', () => context?.setRouteChrome?.(chrome()));
    return button;
  };
  // Each hook is written as a literal, which the case registry's selector guard greps for.
  const realistic = control(
    'Open The Beast of Blackwood from its board',
    'data-lab-companion-trail',
    () => ({
      title: 'The Beast of Blackwood',
      subtitle: 'Test companion activity · not a Fabricate surface',
      breadcrumbs: [
        { label: 'Boards & people', onSelect: () => context?.navigateToTab?.('crew') },
        { label: 'The Lantern Board', onSelect: () => context?.setRouteChrome?.(null) },
        { label: 'The Beast of Blackwood' },
      ],
    })
  );
  const long = control('Open a trail of five long names', 'data-lab-companion-long-trail', () => ({
    title: 'A long trail',
    subtitle: 'Test companion activity · not a Fabricate surface',
    breadcrumbs: LONG_TRAIL_LABELS.map((label, index) =>
      index < LONG_TRAIL_LABELS.length - 1 ? { label, onSelect: () => {} } : { label }
    ),
  }));
  return [realistic, long];
}
