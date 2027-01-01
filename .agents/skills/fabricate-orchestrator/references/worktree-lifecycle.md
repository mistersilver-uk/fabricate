# Isolated Worktree Lifecycle

Terms such as lane, coordinator checkout, review snapshot and authoritative check attempt are defined under **Terms** in [`AGENTS.md`](../../../../AGENTS.md#default-agentic-workflow).

## Purpose

Spawned agents work in isolated Git worktrees so independent workstreams run concurrently without sharing a mutable checkout.
The workflow driver owns the coordinator checkout and integrates every accepted lane.

## Driver authority

The workflow driver alone may:

- mutate the coordinator checkout or integration branch;
- create, remove, or prune agent worktrees;
- update GitHub issue or PR state and managed blocks, which includes marking a PR ready for review once the final delivery loop's preconditions hold;
- push branches or open and update PRs;
- choose integration order, cherry-pick lane commits, and record commit mappings;
- run authoritative final gates; and
- delete lane branches after verified integration.

Spawned agents never edit the coordinator checkout or another agent's lane.
They never push, open or update a PR, mutate an issue or PR body, remove a worktree, or delete a branch.
They return local commits, findings, or recommended managed-block text to the driver.

## Repository layout

Use `.worktrees/<issue>/` as the repository-local root for lanes associated with an issue.
Keep driver-owned immutable review artifacts in `.worktrees/<issue>/artifacts/`, a sibling of agent worktrees rather than content inside a review snapshot.
Use a distinct directory for every lane, including every revision and every review snapshot.

The coordinator checkout is not a lane.
It stays on the non-protected integration branch that the driver will push and use for the PR.

## Before planning and plan review

Before creating read-only planning or plan-review lanes, the driver:

1. verifies the integration branch is not `main`, `release`, or a hotfix line;
2. requires a clean coordinator checkout, including tracked and meaningful untracked state;
3. commits the complete shared baseline so every assignment has an immutable base SHA;
4. derives a preliminary roster mechanically from the current request and proposed affected paths; and
5. creates each planner or plan reviewer in a review snapshot pinned to that immutable baseline.

An approved delta is not required for this read-only phase, which exists to produce and review the delta.
When the proposed paths or signals change, the driver recomputes the preliminary roster and repeats affected plan review only when the change materially alters a reviewer's *owned concern* (the paths and contracts that reviewer's routing row assigns it) or leaves a finding unresolved, in a fresh review snapshot at the exact current planning target with an immutable artifact.

## Before mutable implementation fan-out

Before creating any mutable lane, the driver:

1. requires an approved issue delta and its final resolved roster;
2. requires a clean coordinator checkout and committed integration `HEAD`;
3. groups the approved delta into cohesive, bounded work packets with explicit contracts and test seams;
4. resolves dependencies between packets and integrates prerequisites before starting dependent work;
5. gives every mutable path exactly one owner for the current revision; and
6. identifies lockfiles and shared configuration as single-owner paths.

A work packet may span several source, test, localization, and canonical-spec files under one owner; file count is not a reason to split it or to upgrade its model tier.
Split by independent behavioural contracts; do not split merely to obtain a cheaper model tier, and do not create interdependent lanes whose shared interfaces remain unsettled.
Mutable lanes may run in parallel only when their owned paths are disjoint and none depends on output that has not integrated.
Start dependent work only after its prerequisite commits are integrated and assign the new integration `HEAD` as its base.

## Assignment brief

Every assignment brief records:

- the absolute worktree path;
- the GitHub issue number;
- the role, workflow stage, and revision number;
- the resolved model tier for a model-tiered family;
- the facts that model tier was resolved from — the keyed path set, the size metric, the lane surface, and the ladder rule or floor that decided it;
- whether the round is a disposition-only round and, if so, the prior findings it dispositions;
- the assigned base SHA;
- the expected mutable branch or detached target SHA;
- the exclusively owned paths;
- the packet's one behavioural objective, contract/invariants, test seams and acceptance checks;
- cross-packet interface assumptions, dependencies and whether each dependency is already integrated;
- the expected commit range;
- the focused checks the lane may run; and
- the required handoff fields.

For mutable lanes, use `agent/<issue>-<stage>-<role>-r<revision>` as the branch name.
For a model-tiered family, `<role>` is the model-tiered token in hyphenated file form (`fabricate-implementer-small`), not the family name; for an untiered role it is the family token itself.
Because an escalation does not consume a revision, a family-named lane would collide with itself, so the same component appears in the lane **directory** name too — including for review snapshots, which have no branch to disambiguate them.
The expected commit range begins at the assigned base and ends at the lane `HEAD`.

```text
agent/862-implement-fabricate-implementer-small-r1
agent/862-implement-fabricate-implementer-medium-r1
.worktrees/862/plan-review-fabricate-domain-expert-medium-r1
```

## Lane identity checks

Before acting, every spawned agent verifies:

```sh
git rev-parse --show-toplevel
git branch --show-current
git rev-parse HEAD
git status --short
```

The top-level path must equal the assigned absolute worktree path.
A mutable lane must be on the assigned branch and at the assigned base before its first edit.
A read-only lane must be detached at the assigned target SHA.
Every lane must start clean.
An identity mismatch or unexpected existing change is `BLOCKED` and returns to the driver without editing.

## Model tier escalation

Immediately after those identity checks, and before its first edit, an agent of a model-tiered family whose assignment exceeds its assigned model tier returns `ESCALATE_TIER: <reason>` on its first line rather than guessing.
Only the six model-tiered families may return it; an untiered role has no model tier above it and returns `BLOCKED` with the reason instead.
`ESCALATE_TIER` is not a verdict: it never satisfies a loop's acceptance condition, never counts as an approval, and is not a stop condition.

The driver honours an escalation only after mechanically proving the **clean-lane predicate**: the lane has zero commits, its `git status --short` is empty, and its `HEAD` equals the assigned base.
Any other escalating lane is preserved and reported as `BLOCKED`.
The driver then disposes that proven-clean lane under the guarded-cleanup exception below and creates a fresh lane at the same assigned base with the same owned paths, exactly one model tier up.
An escalation does not consume a loop revision, and at most one escalation is permitted per `(family, stage, revision)` — the fresh lane inherits the spent budget, so a second escalation in the same revision is `BLOCKED`.
`ESCALATE_TIER` returned by a lane already at the most capable model tier is a protocol error the driver converts to `BLOCKED`.

The selection ladder and its stage thresholds live in `AGENTS.md`; the model-tier floors and the `HIGH_RISK_PATHS` list live in `.agents/skills/fabricate-orchestrator/references/agentic-workflow.md`.

## Mutable lane handoff

A mutable agent edits only its owned paths and commits those changes locally.
It may run only the focused checks allowed by its brief.
It returns:

- the verified base SHA;
- ordered new commit SHAs;
- `git diff <assigned-base>...HEAD --name-only`;
- a full base-relative diff artifact or the exact command output requested by the driver;
- focused check results;
- tracked and meaningful untracked status; and
- caveats, deviations, or recommended issue text.

The lane stays available until the driver has integrated and verified its commits or explicitly preserves it for investigation.

## Read-only lanes and artifacts

Create planners and reviewers in review snapshots pinned to the exact commit they must evaluate.
An approval survives issue or PR metadata edits and a patch-equivalent rebase (one that leaves the diff within the reviewer's owned concern unchanged).
Repeat review only when the owned concern materially changes or a finding remains unresolved, in a fresh review snapshot pinned to the exact new target; never reuse a snapshot from another commit.

The driver writes the immutable base-relative diff to `.worktrees/<issue>/artifacts/` before review and supplies its path in the brief.
For the always-row `fabricate_reviewer` this artifact must cover the complete integrated change, including packet boundaries, not just one implementation lane's diff.
Specialist reviewers may be routed by concern, but their verdicts cannot replace that whole-change review.
The reviewer treats the assigned base, target SHA, artifact, issue delta, and working tree as its complete review target rather than inspecting an ambient active branch.
Read-only agents return findings or verdicts and never commit.

## Feedback revisions

Reuse a retained mutable lane when ownership is unchanged, the same lane remains available and clean, and its dependency context is still current.
The agent adds local commits and returns only the new ordered commit SHAs for that revision.

Create a fresh revision lane from the current integration `HEAD` when ownership changes, the prior lane or agent is unavailable, or a conflict or stale dependency requires refreshed context.
Use the next revision suffix in its branch and directory name.

An escalated lane is not a feedback revision and is never a reused lane.
It is recreated at the **same** assigned base with the **same** owned paths and the **same** revision number, differing only in model tier, so its branch and directory carry the new model-tiered token rather than the next revision suffix.

### Explicit feedback batching

When a maintainer explicitly asks to batch feedback, the driver records findings without starting piecemeal revisions.
It waits for the maintainer's stated batch boundary, then produces one cohesive revision ordered first by severity and then by path owner and dependency order.
Only a safety or data-loss blocker interrupts the batch.
Ordinary correctness, polish, documentation, and test findings remain queued even when individually actionable.

Before starting the batch revision, the driver restates the complete queued set, resolves overlaps and superseded comments, assigns each path exactly one owner, and records which findings share a validation pass.
The driver preserves the original findings-to-commit mapping so review can prove the single revision addressed the full batch.

## Manual-test candidate handoff

Before asking a maintainer to test, the driver MUST integrate the candidate into the intended checkout or deliberately serve it from another exact worktree.
The handoff reports:

- the absolute worktree root containing the candidate;
- its branch name and exact `HEAD` SHA;
- the URL and launch command the maintainer should use;
- tracked, meaningful untracked, and relevant ignored dirty-state status;
- the checkout or running process the maintainer asked to use; and
- mechanical proof that the requested checkout or launch surface can see the candidate SHA.

Branch and SHA claims alone do not prove visibility.
For a dev server, report the process working directory and the source SHA it serves.
For a Foundry module, report the module path or link target visible to Foundry and prove that it resolves into the candidate root.
For an already-running process, restart it when necessary and prove the new process uses the candidate; never assume hot reload crossed worktrees.

Record the integration branch, `HEAD`, and `git status --short` before and after preparing the candidate.
Serve the candidate from the clean coordinator checkout or another dedicated serving worktree.
When the coordinator checkout contains unrelated user-owned tracked, untracked, or ignored state, preserve it in place and use another clean worktree; do not stash, delete, overwrite, or absorb that state merely to make a candidate visible.
If a requested checkout cannot safely expose the candidate without disturbing unrelated state, say so and provide the exact alternate root and launch command instead of claiming the requested checkout is ready.

The manual handoff proves only which candidate the maintainer will exercise.
It does not replace implementation review, authoritative gates, or screenshot evidence.

## Integration checks

Before integrating each lane, the driver mechanically verifies:

1. the coordinator checkout is clean;
2. the lane has no unexpected tracked or meaningful untracked changes;
3. `git rev-list --reverse <assigned-base>..HEAD` equals the returned ordered commit list;
4. `git diff --name-only <assigned-base>...HEAD` contains only owned paths;
5. all declared dependencies already exist on the integration branch; and
6. no returned source commit has already been recorded as integrated.

The driver cherry-picks in declared dependency order and records every `<source SHA> -> <integrated SHA>` mapping immediately after it lands.
The mapping is workflow state and must survive until cleanup is complete.

If a cherry-pick conflicts, the driver runs `git cherry-pick --abort`, leaves both the coordinator and source lane otherwise unchanged, and routes resolution through a fresh revision lane based on the new integration `HEAD`.
The driver never resolves a conflict by editing another agent's lane.

Integrate domain and canonical-spec reconciliation before assigning dependent documentation work.
After both domain and documentation outputs integrate, their read-only cross-reviews may run concurrently against the same integration commit.

## Validation ownership

Agents may run focused checks in their own lanes when the brief permits them.
The driver serializes dependency installation, the complete unit-test suite, build, complete lint and format checks, Foundry or Docker smoke tests, and screenshot generation to avoid shared resource contention.
Acceptance results are authoritative only when run from the fully integrated coordinator checkout.

CI does not create agent worktrees.
It runs the repository's unchanged gates against the pushed integrated commit.
`npm run validate:agents` runs the same dependency-free validator locally and in CI, with no provider-specific fallback in either.

### Shared smoke runs

When work spans several PRs, one Foundry smoke run covers as many of the small ones as are ready, rather than one run per PR.
The smoke is the slowest gate and runs one at a time, so a run per PR holds up every other lane.

- Run it on one commit that contains every PR it covers: the top of a stack, or a local merge of PRs that are not stacked.
- Start it once each covered PR's review findings are fixed, so that a fix does not make the run stale.
Do not hold a finished PR back to wait for one that is not ready.
- Use a clean worktree and change nothing in it until the run ends.
- Record the tested commit and every PR the run covered in each of those PR bodies.
- A pass stays valid for a PR through a patch-equivalent rebase.
A PR whose own changes differ from what was tested, including through conflict resolution, joins the next run.
- A failed run clears none of its PRs.
Find which PR caused the failure, fix it there, and run again before marking any of them ready on smoke evidence.
- A shared run does not relax the screenshot rules: frames published from a smoke must still match their own PR's head.

## Final PR delivery

Complete steps 1–8 before handing a PR to the maintainer.
Readiness changes do not change source and do not create check evidence.
Delivery is complete only when the PR is ready and its authoritative check attempt for the exact head is successful.

**The driver runs this loop, including the ready transition, on its own initiative.**
It marks the PR ready once it is reviewable and never waits to be told to undraft.
Hold at draft only for incomplete work, an explicit user or maintainer hold, a change the user asked to inspect before it goes out, or an unmet delivery precondition, and name which.
The maintainer's decision point is reviewing and merging the ready PR, not authorising the transition into it.
Keep a ready PR ready while rebasing, updating its branch, investigating a failed check, or routing a fix.

1. Finalize the PR title, body, issue linkage, screenshots, and other metadata before the final run.
2. Fetch `origin/main`, capture the expected remote PR-head SHA, and require a clean coordinator checkout with no active mutable lane.
3. Rebase the integration branch onto current `origin/main`.
A first delivery, or a rebase that needed conflict resolution, reruns every required authoritative local gate and `npx commitlint --from origin/main --to HEAD`.
After a rebase that applies with no conflict resolution, the driver runs the focused checks, `npx commitlint --from origin/main --to HEAD` and any required gate with no CI job (`npm run lab:check`, or a Foundry smoke that no [shared run](#shared-smoke-runs) already covers, where the PR requires them), pushes, and lets the exact-head CI attempt stand in for the rest of the full local suite.
The focused checks are the test files the PR adds or modifies plus the tests that import a module the PR changes.
Ratchets stay sound, because CI computes their baseline against `main` on the PR merge ref and the local merge base moves with the rebase.
4. Determine mechanically whether the rebase materially changed the implementation reviewer's owned concern or left an unresolved finding.
Reuse the valid approval for a patch-equivalent rebase; otherwise create a fresh implementation review snapshot pinned to the exact rebased commit and supply an immutable diff artifact.
Repeat domain and documentation reconciliation when conflict resolution or a later fix changes workflow, canonical spec, or documentation content.
5. Update the remote branch only with `git push --force-with-lease=<branch>:<expected-sha>`.
A rejected lease stops the loop for investigation; never retry with `--force` or an unqualified force push.
6. If the PR is still draft and reviewable, mark it ready, then wait for every required GitHub Actions and external check associated with that exact remote head.
Both SonarCloud checks, Automatic Analysis and Quality Gate, must be successful.
Pending, skipped when required, cancelled, stale-head, or failing checks are not green.
Choose one authoritative check attempt for the exact head and require every full gate from that attempt rather than combining successful jobs across duplicate attempts.
Reuse a completed authoritative check attempt for that head, including one started while draft; otherwise wait for the normal `opened`, `synchronize`, or `reopened` run.
Metadata-only `edited` attempts are never authoritative code-gate attempts.
Skipped or cancelled duplicate attempts do not invalidate a separately identified authoritative attempt, but they also cannot fill a missing gate in it.
Never toggle draft/ready to manufacture a run.
7. If any check fails, gather evidence, reconcile the issue, and route fixes through isolated implementation and review lanes while preserving the PR's readiness state.
Repeat rebase, local validation, explicit-lease push, and exact-head CI after a fix.
Repeat review in a fresh review snapshot only when the fix or rebase materially changes a reviewer's owned concern or a finding remains unresolved.
8. After the final check rollup succeeds, fetch `origin/main` again and mechanically verify that it remains an ancestor of the unchanged remote PR head and that the PR remains ready.
If main advanced or the PR head changed, repeat the mandatory delivery steps while keeping a ready PR ready, applying step 4's review-reuse rule.
If the PR is draft without an explicit hold, mark it ready after the other delivery conditions are restored.

The maintainer handoff is valid only when current-main ancestry, exact remote-head identity, ready state, and every required exact-head check are mechanically true at the same time, on the same commit.

## Guarded cleanup

After acceptance, the driver inspects each lane's tracked, untracked, and ignored state and proves every returned source commit is integrated.
Known generated content such as lane-local dependency installs may be discarded only after confirming that no meaningful untracked work is mixed with it.
Dirty, unintegrated, blocked, interrupted, or ambiguous lanes are preserved and reported.

An escalated lane is the one exception to that preservation rule.
Because `ESCALATE_TIER` is returned before the lane's first edit, such a lane has nothing to integrate, and preserving it would leak one worktree per escalation.
The driver may dispose of it only after proving the clean-lane predicate in **Model tier escalation**; a lane failing it is preserved and reported as `BLOCKED`.

For a clean integrated lane, the driver:

1. verifies every source-to-integrated mapping;
2. compares each source commit with its mapped integrated commit using stable patch identity or an equivalent mechanical patch comparison;
3. removes the worktree only after the comparisons succeed;
4. uses forced worktree removal only when integration equivalence is proven and no meaningful untracked work exists;
5. deletes the lane branch with `git branch -D` only after the mapping and patch-equivalence checks succeed; and
6. runs `git worktree prune` after eligible lanes are removed.

Use of `git branch -D` is intentional because a cherry-picked source commit is not an ancestor of the integration branch.
Never force-delete an unverified lane branch.
