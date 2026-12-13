/** An effect journal with each coded `returned` result's `message` left out: a coded result is told
 *  apart by its code, so a golden pins the code and not the wording. */
export const byCode = (entries) =>
  entries.map(([effect, value, ...rest]) => {
    if (effect !== 'returned' || !value?.code) return [effect, value, ...rest];
    const { message: _message, ...coded } = value;
    return [effect, coded, ...rest];
  });
