/** Stable `code`s on the errors a manager throws when a non-GM attempts a GM-only mutation. */
export const PERMISSION_CODES = Object.freeze({
  GM_REQUIRED: 'GM_PERMISSIONS_REQUIRED',
});

/** Throw a coded `Error` unless the current user is a GM; `action` names what was attempted. */
export function assertGameMaster(action) {
  if (!globalThis.game?.user?.isGM) {
    throw Object.assign(new Error(`GM permissions required: ${action}`), {
      code: PERMISSION_CODES.GM_REQUIRED,
    });
  }
}
