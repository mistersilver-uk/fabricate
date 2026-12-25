/**
 * The published component seam's Svelte runtime: Fabricate's own `mount`, `unmount`,
 * boundary host, the `flush` a value key's resync runs and the empty component an
 * overlay container mounts, with each eager manifest `path` bound to its component
 * and each lazy one to a loader that imports its chunk, the reporter a failed chunk
 * load is handed to, and the tooltip facade each tree it mounts takes. `main.js`
 * imports it for the registration side effect, so the plain seam never imports Svelte.
 */
import { flushSync, mount, unmount, untrack } from 'svelte';

import { reportPublishedLoadFailure } from './deferredChunkFailureReport.js';
import { publishedComponentSeam } from './publishedComponentSeam.js';
import ActionMenu from './svelte/components/ActionMenu.svelte';
import ArmedDangerButton from './svelte/components/ArmedDangerButton.svelte';
import Avatar from './svelte/components/Avatar.svelte';
import BandedBar from './svelte/components/BandedBar.svelte';
import Button from './svelte/components/Button.svelte';
import Callout from './svelte/components/Callout.svelte';
import Caption from './svelte/components/Caption.svelte';
import Chip from './svelte/components/Chip.svelte';
import ChoiceGroup from './svelte/components/ChoiceGroup.svelte';
import DataTable from './svelte/components/DataTable.svelte';
import Disclosure from './svelte/components/Disclosure.svelte';
import DurationField from './svelte/components/DurationField.svelte';
import EditorTabs from './svelte/components/EditorTabs.svelte';
import EditorValidationSurface from './svelte/components/EditorValidationSurface.svelte';
import EmptyState from './svelte/components/EmptyState.svelte';
import Field from './svelte/components/Field.svelte';
import FillBar from './svelte/components/FillBar.svelte';
import FilterBar from './svelte/components/FilterBar.svelte';
import IconButton from './svelte/components/IconButton.svelte';
import IconPicker from './svelte/components/IconPicker.svelte';
import InfoStrip from './svelte/components/InfoStrip.svelte';
import InspectorCard from './svelte/components/InspectorCard.svelte';
import ItemDropZone from './svelte/components/ItemDropZone.svelte';
import Kicker from './svelte/components/Kicker.svelte';
import KickerHeading from './svelte/components/KickerHeading.svelte';
import KindAdder from './svelte/components/KindAdder.svelte';
import ListRow from './svelte/components/ListRow.svelte';
import ListState from './svelte/components/ListState.svelte';
import LogList from './svelte/components/LogList.svelte';
import Medallion from './svelte/components/Medallion.svelte';
import Meter from './svelte/components/Meter.svelte';
import Modal from './svelte/components/Modal.svelte';
import Notice from './svelte/components/Notice.svelte';
import PageHeader from './svelte/components/PageHeader.svelte';
import Pagination from './svelte/components/Pagination.svelte';
import PickerRow from './svelte/components/PickerRow.svelte';
import Popover from './svelte/components/Popover.svelte';
import RadioCardGroup from './svelte/components/RadioCardGroup.svelte';
import RollDataExpressionInput from './svelte/components/RollDataExpressionInput.svelte';
import SearchField from './svelte/components/SearchField.svelte';
import SegmentedControl from './svelte/components/SegmentedControl.svelte';
import Select from './svelte/components/Select.svelte';
import SelectionCheckbox from './svelte/components/SelectionCheckbox.svelte';
import SetPicker from './svelte/components/SetPicker.svelte';
import SortableList from './svelte/components/SortableList.svelte';
import StageBars from './svelte/components/StageBars.svelte';
import StatBox from './svelte/components/StatBox.svelte';
import StatusToggle from './svelte/components/StatusToggle.svelte';
import Stepper from './svelte/components/Stepper.svelte';
import TierTrack from './svelte/components/TierTrack.svelte';
import TintSwatches from './svelte/components/TintSwatches.svelte';
import ToggleCard from './svelte/components/ToggleCard.svelte';
import TreeTable from './svelte/components/TreeTable.svelte';
import Typeahead from './svelte/components/Typeahead.svelte';
import Well from './svelte/components/Well.svelte';
import WorldClockChip from './svelte/components/WorldClockChip.svelte';
import PublishedComponentHost from './svelte/published/PublishedComponentHost.svelte';
import { APP_TOOLTIPS, PUBLISHED_TREE } from './svelte/util/appLocalizer.js';
import { foundryTooltips } from './svelte/util/foundryTooltip.js';

// Keyed by eager manifest `path`; `published-components-mounted.test.js` holds the two equal.
export const COMPONENTS = Object.freeze({
  'src/ui/svelte/components/TierTrack.svelte': TierTrack,
  'src/ui/svelte/components/Avatar.svelte': Avatar,
  'src/ui/svelte/components/Medallion.svelte': Medallion,
  'src/ui/svelte/components/FillBar.svelte': FillBar,
  'src/ui/svelte/components/Meter.svelte': Meter,
  'src/ui/svelte/components/BandedBar.svelte': BandedBar,
  'src/ui/svelte/components/StatBox.svelte': StatBox,
  'src/ui/svelte/components/InfoStrip.svelte': InfoStrip,
  'src/ui/svelte/components/Kicker.svelte': Kicker,
  'src/ui/svelte/components/Chip.svelte': Chip,
  'src/ui/svelte/components/InspectorCard.svelte': InspectorCard,
  'src/ui/svelte/components/EmptyState.svelte': EmptyState,
  'src/ui/svelte/components/Notice.svelte': Notice,
  'src/ui/svelte/components/Button.svelte': Button,
  'src/ui/svelte/components/StatusToggle.svelte': StatusToggle,
  'src/ui/svelte/components/Stepper.svelte': Stepper,
  'src/ui/svelte/components/SearchField.svelte': SearchField,
  'src/ui/svelte/components/Select.svelte': Select,
  'src/ui/svelte/components/StageBars.svelte': StageBars,
  'src/ui/svelte/components/Field.svelte': Field,
  'src/ui/svelte/components/Well.svelte': Well,
  'src/ui/svelte/components/Callout.svelte': Callout,
  'src/ui/svelte/components/IconButton.svelte': IconButton,
  'src/ui/svelte/components/EditorTabs.svelte': EditorTabs,
  'src/ui/svelte/components/RadioCardGroup.svelte': RadioCardGroup,
  'src/ui/svelte/components/SegmentedControl.svelte': SegmentedControl,
  'src/ui/svelte/components/Pagination.svelte': Pagination,
  'src/ui/svelte/components/IconPicker.svelte': IconPicker,
  'src/ui/svelte/components/ActionMenu.svelte': ActionMenu,
  'src/ui/svelte/components/Modal.svelte': Modal,
  'src/ui/svelte/components/ListRow.svelte': ListRow,
  'src/ui/svelte/components/ToggleCard.svelte': ToggleCard,
  'src/ui/svelte/components/SelectionCheckbox.svelte': SelectionCheckbox,
  'src/ui/svelte/components/Disclosure.svelte': Disclosure,
  'src/ui/svelte/components/Typeahead.svelte': Typeahead,
  'src/ui/svelte/components/Popover.svelte': Popover,
  'src/ui/svelte/components/TintSwatches.svelte': TintSwatches,
  'src/ui/svelte/components/PickerRow.svelte': PickerRow,
  'src/ui/svelte/components/KindAdder.svelte': KindAdder,
  'src/ui/svelte/components/RollDataExpressionInput.svelte': RollDataExpressionInput,
  'src/ui/svelte/components/ChoiceGroup.svelte': ChoiceGroup,
  'src/ui/svelte/components/DurationField.svelte': DurationField,
  'src/ui/svelte/components/EditorValidationSurface.svelte': EditorValidationSurface,
  'src/ui/svelte/components/DataTable.svelte': DataTable,
  'src/ui/svelte/components/SetPicker.svelte': SetPicker,
  'src/ui/svelte/components/ArmedDangerButton.svelte': ArmedDangerButton,
  'src/ui/svelte/components/LogList.svelte': LogList,
  'src/ui/svelte/components/WorldClockChip.svelte': WorldClockChip,
  'src/ui/svelte/components/FilterBar.svelte': FilterBar,
  'src/ui/svelte/components/ListState.svelte': ListState,
  'src/ui/svelte/components/Caption.svelte': Caption,
  'src/ui/svelte/components/SortableList.svelte': SortableList,
  'src/ui/svelte/components/ItemDropZone.svelte': ItemDropZone,
  'src/ui/svelte/components/TreeTable.svelte': TreeTable,
  'src/ui/svelte/components/PageHeader.svelte': PageHeader,
  'src/ui/svelte/components/KickerHeading.svelte': KickerHeading,
});

// Keyed by lazy manifest `path`, each resolving its component; only `import()` reaches its module.
export const LOADERS = Object.freeze({
  'src/ui/svelte/components/Rail.svelte': () =>
    import('./svelte/components/Rail.svelte').then((module) => module.default),
});

// A Svelte 5 component is a function, and this one draws nothing: an overlay container is mounted
// with it only so Svelte's delegated listeners sit on the container, in whatever document it is.
const EmptyOverlay = () => {};

export const publishedComponentRuntime = Object.freeze({
  host: PublishedComponentHost,
  overlay: EmptyOverlay,
  // Each tree takes the tooltip facade, so a published `IconButton` opens its tooltip on focus,
  // and the published mark, so a primitive draws its published defaults.
  mount: (host, options) =>
    untrack(() =>
      mount(host, {
        ...options,
        context: new Map([
          ...(options?.context ?? []),
          [APP_TOOLTIPS, foundryTooltips],
          [PUBLISHED_TREE, true],
        ]),
      })
    ),
  // Svelte's own Promise, never an `async` wrapper or `{ outro: true }`: the seam reports its
  // rejection, and either would move that report after `onFault` or let the throw escape.
  unmount: (instance) => unmount(instance),
  flush: () => flushSync(),
});

// What the adapter registers; `published-components-mounted.test.js` pins its bindings.
export const REGISTRATION = Object.freeze({
  ...publishedComponentRuntime,
  components: COMPONENTS,
  loaders: LOADERS,
  reportLoadFailure: reportPublishedLoadFailure,
});

// ratchet-exempt(lint): main.js imports this module for its registration, as appFactory's apps do.
publishedComponentSeam.register(REGISTRATION);
