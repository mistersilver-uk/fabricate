# UI Extension Points

## Purpose

Define the UI extension points in both directions, and the GM Manager's one Core-owned Premium advert outside the Downtime route.
Inward, a companion contributes navigation and content into Fabricate's windows: the GM Manager's downtime preview and premium extension, and the player window's navigation extension.
Outward, a companion renders Fabricate's published UI components into an element it owns (§Published UI Components).
Sibling UI surfaces and the cross-cutting UI rules are indexed by the Surface Map in `ui-integration/spec.md`.

## Downtime Preview and Premium Extension

This section is GM Manager scope throughout.
Every premium signal it requires — the title-bar badge, the rail chip, the padlocks and the Premium call to action — belongs to the Manager window and to no other; §Player Navigation Extension forbids all of them in the player window.

- The GM Manager's permanent World navigation contains `Parties`, `Currency` and `Downtime` always.
- `Parties` retains its identifiers, count, availability, route-exit behavior, CRUD, membership, travel-actor validation, realm resolution, `GatheringParty` aggregate, and `fabricate.gatheringParties` persistence unchanged, and is not gated in any way.
- Core's Downtime fallback is a read-only five-tab preview whose ids are `tracking`, `activities`, `boards`, `factions`, and `settings`, in that order.
That list is Core's own preview CONTENT, not part of the extension contract, and no part of the registry reads it.
- Core's preview and extension registry create, read, and write no downtime record, setting, flag, actor data, reward, world-time state, party role, assignment, mirror, or reference.
- Fabricate publishes **two** page-session API-v1 provider registries, each surviving the `init` and `ready` API rebinding: `game.fabricate.api.managerExtensions.registerWorldNavProvider(provider)` for GM Manager surfaces, and `game.fabricate.api.playerExtensions.registerPlayerNavProvider(provider)` for player-window surfaces (see §Player Navigation Extension).
- The two registries hold separate surface-id namespaces, so one companion may claim the same surface id in both windows.
- **The Manager registry** holds at most one provider **per surface id** and rejects only a second provider for the same surface.
It validates that `id` is a non-empty string and never enumerates the ids it accepts, so a companion may claim a Manager surface Core does not itself render.
Core's Downtime route reads the surface id `downtime`.
- A provider is `{ apiVersion: 1, id, tabs, actions?, mount }`.
The provider declares its own tabs: any ids, at least one of them, rendered in array order.
Core validates tab SHAPE — a non-empty id, unique within the set, plus a localized label, accessible name, keyboard-visible tooltip, and Font Awesome icon — and never tab membership, count, or order.
A tab may also carry an optional `badge`.
The tab contract is a **closed key set**: Core refuses a key it does not name, with a deterministic message, exactly as a runtime chrome update does.
- A tab may carry its own **registered** route chrome: `title`, `subtitle`, `breadcrumb`, and `actionsLabel`, each an optional non-empty localized string.
Core renders the active tab's chrome as the page title, page subtitle, **tab** breadcrumb crumb, and header-action group name, and falls back to its own string for any field the tab omits.
- A tab may carry `actions`, falling back to the provider's own `actions`; each action is `{ id, label, icon?, tooltip?, tone?, primary?, disabled? }` plus exactly one of an `onSelect` function or an absolute `http(s)` `href`.
Core renders an `href` action as an external anchor with `target="_blank"` and `rel="noopener noreferrer"`, invokes `onSelect` with the mount context plus `actionId`, and contains a throwing handler.
- **`tone` selects one of Core's own Manager header button treatments** — `primary`, `ghost`, `danger`, or `neutral` — so a companion's Back, Delete and Save render through the same classes as the recipe editor's rather than as a companion-only lookalike.
`primary: true` is the shipped spelling of `tone: 'primary'` and keeps working; a descriptor declaring both is refused rather than silently resolved.
`primary` and `disabled` are validated as booleans, so no provider field on this seam reaches the renderer unvalidated.
Every header action carries `fabricate-button is-size-38`.
- Core's own `Explore Premium` header action belongs to Core's preview and is never rendered over a registered provider's screens.
- A conflicting provider on the same surface, an unsupported version, an empty or duplicated tab set, malformed chrome or action, or an asynchronous mount fails with a deterministic error.
- `mount({ target, tabId, context })` is synchronous and returns a cleanup function or nothing.
`tabId` is always one of the provider's own tab ids.
- `context` is frozen and carries `{ schemaVersion, surface, surfaceId, route, tabId, craftingSystemId, isGM, revision, requestRemount, setRouteChrome, onRouteReselect, onBeforeNavigate, navigateToTab }` and no Core store, document, or component.
`craftingSystemId` is `null` when no crafting system is selected, and the route stays reachable in that state.
`requestRemount()` asks Core to run the current cleanup, clear the target, and call `mount` again with a fresh context whose `revision` has advanced.
**The four runtime channels below are functions on that frozen context and never mutable fields**, because the context's identity is what a remount is keyed on: a chrome update must move the header without moving the context.
- **A companion drives Core's own route chrome at runtime, so a drill-down does not render its identity inside the panel.**
Re-registering per drill-down would flash Core's preview and remount the companion, so the seam restates chrome on the live mount instead, and a companion that opens an editor does not render a back/delete/save header of its own inside the panel — a visible departure from every other Manager screen — and Core's header is what changes.
- **`setRouteChrome(chrome)` restates the live mount's chrome and never remounts it.**
`chrome` accepts every field a tab may register — `title`, `subtitle`, `breadcrumb`, `actionsLabel`, `actions` — plus `icon` or `image` for header artwork, `status` or `statuses` for state indicators and `breadcrumbs` for a trail, so a companion learns one chrome vocabulary rather than two.
Every field is optional.
- **A chrome update REPLACES, never merges.**
Each call states the whole runtime chrome, a field is unset by omitting it, and the whole runtime layer is unset with `null` or `{}`, which mean the same thing.
- **Unsetting falls back rather than clearing.**
Core resolves each field through the live mount's runtime chrome, then the active tab's registered chrome, then Core's own string, so a companion that never calls `setRouteChrome` renders exactly as it did before the channel existed and one that unsets lands back on its registered chrome.
- **`breadcrumb` is the one field where the runtime layer EXTENDS the registered layer rather than shadowing it**, and Core SHALL render both as two crumbs.
A trail is a PATH, so a drill-down belongs BELOW the tab it was reached through rather than in place of it: resolving this field runtime-first left a GM inside a companion's detail reading `World > Downtime > <detail>`, with the tab absent from its own trail and nothing between the route and the leaf.
The runtime crumb SHALL be suppressed when it equals the tab crumb, so a screen that restates its registered chrome draws one crumb rather than the same word twice.
Every other field shadows as stated above, and `title` and `subtitle` deliberately so — a detail screen owns what the header calls it.
- **`breadcrumbs` states the whole trail below the Downtime crumb, in place of the tab crumb and its leaf**, because a drill-down reached through other screens has a path the tab crumb cannot name.
It is runtime-only, an array of one to five crumbs `{ label, onSelect? }`, copied and frozen, and Core SHALL draw each through the Manager's own breadcrumb as every other crumb is drawn: one with `onSelect` as a control, one without as text.
The last crumb names the screen on show and SHALL refuse an `onSelect`.
`breadcrumb` and `breadcrumbs` are exclusive, and an update declaring both SHALL be refused, as `icon` and `image` are.
Core SHALL run a crumb's `onSelect` only after the live mount's `onBeforeNavigate` guard allows reason `'crumb'`, only while that mount is live and the crumb is in its chrome, and contained when it throws.
A `navigateToTab` the action makes before it returns is part of the same press and SHALL NOT ask the guard again, and every other navigation the action causes SHALL ask it as usual.
A press made while the guard is still answering an earlier press SHALL join that press, so one action runs once, and the crumb SHALL still be in the live chrome when the answer arrives.
When the press removes the focused crumb and leaves focus on the document body, Core SHALL move focus to the Downtime panel, and SHALL leave it where the companion put it otherwise.
A squeezed trail SHALL shorten its long crumbs before its short ones, and a trail that fits SHALL draw every crumb at its own width.
- **The tab crumb SHALL return the GM to that tab's own root**, through the same re-activation the rail offers for a click on the sub-item of the tab already on screen, and for the same reason: Core neither knows the level nor could restore it, because the drill-down is inside the companion's own target.
Core SHALL render that crumb as inert rather than as a control that does nothing when the live mount registered no re-activation handler, or when there is no runtime crumb beneath it — in the second case the tab crumb names the screen the GM is already on.
An **empty** `actions` array is a statement that this screen has no actions and does not fall back.
- **Runtime chrome is scoped to one mount and never survives it.**
A tab **badge** is deliberately the exception on this seam: it is scoped to the REGISTRATION, not to a mount, because its job is to be true while the companion is not mounted.
It is cleared when the mount ends on every path — a tab change, a route exit, a provider change, a contained fault, or window teardown — so a screen never inherits the chrome describing state a remount has already discarded, and Core's own preview never wears companion copy.
A call from a context whose mount has ended is refused and changes nothing.
- **A malformed chrome update is refused with a deterministic message and changes nothing**, exactly as a malformed provider is at registration.
Validation precedes any state change, so no update is half-applied, and the refusal does not fault the surface or take the Manager down.
Both a provider tab and a chrome update **refuse a key they do not name** rather than ignoring it, so a mistyped field fails at the call site rather than leaving the previous value on screen with nothing to explain it.
- **Core renders runtime chrome through its own primitives, not a second set.**
`status` renders as the Manager's one `Chip` in the same tone Core's own editors use for staged changes, defaulting to the warning tone so a one-field `{ label }` reproduces the "Unsaved" chip exactly.
  `statuses` is a list of the same `{ label, tone?, tooltip? }` entries, each drawn as one such chip, in order, after `status` when both are given.
  A `statuses` that is not an array, or holds an entry that is malformed, is refused like a malformed `status`, citing the entry, and an empty list draws no chip and is the same as stating none.
  Beside more than one chip the action cluster stops at 60% of the header width, so a long list truncates its chips and wraps the buttons rather than pushing the title out.
`icon` or `image` — mutually exclusive — renders the same medallion identity block the recipe and component editors render, at the same size and through the same classes.
Header artwork is runtime-only and off by default, which preserves this route's plain header while letting a drill-down look like one.
Localization stays the companion's: Core renders the strings it is given, as it already does for `title` and `subtitle`.
- **Activating the rail sub-item of the tab already on screen is a re-activation, not a navigation, and it reaches the companion.**
Core has nothing to navigate to and cannot act on it — the drill-down lives inside the companion's target and Core knows neither the level nor how to restore it — so it invokes the handler the live mount registered through `onRouteReselect(handler)`, which returns an idempotent unsubscribe and dies with its mount.
It is distinguishable from a first mount because it is a different callback and no mount occurs, which is what lets a companion pop one level rather than re-initialise.
Core's behaviour is unchanged when no handler is registered, a throwing handler is contained, and the click is deliberately not routed through the unsaved-draft route-exit confirmation, because no route is being exited and any prompt about the companion's own unsaved work belongs inside its handler.
- **A mounted companion may refuse the navigations that would end its mount, through `onBeforeNavigate(handler)`.**
Core consults the live mount's registered handler before moving to another of that provider's tabs, before leaving the Downtime route, before closing the Manager window, and before running one of the mount's own `breadcrumbs`, and proceeds only when the handler does not refuse.
The handler may be synchronous or asynchronous, and Core awaits a returned promise, because the answer is expected to come from a dialog.
Only an explicit `false`, or a promise resolving to `false`, vetoes: any other return, including none at all, allows, so a handler written to OBSERVE a navigation cannot trap the GM by omitting a return.
`onBeforeNavigate` returns an idempotent unsubscribe, Core drops the handler when the mount ends, and a call from a context whose mount has ended registers nothing — the same lifecycle `onRouteReselect` already has.
- **Core tells the guard why, and nothing else.**
The handler receives a frozen event whose `reason` is `'tab'`, `'route'`, `'close'`, or `'crumb'`.
The destination is deliberately withheld: Core normalizes a route after the guard has answered, so a companion deciding from a destination would be deciding from a value Core may still change, and its own tab id is already on the context it closed over.
`reason` is the one thing it cannot derive, and the distinction is real — a draft kept for the session survives a tab or route change and does not survive the window closing.
- **The companion is asked before Core's own route-exit and window-close guards.**
Every Core guard is scoped to its own route, so on the Downtime route the Core cascade already answers affirmatively without prompting and the order changes nothing there.
On the window close it decides an outcome: Core's environment and tool guards can PERSIST world data, and a companion veto must not leave a save landed for a window that then stayed open.
- **A companion that registers no guard behaves exactly as it did before this channel existed.**
No prompt is raised, no asynchrony is introduced on a path that was synchronous, and the route-exit result Core already returns keeps its identity rather than being wrapped — which is what keeps every existing discard path one microtask earlier than a wrapped one would be.
- **A guard that throws, or whose promise rejects, is reported and ALLOWS the navigation.**
This is the one containment ruling that cannot go the other way: a companion defect read as a veto would leave the GM on a route they cannot leave, in a window they cannot close, recoverable only by reloading Foundry, and it would do so for the module least likely to be watching its own console.
Allowing degrades to the behaviour that shipped before this channel existed, in which a screen exit neither wrote nor discarded a companion's own draft.
- **A second navigation arriving while an answer is pending shares that answer rather than asking again.**
Re-asking would stack a second dialog on the first, and refusing the second navigation outright would hand the GM a click with nothing to explain it; instead the GM's one decision resolves both navigations and each caller then runs its own continuation.
This is the de-duplication Core already applies to its own concurrent discard prompt.
- **A forced window close never consults the guard**, exactly as it already skips Core's own dirty-draft guards.
Foundry's lifecycle teardown and this repository's smoke harness both close with `force`, in contexts where no confirmation dialog can be serviced, and a guard that ran there would hang the window on a question nothing can answer.
- **What the guard does not cover is stated rather than implied.**
It does not reach a browser reload, a Foundry logout, or any teardown outside the Manager's own close path.
It is not consulted on a REMOUNT, whether the companion asked for one through `requestRemount()` or a context value such as the selected crafting system changed, because a remount is not the GM leaving the companion's screen and the companion either asked for it or observes it as a fresh `mount`.
It is not consulted on re-entering the route or the tab already on screen, which navigate nowhere — re-activating the tab on screen remains `onRouteReselect`'s, and any prompt about the companion's own unsaved work belongs inside that handler.
For everything this channel does not govern, a companion's own session-scoped handling of its unsaved work remains the only thing standing, unchanged.
- **A mounted companion may take the GM to another of ITS OWN tabs, through `navigateToTab(tabId)`.**
A companion could already draw a control naming another of its screens and had no way to reach it, so the control was either absent or dead.
Core performs exactly the navigation the rail sub-item's own click performs, rather than a second one: asking for the tab already on screen re-activates it through `onRouteReselect` instead of remounting, any other tab is offered to that mount's own `onBeforeNavigate` guard with reason `'tab'` and may still be vetoed, and an allowed move expands the rail group and activates the view.
It answers `true` when the request was honoured, which includes the re-activation, `false` when it was refused, and a promise of either whenever the guard answers asynchronously.
- **It reaches this provider's own registered tabs and nothing else.**
Another provider's surface, a Core route, and an id this provider never declared are all refused, which is the mirror of the rule that the destination is Core's business: a companion may ask for the screens it owns, and Core's routing is not a public control surface.
Membership is resolved from the REGISTERED provider rather than from whatever Core is currently rendering, so the answer never depends on render state and Core's own fallback tab ids are unreachable through it.
A call from a context whose mount has ended returns `false` and moves nobody, the same lifecycle rule `setRouteChrome` already has, and for a stronger reason: repainting a header the GM has left is cosmetic, and dragging them off the screen they chose is not.
- **A navigation asked for while the companion's own guard answer is outstanding is refused.**
`navigateToTab` called from inside an `onBeforeNavigate` handler's own body, or while a promise that handler returned is still pending, answers `false` and moves nobody.
It is deliberately NOT folded into the pending-answer sharing above: that rule de-duplicates two navigations CORE raised concurrently, where one GM decision answers both, and here the companion is both the party being asked and the party asking, about a different destination.
Nesting the inner navigation would re-enter the same guard without bound when a companion always redirects, and would commit the inner route ahead of a veto that is still pending when it redirects conditionally.
A companion that wants to redirect asks after it has answered, because a redirect is a consequence of the decision rather than part of making it.
- **A well-formed tab id this provider does not declare answers `false` rather than throwing, and malformed input throws.**
Membership is a runtime fact that moves under a companion — a provider may re-register with a different tab set, and a conditional tab may not exist yet — so an unknown id is a question a companion may legitimately ask rather than a coding error, and throwing would make Core's own re-registration raise from a companion's correct code.
A non-string or empty id can never be a runtime question, so it is refused with a deterministic `TypeError` and changes nothing, exactly as a malformed chrome update is.
- Core calls cleanup exactly once while the target is connected and before a tab, provider, route, or window removes it.
- Mount and cleanup faults are reported and contained; partial content is cleared, the Core preview becomes the fallback for the whole surface including its rail entries, and a later registration may mount without navigating away.
- When a provider registers, unregisters, or re-registers with a different tab set, an active tab id the new set no longer declares falls back to that set's first tab rather than leaving an empty panel.
- The Manager rail's Downtime children render the active tab set — the provider's tabs, or Core's fallback tabs when no provider holds the surface — from one list.
**Core draws no panel tab strip in either mode**, so a tab set is rendered exactly once, as rail sub-items.
Core's premium padlocks and rail note advertise Core's preview and are not rendered when a provider holds the surface.
- The Manager title bar carries a gold `PREMIUM` badge when, and only when, at least one provider is registered on any surface id, **in either registry**.
- The signal is a claim about the companion module rather than about Core's Downtime route, so a provider claiming a surface Core does not render lights it too, and **a companion that registers only a player-window surface lights it as well**.
The free module renders nothing in that slot, and the badge names no crafting system: the rail's crafting-system selector already does.
- The rail's Downtime `PREMIUM` chip is prominent while Core's preview holds the surface and MUTED, not removed, while a provider holds it — except while a nonzero Downtime rollup shows, which takes the parent row's single trailing track for as long as it shows — so the loud signal is stated once and the rail still names the premium route.
The exception is bounded to that one row and that one state, and it costs the GM no information: a rollup requires a provider registered on a Manager surface, and the title bar's badge above is rendered whenever at least one provider is registered in either registry, so the installed fact is stated in the window throughout.
The Downtime rail entry's tooltip states the installed condition rather than an unlock offer whenever a provider holds the surface.
- Fabricate publishes observational hooks — `fabricate.manager.navProviderRegistered`, `fabricate.manager.navProviderUnregistered`, `fabricate.manager.surfaceMounted`, `fabricate.manager.surfaceUnmounted`, and `fabricate.manager.surfaceTabChanged` — exposed on `game.fabricate.api.HOOKS.manager`.
A listener's return value is ignored and nothing a listener does changes what the Manager renders.
- Core owns the Manager shell, GM gate, World rail/route/focus state, target, and teardown.
- The companion owns its content, localization, authorization, domain data, persistence, and created resources, and mounts only into the supplied target.
- A companion does not patch Manager DOM or use Foundry render hooks.
- **Core's preview panels are named regions in core-fallback mode**: each carries a stable panel id and takes the visible `label` of its rail sub-item as its name, as the provider-mode region does.
- **The rail's Downtime children are not a tablist in either mode.**
They stay native `button` elements carrying `aria-current`, and they do not take `role="tab"`, `aria-selected` or `aria-controls`: the group stays rendered after the GM navigates away, so those attributes would dangle and would announce a route-changing control as an unselected tab.
Activation routes through the unsaved-draft route-exit confirmation whenever it navigates — re-activating the tab already on screen exits no route and is covered by the re-activation requirement above — which an automatic-activation tablist would fire on every arrow keypress.
A horizontal strip's key model cannot be preserved on a vertical rail in any case.
And Downtime's children are visually and structurally identical to those of the other rail groups, which are plain buttons.
- **In provider mode the companion panel is a `region`**, and carries `tabindex="-1"` rather than `tabindex="0"`: the focus stop existed to scroll the panel, and a companion that owns its layout owns that scrolling, so what remains is programmatic focusability.
**The region takes the active tab's visible `label` as its name**, by pointing `aria-labelledby` at the label element inside the rail sub-item rather than at the sub-item itself, because a landmark inherits the whole accessible name of what it points at and the sub-item's name is an action rather than a screen.
That label element exists only while the Downtime rail group is expanded, so the panel's accessible name depends on the rail lock below staying in force; removing the lock without also repointing this labelling breaks the region's name, not merely its keyboard reach.
- **A provider's `label`, `accessibleName` and `tooltip` all land on the rail sub-item**, which in provider mode is the only control naming the active screen: `label` is its visible text, `accessibleName` is its `aria-label` and therefore replaces that text as its accessible name, and `tooltip` is its native tooltip, pointer-visible rather than keyboard-visible.
A badge's `accessibleName` follows the same rule as `label`: it is final display text, rendered verbatim, and is never treated as a lang key.
This is newly stated for the Manager registry, which has not previously carried the verbatim rule in canonical text for any field.
`accessibleName` and `tooltip` remain required.
- **A provider tab may declare a badge**, `{ count, accessibleName }`, where `count` is a non-negative safe integer and `accessibleName` is a non-empty localized string.
Both are required when a badge is present, and no other key is accepted.
- **Core renders a badge on the Manager rail sub-item through its own record-count marker**, a bare mono numeral in the row's trailing track, in provider mode only.
`count: 0` renders `0`: a stated zero is a positive statement about a tab, distinguishable from a tab that stated no count at all.
- **A badge is announced as a DESCRIPTION, never as a name.**
The badge element carries `role="img"` and the badge's `accessibleName`, and the sub-item points `aria-describedby` at it; the sub-item's own accessible name remains the tab's `accessibleName`.
No `aria-describedby` is present when no badge is rendered, and the badge element is never a descendant of the element that names the companion's panel region.
- **`game.fabricate.api.managerExtensions.setWorldNavTabBadge(surfaceId, tabId, badge)` changes a badge at runtime, with no mount and no remount.**
It returns `true` when the surface is held by a provider that declares that tab and `false` otherwise, storing nothing.
A malformed badge throws a `TypeError` and changes nothing, and validation precedes the liveness check, so the refusal is identical whoever sent it.
- **A badge resolves through three layers, in one order**: the runtime badge, then the tab's registered badge, then none.
`null` clears the runtime layer and restores the registered badge; an explicit `{ count: 0, accessibleName }` is a positive zero and does not fall back.
- **A runtime badge is scoped to the registration and dropped with it.**
It survives mount, unmount, tab change, route change and window state, and it does not survive its provider leaving the registry, so a re-registered provider starts from its own registered badges.
- **The Downtime rail parent carries a rollup while its children are hidden.**
Core sums the **resolved** badge count once per tab the rail renders — never the registered and runtime layers added together — suppresses the mark entirely at zero, and renders it as the rail's issue-summary pill with `role="img"` and a Core-owned name that states the total generically, because Core cannot compose a companion's localized noun across tabs.
It renders in provider mode only, and only while the group is collapsed **or** the rail is collapsed; the collapsed rail is the state in which it is the group's only remaining signal, so neither condition alone is sufficient.
While it shows it takes the parent's single trailing track, and the rail's muted `PREMIUM` chip is not rendered — the carve-out recorded against the chip rule above.
- **The parent row is named by reference, not by an `aria-label`.**
Its `aria-labelledby` points at the row's label and at whichever trailing mark shows — the rollup or the `PREMIUM` chip — so the name is the route name followed by that mark's name, "Downtime 5 updates" or "Downtime PREMIUM", on an expanded and on a collapsed rail alike.
The row's `title` stays a description of the premium state and is never its name.
- **The player navigation seam shares the badge contract and nothing else above.**
A provider tab MAY carry a work-count badge; the player window still carries no premium signal (no padlock, teaser, upgrade offer or subscription call to action).
Its tab contract stays permissive, and §Player Navigation Extension states how its rail draws the badge.
- **Entering the route in provider mode scrolls the active Downtime sub-item into view**, so the route's first visible state shows the current screen's rail item rather than none of the group; it scrolls by the smallest amount that reveals it, and repeats only when the active tab changes.
- **Focus recovery on a provider change is mode-aware.**
When a registration, deregistration or contained fault removes the node that held focus, and focus was inside the route's panel, Core focuses whichever element names the active tab in the mode now live: the panel region, in either mode.
It is not a tab-switch behaviour and does not fire on one.
- **The rail is locked expanded on the Downtime route, in core-fallback and provider mode alike, and the lock is display-only.**
The predicate is the route alone: Core draws no tab strip in either mode.
The lock exists because the 56px rail hides the navigation submenu outright, which with no tab strip leaves zero reachable tab switchers and removes them from the accessibility tree as well as from the pointer.
**It never writes the GM's stored `managerRailCollapsed` client preference**; Core derives the displayed collapse state instead and restores the stored state on leaving the route.
Under the lock both rail-collapse controls render `disabled` and `aria-disabled` with an explanatory title of their own — a sidebar-wide string, not the section-scoped one the rail groups use — and every one of their state attributes reads the displayed value rather than the stored one.
- **The companion panel is a bare box in provider mode**, and this is the Manager counterpart of the player seam's panel contract.
It is full height, with no padding, background, scroller or containment of its own; the companion supplies its own inset, and Core's preview inset is not applied over a provider's screens.
Core states the height at every link between the route's definite-height host and the mount target, so `height: 100%` on a companion's own root resolves against a real height rather than silently becoming content height.
The height is reachable, not forced: a companion that states no height renders at content height with Core's panel scroller behind it.
- Core's panel scroller keeps working for any companion whose content overflows its root **visibly** — including one that takes the full height.
It stops rescuing a companion the moment that companion absorbs its own content: by giving its root a non-`visible` overflow, or by letting a definite-height flex or grid root shrink its children, which squashes them rather than scrolling them.
Height alone does not remove the fallback.
A companion that intends to own its layout should own its scroller explicitly rather than infer one from its height.
- **The panel's block size is definite at every Manager width; its inline size is not guaranteed.**
The World Downtime route is exempt from the shared narrow-width `.manager-body` stack, the content-sized column every other route takes, and that exemption is what keeps the host a definite-height grid rather than a content-sized one at every width, so a later responsive change must preserve it.
Above 680px the rail sits beside the panel; at a Manager 680px wide or narrower the route stacks its rail above the panel too, but as its own bounded grid rather than the shared stack: the rail is a strip of at most 40% of the body's height and at most 320px, scrolling within itself, so the panel takes the Manager's whole width and the larger share of its height while its block size stays definite.
Core enforces no minimum Manager window size and makes no no-horizontal-overflow promise for this panel — explicitly unlike the player seam, whose equivalent guarantee is stated at the player window's enforced 1024x640 floor.
Responsive behaviour inside the target is the companion's, and a companion wanting container queries declares its own container on its own root.
- **The Manager root is a stacking context, and that reaches into the panel.**
A `position: fixed` descendant of the target positions against the viewport, as the root's `container-type: inline-size` does not contain it, and `isolation: isolate` means an element inside the target at the maximum z-index still loses to a `body`-level element above the Manager.
Content that must paint above anything outside the Manager is portalled outside the Manager element.
- **Theme tokens reach the panel by inheritance rather than by a stamped attribute**, because the Manager mounts lazily and carries no theme attribute of its own, so a companion reading the custom properties live re-skins with no remount and one snapshotting them into JavaScript at mount does not; content a companion renders outside the Manager subtree inherits the document's tokens instead.
- **The `--fab-tag-*` tint family is available to a companion, and it is wider than the set Core offers a GM.**
Every theme defines the whole family, so a companion tinting its own content references a token rather than a hex and re-skins with the theme under the inheritance rule above.
Core's colour pickers offer only the keys enumerated in `src/ui/svelte/util/managerColorTokens.js`; the remainder are decorative tints Core uses at fixed sites and never presents as a choice.
Adding a tint to the stylesheet therefore does not add it to any picker, and a token's presence in the family is not a claim that a GM can select it.
- **A theme foundation may be declared for a companion alone, and the dead-token sweep names it rather than pruning it.**
`--fab-on-info` is such a foundation: it is declared in every theme block and re-themed on a swap exactly like any other member of that generation, and no `var()` under this repository's own `styles/` or `src/` reads it.
`tests/components/theme-colour-contract.test.js` holds the companion-read set as a frozen exact-name exemption from its unread-token assertion, and asserts absolutely that every member is declared in every theme block, so a member missing from one is a failure rather than a consistent absence.
That absolute check is what the relative ones cannot do: a token removed from all seven blocks at once leaves every block still agreeing with every other, and the unread-token assertion builds its declared set from `:root` and the reference block alone, so neither reports it.
`--fab-on-info` additionally clears 4.5:1 against its own theme's `--fab-info` in `tests/components/theme-rendered-validation.test.js`, because the ink is derived from that theme's solid-fill ink rather than authored, and a derivation that is not measured is a comment.
The exemption carries no reader-site guard, unlike the `--fab-tag-*` family's, because the readers are in the companion repository that this repository's CI does not check out; the reciprocal assertion, that every companion read resolves against this token surface, is owned by the companion's own gate.
The set widens only by naming a new member here and in the frozen test set together, and a companion MUST NOT assume that a `--fab-*` token this list does not name is contract.
- **Once a companion owns the scrolling, any scroll container it creates is its own keyboard responsibility**, because the panel is no longer the nearest scrollable ancestor and its focus stop no longer scrolls anything.
- Core's Downtime preview button and header link open the published Premium page's Downtime section, `https://mistersilver-uk.github.io/fabricate/premium/#downtime`, with `_blank` and `rel="noopener noreferrer"`.
  They use Font Awesome-only imagery, and remain usable at narrow widths and with the Manager rail collapsed.
- A companion declares Fabricate in `relationships.requires`, which governs dependency availability and activation rather than ordinary-module script priority.
- A companion attempts registration during its own `init`, uses one idempotent `Hooks.once('ready', tryRegister)` fallback only when the API is absent, retains exactly one unregister handle, and treats `tryRegister` as a no-op after success.

### Header action retired token

#### Scenario: A header action carries no retired token

- **WHEN** an extension registers a header action
- **THEN** it carries `fabricate-button is-size-38` and no `fab-manager-button`

## Premium Crafting Icons Advert

- **The GM Manager shows one Premium advert, the crafting-icons advert, in the page header's action group of exactly two screens: the world Component catalogue (`world-components`) and the system Component Rules list (`components`).**
  It is not rendered on the world Component entry, the Component Rules editor, or any other route.
  On Component Rules it leads the group, before `Add from catalogue`; on the world Component catalogue, whose group is otherwise not rendered, it is the group's only content.
- It shows six Premium crafting icons, a `PREMIUM` badge in the Manager title bar badge's gold treatment, one line of copy, an external `See the icons` link and a dismiss control.
  The link opens the Premium page's Relic section, `https://mistersilver-uk.github.io/fabricate/premium/#relic`, with `_blank` and `rel="noopener noreferrer"`.
  Unlike the Downtime links, the advert carries raster imagery, because the icons are the product it advertises.
- It renders only while both hold: no provider is registered in either extension registry, which is the predicate the Manager title bar's `PREMIUM` badge reads, and the world setting `fabricate.premiumIconsAdDismissed` is not `true`.
  A provider registered while the Manager is open hides it at once.
- Dismissing it writes `fabricate.premiumIconsAdDismissed` as `true` for the world, so it is hidden for every GM of that world on both screens; a GM whose Manager is already open stops seeing it the next time that GM opens the Manager.
  It is hidden in the dismissing GM's Manager the moment the GM dismisses it, on both screens, until that Manager closes, whether or not the write succeeds; a refused write is logged and raises nothing, so the advert returns the next time the Manager opens.
  Fabricate offers no control that clears the setting, and the setting silences this advert only.
- It is the first thing in the header to give way: it compacts, then disappears, as the Manager narrows, and never wraps the action group or crowds the page title.
  It is full at a Manager width above 1320px, compact — three icons, no line of copy and the badge under the title — from 961px to 1320px, and not shown at 960px or less, so the page heading keeps at least 320px.
- Its icons are bundled at 68px, about twice the 30px tile they fill, are referenced only by the module stylesheet, and are never offered as Item, component or essence art.
- The advert is GM Manager only: §Player Navigation Extension's "no premium signal in any state" rule is unchanged.

## Player Navigation Extension

- The seam is general and keyed by surface id.
It is not a downtime feature; Downtime is its first consumer.
- One page-session API-v1 registry is published as `game.fabricate.api.playerExtensions.registerPlayerNavProvider(provider)` and survives the `init` and `ready` API rebinding.
- The registry holds at most one provider per surface id, rejects only a second provider for the same surface, and never enumerates the ids it ACCEPTS.
Core renders every registered surface on registration alone, and no id is privileged into being rendered.
- **A surface snapshot is the frozen `{ surfaceId, provider }` set Core derives from the registry**, in the registry's own registration order, re-derived on every registration, unregistration and re-registration.
The snapshot rather than the registry is what the player window renders, and it is the unit the fallback and fault rules below are written against.
- **A player surface id is the registering provider's own `id`.**
The registry keys on it, Core has no player route of its own to name a surface independently, and the two are therefore always equal — including in the hook payloads, which carry both `surfaceId` and `providerId` so the payload shape matches the Manager seam's.
- A provider is `{ apiVersion: 1, id, tabs, mount }`.
It declares its own tabs: any ids, at least one of them, rendered in array order.
- Core validates tab shape only — a non-empty id unique within the set, a `label`, a Font Awesome `icon`, optional non-empty `accessibleName` and `tooltip`, an optional `badge`, and an optional boolean `ownsActorSelection` — and never tab membership, count or order.
- **A provider tab MAY carry a work-count badge, under the Manager badge contract.**
`badge` is `{ count, accessibleName }`, validated as the Manager's is, and `game.fabricate.api.playerExtensions.setPlayerNavTabBadge(surfaceId, tabId, badge)` changes it at runtime with no mount and no remount, answering `true` or `false` and throwing on a malformed badge exactly as `setWorldNavTabBadge` does.
It resolves through the same three layers — runtime, registered, none — and a runtime badge is scoped to the registration and dropped with its provider.
A registered badge is frozen at registration, so a companion changes a count only through `setPlayerNavTabBadge`.
- **The player rail draws a resolved count of 1 or more and suppresses 0**, as the Manager rollup suppresses its zero.
- **A player badge is announced as a DESCRIPTION, never as a name.**
The badge element is the rail's own count pip on the tab's icon well and carries `role="img"` and the badge's `accessibleName`, and the rail button points `aria-describedby` at it beside any tooltip; the button's own accessible name remains the tab's `accessibleName`, or its visible label when it supplies none.
No badge reference is present in `aria-describedby` when no badge is rendered.
- **One character selector per window.**
A tab that sets `ownsActorSelection: true` draws its own character selector, and while that tab is shown Core hides its Actor selection top bar; every other tab keeps the bar.
- **Core addresses a provider tab by a composed route key `ext:<surfaceId>:<tabId>`** rather than by its bare tab id, which is what makes a collision with a Core tab id structurally impossible without Core learning a single provider id.
The route key is what the active-tab state, the rail button's selection attribute and the window's tab query all carry.
The provider id and every tab id match a lowercase alphanumeric-and-hyphen charset bounded in length, because that composed key is rendered into an HTML `id`, an IDREF token list, a `data-` attribute value and a query parameter.
This constrains the shape of an id, not the set of ids Core accepts.
- **`label` is final display text.**
Core renders a provider's `label` verbatim and localizes only its own tab labels, exactly as the Manager seam does.
**`icon` is a full Font Awesome class list**, rendered verbatim, and Core prefixes the family only for its own tabs.
- **Core reads only the documented tab fields.**
Any other field on a provider tab is ignored, so a field Core does not validate can never reach the rendered rail.
- A companion opens Crafting on a recipe or Gathering on a task with `show('crafting', { recipeId })` or `show('gathering', { taskId })`, under `ui-crafting-app/spec.md` §Opening On A Starting Selection.
- A player provider **adds** tabs and never replaces Core content.
It carries no route chrome and no header actions, because the player window has no route header, breadcrumb trail or header-action group.
- A conflicting provider on the same surface, an unsupported version, an empty or duplicated tab set, a malformed tab, an id outside the permitted shape, or an asynchronous mount fails with a deterministic error.
- `mount({ target, tabId, context })` is synchronous and returns a cleanup function or nothing.
`tabId` is always the provider's own bare tab id, never the route key.
- `context` is frozen, replaced rather than mutated, and carries `{ schemaVersion, surface: 'player', surfaceId, tabId, actorId, isGM, revision, requestRemount, selectActor }` and no Core store, document or component.
`actorId` is the window's shared Actor selection or `null`, drawn by Core's top bar or, on a tab that sets `ownsActorSelection`, by the companion.
`selectActor(id)` writes that window-wide selection, which every tab and the top bar share, and answers `true`.
It answers `false` and changes nothing for an actor the user may not select — one the Actor selection top bar would not list for that user, read live when it is called — and for a context whose mount has ended, as the Manager's `navigateToTab` refuses a retired mount.
The new selection reaches the companion as `actorId` through the remount below; there is no subscription and no setter on the context.
Core re-reads the selectable list when a world actor is created or deleted, an actor's ownership changes, or a user changes, and reselects when the selected actor leaves it, so `actorId` never names an actor the user can no longer select.
`isGM` is presentation and never an authorization gate, **and it is true for assistant GMs as well as GMs**.
`requestRemount()` asks Core to run the current cleanup, clear the target, and call `mount` again with a fresh context whose `revision` has advanced.
**A new context identity is produced when and only when one of those values changes**, so a republication that leaves a surface's values unchanged — opening the window, or any other companion registering, unregistering or re-registering — does not remount a live companion.
- **Core applies no PER-USER visibility or permission gate to a provider tab.**
Unlike the Manager seam the player window has no GM gate, so every user who can open the window sees the same tabs as every other user: two players never see different rails.
Any GM-only, owner-only or entitlement-scoped presentation happens inside the companion's own mount, and Core renders no per-user gating hook in v1.
- **The player window carries no premium signal in any state.**
A provider tab MAY carry a work-count badge; the player window still carries no premium signal (no padlock, teaser, upgrade offer or subscription call to action), whether or not a companion is installed.
A companion tab exists only while its provider is registered; Core renders no placeholder for an absent companion, so a user without the companion installed sees no indication that the surface exists.
A Core error state for a faulted surface is diagnostic, not promotional, and names no product.
- Core calls cleanup exactly once while the target is still connected and before a tab switch, provider change, or window close removes it.
That holds on **every** path that ends a mount — a tab change within the same surface, a tab change away to a Core tab, a tab change to a different surface, the active provider unregistering under its own live tab, and window close — including a programmatic selection Core makes on the user's behalf.
Core reaches the disposal from outside the mounted subtree, before the state change that removes it, and the disposal is idempotent, so a second caller reaching it does not change the exactly-once count.
A teardown that runs as part of the subtree's own destruction is a leak net and never a connected-target path, because the subtree's DOM is removed before its teardowns run; on window close the player application therefore disposes before the Svelte root is unmounted and `ApplicationV2` removes the window element.
- Mount and cleanup faults are reported and contained.
Partial content is cleared, **the faulted surface's tabs remain in the rail**, the active tab does not move, and Core renders its own error state in the panel naming the provider.
The provider keeps its registration so a later snapshot may mount without the companion re-registering.
Focus is recovered onto the surface's rail button rather than being lost to the document body.
- **A fault is recorded against the whole surface, not against the tab that threw.**
Core keys it on the `(surfaceId, provider)` pair, so after one tab's mount fails every other tab of that same provider also renders the Core error state and Core attempts no further mount for it.
Containment is deliberately at the provider's granularity: Core cannot tell a tab-specific failure apart from a broken provider, and retrying the sibling tabs of a provider that has already thrown would simply repeat the fault.
- **A recorded fault clears on exactly two paths, and re-registering the identical provider object is neither of them.**
A new snapshot carrying a **different provider object** for the surface clears it, which is what "a later snapshot may mount" means, so a companion recovering from a fault registers a fresh provider object rather than the one that threw.
**Closing and reopening the player window clears it too**: the record lives on the window's shell, closing discards the shell, and the next open therefore mounts the same provider object with nothing recorded against it.
That second path is the recovery Core's own error state promises the user in words, so it is a requirement rather than an artefact of where the record happens to sit.
Bringing an already-open window to the front is not a reopen — the shell and its record both survive it — and clears nothing.
- When a provider registers, unregisters, or re-registers with a different tab set, an active route key the new set no longer offers falls back to the default Core tab rather than leaving an empty panel.
- **The rail button is a native button with a tab role inside a vertically-oriented tablist.**
Its accessible name is its visible label; a supplied `accessibleName` replaces that name and must therefore contain the visible label text, and a supplied `tooltip` is exposed through `aria-describedby`.
Rail buttons carry stable per-tab identity, `aria-controls` referencing the content panel, roving `tabindex`, and Up/Down/Home/End focus-and-activation; the content panel is labelled by the active rail button.
The visible rail label truncates with an ellipsis rather than overflowing its button, and the untruncated text is what `accessibleName` and `tooltip` are for.
- **Core guarantees the rail and the extension panel's geometry, and that neither the rail nor the panel overflows horizontally at the player window's enforced 1024x640 minimum size** (`ui-visual-style/spec.md` §Responsive Product UI).
The rail-label truncation above is what makes that hold for a provider label of any length.
The extension panel is full-height with no padding, background, scroller or containment of its own: `.fabricate-app-content` owns the scroll, and Core establishes no CSS container so a companion's fixed-position content positions against the viewport.
Responsive behaviour of content _inside_ the target is the companion's, and a companion that wants container queries declares its own container on its own root, whose inline size is the panel's.
- Core owns the player window shell, nav rail, active-tab state, target and teardown, and exactly one **subscriber** per window reads each registry.
- The companion owns its content, localization, authorization, domain data, persistence and created resources, and mounts only into the supplied target.
It does not patch player-window DOM or use Foundry render hooks.
- Fabricate publishes observational hooks — `fabricate.player.navProviderRegistered`, `fabricate.player.navProviderUnregistered`, `fabricate.player.surfaceMounted`, `fabricate.player.surfaceUnmounted`, and `fabricate.player.surfaceTabChanged` — exposed on `game.fabricate.api.HOOKS.player`.
A listener's return value is ignored and nothing a listener does changes what the player window renders.
- A companion declares Fabricate in `relationships.requires`, attempts registration during its own `init`, uses one idempotent ready fallback **armed from inside `init` rather than at ESM top level**, retains exactly one unregister handle, and treats its registration attempt as a no-op after success.
- **A provider tab is not a system feature and is not crafting-system-scoped**, so the rule that Core hides controls for disabled features does not read onto this seam.
- The seam creates, reads and writes no record, setting, flag, actor data or world state of its own.
It reads and writes none.
It adds no entry to the Data Storage lists below.

## Canvas Interactable Extension

- One page-session API-v1 registry is published as `game.fabricate.api.interactableExtensions`, bound by `bindFabricateGlobal` at `init` and again at `ready` to the same frozen object.
- That object holds exactly `registerInteractableKind`, `refreshInteractables`, `listInteractables` and `removeInteractable`, and nothing Core's own surfaces read.
- `registerInteractableKind(descriptor)` validates the descriptor as `data-models/spec.md` § Interactable Region Behaviour, requirement 9, states, keys it `providerId:kind`, and answers an idempotent unregister.
- `refreshInteractables({ providerId })` re-reads that provider's kind on the calling client and sends nothing to others, so a companion calls it on every client: an open Place interactables or Manage interactables window redraws, a showing prompt is asked again, and the active GM's client reconciles the provider's markers.
  It never throws.
- `listInteractables({ providerId, kind, entryId? })` answers every placed row of the kind across `game.scenes` on a GM's client, and `[]` on any other.
- `removeInteractable({ regionUuid, behaviorId })` runs Fabricate's own delete for one Extension Interactable on a GM's client, never prompts, and answers `{ outcome, removal, markerRemoved }`, refusing a player and any row that is not an Extension Interactable.
- A companion registers from its own `i18nInit`, because `label` is stored once as final text and no translation is loaded at `init`, with one ready fallback armed inside that callback, and detects the seam by `registerInteractableKind`.
- The seam adds no hook to `game.fabricate.api.HOOKS`, and it is not a member of `game.fabricate.api.companion`.
- The prompt, the press, the markers and the failure containment are specified in `data-models/spec.md` § Interactable Region Behaviour, requirements 9 to 11, and copies in § Copied scenes and regions.

## Published UI Components

This section is the other direction of extension: a companion renders a Fabricate primitive into an element it owns, rather than contributing into a Fabricate window.

### The descriptor

- **`game.fabricate.api.ui` is a frozen `{ schemaVersion: 1, components, describe, mount, load, mountMany }`.**
- `components` is a frozen list of the published names in manifest order; a name is appended, never interleaved.
- `describe(name)` returns a frozen `{ version, props, rest, root, overlays }`, where `props` is `{ <key>: { kind: 'data' | 'text' | 'slot' | 'itemSlot' | 'callback' | 'aria' | 'value', required: boolean, requiredWhen?: string } }`, `rest` says whether the component takes data attributes, `root` is its required ancestor root, and `overlays` says whether it opens an overlay; it returns `null` for a name that is not published.
`requiredWhen` is present only where the manifest states it, and `required` is then `false`.
- `mount(name, { target, props = {}, onFault, overlayHost })` renders a published component into `target` and returns a frozen `{ update(props), destroy(), slot(key, id), value(key) }`.
A companion detects `value` with `typeof handle.value === 'function'`.
Fabricate draws a published component's elements inside `target` and attaches no shadow root of its own, so they share `target`'s root node and an id reference resolves across the mount in either direction.
The one exception is an open overlay's panel, which is drawn in its host while it is open, as Overlays states.
- `load(names)` takes an array of published names, reads a value that is not an array as one name, and returns a Promise; it never throws synchronously and is callable as soon as `api.ui` is readable, before `fabricate.ready`.
It resolves `undefined` once every named entry's code is loaded: an eager entry at once, on the next microtask, and a lazy entry once its code is fetched.
It rejects with the M3 `TypeError` for a name that is not published, before it fetches anything, and with the loader's error when a lazy entry's code cannot be fetched.
It does not wait for `fabricate.ready`, so M2 still applies to `mount`.
- A lazy entry's code is fetched once per page session: concurrent and later calls share the one fetch, and a failed fetch is not retried, so every later `load` naming the entry rejects with the same error and `mount` keeps refusing it with M19.
A fetch the host refuses to serve as a code-split chunk, which is what a browser running a stale copy of Fabricate causes, also logs a console error and raises Fabricate's reload notice, which names no window.
That notice is shared with the Manager's so one shows at a time, and is raised at most once per page session.
A fetch that fails before Foundry has created its notifications holds the notice until `ready`.
Fabricate draws and announces nothing else for a load: a companion draws its own pending state until `load` settles and, on a rejection, its own error state, announced through its own live region.
- A companion calls `load` once, keeps the promise, and mounts only after it has resolved and Fabricate is ready.
- `mountMany(name, items)` renders one published component into several targets in one call, where `items` is an array of `{ target, props = {}, onFault, overlayHost }`, each item read as `mount`'s options.
It returns a frozen array of handles in item order, each as `mount` returns it, and a frozen empty array for an empty `items`.
It judges `items` with `Array.isArray` and coerces nothing, so a single item, or any other value that is not an array, is M21.
It judges the name with M1, M2, M3 and M19, then M21, then each item in order with every refusal `mount` makes for the same arguments, before it claims a target or renders anything: it throws the first refusal unchanged and renders nothing.
A hole in `items`, or an item that is not an object, reads as no options, as `mount` reads them, so it is M4.
A target that two items name is M5.
It reads the length of `items` once and follows no iterator, so an item added while the call is judged is not rendered.
That judgement is pure: it ends no stale claim, and a stale claim is ended only as its own item renders.
So a target that a stale mount has not left empty is M6 for `mountMany`, where `mount` would end that mount and pass; a companion destroys the stale handle or empties the target first.
A target you mean to place in the content slot of another item of the call is not inside it yet, so an entry that needs a Fabricate ancestor refuses it with M16; a companion mounts the outer items first and the nested ones in a later call.
When an earlier item's render ends a stale mount, and a later item's target sits in a content slot of that stale mount, the later item still renders, in the detached slot, where sequential `mount` calls would refuse it with M16, or, for an entry drawn under the standalone style root, would write a standalone style root in it, which `mountMany` does not because it judges that target from the stale mount; a companion mounts nested targets in a later call.
Once every item is judged, a render fault is that item's own: its handle is inert, only its `onFault` is called, and the other mounts stay live.
Destroying one handle leaves the others live, and there is no call that destroys them all.
A companion detects it with `typeof ui.mountMany === 'function'`.
- `api.ui` is bound at `init` and rebound at `ready` as the same object.
It exists once Fabricate's own `init` listener has run, so a companion reads it in `setup` or later, never in its own `init`, and its `mount` and `mountMany` throw until the `fabricate.ready` hook has fired.
- `api.ui` is not a member of either navigation context, and neither context gains a component or a mount function.

### The manifest and versioning

- **The published set is a frozen data manifest**, each entry `{ name, path, version, props: { <key>: { kind: 'data' | 'text' | 'slot' | 'itemSlot' | 'callback' | 'aria' | 'value', required?, requiredWhen?, waivedBy?, waivedWhen?, refusedWhen?, contains?, itemContains?, listMember?, keyedBy?, onlyMembers?, element?, items?, drawnWhen?, args?, initial? } }, rest, root, restOn?, tooltip?, overlays?, lazy?, standaloneRoot? }`, and Fabricate's runtime adapter binds each `path` to its component, or a lazy entry's to a loader that fetches it.
`requiredWhen` names another `data` key of the same entry; the key is required while that key is truthy.
Giving an existing key `requiredWhen` is a narrowing.
`waivedBy` lists other `data` keys of the same entry, none `required`, on a `required` `text` or `data` key, which may then be absent or `''` while every key it lists holds a non-blank string (M9), as `Chip`'s `children` lists `icon` and `ariaLabel`; `describe` does not state it and still reports the key `required`, and giving an existing key `waivedBy` is a widening.
`waivedWhen` names another `data` key of the same entry, neither `required` nor `requiredWhen`, on a `required` `text`, `data` or `callback` key, which may then be absent, or `''` where it is not a `callback`, while that key holds exactly `true` (M9), as `SelectionCheckbox`'s `label` and `onChange` name `decorative`; registration refuses any other `waivedWhen` with `<name> "<key>" has an unknown waivedWhen "<value>"`, `describe` does not state it and still reports the key `required`, and giving an existing key `waivedWhen` is a widening.
`refusedWhen` names another `data` key of the same entry, neither `required` nor `requiredWhen`, on a key that is neither itself, which is then refused when it is passed while that key holds exactly `true` (M23), as `RadioCardGroup`'s `activation` names `multiple`; `describe` does not state it, and giving an existing key `refusedWhen` is a narrowing, unless the key it names is new in the same change, which refuses no call accepted before.
`contains` names a `text` key, or a `required` `data` key, of the same entry, on a `data` key whose non-blank string must contain that key's words as one whole run (M22), and whose blank or non-string value is dropped from the props so it writes no name, the `text` key then counting white space alone as empty (M9); `describe` does not state it, and giving an existing key `contains` is a narrowing.
`itemContains` pairs member names of a `data` key's array items as `{ <member>: <other member> }`, each item's non-blank string `<member>` having to contain the words of its `<other member>`, a string or a number held as its digits, as one whole run (M22), as `SegmentedControl`'s `options` pairs `ariaLabel` with `label`; `describe` does not state it, and giving an existing key `itemContains` is a narrowing.
`listMember` names a member, on a `required` `data` key whose value must then be a plain object holding that member as an array (M24), as `ChoiceGroup`'s `group` names `members`.
`onlyMembers` lists the members, on a `data` key whose passed value must then be a plain object holding no other (M24), as `ChoiceGroup`'s `offer` lists `kinds` and `catalogue`.
`keyedBy` names a member, on a `required` `data` key whose value must then be an array of plain objects, each holding that member as a non-empty string that no other item holds (M24), as `LogList`'s `entries` names `key`.
Registration refuses any other `listMember`, `keyedBy` or `onlyMembers` with `<name> "<key>" has an unknown <member> "<value>"`, `describe` states none of them, and giving an existing key one is a narrowing.
`restOn` is `'control'` where the component's rest keys land on a control it draws, and is otherwise absent.
It is not part of the described shape: a companion learns that an entry reserves rest names from that entry's group, never from `describe`.
`tooltip` is `true` on an entry whose `restOn` is `'control'` where Fabricate writes a Foundry tooltip attribute on that control in every mount, and is otherwise absent; it reserves `data-locked` beside the names `restOn` reserves, and `describe` does not state it.
Where only a key writes one, as `Button`'s `tooltip`, the entry states no `tooltip`, so it reserves nothing more, and the component writes no tooltip on a control that carries a `data-locked` rest key.
The names an entry reserves through `restOn` and `tooltip` are fixed for its `version`; reserving another, by giving an entry `tooltip` among other ways, is a narrowing.
`standaloneRoot` is `true` on an entry whose `root` is `'any'` that Fabricate draws under the standalone style root, as The required ancestor root states, and is otherwise absent; `describe` does not state it.
`overlays` is `true` where the component opens an overlay, and is otherwise absent; `describe` answers it on every entry as a boolean.
`lazy` is `true` where the entry's code is fetched by `load` rather than with Fabricate's entry script, and is otherwise absent; `describe` does not state it.
- The published set opens with `TierTrack`, whose props and accepted values are stated by the design-system requirement "A position along an ordered set of named tiers renders through TierTrack".
- The published set continues with `Avatar`, `Medallion`, `FillBar`, `Meter`, `BandedBar`, `StatBox` and `InfoStrip`, in that order.
- The published set continues with `Kicker` and `Chip`, in that order.
- The published set continues with `Rail` and `InspectorCard`, in that order.
- The published set continues with `EmptyState` and `Notice`, in that order.
- The published set continues with `Button`.
- The published set continues with `StatusToggle`.
- The published set continues with `Stepper`.
- The published set continues with `SearchField`.
- The published set continues with `Select`.
- The published set continues with `StageBars`.
- The published set continues with `Field`.
- The published set continues with `Well`.
- The published set continues with `Callout`.
- The published set continues with `IconButton`.
- The published set continues with `EditorTabs`.
- The published set continues with `RadioCardGroup`.
- The published set continues with `SegmentedControl`.
- The published set continues with `Pagination`.
- The published set continues with `IconPicker`.
- The published set continues with `ActionMenu`.
- The published set continues with `Modal`.
- The published set continues with `ListRow`.
- The published set continues with `ToggleCard`.
- The published set continues with `SelectionCheckbox`.
- The published set continues with `Disclosure`.
- The published set continues with `Typeahead`.
- The published set continues with `Popover`.
- The published set continues with `TintSwatches`.
- The published set continues with `PickerRow`, `KindAdder` and `RollDataExpressionInput`.
- The published set continues with `ChoiceGroup`.
- The published set continues with `DurationField`.
- The published set continues with `EditorValidationSurface`.
- The published set continues with `DataTable` and `SetPicker`.
- The published set continues with `ArmedDangerButton`, `LogList`, `WorldClockChip`, `FilterBar`, `ListState` and `Caption`, in that order.
- The published set continues with `SortableList` and `LinkField`, in that order.
- The published set continues with `TreeTable`.
- The published set continues with `PageHeader`.
- The published set continues with `KickerHeading`.
- A published component's contract is exactly the keys its manifest entry lists and the accepted values stated for each in this capability or in the design-system requirement for that component; `docs/api/index.md` MUST state the same.
- A member or value of a published key that those statements do not name is private, and changing it is not a breaking change.
- A component may declare props it does not publish: `class`, a class under another name (`EmptyState`'s `contextClass`), a deprecated alias, a prop that takes an attribute name and a prop that carries attributes (`Stepper`'s and `SearchField`'s `inputProps`) are never published, and an alternative name source (`Meter`'s `labelId`, `InfoStrip`'s `ariaLabelledBy` and `ariaLabel`, `SearchField`'s `label` and `ariaLabelledBy`, `StageBars`' `ariaLabelledBy`) is not published at version 1; publishing one later is additive.
- A `$bindable` prop is published only as a `value` key; an element-ref bindable (`Chip`'s, `Button`'s and `IconButton`'s `element`, and `SelectionCheckbox`'s `input`) never is.
- A prop that would draw a control (`Chip`'s `removable`, `removeLabel`, `onRemove`, `disabled` and its element-name prop `tag`) is not published at version 1; publishing one later is additive.
- `Notice`'s `blocking` and `evidence`, and `EmptyState`'s `field`, are not published at version 1; publishing one later is additive.
- `FillBar`'s track skin is not published at version 1; publishing it later is additive.
- `FillBar`'s gapped multi-track form is not published at version 1.
- `EmptyState`'s `compact`, `inline`, `note` and `fill` were added to its entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates a key refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `Chip`'s `swatch`, `tint`, `iconOnly` and `presentation` are not published at version 1; publishing one later is additive.
- `Button`'s anchor form (the props `tag`, `href`, `rel` and the link prop `target`) is not published at version 1; publishing one later is additive.
- `Chip`'s `emphasis`, `icon`, `mono` and `struck` and `Button`'s `size`, `icon`, `busy` and `type` were added to entries at `version` 1: an added optional key is additive, so neither entry's `version` changed, and a Fabricate that predates a key refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `Kicker`'s `size` was added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates the key refuses it with `"size" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `Kicker`'s `for` was added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates the key refuses it with `"for" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `ArmedDangerButton`'s `tone`, `keepLabel`, `consequence` and `field`, and `'28'` as a value of its `size`, were added to the entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, a Fabricate that predates a key refuses it with `"<key>" is not a prop of ArmedDangerButton`, which `describe` shows by leaving the key out of `props`, and one that predates the `'28'` rung accepts it and draws the button at the 34px rung, as it draws any other `size`.
- `Chip`'s `truncate` was added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates it refuses it with `"truncate" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `StatBox`'s `layout`, `frame` and `note` were added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates a key refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `Modal`'s `trapFocus`, `initialFocus` and `footerLayout` were added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates a key refuses it with `"<key>" is not a prop of Modal`, which `describe` shows by leaving the key out of `props`.
- `Modal`'s `icon` and `size` were added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates a key refuses it with `"<key>" is not a prop of Modal`, which `describe` shows by leaving the key out of `props`.
- `Modal`'s `scrim` was added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates the key refuses it with `"scrim" is not a prop of Modal`, which `describe` shows by leaving the key out of `props`.
- `Modal`'s `width`, a free CSS length, is not published at version 1; publishing one later is additive.
- `StatusToggle`'s `as`, `disabled`, `trailing` and `onChange`, and so its indicator and checkbox hosts, are not published at version 1, and nor is `ToggleCard`'s `unavailable`; publishing one later is additive.
- `StatusToggle`'s `unavailable` was added to the entry at `version` 1 as a `data` key: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"unavailable" is not a data attribute`, which `describe` shows by leaving it out of `props`.
- `StatusToggle`'s `semantics` was added to the entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates the key refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `StatusToggle`'s `label` was added to the entry at `version` 1, `ariaLabel` waiving it: every mount the entry admitted before, which passed a non-blank `ariaLabel`, is still admitted and draws the same, so the entry's `version` did not change, and a Fabricate that predates the key refuses it with `"label" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `SelectionCheckbox`'s `wrapper`, and so its bare form, is not published at version 1, and nor is a native `name`, `value` or `title` on its input.
  Publishing one later is additive.
  Its `decorative` form and `tone` are published additively.
- `Stepper`'s `orientation` is not published at version 1, and nor is an `id` or a native `title` on its input or buttons, which the component declares no prop for; publishing one later is additive.
- `Stepper`'s `disabled`, `allowUnset`, `fill` and `density` were added to the entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates a key refuses it with `"<key>" is not a prop of Stepper`, which `describe` shows by leaving the key out of `props`.
- `Stepper`'s `placeholder`, `format`, `stops` and `nullLabel` were added to the entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates a key refuses it with `"<key>" is not a prop of Stepper`, which `describe` shows by leaving the key out of `props`.
- `SearchField`'s `icon` and `onChange` are not published at version 1; publishing one later is additive.
- `Field`'s `label` and `fieldset` hosts of `as`, and a caption of its own, are not published at version 1; publishing one later is additive.
- `IconButton`'s `tooltip` and `children`, and its `onfocus`, `onblur` and `onkeydown` handlers, are not published at version 1; publishing one later is additive.
- `EditorTabs`' `buttonIdStem`, `panelIdStem` and `tooltipIdStem` are not published at version 1, and nor is a tab's padlock; publishing one later is additive.
- `EditorTabs`' `badges`, `annotated`, `danger` and `fill` were added to the entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates a key refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `RadioCardGroup`'s `groupName` and `cardId` are not published at version 1, and `optionBody` is never published, being a snippet called with arguments; publishing one of the first two later is additive.
- `RadioCardGroup`'s `legendVisible` and `hint` were added to its entry at `version` 1 as `data` keys: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates each refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `Select`, `Stepper`, `DurationField`, `RadioCardGroup` and `SetPicker` each gained `validationTarget` at `version` 1 as a `data` key: an added optional key is additive, so no entry's `version` changed, and a Fabricate that predates it refuses it with `"validationTarget" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
A non-blank string is written as `data-validation-target` on the one control a Validation row focuses, and a blank one writes nothing.
- `ListRow`'s `selectionMark`, an `ActionMenu` item's `disabledReason` and `Chip`'s `'plain'` `emphasis` were added at `version` 1: an added optional key, member or value is additive, so no entry's `version` changed.
  A Fabricate that predates them refuses `selectionMark` with `"selectionMark" is not a data attribute`, drops `disabledReason`, so the item is natively disabled and skipped, and draws `'plain'` as the filled default chip, the last two of which `describe` cannot show, so a companion takes `selectionMark` in `describe('ListRow').props` as the sign of all three, since they ship in that one release.
- `SegmentedControl`'s `groupName`, `iconOnly` and its `tag` tone are not published at version 1, and nor are an option's `success`, `warning`, `danger` and `neutral` variants, `count`, `badge` or `validationTarget`; publishing one later is additive.
Its `optionDataAttr` is never published, because it takes an attribute name.
- `Pagination`'s `showPageSize` and `multiPageOnly` are not published at version 1; publishing one later is additive.
- `IconPicker`'s `disabled` and `bounds` are not published at version 1; publishing one later is additive.
Its `triggerClass` and `triggerStyle` are never published, being a class and a style under other names, and nor are `onTriggerContextMenu` and `onTriggerKeydown`, which are called with an event.
- `ActionMenu`'s `disabled`, `heading`, `panelLabel`, `triggerIcon` and `triggerTitle` are not published at version 1; publishing one later is additive.
Its `open` is not published at version 1, and publishing it later as a `value` key is additive.
Its `triggerClass`, `menuClass` and `triggerProps` are never published, being classes and attributes under other names, and nor is `trigger`, a snippet called with arguments.
- `Modal`'s `onSubmit` and `width` are not published at version 1; publishing one later is additive.
A `<form>` Fabricate drew around both slots would make an untyped button the companion draws in one submit it, so a form-style dialog wraps its fields in a `<form>` of its own in the `body` slot, handles that form's `submit`, and submits it from a footer `Button`'s `onclick` with `requestSubmit()`.
Its `dialogProps` is never published, being attributes under another name, and nor is `initialFocusSelector`, being a selector.
- `ListRow`'s `inset` and `bodyBasis`, and its `children` snippet, are not published at version 1; publishing one later is additive.
Its `openProps` and `nameClass` are never published, being attributes and a class under other names.
- `Select`'s `label`, `hint`, `error`, `ariaLabelledBy`, `ariaDescribedBy`, `id`, `name`, `showTick`, `minWidth`, `maxWidth`, `triggerProps`, `triggerTitle`, `readonly`, `disabled` and `mono` are not published at version 1, and nor is its rest, which lands only on the root of the labelled form those first three draw; publishing one later is additive.
- `FillBar`'s `shares` was added to its entry at `version` 1 as `{ weight, tone? }`: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"shares" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `FillBar`'s `tone`, and so a `shares` entry's and a `Meter` segment's, took the ten tag names `ember`, `butter`, `peach`, `verdant`, `mist`, `azure`, `lavender`, `rose`, `bone` and `slate` at `version` 1: a widened value set is additive, so the entry's `version` did not change, and a Fabricate that predates them draws each `neutral` and refuses nothing, which `describe` cannot show.
- `Avatar`'s `icon`, its rungs `28` and `30`, and `Medallion`'s rungs `24`, `28`, `32`, `34`, `36` and `44` were added at `version` 1: an added optional key or accepted value is additive, so neither entry's `version` changed.
A Fabricate that predates `icon` refuses it with `"icon" is not a prop of Avatar`, which `describe(...).props` shows by leaving the key out.
A Fabricate that predates a `Medallion` rung draws that size at its edge with the corner `9` and refuses nothing.
A Fabricate that predates the `Avatar` rungs `28` and `30` draws them as it draws any size, at the same ratio, and refuses nothing.
- `Stepper`'s `formatValue` and `parseValue` run while Fabricate renders, so neither is a `callback` key and neither is published.
  `format` opens the formatted mode through two formatters Fabricate holds, `signed` and `unlimited`, and a companion's own formatter is not published at version 1.
  Publishing one later needs a new prop kind, which is additive.
- `FillBar`'s `density` took `thin` at `version` 1: a widened value set is additive, so the entry's `version` did not change, and a Fabricate that predates it draws the default track and refuses nothing, which `describe` cannot show.
- `FillBar`'s `origin` was added to its entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"origin" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `ListRow`'s `aside` was added to its entry at `version` 1 as a content slot: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"aside" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `ListRow`'s `leading`, `badges`, `meta` and `trailing` were added to its entry at `version` 1 as content slots: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates each refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`; its `children` and `openProps` are still refused.
- `Medallion`'s `tone` and `ink` took `warning` and `info`, `StatBox`'s `tone` took `success`, and `Notice`'s `tone` took `accent`, at `version` 1: a widened value set is additive, so no entry's `version` changed, and `describe` cannot show it.
A Fabricate that predates the `Medallion` values draws the tile as unset, one that predates `success` draws the `StatBox` figure in the `default` ink, and neither refuses anything; `accent` was the notice's own private tone before, so one that predates its publication draws it.
- `Medallion`'s `ink` took `accent` and its `text` was added to its entry at `version` 1: an added optional key or accepted value is additive, so the entry's `version` did not change.
A Fabricate that predates `text` refuses it with `"text" is not a prop of Medallion`, which `describe` shows by leaving the key out of `props`.
A Fabricate that predates the `ink` value `accent` draws the tile as unset and refuses nothing.
- `ListRow`'s `markSize`, `density`, `layout`, `truncateName`, `detailAlign` and `frame` were added to its entry at `version` 1 as `data` keys, with the mark rungs `28` and `34`: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates each refuses it with `"<key>" is not a data attribute`; a value outside each key's set draws its default, so adding a value later is additive too.
- `ListRow`'s `current` and `busy` were added to its entry at `version` 1 as `data` keys, and its `selected` draws the face without `onOpen`: an added optional key is additive, a Fabricate that predates each refuses it with `"<key>" is not a data attribute`, and one that predates them draws no face for a `selected` without `onOpen` and refuses nothing for it.
- `ListRow`'s `tone` took `'accent'` at `version` 1: a widened value set is additive, so the entry's `version` did not change, and a Fabricate that predates it draws the neutral row and refuses nothing, which `describe` cannot show.
  Its `trailing` holds one or more controls with no new key, so that changes no `version` either.
- `Button`'s `size` took `'24'` and `'26'`, and `IconButton`'s `size` took `'20'` and `'22'`, at `version` 1: a widened value set is additive, so neither entry's `version` changed, and a Fabricate that predates a rung draws the default rung for it and refuses nothing, which `describe` cannot show.
- `Button`'s `unavailable` was added to the entry at `version` 1 in the same way, so its `version` did not change, and a Fabricate that predates the key refuses it with `"unavailable" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `Button`'s `ariaLabel`, `tooltip` and `pressed`, its `role` value `info`, and `Stepper`'s `decrementTooltip` and `incrementTooltip` were added at `version` 1: an added optional key or value is additive, so neither entry's `version` changed; a Fabricate that predates a key refuses it, with `"<key>" is not a data attribute` on `Button` and `"<key>" is not a prop of Stepper`, which `describe` shows by leaving the key out of `props`, and one that predates `info` draws `neutral` and refuses nothing.
- `Button`'s and `IconButton`'s `description` was added to each entry at `version` 1 as a `data` key: an added optional key is additive, so neither entry's `version` changed, and a Fabricate that predates it refuses it with `"description" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
`Button`'s component declares and writes its `aria-describedby` key itself, the companion's ids first and the description's after them, and writes no other `aria` key.
- `Pagination`'s `landmarks`, `ruled` and `perPageAriaLabel` were added to its entry at `version` 1 as `data` keys: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates each refuses it with `"<key>" is not a prop of Pagination`, which `describe` shows by leaving the key out of `props`; a `landmarks` outside its two values draws `'both'`, so adding a value later is additive too.
- `Pagination`'s `edge` and `showPage`, and `LogList`'s `layout`, were added to their entries at `version` 1 as `data` keys: an added optional key is additive, so no entry's `version` changed.
  A Fabricate that predates `edge` or `showPage` refuses it with `"<key>" is not a prop of Pagination`, and one that predates `layout` refuses it with `"layout" is not a data attribute`, which `describe` shows by leaving each key out of `props`.
  A `layout` outside its two values draws `'cards'`, so adding a value later is additive too.
- `InspectorCard`'s `tone`, `title`, `note`, `leading`, `trailing`, `chips`, `ariaLabel`, `fill`, `footer`, `flush`, `divided` and `titleId` and `Well`'s `tone` were added to their entries at `version` 1, `title` and `note` as `text` keys and `leading` and `trailing` as content slots: an added optional key is additive, so neither entry's `version` changed, and a Fabricate that predates each refuses it with `"<key>" is not a data attribute`; a `tone` outside its values draws none, so adding a value later is additive too, as the card's `danger` was.
- `Callout`'s `actionsPlacement` and `Notice`'s `assertive` were added to their entries at `version` 1 as `data` keys: an added optional key is additive, so neither entry's `version` changed, and a Fabricate that predates each refuses it with `"<key>" is not a data attribute`; an `actionsPlacement` outside its two values draws `'inline'`, and an `assertive` that is not `true`, or at a tone other than `danger`, draws the polite status.
- `StageBars`' `track` and a stage's `shares` were added at `version` 1, `track` as a `data` key and `shares` as a member of each item of `stages`: an added optional key or member is additive, so the entry's `version` did not change; a Fabricate that predates `track` refuses it with `"track" is not a data attribute`, which `describe` shows by leaving the key out of `props`, and one that predates `shares` draws each stage in its state's paint and refuses nothing, which `describe` cannot show.
- `LinkField`'s `actions` and `onAction` were added to its entry at `version` 1 as a `data` key and a callback: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates each refuses it with `"<key>" is not a prop of LinkField`, which `describe` shows by leaving the key out of `props`.
- `FillBar`'s `neutralBand` was added to its entry at `version` 1 as a `data` key: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"neutralBand" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- A `StageBars` stage's `title` was added at `version` 1 as a member of each item of `stages`: an added optional member is additive, so the entry's `version` did not change, and a Fabricate that predates it draws no tooltip and refuses nothing, which `describe` cannot show.
- `StatBox`'s `children` was added to its entry at `version` 1 as a content slot: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"children" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `StatBox`'s `children` and `Stepper`'s `size` were added to their entries at `version` 1, `children` as a content slot: an added optional key is additive, so neither entry's `version` changed, and a Fabricate that predates each refuses it, with `"children" is not a data attribute` on `StatBox` and `"size" is not a prop of Stepper`, which `describe` shows by leaving the key out of `props`.
- `StatBox`'s `children`, `Stepper`'s `size` and `IconPicker`'s `tint`, and `Button`'s `role` values `accent` and `urgent`, were added at `version` 1, `children` as a content slot: an added optional key or value is additive, so no entry's `version` changed; a Fabricate that predates a key refuses it, with `"children" is not a data attribute` on `StatBox` and `"<key>" is not a prop of <Entry>` on `Stepper` and `IconPicker`, which `describe` shows by leaving the key out of `props`, and one that predates the roles draws `neutral` and refuses nothing.
- `Button`'s `role` value `confirm` was added at `version` 1: an added value is additive, so the entry's `version` did not change, and a Fabricate that predates it draws `neutral` and refuses nothing, which `describe` cannot show.
- `Stepper`'s `size` value `34` was added at `version` 1: an added value is additive, so the entry's `version` did not change, and a Fabricate that publishes `size` but predates the value draws it as the default rung and refuses nothing.
- `IconPicker`'s `iconOnly` was added to its entry at `version` 1 as a `data` key, and its captioned trigger's name took the caption it draws: an added optional key and a name that only gains the visible label are additive, so the entry's `version` did not change, and a Fabricate that predates them refuses `iconOnly` with `"iconOnly" is not a prop of IconPicker`, which `describe` shows by leaving the key out of `props`, and names a captioned trigger by `ariaLabel` alone.
- `Select`'s `fill` was added to the entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"fill" is not a prop of Select`, which `describe` shows by leaving the key out of `props`.
- `Select`'s `invalid` was added to the entry at `version` 1: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates it refuses it with `"invalid" is not a prop of Select`, which `describe` shows by leaving the key out of `props`.
- `Select`'s `icon`, `showSearch`, `searchLabel`, `searchPlaceholder`, `noMatchesHint`, `filteredCountTemplate`, `matchHint`, `createTemplate` and `onCreate`, and the `hint`, `icon`, `level` and `group` members of its `options`, were added at `version` 1: each key is optional, the two required while `showSearch` is truthy included, so the entry's `version` did not change, and a Fabricate that predates them refuses each key with `"<key>" is not a prop of Select` and draws no glyph and no indent.
- `Button`'s `aria-haspopup` and `aria-controls` were added to its entry at `version` 1 as `aria` keys: an added optional key is additive, so the entry's `version` did not change, and a Fabricate that predates each refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
- `DataTable`'s `onEmptyAction` and the `action` member of its `empty` were added at `version` 1, `onEmptyAction` as a `callback` key: an added optional key or member is additive, so the entry's `version` did not change.
  A Fabricate that predates them refuses `onEmptyAction` with `"onEmptyAction" is not a data attribute` and `empty.action` with `"empty.action" is not a member of "empty"`, so a companion detects both through `describe('DataTable').props.onEmptyAction`.
- `DataTable`'s `'progress'` cell kind and a column's `moreTemplate` were added at `version` 1: the kind is a value of the existing `columns` key and the template a member of its items, so the entry's `version` did not change.
  A Fabricate that predates them refuses neither and draws a `'progress'` column as a `'text'` cell, which reads "[object Object]" for a bar object.
  `describe('DataTable')` lists the `columns` key and not its kinds, so a companion checks `describe('EditorTabs').props` for `fill`, which shipped with the cell, before it relies on the column, and draws the share in text where it is absent.
- `LogList`'s `rowActions`, `idStem` and `onRowAction`, `onRowAction` as a `callback` key, and the `sub`, `chips` (with a chip's `struck` and `struckLabel`), `icon`, `ink`, `hidden`, `tag`, `details` and `actions` members of its `entries`, were added at `version` 1: an added optional key or member is additive, so the entry's `version` did not change.
  A Fabricate that predates them refuses `rowActions` with `"rowActions" is not a data attribute`, and likewise `idStem` and `onRowAction`, but draws an entry's new members as nothing and refuses none of them, so a companion detects all of them through `describe('LogList').props.rowActions`.
- `DataTable`'s `'identity'` cell kind and a column's `hideBelow` and `minWidth` were added at `version` 1: the kind is a value of the existing `columns` key and `hideBelow` and `minWidth` members of its items, so the entry's `version` did not change.
  A Fabricate that predates them refuses none, draws an `'identity'` column as a `'text'` cell, which reads "[object Object]", draws a `hideBelow` column at every width and gives a `minWidth` column no floor; `describe` cannot show any of them, so a companion that relies on them requires Fabricate 1.16.0 or later.
  Before 1.16.0 a narrow table could squeeze a `'progress'` column until a percentage overran its cell.
- `DataTable`'s `pagerShowPage` and `Notice`'s `action` and `secondAction` members `ariaLabel`, `disabled` and `disabledReason` were added at `version` 1: an added optional key or member is additive, so neither entry's `version` changed.
  A Fabricate that predates `pagerShowPage` refuses it with `"pagerShowPage" is not a data attribute`, and one that predates the members ignores them and draws an available button named by its label.
- `DataTable`'s column `muted` and a `'text'` cell's `sub` were added at `version` 1: a column key and a value member are additive, so the entry's `version` did not change.
  A Fabricate that predates them refuses neither and draws the words in the usual ink and without the second line.
- `DataTable`'s `fill`, `pagerPersistent` and `headingHidden`, a `'text'` cell's `{ text, chip }` value and the `icon` member of `empty.action` were added at `version` 1: an added optional key, value or member is additive, so the entry's `version` did not change.
  A Fabricate that predates them refuses `fill` with `"fill" is not a data attribute`, and likewise `pagerPersistent` and `headingHidden`, draws a `{ text, chip }` cell as "[object Object]" and drops the action's `icon`, which `describe` cannot show, so a companion takes `fill` in `describe('DataTable').props` as the sign of all of them.
- `DataTable`'s `onRowsDrawn`, a chip value that is an array, an action's `description`, a row's `data` and `LogList`'s entry and outcome `props`, each passed as its data attributes, were added at `version` 1: an added optional key, value or member is additive, so neither entry's `version` changed.
  A Fabricate that predates them refuses `onRowsDrawn` with `"onRowsDrawn" is not a data attribute`, draws no chip for an array, and draws no description and no row or entry attribute, none of which `describe` can show, so a companion takes `onRowsDrawn` in `describe('DataTable').props` as the sign of all of them, `LogList`'s included, since they ship in that one release.
- `Stepper`'s `signed` format draws a negative number with the true minus sign, U+2212, at `version` 1: the drawn character changed and the value reported did not, so the entry's `version` did not change, and a Fabricate that predates it draws a hyphen-minus, which `describe` cannot show.
- `TierTrack`'s `progress` and the `bar` value of its `layout` were added at `version` 1: an added optional key or accepted value is additive, so the entry's `version` did not change.
  A Fabricate that predates `progress` refuses it with `"progress" is not a data attribute`, which `describe` shows by leaving the key out of `props`, and one that predates `bar` reads the unknown `layout` as `row`.
- An ARIA attribute is published only as an `aria` key an entry's group names.
A state the component shows (`aria-pressed`, `aria-checked`, `aria-selected`, `aria-current`, `aria-disabled`), `aria-hidden`, a live-region attribute (`aria-live`, `aria-atomic`, `aria-relevant`) and a reference that re-parents content (`aria-owns`, `aria-activedescendant`, `aria-flowto`) are never published as one.
A name source (`aria-label`, `aria-labelledby`) and any other `aria-*` name, `aria-controls`, `aria-haspopup` and `aria-busy` among them, are not published at version 1 unless an entry's group names the key (`StatusToggle`'s group names `aria-labelledby`); publishing one later is additive.
- Fabricate drops a stripped member from every item of a published `data` value and never writes it: an `InfoStrip` fact's `props` is not an attribute channel, and the publishable subset states which members are stripped.
- Fabricate passes a data-attribute member of every item of a published `data` value holding only its scalar `data-*` names that no entry reserves on a control, and writes those as attributes: a `DataTable` row whose `data` is `{ 'data-id': 'x', onclick: 'y' }` draws a `<tr>` carrying `data-id` and no `onclick`, and the publishable subset states which members these are.
- Fabricate passes only the members it allows from every item of a published `data` value where the publishable subset names a list: an `ActionMenu` item keeps `id`, `label`, `icon`, `disabled`, `danger`, `tone` and `disabledReason`, so its `hook` and `title` are never written.
- `TierTrack`, `Avatar`, `Medallion`, `FillBar`, `Meter`, `BandedBar`, `StatBox` and `InfoStrip` are eager for the life of `schemaVersion: 1`.
  `Kicker`, `Chip`, `Rail`, `InspectorCard`, `EmptyState`, `Notice`, `Button`, `StatusToggle`, `Stepper`, `SearchField`, `Select`, `StageBars`, `Field`, `Well`, `Callout`, `IconButton`, `EditorTabs`, `RadioCardGroup`, `SegmentedControl`, `Pagination`, `IconPicker`, `ActionMenu`, `Modal`, `ListRow`, `ToggleCard`, `SelectionCheckbox`, `Disclosure`, `Typeahead`, `Popover`, `TintSwatches`, `PickerRow`, `KindAdder`, `RollDataExpressionInput`, `ChoiceGroup`, `DurationField`, `EditorValidationSurface`, `DataTable`, `SetPicker`, `ArmedDangerButton`, `LogList`, `WorldClockChip`, `FilterBar`, `ListState`, `Caption`, `SortableList` and `LinkField` were published with `load`.
  A companion calls it for each before mounting.
- `Rail` is lazy: only the Manager's own chunk and `load` fetch its code, and `mount` and `mountMany` refuse it with M19 until `load` has fetched its code.
A lazy entry mounts, draws and behaves, its focus and keyboard behaviour included, exactly as it would if it were eager.
- Registration refuses a prop `kind` outside the shipped set, `'data'`, `'text'`, `'slot'`, `'itemSlot'`, `'callback'`, `'aria'` and `'value'`, with an `Error` ending `<name> "<key>" has an unknown kind "<kind>"`, and a `root` outside `'any'`, `'fabricate'` and `'manager'` with one ending `<name> has an unknown root "<root>"`.
It refuses an `itemSlot` key whose `items` names no other `data` key of the entry stating `keyedBy`, or `listMember` and no `keyedBy`, with an `Error` ending `<name> "<key>" has an unknown items "<other>"`, one whose `drawnWhen` is not a non-empty array of the entry's `data` keys, with one ending `<name> "<key>" has an unknown drawnWhen "<json>"`, and `items` or `drawnWhen` on any other kind with one ending `<name> "<key>" states <member> on a <kind>`.
It refuses a `standaloneRoot` that is neither absent nor `true` with an `Error` ending `<name> has an unknown standaloneRoot "<value>"`, and one on a `root` other than `'any'` with one ending `<name> states standaloneRoot on the root "<root>"`.
It refuses a `requiredWhen` that is not a string, that names no other `data` key of the entry or a key that is itself `required` or `requiredWhen`, that sits on a `slot`, `aria` or `value` key, or that sits beside `required`, with an `Error` ending `<name> "<key>" has an unknown requiredWhen "<other>"`.
It refuses a `waivedWhen` that is not a string, that names no other `data` key of the entry or a key that is itself `required` or `requiredWhen`, or that sits on a key that is not `required` or not `text`, `data` or `callback`, with an `Error` ending `<name> "<key>" has an unknown waivedWhen "<other>"`.
It refuses a `refusedWhen` that is not a string, that names no other `data` key of the entry or a key that is itself `required` or `requiredWhen`, or that sits on a key that is `required` or `requiredWhen`, with an `Error` ending `<name> "<key>" has an unknown refusedWhen "<other>"`.
It refuses a `contains` that is not a string naming a `text` key of the entry, or that sits on a key that is not `data`, with an `Error` ending `<name> "<key>" has an unknown contains "<other>"`.
It refuses a `value` key whose `initial` is not a string, number, boolean or `null` with one ending `<name> "<key>" has an initial that is not a string, number, boolean or null`, and an entry that lists a value key's synthesised `on<Key>Change` as a key of its own with one ending `<name> "<on<Key>Change>" collides with the change callback of "<key>"`.
It refuses a `lazy` that is not a boolean with an `Error` ending `<name> has an unknown lazy "<value>"`, a lazy entry its runtime binds to no loader or to a component with one ending `<name> is lazy, so its runtime binds a loader and no component`, and an entry that is not lazy bound to a loader with one ending `<name> is not lazy, so its runtime binds no loader`.
- Before Fabricate's runtime registers, `load` resolves for eager names and rejects a published lazy name with the M1 `Error`, as `mount` throws it there; a name that is not published is still M3.
- Fabricate's runtime adapter registers once; a second registration throws an `Error` ending `already registered`, and the first runtime stays.
- A breaking change to one entry — removing or renaming a prop, narrowing a prop's accepted values, or narrowing its required root — bumps that entry's `version`, keeps the old shape as a deprecated delegate for at least one minor release, and is announced in the release notes.
- `schemaVersion` changes only with the seam's own shape.
- Adding a component, an optional prop, a descriptor member, a handle method, a prop `kind` or a widening of an entry's root is additive, and so is adding a value to a key's accepted values where the key's group states that a value outside its accepted set draws as unset, as `Medallion`'s `tone` and `ink` do, and so is adding a rung to a size ladder, which a Fabricate that predates it draws at its edge: a Fabricate that predates the value draws the unset render and refuses nothing.
- Where a group says nothing of a value outside a key's accepted set, or calls what is drawn for it private, a companion passes only the values that group lists.
- A companion treats an unknown name, member, kind or root as absent, and never assumes the list is closed.
`typeof ui.load === 'function'` also says that `mount` honours `onFault`.

### Prop kinds

- A `data` key takes data (M10 to M12) and the component receives a snapshot copy.
- A `required` `data` key named `ariaLabel`, `label`, `title` or `legend` that no `contains` key names and that states no `waivedBy` or `waivedWhen`, as `Select`'s and `SegmentedControl`'s `ariaLabel`, `Modal`'s `title` and `Meter`'s `label`, refuses a value that is not a string, or is white space alone, with `<Entry> requires a non-blank string "<key>"` (M9); `''` and absence are refused as before, and the key list is read from the manifest.
- `Caption`'s `text` and `ListState`'s `loadingLabel` and `retryLabel` refuse a string of white space alone with the same fault (M9).
This is not a narrowing under the versioning rule: each such key's group states it as final display text naming the control, so a non-string or a string of white space alone was already outside its accepted values.
- A `text` key takes a string.
Fabricate draws it as plain text inside the component and never reads it as HTML; the element Fabricate wraps it in is private.
- A `text` key that is `undefined`, absent or `''` is omitted, so the component's own fallback applies; a `required` one refuses `''`, or white space alone where a `contains` key names it (M9).
- An `update` changes the text in place and remounts nothing.
- A `slot` key is a content slot, a place where the component draws the companion's own content.
It takes `true` to request the content slot and `false`, `undefined` or absence to omit it; anything else is M15.
A `slot` key is never `required`.
- `handle.slot(key)` returns the content slot's element, the same one for the life of the mount once it has been requested.
It returns `null` for an unknown key, for a content slot never requested, and after `destroy` or a fault.
- The element is a `<div>`, or a `<span>` where the component draws the content slot inside phrasing content; the entry's group says which.
It is created by `target.ownerDocument`, carries `display: contents` and no other attribute, so its children lay out as the component's own would.
The element Fabricate holds it in is private.
- An `itemSlot` key is an item slot: one content slot for each item of the keyed `data` key its `items` names, which the component draws in that item's place.
Where `items` names a `data` key that states `listMember` and no `keyedBy`, the key has one host for each position of that list instead, as `ChoiceGroup`'s `memberDetail` has one for each of `group.members`, and `handle.slot(key, index)` returns the host at the whole-number `index`.
It takes `true` and `false` as a `slot` key does, anything else is M15, and it is never `required`.
It is drawn while it holds `true` and, where it states `drawnWhen`, a `data` key that list names is truthy, as `SortableList`'s `body` is drawn while `expandable` or `alwaysOpen` is.
While it is drawn, `handle.slot(key, id)` returns the element of the item whose key member is `id`, the same one across every `update` that keeps the item, and it returns `null` for an id the items do not hold and while the `key` is not drawn.
An `update` that drops an item, or stops drawing the `key`, releases its element: Fabricate ends every mount inside it, detaches it and never answers it again, so an item that returns gets a new element.
The element is a `<div>` carrying `display: contents`, created by `target.ownerDocument`, and is attached and detached as a content slot's is.
- A child of a content slot that draws nothing still takes the host's gap.
A host spaces a content slot's children by `gap`, except where its group states it draws them in normal flow, as `Well` and `ListRow`'s `aside` do; the companion then fills that slot with one element of its own that lays out its content.
- Fabricate attaches the element wherever the component draws that content slot, and detaches it with its contents intact while it does not; a detached element is disconnected, and a companion's components, effects, listeners and bound values inside it keep running, though an overlay entry mounted in it closes its open panel, as Overlays states.
Each detach and attach is a DOM removal and insertion, so the browser resets what it resets on those: an `<iframe>` reloads, playing media pauses, focus and scroll positions inside the slot element are lost, CSS animations restart, and a custom element receives `disconnectedCallback` and `connectedCallback`.
That happens when the content slot is omitted and requested again, when an `update` makes the component replace the element holding it, and when a Foundry 14 window is detached or re-attached, which also moves the content to another document.
- A component draws a `slot` key only at render sites that can never be live together, and the manifest test judges it.
A _render site_ is a `{@render}` call of the key's local, counted once for each call of the snippet that holds it.
Two sites are apart when they lie in different branches of one `{#if}` chain, `{:else if}` and `{:else}` included.
Two sites that one call of a snippet draws are apart by where they lie inside the snippet, and sites of different calls only by where the calls lie.
A snippet counts as the place its calls draw from only when it is declared at the top level of the template under a name it has once, at least one call renders it, and nothing else refers to it, such as a script alias, an export or a prop passed to a component.
No call may lie inside an `{#each}`, `{#key}`, `{#snippet}`, boundary or component, and a site inside one of those blocks fails.
Each site is `?.()`, or lies in the consequent of an `{#if}` or `{:else if}` whose test is the key's local or an `&&` chain with the local as a conjunct; an `||`, `??`, `!` or `{:else}` is no guard.
A site inside a `<button>`, `<span>`, `<a>` or `<p>`, the calls of its snippet included, needs the key to state `element: 'span'`.
The check fails closed: a callee that another binding shadows or that is no identifier, a read of the local other than as a render callee or a test, and a transition or animation in a file with more than one site each fail.

- A companion fills it by mounting its own component into it, or by appending an element it owns.
In a `<span>` content slot what it appends is phrasing content, a `<span>` for a mount target.
It styles and attributes its own elements and never the slot element: a class, role, `tabindex` or ARIA attribute on it is unsupported.
- Focusable content a companion draws in a content slot is the companion's to mark `data-keyboard-focus="true"`, except in `ListRow`'s `leading`, `badges`, `meta` and `aside`, where it draws none, as that group states.
A `<button>` the companion draws there states `type="button"`: an untyped button submits the `<form>` it is in, and in Foundry that closes a DialogV2 and saves a document sheet.
The companion puts `data-action` on nothing it draws there: the window dispatches a click on any `data-action` inside it, `close`, `tab` and `toggleControls` in every window and each button's name in a DialogV2.
- A snippet the component calls with arguments is never a content slot.
- A `callback` key takes a function, and `undefined` or absence omits it, so the component's own default applies; anything else is M17.
A `required` `callback` key, or a `requiredWhen` one while its guard is truthy, refuses absence and `undefined` (M9) and any value that is not a function, `''` included (M17), and an `update` that omits it is M9.
A function is accepted only as the whole value of a `callback` key: anywhere else, at any depth, it is M10.
- The component receives one forwarder per `callback` key, the same one for the life of the mount, so an `update` that passes another function re-renders nothing and the next call reaches the newest function.
- Fabricate calls the function with the arguments the entry's group states, or, for a synthesised `on<Key>Change`, `(next, previous)`, in that order, and with nothing else.
Each is a copy made with Fabricate's `$state.snapshot`: plain objects and arrays at every depth, a `Map`, `Set` or `Date` one level deep.
At version 1 every stated argument is one of those or a primitive, so no event, DOM node or Fabricate object is passed.
An argument the group does not state is not passed.
- The call is synchronous, inside the user's event, after the component has finished its own state change, and under Fabricate's `untrack`, which covers Fabricate's runtime only.
Every published callback is called from an event handler, never while Fabricate renders or runs an effect, except a _drawn_ callback, which its group names as one.
- A drawn callback, `DataTable`'s `onRowsDrawn`, is called in a microtask queued after the flush that drew what it reports, outside any effect and outside the seam's own flush, so the drawn elements are in the document when it runs.
It is called once per `mount` and once per `update` that changes what it reports, with the arguments its group states; where a second change is drawn before the queued call runs, only the newest one is reported, and after `destroy` it is not called.
A companion that is called back inside an effect of its own untracks its own reads.
- The function's return value is ignored.
A throw, or the rejection of a Promise it returns, is reported as `console.error('Fabricate | Published component callback failed:', name, key, error)` and goes no further: the mount stays live, it is not a fault, and `onFault` is not called.
- The function may call `update` or `destroy` on its own handle, or `mount`, before it returns.
An `update` made there is drawn on Fabricate's next flush, except that a value it changes is drawn before the call returns (the value resync), and a refusal it throws is reported as a callback failure unless the function catches it.
- After `destroy`, a fault, or an `update` that omits the key, Fabricate does not call the function again; a `required` key, or a `requiredWhen` one while its guard is truthy, cannot be omitted.
- A companion detects a callback key with `describe(name).props[key]?.kind === 'callback'`, because a Fabricate that predates the key refuses it.
- An `aria` key is an ARIA attribute Fabricate writes, under the key's own name, on the control the entry's group names; the component declares no prop of that name.
It takes a string, a number or a boolean and writes it as the attribute's value, so `false` writes `"false"`.
`undefined` or absence writes no attribute.
Anything else is M13.
An `aria` key is never `required`.
- An `update` that changes the key's value writes it on the same element, and one that omits the key removes the attribute.
Fabricate writes the attribute only when the value differs from the one it last wrote, so it puts back nothing other code removed or replaced.
- Fabricate checks no value against the attribute's own set: the entry's group states the accepted values, and any other is private.
- A companion detects an `aria` key with `describe(name).props[key]?.kind === 'aria'`, because a Fabricate that predates the key refuses it (M13).
- A camel-case key is a prop the component interprets, and a hyphenated `aria-*` key is an attribute Fabricate writes under that name; a control's name is carried by the key its group names, and by the text that an `aria-labelledby` key its group names points at.
- A `value` key is a value the component binds and may change itself; its manifest spec is `{ kind: 'value', initial }`, where `initial` is a string, a number, a boolean or `null`, and states no `required`, `element` or `args`.
A value key's name matches `/^[a-z][A-Za-z0-9]*$/`, and it is never `required`.
- It takes a string, a number, a boolean or `null`.
  `undefined` or absence is not passed, so a mount starts at `initial`.
  Anything else is M20, and a function is M10.
An object or an array is never a value, because a change made inside one never reaches Fabricate.
- Each value key synthesises an optional callback, `on<Key>Change`: `on`, the key with its first letter upper-cased, then `Change`, so `query` gives `onQueryChange`.
It takes a function as a `callback` key does (M17), and the component declares no prop of that name.
`describe` lists the value key as `{ kind: 'value', required: false }`, without `initial`, and directly after it `on<Key>Change` as `{ kind: 'callback', required: false }`.
- Fabricate calls `on<Key>Change(next, previous)` only for a change the component makes, once per change, and never when `Object.is(next, previous)`.
`mount` and `update` never call `on<Key>Change`.
A component's write of `undefined` records the key's `initial`, so `next` is never `undefined`.
- Inside that call, an `update` that passes the same value is a no-op, and one that passes another value is drawn before the call returns and wins, with no second call.
A rejection, revert or transform made synchronously inside the call is exact; one made later shows on the next flush.
A replaced value moves a text input's caret to the end and ends any IME composition in progress.
- `handle.value(key)` returns a snapshot of a value key's current value, and `undefined` for any other key and after `destroy` or a fault; `null` is a legal value.
- A companion detects a value key with `describe(name).props[key]?.kind === 'value'`, because a Fabricate that predates the key refuses it (M8).
- A published component writes a `value` key only from an event handler.
Fabricate's gate holds this, because the runtime does not refuse the resync's `flushSync` inside an effect.

### The required ancestor root

- Every entry states a `root`: `'any'`, `'fabricate'` or `'manager'`.
- `'any'`: the component styles itself under any ancestor, or, where its group says so, Fabricate draws it under the standalone style root in a target that has no Fabricate root.
- `'fabricate'`: `target` needs a Fabricate root, a `.fabricate` ancestor that is not a standalone style root.
Fabricate's window frames carry it (the player window, the Manager and the interactable windows), so both extension targets have it; Foundry writes an application's `classes` on the frame element, above `.window-content`.
- `'manager'`: `target` needs a `.fabricate-manager` ancestor, the Manager's root inside its frame.
- `ListRow`, `PickerRow`, `KindAdder`, `RollDataExpressionInput`, `ChoiceGroup`, `EditorValidationSurface`, `DataTable`, `SetPicker`, `SortableList`, `LinkField`, `TreeTable` and `PageHeader` are the entries that state `'fabricate'`, and no entry states `'manager'`; M16's ancestor refusals apply to both.
- `mount` and `mountMany` decide it by class, with `target.closest`, and refuse a target outside the root with M16, `mountMany` judging each item.
It is checked at `mount` and `mountMany` only.
A Foundry 14 detached window's target is judged the same way.
- A target inside a slot element that is not attached is judged from the mount that owns that element.
- A companion's own window, a chat message and another module's sheet carry no Fabricate root, so they host `'any'` entries only.
- Moving an entry to `'any'` later is a widening, so it is additive.
- **An entry Fabricate draws under the standalone style root states `root: 'any'`.**
Where `target` has no Fabricate root at `mount`, judged through the content slots that own it, Fabricate writes one private `<div>` in `target` with `display: contents` and a `data-fabricate-theme` read as the standalone overlay layer reads it, and draws the component inside it; under a Fabricate root it writes none.
A target in a content slot of a mount drawn under a Fabricate root or inside a standalone style root is under a root, so no second one is written there.
The element carries the classes `fabricate` and `fabricate-standalone-root`, no `role`, `aria-*` or `tabindex`, and none of the companion's rest keys; it, its classes and its theme copy are private.
Registration refuses a `standaloneRoot` that is neither absent nor `true`, and one on a `root` other than `'any'`, as The manifest and versioning states.
- The standalone style root is judged at `mount` and `mountMany` only, is never an overlay host, and is removed by `destroy` and by a fault, so `target` is left as it was.
It is removed by reference, wherever it then is; a companion's re-render that already took it away with the old content leaves nothing to remove, and supersedes the claim as it does any mount's.
- It states the Fabricate window's ink and its dark colour scheme and paints no ground: in a window or dialog of its own the companion paints `--fab-bg-1` on `target`, or nests the entry in an `InspectorCard` or `Well`, as for `Callout`, because on Foundry's light theme whatever an entry draws on `target`'s ground rather than on a fill of its own otherwise falls short of its contrast floor: every `Button` and `IconButton` role but `primary`, the `ActionMenu` trigger among them, the switch's off face, `Field`'s ink and the caption and hint the companion draws in its slot, `SearchField`'s and `Stepper`'s ink on their translucent shells, the `form` `Select` trigger's and the `IconPicker` trigger's ink on theirs, `SegmentedControl`'s labels at `density` `'default'` or in the `'pill'` shape, `EditorTabs`' tabs and a compact `Pagination`'s summary, page-size caption and arrows; `RadioCardGroup`'s cards, a default `Pagination` bar, the `inline` and `toolbar` `Select` triggers, and the list, menu or dialog an overlay entry opens paint their own ground.
`--fab-bg-1` on `target` resolves from the document's theme, which agrees with the standalone style root's except in a detached window.
- A companion's content in a content slot of such a mount takes the Fabricate window's ink, dark colour scheme, palette tokens, focus ring and reduced-motion rule, as it does in a Fabricate window; Fabricate's heading normalisation does not reach it, so a heading there takes Foundry's own face and ink.
- An entry whose root is `'fabricate'` or `'manager'`, mounted in a content slot of such a mount with no Fabricate root above, is refused.
- The module sheet reaches a document's head and no shadow root, so an entry drawn under the standalone style root is refused (M16) where `target` has no Fabricate root and its root node is a shadow root; a detached target that is no shadow root's is drawn, under a standalone style root written at `mount`.
- In a Foundry 14 detached window the module sheet is present (read in the 14.365 sources, not run), so a mount made there is drawn in the theme read from Fabricate's own document element at `mount`; a later theme change reaches a standalone style root in Fabricate's own document and none in a detached window.
- A normal declaration in an unlayered sheet of the host's outranks the module sheet that draws such an entry at any specificity, except `transition` under reduced motion and the `background` of the selected row's first cell in a `DataTable`, which the module sheet states `!important`; a companion's own module sheet, one its manifest gives no `layer`, loads in `layer(modules)` beside Fabricate's, where specificity and then order decide.
- A document sheet disables every control in its form when the document is not editable, so a companion mounts after `super._onRender`.
- A Font Awesome glyph's box follows the Font Awesome the running build ships, which the admission clause does not measure.
- An entry is drawn under the standalone style root only where its admission clause holds: mounted in a bare ApplicationV2 `.window-content`, every element it draws computes the same styles and border box as with the same props in the player window, over the core-min fixture and, where the harvest exists, Foundry 14.365's core sheet, at rest, under keyboard focus, under the pointer and under reduced motion.
An overlay entry's clause reads its open panel too: the panel the seam draws on the standalone layer computes the same styles and border box, measured from the panel's own box, as the one it draws in the player window.
A panel on the layer draws in a Fabricate window's typeface, `var(--font-body, var(--font-primary, sans-serif))`, at Foundry's application size, `--font-size-14`, as a panel in the player window does, and not in the size Foundry's `<body>` states; its line height is inherited from the page body, as in a Foundry window, and its ink is Fabricate's.
The test page sets one typeface on its body so both arms compare like with like.
- An overlay entry drawn under the standalone style root opens its panel on the standalone layer where the companion passes no `overlayHost`, as Overlays states; the layer counts as a Fabricate root, so a target in a content slot drawn inside that panel is under a Fabricate root and takes no standalone style root of its own.
Core's container rules (`.standard-form`, `.form-group`, `.form-fields`, `.form-footer`, `.dialog-buttons`) reach such a control or text input in a dialog or form sheet wherever they select a descendant or set a custom property the entry does not state, as `.standard-form button` sets `--button-size`, and a DialogV2's content is always a `.standard-form`; the admission clause does not measure them, core's `fieldset`, `legend`, radio and `textarea` rules are measured only where the harvest exists, an ApplicationV1 window is not a supported target, and Foundry 13 is unmeasured.
The harvested arm draws under no Foundry theme class.
- Chromium draws a search field's cancel button and a number field's spin buttons itself, in the dark colour scheme, and computes no author style for them, so the admission clause does not read them.
- A design-system row scoped `manager-only` is not published: the rows that take a Fabricate record shape are domain-coupled, except where a published entry states that shape as its own contract, as `PickerRow`'s `value` and `ChoiceGroup`'s mapped `group` are, and `InspectorPanel` and the `Bulk*` rows need the Manager's scroller and `--fab-manager-inspector-*` tokens; a later issue may publish one as `root: 'manager'`.
The rows are `BulkDeleteCard`, `BulkEditPanelShell`, `InspectorPanel`, `BulkEditSection`, `BulkSelectionToolbar`, `BulkStagingInset`, `ProgressiveStageList`, `IconFactRow`, `InlineRenameField`, `InlineVocabularyAdd`, `ModifierLibraryRow`, `SubjectModifierPicker`, `VocabularyShell`, `VocabularyShellPanel`, `EssenceChip`, `EssenceQuantityCard`, `CompositionList`, `GatheringModifierEditor`, `RecipeResultGroupCard`, `RecipeResultsSection`, `ScopedEntrySystemsCard`, `CheckCharacterValueField`, `CheckOptionGroup`, `PreviewAsPicker`, `OverridePlayerSees`, `SetCard`, `ChoiceGroupAllOf`, `RoutingOverview`, `ViewToggle` and `DropTarget`.

### Overlays

- An entry whose `describe(name).overlays` is `true` opens an overlay: a panel portaled out of `target` while it is open, such as a list, a menu or a dialog.
`mount` ignores an option it does not know, so `overlays === true` is a companion's signal that `overlayHost` is honoured.
- **`overlayHost` is optional, and names the element an overlay's panel is drawn in.**
It is an element of `target.ownerDocument` (M18), positioned by the companion, because it is the panel's containing block and coordinate origin; it need not be connected at `mount`.
A `Modal` dialog is `position: fixed`, so its host's `position` does not make the host its containing block, as its group states.
On an entry whose `overlays` is not `true` it is checked by M18 and otherwise ignored.
- Each time an overlay opens, Fabricate picks its host from `target.ownerDocument` at that moment, and never from Fabricate's own `document`:
  1. `overlayHost`, while it is connected and in `target`'s document;
  2. else the nearest `.fabricate-manager`, `.fabricate-app` or `.fabricate-standalone-overlay` above `target`, unless it lies outside the top-layer element step 3 names;
  3. else, where the element the panel is placed against or `target` is inside an element in the browser's top layer (`:modal`, which a `<dialog>` opened with `showModal()`, as a DialogV2 with `modal: true` is, and a fullscreen element match, or `:popover-open`), a `.fabricate.fabricate-standalone-overlay` layer Fabricate keeps inside the nearest such element, made and removed and themed as the one below, so the panel is that element's descendant: drawn above the page with it, not inert, hit-testable and in the accessibility tree;
  4. else a `.fabricate.fabricate-standalone-overlay` layer Fabricate keeps on `target.ownerDocument.body`, made when the first overlay in that document opens on it and removed when the last one closes, whose `data-fabricate-theme` is copied, when it is made, from `target` or its nearest ancestor below its document element that carries one, else from Fabricate's own document element, because a Foundry 14 detached window's document element holds a copy made when that window opened.
- An overlay that is open keeps its panel in the host it opened in while that host stays connected, so an `overlayHost` moved to another document while it is open leaves the panel in it, and the next overlay to open picks its host again.
- The standalone layer Fabricate keeps for the seam's panels spans the viewport of its window, the box those panels are measured against, and takes no pointer, so a panel placed from either edge lands where it was measured and the page around the panel still takes input.
- A standalone layer inside a top-layer element is measured by its own box, so an element there that is the containing block of fixed content still places and clamps the panel; an `overlayHost` outside a modal `<dialog>` that holds `target` still wins, and a panel drawn there is inert.
- Unless the panel's own group says it stops it, a press or a key in a panel on the standalone layer on `<body>` bubbles to the page's body and document and never through the companion's window, `target` or any element of the companion's, so a listener of the companion's there hears none of it, and one in a panel on a layer inside a top-layer element bubbles through that element and its ancestors first, outside any `<form>` in it; Escape pressed in it reaches Foundry's dismiss keybinding, which closes no window where the panel's group says so, as for an `IconPicker` list or an `ActionMenu` menu.
- The panel is drawn in a `<div>` Fabricate creates with `target.ownerDocument` inside the host and mounts on its own runtime, so the panel's own handlers run in whichever document holds it, a Foundry 14 detached window included.
The `<div>` carries `display: contents` and, where its host is the standalone layer, `pointer-events: auto`, `font-family: var(--font-body, var(--font-primary, sans-serif))` and `font-size: var(--font-size-14)`, and no other attribute, so the host stays the panel's containing block; it, the panel and the panel's elements and hooks are private.
The standalone layer, its class and its `data-fabricate-theme` copy are private too.
- The panel is not clipped by `target`'s overflow, because it is drawn in its host; place `overlayHost` where it is not clipped.
- In a `<dialog>` opened with `showModal()`, Chromium closes the dialog on an Escape whose default nothing prevents: a `Popover`, a `Typeahead`, a `Select`, an `IconPicker` and an `ActionMenu` prevent the Escape that closes their panel, so the dialog stays open and a second Escape, with no panel open, closes it.
- An overlay's outside-press, focus-leave, Escape and scroll listeners, and the watch an open `Select`, `IconPicker`, `ActionMenu` or `Typeahead` keeps for its `target` leaving that document, bind to the document that holds it, and its resize listener and a `Modal` dialog's record of each Escape to that document's window; it reads that window's viewport, computed style and font loading, and tells a node or an element by `nodeType`, never `instanceof`.
An overlay whose document has no window stays closed.
- An overlay opened inside a published mount nested in another's content slot takes the nested mount's chain, and one opened from inside another overlay's panel takes that panel's.
An overlay drawn by Fabricate outside every published mount keeps its own host as before.
- `destroy` and a fault close every overlay the mount holds open: each panel and its `<div>` are removed, Fabricate's runtime releases the `<div>`'s listeners, and a layer no overlay still uses is removed, so nothing of the overlay is left in any document.
- The panel of a `Select`, an `IconPicker`, an `ActionMenu` or a `Typeahead` also closes when its `target` is disconnected while the mount is live, as when an `update` of the component whose content slot holds that mount detaches the slot.
Its panel and `<div>` are removed, focus is not moved, so focus left in the panel goes to the page, and the entry calls no callback.
A `target` that is removed and inserted again within one run of script keeps its panel open.
A panel stays watched in the document it opened in, so after a Foundry 14 move a detach in the new window does not close it.
A `target` inside a shadow root closes its panel when that root's host leaves the document, and not when the removal happens inside the shadow root.
A `Modal` dialog closes the same way while its `target` is disconnected, as when an `update` of another `Modal` whose content slot holds it detaches the slot: the dialog is removed and calls no callback, and because its `open` still stands it is drawn again once `target` is attached, watched in the document it opened in as a panel is.
- Fabricate does not follow a mount from one window to another: a companion destroys the mount and mounts again in `_onDetach` and `_onAttach`, and that `destroy` closes any open overlay.
Foundry moves an application rendered with `renderChild` into its parent's detached window without calling its `_onDetach`, and an overlay opened after any move is placed and heard in the new window.
- An entry whose import closure reaches `actions/portal.js`, `actions/anchoredPopover.js`, `actions/typeaheadPanel.js` or `actions/dismissOnOutsideClick.js` opens an overlay, so it states `overlays: true`; Fabricate's manifest gate holds this.
The gate also holds that the closure of an `overlays: true` entry names no `resolveOverlayHost` as an import, a re-export, a namespace or dynamic-import member or a destructured key, because `actions/anchoredPopover.js` and `Modal` acquire their host through the chain.
- `Select` is the first entry whose `overlays` is `true`: its list is the overlay, and its group states what the list draws.
- `IconPicker` is the second: its list and its query field are the overlay, and its group states what they draw.
- `ActionMenu` is the third: its menu is the overlay, and its group states what it draws.
- `Modal` is the fourth: its dialog is the overlay, and its group states what it draws.
- `Typeahead` is the fifth: its suggestion list is the overlay, and its group states what the list draws.
- `Popover` is the sixth: its panel is the overlay, and its group states what it draws.
- `DurationField`'s popover form opens one too: the panel its trigger opens is the overlay, and its group states what it draws.

### Interactive components

- A published component draws a control only where its group says so, and each control is a native element: a `<button type="button">`, which only a `Button` whose `type` key says so draws as another type, an `<input>`, a `<select>` or a `<textarea>`, except a `LogList` entry's open control, a `role="button"` element, as its group states.
- A control never submits a `<form>` it is mounted in, except that a `Button` whose `type` is `submit` submits it as its group states, and a text-like `<input>` submits it on Enter as implicit submission does (through the form's first submit button, or alone where it is the form's only text field) and fires a bubbling `change` that a form with `submitOnChange` submits on, and a `RadioCardGroup` or `SegmentedControl` radio, or a `Pagination` page-size radio, fires a bubbling `change` on each choice that such a form submits on too; in Foundry a submit closes a DialogV2 and saves an editable document sheet.
That exception reaches a radio and a number input too where the form has a submit button: Enter there submits the form, as on a text-like input.
- A `reset` of the `<form>` a control is in, a `Button` whose `type` is `reset` making one, changes what it shows and reports nothing, and an `update` that passes the same value does not redraw it, so the companion resets no form a published control is in, or destroys and mounts the control again (read from Svelte 5.56 source, not run).
- A `<button>` carries `data-keyboard-focus="true"` on itself, so Foundry runs none of its keybindings while it holds focus; an `<input>`, a `<select>` and a `<textarea>` hold them off without it.
Where the entry's rest keys land on the control itself, `data-keyboard-focus` is refused (M13), so the companion cannot replace it.
- A button is pressed by pointer, Enter or Space, as the platform presses a native button, and handles no other key itself unless its group names the key, as the `EditorTabs`, `TintSwatches` and `ArmedDangerButton` groups do: a `keydown` listener of the companion's above `target` still receives every key, except Escape from an armed `ArmedDangerButton`, and from a `Select` or `IconPicker` trigger, which stops each key but Tab, with or without Shift, and an Escape pressed on a closed one inside a `Modal` dialog, and an `ActionMenu` trigger, which stops ArrowDown and ArrowUp, as each group states, and Foundry's keybindings stay held off as the bullet above states.
A key pressed in an open `Modal` dialog bubbles to the dialog's host and its ancestors, never through the `Modal`'s own `target`, and Escape there stops at the dialog, and with `trapFocus` every key stops at the document, as its group states.
A pointer press acts on release, as a `click`, never on pointer down, so a pointer that leaves the control before release cancels it.
Enter presses on key down and again on each repeat while held, except on the `Pagination` arrow or page-size radio, or the `ActionMenu` trigger or item, Fabricate has moved focus to, as each group states, and Space on release, except on a `LogList` entry, which Space presses on key down, as its group states.
In an ApplicationV1 `Dialog` Enter presses no control: that dialog takes Enter anywhere inside it and submits its default button, so a control there is pressed by pointer or Space.
- A control consumes only the keys the platform gives its native element, and its group names any other.
Tab moves focus as the browser does, except in an open `ActionMenu` menu, where it closes the menu and returns focus to the trigger, a published behaviour kept so a companion's Tab handling does not change, and in an open `IconPicker` list's query field, or a searchable `Select` list's query field and create row, where it closes the list and moves focus on from, or back to, the trigger, as each group states, and Escape still closes a DialogV2 while a control holds focus, because a DialogV2 listens for Escape on its own element, except while a `Select` or `IconPicker` trigger holds focus, because it stops Escape, as each group states.
In any other window Escape closes nothing while a control holds focus, because closing a window on Escape is one of the keybindings held off; an open ApplicationV1 `Dialog` still closes, because it listens for Escape on the document, unless the key is pressed in an open `Modal` dialog, which stops it at the dialog unless an expanded control there keeps it, and asks the companion to close that `Modal`, as its group states.
An open ApplicationV1 `Dialog` in the main window takes a Tab pressed anywhere outside that `Dialog` and moves focus to its own button.
- A control draws its own mark for keyboard focus where the entry's `root` is `'any'` and Fabricate does not draw it under the standalone style root.
  Otherwise it shows the Fabricate window's accent ring, 2px wide, at the offset the entry's group states, except an `ActionMenu` item, whose 1px accent ring is drawn inside its edge, a `ListRow` button, whose 2px ring is drawn inside the row's edge, and a `SearchField`, whose shell's 1px border takes the accent while its input draws no ring, as each group states.
  A text-like input or textarea the companion draws in a `Field`'s content slot shows the field's 1px accent ring, inset 1px, as that group states, and the module's base stylesheet draws the same 1px inset ring on every other input and textarea under a Fabricate root except a checkbox, radio, range, color, file, button, submit, reset or image input, so a number, search or date input outside a `Field` takes it too.
Where the entry's rest keys land on the control itself, `data-validation-focused` and `data-essence-sort-direction` are refused (M13): they are names Fabricate's own stylesheet reads off its own buttons, whose effect is private, and the first, under a Fabricate root, draws the keyboard ring on a control that does not hold focus.
- A control's accessible name is text the companion passes through a key its group names, or its own visible text that an `aria` key its group names points at, and Fabricate supplies none, except an `IconPicker` row, named by its glyph's `label`, the caption an `IconPicker` trigger adds to `ariaLabel`, a `Disclosure` button, which is named by its `title` and the text the companion draws in its `head` slot, a `TintSwatches` swatch, which is named by Fabricate's name for its tint where `labels` names it not, a `PickerRow` or `KindAdder` control, which is named by Fabricate's English words where the companion passes none of its copy, a `ChoiceGroup` control, which is named by Fabricate's English words but for the adder, which `addAlternativeLabel` names where it is passed, a `DurationField` stepper, which is named by Fabricate's English word for its unit where `unitLabels` names it not, the `validation` tab of an `EditorTabs` strip, which is named by Fabricate's English severity words where no mark of it is named, and an `EditorValidationSurface` View button, which is named by Fabricate's English words where `verbLabels` names it not, as each group states.
  A `DataTable` actions header is named by Fabricate's English word where neither the column nor `actionsLabel` names it, a `DataTable` pager control by Fabricate's English words where `paginationLabels` names it not, and a `SetPicker` control by Fabricate's English words where the companion passes none of its copy, as each group states.
Where a key carries the name, `aria-label` is refused (M13), and so is `aria-labelledby` unless the entry's group names it as an `aria` key.
A group names `aria-labelledby` only for a control that draws no text of its own and is named through `aria-label` by a required `data` key holding the same text, so the control is never without a name: an id list that names no element leaves the name from that key.
- Fabricate moves no focus, except that focus moves among the tabs of one `EditorTabs` strip on a press and on the keys its group names, and the platform moves it among the radios of one `RadioCardGroup` or one `SegmentedControl` on the arrow keys, Fabricate moves it among the radios of one manual `RadioCardGroup` on the arrow keys, Home and End, and among the swatches of one `TintSwatches` on the keys its group names, and when an `update` disables or removes the `Pagination` arrow that holds focus, Fabricate moves it to that pager's other arrow or its checked page-size radio, as its group states, each never out of `target`.
A `Modal` with `trapFocus` is the exception to that rule: Fabricate moves focus into its dialog as it opens, keeps Tab inside it, and returns focus to the element that held it a frame after it closes, as its group states.
An `IconPicker` is the exception to `target`: Fabricate moves focus from its trigger into its open list's query field, outside `target`, and back to the trigger when a choice, Escape or Tab in the query field closes the list, from which the browser moves a forward Tab on, as its group states.
An `ActionMenu` is another exception to `target`: Fabricate moves focus from its trigger into its open menu, among the menu's items on the keys its group names, and back to the trigger when a choice, Escape or Tab closes it, as its group states.
An `update` or `destroy` that removes a focused control leaves focus on the document body, where Foundry's keybindings apply, except where this bullet's first sentence has Fabricate move it off a `Pagination` arrow, so the companion moves focus to an element of its own before it calls either.
The destination is, in order: the control the press leads to.
The next control in the companion's own content, then the previous one.
And where none exists, the heading or container of the region `target` sits in, which the companion gives `tabindex="-1"`.
Where the destination is drawn by the same change, the companion draws it first, focuses it, and then removes the control.
- To return focus to a published control, after a dialog its press opened has closed, the companion focuses the focusable element inside `target` that the entry's group names; nothing else inside `target` is the companion's to select.
- A press bubbles from the control as a `click`, except a press on a `Select`, `IconPicker` or `ActionMenu` trigger, which stops at the trigger, and a press inside an open `Select` or `IconPicker` list or `ActionMenu` menu, which stops there.
A companion element above `target` that listens for `click` receives every other press too.
A press inside an open `Modal` dialog bubbles to the dialog's host and its ancestors, never through the `Modal`'s own `target`.
The companion keeps `target` out of any element of its own that carries `data-action`, and passes no `data-action` through rest to a component that draws a control: the window dispatches the nearest `data-action` above the press, and `close` closes it, as a DialogV2 button's own action name submits it.
Where the entry's rest keys land on the control itself, `data-action` is refused (M13): the press would dispatch it, `close` closing the window and, in Foundry 14, `detach` moving it to its own browser window.
The companion keeps `target` out of a `<label>`, an `<a>` and a `<button>` of its own.
- A control is unavailable only through a key its group names.
A natively `disabled` control leaves the tab order and cannot take focus, so the companion never disables the control that holds focus, except a `Pagination` arrow, which its group lets an `update` disable: it ignores the press instead, and where the control must then become unavailable it first moves focus to the destination the "Fabricate moves no focus" bullet orders.
Disabling the control that holds focus drops focus to the document body, where Foundry's keybindings apply, as removing it does, except where `Pagination`'s group states that Fabricate moves it.
In a document sheet the user cannot edit, Foundry disables every form control inside the sheet's `<form>` on each render, a published control already mounted there among them, and the control looks as it did, apart from a switch's pointer cursor, which becomes `not-allowed`, so the companion mounts a control there from the sheet's render hook or after `super._onRender`, once that pass has run.
- A control that shows a state (pressed, checked, selected, current) takes it from a `data` key and exposes it in the accessibility tree as well as in colour.
A press reports through the callback, and the control shows the new state when the companion's `update` passes it; its group says where a native control changes itself first.
The attribute that exposes the state is the component's own, so `aria-pressed`, `aria-checked`, `aria-selected` and `aria-current` are refused as keys (M13).
`aria-expanded` is an `aria` key because it reports a region the control does not draw, which the component shows nowhere.
A `Disclosure` draws the body its button reports, so it writes `aria-expanded` itself, from its `open` key, and takes no `aria` key.
- A control takes an ARIA attribute from the companion only through an `aria` key its group names; every other `aria-*` name is refused (M13).
- An `aria` key that takes an id (`aria-describedby`, `aria-labelledby`) names an element the companion owns, in the same tree as `target`, outside `target` or inside one of its content slots.
The element it names holds text the companion also draws visibly; Fabricate does not check this.
Fabricate resolves and checks nothing: an id that is absent, or that two elements in that tree share, names or describes nothing, and keeping it unique is the companion's.
In a Foundry 14 detached window Foundry moves the window's element whole to the other document, so a described element inside that element goes with it and anything the companion appended to `body` stays behind.
- In Foundry 13 and 14 the tooltip sets `aria-describedby` to `tooltip` on the element it is shown for and removes the attribute when it closes.
A tooltip on an ancestor leaves the control alone, so this reaches a published control only when the companion shows one on it itself, with `game.tooltip.activate` or a Tour step that selects it, or on `IconButton`, whose own tooltip opens on its button under the pointer and keyboard focus alike, as its group states, and on a `Button` or `Stepper` button given a tooltip key, as each group states.
The companion restores the key once the tooltip has closed, which it can see when `game.tooltip.element` is no longer the control or after calling `game.tooltip.deactivate()` itself: an `update` that omits the key, an `await` of anything once that `update` has returned (`await Promise.resolve()` is enough), and an `update` that passes it again.
Without the `await` between them Fabricate may draw the two as the second alone, which writes nothing, and a restore made while the tooltip is still open is removed with it.
A `Button` or `IconButton` drawing a `description` writes its `aria-describedby` back itself, as each group states.
- A control shows nothing under the pointer that it does not also show under keyboard focus.
Where the entry's rest keys land on the control itself, `data-cursor` is refused (M13): at the next pointer release anywhere in the document Foundry copies its value into the control's inline `cursor` and deletes the attribute.
- A control's only motion is its own state change: a fade, and on `StatusToggle` the knob's travel along its track.
A `Disclosure` draws none: its chevron changes direction at once and its head states `transition: none`, so Foundry core's half-second tween on every button does not reach it.
Under `prefers-reduced-motion: reduce` Fabricate removes that motion inside a Fabricate window and under the standalone style root; elsewhere the fade is the host's own.
- A control opens no tooltip of its own at version 1, Fabricate's or Foundry's: no key names one, and the HTML `title` attribute is not a rest key (M13).
  The one exception is `IconButton`, which shows its name as its tooltip under the pointer and keyboard focus alike, as its group states, and so do the `ActionMenu` trigger and the `Modal` close control, each of which is an `IconButton`.
  A `Button` given `tooltip` and a `Stepper` button given `decrementTooltip` or `incrementTooltip` show that hint the same way, under the pointer and keyboard focus alike, as each group states.
  The `IconPicker` trigger and its rows are the other exception: each carries a native `title`, as its group states, and so do the name a `ListRow` button holds, each `TintSwatches` swatch, each face of the single `ArmedDangerButton`, whose `title` is its name and which its confirm row's controls do not carry, and the `DurationField` trigger, whose `title` adds that a right-click clears the value, which a keyboard user does by stepping each unit to zero.
  A `SegmentedControl` option's `title` is the last: Fabricate writes it as that segment's `data-tooltip-text`, which Foundry's hover listener shows on the pointer alone, and as the radio's accessible description, as its group states.
A Foundry tooltip attribute the companion passes through rest lands on the component's root: its tooltip stays open while the pointer is over the control and opens on pointer hover only, so it says nothing the control's name does not.
Where the entry's rest keys land on the control itself, `data-tooltip` and every name that starts `data-tooltip-` are refused (M13), so the control shows the pointer nothing it does not show keyboard focus.
A tooltip attribute on `target` itself is the companion's, and is held to the same rule.
A control whose face is a glyph alone is published only with a key for its name that is `required`, or `requiredWhen` the key that draws the control, and its group says whether the pointer is shown that name.

### Avatar, Medallion, FillBar, Meter, BandedBar, StatBox and InfoStrip

Each group states the accepted values of every key that entry publishes.

- **`Avatar`.**
  - `art` is an image path; a falsy one draws `icon` where it is set and the initials of `name` where it is not.
    A path that fails to load draws the browser's broken image, never the fallback.
  - `name` is required and is the only source of the initials.
  - `alt` is read only when `art` is set, and `''` marks the image decorative.
  - `size` is `26`, `28`, `30` or `32`, the portrait ladder, and defaults to `32`.
  - `shape` is `round` or `square`.
  - `tint` is one of `sage`, `mist`, `lavender`, `rose`, `peach`, `butter`, `aqua`, `mauve`, `ember`, `verdant`, `azure`, `bone` and `slate`.
  - `icon` is Font Awesome classes drawn in place of the initials when `art` is falsy, and is unset by default; it is drawn at 0.4 of `size`, rounded, in the tile's own ink.
  - `icon` is additive at `version` `1`: a Fabricate that predates it refuses it with `"icon" is not a prop of Avatar`, which `describe(...).props` shows.
  - `name` is never announced and the initials and the glyph are hidden from assistive technology, so a tile without art carries no name: the companion always draws the name as text beside it, and passes `alt: ''` when it sets `art`.
- **`Medallion`.**
  - `art` is an image path; a falsy one draws `icon`, Font Awesome classes whose default is `fas fa-scroll`.
  - `size` is required and is `22`, `24`, `26`, `28`, `30`, `32`, `34`, `36`, `38` or `44`, the art ladder.
  - `glyph` is the ladder's glyph size for that rung: `10`, `10`, `11`, `11`, `12`, `13`, `14`, `14`, `15` or `18`, in the order of the sizes above.
  - `alt` is as for `Avatar`.
  - `tint` is one of `Avatar`'s tint keys, and it recolours the glyph alone.
  - `variant` is `''` or `glyph-chip`.
  - `tone` is `''`, `success`, `danger`, `accent`, `warning` or `info`, and it outranks `tint`.
  - `ink` is `''`, `success`, `danger`, `neutral`, `accent`, `warning` or `info`, it outranks `tint`, and it outranks `tone` on the glyph.
  - A `tone` paints the edge, ground and glyph in its family's `-border`, `-soft` and `-text` tokens, as `accent` does in `--fab-accent-border`, `--fab-accent-soft` and `--fab-accent-text`; an `ink` inks the glyph alone in its family's `-text` token, and `neutral` in `--fab-text-secondary`.
  - A `variant` of `glyph-chip` draws no edge, so a `tone` shows its ground and glyph alone.
  - A `tone` or `ink` outside its set draws as `''`, byte-identical to unset.
    The `tone` and `ink` values `warning` and `info` are additive at `version` `1`: a Fabricate that predates them draws the tile as unset, and refuses nothing.
  - A `tone`'s glyph clears the 4.5:1 small-text floor on its own ground over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, and not over `--fab-bg-3`; an `ink` over a `tone`'s ground clears it on the same four.
    An `ink` on the untoned tile, whose ground is `--fab-bg-3` wherever the tile sits, clears the 3:1 non-text floor in every palette and not 4.5:1: `success`, `danger`, `info`, `neutral` and `accent` fall under it in `hearth-herb`, and `danger` and `neutral` in `ironblood-forge`, the weakest `danger` at 3.50:1.
    A `tone` or an `ink` is colour alone and is not announced, so the companion says the state it marks in text beside the tile.
  - The `ink` value `accent` is additive at `version` `1`: a Fabricate that predates it draws the tile as unset, and refuses nothing.
  - `text` is a string of one to three code points, or a finite number that writes as one to three, and it is unset by default.
    Each code point is a letter, a number, a punctuation mark or a symbol that draws, so a space, a control or format character such as a zero-width space or joiner, a combining mark, a variation selector, and the blank Hangul, Braille and other default-ignorable code points are outside the set.
    Code points are counted and not UTF-16 units: `😀` is one, a flag of two regional indicators is two, and an emoji sequence joined by a zero-width joiner or ending in a variation selector is outside the set.
    A tile with `text` draws it in the mono face at weight `500` and the rung's glyph size, centred in the tile, in place of `art` and `icon`.
    `text` outranks `art`, and no `alt` is then drawn.
    A `text` that is data but outside its set draws the tile as unset, with `art` or `icon`.
    As for every `data` key, the seam refuses a function and a value that is not plain data, such as a `Date` or a class instance, with a `TypeError`.
    The component never shortens `text`, so a four-code-point value draws the art or glyph and a count past `999` is the companion's to abbreviate.
    The tile clips what is wider than it, so the companion passes the rung's `glyph` with `text`: the default glyph size of `0.9rem` can clip three characters on a small rung.
    A numeral of up to three digits fits inside every rung at the rung's glyph size, measured in a monospace face.
  - The text draws in `--fab-text` on the untoned tile and in the `-text` token of its `tone` on a toned one, and `tint` and `ink` recolour the glyph alone and never reach it.
    The text is small text: `--fab-text` on `--fab-bg-3` clears 4.5:1 in every palette, the weakest 4.90:1 in `hearth-herb`, and a `tone`'s `-text` on its own ground clears 4.5:1 over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, the weakest 5.85:1 for `danger` in `hearth-herb`.
    Under a list row's selected fill, `--fab-surface-active`, the same holds on every page ground but `--fab-bg-2`, where `danger` in `hearth-herb` reads 4.39:1.
  - The text is hidden from assistive technology, as the glyph is, so a numbered tile carries no name and cannot be named in place, because `aria-label` and `role` are not published: the companion always says the number in text beside it, such as `Stage 3`, which it may hide visually where a visible duplicate is unwanted.
    Under forced colours the text draws in the system text colour on a ground of the system canvas colour, so a `tone` shows in neither.
    The tile declares no transition or animation, so reduced motion has nothing to change.
  - `text` is additive at `version` `1`: a Fabricate that predates it refuses it with `"text" is not a prop of Medallion`, which `describe(...).props` shows by leaving the key out.
  - The tile's corner follows its rung: `6` at `22` and `24`, `7` from `26` to `32`, `9` from `34` to `38` and `11` at `44`.
  - The rungs `24`, `28`, `32`, `34`, `36` and `44` are additive at `version` `1`: a Fabricate that predates one draws that size at its edge with the corner `9`, and refuses nothing.
  - A `size` off the ladder draws at its edge with the corner `9` and is not published.
  - The glyph is hidden from assistive technology, so a tile without art carries no name: the companion always draws the name as text beside it, and passes `alt: ''` when it sets `art`.
- **`FillBar`.**
  - `value` is 0–100, clamped.
  - `tone` is `success`, `warning`, `danger`, `info`, `accent` or `neutral`, or a tag name, `ember`, `butter`, `peach`, `verdant`, `mist`, `azure`, `lavender`, `rose`, `bone` or `slate`, and defaults to `success`.
    A tag name paints the `--fab-tag-*` token of the same name, and it is one of `Avatar`'s tint keys: `sage`, `aqua` and `mauve` are tint keys too and are not tones.
    Any other `tone` draws `neutral`, a token spelling, a raw colour or a different case included.
  - `color` is a `var(--fab-…)` colour token reference, which overrides `tone`.
  - `shares` is an array of `{ weight, tone? }`: two or more draw the fill as abutting shares, each `weight` over the sum of the weights wide, and the whole stack is `value` wide.
    A share's `tone` is one of the sixteen tones above, and it defaults to `success`; a tone outside them draws `neutral`.
    A share states its colour by `tone` alone, so a stack of more than sixteen contributors repeats a tone.
    A member of a share other than `weight` and `tone` is private, and Fabricate drops it from the copy it renders, so a `color` on a share paints nothing.
    The shares run left to right in every writing direction and abut with no gap, and no share takes a minimum width, so one narrower than a pixel may not be seen.
    A `weight` that is not a finite number above zero reads 0, a numeric string and `Infinity` included, and shares that all read 0 draw nothing.
    A `null` entry reads as `{}`, and one entry, none or a `shares` that is not an array draws the one fill from `tone` and `color`.
    Stacked, `tone` and `color` are not read and the bar carries no tone attribute.
    The shares are colour and width alone and are not announced, and neighbouring tones can sit under 3:1 against each other, so the companion states each share as text beside the bar.
    A Fabricate that predates the tag names refuses nothing and draws each `neutral`, and `describe` cannot tell the companion which one is running, so it states each share as text beside the bar on either; adding them is additive, and the entry stays at `version` 1.
    Each tag name reads against the bar's track no weaker than the weakest of the six tones does, in every palette, on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface`, `--fab-bg-2` and `--fab-surface-soft` over `--fab-bg-2`.
    That is not 3:1 everywhere, as the shipped tones are not either, so the colour never carries a share alone.
    Under 3:1 are `ember`, `azure` and `slate` in `foundry-native`, `ember` and `slate` in `ironblood-forge` and `slate` in `hearth-herb`, in `foundry-native` on `--fab-bg-2` as well as on a card, and the rest on a card.
    The bar draws no label, so no ink is paired with a tag name.
  - `origin` is `start` or `center`, and `start` when absent or any other value.
    `center` reads `value` as -100 to 100, clamped, and grows the fill from the midpoint of the track: to the right in `--fab-success-text` above zero, to the left in `--fab-danger-text` below it, and a fill of no width at zero.
    It runs left to right in every writing direction, as `shares` do, and `tone`, `color` and `shares` are not read, so the bar carries no tone attribute.
    A bipolar bar has no midpoint mark, and the success and danger inks are the pale text inks, so the companion states the signed reading as text beside it.
  - `neutralBand` is a number of zero or more on the same -100 to 100 scale, and `0` when absent; it is read while `origin` is `center` alone: a reading no further from zero than it, its edge included, draws in the `neutral` tone's ink, `--fab-text-subtle`, on its own side of the midpoint and as far as it reaches, and a reading beyond it draws in `--fab-success-text` or `--fab-danger-text` by its sign.
    So `neutralBand: 20` draws +10, +20 and -20 neutral and +21 and -21 by sign, and zero is neutral, a fill of no width, at any band.
    A `neutralBand` that is not a finite number of zero or more reads 0, a numeric string, `NaN`, `Infinity`, a negative number and `true` included, and 0 draws the bar by sign alone, as a bar with no band does; a band of 100 or more draws every reading neutral.
    The bar announces nothing and its inks never say good or bad: the neutral ink is weaker than the signed ones, under 3:1 against the `thin` track in `hearth-herb`, `ironblood-forge` and `starglass-arcana`, the weakest 2.1:1 in `hearth-herb`, and just under 3:1, at 2.96:1 and 2.97:1, against the default track on `--fab-bg-2` in `ironblood-forge` and `hearth-herb`, where the signed inks clear 3:1 on every track.
    So the companion states the signed reading and its band as text beside the bar, as "+10, neutral".
    Under forced colours a bar whose `neutralBand` is above 0 draws its fill in the system text colour, solid beyond the band and as a hollow 1px ring within it, so the band is told by shape and the sign by side, never by colour alone.
    A fill only a few pixels wide has no room for the ring: in Chromium a reading of +2 on a 240px track, a fill about 2.4px wide, paints as a solid 2px mark, where +3, about 3.6px wide, shows its ring, so a reading that close to zero is told from one beyond the band by its width alone, and the companion's text carries the reading.
    Naming `neutralBand` is additive, so the entry's `version` stays 1, and a Fabricate that predates it refuses it with `"neutralBand" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
  - `density` is `default`, `compact` or `thin`, an 8px, a 6px or a 4px track; any other value draws `default`.
    `thin` draws no border and paints the track `--fab-bg-3` on any ground, so the fill is the whole 4px.
    Under forced colours the user agent paints every background to the ground, so a fill is drawn solid in the system text colour instead, a single fill, a stack of shares and a centred fill alike, but for a banded bar's fill within its band, which is a hollow ring.
    A caller's `color` is not drawn there.
    A `thin` track keeps a 1px edge in the system text colour, drawn as an outline outside its own box, so its extent and midpoint stay visible and its fill keeps the whole 4px.
    A parent that clips its overflow clips that outline, so the edge there is the parent's own.
    A stack of shares is one solid fill there, so the companion states each share as text beside the bar.
    A bipolar bar draws no midpoint mark, in any mode: its fill always starts at the midpoint, so the side it grows to tells the sign without colour, and a reading of zero draws an empty track.
    Under forced colours a bipolar bar differs from a start-origin bar by the text beside it alone, because a reading of -100 draws the same pixels as a start-origin value of 50, so the companion states the signed reading as text.
    Against `--fab-bg-3` twenty of the 112 readings of the sixteen tones in the seven palettes are under 3:1, in `foundry-native`, `hearth-herb`, `ironblood-forge` and `starglass-arcana`, and none is under 1.8:1, so the colour never carries a reading alone.
    The weakest are `danger` and `slate` in `hearth-herb`, at 1.9:1.
  - It is decorative: it has no role and no name and reaches no assistive technology, so the companion states the reading as text beside it.
    A value that must be announced is a `Meter`.
- **`Meter`.**
  - `value` is read against `max`, which defaults to 100; a `max` of zero or less reads full.
  - `segments` is an array of `{ value?, tone?, color? }`, drawn in order as segments of the one fill; `tone` and `color` are each as `FillBar`'s, and an empty array draws `success`.
    Each entry but the last spans its `value`, a finite number of zero or more on the scale of `max`, and stops where the fill ends.
    Any other `value` reads 0, a numeric string and `Infinity` included, and a `null` entry reads as `{}`.
    The last entry spans the rest of the fill, and its `value` is not read.
    An entry that spans 1e-9 or less on the scale of `max` is not drawn, so the segments drawn make up the fill.
    That bound is absolute, so a `max` of 1e-9 or less reads every entry as nothing.
    A list that draws one segment or none draws one fill: in that segment's paint, or in the first entry's paint when none spans anything, at a reading of 0 or at a `max` of zero or less, which reads full.
    A segment's `tone` takes the tag names as `FillBar`'s does, and a name outside the tones draws `neutral`, as `segments: [{ value: 3, tone: 'ember' }, { tone: 'azure' }]`.
    A Fabricate that predates the tag names draws each `neutral`, and refuses nothing.
    `Meter` has no `tone` key of its own, and `"tone" is not a data attribute`: for one tone across the whole fill, the companion passes one entry, as `segments: [{ tone: 'accent' }]`.
    The segments run left to right in every writing direction and abut with no gap, and only the fill's two ends are rounded, so two neighbours of one paint read as one segment.
    No segment takes a minimum width, so one narrower than a pixel or than the fill's rounded end may not be seen.
    The segments are colour and width alone, are not announced, and neighbouring tones can sit under 3:1 against each other, so the companion always states each segment as text beside the meter and in `valueText`; the bar alone never carries the split.
    Under forced colours the segments draw as one solid fill, as `FillBar`'s shares do, so the split is told by that text alone.
    A `segments` that is not an array (`null`, an object, a string or a number) faults the mount, which is contained as any render fault is.
    Drawing a second or later entry and reading an entry's `value` are additive, and `Meter`'s `version` stays 1: before them a second or later entry was reserved and an entry's `value` was unnamed and so private, and a one-entry list draws as it did.
    `describe` cannot tell a companion whether the running Fabricate draws segments: one that predates them draws the whole fill in the first entry's paint and refuses nothing, so the text beside the meter carries the segments on either.
  - `valueText` is the reading, announced in place of the bare number.
  - The companion passes `valueText` whenever `max` is not 100 or the unit matters, because without it only the bare `value` is announced.
  - `label` is required and is the meter's name, drawn visually hidden.
  - It draws no figure; the visible reading is the companion's.
- **`BandedBar`.**
  - `rows` is required and is `{ id?, name, percent, fill? }[]`.
    `name` is required in every row, and `percent` is a whole number 0–100, printed as `<percent>%`.
  - One row is a meter named by its `name`, which is also its visible caption.
    Several are a histogram.
    None draws nothing.
  - `fill` is a `FillBar` tone, the ten tag names included, or a chance-ramp key, from certain to impossible: `guaranteed`, `common`, `uncommon`, `rare`, `very-rare`, `legendary` and `none` (the zero-chance step).
    Absent, the row takes the ramp's hue at its `percent` when `direction` is `ascending`, and the risk scale's when it is `descending`.
    A tag name paints as `FillBar`'s does, and a name outside every set draws `neutral`, as does a Fabricate that predates the tag names.
  - Every `id` is unique.
  - `direction` is `ascending` or `descending`.
  - `density` is `default` or `compact`; at `compact` a single row draws the histogram's band row.
  - In a histogram the bars are hidden from assistive technology and each row is read as its name and its percentage; the list carries no name, so the companion heads it with its own text.
- **`StatBox`.**
  - `value` is required and is the formatted figure.
  - `label` is required.
  - `icon` is optional Font Awesome classes.
  - `tone` is `default`, `info`, `success` or `danger`, and any other value draws `default`.
    `info` and `success` ink the figure alone, in `--fab-info-text` and `--fab-success-text`, which clear the 4.5:1 small-text floor on the box's own `--fab-bg-1` fill in every palette.
  - `layout` is `default` or `start`, a string, and defaults to `default`: `default` draws the centred serif figure over its label, and `start` draws the label over a start-aligned monospace figure.
    Any other value draws `default`.
  - `frame` is `box` or `none`, a string, and defaults to `box`: `none` draws the figure over its label with no border, ground, corner or padding, for a card that already frames it, and it keeps the layout, every tone's ink and the note, and the `danger` tone inks without its box.
    Any other value draws `box`.
  - `note` is optional text, final display text, drawn after the figure and label in either layout, wrapping at the box's width and never clipped; an empty `note` draws nothing.
    In the `danger` tone the note takes the danger ink and the label the secondary ink, because the muted ink falls under 4.5:1 on the danger fill over `--fab-bg-2` in four palettes; a companion inks its own small text on a danger fill `--fab-text-secondary` for the same reason.
  - A Fabricate that predates `layout`, `frame` or `note` refuses it with `"<key>" is not a data attribute`, which `describe('StatBox').props` shows; adding either is additive, and the entry stays at `version` 1.
  - The `tone` `success` is additive at `version` 1: a Fabricate that predates it draws the figure in the `default` ink, and refuses nothing.
  - The glyph is hidden from assistive technology and the tone is colour alone, so `label` must say what the figure is and what a `danger`, `info` or `success` tone means.
  - The box has no role and adds no accessible name, and the label is not a heading.
    A screen reader reads its text in the order it is drawn: the figure then the label at `default`, the label then the figure at `start`, and the note last in both.
    The companion passes a `label` that reads sensibly before the figure and after it, and a `note` that adds to them and never repeats either.
  - `children` is a content slot whose element is a `<div>`; the box draws the content slot's children after the figure and label and before the note, in either layout, in a column it spaces, as wide as the box's content and `--fab-space-2` below them.
    It is for the figure's own picture, as a published `FillBar` at `density` `thin`, the 4px track of a progress tile: the bar has no role and no name, so a screen reader still reads the box's text once, the figure and the label in their layout's order and the note last, and leaves the bar to the figure.
    A `Meter` there has a name and a value of its own, so it would announce the figure a second time; the companion never mounts one in the slot beside a figure.
    Content there inherits the box's alignment, centred at `default` and from the start at `start`, and the target's ink, so the companion states the ink of any text it draws there, and on the danger fill inks small text `--fab-text-secondary`.
    The box draws nothing focusable and the slot holds no control, because a number a user can change is a `Stepper`, never a stat box.
    The box never moves its content slot while it is requested, and an `update` that changes `layout`, `tone` or `note` keeps the slot in place.
  - A Fabricate that predates `children` refuses it with `"children" is not a data attribute`, which `describe('StatBox').props` shows; adding it is additive, and the entry stays at `version` 1.
- **`InfoStrip`.**
  - `label` is required and is the kicker, which names the group.
  - `facts` is required and is `{ icon?, label?, value, prose? }[]`: `icon` is Font Awesome classes for a decorative glyph hidden from assistive technology, `label` and `value` are final display text, and a fact whose meaning rests on its glyph needs a `label`.
    `prose` is `true` alone for a value that is a name or a sentence rather than a figure, and sets it in body type.
  - A fact takes no `props` member: it is a stripped member, dropped and never written (see the publishable subset).
  - `badge` is `{ label, tone }` or `null`, with `tone` one of `positive`, `warning`, `danger`, `info`, `neutral` and `accent`.
  - `frame` is optional, `box` (the default) or `none`: `none` draws no border, ground, corner or padding and does not draw `label`, which still names the group.
- **Tones.**
  Each component's tone set is its own and the sets are not interchangeable: `InfoStrip`'s badge says `positive` where `FillBar` and `Medallion` say `success`.
- **Colour.**
  Colour is never the only carrier of a state: wherever a companion passes a `tone`, `tint`, `ink`, `fill` or `color`, it says the same thing in text beside the component.
- **Private and undocumented:** a fact's `props` member, a stripped member that Fabricate drops from the copy it renders and never writes, so an `InfoStrip` fact takes none.
  A `size` off its ladder.
  `Medallion`'s own default size.
  A `color` that is not a token reference.
  The `hazard-mid` fill.
  A `tint` written with its `--fab-tag-` prefix.
- **Wrong-typed collections.**
  A collection of the wrong type (`rows: null`) is a contained fault, reported under the entry's name.
  It is not a refusal.

### Kicker, Chip, Rail, InspectorCard, EmptyState and Notice

Each group states the accepted values of every key that entry publishes.

- **`Kicker`.**
  - It is the component the design system calls a kicker: the small upper-case label that heads a block.
  - `children` is required and is the label, final display text; the component draws it in upper case.
  - `as` is `p`, `span` or `h3`, and defaults to `p`.
    An `update` that changes `as` replaces the kicker's root element; the mount, its handle and its claim on `target` are unchanged.
  - `tone` is `default` or `accent`.
  - `size` is `''`, `'8'` or `'9'`, a string, and defaults to `''`: `''` draws the 8.5px label, and `'8'` and `'9'` the 8px and 9px labels, at `0.11em` and `0.12em` tracking against the default's `0.11em`; what it draws for any other value is private.
    The 8px label is the smallest type Fabricate draws: keep it to a few words, and never let it alone carry a state or an instruction a user must act on.
    The size changes the type and never the ink, so the contrast figures below hold at every size.
    A Fabricate that predates `size` refuses it with `"size" is not a data attribute`, and `describe('Kicker').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `for` is the `id` of a labelable control the companion draws, a non-blank string, and has no default: set, it draws the kicker as a `<label for>` in the kicker's type, whatever `as` says, so the caption names the control.
    Any other value, `''`, a blank string, a number or `true` among them, draws the `as` host with no `for`, and `as` is not read while `for` is a non-blank string.
    The `id` is the companion's: Fabricate draws no `id` and reads none of its own, so the companion keeps its `id` unique in the document, and a `for` that matches no labelable control names nothing and throws nothing.
    A label names an `<input>` that is not hidden, a `<select>`, a `<textarea>`, a `<button>`, a `<meter>`, an `<output>` or a `<progress>` the companion draws, and it cannot point at one of Fabricate's published controls, which take no `id` and are named by their own `ariaLabel`.
    The label's text is the control's accessible name.
    A click on the caption does what a click on any `<label for>` does: it focuses a text input, a number input, a textarea or a select, and it activates a checkbox, a radio, a button input or a `<button>`, which toggles or presses it.
    So the companion does not point a caption at a control that a stray click on the caption must not fire.
    A control that carries its own `aria-labelledby` or `aria-label` takes that name instead, so the companion keeps the visible caption in it: an `aria-label` contains the caption's text, which is the label-in-name rule.
    Drawn as a label it is an inline mark like `span`, so the companion gives its `target` `display: flex`.
    A Fabricate that predates `for` refuses it with `"for" is not a data attribute`, so the companion checks `describe('Kicker').props.for` before it passes it and names the control with `aria-labelledby` where it is absent.
    Adding `for` is additive, and the entry stays at `version` 1.
  - Its text is its whole name, which Chromium's accessibility tree states in upper case, as the kicker draws it, whichever host it is, so the companion passes sentence case and never an upper-case literal.
    `h3` makes it a level-3 heading, so the companion passes it only where the kicker heads the content beneath it.
    It takes no `id`: to name a control or group with it, the companion puts the `id` on `target` and points `aria-labelledby` there.
    `accent` is colour alone and says nothing.
  - It clears the 4.5:1 small-text floor on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and not on `--fab-bg-3` or a light fill over `--fab-bg-2`, so the companion draws it on those four grounds.
- **`Chip`.**
  - `children` is required and is the chip's label, final display text, except in the icon-only chip `ariaLabel` describes.
  - `tone` is `positive`, `warning`, `danger`, `info`, `neutral` or `accent`; absent, the chip is drawn in the default ink.
    This is `InfoStrip`'s badge set.
    The seam withholds every other tone the component draws, `muted` and `subtle` among them, so such a `tone` draws as none, as an unknown value does; a Fabricate that predates this draws them as its private tones.
    `neutral` is the recessive tone and clears 4.5:1 on `--fab-bg-0`, `--fab-bg-1` and `--fab-surface` only.
  - `density` is `default` or `list`; this is the chip's own set, not `FillBar`'s.
    At `list` the label is one line and is never wrapped or clipped, so a label wider than `target` overflows the chip: the companion keeps a `list` label short or sets `truncate`.
    At `default` a long label wraps inside the chip.
  - `emphasis` is `outlined`, `bare`, `solid`, `dashed` or `plain`; absent, the chip is drawn in its tone's own fill.
    It is a second axis beside `tone`: `outlined` keeps the tone's edge and ink on `--fab-bg-1`, `bare` draws no edge and a smaller glyph and keeps the tone's fill, `solid` draws an opaque ground for a chip read over artwork, in the tone's colour where the tone has one, `dashed` dashes the tone's edge, for a locked or provisional chip, and `plain` draws the tone's ink alone, with no visible edge and no fill, for a state word read on the ground beneath it.
    A `plain` chip stands the height of the filled chip at each density, 18.4px for one line at `list`, because its edge is transparent rather than gone, and its label in the default ink or in any published `tone`'s ink, `neutral` included, clears 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, so the companion mounts it on one of those grounds, never on a tinted fill.
    `plain` and `dashed` are alternatives, so a plain chip has no edge to dash; beside `struck` a plain chip keeps the label's line-through and draws neither the dashed edge nor the fill `struck` adds, and the line-through alone says the value is switched off.
    `dashed` is drawn and never announced, and the edge stays dashed under forced colors, so the label or `ariaLabel` says the state, as a lock glyph beside `Locked until the harvest` does.
    On the default tone the dashed edge is `--fab-border`, 1.46 to 1.78:1 against the four grounds across the palettes, so it is decoration; and `struck` dashes the edge too, so an icon-only `struck` chip and an icon-only `dashed` one look alike.
    The figures stated for `neutral` hold for a chip with no `emphasis`; the companion measures the combination it draws.
    What the chip draws for a value outside the set is private; today that is the default chip.
  - `icon` is optional Font Awesome classes for a leading glyph, hidden from assistive technology; absent, no glyph is drawn.
    The glyph is never the chip's name, so a chip whose meaning rests on it carries that meaning in its label.
  - `ariaLabel` is optional final display text, the chip's accessible name; a blank string or any other value draws no name.
    Beside a label the label is hidden from assistive technology and `ariaLabel` is drawn beside it as visually hidden text, so the chip keeps no role and a reader hears the name once, as inline text, with no image role; so a companion never puts a control or other interactive content in a named chip's label.
    The name must contain the label's words as one run of whole words, as `Button`'s `ariaLabel` must, and a `mount` or `update` whose non-blank `ariaLabel` does not contain `children` is refused with `"ariaLabel" must contain the text of "children" ("<label>" is not in "<name>")` (M22); the companion uses it for a short label whose meaning needs more words, as `3` named `3 days waiting`.
    With `icon` and `ariaLabel` both non-blank, `children` may be absent, `''` or white space alone, which draws the icon-only chip: the glyph alone on a square, 20px at `default` and 15px at `list`, `role="img"` under `ariaLabel` with the glyph hidden from assistive technology, and `ariaLabel` written as its `data-tooltip-text`, which Foundry shows on pointer hover only; a rest `data-tooltip-text` the companion passes replaces that.
    An empty `children` with neither key is M9, `Chip requires a non-empty "children"`, as before, and with one of them is M9's waiver fault, `Chip requires a non-blank "<key>" when "children" is empty`, naming the missing `icon` or `ariaLabel`; a string of white space alone, or a value that is no string, counts as missing, and a `children` of white space alone without both keys is refused as an empty one (M9).
    The icon-only chip is no control: it takes no focus and offers no target, so the 24px pointer-target floor (WCAG 2.2 success criterion 2.5.8) does not apply, and its tooltip opens on pointer hover only, so a keyboard or touch user never sees it: the companion states the state in visible text in the row or detail the chip sits in, never in the glyph and its tooltip alone.
    Its glyph clears 3:1 against its fill over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` under every published `tone` and none, in every palette, with no `emphasis`, `dashed` or `bare`, which share that paint, and on the `outlined` and `solid` grounds; its tone is colour alone, drawn alike under forced colors: the companion passes a glyph that differs for each state, as a check, a cross and a question mark, and says the state in `ariaLabel`.
    In Chromium's own accessibility tree the icon-only chip is an `image` named by `ariaLabel` with nothing beneath it, and a named labelled chip has no image role and holds the name as its one text, the label ignored.
    Playwright's accessibility snapshot reads them as `img "<name>"` and as the name's text.
    No screen reader was tested.
    `describe('Chip').props.children` stays `{ kind: 'text', required: true }`, and a `describe` that names `ariaLabel` is from a Fabricate that draws the icon-only chip and `dashed`: one that predates them refuses `ariaLabel` (M13) and an empty `children` (M9), and draws `dashed` as the default chip, so a companion reads `describe('Chip').props.ariaLabel` before it passes any of them; adding them is additive, and the entry stays at `version` 1.
  - `mono` is `true` or `false`; `true` sets the label in the monospace face with tabular figures, so columns of counts, DCs and quantities line up.
  - `struck` is `true` or `false`; `true` draws the label struck through on a dashed-edged chip, for a value switched off in the scope being read, `bare` draws no edge, and `plain` draws neither the edge nor the fill.
    It is drawn and never announced, so the label says the state.
  - `truncate` is `true` or `false`; `true` keeps the label to one line and ends it in an ellipsis where `target` is too narrow, at any `density`, keeping the `icon` glyph whole.
    The ellipsis is drawn only: the label stays whole in the chip's text and so in its name, and the colour, `mono`, `struck` and `icon` are drawn as without it; only the corner changes, to a pill (`border-radius: 999px`).
    A reader who needs the clipped text passes the full label as `data-tooltip-text`, which opens on pointer hover only, so it never carries what the label does not.
    The chip ends at the width `target` has, so a `target` that is a flex item of the companion's row needs `min-width: 0` and a `flex-shrink` above 0, or the row overflows instead of the label ending in an ellipsis.
  - Fabricate coerces none of `mono`, `struck` and `truncate` to a boolean, so only `true` and `false` are in the contract: the string `'false'` draws the class.
  - It is a statement, never a control: it takes no focus, and but for the icon-only chip it has no role and its label, or its `ariaLabel` in the label's place, is read as inline text.
    `tone` is colour alone, so the label says the state.
    A label changed through `update` is not announced; a live region is the companion's.
- **`Rail`.**
  - It is one section of an inspector column.
  - `label` is optional final display text, drawn as the section's kicker in upper case.
    With it the section is a `group` named by it; without it, an unnamed `<section>`, never a landmark.
    The companion passes sentence case.
  - `children` is a content slot whose element is a `<div>`; the rail draws the content slot's children in a column it spaces, the first a little further below the label.
    A child that draws nothing still takes its gap, so the companion removes or hides an empty one.
    The rail draws no box, fill or padding.
  - The label takes `Kicker`'s ink, size, weight and tracking, so the same four grounds apply; it inherits `target`'s face and line height, which a `Kicker` states for itself.
    It is not a heading.
  - The rail never moves its content slot while it is requested.
- **`InspectorCard`.**
  - It is the bordered card shell, the design system's card, under an optional head.
  - `children` is a content slot whose element is a `<div>`; the card draws the content slot's children in a column it spaces, inside its own padding, so the companion adds neither.
  - Its fill is `--fab-bg-2` and it states no ink or type, so its content is on that ground and inherits from `target`: a `Kicker` and a `Rail` label clear 4.5:1 there, and a `neutral` `Chip` does not.
  - It is drawn the same in the Manager, the player window, a Fabricate dialog and, under the standalone style root, a companion's own window or dialog.
  - It is an unnamed `<section>` with no role; the companion heads it with `title`, or heads its content itself, for example with a `Kicker`, as `h3` where it heads the whole card.
  - `title` is optional final display text, the card's title, drawn as a heading at `headingLevel` in the serif face at the top of the card, above the content slot's children; `''` or absence draws no head.
    The companion passes the level that fits its outline under the heading the card sits beneath; where none fits, it passes no `title` and heads the card itself in the content slot.
    The head is drawn only while `title` is given, so `note`, `leading` and `trailing` draw nothing without it; a `title` of white space alone still draws the head, with a blank heading, so the companion passes none instead.
  - `headingLevel` is a whole number from `1` to `6`, the level the title's heading is drawn at, defaulting to `3`; any other value, a string such as `'2'` included, draws level 3, and nothing is coerced.
    Every level draws the same type, figures and ink, so a card under a detail's level-1 title passes `2` and is drawn exactly as at level 3; only the outline a screen reader walks changes.
    A Fabricate that predates it refuses it with `"headingLevel" is not a data attribute`, and `describe('InspectorCard').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `titleId` is the title heading's own `id`, a non-blank string, so a control or group of the companion's can point `aria-labelledby` at the title; any other value writes no `id` of the companion's, and it draws nothing without a `title`.
    The `id` is the companion's, so it keeps it unique in the document; a filled card's body is then named by it, and an `update` that drops it returns the heading to the card's own naming.
    A Fabricate that predates it refuses it with `"titleId" is not a data attribute`; adding it is additive, and the entry stays at `version` 1.
  - `note` is optional final display text, a line under the title in a smaller ink, which wraps; `''` or absence draws none.
  - `leading` is a content slot whose element is a `<span>`, drawn before the heading at the top of the head, for its tile: the companion mounts a published `Medallion` there, at `size` `34` for the design system's head tile, or an `Avatar`.
    On a toned card, the companion gives the `Medallion` the same `tone`, so the tile is a second cue beside the edge.
  - `chips` is a content slot whose element is a `<span>`, drawn beside the title on its line, for chips that say what the card is, such as a published `Chip` for a party's standing.
    Where the title and the chips do not fit on one line, the chips wrap beneath the title and wrap among themselves, and they never shorten the title, which keeps its width and wraps only at the head's own.
    The chips sit after the heading in the DOM and outside it, so they are read after the title and never join its name; like `note`, they draw nothing without a `title`.
  - `trailing` is a content slot whose element is a `<span>`, drawn after the heading at the far edge of the head, for controls that act on the whole card, such as a published `Button` or `IconButton`.
    The head spaces each slot's children by `gap` and centres them on one line; where the head is too narrow to keep the leading slot and the heading 8rem wide together beside the trailing slot, the trailing slot drops beneath them, still at the far edge, the inline end, and the heading never leaves the leading slot's side.
    The trailing slot wraps its own children and never grows past the head's width, so several controls there wrap among themselves inside the card.
    The leading slot, the heading and the trailing slot are in that order in the DOM, so a screen reader and the Tab key reach a control drawn in the trailing slot after the title and the note, and before the content slot.
    The card never moves a head slot while the head is drawn; an `update` that drops `title` removes the head with the slots and what the companion drew in them, which may hold focus, so the companion moves focus first, and an `update` that gives `title` again draws the same slot elements, with what the companion drew in them.
  - `tone` is `warning`, `success`, `accent`, `info` or `danger`; absent, or any other value, `neutral` among them, draws no tone, and nothing is coerced.
    `danger` is for work that has passed its deadline or failed; it is additive at `version` 1, and a Fabricate that predates it draws the card untoned and refuses nothing.
    It draws the card's edge in the tone's border colour on the tone's translucent soft fill, in place of `--fab-bg-2`, so the card is tinted over whatever ground is behind it; under forced colours, where the reader's palette repaints every edge alike, a toned card also draws a second 1px edge inset in its padding.
    Colour is never the only carrier of the state: every tone's edge falls short of 3:1 against each of `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in at least one palette, so the companion says the state in words, in `title`, `note` or its content, as "Over the limit" or "Ready to finish".
    The title's `--fab-text` ink clears 4.5:1 on every tone's fill over those four grounds in every palette, and not over `--fab-bg-3`; the note inks `--fab-text-muted` on an untoned card and `--fab-text-secondary` on a toned one, and clears 4.5:1 on the same fills over the same grounds.
    The companion's content in the slot keeps `target`'s ink: `--fab-text-muted` falls short of 4.5:1 on a toned fill over `--fab-bg-1` and `--fab-surface` in one palette at every tone but `danger`, over `--fab-bg-0` in one at every tone but `success` and `danger`, and over `--fab-bg-2` in four to six, so the companion inks small text it draws in a toned card `--fab-text` or `--fab-text-secondary`.
    A published `Button`'s keyboard ring clears 3:1 on every tone's fill over the four grounds.
  - `fill` is `false` by default, and `true` makes the card take the height of the box `target` sits in, which must have one.
    Only `true` fills, so a string, a number, `null` and every other value draw the card at its content height, and nothing is coerced.
    A filled card draws the content slot's children in a body that scrolls under the head, with the same column and spacing.
    The body is a Tab stop only while it overflows, and stays one while it holds focus.
    While it is a stop the body is a region named by the title, with Fabricate's focus ring drawn around it on all four sides.
  - `ariaLabel` is final display text naming a card that has no visible `title`, so the card is a region a screen reader can reach by name.
    A `title` always wins: with one, `ariaLabel` is ignored and the heading stays the card's only name, so it never overrides a visible title.
    A blank or non-string `ariaLabel` gives the card no name, so pass one whenever you pass no `title` and the card holds a landmark's worth of content.
  - `bodyLabel` is final display text naming a filled card's scrolling body while it is a stop and the card has no `title`.
    A blank or non-string `bodyLabel` gives the body no name, and then it is no region.
  - `footer` is a content slot whose element is a `<div>`, drawn after the body and pinned to the card's bottom edge under a 1px rule, for the action that closes the card.
    The footer keeps its own height, and its children sit at the inline end and wrap among themselves.
    With `false`, `undefined` or absence no host exists, and a string, a number or a function is refused as `"footer" is a slot and takes true or false`.
    A malformed `footer` is refused because a slot must be a boolean for the seam to draw its host.
    A malformed `fill` is ignored because an unknown height request has a safe reading, the content height.
  - With neither `fill` nor `footer` the card is drawn as it always was, and with a `footer` alone the footer follows the body at the card's content height.
  - `divided` is `true` or `false` and defaults to `false`.
    Only the literal `true` draws a 1px rule in the border colour between the elements the companion draws in the content slot, with the same space above and below it and no rule before the first element or after the last.
    It works on whatever elements are there: one element, an empty slot, and a first element that is `hidden` draw no rule where there is nothing to divide, and a child hidden with the `hidden` attribute is passed over.
    The rule stays drawn under forced colours, in the system text colour.
    Any other value, `'true'` and `1` included, draws the children directly in the card as before, and nothing is coerced.
  - `flush` is `true` or `false` and defaults to `false`.
    Only the literal `true` draws the card with no padding, so content in the content slot runs to the card's edges, as a list's card does with a divided `LogList`; any other value, `'true'` and `1` included, draws the padded card, and nothing is coerced.
    A flush card's head keeps the card's inset, and with a body, under `fill` or a `footer`, the head, the body and the footer meet with no gap; a filled flush body that is a Tab stop draws its focus ring inside its own edge, as the card has no padding to hold it.
    A flush card's footer keeps its 1px rule across the card's whole width and insets what the companion draws in it, except where it holds a compact `Pagination` at its `edge`: then the pager runs the card's full width at its foot and draws the one rule and its own inset, at the divided list's row inset, and the footer adds neither.
    A list's card is `fill` and `flush` with a divided `LogList` in the content slot and an `edge` pager in the footer: the rows run to the edges and scroll between the head and the pager, and a short page leaves the pager at the foot.
  - A Fabricate that predates `flush` refuses it with `"flush" is not a data attribute`, and `describe('InspectorCard').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - A Fabricate that predates `tone`, `title`, `note`, `leading`, `trailing`, `fill` and `footer` refuses each with `"<key>" is not a data attribute`, and `describe('InspectorCard').props` shows whether the running one publishes them.
    Adding them is additive, and the entry stays at `version` 1.
  - A card is never nested in a card: the design system has two container levels, and the second is the published `Well`, which the companion mounts in the card's content slot.
  - The card never moves its content slot while it is requested.
- **`EmptyState`.**
  - It is the design system's empty state (`<Empty>` in the library): a dashed panel that says what is absent and holds the way out.
  - `title` is optional final display text, the short statement of what is absent, drawn as a level-3 heading.
    The companion passes it only where a level-3 heading fits its outline: under a heading for the region the panel sits in, and not inside a card or rail the companion has itself headed at level 3.
    Where no level-3 heading fits, the companion draws its own heading above the panel and passes `hint` alone.
  - `hint` is optional final display text, the sentence beneath the title.
    The companion passes a title, a hint or both; with neither the panel is an empty box.
  - `icon` is optional Font Awesome classes for a glyph tile above the title, hidden from assistive technology; absent, no tile is drawn.
  - `compact` is `true` or `false`: `true` draws a smaller glyph tile and tighter padding, for a sidebar or a popover.
  - `inline` is `true` or `false`: `true` draws the panel as one line, a row whose glyph is released from its tile and sits beside the sentence, for a line directly above a control.
  - `note` is `true` or `false`: `true` releases the panel itself, with no dashed edge, corner, fill or tile, as one quiet line at a popover's own type scale reading from the left, for the inside of a popover the companion has drawn.
    Where more than one is `true`, `inline` overrides what `compact` sets and `note` overrides what `inline` sets, and what the later does not set stands: with `inline` and `note` the panel is released and its stack stays a row.
    Each composes with `filtered`, which adds the muted ink.
  - `fill` is `true` or `false`: `true` stretches the panel to the full width and height of `target`, which must have a height of its own, and centres its content in it, for an empty state that takes the whole of a column.
    The variant you chose keeps its appearance, and an empty message in a column that has no height of its own draws at its content's height.
    The content slot's children sit beside the hint under `inline`, and read from the left under `note`, so they are not centred there.
    Fabricate coerces none of `compact`, `inline`, `note` and `fill` to a boolean, so only `true` and `false` are in the contract: the string `'false'` draws the class.
  - `filtered` is `true` or `false`: `true` draws the plain panel, in the muted ink, with no tile or title, for filters that match nothing, which is not an absence of content, and the companion passes `hint` alone with it.
    The hint is plain text, so a search term in it takes no emphasis.
  - `children` is a content slot whose element is a `<div>`; the panel draws the content slot's children under the hint, in the column it spaces.
    It is the way out of the dead end, a control or a link; what is drawn there is the companion's own, and a control drawn there is named by the companion.
    Content there inherits the panel's quiet ink and its alignment, centred or from the left under `inline` and `note`, not `target`'s, so the companion states the ink of any text it draws there.
  - It has no role and no name and is not a live region: when a list empties in answer to an action, the announcement is the companion's.
  - It draws no fill, so it sits on `target`'s ground.
    The title inks `--fab-text`, which clears the 4.5:1 small-text floor on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface`, `--fab-bg-2`, `--fab-surface-soft` over `--fab-bg-2` and `--fab-bg-3` in every palette.
    The hint inks `--fab-text-muted` on every variant, which clears the 4.5:1 small-text floor on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface`, `--fab-bg-2` and `--fab-surface-soft` over `--fab-bg-2` in every palette.
  - The title states its own serif face, and the hint inherits `target`'s.
    Under `note` the title drops the serif face and inks `--fab-text-muted` as the hint does, which clears the same floor on the same grounds, since `note` draws no fill.
  - The panel never moves its content slot while it is requested.
- **`Notice`.**
  - It is the design system's notice: what just happened or is wrong right now, which goes away.
    It is not a standing statement: a rule that is always true is not a notice.
    It is not a Foundry notification: the companion draws it in its own element, and `ui.notifications` knows nothing of it.
  - `title` is required and is the sentence that names what happened, final display text.
  - `detail` is optional final display text, a second line that says what to do next.
  - `tone` is `danger`, `warning`, `info`, `success` or `accent`, and defaults to `danger`; any other value draws `danger`.
    It repaints the edge, the fill, the glyph and the title; the glyph is hidden from assistive technology, `danger` and `warning` share one and `info` and `accent` share another, so the title says the state.
    `accent` was the notice's own tone before it was published, so a Fabricate that predates its publication draws it too; it is additive at `version` 1.
  - `icon` is optional Font Awesome classes for the leading glyph, which is hidden from assistive technology; absent, the tone's own glyph is drawn.
  - `action` is optional and is `{ label, ariaLabel, disabled, disabledReason }`, drawing one button after the text; `label` is final display text and, without `ariaLabel`, the button's whole accessible name.
    An `action` with no non-blank string `label`, or with no function to call (`onAction`, or its own `onClick` in a Fabricate caller), draws no button.
    The companion passes no other member: one this line does not state is private, and a function in it is M10.
    `ariaLabel` is optional final display text that replaces the button's name and MUST contain the visible `label`, and a blank or non-string value leaves the label as the name.
    `disabled` `true`, the boolean alone, draws the button unavailable as `Button`'s `unavailable` does: still focusable and in the tab order, marked `aria-disabled`, and a press calls nothing.
    `disabledReason` is optional final display text, used only while `disabled` is `true`, that describes the button to assistive technology and shows as its tooltip, on hover and on keyboard focus.
  - `onAction` is an optional callback, called with no argument each time the action button is pressed.
  - `secondAction` is optional and is `{ label, ariaLabel, disabled, disabledReason }`, as `action` is, each member read as `action`'s, drawing a second button of the same shape before the action, so the action keeps the trailing edge; it is drawn under the same rule, a non-blank string `label` and a function to call.
    As with `action`, the companion passes no other member, and a function in it is M10.
  - `onSecondAction` is an optional callback, called with no argument each time the second button is pressed.
  - With both drawn the two buttons are held together, and where the notice is too narrow they drop beneath the text as one; where it is too narrow for both on one line, the action wraps under the second, still at the trailing edge.
    Beside a second action the action is the main act and takes the primary `Button`'s filled `--fab-success` face, in `--fab-on-success` ink, and the second stays plain, so the companion passes the main act of a decision as `action` and the other way out as `secondAction`, such as Approve and Return it, each `label` saying what it does; a notice with one action draws it plain, as before.
  - The label is one line, never wrapped or clipped: where the notice is too narrow to hold it beside the text the button drops beneath, and a label wider than `target` overflows the notice, so the companion keeps it short.
  - The button is drawn the same at every tone and takes no tone of its own, so a destructive action says so in `label`.
    `danger` reports what is wrong and stops the reader's work; a notice that offers a retry or a resume passes `warning`.
  - The button has no busy state, and `onAction` is called on every press of an available button, a held Enter key included.
    The companion ignores a press it is still handling and, where the wait is perceptible, says so with an `update` to `label`.
  - Where several notices are shown at once, each `label` says what its action acts on, because the label is the button's whole name and nothing describes it unless the companion passes `ariaLabel`.
  - It is a live region, `role="status"` with `aria-live="polite"`: a change to its text is announced, and most screen readers also announce one mounted with its text, though some do not, so a notice the reader must not miss also says it in `title`.
    An `update` that changes none of its text announces nothing.
    The companion mounts it when the thing happens and destroys it when it no longer holds, never as standing text.
    Every mount is a new announcement, so when the companion's content is drawn again with nothing new to report (a navigation provider's `mount` called again, a DialogV2 or Handlebars re-render), it keeps the notice through `update` where its `target` survives and does not mount an unchanged one again.
    It moves no focus, and takes none except on its action button and its dismiss control; where the act that caused it also moves focus, the companion moves focus first and mounts the notice after, because a focus change cancels polite speech.
    Several may be shown at once, stacked; Fabricate arbitrates nothing between them, and only an `assertive` notice interrupts.
    Foundry announces nothing of its own, so nothing else speaks for a notice, and one in a minimised window or behind a modal dialog is not announced.
  - `assertive` is `true` or `false` and defaults to `false`: `true` at the `danger` tone, the default and what a tone outside the set draws, draws the notice as `role="alert"` with no `aria-live` of its own, for a fault that stops the reader's work, such as a region of the companion's that could not be drawn.
    It has no effect at any other tone, and only the boolean `true` counts: `'true'`, `1` and every other value draw the polite status, and none is refused.
    The companion never passes it for a routine message, a confirmation or a warning the reader can work around: an alert interrupts whatever the screen reader is saying, and a page that raises alerts for routine news teaches the reader to ignore them.
    The role is read once, when the notice is mounted: an `update` that changes `assertive` or `tone` repaints the notice and keeps the role it was mounted with, because a role changed on an element already in the page is announced unreliably; to change whether a notice interrupts, the companion destroys it and mounts a new one, which is a new announcement.
    Fabricate inserts an alert already holding its text, in one change to the page, and most screen readers announce an element that appears with `role="alert"` at once, interrupting what they are reading; whether and how each does is the screen reader's, so the companion also says the fault where the reader will look for it.
    While it stays mounted, an `update` that changes its text is expected to be announced as an alert too, and an alert is read whole, so most screen readers are expected to read the whole notice again, its action's label included, on any change to its text: the companion changes its text only when the fault itself changes.
    The companion never shows two `assertive` notices at once: Fabricate arbitrates nothing between them, and a second alert interrupts the first, so where a second fault arrives the companion updates the one it has or destroys it before it mounts the next.
  - A Fabricate that predates `assertive` refuses it with `"assertive" is not a data attribute`, and `describe('Notice').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - A Fabricate that predates `secondAction` refuses it with `"secondAction" is not a data attribute` and `onSecondAction` with `"onSecondAction" is not a data attribute`, and `describe('Notice').props` shows whether the running one publishes them; adding them is additive, and the entry stays at `version` 1.
  - Fabricate removes no notice on a timer, and a companion that does gives a notice that carries an action no time limit.
  - The button's label is part of the live region: an `update` that changes it is announced, by some screen readers together with the whole notice, so the companion changes it only to report a change of state.
  - An `update` that keeps `action` and `onAction` keeps the same button, so focus stays on it, an update that adds or removes `secondAction` or that changes `disabled` included.
    An `update` that omits `action` or `onAction`, and `destroy`, remove a button that may hold focus, so where it does the companion moves focus first, as `### Interactive components` states.
    The action button is the first `button` inside `target`, after the second action's where that is drawn, and the dismiss control the last, so `target.querySelector('button')` reaches the first button drawn and the last of `target.querySelectorAll('button')` the dismissal.
    In a host that replaces its content on render (DialogV2, a Handlebars part) the action button is a new element after every render: the companion notes in `_preRender` whether focus was inside `target` and, after mounting again in `_onRender`, focuses the action button.
    The keyboard ring is the accent, 2px outside each button and inside the notice's own padding, and clears 3:1 against the notice's fill on the four grounds the label clears.
  - `dismissable` is optional, `true` or `false`, and draws a dismiss control after the action.
    `dismissLabel` is required while `dismissable` is truthy; it names the control and says what is dismissed, and is never white space alone.
  - `onDismiss` is required while `dismissable` is truthy, and is called with no argument, once, when the control is pressed by pointer, Enter or Space, while it still holds focus.
    Escape dismisses nothing.
  - The control's face is the xmark glyph alone; no tooltip shows its name.
  - Dismissal is final for the mount.
    In `onDismiss` the companion moves focus to the destination "Fabricate moves no focus" orders, starting at the next control, since the press leads nowhere, and then calls `destroy`.
    Removing the focused dismiss button drops focus to `body`, where Foundry's Escape closes every open window; `onDismiss` must move focus to a control before it returns.
    An `update` after dismissal is validated, returns `true` and draws nothing.
    Until `destroy`, `target` still holds the mount, so a `mount` into it throws M5.
    A notice is shown again only by a new `mount`, which is a new announcement.
    An `update` that clears `dismissable` removes a control that may hold focus, so the companion moves focus first.
  - The dismiss glyph clears 3:1 against its tile at every tone, at rest and under the pointer, on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and not on `--fab-bg-3`.
    Its least contrast across the seven palettes and five tones is 5.81:1 at rest and 6.94:1 under the pointer on `--fab-bg-0`, 5.36:1 and 6.42:1 on `--fab-bg-1` and `--fab-surface`, 4.53:1 and 5.87:1 on `--fab-bg-2`, and 2.55:1 and 3.39:1 on `--fab-bg-3`.
  - The title clears the 4.5:1 small-text floor at every tone on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and not on `--fab-bg-3`.
    The detail is the secondary ink over the tone's fill, and clears that floor at every tone on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`.
  - The action button's label clears the 4.5:1 small-text floor at every tone, at rest and under the pointer, on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and not on `--fab-bg-3` or on a tinted fill over any of them, so the companion never mounts a notice with an action inside a tinted panel.
    Its tile is under 3:1 against the notice's fill in every palette, so the label alone marks it as a control: the companion passes a verb phrase.
  - It inherits `target`'s face, and outside the Manager its button takes Foundry's own button face.
- **Private:** every other `Chip` tone and density, and its `lit` emphasis.
  The card's padding, gap, corner and border figures.
  How Fabricate redraws a card inside its own Checks rail and inspectors.
  And the panel's and the notice's own figures.

### Button, StatusToggle and Stepper

Each group states the accepted values of every key that entry publishes.

- **`Button`.**
  - It is the design system's button: a labelled native `<button>` that is pressed to do one thing.
  - `children` is required and is the label, final display text, and the button's accessible name unless `ariaLabel` replaces it.
    The button hugs its label on one line while it has the room.
    Where it is narrower than the label, the label wraps at its spaces inside the button, is never clipped or ellipsised, and the button does not grow taller, so a label that wraps onto more lines than the button holds spills past its top and bottom edges: the companion passes a short verb phrase and gives the button the room for one line.
    A label of white space alone names nothing, so `mount` and `update` refuse it as an empty one, `Button requires a non-empty "children"` (M9), even beside an `ariaLabel`, so the `ariaLabel` is never the only name a label-less button has.
  - `icon` is optional Font Awesome classes for a glyph drawn before the label, hidden from assistive technology; absent, no glyph is drawn.
    The glyph never joins or replaces the name: a glyph-only button is `IconButton`.
  - `ariaLabel` is optional final display text that replaces the label as the button's accessible name, for a label too short to say its verb, as a visible "+7" named "Credit +7 days to Mira".
    A screen reader announces `ariaLabel` in place of the label, which is still drawn.
    `ariaLabel` must contain the label's words as one run of whole words, so a speech-input user who says the words they see presses the button (WCAG 2.2 success criterion 2.5.3).
    Fabricate compares the two after NFKC normalisation and case folding, reads each as its words and symbols in order, splitting words with `Intl.Segmenter` so a word inside unspaced text stands alone, and drops punctuation and spacing, so "Save…" is in "Save the recipe", "Craft (3)" in "Craft 3 recipes" and "保存" in "レシピを保存".
    A symbol is never read as a word and a word never matches part of another, so "+7" is in "Credit +7 days to Mira" and not in "Credit seven days to Mira", "Credit 7 days to Mira" or "Credit +70 days to Mira", and "Edit" is not in "Credit the tier".
    Where the runtime has no `Intl.Segmenter`, Fabricate splits words at spacing alone, so a label inside unspaced text is refused there.
    A `mount` or `update` whose non-blank `ariaLabel` does not contain it is refused with `"ariaLabel" must contain the text of "children" ("<label>" is not in "<name>")` (M22), and an `update` leaves the earlier props drawn, so the companion passes a matching `ariaLabel` in the `update` that changes `children`.
    The companion builds `ariaLabel` by inserting the label string itself, as `format('… {label} …', { label: children })` with a format of its own, so it contains the label by construction, and puts the label first where the language allows, because a translation that rewords or reorders the label's words makes `mount` throw M22.
    An `ariaLabel` that is not a string, or is blank, writes no name and is compared with nothing, so the label stays the name; the seam drops it from the props, so the component never draws it, and the check is the seam's.
  - `tooltip` is optional final display text, a hint the label does not say, as "Rewinds the clock by one day"; a `tooltip` that is not a string, or is blank, writes none.
    Fabricate writes it as `data-tooltip-text` on the button, so Foundry's own hover listener shows it as plain text, never read as HTML, after a delay while the pointer rests on the button.
    Under keyboard focus, and only under `:focus-visible`, Fabricate opens the same tooltip itself through `game.tooltip`, which it reads when the focus arrives, and closes it on blur, a press, Escape, `destroy` and an `update` that changes `tooltip` or passes `disabled: true`, as the `IconButton` group states; it closes only its own tooltip and does not stop Escape, which still bubbles to a `keydown` listener of the companion's above `target`, and whether Foundry's dismiss keybinding then also runs is not measured.
    While it is open Foundry sets `aria-describedby` to `tooltip` on the button, so a screen reader may read the hint as the button's description, and a companion that also passes `aria-describedby` and no `description` restores it as Interactive components states.
    A button whose rest keys include `data-locked` writes and opens no tooltip, because Foundry pins a copy of any tooltip it opens on such an element and the closes above never reach that copy.
  - `description` is optional final display text, the button's accessible description, a hint the label does not say, as "Moves the date back 1 day.
    Credits stay", which a screen reader may read after the name as its own settings decide.
    A `description` that is not a string, or is blank, writes none, and nothing is coerced.
    Fabricate draws it inside the button as an element hidden from every user, so it is never drawn, never joins the name and moves nothing, and names that element in the button's `aria-describedby`, after any ids the companion passes in `aria-describedby`.
    `description` is the hint a screen reader is given and `tooltip` the one a sighted user is shown, but while a tooltip is open Foundry describes the button by it too, so the companion gives the two different words, because a screen reader may then read both.
    When `description` and `tooltip` are the same text, ignoring white space at either end, Fabricate leaves Foundry's `tooltip` id out of the button's `aria-describedby` and names the description alone, so a screen reader says it once; the tooltip still shows.
    Otherwise, while `description` is drawn and a tooltip Foundry opened on the button is open, whichever way it opened, Fabricate writes the button's `aria-describedby` as `tooltip` followed by the companion's ids and the description's, so a screen reader is given the tooltip and then the description under keyboard focus too, and once the tooltip has closed Fabricate writes back the companion's ids and the description's, so the companion restores nothing then.
    A `disabled`, `busy` or `unavailable` button keeps its description; a keyboard user never reaches a disabled one, so its description never says why it is disabled, and does reach an `unavailable` one, whose description says why.
  - `pressed` is `true`, `false` or absent, and makes the button a toggle: Fabricate writes `aria-pressed` with that value, so a screen reader announces a toggle button that is pressed or not pressed, and absence writes no attribute, so the button is no toggle.
    `true` draws the pressed face whatever the visual role, at rest and under the pointer: a solid accent tile, its label in the ink drawn on the accent.
    The pressed face differs from the keyboard ring by more than an outline, being a filled tile where the ring is an outline 2px clear of the button; against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette its label clears 4.5:1, its edge 3:1, and its fill 3:1 against the unpressed face of every role but `primary`, whose success fill it matches in lightness, so a pressed `primary` differs by hue alone.
    Beside `disabled` the button keeps the pressed tile under the disabled face's dimming, so a disabled toggle still shows its state, and under forced colours the pressed face is drawn in the reader's Highlight behind HighlightText, and in GrayText while disabled, so it stays distinct from a button that is not pressed.
    A toggle is `neutral` or `ghost`: with any other role the pressed face replaces that role's own face, so its verb colour is lost.
    Fabricate coerces nothing, so a value other than `true` or `false`, the string `'true'` among them, writes no `aria-pressed` and draws no face.
    The button changes nothing itself: a press reports through `onclick`, and the button shows the new state when the companion's `update` passes it.
    The label is the same in both states, because the attribute says which holds, and names what is shown while it is pressed, as "Show the reward", never "Hide the reward".
    A button whose press shows and hides a region is a disclosure, so it passes `aria-expanded` and not `pressed`.
  - `size` is `''`, `'24'`, `'26'`, `'28'`, `'30'` or `'38'`, a string, and defaults to `''`: `''` draws the default rung, and `'24'`, `'26'`, `'28'`, `'30'` and `'38'` the 24px, 26px, 28px, 30px and 38px rungs of the design system's height scale; what it draws for any other value, a number included, is private.
    Every rung is at least 24px tall, so the button is its own 24 by 24 pointer target (WCAG 2.2 success criterion 2.5.8); a height between two rungs, as 27px, is no rung, and the companion passes the nearer one, `'26'`.
  - `onclick` is a required callback, called with no argument each time the button is pressed, each repeat of a held Enter key included.
    The key is spelt `onclick`, all lower case, unlike `Notice`'s `onAction`.
  - `role` is `neutral`, `primary`, `ghost`, `dashed`, `danger`, `warning`, `info`, `accent`, `urgent` or `confirm`, and defaults to `neutral`.
    It is the button's visual role and sets no ARIA role: the button is a native `<button>` whatever `role` says.
    Each value names a verb, never a colour: `neutral` is the secondary verb.
    `primary` the leading verb of its cluster, at most one in a cluster.
    `ghost` the quiet verb that changes no record, never its cluster's leading verb.
    `dashed` the verb that adds to the list it closes.
    `danger` the destructive verb.
    `warning` the caution verb, which proceeds against a flagged rule or breaks a reference that can be re-made exactly, and destroys nothing.
    `info` the verb that reads, rolls or reveals and writes no record, as a roll.
    `accent` the forward verb, which moves the work on to its next step, as "Advance".
    And `urgent` the one verb in its cluster that is due now, as that "Advance" once the stage it ends is complete, at most one in a cluster.
    `confirm` is the confirming verb, which moves the work a step on without finishing the record, as "Confirm the stage" beside its screen's `primary` "Save", and is never the screen's commit.
    A verb that both destroys and cautions is `danger`.
    A `dashed` label starts with its verb, as "Add tier", because no plus glyph is drawn.
    `accent` is outlined: no fill, its label in `--fab-accent-text` inside a `--fab-accent` edge, filled in `--fab-accent-soft` under the pointer.
    `urgent` is the solid accent tile, its label in `--fab-on-accent`, deepening to `--fab-accent-hover` under the pointer: at rest and under the pointer those are the pressed face's colours, so a view never shows an `urgent` button and a pressed toggle together.
    Under forced colours an `urgent` button is repainted as a plain button, as an `accent` one is, and the keyboard ring of a focused `urgent` or pressed button is drawn in the reader's CanvasText.
    Either role is colour alone, so an `urgent` button always passes `icon`, a glyph that marks the work as due, and a label that says what is due, because the glyph is hidden from assistive technology; passing `urgent` in place of `accent` once the work is due changes only the face.
    `confirm` is outlined in the success family: no fill, its label in `--fab-success-text` inside a `--fab-success-strong` edge, filled in `--fab-success-soft` under the pointer, so it never reads as the solid `primary` it stands beside.
    The hover fill is a subtle cue, as faint as 1.12:1 against the ground it hovers on, and not the affordance, which is the edge and the glyph.
    `confirm` is told from `neutral` by an opaque edge and, where the palette allows, a green hue, so a `confirm` button passes `icon`, a glyph that marks the confirmation, and a label that says what it confirms, because the glyph is hidden from assistive technology.
    Under forced colours a `confirm` button is repainted as a plain button, as an `accent` one is, and its keyboard ring is the accent outline 2px clear of its edge, told from the edge by the strip of ground between them and not by colour, because in `mythwright` the accent and `--fab-success-strong` are one colour.
    A row of outlined card actions takes `neutral` for a plain verb that writes a record, `ghost` for a quiet verb that changes none, `warning` for its caution verb, `primary` for the verb that finishes the record, `accent` for its forward verb and `urgent` for that verb once it is due; `primary` and `urgent` are both solid tiles, so they never stand in one cluster.
    An action bar takes `primary` for its one commit and `confirm` for a confirming step beside it, and `confirm` never stands in for `primary`.
    A bar never carries `confirm` and `accent` together, because in `mythwright` their edges are one colour.
    A dialog's Confirm button that finishes the record is `primary`, not `confirm`.
    A Fabricate that predates the `accent` and `urgent` roles draws `neutral` for each and refuses nothing, which `describe` cannot show; adding them is additive, and the entry stays at `version` 1.
    A Fabricate that predates the `confirm` role draws `neutral` for it and refuses nothing, which `describe` cannot show; adding it is additive, and the entry stays at `version` 1.
    A visual role is drawn and never announced: it reaches no assistive technology, so the label says the verb.
    A destructive press is confirmed by the companion, in a dialog of Foundry's, before anything is written; Fabricate's arm-then-confirm state is private.
  - `fullWidth` is `true` or `false`.
    The companion gives `target` `display: flex`, as for an inline mark: the button then hugs its label, and `true` spans `target`.
    In a block `target` a `dashed` button hugs its label too, as every native button does, so only `fullWidth: true` spans `target`.
  - `disabled` is `true` or `false`.
    `true` draws the disabled face whatever the visual role, takes the button out of the tab order and stops every press, so `onclick` is not called.
    It is for a verb that cannot apply and whose reason the surrounding text already gives: a keyboard or screen-reader user tabs past a disabled button and is shown no tooltip, so nothing at the button can say why.
    A verb the user is refused for a reason passes `unavailable` instead, or stays enabled and answers its press with the reason, in a `Notice` or a notification of the companion's.
    The disabled label is not held to the contrast floor.
    The companion never passes `true` while the button holds focus, an `update` made inside `onclick` included, so a press that starts work passes `busy`, which leaves the button enabled.
  - `unavailable` is a boolean, `false` by default.
    Only `true` draws it, the readable disabled form, for a verb the user is refused for a reason that must stay readable at the button.
    Any other value, the string `'true'` among them, leaves the button available.
    The button keeps its place in the tab order and its focus, takes `aria-disabled="true"` and never `disabled`, is drawn in the disabled face whatever the visual role, at rest and under the pointer, and a press, a held Enter key's repeats among them, calls neither `onclick` nor a `submit`.
    The companion states why through `description`, which a keyboard or screen-reader user who reaches the button is given; an `update` that passes `true` to a focused button leaves focus on it, where a `disabled` one drops focus to the document body.
    When the reason is drawn as visible text, as a `Caption`, the companion points `aria-describedby` at it and passes no `description` with the same words.
    The unavailable label is not held to the contrast floor.
  - `busy` is `true` or `false`.
    `true` marks an action in flight: the button keeps its place in the tab order and its focus, takes `aria-busy="true"` and `aria-disabled="true"` and never `disabled`, is drawn dimmed under the progress cursor, and a press, a held Enter key's repeats among them, calls neither `onclick` nor a `submit`.
    `busy` beside `disabled` draws the disabled face.
    The busy label is not held to the contrast floor.
  - The button draws no busy label, so the companion passes `children` that say what is in flight where the wait is perceptible, because the control otherwise reads as idle while it refuses.
    A change to a focused button's label is not reliably announced, so the companion announces the outcome itself, with a `Notice` or a live region of its own.
    When the work ends it passes `busy: false` and the first label again, or moves focus and then removes the button.
  - Fabricate coerces none of `fullWidth`, `disabled` and `busy` to a boolean, so only `true` and `false` are in the contract: the string `'false'` spans `target`, disables the button and marks it busy.
  - `type` is `button`, `submit` or `reset`, and defaults to `button`; a value outside the set draws `button`, never the browser's own default of `submit`.
    A `submit` button submits the `<form>` that holds `target` once `onclick` has returned, so the companion mounts it inside a form of its own and handles that form's `submit` event; `onclick` takes no argument, so it cannot cancel the submit, and the companion cancels it in the `submit` event.
    As the form's first submit button it is also pressed by implicit submission, so Enter in a text field of that form calls `onclick` and then submits it, and while `busy` that Enter submits nothing.
    A `reset` button resets that form.
    A form submit in Foundry closes a DialogV2 and saves an editable document sheet, so the companion mounts a `submit` button only in a form it owns.
  - It is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
    It inherits `target`'s face; its size, weight and ink are its own.
    The companion aligns its own content to the button by centring, never by restating its height.
  - A companion's own window or dialog carries no Fabricate root, so the button is drawn there under the standalone style root, and a dialog the companion opens still draws Foundry's own buttons.
  - Without `type: 'submit'` it is never a form's submit button: a companion that submits a `<form>` of its own from a press calls that form's `requestSubmit()` in `onclick`.
  - Two buttons side by side are two mounts in two targets, which the companion lays out as a wrapping row `--fab-space-2` apart.
    A `target` is never Foundry's `.form-footer`, which resizes a button that is its child.
  - The button is the only focusable element Fabricate draws in `target`, inside the standalone style root in a target with no Fabricate root, so `target.querySelector('button')` reaches it.
    An `update` keeps the same button, so focus stays on it; `destroy` removes it, so where it holds focus the companion moves focus first.
    In a host that replaces its content on render the button is a new element after every render, as `Notice`'s is.
  - The keyboard ring is the accent, 2px wide and 2px clear of the button, so it reaches 4px beyond the button on every side.
    The companion leaves that much inside any edge of its own that clips, a scrolling container's among them, and insets a `fullWidth` button's `target` by as much.
    The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and not against `--fab-bg-3`.
  - `aria-expanded` is `true` or `false`, and is an `aria` key: Fabricate writes it on the button.
    It is for a button whose press shows and hides a region the companion draws: the companion passes `false` while the region is hidden and `true` while it is shown, in the same `onclick` that shows or hides it, and omits the key on a button that does no such thing.
    A hidden region is hidden from assistive technology too, with `hidden` and not by height alone, because a region hidden by height alone is still read, and the key is `true` only while the region is shown.
    The label is the same in both states, because the attribute says which holds.
    The region follows the button directly in reading order, so a user who hears "expanded" reaches it with the next move.
    Focus stays on the button when the region opens or closes, and a companion that hides a region holding focus moves focus to the button first, because that focus otherwise falls to the page and the next Escape runs Foundry's dismiss keybinding, which asks Foundry's windows to close.
    In Foundry 13 and 14 Foundry reads the attribute nowhere and gives the region no keyboard handling.
    While the button holds focus Escape reaches no Foundry keybinding, though a dialog still closes on it as stated above; in Foundry 13 and 14, with focus in the region on an element Foundry does not count as taking keys (a link, a button outside a form, a `tabindex` container), Escape runs Foundry's dismiss, which, when no drag, menu, context menu or Tour is open, asks every Foundry window to close.
    The button draws no chevron and opens nothing itself.
  - `aria-haspopup` is `true`, `menu`, `listbox`, `tree`, `grid` or `dialog`, and is an `aria` key: Fabricate writes it on the button.
    It is for a button whose press opens a popup the companion draws, as a published `Popover`, and names that popup's kind, as Fabricate's own popover triggers do.
  - `aria-controls` is an `aria` key: Fabricate writes it on the button.
    It is the id of the region or popup the button opens, which exists in the tree that holds `target` while it is shown.
  - `aria-describedby` is an `aria` key: Fabricate writes it on the button.
    It is the id of one element of the companion's, or several ids separated by spaces, holding a hint that is visible text beside the button and that adds to the label without repeating it.
    Each id exists in the tree that holds `target` while the button is shown, and the element it names, which may be beside `target` and need not be inside it, is not `hidden`, which would still be read to a screen-reader user though a sighted user never sees it; an id that does not exist is skipped and the others are still read.
    The hint is then read to a screen-reader user who tabs to the button, before any `description`, and the button's name is still its label alone.
    The reason a `disabled` button is unavailable does not go in its hint, because a keyboard user never reaches a disabled button: the companion passes `unavailable` with the reason in `description`, keeps the button enabled and answers the press with the reason, or states the reason in the surrounding text.
  - Rest `data-*` attributes land on the button itself, so `data-keyboard-focus`, `data-action`, `data-cursor`, every `data-tooltip` name, and the two names Fabricate's own stylesheet reads off its own buttons, `data-validation-focused` and `data-essence-sort-direction`, are refused (M13).
    The button therefore opens no tooltip but its `tooltip` and keeps its own cursor, so a hint goes in `tooltip`, which keyboard focus opens too, or in text beside the button.
    A hint in text beside the button is tied to it with `aria-describedby`.
  - The label of an enabled button clears the 4.5:1 small-text floor at rest in every visual role, on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and under the pointer in every visual role but `primary`, which falls short of it there in the `foundry-native` palette.
    `ghost` and `dashed` draw no fill, so their label is the muted ink on `target`'s own ground and clears that floor by the least.
    On `--fab-bg-3` every visual role but `primary` and `urgent` falls short of it in at least one palette.
    On a tinted fill, `--fab-info-soft`, `--fab-accent-soft`, `--fab-success-soft`, `--fab-warning-soft` or `--fab-danger-soft` over one of the four grounds, the label clears 4.5:1 at rest and under the pointer in `neutral`, `warning`, `info`, `accent`, `urgent` and `confirm` in every palette.
    There `primary`'s label clears it at rest and not under the pointer in `foundry-native`, `danger`'s at rest, and under the pointer on all but `--fab-success-soft` and `--fab-warning-soft` over `--fab-bg-2` in `hearth-herb`, and `ghost`'s and `dashed`'s only under the pointer, their resting muted label falling short on each tinted fill in at least one palette.
    On a tinted fill the `urgent` tile and edge and the `accent` edge clear 3:1, and the `confirm` edge does on all but `--fab-accent-soft` over `--fab-bg-2` in `foundry-native`; for every other role, `accent`, `urgent` and `confirm` excluded, on each of the five tinted fills there is at least one palette and ground where, at rest, both its edge and its tile fall under 3:1.
    `accent` is excluded because its edge passes on every tinted fill, though its tile is 1.00:1, as it draws no fill.
    So the companion mounts a button on one of the four grounds or a tinted fill over one of them, never on `--fab-bg-3`, never mounts a `ghost` or `dashed` button on a tinted fill, and gives a forward verb on a tinted card whose work is not yet due the outlined `accent`, because `urgent` says the work is due now; Fabricate publishes no other solid forward verb.
  - `neutral`, `ghost`, `dashed` and `danger` draw an edge under 3:1 against the ground in every palette, so the label alone marks the button as a control: the companion passes a verb phrase.
    `info` draws one under 3:1 in six of the seven palettes, and its label, `--fab-info-text` on `--fab-info-soft`, clears 4.5:1 on the four grounds at rest and under the pointer, as the pressed face's label, `--fab-on-accent` on `--fab-accent`, does.
    `accent` draws its edge in `--fab-accent`, which clears 3:1 on the four grounds in every palette, and its label clears 4.5:1 on the four grounds and on a tinted fill over any of them, at rest and under the pointer; `urgent` draws the pressed face's tile, which clears 3:1 on the four grounds, and the pressed face's label.
    `confirm` draws its edge in `--fab-success-strong`, which clears 3:1 on the four grounds in every palette, and its label, `--fab-success-text`, clears 4.5:1 on them at rest and under the pointer, because `--fab-success` itself falls short as a label in `foundry-native` and as an edge on `--fab-bg-2` there.
- **`StatusToggle`.**
  - It is the design system's switch (`<Toggle>` in the library), drawn as its button host: a native `<button>` holding a track and a knob, for a setting that is on or off.
    By default it exposes the state with `aria-pressed` and states no `role`, so it is a toggle button to assistive technology; `semantics` makes it a switch.
    The only text it draws is `label`, beside the track inside the button.
    A choice between two named things is not a switch: the companion draws its own control for it.
  - `on` is `true` or `false`, and is required: `true` draws the knob at the far end of an accent track, and `false` at the near end of a quiet one.
    Fabricate coerces nothing, so only `true` and `false` are in the contract.
    The button changes nothing itself: a press reports through `onclick`, and the switch shows the new state when the companion's `update` passes it, which may be after the press returns.
    The switch draws no pending state, so a companion whose change takes time says so in text of its own, and its `onclick` treats a press that arrives before the `update` as another press from the state last passed.
    A companion that refuses the change passes `on` unchanged and says why in text of its own, so the switch never shows a state the companion does not hold.
  - `onclick` is a required callback, called with no argument each time the switch is pressed, each repeat of a held Enter key included.
  - `semantics` is `pressed` or `switch`, and defaults to `pressed`: `pressed` exposes the state with `aria-pressed` and states no `role`, and `switch` states `role="switch"` and exposes it with `aria-checked`; a value outside the set draws `pressed`.
    The design-system capability's rule on announcing a switch says which to pass.
    Fabricate writes `aria-pressed`, `aria-checked` and `role` from `semantics` and `on` alone, so none of them is an `aria` key or a rest key.
  - `label` is optional final display text, the setting's name, which the switch draws beside its track inside its own button, so a press on its words is a press on the switch.
    The button is named by `label`, the text it draws beside its track, or, where it is passed, by `ariaLabel`, which must then hold that text (M22).
    A companion passes `label`, `ariaLabel` or both: a mount that passes neither throws M9, a `label` that is not a string throws M14, a `label` of white space alone counts as absent (M9), and a blank `label` beside a non-blank `ariaLabel` draws nothing and names nothing.
    The label is drawn in `target`'s face and size and in the body ink in both states, so the state is told by the track and the announced state, never by the label's ink.
    The labelled switch is not held to the 78px cap: its label wraps at its spaces up to the width of `target`, the button growing taller to hold every line with the track centred against them, and it is never clipped or ellipsised.
    A setting's name of one to four words keeps the label to one line; a sentence about the setting goes in the text `aria-describedby` points at.
    Over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` the label clears the 4.5:1 text floor in every palette.
    A companion passes `label` or `aria-labelledby`, not both.
    Where both are passed, the element `aria-labelledby` names is the switch's name, which need not hold the words the switch draws.
  - `ariaLabel` is the switch's name where `label` is absent or blank, and is then required whether or not `aria-labelledby` is passed; beside a `label` it replaces the label's words as the name, and must hold them.
    It is final display text, the same in both states, because `aria-pressed` or `aria-checked` says which holds.
  - `ariaLabel` and `label` name the setting so that "pressed" or "on" means the setting is in effect: "Group by category", "Hidden tasks".
    Neither states a position, so no "on", "off", "show" or "hide" at its start or end, and never a negation such as "Do not group" (which reads "do not group, pressed").
  - A companion that mounts the switch without `label` draws the setting's name as visible text beside the switch, from one string that it also passes as `ariaLabel`, and passes both again in any `update` that changes the text, so the spoken name always contains the words the user sees; that text does not press the switch unless the companion wires it to `onclick`, so a companion whose words must press the switch passes them as `label`.
    An `ariaLabel` of white space alone is dropped and names nothing, so the companion never relies on one.
  - `aria-labelledby` is an `aria` key: Fabricate writes it on the button.
    It is the id of the companion's element that holds the visible name and nothing else, or several such ids separated by spaces, in the tree that holds `target`, which may be beside `target` and need not be inside it.
    When at least one id names an element, that element's text is the switch's name and `ariaLabel` is not read.
    When none does, the switch is named by `ariaLabel`, so a mistyped id never leaves it nameless.
  - `aria-describedby` is an `aria` key: Fabricate writes it on the button.
    It is the id of one element of the companion's, or several ids separated by spaces, holding a sentence that is visible text beside the switch and that says what the setting does without repeating its name.
    Each id exists in the tree that holds `target` while the switch is shown, and the element it names, which may be beside `target` and need not be inside it, is not `hidden`; an id that does not exist is skipped and the others are still read.
  - `unavailable` is optional, and only `true` draws the switch that cannot be pressed right now, as a contract that has closed: the button carries `aria-disabled="true"` and the disabled face, never `disabled`, so it keeps its tab stop, its name and its description, and a press, by pointer, Enter or Space, calls nothing; any other value, `'true'` and `1` among them, draws the pressable switch, and nothing is coerced.
    The companion says why in the visible text `aria-describedby` points at, so the reason is heard when the switch takes focus; an `update` that passes `true` to a focused switch leaves focus on it, and one that clears it makes the next press call `onclick` again.
    A setting that can never change here is still not drawn as a switch.
  - A Fabricate that predates `unavailable` refuses it with `"unavailable" is not a data attribute`, and `describe('StatusToggle').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - Its track is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
    Foundry gives a button a minimum height of 2em of its own font size, so in a Foundry window the switch's button is 24px tall at an inherited font size of 12px or less and 2em tall above that.
    Where Foundry resizes buttons by container it follows that rule instead (2rem inside a `.standard-form` or a dialog's button row, 2.5rem for a direct child of a form footer), and the 22px track is centred in the button.
    The companion gives `target` `display: flex` and `align-items: center`, and centres its own label against the switch.
    A labelled button is as wide as its track, its gap and its label, up to the width of `target`, and grows past that height only as its label wraps.
  - The button is the only focusable element Fabricate draws in `target`, inside the standalone style root in a target with no Fabricate root, so `target.querySelector('button')` reaches it.
    An `update` keeps the same button, so focus stays on it while its state changes; `destroy` removes it, so where it holds focus the companion moves focus first.
  - The keyboard ring is the accent, 2px wide and 2px clear of the button, its label included, so it reaches 4px beyond it on every side, and the companion leaves that much inside any edge of its own that clips.
  - The switch states whether it is on to assistive technology with `aria-pressed`, or with `aria-checked` under `semantics` `switch`; how it looks does not carry the state on its own.
    Under forced colours the switch draws in system colours and keeps its state visible, and its label takes the system text colour.
  - A switch mounted inside a `.tabs` element carries no `data-group`, because Foundry's `changeTab` writes `aria-pressed` and toggles `active` on every button inside a `.tabs` element of that window whose own `data-group` names the tab group it changes.
  - Rest `data-*` attributes land on the button itself, so `data-keyboard-focus`, `data-action`, `data-cursor`, every `data-tooltip` name, and the two names Fabricate's own stylesheet reads off its own buttons, `data-validation-focused` and `data-essence-sort-direction`, are refused (M13).
    The switch therefore opens no tooltip and keeps its own cursor, so the pointer is shown its name only as its `label` or the companion's text beside it, and what the setting does goes in text beside it, tied to it with `aria-describedby`.
- **`Stepper`.**
  - It is the design system's stepper: a native `<input type="number">`, or a text field where `format` is set, between a decrement and an increment `<button>`, for a number the user types or steps.
    The input is the control, so the number is always typeable.
  - `value` is required and is the finite number the stepper holds.
    A `value` that is not a finite number is outside the contract, and what is drawn for it is private.
  - `ariaLabel` is required and is the input's name, final display text naming the quantity, as "Days to credit".
    `decrementLabel` and `incrementLabel` are required and name the two buttons from the same words: "Decrease days to credit", "Increase days to credit".
    The buttons' faces are a minus and a plus glyph alone, and no tooltip shows either name but the one `decrementTooltip` or `incrementTooltip` passes.
    The companion draws the quantity's name as visible text beside the stepper, and `ariaLabel` contains those words.
    A name of white space alone leaves the control with no name, so the companion never passes one.
    To return focus to a stepper the companion focuses its input, `target.querySelector('input')`.
  - `decrementTooltip` and `incrementTooltip` are optional final display text, each its button's tooltip, a hint that differs from the button's name, as "One day fewer" beside the name "Decrease days to credit"; one that is not a string, or is blank, writes none.
    While one is open Foundry sets `aria-describedby` to `tooltip` on that button, so a screen reader may read it as the button's description, and a tooltip that repeats the name is read twice; neither replaces its button's name.
    Fabricate writes each as its button's `data-tooltip-text`, which Foundry's own hover listener shows as plain text after a delay, and opens it under keyboard focus, only under `:focus-visible`, through `game.tooltip`, closing it on blur, a press, Escape, `destroy` and an `update` that changes that button's tooltip or disables it, through `disabled` or a bound, as the `IconButton` group states; Escape is not stopped, and whether Foundry's dismiss keybinding then also runs is not measured.
  - `min` and `max` are optional finite numbers, the inclusive bounds; an absent one leaves that side open.
    `step` is an optional positive number, `1` when absent, which each button press adds or removes exactly; the Up and Down arrow keys and the wheel over the focused input move the input to the next point of the grid `min + k·step`, counted from the browser's step base when `min` is absent, so a number off that grid is reported as such.
    A `min`, `max` or `step` outside this is outside the contract, and what is drawn for it is private.
  - `disabled` is `true` or `false`, and `false` when absent.
    `true` disables the input and both buttons together and draws the stepper dimmed, so it takes no focus, is left out of the tab order and reports nothing.
    The companion uses it for a quantity the user may read but cannot change right now, with the reason in text beside it, because a keyboard or screen-reader user tabs past a disabled stepper and nothing at it can say why.
    The companion never passes `true` while the input or a button holds focus, an `update` made inside `onChange` included: it moves focus to another control of its own first.
    The dimmed stepper is not held to the contrast floor.
  - `allowUnset` is `true` or `false`, and `false` when absent.
    `true` is for a quantity that can be absent: `value` may then be `null`, which draws the input blank, and clearing the input calls `onChange` with `null`.
    The companion passes `null` back to leave the quantity unset, or a number to set it; if it passes `value` unchanged the input shows it again once it loses focus, as for a refused number.
    An unset stepper has no bound to stop at, so neither button is disabled, and a press starts from `min`, or from `0` where `min` is absent: the increment button reports one `step` above that start and the decrement button one `step` below it, each clamped to `min` and `max`.
    Without `allowUnset` a `value` of `null` is outside the contract, and what is drawn for it is private.
  - `fill` is `true` or `false`, and `false` when absent.
    `true` stretches the stepper across the width of `target` and the input takes the room the two buttons leave, so the companion gives `target` the width it wants filled; absent, the stepper hugs its content.
    The filled stepper is 38px tall, or as tall as the `size` rung the companion states, 26px or 34px.
    The input's own width never holds `target` wider, so in a flex row or a grid column a filled stepper narrows with the room it is given down to little more than its two buttons' width.
  - `density` is `default` or `comfortable`, and `default` when absent.
    `comfortable` paints the two buttons at 24 by 24 CSS pixels, where the default paints them 22 by 22 inside a 24 by 24 pointer target, so the stepper is a little taller and wider; every pointer target is at least 24 by 24 at either density.
    What the stepper draws for a value outside the set is private; today that is the default density.
  - `size` is `26`, `'26'`, `34` or `'34'`, a number or its string, and absent draws the default: `26` draws the dense rung, 26px tall and as wide as the default, with no padding inside the stepper's edge, so each step button fills a 24 by 24 cell to that edge, its own 24 by 24 pointer target, and the input a 24px-tall one (WCAG 2.2 success criterion 2.5.8).
    `34` draws the toolbar rung, level with a `Field`, `Select`, `SearchField` or `SegmentedControl` at its 34px rung: 34px tall and as wide as the default, with the default 2px padding inside the stepper's edge and their 9px corner, the input filling the 28px row between the two buttons, and each button drawn 22 by 22 inside its 24 by 24 pointer target, as at the default rung.
    Any other value, `28`, `'28'`, `'27'`, `' 26'`, `'34px'` and `true` among them, draws the default, 28px tall, and nothing is coerced; `density: 'comfortable'` draws 30px.
    Each rung outranks `density`, so `comfortable` beside it draws the same 26px or 34px stepper, and under `fill` it sets the stepper's height across `target`, 26px or 34px, where a filled stepper with no rung stays 38px tall, so adding `34` changes nothing for a `fill` a companion mounts today.
    No rung below 26 is published, because one would draw a step button under its 24 by 24 target.
    A Fabricate that predates `size` refuses it with `"size" is not a prop of Stepper`, which `describe('Stepper').props` shows by leaving it out; adding it is additive, and the entry stays at `version` 1.
    A Fabricate that publishes `size` but predates `34` draws `34` and `'34'` as the default rung, 28px tall or 38px under `fill`, and refuses nothing, so `describe` cannot tell the two apart; adding the value is additive, and the entry stays at `version` 1.
    The stepper steps by one `step` or one stop each way: a row of preset steps around a figure, as −5, −1, +1 and +5, is the companion's, drawn as published `Button`s beside a `Field`, because each of its presses is an action of its own rather than one value's step.
  - `placeholder` is optional text, shown in the input while it is empty.
    It shows only while the input is empty, which is a `null` value under `allowUnset`, and under `format` only where there is no `nullLabel`, because a `nullLabel` draws its words instead; the companion passes the text already localised and never relies on it as a name, because `ariaLabel` names the input and a placeholder does not.
    Fabricate draws it in the muted ink, which clears the contrast floor, and a `placeholder` that is not text is outside the contract.
  - `format` is `signed` or `unlimited`, and absent for the plain number field.
    Either value draws a text field with the spinbutton role in place of the number field, and the field reports a number only when the user presses Enter or it loses focus, where the number field reports on every keystroke.
    A `signed` field draws a positive number with a leading plus, as `+5`, zero as `0` and a negative number with the true minus sign, U+2212, as `−5`, as every other signed figure Fabricate draws, and reads an optional plus, hyphen-minus or true minus sign followed by digits with an optional decimal point, as `1.5`, `.5` or `5.`; any other text, such as `1e3` or `5%`, is not a number.
    The `signed` field asks the browser for its text keypad, `inputmode="text"`, because a decimal keypad shows no minus key on some touch devices, and an `unlimited` field asks for the decimal keypad, `inputmode="decimal"`.
    An `unlimited` field draws every number but zero as itself, with no plus, and draws `0` as the `nullLabel` words, as "No limit", for a quantity whose zero means there is none; it takes those words in any case, or `0`, as that endpoint, and reports the endpoint as `0`, never `null`.
    Without `nullLabel`, an `unlimited` field draws `0` as the number, and `allowUnset` is outside the contract.
    An `unlimited` field is meant for a `min` of `0`: a `min` above `0` is outside the contract, and with no `min` a negative number is reachable and the endpoint sits mid-range; a typed `0` selects the endpoint before `min` clamps it.
    Under either value the field restores the displayed text when what was typed is empty or no number, and clamps a typed number to `min` and `max`.
    Text that is no number is restored silently, with no call to `onChange`, so the companion shows any refusal message in its own live region.
    Both buttons and the Up and Down keys move to the next stop above or below the held number, or by `step` clamped to `min` and `max` where `stops` is empty, and Home and End move to the lowest and highest stop, or to `min` and `max` where there are none.
    Enter in the field never submits a `<form>`, and Escape, while the typed text differs from the displayed text, restores the displayed text and goes no further, so it closes no window; with no such difference Escape is not caught.
    The field carries `aria-valuemin`, `aria-valuemax`, `aria-valuenow` and `aria-valuetext`, the last being the displayed text and the endpoint carrying no `aria-valuenow`, and the wheel over the focused field steps nothing.
    Under `format` where `allowUnset` is `true` and there is no `nullLabel`, a `null` value draws the field blank, and clearing the field then pressing Enter or leaving it reports `null`.
  - `stops` is an optional array of finite numbers, the values the buttons and the Up and Down keys step between under `format`.
    Fabricate sorts it ascending and drops repeats and any entry that is not a finite number, and a `stops` that is not an array counts as none.
    A press moves to the nearest stop strictly above or below the held number, so a held number on no stop stays exact until the user steps it, and a typed number is clamped to `min` and `max` and never moved to a stop.
    A stop outside `min` or `max` stays reachable by both buttons, the Up and Down keys, Home and End, while a typed number is clamped, and `aria-valuemin` and `aria-valuemax` come from the lowest and highest stop.
    Without `format` it changes nothing.
  - `nullLabel` is optional text, the words drawn for the one state that is not a number.
    Under `format` it names `null` for a `signed` field: `value` may then be `null`, which draws the words one step below the lowest stop, a press down from the lowest stop reports `null`, and typing the words, in any case, reports `null`; the decrement button is disabled there.
    Under `unlimited` it names `0`, as stated for `format`, and the endpoint's field is drawn in the muted ink and, unfilled and horizontal, widens to the words' length.
    A `nullLabel` that is not a non-empty string counts as none, and without `format` it changes nothing.
  - Fabricate coerces none of `format`, `stops`, `nullLabel` and `placeholder`: a `format` other than exactly `signed` or `unlimited`, a boolean, a number or another case among them, draws the plain number field, and `stops` and `nullLabel` then change nothing.
  - Fabricate coerces none of `disabled`, `allowUnset` and `fill` to a boolean, so only `true` and `false` are in the contract: the string `'false'` disables the stepper, allows it to be unset and stretches it.
  - `onChange` is a required callback, called with one argument, a number, each time an edit leaves the input holding a number that differs from `value`: a button press, an arrow key, a turn of the wheel over the focused input, or a keystroke; and again when the input loses focus holding such a number, so a companion that refused the earlier call is told again.
    Where `allowUnset` is `true` the argument is `null` when an edit clears the input or leaves it holding no number, a lone minus sign among them.
    Under `format` it is called when the user presses Enter, a button, an arrow key, Home or End, or the field loses focus, and never per keystroke, with `0` for the `unlimited` endpoint and `null` for the `signed` one.
    Losing focus includes the input leaving the document as its window closes or a Foundry 14 window detaches, so `onChange` can run then; a mount the companion has destroyed reports nothing.
    The argument is the number edited, clamped to `min` and `max` and not rounded to `step`, so a companion that holds whole numbers rounds it and passes its own value back.
    A companion passes an accepted value back in the same `onChange` handler, before any `await`; a later `update` draws after the field has shown the held value.
    An edit that clamps to `value`, leaves the input empty (unless `allowUnset` is `true`, which reports `null`) or leaves it holding no number is not reported.
    `onChange` is spelt in camel case, unlike `Button`'s and `StatusToggle`'s `onclick`.
  - The input changes itself first: what the user types or steps shows at once, and a button press shows the new number when the companion's `update` passes it.
    A companion that refuses a number passes `value` unchanged.
    The input shows what was typed until it loses focus, and Fabricate then replaces it with `value`, so the companion says why in a live region of its own.
    Fabricate announces nothing when it restores a refused value; the companion explains a refusal in its own live region.
  - At `min` the decrement button, and at `max` the increment button, is natively disabled and dimmed, which takes it out of the tab order.
    Before an `update` that brings `value` to a bound, if the button toward that bound holds focus, the companion moves focus to the input, `target.querySelector('input')`, in the same handler.
  - Beyond its bounds, the stepper's one unavailable state is `disabled`.
    Where the quantity is not worth showing at all, the companion destroys the stepper, moving focus first if one of its parts holds it, and shows the number as text of its own.
    A refused edit is answered in text of the companion's, in a live region.
  - The input takes the keys a number field takes, Up and Down among them; the buttons are pressed by pointer, Enter or Space and never submit.
    The stepper does not catch Escape, except under `format` as stated for it: the input holds Foundry's keybindings off, so Escape in it closes a window only where Interactive components says so.
    Without `format`, in a `<form>`, Enter in the input submits it as implicit submission does, with or without a submit button where the input is the form's only text field, and each step fires a bubbling `change` that a form with `submitOnChange` submits on, so the companion mounts the stepper in no `<form>`, Foundry's or its own.
    Under `format` Enter never submits, but the bubbling `change` the browser fires when the field loses focus after a typed edit still reaches such a form.
  - It takes no rest keys, so a `data-*` key, an `id` and a `title` are refused (M8).
  - It is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window that holds `target` in no `<form>`.
    The Manager's text-field baseline draws no box on the `format` field.
    A DialogV2's content is always a `<form>`, so the companion does not mount the stepper in one, as the bullet on Enter states.
    The companion gives `target` `display: flex` and aligns its own label to the stepper by centring.
  - The input and the two buttons are the only focusable elements inside `target`.
    An `update` keeps all three, so focus stays where it is; `destroy` removes them, so where one holds focus the companion moves focus first.
  - The keyboard ring is the accent, 2px wide, drawn at the part's own edge, or 1px outside it for the input under `fill` and for the buttons under `comfortable`, or straddling the part's edge by 1px at `size` `26`, where `size` `34` draws it as the default rung does, and inside the stepper's own outer edge in every case, so the companion leaves no room for it, provided nothing of its own clips inside the stepper's box.
- **Private:** what the button draws for a `role` value outside its set.
  Its height, corner, padding, type size and weight.
  Each visual role's colours and edge beyond what this group states, among them the success family that `primary` is drawn in.
  And how Fabricate redraws a button inside its own toolbars, rows and inspectors.
  And `StatusToggle`'s track and knob sizes, its button's width, its 78px cap on a switch without `label`, its label's line height, its colours beyond what its group states, what it draws for an `on` value other than `true` or `false`, and how Fabricate redraws a switch inside its own rows and cards.
  And `Stepper`'s sizes, glyphs, colours, what it draws for a `value`, `min`, `max` or `step` outside its contract, for a `density` outside its set or for `min` above `max`, and how Fabricate redraws a stepper in its own rows and cards.
  The stepper's box is its own in every container, while core's line-height and transition still reach it.

### SearchField

Each group states the accepted values of every key that entry publishes.

- **`SearchField`.**
  - It is the design system's search field: a native `<input type="search">` inside a `<label>` root that also draws a decorative glyph, for a query that narrows a list already on screen and commits nothing.
    The input is the only focusable element inside `target`, so to return focus to the field the companion focuses `target.querySelector('input')`.
  - `value` is the query, a string, and is `''` when absent.
    A `value` that is not a string is outside the contract, and what is drawn for it is private.
  - `onValueChange` is called with two strings, `(next, previous)`, each time an edit of the user's changes the query: a keystroke, a paste or a cut, and a clear the browser makes from the field's cancel button or on Escape, which reports `''`.
    Whether the browser draws a cancel button or clears on Escape is the browser's: Chromium, and so Foundry's desktop app, does both.
    It is not called by `mount`, `update`, Enter or the field losing focus.
    A companion that refuses or transforms a query passes the query it keeps back through `update` before the call returns, and the field shows it before the user's `input` event has finished dispatching; the replaced query moves the caret to the end and ends any IME composition in progress.
  - `placeholder` is optional final display text shown while the field is empty, and is not the field's name.
  - `ariaLabel` is required and is the input's name, final display text naming what is searched, as "Search recipes".
    The field draws no caption, so the companion draws the same words as visible text beside it, and a name of white space alone leaves the control with no name.
  - `density` is `'default'`, `'toolbar'` or `'inline'` and defaults to `'default'`: it is the shell's height, `'default'` 38px at radius 9 and `'toolbar'` and `'inline'` the rungs of those names `Select`'s `size` draws, 34px at radius 9 and 30px at radius 7, each at the default shell's fill, type and glyph; any other value, `'compact'` included, draws `'default'`.
    A search field at `'toolbar'` or `'inline'` stands as tall as a `Select` of that `size` beside it, so the row is one height; the retired 32px height is not a rung, and Fabricate's own compact search, the one `'compact'` draws for Fabricate's callers, is not published.
  - `countLabel` is optional final display text drawn after the input inside the shell, as "12 found" or "3 chosen", on one line in the placeholder's muted ink, and the input yields it the width it needs, up to half the shell.
    Past that it ends in an ellipsis, though its region still holds the whole text.
    `''` or absence draws none.
    The companion keeps the count short, a figure and a word, as "12 found", because past half the shell it is cut.
    It is a polite status: Fabricate always draws its region, an element with `role="status"` that is empty while no count is given, so when an `update` writes or changes the text, a screen reader is expected to announce the whole new text, once, after what it is reading.
    It is not expected to be announced when the field is mounted with it, when an `update` passes the same text, or when an `update` changes any other key or the user types, because none of those changes the region; an `update` that drops the count empties the region, which is not expected to be announced either.
    How a screen reader treats a live region is the screen reader's, and it varies between them, so the count is never the only place the result is told.
    While the user types, the companion updates `countLabel` after a short pause rather than on every keystroke, so each count does not queue behind the last.
    It is neither the input's name nor its description, so a screen reader that reaches the input reads `ariaLabel` alone, and reads the count after it in reading order.
    Its muted ink clears 4.5:1 on the shell over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, and not over `--fab-bg-3`, so the companion does not draw a search field over `--fab-bg-3`.
  - `countSpokenLabel` is optional final display text, the count as a sentence, as "1 of 9 characters", for a `countLabel` too short to say it, as "1/9".
    With both given, the region holds the spoken form as visually hidden text and hides the short count from assistive technology, so a screen reader announces the sentence and the eye sees the short count; the spoken form takes no room in the shell.
    A spoken form with no `countLabel`, or one that is blank, draws nothing of its own, and the count is drawn as before; the companion updates both together, so the two always say the same count.
  - A Fabricate that predates `density` and `countLabel` refuses each with `"<key>" is not a data attribute`, and `describe('SearchField').props` shows whether the running one publishes them; adding them is additive, and the entry stays at `version` 1.
  - A Fabricate that predates `countSpokenLabel` refuses it with `"countSpokenLabel" is not a data attribute`, and `describe('SearchField').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - Enter in the input, outside IME composition, cancels the implicit submission of the `<form>` the input is in, so the field never submits a form, and reports nothing.
    The field has no `name`, so it adds nothing to a form's data, and a form with `submitOnChange` still submits on the bubbling `change` the input fires when it loses focus after an edit.
  - It stops the propagation of no key: every key reaches a companion's listener above `target`, the input holds Foundry's keybindings off, and Escape closes a window only where Interactive components says so.
  - In a DialogV2, Escape closes the dialog, because the dialog listens for it on its own element.
    Whether the query is cleared first is not stated.
    A companion that must keep the dialog open stops it in its own `keydown`.
  - A DialogV2 companion that wants Enter to confirm handles Enter in its own listener above `target`, because the field cancels the form's implicit submission.
  - Rest `data-*` attributes land on the `<label>` root, never on the input, so the entry reserves no rest name.
  - It is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, as the shell of its `density`, 38px at radius 9 by default; it fills the width of `target`, which the companion gives `display: flex`.
  - The keyboard mark is the design system's text-field variant for a field whose wrapper draws the box: while the input holds focus the shell's 1px border takes the accent at every `density` and the input draws no ring of its own, so the companion leaves no room for one.
    The lit border clears 3:1 against the shell over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` and against those grounds beyond its edge in every palette, and not over `--fab-bg-3`, where two palettes fall short.
  - An `update` keeps the input, so focus and the caret stay where they are unless the query is replaced; `destroy` removes it, so where it holds focus the companion moves focus first.
- **Private:** `SearchField`'s sizes beyond its height and corner, its glyph and colours beyond what its group states, what it draws for a `value` that is not a string, and how Fabricate redraws a search field in its own toolbars, rosters and cards.

### Select

Each group states the accepted values of every key that entry publishes.

- **`Select`.**
  - It is the design system's select: a `<button>` trigger, which carries `role="combobox"` without `showSearch`, that opens a list of options in an overlay, for one choice from a known set that commits as it is made, which may be searched, drawn as a two-level tree and offer to create the entry a query names.
    The trigger is the only focusable element inside `target`, so to return focus to the select the companion focuses `target.querySelector('button')`.
  - `options` is required and lists the choices in drawn order, each `{ value, label }`: `value` is a string or a number, unique as a string, and `label` is required final display text, the option's whole accessible name and what the trigger shows while it is chosen.
    Two options whose values are the same string, as `1` and `'1'`, cannot be drawn: `mount` and `update` accept them, and the mount faults when the list opens, so the companion passes no such pair.
    Each option may also carry `hint`, `icon`, `level` and `group`: `hint` is final display text drawn as a second line under the label and read as part of the option's name, `icon` is a Font Awesome class drawn as a glyph before the label and hidden from its name, as `fas fa-hammer`, and `level` is `0` or `1`, where `1` indents the option under the nearest option above it at `0` and describes it by that option's `label`, so a screen reader hears the parent after the option's name.
    A numeric `level` of `1` or more draws at `1`, any other value draws at `0`, and a `1` with no option at `0` above it draws at `0`, so the list is at most two levels deep.
    An option's `group` is final display text, and a run of options that share one is drawn under a heading of that text, each heading once, in the order the groups first appear; an option with no `group`, or one that is not text or is blank, sits under no heading and is listed after every group, wherever the companion listed it.
    Options that share a `group` are gathered under its one heading, so the companion does not use `group` and `level` in one list: a nested option could be parted from its parent.
    A nested option the query keeps is drawn under its own parent: when the query drops the parent, the parent is still listed above it, drawn muted and skipped by ArrowUp, ArrowDown, Home and End though a press still chooses it, and the count counts only the options the query matches.
    Any other member is dropped from the copy Fabricate draws, and an empty `options`, which `mount` and `update` both accept, opens a list that draws nothing and says nothing, so the companion should not offer an empty select.
  - `value` is the chosen option's `value`, matched by `===`, so `25` and `'25'` differ; absent, `null`, or matching no option, the trigger shows `placeholder`, and which row the list marks for a `value` that matches none is private.
    A `value` that is neither a string, a number nor `null` is outside the contract, and what is drawn for it is private.
  - `onChange` is a required callback, called with one argument, the chosen option's `value` exactly as `options` passed it, so a number stays a number, each time the user chooses an option by pointer or by Enter, the option already chosen included.
    It is not called by `mount`, `update`, opening or closing the list, Escape or an outside press.
    The select changes nothing itself: the trigger shows the new choice when the companion's `update` passes it as `value`, and a companion that refuses the choice passes `value` unchanged.
  - `ariaLabel` is required and names the trigger and its list, final display text naming the choice, as "Rows per page".
    The select draws no caption, so the companion draws the same words as visible text beside it, and a name of white space alone leaves the control with no name.
  - `placeholder` is optional final display text the trigger shows while no option is chosen, and is not the select's name.
  - `size` is `form`, `inline` or `toolbar`, and defaults to `form`: the 38px trigger on `--fab-surface-soft`, the 30px trigger on `--fab-bg-2` for a row, and the 34px trigger on `--fab-bg-1` for a toolbar, each with its own list width.
  - `fill` is `true` or `false`, and `false` when absent: `true` stretches the trigger across the width of `target` at every `size`, so the companion gives `target` the column's width and the trigger keeps it whichever option is chosen; absent, the trigger hugs its label.
    Under `fill` a label longer than the trigger ends in an ellipsis, the chevron stays at the trailing edge in either direction, and the list opens against the filled trigger as it opens against any.
    Only `true` stretches the trigger: Fabricate coerces nothing, so `'true'` or `1` draws it hugging its label.
    `fill` replaces a descendant rule of the companion's own wrapper, which names a part of the component and is outside the contract; no `width` is published, because the column's width is the companion's, on `target`.
    The filled trigger's edge is `target`'s, so a keyboard focus mark drawn outside the trigger falls outside `target`, and the companion leaves room for it there, unclipped.
  - `icon` is optional Font Awesome classes, as `fas fa-gem`, drawn as a hidden glyph before the label in the closed trigger at every `size`; absent or blank draws none, and it is not an option's own `icon`, which draws in the list.
    It takes classes from the sheet the running Foundry ships, so a class absent from that build draws an empty box.
  - `invalid` is `true` or `false`, and `false` when absent: while it is truthy the trigger takes the danger edge on the `--fab-danger-soft` fill and carries `aria-invalid="true"`.
    The select still opens and still reports a choice, and the companion draws the reason as visible text beside it.
  - `showSearch` is `true` or `false`, and `false` when absent: a truthy value draws a query field at the top of the list, and the trigger then announces a `dialog` with `aria-haspopup` and drops `role="combobox"`, which the query field takes.
  - `searchLabel` is final display text naming the query field, as "Search factions", and is required while `showSearch` is truthy.
  - `searchPlaceholder` is optional final display text the empty query field shows, and is not its name.
  - `noMatchesHint` is final display text the list shows when the query matches no option, as "No faction matches", and is required while `showSearch` is truthy.
  - `filteredCountTemplate` is optional final display text in which `{matched}` and `{total}` are replaced by the number of options the query matches and the number `options` holds, as `{matched} of {total}`: under `showSearch` it is drawn above the list in a polite live region, so a screen reader hears the count change as the query narrows the list, and absent, no count is drawn.
  - `matchHint` is `true` or `false`, and `false` when absent: a truthy value lets the query match an option's `hint` as well as its `label`; absent, the query matches the `label` alone, ignoring case, wherever it falls in the label.
  - `createTemplate` is optional final display text in which `{name}` is replaced by the trimmed query, as `New faction “{name}”`, and names the create row; a template of white space alone draws no row.
  - `onCreate` is an optional callback, called with one argument, the trimmed query as a string, each time the user presses the create row; the row is drawn under `showSearch` beside both `createTemplate` and `onCreate`, below the list, while the trimmed query is not empty and is no option's `label`, ignoring case and runs of white space.
    The row hides on a label anywhere in the tree, so a nested option's label under one parent blocks creating another of that name from the query.
    Creating chooses nothing and calls no `onChange`: the press closes the list and returns focus to the trigger, and to choose what was created, the companion passes it in `options` and as `value` in its `update`.
  - A press on the trigger opens the list and a second press closes it; Enter and Space press the trigger as they press any button, except that Enter while an option is active chooses it and Space inside a run of typed characters is typed.
    Without `showSearch`, while the list is closed, ArrowDown and Home open it at its first option, ArrowUp and End at its last, Alt with ArrowDown opens it with no option active, and a printable character opens it at the next option whose label starts with what has been typed.
    Without `showSearch`, while it is open, ArrowUp, ArrowDown, Home, End and a printable character move the active option, which the trigger names with `aria-activedescendant`, and Enter chooses it; focus stays on the trigger throughout, and the chosen option carries a tick and a fill.
    Escape and a press outside the list close it without choosing; a choice closes it and returns focus to the trigger.
  - The trigger stops the propagation of every key pressed while it holds focus but Tab, with or without Shift, and an Escape on a closed trigger inside a `Modal` dialog, which that dialog takes and stops, so a companion's listener above `target` hears Tab and no other key from it, and while the trigger holds focus Foundry's Escape keybinding closes no window, an open ApplicationV1 `Dialog` included, because that dialog listens for Escape on the document, which the key never reaches.
    In a DialogV2, Escape on the trigger does not close the dialog; the companion handles Escape in its own listener on the trigger or moves focus first.
    Without `showSearch`, Tab and Shift+Tab close an open list without choosing and move focus as the browser does.
    The list also closes without choosing, moving no focus, once focus moves to an element outside the trigger and the list; focus leaving the browser window, or moving between the main window and a detached one, closes nothing.
    A press on the trigger does not bubble out of it as a `click`, and a press inside the open list does not bubble out of the list, so a companion's `click` listener above `target` or the `overlayHost` hears neither.
  - Under `showSearch`, Enter and Space on the closed trigger open the list, and ArrowUp, ArrowDown, Home, End, Alt with ArrowDown and a printable character there open nothing.
    Opening the list moves focus into the query field, which names the active option with `aria-activedescendant`; typing filters the options, ArrowUp, ArrowDown, Home, End and Enter act on the active option from the query field as they do from the trigger without `showSearch`, a printable character is typed rather than moving the active option, and Escape closes the list without choosing and returns focus to the trigger.
  - Under `showSearch`, Tab from the query field moves focus to the create row while it is drawn, Tab from the last of the two closes the list without choosing and moves focus on from the trigger as the browser does, and Shift+Tab from the query field closes the list and returns focus to the trigger.
  - The list is the entry's overlay, so `describe('Select').overlays` is `true`, and it is drawn in the host the `overlayHost` chain picks when it opens, as Overlays states.
    An `overlayHost` the companion passes sits inside the same Fabricate window, because the list's hidden live region is clipped only under a `.fabricate` ancestor; under the standalone style root the companion passes none, and the list opens on the standalone layer.
    The list opens against the trigger, and its placement inside the host is private.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - Its trigger's height, corner, type size, weight and fill are drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog; its typeface and line height are inherited under the Manager and are Foundry's own button face elsewhere, as for every select of Fabricate's own, and its open list is drawn the same on the standalone layer as in the player window.
  - While the trigger holds focus by keyboard it draws the accent ring, 2px wide and 2px clear, so it reaches 4px beyond the trigger on every side and the companion leaves that much inside any edge of its own that clips, and its 1px border also takes `--fab-accent-border`; a pointer press draws no ring.
    The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette and against the trigger's own fill over each, at every `size`, and under forced colours it is drawn in a system colour apart from the ground.
  - An `update` keeps the trigger, so focus stays on it, and an `update` while the list is open redraws the list in place; `destroy` removes the trigger and closes the list, so where the trigger holds focus the companion moves focus first.
  - Foundry 14 gives the companion no signal when it moves a window between browser windows, and a select needs none: a list opened after the move is placed and heard in the window that then holds the trigger, as Overlays states.
- **Private:** `Select`'s sizes beyond each rung's height and corner, its tick, chevron and colours beyond what its group states, what it draws for a `value` outside its contract, the indent's width, the glyph's size, the query field's and the create row's geometry, the list's placement and width, and how Fabricate redraws a select in its own toolbars, rows, cards and dialogs.

### StageBars

Each group states the accepted values of every key that entry publishes.

- **`StageBars`.**
  - It is the design system's stage instrument: one bar per stage, side by side, in a `group`, each bar a `progressbar` with its own value, for how far a staged process has come; it draws no control.
  - `stages` is required and lists the stages in drawn order, each `{ name?, label?, valueText?, value, weight?, shares?, title?, status? }`: `value` is the stage's fill, 0–100 and clamped, `name` is final display text drawn as the stage's caption while `numbered`, and `label` is final display text that names the stage's bar.
    A bar is named by its stage's `label`, else its `name`, else, in a list of one stage only, by the group's own name.
    So in a list of two or more stages each stage requires a `label` or a `name`: a stage with neither has no accessible name, which Fabricate does not refuse.
    A bar's `aria-valuenow` is the clamped value truncated to a whole number, so a stage short of 100 never announces 100 and none announces a fraction.
    `valueText` is final display text the bar announces as its reading in place of its percentage, as "40%, stage 3 of 4", so the companion states the percentage in it too; a stage whose `valueText` is absent or `''` announces its percentage.
    The companion passes a non-blank string, because one of only spaces is written as it stands rather than replaced by the percentage.
    Naming `valueText` is additive, and `StageBars`' `version` stays 1: before it a stage's `valueText` was unnamed and so private.
    `describe` cannot tell a companion whether the running Fabricate announces it, and one that predates it announces the percentage.
    `weight` is the stage's share of the row: a finite number above zero, else 1, so the bars are each `weight` over the sum of the weights wide and a list that names none draws equal bars.
    A `weight` that is a numeric string reads 1, and a bar narrower than its caption cuts the caption off with an ellipsis.
    Naming `weight` is additive, and `StageBars`' `version` stays 1: a Fabricate that predates it draws equal bars, which `describe` cannot show.
    A stage's `shares` is an array of `{ weight, tone? }`, read as `FillBar`'s `shares` are: two or more draw the stage's fill as abutting shares, each `weight` over the sum of the weights wide, and the whole stack is as wide as the stage's `value`.
    A share's `tone` is one of `FillBar`'s sixteen tones and defaults to `success`, a tone outside them draws `neutral`, and a member of a share other than `weight` and `tone` is private and dropped from the copy Fabricate renders, so a `color` on a share paints nothing.
    A share's `weight` sizes it within its own stage's fill, and a stage's `weight` sizes the stage's bar within the row, so the two never mix.
    Two or more shares take the place of the stage's state paint: the current stage draws no accent and a filled one no success, and the bar keeps its `aria-current` and its value; one share, none or a `shares` that is not an array draws the state's paint as before.
    So a companion that wants the current stage told apart on the bar itself chooses the current stage's share tones for it, and says it in its text too.
    So the companion says which stage is current and which are done as text beside the bars, and states each share as text too: the shares are colour and width alone, are not announced, and neighbouring tones can sit under 3:1 against each other.
    Against the `default` track 9 of the 448 readings of the sixteen tones on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in the seven palettes are under 3:1, all on `--fab-bg-2` and six of them in `foundry-native`, the weakest `success` there at 2.3:1; against the `thin` track they read as the thin `FillBar`'s do, 20 of the 112 under 3:1 and none under 1.8:1.
    Naming `shares` is additive, and `StageBars`' `version` stays 1: a Fabricate that predates it draws each stage in its state's paint and refuses nothing, which `describe` cannot show, so the text beside the bars carries the shares on either.
    A stage's `title` is final display text, a hint about the stage, as "Smelt: 3 of 5 days", and Fabricate writes it as the bar's `data-tooltip-text` where it is a non-blank string, numbered or not, so Foundry's own hover listener shows it as plain text, never read as HTML, after a delay while the pointer rests on the bar.
    A `title` that is not a string, or is blank, writes none.
    The bar is no control and takes no focus, so the tooltip opens on pointer hover only and a keyboard or touch user never sees it: a title is a hint and never the only carrier of a stage's state, so the companion says each stage's state and reading in its `label` or `valueText` and in its own text beside the bars.
    While it is open Foundry may describe the bar by it through `aria-describedby`, so a screen reader may read it too; no screen reader was tested.
    It is not the caption's `title`: while `numbered` a named caption still carries its stage's `name` as its native tooltip, so the bar and its caption each show their own under the pointer.
    So while `numbered` the companion does not repeat the stage's name in `title`: it is a pointer-only hint, so it holds what the caption does not say, as the days spent.
    Naming `title` is additive, and `StageBars`' `version` stays 1: a Fabricate that predates it draws no tooltip and refuses nothing, which `describe` cannot show.
    A stage whose `status` is `failed` paints its bar `danger` at any `value`, in place of its success, accent or neutral state paint; any other `status` draws as if none were passed.
    The bar writes no word for it, so the companion states the failure in the stage's `valueText` and in its own text beside the bars.
    Naming `status` is additive, and `StageBars`' `version` stays 1: a Fabricate that predates it draws a failed stage in its state's paint and refuses nothing, which `describe` cannot show.
    A member other than `name`, `label`, `valueText`, `value`, `weight`, `shares`, `title` and `status` is private, and an empty `stages` draws the named group with no bar.
  - `gap` is `default` or `tight`, and `default` when absent or any other value: `tight` draws a 2px gap between the bars where `default` draws 6px.
    Naming `gap` is additive, so `StageBars`' `version` stays 1, and a Fabricate that predates it refuses it with `"gap" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
  - `track` is `default` or `thin`, and `default` when absent or any other value: `thin` draws each bar's track as `FillBar`'s `thin` one is drawn, with no border and on `--fab-bg-3` on any ground, but 6px tall, so the fill is the whole 6px rather than inset by the `default` track's 1px border.
    Against the companion's ground the `thin` track itself is faint, 1.0:1 to 2.9:1 over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in the seven palettes, and in `foundry-native` on `--fab-bg-2` an empty stage cannot be seen at all: `--fab-bg-3` there is a shade darker than `--fab-bg-2`, at 1.00:1, so the companion passes `numbered` or states the stage count as text.
    Under forced colours the `thin` track keeps a 1px edge in the system text colour, as the `default` track's border is drawn there, so each bar's extent stays visible.
    Under forced colours the fill on either track is drawn solid in the system text colour, as `FillBar`'s is, and each bar keeps the track's own 1px edge in that colour.
    The stage states, done, current and to do, and a stage's share split all draw the same solid fill there, so they are not told apart.
    So the companion states each stage's state and reading as text beside the track.
    On the `thin` track the state paints read against `--fab-bg-3` as the thin `FillBar`'s tones do: the accent is under 3:1 in `hearth-herb` and `ironblood-forge`, the success in `foundry-native`, and the neutral in `hearth-herb`, `ironblood-forge` and `starglass-arcana`, the weakest the neutral in `hearth-herb` at 2.1:1, so `aria-current` and the companion's text, never the colour, say which stage is current and which are done.
    Naming `track` is additive, so `StageBars`' `version` stays 1, and a Fabricate that predates it refuses it with `"track" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
  - `currentIndex` is the index of the stage being worked, and defaults to `0`: its bar carries `aria-current="step"` and takes the accent until it fills, a filled bar takes the success tone, and every other bar the neutral one.
  - `numbered` is `true` or `false`, and defaults to `true`: while it is `true` each bar draws a caption beneath it, hidden from assistive technology, holding its position counted from `1` and then its `name`; a stage with no `name` draws its position alone.
    A caption is drawn on one line and cut off with an ellipsis where it is wider than its bar, so the companion keeps each name short.
    Each caption carries its stage's `name` as its native tooltip (`title`), so a name the ellipsis cuts is shown whole under the pointer; a caption with no `name` carries none.
  - `ariaLabel` is required and names the group, final display text, as "Forging progress".
    It also names the one bar of a one-stage list whose stage has no label or name.
  - Rest `data-*` attributes land on the group root.
  - It needs no Fabricate ancestor, and draws the same under any.
  - It is not a live region: an `update` redraws the bars in place and announces nothing.
- **Private:** `StageBars`' `default` track's height, each track's corner, its gaps beyond `gap`'s two, its caption's face, size and ink, each tone's colours, a stage's `id`, what it draws for a `currentIndex` outside the list, and how Fabricate draws a stage group in its own run card and run detail.

### Field, Well, Callout, IconButton, EditorTabs and RadioCardGroup

Each group states the accepted values of every key that entry publishes.

- **`Field`.**
  - It is the design system's field: the column that stacks a caption over the control it heads, for one labelled entry of a form the companion draws.
    It draws no control, no caption and no text of its own: the companion draws its caption and its control in its content slot.
  - `as` is required and is `div`, the one host published at version 1; what it draws for any other value is private.
    A `div` field names no control, so the companion gives its caption an `id` and points the control's `aria-labelledby` at it.
    The companion may instead mount a published `Kicker` with `for` set to the control's `id`, which draws the caption as a `<label for>` and so names the control.
  - `children` is a content slot whose element is a `<div>`; the field draws the content slot's children in a column it spaces, in the order the companion appends them: the caption first, the control beneath it.
    The column states `--fab-text` ink at 12.5px and weight 500, which the content inherits, and a text input or textarea there inherits its face from it unless `face` says otherwise.
  - The caption is a child of the content slot's element, never of the column, so Fabricate's sheet draws it in the column's type, never as a kicker.
    Fabricate's own fields caption in the kicker type, so to match them the companion mounts a published `Kicker` with `as` `span` into its caption `<span id>` and gives that span `display: flex`, which keeps the `id` on the companion's element and the span exactly as tall as the kicker, as the `Kicker` group and "Ownership, strings and theme" state.
  - A text-like `<input>`, one whose `type` is `text`, `url`, `email`, `tel` or `password` or is absent, and a `<textarea>` the companion draws in the slot take the field's chrome: the width of the column, a 1px `--fab-border` edge on a `--fab-bg-1` fill and `--fab-text` ink, an input as tall as the field's `size`, 38px at radius 9 by default, and a textarea at least 92px tall that resizes vertically.
    A `<small>` there takes the muted ink, for a hint beneath the control; the companion gives the hint an `id` and adds it to the control's `aria-describedby`, so the hint is read with the control.
    A published control drawn there is drawn as it is in Fabricate's own fields, and what the chrome draws on any other `<input>` is private.
  - The keyboard ring of a text-like input, a number input under `type` `'number'`, or a textarea in the slot is the accent, 1px wide and inset 1px at every `size`, so it is drawn over the control's own edge and the companion leaves no room for it.
    It clears 3:1 against the control's `--fab-bg-1` fill in every palette, and against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` beyond its edge, and not against `--fab-bg-3`, where two palettes fall short, so the companion draws the field on those four grounds.
  - `size` is `26`, `28`, `30`, `34` or `38` and defaults to `38`: it is the height in CSS pixels of a text-like input, or a number input under `type` `'number'`, in the slot, a rung of the design system's control-height ladder, at radius 7 for `26`, `28` and `30` and radius 9 for `34` and `38`; `'26'`, `'28'`, `'30'`, `'34'` and `'38'`, the string form `Button`'s `size` takes, draw the same rungs, and any other value draws `38`.
    The ladder's 44 is not a field rung, and a textarea keeps its own height at every `size`.
  - `face` is `'sans'`, `'serif'` or `'mono'` and defaults to `'sans'`: `'sans'` keeps the face the control inherits from the column, `'serif'` draws the control's text in the design system's serif face, for a name, and `'mono'` in its mono face, for a formula or a figure; any other value draws `'sans'`.
    The face reaches a text-like input, a number input under `type` `'number'`, or a textarea in the slot, never the companion's caption or hint, and the type size stays the column's 12.5px.
  - `align` is `'start'`, `'center'` or `'end'` and defaults to `'start'`: it is the text alignment of a text-like input, a number input under `type` `'number'`, or a textarea in the slot, and of its placeholder, so `'center'` centres a figure such as a threshold; any other value, `'left'`, `'right'` and `'Center'` among them, draws `'start'`.
    `'start'` and `'end'` follow the control's own direction, so in a right-to-left document `'start'` draws the text against the right edge and `'end'` against the left; `'center'` is the same in either.
    The alignment never reaches a `<select>` the companion draws in the slot, which is not part of the field's chrome, or the companion's caption or hint, and it moves no box, padding, keyboard ring or colour, so the control's height, ring and contrast stay those this group states at every `size` and `face`.
  - `type` is `'text'` or `'number'` and defaults to `'text'`: `'number'` gives an `<input type="number">` the companion draws in the slot the field's chrome with no step buttons, the button-less numeric field; any other value draws `'text'`, and what the chrome draws on a number input then is private.
    The input keeps its own behaviour: the arrow keys step it by its `step` between its `min` and `max`, and a screen reader announces it as a spin button with its value, named by the companion's caption as any control in the slot is.
    Chromium, and so Foundry's desktop app, still changes a focused number input when the mouse wheel turns over it, so the companion reads its value on `change` and holds it to its own bounds.
    A companion whose user should see step buttons mounts a published `Stepper` instead; a `Stepper` mounted in the slot keeps its own height, face, alignment and error state, because `size`, `face`, `align` and `invalid` never reach it, and a published `Select` or `SearchField` there keeps its own alignment too.
  - `invalid` is `true` or `false` and defaults to `false`: `true` draws the error state on a text-like input, a number input under `type` `'number'`, or a textarea in the slot that also carries `aria-invalid="true"`, a `--fab-danger-border` edge on a translucent `--fab-danger-soft` fill at the control's own height; any other value, or a control without that attribute, draws none.
    The field cannot reach the companion's control's attributes, so the companion keeps the two signals together: it sets `aria-invalid="true"` on the control whenever it passes `invalid` `true`, and removes it when it passes `false`; a screen reader announces the control as invalid.
    The companion MUST draw a visible text message beneath an invalid control, inked `--fab-danger-text`, with an `id` it adds to the control's `aria-describedby`, so the message is read with the control; an icon it draws beside the message is decorative and carries `aria-hidden="true"`.
    Colour alone does not carry the error: the danger edge falls short of 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, and forced-colors mode removes the fill and the edge's colour.
    The message's `--fab-danger-text` ink clears 4.5:1 on those four grounds in every palette, where `--fab-danger` does not.
    The control's `--fab-text` ink and the keyboard ring, drawn over the danger edge while the control holds focus, clear 4.5:1 and 3:1 on the error fill over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette.
  - `readOnly` is `true` or `false` and defaults to `false`: `true` draws the read-only face on a text-like input, a number input under `type` `'number'`, or a textarea in the slot that also carries the `readonly` attribute, a dashed `--fab-border` edge on no fill, with the control's own height and ink; any other value, or a control without that attribute, draws none.
    The field cannot reach the companion's control's attributes, so the companion keeps the two signals together: it sets `readonly` on the control whenever it passes `readOnly` `true`, and removes it when it passes `false`.
    The `readonly` attribute makes the value read-only and the face only shows it: the control stays focusable and in the tab order, its text can be selected and copied, and typing or deleting changes nothing.
    Chromium's accessibility tree states a text input or a textarea with `readonly` as read-only and not disabled.
    A number input takes the face too, but the tree states it only as a spin button whose value cannot be set and does not state it as read-only, so the companion prefers a text input for a read-only figure.
    The companion never uses `disabled` for a value the user may read, because a disabled control leaves the tab order.
    The face is a dash and a missing fill, not a change of ink: the ink is `--fab-text` and clears 4.5:1, and the keyboard ring clears 3:1, on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette.
    The edge is the editable control's own and falls short of 3:1 on those grounds in every palette, so the face is a hint and the announced state carries the meaning: where the user must know the value cannot be edited, the companion says so in a visible caption or hint.
    The dash stays in forced-colors mode, where the system colours replace the rest.
    `readOnly` keeps what `size`, `face`, `align` and `type` write, and with `invalid` the danger edge colour and fill are drawn over the dash.
    A glyph the companion draws in the field, as a lock beside the value, takes the quiet `--fab-text-subtle` ink while `readOnly` is `true`, so it reads as part of the locked face; it clears the 3:1 a glyph needs on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, and a class of the companion's that sets its colour still wins where it is more specific.
    It never reaches a published `Stepper`, `Select` or `SearchField`, or a `<select>`, in the slot.
  - A Fabricate that predates `size`, `face`, `type` and `invalid` refuses each with `"<key>" is not a data attribute`, and `describe('Field').props` shows whether the running one publishes them; adding them is additive, and the entry stays at `version` 1.
    A Fabricate that predates `align` refuses it with `"align" is not a data attribute`, so the companion checks `describe('Field').props.align` before it passes it; adding it is additive, and the entry stays at `version` 1.
    A Fabricate that predates `readOnly` refuses it with `"readOnly" is not a data attribute`, so the companion checks `describe('Field').props.readOnly` before it passes it; adding it is additive, and the entry stays at `version` 1.
  - Rest `data-*` attributes land on the column root.
  - The field never moves its content slot while it is requested.
  - Its column and chrome come from Fabricate's module sheet, and it is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
  - Fabricate draws nothing focusable in the field: an `update` keeps the column and its content slot, so focus stays on a control the companion drew there; `destroy` removes them, so where that control holds focus the companion moves focus first.
- **`Well`.**
  - It is the design system's well, the container level below a card, for a group of related content inside a card's content slot.
    It draws no control and no text of its own but its label.
  - `label` is optional final display text, drawn as the well's kicker in upper case above its content.
    With it the well is a `group` named by it, so a screen reader may read the label twice, as the group's name and as the kicker's text; without it, an unnamed `<div>` with no role.
    The companion passes sentence case.
  - `children` is a content slot whose element is a `<div>`; the well draws the content slot's children in normal flow below its kicker, with no gap of its own, inside its own padding, so the companion adds no padding.
    The companion fills the slot with one element of its own that lays out and spaces its content, as the content-slot rules state.
    Children appended to the slot directly, not inside that one element, lay out in ordinary block and inline flow: inline ones share a line and block ones keep their own margins.
  - The label is drawn by a `Kicker` as `p`, so the `Kicker` group's type and grounds apply; it is not a heading.
  - Its fill is `--fab-bg-1` inside a 1px `--fab-border` edge, or `--fab-bg-2` inside a Fabricate dialog.
    A Fabricate dialog is the shared `Modal`, drawn in Fabricate's own windows or mounted as the published `Modal`, whose body is itself `--fab-bg-1`; a Foundry DialogV2 is not one.
    It states no ink or type, so its content inherits the Fabricate window's ink from `target`, and a `Kicker` clears 4.5:1 on either untoned fill.
  - `tone` is `warning`, `success`, `accent` or `info`; absent, or any other value, draws no tone, and nothing is coerced.
    It draws the well's edge in the tone's border colour on the tone's translucent soft fill, in place of either fill, inside a Fabricate dialog too, so the well is tinted over the ground it sits on, as a toned `InspectorCard` is; under forced colours a toned well also draws a second 1px edge inset in its padding.
    Colour is never the only carrier of the state, and a tone's edge falls short of 3:1 as the card's does, so the companion says the state in words in what it draws in the well.
    A toned well's label inks `--fab-text-secondary`, which clears 4.5:1 on every tone's fill over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, because the kicker's muted ink falls short there.
    `--fab-text-muted` text of the companion's own falls short of 4.5:1 on a toned fill over `--fab-bg-1` and `--fab-surface` in one palette, over `--fab-bg-0` in one at every tone but `success`, and over `--fab-bg-2` in five or six, so the companion draws small text in a toned well in `--fab-text` or `--fab-text-secondary`.
  - A Fabricate that predates `tone` refuses it with `"tone" is not a data attribute`, and `describe('Well').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `title` is optional final display text, drawn as one plain line below the kicker, or at the well's head without one, at 12px and weight 600 in the default ink; it is not a heading and not a live region.
    It describes the well through `aria-describedby` and never names it, so a well with only a title stays an unnamed `<div>`, and a well without one draws exactly what it drew before.
    A Fabricate that predates `title` refuses it with `"title" is not a data attribute`; adding it is additive, and the entry stays at `version` 1.
  - A well is never nested in a well: the design system has two container levels, the card and the well.
    Fabricate does not refuse a well nested in a well; the group only says not to.
  - Rest `data-*` attributes land on the well's root.
  - It is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, but for its fill inside a Fabricate dialog.
  - The well never moves its content slot while it is requested, and an `update` that adds or drops `label` keeps the slot in place.
  - Fabricate draws nothing focusable in the well: an `update` keeps the well and its content slot, so focus stays on a control the companion drew there; `destroy` removes them, so where that control holds focus the companion moves focus first.
- **`Callout`.**
  - It is the design system's callout: a standing statement, a rule or fact that is always true and stays put, beside a leading glyph in a rounded strip.
    It is never a live region and announces nothing, on mount or on `update`: a note the reader must hear when it appears is a `Notice`.
  - `tone` is `neutral`, `info`, `accent`, `warning`, `success` or `danger`, and defaults to `neutral`; a tone outside that set draws `neutral`, so a tone added later is additive.
    `info` is a standing note about live state, `warning` a hazard the reader can still avoid, `danger` a standing consequence and `success` a standing confirmation; `accent` is colour alone and says nothing.
    It repaints the edge, the fill, the glyph and the title, and the body keeps its muted ink at every tone.
    Colour is never the only carrier and the glyph is hidden from assistive technology, so the companion's title, text or items state the state in words; the glyph each tone draws by default is private and two tones may share one, so the glyph never tells tones apart.
  - `title` is optional final display text, a short line drawn above the text.
    It is not a heading.
  - `text` is optional final display text, the note's sentence.
  - `icon` is optional Font Awesome classes for the leading glyph, hidden from assistive technology; absent, the tone's own glyph is drawn.
  - `items` is optional and is an array of `{ icon, lead, text }` points drawn under the body as a list: `lead` and `text` are final display text, the lead inked `--fab-text` before the text, and `icon` is Font Awesome classes for the point's glyph, hidden from assistive technology and inked as the leading glyph.
    Every member of an item is optional and draws nothing when absent or empty, an item that is not an object is skipped, and a value that is not an array draws no list.
    The companion passes no other member: one this line does not state is private, and a function in it is M10.
    The lead and the text are drawn one space apart, so the companion punctuates the lead where the run would be ambiguous, as `Moonpetal:` before `one held, two needed`.
    An item with no `icon` releases the glyph column, so its text starts left of its glyph-led siblings', so the companion gives every item of a list an `icon`, or none.
  - `actions` is a content slot whose element is a `<span>`, drawn inside the strip after the body, so a note and the control that answers it are one object.
    At the default placement its host is a row that spaces the content slot's children by `gap`, centres them on one line and never shrinks; unlike a `Notice`'s action it never drops beneath the body, so the body narrows to make room, a long label squeezes it, and the companion keeps what it draws there short.
    Beside the body, the glyph, the body's first line and the label of a `Button` in the host share one baseline, so a one-line note sits centred on its button and a longer one reads down from it.
  - `actionsPlacement` is `'inline'` or `'below'` and defaults to `'inline'`, the row above.
    `'below'` draws the host as a column beneath the glyph and the body, as wide as the strip's content box, which stacks the content slot's children by `gap` and stretches each to that width, for a call to action under its note.
    Any other value draws `'inline'`.
    Under it, a published `Button` the companion mounts with `fullWidth` in a `<span>` of its own in the slot spans the strip, and the body keeps the whole row beside the glyph, at any width the strip is drawn at, 180px included.
    The companion keeps the label short: where the strip is narrower than the label, the label wraps inside the button, and one that wraps onto more lines than the button holds spills past its edges, as the `Button` group states.
    The host follows the body in the DOM at either placement, so a screen reader and the Tab key reach what the companion draws there after the body.
  - A Fabricate that predates `actionsPlacement` refuses it with `"actionsPlacement" is not a data attribute`, and `describe('Callout').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
    The companion fills it with phrasing content, a `<span>` for a mount target, for example of a published `Button`; content there inherits the strip's muted ink and type.
    A published `Button`'s focus ring clears 3:1 against every tone's fill on the four grounds this group names.
    The companion gives that button the `neutral`, `primary`, `warning` or `danger` role, never `ghost` or `dashed`, whose transparent face draws the label in the muted ink, which falls short on a tinted fill as the body does.
  - It draws a `<p>` with no role unless it draws a `title`, an item or the `actions` slot, and then a `<div>` with `role="note"`, because a paragraph cannot hold them.
    With none of `title`, `text` and `items` the strip is a bare glyph that says nothing, so the companion never mounts a callout without one of them; with `actions` alone it is a note holding just the companion's control.
    An `update` that moves it between the two replaces its root element; the mount, its handle and its claim on `target` are unchanged, and while `actions` is requested the root stays the `<div>`, so no `update` moves the slot.
  - Its ink and fill are its own, so it needs no Fabricate ancestor: the body inks `--fab-text-muted` on the tone's translucent fill over `target`'s ground, and the title inks `--fab-text` at `neutral` and the tone's own text ink otherwise; it inherits `target`'s face.
  - The title, an item's lead and the glyphs clear their floors, 4.5:1 for text and 3:1 for a glyph, at every tone in every palette on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and the title does not on `--fab-bg-3`, so the companion draws a callout on those four grounds.
    On a light ground, such as Foundry's light application theme or a light-themed chat card, the translucent fills barely tint it and none of its text clears 4.5:1, so in a window of its own the companion paints `--fab-bg-1` on `target`.
    The body, its text, each item's text and text the companion draws in `actions`, which inherits the same ink, is the muted ink over the tone's fill: it clears 4.5:1 in every palette at `neutral` on those four grounds, at `danger` on `--fab-bg-0`, `--fab-bg-1` and `--fab-surface`, and at `success` on `--fab-bg-0`.
    In the default palette alone it falls short on `--fab-bg-1`, a Fabricate window's own ground, and on `--fab-surface`, at `info` (4.20:1), `accent` (4.08:1), `warning` (4.14:1) and `success` (4.27:1), and on `--fab-bg-0` at `info` (4.49:1), `accent` (4.36:1) and `warning` (4.42:1).
    At every tone but `neutral` it falls short on `--fab-bg-2`, so inside an `InspectorCard`, in up to six of the seven palettes, the default among them; so the companion says in `title` whatever the reader must not miss.
  - Rest `data-*` attributes land on the root.
  - Fabricate draws nothing focusable in the note: an `update` that keeps `actions` keeps its slot, so focus stays on a control the companion drew there; one that omits `actions`, and `destroy`, remove that control, so where it holds focus the companion moves focus first.
- **`IconButton`.**
  - It is the design system's icon button: a native `<button type="button">` whose face is a glyph alone, for a verb its glyph says where a label does not fit, as a row's remove control.
    A verb that needs its word to be understood is a published `Button`.
  - `icon` is required and is the Font Awesome classes of the glyph, as `fas fa-trash`, drawn as an `<i>` hidden from assistive technology; it is the button's whole face.
  - `ariaLabel` is required and is the button's name, final display text naming the verb and what it acts on, as "Remove Iron ingot".
    It is the button's whole accessible name and its tooltip, so a sighted user who cannot read the glyph is shown the words a screen reader speaks.
    A name of white space alone leaves the button with no name and an empty tooltip, so the companion never passes one.
  - `role` is `neutral`, `primary`, `ghost`, `danger` or `ghost-danger`, and defaults to `neutral`; a role outside that set draws `neutral`.
    It is the button's visual role and sets no ARIA role: the button is a native `<button>` whatever `role` says.
    Each value names a verb, never a colour: `neutral` is the secondary verb.
    `primary` the leading verb of its cluster.
    `ghost` the quiet verb, drawn with no edge or fill at rest, for a control repeated on every row of a list.
    `danger` the destructive verb.
    And `ghost-danger` the destructive verb repeated on every row, as a row's delete.
    A visual role is drawn and never announced, so a destructive role needs the verb in `ariaLabel`: "Delete Iron ingot", never "Iron ingot".
    The companion confirms a destructive press in a dialog of Foundry's before anything is written.
  - `size` is `''`, `'20'`, `'22'`, `'24'`, `'26'` or `'28'`, a string, and defaults to `''`: `''` draws the default rung, and `'20'`, `'22'`, `'24'`, `'26'` and `'28'` a square of that many pixels at every role; what it draws for any other value is private.
    `'20'` and `'22'` draw the button below the 24px pointer target floor (WCAG 2.2 success criterion 2.5.8), so Fabricate widens its pointer target to 24 by 24 CSS pixels about its centre, 2px past each edge at `'20'` and 1px at `'22'`, without moving the button or anything beside it; the keyboard ring is drawn from the button's own edge, as at every rung.
    The widened target takes the pointer from whatever it overlaps, so the companion stands two such buttons at least 4px apart at either rung, which also keeps their keyboard rings from crowding, puts nothing of its own into that margin, and leaves the margin inside any edge of its own that clips, which the ring's 4px already asks.
  - `disabled` is `true` or `false`.
    `true` draws the button as unavailable, takes it out of the tab order and stops every press, so `onclick` is not called.
    Fabricate coerces no `disabled` to a boolean, so only `true` and `false` are in the contract.
    The companion never passes `true` while the button holds focus, as Interactive components states.
  - `onclick` is a required callback, called with no argument each time the button is pressed, each repeat of a held Enter key included.
  - `aria-expanded` is `true` or `false`, and is an `aria` key: Fabricate writes it on the button.
    It is for a button whose press shows and hides a region the companion draws, as the `Button` group states; the name is the same in both states, and the companion omits the key on a button that does no such thing.
    Its glyph may follow the state: the companion passes the other `icon` in the same `update`, as `fas fa-chevron-up` while the region is shown.
  - The tooltip is `ariaLabel`, plain text that is never read as HTML.
    Fabricate writes it as `data-tooltip-text` on the button in every mount, and Foundry's own hover listener shows it after a delay while the pointer rests on the button.
    Under keyboard focus, and only under `:focus-visible`, Fabricate opens the same tooltip itself through `game.tooltip`, which it reads when the focus arrives, and closes it on blur, a press, Escape, `destroy` and an `update` that changes `ariaLabel` or passes `disabled: true`; it closes only its own tooltip, and Escape still reaches a companion's `keydown` listener above `target`.
    While either tooltip is open, the one hover shows or the one keyboard focus opens, Foundry sets `aria-describedby` to `tooltip` on the button and removes it when the tooltip closes, so a screen reader may read the name a second time as its description.
    A companion cannot suppress that second reading at version 1, so it keeps `ariaLabel` a short verb phrase.
  - `description` is optional final display text, the button's accessible description, drawn and held as the `Button` group states: inside the button, hidden from every user and named in its `aria-describedby`, after `tooltip` while either tooltip is open, so a screen reader may read the name again and then the description, and alone once it has closed; a value that is not a string, or is blank, writes none.
    It is not the tooltip, which stays `ariaLabel`, and a disabled button keeps it.
  - Rest `data-*` attributes land on the button itself, so `data-keyboard-focus`, `data-action`, `data-cursor`, every `data-tooltip` name, and the two names Fabricate's own stylesheet reads off its own buttons, `data-validation-focused` and `data-essence-sort-direction`, are refused (M13).
    That includes `data-tooltip-text`, so the tooltip says only what `ariaLabel` says.
    `data-locked` is refused too (M13), because Foundry pins a copy of any tooltip it opens on an element carrying `data-locked`, and the closes this group states never reach that copy.
  - Its face and ring come from Fabricate's module sheet, and it is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
    The companion gives `target` `display: flex` and aligns its own content to the button by centring.
  - The button is the only focusable element Fabricate draws in `target`, inside the standalone style root in a target with no Fabricate root, so `target.querySelector('button')` reaches it.
    An `update` keeps the same button, so focus stays on it; `destroy` removes it, so where it holds focus the companion moves focus first.
  - The keyboard ring is the accent, 2px wide and 2px clear of the button, so it reaches 4px beyond the button on every side, and the companion leaves that much inside any edge of its own that clips.
    The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, and falls short against `--fab-bg-3` in two, so the companion mounts the button on one of those four grounds.
- **`EditorTabs`.**
  - It is the design system's tab strip (`<TabBar>` in the library): a `role="tablist"` row of native `<button type="button">` tabs, one for each item of `tabs`, for moving between panels the companion draws.
    It draws no panel and no padlock; a tab draws no mark but its `count` and the marks `badges` gives it, and no description but under `annotated`.
  - `tabs` is required and is an array of `{ id, label, icon, count, ariaLabel, tooltip }` items, one tab each, drawn in that order.
    `id` is required and is an id-safe token of letters, digits, `-` and `_`, unique in the strip, as `inputs`; Fabricate builds ids from it and checks nothing about it.
    `label` is required and is final display text, the tab's visible text and its accessible name, which a `count` follows; a label of white space alone leaves the tab with no name, so the companion never passes one.
    `icon` is optional Font Awesome classes for a glyph drawn before the label, hidden from assistive technology.
    `count` is optional and is a whole number of 0 or more, as `2`, drawn after the label as the strip's record count, a small muted numeral in the mono face, on the selected tab as on any other.
    A tab with a `count` is named its label, a comma, a space and the count's digits, as "Factions, 2", and the numeral itself is hidden from assistive technology, so the count is read once; Fabricate adds no word, so the name reads alike in every language.
    A `count` of 0 is drawn and named, so the companion omits `count` on a tab with nothing to count; a large count is drawn in full, in digits with no grouping, as `1250`, and never capped, up to `Number.MAX_SAFE_INTEGER`, above which a count draws nothing.
    A `count` that is not a whole number from 0 to `Number.MAX_SAFE_INTEGER`, a numeric string such as `'2'`, a negative, a fraction, `NaN` and `Infinity` among them, draws nothing, adds nothing to the name and is not refused.
    The numeral's muted ink clears 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, on a selected, an unselected and a hovered tab alike; under forced colours it is drawn in the system text colour, and it never marks the selection.
    An item's `ariaLabel` and `tooltip` are read only under `annotated`, as it states; an item's other members are dropped and never drawn, as the publishable subset states, and a function in one is M10.
    Naming `count` is additive, and `EditorTabs`' `version` stays 1: before it `count` was a private member that drew nothing.
    A Fabricate that predates it draws no count and refuses none, and `describe` names no item member, so a companion puts a count a reader must have in the panel too.
  - `activeTab` is the `id` of the selected tab and defaults to `''`: that tab is drawn selected, carries `aria-selected="true"` and is the strip's one tab stop, with `tabindex="0"` where every other tab has `-1`; when it names no item no tab is selected and the first tab is the tab stop.
  - `onSelect` is a required callback, called with one argument, the `id` of the tab a press or a key reaches, the selected tab's included.
    The strip holds no selection: it draws a tab selected only once an `update` passes that `id` as `activeTab`, so the companion makes that `update` from inside `onSelect`, before any `await`.
    Until that `update`, focus rests on a tab drawn unselected with `tabindex="-1"` while the previous tab stays the tab stop; a companion that declines a selection moves focus back to the tab stop.
  - `ariaLabel` is required and is the strip's name, final display text, as "Reagent sections".
  - `idStem` is required and is the stem of every id the strip writes: a tab's `id` is `<idStem>-tab-<id>`, and its `aria-controls` names `<idStem>-panel-<id>`.
    Fabricate builds ids from it, so the companion makes it unique in the document with its module id, as `acme-reagents`.
    The companion draws each panel outside `target`, after it in document order so `Tab` moves from the tab into the panel, with `id="<idStem>-panel-<id>"`, `role="tabpanel"` and `aria-labelledby="<idStem>-tab-<id>"`, and gives it `tabindex="0"` when it holds no focusable element.
  - `activePanelOnly` is `true` or `false` and defaults to `false`: `true` writes `aria-controls` on the selected tab alone, for a companion that draws one panel at a time; with `false` every tab writes it, so every panel it names exists in the document, or a screen reader may report the relationship as broken.
  - `badges` is a plain object keyed by tab `id`, each value one mark or an array of marks, drawn after the tab's label and its `count`, in that order; a tab it names no mark for draws none.
    A mark is a string or a number, drawn as an `'issue'` mark of that text, or a plain object `{ vehicle, label, tone, name, suppressZero }`.
    Its `vehicle` is `'count'`, a bare muted numeral as a tab's own `count` is drawn, `'issue'`, a filled chip in the mono face toned by `tone`, or `'dot'`, a 6px warning-filled dot; any other value, or none, draws `'issue'`.
    Its `label` is the mark's text, a string or a number; a `'count'` or `'issue'` mark whose `label` is absent, `null` or `''` draws nothing, and so does one whose `label` is `0` unless its `suppressZero` is `false`.
    A mark's other members are private and unsupported, `value` among them, which Fabricate's own callers write in place of `label`, so pass `label`.
    Its `tone` is `'neutral'`, `'success'`, `'positive'`, `'warning'` or `'danger'` and colours an `'issue'` chip alone; a mark with no `tone` is `'danger'` on the tab whose `id` is `validation` and `'neutral'` on any other, and any other value draws `'neutral'`.
    Its `name` is final display text, the mark's accessible name: a mark with no readable text, the `'dot'`, needs `name`, and a dot without one is dropped and never drawn.
    A tab with its own `count` or a named `'count'` mark is named its label, then its own `count`, then each of its marks, joined by a comma and a space, as "Contents, 3 linked recipes": a named mark by its `name`, an unnamed `'issue'` mark toned `'danger'` or `'warning'` with a numeric `label` by its count in Fabricate's English words, as "1 blocking", and any other mark by its `label`; any other tab is named by its content, where a named mark is read as its `name` and an unnamed `'count'` or `'issue'` mark as its text.
    On the tab whose `id` is `validation`, when a mark it carries is not named and each mark not named reads as an `'issue'` mark toned `'danger'` or `'warning'` with a numeric `label`, the tab is named its label followed by each mark in turn, a named mark by its `name` and each other by its count in Fabricate's English words, as "Validation, 2 blocking, 1 warning", so severity is not told by colour alone; a published mount has no localizer, so the companion names each mark in the world's language where those words must not be English.
  - `annotated` is `true` or `false` and defaults to `false`: `true` reads each tab's `ariaLabel` and `tooltip`, and with `false` the strip draws neither.
    A tab's `ariaLabel` is final display text that replaces the tab's accessible name, its `count` and its marks' names included, and contains the tab's visible `label`, which Fabricate does not check.
    A tab's `tooltip` is final display text, its description: Fabricate draws it in `target`, after the tablist, as a `role="tooltip"` element the tab's `aria-describedby` names, and shows it while the pointer rests on the tab or on it, else while the tab holds focus, and keeps it shown for 150ms after the pointer leaves either.
    The description is drawn above its tab, start-aligned to it and held inside `target`'s nearest positioned ancestor, so the companion positions `target`, at most `min(260px, 100%)` wide; it takes no focus, and Escape hides it until that tab is next hovered or focused.
  - `danger` is `true` or `false` and defaults to `false`: `true` draws a tab that carries an `'issue'` mark toned `'danger'` in the danger ink, and, while it is selected, its underline in the danger rule colour.
  - `fill` is `true` or `false` and defaults to `false`: `true` draws the strip across the full width of `target` with every tab taking an equal share of it, its content centred, and a tab's own `count` and marks keep their size.
    A filled strip never wraps onto a further row: a label wider than its tab's share is cut with an ellipsis, and carries its full text as its `title`, so a pointer reads it.
    `fill` changes no id, role, name, tab stop, mark or key, so a strip filled is read and moved through as one that is not, and `false` draws the strip as before.
  - The strip is horizontal and selects as focus moves: `ArrowRight` and `ArrowLeft` move focus to the next and the previous tab, wrapping at either end, `Home` to the first and `End` to the last, and then call `onSelect` with the `id` of the tab focus reached.
    Those four keys have their default prevented and still bubble to a companion's `keydown` listener above `target`; the strip handles no other key, so `ArrowUp` and `ArrowDown` move nothing, and `Enter` and `Space` press the focused tab as a native button does.
    A key pressed with `Alt`, `Ctrl` or `Meta` held is left to the platform, so `Alt+ArrowLeft` still goes back where the browser binds it.
    A press, by pointer, `Enter` or `Space`, focuses its tab and then calls `onSelect`.
  - Focus moves only among the strip's tabs, on a press and on those four keys, and never out of `target`.
    To return focus to the strip, the companion focuses `target.querySelector('[role="tab"][tabindex="0"]')`, the strip's one tab stop: the selected tab, or the first tab when `activeTab` names none.
  - An `update` keeps every tab whose `id` it keeps, so focus stays on it; one that drops the focused tab's item, and `destroy`, remove that tab, so where it holds focus the companion moves focus first.
  - Without a shown description the strip adds no listener of its own to the document and stops the propagation of no key, so wherever the pointer rests, Escape reaches the companion's `keydown` listeners on its path, the document's among them.
    While a description the pointer called up is shown and no tab holds focus, the strip listens on its document in the capture phase, and an Escape there hides the description and stops that key's propagation, so no `keydown` listener of the companion's receives it; an Escape pressed on a tab hides the description and still bubbles.
  - Rest `data-*` attributes land on the tablist, never on a tab.
  - Its row, its tabs and their ring come from Fabricate's module sheet, and it is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
    The row wraps onto a further row when `target` is narrower than its tabs, unless `fill` is `true`, which never wraps.
    An empty `tabs` draws the named tablist with no tab, so pass at least one item where the strip must be reachable.
  - The keyboard ring is the accent, 2px wide and 2px clear of the tab, so it reaches 4px beyond the tab on every side, and the companion leaves that much inside any edge of its own that clips.
    The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, and falls short against `--fab-bg-3` in two, so the companion mounts the strip on one of those four grounds.
  - Under forced colours the reader's colours repaint every tab's border in the text colour, so the selected tab's indicator is drawn in `Highlight` and 4px thick against the others' 2px, in a box of the same height, and the selected tab is told from the others by that indicator and not by its weight.
- **`RadioCardGroup`.**
  - It is the design system's option cards (`<OptionCards>` in the library): a named `<fieldset>` of cards, one for each item of `options`, each holding a native `<input type="radio">`, for one choice among a few options.
  - `options` is required and is an array of `{ value, label, description, example, badge, icon }` items, one card each, drawn in that order.
    Each `value` is required and is a non-empty string, unique in the group; a list with a duplicate is unsupported and how it draws is private.
    Each `label` is required and is final display text, the radio's whole name; a label of white space alone leaves the radio with no name, so the companion never passes one.
    Each `description` is optional final display text drawn beneath the label, which describes the radio.
    Each `example` is optional final display text drawn as a third line beneath the description, which describes the radio.
    Each `badge` is optional and is `{ label, tone }`: `label` is final display text drawn in a chip beside the label, which describes the radio and never joins its name, and a `badge` whose `label` is not a non-empty string draws none.
    A badge's `tone` is optional and is `'positive'`, `'warning'`, `'info'`, `'danger'`, `'accent'` or `'secondary'`, the chip's colour family; any other value draws `'secondary'`.
    A radio's description reads its badge, description, example, reason and option body in that order, whichever render.
    A badge's ink clears 4.5:1 on a card's rest ground and on a chosen card's in every palette, and a disabled option dims its badge with its label.
    Each `icon` is optional Font Awesome classes for a glyph drawn in a chip, hidden from assistive technology.
    An item's other members, and a `badge`'s, are private and Fabricate draws nothing from them; a function in one is M10.
    Naming `example` and `badge` is additive, and `RadioCardGroup`'s `version` stays 1: before them both were private members that drew nothing.
    A Fabricate that predates them draws neither and refuses neither, and `describe` names no item member, so a companion puts text a reader must have in `label` or `description` too.
  - `value` is the chosen option's `value` and defaults to `''`: that option's card is drawn chosen and its radio checked, and a `value` that names no option leaves no card chosen.
  - `onChange` is a required callback, called with one argument, the chosen option's `value`, a string, when a press or a key checks a radio; it is never called for a disabled option or a disabled group, and a press on the chosen card calls nothing, because a checked radio fires no `change`.
    When `onChange` returns, or throws, Fabricate checks the radio of the mount's `value` again, so to accept a choice the companion makes the `update` that passes it from inside `onChange`, before any `await`, and the new card is drawn chosen; a choice the companion declines leaves the previous card chosen.
  - `legend` is required and is the fieldset's name, final display text drawn visually hidden unless `legendVisible` is `true`; a legend of white space alone leaves the fieldset with no name, so the companion never passes one.
  - `legendVisible` is a boolean: `true` draws the legend on screen above the cards, in the muted ink, uppercase and bold, a chip gap above them, so the group's own name is its visible caption and the companion draws no caption beside it; any other value keeps the legend visually hidden.
  - `hint` is final display text drawn under the legend, above the cards, as a warning note with a warning glyph and `role="note"`, for a consequence the user reads before choosing, and it is the first of the fieldset's descriptions, through its `aria-describedby`; an empty string draws none.
    The note joins no radio's description, so the companion states in it nothing a radio's own text must carry.
  - `layout` is `'row'` or `'stacked'` and defaults to `'row'`: the chip beside a card's text, or above it.
  - `density` is `'card'` or `'compact'` and defaults to `'card'`: `'compact'` draws each card as a row at least 28px tall with a 7px corner, for a list of short options, and any other value draws the card.
    An icon, description, example, badge or reason is still drawn there and makes its row taller.
    A Fabricate that predates `density` refuses it with `"density" is not a data attribute`, and `describe('RadioCardGroup').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `columns` is `1`, `2` or `3` and defaults to `2`, the cards' tracks per row; any other value is private.
  - `disabled` is `true` or `false` and defaults to `false`: `true` disables every radio natively.
  - `disabledOptions` is an array of `{ value, reason }` items, each disabling the option it names, and `reason` is required non-empty final display text drawn beneath the option's description inside its card, never dimmed, and added to the radio's `aria-describedby`.
    An item that names no option is ignored, and where a value is named twice the first non-empty reason wins.
  - `activation` is `'automatic'` or `'manual'` and defaults to `'automatic'`: whether a key that moves focus also chooses.
    Only the exact string `'manual'` draws a manual group, and any other value, `'Manual'` and `true` among them, draws an automatic one.
    `columns`, `layout`, `disabled` and `disabledOptions` draw and disable the same under either.
    A Fabricate that predates `activation` refuses it with `"activation" is not a data attribute`, and `describe('RadioCardGroup').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `multiple` is `true` or `false` and defaults to `false`: `true` draws a checkbox in each card in place of the radio, the design system's selection box, for several choices among a few options, and only the exact `true` draws it.
    Each checkbox is named by its option's `label` and described as a radio is, carries the group's private `name`, and is its own Tab stop, so the arrow keys move nothing and `Space` or a press checks or clears it.
    `value` under `multiple` is an array of the chosen options' values, each card whose `value` it holds drawn chosen; a `value` that is not an array chooses none, and an entry naming no option is kept and draws nothing.
    `onChange` under `multiple` is called with one argument, a new array: `value` with the pressed option's `value` appended, or with each entry of it removed, and after it returns, or throws, every checkbox is drawn as the mount's `value` says, so a change the companion declines leaves each box as it was.
    `activation` beside `multiple` `true` is refused with `"activation" is refused when "multiple" is true` (M23).
  - `max` is a positive whole number and is optional: under `multiple`, once `value` names `max` options or more, each counted once, every card it does not hold is disabled natively and each it holds stays enabled, so a pick is cleared before another is made; an entry naming no option, or a repeat, takes no place under the cap, and any other `max` sets no cap.
    A `value` already naming more options than `max` is drawn as given, and no further card can be picked.
  - `capReason` is optional final display text that joins the group description while the cap disables a card with no reason of its own; a card `disabledOptions` names draws its own reason instead, and a card the cap alone disables draws none, its box described by the group's note as well because a disabled box leaves the Tab order.
  - `countTemplate` is optional final display text over `{picked}`, how many options `value` names, each once, and `{max}`, drawn under `multiple` with a cap as a visible note above the cards that describes the fieldset and is announced politely and whole when it changes; with no cap it draws nothing, an empty note stays in the accessibility tree hidden from view, and with neither `countTemplate` nor `capReason` the group draws no note.
    Naming `multiple`, `max`, `capReason` and `countTemplate` is additive, and the entry stays at `version` 1; a Fabricate that predates one refuses it with `"<key>" is not a data attribute`, which `describe` shows by leaving the key out of `props`.
    The box's keyboard ring is the accent, 2px wide and 2px clear of the box, and clears 3:1 on the grounds the radio's ring does.
  - In an automatic group each control is a native radio, so the group consumes no key itself: the platform's radio group moves focus to the next or the previous enabled radio on the arrow keys, wrapping at either end and skipping a disabled one, and checks it, and `Space` checks the focused radio.
    Each such check fires `change`, which calls `onChange`, and every key still bubbles to a companion's `keydown` listener above `target`.
  - In a manual group the arrow keys, Home and End move focus and choose nothing, so a companion that writes a persisted setting on each choice is told of a choice only when the user makes one.
    Fabricate prevents those keys' default and moves focus itself: ArrowDown and ArrowRight to the next enabled radio, ArrowUp and ArrowLeft to the previous one, wrapping at either end and skipping a disabled one, ArrowLeft and ArrowRight swapped where the radios' `direction` is `rtl`, and Home and End to the first and last enabled radio.
    `Space` checks the focused radio, as the platform does, and Enter is held from the platform and checks it too, once per press and never on a held key's repeat, so either, or a press, calls `onChange` once with its `value`, and neither calls anything on the checked radio.
    A key held with Alt, Ctrl or Meta, and every other key, is the platform's, and every key still bubbles to a companion's `keydown` listener above `target`.
    This departs from the WAI-ARIA radio group pattern, where an arrow key checks the radio it reaches: the radios keep the native roles, so Chromium's accessibility tree has a `group` named by the legend holding `radio`s named by their labels, and the radio an arrow key reaches is focused and states `checked` false until `Space` or Enter chooses it, which is what a screen reader is given to announce; no screen reader was tested.
    The focused radio's keyboard ring and the chosen card's 4px radio edge, accent border and ground are different shapes, so focus on an unchosen card is told from the choice without colour, and both shapes hold under forced colours.
  - Focus moves only among one group's radios, by the platform's own handling or, in a manual group, Fabricate's, and never out of `target`.
    Tab reaches either group at the platform's stop: in Chromium the checked radio, or with none checked the first enabled radio and later the one focus last left; in a manual group Chromium's Shift+Tab from a radio an arrow key reached stops on the checked radio before it leaves the group.
This key handling was measured in Chromium alone: that preventing an arrow key's default also stops Firefox and Safari checking the radio, and where their Tab stops fall, is untested.
    To return focus to the group, the companion focuses `target.querySelector('input[type="radio"]:checked')`, or the first enabled radio when no option is chosen.
    After a key, a declined choice leaves focus on the radio the key reached, drawn unchecked, so the companion moves focus to `target.querySelector('input[type="radio"]:checked')` after declining one.
    In a host that replaces its content on render (a DialogV2, a Handlebars part, or a `submitOnChange` sheet that renders again after the update a choice causes) the radios are new elements after every render: the companion notes in `_preRender` whether focus was inside `target` and, after mounting again in `_onRender`, focuses `target.querySelector('input[type="radio"]:checked')`, or the first enabled radio when none is checked.
    An `update` that sets `disabled`, or names the focused radio's option in `disabledOptions`, disables the radio holding focus, and the platform moves focus to the document body, where Foundry's keybindings hear Escape and the arrow keys, so the companion moves focus first.
  - Each choice fires a bubbling `change`, so a form with `submitOnChange` submits on every choice.
    The radios carry a private `name`, unique to the mount, so the chosen value appears under that name in a form's data, except while the group is disabled, and a document sheet's schema discards the key: the companion reads the choice from `onChange`, never from the form.
    An automatic group consumes no key, so where the platform applies implicit submission to a focused radio, Enter submits the `<form>` it is in; the companion mounts it in no form whose submit it does not want, or makes it manual, whose Enter submits nothing.
  - Rest `data-*` attributes land on the fieldset, never on a card or a radio.
  - Its cards, chips and radios come from Fabricate's module sheet, rooted at `.fabricate-option-cards`, and it is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
    It reflows to fewer tracks only under a Fabricate host that names `fabricate-option-host`, a name the companion gives no element, so under the standalone style root it never reflows and the companion chooses `columns` for the width of `target`; when and how it reflows is private.
    An empty `options` draws the named fieldset with no card and no radio, so nothing inside `target` takes focus; the companion passes at least one option where the group must be reachable.
  - The radio's keyboard ring is the accent, 2px wide and 2px clear, drawn on the card's own ground.
    The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, and against a chosen card's `--fab-surface-soft` over `--fab-bg-2`, in every palette, and falls short against `--fab-bg-3` in two, so the companion mounts the group on one of those four grounds.
- **Private:** `Field`'s gap, its type figures beyond the column's, the chrome's figures and colours beyond what its group states, and how Fabricate redraws a field and its control in its own rows, cards and rails.
  `Well`'s padding and corner figures, the space below its label, and how Fabricate draws a well in its own option groups and roll prompt.
  `Callout`'s padding, corner, edge, gap and type figures, the glyph each tone draws by default, its `data-callout-*` attributes, and how Fabricate lays a callout out in its own entries and cards.
  `IconButton`'s default rung's side, its corner and glyph size, each role's colours and edge beyond what its group states, the delay before Foundry shows its hover tooltip, and how Fabricate redraws an icon button in its own rows, pager and inspectors.
  `EditorTabs`' padding, rule, type and colour figures beyond what its group states, and how Fabricate draws a tab strip in its own editors.
  `RadioCardGroup`'s card, chip, radio and type figures, its `data-radio-card-*` and `data-tool-choice-*` hooks, the width it reflows at, and how Fabricate draws option cards in its own editors.

### SegmentedControl

Each group states the accepted values of every key that entry publishes.

- **`SegmentedControl`.**
  - It is the design system's segmented control (`<Segmented>` in the library): a `role="radiogroup"` track of native radios, each behind a label segment, one for each item of `options`, drawn in that order.
  - `options` is required and is an array of `{ value, label, ariaLabel, title, icon, variant, disabled }` items.
    `value` is required, a string or a number, unique in the control; a list with a duplicate is unsupported and how it draws is private.
    `label` is required and is final display text, the segment's whole visible text and its radio's accessible name; a label of white space alone leaves the radio with no name, so the companion never passes one.
    `ariaLabel` is optional final display text, the option's accessible name in place of `label`, for state the segment shows by its look alone, such as who chose it; the radio states its own checked state, so the companion leaves that out.
    Fabricate writes a non-blank string as the radio's `aria-label`, and writes none for a blank string or any other value, so `label` names the radio.
    It must contain `label`'s words as one run of whole words, as `Button`'s `ariaLabel` must contain its label, so a speech-input user who says the words they see reaches the option (WCAG 2.2 success criterion 2.5.3); a numeric `label` is held as its digits.
    A `mount` or `update` holding an option whose non-blank `ariaLabel` does not contain it is refused with `"options[<index>].ariaLabel" must contain the text of "options[<index>].label" ("<label>" is not in "<name>")` (M22), naming the first such option, and an `update` leaves the earlier props drawn.
    The companion builds it by inserting the label string itself, as `format('{label}, chosen by {name}', { label, name })` with a format of its own, and puts the label first where the language allows.
    Chromium's own accessibility tree names each radio by its `ariaLabel`, or by its `label` without one, and Playwright's accessibility snapshot of the focused radio shows that name as the arrow keys reach it; no screen reader was tested.
    `title` is optional text, final display text, a hint about the option; Fabricate writes it as the segment's `data-tooltip-text`, never as a native `title`, so Foundry's own hover listener shows it as plain text, never read as HTML, after a delay while the pointer rests on the segment.
    It is never the radio's accessible name, which stays `label`, and it changes nothing about the radiogroup's roles, states or keys.
    Fabricate also writes it as the radio's accessible description: the radio carries `aria-describedby` naming a hidden node outside the label that holds the hint, with an id built from the mount and the option's position.
    A screen reader is meant to announce the hint after the name, so a keyboard, touch or screen-reader user reaches it.
    Chromium's own accessibility tree gives each hinted radio the hint as its description and leaves its name as it was, and no screen reader was tested.
    Fabricate opens no tooltip under keyboard focus, so a sighted keyboard or touch user is not shown it: a hint such a user needs goes in `label` or in text beside the control.
    A Fabricate that predates the description gives the hint to the pointer only.
    A `title` that is not a string, or is white space alone, draws no tooltip and no description.
    `icon` is optional Font Awesome classes for a glyph drawn before the label, hidden from assistive technology.
    `variant` is optional and is `'info'`, which draws that option's segment in the info tint while it is the selected one, in a control with no `tone` or with an `'accent'` or `'accent-soft'` one; under `tone: 'info'` the selected segment is solid info either way, and any other value is private.
    `disabled: true` disables that option's radio natively, so the arrow keys skip it and it never calls `onChange`.
    An item's other members are private, and a companion passes none; a function in one is M10.
    Among them `count` and `badge` draw a tally beside the label that an `ariaLabel`, as the radio's name, leaves out; publishing either later holds `ariaLabel` to containing it too, or adds it to the name.
  - `value` is the `value` of the selected option and defaults to `''`.
    It is compared with `===`, so `'10'` selects no option whose `value` is `10`, and a `value` that names no option leaves no segment selected.
  - `onChange` is a required callback, called with one argument, the `value` of the option a press or a key reaches; a press on the selected segment calls nothing, because a checked radio fires no `change`.
    The control holds no selection: it draws a segment selected only once an `update` passes that option's `value`, so the companion makes that `update` from inside `onChange`, before any `await`.
    The platform checks the reached radio first; when `onChange` returns, Fabricate sets the check back on the radio of `value`, inside that same `change`, so a declined change leaves the previous radio checked.
    Focus stays on the reached radio, drawn unchecked, so a companion that declines moves focus to `target.querySelector('input[type="radio"]:checked')`.
  - `ariaLabel` is required and is the radiogroup's name, final display text.
  - `fill` is `true` or `false` and defaults to `false`: `true` stretches the track across `target` and gives every segment an equal share.
  - `density` is `'default'`, `'compact'`, `'field'` or `'inline'` and defaults to `'default'`; any other value is private.
    `'compact'` and `'field'` draw the track on the `--fab-bg-1` fill, with smaller segments in a looser well, each taking an equal share, and `'field'` also edges the selected segment in the accent border.
    Neither sets the height of a card or panel the companion draws around the control, so the companion sizes that itself.
  - `tone` is `'accent'`, `'accent-soft'` or `'info'` and defaults to none: `'accent'` fills the selected segment solid in the accent and `'info'` in the info colour, each leaving the other segments bare, and `'accent-soft'` tints it softly in the accent; any other value is private.
    An `'accent'` or `'accent-soft'` control draws such an option in the info tint, not in its own.
  - `shape` is `'pill'` or absent: `'pill'` draws the segments as separate pills, with no fill, edge or padding on the track; any other value is private.
  - `surface` is `'default'` or `'panel'` and defaults to `'default'`: `'panel'` fills the track with `--fab-bg-0`, one step below a `--fab-bg-1` panel, under every `density`, `tone` and `size`, and changes no segment, height or ring.
    The `'pill'` shape draws no track fill, so `'panel'` draws nothing there.
    Any other value, `'Panel'`, `true` and `'false'` among them, draws the default track.
  - `size` is `34` or `'34'`, a number or its string, and defaults to none: `34` draws the track 34px tall, its border included, and stretches each segment to fill it inside the density's padding, so the control lines up with a 34px `Field` or `Button` beside it; any other value, `35` and `'34px'` among them, draws the density's own height.
    Without `size` the `'inline'` density draws a 30px track and `'compact'` and `'field'` a 36px one, and the `'default'` density's height follows the type size and is private; the `'pill'` shape drops the track's padding, so it draws `'inline'` at 26px and `'compact'` and `'field'` at 28px, and `size: 34` still draws 34px there.
  - Naming `density`'s `'compact'` and `'field'` values and an option's `title` is additive, and `SegmentedControl`'s `version` stays 1: no key is new, so no Fabricate refuses either.
    A Fabricate that predates them draws a `'compact'` or `'field'` `density` as it does now, without having promised it, and ignores a `title`, and `describe` names the same props before and after, so a companion that relies on either requires the Fabricate release that publishes them.
  - Naming `tone`, `shape` and an option's `variant` is additive, and `SegmentedControl`'s `version` stays 1: before them `tone` and `shape` were refused as rest keys (M13) and `variant` was private.
    A Fabricate that predates them refuses `tone` and `shape`, and `describe` names them only once the running Fabricate publishes them, so a companion that passes either reads `describe('SegmentedControl')` first.
    A `describe` that names `tone` is from a Fabricate that keeps a `variant`'s tint in an accent track.
  - Naming `surface`, `size` and an option's `ariaLabel` is additive, and `SegmentedControl`'s `version` stays 1: a Fabricate that predates them refuses `surface` and `size` as rest keys (M13), and names each radio by its `label` whatever its option's `ariaLabel`, so a companion that passes any of the three reads `describe('SegmentedControl').props.surface` first.
  - The radios share one name Fabricate makes unique to the mount, so two controls never uncheck each other.
  - Fabricate handles and stops no key: the platform moves focus and the check to the next or previous enabled radio on the arrow keys, wrapping, and Space checks the focused radio, each check calling `onChange`.
    Focus moves only among one control's radios and never out of `target`.
    To return focus to the control, the companion focuses `target.querySelector('input[type="radio"]:checked')`, or the first enabled radio when no option is selected.
  - A pointer press on a segment bubbles two `click`s, the label's and the one it forwards to the radio, and an arrow key may bubble one from the radio it reaches; a companion counts choices from `onChange`, never from `click`.
  - An `update` keeps every radio whose option it keeps, so focus stays on it; one that drops the focused radio's option, and `destroy`, take focus from it, and one that disables it moves focus to `<body>`, where Foundry's keybindings hear Escape and the arrow keys, so the companion moves focus first.
  - In a host that replaces its content on render (DialogV2, a Handlebars part, a `submitOnChange` sheet that re-renders after the update a change causes) the radios are new elements after every render: the companion notes in `_preRender` whether focus was inside `target` and, after mounting again in `_onRender`, focuses the checked radio, or the first enabled one.
  - Each change fires a bubbling `change`, so a form with `submitOnChange` submits on every change and reads its data inside that `change`, after Fabricate has set the check from `value`.
    The radios carry a private `name` that a document sheet's schema discards, and a form carries the value as a string: Foundry's `FormDataExtended` carries the checked radio's value even while that radio is disabled, as long as another radio of the control is enabled, and a native `FormData` omits a disabled radio; read the choice from `onChange`, never from the form.
    Where the browser's implicit submission covers a focused radio, Enter submits the form through its first submit button, which in `DialogV2.confirm` is Yes, so mount the control in no form whose submit you do not want.
  - Rest `data-*` attributes land on the radiogroup, never on a segment or a radio.
  - It is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
    An empty `options` draws the named radiogroup with no segment and no radio, so nothing inside `target` takes focus; pass at least one option where the control must be reachable.
  - The keyboard ring is the accent, 2px wide and 2px clear of the segment, so it reaches 4px beyond the segment and 1px beyond the track's outer edge, or 3px in the `'pill'` shape, and the companion leaves room for it inside any edge of its own that clips.
    The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, against the track's fill over each, and against the selected segment's fill over the track's or, in the `'pill'` shape, over the ground, in every palette but for the solid fill of the `'accent'` and `'info'` tones, and falls short against `--fab-bg-3` in two, so the companion mounts the control on one of those four grounds.
    With `tone` `'accent'` or `'info'` the ring is not guaranteed against the solid fill of a neighbouring selected segment, which it falls short of in every palette.
    On a `'compact'` or `'field'` track the ring reaches the track's inner edge and no further, so it is drawn over the track's `--fab-bg-1` fill alone.
    The selected state is carried by weight alone under forced colors, in every density, and no test checks forced colors beyond that weight, and by nothing in the `'pill'` shape.
    On the `'panel'` track the idle ink, at rest and under the pointer, and the selected segment's ink on its fill, under no `tone` and each published `tone` and `variant`, clear 4.5:1 in every palette, and the ring clears 3:1 on the track; the track is opaque, so this holds on any of the four grounds, but on `--fab-bg-0` it draws no step below its ground, so the companion mounts it on one of the other three.
    The selected segment's edge, drawn over its own fill, measures 2.09 to 2.86:1 against the `'panel'` track, its fill 1.23 to 1.38:1, and its `--fab-text` ink 1.89 to 2.79:1 against the idle segments' `--fab-text-muted`, across the seven palettes.
    Under forced colors the segments' edges, fills and inks are all system colours, so weight alone (600 against 500) carries the selected state, as on the default track.
- **Private:** `SegmentedControl`'s track and segment figures beyond the heights its group states, each rung's type size, its colours beyond what its group states, what it draws for a private option member, `variant`, `density`, `tone` or `shape` value, and how Fabricate draws a segmented control in its own rows, pager and editors.

### Pagination

Each group states the accepted values of every key that entry publishes.

- **`Pagination`.**
  - It is the design system's pager (`<Pagination>` in the library): a named region holding a range summary, a named navigation of two arrow buttons around a page-position label, and a page-size control, for a list the companion draws a page at a time.
  - It holds no page: it draws the window `totalCount`, `pageSize` and `pageIndex` describe, and the companion draws the rows.
  - `totalCount` is required and is the number of records in the whole list, a whole number of 0 or more.
  - `pageSize` is required and is the number of records on a page, a whole number of 1 or more.
  - `pageIndex` is the zero-based index of the page shown and defaults to `0`.
    The page count is `totalCount` divided by `pageSize`, rounded up, and never less than 1, and the companion keeps `pageIndex` below it.
  - `pageSizeOptions` is required and is an array of whole numbers of 1 or more, the sizes offered.
    The page-size control offers the sorted union of `pageSizeOptions` and `pageSize`, each once, and is not drawn, caption included, while that union holds fewer than two sizes, so `[]` draws none.
    Each size's segment and radio are named by its numeral, the number in digits with no grouping.
  - `onPageChange` is a required callback, called with one argument, the zero-based index of the page an arrow press reaches.
    The Previous arrow is disabled on the first page and the Next arrow on the last, and a disabled arrow calls nothing.
    The pager draws a page only once an `update` passes its index as `pageIndex`, so a second press before that `update` reports the same index again, and a call the companion declines leaves the page drawn as it was.
  - `onPageSizeChange` is a required callback, called with one argument, the size, a number, of the segment a press or a key reaches; a press on the selected size calls nothing.
    The page-size control is a `SegmentedControl`, so the companion makes the `update` that passes the new `pageSize`, and the `pageIndex` it keeps for that size, from inside `onPageSizeChange`, before any `await`.
    A size the companion declines leaves the previous size's radio checked, and focus on the radio the key reached, drawn unchecked.
  - `persistent` is `true` or `false` and defaults to `false`.
    With `true` the pager is always drawn, and an arrow that leads nowhere is disabled.
    With `false` the pager is drawn only while `totalCount` is greater than the smallest of `pageSize` and `pageSizeOptions`, and its navigation only while there is more than one page; otherwise it draws nothing, so `target` is empty under a Fabricate root and holds only the empty standalone style root elsewhere, and nothing inside it takes focus.
    While focus is inside the pager it stays drawn, and it is removed once focus leaves it.
  - `density` is `'default'` or `'compact'` and defaults to `'default'`; any other value is private.
    `'default'` draws the bar on its own `--fab-bg-1` fill.
    `'compact'` draws one transparent row whose page-position label is visually hidden and stays in the accessibility tree, and whose page-size control takes `SegmentedControl`'s `inline` rung.
  - `ariaLabel` and `navLabel` are required and are the region's name and the navigation's name, each final display text.
    Two pagers on one screen take distinct names, because a screen-reader user moves between landmarks by name.
  - `landmarks` is `'both'` or `'nav'` and defaults to `'both'`; a value outside the set draws `'both'`, and nothing is coerced.
  - `ruled` is `true` or `false`, and `true` when absent: only the literal `false` takes the bar's own top rule off, for a pager the companion already frames, as inside a `FilterBar` card, at either `density`, and nothing else about the bar changes; Fabricate coerces nothing, so `'false'` or `0` draws the rule.
  - `edge` is `true` or `false`, and `false` when absent: with `density` `'compact'`, only the literal `true` makes the bar close the companion's frame at the frame's full width, its top rule spanning the frame and the bar padding itself 8px inline and below, so the companion places it flush in the frame rather than inside the frame's own padding; at `'default'`, or with any other value, `'true'` and `1` included, it changes nothing.
  - `showPage` is `true` or `false`, and `false` when absent: with `density` `'compact'` and more than one page, only the literal `true` draws the page-position label, as "Page 1 of 3", between the arrows, in place of its visually hidden form; at `'default'`, with one page, or with any other value, `'true'` and `1` included, it changes nothing.
    The bar takes the width of the box the companion places it in and measures itself: under 400px wide, or 260px with no page-size control, the label goes back to its visually hidden form, still in the accessibility tree, before the range is shortened.
    A `'compact'` bar given less width than its range, arrows and page-size control need shortens the range with an ellipsis, to no less than 60px, and then wraps the page-size control, then the arrows, onto the next row, rather than shrinking the range away.
    `'both'` draws the pager as a region named by `ariaLabel` holding a navigation named by `navLabel`, two landmarks.
    `'nav'` draws the same pager with no region, so its navigation, named by `navLabel`, is its one landmark, for a screen showing several paged lists.
    `ariaLabel` is still required there, and an empty one is refused with `Pagination requires a non-empty "ariaLabel"` (M9), though it names nothing; the companion passes the list's name, as "Recipes", so the pager still reads sensibly if a later `update` draws `'both'`.
    While the navigation is not drawn, as on a single page without `persistent`, a `'nav'` pager adds no landmark.
    The companion gives each such pager's `navLabel` the name of its list, as "Recipe pages", because that is then the only name a screen-reader user moves between.
  - `previousLabel` and `nextLabel` are required and are the arrows' names, final display text.
    Each arrow's name is also its tooltip, shown on hover and under keyboard focus as the `IconButton` group states, the focus Fabricate moves included.
  - `perPageLabel` is required and is the page-size caption, final display text drawn visibly before the control, which names its radiogroup.
    A name or caption of white space alone leaves its element with no name, so the companion never passes one.
  - `perPageAriaLabel` is optional final display text naming the page-size radiogroup in place of the caption, which is still drawn, as "Per page, recipes", so the groups of several pagers take distinct names; a value that is not a string, or is blank, names none, and the caption names the group.
    It must contain `perPageLabel`'s words as one run of whole words, a number by its digits, compared as the `Button` group's `ariaLabel` is (WCAG 2.2 success criterion 2.5.3), and a `mount` or `update` whose non-blank `perPageAriaLabel` does not is refused with `"perPageAriaLabel" must contain the text of "perPageLabel" ("<caption>" is not in "<name>")` (M22).
  - `rangeTemplate` is required and is the summary's template, final display text in which Fabricate replaces `{first}`, `{last}` and `{total}` with the first and last record shown and `totalCount`, as "{first}–{last} of {total} reagents"; with no record shown, `{first}` and `{last}` are both `0`.
  - `pageTemplate` is required and is the page-position template, in which Fabricate replaces `{page}` with the one-based page shown and `{total}` with the page count, as "Page {page} of {total}".
  - Fabricate fills each placeholder of either template with the number in digits, leaves any other `{name}` as written and changes nothing else, so the companion chooses each template's wording, its plural form included, from the `totalCount` it passes.
  - Each arrow is a native `<button type="button">`, so `Enter` and `Space` press it, and the page-size radios take the keys `SegmentedControl`'s group states; Fabricate stops no key, and cancels only a held Enter's repeats on the arrow or page-size radio it moved focus to, as the next bullet states.
  - Focus moves only as the page-size control's group states, except that when an `update` disables or removes the arrow holding focus, and focus has not moved elsewhere meanwhile, Fabricate moves focus to the other arrow while it is enabled, and otherwise to the checked page-size radio while one is drawn.
    So a keyboard user who presses Next onto the last page rests on Previous.
    On the arrow or page-size radio it moved focus to, Fabricate cancels the repeats of an Enter still held from that press until that key is released or Enter is pressed again, so a held Enter stops on the end page rather than walking back.
    With neither to move to, Fabricate takes focus off the arrow, so focus is on the document body, where Foundry's keybindings hear Escape, and a pager that only focus kept drawn is removed; a companion making that `update` moves focus first.
    To return focus to the pager, the companion focuses `target.querySelector('button:not(:disabled), input[type="radio"]:checked')`: the first enabled arrow, else the checked size.
  - An arrow press bubbles one `click`, and the page-size control's clicks are as its group states, so a companion counts page turns from `onPageChange`, never from `click`.
  - An arrow submits no `<form>`.
    A size choice fires a bubbling `change` as `SegmentedControl`'s group states, so a form with `submitOnChange` submits on it; the companion reads the size from `onPageSizeChange`, never from the form.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - Its bar, arrows and ring come from Fabricate's module sheet, rooted at `.fabricate-pagination`, and it is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
  - The arrows' keyboard ring is the accent, 2px wide and 2px clear of the arrow, so it reaches 4px beyond the arrow, and the page-size control's ring reaches as `SegmentedControl`'s group states.
    The ring clears 3:1 against the default bar's `--fab-bg-1` and, under `'compact'`, against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, in every palette, and falls short against `--fab-bg-3` in two, so the companion mounts a compact pager on one of those four grounds and leaves room for the ring inside any edge of its own that clips.
- **Private:** `Pagination`'s bar, arrow, label and type figures, its colours beyond what its group states, its `data-pagination-*` hooks, what it draws for a `totalCount`, `pageSize`, `pageIndex` or offered size outside what its group states, and how Fabricate draws a pager in its own browse columns, rails and inspectors.

### IconPicker

Each group states the accepted values of every key that entry publishes.

- **`IconPicker`.**
  - It is Fabricate's icon picker: a `<button>` trigger showing a glyph, its name and a caret, which opens a list of Fabricate's icon vocabulary with a query field, in an overlay, for one glyph that commits as it is chosen.
    The trigger fills the width of `target`, and the companion sizes `target`; an icon-only trigger is sized to its glyph instead, as `iconOnly` states.
    The trigger is the only focusable element inside `target`, so to return focus to the picker the companion focuses `target.querySelector('button')`.
  - The list offers the vocabulary `game.fabricate.listCuratedIcons()` answers on the same client, one solid-weight row per glyph, in that vocabulary's order while the query is empty.
    Each row is named by its glyph's `label`, as `game.fabricate.listCuratedIcons()` answers it on the same client, which is English and is not localized.
    On Foundry 14 that `label` is Font Awesome's own display name, and on every other generation it is derived from `iconCode`, except where the stylesheet measurement is empty and the Foundry 14 name is used.
    Each row also carries that label alone as its native tooltip (`title`).
    The trigger shows that same name beside the glyph, as its caption.
  - `value` is the chosen glyph's Font Awesome class string, a weight token then `fa-<name>`, as `'fas fa-gear'`, and its `iconCode` or any of its `aliases` selects its row.
    With an empty query, the row for `value` is pinned first and marked selected.
    With `value` absent, `''`, or carrying no `fa-<name>` token, the trigger draws a default glyph, which is private.
    A `value` whose `<name>` the vocabulary lists under no name or alias is drawn on the trigger as written and, with an empty query, pinned as a row of its own, named by an English label Fabricate makes from `<name>`, which is not localized.
  - `onChange` is a required callback, called with one argument, the chosen row's class string, each time the user chooses a row by pointer or by Enter, the selected row included: `fas fa-<iconCode>` for a row the vocabulary lists, and for a row of its own the `value`'s weight token and `fa-<name>`.
    It is not called by `mount`, `update`, opening or closing the list, a query, Escape or an outside press.
    The picker changes nothing itself: the trigger shows the new glyph when the companion's `update` passes it as `value`, and a companion that refuses the choice passes `value` unchanged.
  - `ariaLabel` is required final display text naming what the picker chooses, as "Reagent icon".
    The trigger's name is `ariaLabel`, less any spacing, `:`, `;`, `,`, `.` or `-` that ends it, then a comma and a space, then the caption it draws, as "Reagent icon, Flask" from "Reagent icon" or "Reagent icon:", so it always holds its visible label (WCAG 2.2 success criterion 2.5.3) and the choice is heard, and the companion never rebuilds Fabricate's caption, a stored glyph's outside the vocabulary included.
    Where `ariaLabel` already holds the caption's words as one run of whole words, compared as `Button`'s `ariaLabel` is held to its label (M22), the name is `ariaLabel` alone, so "Reagent icon: Flask" names the trigger with the caption once; nothing is refused, as the comparison only chooses the name.
    The caption is the glyph's English `label`, which is not localized, so a name in another language holds that English label as the caption it draws does.
    The name is also the trigger's native tooltip, so a caption an ellipsis cuts in a narrow `target` reads whole under the pointer.
    `listLabel` is required and names the list and its dialog.
    `searchLabel` is required and names the query field.
    `searchPlaceholder` is optional hint text the empty field shows while it does not hold focus, which is not its name; the list opens with the field focused, so it is hidden until focus leaves the field, and absent, the field shows none.
    `noMatchesText` is required and is the line the list draws in place of its rows when a query matches no glyph.
    A name of white space alone leaves its element with no name, so the companion never passes one.
  - `tint` is optional and is one of `Avatar`'s tint keys, `sage`, `mist`, `lavender`, `rose`, `peach`, `butter`, `aqua`, `mauve`, `ember`, `verdant`, `azure`, `bone` and `slate`, a string: it recolours the trigger's glyph alone in that `--fab-tag-*` colour, as a record's own tint, and leaves the tile, the name, the caret and the list's rows as they are.
    Absent, or any other value, `'--fab-tag-rose'`, `'Rose'` and `' rose'` among them, draws the glyph in the default accent, and nothing is coerced.
    The glyph is hidden from assistive technology and the tint is colour alone, so the companion says what the tint means in text of its own where it matters.
    Each tint's glyph clears the 3:1 non-text floor on its tile over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette but `mauve` and `slate` on `--fab-bg-2` in `foundry-native`, at 2.55:1 and 2.57:1, and the untinted glyph clears it on all four in every palette; a captioned trigger names the glyph in text beside it, so there the glyph is never the only carrier of the choice.
    A Fabricate that predates `tint` refuses it with `"tint" is not a prop of IconPicker`, which `describe('IconPicker').props` shows by leaving it out; adding it is additive, and the entry stays at `version` 1.
  - `iconOnly` is optional, and only `true` draws the icon-only trigger, for a narrow column beside the companion's own art: the glyph's tile alone, a square with no caption and no caret, sized to the tile rather than to `target` and drawn at the start of `target`; any other value, `'true'` and `1` among them, draws the captioned trigger, and nothing is coerced.
    An icon-only trigger draws no text, so its name and its native tooltip are `ariaLabel` alone, saying what the picker chooses, as "Faction icon".
    The choice is exposed as the trigger's accessible description: `aria-describedby` names the chosen glyph's caption, as "Crown", in every mount, and names nothing while `value` holds no glyph, so the companion's `ariaLabel` need not carry the choice.
    Its glyph is then the only visible carrier of the choice, and in `foundry-native` a glyph tinted `mauve` or `slate` may be hard to see on `--fab-bg-2`, at 2.55:1 and 2.57:1 against the 3:1 non-text floor; whether the companion's own art beside it shows the same glyph again is the companion's to decide.
    It is a pointer target at least 24 by 24 CSS pixels (WCAG 2.2 success criterion 2.5.8), and its fill, keyboard ring, keys, list, `aria-haspopup` and `aria-expanded` are the captioned trigger's, so it opens, closes and takes focus back as this group states; under forced colours its edge, glyph and ring are drawn in system colours.
    A Fabricate that predates `iconOnly` refuses it with `"iconOnly" is not a prop of IconPicker`, which `describe('IconPicker').props` shows by leaving it out, and one that predates the composed name names a captioned trigger by `ariaLabel` alone; adding both is additive, and the entry stays at `version` 1.
    The two arrived together, so `'iconOnly' in describe('IconPicker').props` tells the companion the trigger's name holds its caption; where it is `false`, the companion puts the caption in `ariaLabel` itself.
  - A press on the trigger, by pointer, Enter or Space, opens the list, and a second press closes it.
    When the list opens, focus moves into its query field, outside `target`.
    Typing narrows the rows to the glyphs the query matches, and an empty query lists them all; which glyphs a query matches and their order are private.
    ArrowDown and ArrowUp move the active row, which the field names with `aria-activedescendant`, and Home and End do so only from the caret's edge; Enter chooses the active row, and with no active row does nothing.
    A choice closes the list and returns focus to the trigger.
    Escape in the query field closes the list without choosing and returns focus to the trigger before the key reaches Foundry, so Foundry's dismiss keybinding closes no window; an open ApplicationV1 `Dialog` still closes, as Interactive components states.
    A press outside the list closes it without choosing, and focus goes where the press puts it: to the element pressed when that element, or an element around it, takes focus, and otherwise to the page.
    With focus on the page, the next Escape reaches Foundry, which asks every open window to close.
    Tab in the query field closes the list without choosing, moves focus to the trigger and leaves the browser to move it on from there, so focus lands where it would if the list were drawn just after the trigger, and Shift+Tab there closes the list and returns focus to the trigger.
    The list also closes without choosing, moving no focus, once focus moves to an element outside the trigger and the list; focus leaving the browser window, or moving between the main window and a detached one, closes nothing.
  - The trigger stops the propagation of every key pressed while it holds focus but Tab, with or without Shift, and an Escape on a closed trigger inside a `Modal` dialog, which that dialog takes and stops, and of its own `click`, and the open list stops every `click` inside it, so a companion's listener above `target` or the `overlayHost` hears Tab and no other key; while the trigger holds focus Escape closes no window, an open ApplicationV1 `Dialog` included.
    In a DialogV2, Escape on the trigger does not close the dialog; the companion handles Escape in its own listener on the trigger or moves focus first.
    Every key pressed in the query field, Escape included, may reach a companion's listener on the `overlayHost` or above it.
  - The no-match line is a polite live region, so it is announced when a query empties the list; the picker announces nothing else.
  - The list is the entry's overlay, so `describe('IconPicker').overlays` is `true`, and it is drawn in the host the `overlayHost` chain picks when it opens, as Overlays states.
    An `overlayHost` the companion passes sits inside the same Fabricate window, because the list's rows, ring and hidden live region are drawn only under a `.fabricate` ancestor, and in no `<form>`, because Enter in the query field with no active row can submit a form it sits in; under the standalone style root the companion passes none, and the list opens on the standalone layer.
    The list opens against the trigger, and its placement inside the host is private.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - Its trigger, rows and marks come from Fabricate's module sheet, rooted at `.fabricate-icon-picker` and `.fabricate-icon-picker-popover`, and it is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, its open list on the standalone layer there.
  - The trigger's keyboard ring is the window's accent ring, 2px wide and 2px clear of the trigger, and the query field shows focus by turning its own 1px border to the accent, drawn inside its box, with no ring.
    The ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, so the companion mounts the picker on one of those grounds and leaves room for the ring inside any edge of its own that clips.
  - An `update` keeps the trigger, so focus stays on it, and an `update` while the list is open redraws the selection in place.
    `destroy` removes the trigger and closes the list, so where the trigger or the query field holds focus the companion moves focus to an element of its own first.
  - A list opened after Foundry 14 moves the window is placed and heard in the window that then holds the trigger, its focus and measures included, as Overlays states.
- **Private:** `IconPicker`'s trigger, row, tile and type figures, its colours beyond what its group states, the default glyph, the list's placement, width and height, which glyphs a query matches and their order, its `essence-icon-picker-*` and `data-popover-*` hooks, and how Fabricate draws an icon picker in its own editors and rails.

### ActionMenu

Each group states the accepted values of every key that entry publishes.

- **`ActionMenu`.**
  - It is Fabricate's overflow menu (`<Menu>` in the library): an icon-only trigger button showing Fabricate's overflow glyph, which opens a menu of commands, in an overlay, each of which `onSelect` reports as it is chosen.
    The trigger is the only focusable element inside `target`, so to return focus to the `ActionMenu` the companion focuses its trigger, `target.querySelector('button')`.
  - `items` is required and is an array of the menu's commands, in order, each `{ id, label, icon, disabled, disabledReason, danger, tone }`, of which `id` and `label` are required.
    `id` is a string unique within `items`, which `onSelect` reports.
    `label` is the item's final display text and its accessible name, and it names the command, not the record, because the trigger identifies the record.
    A label too long for the menu is cut with an ellipsis, and its whole text stays its name.
    `icon` is a Font Awesome class string drawn before the label and hidden from assistive technology, and an item without one keeps the glyph's column empty.
    `disabled: true` draws the item dimmed as a natively disabled button, which the arrow keys skip and a press does not choose, unless the item has a reason.
    `disabledReason` is final display text saying why a disabled item cannot be chosen now, as "Needs an alembic in the workshop", and is read only beside `disabled: true`; a blank one, or one that is not a string, is no reason.
    With a reason the item is unavailable rather than disabled: it is `aria-disabled="true"` and not natively disabled, so the arrow keys, Home and End land on it and the menu opens onto it, its reason is drawn beneath its label as a muted second line that wraps inside the menu, and that line is the item's description and no part of its name, which stays `label`.
    Under forced colours its glyph and label are drawn in `GrayText`, as a natively disabled item's are, and its reason in the item's own ink.
    Enter, Space or a press on an unavailable item chooses nothing, calls no `onSelect`, and leaves the menu open with focus on it.
    Its glyph and label are dimmed as a disabled item's are and the pointer over it draws no hover fill, while keyboard focus draws the mark every item takes; its reason is drawn at full strength in the muted ink, which clears 4.5:1 on the menu's ground and on that focus fill in every palette.
    `danger: true` draws the item in the danger family's text ink, which clears 4.5:1 on the menu's ground and on a hovered or focused item in every palette.
    In `foundry-native` that ink is the window's ordinary text ink, so the item's label, not its colour, states what it does, and the companion gives a danger item an `icon`.
    `tone` is a requirement kind, `component`, `tag`, `currency`, `essence`, `knowledge`, `standing` or `activity`, and tints the item's glyph in that kind's colour and never its label, so it shows only on an item with an `icon`; any other value is private.
    Fabricate drops an item's other members, `data`, `hook` and `title` among them, and never writes them.
    With `items` empty, or every item disabled without a reason, a press opens a menu with no item to reach, focus rests on the menu itself, and Escape, Tab or a press outside it closes it.
    A companion with no command to offer leaves the menu unmounted.
  - `ariaLabel` is required and is final display text naming the trigger and the menu, as "Reagent actions for Flask", and it is also the trigger's tooltip, shown as the `IconButton` group states.
    A name of white space alone leaves the trigger and the menu with no name, so the companion never passes one.
  - `align` is `'end'` or `'start'` and defaults to `'end'`, and any other value is private.
    With `'end'` the menu lines up with the trigger's end edge, for a trigger at a row's end, and with `'start'` with its start edge, for one at a list's start; either way it is kept inside its host's left and right edges where the host is wide enough to hold it.
  - `onSelect` is a required callback, called with one argument, the chosen item's `id`, each time the user chooses an enabled item by pointer, Enter or Space; a disabled item, with a reason or without, is never chosen.
    It is not called by `mount`, `update`, opening or closing the menu, the arrow keys, Escape, Tab, a press outside the menu, or the repeats of an Enter held on the trigger.
    A menu marks no item selected or current, and each choice of an enabled item calls it, the item chosen last time included.
    Fabricate calls `onSelect` only with the `id` of an item the menu draws when it is chosen.
    The companion runs a command only for an `id` it matches by name, so no item, the last one included, runs a command meant for another `id`.
  - A press on the trigger, by pointer, Enter or Space, opens the menu and moves focus to its first reachable item, an enabled or unavailable one, outside `target`.
    After a pointer press, the focus Fabricate moves into the menu shows the mark it shows after a key: the item takes its raised fill and a 1px accent ring drawn inside its edge, and a menu with no item to choose takes the window's accent ring, 2px wide and 2px clear of it.
    ArrowDown on the trigger does the same, and ArrowUp opens the menu onto its last reachable item.
    An Enter held on the trigger opens the menu once, and an Enter held on an item chooses it once; the repeats of either choose and open nothing, and a fresh Enter on an item chooses it.
    A second press on the trigger closes the menu without choosing and moves no focus, so focus goes where the pointer press puts it, which in Chromium, Foundry's desktop client, is the trigger.
    In the menu, ArrowDown and ArrowUp move focus to the next and the previous reachable item, wrapping at either end, and Home and End move it to the first and the last.
    A choice calls `onSelect`, closes the menu, and then returns focus to the trigger, so focus that `onSelect` moves before it returns goes back to the trigger, and a companion that moves focus in response moves it from a later task, as from a `setTimeout`.
    Escape in the menu closes it without choosing and returns focus to the trigger before the key reaches Foundry, so Foundry's dismiss keybinding closes no window; whether an open ApplicationV1 `Dialog`, which listens for Escape itself, also closes is private.
    Tab and Shift+Tab in the menu close it without choosing and return focus to the trigger, departing from the APG menu button pattern, in which Tab closes the menu and moves on, as Tab in an `IconPicker`'s query field does; the published behaviour is kept so a companion's Tab handling does not change.
    A press on a disabled or unavailable item or between the items chooses nothing and leaves the menu open, and the arrow keys still move among the reachable items.
    A press outside the menu closes it without choosing, and focus goes where the press puts it: to the element pressed when that element, or an element around it, takes focus, and otherwise to the page.
    With focus on the page, the next Escape reaches Foundry, which asks every open window to close.
  - The trigger announces the menu with `aria-haspopup="menu"` and its open state with `aria-expanded`, and the menu is a `role="menu"` of `role="menuitem"` items named by `ariaLabel`, with no selection state.
  - The trigger stops the propagation of ArrowDown and ArrowUp and of its own `click`, so a companion's listener above `target` hears none of them, and every other key on the trigger bubbles as it does from any button.
    The open menu stops every `click` inside it, so a companion's listener on the `overlayHost` or above it hears none, and every key pressed in the menu, Escape included, may reach that listener.
  - The menu is the entry's overlay, so `describe('ActionMenu').overlays` is `true`, and it is drawn in the host the `overlayHost` chain picks when it opens, as Overlays states.
    An `overlayHost` the companion passes sits inside the same Fabricate window, because the menu's items, their focus mark and the theme are drawn as this group states only under a `.fabricate` ancestor; under the standalone style root the companion passes none, and the menu opens on the standalone layer.
    The menu opens below the trigger, or above it where the host has room above and none below, and its placement inside the host is otherwise private.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - Its trigger, items and marks come from Fabricate's module sheet, rooted at `.fabricate-action-menu` and `.fabricate-action-menu-panel`, and it is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, its open menu on the standalone layer there.
  - The trigger's keyboard ring is the window's accent ring, 2px wide and 2px clear of the trigger, and an item under keyboard focus takes a raised fill and a 1px accent ring drawn inside its edge.
    With no item to choose, the menu itself takes the window's accent ring, 2px wide and 2px clear of its edge.
    The trigger's ring clears 3:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, so the companion mounts the menu on one of those grounds and leaves room for the ring inside any edge of its own that clips.
    The item's ring clears 3:1 against its raised fill over the menu's ground, and against that ground, in every palette.
  - An `update` keeps the trigger, so focus stays on it, and an `update` while the menu is open redraws its items in place, focus staying on the item that holds it while that item is still drawn and reachable.
    `destroy` removes the trigger and closes the menu, so where the trigger or an item holds focus the companion moves focus to an element of its own first.
  - A menu opened after Foundry 14 moves the window is placed and heard in the window that then holds the trigger, its focus and arrow keys included, as Overlays states.
- **Private:** `ActionMenu`'s glyph, its trigger, menu, item and type figures, its colours beyond what its group states, the menu's placement and width, its `manager-action-menu-*` classes and `data-action-menu-*` hooks, and how Fabricate draws a menu in its own rows, adders and kind menus.

### Modal

Each group states the accepted values of every key that entry publishes.

- **`Modal`.**
  - It is Fabricate's dialog (`<Modal>` in the library): a panel drawn over the window, in an overlay, with a header band holding the companion's title, an optional subtitle and a close control, then the companion's body and footer in their content slots.
    It is for one step the user finishes or dismisses before going on.
    It draws nothing focusable inside `target`, so the companion returns focus to an element of its own, the control that opened the dialog, unless `trapFocus` returns it, as the lines below state.
  - `open` is `true` to draw the dialog and `false` or absent to draw none, and the companion opens and closes it only through `update`.
    While `open` is `false`, `target` is empty under a Fabricate root and holds only the empty standalone style root elsewhere, and while it is `true`, `target` holds one empty element of Fabricate's, inside that root where it is written, which is private.
    `update` replaces every key, so each `update` passes `open` with the dialog's other keys, `title`, `closeLabel` and `onClose` among them.
    An `update` that passes `open: false` detaches the slot elements with their contents intact, and `open: true` attaches the same elements again, so the content-slot rules on detaching apply on every close and open, and a companion's components, effects and listeners in them keep running.
    An overlay entry the companion mounts in a slot closes its open panel when such an `update` detaches the slot, as Overlays states, so when the dialog opens again that entry's trigger has `aria-expanded` `"false"`.
  - `title` is required and is final display text, drawn as the dialog's level-3 heading, and it is the dialog's accessible name.
    `subtitle` is optional final display text drawn under the title in a quieter, smaller ink than the title, and it is neither part of the name nor announced as the dialog's description.
    `closeLabel` is required and names the close control, as "Close", and it is also that control's tooltip, shown as the `IconButton` group states.
    A name of white space alone leaves its element with no name, so the companion never passes one.
  - `icon` is optional Font Awesome classes for a glyph drawn in the header band before the title, hidden from assistive technology and inked in the accent; absent, or `''`, no glyph is drawn.
    It names nothing, so `title` stays the dialog's accessible name, and a class absent from the running Foundry's Font Awesome build draws an empty box.
  - `size` is `'sm'`, `'md'` or `'lg'` and defaults to `'md'`: a dialog 500px, 560px or 620px wide, each clamped to 48px short of the width of the box it is centred in, which is the padding box of the nearest ancestor that makes itself the containing block of fixed content, as `contain: layout` and a `transform` do, such as your `overlayHost` region or a Foundry window scaled with a `transform`, and otherwise the viewport of the browser window that holds it.
    A value outside the set, a number included, draws `'md'`, and the dialog states no inline style for any of them.
  - `body` is a content slot whose element is a `<div>`, and the dialog draws its top-level children, as the slot element draws no box, below the header in a padded column it spaces by `gap`.
    `footer` is a content slot whose element is a `<div>`, and the dialog draws its top-level children in a footer band, spaced by `gap` and laid out as `footerLayout` states, of which the companion makes at most one primary.
    An omitted slot draws no body or no footer band, so a dialog with neither draws its header alone.
    The dialog's height is capped, so the companion scrolls tall content inside one element of its own in the body, which it gives `min-height: 0` and `overflow: auto`, and `tabindex="0"` when it holds no control, so the keyboard can scroll it.
    A companion's dialog holds at least one control of its own, so focus has somewhere to go when it opens; a dialog that only informs puts its acknowledging button in the footer.
  - `closeOnOutsideClick` is `true` or `false` and defaults to `true`.
    With `true`, a click of the primary button whose press goes down and comes up outside the dialog and outside every panel that counts as inside it, as the lines below state, calls `onClose` as its `click` fires, as does a tap, and so does Escape pressed while focus is outside both.
    A press with any other button, a press that goes down outside and comes up inside the dialog or such a panel, or the reverse, and a `click` with no pointer press, as a keyboard activation of a control outside makes, call nothing.
    In a DialogV2, with `true` and the opener still holding focus inside it, Escape calls `onClose` and also reaches the DialogV2's own Escape listener, so both close; the companion passes `false`, stops Escape in its own listener, or moves focus into the dialog first.
    A press on the control that opened the dialog is an outside press too, and its own `click` follows `onClose`, so a companion whose opener opens the dialog on every press passes `false`, or ignores a `click` whose press began while the dialog was open.
    A panel counts as inside the dialog from when it opens until it closes, wherever it is drawn, when a control inside the dialog opened it or a panel that counts as inside it did, as a `Select`'s list, an `IconPicker`'s list and query field and an `ActionMenu`'s menu that the companion mounts in a slot.
    A press in such a panel does not call `onClose`, and the panel takes it as its own group states, so a click on an option chooses it as it does outside a dialog.
    Escape pressed while focus is in such a panel is left to that panel: the dialog neither calls `onClose` nor stops it, and the panel closes and returns focus to its trigger in the dialog, so Foundry's dismiss keybinding closes no window; whether an open ApplicationV1 `Dialog`, which listens for Escape itself, also closes is private.
    A `Modal` the companion mounts in a slot counts as inside the dialog too, so a press or an Escape in its dialog, or a press on its scrim, calls only that dialog's `onClose`, and a panel opened from inside that `Modal` counts as inside both, so a press there calls neither and an Escape there closes the panel alone.
    An `overlayHost` inside the slot draws a panel inside the dialog, which clips what overflows it.
    With `false`, neither a press nor an Escape outside the dialog calls `onClose`.
  - `onClose` is a required callback, called with no argument, when the user asks to close the dialog: a press on the close control by pointer, Enter or Space, Escape in the dialog, and, as `closeOnOutsideClick` states, a click or an Escape outside it.
    An Escape held down calls it again on each repeat.
    It is not called by `mount`, `update`, `destroy` or a press inside the dialog.
    Fabricate does not close the dialog itself: it stays open until the companion's `update` passes `open: false` or the companion calls `destroy`, so a companion that must keep it open, as before a step that would lose work, does nothing; only while `target` is disconnected is the dialog not drawn, as Overlays states.
    A companion that closes the dialog while focus is on it or inside it, or in a panel of an overlay entry it mounts in a slot, first moves focus to an element of its own, as the opener, because removing the focused control, or detaching a slot that holds the panel's trigger, leaves focus on the page; with `trapFocus`, Fabricate returns it a frame later, as the lines below state.
  - Without `trapFocus`, Fabricate moves no focus: when the dialog opens, focus stays where it was, and the companion moves it into its own content from a later task, as from a `setTimeout`, once the dialog is drawn.
    Tab moves focus as the browser does from any element but the dialog itself, so it can leave the dialog, except that Tab in the query field of an `IconPicker` the companion mounts in a slot moves on from that picker's trigger, as its group states, and that an open ApplicationV1 `Dialog` in the main window takes a Tab pressed anywhere outside that `Dialog`, in this dialog too, and moves focus to its own button.
    Unless `scrim` is `'dim'`, nothing covers the window behind the dialog, which still takes pointer and keyboard input; with `'dim'` the scrim takes the pointer presses over it, as `scrim` states, and the keyboard still reaches that window.
    The dialog is a `role="dialog"` named by `title` and is not announced as modal, with a scrim or without one, because Tab can move focus out of it and the window behind it still takes keyboard input; the companion moves focus into the dialog when it opens and back to its opener when it closes.
    An Enter held on the control that opened the dialog presses whatever then holds focus on each repeat, so the companion moves focus into the dialog onto an element that does not act on Enter, or ignores a `keydown` whose `repeat` is `true`.
    A pointer press on the dialog's surface, outside every control, moves focus to the dialog itself, which holds Foundry's keybindings off and draws no focus ring, so Escape then calls `onClose` as Escape in the dialog does, and Tab or Shift+Tab then moves focus to its first or its last control, unless an open ApplicationV1 `Dialog` takes the Tab, as above.
  - `trapFocus` is `true` or `false` and defaults to `false`; Fabricate does not coerce it to a boolean, so only `true` and `false` are in the contract: the string `'false'` traps focus.
    With `true`, as the dialog is drawn Fabricate moves focus into it, onto the control `initialFocus` names or else its first control, the close control, and the dialog carries `aria-modal="true"`, so it is announced as modal.
    Tab from its last control moves focus to its first, Shift+Tab from its first to its last, and a Tab with focus on the page, as after the focused control was removed, moves focus into it.
    Every key but Escape pressed in the dialog bubbles to its host and the host's ancestors and stops at the document, so no bubble-phase window listener hears it, Foundry's keybindings among them.
    Unless `scrim` is `'dim'`, nothing covers the window behind the dialog, which still takes a pointer press, so a press there can move focus out of the dialog; with `'dim'`, a press over the box the scrim covers lands on the scrim and focus stays in the dialog.
    A frame after an `update` closes the dialog, or `destroy` removes it, Fabricate returns focus to the element that held it as the dialog opened, if focus is then on the page and that element is still connected, enabled and not the page; otherwise focus stays where it is, so a trapped dialog the companion opens in that frame keeps the focus it took.
    An Enter held on the control that opened the dialog presses the control focus entered on with each repeat, the close control included, so the companion names a control that does not act on Enter with `initialFocus`, or ignores a `keydown` whose `repeat` is `true`.
    The companion passes `trapFocus` in the `update` that opens the dialog and keeps it until the one that closes it; what changing it while the dialog is open does is private.
  - `initialFocus` is optional text that names where focus enters with `trapFocus`: the first control in the dialog, in document order, that carries a `data-initial-focus` attribute equal to the text or sits inside an element that does, so the companion marks an element of its own in a slot, as a search field or the `target` of a published entry it mounts there.
    The text is compared as it is and never read as a selector, so where no control matches, or the value is no string, focus enters on the first control, and without `trapFocus` it moves nothing.
    Fabricate does not ask whether a control is drawn, so the companion marks a control that is drawn: a hidden one takes no focus, which stays where it was.
    It is read as the dialog opens, so an `update` that changes it takes effect the next time the dialog opens.
  - `footerLayout` is `'end'` or `'equal'` and defaults to `'end'`: `'end'` draws the footer's top-level children in a row aligned to the end of the band, and `'equal'` gives each of them one equal share of the band's width, in the order the companion appends them.
    A child takes its share as a box, so a published `Button` the companion mounts in an element of its own there fills it only with `fullWidth`.
    What the footer draws for a value outside the set is private; today that is `'end'`.
  - `scrim` is `'none'` or `'dim'` and defaults to `'none'`: `'none'` draws no layer behind the dialog, and `'dim'` draws a scrim, a translucent layer in the palette's own dark overlay colour, under the dialog and over the window behind it.
    A value other than `'dim'`, as `'dim '`, `'DIM'`, `true` or `1`, draws none, because Fabricate compares the value as it is and coerces none.
    The scrim is drawn in the dialog's host just before the dialog and at its `z-index`, so it covers the box the dialog is centred in, as the lines on its host below state, and it stacks where the dialog does: the dialog and everything in it are drawn above it and keep their own colours, and a Foundry window stacked above the window that holds it is not dimmed.
    It is drawn in the frame the dialog is drawn in, with no fade, so reduced motion changes nothing, and under forced colours Chromium draws it in the system's background colour at the same opacity, with the dialog's 1px edge in the system's text colour above it.
    Over the four page grounds of every palette it never lowers the contrast of the dialog's 1px edge with the window behind and raises it to 3:1 in none, the edge measuring 1.66:1 to 2.51:1, so the dialog's own controls, not its boundary, carry its identification, and the dim sets the dialog apart by fading the window's content.
    It carries `aria-hidden="true"` and no role, so Chromium leaves it out of the accessibility tree, and it takes no focus and is never a Tab stop, but it covers no keyboard path: without `trapFocus`, Tab moves focus onto the dimmed controls behind the scrim, whose focus ring the scrim fades under 1.7:1, as Fabricate's accent ring measures 1.35:1 to 1.69:1 against the dimmed page grounds of every palette, and the dialog is not announced as modal, so a companion passes `trapFocus` `true` whenever it passes `'dim'`.
    It takes every pointer press over the box it covers, so none reaches the window behind there, and a press on it keeps focus where it is.
    It is outside the dialog, so with `closeOnOutsideClick` `true` a primary-button click that goes down and comes up on it calls `onClose` as its `click` fires, and with `false` calls nothing.
    A press with another button, a drag from the scrim into the dialog and a drag from the dialog onto the scrim call nothing.
    The press's `mouseup` and `click` land on the scrim, so where `onClose` closes the dialog nothing behind the scrim hears either.
    A wheel or a touch drag over the scrim does not scroll what is under it.
    For a dim of another colour or strength, over another box, or with a blur, the companion passes `'none'` and draws its own layer, as the lines on its host below state.
  - Escape pressed while focus is in the dialog calls `onClose`, prevents its default and stops at the dialog, so a field the companion draws in a slot does not clear on it, Foundry's dismiss keybinding closes no window and an open ApplicationV1 `Dialog` does not close.
    Escape pressed on an element inside the dialog whose `aria-expanded` is `"true"` when the key goes down, or inside one, is left to that element: the dialog neither calls `onClose` nor stops it, so a companion's own expanded control stops the Escape it handles, or the key reaches Foundry's dismiss keybinding wherever the element then focused does not take keyboard input.
    A companion element in a slot that stops Escape itself keeps the dialog from calling `onClose`.
    Escape on a `Select`'s or an `IconPicker`'s trigger there calls `onClose` when its list is closed, as on any other control and as in Fabricate's own dialogs, and closes only the list when it is open.
    Escape reaches the companion's own `keydown` listeners inside the dialog's slots before it stops.
    Escape with focus on the page, or on an element that Foundry does not treat as taking keyboard input and that is outside both the dialog and every panel that counts as inside it, reaches Foundry's dismiss keybinding, which, unless it first cancels a canvas drag or closes Foundry's main menu, a context menu or a tour, asks every open window to close, and when none closes releases the controlled objects or opens the main menu; with `closeOnOutsideClick` `true` it also calls `onClose`.
    Escape on the close control leaves the tooltip it shows under keyboard focus open until focus leaves the control or the dialog closes.
    Every other key and every press inside the dialog bubbles to its host and the host's ancestors, never through the `Modal`'s own `target`, and with `trapFocus` a key stops at the document.
  - The dialog is the entry's overlay, so `describe('Modal').overlays` is `true`, and it is drawn in the host the `overlayHost` chain picks when it opens, as Overlays states.
    An `overlayHost` the companion passes sits inside the same Fabricate window, because the close control, its ring and the theme are drawn as this group states only under a `.fabricate` ancestor, and in no `<form>`, `<label>`, `<a>` or `<button>` and under no element that carries `data-action`, because a press or a key in the dialog bubbles to the host's ancestors and a text field or an untyped button the companion draws in a slot would act on them; under the standalone style root the companion passes none, and the dialog opens on the standalone layer.
    The dialog is centred in the nearest element above it that makes itself the containing block of fixed content, as `contain: layout` and a `transform` do and a Foundry window or its content can, and clipped where that element clips its overflow; otherwise it is centred in the viewport of the browser window that holds its host, so it may extend past the Fabricate window's edges.
    It sits above the host's other content that sets no higher `z-index`, and under any Foundry window stacked above the window that holds it; in the standalone layer it sits above every Foundry window.
    An `overlayHost` that is a region of the companion's own, such as a pane inside its window, draws the dialog inside that region, centred in it where the region makes itself the containing block of fixed content, as `contain: layout` and a `transform` each do, and centred in the browser window's viewport, outside the region, where it does not, as a region that is only `position: relative` or only `container-type: inline-size` does not.
    Either also makes the region the stacking context and the containing block for its own fixed and absolute descendants.
    With `scrim` `'none'`, Fabricate draws no scrim: no layer covers the region behind the dialog, which keeps taking pointer input, and a companion that dims its region draws a layer of its own in it, which the dialog is drawn over where that layer sets a `z-index` below 100.
    With `'dim'`, the scrim covers the box the dialog is centred in: the region alone where the region makes itself the containing block of fixed content, so a companion passes such a region to dim its own pane and nothing else, and the viewport where neither the region nor an element above it does, over a companion layer whose `z-index` is below 100 either way.
    A companion passes a region that does not itself scroll, such as the root that holds its scroller; in a region that scrolls, the scrim and the dialog scroll with its content.
    The way for a companion to dim its own window is that contained host, a non-scrolling root of its own such as its studio's root that makes itself the containing block of fixed content, with `trapFocus` `true`; dimming the viewport, with no such region, is the fallback.
    The dialog's width is capped by the width of the box it is centred in, which is the region's where the region is its containing block and the browser window's otherwise.
    A region wider than the browser window draws it at the region's width, and a region 48px wide or narrower draws it with no content width.
    Its height is capped at 640px, and at 64px short of the height of the same box its width is capped by, so a region that is its containing block holds the whole dialog.
    Its height and placement are otherwise private.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - Its close control and its ring, and the theme its inks resolve from, come from Fabricate's module sheet, and its frame, header band and close control are drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, its dialog on the standalone layer there.
    A `target` in its `body` or `footer` slot sits inside the dialog on that layer, so an entry the companion mounts there is under a Fabricate root and takes no standalone style root of its own.
  - The close control's keyboard ring is the window's accent ring, 2px wide and 2px clear of the control; it clears 3:1 against the header band in every palette.
    The title and the subtitle clear 4.5:1 against the header band in every palette, and the close glyph clears 3:1 against it in every palette.
  - An `update` while the dialog is open redraws its header in place and keeps its slot elements, so focus stays on a control the companion drew there.
    `destroy` removes the dialog, so where the dialog or a control in it holds focus the companion moves focus to an element of its own first.
  - A dialog opened after Foundry 14 moves the window is placed and heard in the window that then holds `target`, as Overlays states.
    A dialog left open across a move hears no outside press or outside Escape in the new window and still hears those of the window it left; in the new window it judges an expanded control from its attribute as it then stands, not as the key went down.
- **Private:** `Modal`'s frame, band, type and spacing figures, its colours beyond what its group states, its height and placement beyond what its group states, the element it keeps in `target`, its `manager-modal-*` classes and `data-manager-modal*` hooks, and how Fabricate draws a dialog in its own windows.

### ListRow

Each group states the accepted values of every key that entry publishes.

- **`ListRow`.**
  - It is the design system's list row (`<ListRow>` in the library): a mark, a name, an optional detail and an optional quantity on one bordered row, which with `onOpen` is one whole-row button.
    Without `onOpen` it draws nothing focusable; with it, the button is the only focusable element Fabricate draws inside `target`, so to return focus to the row the companion focuses `target.querySelector('button')`, which a control the companion draws in `trailing` follows in document order.
  - `name` is required and is final display text, drawn as the row's name with its whole text as the name's native `title`, and with `onOpen` it opens the button's accessible name.
  - `detail` is optional final display text drawn after the name, and `''` or absence draws none.
  - `quantity` is a number or a string drawn at the row's end in tabular figures, `0` included, and `null` or absence draws none.
    With `onOpen` the button's accessible name is its text in the order it is drawn: `leading`, the name, `badges`, `meta`, the detail, then the quantity; `meta` is also the button's description, so it is read twice unless the companion passes `ariaLabel`.
    `ariaLabel` is optional final display text naming the button in place of its text, so a row with `meta` says its facts once, as the description, and not again in the name.
    It must contain `name` as one whole run, as "Open the Smithy board" for the name Smithy board, or the mount is refused with M22; a blank or non-string `ariaLabel` is dropped, so the button keeps the name its text gives it, and without `onOpen` it names nothing.
    A Fabricate that predates `ariaLabel` refuses it with `"ariaLabel" is not a data attribute`, and `describe('ListRow').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `art` is an image path drawn as the row's mark, with no alternative text, and `''` or absence draws `icon` instead.
  - `icon` is a Font Awesome class string drawn as the mark where there is no `art` and hidden from assistive technology, and it defaults to `'fas fa-box'`.
  - `tint` is one of `Avatar`'s tint keys, and it recolours the glyph alone, as `Medallion`'s does.
  - `tone` is `'neutral'`, `'positive'`, `'danger'` or `'accent'` and defaults to `'neutral'`: `'positive'` draws the row on the success fill and edge, `'danger'` on the danger ones and `'accent'` on the accent ones, and any other value draws as `'neutral'` and is never refused.
    It adds no text or glyph, so the companion states what the tone means in the row's text as well, as a state word in `detail` or a published `Chip` in `badges`.
    Each tinted fill is translucent and replaces the row's own, and on it the name, and the row's ink that the detail and the quantity take, clear 4.5:1 over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette; a `muted` name on it falls short of 4.5:1 on `--fab-bg-2` in some palette.
    A published `Chip` with no `emphasis` in `badges` reads its label over its own fill over the row's: on each tinted row the default chip, with no `tone`, and the `positive`, `warning`, `info` and `accent` chips clear 4.5:1 over those four grounds in every palette, and so does `danger` but for a `'positive'` row on `--fab-bg-2`, while the `neutral` chip falls short on every tinted row.
    So the companion draws a state word as one of the chips that clear, or as `detail`.
    A published `Button` with the `accent` role in an `'accent'` row's `trailing` clears 4.5:1 for its label, at rest and hovered, and 3:1 for its edge over those grounds in every palette.
    `selected: true` draws the selected face over an `'accent'` row, as over a `'positive'` one: the active wash replaces the accent wash and the edge stays the accent row's own, so a selected accent row and an unselected one look alike.
    So the companion says in the row's text which row is selected, as the face is not announced without `onOpen`.
    With `onOpen` the pointer over an `'accent'` row replaces the accent wash with the hovered fill, `--fab-surface-raised`.
    Under forced colours Chromium draws each tinted fill in the system's `Canvas` at the fill's own alpha and the edge in `CanvasText`, so the tone is not seen there and the row's text carries it.
    A Fabricate that predates `'accent'` draws it as `'neutral'` and refuses nothing, which `describe('ListRow')` cannot show.
  - `muted` is `true` or `false` and defaults to `false`, and `true` dashes the row's edge and draws the name in the muted ink.
  - `markSize` is `0`, `22`, `26`, `28`, `30`, `34` or `38` and defaults to `22`: it is the mark's edge in CSS pixels, a rung of `Medallion`'s art ladder drawn at that rung's corner, and it sizes nothing while `leading` is drawn.
    `0` draws no mark, no leading wrapper and no gap, so with `frame: 'flush'` the name starts at the row's left edge, and it draws no warning; `leading` still wins over it, and a `busy` row still shows its spinner.
    Any other value warns and draws `22`.
    While `busy` replaces `leading`, it sizes the spinner.
    Any other value, a numeric string included, draws `22`, and Fabricate warns in the console.
  - `density` is `'dense'` or `'default'` and defaults to `'dense'`: `'default'` draws the roomier row of Fabricate's own browse lists, at a 12px by 16px inset with a 12px gap and an 11px corner, and any other value draws as `'dense'`.
  - `layout` is `'row'` or `'card'` and defaults to `'row'`: `'card'` draws the row as a card, its mark above its name and the rest in one column across `target`'s width, at a 12px inset on the card ground with an 11px corner, and any other value draws as `'row'`.
  - `truncateName` is `true` or `false` and defaults to `false`: `true` holds the name and the detail each on one line that ends in an ellipsis where its text overflows, the whole text staying in the DOM and in a native `title`, and `false` wraps them.
    With `badges`, a truncated name keeps at least six characters' width, and narrower than that the badges wrap beneath it.
  - `detailAlign` is `'start'` or `'end'` and defaults to `'start'`, and it is read only with `truncateName`: `'end'` holds the detail at the row's trailing edge, at most 40% of the row's width, and `'start'` lets it take up to half the row after the name; any other value draws as `'start'`.
  - `frame` is `'box'`, `'none'` or `'flush'` and defaults to `'box'`: `'none'` drops the row's own border, corner and fill, so a caller frames and divides a list of rows itself, and it keeps the row's inset, its anatomy and its ink, and a selected row its accent wash.
    `'flush'` does the same without the row's side inset, so its name lines up with the heading of the card the companion draws it in, for rows that are not selected.
    Both `'none'` and `'flush'` are read only by the dense, row-layout form, and any other value draws the boxed row.
  - `selected` is `true` or `false`, or absent or `null`: `true` draws the selected face, an accent edge and the active fill, and with `onOpen` writes `aria-pressed="true"` on the button, `false` writes `aria-pressed="false"` there, and absence or `null` writes no `aria-pressed`, so the button is a plain button.
    Any other value but `null` is read as `false`, and a selected danger row keeps its danger fill and takes a 1px accent edge inside its border.
    Without `onOpen` the face is drawn on the row's own box and inset, so a selected row stands the height of its neighbours, and nothing is written for it, so the face is seen and not announced: the companion says what it means in the row's text as well, in `detail` or `badges`.
    The face's name and its ink, which the detail and the quantity take, clear 4.5:1 on its translucent fill over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette; a `muted` name over it clears 4.5:1 only on `--fab-bg-0`, and its accent edge falls short of 3:1 against each of those grounds in some palette, so the text carries the meaning.
    The companion does not pass `muted` beside `selected: true` on a ground other than `--fab-bg-0`.
  - `selectionMark` is `'none'` or `'bar'` and defaults to `'none'`: `'bar'` adds a 3px start bar in the accent colour to a row whose `selected` is `true`, read-only or with `onOpen`, drawn inside the row's edge so its geometry never moves, and draws nothing on a row that is not selected; any other value draws as `'none'`.
    It marks the one answer of a single-select list, so the companion passes it only where its list takes one answer, and never on a list that lets more than one row be selected at once, whose selected rows draw the face alone.
    The bar clears 3:1 against the selected face's fill, and against a danger row's fill, which a selected danger row keeps beside its 1px accent edge, over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette.
    The bar is on the row's inline-start edge, its right edge in a right-to-left list, and under forced colours, which drop every shadow, it is drawn again as a 3px strip in `Highlight` on that edge, which moves nothing in the row.
    It is drawn and never announced, so `aria-pressed` with `onOpen`, or the row's text without it, still says which row is chosen.
    A Fabricate that predates it refuses it with `"selectionMark" is not a data attribute`, and `describe('ListRow').props` shows whether the running one publishes it; it is additive, and the entry stays at `version` 1.
  - `disabled` is `true` or `false`, defaults to `false`, and is read only with `onOpen`: `true` disables the button natively, so a press calls nothing and the button leaves the tab order, and dims the row.
  - `current` is `true` or `'step'`, or absent: `true` marks the row as the current item of its list and `'step'` as the current step of a sequence, by writing `aria-current="true"` or `aria-current="step"` on the button with `onOpen` and on the row's root without it, and `false` or any other value writes none.
    It draws nothing, so the companion passes `selected: true` beside it to draw the current row's face.
    With `onOpen`, `selected` also writes `aria-pressed`, so the companion passes it beside `current` only where the press toggles that selection; a pressable current row that toggles nothing takes `current` alone, and its text says it is current.
    The companion mounts a sequence's rows into `li` targets of an `ol`, so "current step" is read with the list's position.
    A screen reader that reports `aria-current` reads a read-only current row in reading order with its text and the state current, or current step; the row takes no focus, so Tab passes it.
  - `busy` is `true` or `false` and defaults to `false`: `true` marks the row's work in flight, drawing a spinning glyph, hidden from assistive technology, in place of the mark or of `leading`, and writing `aria-busy="true"` on the button with `onOpen` and on the row's root without it.
    With `onOpen` the busy button also takes `aria-disabled="true"`, never `disabled`, so it keeps its focus and its place in the tab order, shows the progress cursor, and a press calls no `onOpen`; beside `disabled` it stays natively disabled and takes no `aria-disabled`.
    The row draws no busy text, so the companion says what is in flight in `detail` where the wait is perceptible, and passes `busy: false` when the work ends.
    While `busy` the row detaches the slot element of `leading`, and attaches the same one again, with its content intact, when `busy` ends.
    Fabricate coerces none of `muted`, `truncateName`, `disabled` and `busy` to a boolean, so only `true` and `false` are in the contract: the string `'false'` dashes the row, truncates its name, disables its button and marks it busy.
  - `onOpen` is an optional callback, called with no argument, on each press of the button by pointer, Enter or Space while it is not `disabled`; passing it draws the whole row as one button, and omitting it draws the read-only row.
    It is not called by `mount`, `update` or `destroy`.
    The row draws no state of its own: a press shows a new `selected` only when the companion's `update` passes it.
  - It takes rest keys, `data-*` attributes that land on the row's root, not on the button, so no rest name is reserved; Fabricate writes its own `data-list-row` there after them, so a key of that name is not written.
  - Its row, button and marks come from Fabricate's module sheet, rooted at `.fabricate-list-row`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - The button's keyboard ring is the window's accent ring, 2px wide and drawn 2px inside the row's edge on a layer that covers the row, in place of the ring the module draws around a button.
    The row paints its own opaque fill, `--fab-bg-1`, or `--fab-bg-2` as a card, and the ring clears 3:1 against it in every palette; the selected, hovered, success, danger and accent fills are translucent and replace it, so they sit over the ground beneath the row, and the ring clears 3:1 against each over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, so the companion mounts the row on one of those grounds.
  - `aside` is a content slot whose element is a `<div>`, drawn on a line of its own beneath the row's mark, name, detail and quantity, across the row's inner width; requesting it draws the row at the inset Fabricate gives a row with an aside.
    The row draws the content slot's children in normal flow, with no gap of its own, so the companion fills it with one element of its own that lays out its content; text there takes the row's ink and type, as the detail does.
    With `onOpen` the aside sits beneath the layer the button draws over the row, so a pointer press anywhere on it presses the button, and the button's `aria-describedby` names the element holding the slot, so the aside's text is read as the button's description.
    So the companion draws text and marks there, as a published `FillBar` or `Chip`, and nothing focusable or pressable, without `onOpen` too, because an `update` that passes `onOpen` covers it.
    For the same reason a native `title` the companion puts on its content there never shows while the row has `onOpen`, because the pointer rests on the button's layer, not on that content.
    The row never moves `aside` while it is requested: an `update` that adds or drops `onOpen`, or changes any other key, keeps the slot element in place.
  - `leading` is a content slot whose element is a `<span>`, drawn first in the row's content in place of the mark, so `art`, `icon` and `tint` are ignored while it is requested.
    The companion draws a glyph or image of its own there, marked `aria-hidden="true"` where it adds nothing to the button's name.
    The slot's element paints no tile, edge or fill, so a bare glyph there is the row's mark without the `Medallion` tile; a glyph that sets no colour of its own takes the row's ink, which clears 3:1 on the row's own fill, the selected and hovered fills and each tone's fill over the four grounds in every palette, and a glyph in a colour of its own is the companion's to measure.
  - `badges` is a content slot whose element is a `<span>`, drawn after the name on the name's line, and wrapping beneath a name that fills the line.
  - `meta` is a content slot whose element is a `<span>`, drawn beneath the name and its badges, and with `onOpen` the button's `aria-describedby` names it too.
  - `trailing` is a content slot whose element is a `<span>`, drawn after the row's content at the row's end, beside the button and above the layer the button draws over the row.
    It is the one slot that may hold controls: the companion draws one or more compact controls there, each a `<button type="button" data-keyboard-focus="true">` that acts on the row's item, as an edit button, a published `Button` or `IconButton` among them, and a press on one does not call `onOpen`.
    The companion appends each control, or a plain `<span>` mount target for each, as a child of the slot element: each child is a flex item spaced by the row's gap, 8px on a dense row and a card and 12px at the `'default'` density, all on one line that never wraps, and no control shrinks.
    The name gives up its width first, wrapping onto more lines, down to no width at all, where it is drawn a letter to a line.
    Where the controls are wider than the row's inner width, a row with `onOpen` moves them to a line of their own beneath the name, where they still run past the row's edge, and a row with no form keeps them beside a name of no width and runs them past its edge; in a card they always take a line of their own beneath the content.
    Outside a card, a row without `onOpen` that has `leading`, `badges`, `meta`, `aside` or the `'default'` density moves its controls to a line of their own beneath its content once they no longer fit beside its text on one line.
    With `truncateName` such a row's text asks for only 12 characters' width, so the name ends in an ellipsis beside the controls, which move only when they do not fit beside that width; a badge wider than the space left wraps its own text.
    Outside a card, controls on a line of their own stay at the row's end, with or without `onOpen`, and run past it only where they are wider than the row's inner width.
    So the companion measures its controls together with their gaps, and draws no more than leave the name a readable width at the narrowest width it mounts the row at.
    Each control is its own stop in the tab order: Tab reaches the row's button, then each control in the order the companion appended them, and none of them joins the button's accessible name.
    The companion gives each control an accessible name of its own that names the row's item, as `Remove Ember salt`, and chips go in `badges`.
    `disabled` dims the whole row and disables no control in `trailing`, so the companion sets each control's own `disabled`.
    The dimmed row also dims an enabled control in `trailing`, a press between two controls opens nothing, and one on the row's inset beyond the last control presses the row's button.
    The companion gives each control a target of at least 24 by 24 CSS pixels.
  - Requesting `leading`, `badges` or `meta` draws the row at the inset Fabricate gives a row with an aside, and `trailing` alone does not.
    The companion draws text and marks in `leading`, `badges` and `meta`, as a published `Chip`, and nothing focusable or pressable: with `onOpen` they lie inside the button, so a press on them presses it and calls `onOpen`, and an `update` that passes `onOpen` covers them without it.
    The companion draws only phrasing content there (text, `span`, an `i` or `img` that is `aria-hidden` or has an `alt`), because with `onOpen` the hosts sit inside a native `button`, which forbids blocks, lists and headings, and an `alt`, `aria-label` or `title` on that content joins the button's accessible name.
    The module sheet lifts them above the layer the button draws over the row, so a native `title` the companion puts on its content there shows, unlike in `aside`.
  - An `update` that adds or drops `onOpen` moves `leading`, `badges` and `meta`, and one that requests the first of `onOpen`, `leading`, `badges`, `meta`, `aside`, a `density` of `'default'` and a `layout` of `'card'`, or drops the last, moves `trailing`; only `aside` never moves.
    Fabricate detaches the slot element and attaches the same one in its new place, with its content intact, and the browser resets what it resets on those, as Prop kinds states, which for a control in `trailing` includes focus.
    So the companion changes none of those keys while focus is inside `trailing`, and moves focus to an element of its own first where it must.
  - No other published key draws a control inside the row: `leading`, `badges` and `meta` lie inside the button and `aside` beneath its layer, so a control that acts on the row's item goes in `trailing`, or beside the row, outside `target`, after the row in focus order.
  - An `update` that keeps `onOpen` keeps the button, so focus stays on it; one that passes or omits `onOpen` where the last did not draws or removes the button in the same row, so where the button holds focus the companion moves focus to an element of its own first.
    `destroy` removes the row.
- **Private:** `ListRow`'s figures and its colours beyond what its group states, its `fabricate-list-row-*` classes beyond its root, its `data-list-row` hook, and how Fabricate draws a row in its own lists and headings.

### ToggleCard

Each group states the accepted values of every key that entry publishes.

- **`ToggleCard`.**
  - It is the design system's toggle card (`<ToggleCard>` in the library): a bordered card holding a glyph, a title with a second line under it, and a switch, for one setting that is on or off.
    The switch is the one `StatusToggle` draws, so its keyboard, focus, forced-colours and ring rules are that group's.
    The card is not itself a control: a press on the title or the second line does nothing, and the switch is the only focusable element Fabricate draws in `target`.
  - `title` is required final display text, the setting's name, drawn as the card's title and used as the switch's accessible name, the same in both states.
    A name of white space alone leaves the switch with no name, so the companion never passes one.
    The name never states a position, so no "on", "off", "show" or "hide" at its start or end, as the `StatusToggle` group states.
  - `sub` is optional final display text drawn under the title in a quieter ink; absent, the second line is empty.
    It is not part of the switch's name: while it is a non-blank string it is the switch's description, which Fabricate ties to it through `aria-describedby`, so a screen reader reads it after the name when the switch takes focus; absent, blank or not a string, the switch carries no `aria-describedby`.
    A Fabricate that predates this draws the second line and describes nothing by it, refuses nothing, and `describe` cannot show it, so a sentence that must be heard there belongs in `title`.
  - `icon` is optional Font Awesome classes for the glyph drawn before the title, hidden from assistive technology; absent, a circle glyph is drawn, and `''` draws no glyph and gives the copy the glyph's width.
  - `on` is `true` or `false`, and is required: `true` draws the switch on, `false` off, and the card's own edge and fill follow `on` only through `tone`.
    Fabricate coerces nothing, so only `true` and `false` are in the contract.
    The card changes nothing itself: a press reports through `onToggle`, and the switch shows the new state when the companion's `update` passes it, which may be after the press returns.
    A companion that refuses the change passes `on` unchanged and says why in text of its own, so the card never shows a state the companion does not hold.
  - `semantics` is `pressed` or `switch`, and defaults to `pressed`: `pressed` exposes the state with `aria-pressed` and states no `role`, and `switch` states `role="switch"` and exposes it with `aria-checked`; a value outside the set draws `pressed`.
    The design-system capability's rule on announcing a switch says which to pass.
  - `tone` is `neutral`, `enabled`, `locked` or `info`, and defaults to `neutral`.
    It tints the card while `on` is `true`: `enabled` in the success family, `locked` in the accent family and `info` in the info family, each an edge on a soft fill with the second line in the secondary ink so it still reads on the tint.
    `neutral`, a card whose `on` is `false` and a value outside the set draw the resting face, and nothing is thrown or coerced.
    The tint only decorates: the switch's `aria-pressed` or `aria-checked` and its track say whether the card is on, so the colour is never the only sign of state, and a tone's edge may fall short of 3:1 against the ground.
    Under forced colours the system draws the card's edge in its text colour and the switch's track is still filled when on and hollow when off, and the tint declares no transition of its own.
    A Fabricate that predates `tone` refuses it with `"tone" is not a prop of ToggleCard`, and `describe` omits it.
  - `onToggle` is a required callback, called with no argument each time the switch is pressed, each repeat of a held Enter key included.
    The companion works out the new state from the `on` it last passed.
    It is not called by `mount`, `update` or `destroy`.
  - `ToggleCard` publishes no `unavailable` at version 1, though `StatusToggle` does, and the card takes no `disabled`.
  - A card is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, and it grows to the width of `target`.
  - It takes no rest keys, so a `data-*` key is refused (M8).
- **Private:** `ToggleCard`'s padding, gap, corner, border and fill figures, its type figures, its colours beyond what its group and the `StatusToggle` group state, the hooks and classes Fabricate's own callers use, and how Fabricate draws a card in its own windows.

### SelectionCheckbox

Each group states the accepted values of every key that entry publishes.

- **`SelectionCheckbox`.**
  - It is the design system's checkbox (`<Checkbox>` in the library): a native `<input type="checkbox">`, visually hidden, inside a `<label>` that draws a square box beside the companion's label, for one choice that is ticked or not.
    A pointer press anywhere on the box or the label presses the input, and in the labelled form the input is the only focusable element Fabricate draws in `target`, inside the standalone style root in a target with no Fabricate root, so `target.querySelector('input')` reaches it; the decorative form draws no focusable element.
    An `update` keeps the same input, so focus stays on it while its state changes; `destroy` removes it, so where it holds focus the companion moves focus first.
  - The input is named by `label`, the text its wrapping `<label>` draws, or, where it is passed, by `ariaLabel`, which must then hold that text (M22).
  - `label` is required final display text, drawn after the box and wrapping beside it, the box on its first line; it may be absent or `''` beside a non-blank `ariaLabel`, which waives it, and white space alone beside a non-blank `ariaLabel` draws as absent.
    It may also be absent or `''` beside `decorative: true`, which draws no label (`waivedWhen`).
    Without either, `mount` refuses with `SelectionCheckbox requires a non-empty "label"` (M9).
    A `label` of white space alone beside no non-blank `ariaLabel` is refused as an empty one, `SelectionCheckbox requires a non-empty "label"` (M9).
  - `ariaLabel` is optional final display text naming the input in place of `label`; beside a non-blank `label` it must contain the label's words as one run of whole words, or `mount` and `update` throw `"ariaLabel" must contain the text of "label" ("<label>" is not in "<name>")`, and beside no `label` it is the box's only name and the box draws alone.
    The companion passes it where the visible label is too short to say what ticking does, as "Ember salt spent when this stage begins" beside the label "Spent"; "Spend Ember salt when this stage begins" beside "Spent" is refused, because "Spent" is not among its words.
    An `ariaLabel` that is blank or not a string is dropped from the props and names nothing, so the name is the label's.
  - `checked` is `true` or `false`, and is required: `true` draws the box filled in the accent with a tick and states the input checked, and `false` draws it empty.
    Fabricate coerces nothing, so only `true` and `false` are in the contract: another truthy value, the string `'false'` among them, draws the box ticked, `0` and `null` draw it empty, and an absent or `''` `checked` is refused (M9).
  - `indeterminate` is `true` or `false`, and `false` when absent: `true` draws the box edged in the accent on its soft fill with a dash in place of the tick, whatever `checked` is, and states the input mixed.
    Any value but `true`, the string `'true'` among them, draws the box by `checked` alone.
    A mixed box is passed as `checked: false` with `indeterminate: true`: mixed means some of the things the box stands for are ticked, so a press asks for `true`.
  - `disabled` is `true` or `false`, and `false` when absent: `true` disables the input, draws the box at half opacity and the label in the muted ink, and the box keeps its tick, dash or empty face, so the state stays readable.
    A disabled input takes no focus, is left out of the tab order and reports nothing, so the companion says why in text beside it; another truthy value disables it too, as only `true` and `false` are in the contract.
    A disabled box is drawn at half opacity, its edge, fill and glyph together, beside the `not-allowed` cursor, so it reads as unavailable while its face stays legible; WCAG 2.2 §1.4.11 asks no contrast of an inactive control, and the figures below are the enabled box's.
  - `density` is `compact`, `default` or `comfortable`, and `default` when absent: a 16, 20 or 22px box beside a label set on 16px lines, 18px beside the 22px box, its first line centred on the box; a value outside the set draws `default`.
    The compact box draws no fill, so its edge and empty face sit on the ground beneath it; the default and comfortable boxes fill `--fab-bg-0`.
  - `tone` is `default` or `success`, and `default` when absent: `success` draws a ticked box that is not mixed filled with `--fab-success` inside a `--fab-success-strong` edge, its tick in `--fab-on-success`, at every density and on the labelled and the decorative box alike, for a row that is done; a value outside the set draws `default`, the accent.
    A `success` box that is empty or mixed draws as a `default` one, so a mixed box keeps its accent dash, and the tick, not the colour, says the box is ticked; under forced colours a ticked `success` box fills with `Highlight` as a `default` one does.
    Over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven palettes the `success` edge clears 3:1, 3.94:1 at the least, and its tick clears 3:1 on its fill, 4.79:1 at the least.
  - `onChange` is a required callback, called with one argument, `true` or `false`, the state a press asks for: the opposite of the `checked` last passed, so a press on a mixed box whose `checked` is `false` asks for `true`.
    It may be absent beside `decorative: true`, which never calls it (`waivedWhen`).
    It is called once for each press, by pointer on the box or the label or by Space on the focused input, and not by `mount`, `update` or `destroy`.
    The box changes nothing itself: the input and the box keep the `checked` and `indeterminate` last passed until the companion's `update` passes new ones, which may be after the press returns, so a companion that refuses the change passes them unchanged and says why in text of its own.
    Until that `update` lands, assistive technology hears the old state, so the companion updates inside `onChange`, optimistically, and rolls the update back if its own write fails.
  - `aria-describedby` is an `aria` key: Fabricate writes it on the input.
    It is the id of one element of the companion's, or several ids separated by spaces, holding visible text beside the box that says more than its name, such as what ticking it does.
    Each id exists in the tree that holds `target` while the box is shown, and the element it names, which may be beside `target` and need not be inside it, is not `hidden`; an id that does not exist is skipped and the others are still read.
  - Rest `data-*` attributes land on the input itself, so `data-keyboard-focus`, `data-action`, `data-cursor`, every `data-tooltip` name, and the two names Fabricate's own stylesheet reads off its own buttons, `data-validation-focused` and `data-essence-sort-direction`, are refused (M13).
    The box therefore opens no tooltip, so what ticking it does goes in text beside it, tied to it with `aria-describedby`.
  - `decorative` is `true` or `false`, and `false` when absent: `true` draws the box alone, `aria-hidden="true"`, with no `<label>`, no input and nothing focusable, for a companion row that is itself the control, as a `<button type="button" aria-pressed>` whose own text names it and whose `aria-pressed` states what the box shows.
    Only `true` draws it: any other value, the string `'true'` and `1` among them, draws the labelled box and needs its name and `onChange` (M9).
    Beside `decorative: true`, `checked`, `indeterminate`, `density` and `tone` draw the box as they draw the labelled one, and `checked` is still required; `label`, `ariaLabel`, `disabled`, `onChange`, `aria-describedby` and the rest `data-*` attributes are checked as on the labelled box, then drawn nowhere, and `onChange` is never called.
    The box is not a pointer target and reports no press, so the press, the focus, the name, the state, the disabled state and its dimming are the companion row's, and the companion keeps the box's `checked` equal to the state its row states.
    The box draws no hover or press feedback of its own, so the companion's row draws it.
    The companion strikes through its row's text, not the row: `text-decoration` on the row reaches the box's tick, and the line crosses it.
    Chromium's tree shows the row's button with its name and pressed state and no node of the box, inside a `<button aria-pressed>` row.
    In a target with no Fabricate root the seam draws the box under the standalone style root, a `<div>` drawn as `display: contents`, so a `<span>` target inside the companion's `<button>` holds that `<div>`, which the HTML content model does not allow there though the browser draws it; a companion mounts where a Fabricate root is above `target` to avoid it.
    An `update` may move a box between the decorative and the labelled form; the labelled form's input is then a new element, so the companion moves focus first where it matters.
  - The `<label>` is the pointer target, at least 24px tall around the box (WCAG 2.2 §2.5.8) and as wide as the box and its label; around the 16 and 20px boxes it reaches 4px and 2px past the box above and below, and on every side of a box drawn with no label, and it is drawn above in-flow neighbours, so the companion keeps 4px clear of any other control around a compact box and 2px around a default one, horizontally as well as vertically, or the target takes the pointer where it overlaps them.
    The target lies over the label text, so a drag across the label selects none of it.
  - The keyboard ring is the accent, 2px wide and 2px clear of the box, drawn on the box around its visually hidden input whether or not a Fabricate root is above `target`, so it reaches 4px beyond the box on every side, and the companion leaves that much inside any edge of its own that clips.
    A focused ticked box shows its accent fill, a gap of the ground and the ring, so the ring stays apart from the box's edge.
  - The state is not carried by colour alone: a ticked box draws a tick, a mixed one a dash, and an empty one neither, and the input states it to assistive technology as checked, mixed or not.
    Under forced colours the box draws in the reader's system colours: an empty box keeps its edge and draws no tick, a ticked or mixed one fills with `Highlight` and draws its glyph in `HighlightText`, a disabled box draws its edge in `GrayText`, and fills with it when ticked or mixed, undimmed, and the ring takes the reader's text colour.
  - Over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven palettes an empty box's edge clears 3:1, 3.34:1 at the least, against the ground a compact box draws on and against the fill the larger boxes enclose.
    A ticked or mixed box's accent edge clears 3:1, 5.19:1 at the least.
    The tick clears 3:1 on the accent fill, 5.90:1 at the least, and the dash on the soft fill, 3.94:1 at the least.
    The label clears 4.5:1, 6.91:1 at the least, and the disabled label, which WCAG 2.2 §1.4.3 exempts, still clears it, 4.99:1 at the least.
    Under the pointer an enabled empty box raises its edge to `--fab-text-muted`, 4.99:1 at the least, and never below its resting edge.
`--fab-bg-3` is not a supported ground for the box or its label: there the empty edge falls short of 3:1 in three palettes, 2.14:1 at the least, the label falls short of 4.5:1 in two, 3.51:1 at the least, and the ring falls short in two.
  - A box is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, and it is no wider than `target`.
    Its label and empty edge are inks of the dark scheme the standalone style root states, so on Foundry's light theme the companion paints `--fab-bg-1` on `target`; that shortfall is inferred from those inks, not measured.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"SelectionCheckbox" is not published` (M3), so the companion draws its own control there.
    A Fabricate that predates `decorative` and `tone` refuses them with `"decorative" is not a data attribute` and `"tone" is not a data attribute` (M13), and its `describe` lists neither, so the companion reads `describe('SelectionCheckbox').props.decorative` first and draws its own box where it is absent.
- **Private:** `SelectionCheckbox`'s gap, corner and type figures, its colours beyond what its group states, its `wrapper` and `input` props and so its bare form, the hooks Fabricate's own callers use, and how Fabricate draws a box in its own windows.

### Disclosure

Each group states the accepted values of every key that entry publishes.

- **`Disclosure`.**
  - It is the design system's disclosure card (`<Disclosure>` in the library): a bordered card whose head is one button, inside a heading, that shows and hides the card's body.
    The button carries `aria-expanded` and `aria-controls`, which names the body, and it is the only focusable element Fabricate draws in `target`, so `target.querySelector('button')` reaches it.
    The card paints its own `--fab-bg-2` fill inside a 1px `--fab-border` edge with an 11px corner, and it grows to the width of `target`.
  - `open` is read for truthiness and defaults to `false`: a truthy value shows the body and writes `aria-expanded="true"` on the button, and any other writes `aria-expanded="false"` and hides the body; Fabricate coerces nothing, so the string `'false'` opens the card.
    The card draws no state of its own: a press reports through `onToggle`, and the card opens or closes when the companion's `update` passes the new `open`, which may be after the press returns.
    A closed body stays in the page under the `hidden` attribute and is never removed, so what it holds keeps its state, a typed value among it, and it leaves the tab order and the accessibility tree while hidden.
    An `update` that closes the body while focus is inside it drops focus to the document body, as hiding any focused element does, so the companion moves focus to the button first.
  - `onToggle` is a required callback, called with one argument, the state asked for, `true` from a closed card and `false` from an open one, on each press of the button by pointer, Enter or Space while it is not `disabled`, each repeat of a held Enter key included.
    It is not called by `mount`, `update` or `destroy`, and a companion that refuses the change passes `open` unchanged.
  - `level` is `2`, `3`, `4`, `5` or `6` and defaults to `3`: the button sits inside a heading of that level, an `h2` to an `h6`, and any other value, `1`, a numeric string such as `'4'` or a non-integer among them, draws an `h3`.
    The companion passes the level that follows the heading above its cards, so a screen reader's heading list reaches each card at its place in the page.
  - `density` is `'card'` or `'compact'` and defaults to `'card'`: `'compact'` draws the head alone as a bar at least 28px tall with a 7px corner, its `title` in the body face at 12.5px and weight 600, over a body with no inset and no rule, so the rows you draw there sit flush at the card's full width, and any other value draws the card.
    A card at the default density held in a compact body keeps its own drawing.
    A Fabricate that predates `density` refuses it with `"density" is not a data attribute`, and `describe('Disclosure').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `disabled` is read for truthiness and defaults to `false`: a truthy value writes `aria-disabled="true"` on the button and draws the head at 62% opacity with its chevron still pointing its way; the string `'false'` disables it too, because Fabricate coerces nothing.
    The head keeps its Tab stop and its focus, so an `update` that disables the focused head leaves focus on it, and a press, Enter or Space there asks for nothing.
    The body keeps its state and stays shown or hidden as `open` says, and a control the companion draws in an open body stays enabled, so the companion sets that control's own.
  - `title` is optional final display text, the card's name, drawn inside the button at its start in the type `InspectorCard` draws its title in, the serif face at 15px and weight 600 in `--fab-text`; `''` or absence draws none.
    It wraps and is never cut, and it takes the head's free width, so what `head` holds sits after it on its line, wrapping beneath it once the two do not fit.
    A Fabricate that predates it refuses it with `"title" is not a data attribute`, and `describe('Disclosure').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `note` is optional final display text, a line under the title at 11px in `--fab-text-secondary`, which wraps; `''` or absence draws none, and it is drawn only while `title` is given.
    It reads 6.91:1 to 14.98:1 on the card's fill and 5.81:1 to 12.72:1 on the hover fill over the seven palettes, so it clears 4.5:1 under the pointer as well.
    It is no part of the button's name or the heading's: the button's `aria-describedby` names it, by an id unique to each mount, so a screen reader reads it as the button's description, and without a `note` the button carries no `aria-describedby`.
    A Fabricate that predates it refuses it with `"note" is not a data attribute`; it ships with `title`, so `describe('Disclosure').props.title` is the sign of both.
  - `head` is a content slot whose element is a `<span>`, drawn inside the button after the title and note and before the chevron, its children laid out in a wrapping row 8px apart; without a `title` it is the head's only content.
    The button's accessible name is the `title`, then the text the companion draws in `head`, in the order it is drawn, and Fabricate adds none.
    The companion passes the card's name as `title`, or draws it as text in `head`.
    The name is read in drawn order, so anything drawn before the card's name, such as a tier chip, is read first; the companion keeps it to a word or two.
    The companion draws each figure in one `span`, because the head's items are read with a space between them, so a figure split across elements is read in pieces.
    `aria-expanded` supplies open or closed, and a card with no `title` and no text in its head leaves the button unnamed.
    A glyph there is an `i` that is `aria-hidden`, or an `img` with an `alt` (empty when decorative).
    An icon-only head MUST carry its name as an `img` with a non-empty `alt` or an element with `role="img"` and an `aria-label` that matches what it shows.
    The companion puts no `aria-label` on any other element there.
    Every word in the head joins the button's name and the heading's entry in a screen reader's heading list, and the `note` is its one description channel and there is no form without a heading, so the companion keeps a run of holdings short and puts a line of detail in `note` and the rest in `body`.
    Foundry's core sheet makes a button's children pointer-transparent, so a press anywhere on the head presses the button, and a native `title` on the companion's content there never shows.
    The companion draws only phrasing content there, text, a `span` or a published `Chip` or `FillBar`, and nothing focusable or pressable, because the slot sits inside a native `button`; a list there is read as part of the name, not as a list, so the companion draws it as a run of `span`s.
    Fabricate watches the slot, and when an element in it can take focus the mount faults: its `onFault` is told with a `TypeError` naming the element's tag, and `target` is left empty, as Faults states.
    The elements it refuses are a link or an image map area with an `href`, a button, an input that is not hidden, a `select`, a `textarea`, a `label`, a `details` or `summary`, an `iframe`, `embed` or `object`, an `audio` or `video` with `controls`, an `img` with a `usemap`, and any element with a `tabindex` or that is `contenteditable`; it reads the slot's light DOM alone, so it does not see into a shadow root there.
  - `body` is a content slot whose element is a `<div>`, drawn in the body element the button's `aria-controls` names, at a 12px inset under a 1px `--fab-border` rule.
    It may hold anything, controls included, which follow the button in focus order while the body is shown.
    The body is no `region` landmark and is not named by the button, so a page of many cards adds no landmark for each.
  - The module sheet draws the chevron as two edges of a turned square in `--fab-text-muted`, pointing down while the card is closed and up while it is open, and turns it at once, so the card draws no motion under either `prefers-reduced-motion` setting; the head draws its hover fill and ring in the frame they begin, not over the half second Foundry's core sheet tweens every button by.
  - Under the pointer a head that is not disabled takes the `--fab-surface-raised` fill, and under keyboard focus it shows the window's 2px accent ring drawn 2px inside the card's edge.
    The head is at least 38px tall across the card's inner width, so its target is 24px and more.
    Over the seven palettes the chevron reads 4.99:1 to 8.38:1 on the card's fill and 4.33:1 to 7.11:1 on the hover fill, the ring 5.19:1 to 9.35:1 and 4.18:1 to 7.89:1, and `--fab-text` 8.14:1 or more on either.
    The edge reads 1.26:1 to 1.53:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, so the head's text and chevron, not the edge, mark the card out.
    Under forced colours the chevron is drawn in `ButtonText`, and in `GrayText` at full opacity while disabled, and the ring in `Highlight`, so open and closed differ by the chevron's shape, never by colour alone.
  - A card is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog.
  - It takes rest keys, `data-*` attributes that land on the card's root, not on the button, so no rest name is reserved.
    The root wraps the head and the body, so a rest `data-action` fires for a press anywhere inside the card, the body's controls included, and a rest `data-tooltip` shows over the whole card; the companion passes neither.
  - A Fabricate that predates the entry refuses `mount('Disclosure', …)` with `"Disclosure" is not published` (M3), and `describe('Disclosure')` returns `null`; adding it is additive, at `version` 1.
  - An `update` keeps the button, its heading and the body element, so focus stays on the button, except one that changes `level`, which draws the heading and the button again around the same `head` slot element, so where the button holds focus the companion moves focus first.
    `destroy` removes the card.
- **Private:** `Disclosure`'s padding, gap and type figures beyond what its group states, its `fabricate-disclosure-*` classes beyond its root, its `is-open` class, how the chevron is drawn, and its body's and its note's ids, which are unique to each mount.

### Typeahead

Each group states the accepted values of every key that entry publishes.

- **`Typeahead`.**
  - It is the design system's typeahead (`<Typeahead>` in the library), published in its data form: a search field whose list of suggestions the query drives, for one choice from a set too long to step through, which commits as it is made, and optionally for the user's own text when nothing matches.
    It is an editable combobox: the input holds focus throughout and names the active row, and the list is an overlay.
    An empty query lists nothing here unless the companion passes `openOnEmpty`, which shows a short set whole before any typing; the field never shows the current value's label, so the companion draws its current value beside it.
    The input is the only focusable element Fabricate draws in `target`, so to return focus to the typeahead the companion focuses `target.querySelector('input')`.
  - `options` is required and lists the rows the current query yields, in drawn order, each `{ value, label, icon?, detail? }`: `value` is a string or a number, `label` is required final display text, `icon` is optional Font Awesome classes for a glyph drawn before the label and hidden from assistive technology, and `detail` is optional final display text drawn as a second line under the label; a row's accessible name is its label followed by its detail.
    Fabricate filters nothing: the companion hands the list the rows its own search yields for the query it holds, in its own order and number, and caps a long result itself; Fabricate draws every row it is given inside the list's scroll.
    An item whose `value` is not a string or a number, or whose `label` is not a non-blank string, is not drawn; an `icon` or a `detail` that is not a non-blank string draws nothing.
    Two items that share a `value` are both drawn, both carry the current tick, and each reports that value, so the companion keeps values unique.
    An `options` that is not an array is a contained fault reported under `Typeahead`, which empties `target` and reports to `onFault`; an empty array lists no row.
    A member other than `value`, `label`, `icon` and `detail` is private.
  - `query` is the text in the field, a string, and is `''` when absent.
    A `query` that is not a string is outside the contract, and what is drawn for it is private.
    It is a `value` key: the field changes it itself as the user types, and an `update` that omits it keeps the current query.
  - `onQueryChange` is called with two strings, `(next, previous)`, each time an edit of the user's changes the query: a keystroke, a paste or a cut, a clear the browser makes from the field's cancel button, and Escape while nothing is shown, which reports `''`.
    It is not called by `mount`, `update`, a choice or Enter.
    The companion answers it with an `update` that passes the `options` the new query yields, in the same handler and before any `await`, so the list never shows rows for an older query.
  - `value` is the companion's current value, optional: the row whose `value` is `value`, matched by `===`, carries a tick at its end and `aria-checked="true"`.
    While `value` is a string or a number every other row carries `aria-checked="false"`, and while it is absent or `null` no row carries `aria-checked` and none is ticked.
    The current row also takes `Select`'s chosen fill beside its tick.
    Some screen readers say "not checked" on every other row while `value` is set; how a screen reader reads `aria-checked` on an option is its own.
    A `value` that is neither a string, a number nor `null` is outside the contract, and what is drawn for it is private.
  - `onChange` is a required callback, called with one argument, the chosen row's `value` exactly as `options` passed it, so a number stays a number, each time the user chooses a row by pointer or by Enter on the active row, the current row included.
    It is not called by `mount`, `update`, typing, opening or closing the list, Escape, Tab, a press outside the list or Enter with no row active.
    The typeahead changes nothing itself on a choice: the query and `value` stay as they were, and the companion passes what it keeps through `update`, as `query: ''` to empty the field after a choice.
    A choice closes the list until the query is edited again, and Enter at that query then commits nothing more; under `openOnEmpty` it stays closed until the user edits the query, focus comes back to the input or ArrowDown on a blank query opens it, so a query the companion passes through `update` after the choice, as `query: ''`, synchronously or later, does not reopen it.
  - `ariaLabel` is required and names the input and its list, final display text naming what is searched, as "Find a reward".
    The typeahead draws no caption, so the companion draws the same words as visible text beside it, and a name of white space alone leaves the field with no name.
  - `placeholder` is optional final display text shown while the field is empty, and is not the field's name.
  - `emptyLabel` is optional final display text, as "Nothing matches.", that the list shows as one quiet line in place of rows while the input holds focus on a non-blank query and `options` draws no row; absent or `''`, the list closes instead.
    Fabricate always draws a hidden polite status region, an element with `role="status"`, beside the field inside `target`, empty while the line is not shown, and writes the line into it when the line is shown and empties it when a row is listed again, so a screen reader is expected to announce the line once; the list's own line is not a second region.
    That region is the second element with `role="status"` in `target`; the first is the field's own count region, which `countLabel` writes.
    How a screen reader treats a live region is the screen reader's, and Fabricate announces no count of rows of its own, so the companion puts any count in `countLabel`.
  - `countLabel` is optional final display text drawn after the input inside the field, as "4 more, keep typing", in the field's own polite status region, as `SearchField`'s `countLabel` draws it; `''` or absence draws none.
    The companion uses it to say how many rows a capped result leaves out, and keeps it short, because past half the field it is cut.
  - `allowFree` is `true` or `false`, and defaults to `false`: while it is truthy, Enter pressed outside an IME composition with no row active reports the query through `onFreeText`, unless the query is blank, and takes the key whatever the query; Enter on an active row still chooses the row.
    Fabricate coerces nothing, so the string `'false'` turns it on, and only `true` and `false` are in the contract.
  - `onFreeText` is a callback, required while `allowFree` is truthy, called with one argument, the query with its leading and trailing white space removed, as the user's own text when no row is wanted.
    It is not called by a press, by Enter on an active row, by Enter on a blank query or inside a composition, or while `allowFree` is falsy.
    It changes nothing itself either: the companion empties the field with `query: ''` in an `update` when it takes the text.
  - `openOnEmpty` is `true` or `false`, and defaults to `false`: while it is `true`, focus on a blank query, or ArrowDown there after Escape, a choice or a press outside closed the list, opens the list with every row `options` passes, so the companion passes the whole set for `''`; Fabricate still filters nothing, and the rows follow the companion's `options` as the query changes.
    Only the literal `true` turns it on: Fabricate coerces nothing, so the string `'false'`, the string `'true'` and `1` leave it off, and only `true` and `false` are in the contract.
    Opening leaves no row active, so the first ArrowDown of an open list reaches the first row; the list opens on focus whether a press, Tab or a script moved focus there, and a press on an input that already holds focus does not reopen a list Escape or a choice closed, which ArrowDown or an edit does.
    While it is `true` and `options` draws no row for a blank query, `emptyLabel` shows there as it does for a query that matches nothing, and is said into the status region.
    A companion uses it for a short set the user should see whole; a set the user never searches is a `Select`.
    A Fabricate that predates the key refuses it with `"openOnEmpty" is not a prop of Typeahead` (M8), and its `describe('Typeahead')` omits it, so the companion passes it only where `describe('Typeahead').props.openOnEmpty` is present.
    Fabricate's own typeaheads, which pass `source`, never read it.
  - `density` is `'default'`, `'toolbar'` or `'inline'` and defaults to `'default'`: the field's shell at the heights `SearchField`'s `density` draws, 38px at radius 9, 34px at radius 9 and 30px at radius 7; any other value, `'compact'` included, draws `'default'`.
  - `error` is optional final display text: while it is a non-blank string the field takes the error face, `Select`'s danger edge on the `--fab-danger-soft` fill, its input states `aria-invalid="true"`, and the text is drawn beneath the field in the `--fab-danger-text` ink and is the input's description through `aria-describedby`; absent, `''`, white space alone or not a string, none of them is drawn.
    While the input holds focus, the field's lit border is drawn in place of the danger edge, and the fill and the message stay.
    The danger edge falls short of 3:1 against the grounds below, and forced colours remove the fill, so the message carries the error and says what to do.
    While an error shows, the list opens below the message, so it never covers it.
    The message makes the field taller, so a companion draws a field that can show an error at the `'default'` `density`, in a place that need not stay one height.
  - The list is open only while the input holds focus, the query is not blank or `openOnEmpty` is `true`, and `options` draws a row or `emptyLabel` shows; a press outside the field and the list, or a choice, closes it until the query is edited, and focus coming back to the input after a press outside opens it again.
    ArrowDown and ArrowUp move the active row and wrap at each end, ArrowDown from no active row to the first and ArrowUp to the last; each edit of the query leaves no row active, so a query typed again never brings a row back.
    While nothing is shown, ArrowDown on a blank query opens the list with no row active and takes the key only while `openOnEmpty` is `true`; otherwise it passes to the page.
    The input names the active row with `aria-activedescendant`, the row states `aria-selected="true"` and draws a 2px accent ring inside its edge, and the list scrolls it into view; focus stays in the input throughout.
    Home and End move the caret in the field, and move the active row to the first or the last row only when the caret already stands at that end of the text; PageUp and PageDown leave the list alone.
    Enter chooses the active row, leaves no row active and closes the list until the query is edited; with none active it chooses nothing, and while rows are listed it takes the key.
    Escape while the list or its empty line is shown closes it and keeps the text.
    Escape while nothing is shown and the query is not empty empties it, which reports `''` through `onQueryChange`.
    Either stops its propagation, so no listener above `target` hears it, a DialogV2's own included.
    Escape on an empty query passes untouched, so a DialogV2 that listens for it closes.
    Under `openOnEmpty` the list stays closed at the query Escape emptied, so the sequence on a typed query is close, empty, then pass on, and an edit, focus coming back to the input or ArrowDown opens it again.
    Tab and Shift+Tab move focus as the browser does and close the list without a choice, and a companion's listener above `target` hears the Tab.
    No key is acted on inside an IME composition, and a key Safari reports with `keyCode` 229 counts as one, so Enter that ends a composition chooses nothing.
    A press on a row chooses it and closes the list, and the input keeps focus, because a press inside the list does not take it; the pointer over a row fills it and moves no active row.
    Enter in the input, outside IME composition, cancels the implicit submission of the `<form>` the input is in, as the `SearchField` group states.
  - The input is a `role="combobox"` with `aria-autocomplete="list"`, `aria-expanded` and, while rows are listed, `aria-controls`; the list is a `listbox` named by `ariaLabel`, and each row an `option`.
    The line `emptyLabel` draws is shown in the overlay with no listbox.
  - The list is the entry's overlay, so `describe('Typeahead').overlays` is `true`, and it is drawn in the host the `overlayHost` chain picks when it opens, as Overlays states.
    An `overlayHost` the companion passes sits inside the same Fabricate window, so the list takes that window's palette; under the standalone style root the companion passes none, and the list opens on the standalone layer.
    The list opens beneath the field, and above it where its host has no room beneath; its placement, width and height inside the host are private.
    Its width has a 220px floor, so beside a field narrower than that in a narrow window it can overhang the window's edge.
    The list also closes, and its panel is removed, when `target` leaves its document while the mount is live, as when an `update` of a `Modal` whose content slot holds the mount closes the dialog, as Overlays states.
    A row is at least 28px tall, so each is a 24px target.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - Its field is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, and it fills the width of `target`, which the companion gives `display: flex`.
  - The keyboard mark is `SearchField`'s: while the input holds focus the shell's 1px border takes the accent and the input draws no ring of its own.
  - A row's label and detail and the empty line clear 4.5:1 on the list, on a row under the pointer and on the current row's fill in every palette, and the active row's ring and the tick clear 3:1 there; the list paints its own opaque ground, so what it opens over changes none of those.
    On the error fill, the query and the placeholder clear 4.5:1, and the lit border 3:1, over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, and the message's ink clears 4.5:1 on those grounds; none of them is stated over `--fab-bg-3`.
    Under forced colours the active row's ring is drawn in the system highlight colour and the current row keeps its tick in the text colour, so the two stay apart by shape, and the current row's fill, which forced colours remove, is never the only carrier; colour is never the only carrier of either.
  - An `update` keeps the input, so focus and the caret stay where they are unless the query is replaced, and an `update` while the list is open redraws it in place; `destroy` removes the input and closes the list, so where the input holds focus the companion moves focus first.
  - A Fabricate that predates the entry does not list it in `components`, `describe('Typeahead')` answers `null`, and `mount` refuses it with `"Typeahead" is not published` (M3), so the companion draws its own field there.
  - `source`, `itemLabel`, `itemIcon`, `onChoose`, `label`, `ariaLabelledBy`, `icon`, `inputProps`, `listClass`, `listProps`, `listMaxHeight`, `optionClass`, `optionHeight`, `optionDataAttr` and `class`, which Fabricate's own callers pass, are not published at version 1; publishing one later is additive.
- **Private:** `Typeahead`'s sizes beyond the field's height and corner, its glyph, tick and colours beyond what its group states, the list's placement, width and height, what it draws for a member or value outside its contract, and how Fabricate draws a typeahead in its own windows.

### Popover

Each group states the accepted values of every key that entry publishes.

- **`Popover`.**
  - It is the design system's anchored popover (`<Popover>` in the library): a small non-modal dialog drawn in an overlay beside an anchor element the companion owns, holding the companion's own controls in its content slot, as a value field, delta buttons and a reason field under a grid cell.
    It is for an edit the user makes and leaves with Escape or an outside press; a step the user finishes or dismisses before going on is a `Modal`.
    It draws nothing focusable inside `target`, which holds one hidden element of Fabricate's, inside the standalone style root where one is written, which is private.
    The companion mounts one `Popover` per anchor.
  - `open` is `true` to draw the panel; absence, `false` and any other value, `'true'` and `1` included, draw none, and the companion opens and closes it only through `update`.
    `update` replaces every key, so each `update` passes `open` with the popover's other keys, `anchorId` and `onClose` among them.
    An `update` that closes it detaches the `body` slot element with its contents intact, and one that opens it attaches the same element again, so the content-slot rules on detaching apply on every close and open.
  - `anchorId` is required: the `id` of the companion's anchor element, as the grid cell the popover belongs to, looked up in the document that holds the popover's `target`, never in Fabricate's own document, so in a Foundry 14 detached window it is looked up there.
    The panel is drawn only while the id names a connected element with a layout box: while it names none, or its element is removed or `display: none`, the panel is not drawn and no callback is called, and it is drawn again against the element that then carries the id.
    While `target` is disconnected, as when an `update` of another entry whose content slot holds it detaches the slot, the panel is not drawn and no callback is called, and it is drawn again once `target` is attached.
    A value that is not a string names no anchor, and the first element carrying the id is the anchor, so the companion gives it an id unique in its document.
    Fabricate writes nothing on the anchor: the companion states `aria-haspopup="dialog"` and `aria-expanded` there itself, `"false"` before the first open, and may point its `aria-controls` at the panel.
    The panel's `id` is `anchorId` followed by `-popover` and its heading's is `anchorId` followed by `-popover-title`, so the companion gives no other element either id.
  - `placement` is `'bottom-start'`, `'bottom-end'`, `'top-start'` or `'top-end'` and defaults to `'bottom-start'`: the side the panel is tried on first, under or over the anchor and 6px from it, and the anchor edge its own lines up with, the start edge being the left; a value outside the set draws `'bottom-start'`.
    The panel takes the stated side while its content fits between the anchor and 8px short of its host's edge, or while that side has the more room, else the other side, so it flips at either edge of its host.
    Its edges are clamped 8px inside its host, its height is capped to the room on the side it takes, and its body scrolls inside it once the cap is reached; where neither side has 48px, it keeps its own height, up to its host's less 16px, and overlaps the anchor.
    It is as wide as its content, at most 360px and at most its host's width less 16px.
    It is placed again when its document scrolls, when its window resizes, when an `update` changes `placement`, when the panel or the anchor changes size, and once per animation frame after its document changes, as when a reflow or a Foundry window's move shifts the anchor.
    While the anchor lies wholly outside its window's viewport or outside an ancestor that clips its overflow, as when its scroller scrolls it away, the panel is hidden, stays open and calls nothing, and it shows again when the anchor returns.
  - `title` is optional final display text drawn as the panel's level-3 heading, a level the companion cannot change, and the dialog's name where no `ariaLabel` is passed.
    One of `title` and `ariaLabel` is required: a mount with neither, or with a `title` of `''` or white space alone and no `ariaLabel`, is refused with `Popover requires a non-empty "title"` (M9).
  - `ariaLabel` is optional final display text that names the dialog in place of the heading; beside a `title` it must hold the title's words, in order and as whole words, or the mount is refused (M22), so the spoken name starts from what is shown.
    An `ariaLabel` of white space alone, or that is not a string, is dropped and names nothing; the `title` names the panel.
  - `body` is a content slot whose element is a `<div>`, drawn below the heading in a padded column the panel spaces by `gap`, which scrolls when the panel's height is capped.
    The companion fills the slot before it opens the popover, or in the same task, because focus moves into the panel a microtask after it is drawn.
    The body takes focus where the slot holds no control, and while it overflows with no control in it, it is also a Tab stop, so the keyboard scrolls it with the arrow keys, Page Up, Page Down, Home and End; it then draws the window's accent ring 2px wide inside its own edge.
    The body takes no name of its own: where it takes focus, a reader meets the companion's own content in it.
  - `closeOnOutsideClick` is `true` or `false` and defaults to `true`; only `false` turns it off, and any other value, `'false'` included, keeps the default.
    With `true`, a pointer press anywhere in the document outside the panel calls `onClose` as its `mousedown` fires, whichever button it is.
    A press on the anchor is not an outside press, so the companion's own handler on the anchor decides, as by closing the popover it opened; that handler toggles on `click`, never on `mousedown` or `pointerdown`.
    A panel counts as inside the popover from when it opens until it closes, wherever it is drawn, when a control inside the popover opened it, as the list of a `Select` the companion mounts in the `body` slot, so a press there calls nothing and the panel takes it as its own group states.
    With `false`, no press outside the panel calls `onClose`, which suits a nudge with a text field a stray press must not discard; the panel then stays drawn above a Foundry window dragged over its anchor, until Escape closes it.
  - `onClose` is a required callback, called with no argument, when the user asks to close the popover: Escape pressed while focus is in the panel or on the anchor and, as `closeOnOutsideClick` states, a press outside it.
    It is not called by `mount`, `update`, `destroy`, a press inside the panel or the anchor going.
    Fabricate does not close the popover itself: it stays open until the companion's `update` passes an `open` other than `true` or the companion calls `destroy`.
  - Focus moves into the panel as it is first drawn in an open, onto its first control, else onto its body, else onto the panel itself, which holds Foundry's keybindings off and draws no focus ring.
    When the panel is drawn again in the same open, as when its anchor returns, focus moves in only while it is on the page, so a control the user has focused since stays focused.
    Tab on the anchor moves focus into the panel, Tab from its last control moves focus to its first and Shift+Tab from its first to its last, so the keyboard stays in the panel until Escape, which always leaves it, from the panel or the anchor.
    The panel is not announced as modal, and the page behind it still takes pointer input.
    When the panel closes while focus is inside it, Fabricate moves focus to the anchor a frame later, if focus is then on the page and the anchor is connected; a press outside that is not on the anchor or in a panel opened from inside moves focus where the press puts it, so it is left there.
  - Escape pressed while focus is in the panel or on the anchor is judged as the key goes down, before any control can stop it: it calls `onClose`, prevents its default and stops there, so no listener of the companion's inside the panel hears it, Foundry's dismiss keybinding closes no window and a `Modal` the popover is drawn from stays open.
    Escape pressed on an element inside the panel whose `aria-expanded` is `"true"` when the key goes down, or inside one, is left to that element, as an open `Select` list's is, so the next Escape closes the popover; Escape pressed while focus is elsewhere calls nothing.
    An expanded tree row, an element whose `role` is `row` or `treeitem`, has nothing for Escape to close and is not such an element, so Escape on it closes the popover.
  - The panel is the entry's overlay, so `describe('Popover').overlays` is `true`, and it is drawn in the host the `overlayHost` chain picks when it opens, as Overlays states, so `target`'s overflow does not clip it.
    It is drawn at the popover family's stacking level, `z-index` 4000, above a `Modal` dialog, and a panel a control inside it opens is drawn above it.
    In a `<dialog>` opened with `showModal()` that holds the anchor or `target`, it is drawn in that dialog, as Overlays states, so it is not inert there.
  - It never animates, with or without a reduced-motion preference, and under forced colours its edge is the system text colour and its shadow is not drawn.
  - Its surface is `--fab-bg-0`, as the picker panel's is, with a 1px `--fab-border-strong` edge and the large shadow, and the title and the body's inherited ink are `--fab-text`, which clears 4.5:1 on that surface in every palette; the body's ring clears 3:1 on it.
    The edge carries no state and reads between 1.64:1 and 2.21:1 against `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in the seven palettes, so the controls the companion draws inside carry their own edges.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - Its panel is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, modal or not, on the standalone layer there.
    An `overlayHost` outside every Fabricate window is accepted, and the panel then takes the palette the document's root names rather than a window's, and the Fabricate window's keyboard rings do not reach the companion's controls in its slot.
- **Private:** `Popover`'s padding, gap, corner and type figures, its colours and placement beyond what its group states, the hidden element it keeps in `target`, and its `fabricate-popover*` classes and `data-popover-*` hooks.

### TintSwatches

Each group states the accepted values of every key that entry publishes.

- **`TintSwatches`.**
  - It is the design system's swatch strip (`<TintSwatches>` in the library): a radio group of Fabricate's tint swatches, for one colour chosen from Fabricate's tints, as an activity's or a faction's colour.
    It is the strip Fabricate's own essence editors draw, and Fabricate's tints are its whole palette: a colour outside them is not offered, because each tint is tuned for every palette and the checked swatch's ring is measured against those tints alone.
    The group is one `role="radiogroup"` element, the only element Fabricate draws directly in `target`, inside the standalone style root in a target with no Fabricate root, and each swatch in it is a `<button type="button" role="radio">`, so a swatch never submits a form of the companion's.
    The swatches fill the width of `target` in rows of cells at least 44px wide and 28px tall, 6px apart, wrapping onto a second row where `target` is narrower than ten cells, so each is a 24px target and more (WCAG 2.2 §2.5.8).
  - `value` is the checked tint's key, a string matched exactly: `'sage'`, `'mist'`, `'lavender'`, `'rose'`, `'peach'`, `'butter'`, `'aqua'`, `'mauve'`, `'verdant'` or `'azure'`; while it names a swatch that is drawn, that swatch alone states `aria-checked="true"` and draws the checked ring, and every other states `aria-checked="false"`.
    Any other value checks no swatch and is not refused: absence, `''`, `null`, a capitalised name such as `'Rose'` and a token name such as `'--fab-tag-rose'` among them, because Fabricate coerces nothing.
  - `onChange` is a required callback, called with one argument, the chosen tint's key, each time a swatch that is not checked is chosen: by a press, by Space or Enter on the focused swatch, or by an arrow key, Home or End, which move focus onto a swatch and choose it.
    It is not called by `mount`, `update` or `destroy`, nor by choosing the checked swatch.
    The strip changes nothing itself: the check stays on the `value` last passed until the companion's `update` passes a new one, which may be after the callback returns, so a companion that refuses the change passes `value` unchanged and says why in text of its own.
    Until that `update` lands, assistive technology hears the old swatch checked, so the companion updates inside `onChange`.
  - `ariaLabel` is required final display text naming the radio group, as "Activity colour"; a `mount` without it, or with `''`, is refused with `TintSwatches requires a non-empty "ariaLabel"`.
    The strip draws no caption, so the companion draws the same words as visible text beside it, and never passes a name of white space alone, which leaves the group with no name.
  - `tints` is an array of tint keys naming the swatches drawn, in its order, each once: a key outside Fabricate's ten, a repeat, a value that is not a string, `'Rose'` and `'--fab-tag-rose'` among them, is dropped; absent, not an array, or naming none of the ten, it draws all ten in Fabricate's order.
  - `labels` is an object of final display text keyed by tint key, as `{ rose: 'Rose' }`, which a swatch draws as its `aria-label` and as the `title` the pointer shows; an entry that is absent, not a string or white space alone draws nothing.
    Each swatch is named by its tint's text in `labels`, or else by Fabricate's own name for the tint, which is English and is not localized.
    A swatch has no text of its own, so its name is all a reader hears of it: in a world whose language is not English the companion passes `labels` for every tint it draws, in the world's language.
    An entry for a tint the strip does not draw names nothing.
  - `form` is `'strip'` or `'button'`, defaulting to `'strip'`: `'button'` draws one 38px square button in place of the strip, filled with the chosen tint, which opens the same swatches as a panel of square tiles in rows of four.
    A press, Enter or Space on the square opens the panel, and choosing a tile closes it, returns focus to the square and calls `onChange` with the tile's key.
    `value`, `tints`, `labels` and `onChange` mean the same in both forms, so the companion swaps one form for the other by changing `form` alone.
    Any other value draws the strip, because Fabricate coerces nothing.
    The square is named by `ariaLabel`, a comma and the chosen tint's name, and by `ariaLabel` alone while `value` checks no tint.
    The panel needs no Fabricate window around `target`: it opens on the layer over the companion's own window, dialog or popout, keeps inside that window, and takes the overlay-host rules of the other entries that open an overlay.
    Under forced colours the square keeps its tint and its edge takes the system `Highlight` colour under the pointer.
    The strip draws no No-colour radio, because `allowNone` is not published, so once a swatch is checked the strip offers no way back to none; where its record may hold no colour, the companion draws that choice as a control of its own beside it.
  - The group is one Tab stop: Tab reaches the checked swatch, or the first swatch where none is checked, and Tab again leaves the group.
    ArrowRight and ArrowDown move focus to the next swatch and ArrowLeft and ArrowUp to the previous, wrapping at each end, along the order the swatches are drawn in and never to the row below; under `direction: rtl`, read from the focused swatch, ArrowLeft moves to the next and ArrowRight to the previous, and ArrowUp and ArrowDown keep their order.
    Home moves focus to the first swatch and End to the last; each of these keys also chooses the swatch it moves to, as a radio group does, and is not passed on, and an arrow key held with Alt, Control or Meta is left to the browser.
    Every swatch carries `data-keyboard-focus`, so Foundry runs no keybinding, a canvas pan among them, while one holds focus.
    An `update` keeps every swatch that is still drawn, so focus stays where it is while the check moves; `destroy` removes them, so where a swatch holds focus the companion moves focus first.
  - The checked swatch is marked by a 2px inset ring drawn inside its colour in `--fab-biome-icon-foreground`, which clears 3:1 on every tint in all seven palettes, 3.09:1 at the least, and by `aria-checked`, so colour never carries the choice alone.
    The choice's non-visual carrier is `aria-checked`, and its visual mark is that dark ring, which is measured against the swatch's colour, not the ground around it, so on a near-black ground it reads only against the tint.
    Keyboard focus draws the 2px accent outline inset by 2px on the swatch's edge, clear of its colour, so it shows beside the checked ring; it clears 3:1 over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in all seven palettes, 5.19:1 at the least.
    Under the pointer a swatch draws the same accent as a 2px ring 1px clear outside its 1px border edge, never a fill, so a swatch's colour never changes; it draws in the frame the pointer arrives, under either `prefers-reduced-motion` setting, as the focus outline does.
    Each swatch's 1px `--fab-border` edge carries no state outside forced colours.
    A keyboard-focused swatch under the pointer draws both marks at once, the focus outline inside its edge and the hover ring outside it, 1px apart.
    Under forced colours each swatch keeps its tint and the checked ring, because the tint is the value itself, and the checked swatch's edge takes the system `Highlight` colour.
  - A strip is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window or dialog, and it is no wider than `target`.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"TintSwatches" is not published` (M3), so the companion draws its own swatches there.
- **Private:** `TintSwatches`' cell, gap and corner figures beyond what its group states, its classes and `data-manager-color-*` hooks, and its leading No-colour radio and the `noneLabel`, `noneChecked` and `onClear` props that draw it for Fabricate's own editors, which a mount refuses (M8).

### PickerRow, KindAdder and RollDataExpressionInput

Each group states the accepted values of every key that entry publishes.

- **`PickerRow`.**
  - It is the design system's requirement row (`<PickerRow>` in the library): a lead plate, a kind select, a name field that searches the companion's catalogue until the row is named, an amount and the companion's own controls, for one subject of eight kinds, as a reward or a requirement of the companion's own.
  - `value` is required and is the row's own value, a plain object `{ kind, id, level, tags, tagMatch, quantity, quantityFormula }`, which Fabricate's own editors store: `kind` is `'component'`, `'tags'`, `'essence'`, `'currency'`, `'tool'`, `'knowledge'`, `'standing'` or `'activity'`, `id` is the chosen catalogue entry's id or `''` while the row is unnamed, `level` is a `standing` row's level id, `tags` and `tagMatch`, `'any'` or `'all'`, are a `tags` row's, and `quantity` is a positive whole number.
    The published value is the row's own shape, not an `{ amount, anyOf }` form, for four reasons.
    One manifest path binds one component, mounted directly, so a reshaped value would need a wrapper component of its own.
    Its tag policy tells all-of from any-of, which an `anyOf` boolean cannot tell from an absent one.
    A rolled amount's formula has no `amount` equivalent, and Fabricate's own editors store this shape through one mapping, so a companion's row and Fabricate's read alike.
    A member the row does not draw, the formula among them, is handed back unchanged in the next value.
  - `kinds` is required and is an array of those kinds, which the kind select offers in Fabricate's kind order, the row's own `kind` always among them.
  - `catalogue` is an object of arrays keyed by kind, each entry `{ id, label, icon, img, offered, count, unit, levels }`: the name field suggests the entries whose `offered` is not `false` and whose `label` contains the typed text, `value.id` is resolved against all of them, and an `id` none holds draws the row's missing face.
  - `disabled` is a boolean that disables every control the row draws; the `trailing` slot is the companion's own.
  - `invalid` is `{ amount }`, a message that marks the amount invalid and describes it.
  - `amount` is `false`, which draws no amount, or an object of the amount's `min`, `max`, `unit` and `format`, where `format: 'signed'` draws a `standing` row's signed reward; a `knowledge`, `tool` or `activity` row never draws an amount, nor a `standing` row without `'signed'`.
  - `removable` is a boolean, `true` by default, that draws the remove button, which calls `onRemove`.
  - `allowAny` is a boolean that draws the `or…` kind menu after the amount, offering `kinds`, and makes `onSelect` required.
  - `kindLabels` is an object of final display text keyed by kind, as `{ component: 'Part' }`, naming each kind in the kind select and the kind menu.
  - `levelLabel` is final display text naming a `standing` row's level select, `{name}` being the subject's name; the select is drawn where the named entry holds ordered `levels: [{ id, label }]`, and it writes `value.level`.
  - `removeLabel` is final display text naming the remove button, `{name}` being the subject's name.
  - `amountLabels` is `{ ariaLabel, decrementLabel, incrementLabel, zeroLabel }`, final display text naming the amount and its buttons, `ariaLabel` filling `{name}`.
  - `menuHeading` and `menuHint` are final display text, the `or…` menu's eyebrow and the trigger's tooltip; the trigger is named by its visible `or…` followed by the eyebrow, so its name holds the word it shows, as `or… Or accept`.
  - `createTemplates` is an object of final display text keyed by kind, `{name}` being the typed name, that offers to create that name as the name list's last option while no entry's `label` matches it, and only beside `onCreate`.
  - `labels` is an object of final display text keyed by member, `{ kind, clear, clearHint, search, empty, noMatches, anyLevel, unknown, unknownHint, missing, missingHint, or, addTag, tagPanel, tagCount, tagSearch, noTags, tagMatch, tagMatchAny, tagMatchAll, removeTag, tagComponents, tagComponentsOne }`, each winning over the row's own words where it is not empty; `kind` and `clear` fill `{name}`.
    A published mount has no localizer, so where the companion passes no copy for a control the row draws Fabricate's own English words; in a world whose language is not English the companion passes every member the row draws, in the world's language.
  - `onChange` is a required callback, called with one argument, the whole next `value`, when the user names, retypes, re-levels, tags or re-amounts the row.
    The row draws the value last passed until the companion's `update` passes the next one, which may be after the callback returns, so a companion that refuses a change passes the old value again and says why in text of its own.
  - `onRemove` is a callback, called with no argument, when the remove button is pressed.
  - `onSelect` is a callback, required while `allowAny` is truthy, called with one argument, the kind chosen from the `or…` menu.
  - `onCreate` is a callback, called with two arguments, the kind and the typed name, trimmed, when the user takes a create offer; a `tags` row offers a new tag in its tag panel, lower-cased and less one leading `#`, and hands `onChange` the next `value` holding it first.
    Fabricate writes nothing else, so the companion adds the record to its catalogue and passes the new value itself.
    Its return value is not read: a throw or a rejected promise is reported, and the companion keeps the tag off the row by passing the old value again.
  - `leading` is a content slot, a `<span>` drawn first in the row's controls, before the amount, for the companion's own controls such as a Fixed or Rolled toggle, so a row reads leading controls, amount, `or…`, `trailing` and remove.
  - `trailing` is a content slot, a `<span>` drawn before the remove button, for the companion's own controls.
  - The kind select's slot is wide enough for the longest kind word the row offers, so a row offering `Recipe knowledge` shows it whole and rows offering the same kinds line up.
  - `detail` is a content slot, a `<div>` drawn last inside the row's own card, for fields that belong to the row; the slot takes no box, so what the companion appends in it takes a line of its own with `flex: 1 0 100%`.
    The row's controls, the amount, the `or…` menu, `trailing` and the remove button, wrap within the row when their width passes it, right-aligned, with the remove button last; a row whose controls fit is drawn as before.
  - It opens overlays, the name list, the tag panel, the kind select and the menus, so `overlayHost` is honoured, as Overlays states.
  - Its row comes from Fabricate's module sheet, rooted at `.fabricate-picker-row`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - It takes rest keys, and a `data-*` key lands on the row's root element.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"PickerRow" is not published` (M3).
- **`KindAdder`.**
  - It is the design system's kind adder (`<KindAdder>` in the library): one dashed button that appends an empty `PickerRow` of a kind the companion offers, opening a menu of the offered kinds where it offers more than one.
  - `kinds` is required and is an array of `PickerRow`'s kinds, listed in Fabricate's kind order: one kind draws a plain button that adds it, and more draw a menu button listing them.
  - `label` is required and is final display text drawn as the button's visible word.
  - `ariaLabel` is final display text naming the button, which contains `label`; absent, the visible word names it.
  - `heading` is final display text drawn as the menu's eyebrow.
  - `kindLabels` is an object of final display text keyed by kind, as `{ component: 'Part' }`, naming each menu item.
    A published mount has no localizer, so an item the companion names not draws Fabricate's English word for its kind.
  - `size` is `''` or `'28'`, the button's control-height rung, and defaults to `''`.
  - `onAdd` is a required callback, called with one argument, the chosen kind, when the button is pressed with one kind offered or a menu item is chosen.
    The companion appends its own row and moves focus to it.
  - It opens its menu as an overlay, so `overlayHost` is honoured, as Overlays states, and its button and menu are `Button`'s dashed role and `ActionMenu`'s.
  - `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"KindAdder" is not published` (M3).
- **`RollDataExpressionInput`.**
  - It is the design system's roll formula field (`<ExprInput>` in the library): a text field in the mono face that shows and writes the stored expression unchanged, with an optional row of tokens that insert a term at the caret, as a rolled reward's formula.
  - `value` is a string, the stored expression, shown byte for byte, and `''` or absence shows an empty field.
  - `onChange` is a required callback, called with one argument, the whole expression: on every typed edit, with the text as typed, and once for a pressed token.
    The field changes nothing itself: it shows the value last passed, so the companion updates inside `onChange`.
  - `ariaLabel` is required final display text naming the field.
  - `placeholder` is final display text, the companion's example, drawn while the field is empty.
  - `disabled` is a boolean that disables the field and every token together.
  - `tokens` is an array of strings, the insertable terms in row order, each a single term drawn as a button beneath the field; a blank one is dropped.
    A pressed token replaces a partial selection, and joins the end when the whole expression is selected or the caret stands inside a term, then returns focus to the field with the caret after it.
  - `tokensLabel` is final display text naming the token group, required while `tokens` is truthy.
  - `aria-describedby` is an `aria` key: the ids of the companion's own description of the field, which Fabricate writes on the field.
  - `aria-invalid` is an `aria` key, `'true'` while the companion holds the expression invalid, which Fabricate writes on the field; it pairs with the hosting `Field`'s `invalid`, which draws the error face only on a control that carries it, so the companion passes `invalid` `true` and `aria-invalid` `'true'` together and removes both together, and names the visible message beneath the field in `aria-describedby`.
  - It reads no roll data and draws no reading of what the expression resolves to, because the resolver is not published.
  - It draws no box of its own, so the companion mounts it in the `children` slot of a `Field` mounted with `as: 'div'`, which draws the box.
  - `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - Rest `data-*` attributes land on the field itself, so `data-keyboard-focus`, `data-action`, `data-cursor`, every `data-tooltip` name, and the two names Fabricate's own stylesheet reads off its own controls, `data-validation-focused` and `data-essence-sort-direction`, are refused (M13).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"RollDataExpressionInput" is not published` (M3).
- **Private:** `PickerRow`'s, `KindAdder`'s and `RollDataExpressionInput`'s figures, colours and classes beyond what their groups state, their `data-recipe-*`, `data-menu-item`, `data-popover-offer` and `data-expr-*` hooks, the row's parts and its `readonlyKinds`, `rollable`, `reward`, `clearable`, `removeHook`, `nameProps`, `removeProps`, `detail` and `class`, the adder's `hook`, `triggerHook` and `menuClass`, and the field's `resolve`, `unresolvedLabel` and `class`, which a mount refuses (M8).

### ChoiceGroup

Each group states the accepted values of every key that entry publishes.

- **`ChoiceGroup`.**
  - It is the design system's choice group (`<ChoiceGroup>` in the library): one requirement or reward satisfied by any one of its members, drawn as `PickerRow`s, with the adder that appends one, over a value the companion maps from its own records.
  - `group` is required and is the group's own value, a plain object `{ members, chooser, awardStrategy, awardCount, awardCountFormula, selectionFormula, withReplacement }`: `members` is an array of `PickerRow` values, each as `PickerRow`'s `value` states, and each may carry a `selectionRange` `{ from, to }` of whole numbers; `chooser` is `'playerChooses'` or `'rolled'`, `awardStrategy` is `'anyOne'` or `'upTo'`, `awardCount` is a positive whole number, though the editor's stepper does not go below `2`, and `awardCountFormula` a roll expression in its place, `selectionFormula` is the roll expression a `'rolled'` group selects by, and `withReplacement` is `true` where an `'upTo'` group that is `'rolled'` may award one member more than once.
    The rows read and write the members as they are, so a member of any kind, and a member a row does not draw, is handed back unchanged; members are told apart by their place in `members`, not by their `id`, which two members may share.
  - `offer` is required and is `{ kinds, catalogue }`: `kinds` is an array of `PickerRow`'s kinds, which every row's kind select and the adder's menu offer, and `catalogue` is `PickerRow`'s `catalogue`, which every row searches.
    A `group` that is not a plain object, or whose `members` is not an array, and an `offer` that is not a plain object or holds any other member, are refused on `mount` and on `update` (M24), as `"group.members" must be an array` and `"offer.readonlyKinds" is not a member of "offer"`.
  - `side` is `'ingredient'`, the default, or `'result'`.
    On the ingredient side one member draws a bare `PickerRow` whose `or…` menu appends another, two or more draw the `Any one of` box with one adder, and none draws the adder alone, which appends the first.
    On the result side the group is always the box, under an award header that writes `chooser`, `awardStrategy`, `awardCount`, `awardCountFormula`, `selectionFormula` and `withReplacement`, and each member of a rolled group draws a range cell that writes its `selectionRange`.
  - `anyOneOfHint` is final display text, the note beside the ingredient box's `Any one of` pill.
  - `orHint` is final display text, the tooltip of the bare row's `or…` trigger.
  - `addAlternativeLabel` is final display text, the box adder's visible word, which also names it.
  - `kindLabels` is an object of final display text keyed by kind, as `{ component: 'Part' }`, naming each kind in every row and in the adder's menu.
    A published mount has no localizer, so every other word the group draws, its pill, its award header, its range cells and the copy of the rows it draws, is Fabricate's English, even in a world whose language is not English.
    The ingredient side's card takes focus as a whole, so it is a group: the box is named by its `Any one of` pill, and one member, or none, by the word `Requirement`.
  - `onChange` is a required callback, called with one argument, the whole next `group`, when the user edits a member, appends one, removes one while another is left, or changes a setting the award header draws.
    An appended member is `{ kind, id: '', tags: [], tagMatch: 'any', quantity: 1 }`, and focus moves to its name field once the companion passes it back; after a remove, focus moves to the member taking the removed one's place, else the one before.
    The group draws the group last passed until the companion's `update` passes the next one, so a companion that refuses a change passes the old group again and says why in text of its own.
  - `onRemove` is a callback, called with no argument, when the user removes the last member; the group writes nothing more, so the companion drops it.
  - `memberDetail` is an item slot: `true` requests one host element for each member of `group.members`, drawn last inside that member's own `PickerRow` card, as `PickerRow`'s `detail` is, on both sides and in the bare row and the box alike; `false`, `undefined` or absence draws no host.
    The members carry no id, so the hosts are told apart by position: `handle.slot('memberDetail', index)` returns the host of the member at `index`, and `null` for an index the members do not hold, and the host at a position stays for as long as the group has that many members.
    The host at position `i` always sits in the row of `members[i]`, and the last host is released when the group shortens, so the companion redraws every host from the new `group.members` after an `update` that removes or adds a member.
    The host sits in a box of Fabricate's own, which takes a full line last in the card, below the remove button and the amount, so the companion fills the host with nothing of its own that sets `flex`.
    An All-of member, which both sides draw as a chip, has no host drawn.
  - It opens overlays, its rows' and the adder's, and on the result side the award header's select and menus, so `overlayHost` is honoured, as Overlays states.
  - Its box comes from Fabricate's module sheet, rooted at `.fabricate-choice-group`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"ChoiceGroup" is not published` (M3).
- **Private:** `ChoiceGroup`'s figures, colours and classes beyond what its group states, its `data-recipe-*` and `data-validation-target` hooks (the `validationTarget` of the five controls listed in the manifest section is a prop of their own and does not publish this one), its award header and range cell, and its `onCreate`, `createTemplates`, `reward`, `mintId`, `optionDetail` and `class`, which a mount refuses (M8).

### DurationField

Each group states the accepted values of every key that entry publishes.

- **`DurationField`.**
  - It is the design system's duration field (`<DurationField>` in the library): one vertical stepper per calendar unit, for a span of time the companion reads in its own calendar, as a deadline or a delay.
    It never converts a count into another unit, so what one month or one week means is the companion's.
    It is drawn in one of two forms, which `layout` picks: the inline form draws the unit columns in `target`, and the popover form draws a trigger in `target` whose panel holds them.
  - `value` is a plain object of whole-number counts keyed by `'years'`, `'months'`, `'weeks'`, `'days'`, `'hours'` and `'minutes'`, or `null`; a count that is absent, not a finite number or below zero draws `0`, a fractional count draws its whole part, and `null`, absence and a value whose every unit counts zero draw an empty duration.
  - `units` is an array of those unit names, the columns drawn, always in that descending order and each once; a name outside them is dropped, and absent, not an array, or naming none of them, it draws `'years'`, `'months'`, `'days'`, `'hours'` and `'minutes'`, so `'weeks'` is drawn only where the companion names it.
    A companion whose `value` may hold a count of a unit names that unit, because the inline form has no clear and a unit it does not draw cannot be stepped down.
  - `layout` is `'inline'`, the default, or `'popover'`; any other value draws `'inline'`.
  - `showLabel` is a boolean, `true` by default, that draws, in the inline form alone, a compact reading of the value above the columns in Fabricate's own abbreviations; the popover form ignores it.
  - `emptyLabel` is final display text read while every unit counts zero: the inline form's compact reading, and the trigger's words in the popover form; absent or white space alone, the trigger reads Fabricate's English `Add duration`.
  - `summary` is final display text read while a unit counts: the inline form's compact reading, and the trigger's visible words and its name's tail in the popover form, as `1 tenday, 6 bells`; absent or white space alone, Fabricate's English formatting of the value is drawn.
  - `disabled` is a boolean that disables every stepper and, in the popover form, the trigger, which then opens nothing.
  - `ariaLabel` is required final display text naming the field, as "Deadline"; a `mount` without it, or with `''`, is refused with `DurationField requires a non-empty "ariaLabel"` (M9).
    In the inline form it names the `role="group"` element that holds the columns.
    In the popover form it names the panel, and the trigger is named by it, a colon and the trigger's visible words, as `Deadline: 1 week, 3 days`.
  - `unitLabels` is an object of final display text keyed by unit name, as `{ weeks: 'Tendays' }`, drawn as that unit's column heading and as its stepper's name; an entry that is absent, not a string or white space alone draws Fabricate's English word for the unit.
    A published mount has no localizer, so the steppers' `Decrease` and `Increase` words, the trigger's right-click hint and, where `summary` is absent, the trigger's words and the compact reading are Fabricate's English even in a world whose language is not English; the companion passes `unitLabels`, `emptyLabel` and `summary` in the world's language.
  - `onChange` is a required callback, called with one argument, the whole next value, each time a stepper steps or a typed count is committed, and in the popover form when a right-click on the trigger clears the drawn units.
    The value is `null` once every unit counts zero and no key outside the six unit names remains; otherwise every key of `value` the step did not set is handed back unchanged, and a count is never moved into another unit.
    A right-click zeroes the drawn units alone, keeping a unit not drawn and every key outside the six, and calls nothing when no drawn unit counts.
    It is not called by `mount`, `update` or `destroy`.
    The field draws the value last passed until the companion's `update` passes the next one, so a companion that refuses a change passes the old value again and says why in text of its own.
  - In the inline form each column's stepper takes the keys `Stepper`'s group states, and no element of the field takes focus of its own.
  - In the popover form the trigger is a `<button type="button">` drawn as a chip 34px high, its words on one line ending in an ellipsis where they do not fit, stating `aria-haspopup="dialog"` and `aria-expanded`; a press, Enter or Space toggles the panel, and the panel is `Popover`'s, so focus moves into it onto its first control as it opens, Tab and Shift+Tab move among its steppers and wrap inside it, and Escape, from the panel or the trigger, or a press outside it closes it and returns focus to the trigger, as `Popover`'s group states.
  - The panel is the entry's overlay, so `describe('DurationField').overlays` is `true`, and it is drawn in the host the `overlayHost` chain picks when it opens, as Overlays states.
    It is drawn at the trigger, under it where it fits, at least 56px a unit and growing with its widest heading, and never wider than `Popover`'s 360px, where the columns share the width and their headings end in an ellipsis.
  - It is drawn the same in the Manager, the player window and, under the standalone style root, a companion's own window that holds `target` in no `<form>`, because each stepper's Enter submits a form it is in, as `Stepper`'s group states.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"DurationField" is not published` (M3), so the companion draws its own steppers there.
- **Private:** `DurationField`'s column, gap and corner figures beyond what its group states, its compact reading and its abbreviations, the trigger's `title`, its `fabricate-duration-field*` and `manager-recipe-duration-*` classes, and its `data-recipe-duration-*` hooks.

### EditorValidationSurface

Each group states the accepted values of every key that entry publishes.

- **`EditorValidationSurface`.**
  - It is the design system's validation summary (`<ValidationSummary>` in the library): a verdict and its passing, warning and blocking counts over grouped rows, one for each check the companion ran, each with a status pill and, where it routes somewhere, a View button.
    It checks nothing itself: the companion decides every row's status and every count.
  - `title` is final display text, the heading drawn as an `<h2>` above the verdict, and defaults to Fabricate's English `Validation`; `''` draws no heading, and with `intro` also `''` no head block.
  - `intro` is final display text, the heading's explanation, drawn beneath it in the muted ink, and defaults to `''`, which draws none.
  - `summary` is a plain object `{ status, icon, title, sub }`, the verdict: `status` is `'pass'`, `'warn'` or `'block'`, which picks the verdict's tone and glyph, and is `'pass'` where absent.
    Its `icon` is Font Awesome classes for a glyph in place of its status's own, hidden from assistive technology.
    Its `title` and `sub` are final display text, the verdict's line and the sentence beneath it.
    Any other `status` is unsupported, and how it draws is private.
  - `counts` is a plain object `{ passing, warnings, blocking }` of whole numbers, one count tile for each member present, drawn in that order, and defaults to all three at `0`; a member left out draws no tile, so the companion passes the counts it can answer, and a member whose value is falsy draws `0`.
  - `countLabels` is a plain object of final display text keyed `passing`, `warnings` and `blocking`, each tile's caption; a member that is absent, not a string or `''` draws Fabricate's English `Passing`, `Warnings` or `Blocking`.
  - `groups` is an array of `{ id, icon, label, rows }` items, one group each, drawn in that order: `id` is a string unique among the groups, `icon` is Font Awesome classes for a glyph before the group's heading, hidden from assistive technology, `label` is final display text, that heading, and `rows` is an array of the group's rows.
    A row is `{ target, address, status, subject, text, viewLabel }`.
    A row's `status` is `'pass'`, `'warn'` or `'block'`, drawn as the row's glyph and a pill toned positive, warning or danger that reads its status's word; any other value is unsupported, and how it draws is private.
    A row's `subject` is final display text, the row's line, and its `text` final display text drawn beneath it in the muted ink where it is not `''`.
    A row's `target` and `address` are data Fabricate hands back unread: a row where either is truthy draws a View button, and one with neither draws none.
    A row's `viewLabel` is final display text, that row's View verb, in place of the `view` member of `verbLabels`.
    In each group the `'block'` rows are drawn first, and under `issuesFirst` the `'warn'` rows after them; every other row keeps the order the companion passed.
    A group's and a row's other members are dropped and never drawn, as the publishable subset states.
  - `statusLabels` is a plain object of final display text keyed `pass`, `warn` and `block`, each status pill's word; a member that is absent, not a string or `''` draws Fabricate's English `Pass`, `Warning` or `Blocks enable`.
  - `verbLabels` is a plain object of final display text `{ view, viewNamed }`: `view` is each View button's verb where its row passes no `viewLabel`, and draws Fabricate's English `View` where it is absent, not a string or `''`; `viewNamed` is the template that names each View button, in which `{action}` becomes the button's verb and `{subject}` its row's `subject`, and draws Fabricate's English `{action}: {subject}` where it is absent, not a string or `''`.
    The companion keeps `{action}` in its template, so the button's name contains its visible verb.
  - `issuesFirst` is `true` or `false` and defaults to `false`: `true` draws each group's `'warn'` rows above its `'pass'` rows, after its `'block'` rows, which are drawn first either way.
  - `onSelectIssue` is a callback, called with two arguments, the row's `target` and its `address`, `undefined` where the row holds none, when the user presses a row's View button, by pointer, `Enter` or `Space`.
    It is not called by `mount`, `update` or `destroy`, and Fabricate moves no focus, so the companion shows what the row names and moves focus there itself.
    Without it a View button is still drawn and a press does nothing, so the companion passes it wherever a row has a `target` or an `address`.
  - Each View button is a native `<button type="button">` whose visible text is its verb and whose name fills the `viewNamed` template, as "View: Step 2 has no ingredients"; the surface handles no key of its own, and its pills, glyphs and count tiles take no focus.
  - A published mount has no localizer, so every word the surface draws where the companion passes none, the heading's default, the tile captions, the pills' words and each View button's verb and name, is Fabricate's English even in a world whose language is not English; the companion passes `title`, `countLabels`, `statusLabels` and `verbLabels` in the world's language.
  - Its verdict, tiles and rows come from Fabricate's module sheet, rooted at `.fabricate-validation`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused with `EditorValidationSurface needs a Fabricate window ancestor` (M16).
    The heading draws as the Manager's tab heading does under any Fabricate root, in the serif face at 1.05rem and weight 600 with no margin, and takes its ink and line height from what surrounds it.
  - It takes no rest keys, so a `data-*` key is refused with `"<key>" is not a prop of EditorValidationSurface` (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"EditorValidationSurface" is not published` (M3), so the companion draws its own summary there.
- **Private:** `EditorValidationSurface`'s figures, colours and glyphs beyond what its group states, its `fabricate-validation*`, `manager-recipe-val-*`, `manager-recipe-rail-*`, `manager-recipe-validation*` and `manager-recipe-tab*` classes, its `data-editor-validation-*`, `data-validation-*` and `data-check` hooks, a group's and a row's `dataAttrs`, a row's `id`, `action`, `title`, `detail`, `focusTarget` and `recordId`, and its `viewLabel`, `rowDataAttr`, `viewDataAttr`, `hookAttrs`, `countAttrs` and `class` props.

#### Scenario: A published validation summary

- **WHEN** a companion mounts `EditorValidationSurface` inside a Fabricate window with one group whose rows are a `'pass'` row and a `'block'` row whose `target` is `'inputs'` and whose `address` is `'iron'`, and the user presses that row's View button
- **THEN** the `'block'` row is drawn above the `'pass'` row, and Fabricate calls `onSelectIssue` once with `'inputs'` and `'iron'`
- **AND** a row's `dataAttrs` and `action` are dropped and never drawn, and a mount outside a Fabricate window throws M16

### DataTable and SetPicker

Each group states the accepted values of every key that entry publishes.

- **`DataTable`.**
  - It is the design system's table (`<DataTable>` in the library): records compared down columns under a visible caption, one row a record and one column a value of it, with the shipped pager while `perPage` is set.
    A list whose rows are not compared column by column is a list of `ListRow`s, not a table.
  - `columns` is required and is an array of plain objects `{ key, label, ariaLabel, cell, align, mono, muted, rowHeader, sortable, width, minWidth, moreTemplate, hideBelow }`, one for each column in order.
    `key` is the row member the column reads, unique among the columns.
    `label` is final display text, the header's visible word, and `ariaLabel` is final display text that names the header in its place.
    `align` is `'center'` or `'end'`, and any other value aligns the column to its start.
    `mono` `true` draws its values in the mono face.
    `muted` `true` draws a `'text'` column's words in the muted ink, as `ListRow`'s `muted` does; only the literal `true` does, and on a selected, hovered or toned row the words take the secondary ink, where the muted ink is hard to read.
    `rowHeader` `true` draws its cells as row headers, which a screen reader reads as each row's name.
    `sortable` `true` draws the header as a sort button while `onSort` is passed.
    `width` is a CSS length, the width the column prefers, which a narrow table may still narrow.
    `minWidth` is a CSS length the column never goes below, read as `width` is: where the drawn columns' floors do not fit, the table scrolls sideways in its own box rather than crush a column; a column without `minWidth` sizes as it did before it was added.
    While the table scrolls sideways, the caption keeps the width of its box and stays at its left edge, so the heading, the count and the companion's `search` stay in view.
    `hideBelow` is `480`, `640`, `900` or `1024`: while the box the table scrolls in is narrower than that many pixels, the column's header and every one of its cells are not drawn, and leave the accessibility tree together, so each drawn cell stays under its own header, and the hidden column keeps no floor.
    Any other value, and any value on the `rowHeader` column or the first column, draws the column at every width; a hidden column's sort button and actions are out of reach at that width.
    A table with a `hideBelow` column takes the width of the box it is placed in, not of its content, so the companion places it in a box that has a width, a block or a flex row.
  - `cell` is `'text'`, the default, `'chip'`, `'figure'`, `'progress'`, `'identity'` or `'actions'`, and any other value draws `'text'`; each reads the row's member named by the column's `key`.
    A `'text'` cell draws a string or number as written, and nothing for `null` or a missing member.
    A `'chip'` cell draws a chip from `{ text, tone, icon }`, or from a bare string or number as its text, or a run of chips from an array of those, in order, dropping an item that draws no chip.
    A run's chips sit 4px apart on the cell's line and wrap onto further lines where the column is too narrow, so a 38px row grows to hold them and no chip is cut or overlaps another.
    Fabricate draws every chip it is passed, so a companion bounds a run itself, as a few chips and one that counts the rest.
    Its `tone` is `'positive'`, `'warning'`, `'info'`, `'danger'`, `'neutral'` or `'accent'`, and any other draws the untoned chip.
    Its `icon` is the Font Awesome classes of a glyph drawn before the text, and a blank `text` draws no chip, a glyph alone included.
    A `'text'` cell also takes `{ text, chip, sub }`: `text` is a string or number drawn as written, and `chip` is what a `'chip'` cell takes, one chip or an array of them, drawn after the words on their line; a `text` of any other kind draws no words, a blank or malformed `chip` draws the words alone, and a `rowHeader` cell's selection button and the column's sorting are as for any `'text'` cell.
    `sub` is final display text drawn as a second line under the words, in the muted ink, and in the secondary ink on a selected, hovered or toned row; a blank or non-text `sub` draws no line.
    A `'figure'` cell draws a string or number as written, end-aligned in the mono face, so the companion formats the figure itself; any other value draws nothing.
    A `'progress'` cell draws a task's bars from `{ bars, more }`, where `bars` is an array of `{ label, value, tone, tag }`, `empty` is the text of a cell with no bar and `more` is a whole number of further bars the companion does not list.
    Each bar's `label` is final display text, its visible name and its accessible name, and an item that is not a plain object or whose `label` is blank is dropped.
    Its `value` is a number from 0 to 1, drawn as that share of the track and as a whole-number percentage after it, and a value outside that range is clamped and one that is not a number reads 0.
    Its `tone` is `'success'`, `'warning'`, `'danger'`, `'info'`, `'accent'` or `'neutral'`, and any other draws the success tone.
    A bar's optional `tag` is `{ label, title, tone }`: `label` and `title` are final display text, and `tone` is a chip cell tone, `'neutral'` unless it is one of `'positive'`, `'warning'`, `'info'`, `'danger'` or `'accent'`.
    It draws a `Chip` at the `list` density before the label, and its `title` is the chip's tooltip; a `tag` with a blank `label` draws nothing, and the chip MUST NOT be drawn over the track at any cell width.
    A `'progress'` column MUST NOT be narrower than its bars' chips, shortest tracks and percentages, so no percentage leaves its cell; a table too narrow for them scrolls.
    Each bar is a compact 6px `FillBar` with `role="progressbar"`, named by `aria-labelledby` its label's own text, described by its tag's label and title when it has one, and carrying `aria-valuemin="0"`, `aria-valuemax="100"` and `aria-valuenow` as the whole-number percentage; the percentage after the track is hidden from assistive technology, so the value is read once.
    The first three bars are drawn, a label wider than its share is cut with an ellipsis and carries its full text as its `title`, and a line after them reads "+N more", where N is `more` plus every bar the companion lists past the third; with N of 0 there is no line.
    The column's `moreTemplate`, final display text with `{count}` standing for N, replaces that English line, as `+{count} more`, so the companion words it in the world's language.
    A `'progress'` value's optional `empty`, final display text, MUST be drawn as one muted line, in the "+N more" line's ink, when the cell draws no bar; without it a cell with no bar is empty.
    A `'progress'` column is not end-aligned, and a value that is not an object draws nothing.
    Fabricate sorts nothing, so where the column is `sortable` the companion passes `rows` in order of the mean of every bar's clamped `value`, bars past the third included, a row with no bar counting 0, and the header's `aria-sort` and `onSort` are as for any column.
    An `'identity'` cell draws a record's name from `{ label, sub, art, icon }`: `label` and `sub` are final display text, `art` is an image path and `icon` the Font Awesome classes of a glyph, and a value that is not a plain object with a non-blank `label` draws nothing.
    It draws a 28px tile, then `label` at weight 600 over `sub`, in the muted ink on the table's own ground and the secondary ink on a selected, hovered or toned row.
    A long `label` or `sub` MUST NOT widen the column: each wraps onto further lines, breaking a word too long for the column, carrying its full text as its `title` and cutting nothing, before the column goes below its `minWidth`, and without one the column may narrow to the tile.
    A portrait passes `art` and no `icon`, drawn as an `Avatar` of `art`, else of the label's initials; a record passes `icon`, drawn as a `Medallion` of `art`, else of the glyph, whose tint the cell does not set.
    A video path, or an image that fails to load, draws the initials or the glyph in its place.
    The tile is decoration, so `label` and `sub` are the cell's words and the initials are never read; on a `rowHeader` column of a table passed `onSelectRow`, the identity is the selection button's content, named by them.
    Fabricate sorts nothing, so where the column is `sortable` the companion passes `rows` in order of `label`.
    An `'actions'` cell draws an array of row actions, each `{ id, label, ariaLabel, icon, role, disabled, disabledReason, description }`, end-aligned, and drops an item that is not a plain object or whose `id` or `label` is blank.
  - An action with an `icon` draws as a 28px `IconButton` whose `label` is its name and its tooltip, and one without draws as a 28px `Button` showing `label`; `role` takes the values of that button's `role`, and any other draws `neutral`.
    `ariaLabel` is optional final display text naming an action: on an action without an `icon` the button still draws `label` and is named by `ariaLabel`, which MUST contain the visible `label` so a voice-control user can say what they see (WCAG 2.5.3, label in name), and on an action with an `icon` it names the button with `label` the fallback.
    Absent, blank or non-text draws and names the action exactly as before, and an unavailable icon action's tooltip reads the same resolved name.
    Both are native `<button type="button">`s, so `Enter` and `Space` press them, and each clears the 24px pointer target floor (WCAG 2.2 success criterion 2.5.8).
    `disabled` `true` draws the action unavailable: it writes `aria-disabled="true"`, stays in the tab order and focusable, draws the disabled face and calls nothing when pressed.
    `disabledReason` is final display text, an unavailable action's accessible description, so a user who reaches it is told why.
    `description` is final display text, an available action's accessible description, as "Opens the run in the Journal", and an unavailable action's where it has no `disabledReason`; a blank or non-text one describes nothing, and it is never a tooltip.
    An unavailable icon action's tooltip shows its `label` and then `disabledReason`, and a worded one's tooltip is `disabledReason` alone, its `label` being drawn.
    Where a column has `rowHeader` `true`, each action is also described by its row's header cell, ahead of its `disabledReason` or `description`, so a user tabbing through the actions hears whose row they act on.
  - An action's `id` is a string or a number, unique among its row's actions by its text form, `String(id)`, and a later action whose `id` repeats an earlier one's is dropped.
    Each action's `id` is `<idStem>-<row key>-<action id>`, where each of the two keys is encoded by writing every UTF-8 byte of a character outside `[A-Za-z0-9]` as `_` and two upper-case hex digits, the underscore included, so no two actions in the table share an id and `#<id>` is a CSS selector as written.
    `idStem` is a string of letters, digits, `-` and `_` that starts with a letter, unique on the screen; with none, Fabricate's own instance id is the stem.
  - `onCellAction` is a callback, called with two arguments, the row's key and the action's `id`, each as passed, when an available action is pressed.
    A press in an actions cell, and focus entering one, never call `onSelectRow`.
  - `rows` is required and is an array of plain objects, one for each row in order, whose members the columns read by `key`.
    A row's `tone` is `'info'` or `'danger'` and draws the row on that tone's soft ground with a bar on its first cell, and any other value draws none; a selected row's face wins, and the tone never states the row's state alone.
    A row's `data` member is a plain object of attributes for its `<tr>`, and the seam passes only its `data-*` names holding a string, number or boolean that no entry reserves on a control, so `{ 'data-id': 'x', 'data-action': 'y', onclick: 'z' }` draws `data-id` alone, and a `data` that is not a plain object draws none.
    The table's own attributes win over one of the same name, and `onSelectRow` receives the row with that reduced `data`.
  - `rowKey` is required and is the name of the row member whose value, a string or a number, keys each row, unique among the rows by its text form, `String(value)`.
    A function is refused (M10).
  - `heading` is required final display text, the caption's heading.
    `count` is the figure drawn after the heading, a number or final display text, as "4 of 36 claims", defaulting to the number of rows, and with `heading` it is the table's accessible name.
    `hint` is final display text drawn as a second caption line, which describes the table and is not part of its name.
    `headingHidden` `true` draws neither the heading nor the count, which stay the table's accessible name; a `search` slot or a `hint` is still drawn in the caption, and with neither the caption takes no room.
  - `sort` is `{ key, dir }`, the column the rows are sorted by and `'asc'` or `'desc'`; Fabricate sorts nothing, so the companion passes `rows` in that order.
    `onSort` is a callback, called with one argument, `{ key, dir }`, the column a sort button's press chooses and the order it applies, `'desc'` on the sorted column while it is `'asc'` and `'asc'` otherwise.
    A sortable header writes `aria-sort` while `onSort` is passed, `'ascending'` or `'descending'` on the sorted column and `'none'` on every other.
    Its glyph follows `aria-sort`: a caret up on the ascending column, a caret down on the descending one, and on every other sortable header the idle double caret, so a header not yet sorted never reads as ascending.
  - `sortLabels` is `{ ascending, descending }`, final display text describing the order a sort button's press applies, as "Sorts A to Z", written as the button's accessible description; a member that is blank draws none.
  - `perPage` is a whole number, the rows on a page, and the pager is drawn while it is 1 or more.
    `page` is the zero-based index of the page shown and defaults to `0`.
    `perPageOptions` is an array of whole numbers, the sizes offered.
    The table draws the `rows` it is passed, so the companion passes one page's rows.
    `total` is a number, the pager's count of every record, defaulting to `count` while that is a number and otherwise to the number of rows.
    `onPageChange` is a callback, called with one argument, the zero-based index of the page an arrow's press reaches, as the `Pagination` group states for its own.
    `onPerPageChange` is a callback, called with one argument, the size a page-size radio chooses, as the `Pagination` group states for its own.
  - `paginationLabels` is `{ ariaLabel, navLabel, perPageAriaLabel, previousLabel, nextLabel, perPageLabel, rangeTemplate, pageTemplate }`, the pager's copy, each member as the `Pagination` group states for its key of that name; a blank or missing member draws Fabricate's English.
    `pagerDensity` is `'default'` or `'compact'`, the pager's `density`, and any other value draws `'default'`; a compact pager closes the table's frame.
    `pagerPersistent` `true` draws the pager while `perPage` is set however few rows there are, as the `Pagination` group states for `persistent`.
    `pagerShowPage` `true` draws a compact pager's page label while there is more than one page, as the `Pagination` group states for `showPage`, and changes nothing in the default density.
  - `fill` `true` makes the table take the height of the box it is placed in, which the companion gives a height: a block with a set height, a flex column or a grid row with one; in a box with none the table draws at its rows' height.
    Its rows scroll inside the frame between a header row that stays at the top, on the frame's opaque ground over every row scrolled beneath it, and the pager and `footer`, which stay at the bottom, and few rows leave the frame full height with the pager at its foot.
    The caption, when drawn, scrolls up with the rows.
    While the rows overflow the box, the scrolling region is a Tab stop and a region named by the heading and count, drawing the focus ring inside the frame, so the keyboard scrolls it; while they fit it adds no Tab stop, so the companion wraps a filled table in no scrolling box of its own.
    Where they come to fit while the region holds focus, it stays a stop until focus leaves it.
    Fabricate coerces nothing to `fill`, `pagerPersistent`, `pagerShowPage` or `headingHidden`: any value but `true` reads as off.
  - `loading` `true` draws a status line in place of the rows.
    `error` is final display text drawn as an alert in their place, and with neither, a table with no row draws `empty`.
    `empty` is `{ icon, title, hint, action }`, the empty state's glyph, its final display title, its final display hint and its action, `{ label, icon }`, whose final display `label` is drawn as a `Button` inside the empty state, as Fabricate's filtered lists draw their Clear search, led by the glyph whose Font Awesome classes `icon` names.
    Any other member of `empty`, or an `action` that is not a plain object, is refused (M24), as `"empty.action" must be a plain object`, and any member of `action` but `label` and `icon` is dropped from the copy; an `icon` that is blank or not a string draws no glyph.
    In a `fill` table the empty state fills the room the frame has under the caption and above the pager and `footer`; in any other table it draws at its own height.
  - `onEmptyAction` is a callback, called with no argument on each press of the empty state's action; the action is drawn only while `empty.action.label` is non-blank and `onEmptyAction` is passed.
  - `selectedKey` is the key of the row drawn as selected, compared with `===`.
    `onSelectRow` is a callback, called with one argument, the row as the seam passed it, when a pointer presses a row outside its actions cell, or focus enters a control outside its actions cell in a row that is not selected.
    A press on a row-header button can call it twice, once on focus and once on the press, so treat each call as idempotent.
    Keep it to a change of state, not navigation or a new window, because focus alone calls it.
    A row is never focusable itself, so while `onSelectRow` is passed, a `'text'` cell of a column with `rowHeader` `true` draws its words as a button, the keyboard path to selection, whose press or focus selects its row and which writes `aria-current="true"` on the selected row.
    A selectable table with no `rowHeader` column draws no such button, so a keyboard user selects a row only through another control in it.
    The table draws the row `selectedKey` names until an `update` passes another.
  - `actionsLabel` is final display text naming an actions column's header where the column states no `label` and no `ariaLabel`; with none, the header is named by Fabricate's English.
  - `onRowsDrawn` is a drawn callback, called with one argument, the keys of every row now drawn, in order, each as its `rowKey` member holds it, and `[]` while `loading`, `error` or no row replaces them.
    It is called once after `mount` and once after each `update` that changes those keys or their order, once those rows are in the document, so a companion reaches a row's `<tr>` through its `data` hook there; an `update` that leaves them as they were, a row's other members changed included, does not call it, because each such row keeps its `<tr>`.
    It is not called while a flush is drawing them, nor after `destroy`.
    While `onRowsDrawn` is absent the table does no work for it, and where an `update` first passes it, it is called once with the rows then drawn.
  - `search` is a slot drawn in the caption beside the heading, in a `<span>`, for a query field of the companion's own.
    `footer` is a slot drawn inside the table's frame after the rows and the pager.
  - A published mount has no localizer, so the words Fabricate draws itself, the loading line, an actions header's name and the pager's copy a `paginationLabels` member does not pass, are Fabricate's English, even in a world whose language is not English.
  - Its frame, rows and cells come from Fabricate's module sheet, rooted at `.fabricate-data-table`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - Rest `data-*` attributes land on the table's root.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"DataTable" is not published` (M3).
- **`SetPicker`.**
  - It is the design system's set picker (`<SetPicker>` in the library): the members of a set too large to draw inline, as a bounded run of tokens, a count of the rest and a dashed Add that opens a searchable panel choosing several, which counts the options matched of the total.
  - `options` is required and is an array of plain objects `{ id, label, meta, img }`, the candidates in order.
    `id` is a string or a number, unique among them, and `label` is final display text naming the option's row and its token.
    `meta` is final display text drawn as the row's second line, and `img` is an image path drawn as the row's square avatar, its initials where `img` is empty.
    The seam passes only those four members of each option, so any other it carries is dropped and never drawn.
  - `value` is an array of option ids, the committed members, defaulting to `[]`, and any other value draws none; a member no option holds is drawn as its id.
  - `commit` is `'staged'`, the default, or `'choose'`, and any other value draws `'staged'`.
    `'staged'` buffers the panel's choices and writes them on its Apply, which writes only a change, and the panel's Clear all buffers the empty membership.
    Escape, an outside press, the Add and focus leaving the panel discard the buffer, and Escape and Shift+Tab return focus to the button that opened the panel.
    `'choose'` writes each choice as it is made and draws no token run, for a session whose working set the companion draws itself.
  - `doneLabel` is final display text, and in `'choose'` a non-blank one draws a footer in the panel with a button of that name and a polite status line counting the chosen members.
    The button closes the panel and returns focus to whatever opened it, and writes nothing, since each choice is already written.
    `chosenTemplate` is final display text in which Fabricate replaces `{count}` with the number of chosen members, the footer's status line, and absent Fabricate's English "{count} selected" is drawn.
    Both are ignored in `'staged'`, and `'choose'` without `doneLabel` draws no footer, a non-string value counting as blank.
  - `matchMeta` is `true` or `false` and defaults to `false`: `true` lets the query match an option's `meta` as well as its `label`, ignoring case, and `false` matches the `label` alone.
  - `maxTokens` is a whole number of 0 or more, the tokens drawn before the count of the rest, defaulting to `3`, and any other value draws `3`; the count is a button that opens the panel.
  - `removableTokens` is `true` or `false` and defaults to `false`; `true` draws each token with a remove control that writes the smaller membership at once, in `'staged'` too, announced by a polite status line.
  - `label` is required, waived by `ariaLabel`, and is final display text drawn as the token run's caption, which names the token group and the panel.
    `ariaLabel` is final display text that names both where `label` is empty.
  - `searchLabel` is final display text, the query field's placeholder and name.
    `emptyLabel` is final display text, the line a panel with no candidate draws.
    `addLabel` is final display text, the dashed Add's visible word, which names it.
  - `addPlacement` is `'end'`, the default, or `'start'`, and any other value draws `'end'`: `'start'` draws the Add before the tokens, first in the token group's DOM order and so first in its Tab order, and `'end'` draws it after the tokens and the count of the rest.
    It is read in `'staged'` alone, since `'choose'` draws no token run, and it moves nothing else: the panel opens at the Add wherever the Add is drawn.
    A Fabricate that predates it refuses it with `"addPlacement" is not a data attribute`, and `describe('SetPicker').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `moreTemplate` is final display text in which Fabricate replaces `{count}` with the number of members not drawn as tokens, drawn as the count's words and naming it.
    `removeTemplate` is final display text in which Fabricate replaces `{name}` with a token's `label`, naming that token's remove control.
  - `loading` `true` feeds the panel's one status line.
    `error` is final display text, which feeds that status line and disables Apply.
  - `onChange` is a required callback, called with one argument, the whole next membership as an array of ids: once for each Apply that changes it in `'staged'`, once for each choice in `'choose'`, and once for each token's remove.
    The picker draws the `value` last passed until an `update` passes the next, so a change the companion declines leaves the membership drawn as it was.
  - A published mount has no localizer, so the words Fabricate draws itself, the panel's Clear all and Apply, its count and pending lines, the status a remove announces and, where the companion passes none of its copy, the Add, the query field, the count of the rest and each token's remove control, are Fabricate's English, even in a world whose language is not English.
  - It opens an overlay, its panel, so pass `overlayHost` where it is drawn in a dialog, as Overlays states.
  - Its tokens and panel are drawn by Fabricate's own styles under a Fabricate root, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - Rest `data-*` attributes land on the picker's root.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"SetPicker" is not published` (M3).
- **Private:** `DataTable`'s and `SetPicker`'s figures, colours and classes beyond what their groups state, their `data-set-picker-*` hooks, the table's `cell`, `rowTone`, `rowAction` and `class`, and the picker's `source`, `trigger`, `addProps`, `ariaDescribedBy` and `class`, which a mount refuses (M8).

### ArmedDangerButton, LogList, WorldClockChip, FilterBar, ListState and Caption

Each group states the accepted values of every key that entry publishes.

- **`ArmedDangerButton`.**
  - It is the design system's armed danger button (`<ArmedDangerButton>` in the library): an inline two-step destructive control whose first press arms it and whose second confirms, for a removal confirmed in place rather than in a dialog.
    It is one danger `Button`, a `<button type="button">`, the only element Fabricate draws directly in `target` while the control has no `keepLabel`, inside the standalone style root in a target with no Fabricate root, so a press never submits a form around it.
  - `armed` is a boolean: `true` draws the armed face and any other value the idle face.
    The button never arms itself, so the companion passes `true` from `onArm` and `false` from `onDisarm` and once `onConfirm` has run, and keeps at most one button of a list armed.
  - `idleLabel` and `armedLabel` are required final display text, the visible words of the idle and the armed face, as "Delete" and "Confirm delete"; a `mount` without either, or with `''`, is refused with `ArmedDangerButton requires a non-empty "<key>"`.
  - `idleIcon` and `armedIcon` are Font Awesome classes, the glyph beside each face's words, `fas fa-trash` and `fas fa-triangle-exclamation` by default.
    An empty `idleIcon` draws the idle face with no glyph, and an empty `armedIcon` draws the default, because the armed face always carries a glyph, so it reads without colour.
  - `idleAriaLabel` and `armedAriaLabel` are final display text naming the button in each face by its consequence, as "Delete the Iron ingot", and each must contain its face's visible words (WCAG 2.5.3); one that does not is refused with `"<key>" must contain the text of "<label>"`.
    Absent, or white space alone, the face's visible words are its name, and the name is also the button's `title`.
    They name the single button only: a confirm row's controls are named by their visible words, and carry no `title`.
  - `ariaDescribedBy` is the `id` of an element of the companion's that describes the button, written as its `aria-describedby`; absent or `''`, none is written.
  - `disabled` is a boolean: `true` writes the native `disabled` on the single button, so the button leaves the tab order and refuses a press.
    Disabling a focused button drops its focus in Chromium and Firefox, which disarms an armed one, so the companion moves focus first.
    In the confirm row the confirm is instead `unavailable`: it carries `aria-disabled`, stays focusable and swallows the press, so the row keeps its focus, and the row can still be put away by Escape, the keep control or focus leaving, each calling `onDisarm`.
  - `busy` is a boolean for the companion's own write in flight: `true` draws the busy face, which writes `aria-busy` and `aria-disabled` and never `disabled`, so the button keeps focus and refuses a press, and neither Escape nor a blur disarms it.
  - `busyLabel` is final display text, the busy face's words and its name, as "Deleting"; it is required while `busy` is truthy, and a `mount` without it is refused with `ArmedDangerButton requires a non-empty "busyLabel" when "busy" is truthy`.
  - `size` is `''`, `'38'` or `'28'`: `'38'` stands the button among a header's 38px actions, `'28'` draws the compact rung, and any other value draws the 34px rung.
  - `tone` is `'danger'` or `'accent'`: `'accent'` draws the confirm row's confirm as a primary `Button`, for an ending that is not destructive, and any other value reads `'danger'`.
    An `armedIcon` left empty draws the warning triangle on a danger confirm and a check, `fa-check`, on an accent one, because a warning glyph on a confirm that destroys nothing misreads it, and a named `armedIcon` is drawn in either.
    A control with no `keepLabel` draws the single danger button whatever `tone` says.
  - `keepLabel` is final display text, the words of the keep control, as "Keep it".
    Given it, the armed face is an inline confirm row instead of one button: a `role="group"` element named by the `consequence`, holding the `field` slot, a ghost keep control and the confirm, all at the 28 rung.
    Absent or `''`, the control is the single button above, drawn exactly as before.
    The row draws no card or well of its own: the caller sets it in its own.
    In a narrow row the sentence wraps above the controls, and the `field` drops to its own line before the keep control and the confirm, which stay together on one line while the row can hold both and stack, the keep control first, where it cannot, so the row overflows nothing.
  - `consequence` is final display text, the row's visible sentence saying what the confirm does, as "Give them more time, nothing else changes"; it is drawn only in the row, and names its group, so a row without one takes `armedAriaLabel` as the group's `aria-label`, and with neither it carries no `role` and is a plain element.
  - `field` is a content slot whose element is a `<span>`, drawn in the row before the keep control, for one control the ending needs, such as a published `DurationField` you mount into `handle.slot('field')`.
    Focus in a panel opened from the slot counts as inside the row, and an Escape that panel consumes does not disarm it.
  - `onArm` is a required callback, called with no argument on a press of the idle face.
  - `onConfirm` is a required callback, called with no argument on a press of the armed face.
  - `onDisarm` is a required callback, called with no argument when Escape is pressed on the armed face, whose `keydown` stops at the button, or when the armed face loses focus; neither calls it while `busy`.
    In the row it is also called by the keep control, and by focus leaving the row, which focus moving into a panel opened from `field` is not and focus moving from that panel to the page is.
    Armed in place, a row put away with focus inside it returns focus to the idle face.
    The press that arms the row removes the idle button it was made on, and that button losing focus as it goes does not call it.
    Focus moves to the row's confirm when `armed` becomes `true`, and returning it to the control that armed the row is yours.
    No callback is called by `mount`, `update` or `destroy`, or while `disabled`, except that a disabled row's `onDisarm` is still called.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"ArmedDangerButton" is not published` (M3), so the companion confirms in a dialog of its own there.
- **`LogList`.**
  - It is the design system's log list (`<LogList>` in the library): a named list of past entries, as finished runs, each a line of text over its time beside an optional tile and outcome chip, which a press may open.
    It is one `role="list"` element, the only element Fabricate draws directly in `target`, inside the standalone style root in a target with no Fabricate root, and each entry is a `listitem` 44px high, or taller where it draws `chips` or `details`, whose lines end in an ellipsis where they do not fit, with the whole text as each line's `title`.
  - `ariaLabel` is required final display text naming the list, as "Finished runs"; a `mount` without it, or with `''`, is refused with `LogList requires a non-empty "ariaLabel"`.
  - `entries` is a required array of `{ key, text, when?, sub?, art?, icon?, ink?, tone?, hidden?, outcome?, tag?, chips?, details?, actions? }`, one entry per item in its order: `key` is a required non-empty string unique in the list, `text` the entry's line, `when` its time as the companion formats it, `art` an image URL drawn as a 26px tile, and `tone: 'danger'` grounds a failed entry in the danger fill.
    `outcome` is `{ icon, label, tone? }`, a chip drawn beside the name saying `label` beside the Font Awesome glyph `icon`, named without its `fas` prefix, as `fa-check`, in the ink of its `tone`, `success`, `danger`, `warning` or `info`, and in the secondary ink for any other.
    `icon` is required, and an `icon` that is not a non-blank string draws the chip with no glyph.
    A `mount` or `update` whose `entries` is not an array, or holds an entry that is not a plain object, whose `key` is absent, `''` or not a string, or whose `key` an earlier entry holds, is refused (M24), as `"entries[1].key" repeats "run-1"`.
    An entry's `props` lands on its open control and its outcome's `props` on the outcome chip, each passed holding only its `data-*` names that hold a string, number or boolean and that no entry reserves on a control, as a `DataTable` row's `data` is, so a companion hooks an entry with a `data-*` name; its other members are private.
    `sub` is secondary text drawn before `when` on the entry's second line, ellipsized with its whole text as its `title`.
    `chips` is an array of `{ label, icon?, tone?, struck?, struckLabel? }`, a run of chips drawn under the entry's line, each saying `label` after the glyph `icon` in the ink of its `tone`, `positive`, `warning`, `info`, `danger`, `neutral` or `accent`, the untoned chip for any other, and struck through where `struck` is `true`, as a declined reward; a chip whose `label` is blank is not drawn, and the entry grows to hold the run.
    `struckLabel` is final screen-reader text a struck chip says after its `label`, drawn inside the chip as visually hidden text after a comma, so a chip reads "Raven ink, declined", because the strike is drawn only; it is not drawn on a chip whose `struck` is not `true`, and a detail line's chips take it too.
    `tag` is `{ label, title?, icon?, tone? }`, a chip drawn beside the name after the outcome, as a Group mark, read as a chip of `chips` is, with `title` its plain-text hint; a blank `label` draws none.
    `details` is an array of `{ label?, text?, chips? }`, lines drawn under the chip run, each a kicker saying `label` before a sentence `text` or a run of `chips` read as the entry's `chips` are, as a choice, a cost or a note; a line with neither `text` nor `chips` is not drawn.
    `hidden` `true` draws the entry recessive, on the deepest ground with a dashed edge and its name in the secondary ink, every ink still clearing 4.5:1; its open control and actions still work, and the colour does not say the state, so say it in the action that reverses it, as Show.
    `icon` and `ink` lead an entry with no `art` with a 26px tile holding the glyph `icon` in the ink `ink`, `success`, `danger`, `neutral`, `accent`, `warning` or `info`, as a `Medallion` draws it; `art` wins where both are given.
    A chip's, an entry's and an action's `icon` is a Font Awesome glyph named without its `fas` prefix, as `fa-eye`, or its full classes, as `fas fa-eye`.
    `actions` is the entry's own row actions, in the shape of `rowActions`, drawn in place of them, and `[]` draws none.
  - `selectedKey` is the open entry's `key`: its control states `aria-pressed="true"` and draws the accent edge, and `''` or a key no entry holds selects none.
  - `onOpen` is a callback, called with one argument, the entry as the seam passed it, its `props` reduced to their data attributes, on a press of an entry, or Enter or Space on its focused control, each pressing on key down and again on each repeat while held.
    While it is passed each entry is one `role="button"` control carrying `data-keyboard-focus`, its own Tab stop, and absent, the entries are inert and take no focus.
    It is not called by `mount`, `update` or `destroy`.
  - `rowActions` is an array of row actions drawn beside each entry's line, each `{ id, label, icon?, role?, disabled?, disabledReason? }`, read as a `DataTable` actions cell reads them: an action with an `icon` draws as a 28px `IconButton` named by `label`, and one without as a 28px `Button` showing `label`, and `role` is `neutral`, `ghost`, `danger` or `ghost-danger`, the last of which a worded action draws `neutral`.
    An item that is not a plain object, whose `id` or `label` is blank, or whose `id` repeats an earlier action's by its text form, `String(id)`, is dropped.
    `disabled` `true` draws the action unavailable: it writes `aria-disabled="true"`, keeps its Tab stop, calls nothing when pressed and is described by `disabledReason`, final display text, which an unavailable icon action's tooltip shows after its `label`.
    Each action is also described by its entry's `text`, so a user tabbing through the actions hears whose entry they act on, and a press of an action never calls `onOpen`.
    Keep an action's `id` when you swap its `label` or `icon`, as Hide becoming Show: the actions are keyed by `id`, so a new `id` draws a new button and focus leaves it.
  - `idStem` is a string of letters, digits, `-` and `_` that starts with a letter, unique on the screen: each action's `id` is `<idStem>-<entry key>-<action id>`, each key encoded as a `DataTable` action's is, and with none, Fabricate's own instance id is the stem.
  - `onRowAction` is a callback, called with two arguments, the entry's `key` and the action's `id`, each as passed, when an available action is pressed; it is not called by `mount`, `update` or `destroy`.
  - `layout` is `'cards'` or `'divided'` and defaults to `'cards'`: `'divided'` draws one flush list for a frame the companion draws around it, whose rows draw no edge, corner or fill of their own and are ruled apart by a 1px `--fab-border` line, the first row unruled.
    A divided row leads with `icon` as a bare glyph in its `ink`, or `art` as a 22px tile, then the name with its `outcome` and `tag` chips, then `sub` in the secondary ink, and `when` at the row's far edge before its actions, with `chips` and `details` under that line; the line wraps whole parts, `sub` and `when` moving to a second line with `when` still at the far edge.
    The glyph or tile never leaves the name's side: a name too long for the room beside it wraps there and is never cut, its chips wrapping under it, so in a column as narrow as a 480px Manager's only `sub` and `when` move to the next line.
    A divided row keeps every state of the cards: the selected row keeps its ground and takes a 2px accent edge at its start, drawn in the reader's highlight colour under forced colours, a `danger` row the danger fill and a `hidden` row the `--fab-bg-0` ground, ruled dashed inside its bounds, with its name in the secondary ink; any other value, `'Divided'` included, draws `'cards'`.
  - Its rest keys land on the list element, so the companion hooks the list with a `data-*` key.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"LogList" is not published` (M3), so the companion draws its own list there.
- **`WorldClockChip`.**
  - It is the design system's world clock chip (`<WorldClockChip>` in the library): a 28px chip holding a glyph, an uppercase label and a value on one baseline, as the world's date and time.
    It is one element, the only one Fabricate draws directly in `target`, inside the standalone style root in a target with no Fabricate root, and it takes no focus.
  - `label` is required final display text, the chip's uppercase caption, as "World time"; a `mount` without it, or with `''`, is refused with `WorldClockChip requires a non-empty "label"`.
  - `value` is final display text drawn after the label in the monospaced face, as a date or time the companion formats; `''` draws no value.
  - `icon` is a Font Awesome class, `fas fa-clock` by default.
  - `tone` is `info`, the default, or `warning`, and the glyph, the label and the value take its ink; any other value reads `info`.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"WorldClockChip" is not published` (M3), so the companion draws its own chip there.
- **`FilterBar`.**
  - It is the design system's filter bar (`<FilterBar>` in the library): a bordered box on the `--fab-bg-1` ground at radius 9 that lays out the controls the companion draws in it on one row that wraps, 8px apart and inset 12px.
    It is one `<section>` element, the only element Fabricate draws directly in `target`, inside the standalone style root in a target with no Fabricate root, and it takes no focus of its own.
  - `ariaLabel` is required final display text naming the bar, as "Filter runs", because a `<section>` is a `region` landmark only while it has a name; a `mount` without it, or with `''`, is refused with `FilterBar requires a non-empty "ariaLabel"`.
  - `children` is a content slot: the companion draws its controls there, as published `SearchField`, `Select` and `SegmentedControl` mounts, and each element it appends is one item of the bar's row.
  - Its rest keys land on the `<section>`, so the companion hooks the bar with a `data-*` key.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"FilterBar" is not published` (M3), so the companion draws its own bar there.
- **`ListState`.**
  - It is the design system's list state (`<ListState>` in the library): a browse list's loading and error forms, drawn in place of the list's body beneath the list's own header, and the body the companion draws in its `children` slot when it holds neither.
    It draws no element of its own around the body, and it draws its forms alike under any ancestor, as `Notice` does, so it writes no standalone style root.
  - `loading` is a boolean: `true` draws the loading form, a region stating `aria-busy="true"` that holds a `role="status"` line over static skeleton rows hidden from the accessibility tree, nothing in it animating or taking focus, and it masks `error` and the body.
  - `loadingLabel` is final display text, the status line saying what is loading, as "Loading runs"; it is required while `loading` is truthy, and a `mount` without it is refused with `ListState requires a non-empty "loadingLabel" when "loading" is truthy`.
  - `skeletonRows` is a whole number from `1` to `6`, the skeleton rows drawn, `3` by default; any other value draws `3`.
  - `density` is `'default'` or `'dense'`, and each skeleton row stands the height of a selectable `ListRow` at that density; any other value reads `'default'`.
  - `error` is final display text: while it is not `''` and `loading` is not `true`, a non-blocking danger `Notice` titled with it is drawn in place of the body.
  - `errorDetail` is final display text drawn under the error's title.
  - `retryLabel` is final display text, the words of the error notice's action button, as "Try again"; `''` draws no action.
  - A `loadingLabel` or `retryLabel` of white space alone is refused with `ListState requires a non-blank string "<key>"`.
  - `onRetry` is a callback, called with no argument on each press of that action; it is required while `retryLabel` is truthy, and a `mount` without it is refused with `ListState requires a non-empty "onRetry" when "retryLabel" is truthy`.
    Absent, the notice draws no action, and it is not called by `mount`, `update` or `destroy`.
  - `children` is a content slot holding the list's ready body, drawn while `loading` is not `true` and `error` is `''`; its element is kept while either form is drawn, so what the companion drew in it is drawn again after.
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"ListState" is not published` (M3), so the companion draws its own loading and error there.
- **`Caption`.**
  - It is the design system's control caption (`<Caption>` in the library): one `<p>` of muted text, 10.5px on a 1.5 line in `--fab-text-muted` with no margin, documenting the control directly above it, as what a player sees or why a press is refused, and saying nothing about the world, which a `Callout` states.
    It is the only element Fabricate draws in `target`, it draws alike under any ancestor, so it writes no standalone style root, and it takes no focus.
  - `text` is required final display text, drawn as text and never parsed as markup; a `mount` without it, or with `''`, is refused with `Caption requires a non-empty "text"`, and one with white space alone with `Caption requires a non-blank string "text"`.
  - `id` is the caption's own `id`, a non-blank string, so the companion's control names it in `aria-describedby` and is described by the text; any other value writes no `id`.
    The `id` is the companion's, so it keeps it unique in the document.
  - `tone` is optional: `'danger'` inks the caption `--fab-danger-text`, for a message under a control that says what is wrong with it, as a name already in use, and `'warning'` inks it `--fab-warning-text`, for a consequence of the control that the user may still accept, as going over a limit; any other value, `'Danger'` and `true` among them, draws the muted caption, and nothing is coerced.
    Each ink clears 4.5:1 for the caption's 10.5px text on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette, where the plain `--fab-danger` does not; a caption that warns of something about the world, rather than its control, is still a `Callout` or a `Notice`.
  - A Fabricate that predates `tone` refuses it with `"tone" is not a data attribute`, and `describe('Caption').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
    The colour is all that marks it, so the `text` states the consequence in words.
    One that publishes `tone` but predates `'warning'` draws the muted caption for it.
  - `icon` is optional Font Awesome classes, drawn before the text as a decorative glyph, hidden from assistive technology, in the caption's own ink and type size.
    The text sits in its own element, so a wrapped second line aligns under the text and not the glyph, a blank or non-string value draws none and nothing is coerced, and a caption without it draws as before.
  - A Fabricate that predates `icon` refuses it with `"icon" is not a data attribute`, and `describe('Caption').props` shows whether the running one publishes it, adding it is additive, and the entry stays at `version` 1.
  - Its rest keys land on the `<p>`, so the companion hooks the caption with a `data-*` key.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"Caption" is not published` (M3), so the companion draws its own line there.
- **Private:** `ArmedDangerButton`'s busy glyph, its `is-armed` class, its `data-armed`, `data-busy` and `data-arm-token` hooks, and its `token`, `busyIcon` and `showTitle`, which a mount refuses (M8).
  `LogList`'s row, tile and type figures beyond what its group states, its classes, and its `action` snippet, which a mount refuses (M8).
  `WorldClockChip`'s type figures beyond what its group states, its classes and its `data-world-clock` hook.
  `FilterBar`'s class and how Fabricate insets a bar in its own manager columns.
  `ListState`'s skeleton figures beyond what its group states, its classes, and its `loadingProps` and `errorProps`, which a mount refuses (M8).
  `Caption`'s class.

### SortableList and LinkField

- **`SortableList`.**
  - It is the design system's ordered list (`<SortableList>` in the library): rows whose order is the meaning, each a line drawing its item's label and muted detail, which a GM reorders by the row's grip or its rocker chevrons, removes by its delete, and opens in place to a body the companion draws.
    It is one `<ul>` element, the only element Fabricate draws directly in `target` beside a visually hidden live region that speaks each move.
  - Its rows come from Fabricate's module sheet, rooted at `.fabricate-sortable-list`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - `items` is a required array of `{ id, label, detail? }`, one row per item in its order: `id` is a required non-empty string unique in the list, `label` the row's words and its controls' subject, and `detail` a muted line under it.
    A `mount` or `update` whose `items` is not an array, or holds an item that is not a plain object, whose `id` is absent, `''` or not a string, or whose `id` an earlier item holds, is refused (M24), as `"items[1].id" repeats "prep"`; an item's other members are private.
  - `ariaLabel` is final display text naming the list; `''` writes no name.
  - `numbered` draws each row's position before its line, from `1`.
  - `reorderable`, `true` by default, draws each row's grip and rocker chevrons, and `false` draws neither: ArrowUp or ArrowDown on a focused grip, or a press of a chevron, moves its row one place, and dropping a row dragged by its grip on another moves it there.
  - `onReorder` is a callback, called with two arguments, the moved row's index and the index it moves to, on each such move; the list does not reorder `items` itself, so the companion passes the reordered `items` back by `update`.
    A move past either end calls nothing, and it is not called by `mount`, `update` or `destroy`.
  - `removable` draws each row's delete.
  - `onRemove` is a callback, called with one argument, the item as the companion passed it, on a press of its row's delete; it is required while `removable` is truthy, and a `mount` without it is refused with `SortableList requires a non-empty "onRemove" when "removable" is truthy`.
  - `gripLabel` is a final display text template naming each grip, `{name}` filled with the row's `label`, as "Drag {name}"; `''` keeps Fabricate's own words.
  - `removeLabel` is a final display text template naming each delete, `{name}` filled with the row's `label`, as "Drop {name}"; `''` keeps Fabricate's own words.
  - `announcementTemplate` is the final display text template the live region speaks after a move, filled at `{name}`, `{position}` and `{total}`, as "{name} is now {position} of {total}"; `''` keeps Fabricate's own sentence.
  - `expandable` draws each row's chevron, which opens its row's body and closes any other.
  - `alwaysOpen` opens every body and draws no chevron.
  - `expandedId` is the open row's `id`, `''` by default, and a key no item holds opens none; the list opens a pressed row itself, and each `update` sets it again, so one that leaves it out closes the open row: the companion that keeps the open row passes back the `id` `onToggle` reports on every `update`.
  - `onToggle` is a callback, called with one argument, the `id` of the row a chevron's press opens, or `''` when it closes the open row; it is not called by `mount`, `update` or `destroy`.
  - `body` is an item slot: `true` requests a host element for each item while a body is drawn, which is while `expandable` or `alwaysOpen` is truthy; with neither, or with `false`, `undefined` or absence, no body is drawn and no host exists, and it is never required.
    `handle.slot('body', id)` returns the host for the item whose `id` it names, in that row's body, which is hidden and inert while the row is closed, and `null` for an `id` no item holds or while no body is drawn.
    An item's host is the same element across a close, a reopen and a reorder, so what the companion drew in it is kept; it is released when its item leaves `items` or no body is drawn, a published mount inside it ends with it, and an item that returns, or a body drawn again, gets a new host.
  - `row` is an item slot: `true` requests a host element for each item, which the row draws on its own line in place of the label and detail, between the number and the moves.
    `handle.slot('row', id)` returns the host for the item whose `id` it names, and `null` for an `id` no item holds or while `row` is not `true`; `false`, `undefined` or absence draws the label and detail and no host exists.
    An item's host is the same element across a reorder, and is released when its item leaves `items` or `row` stops being `true`; it works with `alwaysOpen` beside the body.
    A press or a key in a control the companion draws in a host never starts a drag, moves a row or opens one, and only the row's grip arms a drag and takes the arrow keys that reorder.
    A move speaks its sentence with the item's `label`, and focus lands on the moved row's grip.
    The line wraps where the width is too narrow for the companion's content beside the controls, the moves and the delete staying at the row's end, inside the row and reachable.
    Text dragged onto a field in a host drops into that field; only a row lifted by its grip is dropped as a row.
  - Each control's name is Fabricate's own words, or `gripLabel` or `removeLabel`, with the row's `label`, and each chevron is named by its row's `label`:
    - the grip, "Reorder {name} — use the up and down arrow keys";
    - the rocker, "Move {name} up" and "Move {name} down";
    - the delete, "Remove {name}".
  - Its rest keys land on the `<ul>`, so the companion hooks the list with a `data-*` key.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"SortableList" is not published` (M3), so the companion draws its own list there.
- **`LinkField`.**
  - It is the design system's link field (`<LinkField>` in the library): a dashed prompt a GM drops a Foundry document on, which becomes a linked card naming the document once the companion passes it as `value`, with optional copy and unlink actions and, on a link whose document is gone, Relink.
    It is one group element, the only element Fabricate draws directly in `target`.
  - Its card comes from Fabricate's module sheet, rooted at `.fabricate-link-field`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - `value` is `{ uuid, name, img }` or `null`, the linked document as the companion resolved it; `null`, or a value with neither `uuid` nor `name`, draws the empty prompt.
  - `state` is `'linked'`, `'missing'` or `'empty'`: `'missing'` paints a link whose document no longer resolves, in the danger ink with an alert glyph, and unset draws `'linked'` when there is a value.
  - `documentType` is the Foundry document name a drop must carry as its `type`, `'Item'` by default, or an array of names, of which a drop may carry any one; an empty array takes no drop.
    The payload `onDrop` receives keeps its `type`, so the companion reads there which of the names arrived.
    Where the type matters to the user, the companion names the one that arrived in `subline`, read from that payload's `type`.
    Several types are an array of names, never one string joining them with commas, which no drop's `type` equals.
    The field draws the same faces whatever it takes, since its words and glyph are the companion's `title`, `hint`, `subline` and `emptyIcon`, so the companion names in them every type the field takes.
    Accepting an array is additive, so the entry stays at `version` 1; a Fabricate that predates it takes no drop on a field given one and refuses nothing, which `describe` cannot show, so the companion takes `KickerHeading` in `components`, which ships in the same release, as the sign that it is read.
  - `title` is final display text naming the empty prompt.
  - `hint` is final display text, a line under the name.
  - `subline` is final display text, drawn under `hint`.
  - `emptyIcon` is the prompt's Font Awesome glyph, `fas fa-download` by default.
  - `compact` draws the prompt alone, never the card.
  - `showUuid` draws the uuid line under a linked name, which `'missing'` and a value with no name draw whatever is passed.
  - `disabled` dims the field, disables its actions and refuses drops.
  - `onDrop` is a callback, called with one argument, the dropped payload parsed from the drag's `text/plain` JSON, its `uuid` filled from a legacy `{ pack, id }` payload, on a drop whose `type` `documentType` takes and whose `uuid` is a non-blank string; any other drop calls nothing, and Fabricate reads no Foundry document to judge it.
    A drop `onDrop` receives stops at the field, so a drop handler of the companion's host, such as a sheet's own, does not see it; any other drop goes on to that handler.
  - `onCopy` is a callback, called with one argument, the current `value`, on a press of the copy action, drawn on a linked card only while it is passed.
  - `onUnlink` is a callback, called with no argument on a press of the unlink action, drawn on a linked card only while it is passed.
  - `onRelink` is a callback, called with no argument on a press of Relink, drawn only in `'missing'` and only while it is passed.
  - `copyLabel` is final display text naming the copy action; `''` keeps Fabricate's own words.
  - `unlinkLabel` is final display text naming the unlink action; `''` keeps Fabricate's own words.
  - `relinkLabel` is final display text, the words of Relink; `''` keeps Fabricate's own words.
  - `actions` is an array of `{ id, label, icon?, ariaLabel? }`, extra actions drawn on a linked card only while `onAction` is passed, ahead of the copy and unlink actions so unlink keeps the trailing place.
    `id` and `label` are non-blank strings, and `label` is final display text, an entry lacking either is not drawn, and a value that is not an array draws none.
    An entry with an `icon`, a Font Awesome class string, is an icon button named by `ariaLabel`, else `label`, and `label` is its tooltip.
    An entry without an `icon` is a text button showing `label`, named by `ariaLabel` where one is given.
    The actions draw in the order given, in the card's own tab order, in a row beside the identity, centred on the card's height, before the copy and unlink buttons, which stay stacked and last.
    In a field 234px wide or narrower everything takes its own row below the copy, and wraps onto further rows if it does not fit.
    They draw in the `'linked'` face only, never in `'missing'`, the empty prompt or `compact`, and `disabled` disables each.
  - `onAction` is a callback, called with two arguments, the pressed entry's `id` and the current `value`, on a press of one of them.
  - Fabricate's own words for the copy, unlink and Relink actions are:
    - copy, "Copy UUID";
    - unlink, "Unlink";
    - Relink, "Relink".
  - It takes no rest keys, so a `data-*` key is refused (M8).
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"LinkField" is not published` (M3), so the companion draws its own drop field there.
- **Private:** `SortableList`'s classes, its row, badge and chevron figures beyond what its group states, its `data-sortable-*` hooks, and its `itemLabel`, `itemKey`, `rowClass`, `rowData`, `removeData`, `announcement`, `onReorderSettled` and `class` and its `footer` snippet, which a mount refuses (M8).
  `LinkField`'s classes, its `data-item-drop-zone-*` hooks, and its `kind`, `hookAttrs` and `unlinkDataAttr`, which a mount refuses (M8).

### TreeTable

- **`TreeTable`.**
  - It is the design system's tree table (`<TreeTable>` in the library): parent and child rows two levels deep, or three, compared down columns, a `role="treegrid"` whose parents open and close, whose rows may carry a check, and whose locked rows say so in words.
    It is one `<div>` element, the only element Fabricate draws directly in `target`.
  - Its rows come from Fabricate's module sheet, rooted at `.fabricate-tree-table`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - `rows` is a required array of `{ id, parentId?, label, icon?, iconOpen?, img?, locked?, checkLocked?, leaf?, muted?, sub? }`, flat and in drawn order, each row also holding its value under each column's `key`.
  - A row whose `parentId` names another row with no parent of its own draws after that row as its child, at level 2, and any other row draws at level 1; a row that is not a plain object, or whose `id` is blank or repeats an earlier one's, is not drawn.
  - `depth` is `2` or `3` and defaults to `2`: at `3` a row whose `parentId` names a level-2 row draws after it at level 3, a level-2 row with children opens and closes as a parent does, no guide lines are drawn and `reorderable` is ignored; any other value is `2`.
    A Fabricate that predates `depth` refuses it with `"depth" is not a data attribute`, and `describe('TreeTable').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - A row's `label` is its words, `icon` its Font Awesome glyph on a 22px tile, `iconOpen` the glyph an open parent draws in its place, such as a folder-open, `locked` marks a fixed row, `checkLocked: true` draws the row's check checked and unavailable, `leaf: true` marks a row that takes no children, by a drop or by Alt+Right, `muted` draws the label and the glyph in the secondary ink, and `sub` is a muted note after the label.
  - A row's `img` is a picture, such as an item's, drawn on a 30px tile in place of its glyph, and a row with one draws its `sub` on a second line under its label, so the row grows past its height to hold both.
    A row with a picture and no children has no chevron, so it takes no chevron track and steps in only by its level's indent.
    A ticked row with a picture takes the selected wash behind the accent edge, with no bar.
  - `columns` is an array of `{ key, label, cell?, cellLabel?, width?, align?, rowHeader? }`, the `DataTable` column shape.
    The `rowHeader` column, else the first, draws the tree cell from each row's `label`, and every other column draws `row[key]` as its `cell`, `'text'`, `'chip'` or `'figure'`, in a track `width` wide, `'84px'` by default.
    A `'chip'` cell takes one chip or an array of them, drawn as a `DataTable` chip cell draws them, a run wrapping in its track and the row growing to hold it.
    An `'actions'` cell draws nothing, and so do a `'progress'` and an `'identity'` cell, and a column's `minWidth` is ignored.
    A column's `hideBelow`, `480`, `640`, `900` or `1024`, stops drawing the column, its header and its track while the box the table scrolls in is narrower than it, as `DataTable`'s does.
    The tree column and the first column never hide.
    Any other `hideBelow` value, a string or a number off the four included, is no rung and draws the column.
    A hidden column leaves the accessibility tree, and Fabricate writes no `aria-colindex`, so the drawn columns are counted in order.
    A hidden column's value is still read in the row's description.
    A value that must be seen at every width belongs in the tree column's `label` or `sub`.
    `hideBelow` measures the table's own scroll box and not the window.
    A column `width` that holds a semicolon, a brace or a colon reads as the `84px` default.
    A row's `sub` gives way after its name has shrunk to its floor, and is never wider than 45% of the name box.
    A parent's child count chip is drawn whole or not at all, and is not drawn where the tree cell is under `200px` wide.
    The row's accessible name still reads the count.
    The tree column's track is never under `152px`, enough for a child's indent, its glyph and a readable name beside the check column.
    At the narrowest widths the other columns keep their widths and the table scrolls sideways.
    A `'figure'` column's `cellLabel` is how its figure reads, a `{count}` string or a pair `{ one, other }` chosen by the figure, as `childCountTemplate` is: `{count}` is the drawn figure and the words around it are read and not drawn, so `'{count} activities'` reads "2 activities", and a template without `{count}` is read after the figure.
    A row is named by its `label`, its lock text, its child count and its `sub`, and described by its other cells in column order, so a focused row also reads the values it is compared by.
  - `ariaLabel` is required final display text naming the treegrid.
  - `expandedIds` is an array of the open parents' `id`s, and absent opens every parent.
    The table opens and closes a parent itself and keeps that across every `update`, a new `rows` included, until one passes `expandedIds` again.
    With it absent, a parent the viewer closed stays closed and a parent `rows` newly carries opens.
  - `onToggle` is a callback, called with two arguments, the parent's `id` and `true` when it opens or `false` when it closes, on a press of its chevron or on Right or Left on its row; it is not called by `mount`, `update` or `destroy`.
  - Each callback receives `id`s as text, trimmed, whatever their type in `rows`, and `selectedKey` and `checkedIds` are read the same way.
  - `selectedKey` is the selected row's `id`, `''` by default.
  - `onSelectRow` is a callback, called with one argument, the row's `id`, on a press of the row or on Enter on it; the table selects nothing itself, so `selectedKey` comes back by `update`, and while it is passed each row carries `aria-selected`.
  - `checkable` draws a check column, a box at the start of each row.
  - `checkedIds` is an array of the checked rows' `id`s.
  - `onCheck` is a callback, called with two arguments, the row's `id` and the checked state asked for, on a press of its box or on Space on its row; the box's press never selects the row, and the box shows `checkedIds` until an `update` passes the new one.
  - `mixedIds` is an array of the `id`s of rows whose box draws part-ticked, the native indeterminate state, for a parent with some of its children checked; a press on such a box asks for checked.
    A Fabricate that predates `mixedIds` refuses it with `"mixedIds" is not a data attribute`, and `describe('TreeTable').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - Without `onSelectRow`, a press anywhere on a row but its chevron checks it as a press of its box does, so the whole row is the box's pointer target, and Enter on the row checks it as Space does; the row takes the pointer cursor and lights on hover.
  - `checkLabel` is final display text naming the check column, which with each row's `label` names its box; `''` keeps Fabricate's own words.
  - `childCountTemplate` is a final display text template for a parent's child count chip, `{count}` filled with its number of children, as "{count} children", or a pair `{ one, other }` whose `one` is drawn for a single child; `''` keeps Fabricate's own words.
  - `lockedLabel` is final display text a locked row says beside its lock glyph; `''` keeps Fabricate's own words.
  - `guides`, `true` by default, draws each child's guide line down from its parent's chevron, and `false` draws none.
  - `heading` is final display text heading the table.
  - `count` is final display text drawn on the heading line after `search`, such as "17 categories · 16 can be chosen".
  - `search` is a slot: `true` requests a `<span>` host after the heading that fills the heading line, for a search field, which `handle.slot('search')` returns.
    With `false`, `undefined` or absence no host exists, and it is never required.
    The host is never narrower than a published `SearchField`'s own `180px`, or the heading line's width when that is less.
    So `count` and `actions` wrap beneath the field and are never drawn over it.
  - `actions` is a slot: `true` requests a `<span>` host after `count` at the end of the heading line, for the table's own verbs such as a New button, which `handle.slot('actions')` returns; with `false`, `undefined` or absence no host exists, and it is never required.
  - `empty` is `{ icon, title, hint, action }`, the panel drawn when no row is, its `action` a `{ label }` drawn as a button only while `onEmptyAction` is passed.
  - `onEmptyAction` is a callback, called with no argument on a press of that button.
  - `idStem` begins each row's element id, the stem and the row's `id` joined by `-`, the `id` writing each byte of a character outside `[A-Za-z0-9]` as `_` and two hex digits; with none, Fabricate's own instance id is the stem.
  - `density` is `'default'`, 38px rows, or `'compact'`, 30px rows with a 28px check column and a tree column that narrows to 96px before the table scrolls sideways, for a narrow side column.
  - `frame` is `'default'` or `'plain'` and defaults to `'default'`: `'plain'` draws no border, ground or row rules, so the table sits on its container's ground, keeps its column header for assistive technology but does not draw it, draws no child count chip, and gives each row's label its full text as a tooltip, for a narrow list whose names may clip; any other value draws the default frame.
    A Fabricate that predates `frame` refuses it with `"frame" is not a data attribute`, and `describe('TreeTable').props` shows whether the running one publishes it; adding it is additive, and the entry stays at `version` 1.
  - `reorderable`, `false` by default, lets each row that is not `locked` move: a grip leads it, a drag from that grip selects the row and drops it beside a row, into a top-level row, or on the top-level zones drawn over the column header and under the last row while the dragged row may end the top level, and Alt with Up or Down steps it among its siblings.
    While a top-level row that may not end the top level is dragged, the header zone draws refused, and a child that may not draws no zone; with `reparent` a drop over a child row's check column or grip track takes the dragged row out to the top level after that child's parent.
    A locked row draws an empty grip track, and Alt with an arrow moves it nowhere.
  - `onReorder` is a callback, called with three arguments, the moved row's `id`, the `id` of the parent it lands under or `''` for the top level, and its `index` among that level's other rows, on a drop or on Alt with an arrow; the table moves nothing itself, so the new order comes back by `update`.
    Once it does, focus follows a row the keyboard moved and the move is announced; a drop is announced at once.
  - `reparent`, `false` by default, lets a move change level: Alt with Left takes a child to the top level after its parent, Alt with Right files a top-level row last under the top-level row above it and opens that parent, and a drop may land under another parent.
    A row with children only ever moves at the top level.
  - `pinLocked`, `false` by default, holds a level's locked rows at its head: no move lands before a locked sibling, and `index` counts only the unlocked rows before the landing place.
  - `announcementTemplate` is a final display text template for a move's announcement, `{name}`, `{position}` and `{total}` filled with the row's `label` and its place among its new level's rows, and `{parent}` with the new parent's `label`; `''` keeps Fabricate's own words.
  - `topDropHeadLabel` is a final display text template for the drop zone over the column header, `{name}` filled with the dragged row's `label`; `''` keeps Fabricate's own words.
  - `topDropLabel` is a final display text template for the drop zone under the last row, `{name}` filled with the dragged row's `label`; `''` keeps Fabricate's own words.
  - `topRefusedLabel` is a final display text template for the header zone while the dragged row may not end the top level, drawn refused and taking no drop, `{name}` filled with the row's `label`; `''` keeps Fabricate's own words.
  - `gripLabel` is a final display text for each grip's tooltip; `''` keeps Fabricate's own words.
  - `filtered` is a search: while it holds a non-blank string the table draws only the rows whose `label` holds it, ignoring case, and every child of such a parent, as one flat list in drawn order with no chevron, guide or grip, and a child's `sub` names its parent ahead of its own note.
  - `parentTemplate` is a final display text template for that parent's name, `{parent}` filled with the parent's `label`; `''` keeps Fabricate's own words.
  - The table is as tall as its rows; to hold it to a pane, make `target` a column flex box of that height, and its rows scroll under the heading line and the column header, which hold.
  - An `update` that removes or hides the focused row moves focus to its parent, else to the row holding the tab stop.
  - One row holds the tab stop: Up and Down move between rows, Home and End reach the first and the last, Right opens a closed parent or moves into an open one, Left closes an open parent or moves from a child to its parent, Space checks and Enter selects.
    In a `reorderable` table Alt with an arrow is the move's and never reaches the page.
  - Fabricate's own words are:
    - the check column, "Included";
    - a locked row, "Locked";
    - a child count, "{count} children" and "{count} child";
    - each chevron, "Show the children of {name}" and "Hide the children of {name}", filled with its row's `label`;
    - a match's parent, "In {parent}";
    - the header drop zone, "Drop here to make {name} a top-level row", and the one under the last row, "Drop here to make {name} the last top-level row";
    - the refused header zone, "{name} is already the last top-level row";
    - each grip's tooltip, "Drag to move";
    - a move within a level, "Moved {name} to position {position} of {total}.";
    - a move across levels, "Moved {name} into {parent}, position {position} of {total}." and "Moved {name} to the top level, position {position} of {total}.".
  - Its rest keys land on the root `<div>`, so the companion hooks the table with a `data-*` key.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"TreeTable" is not published` (M3), so the companion draws its own table there.
- **Private:** `TreeTable`'s classes, its `data-tree-table-*` hooks, and its `class`, which a mount refuses (M8).

### PageHeader

- **`PageHeader`.**
  - It is the design system's page header (`<PageHeader>` in the library), as a detail pane's title block: an optional kicker, the title and an optional subtitle, with the companion's actions trailing beside them, over a 1px bottom rule.
    It is one `<header>` element, the only element Fabricate draws directly in `target`.
  - Its box comes from Fabricate's module sheet, rooted at `.fabricate-page-header`, so `target` needs a Fabricate window ancestor (`root: 'fabricate'`), and a target with none is refused (M16).
  - `title` is required final display text, the title, drawn in the serif display face and Fabricate's text ink at `headingLevel`, in a light window as in a dark one; it wraps and is never cut.
  - `headingLevel` is a whole number from `1` to `6`, the level the title's heading is drawn at, defaulting to `2`; any other value, a string such as `'1'` included, draws level 2, and nothing is coerced.
    Every level draws the same type, so the companion passes the level its outline needs: `2` under its window's own title, which is Foundry's level-1 heading.
    Fabricate's own screens draw the header at level 1 by default, which is no part of the published contract.
  - `kicker` is final display text drawn as a `Kicker` eyebrow above the title; `''` or absence draws none.
    It is no part of the heading, so a screen reader reads it before the heading as text of its own.
  - `subtitle` is final display text drawn under the title in the muted ink on one line, ended in an ellipsis past half the header's width, with its whole text as the line's native tooltip; `''` or absence draws none.
    A subtitle that must be read whole belongs in the companion's own content below the header.
  - `actions` is a slot: `true` requests a `<div>` host at the header's inline end, top-aligned beside the title block, for the pane's verbs, such as one published `Button` at `role` `'primary'`, which `handle.slot('actions')` returns; with `false`, `undefined` or absence no host exists, and it is never required.
    Fabricate draws what is in the host in a row at the header's inline end, spaced and wrapping among themselves, and that group keeps its own width while the title block takes the rest, so the title wraps before the actions move.
  - Its rest keys land on the root `<header>`, so the companion hooks the header with a `data-*` key.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"PageHeader" is not published` (M3), so the companion draws its own header there.
- **Private:** `PageHeader`'s classes, its breadcrumb trail, its `identity` snippet, its `breadcrumbs`, `identity` and `class`, which a mount refuses (M8), and its padding, rule, ground and type figures.

### KickerHeading

- **`KickerHeading`.**
  - It is the design system's kicker heading (`<KickerHeading>` in the library): a region's `Kicker` with a hint beside it on one baseline row, `--fab-space-2` apart and at least 20px tall, so the kicker names the region and the hint says one thing more about it.
    Fabricate draws one element directly in `target`: the row, or, with no `hint`, the bare `Kicker`.
  - It needs no Fabricate ancestor (`root: 'any'`).
  - `label` is final display text, the kicker's words, drawn in upper case as a `Kicker`, a `span` in the row; `''` or absence draws no kicker, so a `hint` alone keeps its row.
  - `hint` is final display text, the line beside the kicker, at 10.5px on a 1.5 line in the muted ink, which clears 4.5:1 on `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette; `''` or absence draws no row, so a `label` alone is a bare `Kicker`, a `p`, and neither draws nothing.
    It wraps and is never cut.
  - It draws no heading element: the row is a `div` and a bare kicker a `p`, so a screen reader reads the kicker and then the hint as text, and its heading list does not reach them.
    To make it a heading, the companion mounts it into an element of its own that carries `role="heading"` and an `aria-level`, or gives `target` an `id` and points the region's `aria-labelledby` at it, so the kicker and hint name the region.
  - `tone` is `'default'` or `'accent'`, forwarded to the `Kicker`, and any other value draws the default ink; `accent` is colour alone and says nothing.
  - Its rest keys land on the row, or on the bare `Kicker`'s `p` where no `hint` is drawn, so the companion hooks it with a `data-*` key.
  - A Fabricate that predates the entry does not list it in `components`, `describe` answers `null` for it, and `mount` refuses it with `"KickerHeading" is not published` (M3), so the companion draws a published `Kicker` beside its own hint there.
- **Private:** `KickerHeading`'s classes and its `class`, which a mount refuses (M8), and the `Kicker`'s `as`, `size` and `for`, which it does not publish.

### The publishable subset

Each term is defined here and used in this sense throughout.
The _design-system manifest_ is `scripts/lib/designSystemPrimitives.json`.
The _published manifest_ is `src/ui/publishedComponentManifest.js`, the frozen entry list that `components` mirrors.
A _candidate_ is a `designSystemPrimitives` row with scope `shared`, or a `notAPrimitive` row whose `library` is not `null` (it has a library specimen).
The _publishable subset_ is the candidates that pass the static rules below.
The _exclusion list_ is `scripts/lib/publishedComponentExclusions.json`, which holds a reasoned row for each publishable candidate that is not yet published.
A _stripped member_ is a per-item member of a published `data` key that `STRIPPED_ITEM_MEMBERS` in `src/ui/publishedComponentProps.js` names.
A _data-attribute member_ is a per-item member of a published `data` key that `DATA_ATTRIBUTE_ITEM_MEMBERS` in the same file names, and the seam passes it holding only its scalar `data-*` names outside `RESERVED_ON_A_CONTROL`.
An _allowed member_ is a per-item member of a published `data` key that `ALLOWED_ITEM_MEMBERS` in the same file names, and the seam passes only those.
A _withheld value_ is a value of a published `data` key that `WITHHELD_VALUES` in the same file names, as `<Entry>.<key>.<value>`: its component draws it for Fabricate's own callers alone, and the seam passes `undefined` in its place, so the key draws its default, as `Chip`'s tones beyond its group's six are and `Typeahead`'s `'compact'` density is.

- **A candidate is publishable when it passes every static rule.**
  - Its import closure reads none of the Foundry globals `game`, `foundry`, `Hooks`, `CONFIG`, `CONST`, `ui`, `canvas`, `fromUuid`, `fromUuidSync` and `getDocumentClass` (a local binding of the name is no read), so it does not reach the Foundry bridge.
  - Every element admission rule 9 judges is marked as that rule asks, and every `svelte:element` in its closure is pinned to the tags it can draw.
  - Every required prop, a `$props()` key with no default, is carried by a shipped kind; a snippet a component calls with arguments is never a slot, and a prop that is drawn as a component is not data.
  - Its closure names no `resolveOverlayHost` as an import, a re-export, a namespace or dynamic-import member or a destructured key, and a published entry whose closure reaches an overlay action carries `overlays: true`; being an overlay is not a reason to list a component.
  - The ancestor a component needs is not a static rule: it sets the entry's `root` and never excludes the component.
- **Every publishable candidate is published or listed.**
A component that becomes publishable is published, or listed, in the same change.
- **A row of the exclusion list is `{ path, reason }`.**
A `reason` is, after trimming, `<code>: <text>` with non-empty text, and the code is one of `no-consumer` (no companion consumer asks for it), `domain-coupled` (its props take a Fabricate record shape), `part-of:<path>` (an internal part of the component at that path, which is a design-system row), `event-argument` (a callback it takes needs a DOM event or node), `item-spread` (an unstripped per-item attribute spread) or `pending:#<number>` (an open issue publishes it).
A `pending` row names an open issue and is the first row to leave the list.
- **The list only shrinks.**
Against the merge base, a path in the list and not in the base list fails unless it did not pass the static rules at the base, whether or not it was then a candidate.
The static rules are judged at the base with the `svelte:element` pins the head holds.
Where the list is absent at the base there is no list comparison, which seeds it; where the base holds it and the head does not, the check fails.
A row's reason is the exemption channel, because the list is JSON and carries no `ratchet-exempt` marker.
- **A listed path is stale, and fails, when it is published, is not a candidate or fails a static rule.**
A row whose reason is not `<code>: <text>` with a code from that set, or whose `part-of` path is no design-system row, fails, and a path is listed once.
The list commits human decisions only, so no total or baseline is committed and no assertion pins the number of rows.
- **Limit.**
A change that makes a listed component fail a static rule, or stops it being a candidate (its design-system row's scope or library specimen changes, or the row is removed), drops it from the list without a review of that drop, and a renamed component's new path may be listed as if it were new.
- **A per-item spread is stripped or reduced to its data attributes, or the check fails, and the check fails closed.**
Every spread attribute in a published closure is traced to the published `data` it comes from.
A spread that comes from no published `data` passes: the file's `$props()` rest, a script-level `const` or `$derived` local that reads no published `data` and is not an object literal, a published key that is not `data`, and a literal.
A script-level `const` or `$derived` local that is not an object literal is traced by the names it reads, less the parameters and declarations inside its own expression that the file does not also bind at its top level.
A name the file also binds at its top level, as a `const`, `$derived`, `let`, `var`, class or `$props()` local, counts wherever it is read, so a same-name shadow of it fails closed.
It holds no data when every name it reads is clean, and it is unnameable, so a spread of an alias of an item fails closed like one of the item, when it reads any other.
A name is clean when it is an import of the file, a function declared in the file (a limit below), one of the runes `$derived`, `$state`, `$effect`, `$inspect` and `$host`, or one of `Array`, `Boolean`, `Date`, `JSON`, `Map`, `Math`, `Number`, `Object`, `Set`, `String`, `Symbol`, `Infinity`, `NaN`, `undefined`, `globalThis`, `window`, `document` and `console`.
Every other name no rule resolves is unnameable: a top-level `let`, a class, the whole `$props()` object and any name not listed.
A script-level `const` or `$derived` object literal, under a condition or mapped from an array, is traced by its spreads and computed keys, a branch or call inside it counting as its values, and the first two parameters of a mapped array's callback standing for an element of that array and its index as an `{#each}` context does, and any further parameter being unnameable.
A spread of a member of published `data` passes only when it is a stripped member or a data-attribute member.
Every other spread fails: a whole item, an item of a collection the entry does not publish, and an expression no rule traces (a call, a `let`, an imported name, an `{#await}` value).
A row names `<Entry>.<key>`, then each member that holds the items below it, then the member the seam drops.
An `{#each}` item (destructured or not), an `{@const}` alias, a snippet parameter of the entry's own file and a child component's `$props()` key are traced to the data they hold.
A failing spread of a whole item, of an expression no rule traces or of an unpublished collection is reported with a message that no row can name it.
The stripped members are `InfoStrip.facts.props`, `PickerRow.amount.inputProps`, `EditorValidationSurface.groups.dataAttrs` and `EditorValidationSurface.groups.rows.dataAttrs`.
The data-attribute members are `DataTable.rows.data`, `LogList.entries.props` and `LogList.entries.outcome.props`.
A row fails when no published closure spreads that member, whether its key is not `data`, its entry is not published or the component stopped spreading it.
A spread inside a snippet declared in a child component's file is not traced.
A snippet the entry declares is traced through the `{@render}` tags of the entry's own file, and through those of a child component it is passed to by name or inside the tag.
A snippet read anywhere but as a `{@render}` callee, a test or the tag that passes it, in the entry or in the child, is unnameable, whether the read is an alias, a `.call`, or a pass to a further component, and so is one nothing renders.
A child component's `$props()` key is what the tags that draw it pass, an expression that is the whole of a quoted value included.
It is unnameable when no component tag draws the child, or a parent also draws it other than by a tag, through `svelte:component`, an `{@const}` alias or a script alias.
- **Limit: these shapes are not traced, and a spread through them passes.**
A script-level `const` or `$derived` that reads published `data` only through a function declared in the script, whose body the check does not read.
A plain-key value of a script-level object literal, such as `{ items }` or `{ a: items[0] }`, because the check traces only a literal's spreads and computed keys.
A snippet passed to a child component that forwards it through its rest props.
A child component that a script module in the closure also draws, which no component tag reads.
A value built up by a mutation after its declaration, such as `const box = {}; Object.assign(box, items[0])` or an array pushed to in an `$effect`.
- **The seam drops a stripped member from a copy of every item on `mount` and on `update`.**
It does so silently, never from the caller's object, and it tolerates a value that is not an array and an item that is `null` or a primitive.
It reduces a data-attribute member the same way to its own names that match `data-[a-z0-9-]+`, hold a string, number or boolean and are not reserved on a control (`data-action`, `data-keyboard-focus`, `data-tooltip` and the rest `RESERVED_ON_A_CONTROL` names), and drops the member where it is not a plain object.
It also keeps only the members `ALLOWED_ITEM_MEMBERS` names for a key whose component draws a member the published form does not state: a `FillBar` share keeps `weight` and `tone`, so a `color`, `background` or any other member it carries is dropped and never drawn, and so does each share of a `StageBars` stage, a row naming the member below the key that holds those items.
A `Select` option keeps `value`, `label`, `hint`, `icon`, `level` and `group`, so a `badge`, `disabled` or any other member it carries is dropped and never drawn.
An `EditorTabs` tab keeps `id`, `icon`, `label`, `count`, `ariaLabel` and `tooltip`, so its `tierGated` padlock is dropped and never drawn.
An `EditorValidationSurface` group keeps `id`, `icon`, `label` and `rows`, and each of its rows keeps `target`, `address`, `status`, `subject`, `text` and `viewLabel`, so a row's `action`, `id`, `title`, `detail`, `focusTarget` and `recordId` are dropped and never drawn.
A `SetPicker` option keeps `id`, `label`, `meta` and `img`, so its `data` or any other member it carries is dropped and never drawn.
It passes `undefined` for a withheld value, on `mount` and on `update`, and refuses nothing for it: `SearchField`'s `density` of `'compact'` draws the default shell.
A function anywhere in the value is still M10, and a value that is not data is still M11.
A dropped `aria-label` is release-noted.
A private `disabled`, `badge` or `group` member of an item of `Select.options`, which the seam drew before `Select.options` kept only its allowed members, is no longer drawn through the seam, and is release-noted.

#### Scenario: A publishable candidate that is neither published nor listed

- **WHEN** a change makes a design-system candidate pass every static rule and neither publishes it nor adds it to the exclusion list
- **THEN** the ratchet fails and names the remedy: publish it, or add it to `scripts/lib/publishedComponentExclusions.json` with a reason

#### Scenario: A stale listed path

- **WHEN** the exclusion list names a path that is published, is no candidate or now fails a static rule
- **THEN** the ratchet fails for that row

#### Scenario: The list only shrinks

- **WHEN** a change removes a row and publishes its component, or adds a row for a component that failed a static rule at the base
- **THEN** the ratchet passes and reports a removal as `shrank`
- **AND** a row added for a component that was publishable at the base fails

#### Scenario: A stripped per-item member

- **WHEN** a companion mounts `InfoStrip` with a fact whose `props` is `{ 'data-action': 'close', class: 'x' }`
- **THEN** the fact renders neither attribute and the companion's object is unchanged

### Mounting and its refusals

- **`mount` is synchronous, renders on Fabricate's own Svelte runtime, and returns with the DOM in place.**
Effects and the scoped stylesheet apply on Fabricate's next microtask flush, and the seam calls `flushSync` only as the value resync: before an `on<Key>Change` delivery and once after it when the delivery changed the value, inside the user's event, never inside an effect or flush, and not once the mount has ended.
- `mount` and `mountMany` throw only the fixed validation errors below, each message prefixed with `Fabricate | published components:` and a space, and each a `TypeError` except M1, which is an `Error`.
- `mountMany` throws M1 to M20 and M22 to M24 where `mount` throws them for the same name and an item, except that a target a stale mount has not left empty is M6; it throws M5 also for a target that two items name, and M21 where its `items` is not an array.

<!-- markdownlint-disable markdownlint-sentences-per-line -->
| | Condition | Message tail |
| --- | --- | --- |
| M1 | No runtime adapter has registered | `not registered` |
| M2 | Fabricate is not yet ready | `mount before ready` |
| M3 | The name is not published | `"<name>" is not published` |
| M4 | `target.nodeType !== 1`, checked by `nodeType` and never `instanceof`, so a V14 detached window's element passes | `target must be an element` |
| M5 | `target` holds a live mount, or, for `mountMany`, two items name it | `target already holds a published component` |
| M6 | `target` is not empty | `target must be empty` |
| M7 | `props` is not plain: its prototype is not `null`, or its prototype's prototype is not `null` | `props must be a plain object` |
| M8 | A key the entry does not publish | `"<key>" is not a prop of <name>` |
| M9 | A `required` prop is absent, or `''` (or white space alone where a `contains` key names it) where the key is not a `callback`, unless it states `waivedBy` and every key that lists holds a non-blank string, or states `waivedWhen` and the key that names holds `true` (a `callback` key's `''` is still refused as not a function). Or a `required` `data` key named `ariaLabel`, `label`, `title` or `legend` that no `contains` key names and that states no `waivedBy` or `waivedWhen` holds a non-string or white space alone. Or `Caption`'s `text`, or `ListState`'s `loadingLabel` or `retryLabel`, holds white space alone. Or a `requiredWhen` prop is absent, or `''` where it is not a `callback`, while the key it names is truthy. With several, the first key in manifest order. Where some but not every key a `waivedBy` lists holds a non-blank string, the fault names the first that does not as `<other>` | `<name> requires a non-empty "<key>"`, or `<name> requires a non-empty "<key>" when "<other>" is truthy`, or `<name> requires a non-blank "<other>" when "<key>" is empty`, or `<name> requires a non-blank string "<key>"` |
| M10 | A function anywhere but as the whole value of a `callback` key | `"<key>" must not hold a function` |
| M11 | A value at any depth that is not a primitive, plain object or array | `"<key>" must be data` |
| M12 | A cycle | `"<key>" holds a cycle` |
| M13 | A rest key not matching `/^data-[a-z0-9-]+$/`, or not holding a string, number or boolean. Or, on an entry whose group says its rest lands on a control, `data-keyboard-focus`, `data-action`, `data-cursor`, `data-tooltip`, a name that starts `data-tooltip-`, or a name Fabricate's own stylesheet reads off its buttons, `data-validation-focused` or `data-essence-sort-direction`. Or, on such an entry whose group also says that control carries Foundry's tooltip, `data-locked`. Or an `aria` key not holding a string, number or boolean (a function is M10) | `"<key>" is not a data attribute`, `"<key>" is reserved on <name>`, or `"<key>" must be a string, number or boolean` |
| M14 | A `text` key holding a value that is not a string (a function is M10) | `"<key>" must be a string` |
| M15 | A `slot` or `itemSlot` key holding a value that is not a boolean (a function is M10) | `"<key>" is a slot and takes true or false` |
| M16 | `target` is outside the entry's required ancestor root, where a standalone style root is no Fabricate root. Or the entry is drawn under the standalone style root, `target` has no Fabricate root and its root node is a shadow root. Checked directly after M4 | `<name> needs a Fabricate window ancestor`, or `<name> needs a Fabricate manager ancestor`, or `<name> cannot be drawn in a shadow root` |
| M17 | A `callback` key holding a value that is not a function | `"<key>" must be a function` |
| M18 | `overlayHost` is not `undefined`, and is not an element of `target.ownerDocument`, by `nodeType` and never `instanceof`; checked on every entry, directly after M16 | `overlayHost must be an element in the target's document` |
| M19 | The entry is lazy and its code is not loaded: `load` never requested it, its fetch is pending, or its fetch failed; checked directly after M3 | `"<name>" is not loaded` |
| M20 | A `value` key holding a value that is not a string, number, boolean or `null` (a function is M10) | `"<key>" must be a string, number, boolean or null` |
| M21 | `mountMany`'s `items` is not an array, by `Array.isArray`; checked after M3 and M19, and before any item | `items must be an array` |
| M22 | A `data` key stating `contains` holds a non-blank string that does not contain the words and symbols of the `text` key it names as one run of whole words, compared after NFKC normalisation and case folding with punctuation and spacing dropped (`Button`'s `ariaLabel` and `children`), or an item of a `data` key stating `itemContains` holds such a member that does not contain its paired member (`SegmentedControl`'s option `ariaLabel` and `label`), `<key>` and `<other>` then naming the item as `options[<index>].ariaLabel` and `options[<index>].label`, the first such item first; checked after M9 | `"<key>" must contain the text of "<other>" ("<text>" is not in "<name>")` |
| M23 | A key stating `refusedWhen` is passed, not `undefined`, while the key it names holds exactly `true`, checked after M9 and before M22 | `"<key>" is refused when "<other>" is true` |
| M24 | A `data` key stating `listMember` or `onlyMembers` is passed, not `undefined`, and is not a plain object, or holds no array at its `listMember`, or holds a member its `onlyMembers` does not list, or one stating `keyedBy` is not an array, or holds an item that is not a plain object, whose `keyedBy` member is not a non-empty string, or whose member an earlier item holds, checked after M9 and before M23 | `"<key>" must be a plain object`, or `"<key>.<member>" must be an array`, or `"<key>.<member>" is not a member of "<key>"`, or `"<key>" must be an array`, or `"<key>[<index>]" must be a plain object`, or `"<key>[<index>].<member>" must be a non-empty string`, or `"<key>[<index>].<member>" repeats "<value>"` |
<!-- markdownlint-enable markdownlint-sentences-per-line -->

- **A target holds a mount only while its handle is live and the target still contains the mount's root.**
Otherwise `mount` destroys the stale entry first, then checks that the target is empty.
`mountMany` checks that the target is empty before it destroys anything, and destroys a stale entry only as that item renders.
- Props are copied at call time and snapshotted with Fabricate's `$state.snapshot`, so a companion's reactive proxies never enter Fabricate's reactive graph.

### Updating and destroying

- **`update(props)` is validated with M7 to M15, M17, M20 and M22 to M24 and is atomic**: when it throws, the previous props stay rendered.
- `update` replaces the props and never merges them, except that an omitted or `undefined` `value` key keeps its current value; any other omitted key reads `undefined` and the component's default applies, and nothing remounts.
- `update` returns `true` once accepted, with the DOM reflecting it after the next flush, or at once under the value resync, and `false` after `destroy` or a fault.
- `update` writes the host's props under Fabricate's `untrack`, so a call from inside a `$derived` on Fabricate's own runtime is not an unsafe mutation.
- **`destroy()` is idempotent**: it unmounts what Fabricate rendered, whether or not `target` is still connected, and releases the target.
- `destroy` first destroys every live published mount inside its slot elements, then detaches each slot element with its remaining children untouched, and closes every overlay the mount holds open.
Fabricate never empties a slot element and never calls into a companion's runtime; content a companion drew there with its own runtime is the companion's to tear down, before `destroy`.
- `destroy` never throws: if the runtime's unmount throws, Fabricate reports it as `console.error('Fabricate | Published component render failed:', name, error)` and still releases the target.
A teardown that throws during the unmount is reported the same way, a microtask later.
After such a teardown the target may still hold a node of Fabricate's, so the companion empties it before mounting there again.
- The companion MUST call `destroy` on every path that ends the mount: its own cleanup.
  An ApplicationV2 close (in `_preClose`, `_onClose`, or before `super.close`).
  And on any re-render that replaces the target or its ancestors (in `_preRender`, or in `_onRender` before mounting into the new target), because DialogV2 and Handlebars `_replaceHTML` replace their content on render and `destroy` works on a detached target.
A mount whose content slot holds the companion's own content ends in this order on each of those paths: the companion unmounts what it drew there with its own runtime, then calls `destroy` on the outermost handle, which ends every published mount nested in its slot elements.
A navigation provider does both in the cleanup its `mount` returned, which Core calls while the target is still connected and before `requestRemount` clears it.
A host that replaces its content on every render (DialogV2, a Handlebars part) does both on each re-render and mounts again in `_onRender`.
- A mount that is never destroyed leaks: Svelte's module-level listener and root sets hold it for the life of the page.
A mount that is never destroyed keeps its slot elements, their content and every nested mount for the life of the page.

### Faults

- **A fault in render, update or an effect is caught by the host's boundary, and by the next microtask Fabricate reports it, unmounts, releases the target and makes the handle inert.**
A cleanup that throws while Fabricate tears a faulted component down is that mount's fault, reported once with the cleanup's error.
- A published component's cleanup MUST NOT throw: one that throws when an `update` re-runs its effect reaches no boundary and is not contained.
- The report is `console.error('Fabricate | Published component render failed:', name, error)`.
- A fault that arrives before the runtime's `mount` has returned defers its unmount with `queueMicrotask`.
This is defensive: Svelte 5.56 delivers no fault before its `mount` returns.
- A synchronous throw from the runtime's `mount` is reported the same way, releases the target, and `mount` returns an inert handle.
- The target is left empty, and any fallback copy is the companion's.
- `mount` takes an optional `onFault(error)`, called once when the mount faults, in a microtask after Fabricate has torn its own content down, and never inside `mount`, `update` or `destroy`.
- By then the claim is released and `target` is empty, so a companion may mount into it from `onFault`.
It does not mount the same input again unconditionally: a fault that repeats calls `onFault` again in a later microtask of the same task, so the page cannot paint in between.
- A throw from `onFault` is reported as a render failure under the entry's name and goes no further; a Promise it returns is ignored.
- A fault ends nested published mounts, detaches slot elements and closes open overlays as `destroy` does.
A nested mount is destroyed, not faulted, so its own `onFault` is not called.
The companion keeps its own reference to content it drew in a content slot and tears it down from `onFault`, because `handle.slot` answers `null` from then on.
A nested mount's handle answers `false` from `update` from then on, and the companion drops it with the outer handle.
- Without `onFault`, a fault is discovered only when `update` answers `false`.

### Ownership, strings and theme

- **The companion owns the placement of `target`**, sizes it as a block-level container, writes nothing inside it while mounted except inside a slot element, and styles only the target's own box.
- `.fab-*` and `manager-*` classes and `svelte-*` hashes are private: a companion selects none, and writes no `manager-*` class on an element it owns, `target` included.
- A companion writes no `fabricate`, `fabricate-app` or `fabricate-manager` class on an element it owns.
- A `data-*` name Fabricate writes is private as its classes are: a companion passes only rest names that carry its own module id, because Fabricate styles some of its own elements by a `data-*` hook.
- A published component draws only its declared content and, inside a content slot, the companion's own, draws a control only where its group says so, and adds no premium signal.
It opens no portal, popover or dialog but the overlay its group states, and no tooltip but the ones the `IconButton`, `Button` and `Stepper` groups state and an `annotated` `EditorTabs` tab's description, a native `title` where its own group states one, as `IconPicker`'s trigger and `StageBars`' captions do, and a `SegmentedControl` option's `data-tooltip-text`, writes nothing to `document.body` beyond what Foundry's tooltip manager writes for that tooltip, settings, flags or hooks, and nothing to `document.head` beyond Svelte's injected stylesheet, moves no focus but among the tabs of one `EditorTabs` strip, off a `Pagination` arrow that an `update` disables or removes, into and out of an `IconPicker`'s open list, and into, among the items of and out of an `ActionMenu`'s open menu, as each group states (the platform moves it among one `RadioCardGroup`'s or one `SegmentedControl`'s radios on the arrow keys, as each group states), and makes no network request except to load an image path the companion passes.
`load` is the one call that fetches code, and only a lazy entry's; `mount` and `mountMany` fetch none.
An entry whose `overlays` is `true` opens its overlay and may write the standalone layer to `target.ownerDocument.body`, as Overlays states.
- A published component is not a live region unless its group says it is.
- **Caller strings are final display text**, rendered verbatim and never treated as a localization key; a published component makes no `game.i18n` call and has no default copy or accessible name but the glyph names an `IconPicker` draws, the tint names a `TintSwatches` draws where the companion passes no `labels`, and the English words a `PickerRow` and a `KindAdder` draw where the companion passes none of their copy, the English words a `ChoiceGroup`, a `DurationField`, an `EditorTabs` `validation` tab's name and an `EditorValidationSurface` draw, and the English words a `DataTable` and a `SetPicker` draw where the companion passes none of their copy, as each group states, so the companion localises every string it passes first.
- Tokens resolve from `:root[data-fabricate-theme]`, which Fabricate's theme sets on `documentElement`, and under the standalone style root they resolve from that element's `data-fabricate-theme`.
- **A published component whose `root` is `'any'`, and that Fabricate does not draw under the standalone style root, states everything it needs in its own `<style>`**, and it MUST NOT depend on a `.fabricate`, `.fabricate-manager` or `.fabricate-app` ancestor, the global `.visually-hidden` utility, a `--fab-manager-*` token, `@container` on an app-root container name, or a `--font-primary` read other than as the literal-ended fallback of a `--font-body` read.
- One Fabricate draws under the standalone style root MUST NOT depend on a `.fabricate-manager` or `.fabricate-app` ancestor or a `--fab-manager-*` token.
- A published component that states the UI face MUST state it as `var(--font-body, var(--font-primary, sans-serif))`, whose last fallback is a literal, so it resolves with no Foundry variable.
- A published component's import closure MUST NOT read `game`, `foundry`, `Hooks`, `CONFIG`, `CONST`, `ui`, `canvas`, `fromUuid`, `fromUuidSync` or `getDocumentClass`.
- A published component's rest keys are `data-*` attributes (M13), so a published `Meter` and `InfoStrip` are each named by their required `label`, and a single-row `BandedBar` by its row's `name`, which its docs section states as required; each bar of a `StageBars` of two or more stages is named by its stage's `label` or `name`, which its docs section states as required too.
- A published component relies on one host baseline, Foundry core's element reset (universal `box-sizing: border-box`), which every document that holds `api.ui` carries; `Avatar` and `Medallion` take their edge length's box model from it.
- A published component inherits from `target` every inherited text property its own rules do not state, so the companion sets none on `target`.
- `Avatar`, `Medallion`, `Chip` and a `Kicker` drawn as `span` are inline marks: the companion gives their `target` `display: flex`, so the mark is a flex item as every Fabricate site draws it and `target` is exactly as tall as the mark.
- Svelte's scoped CSS is unlayered and so beats module sheets, which Foundry loads in `layer(modules)`.
- The companion mounts after `target` is attached to its final document.
In an ApplicationV2, mount in `_onRender`, never in `_renderHTML`.
- Svelte injects a component's scoped stylesheet into the target's own document head, so a mount into an attached target in its final document is styled, a Foundry 14 detached window included.
A later move between windows is not carried to a mount, and a theme change made after a window detached does not reach that window.
A companion that owns the ApplicationV2 re-mounts in `_onDetach` and `_onAttach`; content inside a Fabricate window has no such signal.
- Mount at the composite level, on stable keyed elements, and reuse a mount through `update`.

#### Scenario: A companion draws a published primitive

- **WHEN** a companion calls `mount(name, { target, props })` with a published name and valid props after Fabricate is ready
- **THEN** Fabricate renders it into `target` on its own runtime and returns a frozen `{ update, destroy, slot, value }`
- **AND** `update` replaces the props without remounting, and `destroy` empties `target`

#### Scenario: A published meter in segments

- **WHEN** a companion mounts `Meter` with `label: 'Pooled days'`, `value: 7`, `max: 12`, `valueText: '7 of 12 days: yours 3, others 4'` and `segments: [{ value: 3, tone: 'accent' }, { tone: 'neutral' }]`
- **THEN** the fill spans 58% of the track as an accent segment of 3 and a neutral segment of 4, with no gap between them
- **AND** `aria-valuenow` is `7`, `aria-valuetext` is the companion's text, and the segments add nothing to what is announced

#### Scenario: A published icon-only chip

- **WHEN** a companion mounts `Chip` with `icon: 'fas fa-hourglass-half'`, `ariaLabel: 'Waiting on your roll'`, `tone: 'warning'` and no `children`
- **THEN** the chip draws the glyph alone on a 20px square, hidden from assistive technology, as `role="img"` named "Waiting on your roll", with that name as its `data-tooltip-text`, and takes no focus
- **AND** a mount that drops `ariaLabel` throws M9 naming `ariaLabel`, one that passes `children: '3'` beside an `ariaLabel` without "3" throws M22, and one that passes `emphasis: 'dashed'` dashes the chip's edge

#### Scenario: Text content

- **WHEN** a companion mounts `Kicker` with `children: '<b>Rank</b>'` and then updates it to `children: 'Standing'`
- **THEN** the kicker draws the first string as literal text, and no `<b>` element
- **AND** after the update the kicker reads `Standing` and nothing was remounted

#### Scenario: A content slot

- **WHEN** a companion mounts `Rail` with `children: true` and appends an element to `handle.slot('children')`
- **THEN** the rail draws that element as one of its own children
- **AND** after `update({ children: false })` and `update({ children: true })` the same slot element is attached again with that element inside it

#### Scenario: Nested mounts

- **WHEN** a companion destroys a mount whose content slot holds a second published mount
- **THEN** Fabricate destroys the second mount first, and its `update` answers `false`
- **AND** the slot element is detached with its remaining children untouched, and `handle.slot` answers `null`

#### Scenario: A target in a shadow root

- **WHEN** a companion mounts `Button` into a target in an open shadow root, under no Fabricate root
- **THEN** `mount` throws `Button cannot be drawn in a shadow root`, and nothing is rendered

#### Scenario: A standalone style root

- **WHEN** a companion mounts `Button` into a target in its own ApplicationV2 window, under no Fabricate root, with the same `font-family`, `font-size` and `line-height` on both targets
- **THEN** `mount` throws nothing, `describe('Button').root` is `'any'`, and the button is drawn inside one `display: contents` element in `target`
- **AND** its computed styles equal those of the same props mounted in the player window
- **AND** `destroy` leaves `target` empty, and a `Select` mounted in an `InspectorCard`'s content slot there is drawn with no second standalone style root

#### Scenario: An overlay in a companion's window

- **WHEN** a companion mounts `ActionMenu` with its required keys into a target in its own ApplicationV2 window, under no Fabricate root and with no `overlayHost`, and the user presses its trigger
- **THEN** the trigger is drawn inside one standalone style root in `target`, and the menu opens on the standalone layer, inside the viewport where it was measured
- **AND** the trigger and the open menu compute the same styles as the same props mounted and opened in the player window
- **AND** a press on an element of the companion's window outside the menu reaches that element
- **AND** `destroy` leaves `target` empty and no standalone layer

#### Scenario: A labelled stepper in a companion's window

- **WHEN** a companion mounts `Field` with `as: 'div'` and `children: true` into a target in its own ApplicationV2 window, inside no `<form>`, under no Fabricate root, with the same `font-family`, `font-size` and `line-height` as a target in the player window, draws a caption `<span id>` in its content slot, and mounts `Stepper` with its required keys and an `ariaLabel` containing the caption's words into an element it appends there below the caption
- **THEN** one standalone style root is written, in the field's `target`, and none in the stepper's `target`
- **AND** the field and the stepper compute the same styles as the same two mounted the same way in the player window
- **AND** destroying the field destroys the stepper first and leaves the field's `target` empty

#### Scenario: A notice announces

- **WHEN** a companion mounts `Notice` with a `title`
- **THEN** its root carries `role="status"` and `aria-live="polite"`
- **AND** after an `update` that changes `title` the same root carries the new text

#### Scenario: A callback

- **WHEN** a companion mounts `Notice` with `action` and `onAction` and the user presses the action button
- **THEN** Fabricate calls `onAction` once, with no argument
- **AND** when `onAction` throws, Fabricate reports it, the notice stays drawn, and `update` still answers `true`

#### Scenario: A notice dismissal

- **WHEN** a companion mounts `Notice` with `dismissable`, `dismissLabel` and `onDismiss` and the user presses the dismiss control
- **THEN** Fabricate calls `onDismiss` once, with no argument, while the control still holds focus, and the notice then leaves the DOM
- **AND** a mount that passes `dismissable: true` without `dismissLabel` throws M9, naming `dismissable`

#### Scenario: A published button

- **WHEN** a companion mounts `Button` with `children` and `onclick` inside a Fabricate window and the user presses it
- **THEN** Fabricate calls `onclick` once, with no argument
- **AND** after an `update` that passes `disabled: true` a press calls nothing
- **AND** a mount that passes `data-action` through rest throws M13, and nothing is rendered

#### Scenario: An ARIA attribute on a control

- **WHEN** a companion mounts `Button` with `'aria-expanded': false` and then updates it with `'aria-expanded': true`
- **THEN** the button carries `aria-expanded="false"`, and after the update `aria-expanded="true"` on the same element
- **AND** a mount that passes `aria-pressed` throws M13, and nothing is rendered
- **AND** a mount that omits `aria-expanded` draws no such attribute

#### Scenario: A published button with a name, a hint and a pressed state

- **WHEN** a companion mounts `Button` with `children: '+7'`, `ariaLabel: 'Credit +7 days to Mira'`, `tooltip: 'Rewinds the clock by one day'` and `pressed: false`
- **THEN** the button draws "+7", carries `ariaLabel` as its `aria-label`, `tooltip` as its `data-tooltip-text` and `aria-pressed="false"`, and a keyboard focus opens the hint through `game.tooltip`
- **AND** an `update` that passes `pressed: true` writes `aria-pressed="true"` and draws the pressed face, one whose `ariaLabel` does not contain "+7" throws M22 and leaves the earlier props drawn, and one that passes `role: 'info'` draws the info face

#### Scenario: A published stepper with step tooltips

- **WHEN** a companion mounts `Stepper` with `decrementTooltip: 'One day fewer'` and `incrementTooltip: 'One day more'`
- **THEN** each button carries its tooltip as `data-tooltip-text` beside its unchanged name, and a keyboard focus on it opens that tooltip through `game.tooltip`
- **AND** blur, a press, Escape, `destroy` and an `update` that disables the focused button close it

#### Scenario: A published switch

- **WHEN** a companion mounts `StatusToggle` with `on: false`, `ariaLabel` and `onclick` inside a Fabricate window and the user presses it
- **THEN** Fabricate calls `onclick` once, with no argument, and the button still carries `aria-pressed="false"`
- **AND** after an `update` that passes `on: true` the same button carries `aria-pressed="true"` and keeps focus
- **AND** a mount that passes neither `label` nor `ariaLabel` throws M9, and one that passes `aria-pressed` throws M13

#### Scenario: A published labelled switch

- **WHEN** a companion mounts `StatusToggle` with `on: false`, `label: 'Required'` and `onclick` and the user presses the word "Required"
- **THEN** Fabricate calls `onclick` once, with no argument, because the label is drawn inside the switch's button, which is named "Required" and carries `aria-pressed="false"`
- **AND** a label too long for `target` wraps at its spaces inside the button and is never clipped, and a mount whose `ariaLabel` does not hold the label's words throws M22

#### Scenario: A published selection checkbox

- **WHEN** a companion mounts `SelectionCheckbox` with `checked: false`, `label` and `onChange` in its own window and the user presses the label
- **THEN** Fabricate calls `onChange` once, with `true`, and the input and the box still show the box empty
- **AND** after an `update` that passes `checked: true` the same input is checked, keeps focus, and the box draws its tick
- **AND** a mount that passes neither `label` nor `ariaLabel` throws M9, and one whose `ariaLabel` does not hold the label's words throws M22

#### Scenario: A published decorative selection checkbox in the success tone

- **WHEN** a companion mounts `SelectionCheckbox` with `checked: true`, `decorative: true` and `tone: 'success'`, and no `label`, `ariaLabel` or `onChange`, into a target inside its own `<button aria-pressed="true">` row
- **THEN** the mount is accepted and draws the box alone, `aria-hidden="true"`, with no `<label>`, no input and nothing focusable, filled with `--fab-success` inside a `--fab-success-strong` edge and its tick in `--fab-on-success`
- **AND** the accessibility tree shows the row's button with its own name and pressed state and no node of the box
- **AND** a mount with `decorative: 'true'` and no `label` or `onChange` throws M9, and a Fabricate that predates the decorative form refuses `decorative` with M13

#### Scenario: A published stepper

- **WHEN** a companion mounts `Stepper` with `value: 2`, `max: 3`, the three names and `onChange` inside a Fabricate window, and the user presses the increment button
- **THEN** Fabricate calls `onChange` once, with `3`, and the input still shows `2` until the companion's `update` passes `value: 3`
- **AND** after that `update` the increment button is disabled, and a typed value the companion refuses is replaced by `value` when the input loses focus
- **AND** a mount that omits `decrementLabel` throws M9, and one that passes `orientation` throws M8

#### Scenario: A published formatted stepper

- **WHEN** a companion mounts `Stepper` with `value: 0`, `min: 0`, `format: 'unlimited'`, `nullLabel: 'No limit'`, the three names and `onChange`, and the user presses the increment button
- **THEN** the field first reads "No limit", and Fabricate calls `onChange` once, with `1`
- **AND** after an `update` that passes `value: 1` the field reads `1`, and the user pressing the decrement button makes Fabricate call `onChange` with `0`, never `null`
- **AND** a `format` of `'Unlimited'` draws the plain number field, and a mount that passes `formatValue` throws M8

#### Scenario: A bound value

- **WHEN** a companion mounts a component with a `value` key and its `on<Key>Change`, and the user types into it
- **THEN** Fabricate calls `on<Key>Change(next, previous)` once, and `handle.value(key)` answers `next`
- **AND** an `update` that sets the key draws it without calling back, and an echo made inside the call with the same value does not loop
- **AND** a transform made by an `update` inside the call is drawn before the call returns and wins, and a revert to `previous` holds

#### Scenario: A published search field

- **WHEN** a companion mounts `SearchField` with `ariaLabel` and `onValueChange` inside a Fabricate window, and the user types `iron`
- **THEN** Fabricate calls `onValueChange('iron', '')` once, and `handle.value('value')` answers `'iron'`
- **AND** a clear the browser makes calls `onValueChange('', 'iron')`, and Enter in the field inside a `<form>` submits nothing
- **AND** a mount that omits `ariaLabel` throws M9, and a mount into a target with no Fabricate root draws it under the standalone style root

#### Scenario: A published select

- **WHEN** a companion mounts `Select` with `options`, `ariaLabel` and `onChange` inside a Fabricate window, opens its list and chooses the option whose `value` is `25`
- **THEN** Fabricate calls `onChange` once, with the number `25`, the list closes, and focus is on the trigger
- **AND** the trigger shows the chosen label only once the companion's `update` passes `value: 25`
- **AND** Escape or a press outside the open list closes it without calling `onChange`
- **AND** Tab on the trigger with the list open closes it without calling `onChange`, and a `keydown` listener above `target` hears the Tab
- **AND** a mount whose `options` hold `1` and `'1'` faults when its list opens, calling `onFault` once with the target empty
- **AND** a mount that omits `options` throws M9, and one that passes a `data-*` key throws M8

#### Scenario: A filled published select keeps its column

- **WHEN** a companion mounts `Select` with `fill: true` into a `target` it gives a width, and the user chooses an option whose label is longer than the trigger
- **THEN** the trigger is as wide as `target` before and after the choice, at every `size`
- **AND** the chosen label ends in an ellipsis with the chevron at the trailing edge, and the list opens against the filled trigger
- **AND** a mount with `fill: 'true'` draws the trigger hugging its label

#### Scenario: A published control carries a validation address

- **WHEN** a companion mounts `Select` with `validationTarget: 'row-address'` inside a Fabricate window and focuses the element it finds by `[data-validation-target="row-address"]`, as `focusValidationTarget` does
- **THEN** that element is the trigger button, and focus is on it
- **AND** `Stepper` writes the attribute on its `<input>` and never on a `−`/`+` button, and `SetPicker` writes it on its Add button
- **AND** `DurationField` writes it on the trigger under `layout: 'popover'`, else on the first drawn unit's input, and never on both
- **AND** `RadioCardGroup` writes it on one input only, the checked enabled one, else the first enabled one (under `multiple`, the first enabled), so the attribute follows the group's roving tab stop; with every card off, or a blank address, it writes none
- **AND** the attribute is never written on a fieldset or other root, which takes no focus

#### Scenario: A published stage group

- **WHEN** a companion mounts `StageBars` with `stages` and `ariaLabel` into a target under no Fabricate ancestor
- **THEN** it draws a group named by `ariaLabel` holding one `progressbar` per stage, each named by its stage's `label`, else its `name`
- **AND** the one bar of a one-stage list whose stage has neither takes the group's name, and an empty `stages` draws the named group with no bar
- **AND** a stage's `valueText` is its bar's `aria-valuetext`, and while `numbered` each caption's `title` is its stage's `name`
- **AND** its import closure reads no Foundry global

#### Scenario: A published field

- **WHEN** a companion mounts `Field` with `as: 'div'` and `children: true` inside a Fabricate window, and draws a caption `<span id>` and a text `<input>` whose `aria-labelledby` names it in the content slot
- **THEN** the field draws one `<div>` column holding the slot, and the input takes the field's chrome and its inset 1px ring
- **AND** an `update` keeps focus on the input, and `destroy` leaves `target` empty
- **AND** a mount that omits `as` throws M9, and a mount into a target with no Fabricate root draws it under the standalone style root

#### Scenario: A published field centres its figure

- **WHEN** a companion mounts `Field` with `as: 'div'`, `children: true`, `type: 'number'` and `align: 'center'`, and draws a caption and an `<input type="number">` in the content slot
- **THEN** the input's value and its placeholder are drawn centred in the control, at the same height, edge, ring and colours as without `align`
- **AND** an `update` with `align: 'end'` draws them against the inline end, the left edge in a right-to-left document, in the same column with focus kept
- **AND** `align: 'right'` draws the default `'start'`, and a `<select>` in the slot keeps its own alignment

#### Scenario: A published kicker names the control it labels

- **WHEN** a companion draws an `<input id="acme-name">` in a published `Field`'s content slot and mounts `Kicker` with `children: 'Recipe name'` and `for: 'acme-name'` into an element beside it
- **THEN** the kicker is a `<label for="acme-name">` in the kicker's type, the control's accessible name is the label's text, and a click on the label focuses the text input
- **AND** an `update` without `for` draws the `as` host in the same mount, and `for: ''` or `for: 5` draws it with no `for`
- **AND** a second kicker with another `for` names its own control, and neither kicker draws an `id`

#### Scenario: A published field draws a read-only value

- **WHEN** a companion mounts `Field` with `as: 'div'`, `children: true` and `readOnly: true`, and draws a caption and a text `<input readonly>` in the content slot
- **THEN** the input is drawn with a dashed edge on no fill, at the same height, ink and edge colour as without `readOnly`
- **AND** the input stays focusable, its text can be selected and copied, typing changes nothing, and Chromium's accessibility tree states it as read-only
- **AND** an `update` without `readOnly` draws the editable face in the same column with focus kept, and `readOnly: 'true'` draws it without throwing

#### Scenario: A published well

- **WHEN** a companion mounts `Well` with a `label` and `children: true` in a published `InspectorCard`'s content slot inside a Fabricate window, and fills the well's content slot with one element of its own
- **THEN** the well draws one `<div>` named as a `group` by its label, its kicker above the content slot, which it draws in normal flow on `--fab-bg-1`
- **AND** an `update` that adds or drops `label` keeps the slot and focus in place, and the card's `destroy` ends the well and leaves the card's `target` empty
- **AND** a mount into a target with no Fabricate root draws it under the standalone style root

#### Scenario: A published callout

- **WHEN** a companion mounts `Callout` with `text` alone into a target under no Fabricate ancestor
- **THEN** it draws one `<p>` with no role in its own ink on its own fill, and a tone outside its set draws `neutral`
- **AND** with a `title`, `items` or `actions: true` it draws a `<div>` with `role="note"`, and the `actions` content slot is a `<span>` drawn in the strip after the body
- **AND** an `update` that keeps `actions` keeps the slot and focus in place, and `destroy` leaves `target` empty

#### Scenario: A published icon button

- **WHEN** a companion mounts `IconButton` with `icon`, `ariaLabel` and `onclick` inside a Fabricate window and the user presses it
- **THEN** Fabricate calls `onclick` once, with no argument, and the button carries `ariaLabel` as its `aria-label` and its `data-tooltip-text`
- **AND** a keyboard focus opens that tooltip through `game.tooltip`, and `destroy` while it is open closes it
- **AND** a mount that omits `ariaLabel` throws M9, and one that passes `data-tooltip-text` throws M13

#### Scenario: A published tab strip

- **WHEN** a companion mounts `EditorTabs` with `tabs`, `activeTab`, `ariaLabel`, `idStem` and `onSelect` inside a Fabricate window and the user presses ArrowRight on the selected tab
- **THEN** focus moves to the next tab, and then Fabricate calls `onSelect` once with that tab's `id`
- **AND** the tab is drawn selected only once the companion's `update` passes that `id` as `activeTab`, and focus stays on it
- **AND** a mount that omits `idStem` throws M9, and one that passes `buttonIdStem` throws M13

#### Scenario: A published option card group

- **WHEN** a companion mounts `RadioCardGroup` with `options`, `value`, `legend` and `onChange` inside a Fabricate window and the user presses ArrowRight on the checked radio
- **THEN** the next enabled option's radio is checked and focused, and Fabricate calls `onChange` once with that option's `value`
- **AND** the card is drawn chosen when the companion's `update` passes that `value` inside the call, and a call it declines leaves the previous radio checked
- **AND** a mount that omits `legend` throws M9, and one that passes `groupName` throws M13

#### Scenario: A manual option card group chooses only on Space, Enter or a press

- **WHEN** a companion mounts `RadioCardGroup` with `activation: 'manual'` and the user presses ArrowRight on the checked radio
- **THEN** focus moves to the next enabled option's radio, which stays unchecked, and Fabricate calls nothing
- **AND** Space or Enter on that radio, or a press on its card, calls `onChange` once with its `value`, and Enter submits no form
- **AND** a mount that passes any other `activation` draws the automatic group, whose ArrowRight checks the radio and calls `onChange`

#### Scenario: A multiple option card group picks up to its cap

- **WHEN** a companion mounts `RadioCardGroup` with `multiple: true`, `max: 2`, a `value` of one option and a `countTemplate`, and the user presses an unchosen card
- **THEN** Fabricate calls `onChange` once with `value` and that option's `value` appended
- **AND** once the companion's `update` passes both, every unchosen card is disabled and refuses a press, each chosen card stays enabled, and the count note reads the filled template beside `capReason`
- **AND** a mount that passes `activation` beside `multiple: true` throws M23

#### Scenario: A published segmented control

- **WHEN** a companion mounts `SegmentedControl` with `options`, `value`, `ariaLabel` and `onChange` inside a Fabricate window and the user presses ArrowRight on the checked radio
- **THEN** the next enabled option's radio is checked and focused, and Fabricate calls `onChange` once with that option's `value`
- **AND** the segment is drawn selected when the companion's `update` passes that `value` inside the call, and a call it declines leaves the previous radio checked
- **AND** a mount that passes `tone: 'info'` draws the selected segment solid in the info colour, one that passes `density: 'compact'` or `'field'` draws the `--fab-bg-1` track of smaller, equal segments, and an option that passes `title` carries it as the segment's `data-tooltip-text` and as its radio's accessible description, and not as its radio's name
- **AND** a mount that passes `surface: 'panel'` fills the track with `--fab-bg-0`, one that passes `size: 34` draws a 34px track, and an option whose `ariaLabel` contains its `label` names its radio, while one whose `ariaLabel` does not throws M22
- **AND** a mount that passes `groupName` throws M13
- **AND** a mount that omits `ariaLabel` throws M9

#### Scenario: A published pager

- **WHEN** a companion mounts `Pagination` inside a Fabricate window with `totalCount` 60, `pageSize` 25, `pageIndex` 1, its labels and its callbacks, and the user presses Enter on the Next arrow
- **THEN** Fabricate calls `onPageChange` once with `2`
- **AND** once the companion's `update` passes `pageIndex: 2`, the summary and page label show the last page, the Next arrow is disabled and focus rests on the Previous arrow
- **AND** a repeat of that held Enter on the Previous arrow presses nothing
- **AND** a mount that omits `rangeTemplate` throws M9, and one that passes `showPageSize` throws M8

#### Scenario: A published icon picker

- **WHEN** a companion mounts `IconPicker` inside a Fabricate window with `value` `'fas fa-flask'`, its labels and `onChange`, presses the trigger, and presses ArrowDown twice and Enter in the query field
- **THEN** focus moves into the query field when the list opens, and the flask row is pinned first and selected
- **AND** Fabricate calls `onChange` once with the second row's class string, closes the list, and returns focus to the trigger
- **AND** Tab in the query field closes the list without calling `onChange` and moves focus to the trigger, from which the browser moves it on
- **AND** a mount that omits `searchLabel` throws M9, and one that passes `bounds` throws M8

#### Scenario: A published action menu

- **WHEN** a companion mounts `ActionMenu` inside a Fabricate window with three items, the second disabled, its `ariaLabel` and `onSelect`, presses Enter on the trigger, then presses ArrowDown and Enter in the menu
- **THEN** focus moves to the first item when the menu opens, and ArrowDown skips the disabled item to the third
- **AND** Fabricate calls `onSelect` once with the third item's `id`, closes the menu, and returns focus to the trigger
- **AND** a mount that omits `ariaLabel` throws M9, and one that passes `heading` throws M8

#### Scenario: A published action menu with an unavailable item

- **WHEN** a companion mounts `ActionMenu` with three items, the second `disabled: true` with the `disabledReason` "Needs an alembic in the workshop", presses Enter on the trigger, then ArrowDown and Enter in the menu
- **THEN** ArrowDown lands on the second item, which is `aria-disabled="true"` and described by its reason, drawn beneath its label
- **AND** Enter calls no `onSelect` and the menu stays open with focus on that item, while the same item with a blank `disabledReason` is natively disabled and ArrowDown skips it to the third

#### Scenario: A published list row

- **WHEN** a companion mounts `ListRow` under a Fabricate window with `name: 'Iron ingot'`, `quantity: 3`, `selected: true` and an `onOpen`
- **THEN** one native button covers the row, named by its text, with `aria-pressed="true"` and `data-keyboard-focus="true"`
- **AND** a press calls `onOpen` with no argument, and an `update` that omits `onOpen` draws the read-only row with nothing focusable

#### Scenario: A published single-select list marks its chosen row

- **WHEN** a companion mounts three `ListRow`s for a list that takes one answer, each with `selectionMark: 'bar'` and an `onOpen`, the second with `selected: true`
- **THEN** the second row draws the 3px accent start bar over its selected face and its button carries `aria-pressed="true"`, and the others draw no bar
- **AND** a multi-select list's rows, mounted without `selectionMark`, draw the selected face with no bar

#### Scenario: A slot key drawn in exclusive branches

- **WHEN** a component draws a `slot` key at one render tag in the button branch of an `{#if onOpen}` chain and at another in its `{:else}` branch, each guarded
- **THEN** the manifest test accepts the key
- **AND** it names the key as a fault when a second render tag lies in the same branch, or one lies outside the chain, or a snippet holding the tag is rendered by two calls in one branch

#### Scenario: A published list row with an aside

- **WHEN** a companion mounts `ListRow` under a Fabricate window with a `name`, an `onOpen` and `aside: true`, and mounts a published `FillBar` in a `<div>` it appends to `handle.slot('aside')`
- **THEN** the bar is drawn on a line of its own beneath the row's content, and the button's `aria-describedby` names the element holding the slot
- **AND** an `update` that omits `onOpen` removes the button and keeps the row and the slot element in place, and one that omits `aside` detaches the slot element with the bar inside it

#### Scenario: A published list row with leading, badges and meta

- **WHEN** a companion mounts `ListRow` under a Fabricate window with a `name`, a `detail`, an `onOpen` and `leading`, `badges` and `meta` requested, and appends a `<span>` of text to the slot element of each
- **THEN** the button's accessible name reads the `leading` text, the name, the `badges` text, the `meta` text, then the detail, and its `aria-describedby` names the element holding `meta`
- **AND** a native `title` on the content in any of the three shows, and an `update` that omits `onOpen` draws the three in the bare row with each slot element connected and its content intact

#### Scenario: A published list row with a trailing control

- **WHEN** a companion mounts `ListRow` under a Fabricate window with a `name`, an `onOpen` and `trailing: true`, and appends a `<button type="button" data-keyboard-focus="true">` to `handle.slot('trailing')`
- **THEN** a pointer press on the control reaches it and does not call `onOpen`, and the control follows the row's button in focus order
- **AND** an `update` that changes `name`, `detail`, `quantity` or `selected` keeps the slot element in place

#### Scenario: A published list row with several trailing controls

- **WHEN** a companion mounts `ListRow` under a Fabricate window with a `name`, an `onOpen` and `trailing: true`, and mounts three published `IconButton`s, each named for the row's item, in `<span>` targets it appends to `handle.slot('trailing')`
- **THEN** the three sit on one line at the row's end, 8px apart on a dense row, and Tab reaches the row's button and then each of them in the order appended
- **AND** each is a button named by its own `ariaLabel`, the row's button's name holds none of them, and a press between two of them calls neither them nor `onOpen`

#### Scenario: A published accent-toned list row

- **WHEN** a companion mounts `ListRow` under a Fabricate window with a `name`, `detail: 'Ready to claim'` and `tone: 'accent'`
- **THEN** the row is drawn on the accent fill and edge, and its name and detail clear 4.5:1 on that fill over `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2` in every palette
- **AND** a `tone` outside `'neutral'`, `'positive'`, `'danger'` and `'accent'` draws the neutral row and is not refused

#### Scenario: A published list row's mark, density, layout and truncation

- **WHEN** a companion mounts `ListRow` under a Fabricate window with a `name`, `markSize: 28`, `layout: 'card'` and `truncateName: true` in a column narrower than the name
- **THEN** the mark is 28px square, the mark sits above the name in one column across `target`'s width, and the name ends in an ellipsis on one line with its whole text in the DOM and its native `title`
- **AND** an `update` that passes `markSize: 36` draws the 22px mark, and one that omits `layout` draws the dense row in the same root

#### Scenario: A published list row that is current or busy

- **WHEN** a companion mounts `ListRow` under a Fabricate window with a `name`, `selected: true` and `current: 'step'` and no `onOpen`
- **THEN** the row draws the selected face at the dense row's inset, writes `aria-current="step"` on its root and no `aria-pressed`, and draws nothing focusable
- **AND** an `update` that passes an `onOpen` and `busy: true` moves `aria-current` to the button, writes `aria-busy="true"` and `aria-disabled="true"` there, draws the spinning glyph in place of the mark, and a press calls no `onOpen`

#### Scenario: A published dialog

- **WHEN** a companion mounts `Modal` inside a Fabricate window with `open: true`, its `title`, `closeLabel` and `onClose`, fills its `body` slot with a text field, focuses that field and presses Escape
- **THEN** Fabricate calls `onClose` once, the Escape reaches no bubble-phase `keydown` listener above the dialog's host, and Foundry's dismiss keybinding closes no window
- **AND** the dialog stays open until the companion's `update` passes `open: false` with its other keys
- **AND** a mount that omits `closeLabel` throws M9, and one that passes `width` throws M8

#### Scenario: A published picker dialog with a glyph and a width rung

- **WHEN** a companion mounts `Modal` with `open: true`, `icon: 'fas fa-plus'` and `size: 'sm'`
- **THEN** the header band draws a glyph hidden from assistive technology before the title, and the dialog is 500px wide
- **AND** an `update` that omits `icon` and `size` draws no glyph and a 560px dialog, and a `size` outside the set draws 560px

#### Scenario: A published dialog hosted in a companion region

- **WHEN** a companion mounts `Modal` with an `overlayHost` that is a pane of its own inside a Fabricate window, over a layer of its own in that pane
- **THEN** the dialog is drawn inside the pane, centred in it where the pane makes itself the containing block of fixed content and centred in the browser window's viewport where it does not
- **AND** the dialog is drawn over the companion's layer and no layer of Fabricate's covers the pane
- **AND** where the pane makes itself the containing block, a pane whose padding box is 420px wide holds a dialog of every `size` at most 372px wide, 24px from each side of that box and with its close control inside it, and a pane whose padding box is 720px wide leaves each rung at its own width
- **AND** a pane wider than the browser window draws the dialog at the pane's width, past the window's edge

#### Scenario: A dimmed published dialog

- **WHEN** a companion mounts `Modal` with `open: true`, `scrim: 'dim'` and `trapFocus` `true` in the Manager, and presses the window behind the dialog
- **THEN** a scrim just before the dialog in its host covers the viewport over the Manager, under the dialog and under any Foundry window stacked above the Manager, the press lands on it and reaches no control behind it, Fabricate calls `onClose` once and focus stays in the dialog
- **AND** with `closeOnOutsideClick` `false` the same press calls nothing, a drag from inside the dialog onto the scrim calls nothing, and Tab never leaves the dialog
- **AND** a `scrim` of `'dim '`, `true` or `1` draws no scrim, and a Fabricate that predates the key refuses it with `"scrim" is not a prop of Modal`

#### Scenario: A trapped published dialog in a companion root with its own stacking context

- **WHEN** a companion mounts `Modal` with `trapFocus` `true` and `initialFocus` `'search'` in a root of its own that sets `isolation: isolate` inside a Fabricate window, marks a search field in its `body` slot with `data-initial-focus="search"`, and opens it from a button of its own
- **THEN** the dialog is drawn outside `target`, in the nearest `.fabricate-app` above that root or in an `overlayHost` the companion passes inside it, focus moves onto the search field, and the dialog carries `aria-modal="true"`
- **AND** Tab from its last control moves focus to its close control
- **AND** a frame after an `update` closes it, focus is on the opener, unless a trapped dialog the companion opened in that frame holds it

#### Scenario: A panel opened from a published dialog

- **WHEN** a companion mounts `Modal` with `closeOnOutsideClick` `true`, mounts a `Select` in its `body` slot, opens the list and clicks one of its options
- **THEN** the `Select` calls its `onChange` and Fabricate does not call the `Modal`'s `onClose`
- **AND** a press on the window outside the dialog and outside the list then calls `onClose` once

#### Scenario: Escape on a closed picker trigger in a published dialog

- **WHEN** a companion mounts `Modal` with `closeOnOutsideClick` `true`, mounts a `Select` and an `IconPicker` in its `body` slot, and presses Escape on each trigger with its list closed
- **THEN** Fabricate calls `onClose` once for each press
- **AND** Escape on a trigger whose list is open closes the list alone
- **AND** Tab in the opened `IconPicker`'s query field closes its list, calls no `onClose`, and moves focus on from its trigger inside the dialog

#### Scenario: A panel left open by an update that detaches its slot

- **WHEN** a companion mounts `Modal` with `open: true`, mounts a `Select` in its `body` slot, opens the list and calls `update` with `open: false`
- **THEN** the list and its `<div>` are removed from the host and the `Select` calls no callback
- **AND** an `update` with `open: true` attaches the same slot with the `Select`'s trigger having `aria-expanded` `"false"`

#### Scenario: A published popover under a grid cell

- **WHEN** a companion mounts `Popover` with `open: true`, the `anchorId` of a grid cell of its own near the foot of its window, `placement` `'bottom-start'`, an `ariaLabel` and a `body` slot holding a number field
- **THEN** the panel is drawn above the cell, flipped because there is no room below it, with its start edge on the cell's, and focus moves to the number field
- **AND** Tab from the field's last neighbour in the panel wraps to the field, and Escape there calls `onClose` once and stops at the panel
- **AND** once the companion's `update` passes `open: false`, focus is moved to the cell a frame later

#### Scenario: A published popover whose anchor goes

- **WHEN** a companion mounts `Popover` open on a cell and then re-renders its grid, removing the cell and inserting a new element with the same `id`
- **THEN** the panel is not drawn while no element carries the id, is drawn against the new element once it does, and `onClose` is never called

#### Scenario: A select inside a published popover

- **WHEN** a companion mounts `Select` in an open `Popover`'s `body` slot and the user opens its list and presses an option
- **THEN** the list is drawn above the panel, the `Select` calls its `onChange`, and Fabricate does not call the `Popover`'s `onClose`

#### Scenario: An overlay host

- **WHEN** a companion mounts an entry whose `overlays` is `true` with an `overlayHost` element of its own, and the user opens the overlay
- **THEN** the panel is drawn inside `overlayHost`, in a `display: contents` element, and a press inside it reaches the component's own handler
- **AND** with no `overlayHost` and no Fabricate root above `target`, the panel is drawn in the standalone layer on `target.ownerDocument.body`, which is removed when the overlay closes
- **AND** `destroy` while it is open leaves no panel, element, layer or listener of the overlay's

#### Scenario: An overlay host that cannot be used

- **WHEN** a companion mounts an entry whose `overlays` is `true` with an `overlayHost` that is not connected when the overlay opens, inside a Fabricate window
- **THEN** the panel is drawn in the nearest `.fabricate-manager` or `.fabricate-app` above `target`, and `mount` did not throw
- **AND** once `overlayHost` is connected, the next overlay that opens is drawn in it

#### Scenario: An overlay host from another document

- **WHEN** a companion mounts any published entry with an `overlayHost` that is not an element, or is an element of another document
- **THEN** `mount` throws `overlayHost must be an element in the target's document`, and nothing is rendered

#### Scenario: A malformed request

- **WHEN** the name is unpublished, a prop key is unpublished, a required prop is empty, or a function is passed where no callback is published
- **THEN** `mount` throws its fixed `TypeError`, and nothing is rendered

#### Scenario: An occupied target

- **WHEN** a companion mounts into a target that holds a live mount
- **THEN** `mount` throws, and the earlier mount is untouched

#### Scenario: Mounting several at once

- **WHEN** a companion calls `mountMany(name, items)` with a published name and an array of valid items after Fabricate is ready
- **THEN** Fabricate renders each item into its own `target` and returns a frozen array of their handles in item order
- **AND** destroying one handle leaves the other mounts live
- **AND** a render fault in one item calls only that item's `onFault`, leaves its handle inert and leaves the other mounts live

#### Scenario: A batch that cannot be mounted

- **WHEN** a companion calls `mountMany` with one invalid item among valid ones
- **THEN** it throws the refusal `mount` throws for that item, and nothing is rendered into any item's `target`
- **AND** two items that name the same `target` throw M5, and an `items` that is not an array, a single item included, throws M21
- **AND** `mountMany('Rail', items)` before `load(['Rail'])` has resolved throws M19

#### Scenario: Destroy is idempotent

- **WHEN** `destroy` is called twice
- **THEN** the second call does nothing, and every later `update` answers `false`

#### Scenario: A render fault

- **WHEN** the primitive throws while rendering
- **THEN** Fabricate reports it, empties `target`, and every later `update` answers `false`

#### Scenario: A fault the companion is told about

- **WHEN** a mount made with `onFault` faults in render, update or an effect
- **THEN** Fabricate reports it, empties `target`, and then calls `onFault` once with the error
- **AND** `update` answers `false`

#### Scenario: A declared prop that is not published

- **WHEN** a companion passes a prop the component declares but the manifest does not list: `src` to `Medallion`, or `class` to `FillBar`
- **THEN** `mount` throws M8 (`"src" is not a prop of Medallion`) for a component without a rest spread, or M13 (`"class" is not a data attribute`) for one with it
- **AND** nothing is rendered

#### Scenario: A value added to a published key

- **WHEN** a companion mounts `Medallion` with `tone: 'accent'`
- **THEN** a Fabricate whose `tone` accepts only `''`, `success` and `danger` draws the tile byte-identical to one with `tone` unset, and `mount` throws nothing
- **AND** a Fabricate whose `tone` accepts `accent` draws the accent ground and glyph, and the entry's `version` is `1` on both

#### Scenario: A bare ancestor

- **WHEN** a published component whose `root` is `'any'`, and that Fabricate does not draw under the standalone style root, is mounted under an element with no Fabricate ancestor
- **THEN** its tokens, its typeface and its visually hidden text resolve from its own stylesheet and `:root`

#### Scenario: Before ready

- **WHEN** `mount` is called before Fabricate is ready
- **THEN** it throws its fixed `TypeError`

#### Scenario: Loading before mounting

- **WHEN** a companion calls `load(['Kicker', 'Nope'])` in `setup`
- **THEN** the call returns a Promise that rejects with `"Nope" is not published`, and throws nothing

#### Scenario: A lazy entry before its load resolves

- **WHEN** a companion calls `mount('Rail', …)` once Fabricate is ready and before `load(['Rail'])` has resolved
- **THEN** it throws `"Rail" is not loaded` and renders nothing
- **AND** once `load(['Rail'])` has resolved, the same call mounts the rail

#### Scenario: Two loads of a lazy entry

- **WHEN** a companion calls `load(['Rail'])` twice before the first call has settled
- **THEN** Fabricate fetches the rail's code once and both Promises settle together

#### Scenario: A lazy entry whose code cannot be fetched

- **WHEN** the fetch of a lazy entry's code fails
- **THEN** `load(['Rail'])` rejects with the loader's own error, and every later `load` naming the entry rejects with that same error without fetching again
- **AND** `mount('Rail', …)` throws `"Rail" is not loaded`
