---
layout: default
title: Realms & travel
parent: World
nav_order: 2
has_children: true
---

# Realms & travel

Use **Realms & travel** to make gathering depend on where the party is.
You name the places in your campaign as **realms**, say which gathering environments belong to which realm, and tell Fabricate where the party currently is.
An environment the party is not in stays listed for players but locked.

{: .gm }
> Only GMs set this up.
> It is off for every crafting system until you turn it on.
> The group holds two pages: [Realms]({% link world/travel/realms.md %}) for the realm library and [Map Region Links]({% link world/travel/map-region-links.md %}) for pairing realms with the regions drawn on a scene.
> Parties are on their own page, [Parties]({% link world/parties.md %}).

{: .note }
> A realm is not a Foundry Scene Region.
> A Scene Region is a shape drawn on a scene, and a realm is a place in your campaign that Fabricate knows about.
> Several Scene Regions can stand for one realm, so one realm can span several drawn map areas.
> A realm only decides whether an environment is available.
> It never decides which tasks or events an environment offers.

## Enabling Travel & Realms

You need Gathering turned on for the crafting system first, because the switch appears only then.

1. Open **System Overview** and go to the **Settings** tab.
2. Under **Optional features**, turn on **Travel & Realms**.

The system's environment editor now shows a **Realms** field.
The **Current realm override** on party cards can be set while a system with **Travel & Realms** on is selected, and a party has one override that every system with **Travel & Realms** on reads.
Realms are shared by every crafting system that turns this on, so you author them once under World > Realms & travel.

While **Travel & Realms** is off for a system, every one of its environments is available wherever the party is.
Any realms you set on those environments are kept but ignored.
Players see no realm information for that system.
The World pages stay open either way, so you can author realms before any system uses them.

## Put environments in realms

Create the realms first on the [Realms]({% link world/travel/realms.md %}) page.
Then use either route:

- In the environment editor, open **Overview** and add realms to the **Realms** field (see [Environments]({% link gathering/environments.md %})).
- On the Realms page, open a realm and select **Add environment to realm** beside each environment that belongs there.

An environment can belong to several realms.
An environment in no realm is open everywhere.
Both routes edit the same list, and the Realms page saves each add or remove straight away.

## Tell Fabricate where the party is

A party's current realm comes from one of two places:

- **The travel actor on the map:** link scene regions to realms on [Map Region Links]({% link world/travel/map-region-links.md %}), then set the party's travel actor on its card.
Wherever that actor's token stands, the party is in the linked realm.
- **A GM override:** choose a realm in the **Current realm override** picker on the party card.
The override wins over the map, and **Auto** hands the party back to the travel actor.

See [Setting A Party's Current Realm]({% link world/parties.md %}#setting-a-partys-current-realm) for the steps.
A character in no enabled party, a party with no travel actor and no override, or a party whose travel actor stands outside every linked region, has no current realm.

## How availability is decided

Membership in a realm is the usual rule: an environment is available when the party is in one of its realms.
An environment can carry a few more rules, and Fabricate applies them in this order.

1. An environment with no location rules is never blocked.
2. **Exclusions win:** a current realm that is excluded, or that has an excluded biome, blocks the environment even when an inclusion also matches.
3. An environment with inclusions is available when a current realm is one of its included realms or has one of its included biomes.
4. An environment with inclusions and no current realm is blocked.
5. An environment with only exclusions and no current realm is available.

The environment editor sets included realms only.
Excluded realms and the biome rules are set through the API or arrive with an imported system (see [API](#api)).
Availability is checked again the moment a player selects **Attempt**, so a list that has gone stale can never start a gated attempt.

## What players see

A blocked environment stays in the list as a locked card with the **Not in current realm** chip.
Hovering the chip gives the reason, which is **Not available in the party's current realm.** or **No party realm set.** when the party has no current realm and the environment needs one.
Players cannot gather there until the party is in the right realm or you change the override.

{% include screenshot.html case="player-gathering-realm-locked" caption="A realm-locked environment in the player's environment column, listed but out of reach." %}

When the selected environment's crafting system has Travel & Realms on, the gathering app's actor bar also shows a realm chip.
It names the party's current realm, and reads **No current realm** when the party has none, which is the usual reason every environment is locked.
See [Gathering]({% link player-app/gathering.md %}) for the rest of the player view.

### Secret realms and discovery

A realm marked secret hides its name from players until their character discovers it.
Until then they see **Undiscovered realm** wherever the name would appear.
GMs always see real names, and a realm that is not secret is always visible.
Discovery belongs to the character, so it follows them between parties and applies in every crafting system.

The Manager has no controls for secrecy or discovery.
A GM marks a realm secret, reveals or hides it for a character, and chooses the world's reveal mode through the API.
The reveal mode is **manual** by default, so only a GM reveal discloses a secret realm.
**Always visible** shows every realm name to players.
Revealing a realm automatically when the party's token enters it is planned and not yet available.

## API

Everything on this page is done in the Manager except the realm details it has no control for.
Macros can set a realm's description, image, secret flag, biomes and disabled flag, set the reveal mode, reveal or hide a realm for a character, add excluded realms and biome rules to an environment, and set or clear a party's override.
A player-callable lookup returns the party's current realm with secret names redacted, along with where a player could travel to unlock a blocked environment, which no player screen shows yet.
See [Realms, Parties, And Location]({% link api/index.md %}#realms-parties-and-location) for exact signatures.

## Exporting and importing

The realm library, its reveal mode and each realm's map links are world data, so every crafting-system export carries them.
On import, a world with no realms adopts the whole library.
A world that already has realms only gains the realms it lacked, never replaces one, and keeps its own reveal mode and its own map links.
Map links that point at a scene or region your world does not have are kept and listed in the import report, so relink those realms on [Map Region Links]({% link world/travel/map-region-links.md %}).
See [Import & Export]({% link crafting-systems/import-export.md %}#how-unresolved-references-are-handled) for the report and the rest of what an export carries.
