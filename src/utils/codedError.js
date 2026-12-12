/** `new ErrorClass(message)` carrying a stable `code` for callers and tests to branch on. */
export const coded = (code, message, ErrorClass = Error) =>
  Object.assign(new ErrorClass(message), { code });
