/**
 * A `rejects`/`throws` validator for a developer-facing error that carries no stable code yet:
 * it must be exactly `ErrorClass` and its message must name every fragment (an id, an action).
 * A mismatch throws with the received class and message, so a failure reads on its own.
 */
export const errorNaming =
  (ErrorClass, ...fragments) =>
  (error) => {
    const message = String(error?.message ?? '');
    const missing = fragments.filter((fragment) => !message.includes(fragment));
    if (error?.constructor === ErrorClass && missing.length === 0) return true;
    const received = [error?.constructor?.name, message].join(': ');
    throw new Error(`expected ${ErrorClass.name} naming ${missing.join(', ')}; got ${received}`, {
      cause: error,
    });
  };

/** {@link errorNaming} for a plain `Error`. */
export const plainErrorNaming = (...fragments) => errorNaming(Error, ...fragments);
