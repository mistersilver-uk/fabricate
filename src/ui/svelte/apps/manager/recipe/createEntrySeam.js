/**
 * The create seam between a requirement row's footer and the caller's store write.
 *
 * `withRefusalNotice(onCreate, notify)` answers `onCreate(kind, name)` with a function that awaits
 * it; a refused write is said once through `notify` and thrown on, so the row takes its optimistic
 * entry back. With no `onCreate` it answers `null`, which draws no create footer.
 */
export function withRefusalNotice(onCreate, notify) {
  if (typeof onCreate !== 'function') return null;
  return async (kind, name) => {
    try {
      return await onCreate(kind, name);
    } catch (error) {
      notify(kind, name);
      throw error;
    }
  };
}
