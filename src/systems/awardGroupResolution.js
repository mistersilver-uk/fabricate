/** The result groups an award creates: the resolution service's routing, else the step's own groups. */
export function resolveAwardGroups(resolutionService, { step, ...request }) {
  const resolved = resolutionService
    ? resolutionService.resolveResultGroups({ ...request, step })
    : { groups: step?.resultGroups, meta: {} };
  return { ...resolved, groups: Array.isArray(resolved?.groups) ? resolved.groups : [] };
}
