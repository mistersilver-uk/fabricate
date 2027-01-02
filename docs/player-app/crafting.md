---
layout: default
title: Crafting Details
nav_order: 4
parent: Player App
---

# Crafting Details

## The recipe list

**All recipes** is one list that scrolls, with no pages.
It shows two columns when the page is wide enough and one when it is not, such as when a recipe's details are open beside it.
Above it, a count reads "12 recipes", or "3 of 12 recipes" when the search or a filter narrows the list.
Each row shows the recipe's picture, its name, what it needs, and where it is filed, as "Potions › Protection" beside its crafting system's icon.
A recipe with no category shows its crafting system's name instead.
What a row needs is a small icon and a few words: a green check for a recipe you can craft now, a red wrench for a missing Tool, an amber puzzle piece when one component is short, and a grey cube when several are.
The cart on a row turns to a filled cart once the recipe is on your shopping list, and pressing it takes the recipe off again, with an Undo.

Press **/** to jump to the search box, and press Down to move into the list.
Up and Down move one row at a time, left to right and then down, and Up from the first row returns to the search.
Tab reaches each row's cart and star buttons.

## Filter recipes

Use **Filter recipes** in the left column to narrow the list.

- **Crafting system** keeps one crafting system's recipes.
- **Show** keeps recipes you can craft now, recipes you are almost able to craft, or your favourites.
  Tick both **Craftable now** and **Almost craftable** to see either kind, and tick **Favourites** as well to see only favourites among them.
- **Time to make** keeps recipes that take the times you tick, such as **Instantaneous** or **1 h to 2 h**.
  A recipe whose time you cannot know yet is listed only while no time is ticked.
- **Uses component** keeps recipes that use or make the components you choose.
  Press **Choose components**, tick components or whole categories, and each one is listed with a button to remove it.
  The list of components scrolls while **Done** stays in view, and Escape or **Done** closes it.
  With two or more, choose **Any of these** or **All of these**, as on the By component page.
  A recipe you have not discovered yet never matches, so nothing here hints at what it uses.
  These choices are separate from the ticks on the By component page.
- **Category** keeps recipes filed under one category or its children.

Type two letters or more in the search and it offers the components whose name contains your text, under **Or filter by**, with how many recipes you would see if you pressed it.
The count respects your other filters and the components you already chose, and a component that would show no recipes is not offered.
Press one to filter by it and empty the search.
Screen readers hear the offers once, after you stop typing, and each button says how many recipes it would show.

Each choice shows how many recipes you would see if you picked it.
**Clear all** beside the heading clears the search and every filter.
The filters last until you close the window, and stay in place when you choose another character.
The components you chose under **Uses component** start over for another character.

**Back** at the top of the window returns to the screen you were on, such as the recipe list after the shopping list, with the list scrolled where you left it.

No recipe is open at first.
Select one and its details open in a pane beside the page you are on, whether that is the recipe list or the [shopping list]({% link player-app/shopping-list.md %}).
Close the pane with the button in its top-right corner.
Escape closes an open window first, then the pane.

When the window is narrow, one pane shows at a time.
Opening a recipe then replaces the page with its details, and a **Close recipe** button at the top left brings the page back where you left it.
The left column, with **All recipes**, **Shopping list** and the recipe filters, becomes a menu that the **Browse** button at the top of the page opens.

## The recipe's header

The top of the pane stays in place while you scroll the rest of the recipe.
It shows the recipe's name, where it is filed, how long it takes and whether you can craft it, in the same words as its row in the list.
A recipe that takes no time reads **Instantaneous**, and a recipe you learned recently says how long ago.
Use **Craft** to make the recipe.
When you cannot craft it yet, **Craft** is hidden and a notice says what is missing, such as "You need 1 more Steel Ingot", with how many you have or what else is short.
Choose **Add to shopping list** in that notice to plan for it.
When only a Tool is missing there is no such button, because you find or borrow a Tool rather than gather it.

Below the description, **Favourite** and **Add to shopping list** do what the star and the cart button do on the recipe's row.
Once the recipe is on your list, the button reads **On your list**, and pressing it opens the list.

## Favourite recipes

Press the star on a recipe, or **Favourite** in its details, to make it a favourite, and press it again to remove it.
Tick **Favourites** under **Show** in the left column to see only those recipes.
Favourites belong to the character chosen at the top of the window, so each of your characters has its own.
Everyone who owns a character shares its favourites.
You cannot change the favourites of a character you do not own.

### The Favourites page

Press **Favourites** in the left column to open your favourites on a page of their own.
The number beside it says how many the character has.
Your favourites stay in the order you set.
Press the up or down arrow on a row to move that recipe one place.
The arrows show only while **Sort** is on **My order** and no search, tab or filter narrows the list.

The tabs **All**, **Craftable** and **Almost** narrow the page by what you can make now.
**Filters** opens a panel for the crafting system, the category and the time to make, with the number of recipes each choice would list.
Press **Done** to close it.
**Sort** offers My order, A to Z, Craftable first and Shortest first.

When you remove a favourite from this page, the row stays where it is and reads "No longer in this list".
It goes away when you change the search, a tab, a filter or the sort, or move another recipe.
Press its star again to bring it back at the end of your order, or press **Undo** to put it back in its old place.

After you star or unstar a recipe, a notice at the foot of the page offers **Undo**.
Undo puts the whole list back, in its old order.

## Collections

Collections let you group recipes however suits you, such as a kit for a trip, and a collection can hold recipes from any crafting system.
Like favourites, collections belong to the character chosen at the top of the window, and you cannot change those of a character you do not own.

Press **+** beside **My collections** in the left column to make one.
Give it a name, and choose an icon, a colour and a note if you want them.
The preview at the top shows how it will look.
Two collections cannot share a name.

Press a collection in the left column to open its page.
The page says how many of its recipes you can craft now.
Press **Add recipes** to tick the recipes you want in it, or untick one to take it out.
The button at the end of a row also takes that recipe out.
Press **Shop for** to put every recipe you cannot craft yet on your shopping list.
The up and down arrows move a recipe, as on the Favourites page.

Press the pencil on the page to change the collection, or to delete it.
After you delete one, a notice offers **Undo**, which brings it back.
Deleting a collection never removes its recipes from your library.

## Find recipes by component

Press **By component** in the left column to find the recipes that use or make the components you tick.
The left column then holds a tree of components, filed under their categories, with a picture, how many recipes use or make each and how many you hold.
Type in **Find a component or category** to search the tree by name.

Tick a component to list the recipes that use or make it.
Tick a category to tick every component in it at once: a recipe that uses any one of them is listed.
Untick one component inside a ticked category to leave it out, and the category shows as part ticked.
**Untick all** clears every tick.

**You own** shows only the components you hold, and ticking a category then ticks only those.
**All** shows every component the recipes you know use or make.

Once two things are ticked, choose **Any of these** to list recipes that use or make any of them, or **All of these** to list only recipes that use every one.
Each row says how the recipe uses what you ticked, such as "Uses 2 with 1 Salt" or "Instead of Ash", and what it makes of it.
A recipe that asks for any component with a tag, such as "any runic item", or for an essence, counts as using each component you hold that carries it.
Recipes you have not discovered yet never match, so nothing here hints at what they use.

The page has the same search, tabs, **Filters** and **Sort** as the Favourites page, and each tick shows as a tag you can remove.
If a recipe stops matching while the page is open, for example after your stock changes, it stays under "No longer matches" until you change the ticks or the view.
Your ticks last until you choose another character.
They stay when you change your component sources or run out of a ticked component, which **You own** keeps showing until you untick it.

## Opening a row

With a recipe open on the **Crafting** tab, press a component you will spend, a Tool you need or an item you will get.
A window opens that says what the item is and what part it plays in this craft.
Close it with **Close** or Escape, and focus returns to the row you pressed.

{: .note }
> Your GM decides how much each window says.
> By default it shows the picture, the name, what you own, the item's tags and its description.

## What the window shows

The window shows the item's picture and name, how many you own, and chips for its kind and tags.
The description is the item's own, or text your GM wrote for this recipe, unless your GM chose to show none.
When the item has no description of its own, the window says "This item has no description."

Below that, a short section says what the row does in this craft.

- An ingredient is headed **This craft will use**.
  It says how many of your items the craft spends and how many are left after.
  When you are short, it says how many you have and how many more you need.
- A Tool is headed **This craft needs**.
  It says whether you have it, and whether it is used up or can break.
- An item you will get is headed **You get this from**.
  It says which outcome awards it, such as a successful check, or "Crafting this recipe" when the recipe has no check.
  A choice between rewards adds "If you choose it".

## Rows that open

You can open component and Tool rows in the consumption plan and the Tools card.
You can open the items a recipe gives, in every step, in each outcome and on each progressive stage.
The members of a choice and the parts of an **All of** reward open too.

Tag, currency and essence rows do not open, and neither do currency and recipe-knowledge rewards or the Shopping List.
Alchemy and Iterative recipes have their own screens and do not open this window.

## Results kept secret

Your GM can keep a result secret until your character has made it.
Until then its row shows a question mark, a stand-in name and its quantity, and the window shows an **Undiscovered** chip and any hint your GM wrote.
Without a hint it says "You’ll find out what this is once you’ve made it."
It shows no picture, tags, description or item sheet for the real item.
Where the GM wrote no name, the stand-in reads "Unknown item".

A secret result may be one of several rewards you choose between.
You then choose by its stand-in name, without knowing what it is.

Each of your characters keeps its own record, and it applies to one recipe only.
Making the item through another recipe does not reveal it here.
Your GM always sees the real item.

## When you discover a result

The run summary lists everything your last craft gave you, including any currency and recipes, with the amount that craft gave rather than the total you now hold.
If the craft used up a one-use scroll, the summary stays on screen with the recipe's name until you dismiss it or pick another recipe.
The run summary shows at the top of the pane, and only for the character who crafted.
Closing the pane dismisses it, unless the craft is still running.
To craft again, use the **Craft** button in the recipe's header.
When a craft makes a secret result for your character, the run summary shows a notice, "You discovered" and the item's name.
It also says what you knew it as, and **View details** opens the item's window.
From then on the row shows the real item for that character, with a **Discovered** chip in its window.

The notice appears only for a craft you run yourself.
When you discover a result another way, such as a timed craft that finishes later or a reward you choose in the [Journal]({% link player-app/journal.md %}), you see no notice.
The Journal names the item, and the row shows the real item the next time you look.

## Finding recipes that use an item

When the window shows a component you are spending, or an item you will get, and the recipes you know use or make it, it offers **Find recipes with** that item.
Press it and the window closes and **By component** opens with only that component ticked.
The button never appears on a Tool, on a result that is still secret, or for a component none of your recipes name.

## Opening the item sheet

When your GM allows it, the window offers **Open item sheet**.
The details window closes and the item's sheet opens.

The button appears only when all of these hold.

- Your GM allowed the sheet for that line.
- You have Observer access to the item, so ask your GM if the button is missing.
- The item still exists.
- The result is not still secret.

Fabricate never raises anyone's access, and Foundry still decides what the sheet shows you.
