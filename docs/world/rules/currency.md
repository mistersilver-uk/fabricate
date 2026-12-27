---
layout: default
title: Currency
nav_order: 1
parent: Rules & Resources
grand_parent: World
---

# World Currency

A world has one set of coins, shared by every crafting system that takes part.
Set them up once under **World > Rules & Resources > Currency**, so recipes and salvage can charge coins as well as items, and gathering tasks can pay them.
You can set currency up before any crafting system uses it.

{: .gm }
> Only GMs can open Currency.

## Set up currency

1. Choose a **Spend strategy**, which tells Fabricate how your game system stores coins.
2. Add your coins, or select **Seed presets** to add the standard set for your game system.
3. Read any **Currency can't be spent yet** note and fix what it lists.
4. For each crafting system that should charge coins, turn on its **Currency** switch under **Optional features** on the **Settings** tab of **System Overview**.
   See [Currency Requirements]({% link crafting-systems/index.md %}#currency-requirements) for what that enables on a recipe.

**Seed presets** works only in Dungeons & Dragons 5e and Pathfinder 2e worlds.
In a 5e world it adds coins that use **Actor data path**.
In a Pathfinder 2e world it adds coins and selects the Pathfinder 2e provider.

## Choose a spend strategy

All three strategies are available in every world, and a hint under the selector describes the one you chose.

- **Actor data path** reads each coin from a numeric field on the character sheet, such as a 5e character's gold.
  Fabricate makes change between the coins you define, so a cost in silver can be paid from gold and the difference returned in smaller coins.
- **Actor inventory** treats coins as items the character carries, through a built-in provider.
  Use it in Pathfinder 2e, where coins live in the inventory and not in a sheet field.
- **Macro** lets your own macros check and spend coins, in any game system.
  Use it when coins do not live in one numeric field and no provider covers your game system.

In a game system with no provider, **Actor inventory** shows a note pointing you to **Macro** in place of the **Provider** selector.
Your coins stay listed below it.
Switching strategy keeps the coins you have defined, but the new strategy may need more from them, so recheck the note afterward.

{% include screenshot.html case="currency-actor-property" caption="The currency units under the actor data path strategy." %}

### Actor inventory and its provider

Choosing **Actor inventory** shows a **Provider** selector.
A provider already knows how to read and spend coins in its game system's inventory, and Pathfinder 2e is the only game system that ships one.
The provider manages the coins for you, so you see a read-only **Provider-managed denominations** list, and you can still use those coins by abbreviation in a currency cost.

{% include screenshot.html case="currency-actor-inventory" caption="The actor inventory strategy in a world whose game system ships no provider." %}

### Macro

Choosing **Macro** shows four drop zones.
Drag a macro from the Foundry macro directory onto a zone to link it, and right-click a linked macro to unlink it.
Each linked macro must be a script macro, and a chat macro cannot run.

- **Can afford macro** runs before the craft to decide whether the character can pay.
  It is required.
  Return `true` to allow the craft, or `false` to block it.
  It must not change anything.
- **Decrement macro** runs once the ingredients are consumed, to spend the cost.
  It is required.
  If it fails, the craft still goes ahead and the coin is not taken.
- **Increment macro** runs whenever coin must go back to a character, such as when a player cancels a craft and the system refunds on cancel.
  It is optional, but without it Fabricate cannot refund a cancelled craft, and it declines to take coin from a group at all because it could not give it back.
  Return `true` once the coins have been added.
  The macro may run twice, as described below.
- **Balance macro** reports how much a character holds, as a number of your smallest coin.
  It is optional, and without it Fabricate can still spend coin but cannot read how much a group holds.
  It must not change anything.

If the **Can afford macro** returns `false` or stops with an error, Fabricate stops the craft before any ingredients are consumed.
Each macro receives the cost keyed by the abbreviation you gave each coin, so your macro can match coins by those abbreviations.

Fabricate also asks your macros questions outside a craft, such as when a companion module checks whether a character can afford a cost.
Then the macro receives no recipe and no crafting system, so a macro that reads recipe details without checking first stops with an error.
Fabricate reports that error as an unanswered question and not as a character who cannot pay.
A macro can read the `caller` value in its context to tell a craft from any other question.
See [Placing A Reward]({% link api/index.md %}#placing-a-reward) for every case.

{% include screenshot.html case="currency-macro" caption="The four macro drop zones, each explaining the question it answers." %}

#### The Increment macro may run twice

When a companion module pays a character through your Increment macro and the macro stops with an error, Fabricate cannot tell whether the coins arrived.
It may then run the macro once more, so the character could receive the same coins twice.
That second run can come at the next start or during play, even days later.
Make adding the coins the last step of the macro, so an error can only happen before any coins are added.
Only an error causes this repeat.
If the macro finishes without reporting success, Fabricate does not run it again, and the payment goes to GM review.

## Define your coins

Under **Actor data path** and **Macro**, you define your own coins with **Add currency unit**.
Each coin has a **Label**, an **Abbreviation** and an **Icon**.
The abbreviation is the short form shown on a cost, and a cost shows the label when you leave it blank.

- Under **Actor data path**, each coin also needs an **Actor data path** that names the field holding its balance, such as `system.currency.gp`.
  That path is not a roll expression and cannot roll.
  See [Expressions]({% link expressions.md %}#document-data-paths).
- Under **Macro**, every coin must have an abbreviation, because your macros match coins by it.
  Your macros also handle conversion between coins.

Under **Actor data path**, use **Add sub-unit** on a coin to say what it breaks down into, such as one gold into ten silver.
A coin with no sub-units is a base denomination, and each chain of coins must end in one base denomination.
The sub-unit list offers only coins that would not create a loop or give the parent two ways to reach the same smaller coin.

## Checking your currency setup

As you edit, Fabricate checks whether crafting could spend against your setup.
When something is wrong, a note titled **Currency can't be spent yet** lists each problem by the coin it names.
Fix what it lists and the note clears.
You can still save while the note shows, because reaching a working setup often takes several small edits.

The note stays hidden until you have defined at least one coin.
It can return when you switch spend strategy, if the new strategy needs something your coins lack.

{: .warning }
> This check cannot catch every mistake.
> If a coin's **Actor data path** points at a field that exists on the sheet but does not hold the balance you meant, Fabricate cannot tell.
> Crafting then fails only for characters who use that field.
> When a player says they cannot pay for something they can afford, check that coin's **Actor data path**.

### What players see

A player is never told they are short of coin when the real problem is your setup.
The crafting window explains that the currency setup is incomplete and that the GM needs to finish it, and it does so beside the affected cost before the player tries to craft.
The player's shopping list marks that cost **Setup needed**.
A player who reports this is describing your setup and not their purse.

## Worlds that set up currency per system

Worlds that set up currency separately in each crafting system have it combined into one set of coins.
The spend strategy, provider and macros come from the first system that had currency switched on.
If two systems defined the same coin, one definition is kept, and every recipe and salvage cost that used it keeps working.
Each system keeps its own **Currency** switch as you had it.

## Moving currency between worlds

Exporting a crafting system carries the world's coins, spend strategy, provider and macros with it.
Importing into a world with no coins adopts all of it.
Importing into a world that already has coins adds only the coins it lacks, and never replaces or renames an existing one.
See [Import & Export]({% link crafting-systems/import-export.md %}) for the rest of what an export carries.
