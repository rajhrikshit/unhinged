# unhinged

Two personal AI agents, one per person, help two people understand each other after a conflict.
Product vision, prior art and roadmap: `docs/VISION.md`. Read it before making product decisions.

@AGENTS.md

## Git workflow

### Branches
- `main` is always releasable. **Never commit directly to `main`.** The only exception was the
  initial bootstrap commit.
- All work happens on a short-lived branch cut from the latest `main`:
  `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `docs/<slug>`, `refactor/<slug>`, `test/<slug>`.
  Slugs are kebab-case and describe the change (`feat/bridge-protocol`), not a person or a date.
- One branch is one coherent change that can be merged on its own. If unrelated work comes up,
  start another branch rather than piling it on.
- If `main` moves while a branch is open, rebase onto it (`git rebase origin/main`) before pushing again.
- After a branch is merged, delete it locally and on the remote.

### When to commit
- Commit when a coherent unit of work is complete **and** `npm run check` passes
  (typecheck + lint + tests).
- Keep commits small and focused. Don't mix refactors, formatting and features in one commit.
- Write messages as Conventional Commits: `type(scope): imperative summary`, at most 72 characters.
  Add a body when the *why* isn't obvious from the diff.
- WIP commits are fine locally, but clean them up (squash or reword) before the first push.

### When to push
- Push when a branch reaches a reviewable milestone: the feature works end to end and checks pass.
- Also push at the end of a working session, so that work never lives only on one laptop.
- Never push a branch whose checks fail.
- After the first push, open a PR into `main` with `gh pr create`. The PR description says what
  changed, why, and how it was verified.
- Force-pushing your own feature branch is allowed, but only with `--force-with-lease`.

### When to merge
- Claude maintains this repo and may merge its own PRs with `gh pr merge --squash --delete-branch`
  once all of these hold:
  1. `npm run check` passes on the branch's final commit, and CI passes if it exists.
  2. The diff has been re-read as a reviewer, not just as its author.
  3. Every open review comment has been answered.
- **Ask the user before merging** anything that changes a product invariant (privacy firewall, view
  filter, safety screening, "your part" symmetry), alters what data is stored or shared, or adds a
  paid external service.
- After merging, sync with `git checkout main && git pull --ff-only && git fetch --prune`.
- Never push directly to `main`, and never force-push `main`. Everything lands through a PR.

### Never commit
- Secrets or env files (`.env*`). Keep placeholders in `.env.example` instead.
- Local databases (`*.db`, `*.db-journal`), build output, or `node_modules`.
- Real conversation data from testers, even "anonymised".

## Commands
- `npm run dev`: local dev server
- `npm run check`: typecheck, lint and unit tests. Must pass before any commit.
- `npm run db:push`: sync the Drizzle schema to the local SQLite DB

## Product rules that code must respect
These come from `docs/VISION.md`. They are invariants, not preferences.

1. **Privacy by structure.** Only a participant's *approved* share packet may cross the bridge.
   Raw intake conversations are read only by that participant's own agent, for their own intake
   and debrief. Any prompt that produces text shown to the *other* participant may be built only
   from approved packets and other cross-bridge text.
2. **Interpreter, not lawyer.** Agents advocate for feelings and needs, never for verdicts. No
   output ever declares who is right.
3. **Symmetric debriefs.** Every debrief includes a substantive "your part" section, for both people.
4. **Safety first.** If screening flags fear, coercion, threats or violence, the bridge halts. The
   flagged person privately gets resources. The other person only sees a neutral notice.
5. **Back to humans.** Every session ends by pointing toward a real conversation, not a verdict.
