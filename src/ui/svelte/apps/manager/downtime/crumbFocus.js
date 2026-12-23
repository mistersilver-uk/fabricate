import { tick } from 'svelte';

/** The Downtime route's visible panel, the focus target `releasePointerFocus.js` describes. */
const DOWNTIME_PANEL = '[data-world-downtime-host] .downtime-extension-panel:not([hidden])';

/**
 * Press a companion's crumb through the route-chrome channel, keeping focus in the Manager.
 *
 * Pressing a crumb usually redraws the trail, which can remove the button that had focus and leave
 * focus on the document body. When that happens, focus moves to the Downtime panel. When the
 * companion has moved focus itself, or the pressed button is still drawn, focus stays where it is.
 *
 * @param {{ selectCrumb(crumb: object): (boolean|Promise<boolean>) }} channel
 * @param {object} crumb One crumb of the live chrome's `breadcrumbs`.
 * @returns {Promise<void>} Settles once the press is answered and focus is placed.
 */
export async function pressCrumbKeepingFocus(channel, crumb) {
  const doc = globalThis.document;
  const pressed = doc?.activeElement ?? null;
  await channel.selectCrumb(crumb);
  if (!doc || !pressed || pressed === doc.body) return;
  await tick();
  const lost = !pressed.isConnected && (!doc.activeElement || doc.activeElement === doc.body);
  if (lost) doc.querySelector(DOWNTIME_PANEL)?.focus?.();
}
