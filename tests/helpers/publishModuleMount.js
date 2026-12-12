/** Event and timing helpers the Publish modal's mounted suites share. */

/** Lets the modal's zero-delay plans and their renders settle. */
export async function settle() {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((done) => setTimeout(done, 5));
  }
}

export function type(input, value) {
  input.value = value;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
}

/** Type `value` and commit it, as a blur or Enter does. */
export function commit(input, value) {
  type(input, value);
  input.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
}

/** A promise with its settle functions, so a suite orders when a plan or publish answers. */
export function deferred() {
  let resolveIt;
  let rejectIt;
  const promise = new Promise((resolve, reject) => {
    resolveIt = resolve;
    rejectIt = reject;
  });
  return { promise, resolve: resolveIt, reject: rejectIt };
}
