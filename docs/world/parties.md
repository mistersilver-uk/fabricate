---
layout: default
title: Parties
parent: World
nav_order: 1
---

# Parties

A party is a group of characters that Fabricate treats as standing in one place.
Gathering and travel read parties to work out which realm the characters are in, and so which gathering environments are open to them.
Parties belong to the world, so every crafting system shares them.
Open **World > Parties** to manage them, with or without a crafting system selected.

{: .gm }
> Only GMs can manage parties.

## Set up a party

1. Select **New party** and name it.
2. Select **Add a member**, search for a character, and choose it.
3. Link a travel actor if you want the party's realm to follow a token on the map.
4. Switch the party on with its **Disabled** button, which then reads **Enabled**.

A new party starts disabled, and a disabled party is ignored when Fabricate works out where characters are.
Fabricate does not make you pick a travel actor before you enable a party.
A party without one has no current realm unless you set an override.

{% include screenshot.html case="manager-world-parties-normal" caption="The World Parties page, with each party expanded over its members and its travel actor." %}

### Who can join a party

Members and travel actors come from the actor types Fabricate counts as player characters.
By default that is the Character type alone.
To offer another type, such as a group or caravan actor, add it under **Player Character Actor Types** in Fabricate's module settings.
That also makes actors of the new type eligible as party members everywhere Fabricate lists characters.
You can also drag any actor onto the travel actor tile to assign it, whatever its type.

### One enabled party per actor

An actor can belong to only one enabled party, whether as a member, as the travel actor, or both.
A travel actor may also be a member of its own party.
Disabled parties do not count toward this limit.
Fabricate rejects a change that breaks the rule and says why next to the control you used.

To move a member, use the move button on their row, pick the other party, and confirm with **Move**.
Choosing a character who is already in another party from **Add a member** moves them in the same way.

## Travel actor

The travel actor is the one actor that stands for the whole party on a campaign map.
Choose **Link an actor** on the party card to pick one, or **Change actor** to replace it.
Right-click the tile or choose **Unlink** to clear it.
Fabricate finds the party's realm from where that actor's token sits on the map and from your [Map Region Links]({% link world/travel/map-region-links.md %}).

## Setting A Party's Current Realm

A party has one current realm, and Fabricate works it out in this order:

1. A realm you set with the **Current realm override** picker.
2. The realm of the Scene Region that the travel actor's token stands in.
3. No current realm.

To set an override, choose a realm from **Current realm override** on the party's card.
Choose **Auto** to clear it and let the travel actor decide again.
You can choose a disabled realm, and the party still counts as being there.

The picker works only while the selected crafting system has Gathering and **Travel & Realms** switched on.
**Travel & Realms** is under **Optional features** on the **Settings** tab of **System Overview**, and it appears only while Gathering is on.
When the picker is unavailable, the party card says what is missing.

The override belongs to the party and is the same for every crafting system.
Selecting a system only gives you the control.
Whether a system's environments use the party's realm depends on that system's own **Travel & Realms** setting.
See [Realms & travel]({% link world/travel/index.md %}) for how the current realm opens and closes environments.

## No parties yet

With no parties, the page shows **No parties yet**, and gathering still runs.
A character in no party has no current realm.
Environments with no location rules stay open to them, and environments that need a realm stay out of reach.
Create a party when you want realm rules to apply.

## When an actor or realm no longer exists

Fabricate keeps a deleted member, travel actor or override realm on the card in place of dropping it silently.
The card marks them **Stale member**, **Stale travel actor** or **Unknown realm**, so you can remove, unlink or replace them.
A party whose override names only deleted realms has no current realm, and it does not fall back to its travel actor until you choose **Auto** or another realm.

## Delete a party

Choose **Delete party** on the party card and confirm.
Deleting removes the party's members, its travel actor and its current-realm override for every crafting system.
Parties are not part of a crafting system's export.
