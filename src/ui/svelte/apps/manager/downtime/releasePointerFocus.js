/**
 * Keeps a click on a panel's plain content from parking focus on the panel itself.
 *
 * A panel is focusable (`tabindex="-1"`) so a provider swap can recover focus onto it, and a
 * programmatic focus target declares `data-keyboard-focus` to Foundry. Together they make a mouse
 * click on any copy inside it focus the panel, and Foundry then treats the window as focused: the
 * first Escape only blurs it, leaving a focus ring around the whole panel, instead of closing the
 * app. A press that lands on the panel's own box (not a control inside it) is released at once.
 * The press ends when the button comes up, so focus moved in code just after a click is kept.
 *
 * @param {HTMLElement} node
 * @returns {{ destroy(): void }}
 */
export function releasePointerFocus(node) {
  let pressed = false;
  let timer = 0;
  const doc = node.ownerDocument;
  const onPress = () => {
    pressed = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      pressed = false;
    }, 0);
  };
  const onRelease = () => {
    pressed = false;
  };
  const onFocus = () => {
    if (pressed) node.blur();
  };
  node.addEventListener('mousedown', onPress);
  node.addEventListener('focus', onFocus);
  doc.addEventListener('mouseup', onRelease, { capture: true });
  return {
    destroy() {
      clearTimeout(timer);
      node.removeEventListener('mousedown', onPress);
      node.removeEventListener('focus', onFocus);
      doc.removeEventListener('mouseup', onRelease, true);
    },
  };
}
