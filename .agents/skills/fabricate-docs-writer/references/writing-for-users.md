# Writing for users

The single source for how an end-user page under `docs/` (outside `docs/api/*`) should read.
The docs writer writes to it, and every docs reviewer judges against it.

A page succeeds when a GM or player finds their answer and acts correctly.
It is a task page, not an inventory of the screen.

## Pick the reader need

Name one dominant reader need per page before writing, then fit the content to it.

| Need | The page carries | Link out to |
|---|---|---|
| Tutorial | A safe starting state, a guided sequence, an early visible result, a complete working outcome | Option catalogues, theory |
| How-to | The outcome, prerequisites, the recommended route, decision points, how to confirm and recover | Beginner lessons, every alternative |
| Reference | Lookup structure, real defaults, effects, limits and exceptions | Procedures |
| Explanation | A mental model that predicts outcomes, with examples that resolve confusion | Full procedures, field lists |

A short supporting passage of another type is fine when the main task needs it.
Split a page only when a second reader need justifies its own page.

## Proportion

Give the common task the main narrative.
Put rare options at the decision point they affect, or in a reference section.
Link to a canonical explanation rather than restating it.

A detail earns its place when leaving it out would make the reader fail, misunderstand the outcome, choose worse, or be surprised.
An internal fact earns its place only through a consequence the reader can see.

## The two tests

Apply both to every section, then to every sentence.

- **Deletion test.** If the reader still understands and can still act without a sentence, delete it.
- **Misunderstanding test.** If a reasonable reader could infer a wrong outcome, rewrite until they cannot.

Edit at section level first: delete, merge and move whole sections, then tighten sentences.
Concision never removes a condition that changes the outcome.

## Executable instructions

- State prerequisites before the first step: who acts (GM or player), required setup, premium entitlement, and game system, when each changes the outcome.
- Use the exact on-screen label from `lang/en.json`, in bold.
- One action per step, or one tightly linked group.
- State the visible result when it is not obvious, and a success check wherever failure would be silent.
- Put a warning immediately before an irreversible step, with its consequence and the safer route.
- Troubleshooting names a symptom the reader sees, its cause, and the next action.

## Fabricate anti-patterns

Each of these grows our pages without helping a reader act.

**Listing every row of a card, warning or dialog.**
Before (`docs/crafting/recipes/iterative.md`): the switch warning's rows each get a bullet, from kept recipes to unused outcome-tier assignments.
After, three sentences in place of a list:

> Fabricate warns you before switching and says what is kept, flagged and dropped.
> Switching into Iterative deletes no recipe.
> A recipe marked **Needs iterative setup** cannot be crafted until it has counters and each step has a success rule.

**Inventorying a row or panel.**
Before (`docs/essences/index.md`): "Each library row shows the essence's icon, name, colour, an **Effects** pill and a **Macro** pill..., a **Disabled** marker..., how many components carry it, how many recipes require it, and a per-row enable/disable switch."
After:

> Turn an essence off with its row's switch.
> The row shows how many components carry it and how many recipes need it.

**Describing state the reader expects to be kept.**
Before: "Your search, filters, presentation choice, page position, and selected essence all survive opening the editor and coming back."
After: delete it, because nothing surprising happens.

**Walking through interaction mechanics.**
Before: which card is marked **Selected**, where the warning appears, which button reads what, and what happens when you leave the page.
After: "Choose **Iterative**, read the warning, and select **Switch to Iterative**."

**Headings and openers that serve the code.**
Name headings after the reader's task or question ("Turn off an essence"), never after a component.
Start with the answer, with no stock introduction and no closing summary.

## Updating a page for a change

Put the new behaviour at the point where the reader makes that decision, and prune the text it made obsolete.
A change that only appends makes a page longer and leaves its structure wrong.
When the update makes a page fail the tests above, rewrite the affected sections, not just the changed lines.
