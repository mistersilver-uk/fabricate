---
layout: default
title: Rules & Resources
parent: World
nav_order: 3
has_children: true
---

# Rules & Resources

**Rules & Resources** holds three libraries that every crafting system in the world shares.
You write each entry once, and every system that uses it sees the same version.
You can fill the libraries in before any crafting system uses them and point systems at them afterwards.

{: .gm }
> Only GMs can open Rules & Resources.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Page | What it holds |
|:-----|:--------------|
| [Currency]({% link world/rules/currency.md %}) | The coins your world uses, and how Fabricate spends them. |
| [Character Prerequisites]({% link world/rules/character-prerequisites.md %}) | Pass or fail conditions tested against the acting character. |
| [Modifiers]({% link world/rules/modifiers.md %}) | Reusable character-driven values that checks and gathering select from. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

## Editing and deleting shared entries

Editing an entry changes it in every crafting system at once, so a rule cannot drift between systems.
Deleting an entry reaches just as far, and Fabricate asks you to confirm first.

- A deleted modifier is removed from every system, and each check that selected it drops it the next time that system is saved.
- A deleted prerequisite stops gating every book, scroll and tool that required it.
  An Iterative action or recipe that requires it blocks new workpieces until you remove the requirement there.
  Workpieces already in progress keep it.

## Worlds that kept separate libraries per system

Worlds that kept character prerequisites and modifiers separately in each crafting system have them merged into one world library.
Entries with the same id merge into one.
When two systems had edited the same entry differently, only one version survives, and Fabricate names the entries in a notice.
Every reference still works, but it now points at the surviving version, so review those entries under **Rules & Resources**.
