/**
 * The View Lab's long downtime labels: the five downtime tabs' names, accessible names and tooltips
 * at their longest, which a case asks for with `longDowntimeLabels`, so a frame proves the tab
 * strip under copy longer than English ships.
 */

const LONG_DOWNTIME_LOCALIZATION = Object.freeze({
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Tracking.Label':
    'Campaign-wide tracking and pending decisions',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Tracking.AccessibleName': 'Open {label}',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Tracking.Tooltip':
    'Preview campaign-wide tracking and pending decisions in Fabricate Premium',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Activities.Label':
    'Reusable individual and collaborative activities',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Activities.AccessibleName': 'Open {label}',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Activities.Tooltip':
    'Preview reusable individual and collaborative activities in Fabricate Premium',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Boards.Label':
    'Noticeboards, patrons and where your players find work',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Boards.AccessibleName': 'Open {label}',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Boards.Tooltip':
    'Preview noticeboards, patrons and where your players find work in Fabricate Premium',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Factions.Label':
    'Faction relationships, obligations and consequences',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Factions.AccessibleName': 'Open {label}',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Factions.Tooltip':
    'Preview faction relationships, obligations and consequences in Fabricate Premium',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Settings.Label':
    'Campaign calendar, permissions and resolution settings',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Settings.AccessibleName': 'Open {label}',
  'FABRICATE.Admin.Manager.World.Downtime.Tabs.Settings.Tooltip':
    'Preview campaign calendar, permissions and resolution settings in Fabricate Premium',
  'FABRICATE.Admin.Manager.World.Downtime.Unlock': 'Explore everything Fabricate Premium offers',
  'FABRICATE.Admin.Manager.World.Downtime.Subscribe':
    'See everything that’s included with Guild Artisan',
  'FABRICATE.Admin.Manager.World.Downtime.SubscribeNote':
    'Downtime Studio is included with Guild Artisan, along with the complete Relic icon pack.',
});

/** Overrides the localizer of `world` with the long labels, keeping its own words for every other key. */
export function applyLongDowntimeLocalization(world) {
  if (!world) return;
  const shippedLocalize = world.localize;
  const localize = (key) => LONG_DOWNTIME_LOCALIZATION[key] ?? shippedLocalize(key);
  world.localize = localize;
  world.i18n.localize = localize;
  world.i18n.format = (key, data = {}) =>
    localize(key).replaceAll(/\{(\w+)\}/g, (whole, token) =>
      Object.hasOwn(data, token) ? String(data[token]) : whole
    );
}
