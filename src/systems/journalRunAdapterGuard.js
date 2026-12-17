/** The stable `code` of each reason a journal run authority cannot be composed. */
export const JOURNAL_RUN_ADAPTER_CODES = Object.freeze({
  ENGINE_ADAPTER_UNAVAILABLE: 'JOURNAL_RUN_ENGINE_ADAPTER_UNAVAILABLE',
});

/** Installs `authority` on `engine`, refusing with a coded TypeError when it has no adapter. */
export function installEngineAuthority(engine, authority) {
  if (typeof engine?.installVersionedRunAuthority !== 'function') {
    throw Object.assign(
      new TypeError('The versioned run engine authority adapter is unavailable'),
      { code: JOURNAL_RUN_ADAPTER_CODES.ENGINE_ADAPTER_UNAVAILABLE }
    );
  }
  engine.installVersionedRunAuthority(authority);
  return engine;
}
