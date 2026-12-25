# Fabricate Claude Notes

Read `AGENTS.md` first for repo-wide rules.
It carries the workflow, routing, skills and OpenSpec rules; this file holds only Claude- and Windows-specific detail.

## Skills

Each subagent reads its own skill by path on demand — they are not invocable as `/slash` commands in the main loop.

## Git & PR mechanics

Before any multi-PR or git-history operation — stacking PRs, rebasing a branch after its base merges, force-pushing, or rewording commits — read the stacked-PR guidance in `.agents/skills/fabricate-orchestrator/SKILL.md` and the commit/PR-title rules in `AGENTS.md` first.
This applies in the main loop, not just to spawned sub-agents.
Key traps they cover:

- **Squash-merge breaks descendants.** Squashing a base re-lands its commits on `main` under a new SHA, so every child still carrying the originals conflicts the moment its base merges.
Restack bottom-up: after each base merges, `git rebase --onto origin/main <old-base-tip> <child>` (derive `<old-base-tip>` from the child's own history — do NOT guess a SHA), force-push with `--force-with-lease=<branch>:<expected-sha>`, where `<expected-sha>` is the child's remote head captured before the rebase (never retry with `--force` or an unqualified force push, so a concurrent maintainer push is never clobbered), and let CI re-run before merging. `git rebase --update-refs` restacks a whole local chain and moves the intermediate branch refs in one pass.
- **Commits AND the PR title are linted** against Conventional Commits — every commit on the branch, not just the tip.
Use one valid type (`feat`/`fix`/`docs`/`refactor`/`test`/… — `i18n:` is not valid; use `feat(i18n):`), a lowercase subject, and remember to fix the PR title too.

## Windows/MSYS gotchas

- MSYS path conversion mangles a `git` argument that looks like a path with a colon: `git show origin/main:<path>` has its colon and slashes rewritten, so the ref fails to resolve.
Prefix such commands with `MSYS2_ARG_CONV_EXCL='*'` to disable the rewrite.
- Docker Compose in many worktrees exhausts Docker's address pool, and the failure surfaces as a generic compose-up error rather than a pool message.
The Foundry smoke now uses a per-worktree-stable container identity (`scripts/lib/foundryRunIdentity.js`), so tear a disposed worktree down with `npm run test:foundry:down -- --clean` to reclaim its container and network at the source; `docker network prune -f` remains a safe fallback for accumulated worktree compose networks (it only frees networks with no attached container).

## Cloud sessions

`.claude/hooks/session-start.sh` runs at session start and acts only when `CLAUDE_CODE_REMOTE=true`.
It runs `npm ci` when `package.json`, `package-lock.json` or the hook changed since its last successful install, and never `npm install`.
It then installs the Chromium revision the pinned Playwright expects, because the preinstalled browser does not match it.
It ends with a summary of what the session can run and names any failed step.
A failed setup step leaves Chromium-rendered suites reporting `cancelled`, which is a failure, so fix the step before reading test results.

- **Runs here:** `npm test`, lint, build, and the visual-parity harness against a downloaded capture.
- **Runs here after setup:** the Foundry smoke suite, the parity capture, Premium's Foundry playthroughs, the View Lab and the harvested-chrome test arms.
Docker is installed but its daemon is not started.
Run `source scripts/cloud-foundry.sh` in the same shell call as each harness command, because the image it exports does not carry over to the next call.
For Foundry V13, use `source scripts/cloud-foundry.sh 13.351`.
- **Foundry chrome:** `npm run test:foundry:v14` downloads the release archive, then `npm run viewlab:chrome:harvest` takes the chrome from it.
- **What the environment must supply:** the `FOUNDRY_USERNAME`, `FOUNDRY_PASSWORD` and `FOUNDRY_LICENSE_KEY` variables, and network access to `foundryvtt.com`, `r2.foundryvtt.com` and `api.foundryvtt.com`.
Without `api.foundryvtt.com`, Foundry starts but stops at its licence page.
Without the variables, take Foundry evidence from CI.
- **Published visual evidence comes from CI:** the PR `capture` job, or a REST dispatch of the parity capture.
- **GitHub access is REST only:** `gh` GraphQL and porcelain commands (`gh issue`, `gh pr`, `gh run` and the like) are refused, so use `gh api` REST calls.
- **The WebStorm entry in `.mcp.json` fails to connect:** it serves the maintainer's local IDE, the failure is harmless, and it needs no repair.
