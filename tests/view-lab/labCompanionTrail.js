/**
 * The stand-in Downtime companion's trail drill-down: one control that states a whole
 * `breadcrumbs` trail, so a frame can show a companion's crumbs drawn by the Manager's own header.
 *
 * @param {object} options
 * @param {(tag: string, cssText: string, textContent?: string) => HTMLElement} options.element
 * @param {object|null} options.context The live mount's context.
 * @param {string} options.cssText The stand-in's own button style.
 * @returns {HTMLButtonElement}
 */
export function labCompanionTrailControl({ element, context, cssText }) {
  const button = element('button', cssText, 'Open The Beast of Blackwood from its board');
  button.type = 'button';
  // The literal hook, which the case registry's selector guard greps for.
  button.setAttribute('data-lab-companion-trail', '');
  button.addEventListener('click', () => {
    context?.setRouteChrome?.({
      title: 'The Beast of Blackwood',
      subtitle: 'Test companion activity · not a Fabricate surface',
      breadcrumbs: [
        { label: 'Boards & people', onSelect: () => context?.navigateToTab?.('crew') },
        { label: 'The Lantern Board', onSelect: () => context?.setRouteChrome?.(null) },
        { label: 'The Beast of Blackwood' },
      ],
    });
  });
  return button;
}
