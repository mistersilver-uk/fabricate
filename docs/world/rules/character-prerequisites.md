---
layout: default
title: Character Prerequisites
parent: Rules & Resources
grand_parent: World
nav_order: 2
---

# Character Prerequisites

Reusable pass/fail conditions, each one a property path on the character, a comparison and a value — "Smith's Tools proficiency is at least 1", say.

They gate five things: who may learn a recipe from a book or scroll, whether a required tool is usable, whether a component complication fires, who may take an Iterative action, and who may start an Iterative recipe.
A recipe item, a tool, a complication, an Iterative action or an Iterative recipe names the prerequisites it needs by id; the prerequisite itself is authored once here.

Read {% link crafting/settings.md %} for how learning gates use them, {% link tools.md %} for tool requirements, and {% link crafting/recipes/iterative.md %} for Iterative actions and the recipe **Requirements** tab.

A prerequisite path is not a roll expression: it names one value and does no arithmetic.
See {% link expressions.md %} for the difference, and for the paths each game system uses.

{% include screenshot.html case="world-prerequisites" caption="The prerequisite library, each entry naming the character property it tests." %}
