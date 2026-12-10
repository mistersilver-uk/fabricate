---
layout: default
title: Essences
nav_order: 8
has_children: true
---

# Essences

{: .gm }
> Requires the **Essences** feature to be enabled on the crafting system.

An essence is a quality that components carry in amounts, such as Fire or Frost.
Give a Dragon Scale 3 Fire and 1 Arcane, and a recipe can ask for "at least 3 Fire" instead of naming one item.
Any combination of items whose Fire adds up to 3 then satisfies it.
An essence can also pass active effects to what a recipe crafts, or run a macro that rewrites it.

To use an essence, create it, add it to a crafting system, give components amounts of it, and require it in a recipe.

## What the world shares and what each system decides

Each essence has one record in the world, in the Essence Catalogue, which holds its name, icon, colour and description.
A crafting system that holds its own copy of one of those fields keeps showing its copy.
A colour change in the catalogue reaches GM screens, but not the recipe editor or player screens.
Each crafting system decides for itself whether the essence is enabled, which item's active effects it passes on, and which macro it runs on craft.
Effect source and macro can have a world default, which a system follows until it overrides it.

## Create an essence

Open the Crafting System Manager and choose **Essence Catalogue** in the World section of the navigation rail.
Choose **+ New essence**, fill in its name, icon, colour and description, and choose **Save essence**.
This is the only place to create an essence and to change those four fields.

An essence that a crafting system saves in any other way, such as an import or a module, is added to the catalogue automatically.
Fabricate never matches essences by name, so two Fire essences you create separately stay separate.

## Add an essence to a crafting system

Select the crafting system and choose **Essence Rules**.
Set the membership filter to **All world essences**, then choose **Add to this system** on the essence.
The essence joins the system enabled and following every world default.

{% include screenshot.html case="manager-essences-normal" caption="The essence library in its list presentation, with one essence selected." %}

You can also add it from the essence's catalogue entry, using the **Systems using this essence** card.
The same card lists every crafting system that uses the essence, and opens that system's rules for it.

## Give components essence values

Open **Component Rules**, select a component, and choose **Edit system rules**.
In **Essence contribution**, set how many units of each essence the component carries, then choose **Save rules**.
A component starts out following the values set on its entry in the Component catalogue, so every system that follows them changes together.
Turn on **Override the world default for this system** to give this system its own values.

## Using Essences in Recipes

In the recipe editor, add an essence as an ingredient, or accept one in place of another ingredient.
See [Ingredient Matching]({% link crafting/recipes/index.md %}#ingredient-matching) for how to add each kind of ingredient.
An option asking for 3 Fire is met by one Dragon Scale with 3 Fire, or by three Ember Shards with 1 Fire each.
A requirement that holds only an essence is a required essence, which the crafter must supply on top of the recipe's other requirements.

A player chooses an essence alternative on the Crafting tab, next to the recipe's other alternatives.
Its card shows how much of that essence the player's items carry against how much the recipe needs, and the player can switch back to another alternative at any time.

{% include screenshot.html case="player-crafting-essence-alternative" caption="The player's side of that choice, picking between a component and an essence amount for one requirement." %}

Choosing the essence opens the essence pool.
The player adds items that carry the needed essence, up to the number they own, until each meter reaches its amount.
**Pick for me** suggests an allocation.
When two requirements in the same recipe both ask for essences, the player fills one shared pool for both.

{% include screenshot.html case="player-crafting-essence-pool" caption="A player filling one essence pool that two of the recipe's requirements draw on." %}

A player may add more than a requirement needs.
The surplus is spent with the rest, and the pool says so, for example "Earth: 2 more than required".

{% include screenshot.html case="player-crafting-essence-overshoot" caption="A selection that overshoots what the recipe needs." %}

## Set what an essence does on craft

In **Essence Rules**, choose **Edit rules** on an essence, make your changes, and choose **Save rules**.
The name, icon, colour and description are not edited here, because they belong to the world record that every crafting system shares.
**Edit shared definition** opens the catalogue entry that owns them.

{% include screenshot.html case="manager-essence-edit-first-state" caption="The Essence rules tab beside the live preview, on an essence that is disabled in this system." %}

The **Active effect source** and **Macro on craft** cards each have a switch that reads **Inheriting the world default** while it is off and **Overridden for** the system while it is on.
While it is off, the card shows the world default and cannot be edited.
Turn it on to give this system its own value.
Set the world defaults on the essence's catalogue entry, which states how many systems inherit each one before you change it.
The **Active effect source** card needs **Effect transfer** turned on for the system, and **Macro on craft** needs **Property macros**.
With both off, the tab says the system carries nothing on craft.

The **Validation** tab lists anything unfinished, such as a macro or an effect source that no longer resolves.
Nothing on this tab stops you saving the essence.

**Reuse these rules** copies this essence's effect source and macro into another system's rules for the same essence, with **Copy to other systems…**.
It is a one-time copy and does not stay linked.

### Transfer effects to crafted items

Set **Active effect source** to the component whose active effects the essence should pass on.
Effects transfer only when effect transfer is on for the system and for the recipe.
The recipe editor has no switch for the recipe's setting, so it is set through the [Crafting Engine API]({% link api/crafting-engine.md %}#effect-transfer-gating).
See [Effect Transfer]({% link essences/effect-transfer.md %}) for the full setup.

### Rewrite crafted items with a macro

Turn on **Property macros** for the crafting system, then drop a macro onto **Macro on craft**.
The macro runs before the crafted item is created, and may rewrite its properties.
It is told which essence is running it and how much of that essence went into the craft, so one macro can answer differently per essence, such as adding damage per unit of Fire.
See the [Crafting Engine API]({% link api/crafting-engine.md %}) for what a macro receives and returns.

When several essences on a result have a macro, they run one at a time in the order the system lists the essences, and the result's own macro runs last.
If one essence's macro fails, only its changes are skipped.

{: .warning }
> Only a **Script** macro runs.
> A **Chat** macro, which is what a new Foundry macro defaults to, is refused with a message in the editor when you drop it.
> One that arrives some other way, such as in an imported system, is skipped without any notification.
> Change the macro's type to **Script** before linking it.

## Enabling and disabling an essence

Turn an essence off with its row's switch in **Essence Rules**, or with **Enabled in _system_** in its editor.
Nothing is deleted.
Components and recipes keep their references, and show the essence marked **Disabled**.

A disabled essence stops doing anything to a crafted result.
Its effect transfer and its macro do not run.
It still counts as an ingredient, so it still matches a requirement, adds up across held items, and is consumed by the craft.

A recipe cannot be enabled while it requires a disabled essence.
A recipe that is already enabled stays enabled, and Fabricate warns you how many enabled recipes can no longer be re-enabled while the essence stays off.
Turning the essence back on lifts the block.

The recipe and component editors leave a disabled essence out of the list you add new ones from.
Anywhere it is already used, it still shows, marked **Disabled**, and you can edit or clear it.

## Change or delete several essences

Tick the checkbox on several rows in **Essence Rules** to enable, disable or delete them together.
To change the icon or colour of several essences, tick them in the Essence Catalogue, stage an **Icon** or a **Colour**, and choose **Apply to _N_ essences**.
Anything you leave as **Leave unchanged** stays as it is.
**Essence Rules** can also stage an **Icon**, which changes only this system's copy.
To change the icon everywhere, edit it in the Essence Catalogue.

Deleting from **Essence Rules** removes the essence from that crafting system only.
It is stripped from every component that carries it and from every recipe that requires it, and a recipe left with nothing to craft is disabled.
Fabricate states how many components and recipes are affected before you confirm.
Several essences are deleted with **Delete _N_ essences**, then **Confirm delete**.

Deleting an essence from its Essence Catalogue entry removes the world record, its world defaults and each crafting system's rules for it, and component rules lose its value.
Choose **Delete essence**, then **Confirm?**.
Fabricate says how many systems are affected before you confirm.
Recipes are not rewritten or disabled, so a recipe that still requires the essence stays as it was.
Deleting is permanent, and an essence you create again is a new essence.

## An essence that cannot be linked to the catalogue

Occasionally Fabricate cannot link a saved essence to the catalogue, for example because its id was retired when duplicate essences were merged, as [Worlds that had duplicate essences](#worlds-that-had-duplicate-essences) describes.
The essence keeps working in its own system only, and the save still succeeds.
Fabricate warns once per session, naming the affected essences.

To bring such an essence back into the catalogue, create it with **+ New essence**, choose **Add to this system**, and assign the new essence on the components and recipes that used the old one.

## Worlds that had duplicate essences

Older worlds kept a separate catalogue record for each system's copy of an essence.
The first time such a world loads, Fabricate makes each set of essences with the same name (ignoring case), macro and effect source into one shared essence, updates every reference, and posts a standing notice.
If you see a standing notice about merged essences, this section applies.

- **The merge cannot be undone.**
Each retired record was deleted with the icon, colour and description it held in the catalogue, and rolling Fabricate back does not restore them.
- **No system changes behaviour.**
Each system keeps the name, icon and description it gave its own copy, so what you see inside a system may not change.
Where two component values landed on one essence, they were added together.
- **Fabricate refuses rather than guesses.**
A set it could not prove safe to merge was left exactly as it was and named in the notice, and is not retried.
To merge one yourself, delete the duplicate from the offending system's **Essence Rules**.
Essences whose systems disagree about the macro or effect source were also left alone, and named for you to review in the Essence Catalogue.
- **Fabricate may say its shared record is out of date.**
Because each system keeps its own name, icon, colour and description, they can now differ from the merged record.
Fabricate says so once per session, and nothing is wrong.
- **An item carrying its own essence values may not have been updated.**
Fabricate reached only the items your characters were carrying.
See [An item stopped contributing an essence after updating]({% link help/troubleshooting.md %}#an-item-stopped-contributing-an-essence-after-updating).

## Worlds with essences the catalogue did not know

Older worlds let a crafting system hold an essence the catalogue did not know.
The first time such a world loads, Fabricate adds each of those to the catalogue and reports what it did to the GM.
Nothing is deleted, renamed or merged, and running it again changes nothing.

The notice is brief when Fabricate only added or linked essences.
It stays on screen until you dismiss it when something needs a look, such as an essence that could not be linked, or essences that look like the same essence in more than one system and were kept separate.
Review the latter in the Essence Catalogue if you want to join them yourself.

---

## See Also

- [Effect Transfer]({% link essences/effect-transfer.md %}).
Configure the effect transfer pipeline that uses essence source items.
- [Recipes overview]({% link crafting/recipes/index.md %}).
See how essence requirements work inside ingredient sets.
- [Recipe Manager API]({% link api/recipe-manager.md %}).
Create and manage recipes with essence-based ingredients programmatically.
