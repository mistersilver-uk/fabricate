import { getDragEventData } from '../util/foundryBridge.js';

import { dropListener } from './dropListener.js';

// Fabricate's own drop targets: `dropListener` reading each drop through the host bridge's
// `getDragEventData`, which honours a system's `TextEditor.implementation` override and reads `{}`
// for a drop with no JSON payload.
export function dragDrop(node, options) {
  const reading = (given) => ({ ...given, parse: given?.parse ?? getDragEventData });
  const listener = dropListener(node, reading(options));
  return {
    update: (next) => listener.update(reading(next)),
    destroy: () => listener.destroy(),
  };
}
