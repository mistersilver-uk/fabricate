---
layout: default
title: Effect Transfer
parent: How-To Guides
nav_order: 4
grand_parent: Help
---

# Effect Transfer

## Problem

How do I make active effects from ingredients automatically transfer to crafted items?

## Short answer

Turn on the **Essences** and **Effect transfer** features on the system, add each essence to the system and set its **Active effect source**, give components essence amounts, and make sure effect transfer is set on each recipe that should inherit effects.
The recipe editor has no switch for that last part, so it is set through the [Crafting Engine API]({% link api/crafting-engine.md %}#effect-transfer-gating).

## Steps

1. In the Crafting System Manager, open your system and turn on **Essences** and **Effect transfer** under **Features**.
2. Create your essences (for example Fire and Frost) in the **Essence Catalogue** in the World section, using **+ New essence**.
   Then open the system's **Essence Rules**, set the filter to **All world essences**, and choose **Add to this system** on each one.
3. In **Essence Rules**, choose **Edit rules** on an essence.
   On the **Active effect source** card, turn on **Override the world default for this system**, drop the component whose active effects represent that essence, and choose **Save rules**.
   You can instead set a world default on the essence's Essence Catalogue entry.
4. Open **Component Rules**, select an ingredient component, and choose **Edit system rules**.
   Set its amounts under **Essence contribution** (for example Dragon Scale = 3 Fire, 1 Arcane), then choose **Save rules**.
5. Make sure effect transfer is set on each recipe that should inherit effects from its ingredients' essences.
   The recipe editor has no switch for this, so it is set through the [Crafting Engine API]({% link api/crafting-engine.md %}#effect-transfer-gating).
6. When a player crafts, Fabricate gathers the active effects from the source components of every contributing, enabled essence and applies them to the created result.

## Learn more

- [Effect Transfer]({% link essences/effect-transfer.md %})
- [Essences]({% link essences/index.md %})
- [Essences: Transfer effects to crafted items]({% link essences/index.md %}#transfer-effects-to-crafted-items)
