/**
 * A drag's payload read off its `dataTransfer` `text/plain` JSON, the form every Foundry 13 and 14
 * document drag writes and Foundry's own `getDragEventData` reads, with no Foundry read: the parsed
 * value, or `null` for no text or text that is not JSON.
 */
export function readDragPayload(event) {
  try {
    const raw = event?.dataTransfer?.getData?.('text/plain');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
