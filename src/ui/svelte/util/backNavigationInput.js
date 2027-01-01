/**
 * Binds Alt+Left and mouse button 3 on the application element, in the bubble phase.
 * Both are consumed so the browser's own Back never reaches Foundry; a focused text control
 * or an open modal keeps the input untouched.
 */

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);
const MODAL_SELECTOR = '[role="dialog"][aria-modal="true"], dialog[open]';

/**
 * @param {Element|null} active
 * @returns {boolean} True when the focused element takes typed text.
 */
export function isTextControl(active) {
  if (!active) return false;
  const tag = active.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') return !NON_TEXT_INPUT_TYPES.has(String(active.type).toLowerCase());
  return active.isContentEditable === true;
}

/**
 * @param {HTMLElement} element The application element.
 * @param {() => void} onBack
 * @returns {() => void} Unbinds both listeners.
 */
export function bindBackNavigation(element, onBack) {
  const blocked = () =>
    isTextControl(element.ownerDocument?.activeElement ?? null) ||
    element.querySelector(MODAL_SELECTOR) !== null;

  function consume(event) {
    event.preventDefault();
    event.stopPropagation();
    onBack();
  }

  const onKeydown = (event) => {
    if (event.key !== 'ArrowLeft' || !event.altKey) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || blocked()) return;
    consume(event);
  };
  const onMouseup = (event) => {
    if (event.button !== 3 || blocked()) return;
    consume(event);
  };

  element.addEventListener('keydown', onKeydown);
  element.addEventListener('mouseup', onMouseup);
  return () => {
    element.removeEventListener('keydown', onKeydown);
    element.removeEventListener('mouseup', onMouseup);
  };
}
