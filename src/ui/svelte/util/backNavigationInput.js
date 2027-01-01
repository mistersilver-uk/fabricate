/**
 * Binds Alt+Left and mouse button 3 on the application element, in the bubble phase.
 * Both are consumed so the browser's own Back never reaches Foundry. An open modal consumes
 * them and goes nowhere; a focused text control keeps Alt+Left but never button 3.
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

/** @returns {boolean} True when a modal dialog is open under `element`. */
export function modalIsOpen(element) {
  return element?.querySelector?.(MODAL_SELECTOR) != null;
}

function consume(event) {
  event.preventDefault();
  event.stopPropagation();
}

/**
 * @param {HTMLElement} element The application element.
 * @param {() => void} onBack
 * @returns {() => void} Unbinds every listener.
 */
export function bindBackNavigation(element, onBack) {
  const modalOpen = () => modalIsOpen(element);
  const typing = () => isTextControl(element.ownerDocument?.activeElement ?? null);

  // An open modal consumes Alt+Left and goes nowhere; a focused text control keeps the key.
  const onKeydown = (event) => {
    if (event.key !== 'ArrowLeft' || !event.altKey) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (modalOpen()) return consume(event);
    if (typing()) return;
    consume(event);
    onBack();
  };

  // Foundry cancels button 3's pointerdown, so no mousedown or mouseup follows it: pointerup is
  // the release that always arrives, and cancelling it keeps the browser on the page. It still
  // propagates, because Foundry restores its pressed cursor from it.
  const onPointerUp = (event) => {
    if (event.button !== 3) return;
    event.preventDefault();
    if (!modalOpen()) onBack();
  };

  const onMouse = (event) => {
    if (event.button === 3) consume(event);
  };

  const mouseTypes = ['mousedown', 'mouseup', 'auxclick'];
  element.addEventListener('keydown', onKeydown);
  element.addEventListener('pointerup', onPointerUp);
  for (const type of mouseTypes) element.addEventListener(type, onMouse);
  return () => {
    element.removeEventListener('keydown', onKeydown);
    element.removeEventListener('pointerup', onPointerUp);
    for (const type of mouseTypes) element.removeEventListener(type, onMouse);
  };
}
