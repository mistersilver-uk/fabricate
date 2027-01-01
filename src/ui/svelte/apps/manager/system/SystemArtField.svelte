<!-- Svelte 5 runes mode -->
<!--
  The system's picture in the identity card: an `ArtPicker` over Foundry's file picker, with a
  Clear button under filled art that returns the system to its glyph. It holds no draft: the
  caller binds `img`, so the settings form's dirty, save and discard behaviour covers it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `img` | bindable string | `''` | The picked path; `''` is no picture. |
  | `onPickImagePath` | async function or `null` | `null` | Opens the file picker at a path; the picker is disabled without it. |
-->
<script>
  import ArtPicker from '../../../components/ArtPicker.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { img = $bindable(''), onPickImagePath = null } = $props();

  const DEFAULT_IMAGE_DIR = 'icons/';

  async function choose() {
    if (typeof onPickImagePath !== 'function') return;
    const value = await onPickImagePath(img || DEFAULT_IMAGE_DIR);
    if (value) img = value;
  }
</script>

<ArtPicker
  class="manager-system-art-field"
  data-system-art
  art={img}
  ariaLabel={localizeOr('FABRICATE.Admin.Manager.SystemEdit.ChooseImage', 'Choose system image')}
  onPick={choose}
  disabled={typeof onPickImagePath !== 'function'}
  onClear={() => {
    img = '';
  }}
  clearLabel={localizeOr('FABRICATE.Admin.Manager.SystemEdit.ClearImage', 'Clear image')}
  pickProps={{ 'data-system-field': 'img' }}
  clearProps={{ 'data-system-field': 'img-clear' }}
/>
