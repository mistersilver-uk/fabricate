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

Each row also has two icon buttons, for when you cannot drag.
Hover them to see their names, which start with **Place** and the entry's name.
**Region + Tile** places at the centre of your view, exactly as a drag does.
**Region only (no marker)** places a region with no marker.

A region-only interactable starts with **Hidden from players** on, so players get no prompt until you turn it off in its configuration.
Turn it off when you want an invisible trigger players can walk into.
See [Hide, lock or disable an interactable](#hide-lock-or-disable-an-interactable).

Two more ways to place a Tool station skip the browser.

- Drag an Item that is a Tool's source onto the canvas.
  Fabricate matches it against the Tools in your crafting systems, starting with the active one.
  An Item that matches no Tool is handled by Foundry as usual.
- Turn a region you already drew into an interactable, as described under [Manage the interactables on a scene](#manage-the-interactables-on-a-scene).
  This is the way to get a shape other than one grid square.

### Choose the environment for a gathering task

A Tool station needs no environment.
A gathering point must belong to one, so its system needs at least one environment.
Fabricate uses the task's **Default environment (canvas drop)**, which you set on the task's **Overview** tab.
See [Gathering tasks]({% link gathering/tasks.md %}).
If the task has none, a dialog asks you to choose, and cancelling it places nothing.
Hold **Alt** while you drop or press a place button to skip the default and always get the dialog.

## Configure an interactable

Open an interactable's configuration from its row in **Manage interactables**, or from the **Configure Fabricate Interactable** button on a linked tile or token.
From there you can:

- Rename it and set the **Prompt text** players see.
- Change its source with **Change source**, then **Apply source**.
- Disable it, lock it, or hide it from players.
- Replace or remove its marker.
- Choose whether a gathering point shares or owns its supply.
- Run **Test as player**.

The panel also shows **Who can activate** and **If the marker is missing**.
Neither changes anything, so leave them as they are.
The panel leaves out **Who can activate** for another module's entry, because that module decides.
Its marker shows or hides as that module says, on every scene, and stays hidden once the entry is gone.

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
A tile or drawing marker is hidden from players from the moment Fabricate makes it, if the interactable is hidden, disabled or not yet configured.
Use **Locked** when players should know the thing is there but cannot use it yet.
Its prompt appears, and pressing **Interact** is denied with "This is locked."

An interactable you add through Foundry's own **Add Behavior** control, rather than by dragging, has no source yet.
It stays hidden and does nothing for players until you choose its type, crafting system and source under **Source** and select **Apply source**.
In **Manage interactables** it shows **Needs configuration**.

### Replace or remove a marker

If a marker is deleted, the interactable keeps working as a region.
Its configuration then reads **Linked marker is missing.**
Choose **Recreate tile**, **Create drawing marker** or **Relink selected**, or **Clear visual link** to leave it region-only.
**Clear visual link** asks the same question as **Remove visual marker**.
**Relink selected** points the interactable at the tile, drawing or token you have selected, which is how you attach one of your own tokens, such as a merchant.
A region-only interactable offers **Create marker** and **Create drawing marker** instead.
Another module's entry never offers **Relink selected**, because that module chooses its marker.

**Remove visual marker** asks whether to unlink only or unlink and delete the marker.
A token is never offered for deletion, because it is yours.
Unlinking a marker leaves **Hidden from players** as it was.

### Share or own a gathering point's supply

Supplies only apply when resource nodes are switched on for the crafting system.
A gathering point starts **Linked to gathering task**.
It then has no supply of its own.
Every route to that environment and task draws on the same supply, including other interactables and the Gathering tab, so two points for the same task run out together.
Edits to the task reach every placed point, because nothing is copied onto it.
Depletion and respawn are set on the environment and the task, as described in [Environments]({% link gathering/environments.md %}).

Turn the **Task node link** switch off to make the point **Independent (this interactable only)**.
It then keeps its own pool and starts with one use.
Set **Node count**, **Deplete** and **Respawn**, and use **Restock** to refill it.
This panel has no interval setting, so choose **Manual** and restock by hand, or link the point to its task if you want timed respawn.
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
A tile or drawing marker that Fabricate made goes with the interactable, and the question says so.
A marker you relinked, or one placed by an earlier version of Fabricate, is yours to keep.
For one of those, choose **Delete interactable + visual** to take it too, or plain **Delete interactable** to leave it on the scene.
A token is never deleted.
If deleting the interactable fails, its marker stays.

Deleting the region through Foundry's own controls removes only the region, so its marker stays on the scene.

## Manage the interactables on a scene

Select **Manage interactables** in the same **Fabricate** group.
The panel lists every interactable on the current scene with its type, source, state and marker.
A source that has since been deleted shows **Unresolved**, and a row with no source yet shows **Needs configuration**.
Each row has three icon buttons, named after the row, to open its configuration, jump to its region and delete it.
Deleting from here takes a marker Fabricate made, and leaves any other marker on the scene.
A row another module placed shows that module's kind as its type.
If that module is off, can't be read or no longer has the entry, the row shows **Not active**, **Can't be read** or **Entry missing**, and you can still delete it.

To make an interactable out of a region you already drew, of any shape, use **Promote region to interactable**.

1. Open **Promote region to interactable**.
2. Choose the **Region**, the **Crafting system**, the **Source type** and the **Source**.
3. Optionally set a **Name (optional)**.
4. Under **Marker**, choose **Visible marker** and a **Marker kind**, or **Region only (no marker)**.
5. Select **Promote region**.

The region keeps its shape.
A gathering task uses its default environment or asks with the dialog.
Alt does not apply here.
A region-only promotion is hidden from players until you turn that off.

Another module that adds an interactable kind shows up as a **Source type** of its own, with its entries as the sources.
It needs no crafting system or name, and that module decides who can see it.
If the module changes its entries while the window is open, the lists update by themselves.
If the entry you picked has gone, choose another before you promote.
(For module authors: see the [Canvas Interactable Extension]({% link api/index.md %}#canvas-interactable-extension).)
If the scene has no region yet, the card says to draw one first.

## Use an interactable (players)

Walk a token you control into the region.
A small prompt appears for you, and only for you, showing the interactable's name and its prompt text.
Select **Interact** to open Fabricate, or **Dismiss** to close the prompt.
Leaving the region closes the prompt.

- A Tool station opens the **Crafting** tab with the station's Tool available.
- A gathering point opens gathering with its environment and task already chosen.
  When you close that window while your token is still inside, the prompt comes back.
- Another module's entry shows that module's own action on the button, such as **Read Guildhall board**, and opens that module's window.
  The module decides who sees the prompt, so a player it hides the entry from gets none.
  It opens without a GM, and the prompt comes back when you close the window with your token still inside.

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

## Copy a scene or a region

When you duplicate a scene, its interactables follow the copy's own markers, so the original's markers stay as they are.
When you paste a region, its interactables keep no marker, because a pasted region brings none with it.
Use **Create marker** or **Create drawing marker** on the copy to give it one.
For one of Fabricate's own interactables, **Relink selected** also works.
A copied marker that no interactable in the new scene uses becomes an ordinary tile or drawing, so uninstall cleanup leaves it alone.
A GM must be connected for any of this to happen.

## Before you uninstall Fabricate

Interactables are stored as a Fabricate-only kind of region behaviour.
Foundry does not remove a module's behaviours when you disable it.
On Foundry versions before 14.360, the leftover behaviour can invalidate its region and the whole scene until Fabricate is back.
From Foundry 14.360, the scene stays intact and Foundry only logs a console message, and re-enabling Fabricate restores everything.
If you are on an older version, update Foundry before you remove Fabricate.

Remove the interactables first, while Fabricate is still enabled.
Fabricate has no button for this.
It is a GM-only command in the module API.
See the [API overview]({% link api/index.md %}) for how to call the module API.
In a new macro of type **Script**, enter this and run it as a GM:

```js
game.fabricate.cleanupInteractables();
```

It asks you to confirm, then removes on every scene:

- every interactable
- Fabricate's own tile and drawing markers
- Fabricate's links on regions and on relinked tokens

The confirm also lists how many entries of each other module's kind it removes.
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
