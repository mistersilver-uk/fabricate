---
layout: default
title: Canvas Interactables
nav_order: 15
---

# Canvas Interactables

A canvas interactable is a spot on a scene that opens Fabricate when a player walks a token into it.
A GM places two kinds.

- A **Tool station** opens the **Crafting** tab and supplies one [Tool]({% link tools.md %}) for as long as that window stays open.
  The players need no copy of the Item, so the forge belongs to the smithy and not to the smith.
- A **Gathering task** point opens gathering already set to one environment and one task.
  Each use is an ordinary gather of that task, and the point's supply is either shared with the environment or its own.

An interactable is a region drawn on the scene, not a token or an actor.
A marker is optional.
It is a tile by default, and it can instead be a drawing or one of your own tokens.
Deleting a marker never deletes the interactable.

## Place an interactable

Only a GM can place interactables.
A player who drops one gets a warning and nothing is placed.

{% include screenshot.html case="interactables-browser-tools" caption="The Interactable browser's Tools tab." %}

1. In the scene controls, open the **Fabricate** group and select **Place interactables**.
2. Choose the crafting system, then open **Tools** or **Gathering tasks**.
3. Drag an entry onto the canvas.
   Fabricate places a one-grid-square region and a tile marker at the drop point.
   The tile shows the tool's or task's image, or a generic bag when it has none.

Each row also has two buttons, for when you cannot drag.
**Place region + Tile** places at the centre of your view, exactly as a drag does.
**Place region only (no marker)** places a region with no marker.

A region-only interactable starts with **Hidden from players** on, so players get no prompt until you turn it off in its configuration.
See [Hide, lock or disable an interactable](#hide-lock-or-disable-an-interactable).

Two more ways to place a Tool station skip the browser.

- Drag an Item that is a Tool's source onto the canvas.
  Fabricate matches it against the Tools in your crafting systems, starting with the active one.
  An Item that matches no Tool is handled by Foundry as usual.
- Turn a region you already drew into an interactable, as described under [Manage the interactables on a scene](#manage-the-interactables-on-a-scene).
  This is the way to get a shape other than one grid square.

### Choose the environment for a gathering task

A Tool station needs no environment.
A gathering point must belong to one, and Fabricate picks it in this order.

1. A scene region tagged with an environment that contains the drop point.
   Fabricate names the environment in a notice when this tier applies.
Fabricate has no screen for tagging regions, so in practice it rarely does.
2. The task's **Default environment (canvas drop)**, which you set on the task's **Overview** tab.
   See [Gathering tasks]({% link gathering/tasks.md %}).
3. A dialog that asks you to choose.
   Cancelling it places nothing.

Hold **Alt** while you drop or press a place button to skip the first two steps and always get the dialog.

## Configure an interactable

Open an interactable's configuration from its row in **Manage interactables**, or from the **Configure Fabricate Interactable** button on a linked tile or token.
From there you can:

- Rename it and set the **Prompt text** players see.
- Change its source with **Change source**, then **Apply source**.
- Disable it, lock it, or hide it from players.
- Replace or remove its marker.
- Choose whether a gathering point shares or owns its supply.
- Run **Test as player**.

**Test as player** needs a selected token that has an actor.
It asks for the interaction as that actor, so a token standing outside the region is refused as it would be for a player.
**Jump to region** and **Jump to marker** move your view to them.

### Hide, lock or disable an interactable

The three settings differ in what players see.

| Setting | Prompt | Marker |
|:--------|:-------|:-------|
| **Disabled** | None | Hidden from players |
| **Hidden from players** | None | Hidden from players |
| **Locked** | Shown | Visible |

You always see a hidden marker yourself.
Use **Locked** when players should know the thing is there but cannot use it yet.
Its prompt appears, and pressing **Interact** is denied with "This is locked."

An interactable you add through Foundry's own **Add Behavior** control, rather than by dragging, has no source yet.
It stays hidden and does nothing for players until you choose its type, crafting system and source under **Source** and select **Apply source**.
In **Manage interactables** it shows **Needs configuration**.

### Replace or remove a marker

If a marker is deleted, the interactable keeps working as a region.
Its configuration then reads **Linked marker is missing.**
Choose **Recreate tile**, **Create drawing marker** or **Relink selected**, or **Clear visual link** to leave it region-only.
**Relink selected** points the interactable at the tile, drawing or token you have selected, which is how you attach one of your own tokens, such as a merchant.
A region-only interactable offers **Create marker** and **Create drawing marker** instead.

**Remove visual marker** asks whether to unlink only or unlink and delete the marker.
A token is never offered for deletion, because it is yours.

### Share or own a gathering point's supply

A gathering point starts **Linked to gathering task**.
It then has no supply of its own.
Every route to that environment and task draws on the same supply, including other interactables and the Gathering tab, so two points for the same task run out together.
Edits to the task reach every placed point, because nothing is copied onto it.
Depletion and respawn are set on the environment and the task, as described in [Environments]({% link gathering/environments.md %}).

Turn the **Task node link** switch off to make the point **Independent (this interactable only)**.
It then keeps its own pool and starts with one use.
Set **Node count**, **Deplete** and **Respawn**, and use **Restock** to refill it.
A pool set to **Does not regenerate** cannot be restocked.
Switching back to linked discards the independent pool.

### Show a depleted node on the map

A tile marker can change its image when the supply runs out and change back when it returns.
Set the image on the task, under **Resource node**, with **Swap marker image**.
That card is only editable when resource nodes are switched on for the system.
Every tile marker for the same environment and task changes together.
Drawing and token markers never change, and neither do Tool stations.
An independent supply has no depleted-image setting in its configuration.

### Delete an interactable

**Delete interactable** asks first and cannot be undone.
If Fabricate created the region and nothing else is on it, the whole region goes.
A region you drew yourself, or one carrying other behaviours, keeps its shape and its other behaviours.
Choose **Delete interactable + visual** to take a tile or drawing marker with it.
A token is never deleted.

## Manage the interactables on a scene

Select **Manage interactables** in the same **Fabricate** group.
The panel lists every interactable on the current scene with its type, source, state and marker.
A source that has since been deleted shows **Unresolved**, and a row with no source yet shows **Needs configuration**.
Each row has **Open configuration**, **Jump to region** and **Delete interactable**.
Deleting from here leaves the marker on the scene.

To make an interactable out of a region you already drew, of any shape, use **Promote region to interactable**.

1. Open **Promote region to interactable**.
2. Choose the **Region**, the **Crafting system**, the **Source type** and the **Source**.
3. Optionally set a **Name (optional)**.
4. Under **Marker**, choose **Visible marker** and a **Marker kind**, or **Region only (no marker)**.
5. Select **Promote region**.

The region keeps its shape.
A gathering task chooses its environment the same way a drop does.
A region-only promotion is hidden from players until you turn that off.

## Use an interactable (players)

Walk a token you control into the region.
A small prompt appears for you, and only for you, showing the interactable's name and its prompt text.
Select **Interact** to open Fabricate, or **Dismiss** to close the prompt.
Leaving the region closes the prompt.

- A Tool station opens the **Crafting** tab with the station's Tool available.
- A gathering point opens gathering with its environment and task already chosen.
  When you close that window while your token is still inside, the prompt comes back.

A GM checks each request, so a GM must be online.
Without one you see "A GM must be online to gather here."
If the interactable cannot be used, you get a warning that says why, such as "This is locked." or "Your token must be inside the area."

A token already standing in a region when the scene loads raises no prompt of its own.
Take control of that token, or press **E**, to bring the prompt up.
**E** is the default for the *Fabricate: interact here* keybinding, and you can rebind it in Configure Controls.
Where the region has an elevation range, your token must be within that range.
If a token that is inside a region still gets no prompt, move it out and back in.

<a id="virtual-present-station-tools"></a>

## What a tool station supplies

A station supplies its Tool to the window it opened.
It counts as present for recipe details, the shopping list, crafting, alchemy brews, gathering attempts and the Journal's stage actions.
The header shows **Station tool:** followed by the Tool's **Display label**, or its name when it has none.

- The station's Tool is never used up or broken.
- It only satisfies Tool requirements in the station's own crafting system.
- Salvage does not use it.
- It lasts only while that window is open from that station.
  Closing the window, or reopening it with no station, takes it away and **Needs tools** returns on anything that depended on it.
- A stage you begin at a station completes only while a station supplying that Tool is active again.
  The same goes for a timed gathering run.
  Automatic completion as time passes never uses a station, so resolve those runs from the Journal while the station is active.

## Before you uninstall Fabricate

Interactables are stored as a Fabricate-only kind of region behaviour.
Foundry does not remove a module's behaviours when you disable it.
On Foundry versions before 14.360, the leftover behaviour can invalidate its region and the whole scene until Fabricate is back.
From Foundry 14.360, the scene stays intact and Foundry only logs a console message, and re-enabling Fabricate restores everything.
If you are on an older version, update Foundry before you remove Fabricate.

Remove the interactables first, while Fabricate is still enabled.
Fabricate has no button for this.
It is a GM-only command in the module API, `game.fabricate.cleanupInteractables`, which you run from a script macro.
See the [API overview]({% link api/index.md %}) for how to call the module API.
It asks you to confirm, then removes on every scene:

- every interactable
- Fabricate's own tile and drawing markers
- Fabricate's links on regions and on relinked tokens

It keeps your regions, your tokens and every other region behaviour.
An empty leftover region is harmless, and you can delete it by hand.

{: .warning }
> Cleanup also deletes a tile or drawing you drew yourself and then relinked as a marker.
> If it carries meaning of its own, such as a map note, select **Remove visual marker**, choose **Unlink only**, and then run the cleanup.

If you already uninstalled and a scene logs that `fabricate.interactable` is not a valid type, re-enable Fabricate, run the cleanup, and then uninstall.

## See also

- [Tools]({% link tools.md %}) for the Tool a station supplies.
- [Gathering tasks]({% link gathering/tasks.md %}) and [Environments]({% link gathering/environments.md %}) for the tasks, supplies and respawn a gathering point uses.
- [Breakable Gathering Tools]({% link help/how-to/breakable-gathering-tools.md %}) for a gathering Tool that wears out.
