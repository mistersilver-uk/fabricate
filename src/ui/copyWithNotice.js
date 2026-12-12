/**
 * Copy `text` and say so: Copied once `copy` settles, CopyFailed only when it throws. The Copied
 * notice is best-effort, because Foundry's clipboard helper never rejects.
 */
export async function copyWithNotice(text, { copy, notify, localize }) {
  try {
    await copy(text);
    notify.info(localize('FABRICATE.Admin.Manager.Reference.Copied'));
  } catch (error) {
    console.error('Fabricate | A reference could not be copied', error);
    notify.error(localize('FABRICATE.Admin.Manager.Reference.CopyFailed'));
  }
}
