---
layout: default
title: Map Region Links
parent: Realms & travel
grand_parent: World
nav_order: 2
---

# Map Region Links

Pair each Foundry Scene Region on a scene with a [realm]({% link world/travel/realms.md %}), and a party's travel actor tells Fabricate which realm the party is in just by standing on the map.
A Scene Region is a shape drawn on a scene, and a realm is the place Fabricate gates gathering on.

{: .gm }
> Only GMs link regions.
> You need at least one realm, a party with a travel actor (see [Parties]({% link world/parties.md %})), and Scene Regions drawn on the scene.
> Players only feel the link in a crafting system that has **Travel & Realms** on.

## Link a region to a realm

1. Open the scene you want in Foundry, so it is the scene you are viewing.
2. Open World > Realms & travel > Map Region Links.
The page lists the regions of that scene.
3. On a region's row, open the realm picker and choose a realm.
Choose **Not linked** to remove the link.
4. Repeat for each region.

Each link saves as you choose it.
A region links to one realm, and several regions can link to the same realm, so one realm can cover several drawn areas.

The page reads **Activate a scene to link its regions.** when there is no scene to show, and **The active scene has no regions.** when none are drawn.
Draw regions with Foundry's own region tools, since this page cannot create them.

## Check the link

Select a region's row to see, in the inspector, its linked realm and the parties whose travel actors are inside it.
Deleting a realm removes its links, so its regions read **Not linked** again.
Fabricate does not need the scene to be open at play time, because it checks the travel actor's token on whichever scene it stands.

{% include screenshot.html case="manager-world-travel-map-normal" caption="Map Region Links, pairing one of the scene's regions with a realm." %}

## What the links do

A party's current realm follows its travel actor's token.
A token inside regions linked to two realms puts the party in both, and a token outside every linked region gives the party no current realm.
A GM override on the party card wins over the map.
See [Setting A Party's Current Realm]({% link world/parties.md %}#setting-a-partys-current-realm).
