// One sentence for "this row moved". The Move up/down chevrons reflow a manager
// settings list in place, so without sight of it the move is observable only through a polite live
// region — and the sentence is one product statement, not a per-page one. Each page still owns its
// own region, because a page cannot announce into a sibling route; only the wording is shared.
import { localize } from './foundryBridge.js';
import { reorderSentence } from './listReorderSentence.js';

// `position` is ONE-BASED; callers hold a zero-based index.
export function reorderAnnouncementText(name, position, total) {
  return reorderSentence(localize, name, position, total);
}
