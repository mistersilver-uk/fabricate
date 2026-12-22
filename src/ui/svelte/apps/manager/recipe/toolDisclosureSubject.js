/** The subject a Tool row names for the "What players see" controls. */
import { plainTextDescription } from '../../../../../utils/plainTextDescription.js';
import { toValue } from '../../../components/pickerRowKinds.js';

import { textOf } from './disclosureRows.js';

/**
 * The Tool a row names as a subject, or `null`. A Tool reads its component's description, else its
 * own, and opens its own Item, else its component's; `labelOf(tool)` is the section's display name.
 */
export function toolSubject(entry, tools, components, labelOf) {
  const { kind, id } = toValue(entry);
  if (kind !== 'tool' || !id) return null;
  const tool = (tools ?? []).find((option) => option.id === id);
  const component = (components ?? []).find((option) => option.id === tool?.componentId);
  return {
    kind: 'tool',
    id,
    name: tool ? labelOf(tool) : '',
    sourceText: textOf(component?.description) || plainTextDescription(tool?.description),
    sheetUuid:
      tool?.registeredItemUuid ||
      tool?.originItemUuid ||
      component?.registeredItemUuid ||
      component?.originItemUuid ||
      '',
  };
}
