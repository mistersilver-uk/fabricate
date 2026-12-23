/**
 * The tooltip facade a Fabricate root hands its tree as `APP_TOOLTIPS`. Each call reads
 * `game.tooltip` when it runs, because the facade is built at import and Foundry constructs the
 * manager, from `CONFIG.ux.TooltipManager`, only after `init`; with none, `show` and `hide` do
 * nothing and `owns` answers false.
 */
export const foundryTooltips = Object.freeze({
  /** Show `text` as plain text beside `element`, the tooltip carrying `cssClass` when given. */
  show(element, text, cssClass) {
    globalThis.game?.tooltip?.activate(element, { text, ...(cssClass && { cssClass }) });
  },
  /** Whether the open tooltip is `element`'s. */
  owns: (element) => Boolean(element) && globalThis.game?.tooltip?.element === element,
  /** Close the open tooltip only while it is `element`'s. */
  hide(element) {
    if (foundryTooltips.owns(element)) globalThis.game.tooltip.deactivate();
  },
  /**
   * Holds `element`'s `aria-describedby` at `read()` whenever it changes, after `tooltip` while the
   * open tooltip is `element`'s, because Foundry's tooltip writes `tooltip` alone on open and
   * removes the attribute on close, and without `tooltip` when `repeats` says the tooltip's text is
   * the description's, which a reader would otherwise say twice; returns the stop. Called again with
   * a new `repeats` it corrects an open tooltip's at once.
   */
  holdDescribedBy(element, read, repeats = false) {
    const hold = () => {
      const ids = read();
      if (!ids) return;
      const held = foundryTooltips.owns(element) && !repeats ? `tooltip ${ids}` : ids;
      if (element.getAttribute('aria-describedby') !== held) {
        element.setAttribute('aria-describedby', held);
      }
    };
    const observer = new MutationObserver(hold);
    if (foundryTooltips.owns(element)) hold();
    observer.observe(element, { attributeFilter: ['aria-describedby'] });
    return () => observer.disconnect();
  },
});
