---
layout: default
title: Realms
parent: Realms & travel
grand_parent: World
nav_order: 1
---

# Realms

A realm is a named place in your campaign, such as Northreach Vale.
It belongs to the world rather than to a crafting system, so the valley is the same place whether a character is there to gather herbs or to quarry stone.
Every crafting system that turns on Travel & Realms shares the same library.
See [Realms & travel]({% link world/travel/index.md %}) for how realms decide which environments are open.

{: .gm }
> Only GMs manage realms.
> The Realms page stays open whether or not any crafting system uses Travel & Realms.

## Create a realm

1. Open World > Realms & travel > Realms.
2. Select **Create realm**.
A realm called **New realm** appears in the list and is selected.
3. In the inspector on the right, type the new name in **Realm name** and press Enter.

Use the search field above the list to find a realm once the library grows.

## Put environments in a realm

1. Select a realm's row to open it.
2. In **Available environments**, select **Add environment to realm** beside each environment that belongs there.
3. To take one out, select **Remove environment from realm** beside it in **Included environments**.

Each change saves straight away and edits the same list as the **Realms** field in the environment editor.
The two columns list only the environments of the selected crafting system.
The row counts the realm's environments across every crafting system and its parties, and the inspector names them.
Players only feel the change in a crafting system that has **Travel & Realms** on.

## Delete a realm

Select the realm and then **Delete realm** in the inspector.
When environments or party overrides still use the realm, the confirmation says how many, and the delete goes ahead either way.

- The realm is removed from every environment that listed it.
An environment left with no realms is no longer limited to a realm, and it is not disabled or deleted.
- A party whose override named the realm keeps it and shows **Unknown realm**.
That party has no current realm, and does not fall back to its travel actor, until you clear the override from the party card.

If environments will not save after a realm was deleted, see [Environments will not save after a realm was deleted]({% link help/troubleshooting.md %}#environments-will-not-save-after-a-realm-was-deleted).

## Link a realm to the map

A realm tells Fabricate where a token is only once you pair it with Foundry Scene Regions.
That happens on [Map Region Links]({% link world/travel/map-region-links.md %}).

{% include screenshot.html case="manager-world-travel-realms-normal" caption="The Realms page, with one realm expanded over the environments it can take." %}

## Details the Manager does not edit

The Realms page creates, renames and deletes realms and sets their environments.
A realm's description, image, biomes, secret flag and disabled flag are set through the API, and so are the world's reveal mode and modifier visibility.
A realm marked secret is hidden from players until their character discovers it (see [Secret realms and discovery]({% link world/travel/index.md %}#secret-realms-and-discovery)).
A realm marked disabled shows a **Disabled** chip, and a GM override can still pick it.
Realm modifiers, which would change event chance, yields and similar values by realm, are planned and not yet available.
See [API]({% link world/travel/index.md %}#api) for what macros can do.
