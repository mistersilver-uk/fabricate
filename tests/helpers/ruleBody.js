/** The body of the rule whose selector list is EXACTLY `selector`. */
export function ruleBody(source, selector) {
  const needle = `${selector} {`;
  for (let from = 0; ; ) {
    const start = source.indexOf(needle, from);
    if (start === -1) return null;
    const before = source.slice(0, start).trimEnd();
    if (before === '' || /[}>]$/u.test(before)) {
      const open = source.indexOf('{', start);
      return source.slice(open + 1, source.indexOf('}', open));
    }
    from = start + 1;
  }
}
